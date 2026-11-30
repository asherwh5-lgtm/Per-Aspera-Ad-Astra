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


HEAT_WEEKS = 52
HEAT_LEVELS = ["#0b2414", "#0f5a2c", "#1c8f47", "#33c968", "#7dffb0"]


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


def heatmap_svg(counts: Dict[int, int], today: int, today_date: date, weeks: int = HEAT_WEEKS) -> str:
    """A review calendar like Anki's Review Heatmap: one square per day, weeks as columns."""
    cell, gap = 11, 2
    start = today - (weeks - 1) * 7 - today_date.weekday()      # a Monday
    peak = max([n for d, n in counts.items() if d >= start] + [1])
    cuts = [0, peak * .25, peak * .5, peak * .75]
    rects, months, last_month = [], [], None
    for w in range(weeks):
        for dow in range(7):
            d = start + w * 7 + dow
            if d > today:
                break
            n = counts.get(d, 0)
            lvl = 0 if n == 0 else 1 + sum(1 for c in cuts[1:] if n > c)
            day_date = today_date - timedelta(days=today - d)
            x, y = 26 + w * (cell + gap), 14 + dow * (cell + gap)
            edge = ' stroke="#d2ffe0" stroke-width="1.2"' if d == today else ""
            rects.append(f'<rect x="{x}" y="{y}" width="{cell}" height="{cell}" rx="1.5" fill="{HEAT_LEVELS[lvl]}"{edge}>'
                         f'<title>{day_date:%a %d %b %Y}: {n} review{"s" if n != 1 else ""}</title></rect>')
            if dow == 0 and day_date.month != last_month:
                last_month = day_date.month
                months.append(f'<text x="{x}" y="9">{day_date:%b}</text>')
    width = 26 + weeks * (cell + gap)
    labels = "".join(f'<text x="0" y="{14 + i * (cell + gap) + 9}">{t}</text>' for i, t in ((0, "Mon"), (2, "Wed"), (4, "Fri")))
    return (f'<svg width="{width}" height="{14 + 7 * (cell + gap)}" viewBox="0 0 {width} {14 + 7 * (cell + gap)}" '
            f'style="display:block;max-width:100%;height:auto" font-size="9" fill="#4fbf7e">{labels}{"".join(months)}{"".join(rects)}</svg>')


def strip_html(summary: Optional[Dict[str, Any]], today_reviews: int, waiting: int,
               counts: Optional[Dict[int, int]] = None, today: int = 0, today_date: Optional[date] = None,
               stats: Optional[Dict[str, float]] = None) -> str:
    """The panel on Anki's deck list: review calendar, study figures, galaxy control and raid status."""
    st = status(summary, today_reviews, waiting)
    stats = stats or {}
    mono = "'IBM Plex Mono','JetBrains Mono','SF Mono',Menlo,Consolas,monospace"

    def fig(value, label, colour="#d2ffe0"):
        return (f'<div style="min-width:84px"><div style="font-size:20px;color:{colour};line-height:1.1">{html.escape(str(value))}</div>'
                f'<div style="font-size:10px;color:#4fbf7e;letter-spacing:.08em;text-transform:uppercase">{label}</div></div>')

    figures = (fig(f"{today_reviews}", "today") + fig(f"{int(stats.get('current', 0))}d", "streak") +
               fig(f"{int(stats.get('average', 0))}", "avg / day") + fig(f"{int(stats.get('longest', 0))}d", "best streak") +
               fig(f"{st['galaxy']}%", "galaxy control", "#f2d792" if summary and summary.get("won") else "#d2ffe0"))
    bar = (f'<div style="height:6px;background:repeating-linear-gradient(90deg,#123b22 0 3px,transparent 3px 4px);margin-top:4px">'
           f'<div style="height:6px;width:{st["goal_pct"]}%;background:repeating-linear-gradient(90deg,#9dffc4 0 3px,transparent 3px 4px)"></div></div>')
    lines = []
    if not st["started"]:
        lines.append("Every card you review builds your empire.")
    else:
        if st["waiting"]:
            lines.append(f"{st['waiting']} cards waiting to be collected")
        if st["job"]:
            j = st["job"]
            lines.append(f"{j['name']} Lv {j['to']}: " + ("ready, open the game to finish" if j["left"] == 0 else f"{j['left']} cards to go"))
    raid = ""
    if st["raid"] is not None:
        msg = "Raid tonight: shields full" if st["raid"] == 0 else f"Raid tonight: {st['raid']} cards to full shields"
        raid = f'<div style="color:#ff8a7a;text-shadow:0 0 6px rgba(255,90,74,.4)">&#9650; {html.escape(msg)}</div>'
    cta = "start" if not st["started"] else ("collect" if st["waiting"] else "open")
    heat = heatmap_svg(counts or {}, today, today_date) if today_date else ""
    return f"""
<div style="margin:18px auto 6px;max-width:820px;padding:12px 16px 14px;background:#030c07;color:#9dffc4;border:1px solid #1f6a3c;
  text-align:left;font-family:{mono};font-size:12px">
  <div style="display:flex;align-items:center;gap:12px">
    <div style="flex:1;color:#d2ffe0;text-shadow:0 0 8px rgba(80,255,150,.35)">per_aspera_ad_astra</div>
    <button onclick="return pycmd('paaa:open')" style="background:transparent;color:#d2ffe0;border:1px solid #5cff9d;
      padding:4px 11px;cursor:pointer;font-family:inherit;font-size:12px">[ {cta} ]</button>
  </div>
  <div style="display:flex;gap:14px;flex-wrap:wrap;margin:10px 0 8px">{figures}</div>
  <div style="font-size:10px;color:#4fbf7e;letter-spacing:.08em;text-transform:uppercase">daily goal {today_reviews} / {st['goal']}</div>{bar}
  <div style="margin-top:10px;overflow-x:auto">{heat}</div>
  {"".join(f'<div style="color:#6fd69a;margin-top:4px">&gt; {html.escape(t)}</div>' for t in lines)}{raid}
</div>"""
