"""Offline regression tests for catalog-only intake. No real DB or AI."""
import importlib.util
import pathlib
import sys
import types
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.modules.setdefault('psycopg2', types.ModuleType('psycopg2'))
spec = importlib.util.spec_from_file_location('phone_specs_catalog', ROOT / 'backend/phone-specs-ai/index.py')
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)

def row(brand, model, codes=(), ram='6/8 GB', storage='128/256 GB'):
    return ('6.5" AMOLED', ram, '5000 мАч', 'Test chip', '48 Мп', '8/128GB',
            brand, model, storage, list(codes), 'phone', 'https://example.test', None)

class Cursor:
    def __init__(self, rows): self.rows = rows; self.closed = False
    def execute(self, query):
        assert query.strip().startswith('SELECT')
    def fetchall(self): return self.rows
    def close(self): self.closed = True

class Conn:
    def __init__(self, rows): self.cur = Cursor(rows); self.closed = False
    def cursor(self): return self.cur
    def close(self): self.closed = True

class LookupTests(unittest.TestCase):
    def setUp(self):
        self.rows = [
            row('Samsung','Galaxy S20', ['SM-G980F']),
            row('Samsung','Galaxy S20+', ['SM-G985F']),
            row('Apple','iPhone 16', ['A3081'], '8 GB', '128 GB, 256 GB, 512 GB'),
            row('Apple','iPhone 16 Pro', ['A3083']),
            row('Poco','X3 Pro', ['M2102J20SG']),
        ]

    def match(self, title, brand='', model=''):
        return api.find_in_catalog(Cursor(self.rows), brand, model, title)

    def test_exact_plus(self):
        self.assertEqual(self.match('Samsung Galaxy S20+')[7], 'Galaxy S20+')
        self.assertEqual(self.match('Samsung S20')[7], 'Galaxy S20')
        self.assertEqual(self.match('Samsung Galaxy S20 plus')[7], 'Galaxy S20+')

    def test_no_substring(self):
        self.assertIsNone(self.match('iPhone 16 Pro Max'))
        self.assertIsNone(self.match('Samsung Galaxy S20 Ultra'))
        self.assertIsNone(self.match('unknown'))

    def test_model_code(self):
        self.assertEqual(self.match('SM-G985F')[7], 'Galaxy S20+')
        self.assertEqual(self.match('A3083')[7], 'iPhone 16 Pro')
        self.assertEqual(self.match('M2102J20SG')[7], 'X3 Pro')

    def test_duplicate_code_refuses(self):
        self.rows.append(row('Samsung','Galaxy Other',['SM-G985F']))
        self.assertIsNone(self.match('SM-G985F'))

    def test_storage_and_plus(self):
        self.assertEqual(self.match('Samsung Galaxy S20+ 8/256GB')[7], 'Galaxy S20+')
        self.assertEqual(api.memory_from_title('Samsung Galaxy S20+ 8/256GB', self.rows[1]), (8,256))

    def test_apple_memory_not_inferred_from_model(self):
        self.assertEqual(api.memory_from_title('iPhone 16', self.rows[2]), (None,None))
        self.assertEqual(api.memory_from_title('iPhone 16 256', self.rows[2]), (None,256))
        result = api.build_from_catalog(self.rows[2], 8, None)
        self.assertNotIn('8 GB', result['specs'])
        self.assertNotIn('128GB', result['specs_short'])
        self.assertNotIn('ОЗУ', result['specs'])

    def test_missing_memory_not_invented(self):
        result=api.build_from_catalog(self.rows[0], None, None)
        self.assertNotIn('8/128',result['specs_short'])
        self.assertEqual(len(result['specs'].splitlines()),4)

    def test_lookup_hit_and_miss_never_ai_or_writes(self):
        for title, found in [('iPhone 16 256',True), ('iPhone 16 Ultra',False)]:
            conn = Conn(self.rows)
            with patch.object(api,'get_conn',return_value=conn), patch.object(api,'call_polza',side_effect=AssertionError('AI must not run')):
                result=api.catalog_lookup(title)
            self.assertEqual(result['found'],found)
            self.assertTrue(conn.closed and conn.cur.closed)
            if found:
                self.assertEqual(result['storage_gb'],256)
                self.assertIsNone(result['ram_gb'])

if __name__ == '__main__': unittest.main()
