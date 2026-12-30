"""Pet actions and the actual leash on a narrow phone."""
from city_view import start,shot,open_game,sync_playwright,which,click
from neighbourhood import book

def petwalk(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    p.set_viewport_size(dict(width=360,height=694))
    wait(250)
    assert js("""()=>{
     actor.career=null;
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

def competition(p):
    js=p.evaluate
    js("hearthside.debug.step(48)")
    book(p,'pets')
    click(p,'Agility')
    board=p.locator('.sq-agility')
    board.wait_for(timeout=4000)
    click(p,'Lägg till hinder')
    board.locator('select').first.select_option(value=js("Object.values(s.lots).find(l=>l.venueType==='park').id"))
    click(p,'Lägg till hinder')
    board.scroll_into_view_if_needed()
    assert board.locator('.sq-stage').count()==2
    assert 'Trädgårdsbänk' in board.inner_text()
    assert js("[...document.querySelectorAll('.sq-agility button,.sq-agility select')].every(b=>b.getBoundingClientRect().right<=innerWidth)")
    shot(p,'petCourse')
    click(p,'Starta banan')
    assert js("walkUntil(()=>ride(),60)[1]")
    assert js("walkUntil(()=>pet().course?.trick===1&&s.journal.chapters.jobs[0]?.started,100)[1]")
    for n in range(4):
        p.wait_for_timeout(425)
        shot(p,'petAngle'+str(n))
        assert js("Math.abs(v.project(pet().x,pet().z)[0]-v.project(actor.location.x,actor.location.z)[0])>=20")
        js("g.view.rotate(1)")
    assert js("walkUntil(()=>!pet().course,140)[1]&&s.journal.square.books[s.activeHouseholdId].n.pet0rounds===1")
    print('PASS pick home and park obstacles at phone width, all four exercise views, automatically return with team score')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            petwalk(p)
            competition(p)
        finally:
            shot(p,'lastWalk')
            browser.close()
