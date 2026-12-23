import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import catalog
import editions
import twin_engine


class ResearchDesk(unittest.TestCase):
    def setUp(self):
        self.company = catalog.DISCLOSED[0]
        self.base = {"g": 0, "band": 5, "c": 40, "f": 10000, "w": 0}
        self.state = {
            "profile": {
                "name": "Example manager",
                "focus": "Private investment mandate",
                "confirmedAt": "2026-12-04",
            },
            "assume": self.base,
            "notes": [{"id": self.company["id"], "reason": "Private conversation"}],
            "lpNotes": {self.company["id"]: "Manager-approved public sentence."},
            "analysis": {
                "briefs": [
                    {
                        "project_id": self.company["id"],
                        "diligence_question": "Private diligence question",
                    }
                ]
            },
        }
        self.selection = {"ids": [self.company["id"]]}

    def publish(self):
        return editions.build(self.state, self.selection, [self.company])

    def test_private_fields_require_explicit_selection(self):
        shared = json.dumps(self.publish())
        for private in [
            "Private conversation",
            "Private diligence question",
            "Private investment mandate",
            "Manager-approved public sentence",
            "Example manager",
        ]:
            self.assertNotIn(private, shared)
        self.selection.update(manager=True, mandate=True, notes=True)
        shared = json.dumps(self.publish())
        self.assertIn("Manager-approved public sentence", shared)
        self.assertIn("Private investment mandate", shared)
        self.assertNotIn("Private conversation", shared)

    def test_scenarios_use_same_inputs_in_lp_edition(self):
        uid = self.company["id"]
        base = self.company["mrr"]
        self.state["companyAssumptions"] = {
            uid: {**self.base, "g": 4, "f": 500, "w": 300}
        }
        item = self.publish()["items"][0]
        self.assertAlmostEqual(item["stages"]["base"]["rev"], base * 1.04**3)
        self.assertAlmostEqual(
            item["stages"]["base"]["total"],
            sum(base * 1.04**i * 0.6 - 800 for i in [1, 2, 3]),
        )
        self.assertLess(item["stages"]["down"]["total"], item["stages"]["up"]["total"])
        self.assertEqual(item["inputs"]["g"], 4)

    def test_no_undisclosed_revenue_forecast(self):
        item = catalog.lookup("promptsolo.dev")
        self.assertIsNone(item["mrr"])
        self.assertIn(
            "no verified MRR",
            twin_engine.ground_reply("revenue", item, {}, "How much revenue?"),
        )
        self.selection["ids"] = ["promptsolo.dev"]
        with self.assertRaises(ValueError):
            self.publish()

    def test_single_ticket_respects_currency_and_context(self):
        for words, expected in [
            ("My check size is $50k", 50000),
            ("每笔投资20万美元", 200000),
            ("My check size is $5k-$10k", None),
            ("Their company has $50k MRR", None),
            ("单笔投资20万人民币", None),
        ]:
            self.assertEqual(twin_engine.stated_ticket(words), expected, words)

    def test_model_cannot_add_a_pair_without_supporting_text(self):
        p = {
            "id": "alpha",
            "desc": "Voice calls for dental clinics.",
            "tags": ["Voice"],
        }
        valid = {
            "project_id": "alpha",
            "criterion": "dental clinics",
            "company_evidence": "dental clinics",
            "reason": "Review appointment workflows",
            "direction": "relevant",
        }
        for company_quote, criterion, expected in [
            ("dental clinics", "dental clinics", True),
            ("100% renewals", "dental clinics", False),
            ("dental clinics", "all clinics renew", False),
        ]:
            with patch.object(
                twin_engine,
                "model",
                return_value={
                    "pairs": [
                        {
                            **valid,
                            "criterion": criterion,
                            "company_evidence": company_quote,
                        }
                    ]
                },
            ):
                out = twin_engine.match_dossiers(
                    {"focus": "I want dental clinics"}, [], [p]
                )["pairs"]
            self.assertEqual("alpha" in out, expected)

    def test_baseline_is_dated(self):
        for p in catalog.DISCLOSED:
            self.assertTrue(
                p["date"] and p["url"].startswith("https://") and p["revenueBasis"]
            )
            self.assertGreaterEqual(p["mrr"], 0)

    def test_invalid_report_inputs_fail(self):
        for invalid in [True, float("nan"), 5000]:
            self.state["assume"] = {**self.base, "g": invalid}
            with self.assertRaises(ValueError):
                self.publish()


if __name__ == "__main__":
    unittest.main()
