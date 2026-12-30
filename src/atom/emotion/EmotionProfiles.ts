import type { AtomEmotion } from "../visual/AtomVisualState.ts";

export type EmotionProfile = {
  id: AtomEmotion;
  replyStyle: string;
  maxSentences: number;
  humor: number;
  detail: number;
  warmth: number;
};

export const EMOTION_PROFILES: Record<AtomEmotion, EmotionProfile> = {
  NEUTRAL: { id: "NEUTRAL", replyStyle: "спокойно и по существу", maxSentences: 3, humor: 0.15, detail: 0.4, warmth: 0.4 },
  CALM: { id: "CALM", replyStyle: "медленно и ровно", maxSentences: 3, humor: 0.05, detail: 0.35, warmth: 0.55 },
  EMPATHETIC: { id: "EMPATHETIC", replyStyle: "бережно, без давления", maxSentences: 4, humor: 0, detail: 0.45, warmth: 0.85 },
  JOYFUL: { id: "JOYFUL", replyStyle: "живо и коротко", maxSentences: 3, humor: 0.45, detail: 0.35, warmth: 0.7 },
  FOCUSED: { id: "FOCUSED", replyStyle: "точно и по шагам", maxSentences: 4, humor: 0, detail: 0.7, warmth: 0.3 },
  CURIOUS: { id: "CURIOUS", replyStyle: "с одним уточняющим вопросом", maxSentences: 3, humor: 0.2, detail: 0.5, warmth: 0.5 },
  SUPPORTIVE: { id: "SUPPORTIVE", replyStyle: "поддерживающе, без диагнозов", maxSentences: 4, humor: 0, detail: 0.5, warmth: 0.9 },
  ENERGETIC: { id: "ENERGETIC", replyStyle: "коротко и бодро", maxSentences: 2, humor: 0.35, detail: 0.3, warmth: 0.55 },
  SERIOUS: { id: "SERIOUS", replyStyle: "сдержанно и точно", maxSentences: 4, humor: 0, detail: 0.65, warmth: 0.35 },
  CELEBRATION: { id: "CELEBRATION", replyStyle: "тепло отметить результат", maxSentences: 2, humor: 0.3, detail: 0.25, warmth: 0.8 },
};

export function profileFor(emotion: AtomEmotion) {
  return EMOTION_PROFILES[emotion];
}
