"""The game window: a non-modal Qt dialog holding an Anki webview."""

from aqt import mw
from aqt.qt import QDialog, QVBoxLayout
from aqt.utils import restoreGeom, saveGeom
from aqt.webview import AnkiWebView

from .page import game_body, to_js

GEOM_KEY = "per_aspera_ad_astra_window"


class GameWindow(QDialog):
    def __init__(self, controller):
        super().__init__(mw)
        self.controller = controller
        self.setWindowTitle("Per Aspera ad Astra")
        self.resize(1280, 820)
        restoreGeom(self, GEOM_KEY)
        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        self.web = AnkiWebView(parent=self, title="per_aspera_ad_astra")
        self.web.set_bridge_command(self._on_bridge_cmd, self)
        layout.addWidget(self.web)
        base = controller.web_base()
        self.web.stdHtml(game_body(base, controller.boot()), css=[f"{base}/style.css"], context=self)

    def push_counts(self, today: int, counts) -> None:
        """Send review counts per Anki day; the page pays out only what is new."""
        self.web.eval(f"window.PAAA && PAAA.sync({int(today)}, {to_js({str(k): v for k, v in counts.items()})});")

    def _on_bridge_cmd(self, cmd: str):
        if cmd.startswith("paaa:save:"):
            self.controller.save_from_page(cmd[len("paaa:save:"):])
        elif cmd.startswith("paaa:testmode:"):
            self.controller.set_test_mode(cmd.endswith("1"))
        return None

    def reject(self) -> None:
        saveGeom(self, GEOM_KEY)
        self.controller.on_window_closed()
        if hasattr(self.web, "cleanup"):
            self.web.cleanup()
        super().reject()
