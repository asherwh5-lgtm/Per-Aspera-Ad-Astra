"""The game window: a non-modal Qt dialog holding an Anki webview."""

import json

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
        self.resize(1180, 780)
        restoreGeom(self, GEOM_KEY)
        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        self.web = AnkiWebView(parent=self, title="per_aspera_ad_astra")
        self.web.set_bridge_command(self._on_bridge_cmd, self)
        layout.addWidget(self.web)
        self.web.stdHtml(game_body(controller.view()), context=self)

    def push(self, vm) -> None:
        self.web.eval(f"window.PAAA && PAAA.render({to_js(vm)});")

    def toast(self, msg: str, err: bool = False) -> None:
        self.web.eval(f"window.PAAA && PAAA.toast({to_js(msg)}, {'true' if err else 'false'});")

    def _on_bridge_cmd(self, cmd: str):
        if not cmd.startswith("paaa:"):
            return None
        payload = cmd[len("paaa:"):]
        if payload == "open":
            return None
        try:
            action = json.loads(payload)
        except ValueError:
            return None
        ok, msg = self.controller.act(action)
        self.push(self.controller.view())
        self.toast(msg, err=not ok)
        return None

    def reject(self) -> None:
        saveGeom(self, GEOM_KEY)
        self.controller.on_window_closed()
        if hasattr(self.web, "cleanup"):
            self.web.cleanup()
        super().reject()
