import assert from "node:assert/strict";
import test from "node:test";
import { emptyState } from "../src/store.mjs";
import { registerUser, reserveListing, markSold, restoreListing } from "../src/market.mjs";
import { applyStockSnapshot, normalizeStockItem } from "../src/livesync.mjs";
import { applyCatalogSync, ensureOfficialShop, syncSkupka24 } from "../src/sync.mjs";
import { parseCommerceMl, parseGenericPayload } from "../src/connectors.mjs";
import { sanitizeCatalogItem, fetchSkupka24Stock } from "../src/skupka24.mjs";
import { searchListings } from "../src/market.mjs";

function shopState() {
  const state = emptyState();
  const shop = registerUser(state, { name: "Витрина", role: "retail", city: "Калуга", categories: ["apple"] });
  shop.user.trialUntil = new Date(Date.now() + 86400000).toISOString();
  return { state, user: shop.user, shop: shop.shop };
}

test("поступление публикует карточку по внутреннему id и не сохраняет IMEI и закупку", () => {
  const { state, user, shop } = shopState();
  const item = normalizeStockItem({
    id: "sku-1",
    title: "iPhone 15 128",
    price: 70000,
    qty: 1,
    imei: "123456789012345",
    buy_price: 50000,
    wholesale_price: 51000,
  });
  assert.equal(item.externalId, "sku-1");
  assert.equal(JSON.stringify(item).includes("123456789012345"), false);
  assert.equal(JSON.stringify(item).includes("50000"), false);
  const result = applyStockSnapshot(state, { shopId: shop.id, ownerId: user.id, source: "json", items: [item] });
  assert.equal(result.created, 1);
  const listing = Object.values(state.listings)[0];
  assert.equal(listing.externalId, "sku-1");
  assert.equal(listing.price, 70000);
  assert.equal(JSON.stringify(listing).includes("imei"), false);
  const again = applyStockSnapshot(state, { shopId: shop.id, ownerId: user.id, source: "json", items: [item] });
  assert.equal(again.created, 0);
  assert.equal(Object.keys(state.listings).length, 1);
});

test("изменение цены, нулевой остаток, возврат и бронь", () => {
  const { state, user, shop } = shopState();
  applyStockSnapshot(state, {
    shopId: shop.id,
    ownerId: user.id,
    source: "json",
    items: [{ id: "sku-2", title: "Samsung A54", price: 20000, qty: 2 }],
  });
  const listing = Object.values(state.listings)[0];
  applyStockSnapshot(state, {
    shopId: shop.id,
    ownerId: user.id,
    source: "json",
    items: [{ id: "sku-2", title: "Samsung A54", price: 18500, qty: 2 }],
  });
  assert.equal(state.listings[listing.id].price, 18500);
  const buyer = registerUser(state, { name: "Скупка", role: "buyer_shop", city: "Калуга" });
  const reserved = reserveListing(state, buyer.user, listing.id);
  assert.equal(reserved.ok, true);
  const second = registerUser(state, { name: "Перекуп", role: "reseller", city: "Калуга" });
  const taken = reserveListing(state, second.user, listing.id);
  assert.equal(taken.ok, false);
  applyStockSnapshot(state, {
    shopId: shop.id,
    ownerId: user.id,
    source: "json",
    items: [{ id: "sku-2", title: "Samsung A54", price: 18500, qty: 0 }],
  });
  assert.equal(state.listings[listing.id].status, "reserved");
  assert.equal(state.syncLog.some((item) => item.action === "reserve_conflict"), true);
  applyStockSnapshot(state, {
    shopId: shop.id,
    ownerId: user.id,
    source: "json",
    items: [],
    mode: "full",
  });
  const free = Object.values(state.listings)[0];
  free.status = "exchange";
  free.reservedBy = null;
  applyStockSnapshot(state, {
    shopId: shop.id,
    ownerId: user.id,
    source: "json",
    items: [{ id: "sku-2", title: "Samsung A54", price: 18500, qty: 0 }],
  });
  assert.equal(state.listings[listing.id].status, "hidden");
  assert.equal(searchListings(state, {}).some((item) => item.id === listing.id), false);
  applyStockSnapshot(state, {
    shopId: shop.id,
    ownerId: user.id,
    source: "json",
    items: [{ id: "sku-2", title: "Samsung A54", price: 18500, qty: 1 }],
  });
  assert.equal(state.listings[listing.id].status, "exchange");
  const sold = markSold(state, user, listing.id);
  assert.equal(sold.ok, true);
  assert.equal(state.listings[listing.id].status, "sold");
  const restored = restoreListing(state, user, listing.id);
  assert.equal(restored.ok, true);
  assert.equal(state.listings[listing.id].status, "exchange");
});

test("CommerceML и JSON отбрасывают закрытые поля", () => {
  const xml = `<?xml version="1.0"?><КоммерческаяИнформация>
    <Каталог><Товары><Товар><Ид>guid-1</Ид><Наименование>AirPods Pro</Наименование></Товар></Товары></Каталог>
    <ПакетПредложений><Предложения><Предложение><Ид>guid-1</Ид><Наименование>AirPods Pro</Наименование><Цены><Цена><ЦенаЗаЕдиницу>19990</ЦенаЗаЕдиницу></Цена></Цены><Количество>3</Количество></Предложение></Предложения></ПакетПредложений>
  </КоммерческаяИнформация>`;
  const items = parseCommerceMl(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].externalId, "guid-1");
  assert.equal(items[0].price, 19990);
  assert.equal(items[0].qty, 3);
  const json = parseGenericPayload({
    format: "json",
    text: JSON.stringify([{ id: "a1", title: "Кабель", price: 500, qty: 4, imei: "999", buy_price: 100 }]),
  });
  assert.equal(json[0].externalId, "a1");
  assert.equal(JSON.stringify(json).includes("imei"), false);
});

test("официальная витрина Скупка24 создаётся без закупочных цен", () => {
  const state = emptyState();
  const official = ensureOfficialShop(state);
  assert.equal(official.shop.slug, "skupka24");
  const clean = sanitizeCatalogItem({ id: 593, brand: "Apple", model: "Кабель Type-C - Type-C", category: "AirPods", availability: "in_stock", price: 1700, wholesale_price: 900 }, 2000);
  assert.equal(clean.price, 3700);
  assert.equal(clean.wholesale_price, undefined);
  const synced = applyCatalogSync(state, [clean]);
  assert.equal(synced.created, 1);
  const listing = Object.values(state.listings)[0];
  assert.equal(listing.official, true);
  assert.equal(listing.wholesale_price, undefined);
  assert.equal(Object.hasOwn(listing, "wholesale_price"), false);
});

test("импорт публичных остатков Скупка24 без внешних запросов", async (t) => {
  const items = Array.from({length: 120}, (_, i) => ({
    id: i+1, brand: "Apple", model: "Кабель Type-C " + i, category: "AirPods",
    price: 1700+i, wholesale_price: 900, availability: "in_stock",
  }));
  const requests = [];
  t.mock.method(globalThis,"fetch", async url => {
    requests.push(new URL(url).search);
    return Response.json(requests.length === 1 ? {items, markup:2000} : {items:[]});
  });
  const payload = await fetchSkupka24Stock();
  assert.equal(payload.ok, true);
  assert.deepEqual(requests,["?availability=in_stock&limit=500","?status=available&limit=200"]);
  assert.equal(payload.items.length,120);
  assert.equal(payload.items[0].price,3700);
  assert.equal(payload.items.every((item) => item.price > 0 && item.externalId && !item.wholesale_price), true);
  const state = emptyState();
  const synced = await syncSkupka24(state, async () => payload);
  assert.equal(synced.ok, true);
  assert.equal(synced.total >= 100, true);
  assert.equal(Object.values(state.listings).filter((item) => item.status === "exchange").length >= 100, true);
});
