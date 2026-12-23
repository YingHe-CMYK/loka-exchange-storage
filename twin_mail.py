"""Account-owned Twin drafts and self-addressed local/Gmail test deliveries."""
import asyncore
import hashlib
import json
import re
import secrets
import smtpd
import smtplib
import sqlite3
import ssl
import threading
import time
from email import policy
from email.message import EmailMessage
from email.parser import BytesParser
from pathlib import Path
import twin_gmail as google
import twin_gmail_threads as gmail_threads

WEB = Path(__file__).parent / "web"
CONTACTS = json.loads((WEB / "company-contacts.json").read_text())
PROJECTS = {p["domain"]: p for p in json.loads((WEB / "discovery.json").read_text())["projects"]}
GRANTS = {}
LOCK = threading.Lock()
SINKS = {}


def ensure_schema(db):
    gmail_threads.schema(db)
    db.execute("CREATE TABLE IF NOT EXISTS outreach (id TEXT PRIMARY KEY, owner TEXT, domain TEXT, state TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS outreach_messages (id TEXT PRIMARY KEY, owner TEXT, domain TEXT, subject TEXT, body TEXT, recipient TEXT, sent_at TEXT DEFAULT CURRENT_TIMESTAMP)")
    db.execute("""CREATE TABLE IF NOT EXISTS outreach_content (
        id TEXT PRIMARY KEY, question TEXT NOT NULL, source TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
        sender TEXT, provider TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)""")
    db.execute("""CREATE TABLE IF NOT EXISTS outreach_inbox (
        id TEXT PRIMARY KEY, recipient TEXT NOT NULL, body TEXT NOT NULL, received_at TEXT DEFAULT CURRENT_TIMESTAMP)""")
    db.execute("CREATE TABLE IF NOT EXISTS outreach_public_questions (id TEXT PRIMARY KEY)")


class Inbox(smtpd.SMTPServer):
    """Loopback sink: acknowledge DATA only after committing the parsed inbound message."""
    def __init__(self, path, channels):
        self.path = path
        super().__init__(("127.0.0.1", 0), None, map=channels)

    def process_message(self, peer, mailfrom, rcpttos, data, **kwargs):
        if rcpttos != [mailfrom] or not mailfrom.endswith("@loka.test"):
            return "550 Test inbox only"
        msg = BytesParser(policy=policy.default).parsebytes(data)
        match = re.fullmatch(r"<([a-f0-9]{32})@loka\.test>", str(msg["Message-ID"]))
        if not match:
            return "550 Missing local message reference"
        ref = match[1]
        body = msg.get_content()
        try:
            with sqlite3.connect(self.path, timeout=6) as inbox:
                draft = inbox.execute("""SELECT c.subject,c.body FROM outreach o JOIN outreach_content c ON o.id=c.id
                    WHERE o.id=? AND o.state IN ('sending','unknown','sent') AND c.sender=? AND c.provider='test'""",
                    (ref, mailfrom)).fetchone()
                if (not draft or str(msg["Subject"]) != draft[0] or
                        body.replace("\r\n","\n").rstrip("\n") != draft[1].replace("\r\n","\n").rstrip("\n")):
                    return "550 No matching confirmed test message"
                inbox.execute("INSERT OR IGNORE INTO outreach_inbox(id,recipient,body) VALUES(?,?,?)",
                              (ref, mailfrom, body))
        except sqlite3.Error:
            return "451 Test inbox storage unavailable"


def test_port(db):
    path = db.execute("PRAGMA database_list").fetchone()[2]
    if not path:
        raise ValueError("A file-backed test inbox is required")
    with LOCK:
        if path not in SINKS:
            channels = {}
            server = Inbox(path, channels)
            threading.Thread(target=asyncore.loop, kwargs={"map":channels,"timeout":0.2}, daemon=True).start()
            SINKS[path] = server
        return SINKS[path].socket.getsockname()[1]


def gmail(address, password):
    client = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=12, local_hostname="localhost", context=ssl.create_default_context())
    try:
        client.login(address, password)
    except Exception:
        client.close()
        raise
    return client


def compose(project, question, public_question=False):
    # Project facts and the investor's chosen topic are sufficient here. Private
    # criteria remain local; outbound text is assembled from known public facts.
    q = question.lower()
    asks = []
    for terms, title, text in (
        (("续费","续约","留存","renew","retain","retention","cohort"),"customer renewals",
         "For the latest completed renewal cohort, how many customers were due to renew, how many renewed, and how much recurring revenue was retained?"),
        (("毛利","成本","margin","cost","inference"),"delivery costs",
         "What were revenue and direct delivery costs over the same twelve months, including model usage and delivery labor?"),
        (("集中","集中度","concentration","largest customer"),"customer concentration",
         "What percentage of revenue came from the largest customer over the latest reporting period?"),
        (("回款","退款","cash","refund","收款"),"cash collections",
         "Can you share monthly customer collections net of refunds for the most recent completed quarter?"),
        (("估值","定价","valuation","pricing","融资"),"valuation inputs",
         "Which operating figures and financing terms are you able to share to help us assess the business?"),
        (("增长","growth","同比","环比"),"recurring revenue growth",
         "Could you share recurring revenue for two comparable periods and explain the main drivers of the change?"),
    ):
        if any(term in q for term in terms):
            asks.append((title,text))
    if public_question:
        # A question explicitly written for the company can contain qualified
        # periods, populations or exclusions that a topic label cannot express.
        asks=[(asks[0][0] if asks else "research enquiry", question)]
    elif not asks:
        return None
    prefix = (f"I saw your {project['metric_date']} disclosure of USD {project['mrr']:,.0f} in monthly recurring revenue."
              if project.get("mrr") is not None and project.get("metric_date") and project.get("metric_source")
              else f"I was reading about {project['name']} on your website.")
    return (f"{project['name']} — {asks[0][0]}",
            f"Hi {project['name']} team,\n\n{prefix}\n\n"+"\n\n".join(a[1] for a in asks[:3])+"\n\nThank you!")


def reconcile_inbox(db,owner):
    # Covers a process exit between durable local DATA acceptance and the HTTP response.
    db.execute("""INSERT OR IGNORE INTO outreach_messages(id,owner,domain,subject,body,recipient,sent_at)
        SELECT o.id,o.owner,o.domain,c.subject,c.body,i.recipient,i.received_at FROM outreach o
        JOIN outreach_content c ON c.id=o.id JOIN outreach_inbox i ON i.id=o.id
        WHERE o.owner=? AND o.state IN ('sending','unknown') AND c.provider='test'""",(owner,))
    db.execute("""UPDATE outreach SET state='sent' WHERE owner=? AND state IN ('sending','unknown')
        AND EXISTS (SELECT 1 FROM outreach_messages m WHERE m.id=outreach.id)""",(owner,))


def drafts(db,owner,domain=None):
    rows = db.execute("""SELECT o.id,o.domain,o.state,c.subject,c.body,c.question,c.source,c.created_at,c.sender,c.provider,
        (p.id IS NOT NULL) publicQuestion FROM outreach o JOIN outreach_content c ON c.id=o.id
        LEFT JOIN outreach_public_questions p ON p.id=o.id WHERE o.owner=? AND (? IS NULL OR o.domain=?)
        ORDER BY o.rowid DESC""",(owner,domain,domain))
    return [gmail_threads.add_draft_details(db,dict(row)) for row in rows]


def messages(db,owner,domain=None):
    rows = db.execute("""SELECT m.id,m.domain,m.subject,m.body,m.recipient,m.sent_at,c.question,c.provider,i.body receivedBody
        FROM outreach_messages m LEFT JOIN outreach_content c ON c.id=m.id LEFT JOIN outreach_inbox i ON i.id=m.id
        WHERE m.owner=? AND (? IS NULL OR m.domain=?) ORDER BY m.sent_at DESC,m.rowid DESC""",(owner,domain,domain))
    return [gmail_threads.add_receipt_details(db,owner,dict(row,to=row["recipient"],receipt="<"+row["id"]+"@loka.test>",state="sent",status="test_received" if row["receivedBody"] is not None else "accepted_by_provider",
                 follow_up="ready_for_founder_outreach" if row["receivedBody"] is not None else "verify_own_inbox"))
            for row in rows]


def receipt(db,owner,domain,ref):
    return next((msg for msg in messages(db,owner,domain) if msg["id"]==ref),None)


def validated_copy(data):
    subject,body=data.get("subject"),data.get("body")
    if not isinstance(subject,str) or not isinstance(body,str):
        raise ValueError("Missing subject or body")
    subject,body=subject.strip(),body.strip()
    if not subject or len(subject)>300 or any(c in subject for c in "\n\r\0") or not body or len(body)>16000 or "\0" in body:
        raise ValueError("Invalid subject or body")
    return subject,body


class ContactError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def prepare_contact_draft(db, user, project, data):
    domain = project["domain"]
    owner = user["email"]
    journey = json.loads(user["profile"]).get("investorJourney", {})
    supplied = data.get("question")
    if supplied is not None and not isinstance(supplied, str):
        raise ContactError("Invalid research question.")
    explicit = (supplied or "").strip()
    public = data.get("publicQuestion") is True and bool(explicit)
    if public and len(explicit) > 500:
        raise ContactError("对外提问限 500 字，请精简后重试。")
    question = (explicit or str(journey.get("criteria") or "")).strip()[:500]
    if not question:
        return {"needsQuestion": True}

    # Reserve the writer before matching, so two Twin tabs reuse one draft.
    if not db.in_transaction:
        db.execute("BEGIN IMMEDIATE")
    existing = next((row for row in drafts(db, owner, domain)
                     if not row.get("replyId") and row["question"] == question
                     and bool(row["publicQuestion"]) == public), None)
    if existing and (existing["state"] != "sent" or data.get("newDraft") is not True):
        if existing["state"] == "sent":
            existing.update(alreadySent=True, lastReceipt=receipt(db, owner, domain, existing["id"]))
        return existing

    copy = compose(project, question, public)
    if copy is None:
        return {"needsQuestion": True, "reason": "specific-question"}
    subject, body = copy
    ref = secrets.token_hex(16)
    source = project.get("metric_source") or project["url"]
    db.execute("INSERT INTO outreach(id,owner,domain,state) VALUES(?,?,?,'draft')", (ref, owner, domain))
    db.execute("INSERT INTO outreach_content(id,question,source,subject,body) VALUES(?,?,?,?,?)",
               (ref, question, source, subject, body))
    if public:
        db.execute("INSERT INTO outreach_public_questions(id) VALUES(?)", (ref,))
    db.commit()
    return dict(id=ref, domain=domain, state="draft", question=question, source=source,
                subject=subject, body=body, fallback=False)


def contact_record(db, owner, domain, ref):
    if not isinstance(ref, str) or not ref:
        raise ContactError("Choose a contact record.")
    record = next((row for row in drafts(db, owner, domain) if row["id"] == ref), None)
    if record is None:
        raise ContactError("找不到当前项目的联系记录。", 404)
    return record


def save_contact_draft(db, owner, domain, data):
    try:
        subject, body = validated_copy(data)
    except ValueError:
        raise ContactError("请核对主题和正文。") from None
    record = contact_record(db, owner, domain, data.get("id"))
    ref = record["id"]
    gmail_threads.validate_thread_copy(db, ref, None, subject)
    updated = db.execute("""UPDATE outreach_content SET subject=?,body=? WHERE id=? AND EXISTS(
        SELECT 1 FROM outreach WHERE id=? AND owner=? AND domain=? AND state='draft')""",
                         (subject, body, ref, ref, owner, domain))
    if updated.rowcount != 1:
        raise ContactError("这封邮件已进入发送流程。", 409)
    db.commit()
    return dict(record, subject=subject, body=body)


def handle_twin_contact(h, db, user, data):
    """Version 1 of the first-party Twin handoff. No mailbox capability is required."""
    if not isinstance(data, dict) or data.get("action") not in ("prepare", "read", "save"):
        return h.sendj({"error": "Choose prepare, read or save."}, 400)
    domain = data.get("domain")
    project = PROJECTS.get(domain) if isinstance(domain, str) else None
    if not project:
        return h.sendj({"error": "Unknown project."}, 404)

    action, owner = data["action"], user["email"]
    channel = CONTACTS.get(domain) or {"kind": "unresolved", "target": ""}
    result = dict(version=1, project=dict(domain=domain, name=project["name"], website=project["url"],
                  source=project.get("metric_source") or project["url"], disclosedAt=project.get("metric_date")),
                  contact=channel, draft=None, receipt=None, needsQuestion=False)
    ensure_schema(db)
    try:
        if action == "prepare":
            if not str(channel.get("target") or "").startswith("mailto:"):
                result["reason"] = "no-public-email"
                return h.sendj(result)
            record = prepare_contact_draft(db, user, project, data)
            if record.get("needsQuestion"):
                return h.sendj({**result, **record})
        elif action == "save":
            record = save_contact_draft(db, owner, domain, data)
        else:
            record = contact_record(db, owner, domain, data.get("id"))
        if record["state"] == "sent":
            result["receipt"] = receipt(db, owner, domain, record["id"])
        else:
            result["draft"] = record
    except (ContactError, google.MailError) as error:
        return h.sendj({"error": str(error)}, error.status)
    return h.sendj(result)


def google_error(h,error):
    result={"error":str(error)}
    if error.needs_client:
        result["needsClient"]=True
    return h.sendj(result,error.status)


def complete_oauth(h,db,data):
    try:
        blocked={r['target'][7:].lower() for r in CONTACTS.values() if r.get('target','').lower().startswith('mailto:')}
        key,grant=google.finish(db,data,h.headers.get('Host',''),google.token_cookie(h.headers),blocked)
    except google.MailError as error:
        return google_error(h,error)
    with LOCK:
        GRANTS[key]=grant
    return h.sendj({'ok':True})


def handle(h,db,user,action,data):
    owner=user["email"]
    session=google.token_cookie(h.headers)
    key=google.grant_key(owner,session)
    with LOCK:
        grant=GRANTS.get(key)
        if grant and grant["until"]<time.time():
            GRANTS.pop(key,None)
            grant=None
    ensure_schema(db)
    if action=="oauth-start":
        try:
            return h.sendj(google.start(data,h.headers.get("Host",""),owner,session))
        except google.MailError as error:
            return google_error(h,error)
    if action=="disconnect":
        with LOCK:
            GRANTS.pop(key,None)
        return h.sendj({"ok":True})
    if action=="authorize":
        provider=data.get("provider")
        if provider=="test":
            sender="twin-"+hashlib.sha256(owner.encode()).hexdigest()[:12]+"@loka.test"
            password=None
        elif provider=="gmail":
            sender=str(data.get("address") or owner).strip().lower()
            password=data.get("password","")
            if not re.fullmatch(r"[a-z0-9.+_-]+@gmail\.com",sender) or any(r.get("target","").lower()=="mailto:"+sender for r in CONTACTS.values()):
                return h.sendj({"error":"请输入你本人控制的 Gmail 测试地址。"},400)
            try:
                with gmail(sender,password):pass
            except (OSError,smtplib.SMTPException):
                return h.sendj({"error":"邮箱授权失败，请核对 Gmail 应用专用密码。"},403)
        else:
            return h.sendj({"error":"未知邮箱类型。"},400)
        with LOCK:
            GRANTS[key]=dict(sender=sender,password=password,provider=provider,until=time.time()+1800)
        return h.sendj({"sender":sender,"provider":provider})
    if action=="status":
        return h.sendj({"sender":grant["sender"] if grant else None,"provider":grant["provider"] if grant else None,
                        "gmail":owner.endswith("@gmail.com"),"gmailOAuthConfigured":google.local_config() is not None})
    domain=data.get("domain")
    if domain is not None and not isinstance(domain,str):
        return h.sendj({"error":"Invalid company."},400)
    reconcile_inbox(db,owner)
    if action in ("history","restore"):
        if action=="restore" and not domain:
            return h.sendj({"error":"Choose a company."},400)
        saved=[r for r in drafts(db,owner,domain) if r["state"]!="sent"]
        sent=messages(db,owner,domain)
        if action=="restore":
            return h.sendj({"draft":saved[0] if saved else None,"lastReceipt":sent[0] if sent else None})
        return h.sendj({"drafts":saved,"messages":sent})
    project=PROJECTS.get(domain)
    if not project or CONTACTS.get(domain,{}).get("kind") not in ("mail","support"):
        return h.sendj({"error":"项目缺少公开邮箱。"},400)
    if action in ("sync-replies","reply-draft"):
        ref=data.get("id")
        if not isinstance(ref,str):
            return h.sendj({"error":"请选择一封已发送的邮件。"},400)
        try:
            if action=="sync-replies":
                # Reconciliation above may open a write transaction. Do not hold
                # a database writer lock over a Gmail API request.
                db.commit()
                replies=gmail_threads.sync(db,owner,domain,ref,grant)
                follow=gmail_threads.prepare_latest(db,owner,domain,ref,replies)
                return h.sendj(dict(replies=replies,lastReceipt=receipt(db,owner,domain,ref),followUp=follow))
            draft_id=gmail_threads.draft_reply(db,owner,domain,ref,data.get("replyId"))
            d=next(r for r in drafts(db,owner,domain) if r["id"]==draft_id)
            if d["state"]=="sent":
                d.update(alreadySent=True,lastReceipt=receipt(db,owner,domain,draft_id))
            return h.sendj(d)
        except google.MailError as error:
            return google_error(h,error)
    if action in ("draft", "save", "save-draft"):
        try:
            if action == "draft":
                return h.sendj(prepare_contact_draft(db, user, project, data))
            return h.sendj(save_contact_draft(db, owner, domain, data))
        except (ContactError, google.MailError) as error:
            return h.sendj({"error": str(error)}, error.status)
    ref=data.get("id","")
    if not isinstance(ref,str):
        return h.sendj({"error":"Invalid draft."},400)
    if action != "send":
        return h.sendj({"error":"Unknown outreach action."},404)
    try:
        subject,body=validated_copy(data)
    except ValueError:
        return h.sendj({"error":"请核对主题和正文。"},400)
    current=next((r for r in drafts(db,owner,domain) if r["id"]==ref),None)
    if not current:
        return h.sendj({"error":"找不到当前项目的草稿。"},404)
    try:
        gmail_threads.validate_thread_copy(db,ref,grant,subject)
    except google.MailError as error:
        return google_error(h,error)
    if data.get("confirmed") is not True:
        return h.sendj({"error":"请确认收件人和正文。"},403)
    if current["state"]=="sent":
        accepted=receipt(db,owner,domain,ref)
        if accepted and data.get("to")==data.get("from")==accepted["to"] and (subject,body)==(accepted["subject"],accepted["body"]):
            return h.sendj(accepted)
        return h.sendj({"error":"这封邮件已发送。如需修改，请起草新邮件。"},409)
    if current["state"]!="draft":
        return h.sendj({"error":"这封邮件已进入发送流程，请先核对收件箱。"},409)
    if not grant:
        return h.sendj({"error":"请先授权测试邮箱。"},403)
    sender=grant["sender"]
    if data.get("to")!=sender or data.get("from")!=sender:
        return h.sendj({"error":"测试邮件仅可发送到本次授权的测试邮箱。"},400)
    claimed=db.execute("UPDATE outreach SET state='sending' WHERE id=? AND owner=? AND domain=? AND state='draft'",
                       (ref,owner,domain))
    if claimed.rowcount!=1:
        return h.sendj({"error":"这封邮件已进入发送流程，请先核对收件箱。"},409)
    db.execute("UPDATE outreach_content SET sender=?,provider=?,subject=?,body=? WHERE id=?",(sender,grant["provider"],subject,body,ref))
    db.commit()
    msg=EmailMessage()
    msg["From"]=msg["To"]=sender
    msg["Subject"]=subject
    msg["Message-ID"]="<"+ref+"@loka.test>"
    msg.set_content(body)
    if grant["provider"]=="gmail-oauth":
        try:
            provider_message=gmail_threads.deliver(db,ref,msg,grant)
            gmail_threads.record_sent(db,owner,domain,ref,provider_message)
        except google.MailError as error:
            db.execute("UPDATE outreach SET state=? WHERE id=? AND state='sending'",
                       ("unknown" if error.uncertain else "draft",ref))
            db.commit()
            return google_error(h,error)
        db.commit()
        return h.sendj(receipt(db,owner,domain,ref))
    started_delivery=False
    client=None
    try:
        client=(smtplib.SMTP("127.0.0.1",test_port(db),timeout=12,local_hostname="localhost") if grant["provider"]=="test" else gmail(sender,grant["password"]))
        started_delivery=True
        client.send_message(msg)
    except (OSError,smtplib.SMTPException) as error:
        # A lost remote DATA acknowledgment is ambiguous; never resend it automatically.
        # Connection/auth failures and explicit rejection occurred before acceptance.
        rejected=isinstance(error,(smtplib.SMTPSenderRefused,smtplib.SMTPRecipientsRefused,smtplib.SMTPDataError))
        retryable=grant["provider"]=="test" or not started_delivery or rejected
        reconcile_inbox(db,owner)
        db.execute("UPDATE outreach SET state=? WHERE id=? AND state='sending'",("draft" if retryable else "unknown",ref))
        db.commit()
        accepted=receipt(db,owner,domain,ref)
        if accepted:
            return h.sendj(accepted)
        return h.sendj({"error":"投递未完成；草稿已保留，可以重试。" if retryable else "投递结果待核对，请先检查测试收件箱。"},502)
    finally:
        if client is not None:
            client.close()
    if grant["provider"]=="test":
        reconcile_inbox(db,owner)
    else:
        db.execute("UPDATE outreach SET state='sent' WHERE id=?",(ref,))
        db.execute("INSERT INTO outreach_messages(id,owner,domain,subject,body,recipient) VALUES(?,?,?,?,?,?)",(ref,owner,domain,subject,body,sender))
    db.commit()
    accepted=receipt(db,owner,domain,ref)
    return h.sendj(accepted) if accepted else h.sendj({"error":"待核对测试收件箱，请刷新联系记录。"},502)
