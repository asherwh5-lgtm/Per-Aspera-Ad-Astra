"""Runs the JavaScript rules tests (tests/rules.test.js) with Node, if it is installed."""

import os
import shutil
import subprocess

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is not installed")
def test_rules_js():
    r = subprocess.run(["node", "--test", os.path.join(ROOT, "tests", "rules.test.js")],
                       capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0, r.stdout + r.stderr
