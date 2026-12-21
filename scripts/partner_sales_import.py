"""Normalize owner-provided supplier TXT into an INTERNAL review-only price snapshot.
No network, no auto-publication, no stock or payment mutations. Raw costs and photo references are private.
Run: python scripts/partner_sales_import.py INPUT.txt OUTPUT.json --observed-at 2026-12-21T18:34:00+03:00
"""
import argparse
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path

MARKUP_RUB = 2000
PREFIX = re.compile(r"^\[\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2}\]\s+[^:]+:\s*")
REGIONS = re.compile(r"^(?:(?:[\U0001F1E6-\U0001F1FF]{2})\s*)+")
HEADER = re.compile(r"^[✅🚗]\s*[-–—]")
ROW = re.compile(r"^(?P<label>.+)\s[-–—]\s+(?P<price>[0-9][0-9 \u00a0]*|Цену\s+уточняйте)\s*(?P<availability>[✅🚗])\s*(?:📸\s*(?:\((?P<photo>https?://[^)\s]+)\))?)?\s*$",re.I)
CONDITION = re.compile(r"\bactive\b|\bactivated\b|активирован|уцен|витрин|refurb|open.?box|б/у|\bused\b|распечат|без коробки",re.I)

def clean(value):
    return " ".join(value.split())

def fingerprint(category,section,region,label):
    identity=json.dumps([clean(v).casefold() for v in (category,section,region,label)],ensure_ascii=False,separators=(",",":"))
    return "import-"+hashlib.sha256(identity.encode("utf-8")).hexdigest()[:24]

def parse_catalog(text: str, observed_at: str):
    at=datetime.fromisoformat(observed_at)
    if at.utcoffset() is None: raise ValueError("observed_at requires timezone")
    category,section="Без категории",""
    records,errors,duplicates,conflicts={},[],0,0
    categories=set()
    for line_no,raw in enumerate(text.splitlines(),1):
        line=PREFIX.sub("",raw).strip()
        if not line or HEADER.match(line) or line.casefold().startswith(("актуальное наличие","актуальные цены")): continue
        if line.casefold().startswith("категория:"):
            category=clean(line.split(":",1)[1]) or "Без категории"
            section=""
            categories.add(category)
            continue
        if "✅" not in line and "🚗" not in line:
            # Preserve the source's subgroup title, e.g. MacBook revision or iPhone SIM variant.
            name=REGIONS.sub("",line).strip()
            if name and not re.search(r"https?://",line): section=clean(name)
            continue
        m=ROW.fullmatch(line)
        if not m:
            errors.append({"line":line_no,"reason":"unparsed_product"})
            continue
        label=m["label"]
        region_match=REGIONS.match(label)
        region=clean(region_match[0]) if region_match else ""
        label=clean(REGIONS.sub("",label))
        price=re.sub(r"[\s\u00a0]","",m["price"])
        rub=int(price) if price.isascii() and price.isdigit() else None
        if rub is not None and not 0<rub<=100_000_000:
            errors.append({"line":line_no,"reason":"invalid_price"});rub=None
        key=fingerprint(category,section,region,label)
        item={"import_id":key,"category":category,"section":section,"region":region,
              "product_label":label,"source_price_rub":rub,
              "store_minimum_rub":rub+MARKUP_RUB if rub is not None else None,
              "supplier_availability":"supplier_stock" if m["availability"]=="✅" else "on_order",
              "source_photo_reference":m["photo"],
              "condition_review":bool(CONDITION.search(label)),
              "source_line":line_no,"observed_at":at.isoformat(),
              "state":"draft_requires_owner_confirmation"}
        if key in records:
            original=records[key]
            if (original["source_price_rub"],original["supplier_availability"])!=(item["source_price_rub"],item["supplier_availability"]):
                original["state"]="conflicting_duplicate_review"
                original["conflict_count"]=original.get("conflict_count",0)+1
                conflicts+=1
            else:duplicates+=1
            continue
        records[key]=item
    rows=list(records.values())
    stats={"categories":len(categories),"unique_rows":len(rows),
           "priced":sum(r["source_price_rub"] is not None for r in rows),
           "unknown_price":sum(r["source_price_rub"] is None for r in rows),
           "supplier_stock":sum(r["supplier_availability"]=="supplier_stock" for r in rows),
           "on_order":sum(r["supplier_availability"]=="on_order" for r in rows),
           "condition_review":sum(r["condition_review"] for r in rows),
           "identical_duplicates":duplicates,"conflicting_rows":conflicts,"unparsed_rows":len(errors)}
    return {"schema":"partner-sales-import-v1","internal_only":True,"published":False,
            "observed_at":at.isoformat(),"store_markup_rub":MARKUP_RUB,
            "stats":stats,"errors":errors,"items":rows}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path);parser.add_argument("output",type=Path)
    parser.add_argument("--observed-at",required=True)
    args=parser.parse_args()
    result=parse_catalog(args.input.read_text(encoding="utf-8-sig"),args.observed_at)
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result["stats"],ensure_ascii=False))

if __name__=="__main__":main()
