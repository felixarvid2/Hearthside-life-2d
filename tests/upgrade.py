"""Open an older slot in the latest build using one browser profile and an unchanged origin.

python tests/upgrade.py [path/to/old/Hearthside-Life.html]
With no path the 0.2.1 build is read from the local Git tag.
"""

from pathlib import Path
from shutil import which
import subprocess
import re
import sys

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
old = (Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1
       else subprocess.check_output(["git", "show", "v0.2.1:docs/index.html"], cwd=root))
new = (root / "Hearthside-Life.html").read_bytes()
url = "http://127.0.0.1/Hearthside-life-2d/Hearthside-Life.html"
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    ctx = browser.new_context(viewport={"width": 390, "height": 844},
                              locale="sv-SE", has_touch=True, is_mobile=True)

    def launch(html):
        p = ctx.new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route(url, lambda route: route.fulfill(body=html, content_type="text/html; charset=utf-8"))
        p.goto(url)
        p.wait_for_function("hearthside.ready===true")
        return p

    def snapshot(p):
        return p.evaluate("""() => {
            const g = hearthside.game
            g.setSpeed(0)
            const s = g.state(), h = s.households[s.activeHouseholdId]
            const people = h.memberIds.map(id => s.people[id])
            return {home: h.homeLotId, money: h.funds, id: h.id,
                objects: Object.keys(s.lots[h.homeLotId].objects).sort(),
                people: people.map(m => [m.firstName, m.id, m.outfits.current, m.career?.careerId])}
        }""")

    p = launch(old)
    version = re.search(r'\d+\.\d+\.\d+', p.title()).group()
    if len(sys.argv) == 1:
        assert version == '0.2.1'
    assert old != new
    p.get_by_role("button", name="Nytt spel", exact=True).tap()
    p.get_by_text("Familjen Berg", exact=True).tap()
    p.wait_for_function("hearthside.game.mode()==='live'")
    before = snapshot(p)
    p.locator(".vitals-toggle").tap()
    expect(p.locator(".vitals-bars")).to_be_visible()
    assert p.evaluate("hearthside.game.saveTo('slot-1', 'Berg original')")["ok"]
    p.close()

    p = launch(new)
    p.locator(".menu-continue-btn").tap()
    p.wait_for_function("hearthside.game.mode()==='live'")
    assert snapshot(p) == before
    expect(p.locator(".vitals-bars")).to_be_visible()
    p.locator(".book-btn").tap()
    expect(p.locator(".hb-content")).to_be_visible()
    assert p.evaluate("hearthside.game.state().journal.districts.length") == 0
    p.keyboard.press("Escape")
    assert p.evaluate("hearthside.game.saveTo('slot-2', 'Berg new')")["ok"]
    p.close()

    p = launch(new)
    p.get_by_role("button", name="Ladda spel", exact=True).tap()
    for title in ["Berg original", "Berg new"]:
        expect(p.locator(".slot-name", has_text=title).first).to_be_visible()
    assert not errors, errors
    browser.close()

print(f"PASS {version} IndexedDB upgrade, both slots, outfits, career, money, furniture, needs pin and journal")
