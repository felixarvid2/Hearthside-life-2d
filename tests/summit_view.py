"""Touch to set out, rest, summit and return together."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=382,height=768))
    p.set_default_timeout(12000)
    js('''()=>{
     window.team=()=>s.journal.chapters.jobs.find(j=>j.ascent)
     window.run=()=>team()?.ascent
     window.stats=()=>s.journal.square.books[id]
     window.stepSki=n=>hearthside.debug.step(n*4)
     s.clock.minutes=17*60
     for(const q of Object.values(s.people))q.queue=q.queue.filter(a=>a.interactionId!=='goToSchool')
    }''')
    wait(300)
    tap('.phone-btn')
    tap('[data-app=journeys]')
    tap('[data-activity="39"]')
    tap('[data-key=kit]')
    shot(p,'peakMenu')
    tap('[data-key=peak]')
    assert js('walkUntil(()=>run()?.at===1,150)[1]')
    wait(290)
    js('g.view.focusPerson(id);g.view.zoomAt(1.7/v.zoom,v.cx,v.cy)')
    js("stepSki(3)")
    shot(p,'trekNow')
    tap('[data-trek=rest]')
    assert js("walkUntil(()=>run()?.shelter&&team()?.started)[1]")
    shot(p,'trekRest')
    assert js("walkUntil(()=>run()?.at===4&&team()?.started)[1]")
    for i in range(4):
        shot(p,'trekPeak'+str(i))
        js("g.view.rotate(1)")
    assert js("walkUntil(()=>!run())[1]")
    assert js('stats().n.peaks===1&&stats().n.homeSafe===1')
    shot(p,'trekEnd')

    assert not p.locator('.trek-kit').is_visible()
    print("PASS phone booking, team rest, 4 views on the summit, and group return")

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastsummit')
            browser.close()
