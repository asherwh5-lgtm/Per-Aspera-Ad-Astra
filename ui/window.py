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
        self._allow_sound()
        layout.addWidget(self.web)
        base = controller.web_base()
        self.web.stdHtml(game_body(base, controller.boot()), css=[f"{base}/style.css"], context=self)

    def _allow_sound(self) -> None:
        """Let the game's music start without waiting for a click (it can still be turned off in Settings)."""
        try:
            if hasattr(self.web, "setPlaybackRequiresGesture"):
                self.web.setPlaybackRequiresGesture(False)
            else:
                from aqt.qt import QWebEngineSettings
                self.web.settings().setAttribute(QWebEngineSettings.WebAttribute.PlaybackRequiresUserGesture, False)
        except Exception:  # noqa: BLE001 - sound is optional
            pass

    def push_counts(self, today: int, counts) -> None:
        """Send review counts per Anki day; the page pays out only what is new."""
        self.web.eval(f"window.PAAA && PAAA.sync({int(today)}, {to_js({str(k): v for k, v in counts.items()})});")

    def _on_bridge_cmd(self, cmd: str):
        if cmd.startswith("paaa:save:"):
            self.controller.save_from_page(cmd[len("paaa:save:"):])
        elif cmd.startswith("paaa:open:"):
            url = cmd[len("paaa:open:"):]
            if url.startswith("mailto:"):
                from aqt.utils import openLink
                openLink(url)
        elif cmd.startswith("paaa:copy:"):
            from aqt.qt import QApplication
            QApplication.clipboard().setText(cmd[len("paaa:copy:"):])
        elif cmd.startswith("paaa:opt:"):
            _, _, key, value = cmd.split(":", 3)
            self.controller.set_option(key, value == "1")
        elif cmd.startswith("paaa:testmode:"):
            self.controller.set_test_mode(cmd.endswith("1"))
        return None

    def reject(self) -> None:
        saveGeom(self, GEOM_KEY)
        self.controller.on_window_closed()
        if hasattr(self.web, "cleanup"):
            self.web.cleanup()
        super().reject()
