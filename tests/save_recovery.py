"""Reopen all seven slots offline, then verify both rejection and backup recovery.

Uses a throwaway profile with a test household only, even when run from the project directory.
"""
from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright

game = (Path(__file__).resolve().parents[1] / "Hearthside-Life.html").read_bytes()
url = "https://appassets.androidplatform.net/"
errors = []


def open_app(ctx):
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route(url, lambda route: route.fulfill(body=game, content_type="text/html; charset=utf-8"))
    page.goto(url)
    page.wait_for_function("hearthside.ready")
    page.evaluate("window.g = hearthside.game; void 0")
    return page


def truncate(page, slot):
    page.evaluate("""async id => {
        const read = request => new Promise((ok, fail) => {
            request.onsuccess = () => ok(request.result);
            request.onerror = () => fail(request.error);
        });
        const db = await read(indexedDB.open('hearthside-pixel'));
        const tx = db.transaction('saves', 'readwrite');
        const store = tx.objectStore('saves');
        const row = await read(store.get(id));
        row.data = row.data.slice(0, -20);
        await read(store.put(row, id));
        db.close();
    }""", slot)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    ctx = browser.new_context(offline=True, viewport={"width": 390, "height": 844},
                              has_touch=True, is_mobile=True, locale="sv-SE")
    p = open_app(ctx)
    p.get_by_role("button", name="Nytt spel", exact=True).first.tap()
    p.get_by_text("Familjen Berg", exact=True).first.tap()
    p.wait_for_function("g.mode() === 'live'")
    seed, start, name, funds = p.evaluate("""async () => {
        g.setSpeed(0);
        const s = g.state(), h = s.households[s.activeHouseholdId], time = s.clock.minutes;
        h.name = 'Österäng 💚';
        for (let i = 1; i <= 5; i++) {
            // Different times tell the five manual slots and the backups apart.
            s.clock.minutes = time + i;
            const r = await g.saveTo('slot-' + i, 'Österäng ' + i);
            if (!r.ok) throw new Error(r.reason);
            await hearthside.core.autosave();
        }
        await hearthside.core.autosaveIdle();
        return [s.seed, time, h.name, h.funds];
    }""")
    p.close()

    p = open_app(ctx)
    slots = p.evaluate("g.listSaves()")
    assert len(slots) == 7 and all(not x.get("empty") and not x.get("problem") for x in slots), slots
    for i in [3, 1, 2, 5, 4, 0, 6, 6, 1, 2]:
        key = {0: "backup", 6: "autosave"}.get(i, f"slot-{i}")
        current = p.evaluate("""async id => {
            const r = await g.loadFrom(id);
            if (!r.ok || r.report) throw new Error(JSON.stringify(r));
            g.setSpeed(0);
            const s = g.state(), h = s.households[s.activeHouseholdId];
            return [s.seed, s.clock.minutes, h.name, h.funds];
        }""", key)
        assert current[0] == seed and current[2:] == [name, funds], current
        if key.startswith("slot-"):
            assert current[1] == start + i, (key, current)
    print("PASS offline restart, all seven slots, non-ASCII household, ten reloads")

    truncate(p, "slot-1")
    assert not p.evaluate("g.loadFrom('slot-1')")["ok"]
    truncate(p, "autosave")
    result = p.evaluate("g.loadFrom('autosave')")
    assert result["ok"] and "backup" in result["report"][0], result
    assert p.evaluate("g.state().seed") == seed
    assert p.evaluate("g.state().households[g.state().activeHouseholdId].name") == name
    assert not errors, errors
    print("PASS damaged manual save rejected, previous intact autosave restored")
    browser.close()
