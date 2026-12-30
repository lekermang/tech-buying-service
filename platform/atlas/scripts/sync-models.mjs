import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const response = await fetch("https://polza.ai/api/v1/models");
if (!response.ok) {
  throw new Error(`Каталог Polza недоступен: ${response.status}`);
}
const payload = await response.json();
const models = Array.isArray(payload.data) ? payload.data : [];

const brief = (model) => {
  if (!model) return null;
  const params = model.supported_parameters ?? model.top_provider?.supported_parameters ?? [];
  const pricing = model.top_provider?.pricing ?? {};
  return {
    id: model.id,
    name: model.name,
    type: model.type,
    context: model.context_length ?? model.top_provider?.context_length ?? null,
    maxCompletion: model.max_completion_tokens ?? model.top_provider?.max_completion_tokens ?? null,
    promptPerMillionRub: pricing.prompt_per_million == null ? null : Number(pricing.prompt_per_million),
    completionPerMillionRub: pricing.completion_per_million == null ? null : Number(pricing.completion_per_million),
    currency: pricing.currency ?? null,
    tools: params.includes("tools"),
    structuredOutputs: params.includes("structured_outputs"),
    supportsStream: params.includes("stream"),
    fz152: Boolean(model.is_fz152_compliant),
    storesInRussia: Boolean(model.stores_data_in_russia),
    endpoint: model.endpoints?.[0] ?? null,
  };
};

const types = {};
for (const model of models) types[model.type ?? "unknown"] = (types[model.type ?? "unknown"] ?? 0) + 1;

const byId = (id) => brief(models.find((model) => model.id === id));
const summary = {
  source: "https://polza.ai/api/v1/models",
  capturedAt: new Date().toISOString(),
  count: models.length,
  types,
  roles: {
    developer: byId("anthropic/claude-opus-5.6"),
    fallback: byId("anthropic/claude-sonnet-5.6"),
    fast: byId("anthropic/claude-haiku-5.5"),
    economy: byId("deepseek/deepseek-v4.1-flash-1214"),
    personalData: byId("yandex/yandexgpt-5-lite"),
  },
  fz152: models.filter((model) => model.is_fz152_compliant).map((model) => model.id),
  storesInRussia: models.filter((model) => model.stores_data_in_russia).map((model) => model.id),
};

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "catalog-summary.json");
await fs.mkdir(path.dirname(out), { recursive: true });
await fs.writeFile(out, JSON.stringify(summary, null, 2));
process.stdout.write(JSON.stringify(summary, null, 2));
