from pathlib import Path
Path('/tmp/v13').mkdir(parents=True, exist_ok=True)
from neighbourhood import book, open_game, load_live, errors, sync_playwright, which, expect,click
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
    p=open_game(browser,True)
    p.set_default_timeout(6000)
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
        s.settings.autonomy=false
        for(const id of house().memberIds) s.people[id].queue.slice().forEach(x=>g.cancel(id,x.id))
        hearthside.debug.step(8)
    }""")
    book(p,'succession')
    pics=p.locator('.age-strip img')
    expect(pics).to_have_count(7)
    for w,h in [(390,844),(1366,800)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(450)
        p.screenshot(path='/tmp/v13/ages%d.png'%w)
    for i,angle in enumerate(['Framifrån','Sida','Bakifrån']):
        click(p,angle)
        assert len(set(pics.evaluate_all('ns=>ns.map(n=>n.src)')))==7
        p.wait_for_timeout(160)
        p.locator('.age-strip').screenshot(path='/tmp/v13/views%d.png'%i)
    p.locator('.hb-people .hb-person').nth(1).tap()
    p.locator('.age-strip').screenshot(path='/tmp/v13/liv.png')
    p.locator('.hb-people .hb-person').first.tap()
    click(p,'Spara vinkel')
    click(p,'Ta foto')
    p.wait_for_function("s.journal.album.length>0")
    book(p,'station')
    book(p,'clubhouse')
    p.screenshot(path='/tmp/v13/club.png')
    click(p,'Dansa')
    p.evaluate("hearthside.debug.step(60)")
    p.wait_for_function("s.journal.evening.pairs.some(x=>x.start)")
    for i in range(4):
        p.evaluate("g.view.rotate(1)")
        p.wait_for_timeout(200)
        p.screenshot(path='/tmp/v13/party%d.png'%i)
    assert not errors,errors
    print('PASS seven distinct ages, front/profile/back, mobile and desktop, photo, station, paired dance from four angles')
