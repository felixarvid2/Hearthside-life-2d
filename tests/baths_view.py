"""Travel via phone, then touch the sauna, workstations and outdoor yoga mats."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=382,height=768))
    p.set_default_timeout(12000)
    js('''()=>{
     window.team=()=>s.journal.chapters.jobs.find(j=>j.key.startsWith('square.spa'))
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

    js("""()=>{
     window.atSpa=key=>{
        const f0=f(),mo=l('Lindvallen')
        for(let d=0;d<150;d+=4){
            for(let angle=0;angle<6.28;angle+=.17){
               const x=191+Math.round(Math.cos(angle)*d)
               const y=380+Math.round(Math.sin(angle)*d)
               const pick=g.view.pick(x,y)
               if(pick?.kind==='resort'&&pick.key===key)return [x,y]
            }
        }
     }
    }""")
    for i in [0,2,3,1,4,5]:
        key='spa'+str(i)
        if i:
            x,z=[(16,12),(21,16.5),(17.5,19),(13,17.5),(11.5,14),(13.5,13.5)][i]
            js("([x,z])=>panTo(l('Lindvallen').x+x,l('Lindvallen').z+z,2)",[x,z])
            wait(350)
            pt=js('atSpa("'+key+'")')

            assert pt
            p.touchscreen.tap(*pt)
        tap('[data-key='+key+']')
        assert js("walkUntil(()=>team()?.started,160)[1]"),js("cityInfo()")
        js('g.view.focusPerson(id);g.view.zoomAt(2.2/v.zoom,v.cx,v.cy)')
        js("stepSki(2)")
        if i==0:assert js("actor.outfits.current.category==='swim'&&team().who.length===2")
        if i==2 or i==3:assert js("team().who.length===2")
        shot(p,'spa'+str(i))
        if i==2:
            for j in range(4):
                shot(p,'shoulder'+str(j))
                js('g.view.rotate(1)')
        assert js("walkUntil(()=>!team())[1]")
        js("stepSki(2)")
    assert js("stats().n.spa===6&&stats().t.polish")

    print("PASS all six spa stations, bath, both staff treatments and recovery")

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastbaths')
            browser.close()
