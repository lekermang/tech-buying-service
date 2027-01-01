import { ensureRetailState, applyRetailImport } from "./retail.mjs";
import { importPriceText } from "./retail-import.mjs";
import { productKey } from "./retail-parse.mjs";
import "../web/vk-prices.js";

// The URL is installation configuration, never supplied by a browser or chat message.
// Feed { updatedAt: ISO-8601, text: "Категория: …\nСтрока - 45000 ✅" } is a partial update.
export async function fetchFeed(url, get = fetch) {
  try {
    const target = new URL(url);
    if (target.protocol !== "https:" || target.username || target.password) return null;
    const response = await get(target, { redirect: "error", signal: AbortSignal.timeout(9000), headers: { accept: "application/json" } });
    if (!response.ok || !response.body) return null;
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 2_000_000) return null;
      chunks.push(chunk);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (Array.isArray(data?.response?.items)) return { vk: data };
    const { updatedAt, text } = data;
    return { updatedAt, text };
  } catch {
    return null;
  }
}

export function parseVKPrice(text,updatedAt) {
  const parsed = MarketVK.postText(text);
  const report = importPriceText(parsed.text,{source:"danel", updatedAt});
  if (report.recognized!==parsed.count || report.duplicates || report.items.some(p=>!p.model ||
    (p.askPrice ? !/цену уточняйте/i.test(p.raw) : !Number.isSafeInteger(p.supplierPrice) || p.supplierPrice<=0)))
    throw Error("Проверьте повторяющиеся модели и суммы из VK.");
  return report;
}

function importWall(state, data, now, hours, finish) {
  const byModel = new Map();
  try {
    const posts = MarketVK.exported(data,now,hours);
    for (const post of posts) {
      const {items} = parseVKPrice(post.text,post.updatedAt);
      for (const row of items) {
        const key=productKey(row);
        const seen=byModel.get(key);
        if (seen && seen.updatedAt===post.updatedAt && (seen.supplierPrice!==row.supplierPrice || seen.stock!==row.stock))
          throw Error("Два значения одной модели на одну дату. Цены сохранены.");
        if (!seen) byModel.set(key,{...row, vkPostId:post.postId});
      }
    }
    const current=new Map(Object.values(state.retail.products).map(p=>[p.key,p]));
    const changes=[...byModel].filter(([key,row])=>{
      const old=current.get(key);
      return !old || Date.parse(old.updatedAt)<Date.parse(row.updatedAt);
    }).map(([,row])=>row);
    if (!changes.length) return finish(true,"same","В VK нет более свежих цен.");
    const appliedAt=changes.map(p=>p.updatedAt).sort().at(-1);
    const result=applyRetailImport(state,changes,{latestAt:appliedAt,full:false});
    if(!result.ok) return finish(false,"ignored",result.message);
    return finish(true,"applied","Загружены цены из выгрузки VK.",{
      appliedAt, added:result.added, changed:result.changed, skipped:result.skipped,
    });
  } catch (e) {
    return finish(false,"invalid",e.message);
  }
}

export function acceptFeed(state, pack, now = Date.now()) {
  const retail = ensureRetailState(state);
  const old = retail.feed || {};
  const finish = (ok, status, message, extra = {}) => {
    retail.feed = { ...old, ok, status, message, checkedAt: new Date(now).toISOString(), ...extra };
    return retail.feed;
  };
  if (pack?.vk) return importWall(state,pack.vk,now,Number(retail.settings.staleHours || 72),finish);
  if (!pack || typeof pack.text !== "string" || !/^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(pack.updatedAt || "")) {
    return finish(false, "unavailable", "Источник не ответил или формат неверен. Цены сохранены.");
  }
  const time = Date.parse(pack.updatedAt);
  if (!Number.isFinite(time) || time > now + 300000 || now - time >= Number(retail.settings.staleHours || 72) * 3600000 || time < Date.parse(old.appliedAt)) {
    return finish(false, "expired", "Дата прайса вне допустимого периода. Цены сохранены.");
  }
  if (time === Date.parse(old.appliedAt)) return finish(true, "same", "Нового прайса нет.");
  const { items } = importPriceText(pack.text, { source: "danel", updatedAt: pack.updatedAt });
  if (!items.length || items.some(p => (!p.supplierPrice && !/уточняйте/i.test(p.raw)) || !p.model || p.title.length > 200)
      || new Set(items.map(productKey)).size !== items.length) {
    return finish(false, "invalid", "Неоднозначные или пустые строки. Проверьте источник.");
  }
  const result = applyRetailImport(state, items, { latestAt: pack.updatedAt, full: false });
  if (!result.ok) return finish(false, "ignored", result.message);
  return finish(true, "applied", "Новый прайс обработан.", {
    appliedAt: new Date(time).toISOString(), added: result.added, changed: result.changed, skipped: result.skipped,
  });
}
