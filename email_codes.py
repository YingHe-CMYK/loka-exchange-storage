import hashlib
import hmac
import os
import re
import secrets
import smtplib
import time
from email.message import EmailMessage

SECRET = secrets.token_bytes(32)


def handle(handler, conn, action, data):
    email = str(data.get("email", "")).strip().lower()
    preview = action == "preview"
    if preview:
        prefix = "twindemo" if data.get("existingTwin") is True else "guest"
        email = f"{prefix}-{secrets.token_hex(12)}@loka.test"
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email) or len(email) > 254:
        return handler.sendj({"error": "Enter a valid email address."}, 400)
    conn.execute("CREATE TABLE IF NOT EXISTS codes(email TEXT PRIMARY KEY, digest TEXT, issued INTEGER, attempts INTEGER)")
    conn.execute("BEGIN IMMEDIATE")
    row = conn.execute("SELECT * FROM codes WHERE email=?", (email,)).fetchone()
    now = int(time.time())

    def digest(code):
        return hmac.new(SECRET, (email + ":" + code).encode(), hashlib.sha256).hexdigest()

    if action == "verify":
        code = str(data.get("code", ""))
        if not row or now - row["issued"] > 600 or row["attempts"] >= 5:
            return handler.sendj({"error": "Request a new code."}, 400)
        if not hmac.compare_digest(row["digest"], digest(code)):
            conn.execute("UPDATE codes SET attempts=attempts+1 WHERE email=?", (email,))
            return handler.sendj({"error": "That code does not match."}, 400)
        conn.execute("DELETE FROM codes WHERE email=?", (email,))
        conn.execute("INSERT OR IGNORE INTO users(email,salt,pw,profile) VALUES(?,?,?,?)", (email, secrets.token_hex(16), "", "{}"))
        token = secrets.token_hex(32)
        conn.execute("INSERT INTO sessions VALUES(?,?,?)", (token, email, now+604800))
        conn.commit()
        return handler.sendj({"ok": True}, cookie=token)
    if row and now-row["issued"] < 60:
        return handler.sendj({"error": "Wait a minute before requesting another code."}, 429)
    code = f"{secrets.randbelow(1000000):06d}"
    if not preview:
        host = os.getenv("LOKA_SMTP_HOST")
        if not host:
            return handler.sendj({"error": "Email delivery is not configured in this local demo. Use the test inbox below."}, 503)
        msg = EmailMessage()
        msg["From"] = os.environ["LOKA_SMTP_FROM"]
        msg["To"] = email
        msg["Subject"] = "Your Loka sign-in code"
        msg.set_content(f"Your sign-in code is {code}. It expires in ten minutes.")
        try:
            with smtplib.SMTP_SSL(host, int(os.getenv("LOKA_SMTP_PORT", "465")), timeout=8) as smtp:
                if os.getenv("LOKA_SMTP_USER"):
                    smtp.login(os.environ["LOKA_SMTP_USER"], os.environ["LOKA_SMTP_PASSWORD"])
                smtp.send_message(msg)
        except (OSError, smtplib.SMTPException):
            return handler.sendj({"error": "Email delivery failed. Please try again."}, 503)
    conn.execute("INSERT OR REPLACE INTO codes VALUES(?,?,?,0)", (email, digest(code), now))
    conn.commit()
    return handler.sendj({"email": email, **({"previewCode": code} if preview else {})})
