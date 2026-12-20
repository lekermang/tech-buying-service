"""Dedicated OWNER CONTROL webhook for poehali cloud functions."""
import hmac
import json
import os

BASE = "https://skypka24.com"
LINKS = (
    (("👑 CRM / сотрудники", "/staff"), ("📊 Финансы / аналитика", "/staff/analytics")),
    (("📱 Оценщик техники", "/staff/evaluator"), ("📦 Каталог", "/catalog")),
    (("🛠 Ремонт", "/repair"), ("🛡 Безопасные сделки", "/staff/safe-deals")),
    (("🖥 Администрирование", "/admin"), ("🌐 Главный сайт", "/")),
)

def response(status, data):
    return {"statusCode": status, "headers": {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"}, "body": json.dumps(data, ensure_ascii=False)}

def handler(event, context):
    if event.get("httpMethod") != "POST":
        return response(405, {"ok": False})
    secret = os.environ.get("OWNER_TELEGRAM_WEBHOOK_SECRET", "")
    raw_id = os.environ.get("OWNER_TELEGRAM_USER_ID", "")
    if len(secret) < 32 or not raw_id.isascii() or not raw_id.isdigit() or int(raw_id) <= 0:
        return response(503, {"ok": False})
    headers = {str(k).lower(): v for k, v in (event.get("headers") or {}).items()}
    supplied = headers.get("x-telegram-bot-api-secret-token", "")
    if not isinstance(supplied, str) or not hmac.compare_digest(secret.encode(), supplied.encode()):
        return response(401, {"ok": False})
    body = event.get("body") or ""
    if not isinstance(body, str) or len(body) > 262144:
        return response(400, {"ok": False})
    try:
        update = json.loads(body)
    except ValueError:
        return response(400, {"ok": False})
    if not isinstance(update, dict):
        return response(400, {"ok": False})
    msg = update.get("message")
    if not isinstance(msg, dict):
        return response(200, {"ok": True})
    sender, chat = msg.get("from"), msg.get("chat")
    owner_id = int(raw_id)
    if not isinstance(sender, dict) or not isinstance(chat, dict):
        return response(200, {"ok": True})
    if chat.get("type") != "private" or sender.get("id") != owner_id or chat.get("id") != owner_id or sender.get("is_bot") is not False:
        return response(200, {"ok": True})
    text = msg.get("text")
    if not isinstance(text, str) or not text.strip():
        return response(200, {"ok": True})
    command = text.strip().split(maxsplit=1)[0].split("@")[0]
    if command == "/status":
        message = "🟢 OWNER CONTROL отвечает. Прямые показатели CRM пока не подключены."
    elif command == "/help":
        message = "🔐 /start — меню; /status — статус. Для закрытых страниц требуется обычный вход в CRM."
    else:
        message = "👑 LEKERMAN | OWNER CONTROL PRO\n\nВыбери раздел Скупка24."
    return response(200, {"method": "sendMessage", "chat_id": owner_id, "text": message, "reply_markup": {"inline_keyboard": [[{"text": label, "url": BASE + path} for label, path in row] for row in LINKS]}})
