import { blockedMessage } from "./motors.mjs";
import { audit } from "./store.mjs";
import { makeId, nowIso } from "./ids.mjs";
import { openDeal, isSuperOwner, publicListing, searchListings, tariffOf } from "./market.mjs";
import { canSeeProfessionalTools, guardProfessionalAction } from "./access.mjs";
import { COMMUNITIES, notify } from "./ops.mjs";

function fail(code, message) {
  return { ok: false, code, message };
}

export const CATEGORIES = [
  { id: "apple", title: "iPhone" },
  { id: "android", title: "Android" },
  { id: "pc", title: "Компьютеры" },
  { id: "consoles", title: "Игровые приставки" },
  { id: "electronics", title: "Техника" },
  { id: "jewelry", title: "Украшения" },
  { id: "auto", title: "Авто и запчасти" },
  { id: "other", title: "Другие законные товары" },
];

export function isProfessional(user) {
  return Boolean(user && user.accountType !== "seller" && user.role !== "private" && user.role !== "customer");
}

export function hasProAccess(state, user, now = Date.now()) {
  if(isSuperOwner(state,user))return true;
  if (!isProfessional(user)) return false;
  const tariff = tariffOf(state, user, now);
  return tariff.code === "PRO" || tariff.code === "BUSINESS" || tariff.code === "PREMIUM" || Boolean(tariff.trial);
}

export function profileConfirmed(user) {
  if (!user) return false;
  if (!isProfessional(user)) return Boolean(user.city);
  return Boolean(user.name && user.city && (user.shopTitle || user.name) && (user.categories || []).length);
}

function rateHit(state, userId, kind, limit, windowMs, now = Date.now()) {
  state.rate = state.rate || {};
  const key = `${userId}:${kind}`;
  const row = state.rate[key] || { count: 0, from: now };
  if (now - row.from > windowMs) {
    row.count = 0;
    row.from = now;
  }
  row.count += 1;
  state.rate[key] = row;
  return row.count > limit;
}

export function guardPublish(state, user, draft, now = Date.now()) {
  if (!user) return fail("auth", "Нужна регистрация.");
  if (user.status === "banned" || user.status === "banned_temp") return fail("banned", "Аккаунт заблокирован.");
  if (user.status === "muted") return fail("muted", "Публикации временно ограничены.");
  if (rateHit(state, user.id, "publish", 12, 3600000, now)) {
    recordQuality(state, "spam_publish", { userId: user.id });
    return fail("spam", "Слишком много публикаций за час. Подождите и проверьте объявления.");
  }
  if (!draft.price) return fail("price", "Укажите желаемую цену.");
  if (!String(draft.condition || "").trim()) return fail("condition", "Укажите состояние товара. Система его не додумывает.");
  const similar = Object.values(state.listings).find(
    (item) => item.ownerId !== user.id && item.title === draft.title && item.price === draft.price && item.city === (draft.city || user.city) && item.status !== "sold",
  );
  if (similar) {
    recordQuality(state, "possible_duplicate", { userId: user.id, listingId: similar.id });
    return fail("duplicate_market", "Похожее объявление уже есть на бирже. Измените описание или цену.");
  }
  return { ok: true };
}

export function recordQuality(state, code, detail = {}) {
  state.quality = state.quality || [];
  state.quality.unshift({ id: makeId("qc"), code, detail, createdAt: nowIso() });
  state.quality = state.quality.slice(0, 300);
}

export function visibleListing(state, listing, viewer = null) {
  const pub = publicListing(state, listing, viewer);
  const owner = viewer && viewer.id === listing.ownerId;
  const shared = viewer && (listing.contactShare || []).includes(viewer.id);
  const seller = state.users[listing.ownerId];
  const professionalTools = Boolean(owner || (viewer && canSeeProfessionalTools(state, viewer, listing)));
  return {
    ...pub,
    offers: owner ? listing.offers || [] : (listing.offers || []).filter((offer) => viewer && offer.userId === viewer.id),
    phone: owner || shared ? seller?.contacts || "" : "",
    phoneHidden: !(owner || shared),
    contactsHidden: !(owner || shared),
    professionalLocked: !professionalTools,
    own: Boolean(owner),
    urgent: Boolean(listing.urgent),
    inStock: listing.inStock !== false,
    intent: listing.intent || "sell",
    delivery: listing.delivery || "",
    pickup: listing.pickup !== false,
    region: listing.region || "",
  };
}

export function shareListingPack(state, user, listingId, publicBaseUrl) {
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Объявление не найдено.");
  const web = publicBaseUrl ? `${publicBaseUrl.replace(/\/$/, "")}/#/lot/${listing.id}` : "";
  const startapp = `${state.settings.botLink}?startapp=lot_${listing.number}`;
  return {
    ok: true,
    start: startapp,
    startapp,
    web,
    text: `${listing.title} за ${listing.price} ₽. Карточка MARKET PRO: ${startapp}`,
  };
}

export function trackReferralClick(state, code) {
  const referrer = Object.values(state.users).find((user) => user.referralCode === String(code || "").toUpperCase());
  if (!referrer) return fail("not_found", "Ссылка не найдена.");
  state.referralClicks = state.referralClicks || [];
  state.referralClicks.unshift({ code: referrer.referralCode, referrerId: referrer.id, createdAt: nowIso() });
  state.referralClicks = state.referralClicks.slice(0, 5000);
  return { ok: true };
}

export function referralStats(state, user) {
  const clicks = (state.referralClicks || []).filter((item) => item.referrerId === user.id).length;
  const recs = Object.values(state.referrals).filter((item) => item.referrerId === user.id);
  return {
    ok: true,
    clicks,
    registrations: recs.length,
    paid: recs.filter((item) => item.status === "paid_waiting_refund" || item.status === "rewarded").length,
    rewarded: recs.filter(item=>item.rewardGranted).length,
    days: recs.reduce((sum,item)=>sum+(item.days||0),0),
    waiting: recs.filter(item=>item.status==="paid_waiting_refund").length,
    discounts: recs.filter((item) => item.rewardGranted).length * (state.settings.referralBonusRub || 100),
    bonusRub: user.bonusRub || 0,
  };
}

export function openListingChat(state, user, listingId) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  if (listing.ownerId === user.id) return fail("own", "Откройте чат из входящего предложения.");
  const allowed = guardProfessionalAction(state, user, listing);
  if (!allowed.ok) return allowed;
  state.chats = state.chats || {};
  let chat = Object.values(state.chats).find((item) => item.listingId === listingId && item.buyerId === user.id);
  if (!chat) {
    chat = {
      id: makeId("cht"),
      listingId,
      sellerId: listing.ownerId,
      buyerId: user.id,
      messages: [],
      createdAt: nowIso(),
    };
    state.chats[chat.id] = chat;
  }
  return { ok: true, chat: publicChat(state, chat, user) };
}

export function postChatMessage(state, user, chatId, text) {
  if (!user || user.status==="banned_temp") return fail("auth","Требуется активный профиль.");
  const chat = (state.chats || {})[chatId];
  if (!chat) return fail("not_found", "Чат не найден.");
  if (!user || user.status!=="active") return fail("auth","Войдите в активный профиль.");
  if (user.id !== chat.sellerId && user.id !== chat.buyerId) return fail("forbidden", "Нет доступа к чату.");
  if (user.status === "banned" || user.status === "muted") return fail("banned", "Сообщения ограничены.");
  const body = String(text || "").trim();
  if (!body) return fail("empty", "Введите сообщение.");
  if (rateHit(state, user.id, "chat", 30, 3600000)) return fail("spam", "Слишком много сообщений.");
  const reason=blockedMessage(body);
  if (reason) return fail(reason==="contact" ? "phone_hidden" : "ads", "Не отправляйте ссылки, рекламу, контакты, адреса или VIN. Обсуждайте только товар.");
  chat.messages.push({ id: makeId("msg"), userId: user.id, text: body.slice(0, 1000), createdAt: nowIso() });
  const peer = user.id === chat.sellerId ? chat.buyerId : chat.sellerId;
  notify(state, peer, "chat", `Новое сообщение по объявлению`, { chatId: chat.id, listingId: chat.listingId });
  audit(state, user.id, "chat", { chatId });
  return { ok: true, chat: publicChat(state, chat, user) };
}

export function listMyChats(state, user) {
  const chats = Object.values(state.chats || {}).filter((chat) => chat.sellerId === user.id || chat.buyerId === user.id);
  return { ok: true, chats: chats.map((chat) => publicChat(state, chat, user)) };
}

function publicChat(state, chat, user) {
  const listing = state.listings[chat.listingId];
  return {
    id: chat.id,
    listingId: chat.listingId,
    title: listing?.title || "Объявление",
    messages: chat.messages,
    peerId: user.id === chat.sellerId ? chat.buyerId : chat.sellerId,
  };
}

export function sharePhone(state, user, listingId, buyerId) {
  const listing = state.listings[listingId];
  if (!listing || listing.ownerId !== user.id) return fail("not_found", "Объявление не найдено.");
  listing.contactShare = [...new Set([...(listing.contactShare || []), buyerId])];
  notify(state, buyerId, "phone", `Продавец открыл контакт по ${listing.title}`, { listingId });
  audit(state, user.id, "share_phone", { listingId, buyerId });
  return { ok: true, listing: visibleListing(state, listing, user) };
}

export function acceptOffer(state, user, listingId, offerId) {
  const listing = state.listings[listingId];
  if (!listing || user?.status!=="active" || listing.ownerId !== user.id) return fail("not_found", "Объявление не найдено.");
  if(listing.status!=="exchange" || listing.inStock===false)return fail("closed","Товар уже недоступен.");
  const offer = (listing.offers || []).find((item) => item.id === offerId);
  if (!offer) return fail("offer", "Предложение не найдено.");
  const buyer=state.users[offer.userId];
  if (buyer?.status!=="active" || !hasProAccess(state,buyer) || buyer.id===user.id) return fail("buyer","Покупатель сейчас недоступен.");
  const a=state.auctions?.[listing.auctionId];
  if(offer.auctionId && offer.auctionId!==listing.auctionId)return fail("old","Это предложение из прошлых торгов.");
  if(a && a.status==="open" && !offer.auctionId && Date.parse(a.endsAt)>Date.now()) return fail("auction","Сначала завершите торги.");
  if(a && ["open","ended"].includes(a.status)) {
    a.status="chosen"; a.winnerId=offer.userId;a.endsAt=nowIso();
  }
  listing.acceptedOfferId = offer.id;
  listing.status = "reserved";
  listing.reservedBy = offer.userId;
  listing.priceAgreed = offer.price;
  listing.reservedUntil=nowIso(Date.now()+1800000);
  const deal=openDeal(state,buyer,listing,Date.now());
  const chat=openListingChat(state,buyer,listingId);
  if(chat.ok)deal.chatId=chat.chat.id;
  notify(state, offer.userId, "offer_accepted", `Продавец выбрал ваше предложение ${offer.price} ₽ за ${listing.title}`, { listingId });
  audit(state, user.id, "accept_offer", { listingId, offerId, price: offer.price });
  return { ok: true, listing: visibleListing(state, listing, user), offer, dealId:deal.id, chatId:deal.chatId };
}

export function requestBuyers(state, user, listingId, buyerIds, consent) {
  if (!consent) return fail("consent", "Нужно согласие продавца, чтобы отправить заявку нескольким скупщикам.");
  const listing = state.listings[listingId];
  if (!listing || listing.ownerId !== user.id) return fail("not_found", "Объявление не найдено.");
  const ids = [...new Set(buyerIds || [])].slice(0, 8);
  const sent = [];
  state.requests = state.requests || {};
  for (const buyerId of ids) {
    const buyer = state.users[buyerId];
    if (!buyer || !isProfessional(buyer) || buyer.id === user.id) continue;
    const req = { id: makeId("req"), listingId, sellerId: user.id, buyerId, status: "sent", createdAt: nowIso() };
    state.requests[req.id] = req;
    notify(state, buyerId, "buy_request", `Продавец просит оценить ${listing.title} за ${listing.price} ₽`, { listingId, requestId: req.id });
    sent.push(req);
  }
  audit(state, user.id, "buy_request", { listingId, count: sent.length });
  return { ok: true, sent };
}

export function matchingBuyers(state, listing) {
  return Object.values(state.users)
    .filter((user) => isProfessional(user) && user.status === "active" && user.id !== listing.ownerId)
    .filter((user) => !listing.city || !user.city || user.city === listing.city || (user.cities || []).includes(listing.city))
    .filter((user) => !(user.categories || []).length || (user.categories || []).includes(listing.category))
    .slice(0, 12)
    .map((user) => ({ id: user.id, name: user.shopTitle || user.name, city: user.city, role: user.role }));
}

function moderateCommunityText(state, user, text) {
  const body = String(text || "").trim();
  const lower = body.toLowerCase();
  const forbidden = (state.settings.forbiddenWords || []).find((word) => lower.includes(String(word).toLowerCase()));
  if (forbidden) return { action: "warn", code: "forbidden", message: "Сообщение нарушает правила площадки." };
  if (/(продам|куплю).{0,40}\d{4,}/i.test(body)) {
    return { action: "card", code: "card_required", message: "Объявления размещаются карточками на бирже. Чат нужен для обсуждения." };
  }
  const reason=blockedMessage(body);
  if(reason) return { action:"warn",code:reason==="link"?"ad_link":reason,message:"Ссылки, реклама, телефоны, адреса и VIN в сообществах запрещены." };
  return { action: "allow" };
}

export function postCommunityMessage(state, user, communityId, text) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const community = COMMUNITIES.find((item) => item.id === communityId);
  if (!community) return fail("not_found", "Раздел не найден.");
  if (community.kind === "info" && !isSuperOwner(state, user)) {
    return fail("read_only", "Этот раздел только для официальных сообщений площадки.");
  }
  if (community.kind === "pro" && !hasProAccess(state, user) && !isSuperOwner(state, user)) {
    return fail("pro_required", "Закрытый PRO-клуб открывается на PRO или в пробном периоде.");
  }
  if (!hasProAccess(state, user) && community.kind !== "talk" && communityId !== "sellers" && !isSuperOwner(state, user)) {
    return fail("pro_required", "Общие чаты профессионалов открываются на PRO или в пробном периоде.");
  }
  if (user.status === "banned" || user.status === "banned_temp" || user.status === "muted") return fail("banned", "Сообщения ограничены.");
  const body = String(text || "").trim();
  if (!body) return fail("empty", "Введите сообщение.");
  if (rateHit(state, user.id, "community", 20, 3600000)) return fail("spam", "Слишком много сообщений.");
  const verdict = moderateCommunityText(state, user, body);
  if (verdict.action === "card") return fail(verdict.code, verdict.message);
  if (verdict.action === "warn") {
    user.warnings = (user.warnings || 0) + 1;
    state.moderation.unshift({ id: makeId("mod"), userId: user.id, action: "warn", reason: verdict.code, status: "applied", createdAt: nowIso() });
    if (user.warnings >= 3) user.status = "muted";
    audit(state, "moderator", "auto_warn", { userId: user.id, code: verdict.code });
    return fail(verdict.code, user.warnings === 1 ? `${verdict.message} Первое нарушение — предупреждение.` : verdict.message);
  }
  state.communityMessages = state.communityMessages || [];
  const item = { id: makeId("cmsg"), communityId, userId: user.id, name: user.shopTitle || user.name, text: body.slice(0, 800), createdAt: nowIso() };
  state.communityMessages.unshift(item);
  state.communityMessages = state.communityMessages.slice(0, 1000);
  audit(state, user.id, "community", { communityId });
  return { ok: true, item };
}

export function communityMessages(state, communityId) {
  return (state.communityMessages || []).filter((item) => item.communityId === communityId).slice(0, 50);
}

export function fileAppeal(state, user, text) {
  if (!user) return fail("auth", "Нужна регистрация.");
  state.appeals = state.appeals || [];
  const appeal = { id: makeId("apl"), userId: user.id, text: String(text || "").slice(0, 800), status: "open", createdAt: nowIso() };
  state.appeals.unshift(appeal);
  audit(state, user.id, "appeal", { appealId: appeal.id });
  return { ok: true, appeal };
}

export function tickReminders(state, now = Date.now()) {
  for (const user of Object.values(state.users)) {
    if (!user.tariffUntil) continue;
    const left = Date.parse(user.tariffUntil) - now;
    const day = 86400000;
    if (left > 0 && left <= 3 * day && left > 2 * day && user.remind3For !== user.tariffUntil) {
      notify(state, user.id, "renew", "Подписка PRO закончится через 3 дня. Автосписаний нет, продление только после новой оплаты.");
      user.remind3For = user.tariffUntil;
    }
    if (left > 0 && left <= day && user.remind0For !== user.tariffUntil) {
      notify(state, user.id, "renew", "Сегодня последний день PRO. Витрина и сделки сохранятся, новые профессиональные действия ограничатся.");
      user.remind0For = user.tariffUntil;
    }
  }
}

// An unknown condition is still shown under "Все". Availability is not a condition.
export function conditionGroup(listing) {
  if (listing.source === "skupka24-catalog" && String(listing.externalId || "").startsWith("used:")) return "used";
  const condition = String(listing.condition || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (/^(?:новый|новая|новое|новые|new)(?:,\s*в наличии)?$/.test(condition)) return "new";
  if (/^(?:б\s*\/?\s*у|used|с пробегом|в употреблении|как нов(?:ый|ая|ое|ые)|хорош(?:ее|ем)?|отличное|идеальное|среднее|есть следы|на запчасти|восстановленное)(?:$|[\s,.;])/u.test(condition)) return "used";
  return "";
}

export function searchExchange(state, query, viewer) {
  let listings = searchListings(state, query, viewer);
  if (query.condition === "used" || query.condition === "new") {
    listings = listings.filter(item => conditionGroup(item) === query.condition);
  }
  if (query.intent) listings = listings.filter((item) => (item.intent || "sell") === query.intent);
  if (query.urgent === "1") listings = listings.filter((item) => item.urgent);
  if (query.inStock === "1") listings = listings.filter((item) => item.inStock !== false);
  if (query.region) listings = listings.filter((item) => item.region === query.region);
  return listings.map((item) => visibleListing(state, item, viewer)).sort((a,b)=>Number(b.featured)-Number(a.featured));
}

export function assistDraft(text, extras = {}) {
  return {
    source: extras.photos?.length ? "photo" : extras.voice ? "voice" : "text",
    hint: "Проверьте карточку и подтвердите. Неуказанные характеристики остаются пустыми.",
    invented: false,
  };
}
