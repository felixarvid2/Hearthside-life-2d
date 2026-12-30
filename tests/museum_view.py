"""Lend a lantern through the phone and inspect it by tapping the exhibit."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    p.set_default_timeout(12000)
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    js("""()=>{
     s.clock.minutes=5*1440+605
     for(const q of Object.values(s.people))q.career=null
     s.settings.autonomy=false;s.settings.visitors=false;s.settings.weather=false;
     window.M=(key,step=8,value='')=>g.manage({kind:'square',step,key,value,personId:id})
     window.G=()=>s.journal.square
     window.Mus=()=>s.lots[G().books.town.t.site0]
     window.make=()=>house().inventory.find(o=>o.object.artwork)?.object
    }""")
    assert js("M('art32.6',32).ok")
    assert js("walkUntil(()=>!!make())[1]")
    js('hearthside.debug.step(4);window.artId=make().id')
    assert js("M('visit').ok")
    assert js("walkUntil(()=>actor.location.kind==='lot'&&actor.location.lotId===Mus().id)[1]")
    js('hearthside.debug.step(7)')
    wait(450)
    p.locator('.phone-btn').tap()
    tap('[data-app=play]')
    tap('[data-activity="8"]')
    tap('.craft-piece summary')
    shot(p,'museumLoan')
    tap('.craft-piece [data-key^="exhibit."]')
    assert js('!!Mus().objects[artId]')
    p.keyboard.press('Escape')
    wait(360)
    js('bring(f().plot,Mus().objects[artId],2.65)')
    wait(400)
    shot(p,'museumRoom')
    coords=js('touch(Mus().objects[artId])')
    assert coords[2]['objectId']==js('artId')
    p.touchscreen.tap(*coords[:2])
    shot(p,'museumInspect')
    tap('[data-museum^="inspect."]')
    assert js('walkUntil(()=>G().gifts.some(e=>e.object===artId&&e.seen===1),110)[1]')
    shot(p,'museumVisited')

    print('PASS phone loan, real gallery piece and inspection by touch')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastmuseum')
            browser.close()
