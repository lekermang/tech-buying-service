import { hmacHex } from "./ids.mjs";

export function validateMaxInitData(initData, botToken, { now = Date.now(), maxAgeSec = 3600 } = {}) {
  if (!initData || !botToken) return { ok: false, code: "missing_init_data" };
  const pairs = String(initData).split("&").filter(Boolean);
  const keys = new Set();
  const map = {};
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    if (eq < 0) return { ok: false, code: "bad_pair" };
    const key = pair.slice(0, eq);
    const value = decodeURIComponent(pair.slice(eq + 1));
    if (keys.has(key)) return { ok: false, code: "duplicate_key" };
    keys.add(key);
    map[key] = value;
  }
  const hash = map.hash;
  if (!hash) return { ok: false, code: "missing_hash" };
  const launch = Object.keys(map)
    .filter((key) => key !== "hash")
    .sort()
    .map((key) => `${key}=${map[key]}`)
    .join("\n");
  const secret = hmacHex("WebAppData", botToken);
  const expected = hmacHex(Buffer.from(secret, "hex"), launch);
  if (expected !== hash) return { ok: false, code: "bad_hash" };
  const authDate = Number(map.auth_date || 0);
  if (!authDate || now / 1000 - authDate > maxAgeSec) return { ok: false, code: "expired" };
  let user = null;
  try {
    user = map.user ? JSON.parse(map.user) : null;
  } catch {
    return { ok: false, code: "bad_user" };
  }
  return { ok: true, user, startParam: map.start_param || "", chat: map.chat ? JSON.parse(map.chat) : null };
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    city: user.city,
    tariff: user.tariff,
    trialUntil: user.trialUntil,
    shopId: user.shopId,
    referralCode: user.referralCode,
    bonusRub: user.bonusRub,
    status: user.status,
    accountType: user.accountType || (user.role === "private" || user.role === "customer" ? "seller" : "pro"),
    categories: user.categories || [],
    cities: user.cities || [],
    tariffUntil: user.tariffUntil,
  };
}
