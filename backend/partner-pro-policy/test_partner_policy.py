import unittest
from dataclasses import replace
from partner_policy import Evidence, Tariff, Referral, commission, referral_bonus

A = Tariff("v6", "apple", 150_000, True)
O = Tariff("v6", "other", 30_000, True)
R = Tariff("v6", "repair", 50_000, True)
G = Tariff("v6", "gold", None, False)
B = Evidence("apple", "op1", "lead1", "p2", "device1", True, True, True, True)
REF = Referral("p2", "p1", "launch", True, True)


class PartnerPolicyTests(unittest.TestCase):
    def test_paid_apple(self):
        result = commission(B, A)
        self.assertEqual((result.status, result.amount_kopecks, result.operation_key),
                         ("eligible", 150_000, ("buyback", "op1")))

    def test_other_rate_and_same_domain(self):
        result = commission(replace(B, direction="other"), O)
        self.assertEqual(result.amount_kopecks, 30_000)
        self.assertEqual(result.operation_key, commission(B, A).operation_key)

    def test_repair(self):
        result = commission(replace(B, direction="repair", canonical_device_id=None), R)
        self.assertEqual(result.amount_kopecks, 50_000)

    def test_unpaid_incomplete_unconfirmed(self):
        for changes in ({"fully_paid": False}, {"completed": False}, {"confirmed": False}):
            self.assertEqual(commission(replace(B, **changes), A).status, "pending")

    def test_training_no_reward(self):
        self.assertEqual(commission(replace(B, training=True), A).amount_kopecks, 0)

    def test_missing_link(self):
        self.assertEqual(commission(replace(B, verified_link=False), A).status, "review")

    def test_reversal(self):
        self.assertEqual(commission(replace(B, reversed=True), A).status, "review")

    def test_gold_not_approved(self):
        self.assertEqual(commission(replace(B, direction="gold"), G).status, "review")

    def test_gold_approved(self):
        approved = Tariff("gold-v1", "gold", 80_000, True)
        self.assertEqual(commission(replace(B, direction="gold"), approved).amount_kopecks, 80_000)

    def test_diagnostic_and_warranty(self):
        for changes in ({"diagnostic_only": True}, {"warranty_return": True}):
            self.assertEqual(commission(replace(B, direction="repair", **changes), R).amount_kopecks, 0)

    def test_invalid_tariffs(self):
        for amount in (True, 150001, 99999, 1500.0, -1, None):
            self.assertEqual(commission(B, replace(A, amount_kopecks=amount)).status, "review")
        self.assertEqual(commission(B, replace(A, approved=False)).status, "review")
        self.assertEqual(commission(B, O).status, "review")

    def test_missing_device_id(self):
        self.assertEqual(commission(replace(B, canonical_device_id=None), A).status, "review")

    def test_repeat_key(self):
        self.assertEqual(commission(B, A).operation_key, commission(B, A).operation_key)

    def test_referral_3_distinct_devices(self):
        records = [replace(B, operation_id=f"op{i}", canonical_device_id=f"d{i}") for i in range(3)]
        self.assertEqual(referral_bonus(REF, records[:2]).confirmed, 2)
        result = referral_bonus(REF, records)
        self.assertTrue(result.eligible)
        self.assertEqual(result.bonus_kopecks, 100_000)
        self.assertEqual(result.bonus_key, ("launch", "p2"))

    def test_duplicate_purchase_or_device_does_not_count(self):
        records = [B, B, replace(B, operation_id="op2"),
                   replace(B, canonical_device_id="d2")]
        self.assertEqual(referral_bonus(REF, records).confirmed, 1)

    def test_referral_no_repair_gold_other_partner_or_return(self):
        records = [B, replace(B, direction="repair", operation_id="repair1"),
                   replace(B, direction="gold", operation_id="gold1"),
                   replace(B, operation_id="op2", canonical_device_id="d2", partner_id="other"),
                   replace(B, operation_id="op3", canonical_device_id="d3", reversed=True),
                   replace(B, operation_id="op4", canonical_device_id="d4", training=True)]
        self.assertEqual(referral_bonus(REF, records).confirmed, 1)

    def test_self_or_unverified_referral(self):
        for ref in (replace(REF, inviter_partner_id="p2"),
                    replace(REF, campaign_approved=False),
                    replace(REF, verified_at_registration=False)):
            self.assertFalse(referral_bonus(ref, [B]).eligible)


if __name__ == "__main__":
    unittest.main()
