"""Exercise the actual school journey, classroom and modular editor on a phone."""
from pathlib import Path
from neighbourhood import open_game, load_live, click, errors, sync_playwright, which, expect, book

out = Path('/tmp/hearthside-routes')
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    p = open_game(browser, True)
    p.set_default_timeout(5000)
    click(p, 'Nytt spel')
    p.get_by_text('Familjen Berg', exact=True).first.tap()
    load_live(p)
    p.evaluate("""s.settings.autonomy=false;house().memberIds.forEach(id=>s.people[id].career=null);
       s.clock.minutes=420;window.ch = s.journal.chapters""")

    def shot(name):
        p.wait_for_timeout(320)
        p.screenshot(path=out/(name+'.png'))
        assert not errors, errors

    def school():
        book(p, 'week')
        details = p.locator('details').filter(has=p.get_by_text('Skolvägen', exact=True)).last
        if not details.evaluate("e=>e.open"):
            details.locator('summary').first.tap()
        return details

    try:
        school().locator('select').first.select_option('1')
        click(p, 'Spara skolväg')
        assert p.evaluate("Object.values(ch.schoolModes).includes(1)")
        if p.locator('.hb.modal').count():
            p.keyboard.press('Escape')
        p.evaluate("""() => {
          for (let i=0;i<145&&!ch.rides.length;i++) hearthside.debug.step(4)
          hearthside.debug.step(20)
        }""")
        assert p.evaluate("ch.rides[0]?.data.leg==='out' && ch.rides[0].data.mode===1")
        shot('bus')
        p.evaluate('hearthside.debug.step(80)')
        school()
        click(p, 'Besök skolan')
        expect(p.locator('.hb.modal')).to_have_count(0)
        p.evaluate("hearthside.debug.step(220)")
        assert p.evaluate("ch.school===s.activeLotId")
        shot('class')
        school()
        click(p, 'Åk hem')
        p.evaluate("hearthside.debug.step(220)")
        assert p.evaluate("house().homeLotId===s.activeLotId")
        book(p, 'wood')
        p.locator('.hb-content select').filter(has=p.locator('option',has_text='Kökshörna')).first.select_option('1')
        grid = p.locator('.join-grid')
        expect(grid).to_be_visible()
        click(p, 'U')
        expect(grid.locator('.bench')).to_have_count(4)
        grid.locator('button').nth(20).tap()
        expect(grid.locator('.bench')).to_have_count(5)
        shot('nook')
        click(p,'Spara ritning')
        assert p.evaluate("ch.shops[house().id].library.at(-1).layout.length===8")
        p.set_viewport_size({'width':780,'height':360})
        assert p.locator('.hb-content').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        print('PASS school bus, campus visit, return, modular design, mobile layout')
    finally:
        shot('last')
        browser.close()
