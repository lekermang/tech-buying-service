import { appendLedger, readLedger } from "../../atlas/src/ledger.mjs";

const DAILY_CAP_RUB = Number(process.env.ATOM_TELEGRAM_DAILY_CAP_RUB || 300);

export function estimateModelCostRub(model, { promptTokens = 800, completionTokens = 400 } = {}) {
  const prompt = Number(model?.promptPerMillionRub) || 0;
  const completion = Number(model?.completionPerMillionRub) || 0;
  if (!prompt && !completion) return null;
  return Math.round(((promptTokens * prompt + completionTokens * completion) / 1_000_000) * 10000) / 10000;
}

export async function canSpend({ spendFile, estimatedRub }) {
  const spent = await spentToday({ spendFile });
  const next = spent + (Number(estimatedRub) || 0);
  if (next > DAILY_CAP_RUB) {
    return { ok: false, code: "daily_cap", spentRub: spent, capRub: DAILY_CAP_RUB };
  }
  return { ok: true, spentRub: spent, capRub: DAILY_CAP_RUB };
}

export async function recordSpend({ spendFile, accountId, modelId, estimatedRub, actualRub, jobId }) {
  const row = {
    at: new Date().toISOString(),
    accountId,
    modelId,
    jobId: jobId || null,
    estimatedRub: Number(estimatedRub) || 0,
    actualRub: actualRub == null ? null : Number(actualRub),
    userDebitRub: 0,
  };
  await appendLedger(spendFile, row);
  return { ok: true, row };
}

export async function spentToday({ spendFile, now = new Date() }) {
  const rows = await readLedger(spendFile);
  const day = now.toISOString().slice(0, 10);
  return rows
    .filter((row) => String(row.at || "").startsWith(day))
    .reduce((sum, row) => sum + (Number(row.actualRub ?? row.estimatedRub) || 0), 0);
}

export function dailyCapRub() {
  return DAILY_CAP_RUB;
}
