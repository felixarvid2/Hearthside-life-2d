"""Pet actions and the actual leash on a narrow phone."""
from city_view import start,shot,open_game,sync_playwright,which,click
from neighbourhood import book

def petwalk(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    p.set_viewport_size(dict(width=360,height=694))
    wait(250)
    assert js("""()=>{
     window.pet=()=>Object.values(s.animals||{})[0];
     const r=g.manage({kind:'year',personId:id,action:'pet',choice:0,value:'Buster',index:3});
     panTo(home.x+actor.location.x,home.z+actor.location.z,2.4)
     return r.ok && pet()?.name==='Buster'
    }""")
    shot(p,'petHome')
    book(p,"pets")
    shot(p,'petBook')
    click(p,'Promenera')
    assert js("walkUntil(()=>ride(),4)[1]")
    js("hearthside.debug.step(32)")
    p.wait_for_function("v.cityState.follow===id&&Math.hypot(f().at.x-home.x-10,f().at.z-home.z-10)>10")
    wait(400)
    assert js("ride().people[1]===pet().id&&pet().bound===ride().id")
    shot(p,'petStreet')
    js("g.view.pan(-102,54)")
    p.wait_for_function("!v.cityState.follow")
    book(p,'pets')
    shot(p,'petBack')
    click(p,'Följ')
    p.wait_for_function("v.cityState.follow===id")
    book(p,'pets')
    click(p,'Vänd hem')
    assert js("walkUntil(()=>!ride())[1]&&!pet().bound&&pet().lotId===home.id&&actor.location.kind==='lot'")
    wait(500)
    shot(p,'petReturn')
    print('PASS adopt, follow after pan, track leash, turn around and return through the front door on 360×694')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            petwalk(p)
        finally:
            shot(p,'lastWalk')
            browser.close()
