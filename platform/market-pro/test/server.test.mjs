import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createMarketServer } from "../src/server.mjs";

test("сервер регистрирует продавца, публикует лот и не считает чек оплатой", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "market-pro-"));
  const server = createMarketServer({ dataDir, ownerToken: "owner-test", publicBaseUrl: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const health = await fetch(`${base}/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.published, false);

    const html = await fetch(`${base}/`).then((r) => r.text());
    assert.match(html, /MARKET PRO/);

    const registered = await fetch(`${base}/api/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Тест Скупка", role: "buyer_shop", city: "Калуга" }),
    }).then((r) => r.json());
    assert.equal(registered.ok, true);

    const draft = await fetch(`${base}/api/draft`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${registered.sessionId}` },
      body: JSON.stringify({ text: "Продам 15 про макс 256, 89 АКБ, 49000" }),
    }).then((r) => r.json());
    assert.equal(draft.ok, true);

    const published = await fetch(`${base}/api/publish`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${registered.sessionId}` },
      body: JSON.stringify({ draftIds: draft.drafts.map((d) => d.id) }),
    }).then((r) => r.json());
    assert.equal(published.listings[0].status, "priority");

    const invoice = await fetch(`${base}/api/invoice`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${registered.sessionId}` },
      body: JSON.stringify({ tariff: "PRO" }),
    }).then((r) => r.json());
    const receipt = await fetch(`${base}/api/receipt`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${registered.sessionId}` },
      body: JSON.stringify({ invoiceId: invoice.invoice.id, receiptText: "операция 777 сумма 500" }),
    }).then((r) => r.json());
    assert.equal(receipt.activated, false);

    const denied = await fetch(`${base}/api/owner/dashboard`).then((r) => r.json());
    assert.equal(denied.ok, false);

    const dash = await fetch(`${base}/api/owner/dashboard`, { headers: { authorization: "Bearer owner-test" } }).then((r) => r.json());
    assert.equal(dash.ok, true);
    assert.equal(dash.priority.length, 1);
  } finally {
    server.close();
  }
});
