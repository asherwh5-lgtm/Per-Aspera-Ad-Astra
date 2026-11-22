"""Core rules: state, the build track, choices and the view model for the UI.

How it plays
------------
* Every card earns Thrust. Thrust pours into the current step of the build
  track; when a step fills, the next begins automatically.
* Some steps are forks: the track pauses (Thrust is banked) until the player
  picks one of two options.
* Every few days a one-line dilemma offers Thrust now or a permanent boost.

The state is a plain JSON-serialisable dict, stored in Anki's collection
config so it syncs.
"""

import math
from typing import Any, Dict, List, Optional

from .content import Content

STATE_VERSION = 2
DOCTRINES = ("iron", "reason", "concord")

BASE_YIELD = 1.0            # Thrust per card before multipliers
GOAL_BONUS_FACTOR = 0.25    # daily goal bonus = goal x this x (1 + goal_mult)
STREAK_STEP = 0.01          # +1% per streak day...
STREAK_CAP_DAYS = 30        # ...counting up to this many days (+ bonuses)
DILEMMA_EVERY = 3           # days between dilemmas
ERA_SCALE = {1: 1, 2: 1.5, 3: 2, 4: 2.5, 5: 3, 6: 4, 7: 4}
LOG_CAP = 40

CREEDS = {
    "iron": {"name": "Iron", "motto": "Strength carries us up.", "perk": "Conquests cost 10% less."},
    "reason": {"name": "Reason", "motto": "Knowledge carries us up.", "perk": "Builds cost 10% less."},
    "concord": {"name": "Concord", "motto": "Together we rise.", "perk": "+8% Thrust from every card."},
}
CREED_DISCOUNT = 0.10
CONCORD_BOOST = 0.08
TITLES = {"iron": "Iron Marshal", "reason": "First Rationalist", "concord": "High Chancellor", None: "Founder"}
ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII"]


# --------------------------------------------------------------------------- state

def new_state(today: int) -> Dict[str, Any]:
    return {
        "version": STATE_VERSION,
        "created_day": today,
        "team_name": None,
        "creed": None,
        "credited": {},          # str(anki_day) -> reviews already paid out
        "goal_paid": [],
        "best_streak": 0,
        "lifetime_reviews": 0,
        "step": 0,               # index into the track
        "progress": 0.0,         # Thrust in the current step
        "reserve": 0.0,          # Thrust banked while a fork waits (or after the end)
        "choices": {},           # step_id -> option index
        "done": [],
        "skipped": [],
        "boost": 0.0,            # permanent +% Thrust
        "streak_cap": 0,         # extra streak days that count
        "goal_mult": 0.0,        # extra daily goal bonus
        "rivals": {},            # rival_id -> {"beaten": bool}
        "orbit_day": None,
        "dominion_day": None,
        "stars_day": None,
        "doctrine": {d: 0 for d in DOCTRINES},
        "dilemma": None,         # {"id", "day"}
        "last_dilemma_day": None,
        "dilemmas_seen": [],
        "log": [],
    }


def migrate(state: Optional[Dict[str, Any]], today: int) -> Dict[str, Any]:
    """Fill in missing keys. Saves from version 1 keep their team and review
    history but restart the (redesigned) build track."""
    fresh = new_state(today)
    if not isinstance(state, dict):
        return fresh
    if state.get("version", 1) < 2:
        for k in ("created_day", "team_name", "creed", "credited", "goal_paid", "best_streak", "lifetime_reviews"):
            if k in state:
                fresh[k] = state[k]
        if fresh["creed"] in fresh["doctrine"]:
            fresh["doctrine"][fresh["creed"]] = 2
        return fresh
    for k, v in fresh.items():
        state.setdefault(k, v)
    for d in DOCTRINES:
        state["doctrine"].setdefault(d, 0)
    return state


def log(state: Dict[str, Any], day: int, text: str, kind: str = "info") -> None:
    state["log"].insert(0, {"day": day, "text": text, "kind": kind})
    del state["log"][LOG_CAP:]


# --------------------------------------------------------------------------- track helpers

def current_step(state: Dict[str, Any], C: Content) -> Optional[Dict[str, Any]]:
    i = state["step"]
    return C.steps[i] if i < len(C.steps) else None


def current_era(state: Dict[str, Any], C: Content) -> int:
    st = current_step(state, C)
    return st["era"] if st else C.eras[-1]["era"]


def chosen_option(state: Dict[str, Any], step: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    idx = state["choices"].get(step["id"])
    if idx is None or "options" not in step:
        return None
    return step["options"][idx]


def needs_choice(state: Dict[str, Any], step: Dict[str, Any]) -> bool:
    return "options" in step and step["id"] not in state["choices"]


def step_cost(state: Dict[str, Any], step: Dict[str, Any]) -> float:
    cost = float(step["cost"])
    opt = chosen_option(state, step)
    if opt:
        cost *= opt.get("effect", {}).get("cost_mult", 1.0)
    creed = state.get("creed")
    if creed == "iron" and step["kind"] in ("world", "star", "rival"):
        cost *= 1 - CREED_DISCOUNT
    elif creed == "reason" and step["kind"] == "build":
        cost *= 1 - CREED_DISCOUNT
    return cost


def multiplier(state: Dict[str, Any]) -> float:
    m = 1.0 + state["boost"]
    if state.get("creed") == "concord":
        m += CONCORD_BOOST
    return m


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


def streak_mult(state: Dict[str, Any], n: int) -> float:
    return 1.0 + STREAK_STEP * min(n, STREAK_CAP_DAYS + state["streak_cap"])


def _rival_beaten(state: Dict[str, Any], rival_id: str) -> bool:
    return bool(state["rivals"].get(rival_id, {}).get("beaten"))


def _advance(state: Dict[str, Any], C: Content) -> None:
    state["step"] += 1
    state["progress"] = 0.0
    while True:
        st = current_step(state, C)
        if st and st["kind"] == "rival" and _rival_beaten(state, st["rival"]):
            state["skipped"].append(st["id"])
            state["step"] += 1
            continue
        break


def _complete(state: Dict[str, Any], C: Content, st: Dict[str, Any], today: int) -> None:
    state["done"].append(st["id"])
    era_before = st["era"]
    opt = chosen_option(state, st)
    eff = opt.get("effect", {}) if opt else {}
    state["boost"] += st.get("boost", 0.0) + eff.get("boost", 0.0)
    state["streak_cap"] += int(eff.get("streak_cap", 0))
    state["goal_mult"] += eff.get("goal_mult", 0.0)
    name = st["name"] if not opt else f"{st['name']}: {opt['label']}"
    if st["kind"] == "rival":
        state["boost"] += C.rival_boost
    log(state, today, f"Completed: {name}.", "build" if st["kind"] == "build" else "world")

    ms = st.get("milestone")
    if ms == "orbit":
        state["orbit_day"] = today
        elapsed = today - state["created_day"]
        beaten = []
        for r in C.rivals:
            b = elapsed < r["orbit_days"]
            state["rivals"][r["id"]] = {"beaten": b}
            if b:
                beaten.append(r["name"])
                state["boost"] += C.rival_boost
        if len(beaten) == len(C.rivals):
            log(state, today, "Orbit! You got there first. Every rival team joins you.", "milestone")
        elif beaten:
            log(state, today, f"Orbit! {', '.join(beaten)} join you. The others must be brought in.", "milestone")
        else:
            log(state, today, "Orbit, but every rival got there first. They must be brought in.", "milestone")
    elif ms == "dominion":
        state["dominion_day"] = today
        log(state, today, "Dominion of Sol. Every world from Mercury to Pluto is yours.", "milestone")
    elif ms == "stars":
        state["stars_day"] = today
        log(state, today, "The Near Stars are yours. Humanity has many suns now.", "milestone")

    _advance(state, C)
    nxt = current_step(state, C)
    if nxt and nxt["era"] > era_before:
        e = C.era_by_id[nxt["era"]]
        log(state, today, f"Era {ROMAN[nxt['era']]}: {e['name']}.", "era")


def pour(state: Dict[str, Any], C: Content, amount: float, today: int) -> List[str]:
    """Add Thrust to the track. Returns ids of steps completed."""
    completed: List[str] = []
    if not state["team_name"]:
        state["reserve"] += amount
        return completed
    while amount > 1e-9:
        st = current_step(state, C)
        if st is None or needs_choice(state, st):
            state["reserve"] += amount
            break
        need = step_cost(state, st) - state["progress"]
        if amount + 1e-9 >= need:
            amount -= max(need, 0.0)
            _complete(state, C, st, today)
            completed.append(st["id"])
        else:
            state["progress"] += amount
            amount = 0.0
    return completed


# --------------------------------------------------------------------------- reviews

def credit_reviews(state: Dict[str, Any], C: Content, counts: Dict[int, int], today: int,
                   config: Dict[str, Any]) -> Dict[str, Any]:
    """Pay out Thrust for reviews not yet credited. Safe to call repeatedly."""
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

    summary = {"reviews": 0, "thrust": 0.0, "goal_bonus": False, "completed": [], "streak": 0}
    n_streak = streak(state, today, smin)
    summary["streak"] = n_streak
    if not new_by_day:
        return summary

    per_card = BASE_YIELD * multiplier(state) * streak_mult(state, n_streak)
    total_new = sum(new_by_day.values())
    gain = total_new * per_card
    for day in sorted(new_by_day):
        if state["credited"][str(day)] >= goal and day not in state["goal_paid"]:
            state["goal_paid"].append(day)
            gain += goal * GOAL_BONUS_FACTOR * (1 + state["goal_mult"]) * per_card
            summary["goal_bonus"] = True
    state["goal_paid"] = state["goal_paid"][-60:]

    state["lifetime_reviews"] += total_new
    state["best_streak"] = max(state["best_streak"], n_streak)
    summary["reviews"] = total_new
    summary["thrust"] = gain
    summary["completed"] = pour(state, C, gain, today)
    maybe_new_dilemma(state, C, today)
    return summary


# --------------------------------------------------------------------------- dilemmas

def maybe_new_dilemma(state: Dict[str, Any], C: Content, today: int) -> None:
    if state["dilemma"] or not state["team_name"] or current_step(state, C) is None:
        return
    if state["credited"].get(str(today), 0) <= 0:
        return
    last = state["last_dilemma_day"]
    if last is not None and today - last < DILEMMA_EVERY:
        return
    era = current_era(state, C)
    seen = set(state["dilemmas_seen"])
    pool = [d for d in C.dilemmas if d["era"] == era and d["id"] not in seen]
    if not pool:
        pool = [d for d in C.dilemmas if d["era"] == era - 1 and d["id"] not in seen]
    if not pool:  # all used up: start this era's set again, avoiding an immediate repeat
        here = [d for d in C.dilemmas if d["era"] <= era]
        top = max((d["era"] for d in here), default=0)
        here = [d for d in here if d["era"] == top]
        prev = state["dilemmas_seen"][-1] if state["dilemmas_seen"] else None
        state["dilemmas_seen"] = [i for i in state["dilemmas_seen"] if i not in {d["id"] for d in here}]
        pool = [d for d in here if d["id"] != prev] or here
    if not pool:
        return
    d = pool[today % len(pool)]
    state["dilemma"] = {"id": d["id"], "day": today}
    state["last_dilemma_day"] = today


def _dilemma_thrust(units: float, era: int) -> float:
    return units * 100 * ERA_SCALE.get(era, 1)


# --------------------------------------------------------------------------- actions

class ActionError(Exception):
    pass


def apply_action(state: Dict[str, Any], C: Content, action: Dict[str, Any], today: int) -> str:
    kind = action.get("type")
    if kind == "found":
        return _found(state, C, action, today)
    if not state["team_name"]:
        raise ActionError("Found your team first.")
    if kind == "choose":
        return _choose(state, C, int(action["option"]), today)
    if kind == "dilemma":
        return _resolve_dilemma(state, C, int(action["option"]), today)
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
    if state["last_dilemma_day"] is None:
        state["last_dilemma_day"] = today - (DILEMMA_EVERY - 1)  # first dilemma tomorrow
    log(state, today, f"{name} is founded. {CREEDS[creed]['motto']}", "milestone")
    banked, state["reserve"] = state["reserve"], 0.0
    pour(state, C, banked, today)
    return f"{name} is founded."


def _choose(state, C, idx, today) -> str:
    st = current_step(state, C)
    if not st or not needs_choice(state, st):
        raise ActionError("Nothing to choose right now.")
    if idx < 0 or idx >= len(st["options"]):
        raise ActionError("Unknown option.")
    opt = st["options"][idx]
    state["choices"][st["id"]] = idx
    if opt.get("doctrine") in state["doctrine"]:
        state["doctrine"][opt["doctrine"]] += 1
    banked, state["reserve"] = state["reserve"], 0.0
    pour(state, C, banked, today)
    return f"{opt['label']}."


def _resolve_dilemma(state, C, idx, today) -> str:
    if not state["dilemma"]:
        raise ActionError("No dilemma waiting.")
    d = C.dilemma_by_id.get(state["dilemma"]["id"])
    state["dilemma"] = None
    if not d:
        raise ActionError("That moment has passed.")
    if idx < 0 or idx >= len(d["options"]):
        raise ActionError("Unknown option.")
    opt = d["options"][idx]
    eff = opt.get("effect", {})
    if opt.get("doctrine") in state["doctrine"]:
        state["doctrine"][opt["doctrine"]] += 1
    state["boost"] += eff.get("boost", 0.0)
    state["dilemmas_seen"].append(d["id"])
    log(state, today, f"{d['text']} {opt['label']}.", "event")
    if eff.get("thrust"):
        pour(state, C, _dilemma_thrust(eff["thrust"], current_era(state, C)), today)
    return f"{opt['label']}."


# --------------------------------------------------------------------------- view model

def effect_text(effect: Dict[str, float], era: int = 1) -> str:
    bits = []
    if effect.get("cost_mult"):
        bits.append(f"{round((1 - effect['cost_mult']) * 100)}% cheaper")
    if effect.get("boost"):
        bits.append(f"+{round(effect['boost'] * 100)}% Thrust for good")
    if effect.get("streak_cap"):
        bits.append(f"streak bonus cap +{int(effect['streak_cap'])}%")
    if effect.get("goal_mult"):
        bits.append(f"daily goal bonus +{round(effect['goal_mult'] * 100)}%")
    if effect.get("thrust"):
        bits.append(f"+{int(_dilemma_thrust(effect['thrust'], era))} Thrust now")
    return ", ".join(bits)


def _status(state: Dict[str, Any], C: Content, step: Dict[str, Any]) -> str:
    sid = step["id"]
    if sid in state["done"]:
        return "done"
    if sid in state["skipped"]:
        return "skipped"
    cur = current_step(state, C)
    if cur and cur["id"] == sid:
        return "current"
    return "future"


def view_model(state: Dict[str, Any], C: Content, today: int, config: Dict[str, Any]) -> Dict[str, Any]:
    era = current_era(state, C)
    era_info = C.era_by_id[era]
    finished = current_step(state, C) is None
    if finished:
        era_info = C.era_by_id[C.eras[-1]["era"]]
    smin = int(config.get("streak_min_reviews", 10))
    goal = int(config.get("daily_goal", 100))
    n_streak = streak(state, today, smin)
    per_card = BASE_YIELD * multiplier(state) * streak_mult(state, n_streak)

    top = max(state["doctrine"].values())
    leaders = [d for d, v in state["doctrine"].items() if v == top and v > 0]
    title = TITLES[leaders[0] if len(leaders) == 1 else None]

    cur = current_step(state, C)
    current = None
    if cur:
        opt = chosen_option(state, cur)
        cost = step_cost(state, cur)
        left = max(0.0, cost - state["progress"])
        current = {
            "id": cur["id"], "name": cur["name"], "kind": cur["kind"],
            "line": opt["line"] if opt else cur.get("line", ""),
            "chosen": opt["label"] if opt else None,
            "cost": int(round(cost)), "progress": int(state["progress"]),
            "frac": min(1.0, state["progress"] / cost) if cost else 1.0,
            "cards_left": int(math.ceil(left / per_card)) if per_card else 0,
            "choosing": needs_choice(state, cur),
            "prompt": cur.get("prompt"),
            "options": [{"label": o["label"], "line": o["line"], "effect": effect_text(o.get("effect", {})),
                         "doctrine": o.get("doctrine")} for o in cur.get("options", [])],
        }

    upcoming = []
    for st in C.steps[state["step"] + 1:]:
        if st["kind"] == "rival" and state["orbit_day"] is not None and _rival_beaten(state, st["rival"]):
            continue
        if st["kind"] == "rival" and state["orbit_day"] is None:
            continue  # only known once the race is decided
        upcoming.append(st["name"] + (" (choice)" if "options" in st else ""))
        if len(upcoming) == 3:
            break

    board = era_info["board"]
    group = [s for s in C.steps if C.era_by_id[s["era"]]["board"] == board]
    board_steps = []
    for s in group:
        opt = chosen_option(state, s)
        status = _status(state, C, s)
        board_steps.append({
            "id": s["id"], "name": s["name"], "status": status, "era": s["era"],
            "part": (opt or {}).get("part") or s.get("part"),
            "world": s.get("world"), "star": s.get("star"), "kind": s["kind"],
            "frac": current["frac"] if (current and status == "current") else (1.0 if status == "done" else 0.0),
        })

    world_status, star_status = {}, {}
    for s in C.steps:
        if s.get("world"):
            world_status[s["world"]] = _status(state, C, s)
        if s.get("star"):
            star_status[s["star"]] = _status(state, C, s)

    elapsed = today - state["created_day"]
    era1 = [s for s in C.steps if s["era"] == 1]
    era1_total = sum(step_cost(state, s) for s in era1)
    era1_done = sum(step_cost(state, s) for s in era1 if s["id"] in state["done"])
    if cur and cur["era"] == 1:
        era1_done += state["progress"]
    rivals = [{
        "id": r["id"], "name": r["name"],
        "progress": min(1.0, max(0.0, elapsed / r["orbit_days"])),
        "days_left": max(0, r["orbit_days"] - elapsed),
        "beaten": state["rivals"].get(r["id"], {}).get("beaten"),
    } for r in C.rivals]

    dilemma = None
    if state["dilemma"]:
        d = C.dilemma_by_id.get(state["dilemma"]["id"])
        if d:
            dilemma = {"text": d["text"], "options": [
                {"label": o["label"], "effect": effect_text(o.get("effect", {}), era)} for o in d["options"]]}

    era_steps = [s for s in C.steps if s["era"] == era and s["id"] not in state["skipped"]]
    return {
        "founded": bool(state["team_name"]),
        "team_name": state["team_name"],
        "creed": state["creed"],
        "creeds": CREEDS,
        "title": title,
        "era": {"id": era, "roman": ROMAN[era] if era < len(ROMAN) else str(era), "name": era_info["name"],
                "line": era_info["line"], "board": board,
                "done": sum(1 for s in era_steps if s["id"] in state["done"]), "total": len(era_steps)},
        "per_card": round(per_card, 2),
        "streak": n_streak,
        "streak_bonus": round((streak_mult(state, n_streak) - 1) * 100),
        "best_streak": max(state["best_streak"], n_streak),
        "today": {"reviews": state["credited"].get(str(today), 0), "goal": goal,
                  "goal_met": today in state["goal_paid"]},
        "lifetime_reviews": state["lifetime_reviews"],
        "reserve": int(state["reserve"]),
        "current": current,
        "upcoming": upcoming,
        "board": {"kind": board, "steps": board_steps, "worlds": world_status, "stars": star_status,
                  "rivals": rivals, "my_progress": min(1.0, era1_done / era1_total) if era1_total else 1.0,
                  "orbit_reached": state["orbit_day"] is not None},
        "bodies": C.bodies,
        "world_pos": C.worlds,
        "star_pos": C.stars,
        "dilemma": dilemma,
        "doctrine": state["doctrine"],
        "log": state["log"][:6],
        "dominion": state["dominion_day"] is not None,
        "finished": finished,
    }
