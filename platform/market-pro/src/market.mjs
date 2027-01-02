import { asMotorDraft } from "./motors.mjs";
import { audit } from "./store.mjs";
import { makeCode, makeId, nowIso, sha256 } from "./ids.mjs";
import { parseCsv, parseListingLine, parseNaturalCommand } from "./parser.mjs";
import { normalizePhotos } from "./security.mjs";
import { publicSafeListing, hasPaidAccess, isPrivateSeller } from "./access.mjs";
import { DAY, OPEN_INVOICE, newDestination, destination, expireBills, plans, checkReview, billView } from "./subscriptions.mjs";
import { notify, notifyOwner } from "./notify.mjs";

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
  if (isSuperOwner(state, user)) return { ...state.settings.tariffs.BUSINESS, owner: true };
  if (["PRO","BUSINESS","PREMIUM"].includes(user.tariff)) {
    if (!user.tariffUntil || Date.parse(user.tariffUntil) > now) return state.settings.tariffs[user.tariff];
  }
  if (user.trialUntil && Date.parse(user.trialUntil) > now) return { ...state.settings.tariffs.PRO, trial: true };
  return state.settings.tariffs.FREE;
}

export function menuFor(state, user) {
  const tariff = tariffOf(state, user);
  const seller = Boolean(user);
  const pro = user && user.accountType !== "seller" && !isSuperOwner(state,user);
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
    { id: "owner", title: "Кабинет владельца", show: isSuperOwner(state, user) },
    { id: "moderation", title: "Модерация", show: isSuperOwner(state, user) },
    { id: "payments", title: "Платежи", show: isSuperOwner(state, user) },
  ];
  return items.filter((item) => item.show);
}

export function isSuperOwner(state, user) {
  if (!user?.maxUserId || ["banned","banned_temp","review_ban"].includes(user.status)) return false;
  return Number(state.settings.superOwnerMaxUserId) === Number(user.maxUserId);
}

export function applySuperOwner(state, user) {
  if (!user) return user;
  user.platformRole = isSuperOwner(state, user) ? "SUPER_OWNER" : "";
  return user;
}

export function bindSuperOwner(state, maxUserId) {
  const id = Number(maxUserId);
  if (!id) return fail("max_required", "Нужен подтверждённый MAX User ID.");
  const current = Number(state.settings.superOwnerMaxUserId || 0);
  if (current && current !== id) return fail("owner_locked", "SUPER_OWNER уже закреплён за другим подтверждённым MAX ID.");
  if (current === id) return {ok:true, maxUserId:id, reused:true};
  state.settings.superOwnerMaxUserId = id;
  state.settings.ownerMaxUserIds = [id];
  const user = Object.values(state.users).find((item) => Number(item.maxUserId) === id);
  if (user) applySuperOwner(state, user);
  audit(state, "owner", "bind_super_owner", { maxUserId: id });
  return { ok: true, maxUserId: id, userId: user?.id || null };
}

export function publicInvites(publicBaseUrl, botLink = "https://max.ru/id402810962699_bot") {
  const base = String(publicBaseUrl || "").replace(/\/$/, "");
  const bot = botLink || "https://max.ru/id402810962699_bot";
  const rows = [
    ["buyers", "Скупщики и перекупщики", "buyers"],
    ["sellers", "Продавцы", "sellers"],
    ["suppliers", "Поставщики", "suppliers"],
    ["customers", "Покупатели", "customers"],
    ["market", "Общая биржа", "market"],
    ["shop", "Новая техника", "shop"],
    ["prices", "Прайс новой техники", "prices"],
    ["pro", "PRO-клуб", "pro"],
  ];
  return rows.map(([id, title, payload]) => ({
    id,
    title,
    startapp: `${bot}?startapp=${payload}`,
    start: `${bot}?start=${payload}`,
    web: base ? (["shop","prices"].includes(id) ? `${base}/?startapp=${id}` : `${base}/#/join/${id}`) : "",
  }));
}

export function promoKit(publicBaseUrl, botLink = "https://max.ru/id402810962699_bot") {
  const base = String(publicBaseUrl || "").replace(/\/$/, "");
  const bot = botLink || "https://max.ru/id402810962699_bot";
  const invites = publicInvites(base, bot);
  const sellers = `${bot}?startapp=sellers`;
  const buyers = `${bot}?startapp=buyers`;
  const market = `${bot}?startapp=market`;
  const promo = base ? `${base}/promo` : "";
  return {
    ok: true,
    city: "Калуга",
    promo,
    rules: [
      "Сначала продавцы: объявление бесплатное, без лотов реклама пустая.",
      "Потом скупщики и перекупы: им нужна полка и живые заявки.",
      "Пишем только в свои каналы и тем, кто сам попросил ссылку.",
      "Рассылок, холодных приглашений и платной рекламы нет.",
    ],
    posts: [
      {
        id: "pin",
        title: "Закреп для канала",
        text: `Скупка24 · Калуга\n\nИщете новый телефон? Выберите модель и память в каталоге. В карточке указано, где находится товар. «У поставщика» означает, что в магазин его ещё нужно привезти. Перед заказом мы подтвердим цену и срок.\n\nНовая техника → ${bot}?startapp=shop\nПрайс → ${bot}?startapp=prices\nБиржа б/у → ${market}\nВыставить свою технику → ${sellers}\n\nПодпишитесь, чтобы видеть новые поступления и подборки по бюджету.`,
      },
      {
        id: "poll",
        title: "Опрос для следующей подборки",
        text: "На какой бюджет подобрать смартфон?\n\nДо 30 000 ₽\n30 000–50 000 ₽\n50 000–80 000 ₽\nОт 80 000 ₽\n\nПо итогам голосования сравним три модели. Отдельно укажем, что доступно у поставщика и что привезут под заказ.",
      },
      {
        id: "sellers",
        title: "Для продавцов",
        text: `Продайте телефон или технику бесплатно.\n\nНа Скупка24 MARKET PRO выкладываете карточку: город, состояние, фото и цена. Скупщики предлагают свою цену. Телефон скрыт, пока вы сами его не откроете. Площадка деньги за товар не берёт.\n\nОткрыть: ${sellers}`,
      },
      {
        id: "buyers",
        title: "Для скупщиков и перекупов",
        text: `Своя полка для скупки и перепродажи.\n\nСкупщик и перекуп видят заявки продавцов, держат витрину и пишут в чат по товару. Первые 7 дней PRO один раз, затем 500 ₽ за 30 дней. Автосписаний нет. Чек сам подписку не включает.\n\nОткрыть: ${buyers}`,
      },
      {
        id: "market",
        title: "Общий пост",
        text: `Скупка24 MARKET PRO — биржа техники и полки перекупов.\n\nПродавцу размещение бесплатно. Перекупу — своя витрина. Стороны договариваются сами.\n\nОткрыть приложение: ${market}\nКоротко о площадке: ${promo || market}`,
      },
      {
        id: "local",
        title: "Калуга, первый круг",
        text: `Калуга: можно бесплатно выложить телефон или технику и получить предложения от скупщиков.\n\nБез комиссии за товар. Контакт открываете сами.\n\n${sellers}`,
      },
    ],
    week: [
      { day: "День 1", action: "Обновить закреп с прямыми ссылками. Записать число подписчиков и просмотров." },
      { day: "День 2", action: "Сверить наличие и опубликовать короткую подборку из трёх новых моделей с датой цен." },
      { day: "День 3", action: "Провести опрос о бюджете следующей подборки." },
      { day: "День 4", action: "Поставить QR-код канала у стойки выдачи и проверить с двух телефонов." },
      { day: "День 5", action: "Сравнить три телефона по итогам опроса. Указать память, SIM, срок и итоговую стоимость." },
      { day: "День 6", action: "С согласия продавца показать свежий лот б/у без персональных данных и дать ссылку на биржу." },
      { day: "День 7", action: "Сверить прирост и просмотры в MAX с переходами из приложения и заявками. Повторить лучший формат." },
    ],
    invites,
  };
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
    if (existing) {
      existing.maxChatId = existing.maxChatId || Number(input.maxUserId);
      const sessionId = issueSession(state, existing, now);
      applySuperOwner(state, existing);
      audit(state, existing.id, "relogin", { max: true });
      return { ok: true, user: existing, shop: state.shops[existing.shopId], sessionId, reused: true };
    }
  }
  const user = {
    id: makeId("usr"),
    name,
    role,
    city: String(input.city || "").trim(),
    contacts: String(input.contacts || "").trim(),
    shopTitle: String(input.shopTitle || name).trim(),
    maxUserId: input.maxUserId ? Number(input.maxUserId) : null,
    maxChatId: input.maxChatId ? Number(input.maxChatId) : input.maxUserId ? Number(input.maxUserId) : null,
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
      user.trialUntil = state.settings.trialDays > 0 ? nowIso(now + state.settings.trialDays * DAY) : null;
      user.trialUsed = true;
    }
  }
  if (accountType === "seller") user.profileConfirmed = Boolean(user.city);
  state.users[user.id] = user;
  const shop = ensureShop(state, user);
  applySuperOwner(state, user);
  const sessionId = issueSession(state, user, now);
  audit(state, user.id, "register", { role, referral: user.referredBy });
  return { ok: true, user, shop, sessionId, trialUntil: user.trialUntil };
}

export function issueSession(state, user, now = Date.now()) {
  const sessionId = makeId("ses");
  state.sessions[sessionId] = {
    userId: user.id,
    createdAt: nowIso(now),
    expiresAt: nowIso(now + 7 * 86400000),
  };
  return sessionId;
}

export function loginMaxUser(state, maxUserId, now = Date.now()) {
  const existing = Object.values(state.users).find((user) => user.maxUserId === Number(maxUserId));
  if (!existing) return null;
  existing.maxUserId = Number(maxUserId);
  existing.maxChatId = existing.maxChatId || Number(maxUserId);
  const sessionId = issueSession(state, existing, now);
  applySuperOwner(state, existing);
  audit(state, existing.id, "relogin", { max: true });
  return { ok: true, user: existing, shop: state.shops[existing.shopId], sessionId, reused: true };
}

export function sessionUser(state, sessionId, now = Date.now()) {
  const session = state.sessions[sessionId];
  if (!session) return null;
  if (session.expiresAt && Date.parse(session.expiresAt) <= now) {
    delete state.sessions[sessionId];
    return null;
  }
  return applySuperOwner(state, state.users[session.userId] || null);
}

export function dropSession(state, sessionId) {
  if (sessionId) delete state.sessions[sessionId];
  return { ok: true };
}

export function noteVerifiedMax(state, { maxUserId, name, startParam } = {}) {
  const id = Number(maxUserId);
  if (!id) return null;
  state.maxLogins = [
    { maxUserId: id, name: name || "", startParam: startParam || "", at: nowIso() },
    ...(state.maxLogins || []).filter((item) => Number(item.maxUserId) !== id),
  ].slice(0, 20);
  return state.maxLogins[0];
}

export function bindVerifiedSuperOwner(state, maxUserId) {
  const id = Number(maxUserId);
  const known = (state.maxLogins || []).some((item) => Number(item.maxUserId) === id)
    || Object.values(state.users).some((user) => Number(user.maxUserId) === id);
  if (!known) return fail("max_unverified", "Этот MAX ID ещё не подтверждён входом в Mini App.");
  return bindSuperOwner(state, id);
}

export function rememberMaxTicket(state, payload, now = Date.now()) {
  state.pendingMax = state.pendingMax || {};
  const ticket = makeId("max");
  state.pendingMax[ticket] = { ...payload, expiresAt: now + 15 * 60000 };
  return ticket;
}

export function takeMaxTicket(state, ticket, now = Date.now()) {
  const row = (state.pendingMax || {})[ticket];
  if (!row || row.expiresAt <= now) return null;
  delete state.pendingMax[ticket];
  return row;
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
  const checkedPhotos = normalizePhotos(extras.photos);
  if (!checkedPhotos.ok) return checkedPhotos;
  extras = { ...extras, photos: checkedPhotos.photos };
  if (extras.motor != null) {
    const result = asMotorDraft(extras,text,extras.city || user.city);
    if(!result.ok) return result;
    const draft={...result.fields, ownerId:user.id, id:makeId("drf"), status:"draft", createdAt:nowIso()};
    state.drafts[draft.id]=draft;
    audit(state,user.id,"draft",{count:1,source:"auto"});
    return {ok:true,drafts:[draft],needsConfirm:true};
  }
  if (!String(text || "").trim() && extras.photos?.length) {
    const draft = {
      id: makeId("drf"),
      ownerId: user.id,
      raw: "",
      title: "",
      model: "",
      category: extras.category && extras.category !== "auto" ? extras.category : "electronics",
      price: extras.price || null,
      city: extras.city || user.city || "",
      condition: extras.condition || "",
      defects: extras.defects || "",
      kit: extras.kit || "",
      photos: extras.photos,
      source: "photo",
      status: "draft",
      missing: extras.price ? ["model"] : ["model", "price"],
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
  const items = extras.single
    ? [parseListingLine(text, { city: user.city })]
    : command.items || [parseListingLine(text, { city: user.city })];
  const drafts = items.map((item, index) => {
    const ownFields = !extras.single && items.length > 1 && index > 0;
    const draft = {
      id: makeId("drf"),
      ownerId: user.id,
      ...item,
      city: item.city || extras.city || user.city || "",
      condition: ownFields ? item.condition || "" : extras.condition || item.condition || "",
      defects: ownFields ? item.defects || "" : extras.defects || item.defects || "",
      kit: ownFields ? item.kit || "" : extras.kit || item.kit || "",
      price: ownFields ? item.price : extras.price || item.price,
      photos: ownFields ? [] : extras.photos || [],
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
  if(user.status!=="active")return fail("limited","Публикации ограничены.");
  const published = [];
  for (const id of draftIds) {
    const draft = state.drafts[id];
    if (!draft || draft.ownerId !== user.id || draft.status!=="draft") continue;
    if (draft.category==="auto" && (!draft.motor || !draft.photos?.length)) return fail("motor","Откройте раздел «Авто» и заполните карточку.");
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
      raw: draft.raw || "",
      model: draft.model,
      category: draft.category,
      ...(draft.motor ? {motor:draft.motor} : {}),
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
      wholesale: Boolean(draft.wholesale) || Number(draft.qty || 1) > 1,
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
    } else {
      notifyShopFollowers(state, listing);
    }
  }
  if(!published.length)return fail("draft","Обновите черновик. Возможно, он уже опубликован.");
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
      notifyShopFollowers(state, listing);
      moved.push(listing.id);
    }
    if (listing.status === "reserved" && listing.reservedUntil && Date.parse(listing.reservedUntil) <= now) {
      if(Object.values(state.deals).some(d=>d.listingId===listing.id && ["agreed","shipped","paid_direct","waiting_peer","dispute"].includes(d.status)))continue;
      listing.status = "exchange";
      listing.reservedBy = null;
      listing.reservedUntil = null;
      listing.acceptedOfferId=null;
      listing.priceAgreed=null;
      for(const d of Object.values(state.deals)) if(d.listingId===listing.id&&d.status==="reserved")d.status="expired";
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
  const q = String(query.q || "").trim().toLowerCase();
  const part = q.replace(/[^а-яa-z0-9]/gi,"");
  const tariff = tariffOf(state, viewer);
  return Object.values(state.listings)
    .filter((listing) => listing.status === "exchange" || listing.status === "reserved")
    .filter((listing) => (query.city ? listing.city === query.city : true))
    .filter((listing) => (query.category ? listing.category === query.category : true))
    .filter((listing) => (query.minPrice ? listing.price >= Number(query.minPrice) : true))
    .filter((listing) => (query.maxPrice ? listing.price <= Number(query.maxPrice) : true))
    .filter(l => !q || `${l.title} ${l.model} ${l.city} ${l.motor?.make || ""} ${l.motor?.year || ""}`.toLowerCase().includes(q) ||
      (part.length>=3 && l.motor?.article?.replace(/[^а-яa-z0-9]/gi,"").toLowerCase().includes(part)))
    .filter((listing) => (listing.wholesale && tariff.code === "FREE" && !tariff.trial ? listing.status === "exchange" : true))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function publicListing(state, listing, viewer = null) {
  return publicSafeListing(state, listing, viewer);
}

export function reserveListing(state, user, listingId, now = Date.now()) {
  if (!user || user.status!=="active") return fail("auth","Войдите для бронирования.");
  expirePriority(state, now);
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  if (listing.ownerId === user.id) return fail("own", "Нельзя бронировать свой товар.");
  if (!["exchange","priority","reserved"].includes(listing.status)||listing.inStock===false) return fail("closed","Товар недоступен.");
  const auction = state.auctions?.[listing.auctionId];
  if (auction?.status==="open" && Date.parse(auction.endsAt)>now) return fail("auction","Пока идут торги, предложите ставку.");
  if (listing.status==="reserved" && listing.reservedBy===user.id) {
    const deal=Object.values(state.deals).find(d=>d.listingId===listingId&&d.buyerId===user.id&&d.status==="reserved");
    if (deal) return {ok:true,listing,deal};
  }
  const listingOwner = state.users[listing.ownerId];
  const professionalListing = listingOwner && listingOwner.accountType !== "seller" && listingOwner.role !== "private" && listingOwner.role !== "customer";
  if (professionalListing) {
    if (user.accountType === "seller" || user.role === "private" || user.role === "customer") {
      return fail("pro_required", "Профессиональный заказ открывается на PRO.");
    }
    const tariff = tariffOf(state, user, now);
    if (tariff.code === "FREE" && !tariff.trial) return fail("pro_expired", "Подписка закончилась. Активные сделки сохранены, новая бронь доступна после продления.");
  }
  if (listing.status === "priority") return fail("priority", "Лот ещё на приоритетном рассмотрении Скупка24.");
  if (listing.status === "reserved" && listing.reservedBy !== user.id) return fail("taken", "Товар уже забронирован.");
  listing.status = "reserved";
  listing.reservedBy = user.id;
  listing.reservedUntil = addMs(null, 30 * 60000);
  listing.updatedAt = nowIso(now);
  const deal = openDeal(state, user, listing, now);
  notify(state, listing.ownerId, "deal", `Товар ${listing.title} забронирован. Сделка ${deal.number}.`, { listingId, dealId: deal.id });
  notify(state, user.id, "deal", `Вы забронировали ${listing.title}. Сделка ${deal.number}.`, { listingId, dealId: deal.id });
  notifyOwner(state, "deal", `Новая бронь ${deal.number}: ${listing.title}.`);
  audit(state, user.id, "reserve", { listingId, dealId: deal.id });
  return { ok: true, listing, deal };
}

export function openDeal(state, buyer, listing, now) {
  state.seq.deal += 1;
  const deal = {
    id: makeId("deal"),
    number: `D${state.seq.deal}`,
    listingId: listing.id,
    buyerId: buyer.id,
    sellerId: listing.ownerId,
    price: listing.priceAgreed || listing.price,
    status: "reserved",
    buyerDone: false,
    sellerDone: false,
    history: [{ at: nowIso(now), actorId: buyer.id, action: "reserved" }],
    createdAt: nowIso(now),
  };
  state.deals[deal.id] = deal;
  return deal;
}

export function advanceDeal(state, user, dealId, action, now = Date.now(), extra = {}) {
  const deal = state.deals[dealId];
  if (!deal || deal.status==="expired") return fail("not_found", "Сделка не найдена или бронь истекла.");
  if (!user) return fail("auth","Войдите в профиль.");
  if (user.id !== deal.buyerId && user.id !== deal.sellerId) return fail("forbidden", "Нет доступа к сделке.");
  const listing = state.listings[deal.listingId];
  if (action === "agree") {
    deal.status = "agreed";
    deal.transferCode = deal.transferCode || String(100000 + Math.floor(Math.random() * 900000));
  }
  if (action === "paid_direct") deal.status = "paid_direct";
  if (action === "shipped") deal.status = "shipped";
  if (action === "complete") {
    if (user.id === deal.buyerId) deal.buyerDone = true;
    if (user.id === deal.sellerId) deal.sellerDone = true;
    if (deal.buyerDone && deal.sellerDone) {
      deal.status = "completed";
      if (listing) {
        listing.status = "sold";
        listing.inStock = false;
      }
    } else {
      deal.status = "waiting_peer";
    }
  }
  if (action === "confirm_code") {
    if (!deal.transferCode || String(extra.code || "") !== String(deal.transferCode)) {
      return fail("code", "Код передачи не совпал.");
    }
    deal.buyerDone = true;
    deal.sellerDone = true;
    deal.status = "completed";
    if (listing) {
      listing.status = "sold";
      listing.inStock = false;
    }
  }
  if (action === "dispute") deal.status = "dispute";
  deal.history.push({ at: nowIso(now), actorId: user.id, action });
  const peerId = user.id === deal.buyerId ? deal.sellerId : deal.buyerId;
  const title = listing?.title || deal.number;
  notify(state, peerId, "deal", `Сделка ${deal.number}: ${title}. Статус: ${deal.status}.`, { dealId, listingId: deal.listingId });
  notifyOwner(state, deal.status === "dispute" ? "dispute" : "deal", `Сделка ${deal.number}: ${title}. Статус ${deal.status}.`);
  audit(state, user.id, "deal", { dealId, action, status: deal.status });
  return { ok: true, deal, note: "Расчёт на первом этапе проходит напрямую между сторонами. Площадка деньги не хранит." };
}

export function becomeProfessional(state, user, role, now = Date.now()) {
  if (!user || user.status !== "active") return fail("auth","Войдите в активный профиль.");
  if (!isPrivateSeller(user) || !ROLE_IDS.has(role) || ["private","customer"].includes(role)) return fail("role","Проверьте тип профиля.");
  if (!user.city) return fail("city","Сначала укажите город в профиле.");
  user.accountType = "pro";
  user.role = role;
  if (!user.trialUsed && state.settings.trialDays > 0 && user.tariff === "FREE") {
    user.trialUntil = nowIso(now + state.settings.trialDays * DAY);
    user.trialUsed = true;
  }
  user.profileConfirmed = true;
  audit(state,user.id,"business_profile",{role});
  return {ok:true};
}

export function createInvoice(state, user, tariffCode = "PRO", now = Date.now(), online=false) {
  if (!user || user.status !== "active") return fail("auth","Нужен активный профиль.");
  if (isPrivateSeller(user)) return fail("seller_free", "Для личных продаж подписка не нужна.");
  if (isSuperOwner(state,user)) return fail("owner","Владельцу оплачивать доступ не нужно.");
  expireBills(state, now);
  const plan = plans(state.settings,user,now).find(p=>p.code===tariffCode);
  if (!plan) return fail("tariff","Этот тариф недоступен.");
  const open = Object.values(state.invoices).find(i=>i.userId===user.id && OPEN_INVOICE.includes(i.status));
  if (open) {
    if (online || open.yapayId) return fail("open","Завершите текущий платёж в разделе «Подписка».");
    if (open.tariff !== tariffCode) return fail("open","У вас уже есть другой счёт. Проверьте его в профиле.");
    return {ok:true,invoice:open,bank:open.status==="pending" ? destination(state,open) : undefined,reused:true};
  }
  if (["PRO","BUSINESS","PREMIUM"].includes(user.tariff) && (!user.tariffUntil || Date.parse(user.tariffUntil)>now)) {
    if (!user.tariffUntil) return fail("unlimited","Доступ уже открыт без ограничения срока.");
    if (user.tariff!==tariffCode) return fail("active","До конца действующего тарифа можно продлить его без потери дней.");
  }
  const bank = online ? {method:"yapay"} : newDestination(state.settings);
  if (!bank) return fail("bank","Получатель не настроен. Обратитесь в поддержку.");
  const number = `MP-${++state.seq.invoice}`;
  const invoice = {
    id:makeId("inv"), number, userId:user.id, tariff:plan.code, days:plan.days, destination:bank,
    amountRub:plan.amountRub, discountRub:plan.discountRub, purpose:`MARKET PRO ${number}`,
    status:"pending", revision:0, createdAt:nowIso(now), expiresAt:nowIso(now+(online?1800000:3*DAY)),
    receiptHash:null, receiptNote:"",
  };
  state.invoices[invoice.id] = invoice;
  state.ownerQueue.unshift({type:"payment",invoiceId:invoice.id,createdAt:nowIso(now)});
  audit(state,user.id,"invoice",{invoiceId:invoice.id,amount:invoice.amountRub});
  if (online) return {ok:true,invoice};
  notify(state,user.id,"invoice",`Счёт ${number} за ${plan.code} на ${plan.amountRub} ₽. Реквизиты и статус доступны в профиле, в разделе «Подписка».`);
  notifyOwner(state,"invoice",`Создан счёт ${number} · ${plan.code} · ${plan.amountRub} ₽. Ожидается перевод.`);
  return {ok:true,invoice,bank};
}

export function attachReceipt(state, user, invoiceId, receiptText, now = Date.now()) {
  if (!user || user.status !== "active") return fail("auth","Войдите в активный профиль.");
  const invoice = state.invoices[invoiceId];
  if (!invoice || invoice.userId!==user.id) return fail("not_found","Счёт не найден.");
  if (invoice.yapayId) return fail("online","Сверка доступна только через Яндекс Пэй.");
  if (invoice.status === "paid") return fail("already_paid","Счёт уже оплачен.");
  if (invoice.status === "receipt_uploaded") return {ok:true,invoice,activated:false,reused:true};
  expireBills(state,now);
  if (!["pending","need_info"].includes(invoice.status)) return fail("closed","Счёт закрыт. Если уже перевели деньги, обратитесь в поддержку. Повторно платить не нужно.");
  const text = typeof receiptText==="string" ? receiptText.trim().replace(/\s+/g," ") : "";
  if (text.length<6 || text.length>90 || !/\d/.test(text) || !/^[\p{L}\d .:#№_/-]+$/u.test(text))
    return fail("reference","Укажите номер операции из квитанции, от 6 до 90 знаков. Не отправляйте реквизиты карты.");
  const normalized = text.normalize("NFKC").toLowerCase().replace(/[\s.:#_-]/g,"");
  if (normalized.length<6 || normalized===invoice.number.toLowerCase().replace("-",""))
    return fail("reference","Укажите номер банковской операции, а не номер счёта MARKET PRO.");
  const hash = sha256(normalized);
  if (Object.values(state.invoices).some(i=>i.id!==invoice.id && i.status!=="rejected" && (i.receiptHash===hash || i.receiptHash===sha256(text.toLowerCase()))))
    return fail("duplicate_receipt","Эта операция уже указана. Проверьте номер или обратитесь в поддержку.");
  invoice.receiptHash=hash;
  invoice.receiptNote=text;
  invoice.status="receipt_uploaded";
  invoice.receiptAt=nowIso(now);
  invoice.revision=(invoice.revision||0)+1;
  delete invoice.reviewNote;
  audit(state,user.id,"receipt",{invoiceId});
  notify(state,user.id,"receipt",`Проверяем перевод по счёту ${invoice.number}. Не переводите деньги повторно.`);
  notifyOwner(state,"receipt",`Проверьте поступление ${invoice.amountRub} ₽ по счёту ${invoice.number}. Откройте «Профиль» → «Платежи».`);
  return {ok:true,invoice,activated:false};
}

// Entry point for both the owner console and the verified MAX owner's inbox.
export function reviewTransfer(state, body, actor, now = Date.now()) {
  const invoice = state.invoices[body.invoiceId];
  const checked = checkReview(state,invoice,body);
  if (!checked.ok) return checked;
  const result = reviewInvoice(state,body.invoiceId,body.action,now,checked,actor);
  return result.ok ? {ok:true,invoice:billView(invoice)} : result;
}

export function reviewInvoice(state, invoiceId, action, now=Date.now(), checked={}, actor="owner") {
  const invoice=state.invoices[invoiceId];
  if (!invoice) return fail("not_found","Счёт не найден.");
  if (invoice.yapayId) return fail("online","Платёж проверяет Яндекс Пэй.");
  if (invoice.status==="paid") return fail("already_paid","Счёт уже подтверждён.");
  if (invoice.status!=="receipt_uploaded") return fail("status","Нет перевода на проверке.");
  const user=state.users[invoice.userId];
  if (!user || !["reject","clarify","confirm"].includes(action)) return fail("invalid","Проверьте данные.");
  if (action==="confirm" && (user.status!=="active" || isPrivateSeller(user)))
    return fail("inactive","Участник ограничен. Свяжитесь с ним для решения вопроса.");
  invoice.reviewedAt=nowIso(now);
  invoice.revision=(invoice.revision||0)+1;
  invoice.reviewedBy=actor;
  if (action!=="clarify") state.ownerQueue=state.ownerQueue.filter(row=>row.invoiceId!==invoiceId);
  audit(state,actor,"invoice_"+action,{invoiceId,userId:user.id,amount:invoice.amountRub});
  if (action!=="confirm") {
    invoice.status=action==="clarify"?"need_info":"rejected";
    invoice.reviewNote=checked.note || "";
    const status=action==="clarify"?"Уточните данные перевода":"Перевод не подтверждён";
    notify(state,user.id,"invoice",`${status} · ${invoice.number}. Откройте «Подписка» в профиле. Не платите повторно.`);
    return {ok:true,invoice};
  }
  return activatePaidPlan(state,invoice,user,now,checked);
}

// Provider verification stays on the server. No HTTP handler takes a paid flag.
export function settleYandexSubscription(state,invoice,user,now){
  if(!invoice?.yapayId||invoice.status!=="pending"||invoice.userId!==user.id||user.status!=="active"||
     isPrivateSeller(user)||isSuperOwner(state,user))return false;
  if(user.tariff!=="FREE" && (!user.tariffUntil || (Date.parse(user.tariffUntil)>now&&user.tariff!==invoice.tariff)))return false;
  invoice.reviewedAt=nowIso(now);
  invoice.reviewedBy="yapay";
  state.ownerQueue=state.ownerQueue.filter(row=>row.invoiceId!==invoice.id);
  return activatePaidPlan(state,invoice,user,now,{}).ok;
}

function activatePaidPlan(state,invoice,user,now,checked){
  const base=Math.max(now,Date.parse(user.tariffUntil)||0,Date.parse(user.trialUntil)||0);
  invoice.status="paid";
  invoice.paidAt=nowIso(now);
  invoice.bankHash=checked.bankHash;
  invoice.bankSuffix=checked.bankSuffix;
  user.tariff=invoice.tariff;
  user.tariffUntil=nowIso(base+(invoice.days || state.settings.proDays || 30)*DAY);
  invoice.accessUntil=user.tariffUntil;
  if (invoice.discountRub) user.bonusRub=Math.max(0,(user.bonusRub||0)-invoice.discountRub);
  grantReferralIfDue(state,user,now);
  const date=new Date(user.tariffUntil).toLocaleString("ru-RU",{timeZone:"Europe/Moscow",dateStyle:"short",timeStyle:"short"});
  notify(state,user.id,"invoice",`Поступление по счёту ${invoice.number} подтверждено. ${invoice.tariff} действует до ${date} мск.`);
  return {ok:true,invoice,user};
}

function grantReferralIfDue(state, user, now) {
  const rec = state.referrals[user.id];
  if (!rec || rec.rewardGranted || rec.status==="paid_waiting_refund") return;
  if (state.settings.refundDays > 0) {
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
    if (!user || (!["PRO","BUSINESS","PREMIUM"].includes(user.tariff))) continue;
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
  const days = Number(state.settings.referralDaysOne || 7) + (paidInvites % 5 === 0 ? Number(state.settings.referralDaysFive || 30) : 0);
  rec.days=days;
  // Existing lifetime access must never be replaced with a time-limited plan.
  const paid=["PRO","BUSINESS","PREMIUM"].includes(referrer.tariff);
  if (!paid || referrer.tariffUntil) {
    const base=Math.max(now,Date.parse(referrer.tariffUntil)||0,Date.parse(referrer.trialUntil)||0);
    if (!paid || Date.parse(referrer.tariffUntil)<=now) referrer.tariff="PRO";
    referrer.tariffUntil=nowIso(base+days*DAY);
  }
  notify(state,referrer.id,"referral",`Партнёр оплатил доступ. Бонус за приглашение — ${days} дн. и ${state.settings.referralBonusRub} ₽ для следующего счёта.`);
  audit(state, "system", "referral_reward", { referrerId: referrer.id, userId: rec.userId, bonusRub: state.settings.referralBonusRub, paidInvites });
}

export function invitePack(state, user, publicBaseUrl) {
  const bot = state.settings.botLink;
  const start = `${bot}?startapp=ref_${user.referralCode}`;
  const web = publicBaseUrl ? `${publicBaseUrl.replace(/\/$/, "")}/#/join?ref=${user.referralCode}` : "";
  const seller = user.accountType === "seller";
  const text = seller
    ? [
        "Продайте технику бесплатно на Скупка24 MARKET PRO.",
        "Выкладываете карточку, скупщики предлагают цену. Телефон скрыт, пока вы сами его не откроете.",
        `Открыть: ${start}`,
      ].join("\n")
    : [
        "Откройте свою полку на Скупка24 MARKET PRO.",
        "Заявки с биржи, чат с продавцом. 7 дней PRO один раз, затем 500 ₽ за 30 дней. Автосписаний нет.",
        `Подключиться: ${start}`,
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
  listing.inStock = false;
  listing.qty = 0;
  listing.updatedAt = nowIso();
  listing.soldAt = nowIso();
  return { ok: true, listing, note: "Товар снят с витрины. История продажи сохранена." };
}

export function restoreListing(state, user, listingId) {
  const listing = state.listings[listingId];
  if (!listing || listing.ownerId !== user.id) return fail("not_found", "Лот не найден.");
  listing.status = "exchange";
  listing.inStock = true;
  listing.qty = Math.max(1, listing.qty || 1);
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
  expireBills(state, now);
  const invoices = Object.values(state.invoices);
  const paid = invoices.filter((i) => i.status === "paid");
  const users = Object.values(state.users);
  const tariffNow = (user) => tariffOf(state, user, now);
  return {
    users: users.length,
    freeSellers: users.filter((u) => u.accountType === "seller").length,
    activePro: users.filter((u) => u.accountType !== "seller" && ["PRO","BUSINESS","PREMIUM"].includes(u.tariff) && (!u.tariffUntil || Date.parse(u.tariffUntil) > now)).length,
    trialPro: users.filter((u) => tariffNow(u).trial).length,
    expiredPro: users.filter((u) => u.tariffUntil && Date.parse(u.tariffUntil) <= now).length,
    listings: listings.length,
    offers: listings.reduce((sum, item) => sum + (item.offers || []).length, 0),
    confirmedDeals: Object.values(state.deals).filter((item) => item.status === "completed").length,
    newUsers: users.filter((item) => Date.parse(item.createdAt || 0) > now - 86400000).length,
    newShops: Object.values(state.shops).filter((item) => Date.parse(item.createdAt || 0) > now - 86400000).length,
    revenueToday: paid.filter((item) => Date.parse(item.paidAt || item.confirmedAt || 0) > now - 86400000).reduce((sum, item) => sum + item.amountRub, 0),
    revenueMonth: paid.filter((item) => Date.parse(item.paidAt || item.confirmedAt || 0) > now - 30 * 86400000).reduce((sum, item) => sum + item.amountRub, 0),
    netProfit: paid.reduce((sum, item) => sum + item.amountRub, 0) - (state.expensesRub || 0),
    conversion: users.length ? Math.round((new Set(paid.map(i=>i.userId)).size / users.length) * 100) : 0,
    exchange: listings.filter((l) => l.status === "exchange").length,
    priority: listings.filter((l) => l.status === "priority").map((l) => publicListing(state, l)),
    interesting: listings.filter((l) => l.status === "priority" && interestingForOwner(state, l)).map((l) => publicListing(state, l)),
    paymentsPending: invoices.filter((i) => i.status === "receipt_uploaded").map(billView),
    revenueSubscriptions: paid.reduce((sum, i) => sum + i.amountRub, 0),
    expensesRub: state.expensesRub || 0,
    expenses: (state.expenses || []).slice(0, 20),
    marketingLeads: Object.values(state.marketingLeads || {}).slice(0, 50),
    knowledge: state.knowledge || [],
    daily: null,
    referralDiscounts: paid.reduce((sum, i) => sum + (i.discountRub || 0), 0),
    renewals: paid.length - new Set(paid.map(i=>i.userId)).size,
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
    maxLogins: (state.maxLogins || []).slice(0, 20),
    autopilot: {
      enabled: true,
      ownerGets: ["interesting_buyout", "payments", "critical_errors", "disputes", "daily_report"],
    },
  };
}

export function updateSettings(state, patch) {
  if (["superOwnerMaxUserId","ownerMaxUserIds","subscriptionTransfer"].some(k=>Object.hasOwn(patch,k))) return fail("protected","Используйте отдельные настройки владельца.");
  const numberOk = (v, min=1, max=1000000) => Number.isSafeInteger(v) && v>=min && v<=max;
  if ((patch.proDays!=null && !numberOk(patch.proDays,1,3660)) ||
    (patch.trialDays!=null && !numberOk(patch.trialDays,0,366)) ||
    (patch.promo?.active && !numberOk(patch.promo.priceRub)) ||
    Object.entries(patch.tariffs||{}).some(([code,t])=>!["PRO","BUSINESS","PREMIUM"].includes(code) || t?.code!==code || !numberOk(t.priceRub)))
    return fail("settings","Проверьте цену и срок подписки. Укажите целые значения.");
  const next = { ...state.settings, ...patch };
  if (patch.tariffs) next.tariffs = { ...state.settings.tariffs, ...patch.tariffs };
  if (patch.promo) next.promo = { ...state.settings.promo, ...patch.promo };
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
  const owner = state.users[shop.ownerId];
  const following = Boolean(viewer && state.shopFollows?.[`${viewer.id}:${shop.id}`]);
  const completed = Object.values(state.deals || {}).filter((deal) => deal.sellerId === shop.ownerId && deal.status === "completed").length;
  const official = Boolean(shop.official || owner?.official);
  const paid = viewer && (viewer.id === shop.ownerId || hasPaidAccess(state,viewer));
  const reveal = Boolean(!viewer ? official : official || paid || own || viewer.accountType === "seller");
  return {
    ok: true,
    shop: {
      slug: reveal ? shop.slug : "",
      title: reveal ? shop.title : "Профессиональная витрина",
      official,
      description: shop.description || "",
      city: shop.city || "",
      delivery: shop.delivery || "",
      paymentTerms: shop.paymentTerms || "",
      warranty: shop.warranty || "",
      rating: shop.rating || 0,
      reviews: (shop.reviews || []).length,
      confirmedDeals: completed,
      contacts: own ? shop.contacts || "" : "",
      role: owner?.role || "",
      categories: owner?.categories || [],
      following,
      own: Boolean(own),
      stockWarning: "",
    },
    listings: listings.map((l) => publicSafeListing(state, l, viewer)),
  };
}

function notifyShopFollowers(state, listing) {
  if (!listing?.shopId) return;
  state.notifications = state.notifications || [];
  for (const follow of Object.values(state.shopFollows || {})) {
    if (follow.shopId === listing.shopId && follow.userId !== listing.ownerId) {
      notify(state, follow.userId, "shop_new", `На полке новый товар: ${listing.title}`, { listingId: listing.id, shopId: listing.shopId });
    }
  }
  state.notifications = state.notifications.slice(0, 1000);
}

export function listPublicShops(state, { city = "", category = "", viewer = null } = {}) {
  const cityQ = String(city || "").trim().toLowerCase();
  const catQ = String(category || "").trim().toLowerCase();
  const items = Object.values(state.shops)
    .map((shop) => {
      const owner = state.users[shop.ownerId];
      if (!owner || owner.accountType === "seller" || shop.public === false) return null;
      if (cityQ && !String(shop.city || "").toLowerCase().includes(cityQ) && !(owner.cities || []).some((item) => String(item).toLowerCase().includes(cityQ))) return null;
      if (catQ && !(owner.categories || []).includes(catQ)) return null;
      const listings = Object.values(state.listings).filter((l) => l.shopId === shop.id && ["exchange", "reserved"].includes(l.status));
      const official = Boolean(shop.official || owner.official);
      const paid = viewer && (viewer.id === shop.ownerId || hasPaidAccess(state,viewer));
      const reveal = Boolean(!viewer || official || paid || viewer?.accountType === "seller");
      return {
        slug: reveal ? shop.slug : "",
        title: reveal ? shop.title : "Профессиональная витрина",
        city: shop.city || owner.city || "",
        role: reveal ? owner.role : "",
        categories: owner.categories || [],
        listingCount: listings.length,
        official,
        preview: listings.slice(0, 3).map((l) => publicSafeListing(state, l, viewer)),
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.listingCount - a.listingCount || a.title.localeCompare(b.title, "ru"));
  return { ok: true, shops: items };
}
