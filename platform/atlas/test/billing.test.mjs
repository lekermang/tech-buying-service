import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { accountBalance, postEntry } from "../src/billing.mjs";

test("баланс новой платформы не уходит в минус и не пишет кассу магазина", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-billing-"));
  const ledgerFile = path.join(dir, "billing.json");
  const accountId = "owner-account";
  const empty = await postEntry({ ledgerFile, accountId, amountRub: 100, kind: "debit", reason: "оценка задачи" });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, "insufficient");

  const credit = await postEntry({ ledgerFile, accountId, amountRub: 1000, kind: "credit", reason: "пополнение платформы" });
  assert.equal(credit.ok, true);
  assert.equal(credit.entry.shopPayment, false);
  const debit = await postEntry({ ledgerFile, accountId, amountRub: 19.86, kind: "debit", reason: "оценка Opus" });
  assert.equal(debit.ok, true);
  const balance = await accountBalance(ledgerFile, accountId);
  assert.equal(balance.balanceRub, 980.14);
  assert.equal(balance.shopPayment, false);
  const raw = await fs.readFile(ledgerFile, "utf8");
  assert.equal(raw.includes("yookassa"), false);
});
