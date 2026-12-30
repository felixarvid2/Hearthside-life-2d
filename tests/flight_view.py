"""Launch and fly through all eight encounters with a family member on a phone."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_default_timeout(10000)
    p.set_viewport_size(dict(width=358,height=750))
    js("""()=>{
     s.clock.minutes=18*60
     for(const a of Object.values(s.people))a.queue=a.queue.filter(x=>x.interactionId!=='goToSchool')
     window.sq=(key,value='')=>g.manage({kind:'square',personId:id,step:36,key,value})
     window.flight=()=>s.journal.chapters.jobs.find(j=>j.key==='square.space')
     window.details=()=>s.journal.square.books[s.activeHouseholdId]
     window.team=()=>s.households[s.activeHouseholdId].memberIds
     const t=sq('astro')
     window.readout=()=>[s.clock.minutes,!!flight(),flight()?.started,flight()?.orbit?.commands,details().t.flight]
     s.journal.square.books[id].n.astro=1
     Object.assign(details().n,{rocket:3,padX:2,padZ:19})
     details().t.padLot=s.activeLotId
     if(actor.queue.length)walkUntil(()=>!actor.queue.length)
     return readout()
    }""")
    wait(250)
    js('panTo(home.x+2.5,home.z+19.5,2)')
    wait(350)
    shot(p,'padTap')
    pt=js('pos(home.x+2.5,home.z+19.5,1.05)')

    assert pt[2]['kind']=='rocket'
    p.touchscreen.tap(*pt[:2])
    shot(p,'padMenu')
    tap('[data-key^="crew."]')
    tap('[data-key="space"]')

    assert js('walkUntil(()=>flight()?.started)')[1]
    wait(285)
    shot(p,'padCountdown')
    js('advance(s.clock.minutes+8)')
    wait(180)
    shot(p,'wideOrbit')


    tap('button[data-lane].aim')
    tap('button[data-instrument].aim')
    js('advance(s.clock.minutes+4)')
    shot(p,'orbit1')


    p.set_viewport_size(dict(width=740,height=340))
    wait(220)
    shot(p,'orbitL')

    for i in range(7):
        tap('button[data-lane].aim')
        tap('button[data-instrument].aim')
        js("advance(s.clock.minutes+5)")
        wait(170)
        assert js("flight().orbit.commands.length")==i+2
    assert p.locator('.flight-watch').inner_text().endswith('8/8')
    assert '110' in p.locator('.flight-score').inner_text()
    shot(p,'orbitDown')
    p.set_viewport_size(dict(width=320,height=660))
    js("advance(s.clock.minutes+4)")
    shot(p,'orbitDownSmall')
    js("advance(s.clock.minutes+6)")

    shot(p,'orbitHome')
    assert js('!flight()&&details().n.flight===1&&details().n.recordFlight0===110')
    assert not p.locator('.flight-panel').is_visible()
    print('PASS touchable launch pad, two travellers, both orientations, eight rendezvous and landing')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastflight')
            browser.close()
