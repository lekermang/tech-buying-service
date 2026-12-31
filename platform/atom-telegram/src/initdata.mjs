import { createHmac, timingSafeEqual } from "node:crypto";
import { INITDATA_MAX_AGE_SEC } from "./config.mjs";

export function validateInitData(initData, botToken, { now = Date.now(), maxAgeSec = INITDATA_MAX_AGE_SEC } = {}) {
  if (typeof botToken !== "string" || botToken.length < 20) return { ok: false, code: "missing_bot_token" };
  if (typeof initData !== "string" || initData.trim().length === 0) return { ok: false, code: "missing_init_data" };

  const params = new URLSearchParams(initData);
  const hash = params.get("hash") || "";
  if (!/^[0-9a-f]{64}$/i.test(hash)) return { ok: false, code: "bad_hash" };
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const computed = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  if (!safeEqualHex(computed, hash.toLowerCase())) return { ok: false, code: "forged_init_data" };

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate)) return { ok: false, code: "bad_auth_date" };
  if (now / 1000 - authDate > maxAgeSec) return { ok: false, code: "expired_init_data" };
  if (authDate - now / 1000 > 60) return { ok: false, code: "future_init_data" };

  let user = null;
  const rawUser = params.get("user");
  if (rawUser) {
    try {
      user = JSON.parse(rawUser);
    } catch {
      return { ok: false, code: "bad_user" };
    }
  }
  if (!user || !Number.isInteger(user.id) || user.id <= 0) return { ok: false, code: "bad_user" };

  return {
    ok: true,
    user: {
      id: user.id,
      firstName: typeof user.first_name === "string" ? user.first_name.slice(0, 64) : "",
      language: typeof user.language_code === "string" ? user.language_code.slice(0, 8) : "",
    },
    authDate,
    startParam: params.get("start_param") || "",
    queryId: params.get("query_id") || "",
  };
}

export function signInitData(fields, botToken) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) params.set(key, String(value));
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  params.set("hash", hash);
  return params.toString();
}

function safeEqualHex(a, b) {
  const left = Buffer.from(String(a), "utf8");
  const right = Buffer.from(String(b), "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}
