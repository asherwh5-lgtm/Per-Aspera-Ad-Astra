"""Per Aspera ad Astra — an Anki add-on game. See addon.py for the Anki side
and game/ for the rules.

The guard below lets the test suite import this folder without Anki
installed; inside Anki, `aqt` is always available.
"""

try:
    import aqt as _aqt
    _IN_ANKI = hasattr(_aqt, "mw")
except ImportError:  # running tests outside Anki
    _IN_ANKI = False

if _IN_ANKI:
    from .addon import controller  # noqa: F401  (registers hooks and the Tools menu item)
