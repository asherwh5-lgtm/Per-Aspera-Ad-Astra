"""Pacing check: how many days to reach each era at a given daily review count.

Usage:  python tools/simulate.py 150
The simulated player buys whatever is affordable each day (cheapest first,
optional upgrades included) and picks the 'reason' approach for conquests.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from game import engine  # noqa: E402
from game.content import load_content  # noqa: E402

C = load_content()


def _total(cost):
    return sum(cost.values())


def simulate(reviews_per_day: int, approach: str = "reason", max_days: int = 1000, goal: int = 100,
             start: int = 10_000, name: str = "Sim", stop_on_complete: bool = True):
    cfg = {"daily_goal": goal, "streak_min_reviews": 10}
    s = engine.new_state(start)
    engine.apply_action(s, C, {"type": "found", "name": name, "creed": approach}, start)
    era_days = {1: 0}
    for d in range(start, start + max_days):
        engine.credit_reviews(s, C, {d: reviews_per_day}, d, cfg)
        while True:
            vm = engine.view_model(s, C, d, cfg)
            if vm["event"]:
                ev = C.event_by_id[s["event"]["id"]]
                opts = [i for i, o in enumerate(vm["event"]["options"]) if o["affordable"]]
                mine = [i for i in opts if approach in ev["options"][i].get("doctrine", {})]
                if opts:
                    engine.apply_action(s, C, {"type": "event", "option": (mine or opts)[0]}, d)
                else:
                    s["event"] = None
                continue
            choices = []
            for p in vm["projects"]:
                if p["status"] == "available" and p["affordable"]:
                    choices.append((_total(p["cost"]), {"type": "build", "id": p["id"]}))
            for w in vm["worlds"]:
                for a in w["approaches"]:
                    if a["key"] == approach and a["affordable"]:
                        choices.append((_total(a["cost"]), {"type": "claim", "id": w["id"], "approach": approach}))
            for r in vm["rivals"]:
                for a in r["approaches"]:
                    if a["key"] == approach and a["affordable"]:
                        choices.append((_total(a["cost"]), {"type": "absorb", "id": r["id"], "approach": approach}))
            if not choices:
                break
            choices.sort(key=lambda c: c[0])
            engine.apply_action(s, C, choices[0][1], d)
        era = engine.current_era(s, C)
        for e in range(2, era + 1):
            era_days.setdefault(e, d - start + 1)
        if s["complete_day"] is not None and stop_on_complete:
            return era_days, s["complete_day"] - start + 1, s
    return era_days, (s["complete_day"] - start + 1) if s["complete_day"] is not None else None, s


if __name__ == "__main__":
    for n in [int(a) for a in sys.argv[1:]] or [50, 100, 150, 200]:
        eras, done, s = simulate(n)
        print(f"{n:>4} reviews/day -> era start days {eras}; Dominion of Sol on day {done}; "
              f"final multipliers {engine.multipliers(s, C)}")
