"""Smoke test of the Anki-facing controller against a fake Anki.

Uses a real SQLite revlog table so the review-counting SQL is exercised,
including desktop reviews counted live and phone reviews arriving by sync.
"""

import importlib.util
import os
import sqlite3
import sys
import types

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAY = 86_400
CUTOFF = 1_800_000_000  # next day rollover, in seconds
TODAY = 500


class Hook(list):
    pass


class FakeDB:
    def __init__(self):
        self.conn = sqlite3.connect(":memory:")
        self.conn.execute("create table revlog (id integer primary key, ease int, type int)")

    def all(self, sql, *args):
        return self.conn.execute(sql, args).fetchall()

    def scalar(self, sql, *args):
        return self.conn.execute(sql, args).fetchone()[0]

    def add(self, ts_ms, ease=3, typ=1):
        self.conn.execute("insert into revlog values (?,?,?)", (ts_ms, ease, typ))


@pytest.fixture
def addon(monkeypatch):
    db = FakeDB()
    conf = {}
    col = types.SimpleNamespace(
        db=db,
        sched=types.SimpleNamespace(today=TODAY, day_cutoff=CUTOFF),
        get_config=lambda k, d=None: conf.get(k, d),
        set_config=lambda k, v: conf.__setitem__(k, v),
    )
    mw = types.SimpleNamespace(
        col=col, state="review",
        addonManager=types.SimpleNamespace(getConfig=lambda name: {"daily_goal": 100}),
        form=types.SimpleNamespace(menuTools=types.SimpleNamespace(addAction=lambda a: None)),
    )
    hooks = types.SimpleNamespace(**{n: Hook() for n in [
        "profile_did_open", "profile_will_close", "reviewer_did_answer_card",
        "deck_browser_will_render_content", "webview_did_receive_js_message",
        "sync_will_start", "sync_did_finish"]})
    aqt = types.ModuleType("aqt")
    aqt.mw, aqt.gui_hooks = mw, hooks
    qt = types.ModuleType("aqt.qt")
    qt.QAction = lambda *a: types.SimpleNamespace(triggered=None)
    qt.qconnect = lambda sig, fn: None
    utils = types.ModuleType("aqt.utils")
    tips = []
    utils.tooltip = lambda msg, period=0: tips.append(msg)
    for name, mod in {"aqt": aqt, "aqt.qt": qt, "aqt.utils": utils}.items():
        monkeypatch.setitem(sys.modules, name, mod)

    for name in [m for m in sys.modules if m == "paaa_test" or m.startswith("paaa_test.")]:
        monkeypatch.delitem(sys.modules, name)
    spec = importlib.util.spec_from_file_location("paaa_test", os.path.join(ROOT, "__init__.py"),
                                                  submodule_search_locations=[ROOT])
    mod = importlib.util.module_from_spec(spec)
    monkeypatch.setitem(sys.modules, "paaa_test", mod)
    spec.loader.exec_module(mod)
    return types.SimpleNamespace(mod=mod, db=db, conf=conf, hooks=hooks, tips=tips, mw=mw)


def ms_today(offset_s=3600):
    return (CUTOFF - DAY + offset_s) * 1000


def test_live_and_phone_reviews_counted_once(addon):
    c = addon.mod.controller
    # 5 reviews done earlier today, before Anki opened
    for i in range(5):
        addon.db.add(ms_today(100 + i))
    addon.hooks.profile_did_open[0]()
    assert c.state["credited"][str(TODAY)] == 5

    # live desktop answers
    for i in range(3):
        addon.db.add(ms_today(2000 + i))
        addon.hooks.reviewer_did_answer_card[0](None, None, 3)
    assert c.state["credited"][str(TODAY)] == 8

    # phone reviews from earlier today arrive by sync (older timestamps)
    for i in range(10):
        addon.db.add(ms_today(500 + i))
    addon.hooks.sync_will_start[0]()
    addon.hooks.sync_did_finish[0]()
    assert c.state["credited"][str(TODAY)] == 18
    assert c.state["lifetime_reviews"] == 18

    # repeating the recount never pays twice
    before = (c.state["step"], c.state["progress"], c.state["reserve"])
    c.recount_window()
    assert (c.state["step"], c.state["progress"], c.state["reserve"]) == before


def test_manual_reschedules_not_counted(addon):
    addon.db.add(ms_today(10), ease=0, typ=4)
    addon.db.add(ms_today(11), ease=3, typ=1)
    addon.hooks.profile_did_open[0]()
    assert addon.mod.controller.state["credited"][str(TODAY)] == 1


def test_yesterday_bucketed_correctly(addon):
    addon.db.add((CUTOFF - DAY - 10) * 1000)  # 10 s before today's rollover = yesterday
    addon.db.add((CUTOFF - DAY) * 1000)       # exactly at rollover = today
    addon.hooks.profile_did_open[0]()
    cred = addon.mod.controller.state["credited"]
    assert cred.get(str(TODAY)) == 1
    assert str(TODAY - 1) not in cred  # before the game existed, so not paid


def test_actions_and_strip(addon):
    c = addon.mod.controller
    addon.hooks.profile_did_open[0]()
    ok, _ = c.act({"type": "found", "name": "Test Works", "creed": "iron"})
    assert ok
    ok, msg = c.act({"type": "choose", "option": 0})
    assert not ok and "Nothing to choose" in msg
    content = types.SimpleNamespace(stats="")
    addon.hooks.deck_browser_will_render_content[0](None, content)
    assert "per_aspera_ad_astra" in content.stats
    assert addon.conf["per_aspera_ad_astra"]["team_name"] == "Test Works"
