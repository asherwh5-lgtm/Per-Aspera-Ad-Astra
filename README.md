# Per Aspera ad Astra

*Through hardships, to the stars.* An Anki add-on game: every card you review earns credits for your galactic empire. Build up colonies, launch warships, recruit a crew and take the galaxy world by world.

## How it plays

- **Every card you review earns credits.** Spend them on buildings and warships. Buildings finish as you review more cards.
- **Conquer worlds.** When your fleet is strong enough, attack the next world. Each one becomes a new colony. Take the Galactic Core to win.
- **Recruit a crew.** Recruit pods give you crew members to put on duty in your buildings for bonuses. You get pods from levelling up, daily goals, conquests and raids.
- **Defend against raids.** Every few days raiders come. Review enough cards that day to charge your shields.
- **Phone reviews count too.** Cards done in AnkiMobile or AnkiDroid are counted after you sync. Nothing is ever counted twice, and which answer button you press makes no difference.
- At 100–200 cards a day, conquering the galaxy takes about 3–6 months.

Open the game from **Tools → Per Aspera ad Astra**, or from the band on the deck list. The gear icon in the game has a full **How to play** guide.

## Install

1. Back up your collection first (File → Export → Anki Collection Package), or use a separate test profile.
2. Download `per_aspera_ad_astra.ankiaddon`, or build it with `python tools/package.py` (it appears in `dist/`).
3. In Anki: **Tools → Add-ons → Install from file…**, choose the file, then restart Anki.

Needs Anki 2.1.50 or newer on desktop. The game window is desktop only; your phone just needs to sync.

**While developing**, link the repo into Anki instead (Tools → Add-ons → View Files shows the `addons21` folder):
- macOS/Linux: `ln -s "$(pwd)" "<addons21 folder>/per_aspera_ad_astra"`
- Windows (admin prompt): `mklink /D "<addons21 folder>\per_aspera_ad_astra" "<path to this repo>"`

Restart Anki after each change.

## Safety and privacy

- Only **reads** your review log to count cards. It never changes your cards, notes, decks or scheduling.
- Stores one game save (a few kilobytes) in your collection's settings, so it syncs with AnkiWeb.
- Makes no network requests: fonts are bundled.
- If a game error ever happens while you review, it is logged instead of interrupting you.
- Uninstalling (Tools → Add-ons → Delete) removes it.

## Settings

Tools → Add-ons → Per Aspera ad Astra → Config: tooltips while you review and the deck-list band. See `config.md`.

## Licence

AGPL-3.0-or-later (the same licence as Anki). Fonts: VT323 and IBM Plex Mono, SIL Open Font License (`ui/web/fonts`).

## Development

- `python -m pytest` runs the review-counting tests and, with Node installed, the rules and pacing tests.
- `node tools/simulate.js 100 150 200` shows how long conquest takes at those daily review counts.
- Open `ui/web/index.html` in a browser to play a preview with test buttons (+20 cards, finish day, and so on).
- All rules are in `ui/web/econ.js`; drawing and interface in `ui/web/game.js`.
