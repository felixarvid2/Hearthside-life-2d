"""Check automatic cooking, choice by recipe and in-world / gallery performances by touch."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    js('actor.career=null;s.clock.minutes=17*60;actor.needs.hunger=31')
    p.set_viewport_size(dict(width=340,height=704))
    p.set_default_timeout(12000)
    tap=lambda sel:p.locator(sel).first.tap()
    tap('.phone-btn')
    tap('[data-app=keepsakes]')
    tap('[data-activity=viewer]')
    p.locator('.rehearsal-view').wait_for()
    shot(p,'stageFront')
    p.locator('select[data-track=scene]').select_option('cakes')
    p.locator('select[data-track=clip]').select_option('cakes.8')
    p.locator('.rehearsal-scrub').evaluate('(w)=>{w.value="58";w.dispatchEvent(new Event("input"))}')
    p.locator('.rehearsal').evaluate('e=>e.scrollIntoView({block:"start"})')
    shot(p,'stageCook')
    assert js("document.querySelector('.rehearsal-view').dataset.clip==='cakes.8'")
    p.locator('.rehearsal-go').tap()
    js("hearthside.debug.step(5)")
    wait(375)

    assert js("v.performances.get(id)==='cakes.8'")
    shot(p,'inPlace')
    js("""()=>{
     hearthside.debug.step(47)
     window.fridge=Object.values(home.lot.objects).find(o=>/fridge/.test(o.defId))
     bring(home,fridge,1.56)
    }""")
    wait(300)
    p.touchscreen.tap(*js("touch(fridge)")[:2])
    tap('.ctx-recipes')
    shot(p,'kitchenMenu')
    choices=p.locator('.recipe-option')
    assert choices.count()>=6
    tap('[data-recipe="pancakes"]')
    assert js("walkUntil(()=>actor.queue[0]?.interactionId==='cookMeal'&&actor.queue[0].phase==='perform'&&actor.queue[0].data.stage===1,90)[1]")
    js('g.view.focusPerson(id);g.view.zoomAt(2.6/v.zoom,v.cx,v.cy)')
    wait(275)
    seen=set()
    for k in range(10):
        js('hearthside.debug.step(4)')
        wait(142)
        seen.add(js('v.performances.get(id)'))
        if k==3:
            for i in range(4):
                wait(220)
                shot(p,'batter'+str(i))
                assert js("v.performances.get(id)==='cakes.4'")
                js('g.view.rotate(1)')
        js('hearthside.debug.step(6)')

    assert len(seen)==10 and all(a and a.startswith('cakes.') for a in seen),seen
    assert js("walkUntil(()=>actor.needs.hunger>98,150)[1]")
    print("PASS scene on demand, pancake recipe by touch, ten automatic gestures with four camera angles and automatic meal")

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastrehearsal')
            browser.close()
