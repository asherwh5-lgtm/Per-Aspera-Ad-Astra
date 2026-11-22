"""Builds preview/index.html: the real game page with sample saves.

The saves are produced by the real engine (simulated days of reviews), so the
numbers are what you'd actually see. Buttons don't act outside Anki.

Usage:  python tools/build_preview.py
"""

import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))

from game import engine  # noqa: E402
from game.content import load_content  # noqa: E402
from simulate import simulate  # noqa: E402
from ui.page import game_body, strip_html, to_js  # noqa: E402

C = load_content()
CFG = {"daily_goal": 100, "streak_min_reviews": 10}
START = 20_000


def scenario(days: int, per_day: int, approach: str, today_count: int, name: str):
    """Play `days` full days, then a partly-finished current day."""
    _, _, s = simulate(per_day, approach, max_days=days, start=START, name=name, stop_on_complete=False)
    today = START + days
    s["event"] = None
    engine.credit_reviews(s, C, {today: today_count}, today, CFG)
    return engine.view_model(s, C, today, CFG)


def fresh():
    s = engine.new_state(START)
    engine.credit_reviews(s, C, {START: 45}, START, CFG)
    return engine.view_model(s, C, START, CFG)


SCENARIOS = [
    ("New player", fresh),
    ("Day 7", lambda: scenario(6, 140, "reason", 62, "The Ascendant Works")),
    ("Day 15", lambda: scenario(14, 150, "iron", 40, "Iron Meridian")),
    ("Day 40", lambda: scenario(39, 150, "concord", 84, "House of the Long Dawn")),
    ("Day 60", lambda: scenario(59, 150, "reason", 150, "The Ascendant Works")),
    ("Day 120", lambda: scenario(119, 180, "concord", 30, "House of the Long Dawn")),
]

SWITCHER = """
<div id="pv" style="position:fixed;right:12px;bottom:12px;z-index:30;background:#0a0e26;border:1px solid #d9b45a;
  border-radius:6px;padding:8px 10px;font:13px Optima,Candara,'Segoe UI',sans-serif;color:#ebe3cc;max-width:330px">
  <div style="color:#d9b45a;margin-bottom:4px">Prototype: sample saves</div>
  <select id="pvSel" style="width:100%;padding:4px;background:#141b40;color:#ebe3cc;border:1px solid #2e3a74"></select>
  <label style="display:block;margin-top:6px"><input type="checkbox" id="pvStrip"> Show the deck-list band</label>
  <div id="pvStripBox" style="display:none;margin-top:6px;background:#f2f2f2;border-radius:4px;padding:2px 6px"></div>
  <div style="color:#a7a6b8;margin-top:6px;font-size:12px">Buttons only work inside Anki.</div>
</div>
<script>
(function(){
  var S = /*SCENARIOS*/;
  var sel = document.getElementById('pvSel');
  S.forEach(function(s, i){ var o = document.createElement('option'); o.value = i; o.textContent = s.name; sel.appendChild(o); });
  function show(i){ PAAA.render(S[i].vm); document.getElementById('pvStripBox').innerHTML = S[i].strip; }
  sel.onchange = function(){ show(+sel.value); };
  document.getElementById('pvStrip').onchange = function(e){ document.getElementById('pvStripBox').style.display = e.target.checked ? 'block' : 'none'; };
  window.pycmd = function(cmd){
    var a = {}; try { a = JSON.parse(cmd.slice(5)); } catch (e) {}
    var verb = {found:'Found your team', build:'Build', claim:'Take this world', absorb:'Bring in this team', event:'Make this decision'}[a.type] || 'That';
    PAAA.toast(verb + ' works inside Anki. This prototype only shows sample saves.');
  };
  var start = +(location.hash.slice(1) || 0);
  sel.value = start; show(start);
})();
</script>
"""


def main() -> None:
    data = []
    for name, fn in SCENARIOS:
        vm = fn()
        label = name + (": found your team" if not vm["founded"] else f", Era {vm['era']['roman']}: {vm['era']['name']}")
        if vm["founded"] and vm["era"]["id"] == 1 and vm["orbit_reached"]:
            label += " (in orbit, rivals to bring in)"
        data.append({"name": label, "vm": vm, "strip": strip_html(vm)})
    body = game_body(data[0]["vm"])
    page = ("<!DOCTYPE html><html lang=\"en-GB\"><head><meta charset=\"utf-8\">"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
            "<title>Per Aspera ad Astra: prototype</title></head><body>"
            + body + SWITCHER.replace("/*SCENARIOS*/", to_js(data)) + "</body></html>")
    out_dir = os.path.join(ROOT, "preview")
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(page)
    for name, d in zip(SCENARIOS, data):
        vm = d["vm"]
        print(f"{d['name']:<55} era {vm['era']['roman']:<3} worlds {vm['worlds_held']:>2} "
              f"res {vm['resources']} event={'yes' if vm['event'] else 'no'}")


if __name__ == "__main__":
    main()
