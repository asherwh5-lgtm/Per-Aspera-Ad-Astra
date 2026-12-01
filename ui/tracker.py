"""The review tracker: a small floating strip near the bottom of the review screen.

Only progress that matters while studying, each as a named bar: the next build, the daily goal,
and the raid shields on raid days. Pure Python apart from the strings, so it can be tested.
"""

import json
from typing import Any, Dict, List

MONO = "'IBM Plex Mono','JetBrains Mono','SF Mono',Menlo,Consolas,monospace"


def items(st: Dict[str, Any]) -> List[Dict[str, Any]]:
    """[{name, pct, text, kind}] from page.status(). kind is "build", "goal" or "raid"."""
    out: List[Dict[str, Any]] = []
    j = st.get("job")
    if j:
        total = max(int(j.get("total") or 0), int(j["left"]), 1)
        out.append({"name": f"{j['name']} Lv {j['to']}", "pct": round(100 * (total - j["left"]) / total),
                    "text": "ready" if j["left"] == 0 else f"{j['left']} cards", "kind": "build"})
    out.append({"name": "Daily goal", "pct": st["goal_pct"], "text": f"{st['today']} / {st['goal']}", "kind": "goal"})
    if st.get("raid") is not None and st.get("raid_need"):
        need = st["raid_need"]
        out.append({"name": "Raid shields", "pct": round(100 * (need - st["raid"]) / need),
                    "text": "full" if st["raid"] == 0 else f"{st['raid']} cards", "kind": "raid"})
    return out


def update_js(entries: List[Dict[str, Any]]) -> str:
    return f"window.paaaTrack && paaaTrack({json.dumps(entries)});"


# Added once to the review screen. It sits outside the card, so it stays while cards change.
HTML = """
<style>
#paaaTrack { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 50; display: none; gap: 16px;
  padding: 7px 14px 8px; background: rgba(3,12,7,.94); border: 1px solid #1f6a3c; border-radius: 8px; cursor: pointer;
  font: 11px MONO; color: #9dffc4; box-shadow: 0 4px 18px rgba(0,0,0,.35); white-space: nowrap; user-select: none; }
#paaaTrack.on { display: flex; }
#paaaTrack:hover { border-color: #5cff9d; }
#paaaTrack .t { min-width: 150px; }
#paaaTrack .n { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 4px; }
#paaaTrack .n b { font-weight: 500; color: #d2ffe0; overflow: hidden; text-overflow: ellipsis; }
#paaaTrack .bar { height: 5px; background: repeating-linear-gradient(90deg,#123b22 0 3px,transparent 3px 4px); }
#paaaTrack .bar i { display: block; height: 5px; background: repeating-linear-gradient(90deg,#9dffc4 0 3px,transparent 3px 4px);
  box-shadow: 0 0 6px rgba(80,255,150,.45); transition: width .3s; }
#paaaTrack .raid, #paaaTrack .raid b { color: #ff8a7a; }
#paaaTrack .raid .bar { background: repeating-linear-gradient(90deg,#3b1512 0 3px,transparent 3px 4px); }
#paaaTrack .raid .bar i { background: repeating-linear-gradient(90deg,#ff8a7a 0 3px,transparent 3px 4px); box-shadow: 0 0 6px rgba(255,90,74,.45); }
body::after { content: ""; display: block; height: 64px; }
</style>
<div id="paaaTrack" title="Per Aspera ad Astra: open the game" onclick="pycmd('paaa:open')"></div>
<script>
function paaaTrack(list) {
  var el = document.getElementById('paaaTrack');
  if (!el) return;
  el.textContent = '';
  (list || []).forEach(function (t) {
    var box = document.createElement('div'); box.className = 't ' + t.kind;
    var n = document.createElement('div'); n.className = 'n';
    var b = document.createElement('b'); b.textContent = t.name;
    var s = document.createElement('span'); s.textContent = t.text;
    n.appendChild(b); n.appendChild(s);
    var bar = document.createElement('div'); bar.className = 'bar';
    var i = document.createElement('i'); i.style.width = Math.max(0, Math.min(100, t.pct)) + '%';
    bar.appendChild(i); box.appendChild(n); box.appendChild(bar); el.appendChild(box);
  });
  el.classList.toggle('on', !!(list && list.length));
}
</script>""".replace("MONO", MONO)
