import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {emptyState} from "../src/store.mjs";
import {yandexPay,shop} from "../src/yapay.mjs";
import {attachReceipt,reviewTransfer,createInvoice,registerUser,tariffOf,bindSuperOwner} from "../src/market.mjs";
import {cancelBill,plans,ownerPayments,membership,DAY} from "../src/subscriptions.mjs";
import {ensureRetailState,createRetailOrder,updateRetailOrder} from "../src/retail.mjs";
import "../web/prices.js";
import "../web/subscription.js";

const mid="11111111-2222-4333-8444-555555555555", rmid="22222222-2222-4333-8444-555555555555";
function vars(prefix,merchant,allowed){
  return Object.fromEntries(Object.entries({MERCHANT_ID:merchant,API_KEY:"test-no-network-key",MODE:"production",
    TAX:"6",ALLOWED:allowed,SPLIT:"yes",RECEIPTS:"provider",LIVE:"yes"}).map(([k,v])=>[prefix+k,v]));
}
function setup(overrides={}){
  const env={...vars("MARKET_YAPAY_",mid,"PRO,BUSINESS,PREMIUM"),...vars("MARKET_RETAIL_YAPAY_",rmid,"phone1"),...overrides};
  const state=emptyState();
  const reg=(id,role="reseller")=>registerUser(state,{name:"test",city:"Калуга",role,maxUserId:id});
  const {user,sessionId:token}=reg(100);
  const other=reg(101);
  const posts=[],cfg={stage:"PENDING",fields:{},ops:[]};
  const sandbox=env.MARKET_YAPAY_MODE==="sandbox";
  const origin=sandbox?"https://sandbox.pay.yandex.ru":"https://pay.yandex.ru";
  const url=origin+"/web/checkout/order";
  let queue=Promise.resolve();
  const withState=fn=>{const run=queue.then(()=>fn(state));queue=run.catch(()=>{});return run;};
  const yp=yandexPay(withState,{env,transport:async (target,options)=>{
    assert.equal(options.redirect,"error");
    assert.equal(options.headers.Authorization,"Api-Key "+(sandbox?mid:env.MARKET_YAPAY_API_KEY));
    assert.ok(target.startsWith(origin+"/api/merchant/v1/orders"));
    if(options.method==="POST"){
      posts.push(JSON.parse(options.body));
      if(cfg.timeout)throw Error("timeout");
      return Response.json({status:"success",data:{paymentUrl:cfg.url||url}});
    }
    const o=state.yapayOrders[target.split("/").pop()];
    return Response.json({status:"success",data:{order:{orderId:o.id,merchantId:o.merchant,
      paymentStatus:cfg.stage,currencyCode:"RUB",orderAmount:o.rub+".00",paymentUrl:url,...cfg.fields},operations:cfg.ops}});
  }});
  const start=(args={},t=token)=>yp.start(t,{kind:"subscription",intent:randomUUID(),email:"client@example.org",expected:500,days:30,tariff:"PRO",...args});
  const latest=()=>Object.values(state.yapayOrders||{}).at(-1);
  const sync=async(stage,fields={})=>{
    cfg.stage=stage;cfg.fields=fields;
    latest().due=0;
    await yp.tick();
  };
  return {state,reg,user,token,other,posts,cfg,yp,start,latest,sync,env,url};
}
test("Inactive until configured, no credential fallback",async()=>{
  const {env,yp,start}=setup({MARKET_YAPAY_LIVE:"",MARKET_RETAIL_YAPAY_MODE:"off"});
  assert.equal(yp.enabled,false);
  assert.equal(shop(env,"MARKET_YAPAY_"),null);
  assert.equal((await start()).ok,false);
  assert.equal(shop({...env,MARKET_YAPAY_MODE:"sandbox"},"MARKET_YAPAY_"),null);
});
test("Authenticated plan price, no cash receipt override or repeat checkout",async()=>{
  const {state,user,token,other,posts,yp,start,latest}=setup();
  assert.equal((await start({expected:1})).ok,false);
  assert.equal((await start({days:1})).ok,false);
  assert.equal((await start({},"bad")).ok,false);
  const rr=await Promise.all([start({amount:1}),start()]);
  assert.equal(rr.filter(x=>x.ok).length,1);
  assert.equal(posts.length,1);
  const b=state.invoices[latest().target];
  assert.equal(posts[0].cart.total.amount,"500.00");
  assert.deepEqual(posts[0].availablePaymentMethods,["CARD","SPLIT"]);
  assert.equal(posts[0].cart.items[0].receipt.tax,6);
  assert.equal((await yp.check(other.sessionId,latest().id)).ok,false);
  assert.equal(yp.subscription(state,other.user).order,null);
  assert.equal(createInvoice(state,user).ok,false);
  assert.equal(cancelBill(state,user,b.id).ok,false);
  assert.equal(attachReceipt(state,user,b.id,"receipt222").ok,false);
  assert.equal(reviewTransfer(state,{invoiceId:b.id,action:"confirm"},"owner").ok,false);
  assert.equal(membership(state,user,tariffOf(state,user),true).bank,undefined);
  assert.equal(ownerPayments(state).open[0].method,"yapay");
  assert.ok(!(JSON.stringify(state).includes("test-no-network-key")||JSON.stringify(state).includes("client@example.org")));
  assert.ok((await yp.check(token,latest().id)).ok);
});
test("No duplicate after CAPTURED. Trial, time and discounts preserved",async()=>{
  const {state,user,start,sync,latest,posts}=setup();
  const intent=randomUUID();
  user.bonusRub=50;
  const trial=Date.parse(user.trialUntil);
  assert.equal((await start({expected:450,intent})).ok,true);
  await sync("CAPTURED");
  assert.equal(user.bonusRub,0);assert.equal(user.tariff,"PRO");
  assert.equal(Date.parse(user.tariffUntil),trial+30*DAY);
  await sync("CAPTURED");assert.equal(Date.parse(user.tariffUntil),trial+30*DAY);
  assert.equal(ownerPayments(state).revenue,450);assert.equal(latest().state,"paid");
  assert.equal((await start({expected:500,intent})).ok,false);
  assert.equal(posts.length,1);
  await sync("REFUNDED");
  assert.equal(ownerPayments(state).revenue,0);
  assert.equal(latest().state,"refunded");
});
test("No grant on status, identity, amount or currency mismatch",async()=>{
  const {sync,start,user,cfg,latest}=setup();
  await start();
  for(const s of ["PENDING","AUTHORIZED","CONFIRMED","INVALID"])await sync(s);
  for(const fields of [{merchantId:rmid},{orderId:"other"},{orderAmount:"500.009"},{orderAmount:"1.00"},{currencyCode:"USD"}])await sync("CAPTURED",fields);
  cfg.ops=[{operationType:"REFUND",status:"PENDING"}];await sync("CAPTURED");
  assert.equal(user.tariff,"FREE");
  await sync("FAILED");assert.equal(latest().state,"cancelled");
  assert.equal((await start()).ok,true);
});
test("Private seller and owner stay free, sandbox is isolated",async()=>{
  const {reg,state,other,yp,user,start,sync,latest}=setup({MARKET_YAPAY_MODE:"sandbox",MARKET_YAPAY_TESTER:"100"});
  bindSuperOwner(state,other.user.maxUserId);
  assert.equal(yp.subscription(state,other.user),null);
  assert.equal(yp.subscription(state,reg(999,"private").user),null);
  assert.equal((await start()).ok,true);
  await sync("CAPTURED");assert.equal(latest().state,"tested");
  assert.equal(user.tariff,"FREE");assert.equal(ownerPayments(state).revenue,0);
});
test("Timeout and unsafe links stay pending and can recover via GET",async()=>{
  for(const o of [{timeout:true},{url:"https://pay.yandex.ru.invalid/pay"},{url:"https://pay.yandex.ru@invalid.example/path"}]){
    const {start,cfg,sync,latest,posts,url}=setup();
    Object.assign(cfg,o);
    assert.equal((await start()).ok,false);assert.equal((await start()).ok,false);
    await sync("PENDING");assert.equal(latest().url,url);assert.equal(posts.length,1);
    await sync("VOIDED");assert.equal(latest().state,"cancelled");
  }
});
test("All tariffs are priced on server, Split never offered on 1 RUB",async()=>{
  for(const tariff of ["BUSINESS","PREMIUM","PRO"]){
    const {state,user,start,posts}=setup();
    if(tariff==="PRO")user.bonusRub=500;
    const plan=plans(state.settings,user).find(x=>x.code===tariff);
    assert.equal((await start({tariff,expected:plan.amountRub})).ok,true);
    assert.equal(posts[0].availablePaymentMethods.includes("SPLIT"),tariff!=="PRO");
  }
});
function retail(t){
  const {state,user}=t;
  const r=ensureRetailState(state);
  r.products.phone1={id:"phone1",stock:"kaluga",title:"Телефон",supplierPrice:20000,kalugaQty:1,updatedAt:new Date().toISOString()};
  return ()=>createRetailOrder(state,{productId:"phone1",consent:true,phone:"test",name:"test",qty:1},Date.now(),user).order.id;
}
test("Store pickup requires confirmed stock, separate merchant, single reservation",async()=>{
  const t=setup(),{state,other,start,token,posts,yp,latest,sync}=t;
  const add=retail(t),a=add(),b=add();
  const body={kind:"retail",orderId:a,expected:23000};
  assert.equal((await start(body)).ok,false);
  for(const id of [a,b])updateRetailOrder(state,id,"confirmed");
  assert.equal((await start(body,other.sessionId)).ok,false);
  assert.equal((await start({...body,expected:3})).ok,false);
  assert.equal((await start(body)).ok,true);
  assert.equal(latest().merchant,rmid);
  assert.equal((await start({...body,orderId:b})).ok,false);
  assert.equal(updateRetailOrder(state,b,"issued").ok,false);
  assert.equal(updateRetailOrder(state,a,"cancelled").ok,false);
  assert.equal((await yp.orders(other.sessionId)).orders.length,0);
  assert.equal(posts[0].cart.total.amount,"23000.00");
  await sync("CAPTURED");
  assert.equal((await yp.orders(token)).orders.find(x=>x.id===a).payment.state,"paid");
  assert.equal(state.retail.orders[a].status,"confirmed");
  assert.equal(updateRetailOrder(state,a,"issued").ok,true);
  assert.equal(updateRetailOrder(state,a,"issued").ok,false);
  assert.equal(state.retail.products.phone1.kalugaQty,0);
  assert.equal(t.user.tariff,"FREE");
});
test("Retail order rejects expired, changed, bulk or unlisted products",async()=>{
  const t=setup(),id=retail(t)(),r=t.state.retail;
  updateRetailOrder(t.state,id,"confirmed");
  const buy=()=>t.start({kind:"retail",orderId:id,expected:23000});
  r.orders[id].qty=2;assert.equal((await buy()).ok,false);r.orders[id].qty=1;
  r.products.phone1.supplierPrice=22000;assert.equal((await buy()).ok,false);
  r.products.phone1.supplierPrice=20000;r.products.phone1.updatedAt=new Date(0).toISOString();
  assert.equal((await buy()).ok,false);
  r.orders[id].productId="missing";assert.equal((await buy()).ok,false);
  assert.equal(t.posts.length,0);
});
test("Subscription interface preserves bank option and hides stale transfer controls",async()=>{
  const {yp,user,state,start}=setup();
  const html=()=>MarketSubscription.personal({user},{...membership(state,user,tariffOf(state,user),true),yapay:yp.subscription(state,user)},{});
  assert.match(html(),/Яндекс Пэй/);assert.match(html(),/Счёт для перевода/);
  await start();
  assert.match(html(),/Проверить оплату/);assert.match(html(),/Вернуться к оплате/);
  assert.doesNotMatch(html(),/Номер банковской операции/);
});

test("Partial refund keeps pickup blocked until final reconciliation",async()=>{
  const t=setup(),add=retail(t),a=add(),b=add();
  const buy=orderId=>t.start({kind:"retail",orderId,expected:23000});
  for(const id of [a,b])updateRetailOrder(t.state,id,"confirmed");
  assert.ok((await buy(a)).ok);
  await t.sync("CAPTURED");await t.sync("PARTIALLY_REFUNDED");
  assert.equal(t.latest().state,"partial");
  assert.equal((await buy(b)).ok,false);
  assert.equal(updateRetailOrder(t.state,a,"issued").ok,false);
  await t.sync("CAPTURED");assert.equal(t.latest().state,"partial");
  await t.sync("REFUNDED");assert.equal(t.latest().state,"refunded");
  assert.ok((await buy(b)).ok);
});

test("HTTP checkout survives a server restart and rejects a client success flag",async()=>{
  const {createMarketServer}=await import("../src/server.mjs");
  const {saveState,loadState}=await import("../src/store.mjs");
  const fs=await import("node:fs/promises"),os=await import("node:os"),path=await import("node:path");
  const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),"mp-yp-"));
  const {state,user,token,other}=setup();
  let server,base,created,stage="PENDING";
  const paymentTransport=async (target,options)=>{
    if(options.method==="POST"){
      created=JSON.parse(options.body);
      return Response.json({status:"success",data:{paymentUrl:"https://pay.yandex.ru/web/checkout/123"}});
    }
    return Response.json({status:"success",data:{order:{orderId:created.orderId,merchantId:mid,
      currencyCode:"RUB",orderAmount:created.cart.total.amount,paymentStatus:stage}}});
  };
  async function boot(){
    server=createMarketServer({dataDir,ownerToken:"test",botToken:"",requireMaxAuth:true,enableLiveSync:false,
      paymentEnv:vars("MARKET_YAPAY_",mid,"PRO"),paymentTransport});
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    base="http://127.0.0.1:"+server.address().port;
  }
  const stop=()=>new Promise(resolve=>server.close(resolve));
  const req=(route,body,access=token)=>fetch(base+"/api/"+route,{method:body?"POST":"GET",
    headers:{"content-type":"application/json",authorization:"Bearer "+access},
    body:body?JSON.stringify(body):undefined});
  try{
    await saveState(dataDir,state);
    await boot();
    const sub=await req("subscription");
    assert.match(sub.headers.get("cache-control"),/no-store/);
    const offer=(await sub.json()).offers.find(x=>x.code==="PRO");
    const payload={intent:randomUUID(),email:"test@example.org",kind:"subscription",tariff:"PRO",expected:offer.amountRub,days:offer.days};
    const results=await Promise.all([req("yapay/start",payload),req("yapay/start",payload)]);
    assert.equal(results.filter(x=>x.ok).length,1);
    const id=created.orderId;
    assert.equal((await req("yapay/check",{id},other.sessionId)).ok,false);
    await stop();
    const saved=await loadState(dataDir);
    assert.ok(saved.yapayOrders[id]);
    saved.yapayOrders[id].due=0;await saveState(dataDir,saved);
    await boot();
    assert.ok((await req("yapay/check",{id,paid:true,status:"CAPTURED"})).ok);
    await stop();
    const pending=await loadState(dataDir);
    assert.equal(pending.users[user.id].tariff,"FREE");
    assert.equal(pending.yapayOrders[id].state,"pending");
    pending.yapayOrders[id].due=0;await saveState(dataDir,pending);
    stage="CAPTURED";await boot();
    assert.ok((await req("yapay/check",{id})).ok);
    const paid=await loadState(dataDir);
    assert.equal(paid.users[user.id].tariff,"PRO");
    assert.equal(paid.yapayOrders[id].state,"paid");
    assert.equal((await req("yapay/orders",null,"missing")).status,401);
  }finally{
    if(server?.listening)await stop();
    await fs.rm(dataDir,{recursive:true,force:true});
  }
});


import {destination,newDestination} from "../src/subscriptions.mjs";
test("Маршрут выплат Сбера меняется только для того же ИП и открытого счёта",()=>{
 const st=emptyState(), b=st.settings.bank;
 assert.equal(b.bik,"043304609");
 assert.equal(b.corr,"30101810500000000609");
 const old={...b,method:"account",bankName:"Калужское",bik:"042908612",corr:"30101810100000000612"};
 const before=structuredClone(old);
 const invoice={status:"pending",destination:old};
 const next=destination(st,invoice);
 assert.equal(next.account,old.account);
 assert.equal(next.bik,b.bik);
 assert.equal(next.corr,b.corr);
 assert.deepEqual(old,before);
 assert.equal(destination(st,{...invoice,status:"paid"}).bik,old.bik);
 for (const k of ["inn","account","recipient","bik","corr","method"]) {
   const other={...old,[k]:"other"};
   assert.deepEqual(destination(st,{...invoice,destination:other}),other);
 }
 const cfg=process.env.MARKET_PRO_SBER;
 try {
   delete process.env.MARKET_PRO_SBER;
   const fresh=newDestination({bank:old});
   assert.equal(fresh.bik,b.bik);
   assert.equal(fresh.account,b.account);
 } finally {
   if(cfg!==undefined)process.env.MARKET_PRO_SBER=cfg;
 }
});

test("Короткие ссылки Яндекса из /orders проверяются отдельно для каждой среды",async()=>{
  for (const test of [true,false]){
    const vars=test?{MARKET_YAPAY_MODE:"sandbox",MARKET_YAPAY_TESTER:"100"}:{};
    const host=test?"sandbox.pay.ya.ru":"pay.ya.ru";
    const opposite=test?"pay.ya.ru":"sandbox.pay.ya.ru";
    const s=setup(vars);
    s.cfg.url="https://"+host+"/l/demo";
    assert.equal((await s.start()).payment.url,s.cfg.url);
    for(const url of ["https://"+opposite+"/l/demo","https://"+host+".example.org/l/demo","https://pay.ya.ru@"+host+"/l/demo","http://"+host+"/l/demo"]){
      const o=setup(vars);
      o.cfg.url=url;
      assert.equal((await o.start()).ok,false);
    }
  }
});
