import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseBulletin } from "../web/danel-batch.js";
import { createMarketServer } from "../src/server.mjs";
import { emptyState, saveState } from "../src/store.mjs";
import { manageDanel, pairDanel, webImport } from "../src/danel.mjs";
import { applyRetailImport, listRetailCatalog, priceRows } from "../src/retail.mjs";
import { parsePriceLine } from "../src/retail-parse.mjs";

const now=Math.floor(Date.now()/1000)-120;
const category="iPhone 17/AIR/PRO/MAX";
const head="Актуальное наличие и цены с гарантией 14 дней\n✅ - В наличии\n🚗 - Под заказ\nКатегория: ";
const line="🇪🇺 17 Pro 512 Silver - 123400 🚗";
const article=(text, id=31)=>({id,sent:now,text});
const list=()=>({end:34,posts:[article(head+category+"\niPhone 17 PRO nanoSIM+eSIM\n🇪🇺 🇯🇵\n"+line),
  article("🇺🇸 17 Pro 256 White - Цену уточняйте ✅ [PHOTO123] 📸",32),article(head+"LEGO",33)]});
function connect(){
  const state=emptyState();
  const {device}=pairDanel(state,manageDanel(state,"issue").code,Date.now(),"web");
  const test=(groups,check)=>webImport(state,device,{groups,check},check!==undefined);
  return {state,device,test};
}
test("DanEL Web · склейка частей, метки фото, SIM и пустая категория",()=>{
  const parsed=parseBulletin(list());
  assert.deepEqual(parsed.empty,["LEGO"]);
  assert.deepEqual([parsed.rows,parsed.priced,parsed.ask,parsed.supplier,parsed.preorder],[2,1,1,1,1]);
  assert.equal(parsed.groups[0].rows[0].section,"iPhone 17 PRO nanoSIM+eSIM");
  assert.equal(parsed.groups[0].rows[1].photo,123);
  const x=list();x.posts[0].text=head+category+"\niPhone 17 Pro Max Только eSIM "+"🇪🇺 ".repeat(18)+"\n"+line;
  assert.ok(parseBulletin(x).groups[0].rows[0].section.length<40);
});
test("DanEL Web · в обрезанной серии, при повторах, старой дате и постороннем тексте загрузки нет",()=>{
  for(const f of [x=>x.posts.shift(),x=>x.posts.pop(),x=>x.posts[1].id++,x=>x.posts[0].sent-=300000,
    x=>x.posts[1].text=head+category+"\n"+line,x=>x.posts[0].text+="\n@admin",x=>x.posts[1].text="не прайс",
    x=>x.posts[1].text="https://invalid.com - 9999 🚗",x=>x.posts[0].text+="\nЦены - 45000"]) {
    const x=list();f(x);assert.throws(()=>parseBulletin(x));
  }
});
test("DanEL Web · предпросмотр не пишет, сохраняет ID старой карточки и не удваивает наценку",()=>{
  const {state,test}=connect();
  const early=parsePriceLine(line,{category,updatedAt:new Date((now-360)*1000).toISOString()});
  applyRetailImport(state,[early],{full:false});
  const old=listRetailCatalog(state).items[0],before=JSON.stringify(state);
  const {groups}=parseBulletin(list()),r=test(groups);
  assert.equal(JSON.stringify(state),before);
  assert.equal(r.ready,true);assert.equal(r.added,1);
  assert.equal(test(groups,"wrong").ok,false);
  assert.equal(JSON.stringify(state),before);
  const wrong=structuredClone(groups);wrong[0].rows[0].line=line.replace("123400","130000");
  assert.equal(test(wrong,r.check).ok,false);
  assert.equal(test(groups,r.check).committed,true);
  const pub=priceRows(state).rows;
  assert.equal(pub.length,1);assert.equal(pub[0].id,old.id);assert.equal(pub[0].sim,"nano+esim");assert.equal(pub[0].base,126400);
  assert.equal(test(groups).same,1);
  assert.equal(test(groups,r.check).ok,false);
  assert.equal(priceRows(state).rows[0].base,126400);
});
test("DanEL Web · аномальная цена блокирует запись, при резком сокращении стоимость требует проверки",()=>{
  const {state,test}=connect(), {groups}=parseBulletin(list());
  assert.ok(test(groups,test(groups).check).committed);
  const g=groups[0];g.sent++;g.at++;
  g.rows[0].line=line.replace("123400","12340");
  assert.equal(test(groups).largeChanges,1);
  assert.equal(test(groups,test(groups).check).ok,false);
  const first=g.rows.shift();first.line=line;
  assert.ok(test(groups,test(groups).check).committed);
  assert.equal(priceRows(state).rows.length,0);
  assert.equal(listRetailCatalog(state).total,2);
  g.rows.push(first);g.sent++;g.at++;
  assert.ok(test(groups,test(groups).check).committed);
  assert.equal(priceRows(state).rows[0].base,126400);
});
test("DanEL Web · одноразовый код, привязка без вывода ключа, изоляция браузера и отзыв",async t=>{
  const dataDir=await mkdtemp(path.join(os.tmpdir(),"market-web-"));
  const state=emptyState(),{code}=manageDanel(state,"issue"); await saveState(dataDir,state);
  const srv=createMarketServer({dataDir,botToken:"",ownerToken:"test-only",requireMaxAuth:false,publicBaseUrl:"",enableLiveSync:false});
  await new Promise(resolve=>srv.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{ await new Promise(resolve=>srv.close(resolve));await rm(dataDir,{recursive:true,force:true}); });
  const url="http://127.0.0.1:"+srv.address().port+"/api/danel/";
  const request=(op,headers={},body={})=>fetch(url+op,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});
  const id={"x-market-browser":"danel","sec-fetch-site":"same-origin"};
  const pair={...id,"x-market-token":code};
  assert.equal((await request("web/pair",{...pair,"sec-fetch-site":"cross-site"})).status,403);
  const paired=await request("web/pair",pair);
  assert.deepEqual(await paired.json(),{ok:true});
  const header=paired.headers.get("set-cookie");
  assert.match(header,/HttpOnly; Secure; SameSite=Strict/);
  const auth={...id,cookie:header.split(";")[0]};
  assert.equal((await request("web/pair",pair)).status,401);
  assert.equal((await request("web/preview",id)).status,401);
  assert.equal((await request("manage",auth,{action:"issue"})).status,403);
  const {groups}=parseBulletin(list());
  const r=await (await request("web/preview",auth,{groups})).json();
  assert.ok(r.ready);assert.equal((await request("web/apply",auth,{groups,check:r.check})).status,200);
  assert.equal((await request("manage",{"x-market-token":"test-only"},{action:"revoke"})).status,200);
  assert.equal((await request("web/preview",auth,{groups})).status,401);
});
test("DanEL Web · после переименования раздела остаётся свежая карточка Android с корректной маркой",()=>{
  const {state,test}=connect();
  const line="🇪🇺 Vivo X 8/256 Blue - 35000 ✅";
  const old=parsePriceLine(line,{category:"Vivo Tecno Infinix",updatedAt:new Date((now-1000000)*1000).toISOString()});
  const recent=parsePriceLine(line,{category:"Андроид смартфоны",section:"Pixel",updatedAt:new Date((now-3600)*1000).toISOString()});
  assert.equal(recent.brand,"Google");
  applyRetailImport(state,[old,recent],{full:false});
  const id=priceRows(state).rows[0].id;
  const groups=[{category:"Андроид смартфоны",complete:true,sent:now,at:now,rows:[{line}]}];
  const r=test(groups);
  assert.equal(r.removed,1);
  assert.equal(test(groups,r.check).committed,true);
  assert.equal(listRetailCatalog(state).total,1);
  const p=priceRows(state).rows[0];
  assert.equal(p.id,id);assert.equal(p.brand,"Vivo");assert.equal(p.base,38000);
});
test("Витрина · счётчики учитывают фильтр модели и позволяют сменить наличие",()=>{
  const {state,test}=connect(), {groups}=parseBulletin(list());
  test(groups,test(groups).check);
  const cat=listRetailCatalog(state,{stock:"supplier",q:"Pro"});
  assert.equal(cat.total,1);
  assert.deepEqual(cat.stockCounts,{all:2,kaluga:0,supplier:1,preorder:1,ask:0});
  assert.equal(listRetailCatalog(state,{q:"White"}).stockCounts.all,1);
});
