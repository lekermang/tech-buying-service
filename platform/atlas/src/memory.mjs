import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { readLedger } from "./ledger.mjs";
import { containsPersonalData } from "./policy.mjs";

const MAX_RECALL = 12;
const MIN_TEXT = 4;
const MAX_FACT = 240;
const MAX_LESSON = 200;

export async function remember({ memoryFile, accountId, fact, now = Date.now() }) {
  return storeEntry({ memoryFile, accountId, text: fact, kind: "fact", maxLength: MAX_FACT, now });
}

export async function learn({ memoryFile, accountId, fact, now = Date.now() }) {
  return storeEntry({ memoryFile, accountId, text: fact, kind: "lesson", maxLength: MAX_LESSON, now });
}

export async function recall({ memoryFile, accountId, query = "" }) {
  const account = validateAccount(accountId);
  if (!account.ok) return account;
  const file = validateMemoryFile(memoryFile);
  if (!file.ok) return file;
  if (query != null && typeof query !== "string") return fail("bad_query");
  const needle = String(query ?? "").trim().toLowerCase();
  const rows = await readLedger(memoryFile);
  const facts = rows
    .filter((row) => row.accountId === accountId)
    .filter((row) => matchesQuery(row, needle))
    .sort(newestFirst)
    .slice(0, MAX_RECALL)
    .map(publicEntry);
  return { ok: true, facts };
}

export async function forget({ memoryFile, accountId }) {
  const account = validateAccount(accountId);
  if (!account.ok) return account;
  const file = validateMemoryFile(memoryFile);
  if (!file.ok) return file;
  const rows = await readLedger(memoryFile);
  const kept = rows.filter((row) => row.accountId !== accountId);
  await writeLedger(memoryFile, kept);
  return { ok: true, removed: rows.length - kept.length };
}

async function storeEntry({ memoryFile, accountId, text, kind, maxLength, now }) {
  const account = validateAccount(accountId);
  if (!account.ok) return account;
  const file = validateMemoryFile(memoryFile);
  if (!file.ok) return file;
  if (typeof text !== "string") return fail("bad_fact");
  const value = text.trim();
  if (value.length < MIN_TEXT || value.length > maxLength) return fail("bad_fact");
  if (containsPersonalData(value) || containsPersonalData(accountId)) return fail("personal_data");
  const entry = {
    id: randomBytes(16).toString("hex"),
    at: new Date(now).toISOString(),
    accountId,
    kind,
    text: value,
  };
  const rows = await readLedger(memoryFile);
  rows.push(entry);
  await writeLedger(memoryFile, rows);
  return { ok: true, entry: publicEntry(entry) };
}

function matchesQuery(row, needle) {
  if (!needle) return true;
  return String(row.text ?? row.fact ?? "").toLowerCase().includes(needle);
}

function newestFirst(left, right) {
  const delta = Date.parse(right.at) - Date.parse(left.at);
  if (delta !== 0) return delta;
  return String(right.id).localeCompare(String(left.id));
}

function publicEntry(entry) {
  return {
    id: entry.id,
    at: entry.at,
    accountId: entry.accountId,
    kind: entry.kind ?? "lesson",
    text: entry.text ?? entry.fact,
  };
}

function validateAccount(accountId) {
  if (typeof accountId !== "string" || accountId.length < 8 || accountId.length > 80) {
    return fail("bad_account");
  }
  return { ok: true };
}

function validateMemoryFile(memoryFile) {
  if (typeof memoryFile !== "string" || memoryFile.trim().length === 0) return fail("bad_memory_file");
  const value = memoryFile.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return fail("bad_memory_file");
  if (!value.toLowerCase().endsWith(".json")) return fail("bad_memory_file");
  return { ok: true };
}

async function writeLedger(file, rows) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
}

function fail(code) {
  return { ok: false, code };
}
