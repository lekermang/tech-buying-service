import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createMarketServer } from "../src/server.mjs";

const PIXEL = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

async function withServer(fn) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "market-pro-premium-"));
  const server = createMarketServer({ dataDir, ownerToken: "owner-test", publicBaseUrl: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const json = (pathName, options = {}) => fetch(`${base}${pathName}`, {
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    ...options,
  }).then((r) => r.json());
  try {
    await fn({ base, json });
  } finally {
    server.close();
  }
}

test("гость видит понятный вход, карточку продажи и пустую биржу с действием", async () => {
  await withServer(async ({ base }) => {
    const html = await fetch(`${base}/`).then((r) => r.text());
    const js = await fetch(`${base}/app.js`).then((r) => r.text());
    assert.match(html, /app\.js\?v=\d+\.\d+\.\d+/);
    assert.match(js, /state\.view = "home"/);
    assert.match(js, /state\.view === "home"/);
    assert.match(js, /Оптовых партий пока нет/);
    assert.match(js, /rememberRegForm/);
    assert.match(js, /refreshDraftPreview/);
    assert.match(js, /Продать технику или найти свою/);
    assert.match(js, /function guestGateView/);
    assert.match(js, /state\.view === "add"/);
    assert.match(js, /state\.entry = "seller"/);
    assert.match(js, /Так увидят покупатели/);
    assert.match(js, /Биржа только открывается/);
    assert.match(js, /Выложить первую вещь/);
    assert.match(js, /join === "market"/);
    assert.match(js, /state\.view = "buy"/);
    assert.equal(js.includes("Что вы хотите сделать"), false);
    assert.equal(js.includes("alert(result.message || \"Ошибка регистрации\")"), false);
  });
});

test("MAX запрашивает актуальный HTML при повторном открытии и видит версию клиента", async () => {
  await withServer(async ({ base }) => {
    for (const route of ["/", "/?WebAppStartParam=shop", "/index.html", "/owner", "/staff"]) {
      for (const method of ["GET", "HEAD"]) {
        const page = await fetch(base + route, { method });
        assert.equal(page.status, 200);
        assert.equal(page.headers.get("cache-control"), "no-store");
        if (route === "/" && method === "GET") {
          const html = await page.text();
          const src = html.match(/src="(\/app\.js\?v=[\d.]+)"/)?.[1];
          assert.ok(src);
          const script = await fetch(base + src);
          assert.equal(script.status, 200);
          assert.match(await script.text(), /esc\(uiVersion\)/);
        } else await page.body?.cancel();
      }
    }
    const mp3 = await fetch(base + "/assets/vitrina-market.mp3", { method: "HEAD" });
    assert.match(mp3.headers.get("cache-control"), /max-age=/);
  });
});

test("стили и скрипты не расходуют лимит API при повторном входе в MAX", async () => {
  await withServer(async ({ base }) => {
    const status = async path => {
      const response = await fetch(base + path);
      await response.arrayBuffer();
      return response.status;
    };
    assert.equal(await status("/app.css"), 200);
    for (let i = 0; i < 180; i++) assert.equal(await status("/api/meta"), 200);
    assert.equal(await status("/api/meta"), 429);
    assert.equal(await status("/app.js?v=0.9.31"), 200);
    assert.equal(await status("/api/meta"), 429);
  });
});

test("опубликованная карточка появляется на бирже без телефона продавца", async () => {
  await withServer(async ({ json }) => {
    const empty = await json("/api/exchange");
    assert.equal((empty.listings || []).length, 0);

    const seller = await json("/api/register", {
      method: "POST",
      body: JSON.stringify({ accountType: "seller", role: "private", name: "Анна", city: "Калуга", contacts: "79001112233" }),
    });
    assert.equal(seller.ok, true);

    const draft = await json("/api/draft", {
      method: "POST",
      headers: { authorization: `Bearer ${seller.sessionId}` },
      body: JSON.stringify({
        text: "iPhone 15 Pro 256 ГБ, Калуга",
        condition: "хорошее",
        defects: "дефектов нет",
        kit: "полный комплект",
        price: 72000,
        single: true,
        photos: [PIXEL],
      }),
    });
    assert.equal(draft.ok, true, draft.message);
    const published = await json("/api/publish", {
      method: "POST",
      headers: { authorization: `Bearer ${seller.sessionId}` },
      body: JSON.stringify({ draftIds: draft.drafts.map((item) => item.id), priorityBuyout: false }),
    });
    assert.equal(published.ok, true, published.message);

    const exchange = await json("/api/exchange");
    assert.equal(exchange.listings.length, 1);
    assert.equal(exchange.listings[0].price, 72000);
    assert.equal(exchange.listings[0].phoneHidden, true);
    assert.equal(String(exchange.listings[0].phone || "").includes("79001112233"), false);

    const card = await json(`/api/listing/${exchange.listings[0].id}`);
    assert.equal(card.ok, true);
    assert.equal(card.listing.phoneHidden, true);
    assert.equal(String(card.listing.phone || "").includes("79001112233"), false);
  });
});

test("регистрация без имени и города отклоняется", async () => {
  await withServer(async ({ json }) => {
    const missing = await json("/api/register", {
      method: "POST",
      body: JSON.stringify({ accountType: "seller", role: "private", name: "", city: "" }),
    });
    assert.equal(missing.ok, false);
  });
});
