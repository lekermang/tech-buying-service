import datetime as dt
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch
import supplier

def msg(id=1,sender=222,content="🇺🇸 Duo 256 Night Sky - 123400 🚗\n🇺🇸 Duo 256 White - 145000 🚗"):
    header="Актуальное наличие и цены с гарантией 14 дней\n✅ - В наличии\n🚗 - Под заказ\n\nКатегория: iPhone DUO\n"
    return SimpleNamespace(raw_text=header+content,date=dt.datetime.now(dt.timezone.utc),edit_date=None,entities=[],
                           id=id,sender_id=sender,fwd_from=None)

class TestPrices(unittest.TestCase):
    def test_scope_and_variants(self):
        post=msg()
        post.edit_date=post.date+dt.timedelta(seconds=5)
        person,groups=supplier.collect([post,msg(2,333),msg(0,222)],222)
        self.assertEqual(person,222)
        self.assertEqual(groups[0]["at"]-groups[0]["sent"],5)
        self.assertEqual(supplier.present(groups)["rows"],2)
        self.assertEqual(len(groups),1)
        self.assertEqual(set(groups[0]),{"sent","at","category","rows","complete"})
        self.assertTrue(supplier.exact_title("DanEL bot"))
        self.assertFalse(supplier.exact_title("DanEL bot 2"))

    def test_footer_and_photo(self):
        item=msg(content="eSIM\n🇺🇸 Duo 256 White - 145000 🚗\nСлужебное сообщение @not_for_sale")
        item.entities=[SimpleNamespace(offset=len(item.raw_text.split("White")[0].encode("utf-16-le"))//2,url="https://t.me/appledysonphoto/886")]
        p=supplier.price_message(item)
        self.assertEqual(p["rows"],[{"line":"🇺🇸 Duo 256 White - 145000 🚗","section":"eSIM","photo":886}])
        self.assertFalse(p["complete"])
        self.assertNotIn("not_for_sale",json.dumps(p))

    def test_skip_nonprice(self):
        item=msg()
        item.raw_text="Категория: iPhone DUO\nDuo 256 - 120000 ✅"
        self.assertIsNone(supplier.price_message(item))
        item=msg()
        item.fwd_from=True
        self.assertIsNone(supplier.price_message(item))
        bad=msg(content="Duo Black - ?\nDuo 128 - Цену уточняйте ✅")
        self.assertFalse(supplier.price_message(bad)["complete"])

    def test_market_boundary(self):
        groups=supplier.collect([msg()])[1]
        with patch("supplier.urllib.request.build_opener") as client:
            response=client.return_value.open.return_value.__enter__.return_value
            response.read.return_value=b'{"ok":true}'
            self.assertTrue(supplier.post("sync","test-only",groups)["ok"])
            req=client.return_value.open.call_args[0][0]
            self.assertEqual(req.full_url,supplier.MARKET+"/api/danel/sync")
            self.assertNotIn(b"test-only",req.data)
            self.assertEqual(json.loads(req.data),{"groups":groups})

if __name__=="__main__":
    unittest.main()
