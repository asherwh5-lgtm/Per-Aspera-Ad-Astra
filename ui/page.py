"""Builds the game page and the deck-list band (no Anki imports, so tests can use it).

The game page is ui/web/index.html, the same file you open in a browser for the
preview. Inside Anki we take its <body>, drop the preview buttons, point the
scripts at Anki's add-on web server, and put the saved game in front of them.
"""

import html
import json
import os
import re
from typing import Any, Dict, Optional

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
FONTS = ('<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600'
         '&family=VT323&display=swap" rel="stylesheet">')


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


def strip_html(summary: Optional[Dict[str, Any]], today_reviews: int, waiting: int) -> str:
    """The slim band on Anki's deck list."""
    mono = "'IBM Plex Mono','JetBrains Mono','SF Mono',Menlo,Consolas,monospace"
    if not summary:
        line = f"Every card you review builds your empire. {today_reviews} cards today."
        cta = "start"
        raid = ""
    else:
        bits = [f"{_fmt(summary.get('credits', 0))} credits", f"{today_reviews} cards today"]
        if waiting:
            bits.append(f"{waiting} waiting")
        line = ". ".join(bits) + "."
        cta = "collect" if waiting else "open"
        r = summary.get("raid")
        raid = ""
        if r:
            left = max(0, int(r["need"]) - int(r["charge"]) - waiting)
            msg = "Raid tonight: shields full" if left == 0 else f"Raid tonight: {left} cards to full shields"
            raid = (f'<div style="color:#ff8a7a;margin-top:2px;text-shadow:0 0 6px rgba(255,90,74,.4)">'
                    f'&#9650; {html.escape(msg)}</div>')
    return f"""
<div style="margin:18px auto 6px;max-width:760px;padding:10px 16px;background:#030c07;color:#9dffc4;
  border:1px solid #1f6a3c;display:flex;gap:14px;align-items:center;text-align:left;font-family:{mono};font-size:12px">
  <div style="flex:1">
    <div style="color:#d2ffe0;text-shadow:0 0 8px rgba(80,255,150,.35)">per_aspera_ad_astra</div>
    <div style="color:#6fd69a;margin-top:2px">&gt; {html.escape(line)}</div>{raid}
  </div>
  <button onclick="return pycmd('paaa:open')" style="background:transparent;color:#d2ffe0;border:1px solid #5cff9d;
    padding:5px 11px;cursor:pointer;font-family:inherit;font-size:12px">[ {cta} ]</button>
</div>"""
