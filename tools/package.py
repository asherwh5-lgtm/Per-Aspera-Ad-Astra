"""Builds dist/per_aspera_ad_astra.ankiaddon for installing or uploading to AnkiWeb.

Usage:  python tools/package.py
Install it in Anki with Tools > Add-ons > Install from file.
"""

import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INCLUDE_DIRS = ["game", "ui"]
INCLUDE_FILES = ["__init__.py", "addon.py", "manifest.json", "config.json", "config.md", "LICENSE"]


def main() -> None:
    out_dir = os.path.join(ROOT, "dist")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, "per_aspera_ad_astra.ankiaddon")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in INCLUDE_FILES:
            z.write(os.path.join(ROOT, f), f)
        for d in INCLUDE_DIRS:
            for folder, _, files in os.walk(os.path.join(ROOT, d)):
                if "__pycache__" in folder:
                    continue
                for f in files:
                    full = os.path.join(folder, f)
                    z.write(full, os.path.relpath(full, ROOT))
    print("Built", out)


if __name__ == "__main__":
    main()
