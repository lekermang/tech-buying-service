import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { findAccount, issueSession, revokeAccountSessions } from "../../atlas/src/accounts.mjs";
import { appendLedger, readLedger } from "../../atlas/src/ledger.mjs";
import { LINK_CODE_TTL_MS } from "./config.mjs";

export async function issueLinkCode({ linksFile, accountId, now = Date.now() }) {
  const code = String(randomInt(100000, 1000000));
  const row = {
    id: randomBytes(8).toString("hex"),
    accountId,
    codeHash: hashCode(code),
    expiresAt: new Date(now + LINK_CODE_TTL_MS).toISOString(),
    used: false,
    createdAt: new Date(now).toISOString(),
  };
  await appendLedger(linksFile, row);
  return { ok: true, code, expiresAt: row.expiresAt, once: true };
}

export async function consumeLinkCode({ linksFile, bindingsFile, accountsFile, sessionsFile, code, telegramUserId, now = Date.now() }) {
  if (!/^\d{6}$/.test(String(code ?? ""))) return { ok: false, code: "bad_link_code" };
  if (!Number.isInteger(telegramUserId) || telegramUserId <= 0) return { ok: false, code: "unverified_telegram" };
  const rows = await readLedger(linksFile);
  const wanted = hashCode(String(code));
  const row = rows.find((item) => !item.used && safeEqual(item.codeHash, wanted));
  if (!row) return { ok: false, code: "unknown_link_code" };
  if (Date.parse(row.expiresAt) <= now) return { ok: false, code: "expired_link_code" };
  const account = await findAccount({ accountsFile, accountId: row.accountId });
  if (!account.ok) return account;
  row.used = true;
  row.usedAt = new Date(now).toISOString();
  await writeJson(linksFile, rows);
  await bindTelegram({ bindingsFile, accountId: row.accountId, telegramUserId, role: account.account.role });
  const session = await issueSession({ accountsFile, sessionsFile, accountId: row.accountId, now });
  return { ok: true, account: account.account, session: session.session };
}

export async function bindTelegram({ bindingsFile, accountId, telegramUserId, role }) {
  const rows = await readLedger(bindingsFile);
  const existingUser = rows.find((row) => row.telegramUserId === telegramUserId && !row.revoked);
  if (existingUser && existingUser.accountId !== accountId) return { ok: false, code: "telegram_already_linked" };
  const existingAccount = rows.find((row) => row.accountId === accountId && !row.revoked);
  if (existingAccount && existingAccount.telegramUserId !== telegramUserId) {
    existingAccount.revoked = true;
    existingAccount.revokedAt = new Date().toISOString();
  }
  if (!existingUser) {
    rows.push({
      accountId,
      telegramUserId,
      role,
      revoked: false,
      linkedAt: new Date().toISOString(),
    });
  }
  await writeJson(bindingsFile, rows);
  return { ok: true };
}

export async function findBinding({ bindingsFile, telegramUserId }) {
  const rows = await readLedger(bindingsFile);
  const row = rows.find((item) => item.telegramUserId === telegramUserId && !item.revoked);
  return row ? { ok: true, binding: row } : { ok: false, code: "not_linked" };
}

export async function findBindingByAccount({ bindingsFile, accountId }) {
  const rows = await readLedger(bindingsFile);
  const row = rows.find((item) => item.accountId === accountId && !item.revoked);
  return row ? { ok: true, binding: row } : { ok: false, code: "not_linked" };
}

export async function unlinkTelegram({ bindingsFile, sessionsFile, telegramUserId, actorAccountId, actorRole }) {
  const rows = await readLedger(bindingsFile);
  const row = rows.find((item) => item.telegramUserId === telegramUserId && !item.revoked);
  if (!row) return { ok: false, code: "not_linked" };
  if (actorRole !== "owner" && actorRole !== "staff" && row.accountId !== actorAccountId) {
    return { ok: false, code: "forbidden" };
  }
  row.revoked = true;
  row.revokedAt = new Date().toISOString();
  await writeJson(bindingsFile, rows);
  await revokeAccountSessions({ sessionsFile, accountId: row.accountId });
  return { ok: true, unlinked: true };
}

function hashCode(code) {
  return createHash("sha256").update(`atom-link:${code}`).digest("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

async function writeJson(file, rows) {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
}
