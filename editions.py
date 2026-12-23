"""Build immutable LP snapshots from issuer disclosures and the manager's chosen fields."""

import math
from datetime import datetime, timezone


def finite(value, lo, hi):
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        or not lo <= value <= hi
    ):
        raise ValueError("Check scenario assumptions.")
    return value


def validate_assumptions(params):
    return {
        k: finite(params[k], *limit)
        for k, limit in {
            "g": (-99, 100),
            "band": (0, 100),
            "c": (0, 200),
            "f": (0, 100000000),
            "w": (0, 100000000),
        }.items()
    }


def build(state, selection, projects, positions=None):
    profile = state.get("profile") or {}
    if not profile.get("confirmedAt") and not profile.get("name"):
        raise ValueError("Create your Twin first.")
    ids = selection.get("ids")
    if not isinstance(ids, list) or not 1 <= len(ids) <= 3 or len(set(ids)) != len(ids):
        raise ValueError("Select up to three distinct projects.")
    params = state["assume"]
    a = validate_assumptions(params)
    items = []
    for uid in ids:
        p = next((p for p in projects if p["id"] == uid), None)
        if not p:
            raise ValueError("Unknown disclosure.")
        item = {
            k: p[k]
            for k in (
                "id",
                "name",
                "desc",
                "date",
                "mrr",
                "url",
                "growth",
                "growthBasis",
                "tags",
            )
        }
        inputs = validate_assumptions(state.get("companyAssumptions", {}).get(uid, a))
        item["inputs"] = inputs
        cases = {}
        for tag, delta in [
            ("down", -inputs["band"]),
            ("base", 0),
            ("up", inputs["band"]),
        ]:
            rev = p["mrr"]
            total = 0
            rows = []
            rate = max(-99, inputs["g"] + delta)
            for month in range(1, 4):
                rev *= 1 + rate / 100
                cash = rev * (1 - inputs["c"] / 100) - inputs["f"] - inputs["w"]
                total += cash
                rows.append(dict(month=month, rev=rev, cash=cash, total=total))
            cases[tag] = dict(months=rows, rate=rate, rev=rev, total=total)
        item["stages"] = cases
        item["round"] = bool(p.get("round"))
        item["sample"] = bool(p.get("sample"))
        item["reviewed"] = any(n["id"] == uid for n in state.get("notes", []))
        item["intent"] = any(n["name"] == p["name"] for n in state.get("intents", []))
        item["activityLabel"] = (positions or {}).get(uid) or (
            "Interest recorded"
            if item["intent"]
            else "Manager reviewed"
            if item["reviewed"]
            else "Twin shortlist"
        )
        item["evidenceSummary"] = p.get("evidenceSummary", "")
        item["revenueBasis"] = p.get("revenueBasis", "")
        item["managerNote"] = (
            str(state.get("lpNotes", {}).get(uid, ""))[:600]
            if selection.get("notes") is True
            else ""
        )
        item["question"] = (
            next(
                (
                    b["diligence_question"]
                    for b in state.get("analysis", {}).get("briefs", [])
                    if b["project_id"] == uid
                ),
                "Which contract or collection record would substantiate recurring revenue?",
            )
            if selection.get("mandate") is True
            else p.get(
                "publicQuestion",
                "Which customer receipts and delivery costs substantiate the modeled operating cash?",
            )
        )
        items.append(item)
    return dict(
        asof=datetime.now(timezone.utc).date().isoformat(),
        manager=profile["name"]
        if selection.get("manager") is True
        else "Investment team",
        mandate=profile["focus"] if selection.get("mandate") is True else "",
        activity=dict(
            reviews=len(state.get("notes", [])), interests=len(state.get("intents", []))
        ),
        assume=a,
        items=items,
    )
