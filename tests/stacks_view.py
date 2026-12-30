"""Visible storeys, street sign and direct trips between levels."""
from city_view import start,shot,open_game,sync_playwright,which

def stairs(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    print(js("""()=>{
    const game=g,lo=id;s.clock.minutes=1060
    const ok=r=>{if(!r.ok)throw Error(r.reason)}
    const step=()=>hearthside.debug.step(1)
    const city=(action,choice=0,value='',index=0)=>game.manage({kind:'city',personId:lo,action,choice,value,index})
    const home=s.activeLotId
    ok(city('cellar'))
    const cellar=s.journal.city.cellars[home]
    if(!s.journal.districts.length)ok(city('district',0,'Staden'))
    const d=s.journal.districts[0],slot=d.plots.findIndex(x=>!x)
    ok(city('build',slot,'10'))
    const base=d.plots[slot],units=s.journal.city.apartments[base]
    step(.25)

    Object.assign(window,{base,units,cellar,goUnit:(to,together=[])=>game.manage({kind:'streetMove',personId:lo,lotId:to,together})});
    return [base,units,cellar,actor.location,v.zoom]
    }"""))
    wait(450)

    js("g.view.focusPlot(units[1]);g.view.zoomAt(.88/v.zoom,v.cx,v.cy)")
    wait(920)
    js("document.querySelectorAll('.toast').forEach(e=>e.remove())")
    def sign():
        return js("""()=>{
            const a=f().visiblePlots.find(q=>q.id===v.cityState.inspect)||f().plot;
            const pt=v.visible.get('stairs:'+a.id);
            if(!pt)return null;
            const {x,y}=v.screen(...pt),b=v.canvas.getBoundingClientRect();
            return [x+b.x,y+b.y,g.view.pick(x,y)]
        }""")
    for n in range(4):
        if n:js("g.view.rotate(1)");wait(510)
        assert sign()[-1]['kind']=='address'
        assert js("f().visiblePlots.some(q=>q.id===units[1])&&f().visiblePlots.filter(q=>q.steps&&q.steps.x===l(base).steps.x).length===1")
        assert js("Math.abs(v.cityState.height-9)<.1")
        shot(p,'levels'+str(n))
    js("g.view.rotate(1);g.view.focusPlot(cellar)")
    wait(910)
    shot(p,'basement')
    assert js("goUnit(cellar).ok")
    assert js("walkUntil(()=>ride())")[1];wait(320)
    js("hearthside.debug.step(6)");wait(510)
    shot(p,'goingdown')
    assert js("walkUntil(()=>!ride())")[1];wait(720)
    assert js("actor.location.lotId===cellar&&Math.abs(v.cityState.height+3)<.1")
    shot(p,'basement2')

    q=sign()
    assert q[-1]==dict(kind='address',lotId=js("cellar")),q
    p.touchscreen.tap(*q[:2]);wait(300)
    p.get_by_text('Entréplan',exact=True).last.tap();wait(300)
    shot(p,'groundFloor')
    p.get_by_text('Ta trappan',exact=True).last.tap();wait(350)
    assert js("walkUntil(()=>ride())")[1]
    assert js("ride().mode===5")
    assert js("walkUntil(()=>!ride())")[1]
    assert js("actor.location.lotId===home.id")
    print('PASS four sides of a shared apartment building, basement cutaway, touch stairs and full walk home')

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            stairs(p)
        finally:
            shot(p,'lastStair')
            browser.close()
