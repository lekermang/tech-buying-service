// Pure parser for a pasted price post or an exported public wall response.
// No credentials, cross-origin requests or rendering of VK markup.
(() => {
  const community = -235938711;
  function postText(input) {
    const lines = String(input).replace(/\r\n?/g,"\n").split("\n");
    if (lines.length > 3000) throw Error("Слишком много строк. Разделите прайс.");
    let count=0;
    const out=[];
    const wrong=i=>Error("Строка "+(i+1)+". Оставьте одну модель и одну цену в рублях через тире.");
    for (const [i,value] of lines.entries()) {
      const row=value.replace(/[\u200b\ufe0f]/g,"").replace(/[\u00a0\u202f]/g," ").trim();
      if (!row || /^актуальное наличие[\s:!]*$/i.test(row) || /^(✅\s*(в наличии|у поставщика)|🚗\s*под заказ)[.!]?$/i.test(row)) continue;
      if (row.length>240 || /[<>&]|(?:https?:\/\/|vk\.com\/|vk\.ru\/|t\.me\/|\[club\d+|(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[- ]?\d{2}[- ]?\d{2})/i.test(row)) throw wrong(i);
      const group = row.match(/^(?:категория\s*:\s*|📱\s*|💻\s*|🎧\s*)(.{2,70})$/i);
      if (group && !/[-—–]\s*\d{3}|₽|✅|🚗/.test(group[1])) {
        out.push("Категория: "+group[1].trim());
        continue;
      }
      const signs=row.match(/[✅🚗]/gu)||[];
      const line=row.replace(/[✅🚗]/gu,"").trim();
      const parts=line.match(/^(.+?)(?:\s+[-–—]\s*|[–—;\t]\s*)(?:(\d{3,7}|\d{1,3}(?: \d{3}){1,2})\s*(?:₽|руб\.?|р\.)?|цен[уы] уточняйте)$/i);
      if (!parts || signs.length>1) throw wrong(i);
      const model=parts[1].trim();
      const amount=parts[2] && Number(parts[2].replace(/ /g,""));
      if (!/[а-яёa-z0-9]/i.test(model) || model.length<2 || model.length>175 ||
        /(?:₽|[-—–]\s*\d{4,}|уточняйте|категория\s*:|актуальное наличие|доставка|скидка|оплата)/i.test(model) ||
        (parts[2] && (amount<100 || amount>9999999))) throw wrong(i);
      out.push(model+" — "+(amount||"Цену уточняйте")+(signs[0]?" "+signs[0]:""));
      count++;
    }
    if (!count) throw Error("В публикации нет цен. Нужен текст прайса.");
    return {text:out.join("\n"),count};
  }
  function exported(data,now=Date.now(),hours=72) {
    const list=data?.response?.items;
    if (!Array.isArray(list) || list.length>100) throw Error("Ожидается JSON с записями стены VK.");
    const results=[];
    for(const entry of list){
      if(entry?.owner_id!==community || entry.from_id!==community || entry.copy_history?.length ||
        entry.marked_as_ads || entry.is_deleted || (entry.post_type && entry.post_type!=="post") ||
        !Number.isSafeInteger(entry.id) || entry.id<=0 || typeof entry.text!=="string") continue;
      const at = entry.date*1000;
      if (!Number.isSafeInteger(entry.date) || at>now+300000 || at<=now-hours*3600000) continue;
      // Do not renew a stale post from the wall retrieval time or an unrelated edit.
      if(!/(?:[-–—;\t]\s*(?:\d{3}|\d+ \d{3}|цен[уы] уточняйте))/i.test(entry.text))continue;
      results.push({ ...postText(entry.text), updatedAt:new Date(at).toISOString(),postId:entry.id });
    }
    if (!results.length) throw Error("Нет свежих прайсов группы VK 235938711.");
    return results.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||b.postId-a.postId);
  }
  globalThis.MarketVK=Object.freeze({postText,exported});
})();
