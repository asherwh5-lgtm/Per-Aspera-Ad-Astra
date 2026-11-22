"""Core rules: state, economy, actions and the view model sent to the UI.

The state is a plain JSON-serialisable dict so it can be stored in Anki's
collection config (which syncs between devices) and inspected easily.
"""

import math
from typing import Any, Dict, List, Optional, Tuple

from .content import Content

STATE_VERSION = 1
RES = ("fuel", "alloys", "research")
DOCTRINES = ("iron", "reason", "concord")

# Base yield per review card, for each resource.
BASE_YIELD = 1.0
# Daily goal bonus = goal x this, for each resource (multipliers apply).
GOAL_BONUS_FACTOR = 0.25
# Streak: +1% per consecutive day, capped.
STREAK_STEP = 0.01
STREAK_CAP_DAYS = 30
# Doctrine: each point gives +2% to its resource (max 10 points count).
DOCTRINE_STEP = 0.02
DOCTRINE_CAP = 10
DOCTRINE_RESOURCE = {"iron": "alloys", "reason": "research", "concord": "fuel"}
# Event cost/gain units are multiplied by 100 x this, so events stay relevant.
ERA_SCALE = {1: 1, 2: 1.5, 3: 2, 4: 2.5, 5: 3, 6: 3}
# Rivals: cheaper to absorb if you beat them to orbit.
RIVAL_BEATEN_MULT = 0.7
RIVAL_LOST_MULT = 1.4
LOG_CAP = 60

APPROACHES = {
    "iron": {"cost_mult": 0.90, "split": {"fuel": 0.30, "alloys": 0.50, "research": 0.20}, "yield": 0.80},
    "reason": {"cost_mult": 0.95, "split": {"fuel": 0.30, "alloys": 0.30, "research": 0.40}, "yield": 1.00},
    "concord": {"cost_mult": 1.15, "split": {"fuel": 0.34, "alloys": 0.33, "research": 0.33}, "yield": 1.25},
}

APPROACH_TEXT = {
    "held": {
        "iron": ("Siege", "Blockade and storm it. Cheapest, but a conquered people produce less (80% yield)."),
        "reason": ("Outthink", "Win with better technology and intelligence. Research-heavy, full yield."),
        "concord": ("Treaty", "Negotiate their entry as equals. Costs more, but willing worlds produce 125%."),
    },
    "open": {
        "iron": ("Rapid landing", "Land fast and take what you can. Cheapest, 80% yield."),
        "reason": ("Survey first", "Map everything before you build. Research-heavy, full yield."),
        "concord": ("Settler charter", "Found it with free settlers. Costs more, 125% yield."),
    },
    "rival": {
        "iron": ("Hostile takeover", "Take them over. Cheapest, but half their talent walks out (80% perk)."),
        "reason": ("Joint venture", "Combine your research programmes. Research-heavy, full perk."),
        "concord": ("Merger of equals", "Give their leaders real power. Costs more, 125% perk."),
    },
}

CREEDS = {
    "iron": {"name": "Iron", "motto": "Strength carries us up.",
             "desc": "Discipline, force and will. Cheaper conquests, stronger alloys."},
    "reason": {"name": "Reason", "motto": "Knowledge carries us up.",
               "desc": "Science and precision. Faster research, smarter solutions."},
    "concord": {"name": "Concord", "motto": "Together we rise.",
                "desc": "Unity and consent. Better treaties, more fuel, loyal worlds."},
}

TITLES = {"iron": "Iron Marshal", "reason": "First Rationalist", "concord": "High Chancellor", None: "Founder"}


# --------------------------------------------------------------------------- state

def new_state(today: int) -> Dict[str, Any]:
    return {
        "version": STATE_VERSION,
        "created_day": today,
        "team_name": None,
        "creed": None,
        "resources": {r: 0.0 for r in RES},
        "credited": {},          # str(anki_day) -> reviews already paid out
        "goal_paid": [],         # anki days whose daily-goal bonus was paid
        "best_streak": 0,
        "built": [],
        "worlds": {},            # world_id -> {"approach": ..., "day": ...}
        "rivals": {},            # rival_id -> {"beaten": bool, "absorbed": approach|None}
        "orbit_day": None,
        "complete_day": None,
        "doctrine": {d: 0 for d in DOCTRINES},
        "perm": {r: 0.0 for r in RES + ("all",)},
        "event": None,           # {"id": ..., "day": ...}
        "last_event_day": None,
        "events_seen": [],
        "log": [],
        "lifetime_reviews": 0,
    }


def migrate(state: Optional[Dict[str, Any]], today: int) -> Dict[str, Any]:
    """Fill in any missing keys so older saves keep working."""
    fresh = new_state(today)
    if not isinstance(state, dict):
        return fresh
    for k, v in fresh.items():
        if k not in state:
            state[k] = v
    for r in RES:
        state["resources"].setdefault(r, 0.0)
    for d in DOCTRINES:
        state["doctrine"].setdefault(d, 0)
    for r in RES + ("all",):
        state["perm"].setdefault(r, 0.0)
    state["version"] = STATE_VERSION
    return state


def log(state: Dict[str, Any], day: int, text: str, kind: str = "info") -> None:
    state["log"].insert(0, {"day": day, "text": text, "kind": kind})
    del state["log"][LOG_CAP:]


# --------------------------------------------------------------------------- helpers

def _requirement_met(state: Dict[str, Any], req: str) -> bool:
    if req.startswith("w:"):
        return req[2:] in state["worlds"]
    return req in state["built"]


def _req_name(C: Content, req: str) -> str:
    if req.startswith("w:"):
        return C.world_by_id[req[2:]]["name"]
    return C.project_by_id[req]["name"]


def _add_effects(target: Dict[str, float], effects: Dict[str, float], factor: float = 1.0) -> None:
    for k, v in effects.items():
        target[k] = target.get(k, 0.0) + v * factor


def multipliers(state: Dict[str, Any], C: Content) -> Dict[str, float]:
    """Production multiplier per resource (before the streak bonus)."""
    bonus: Dict[str, float] = {r: 0.0 for r in RES + ("all",)}
    for pid in state["built"]:
        p = C.project_by_id.get(pid)
        if p:
            _add_effects(bonus, p.get("effects", {}))
    for wid, info in state["worlds"].items():
        w = C.world_by_id.get(wid)
        if w:
            _add_effects(bonus, w.get("yields", {}), APPROACHES[info["approach"]]["yield"])
    for rid, info in state["rivals"].items():
        r = C.rival_by_id.get(rid)
        if r and info.get("absorbed"):
            _add_effects(bonus, r.get("perk", {}), APPROACHES[info["absorbed"]]["yield"])
    _add_effects(bonus, state["perm"])
    for d, res in DOCTRINE_RESOURCE.items():
        bonus[res] += DOCTRINE_STEP * min(state["doctrine"].get(d, 0), DOCTRINE_CAP)
    return {r: 1.0 + bonus[r] + bonus["all"] for r in RES}


def streak(state: Dict[str, Any], today: int, min_reviews: int) -> int:
    """Consecutive days with >= min_reviews, ending today (or yesterday if today isn't there yet)."""
    credited = state["credited"]
    day = today
    if credited.get(str(day), 0) < min_reviews:
        day -= 1
    n = 0
    while credited.get(str(day), 0) >= min_reviews:
        n += 1
        day -= 1
    return n


def streak_mult(n: int) -> float:
    return 1.0 + STREAK_STEP * min(n, STREAK_CAP_DAYS)


def era_items(C: Content, era: int) -> List[Tuple[str, str]]:
    items = [("project", p["id"]) for p in C.projects if p["era"] == era and not p.get("optional")]
    items += [("world", w["id"]) for w in C.worlds if w["era"] == era]
    if era == 1:
        items += [("rival", r["id"]) for r in C.rivals]
    return items


def _item_done(state: Dict[str, Any], kind: str, iid: str) -> bool:
    if kind == "project":
        return iid in state["built"]
    if kind == "world":
        return iid in state["worlds"]
    return bool(state["rivals"].get(iid, {}).get("absorbed"))


def current_era(state: Dict[str, Any], C: Content) -> int:
    for era in range(1, 6):
        if not all(_item_done(state, k, i) for k, i in era_items(C, era)):
            return era
    return 6


def _scaled(units: Dict[str, float], era: int) -> Dict[str, float]:
    s = 100 * ERA_SCALE.get(era, 1)
    return {k: v * s for k, v in units.items()}


def can_afford(state: Dict[str, Any], cost: Dict[str, float]) -> bool:
    return all(state["resources"].get(r, 0.0) + 1e-9 >= c for r, c in cost.items())


def _pay(state: Dict[str, Any], cost: Dict[str, float]) -> None:
    for r, c in cost.items():
        state["resources"][r] -= c


def approach_cost(state: Dict[str, Any], total: float, approach: str) -> Dict[str, int]:
    a = APPROACHES[approach]
    mult = a["cost_mult"]
    # Each point of the matching doctrine makes that approach 2% cheaper.
    mult *= 1 - DOCTRINE_STEP * min(state["doctrine"][approach], DOCTRINE_CAP)
    return {r: int(round(total * mult * a["split"][r] / 10.0) * 10) for r in RES}


def rival_total(state: Dict[str, Any], rival: Dict[str, Any]) -> float:
    beaten = state["rivals"].get(rival["id"], {}).get("beaten")
    return rival["cost_total"] * (RIVAL_BEATEN_MULT if beaten else RIVAL_LOST_MULT)


# --------------------------------------------------------------------------- reviews

def credit_reviews(state: Dict[str, Any], C: Content, counts: Dict[int, int], today: int,
                   config: Dict[str, Any]) -> Dict[str, Any]:
    """Pay out resources for reviews not yet credited. Safe to call repeatedly."""
    goal = int(config.get("daily_goal", 100))
    smin = int(config.get("streak_min_reviews", 10))
    start = state["created_day"]
    new_by_day: Dict[int, int] = {}
    for day, count in counts.items():
        if day < start or day > today:
            continue
        prev = state["credited"].get(str(day), 0)
        if count > prev:
            new_by_day[day] = count - prev
            state["credited"][str(day)] = count

    summary = {"reviews": 0, "gains": {r: 0.0 for r in RES}, "goal_bonus": False, "streak": 0}
    if not new_by_day:
        summary["streak"] = streak(state, today, smin)
        return summary

    n_streak = streak(state, today, smin)
    smult = streak_mult(n_streak)
    mults = multipliers(state, C)
    total_new = sum(new_by_day.values())
    for r in RES:
        g = total_new * BASE_YIELD * mults[r] * smult
        state["resources"][r] += g
        summary["gains"][r] += g

    for day in sorted(new_by_day):
        if state["credited"][str(day)] >= goal and day not in state["goal_paid"]:
            state["goal_paid"].append(day)
            for r in RES:
                g = goal * GOAL_BONUS_FACTOR * mults[r] * smult
                state["resources"][r] += g
                summary["gains"][r] += g
            summary["goal_bonus"] = True
            log(state, day, f"Daily goal of {goal} cards reached. Bonus shipment delivered.", "goal")
    state["goal_paid"] = state["goal_paid"][-60:]

    state["lifetime_reviews"] += total_new
    state["best_streak"] = max(state["best_streak"], n_streak)
    summary["reviews"] = total_new
    summary["streak"] = n_streak
    maybe_new_event(state, C, today)
    return summary


# --------------------------------------------------------------------------- events

def _event_eligible(state: Dict[str, Any], ev: Dict[str, Any], era: int) -> bool:
    return ev["era"] <= era and all(_requirement_met(state, r) for r in ev.get("requires", []))


def maybe_new_event(state: Dict[str, Any], C: Content, today: int) -> None:
    """One decision per Anki day, offered once you've studied that day."""
    if state["event"] or state["last_event_day"] == today or not state["team_name"]:
        return
    if state["credited"].get(str(today), 0) <= 0:
        return
    if state["complete_day"] is not None:
        return  # Act II will bring new decisions
    era = min(current_era(state, C), 5)
    eligible = [e for e in C.events if _event_eligible(state, e, era)]
    # Keep the story in step with you: only this era's and the previous era's events.
    recent = [e for e in eligible if e["era"] >= era - 1] or eligible
    pool = [e for e in recent if e["id"] not in state["events_seen"]]
    if not pool:
        last = state["events_seen"][-1] if state["events_seen"] else None
        state["events_seen"] = [i for i in state["events_seen"] if i not in {e["id"] for e in recent}]
        pool = [e for e in recent if e["id"] != last] or recent
    if not pool:
        return
    top = max(e["era"] for e in pool)
    pool = [e for e in pool if e["era"] == top]
    ev = pool[today % len(pool)]
    state["event"] = {"id": ev["id"], "day": today}
    state["last_event_day"] = today


# --------------------------------------------------------------------------- actions

class ActionError(Exception):
    pass


def apply_action(state: Dict[str, Any], C: Content, action: Dict[str, Any], today: int) -> str:
    kind = action.get("type")
    if kind == "found":
        return _found(state, C, action, today)
    if not state["team_name"]:
        raise ActionError("Found your team first.")
    if kind == "build":
        return _build(state, C, action["id"], today)
    if kind == "claim":
        return _claim(state, C, action["id"], action["approach"], today)
    if kind == "absorb":
        return _absorb(state, C, action["id"], action["approach"], today)
    if kind == "event":
        return _resolve_event(state, C, int(action["option"]), today)
    raise ActionError(f"Unknown action: {kind}")


def _found(state, C, action, today) -> str:
    if state["team_name"]:
        raise ActionError("Your team is already founded.")
    name = str(action.get("name", "")).strip()[:40]
    creed = action.get("creed")
    if not name:
        raise ActionError("Give your team a name.")
    if creed not in CREEDS:
        raise ActionError("Choose a creed.")
    state["team_name"] = name
    state["creed"] = creed
    state["doctrine"][creed] += 2
    log(state, today, f"{name} is founded under the creed of {CREEDS[creed]['name']}: “{CREEDS[creed]['motto']}”", "milestone")
    maybe_new_event(state, C, today)
    return f"{name} is founded."


def _project_status(state, C, p) -> Tuple[str, str]:
    if p["id"] in state["built"]:
        return "built", ""
    era = current_era(state, C)
    if p["era"] > era:
        return "future", f"Unlocks in Era {_roman(p['era'])}"
    missing = [_req_name(C, r) for r in p.get("requires", []) if not _requirement_met(state, r)]
    if missing:
        return "locked", "Requires " + ", ".join(missing)
    return "available", ""


def _build(state, C, pid, today) -> str:
    p = C.project_by_id.get(pid)
    if not p:
        raise ActionError("Unknown project.")
    status, why = _project_status(state, C, p)
    if status != "available":
        raise ActionError(why or "Already built.")
    if not can_afford(state, p["cost"]):
        raise ActionError("Not enough resources yet. Keep reviewing.")
    era_before = current_era(state, C)
    _pay(state, p["cost"])
    state["built"].append(pid)
    log(state, today, f"Completed: {p['name']}.", "build")
    if p.get("milestone") == "orbit":
        state["orbit_day"] = today
        elapsed = today - state["created_day"]
        beaten = []
        for r in C.rivals:
            b = elapsed < r["orbit_days"]
            state["rivals"].setdefault(r["id"], {})["beaten"] = b
            if b:
                beaten.append(r["name"])
        if len(beaten) == len(C.rivals):
            log(state, today, "Orbit! You were first. The other teams now come to you on your terms.", "milestone")
        else:
            log(state, today, f"Orbit reached. You beat {len(beaten)} of {len(C.rivals)} rival teams. "
                              "Those who got there first will cost more to bring in.", "milestone")
    if p.get("milestone") == "dominion":
        state["complete_day"] = today
        log(state, today, "DOMINION OF SOL. Every world from Mercury to Pluto flies your banner.", "milestone")
    _era_check(state, C, era_before, today)
    return f"{p['name']} completed."


def _claim(state, C, wid, approach, today) -> str:
    w = C.world_by_id.get(wid)
    if not w or approach not in APPROACHES:
        raise ActionError("Unknown world or approach.")
    if wid in state["worlds"]:
        raise ActionError("Already yours.")
    era = current_era(state, C)
    if w["era"] > era:
        raise ActionError(f"Out of reach until Era {_roman(w['era'])}.")
    missing = [_req_name(C, r) for r in w.get("requires", []) if not _requirement_met(state, r)]
    if missing:
        raise ActionError("Requires " + ", ".join(missing))
    cost = approach_cost(state, w["cost_total"], approach)
    if not can_afford(state, cost):
        raise ActionError("Not enough resources yet. Keep reviewing.")
    _pay(state, cost)
    state["worlds"][wid] = {"approach": approach, "day": today}
    state["doctrine"][approach] += 1
    kind = "held" if w.get("holder") else "open"
    label = APPROACH_TEXT[kind][approach][0]
    who = f" from the {w['holder']}" if w.get("holder") else ""
    log(state, today, f"{w['name']} taken{who} ({label}).", "world")
    _era_check(state, C, era, today)
    return f"{w['name']} is yours."


def _absorb(state, C, rid, approach, today) -> str:
    r = C.rival_by_id.get(rid)
    if not r or approach not in APPROACHES:
        raise ActionError("Unknown rival or approach.")
    if not state["orbit_day"] and state["orbit_day"] != 0:
        raise ActionError("Reach orbit first. Then the other teams will listen.")
    info = state["rivals"].setdefault(rid, {})
    if info.get("absorbed"):
        raise ActionError("Already part of your team.")
    cost = approach_cost(state, rival_total(state, r), approach)
    if not can_afford(state, cost):
        raise ActionError("Not enough resources yet. Keep reviewing.")
    era = current_era(state, C)
    _pay(state, cost)
    info["absorbed"] = approach
    state["doctrine"][approach] += 1
    log(state, today, f"{r['name']} joins you ({APPROACH_TEXT['rival'][approach][0]}).", "rival")
    _era_check(state, C, era, today)
    return f"{r['name']} absorbed."


def _resolve_event(state, C, idx, today) -> str:
    if not state["event"]:
        raise ActionError("No decision waiting.")
    ev = C.event_by_id.get(state["event"]["id"])
    if not ev:
        state["event"] = None
        raise ActionError("That decision has expired.")
    if idx < 0 or idx >= len(ev["options"]):
        raise ActionError("Unknown option.")
    opt = ev["options"][idx]
    era = min(current_era(state, C), 5)
    cost = _scaled(opt.get("cost", {}), era)
    if not can_afford(state, cost):
        raise ActionError("You can't afford that option yet.")
    _pay(state, cost)
    for r, v in _scaled(opt.get("gain", {}), era).items():
        state["resources"][r] += v
    for d, v in opt.get("doctrine", {}).items():
        state["doctrine"][d] += v
    for r, v in opt.get("perm", {}).items():
        state["perm"][r] = state["perm"].get(r, 0.0) + v
    state["events_seen"].append(ev["id"])
    state["event"] = None
    log(state, today, f"{ev['title']}: {opt['label']}.", "event")
    return "Decision made."


def _era_check(state, C, before: int, today: int) -> None:
    after = current_era(state, C)
    if after > before:
        e = C.era_by_id[after]
        log(state, today, f"A new era begins. Era {_roman(after)}: {e['name']}.", "era")


def _roman(n: int) -> str:
    return ["", "I", "II", "III", "IV", "V", "VI"][n] if 0 <= n <= 6 else str(n)


# --------------------------------------------------------------------------- view model

def _fmt_effects(effects: Dict[str, float], factor: float = 1.0) -> str:
    names = {"fuel": "fuel", "alloys": "alloys", "research": "research", "all": "all output"}
    parts = [f"+{round(v * factor * 100)}% {names.get(k, k)}" for k, v in effects.items() if v]
    return ", ".join(parts)


def _event_option_text(opt: Dict[str, Any], era: int) -> List[str]:
    bits: List[str] = []
    for r, v in _scaled(opt.get("cost", {}), era).items():
        bits.append(f"−{int(v)} {r}")
    for r, v in _scaled(opt.get("gain", {}), era).items():
        bits.append(f"+{int(v)} {r}")
    for r, v in opt.get("perm", {}).items():
        bits.append(f"+{round(v * 100)}% {r if r != 'all' else 'all output'} permanently")
    for d, v in opt.get("doctrine", {}).items():
        bits.append(f"+{v} {CREEDS[d]['name']}")
    return bits


def view_model(state: Dict[str, Any], C: Content, today: int, config: Dict[str, Any]) -> Dict[str, Any]:
    era = current_era(state, C)
    mults = multipliers(state, C)
    smin = int(config.get("streak_min_reviews", 10))
    n_streak = streak(state, today, smin)
    goal = int(config.get("daily_goal", 100))
    dominant = None
    top = max(state["doctrine"].values()) if state["doctrine"] else 0
    leaders = [d for d, v in state["doctrine"].items() if v == top and v > 0]
    if len(leaders) == 1:
        dominant = leaders[0]

    def approaches(kind: str, total: float) -> List[Dict[str, Any]]:
        out = []
        for key in ("iron", "reason", "concord"):
            label, desc = APPROACH_TEXT[kind][key]
            cost = approach_cost(state, total, key)
            out.append({"key": key, "label": label, "desc": desc, "cost": cost,
                        "affordable": can_afford(state, cost)})
        return out

    projects = []
    for p in C.projects:
        status, why = _project_status(state, C, p)
        projects.append({
            "id": p["id"], "name": p["name"], "desc": p["desc"], "era": p["era"],
            "cost": p["cost"], "status": status, "reason": why,
            "optional": bool(p.get("optional")), "milestone": p.get("milestone"),
            "effects": _fmt_effects(p.get("effects", {})),
            "affordable": can_afford(state, p["cost"]),
        })

    worlds = []
    for w in C.worlds:
        held = state["worlds"].get(w["id"])
        missing = [_req_name(C, r) for r in w.get("requires", []) if not _requirement_met(state, r)]
        if held:
            status, why = "held", ""
        elif w["era"] > era:
            status, why = "future", f"Out of reach until Era {_roman(w['era'])}"
        elif missing:
            status, why = "locked", "Requires " + ", ".join(missing)
        else:
            status, why = "available", ""
        worlds.append({
            "id": w["id"], "name": w["name"], "era": w["era"], "desc": w["desc"],
            "holder": w.get("holder"), "status": status, "reason": why,
            "approach": held["approach"] if held else None,
            "approach_label": APPROACH_TEXT["held" if w.get("holder") else "open"][held["approach"]][0] if held else None,
            "yields": _fmt_effects(w.get("yields", {}), APPROACHES[held["approach"]]["yield"] if held else 1.0),
            "orbit": w.get("orbit"), "angle": w.get("angle"), "size": w.get("size", 4),
            "parent": w.get("parent"), "moon_angle": w.get("moon_angle"),
            "approaches": approaches("held" if w.get("holder") else "open", w["cost_total"]) if status == "available" else [],
        })

    elapsed = today - state["created_day"]
    rivals = []
    for r in C.rivals:
        info = state["rivals"].get(r["id"], {})
        if info.get("absorbed"):
            status = "absorbed"
        elif state["orbit_day"] is not None:
            status = "available"
        else:
            status = "racing"
        rivals.append({
            "id": r["id"], "name": r["name"], "desc": r["desc"], "status": status,
            "progress": min(1.0, max(0.0, elapsed / r["orbit_days"])),
            "days_left": max(0, r["orbit_days"] - elapsed),
            "beaten": info.get("beaten"),
            "absorbed": info.get("absorbed"),
            "absorbed_label": APPROACH_TEXT["rival"][info["absorbed"]][0] if info.get("absorbed") else None,
            "perk": _fmt_effects(r["perk"], APPROACHES[info["absorbed"]]["yield"] if info.get("absorbed") else 1.0),
            "approaches": approaches("rival", rival_total(state, r)) if status == "available" else [],
        })

    # Your own race progress = share of non-optional Era I projects done.
    era1 = [p for p in C.projects if p["era"] == 1 and not p.get("optional")]
    my_progress = sum(1 for p in era1 if p["id"] in state["built"]) / max(1, len(era1))

    event = None
    if state["event"]:
        ev = C.event_by_id.get(state["event"]["id"])
        if ev:
            e_era = min(era, 5)
            event = {"id": ev["id"], "title": ev["title"], "text": ev["text"], "options": [
                {"label": o["label"], "effects": _event_option_text(o, e_era),
                 "affordable": can_afford(state, _scaled(o.get("cost", {}), e_era))}
                for o in ev["options"]]}

    items = era_items(C, min(era, 5))
    objectives = []
    for kind, iid in items:
        if _item_done(state, kind, iid):
            continue
        if kind == "project":
            name = C.project_by_id[iid]["name"]
        elif kind == "world":
            name = "Take " + C.world_by_id[iid]["name"]
        else:
            name = "Bring in " + C.rival_by_id[iid]["name"]
        objectives.append({"kind": kind, "id": iid, "name": name})

    era_info = C.era_by_id[era]
    return {
        "founded": bool(state["team_name"]),
        "team_name": state["team_name"],
        "creed": state["creed"],
        "creeds": CREEDS,
        "title": TITLES[dominant],
        "era": {"id": era, "roman": _roman(era), "name": era_info["name"], "subtitle": era_info["subtitle"],
                "location": era_info["location"], "blurb": era_info["blurb"],
                "done": len(items) - len(objectives) if era <= 5 else 0, "total": len(items) if era <= 5 else 0},
        "resources": {r: int(math.floor(state["resources"][r])) for r in RES},
        "mult": {r: round(mults[r] * streak_mult(n_streak), 2) for r in RES},
        "streak": n_streak,
        "best_streak": max(state["best_streak"], n_streak),
        "streak_bonus": round((streak_mult(n_streak) - 1) * 100),
        "today": {"reviews": state["credited"].get(str(today), 0), "goal": goal,
                  "goal_met": today in state["goal_paid"]},
        "lifetime_reviews": state["lifetime_reviews"],
        "doctrine": state["doctrine"],
        "objectives": objectives,
        "projects": projects,
        "worlds": worlds,
        "bodies": C.bodies,
        "rivals": rivals,
        "my_race_progress": my_progress,
        "orbit_reached": state["orbit_day"] is not None,
        "event": event,
        "log": state["log"][:25],
        "complete": state["complete_day"] is not None,
        "worlds_held": len(state["worlds"]),
        "worlds_total": len(C.worlds),
    }
