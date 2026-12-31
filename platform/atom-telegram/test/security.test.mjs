import assert from "node:assert/strict";
import test from "node:test";
import { signInitData, validateInitData } from "../src/initdata.mjs";
import { verifyWebhookSecret } from "../src/webhook.mjs";
import { rejectPaymentUpdate, starsStatus } from "../src/stars.mjs";
import { redact } from "../src/redact.mjs";

const TOKEN = "123456789:AA-test-token-value-not-real";

test("поддельный initData отклоняется", () => {
  const forged = "auth_date=1700000000&user=%7B%22id%22%3A1%7D&hash=" + "ab".repeat(32);
  const result = validateInitData(forged, TOKEN, { now: 1700000000_000 });
  assert.equal(result.ok, false);
  assert.equal(result.code, "forged_init_data");
});

test("настоящий initData принимается и просроченный отклоняется", () => {
  const initData = signInitData(
    {
      auth_date: "1700000000",
      user: JSON.stringify({ id: 42, first_name: "Test" }),
    },
    TOKEN,
  );
  const ok = validateInitData(initData, TOKEN, { now: 1700000000_000 });
  assert.equal(ok.ok, true);
  assert.equal(ok.user.id, 42);
  const expired = validateInitData(initData, TOKEN, { now: 1700000000_000 + 3 * 60 * 60 * 1000 });
  assert.equal(expired.ok, false);
  assert.equal(expired.code, "expired_init_data");
});

test("webhook secret сравнивается без утечки", () => {
  assert.equal(verifyWebhookSecret("secret-token", "secret-token").ok, true);
  assert.equal(verifyWebhookSecret("wrong", "secret-token").ok, false);
});

test("оплата Stars выключена и не списывает", () => {
  assert.equal(starsStatus().enabled, false);
  const rejected = rejectPaymentUpdate({ pre_checkout_query: { id: "1" } });
  assert.equal(rejected.code, "payments_disabled");
});

test("токены не попадают в безопасный лог", () => {
  const logged = redact({ bot_token: TOKEN, text: "привет" });
  assert.equal(logged.bot_token, "[redacted]");
  assert.equal(logged.text, "привет");
});
