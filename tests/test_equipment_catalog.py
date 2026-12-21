"""Synthetic fixture tests; no account, network, real inventory or finance."""
import importlib.util
import pathlib
import unittest
from unittest.mock import patch

P = pathlib.Path(__file__).resolve().parents[1] / "backend/slshop/equipment_catalog.py"
spec = importlib.util.spec_from_file_location("equipment_catalog", P)
cat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cat)


def feature(label, value):
    return {"Feature": {"Name": {"Value": label}}, "PresentationValue": value}


def fixture(brand="Dell", part="TEST-LAPTOP-1", category="Laptops", features=None):
    return {"msg": "OK", "data": {
        "GeneralInfo": {"Brand": brand, "BrandPartCode": part, "IcecatId": 123,
                        "ProductName": "Fixture", "GTIN": ["5397184119709"],
                        "Category": {"Name": {"Value": category}}},
        "FeaturesGroups": [{"Features": features or []}],
        "DemoAccount": False,
    }}


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.q = cat.query_identity("Dell", "TEST-LAPTOP-1")
        self.response = fixture(features=[
            feature("Processor model", "Test CPU"), feature("Internal memory", "8 GB"),
            feature("Maximum internal memory", "64 GB"), feature("Total SSD capacity", "256 GB"),
            feature("Total storage capacity", "256 GB"),
            feature("Discrete graphics card model", "Test GPU"),
            feature("On-board graphics card model", "Test iGPU"),
            feature("Display diagonal", '15.6"'), feature("Display resolution", "1920 x 1080")
        ])

    def test_exact_laptop_and_slug(self):
        model = cat.normalize_response(self.response, self.q)
        self.assertTrue(model["found"])
        self.assertEqual(model["category_slug_hint"], "laptop_dell")
        self.assertEqual(model["factory_specs"]["ram"], "8 GB")
        self.assertNotIn("storage", model["factory_specs"])
        self.assertNotIn("integrated_gpu", model["factory_specs"])

    def test_used_laptop_does_not_invent_current_ram_and_ssd(self):
        model = cat.normalize_response(self.response, self.q)
        draft = cat.draft_specs(model)
        self.assertNotIn("8 GB", draft["specs"])
        self.assertNotIn("256 GB", draft["specs"])
        self.assertIn("ram", draft["needs_confirmation"])
        self.assertIn("15.6", draft["specs"])
        updated = cat.draft_specs(model, {"ram": "16 GB", "ssd": "512 GB", "cpu": "Confirmed CPU"})
        self.assertIn("16 GB", updated["specs"])
        self.assertIn("512 GB", updated["specs"])
        self.assertNotIn("8 GB", updated["specs"])
        self.assertEqual(updated["factory_specs"]["ram"], "8 GB")
        self.assertNotIn("ram", updated["needs_confirmation"])

    def test_mismatch_refused(self):
        for q in [cat.query_identity("Dell", "OTHER-MODEL"), cat.query_identity("HP", "TEST-LAPTOP-1")]:
            self.assertEqual(cat.normalize_response(self.response, q)["reason"], "identity_mismatch")

    def test_gtin_match_and_imei_not_sent(self):
        self.assertTrue(cat.gtin_key("5397184119709"))
        self.assertEqual(cat.gtin_key("5397184119708"), "")
        self.assertIsNone(cat.query_identity(gtin="123456789012345"))
        self.assertIsNone(cat.query_identity("Dell", "123456789012345"))
        self.assertIsNone(cat.query_identity("Dell"))
        self.assertTrue(cat.normalize_response(self.response, cat.query_identity(gtin="5397184119709"))["found"])
        self.assertEqual(cat.normalize_response(self.response, cat.query_identity(gtin="4006381333931"))["reason"], "identity_mismatch")

    def test_accessory_is_not_laptop(self):
        found = cat.normalize_response(fixture(category="Laptop bags"), self.q)
        self.assertEqual(found["category_kind"], "unknown")
        self.assertIsNone(found["category_slug_hint"])
        self.assertEqual(cat.draft_specs(found)["specs"], "")

    def test_tv(self):
        q = cat.query_identity("FixtureTV", "TV-1")
        model = cat.normalize_response(fixture("FixtureTV", "TV-1", "TVs",
                                [feature("Display diagonal", '65"'), feature("Smart TV", "Yes"),
                                 feature("Display resolution", "3840 x 2160")]), q)
        self.assertEqual(model["category_slug_hint"], "televisions")
        self.assertIn("Smart TV: Да", cat.draft_specs(model)["specs"])

    def test_drill(self):
        q = cat.query_identity("FixtureTool", "TOOL-1")
        model = cat.normalize_response(fixture("FixtureTool", "TOOL-1", "Cordless drills",
                                [feature("Battery voltage", "18 V"), feature("Maximum torque", "40 N⋅m")]), q)
        self.assertEqual(model["category_slug_hint"], "drills")
        self.assertIn("Напряжение: 18 V", cat.draft_specs(model)["specs"])
        self.assertNotIn("ОЗУ", cat.draft_specs(model)["specs"])

    def test_conflicting_features_ignored(self):
        model = cat.normalize_response(fixture(features=[feature("Internal memory", "8 GB"),
                                                feature("Internal memory", "16 GB")]), self.q)
        self.assertNotIn("ram", model["factory_specs"])
        self.assertIn("ram", model["conflicts"])

    def test_no_truncated_field(self):
        result = cat.draft_specs(cat.normalize_response(self.response, self.q),
                                {"cpu": "A" * 100, "ram": "16 GB"}, short_limit=35)
        self.assertLessEqual(len(result["specs_short"]), 35)
        self.assertNotIn("AAAA", result["specs_short"])
        self.assertIn("ОЗУ 16 GB", result["specs_short"])

    def test_demo_and_no_config(self):
        self.response["data"]["DemoAccount"] = True
        self.assertFalse(cat.normalize_response(self.response, self.q)["found"])
        with patch.dict(cat.os.environ, {"OPEN_ICECAT_USERNAME": "", "OPEN_ICECAT_API_TOKEN": ""}):
            self.assertEqual(cat.fetch_icecat(self.q)["reason"], "not_configured")

    def test_local_only_miss_and_exact_requirement(self):
        def error(q):
            raise AssertionError("external provider called")
        self.assertEqual(cat.lookup("Dell", "TEST-LAPTOP-1", fetcher=error, allow_remote=False)["reason"], "local_miss")
        self.assertEqual(cat.lookup("Dell", fetcher=error)["reason"], "exact_model_code_or_gtin_required")

    def test_cache_hit_and_no_repeated_call(self):
        calls = []
        def fetch(q):
            calls.append(q)
            return cat.normalize_response(self.response, q)
        cache = cat.MemoryCache()
        self.assertTrue(cat.lookup(**self.q, cache=cache, fetcher=fetch)["found"])
        self.assertTrue(cat.lookup(**self.q, cache=cache, fetcher=fetch)["cached"])
        self.assertEqual(len(calls), 1)

    def test_batch_100_dedup_without_cache(self):
        calls = []
        def fetch(q):
            calls.append(q)
            return cat.normalize_response(self.response, q)
        result = cat.lookup_batch([self.q] * 100, fetcher=fetch)
        self.assertEqual(len(result), 100)
        self.assertEqual(len(calls), 1)
        self.assertTrue(all(x["found"] for x in result))
        result[0]["factory_specs"]["ram"] = "0 GB"
        self.assertEqual(result[1]["factory_specs"]["ram"], "8 GB")

    def test_batch_mixed_categories(self):
        data = {
            "TEST-LAPTOP-1": self.response,
            "TV-1": fixture("FixtureTV", "TV-1", "TVs", [feature("Display diagonal", '65"')]),
            "TOOL-1": fixture("FixtureTool", "TOOL-1", "Cordless drills", [feature("Battery voltage", "18 V")]),
        }
        def fetch(q):
            return cat.normalize_response(data[q["product_code"]], q)
        queries = [self.q, {"brand":"FixtureTV","product_code":"TV-1"},
                   {"brand":"FixtureTool","product_code":"TOOL-1"}, {"brand":"Unknown"}]
        out = cat.lookup_batch(queries, fetcher=fetch)
        self.assertEqual([x.get("category_kind") for x in out], ["laptop","tv","tool",None])
        self.assertFalse(out[3]["found"])

    def test_batch_budget_defers_unique_misses(self):
        calls = []
        def fetch(q):
            calls.append(q)
            return {"found": False, "reason": "unavailable"}
        out = cat.lookup_batch([{"brand": "Test", "product_code": f"CODE-{i}"} for i in range(100)], fetcher=fetch)
        self.assertEqual(len(calls), 3)
        self.assertEqual(sum(r["reason"] == "deferred_remote_budget" for r in out), 97)

    def test_preview_batch_keeps_unit_memory_distinct(self):
        def fetch(q):
            return cat.normalize_response(self.response, q)
        items = [{**self.q, "confirmed_unit_specs": {"ram": "16 GB", "ssd": "512 GB"}},
                 {**self.q, "confirmed_unit_specs": {"ram": "32 GB", "ssd": "1 TB"}}]
        results = cat.preview_batch(items, fetcher=fetch)
        self.assertIn("16 GB", results[0]["specs"])
        self.assertIn("32 GB", results[1]["specs"])
        self.assertNotIn("32 GB", results[0]["specs"])
        self.assertTrue(all(x["requires_operator_confirmation"] for x in results))

if __name__ == "__main__":
    unittest.main()
