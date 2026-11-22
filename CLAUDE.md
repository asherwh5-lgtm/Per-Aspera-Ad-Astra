# Per Aspera ad Astra (Anki add-on)

An Anki desktop add-on game. The player's daily Anki reviews earn Fuel, Alloys and Research. They spend them to race rival teams to orbit, unite Earth, then take the solar system world by world (Act I ends at "Dominion of Sol"). Act II, the galaxy, is not built yet. Themes: humanity's survival and conquering Sol world by world, Roman/Latin tone. Inspired by Red Rising, but never use that series' names, castes (Colors), characters or terms (e.g. "Society", "Sovereign", "Institute").

## Layout
- `game/`: pure-Python rules. **Never import aqt/anki here.** `engine.py` has the state, economy, actions and view model; `ledger.py` turns the revlog into per-day counts; `content.py` loads `data/`.
- `data/*.json`: all game content (eras, projects, worlds, rivals, events). Prefer changing content here over changing code.
- `addon.py`: Anki side (hooks, Tools menu, deck-list strip, saving). `__init__.py` only imports it when running inside Anki.
- `ui/page.py` builds the HTML; `ui/web/` has the game page (vanilla HTML/CSS/JS, no build step); `ui/window.py` is the Qt dialog.
- `tools/simulate.py`: pacing simulator. `tools/build_preview.py`: browser prototype with sample saves. `tools/package.py`: builds the .ankiaddon.

## Rules that must hold
- Progress comes only from review **counts** (cards done, daily goal, streak). The player won't change how they grade cards, so never reward or punish which ease button was pressed.
- Reviews count live on desktop and from phones after sync, **never twice**: the state keeps `credited[day]`, and only the difference is paid out. Don't swap this for "last revlog id seen" (that misses late phone syncs).
- State is a JSON dict saved with `mw.col.set_config("per_aspera_ad_astra", ...)` so it syncs. Add new keys through `engine.new_state` and `engine.migrate` so old saves keep working.
- Pacing target: 100–200 reviews/day reaches Dominion of Sol in about 3–6 months. `tests/test_pacing.py` checks this. Run `python tools/simulate.py` after any balance change.
- The JS page holds no rules: it renders the view model and sends actions (`pycmd("paaa:" + JSON)`).
- The player makes the design calls. Ask before changing the direction of the game.

## Commands
- Tests: `python -m pytest`
- Pacing: `python tools/simulate.py 100 150 200`
- Prototype: `python tools/build_preview.py`, then open `preview/index.html`
- Package: `python tools/package.py`
