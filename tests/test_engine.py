import pytest

from game import engine
from game.content import load_content
from game.ledger import counts_from_rows

C = load_content()
CFG = {"daily_goal": 100, "streak_min_reviews": 10}


def founded(today=1000):
    s = engine.new_state(today)
    engine.apply_action(s, C, {"type": "found", "name": "Ad Astra Works", "creed": "reason"}, today)
    return s


def test_content_references_are_valid():
    ids = set(C.project_by_id) | {"w:" + w for w in C.world_by_id}
    for item in C.projects + C.worlds + C.events:
        for req in item.get("requires", []):
            assert req in ids, (item["id"], req)
    for w in C.worlds:
        if w.get("parent"):
            assert w["parent"] in {b["id"] for b in C.bodies}


def test_counts_from_rows():
    assert counts_from_rows([(0, 5), (1, 7), (-1, 3)], today=50) == {50: 5, 49: 7}


def test_reviews_never_double_counted():
    s = founded()
    a = engine.credit_reviews(s, C, {1000: 40}, 1000, CFG)
    b = engine.credit_reviews(s, C, {1000: 40}, 1000, CFG)
    assert a["reviews"] == 40 and b["reviews"] == 0


def test_late_phone_sync_for_earlier_day_is_credited():
    s = founded(1000)
    engine.credit_reviews(s, C, {1000: 30, 1001: 20}, 1001, CFG)
    # Phone reviews from day 1000 sync in later.
    r = engine.credit_reviews(s, C, {1000: 55, 1001: 20}, 1001, CFG)
    assert r["reviews"] == 25


def test_reviews_before_game_start_ignored():
    s = founded(1000)
    r = engine.credit_reviews(s, C, {990: 100, 1000: 10}, 1000, CFG)
    assert r["reviews"] == 10


def test_daily_goal_bonus_paid_once():
    s = founded()
    engine.credit_reviews(s, C, {1000: 99}, 1000, CFG)
    before = s["resources"]["fuel"]
    r = engine.credit_reviews(s, C, {1000: 100}, 1000, CFG)
    assert r["goal_bonus"] and s["resources"]["fuel"] - before > 20
    r2 = engine.credit_reviews(s, C, {1000: 150}, 1000, CFG)
    assert not r2["goal_bonus"]


def test_streak():
    s = founded(1000)
    for d in range(1000, 1005):
        engine.credit_reviews(s, C, {d: 20}, d, CFG)
    assert engine.streak(s, 1004, 10) == 5
    assert engine.streak(s, 1005, 10) == 5   # today not started yet
    assert engine.streak(s, 1006, 10) == 0   # missed a day


def test_cannot_build_without_resources_or_prereqs():
    s = founded()
    with pytest.raises(engine.ActionError):
        engine.apply_action(s, C, {"type": "build", "id": "hangar"}, 1000)
    s["resources"] = {r: 1e6 for r in engine.RES}
    with pytest.raises(engine.ActionError):
        engine.apply_action(s, C, {"type": "build", "id": "staticfire"}, 1000)
    engine.apply_action(s, C, {"type": "build", "id": "hangar"}, 1000)
    assert "hangar" in s["built"]


def test_orbit_race_and_rival_absorb():
    s = founded(1000)
    s["resources"] = {r: 1e6 for r in engine.RES}
    for pid in ["hangar", "refinery", "proplab", "staticfire", "sounding", "orbital"]:
        engine.apply_action(s, C, {"type": "build", "id": pid}, 1010)
    # 10 days elapsed: beat all three rivals (14, 18, 24 days)
    assert all(s["rivals"][r["id"]]["beaten"] for r in C.rivals)
    for r in C.rivals:
        engine.apply_action(s, C, {"type": "absorb", "id": r["id"], "approach": "concord"}, 1010)
    assert engine.current_era(s, C) == 2


def test_events_offered_once_per_day_and_resolve():
    s = founded(1000)
    engine.credit_reviews(s, C, {1000: 20}, 1000, CFG)
    assert s["event"] is not None
    s["resources"] = {r: 1e6 for r in engine.RES}
    engine.apply_action(s, C, {"type": "event", "option": 2}, 1000)
    assert s["event"] is None
    engine.credit_reviews(s, C, {1000: 40}, 1000, CFG)
    assert s["event"] is None  # still the same day
    engine.credit_reviews(s, C, {1000: 40, 1001: 5}, 1001, CFG)
    assert s["event"] is not None


def test_view_model_builds_for_fresh_and_founded():
    engine.view_model(engine.new_state(5), C, 5, CFG)
    vm = engine.view_model(founded(), C, 1000, CFG)
    assert vm["era"]["id"] == 1 and vm["objectives"]


def test_migrate_fills_missing_keys():
    s = engine.migrate({"resources": {"fuel": 5}}, 10)
    assert s["resources"]["alloys"] == 0.0 and "doctrine" in s
