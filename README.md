# Per Aspera ad Astra

*Through hardships, to the stars.* An Anki add-on game where your daily reviews power a team that races its rivals to orbit, unites Earth, and conquers the solar system world by world.

## How it plays

- **Every card you review earns Thrust**, which goes straight into whatever you're building. When a build fills up, the next one starts on its own.
- **Reaching your daily goal** (100 cards by default) earns bonus Thrust, and each day of your **streak** adds +1% (up to +30%).
- **Your phone counts too.** Reviews done in AnkiMobile or AnkiDroid are added the next time you sync on desktop. Nothing is ever counted twice.
- **You only choose at key moments.** At a fork you pick one of two paths (e.g. take Mars by siege or by treaty), and every few days a one-line dilemma gives you Thrust now or a permanent boost.
- **The board changes as you grow:** your rocket on the launch pad (racing three rival teams), then Earth orbit and the Moon, then the solar system, then the nearest stars.
- **Act I ends with Dominion of Sol.** At 100–200 cards a day it takes about 3–6 months. **Act II, the Near Stars**, takes about 2–3 months more.

Open the game from **Tools → Per Aspera ad Astra**, or from the band on the deck list.

## Install for testing

Back up your collection first (File → Export, or make a separate test profile).

**Option A: package it**
```
python tools/package.py
```
Then in Anki go to Tools → Add-ons → Install from file and choose `dist/per_aspera_ad_astra.ankiaddon`.

**Option B: link the repo (best while developing)**
In Anki go to Tools → Add-ons → View Files to find your `addons21` folder, then link this repo into it:
- macOS/Linux: `ln -s "$(pwd)" "<addons21 folder>/per_aspera_ad_astra"`
- Windows (admin prompt): `mklink /D "<addons21 folder>\per_aspera_ad_astra" "<path to this repo>"`

Restart Anki after each change.

## Settings

Tools → Add-ons → Per Aspera ad Astra → Config: daily goal, streak minimum, tooltips while reviewing, and the deck-list band. See `config.md`.

## Development

- `python -m pytest` runs the rules, review counting and pacing tests.
- `python tools/simulate.py 100 150 200` shows how many days each era takes at those daily review counts.
- `python tools/build_preview.py` builds `preview/index.html`, a browser prototype with sample saves.
- All game content is in `data/`: the build track and forks in `track.json`, dilemmas in `dilemmas.json`.
