import { randomBytes } from "node:crypto";
import { appendLedger, readLedger } from "./ledger.mjs";

export async function postEntry({ ledgerFile, accountId, amountRub, kind, reason }) {
  if (typeof accountId !== "string" || accountId.length < 8) return { ok: false, code: "bad_account" };
  if (kind !== "credit" && kind !== "debit") return { ok: false, code: "bad_kind" };
  if (!Number.isFinite(amountRub) || amountRub <= 0 || amountRub > 1_000_000) return { ok: false, code: "bad_amount" };
  if (typeof reason !== "string" || reason.trim().length < 4 || reason.length > 200) return { ok: false, code: "bad_reason" };
  const rows = await readLedger(ledgerFile);
  const balance = balanceOf(rows, accountId);
  const signed = kind === "credit" ? amountRub : -amountRub;
  const next = round(balance + signed);
  if (next < 0) return { ok: false, code: "insufficient", balance };
  const entry = {
    id: randomBytes(16).toString("hex"),
    at: new Date().toISOString(),
    accountId,
    kind,
    amountRub: round(amountRub),
    reason: reason.trim(),
    balance: next,
    shopPayment: false,
  };
  await appendLedger(ledgerFile, entry);
  return { ok: true, entry };
}

export async function accountBalance(ledgerFile, accountId) {
  const rows = await readLedger(ledgerFile);
  return { ok: true, accountId, balanceRub: balanceOf(rows, accountId), shopPayment: false };
}

function balanceOf(rows, accountId) {
  return round(
    rows
      .filter((row) => row.accountId === accountId)
      .reduce((sum, row) => sum + (row.kind === "credit" ? row.amountRub : -row.amountRub), 0),
  );
}

function round(value) {
  return Math.round(value * 100) / 100;
}
