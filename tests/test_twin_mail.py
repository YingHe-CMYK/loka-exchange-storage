import concurrent.futures
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import twin_mail


class Handler:
    def __init__(self, cookie): self.headers={"Cookie":cookie}
    def sendj(self, data, status=200): return status, data


class TestOutreach(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path=str(Path(self.temp.name)/'workspace.sqlite')
        self.owner='reader@example.test'
        self.domain='pingo.ai'
        self.question='renewal and operating costs. PRIVATE-TOPIC-123'
        self.h=Handler('loka_demo=local-test')
        with self.db() as conn: twin_mail.ensure_schema(conn)

    def db(self):
        conn=sqlite3.connect(self.path,timeout=8)
        conn.row_factory=sqlite3.Row
        return conn

    def request(self,action,data=None,owner=None,cookie=None):
        with self.db() as conn:
            return twin_mail.handle(Handler(cookie) if cookie else self.h,conn,
                {"email":owner or self.owner,"profile":'{}'},action,{"domain":self.domain,**(data or {})})

    def setup_draft(self):
        code,draft=self.request('draft',{"question":self.question})
        self.assertEqual(code,200)
        return draft

    def delivery(self,draft):
        _,grant=self.request('authorize',{"provider":"test"})
        return {"id":draft['id'],"subject":draft['subject'],"body":draft['body'],
                "confirmed":True,"from":grant['sender'],"to":grant['sender']}

    def test_unknown_topic_needs_explicit_public_question(self):
        private='Illustrative private research context'
        prompt={'question':private}
        code,result=self.request('draft',prompt)
        self.assertEqual((code,result),(200,{'needsQuestion':True,'reason':'specific-question'}))
        with self.db() as conn:
            code,result=twin_mail.handle(self.h,conn,{'email':self.owner,'profile':'{"investorJourney":{"criteria":"PRIVATE-DO-NOT-COPY"}}'},'draft',
                {'domain':self.domain,'publicQuestion':True})
            self.assertTrue(result['needsQuestion'])
        public='Does your app support languages that are read from right to left?'
        code,draft=self.request('draft',{'question':public,'publicQuestion':True})
        self.assertEqual(code,200)
        self.assertIn(public,draft['body'])
        self.assertNotIn(private,draft['body'])

    def test_draft_restore_edit_and_isolation(self):
        d=self.setup_draft()
        self.assertIn('200,000',d['body'])
        self.assertIn('renewal',d['body'])
        self.assertIn('delivery costs',d['body'])
        self.assertNotIn('PRIVATE-TOPIC',d['body'])
        _,saved=self.request('save-draft',{**d,"subject":"Edited","body":"My edited body"})
        self.assertEqual(saved['id'],d['id'])
        self.assertEqual(self.setup_draft()['body'],'My edited body')
        _,restored=self.request('restore',cookie='loka_demo=other-device')
        self.assertEqual(restored['draft']['subject'],'Edited')
        self.assertIsNone(self.request('restore',owner='other@example.test')[1]['draft'])
        self.assertIsNone(self.request('restore',{"domain":"userscom.com"})[1]['draft'])
        self.assertEqual(self.request('save-draft',{**d,"body":"Overwritten"},owner='other@example.test')[0],404)
        self.assertEqual(self.request('status',cookie='loka_demo=other-device')[1]['sender'],None)

    def test_public_follow_up_keeps_exact_cohort_question(self):
        question='For the Q3 renewal cohort, how many annual-plan customers renewed outside the US?'
        _,implicit=self.request('draft',{'question':question})
        self.assertNotIn(question,implicit['body'])
        _,explicit=self.request('draft',{'question':question,'publicQuestion':True})
        self.assertNotEqual(implicit['id'],explicit['id'])
        self.assertIn(question,explicit['body'])
        self.assertNotIn('latest completed renewal cohort',explicit['body'])
        self.assertEqual(self.request('draft',{'question':question,'publicQuestion':True})[1]['id'],explicit['id'])

    def test_deliver_to_local_smtp_and_restore_receipt(self):
        d=self.setup_draft()
        outgoing=self.delivery(d)
        self.assertEqual(self.request('send',{**outgoing,"to":"founders@mypingoai.com"})[0],400)
        self.assertEqual(self.request('send',{**outgoing,"confirmed":False})[0],403)
        self.assertEqual(self.request('send',outgoing,cookie='loka_demo=other-device')[0],403)
        code,sent=self.request('send',outgoing)
        self.assertEqual(code,200,sent)
        self.assertEqual(sent['receivedBody'].strip(),d['body'])
        self.assertEqual(sent['status'],'test_received')
        self.assertEqual(sent['provider'],'test')
        self.assertEqual(self.request('send',outgoing)[1]['receipt'],sent['receipt'])
        self.assertEqual(self.request('send',{**outgoing,"body":"Different"})[0],409)
        self.request('disconnect')
        _,snapshot=self.request('restore',cookie='loka_demo=other-device')
        self.assertEqual(snapshot['lastReceipt']['receivedBody'],sent['receivedBody'])
        self.assertIsNone(snapshot['draft'])
        _,private=self.request('history',owner='other@example.test')
        self.assertEqual((private['drafts'],private['messages']),([],[]))
        _,again=self.request('draft',{"question":self.question})
        self.assertTrue(again['alreadySent'])
        self.assertEqual(again['lastReceipt']['receipt'],sent['receipt'])
        _,new=self.request('draft',{"question":self.question,"newDraft":True})
        self.assertNotEqual(d['id'],new['id'])
        with self.db() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM outreach_inbox").fetchone()[0],1)
            # Emulate an interrupted process after actual SMTP delivery but before recording success.
            conn.execute("DELETE FROM outreach_messages WHERE id=?",(d['id'],))
            conn.execute("UPDATE outreach SET state='sending' WHERE id=?",(d['id'],))
        self.assertEqual(self.request('history')[1]['messages'][0]['receipt'],sent['receipt'])

    def test_parallel_send_retries_do_not_duplicate_delivery(self):
        d=self.setup_draft();outgoing=self.delivery(d)
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            codes=list(pool.map(lambda i:self.request('send',outgoing)[0],range(3)))
        self.assertTrue(all(c in (200,409) for c in codes),codes)
        self.assertIn(200,codes)
        self.assertEqual(len(self.request('history')[1]['messages']),1)
        with self.db() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM outreach_inbox").fetchone()[0],1)

    def test_edit_racing_send_cannot_replace_accepted_copy(self):
        draft=self.setup_draft()
        outgoing=self.delivery(draft)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            send=pool.submit(self.request,'send',outgoing)
            edit=pool.submit(self.request,'save-draft',{**draft,"body":"A different draft edit"})
            self.assertIn(edit.result()[0],(200,409))
            code,sent=send.result()
        self.assertEqual(code,200,sent)
        self.assertEqual(sent['receivedBody'].strip(),outgoing['body'])
        self.assertEqual(self.request('save-draft',draft)[0],409)
        self.assertEqual(self.request('history')[1]['messages'][0]['body'],outgoing['body'])

    def test_connect_failure_leaves_draft_retryable(self):
        draft=self.setup_draft()
        outgoing=self.delivery(draft)
        with patch.object(twin_mail.smtplib,'SMTP',side_effect=ConnectionRefusedError()):
            self.assertEqual(self.request('send',outgoing)[0],502)
        self.assertEqual(self.request('restore')[1]['draft']['state'],'draft')
        self.assertFalse(self.request('history')[1]['messages'])

    def test_gmail_never_claims_inbox_confirmation_from_smtp_ack(self):
        with patch.object(twin_mail,'gmail') as mock:
            self.request('authorize',{"provider":"gmail","address":"owner-unit-test@gmail.com","password":"not-a-credential"})
            d=self.setup_draft()
            email='owner-unit-test@gmail.com'
            code,result=self.request('send',{"from":email,"to":email,"confirmed":True,"id":d['id'],"body":d['body'],"subject":d['subject']})
            self.assertEqual(code,200,result)
            self.assertIsNone(result['receivedBody'])
            self.assertEqual(result['provider'],'gmail')
            self.assertEqual(result['status'],'accepted_by_provider')
            mock.return_value.send_message.assert_called_once()


if __name__=='__main__':unittest.main()
