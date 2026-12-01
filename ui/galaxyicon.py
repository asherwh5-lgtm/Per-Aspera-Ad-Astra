"""A tiny pixel galaxy for the deck-list panel, drawn in the game's terminal style.

Two tilted spiral arms of pixels. Your conquests light the arms from the outer edge inward,
the way the campaign runs (Sol on the rim, then nearby stars, then the Galactic Core).
"""

import math
from typing import List, Tuple

W, H = 50, 20
DIM, LIT, CORE = "#2b7f4b", "#9dffc4", "#d2ffe0"
PER_ARM = 30
TURN = 1.2          # how far each arm winds, in half-turns


def dots(pct: float, won: bool = False, w: int = W, h: int = H) -> List[Tuple[int, int, int, str]]:
    """[(x, y, size, colour)] in pixels. pct is galaxy control, 0 to 100."""
    cx, cy = w / 2, h / 2
    rx, ry = w / 2 - 1, h / 2 - 1
    arm: List[Tuple[float, float, float]] = []          # (order from the rim, x, y)
    for a in range(2):
        for i in range(PER_ARM):
            t = 1 - i / (PER_ARM - 1)                      # 1 at the rim, 0 near the core
            r = .15 + .85 * t
            th = a * math.pi + t * TURN * math.pi
            arm.append((i + a * .5, cx + rx * r * math.cos(th), cy + ry * r * math.sin(th)))
    arm.sort(key=lambda p: p[0])
    lit = round(len(arm) * max(0.0, min(100.0, pct)) / 100)
    out = []
    seen = set()
    for k, (_, x, y) in enumerate(arm):
        px, py = int(round(x)), int(round(y))
        if (px, py) in seen:
            continue
        seen.add((px, py))
        out.append((px, py, 1, LIT if k < lit else DIM))
    core = CORE if won else DIM                          # the Core is the last world to fall
    out.append((int(cx) - 1, int(cy) - 1, 3, core))     # the Galactic Core
    return out


def svg(pct: float, won: bool = False, scale: int = 2) -> str:
    """The galaxy as crisp pixel SVG on a dark terminal screen."""
    px = "".join(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="{c}"/>' for x, y, s, c in dots(pct, won))
    return (f'<svg width="{W * scale}" height="{H * scale}" viewBox="0 0 {W} {H}" shape-rendering="crispEdges" '
            f'style="display:block">{px}</svg>')
