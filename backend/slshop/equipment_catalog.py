"""Read-only equipment catalog adapter for AI Express PRO.

This module never creates inventory, cash movements or customer records.
Icecat is opt-in: configure an authorized Channel Partner account on the
server. Request only product identity and technical features (no photos).
Factory configurations are suggestions, not facts about a used unit.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import time
import unicodedata
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

API = "https://live.icecat.biz/api"
SOURCE_DOC = "https://iceclog.com/manual-for-icecat-json-product-requests/"
SCHEMA = "t_p31606708_tech_buying_service"
MAX_RESPONSE = 2_000_000


def clean(value, limit=120):
    if not isinstance(value, (str, int, float)) or isinstance(value, bool):
        return ""
    text = " ".join(str(value).split())
    # Provider fields should be plain text, never copied HTML.
    if "<" in text or ">" in text:
        return ""
    return text if len(text) <= limit else ""


def key(value):
    return unicodedata.normalize("NFKC", clean(value)).casefold()


def gtin_key(value):
    """Validate GS1 GTIN check digit, canonicalize UPC/EAN to GTIN-14."""
    value = clean(value, 14)
    if len(value) not in (8, 12, 13, 14) or not re.fullmatch(r"[0-9]+", value):
        return ""
    body = value[:-1]
    check = (10 - sum(int(n) * (3 if i % 2 == 0 else 1)
                      for i, n in enumerate(reversed(body))) % 10) % 10
    return value.zfill(14) if check == int(value[-1]) else ""


def query_identity(brand="", product_code="", gtin=""):
    """Never use a unit serial or a 15-digit IMEI as a catalog GTIN/MPN."""
    b, p, g = clean(brand, 60), clean(product_code, 80), clean(gtin, 14)
    if brand and not b:
        return None
    if gtin and not gtin_key(g):
        return None
    if product_code and (not p or re.fullmatch(r"[0-9]{15,}", p)):
        return None
    if p and not b:
        return None
    if not (b and p) and not g:
        return None
    return {"brand": b, "product_code": p, "gtin": g}


def cache_key(query):
    payload = (key(query["brand"]), key(query["product_code"]),
               gtin_key(query["gtin"]))
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False).encode()).hexdigest()


# Exact category names, not substring matching: laptop bags are not laptops.
# Slugs are hints from existing V0112 slshop category seed, not IDs.
TYPES = {
    "laptops": ("laptop", "laptops_root"),
    "notebooks": ("laptop", "laptops_root"),
    "mobile workstations": ("laptop", "laptops_root"),
    "chromebooks": ("laptop", "laptops_root"),
    "pcs/workstations": ("desktop", "sysblocks"),
    "desktop computers": ("desktop", "sysblocks"),
    "all-in-one pcs/workstations": ("desktop", "allinone"),
    "all-in-one pcs": ("desktop", "allinone"),
    "tvs": ("tv", "televisions"),
    "televisions": ("tv", "televisions"),
    "computer monitors": ("monitor", "monitors"),
    "monitors": ("monitor", "monitors"),
    "data projectors": ("projector", "projectors"),
    "projectors": ("projector", "projectors"),
    "drills": ("tool", "drills"),
    "power drills": ("tool", "drills"),
    "power screwdrivers": ("tool", "drills"),
    "cordless drills": ("tool", "drills"),
    "rotary hammers": ("tool", "hammers"),
    "hammer drills": ("tool", "drills"),
    "angle grinders": ("tool", "grinders"),
    "sanders": ("tool", "grinders"),
    "jigsaws": ("tool", "jigsaws"),
    "circular saws": ("tool", "saws"),
    "chainsaws": ("tool", "saws"),
    "game consoles": ("console", "consoles"),
    "gaming consoles": ("console", "consoles"),
    "tablets": ("tablet", "tablets"),
    "tablet computers": ("tablet", "tablets"),
    "smartphones": ("phone", None),
    "mobile phones": ("phone", None),
    "smartwatches": ("watch", "watch_smart"),
    "smart watches": ("watch", "watch_smart"),
    "headphones": ("audio", "headphones"),
    "headsets": ("audio", "headphones"),
    "loudspeakers": ("audio", "speakers"),
    "portable speakers": ("audio", "speakers"),
    "speakers": ("audio", "speakers"),
    "digital cameras": ("camera", None),
    "compact cameras": ("camera", "compact_cam"),
    "slr cameras": ("camera", "dslr"),
    "digital slr cameras": ("camera", "dslr"),
    "vacuum cleaners": ("appliance", "vacuums"),
    "washing machines": ("appliance", "washers"),
    "microwaves": ("appliance", "microwave"),
    "microwave ovens": ("appliance", "microwave"),
}
LAPTOP_BRANDS = {x: "laptop_" + x for x in
                 ("acer", "apple", "asus", "compaq", "dell", "fujitsu", "hp",
                  "lenovo", "msi", "microsoft", "samsung", "sony", "toshiba")}
LAPTOP_BRANDS["packard bell"] = "laptop_packard"

# A key can have several exact aliases. Conflicting distinct values are omitted.
# Do not match "maximum internal memory" or integrated GPU memory as installed RAM.
FEATURES = {
    "cpu": ("processor model", "processor"),
    "ram": ("internal memory", "installed ram", "ram capacity"),
    "storage": ("total storage capacity",),
    "ssd": ("total ssd capacity", "ssd capacity"),
    "hdd": ("total hdd capacity", "hdd capacity"),
    "gpu": ("discrete graphics card model",),
    "integrated_gpu": ("on-board graphics card model",),
    "screen": ("display diagonal", "screen size"),
    "resolution": ("display resolution", "maximum resolution"),
    "panel": ("panel type", "display technology"),
    "refresh": ("maximum refresh rate", "native refresh rate"),
    "smart_tv": ("smart tv",),
    "power": ("rated power", "input power", "power"),
    "voltage": ("battery voltage", "voltage"),
    "torque": ("maximum torque", "max. torque"),
    "speed": ("no-load speed", "idle speed (max)"),
    "camera_mp": ("megapixel (approx.)", "total megapixels", "megapixel"),
    "optical_zoom": ("optical zoom",),
    "audio_power": ("rms rated power",),
    "connectivity": ("connectivity technology",),
    "capacity": ("rated capacity", "washing capacity", "capacity"),
    "battery_capacity": ("battery capacity",),
    "os": ("operating system installed",),
}
KNOWN_FEATURE_NAMES = frozenset(a for aliases in FEATURES.values() for a in aliases)
CATEGORY_FIELDS = {
    "laptop": ("cpu", "ram", "ssd", "hdd", "storage", "gpu", "integrated_gpu",
               "screen", "resolution", "panel", "refresh"),
    "desktop": ("cpu", "ram", "ssd", "hdd", "storage", "gpu", "integrated_gpu"),
    "tv": ("screen", "panel", "resolution", "refresh", "smart_tv"),
    "monitor": ("screen", "panel", "resolution", "refresh"),
    "projector": ("resolution",),
    "tool": ("power", "voltage", "torque", "speed"),
    "console": ("storage", "ssd", "hdd"),
    "tablet": ("screen", "resolution", "cpu", "ram", "storage"),
    "phone": ("screen", "resolution", "cpu", "ram", "storage", "battery_capacity"),
    "watch": ("screen", "resolution"),
    "audio": ("audio_power", "connectivity"),
    "camera": ("camera_mp", "optical_zoom"),
    "appliance": ("power", "capacity"),
}
RUS = {
    "cpu": "Процессор", "ram": "ОЗУ", "ssd": "SSD", "hdd": "HDD",
    "storage": "Память", "gpu": "Видеокарта", "integrated_gpu": "Встроенная графика",
    "screen": "Экран", "resolution": "Разрешение", "panel": "Матрица",
    "refresh": "Частота", "smart_tv": "Smart TV", "power": "Мощность",
    "voltage": "Напряжение", "torque": "Крутящий момент", "speed": "Обороты",
    "camera_mp": "Камера", "optical_zoom": "Оптический зум",
    "audio_power": "Звук", "connectivity": "Подключение", "capacity": "Ёмкость",
    "battery_capacity": "Ёмкость аккумулятора", "os": "ОС",
}
# In used computers/storage devices, factory configuration may have changed.
MUTABLE = {
    "laptop": {"cpu", "ram", "ssd", "hdd", "storage", "gpu", "integrated_gpu"},
    "desktop": {"cpu", "ram", "ssd", "hdd", "storage", "gpu", "integrated_gpu"},
    "console": {"ssd", "hdd", "storage"},
    "tablet": {"ram", "storage"},
    "phone": {"ram", "storage", "battery_capacity"},
}


def name(obj):
    if isinstance(obj, dict):
        return clean(obj.get("Value"), 160)
    return clean(obj, 160)


def normalize_response(payload, query):
    """Return exact factory identity + structured facts, never descriptions."""
    if not isinstance(payload, dict) or payload.get("msg") != "OK":
        return {"found": False, "reason": "unavailable"}
    data = payload.get("data")
    if not isinstance(data, dict) or data.get("DemoAccount") is True:
        return {"found": False, "reason": "unavailable"}
    info = data.get("GeneralInfo")
    if not isinstance(info, dict):
        return {"found": False, "reason": "unavailable"}
    brand = clean(info.get("Brand"), 60)
    part = clean(info.get("BrandPartCode"), 80)
    if not brand or not part:
        return {"found": False, "reason": "incomplete_identity"}
    raw_gtins = info.get("GTIN")
    gtins = [clean(x, 14) for x in raw_gtins if gtin_key(x)] if isinstance(raw_gtins, list) else []
    if ((query["brand"] and key(brand) != key(query["brand"])) or
        (query["product_code"] and key(part) != key(query["product_code"])) or
        (query["gtin"] and gtin_key(query["gtin"]) not in {gtin_key(x) for x in gtins})):
        return {"found": False, "reason": "identity_mismatch"}
    category = info.get("Category")
    category = category if isinstance(category, dict) else {}
    category_name = name(category.get("Name"))
    kind, slug = TYPES.get(key(category_name), ("unknown", None))
    if kind == "laptop":
        slug = LAPTOP_BRANDS.get(key(brand), "laptop_other")
    if kind == "desktop" and slug == "sysblocks" and key(category_name) == "pcs/workstations":
        slug = None  # broad category could also be all-in-one; require staff choice
    raw = {}
    groups = data.get("FeaturesGroups") or []
    if not isinstance(groups, list):
        groups = []
    for group in groups[:80]:
        if not isinstance(group, dict) or not isinstance(group.get("Features"), list):
            continue
        for feat in group["Features"][:120]:
            if not isinstance(feat, dict):
                continue
            meta = feat.get("Feature")
            if not isinstance(meta, dict):
                continue
            label = key(name(meta.get("Name")))
            val = clean(feat.get("PresentationValue"))
            if label and label in KNOWN_FEATURE_NAMES and val:
                if val.casefold() not in {"-", "n/a", "unknown", "not specified", "not available"}:
                    raw.setdefault(label, set()).add(val)
    fields, conflicts = {}, []
    for f in CATEGORY_FIELDS.get(kind, ()):
        values = {v for label in FEATURES[f] for v in raw.get(label, ())}
        if len(values) == 1:
            val = next(iter(values))
            if f == "smart_tv":
                val = {"yes": "Да", "no": "Нет"}.get(val.casefold(), val)
            fields[f] = val
        elif len(values) > 1:
            conflicts.append(f)
    # A card with total storage and SSD/HDD details must not print capacity twice.
    if fields.get("ssd") or fields.get("hdd"):
        fields.pop("storage", None)
    if fields.get("gpu"):
        fields.pop("integrated_gpu", None)
    return {
        "found": True, "source": "openicecat", "source_documentation": SOURCE_DOC,
        "verified_at": datetime.now(timezone.utc).isoformat(),
        "icecat_id": clean(info.get("IcecatId"), 32),
        "brand": brand, "product_code": part,
        "model": name(info.get("ProductName")) or part,
        "gtins": sorted(set(gtins)), "provider_category": category_name,
        "category_kind": kind, "category_slug_hint": slug,
        "factory_specs": fields, "conflicts": conflicts,
    }


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch_icecat(query, timeout=7):
    """Server-only authenticated access. Only the exact product ID leaves CRM."""
    username = os.environ.get("OPEN_ICECAT_USERNAME", "").strip()
    token = os.environ.get("OPEN_ICECAT_API_TOKEN", "").strip()
    if not username and not token:
        return {"found": False, "reason": "not_configured"}
    if username.casefold() == "openicecat-live" and not token:
        return {"found": False, "reason": "not_configured"}
    params = {"lang": "EN", "content": "essentialinfo,featuregroups"}
    headers = {"Accept": "application/json", "User-Agent": "Skupka24-Catalog/1.0"}
    if token:
        headers["api-token"] = token
    else:
        params["shopname"] = username
    if query["brand"] and query["product_code"]:
        params.update(Brand=query["brand"], ProductCode=query["product_code"])
    if query["gtin"]:
        params["GTIN"] = query["gtin"]
    try:
        request = Request(API + "?" + urlencode(params), headers=headers)
        with build_opener(NoRedirect()).open(request, timeout=min(12, max(1, float(timeout)))) as response:
            content = response.read(MAX_RESPONSE + 1)
            if len(content) > MAX_RESPONSE:
                return {"found": False, "reason": "response_too_large"}
            payload = json.loads(content)
        return normalize_response(payload, query)
    except HTTPError as exc:
        # No upstream error message, tokens or request URL in response/logs.
        reason = "not_available_or_not_authorized" if exc.code in (401, 403, 404) else "provider_error"
        return {"found": False, "reason": reason}
    except (URLError, OSError, ValueError, TypeError):
        return {"found": False, "reason": "provider_error"}


class MemoryCache:
    """Short-lived model cache; never contains unit identifiers or prices."""
    def __init__(self):
        self.items = {}

    def get(self, k):
        pair = self.items.get(k)
        if pair and pair[0] > time.time():
            return json.loads(pair[1])
        self.items.pop(k, None)
        return None

    def put(self, k, value, ttl):
        # Bound worker memory; clearing is a harmless cache miss.
        if len(self.items) >= 500:
            self.items.clear()
        self.items[k] = (time.time() + ttl, json.dumps(value, ensure_ascii=False))


class PgCatalogCache:
    """Optional catalog-only PG cache; own connection, never caller's transaction.

    Apply docs/sql/equipment_catalog_cache.sql via the next free project
    migration number after synchronization. Enable only if licensed storage
    is permitted. Connection factory must return a fresh connection per call.
    """
    def __init__(self, connect):
        self.connect = connect

    def get(self, k):
        conn = self.connect()
        try:
            with conn.cursor() as cur:
                cur.execute(f"SELECT payload FROM {SCHEMA}.equipment_catalog_cache "
                            "WHERE cache_key=%s AND expires_at>now()", (k,))
                row = cur.fetchone()
                return (json.loads(row[0]) if isinstance(row[0], str) else row[0]) if row else None
        finally:
            conn.close()

    def put(self, k, value, ttl):
        conn = self.connect()
        try:
            with conn.cursor() as cur:
                cur.execute(f"INSERT INTO {SCHEMA}.equipment_catalog_cache "
                            "(cache_key,payload,expires_at) VALUES (%s,%s::jsonb,now()+(%s * interval '1 second')) "
                            "ON CONFLICT (cache_key) DO UPDATE SET payload=EXCLUDED.payload,"
                            "expires_at=EXCLUDED.expires_at",
                            (k, json.dumps(value, ensure_ascii=False), ttl))
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def lookup(brand="", product_code="", gtin="", *, cache=None, fetcher=fetch_icecat,
           allow_remote=True):
    """Lookup only after existing staff local catalog/templates missed.

    No fuzzy match, no AI calls, no stock writes. Cache opt-in: caller must
    confirm allowed storage. Only successful factory facts are cached.
    """
    query = query_identity(brand, product_code, gtin)
    if not query:
        return {"found": False, "reason": "exact_model_code_or_gtin_required"}
    k = cache_key(query)
    if cache is not None:
        try:
            cached = cache.get(k)
            if isinstance(cached, dict) and cached.get("found"):
                return {**cached, "cached": True}
        except Exception:
            pass  # Cache availability never blocks manual intake.
    if not allow_remote:
        return {"found": False, "reason": "local_miss"}
    result = fetcher(query)
    if result.get("found") and cache is not None:
        try:
            cache.put(k, result, 30 * 24 * 60 * 60)
        except Exception:
            pass
    return result


def lookup_batch(queries, *, cache=None, fetcher=fetch_icecat, allow_remote=True, remote_budget=3):
    """Deduplicate exact keys inside a batch; use small queued chunks on staff.

    Results preserve original positions. Caller decides when to confirm each
    draft. No DB stock changes, no automatic price, no bulk remote fan-out.
    """
    if not isinstance(queries, list) or len(queries) > 100:
        raise ValueError("batch must contain at most 100 product identities")
    seen, results = {}, []
    remaining = min(3, max(0, int(remote_budget)))

    def budgeted_fetch(query):
        nonlocal remaining
        if remaining <= 0:
            return {"found": False, "reason": "deferred_remote_budget"}
        remaining -= 1
        return fetcher(query)

    for item in queries:
        item = item if isinstance(item, dict) else {}
        query = query_identity(item.get("brand", ""), item.get("product_code", ""),
                               item.get("gtin", ""))
        if not query:
            results.append({"found": False, "reason": "exact_model_code_or_gtin_required"})
            continue
        k = cache_key(query)
        if k not in seen:
            seen[k] = lookup(**query, cache=cache, fetcher=budgeted_fetch, allow_remote=allow_remote)
        results.append(json.loads(json.dumps(seen[k], ensure_ascii=False)))
    return results


def draft_specs(catalog, confirmed_unit_specs=None, *, short_limit=120):
    """Format catalog facts without claiming factory RAM/SSD are installed.

    confirmed_unit_specs come ONLY from operator-confirmed diagnostics/photo.
    A factory option remains a separate suggestion until confirmed.
    The existing labelContent controls final layout and prints actual AKB/price.
    """
    if not catalog or not catalog.get("found"):
        return {"specs": "", "specs_short": "", "needs_confirmation": []}
    kind = catalog.get("category_kind", "unknown")
    allowed = CATEGORY_FIELDS.get(kind, ())
    factory = catalog.get("factory_specs") or {}
    confirmed_unit_specs = confirmed_unit_specs or {}
    actual = {f: clean(confirmed_unit_specs.get(f)) for f in allowed
              if clean(confirmed_unit_specs.get(f))}
    final, pending = {}, []
    for f in allowed:
        if f in actual:
            final[f] = actual[f]
        elif f in factory:
            if f in MUTABLE.get(kind, ()):
                pending.append(f)
            else:
                final[f] = factory[f]
    # Do not say both "SSD 512GB" and "storage 512GB".
    if final.get("ssd") or final.get("hdd"):
        final.pop("storage", None)
    if final.get("gpu"):
        final.pop("integrated_gpu", None)
    # iPhone label and battery-health policy already belong to phone catalog.
    if kind == "phone" and key(catalog.get("brand")) == "apple":
        final.pop("ram", None)
        pending = [f for f in pending if f != "ram"]
    pending = sorted(set(pending + list(catalog.get("conflicts") or [])) - set(actual))
    lines = [f"{RUS[f]}: {v}" for f, v in final.items()]
    pieces = []
    used = 0
    limit = min(180, max(30, int(short_limit)))
    for f, v in final.items():
        piece = f"{RUS[f]} {v}"
        n = len(piece) + (3 if pieces else 0)
        if used + n <= limit:
            pieces.append(piece)
            used += n
    return {"specs": "\n".join(lines), "specs_short": " • ".join(pieces),
            "factory_specs": factory, "confirmed_unit_specs": actual,
            "needs_confirmation": pending, "category_slug_hint": catalog.get("category_slug_hint")}


def preview_batch(items, *, cache=None, fetcher=fetch_icecat, allow_remote=True,
                  remote_budget=3):
    """Prepare mixed drafts; each unit's own confirmed facts stay independent.

    First use the existing phone/template lookup for known models. Pass only
    unresolved exact product identities to this function. Do not send images,
    serials, IMEIs, prices or a whole inventory record to the provider.
    """
    sources = lookup_batch(items, cache=cache, fetcher=fetcher,
                           allow_remote=allow_remote, remote_budget=remote_budget)
    output = []
    for item, catalog in zip(items, sources):
        if not catalog.get("found"):
            output.append({"catalog": catalog, "ready_for_review": False})
            continue
        actual = item.get("confirmed_unit_specs") if isinstance(item, dict) else {}
        actual = actual if isinstance(actual, dict) else {}
        draft = draft_specs(catalog, actual)
        output.append({"catalog": catalog, **draft,
                       "ready_for_review": bool(draft.get("category_slug_hint")),
                       "requires_operator_confirmation": True})
    return output
