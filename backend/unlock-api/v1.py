"""3GSM REST v1 catalog and owner-reviewed requests.

This module deliberately does not transmit paid orders or accept payment claims.
The first production stage is read-only to the supplier.
"""
import hashlib
import json
import os
import re
import secrets
from decimal import Decimal, InvalidOperation
from urllib import request, parse, error

SCHEMA = "t_p31606708_tech_buying_service"
API_URL = "https://3gsm.ru/api/v1"
CATEGORIES = {"activation", "operator", "diagnostics", "software"}
REQUEST_STATES = {"new", "reviewing", "quoted", "in_progress", "completed", "declined"}
# Do not publish services that disable account or enterprise ownership protections.
RESTRICTED = re.compile(r"\b(frp|bypass|icloud|mdm|blacklist|lost|stolen|rmm|kg lock|financ\w*|find my)\b|activation\s*lock|google\s*lock|account\s*(unlock|remov)|обход|сняти[ея]\s+(аккаунт|учётн|учетн)|изменен\w*\s*imei", re.I)


def call(action, parameters=None):
    if action not in {"accountinfo", "imeiservicelist", "serverservicelist", "getimeiorder", "getserverorder"}:
        raise ValueError("Supplier action not enabled")
    username = os.environ.get("DHRU_USERNAME", "").strip()
    key = os.environ.get("GSMSM_API_KEY", "").strip()
    if not username or not key:
        raise ValueError("Настройте серверные секреты 3GSM")
    payload = {"username": username, "apiaccesskey": key, "action": action}
    for k, v in (parameters or {}).items():
        payload[f"parameters[{k}]"] = str(v)
    req = request.Request(API_URL, data=parse.urlencode(payload).encode(),
                          headers={"Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded"},
                          method="POST")
    try:
        # Never log request bodies, account info, or upstream responses.
        with request.urlopen(req, timeout=20) as res:
            raw = res.read(15_000_001)
        if len(raw) > 15_000_000:
            raise ValueError("Слишком большой ответ поставщика")
        result = json.loads(raw)
    except (error.URLError, TimeoutError, UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError("3GSM не ответил корректно") from exc
    if not isinstance(result, dict) or result.get("ERROR"):
        raise ValueError("3GSM отклонил запрос: проверьте ключ и разрешённый IP")
    success = result.get("SUCCESS")
    if isinstance(success, list) and success and isinstance(success[0], dict):
        return success[0]
    if isinstance(success, dict):
        return success
    raise ValueError("Неизвестный формат ответа 3GSM")


def amount(value):
    try:
        d = Decimal(str(value))
        if not d.is_finite() or d < 0 or d > Decimal("99999999"):
            return None
        return d.quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError, TypeError):
        return None


def account_info(success):
    a = success.get("AccountInfo") or success.get("AccoutInfo") or {}
    balance = amount(a.get("creditraw"))
    currency = str(a.get("currency") or "").upper()
    if balance is None or not re.fullmatch(r"[A-Z]{3}", currency):
        raise ValueError("Не удалось распознать баланс и валюту 3GSM")
    return balance, currency


def parse_catalog(success):
    groups = success.get("LIST")
    if not isinstance(groups, (dict, list)):
        raise ValueError("Неизвестная структура списка услуг")
    rows = []
    items = groups.items() if isinstance(groups, dict) else enumerate(groups)
    seen = set()
    for group_key, group in items:
        if not isinstance(group, dict):
            continue
        group_name = str(group.get("GROUPNAME") or group_key)[:240]
        raw_kind = str(group.get("GROUPTYPE") or "").upper()
        kind = "SERVER" if "SERVER" in raw_kind else "IMEI" if "IMEI" in raw_kind else "UNKNOWN"
        svcs = group.get("SERVICES", {})
        if not isinstance(svcs, (dict, list)):
            continue
        for key, svc in (svcs.items() if isinstance(svcs, dict) else enumerate(svcs)):
            if not isinstance(svc, dict):
                continue
            sid = str(svc.get("SERVICEID") or (key if isinstance(svcs, dict) else "")).strip()
            title = str(svc.get("SERVICENAME") or "").strip()[:300]
            price = amount(svc.get("CREDIT"))
            if not sid or len(sid) > 100 or not title or price is None:
                continue
            item_kind = str(svc.get("SERVICETYPE") or raw_kind).upper()
            effective_kind = "SERVER" if "SERVER" in item_kind else "IMEI" if "IMEI" in item_kind else kind
            code = f"{effective_kind}:{sid}"
            if code in seen:
                raise ValueError("Дублирующийся идентификатор услуги 3GSM")
            seen.add(code)
            info = str(svc.get("INFO") or "")
            rows.append({"code": code, "service_id": sid, "kind": effective_kind,
                         "supplier_title": title, "supplier_group": group_name,
                         "supplier_price": price, "eta": str(svc.get("TIME") or "")[:120],
                         "restricted": bool(RESTRICTED.search(" ".join((title, group_name, info))))})
    if not rows:
        raise ValueError("3GSM вернул пустой каталог")
    return rows


def ready(cur):
    cur.execute(f"""SELECT enabled, last_sync_at, last_error, currency,
                          last_sync_at > NOW() - INTERVAL '24 hours' AS fresh
                   FROM {SCHEMA}.unlock_v1_state WHERE id=1""")
    state = cur.fetchone()
    cur.execute(f"""SELECT COUNT(*) FROM {SCHEMA}.unlock_v1_catalog
                   WHERE active AND published AND NOT restricted AND public_title IS NOT NULL
                     AND price_rub > 0""")
    count = cur.fetchone()[0]
    return bool(state and state[0] and state[4] and not state[2] and count), count


def public_catalog(cur):
    active, _ = ready(cur)
    if not active:
        return []
    cur.execute(f"""SELECT public_id, public_title, category, price_rub, eta
                   FROM {SCHEMA}.unlock_v1_catalog
                   WHERE active AND published AND NOT restricted AND public_title IS NOT NULL
                     AND price_rub > 0 ORDER BY category, public_title""")
    return [{"id": a, "title": b, "category": c, "price_rub": str(d), "eta": e}
            for a,b,c,d,e in cur.fetchall()]


def sync(cur):
    cur.execute("SELECT pg_advisory_xact_lock(hashtext('unlock_v1_sync'))")
    balance, currency = account_info(call("accountinfo"))
    rows = parse_catalog(call("imeiservicelist"))  # REST v1 combines IMEI and SERVER.
    cur.execute(f"SELECT currency FROM {SCHEMA}.unlock_v1_state WHERE id=1")
    previous = cur.fetchone()
    # Price/currency/title changes or removal invalidate publication until re-reviewed.
    cur.execute(f"UPDATE {SCHEMA}.unlock_v1_catalog SET active=false")
    if previous and previous[0] and previous[0] != currency:
        cur.execute(f"UPDATE {SCHEMA}.unlock_v1_catalog SET published=false")
    for row in rows:
        cur.execute(f"""INSERT INTO {SCHEMA}.unlock_v1_catalog AS c
                        (code, service_id, kind, supplier_title, supplier_group, supplier_price, eta, restricted, public_id, active)
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,true)
                        ON CONFLICT(code) DO UPDATE SET
                          supplier_title=EXCLUDED.supplier_title,supplier_group=EXCLUDED.supplier_group,
                          supplier_price=EXCLUDED.supplier_price,eta=EXCLUDED.eta,restricted=EXCLUDED.restricted,
                          active=true, updated_at=NOW(),
                          published=CASE WHEN c.supplier_price=EXCLUDED.supplier_price
                                       AND c.supplier_title=EXCLUDED.supplier_title
                                       AND c.supplier_group=EXCLUDED.supplier_group
                                       AND NOT EXCLUDED.restricted THEN c.published ELSE false END""",
                    tuple(row[k] for k in ("code","service_id","kind","supplier_title","supplier_group","supplier_price","eta","restricted")) + (secrets.token_urlsafe(16),))
    cur.execute(f"UPDATE {SCHEMA}.unlock_v1_catalog SET published=false WHERE NOT active")
    cur.execute(f"""UPDATE {SCHEMA}.unlock_v1_state SET last_sync_at=NOW(), last_error=NULL,
                   supplier_balance=%s,currency=%s WHERE id=1""", (balance,currency))
    return {"ok": True, "count": len(rows), "imei": sum(r["kind"] == "IMEI" for r in rows),
            "server": sum(r["kind"] == "SERVER" for r in rows)}


def issue_lookup():
    token = secrets.token_urlsafe(24)
    return token, hashlib.sha256(token.encode()).hexdigest()


def trim(body, field, limit):
    v = body.get(field)
    return v.strip()[:limit] if isinstance(v, str) else ""


def validate_inquiry(body):
    name = trim(body,"name",80)
    phone = re.sub(r"\D","",trim(body,"phone",30))
    if len(phone) == 10:
        phone = "7" + phone
    if len(phone) == 11 and phone[0] == "8":
        phone = "7" + phone[1:]
    model = trim(body,"model",100)
    notes = trim(body,"notes",500)
    category = trim(body,"category",40)
    service = trim(body,"service",120)
    if not (2 <= len(name) <= 80 and re.fullmatch(r"7\d{10}",phone) and model and category in CATEGORIES
            and body.get("consent") is True and body.get("ownership") is True and not body.get("website")):
        raise ValueError("Проверьте имя, российский номер, модель, категорию и согласия")
    if re.search(r"\b\d{15}\b",notes):
        raise ValueError("Не указывайте IMEI, пароли или коды в заявке")
    return name, "+"+phone, model, notes, category, service


def dispatch(action, method, body, cur):
    if action == "publicStatus":
        enabled, count = ready(cur)
        return {"available": enabled, "service_count": count if enabled else 0}
    if action == "catalog":
        return {"services": public_catalog(cur)}
    if action == "track":
        token = trim(body,"token",100)
        if len(token) < 30:
            raise ValueError("Проверьте код заявки")
        cur.execute(f"""SELECT id, status, model, category, quote_rub, created_at, updated_at
                       FROM {SCHEMA}.unlock_v1_requests WHERE lookup_hash=%s""",
                    (hashlib.sha256(token.encode()).hexdigest(),))
        r = cur.fetchone()
        return {"request": dict(zip(("id","status","model","category","quote_rub","created_at","updated_at"),r)) if r else None}
    if action == "request":
        enabled, _ = ready(cur)
        if not enabled:
            raise ValueError("Онлайн-приём пока закрыт. Свяжитесь с сервисом напрямую")
        name, phone, model, notes, category, service = validate_inquiry(body)
        cur.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (phone,))
        cur.execute(f"""SELECT COUNT(*) FROM {SCHEMA}.unlock_v1_requests
                       WHERE phone=%s AND created_at>NOW()-INTERVAL '30 minutes'""", (phone,))
        if cur.fetchone()[0] >= 3:
            raise ValueError("Слишком много заявок. Попробуйте позже")
        if service:
            cur.execute(f"""SELECT category,code FROM {SCHEMA}.unlock_v1_catalog
                           WHERE public_id=%s AND active AND published AND NOT restricted AND price_rub>0""",
                        (service,))
            row = cur.fetchone()
            if not row or row[0] != category:
                raise ValueError("Услуга сейчас недоступна")
            service = row[1]
        token, digest = issue_lookup()
        cur.execute(f"""INSERT INTO {SCHEMA}.unlock_v1_requests
                       (name,phone,model,notes,category,service_code,lookup_hash)
                       VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                    (name,phone,model,notes,category,service or None,digest))
        return {"ok":True,"id":cur.fetchone()[0],"token":token}
    if action == "adminOverview":
        cur.execute(f"""SELECT enabled,last_sync_at,last_error,supplier_balance,currency
                       FROM {SCHEMA}.unlock_v1_state WHERE id=1""")
        state = dict(zip(("enabled","last_sync_at","last_error","supplier_balance","currency"),cur.fetchone()))
        state["available"], state["published_count"] = ready(cur)
        cur.execute(f"""SELECT code,kind,supplier_title,supplier_group,supplier_price,eta,restricted,active,
                              public_title,category,price_rub,published
                       FROM {SCHEMA}.unlock_v1_catalog ORDER BY published DESC, active DESC, supplier_title""")
        names = ("code","kind","supplier_title","supplier_group","supplier_price","eta","restricted","active",
                 "public_title","category","price_rub","published")
        catalog = [dict(zip(names,r)) for r in cur.fetchall()]
        cur.execute(f"""SELECT id, name, phone, model, notes, category, service_code, status, quote_rub, created_at
                       FROM {SCHEMA}.unlock_v1_requests ORDER BY created_at DESC LIMIT 200""")
        requests = [dict(zip(("id","name","phone","model","notes","category","service_code","status","quote_rub","created_at"),r)) for r in cur.fetchall()]
        return {"state":state,"catalog":catalog,"requests":requests}
    if action == "syncServices":
        return sync(cur)
    if action == "publishService":
        code = trim(body,"code",120)
        if body.get("published") is False:
            cur.execute(f"UPDATE {SCHEMA}.unlock_v1_catalog SET published=false WHERE code=%s RETURNING code",(code,))
        else:
            title, category = trim(body,"title",120), trim(body,"category",40)
            price = amount(body.get("price_rub"))
            if not title or category not in CATEGORIES or not price or RESTRICTED.search(title) or body.get("approved") is not True:
                raise ValueError("Укажите безопасное название, категорию, цену в рублях и подтвердите проверку услуги")
            cur.execute(f"""UPDATE {SCHEMA}.unlock_v1_catalog SET public_title=%s,category=%s,price_rub=%s,published=true
                           WHERE code=%s AND active AND NOT restricted AND kind<>'UNKNOWN' RETURNING code""",
                        (title,category,price,code))
        if not cur.fetchone():
            raise ValueError("Услуга недоступна или требует дополнительной проверки")
        return {"ok":True}
    if action == "setPublic":
        enable = body.get("enabled") is True
        cur.execute(f"UPDATE {SCHEMA}.unlock_v1_state SET enabled=%s WHERE id=1", (enable,))
        if enable and not ready(cur)[0]:
            raise ValueError("Сначала выполните успешную синхронизацию и опубликуйте проверенную услугу")
        return {"ok":True,"enabled":enable}
    if action == "updateRequest":
        rid = body.get("id")
        status = trim(body,"status",30)
        quote = amount(body.get("quote_rub")) if body.get("quote_rub") not in (None,"") else None
        if not isinstance(rid,int) or isinstance(rid,bool) or status not in REQUEST_STATES or (status=="quoted" and not quote):
            raise ValueError("Проверьте статус и стоимость")
        cur.execute(f"""UPDATE {SCHEMA}.unlock_v1_requests SET status=%s,quote_rub=COALESCE(%s,quote_rub),
                       updated_at=NOW() WHERE id=%s RETURNING id""",(status,quote,rid))
        if not cur.fetchone():
            raise ValueError("Заявка не найдена")
        return {"ok":True}
    raise ValueError("Неизвестное действие")
