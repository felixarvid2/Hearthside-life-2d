"""Visit every Square chapter on a narrow phone and build a tattoo."""
from neighbourhood import open_game, load_live, click, errors, sync_playwright, which, expect, book

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    p = open_game(browser, True)
    p.set_viewport_size({'width': 360, 'height': 694})
    p.set_default_timeout(15000)
    try:
        click(p, 'Nytt spel')
        p.get_by_text('Familjen Berg', exact=True).first.tap()
        load_live(p)
        book(p, 'square')
        content = p.locator('.hb-content')
        for part in range(6):
            p.locator('.sq-tabs button').nth(part).tap()
            for step in range(part*10,part*10+10):
                p.locator('.sq-switch select').select_option(str(step))
                expect(p.locator('.sq-switch select')).to_have_value(str(step))
                assert content.evaluate('el => el.scrollWidth <= el.clientWidth+1'), step
                if step==15:
                    p.locator('.sq-pixels button').nth(3).tap()
                    click(p, 'Spara motiv')
                    expect(p.locator('.sq-pixels button').nth(3)).to_have_attribute('aria-pressed','true')
                if step==40:
                    click(p,'→')
                    expect(p.locator('.sq-sea span').nth(1)).to_have_text('⛵')
                if step==42:
                    p.get_by_label('Enhetsnamn').fill('Telefon')
                    p.get_by_text('Spara kopia',exact=True).tap()
                    expect(content).to_contain_text('Telefon · ')
                if step==43:
                    query=p.get_by_label('Sök i galleriet')
                    query.fill('Sjöboden')
                    expect(content).to_contain_text('Sjöboden')
                    query.fill('')
                if step==46:
                    p.get_by_label('Namn',exact=True).first.fill('Papperskonst')
                    click(p,'Skapa tillägg')
                    expect(content).to_contain_text('Papperskonst')
                if step in [0,15,40,59]:
                    p.screenshot(path='/tmp/square'+str(step)+'.png')
                assert not errors, errors
            print('PASS mobile chapters',part*10,part*10+9,flush=True)
        assert not p.evaluate('g.crashGuard.totalErrors'), p.evaluate('g.crashGuard.recent')
    finally:
        if errors: print(errors)
        p.screenshot(path='/tmp/square-end.png')
        browser.close()
