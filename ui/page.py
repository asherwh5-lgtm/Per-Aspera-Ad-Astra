"""Builds the game page HTML (no Anki imports, so the preview tool can use it)."""

import html
import json
import os
from typing import Any, Dict

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")


def _read(name: str) -> str:
    with open(os.path.join(WEB, name), encoding="utf-8") as f:
        return f.read()


def to_js(data: Any) -> str:
    """JSON that is safe to place inside a <script> tag."""
    return json.dumps(data).replace("</", "<\\/")


def game_body(vm: Dict[str, Any]) -> str:
    return (_read("game.html")
            .replace("/*CSS*/", _read("game.css"))
            .replace("/*JS*/", _read("game.js"))
            .replace("/*STATE*/", to_js(vm)))


def strip_html(vm: Dict[str, Any]) -> str:
    """The slim status band shown on Anki's deck list."""
    if not vm["founded"]:
        line = "Found your team. Every card you review builds your rocket."
        cta = "Found your team"
    else:
        cur = vm["current"]
        t = vm["today"]
        if cur is None:
            now = "Every goal complete."
        elif cur["choosing"]:
            now = f"{cur['name']}: a choice is waiting."
        else:
            now = f"Building {cur['name']}, {round(cur['frac'] * 100)}%, about {cur['cards_left']} cards to go."
        line = html.escape(f"Era {vm['era']['roman']}: {vm['era']['name']}. {now} Today {t['reviews']} of {t['goal']} cards.")
        cta = "Choose" if (cur and cur["choosing"]) or vm["dilemma"] else "Open"
    return f"""
<div style="margin:18px auto 6px;max-width:760px;padding:10px 16px;background:#040a07;color:#b8f5c8;
  border:1px solid #1f5a37;display:flex;gap:14px;align-items:center;text-align:left;
  font-family:'JetBrains Mono','IBM Plex Mono','SF Mono',Menlo,Consolas,monospace;font-size:12px">
  <div style="flex:1">
    <div style="color:#5cff9d;text-shadow:0 0 8px rgba(92,255,157,.35)">per_aspera_ad_astra</div>
    <div style="color:#7fbf95;margin-top:2px">&gt; {line}</div>
  </div>
  <button onclick="return pycmd('paaa:open')" style="background:transparent;color:#5cff9d;border:1px solid #5cff9d;
    padding:5px 11px;cursor:pointer;font-family:inherit;font-size:12px">[ {cta.lower()} ]</button>
</div>"""
