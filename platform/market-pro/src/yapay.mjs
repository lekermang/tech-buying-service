// Online one-stage payments. The API key never reaches the browser or a state snapshot.
// https://pay.yandex.ru/docs/ru/custom/integration-guide-link
import {randomUUID} from "node:crypto";
import {audit} from "./store.mjs";
import {sha256,nowIso} from "./ids.mjs";
import {notify,notifyOwner} from "./notify.mjs";
import {createInvoice,sessionUser,settleYandexSubscription,isSuperOwner} from "./market.mjs";
import {plans,DAY} from "./subscriptions.mjs";
import {publicRetailProduct,publicOrder} from "./retail.mjs";
import {isPrivateSeller} from "./access.mjs";

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const error=(code,message)=>({ok:false,code,message});
const conflict=()=>error("conflict","Проверьте текущий заказ. Повторно платить не нужно.");
const unavailable=()=>error("unavailable","Сейчас этот способ недоступен. Обновите страницу.");
const pending=new Set(["creating","pending","review"]);
const follow=o=>pending.has(o.state)||(["paid","partial"].includes(o.state)&&o.created>Date.now()-90*DAY);
const validUser=user=>user?.status==="active" && Number.isSafeInteger(user.maxUserId) && user.maxUserId>0;
const allowed=(cfg,user)=>!!cfg && validUser(user) && (cfg.mode==="production" || String(user.maxUserId)===cfg.tester);
const configs=(cfg,o)=>cfg && o.mode===cfg.mode && o.merchant===cfg.merchant;
const registry=s=>Object.values(s.yapayOrders||{});
const payable=(o,cfg)=>o?.state==="pending" && configs(cfg,o) && o.stage==="PENDING" && Date.now()<o.created+1800000;

export function shop(env,prefix) {
  const get=k=>String(env[prefix+k]||"").trim();
  const mode=get("MODE"), merchant=get("MERCHANT_ID"), tester=get("TESTER"), tax=get("TAX");
  if(!["production","sandbox"].includes(mode)||!uuid.test(merchant)||
     !["2","4","5","6","7","8","9","10","11","12"].includes(tax)||get("RECEIPTS")!=="provider")return null;
  const live=mode==="production",key=live?get("API_KEY"):merchant;
  if(live ? (get("LIVE")!=="yes"||!/^[!-~]{12,2048}$/.test(key)||key===merchant) : !/^[1-9]\d{0,18}$/.test(tester))return null;
  const products=new Set(get("ALLOWED").split(",").map(x=>x.trim()).filter(Boolean));
  if(!products.size || (prefix==="MARKET_YAPAY_"&&[...products].some(x=>!["PRO","BUSINESS","PREMIUM"].includes(x))))return null;
  return {mode,merchant,tax:Number(tax),tester,split:get("SPLIT")==="yes",products,key,
    origin:live?"https://pay.yandex.ru":"https://sandbox.pay.yandex.ru"};
}

function link(cfg,url) {
  if(typeof url!=="string"||url.length>4096||/[\s\\\x00-\x1f\x7f]/.test(url))return null;
  const short=cfg.mode==="sandbox"?"https://sandbox.pay.ya.ru":"https://pay.ya.ru";
  try {
    const u=new URL(url);
    if(u.username||u.password||!url.startsWith(u.origin+"/"))return null;
    return u.origin===cfg.origin||u.origin===short?url:null;
  } catch {return null;}
}

async function request(cfg,transport,id,body){
  const res=await transport(cfg.origin+"/api/merchant/v1/orders"+(body?"":"/"+encodeURIComponent(id)),{
    method:body?"POST":"GET",headers:{Authorization:"Api-Key "+cfg.key,Accept:"application/json","Content-Type":"application/json"},
    redirect:"error",signal:AbortSignal.timeout(7500),body:body?JSON.stringify(body):undefined
  });
  if(!body&&res.status===404)return null;
  if(res.status!==200)throw Error("unverified");
  const reply=await res.json();
  if(reply?.status!=="success" || !reply.data)throw Error("unverified");
  return reply.data;
}

function status(cfg,o,data) {
  const r=data?.order;
  if(!r||r.orderId!==o.id||r.merchantId!==cfg.merchant||r.currencyCode!=="RUB"||
     typeof r.orderAmount!=="string"||!/^\d{1,14}(?:\.\d{1,2})?$/.test(r.orderAmount)||Number(r.orderAmount)!==o.rub)
    throw Error("unverified");
  const stage=r.paymentStatus;
  if(!["PENDING","AUTHORIZED","CONFIRMED","CAPTURED","FAILED","VOIDED","REFUNDED","PARTIALLY_REFUNDED"].includes(stage))throw Error("unverified");
  if(stage==="CAPTURED" && (data.operations??[]).some(a=>a.operationType==="REFUND"&&["PENDING","SUCCESS"].includes(a.status)))throw Error("refund_in_progress");
  return {stage,url:stage==="PENDING"?link(cfg,r.paymentUrl):null};
}

function retailPrice(state,user,item,cfg){
  if(!allowed(cfg,user)||!item||item.buyerUserId!==user.id||item.status!=="confirmed"||item.stalePrice||
     item.qty!==1||item.fulfillment!=="pickup"||!cfg.products.has(item.productId))return null;
  const retail=state.retail,p=retail.products[item.productId];
  const pub=publicRetailProduct(retail,p);
  if(!pub||!Number.isSafeInteger(p.kalugaQty)||p.kalugaQty<1||pub.stale||pub.askPrice||
     pub.retailPrice!==item.retailPriceAtOrder||p.supplierPrice!==item.supplierPriceAtOrder||pub.title!==item.title)return null;
  // A confirmed order with an active link or a completed payment holds its one unit until handover.
  const held=Object.values(retail.orders).filter(x=>x.productId===p.id&&x.status!=="issued"&&["pending","paid","review","partial"].includes(x.yapayStatus)).length;
  return held<p.kalugaQty?pub.retailPrice:null;
}

function info(cfg,user,o) {
  if(!o || o.userId!==user.id)return null;
  return {id:o.id,state:o.state,test:o.mode==="sandbox",amount:o.rub,
    url:allowed(cfg,user)&&payable(o,cfg)?link(cfg,o.url):null};
}

function reserve(state,user,p,cfg){
  if(!allowed(cfg,user)||!["subscription","retail"].includes(p.kind))return unavailable();
  if(typeof p.email!=="string"||p.email.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)||
     typeof p.intent!=="string"||!uuid.test(p.intent))return error("form","Проверьте почту для чека и откройте форму заново.");
  const key=sha256(user.id+"|"+p.intent);
  const old=registry(state).find(o=>o.key===key || (o.userId===user.id&&o.kind===p.kind&&pending.has(o.state)&&
    (p.kind==="subscription"||o.target===p.orderId)));
  if(old)return conflict();
  if(registry(state).filter(o=>o.userId===user.id&&o.created>Date.now()-600000).length>=8)
    return error("rate","Слишком много попыток. Проверьте уже созданные заказы.");
  const now=Date.now(),id="mp-"+randomUUID();
  let rub,sku,title,target;
  if(p.kind==="subscription"){
    const offer=plans(state.settings,user,now).find(x=>x.code===p.tariff);
    if(!offer||!cfg.products.has(offer.code))return unavailable();
    rub=offer.amountRub;
    if(rub!==p.expected||offer.days!==p.days)return error("price","Цена или срок изменились. Проверьте тариф.");
    const made=createInvoice(state,user,p.tariff,now,true);
    if(!made.ok||made.reused)return conflict();
    const bill=made.invoice;
    target=bill.id;
    sku=bill.tariff;
    title="MARKET PRO · Доступ "+sku+" на "+bill.days+" дн.";
    bill.yapayId=id;
  } else {
    const item=typeof p.orderId==="string"?state.retail?.orders?.[p.orderId]:null;
    rub=retailPrice(state,user,item,cfg);
    if(!rub||rub!==p.expected||!Number.isSafeInteger(rub)||rub<1||
       ![undefined,"cancelled","tested"].includes(item.yapayStatus))return unavailable();
    target=item.id;sku=item.productId;
    title=[item.title,item.storage,item.color,item.sim].filter(Boolean).join(" ").slice(0,200);
    item.yapayStatus="pending";item.yapayId=id;
  }
  const o={id,key,userId:user.id,kind:p.kind,target,title,sku,rub,created:now,tries:0,
    state:"creating",stage:"CREATING",due:now+12000,merchant:cfg.merchant,mode:cfg.mode};
  (state.yapayOrders??={})[id]=o;
  audit(state,user.id,"yapay_order",{id,target,mode:cfg.mode});
  return {ok:true,order:o};
}

function apply(state,o,result){
  const now=Date.now();
  o.lease=0;
  if(!result){
    o.due=now+Math.min(600000,10000*o.tries);
    return;
  }
  const {stage,url}=result;
  const bill=o.kind==="subscription"?state.invoices[o.target]:null;
  const item=o.kind==="retail"?state.retail?.orders?.[o.target]:null;
  const user=state.users[o.userId];
  const attached=bill ? bill.userId===o.userId&&bill.yapayId===o.id&&bill.tariff===o.sku&&bill.amountRub===o.rub :
    item&&item.buyerUserId===o.userId&&item.yapayId===o.id&&item.productId===o.sku&&item.retailPriceAtOrder===o.rub&&item.qty===1;
  o.due=now+(o.state==="paid"?DAY:now-o.created<120000?10000:now-o.created<2100000?60000:600000);
  if(o.state==="partial"&&stage!=="REFUNDED"){o.due=now+DAY;return;}
  if(o.state==="paid"&&!["PARTIALLY_REFUNDED","REFUNDED"].includes(stage))return;
  o.stage=stage;
  if(["PENDING","AUTHORIZED","CONFIRMED"].includes(stage)){
    o.state="pending";
    if(url)o.url=url;
    return;
  }
  delete o.url;
  if(!attached){
    o.state="review";o.due=now+3600000;
    audit(state,"yapay","payment_review",{id:o.id});
    return;
  }
  if(stage==="CAPTURED"&&o.mode==="production"){
    if(!validUser(user)||(bill&&!settleYandexSubscription(state,bill,user,now))||
       (item&&(item.status!=="confirmed"||!["pending","review"].includes(item.yapayStatus)))){
      if(o.state!=="review")notifyOwner(state,"payment","Требуется сверка заказа "+o.target+". Оплата получена, выдача приостановлена.");
      o.state="review";o.due=now+3600000;
      if(item)item.yapayStatus="review";
      return;
    }
    o.state="paid";o.due=now+3600000;
    if(item){
      item.yapayStatus="paid";item.paidAt=nowIso(now);
      notify(state,user.id,"retail_order","Оплата заказа "+item.number+" подтверждена. Дождитесь сообщения о выдаче.");
    }
    notifyOwner(state,"payment","Яндекс Пэй · "+(bill||item).number+" · "+o.rub+" ₽ зачислено.");
  }else{
    o.state=stage==="CAPTURED"?"tested":stage==="REFUNDED"?"refunded":stage==="PARTIALLY_REFUNDED"?"partial":"cancelled";
    if(bill){
      bill.status=o.state;
      state.ownerQueue=state.ownerQueue.filter(x=>x.invoiceId!==o.target);
    }
    if(item)item.yapayStatus=o.state;
    if(["partial","refunded"].includes(o.state)&&o.mode==="production")
      notifyOwner(state,"payment","Сверьте возврат и выданные услуги по заказу "+(bill||item).number+".");
  }
  audit(state,"yapay","yapay_"+o.state,{id:o.id,target:o.target,rub:o.rub});
}

export function yandexPay(withState,{env=process.env,transport=globalThis.fetch,requireMaxAuth=true}={}){
  const shops={subscription:shop(env,"MARKET_YAPAY_"),retail:shop(env,"MARKET_RETAIL_YAPAY_")};
  if(shops.subscription && shops.retail && shops.subscription.mode===shops.retail.mode && shops.subscription.merchant.toLowerCase()===shops.retail.merchant.toLowerCase())shops.retail=null;
  if(!requireMaxAuth)for(const k in shops)if(shops[k]?.mode==="production")shops[k]=null;
  const enabled=Object.values(shops).some(Boolean);

  function subscription(state,user){
    const c=shops.subscription;
    const o=registry(state).findLast(x=>x.userId===user.id&&x.kind==="subscription");
    if(!allowed(c,user)||isPrivateSeller(user)||isSuperOwner(state,user)){
      return o&&pending.has(o.state)?{products:[],order:info(null,user,o)}:null;
    }
    return {test:c.mode==="sandbox",split:c.split,products:[...c.products],order:info(c,user,o)};
  }

  async function orders(token){
    return withState(state=>{
      const user=sessionUser(state,token);
      if(!validUser(user))return error("auth","Войдите через MAX.");
      const c=shops.retail;
      const orders=Object.values(state.retail?.orders||{}).filter(x=>x.buyerUserId===user.id).reverse().slice(0,40)
        .map(row=>({...publicOrder(row),payment:info(c,user,state.yapayOrders?.[row.yapayId]),
          payable:retailPrice(state,user,row,c),split:!!c?.split,test:c?.mode==="sandbox"}));
      return {ok:true,orders};
    });
  }

  async function start(token,body){
    if(!body||!["subscription","retail"].includes(body.kind))return unavailable();
    const cfg=shops[body.kind];
    const held=await withState(s=>reserve(s,sessionUser(s,token),body,cfg));
    if(!held.ok)return held;
    const o=held.order,total=o.rub+".00";
    const back="https://max.ru/id402810962699_bot?startapp="+(o.kind==="subscription"?"subscribe":"orders");
    const payload={orderId:o.id,currencyCode:"RUB",ttl:1800,fiscalContact:body.email,
      availablePaymentMethods:cfg.split&&o.rub>=16?["CARD","SPLIT"]:["CARD"],
      cart:{items:[{productId:o.sku,title:o.title,quantity:{count:"1"},total,receipt:{tax:cfg.tax}}],total:{amount:total}},
      redirectUrls:{onSuccess:back,onAbort:back,onError:back}};
    let url;
    try{url=link(cfg,(await request(cfg,transport,o.id,payload)).paymentUrl);}catch{}
    if(!url)return error("verify","Сверяем заказ с Яндексом. Обновите статус до повторной оплаты.");
    return withState(s=>{
      const row=s.yapayOrders[o.id];
      if(!row||row.state!=="creating"||!configs(cfg,row))return conflict();
      Object.assign(row,{url,state:"pending",stage:"PENDING",due:Date.now()+6000});
      const user=sessionUser(s,token);
      return user?.id===row.userId&&allowed(cfg,user)?{ok:true,payment:info(cfg,user,row)}:unavailable();
    });
  }

  async function sync(id,token,worker=false){
    if(typeof id!=="string"||!id.startsWith("mp-")||!uuid.test(id.slice(3)))return unavailable();
    const job=await withState(s=>{
      const o=s.yapayOrders?.[id],cfg=shops[o?.kind],now=Date.now();
      if(!o || !configs(cfg,o))return unavailable();
      if(!worker){
        const user=sessionUser(s,token);
        if(!allowed(cfg,user)||o.userId!==user.id)return unavailable();
      }
      if(o.due>now||o.lease>now||!follow(o))return {ok:true};
      o.lease=now+30000;o.tries++;
      return {ok:true,order:{...o}};
    });
    if(!job.order)return job;
    const o=job.order,cfg=shops[o.kind];
    let result=null;
    try{
      const data=await request(cfg,transport,id);
      if(data)result=status(cfg,o,data);
      else if(o.state==="creating"&&Date.now()-o.created>2100000)result={stage:"NOT_CREATED"};
    }catch{}
    return withState(s=>{
      const row=s.yapayOrders?.[id];
      if(row&&configs(cfg,row)&&row.tries===o.tries&&row.state===o.state)apply(s,row,result);
      return {ok:true};
    });
  }

  let busy=false;
  async function tick(){
    if(!enabled||busy)return;
    busy=true;
    try{
      const ids=await withState(s=>{
        const now=Date.now();
        return registry(s).filter(o=>configs(shops[o.kind],o)&&o.due<=now&&!(o.lease>now)&&
          follow(o))
          .sort((a,b)=>a.due-b.due).slice(0,8).map(o=>o.id);
      });
      await Promise.allSettled(ids.map(id=>sync(id,null,true)));
    }finally{busy=false;}
  }
  return {enabled,subscription,orders,start,check:(token,id)=>sync(id,token),tick};
}
