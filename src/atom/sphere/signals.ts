import type { AtomEmotion } from "../visual/AtomVisualState.ts";
import { FORMS, prismCommand, type PrismKey } from "./atom-prism.mjs";

/** Only a short reaction after the answer. Microphone and playback keep their own state. */
export function replyForm(mood: AtomEmotion): PrismKey {
  switch (mood) {
    case "EMPATHETIC":
    case "SUPPORTIVE": return "heart";
    case "CELEBRATION":
    case "JOYFUL": return "smile";
    case "CURIOUS": return "wow";
    case "ENERGETIC": return "rocket";
    default: return "done";
  }
}

export type PrismSignal = { key: PrismKey; target?: HTMLElement };
export const PRISM_EVENT = "atom:prism-cue";

export function signalPrism(key: PrismKey, target?: HTMLElement) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<PrismSignal>(PRISM_EVENT, { detail: { key, target } }));
  }
}
export function localPrism(text: string): string | null {
  const prompt = text.toLowerCase().replace(/ё/g,"е").replace(/[,!.?…]/g," ").replace(/\s+/g," ").trim().replace(/^атом /,"");
  const help = /^(?:покажи )?(?:где|куда|как) (?:нажать чтобы )?(?:добавить|прикрепить|загрузить|ввести|создать|найти|открыть|сделать) (фото|файл|запрос|текст|видео|сайт|музыку|озвучку|изображение)$/.exec(prompt);
  if (help && typeof document !== "undefined" && !document.hidden) {
    const mode: Record<string, string> = {фото:"image", изображение:"image", файл:"attachment", запрос:"prompt", текст:"chat", видео:"video", сайт:"site", музыку:"music", озвучку:"tts"};
    const selector = '[data-prism-target="' + mode[help[1]] + '"]';
    const findAttachment = /(?:добавить|прикрепить|загрузить) фото$/.test(prompt);
    const target = document.querySelector<HTMLElement>(findAttachment ? "[data-prism-attach]" : selector);
    if (target && target.getClientRects().length && target.isConnected) {
      signalPrism("point",target);
      return "Подсветил нужное место.";
    }
  }
  const key = prismCommand(text);
  if (!key) return null;
  signalPrism(key);
  if (key === "idle") return "Возвращаю сферу.";
  if (key === "heart" && /спасибо|благодарю/i.test(text)) return "Всегда рад помочь!";
  if (key === "smile") return "Улыбаюсь!";
  if (key === "wink") return "Подмигиваю!";
  return "Показываю образ «" + FORMS[key] + "».";
}
