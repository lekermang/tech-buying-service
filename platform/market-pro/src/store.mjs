import fs from "node:fs/promises";
import path from "node:path";
import { nowIso } from "./ids.mjs";

export const DEFAULT_SETTINGS = {
  brand: "СКУПКА24 MARKET PRO",
  botUsername: "id402810962699_bot",
  botLink: "https://max.ru/id402810962699_bot",
  publicBaseUrl: "",
  trialDays: 7,
  proDays: 30,
  remindDays: 3,
  maxReferralDiscountRub: 500,
  bankApiAgreed: false,
  buyoutSeconds: 300,
  refundDays: 3,
  referralBonusRub: 100,
  referralPaidForFreeMonth: 5,
  referralDaysOne: 7,
  referralDaysFive: 30,
  minMarginRub: 3000,
  buyoutBudgetRub: 150000,
  autoBuyEnabled: false,
  autoBuyLimitRub: 0,
  listingStaleDays: 7,
  promo: { active: false, priceRub: 500, until: null, title: "" },
  aiCostLimitRub: 0,
  freeListingLimit: 8,
  tariffs: {
    FREE: { code: "FREE", title: "FREE", priceRub: 0, listings: 8, bulk: false, ai: false, showcase: true },
    PRO: { code: "PRO", title: "PRO", priceRub: 500, listings: 200, bulk: true, ai: true, showcase: true },
    PREMIUM: { code: "PREMIUM", title: "PREMIUM", priceRub: 2990, listings: 2000, bulk: true, ai: true, showcase: true },
    BUSINESS: { code: "BUSINESS", title: "BUSINESS", priceRub: 1490, listings: 2000, bulk: true, ai: true, showcase: true },
  },
  bank: {
    recipient: "ИНДИВИДУАЛЬНЫЙ ПРЕДПРИНИМАТЕЛЬ МАМЕДОВ АДИЛЬ МИРЗА ОГЛЫ",
    inn: "402810962699",
    account: "40802810422270001866",
    bankName: "КИРОВСКОЕ ОТДЕЛЕНИЕ N8612 ПАО СБЕРБАНК",
    bik: "043304609",
    corr: "30101810500000000609",
  },
  allowedLinkHosts: ["max.ru", "skypka24.com"],
  forbiddenWords: ["оружие", "наркотик", "украден", "поддельн", "обнал", "спайс"],
  ownerMaxUserIds: [],
  superOwnerMaxUserId: null,
};

export function defaultKnowledge() {
  return [
    { id: "kb_reg", q: "Как зарегистрироваться?", a: "Укажите имя, город и роль. Система создаст профиль и витрину, пробный PRO включается автоматически." },
    { id: "kb_lot", q: "Как быстро выложить товар?", a: "Отправьте одно сообщение: модель, память, АКБ и цену. Проверьте черновик и подтвердите публикацию." },
    { id: "kb_pay", q: "Как оплатить PRO?", a: "Откройте «Профиль» → «Подписка». Создайте счёт, сверьте сумму и получателя. После перевода укажите номер операции. Владелец проверит поступление." },
    { id: "kb_buyout", q: "Что такое приоритетный выкуп?", a: "После согласия продавца лот 5 минут виден Скупка24. Если владелец не ответил, товар сам выходит на общую биржу." },
    { id: "kb_deal", q: "Кто принимает оплату за товар?", a: "На первом этапе покупатель и продавец рассчитываются напрямую. Площадка не хранит деньги участников." },
  ];
}

export function emptyState() {
  return {
    version: 1,
    createdAt: nowIso(),
    settings: structuredClone(DEFAULT_SETTINGS),
    users: {},
    shops: {},
    listings: {},
    drafts: {},
    invoices: {},
    payments: {},
    deals: {},
    referrals: {},
    wants: {},
    notifications: [],
    maxOutbox: [],
    complaints: [],
    knowledge: defaultKnowledge(),
    moderation: [],
    audit: [],
    sessions: {},
    ownerQueue: [],
    aiCache: {},
    staff: { employees: {}, assistants: {}, tasks: {}, sessions: {} },
    chats: {},
    requests: {},
    appeals: [],
    communityMessages: [],
    referralClicks: [],
    quality: [],
    rate: {},
    expensesRub: 0,
    expenses: [],
    favorites: {},
    priceWatches: {},
    auctions: {},
    exchanges: {},
    marketingLeads: {},
    pendingMax: {},
    webhookSeen: {},
    shopFollows: {},
    integrations: {},
    syncLog: [],
    sync: {},
    retail: null,
    seq: { invoice: 1000, deal: 1000, listing: 1000, retailOrder: 1000 },
  };
}

export function runtimeFile(dataDir) {
  return path.join(dataDir, "market-state.json");
}

function s3Bucket() {
  return process.env.MARKET_S3_BUCKET || "";
}

function s3Key() {
  return process.env.MARKET_S3_KEY || "market-state.json";
}

let cachedIam = { token: "", expiresAt: 0 };

async function iamToken() {
  if (process.env.MARKET_IAM_TOKEN) return process.env.MARKET_IAM_TOKEN;
  if (cachedIam.token && Date.now() < cachedIam.expiresAt) return cachedIam.token;
  const response = await fetch("http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token", {
    headers: { "Metadata-Flavor": "Google" },
  });
  if (!response.ok) throw new Error("iam_token");
  const payload = await response.json();
  cachedIam = {
    token: payload.access_token,
    expiresAt: Date.now() + Math.max(30, Number(payload.expires_in || 60) - 60) * 1000,
  };
  return cachedIam.token;
}

// Multiple serverless instances can serve requests concurrently. A stale snapshot
// must never undo a confirmed subscription or consume the same transfer twice.
const snapshots = new WeakMap();

async function s3Request(method, key, body, conditions={}) {
  const token = await iamToken();
  const response = await fetch(`https://storage.yandexcloud.net/${s3Bucket()}/${key}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...conditions,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body,
  });
  return response;
}

function hydrateState(parsed) {
  return {
    ...emptyState(),
    ...parsed,
    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}), tariffs: { ...DEFAULT_SETTINGS.tariffs, ...parsed.settings?.tariffs } },
    knowledge: parsed.knowledge?.length ? parsed.knowledge : defaultKnowledge(),
    notifications: parsed.notifications || [],
    maxOutbox: parsed.maxOutbox || [],
    complaints: parsed.complaints || [],
    staff: {
      employees: parsed.staff?.employees || {},
      assistants: parsed.staff?.assistants || {},
      tasks: parsed.staff?.tasks || {},
      sessions: parsed.staff?.sessions || {},
    },
    chats: parsed.chats || {},
    requests: parsed.requests || {},
    inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
    appeals: parsed.appeals || [],
    communityMessages: parsed.communityMessages || [],
    referralClicks: parsed.referralClicks || [],
    quality: parsed.quality || [],
    rate: parsed.rate || {},
    expenses: parsed.expenses || [],
    favorites: parsed.favorites || {},
    priceWatches: parsed.priceWatches || {},
    auctions: parsed.auctions || {},
    exchanges: parsed.exchanges || {},
    marketingLeads: parsed.marketingLeads || {},
    pendingMax: parsed.pendingMax || {},
    webhookSeen: parsed.webhookSeen || {},
    shopFollows: parsed.shopFollows || {},
    integrations: parsed.integrations || {},
    syncLog: parsed.syncLog || [],
    sync: parsed.sync || {},
    retail: parsed.retail || null,
    seq: { invoice: 1000, deal: 1000, listing: 1000, retailOrder: 1000, ...(parsed.seq || {}) },
  };
}

export async function loadState(dataDir) {
  if (s3Bucket()) {
    const response = await s3Request("GET", s3Key());
    if (response.status === 404) {
      const state = emptyState();
      await saveState(dataDir, state);
      return state;
    }
    if (!response.ok) throw new Error(`s3_get_${response.status}`);
    const state = hydrateState(JSON.parse(await response.text()));
    const etag=response.headers.get("etag");
    if (!etag) throw new Error("Missing storage version");
    snapshots.set(state,{etag,raw:JSON.stringify(state,null,2)});
    return state;
  }
  await fs.mkdir(dataDir, { recursive: true });
  const file = runtimeFile(dataDir);
  try {
    const raw = await fs.readFile(file, "utf8");
    return hydrateState(JSON.parse(raw));
  } catch (error) {
    if (error && error.code === "ENOENT") {
      const state = emptyState();
      await saveState(dataDir, state);
      return state;
    }
    throw error;
  }
}

export async function saveState(dataDir, state) {
  const raw = JSON.stringify(state, null, 2);
  if (s3Bucket()) {
    const before = snapshots.get(state);
    if (before?.raw === raw) return;
    const response = await s3Request("PUT",s3Key(),raw,before ? {"If-Match":before.etag} : {"If-None-Match":"*"});
    if (response.status===409 || response.status===412) throw new Error("state_conflict");
    if (!response.ok) throw new Error(`s3_put_${response.status}`);
    snapshots.set(state,{etag:response.headers.get("etag"),raw});
    return;
  }
  await fs.mkdir(dataDir, { recursive: true });
  const file = runtimeFile(dataDir);
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, raw, "utf8");
  await fs.rename(tmp, file);
}

export async function backupRemoteState() {
  if (!s3Bucket()) return false;
  const current = await s3Request("GET", s3Key());
  if (current.status === 404) return false;
  if (!current.ok) throw new Error(`s3_get_${current.status}`);
  const stamp = new Date().toISOString().replaceAll(":", "").replaceAll(".", "");
  const copied = await s3Request("PUT", `backups/market-state-${stamp}.json`, await current.text());
  if (!copied.ok) throw new Error(`s3_backup_${copied.status}`);
  return true;
}

export function audit(state, actorId, action, detail = {}) {
  state.audit.unshift({
    at: nowIso(),
    actorId: actorId || "system",
    action,
    detail,
  });
  state.audit = state.audit.slice(0, 2000);
}
