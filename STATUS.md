# Status — Something's Up (phone-diegetic case game)

_Updated: 2026-12-30 by Hermes (Zimmy), overnight run_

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
- Not playable yet: a third case, and no audio confirmed by ear (see Known bugs).

## Test results

- Suite: `node test.js` — **172 passed / 0 failed** (local, Node v22.22.2)
- CI run: green on PR #1 (`verify`, 5 s), PR #2 (`verify`, 7 s), and on both merge commits to `main`
- Screenshots: `live.yml` uploads `shots` (phone 390×844 @2x, desktop 1440×900) after each merge —
  a frame under 20 KB fails the run instead of being attached as a pass
- Device: not device-tested yet

## Known bugs

- **No bug noticed by a human yet** — nobody has played either case end to end on a device.
- The voice note is a US child voice (`en-US-AnaNeural`, free via `edge-tts`) but **no human has
  heard it**; this machine's headless browser never decodes audio (`readyState` stays 0), so it can
  only be judged by ear. Reproduce: play the voice row in case 1's Nia thread.

- **The ending card had no way back to the shelf** — finishing case 1 left the overlay covering the
  phone with only "Read it again". Fixed in this PR: an "All cases" button.

## Next step

Play it on a device and judge the voice; then the next slice is progress saving (a kid who closes
the tab should not lose the case).

Ready gate: **not met**. Live URL loads and the full loop is playable, but no check ran on pull
requests until this PR and the screenshot artifacts do not exist yet. Name it in `STATUS.md` rather
than opening the playtest issue early.
