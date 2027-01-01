// Parse one copied price post or a single-chat Telegram Desktop JSON on device.
// Never fetch links, pick a date from the device clock or parse other chats.
(() => {
  const err=(n)=>Error("Проверьте строку "+n+". Оставьте название, одну цену в рублях и отметку ✅ или 🚗.");
  function parse(input){
    const text=String(input||"").replace(/\r\n?/g,"\n").replace(/[\u200b\u200e\u200f\ufe0f\ufeff]/g,"").replace(/[\u00a0\u202f]/g," ");
    if(text.length>400000)throw Error("Разделите список на несколько сообщений.");
    const lines=text.split("\n");
    if(lines.length>3000)throw Error("Разделите список на несколько сообщений.");
    let category="",count=0,active=false;
    const out=[],seen=new Set(),names=[];
    for(const [i,raw] of lines.entries()){
      const line=raw.trim().replace(/\s+/g," ");
      if(!line)continue;
      if(/^актуальное наличие и цены/i.test(line)){
        if(category&&!active)throw err(i+1);
        category="";
        continue;
      }
      const group=line.match(/^категория\s*:\s*(.{2,85})$/i);
      if(group){
        if(category&&!active)throw err(i+1);
        category=group[1].trim();
        if(/[<>&@]|https?:|(?:\d\D*){10,}/i.test(category))throw err(i+1);
        out.push("Категория: "+category);
        names.push(category);
        active=false;
        continue;
      }
      if(!category){
        if(/(?:[-–—]\s*\d{3}|[-–—]\s*\d+ \d{3}|уточняйте)/i.test(line))throw Error("Скопируйте сообщение с заголовком «Категория» целиком.");
        continue;
      }
      if(line.length>300)throw err(i+1);
      const clean=line.replace(/https:\/\/t\.me\/appledysonphoto\/\d+\b/gi,"").replace(/📸/gu,"").trim();
      if(!clean)continue;
      if(/[<>&@]|https?:|(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[- ]?\d{2}[- ]?\d{2}/i.test(clean))throw err(i+1);
      const signs=clean.match(/[✅🚗]/gu)||[];
      const row=clean.replace(/[✅🚗]/gu,"").trim().match(/^(.+?)\s*[-–—]\s*(?:(\d{3,7}|\d{1,3}(?: \d{3}){1,2})\s*(?:₽|руб\.?)?|цен[уы] уточняйте)$/i);
      if(!row||signs.length>1||row[1].length>175||/[-–—]\s*\d{4,}|₽|уточняйте/i.test(row[1]))throw err(i+1);
      const name=row[1].trim(),amount=row[2]?Number(row[2].replace(/ /g,"")):null;
      if(!/[a-zа-яё]/i.test(name)||(row[2]&&(!signs.length||amount<100||amount>9999999)))throw err(i+1);
      const key=(category+"|"+name).toLowerCase();
      if(seen.has(key))throw Error("Повтор позиции в строке "+(i+1)+". Проверьте конфигурации.");
      seen.add(key);
      out.push(name+" — "+(amount||"Цену уточняйте")+(signs[0]?" "+signs[0]:""));
      active=true;
      count++;
    }
    if(!count||!active||!category)throw Error("Вставьте прайс DanEL с заголовком «Категория» и ценами.");
    return {text:out.join("\n"),count,category:names.join(", ")};
  }
  function exported(data,now=Date.now()){
    if(!Array.isArray(data?.messages)||data.chats)throw Error("Выберите result.json с историей одной группы DanEL.");
    const latest=new Map();
    for(const item of data.messages){
      if(item?.type!=="message"||item.forwarded_from||item.forwarded_from_id)continue;
      const at=Number(item.date_unixtime)*1000;
      if(!Number.isSafeInteger(at)||at<1||at>now+300000||at<=now-72*3600000)continue;
      const value=typeof item.text==="string"?item.text:Array.isArray(item.text)?
        item.text.map(x=>typeof x==="string"?x:x?.text||"").join(""):"";
      if(!/категория\s*:/i.test(value)||!/актуальное наличие и цены/i.test(value))continue;
      const key=value.match(/категория\s*:\s*([^\n]+)/i)?.[1].trim().toLowerCase();
      if(!key)continue;
      const old=latest.get(key);
      if(!old||at>old.at||(at===old.at&&Number(item.id)>old.id))latest.set(key,{at,value,id:Number(item.id)});
    }
    if(!latest.size)throw Error("Нет сообщений DanEL за последние 72 часа. Проверьте дату выгрузки и выберите только группу с прайсами.");
    return [...latest.values()].sort((a,b)=>b.at-a.at).map(p=>({...parse(p.value),updatedAt:new Date(p.at).toISOString(),postId:p.id,telegram:true}));
  }
  function priceText(input){
    const parsed=parse(input);
    const lines=parsed.text.split("\n").filter(l=>!/цену уточняйте/i.test(l));
    if(!lines.some(l=>l.includes(" — ")))throw Error("Публикация содержит только цены по запросу.");
    return lines.join("\n");
  }
  globalThis.MarketDanEL=Object.freeze({parse,exported,priceText});
})();
