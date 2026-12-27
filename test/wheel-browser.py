"""Mobile browser checks for the wheel games (Chromium, iPhone-sized viewport, touch).

For every wheel game it: opens the game from the lobby, checks there is no horizontal
overflow, spins/plays once, and checks the result banner, the payout math shown to the
player (bet x multiplier = paid) and the guest balance change in localStorage all agree.
It also opens the Rules & odds sheet and saves phone screenshots to test/screens/.
"""
import json
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:3000")
OUT = os.path.join(os.path.dirname(__file__), "screens")
os.makedirs(OUT, exist_ok=True)
results = []


def check(name, ok, extra=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f" — {extra}" if extra else ""))


GAMES = [
    ("Wheel of Fortune", "SPIN", 8000),
    ("Diamond Rush", "SPIN", 7500),
    ("Plinko Brass", "DROP", 6000),
    ("Keno Gold", "DRAW", 9000),
    ("Scratch Rvision", "SCRATCH", 4000),
    ("Multiplier Ladder", "CLIMB", 9000),
]


def balance(page):
    return page.evaluate(
        "() => { for (const k of Object.keys(localStorage)) if (k.toLowerCase().includes('profile')) { const v = JSON.parse(localStorage.getItem(k)); if (v && typeof v.balance === 'number') return v.balance; } return null; }"
    )


PROFILE = {
    "uid": "guest", "displayName": "Guest Player", "email": "guest@local", "balance": 5000,
    "totalWagered": 0, "totalWon": 0, "biggestWin": 0, "gamesPlayed": 0, "gamesWon": 0, "lastFaucetMs": 0,
}


def seed_wallet(page):
    page.goto(BASE, wait_until="domcontentloaded")
    page.evaluate("(p) => localStorage.setItem('casino_etoile_guest_profile_v1', JSON.stringify(p))", PROFILE)
    page.evaluate("() => { localStorage.removeItem('casino_etoile_guest_bets_v1'); localStorage.removeItem('casino_etoile_guest_txs_v1'); }")


def run(page, title, play_label, wait_ms):
    seed_wallet(page)
    page.goto(BASE, wait_until="networkidle")
    page.fill('input[type="text"]', title)
    page.wait_for_timeout(300)
    tile = page.locator(f'button:has-text("{title}")').first
    tile.click()
    page.wait_for_selector(f'button:has-text("{play_label}")', timeout=15000)
    page.wait_for_timeout(700)

    overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    check(f"{title}: no horizontal overflow on a 390px phone", overflow <= 1, f"overflow {overflow}px")

    if title == "Keno Gold":
        page.click('button:has-text("Quick pick")')
        page.wait_for_timeout(200)
    before = balance(page)
    slug = re.sub(r"[^a-z0-9]+", "_", title.lower())
    page.screenshot(path=f"{OUT}/{slug}_idle.png")

    play = page.locator(f'button:has-text("{play_label}")').last
    check(f"{title}: play button enabled before round", play.is_enabled())
    play.click()
    page.wait_for_timeout(600)

    if title == "Scratch Rvision":
        check(f"{title}: foil is drawn over the card", page.locator("canvas").count() == 9)
        page.wait_for_selector('button:has-text("Reveal all")', timeout=4000)
        page.screenshot(path=f"{OUT}/{slug}_card.png")
        page.click('button:has-text("Reveal all")')

    page.wait_for_selector('[aria-live="polite"]', timeout=wait_ms)
    page.wait_for_timeout(500)
    banner = page.locator('[aria-live="polite"]').first.inner_text()
    page.screenshot(path=f"{OUT}/{slug}_result.png", full_page=True)
    print(f"    banner: {banner.replace(chr(10), ' | ')}")

    m = re.search(r"([\d,.]+)\s*×\s*([\d.]+)\s*=\s*([\d,.]+)", banner)
    check(f"{title}: result banner shows bet × multiplier = paid", m is not None)
    if m:
        bet, mult, paid = (float(x.replace(",", "")) for x in m.groups())
        check(f"{title}: shown payout equals bet × visible multiplier", abs(round(bet * mult, 2) - paid) < 0.01, f"{bet} × {mult} = {paid}")
    after = balance(page)
    if before is not None and after is not None and m:
        head = banner.split("\n")[1] if "\n" in banner else ""
        expected = before - bet + paid if head.startswith("+") or paid > 0 else before - bet
        check(f"{title}: balance changed by paid − bet", abs(after - expected) < 0.01, f"{before} → {after}, expected {expected}")

    # Rules & odds sheet
    page.click('button:has-text("Rules & odds")')
    page.wait_for_selector('[role="dialog"]', timeout=3000)
    page.wait_for_timeout(300)
    text = page.locator('[role="dialog"]').inner_text()
    check(f"{title}: rules sheet shows RTP and odds", "RTP" in text and "%" in text)
    page.screenshot(path=f"{OUT}/{slug}_rules.png")
    page.click('[role="dialog"] button[aria-label="Close"]')

    # Second round: make sure the game can be played again right away
    check(f"{title}: play button re-enabled after round", page.locator(f'button:has-text("{play_label}")').last.is_enabled())


def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/chromium"), args=["--no-sandbox"])
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        )
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "favicon" not in m.text else None)
        only = sys.argv[1:] or None
        for title, label, wait in GAMES:
            if only and not any(o.lower() in title.lower() for o in only):
                continue
            print(f"\n== {title}")
            try:
                run(page, title, label, wait)
            except Exception as e:  # noqa: BLE001
                check(f"{title}: flow completed", False, repr(e)[:300])
                page.screenshot(path=f"{OUT}/{re.sub(r'[^a-z0-9]+', '_', title.lower())}_error.png")
        browser.close()
    real_errors = [e for e in errors if "favicon" not in e and "Download the React DevTools" not in e]
    check("no JavaScript errors", not real_errors, "; ".join(real_errors[:3])[:300])
    passed = sum(1 for _, ok in results if ok)
    print(f"\n{passed}/{len(results)} checks passed")
    sys.exit(0 if passed == len(results) else 1)


if __name__ == "__main__":
    main()
