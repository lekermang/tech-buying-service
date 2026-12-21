from dataclasses import replace
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import unittest
from partner_repair_quote import MobaPart, price_advice, settlement

class RepairPolicyTests(unittest.TestCase):
    def setUp(self):
        self.now=datetime(2026,12,21,12,tzinfo=timezone.utc)
        self.part=MobaPart("synthetic-1","MOBA_KALUGA",Decimal("2500"),self.now,True,True,True)
    def quote(self, part):
        return price_advice(part, now=self.now, max_age=timedelta(hours=1))
    def test_exact_markup(self):
        q=self.quote(self.part)
        self.assertEqual(q["repair_price"],Decimal("4500"))
        self.assertEqual(q["potential_commission"],Decimal("500"))
    def test_unknown_stale_or_incompatible(self):
        for part in (None, replace(self.part, compatibility_confirmed=False),
                     replace(self.part, availability_confirmed=False),
                     replace(self.part, raw_supplier_price_verified=False),
                     replace(self.part, observed_at=self.now-timedelta(hours=2)),
                     replace(self.part, supplier_price=Decimal("NaN"))):
            with self.subTest(part=part):
                q=self.quote(part)
                self.assertIsNone(q["repair_price"])
                self.assertEqual(q["diagnostic_fee"],Decimal("500"))
    def test_diagnostic_only(self):
        q=settlement(repair_completed=False,fully_paid=True,diagnostic_performed=True)
        self.assertEqual(q["diagnostic_fee"],Decimal("500"))
        self.assertEqual(q["commission"],0)
    def test_repair_waived_credit(self):
        q=settlement(repair_completed=True,fully_paid=True,diagnostic_performed=True,
                     diagnostic_already_paid=500,actual_repair_price=4500)
        self.assertEqual(q["diagnostic_fee"],0)
        self.assertEqual(q["due_after_diagnostic_credit"],4000)
        self.assertEqual(q["commission"],500)
    def test_no_payment_or_warranty_or_no_diagnostics(self):
        q=settlement(repair_completed=True,fully_paid=False,diagnostic_performed=True,actual_repair_price=4500)
        self.assertEqual(q["commission"],0)
        q=settlement(repair_completed=False,fully_paid=False,diagnostic_performed=False)
        self.assertEqual(q["diagnostic_fee"],0)
        q=settlement(repair_completed=True,fully_paid=True,diagnostic_performed=False,warranty_return=True,actual_repair_price=4500)
        self.assertEqual(q["commission"],0)
if __name__=="__main__":
    unittest.main()
