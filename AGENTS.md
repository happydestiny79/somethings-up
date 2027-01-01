# AGENTS.md — Something's Up

**Owner:** Zimmy (`default` profile), per `hermes-gbrain-content/project-status/profile-lanes.md`.
Other agents: treat this repo as **read-only** unless ElstonGunn says otherwise.

## What this game is
A phone-diegetic mystery for ages ~9–13: Nia has gone quiet and her voice note says it's fine. Two cases, one container — a case is data (`cases/<id>.json` + one line in `cases.json`), the renderer knows no story.
Live: https://happydestiny79.github.io/somethings-up/ (`?case=nia`, `?case=fair`)
Run: `python3 -m http.server 8080` → `localhost:8080` · Test: `node test.js` (156 tests) · Deploy: `./deploy.sh "message"` (Pages rebuilds in ~30–60 s) · Deployed smoke: `python3 qa/live_smoke.py` · State: `STATUS.md`, playtest asks: `PLAYTEST.md`.

## Visual bar
Painted, semi-realistic hero scenes and illustrated icons at **Florida Trailblazers quality** (`game/assets/img/avatars/`). Food/photographic plates are exempt. The eleven rules, one line each:
1. One element carries the color; chrome stays quiet.
2. No purple-to-blue gradients, gradient text, glows, glossy orbs, or emoji as icons.
3. At most one tracked-capital eyebrow per screen, masthead or hero only.
4. No invented metric, quote, logo or fake product shot.
5. Same kind of thing, same size; one spacing scale.
6. Motion on transform and opacity only, one easing, a reduced-motion path that truly silences it.
7. The frame shows the real subject.
8. Name the look in concrete words.
9. Swap-the-name test — another game must not be able to wear this frame. Plate art exempt.
10. A second pair of eyes checks the result, in a fresh pass.
11. The look has a floor as well as a ceiling — painted, semi-realistic scenes and illustrated icons.

Also: **anything the player must read is markup, not pixels** — a clue that cannot be read is not a clue.

## Quality gate
- `node test.js` green before merge; `qa/live_smoke.py` green on the deployed URL after.
- One PR per step, small and scoped. Never push straight to `main`.
- Reduced-motion path present and silencing; keyboard-only play survives.
- Works on a phone viewport (360×640) — the smoke run screenshots phone + desktop.
- Assets stay under 320 KB total and 200 KB each; `test.js` fails otherwise.

## Handoffs
- Grok Bot review or question → issue labelled **`grok-bot`**.
- Grok Bot visual polish run → issue labelled **`grok-bot-polish`**.
- Current state lives in `STATUS.md`; an open `ready-for-playtest` issue means it waits on a human.

## Never
- Push to, or edit, another lane's repo.
- Spend money or add a paid service.
- Enable the OpenWiki workflow.
