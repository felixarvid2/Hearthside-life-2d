"""Continuity of the city camera, touch picking, destination actions and street navigation."""
from neighbourhood import open_game,load_live,click,errors,sync_playwright,which
from pathlib import Path
import math
shots=Path('/tmp/cityViews')
shots.mkdir(exist_ok=True)
def shot(p,name):
    p.wait_for_timeout(225)
    p.screenshot(path=shots/(name+'.png'))
    assert not errors,errors[:4]
    assert p.evaluate("!g.crashGuard.totalErrors"),p.evaluate("g.crashGuard.recent")

def start(p):
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    js=p.evaluate
    wait=p.wait_for_timeout
    js("""()=>{
     window.v=g.gameView;window.actor=s.people[g.selected()];window.id=actor.id;
     s.clock.minutes=600;s.settings.autonomy=false;s.settings.autoPayBills=true;s.settings.visitors=false;s.weather.current='clear';
     window.f=()=>v.cityFrame;
     window.home=f().plot;
     window.l=label=>[...f().city.plots.values()].find(a=>a.lot.name.includes(label)||a.id===label);
     window.travel=()=>s.schedule.find(e=>e.kind==='travelArrive'&&e.data.personIds.split(',').includes(id));
     window.ride=()=>Object.values(s.passages||{}).find(e=>e.people.includes(id));
     window.pos=(x,z,h=0)=>{const a=f().project(x,z,h);const rect=v.canvas.getBoundingClientRect();const pt=v.screen(...a);
        return [Math.round(pt.x+rect.x),Math.round(pt.y+rect.y),g.view.pick(pt.x,pt.y)];};
     window.panTo=(x,z,zoom)=>{
       const a=f().project(x,z);
       g.view.pan(-a[0]*v.scale,-a[1]*v.scale);
       if(zoom)g.view.zoomAt(zoom/v.zoom,v.cx,v.cy);
     };
     window.bring=(plot,o,zoom=1.5)=>panTo(plot.x+o.x+.5,plot.z+o.z+.5,zoom);
     window.touch=(o)=>{
       const {x,y}=v.anchorOf({objectId:o.id}),rect=v.canvas.getBoundingClientRect();
       for(let dy=-6;dy<22;dy+=2)for(let dx=0;dx<17;dx+=3)for(let sign of [1,-1]){
         const px=Math.round(x+dx*sign),py=Math.round(y+dy);
         const pick=g.view.pick(px,py);
         if(pick.objectId===o.id)return [px+rect.x,py+rect.y,pick];
       }
       return [x+rect.x,y+rect.y,g.view.pick(x,y)];
     };
     window.walkUntil=(test,max=95)=>{
       for(let i=0;i<max*4&&!test();i++)hearthside.debug.step(1);
       return [s.clock.minutes,!!test(),!!ride(),actor.location.kind,actor.location.lotId,actor.queue.map(a=>a.interactionId),!!travel()];
     };
     window.cityInfo=()=>[v.following,v.cityState.follow,f().at,actor.location,actor.queue[0]?.interactionId,s.activeLotId];
    }""")
    wait(300)

def touch(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    for i in range(4):
        for factor in [1,.35,1/.35]:
            js("n=>g.view.zoomAt(n,v.cx,v.cy)",factor)
            wait(200)
            result=js("""()=>{
                const q=f().at, plot=f().plot;
                const pairs=[[q.x,q.z],[q.x-1.42,q.z+.87],[plot.curb.x,plot.curb.z]].map(([x,z])=>{
                   const pt=v.screen(...f().project(x,z)), back=f().inverse(pt.x,pt.y);
                   return Math.hypot(back.x-x,back.z-z);
                });
                return [Math.max(...pairs),v.r,v.inCity];
            }""")
            assert result[0]<.05 and result[1]==i and result[2],result
        js('g.view.rotate(1)')
        wait(150)
    shot(p,'home')
    pt=js("pos(home.curb.x+9,home.curb.z)")
    assert pt[2]['kind']=='street', pt
    p.touchscreen.tap(*pt[:2])
    p.wait_for_function('!!travel()&&v.following')
    assert js("walkUntil(()=>ride())")[1]
    wait(550)
    shot(p,'walk')
    p.locator('.hud .map-btn').first.tap()
    p.wait_for_selector('.nbm .street-routes polyline')
    assert p.locator('.nbm-pin').count()>=10
    q=js("document.querySelector('.street-routes polyline').getAttribute('points')")
    assert len(q.split())==js("ride().stops.length")
    p.locator('.nbm-pin[data-lot-id="'+js('home.id')+'"]').tap()
    click(p,'Visa i staden')
    p.wait_for_function('!v.following')
    assert js('!!ride()')
    js("g.view.pan(91,74)")
    p.wait_for_function('!v.following')
    before=js('f().at')
    js("hearthside.debug.step(1)")
    wait(240)
    after=js('f().at')
    assert math.hypot(after['x']-before['x'],after['z']-before['z'])<.01
    p.locator('.hud-trip').tap()
    p.wait_for_function('v.following')
    assert js("walkUntil(()=>ride()&&!travel())")[1]
    wait(700)
    assert js("ride().stand && !v.following")
    shot(p,'pavement')
    js("""()=>{
        window.tvPlot=[...f().city.plots.values()].find(a=>a.id!==home.id&&Object.values(a.lot.objects).some(o=>o.defId==='tv-flatscreen'&&g.options(id,{lotId:a.id,objectId:o.id,kind:'object'}).some(op=>op.interactionId==='watchTv'&&op.enabled)));
        if(!tvPlot)tvPlot=home;
        window.tv=Object.values(tvPlot.lot.objects).find(o=>o.defId==='tv-flatscreen');
        bring(tvPlot,tv,1.85);
    }""")
    wait(500)
    pt=js('touch(tv)')
    assert pt[2]['objectId']==js('tv.id')
    p.touchscreen.tap(*pt[:2])
    p.locator('[data-media="watchTv"]').tap()
    shot(p,'choice')
    p.locator('[data-programme="reef"]').tap()
    assert js('walkUntil(()=>ride()&&!ride().stand)')[1]
    assert js("ride().target.objectId===tv.id")
    js("advance((ride().start+ride().end)/2)")
    wait(700)
    shot(p,"enRoute")
    assert js("walkUntil(()=>actor.location.posture==='seated'&&actor.queue[0]?.phase==='perform'&&actor.queue[0].elapsed>=5)")[1],js('cityInfo()')
    wait(710)
    assert js("actor.queue[0]?.data.programme==='reef'&&actor.location.lotId===tvPlot.id&&v.onAir.get(tv.id)?.content==='reef'"),js('cityInfo()')
    assert js('Math.hypot(f().at.x-tvPlot.x-actor.location.x,f().at.z-tvPlot.z-actor.location.z)<1.9'),js('cityInfo()')
    shot(p,"arrTV")
    print("PASS four orientations, zoom, street picking, pan and resume, stop, walk to a TV and watch a programme",flush=True)
    js("g.view.zoomAt(.15,v.cx,v.cy)")
    p.set_viewport_size(dict(width=1120,height=736))
    wait(640)
    assert js("f().visiblePlots.length>=4")
    shot(p,'overview')
    assert js("g.state().activeLotId===tvPlot.id")
    p.locator(".member").nth(1).tap()
    p.wait_for_function("s.activeLotId===home.id")
    wait(620)
    assert js("actor.location.lotId===tvPlot.id && actor.location.posture==='seated'")
    shot(p,"switchFamily")
    print("PASS wider screen, several homes on screen, offscreen activity survives a change of focus",flush=True)

def transit(p):
    js=p.evaluate
    js("""()=>{
        s.clock.minutes=5*1440+538;
        window.stopTap=()=>{
            const [x,y]=v.visible.get('halt:B4:'+home.id)||[0,0],pt=v.screen(x,y),rect=v.canvas.getBoundingClientRect();
            return [Math.round(pt.x+rect.x),Math.round(pt.y+rect.y),g.view.pick(pt.x,pt.y)];
        };
        hearthside.debug.step(1);
        panTo(home.curb.x-6,home.curb.z,1.9);
    }""")
    p.wait_for_function("stopTap()[2].kind==='busStop'")
    shot(p,'sign')
    p.touchscreen.tap(*js("stopTap().slice(0,2)"))
    p.wait_for_selector('.departures')
    shot(p,'timetable')
    p.locator('.departure-people button').first.tap()
    row=p.locator('.departure-line[data-route="B0"] [data-exit]').first
    dest=row.get_attribute('data-exit')
    row.tap()
    assert js("walkUntil(()=>ride())")[1]
    assert js('ride().ticket?.line==="B0"&&ride().people.length===2')
    js("advance(ride().ticket.start-1)")
    p.wait_for_timeout(480)
    shot(p,'boarding')
    js("advance(ride().ticket.start+3.5)")
    p.wait_for_timeout(480)
    assert js("v.following && s.passages[ride().ticket.run].mode===ride().mode")
    shot(p,'onbus')
    js("advance(ride().ticket.end+.25)")
    p.wait_for_timeout(480)
    shot(p,'alighting')
    assert js("walkUntil(()=>!ride())")[1]
    assert js("actor.location.lotId") == dest
    shot(p,'destination')
    print("PASS phone tap on sign, pick a companion and line, follow both to the destination",flush=True)

def parallel(p):
    js=p.evaluate
    js("""()=>{
        window.kid=house().memberIds[1];
        window.to1=Object.values(s.lots).find(o=>o.venueType==='park').id;
        window.to2=Object.values(s.lots).find(o=>o.venueType==='library').id;
        window.go=who=>g.manage({kind:'streetMove',personId:who,lotId:who===kid?to2:to1,walk:true});
        s.clock.minutes=5*1440+600;
    }""")
    assert js("go(id).ok && go(kid).ok")
    assert js('walkUntil(()=>ride()&&Object.values(s.passages).some(r=>r.people.includes(kid)))')[1]
    for i in [1,0]:
        p.locator('.member').nth(i).tap()
        p.wait_for_function('v.following && v.cityState.follow===g.selected()')
        p.wait_for_function("document.querySelector('.hud-trip').innerText.includes(s.lots[g.selected()===id?to1:to2].name)")
        shot(p,'follow'+str(i))
    assert js('walkUntil(()=>!ride()&&!Object.values(s.passages).some(r=>r.people.includes(kid)))')[1]
    assert js("actor.location.lotId===to1 && s.people[kid].location.lotId===to2 && s.activeLotId===to1")
    print("PASS independent trips, change camera from person to person without changing either journey",flush=True)
    for w,h in [(1440,810),(1210,769),(1100,765),(1060,640),(960,680),(841,471),(736,414),(660,320),(570,320),(430,915),(390,844),(360,700),(320,620)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(240)
        gap=js("""()=>{
            const q=n=>document.querySelector(n),r=n=>q(n).getBoundingClientRect();
            const strip=q('.hud-strip'),bar=q('.hud-bottom'), top=q('.hud-top');
            return [strip.scrollWidth-strip.clientWidth,bar.scrollWidth-bar.clientWidth,top.scrollWidth-top.clientWidth,r('.book-btn').left-r('.member:nth-child(2)').right];
        }""")
        assert max(gap[:3])<2 and gap[-1]>=0,(w,h,gap)
    print("PASS both portraits and the journal fit in 13 landscape and portrait viewports",flush=True)

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            touch(p)
            p.close()
            p=open_game(browser,True)
            p.set_default_timeout(12000)
            start(p)
            transit(p)
            p.close()
            p=open_game(browser,True)
            p.set_default_timeout(12000)
            start(p)
            parallel(p)
        finally:
            shot(p,'last')
            browser.close()
