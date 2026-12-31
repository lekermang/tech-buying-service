import { audit } from "./store.mjs";
import { makeId, nowIso } from "./ids.mjs";
import { publicListing, searchListings, tariffOf } from "./market.mjs";

function fail(code, message) {
  return { ok: false, code, message };
}

export const COMMUNITIES = [
  { id: "russia", title: "Общение предпринимателей России" },
  { id: "hot", title: "Горячие предложения" },
  { id: "apple", title: "Apple" },
  { id: "android", title: "Android" },
  { id: "pc", title: "Компьютеры" },
  { id: "laptops", title: "Ноутбуки" },
  { id: "consoles", title: "Игровые приставки" },
  { id: "electronics", title: "Электроника" },
  { id: "parts", title: "Запчасти" },
  { id: "repair", title: "Ремонт" },
  { id: "jewelry", title: "Украшения" },
  { id: "other", title: "Другие товары" },
  { id: "wholesale", title: "Оптовые партии" },
  { id: "urgent", title: "Срочный выкуп" },
  { id: "want", title: "Ищу товар" },
  { id: "pro", title: "Закрытый PRO-клуб" },
];

function median(nums) {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function evaluateListing(state, listing) {
  if (!listing) return fail("not_found", "Лот не найден.");
  const similar = Object.values(state.listings).filter(
    (item) => item.id !== listing.id && item.model && item.model === listing.model && ["exchange", "sold", "reserved"].includes(item.status),
  );
  const prices = similar.map((item) => item.price).filter(Boolean);
  const market = median(prices);
  const battery = listing.battery;
  const notes = [];
  if (!listing.condition) notes.push("Состояние продавец не указал.");
  if (!listing.defects) notes.push("Дефекты не указаны, система их не додумывает.");
  if (!listing.kit) notes.push("Комплектность не указана.");
  if (battery == null) notes.push("АКБ не указан.");
  else if (battery < 80) notes.push(`АКБ ${battery}% ниже 80, ликвидность обычно хуже.`);
  const buyHint = market ? Math.round(market * 0.82) : null;
  const margin = market && listing.price ? market - listing.price : null;
  return {
    ok: true,
    listingId: listing.id,
    model: listing.model || listing.title,
    askedPrice: listing.price,
    marketPrice: market,
    buyHint,
    margin,
    similarCount: similar.length,
    liquidity: similar.length >= 3 ? "высокая" : similar.length ? "средняя" : "мало данных",
    battery: battery ?? null,
    notes,
    invented: false,
    source: market ? "похожие лоты биржи" : "недостаточно подтверждённых продаж",
  };
}

export function notify(state, userId, type, text, extra = {}) {
  const item = { id: makeId("ntf"), userId, type, text, extra, read: false, createdAt: nowIso() };
  state.notifications.unshift(item);
  state.notifications = state.notifications.slice(0, 1000);
  return item;
}

export function matchWantsForListing(state, listing) {
  if (!listing || listing.status !== "exchange") return [];
  const hits = [];
  for (const want of Object.values(state.wants)) {
    if (want.status !== "open" || want.userId === listing.ownerId) continue;
    const hay = `${listing.title} ${listing.model} ${listing.category}`.toLowerCase();
    const q = String(want.query || "").toLowerCase();
    const words = q.split(/\s+/).filter((w) => w.length > 2);
    const matched = words.length ? words.some((w) => hay.includes(w)) : hay.includes(q);
    if (!matched) continue;
    if (want.maxPrice && listing.price > want.maxPrice) continue;
    if (want.city && listing.city && want.city !== listing.city) continue;
    hits.push(want);
    notify(state, want.userId, "want_match", `Появился лот под заявку «${want.query}»: ${listing.title} за ${listing.price} ₽`, { listingId: listing.id, wantId: want.id });
    notify(state, listing.ownerId, "buyer_found", `Есть заявка покупателя на ${listing.title}`, { wantId: want.id, listingId: listing.id });
  }
  return hits;
}

export function updateProfile(state, user, patch) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const shop = state.shops[user.shopId];
  const fields = ["city", "contacts", "delivery", "paymentTerms", "warranty", "shopTitle", "description"];
  for (const key of fields) {
    if (patch[key] == null) continue;
    const value = String(patch[key]).trim();
    if (key === "shopTitle") {
      user.shopTitle = value;
      if (shop) shop.title = value;
    } else if (key === "description") {
      if (shop) shop.description = value;
    } else {
      user[key] = value;
      if (shop && key in shop) shop[key] = value;
    }
  }
  user.memory = {
    ...(user.memory || {}),
    city: user.city,
    shopTitle: user.shopTitle,
    contacts: user.contacts,
    delivery: user.delivery,
    paymentTerms: user.paymentTerms,
    warranty: user.warranty,
  };
  if (patch.notifyWants != null) user.notifyWants = Boolean(patch.notifyWants);
  audit(state, user.id, "profile", patch);
  return { ok: true, user, shop };
}

export function bulkStatus(state, user, listingIds, status) {
  if (!["sold", "hidden", "exchange"].includes(status)) return fail("status", "Можно массово отметить проданным, скрытым или вернуть на биржу.");
  const changed = [];
  for (const id of listingIds || []) {
    const listing = state.listings[id];
    if (!listing || listing.ownerId !== user.id) continue;
    listing.status = status;
    listing.updatedAt = nowIso();
    changed.push(listing);
  }
  audit(state, user.id, "bulk_status", { status, count: changed.length });
  return { ok: true, listings: changed };
}

export function refreshListing(state, user, listingId) {
  const listing = state.listings[listingId];
  if (!listing || listing.ownerId !== user.id) return fail("not_found", "Лот не найден.");
  listing.updatedAt = nowIso();
  if (listing.status === "hidden") listing.status = "exchange";
  return { ok: true, listing };
}

export function offerPrice(state, user, listingId, price) {
  const listing = state.listings[listingId];
  if (!listing) return fail("not_found", "Лот не найден.");
  if (listing.ownerId === user.id) return fail("own", "Нельзя предлагать цену на свой товар.");
  if (user.accountType === "seller") return fail("pro_required", "Предложения оставляют скупщики и перекупщики.");
  const tariff = tariffOf(state, user);
  if (tariff.code === "FREE" && !tariff.trial) return fail("pro_expired", "Подписка закончилась. Витрина и сделки сохранены, новые предложения доступны после продления.");
  const amount = Number(price);
  if (!amount) return fail("price", "Укажите цену.");
  listing.offers = listing.offers || [];
  const offer = { id: makeId("off"), userId: user.id, price: amount, createdAt: nowIso() };
  listing.offers.push(offer);
  notify(state, listing.ownerId, "offer", `Предложение ${amount} ₽ за ${listing.title}`, { listingId, offerId: offer.id });
  audit(state, user.id, "offer", { listingId, price: amount });
  return { ok: true, offer };
}

export function addReview(state, user, dealId, rating, text) {
  const deal = state.deals[dealId];
  if (!deal || deal.status !== "completed") return fail("deal", "Отзыв доступен после завершения сделки.");
  if (user.id !== deal.buyerId && user.id !== deal.sellerId) return fail("forbidden", "Нет доступа.");
  const targetId = user.id === deal.buyerId ? deal.sellerId : deal.buyerId;
  const shop = state.shops[state.users[targetId]?.shopId];
  if (!shop) return fail("shop", "Витрина не найдена.");
  shop.reviews = shop.reviews || [];
  if (shop.reviews.some((r) => r.dealId === dealId && r.fromId === user.id)) return fail("duplicate", "Отзыв уже оставлен.");
  const score = Math.max(1, Math.min(5, Number(rating) || 0));
  shop.reviews.push({ dealId, fromId: user.id, rating: score, text: String(text || "").slice(0, 500), createdAt: nowIso() });
  shop.rating = Math.round((shop.reviews.reduce((s, r) => s + r.rating, 0) / shop.reviews.length) * 10) / 10;
  return { ok: true, shop };
}

export function fileComplaint(state, user, { listingId, reason }) {
  if (!user) return fail("auth", "Нужна регистрация.");
  const complaint = {
    id: makeId("cmp"),
    userId: user.id,
    listingId: listingId || null,
    reason: String(reason || "").slice(0, 500),
    status: "open",
    createdAt: nowIso(),
  };
  state.complaints.unshift(complaint);
  if (listingId && state.listings[listingId]) {
    const owner = state.users[state.listings[listingId].ownerId];
    if (owner && owner.warnings === 0) {
      owner.warnings = 1;
      notify(state, owner.id, "hint", "На объявление поступила жалоба. Проверьте карточку. Первое добросовестное нарушение ограничивается подсказкой.");
    }
  }
  audit(state, user.id, "complaint", { listingId, reason });
  return { ok: true, complaint };
}

export function answerKnowledge(state, text) {
  const q = String(text || "").toLowerCase();
  const hit = (state.knowledge || []).find((item) => q.includes(item.q.toLowerCase().slice(0, 12)) || item.q.toLowerCase().split(" ").some((w) => w.length > 4 && q.includes(w)));
  if (hit) return { ok: true, answer: hit.a, cached: true, source: "knowledge" };
  return {
    ok: true,
    answer: "Могу подсказать регистрацию, публикацию товара, оплату PRO, приоритетный выкуп и сделки. Сложный вопрос передам сотруднику.",
    cached: true,
    source: "fallback",
  };
}

export function userAnalytics(state, user) {
  const listings = Object.values(state.listings).filter((l) => l.ownerId === user.id);
  const deals = Object.values(state.deals).filter((d) => d.buyerId === user.id || d.sellerId === user.id);
  return {
    ok: true,
    listings: listings.length,
    active: listings.filter((l) => ["exchange", "priority", "reserved"].includes(l.status)).length,
    sold: listings.filter((l) => l.status === "sold").length,
    deals: deals.length,
    completed: deals.filter((d) => d.status === "completed").length,
    bonusRub: user.bonusRub || 0,
    tariff: tariffOf(state, user).code,
  };
}

export function communityFeed(state, communityId, viewer) {
  const community = COMMUNITIES.find((c) => c.id === communityId) || COMMUNITIES[0];
  if (community.id === "pro") {
    const tariff = tariffOf(state, viewer);
    if (!viewer || (tariff.code === "FREE" && !tariff.trial)) {
      return fail("pro_required", "Закрытый PRO-клуб открывается после PRO или пробного периода.");
    }
  }
  let listings = searchListings(state, {}, viewer);
  if (community.id === "hot") listings = listings.slice(0, 20);
  else if (!["russia", "pro", "want"].includes(community.id)) listings = listings.filter((l) => l.category === community.id || (community.id === "laptops" && l.category === "laptops"));
  return { ok: true, community, listings: listings.map((l) => publicListing(state, l)), note: "Разделы работают внутри приложения: в MAX API нет форумных веток." };
}

export function attachPhoto(state, user, draftId, dataUrl) {
  const draft = state.drafts[draftId];
  if (!draft || draft.ownerId !== user.id) return fail("not_found", "Черновик не найден.");
  const raw = String(dataUrl || "");
  if (!raw.startsWith("data:image/")) return fail("photo", "Нужна реальная фотография товара.");
  if (raw.length > 550000) return fail("too_large", "Фото слишком большое для быстрой загрузки.");
  draft.photos = [...(draft.photos || []), raw].slice(0, 6);
  return { ok: true, draft };
}

export function listNotifications(state, user) {
  return { ok: true, items: state.notifications.filter((n) => n.userId === user.id).slice(0, 50) };
}
