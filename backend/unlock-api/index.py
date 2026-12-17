"""Скупка24 — безопасный серверный шлюз для 3GSM REST v1."""
import json
import os
import logging
import hmac
from pathlib import Path
import sys
import psycopg2

sys.path.insert(0, str(Path(__file__).resolve().parent))
import v1

SCHEMA = v1.SCHEMA
CORS = {
    "Access-Control-Allow-Origin": os.environ.get("UNLOCK_ALLOWED_ORIGIN","https://skypka24.com"),
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Client-Token, X-Employee-Token",
    "Cache-Control": "no-store",
}
ADMIN = {"adminOverview", "syncServices", "publishService", "setPublic", "updateRequest",
         "adminGetOrders", "adminGetTransactions", "adminGetClients"}
READ = {"publicStatus", "catalog", "getServices", "myOrders", "getTransactions"}
POST = {"request", "track", "adminOverview", "syncServices", "publishService", "setPublic", "updateRequest",
        "adminGetOrders", "adminGetTransactions", "adminGetClients", "refreshStatus"}
NEW = {"publicStatus", "catalog", "request", "track", "adminOverview", "syncServices",
       "publishService", "setPublic", "updateRequest"}


def response(data, code=200):
    return {"statusCode": code, "headers": {**CORS,"Content-Type":"application/json; charset=utf-8"},
            "body": json.dumps(data, ensure_ascii=False, default=str)}


def fail(message, code=400):
    return response({"error":message}, code)


def token(event, name):
    return str({k.lower():v for k,v in (event.get("headers") or {}).items()}.get(name,"")).strip()


def owner(cur, event):
    value = token(event,"x-employee-token")
    if not value:
        return False
    cur.execute(f"""SELECT id FROM {SCHEMA}.employees
                   WHERE auth_token=%s AND token_expires_at>NOW() AND is_active=true
                   AND role='owner' LIMIT 1""",(value,))
    return bool(cur.fetchone())


def client(cur,event):
    value = token(event,"x-client-token")
    if not value:
        return None
    cur.execute(f"""SELECT id FROM {SCHEMA}.clients
                   WHERE auth_token=%s AND token_expires_at>NOW() LIMIT 1""",(value,))
    r=cur.fetchone()
    return r[0] if r else None


def records(cur, sql, args=()):
    cur.execute(sql,args)
    keys=[d[0] for d in cur.description]
    return [dict(zip(keys,row)) for row in cur.fetchall()]


def handler(event, context):
    method=event.get("httpMethod","GET")
    if method=="OPTIONS":
        return {"statusCode":200,"headers":CORS,"body":""}
    qs=event.get("queryStringParameters") or {}
    raw=event.get("body") or "{}"
    try:
        if isinstance(raw,str) and len(raw)>16000:
            return fail("Слишком большой запрос",413)
        body=json.loads(raw) if isinstance(raw,str) else raw
        if not isinstance(body,dict):
            return fail("Неверный формат")
    except (ValueError,TypeError):
        return fail("Неверный JSON")
    action=body.get("action") if method=="POST" else qs.get("action")
    if not isinstance(action,str):
        return fail("Укажите действие")
    # Never allow legacy frontend to spend the provider balance or self-credit.
    if action in {"createOrder","addTransaction","getOrderList","getBalance","ping","setMarkup","getMarkup"}:
        return fail("Действие отключено до проверки расчётов и авторизации",403)
    if action not in READ and action not in POST:
        return fail("Неизвестное действие",404)
    if (action in READ and method!="GET") or (action in POST and method!="POST"):
        return fail("Метод не поддерживается",405)
    conn=None
    try:
        conn=psycopg2.connect(os.environ["DATABASE_URL"])
        with conn.cursor() as cur:
            if action in ADMIN:
                cron_secret=os.environ.get("UNLOCK_SYNC_SECRET","")
                supplied=token(event,"x-sync-token")
                cron_ok=(action=="syncServices" and bool(cron_secret) and bool(supplied)
                         and hmac.compare_digest(cron_secret,supplied))
                if not cron_ok and not owner(cur,event):
                    return fail("Нет доступа",403)
            if action in NEW:
                try:
                    data=v1.dispatch(action,method,body,cur)
                    conn.commit()
                    return response(data)
                except ValueError as exc:
                    conn.rollback()
                    if action=="syncServices":
                        with conn.cursor() as error_cur:
                            error_cur.execute(f"UPDATE {SCHEMA}.unlock_v1_state SET last_error=%s WHERE id=1",(str(exc),))
                        conn.commit()
                    return fail(str(exc))
            if action=="getServices":
                return response({"services":v1.public_catalog(cur)})
            if action=="adminGetOrders":
                return response({"orders":records(cur,f"""SELECT id,client_id,service_name,gsm_order_id,
                                       price_client,status,created_at FROM {SCHEMA}.unlock_orders
                                       ORDER BY created_at DESC LIMIT 100""")})
            if action=="adminGetTransactions":
                return response({"transactions":records(cur,f"""SELECT id,client_id,type,amount,payment_status,
                                       created_at FROM {SCHEMA}.unlock_transactions
                                       ORDER BY created_at DESC LIMIT 200""")})
            if action=="adminGetClients":
                return response({"clients":records(cur,f"""SELECT DISTINCT c.id,c.full_name,c.email,c.phone
                                       FROM {SCHEMA}.clients c JOIN {SCHEMA}.unlock_orders o ON o.client_id=c.id LIMIT 100""")})
            cid=client(cur,event)
            if cid is None:
                return fail("Необходима авторизация",401)
            if action=="myOrders":
                return response({"orders":records(cur,f"""SELECT id,gsm_order_id,service_id,service_name,imei,quantity,
                                       price_client,status,created_at FROM {SCHEMA}.unlock_orders
                                       WHERE client_id=%s ORDER BY created_at DESC LIMIT 100""",(cid,))})
            if action=="getTransactions":
                return response({"transactions":records(cur,f"""SELECT id,type,amount,payment_status,description,created_at
                                       FROM {SCHEMA}.unlock_transactions WHERE client_id=%s ORDER BY created_at DESC LIMIT 50""",(cid,))})
            if action=="refreshStatus":
                try:
                    local_id=int(body.get("local_id"))
                except (ValueError,TypeError):
                    return fail("Укажите номер своего заказа")
                cur.execute(f"SELECT gsm_order_id FROM {SCHEMA}.unlock_orders WHERE id=%s AND client_id=%s",(local_id,cid))
                order=cur.fetchone()
                if not order or not order[0]:
                    return fail("Заказ не найден",404)
                try:
                    success=v1.call("getimeiorder",{"ID":order[0]})
                except ValueError as exc:
                    return fail(str(exc),502)
                status={"0":"pending","1":"processing","3":"failed","4":"completed"}.get(str(success.get("STATUS")))
                if not status:
                    return fail("Неизвестный статус поставщика",502)
                cur.execute(f"UPDATE {SCHEMA}.unlock_orders SET status=%s,updated_at=NOW() WHERE id=%s AND client_id=%s",(status,local_id,cid))
                conn.commit()
                return response({"status":status,"gsm_order_id":order[0]})
        return fail("Неизвестное действие",404)
    except Exception:
        if conn:
            conn.rollback()
        # Do not log raw exceptions that may contain SQL values, contact details or credentials.
        logging.error("unlock-api: internal failure")
        return fail("Сервис временно недоступен",503)
    finally:
        if conn:
            conn.close()
