import path from "node:path";
import { createAccount, login, readSession } from "./accounts.mjs";
import { accountBalance, postEntry } from "./billing.mjs";
import { assignPlan, cabinetView, openCabinet } from "./cabinet.mjs";
import { catalogInfo, listModels } from "./catalog.mjs";
import { chatTurn } from "./chat.mjs";
import { commandDevice, pairDevice } from "./devices.mjs";
import { assignEmployee, employees } from "./employees.mjs";
import { advanceJob, startJob } from "./jobs.mjs";
import { runKernel } from "./kernel.mjs";
import { forget, learn, recall, remember } from "./memory.mjs";
import { parseVoiceCommand } from "./voice.mjs";

export function runtimeFiles(dataDir) {
  return {
    accountsFile: path.join(dataDir, "accounts.json"),
    sessionsFile: path.join(dataDir, "sessions.json"),
    memoryFile: path.join(dataDir, "memory.json"),
    cabinetsFile: path.join(dataDir, "cabinets.json"),
    jobsFile: path.join(dataDir, "jobs.json"),
    devicesFile: path.join(dataDir, "devices.json"),
    billingFile: path.join(dataDir, "billing.json"),
  };
}

export async function registerOwner(files, { email, password }) {
  return createAccount({ ...files, email, password, role: "owner" });
}

export async function signIn(files, { email, password }) {
  const session = await login({ ...files, email, password });
  if (!session.ok) return session;
  await openCabinet({ cabinetsFile: files.cabinetsFile, accountId: session.account.id });
  return session;
}

export async function requireActor(files, sessionId) {
  return readSession({ accountsFile: files.accountsFile, sessionsFile: files.sessionsFile, sessionId });
}

export async function platformTurn(files, { sessionId, text, purpose, employeeId, apiKey = "", fetchImpl }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  const kernel = runKernel({ text, purpose, employeeId });
  if (!kernel.ok) return kernel;
  const memory = await recall({ memoryFile: files.memoryFile, accountId: session.actor.id, query: text.slice(0, 40) });
  const chat = await chatTurn({
    accountsFile: files.accountsFile,
    sessionsFile: files.sessionsFile,
    sessionId,
    text,
    purpose,
    apiKey,
    fetchImpl,
  });
  if (chat.ok) {
    await learn({
      memoryFile: files.memoryFile,
      accountId: session.actor.id,
      fact: `Ответ модели ${chat.model} сохранён без публикации`,
    });
  }
  return {
    ok: chat.ok || chat.code === "missing_key",
    kernel,
    memory: memory.facts ?? [],
    chat,
    published: false,
    networkCalled: chat.ok === true,
  };
}

export async function startOwnedJob(files, { sessionId, projectId, text }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  return startJob({ jobsFile: files.jobsFile, accountId: session.actor.id, projectId, text });
}

export async function advanceOwnedJob(files, { sessionId, jobId, step }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  const result = await advanceJob({ jobsFile: files.jobsFile, jobId, step });
  if (result.ok && result.job.accountId !== session.actor.id) return { ok: false, code: "forbidden" };
  if (result.ok && result.job.status === "waiting_owner") {
    await learn({
      memoryFile: files.memoryFile,
      accountId: session.actor.id,
      fact: "Задача дошла до подтверждения владельца и не опубликована",
    });
  }
  return result;
}

export async function rememberFact(files, { sessionId, fact }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  return remember({ memoryFile: files.memoryFile, accountId: session.actor.id, fact });
}

export async function recallFacts(files, { sessionId, query }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  return recall({ memoryFile: files.memoryFile, accountId: session.actor.id, query });
}

export async function forgetAccountMemory(files, { sessionId }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  return forget({ memoryFile: files.memoryFile, accountId: session.actor.id });
}

export async function viewCabinet(files, { sessionId }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  const cabinet = await cabinetView({ cabinetsFile: files.cabinetsFile, accountId: session.actor.id });
  const balance = await accountBalance(files.billingFile, session.actor.id);
  return { ...cabinet, balanceRub: balance.balanceRub, published: false };
}

export async function changePlan(files, { sessionId, planId }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  return assignPlan({ cabinetsFile: files.cabinetsFile, accountId: session.actor.id, planId });
}

export async function creditBalance(files, { sessionId, amountRub, reason }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  if (session.actor.role !== "owner") return { ok: false, code: "owner_required" };
  return postEntry({
    ledgerFile: files.billingFile,
    accountId: session.actor.id,
    amountRub,
    kind: "credit",
    reason,
  });
}

export async function pairOwnedDevice(files, { sessionId, kind, name, consent }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  return pairDevice({ devicesFile: files.devicesFile, accountId: session.actor.id, kind, name, consent });
}

export async function commandOwnedDevice(files, { sessionId, deviceId, command }) {
  const session = await requireActor(files, sessionId);
  if (!session.ok) return session;
  return commandDevice({ devicesFile: files.devicesFile, accountId: session.actor.id, deviceId, command });
}

export function voiceTurn(text) {
  return parseVoiceCommand(text);
}

export function publicCatalog(type) {
  return { ok: true, catalog: catalogInfo(), models: listModels({ type }), published: false };
}

export function staff() {
  return { ok: true, employees, published: false };
}

export function assignStaff(employeeId, task) {
  return assignEmployee(employeeId, task);
}
