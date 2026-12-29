"""Check in a guest downstairs and follow them on a narrow touchscreen."""
from neighbourhood import open_game, load_live, click, errors, sync_playwright, which, expect, book

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    p = open_game(browser, True)
    p.set_viewport_size({'width': 360, 'height': 694})
    p.set_default_timeout(10000)
    try:
        click(p, 'Nytt spel')
        p.get_by_text('Familjen Berg', exact=True).first.tap()
        load_live(p)
        assert p.evaluate("""() => {
            g.setMode('build')
            const result = g.manage({kind:'landscape',tool:'dig',level:0,ends:[6,6,16,16]})
            g.setMode('live')
            return result.ok
        }""")
        book(p, 'cafe')
        p.locator('.hb-content input[type=text]').first.fill('Källarvalvet')
        click(p, 'Starta för $75')
        content = p.locator('.hb-content')
        expect(content).to_contain_text('Rum och våningar')
        assert content.evaluate('el => el.scrollWidth <= el.clientWidth')
        p.get_by_label('Våning för nya gäster').select_option('4')
        click(p, 'Checka in')
        expect(content).to_contain_text('Mål · Källare B1')
        p.keyboard.press('Escape')
        p.evaluate('g.setSpeed(0);hearthside.debug.step(100)')
        book(p, 'cafe')
        click(p, 'Visa gäst · Källare B1')
        p.wait_for_function('g.view.level()===4')
        assert not errors, errors
        assert not p.evaluate('g.crashGuard.totalErrors'), p.evaluate('g.crashGuard.recent')
        print('PASS 360px café controls, floor selection and camera focus')
    finally:
        browser.close()
