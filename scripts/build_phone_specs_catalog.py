#!/usr/bin/env python3
"""Build a reviewable SQL migration from downloaded LineageOS device YAML.

Usage: python scripts/build_phone_specs_catalog.py --source-dir /path/to/lineage_wiki/_data/devices --revision COMMIT --sql /tmp/catalog.sql --report /tmp/catalog-review.json
Requires PyYAML. No database or network access; never modifies stock. The input
is the CC BY-SA 3.0 LineageOS Wiki; output hardware data retains that license.
"""
import argparse
import collections
import json
import pathlib
import re
import unicodedata
import yaml

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCHEMA = 't_p31606708_tech_buying_service'
SOURCE = 'https://github.com/LineageOS/lineage_wiki/blob/'
LIMITS = {'brand':60,'model':160,'display':120,'ram':60,'battery':60,'processor':120,'camera':120,'short_text':200,'source_url':255,'storage_options':120,'device_type':40,'source_license':40,'camera_source_url':255}

def clean(value):
    if not isinstance(value, (str, int, float)) or isinstance(value, bool): return None
    value = ' '.join(str(value).split())
    return value if value and value.casefold() not in {'none','unknown','n/a','-','—','null'} else None

def key(s):
    return ' '.join(re.findall(r'[^\W_]+', unicodedata.normalize('NFKC', s or '').casefold().replace('+', ' plus ')))

def normalize_identity(brand, model):
    # POCO is its own brand in the existing catalog. Preserve Redmi under Xiaomi.
    if brand.casefold() == 'xiaomi' and model.casefold().startswith('poco '):
        brand, model = 'Poco', model[5:].strip()
    return brand, model

def display_text(v):
    if not isinstance(v, dict): return None
    parts = []
    if clean(v.get('size')): parts.append(f'{v["size"]}"')
    for k in ('technology','resolution'):
        if clean(v.get(k)): parts.append(clean(v[k]))
    if clean(v.get('refresh_rate')): parts.append(f'{v["refresh_rate"]} Hz')
    return ', '.join(parts) or None

def battery_text(v):
    if not isinstance(v, dict): return None
    cap = v.get('capacity')
    return f'{cap} мАч' if isinstance(cap,(int,float)) and not isinstance(cap,bool) and 100 <= cap <= 50000 else None

def camera_text(v):
    if not isinstance(v,list): return None
    # Some configurations label different in-file variants: do not flatten them.
    if any(not isinstance(x,dict) or 'info' not in x for x in v): return None
    parts = [clean(x.get('info')) for x in v]
    return '; '.join(x for x in parts if x) or None

def bounded(v, name):
    v = clean(v)
    return v if v and len(v) <= LIMITS[name] else None

def parse(path, content, revision):
    x = yaml.safe_load(content)
    if not isinstance(x,dict): return None
    brand, model = clean(x.get('vendor')), clean(x.get('name'))
    if not brand or not model: return None
    brand, model = normalize_identity(brand,model)
    codes = sorted({c for v in (x.get('models') or []) if (c:=clean(v)) and len(c)<=80}) if isinstance(x.get('models'),list) else []
    vals = {'brand':brand,'model':model,'display':display_text(x.get('screen')),'ram':clean(x.get('ram')),'battery':battery_text(x.get('battery')),'processor':clean(x.get('soc')),'camera':camera_text(x.get('cameras')),'storage_options':clean(x.get('storage')),'device_type':clean(x.get('type')),'source_url':f'{SOURCE}{revision}/_data/devices/{pathlib.PurePosixPath(path).name}','source_license':'CC BY-SA 3.0'}
    vals = {k:bounded(v,k) for k,v in vals.items()}
    if not vals['brand'] or not vals['model'] or not vals['device_type'] or not vals['source_url']: return None
    # A source error verified against the manufacturer's published table.
    if brand == 'Samsung' and model.startswith('Galaxy S20 Ultra'):
        vals['camera'] = '108+48+12 Мп + ToF; фронтальная 40 Мп'
        vals['camera_source_url'] = 'https://www.samsung.com/uk/support/mobile-devices/check-out-the-new-camera-functions-of-the-galaxy-s20-plus-s20-ultra/'
    else:
        vals['camera_source_url'] = None
    vals['model_codes']=codes
    vals['short_text']=None  # Generated on-demand from fields and confirmed unit memory.
    return vals

def existing_seed():
    rows={}
    for p in (ROOT/'db_migrations').glob('V012[9]*__*.sql'):
        for m in re.finditer(r"\('([^']+)','([^']+)',TRUE,'([^']*)','([^']*)','([^']*)','([^']*)','([^']*)'",p.read_text()):
            b,n,d,r,bat,proc,cam=m.groups(); rows[(key(b),key(n))]={'brand':b,'model':n,'display':d,'ram':r,'battery':bat,'processor':proc,'camera':cam}
    for p in (ROOT/'db_migrations').glob('V0130__*.sql'):
        for m in re.finditer(r"\('([^']+)','([^']+)','([^']*)','([^']*)','([^']*)','([^']*)','([^']*)'",p.read_text()):
            b,n,d,r,bat,proc,cam=m.groups(); rows[(key(b),key(n))]={'brand':b,'model':n,'display':d,'ram':r,'battery':bat,'processor':proc,'camera':cam}
    return rows

def lit(v):
    if v is None: return 'NULL'
    if isinstance(v,list): return 'ARRAY['+', '.join(lit(x) for x in v)+']::text[]'
    return "'"+v.replace("'","''")+"'"

def build(files, revision):
    grouped=collections.defaultdict(list); rejects=[]
    for path,content in sorted(files):
        try: row=parse(path,content,revision)
        except (yaml.YAMLError,ValueError,TypeError) as e:
            rejects.append({'file':path,'reason':str(e)}); continue
        if not row:
            rejects.append({'file':path,'reason':'missing identity'}); continue
        grouped[(key(row['brand']),key(row['model']))].append(row)
    prior=existing_seed(); collisions=[]; existing=[]; new=[]
    for k,variants in sorted(grouped.items()):
        if len(variants)>1:
            collisions.append({'identity':k,'variants':variants}); continue
        row=variants[0]
        if k in prior:
            diff={f:{'seed':prior[k][f],'lineage':row[f]} for f in ('display','ram','battery','processor','camera') if row[f] and key(row[f])!=key(prior[k][f])}
            existing.append({'identity':k,'source':row['source_url'],'differences_for_review':diff,'storage_options':row['storage_options'],'model_codes':row['model_codes']})
        else:
            new.append(row)
    report={'source_revision':revision,'license':'CC BY-SA 3.0','source_files':len(files),'existing_seed_count':len(prior),'new_catalog_candidates':len(new),'by_type':dict(collections.Counter(r['device_type'] for r in new)),'by_brand':dict(collections.Counter(r['brand'] for r in new).most_common()),'existing_exact_matches':existing,'ambiguous_same_identity':collisions,'rejected':rejects,'missing_fields':{f:sum(r[f] is None for r in new) for f in ('display','ram','storage_options','battery','processor','camera')},'manufacturer_corrections':[{'brand':r['brand'],'model':r['model'],'camera':r['camera'],'source':r['camera_source_url']} for r in new if r['camera_source_url']], 'note':'Text differences are candidates for review, not proof of an error. Existing database entries are never overwritten.'}
    return new,report

def sql(rows, revision):
    fields=['brand','model','display','ram','battery','processor','camera','short_text','source_url','storage_options','model_codes','device_type','source_license','camera_source_url']
    header=f'''-- Hardware data derived from LineageOS Wiki (revision {revision}).
-- CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/
-- Source and attribution per row. Only hardware facts; no photos, firmware or user data.
-- Add-only: no stock, financial, or previously stored specifications are changed.
ALTER TABLE {SCHEMA}.phone_specs_catalog
  ADD COLUMN IF NOT EXISTS storage_options VARCHAR(120),
  ADD COLUMN IF NOT EXISTS model_codes TEXT[],
  ADD COLUMN IF NOT EXISTS device_type VARCHAR(40),
  ADD COLUMN IF NOT EXISTS source_license VARCHAR(40),
  ADD COLUMN IF NOT EXISTS identity_source_url VARCHAR(255),
  ADD COLUMN IF NOT EXISTS camera_source_url VARCHAR(255);
'''
    if not rows:return header
    values=',\n'.join('  ('+', '.join(lit(r[f]) for f in fields)+')' for r in rows)
    # Check case-insensitive matches too, preserve any manually added rows in production.
    return header+f'''INSERT INTO {SCHEMA}.phone_specs_catalog ({', '.join(fields)})
SELECT {', '.join('v.'+f for f in fields)} FROM (VALUES
{values}
) AS v({', '.join(fields)})
WHERE NOT EXISTS (SELECT 1 FROM {SCHEMA}.phone_specs_catalog c
  WHERE LOWER(c.brand)=LOWER(v.brand) AND LOWER(c.model)=LOWER(v.model))
ON CONFLICT (brand, model) DO NOTHING;
'''

def main():
    p=argparse.ArgumentParser(); p.add_argument('--source-dir',type=pathlib.Path); p.add_argument('--json-parts',type=pathlib.Path);p.add_argument('--revision',required=True);p.add_argument('--sql',type=pathlib.Path,required=True);p.add_argument('--report',type=pathlib.Path,required=True);a=p.parse_args()
    if not re.fullmatch(r'[0-9a-f]{40}',a.revision):p.error('revision must be pinned full commit SHA')
    if bool(a.source_dir)==bool(a.json_parts):p.error('choose exactly one input source')
    if a.source_dir:files=[(f.name,f.read_text()) for f in sorted(a.source_dir.glob('*.yml'))]
    else: files=[(f['path'],f['content']) for part in sorted(a.json_parts.glob('*.json')) for f in json.loads(part.read_text())]
    if not files: p.error('no source records')
    rows,report=build(files,a.revision);a.sql.write_text(sql(rows,a.revision));a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in report.items() if isinstance(v,(str,int))})

if __name__=='__main__':main()
