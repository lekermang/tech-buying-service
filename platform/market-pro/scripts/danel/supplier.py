"""Data boundary between a private Telegram peer and the MARKET PRO write-only endpoint."""
import datetime as dt
import json
import re
import urllib.error
import urllib.request

MARKET = "https://bbaomnnlo8crq314q0v6.containers.yandexcloud.net"
GROUP_NAME = "DanEL bot"
TITLE = re.compile(r"(?im)^[ \t]*Категория\s*:\s*([^\n\r]{1,86})[ \t]*$")
PHOTO = re.compile(r"https://t\.me/appledysonphoto/(\d{1,9})(?:\?.*)?$", re.I)
BAD = re.compile(r"[<>@|]|https?:|www\.|(?:t\.me|vk\.ru)/|(?:\+?7|8)[\s().-]*(?:\d[\s().-]*){10}",re.I)
ROW = re.compile(r"(?:\s+[-–—]\s*|[-–—]\s+)(?:цен[уы]\s+уточняйте|нет в наличии|нет|распродано|\d{1,3}(?: \d{3})+|\d{2,8})\s*(?:₽|руб\.?)?\s*(?:✅|🚗|❌)?$",re.I)
HEADER = re.compile(r"актуальное\s+наличие\s+и\s+цены",re.I)


def exact_title(text):
    return " ".join((text or "").split()).casefold()==GROUP_NAME.casefold()


def clean(text):
    return " ".join(text.replace("\ufe0f","").replace("\u200b","").split())


def price_message(msg):
    raw=msg.raw_text or ""
    if not HEADER.search(raw[:400]) or getattr(msg,"fwd_from",None):
        return None
    headers=list(TITLE.finditer(raw))
    if len(headers)!=1 or not msg.sender_id:
        return None
    h=headers[0]
    category=clean(h[1])
    if not category or BAD.search(category):
        return None
    # A Telegram text-link is indexed in UTF-16 code units, even with flag emoji.
    links={}
    for entity in getattr(msg,"entities",None) or []:
        match=PHOTO.fullmatch(getattr(entity,"url","") or "")
        if match:
            start=raw.encode("utf-16-le")[:entity.offset*2].decode("utf-16-le","ignore")
            links[start.count("\n")]=int(match[1])
    lines=raw[h.end():].split("\n")
    first=raw[:h.end()].count("\n")
    rows=[]
    section=""
    valid=True
    for idx,part in enumerate(lines):
        line=clean(part)
        if not line:
            continue
        direct=re.search(r"https://t\.me/appledysonphoto/(\d{1,9})\s*$",line)
        photo=int(direct[1]) if direct else links.get(first+idx)
        if direct:
            line=line[:direct.start()].strip()
        line=clean(line.replace("📸","").replace("📷",""))
        if not line and photo:
            if rows:
                rows[-1]["photo"]=photo
            continue
        if not line:
            continue
        if BAD.search(line) or len(line)>230:
            valid=False
            continue
        if not ROW.search(line):
            # A section heading can add SIM information but cannot set a price.
            if len(line)<=80 and not re.search(r"\d{4,}|[✅🚗❌₽]|\s[-–—]\s|уточн",line,re.I):
                section=line if re.search(r"sim|wi-?fi|lte|cellular",line,re.I) else ""
            else:
                valid=False
            continue
        data={"line":line}
        if section:
            data["section"]=section
        if photo:
            data["photo"]=photo
        rows.append(data)
    if not rows:
        return None
    return {"category":category,"rows":rows,"complete":valid,
            "sent":int(msg.date.timestamp()),"at":int((msg.edit_date or msg.date).timestamp())}


def collect(messages, sender=None):
    """Newest post wins per supplier category. Only accept the confirmed publisher."""
    latest={}
    for msg in sorted(messages,key=lambda m:m.id,reverse=True):
        if sender and msg.sender_id!=sender:
            continue
        group=price_message(msg)
        if not group:
            continue
        if not sender:
            sender=msg.sender_id
        key=group["category"].casefold()
        if key in latest:
            if group["sent"]==latest[key]["sent"]:
                latest[key]["complete"]=False
            continue
        latest[key]=group
    return sender,list(latest.values())


def present(groups):
    day=max((g["at"] for g in groups),default=0)
    date=dt.datetime.fromtimestamp(day,dt.timezone(dt.timedelta(hours=3))) if day else None
    return {"categories":len(groups),"rows":sum(len(g["rows"]) for g in groups),
            "date":date.strftime("%d.%m.%Y %H:%M мск") if date else "—"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None


def post(operation,key,groups=None):
    assert operation in ("pair","sync")
    payload=json.dumps({"groups":groups} if operation=="sync" else {},ensure_ascii=False).encode("utf-8")
    if len(payload)>2_000_000:
        raise ValueError("limit")
    req=urllib.request.Request(MARKET+"/api/danel/"+operation,method="POST",data=payload,headers={
        "x-market-token":key,"Content-Type":"application/json","User-Agent":"MarketPro-DanEL/0.9.37"})
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=25) as response:
        result=json.loads(response.read(16384))
        if not result.get("ok"):
            raise ValueError("response")
        return result
