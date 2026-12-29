"""Join a live shift and take a freelance commission through the Swedish phone UI."""
from neighbourhood import book, open_game, load_live, errors, sync_playwright, which

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
    p=open_game(browser,True)
    p.set_default_timeout(6000)
    p.get_by_role('button',name='Nytt spel',exact=True).first.tap()
    p.get_by_text('Familjen Berg',exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
        window.worker=s.people[g.selected()]
        if(worker.career)g.quitCareer(worker.id)
        s.settings.autonomy=false
    }""")
    def shot(key):
        p.wait_for_timeout(300)
        p.screenshot(path='/tmp/jobs'+key+'.png')
    def panel():
        book(p,'shifts')
        p.locator('.hb-content').get_by_text('Karriär',exact=True).tap()
    panel()
    p.locator('.job-filters [data-kind=site]').tap()
    assert p.locator('.job-listing:visible').count()==11
    shot('board')
    p.locator('.job-listing[data-job=baker] button').tap()
    p.wait_for_function('worker.career?.careerId==="baker"')
    p.evaluate("""() => {
        s.clock.minutes=1440+310
        hearthside.debug.step(4*55)
    }""")
    shot('employed')
    p.locator('.job-tools').get_by_text('Till arbetsplatsen').tap()
    shot('scene')
    p.locator('.job-pin').nth(1).tap()
    p.wait_for_function('worker.career.site?.station===1')
    p.evaluate("g.setSpeed(0);hearthside.debug.step(4*10)")
    shot('working')
    p.evaluate("hearthside.debug.step(4*26)")
    assert p.evaluate("worker.career.site.done[0]===1")
    p.set_viewport_size(dict(width=320,height=620))
    shot('narrow')
    assert p.locator('.job-scene .modal-body').evaluate('e=>e.scrollWidth<=e.clientWidth')
    p.set_viewport_size(dict(width=1200,height=810))
    shot('wide')
    p.keyboard.press('Escape')
    p.locator('.member.is-selected').first.tap()
    p.locator('.away-card').get_by_text('Till arbetsplatsen').tap()
    p.locator('.job-scene').wait_for()
    assert p.locator('.job-pin.finished').count()==1
    p.keyboard.press('Escape')
    p.evaluate("advance(1440+850);g.quitCareer(worker.id)")
    p.set_viewport_size(dict(width=390,height=844))
    panel()
    p.locator('.job-filters [data-kind=free]').tap()
    assert p.locator('.job-listing:visible').count()==8
    p.locator('.job-controls input').fill('blogg')
    assert p.locator('.job-listing:visible').count()==1
    p.locator('.job-listing[data-job=blog] button').tap()
    shot('free')
    p.get_by_text('Ta uppdrag',exact=True).first.tap()
    shot('blog')
    for n in range(3):
        p.locator('.job-tools button').first.tap()
        p.evaluate("g.setSpeed(0);hearthside.debug.step(4*35)")
        p.wait_for_function('worker.career.project.step==='+str(n+1))
    p.get_by_text('Leverera och få betalt',exact=True).tap()
    p.wait_for_function('worker.career.daysWorked===1')
    assert not errors,errors[:4]
    print('PASS phone job search, workplace, station, blog commission delivery')
