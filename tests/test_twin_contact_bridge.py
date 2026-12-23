"""Local contract tests for preparing project outreach from a Twin."""

import json
import sqlite3
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import twin_mail


class Handler:
    def __init__(self, session):
        self.headers = {"Cookie": "loka_demo=" + session}

    def sendj(self, payload, status=200):
        return status, payload


class TwinContactBridgeTests(unittest.TestCase):
    owner = "reader@example.test"
    domain = "pingo.ai"
    criterion = "最近看项目最关心客户会不会续费。"

    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.addCleanup(self.db.close)
        twin_mail.ensure_schema(self.db)
        # These operations must work without a mailbox or any network traffic.
        for target in ("socket.socket.connect", "socket.socket.connect_ex", "socket.getaddrinfo"):
            guard = patch(target, side_effect=AssertionError("The Twin contact bridge attempted I/O"))
            guard.start()
            self.addCleanup(guard.stop)

    def call(self, action, owner=None, criteria=None, domain=None, session="one", **fields):
        user = {
            "email": owner or self.owner,
            "profile": json.dumps({
                "investorJourney": {"criteria": criteria if criteria is not None else self.criterion},
                "notes": ["PROFILE-CONTENT-MUST-STAY-PRIVATE"]
            })
        }
        return twin_mail.handle_twin_contact(
            Handler(session), self.db, user,
            {"domain": domain or self.domain, "action": action, **fields}
        )

    def test_prepare_once_edit_and_resume_via_existing_outreach(self):
        code, first = self.call("prepare")
        self.assertEqual(code, 200, first)
        self.assertEqual(first["version"], 1)
        self.assertEqual(first["project"]["domain"], self.domain)
        self.assertEqual(first["project"]["name"], "Pingo")
        self.assertTrue(first["project"]["source"].startswith("https://"))
        self.assertEqual(first["contact"]["kind"], "mail")
        self.assertEqual(first["contact"]["target"], "mailto:founders@mypingoai.com")
        self.assertFalse(first["needsQuestion"])
        self.assertIsNone(first["receipt"])
        self.assertNotIn("PROFILE-CONTENT-MUST-STAY-PRIVATE", json.dumps(first))
        draft = first["draft"]
        self.assertEqual(draft["state"], "draft")
        self.assertEqual(draft["question"], self.criterion)
        self.assertIn("Pingo", draft["subject"])
        self.assertIn("renew", draft["body"].lower())
        self.assertEqual(draft["source"], twin_mail.PROJECTS[self.domain]["metric_source"])
        self.assertIn("200,000", draft["body"])

        subject = "Renewal cohort evidence"
        body = "For the last quarter, how many customers were due for renewal?"
        code, saved = self.call("save", id=draft["id"], subject=subject, body=body)
        self.assertEqual(code, 200, saved)
        self.assertEqual(saved["draft"]["id"], draft["id"])
        prepared_again = self.call("prepare", session="another-device")[1]["draft"]
        self.assertEqual((prepared_again["id"], prepared_again["body"]), (draft["id"], body))
        code, reopened = self.call("read", id=draft["id"])
        self.assertEqual(code, 200, reopened)
        self.assertEqual(reopened["draft"]["subject"], subject)
        _, history = twin_mail.handle(
            Handler("another-device"), self.db, {"email": self.owner, "profile": "{}"},
            "history", {"domain": self.domain}
        )
        self.assertEqual([d["id"] for d in history["drafts"]], [draft["id"]])
        self.assertEqual(history["messages"], [])

    def test_read_and_save_are_scoped_to_the_current_account_and_project(self):
        ref = self.call("prepare")[1]["draft"]["id"]
        for other_context in ({"owner": "other@example.test"}, {"domain": "userscom.com"}):
            with self.subTest(context=other_context):
                self.assertEqual(self.call("read", id=ref, **other_context)[0], 404)
                code, _ = self.call("save", id=ref, subject="Changed", body="Changed", **other_context)
                self.assertEqual(code, 404)
        self.assertEqual(self.call("read", id=ref)[1]["draft"]["question"], self.criterion)

    def test_social_contact_survives_without_inventing_an_email(self):
        code, result = self.call("prepare", domain="sembly.ai")
        self.assertEqual(code, 200, result)
        self.assertEqual(result["reason"], "no-public-email")
        self.assertEqual(result["contact"]["target"], twin_mail.CONTACTS["sembly.ai"]["target"])
        self.assertFalse(result["contact"]["target"].startswith("mailto:"))
        self.assertIsNone(result["draft"])
        self.assertIsNone(result["receipt"])

    def test_missing_focus_and_disallowed_actions_do_not_contact_anyone(self):
        code, empty = self.call("prepare", criteria="")
        self.assertEqual(code, 200, empty)
        self.assertTrue(empty["needsQuestion"])
        self.assertIsNone(empty["draft"])
        for action in ("send", "oauth-start", "unknown"):
            with self.subTest(action=action):
                self.assertEqual(self.call(action, confirmed=True, to="founders@mypingoai.com")[0], 400)
        for table in ("outreach", "outreach_messages", "outreach_gmail"):
            self.assertEqual(self.db.execute("SELECT COUNT(*) FROM " + table).fetchone()[0], 0)

    def test_read_returns_a_preexisting_receipt_without_sending(self):
        draft = self.call("prepare")[1]["draft"]
        ref = draft["id"]
        self.db.execute("UPDATE outreach SET state='sent' WHERE id=?", (ref,))
        self.db.execute(
            """INSERT INTO outreach_messages(id,owner,domain,subject,body,recipient)
               VALUES(?,?,?,?,?,?)""",
            (ref, self.owner, self.domain, draft["subject"], draft["body"], self.owner)
        )
        self.db.commit()
        code, result = self.call("read", id=ref)
        self.assertEqual(code, 200, result)
        self.assertEqual(result["receipt"]["id"], ref)
        self.assertEqual(result["receipt"]["state"], "sent")
        self.assertEqual(self.call("read", id=ref, owner="another@example.test")[0], 404)


if __name__ == "__main__":
    unittest.main()
