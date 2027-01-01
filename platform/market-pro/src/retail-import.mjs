import fs from "node:fs/promises";
import path from "node:path";
import { categoryFamily, parsePriceMessage, productKey } from "./retail-parse.mjs";

function htmlFiles(names) {
  return names
    .filter((name) => /^messages\d*\.html$/i.test(name))
    .sort((a, b) => {
      const na = Number((a.match(/\d+/) || [1])[0]);
      const nb = Number((b.match(/\d+/) || [1])[0]);
      return na - nb;
    });
}

function messageBlocks(html) {
  return [...String(html || "").matchAll(/<div class="message[\s\S]*?(?=<div class="message |<a class="pagination|$)/g)].map((match) => match[0]);
}

function messageDate(block) {
  const title = (block.match(/title="(\d{2}\.\d{2}\.\d{4} [^"]+)"/) || [])[1] || "";
  if (!title) return "";
  const [date, time] = title.split(" ");
  const [dd, mm, yyyy] = date.split(".");
  return new Date(`${yyyy}-${mm}-${dd}T${(time || "00:00:00").slice(0, 8)}+03:00`).toISOString();
}

export function isCompletePriceMessage(html) {
  const text = String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ");
  const lines = text.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const last = lines.at(-1) || "";
  if (!last) return false;
  if (/категория:|актуальное наличие|^✅|^🚗/i.test(last)) return false;
  if (/уточняйте|\d{4,}|✅|🚗/i.test(last)) return true;
  const productLines = lines.filter((line) => /уточняйте|[-—]\s*\d{4,}/i.test(line));
  return productLines.length >= 3 && !/^[A-Za-zА-Яа-я0-9 /+-]{1,40}$/.test(last);
}

export function importPriceText(text, meta = {}) {
  const chunks = String(text || "").replace(/\r?\n/g, "<br>").split(/<br\s*\/?>\s*(?=Категория:)/i);
  const groups = chunks.map(chunk => parsePriceMessage(chunk, meta));
  const items = groups.flatMap(group => group.items);
  return {
    ok: true, found: items.length, recognized: items.length,
    duplicates: items.length - new Set(items.map(productKey)).size,
    photos: groups.reduce((count,group)=>count+group.photos,0),
    askPrice: items.filter(item => item.askPrice).length,
    categories: [...new Set(groups.map(group => group.category).filter(Boolean))],
    items, latestAt: meta.updatedAt || "",
  };
}

export async function importTelegramHtmlDir(dir) {
  const names = htmlFiles(await fs.readdir(dir));
  const latest = new Map();
  let messages = 0;
  let priceMessages = 0;
  let skippedIncomplete = 0;
  for (const name of names) {
    const html = await fs.readFile(path.join(dir, name), "utf8");
    for (const block of messageBlocks(html)) {
      messages += 1;
      if (!/Категория:/i.test(block) || !/Актуальное наличие/i.test(block)) continue;
      if (!isCompletePriceMessage(block)) {
        skippedIncomplete += 1;
        continue;
      }
      const updatedAt = messageDate(block);
      const parsed = parsePriceMessage(block, { source: "danel", updatedAt });
      if (!parsed.category || parsed.items.length < 1) continue;
      priceMessages += 1;
      const family = categoryFamily(parsed.category);
      const prev = latest.get(family);
      if (!prev || Date.parse(updatedAt || 0) >= Date.parse(prev.updatedAt || 0)) latest.set(family, parsed);
    }
  }
  const items = [];
  const seen = new Set();
  let duplicates = 0;
  for (const pack of latest.values()) {
    for (const item of pack.items) {
      const key = productKey(item);
      if (seen.has(key)) {
        duplicates += 1;
        continue;
      }
      seen.add(key);
      items.push(item);
    }
  }
  return {
    ok: true,
    files: names.length,
    messages,
    priceMessages,
    categories: [...latest.keys()],
    found: items.length + duplicates,
    recognized: items.length,
    duplicates,
    photos: items.filter((item) => item.photoSource).length,
    askPrice: items.filter((item) => item.askPrice).length,
    skippedIncomplete,
    items,
    latestAt: [...latest.values()].map((item) => item.updatedAt).sort().at(-1) || "",
  };
}

export function previewImport(report) {
  return {
    ok: true,
    found: report.found,
    recognized: report.recognized,
    duplicates: report.duplicates,
    photos: report.photos,
    askPrice: report.askPrice,
    categories: report.categories,
    latestAt: report.latestAt,
    note: "Импортируются только последние полные прайсы по категориям. Старые сообщения не считаются текущим наличием.",
  };
}
