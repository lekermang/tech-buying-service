"""Local, one-time owner ID discovery using a private challenge."""
import getpass
import secrets
import time
from bot import api

def main():
    token = getpass.getpass("New bot token (hidden): ").strip()
    if not token:
        raise SystemExit("Token required.")
    try:
        info = api(token, "getWebhookInfo", {})
        if info.get("url"):
            raise SystemExit("Webhook active; use a separate bot.")
        bot = api(token, "getMe", {})
        challenge = "pair_" + secrets.token_hex(16)
        print("Send this exact text privately to @" + bot["username"] + ":")
        print(challenge)
        print("Keep the pairing text private. Valid for this session.")
        offset = 0
        deadline = time.monotonic() + 180
        while time.monotonic() < deadline:
            for update in api(token, "getUpdates", {"offset": offset, "timeout": 10, "allowed_updates": ["message"]}):
                offset = update["update_id"] + 1
                msg = update.get("message") or {}
                sender, chat = msg.get("from") or {}, msg.get("chat") or {}
                if (msg.get("text") == challenge and chat.get("type") == "private"
                        and sender.get("id") == chat.get("id") and sender.get("is_bot") is not True
                        and isinstance(sender.get("id"), int) and sender["id"] > 0):
                    print("OWNER_TELEGRAM_USER_ID=" + str(sender["id"]))
                    return
        raise SystemExit("Pairing expired.")
    except Exception:
        raise SystemExit("Pairing failed; check token and network.")

if __name__ == "__main__":
    main()
