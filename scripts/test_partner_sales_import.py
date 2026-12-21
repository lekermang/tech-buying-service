import unittest
from partner_sales_import import parse_catalog

AT="2026-12-21T18:34:00+03:00"
SAMPLE="""[21.12.2026 18:33] Supplier: Актуальное наличие и цены с гарантией 14 дней
✅ - В наличии
🚗 - Под заказ (при заказе до 17:00 - привозим на следующий день)
Категория: Test Phones
Phone eSIM
🇺🇸 Phone 256 Black - 44100 🚗 📸 (https://example.com/photo)
🇺🇸 Phone 256 Blue - 45000 ✅ 📸
Phone 256 White - Цену уточняйте✅
🇺🇸 (Active) Phone 512 Black - 60000 ✅
[21.12.2026 18:33] Supplier: 🇺🇸 Phone 512 Blue - 61000 🚗
Phone nanoSIM+eSIM
🇪🇺 Phone 256 Black - 47000 ✅
"""
class ImportTests(unittest.TestCase):
    def test_parse(self):
        r=parse_catalog(SAMPLE,AT)
        self.assertEqual(r["stats"]["unique_rows"],6)
        self.assertEqual(r["stats"]["priced"],5)
        self.assertEqual(r["stats"]["unknown_price"],1)
        self.assertEqual(r["items"][0]["store_minimum_rub"],46100)
        self.assertEqual(r["items"][0]["section"],"Phone eSIM")
        self.assertNotEqual(r["items"][0]["import_id"],r["items"][-1]["import_id"])
        self.assertTrue(r["items"][3]["condition_review"])
        self.assertTrue(r["internal_only"])
        self.assertFalse(r["published"])
    def test_unknown_not_fabricated(self):
        r=parse_catalog(SAMPLE,AT)
        self.assertIsNone(r["items"][2]["store_minimum_rub"])
    def test_duplicate_conflict(self):
        text="Категория: Test\nPhone - 10000 ✅\nPhone - 11000 🚗"
        r=parse_catalog(text,AT)
        self.assertEqual(r["stats"]["unique_rows"],1)
        self.assertEqual(r["items"][0]["state"],"conflicting_duplicate_review")
    def test_invalid_time(self):
        with self.assertRaises(ValueError):parse_catalog(SAMPLE,"2026-12-21T15:00:00")
if __name__=="__main__":unittest.main()
