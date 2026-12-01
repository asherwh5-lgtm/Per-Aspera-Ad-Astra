"""Builds the game page and the deck-list band (no Anki imports, so tests can use it).

The game page is ui/web/index.html, the same file you open in a browser for the
preview. Inside Anki we take its <body>, drop the preview buttons, point the
scripts at Anki's add-on web server, and put the saved game in front of them.
"""

import html
import json
import os
import re
from datetime import date, timedelta
from typing import Any, Dict, Optional

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")


def to_js(data: Any) -> str:
    """JSON that is safe to place inside a <script> tag."""
    return json.dumps(data).replace("</", "<\\/")


def _index() -> str:
    with open(os.path.join(WEB, "index.html"), encoding="utf-8") as f:
        return f.read()


def game_body(base_url: str, boot: Dict[str, Any]) -> str:
    """The page body for Anki. base_url is where ui/web is served, e.g. /_addons/123/ui/web"""
    page = _index()
    body = re.search(r"<body[^>]*>(.*)</body>", page, re.S).group(1)
    if not boot.get("dev"):   # the released game has no test controls
        body = re.sub(r'<div class="proto".*?</div>\s*', "", body, flags=re.S)
    body = re.sub(r'<script src="([^"]+)"></script>', lambda m: f'<script src="{base_url}/{m.group(1)}"></script>', body)
    boot_js = f"<script>document.body.classList.add('look-term');window.PAAA_BOOT={to_js(boot)};</script>"
    first_script = body.index("<script src=")
    return body[:first_script] + boot_js + body[first_script:]


def _fmt(n: float) -> str:
    n = int(n)
    if n < 10000:
        return f"{n:,}"
    if n < 1_000_000:
        return f"{n / 1000:.{1 if n < 100_000 else 0}f}k"
    return f"{n / 1e6:.{2 if n < 1e7 else 1}f}M"


def galaxy_pct(summary: Optional[Dict[str, Any]]) -> int:
    if not summary or not summary.get("totalWorlds"):
        return 0
    return round(100 * int(summary.get("worlds", 1)) / int(summary["totalWorlds"]))


def status(summary: Optional[Dict[str, Any]], today_reviews: int, waiting: int) -> Dict[str, Any]:
    """What the deck-list panel and the bottom bar show (pure, so it can be tested)."""
    s = summary or {}
    goal = int(s.get("goal") or 100)
    out = {"today": today_reviews, "goal": goal, "goal_pct": min(100, round(100 * today_reviews / goal)) if goal else 0,
           "galaxy": galaxy_pct(summary), "waiting": waiting, "raid": None, "job": None, "started": bool(summary)}
    r = s.get("raid")
    if r:
        out["raid"] = max(0, int(r["need"]) - int(r["charge"]) - waiting)
    j = s.get("job")
    if j:
        out["job"] = {"name": j["name"], "to": j.get("to"), "left": max(0, int(j["left"]) - waiting)}
    return out


def strip_html(summary: Optional[Dict[str, Any]], today_reviews: int, waiting: int,
               counts: Optional[Dict[int, int]] = None, today: int = 0, today_date: Optional[date] = None,
               stats: Optional[Dict[str, float]] = None, due: Optional[Dict[int, int]] = None) -> str:
    """The panel on Anki's deck list: review calendar with forecast, study figures, galaxy control and raid status."""
    from .deckpanel import panel
    st = status(summary, today_reviews, waiting)
    lines = []
    if not st["started"]:
        lines.append("Every card you review builds your empire. Open the game to start.")
    else:
        if st["waiting"]:
            lines.append(f"{st['waiting']} cards waiting to be collected")
        if st["job"]:
            j = st["job"]
            lines.append(f"{j['name']} Lv {j['to']}: " + ("ready, open the game to finish" if j["left"] == 0 else f"{j['left']} cards to go"))
    raid = None
    if st["raid"] is not None:
        raid = "Raid tonight: shields full" if st["raid"] == 0 else f"Raid tonight: {st['raid']} cards to full shields"
    cta = "start" if not st["started"] else ("collect" if st["waiting"] else "open")
    due = due or {}
    return panel(st, stats or {}, int(due.get(today, 0)), counts or {}, due, today, today_date or date.today(),
                 bool(summary and summary.get("won")), lines, raid, cta)
