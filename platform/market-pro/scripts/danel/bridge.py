"""Windows bridge for one DanEL group. The browser only connects to loopback."""
import asyncio
import base64
import datetime as dt
import getpass
import hmac
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
import logging
from pathlib import Path
import re
import secrets
import sys
import threading
import time
import urllib.error
import webbrowser

from telethon import TelegramClient,errors,types
from telethon.sessions import StringSession
from qrcode.image.svg import SvgPathImage
import qrcode
from supplier import exact_title,collect,present,post
import vault

logging.disable(logging.CRITICAL)
LOCAL=secrets.token_urlsafe(32)
INTERVAL=900
PAGE=Path(__file__).with_name("panel.html").read_bytes()


class Bridge:
    def __init__(self,config,auto=False):
        self.config=config
        self.client=None
        self.ui={"stage":"start","auto":auto}
        self.busy=False
        self.due=0
        self.shutdown=asyncio.Event()
        self.pending=None
        self.wait_until=0

    def show(self,stage,message="",**fields):
        self.ui={"stage":stage,"message":message,"auto":self.ui["auto"],**fields}
        if message:
            print(dt.datetime.now().strftime("%H:%M"),message,flush=True)

    def store(self):
        if self.client and self.client.is_connected():
            self.config["session"]=self.client.session.save()
        vault.save_config(self.config)

    async def open(self):
        conf=self.config
        if self.client and self.client.is_connected():
            return
        self.client=TelegramClient(StringSession(conf.get("session")),int(conf["app"]),conf["hash"],
            device_model="MARKET PRO · DanEL (Windows)",app_version="0.9.37",
            connection_retries=2,request_retries=1,flood_sleep_threshold=0,receive_updates=not conf.get("session"))
        await self.client.connect()
        if conf.get("session") and not await self.client.is_user_authorized():
            raise errors.AuthKeyUnregisteredError(request=None)

    async def login(self,data):
        if not re.fullmatch(r"[1-9]\d{2,9}",data.get("app","")) or not re.fullmatch("[a-fA-F0-9]{32}",data.get("hash","")):
            return self.show("start","Проверьте App api_id и App api_hash.")
        if self.client:
            await self.client.disconnect()
        self.config={"app":int(data["app"]),"hash":data["hash"]}
        self.show("wait","Соединяюсь с Telegram…")
        await self.open()
        for attempt in range(5):
            qr=await self.client.qr_login()
            picture=qrcode.make(qr.url,image_factory=SvgPathImage,border=4,box_size=10).to_string()
            self.show("qr",picture=base64.b64encode(picture).decode("ascii"))
            try:
                await qr.wait()
            except asyncio.TimeoutError:
                continue
            except errors.SessionPasswordNeededError:
                self.show("password","Введите пароль двухэтапной защиты Telegram в окне программы на ПК.")
                for _ in range(3):
                    password=await asyncio.to_thread(getpass.getpass,"Пароль двухэтапной защиты Telegram (ввод скрыт) > ")
                    try:
                        await self.client.sign_in(password=password)
                        break
                    except errors.PasswordHashInvalidError:
                        print("Пароль не подошёл.")
                    finally:
                        del password
                else:
                    return self.show("start","Вход не выполнен. Проверьте двухэтапную защиту Telegram.")
            self.store()
            await self.client.disconnect()
            await self.open()
            return await self.discover()
        self.show("start","Срок QR истёк. Запустите вход заново.")

    def peer(self):
        p=self.config["peer"]
        if "channel" in p:
            return types.InputPeerChannel(p["channel"],p["access"])
        return types.InputPeerChat(p["chat"])

    async def discover(self):
        self.show("wait","Ищу группу DanEL bot…")
        await self.open()
        matches=[]
        # Inspect titles locally. Do not retain, print or transmit unrelated chats.
        async for dialog in self.client.iter_dialogs():
            if (dialog.is_group or dialog.is_channel) and exact_title(dialog.name):
                matches.append(dialog)
        if len(matches)!=1:
            return self.show("retry","Нет единственной группы «DanEL bot». Проверьте название и аккаунт Telegram.")
        d=matches[0]
        peer=d.input_entity
        if isinstance(peer,types.InputPeerChannel):
            self.config["peer"]={"channel":peer.channel_id,"access":peer.access_hash}
        elif isinstance(peer,types.InputPeerChat):
            self.config["peer"]={"chat":peer.chat_id}
        else:
            return self.show("retry","Подходит только группа или канал DanEL bot.")
        messages=await self.client.get_messages(peer,limit=150)
        sender,groups=collect(messages)
        if not groups:
            return self.show("retry","В последних 150 сообщениях не видно прайсов DanEL. Проверьте доступ.")
        sample=next(m for m in messages if m.sender_id==sender)
        entity=sample.sender
        name=getattr(entity,"first_name",None) or getattr(entity,"title",None) or str(sender)
        self.pending=(sender,name)
        self.show("pair","Проверьте группу и автора. Цены ещё не отправлены.",name=name,**present(groups))

    async def activate(self,data):
        code=re.sub(r"[\s-]+","",str(data.get("code",""))).upper()
        if not self.pending or not re.fullmatch(r"[0-9A-F]{16}",code):
            self.ui["message"]="Проверьте одноразовый код подключения."
            return
        result=await asyncio.to_thread(post,"pair",code)
        self.config["device"]=result["device"]
        self.config["sender"]=self.pending[0]
        self.pending=None
        self.store()
        await self.sync()

    async def sync(self):
        self.due=0
        self.show("wait","Сверяю каталог и наличие…")
        await self.open()
        peer=self.peer()
        entity=await self.client.get_entity(peer)
        if not exact_title(entity.title):
            return self.show("retry","Название группы изменилось. Повторно проверьте источник.")
        messages=await self.client.get_messages(peer,limit=150)
        _,groups=collect(messages,self.config["sender"])
        result=await asyncio.to_thread(post,"sync",self.config["device"],groups)
        self.store()
        self.due=time.time()+INTERVAL
        note="Прайс обновлён." if result["applied"] else "Свежих изменений нет."
        if not groups or not (result["same"] or result["applied"]):
            note="Нет подходящих свежих прайсов. Старая дата сохранена."
        if result["rejected"] or result["partial"]:
            note+=" Есть неполные или спорные разделы."
        self.show("running",note,due=int(self.due),result=result,**present(groups))

    async def run(self,action,data=None):
        if self.busy:
            return
        self.busy=True
        try:
            if action=="startup":
                self.ui["auto"]=vault.startup(data["enabled"] is True)
            elif action=="stop":
                self.show("stopped","Программа остановлена.")
                self.shutdown.set()
            elif action=="unlink":
                vault.startup(False)
                if self.client and self.client.is_connected():
                    try:
                        await asyncio.wait_for(self.client.log_out(),timeout=12)
                    except Exception:
                        pass
                vault.target().unlink(missing_ok=True)
                self.config={}
                self.pending=None
                self.due=0
                self.ui["auto"]=False
                self.show("start","Локальный профиль удалён. Отзовите доступ в MAX и проверьте сеансы Telegram.")
            elif time.time()<self.wait_until:
                self.ui["message"]="Telegram просит подождать. Повторите позднее."
            elif action=="login" and self.ui["stage"]=="start":
                await self.login(data)
            elif action=="activate" and self.ui["stage"]=="pair":
                await self.activate(data)
            elif action=="discover" and self.config.get("session"):
                await self.discover()
            elif action=="sync" and self.config.get("device"):
                await self.sync()
        except (errors.AuthKeyUnregisteredError,errors.SessionRevokedError,errors.AuthKeyDuplicatedError):
            self.due=0
            self.show("start","Сеанс Telegram прекращён. Войдите заново.")
        except errors.ApiIdInvalidError:
            self.show("start","Telegram отклонил параметры приложения. Проверьте их на my.telegram.org.")
        except Exception as err:
            if isinstance(err,errors.FloodWaitError):
                self.wait_until=time.time()+err.seconds+1
            if action=="startup":
                self.ui["message"]="Windows не разрешила изменить автозапуск. Можно запускать START.cmd вручную."
            elif isinstance(err,urllib.error.HTTPError) and err.code==401:
                self.due=0
                if self.pending:
                    self.ui["message"]="Код неверный или устарел. Получите новый в MAX."
                else:
                    self.show("retry","Компьютер отключён в MAX. Подключите заново.")
            elif self.config.get("device") and not self.pending and action in ("sync","activate"):
                self.due=max(time.time()+INTERVAL,self.wait_until)
                self.show("running","Ошибка связи с Telegram или MARKET PRO. Повторю автоматически.",due=int(self.due))
            elif self.pending and action=="activate":
                self.ui["message"]="Сбой связи. Обновите статус в MAX и запросите новый код."
            else:
                self.show("retry" if self.config.get("session") else "start","Не удалось подключиться. Проверьте доступ к Telegram и повторите позже.")
        finally:
            self.busy=False


def handler(bridge,loop):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):
            pass

        def setup(self):
            super().setup()
            self.connection.settimeout(4)

        def reply(self,status,data=b"",mime="application/json"):
            self.send_response(status)
            self.send_header("Content-Type",mime+"; charset=utf-8")
            self.send_header("Content-Length",str(len(data)))
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Cache-Control","no-store")
            self.send_header("Referrer-Policy","no-referrer")
            self.send_header("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
            self.end_headers()
            self.wfile.write(data)

        def same_host(self):
            return self.headers.get("Host")==f"127.0.0.1:{self.server.server_port}"

        def do_GET(self):
            return self.reply(200,PAGE,"text/html") if self.same_host() and self.path=="/" else self.reply(404)

        def do_POST(self):
            if (not self.same_host() or self.headers.get("Origin")!="http://"+self.headers["Host"]
                    or not hmac.compare_digest(self.headers.get("X-Local",""),LOCAL)):
                return self.reply(403)
            try:
                size=int(self.headers.get("Content-Length",0))
                if size<0 or size>2048:
                    return self.reply(413)
                fields=json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(fields,dict):
                    raise ValueError()
            except ValueError:
                return self.reply(400)
            if self.path=="/status":
                return self.reply(200,json.dumps(dict(bridge.ui,busy=bridge.busy)).encode())
            if self.path not in ("/login","/activate","/sync","/discover","/startup","/stop","/unlink"):
                return self.reply(404)
            asyncio.run_coroutine_threadsafe(bridge.run(self.path[1:],fields),loop)
            self.reply(200,b"{}")
    return Handler


async def serve():
    import ctypes
    kernel=ctypes.WinDLL("kernel32",use_last_error=True)
    kernel.CreateMutexW.argtypes=[ctypes.c_void_p,ctypes.c_int,ctypes.c_wchar_p]
    kernel.CreateMutexW.restype=ctypes.c_void_p
    mutex=kernel.CreateMutexW(None,False,"Local\\MarketProDanEL0937")
    if not mutex or ctypes.get_last_error()==183:
        print("Программа уже запущена. Откройте её окно на панели задач.")
        return
    try:
        bridge=Bridge(vault.read_config(),vault.startup())
    except Exception:
        print("Не удалось открыть защищённый профиль Windows. Проверьте права на папку MarketProDanEL.")
        return
    server=ThreadingHTTPServer(("127.0.0.1",0),handler(bridge,asyncio.get_running_loop()))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/#{LOCAL}"
    print("MARKET PRO  /  DanEL    •    Окно можно свернуть. Закрытие остановит проверку.")
    print("Для повторного открытия панели нажмите Enter в этом окне.")
    import msvcrt
    if "--auto" not in sys.argv or not bridge.config.get("device"):
        webbrowser.open(url)
    try:
        if bridge.config.get("session"):
            await bridge.run("sync" if bridge.config.get("device") else "discover")
        while not bridge.shutdown.is_set():
            if not bridge.busy and msvcrt.kbhit() and msvcrt.getwch()=="\r":
                webbrowser.open(url)
            if bridge.due and time.time()>=bridge.due:
                await bridge.run("sync")
            await asyncio.sleep(1)
    finally:
        server.shutdown()
        server.server_close()
        if bridge.client:
            await bridge.client.disconnect()


if __name__=="__main__":
    try:
        asyncio.run(serve())
    except KeyboardInterrupt:
        pass
    except Exception:
        print("Программа остановлена. Проверьте, что архив распакован полностью и есть доступ к сети.")
