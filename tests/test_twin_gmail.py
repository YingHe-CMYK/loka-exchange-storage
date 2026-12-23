"""Gmail protocol regression tests. All provider traffic is replaced with fixtures."""
import base64
import hashlib
import os
import sqlite3
import sys
import tempfile
import time
import unittest
from email import policy
from email.parser import BytesParser
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import twin_gmail as google
import twin_mail


class H:
    def __init__(self,session):
        self.headers={"Host":"127.0.0.1:4876"}
        if session:
            self.headers["Cookie"]="other=unrelated; loka_demo="+session

    def sendj(self,result,status=200): return status,result


class GmailTest(unittest.TestCase):
    owner="investor@example.test"
    mailbox="reader@example.test"
    domain="pingo.ai"
    session="first-browser"
    host="127.0.0.1:4876"
    client={"installed":{"client_id":"loka-test.apps.googleusercontent.com","client_secret":"LOCAL-FIXTURE",
                         "auth_uri":"https://ignored.invalid","token_uri":"https://ignored.invalid"}}

    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path=str(Path(self.temp.name)/"owner.db")
        with self.db() as db:
            twin_mail.ensure_schema(db)
            db.execute("CREATE TABLE sessions(token TEXT,email TEXT,expires INTEGER)")
            db.execute("INSERT INTO sessions VALUES(?,?,?)",(self.session,self.owner,time.time()+3600))
        self.key=google.grant_key(self.owner,self.session)
        twin_mail.GRANTS.pop(self.key,None)
        self.addCleanup(twin_mail.GRANTS.pop,self.key,None)

    def db(self):
        c=sqlite3.connect(self.path,timeout=3)
        c.row_factory=sqlite3.Row
        return c

    def call(self,action,data=None,owner=None,session=None):
        with self.db() as db:
            return twin_mail.handle(H(session or self.session),db,{'email':owner or self.owner,'profile':'{}'},
                                    action,{'domain':self.domain,**(data or {})})

    def complete(self,query,session=None):
        with self.db() as db:
            return twin_mail.complete_oauth(H(session),db,query)

    def start(self,config=None):
        code,state=self.call("oauth-start",{"clientConfig":config or self.client})
        self.assertEqual(code,200,state)
        self.assertNotIn("LOCAL-FIXTURE",state['authorizationUrl'])
        parsed=urlparse(state['authorizationUrl'])
        self.assertEqual(parsed.netloc,"accounts.google.com")
        return {k:v[0] for k,v in parse_qs(parsed.query).items()}

    def token(self):
        return {"token_type":"Bearer","access_token":"TEST-ONLY","scope":' '.join(google.SCOPES),"expires_in":3600}

    def connect(self):
        args=self.start()
        with patch.object(google,'request_json',side_effect=[self.token(),{'emailAddress':self.mailbox}]) as api:
            code,result=self.complete({'state':args['state'],'code':'local-fixture-code'})
            self.assertEqual((code,result),(200,{'ok':True}))
            form=api.call_args_list[0].kwargs['form']
            self.assertEqual(args['code_challenge'],google.b64(hashlib.sha256(form['code_verifier'].encode()).digest()))
        return args

    def test_oauth_state_pkce_ownership_scope_and_callback(self):
        args=self.start()
        self.assertEqual(args['code_challenge_method'],'S256')
        self.assertEqual(args['redirect_uri'],'http://'+self.host+'/')
        data={'state':args['state'],'code':'test'}
        with patch.object(google,'request_json') as api:
            self.assertEqual(self.complete(data,'some-other-session')[0],403)
            api.assert_not_called()
        with patch.object(google,'request_json',return_value={'access_token':'example','scope':google.SCOPES[0]}):
            self.assertEqual(self.complete(data)[0],403)
            self.assertEqual(self.complete(data)[0],403)
        args=self.connect()
        self.assertEqual(self.call('status')[1]['sender'],self.mailbox)
        self.assertIsNone(self.call('status',session='another-device')[1]['sender'])
        self.assertEqual(self.complete({'state':args['state'],'code':'retry'})[0],403)
        self.assertNotIn("TEST-ONLY",str(self.call('status')))
        with self.db() as db:
            self.assertNotIn("TEST-ONLY",''.join(db.iterdump()))
        args=self.start()
        with self.db() as db: db.execute("DELETE FROM sessions")
        with patch.object(google,'request_json') as api:
            self.assertEqual(self.complete({'state':args['state'],'code':'after-logout'})[0],403)
            api.assert_not_called()

    def test_local_config_and_redirect(self):
        with patch.dict(os.environ,{"LOKA_GMAIL_OAUTH_CLIENT_FILE":""}):
            self.assertEqual(self.call('oauth-start')[1]['needsClient'],True)
        web={"web":dict(self.client['installed'],redirect_uris=['http://'+self.host+google.CALLBACK])}
        self.assertEqual(self.start(web)['redirect_uri'],web['web']['redirect_uris'][0])
        with self.assertRaises(google.MailError): google.start({'clientConfig':self.client},'attacker.example',self.owner,self.session)
        self.assertEqual(self.call('oauth-start',{'clientConfig':{'web':self.client['installed']}})[0],400)

    def draft(self):
        self.connect()
        _,d=self.call('draft',{'question':'customer renewals'})
        outgoing=dict(id=d['id'],subject=d['subject'],body=d['body'],confirmed=True,to=self.mailbox)
        outgoing['from']=self.mailbox
        return d,outgoing

    def fixture(self,mid,rid,subject,body,labels,prior=None,sender=None,ts=10000):
        headers=[('Message-ID',rid),('From',sender or self.mailbox),('To',self.mailbox),('Subject',subject)]
        if prior: headers+=[('In-Reply-To',prior),('References',prior)]
        return dict(id=mid,threadId='thread1',internalDate=str(ts),labelIds=labels,
                    payload={'mimeType':'text/plain','headers':[{'name':k,'value':v} for k,v in headers],
                             'body':{'data':google.b64(body.encode())}})

    def test_thread_receipt_replies_and_followup_send(self):
        d,outgoing=self.draft()
        with patch.object(google,'request_json',return_value={'id':'original','threadId':'thread1'}) as api:
            self.assertEqual(self.call('send',{**outgoing,'to':'project@example.test'})[0],400)
            code,receipt=self.call('send',outgoing)
            self.assertEqual(code,200)
            self.assertIsNone(receipt['gmailInbox'])
            self.assertIsNone(receipt['receivedBody'])
            self.assertEqual((receipt['gmailMessageId'],receipt['replies']),('original',[]))
            self.call('send',outgoing)
            api.assert_called_once()
        root='<'+d['id']+'@loka.test>'
        original=self.fixture('original',root,d['subject'],d['body'],['SENT'])
        subject='Re: '+d['subject']
        reply=self.fixture('reply','<actual@fixture.test>',subject,'In Q3, 8 of 10 companies renewed.', ['SENT','INBOX'],root,ts=11000)
        conversation={'id':'thread1','messages':[original,reply,
            self.fixture('unrelated','<x@fixture.test>',subject,'Ignore me.', ['INBOX'],'<unrelated@fixture.test>',ts=12000),
            self.fixture('unsent','<draft@fixture.test>',subject,'Ignore me.', ['DRAFT'],root,ts=12000),
            self.fixture('other','<other@fixture.test>',subject,'Ignore me.', ['INBOX'],root,sender='unknown@example.test',ts=12000)]}
        with patch.object(google,'request_json',return_value=conversation):
            sync=self.call('sync-replies',{'id':d['id']})[1]
            self.assertIsNone(sync['lastReceipt']['gmailInbox'])
            self.assertEqual([r['id'] for r in sync['replies']],['reply'])
            original['labelIds'].append('INBOX')
            sync=self.call('sync-replies',{'id':d['id']})[1]
            self.assertEqual(sync['lastReceipt']['gmailInbox']['body'],d['body'])
            self.assertEqual(len(sync['replies']),1)
        follow={'id':d['id'],'replyId':'reply'}
        self.assertEqual(self.call('reply-draft',{**follow,'domain':'userscom.com'})[0],404)
        self.assertEqual(self.call('reply-draft',follow,owner='not-the-owner@example.test')[0],404)
        code,child=self.call('reply-draft',follow)
        self.assertEqual(code,200,child)
        self.assertEqual(self.call('reply-draft',follow)[1]['id'],child['id'])
        self.assertIn('In Q3, 8 of 10 companies renewed.',child['body'])
        self.assertNotIn(d['body'],child['body'])
        self.assertEqual(child['subject'],subject)
        child_send={**outgoing,'id':child['id'],'subject':child['subject'],'body':child['body']}
        self.assertEqual(self.call('send',{**child_send,'subject':'Different thread'})[0],400)
        with patch.object(google,'request_json',return_value={'id':'next','threadId':'thread1'}) as api:
            self.assertEqual(self.call('send',child_send)[0],200)
            args=api.call_args.kwargs['payload']
            self.assertEqual(args['threadId'],'thread1')
            raw=args['raw']
            msg=BytesParser(policy=policy.default).parsebytes(base64.urlsafe_b64decode(raw+'='*(-len(raw)%4)))
            self.assertEqual(msg['In-Reply-To'],'<actual@fixture.test>')
            self.assertIn(root,msg['References'])
            self.assertEqual(msg['To'],self.mailbox)
        history=self.call('history',session='new-session')[1]
        self.assertEqual(len(history['messages']),2)
        self.assertTrue(self.call('reply-draft',follow)[1]['alreadySent'])
        self.assertEqual(self.call('history',owner='someone@example.test')[1]['messages'],[])

    def test_uncertain_delivery_is_reconciled_without_resend(self):
        d,outgoing=self.draft()
        with patch.object(google,'request_json',side_effect=google.MailError('Connection lost',502,uncertain=True)) as api:
            self.assertEqual(self.call('send',outgoing)[0],502)
            self.assertEqual(self.call('send',outgoing)[0],409)
            api.assert_called_once()
        root='<'+d['id']+'@loka.test>'
        msg=self.fixture('original',root,d['subject'],d['body'],['INBOX','SENT'])
        mock_results=[{'messages':[{'id':'original'}]},msg,{'id':'thread1','messages':[msg]}]
        with patch.object(google,'request_json',side_effect=mock_results):
            code,found=self.call('sync-replies',{'id':d['id']})
            self.assertEqual(code,200)
            self.assertEqual(found['lastReceipt']['gmailInbox']['body'],d['body'])
        self.assertEqual(self.call('send',outgoing)[1]['gmailMessageId'],'original')

    def test_sync_prepares_one_reviewable_draft_after_inbox_reply(self):
        d,outgoing=self.draft()
        with patch.object(google,'request_json',return_value={'id':'original','threadId':'thread1'}):
            self.call('send',outgoing)
        root='<'+d['id']+'@loka.test>'
        reply=self.fixture('response','<q3@fixture.test>','Re: '+d['subject'],'Q3 renewal was 80%.',['SENT'],root,ts=11000)
        convo={'id':'thread1','messages':[self.fixture('original',root,d['subject'],d['body'],['INBOX','SENT']),reply]}
        with patch.object(google,'request_json',return_value=convo) as api:
            args={'id':d['id']}
            self.assertIsNone(self.call('sync-replies',args)[1]['followUp'])
            reply['labelIds'].append('INBOX')
            follow=self.call('sync-replies',args)[1]['followUp']
            self.assertEqual((follow['replyId'],follow['state']),('response','draft'))
            self.assertEqual(self.call('sync-replies',args)[1]['followUp'],follow)
            saved=self.call('restore')[1]['draft']
            self.assertEqual(saved['id'],follow['id'])
            self.assertIn('Q3 renewal was 80%.',saved['body'])
            self.assertEqual(len(self.call('history')[1]['drafts']),1)
            self.assertTrue(all('/threads/' in call.args[0] for call in api.call_args_list))


if __name__=='__main__': unittest.main()
