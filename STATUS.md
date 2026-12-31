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
- CI run: added by this PR — the first run of the new job on its own PR is the proof it works
- Screenshots: none yet — the two-viewport CI screenshot job is the next PR after this one
- Device: not device-tested yet

## Known bugs

- **The voice note reads British.** It is the xAI default voice. Fix in flight: regenerate with a
  free US voice (`edge-tts --voice en-US-AnaNeural`), no spend. Reproduce: play the voice row in
  case 1's Nia thread.
- Nothing else known.

## Next step

Replace the voice note with a US voice, then add the CI screenshot job.

Ready gate: **not met**. Live URL loads and the full loop is playable, but no check ran on pull
requests until this PR and the screenshot artifacts do not exist yet. Name it in `STATUS.md` rather
than opening the playtest issue early.
