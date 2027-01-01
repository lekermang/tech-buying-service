import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { importTelegramHtmlDir } from "../src/retail-import.mjs";
import { applyRetailImport } from "../src/retail.mjs";
import { loadState, saveState } from "../src/store.mjs";
import { photoIdFromSource, resolveTelegramPhoto } from "../src/photo-match.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const downloadPhotos = args.includes("--photos");
const photosOnly = args.includes("--photos-only");
const exportDir = args.find((item) => !item.startsWith("--")) || "C:/Users/Rog/Downloads/Telegram Desktop/ChatExport_2026-12-31";
const dataDir = path.join(root, "../data/runtime");
const photoDir = path.join(root, "../data/retail-photos");

await fs.mkdir(photoDir, { recursive: true });
const state = await loadState(dataDir);
let report = { files: 0, categories: [], recognized: 0, duplicates: 0, photos: 0, askPrice: 0, latestAt: state.retail?.suppliers?.danel?.lastUpdate || "", items: Object.values(state.retail?.products || {}) };
let applied = { added: 0, updated: 0, total: report.items.length };
if (!photosOnly) {
  report = await importTelegramHtmlDir(exportDir);
  // Keep order history, custom prices and stable product IDs across imports.
  applied = applyRetailImport(state, report.items, { latestAt: report.latestAt, source: "danel", full: true });
  await saveState(dataDir, state);
}

let downloaded = 0;
let failed = 0;
if (downloadPhotos) {
  const ids = [...new Set(report.items.map((item) => photoIdFromSource(item.photoSource)).filter(Boolean))];
  for (const id of ids) {
    const packed = await resolveTelegramPhoto(`https://t.me/appledysonphoto/${id}`, photoDir);
    if (!packed) {
      failed += 1;
      continue;
    }
    await fs.writeFile(path.join(photoDir, `${id}.jpg`), packed.buf);
    downloaded += 1;
  }
}

const summary = {
  files: report.files,
  categories: report.categories.length,
  recognized: report.recognized,
  duplicates: report.duplicates,
  photosLinked: report.photos ?? report.items.filter((item) => item.photoSource).length,
  askPrice: report.askPrice,
  latestAt: report.latestAt,
  added: applied.added,
  updated: applied.updated,
  total: applied.total,
  downloaded,
  failed,
};
console.log(JSON.stringify(summary, null, 2));
