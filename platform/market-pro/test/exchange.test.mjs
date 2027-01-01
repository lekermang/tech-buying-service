import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { emptyState, loadState, saveState } from "../src/store.mjs";
import { settleReferrals, attachReceipt, confirmDrafts, createDraftFromText, createInvoice, registerUser, reviewInvoice } from "../src/market.mjs";
import { offerPrice, fileComplaint } from "../src/ops.mjs";
import { acceptOffer, openListingChat, postChatMessage, sharePhone, visibleListing, searchExchange } from "../src/exchange.mjs";
import { createMarketServer } from "../src/server.mjs";
import { reconcileIncomingPayment } from "../src/bank.mjs";

test("биржа разделяет новые и б/у, не принимает «как новое» и наличие за новый товар", () => {
  const state = emptyState();
  const seller = registerUser(state, { accountType: "seller", name: "Иван", city: "Калуга" });
  const rows = ["новое, в наличии","как новое","новое","Б/у","в наличии","","есть следы","на запчасти","новая батарея","хорошее"];
  rows.forEach((condition, i) => {
    state.listings[i] = { id: String(i), title: "Товар", status: "exchange", inStock: true, ownerId: seller.user.id,
      category: i === 0 ? "apple" : "android", price: 25000+i, condition, createdAt: new Date(i*1000).toISOString(),
      ...(i === 5 ? { source:"skupka24-catalog", externalId:"used:1" } : {}) };
  });
  const ids = query => searchExchange(state,query,null).map(item=>item.id).sort();
  assert.equal(ids({}).length,rows.length);
  assert.deepEqual(ids({condition:"new"}),["0","2"]);
  assert.deepEqual(ids({condition:"used"}),["1","3","5","6","7","9"]);
  assert.deepEqual(ids({condition:"new",category:"apple"}),["0"]);
  assert.deepEqual(ids({condition:"used",minPrice:"25008"}),["9"]);
  assert.equal(searchExchange(state,{condition:"used"},null).every(x=>x.phoneHidden && !x.externalId),true);
});

test("продавец регистрируется бесплатно, профессионал получает пробный PRO один раз", () => {
  const state = emptyState();
  const seller = registerUser(state, { accountType: "seller", name: "Иван", city: "Калуга" });
  const pro = registerUser(state, { accountType: "pro", name: "Скупка", role: "buyer_shop", city: "Калуга", categories: ["apple"] });
  assert.equal(seller.user.accountType, "seller");
  assert.equal(seller.user.trialUntil, null);
  assert.ok(pro.user.trialUntil);
  assert.equal(pro.user.trialUsed, true);
});

test("продавец публикует лот, профессионал предлагает цену, телефон скрыт до согласия", () => {
  const state = emptyState();
  const seller = registerUser(state, { accountType: "seller", name: "Иван", city: "Калуга", contacts: "+79001112233" });
  const pro = registerUser(state, { accountType: "pro", name: "Скупка", role: "reseller", city: "Калуга", categories: ["apple"] });
  const draft = createDraftFromText(state, seller.user, "Продам iPhone 13 128 хорошее 35000", { condition: "хорошее" });
  const published = confirmDrafts(state, seller.user, [draft.drafts[0].id], { priorityBuyout: false });
  assert.equal(published.ok, true);
  const listing = published.listings[0];
  const hidden = visibleListing(state, listing, pro.user);
  assert.equal(hidden.phoneHidden, true);
  assert.equal(hidden.phone, "");
  const offer = offerPrice(state, pro.user, listing.id, 33000);
  assert.equal(offer.ok, true);
  const accepted = acceptOffer(state, seller.user, listing.id, offer.offer.id);
  assert.equal(accepted.ok, true);
  const chat = openListingChat(state, pro.user, listing.id);
  const msg = postChatMessage(state, pro.user, chat.chat.id, "Готов забрать сегодня");
  assert.equal(msg.ok, true);
  sharePhone(state, seller.user, listing.id, pro.user.id);
  const opened = visibleListing(state, state.listings[listing.id], pro.user);
  assert.equal(opened.phoneHidden, false);
});

test("одна жалоба не банит, автосверка банка выключена", () => {
  const state = emptyState();
  const seller = registerUser(state, { accountType: "seller", name: "Иван", city: "Тула" });
  const pro = registerUser(state, { name: "Профи", role: "buyer_shop", city: "Тула" });
  const draft = createDraftFromText(state, seller.user, "Продам кольцо золото хорошее 15000", { condition: "хорошее" });
  const published = confirmDrafts(state, seller.user, [draft.drafts[0].id], { priorityBuyout: false });
  fileComplaint(state, pro.user, { listingId: published.listings[0].id, reason: "похоже на дубль" });
  assert.equal(state.users[seller.user.id].status, "active");
  assert.equal(reconcileIncomingPayment().activated, false);
});

test("реферальная скидка уменьшает следующий счёт и не применяется дважды", () => {
  const state = emptyState();
  const referrer = registerUser(state, { name: "Партнёр", role: "reseller", city: "Калуга", maxUserId:701 });
  const invited = registerUser(state, { name: "Новый", role: "buyer_shop", city: "Тула", maxUserId:702, referralCode: referrer.user.referralCode });
  const invoice = createInvoice(state, invited.user, "PRO");
  assert.ok(attachReceipt(state,invited.user,invoice.invoice.id,"MPREF1234").ok);
  assert.ok(reviewInvoice(state,invoice.invoice.id,"confirm",Date.now()+4*86400000).ok);
  assert.equal(referrer.user.bonusRub,0);
  settleReferrals(state,Date.now()+8*86400000);
  assert.equal(referrer.user.bonusRub,100);
  const next = createInvoice(state, referrer.user, "PRO");
  assert.equal(next.invoice.amountRub, 400);
});

test("после перезапуска сервера объявление и сессия сохраняются", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "market-restart-"));
  const first = createMarketServer({ dataDir, ownerToken: "owner-test" });
  await new Promise((resolve) => first.listen(0, "127.0.0.1", resolve));
  const port1 = first.address().port;
  const registered = await fetch(`http://127.0.0.1:${port1}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ accountType: "seller", name: "Иван", city: "Калуга" }),
  }).then((r) => r.json());
  const draft = await fetch(`http://127.0.0.1:${port1}/api/draft`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${registered.sessionId}` },
    body: JSON.stringify({ text: "Продам iPhone 13 128 35000", condition: "хорошее" }),
  }).then((r) => r.json());
  await fetch(`http://127.0.0.1:${port1}/api/publish`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${registered.sessionId}` },
    body: JSON.stringify({ draftIds: [draft.drafts[0].id], priorityBuyout: false }),
  });
  await new Promise((resolve) => first.close(resolve));
  const second = createMarketServer({ dataDir, ownerToken: "owner-test" });
  await new Promise((resolve) => second.listen(0, "127.0.0.1", resolve));
  const port2 = second.address().port;
  try {
    const me = await fetch(`http://127.0.0.1:${port2}/api/me`, { headers: { authorization: `Bearer ${registered.sessionId}` } }).then((r) => r.json());
    const exchange = await fetch(`http://127.0.0.1:${port2}/api/exchange`).then((r) => r.json());
    assert.equal(me.ok, true);
    assert.equal(exchange.listings.length, 1);
    const persisted = await loadState(dataDir);
    assert.equal(Object.keys(persisted.listings).length, 1);
    await saveState(dataDir, persisted);
  } finally {
    second.close();
  }
});
