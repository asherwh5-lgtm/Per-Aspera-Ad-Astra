"""The panel on Anki's deck list (pure Python, no Anki imports, so it can be tested).

A review calendar in the game's terminal style:
- past days are filled squares, brighter the more you reviewed;
- future days are striped squares, brighter the more cards fall due;
- hover any day for its date and count, click it to open those cards in the Browser.
Above it: today, due, streaks, averages and how much of the galaxy you control.
"""

import html
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

PAST_WEEKS = 52
FUTURE_WEEKS = 9
CELL, GAP = 11, 2
LEFT, TOP = 28, 16

PAST = ["#0a1f12", "#0f5a2c", "#1c8f47", "#33c968", "#8dffbd"]      # nothing, then four levels
FUTURE = [0, .28, .5, .75, 1.0]                                      # stripe strength for due cards
MONO = "'IBM Plex Mono','JetBrains Mono','SF Mono',Menlo,Consolas,monospace"


def _level(n: int, avg: float) -> int:
    """Shades are set around your own daily average, so the calendar suits light and heavy users."""
    if n <= 0:
        return 0
    if avg <= 0:
        return 4
    r = n / avg
    return 1 if r < .5 else 2 if r < 1 else 3 if r < 1.5 else 4


def _plural(n: int, word: str) -> str:
    return f"{n:,} {word}{'' if n == 1 else 's'}"


def calendar(past: Dict[int, int], due: Dict[int, int], today: int, today_date: date,
             weeks_past: int = PAST_WEEKS, weeks_future: int = FUTURE_WEEKS) -> str:
    """SVG calendar: columns are weeks (Monday at the top), past on the left, the next weeks on the right."""
    start = today - (weeks_past - 1) * 7 - today_date.weekday()
    end = today + weeks_future * 7 - today_date.weekday() - 1
    past_vals = [n for d, n in past.items() if start <= d < today and n > 0]
    avg_past = sum(past_vals) / len(past_vals) if past_vals else 0
    due_vals = [n for d, n in due.items() if today < d <= end and n > 0]
    avg_due = sum(due_vals) / len(due_vals) if due_vals else 0
    cells: List[str] = []
    months: List[str] = []
    last_month = None
    cols = weeks_past + weeks_future
    for w in range(cols):
        for dow in range(7):
            d = start + w * 7 + dow
            if d > end:
                break
            ago = today - d
            day = today_date - timedelta(days=ago)
            x, y = LEFT + w * (CELL + GAP), TOP + dow * (CELL + GAP)
            label = f"{day:%a} {day.day} {day:%b %Y}"
            if dow == 0 and day.month != last_month:
                last_month = day.month
                months.append(f'<text x="{x}" y="{TOP - 5}">{day:%b}</text>')
            if d < today:
                n = past.get(d, 0)
                fill = PAST[_level(n, avg_past)]
                cells.append(f'<rect class="pd" x="{x}" y="{y}" width="{CELL}" height="{CELL}" rx="2" fill="{fill}" '
                             f'data-k="past" data-ago="{ago}" data-t="{html.escape(label)}" data-n="{n}"/>')
            elif d == today:
                n, du = past.get(d, 0), due.get(d, 0)
                fill = PAST[_level(n, avg_past)] if n else PAST[0]
                cells.append(f'<rect class="pd today" x="{x - .5}" y="{y - .5}" width="{CELL + 1}" height="{CELL + 1}" rx="2" '
                             f'fill="{fill}" stroke="#d2ffe0" stroke-width="1.4" data-k="today" data-ago="0" '
                             f'data-t="Today, {html.escape(label)}" data-n="{n}" data-due="{du}"/>')
            else:
                n = due.get(d, 0)
                lvl = _level(n, avg_due)
                strength = FUTURE[lvl]
                cells.append(f'<rect class="pd" x="{x}" y="{y}" width="{CELL}" height="{CELL}" rx="2" fill="#06140b" '
                             f'stroke="#3be37c" stroke-opacity="{.18 + .55 * strength:.2f}" stroke-width="1" '
                             f'data-k="due" data-ahead="{-ago}" data-t="{html.escape(label)}" data-n="{n}"/>' +
                             (f'<rect x="{x + 1}" y="{y + 1}" width="{CELL - 2}" height="{CELL - 2}" fill="url(#paaaStripe)" '
                              f'opacity="{strength:.2f}" pointer-events="none"/>' if lvl else ""))
    # a thin "now" line between today and the future
    tw = (today - start) // 7
    nx = LEFT + (tw + 1) * (CELL + GAP) - GAP / 2
    width = LEFT + cols * (CELL + GAP)
    height = TOP + 7 * (CELL + GAP)
    days = "".join(f'<text x="0" y="{TOP + i * (CELL + GAP) + 9}">{t}</text>' for i, t in ((0, "Mon"), (2, "Wed"), (4, "Fri")))
    return (f'<svg class="paaa-cal" width="{width}" height="{height + 2}" viewBox="0 0 {width} {height + 2}" '
            f'font-size="9" fill="#4fbf7e" style="display:block;width:100%;height:auto">'
            f'<defs><pattern id="paaaStripe" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            f'<rect width="1.3" height="3" fill="#7dffb0"/></pattern></defs>'
            f'{days}{"".join(months)}'
            f'<line x1="{nx:.1f}" y1="{TOP - 3}" x2="{nx:.1f}" y2="{height}" stroke="#d2ffe0" stroke-opacity=".35" stroke-dasharray="2 2"/>'
            f'{"".join(cells)}</svg>')


SCRIPT = r"""
<script>
(function () {
  var cal = document.currentScript.parentNode.querySelector('.paaa-cal');
  var tip = document.getElementById('paaaTip');
  if (!cal || !tip) return;
  function fmt(n) { return Number(n).toLocaleString(); }
  function text(r) {
    var k = r.getAttribute('data-k'), n = +r.getAttribute('data-n'), t = r.getAttribute('data-t');
    var line;
    if (k === 'past') line = n ? fmt(n) + (n === 1 ? ' review' : ' reviews') : 'No reviews';
    else if (k === 'due') line = n ? fmt(n) + (n === 1 ? ' card due' : ' cards due') : 'Nothing due';
    else line = fmt(n) + ' reviewed, ' + fmt(+r.getAttribute('data-due')) + ' due';
    return '<b>' + t + '</b><span>' + line + '</span>';
  }
  cal.addEventListener('mousemove', function (e) {
    var r = e.target.closest ? e.target.closest('.pd') : null;
    if (!r) { tip.style.opacity = 0; return; }
    tip.innerHTML = text(r);
    tip.style.opacity = 1;
    var x = e.clientX + 14, y = e.clientY - 44;
    if (x + tip.offsetWidth > window.innerWidth - 8) x = e.clientX - tip.offsetWidth - 14;
    tip.style.left = x + 'px'; tip.style.top = Math.max(8, y) + 'px';
  });
  cal.addEventListener('mouseleave', function () { tip.style.opacity = 0; });
  cal.addEventListener('click', function (e) {
    var r = e.target.closest ? e.target.closest('.pd') : null;
    if (!r || typeof pycmd !== 'function') return;
    var k = r.getAttribute('data-k');
    if (k === 'due') pycmd('paaa:browse:due:' + r.getAttribute('data-ahead'));
    else pycmd('paaa:browse:past:' + r.getAttribute('data-ago'));
  });
})();
</script>"""

STYLE = """
<style>
.paaa-panel { margin: 18px auto 8px; max-width: 840px; padding: 14px 18px 16px; background: #030c07; color: #9dffc4;
  border: 1px solid #1f6a3c; text-align: left; font-family: MONO; font-size: 12px; box-shadow: 0 0 0 1px #000, 0 0 30px rgba(40,255,120,.05); }
.paaa-head { display: flex; align-items: center; gap: 12px; }
.paaa-title { flex: 1; color: #d2ffe0; letter-spacing: .04em; text-shadow: 0 0 8px rgba(80,255,150,.35); }
.paaa-title small { color: #4fbf7e; margin-left: 8px; }
.paaa-btn { background: transparent; color: #d2ffe0; border: 1px solid #5cff9d; padding: 4px 11px; cursor: pointer; font-family: inherit; font-size: 12px; }
.paaa-btn:hover { background: #9dffc4; color: #030c07; }
.paaa-stats { display: grid; grid-template-columns: repeat(7, 1fr); gap: 1px; margin: 12px 0 10px; background: #12341f; border: 1px solid #12341f; }
.paaa-stats div { background: #041009; padding: 7px 9px 6px; }
.paaa-stats b { display: block; font-size: 18px; font-weight: 500; color: #d2ffe0; line-height: 1.15; }
.paaa-stats span { font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase; color: #4fbf7e; }
.paaa-stats .gold b { color: #f2d792; }
.paaa-goal { display: flex; align-items: center; gap: 10px; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #4fbf7e; margin-bottom: 12px; }
.paaa-bar { flex: 1; height: 6px; background: repeating-linear-gradient(90deg,#123b22 0 3px,transparent 3px 4px); }
.paaa-bar i { display: block; height: 6px; background: repeating-linear-gradient(90deg,#9dffc4 0 3px,transparent 3px 4px); box-shadow: 0 0 6px rgba(80,255,150,.4); }
.paaa-cal .pd { cursor: pointer; transition: stroke .1s; }
.paaa-cal .pd:hover { stroke: #ffffff; stroke-width: 1.5; stroke-opacity: 1; }
.paaa-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; margin-top: 6px; font-size: 10px; color: #4fbf7e; }
.paaa-legend i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 2px; vertical-align: -1px; }
.paaa-legend .hint { margin-left: auto; }
.paaa-lines { margin-top: 10px; border-top: 1px solid #12341f; padding-top: 8px; }
.paaa-lines div { color: #6fd69a; margin-top: 2px; }
.paaa-lines .raid { color: #ff8a7a; text-shadow: 0 0 6px rgba(255,90,74,.4); }
#paaaTip { position: fixed; z-index: 99; pointer-events: none; opacity: 0; transition: opacity .08s; background: #020a05; color: #9dffc4;
  border: 1px solid #5cff9d; padding: 5px 9px; font-family: MONO; font-size: 11px; box-shadow: 0 4px 16px rgba(0,0,0,.5); white-space: nowrap; }
#paaaTip b { display: block; color: #d2ffe0; font-weight: 500; }
#paaaTip span { color: #9dffc4; }
@media (max-width: 720px) { .paaa-stats { grid-template-columns: repeat(4, 1fr); } }
</style>""".replace("MONO", MONO)


def legend() -> str:
    past = "".join(f'<i style="background:{c}"></i>' for c in PAST[1:])
    due = "".join(f'<i style="border:1px solid rgba(59,227,124,{.25 + .5 * s:.2f});background:repeating-linear-gradient(45deg,'
                  f'rgba(125,255,176,{s:.2f}) 0 1px,transparent 1px 3px)"></i>' for s in FUTURE[1:])
    return (f'<div class="paaa-legend"><span>Reviewed {past}</span><span>Due {due}</span>'
            f'<span class="hint">Hover a day for details. Click to see its cards.</span></div>')


def panel(st: Dict[str, Any], stats: Dict[str, float], due_today: int, past: Dict[int, int], due: Dict[int, int],
          today: int, today_date: date, won: bool, lines: List[str], raid: Optional[str], cta: str) -> str:
    def tile(value: str, label: str, cls: str = "") -> str:
        return f'<div class="{cls}"><b>{html.escape(value)}</b><span>{label}</span></div>'

    tiles = (tile(f"{st['today']:,}", "today") + tile(f"{due_today:,}", "due today") +
             tile(f"{int(stats.get('current', 0))}d", "streak") + tile(f"{int(stats.get('longest', 0))}d", "best streak") +
             tile(f"{int(stats.get('average', 0)):,}", "avg / day") + tile(f"{int(stats.get('studied_pct', 0))}%", "days studied") +
             tile(f"{st['galaxy']}%", "galaxy", "gold" if won else ""))
    extra = "".join(f'<div>&gt; {html.escape(t)}</div>' for t in lines)
    if raid:
        extra += f'<div class="raid">&#9650; {html.escape(raid)}</div>'
    return (f'{STYLE}<div class="paaa-panel">'
            f'<div class="paaa-head"><div class="paaa-title">per_aspera_ad_astra<small>review record</small></div>'
            f'<button class="paaa-btn" onclick="return pycmd(\'paaa:open\')">[ {cta} ]</button></div>'
            f'<div class="paaa-stats">{tiles}</div>'
            f'<div class="paaa-goal">daily goal {st["today"]} / {st["goal"]}<div class="paaa-bar"><i style="width:{st["goal_pct"]}%"></i></div></div>'
            f'<div style="overflow-x:auto">{calendar(past, due, today, today_date)}</div>{legend()}'
            f'{f"<div class=paaa-lines>{extra}</div>" if extra else ""}'
            f'<div id="paaaTip"></div>{SCRIPT}</div>')
