"""Pick one of three lanes with touch, drag to aim, then roll."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    p.set_default_timeout(12000)
    p.set_viewport_size(dict(width=350,height=715))
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    js("""()=>{
     s.clock.minutes=5*1440+605
     for(const q of Object.values(s.people))q.career=null
     s.settings.autonomy=false;s.settings.visitors=false;s.settings.weather=false;
     window.M=(key,step=31,value='')=>g.manage({kind:'square',step,key,value,personId:id})
     window.G=()=>s.journal.square
     window.hall=()=>s.lots[G().books.town.t.site3]
     window.lanes=()=>Object.values(hall().objects).filter(o=>o.defId==='square-bowling')
    }""")
    assert js("M('visit').ok")
    assert js("walkUntil(()=>actor.location.kind==='lot'&&actor.location.lotId===hall().id)[1]")
    js('hearthside.debug.step(16)')
    wait(400)
    js("bring(f().plot,{x:6.5,z:7},1.95)")
    wait(350)
    shot(p,'alley')
    coords=js('touch(lanes()[1])')
    assert coords[2]['objectId']==js('lanes()[1].id')
    p.touchscreen.tap(*coords[:2])
    tap('[data-activity="31"]')
    shot(p,'alleyTouch')
    can=p.locator('.lane-canvas')
    rect=can.bounding_box()
    can.tap(position=dict(x=int(rect['width']*.64),y=50))
    assert js("Number(document.querySelector('.lane-play input').value)>10")
    tap('button[data-key=bowl]')
    assert js('walkUntil(()=>actor.queue[0]?.phase==="perform"&&actor.queue[0].data?.ready)[1]')
    assert js('actor.queue[0]?.data?.station===lanes()[1].id')
    js("bring(f().plot,{x:6.5,z:7},2.6)")
    for i in range(5):
        wait(200)
        shot(p,'alley'+str(i))
        js('hearthside.debug.step(4)')
    assert js('G().books[id].n.knocked>0&&G().books[id].n.pins<10')

    print('PASS alley, aim by touch, roll on the selected lane and save the score')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lasttenpin')
            browser.close()
