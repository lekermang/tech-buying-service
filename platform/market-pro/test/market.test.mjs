import assert from "node:assert/strict";
import test from "node:test";
import { emptyState } from "../src/store.mjs";
import {
  attachReceipt,
  confirmDrafts,
  createDraftFromText,
  createInvoice,
  expirePriority,
  registerUser,
  reserveListing,
  reviewInvoice,
  searchListings,
} from "../src/market.mjs";

function seller(state, name = "Скупка Центр") {
  return registerUser(state, { name, role: "buyer_shop", city: "Калуга" });
}

test("регистрация создаёт профиль, витрину и пробный PRO", () => {
  const state = emptyState();
  const result = seller(state);
  assert.equal(result.ok, true);
  assert.ok(result.shop.slug);
  assert.ok(result.user.trialUntil);
  assert.equal(result.user.referralCode.startsWith("MP"), true);
});

test("товар сначала на приоритете, затем на бирже", () => {
  const state = emptyState();
  const { user } = seller(state);
  const draft = createDraftFromText(state, user, "Продам 15 про макс 256, 89 АКБ, 49000");
  const published = confirmDrafts(state, user, draft.drafts.map((d) => d.id), { priorityBuyout: true }, Date.now());
  assert.equal(published.listings[0].status, "priority");
  assert.equal(searchListings(state, {}).length, 0);
  expirePriority(state, Date.now() + 301000);
  assert.equal(searchListings(state, { q: "15 Pro Max" }).length, 1);
});

test("чек не активирует подписку, подтверждение владельца активирует", () => {
  const state = emptyState();
  const { user } = seller(state);
  const invoice = createInvoice(state, user, "PRO");
  const receipt = attachReceipt(state, user, invoice.invoice.id, "чек 500 руб операция 123");
  assert.equal(receipt.activated, false);
  assert.equal(state.users[user.id].tariff, "FREE");
  const again = attachReceipt(state, user, invoice.invoice.id, "чек 500 руб операция 123");
  assert.equal(again.ok, true);
  assert.equal(again.activated, false);
  const paid = reviewInvoice(state, invoice.invoice.id, "confirm");
  assert.equal(paid.ok, true);
  assert.equal(state.users[user.id].tariff, "PRO");
  const until = state.users[user.id].tariffUntil;
  const twice = reviewInvoice(state, invoice.invoice.id, "confirm");
  assert.equal(twice.code, "already_paid");
  assert.equal(state.users[user.id].tariffUntil, until);
  const other = createInvoice(state, user, "PRO");
  const dup = attachReceipt(state, user, other.invoice.id, "чек 500 руб операция 123");
  assert.equal(dup.code, "duplicate_receipt");
});

test("повторная бронь чужим пользователем отклоняется", () => {
  const state = emptyState();
  const a = seller(state, "Продавец");
  const b = registerUser(state, { name: "Покупатель", role: "customer", city: "Калуга" });
  const c = registerUser(state, { name: "Второй", role: "reseller", city: "Тула" });
  const draft = createDraftFromText(state, a.user, "Продам iPhone 13 128 35000");
  const published = confirmDrafts(state, a.user, [draft.drafts[0].id], { priorityBuyout: false });
  const first = reserveListing(state, b.user, published.listings[0].id);
  const second = reserveListing(state, c.user, published.listings[0].id);
  assert.equal(first.ok, true);
  assert.equal(second.code, "taken");
});

test("самореферал не записывается", () => {
  const state = emptyState();
  const a = seller(state);
  const again = registerUser(state, { name: "Клон", role: "reseller", referralCode: a.user.referralCode, maxUserId: 15 });
  const self = registerUser(state, { name: "Тот же", role: "reseller", referralCode: again.user.referralCode, maxUserId: 15 });
  assert.equal(self.reused, true);
});
