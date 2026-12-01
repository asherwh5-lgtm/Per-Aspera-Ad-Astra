"""The panel on Anki's deck list (pure Python, no Anki imports, so it can be tested).

A review calendar in the game's terminal style:
- past days are filled squares, brighter the more you reviewed;
- future days are striped squares, brighter the more cards fall due;
- hover any day for its date and count, click it to open those cards in the Browser.
Above it: today, due, streaks, averages and how much of the galaxy you control.

It sits on Anki's own background and borders (light or dark theme) like the deck table,
so only the squares and a few accents carry the game's green.
"""

import html
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

MONTHS_BACK = 11     # this month and the 11 before it
MONTHS_AHEAD = 2     # and the next two
MONTH_GAP = 4
CELL, GAP = 8, 1.5
LEFT, TOP = 24, 13

FUTURE = [0, .3, .55, .8, 1.0]                                       # stripe strength for due cards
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


def _add_months(d: date, k: int) -> date:
    m = d.month - 1 + k
    return date(d.year + m // 12, m % 12 + 1, 1)


def calendar(past: Dict[int, int], due: Dict[int, int], today: int, today_date: date,
             months_back: int = MONTHS_BACK, months_ahead: int = MONTHS_AHEAD) -> str:
    """SVG calendar: one block per month (weeks as columns, Monday at the top), a small gap between months,
    the past year on the left and the coming months on the right."""
    first = _add_months(today_date, -months_back)
    last = _add_months(today_date, months_ahead + 1) - timedelta(days=1)
    start = today - (today_date - first).days
    end = today + (last - today_date).days
    past_vals = [n for d, n in past.items() if start <= d < today and n > 0]
    avg_past = sum(past_vals) / len(past_vals) if past_vals else 0
    due_vals = [n for d, n in due.items() if today < d <= end and n > 0]
    avg_due = sum(due_vals) / len(due_vals) if due_vals else 0
    cells: List[str] = []
    months: List[str] = []
    col, x0 = -1, LEFT - (CELL + GAP)
    for d in range(start, end + 1):
        day = first + timedelta(days=d - start)
        dow = day.weekday()
        if day.day == 1:                      # new month: new column after a small gap
            col += 1
            x0 += CELL + GAP + (MONTH_GAP if d > start else 0)
            months.append(f'<text x="{x0}" y="{TOP - 4}">{day:%b}</text>')
        elif dow == 0:                        # new week
            col += 1
            x0 += CELL + GAP
        x, y = x0, TOP + dow * (CELL + GAP)
        ago = today - d
        label = f"{day:%a} {day.day} {day:%b %Y}"
        if d < today:
            n = past.get(d, 0)
            cells.append(f'<rect class="pd l{_level(n, avg_past)}" x="{x}" y="{y}" width="{CELL}" height="{CELL}" rx="2" '
                         f'data-k="past" data-ago="{ago}" data-t="{html.escape(label)}" data-n="{n}"/>')
        elif d == today:
            n, du = past.get(d, 0), due.get(d, 0)
            cells.append(f'<rect class="pd today l{_level(n, avg_past)}" x="{x}" y="{y}" width="{CELL}" height="{CELL}" rx="2" '
                         f'data-k="today" data-ago="0" '
                         f'data-t="Today, {html.escape(label)}" data-n="{n}" data-due="{du}"/>')
        else:
            n = due.get(d, 0)
            lvl = _level(n, avg_due)
            strength = FUTURE[lvl]
            cells.append(f'<rect class="pd fu" x="{x + .5}" y="{y + .5}" width="{CELL - 1}" height="{CELL - 1}" rx="2" '
                         f'stroke-opacity="{.3 + .6 * strength:.2f}" '
                         f'data-k="due" data-ahead="{-ago}" data-t="{html.escape(label)}" data-n="{n}"/>' +
                         (f'<rect x="{x + 1}" y="{y + 1}" width="{CELL - 2}" height="{CELL - 2}" rx="1" fill="url(#paaaStripe)" '
                          f'opacity="{strength:.2f}" pointer-events="none"/>' if lvl else ""))
    width = x0 + CELL
    height = TOP + 7 * (CELL + GAP)
    days = "".join(f'<text x="0" y="{TOP + i * (CELL + GAP) + 8}">{t}</text>' for i, t in ((0, "Mon"), (2, "Wed"), (4, "Fri")))
    return (f'<svg class="paaa-cal" width="{width}" height="{height}" viewBox="0 0 {width} {height}" '
            f'font-size="8" style="display:block;max-width:100%;height:auto">'
            f'<defs><pattern id="paaaStripe" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            f'<rect class="stripe" width="1.4" height="3"/></pattern></defs>'
            f'<g class="lbl">{days}{"".join(months)}</g>'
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
/* Light theme first, dark theme below. Anki's own variables where they exist (2.1.55+), plain fallbacks otherwise. */
.paaa-panel {
  --paaa-fg: var(--fg, var(--text-fg, #202020)); --paaa-sub: var(--fg-subtle, #6b6b6b); --paaa-line: var(--border-subtle, #dcdcdc);
  --paaa-accent: #1f8a4c; --paaa-raid: #c0392b;
  --paaa-l0: rgba(0,0,0,.07); --paaa-l1: #b5e8c6; --paaa-l2: #6fcf91; --paaa-l3: #2fa75c; --paaa-l4: #17703a; --paaa-due: #2fa75c;
  margin: 14px auto 6px; width: fit-content; max-width: min(800px, 96%); padding: 11px 14px 10px; box-sizing: border-box;
  color: var(--paaa-fg); text-align: left; font-size: 12px; line-height: 1.35;
  border: 1px solid var(--paaa-line); border-radius: var(--border-radius-medium, 12px); background: transparent;
}
.night-mode .paaa-panel, .nightMode .paaa-panel {
  --paaa-accent: #5fe394; --paaa-raid: #ff8a7a;
  --paaa-l0: rgba(255,255,255,.07); --paaa-l1: #164a2b; --paaa-l2: #1f7a43; --paaa-l3: #35b866; --paaa-l4: #8dffbd; --paaa-due: #5fe394;
}
.fancy .paaa-panel { background: var(--canvas-glass, transparent); }
.paaa-head { display: flex; align-items: center; gap: 16px; margin-bottom: 8px; }
.paaa-title { font-family: MONO; font-size: 11.5px; color: var(--paaa-accent); letter-spacing: .02em; }
.paaa-btn { background: none; color: var(--paaa-accent); border: 1px solid currentColor; border-radius: 6px; padding: 2px 9px;
  cursor: pointer; font-family: MONO; font-size: 11px; }
.paaa-btn:hover { background: var(--paaa-accent); color: var(--canvas, #fff); }
.paaa-stats { flex: 1; display: flex; flex-wrap: wrap; gap: 4px 16px; }
.paaa-stats div { white-space: nowrap; color: var(--paaa-sub); font-size: 11px; }
.paaa-stats b { color: var(--paaa-fg); font-size: 14px; font-weight: 600; margin-right: 3px; font-variant-numeric: tabular-nums; }
.paaa-stats .gold b { color: #b8913f; }
.paaa-goal { display: block; height: 2px; margin-top: 2px; background: var(--paaa-l0); border-radius: 1px; }
.paaa-goal i { display: block; height: 2px; background: var(--paaa-accent); border-radius: 1px; }
.paaa-cal .lbl { fill: var(--paaa-sub); }
.paaa-cal .l0 { fill: var(--paaa-l0); } .paaa-cal .l1 { fill: var(--paaa-l1); } .paaa-cal .l2 { fill: var(--paaa-l2); }
.paaa-cal .l3 { fill: var(--paaa-l3); } .paaa-cal .l4 { fill: var(--paaa-l4); }
.paaa-cal .fu { fill: transparent; stroke: var(--paaa-due); stroke-width: 1; }
.paaa-cal .stripe { fill: var(--paaa-due); }
.paaa-cal .today { stroke: var(--paaa-fg); stroke-width: 1.3; }
.paaa-cal .pd { cursor: pointer; }
.paaa-cal .pd:hover { stroke: var(--paaa-fg); stroke-width: 1.5; stroke-opacity: 1; }
.paaa-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; margin-top: 5px; font-size: 10px; color: var(--paaa-sub); }
.paaa-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-left: 2px; vertical-align: -1px; }
.paaa-legend .hint { margin-left: auto; }
.paaa-foot { display: flex; align-items: flex-end; gap: 12px; margin-top: 8px; }
.paaa-lines { flex: 1; font-size: 11px; color: var(--paaa-sub); }
.paaa-gal { display: flex; align-items: center; gap: 8px; padding: 4px 10px 4px 6px; background: #030c07; border: 1px solid #1f6a3c;
  border-radius: 6px; font-family: MONO; font-size: 10px; color: #4fbf7e; }
.paaa-gal b { display: block; font-size: 13px; font-weight: 500; color: #d2ffe0; text-shadow: 0 0 6px rgba(80,255,150,.4); }
.paaa-gal.won b { color: #f2d792; }
.paaa-lines .raid { color: var(--paaa-raid); }
#paaaTip { position: fixed; z-index: 99; pointer-events: none; opacity: 0; transition: opacity .08s; white-space: nowrap;
  background: var(--canvas-elevated, #fff); color: var(--paaa-fg); border: 1px solid var(--border, #ccc); border-radius: 6px;
  padding: 4px 8px; font-size: 11px; box-shadow: 0 3px 12px rgba(0,0,0,.18); }
#paaaTip b { display: block; font-weight: 600; }
#paaaTip span { color: var(--paaa-sub); }
</style>""".replace("MONO", MONO)


def legend() -> str:
    past = "".join(f'<i style="background:var(--paaa-l{i})"></i>' for i in range(1, 5))
    due = "".join(f'<i style="box-shadow:inset 0 0 0 1px var(--paaa-due);opacity:{.4 + .6 * st:.2f};'
                  f'background:repeating-linear-gradient(45deg,var(--paaa-due) 0 1px,transparent 1px 3px)"></i>' for st in FUTURE[1:])
    return (f'<div class="paaa-legend"><span>Reviewed{past}</span><span>Due{due}</span>'
            f'<span class="hint">Hover a day for details, click to see its cards</span></div>')


def panel(st: Dict[str, Any], stats: Dict[str, float], due_today: int, past: Dict[int, int], due: Dict[int, int],
          today: int, today_date: date, won: bool, lines: List[str], raid: Optional[str], cta: str) -> str:
    def stat(value: str, label: str, cls: str = "", inner: str = "") -> str:
        return f'<div class="{cls}"><b>{html.escape(value)}</b>{label}{inner}</div>'

    goal = f'<span class="paaa-goal"><i style="width:{st["goal_pct"]}%"></i></span>'
    stats_html = (stat(f"{st['today']:,}", f"/ {st['goal']} today", inner=goal) + stat(f"{due_today:,}", "due") +
                  stat(f"{int(stats.get('current', 0))}d", "streak"))
    from .galaxyicon import svg as galaxy_svg
    galaxy = (f'<div class="paaa-gal{" won" if won else ""}" title="Galaxy control: lights from the rim to the Core">'
              f'{galaxy_svg(st["galaxy"], won)}<span><b>{st["galaxy"]}%</b>galaxy</span></div>')
    extra = "".join(f'<div>&gt; {html.escape(t)}</div>' for t in lines)
    if raid:
        extra += f'<div class="raid">&#9650; {html.escape(raid)}</div>'
    return (f'{STYLE}<div class="paaa-panel">'
            f'<div class="paaa-head"><div class="paaa-title">Per Aspera ad Astra</div><div class="paaa-stats">{stats_html}</div>'
            f'<button class="paaa-btn" onclick="return pycmd(\'paaa:open\')">{cta}</button></div>'
            f'<div style="overflow-x:auto">{calendar(past, due, today, today_date)}</div>'
            f'<div class="paaa-foot"><div class="paaa-lines">{extra}</div>{galaxy}</div>'
            f'<div id="paaaTip"></div>{SCRIPT}</div>')
