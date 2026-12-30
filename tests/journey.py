"""Check a live group trip in both directions. Run with an optional published URL."""
from pathlib import Path
from neighbourhood import open_game, load_live, errors, sync_playwright, which, expect, click

out = Path('/tmp/v151')
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'), args=['--no-sandbox'])
    p = open_game(browser, True)
    p.set_default_timeout(5000)
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
        s.clock.minutes=5*1440+600
        s.weather.current='clear'
        s.settings.autonomy=false
        s.settings.visitors=false
        window.park=Object.values(s.lots).find(l=>l.venueType==='park')
        window.trip=()=>s.schedule.find(e=>e.kind==='travelArrive')
        window.ok=r=>{if(!r.ok)throw Error(r.reason)}
        window.shore=(action,data={})=>ok(g.manage({kind:'coast',action,personId:house().memberIds[0],...data}))
        for(const id of house().memberIds) s.people[id].queue.slice().forEach(x=>g.cancel(id,x.id))
    }""")
    chip=p.locator('.hud-trip')
    for mode in range(6):
        if mode==2:
            p.set_viewport_size(dict(width=1100,height=765))
        p.evaluate("""m => {
            if(m<4){
                s.journal.city.vehicles[house().id]=m
                ok(g.travel(house().memberIds,m%2?house().homeLotId:park.id))
                hearthside.debug.step(1)
            }else if(m===4){
                shore('create')
                const start=5*1440+840,back=5*1440+960
                shore('reserve',{people:house().memberIds,start,back,bikes:true,sitter:true})
                advance(start+1)
            }else advance(5*1440+961)
            window.dest=trip().data.lotId
            window.begin=trip().data.start
            window.end=trip().at
        }""",mode)
        expect(chip).to_be_visible()
        for phase in [0.07,0.5,0.93]:
            # The last person to reach the door can delay departure. A
            # crossing occupied by a resident can also change the ETA.
            p.evaluate('f=>{advance(begin+(end-begin)*f);if(trip())end=trip().at}',phase)
            p.wait_for_timeout(340)
            assert not errors,errors
            assert not p.get_by_text('Något gick fel',exact=True).is_visible(),p.locator('body').inner_text()[-600:]
            assert p.evaluate('!!g.gameView.following')
            p.screenshot(path=out/f'route-{mode}-{phase}.png')
            if phase==0.5:
                arrival=p.evaluate("new Date(end*60000).toISOString().slice(11,16)")
                assert arrival in chip.inner_text(), (arrival, chip.inner_text(), p.evaluate('trip()'))
                assert p.evaluate("house().memberIds.every(i=>!s.people[i].location.transit || s.people[i].location.until===end)")
                pressed=chip.get_attribute("aria-pressed")
                assert pressed=='true'
                paused_time=p.evaluate('s.clock.minutes')
                chip.tap()
                p.wait_for_function('!g.gameView.following')
                chip.tap()
                p.wait_for_function('g.gameView.following')
                assert paused_time==p.evaluate('s.clock.minutes')
        p.evaluate('advance(end+1)')
        expect(chip).to_be_hidden()
        assert p.evaluate('s.activeLotId===dest && house().memberIds.every(i=>s.people[i].location.lotId===dest)')
        print('PASS trip',mode,flush=True)
    browser.close()
