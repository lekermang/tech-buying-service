import path from "node:path";
import { fileURLToPath } from "node:url";
import { telegramCall } from "./botapi.mjs";
import { botToken, miniAppPublicUrl, miniAppStudioUrl, publicConfig } from "./config.mjs";
import { acquireProcessLock } from "./lock.mjs";
import { telegramFiles } from "./runtime.mjs";
import { processTelegramUpdate } from "./updates.mjs";
import { safeLog } from "./redact.mjs";
import { writeError } from "./staff.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const files = telegramFiles(path.join(root, "../data/runtime"));

if (!botToken()) {
  console.log(JSON.stringify({ ok: false, code: "bot_token_missing", hint: "Положите новый токен в platform/atom-telegram/data/secrets.local.json" }));
  process.exit(1);
}

const lock = acquireProcessLock(files.pollLockFile);
if (!lock.ok) {
  console.log(JSON.stringify({ ok: false, code: lock.code, pid: lock.pid }));
  process.exit(1);
}

const me = await telegramCall("getMe", {});
if (!me.ok) {
  console.log(JSON.stringify({ ok: false, code: "bot_unauthorized" }));
  process.exit(1);
}

await telegramCall("deleteWebhook", { drop_pending_updates: false });
await telegramCall("setMyDescription", {
  description: "Личный ИИ АТОМ: карточки WB/Ozon, фото, видео, голос, сайты и код. Сейчас тестовый режим, оплата выключена.",
});
await telegramCall("setMyShortDescription", {
  short_description: "АТОМ AI в Telegram. Тестовый режим.",
});

async function applyMiniAppButton() {
  const miniAppUrl = miniAppStudioUrl();
  if (!miniAppUrl.startsWith("https://")) return { ok: true, skipped: true };
  return telegramCall("setChatMenuButton", {
    menu_button: { type: "web_app", text: "ATOM Studio", web_app: { url: miniAppUrl } },
  });
}

await applyMiniAppButton();
await telegramCall("setMyCommands", {
  commands: [
    { command: "start", description: "Начать" },
    { command: "new", description: "Новый диалог" },
    { command: "create", description: "Создать" },
    { command: "projects", description: "Мои проекты" },
    { command: "history", description: "История" },
    { command: "trends", description: "Тренды" },
    { command: "balance", description: "Баланс" },
    { command: "support", description: "Поддержка" },
    { command: "settings", description: "Настройки" },
    { command: "help", description: "Помощь" },
    { command: "paysupport", description: "Поддержка по оплате" },
    { command: "terms", description: "Условия" },
  ],
});

console.log(safeLog({ ok: true, polling: true, username: me.result?.username, pid: process.pid, ...publicConfig() }));

let offset = 0;
let lastMenuUrl = miniAppPublicUrl();
for (;;) {
  const currentUrl = miniAppPublicUrl();
  if (currentUrl && currentUrl !== lastMenuUrl) {
    await applyMiniAppButton();
    lastMenuUrl = currentUrl;
  }
  const batch = await telegramCall("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "callback_query"] });
  if (!batch.ok) {
    await writeError(files, { code: "poll", detail: String(batch.description || batch.error_code || "getUpdates") });
    await new Promise((resolve) => setTimeout(resolve, batch.error_code === 409 ? 5000 : 2000));
    continue;
  }
  for (const update of batch.result || []) {
    offset = update.update_id + 1;
    try {
      await processTelegramUpdate(files, update, { live: true });
    } catch {
      await writeError(files, { code: "update", detail: "process_failed" });
    }
  }
}
