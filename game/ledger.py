"""Turns Anki's review log into per-day review counts.

Anki stores every answer in the `revlog` table; each row's id is the
millisecond timestamp of the answer. Phone reviews (AnkiMobile/AnkiDroid)
arrive in the same table when you sync, with their original timestamps.

So instead of remembering "the last review id we saw" (which would miss
phone reviews that sync later with older timestamps), the game remembers how
many reviews it has already credited *for each Anki day* and pays out only
the difference. Re-reading the log is therefore always safe: nothing is ever
counted twice, and late-syncing reviews are still picked up.
"""

from typing import Dict, Iterable, Tuple

MS_PER_DAY = 86_400_000

# revlog.type: 0=learn 1=review 2=relearn 3=filtered/cram 4=manual 5=rescheduled
COUNTED_TYPES = (0, 1, 2, 3)

# SQL used by the Anki side. Parameters: (next_day_cutoff_ms, window_start_ms).
# Groups answers by "days ago" relative to Anki's own day rollover.
COUNTS_SQL = (
    "select (? - id - 1) / {ms} as ago, count() from revlog "
    "where id >= ? and ease > 0 and type in (0, 1, 2, 3) group by ago"
).format(ms=MS_PER_DAY)

TODAY_SQL = "select count() from revlog where id >= ? and ease > 0 and type in (0, 1, 2, 3)"


def counts_from_rows(rows: Iterable[Tuple[int, int]], today: int) -> Dict[int, int]:
    """Convert (days_ago, count) rows into {anki_day_number: count}."""
    out: Dict[int, int] = {}
    for ago, count in rows:
        if ago is None or ago < 0:
            continue
        day = today - int(ago)
        out[day] = out.get(day, 0) + int(count)
    return out


def window_start_ms(day_cutoff_s: int, days_back: int) -> int:
    """Millisecond timestamp for the start of the day `days_back` days ago."""
    return (day_cutoff_s - 86_400 * (days_back + 1)) * 1000


def today_start_ms(day_cutoff_s: int) -> int:
    return (day_cutoff_s - 86_400) * 1000


def waiting(state, counts: Dict[int, int], today: int) -> int:
    """Reviews in the log that the game has not paid out yet."""
    if not state or state.get("ankiDay") is None:
        return int(counts.get(today, 0))
    credited = state.get("credited") or {}
    return sum(max(0, int(n) - int(credited.get(str(d), 0))) for d, n in counts.items())


def study_stats(counts: Dict[int, int], today: int) -> Dict[str, float]:
    """Heatmap figures from per-day counts: total, days studied, current and longest streak, daily average.

    The current streak still counts if today has no reviews yet (it runs to yesterday)."""
    days = sorted(d for d, n in counts.items() if n > 0)
    total = sum(n for n in counts.values() if n > 0)
    longest = run = 0
    prev = None
    for d in days:
        run = run + 1 if prev is not None and d == prev + 1 else 1
        longest = max(longest, run)
        prev = d
    studied = set(days)
    current, d = 0, today if today in studied else today - 1
    while d in studied:
        current += 1
        d -= 1
    span = (today - days[0] + 1) if days else 0
    return {"total": total, "studied": len(days), "current": current, "longest": longest,
            "average": round(total / span) if span else 0, "span": span}
