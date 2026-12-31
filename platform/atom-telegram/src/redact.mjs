const SECRET = /(bot[_-]?token|webhook[_-]?secret|authorization|initdata|password|polza_api_key|x-telegram-bot-api-secret-token)/i;

export function redact(value) {
  if (value == null) return value;
  if (typeof value === "string") {
    if (SECRET.test(value) || /\d{8,}:[A-Za-z0-9_-]{20,}/.test(value)) return "[redacted]";
    return value.slice(0, 400);
  }
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET.test(key) ? "[redacted]" : redact(item);
    }
    return out;
  }
  return value;
}

export function safeLog(entry) {
  return JSON.stringify(redact(entry));
}
