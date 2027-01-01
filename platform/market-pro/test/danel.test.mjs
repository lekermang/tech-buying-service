import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {emptyState} from "../src/store.mjs";
import {applyRetailImport,priceRows,createRetailOrder} from "../src/retail.mjs";
import {parseTelegramPrice,telegramPost,telegramSettings,receiveTelegram} from "../src/danel.mjs";
import {createMarketServer} from "../src/server.mjs";
import "../web/prices.js";

const header="Актуальное наличие и цены с гарантией 14 дней\n✅ - В наличии\n🚗 - Под заказ (при заказе до 17:00 - привозим на следующий день)\n\nКатегория: iPhone DUO\n";
const sample=header+"🇺🇸 Duo 256 White - 100000 🚗\n🇺🇸 Duo 512 White - 120 000 ✅";
const seconds=Math.floor(Date.now()/1000)-60;
const date=s=>new Date(s*1000).toISOString();
const cfg=telegramSettings({MARKET_DANEL_SECRET:"x".repeat(36),MARKET_DANEL_CHAT_ID:"-101",MARKET_DANEL_SENDER_ID:"12",MARKET_DANEL_APPLY:"1"});
const update={update_id:1,message:{text:sample,date:seconds,message_id:7,chat:{id:-101,type:"supergroup"},from:{id:12}}};
const create=()=>{
  const state=emptyState();
  const prices=parseTelegramPrice(sample.replace("100000","110000"),date(seconds-120));
  applyRetailImport(state,prices.items,{latestAt:prices.latestAt,full:false});
  return state;
};
test("DanEL · текст с легендой, ссылками и отметками разбирается одинаково на устройстве и сервере",()=>{
  const text=sample+"\n📸 https://t.me/appledysonphoto/12345";
  const parsed=parseTelegramPrice(text,date(seconds));
  assert.equal(parsed.recognized,2);
  assert.deepEqual(parsed.items.map(p=>[p.region,p.stock,p.supplierPrice]),[["US","preorder",100000],["US","supplier",120000]]);
  const rows=MarketPrices.manualRows(MarketDanEL.priceText(text),date(seconds));
  for(const amount of [0,1000,2000,3000,5000]){
    const result=MarketPrices.build(rows,{markup:amount});
    assert.equal(result.count,2);
    assert.ok(result.csv.includes(";"+(100000+amount)+";"));
    assert.doesNotMatch(result.text,/гарант|https|17:00/);
  }
  assert.equal(parseTelegramPrice(sample+"\nDuo 512 Blue - Цену уточняйте",date(seconds)).askPrice,1);
});
test("DanEL · неполные строки, посторонние ссылки, две цены и дубли не меняют витрину",()=>{
  for(const row of ["Duo White - 50000 / 49000 ✅","Duo White - 50000 ✅ 🚗","Duo 1TB Black -","https://example.test/x","🇺🇸 Duo 256 White - 202000 🚗"]){
    const state=create(),before=JSON.stringify(state.retail.products);
    const post=telegramPost(update,cfg);
    const result=receiveTelegram(state,{...post,text:sample+"\n"+row},cfg);
    assert.equal(result.status,"invalid");
    assert.equal(JSON.stringify(state.retail.products),before);
  }
});
test("DanEL · история одной группы в JSON учитывает дату публикации и не принимает выгрузку аккаунта",()=>{
  const msg={type:"message",id:1,text:[header,{type:"code",text:"Duo 256 White - 110000 🚗"}],date_unixtime:String(seconds-30)};
  const list=MarketDanEL.exported({messages:[msg,{...msg,id:2,date_unixtime:String(seconds),text:sample},{...msg,id:3,date_unixtime:String(seconds+10),forwarded_from:"x"}]});
  assert.equal(list.length,1);assert.equal(list[0].count,2);assert.equal(list[0].updatedAt,date(seconds));
  assert.throws(()=>MarketDanEL.exported({chats:{list:[]}}));
  assert.throws(()=>MarketDanEL.exported({messages:[{...msg,date_unixtime:String(seconds-80*3600)}]}));
});
test("DanEL · сообщения чужой группы, другого автора и пересылки не проходят",()=>{
  assert.equal(telegramSettings({}).ready,false);
  assert.equal(telegramPost(update,telegramSettings({})),null);
  for(const change of [{chat:{id:-102,type:"group"}},{from:{id:44}},{sender_chat:{id:-300}},{forward_origin:{type:"user"}},{text:"Сегодня новинки"}]){
    assert.equal(telegramPost({...update,message:{...update.message,...change}},cfg),null);
  }
});
test("DanEL · пересылка владельца принимается только от известного источника с датой оригинала",()=>{
  const config=telegramSettings({MARKET_DANEL_SECRET:"a".repeat(34),MARKET_DANEL_FORWARDER_ID:"91",MARKET_DANEL_SENDER_ID:"12",MARKET_DANEL_APPLY:"1"});
  const origin={type:"user",sender_user:{id:12},date:seconds-20};
  const message={...update.message,chat:{id:91,type:"private"},from:{id:91},forward_origin:origin};
  const pack=telegramPost({update_id:3,message},config);
  assert.equal(pack.at,(seconds-20)*1000);
  const state=create();
  assert.equal(receiveTelegram(state,pack,config).changed,1);
  assert.equal(receiveTelegram(state,pack,config).status,"same");
  assert.equal(telegramPost(update,config),null);
  for(const delta of [{from:{id:99}},{forward_origin:null},{forward_origin:{...origin,type:"hidden_user"}},{forward_origin:{...origin,sender_user:{id:13}}}]){
    assert.equal(telegramPost({update_id:5,message:{...message,...delta}},config),null);
  }
});
test("DanEL · пробный запуск, частичное обновление, повтор, правки и защита суммы заказа",()=>{
  const state=create(),post=telegramPost(update,cfg);
  const old=Object.values(state.retail.products)[0];
  const order=createRetailOrder(state,{productId:old.id,consent:true,name:"Тест",phone:"0000000000"});
  assert.equal(receiveTelegram(state,post,{...cfg,apply:false}).status,"preview");
  assert.equal(state.retail.products[old.id].retailPrice,113000);
  assert.equal(receiveTelegram(state,post,cfg).changed,1);
  assert.equal(receiveTelegram(state,post,cfg).status,"same");
  assert.equal(state.retail.products[old.id].retailPrice,103000);
  assert.equal(state.retail.orders[order.order.id].retailPriceAtOrder,113000);
  const edited=telegramPost({update_id:2,edited_message:{...update.message,edit_date:seconds+15,text:sample.replace("100000","105000")}},cfg);
  assert.equal(receiveTelegram(state,edited,cfg).changed,1);
  assert.equal(state.retail.products[old.id].retailPrice,108000);
  assert.equal(Object.values(state.retail.products)[1].updatedAt,date(seconds));
  assert.equal(receiveTelegram(state,post,cfg).status,"same");
  assert.equal(receiveTelegram(state,{...post,at:post.at-80*3600000},cfg).status,"ignored");
  assert.equal(receiveTelegram(state,{...post,text:header+"Duo 1TB New - 120000 🚗"},cfg).unknown,1);
  assert.equal(priceRows(state).rows.length,2);
  assert.doesNotMatch(JSON.stringify(priceRows(state)),/telegramPost|supplierPrice|110000/);
});
test("DanEL · HTTP проверяет доступ и не публикует данные источника",async t=>{
  const dataDir=await mkdtemp(path.join(os.tmpdir(),"market-telegram-"));
  const server=createMarketServer({dataDir,botToken:"",ownerToken:"test-only",webhookSecret:"",feedUrl:"",requireMaxAuth:false,publicBaseUrl:"",enableLiveSync:false,telegram:cfg});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(dataDir,{recursive:true,force:true})});
  const base="http://127.0.0.1:"+server.address().port;
  const post=(path,body,headers={})=>fetch(base+path,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});
  const payload={text:sample.replace("100000","110000"),telegram:true,latestAt:date(seconds-60)};
  const owner={"x-market-token":"test-only"};
  assert.equal((await post("/api/owner/retail/import",payload)).status,401);
  assert.equal((await post("/api/owner/retail/import",{...payload,preview:true},owner)).status,200);
  assert.equal((await post("/api/owner/retail/import",payload,owner)).status,200);
  assert.equal((await post("/telegram/danel",update)).status,401);
  const auth={"x-telegram-bot-api-secret-token":cfg.secret};
  const notify=await post("/telegram/danel",update,auth);
  assert.deepEqual(await notify.json(),{ok:true});
  const rows=await(await fetch(base+"/api/retail/prices")).json();
  assert.ok(rows.rows.some(p=>p.base===103000));
  assert.doesNotMatch(JSON.stringify(rows),/supplierPrice|telegramPost|100000|120000/);
  const info=await(await fetch(base+"/api/owner/retail",{headers:owner})).json();
  assert.equal(info.telegramMode,"auto");
  assert.equal(info.telegram.changed,1);
  assert.ok(!JSON.stringify(info).includes(cfg.secret));
});
test("DanEL · подключение не перехватывает чужой адрес и регистрирует только проверенный приёмник",async()=>{
  const {connect}=await import("../scripts/connect-danel.mjs");
  const env={MARKET_DANEL_SECRET:"x".repeat(34),MARKET_DANEL_BOT_TOKEN:"fixture",
    MARKET_DANEL_CHAT_ID:"-101",MARKET_DANEL_SENDER_ID:"12",MARKET_PUBLIC_URL:"https://market.invalid"};
  let active="https://another.invalid",count=0;
  const fake=async (url,opts)=>{
    assert.equal(opts.redirect,"error");
    const path=new URL(url).pathname;
    if(path.endsWith("getWebhookInfo"))return Response.json({ok:true,result:{url:active}});
    if(path==="/telegram/danel")return Response.json({ok:true});
    assert.ok(path.endsWith("setWebhook"));
    const data=JSON.parse(opts.body);
    assert.equal(data.max_connections,1);
    assert.equal(data.drop_pending_updates,false);
    count++;active=data.url;
    return Response.json({ok:true,result:true});
  };
  await assert.rejects(connect(env,true,fake),/occupied/);
  active="";
  assert.equal(await connect(env,false,fake),"empty");
  assert.equal(count,0);
  assert.equal(await connect(env,true,fake),"connected");
  assert.equal(count,1);
  assert.equal(active,env.MARKET_PUBLIC_URL+"/telegram/danel");
});
