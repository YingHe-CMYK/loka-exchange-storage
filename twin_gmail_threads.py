"""Project-owned Gmail thread receipts, incoming replies, and reviewed follow-ups."""
import base64
from datetime import datetime, timezone
from email import policy
from email.utils import getaddresses
from html.parser import HTMLParser
import json
import re
import secrets
from urllib.parse import quote, urlencode

import twin_gmail as google


def schema(db):
    for ddl in (
        """CREATE TABLE IF NOT EXISTS outreach_gmail (
          id TEXT PRIMARY KEY, message_id TEXT NOT NULL, thread_id TEXT NOT NULL,
          inbox_body TEXT, inbox_time TEXT, inbox_labels TEXT)""",
        """CREATE TABLE IF NOT EXISTS outreach_gmail_replies (
          owner TEXT, domain TEXT, mailbox TEXT, thread_id TEXT, id TEXT, rfc_id TEXT NOT NULL,
          ref_headers TEXT, sender TEXT, subject TEXT, body TEXT, received_at TEXT, labels TEXT,
          PRIMARY KEY(owner,domain,mailbox,thread_id,id))""",
        """CREATE TABLE IF NOT EXISTS outreach_gmail_followups (
          id TEXT PRIMARY KEY, owner TEXT, domain TEXT, mailbox TEXT, thread_id TEXT, reply_id TEXT, original_id TEXT,
          UNIQUE(owner,domain,mailbox,thread_id,reply_id))""",
    ):
        db.execute(ddl)


def reply_list(db,owner,domain,mailbox,thread):
    rows=db.execute("""SELECT id,thread_id threadId,sender AS "from",subject,body,received_at receivedAt,labels
                        FROM outreach_gmail_replies WHERE owner=? AND domain=? AND mailbox=? AND thread_id=?
                        ORDER BY received_at,id""",(owner,domain,mailbox,thread))
    results=[]
    for row in rows:
        item=dict(row)
        item['labelIds']=json.loads(item.pop('labels'))
        results.append(item)
    return results


def add_receipt_details(db,owner,item):
    row=db.execute("SELECT * FROM outreach_gmail WHERE id=?",(item['id'],)).fetchone()
    if not row:
        return item
    inbox=None
    if row['inbox_time']:
        inbox=dict(messageId=row['message_id'],body=row['inbox_body'],receivedAt=row['inbox_time'],
                   labelIds=json.loads(row['inbox_labels']))
    replies=reply_list(db,owner,item['domain'],item['recipient'],row['thread_id'])
    item.update(gmailMessageId=row['message_id'],threadId=row['thread_id'],gmailInbox=inbox,replies=replies,
                status="gmail_inbox_received" if inbox else "accepted_by_provider",
                follow_up="reply_received" if replies else ("ready_for_follow_up" if inbox else "verify_own_inbox"))
    return item


def add_draft_details(db,item):
    r=db.execute("SELECT thread_id threadId,reply_id replyId FROM outreach_gmail_followups WHERE id=?",(item['id'],)).fetchone()
    if r:
        item.update(dict(r))
    return item


def record_sent(db,owner,domain,ref,provider_message):
    mid,thread=provider_message.get('id'),provider_message.get('threadId')
    if not (valid_id(mid) and valid_id(thread)):
        raise google.MailError("Gmail 投递结果待核对。",502,uncertain=True)
    db.execute("INSERT OR IGNORE INTO outreach_gmail(id,message_id,thread_id) VALUES(?,?,?)",(ref,mid,thread))
    db.execute("""INSERT OR IGNORE INTO outreach_messages(id,owner,domain,subject,body,recipient)
                  SELECT o.id,o.owner,o.domain,c.subject,c.body,c.sender FROM outreach o JOIN outreach_content c ON c.id=o.id
                  WHERE o.id=? AND o.owner=? AND o.domain=?""",(ref,owner,domain))
    db.execute("UPDATE outreach SET state='sent' WHERE id=? AND owner=? AND domain=?",(ref,owner,domain))


def valid_id(value):
    return isinstance(value,str) and re.fullmatch(r'[A-Za-z0-9_-]{1,140}',value) is not None


def rfc_ids(headers):
    return re.findall(r'<[^\s<>\x00-\x1f]{1,250}@[^\s<>\x00-\x1f]{1,250}>',headers)


def followup(db,ref):
    return db.execute("""SELECT f.mailbox,f.thread_id,r.rfc_id,r.ref_headers,r.subject FROM outreach_gmail_followups f
                         JOIN outreach_gmail_replies r ON r.owner=f.owner AND r.domain=f.domain AND r.mailbox=f.mailbox
                            AND r.thread_id=f.thread_id AND r.id=f.reply_id WHERE f.id=?""",(ref,)).fetchone()


def validate_thread_copy(db,ref,grant,subject):
    record=followup(db,ref)
    if not record:
        return
    if grant and (grant['provider']!='gmail-oauth' or grant['sender']!=record['mailbox']):
        raise google.MailError("请连接收到这封回信的 Gmail 账号。",403)
    if subject != record['subject']:
        raise google.MailError("此跟进会发在原 Gmail 对话，请保留原主题。")


def deliver(db,ref,msg,grant):
    record=followup(db,ref)
    args={}
    if record:
        msg['In-Reply-To']=record['rfc_id']
        ids=rfc_ids(record['ref_headers'])+[record['rfc_id']]
        msg['References']=' '.join(dict.fromkeys(ids[-12:]))
        args['threadId']=record['thread_id']
    args['raw']=google.b64(msg.as_bytes(policy=policy.SMTP))
    return google.request_json(google.API+'messages/send',token=grant['token'],payload=args)


class PlainHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.output=[]
        self.skip=0

    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','blockquote'):
            self.skip+=1
        elif tag in ('br','p','div','li'):
            self.output.append('\n')

    def handle_endtag(self,tag):
        if tag in ('script','style','blockquote'):
            self.skip=max(0,self.skip-1)

    def handle_data(self,text):
        if not self.skip:
            self.output.append(text)


def text_body(part):
    if not isinstance(part,dict) or part.get('filename'):
        return ''
    mime=part.get('mimeType','')
    if mime in ('text/plain','text/html'):
        try:
            data=part.get('body',{}).get('data','')
            raw=base64.urlsafe_b64decode(data + '='*(-len(data)%4))
            charset=re.search(r'charset=["\']?([\w-]+)',headers(part).get('content-type',''),re.I)
            text=raw.decode(charset[1] if charset else 'utf8','replace').strip()
        except (ValueError,TypeError,LookupError):
            return ''
        if mime=='text/html':
            parser=PlainHTML()
            parser.feed(text)
            return '\n'.join(l.strip() for l in ''.join(parser.output).splitlines() if l.strip())
        return text
    parts=part.get('parts') or []
    if mime=='multipart/alternative':
        parts=sorted(parts,key=lambda p:p.get('mimeType')!='text/plain')
    for sub in parts:
        body=text_body(sub)
        if body:
            return body
    return ''


def headers(part):
    return {str(h['name']).lower():str(h['value']) for h in part.get('headers',[]) if 'name' in h and 'value' in h}


def when(msg):
    try:
        return datetime.fromtimestamp(int(msg['internalDate'])/1000,timezone.utc).isoformat()
    except (KeyError,ValueError,OverflowError,OSError):
        return ''


def is_self(h,sender):
    frm=getaddresses([h.get('from','')])
    to=getaddresses([h.get('to','')])
    return len(frm)==1 and frm[0][1].lower()==sender and any(address.lower()==sender for _,address in to)


def find_sent(token,ref,sender):
    rfc_id='<'+ref+'@loka.test>'
    query=urlencode({'q':'in:sent rfc822msgid:'+rfc_id,'maxResults':10})
    for m in google.request_json(google.API+'messages?'+query,token=token).get('messages',[]):
        if not valid_id(m.get('id')):
            continue
        match=google.request_json(google.API+'messages/'+m['id']+'?format=metadata',token=token)
        h=headers(match.get('payload',{}))
        if h.get('message-id')==rfc_id and 'SENT' in match.get('labelIds',[]) and is_self(h,sender):
            return match
    return None


def sync(db,owner,domain,ref,grant):
    record=db.execute("""SELECT o.state,c.sender,c.provider,g.message_id,g.thread_id FROM outreach o
                        JOIN outreach_content c ON c.id=o.id LEFT JOIN outreach_gmail g ON g.id=o.id
                        WHERE o.id=? AND o.owner=? AND o.domain=?""",(ref,owner,domain)).fetchone()
    if not record:
        raise google.MailError("找不到这家公司的联系记录。",404)
    if not grant or grant['provider']!='gmail-oauth' or record['provider']!='gmail-oauth' or grant['sender']!=record['sender']:
        raise google.MailError("请连接发送此邮件的 Gmail 账号。",403)
    mailbox=grant['sender']
    token=grant['token']
    mid,thread=record['message_id'],record['thread_id']
    if not mid and record['state'] in ('sending','unknown'):
        m=find_sent(token,ref,mailbox)
        if m:
            record_sent(db,owner,domain,ref,m)
            db.commit()
            mid,thread=m['id'],m['threadId']
    if not mid:
        raise google.MailError("Gmail 尚无可核对的发送记录，请稍后再查。",409)
    conversation=google.request_json(google.API+'threads/'+quote(thread,safe='')+'?format=full',token=token)
    if conversation.get('id')!=thread:
        raise google.MailError("Gmail 返回了不同的线程，请稍后再查。",502)
    outbound=list(db.execute("""SELECT g.id,g.message_id FROM outreach_gmail g JOIN outreach o ON g.id=o.id
                                  JOIN outreach_content c ON c.id=g.id WHERE o.owner=? AND o.domain=? AND c.sender=? AND g.thread_id=?""",(owner,domain,mailbox,thread)))
    by_google={r['message_id']:r['id'] for r in outbound}
    by_rfc={f"<{r['id']}@loka.test>" for r in outbound}
    # An HTTP acknowledgment may have been lost while a follow-up was being sent.
    # Exclude all our own sent/pending MIME ids, even if Gmail labels them INBOX.
    own_rfc={f"<{r[0]}@loka.test>" for r in db.execute("""SELECT o.id FROM outreach o JOIN outreach_content c ON c.id=o.id
                                            WHERE o.owner=? AND c.sender=? AND c.provider='gmail-oauth'""",(owner,mailbox))}
    related=set(by_rfc)
    rows=sorted(conversation.get('messages',[]),key=lambda m:when(m))
    for msg in rows:
        if msg.get('threadId')!=thread or not valid_id(msg.get('id')):
            continue
        payload=msg.get('payload',{})
        h=headers(payload)
        if not is_self(h,mailbox):
            continue
        labels=msg.get('labelIds',[])
        if set(labels)&{'DRAFT','TRASH','SPAM'}:
            continue
        rid=(rfc_ids(h.get('message-id','')) or [''])[0]
        if msg['id'] in by_google:
            if rid:
                related.add(rid)
            if 'INBOX' in labels:
                db.execute("UPDATE outreach_gmail SET inbox_body=?,inbox_time=?,inbox_labels=? WHERE id=?",
                           (text_body(payload)[:20000],when(msg),json.dumps(labels),by_google[msg['id']]))
            continue
        if not rid or rid in own_rfc:
            continue
        prior=rfc_ids(h.get('in-reply-to','')+' '+h.get('references',''))
        if not related.intersection(prior):
            continue
        related.add(rid)
        subject=' '.join(h.get('subject','').splitlines())[:300]
        db.execute("""INSERT INTO outreach_gmail_replies(owner,domain,mailbox,thread_id,id,rfc_id,ref_headers,
                     sender,subject,body,received_at,labels) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
                     ON CONFLICT(owner,domain,mailbox,thread_id,id) DO UPDATE SET labels=excluded.labels""",
                   (owner,domain,mailbox,thread,msg['id'],rid,' '.join(prior[-12:]),mailbox,subject,text_body(payload)[:20000],when(msg),json.dumps(labels)))
    db.commit()
    return reply_list(db,owner,domain,mailbox,thread)


def followup_copy(body,question):
    new_text=[]
    for line in body.splitlines():
        line=line.strip()
        if line.startswith(('>','-----Original Message-----','---------- Forwarded')) or re.match(r'^On .+wrote:$',line):
            break
        if line:
            new_text.append(line)
    excerpt=' '.join(new_text)
    if not excerpt:
        raise google.MailError("此回信暂时没有可用于起草的正文。")
    excerpt=excerpt[:360]+('…' if len(excerpt)>360 else '')
    combined=(excerpt+' '+question).lower()
    if re.search(r'renew|retention|cohort|续费|续约|留存',combined):
        ask=("Could you share the underlying cohort report and clarify whether the retained amount includes expansion or price increases?"
             if re.search(r'\d',excerpt) else "Which completed cohort and renewal dates does this cover, and how many customers renewed out of those due?")
    elif re.search(r'margin|cost|毛利|成本',combined):
        ask="Could you share the reporting period and identify which model, hosting and delivery labor expenses were included?"
    elif re.search(r'growth|revenue|增长|收入',combined):
        ask="Could you share the two period-end figures and the source used to calculate the change?"
    else:
        ask="What supporting record and reporting period could we use to verify that point?"
    return 'Thanks for the detail. You wrote:\n\n“'+excerpt+'”\n\n'+ask+'\n\nThank you!'


def draft_reply(db,owner,domain,ref,reply_id):
    if not valid_id(reply_id):
        raise google.MailError("请选择这次联系中的一封回信。")
    # Reserve before lookup to make concurrent creates share one editable draft.
    if not db.in_transaction:
        db.execute('BEGIN IMMEDIATE')
    r=db.execute("""SELECT g.thread_id,m.recipient,c.question,c.source,r.subject,r.body,r.mailbox FROM outreach_messages m
         JOIN outreach_gmail g ON g.id=m.id JOIN outreach_content c ON c.id=m.id JOIN outreach_gmail_replies r
         ON r.owner=m.owner AND r.domain=m.domain AND r.thread_id=g.thread_id AND r.mailbox=m.recipient
         WHERE m.id=? AND m.owner=? AND m.domain=? AND r.id=?""",(ref,owner,domain,reply_id)).fetchone()
    if not r:
        raise google.MailError("此项目没有这封 Gmail 回信。",404)
    key=(owner,domain,r['mailbox'],r['thread_id'],reply_id)
    existing=db.execute("""SELECT id FROM outreach_gmail_followups WHERE owner=? AND domain=?
                         AND mailbox=? AND thread_id=? AND reply_id=?""",key).fetchone()
    if existing:
        return existing[0]
    draft_id=secrets.token_hex(16)
    body=followup_copy(r['body'],r['question'])
    if not r['subject']:
        raise google.MailError("回信缺少可用于原线程的主题。")
    db.execute("INSERT INTO outreach(id,owner,domain,state) VALUES(?,?,?,'draft')",(draft_id,owner,domain))
    db.execute("INSERT INTO outreach_content(id,question,source,subject,body) VALUES(?,?,?,?,?)",
               (draft_id,r['question'],r['source'],r['subject'],body))
    db.execute("INSERT INTO outreach_gmail_followups(id,owner,domain,mailbox,thread_id,reply_id,original_id) VALUES(?,?,?,?,?,?,?)",
               (draft_id,*key,ref))
    db.commit()
    return draft_id


def prepare_latest(db,owner,domain,ref,replies):
    # A sent-to-self Gmail item can be observed before inbox delivery. Only an
    # independently identified incoming reply seen in INBOX merits an auto-draft.
    reply=next((r for r in reversed(replies) if 'INBOX' in r['labelIds']),None)
    if not reply:
        return None
    try:
        child=draft_reply(db,owner,domain,ref,reply['id'])
    except google.MailError:
        # Preserve the actual reply even if its body/subject cannot support a draft.
        return None
    state=db.execute("SELECT state FROM outreach WHERE id=? AND owner=? AND domain=?",(child,owner,domain)).fetchone()[0]
    return dict(id=child,replyId=reply['id'],state=state)
