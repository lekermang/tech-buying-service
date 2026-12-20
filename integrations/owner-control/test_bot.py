import unittest
from bot import authorized, handle, keyboard

OWNER = 123456789

def update(user=OWNER, chat_type="private", chat_id=OWNER, text="/start", is_bot=False):
    return {"message": {"from": {"id": user, "is_bot": is_bot},
                        "chat": {"id": chat_id, "type": chat_type}, "text": text}}

class OwnerBotTests(unittest.TestCase):
    def test_owner(self):
        self.assertTrue(authorized(update()["message"], OWNER))
        self.assertEqual(handle(update(), OWNER)["chat_id"], OWNER)
    def test_other_user(self):
        self.assertIsNone(handle(update(user=9, chat_id=9), OWNER))
    def test_group(self):
        self.assertIsNone(handle(update(chat_type="group"), OWNER))
    def test_wrong_chat(self):
        self.assertIsNone(handle(update(chat_id=9), OWNER))
    def test_bot_sender(self):
        self.assertIsNone(handle(update(is_bot=True), OWNER))
    def test_non_message(self):
        self.assertIsNone(handle({"callback_query": {}}, OWNER))
    def test_status(self):
        self.assertIn("не подключена", handle(update(text="/status"), OWNER)["text"])
    def test_links(self):
        self.assertEqual(sum(map(len, keyboard()["inline_keyboard"])), 8)
        self.assertTrue(all(b["url"].startswith("https://skypka24.com/")
                            for row in keyboard()["inline_keyboard"] for b in row))

if __name__ == "__main__":
    unittest.main()
