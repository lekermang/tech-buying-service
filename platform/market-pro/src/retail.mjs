import { makeId, nowIso } from "./ids.mjs";
import { applyPrice, defaultPriceSettings, repriceCatalog, retailFromSupplier, DEFAULT_MARKUP } from "./price-engine.mjs";
import { qrMatrix } from "./qr.mjs";
import { productKey } from "./retail-parse.mjs";
import { notify, notifyOwner } from "./notify.mjs";
import { categoryCoverPath, fallbackFor } from "./photo-match.mjs";

export const RETAIL_CATEGORIES = [
  { id: "iphone-18", title: "iPhone 18 / Pro / Pro Max", group: "Apple" },
  { id: "iphone-duo", title: "iPhone DUO", group: "Apple" },
  { id: "iphone-17", title: "iPhone 17 / Air / Pro / Pro Max", group: "Apple" },
  { id: "iphone-16", title: "iPhone 16 / e / Plus / Pro / Pro Max", group: "Apple" },
  { id: "iphone-15", title: "iPhone 15 / Plus / Pro / Pro Max", group: "Apple" },
  { id: "iphone-11-14", title: "iPhone 11/12/13/14", group: "Apple" },
  { id: "macbook", title: "MacBook", group: "Apple" },
  { id: "apple-watch", title: "Apple Watch", group: "Apple" },
  { id: "airpods", title: "AirPods", group: "Apple" },
  { id: "ipad", title: "iPad", group: "Apple" },
  { id: "imac", title: "iMac", group: "Apple" },
  { id: "mac-mini", title: "Mac mini", group: "Apple" },
  { id: "mac-studio", title: "Mac Studio", group: "Apple" },
  { id: "apple-pencil", title: "Apple Pencil", group: "Apple" },
  { id: "airtag", title: "AirTag", group: "Apple" },
  { id: "apple-tv", title: "Apple TV", group: "Apple" },
  { id: "apple-accessories", title: "Аксессуары Apple", group: "Apple" },
  { id: "samsung-s", title: "Samsung S", group: "Android" },
  { id: "samsung-z", title: "Samsung Z", group: "Android" },
  { id: "samsung-a", title: "Samsung A", group: "Android" },
  { id: "samsung-m", title: "Samsung M", group: "Android" },
  { id: "xiaomi", title: "Xiaomi", group: "Android" },
  { id: "redmi", title: "Redmi", group: "Android" },
  { id: "poco", title: "POCO", group: "Android" },
  { id: "honor", title: "Honor", group: "Android" },
  { id: "huawei", title: "Huawei", group: "Android" },
  { id: "pixel", title: "Google Pixel", group: "Android" },
  { id: "nothing", title: "Nothing", group: "Android" },
  { id: "oneplus", title: "OnePlus", group: "Android" },
  { id: "realme", title: "Realme", group: "Android" },
  { id: "zte", title: "ZTE", group: "Android" },
  { id: "nubia", title: "Nubia", group: "Android" },
  { id: "redmagic", title: "Redmagic", group: "Android" },
  { id: "android-tablets", title: "Планшеты Android", group: "Техника" },
  { id: "dyson", title: "Dyson", group: "Техника" },
  { id: "garmin", title: "Garmin", group: "Техника" },
  { id: "playstation", title: "PlayStation", group: "Техника" },
  { id: "xbox", title: "Xbox", group: "Техника" },
  { id: "nintendo", title: "Nintendo", group: "Техника" },
  { id: "steam-deck", title: "Steam Deck", group: "Техника" },
  { id: "headphones", title: "Наушники", group: "Техника" },
  { id: "jbl", title: "JBL", group: "Техника" },
  { id: "marshall", title: "Marshall", group: "Техника" },
  { id: "yandex-stations", title: "Яндекс Станции", group: "Техника" },
  { id: "action-cameras", title: "Экшн-камеры", group: "Техника" },
  { id: "dji", title: "DJI", group: "Техника" },
  { id: "smartwatches", title: "Смарт-часы", group: "Техника" },
  { id: "lego", title: "LEGO", group: "Техника" },
  { id: "other", title: "Другая техника", group: "Техника" },
];

export const STOCK_LABEL = {
  kaluga: "В наличии в Калуге",
  supplier: "В наличии у поставщика",
  preorder: "Под заказ",
  expected: "Ожидается поступление",
  ask: "Уточнить цену",
  unavailable: "Временно недоступен",
  sold: "Продано",
};

const STOCK_ORDER = { kaluga: 1, supplier: 2, preorder: 3, expected: 4, ask: 5, unavailable: 6, sold: 7 };
const CATEGORY_RANK = new Map(RETAIL_CATEGORIES.map((cat, index) => [cat.id, index]));

function catalogRank(category) {
  return CATEGORY_RANK.has(category) ? CATEGORY_RANK.get(category) : RETAIL_CATEGORIES.length;
}

function catalogPage(items, limit) {
  if (items.length <= limit) return items;
  const groups = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (!last || last.category !== item.category) groups.push({ category: item.category, items: [item] });
    else last.items.push(item);
  }
  const picked = [];
  for (let index = 0; picked.length < limit; index += 1) {
    let added = false;
    for (const group of groups) {
      const item = group.items[index];
      if (!item) continue;
      picked.push(item);
      added = true;
      if (picked.length >= limit) break;
    }
    if (!added) break;
  }
  return picked.sort((a, b) => catalogRank(a.category) - catalogRank(b.category) || (STOCK_ORDER[a.stock] || 9) - (STOCK_ORDER[b.stock] || 9) || String(a.title).localeCompare(b.title, "ru"));
}

function fail(code, message) {
  return { ok: false, code, message };
}

export function ensureRetailState(state) {
  state.retail = state.retail || {
    products: {},
    orders: {},
    customers: {},
    priceHistory: [],
    suppliers: {
      danel: {
        id: "danel",
        title: "DanEL",
        url: "",
        kind: "telegram-export",
        status: "idle",
        lastUpdate: null,
        productCount: 0,
        markupRub: 3000,
        delivery: "Поставщик указывает отправку на следующий день при заказе до 17:00. Срок до Калуги не подтверждён.",
        warranty: "Гарантия поставщика 14 дней / 1 год по тексту прайса. Это не гарантия Скупка24.",
        priority: 1,
      },
    },
    settings: {
      ...defaultPriceSettings(),
      city: "Калуга",
      staleHours: 72,
      monitorMinutes: 15,
      supplierWarranty: "14 дней по прайсу поставщика",
      manufacturerWarranty: "",
      shopWarranty: "",
      returns: "Возврат по закону о защите прав потребителей.",
    },
    photosUnmatched: [],
    importReports: [],
  };
  return state.retail;
}

export function applyRetailImport(state, items = [], meta = {}) {
  const retail = ensureRetailState(state);
  const now = meta.updatedAt || nowIso();
  let added = 0;
  let updated = 0;
  let changed = 0;
  let skipped = 0;
  const existing = new Map(Object.values(retail.products).map(item => [item.key, item]));
  if (!Array.isArray(items) || !items.length) return fail("empty", "Не найдено ни одной строки с товаром. Каталог сохранён.");
  const seen = new Set();
  for (const raw of items) {
    if (!raw || typeof raw !== "object") { skipped++; continue; }
    const key = productKey(raw);
    seen.add(key);
    const current = existing.get(key);
    const updatedAt = raw.updatedAt || meta.latestAt || meta.updatedAt || (raw.source === "danel" ? "" : now);
    const time = Date.parse(updatedAt);
    if (!Number.isFinite(time) || time > Date.now() + 300000 || time < Date.parse(current?.updatedAt || "")
      || !raw.title || !raw.model || (raw.askPrice && raw.raw && !/уточняйте/i.test(raw.raw))
      || (!raw.askPrice && !(Number.isSafeInteger(raw.supplierPrice) && raw.supplierPrice > 0))) {
      skipped++;
      continue;
    }
    const supplierStock = raw.stock === "unavailable" && current?.kalugaQty > 0 ? "ask" : raw.stock;
    const next = applyPrice(
      {
        ...(current || {}),
        ...raw,
        id: current?.id || makeId("rtl"),
        key,
        stock: meta.danelStock ? supplierStock : raw.askPrice ? "ask" : raw.stock || "preorder",
        kalugaQty: current?.kalugaQty || 0,
        danelUnconfirmed: false,
        photos: current?.photos || [],
        photoSource: raw.photoSource || current?.photoSource || "",
        photoNote: raw.photoSource ? "фото из разрешённого каталога модели" : current?.photoNote || "нейтральная заглушка",
        updatedAt,
        source: raw.source || "danel",
      },
      defaultPriceSettings(),
    );
    existing.set(key, next);
    if (current) {
      if (current.supplierPrice !== next.supplierPrice || current.stock !== next.stock) {
        changed++;
        retail.priceHistory.unshift({
          at: now,
          productId: current.id,
          from: current.supplierPrice,
          to: next.supplierPrice,
          stock: next.stock,
        });
      }
      retail.products[current.id] = next;
      updated += 1;
    } else {
      retail.products[next.id] = next;
      added += 1;
    }
  }
  if (!added && !updated) return fail("no_change", "Нет подходящих строк. Проверьте даты, модели и цены. Действующий прайс сохранён.");
  if (meta.full !== false && !skipped) {
    const importedCats = new Set(items.map((item) => item.sourceCategory).filter(Boolean));
    for (const item of Object.values(retail.products)) {
      if (item.source === (meta.source || "danel") && importedCats.has(item.sourceCategory) && !seen.has(item.key) && item.stock !== "sold"
        && Date.parse(item.updatedAt) <= Date.parse(meta.latestAt || now)) {
        item.stock = "unavailable";
      }
    }
  }
  retail.priceHistory = retail.priceHistory.slice(0, 1000);
  const newest = Object.values(retail.products).reduce((max, p) => Math.max(max, Date.parse(p.updatedAt) || 0), 0);
  retail.suppliers.danel.lastUpdate = new Date(newest).toISOString();
  retail.suppliers.danel.productCount = Object.values(retail.products).filter((item) => item.stock !== "unavailable" && item.stock !== "sold").length;
  retail.suppliers.danel.status = "ok";
  const report = {
    at: nowIso(),
    added,
    updated,
    changed,
    skipped,
    total: Object.keys(retail.products).length,
    photos: items.filter((item) => item?.photoSource).length,
    askPrice: items.filter((item) => item?.askPrice).length,
    latestAt: retail.suppliers.danel.lastUpdate,
  };
  retail.importReports.unshift(report);
  retail.importReports = retail.importReports.slice(0, 30);
  return { ok: true, ...report };
}

export function repriceRetail(state) {
  const retail = ensureRetailState(state);
  for (const item of Object.values(retail.products)) {
    retail.products[item.id] = applyPrice(item);
  }
  return { ok: true, total: Object.keys(retail.products).length };
}

function stale(retail, item, now = Date.now()) {
  const hours = Number(retail.settings.staleHours || 72);
  const at = Date.parse(item.updatedAt || "");
  return !!item.danelUnconfirmed || !at || at > now + 300000 || now - at >= hours * 3600000;
}

export function publicRetailProduct(retail, item, now = Date.now()) {
  if (!item || item.stock === "sold" || item.stock === "unavailable") return null;
  const outdated = stale(retail, item, now);
  // One retail rule for cards, orders, sharing and exports, even on legacy imports.
  const price = outdated || item.askPrice ? null : retailFromSupplier(item.supplierPrice, DEFAULT_MARKUP);
  const stock = item.kalugaQty > 0 ? "kaluga" : outdated ? "ask" : item.stock;
  return {
    id: item.id,
    title: item.title,
    brand: item.brand,
    model: item.model,
    category: item.category,
    ram: item.ram,
    storage: item.storage,
    color: item.color,
    region: item.region,
    sim: item.sim,
    kit: item.kit,
    retailPrice: price,
    askPrice: price == null,
    stock,
    stockLabel: outdated && stock !== "kaluga" ? "Наличие уточняется" : STOCK_LABEL[stock] || stock,
    city: "Калуга",
    photos: item.photos?.length ? item.photos : item.photoSource ? [`/retail-photo/${item.id}`] : [fallbackFor(item)],
    photoNote: item.photoSource || item.photos?.length ? (item.photoNote || "фото из разрешённого каталога модели") : "нейтральная заглушка категории",
    updatedAt: item.updatedAt,
    stale: outdated,
    validUntil: new Date((Date.parse(item.updatedAt || "") || 0) + Number(retail.settings.staleHours || 72) * 3600000).toISOString(),
    fulfillment: "Самовывоз или получение в Калуге после подтверждения наличия.",
  };
}

export function listRetailCatalog(state, query = {}, allRows = false) {
  const retail = ensureRetailState(state);
  let items = Object.values(retail.products)
    .map((item) => publicRetailProduct(retail, item))
    .filter(Boolean);
  if (query.category) items = items.filter((item) => item.category === query.category);
  const scoped = items;
  const prices = scoped.map((item) => item.retailPrice).filter((value) => Number(value) > 0);
  const facets = {
    brands: [...new Set(scoped.map((item) => item.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru")),
    storages: [...new Set(scoped.map((item) => item.storage).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru")),
    colors: [...new Set(scoped.map((item) => item.color).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru")),
    sims: [...new Set(scoped.map((item) => item.sim).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru")),
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
  };
  if (query.brand) items = items.filter((item) => item.brand === query.brand);

  if (query.color) items = items.filter((item) => item.color === query.color);
  if (query.storage) items = items.filter((item) => item.storage === query.storage);
  if (query.sim) items = items.filter((item) => item.sim === query.sim);
  if (query.q) {
    const terms = String(query.q).trim().toLowerCase().split(/\s+/);
    items = items.filter(item => {
      const haystack = `${item.title} ${item.category} ${item.brand} ${item.color} ${item.storage} ${item.sim}`.toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
  }
  if (query.minPrice) items = items.filter((item) => item.retailPrice && item.retailPrice >= Number(query.minPrice));
  if (query.maxPrice) items = items.filter((item) => item.retailPrice && item.retailPrice <= Number(query.maxPrice));
  const stockCounts={all:items.length,kaluga:0,supplier:0,preorder:0,ask:0};
  for (const p of items) if (Object.hasOwn(stockCounts,p.stock) && p.stock!=="all") stockCounts[p.stock]++;
  if (query.stock) items=items.filter(item=>item.stock===query.stock);
  items.sort((a, b) => catalogRank(a.category) - catalogRank(b.category) || (STOCK_ORDER[a.stock] || 9) - (STOCK_ORDER[b.stock] || 9) || String(a.title).localeCompare(b.title, "ru"));
  if (query.sort === "low" || query.sort === "high") {
    const sign = query.sort === "low" ? 1 : -1;
    items.sort((a,b) => Number(a.askPrice) - Number(b.askPrice) || sign * (a.retailPrice - b.retailPrice));
  }
  if (query.sort === "stock") items.sort((a,b) => Number(a.askPrice) - Number(b.askPrice) || (STOCK_ORDER[a.stock] || 9) - (STOCK_ORDER[b.stock] || 9));
  if (query.priced === "1") items = items.filter(p => !p.askPrice && p.retailPrice > 0);
  const offset = Math.max(0, Math.floor(Number(query.offset) || 0));
  const limit = Math.max(1, Math.min(500, Math.floor(Number(query.limit) || 200)));
  const categories = RETAIL_CATEGORIES.map((cat) => {
    const inCat = Object.values(retail.products).filter((item) => item.category === cat.id && item.stock !== "unavailable" && item.stock !== "sold");
    const pictured = inCat.find((item) => item.photoSource || item.photos?.length);
    return {
      ...cat,
      count: inCat.length,
      cover: categoryCoverPath(cat.id, pictured?.id || ""),
    };
  }).filter((cat) => cat.count > 0);
  return {
    ok: true,
    city: "Калуга",
    stale: items.some((item) => item.stale),
    latestAt: retail.suppliers.danel.lastUpdate,
    categories,
    brands: facets.brands,
    facets,
    stockCounts,
    total: items.length,
    priced: items.filter(p => !p.askPrice && p.retailPrice > 0).length,
    expired: items.filter(p => p.stale).length,
    items: allRows ? items : query.spread ? catalogPage(items, limit) : items.slice(offset, offset + limit),
  };
}

const shopCode = qrMatrix("https://max.ru/id402810962699_bot?startapp=shop");
const channelCode = qrMatrix("https://max.ru/id402810962699_biz");
// Source prices are returned only to an authenticated owner. No raw import rows are exported.
export function priceRows(state, query = {}, owner = false) {
  const { items, latestAt, categories } = listRetailCatalog(state, query, true);
  const rows = [];
  for (const p of items) {
    const value = owner ? state.retail.products[p.id].supplierPrice : p.retailPrice;
    if (p.stale || p.askPrice || !Number.isSafeInteger(value) || value <= 0) continue;
    rows.push({ id: p.id, title: p.title, category: p.category, sim: p.sim, storage: p.storage, brand:p.brand, color:p.color,
      stock: p.stock, label: p.stockLabel, base: value, validUntil: p.validUntil, updatedAt: p.updatedAt });
  }
  return { ok: true, rows, latestAt, total: items.length, excluded: items.length - rows.length,
    shopCode, channelCode, basis: owner ? "purchase" : "retail", categories: categories.map(({ id, title }) => ({ id, title })) };
}

export function retailHome(state) {
  const catalog = listRetailCatalog(state, { limit: 24, sort: "high" });
  const inStock = listRetailCatalog(state, { stock: "supplier", limit: 12 });
  return {
    ok: true,
    city: "Калуга",
    stale: catalog.stale,
    latestAt: catalog.latestAt,
    categories: catalog.categories,
    newest: catalog.items.slice(0, 12),
    inStock: inStock.items,
    total: catalog.total,
  };
}

export function createRetailOrder(state, input = {}, now = Date.now(), buyer = null) {
  const retail = ensureRetailState(state);
  const product = retail.products[input.productId];
  if (!product) return fail("not_found", "Товар не найден.");
  if (!input.consent) return fail("consent", "Нужно согласие на обработку персональных данных.");
  const name = String(input.name || "").trim();
  const phone = String(input.phone || "").trim();
  if (!name || !phone) return fail("contacts", "Укажите имя и телефон.");
  const pub = publicRetailProduct(retail, product, now);
  if (!pub) return fail("unavailable", "Товар сейчас недоступен.");
  if (Object.hasOwn(input, "expectedPrice") && input.expectedPrice !== pub.retailPrice) {
    return fail("price_changed", "Цена изменилась. Откройте карточку ещё раз и проверьте новую цену.");
  }
  if ((pub.stale || pub.askPrice) && !input.acceptPriceCheck) {
    return fail("stale_price", "Цена устарела. Оформление возможно только как заявка на повторную проверку наличия и стоимости.");
  }
  const phoneKey = phone.replace(/\D/g, "");
  retail.customers[phoneKey] = { name, phone, city: input.city || "Калуга", updatedAt: nowIso(now) };
  state.seq.retailOrder = (state.seq.retailOrder || 1000) + 1;
  const order = {
    id: makeId("ord"),
    number: `R-${state.seq.retailOrder}`,
    productId: product.id,
    title: product.title,
    storage: product.storage,
    color: product.color,
    sim: product.sim,
    qty: Number(input.qty || 1),
    name,
    phone,
    city: input.city || "Калуга",
    fulfillment: input.fulfillment || "pickup",
    comment: String(input.comment || "").slice(0, 400),
    status: "new",
    supplierPriceAtOrder: product.supplierPrice,
    retailPriceAtOrder: pub.retailPrice,
    markupAtOrder: pub.retailPrice == null ? null : DEFAULT_MARKUP,
    source: product.source,
    priceUpdatedAt: product.updatedAt,
    stalePrice: Boolean(pub.stale || pub.askPrice),
    buyerUserId: buyer?.id || "",
    history: [{ at: nowIso(now), status: "new" }],
    createdAt: nowIso(now),
  };
  retail.orders[order.id] = order;
  if (buyer?.id) notify(state, buyer.id, "retail_order", `Заказ ${order.number} принят: ${order.title}. Цена ${order.retailPriceAtOrder || "уточняется"} ₽.`);
  return { ok: true, order: publicOrder(order), savedCustomer: retail.customers[phoneKey] };
}

export function publicOrder(order) {
  return {
    id: order.id,
    number: order.number,
    title: order.title,
    storage: order.storage,
    color: order.color,
    sim: order.sim,
    qty: order.qty,
    city: order.city,
    fulfillment: order.fulfillment,
    status: order.status,
    retailPrice: order.retailPriceAtOrder,
    stalePrice: order.stalePrice,
    createdAt: order.createdAt,
  };
}

export function ownerOrder(order, product) {
  return {
    ...order,
    supplierPrice: order.supplierPriceAtOrder,
    margin: order.retailPriceAtOrder && order.supplierPriceAtOrder ? order.retailPriceAtOrder - order.supplierPriceAtOrder : null,
    supplier: product?.source || order.source,
    stock: product?.stock || "",
  };
}

export function updateRetailOrder(state, orderId, status, now = Date.now()) {
  const retail = ensureRetailState(state);
  const order = retail.orders[orderId];
  if (!order) return fail("not_found", "Заказ не найден.");
  const product = retail.products[order.productId];
  if (["pending","review","partial"].includes(order.yapayStatus)) return fail("payment","Сначала дождитесь сверки оплаты заказа.");
  if (order.yapayStatus==="paid" && (status!=="issued" || order.status==="issued"))
    return fail("payment","Заказ уже оплачен. Сначала сверьте выдачу или возврат.");
  if (order.yapayStatus==="refunded" && status==="issued")return fail("refund","По заказу оформлен возврат.");
  if (status==="issued") {
    const held=Object.values(retail.orders).filter(x=>x.id!==order.id&&x.productId===order.productId&&x.status!=="issued"&&["pending","review","paid","partial"].includes(x.yapayStatus)).length;
    if(held && (!Number.isSafeInteger(order.qty)||order.qty<1||!(product?.kalugaQty>=held+order.qty)))return fail("reserved","Остаток зарезервирован для другого заказа.");
  }
  if (status === "confirmed" && product && product.supplierPrice !== order.supplierPriceAtOrder) {
    return fail("price_changed", "Закупочная цена изменилась. Нужно согласие покупателя, цена заказа сама не меняется.");
  }
  order.status = status;
  order.history.push({ at: nowIso(now), status });
  if (order.buyerUserId) {
    notify(state, order.buyerUserId, "retail_status", `Заказ ${order.number}: ${order.title}. Статус: ${status}. Цена заказа не меняется без вашего согласия.`);
  }
  if (status === "issued" && product?.kalugaQty > 0) {
    product.kalugaQty -= order.qty;
    if (product.kalugaQty <= 0) product.stock = product.stock === "kaluga" ? "sold" : product.stock;
  }
  return { ok: true, order: ownerOrder(order, product) };
}

export function findRetailOrder(state, orderId) {
  const retail = ensureRetailState(state);
  const order = retail.orders[orderId];
  if (!order) return fail("not_found", "Заказ не найден.");
  return { ok: true, order: publicOrder(order) };
}

export function retailOwnerDashboard(state, now = Date.now()) {
  const retail = ensureRetailState(state);
  const orders = Object.values(retail.orders);
  const today = orders.filter((item) => Date.parse(item.createdAt) > now - 86400000);
  const issued = orders.filter((item) => item.status === "issued");
  const since = new Date(now + 10800000 - 29*86400000).toISOString().slice(0,10);
  const recent = Object.entries(retail.channelStats || {}).filter(([day])=>day>=since).map(([,counts])=>counts);
  return {
    ok: true,
    ordersToday: today.length,
    salesToday: today.filter((item) => item.status === "issued").length,
    revenue: issued.reduce((sum, item) => sum + (item.retailPriceAtOrder || 0), 0),
    purchaseCost: issued.reduce((sum, item) => sum + (item.supplierPriceAtOrder || 0), 0),
    margin: issued.reduce((sum, item) => sum + ((item.retailPriceAtOrder || 0) - (item.supplierPriceAtOrder || 0)), 0),
    pending: orders.filter((item) => !["issued", "cancelled", "returned"].includes(item.status)).length,
    catalog: Object.values(retail.products).filter((item) => item.stock !== "unavailable" && item.stock !== "sold").length,
    suppliers: Object.values(retail.suppliers),
    channelClicks: recent.reduce((sum, day) => sum + Object.values(day).reduce((a,b) => a+b, 0), 0),
    channelSources: recent.reduce((counts, day) => {
      for (const [source, clicks] of Object.entries(day)) counts[source] = (counts[source] || 0) + clicks;
      return counts;
    }, {}),
    lastPriceUpdate: retail.suppliers.danel.lastUpdate,
    monitor: retail.monitor || null,
    feed: retail.feed || null,
    expired: Object.values(retail.products).filter(p => !["sold","unavailable"].includes(p.stock) && stale(retail, p, now)).length,
    settings: retail.settings,
    orders: orders.slice(0, 50).map((item) => ownerOrder(item, retail.products[item.productId])),
    importReports: retail.importReports,
    priceHistory: retail.priceHistory.slice(0, 40),
    stale: Object.values(retail.products).some((item) => stale(retail, item, now)),
  };
}

export function notifyOwnerRetailOrder(state, order) {
  const ownerId = Number(state.settings.superOwnerMaxUserId || 0);
  if (!ownerId) return { ok: false, error: "owner_chat_missing" };
  const product = state.retail?.products?.[order.productId];
  const text = [
    `Новый розничный заказ ${order.number}`,
    `${order.name} · ${order.phone} · ${order.city}`,
    `${order.title}`,
    `Память: ${order.storage || "—"} · цвет: ${order.color || "—"} · SIM: ${order.sim || "—"}`,
    `Количество: ${order.qty}`,
    `Розница: ${order.retailPriceAtOrder || "уточнить"} ₽`,
    `Закупка: ${order.supplierPriceAtOrder || "уточнить"} ₽`,
    `Маржа: ${order.retailPriceAtOrder && order.supplierPriceAtOrder ? order.retailPriceAtOrder - order.supplierPriceAtOrder : "уточнить"} ₽`,
    `Наличие: ${product?.stock || ""}`,
    `Время: ${order.createdAt}`,
  ].join("\n");
  const queued = notifyOwner(state, "retail_order", text);
  return { ok: Boolean(queued), queued: Boolean(queued) };
}

export { repriceCatalog };
