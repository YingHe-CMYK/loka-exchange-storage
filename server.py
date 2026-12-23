import atexit
import base64
import hashlib
import hmac
import http.client
import json
from functools import lru_cache
import os
import re
import secrets
import sqlite3
import subprocess
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

import twin_mail
import twin_gmail
import email_codes
import decision_room
import catalog
import editions
import twin_engine

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
DB = Path(os.environ.get("LOKA_INVESTOR_DB", ROOT / ".demo.sqlite"))

# This is a local mount, never a general URL forwarder. Nothing under web/ links to it.
SLICE_PORT = 4897
SLICE_FILES = {
    "/": "text/html; charset=utf-8",
    **{p: "application/javascript" for p in ("/market.js", "/public-ui.js", "/native/surface.js")},
    **{p: "text/css" for p in ("/book.css", "/style.css", "/native/exchange.css",
                              "/native/exchange-font.css", "/native/exchange-twin.css", "/native/surface.css")},
    **{p: "image/svg+xml" for p in ("/native/loka-logo.svg", "/native/loka-symbol.svg")},
    **{f"/native/fonts/loka-plex-{i}.woff2": "font/woff2" for i in range(3)},
    "/proof.csv": "text/csv; charset=utf-8",
    "/native/request.js": "application/javascript",
    "/native/request.css": "text/css",
}
SLICE_ACTIONS = {
    prefix + name for prefix, names in (
        ("/api/", "intent screen seller-intent"),
        ("/api/exchange/", "read visit open register demand autoBid stopBid submit verify interest sign hold settle cancel withdraw inviteSeller"),
    ) for name in names.split()
}


def db():
    c = sqlite3.connect(DB, timeout=10)
    c.row_factory = sqlite3.Row
    return c


with db() as c:
    c.executescript(
        "CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,salt TEXT,pw TEXT,profile TEXT);CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,email TEXT,expires INTEGER);"
    )
with db() as c:
    c.execute(
        "CREATE TABLE IF NOT EXISTS editions (token TEXT PRIMARY KEY, owner TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP, snapshot TEXT NOT NULL, revoked INTEGER DEFAULT 0)"
    )
    if "revision" not in [v[1] for v in c.execute("PRAGMA table_info(users)")]:
        c.execute("ALTER TABLE users ADD COLUMN revision INTEGER NOT NULL DEFAULT 0")
DIRECTORY_FILE = WEB / "discovery.json"
PRIVATE_DETAILS = ROOT / "private" / "details"


@lru_cache(maxsize=1)
def directory_snapshot(revision):
    catalog_data = json.loads(DIRECTORY_FILE.read_text())
    return catalog_data, {p["domain"]: p for p in catalog_data["projects"]}


def public_detail(project):
    result = {"project": project, "history": [], "rounds": [], "operating": []}
    detail_file = PRIVATE_DETAILS / (project["domain"] + ".json")
    if not detail_file.is_file():
        return result
    detail = json.loads(detail_file.read_text())
    result["project"] = {**detail.get("project", {}), **project}
    for key in ("history", "rounds", "operating"):
        result[key] = detail.get(key, [])

    # Preserve sourced business facts independently of private valuation evidence.
    evidence = detail.get("valuationEvidence", {})
    labels = {"nrr30d": "Rolling 30-day net revenue retention", "revenueGrowthYoY": "Annual revenue growth"}
    published = []
    for metric in [*evidence.get("metrics", []), *evidence.get("contextMetrics", [])]:
        if metric.get("kind") in labels and metric.get("unit") == "percent" and metric.get("source"):
            published.append({k: metric[k] for k in ("value", "unit", "source", "publishedOn")} |
                             {"label": labels[metric["kind"]], "period": f"{metric['start']} – {metric['end']}"})
    margin = evidence.get("accountingMargin") or {}
    if margin.get("source") and isinstance(margin.get("grossProfit"), (float, int)) and margin.get("revenue", 0) > 0:
        published.append(dict(label="Gross margin (financial statements)", unit="percent",
                              value=100 * margin["grossProfit"] / margin["revenue"], source=margin["source"],
                              publishedOn=margin["publishedOn"], period=f"{margin['start']} – {margin['end']}"))
    result["publicMetrics"] = published
    return result
worker = subprocess.Popen(
    ["node", str(ROOT / "engine/bridge.mjs")],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    text=True,
    bufsize=1,
)
atexit.register(worker.terminate)
bridge_lock = threading.Lock()


def market_path(path):
    return (
        path.startswith(("/api/rounds/", "/api/v1/", "/api/ai", "/api/mcp"))
        or path in ("/llms.txt", "/api/valuations")
    )


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(WEB), **kw)

    def log_request(self, code="-", size="-"):
        # Log paths, never OAuth redirect queries or other URL parameters.
        self.log_message('"%s %s" %s %s', self.command, self.path.partition("?")[0], code, size)

    def local_exchange(self):
        return (
            self.server.server_address[0] == self.client_address[0] == "127.0.0.1"
            and len(self.headers.get_all("Host", [])) == 1
            and self.headers["Host"].lower() in {
                f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"
            }
            and not any(k.lower() == "forwarded" or k.lower().startswith("x-forwarded-")
                        for k in self.headers)
        )

    def slices(self):
        post = self.command == "POST"
        origins = self.headers.get_all("Origin", [])
        if (not self.local_exchange()
                or (self.headers.get("Sec-Fetch-Site") not in (None, "same-origin", "none")
                    and not (not post and self.headers.get("Sec-Fetch-Mode") == "navigate"
                             and self.path.partition("?")[0] in ("/slices", "/slices/")))
                or ((post or origins) and origins != ["http://" + self.headers["Host"]])):
            return self.sendj({}, 403)
        # Use only the literal allowlisted path. Query strings belong to the UI.
        path, query, params = self.path.partition("?")
        if (self.requestline.split()[1] != self.path or "Transfer-Encoding" in self.headers
                or "Content-Encoding" in self.headers):
            return self.sendj({}, 400)
        if path == "/slices" and not post:
            self.send_response(308)
            self.send_header("Location", "/slices/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        target = path[len("/slices"):]
        if target not in (SLICE_ACTIONS if post else SLICE_FILES) or (post and query):
            return self.sendj({}, 404)
        # Cookies cross localhost ports. Never reuse a staff rehearsal or Exchange login.
        headers = {}
        if target == "/":
            headers["X-Loka-Surface"] = "marketplace"
            # Carry only explicit campaign tags, never free text or a referring URL.
            tags = parse_qs(params,keep_blank_values=True) if len(params) <= 256 else {}
            if 'batch' in tags or 'via' in tags:
                if (set(tags) != {'src','channel','report','batch','via'}
                        or tags.get('batch') != ['20261220a']
                        or tags.get('via') not in (['research'],['direct'])):
                    tags = {}
            channel, report = tags.get("channel", []), tags.get("report", [])
            if (tags.get("src") == ["geo"] and len(channel) == len(report) == 1
                    and channel[0] in ("x", "linkedin", "wechat")
                    and re.fullmatch(r"[a-z0-9.-]{1,80}", report[0])):
                headers["X-Loka-Channel"] = channel[0]
                headers["X-Loka-Report"] = report[0]
                if 'batch' in tags:
                    headers['X-Loka-Batch'] = tags['batch'][0]
                    headers['X-Loka-Via'] = tags['via'][0]
        for cookie in self.headers.get("Cookie", "").split(";"):
            if re.fullmatch(r"slice_session=[0-9a-f]{32}", cookie.strip()):
                headers["Cookie"] = "pilot=" + cookie.strip().partition("=")[2]
                break
        body = None
        lengths = self.headers.get_all("Content-Length", [])
        if post:
            if "Cookie" not in headers and target != "/api/screen":
                return self.sendj({"error": "请先打开本机切片交易页。"}, 403)
            types = self.headers.get_all("Content-Type", [])
            if len(types) != 1 or not re.fullmatch(r'application/json(?:\s*;\s*charset="?utf-8"?)?', types[0], re.I):
                return self.sendj({}, 415)
            if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,10}", lengths[0]):
                return self.sendj({}, 400)
            size = int(lengths[0])
            if not 0 < size <= 24000:
                return self.sendj({}, 413)
            try:
                self.connection.settimeout(10)
                body = self.rfile.read(size)
                data = json.loads(body.decode("utf-8"))
                if len(body) != size or not isinstance(data, dict):
                    return self.sendj({}, 400)
                # Reject nonfinite JSON numbers and forward precisely the validated object.
                body = json.dumps(data, allow_nan=False, ensure_ascii=False, separators=(",", ":")).encode()
                if len(body) > 24000:
                    return self.sendj({}, 413)
            except (ValueError, OSError, RecursionError):
                return self.sendj({}, 400)
            headers.update({"Origin": f"http://127.0.0.1:{SLICE_PORT}", "Content-Type": "application/json"})
        elif lengths and lengths != ["0"]:
            return self.sendj({}, 400)
        upstream = http.client.HTTPConnection("127.0.0.1", SLICE_PORT, timeout=15)
        try:
            upstream.request(self.command, target, body=body, headers=headers)
            reply = upstream.getresponse()
            payload = reply.read(8 * 1024 * 1024 + 1)
            if reply.status not in (200, 400, 403, 404, 409) or len(payload) > 8 * 1024 * 1024:
                return self.sendj({}, 502)
        except (OSError, http.client.HTTPException):
            return self.sendj({"error": "本机切片交易服务未启动，请打开切片交易所启动脚本。"}, 503)
        finally:
            upstream.close()
        self.send_response(reply.status)
        if target == "/" and "Cookie" not in headers:
            for value in reply.headers.get_all("Set-Cookie", []):
                token = value.partition(";")[0]
                if re.fullmatch(r"pilot=[0-9a-f]{32}", token):
                    self.send_header("Set-Cookie", "slice_session=" + token.partition("=")[2] + "; HttpOnly; SameSite=Strict; Path=/slices/; Max-Age=2592000")
                    break
        mime = SLICE_FILES[target] if not post and reply.status == 200 else "application/json; charset=utf-8"
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def sendj(self, data, status=200, cookie=None):
        b = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(b)))
        if cookie:
            self.send_header(
                "Set-Cookie",
                "loka_demo="
                + cookie
                + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800",
            )
        self.end_headers()
        self.wfile.write(b)

    def account(self, c):
        from http.cookies import SimpleCookie

        co = SimpleCookie()
        co.load(self.headers.get("Cookie", ""))
        t = co.get("loka_demo")
        return c.execute(
            "SELECT u.* FROM users u JOIN sessions s ON s.email=u.email WHERE s.token=? AND s.expires>?",
            (t.value if t else "", time.time()),
        ).fetchone()

    @staticmethod
    def workspace_for(account):
        if not account:
            return "loka-market-"
        return "loka-user-" + hashlib.sha256(account["email"].encode()).hexdigest()[:32] + "-"

    def stale_account(self, account):
        expected = self.headers.get("X-Loka-Account")
        return expected is not None and (not account or expected != account["email"])

    def market(self):
        headers = {
            k: self.headers[k]
            for k in ("Origin", "Cookie", "Content-Type")
            if k in self.headers
        }
        count = int(self.headers.get("Content-Length", 0))
        if count > 400000:
            return self.sendj({"error": "Request too large"}, 413)
        with db() as c:
            account = self.account(c)
        # Re-check the account that opened this page before reading or acting on its behalf.
        workspace = self.headers.get("X-Loka-Workspace")
        if self.stale_account(account) or (workspace and workspace != self.workspace_for(account)):
            return self.sendj(
                {"error": "Account changed in another window. Reload to continue."}, 412
            )
        q = {
            "method": self.command,
            "url": "http://" + self.headers["Host"] + self.path,
            "headers": headers,
            "email": account["email"] if account else None,
            "body": self.rfile.read(count).decode() if count else "",
        }
        with bridge_lock:
            worker.stdin.write(json.dumps(q) + "\n")
            worker.stdin.flush()
            raw = worker.stdout.readline()
        if not raw:
            return self.sendj({"error": "Local exchange unavailable"}, 503)
        r = json.loads(raw)
        b = base64.b64decode(r["body"])
        self.send_response(r["status"])
        for k, v in r["headers"].items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path.startswith("/slices"):
            return self.slices()
        uri = urlparse(self.path)
        path = uri.path
        if path == twin_gmail.CALLBACK or (path == "/" and "state" in parse_qs(uri.query)
                                           and ("code" in parse_qs(uri.query) or "error" in parse_qs(uri.query))):
            return twin_gmail.callback_page(self)
        if path in ["/", "/index.html", "/companies/pingo"]:
            with db() as c:
                owner = self.account(c)
            html = (WEB / "index.html").read_text()
            # Keep the test market out of the published Exchange and proxy responses.
            if self.local_exchange():
                html += ('<link rel="stylesheet" href="/slices/native/request.css">'
                         '<script defer src="/slices/native/request.js"></script>')
                # A centered, horizontally scrolling list clips its first links on phones.
                html += ('<style>@media(max-width:740px){'
                         'main:has(.ranking-panel) .market-nav{justify-content:flex-start}'
                         '}</style>')
            evidence = (WEB / "pingo-evidence.html").read_text()
            html = html.replace('<main id="app"></main>', '<template id="pingo-evidence">' + evidence + '</template><main id="app"></main>')
            if path == "/companies/pingo":
                html = html.replace('<main id="app"></main>', '<main id="app"><h1>Pingo</h1>' + evidence + '</main>')
                html = html.replace('<script>', '<script>if (!location.hash) history.replaceState(null, "", "#company/pingo.ai");</script><script>', 1)
            if owner:
                scope = self.workspace_for(owner)
                html = html.replace(
                    'data-workspace="loka-market-"', 'data-workspace="' + scope + '"', 1
                )
            body = html.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "private, no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path.startswith("/company-icon/") or path == "/founder-photo":
            domain = unquote(path.rsplit("/", 1)[-1])
            logo = WEB / "logos" / domain
            if (
                path.startswith("/company-icon/")
                and domain in catalog.DIRECTORY
                and logo.is_file()
            ):
                data = logo.read_bytes()
                mime = (
                    "image/svg+xml"
                    if b"<svg" in data[:150]
                    else "image/png"
                    if data.startswith(b"\x89PNG")
                    else "image/jpeg"
                    if data.startswith(b"\xff\xd8")
                    else "image/webp"
                    if data.startswith(b"RIFF")
                    else "image/x-icon"
                )
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "public, max-age=3600")
                self.end_headers()
                self.wfile.write(data)
                return
            self.send_response(302)
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header(
                "Location", "https://loka-round-exchange.pages.dev" + self.path
            )
            self.end_headers()
            return
        if path.startswith("/lab/company/"):
            item = catalog.lookup(unquote(path[len("/lab/company/") :]))
            return self.sendj(
                item or {"error": "Unknown company"}, 200 if item else 404
            )
        if path == "/lab/research-projects":
            return self.sendj(catalog.DISCLOSED)
        if path == "/lab/open-projects":
            return self.sendj({"projects": catalog.round_projects()})
        if path == "/lab/me":
            with db() as c:
                r = self.account(c)
            return self.sendj(
                {
                    "email": r["email"],
                    "state": json.loads(r["profile"]),
                    "revision": r["revision"],
                }
                if r
                else {}
            )
        if path.startswith("/lp-api/"):
            token = path.rsplit("/", 1)[-1]
            with db() as c:
                r = c.execute(
                    "SELECT snapshot FROM editions WHERE token=? AND revoked=0",
                    (token,),
                ).fetchone()
            return self.sendj(
                json.loads(r[0])
                if r
                else {"error": "This brief is unavailable or has been withdrawn."},
                200 if r else 404,
            )
        if path == "/lab/editions":
            with db() as c:
                r = self.account(c)
                if not r:
                    return self.sendj({}, 401)
                items = [
                    dict(v)
                    for v in c.execute(
                        "SELECT token,created,revoked FROM editions WHERE owner=? ORDER BY rowid DESC",
                        (r["email"],),
                    )
                ]
            return self.sendj({"items": items})
        if path == "/api/discovery" or path.startswith(("/api/discovery/", "/details/")):
            catalog_data, companies = directory_snapshot(DIRECTORY_FILE.stat().st_mtime_ns)
            if path == "/api/discovery":
                return self.sendj(catalog_data)
            if path.startswith("/details/") and not path.endswith(".json"):
                return self.sendj({}, 404)
            domain = unquote(path[len("/details/"):-5] if path.startswith("/details/")
                             else path[len("/api/discovery/"):])
            project = companies.get(domain)
            return self.sendj(public_detail(project), 200) if project else self.sendj({}, 404)
        if market_path(path):
            return self.market()
        return super().do_GET()

    def research_canvas(self, payload, universe):
        if "application/x-ndjson" not in self.headers.get("Accept",""):
            return self.sendj(twin_engine.interpret("canvas",payload,universe))
        self.send_response(200)
        self.send_header("Content-Type","application/x-ndjson; charset=utf-8")
        self.send_header("Cache-Control","private, no-store")
        self.send_header("Connection","close")
        self.end_headers()
        self.close_connection = True
        def emit(kind, data):
            event = json.dumps({"event":kind, "data":data},ensure_ascii=False)
            self.wfile.write((event+"\n").encode())
            self.wfile.flush()
        try:
            emit("start", {})
            spec=twin_engine.interpret("canvas",payload,universe,lambda part:emit("layout",part))
            emit("complete",spec)
        except (BrokenPipeError,ConnectionResetError):
            return
        except (ValueError,KeyError,TimeoutError,OSError):
            try:
                emit("error",{"message":"研究视图暂时未能完成，请重试。"})
            except (BrokenPipeError,ConnectionResetError):
                pass

    def do_POST(self):
        if self.path.startswith("/slices"):
            return self.slices()
        if self.headers.get("Origin") and urlparse(
            self.headers["Origin"]
        ).netloc != self.headers.get("Host"):
            return self.sendj({}, 403)
        if market_path(urlparse(self.path).path):
            return self.market()
        try:
            size = int(self.headers.get("Content-Length", 0))
            if size > 200000:
                return self.sendj({}, 413)
            a = json.loads(self.rfile.read(size))
            path = self.path
            if path.startswith("/lab/room/"):
                with db() as c:
                    try: return decision_room.route(self,c,path,a)
                    except (TimeoutError,OSError,ValueError): return self.sendj({"error":"本地模型暂时未能处理，可重试。"},503)
            if path == "/lab/preview-canvas":
                try:
                    return self.research_canvas(a,catalog.DISCLOSED)
                except (ValueError, OSError, TimeoutError):
                    return self.sendj({"error":"本地模型生成失败，请重试。"},503)
            with db() as c:
                if path in ("/lab/email/send", "/lab/email/preview", "/lab/email/verify"):
                    return email_codes.handle(self, c, path.rsplit("/", 1)[1], a)
                if path == "/lab/outreach/oauth-complete":
                    return twin_mail.complete_oauth(self,c,a)
                if path in ["/lab/register", "/lab/login"]:
                    email = str(a["email"]).strip().lower()
                    pw = a["password"]
                    import re

                    if (
                        not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email)
                        or not 8 <= len(pw) <= 256
                    ):
                        return self.sendj(
                            {
                                "error": "Use an email and a password of 8–256 characters."
                            },
                            400,
                        )
                    r = c.execute(
                        "SELECT * FROM users WHERE email=?", (email,)
                    ).fetchone()
                    salt = r["salt"] if r else secrets.token_hex(16)
                    digest = hashlib.pbkdf2_hmac(
                        "sha256", pw.encode(), salt.encode(), 600000
                    ).hex()
                    if path.endswith("register"):
                        if r:
                            return self.sendj(
                                {"error": "Email already registered. Sign in."}, 409
                            )
                        c.execute(
                            "INSERT INTO users(email,salt,pw,profile) VALUES(?,?,?,?)",
                            (email, salt, digest, "{}"),
                        )
                    elif not r or not hmac.compare_digest(r["pw"], digest):
                        return self.sendj({"error": "Check email and password."}, 401)
                    token = secrets.token_hex(32)
                    c.execute(
                        "INSERT INTO sessions VALUES(?,?,?)",
                        (token, email, time.time() + 604800),
                    )
                    c.commit()
                    return self.sendj({"ok": True}, cookie=token)
                r = self.account(c)
                if not r:
                    return self.sendj({"error": "Sign in again."}, 401)
                if self.stale_account(r):
                    return self.sendj(
                        {
                            "error": "Account changed in another window. Reload to continue."
                        },
                        412,
                    )
                if path == "/lab/twin/contact":
                    return twin_mail.handle_twin_contact(self, c, r, a)
                if path.startswith("/lab/outreach/"):
                    try: return twin_mail.handle(self,c,r,path.split("/")[-1],a)
                    except (OSError,ValueError,TimeoutError):
                        return self.sendj({"error":"暂时无法生成或读取邮件，请重试。"},503)
                if path == "/lab/identity/authorize":
                    state = json.loads(r["profile"])
                    prefs = state.get("profile") or {}
                    twin = None
                    if prefs.get("focus"):
                        twin = {"name": state.get("twinName") or prefs["name"], "memories": state.get("judgments") or [{"text": prefs["focus"], "tags": prefs.get("tags", [])}]}
                    elif r["email"].startswith("twindemo-") and r["email"].endswith("@loka.test"):
                        twin = {"name": "Atlas", "memories": [
                            {"text": "I look for voice products that people use in everyday work.", "tags": ["Voice"]},
                            {"text": "I follow software sold to enterprise teams.", "tags": ["Enterprise"]},
                            {"text": "I want to research tools built for developers.", "tags": ["Developer tools"]}
                        ]}
                    return self.sendj({"twin": twin})
                if path.startswith("/lab/twin/"):
                    try:
                        data = catalog.available()
                        state = json.loads(r["profile"])
                        if path.endswith("/canvas"):
                            return self.research_canvas(a,data)
                        if path.endswith("/match"):
                            wanted = a.get("ids", [])
                            if not isinstance(wanted, list) or len(wanted) > 24:
                                return self.sendj(
                                    {"error": "Invalid match universe"}, 400
                                )
                            prefs = state.get("profile") or {}
                            subset = [
                                p
                                for p in data
                                if p["id"] in wanted
                                and not set(p["tags"]).intersection(
                                    prefs.get("avoid", [])
                                )
                            ]
                            subset = [
                                {
                                    **p,
                                    "tags": [
                                        *p["tags"],
                                        *state.get("labels", {}).get(p["id"], []),
                                    ],
                                }
                                for p in subset
                            ]
                            return self.sendj(
                                twin_engine.match_dossiers(
                                    prefs, state.get("notes", []), subset
                                )
                            )
                        if path.endswith("/discuss"):
                            a["profile"] = state.get("profile", {})
                            company = catalog.lookup(a.get("id"))
                            if not company:
                                return self.sendj({"error": "Unknown project"}, 404)
                            data = [company]
                        return self.sendj(
                            twin_engine.interpret(path.split("/")[-1], a, data)
                        )
                    except (TimeoutError, OSError, ValueError, KeyError):
                        return self.sendj(
                            {
                                "error": "The local Twin model is unavailable. Retry or continue with confirmed tags."
                            },
                            503,
                        )
                if path == "/lab/editions":
                    snapshot = editions.build(
                        json.loads(r["profile"]),
                        a,
                        catalog.available(),
                        catalog.subscription_stages(r["email"]),
                    )
                    token = secrets.token_urlsafe(24)
                    c.execute(
                        "INSERT INTO editions(token,owner,snapshot) VALUES(?,?,?)",
                        (token, r["email"], json.dumps(snapshot)),
                    )
                    c.commit()
                    return self.sendj({"token": token}, 201)
                if path == "/lab/withdraw":
                    cursor = c.execute(
                        "UPDATE editions SET revoked=1 WHERE token=? AND owner=?",
                        (a.get("token"), r["email"]),
                    )
                    return self.sendj(
                        {"ok": True}
                        if cursor.rowcount
                        else {"error": "Unknown edition"},
                        200 if cursor.rowcount else 404,
                    )
                if path == "/lab/save":
                    if not isinstance(a.get("state"), dict) or not isinstance(
                        a.get("revision"), int
                    ):
                        return self.sendj({"error": "Invalid workspace update"}, 400)
                    result = c.execute(
                        "UPDATE users SET profile=?,revision=revision+1 WHERE email=? AND revision=?",
                        (json.dumps(a["state"]), r["email"], a["revision"]),
                    )
                    if not result.rowcount:
                        return self.sendj(
                            {
                                "error": "Your workspace was updated in another view. Reload to restore the newest version."
                            },
                            409,
                        )
                    c.commit()
                    return self.sendj({"revision": a["revision"] + 1})
                if path == "/lab/logout":
                    from http.cookies import SimpleCookie

                    co = SimpleCookie()
                    co.load(self.headers["Cookie"])
                    c.execute(
                        "DELETE FROM sessions WHERE token=?", (co["loka_demo"].value,)
                    )
                    return self.sendj({}, cookie="expired")
            return self.sendj({}, 404)
        except (ValueError, KeyError, TypeError):
            return self.sendj({"error": "Invalid request."}, 400)


if __name__ == "__main__":
    ThreadingHTTPServer(
        ("127.0.0.1", int(os.environ.get("PORT", "4876"))), H
    ).serve_forever()
