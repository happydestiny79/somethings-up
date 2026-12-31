# Something's Up — a phone-diegetic case game for kids

The whole world is one phone screen. Rough target 9–13. Two cases, one container:

- **Something's Up** (A week of quiet) — Nia has gone quiet. Her voice note says it's fine. It isn't.
  Noticing what a friend is *not* saying.
- **The Missing Twenty** (Fair money, Friday) — the fair's cash box is $20 short and the group chat has
  already blamed someone. Being sure, being wrong, and saying so out loud.

Built from a 2026-12-30 recon brief on `Untraced: Find the Suspect`. No case text, asset, voice
note or store frame from that game is used, and nothing about its pricing is adopted. What is
reused is the *shape*: an explorable phone, a guide that asks short questions, and a hint ladder.

## Files

- `index.html` — the phone UI, the shelf and the guide strip (the only renderer; it knows no story).
- `cases.json` — the shelf: id, file, title, blurb for the picker.
- `cases/<id>.json` — a case as data. **This is the point of the build.** Adding a case is one JSON
  file plus one line in the shelf; the renderer is not touched.
- `logic.js` — pure rules: answer matching, the hint ladder, the stall test, case + shelf validation,
  the clue resolver. No DOM. Runs in Node (`module.exports`) and in the page (`window.Logic`).
- `assets/` — the four photos and the one voice note the cases point at (`nia_voice.mp3`, US child
  voice via `edge-tts`). **320 KB in total**, and `node test.js` fails if the folder passes 400 KB or
  any single file passes 200 KB: this is played on school wifi. Resize new art to 1024 px and
  `ffmpeg -i in.jpg -vf scale=1024:-2 -q:v 6 out.jpg` before adding it.
- `test.js` — `node test.js`. 156 tests over the rules, the shelf, both cases, the assets on disk,
  and each case's own battery of phrasings.
- `qa/live_smoke.py` — drives the **deployed** site through every case in a real browser, checks
  resume, keyboard-only play and the hint gate with a real 60 s clock, then writes the two viewport
  screenshots. CI evidence, not a local check.
- `deploy.sh` — one-command redeploy (`deploy su "message"`).

## When the wifi drops

If the shelf or a case file cannot be fetched, the player gets a card instead of a stuck screen:
*"It needs the signal for a second to load the case. Check the wifi and try again."* with **Try
again**, which re-runs just the fetch. Loading is its own function (`loadShelf()`) for that reason —
`boot()` wires listeners and must not be re-entered. The live smoke run aborts the `cases.json`
request to check both halves: the message appears, and **Try again** recovers.

## If the player freezes

Twenty seconds on an untouched phone and the guide strip says the one thing an adult would say:
*"There's no order — open anything. The hint button stays quiet until you're actually stuck."* It is
colour-marked rather than shouted, it never appears once anything has been opened, and it goes quiet
the moment they start exploring. The live smoke run waits it out with `?nudge=3`.

## Accessibility

Everything a player has to click is a real control for a keyboard and a screen reader: cards, tiles,
threads, albums and voice rows take `Tab` and activate on `Enter`/`Space`, the pin pad announces
"digit 4" / "clear" / "delete last digit", answer feedback is a `role="status"` live region, there is
a visible `:focus-visible` ring, and `prefers-reduced-motion` turns off the pin-pad shake. The live
smoke run plays question 1 with the keyboard only, so this cannot silently rot.

## CI

- `verify.yml` — `node test.js` and `node qa/fairness.js` on every `pull_request`. This is the merge gate.
- `live.yml` — after a push to `main`: waits for Pages to serve this commit's `build` marker (Pages
  propagates file by file, so a green deploy job is not proof the page is live), then runs
  `qa/live_smoke.py` against the live URL and uploads `shots` (phone 390×844 @2x, desktop 1440×900).
  A shot under 20 KB fails the run rather than being attached as evidence.

## Playtesting

`PLAYTEST.md` is the sheet for whoever sits with the kid: what to say (almost nothing), what to write
down (their words before they type them), the five specific things to look at, and the falsifiers that
would prove the design wrong. Notes go at the bottom of that file.

## Run it

```bash
cd ~/Projects/somethings-up
python3 -m http.server 8791 --bind 127.0.0.1   # http://127.0.0.1:8791/
node test.js
```

`file://` will not work — the page fetches the shelf. Live copy:
https://happydestiny79.github.io/somethings-up/ · deep link to a case: `?case=fair`, `?case=nia`.

## Case schema (smallest thing a phone UI can render)

`guide.questions[]` — 3 questions, each with `accept` (alternatives; a nested array means all of
those substrings must appear), `partial[]`, `reject[]`, and exactly 3 `hints`.
`phone.apps[]` — types `messages | photos | notes | calendar | locked`. A `locked` app carries a
4-digit `code` and a `clue`, written as `<app id>/<item id>`; the code must be stated inside the
clue, and `Logic.validateCase` fails the build if it is not. In case one the clue is a note; in case
two it is a line in a message thread — the same resolver, a different app.
`tests.<question id>` — the case's own phrasings: at least 5 that must be accepted, at least 1 that
must not. A case with a thin battery fails the build.

A photo item carries `src` + `alt`; a voice message carries `voice.src` + `voice.transcript`; each
question carries a `short` label ("where the money was") used by the ending recap. The UI reads
the UI reads the real duration out of the audio metadata rather than trusting the file's number.
`epilogue.thread` names the thread the ending lands in, so no case is hardcoded in the renderer.

Renderer rules: an unknown app `type` is skipped, a question with an empty `accept` list cannot be
solved, and the third hint stays hidden until the first two have been opened. A **named reject beats
a right-sounding phrase** ("I'd tell her nothing at all" contains "tell her" and still loses), then
accept, then partial, then the default nudge. Every way out of a wrong answer says something useful —
tested, because a dead end is worse than a wrong guess.

## The ending

The closing card quotes the player back to themselves: each question's `short` label with the answer
they typed — *what happened — "she lost her spot on the team"*. Then the case's closing line, then
**Read it again** or **All cases**. Nothing is scored; the point is that they can see their own
noticing in their own words.

## Progress

Saved per case in `localStorage` under `su:<case id>`: question index, which items were opened, the
wrong tries, the hints opened, the answers given, and elapsed time. The shelf therefore reads
*not started* / *in progress · question N of 3* / *finished — tap to play again*, with a **start
over** control on any case that has progress. A kid who closes the tab comes back to question 2, not
to the beginning. Storage is best-effort: in private mode the game plays fine and just forgets.

## Measuring the bet

`node qa/fairness.js` replays every phrasing a case ships through the matcher, mutated:

- **same answer, different typing** — capitals, punctuation, double spaces, a missing apostrophe,
  "i think …" / "maybe …" wrappers. **100% (594/594)** must be accepted, and CI fails if not.
- **typo or truncation** — a dropped letter, two swapped letters, the first three words. Currently
  **27% (45/169)**, reported only: a nudge is a fine reply to "she didn't make", because that does not
  say what happened.
- **bad answers that slipped through** — every phrase a case says must lose, wrapped: **0**.
- **cross-question bleed** — **6**, all in case 2 ("nobody took it" is a fair answer to both *where did
  it go* and *what do you post*). Report-only, so a future case cannot add a genuinely wrong one
  unnoticed.

## The ask-timing rule, implemented rather than sold

A hint is offered only after the session shows a stall: the same thing opened three times, or two
wrong tries on the same question — and never inside the first minute. Hints are free; there is no
IAP, no ad, and nothing to buy. The offer appears with the price of nothing.

Falsifiers: if our own players want help in the first minute, if early and late offers convert the
same, or if the "stall" is our parser refusing a right answer. The last one is real. Case one's
first phrasing battery missed **10 of 34** ("coach cut her", "she lost her spot", "she thought we'd
laugh", "what can i do"); the accept lists were extended until all 34 read as right, and that battery
now ships *inside the case file* so the next case cannot regress it.

## Verified (headless probes, 2026-12-30)

- `node test.js` → **156/156**: rules, the shelf, both cases validate, every referenced asset is on
  disk, every lock is openable from its own clue, every epilogue has a thread to land in, and every
  phrasing each case ships reads the way it says it does.
- Shelf: two cards render, picking disables the answer box and the hint button, a real click loads
  the case, `?case=fair` and `?case=nia` deep-link, `‹ all cases` returns, and the URL survives.
- Case two end-to-end in a real browser: unlock the trip list with `4172` (the code is a line in
  Mr Bell's message), both photos load at 1024×1024, all three answers accept, the accepted words
  land in the *group chat* thread, the closing card shows.
- Case one still runs end-to-end after the refactor: 3 threads, voice row, `0225` unlock, answers.
- Back button steps up one screen (album → album list → phone), not straight home.
- Hint gate: verified **with a real clock** in the live run — nothing offered at the start, still
  withheld at ~5 s with two wrong tries, offered after 60 s of a stall, ladder reveals 1 → 2 → 3,
  then "No more hints".
- Start card shows on a fresh load; a real tap dismisses it.
- Mobile 390×844: no horizontal overflow, no control outside the viewport, real click registers.

## Not verified

- No human has played either case. A kid should be the one to say whether question 3 feels fair.
- **The audio has still not been heard by a human.** It is now a US voice — `en-US-AnaNeural`, a
  female US *child* voice, generated free with `edge-tts` (6.00 s, 48 kbps, mono). The file is valid
  and the row works, but this headless browser never leaves `readyState 0` for any audio — its media
  pipeline has no output device — so playback cannot be verified here. Whoever tests should play it
  and judge it; regenerate with:
  `~/.local/bin/edge-tts --voice en-US-AnaNeural --rate=-10% --pitch=-2Hz --text "It's fine. Honestly. Don't worry about it." --write-media assets/nia_voice.mp3`
  Case two has no voice note at all — text only, deliberately, until the voice question is settled.
- Photos are generated in-house (the Cursor-first art rule was retired 2026-12-30) and show objects,
  not people: a dropped shoe and a gym bag, three pairs of sneakers on a curb, a fair booth table after
  everyone left, and a tin with a note under a mug. No faces, so no uncanny AI kid likenesses in a
  game about a kid.
- Two clues stay DOM text in monospace frames, not generated images: the roster line and the trip
  list. Image models cannot hold a legible name and a dash on the right line, and a clue that cannot
  be read is not a clue.
- Answer matching is generous by design and will still miss phrasings nobody wrote down. Every
  reject offers a way forward, and hints are free, so a miss cannot block or charge a player.
