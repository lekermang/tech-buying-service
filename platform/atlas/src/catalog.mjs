import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/catalog-models.json");
const snapshot = JSON.parse(fs.readFileSync(file, "utf8"));

export function catalogInfo() {
  return { source: snapshot.source, capturedAt: snapshot.capturedAt, count: snapshot.count };
}

export function listModels({ type, tools, fz152 } = {}) {
  return snapshot.models.filter((model) => {
    if (type && model.type !== type) return false;
    if (tools === true && !model.tools) return false;
    if (fz152 === true && !model.fz152) return false;
    return true;
  });
}

export function findModel(id) {
  return snapshot.models.find((model) => model.id === id) ?? null;
}

export function pickCatalogModel({ purpose, personalData }) {
  if (personalData) {
    return findModel("yandex/yandexgpt-5-lite") ?? listModels({ type: "chat", fz152: true }).find((model) => model.tools !== true) ?? null;
  }
  if (purpose === "voice") return listModels({ type: "tts" })[0] ?? null;
  if (purpose === "listen") return listModels({ type: "stt" })[0] ?? null;
  if (purpose === "image") return listModels({ type: "image" })[0] ?? null;
  if (purpose === "develop") return findModel("anthropic/claude-opus-5.6") ?? listModels({ type: "chat", tools: true })[0] ?? null;
  if (purpose === "fast") return findModel("anthropic/claude-haiku-5.5") ?? listModels({ type: "chat" })[0] ?? null;
  return findModel("deepseek/deepseek-v4.1-flash-1214") ?? listModels({ type: "chat", tools: true })[0] ?? null;
}
