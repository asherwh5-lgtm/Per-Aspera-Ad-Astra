"""The .ankiaddon file is complete, clean and installable."""

import json
import os
import re
import subprocess
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_EXPORTS = r"ui/web/.*\.(css|js|ttf)"   # must match addon.py


def build():
    subprocess.run([sys.executable, os.path.join(ROOT, "tools", "package.py")], check=True, capture_output=True)
    return zipfile.ZipFile(os.path.join(ROOT, "dist", "per_aspera_ad_astra.ankiaddon"))


def test_package_contents():
    z = build()
    names = z.namelist()
    for need in ["__init__.py", "addon.py", "manifest.json", "config.json", "config.md", "LICENSE",
                 "game/ledger.py", "ui/page.py", "ui/window.py", "ui/web/index.html", "ui/web/econ.js",
                 "ui/web/game.js", "ui/web/audio.js", "ui/web/style.css", "ui/web/fonts/VT323-Regular.ttf"]:
        assert need in names, need
    assert not any("__pycache__" in n or n.endswith(".pyc") for n in names)
    assert not any(n.startswith(("tests/", "tools/", "dist/", ".")) for n in names)
    manifest = json.loads(z.read("manifest.json"))
    assert manifest["package"] and manifest["name"] and manifest["min_point_version"] >= 50
    # Anki's docs: folder names should use only a-z and 0-9
    assert re.fullmatch(r"[a-z0-9]+", manifest["package"]), manifest["package"]
    # the earlier test builds used another folder name: installing this one disables that copy
    assert "per_aspera_ad_astra" in manifest.get("conflicts", [])
    assert not any(k.startswith("_") for k in json.loads(z.read("config.json")))   # reserved by Anki


def test_web_files_are_exported():
    src = open(os.path.join(ROOT, "addon.py"), encoding="utf-8").read()
    assert WEB_EXPORTS in src
    z = build()
    css = z.read("ui/web/style.css").decode()
    html = z.read("ui/web/index.html").decode()
    refs = ["ui/web/" + u for u in re.findall(r'url\("([^"]+)"\)', css)]
    refs += ["ui/web/" + u for u in re.findall(r'<script src="([^"]+)"', html)] + ["ui/web/style.css"]
    for r in refs:
        assert r in z.namelist(), r
        assert re.fullmatch(WEB_EXPORTS, r[len(""):]), r


def test_no_outside_network_requests():
    z = build()
    for n in z.namelist():
        if n.endswith((".js", ".css", ".html", ".py")):
            text = z.read(n).decode("utf-8")
            urls = [u for u in re.findall(r"https?://[^\s\"')]+", text) if "w3.org" not in u]
            assert not urls, (n, urls)
