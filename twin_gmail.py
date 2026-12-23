"""Local Google OAuth and Gmail API boundary. Credentials live only in memory."""
import base64
import hashlib
import json
import os
import re
import secrets
import threading
import time
from http.cookies import SimpleCookie
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
API = "https://gmail.googleapis.com/gmail/v1/users/me/"
SCOPES = ("https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly")
CALLBACK = "/lab/outreach/oauth/callback"
PENDING = {}
LOCK = threading.Lock()


class MailError(Exception):
    def __init__(self, message, status=400, *, uncertain=False, needs_client=False):
        super().__init__(message)
        self.status = status
        self.uncertain = uncertain
        self.needs_client = needs_client


def b64(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def token_cookie(headers):
    cookies = SimpleCookie()
    cookies.load(headers.get("Cookie", ""))
    item = cookies.get("loka_demo")
    return item.value if item else ""


def grant_key(owner, session):
    return owner, hashlib.sha256(session.encode()).hexdigest()


def local_origin(host):
    if not re.fullmatch(r"(?:127\.0\.0\.1|localhost|\[::1\]):[1-9][0-9]{0,4}", host):
        raise MailError("请在本机 localhost 或 127.0.0.1 地址连接 Gmail。")
    return "http://" + host


def local_config():
    filename = os.environ.get("LOKA_GMAIL_OAUTH_CLIENT_FILE")
    if not filename:
        return None
    try:
        return json.loads(Path(filename).read_text())
    except (OSError, ValueError):
        return None


def client_config(value):
    if not isinstance(value,dict):
        raise MailError("请选择 Loka 的 Google OAuth 客户端 JSON。",409,needs_client=True)
    kind = "installed" if isinstance(value.get("installed"),dict) else "web"
    data = value.get(kind) or {}
    if not isinstance(data,dict) or not re.fullmatch(r"[A-Za-z0-9_-]{1,200}\.apps\.googleusercontent\.com",str(data.get("client_id",""))):
        raise MailError("请选择 Google Cloud 下载的 Desktop 或 Web application OAuth 客户端 JSON。")
    secret = data.get("client_secret")
    if not isinstance(secret,str) or not secret or len(secret)>400:
        raise MailError("此 Google 客户端缺少 client secret，请重新下载完整 JSON。")
    return kind, data["client_id"], secret, data.get("redirect_uris",[])


def start(data, host, owner, session):
    kind, client_id, secret, redirects = client_config(data.get("clientConfig") or local_config())
    origin = local_origin(host)
    redirect = origin + ("/" if kind=="installed" else CALLBACK)
    if kind=="web" and (not isinstance(redirects,list) or redirect not in redirects):
        raise MailError("请在该 Web 客户端登记重定向地址 " + redirect)
    verifier = secrets.token_urlsafe(48)
    state = secrets.token_urlsafe(40)
    with LOCK:
        now = time.time()
        for k,v in list(PENDING.items()):
            if v["expires"]<=now or (v["session"]==session and v["owner"]==owner):
                del PENDING[k]
        PENDING[state]=dict(owner=owner,session=session,expires=now+600,origin=origin,redirect=redirect,
                            client_id=client_id,client_secret=secret,verifier=verifier)
    args = dict(client_id=client_id,redirect_uri=redirect,response_type="code",scope=" ".join(SCOPES),
                state=state,code_challenge=b64(hashlib.sha256(verifier.encode()).digest()),code_challenge_method="S256",
                access_type="online",prompt="select_account consent")
    return {"authorizationUrl": AUTH + "?" + urlencode(args)}


def request_json(url, *, token=None, form=None, payload=None):
    # Both token and API destinations are constants controlled by this application.
    headers = {"Accept":"application/json"}
    body = None
    if form is not None:
        headers["Content-Type"]="application/x-www-form-urlencoded"
        body=urlencode(form).encode()
    if payload is not None:
        headers["Content-Type"]="application/json"
        body=json.dumps(payload).encode()
    if token:
        headers["Authorization"]="Bearer " + token
    submitting = url==API+"messages/send"
    try:
        with urlopen(Request(url,data=body,headers=headers),timeout=15) as response:
            return json.loads(response.read(20_000_000))
    except HTTPError as error:
        if error.code==401:
            raise MailError("Gmail 授权已过期，请重新连接。",401) from None
        if error.code==403:
            raise MailError("Google 未允许此操作。请确认 Gmail API 已启用，测试账号可访问，并已授予读信及发信权限。",403) from None
        raise MailError("Google 暂时无法完成请求，请核对授权或稍后重试。",502,
                        uncertain=submitting and error.code>=500) from None
    except (URLError, OSError, ValueError):
        raise MailError("连接 Google 中断，请稍后重试。",502,uncertain=submitting) from None


def finish(db, data, host, callback_session, blocked):
    state=data.get("state")
    with LOCK:
        pending=PENDING.get(state) if isinstance(state,str) else None
        if not pending or pending["expires"] <= time.time() or pending["origin"]!=local_origin(host):
            raise MailError("授权请求已失效，请回到 Twin 重新连接。",403)
        if callback_session and callback_session!=pending["session"]:
            raise MailError("当前浏览器的 Loka 会话与发起授权的会话不同。",403)
        del PENDING[state]
    key=grant_key(pending["owner"],pending["session"])
    def active():
        return db.execute("SELECT 1 FROM sessions WHERE token=? AND email=? AND expires>?",
                          (pending["session"],pending["owner"],time.time())).fetchone() is not None
    if not active():
        raise MailError("原 Loka 登录会话已结束，请重新登录。",403)
    if data.get("error") or not isinstance(data.get("code"),str) or not 0<len(data["code"])<=2048:
        raise MailError("Google 授权未完成。",403)
    response=request_json(TOKEN,form=dict(client_id=pending["client_id"],client_secret=pending["client_secret"],
                        redirect_uri=pending["redirect"],code=data["code"],code_verifier=pending["verifier"],
                        grant_type="authorization_code"))
    token=response.get("access_token")
    if not token or not set(SCOPES).issubset(set(str(response.get("scope","")).split())):
        raise MailError("请同时允许 Gmail 发送和读取权限，然后重试。",403)
    me=request_json(API+"profile",token=token)
    sender=str(me.get("emailAddress") or "").strip().lower()
    if not re.fullmatch(r"[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+",sender) or sender in blocked:
        raise MailError("请选择自己的测试邮箱。",403)
    if not active():
        raise MailError("原 Loka 登录会话已结束。",403)
    until=time.time()+min(1800, max(0,int(response.get("expires_in",3600))-30))
    return key,dict(provider="gmail-oauth",sender=sender,token=token,until=until)


CALLBACK_PAGE="""<!doctype html><html lang="en"><meta charset="utf-8"><title>Connect Gmail · Loka</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><main><h1>Connect Gmail</h1>
<p role="status">Completing authorization…</p><a href="/">Return to Loka</a></main>
<script nonce="NONCE">const q=new URLSearchParams(location.search);
history.replaceState({},'',location.pathname);
(async()=>{let ok=false,message='Could not complete authorization. Return to Loka to try again.';
try{const r=await fetch('/lab/outreach/oauth-complete',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
body:JSON.stringify({state:q.get('state'),code:q.get('code'),error:q.get('error')})});
const result=await r.json();ok=r.ok&&result.ok;message=ok?'Gmail connected. You can return to Twin.':result.error||message;}catch{}
document.querySelector('[role=status]').textContent=message;
if(window.opener){window.opener.postMessage({type:'loka-gmail-oauth',ok,error:ok?null:message},location.origin);if(ok)window.close();}
})();</script></html>"""


def callback_page(handler):
    nonce=secrets.token_urlsafe(24)
    page=CALLBACK_PAGE.replace('NONCE',nonce).encode()
    handler.send_response(200)
    for k,v in {"Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store", "Referrer-Policy":"no-referrer",
                "Content-Security-Policy":f"default-src 'none'; script-src 'nonce-{nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
                "Content-Length":str(len(page))}.items():
        handler.send_header(k,v)
    handler.end_headers()
    handler.wfile.write(page)
