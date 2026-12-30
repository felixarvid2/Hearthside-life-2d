"""Play a full invitation from a bed tap, including the animated privacy cover."""
from city_view import start,shot,open_game,sync_playwright,which
from PIL import Image,ImageChops
from io import BytesIO

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    def cover():
        im=Image.open(BytesIO(p.screenshot())).convert('RGB')
        x,y=im.width//2,im.height//2
        return im.crop((x-46,y-17,x+46,y+17))
    js("""()=>{
     window.mate=Object.values(s.people).find(u=>u.householdId!==actor.householdId&&['youngAdult','adult'].includes(u.lifeStage)&&u.location.kind==='lot');
     window.bed=Object.values(home.lot.objects).find(o=>o.defId.startsWith('bed-double'));
     for(const [k,a] of Object.entries(s.bonds))if([a.a,a.b].includes(mate.id)&&['partner','spouse','engaged'].includes(a.status))delete s.bonds[k]
     actor.romance=mate.romance={interestedIn:['any'],open:true};
     const [a,b]=[actor.id,mate.id].sort()
     s.bonds[a+'|'+b]={a,b,status:'partner',familyAtoB:'none',since:480}
     window.date=()=>s.journal.years[actor.householdId]?.couple
     window.moment=()=>s.journal.chapters.jobs.find(j=>j.key==='couple')
     window.bringBed=()=>panTo(home.x+bed.x+1,home.z+bed.z+1,2.1)
     bringBed()
    }""")
    wait(450)

    pt=js("touch(bed)")
    assert pt[2]['kind']=='object'
    p.touchscreen.tap(*pt[:2])
    p.locator('.ctx-cosy').tap()
    p.locator('.cosy-sheet input').fill('Juni, Pelle')
    shot(p,'sleepChoice')
    p.get_by_text('Försök få barn',exact=False).first.tap()
    assert js("!!date()")
    assert js("walkUntil(()=>!!moment()?.started,90)[1]")
    assert js("[actor,mate].every(u=>u.location.posture==='lying')")
    js("s.weather.current='clear'")
    wait(250)
    js('hearthside.debug.step(8);bringBed()')
    wait(320)
    js('g.setSpeed(1)')
    for i in range(4):
        shot(p,'love'+str(i))
        a=cover()
        wait(510)
        b=cover()
        assert sum(n for n,px in a.getcolors(65536) if px[0]>px[1]*1.3 and px[2]>px[1]*1.15)>1200
        assert sum(n for n,px in ImageChops.difference(a,b).getcolors(65536) if max(px)>10)>450
        js('g.view.rotate(1)')
        wait(380)
    js('g.setSpeed(0);v.opts.reducedMotion=true')
    wait(300)
    a=cover()
    js("v.clock+=4")
    wait(300)
    assert not ImageChops.difference(a,cover()).getbbox()
    p.touchscreen.tap(*js("touch(bed)")[:2])
    p.locator('.ctx-cosy').tap()
    p.get_by_text('Avbryt myspys',exact=True).first.tap()
    js("hearthside.debug.step(8)")
    assert js("!moment()&&!date()&&[actor,mate].every(u=>!u.queue.some(a=>a.data?.cosy))")
    print('PASS double bed receives first tap after hover, meeting, pulsing mosaic at four angles, reduced motion and cancel')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastCosy')
            browser.close()
