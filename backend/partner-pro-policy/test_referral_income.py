import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from partner_policy import Evidence, Referral, Tariff
from referral_income import Activation, SettledPurchase, SourceCommission, qualify, continuation_bonus, sale_continuation_bonus
from sales_policy import Offer, SaleEvidence, quote

REF = Referral("p2", "p1", "launch", True, True)
APPLE = Tariff("v6", "apple", 150_000, True)
OTHER = Tariff("v6", "other", 30_000, True)
REPAIR = Tariff("v6", "repair", 50_000, True)
BASE = Evidence("apple", "op4", "lead4", "p2", "device4", True, True, True, True)
PURCHASES = [SettledPurchase(replace(BASE,operation_id=f"op{i}",canonical_device_id=f"device{i}"),i) for i in range(1,4)]
ACTIVE = qualify(REF, PURCHASES)
SOURCE = SourceCommission("entry4","p2","own_trade_commission",150_000,4,True)


class ReferralContinuationTests(unittest.TestCase):
    def calculate(self, evidence=BASE, tariff=APPLE, source=SOURCE, ref=REF, activation=ACTIVE):
        return continuation_bonus(ref, activation, evidence, tariff, source)

    def test_activation_only_after_three_distinct(self):
        self.assertIsNone(qualify(REF,PURCHASES[:2]))
        self.assertEqual(ACTIVE.third_settlement_sequence,3)
        self.assertEqual(ACTIVE.qualification_keys,("op1","op2","op3"))

    def test_qualification_has_stable_sorted_order_and_duplicates(self):
        self.assertEqual(qualify(REF,[PURCHASES[2],PURCHASES[0],PURCHASES[0],PURCHASES[1]]),ACTIVE)
        self.assertIsNone(qualify(REF,[PURCHASES[0],PURCHASES[0],PURCHASES[1]]))

    def test_wrong_purchase_cannot_qualify(self):
        for change in ({"direction":"repair"},{"training":True},{"reversed":True},{"fully_paid":False},{"partner_id":"other"}):
            self.assertIsNone(qualify(REF,[*PURCHASES[:2],replace(PURCHASES[2],evidence=replace(PURCHASES[2].evidence,**change))]))

    def test_self_or_unverified_qualification(self):
        self.assertIsNone(qualify(replace(REF,inviter_partner_id="p2"),PURCHASES))
        self.assertIsNone(qualify(replace(REF,verified_at_registration=False),PURCHASES))

    def test_conflicting_sequence_rejected(self):
        self.assertIsNone(qualify(REF,[*PURCHASES[:2],replace(PURCHASES[2],settlement_sequence=2)]))

    def test_fourth_apple_company_extra_45_rub(self):
        decision=self.calculate()
        self.assertEqual((decision.status,decision.amount_kopecks,decision.payee_id),("eligible",4500,"p1"))
        self.assertEqual(SOURCE.amount_kopecks,150000)

    def test_after_third_other_and_repair(self):
        self.assertEqual(self.calculate(evidence=replace(BASE,direction="other"),tariff=OTHER,source=replace(SOURCE,amount_kopecks=30000)).amount_kopecks,900)
        self.assertEqual(self.calculate(evidence=replace(BASE,direction="repair"),tariff=REPAIR,source=replace(SOURCE,amount_kopecks=50000)).amount_kopecks,1500)

    def test_no_retroactive_bonus_even_if_posted_later(self):
        for seq in (1,2,3):
            self.assertEqual(self.calculate(source=replace(SOURCE,settlement_sequence=seq)).amount_kopecks,0)
        self.assertEqual(self.calculate(evidence=replace(BASE,operation_id="op3")).amount_kopecks,0)

    def test_before_activation_no_money(self):
        self.assertEqual(self.calculate(activation=None).status,"pending")

    def test_no_cascading_or_other_bonuses(self):
        for category in ("referral_1000","referral_3_percent","payout","registration","adjustment"):
            self.assertEqual(self.calculate(source=replace(SOURCE,category=category)).amount_kopecks,0)
        self.assertEqual(self.calculate(source=replace(SOURCE,beneficiary_id="grandchild"),evidence=replace(BASE,partner_id="grandchild")).amount_kopecks,0)

    def test_self_and_disabled_campaign(self):
        self.assertEqual(self.calculate(ref=replace(REF,inviter_partner_id="p2")).amount_kopecks,0)
        self.assertEqual(self.calculate(ref=replace(REF,campaign_approved=False)).amount_kopecks,0)

    def test_unpaid_training_unapproved_gold(self):
        self.assertEqual(self.calculate(evidence=replace(BASE,fully_paid=False)).amount_kopecks,0)
        self.assertEqual(self.calculate(evidence=replace(BASE,training=True)).amount_kopecks,0)
        self.assertEqual(self.calculate(evidence=replace(BASE,direction="gold"),tariff=Tariff("g","gold",None,False)).amount_kopecks,0)

    def test_unapproved_or_mismatched_entry(self):
        self.assertEqual(self.calculate(source=replace(SOURCE,approved=False)).status,"pending")
        self.assertEqual(self.calculate(source=replace(SOURCE,amount_kopecks=1)).status,"review")

    def test_reversal_and_suspension_require_review(self):
        self.assertEqual(self.calculate(source=replace(SOURCE,reversed=True)).status,"review")
        self.assertEqual(self.calculate(activation=replace(ACTIVE,active=False)).status,"review")

    def test_same_entry_same_unique_key(self):
        self.assertEqual(self.calculate().reward_key,self.calculate().reward_key)
        self.assertEqual(self.calculate().reward_key,self.calculate(source=replace(SOURCE,ledger_id="entry5")).reward_key)
        self.assertNotEqual(self.calculate().reward_key,self.calculate(evidence=replace(BASE,operation_id="op5"),source=replace(SOURCE,ledger_id="entry5",settlement_sequence=5)).reward_key)

    def test_half_up_kopeck(self):
        tariff=replace(APPLE,amount_kopecks=100050)
        result=self.calculate(tariff=tariff,source=replace(SOURCE,amount_kopecks=100050))
        self.assertEqual(result.amount_kopecks,3002)


NOW = datetime(2026,12,21,15,tzinfo=timezone.utc)
OFFER = Offer("sku","snap",4410000,True,True,"on_order",NOW+timedelta(days=1))
QUOTE = quote(OFFER,4900000,NOW)
SALE = SaleEvidence("op4","sale-lead","p2","sku","snap",4900000,True,True,True,True)
SALE_SOURCE = SourceCommission("sale-entry","p2","own_trade_commission",290000,4,True)


class SaleReferralTests(unittest.TestCase):
    def calculate(self, evidence=SALE, source=SALE_SOURCE, ref=REF, activation=ACTIVE, q=QUOTE, boundary=3):
        return sale_continuation_bonus(ref, activation, q, evidence, source,
                                       sales_effective_after_sequence=boundary)

    def test_paid_sale_2900_to_manager_extra_87_to_inviter(self):
        d=self.calculate()
        self.assertEqual((d.status,d.amount_kopecks,d.payee_id),("eligible",8700,"p1"))
        self.assertEqual(SALE_SOURCE.amount_kopecks,290000)
        self.assertEqual(d.reward_key,("launch","p2","sale","op4"))

    def test_sale_does_not_replace_buyback(self):
        self.assertIsNone(qualify(REF,[*PURCHASES[:2],replace(PURCHASES[2],evidence=replace(BASE,direction="sale"))]))
        self.assertEqual(self.calculate(activation=None).amount_kopecks,0)

    def test_launch_boundary(self):
        for boundary in (None,4,5,-1,True):
            self.assertEqual(self.calculate(boundary=boundary).amount_kopecks,0)
        self.assertEqual(self.calculate(source=replace(SALE_SOURCE,settlement_sequence=3)).amount_kopecks,0)
        self.assertEqual(self.calculate(boundary=0).amount_kopecks,8700)

    def test_no_payment_or_handover_no_bonus(self):
        for field in ("paid_in_full","handed_over","verified_link","owner_price_confirmed"):
            self.assertEqual(self.calculate(evidence=replace(SALE,**{field:False})).amount_kopecks,0)
        self.assertEqual(self.calculate(evidence=replace(SALE,training=True)).amount_kopecks,0)

    def test_no_reward_at_minimum_or_changed_price(self):
        floor=quote(OFFER,4610000,NOW)
        self.assertEqual(self.calculate(q=floor,evidence=replace(SALE,actual_paid_kopecks=4610000),
            source=replace(SALE_SOURCE,amount_kopecks=0)).amount_kopecks,0)
        self.assertEqual(self.calculate(evidence=replace(SALE,actual_paid_kopecks=4890000)).status,"review")

    def test_not_turnover_unapproved_or_referral_bonus(self):
        self.assertEqual(self.calculate(source=replace(SALE_SOURCE,amount_kopecks=4900000)).status,"review")
        self.assertEqual(self.calculate(source=replace(SALE_SOURCE,approved=False)).status,"pending")
        for category in ("referral_1000","referral_3_percent","payout","registration","adjustment"):
            self.assertEqual(self.calculate(source=replace(SALE_SOURCE,category=category)).amount_kopecks,0)

    def test_no_second_level_or_self_referral(self):
        self.assertEqual(self.calculate(evidence=replace(SALE,partner_id="p3"),
            source=replace(SALE_SOURCE,beneficiary_id="p3")).amount_kopecks,0)
        self.assertEqual(self.calculate(ref=replace(REF,inviter_partner_id="p2")).amount_kopecks,0)
        self.assertEqual(self.calculate(ref=replace(REF,campaign_approved=False)).amount_kopecks,0)

    def test_returns_and_suspension_require_review(self):
        self.assertEqual(self.calculate(evidence=replace(SALE,reversed=True)).status,"review")
        self.assertEqual(self.calculate(source=replace(SALE_SOURCE,reversed=True)).status,"review")
        self.assertEqual(self.calculate(activation=replace(ACTIVE,active=False)).status,"review")

    def test_retries_and_domains(self):
        key=self.calculate().reward_key
        self.assertEqual(key,self.calculate(source=replace(SALE_SOURCE,ledger_id="retry")).reward_key)
        self.assertNotEqual(key,self.calculate(evidence=replace(SALE,sale_line_id="op5")).reward_key)
        self.assertNotEqual(key,continuation_bonus(REF,ACTIVE,BASE,APPLE,SOURCE).reward_key)
        self.assertEqual(continuation_bonus(REF,ACTIVE,replace(BASE,direction="sale"),APPLE,SOURCE).amount_kopecks,0)

if __name__ == "__main__":
    unittest.main()
