"""A thin bar along the bottom of Anki's main window, on every screen, while the game is closed.

Shows today's cards against the daily goal, a little galaxy that lights up as you conquer it, the next build and any raid.
Click it to open the game.
"""

from aqt import mw
from aqt.qt import QColor, QCursor, QHBoxLayout, QLabel, QPainter, QProgressBar, Qt, QWidget

from .galaxyicon import H as GAL_H, W as GAL_W, dots

STYLE = """
#paaaBar { background: #030c07; border-top: 1px solid #1f6a3c; }
#paaaBar QLabel { color: #9dffc4; font-family: "IBM Plex Mono", "SF Mono", Menlo, Consolas, monospace; font-size: 11px; }
#paaaBar QLabel#paaaTitle { color: #d2ffe0; }
#paaaBar QLabel#paaaRaid { color: #ff8a7a; }
#paaaBar QLabel#paaaMuted { color: #4fbf7e; }
#paaaBar QProgressBar { background: #0b2414; border: 1px solid #1f6a3c; border-radius: 0; }
#paaaBar QProgressBar::chunk { background: #5cff9d; }
"""


def _bar(name: str, width: int) -> QProgressBar:
    b = QProgressBar()
    b.setObjectName(name)
    b.setRange(0, 100)
    b.setTextVisible(False)
    b.setFixedSize(width, 8)
    return b


class GalaxyIcon(QWidget):
    """A tiny pixel galaxy: the arms light up as you conquer, from the rim to the Core."""

    def __init__(self):
        super().__init__()
        self.pct, self.won = 0.0, False
        self.setFixedSize(GAL_W, GAL_H)

    def set_progress(self, pct: float, won: bool) -> None:
        if (pct, won) != (self.pct, self.won):
            self.pct, self.won = pct, won
            self.update()

    def paintEvent(self, event) -> None:  # noqa: N802 - Qt name
        p = QPainter(self)
        for x, y, size, colour in dots(self.pct, self.won):
            p.fillRect(x, y, size, size, QColor(colour))
        p.end()


class StatusBar(QWidget):
    def __init__(self, controller):
        super().__init__(mw)
        self.controller = controller
        self.setObjectName("paaaBar")
        self.setAttribute(Qt.WidgetAttribute.WA_StyledBackground, True)
        self.setStyleSheet(STYLE)
        self.setFixedHeight(24)
        self.setCursor(QCursor(Qt.CursorShape.PointingHandCursor))
        self.setToolTip("Per Aspera ad Astra: click to open the game")
        lay = QHBoxLayout(self)
        lay.setContentsMargins(10, 2, 10, 2)
        lay.setSpacing(8)
        title = QLabel("Per Aspera ad Astra")
        title.setObjectName("paaaTitle")
        self.goal = _bar("paaaGoal", 110)
        self.today = QLabel()
        self.galaxy = GalaxyIcon()
        self.galaxy_lbl = QLabel()
        self.info = QLabel()
        self.info.setObjectName("paaaMuted")
        self.raid = QLabel()
        self.raid.setObjectName("paaaRaid")
        for w in (title, self.goal, self.today, self.galaxy, self.galaxy_lbl, self.info):
            lay.addWidget(w)
        lay.addStretch(1)
        lay.addWidget(self.raid)

    def show_status(self, st) -> None:
        self.goal.setValue(int(st["goal_pct"]))
        self.today.setText(f"{st['today']} / {st['goal']} today")
        self.galaxy.set_progress(float(st["galaxy"]), bool(st.get("won")))
        self.galaxy_lbl.setText(f"{st['galaxy']}% galaxy")
        bits = []
        if st["waiting"]:
            bits.append(f"{st['waiting']} waiting")
        if st["job"]:
            j = st["job"]
            bits.append(f"{j['name']}: " + ("ready" if j["left"] == 0 else f"{j['left']} cards"))
        if not st["started"]:
            bits.append("click to start")
        self.info.setText("   ".join(bits))
        r = st["raid"]
        self.raid.setText("" if r is None else ("▲ Raid tonight: shields full" if r == 0 else f"▲ Raid tonight: {r} cards to full shields"))

    def mousePressEvent(self, event) -> None:  # noqa: N802 - Qt name
        self.controller.open_window()
