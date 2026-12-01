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
CONFIG = {}


class Hook(list):
    pass


class FakeDB:
    def __init__(self):
        self.conn = sqlite3.connect(":memory:")
        self.conn.execute("create table revlog (id integer primary key, ease int, type int)")
        self.conn.execute("create table cards (id integer primary key, queue int, due int, odid int default 0, odue int default 0)")

    def all(self, sql, *args):
        return self.conn.execute(sql, args).fetchall()

    def scalar(self, sql, *args):
        return self.conn.execute(sql, args).fetchone()[0]

    def card(self, queue, due, odid=0, odue=0):
        self.conn.execute("insert into cards (queue, due, odid, odue) values (?,?,?,?)", (queue, due, odid, odue))

    def add(self, ts_ms, ease=3, typ=1):
        self.conn.execute("insert into revlog values (?,?,?)", (ts_ms, ease, typ))


@pytest.fixture
def addon(monkeypatch):
    CONFIG.clear()
    CONFIG.update({"tooltip_every": 3})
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
        addonManager=types.SimpleNamespace(getConfig=lambda name: dict(CONFIG),
                                         writeConfig=lambda name, cfg: CONFIG.update(cfg),
                                         setWebExports=lambda *a: None, addonFromModule=lambda name: "1234567"),
        form=types.SimpleNamespace(menuTools=types.SimpleNamespace(addAction=lambda a: None)),
    )
    hooks = types.SimpleNamespace(**{n: Hook() for n in [
        "profile_did_open", "profile_will_close", "reviewer_did_answer_card",
        "deck_browser_will_render_content", "webview_did_receive_js_message",
        "sync_did_finish", "webview_will_set_content", "reviewer_did_show_question"]})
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


def test_test_mode_switch(addon):
    c = addon.mod.controller
    addon.hooks.profile_did_open[0]()
    assert c.boot()["testMode"] is False and c.boot()["dev"] is False
    c.set_test_mode(True)                      # players cannot turn test mode on
    assert c.boot()["testMode"] is False
    CONFIG["developer_mode"] = True            # a developer can
    c.set_test_mode(True)
    assert c.boot()["testMode"] is True and c.boot()["dev"] is True
    c.set_test_mode(False)


def ms_today(offset_s=3600):
    return (CUTOFF - DAY + offset_s) * 1000


class FakeWindow:
    def __init__(self):
        self.pushed = []

    def push_counts(self, today, counts):
        self.pushed.append((today, dict(counts)))

    def close(self):
        pass


def saved_game(credited, ankiDay=TODAY, raid=None, perCard=20.0, credits=1000):
    return {"game": {"ankiDay": ankiDay, "credited": {str(k): v for k, v in credited.items()}, "colonies": []},
            "summary": {"credits": credits, "perCard": perCard, "raid": raid}}


def test_counts_per_day_and_skips_manual_reschedules(addon):
    c = addon.mod.controller
    addon.db.add((CUTOFF - DAY - 10) * 1000)            # 10 s before today's rollover: yesterday
    addon.db.add((CUTOFF - DAY) * 1000)                 # exactly at rollover: today
    addon.db.add(ms_today(10), ease=0, typ=4)           # manual reschedule: not a review
    addon.db.add(ms_today(11), ease=3, typ=1)
    addon.hooks.profile_did_open[0]()
    assert c.counts() == {TODAY - 1: 1, TODAY: 2}
    assert c.today_count() == 2


def test_waiting_uses_what_the_save_already_paid(addon):
    c = addon.mod.controller
    for i in range(12):
        addon.db.add(ms_today(100 + i))
    addon.conf["per_aspera_tycoon"] = saved_game({TODAY: 5})
    addon.hooks.profile_did_open[0]()
    assert c.waiting(c.counts()) == 7
    # a phone sync brings 4 more reviews from earlier today
    for i in range(4):
        addon.db.add(ms_today(50 + i))
    addon.hooks.sync_did_finish[0]()
    assert c.waiting(c.counts()) == 11


def test_page_saves_go_to_the_collection(addon):
    c = addon.mod.controller
    addon.hooks.profile_did_open[0]()
    assert c.game() is None
    c.save_from_page('{"game": {"credits": 5, "ankiDay": 500, "credited": {"500": 3}}, "summary": {"credits": 5}}')
    assert addon.conf["per_aspera_tycoon"]["game"]["credited"] == {"500": 3}
    c.save_from_page("not json")
    c.save_from_page('{"summary": {}}')
    assert addon.conf["per_aspera_tycoon"]["game"]["credits"] == 5


def test_open_window_gets_live_counts(addon):
    c = addon.mod.controller
    addon.hooks.profile_did_open[0]()
    c.window = FakeWindow()
    addon.db.add(ms_today(5))
    addon.hooks.reviewer_did_answer_card[0](None, None, 3)
    assert c.window.pushed[-1] == (TODAY, {TODAY: 1})
    addon.db.add((CUTOFF - DAY - 100) * 1000)
    addon.hooks.sync_did_finish[0]()
    assert c.window.pushed[-1] == (TODAY, {TODAY: 1, TODAY - 1: 1})
    assert addon.tips == []   # no tooltips while the game is open


def test_tooltips_and_strip_while_closed(addon):
    c = addon.mod.controller
    addon.conf["per_aspera_tycoon"] = saved_game({TODAY: 0}, raid={"need": 60, "charge": 10})
    addon.hooks.profile_did_open[0]()
    for i in range(3):
        addon.db.add(ms_today(200 + i))
        addon.hooks.reviewer_did_answer_card[0](None, None, 1)
    assert len(addon.tips) == 1
    assert "3 cards waiting" in addon.tips[0] and "+60 credits" in addon.tips[0]
    assert "47 more cards" in addon.tips[0]
    content = types.SimpleNamespace(stats="")
    addon.hooks.deck_browser_will_render_content[0](None, content)
    assert "Per Aspera ad Astra" in content.stats and "3 to collect" in content.stats
    assert "<svg" in content.stats and ">galaxy<" in content.stats
    assert "47 cards to full shields" in content.stats


def test_new_player_strip(addon):
    addon.hooks.profile_did_open[0]()
    content = types.SimpleNamespace(stats="")
    addon.hooks.deck_browser_will_render_content[0](None, content)
    assert ">start<" in content.stats


def test_page_body_for_anki():
    from ui.page import game_body
    body = game_body("/_addons/123/ui/web", {"state": None, "today": 7, "counts": {"7": 3}})
    assert 'class="proto"' not in body   # the released game has no test controls
    assert 'class="proto"' in game_body("/x", {"state": None, "today": 7, "counts": {}, "dev": True})
    assert '<script src="/_addons/123/ui/web/econ.js"></script>' in body
    assert body.index("PAAA_BOOT") < body.index("econ.js") < body.index("game.js")
    assert 'id="viewctl"' in body


def test_study_stats_and_status():
    from game.ledger import study_stats
    counts = {100: 5, 101: 0, 102: 3, 103: 4, 104: 6}          # day 101 missed
    st = study_stats(counts, 105)                               # nothing yet today: streak runs to yesterday
    assert st["current"] == 3 and st["longest"] == 3 and st["total"] == 18 and st["average"] == 3
    assert study_stats({105: 2, 104: 1}, 105)["current"] == 2
    from ui.page import status
    s = status({"goal": 100, "worlds": 4, "totalWorlds": 13, "raid": {"need": 60, "charge": 20},
                "job": {"name": "Credit Mine", "to": 3, "left": 12}}, 50, 15)
    assert s["goal_pct"] == 50 and s["galaxy"] == 31 and s["raid"] == 25 and s["job"]["left"] == 0


def test_calendar_shows_past_reviews_and_future_dues():
    from datetime import date
    from ui.deckpanel import calendar
    svg = calendar({500: 40, 499: 3}, {500: 12, 502: 30}, 500, date(2026, 11, 30))
    assert 'data-k="today"' in svg and 'data-t="Today, Mon 30 Nov 2026" data-n="40" data-due="12"' in svg
    assert 'data-k="past" data-ago="1" data-t="Sun 29 Nov 2026" data-n="3"' in svg
    assert 'data-k="due" data-ahead="2" data-t="Wed 2 Dec 2026" data-n="30"' in svg


def test_due_forecast_and_browser_searches(addon):
    from game.ledger import browse_search, due_from_rows
    assert due_from_rows([(498, 5), (500, 2), (503, 7)], 4, 500) == {500: 11, 503: 7}
    assert browse_search("past", 0) == "rated:1"
    assert browse_search("past", 3) == "rated:4 -rated:3"
    assert browse_search("due", 5) == "prop:due=5"
    c = addon.mod.controller
    addon.db.card(2, TODAY - 3)          # overdue review: due today
    addon.db.card(2, TODAY + 2)
    addon.db.card(3, TODAY + 2)          # day learning
    addon.db.card(1, 1_800_000_000)      # intraday learning: today
    addon.db.card(2, 0, odid=5, odue=TODAY + 4)   # in a filtered deck: original due day
    addon.db.card(-1, TODAY + 2)         # suspended: not counted
    addon.hooks.profile_did_open[0]()
    assert c.due_counts() == {TODAY: 2, TODAY + 2: 2, TODAY + 4: 1}
    opened = []
    c.browse = lambda kind, days: opened.append((kind, days))
    assert addon.hooks.webview_did_receive_js_message[0]((False, None), "paaa:browse:due:2", None) == (True, None)
    assert addon.hooks.webview_did_receive_js_message[0]((False, None), "paaa:browse:past:7", None) == (True, None)
    assert addon.hooks.webview_did_receive_js_message[0]((False, None), "paaa:browse:evil:x", None) == (True, None)
    assert opened == [("due", 2), ("past", 7)]
    content = types.SimpleNamespace(stats="")
    addon.hooks.deck_browser_will_render_content[0](None, content)
    assert ">due<" in content.stats and "paaaTip" in content.stats

def test_settings_turn_deck_panel_and_bar_on_and_off(addon):
    c = addon.mod.controller
    addon.hooks.profile_did_open[0]()
    assert c.boot()["deckPanel"] is True and c.boot()["bottomBar"] is True
    c.set_option("show_deck_strip", False)
    content = types.SimpleNamespace(stats="")
    addon.hooks.deck_browser_will_render_content[0](None, content)
    assert content.stats == ""
    c.set_option("show_progress_bar", False)
    assert c.boot()["bottomBar"] is False
    c.set_option("not_an_option", True)
    assert "not_an_option" not in CONFIG
    c.set_option("show_deck_strip", True)
    addon.hooks.deck_browser_will_render_content[0](None, content)
    assert "paaa-panel" in content.stats


def test_calendar_reads_past_days_once_and_rereads_after_sync(addon):
    c = addon.mod.controller
    addon.db.add((CUTOFF - 3 * DAY + 100) * 1000)           # two days ago
    addon.hooks.profile_did_open[0]()
    assert c.year_counts()[TODAY - 2] == 1
    addon.db.add((CUTOFF - 3 * DAY + 200) * 1000)           # a phone review for that day, not yet synced
    assert c.year_counts()[TODAY - 2] == 1                   # cached until a sync
    addon.db.add(ms_today(9))
    assert c.year_counts()[TODAY] == 1                       # today is always read fresh
    addon.hooks.sync_did_finish[0]()
    assert c.year_counts()[TODAY - 2] == 2


def test_save_key_never_changes(addon):
    # Every player's progress is stored under this key in their collection.
    # Renaming it would make every existing save look empty.
    c = addon.mod.controller
    assert sys.modules[type(c).__module__].SAVE_KEY == "per_aspera_tycoon"
    addon.hooks.profile_did_open[0]()
    c.save_from_page('{"game": {"colonies": []}, "summary": {}}')
    assert "per_aspera_tycoon" in addon.conf


def test_deck_panel_galaxy_lights_from_the_rim():
    from ui.galaxyicon import CORE, DIM, LIT, W, H, dots, svg
    empty, third, done = dots(0), dots(33), dots(100, won=True)
    assert all(0 <= x and x + s <= W and 0 <= y and y + s <= H for x, y, s, _ in done)
    assert {c for *_, c in empty} == {DIM}
    assert 0 < sum(c == LIT for *_, c in third) < sum(c == LIT for *_, c in done)
    assert done[-1][3] == CORE and third[-1][3] == DIM    # the Core lights only when it falls
    assert svg(33).startswith("<svg") and "crispEdges" in svg(33)


def test_review_tracker_bars():
    from ui.page import status
    from ui.tracker import items
    st = status({"goal": 100, "job": {"name": "Credit Mine", "to": 4, "left": 40, "total": 80},
                 "raid": {"need": 60, "charge": 30}}, 50, 10)
    bars = items(st)
    assert [b["kind"] for b in bars] == ["build", "goal", "raid"]
    assert bars[0] == {"name": "Credit Mine Lv 4", "pct": 62, "text": "30 cards", "kind": "build"}
    assert bars[1]["pct"] == 50 and bars[1]["text"] == "50 / 100"
    assert bars[2]["text"] == "20 cards" and bars[2]["pct"] == 67
    # older saves have no build total: the bar still draws
    assert items(status({"job": {"name": "Forge", "to": 2, "left": 5}}, 0, 0))[0]["pct"] == 0


def test_tracker_only_on_the_review_screen(addon):
    c = addon.mod.controller
    Reviewer = type("Reviewer", (), {})
    content = types.SimpleNamespace(body="")
    addon.hooks.webview_will_set_content[0](content, object())
    assert content.body == ""
    addon.hooks.webview_will_set_content[0](content, Reviewer())
    assert 'id="paaaTrack"' in content.body
    sent = []
    addon.mw.state = "review"
    addon.mw.reviewer = types.SimpleNamespace(web=types.SimpleNamespace(eval=sent.append))
    addon.hooks.reviewer_did_show_question[0](None)
    assert sent and sent[-1].startswith("window.paaaTrack && paaaTrack([") and "Daily goal" in sent[-1]
    assert sent[-1].endswith(", false);")
    assert addon.hooks.webview_did_receive_js_message[0]((False, None), "paaa:track:1", None) == (True, None)
    assert CONFIG["tracker_hidden"] is True
    addon.hooks.reviewer_did_show_question[0](None)
    assert sent[-1].endswith(", true);")                   # folded state is remembered
    addon.hooks.webview_did_receive_js_message[0]((False, None), "paaa:track:0", None)
    assert CONFIG["tracker_hidden"] is False
    c.set_option("show_progress_bar", False)
    assert sent[-1] == "window.paaaTrack && paaaTrack([], false);"
