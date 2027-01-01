import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { qrMatrix } from "../src/qr.mjs";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { emptyState } from "../src/store.mjs";
import { applyRetailImport, createRetailOrder, listRetailCatalog, priceRows } from "../src/retail.mjs";
import { acceptFeed, fetchFeed } from "../src/retail-feed.mjs";
import { importPriceText } from "../src/retail-import.mjs";
import { createMarketServer } from "../src/server.mjs";
import { handleMarketUpdate, marketKeyboard } from "../src/bot.mjs";
import "../web/prices.js";

const stamp = (ago=0) => new Date(Date.now()-ago).toISOString();
const text = "Категория: iPhone 17\n✅ 🇪🇺 17 Pro 256 Black — 105 000 ₽\n17 Pro 512 White - 119000 🚗\nКатегория: Samsung S\nS26 Ultra 12/256 Black – 89000 руб. ✅";
const newState = () => {
  const state = emptyState();
  assert.equal(acceptFeed(state,{updatedAt:stamp(60000),text}).status,"applied");
  return state;
};

test("Прайс · пять вариантов от закупки, отдельная розница и фильтры без изменения витрины", () => {
  const state = newState();
  const data = priceRows(state,{},true);
  assert.equal(data.rows.length,3);
  assert.equal(data.categories.length,2);
  assert.equal(data.basis,"purchase");
  for (const markup of [0,1000,2000,3000,5000]) {
    const list = MarketPrices.build(data,{markup,q:"pro 256",stock:"supplier"});
    assert.equal(list.count,1);
    assert.ok(list.csv.includes(";"+(105000+markup)+";"));
    assert.doesNotMatch(list.text,/закупк|наценк|S26|119 000|105000/i);
  }
  assert.throws(()=>MarketPrices.build(data,{markup:-3000}));
  const shop = priceRows(state,{q:"black 256 pro"});
  assert.equal(shop.rows.length,1);
  assert.equal(shop.rows[0].base,108000);
  assert.equal(MarketPrices.build(shop,{category:"samsung-s"}).count,0);
  assert.match(MarketPrices.build(shop,{channel:true}).text,/max\.ru\/id402810962699_biz/);
  assert.equal(MarketPrices.build(shop,{},Date.parse(shop.rows[0].validUntil)).count,0);
});

test("Прайс · без обрезки после 500 строк, короткие части MAX и безопасные ячейки CSV", () => {
  const state = emptyState();
  const rows = Array.from({length:612}, (_,i)=>({title:"=TEST"+i,model:"test"+i,supplierPrice:20000+i,category:"ipad",stock:"supplier",updatedAt:stamp()}));
  applyRetailImport(state,rows);
  const out = MarketPrices.build(priceRows(state,{limit:2,offset:12}));
  assert.equal(out.count,612);
  assert.equal(out.csv.split("\r\n").length,613);
  assert.ok(out.csv.includes("\"'=TEST"));
  assert.ok(out.pages.length>2 && out.pages.every(s=>s.length<3400 && s.includes("Часть ")));
  assert.equal((out.pages.join("\n").match(/=TEST/g)||[]).length,612);
  const cat=listRetailCatalog(state,{limit:24,offset:24,sort:"low"});
  assert.equal(cat.items[0].retailPrice,23024);
});

test("Прайс · без просроченных, проданных, недоступных и неподтверждённых цен", () => {
  const state=newState();
  const [a,b,c]=Object.values(state.retail.products);
  a.updatedAt=stamp(72*3600000);
  b.stock="sold";
  c.stock="unavailable";
  assert.equal(priceRows(state,{},true).rows.length,0);
  assert.equal(priceRows(state).rows.length,0);
  a.updatedAt=stamp(); a.askPrice=true;
  assert.equal(priceRows(state).rows.length,0);
  assert.equal(listRetailCatalog(state, {priced:"1"}).total,0);
});

test("Обновление · одна новая цена сохраняет заказы, остальные варианты и прежнюю цену заказа", () => {
  const state=newState();
  const first=priceRows(state,{q:"pro 256"}).rows[0];
  const order={productId:first.id,consent:true,phone:"0000000",name:"Тест",expectedPrice:108000};
  const created=createRetailOrder(state,order);
  assert.equal(created.ok,true);
  const pack={updatedAt:stamp(1000),text:text.split("\n").slice(0,2).join("\n").replace("105 000","106 000")};
  assert.equal(acceptFeed(state,pack).changed,1);
  assert.equal(acceptFeed(state,pack).status,"same");
  assert.equal(priceRows(state).rows.length,3);
  assert.equal(state.retail.products[first.id].retailPrice,109000);
  assert.equal(state.retail.orders[created.order.id].retailPriceAtOrder,108000);
  assert.equal(createRetailOrder(state,order).code,"price_changed");
  assert.equal(state.retail.priceHistory.length,1);
  const bad=importPriceText(text,{updatedAt:stamp(999999)});
  assert.equal(applyRetailImport(state,bad.items).ok,false);
  assert.equal(state.retail.products[first.id].retailPrice,109000);
});

test("Обновление · пустой или старый источник, неверная цена, дубль и сбой сети не освежают каталог", async () => {
  const state=newState();
  const before=JSON.stringify(priceRows(state));
  for (const pack of [null,{updatedAt:stamp(73*3600000),text},{updatedAt:stamp(-1000000),text},
    {updatedAt:stamp(),text:""},{updatedAt:stamp(),text:text.replace("105 000","ошибка")},
    {updatedAt:stamp(),text:text+"\nS26 Ultra 12/256 Black — 86000 ✅"}]) {
    assert.equal(acceptFeed(state,pack).ok,false);
    assert.equal(JSON.stringify(priceRows(state)),before);
  }
  const sample={updatedAt:stamp(),text};
  assert.equal(await fetchFeed("http://feed.invalid",()=>assert.fail()),null);
  assert.equal(await fetchFeed("https://feed.invalid",()=>{throw Error("offline")}),null);
  assert.equal(await fetchFeed("https://feed.invalid",()=>new Response("x".repeat(2000001))),null);
  assert.deepEqual(await fetchFeed("https://feed.invalid",(_,options)=>{
    assert.equal(options.redirect,"error");
    return new Response(JSON.stringify(sample));
  }),sample);
});

test("HTTP · источник закрыт, предпросмотр без записи, закупки только владельцу и раздельный счётчик",async t=>{
  const dataDir=await mkdtemp(path.join(os.tmpdir(),"market-prices-"));
  const server=createMarketServer({dataDir,botToken:"",ownerToken:"test-only",webhookSecret:"",feedUrl:"",requireMaxAuth:false,publicBaseUrl:"",enableLiveSync:false});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    await rm(dataDir,{recursive:true,force:true});
  });
  const call=(route,owner=false,body)=>fetch("http://127.0.0.1:"+server.address().port+"/api/"+route,{
    headers:{"content-type":"application/json",...(owner?{"x-market-token":"test-only"}:{})},
    ...(body?{method:"POST",body:JSON.stringify(body)}:{})
  });
  assert.equal((await call("owner/retail/prices")).status,401);
  assert.equal((await call("owner/retail/refresh",true,{})).status,400);
  const payload={text,latestAt:stamp(2000),full:false};
  const preview=await (await call("owner/retail/import",true,{...payload,preview:true})).json();
  assert.equal(preview.recognized,3);
  assert.equal((await (await call("retail/prices")).json()).rows.length,0);
  assert.equal((await call("owner/retail/import",true,payload)).status,200);
  const pub=await (await call("retail/prices?owner=1&basis=purchase&q=17%20black")).json();
  assert.equal(pub.rows[0].base,108000);
  assert.equal(pub.basis,"retail");
  assert.doesNotMatch(JSON.stringify(pub),/supplierPrice|105000|markupRub|raw"/);
  const costs=await call("owner/retail/prices?q=17%20black",true);
  assert.match(costs.headers.get("cache-control"),/no-store/);
  assert.equal((await costs.json()).rows[0].base,105000);
  assert.equal((await call("channel-click?from=promo",false,{})).status,200);
  assert.equal((await call("channel-click?from=unknown",false,{})).status,400);
  assert.deepEqual((await (await call("owner/retail",true)).json()).channelSources,{promo:1});
});

test("MAX · раздельные кнопки, явные команды и отсутствие автопубликации из группы",async()=>{
  const keys=marketKeyboard("").flat();
  for (const name of ["prices","shop","market","sellers"]) assert.ok(keys.some(k=>k.type==="open_app" && k.payload===name));
  const state=emptyState();
  for(const cmd of ["/prices","/shop","/channel","/прайс","/market"]){
    assert.equal((await handleMarketUpdate(state,{text:cmd,chat_id:12},{token:""})).handled,true);
  }
  const message={recipient:{chat_id:12,chat_type:"chat"},body:{text:"Продаю за 55000"}};
  assert.equal((await handleMarketUpdate(state,{message},{token:""})).handled,false);
  assert.equal(Object.keys(state.users).length,0);
});

test("Свой прайс · ручной расчёт с устройства не зависит от цен каталога",()=>{
  const data=MarketPrices.manualRows("Категория: Тест\n✅ Модель Б — 10 000 ₽\nМодель В\t30000 🚗",stamp());
  assert.equal(data.rows.length,2);
  assert.match(MarketPrices.build(data,{markup:5000,stock:"supplier"}).text,/15 000 ₽/);
  assert.match(MarketPrices.build(data,{markup:0,stock:"preorder"}).text,/30 000 ₽/);
  assert.throws(()=>MarketPrices.manualRows("Телефон - 20000",stamp(74*3600000)));
  assert.throws(()=>MarketPrices.manualRows("Телефон - ошибочная цена",stamp()));
  assert.throws(()=>MarketPrices.manualRows("Модель - 0",stamp()));
  assert.throws(()=>MarketPrices.manualRows("Модель - 30000\nМодель - 20000",stamp()));
});

test("QR · ссылки на канал, биржу и товар совпадают с проверенными сканером образцами",()=>{
  for (const [url,signature] of [
    ["https://max.ru/id402810962699_biz","e8a642afd3e694f8"],
    ["https://max.ru/id402810962699_bot?startapp=market","f202b65d96bef899"],
    ["https://max.ru/id402810962699_bot?startapp=item_rtl_de89a639c598","878cdf934ed6ae60"]
  ]) {
    const sample=qrMatrix(url).flat().join("");
    assert.equal(createHash("sha256").update(sample).digest("hex").slice(0,16),signature);
  }
  assert.equal(qrMatrix("x".repeat(87)).length,37);
});

test("Автозагрузка · запуск считывает новую цену, повторная синхронизация и сбой сохраняют её",async t=>{
  const dataDir=await mkdtemp(path.join(os.tmpdir(),"market-feed-"));
  const feedUrl="https://feed.invalid/catalog";
  const http=globalThis.fetch;
  let requests=0;
  const updatedAt=stamp(120000);
  t.mock.method(globalThis,"fetch",async(url,params)=>{
    if(url.href!==feedUrl) throw Error("Unexpected request");
    if (++requests===3) return new Response("offline",{status:503});
    return new Response(JSON.stringify({updatedAt,text}));
  });
  const server=createMarketServer({dataDir,botToken:"",ownerToken:"test-only",webhookSecret:"",feedUrl,requireMaxAuth:false,publicBaseUrl:"",enableLiveSync:false});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    await rm(dataDir,{recursive:true,force:true});
  });
  const root="http://127.0.0.1:"+server.address().port+"/api/";
  const pull=()=>http(root+"owner/retail/refresh",{method:"POST",headers:{"x-market-token":"test-only"}}).then(r=>r.json());
  const view=()=>http(root+"retail/prices?q=pro%20256").then(r=>r.json());
  for(let tries=0; tries<40 && !(await view()).rows.length; tries++)await new Promise(resolve=>setTimeout(resolve,25));
  assert.equal((await view()).rows[0].base,108000);
  assert.equal(requests,1);
  assert.equal((await pull()).status,"same");
  assert.equal((await pull()).status,"unavailable");
  assert.equal((await view()).rows[0].base,108000);
  assert.equal((await view()).latestAt,updatedAt);
});
