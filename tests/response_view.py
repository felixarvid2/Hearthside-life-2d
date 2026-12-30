"""Follow the engine from a real fire, repeat on four touch layouts."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    p.set_viewport_size(dict(width=390,height=764))
    wait(250)
    assert js("""()=>{
        actor.career=null; actor.needs.hunger=5;
        window.owner=s.households[actor.householdId];
        window.ref=id=>s.journal.square.books[id];
        window.ev=()=>s.journal.square.alarms?.[owner.homeLotId];
        window.command=(key)=>g.manage({kind:'square',step:27,key,personId:id});
        if(!command('hazard').ok)return false;
        ref(owner.id).n.cooks=14;
        const obj=Object.values(home.lot.objects).find(o=>/fridge/.test(o.defId));
        const r=g.queue(id,g.options(id,{kind:'object',objectId:obj.id}).find(o=>o.interactionId==='cookMeal'));
        return r.ok && walkUntil(()=>!!ev(),100)[1]
    }""")
    p.wait_for_function("document.querySelector('.town-alarm').innerText.includes('0/2')")
    for w,h in [(320,568),(390,764),(812,375),(540,960)]:
        p.set_viewport_size(dict(width=w,height=h))
        wait(310)
        assert p.locator('.town-alarm button').evaluate_all("""all=>all.every(b=>{
           const q=b.getBoundingClientRect()
           return q.x>=0&&q.y>=0&&q.right<=innerWidth&&q.bottom<=innerHeight&&q.width>=32&&q.height>=29&&
             b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))
        })"""),w
        shot(p,'call'+str(w))
    p.locator('.town-alarm button').last.tap()
    assert js("""()=>{
        const res=walkUntil(()=>!!ev()?.team,4)
        window.staff=ev()?.team
        return res[1]
    }""")
    wait(350)
    p.locator('.town-alarm button').last.tap()
    assert js("""walkUntil(()=>{
        const r=Object.values(s.passages||{}).find(a=>a.people.includes(staff))
        return r?.stops.some((q,i)=>q.at<=s.clock.minutes&&q.by===7&&r.stops[i+1]?.at>=s.clock.minutes)
    },24)[1]""")
    shot(p,'engine')
    assert js("walkUntil(()=>ev()?.people?.[staff]?.since,65)[1]")
    wait(450)
    js("""()=>{
      hearthside.debug.step(4)
      const u=ev().people[staff],o=home.lot.objects[u.source],l=s.people[staff].location
      panTo(home.x+(o.x+.5+l.x)/2,home.z+(o.z+.5+l.z)/2,1.8)
    }""")
    for i in range(4):
        shot(p,'fighting'+str(i))
        js('g.view.rotate(1)')
        wait(320)
    assert js("walkUntil(()=>!ev(),120)[1]")
    assert js("ref(owner.id).n.safeCount===2")
    p.wait_for_function("document.querySelector('.town-alarm').hidden")
    print('PASS phone and landscape fire controls, street engine, working hose and kitchen fire from four directions')
if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastFire')
            browser.close()
