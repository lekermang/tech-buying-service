import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {emptyState,saveState} from "../src/store.mjs";
import {createMarketServer} from "../src/server.mjs";
import {registerUser,createDraftFromText,confirmDrafts,reserveListing,settleReferrals,attachReceipt,reviewTransfer,createInvoice} from "../src/market.mjs";
import {plans,DAY} from "../src/subscriptions.mjs";
import {acceptOffer,searchExchange,referralStats} from "../src/exchange.mjs";
import {createAuction,bidAuction,tickAuctions,listAuctions,promoteListing} from "../src/trade.mjs";
import {estimate,estimates,clock,setBuyoutAlerts,setWatch,priceTimeline,overview,highlights,postIdeas,shelfExport} from "../src/club.mjs";
import {publicRetailProduct,applyRetailImport} from "../src/retail.mjs";
import "../web/prices.js";

const photo="data:image/jpeg;base64,/9j/2Q==";
const account=(s,n,opts={})=>registerUser(s,{name:"Клиент "+n,role:"reseller",city:"Калуга",maxUserId:n,...opts});
function setup(){
  const s=emptyState();
  const seller=account(s,41,{role:"private"}).user;
  const buyer=account(s,42).user,other=account(s,43).user;
  return {s,seller,buyer,other};
}
function publish(s,u,body={}){
  const r=createDraftFromText(s,u,"Фильтр масляный",{single:true,motor:{kind:"parts",make:"Kia",model:"Rio",article:"26300-35505",year:2019},price:1800,photos:[photo],condition:"новое",...body});
  assert.ok(r.ok,r.message);
  const x=confirmDrafts(s,u,[r.drafts[0].id],{priorityBuyout:false});
  assert.ok(x.ok,x.message);
  return x.listings[0];
}
function pay(s,u,plan="PRO",now=Date.now()){
  const b=createInvoice(s,u,plan,now).invoice;
  assert.ok(attachReceipt(s,u,b.id,"OPER1122"+u.maxUserId).ok);
  assert.equal(u.tariff,"FREE");
  const check={action:"confirm",revision:b.revision,invoiceId:b.id,amountRub:b.amountRub,verified:true,bankReference:"BANK0155"+u.maxUserId};
  assert.ok(!reviewTransfer(s,{...check,verified:false},"owner",now).ok);
  assert.ok(reviewTransfer(s,check,"owner",now).ok);
  assert.ok(!reviewTransfer(s,check,"owner",now).ok);
  return b;
}

test("Авто · фильтр по артикулу и марке, валидация года и фото",()=>{
  const {s,seller}=setup();
  const lot=publish(s,seller);
  assert.equal(searchExchange(s,{q:"2630035505",category:"auto"})[0].id,lot.id);
  assert.equal(searchExchange(s,{q:"rio"})[0].motor.article,"26300-35505");
  assert.deepEqual(searchExchange(s,{category:"pc"}),[]);
  for(const opts of [{motor:{kind:"parts",make:"Opel",year:1700}},{motor:{kind:"parts",make:"Opel",article:"@contact"}},{photos:[]}]){
    const r=createDraftFromText(s,seller,"Фара",{category:"auto",single:true,price:2000,motor:{kind:"parts",make:"Opel"},photos:[photo],...opts});
    assert.equal(r.ok,false);
  }
});

test("Торги · 5 минут, согласие покупателя, приватные ставки, явный выбор и одна бронь",()=>{
  const {s,seller,buyer,other}=setup();
  const lot=publish(s,seller);
  assert.ok(!setBuyoutAlerts(s,seller,{consent:true}).ok);
  assert.ok(!setBuyoutAlerts(s,buyer,{consent:false}).ok);
  assert.ok(setBuyoutAlerts(s,buyer,{consent:true,category:"auto",max:2000,city:"Калуга"}).ok);
  const now=Date.now(),a=createAuction(s,seller,{listingId:lot.id,quick:true},now).auction;
  assert.equal(Date.parse(a.endsAt)-now,300000);
  assert.equal(s.notifications.filter(n=>n.type==="auction_start").length,1);
  assert.equal(createAuction(s,seller,{listingId:lot.id,quick:true}).code,"exists");
  assert.ok(!bidAuction(s,seller,a.id,2000).ok);
  assert.ok(!bidAuction(s,buyer,a.id,1800).ok);
  assert.ok(bidAuction(s,buyer,a.id,1900).ok);
  assert.equal(bidAuction(s,buyer,a.id,2000).code,"leading");
  assert.ok(bidAuction(s,other,a.id,2100).ok);
  assert.ok(bidAuction(s,buyer,a.id,2200).ok);
  assert.equal(reserveListing(s,other,lot.id).code,"auction");
  const pub=listAuctions(s).items[0];
  assert.equal(pub.bidCount,3);
  assert.ok(!JSON.stringify(pub).includes(buyer.id));
  assert.equal(listAuctions(s,buyer).items[0].leading,true);
  tickAuctions(s,now+300000);
  assert.ok(!bidAuction(s,buyer,a.id,2400,now+300001).ok);
  assert.equal(s.listings[lot.id].status,"exchange");
  assert.equal(Object.keys(s.deals).length,0);
  const offers=s.listings[lot.id].offers;
  assert.equal(offers.length,2);
  const selected=offers.find(o=>o.userId===other.id);
  assert.ok(!acceptOffer(s,buyer,lot.id,selected.id).ok);
  const accepted=acceptOffer(s,seller,lot.id,selected.id);
  assert.ok(accepted.chatId);
  assert.equal(s.deals[accepted.dealId].price,2100);
  assert.equal(s.deals[accepted.dealId].buyerId,other.id);
  assert.ok(!acceptOffer(s,seller,lot.id,selected.id).ok);
  assert.equal(Object.keys(s.deals).length,1);
});

test("Оценка · закрытая переписка, отмена, срок хранения и повтор после потери связи",()=>{
  const {s,seller,buyer,other}=setup();
  const now=Date.now();
  const input={action:"new",kind:"Кольцо",grade:"585",weight:3.1,photo,request:"abc_test_167",consent:true};
  assert.ok(!estimate(s,seller,{...input,consent:false}).ok);
  assert.ok(!estimate(s,seller,{...input,note:"https://example.org"}).ok);
  const q=estimate(s,seller,input,false,now);
  assert.ok(q.id);
  assert.equal(estimate(s,seller,input).id,q.id);
  assert.deepEqual(estimates(s,buyer).items,[]);
  assert.equal(estimates(s,other,true).items.length,1);
  assert.ok(!JSON.stringify(estimates(s,seller)).includes(photo));
  assert.equal(estimate(s,buyer,{action:"photo",id:q.id}).code,"forbidden");
  assert.equal(estimate(s,other,{action:"photo",id:q.id},true).photo,photo);
  const ans={action:"answer",id:q.id,reply:"Нужно уточнить пробу."};
  assert.ok(!estimate(s,seller,ans).ok);
  assert.ok(estimate(s,other,ans,true,now).ok);
  assert.equal(estimates(s,seller).items[0].reply,ans.reply);
  assert.ok(!estimate(s,other,ans,true).ok);
  clock(s,now+DAY+1);
  assert.equal(s.estimates[q.id].photo,"");
  const next=estimate(s,seller,{...input,request:"abc_test_168"});
  assert.ok(estimate(s,seller,{action:"cancel",id:next.id}).ok);
  assert.equal(s.estimates[next.id].photo,"");
  assert.deepEqual(searchExchange(s,{}),[]);
  clock(s,now+31*DAY);
  assert.deepEqual(estimates(s,seller).items,[]);
});

test("Мои цены · история и падение по рознице +3000, уведомление один раз при наличии",()=>{
  const {s,buyer}=setup();
  const item={category:"iphone-16",title:"iPhone 16 128",model:"iPhone 16",brand:"Apple",stock:"preorder",supplierPrice:70000};
  const now=Date.now();
  const update=(price,stock,ms)=>applyRetailImport(s,[{...item,supplierPrice:price,stock}],{updatedAt:new Date(now+ms).toISOString()});
  update(70000,"preorder",-2000);
  const product=()=>Object.values(s.retail.products)[0];
  const id=product().id;
  assert.ok(!setWatch(s,buyer,{id,max:72000}).ok);
  assert.ok(setWatch(s,buyer,{id,max:72000,stock:true,consent:true}).ok);
  const alerts=()=>s.notifications.filter(n=>n.type==="catalog_watch");
  update(68000,"preorder",-1000);
  clock(s,now);
  assert.equal(alerts().length,0);
  update(68000,"supplier",0);
  clock(s,now);clock(s,now+1000);
  assert.equal(alerts().length,1);
  const history=priceTimeline(s.retail,publicRetailProduct(s.retail,product()));
  assert.deepEqual(history.map(p=>p.price),[71000,73000]);
  assert.equal(highlights(s).drops[0].delta,2000);
  assert.ok(!JSON.stringify(highlights(s)).includes("supplierPrice"));
  assert.ok(!JSON.stringify(postIdeas(s)).includes("68000"));
  assert.ok(setWatch(s,buyer,{id,remove:true}).ok);
  assert.equal(overview(s).watching,0);
});

test("PREMIUM · только после ручной сверки, свой прайс по цене продажи и выделение лота",()=>{
  const {s,buyer}=setup();
  const lot=publish(s,buyer);
  assert.equal(plans(s.settings).find(p=>p.code==="PREMIUM").amountRub,2990);
  assert.equal(promoteListing(s,buyer,lot.id,"pin").code,"premium");
  assert.ok(!shelfExport(s,buyer).ok);
  pay(s,buyer,"PREMIUM");
  assert.equal(overview(s).today,2990);
  assert.ok(promoteListing(s,buyer,lot.id,"pin").ok);
  assert.equal(highlights(s).featured[0].id,lot.id);
  const data=shelfExport(s,buyer);
  assert.match(data.shopUrl,/startapp=shelf_/);
  assert.equal(MarketPrices.build(data,{markup:5000}).items[0].price,1800);
  assert.ok(!JSON.stringify(data).includes(buyer.id));
});

test("Приглашения · пять подтверждённых партнёров, 3 дня ожидания и бонусы без дублей",()=>{
  const {s,buyer}=setup();
  const now=Date.now();
  for(let i=0;i<5;i++){
    const u=account(s,80+i,{referralCode:buyer.referralCode}).user;
    pay(s,u,"PRO",now);
  }
  settleReferrals(s,now+2*DAY);
  assert.equal(referralStats(s,buyer).waiting,5);
  settleReferrals(s,now+3*DAY);settleReferrals(s,now+4*DAY);
  assert.equal(referralStats(s,buyer).days,65);
  assert.equal(buyer.bonusRub,500);
  assert.equal(overview(s).week,2500);
});

test("Сводка · опционально после 21 мск, только закреплённый владелец, без повторов",()=>{
  const {s,buyer}=setup();
  s.settings.superOwnerMaxUserId=buyer.maxUserId;
  const time=Date.parse("2027-01-01T18:05:00Z");
  const sent=()=>s.notifications.filter(n=>n.type==="owner_digest");
  clock(s,time);assert.equal(sent().length,0);
  s.settings.ownerDigest=true;
  clock(s,time-3600000);assert.equal(sent().length,0);
  clock(s,time);clock(s,time+60000);
  assert.equal(sent().length,1);
  assert.equal(sent()[0].userId,buyer.id);
});

test("Кабинет · обычной сессии недостаточно для доступа к заявкам, отчёту и платежам",async t=>{
  const dataDir=await mkdtemp(join(tmpdir(),"market-club-"));
  const s=emptyState(),admin=account(s,600),member=account(s,601);
  s.settings.superOwnerMaxUserId=600;
  s.sessions.verified={...s.sessions[admin.sessionId],verifiedMaxId:600};
  await saveState(dataDir,s);
  const srv=createMarketServer({dataDir,botToken:"",ownerToken:"test-only",requireMaxAuth:true,enableLiveSync:false,publicBaseUrl:""});
  await new Promise(resolve=>srv.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{await new Promise(r=>srv.close(r));await rm(dataDir,{recursive:true,force:true});});
  const get=(route,key)=>fetch("http://127.0.0.1:"+srv.address().port+"/api/"+route,{headers:{"x-market-token":key}});
  for(const path of ["club/desk","payments"]){
    assert.equal((await get(path,"")).status,path==="payments"?403:401);
    assert.equal((await get(path,member.sessionId)).status,403);
    assert.equal((await get(path,admin.sessionId)).status,403);
    assert.equal((await get(path,"verified")).status,200);
  }
});
