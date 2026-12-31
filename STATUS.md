# Status — Something's Up (phone-diegetic case game)

_Updated: 2026-12-31 (05:40 UTC) by Hermes (Zimmy), second overnight pass (playtest still pending)_

## Live URL

- Game: https://happydestiny79.github.io/somethings-up/
- Per-case deep links: `?case=nia`, `?case=fair`
- APK: none — Pages only
- Source of truth for this file: the `main` branch, updated in the same PR as the change.

## What's playable

- **Something's Up** (case 1) — shelf → Sam's phone → messages, voice note, deleted album, notes,
  calendar, locked journal (`0225`) → three questions → the ending lands in the Nia thread.
- **The Missing Twenty** (case 2) — shelf → fair booth phone → group chat, both photos, locked trip
  list (`4172`, the code is a line in Mr Bell's message) → three questions → the ending lands in the
  group chat.
- **Resume** — closing the tab and coming back restores the question you were on, the items you had
  opened, the hints you had used and the answers you had given. The shelf shows not started / in
  progress / finished, with a *start over* on any case that has progress.
- **Ending recap** — the closing card lists the player's own three answers under short labels
  ("where the money was — \"it was under mr bell's mug\""), then the case's closing line, then *Read it
  again* / *All cases*.
- **Keyboard-only play** — open a case and answer without a mouse; live smoke checks it every merge.
- **A real message if the wifi drops** — a card with *Try again* instead of an empty screen; the live
  run aborts the shelf request to prove the message appears and the retry recovers.
- **A nudge if the player freezes** — 20 s on an untouched phone and the strip says "there's no
  order — open anything", then goes quiet as soon as they open something.
- **320 KB of assets in total** — the whole game loads on school wifi. Budget enforced by the suite.
- Not playable yet: a third case (needs new art, so it waits for a go-ahead), and no audio confirmed
  by ear (see Known bugs).

## Test results

- Suite: `node test.js` — **180 passed / 0 failed** (Node v22.22.2, green in CI since PR #1)
- Screenshots: `live.yml` uploads `shots` after each merge — phone 390×844 @2x (137 KB) and desktop
  1440×900 (126 KB). A frame under 20 KB fails the run instead of being attached as a pass.
  Latest green live run on `main` is listed in the repo's Actions tab; each one plays the whole game.
- The live job also plays the game: both cases solved end to end on the live URL, a resume check
  (half-play, reload, expect question 2 back) and a keyboard-only check (Tab, Enter, type, Enter)
- Fairness: `node qa/fairness.js` — **594/594 shipped phrasings accepted however they are typed**
  (capitals, punctuation, wrappers), 0 wrong answers accepted, in CI on every PR
- Nudge: checked in the live run — nothing at first, offered after 3 s of idling (shortened for the
  test), silent once the player opens something
- Hint gate: checked in the live run with a real clock — nothing at the start, nothing at ~5 s with
  two wrong tries, offered after 60 s of stall, ladder 1 → 2 → 3, then "No more hints"
- Offline: the live run aborts the shelf request, expects the message card, then expects *Try again*
  to recover
- Nudge: nothing at first, offered after idling, silent once the player opens something
- Device: not device-tested yet

## Known bugs

- **No bug noticed by a human yet** — nobody has played either case end to end on a device.
- The voice note is a US child voice (`en-US-AnaNeural`, free via `edge-tts`) but **no human has
  heard it**; this machine's headless browser never decodes audio (`readyState` stays 0), so it can
  only be judged by ear. Reproduce: play the voice row in case 1's Nia thread.

- Two rough edges, neither player-facing: the *start over* button sits inside a clickable case card
  (not ideal for a screen reader), and `ph2.jpg` is 137 KB because the concrete carries detail.

## Playtest

`PLAYTEST.md` is the sheet: do not explain the phone, write down what the kid says out loud, then
watch whether the game accepts it. The two things only a human can answer are the voice note and
whether question 3 feels unfair.

## Next step

**Playtest.** `PLAYTEST.md` is the sheet; the two questions only a human can answer are whether the
voice note sounds like a 12-year-old and whether question 3 feels unfair. After that: a third case
(needs new art) or whatever the playtest says is wrong.

Ready gate: **met** — live URL loads, `verify` is green on `main`, and CI plays the full loop on the
live URL. The single `Ready for playtest` issue is [#17](https://github.com/happydestiny79/somethings-up/issues/17).

## Overnight — 2026-12-31

- Grok Bot lane opened via issue #11 (CI screenshots for the two-viewport full loop, non-blank
  assertions, artifact). **That work landed independently first, in PR #3:** `qa/live_smoke.py` +
  `.github/workflows/live.yml` already wait for the deploy, play both cases on the live URL, assert
  the two viewport shots are over 20 KB each, and upload them as the `shots` artifact. So the lane as
  written has nothing left to build — see the note on #11. Whoever owns the repo next should either
  point that lane at something new or close it.
- No Grok PR yet; merge only when checks are green (unchanged).

- 00:36 EST — Grok lane #11 closed: live smoke + two-viewport screenshot CI landed in merged PR #3 (3066c25b); no open PR.

## Overnight close — 2026-12-31
- 07:17 EST — overnight merge loop completed with 0 merges / 0 held; no open PRs. #11 closed; #17 is the single ready issue.
