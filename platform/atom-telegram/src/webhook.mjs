import { timingSafeEqual } from "node:crypto";
import { appendLedger, readLedger } from "../../atlas/src/ledger.mjs";

export function verifyWebhookSecret(headerValue, secret) {
  if (typeof secret !== "string" || secret.length < 8) return { ok: false, code: "missing_webhook_secret" };
  if (typeof headerValue !== "string" || headerValue.length === 0) return { ok: false, code: "missing_secret_header" };
  const left = Buffer.from(headerValue);
  const right = Buffer.from(secret);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return { ok: false, code: "bad_webhook_secret" };
  return { ok: true };
}

export async function rememberUpdate({ updatesFile, updateId }) {
  if (!Number.isInteger(updateId) || updateId < 0) return { ok: false, code: "bad_update_id" };
  const rows = await readLedger(updatesFile);
  if (rows.some((row) => row.updateId === updateId)) return { ok: true, duplicate: true };
  await appendLedger(updatesFile, { updateId, at: new Date().toISOString() });
  return { ok: true, duplicate: false };
}

export async function rememberJobKey({ jobsFile, key }) {
  if (typeof key !== "string" || key.length < 8) return { ok: false, code: "bad_job_key" };
  const rows = await readLedger(jobsFile);
  const existing = rows.find((row) => row.idempotencyKey === key);
  if (existing) return { ok: true, duplicate: true, job: existing };
  return { ok: true, duplicate: false };
}
