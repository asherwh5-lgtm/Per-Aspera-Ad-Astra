"""Guards the agreed pacing: 100-200 reviews/day reaches Dominion of Sol in ~3-6 months."""

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))
from simulate import simulate  # noqa: E402


@pytest.mark.parametrize("approach", ["iron", "reason", "concord"])
def test_pacing_window(approach):
    _, days_100, _ = simulate(100, approach)
    _, days_200, _ = simulate(200, approach)
    assert days_100 is not None and 120 <= days_100 <= 200, days_100
    assert days_200 is not None and 75 <= days_200 <= 125, days_200
