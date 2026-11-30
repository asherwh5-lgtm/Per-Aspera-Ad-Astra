# Testing in real Anki before a release

Use a separate Anki profile (File → Switch Profile → Add) so your real collection is untouched.
**Don't log the spare profile into your main AnkiWeb account**: syncing two different collections to one account can ask for a full sync and overwrite one of them. Test phone reviews on your main profile only once you trust the add-on.

**Test mode** (developers only): Tools → Add-ons → Per Aspera ad Astra → Config, add `"developer_mode": true`, restart Anki, then gear icon → Test mode: on. Controls appear at the bottom left (+20 / +100 fake cards, finish a day, +1 week, skip a day, raid now, +1 pod, +50k credits, Endgame). They change only the game, never your Anki reviews. Remove the line again before playing for real.

1. Tools → Add-ons → Install from file… → `per_aspera_ad_astra.ankiaddon`. Restart Anki.
2. The deck list shows a green band. It should say how many cards you have done today.
3. Open Tools → Per Aspera ad Astra. Create a commander. Today's cards should be paid out (the credits go up).
4. Review a few cards with the game open: credits rise as you answer.
5. Close the game, review 20 more: a tooltip appears, the band says "20 waiting". Reopen: they are paid out once.
6. Close and reopen again: nothing changes (no double pay).
7. Review on your phone, sync, reopen the game: the phone cards are paid out.
8. Settings (gear) → How to play opens; Start over asks twice.
9. Help → About shows no errors; Tools → Add-ons → View Files has no new files except the add-on itself.

If anything goes wrong, Tools → Add-ons → select it → Delete removes it completely. The only trace left is the game save inside the collection config (key `per_aspera_tycoon`), which is a few kilobytes and harmless.
