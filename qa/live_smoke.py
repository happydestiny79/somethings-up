#!/usr/bin/env python3
"""Smoke the deployed site in a real browser, then save two screenshots.

This is the CI evidence job: it runs against the *live* URL (never localhost, never a
branch preview), drives every case to its ending through the page's own QA handle, and
writes qa/out/<view>.png for the phone and desktop viewports. A shot under MIN_BYTES is
treated as a failure, not attached as if it were evidence.

Usage:
  python3 qa/live_smoke.py --url https://owner.github.io/repo/ [--build 2026-12-31.1]
                          [--out qa/out] [--settle 2.5] [--timeout 300]
"""
import argparse
import json
import pathlib
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

# view name, width, height, device scale factor, touch
VIEWS = [
    ("phone", 390, 844, 2, True),
    ("desktop", 1440, 900, 1, False),
]
MIN_BYTES = 20_000
ROOT = pathlib.Path(__file__).resolve().parent.parent

problems = []


def fail(msg):
    problems.append(msg)
    print("FAIL: " + msg)


def load_cases():
    shelf = json.loads((ROOT / "cases.json").read_text())
    out = []
    for entry in shelf["cases"]:
        case = json.loads((ROOT / "cases" / entry["file"]).read_text())
        out.append((entry, case))
    return out


def wait_for_build(url, marker, timeout):
    """Pages serves file by file, so wait until the deployed page is the build we just merged."""
    deadline = time.time() + timeout
    last = "not fetched yet"
    while time.time() < deadline:
        try:
            html = urllib.request.urlopen(url.rstrip("/") + "/index.html", timeout=15).read().decode()
            if marker in html:
                print("deploy: build marker %s is live" % marker)
                return True
            last = "index.html is still an older build"
        except Exception as exc:  # noqa: BLE001 - the reason matters in the log
            last = "%s: %s" % (type(exc).__name__, exc)
        time.sleep(5)
    fail("deploy never served %s (%s)" % (marker, last))
    return False


def smoke(page, url, cases):
    """One real pass of every case, in the wording each case file says must be accepted."""
    page.goto(url + "?nointro=1", wait_until="domcontentloaded")
    page.set_default_timeout(20000)
    page.wait_for_function("() => !!window.__game", timeout=20000)
    page.wait_for_selector(".casecard", timeout=15000)

    shelf = page.evaluate("() => window.__game.manifest().cases.length")
    cards = page.evaluate("() => document.querySelectorAll('.casecard').length")
    if not shelf == cards == len(cases):
        fail("shelf shows %s cards for %s cases, expected %s" % (cards, shelf, len(cases)))
    else:
        print("shelf: %s cases rendered" % cards)

    for entry, case in cases:
        cid = entry["id"]
        loaded = page.evaluate(
            "(id) => window.__game.openCase(id).then(() => window.__game.state.case)", cid
        )
        if loaded != case["id"]:
            fail("case %s did not load (got %s)" % (cid, loaded))
            continue
        page.wait_for_selector(".tile", timeout=10000)

        apps = len(case["phone"]["apps"])
        tiles = page.evaluate("() => document.querySelectorAll('.tile').length")
        if tiles != apps:
            fail("case %s renders %s apps, the file has %s" % (cid, tiles, apps))

        for q in case["guide"]["questions"]:
            answer = case["tests"][q["id"]]["accept"][0]
            page.fill("#answer", answer)
            page.click("#send")
            page.wait_for_timeout(450)
            fb = page.evaluate("() => document.getElementById('fb').className")
            if fb != "ok":
                fail("case %s %s rejected its own phrasing %r (fb=%s)" % (cid, q["id"], answer, fb))
            page.wait_for_timeout(450)

        state = page.evaluate("() => window.__game.state")
        if not state.get("done"):
            fail("case %s never reached the ending" % cid)
        else:
            try:
                page.wait_for_function(
                    "() => document.getElementById('closing').style.display === 'grid'"
                    " && document.getElementById('closingText').textContent.length > 20",
                    timeout=15000,
                )
                closing = page.evaluate("() => document.getElementById('closingText').textContent")
                print("case %s: solved end to end -> %r" % (cid, closing[:60]))
            except Exception:  # noqa: BLE001
                fail("case %s reached done but the closing card never showed its line" % cid)
        # leave by the real door a player uses, not the QA handle
        page.click("#toShelf")
        page.wait_for_selector(".casecard", timeout=10000)


def resume_check(page, url, case):
    """Half-play a case, reload the page, and expect to be where we left off."""
    page.goto(url + "?case=nia&nointro=1", wait_until="domcontentloaded")
    page.evaluate("() => window.__game.clearAll()")
    page.goto(url + "?case=nia&nointro=1", wait_until="domcontentloaded")
    page.wait_for_selector(".tile", timeout=15000)
    page.fill("#answer", case["tests"]["q1"]["accept"][0])
    page.click("#send")
    page.wait_for_timeout(1200)
    before = page.evaluate("() => window.__game.state")
    if before.get("qi") != 1:
        fail("resume check could not advance the first question (qi=%s)" % before.get("qi"))
        return
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector(".tile", timeout=15000)
    after = page.evaluate("() => window.__game.state")
    if after.get("qi") != 1:
        fail("progress did not survive a reload: question %s, expected 2" % (after.get("qi") + 1))
    else:
        intro = page.evaluate("() => document.getElementById('intro').textContent")
        print("resume: question %s after a reload (%s)" % (after.get("qi") + 1, intro[:40]))
    # the shelf should say so too
    page.evaluate("() => window.__game.picker()")
    page.wait_for_selector(".casecard", timeout=10000)
    text = page.evaluate("() => document.querySelectorAll('.casecard')[0].textContent")
    if "in progress" not in text:
        fail("shelf card does not show the case as in progress: %r" % text[:80])
    page.evaluate("() => window.__game.clearAll()")


def keyboard_check(page, url, case):
    """Open a case and answer question 1 using the keyboard only."""
    page.goto(url + "?nointro=1", wait_until="domcontentloaded")
    page.evaluate("() => window.__game.clearAll()")
    page.goto(url + "?nointro=1", wait_until="domcontentloaded")
    page.wait_for_selector(".casecard", timeout=15000)
    page.keyboard.press("Tab")
    focused = page.evaluate("() => document.activeElement.className")
    if "casecard" not in focused:
        fail("first Tab did not land on a case card (got %r)" % focused)
        return
    page.keyboard.press("Enter")
    page.wait_for_timeout(1200)
    if not page.evaluate("() => window.__game.state.case"):
        fail("Enter on a case card did not open the case")
        return
    page.focus("#answer")
    page.keyboard.type(case["tests"]["q1"]["accept"][0])
    page.keyboard.press("Enter")          # the answer form submits on Enter
    page.wait_for_timeout(1300)
    fb = page.evaluate("() => document.getElementById('fb').className")
    if fb != "ok":
        fail("keyboard-only answer was not accepted (fb=%s)" % fb)
    else:
        print("keyboard: opened a case and answered question 1 with no mouse")
    page.evaluate("() => window.__game.clearAll()")


def offline_check(page, url):
    """Kill the request the way school wifi does, and see what a kid is told."""
    page.route("**/cases.json*", lambda route: route.abort())
    page.goto(url + "?nointro=1", wait_until="domcontentloaded")
    page.wait_for_timeout(2000)
    if not page.evaluate("() => window.__game.loadFail()"):
        fail("a failed case load left the player with no message")
    else:
        text = page.evaluate("() => document.getElementById('failText').textContent")
        print("offline: %r" % text[:60])
    page.unroute("**/cases.json*")
    page.click("#retry")
    page.wait_for_timeout(2000)
    if page.evaluate("() => window.__game.loadFail()"):
        fail("Try again did not recover once the request worked")
    elif not page.evaluate("() => document.querySelectorAll('.casecard').length"):
        fail("Try again recovered, but the shelf came back empty")
    else:
        print("offline: Try again recovered and the shelf is back")


def nudge_check(page, url, settle_seconds=3):
    """Say nothing, and the game should say the one thing an adult would say."""
    page.goto(url + "?case=nia&nointro=1&nudge=%s" % settle_seconds, wait_until="domcontentloaded")
    page.evaluate("() => window.__game.clearAll()")
    page.goto(url + "?case=nia&nointro=1&nudge=%s" % settle_seconds, wait_until="domcontentloaded")
    page.wait_for_selector(".tile", timeout=15000)
    if "no order" in page.evaluate("() => document.getElementById('intro').textContent"):
        fail("the nudge was there before the player had a chance to look around")
        return
    page.wait_for_timeout(int(settle_seconds * 1000) + 1200)
    text = page.evaluate("() => document.getElementById('intro').textContent")
    if "no order" not in text:
        fail("sitting on an untouched phone never produced the nudge (%r)" % text[:60])
        return
    print("nudge: offered after %ss of nothing (%r)" % (settle_seconds, text[:46]))
    page.evaluate("() => window.__game.openApp('notes')")
    page.wait_for_timeout(500)
    if "no order" in page.evaluate("() => document.getElementById('intro').textContent"):
        fail("the nudge stayed on screen after the player started exploring")
    else:
        print("nudge: went quiet once the player opened something")
    page.evaluate("() => window.__game.clearAll()")


def hint_check(page, url, case):
    """The rule the game actually sells: no help until a real stall, and never in the first minute.

    Runs the real clock — ~70 s — because faking the timer would check nothing.
    """
    page.goto(url + "?case=nia&nointro=1", wait_until="domcontentloaded")
    page.evaluate("() => window.__game.clearAll()")
    page.goto(url + "?case=nia&nointro=1", wait_until="domcontentloaded")
    page.wait_for_selector(".tile", timeout=15000)

    if not page.evaluate("() => document.getElementById('hintbtn').disabled"):
        fail("a hint was offered before any stall")
        return
    print("hints: offered nothing at the start")

    # two wrong tries: a stall, but still inside the first minute
    for _ in range(2):
        page.fill("#answer", "zzz not an answer zzz")
        page.click("#send")
        page.wait_for_timeout(700)
    if not page.evaluate("() => document.getElementById('hintbtn').disabled"):
        fail("a hint was offered inside the first minute")
        return
    print("hints: still withheld at ~5 s with two wrong tries")

    # wait out the minute with the same stall in place
    waited = 0
    while waited < 75:
        page.wait_for_timeout(5000)
        waited += 5
        enabled = page.evaluate("() => !document.getElementById('hintbtn').disabled")
        if enabled:
            break
    if not enabled:
        fail("no hint offered after %s s of a real stall" % waited)
        return
    print("hints: offered after %s s of a real stall" % waited)

    page.click("#hintbtn")
    page.wait_for_timeout(400)
    first = page.evaluate("() => document.querySelectorAll('#hintbox .hint').length")
    if first != 1:
        fail("first hint did not appear (got %s rungs)" % first)
        return
    # the third rung must stay shut until the first two are open
    page.click("#hintbtn")
    page.wait_for_timeout(400)
    second = page.evaluate("() => document.querySelectorAll('#hintbox .hint').length")
    if second != 2:
        fail("second hint did not appear (got %s rungs)" % second)
        return
    page.click("#hintbtn")
    page.wait_for_timeout(400)
    third = page.evaluate("() => document.querySelectorAll('#hintbox .hint').length")
    label = page.evaluate("() => document.getElementById('hintbtn').textContent")
    if third != 3:
        fail("third hint did not appear (got %s rungs)" % third)
    if "no more" not in label.lower():
        fail("the ladder did not stop at three (button says %r)" % label)
    print("hints: ladder revealed 1 -> 2 -> 3 then %r" % label)
    page.evaluate("() => window.__game.clearAll()")


def shots(pw, url, out_dir, settle):
    for name, width, height, dsf, touch in VIEWS:
        browser = pw.chromium.launch()
        try:
            ctx = browser.new_context(
                viewport={"width": width, "height": height},
                device_scale_factor=dsf,
                has_touch=touch,
                is_mobile=touch,
            )
            page = ctx.new_page()
            page.goto(url + "?case=nia&nointro=1", wait_until="domcontentloaded")
            page.wait_for_function("() => !!window.__game && !!window.__game.state.case", timeout=20000)
            page.wait_for_selector(".tile", timeout=15000)
            page.wait_for_timeout(int(settle * 1000))  # let the photos paint
            path = out_dir / ("%s.png" % name)
            page.screenshot(path=str(path), timeout=90000)
            size = path.stat().st_size
            if size < MIN_BYTES:
                fail("%s shot is %s bytes (< %s) - that is a blank frame, not evidence" % (name, size, MIN_BYTES))
            else:
                print("%s shot: %s bytes at %sx%s" % (name, size, width, height))
        finally:
            browser.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True)
    ap.add_argument("--build", default=None, help="build marker that must be live before shooting")
    ap.add_argument("--out", default="qa/out")
    ap.add_argument("--settle", type=float, default=2.5)
    ap.add_argument("--timeout", type=int, default=300)
    ap.add_argument("--skip-hints", action="store_true",
                    help="skip the ~70 s hint-gate check (local iteration only)")
    args = ap.parse_args()

    if "localhost" in args.url or "127.0.0.1" in args.url:
        print("note: localhost is for a local dry run only - the gate needs the live URL")

    out_dir = ROOT / args.out
    out_dir.mkdir(parents=True, exist_ok=True)
    cases = load_cases()

    deployed = True
    if args.build and "127.0.0.1" not in args.url and "localhost" not in args.url:
        deployed = wait_for_build(args.url, args.build, args.timeout)

    if not deployed:
        # testing or shooting the previous build is worse than doing nothing: it looks like evidence
        print("stopping: the deploy under test is not live yet")
        return 1

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            page = browser.new_page(viewport={"width": 1200, "height": 900})
            smoke(page, args.url, cases)
            resume_check(page, args.url, cases[0][1])
            keyboard_check(page, args.url, cases[0][1])
            offline_check(page, args.url)
            nudge_check(page, args.url)
            if not args.skip_hints:
                hint_check(page, args.url, cases[0][1])
        finally:
            browser.close()
        shots(pw, args.url, out_dir, args.settle)

    print("\n" + ("%s problem(s)" % len(problems) if problems else "all checks passed"))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
