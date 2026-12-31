const HOSTS = ["https://platform-api2.max.ru", "https://botapi.max.ru"];

export async function maxCall(token, method, { params, payload, httpMethod } = {}) {
  if (!token) return { ok: false, error: "MAX_BOT_TOKEN не задан" };
  const verb = (httpMethod || (payload ? "POST" : "GET")).toUpperCase();
  let last = { ok: false, error: "no_host" };
  for (const host of HOSTS) {
    const url = new URL(`${host}/${method}`);
    if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    try {
      const res = await fetch(url, {
        method: verb,
        headers: { Authorization: token, "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      const ok = res.ok && !data.error && data.code !== "not.found";
      last = { ok, status: res.status, data, host };
      if (ok || res.status === 401) return last;
    } catch (error) {
      last = { ok: false, error: String(error), host };
    }
  }
  return last;
}

export async function sendMaxMessage(token, chatId, text, buttons) {
  const payload = { text, format: "markdown" };
  if (buttons) payload.attachments = [{ type: "inline_keyboard", payload: { buttons } }];
  return maxCall(token, "messages", { params: { chat_id: chatId }, payload });
}
