import crypto from "node:crypto";

export function nowIso(now = Date.now()) {
  return new Date(now).toISOString();
}

export function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function makeCode(prefix, size = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = prefix;
  const bytes = crypto.randomBytes(size);
  for (let i = 0; i < size; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function sha256(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex");
}

export function hmacHex(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}
