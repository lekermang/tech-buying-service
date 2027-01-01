import { audit } from "./store.mjs";
import { makeId, nowIso } from "./ids.mjs";
import { publicListing, searchListings, tariffOf } from "./market.mjs";
import { parseListingLine } from "./parser.mjs";
import { PHOTO_LIMIT, normalizePhotos } from "./security.mjs";
import { notify, notifyOwner } from "./notify.mjs";

export { notify };

function fail(code, message) {
  return { ok: false, code, message };
}

export const COMMUNITIES = [
  { id: "russia", title: "Общая торговля России", kind: "talk", welcome: "Здесь обсуждают закупку и продажу техники по России. Карточки товаров отправляйте с биржи, без спама и сторонней рекламы." },
  { id: "news", title: "Новости", kind: "info", welcome: "Официальные новости площадки. Этот раздел только для сообщений MARKET PRO." },
  { id: "rules", title: "Правила площадки", kind: "info", welcome: "Частный продавец публикует бесплатно. Профессиональные контакты открываются на PRO. Чек сам подписку не включает." },
  { id: "hot", title: "Горячие предложения", kind: "trade" },
  { id: "apple", title: "Apple", kind: "trade" },
  { id: "samsung", title: "Samsung", kind: "trade" },
  { id: "android", title: "Android", kind: "trade" },
  { id: "pc", title: "Компьютеры", kind: "trade" },
  { id: "laptops", title: "Ноутбуки", kind: "trade" },
  { id: "gpu", title: "Видеокарты", kind: "trade" },
  { id: "tablets", title: "Планшеты", kind: "trade" },
  { id: "accessories", title: "Аксессуары", kind: "trade" },
  { id: "consoles", title: "Игровые приставки", kind: "trade" },
  { id: "electronics", title: "Электроника", kind: "trade" },
  { id: "appliances", title: "Бытовая техника", kind: "trade" },
  { id: "electro", title: "Электротранспорт", kind: "trade" },
  { id: "tools", title: "Инструменты", kind: "trade" },
  { id:"auto",title:"Авто и запчасти",kind:"talk",welcome:"Обсуждайте автомобили, ремонт и совместимость деталей. Без ссылок, рекламы, контактов и VIN." },
  { id: "parts", title: "Запчасти", kind: "trade" },
  { id: "repair", title: "Ремонт", kind: "trade" },
  { id: "jewelry", title: "Украшения", kind: "trade" },
  { id: "other", title: "Другие товары", kind: "trade" },
  { id: "wholesale", title: "Оптовые партии", kind: "trade" },
  { id: "urgent", title: "Срочный выкуп", kind: "trade" },
  { id: "exchange", title: "Обмен", kind: "trade" },
  { id: "want", title: "Ищу товар", kind: "trade" },
  { id: "suppliers", title: "Поставщики", kind: "trade" },
  { id: "logistics", title: "Логистика", kind: "talk" },
  { id: "partners", title: "Проверка контрагентов", kind: "talk" },
  { id: "business", title: "Бизнес и развитие", kind: "talk" },
  { id: "regional", title: "Региональные сообщества", kind: "talk" },
  { id: "pro", title: "Закрытый PRO-клуб", kind: "pro" },
];

function similarListings(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "похожее объявление";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "похожих объявления";
  return "похожих объявлений";
}

function median(nums) {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function priceGuide(state, text = "") {
  text = String(text || "").slice(0, 180);
  const parsed = parseListingLine(text);
  const model = parsed.model || "";
  const query = model || String(text || "").trim();
  if (!query) {
    return {
      ok: true,
      invented: false,
      count: 0,
      model: "",
      minPrice: null,
      maxPrice: null,
      medianPrice: null,
      samples: [],
      message: "Напишите модель. Цены покажу только по похожим объявлениям биржи.",
    };
  }
  const coarse = new Set(["Samsung", "Xiaomi", "MacBook", "Ноутбук", "iPad", "Игровая приставка", "Украшение", "Компьютер"]);
  const ignored = new Set(["продам", "продаю", "samsung", "самсунг", "galaxy", "галакси", "xiaomi", "ксиоми", "redmi", "poco", "macbook", "макбук", "ноутбук", "laptop", "ipad", "айпад", "компьютер", "приставка", "украшение", "хорошее", "хорош", "среднее", "плохое", "новый", "новое", "идеал", "следы", "запчасти", "царапины", "дефектов", "нет", "калуга", "москва", "тула", "город", "гб", "gb", "тб", "tb", "акб", "аккум", "аккумулятор", "батарея", "батареи", "battery", "телефон", "смартфон", "планшет", "коробка", "зарядка", "комплект", "состояние"]);
  const modelWords = new Set(["air", "pro", "max", "plus", "ultra", "mini", "se", "fold", "flip", "note", "lite", "fe", "edge", "lenovo", "thinkpad", "xbox", "ps", "nintendo", "switch", "pixel"]);
  const queryPrice = parsed.price;
  const withoutPrice = (value) => {
    let textValue = String(value || "");
    if (!queryPrice) return textValue;
    const grouped = String(queryPrice).replace(/\B(?=(\d{3})+(?!\d))/g, "[\\s.,]");
    textValue = textValue.replace(new RegExp(`(^|[^0-9])${grouped}(?=$|[^0-9])`, "g"), "$1 ");
    return textValue.replace(new RegExp(`(^|[^0-9])${queryPrice}(?=$|[^0-9])`, "g"), "$1 ");
  };
  const normalizeModel = (value) => withoutPrice(value)
    .toLowerCase()
    .replace(/playstation|плейстейшн|плэйстейшн/g, "ps")
    .replace(/фолд/g, "fold")
    .replace(/флип/g, "flip")
    .replace(/редми/g, "redmi")
    .replace(/поко/g, "poco")
    .replace(/айпад/g, "ipad")
    .replace(/айфон/g, "iphone")
    .replace(/ультра/g, "ultra")
    .replace(/(\d)\s*плюс(?![а-яё])/g, "$1 plus")
    .replace(/(\d)\s*\+(?!\s*\d)/g, "$1 plus ")
    .replace(/\d{1,3}\s*%/g, " ")
    .replace(/(?:аккумулятор|аккум|акб|батаре[яий]|battery|бат)[\s:,\-–—]*\d{2,3}\s*%?/g, " ")
    .replace(/(^|[^a-zа-яё0-9])\d{2,3}\s*%\s*(?:аккумулятор|аккум|акб|батаре[яий]|battery|бат)/g, "$1 ")
    .replace(/(^|[^a-zа-яё0-9])(\d{2,3})\s*(?:аккумулятор|аккум|акб|батаре[яий]|battery|бат)/g, (match, edge, num, offset, source) => {
      const rest = `${source.slice(0, offset)} ${source.slice(offset + match.length)}`;
      return /[a-zа-яё]\d|\d/.test(rest) ? `${edge} ` : match;
    })
    .replace(/([a-zа-яё]\d{1,2})(ultra|plus|fe)\b/g, "$1 $2")
    .replace(/не\s+про(?![а-яё])/g, " ")
    .replace(/(^|[^а-яё])про(?![а-яё])/g, "$1pro")
    .replace(/(^|[^а-яё])нот(?![а-яё])/g, "$1note")
    .replace(/\b\d{1,2}\s*[\/]\s*\d{2,4}\b/g, " ")
    .replace(/\bxbox\s+series\s+([xs])\b/g, "xboxseries$1")
    .replace(/\bseries\s+([xs])\b/g, "series$1")
    .replace(/\bxbox\s+one\b/g, "xboxone")
    .replace(/\b(fold|flip|note|ps|iphone|ipad|redmi|poco|pixel|galaxy)\s+(\d{1,4})\b/g, "$1$2")
    .replace(/\b([a-z])\s+(\d{1,4})\b/g, "$1$2");
  const tokens = normalizeModel(text)
    .replace(/[^a-zа-яё0-9]+/gi, " ")
    .split(" ")
    .filter((token) => token && !ignored.has(token) && (
      (/[a-zа-яё]/.test(token) && /\d/.test(token))
      || modelWords.has(token)
      || /^(xboxseries[xs]|series[xs]|xboxone)$/.test(token)
      || /^[a-zа-яё]{3,}$/i.test(token)
      || (/^\d{1,3}$/.test(token) && ![32, 64, 128, 256, 512].includes(Number(token)))
    ))
    .slice(0, 8);
  if (coarse.has(model) && !tokens.length) {
    return {
      ok: true,
      invented: false,
      count: 0,
      model,
      minPrice: null,
      maxPrice: null,
      medianPrice: null,
      samples: [],
      message: "Модель распознана слишком широко. Допишите точную модель, и я покажу цены только похожих объявлений.",
    };
  }
  const withoutListingPrice = (item, value) => {
    let textValue = String(value || "");
    const price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) return textValue;
    const grouped = String(price).replace(/\B(?=(\d{3})+(?!\d))/g, "[\\s.,]");
    textValue = textValue.replace(new RegExp(`(^|[^0-9])${grouped}(?=$|[^0-9])`, "g"), "$1 ");
    return textValue.replace(new RegExp(`(^|[^0-9])${price}(?=$|[^0-9])`, "g"), "$1 ");
  };
  const listingHay = (item) => normalizeModel(withoutListingPrice(item, `${item.title || ""} ${String(item.raw || "").slice(0, 240)} ${item.model || ""}`));
  const tokenPattern = (token) => new RegExp(`(^|[^a-zа-яё0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-zа-яё0-9]|$)`, "i");
  const variants = ["plus", "ultra", "fe", "pro", "max", "lite", "edge", "mini"];
  const hasTokens = (item) => {
    const hay = listingHay(item);
    if (!tokens.every((token) => tokenPattern(token).test(hay))) return false;
    return variants.every((variant) => tokens.includes(variant) || !tokenPattern(variant).test(hay));
  };
  const sameModel = (item) => {
    if (!model) return true;
    if (item.model === model) return true;
    const ultraQuery = /^Samsung S2[0-9] Ultra$/.test(model);
    const ultraStored = item.model === "Samsung Galaxy S Ultra" || item.model === "Samsung";
    return ultraQuery && ultraStored;
  };
  if (!model && !tokens.length) {
    return {
      ok: true,
      invented: false,
      count: 0,
      model: "",
      minPrice: null,
      maxPrice: null,
      medianPrice: null,
      samples: [],
      message: "Напишите модель. Цены покажу только по похожим объявлениям биржи.",
    };
  }
  let listings = searchListings(state, {}).filter((item) => item.price && !item.example);
  listings = listings.filter(sameModel);
  if (coarse.has(model) || !model || /^Samsung S2[0-9] Ultra$/.test(model)) {
    listings = listings.filter(hasTokens);
  }
  if (parsed.storageGb) {
    const sameStorage = listings.filter((item) => item.storageGb === parsed.storageGb);
    if (sameStorage.length) listings = sameStorage;
  }
  const prices = listings.map((item) => item.price).filter((price) => Number.isFinite(price));
  if (!prices.length) {
    return {
      ok: true,
      invented: false,
      count: 0,
      model: model || query,
      minPrice: null,
      maxPrice: null,
      medianPrice: null,
      samples: [],
      message: "Похожих объявлений на бирже пока нет. Цену назначаете вы, площадка её не выдумывает.",
    };
  }
  return {
    ok: true,
    invented: false,
    count: prices.length,
    model: model || query,
    storageGb: parsed.storageGb || null,
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices),
    medianPrice: median(prices),
    samples: listings.slice(0, 4).map((item) => ({
      id: item.id,
      title: item.title,
      price: item.price,
      city: item.city || "",
      condition: item.condition || "",
    })),
    message: `На бирже сейчас ${prices.length} ${similarListings(prices.length)}. Это цены продавцов, не оценка выкупа.`,
  };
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
  if(user?.status!=="active")return fail("auth","Войдите в активный профиль.");
  const listing = state.listings[listingId];
  if(listing && listing.status!=="exchange")return fail("closed","Товар недоступен.");
  const a=state.auctions?.[listing?.auctionId];
  if(a?.status==="open" && Date.parse(a.endsAt)>Date.now())return fail("auction","Примите участие в торгах.");
  if (!listing) return fail("not_found", "Лот не найден.");
  if (listing.ownerId === user.id) return fail("own", "Нельзя предлагать цену на свой товар.");
  if (user.accountType === "seller") return fail("pro_required", "Предложения оставляют скупщики и перекупщики.");
  const tariff = tariffOf(state, user);
  if (tariff.code === "FREE" && !tariff.trial) return fail("pro_required", "Профессиональные предложения открываются на PRO. Просмотр карточки остаётся бесплатным.");
  const amount = Number(price);
  if (!Number.isSafeInteger(amount)||amount<100||amount>(listing.motor?999999999:50000000)) return fail("price", "Укажите цену.");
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
  notifyOwner(state, "complaint", `Жалоба на объявление. Причина: ${String(reason || "не указана").slice(0, 180)}`);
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
  if (community.kind === "info" || community.kind === "talk") listings = [];
  else if (community.id === "hot") listings = listings.slice(0, 20);
  else if (community.id === "want") listings = listings.filter((l) => l.intent === "buy");
  else if (community.id === "urgent") listings = listings.filter((l) => l.urgent);
  else if (community.id === "wholesale") listings = listings.filter((l) => l.wholesale || Number(l.qty) > 1);
  else if (!["pro", "exchange", "regional", "samsung", "gpu", "tablets", "accessories", "suppliers", "logistics", "partners", "business"].includes(community.id)) listings = listings.filter((l) => l.category === community.id);
  return { ok: true, community, listings: listings.map((l) => publicListing(state, l)), note: "Разделы работают внутри приложения: в MAX API нет создания групп и форумных веток." };
}

export function attachPhoto(state, user, draftId, dataUrl) {
  const draft = state.drafts[draftId];
  if (!draft || draft.ownerId !== user.id) return fail("not_found", "Черновик не найден.");
  const checked = normalizePhotos([dataUrl]);
  if (!checked.ok) return checked;
  const current = draft.photos || [];
  if (current.length >= PHOTO_LIMIT) return fail("photo_limit", "Можно загрузить от 1 до 5 фото.");
  draft.photos = [...current, checked.photos[0]];
  return { ok: true, draft, photos: draft.photos.length };
}

export function listNotifications(state, user) {
  return { ok: true, items: state.notifications.filter((n) => n.userId === user.id).slice(0, 50) };
}
