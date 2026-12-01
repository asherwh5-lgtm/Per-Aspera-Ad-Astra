# Changelog

## 2.2.0

- Demolish any building except the Command Centre to free its land, for example to make room without upgrading the Command Centre. You get back 60% of what it cost at Lv 1, rising to 75% at its top level.
- Build panel drop-downs: Ready now lists everything you can start this moment, in every colony, with one click to start it; All buildings lists this colony's buildings. Open or close either.
- The game opens in its own window: Anki can come in front of it, and it has Full screen (F11) and Minimise buttons.
- Review tracker: press hide to fold it down to a small Per Aspera ad Astra box; click open to bring the bars back. It stays folded until you open it.

## 2.1.0

- A new review record on the deck list: a calendar of the past year and the next two months. Hover any past day for how many cards you reviewed, any future day for how many are due. Click a day to open those cards in the Browser.
- Compact, with only the essentials: today against your goal, cards due, streak and galaxy control.
- Sits on Anki's own background and follows its light or dark theme.
- Months are laid out in their own blocks with a small gap between them.
- A little pixel galaxy on the deck list lights up, rim to Core, as you conquer it.
- The bottom bar is now a review tracker: named progress bars for your next build, the daily goal and raid shields, just above the answer buttons. It can be folded away while you study.
- Your progress is protected across updates: every new version is tested against saves from earlier versions.

## 2.0.1

Checked against Anki's add-on documentation (see docs/anki-addon-guidelines.md):
- Folder name is now `perasperaadastra` (letters and digits only, as the docs recommend). Installing it turns off the old `per_aspera_ad_astra` test copy; your save is kept because it lives in the collection.
- The save is only written to the collection when something changed.
- The deck-list calendar reads past days once a day (and after a sync) instead of on every redraw.

## 2.0.0: first public release

- No test controls: the game is played only with real Anki reviews.
- Everything from the pre-release builds below: the tycoon game, raids, crew, the grand finale with awards, music and sound, the review calendar on the deck list and the bottom bar.

Developers: add `"developer_mode": true` to the add-on's config by hand to get Settings → Test mode back.

Versions 1.0.0 to 1.3.1 were pre-release test builds.

## 1.3.1

- Settings: switch the deck-list panel and the bottom bar on or off from inside the game.

## 1.3.0

- A grand finale when you take the Galactic Core: your fleet converges, a flash, the imperial title, your record and awards, with a victory fanfare. Congratulations with awards you can email to paaaankiaddon@gmail.com or copy.
- The last world is marked as the final battle on the galaxy map.
- Test mode: Endgame button (takes every world but the Core, with a fleet ready).
- Deck list: a review calendar (last 52 weeks) with today, streak, daily average, best streak and galaxy control.
- A thin progress bar along the bottom of Anki on every screen: daily goal, galaxy control, next build, raids. Click it to open the game.

## 1.2.0

- Brighter by default, with a Brightness slider in Settings.
- Pinch with two fingers (or use a mouse wheel) to zoom the board; the menus stay the same size. Two-finger scrolling moves the board.
- Music: an original march (strings, war drums, horns), made by the game in code and pre-rendered once so it costs nothing while playing. On/off in Settings.
- Sounds: soft old-computer blips for clicks, building, income, pods and raids. On/off in Settings.
- All music and sound is synthesised by the add-on itself: no recordings or third-party audio.

## 1.1.0

- Much smoother: the green look is now built into the picture instead of a live filter over the whole board, and the slow glow, blur and texture effects are gone. Only the parts of the page that change are redrawn.
- Drag the board to move it around (within limits). Double-click the sky or press Centre to put it back.
- Hide menus (bottom right, or the H key) to see just your board.
- Everything shrinks to fit when the window is small.

## 1.0.2

- Much faster in Anki: removed the blur effects behind panels and windows (they made every frame redraw the whole screen), and the world stops moving while a window such as commander creation is open.
- Effects setting (gear icon): auto turns movement off by itself on slower computers; light keeps the world still; full keeps everything moving.
- Commander creation updates only the preview when you pick a profile or stone, so clicks respond straight away.

## 1.0.1

- Test mode (gear icon → Test mode): controls for fake cards, finishing days, a raid now, a recruit pod and credits. They change only the game.
- The colony panel now says what that colony adds per card, so it no longer looks like it disagrees with the top bar.

## 1.0.0

First public release.

- Every card you review earns credits; buildings finish as you review.
- Six buildings, ships, 13 worlds to conquer, ending at the Galactic Core.
- Commander levels, 24 collectible crew in recruit pods (Bronze, Silver, Gold, Imperial).
- Raids every few days, blocked by reviewing on raid day.
- Desktop reviews count live; phone reviews count after sync; nothing counts twice.
- Deck-list band and tooltips show cards waiting and raid status.
- Settings with a full How to play guide and Start over.
- Green terminal look; fonts bundled, no network requests.
