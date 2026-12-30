"""Lift, touch-controlled carving and a guided snowboard session from the snow itself."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=382,height=768))
    p.set_default_timeout(12000)
    js('''()=>{
     window.ski=()=>s.journal.chapters.jobs.find(j=>j.descent)
     window.run=()=>ski()?.descent
     window.stats=()=>s.journal.square.books[id]
     window.stepSki=n=>hearthside.debug.step(n*4)
     s.clock.minutes=17*60
     for(const q of Object.values(s.people))q.queue=q.queue.filter(a=>a.interactionId!=='goToSchool')
    }''')
    wait(300)
    tap('.phone-btn')
    tap('[data-app=journeys]')
    tap('[data-activity="39"]')
    shot(p,'slalomMenu')
    tap('[data-key=snow0]')
    assert js('walkUntil(()=>ski()?.started,160)[1]')
    wait(290)
    js('g.view.focusPerson(id);g.view.zoomAt(1.7/v.zoom,v.cx,v.cy)')
    js("stepSki(6)")
    shot(p,'liftNow')
    js("stepSki(6.5)")
    shot(p,'skiA')
    assert js("actor.location.rise>2")
    for i in range(4):
        assert p.locator('.ski-kit').is_visible()
        js("g.view.rotate(1)")
        shot(p,'skiAngle'+str(i))
        assert js("Math.abs(v.anchorOf({personId:id}).x-191)<80")
    for n in range(4):
        assert js("run().next")==n
        tap('[data-ski].aim')
        if js('run().gates[run().next].jump'):
            assert js("walkUntil(()=>{const r=run();return r&&r.gates[r.next]&&(r.gates[r.next].z-3.5-r.units)/r.velocity<=1},10)[1]")
            tap('[data-ski=jump]')
            js("stepSki(.5)")
            assert js("run().air>0")
            shot(p,"skiLeap")
        assert js("n=>walkUntil(()=>run().next>n,12)[1]",n)
    assert js("walkUntil(()=>!run())[1]")
    shot(p,'skiFinish')
    assert js("stats().n.goodGates===4&&stats().n.lastSlalom>58")
    tap('.ski-kit .rider-legend button:last-child')
    assert not p.locator('.ski-kit').is_visible()
    js("""()=>{
     window.mo=l('Lindvallen')
     panTo(mo.x+7,mo.z+7,1.35)
    }""")
    wait(400)
    point=js("""()=>{
     for(let z=9;z>3;z-=.25){
        const [x,y,pick]=pos(mo.x+5.5,mo.z+z,(11.75-z)*.31)
        if(pick?.kind==='piste'&&pick.grade===1&&x>75&&y>158&&y<600)return [x,y]
     }
    }""")
    assert point
    p.touchscreen.tap(*point)
    p.locator('[data-key=snow1]').wait_for()
    tap('[data-key=snow1]')
    assert js("walkUntil(()=>!!ski()?.started)[1]")
    tap('[data-ski=assist]')
    assert js("run().sport===1&&run().assisted")
    assert js("walkUntil(()=>!run())[1]")
    assert js("stats().n.goodGates===4")

    print("PASS from home via phone, all turns, a jump, four rotations and a second run from the slope")

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastslalom')
            browser.close()
