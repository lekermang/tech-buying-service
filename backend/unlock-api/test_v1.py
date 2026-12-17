import os
import sys
import unittest
from unittest.mock import patch, MagicMock
from decimal import Decimal
import json
from urllib.parse import parse_qs

sys.path.insert(0, os.path.dirname(__file__))
import v1

CATALOG = {"LIST": {
    "Check": {"GROUPNAME":"Device checks","GROUPTYPE":"IMEI","SERVICES":{
        "7":{"SERVICEID":7,"SERVICENAME":"Device carrier check","CREDIT":"0.25","TIME":"1 hour"}
    }},
    "Server": {"GROUPNAME":"Server","GROUPTYPE":"SERVER","SERVICES":{
        "7":{"SERVICEID":7,"SERVICENAME":"Software configuration","CREDIT":"5.00","TIME":"1 day"},
        "8":{"SERVICEID":8,"SERVICENAME":"FRP bypass","CREDIT":"2.00"}
    }}
}}
GOOD = {"name":"Тест","phone":"+7 (900) 000-00-00","model":"iPhone","category":"operator","consent":True,"ownership":True}

class V1Tests(unittest.TestCase):
    def test_account(self):
        self.assertEqual(v1.account_info({"AccountInfo":{"credit":"$25.50 USD","creditraw":"25.50","currency":"USD"}}),
                         (Decimal("25.50"),"USD"))
    def test_invalid_account(self):
        with self.assertRaises(ValueError):v1.account_info({"AccountInfo":{"credit":"USD"}})
    def test_money(self):
        for value in ("NaN","Infinity","-10","100000000",None):
            self.assertIsNone(v1.amount(value))
    def test_combined_catalog_and_id_namespace(self):
        rows=v1.parse_catalog(CATALOG)
        self.assertEqual([r["code"] for r in rows],["IMEI:7","SERVER:7","SERVER:8"])
        self.assertEqual(rows[1]["supplier_price"],Decimal("5.00"))
    def test_protected_service(self):
        self.assertTrue(v1.parse_catalog(CATALOG)[2]["restricted"])
    def test_unknown_type_and_empty(self):
        rows=v1.parse_catalog({"LIST":{"Group":{"SERVICES":{"1":{"SERVICENAME":"Check","CREDIT":"1"}}}}})
        self.assertEqual(rows[0]["kind"],"UNKNOWN")
        with self.assertRaises(ValueError):v1.parse_catalog({"LIST":{}})
    def test_request_form(self):
        self.assertEqual(v1.validate_inquiry(GOOD)[1],"+79000000000")
    def test_missing_ownership(self):
        with self.assertRaises(ValueError):v1.validate_inquiry({**GOOD,"ownership":False})
    def test_missing_consent(self):
        with self.assertRaises(ValueError):v1.validate_inquiry({**GOOD,"consent":False})
    def test_honeypot(self):
        with self.assertRaises(ValueError):v1.validate_inquiry({**GOOD,"website":"spam"})
    def test_no_imei_notes(self):
        with self.assertRaises(ValueError):v1.validate_inquiry({**GOOD,"notes":"123456789012345"})
    def test_tracking_token(self):
        token,digest=v1.issue_lookup(); token2,digest2=v1.issue_lookup()
        self.assertNotEqual(token,token2);self.assertNotEqual(digest,digest2);self.assertNotEqual(token,digest);self.assertEqual(len(digest),64)
    def test_disabled_default(self):
        cur=MagicMock()
        cur.fetchone.side_effect=[(False,None,None,None,None),(5,)]
        self.assertEqual(v1.ready(cur),(False,5))
    def test_stale_catalog(self):
        cur=MagicMock()
        cur.fetchone.side_effect=[(True,"old",None,"USD",False),(5,)]
        self.assertFalse(v1.ready(cur)[0])
    def test_error_hides_catalog(self):
        cur=MagicMock()
        cur.fetchone.side_effect=[(True,"recent","error","USD",True),(5,)]
        self.assertFalse(v1.ready(cur)[0])
    def test_no_approved_services(self):
        cur=MagicMock()
        cur.fetchone.side_effect=[(True,"recent",None,"USD",True),(0,)]
        self.assertFalse(v1.ready(cur)[0])
    def test_live_and_approved(self):
        cur=MagicMock()
        cur.fetchone.side_effect=[(True,"recent",None,"USD",True),(2,)]
        self.assertTrue(v1.ready(cur)[0])
    def test_provider_order_not_allowed(self):
        with self.assertRaises(ValueError):v1.call("placeimeiorder")
    def test_rest_form_parameters(self):
        fake=MagicMock()
        fake.__enter__.return_value.read.return_value=json.dumps({"SUCCESS":[{"STATUS":"4"}]}).encode()
        with patch.dict(os.environ,{"DHRU_USERNAME":"test","GSMSM_API_KEY":"fake-test-key"}),patch.object(v1.request,"urlopen",return_value=fake) as req:
            self.assertEqual(v1.call("getimeiorder",{"ID":123}),{"STATUS":"4"})
            sent=req.call_args.args[0]
            self.assertEqual(sent.full_url,"https://3gsm.ru/api/v1")
            self.assertEqual(parse_qs(sent.data.decode())["parameters[ID]"],["123"])
    def test_provider_error(self):
        fake=MagicMock()
        fake.__enter__.return_value.read.return_value=b'{"ERROR":[{"MESSAGE":"ignored"}]}'
        with patch.dict(os.environ,{"DHRU_USERNAME":"test","GSMSM_API_KEY":"fake-test-key"}),patch.object(v1.request,"urlopen",return_value=fake):
            with self.assertRaises(ValueError):v1.call("accountinfo")
    def test_public_catalog_never_exposes_wholesale(self):
        cur=MagicMock();cur.fetchone.side_effect=[(True,"recent",None,"USD",True),(1,)]
        cur.fetchall.return_value=[("IMEI:7","Проверка","diagnostics",Decimal("300"),"1 hour")]
        result=v1.public_catalog(cur)[0]
        self.assertEqual(set(result),{"id","title","category","price_rub","eta"})

if __name__=="__main__":unittest.main()
