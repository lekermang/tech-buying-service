import "../web/danel.js";
import { importPriceText } from "./retail-import.mjs";
import { productKey } from "./retail-parse.mjs";
import { ensureRetailState, applyRetailImport } from "./retail.mjs";

// A separate, opt-in Telegram receiver. Never use a MAX secret or a personal session.
export function telegramSettings(env=process.env) {
  const secret=env.MARKET_DANEL_SECRET || "";
  const chat=env.MARKET_DANEL_CHAT_ID || "";
  const sender=env.MARKET_DANEL_SENDER_ID || "";
  const forwarder=env.MARKET_DANEL_FORWARDER_ID || "";
  const group=!forwarder && /^-[1-9]\d{1,15}$/.test(chat);
  const privateForward=!chat && /^[1-9]\d{1,15}$/.test(forwarder);
  const ready=(group||privateForward) && /^-?[1-9]\d{1,15}$/.test(sender)
    && /^[A-Za-z0-9_-]{32,256}$/.test(secret)
    && ![env.MARKET_OWNER_TOKEN,env.MARKET_WEBHOOK_SECRET,env.MAX_BOT_TOKEN].includes(secret);
  return {secret,chat,sender,forwarder,ready,apply:ready && env.MARKET_DANEL_APPLY==="1"};
}

export function parseTelegramPrice(text,updatedAt){
  const copy=MarketDanEL.parse(text);
  const report=importPriceText(copy.text,{updatedAt,source:"danel"});
  if(report.recognized!==copy.count || report.duplicates || report.items.some(p=>!p.model ||
    p.title.length>200 || (p.askPrice?!/цену уточняйте/i.test(p.raw):!(Number.isSafeInteger(p.supplierPrice)&&p.supplierPrice>0))))
    throw Error("Проверьте варианты и цены DanEL. Список не применён.");
  return report;
}

export function telegramPost(update,config){
  if(!config?.ready||!Number.isSafeInteger(update?.update_id))return null;
  const edited=Boolean(update.edited_message||update.edited_channel_post);
  const msg=update.message||update.channel_post||update.edited_message||update.edited_channel_post;
  if(!msg||!Number.isSafeInteger(msg.message_id)||msg.message_id<=0||!Number.isSafeInteger(msg.date)||msg.is_automatic_forward)return null;
  const text=msg.text||msg.caption;
  if(typeof text!=="string"||text.length>16000||!/актуальное наличие и цены/i.test(text)||!/категория\s*:/i.test(text))return null;
  if(config.forwarder){
    const origin=msg.forward_origin;
    if(edited||msg.chat?.type!=="private"||String(msg.chat.id)!==config.forwarder||
      String(msg.from?.id)!==config.forwarder||msg.from?.is_bot||!Number.isSafeInteger(origin?.date)||origin.date>msg.date)return null;
    const from=origin.type==="user"?origin.sender_user?.id:
      origin.type==="channel"?origin.chat?.id:origin.type==="chat"?origin.sender_chat?.id:null;
    if(!from||String(from)!==config.sender)return null;
    return {id:"fwd-"+msg.message_id,edited:false,at:origin.date*1000,original:origin.date*1000,text};
  }
  if(msg.forward_origin||msg.forward_date||!["group","supergroup","channel"].includes(msg.chat?.type)
    ||String(msg.chat.id)!==config.chat||String(msg.sender_chat?.id??msg.from?.id)!==config.sender)return null;
  if(edited&&(!Number.isSafeInteger(msg.edit_date)||msg.edit_date<msg.date))return null;
  return {id:msg.message_id,edited,at:(edited?msg.edit_date:msg.date)*1000,original:msg.date*1000,text};
}

export function receiveTelegram(state,post,config,now=Date.now()){
  const retail=ensureRetailState(state);
  const finish=(status,message,extra={})=>{
    retail.telegram={status,message,checkedAt:new Date(now).toISOString(),
      lastApplied:retail.telegram?.lastApplied||null,...extra};
    return retail.telegram;
  };
  const maxAge=Number(retail.settings.staleHours||72)*3600000;
  if(!post||!config?.ready||!Number.isSafeInteger(post.at)||post.at>now+300000||post.at<=now-maxAge)
    return finish("ignored","Прайс вне срока актуальности. Цены не изменены.");
  const timestamp=new Date(post.at).toISOString();
  let report;
  try { report=parseTelegramPrice(post.text,timestamp); }
  catch(e){ return finish("invalid",e.message); }
  const products=new Map(Object.values(retail.products).map(p=>[p.key,p]));
  const updates=[],observed=[];
  let unknown=0;
  for(const row of report.items){
    const old=products.get(productKey(row));
    // A changed spelling must not create another product or revive a sold one.
    if(!old||old.source!=="danel"||old.category!==row.category||["sold","unavailable"].includes(old.stock)){
      unknown++;continue;
    }
    const prev=Date.parse(old.updatedAt);
    if(post.at<=prev)continue;
    if(post.edited){
      if(old.telegramPost && old.telegramPost!==post.id && post.original<=prev)continue;
      if(!old.telegramPost && post.original<prev)continue;
      if(old.supplierPrice===row.supplierPrice&&old.stock===row.stock)continue;
    }
    observed.push(row);
    updates.push({...row,telegramPost:post.id});
  }
  const counts={matched:updates.length,unknown,sourceAt:timestamp};
  if(!updates.length)return finish("same",unknown?"Есть незнакомые модели. Проверьте их вручную.":"Нет изменений для витрины.",counts);
  if(!config.apply)return finish("preview","Получен прайс DanEL. Включена только проверка.",{...counts,
    sample:observed.slice(0,5).map(p=>({title:p.title,amount:p.supplierPrice}))});
  const result=applyRetailImport(state,updates,{full:false,latestAt:timestamp});
  if(!result.ok)return finish("ignored","Цены не изменены.",counts);
  return finish("applied","Прайс DanEL применён.",{...counts,changed:result.changed,lastApplied:timestamp});
}
