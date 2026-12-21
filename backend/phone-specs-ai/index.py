"""
Генерация подробных характеристик смартфонов через ИИ (Polza.ai GPT-4o).
Сначала пробуем найти модель в локальном справочнике phone_specs_catalog (smarfony.ru).
Если нашли — используем её данные, ИИ только дополняет/форматирует.
Формат — компактный, под термоэтикетку 58×40 мм (5–6 строк).
- POST /?action=generate_one  body={item_id} — сгенерировать для одного товара
- POST /?action=generate_batch body={limit:30, only_empty:true} — пакетная генерация
- GET  /?action=status — статистика: сколько обработано / осталось
"""

import json
import os
import re
import unicodedata
import urllib.request
import urllib.error
import psycopg2

SCHEMA = os.environ.get('MAIN_DB_SCHEMA', 't_p31606708_tech_buying_service')
HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Auth-Token',
    'Content-Type': 'application/json',
}

PROMPT_TPL = (
    "Сгенерируй РЕАЛЬНЫЕ подробные характеристики смартфона компактно для термоэтикетки 58×40 мм.\n"
    "Модель: {title}\n"
    "{hint}"
    "\nФормат — РОВНО 4 строки, каждая — категория и параметры через запятую. Пример:\n"
    "Экран: 6,74″, IPS, 720×1600 пикс, 90 Гц.\n"
    "Память: 3 ГБ ОЗУ, 64 ГБ ПЗУ + слот для microSD (до 1 ТБ).\n"
    "Аккумулятор: 5000 мАч, зарядка 10 Вт; процессор: Unisoc Tiger T612 (8 ядер, 1,82 ГГц), ОС: Android 13.\n"
    "Камера: 50 Мп основная, 8 Мп фронт, вспышка LED.\n\n"
    "Требования:\n"
    "- Только реальные параметры этой модели, не выдумывай.\n"
    "- Если точная модификация неизвестна — оставь неизвестные параметры пустыми, не выбирай базовую версию.\n"
    "- Категории строго: Экран, Память, Аккумулятор, Камера.\n"
    "- Каждая строка ≤ 90 символов.\n"
    "- Без заголовков, эмодзи, маркировок.\n"
    "- ВАЖНО: Для устройств Apple / iPhone НЕ указывай ОЗУ вообще (ни в specs, ни в specs_short). "
    "В строке 'Память' для iPhone пиши только встроенную память (ПЗУ): например 'Память: 128 ГБ.'.\n"
    "- Только сами 4 строки в ответе, ничего больше.\n"
    "- Также верни РАЗВЁРНУТОЕ краткое описание одной строкой 80-150 символов в формате specs_short.\n"
    "  Если известны, начни specs_short с диагонали и формата памяти '{ram_storage}', далее аккумулятор/процессор/камера.\n"
    "  Для iPhone/Apple память — ТОЛЬКО ПЗУ, например '128GB' (без ОЗУ).\n"
    "  Пример Android: '6.74\" IPS 90Hz, 4/128GB, 5000mAh, 50MP, Unisoc T612'.\n"
    "  Пример iPhone:  '6.1\" Super Retina XDR, 128GB, A14 Bionic, 5G, 12+12MP, 2815mAh'.\n"
    "- specs_short не длиннее 150 символов; неизвестную память и прочие параметры не придумывай.\n\n"
    "Верни строго JSON: {{\"specs\": \"...4 строки через \\\\n...\", \"specs_short\": \"...\"}}"
)


def is_apple_device(title: str = '', brand: str = '', model: str = '') -> bool:
    t = f"{title} {brand} {model}".lower()
    return 'iphone' in t or 'apple' in t


def get_conn():
    return psycopg2.connect(os.environ['DATABASE_URL'])


def parse_storage(storage_str: str):
    """Парсит '4/128' '4/128GB' '128' в (ram_gb, storage_gb)."""
    if not storage_str:
        return None, None
    m = re.search(r'(\d{1,3})\s*/\s*(\d{2,4})', storage_str)
    if m:
        return int(m.group(1)), int(m.group(2))
    m = re.search(r'(\d{2,4})', storage_str)
    if m:
        return None, int(m.group(1))
    return None, None


def catalog_key(value):
    value = unicodedata.normalize('NFKC', value or '').casefold().replace('+', ' plus ')
    return ' '.join(re.findall(r'[^\W_]+', value))


# Strip only recognized storage suffixes, never a model number such as A55 or S20.
_MEMORY_SUFFIX = re.compile(
    r'\s+(?:(?:\d{1,2})\s*/\s*)?(?:16|32|64|128|256|512|1024|2048|1\s*(?:TB|ТБ)|2\s*(?:TB|ТБ))\s*(?:GB|ГБ)?\s*$',
    re.IGNORECASE,
)


def title_keys(value):
    value = (value or '').strip()
    return {catalog_key(value), catalog_key(_MEMORY_SUFFIX.sub('', value))} - {''}


def matching_catalog_rows(rows, brand, model, title):
    brand_key = catalog_key(brand)
    # Brand/model explicitly entered by the operator has priority.
    search = title_keys(f'{brand} {model}') if brand and model else title_keys(title or model)
    matches = []
    for row in rows:
        rb, rm = catalog_key(row[6]), catalog_key(row[7])
        if brand_key and rb != brand_key:
            continue
        # Exact full name, exact standalone model, or exact model code.
        keys = {rm, catalog_key(row[6] + ' ' + row[7])}
        if rb == 'samsung' and rm.startswith('galaxy '):
            keys.add('samsung ' + rm[7:])
        if rb == 'apple' and rm.startswith('iphone se '):
            generation = {'2016': '1st', '2020': '2nd', '2022': '3rd'}.get(rm[-4:])
            if generation:
                keys.add('iphone se ' + generation + ' generation')
        for code in row[9] or []:
            keys.add(catalog_key(code))
            keys.add(catalog_key(row[6] + ' ' + code))
        if keys.intersection(search):
            matches.append(row)
    return matches


def find_in_catalog(cur, brand: str, model: str, title: str):
    """Use a unique exact model identity; never a substring or arbitrary variant."""
    if not (title or model):
        return None
    cur.execute(
        f"SELECT display, ram, battery, processor, camera, short_text, brand, model, "
        f"to_jsonb(c)->>'storage_options', to_jsonb(c)->'model_codes', "
        f"to_jsonb(c)->>'device_type', source_url, to_jsonb(c)->>'identity_source_url' "
        f"FROM {SCHEMA}.phone_specs_catalog c"
    )
    matches = matching_catalog_rows(cur.fetchall(), brand, model, title)
    return matches[0] if len(matches) == 1 else None


def catalog_metadata(row):
    return {'brand': row[6], 'model': row[7], 'storage_options': row[8],
            'model_codes': row[9] or [], 'device_type': row[10],
            'source_url': row[11], 'identity_source_url': row[12],
            'ram_options': None if is_apple_device(brand=row[6]) else row[1]}


def call_polza(prompt: str) -> dict:
    api_key = os.environ.get('POLZA_AI_API_KEY', '')
    if not api_key:
        raise ValueError('POLZA_AI_API_KEY not set')

    payload = json.dumps({
        "model": "gpt-4o-mini",
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": 500,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }).encode('utf-8')

    req = urllib.request.Request(
        'https://api.polza.ai/v1/chat/completions',
        data=payload,
        headers={
            'Content-Type': 'application/json',
            'Authorization': f'Bearer {api_key}',
        },
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = json.loads(resp.read())
    raw = data['choices'][0]['message']['content'].strip()
    if raw.startswith('```'):
        raw = raw.strip('`')
        if raw.startswith('json'):
            raw = raw[4:]
        raw = raw.strip()
    parsed = json.loads(raw)
    specs = (parsed.get('specs') or '').strip()
    short = (parsed.get('specs_short') or '').strip()
    return {'specs': specs[:500], 'specs_short': short[:160]}


def build_from_catalog(cat_row, ram_gb, storage_gb, is_apple: bool = False) -> dict:
    """Format catalog hardware and confirmed unit memory without inventing a variant."""
    display, ram, battery, processor, camera, _ = cat_row[:6]
    if len(cat_row) > 6:
        is_apple = is_apple or is_apple_device(brand=cat_row[6])
    ram_storage = ''
    mem_parts = []
    if not is_apple and ram_gb:
        mem_parts.append(f'{ram_gb} ГБ ОЗУ')
    if storage_gb:
        mem_parts.append(f'{storage_gb} ГБ ПЗУ')
        ram_storage = f'{ram_gb}/{storage_gb}GB' if ram_gb and not is_apple else f'{storage_gb}GB'
    elif ram_gb and not is_apple:
        ram_storage = f'{ram_gb}GB RAM'
    lines = [
        f"Экран: {display or '—'}.",
        f"Память: {', '.join(mem_parts) or '—'}.",
        f"Аккумулятор: {battery or '—'}; процессор: {processor or '—'}.",
        f"Камера: {camera or '—'}.",
    ]
    short = ', '.join(x for x in (display, ram_storage, processor, battery, camera) if x)
    return {'specs': '\n'.join(lines)[:500], 'specs_short': short[:160]}


def memory_from_title(title, row):
    """Recognize only a memory suffix typed by the operator, not catalog defaults."""
    text = (title or '').strip()
    match = re.search(r'\s+(\d{1,2})\s*/\s*(16|32|64|128|256|512|1024|2048)\s*(?:GB|ГБ)?$', text, re.I)
    if match:
        return int(match[1]), int(match[2])
    match = re.search(r'\s+(16|32|64|128|256|512|1024|2048)\s*(?:GB|ГБ)$', text, re.I)
    if match:
        return None, int(match[1])
    match = re.search(r'\s+(1|2)\s*(?:TB|ТБ)$', text, re.I)
    if match:
        return None, int(match[1]) * 1024
    # Bare 128/256 etc is accepted only when the remaining title is itself an
    # exact catalog model and the size is among published storage options.
    match = re.search(r'\s+(64|128|256|512|1024|2048)$', text)
    if match and row[8]:
        prefix = text[:match.start()]
        valid = {catalog_key(row[7]), catalog_key(row[6] + ' ' + row[7])}
        if catalog_key(prefix) in valid and catalog_key(text) not in valid:
            options = {int(x) for x in re.findall(r'\b\d+\b', row[8])}
            if int(match[1]) in options:
                return None, int(match[1])
    return None, None


def catalog_lookup(title, brand='', model='', ram_gb=None, storage_gb=None):
    """Read-only lookup: no AI call, no inventory writes on miss or hit."""
    conn = get_conn()
    cur = conn.cursor()
    try:
        row = find_in_catalog(cur, brand, model, title)
        if not row:
            return {'ok': True, 'found': False, 'source': 'catalog'}
        parsed_ram, parsed_storage = memory_from_title(title, row)
        ram_gb, storage_gb = ram_gb or parsed_ram, storage_gb or parsed_storage
        if is_apple_device(brand=row[6]):
            ram_gb = None
        return {'ok': True, 'found': True, 'source': 'catalog',
                'ram_gb': ram_gb, 'storage_gb': storage_gb,
                **catalog_metadata(row), **build_from_catalog(row, ram_gb, storage_gb)}
    finally:
        cur.close()
        conn.close()


def generate_for_item(item_id: int) -> dict:
    conn = get_conn()
    cur = conn.cursor()
    cur.execute(
        f"SELECT id, title, brand, model, storage, ram_gb, storage_gb FROM {SCHEMA}.slshop_items WHERE id=%s",
        (item_id,),
    )
    row = cur.fetchone()
    if not row:
        cur.close(); conn.close()
        return {'ok': False, 'error': 'item not found'}
    iid, title, brand, model, storage, ram_gb, storage_gb = row

    # Если ram_gb/storage_gb не заданы — пробуем парсить из storage
    if not ram_gb or not storage_gb:
        p_ram, p_st = parse_storage(storage or '')
        ram_gb = ram_gb or p_ram
        storage_gb = storage_gb or p_st

    text = title or ''
    if brand or model:
        text = f"{brand or ''} {model or ''}".strip()
        if storage_gb and ram_gb:
            text += f" {ram_gb}/{storage_gb}GB"
        elif storage_gb:
            text += f" {storage_gb}GB"
        if title and title not in text:
            text += f' — {title}'

    is_apple = is_apple_device(title or '', brand or '', model or '')

    # 1) Пробуем найти в справочнике
    cat = find_in_catalog(cur, brand or '', model or '', title or text)
    used_source = 'catalog' if cat else 'ai'
    if cat:
        try:
            result = build_from_catalog(cat, ram_gb, storage_gb, is_apple=is_apple)
        except Exception:
            result = None
    else:
        result = None

    # 2) Если в справочнике нет или сборка не удалась — идём в ИИ с подсказкой
    if not result:
        used_source = 'ai'
        ram_storage = ''
        if is_apple:
            if storage_gb:
                ram_storage = f"{storage_gb}GB"
        else:
            if ram_gb and storage_gb:
                ram_storage = f"{ram_gb}/{storage_gb}GB"
            elif storage_gb:
                ram_storage = f"{storage_gb}GB"
        hint = ''
        if ram_storage:
            hint = f"Память (точно): {ram_storage}.\n"
        if is_apple:
            hint += "Это устройство Apple/iPhone — НЕ указывай ОЗУ нигде, только встроенную память.\n"
        default_short = 'не указана'
        prompt = PROMPT_TPL.format(title=text, hint=hint, ram_storage=ram_storage or default_short)
        try:
            result = call_polza(prompt)
        except Exception as e:
            cur.close(); conn.close()
            return {'ok': False, 'error': f'AI error: {e}'}

    cur.execute(
        f"UPDATE {SCHEMA}.slshop_items SET specs=%s, specs_short=%s, "
        f"ram_gb=COALESCE(ram_gb, %s), storage_gb=COALESCE(storage_gb, %s), updated_at=NOW() WHERE id=%s",
        (result['specs'], result['specs_short'], ram_gb, storage_gb, iid),
    )
    conn.commit()
    cur.close(); conn.close()
    return {
        'ok': True, 'item_id': iid,
        'specs': result['specs'], 'specs_short': result['specs_short'],
        'source': used_source,
    }


def generate_draft(title: str, brand: str = '', model: str = '',
                   ram_gb: int = None, storage_gb: int = None) -> dict:
    """Генерация specs/specs_short без записи в БД (для формы приёмки)."""
    conn = get_conn()
    cur = conn.cursor()

    text = title or f"{brand or ''} {model or ''}".strip()
    if (brand or model) and storage_gb:
        text = f"{brand or ''} {model or ''}".strip()
        if ram_gb and storage_gb:
            text += f" {ram_gb}/{storage_gb}GB"
        elif storage_gb:
            text += f" {storage_gb}GB"
        if title and title not in text:
            text += f' — {title}'

    is_apple = is_apple_device(title or '', brand or '', model or '')

    cat = find_in_catalog(cur, brand or '', model or '', title or text)
    used_source = 'catalog' if cat else 'ai'
    result = None
    if cat:
        try:
            result = build_from_catalog(cat, ram_gb, storage_gb, is_apple=is_apple)
        except Exception:
            result = None

    if not result:
        used_source = 'ai'
        ram_storage = ''
        if is_apple:
            if storage_gb:
                ram_storage = f"{storage_gb}GB"
        else:
            if ram_gb and storage_gb:
                ram_storage = f"{ram_gb}/{storage_gb}GB"
            elif storage_gb:
                ram_storage = f"{storage_gb}GB"
        hint = f"Память (точно): {ram_storage}.\n" if ram_storage else ''
        if is_apple:
            hint += "Это устройство Apple/iPhone — НЕ указывай ОЗУ нигде, только встроенную память.\n"
        default_short = 'не указана'
        prompt = PROMPT_TPL.format(title=text, hint=hint, ram_storage=ram_storage or default_short)
        try:
            result = call_polza(prompt)
        except Exception as e:
            cur.close(); conn.close()
            return {'ok': False, 'error': f'AI error: {e}'}

    cur.close(); conn.close()
    return {
        'ok': True,
        'specs': result['specs'],
        'specs_short': result['specs_short'],
        'source': used_source,
        **(catalog_metadata(cat) if cat and used_source == 'catalog' else {}),
    }


def generate_batch(limit: int = 20, only_empty: bool = True, only_short: bool = False) -> dict:
    conn = get_conn()
    cur = conn.cursor()
    if only_short:
        where_clause = "AND (i.specs_short IS NULL OR LENGTH(i.specs_short) < 50 OR i.specs IS NULL OR i.specs = '')"
    elif only_empty:
        where_clause = "AND (i.specs IS NULL OR i.specs = '')"
    else:
        where_clause = ""
    cur.execute(
        f"""
        SELECT i.id FROM {SCHEMA}.slshop_items i
        LEFT JOIN {SCHEMA}.slshop_categories c ON c.id = i.category_id
        WHERE (c.slug IN ('mob_phones','techno_spark') OR c.name IN ('Мобильные телефоны','Смартфоны'))
          AND i.status NOT IN ('sold','returned')
        {where_clause}
        ORDER BY i.id
        LIMIT %s
        """,
        (limit,),
    )
    ids = [r[0] for r in cur.fetchall()]
    cur.close(); conn.close()

    done = 0
    errors = []
    for iid in ids:
        r = generate_for_item(iid)
        if r.get('ok'):
            done += 1
        else:
            errors.append({'id': iid, 'error': r.get('error')})
    return {'ok': True, 'processed': done, 'total_in_batch': len(ids), 'errors': errors}


def get_status() -> dict:
    conn = get_conn()
    cur = conn.cursor()
    cur.execute(
        f"""
        SELECT
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE i.specs IS NULL OR i.specs = '') AS empty,
          COUNT(*) FILTER (WHERE i.specs_short IS NULL OR LENGTH(i.specs_short) < 50) AS short
        FROM {SCHEMA}.slshop_items i
        LEFT JOIN {SCHEMA}.slshop_categories c ON c.id = i.category_id
        WHERE (c.slug IN ('mob_phones','techno_spark') OR c.name IN ('Мобильные телефоны','Смартфоны'))
          AND i.status NOT IN ('sold','returned')
        """
    )
    total, empty, short = cur.fetchone()
    cur.execute(f"SELECT COUNT(*) FROM {SCHEMA}.phone_specs_catalog")
    catalog_size = cur.fetchone()[0]
    cur.close(); conn.close()
    return {'ok': True, 'total': total, 'empty': empty, 'short': short,
            'filled': total - empty, 'catalog_size': catalog_size}


def handler(event, context):
    """Генерация характеристик смартфонов через ИИ + справочник smarfony.ru."""
    method = event.get('httpMethod', 'GET')
    if method == 'OPTIONS':
        return {'statusCode': 200, 'headers': HEADERS, 'body': ''}

    qs = event.get('queryStringParameters') or {}
    action = qs.get('action', 'status')

    try:
        if action == 'status':
            return {'statusCode': 200, 'headers': HEADERS,
                    'body': json.dumps(get_status(), ensure_ascii=False)}

        body_raw = event.get('body') or '{}'
        try:
            body = json.loads(body_raw) if isinstance(body_raw, str) else body_raw
        except Exception:
            body = {}

        if action == 'generate_one':
            iid = int(body.get('item_id') or 0)
            if not iid:
                return {'statusCode': 400, 'headers': HEADERS,
                        'body': json.dumps({'ok': False, 'error': 'item_id required'})}
            return {'statusCode': 200, 'headers': HEADERS,
                    'body': json.dumps(generate_for_item(iid), ensure_ascii=False)}

        if action in ('generate_draft', 'catalog_lookup'):
            t = (body.get('title') or '').strip()
            b = (body.get('brand') or '').strip()
            m = (body.get('model') or '').strip()
            if not t and not (b or m):
                return {'statusCode': 400, 'headers': HEADERS,
                        'body': json.dumps({'ok': False, 'error': 'title required'})}
            ram = body.get('ram_gb')
            stg = body.get('storage_gb')
            try:
                ram = int(ram) if ram not in (None, '', 0, '0') else None
            except Exception:
                ram = None
            try:
                stg = int(stg) if stg not in (None, '', 0, '0') else None
            except Exception:
                stg = None
            return {'statusCode': 200, 'headers': HEADERS,
                    'body': json.dumps((catalog_lookup if action == 'catalog_lookup' else generate_draft)(t, b, m, ram, stg), ensure_ascii=False)}

        if action == 'generate_batch':
            limit = int(body.get('limit') or 20)
            only_empty = bool(body.get('only_empty', True))
            only_short = bool(body.get('only_short', False))
            return {'statusCode': 200, 'headers': HEADERS,
                    'body': json.dumps(generate_batch(limit, only_empty, only_short), ensure_ascii=False)}

        return {'statusCode': 400, 'headers': HEADERS,
                'body': json.dumps({'ok': False, 'error': 'unknown action'})}
    except Exception as e:
        return {'statusCode': 500, 'headers': HEADERS,
                'body': json.dumps({'ok': False, 'error': str(e)}, ensure_ascii=False)}