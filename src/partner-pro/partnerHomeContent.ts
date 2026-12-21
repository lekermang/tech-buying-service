import type { Kind, Tariffs } from "./partnerSupport";

export type WorkCard = {
  kind: Kind; title: string; subtitle: string; example: string;
  steps: readonly string[]; message: string;
};
/** The partner arranges the visit. All inspection, appraisal, purchase and payment happen in the store. */
export const WORK_CARDS: readonly WorkCard[] = [
  { kind:"apple", title:"Apple", subtitle:"iPhone, iPad, MacBook, Watch",
    example:"Знакомый продаёт iPhone. Предложите оценку в Скупка24 и запишите его на удобное время.",
    steps:["Спросите, какую модель клиент продаёт.","Согласуйте время и отправьте код заявки.","Приёмщик сам проверит устройство и оформит покупку."],
    message:"Здравствуйте! Если вы ещё продаёте iPhone или другую технику Apple, могу записать вас на оценку в Скупка24, Калуга, Кирова, 11. Специалист проверит устройство и предложит цену на месте. Когда вам удобно?" },
  { kind:"other", title:"Другая техника", subtitle:"Samsung, Xiaomi, ноутбуки, консоли",
    example:"У знакомого лежит ненужный смартфон или ноутбук. Предложите продать его через наш офис.",
    steps:["Уточните, что человек хочет продать.","Создайте заявку, выберите время визита.","Модель, состояние и цену проверит наш приёмщик."],
    message:"Здравствуйте! Хотите продать ненужную технику? Скупка24 на Кирова, 11 проведёт проверку и предложит цену. Могу записать вас на удобное время." },
  { kind:"repair", title:"Ремонт", subtitle:"Телефоны, планшеты, устройства",
    example:"Человек разбил экран или телефон плохо заряжается. Запишите его на консультацию мастера.",
    steps:["Спросите модель и что случилось.","Передайте код и адрес мастерской.","Мастер выполнит диагностику, согласует цену и ремонт."],
    message:"Здравствуйте! Могу записать вас на ремонт в Скупка24, Кирова, 11. Мастер проверит телефон и согласует стоимость до работ. Если цена пока неизвестна, диагностика 500 ₽ при отказе после её проведения; при выполнении ремонта у нас бесплатна. Когда удобно приехать?" },
  { kind:"gold", title:"Золото", subtitle:"Кольца, цепочки, серьги, браслеты",
    example:"У человека есть ненужное или сломанное золотое украшение. Предложите приехать на оценку.",
    steps:["Спросите, какое украшение хотят продать.","Запишите клиента на визит и отправьте код.","Владелец или приёмщик сам проверит пробу, вес, подлинность и назовёт цену."],
    message:"Здравствуйте! Если хотите продать кольцо, цепочку или другое золотое украшение, могу записать вас на оценку в Скупка24, Калуга, Кирова, 11. Специалист проверит пробу и вес и предложит цену на месте. Не нужно заранее взвешивать или проверять украшение. Когда удобно приехать?" },
];
export const EASY_STEPS = [
  ["Найдите клиента","Знакомый или человек из объявления хочет продать технику, сдать золото или отремонтировать телефон."],
  ["Запишите в магазин","Выберите направление, согласуйте дату и время. Отправьте готовое сообщение с четырёхзначным кодом."],
  ["Получите награду","Мы сами проверяем товар, согласуем стоимость, оформляем сделку. После подтверждённой оплаты начисляется вознаграждение."],
] as const;
export type ScenarioCounts = Record<Kind, number>;
export function estimateOwnDeals(counts: ScenarioCounts, tariffs: Tariffs) {
  let min=0, max=0, unpriced=0;
  let priced=0;
  for (const kind of ["apple","other","repair","gold"] as const) {
    const n=counts[kind], rate=tariffs[kind];
    if (!Number.isSafeInteger(n)||n<0||n>10000) return null;
    if (!n) continue;
    if (!rate || !Number.isSafeInteger(rate.min) || !Number.isSafeInteger(rate.max) || rate.min<=0 || rate.max<rate.min) {
      unpriced+=n; continue;
    }
    const low=n*rate.min, high=n*rate.max;
    if (!Number.isSafeInteger(low)||!Number.isSafeInteger(high)) return null;
    min+=low; max+=high; priced+=n;
  }
  return Number.isSafeInteger(min)&&Number.isSafeInteger(max)?{min,max,unpriced,priced}:null;
}
/** Example for *qualified* direct members only, future base commissions excluding referral bonuses. No invitation cap. */
export function estimateReferralScenario(qualifiedCount:number, futureCommissionRubPerPartner:number, rateBps:number, starterRub:number) {
  if (![qualifiedCount,futureCommissionRubPerPartner,rateBps,starterRub].every(Number.isSafeInteger)
    || qualifiedCount<0 || futureCommissionRubPerPartner<0 || rateBps<0 || rateBps>10000 || starterRub<0) return null;
  const base=qualifiedCount*futureCommissionRubPerPartner;
  const starter=qualifiedCount*starterRub;
  const monthlyNumerator=base*rateBps;
  if (![base,starter,monthlyNumerator].every(Number.isSafeInteger)) return null;
  return {starterOnceRub:starter, subsequentExampleRub:monthlyNumerator/10000};
}
