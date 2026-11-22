"""Per Aspera ad Astra — Anki integration (hooks, menu, review counting).

Your daily reviews power a society that races rival teams to orbit, unites
Earth and conquers the solar system world by world.

How reviews are counted
-----------------------
* Live on desktop: after every answer the add-on re-counts today's reviews
  from Anki's review log and pays out only the new ones.
* Phone (AnkiMobile / AnkiDroid): those reviews land in the same review log
  when you sync, so after each sync the last 30 days are re-counted. Because
  the game remembers how many reviews it has already paid for *each day*,
  nothing is ever counted twice and late-syncing days are still credited.

Saves live in the collection config, so they sync with your collection.
"""

from typing import Any, Dict, Optional, Tuple

from aqt import gui_hooks, mw
from aqt.qt import QAction, qconnect
from aqt.utils import tooltip

from .game import engine, ledger
from .game.content import load_content
from .ui.page import strip_html

CONFIG_KEY = "per_aspera_ad_astra"
RECOUNT_DAYS = 30
DEFAULT_CONFIG = {"daily_goal": 100, "streak_min_reviews": 10, "tooltip_every": 10, "show_deck_strip": True}


class Controller:
    def __init__(self) -> None:
        self.C = load_content()
        self.state: Optional[Dict[str, Any]] = None
        self.window = None
        self._since_tooltip = 0
        self._tooltip_thrust = 0.0

    # ---------------------------------------------------------------- basics
    def config(self) -> Dict[str, Any]:
        cfg = dict(DEFAULT_CONFIG)
        cfg.update(mw.addonManager.getConfig(__name__) or {})
        return cfg

    def today(self) -> int:
        return mw.col.sched.today

    def day_cutoff(self) -> int:
        sched = mw.col.sched
        return getattr(sched, "day_cutoff", None) or getattr(sched, "dayCutoff")

    def load(self) -> None:
        raw = mw.col.get_config(CONFIG_KEY, None)
        self.state = engine.migrate(raw, self.today())

    def save(self) -> None:
        if self.state is not None and mw.col is not None:
            mw.col.set_config(CONFIG_KEY, self.state)

    def view(self) -> Dict[str, Any]:
        return engine.view_model(self.state, self.C, self.today(), self.config())

    # ---------------------------------------------------------------- counting
    def recount_window(self) -> Dict[str, Any]:
        """Re-read the last 30 days of the review log (catches phone reviews after sync)."""
        cutoff = self.day_cutoff()
        rows = mw.col.db.all(ledger.COUNTS_SQL, cutoff * 1000, ledger.window_start_ms(cutoff, RECOUNT_DAYS))
        counts = ledger.counts_from_rows(rows, self.today())
        return self._credit(counts)

    def recount_today(self) -> Dict[str, Any]:
        n = mw.col.db.scalar(ledger.TODAY_SQL, ledger.today_start_ms(self.day_cutoff())) or 0
        return self._credit({self.today(): int(n)})

    def _credit(self, counts) -> Dict[str, Any]:
        summary = engine.credit_reviews(self.state, self.C, counts, self.today(), self.config())
        if summary["reviews"]:
            self.save()
            self.refresh_views()
        return summary

    # ---------------------------------------------------------------- actions
    def act(self, action: Dict[str, Any]) -> Tuple[bool, str]:
        try:
            msg = engine.apply_action(self.state, self.C, action, self.today())
        except engine.ActionError as e:
            return False, str(e)
        self.save()
        self.refresh_strip()
        return True, msg

    # ---------------------------------------------------------------- views
    def open_window(self) -> None:
        if self.state is None:
            return
        self.recount_window()
        from .ui.window import GameWindow
        if self.window is None:
            self.window = GameWindow(self)
        self.window.show()
        self.window.raise_()
        self.window.activateWindow()

    def on_window_closed(self) -> None:
        self.window = None
        self.save()

    def refresh_views(self) -> None:
        if self.window is not None:
            self.window.push(self.view())
        self.refresh_strip()

    def refresh_strip(self) -> None:
        if getattr(mw, "state", None) == "deckBrowser":
            mw.deckBrowser.refresh()

    # ---------------------------------------------------------------- hooks
    def on_profile_open(self) -> None:
        self.load()
        self.recount_window()

    def on_sync_start(self) -> None:
        self.save()

    def on_sync_finish(self) -> None:
        if self.state is None or mw.col is None:
            return
        self.load()  # pick up anything the sync brought in
        self.recount_window()
        self.refresh_views()

    def on_profile_close(self) -> None:
        self.save()
        if self.window is not None:
            self.window.close()
        self.state = None

    def on_answer(self, reviewer, card, ease) -> None:
        if self.state is None:
            return
        summary = self.recount_today()
        every = int(self.config().get("tooltip_every", 10))
        self._tooltip_thrust += summary["thrust"]
        self._since_tooltip += summary["reviews"]
        msg = None
        if summary["completed"]:
            names = [self.C.steps[self.C.step_index[i]]["name"] for i in summary["completed"]]
            msg = "Complete: " + ", ".join(names) + "."
        if summary["goal_bonus"]:
            msg = ((msg + " ") if msg else "") + "Daily goal reached. Bonus Thrust delivered."
        if summary["completed"]:
            st = engine.current_step(self.state, self.C)
            if st is not None and engine.needs_choice(self.state, st):
                msg += " A choice is waiting."
        if msg is None and every > 0 and self._since_tooltip >= every:
            cur = self.view()["current"]
            if cur:
                msg = f"+{int(self._tooltip_thrust)} Thrust. {cur['name']}: {round(cur['frac'] * 100)}%."
        if msg:
            tooltip("Per Aspera ad Astra: " + msg, period=2200)
            self._since_tooltip = 0
            self._tooltip_thrust = 0.0

    def on_deck_browser(self, deck_browser, content) -> None:
        if self.state is None or not self.config().get("show_deck_strip", True):
            return
        content.stats += strip_html(self.view())

    def on_js_message(self, handled, message, context):
        if message == "paaa:open":
            self.open_window()
            return True, None
        return handled


controller = Controller()


def _setup_menu() -> None:
    action = QAction("Per Aspera ad Astra", mw)
    qconnect(action.triggered, controller.open_window)
    mw.form.menuTools.addAction(action)


gui_hooks.profile_did_open.append(controller.on_profile_open)
gui_hooks.profile_will_close.append(controller.on_profile_close)
gui_hooks.reviewer_did_answer_card.append(controller.on_answer)
gui_hooks.deck_browser_will_render_content.append(controller.on_deck_browser)
gui_hooks.webview_did_receive_js_message.append(controller.on_js_message)
gui_hooks.sync_will_start.append(controller.on_sync_start)
gui_hooks.sync_did_finish.append(controller.on_sync_finish)
_setup_menu()
