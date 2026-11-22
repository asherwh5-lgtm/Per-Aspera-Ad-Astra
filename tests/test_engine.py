import pytest

from game import engine
from game.content import load_content
from game.ledger import counts_from_rows

C = load_content()
CFG = {"daily_goal": 100, "streak_min_reviews": 10}


def founded(today=1000, creed="reason"):
    s = engine.new_state(today)
    engine.apply_action(s, C, {"type": "found", "name": "Ad Astra Works", "creed": creed}, today)
    return s


def test_content_is_consistent():
    ids = [s["id"] for s in C.steps]
    assert len(ids) == len(set(ids))
    worlds = {w["id"] for w in C.worlds}
    stars = {s["id"] for s in C.stars}
    eras = {e["era"] for e in C.eras}
    for s in C.steps:
        assert s["era"] in eras
        if s.get("world"):
            assert s["world"] in worlds
        if s.get("star"):
            assert s["star"] in stars
        if s["kind"] == "rival":
            assert s["rival"] in C.rival_by_id
        if "options" in s:
            assert len(s["options"]) == 2 and s.get("prompt")
    for d in C.dilemmas:
        assert len(d["options"]) == 2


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
    r = engine.credit_reviews(s, C, {1000: 55, 1001: 20}, 1001, CFG)
    assert r["reviews"] == 25


def test_reviews_before_game_start_ignored():
    s = founded(1000)
    r = engine.credit_reviews(s, C, {990: 100, 1000: 10}, 1000, CFG)
    assert r["reviews"] == 10


def test_cards_auto_build_and_carry_over():
    s = founded(1000, creed="iron")
    engine.credit_reviews(s, C, {1000: 300}, 1000, CFG)  # pad 250, engines 350 ...
    assert "pad" in s["done"] and s["step"] >= 1
    assert s["progress"] > 0 or s["step"] > 1


def test_fork_pauses_and_banks_thrust():
    s = founded(1000, creed="iron")
    s["step"] = C.step_index["nose"]
    engine.credit_reviews(s, C, {1000: 400}, 1000, CFG)
    assert s["step"] == C.step_index["nose"] and s["reserve"] > 0 and s["progress"] == 0
    engine.apply_action(s, C, {"type": "choose", "option": 1}, 1000)  # cargo fairing, 30% cheaper
    assert "nose" in s["done"] and s["reserve"] == 0


def test_cards_before_founding_are_banked():
    s = engine.new_state(1000)
    engine.credit_reviews(s, C, {1000: 300}, 1000, CFG)
    assert s["reserve"] > 0 and not s["done"]
    engine.apply_action(s, C, {"type": "found", "name": "X", "creed": "iron"}, 1000)
    assert "pad" in s["done"]


def test_daily_goal_bonus_paid_once():
    s = founded()
    engine.credit_reviews(s, C, {1000: 99}, 1000, CFG)
    r = engine.credit_reviews(s, C, {1000: 100}, 1000, CFG)
    assert r["goal_bonus"] and r["thrust"] > 20
    assert not engine.credit_reviews(s, C, {1000: 150}, 1000, CFG)["goal_bonus"]


def test_streak():
    s = founded(1000)
    for d in range(1000, 1005):
        engine.credit_reviews(s, C, {d: 20}, d, CFG)
    assert engine.streak(s, 1004, 10) == 5
    assert engine.streak(s, 1005, 10) == 5
    assert engine.streak(s, 1006, 10) == 0


def _play_to_orbit(s, day):
    s["choices"]["nose"] = 1
    engine.pour(s, C, sum(engine.step_cost(s, st) for st in C.steps if st["era"] == 1) + 1, day)


def test_beaten_rivals_join_free_and_others_cost_a_step():
    s = founded(1000)
    _play_to_orbit(s, 1015)  # day 15: beat Kestrel (18) and Meridian (24), lost to Helios (14)
    assert s["rivals"]["helios"]["beaten"] is False
    assert s["rivals"]["kestrel"]["beaten"] is True
    assert engine.current_step(s, C)["id"] == "rival_helios"
    assert "rival_kestrel" not in s["skipped"]  # skipped later, when reached
    engine.pour(s, C, engine.step_cost(s, C.steps[C.step_index["rival_helios"]]), 1015)
    assert engine.current_step(s, C)["id"] == "station"
    assert {"rival_kestrel", "rival_meridian"} <= set(s["skipped"])


def test_dilemma_every_few_days():
    s = founded(1000)
    engine.credit_reviews(s, C, {1000: 20}, 1000, CFG)
    assert s["dilemma"] is None  # not on founding day
    engine.credit_reviews(s, C, {1001: 20}, 1001, CFG)
    assert s["dilemma"] is not None
    engine.apply_action(s, C, {"type": "dilemma", "option": 1}, 1001)
    for d in (1002, 1003):
        engine.credit_reviews(s, C, {d: 20}, d, CFG)
        assert s["dilemma"] is None
    engine.credit_reviews(s, C, {1004: 20}, 1004, CFG)
    assert s["dilemma"] is not None


def test_whole_game_completes():
    s = founded(1000)
    for _ in range(200):
        st = engine.current_step(s, C)
        if st is None:
            break
        if engine.needs_choice(s, st):
            engine.apply_action(s, C, {"type": "choose", "option": 0}, 1100)
        engine.pour(s, C, 10_000, 1100)
    assert s["dominion_day"] and s["stars_day"]
    vm = engine.view_model(s, C, 1100, CFG)
    assert vm["finished"] and vm["current"] is None


def test_view_model_each_board():
    s = founded(1000)
    seen = set()
    for _ in range(200):
        vm = engine.view_model(s, C, 1100, CFG)
        seen.add(vm["era"]["board"])
        st = engine.current_step(s, C)
        if st is None:
            break
        if engine.needs_choice(s, st):
            engine.apply_action(s, C, {"type": "choose", "option": 1}, 1100)
        engine.pour(s, C, 3000, 1100)
    assert seen == {"launchpad", "orbit", "sol", "galaxy"}
    engine.view_model(engine.new_state(5), C, 5, CFG)


def test_cannot_act_before_founding():
    s = engine.new_state(1)
    with pytest.raises(engine.ActionError):
        engine.apply_action(s, C, {"type": "choose", "option": 0}, 1)


def test_migrate_v1_save_keeps_history():
    old = {"version": 1, "team_name": "Old", "creed": "iron", "credited": {"5": 40}, "lifetime_reviews": 40,
           "resources": {"fuel": 9}, "built": ["hangar"]}
    s = engine.migrate(old, 10)
    assert s["version"] == 2 and s["team_name"] == "Old" and s["credited"] == {"5": 40} and s["step"] == 0
