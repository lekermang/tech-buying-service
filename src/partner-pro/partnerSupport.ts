/** Pure display helpers. All real rates, balances and links originate on the server. */
export type Kind = "apple" | "other" | "repair" | "gold";
export type Rate = { min: number; max: number };
export type Tariffs = {
  version: string;
  apple: Rate;
  other: Rate;
  repair: Rate;
  gold: Rate | null; // owner decision pending when null
  referralBonus: number;
};
export const TRAINING_TARIFFS: Tariffs = {
  version: "training-v6",
  apple: { min: 1000, max: 1500 }, other: { min: 300, max: 500 },
  repair: { min: 500, max: 500 }, gold: null, referralBonus: 1000,
};
export function validRate(rate: Rate | null): rate is Rate {
  return rate !== null && Number.isSafeInteger(rate.min) && Number.isSafeInteger(rate.max)
    && rate.min > 0 && rate.max >= rate.min;
}
export function money(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB",
    maximumFractionDigits: 0 }).format(value);
}
export function rateLabel(rate: Rate | null): string {
  if (!validRate(rate)) return "По согласованию";
  return rate.min === rate.max ? money(rate.min) : money(rate.min) + " – " + money(rate.max);
}
export function planGoal(goal: number, earned: number, rate: Rate | null) {
  if (!Number.isSafeInteger(goal) || goal < 10000 || goal > 200000
      || !Number.isSafeInteger(earned) || earned < 0 || !validRate(rate)) return null;
  const left = Math.max(0, goal - earned);
  return { left, progress: Math.min(100, Math.floor(earned / goal * 100)),
    dealsMin: Math.ceil(left / rate.max), dealsMax: Math.ceil(left / rate.min) };
}
export type ReferralSummary = {
  inviteeId: string; inviteeLabel: string; confirmed: number; required: number;
  bonus: number; state: "in_progress" | "pending" | "available" | "paid" | "review";
};
export function referralProgress(summary: ReferralSummary) {
  if (!Number.isSafeInteger(summary.required) || summary.required < 1 ||
      !Number.isSafeInteger(summary.confirmed) || summary.confirmed < 0) return null;
  const done = Math.min(summary.confirmed, summary.required);
  return { done, required: summary.required, percent: Math.floor(done / summary.required * 100) };
}
export function isVisitCode(value: string): boolean {
  return /^[0-9]{4}$/.test(value);
}
const VISIT_URL = "https://skypka24.com/visit";
export type VisitDetails = { code: string; scheduledLabel: string; kind: Kind; preliminaryPrice?: number };
/** scheduledLabel is a display value from the actual booking, in Kaluga local time. No client PII in the URL. */
export function visitMessage(details: VisitDetails): string {
  if (!isVisitCode(details.code) || !details.scheduledLabel.trim() ||
    /[\r\n]/.test(details.scheduledLabel)) throw new Error("Укажите код и время визита");
  const kindLabel: Record<Kind, string> = { apple: "выкуп техники", other: "выкуп техники",
    repair: "ремонт", gold: "оценку золота" };
  const lines = [
    "Здравствуйте! Записали вас на " + kindLabel[details.kind] + " в Скупка24.",
    "Время: " + details.scheduledLabel + " (Калуга).",
    "Код заявки: " + details.code + ". Назовите его приёмщику.",
    "Калуга, ул. Кирова, 11 — чёрная дверь под лестницей, таблички «ВХОД» / «РЕМОНТ24».",
    "Как добраться: " + VISIT_URL,
  ];
  if (typeof details.preliminaryPrice === "number" && Number.isSafeInteger(details.preliminaryPrice)
      && details.preliminaryPrice > 0)
    lines.push("Предварительный ориентир: " + money(details.preliminaryPrice) + ". Итог после осмотра и согласования.");
  else lines.push("Окончательная стоимость определяется после осмотра и согласования.");
  if (details.kind === "repair")
    lines.push("Диагностика — 500 ₽ при отказе после её проведения; при выполненном у нас ремонте бесплатна. Стоимость работ согласуем заранее.");
  else lines.push("Для оформления сделки возьмите паспорт.");
  lines.push("Если планы изменятся, сообщите мне, подберём другое время.");
  return lines.join("\n");
}
