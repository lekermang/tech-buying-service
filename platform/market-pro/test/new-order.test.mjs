import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { homeBoard } from "../src/board.mjs";
import { applyRetailImport, priceRows } from "../src/retail.mjs";
import { createMarketServer } from "../src/server.mjs";
import { emptyState, saveState } from "../src/store.mjs";

test("Новая техника · сначала дорогие на всём наборе до разбивки на страницы, без цены в конце", async t => {
  const state = emptyState();
  const updatedAt = new Date().toISOString();
  const rows = Array.from({length: 27}, (_, i) => ({
    title: "Тест " + i, model: "model " + i, category: "ipad",
    supplierPrice: 20000 + i, stock: i % 2 ? "preorder" : "supplier", updatedAt
  }));
  rows.push({title:"Уточнить", model:"ask", category:"ipad", supplierPrice:null, askPrice:true, stock:"supplier", updatedAt});
  applyRetailImport(state, rows, {latestAt: updatedAt});
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "market-order-"));
  t.after(() => rm(dataDir, {recursive:true, force:true}));
  await saveState(dataDir, state);
  const srv = createMarketServer({ dataDir, ownerToken:"test-only", botToken:"", webhookSecret:"",
    requireMaxAuth:false, enableLiveSync:false, feedUrl:"", publicBaseUrl:"" });
  await new Promise(resolve => srv.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => srv.close(resolve)));
  const get = async route => {
    const response = await fetch("http://127.0.0.1:" + srv.address().port + "/api/retail/" + route);
    assert.equal(response.status, 200);
    return response.json();
  };
  const page = await get("catalog?limit=24");
  const next = await get("catalog?limit=24&offset=24");
  const all = page.items.concat(next.items);
  assert.equal(page.items.length, 24);
  assert.equal(new Set(all.map(item => item.id)).size, 28);
  assert.equal(all.at(-1).askPrice, true);
  assert.deepEqual(all.slice(0, -1).map(item => item.retailPrice), rows.slice(0,-1).reverse().map(item => item.supplierPrice + 3000));
  assert.deepEqual((await get("home")).newest.map(item => item.id), all.slice(0, 12).map(item => item.id));
  assert.equal((await get("catalog?sort=low&category=ipad")).items[0].retailPrice, 23000);
  assert.equal((await get("catalog?sort=stock")).items[0].stock, "supplier");
  const prices = data => data.rows.map(({id, base}) => [id, base]);
  assert.deepEqual(prices(await get("prices")), prices(priceRows(state)));
});

test("Свежие объявления · одновременно загруженные новые устройства по цене, чужие позиции и даты сохранены", () => {
  const state = emptyState();
  const add = (id, price, attrs = {}) => {
    state.listings[id] = { id, title:id, price, condition:"новое, в наличии", status:"exchange",
      official:true, createdAt:"2026-12-31T12:00:00Z", ...attrs };
  };
  add("later", 200, {createdAt:"2026-12-31T12:01:00Z"});
  add("cable", 3000);
  add("used", 500000, {condition:"как новое"});
  add("seller", 400, {official:false});
  for (let i=0; i<10; i++) add("phone"+i, 90000+i);
  add("older", 600000, {createdAt:"2026-12-31T11:00:00Z"});
  const result = homeBoard(state);
  assert.deepEqual(result.newest.map(x=>x.id), ["later","phone9","used","seller","phone8","phone7","phone6","phone5"]);
  assert.deepEqual(result.recommended.slice(0, 2).map(x=>x.id), ["later","cable"]);
  assert.equal(state.listings.cable.price, 3000);
});
