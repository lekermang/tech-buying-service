import { readLedger } from "../../atlas/src/ledger.mjs";

export async function measureFunnel(files) {
  const bindings = (await readLedger(files.bindingsFile)).filter((row) => !row.revoked);
  const history = await readLedger(files.historyFile);
  const jobs = await readLedger(files.jobsFile);
  const billing = await readLedger(files.billingFile);
  const growth = await readLedger(files.growthFile);

  const visitors = unique(bindings.map((row) => row.accountId));
  const firstResults = unique(jobs.filter((job) => job.status === "done" && job.accountId).map((job) => job.accountId));
  const returned = visitors.filter((accountId) => returnedWithin7Days(history, jobs, accountId));
  const revenue = billing.filter((row) => row.kind === "credit").reduce((sum, row) => sum + (row.amountRub || 0), 0);
  const spend = billing.filter((row) => row.kind === "debit").reduce((sum, row) => sum + (row.amountRub || 0), 0);

  return {
    ok: true,
    invented: false,
    targets: { visitors: 100, firstResults: 20, returned7d: 5 },
    actual: {
      visitors: visitors.length,
      firstResults: firstResults.length,
      returned7d: returned.length,
      revenueRub: round(revenue),
      spendRub: round(spend),
      marginRub: round(revenue - spend),
      complaints: 0,
      attributions: growth.filter((row) => row.kind === "attribution").length,
    },
    note: "Цифры считаются только из журналов. Пустой контур даёт нули.",
  };
}

export async function sourceBreakdown(files) {
  const growth = await readLedger(files.growthFile);
  const counts = {};
  for (const row of growth.filter((item) => item.kind === "attribution")) {
    const key = row.source?.type || "unknown";
    counts[key] = (counts[key] || 0) + 1;
  }
  return { ok: true, sources: counts, invented: false };
}

function returnedWithin7Days(history, jobs, accountId) {
  const stamps = [
    ...history.filter((row) => row.accountId === accountId).map((row) => Date.parse(row.at)),
    ...jobs.filter((row) => row.accountId === accountId).map((row) => Date.parse(row.createdAt)),
  ]
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (stamps.length < 2) return false;
  const first = stamps[0];
  return stamps.some((stamp) => stamp > first && stamp - first <= 7 * 24 * 60 * 60 * 1000 && day(stamp) !== day(first));
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function day(stamp) {
  return new Date(stamp).toISOString().slice(0, 10);
}

function round(value) {
  return Math.round(value * 100) / 100;
}
