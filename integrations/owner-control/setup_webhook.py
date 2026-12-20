"""Configure the dedicated bot webhook locally, without logging credentials."""
import getpass
import re
from urllib.parse import urlsplit
from bot import api

def main():
    token = getpass.getpass("New owner bot token: ").strip()
    url = input("Published HTTPS function URL: ").strip()
    secret = getpass.getpass("Webhook secret (same as cloud function): ").strip()
    parts = urlsplit(url)
    if not token or parts.scheme != "https" or not parts.hostname or parts.username or parts.password or parts.fragment or parts.query or not re.fullmatch(r"[A-Za-z0-9_-]{32,256}", secret):
        raise SystemExit("Invalid configuration.")
    try:
        bot = api(token, "getMe", {})
        if bot.get("username", "").lower() != "lekermanownerbot":
            raise SystemExit("Wrong bot. No changes.")
        current = api(token, "getWebhookInfo", {})
        if current.get("url") and current["url"] != url:
            raise SystemExit("A different webhook is already active. No changes.")
        if input("Register webhook for @LekermanOwnerBot? Type YES: ") != "YES":
            raise SystemExit("Cancelled.")
        if api(token, "setWebhook", {"url": url, "secret_token": secret, "allowed_updates": ["message"], "max_connections": 1}) is not True:
            raise SystemExit("Registration not confirmed.")
        print("Webhook registered. Test /start in your private chat.")
    except Exception:
        raise SystemExit("Registration failed; check configuration and network.")

if __name__ == "__main__":
    main()
