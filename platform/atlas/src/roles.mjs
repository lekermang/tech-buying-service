// Снимок публичного каталога https://polza.ai/api/v1/models на 28.12.2026.
// Цены меняются поставщиком в одностороннем порядке. Перед платным вызовом сверяйте каталог.
export const POLZA_BASE_URL = "https://polza.ai/api/v1";
export const CATALOG_CAPTURED_AT = "2026-12-28T15:34:21.225Z";
export const CATALOG_COUNT = 378;

export const roles = {
  developer: {
    id: "anthropic/claude-opus-5.6",
    name: "Anthropic: Claude Opus 5.6",
    context: 1_000_000,
    maxCompletion: 128_000,
    promptPerMillionRub: 496.488,
    completionPerMillionRub: 2482.44,
    tools: true,
    structuredOutputs: true,
    supportsStream: false,
    fz152: false,
    storesInRussia: false,
  },
  fallback: {
    id: "anthropic/claude-sonnet-5.6",
    name: "Anthropic: Claude Sonnet 5.6",
    context: 1_000_000,
    maxCompletion: 128_000,
    promptPerMillionRub: 248.244,
    completionPerMillionRub: 1241.22,
    tools: true,
    structuredOutputs: true,
    supportsStream: false,
    fz152: false,
    storesInRussia: false,
  },
  review: {
    id: "anthropic/claude-sonnet-5.6",
    name: "Anthropic: Claude Sonnet 5.6",
    context: 1_000_000,
    maxCompletion: 128_000,
    promptPerMillionRub: 248.244,
    completionPerMillionRub: 1241.22,
    tools: true,
    structuredOutputs: true,
    supportsStream: false,
    fz152: false,
    storesInRussia: false,
  },
  security: {
    id: "anthropic/claude-opus-5.6",
    name: "Anthropic: Claude Opus 5.6",
    context: 1_000_000,
    maxCompletion: 128_000,
    promptPerMillionRub: 496.488,
    completionPerMillionRub: 2482.44,
    tools: true,
    structuredOutputs: true,
    supportsStream: false,
    fz152: false,
    storesInRussia: false,
  },
  fast: {
    id: "anthropic/claude-haiku-5.5",
    name: "Anthropic: Claude Haiku 5.5",
    context: 1_000_000,
    maxCompletion: null,
    promptPerMillionRub: 8.22,
    completionPerMillionRub: 41.1,
    tools: true,
    structuredOutputs: false,
    supportsStream: false,
    fz152: false,
    storesInRussia: false,
  },
  economy: {
    id: "deepseek/deepseek-v4.1-flash-1214",
    name: "DeepSeek: DeepSeek V4.1 Flash 1214",
    context: 1_050_000,
    maxCompletion: 393_200,
    promptPerMillionRub: 12.4122,
    completionPerMillionRub: 49.6488,
    tools: true,
    structuredOutputs: true,
    supportsStream: true,
    fz152: false,
    storesInRussia: false,
  },
  personalData: {
    id: "yandex/yandexgpt-5-lite",
    name: "YandexGPT Lite 5",
    context: 32_000,
    maxCompletion: null,
    promptPerMillionRub: 302,
    completionPerMillionRub: 302,
    tools: false,
    structuredOutputs: false,
    supportsStream: false,
    fz152: true,
    storesInRussia: true,
  },
};

export function providerCostRub(model, promptTokens, completionTokens) {
  if (!Number.isFinite(promptTokens) || !Number.isFinite(completionTokens)) {
    throw Object.assign(new Error("Некорректный объём токенов"), { code: "bad_tokens" });
  }
  if (promptTokens < 0 || completionTokens < 0) {
    throw Object.assign(new Error("Отрицательный объём токенов"), { code: "bad_tokens" });
  }
  const rub =
    (promptTokens / 1_000_000) * model.promptPerMillionRub +
    (completionTokens / 1_000_000) * model.completionPerMillionRub;
  return Math.round(rub * 100) / 100;
}
