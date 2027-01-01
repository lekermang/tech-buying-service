import test from "node:test";
import assert from "node:assert/strict";
import {acceptFeed, fetchFeed, parseVKPrice} from "../src/retail-feed.mjs";
import {emptyState} from "../src/store.mjs";
import {priceRows} from "../src/retail.mjs";
import "../web/prices.js";

const time=Math.floor(Date.now()/1000)-10;
const post=(id,text,date=time)=>({id,owner_id:-235938711,from_id:-235938711,date,post_type:"post",text});
const pack=(...items)=>({vk:{response:{items}}});
const str="Категория: iPhone 17\n✅ 🇪🇺 17 Pro 256 Black — 105 000 ₽";
const iso=new Date(time*1000).toISOString();
test("Поиск модели Pro не захватывает базовый iPhone из группы «Pro / Pro Max»",()=>{
  const data=MarketPrices.manualRows("17 Pro 256 — 90000\n17 256 — 80000",iso);
  data.rows.forEach(p=>p.category="iphone-17");
  data.categories=[{id:"iphone-17",title:"iPhone 17 / Air / Pro / Pro Max"}];
  assert.equal(MarketPrices.build(data,{q:"iPhone 17 Pro 256"}).count,1);
});
test("Выгрузка VK · одна наценка, повтор и частичная поставка с разными датами",async()=>{
  const state=emptyState();
  const data=pack(post(1,str.replace("105","103"),time-900),post(2,str),post(3,"Категория: Samsung S\nS26 Ultra 12/256 Black – 89000 руб. 🚗",time-700));
  const read=await fetchFeed("https://example.invalid/prices",()=>new Response(JSON.stringify(data.vk)));
  assert.equal(acceptFeed(state,read).added,2);
  assert.equal(acceptFeed(state,read).status,"same");
  const rows=priceRows(state).rows;
  assert.equal(rows.find(p=>p.category==="iphone-17").base,108000);
  assert.equal(rows.find(p=>p.category==="samsung-s").base,92000);
  assert.ok(!JSON.stringify(rows).includes("vkPostId"));
  assert.equal(acceptFeed(state,pack(post(4,str.replace("105","102"),time+2))).changed,1);
  assert.equal(priceRows(state).rows.length,2);
  assert.equal(priceRows(state).rows.find(p=>p.category==="samsung-s").updatedAt,new Date((time-700)*1000).toISOString());
  assert.equal(priceRows(state).rows.find(p=>p.category==="iphone-17").base,105000);
});
test("Выгрузка VK · исключены чужие записи, репосты, реклама и устаревшие данные",()=>{
  const state=emptyState();
  const good=post(1,str);
  for(const change of [{owner_id:1},{from_id:1},{copy_history:[{}]},{marked_as_ads:1},{date:time-74*3600,edited:time},{date:time+800},{text:"Прайс в приложении"},{date:null}]){
    assert.equal(acceptFeed(state,pack({...good,...change})).ok,false);
  }
  assert.equal(priceRows(state).rows.length,0);
});
test("Выгрузка VK · неоднозначные суммы и повреждённые записи не применяются частично",()=>{
  const state=emptyState();
  for(const bad of ["Модель — 35000/39000","Телефон — 30000 ✅ 🚗","Модель — 39000 - 49000","Цена — 60.5","Телефон — 100 ₽ доставка","Доставка — 500","https://example.org — 2000","Неверно"]){
    assert.throws(()=>parseVKPrice(str+"\n"+bad,iso));
    assert.equal(acceptFeed(state,pack(post(3,str+"\n"+bad))).ok,false);
  }
  assert.equal(acceptFeed(state,pack(post(7,str),post(8,str.replace("105","102")))).ok,false);
  assert.equal(priceRows(state).rows.length,0);
});
test("Выгрузка VK · из текста на устройстве собираются пять сумм от одной закупки",()=>{
  const {text}=MarketVK.postText("📱 iPhone 17\n✅ iPhone 17 Black 256—105 000₽");
  const data=MarketPrices.manualRows(text,iso);
  for(const markup of [0,1000,2000,3000,5000]){
    const result=MarketPrices.build(data,{markup});
    assert.ok(result.csv.includes(";"+(105000+markup)+";"));
    assert.equal(result.count,1);
  }
});
