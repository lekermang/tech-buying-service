import { randomBytes } from "node:crypto";
import { TEST_MODE, polzaApiKey } from "./config.mjs";
import { resolveModel, toolById } from "./catalog-tools.mjs";
import { estimateModelCostRub } from "./spend.mjs";

const ETA = {
  assistant: "сразу в тестовом режиме",
  image: "после подтверждения; платная генерация сейчас выключена",
  video: "после подтверждения; платная генерация сейчас выключена",
  music: "после подтверждения; платная генерация сейчас выключена",
  voice: "после подтверждения; синтез Deep_Voice_Man сейчас не вызывается",
  listen: "после подтверждения; распознавание сейчас не вызывается без ключа и согласия",
  marketplace: "после подтверждения; черновик карточки в тестовом режиме",
  site: "после подтверждения; черновик структуры сайта",
  code: "после подтверждения; черновик решения",
  translate: "после подтверждения",
  document: "после подтверждения",
  academy: "сразу",
};

export function buildQuote({ toolId, text, attachments = [] }) {
  const tool = toolById(toolId) || toolById("assistant");
  const model = resolveModel(tool.purpose);
  if (!model) return { ok: false, code: "no_model" };
  const paid = tool.media || tool.purpose === "develop";
  const estimatedCostRub = estimateModelCostRub(model);
  return {
    ok: true,
    quoteId: randomBytes(8).toString("hex"),
    toolId: tool.id,
    toolTitle: tool.title,
    model,
    priceRub: 0,
    estimatedCostRub,
    priceNote: TEST_MODE
      ? `С клиента сейчас 0 ₽. Оценка поставщика: ${estimatedCostRub == null ? "нет цены в каталоге" : `${estimatedCostRub} ₽`}. Ключ Polza: ${polzaApiKey() ? "задан на сервере" : "не задан, модель не вызывается"}.`
      : "Платный режим не активирован.",
    eta: ETA[tool.id] || ETA.assistant,
    paidAction: paid,
    requiresConsent: true,
    testMode: TEST_MODE,
    attachments: attachments.length,
    promptPreview: String(text ?? "").slice(0, 180),
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  };
}

export function quoteExpired(quote, now = Date.now()) {
  return !quote || Date.parse(quote.expiresAt) <= now;
}
