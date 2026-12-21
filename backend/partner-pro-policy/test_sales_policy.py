from dataclasses import replace
from datetime import datetime,timedelta,timezone
import unittest
from sales_policy import Offer,SaleEvidence,quote,sale_reward

NOW=datetime(2026,12,21,15,tzinfo=timezone.utc)
O=Offer("sku","version-1",4410000,True,True,"on_order",NOW+timedelta(days=1))
Q=quote(O,4900000,NOW)
E=SaleEvidence("line-1","lead-1","partner-1","sku","version-1",4900000,True,True,True,True)

class SalesPolicyTests(unittest.TestCase):
    def test_store_share_and_partner_spread(self):
        self.assertEqual(Q.store_minimum_kopecks,4610000)
        self.assertEqual(Q.potential_partner_kopecks,290000)
        self.assertEqual(sale_reward(Q,E).amount_kopecks,290000)
    def test_below_floor(self): self.assertIsNone(quote(O,4609999,NOW))
    def test_floor_no_manager_reward(self):
        q=quote(O,4610000,NOW)
        self.assertEqual(sale_reward(q,replace(E,actual_paid_kopecks=4610000)).amount_kopecks,0)
    def test_unknown_stale_unapproved_not_new(self):
        for changed in ({"base_kopecks":None},{"valid_until":NOW},{"approved_for_sale":False},{"confirmed_new":False}):
            self.assertIsNone(quote(replace(O,**changed),4900000,NOW))
    def test_payment_and_handover_required(self):
        for field in ("paid_in_full","handed_over"):
            self.assertEqual(sale_reward(Q,replace(E,**{field:False})).status,"pending")
    def test_reapprove_price_change(self):
        self.assertEqual(sale_reward(Q,replace(E,actual_paid_kopecks=4890000)).status,"review")
        self.assertEqual(sale_reward(Q,replace(E,snapshot_id="version-2")).status,"review")
    def test_training_reversal_or_missing_link(self):
        for change in ({"training":True},{"reversed":True},{"verified_link":False},{"owner_price_confirmed":False}):
            self.assertEqual(sale_reward(Q,replace(E,**change)).amount_kopecks,0)
    def test_stable_sale_key(self):
        self.assertEqual(sale_reward(Q,E).key,("sale","line-1"))
        self.assertNotEqual(sale_reward(Q,E).key,sale_reward(Q,replace(E,sale_line_id="line-2")).key)
if __name__=="__main__":unittest.main()
