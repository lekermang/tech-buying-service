import { botToken } from "./config.mjs";
import { safeLog } from "./redact.mjs";

export async function telegramCall(method, payload, { fetchImpl = fetch } = {}) {
  const token = botToken();
  if (!token) return { ok: false, code: "bot_token_missing", offline: true };
  const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({ ok: false }));
  if (!data.ok) {
    console.error(safeLog({ method, code: data.error_code, description: data.description }));
  }
  return data;
}

export async function sendDialogReply(chatId, dialog, extras = {}) {
  return telegramCall("sendMessage", {
    chat_id: chatId,
    text: dialog.text,
    reply_markup: dialog.inline ? { inline_keyboard: dialog.inline } : dialog.keyboard,
    ...extras,
  });
}

export async function answerCallback(callbackId, text = "") {
  if (!callbackId) return { ok: true, skipped: true };
  return telegramCall("answerCallbackQuery", { callback_query_id: callbackId, text: String(text).slice(0, 180) });
}

export async function sendDocument(chatId, { filename, bytes, caption = "" }, { fetchImpl = fetch } = {}) {
  const token = botToken();
  if (!token) return { ok: false, code: "bot_token_missing", offline: true };
  const form = new FormData();
  form.set("chat_id", String(chatId));
  if (caption) form.set("caption", String(caption).slice(0, 900));
  form.set("document", new Blob([bytes], { type: "text/plain; charset=utf-8" }), filename);
  const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendDocument`, {
    method: "POST",
    body: form,
  });
  const data = await response.json().catch(() => ({ ok: false }));
  if (!data.ok) {
    console.error(safeLog({ method: "sendDocument", code: data.error_code, description: data.description }));
  }
  return data;
}

export async function downloadTelegramFile(fileId, { fetchImpl = fetch } = {}) {
  const token = botToken();
  if (!token) return { ok: false, code: "bot_token_missing" };
  const meta = await telegramCall("getFile", { file_id: fileId }, { fetchImpl });
  if (!meta.ok || !meta.result?.file_path) return { ok: false, code: "file_unavailable" };
  const response = await fetchImpl(`https://api.telegram.org/file/bot${token}/${meta.result.file_path}`);
  if (!response.ok) return { ok: false, code: "file_download_failed" };
  const bytes = Buffer.from(await response.arrayBuffer());
  return { ok: true, bytes, path: meta.result.file_path, size: bytes.length };
}
