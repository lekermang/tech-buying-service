#!/usr/bin/env python3
"""Regenerate Apple model identifiers from reviewed factual values in data/apple_identity_specs.json."""
import json
from pathlib import Path
from build_phone_specs_catalog import ROOT, SCHEMA, lit

def render(rows):
    vals = ',\n'.join('  ('+', '.join(lit(r.get(k)) for k in ('model','display','processor','camera','storage','codes','source_url'))+')' for r in rows)
    # Existing hardware fields and sources are deliberately preserved. Only newly
    # introduced identity columns are populated where they are NULL.
    return f"""-- Apple model identity and published storage options: https://support.apple.com/en-us/108044
-- Hardware facts only, no copied prose/images. Existing stock and specs unchanged.
INSERT INTO {SCHEMA}.phone_specs_catalog
  (brand, model, is_apple, display, processor, camera, storage_options, model_codes, source_url, identity_source_url, device_type)
SELECT 'Apple', v.model, TRUE, v.display, v.processor, v.camera, v.storage, v.codes, v.source_url,
       'https://support.apple.com/en-us/108044', 'phone'
FROM (VALUES
{vals}
) AS v(model, display, processor, camera, storage, codes, source_url)
ON CONFLICT (brand, model) DO UPDATE SET
  storage_options = COALESCE(phone_specs_catalog.storage_options, EXCLUDED.storage_options),
  model_codes = COALESCE(phone_specs_catalog.model_codes, EXCLUDED.model_codes),
  identity_source_url = COALESCE(phone_specs_catalog.identity_source_url, EXCLUDED.identity_source_url),
  device_type = COALESCE(phone_specs_catalog.device_type, EXCLUDED.device_type);
"""

if __name__ == '__main__':
    rows=json.loads((ROOT/'data/apple_identity_specs.json').read_text())
    assert len({r['model'] for r in rows})==len(rows)
    (ROOT/'db_migrations/V0218__phone_specs_catalog_apple_identity.sql').write_text(render(rows))
