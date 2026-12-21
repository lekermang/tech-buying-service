"""Offline synthetic fixtures, no market quote or banking activity."""
import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from partner_quote import GoldQuote, QuoteUnavailable, advisory_offer


class GoldQuoteTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 21, 12, tzinfo=timezone.utc)
        self.quote = GoldQuote("MOEX_GLDRUB_TOM", Decimal("10000"),
                               self.now - timedelta(minutes=2),
                               self.now - timedelta(minutes=1),
                               "open", "live", "synthetic-1")
        self.params = dict(now=self.now, max_age=timedelta(minutes=20),
                           purity=585, net_alloy_weight_g="10",
                           discount_percent=15, deduction_rub_per_gram=0)

    def test_staff_rounding_and_amount(self):
        result = advisory_offer(self.quote, **self.params)
        self.assertEqual(result["offer_rub_per_gram"], "4973")
        self.assertEqual(result["estimated_total_rub"], "49730.00")
        self.assertTrue(result["provisional"])

    def test_other_purity_and_deduction(self):
        result = advisory_offer(self.quote, **dict(self.params, purity=750,
                                net_alloy_weight_g="2.5", deduction_rub_per_gram=20))
        self.assertEqual(result["offer_rub_per_gram"], "6355")
        self.assertEqual(result["estimated_total_rub"], "15887.50")

    def test_reject_reference_and_invalid_data(self):
        for quote in (
            replace(self.quote, source="CBR_ACCOUNTING"),
            replace(self.quote, source="hardcoded"),
            replace(self.quote, market_state="closed"),
            replace(self.quote, publication_mode="unknown"),
            replace(self.quote, price_rub_per_fine_gram=Decimal("NaN")),
            replace(self.quote, observed_at=self.now - timedelta(hours=1)),
            replace(self.quote, received_at=self.now + timedelta(seconds=1)),
            replace(self.quote, quote_id=""),
        ):
            with self.subTest(quote=quote), self.assertRaises(QuoteUnavailable):
                advisory_offer(quote, **self.params)

    def test_delay_explicit(self):
        quote = replace(self.quote, publication_mode="delayed")
        with self.assertRaises(QuoteUnavailable):
            advisory_offer(quote, **self.params)
        result = advisory_offer(quote, **dict(self.params, allow_delayed=True))
        self.assertEqual(result["publication_mode"], "delayed")

    def test_invalid_inputs(self):
        for overrides in ({"purity": 0}, {"purity": "585.5"}, {"purity": None},
                          {"net_alloy_weight_g": 0}, {"discount_percent": -1},
                          {"deduction_rub_per_gram": 100000}, {"max_age": timedelta(0)}):
            with self.subTest(overrides=overrides), self.assertRaises(QuoteUnavailable):
                advisory_offer(self.quote, **dict(self.params, **overrides))


if __name__ == "__main__":
    unittest.main()
