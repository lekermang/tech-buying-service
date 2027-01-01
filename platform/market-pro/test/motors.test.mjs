import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { emptyState,saveState,loadState } from "../src/store.mjs";
import { registerUser,createDraftFromText,confirmDrafts } from "../src/market.mjs";
import { searchExchange,postCommunityMessage,postChatMessage } from "../src/exchange.mjs";
import { privateDesk,blockedMessage,motorFeed } from "../src/motors.mjs";
import { createMarketServer } from "../src/server.mjs";
import "../web/motors.js";
const image="data:image/jpeg;base64,/9j/2Q==";
const seed={motor:{kind:"car",make:"Kia",model:"Rio",year:"2018",km:"89000",article:"AB-234",prefix:"Z94C241B"},condition:"хорошее",price:3100000,city:"Калуга",photos:[image]};
function actor(s,id){
  const u=registerUser(s,{maxUserId:id,accountType:"seller",city:"Калуга",name:"Тест"+id});
  s.sessions[u.sessionId].verifiedMaxId=id;
  return u;
}
test("авто • создание с фото, цена выше 2 млн, фильтры, исключение проданных",()=>{
  const s=emptyState(),a=actor(s,111);
  const x=createDraftFromText(s,a.user,"Левый руль",seed);
  assert.ok(x.ok,x.message);
  assert.equal(x.drafts[0].price,3100000);
  assert.equal(motorFeed(searchExchange(s,{category:"auto"},null)).length,0);
  const pub=confirmDrafts(s,a.user,[x.drafts[0].id],{priorityBuyout:false});
  assert.ok(pub.ok);
  const rows=motorFeed(searchExchange(s,{category:"auto"},null));
  assert.equal(rows.length,1);
  assert.equal(MarketMotors.filter(rows,{q:"KIA AB234",year:"2018",max:3100000},"Z94C241B123456789").length,1);
  assert.equal(MarketMotors.filter(rows,{},"XTA11111111111111").length,0);
  for (const f of [{kind:"bike"},{city:"Москва"},{q:"AW"},{min:3300000},{year:"2020"},{max:500000}])assert.equal(MarketMotors.filter(rows,f).length,0);
  assert.doesNotMatch(JSON.stringify(rows),/userId|ownerId|sellerName|phone|sellerId|contact|replies/i);
  s.listings[pub.listings[0].id].status="sold";
  assert.equal(motorFeed(searchExchange(s,{},null)).length,0);
});
test("авто • формат VIN, контакты, дата и обязательные поля",()=>{
 const s=emptyState(),a=actor(s,123);
 for(const d of [{price:-1},{photos:[]},{motor:{...seed.motor,year:2099}},{motor:{...seed.motor,make:""}},{motor:{...seed.motor,kind:"unknown"}},{motor:{...seed.motor,prefix:"Z94C241B123456789"}},{motor:{...seed.motor,spec:"www.example.com"}}]){
   assert.equal(createDraftFromText(s,a.user,"Без дефектов",{...seed,...d}).ok,false);
 }
 for (const kind of Object.keys(MarketMotors.types))assert.equal(createDraftFromText(s,a.user,"Проверка "+kind,{...seed,motor:{...seed.motor,kind}}).ok,true);
 assert.doesNotMatch(JSON.stringify(s.drafts),/Z94C241B123456789/);
});
test("общение • отклоняем рекламу, внешние и замаскированные ссылки, телефоны и VIN",()=>{
 for(const t of ["https://example.com","сайт.рф","vk.com/x","t.me/list","max.ru/join/test","www.site.org","t[.]me/name","заработок без вложений","Промокод ALFA","Подпишись\nна канал","Скидываю t. me/x","Подпишись на мой канал","@example","8 (999) 555-22-33","ул. Кирова 11","Z94C241B123456789","t\u200b.me/X"]){
  const s=emptyState(),a=actor(s,1);
  s.chats={c:{sellerId:a.user.id,buyerId:"buyer",messages:[]}};
  assert.ok(blockedMessage(t),t);
  assert.equal(postCommunityMessage(s,a.user,"auto",t).ok,false,t);
  assert.equal(postChatMessage(s,a.user,"c",t).ok,false,t);
  assert.equal(s.chats.c.messages.length,0);
 }
 for(const t of ["Калуга. Фара для Kia Rio 2018 подходит?","Размер 205/55 R16","Посмотрите деталь 18855-10060","На батарее 82%. Есть коробка?"])assert.equal(blockedMessage(t),"",t);
});
test("обращение • только автор и владелец, без рассылки текста, без попадания на витрину",()=>{
 const s=emptyState(),a=actor(s,12),b=actor(s,15);
 const body={topic:"jewelry",text:"У кольца стёрлась проба. Как проверить?",consent:true};
 assert.equal(privateDesk(s,a.user,false,{...body,consent:false}).ok,false);
 assert.equal(privateDesk(s,a.user,false,{...body,text:"https://example.com"}).ok,false);
 const r=privateDesk(s,a.user,false,body);
 assert.ok(r.ok,r.message);assert.equal(privateDesk(s,b.user,false).items.length,0);
 assert.equal(privateDesk(s,null,true).items.length,1);
 assert.equal(privateDesk(s,b.user,false,{id:r.item.id,text:"чужой"}).ok,false);
 assert.equal(privateDesk(s,null,true,{id:r.item.id,text:"Можно проверить очно."}).ok,true);
 assert.equal(privateDesk(s,a.user,false).items[0].reply,"Можно проверить очно.");
 assert.equal(searchExchange(s,{},null).length,0);
 assert.doesNotMatch(JSON.stringify(s.maxOutbox),/кольца|очно/);
});
test("HTTP • пользователь, гость и кабинет владельца, сохранение после перезапуска",async()=>{
 const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),"market-motors-"));
 const s=emptyState(),a=actor(s,777),b=actor(s,778);await saveState(dataDir,s);
 const srv=createMarketServer({dataDir,ownerToken:"desk-testing",enableLiveSync:false,requireMaxAuth:true});
 await new Promise(r=>srv.listen(0,"127.0.0.1",r));
 try{
  const http=(p,key="",body)=>fetch(`http://127.0.0.1:${srv.address().port}${p}`,{headers:{"x-market-token":key,"content-type":"application/json"},method:body?"POST":"GET",body:body&&JSON.stringify(body)});
  const call=(...p)=>http(...p).then(r=>r.json());
  assert.equal((await http("/api/questions")).status,401);
  assert.equal((await http("/api/owner/questions",b.sessionId)).status,401);
  const q=await call("/api/questions",a.sessionId,{consent:true,topic:"jewelry",text:"Какова процедура оценки кольца?"});
  assert.ok(q.ok,q.message);
  assert.equal((await call("/api/questions",b.sessionId)).items.length,0);
  assert.equal((await call("/api/owner/questions","desk-testing")).items[0].id,q.item.id);
  assert.ok((await call("/api/owner/questions","desk-testing",{id:q.item.id,text:"Проверим изделие при встрече."})).ok);
  assert.match((await call("/api/questions",a.sessionId)).items[0].reply,/Проверим/);
  const d=await call("/api/draft",a.sessionId,{...seed,text:"Без дефектов"});
  assert.ok(d.ok,d.message);
  assert.ok((await call("/api/publish",a.sessionId,{priorityBuyout:false,draftIds:[d.drafts[0].id]})).ok);
  const rows=await call("/api/auto");
  assert.equal(rows.items.length,1);
  assert.equal((await http("/api/auto-photo/"+rows.items[0].id)).headers.get("content-type"),"image/jpeg");
  for(const p of ["/auto","/ask","/motors.css","/motors.js","/assets/motors.jpg"])assert.equal((await http(p)).status,200);
  assert.equal((await loadState(dataDir)).inquiries.length,1);
 }finally{srv.close();await fs.rm(dataDir,{recursive:true,force:true})}
});
