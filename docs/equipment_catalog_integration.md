# AI Express PRO: universal equipment lookup (optional Open Icecat adapter)

**Scope:** read-only draft enrichment in existing **/staff** buying/warehouse module.
This change does not install a cloud function, change a route or write a stock
item. The current Poehali project must be synchronized first. GitHub main
was stale at the time of this PR, so replacing `backend/slshop/index.py` or
`src/pages/slShop` would undo work done by Dave.

## Enable the provider

1. Register a Channel Partner Open Icecat account and review the open-content
   licence, permitted storage and coverage. Do not buy Full Icecat without
   owner approval.
2. Configure server-only `OPEN_ICECAT_USERNAME` or
   `OPEN_ICECAT_API_TOKEN` (header, not URL). No demo account for production.
   The adapter returns `not_configured` without doing an external request if
   absent. Open Icecat does not cover every brand/product.
3. No new Python dependencies. Use the existing slshop handler/permissions.
   Import `equipment_catalog.py` **only** after local exact model lookup and
   existing specs templates miss. Do not send customer records, photos, IMEI,
   service-tag, serial, or price to Icecat. The only approved identity inputs
   are a product's manufacturer brand + exact MPN/SKU, or checked GTIN.
   A family name alone is not an exact configuration. Never treat a serial
   number as a manufacturer SKU.
4. API source: official [Product JSON manual](https://iceclog.com/manual-for-icecat-json-product-requests/).
   Only `essentialinfo,featuregroups` requested from a fixed endpoint. Compare
   returned manufacturer part number and confirmed GTIN against the requested
   identity; do not guess on mismatch. HTTP errors/access restrictions are
   normal misses. No paid upgrade or alternate access attempt.
5. Official cross-checks for unresolved variants:
   - Lenovo PSREF: https://psref.lenovo.com/search/ (exact MTM/PN)
   - Dell: https://www.dell.com/support/ (factory config, staff manually
     checks service tag; never transmit it via this adapter)
   - HP QuickSpecs: https://www.hp.com/go/quickspecs
   - Apple: https://support.apple.com/specs
   - ASUS: https://www.asus.com/support/
   - Acer: https://www.acer.com/support/
   - MSI: https://www.msi.com/support
   - GSMArena for manual reference if allowed; **no unlicensed bulk scraping**.
   Manufacturer reference links are not implemented API integrations.
   Read only permitted sources and preserve product-specific provenance.

## Minimal integration

Use current staff auth, category choices and queue. **Never** add a public
catalog endpoint. Do not call provider per keystroke. A lookup/preview is not
a warehouse write.

```python
from equipment_catalog import lookup, draft_specs, preview_batch

# These fields are extracted/confirmed from a product label.
# Example structure only, not a real SKU or a sale.
catalog = lookup(brand=brand, product_code=confirmed_mpn, gtin=confirmed_gtin,
                 cache=approved_cache, allow_remote=True)
if catalog.get("found"):
    # Fields from unit diagnostics or explicit staff verification:
    draft = draft_specs(catalog, confirmed_unit_specs)
    # Map draft.category_slug_hint to the EXISTING category if available.
    # Return draft + factory_specs + needs_confirmation to UI.
    # Use existing labelContent and item_create only after staff confirms.
```

- `category_slug_hint` uses known existing slugs from V0112. It is not a
  category ID. Validate against current taxonomy; unknown/ambiguous/missing
  category -> let operator choose. Phone/tablet routes keep their current
  specialized behavior. Do not select accessory as a laptop.
- `factory_specs` and unit diagnostics remain separate. On used laptops/PCs,
  even exact factory config does not prove currently installed CPU, RAM,
  SSD/HDD or GPU. Show these as suggested fields until confirmed. When a
  photo/diagnostic differs, the confirmed unit value wins, not base catalog.
  Check actual storage and RAM before stock intake, and show unknown fields
  honestly. iPhone battery health and Android installed OS stay specific to
  the unit; do not infer them from Icecat. Do not show iPhone RAM on labels.
- `draft_specs` has 120-character default for `specs_short`, composed of
  complete fields, not string truncation. Existing `labelContent` decides
  final layout, title, actual memory, АКБ, retail price and warranty.
  Prevent duplicate memory in label title/details. Unknown fields omitted.
- `preview_batch(items, ...)` accepts up to 100 identities, de-duplicates
  equal model queries, and retains unit-specific confirmed specs separately.
  Network requests are bounded to 3 per invocation; for a 5-second function,
  call local/cache-only in foreground and queue one remote lookup at a time
  with sufficient supported timeout. With a 30-second limit, tiny chunks
  are still preferable. `deferred_remote_budget` means requeue the unresolved
  identity; do not report as permanent miss. Never loop 100 live requests
  synchronously under a single function invocation. The existing camera/list
  queue can keep accepting new drafts while providers work.
- Cache: use existing generic metadata cache if compatible. Otherwise
  `PgCatalogCache` uses an optional catalog-only table defined in
  `docs/sql/equipment_catalog_cache.sql`. Assign next available migration
  number **after synchronization**, inspect permissions, test on staging.
  Cache must be opt-in only after licence permits it. Provide a *fresh*
  connection factory, not active item_create connection. Only successful
  factory facts cached for 30 days; no photos, serials, IMEIs, prices or
  personal data stored. Clear expired rows via usual maintenance if needed.
  No stock/CRM financial tables are modified. `MemoryCache` is bounded;
  worker lifetime cache is not persistent.
- Owner can import a permitted list of manufacturer codes/GTINs with
  existing batch workflow to prewarm cache. Start with current stock and
  frequently bought models, avoid downloading unnecessary millions of items.
  Record matched/unmatched/restricted, date and source model ID. Never
  fabricate a row for an unknown model. No paid API without consent.
- Data from Icecat is a factory catalog, not market prices. Use existing
  market evaluator, only real dated offers and actual own sales separately.

## Test status

`python -m unittest discover -s tests -p test_equipment_catalog.py -v`

16 offline tests (synthetic fixtures) check identity, check digits, category
hints, conflicting values, actual laptop configuration, TV/tool routing,
cache hit, 100 repeated identities, mixed drafts, remote budget and formatting.
No real Icecat credentials were supplied; live requests and production UI,
PostgreSQL and print layout tests remain required **after** sync. No stock or
money touched. See [final acceptance prompt](AI_EXPRESS_PRO_FINAL_PROMPT.md).
