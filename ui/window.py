"""The game window: its own top-level window holding an Anki webview.

It has no parent window, so Anki's main window can come in front of it, and it gets the usual
minimise, maximise/full screen and close buttons plus its own taskbar/Dock entry.
"""

from aqt import mw
from aqt.qt import QDialog, QEvent, Qt, QVBoxLayout
from aqt.utils import restoreGeom, saveGeom
from aqt.webview import AnkiWebView

from .page import game_body, to_js

GEOM_KEY = "per_aspera_ad_astra_window"


class GameWindow(QDialog):
    def __init__(self, controller):
        super().__init__(None)
        flags = (Qt.WindowType.Window | Qt.WindowType.WindowTitleHint | Qt.WindowType.WindowSystemMenuHint |
                 Qt.WindowType.WindowMinimizeButtonHint | Qt.WindowType.WindowMaximizeButtonHint |
                 Qt.WindowType.WindowCloseButtonHint)
        if hasattr(Qt.WindowType, "WindowFullscreenButtonHint"):
            flags |= Qt.WindowType.WindowFullscreenButtonHint
        self.setWindowFlags(flags)
        if mw is not None and hasattr(mw, "windowIcon"):
            self.setWindowIcon(mw.windowIcon())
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
        elif cmd == "paaa:win:full":
            self.toggle_full_screen()
        elif cmd == "paaa:win:min":
            self.showMinimized()
        return None

    def toggle_full_screen(self) -> None:
        if self.isFullScreen():
            self.showNormal()
        else:
            self.showFullScreen()

    def changeEvent(self, event) -> None:  # noqa: N802 - Qt name
        """Keep the page's Full screen button right however full screen was entered or left."""
        if event.type() == QEvent.Type.WindowStateChange:
            self.web.eval(f"window.PAAA && PAAA.setFull({'true' if self.isFullScreen() else 'false'});")
        super().changeEvent(event)

    def keyPressEvent(self, event) -> None:  # noqa: N802 - Qt name
        """Escape leaves full screen first, rather than closing the game."""
        if event.key() == Qt.Key.Key_Escape and self.isFullScreen():
            self.showNormal()
            return
        super().keyPressEvent(event)

    def reject(self) -> None:
        if self.isFullScreen():
            self.showNormal()
        saveGeom(self, GEOM_KEY)
        self.controller.on_window_closed()
        if hasattr(self.web, "cleanup"):
            self.web.cleanup()
        super().reject()
