"""Private owner navigation bot. Python 3.10+, no third-party dependencies."""
import json
import os
import time
import urllib.request

BASE = "https://skypka24.com"
LINKS = (
    (("👑 CRM / сотрудники", "/staff"), ("📊 Финансы / аналитика", "/staff/analytics")),
    (("📱 Оценщик техники", "/staff/evaluator"), ("📦 Каталог", "/catalog")),
    (("🛠 Ремонт", "/repair"), ("🛡 Безопасные сделки", "/staff/safe-deals")),
    (("🖥 Администрирование", "/admin"), ("🌐 Главный сайт", "/")),
)
COMMANDS = [
    {"command": "start", "description": "Главное меню"},
    {"command": "help", "description": "Помощь"},
    {"command": "status", "description": "Статус бота"},
]

def keyboard():
    return {"inline_keyboard": [
        [{"text": label, "url": BASE + path} for label, path in row]
        for row in LINKS
    ]}

def authorized(message, owner_id):
    sender = message.get("from") or {}
    chat = message.get("chat") or {}
    return (chat.get("type") == "private" and sender.get("id") == owner_id
            and chat.get("id") == owner_id and sender.get("is_bot") is not True)

def handle(update, owner_id):
    """Return a sendMessage payload only for a configured owner's private chat."""
    message = update.get("message")
    if not isinstance(message, dict) or not authorized(message, owner_id):
        return None
    text = message.get("text")
    if not isinstance(text, str):
        return None
    command = text.strip().split(maxsplit=1)[0].split("@")[0] if text.strip() else ""
    payload = {"chat_id": owner_id}
    if command == "/status":
        payload["text"] = ("🟢 OWNER CONTROL отвечает.\n"
                           "CRM открывается по защищённым ссылкам; "
                           "прямая проверка данных CRM пока не подключена.")
    elif command == "/help":
        payload["text"] = ("🔐 Закрытый бот владельца.\n"
                           "/start — разделы сайта\n/status — статус бота\n"
                           "В CRM входи под своей обычной учётной записью.")
    else:
        payload["text"] = ("👑 LEKERMAN | OWNER CONTROL PRO\n\n"
                           "Выбери раздел Скупка24. Для закрытых страниц "
                           "действует обычная авторизация сайта.")
    payload["reply_markup"] = keyboard()
    return payload

def api(token, method, payload):
    req = urllib.request.Request(
        "https://api.telegram.org/bot" + token + "/" + method,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=40) as response:
        result = json.load(response)
    if not result.get("ok"):
        raise RuntimeError("Telegram API rejected request")
    return result.get("result")

def run():
    token = os.environ.get("OWNER_TELEGRAM_BOT_TOKEN", "").strip()
    raw_id = os.environ.get("OWNER_TELEGRAM_USER_ID", "").strip()
    if not token or not raw_id.isascii() or not raw_id.isdigit() or int(raw_id) <= 0:
        raise SystemExit("Configure OWNER_TELEGRAM_BOT_TOKEN and OWNER_TELEGRAM_USER_ID.")
    owner_id = int(raw_id)
    try:
        api(token, "getMe", {})
        info = api(token, "getWebhookInfo", {})
        if info.get("url"):
            raise SystemExit("Webhook is active. Use a dedicated bot without a webhook.")
        api(token, "setMyCommands", {
            "commands": COMMANDS,
            "scope": {"type": "chat", "chat_id": owner_id},
        })
    except Exception:
        # Never output exception details: request URLs contain the bot token.
        raise SystemExit("Telegram initialization failed; check configuration and network.")
    offset = 0
    print("OWNER CONTROL started.", flush=True)
    while True:
        try:
            updates = api(token, "getUpdates", {
                "offset": offset, "timeout": 25, "allowed_updates": ["message"]
            })
            for update in updates:
                payload = handle(update, owner_id)
                if payload is not None:
                    api(token, "sendMessage", payload)
                offset = update["update_id"] + 1
        except KeyboardInterrupt:
            return
        except Exception:
            print("Telegram request failed; retrying.", flush=True)
            time.sleep(5)

if __name__ == "__main__":
    run()
