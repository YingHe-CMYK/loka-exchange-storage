"""Join sourced market disclosures with the original exchange's local open rounds."""

import json
import os
import sqlite3
from pathlib import Path

HERE = Path(__file__).resolve().parent
DISCLOSED = json.loads((HERE / "web" / "candidates.json").read_text())
LABELS = {
    "customer support": ["Support", "Enterprise"],
    "finance": ["Finance", "Operations"],
    "developer tools": ["Developer tools", "Enterprise"],
    "healthcare": ["Healthcare"],
    "sales": ["Sales"],
    "education": ["Education"],
    "voice": ["Voice"],
    "data": ["Data"],
    "operations": ["Operations"],
    "enterprise": ["Enterprise"],
    "media": ["Media"],
    "productivity": ["Productivity"],
}


QUESTIONS = json.loads((HERE / "web" / "research-prompts.json").read_text())


def source_research(p):
    tags = p.get("tags", [])
    p["publicQuestion"] = next(
        (QUESTIONS[tag] for tag in tags if tag in QUESTIONS),
        "Which customer receipts and delivery costs substantiate the modeled operating cash?",
    )
    history = sorted(p.get("history", []), key=lambda x: x["period"])
    if p.get("round"):
        p["evidenceSummary"] = (
            "The local issuer supplied the baseline. No payment processor or bank verification is attached."
        )
    elif len(history) < 2:
        p["evidenceSummary"] = (
            "The dossier contains one dated revenue observation. It does not show a monthly revenue history."
        )
    else:
        p["evidenceSummary"] = (
            f"The dossier contains {len(history)} dated revenue observations from {history[0]['period']} to {history[-1]['period']}."
        )
    if p.get("growth") is not None:
        p["evidenceSummary"] += (
            f" Disclosed growth {p['growth']}%. {p.get('growthBasis') or ''}."
        )
    return p


for item in DISCLOSED:
    source_research(item)


def round_projects():
    path = Path(os.environ.get("LOKA_MARKET_DB", HERE / ".market.sqlite"))
    if not path.exists():
        return []
    with sqlite3.connect(path) as c:
        c.row_factory = sqlite3.Row
        rows = c.execute("""SELECT r.id,r.name,r.description,r.sector,r.mrr,r.valuation,r.allocation,
   r.allocation-COALESCE(SUM(s.confirmed),0) AS remaining FROM shared_rounds r LEFT JOIN subscriptions s ON r.id=s.round_id
   WHERE listed=1 GROUP BY r.id""").fetchall()
    out = []
    for row in rows:
        r = dict(row)
        industry = r["sector"].lower()
        tags = list(
            dict.fromkeys(t for k, v in LABELS.items() if k in industry for t in v)
        )
        r.update(
            {
                "sample": r["id"].startswith("demo-"),
                "tags": tags or [r["sector"]],
                "desc": r["description"],
                "date": "Local round snapshot",
                "url": "/#financing/" + r["id"],
                "growth": None,
                "growthBasis": "",
                "history": [],
                "revenueBasis": "Practice issuer record"
                if r["id"].startswith("demo-")
                else "Founder-entered local record",
                "round": True,
            }
        )
        out.append(source_research(r))
    return out


def available():
    return DISCLOSED + round_projects()


DIRECTORY = {
    row["domain"]: row
    for row in json.loads((HERE / "web" / "discovery.json").read_text())["projects"]
}


def lookup(uid):
    if not isinstance(uid, str):
        return None
    candidate = next((p for p in available() if p["id"] == uid), None)
    if candidate:
        return candidate
    row = DIRECTORY.get(uid)
    if not row:
        return None
    description = row.get("description") or ""
    tags = list(
        dict.fromkeys(
            tag
            for keyword, group in LABELS.items()
            if keyword in description.lower()
            for tag in group
        )
    )
    return dict(
        id=uid,
        name=row["name"],
        desc=description,
        tags=tags,
        mrr=None,
        growth=None,
        date=None,
        url=row["url"],
        revenueBasis="Company directory; no verified revenue disclosure",
        history=[],
        directory=True,
    )


def subscription_stages(email):
    path = Path(os.environ.get("LOKA_MARKET_DB", HERE / ".market.sqlite"))
    with sqlite3.connect(path) as db:
        rows = db.execute(
            """SELECT round_id,confirmed,COALESCE((SELECT SUM(received_cents)
          FROM payment_receipts WHERE subscription_id=subscriptions.id),0)
          FROM subscriptions WHERE investor=?""",
            ("account:" + email,),
        ).fetchall()
    return {
        uid: (
            "Payment verified locally"
            if received
            else "Allocation confirmed locally"
            if allocated
            else "Subscription requested locally"
        )
        for uid, allocated, received in rows
    }
