"""A family pledge, the renovation and the first meal on a small phone."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=320,height=660))
    p.set_default_timeout(10000)
    js("""()=>{
     window.sim=hearthside.core.sim
     window.child=s.people[house().memberIds[1]]
     const ok=r=>{if(!r.ok)throw Error(r.reason)}
     ok(sim.celebrateCake(child.id))
     s.clock.minutes+=1440
     ok(sim.celebrateCake(child.id))
     s.clock.minutes=1440+1040
     hearthside.debug.step(4)
     if(child.queue.some(a=>a.interactionId==="goToSchool"))throw Error("Graduation did not cancel school")
     ok(g.manage({kind:'trade',personId:id,action:'open',value:'Lilla butiken',choice:0,index:0}))
     window.promiseData=()=>s.journal.square.books[house().id]
     window.ink=()=>s.journal.square.books[home.id]
     window.progress=()=>s.journal.square.books[child.id]
    }""")
    def binder():
        tap('.phone-btn')
        tap('[data-app=keepsakes]')
        tap('[data-activity="59"]')
    binder()
    btn=lambda key: p.locator('.phone-sheet [data-key="'+key+'"]').first
    btn('promise').locator('..').locator('input').fill('En plats vid bordet')
    btn('promise').tap()
    for key in ['heir','firm','recipe','duty']:
        btn(key).tap()
    assert js("promiseData().t.heir===child.id&&promiseData().t.recipe&&promiseData().t.business==='Lilla butiken'")
    assert btn('pass').is_disabled()
    p.keyboard.press('Escape')
    p.wait_for_timeout(175)
    result=js("""()=>{
     g.setMode('build')
     let r=g.manage({kind:'landscape',tool:'dig',level:0,ends:[6,6,16,16]})
     g.setMode('live')
     return r
    }""")
    assert result['ok'],result
    binder()
    p.locator('.family-deeds').first.scroll_into_view_if_needed()
    shot(p,'keys')
    btn('pass').tap()
    assert js("walkUntil(()=>promiseData().n.generation===2,98)[1]")
    js('g.select(child.id);hearthside.debug.step(21);actor.needs.hunger=31;child.needs.hunger=29')
    binder()
    def read():
        c=p.locator('.family-deeds details[open] canvas')
        assert c.count()==2
        assert c.nth(0).evaluate('(c)=>c.toDataURL()')!=c.nth(1).evaluate('(c)=>c.toDataURL()')
        c.nth(0).scroll_into_view_if_needed()
        assert js("Array.from(document.querySelectorAll('.family-deeds *')).every(a=>a.getBoundingClientRect().right<=320)")
    read()
    shot(p,'received')
    btn('dish').tap()
    assert js("!!s.journal.dinners.length"),js("[house().bills,...Object.values(home.lot.objects).filter(o=>o.defId.includes('fridge')).map(o=>g.options(child.id,{kind:'object',objectId:o.id}))]")
    assert js("walkUntil(()=>progress().n.kept,230)[1]"),js("JSON.stringify([s.journal.dinners,[actor,child].map(a=>[a.needs,a.location,a.queue.map(q=>q.interactionId)]),progress()])")
    binder()
    read()
    assert '★' in p.locator('.family-deeds summary').inner_text()
    shot(p,'dinnerKept')
    print('PASS transfer at the renovated house, side-by-side floor plans and a shared dinner at 320px')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastdeeds')
            browser.close()
