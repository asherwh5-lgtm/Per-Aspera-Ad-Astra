# Per Aspera ad Astra (Anki add-on)

An Anki desktop add-on game, played like a tycoon (Clash of Clans, FarmVille, DragonVale). Every card the player reviews earns **credits**. Credits buy buildings and warships, buildings finish as more cards are reviewed, and fleets conquer worlds: the rest of Sol, then nearby stars, then the Galactic Core. A commander levels up with lifetime cards, collectible crew come from recruit pods, and computer-generated raids are blocked by studying on raid day. Roman/Latin tone. Inspired by Red Rising, but never use that series' names, castes (Colors), characters or terms (e.g. "Society", "Sovereign", "Institute").

## Layout
- `ui/web/econ.js`: **all game rules** (economy, buildings, crew, raids, conquest, Anki-day syncing). No drawing. Runs in the page and in Node (tests, simulator).
- `ui/web/game.js`: drawing and interface only (isometric SVG world, HUD, panels, overlays, settings and the How to play guide). It calls econ.js for every rule.
- `ui/web/style.css`, `ui/web/index.html`: the page. `index.html` is also the browser preview (with test buttons); inside Anki `ui/page.py` reuses its body.
- `addon.py`: Anki side (hooks, Tools menu, deck-list band, tooltips, saving). `__init__.py` only imports it inside Anki.
- `game/ledger.py`: pure Python, turns the revlog into per-day counts. **Never import aqt/anki in `game/`.**
- `ui/window.py`: the Qt dialog with the webview. `ui/page.py`: page body and status. `ui/deckpanel.py`: the deck-list review record (calendar, forecast, tooltips). `ui/tracker.py`: the progress bars shown near the bottom of the review screen. `ui/galaxyicon.py`: the pixel galaxy on the deck list.
- `tools/simulate.js`: pacing simulator. `tools/package.py`: builds the .ankiaddon.

## Rules that must hold
- Follow Anki's add-on docs (docs/anki-addon-guidelines.md): package name only a-z0-9 (`perasperaadastra`), Qt from `aqt.qt`, only `gui_hooks`, no SQL writes, no user data in the add-on folder, keep collection-config data small.
- Progress comes only from review **counts**. The player won't change how they grade cards, so never reward or punish which ease button was pressed.
- Reviews count live on desktop and from phones after sync, **never twice**: the save keeps `credited[day]` and `econ.syncDays` pays only the difference. Don't swap this for "last revlog id seen" (that misses late phone syncs).
- The save is `{"game": state, "summary": {...}}` in `mw.col.set_config("per_aspera_tycoon", ...)` so it syncs. Only the page writes it (`pycmd("paaa:save:" + JSON)`); Python never changes game state. New state keys go in `econ.newState`; `game.js` `load()` fills missing keys on old saves.
- Pacing target: 100–200 reviews/day conquers the galaxy in about 3–6 months. `tests/rules.test.js` checks it. Run `node tools/simulate.js 100 150 200` after any balance change.
- Look: one phosphor-terminal green on near-black, monospace (VT323 + IBM Plex Mono), dithered line art, scanlines. Other colours only where they carry meaning: red for enemies (raids, raiders, damage, enemy defences), and people (cameo portraits, the commander's cape). The deck-list panel is the exception: it sits on Anki's own background and follows its light/dark theme, with green only in the calendar and accents.
- The released add-on has no test controls. `"developer_mode": true` in the config (never in config.json) brings back Settings → Test mode; the browser preview always has them.
- Copy stays short: a few words per label, one line per message. The How to play guide is the one place for full explanations; keep it accurate when rules change.
- The player makes the design calls. Ask before changing the direction of the game.

## Commands
- Tests: `python -m pytest` (also runs `node --test tests/rules.test.js` when Node is installed)
- Pacing: `node tools/simulate.js 100 150 200`
- Preview: open `ui/web/index.html` in a browser
- Package: `python tools/package.py`
