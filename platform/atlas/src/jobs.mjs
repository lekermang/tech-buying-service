import { randomUUID } from "node:crypto";
import { appendLedger, readLedger } from "./ledger.mjs";

const STEPS = ["plan", "work", "test", "preview", "wait_owner"];

export async function startJob({ jobsFile, accountId, projectId, text }) {
  if (!accountId || !projectId || typeof text !== "string" || text.trim().length < 4) {
    return { ok: false, code: "bad_job" };
  }
  if (projectId === "skupka24" || projectId === "crm") return { ok: false, code: "project_locked" };
  const job = {
    id: randomUUID(),
    accountId,
    projectId,
    text: text.trim().slice(0, 500),
    steps: STEPS.map((name) => ({ name, status: name === "plan" ? "done" : "pending" })),
    status: "running",
    published: false,
    createdAt: new Date().toISOString(),
  };
  await appendLedger(jobsFile, job);
  return { ok: true, job };
}

export async function advanceJob({ jobsFile, jobId, step }) {
  const jobs = await readLedger(jobsFile);
  const job = jobs.find((item) => item.id === jobId);
  if (!job) return { ok: false, code: "unknown_job" };
  if (step === "publish") return { ok: false, code: "owner_required", published: false };
  const current = job.steps.find((item) => item.name === step);
  if (!current) return { ok: false, code: "bad_step" };
  current.status = "done";
  if (job.steps.every((item) => item.status === "done")) job.status = "waiting_owner";
  await writeJobs(jobsFile, jobs);
  return { ok: true, job };
}

async function writeJobs(file, jobs) {
  const fs = await import("node:fs/promises");
  await fs.writeFile(file, `${JSON.stringify(jobs, null, 2)}\n`, "utf8");
}
