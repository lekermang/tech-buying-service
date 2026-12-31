import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { appendLedger } from "../../atlas/src/ledger.mjs";

const ALLOWED = new Set(["photo", "voice", "audio", "video", "document"]);

export async function saveUpload({ uploadsDir, uploadsFile, accountId, kind, name, bytes }) {
  if (!ALLOWED.has(kind)) return { ok: false, code: "bad_kind" };
  if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) return { ok: false, code: "bad_file" };
  if (bytes.length === 0 || bytes.length > 20 * 1024 * 1024) return { ok: false, code: "bad_size" };
  const id = randomBytes(8).toString("hex");
  const safeName = String(name ?? "file").replace(/[^\w.\-]+/g, "_").slice(0, 80);
  await fs.mkdir(uploadsDir, { recursive: true });
  const filePath = path.join(uploadsDir, `${id}-${safeName}`);
  await fs.writeFile(filePath, bytes);
  const row = {
    id,
    accountId,
    kind,
    name: safeName,
    bytes: bytes.length,
    at: new Date().toISOString(),
  };
  await appendLedger(uploadsFile, row);
  return { ok: true, file: row };
}
