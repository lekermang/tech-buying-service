import { findModel, listModels } from "../../atlas/src/catalog.mjs";
import { VOICE_ID } from "./config.mjs";

const PREFERRED = {
  chat: "deepseek/deepseek-v4.1-flash-1214",
  fast: "anthropic/claude-haiku-5.5",
  develop: "anthropic/claude-opus-5.6",
  image: "google/gemini-nano-banana-3",
  imageAlt: "black-forest-labs/flux-3-image",
  video: "bytedance/seedance-2-5-flash",
  music: "suno/generate",
  tts: "minimax/speech-2.8-hd",
  stt: "openai/whisper-large-v3-turbo",
  sttRu: "ai-sage/gigaam-v3",
};

export const TOOLS = [
  { id: "assistant", title: "Личный помощник", purpose: "chat", media: false },
  { id: "image", title: "Фото и изображения", purpose: "image", media: true },
  { id: "video", title: "Видео", purpose: "video", media: true },
  { id: "music", title: "Музыка", purpose: "music", media: true },
  { id: "voice", title: "Озвучка", purpose: "tts", media: true },
  { id: "listen", title: "Расшифровка голоса", purpose: "stt", media: true },
  { id: "marketplace", title: "Marketplace Studio", purpose: "image", media: true },
  { id: "site", title: "Конструктор сайтов", purpose: "develop", media: false },
  { id: "code", title: "Код", purpose: "develop", media: false },
  { id: "translate", title: "Перевод", purpose: "fast", media: false },
  { id: "document", title: "Документы и файлы", purpose: "chat", media: false },
  { id: "academy", title: "Academy", purpose: "fast", media: false },
];

export function resolveModel(purpose) {
  const preferredId = PREFERRED[purpose] || PREFERRED.chat;
  const preferred = findModel(preferredId);
  if (preferred) return modelView(preferred);
  const type = purpose === "tts" || purpose === "voice" ? "tts" : purpose === "stt" || purpose === "listen" ? "stt" : purpose;
  const fallback = listModels({ type: type === "fast" || type === "develop" || type === "chat" ? "chat" : type })[0];
  return fallback ? modelView(fallback) : null;
}

export function toolById(id) {
  return TOOLS.find((tool) => tool.id === id) ?? null;
}

export function catalogTools() {
  return TOOLS.map((tool) => ({
    ...tool,
    model: resolveModel(tool.purpose),
    voiceId: tool.purpose === "tts" ? VOICE_ID : null,
    paidCallReady: false,
  }));
}

function modelView(model) {
  return {
    id: model.id,
    name: model.name,
    type: model.type,
    endpoint: model.endpoint,
    inCatalog: true,
    promptPerMillionRub: model.promptPerMillionRub ?? null,
    completionPerMillionRub: model.completionPerMillionRub ?? null,
  };
}
