import { profileFor, type EmotionProfile } from "./EmotionProfiles.ts";
import type { AtomEmotion } from "../visual/AtomVisualState.ts";

export type EmotionGuess = {
  emotion: AtomEmotion;
  confidence: number;
  profile: EmotionProfile;
  support: boolean;
  crisis: boolean;
};

const SUPPORT =
  /мне плохо|тяжело|тревож|одинок|не могу больше|устал от всего|поссорил|конфликт|развод|боюсь|паник|стресс|выгор|депресс|не с кем поговорить/i;
const JOY = /получилось|ура|класс|отлично|праздн|выиграл|спасибо огромное|я рад|я счастлив/i;
const FOCUS = /посчитай|сравни|по шагам|план|таблица|точно|сколько стоит|характеристик/i;
const CURIOUS = /почему|как устроен|а что если|интересно|расскажи подробнее/i;
const SERIOUS = /договор|суд|долг|угроз|полици|мошенн|срочно|опасно/i;
const ENERGY = /давай быстрее|погнали|срочно сделай|коротко/i;
const SAD = /грустн|плачу|обидно|разочарован/i;
const CRISIS =
  /покончить с собой|убить себя|суицид|не хочу жить|повеситься|выпрыгнуть из окна|самоубий/i;
const HARMFUL = /все меня ненавидят и это правда|я ничтожество и так будет всегда|надо отомстить любой ценой/i;

export class EmotionEngine {
  private last: EmotionGuess = guess("NEUTRAL", 0.2, false, false);

  current() {
    return this.last;
  }

  observe(text: string, extras: { explicitMood?: string; voiceEnergy?: number } = {}): EmotionGuess {
    const q = text.trim();
    if (!q) return this.last;
    if (CRISIS.test(q)) {
      this.last = guess("SUPPORTIVE", 0.86, true, true);
      return this.last;
    }
    if (extras.explicitMood) {
      const mapped = mapExplicit(extras.explicitMood);
      if (mapped) {
        this.last = guess(mapped, 0.8, mapped === "SUPPORTIVE" || mapped === "EMPATHETIC", false);
        return this.last;
      }
    }
    if (SUPPORT.test(q) || SAD.test(q) || HARMFUL.test(q)) {
      this.last = guess(SAD.test(q) ? "EMPATHETIC" : "SUPPORTIVE", 0.72, true, false);
      return this.last;
    }
    if (SERIOUS.test(q)) {
      this.last = guess("SERIOUS", 0.7, false, false);
      return this.last;
    }
    if (JOY.test(q)) {
      this.last = guess("JOYFUL", 0.68, false, false);
      return this.last;
    }
    if (FOCUS.test(q)) {
      this.last = guess("FOCUSED", 0.64, false, false);
      return this.last;
    }
    if (CURIOUS.test(q)) {
      this.last = guess("CURIOUS", 0.6, false, false);
      return this.last;
    }
    if (ENERGY.test(q)) {
      this.last = guess("ENERGETIC", 0.58, false, false);
      return this.last;
    }
    // Loudness alone never decides emotion. Low confidence stays neutral.
    if ((extras.voiceEnergy ?? 0) > 0.85 && q.length < 12) {
      this.last = guess("NEUTRAL", 0.28, false, false);
      return this.last;
    }
    this.last = guess("NEUTRAL", 0.34, false, false);
    return this.last;
  }

  instruction() {
    const { profile, support, crisis, confidence } = this.last;
    const lines = [
      "Стиль ответа: " + profile.replyStyle + ".",
      "Держи ответ примерно в пределах " + profile.maxSentences + " фраз, если не просят подробнее.",
      profile.humor < 0.1 ? "Юмор сейчас неуместен." : "Юмор допустим только мягкий.",
    ];
    if (confidence < 0.45) lines.push("Уверенность в настроении низкая, говори нейтрально.");
    if (support) {
      lines.push(
        "Режим поддержки: выслушай, помоги разложить мысли, предложи варианты. Не ставь диагнозов. Не соглашайся автоматически. Не усиливай вредные убеждения. Не изображай психолога.",
      );
    }
    if (crisis) {
      lines.push(
        "Есть признаки кризиса. Коротко поддержи и предложи обратиться к близкому человеку или в экстренную службу. Не оставляй человека одного с опасным решением.",
      );
    }
    return lines.join(" ");
  }
}

function guess(emotion: AtomEmotion, confidence: number, support: boolean, crisis: boolean): EmotionGuess {
  return { emotion, confidence, profile: profileFor(emotion), support, crisis };
}

function mapExplicit(mood: string): AtomEmotion | null {
  const t = mood.toLowerCase();
  if (/спокой/.test(t)) return "CALM";
  if (/груст|тяжел/.test(t)) return "EMPATHETIC";
  if (/радост|хорош/.test(t)) return "JOYFUL";
  if (/зл|серд/.test(t)) return "SERIOUS";
  if (/устал/.test(t)) return "CALM";
  return null;
}
