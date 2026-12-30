"""Follow the player and horse all the way to a timed checkpoint and back."""
from city_view import start,shot,open_game,sync_playwright,which,click
from neighbourhood import book

def track(p):
    p.set_viewport_size(dict(width=360,height=694))
    js=p.evaluate
    wait=p.wait_for_timeout
    wait(320)
    assert js("""()=>{
       actor.career=null; s.clock.minutes=2*1440+600
       window.st=(step,key,value)=>g.manage({kind:'square',step,key,personId:id,value})
       window.horse=()=>Object.values(s.animals||{}).find(a=>a.species==='horse')
       window.course=()=>horse()?.ride
       const res=st(22,'newhorse','Gullan')
       s.clock.minutes+=3*1440
       return res.ok && st(22,'pen5').ok && st(22,'care5').ok && walkUntil(()=>horse().care>0)[1]
    }""")
    book(p,'square')
    p.locator('.sq-tabs button').nth(2).tap()
    p.locator('.sq-switch select').select_option(value='22')
    p.get_by_text('Rid ut · träning').first.tap()
    assert js("walkUntil(()=>course()?.state==='leaving')[1]")
    wait(380)
    js("hearthside.debug.step(62)")
    p.wait_for_function("v.cityState.follow===id")
    wait(610)
    shot(p,'horseOut')
    assert js("walkUntil(()=>course()?.state==='course')[1]")
    p.wait_for_function("document.querySelector('.rider-act')?.textContent==='Hälsa'")
    wait(620)
    shot(p,'horseStart')
    assert js("walkUntil(()=>course().i===2)[1]")
    assert js("walkUntil(()=>Math.hypot(horse().x-28.5,horse().z-16.5)<2.9)[1]")
    jump=p.locator('.rider-act')
    p.wait_for_function("document.querySelector('.rider-act')?.dataset.status==='near'")
    assert jump.inner_text()=='Hoppa'
    for w,h in [(360,694),(640,360),(320,620),(412,712)]:
        p.set_viewport_size(dict(width=w,height=h))
        wait(360)
        assert js("""[...document.querySelectorAll('.reins-kit button')].every(b=>{
           const q=b.getBoundingClientRect()
           return q.left>0&&q.right<=innerWidth&&q.bottom<=innerHeight&&q.width>=32&&q.height>=29&&
             b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))
        })"""),w
        shot(p,'horseWidth'+str(w))
    p.locator('.reins-kit .rider-actions button').nth(1).tap()
    jump.tap()
    assert js("course().good")
    assert js("walkUntil(()=>course().i===3)[1] && course().action==='jump'")
    for i in range(4):
        wait(475)
        shot(p,'horseAngle'+str(i))
        js("g.view.rotate(1)")
    p.locator('.rider-stop').tap()
    assert js("walkUntil(()=>!course())[1]&&horse().lotId===home.id&&actor.location.lotId===home.id")
    p.wait_for_function("document.querySelector('.reins-kit').hidden")
    print('PASS saddle, leave via the paddock, approach, timed jump on 4 screen sizes and end the ride early at home')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            track(p)
        finally:
            shot(p,'lastRide')
            browser.close()
