import { COMMUNITIES } from "./ops.mjs";
import { listPublicShops, searchListings, tariffOf } from "./market.mjs";
import { publicSafeListing } from "./access.mjs";
import { conditionGroup } from "./exchange.mjs";
import { publicExamples } from "./examples.mjs";
import { listAuctions, urgentBuyouts, wholesaleListings } from "./trade.mjs";

function median(nums) {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function belowMarket(state, listings) {
  return listings.filter((item) => {
    if (!item.model || !item.price) return false;
    const similar = Object.values(state.listings)
      .filter((other) => other.id !== item.id && other.model === item.model && ["exchange", "sold", "reserved"].includes(other.status))
      .map((other) => other.price)
      .filter(Boolean);
    if (similar.length < 2) return false;
    const market = median(similar);
    return market && item.price < market;
  });
}

// Break ties only within a simultaneous import of new devices. Other slots keep their dates and positions.
function newestCards(raw, listings) {
  const cards = listings.slice(0, 8);
  const batches = new Map();
  for (let i = 0; i < listings.length; i++) {
    const item = listings[i];
    if (!item.official || !item.createdAt || conditionGroup(raw[i]) !== "new") continue;
    if (!batches.has(item.createdAt)) {
      if (i >= cards.length) continue;
      batches.set(item.createdAt, { slots: [], items: [] });
    }
    const batch = batches.get(item.createdAt);
    if (i < cards.length) batch.slots.push(i);
    batch.items.push(item);
  }
  for (const { slots, items } of batches.values()) {
    items.sort((a, b) => (b.price || 0) - (a.price || 0));
    slots.forEach((slot, i) => { cards[slot] = items[i]; });
  }
  return cards;
}

export function homeBoard(state, viewer = null) {
  const raw = searchListings(state, {}, viewer);
  const listings = raw.map((item) => publicSafeListing(state, item, viewer));
  const shops = listPublicShops(state, { viewer }).shops || [];
  const city = viewer?.city || "";
  const completedByOwner = {};
  for (const deal of Object.values(state.deals || {})) {
    if (deal.status !== "completed") continue;
    completedByOwner[deal.sellerId] = (completedByOwner[deal.sellerId] || 0) + 1;
  }
  const verified = shops.filter((shop) => {
    const full = Object.values(state.shops).find((item) => item.slug === shop.slug);
    const owner = full ? state.users[full.ownerId] : null;
    return Boolean((full?.rating || 0) > 0 || (owner && completedByOwner[owner.id]));
  });
  const recommended = viewer?.categories?.length
    ? listings.filter((item) => viewer.categories.includes(item.category)).slice(0, 8)
    : listings.slice(0, 8);
  return {
    ok: true,
    listings: listings.length,
    shops: shops.length,
    communities: COMMUNITIES.length,
    newest: newestCards(raw, listings),
    hot: listings.filter((item) => item.urgent || item.views > 0).slice(0, 8),
    urgent: (urgentBuyouts(state, viewer).items || []).map((item) => publicSafeListing(state, state.listings[item.id] || item, viewer)).slice(0, 8),
    wholesale: (wholesaleListings(state, viewer).items || []).map((item) => publicSafeListing(state, state.listings[item.id] || item, viewer)).slice(0, 8),
    belowMarket: belowMarket(state, raw).map((item) => publicSafeListing(state, item, viewer)).slice(0, 8),
    exchange: listings.filter((item) => item.intent === "exchange" || item.intent === "trade").slice(0, 8),
    auctions: (listAuctions(state).items || []).slice(0, 8).map((item) => ({
      id: item.id,
      listingId: item.listingId,
      currentPrice: item.currentPrice,
      status: item.status,
      title: item.listing?.title || "Аукцион",
      city: item.listing?.city || "",
    })),
    cityOffers: city ? listings.filter((item) => item.city === city).slice(0, 8) : [],
    recommended,
    verified,
    shelves: shops.slice(0, 8),
    wants: Object.values(state.wants || {}).filter((item) => item.status === "open").slice(0, 8).map((item) => ({
      id: item.id,
      query: item.query,
      city: item.city || "",
      maxPrice: item.maxPrice || null,
    })),
    communitiesPreview: COMMUNITIES.slice(0, 8).map((item) => ({ id: item.id, title: item.title, kind: item.kind })),
    examples: publicExamples(),
    city,
  };
}

export function developmentReport(state, now = Date.now()) {
  const users = Object.values(state.users || {});
  const invoices = Object.values(state.invoices || {});
  const paid = invoices.filter((item) => item.status === "paid");
  const listings = Object.values(state.listings || {});
  const deals = Object.values(state.deals || {});
  const shops = Object.values(state.shops || {});
  const modules = [
    { id: "auth", title: "Вход MAX", ready: 90, status: "работает", note: "Подпись initData и сессия через x-market-token." },
    { id: "ui", title: "Интерфейс Mini App", ready: 70, status: "опубликовано", note: "Первый вход, главная, темы и нижнее меню." },
    { id: "exchange", title: "Биржа и карточки", ready: 75, status: "работает", note: "Реальные лоты, 1–5 фото, примеры отдельно помечены." },
    { id: "shelves", title: "Полки и витрины", ready: 65, status: "работает", note: "Публичные полки и постоянные ссылки." },
    { id: "pay", title: "Подписки и переводы", ready: 80, status: "работает", note: "Чек не активирует PRO. Нужно подтверждение владельца." },
    { id: "deals", title: "Сделки и отзывы", ready: 60, status: "работает", note: "Подтверждаются только сделки внутри платформы." },
    { id: "chats", title: "Чаты и сообщества", ready: 70, status: "работает", note: "Сообщества внутри Mini App, не группы MAX." },
    { id: "import", title: "Импорт и CRM", ready: 70, status: "частично", note: "Публичный каталог Скупка24, CSV, Excel, YML, XML и JSON. 1С и МойСклад ждут живой проверки." },
    { id: "fill", title: "Наполнение биржи", ready: listings.filter((item) => item.status === "exchange").length ? 70 : 15, status: listings.filter((item) => item.status === "exchange").length ? "есть реальные лоты" : "пусто", note: "Фиктивные продажи не создаются." },
    { id: "marketing", title: "Продвижение", ready: 60, status: "материалы готовы", note: "Карточки, ссылки Mini App и очередь канала. Автопост только при правах бота." },
    { id: "autopilot", title: "AUTOPILOT", ready: 40, status: "частично", note: "Напоминания и отчёты есть. Деньги сами не списываются." },
    { id: "retail", title: "Розничный магазин новой техники", ready: Object.keys(state.retail?.products || {}).length ? 70 : 35, status: Object.keys(state.retail?.products || {}).length ? "каталог загружен" : "ждёт импорт прайса", note: "Розница +3000 ₽ от цены поставщика. Закупка покупателю не показывается." },
  ];
  const ready = Math.round(modules.reduce((sum, item) => sum + item.ready, 0) / modules.length);
  return {
    ok: true,
    ready,
    modules,
    published: true,
    users: users.length,
    shops: shops.length,
    listings: listings.length,
    paidSubscriptions: paid.length,
    confirmedDeals: deals.filter((item) => item.status === "completed").length,
    pendingPayments: invoices.filter((item) => item.status === "receipt_uploaded" || item.status === "pending").length,
    expensesRub: state.expensesRub || 0,
    blockers: [
      "CRM и staff Скупка24 не изменялись. Берутся только публичные поля каталога.",
      "Бот не администратор канала, пост туда сам не публикуется.",
      "Нативную группу MAX может создать только аккаунт владельца.",
      "Банковская автосверка выключена до согласованного API.",
      "market.skypka24.com пока не указывает на площадку: нет подтверждённого доступа к DNS.",
      "В HTML-экспорте DanEL есть ссылки на фото, самих файлов изображений в папке нет. Берутся публичные фото разрешённого канала appledysonphoto.",
      "VK club235938711 без входа отвечает ограничением доступа. Обход не используется.",
    ],
    next: [
      "Проверить Mini App на устройстве владельца после обновления.",
      "Подключить канал и группу MAX со стороны владельца.",
      "Провести живые тесты 1С и МойСклад, когда магазин даст доступ.",
    ],
    tariffs: {
      pro: state.settings?.tariffs?.PRO?.priceRub || 500,
      business: state.settings?.tariffs?.BUSINESS?.priceRub || 1490,
      premium: state.settings?.tariffs?.PREMIUM?.priceRub || 2990,
      trialDays: state.settings?.trialDays || 7,
    },
    activePro: users.filter((user) => {
      const tariff = tariffOf(state, user, now);
      return user.accountType !== "seller" && (tariff.code === "PRO" || ["BUSINESS","PREMIUM"].includes(tariff.code) || tariff.trial);
    }).length,
  };
}

export function importCenterStatus() {
  return {
    ok: true,
    ready: [
      { id: "csv", title: "CSV", status: "работает", note: "Предпросмотр и черновики без публикации до подтверждения." },
      { id: "excel", title: "Excel", status: "работает", note: "XLSX читается локально, без выдуманных строк." },
      { id: "yml", title: "YML", status: "работает", note: "Берутся название, цена реализации и фото." },
      { id: "xml", title: "XML", status: "работает", note: "Читаются товарные узлы без закупочных полей." },
      { id: "json", title: "REST JSON", status: "работает", note: "Универсальный массив товаров." },
      { id: "skupka24", title: "Скупка24", status: "работает", note: "Публичный каталог витрины. CRM не менялась." },
    ],
    pending: [
      { id: "1c", title: "1С", status: "готов к публикации", note: "CommerceML, протокол обмена и OData готовы. Живая база магазина ещё не подключалась." },
      { id: "moysklad", title: "МойСклад", status: "готов к токену", note: "Официальный JSON API 1.2 и webhooks готовы. Токен магазина ещё не выдавался." },
      { id: "amocrm", title: "amoCRM", status: "не проверено", note: "Интеграция не заявляется готовой." },
      { id: "bitrix", title: "Битрикс24", status: "не проверено", note: "Интеграция не заявляется готовой." },
    ],
  };
}

export function previewImportRows(rows = []) {
  const preview = rows.slice(0, 50).map((row, index) => ({
    line: index + 1,
    title: row.title || row.model || "",
    price: row.price || null,
    city: row.city || "",
    condition: row.condition || "",
    missing: [!row.title && !row.model ? "название" : null, !row.price ? "цена" : null].filter(Boolean),
  }));
  return {
    ok: true,
    total: rows.length,
    preview,
    duplicates: preview.filter((item, index) => preview.findIndex((other) => other.title === item.title && other.price === item.price) !== index).length,
    note: "Публикация только после подтверждения. Закупочные цены и персональные данные в витрину не попадают.",
  };
}
