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

def sail(p):
    wait=p.wait_for_timeout
    js=p.evaluate
    ans=js("""()=>{
s.clock.minutes=5*1440+600;s.settings.weather=false;s.settings.autoPayBills=true;
for(const i of house().memberIds)s.people[i].career=null;
window.sea=(key,value='')=>g.manage({kind:'square',step:40,key,value,personId:id});
window.chart=()=>s.journal.square.books[house().id].n;
window.voyage=()=>s.passages['sail:'+house().id]
const a=sea('visit');
const b=walkUntil(()=>s.lots[s.activeLotId].name==='Solvik'&&actor.location.kind==='lot',162);
chart().island=100;
return [a,b]
}""")
    assert ans[0]['ok'] and ans[1][1],ans
    wait(720)
    shot(p,'board')
    p.get_by_role('button',name='Sätt segel',exact=True).first.tap()
    p.wait_for_function('voyage()?.helm?.crewed')
    js("()=>{g.view.zoomAt(1.63/v.zoom,v.cx,v.cy);advance(voyage().stops.find(q=>q.by===6).at+2.35)}")
    wait(1380)
    shot(p,'sails')
    assert js("v.cityState.watchBoat")
    pt=js('pos(f().at.x+1.6,f().at.z-4)')
    assert pt[2]['kind']=='sea',pt
    p.touchscreen.tap(*pt[:2])
    p.wait_for_function('voyage()?.helm.run>1')
    js("advance(s.clock.minutes+2.5)")
    wait(730)
    shot(p,'sails2')
    for w,h in [(390,844),(320,620),(412,736),(740,360),(1024,768),(360,700)]:
        p.set_viewport_size(dict(width=w,height=h))
        wait(410)
        fit=js("""()=>{
            const nodes=Array.from(document.querySelectorAll('.sq-boat button'))
            return nodes.every(n=>{
             const r=n.getBoundingClientRect()
             if(!r.width||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)return false
             const e=document.elementFromPoint(r.left+r.width*.5,r.bottom-7)
             return e===n||n.contains(e)
            })
        }""")
        assert fit,(w,h)
    p.get_by_role('button',name='Till bryggan',exact=True).first.tap()
    p.wait_for_function("voyage().helm.returning")
    shot(p,'sails3')
    assert js("walkUntil(()=>!voyage()&&actor.location.kind==='lot',135)[1]")
    print('PASS board, tap on water, steer under sail, controls on six screens, return to Solvik',flush=True)

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            canoe(p)
            p.close()
            p=open_game(browser,True)
            p.set_default_timeout(12000)
            start(p)
            sail(p)
        finally:
            shot(p,'lastWater')
            browser.close()
