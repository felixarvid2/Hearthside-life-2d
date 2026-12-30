"""Camp planner and tent interaction, on foot, on a small phone."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    choose=lambda key,value:p.locator('.camp-itinerary [data-entry="'+key+'"]').first.select_option(value)
    p.set_viewport_size(dict(width=358,height=750))
    p.set_default_timeout(10000)
    park,gym=js("""()=>{
     window.camp=()=>s.journal.square.books[s.activeHouseholdId]
     window.group=()=>s.households[s.activeHouseholdId].memberIds.map(id=>s.people[id])
     window.skipTo=m=>{s.clock.minutes=m-1;hearthside.debug.step(4)}
     for(const q of group())q.queue=q.queue.filter(a=>a.interactionId!=='goToSchool')
     s.clock.minutes=420
     const site=key=>Object.values(s.lots).find(l=>l.venueType===key)
     return [site('park').id,site('gym').id]
    }""")
    wait(260)
    tap('.phone-btn')


    tap('[data-app=journeys]')
    tap('[data-activity="37"]')
    shot(p,'campA')
    choose('site',park)
    tap('[data-key=site]')
    shot(p,'campB')
    choose('program12.0','songs')
    tap('[data-day="1"]')
    choose('stopover',gym)
    choose('program12.1','print')
    shot(p,'campC')
    tap('[data-key=once]')
    assert js('camp().n.nextCamp===5&&camp().n.trip===2')
    shot(p,'campD')
    p.keyboard.press("Escape")
    wait(230)
    js('window.day=camp().n.nextCamp*1440;skipTo(day+600)')
    assert js('walkUntil(()=>s.activeLotId==="'+park+'"&&!travel(),165)')[1]
    js('skipTo(day+720);advance(day+738)')
    wait(250)
    js('window.zoomTent=()=>panTo(f().plot.x+camp().n["pitchX.0"]+.5, f().plot.z+camp().n["pitchZ.0"]+.5,3);zoomTent()')
    shot(p,'tentDay')
    js('advance(day+775);skipTo(day+1320);advance(day+1340)')
    shot(p,'tentNight')
    assert js('group().every(q=>q.queue[0]?.data.chapter==="outing.rest"&&q.location.posture==="lying")')
    point=js('pos(f().plot.x+camp().n["pitchX.0"]+.5, f().plot.z+camp().n["pitchZ.0"]+.5,.64)')
    assert point[2]['kind']=='tents',point
    p.touchscreen.tap(*point[:2])
    p.locator('.camp-itinerary').wait_for()
    assert p.locator('[data-entry="duration"]').is_disabled()
    assert p.locator('[data-key="early"]').is_enabled()
    shot(p,'campSleep')

    print('PASS 358px camp planner, day-specific stops, physical meeting and touchable tent at night')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastcampWeek')
            browser.close()
