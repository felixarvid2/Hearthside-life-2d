"""Play and share a family neighbourhood through the Swedish and English UIs.

python tests/neighbourhood.py [optional-published-game-url]
The only simulation helper used to advance a game is the ordinary debug clock.
"""

import json
from pathlib import Path
from shutil import which
import sys
import tempfile

from playwright.sync_api import sync_playwright, expect

GAME = Path(__file__).resolve().parents[1] / "Hearthside-Life.html"
URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1/Hearthside-Life.html"
LETTER = "Här ska jag se Nils växa upp!"
errors = []


def open_game(browser, phone=False):
    p = browser.new_page(
        viewport={"width": 390, "height": 844} if phone else {"width": 1366, "height": 768},
        locale="sv-SE" if phone else "en-GB",
        is_mobile=phone,
        has_touch=True,
    )
    p.set_default_timeout(30000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    if len(sys.argv) == 1:
        p.route(URL, lambda r: r.fulfill(path=GAME))
    p.goto(URL)
    p.wait_for_function("window.hearthside?.ready === true")
    return p


def click(p, name):
    p.get_by_role("button", name=name, exact=True).first.tap()


def load_live(p, pause=True):
    p.wait_for_function("hearthside.game.mode() === 'live'")
    p.evaluate("""() => {
        window.g = hearthside.game
        window.s = g.state()
        window.house = () => s.households[s.activeHouseholdId]
        window.d = () => s.journal.districts[0]
        window.advance = (minute) => hearthside.debug.step(Math.round((minute-s.clock.minutes)*4))
    }""")
    if pause:
        p.evaluate("g.setSpeed(0)")


def book(p, page="quarter"):
    if not p.locator(".hb.modal").count():
        p.locator(".book-btn").tap()
    if not p.locator(f'.hb-content[data-page="{page}"]').count():
        if not p.locator(".hb-nav").is_visible():
            p.locator(".hb-index").tap()
        p.locator(f'.hb-link[data-page="{page}"]').tap()
    expect(p.locator(".hb-content")).to_have_attribute("data-page", page)


def upload(p, name, path):
    with p.expect_file_chooser() as chooser:
        click(p, name)
    chooser.value.set_files(path)


def campaign(p, family, street):
    click(p, "Nytt spel")
    p.get_by_text("Familjens kvarter", exact=True).tap()
    load_live(p)
    expect(p.locator(".hb-content")).to_have_attribute("data-page", "quarter")
    assert p.evaluate("s.clock.minutes === 390")
    book(p)
    assert p.evaluate("d().plots.every(x => x === null)")
    for slot, kind, name in [
        (1, "villa", "Villan"), (5, "cafe", "Lyckans kafé"),
        (3, "cottage", "Rosenhuset"), (7, "park", "Rosparken"),
        (8, "library", "Bokhörnan"), (9, "pool", "Poolen")
    ]:
        p.locator(f".hb-pin:nth-of-type({slot})").tap()
        expect(p.locator(".hb-content")).to_have_attribute("data-page", "district")
        choice = p.locator('.hb-content select:has(option[value="villa"])')
        expect(choice).to_be_in_viewport()
        choice.select_option(kind)
        p.get_by_label("Namn på kartan").fill(name)
        click(p, "Bygg på tomten")
        click(p, "Karta")
    expect(p.locator(".hb-pin.built")).to_have_count(6)
    click(p, "Släkt")
    p.locator(".hb-content textarea").fill(LETTER)
    click(p, "Skriv i gästboken")
    expect(p.locator(".hb-letter")).to_contain_text(LETTER)
    click(p, "Karta")
    p.locator(".hb-pin:nth-of-type(1)").tap()
    click(p, "Flytta in med hushållet")
    p.locator(".nbm-move").tap()
    p.locator(".nbm-move-dialog .modal-footer button:last-child").tap()
    p.evaluate("g.setSpeed(0);advance(9*60)")
    assert p.evaluate("house().homeLotId === d().plots[0]")
    book(p)
    click(p, "Bo i två hem över generationerna")
    expect(p.locator(".hb-content select")).to_have_value(p.evaluate("d().plots[2]"))
    click(p, "Granska flytt")
    click(p, "Flytta nu")
    expect(p.locator(".hb-content")).to_contain_text("Spela i nya hemmet")
    book(p)
    click(p, "Fest")
    start = p.locator('.hb-content input[type="time"]')
    start.fill("17:00")
    send = p.get_by_role("button", name="Bjud in till fest")
    expect(send).to_be_disabled()
    expect(p.locator(".hb-content")).to_contain_text("Alva jobbar")
    p.locator(".hb-content button").filter(has_text="Välj ").first.tap()
    expect(send).to_be_enabled()
    start.fill("18:00")
    send.tap()
    assert p.evaluate("s.journal.gatherings[0].status === 'planned'")
    click(p, "Fortsätt spela")
    p.evaluate("advance(19*60)")
    assert p.evaluate("s.activeLotId === d().plots[4]")
    assert p.evaluate("house().memberIds.every(id=>s.people[id].location.lotId===d().plots[4])")
    for width, height in [(390, 844), (844, 390), (1366, 768)]:
        p.set_viewport_size({"width":width, "height":height})
        p.wait_for_timeout(300)
        if p.locator('.vitals-toggle').get_attribute('aria-expanded') != 'true':
            p.locator('.vitals-toggle').tap()
        expect(p.locator('.vitals-bars')).to_be_visible()
        expect(p.locator('.ev-tracker')).to_be_visible()
        expect(p.locator('.ev-tracker')).to_contain_text("gäst på plats")
        needs=p.locator('.vitals-bars').bounding_box()
        event=p.locator('.ev-tracker').bounding_box()
        assert (event["y"] + event["height"] <= needs["y"]
                or needs["y"] + needs["height"] <= event["y"]
                or needs["x"] + needs["width"] <= event["x"]
                or event["x"] + event["width"] <= needs["x"]), (width, needs, event)
    p.set_viewport_size({"width":390, "height":844})
    p.evaluate("advance(22*60)")
    assert p.evaluate("s.activeLotId === d().plots[0]")
    assert p.evaluate("s.journal.gatherings[0].status === 'held'")
    assert p.evaluate("s.journal.gatherings[0].companions.some(id=>s.people[id].firstName==='Nils')")
    assert p.evaluate("house().memberIds.every(id=>s.people[id].memories.some(m=>m.text.includes('Lyckans kafé')))")
    book(p)
    expect(p.locator(".hb-content")).to_contain_text("6 / 6")
    click(p,"Gör ett vykort")
    card=p.get_by_alt_text("Vykort från kvarteret")
    expect(card).to_be_visible()
    card.evaluate("im=>im.decode()")
    assert card.evaluate("im=>im.naturalWidth===720 && im.naturalHeight===550")
    click(p,"Fäst i albumet")
    expect(p.locator(".hb-content")).to_contain_text("Visa vykort")
    assert p.evaluate("s.journal.album[0].pinned && s.journal.album[0].sourceId===d().id")
    click(p, "Dela")
    for action, path in [("Hämta med familjen", family), ("Hämta utan boende", street)]:
        with p.expect_download() as grab:
            click(p, action)
        grab.value.save_as(path)
    assert json.loads(family.read_text())["world"]["journal"]["letters"][0]["text"] == LETTER
    layout = street.read_text()
    assert "Lyckans kafé" in layout
    for private in [LETTER, "householdId", "familyTree", "Alva", "Nils", "gallery", "memories", "data:image", "album", "postcard"]:
        assert private not in layout, private
    print("PASS built, moved, rescheduled the reunion, travelled together and exported")
    p.context.close()


def open_family(p, path):
    click(p, "Load Game")
    upload(p, "Import a world file", path)
    expect(p.get_by_role("button", name="Open neighbourhood")).to_be_visible()
    expect(p.locator(".modal").last).to_contain_text("Ekbacken")
    click(p, "Open neighbourhood")
    load_live(p, False)
    assert p.evaluate("g.speed()===0 && d().id===s.journal.pinnedDistrict")
    p.locator(".book-btn").tap()
    expect(p.locator(".hb-content")).to_have_attribute("data-page", "quarter")
    expect(p.locator(".hb-content")).to_contain_text("6 / 6")
    expect(p.locator(".hb-content")).to_contain_text("View postcard")
    assert p.evaluate("s.journal.album[0].caption.includes('Nils')")
    click(p,"View postcard")
    picture = p.locator(".modal .hb-print.large")
    expect(picture).to_be_visible()
    picture.evaluate("im=>im.decode()")
    assert picture.evaluate("im=>im.complete && im.naturalWidth===720 && im.naturalHeight===550")
    p.keyboard.press("Escape")
    click(p, "Party")
    expect(p.locator(".hb-content")).to_contain_text("Gathering held")
    expect(p.locator(".hb-content")).to_contain_text("Nils")
    p.locator(".hb-street-tabs").get_by_role("button", name="Family", exact=True).tap()
    expect(p.locator(".hb-letter")).to_contain_text(LETTER)
    expect(p.locator(".hb-content")).to_contain_text("Rosenhuset")
    click(p, "Play here")
    assert p.evaluate("house().homeLotId === d().plots[2]")
    print("PASS imported a paused family world, checked history and switched homes")
    p.context.close()


def open_street(p, path):
    click(p, "Quick Play")
    load_live(p)
    before = p.evaluate("[house().id,house().homeLotId,house().funds]")
    book(p)
    upload(p, "Open without residents", path)
    expect(p.get_by_role("button", name="Add neighbourhood")).to_be_visible()
    assert p.evaluate("s.journal.districts.length === 0")
    expect(p.locator(".hb-street canvas")).to_be_visible()
    expect(p.locator(".hb-content")).to_contain_text("Lyckans kafé")
    click(p, "Add neighbourhood")
    assert p.evaluate("[house().id,house().homeLotId,house().funds]") == before
    assert p.evaluate("s.journal.letters.length === 0 && s.journal.gatherings.length===0 && s.journal.album.length===0")
    expect(p.locator(".hb-pin.built")).to_have_count(6)
    expect(p.locator(".hb-content")).to_contain_text("0 family homes")
    p.locator(".hb-pin:nth-of-type(3)").tap()
    expect(p.locator(".hb-content")).to_contain_text("Rosenhuset")
    expect(p.locator(".hb-content")).to_contain_text("Move household here")
    print("PASS previewed a buildings-only file and added the vacant homes without charge")
    p.context.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        family = Path(tmp) / "family.json"
        street = Path(tmp) / "street.json"
        campaign(open_game(browser, phone=True), family, street)
        open_family(open_game(browser), family)
        open_street(open_game(browser), street)
        browser.close()
        assert not errors, errors
