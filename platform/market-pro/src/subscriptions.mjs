import { audit, DEFAULT_SETTINGS } from "./store.mjs";
import { nowIso, sha256 } from "./ids.mjs";

export const DAY = 86400000;
export const OPEN_INVOICE = ["pending", "receipt_uploaded", "need_info"];
const fail = (code, message) => ({ ok: false, code, message });
const positive = value => Number.isSafeInteger(value) && value > 0;

// The phone and name live in the service configuration, never in the frontend bundle.
// Switching destination only affects new bills. Old invoices keep their original payee.
export function transferConfig(settings) {
  const [mode, phone, recipient, extra] = String(process.env.MARKET_PRO_SBER || "").split("|").map(x => x.trim());
  if (!["active","staged"].includes(mode) || extra !== undefined || !/^\+7\d{10}$/.test(phone) ||
      !recipient || !/^[\p{L} .'-]{2,64}$/u.test(recipient)) return null;
  const key = sha256(phone + "|" + recipient);
  const choice = settings.subscriptionTransfer;
  const enabled = choice ? choice.enabled && choice.key === key : mode === "active";
  return { key, enabled: Boolean(enabled), phone, recipient, bankName: "Сбербанк" };
}

export function changeTransfer(state, {key, enabled, verified}, actor) {
  const config = transferConfig(state.settings);
  if (!config || key !== config.key || typeof enabled !== "boolean" || verified !== true)
    return fail("check", "Проверьте получателя и подтвердите изменение.");
  state.settings.subscriptionTransfer = {key, enabled};
  audit(state, actor, "subscription_destination", {enabled});
  return {ok:true};
}

// Sber, Kaluga region: the branch changed in August 2026. Preserve the payee
// and every issued invoice. Only update routing for the verified former tuple.
function currentRouting(bank) {
  const d = DEFAULT_SETTINGS.bank;
  if (bank?.account !== d.account || bank.inn !== d.inn || bank.recipient !== d.recipient ||
      bank.bik !== "042908612" || bank.corr !== "30101810100000000612") return bank;
  return { ...bank, bankName:d.bankName, bik:d.bik, corr:d.corr };
}

export function newDestination(settings) {
  const config = transferConfig(settings);
  if (config?.enabled) {
    const { phone, recipient, bankName } = config;
    return {method:"phone", phone, recipient, bankName};
  }
  const {recipient, bankName, account, bik, inn, corr} = currentRouting(settings.bank) || {};
  if (!recipient || !account || !bik) return null;
  return {method:"account", recipient, bankName, account, bik, inn, corr};
}

export function destination(state, invoice) {
  // Bills issued before the phone option were exclusively billed to the business account.
  const bill = invoice.destination || { ...state.settings.bank, method:"account" };
  return invoice.status === "pending" && bill.method === "account" ? currentRouting(bill) : bill;
}

export function plans(settings, user = null, now = Date.now()) {
  const { promo, proDays, tariffs } = settings;
  const offers = [];
  if (!positive(proDays) || proDays > 3660) return offers;
  for (const code of ["PRO","BUSINESS","PREMIUM"]) {
    const tariff = tariffs[code];
    if (!tariff || !positive(tariff.priceRub)) continue;
    const sale = code === "PRO" && promo?.active && positive(promo.priceRub) && (!promo.until || Date.parse(promo.until) > now);
    const priceRub = sale ? Math.min(promo.priceRub, tariff.priceRub) : tariff.priceRub;
    const credit = Math.min(user?.bonusRub || 0, settings.maxReferralDiscountRub ?? 500, priceRub - 1);
    const discountRub = positive(credit) ? credit : 0;
    offers.push({code, priceRub, amountRub:priceRub-discountRub, discountRub, days:proDays, listings:tariff.listings});
  }
  return offers;
}

export function expireBills(state, now = Date.now()) {
  for (const item of Object.values(state.invoices)) {
    if (item.yapayId || item.status !== "pending" || !(Date.parse(item.expiresAt) <= now)) continue;
    item.status = "expired";
    state.ownerQueue = state.ownerQueue.filter(row => row.invoiceId !== item.id);
  }
}

export function billView(invoice) {
  const {id,number,status,amountRub,discountRub,tariff,days,purpose,createdAt,expiresAt,
    receiptAt,paidAt,accessUntil,reviewNote,reviewedAt} = invoice;
  return {...(invoice.yapayId?{online:true}:{}),id,number,status,amountRub,discountRub,tariff,days,purpose,createdAt,expiresAt,receiptAt,
    paidAt,accessUntil,reviewNote,reviewedAt};
}

export function membership(state, user, tariff, details = false, now = Date.now()) {
  expireBills(state,now);
  const own = Object.values(state.invoices).filter(i=>i.userId===user.id).reverse();
  const open = own.find(i=>OPEN_INVOICE.includes(i.status));
  const until = tariff.trial ? user.trialUntil : tariff.code==="FREE" ? null : user.tariffUntil;
  const result = {
    plan:tariff.code, trial:!!tariff.trial, until,
    left:until ? Math.max(0,Math.ceil((Date.parse(until)-now)/DAY)) : null,
    trialDays:user.trialUsed ? 0 : state.settings.trialDays,
    offers:plans(state.settings, user, now),
    current: open ? billView(open) : null,
    last:own.length ? billView(own[0]) : null,
  };
  if (details) {
    result.history = own.filter(i=>i!==open).slice(0,20).map(billView);
    if (!open?.yapayId && open?.status === "pending") result.bank = destination(state,open);
  }
  return result;
}

export function cancelBill(state, user, id) {
  if (!user) return fail("auth", "Войдите через MAX.");
  const bill = state.invoices[id];
  if (!bill || bill.userId !== user.id) return fail("not_found","Счёт не найден.");
  if (bill.yapayId) return fail("online","Дождитесь статуса от Яндекс Пэй.");
  if (bill.status !== "pending") return fail("status","Статус изменился. Обновите страницу.");
  bill.status = "cancelled";
  bill.cancelledAt = nowIso();
  state.ownerQueue = state.ownerQueue.filter(row=>row.invoiceId!==id);
  audit(state, user.id, "invoice_cancel", {invoiceId: id});
  return {ok:true};
}

export function ownerPayments(state, now = Date.now()) {
  expireBills(state,now);
  const bills = Object.values(state.invoices).reverse();
  const people = Object.values(state.users);
  const paid = bills.filter(b=>b.status==="paid");
  const pending = bills.filter(b=>OPEN_INVOICE.includes(b.status));
  function row(b) {
    const person = state.users[b.userId];
    return { ...billView(b), name:person?.shopTitle || person?.name || "Участник",
      method:destination(state,b).method, revision:b.revision || 0,
      reference:b.status==="receipt_uploaded" ? b.receiptNote : undefined,
      bankSuffix:b.bankSuffix };
  }
  return {
    ok:true, transfer:transferConfig(state.settings), ownerLinked:Boolean(state.settings.superOwnerMaxUserId),
    members:people.filter(p=>p.maxUserId && !p.official).length,
    active:people.filter(p=>!p.official && ["PRO","BUSINESS","PREMIUM"].includes(p.tariff) && (!p.tariffUntil || Date.parse(p.tariffUntil)>now)).length,
    revenue:paid.filter(b=>Date.parse(b.paidAt)>now-30*DAY).reduce((v,b)=>v+b.amountRub,0),
    waiting:pending.filter(b=>b.status==="receipt_uploaded").map(row),
    open:pending.filter(b=>b.status!=="receipt_uploaded").map(row),
    recent:bills.filter(b=>["paid","rejected","partial","refunded","tested"].includes(b.status)).sort((a,b)=>Date.parse(b.reviewedAt||b.paidAt)-Date.parse(a.reviewedAt||a.paidAt)).slice(0,30).map(row),
  };
}

// A number typed by the customer cannot establish that the bank credited a transfer.
// Only the owner's statement reference can reserve a credit, once across all accounts.
export function checkReview(state, bill, body) {
  if (!bill || bill.yapayId || bill.status!=="receipt_uploaded" || (bill.revision || 0)!==body.revision)
    return fail("changed","Сведения о платеже изменились. Обновите список.");
  if (body.action === "confirm") {
    const ref = String(body.bankReference || "").normalize("NFKC").replace(/[\s-]/g,"").toUpperCase();
    if (body.verified !== true || body.amountRub!==bill.amountRub || !/^[A-ZА-Я0-9]{6,64}$/.test(ref) || !/\d/.test(ref))
      return fail("check","Укажите номер операции из выписки и подтвердите поступление точной суммы.");
    const bankHash = sha256("bank:" + ref);
    if (Object.values(state.invoices).some(b=>b.bankHash===bankHash))
      return fail("used","Эта банковская операция уже учтена. Проверьте выписку.");
    return {ok:true, bankHash, bankSuffix:ref.slice(-4)};
  }
  const note = String(body.note || "").trim();
  if (!["clarify","reject"].includes(body.action) || note.length < 3 || note.length > 200)
    return fail("reason","Напишите клиенту причину или что нужно уточнить.");
  return {ok:true, note};
}
