import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { appendLedger, readLedger } from "./ledger.mjs";

const scrypt = promisify(scryptCallback);
const SESSION_MS = 12 * 60 * 60 * 1000;
const ALLOWED_ROLES = new Set(["owner", "developer", "staff", "client"]);

export async function createAccount({ accountsFile, email, password, role }) {
  const normalized = normalizeEmail(email);
  if (!normalized) return { ok: false, code: "bad_email" };
  if (typeof password !== "string" || password.length < 10 || password.length > 200) {
    return { ok: false, code: "bad_password" };
  }
  if (!ALLOWED_ROLES.has(role)) return { ok: false, code: "bad_role" };
  const rows = await readLedger(accountsFile);
  if (rows.some((row) => row.email === normalized)) return { ok: false, code: "exists" };
  const salt = randomBytes(16).toString("hex");
  const passwordHash = (await scrypt(password, salt, 32)).toString("hex");
  const account = { id: randomBytes(16).toString("hex"), email: normalized, role, salt, passwordHash };
  await appendLedger(accountsFile, account);
  return { ok: true, account: publicAccount(account) };
}

export async function login({ accountsFile, sessionsFile, email, password, now = Date.now() }) {
  const normalized = normalizeEmail(email);
  const rows = await readLedger(accountsFile);
  const account = rows.find((row) => row.email === normalized);
  if (!account || !account.salt || !account.passwordHash) return { ok: false, code: "invalid_login" };
  const actual = Buffer.from((await scrypt(password, account.salt, 32)).toString("hex"), "utf8");
  const expected = Buffer.from(account.passwordHash, "utf8");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, code: "invalid_login" };
  }
  const session = {
    id: randomBytes(32).toString("hex"),
    accountId: account.id,
    role: account.role,
    expiresAt: new Date(now + SESSION_MS).toISOString(),
  };
  await appendLedger(sessionsFile, session);
  return { ok: true, session: { id: session.id, expiresAt: session.expiresAt, role: session.role }, account: publicAccount(account) };
}

export async function readSession({ accountsFile, sessionsFile, sessionId, now = Date.now() }) {
  if (typeof sessionId !== "string" || sessionId.length < 32) return { ok: false, code: "no_session" };
  const sessions = await readLedger(sessionsFile);
  const session = sessions.find((row) => row.id === sessionId);
  if (!session || Date.parse(session.expiresAt) <= now) return { ok: false, code: "no_session" };
  const accounts = await readLedger(accountsFile);
  const account = accounts.find((row) => row.id === session.accountId);
  if (!account) return { ok: false, code: "no_session" };
  return { ok: true, actor: { id: account.id, role: account.role } };
}

export async function createTelegramClient({ accountsFile }) {
  const account = {
    id: randomBytes(16).toString("hex"),
    email: null,
    role: "client",
    origin: "telegram",
    salt: null,
    passwordHash: null,
  };
  await appendLedger(accountsFile, account);
  return { ok: true, account: publicAccount(account) };
}

export async function findAccount({ accountsFile, accountId }) {
  if (typeof accountId !== "string" || accountId.length < 8) return { ok: false, code: "bad_account" };
  const rows = await readLedger(accountsFile);
  const account = rows.find((row) => row.id === accountId);
  if (!account) return { ok: false, code: "unknown_account" };
  return { ok: true, account: publicAccount(account) };
}

export async function issueSession({ accountsFile, sessionsFile, accountId, now = Date.now() }) {
  const found = await findAccount({ accountsFile, accountId });
  if (!found.ok) return found;
  const session = {
    id: randomBytes(32).toString("hex"),
    accountId: found.account.id,
    role: found.account.role,
    expiresAt: new Date(now + SESSION_MS).toISOString(),
  };
  await appendLedger(sessionsFile, session);
  return { ok: true, session: { id: session.id, expiresAt: session.expiresAt, role: session.role }, account: found.account };
}

export async function revokeAccountSessions({ sessionsFile, accountId }) {
  if (typeof accountId !== "string" || accountId.length < 8) return { ok: false, code: "bad_account" };
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const rows = await readLedger(sessionsFile);
  const next = rows.filter((row) => row.accountId !== accountId);
  await fs.mkdir(path.dirname(sessionsFile), { recursive: true });
  await fs.writeFile(sessionsFile, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return { ok: true, revoked: rows.length - next.length };
}

function normalizeEmail(email) {
  if (typeof email !== "string") return "";
  const value = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(value) ? value : "";
}

function publicAccount(account) {
  return { id: account.id, email: account.email, role: account.role };
}
