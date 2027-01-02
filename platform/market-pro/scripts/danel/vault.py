"""Windows per-user settings. No Telegram Desktop files, browser storage or plaintext sessions."""
import ctypes as c
from ctypes import wintypes as w
import json
import os
from pathlib import Path
import subprocess
import sys


class Blob(c.Structure):
    _fields_=[("size",w.DWORD),("data",c.c_void_p)]


def dpapi(data,protect):
    src=c.create_string_buffer(data)
    plain=Blob(len(data),c.cast(src,c.c_void_p))
    out=Blob()
    crypt=c.WinDLL("crypt32",use_last_error=True)
    free=c.WinDLL("kernel32",use_last_error=True).LocalFree
    free.argtypes=[c.c_void_p]
    free.restype=c.c_void_p
    fn=crypt.CryptProtectData if protect else crypt.CryptUnprotectData
    fn.argtypes=[c.POINTER(Blob),c.c_void_p,c.c_void_p,c.c_void_p,c.c_void_p,w.DWORD,c.POINTER(Blob)]
    fn.restype=w.BOOL
    if not fn(c.byref(plain),None,None,None,None,1,c.byref(out)):
        raise c.WinError(c.get_last_error())
    try:
        return c.string_at(out.data,out.size)
    finally:
        free(out.data)


def target():
    return Path(os.environ["LOCALAPPDATA"])/"MarketProDanEL"/"profile.bin"


def read_config():
    file=target()
    return json.loads(dpapi(file.read_bytes(),False)) if file.exists() else {}


def save_config(config):
    file=target()
    file.parent.mkdir(parents=True,exist_ok=True)
    tmp=file.with_suffix(".tmp")
    tmp.write_bytes(dpapi(json.dumps(config).encode("utf-8"),True))
    os.replace(tmp,file)


def startup(enabled=None):
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER,r"Software\Microsoft\Windows\CurrentVersion\Run",0,
                        winreg.KEY_QUERY_VALUE | (winreg.KEY_SET_VALUE if enabled is not None else 0)) as reg:
        name="MarketProDanEL"
        if enabled is True:
            command=subprocess.list2cmdline([sys.executable,"-I","-B",str(Path(__file__).with_name("bridge.py").resolve()),"--auto"])
            if len(command)>255:
                raise ValueError("path too long")
            winreg.SetValueEx(reg,name,0,winreg.REG_SZ,command)
        elif enabled is False:
            try:
                winreg.DeleteValue(reg,name)
            except FileNotFoundError:
                pass
        try:
            return bool(winreg.QueryValueEx(reg,name)[0])
        except FileNotFoundError:
            return False
