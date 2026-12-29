"""Check clocks in the live HUD, workplace, schedule, and editable fields in both UI languages."""
from neighbourhood import book, open_game, load_live, errors, sync_playwright, which, expect
import re

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
    for phone in (True,False):
        p=open_game(browser,True)
        p.set_default_timeout(7000)
        p.get_by_role('button',name='Nytt spel',exact=True).first.tap()
        p.get_by_text('Familjen Berg',exact=True).first.tap()
        load_live(p)
        if not phone:
            p.set_viewport_size(dict(width=960,height=720))
            p.evaluate("localStorage.setItem('hearthside-pixel.language','en')")
            p.evaluate("hearthside.game.saveTo('slot-1', 'clock')")
            p.reload()
            p.locator('.menu-continue-btn').tap()
            load_live(p)
            assert p.evaluate("document.documentElement.lang")== "en"
        def check():
            p.wait_for_timeout(160)
            visible=p.locator('body').inner_text()
            assert not re.search(r'\b(?:AM|PM)\b',visible),visible[:800]
        for minute,expected in [(0,'00:00'),(65,'01:05'),(720,'12:00'),(1034,'17:14'),(1439,'23:59')]:
            p.evaluate('m=>s.clock.minutes=m',minute)
            expect(p.locator('.clock-time').first).to_have_text(expected)
            check()
        p.evaluate('s.clock.minutes=480')
        for page in ['calendar','work','routines']:
            book(p,page)
            check()
        start=p.locator('.hb-content input.clock24').first
        start.fill('1735')
        expect(start).to_have_value('17:35')
        start.fill('24:00')
        assert not start.evaluate('e=>e.validity.valid')
        start.fill('00:01')
        assert start.evaluate('e=>e.validity.valid')
        p.keyboard.press('Escape')
        p.evaluate("""() => {
            window.person = s.people[g.selected()];
            s.settings.autonomy=false;
            if(person.career)g.quitCareer(person.id);
            g.joinCareer(person.id,'astronomy');
            s.clock.minutes=850;hearthside.debug.step(4*55)
        }""")
        check()
        p.locator('.member.is-selected').first.tap()
        check()
        p.locator('.away-card').get_by_text('Till arbetsplatsen' if phone else 'Enter workplace').tap()
        expect(p.locator('.job-scene')).to_contain_text('15:05 / 23:00')
        check()
        p.close()
    assert not errors,errors[:4]
    print('PASS 24-hour HUD, calendar, job, time fields, midnight, noon and astronomy shift in English and Swedish')
