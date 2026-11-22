"""Pacing check: days to each era at a given number of reviews per day.

Usage:  python tools/simulate.py 100 150 200
The simulated player picks options matching one doctrine where it can
(default: whichever is listed first).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from game import engine  # noqa: E402
from game.content import load_content  # noqa: E402

C = load_content()


def _pick(options, style):
    for i, o in enumerate(options):
        if o.get("doctrine") == style:
            return i
    return 0


def simulate(reviews_per_day: int, style: str = "iron", max_days: int = 1000, goal: int = 100,
             start: int = 10_000, name: str = "Sim", stop_at: str = "dominion"):
    """Returns (era_start_days, days_to_stop_milestone or None, state)."""
    cfg = {"daily_goal": goal, "streak_min_reviews": 10}
    s = engine.new_state(start)
    engine.apply_action(s, C, {"type": "found", "name": name, "creed": style}, start)
    era_days = {1: 1}
    for d in range(start, start + max_days):
        engine.credit_reviews(s, C, {d: reviews_per_day}, d, cfg)
        for _ in range(20):
            st = engine.current_step(s, C)
            if s["dilemma"]:
                dl = C.dilemma_by_id[s["dilemma"]["id"]]
                engine.apply_action(s, C, {"type": "dilemma", "option": _pick(dl["options"], style)}, d)
            elif st and engine.needs_choice(s, st):
                engine.apply_action(s, C, {"type": "choose", "option": _pick(st["options"], style)}, d)
            else:
                break
        era_days.setdefault(engine.current_era(s, C), d - start + 1)
        hit = s["dominion_day"] if stop_at == "dominion" else s["stars_day"]
        if hit is not None:
            return era_days, hit - start + 1, s
    return era_days, None, s


if __name__ == "__main__":
    for n in [int(a) for a in sys.argv[1:]] or [50, 100, 150, 200]:
        for style in engine.DOCTRINES:
            eras, dom, _ = simulate(n, style)
            _, stars, s = simulate(n, style, stop_at="stars")
            print(f"{n:>4}/day {style:<8} eras {eras} -> Dominion of Sol day {dom}, Near Stars day {stars}, "
                  f"x{engine.multiplier(s):.2f}")
