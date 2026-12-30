import fs from "node:fs/promises";
import path from "node:path";
import { readLedger } from "./ledger.mjs";

export const plans = Object.freeze(["FREE", "START", "PLUS", "PRO"]);

export function draftPlans() {
  return plans.slice();
}

export async function openCabinet({ cabinetsFile, accountId }) {
  const id = normalizeAccountId(accountId);
  if (!id) return { ok: false, code: "bad_account" };
  if (!validFile(cabinetsFile)) return { ok: false, code: "bad_cabinet_file" };
  const rows = await readLedger(cabinetsFile);
  const existing = rows.find((row) => row.accountId === id);
  if (existing) return { ok: true, cabinet: publicCabinet(existing) };
  const cabinet = {
    accountId: id,
    planId: "FREE",
    status: "draft",
    balanceRub: 0,
    shopPayment: false,
    ledger: [],
    history: [{ at: new Date().toISOString(), planId: "FREE" }],
  };
  rows.push(cabinet);
  await writeCabinets(cabinetsFile, rows);
  return { ok: true, cabinet: publicCabinet(cabinet) };
}

export async function assignPlan({ cabinetsFile, accountId, planId }) {
  if (!plans.includes(planId)) return { ok: false, code: "unknown_plan" };
  const opened = await openCabinet({ cabinetsFile, accountId });
  if (!opened.ok) return opened;
  const rows = await readLedger(cabinetsFile);
  const cabinet = rows.find((row) => row.accountId === opened.cabinet.accountId);
  const change = {
    at: new Date().toISOString(),
    accountId: cabinet.accountId,
    fromPlanId: cabinet.planId,
    toPlanId: planId,
    status: "draft",
  };
  cabinet.planId = planId;
  cabinet.status = "draft";
  cabinet.ledger = [...(cabinet.ledger ?? []), change];
  cabinet.history = [...(cabinet.history ?? []), { at: change.at, planId }];
  await writeCabinets(cabinetsFile, rows);
  return { ok: true, cabinet: publicCabinet(cabinet), change };
}

export async function cabinetView({ cabinetsFile, accountId }) {
  const opened = await openCabinet({ cabinetsFile, accountId });
  if (!opened.ok) return opened;
  return {
    ok: true,
    accountId: opened.cabinet.accountId,
    planId: opened.cabinet.planId,
    plan: opened.cabinet.planId,
    status: opened.cabinet.status,
    balanceRub: opened.cabinet.balanceRub ?? 0,
    balance: opened.cabinet.balanceRub ?? 0,
    shopPayment: false,
    tariffFinal: false,
  };
}

function publicCabinet(cabinet) {
  return {
    accountId: cabinet.accountId,
    planId: cabinet.planId,
    status: cabinet.status,
    balanceRub: cabinet.balanceRub ?? 0,
    shopPayment: false,
    ledger: (cabinet.ledger ?? []).map((row) => ({ ...row })),
    history: (cabinet.history ?? []).map((row) => ({ ...row })),
  };
}

function normalizeAccountId(accountId) {
  if (typeof accountId !== "string") return "";
  const value = accountId.trim();
  return value.length >= 1 && value.length <= 128 ? value : "";
}

function validFile(file) {
  return typeof file === "string" && file.trim().toLowerCase().endsWith(".json");
}

async function writeCabinets(file, rows) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
}
