"""Excavate a dated object, inspect a glyph and open the moon temple on a phone."""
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
    js("""()=>{
     window.jr=()=>s.journal.square.books[s.activeHouseholdId].n
     window.call=(step,key,value='')=>g.manage({kind:'square',step,key,value,personId:id}).ok
     for(let i=0;i<5;i++)if(!call(40,'move3'))throw Error('boat east')
     for(let i=0;i<2;i++)if(!call(40,'move2'))throw Error('boat south')
     window.stopDig=()=>walkUntil(()=>!travel()&&!actor.queue.length&&!stats().t.afterTrip,185)
    }""")
    assert js("walkUntil(()=>jr().temple)[1]")
    tap('.phone-btn')
    tap('[data-app=journeys]')
    tap('[data-activity="41"]')
    tap('[data-key=tools]')
    tap('[data-key=gate][data-glyph=sun]')
    shot(p,'ruinStart')
    tap('[data-key=dig]')
    assert js("stopDig()[1]&&jr().relic===1")
    wait(300)
    js('g.view.focusPerson(id);g.view.zoomAt(1.7/v.zoom,v.cx,v.cy)')
    shot(p,'solvikDig')
    js("""()=>{
     window.ruinPt=room=>{
        for(let d=0;d<165;d+=4)for(let angle=0;angle<6.28;angle+=.17){
           const x=191+Math.round(Math.cos(angle)*d)
           const y=380+Math.round(Math.sin(angle)*d)
           const pick=g.view.pick(x,y)
           if(pick?.kind==='ruin'&&pick.room===room)return [x,y]
        }
     }
    }""")
    def ruin(room):
        pt=js('ruinPt('+str(room)+')')
        assert pt,room
        p.touchscreen.tap(*pt)
        p.locator('.ruin-chamber.tapped').wait_for()
    ruin(0)
    tap('[data-key="scrub.0"]')
    assert js("stopDig()[1]&&jr()['antique.0']===2")
    ruin(0)
    p.locator('[data-key="date.0"]').first.scroll_into_view_if_needed()
    shot(p,'fieldLog')
    tap('[data-key="date.0"][data-glyph="0"]')
    if js("jr()['antique.0']===2"):
        tap('[data-key="date.0"].btn-primary')
    tap('[data-key=study1]')
    assert js("stopDig()[1]&&jr().survey1")
    wait(300)
    js('g.view.focusPerson(id)')
    shot(p,'moon')
    ruin(1)
    for k in ['1','2','0']:
        tap('[data-key=seal][data-glyph="'+k+'"]')
    tap('[data-key=shrine]')
    assert js("stopDig()[1]&&jr().shrine")
    shot(p,'moonOpen')

    print('PASS sailing discovery, gate, remote dig, clay cleaning, date guess, glyphs and opened chamber')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastruins')
            browser.close()
