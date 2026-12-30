"""Water travel is rendered in the same scene as its piers, ferries and other families."""
from city_view import start,shot,open_game,sync_playwright,which
def canoe(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    res=js("""()=>{
s.clock.minutes=5*1440+480;
for(const i of house().memberIds)s.people[i].career=null;
window.k=()=>s.journal.chapters.camps[house().id];
window.camp=(a,d={})=>g.manage({kind:'chapter',page:'camp',action:a,personId:id,...d});
const book=camp('book');
const enter=walkUntil(()=>k().trip.phase==='stay',230);
s.weather.current='clear';
const ok=camp('paddle',{n:1});
const travel=walkUntil(()=>k().paddle,54);
const t=ride();
window.paddleStart=t?.stops.find(q=>q.by===6)?.at;
window.paddleEnd=t?.stops.filter(q=>q.by===6).at(-1)?.at;
return [book,enter,ok,travel,t?.purpose,t?.start,t?.end,paddleStart,paddleEnd];
}""")
    assert res[0]['ok'] and res[2]['ok'] and res[4]=='paddle',res
    previous=res[6]
    wait(650)
    js("advance(paddleStart+2)")
    wait(705)
    shot(p,'castoff')
    js("g.view.zoomAt(2.1/v.zoom,v.cx,v.cy);advance(.67*paddleStart+.33*paddleEnd)")
    wait(1250)
    shot(p,'atsea')
    pt=js('()=>{const q=f().at;return [v.following,v.cityState.follow,pos(q.x,q.z,.49),id]}')
    assert pt[0] and pt[1]==pt[3] and pt[2][2]['kind']=='person',pt
    p.touchscreen.tap(*pt[2][:2])
    p.get_by_text("Kanottur",exact=True).first.tap()
    shot(p,'paddleMenu')
    p.get_by_text('Vänd tillbaka',exact=True).first.tap()
    p.wait_for_function('k()?.paddle?.data.turning')
    assert js('ride().end')<=previous
    shot(p,'paddleReversed')
    assert js("walkUntil(()=>!ride()&&actor.location.kind==='lot',85)[1]")
    print('PASS tap a paddler, turn around and rejoin the campground',flush=True)

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            canoe(p)
        finally:
            shot(p,'lastWater')
            browser.close()
