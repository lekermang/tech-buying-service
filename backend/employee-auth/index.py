from contextlib import closing
import json
import os
import secrets
import hashlib
from datetime import datetime, timedelta, timezone

import psycopg2

HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Employee-Token, Authorization',
    'Content-Type': 'application/json',
}
SCHEMA = 't_p31606708_tech_buying_service'




def get_conn():
    return psycopg2.connect(os.environ['DATABASE_URL'])


def digest(value, kind, salt):
    raw = hashlib.pbkdf2_hmac("sha256", (kind + ":" + value).encode(), salt.encode(), 600000)
    return "pbkdf2$" + salt + "$" + raw.hex()


def hash_pw(pw):
    return digest(pw, "password", secrets.token_hex(16))


def hash_pin(pin):
    return digest(pin, "pin", secrets.token_hex(16))


def matches(value, stored, kind):
    if not stored or not value or not stored.isascii():
        return False
    if stored.startswith("pbkdf2$"):
        candidate = digest(value, kind, stored.split("$")[1])
    else:
        prefix = "pin:" if kind == "pin" else ""
        candidate = hashlib.sha256((prefix + value).encode()).hexdigest()
    return secrets.compare_digest(candidate, stored)


def ticket_digest(ticket):
    return hashlib.sha256(("ticket:" + ticket).encode()).hexdigest()



def get_employee_by_token(token: str):
    if not token:
        return None

    conn = get_conn(); cur = conn.cursor()
    cur.execute(f"SELECT id, full_name, login, role, avatar_url, email, phone FROM {SCHEMA}.employees WHERE auth_token=%s AND token_expires_at>NOW() AND is_active=true AND pin_pending=false", (token,))
    row = cur.fetchone(); cur.close(); conn.close()
    emp = {'id': row[0], 'full_name': row[1], 'login': row[2], 'role': row[3],
           'avatar_url': row[4], 'email': row[5], 'phone': row[6]} if row else None

    return emp


def handler(event: dict, context) -> dict:
    """Авторизация сотрудников: вход, профиль, управление сотрудниками (только owner/admin)"""

    if event.get('httpMethod') == 'OPTIONS':
        return {'statusCode': 200, 'headers': {**HEADERS,
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, X-Employee-Token'}, 'body': ''}

    method = event.get('httpMethod', 'GET')
    params = event.get('queryStringParameters') or {}
    raw_body = event.get('body') or '{}'
    body = json.loads(raw_body) if isinstance(raw_body, str) else (raw_body or {})
    headers_in = {k.lower(): v for k, v in (event.get('headers') or {}).items()}
    emp_token = headers_in.get('x-employee-token', '').strip()

    # GET /profile
    if method == 'GET' and params.get('action') != 'list':
        if not emp_token:
            return _err(401, 'Требуется токен')
        emp = get_employee_by_token(emp_token)
        if not emp:
            return _err(401, 'Токен недействителен')
        return _ok(emp)

    # GET /list — список сотрудников (только owner/admin) с поиском и фильтром
    if method == 'GET' and params.get('action') == 'list':
        emp = get_employee_by_token(emp_token)
        if not emp or emp['role'] not in ('owner', 'admin'):
            return _err(403, 'Нет доступа')
        q = (params.get('q') or '').strip()
        status_f = (params.get('status') or '').strip()  # active | inactive | ''
        role_f = (params.get('role') or '').strip()
        conditions = []
        values: list = []
        if q:
            conditions.append("(full_name ILIKE %s OR login ILIKE %s OR COALESCE(email,'') ILIKE %s OR COALESCE(phone,'') ILIKE %s OR COALESCE(position,'') ILIKE %s)")
            like = f"%{q}%"
            values.extend([like, like, like, like, like])
        if status_f == 'active':
            conditions.append("is_active = true")
        elif status_f == 'inactive':
            conditions.append("is_active = false")
        if role_f in ('owner', 'admin', 'staff', 'master'):
            conditions.append("role = %s"); values.append(role_f)
        where = (" WHERE " + " AND ".join(conditions)) if conditions else ""
        conn = get_conn(); cur = conn.cursor()
        cur.execute(
            f"SELECT id, full_name, login, role, is_active, created_at, position, email, phone, note "
            f"FROM {SCHEMA}.employees{where} ORDER BY is_active DESC, id",
            values,
        )
        rows = cur.fetchall(); cur.close(); conn.close()
        employees = [{
            'id': r[0], 'full_name': r[1], 'login': r[2], 'role': r[3],
            'is_active': r[4], 'created_at': r[5].isoformat() if r[5] else None,
            'position': r[6], 'email': r[7], 'phone': r[8], 'note': r[9],
        } for r in rows]
        return _ok({'employees': employees, 'total': len(employees)})

    # GET /clients — список клиентов программы скидок (owner/admin)
    if method == 'GET' and params.get('action') == 'clients':
        emp = get_employee_by_token(emp_token)
        if not emp or emp['role'] not in ('owner', 'admin'):
            return _err(403, 'Нет доступа')
        conn = get_conn(); cur = conn.cursor()
        cur.execute(f"""SELECT id, full_name, phone, email, discount_pct, loyalty_points, registered_at
                        FROM {SCHEMA}.clients ORDER BY registered_at DESC""")
        rows = cur.fetchall(); cur.close(); conn.close()
        clients = [{'id': r[0], 'full_name': r[1], 'phone': r[2], 'email': r[3],
                    'discount_pct': r[4], 'loyalty_points': r[5],
                    'registered_at': r[6].isoformat() if r[6] else None} for r in rows]
        return _ok({'clients': clients, 'total': len(clients)})

    # POST /reset-password — сброс пароля через ADMIN_TOKEN (системный секрет)
    if method == 'POST' and body.get('action') == 'reset_password':
        admin_secret = os.environ.get('ADMIN_TOKEN', '')
        provided = body.get('admin_token', '').strip()
        if not provided or provided != admin_secret:
            return _err(403, 'Нет доступа')
        login_val = body.get('login', '').strip()
        new_pw = body.get('password', '').strip()
        if not login_val or not new_pw:
            return _err(400, 'Логин и пароль обязательны')
        conn = get_conn(); cur = conn.cursor()
        cur.execute(f"UPDATE {SCHEMA}.employees SET password_hash=%s, auth_token=NULL, token_expires_at=NULL WHERE login=%s RETURNING id",
                    (hash_pw(new_pw), login_val))
        updated = cur.fetchone()
        conn.commit(); cur.close(); conn.close()
        if not updated:
            return _err(404, 'Сотрудник не найден')
        return _ok({'ok': True})

    # POST /login — шаг 1: проверка логина+пароля, выдаём pin_ticket
    if method == 'POST' and body.get('action') == 'login':
        login_val = body.get('login', '').strip()
        password = body.get('password', '').strip()
        if not login_val or not password:
            return _err(400, 'Логин и пароль обязательны')
        conn = get_conn(); cur = conn.cursor()

        cur.execute(f"SELECT id, full_name, role, password_hash, pin_hash, pin_locked_until FROM {SCHEMA}.employees WHERE login=%s AND is_active=true FOR UPDATE", (login_val,))
        row = cur.fetchone()
        if not row:
            cur.close(); conn.close(); return _err(401, 'Неверный логин или пароль')
        emp_id, full_name, role, stored_hash, pin_hash, pin_locked_until = row
        if not matches(password, stored_hash, "password"):
            cur.close(); conn.close(); return _err(401, 'Неверный логин или пароль')
        if not stored_hash.startswith("pbkdf2$"):
            cur.execute(f"UPDATE {SCHEMA}.employees SET password_hash=%s WHERE id=%s",
                        (hash_pw(password), emp_id))

        # Блокировка PIN ещё активна?
        if pin_locked_until and pin_locked_until > datetime.now(pin_locked_until.tzinfo):
            cur.close(); conn.close()
            return _err(423, 'PIN временно заблокирован из-за ошибок. Попробуйте позже.')

        # Выдаём короткоживущий pin_ticket (5 минут) для шага 2
        ticket = secrets.token_hex(24)
        ticket_exp = datetime.now(timezone.utc) + timedelta(minutes=5)
        cur.execute(
            f"UPDATE {SCHEMA}.employees SET auth_token=%s, token_expires_at=%s, pin_pending=true WHERE id=%s",
            (ticket_digest(ticket), ticket_exp, emp_id),
        )
        conn.commit(); cur.close(); conn.close()
        # Если PIN не задан — сотруднику предложим создать его (владельцу — обязан быть 231189)
        return _ok({
            'stage': 'pin',
            'pin_ticket': ticket,
            'pin_set': bool(pin_hash),
            'role': role,
            'full_name': full_name,
        })

    # POST /verify_pin — шаг 2: проверка/создание PIN, выдаём финальный токен
    if method == 'POST' and body.get('action') == 'verify_pin':
        ticket = (body.get('pin_ticket') or '').strip()
        pin = (body.get('pin') or '').strip()
        if not ticket or not pin:
            return _err(400, 'PIN обязателен')
        if not pin.isdigit() or not (4 <= len(pin) <= 8):
            return _err(400, 'PIN должен быть 4–8 цифр')

        conn = get_conn(); cur = conn.cursor()
        cur.execute(
            f"SELECT id, full_name, role, pin_hash, pin_failed_count, pin_locked_until "
            f"FROM {SCHEMA}.employees "
            f"WHERE auth_token=%s AND token_expires_at>NOW() AND pin_pending=true AND is_active=true FOR UPDATE",
            (ticket_digest(ticket),),
        )
        row = cur.fetchone()
        if not row:
            cur.close(); conn.close(); return _err(401, 'Сессия входа истекла, войдите заново')
        emp_id, full_name, role, pin_hash, pin_failed, pin_locked = row

        if pin_locked and pin_locked > datetime.now(pin_locked.tzinfo):
            cur.close(); conn.close()
            return _err(423, 'PIN временно заблокирован, попробуйте позже')


        # Создание PIN при первом входе
        if not pin_hash:

            cur.execute(
                f"UPDATE {SCHEMA}.employees SET pin_hash=%s, pin_failed_count=0, pin_locked_until=NULL WHERE id=%s",
                (hash_pin(pin), emp_id),
            )
        else:
            if not matches(pin, pin_hash, "pin"):
                failed = (pin_failed or 0) + 1
                locked_val = None
                if failed >= 5:
                    locked_val = datetime.now(timezone.utc) + timedelta(minutes=15)
                if locked_val is not None:
                    cur.execute(
                        f"UPDATE {SCHEMA}.employees SET pin_failed_count=%s, pin_locked_until=%s WHERE id=%s",
                        (failed, locked_val, emp_id),
                    )
                else:
                    cur.execute(
                        f"UPDATE {SCHEMA}.employees SET pin_failed_count=%s WHERE id=%s",
                        (failed, emp_id),
                    )
                conn.commit(); cur.close(); conn.close()
                return _err(401, 'Неверный PIN')
            if not pin_hash.startswith("pbkdf2$"):
                cur.execute(f"UPDATE {SCHEMA}.employees SET pin_hash=%s WHERE id=%s", (hash_pin(pin), emp_id))

        # Успех — выдаём финальный токен на 30 дней
        token = secrets.token_hex(32)
        expires = datetime.now(timezone.utc) + timedelta(days=30)
        cur.execute(
            f"UPDATE {SCHEMA}.employees "
            f"SET auth_token=%s, token_expires_at=%s, pin_pending=false, pin_failed_count=0, pin_locked_until=NULL "
            f"WHERE id=%s",
            (token, expires, emp_id),
        )
        # Логируем сессию
        ip = (event.get('requestContext') or {}).get('identity', {}).get('sourceIp') or ''
        ua = headers_in.get('user-agent', '')[:300]
        cur.execute(
            f"INSERT INTO {SCHEMA}.employee_sessions (employee_id, ip_address, user_agent) VALUES (%s,%s,%s)",
            (emp_id, ip or None, ua or None),
        )
        conn.commit(); cur.close(); conn.close()
        return _ok({
            'token': token,
            'full_name': full_name,
            'role': role,
            'first_pin': not bool(pin_hash),
        })

    # POST /me_update — сотрудник правит СВОЙ профиль (любой авторизованный)
    if method == 'POST' and body.get('action') == 'me_update':
        emp = get_employee_by_token(emp_token)
        if not emp:
            return _err(401, 'Требуется авторизация')
        fields, values = [], []
        if 'full_name' in body and (body.get('full_name') or '').strip():
            fields.append("full_name=%s"); values.append(body['full_name'].strip())
        if 'login' in body and (body.get('login') or '').strip():
            new_login = body['login'].strip()
            conn0 = get_conn(); cur0 = conn0.cursor()
            cur0.execute(f"SELECT id FROM {SCHEMA}.employees WHERE login=%s AND id<>%s", (new_login, emp['id']))
            if cur0.fetchone():
                cur0.close(); conn0.close()
                return _err(409, 'Такой логин уже занят')
            cur0.close(); conn0.close()
            fields.append("login=%s"); values.append(new_login)
        if 'email' in body:
            fields.append("email=%s"); values.append((body.get('email') or '').strip() or None)
        if 'phone' in body:
            fields.append("phone=%s"); values.append((body.get('phone') or '').strip() or None)
        if 'avatar_url' in body:
            fields.append("avatar_url=%s"); values.append((body.get('avatar_url') or '').strip() or None)
        if 'position' in body:
            fields.append("position=%s"); values.append((body.get('position') or '').strip() or None)
        # Смена пароля (требует текущий)
        if body.get('new_password'):
            cur_pw = (body.get('current_password') or '').strip()
            if not cur_pw:
                return _err(400, 'Текущий пароль обязателен')
            conn0 = get_conn(); cur0 = conn0.cursor()
            cur0.execute(f"SELECT password_hash FROM {SCHEMA}.employees WHERE id=%s", (emp['id'],))
            row = cur0.fetchone(); cur0.close(); conn0.close()
            if not row or row[0] != hash_pw(cur_pw):
                return _err(401, 'Текущий пароль неверен')
            new_pw = body['new_password'].strip()
            if len(new_pw) < 4:
                return _err(400, 'Пароль слишком короткий (минимум 4 символа)')
            fields.append("password_hash=%s"); values.append(hash_pw(new_pw))
        if not fields:
            return _err(400, 'Нечего обновлять')
        conn = get_conn(); cur = conn.cursor()
        values.append(emp['id'])
        cur.execute(f"UPDATE {SCHEMA}.employees SET {', '.join(fields)} WHERE id=%s", values)
        conn.commit(); cur.close(); conn.close()
        return _ok({'ok': True})

    # POST /me_change_pin — смена своего PIN-кода (требует текущий)
    if method == 'POST' and body.get('action') == 'me_change_pin':
        emp = get_employee_by_token(emp_token)
        if not emp:
            return _err(401, 'Требуется авторизация')
        cur_pin = (body.get('current_pin') or '').strip()
        new_pin = (body.get('new_pin') or '').strip()
        if not new_pin.isdigit() or not (4 <= len(new_pin) <= 8):
            return _err(400, 'Новый PIN должен быть 4–8 цифр')

        conn = get_conn(); cur = conn.cursor()
        cur.execute(f"SELECT pin_hash FROM {SCHEMA}.employees WHERE id=%s", (emp['id'],))
        row = cur.fetchone()
        if not row:
            cur.close(); conn.close(); return _err(404, 'Сотрудник не найден')
        existing = row[0]
        # Если PIN уже задан — требуем текущий
        if existing:
            if not cur_pin or not matches(cur_pin, existing, "pin"):
                cur.close(); conn.close(); return _err(401, 'Текущий PIN неверен')
        cur.execute(
            f"UPDATE {SCHEMA}.employees SET pin_hash=%s, pin_failed_count=0, pin_locked_until=NULL WHERE id=%s",
            (hash_pin(new_pin), emp['id']),
        )
        conn.commit(); cur.close(); conn.close()
        return _ok({'ok': True})

    # POST /me_upload_avatar — загрузка фото профиля в S3 (любой сотрудник)
    if method == 'POST' and body.get('action') == 'me_upload_avatar':
        emp = get_employee_by_token(emp_token)
        if not emp:
            return _err(401, 'Требуется авторизация')
        image_b64 = body.get('image_base64') or ''
        if not image_b64:
            return _err(400, 'image_base64 обязателен')
        try:
            import base64 as _b64
            import boto3 as _boto3
            import uuid as _uuid
            if ',' in image_b64:
                image_b64 = image_b64.split(',', 1)[1]
            raw = _b64.b64decode(image_b64)
            if len(raw) > 5 * 1024 * 1024:
                return _err(400, 'Файл больше 5 МБ')
            s3 = _boto3.client(
                's3', endpoint_url='https://bucket.poehali.dev',
                aws_access_key_id=os.environ['AWS_ACCESS_KEY_ID'],
                aws_secret_access_key=os.environ['AWS_SECRET_ACCESS_KEY'],
            )
            fname = f"avatars/{emp['id']}_{_uuid.uuid4().hex}.jpg"
            s3.put_object(Bucket='files', Key=fname, Body=raw, ContentType='image/jpeg')
            cdn = f"https://cdn.poehali.dev/projects/{os.environ['AWS_ACCESS_KEY_ID']}/bucket/{fname}"
        except Exception as e:
            return _err(500, f'Ошибка загрузки: {e}')
        conn = get_conn(); cur = conn.cursor()
        cur.execute(f"UPDATE {SCHEMA}.employees SET avatar_url=%s WHERE id=%s", (cdn, emp['id']))
        conn.commit(); cur.close(); conn.close()
        return _ok({'avatar_url': cdn})

    # POST /create — создать сотрудника (owner/admin)
    if method == 'POST' and body.get('action') == 'create':
        emp = get_employee_by_token(emp_token)
        if not emp or emp['role'] not in ('owner', 'admin'):
            return _err(403, 'Нет доступа')
        login_val = body.get('login', '').strip()
        full_name = body.get('full_name', '').strip()
        password = body.get('password', '').strip()
        role = body.get('role', 'staff')
        position = (body.get('position') or '').strip() or None
        email = (body.get('email') or '').strip() or None
        phone = (body.get('phone') or '').strip() or None
        note = (body.get('note') or '').strip() or None
        if emp['role'] == 'admin' and role == 'owner':
            return _err(403, 'Нельзя назначить роль владельца')
        if role not in ('staff', 'admin', 'master'):
            role = 'staff'
        if not login_val or not full_name or not password:
            return _err(400, 'Логин, ФИО и пароль обязательны')
        conn = get_conn(); cur = conn.cursor()
        cur.execute(f"SELECT id FROM {SCHEMA}.employees WHERE login=%s", (login_val,))
        if cur.fetchone():
            cur.close(); conn.close(); return _err(409, 'Логин уже занят')
        pw_hash = hash_pw(password)
        cur.execute(
            f"INSERT INTO {SCHEMA}.employees (full_name, login, password_hash, role, position, email, phone, note) "
            f"VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id",
            (full_name, login_val, pw_hash, role, position, email, phone, note),
        )
        new_id = cur.fetchone()[0]
        conn.commit(); cur.close(); conn.close()
        return _ok({'id': new_id, 'ok': True})

    # PUT /update — изменить пароль или деактивировать (owner/admin)
    if method == 'PUT':
        emp = get_employee_by_token(emp_token)
        if not emp or emp['role'] not in ('owner', 'admin'):
            return _err(403, 'Нет доступа')
        target_id = body.get('id')
        if not target_id:
            return _err(400, 'id обязателен')
        conn = get_conn(); cur = conn.cursor()
        # Нельзя менять owner другому
        cur.execute(f"SELECT role FROM {SCHEMA}.employees WHERE id=%s", (int(target_id),))
        tr = cur.fetchone()
        if not tr:
            cur.close(); conn.close(); return _err(404, 'Сотрудник не найден')
        if tr[0] == 'owner' and emp['role'] != 'owner':
            cur.close(); conn.close(); return _err(403, 'Нельзя изменить владельца')

        fields, values = [], []
        if 'password' in body and body['password']:
            fields.append("password_hash=%s"); values.append(hash_pw(body['password']))
        # Сброс PIN владельцем/админом: очищаем хэш и просим задать заново при входе
        if body.get('reset_pin'):
            fields.append("pin_hash=%s"); values.append(None)
            fields.append("pin_pending=%s"); values.append(True)
            fields.append("pin_failed_count=%s"); values.append(0)
            fields.append("pin_locked_until=%s"); values.append(None)
        if 'is_active' in body:
            fields.append("is_active=%s"); values.append(bool(body['is_active']))
        if 'full_name' in body and body['full_name']:
            fields.append("full_name=%s"); values.append(body['full_name'])
        if 'role' in body and body['role'] in ('staff', 'admin', 'master'):
            if emp['role'] == 'owner':
                fields.append("role=%s"); values.append(body['role'])
        if 'position' in body:
            fields.append("position=%s"); values.append((body.get('position') or '').strip() or None)
        if 'email' in body:
            fields.append("email=%s"); values.append((body.get('email') or '').strip() or None)
        if 'phone' in body:
            fields.append("phone=%s"); values.append((body.get('phone') or '').strip() or None)
        if 'note' in body:
            fields.append("note=%s"); values.append((body.get('note') or '').strip() or None)
        if body.get('password') or body.get('reset_pin') or 'is_active' in body or 'role' in body:
            fields.extend(["auth_token=NULL", "token_expires_at=NULL"])
        if fields:
            values.append(int(target_id))
            cur.execute(f"UPDATE {SCHEMA}.employees SET {', '.join(fields)} WHERE id=%s", values)
            conn.commit()
        cur.close(); conn.close()
        return _ok({'ok': True})

    # POST /ping — обновить last_seen_at (или создать сессию если нет)
    if method == 'POST' and body.get('action') == 'ping':
        emp = get_employee_by_token(emp_token)
        if not emp:
            return _err(401, 'Требуется авторизация')
        ip = (event.get('requestContext') or {}).get('identity', {}).get('sourceIp') or ''
        ua = headers_in.get('user-agent', '')[:300]
        conn = get_conn(); cur = conn.cursor()
        # Проверяем есть ли сессия за последние 8 часов
        cur.execute(
            f"SELECT id FROM {SCHEMA}.employee_sessions WHERE employee_id=%s AND last_seen_at > NOW() - INTERVAL '8 hours' ORDER BY last_seen_at DESC LIMIT 1",
            (emp['id'],),
        )
        row = cur.fetchone()
        if row:
            cur.execute(
                f"UPDATE {SCHEMA}.employee_sessions SET last_seen_at=NOW() WHERE id=%s",
                (row[0],),
            )
        else:
            cur.execute(
                f"INSERT INTO {SCHEMA}.employee_sessions (employee_id, ip_address, user_agent) VALUES (%s,%s,%s)",
                (emp['id'], ip or None, ua or None),
            )
        conn.commit(); cur.close(); conn.close()
        return _ok({'ok': True})

    # GET ?action=sessions — список сессий сотрудников (только owner)
    if method == 'GET' and params.get('action') == 'sessions':
        emp = get_employee_by_token(emp_token)
        if not emp or emp['role'] != 'owner':
            return _err(403, 'Нет доступа')
        conn = get_conn(); cur = conn.cursor()
        # Последние 50 сессий по всем сотрудникам
        cur.execute(
            f"""SELECT s.id, s.employee_id, e.full_name, e.role, s.login_at, s.last_seen_at, s.ip_address, s.user_agent
                FROM {SCHEMA}.employee_sessions s
                JOIN {SCHEMA}.employees e ON e.id = s.employee_id
                ORDER BY s.last_seen_at DESC
                LIMIT 50"""
        )
        rows = cur.fetchall(); cur.close(); conn.close()
        sessions = [{
            'id': r[0], 'employee_id': r[1], 'full_name': r[2], 'role': r[3],
            'login_at': r[4].isoformat() if r[4] else None,
            'last_seen_at': r[5].isoformat() if r[5] else None,
            'ip_address': r[6], 'user_agent': r[7],
        } for r in rows]
        return _ok({'sessions': sessions})

    # POST /check_pin — проверка PIN по текущему токену (для закрытых разделов, напр. зарплата)
    if method == 'POST' and body.get('action') in ('check_pin', 'pin_status'):
        if not emp_token:
            return _err(401, 'Требуется токен')
        with closing(get_conn()) as conn, conn, conn.cursor() as cur:
            cur.execute(
                f"SELECT id, pin_hash, pin_locked_until>NOW() FROM {SCHEMA}.employees "
                "WHERE auth_token=%s AND token_expires_at>NOW() AND is_active=true AND pin_pending=false FOR UPDATE",
                (emp_token,)
            )
            row = cur.fetchone()
            if not row:
                return _err(401, 'Токен недействителен')
            emp_id, stored, locked = row
            if body['action'] == 'pin_status':
                return _ok({'pin_set': bool(stored)})
            if locked:
                return _err(423, 'PIN временно заблокирован')
            if not stored:
                return _err(400, 'PIN не установлен')
            pin = body.get('pin')
            if not isinstance(pin, str) or not pin.isdigit() or not 4 <= len(pin) <= 8:
                return _err(400, 'PIN должен быть 4–8 цифр')
            if not matches(pin, stored, 'pin'):
                cur.execute(f"""UPDATE {SCHEMA}.employees SET pin_failed_count=pin_failed_count+1,
                    pin_locked_until=CASE WHEN pin_failed_count>=4 THEN NOW()+INTERVAL '15 minutes' END
                    WHERE id=%s""", (emp_id,))
                return _err(401, 'Неверный PIN')
            cur.execute(f"UPDATE {SCHEMA}.employees SET pin_failed_count=0, pin_locked_until=NULL WHERE id=%s", (emp_id,))
        return _ok({'ok': True})

    return _err(404, 'Не найдено')


def _ok(data):
    return {'statusCode': 200, 'headers': HEADERS, 'body': json.dumps(data, ensure_ascii=False)}

def _err(code, msg):
    return {'statusCode': code, 'headers': HEADERS, 'body': json.dumps({'error': msg}, ensure_ascii=False)}