"""Call a taxi on the phone and follow the whole party across the channel."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    p.set_default_timeout(6000)
    tap=lambda sel:p.locator(sel).first.tap()
    js("""()=>{
     s.clock.minutes=7680;s.settings.weather=false;s.weather.current='clear'
     for(let u of Object.values(s.people)){u.career=null;for(const job of u.queue)if(job.interactionId==='goToSchool')g.cancel(u.id,job.id)}
     hearthside.debug.step(4)
     window.pickup=()=>s.journal.taxis[s.activeHouseholdId]
     window.cabride=()=>{const r=ride();if(!r?.taxi)return;const i=r.stops.findIndex(q=>q.at>=s.clock.minutes);return r.stops[i<1?1:i].by}
    }""")
    wait(300)
    tap('.phone-btn')
    tap('.phone-quick[data-activity=taxi]')
    tap('.cab-people button:nth-child(2)')
    shot(p,'dialCab')
    assert p.locator('.cab-destination').input_value()=='lindo:0'
    assert '68' in p.locator('.cab-fare').inner_text()
    money=js('s.households[s.activeHouseholdId].funds')
    tap('.cab-order')
    assert js("walkUntil(()=>pickup()?.stage==='pickup',15)[1]")
    code=js('pickup().code')
    p.locator('.phone-btn.cab-pending').wait_for()
    shot(p,'cabStatus')
    assert js("walkUntil(()=>pickup()?.stage==='boarding',28)[1]")
    wait(250)
    assert 'Till taxin' in p.locator('.hud-trip').inner_text()
    assert js("walkUntil(()=>!!ride(),35)[1]")
    assert js('ride().taxi')==code
    assert js('ride().people.length')==2
    assert js('s.households[s.activeHouseholdId].funds')==money-6800
    js('g.view.focusPerson(id); g.view.zoomAt(1.05/v.zoom,v.cx,v.cy)')
    for leg,label in [(3,'cabMainland'),(4,'cabFerry'),(3,'cabIsland')]:
        assert js('n=>walkUntil(()=>cabride()===n,26)[1]',leg)
        js("hearthside.debug.step(3)")
        wait(500)
        shot(p,label)
        assert ('Bilfärja' if leg==4 else 'Taxi '+code) in p.locator('.hud-trip').inner_text()
    assert js("walkUntil(()=>!ride(),35)[1]")
    assert js("s.lots[actor.location.lotId].name")=='Talltorpet'
    shot(p,'atCabin')
    tap('.phone-btn')
    tap('.phone-quick[data-activity=taxi]')
    assert p.locator('.cab-people button[aria-pressed=true]').count()==2
    assert p.locator('.cab-destination').input_value()==js('home.id')
    tap('.cab-order')
    assert js("walkUntil(()=>!!ride(),60)[1]")
    assert js('ride().people.length')==2
    assert js("walkUntil(()=>!ride(),60)[1]")
    assert js('s.households[s.activeHouseholdId].memberIds.every(k=>s.people[k].location.lotId===home.id)')
    assert js('s.households[s.activeHouseholdId].funds')==money-8800
    print('PASS call a taxi, watch the car, ferry, island and drive home together with two correct receipts')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_viewport_size({'width':390,'height':764})
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastCab')
            browser.close()
