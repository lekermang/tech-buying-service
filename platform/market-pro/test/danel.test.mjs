import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { acceptsDanel, manageDanel, pairDanel, syncDanel } from "../src/danel.mjs";
import { createMarketServer } from "../src/server.mjs";
import { emptyState, saveState } from "../src/store.mjs";
import { registerUser,bindSuperOwner } from "../src/market.mjs";
import { applyRetailImport, createRetailOrder, listRetailCatalog, priceRows, publicRetailProduct } from "../src/retail.mjs";
import { parsePriceLine } from "../src/retail-parse.mjs";

const stamp=Math.floor(Date.now()/1000)-150;
const group=(lines,at=stamp,category="iPhone DUO")=>({category,sent:at,at,complete:true,rows:lines.map(line=>({line}))});
const night="🇺🇸 Duo 256 Night Sky - 123400 🚗", white="🇺🇸 Duo 256 White — 145 000 ₽ ✅";
function connect() {
  const state=emptyState();
  const {code}=manageDanel(state,"issue");
  const {device}=pairDanel(state,code);
  return {state,device,push:(...groups)=>syncDanel(state,device,{groups})};
}
test("DanEL · код одноразовый, не хранится открыто, ротация и отзыв",()=>{
  const state=emptyState(),now=Date.now();
  const {code}=manageDanel(state,"issue",now);
  assert.equal(acceptsDanel(state,"pair",code,now+600000),false);
  assert.equal(JSON.stringify(state).includes(code),false);
  const a=pairDanel(state,code,now);
  assert.ok(a.ok);
  assert.equal(JSON.stringify(state).includes(a.device),false);
  assert.equal(pairDanel(state,code).ok,false);
  const b=pairDanel(state,manageDanel(state,"issue").code);
  assert.notEqual(a.device,b.device);
  assert.equal(syncDanel(state,a.device,{groups:[]}).ok,false);
  assert.equal(syncDanel(state,b.device,{groups:[]}).ok,true);
  assert(!/digest|device|ticket/.test(JSON.stringify(manageDanel(state,"status"))));
  manageDanel(state,"revoke");
  assert.equal(syncDanel(state,b.device,{groups:[]}).ok,false);
});
test("DanEL · цена, остаток, правка в Telegram, стабильный ID и защита заказа",()=>{
  const {state,push}=connect();
  const initial=group([white,night]);
  initial.rows[1].photo=886;
  assert.equal(push(initial).added,2);
  const p=priceRows(state,{q:"Night Sky"}).rows[0];
  assert.equal(p.base,126400);
  assert.equal(p.stock,"preorder");
  assert.equal(priceRows(state,{q:"White"}).rows[0].base,148000);
  const order={name:"Покупатель",phone:"+79001112233",consent:true,expectedPrice:p.base,productId:p.id};
  const created=createRetailOrder(state,order);
  assert.ok(created.ok);
  assert.equal(push(initial).same,1);
  const edit={...group([white,night.replace("123400 🚗","120000 ✅")],stamp+25),sent:stamp};
  assert.equal(push(edit).changed,1);
  const item=state.retail.products[p.id];
  assert.equal(item.supplierPrice,120000);
  assert.equal(item.photoSource,"https://t.me/appledysonphoto/886");
  assert.equal(item.retailPrice,123000);
  assert.equal(item.stock,"supplier");
  assert.equal(priceRows(state,{q:"Night"},true).rows[0].base,120000);
  assert.equal(createRetailOrder(state,order).code,"price_changed");
  assert.equal(state.retail.orders[created.order.id].retailPriceAtOrder,126400);
  assert.equal(state.retail.priceHistory.length,1);
  assert.equal(push(initial).expired,1);
  assert.equal(push({...edit,sent:stamp-20,at:stamp+45}).expired,1);
  const publicData=JSON.stringify([listRetailCatalog(state),priceRows(state)]);
  assert(!/supplierPrice|120000|145000|appledysonphoto|danel|digest|mpd_/.test(publicData));
});
test("DanEL · мусор, неполные строки, повторы, вне окна, новый раздел отдельно",()=>{
  const {state,push}=connect();
  push(group([night]));
  const before=JSON.stringify(state.retail.products);
  for (const bad of [[],[night,"Остаток - ?"],["Duo - 123400"],["ABC - 12345 / 14200 ✅"],
      ["ABC - 12345 - 14200 ✅"],["Duo - 12345 ✅🚗"],[night,night.replace("123400","200000")],["https://invalid.com - 12340 ✅"],["ABC - 0 🚗"]]) {
    assert.equal(push(group(bad,stamp+10)).rejected,1);
  }
  assert.equal(push(group([white],stamp+3600)).rejected,1);
  assert.equal(push(group([white],stamp-4*86400)).expired,1);
  assert.equal(push(group([night]),group([white])).rejected,1);
  assert.equal(before,JSON.stringify(state.retail.products));
  const result=push(group(["Duo - ошибка"],stamp+30),group(["🇪🇺 S26 Ultra 12/256 Black - 96000 ✅"],stamp+20,"Samsung S - Z"));
  assert.equal(result.applied,1);
  assert.equal(result.rejected,1);
  assert.equal(priceRows(state,{q:"S26"}).rows[0].base,99000);
  assert.equal(priceRows(state,{q:"Duo"}).rows[0].updatedAt,new Date(stamp*1000).toISOString());
});
test("DanEL · снятие, устаревшие остатки, защита от обрезанной выдачи и реального склада",()=>{
  const {state,push}=connect();
  const items=[night,white,"Duo 512 Black - 156700 🚗","Duo 512 Gold - 161000 🚗"];
  push(group(items));
  assert.equal(push(group([night],stamp+2)).partial,1);
  assert.equal(listRetailCatalog(state).total,4);
  assert.equal(push(group(items.slice(1),stamp+4)).removed,1);
  assert.equal(listRetailCatalog(state).total,3);
  assert.equal(push(group(items,stamp+6)).changed,1);
  const p=Object.values(state.retail.products).find(p=>p.color==="white");
  const late=publicRetailProduct(state.retail,p,(stamp+73*3600)*1000);
  assert.equal(late.retailPrice,null);
  assert.equal(late.stock,"ask");
  const product=state.retail.products[p.id];
  product.kalugaQty=1;
  push(group([white.replace("145 000 ₽ ✅","нет в наличии"),night.replace("123400","Цену уточняйте")],stamp+7));
  const local=publicRetailProduct(state.retail,state.retail.products[p.id]);
  assert.equal(local.stock,"kaluga");
  assert.equal(local.retailPrice,null);
  assert.equal(priceRows(state,{q:"Night"}).rows.length,0);
  push(group([night.replace("123400 🚗","Нет ❌")],stamp+8));
  assert.equal(listRetailCatalog(state,{q:"Night"}).total,0);
});
test("DanEL · ранее импортированная вручную свежая цена не понижается старым пакетом",()=>{
  const {state,push}=connect();
  const item=parsePriceLine(night,{category:"iPhone DUO",updatedAt:new Date((stamp+45)*1000).toISOString()});
  applyRetailImport(state,[item],{full:false});
  assert.equal(push(group([white])).expired,1);
  assert.equal(listRetailCatalog(state).total,1);
});
test("DanEL · HTTP проверяет владельца MAX, параллельный обмен, ключ только на запись, отзыв",async t=>{
  const dataDir=await mkdtemp(path.join(os.tmpdir(),"danel-test-"));
  const state=emptyState();
  const user=registerUser(state,{name:"Тест",accountType:"seller",city:"Калуга",maxUserId:42});
  bindSuperOwner(state,42);
  state.sessions.verified={...state.sessions[user.sessionId],verifiedMaxId:42};
  await saveState(dataDir,state);
  const srv=createMarketServer({dataDir,botToken:"",ownerToken:"test-only",requireMaxAuth:false,publicBaseUrl:"",enableLiveSync:false});
  await new Promise(resolve=>srv.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{ await new Promise(resolve=>srv.close(resolve));await rm(dataDir,{recursive:true,force:true}); });
  const call=(route,token="",body)=>fetch("http://127.0.0.1:"+srv.address().port+"/api/"+route,{
    headers:{"content-type":"application/json","x-market-token":token},
    ...(body?{method:"POST",body:JSON.stringify(body)}:{})
  });
  for (const token of ["",user.sessionId]) assert.equal((await call("danel/manage",token,{action:"issue"})).status,403);
  const {code}=await (await call("danel/manage","verified",{action:"issue"})).json();
  assert.ok(code);
  const pair=await Promise.all([call("danel/pair",code,{}),call("danel/pair",code,{})]);
  assert.deepEqual(pair.map(p=>p.status).sort(),[200,401]);
  const {device}=await pair.find(p=>p.ok).json();
  assert.equal((await call("owner/retail/prices",device)).status,401);
  assert.equal((await call("danel/manage",device)).status,403);
  assert.equal((await call("danel/sync","test-only",{})).status,401);
  assert.equal((await call("danel/sync",device,{groups:[group([night])]})).status,200);
  assert.equal((await (await call("retail/catalog")).json()).items[0].retailPrice,126400);
  const feed=await (await call("danel/manage","test-only")).json();
  assert.equal(feed.lastApplied.rows,1);
  assert.equal((await call("danel/manage","verified",{action:"revoke"})).status,200);
  assert.equal((await call("danel/sync",device,{groups:[]})).status,401);
});
