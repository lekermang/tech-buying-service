import { audit } from "./store.mjs";
import { makeCode, makeId, nowIso, sha256 } from "./ids.mjs";
import { parseCsv, parseListingLine, parseNaturalCommand } from "./parser.mjs";

export const ROLES = [
  { id: "buyer_shop", title: "Скупщик" },
  { id: "reseller", title: "Перекупщик" },
  { id: "commission", title: "Комиссионный магазин" },
  { id: "retail", title: "Розничный магазин" },
  { id: "wholesale", title: "Оптовый поставщик" },
  { id: "service", title: "Сервисный центр" },
  { id: "private", title: "Частный продавец" },
  { id: "customer", title: "Покупатель" },
];

const ROLE_IDS = new Set(ROLES.map((r) => r.id));

function fail(code, message) {
  return { ok: false, code, message };
}

function addMs(isoOrNow, ms) {
  return new Date((isoOrNow ? Date.parse(isoOrNow) : Date.now()) + ms).toISOString();
}

export function tariffOf(state, user, now = Date.now()) {
  if (!user) return state.settings.tariffs.FREE;
  if (user.tariff === "PRO" || user.tariff === "BUSINESS") {
    if (!user.tariffUntil || Date.parse(user.tariffUntil) > now) return state.settings.tariffs[user.tariff];
  }
  if (user.trialUntil && Date.parse(user.trialUntil) > now) return { ...state.settings.tariffs.PRO, trial: true };
  return state.settings.tariffs.FREE;
}

export function menuFor(state, user) {
  const tariff = tariffOf(state, user);
  const seller = Boolean(user);
  const pro = user && user.accountType !== "seller";
  const proLive = tariff.code !== "FREE" || tariff.trial;
  const items = [
    { id: "add", title: "Подать заявку", show: Boolean(seller) },
    { id: "bulk", title: "Массовая загрузка", show: Boolean(pro), locked: !tariff.bulk, lockReason: "Массовая загрузка доступна на PRO и в пробном периоде." },
    { id: "buy", title: "Биржа", show: true },
    { id: "hot", title: "Горячие предложения", show: true },
    { id: "showcase", title: "Моя витрина", show: Boolean(user) },
    { id: "goods", title: "Мои товары", show: Boolean(seller) },
    { id: "deals", title: "Мои сделки", show: Boolean(user) },
    { id: "invite", title: "Пригласить", show: Boolean(user) },
    { id: "pro", title: "PRO", show: true, locked: Boolean(pro) && !proLive, lockReason: "PRO нужен для новых профессиональных действий. Витрина и сделки сохранены." },
    { id: "pay", title: "Оплата подписки", show: Boolean(pro) },
    { id: "want", title: "Ищу товар", show: true },
    { id: "chats", title: "Сообщения", show: true },
    { id: "eval", title: "ИИ-оценщик", show: Boolean(user), locked: Boolean(pro) && !tariff.ai && !tariff.trial, lockReason: "ИИ-оценка для профессионалов доступна на PRO и в пробном периоде." },
    { id: "analytics", title: "Аналитика", show: Boolean(pro) },
    { id: "support", title: "Поддержка", show: true },
    { id: "settings", title: "Профиль", show: Boolean(user) },
  ];
  return items.filter((item) => item.show);
}

function ensureShop(state, user) {
  if (user.shopId && state.shops[user.shopId]) return state.shops[user.shopId];
  const shop = {
    id: makeId("shop"),
    ownerId: user.id,
    slug: user.referralCode.toLowerCase(),
    title: user.shopTitle || user.name || "Витрина",
    description: "",
    city: user.city || "",
    contacts: user.contacts || "",
    delivery: user.delivery || "",
    paymentTerms: user.paymentTerms || "",
    warranty: user.warranty || "",
    public: true,
    wholesaleOnly: false,
    rating: 0,
    reviews: [],
    createdAt: nowIso(),
  };
  state.shops[shop.id] = shop;
  user.shopId = shop.id;
  return shop;
}

export function registerUser(state, input, now = Date.now()) {
  const accountType = input.accountType === "seller" || input.role === "private" || input.role === "customer" ? "seller" : "pro";
  const name = String(input.name || (accountType === "seller" ? "Продавец" : "")).trim();
  const role = String(input.role || (accountType === "seller" ? "private" : "")).trim();
  if (!name) return fail("name_required", "Укажите имя или название.");
  if (!ROLE_IDS.has(role)) return fail("role_required", "Выберите роль.");
  if (accountType === "seller" && !String(input.city || "").trim()) return fail("city_required", "Укажите город.");
  if (input.maxUserId) {
    const existing = Object.values(state.users).find((u) => u.maxUserId === Number(input.maxUserId));
    if (existing) return { ok: true, user: existing, shop: state.shops[existing.shopId], reused: true };
  }
  const user = {
    id: makeId("usr"),
    name,
    role,
    city: String(input.city || "").trim(),
    contacts: String(input.contacts || "").trim(),
    shopTitle: String(input.shopTitle || name).trim(),
    maxUserId: input.maxUserId ? Number(input.maxUserId) : null,
    maxChatId: input.maxChatId ? Number(input.maxChatId) : null,
    tariff: "FREE",
    tariffUntil: null,
    accountType,
    cities: Array.isArray(input.cities) ? input.cities.map((item) => String(item).trim()).filter(Boolean) : [],
    categories: Array.isArray(input.categories) ? input.categories.map((item) => String(item).trim()).filter(Boolean) : [],
    trialUsed: false,
    trialUntil: null,
    profileConfirmed: false,
    referralCode: makeCode("MP"),
    referredBy: null,
    bonusRub: 0,
    status: "active",
    warnings: 0,
    createdAt: nowIso(now),
    memory: {
      city: String(input.city || "").trim(),
      shopTitle: String(input.shopTitle || name).trim(),
      contacts: String(input.contacts || "").trim(),
    },
  };
  if (input.referralCode) {
    const referrer = Object.values(state.users).find((u) => u.referralCode === String(input.referralCode).toUpperCase());
    if (referrer && referrer.id !== user.id && referrer.maxUserId !== user.maxUserId) {
      user.referredBy = referrer.id;
      state.referrals[user.id] = {
        userId: user.id,
        referrerId: referrer.id,
        status: "registered",
        rewardGranted: false,
        createdAt: nowIso(now),
      };
    }
  }
  if (accountType === "pro" && user.city && (user.categories.length || input.confirmProfile !== false)) {
    user.profileConfirmed = Boolean(user.city);
    if (user.profileConfirmed && !user.trialUsed) {
      user.trialUntil = addMs(null, state.settings.trialDays * 86400000);
      user.trialUsed = true;
    }
  }
  if (accountType === "seller") user.profileConfirmed = Boolean(user.city);
  state.users[user.id] = user;
  const shop = ensureShop(state, user);
  const sessionId = makeId("ses");
  state.sessions[sessionId] = { userId: user.id, createdAt: nowIso(now) };
  audit(state, user.id, "register", { role, referral: user.referredBy });
  return { ok: true, user, shop, sessionId, trialUntil: user.trialUntil };
}

export function sessionUser(state, sessionId) {
  const session = state.sessions[sessionId];
  if (!session) return null;
  return state.users[session.userId] || null;
}

function listingLimitReached(state, user) {
  const tariff = tariffOf(state, user);
  const count = Object.values(state.listings).filter((l) => l.ownerId === user.id && l.status !== "sold" && l.status !== "hidden").length;
  return count >= tariff.listings;
}

function moderateText(state, text) {
  const lower = String(text || "").toLowerCase();
  const hit = (state.settings.forbiddenWords || []).find((word) => lower.includes(word));
  if (hit) return { ok: false, reason: `Запрещённая тема: ${hit}` };
  return { ok: true };
}

export function createDraftFromText(state, user, text, extras = {}) {
  if (!user) return fail("auth", "Нужна регистрация.");
  if (user.status === "banned" || user.status === "banned_temp") return fail("banned", "Аккаунт заблокирован.");
  if (!String(text || "").trim() && extras.photos?.length) {
    const draft = {
      id: makeId("drf"),
      ownerId: user.id,
      raw: "",
      title: "",
      model: "",
      category: extras.category || "electronics",
      price: extras.price || null,
      city: extras.city || user.city || "",
      condition: extras.condition || "",
      photos: extras.photos,
      source: "photo",
      status: "draft",
      missing: ["model", "price"],
      invented: false,
      createdAt: nowIso(),
    };
    state.drafts[draft.id] = draft;
    return { ok: true, drafts: [draft], needsConfirm: true, hint: "По фото характеристики не угадываются. Допишите модель, цену и состояние." };
  }
  const command = parseNaturalCommand(text, { city: user.city || user.memory?.city });
  if (command.intent === "reprice") return { ok: true, command, needsConfirm: true };
  if (command.intent === "want") {
    const want = {
      id: makeId("want"),
      userId: user.id,
      query: command.query,
      maxPrice: command.maxPrice,
      city: command.city || user.city,
      createdAt: nowIso(),
      status: "open",
    };
    state.wants[want.id] = want;
    const matches = searchListings(state, { q: command.query, maxPrice: command.maxPrice, city: want.city });
    audit(state, user.id, "want", { wantId: want.id, matches: matches.length });
    return { ok: true, want, matches };
  }
  const items = command.items || [parseListingLine(text, { city: user.city })];
  const drafts = items.map((item) => {
    const draft = {
      id: makeId("drf"),
      ownerId: user.id,
      ...item,
      city: item.city || extras.city || user.city || "",
      condition: extras.condition || item.condition || "",
      price: extras.price || item.price,
      photos: extras.photos || [],
      source: extras.source || "text",
      status: "draft",
      createdAt: nowIso(),
    };
    if (draft.price) draft.missing = (draft.missing || []).filter((field) => field !== "price");
    state.drafts[draft.id] = draft;
    return draft;
  });
  audit(state, user.id, "draft", { count: drafts.length, source: extras.source || "text" });
  return { ok: true, drafts, needsConfirm: true };
}

export function createDraftsFromTable(state, user, text, source = "csv", rowsOverride = null) {
  const tariff = tariffOf(state, user);
  if (!tariff.bulk) return fail("pro_required", "Массовая загрузка доступна на PRO и в пробном периоде.");
  const rows = rowsOverride || parseCsv(text);
  if (!rows.length) return fail("empty", "Не удалось прочитать позиции.");
  const drafts = rows.slice(0, 500).map((item) => {
    const draft = {
      id: makeId("drf"),
      ownerId: user.id,
      ...item,
      city: item.city || user.city || "",
      photos: [],
      source,
      status: "draft",
      createdAt: nowIso(),
    };
    state.drafts[draft.id] = draft;
    return draft;
  });
  audit(state, user.id, "bulk_draft", { count: drafts.length, source });
  return { ok: true, drafts, needsConfirm: true, queued: rows.length > 500 };
}

export function confirmDrafts(state, user, draftIds, { priorityBuyout = true } = {}, now = Date.now()) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const published = [];
  for (const id of draftIds) {
    const draft = state.drafts[id];
    if (!draft || draft.ownerId !== user.id) continue;
    if (draft.missing?.length) return fail("incomplete", `Не хватает данных: ${draft.missing.join(", ")}. Характеристики не додумываются.`);
    if (user.accountType === "seller" && !String(draft.condition || "").trim()) {
      return fail("condition", "Укажите состояние товара. Система его не додумывает.");
    }
    const check = moderateText(state, `${draft.title} ${draft.raw || ""}`);
    if (!check.ok) {
      state.moderation.unshift({ id: makeId("mod"), userId: user.id, reason: check.reason, status: "review", createdAt: nowIso(now) });
      return fail("moderation", check.reason);
    }
    if (listingLimitReached(state, user)) return fail("limit", "Достигнут лимит объявлений тарифа.");
    const duplicate = Object.values(state.listings).find(
      (l) => l.ownerId === user.id && l.title === draft.title && l.price === draft.price && l.status !== "sold",
    );
    if (duplicate) return fail("duplicate", "Такое объявление уже есть.");
    state.seq.listing += 1;
    const listing = {
      id: makeId("lst"),
      number: state.seq.listing,
      ownerId: user.id,
      shopId: user.shopId,
      title: draft.title,
      model: draft.model,
      category: draft.category,
      storageGb: draft.storageGb,
      battery: draft.battery,
      price: draft.price,
      city: draft.city || user.city,
      condition: draft.condition || "",
      defects: draft.defects || "",
      kit: draft.kit || "",
      photos: draft.photos || [],
      qty: draft.qty || 1,
      intent: draft.intent || "sell",
      urgent: Boolean(draft.urgent),
      inStock: draft.inStock !== false,
      region: draft.region || "",
      delivery: draft.delivery || user.delivery || "",
      pickup: draft.pickup !== false,
      offers: [],
      contactShare: [],
      status: priorityBuyout ? "priority" : "exchange",
      reservedBy: null,
      reservedUntil: null,
      priorityUntil: priorityBuyout ? addMs(null, state.settings.buyoutSeconds * 1000) : null,
      wholesale: tariffOf(state, user).code !== "FREE",
      createdAt: nowIso(now),
      updatedAt: nowIso(now),
      views: 0,
    };
    state.listings[listing.id] = listing;
    draft.status = "published";
    published.push(listing);
    if (priorityBuyout) {
      state.ownerQueue.unshift({
        type: "buyout",
        listingId: listing.id,
        createdAt: nowIso(now),
        until: listing.priorityUntil,
      });
    }
  }
  expirePriority(state, now);
  audit(state, user.id, "publish", { count: published.length, priorityBuyout });
  return { ok: true, listings: published };
}

export function expirePriority(state, now = Date.now()) {
  const moved = [];
  for (const listing of Object.values(state.listings)) {
    if (listing.status === "priority" && listing.priorityUntil && Date.parse(listing.priorityUntil) <= now) {
      listing.status = "exchange";
      listing.priorityUntil = null;
      listing.updatedAt = nowIso(now);
      moved.push(listing.id);
    }
    if (listing.status === "reserved" && listing.reservedUntil && Date.parse(listing.reservedUntil) <= now) {
      listing.status = "exchange";
      listing.reservedBy = null;
      listing.reservedUntil = null;
    }
  }
  state.ownerQueue = state.ownerQueue.filter((item) => item.type !== "buyout" || (state.listings[item.listingId] && state.listings[item.listingId].status === "priority"));
  return moved;
}

export function ownerBuyoutAction(state, listingId, action, payload = {}, now = Date.now()) {
  expirePriority(state, now);
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  if (action === "skip" || action === "publish") {
    listing.status = "exchange";
    listing.priorityUntil = null;
    listing.updatedAt = nowIso(now);
    audit(state, "owner", "buyout_skip", { listingId });
    return { ok: true, listing };
  }
  if (listing.status !== "priority" && listing.status !== "exchange") return fail("bad_status", "Лот уже недоступен для выкупа.");
  if (action === "buy" || action === "reserve") {
    if (state.settings.autoBuyEnabled) return fail("auto_buy_blocked", "Автопокупка выключена: нужна отдельная санкция владельца.");
    listing.status = action === "buy" ? "owner_buying" : "reserved";
    listing.reservedBy = "owner";
    listing.reservedUntil = addMs(null, 30 * 60000);
    listing.updatedAt = nowIso(now);
    audit(state, "owner", `buyout_${action}`, { listingId });
    return { ok: true, listing };
  }
  if (action === "offer") {
    const price = Number(payload.price);
    if (!price) return fail("price", "Укажите цену предложения.");
    listing.ownerOffer = price;
    listing.updatedAt = nowIso(now);
    audit(state, "owner", "buyout_offer", { listingId, price });
    return { ok: true, listing };
  }
  if (action === "contact") {
    audit(state, "owner", "buyout_contact", { listingId });
    return { ok: true, listing, contact: state.users[listing.ownerId] };
  }
  return fail("unknown_action", "Неизвестное действие.");
}

export function interestingForOwner(state, listing) {
  const settings = state.settings;
  if (!listing || listing.price > settings.buyoutBudgetRub) return false;
  const estimatedRetail = Math.round(listing.price * 1.18);
  return estimatedRetail - listing.price >= settings.minMarginRub;
}

export function searchListings(state, query = {}, viewer = null) {
  expirePriority(state);
  const q = String(query.q || "").toLowerCase();
  const tariff = tariffOf(state, viewer);
  return Object.values(state.listings)
    .filter((listing) => listing.status === "exchange" || listing.status === "reserved")
    .filter((listing) => (query.city ? listing.city === query.city : true))
    .filter((listing) => (query.category ? listing.category === query.category : true))
    .filter((listing) => (query.maxPrice ? listing.price <= Number(query.maxPrice) : true))
    .filter((listing) => (q ? `${listing.title} ${listing.model} ${listing.city}`.toLowerCase().includes(q) : true))
    .filter((listing) => (listing.wholesale && tariff.code === "FREE" && !tariff.trial ? listing.status === "exchange" : true))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function publicListing(state, listing) {
  const owner = state.users[listing.ownerId];
  const shop = state.shops[listing.shopId];
  return {
    ...listing,
    sellerName: shop?.title || owner?.name || "Продавец",
    sellerRating: shop?.rating || 0,
    photos: listing.photos || [],
  };
}

export function reserveListing(state, user, listingId, now = Date.now()) {
  expirePriority(state, now);
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  if (listing.ownerId === user.id) return fail("own", "Нельзя бронировать свой товар.");
  if (listing.status === "priority") return fail("priority", "Лот ещё на приоритетном рассмотрении Скупка24.");
  if (listing.status === "reserved" && listing.reservedBy !== user.id) return fail("taken", "Товар уже забронирован.");
  listing.status = "reserved";
  listing.reservedBy = user.id;
  listing.reservedUntil = addMs(null, 30 * 60000);
  listing.updatedAt = nowIso(now);
  const deal = openDeal(state, user, listing, now);
  audit(state, user.id, "reserve", { listingId, dealId: deal.id });
  return { ok: true, listing, deal };
}

function openDeal(state, buyer, listing, now) {
  state.seq.deal += 1;
  const deal = {
    id: makeId("deal"),
    number: `D${state.seq.deal}`,
    listingId: listing.id,
    buyerId: buyer.id,
    sellerId: listing.ownerId,
    price: listing.price,
    status: "reserved",
    buyerDone: false,
    sellerDone: false,
    history: [{ at: nowIso(now), actorId: buyer.id, action: "reserved" }],
    createdAt: nowIso(now),
  };
  state.deals[deal.id] = deal;
  return deal;
}

export function advanceDeal(state, user, dealId, action, now = Date.now()) {
  const deal = state.deals[dealId];
  if (!deal) return fail("not_found", "Сделка не найдена.");
  if (user.id !== deal.buyerId && user.id !== deal.sellerId) return fail("forbidden", "Нет доступа к сделке.");
  const listing = state.listings[deal.listingId];
  if (action === "agree") deal.status = "agreed";
  if (action === "paid_direct") deal.status = "paid_direct";
  if (action === "shipped") deal.status = "shipped";
  if (action === "complete") {
    if (user.id === deal.buyerId) deal.buyerDone = true;
    if (user.id === deal.sellerId) deal.sellerDone = true;
    if (deal.buyerDone && deal.sellerDone) {
      deal.status = "completed";
      if (listing) listing.status = "sold";
    } else {
      deal.status = "waiting_peer";
    }
  }
  if (action === "dispute") deal.status = "dispute";
  deal.history.push({ at: nowIso(now), actorId: user.id, action });
  audit(state, user.id, "deal", { dealId, action, status: deal.status });
  return { ok: true, deal, note: "Расчёт на первом этапе проходит напрямую между сторонами. Площадка деньги не хранит." };
}

export function createInvoice(state, user, tariffCode = "PRO", now = Date.now()) {
  const tariff = state.settings.tariffs[tariffCode];
  if (!tariff || !tariff.priceRub) return fail("tariff", "Этот тариф нельзя оплатить.");
  if (user.accountType === "seller") return fail("seller_free", "Обычному продавцу подписка не нужна.");
  const open = Object.values(state.invoices).find((item) => item.userId === user.id && ["pending", "receipt_uploaded", "need_info"].includes(item.status));
  if (open) return { ok: true, invoice: open, bank: state.settings.bank, reused: true, warning: "Открытый счёт уже есть. Повторно платить не нужно." };
  const discountRub = Math.min(user.bonusRub || 0, state.settings.maxReferralDiscountRub || 500, Math.max(0, tariff.priceRub - 1));
  state.seq.invoice += 1;
  const invoice = {
    id: makeId("inv"),
    number: `MP-${state.seq.invoice}`,
    userId: user.id,
    tariff: tariff.code,
    amountRub: tariff.priceRub - discountRub,
    discountRub,
    purpose: `MARKET PRO ${tariff.code} ${`MP-${state.seq.invoice}`}`,
    status: "pending",
    createdAt: nowIso(now),
    expiresAt: addMs(null, 3 * 86400000),
    receiptHash: null,
    receiptNote: "",
  };
  state.invoices[invoice.id] = invoice;
  state.ownerQueue.unshift({ type: "payment", invoiceId: invoice.id, createdAt: nowIso(now) });
  audit(state, user.id, "invoice", { invoiceId: invoice.id, amount: invoice.amountRub });
  return {
    ok: true,
    invoice,
    bank: state.settings.bank,
    warning: "Подписка активируется только после подтверждения поступления владельцем. Картинка чека сама по себе оплату не подтверждает.",
  };
}

export function attachReceipt(state, user, invoiceId, receiptText, now = Date.now()) {
  const invoice = state.invoices[invoiceId];
  if (!invoice || invoice.userId !== user.id) return fail("not_found", "Счёт не найден.");
  if (invoice.status === "paid") return fail("already_paid", "Счёт уже подтверждён. Повторный чек тариф не продлевает.");
  if (invoice.status === "receipt_uploaded") return { ok: true, invoice, activated: false, reused: true };
  if (Date.parse(invoice.expiresAt) < now) return fail("expired", "Срок счёта истёк.");
  const hash = sha256(String(receiptText || "").trim().toLowerCase());
  const dup = Object.values(state.invoices).find((item) => item.receiptHash === hash && item.id !== invoice.id);
  if (dup) return fail("duplicate_receipt", "Этот чек уже загружался.");
  invoice.receiptHash = hash;
  invoice.receiptNote = String(receiptText || "").slice(0, 2000);
  invoice.status = "receipt_uploaded";
  invoice.receiptAt = nowIso(now);
  audit(state, user.id, "receipt", { invoiceId });
  return { ok: true, invoice, activated: false };
}

export function reviewInvoice(state, invoiceId, action, now = Date.now()) {
  const invoice = state.invoices[invoiceId];
  if (!invoice) return fail("not_found", "Счёт не найден.");
  if (action === "reject") {
    invoice.status = "rejected";
    audit(state, "owner", "invoice_reject", { invoiceId });
    return { ok: true, invoice };
  }
  if (action === "clarify") {
    invoice.status = "need_info";
    return { ok: true, invoice };
  }
  if (action !== "confirm") return fail("unknown_action", "Неизвестное действие.");
  if (invoice.status === "paid") return fail("already_paid", "Счёт уже подтверждён. Повторное подтверждение тариф не продлевает.");
  invoice.status = "paid";
  invoice.paidAt = nowIso(now);
  const user = state.users[invoice.userId];
  user.tariff = invoice.tariff;
  const base = user.tariffUntil && Date.parse(user.tariffUntil) > now ? user.tariffUntil : nowIso(now);
  user.tariffUntil = addMs(base, (state.settings.proDays || 30) * 86400000);
  if (invoice.discountRub) user.bonusRub = Math.max(0, (user.bonusRub || 0) - invoice.discountRub);
  grantReferralIfDue(state, user, now);
  state.ownerQueue = state.ownerQueue.filter((item) => item.invoiceId !== invoice.id);
  audit(state, "owner", "invoice_confirm", { invoiceId, userId: user.id });
  return { ok: true, invoice, user };
}

export function bulkConfirmInvoices(state, invoiceIds, now = Date.now()) {
  const results = [];
  for (const id of invoiceIds) results.push(reviewInvoice(state, id, "confirm", now));
  return { ok: true, results };
}

function grantReferralIfDue(state, user, now) {
  const rec = state.referrals[user.id];
  if (!rec || rec.rewardGranted) return;
  if (Date.parse(user.createdAt) + state.settings.refundDays * 86400000 > now && state.settings.refundDays > 0) {
    rec.status = "paid_waiting_refund";
    rec.paidAt = nowIso(now);
    return;
  }
  finalizeReferral(state, rec, now);
}

export function settleReferrals(state, now = Date.now()) {
  for (const rec of Object.values(state.referrals)) {
    if (rec.rewardGranted) continue;
    if (rec.status !== "paid_waiting_refund" && rec.status !== "registered") continue;
    const user = state.users[rec.userId];
    if (!user || (user.tariff !== "PRO" && user.tariff !== "BUSINESS")) continue;
    const paidAt = rec.paidAt ? Date.parse(rec.paidAt) : 0;
    if (!paidAt) continue;
    if (paidAt + state.settings.refundDays * 86400000 > now) continue;
    finalizeReferral(state, rec, now);
  }
}

function finalizeReferral(state, rec, now) {
  const referrer = state.users[rec.referrerId];
  if (!referrer) return;
  referrer.bonusRub += state.settings.referralBonusRub;
  rec.rewardGranted = true;
  rec.status = "rewarded";
  rec.rewardedAt = nowIso(now);
  const paidInvites = Object.values(state.referrals).filter((item) => item.referrerId === referrer.id && item.rewardGranted).length;
  audit(state, "system", "referral_reward", { referrerId: referrer.id, userId: rec.userId, bonusRub: state.settings.referralBonusRub });
}

export function invitePack(state, user, publicBaseUrl) {
  const bot = state.settings.botLink;
  const start = `${bot}?start=ref_${user.referralCode}`;
  const web = publicBaseUrl ? `${publicBaseUrl.replace(/\/$/, "")}/#/join?ref=${user.referralCode}` : "";
  const text = [
    "Приглашаем вашу компанию присоединиться к СКУПКА24 MARKET PRO — единой торговой площадке для скупщиков, перекупщиков, комиссионных магазинов и поставщиков техники по всей России.",
    "",
    "Стоимость профессионального доступа — 500 рублей в месяц.",
    `Подключиться: ${start}`,
    "",
    "СКУПКА24 MARKET PRO",
    "Больше поставщиков. Больше покупателей. Больше возможностей.",
  ].join("\n");
  return { start, web, text, code: user.referralCode };
}

export function applyReprice(state, user, brand, deltaRub) {
  const changed = [];
  for (const listing of Object.values(state.listings)) {
    if (listing.ownerId !== user.id || listing.status === "sold") continue;
    if (brand && !`${listing.title} ${listing.model}`.toLowerCase().includes(brand.toLowerCase())) continue;
    listing.price = Math.max(1, listing.price + Number(deltaRub));
    listing.updatedAt = nowIso();
    changed.push(listing);
  }
  audit(state, user.id, "reprice", { brand, deltaRub, count: changed.length });
  return { ok: true, listings: changed };
}

export function markSold(state, user, listingId) {
  const listing = state.listings[listingId];
  if (!listing || listing.ownerId !== user.id) return fail("not_found", "Лот не найден.");
  listing.status = "sold";
  listing.updatedAt = nowIso();
  return { ok: true, listing };
}

export function hideStale(state, now = Date.now()) {
  const days = state.settings.listingStaleDays;
  let hidden = 0;
  for (const listing of Object.values(state.listings)) {
    if (!["exchange", "priority"].includes(listing.status)) continue;
    if (Date.parse(listing.updatedAt) + days * 86400000 < now) {
      listing.status = "hidden";
      hidden += 1;
    }
  }
  return hidden;
}

export function ownerDashboard(state, now = Date.now()) {
  expirePriority(state, now);
  settleReferrals(state, now);
  hideStale(state, now);
  const listings = Object.values(state.listings);
  const invoices = Object.values(state.invoices);
  const paid = invoices.filter((i) => i.status === "paid");
  const users = Object.values(state.users);
  const tariffNow = (user) => tariffOf(state, user, now);
  return {
    users: users.length,
    freeSellers: users.filter((u) => u.accountType === "seller").length,
    activePro: users.filter((u) => u.accountType !== "seller" && (u.tariff === "PRO" || u.tariff === "BUSINESS") && (!u.tariffUntil || Date.parse(u.tariffUntil) > now)).length,
    trialPro: users.filter((u) => tariffNow(u).trial).length,
    expiredPro: users.filter((u) => u.tariffUntil && Date.parse(u.tariffUntil) <= now).length,
    listings: listings.length,
    exchange: listings.filter((l) => l.status === "exchange").length,
    priority: listings.filter((l) => l.status === "priority").map((l) => publicListing(state, l)),
    interesting: listings.filter((l) => l.status === "priority" && interestingForOwner(state, l)).map((l) => publicListing(state, l)),
    paymentsPending: invoices.filter((i) => i.status === "receipt_uploaded" || i.status === "pending"),
    revenueSubscriptions: paid.reduce((sum, i) => sum + i.amountRub, 0),
    expensesRub: state.expensesRub || 0,
    referralDiscounts: paid.reduce((sum, i) => sum + (i.discountRub || 0), 0),
    renewals: paid.filter((i) => Object.values(state.invoices).some((other) => other.userId === i.userId && other.status === "paid" && other.id !== i.id)).length,
    deals: Object.keys(state.deals).length,
    disputes: Object.values(state.deals).filter((d) => d.status === "dispute"),
    referrals: Object.values(state.referrals),
    referralClicks: (state.referralClicks || []).length,
    moderation: state.moderation.slice(0, 50),
    complaints: (state.complaints || []).slice(0, 50),
    appeals: (state.appeals || []).slice(0, 50),
    quality: (state.quality || []).slice(0, 50),
    banned: users.filter((u) => u.status === "banned" || u.status === "banned_temp"),
    suspicious: users.filter((u) => u.warnings > 0 || u.status === "limited"),
    audit: (state.audit || []).slice(0, 40),
    team: {
      employees: Object.values(state.staff?.employees || {}),
      assistants: Object.values(state.staff?.assistants || {}),
      tasks: Object.values(state.staff?.tasks || {}),
    },
    settings: state.settings,
    autopilot: {
      enabled: true,
      ownerGets: ["interesting_buyout", "payments", "critical_errors", "disputes", "daily_report"],
    },
  };
}

export function updateSettings(state, patch) {
  const next = { ...state.settings, ...patch };
  if (patch.tariffs) next.tariffs = { ...state.settings.tariffs, ...patch.tariffs };
  if (patch.bank) next.bank = { ...state.settings.bank, ...patch.bank };
  if (patch.autoBuyEnabled) next.autoBuyEnabled = false;
  state.settings = next;
  audit(state, "owner", "settings", patch);
  return { ok: true, settings: state.settings };
}

export function moderateUser(state, userId, action, reason) {
  const user = state.users[userId];
  if (!user) return fail("not_found", "Пользователь не найден.");
  if (action === "warn") user.warnings += 1;
  if (action === "mute") user.status = "muted";
  if (action === "limit") user.status = "limited";
  if (action === "ban_temp") user.status = "banned_temp";
  if (action === "ban") user.status = "review_ban";
  if (action === "confirm_ban") user.status = "banned";
  if (action === "unban") user.status = "active";
  state.moderation.unshift({ id: makeId("mod"), userId, action, reason, status: action === "ban" ? "review" : "applied", createdAt: nowIso() });
  audit(state, "owner", "moderate", { userId, action, reason });
  return { ok: true, user };
}

export function shopPublic(state, slug, viewer = null) {
  const shop = Object.values(state.shops).find((item) => item.slug === slug);
  if (!shop) return fail("not_found", "Витрина не найдена.");
  const listings = Object.values(state.listings).filter((l) => l.shopId === shop.id && ["exchange", "reserved"].includes(l.status));
  const own = viewer && viewer.id === shop.ownerId;
  return {
    ok: true,
    shop: { ...shop, contacts: own ? shop.contacts : "" },
    listings: listings.map((l) => publicListing(state, l)),
    viewer: viewer ? viewer.id : null,
  };
}
