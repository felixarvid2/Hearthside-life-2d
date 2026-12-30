"""Pick a real work of art in a room and serve from that dish by touch."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    p.set_default_timeout(10000)
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    js("""()=>{
     window.M=(key,value='')=>g.manage({kind:'square',step:32,personId:id,key,value})
     window.pieces=()=>Object.values(home.lot.objects).filter(o=>o.artwork)
     window.make=(kind)=>{
        const r=M('art32.'+kind)
        if(!r.ok)return r
        hearthside.debug.step(4*35)
        const a=house().inventory.find(e=>e.object.artwork?.kind===kind)
        if(!a)return 'missing '+kind
        let d=M('display.piece.'+a.object.id)
        return [kind,a.object.id,d.ok,d.reason]
     }
     s.clock.minutes=7680
     s.settings.weather=false
     for(const u of Object.values(s.people)){
       u.career=null
       for(const a of u.queue)if(a.interactionId==='goToSchool')g.cancel(u.id,a.id)
     }
     hearthside.debug.step(4)
     M('motif','0000000000440440045545540459555400455540000454000000400000000000')
     M('paintStyle','5')
    }""")
    for k in [0,2,1,6]:
        r=js('k=>make(k)',k)
        assert r[2],r
    assert js("pieces().length") == 4
    js("bring(home,pieces()[1],2.7)")
    wait(600)
    shot(p,'artisan')
    assert js("touch(pieces()[1])[2].objectId===pieces()[1].id")
    p.touchscreen.tap(*js("touch(pieces()[1])")[:2])
    shot(p,'artisanOps')
    tap('.ctx-item[data-activity="32"]')
    shot(p,'artisanCards')
    assert js("document.querySelector('.craft-piece[open]').dataset.object===pieces()[1].id")
    assert js("document.querySelectorAll('.craft-piece canvas').length===4")
    p.keyboard.press('Escape')
    wait(550)
    p.touchscreen.tap(*js("touch(pieces()[1])")[:2])
    tap('.ctx-item[data-handmade^="serve."]')
    assert js("walkUntil(()=>pieces()[1].artwork.uses===1,90)[1]")
    assert js("pieces().filter(o=>o.artwork.uses).length===1")
    shot(p,'teaParty')
    print("PASS four separate pieces, details and serve at a specific tea set in the room")

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastCraft')
            browser.close()
