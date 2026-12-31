import { randomBytes } from "node:crypto";
import { appendLedger, readLedger } from "../../atlas/src/ledger.mjs";

export async function saveTurn({ historyFile, accountId, turn }) {
  const row = {
    id: randomBytes(8).toString("hex"),
    at: new Date().toISOString(),
    accountId,
    kind: turn.kind || "message",
    text: String(turn.text ?? "").slice(0, 1000),
    toolId: turn.toolId || null,
    jobId: turn.jobId || null,
    source: turn.source || "telegram",
    testMode: turn.testMode !== false,
  };
  await appendLedger(historyFile, row);
  return { ok: true, turn: row };
}

export async function listHistory({ historyFile, accountId, limit = 30 }) {
  const rows = await readLedger(historyFile);
  return {
    ok: true,
    items: rows.filter((row) => row.accountId === accountId).slice(-limit).reverse(),
  };
}

export async function saveProject({ projectsFile, accountId, project }) {
  const rows = await readLedger(projectsFile);
  const row = {
    id: project.id || randomBytes(8).toString("hex"),
    accountId,
    title: String(project.title ?? "Проект").slice(0, 80),
    scenario: project.scenario || "assistant",
    status: project.status || "draft",
    updatedAt: new Date().toISOString(),
    continueOnSite: true,
    sitePublished: false,
  };
  const index = rows.findIndex((item) => item.id === row.id && item.accountId === accountId);
  if (index >= 0) rows[index] = { ...rows[index], ...row };
  else rows.push(row);
  await writeJson(projectsFile, rows);
  return { ok: true, project: row };
}

export async function listJobs({ jobsFile, accountId, limit = 20 }) {
  const rows = await readLedger(jobsFile);
  return { ok: true, items: rows.filter((row) => row.accountId === accountId && row.result).slice(-limit).reverse() };
}

export async function listProjects({ projectsFile, accountId }) {
  const rows = await readLedger(projectsFile);
  return { ok: true, items: rows.filter((row) => row.accountId === accountId).reverse() };
}

async function writeJson(file, rows) {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
}
