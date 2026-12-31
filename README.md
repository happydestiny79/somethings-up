# Something's Up — a week of quiet

A phone-diegetic case game for kids (rough target 9–13). The whole world is one phone screen.
You are Sam. Your friend Nia has gone quiet for a week. Everything you need is on the phone:
messages, a voice note, a deleted screenshot, notes, a calendar, and a locked journal.
Then you have to say something to her.

Built from a 2026-12-30 recon brief on `Untraced: Find the Suspect`. No case text, asset, voice
note or store frame from that game is used, and nothing about its pricing is adopted. What is
reused is the *shape*: an explorable phone, a guide that asks short questions, and a hint ladder.

## Files

- `index.html` — the phone UI and the guide strip (the only renderer).
- `case.json` — the case, as data. **This is the point of the build:** the renderer never knows
  the story. Swap this file and the game is a different game.
- `logic.js` — pure rules: answer matching, the hint ladder, the stall test, case validation.
  No DOM. Runs in Node (`module.exports`) and in the page (`window.Logic`).
- `assets/` — the two photos (`ph1.jpg`, `ph2.jpg`) and the voice note (`nia_voice.mp3`).
- `test.js` — `node test.js`. 57 tests over the rules, over `case.json`, over the assets it points
  at, and a battery of 34 phrasings a kid might actually type.
- `deploy.sh` — one-command redeploy (`deploy somethings-up "message"`).

## Run it

```bash
cd ~/Projects/somethings-up
python3 -m http.server 8791 --bind 127.0.0.1   # then open http://127.0.0.1:8791/index.html
node test.js
```

`file://` will not work — the page fetches `case.json`. Live copy:
https://happydestiny79.github.io/somethings-up/

## Case schema (smallest thing a phone UI can render)

`guide.questions[]` — 3 questions, each with `accept` (alternatives; a nested array means all of
those substrings must appear), `partial[]`, `reject[]`, and exactly 3 `hints`.
`phone.apps[]` — types `messages | photos | notes | calendar | locked`. A `locked` app carries a
4-digit `code` and a `clue` (`notes/<id>`); the code must be written inside the clue, and
`Logic.validateCase` fails the build if it is not.

A photo item carries `src` + `alt`; a voice message carries `voice.src` + `voice.transcript`, and
the UI reads the real duration out of the audio metadata rather than trusting the file's number.

Renderer rules: an unknown app `type` is skipped, a question with an empty `accept` list cannot
be solved, and the third hint stays hidden until the first two have been opened. A **named reject
beats a right-sounding phrase** ("I'd tell her nothing at all" contains "tell her" and still loses),
then accept, then partial, then the default nudge. Every way out of a wrong answer says something
useful — tested, because a dead end is worse than a wrong guess.

## The ask-timing rule, implemented rather than sold

A hint is offered only after the session shows a stall: the same thing opened three times, or two
wrong tries on the same question — and never inside the first minute. Hints are free; there is no
IAP, no ad, and nothing to buy. The offer appears with the price of nothing.

Falsifiers: if our own players want help in the first minute, if early and late offers convert the
same, or if the "stall" is our parser refusing a right answer. The last one is real — the accept
lists here are deliberately generous and are tested with plausible phrasings, because a single
exact string is how a right idea gets marked wrong. The first run of that battery missed 10 of 34
("coach cut her", "she lost her spot", "she thought we'd laugh", "what can i do"); the lists were
extended until all 34 read as right.

## Verified (headless probes, 2026-12-30)

- `node test.js` → 57/57, including that `case.json` validates, that the journal code is stated
  in its own clue, that every referenced asset is on disk, and that 34 kid phrasings read right.
- Live browser: boot, all 5 apps, thread bubbles, voice note replay counter (3 replays) and its
  transcript, deleted-album screenshot, wrong lock code, unlock with the clue code.
- Hint gate: disabled at 35 s with 2 rejects, enabled at 65 s, ladder reveals 1 → 2 → 3, then
  "No more hints". Nothing is revealed before a stall.
- Ending: the accepted answer is appended to the Nia thread as Sam's own words, Nia replies, the
  closing card shows.
- Mobile 390×844: no horizontal overflow, no control outside the viewport, real click registers.
- Photos: both files load at 1024×1024, render at 154 px in the 2-up grid, and the case file is
  tested against the disk — a missing photo or a missing `alt` fails `node test.js`.
- Start card: shows on a fresh load, and a real tap at 390x844 dismisses it and makes the phone usable.
- Voice row: click plays, the icon flips to pause, the transcript appears, "played 1x" ticks, and the
  duration label falls back to the case file when metadata is unavailable.

## Not verified

- No human has played it. A kid should be the one to say whether question 3 feels fair.
- **The audio has never been heard.** The file is valid (`ffprobe`: 3.24 s, 128 kbps, mono) and the
  row works, but this headless browser never leaves `readyState 0` for either mp3 or wav — its media
  pipeline has no output device, so playback cannot be verified here. Whoever tests should play it
  and judge the voice; if it sounds wrong for a 12-year-old, switch the TTS voice (the config already
  carries `edge: en-US-AriaNeural` as an alternative to the xAI default) and re-run `deploy su`.
- The two photos are generated in-house (the Cursor-first art rule was retired 2026-12-30), and
  they show objects, not people: one dropped shoe and a gym bag on a scuffed floor, and three pairs
  of sneakers on a sunny curb for "the three of us". No faces, so no uncanny kid likenesses in a
  game about a kid.
- The roster clue stays DOM text in a monospace frame, not a generated image. Image models cannot
  hold a legible name and a dash on the right line, and the clue has to be readable to be a clue.
- Answer matching is generous by design and will still miss phrasings nobody wrote down. Every
  reject offers a way forward, and hints are free, so a miss cannot block or charge a player.
