"""Contract checks with connection mocks; no supplier calls or real database writes."""
import sys
import types
import os
import unittest
import json
from unittest.mock import MagicMock, patch

if "psycopg2" not in sys.modules:
    try:
        import psycopg2
    except ImportError:
        sys.modules["psycopg2"] = types.SimpleNamespace(connect=MagicMock())

import index as gateway

def post(action,headers=None,**body):
    return {"httpMethod":"POST","body":json.dumps({"action":action,**body}),"headers":headers or {}}

class GatewayTests(unittest.TestCase):
    def test_paid_order_disabled(self):
        self.assertEqual(gateway.handler(post("createOrder"),None)["statusCode"],403)
    def test_self_credit_disabled(self):
        self.assertEqual(gateway.handler(post("addTransaction",amount=100),None)["statusCode"],403)
    def test_supplier_balance_disabled_for_clients(self):
        self.assertEqual(gateway.handler({"httpMethod":"GET","queryStringParameters":{"action":"getBalance"}},None)["statusCode"],403)
    def test_wrong_method(self):
        self.assertEqual(gateway.handler({"httpMethod":"GET","queryStringParameters":{"action":"request"}},None)["statusCode"],405)
    def test_no_old_admin_header(self):
        cur=MagicMock()
        self.assertFalse(gateway.owner(cur,{"headers":{"X-Admin-Token":"fake"}}))
        cur.execute.assert_not_called()
    def test_role_checked_in_sql(self):
        cur=MagicMock();cur.fetchone.return_value=None
        self.assertFalse(gateway.owner(cur,{"headers":{"X-Employee-Token":"example"}}))
        sql,args=cur.execute.call_args.args
        self.assertIn("role='owner'",sql)
        self.assertIn("token_expires_at>NOW()",sql)
        self.assertEqual(args,("example",))
    def test_owner_requires_row(self):
        cur=MagicMock();cur.fetchone.return_value=(1,)
        self.assertTrue(gateway.owner(cur,{"headers":{"X-Employee-Token":"example"}}))
    def test_no_admin_overview_without_token(self):
        conn=MagicMock()
        with patch.dict(os.environ,{"DATABASE_URL":"fake"}),patch.object(gateway.psycopg2,"connect",return_value=conn):
            result=gateway.handler(post("adminOverview"),None)
        self.assertEqual(result["statusCode"],403)
    def test_legacy_status_restricted_by_client(self):
        conn=MagicMock();cur=conn.cursor.return_value.__enter__.return_value
        cur.fetchone.side_effect=[(19,),None]
        with patch.dict(os.environ,{"DATABASE_URL":"fake"}),patch.object(gateway.psycopg2,"connect",return_value=conn),patch.object(gateway.v1,"call") as call:
            result=gateway.handler(post("refreshStatus",{"X-Client-Token":"fake"},local_id=5,gsm_order_id="999"),None)
        self.assertEqual(result["statusCode"],404);call.assert_not_called()

if __name__=="__main__":unittest.main()
