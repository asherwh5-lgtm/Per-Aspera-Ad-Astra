"""Per Aspera ad Astra — the Anki side (hooks, menu, review counting, saving).

Every card you review earns credits in a galactic tycoon game. The rules and
drawing live in ui/web (econ.js and game.js); this file feeds them your review
counts and keeps the save.

How reviews are counted
-----------------------
* Anki's review log is read per Anki day (last 30 days).
* The save remembers how many reviews it has already paid for each day, so
  only the difference is paid out. Re-reading is always safe: nothing is
  counted twice, and phone reviews (AnkiMobile / AnkiDroid) that arrive by
  sync are still paid, even for earlier days.
* With the game window open, cards are paid out live as you answer them.
  With it closed they wait, and are paid out when you open it.

The save lives in the collection config, so it syncs with your collection.
"""

import functools
import json
import os
import traceback
from typing import Any, Dict, Optional

from aqt import gui_hooks, mw
from aqt.qt import QAction, qconnect
from aqt.utils import tooltip

from .game import ledger
from .ui.page import strip_html

SAVE_KEY = "per_aspera_tycoon"
RECOUNT_DAYS = 30
DEFAULT_CONFIG = {"tooltip_every": 20, "show_deck_strip": True, "test_mode": False}


def _version() -> str:
    try:
        with open(os.path.join(os.path.dirname(__file__), "manifest.json"), encoding="utf-8") as f:
            return str(json.load(f).get("human_version", ""))
    except (OSError, ValueError):
        return ""


def safe(fn):
    """A game bug must never interrupt studying: hooks that run while you review
    log errors to the console instead of raising Anki's error window."""
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except Exception:  # noqa: BLE001
            print("Per Aspera ad Astra:", traceback.format_exc())
            return None
    return wrapper


class Controller:
    def __init__(self) -> None:
        self.save_data: Optional[Dict[str, Any]] = None  # {"game": state, "summary": {...}}
        self.window = None
        self._since_tooltip = 0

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
        raw = mw.col.get_config(SAVE_KEY, None)
        self.save_data = raw if isinstance(raw, dict) and isinstance(raw.get("game"), dict) else None

    def game(self) -> Optional[Dict[str, Any]]:
        return self.save_data["game"] if self.save_data else None

    def summary(self) -> Optional[Dict[str, Any]]:
        return self.save_data.get("summary") if self.save_data else None

    def web_base(self) -> str:
        return f"/_addons/{mw.addonManager.addonFromModule(__name__)}/ui/web"

    # ---------------------------------------------------------------- counting
    def counts(self) -> Dict[int, int]:
        cutoff = self.day_cutoff()
        rows = mw.col.db.all(ledger.COUNTS_SQL, cutoff * 1000, ledger.window_start_ms(cutoff, RECOUNT_DAYS))
        return ledger.counts_from_rows(rows, self.today())

    def today_count(self) -> int:
        return int(mw.col.db.scalar(ledger.TODAY_SQL, ledger.today_start_ms(self.day_cutoff())) or 0)

    def waiting(self, counts: Dict[int, int]) -> int:
        return ledger.waiting(self.game(), counts, self.today())

    # ---------------------------------------------------------------- the page
    def boot(self) -> Dict[str, Any]:
        return {"state": self.game(), "today": self.today(), "version": _version(),
                "testMode": bool(self.config().get("test_mode")),
                "counts": {str(k): v for k, v in self.counts().items()}}

    def save_from_page(self, payload: str) -> None:
        try:
            data = json.loads(payload)
        except ValueError:
            return
        if not isinstance(data, dict) or not isinstance(data.get("game"), dict):
            return
        self.save_data = data
        if mw.col is not None:
            mw.col.set_config(SAVE_KEY, data)

    def set_test_mode(self, on: bool) -> None:
        cfg = self.config()
        cfg["test_mode"] = bool(on)
        mw.addonManager.writeConfig(__name__, cfg)

    def open_window(self) -> None:
        if mw.col is None:
            return
        from .ui.window import GameWindow
        if self.window is None:
            self.window = GameWindow(self)
        else:
            self.push_counts()
        self.window.show()
        self.window.raise_()
        self.window.activateWindow()

    def push_counts(self, today_only: bool = False) -> None:
        if self.window is None:
            return
        counts = {self.today(): self.today_count()} if today_only else self.counts()
        self.window.push_counts(self.today(), counts)

    def on_window_closed(self) -> None:
        self.window = None
        self.refresh_strip()

    def refresh_strip(self) -> None:
        if getattr(mw, "state", None) == "deckBrowser":
            mw.deckBrowser.refresh()

    # ---------------------------------------------------------------- hooks
    @safe
    def on_profile_open(self) -> None:
        self.load()

    @safe
    def on_sync_finish(self) -> None:
        if mw.col is None:
            return
        if self.window is not None:
            self.push_counts()
        else:
            self.load()  # pick up a save made on another computer
        self.refresh_strip()

    @safe
    def on_profile_close(self) -> None:
        if self.window is not None:
            self.window.close()
            self.window = None
        self.save_data = None

    @safe
    def on_answer(self, reviewer, card, ease) -> None:
        if mw.col is None:
            return
        if self.window is not None:
            self.push_counts(today_only=True)
            return
        every = int(self.config().get("tooltip_every", 20))
        self._since_tooltip += 1
        if every <= 0 or self._since_tooltip < every:
            return
        self._since_tooltip = 0
        tooltip("Per Aspera ad Astra: " + self.tooltip_text(), period=2400)

    def tooltip_text(self) -> str:
        counts = {self.today(): self.today_count()}
        if self.game() is None:
            return f"{counts[self.today()]} cards today. Open the game to start building."
        waiting = self.waiting(self.counts())
        s = self.summary() or {}
        text = f"{waiting} cards waiting, about +{int(waiting * float(s.get('perCard', 0))):,} credits."
        r = s.get("raid")
        if r:
            left = max(0, int(r["need"]) - int(r["charge"]) - counts[self.today()] + (self.game().get("credited") or {}).get(str(self.today()), 0))
            text += " Shields full." if left == 0 else f" Raid tonight: {left} more cards for full shields."
        return text

    @safe
    def on_deck_browser(self, deck_browser, content) -> None:
        if mw.col is None or not self.config().get("show_deck_strip", True):
            return
        counts = self.counts()
        waiting = self.waiting(counts) if self.game() else 0
        content.stats += strip_html(self.summary(), counts.get(self.today(), 0), waiting)

    def on_js_message(self, handled, message, context):
        if message == "paaa:open":
            safe(self.open_window)()
            return True, None
        return handled


controller = Controller()


def _setup() -> None:
    mw.addonManager.setWebExports(__name__, r"ui/web/.*\.(css|js|ttf)")
    action = QAction("Per Aspera ad Astra", mw)
    qconnect(action.triggered, controller.open_window)
    mw.form.menuTools.addAction(action)


gui_hooks.profile_did_open.append(controller.on_profile_open)
gui_hooks.profile_will_close.append(controller.on_profile_close)
gui_hooks.reviewer_did_answer_card.append(controller.on_answer)
gui_hooks.deck_browser_will_render_content.append(controller.on_deck_browser)
gui_hooks.webview_did_receive_js_message.append(controller.on_js_message)
gui_hooks.sync_did_finish.append(controller.on_sync_finish)
_setup()
