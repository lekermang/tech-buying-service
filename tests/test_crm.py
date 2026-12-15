import base64
import hashlib
import importlib.util
import json
import os
import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import patch


def load(name):
    spec = importlib.util.spec_from_file_location(name, f"backend/{name}/index.py")
    mod = importlib.util.module_from_spec(spec)
    with patch.dict(os.environ, {"DATABASE_URL": "unused"}, clear=True):
        spec.loader.exec_module(mod)
    return mod


ev = load("sl-evaluator")
auth = load("employee-auth")
lead = load("send-lead")


def post(**data):
    return {"httpMethod": "POST", "body": json.dumps(data)}


class Pricing(unittest.TestCase):
    def setUp(self):
        self.item = dict(model="test", brand="example", category="смартфон",
                         storage="128", battery="90", condition="хорошее", kit="полный", region="Калуга")
        self.sales = [dict(self.item, price=p, sale_id=str(i), verified=True, currency="RUB",
                           sold_at=datetime.now(timezone.utc).isoformat())
                      for i, p in enumerate([12000, 11500, 11000, 10500, 10000])]

    def quote(self):
        with patch.dict(os.environ, VERIFIED_SALES_JSON=json.dumps(self.sales), TARGET_MARGIN_PERCENT="20"):
            return json.loads(ev.evaluate(self.item)["body"])

    def test_prices(self):
        q = self.quote()
        self.assertEqual((q["recommended_buy"], q["recommended_sell"]), (8800, 11000))

    def test_reject_unreliable(self):
        for change in [dict(verified=False), dict(sale_id="1"), dict(storage="64"),
                       dict(price=99999), dict(currency="USD"), dict(price=True),
                       dict(sold_at=(datetime.now(timezone.utc)-timedelta(days=31)).isoformat()),
                       dict(sold_at="bad"), dict(battery="89")]:
            with self.subTest(change=change):
                old = self.sales[0]
                self.sales[0] = dict(old, **change)
                self.assertEqual(self.quote()["status"], "manual_review")
                self.sales[0] = old

    def test_missing_source(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertNotIn("recommended_buy", json.loads(ev.evaluate(dict(self.item, sales=self.sales))["body"]))

    def test_no_session(self):
        for action in ("history", "evaluate", "recognize_photo"):
            self.assertEqual(ev.handler(post(action=action), None)["statusCode"], 401)

    def test_photo(self):
        photo = dict(photo_base64=base64.b64encode(bytes.fromhex("ffd8ff00")).decode())
        with patch.object(ev, "OPENAI_KEY", "fake"), patch.object(ev, "call_openai") as ai:
            self.assertEqual(ev.recognize_photo(dict(photo_base64="invalid"))["statusCode"], 400)
            ai.assert_not_called()
            ai.return_value = json.dumps(dict(confidence="высокая", battery="90", price=123))
            data = json.loads(ev.recognize_photo(photo)["body"])
            self.assertNotIn("price", data)
            self.assertEqual(data["battery"], "90")
            ai.side_effect = TimeoutError("sensitive")
            self.assertNotIn("sensitive", ev.recognize_photo(photo)["body"])


class Staff(unittest.TestCase):
    def test_credentials(self):
        h = auth.hash_pw("sample")
        self.assertNotEqual(h, auth.hash_pw("sample"))
        self.assertTrue(auth.matches("sample", h, "password"))
        self.assertFalse(auth.matches("sample", h, "pin"))
        self.assertFalse(auth.matches("sample", "CHANGE_ME", "password"))
        old = hashlib.sha256(b"pin:1234").hexdigest()
        self.assertTrue(auth.matches("1234", old, "pin"))
        self.assertFalse(auth.matches("1235", old, "pin"))

    @patch.object(auth, "get_conn")
    def test_ticket(self, connect):
        cur = connect.return_value.cursor.return_value
        cur.fetchone.return_value = (1, "test", "owner", auth.hash_pw("test"), None, None)
        response = auth.handler(post(action="login", login="test", password="test"), None)
        ticket = json.loads(response["body"])["pin_ticket"]
        self.assertEqual(cur.execute.call_args.args[1][0], auth.ticket_digest(ticket))
        self.assertNotEqual(ticket, auth.ticket_digest(ticket))

    @patch.object(auth, "get_conn")
    def test_revocation(self, connect):
        cur = connect.return_value.cursor.return_value
        cur.fetchone.side_effect = [(1, "test", "test", "staff", None, None, None), None]
        self.assertTrue(auth.get_employee_by_token("test"))
        self.assertIsNone(auth.get_employee_by_token("test"))
        self.assertIn("pin_pending=false", cur.execute.call_args.args[0])


    @patch.object(auth, "get_conn")
    def test_owner_pin_checked_against_record(self, connect):
        cur = connect.return_value.cursor.return_value
        cur.fetchone.return_value = (1, "test", "owner", auth.hash_pin("123456"), 0, None)
        args = dict(action="verify_pin", pin_ticket="fake")
        self.assertEqual(auth.handler(post(**args, pin="123455"), None)["statusCode"], 401)
        self.assertEqual(auth.handler(post(**args, pin="123456"), None)["statusCode"], 200)

    @patch.dict(os.environ, DATABASE_URL="unused")
    def test_repair_owner(self):
        repair = load("repair-admin")
        event = {"headers": {"X-Employee-Token": "fake"}}
        with patch.object(repair.psycopg2, "connect") as connect:
            cur = connect.return_value.cursor.return_value
            cur.fetchone.side_effect = [("staff",), ("owner",)]
            self.assertFalse(repair.is_owner(event))
            self.assertTrue(repair.is_owner(event))
            self.assertEqual(cur.execute.call_args.args[1], ("fake",))

    def test_public_price(self):
        deals = load("safe-deals")
        self.assertEqual(deals.action_ai_price({"productTitle": "test"})["statusCode"], 422)


class Leads(unittest.TestCase):
    def test_bad_contact(self):
        self.assertEqual(lead.handler(post(name="Example", phone="---"), None)["statusCode"], 400)

    @patch.dict(os.environ, DATABASE_URL="unused", TELEGRAM_BOT_TOKEN="unused", TELEGRAM_CHAT_ID="unused")
    @patch.object(lead.psycopg2, "connect")
    @patch.object(lead, "_send_push_event")
    def test_no_false_success(self, push, connect):
        conn = connect.return_value
        conn.commit.side_effect = RuntimeError("db")
        response = lead.handler(post(name="O'Example", phone="+70000000000"), None)
        self.assertEqual(response["statusCode"], 503)
        self.assertNotIn("O'Example", conn.cursor.return_value.execute.call_args_list[0].args[0])
        conn.close.assert_called_once()
        push.assert_not_called()
