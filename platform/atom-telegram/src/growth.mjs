import { randomBytes } from "node:crypto";
import { appendLedger, readLedger } from "../../atlas/src/ledger.mjs";
import { BOT_USERNAME } from "./config.mjs";

export function contentStartUrl(startParam, botUsername = BOT_USERNAME) {
  const username = botUsername || BOT_USERNAME;
  return `https://t.me/${username}?start=${encodeURIComponent(String(startParam || "").slice(0, 64))}`;
}

export async function referralLink({ growthFile, accountId, botUsername = "" }) {
  const rows = await readLedger(growthFile);
  let row = rows.find((item) => item.kind === "referral" && item.accountId === accountId);
  if (!row) {
    row = { kind: "referral", accountId, code: randomBytes(4).toString("hex"), at: new Date().toISOString() };
    await appendLedger(growthFile, row);
  }
  const username = botUsername || BOT_USERNAME;
  return {
    ok: true,
    code: row.code,
    url: contentStartUrl(`ref_${row.code}`, username),
    voluntary: true,
    botCreated: true,
    botUsername: username,
  };
}

export async function attributeStart({ growthFile, accountId, startParam }) {
  if (!startParam) return { ok: true, attributed: false };
  const source = startParam.startsWith("ref_")
    ? { type: "referral", code: startParam.slice(4) }
    : startParam.startsWith("try_")
      ? { type: "content", scenario: startParam.slice(4) }
      : startParam.startsWith("camp_")
        ? { type: "campaign", code: startParam.slice(5) }
        : { type: "start", code: startParam.slice(0, 40) };
  await appendLedger(growthFile, {
    kind: "attribution",
    accountId,
    source,
    at: new Date().toISOString(),
  });
  return { ok: true, attributed: true, source };
}

export async function submitGallery({ growthFile, accountId, title, consent }) {
  if (consent !== true) return { ok: false, code: "consent_required" };
  const item = {
    kind: "gallery",
    id: randomBytes(6).toString("hex"),
    accountId,
    title: String(title ?? "").slice(0, 80),
    consent: true,
    status: "pending_moderation",
    at: new Date().toISOString(),
  };
  await appendLedger(growthFile, item);
  return { ok: true, item };
}

export async function listGallery({ growthFile }) {
  const rows = await readLedger(growthFile);
  return {
    ok: true,
    items: rows.filter((row) => row.kind === "gallery" && row.status === "approved"),
  };
}

export function weeklyChallenge(now = new Date()) {
  const week = isoWeek(now);
  return {
    id: `week-${week}`,
    title: "Один рабочий промпт недели",
    task: "Повторите сценарий из ATOM Club на своём товаре или материале и сохраните результат в проект.",
    voluntary: true,
  };
}

function isoWeek(date) {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp - yearStart) / 86400000 + 1) / 7);
}
