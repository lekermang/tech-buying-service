// Run from the operator's secure environment, with a dedicated Telegram bot.
// Do not pass keys in process arguments or log external error bodies.
import {telegramSettings} from "../src/danel.mjs";

export async function connect(env,enable=false,request=fetch) {
  const cfg=telegramSettings(env);
  const apiKey=env.MARKET_DANEL_BOT_TOKEN;
  if(!cfg.ready||!apiKey||apiKey===env.MAX_BOT_TOKEN)throw Error("configuration");
  const target=new URL(env.MARKET_PUBLIC_URL);
  if(target.protocol!=="https:"||target.username||target.password||target.search||target.hash||target.pathname!=="/")throw Error("url");
  target.pathname="/telegram/danel";
  const call=async (method,params={})=>{
    const res=await request("https://api.telegram.org/bot"+apiKey+"/"+method,{
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(params),redirect:"error",signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error("telegram");
    const result=await res.json();
    if(!result.ok)throw Error("telegram");
    return result.result;
  };
  const existing=await call("getWebhookInfo");
  if(existing.url&&existing.url!==target.href)throw Error("occupied");
  if(!enable)return existing.url?"registered":"empty";
  const probe=await request(target,{method:"POST",body:"{}",headers:{"content-type":"application/json",
    "x-telegram-bot-api-secret-token":cfg.secret},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!probe.ok||!(await probe.json()).ok)throw Error("probe");
  await call("setWebhook",{url:target.href,secret_token:cfg.secret,max_connections:1,
    allowed_updates:cfg.forwarder?["message"]:["message","edited_message","channel_post","edited_channel_post"],
    drop_pending_updates:false});
  if((await call("getWebhookInfo")).url!==target.href)throw Error("check");
  return "connected";
}

if(import.meta.main || (process.argv[1] && import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href)){
  try{
    const status=await connect(process.env,process.argv[2]==="--enable");
    console.log({empty:"Отдельный бот ещё не подключён.",registered:"Адрес приёмника уже зарегистрирован.",connected:"Адрес приёмника Telegram подтверждён."}[status]);
  }catch(e){
    console.error(({occupied:"У бота другой адрес. Используйте отдельного бота для прайсов.",
      probe:"Сервер не подтвердил готовность. Проверьте релиз и настройки.",
      configuration:"Задайте настройки отдельного Telegram-бота и источника в защищённом окружении."
    })[e.message]||"Подключение не подтверждено. Проверьте адрес, доступ к Telegram и конфигурацию.");
    process.exitCode=1;
  }
}
