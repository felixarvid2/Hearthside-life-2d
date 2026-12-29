"""Run after npm run build. Uses Playwright and a fresh Chromium profile."""

from pathlib import Path
from shutil import which
import sys

from playwright.sync_api import expect, sync_playwright


def exercise(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_function("window.hearthside?.ready === true")
    page.get_by_role("button", name="Nytt spel", exact=True).first.tap()
    page.get_by_text("Familjen Berg", exact=True).first.tap()
    find = page.locator
    heart, camera = find(".vitals-toggle"), find(".camera-toggle")
    meters, actions = find(".vitals-bars"), find(".vitals-actions")
    tools = find("#camera-tools button")

    def show_lot():
        # Liv can depart for school during the first few minutes. The route view
        # intentionally hides the dock until the player returns to the lot.
        if find('.on-route .hud-trip').is_visible():
            find('.on-route .hud-trip').tap()

    def ready():
        page.wait_for_function("hearthside.game.mode() === 'live'")
        page.evaluate("window.game = hearthside.game; game.setSpeed(0)")
        show_lot()
        expect(heart).to_be_visible()

    def verify_person():
        page.wait_for_function("""() => {
            const p = game.state().people[game.selected()];
            const bars = [...document.querySelectorAll('.vital')];
            return document.querySelector('.vitals-name').textContent === p.firstName &&
                bars.length === 6 && bars.every(el => {
                    const value = Math.round(p.needs[el.dataset.need]);
                    return el.querySelector('i').style.width === value + '%' &&
                        el.lastElementChild.textContent === String(value);
                });
        }""")
        expect(meters).to_be_visible()

    def all_reachable():
        expect(tools).to_have_count(7)
        page.wait_for_function("""() => [...document.querySelectorAll('#camera-tools button')].every(b => {
            const r = b.getBoundingClientRect();
            const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return r.width >= 44 && r.height >= 44 && r.bottom <= innerHeight &&
                r.right <= innerWidth && r.left >= 0 && r.top >= 0 && b.contains(top);
        })""")

    ready()
    expect(heart).to_have_accessible_name("Fäst behov")
    expect(camera).to_have_accessible_name("Visa kameraknappar")
    expect(meters).to_be_hidden()
    expect(actions).to_be_hidden()
    expect(find("#camera-tools")).to_be_hidden()
    size = find(".camera-dock").bounding_box()
    assert size["width"] <= 104 and size["height"] <= 60, size
    targets = [button.bounding_box() for button in (heart, camera)]
    for box in targets:
        assert box["height"] >= 44 and box["width"] >= 44, box
    heart.tap()
    expect(heart).to_have_accessible_name("Lossa behov")
    verify_person()
    pinned = find(".camera-dock").bounding_box()
    assert pinned["width"] <= 180 and pinned["height"] <= 128, pinned
    bounds = [meter.bounding_box() for meter in find(".vital").all()]
    assert len(bounds) == 6
    assert len({round(b["x"]) for b in bounds}) == 2, bounds
    assert len({round(b["y"]) for b in bounds}) == 3, bounds
    assert all(b["width"] >= 66 and b["height"] >= 15 for b in bounds), bounds
    for name in ["Liv", "Lo"]:
        if page.evaluate("game.state().people[game.selected()].firstName") != name:
            find(".member").filter(has_text=name).tap()
        expect(find(".vitals-name")).to_have_text(name)
        verify_person()
    before = meters.inner_text()
    page.evaluate("hearthside.debug.step(35)")
    show_lot()
    expect(meters).not_to_have_text(before, use_inner_text=True)
    verify_person()
    print("OK  Six live needs, person switching and compact buttons")

    camera.tap()
    all_reachable()
    assert targets == [button.bounding_box() for button in (heart, camera)]
    expect(camera).to_have_accessible_name("Dölj kameraknappar")
    # Direction and length of a tile edge expose rotation and zoom without reading renderer internals.
    def tile_edge():
        return page.evaluate("""() => {
            const a = game.view.worldToScreen(10, 0, 10), b = game.view.worldToScreen(11, 0, 10);
            return [Math.round(100 * (b.x - a.x)), Math.round(100 * (b.y - a.y))];
        }""")
    edge = tile_edge()
    tools.nth(0).tap()
    assert tile_edge() != edge
    tools.nth(1).tap()
    assert tile_edge() == edge
    tools.nth(2).tap()
    assert abs(tile_edge()[0]) > abs(edge[0])
    tools.nth(3).tap()
    assert tile_edge() == edge
    wall = page.evaluate("game.view.cutaway()")
    tools.nth(4).tap()
    assert page.evaluate("game.view.cutaway()") != wall
    roof = page.evaluate("game.view.roofsVisible()")
    tools.nth(5).tap()
    assert page.evaluate("game.view.roofsVisible()") != roof
    point = "game.view.worldToScreen(10, 0, 10)"
    page.evaluate("game.view.pan(-50, 40)")
    before = page.evaluate(point)
    tools.nth(6).tap()
    assert page.evaluate(point) != before
    find(".clock").tap()
    expect(find("#camera-tools")).to_be_hidden()
    verify_person()
    camera.focus()
    page.keyboard.press("Enter")
    all_reachable()
    page.keyboard.press("Escape")
    expect(camera).to_be_focused()
    expect(find("#camera-tools")).to_be_hidden()
    print("OK  All camera tools, tap outside and keyboard dismissal")

    for button, tab in [(meters, "needs"), (actions, "queue")]:
        camera.tap()
        button.tap()
        expect(find(f'.panel .tab[data-id="{tab}"]')).to_have_attribute("aria-selected", "true")
        expect(find("#camera-tools")).to_be_hidden()
        page.keyboard.press("Escape")
        expect(meters).to_be_visible()
    camera.tap()
    page.set_viewport_size({"width": 568, "height": 320})
    expect(find(".hud-bottom #camera-tools")).to_be_visible()
    all_reachable()
    verify_person()
    assert actions.bounding_box()["y"] + actions.bounding_box()["height"] < find(".hud-bottom").bounding_box()["y"]
    page.set_viewport_size({"width": 320, "height": 568})
    expect(camera).to_have_attribute("aria-expanded", "false")
    verify_person()
    find('.mode-btn[data-mode="build"]').tap()
    expect(heart).to_be_hidden()
    expect(find(".level-select")).to_be_visible()
    camera.tap()
    all_reachable()
    camera.tap()
    find(".level-up").tap()
    expect(find(".level-label")).to_have_text("Våning 2")
    find(".level-down").tap()
    find('.mode-btn[data-mode="live"]').tap()
    verify_person()
    print("OK  Details, queue, rotation, small-screen building and floors")

    assert page.evaluate("game.saveTo('slot-1', 'Berg')")["ok"]
    for pinned in [True, False]:
        if not pinned:
            heart.tap()
        camera.tap()
        page.reload()
        page.wait_for_function("window.hearthside?.ready === true")
        find(".menu-continue-btn").tap()
        ready()
        expect(camera).to_have_attribute("aria-expanded", "false")
        expect(heart).to_have_attribute("aria-expanded", str(pinned).lower())
        if pinned:
            verify_person()
        else:
            expect(meters).to_be_hidden()
    assert not errors, errors
    print("OK  Browser keeps the pin setting and closes the temporary drawer on reload")


if __name__ == "__main__":
    standalone = Path(__file__).resolve().parents[1] / "Hearthside-Life.html"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        try:
            phone = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True,
                                     is_mobile=True, locale="sv-SE")
            phone.set_default_timeout(12000)
            if len(sys.argv) > 1:
                exercise(phone, sys.argv[1])
            else:
                # Serve the self-contained HTML in memory with a stable local storage origin.
                url = "http://127.0.0.1/Hearthside-Life.html"
                phone.route(url, lambda route: route.fulfill(path=standalone))
                exercise(phone, url)
        finally:
            browser.close()
