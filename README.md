# Per Aspera ad Astra

*Through hardships, to the stars.* An Anki add-on game where your daily reviews power a team that races its rivals to orbit, unites Earth, and conquers the solar system world by world.

## How it plays

- **Every card you review** earns Fuel, Alloys and Research. Reaching your **daily goal** (100 cards by default) earns a bonus shipment, and each day of your **streak** adds +1% (up to +30%).
- **Your phone counts too.** Reviews done in AnkiMobile or AnkiDroid are added the next time you sync on desktop. Nothing is ever counted twice.
- **Era I, Launchpad.** Your team races three rival teams to orbit. Rivals you beat join you cheaply, and those who beat you cost more.
- **Eras II–V.** Orbit and the Moon, then the Inner Worlds, the Belt and Jupiter, and the Outer Dark. You can take each world by **Iron** (cheap, lower yield), **Reason** (research-led) or **Concord** (costs more, best yield).
- **One decision a day** once you've studied. Your choices build your society's doctrine, which changes your bonuses and your leader's title.
- **Goal of Act I: Dominion of Sol.** At 100–200 cards a day it takes about 3–6 months. Act II, the galaxy, comes next.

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
- All game content (projects, worlds, rivals, events) is in `data/*.json`.
