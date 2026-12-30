"""Draw, buy, walk through a door, and undo via the actual mobile web build."""
from neighbourhood import open_game,load_live,click,errors,sync_playwright,which,expect

def start(browser):
    p=open_game(browser,True)
    p.set_default_timeout(10000)
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    p.evaluate("window.lot=()=>s.lots[s.activeLotId]")
    return p

def draw(p):
    p.locator('.mode-btn[data-mode="build"]').tap()
    p.wait_for_function("hearthside.game.mode()==='build'")
    p.locator('.site-bar').get_by_text('Fribygge',exact=True).first.tap()
    p.evaluate("""()=>{
    const V=g.view
    let m=V.worldToScreen(11.9,0,2.4)
    V.zoomAt(2.15,m.x,m.y)
    m=V.worldToScreen(11.9,0,2.4)
    V.pan(191-m.x,275-m.y)
    }""")
    def loc(x,z):
        a=p.evaluate("([x,z])=>g.view.worldToScreen(x,0,z)",[x,z]);return (a['x'],a['y'])
    def tap(x,z):
        p.touchscreen.tap(*loc(x,z))
    def tool(k):
        p.locator('.free-ribbon [data-tool="'+k+'"]').tap()
    def confirm():
        assert not p.locator('.free-actions button:nth-child(4)').is_disabled(),p.locator('.free-status').inner_text()
        p.locator('.free-actions button:nth-child(4)').tap()
    p.wait_for_timeout(620)
    tool('room')
    for a in [(10,.48),(14.37,.96),(13.8,3.54),(9.58,3.24)]:
        tap(*a)
    confirm()
    assert p.evaluate('Object.keys(lot().strokes).length===4')
    tool('door')
    tap(11.86,.68)
    confirm()
    tool('window')
    tap(9.8,1.9)
    confirm()
    tool('floor')
    tap(12.1,2.3)
    confirm()
    assert p.evaluate('lot().patches.length===1 && Object.values(lot().strokes).flatMap(w=>w.insets).length===2')
    # Resize a non-rectangular room and undo the entire change in a single step.
    tap(12.1,2.3)
    p.locator('.free-extra').get_by_text('Flytta rum',exact=True).tap()
    p.locator('.free-extra').get_by_text('Mått',exact=True).tap()
    m=p.locator('.free-options')
    m.locator('input[type=number]').nth(2).fill('8.7')
    m.get_by_text('Visa',exact=True).tap()
    confirm()
    assert p.evaluate("Math.min(...Object.values(lot().strokes).map(w=>w.points[0].x))<8")
    p.locator('.free-actions button:nth-child(1)').tap()
    p.wait_for_function("Math.min(...Object.values(lot().strokes).map(w=>w.points[0].x))>9")
    # True contour roof. Switch style, edit after purchase, and undo each step.
    for j in range(2):
        tool('floor')
        tap(12.1,2.3)
        p.locator('.free-extra').get_by_text('Tak',exact=True).tap()
        m=p.locator('.canopy-menu')
        kind=m.locator('select').nth(0)
        if not j:
            assert kind.locator('option:checked').inner_text()=='Sadeltak'
            kind.select_option('hip')
        else:
            assert kind.input_value()=='hip'
            kind.select_option('gable')
        m.locator('input[type=number]').nth(2).fill(str(23.4+j))
        m.get_by_text('Ändra tak' if j else 'Bygg tak',exact=True).tap()
        p.wait_for_function('b=>Object.values(lot().roofs??{}).some(r=>r.bearing===b)',arg=23.4+j)
        p.wait_for_timeout(225)
        assert not errors,errors
    for j in range(2):
        p.locator('.free-actions button:nth-child(1)').tap()
    p.wait_for_function('!Object.values(lot().roofs??{}).some(r=>r.rings)')
    for view in ['up','cutaway','down']:
        p.evaluate("v=>g.view.setCutaway(v)",view)
        p.wait_for_timeout(175)
        assert not errors,errors
    tool('curve')
    p.mouse.move(*loc(10,4))
    p.mouse.down()
    p.mouse.move(*loc(13,4.35),steps=7)
    p.mouse.up()
    confirm()
    assert p.evaluate("Object.values(lot().strokes).some(w=>w.points.length===3)")
    p.locator('.free-actions button:nth-child(1)').tap()
    p.wait_for_function("Object.keys(lot().strokes).length===4")
    p.locator('.free-actions button:last-child').tap()
    p.locator('.mode-btn[data-mode="live"]').tap()
    p.wait_for_function("g.mode()==='live'")
    result=p.evaluate("""()=>{
    const pick=g.view.pick(...Object.values(g.view.worldToScreen(12.2,0,2.26)).slice(0,2),'live',false)
    const who=g.selected()
    const opt=g.options(who,pick).find(q=>q.interactionId==='goHere')
    if(!opt)return {pick,failed:true}
    const start=s.people[who].location
    const r=g.queue(who,opt)
    let visited=false
    for(let t=0;t<270;t++){
      hearthside.debug.step(1)
      const {x,z}=s.people[who].location,at=pick.tile.at
      if(Math.hypot(x-at.x,z-at.z)<.02){visited=true;break}
    }
    return {visited,r,at:pick.tile.at,now:s.people[who].location}
    }""")
    assert result.get("visited"),result
    print("PASS touch-built polygon, window, door, floor, roof edits, three camera modes, dragged arc, undo and precise walk")


def steps(p):
    p.locator('.mode-btn[data-mode="build"]').tap()
    p.wait_for_function("hearthside.game.mode()==='build'")
    p.locator('.site-bar').get_by_text('Nivåer',exact=True).first.tap()
    p.evaluate("""()=>{
    const V=g.view
    let m=V.worldToScreen(11.9,0,2.4)
    V.zoomAt(2.15,m.x,m.y)
    m=V.worldToScreen(11.9,0,2.4)
    V.pan(191-m.x,275-m.y)
    }""")
    def loc(x,z):
        a=p.evaluate("([x,z])=>g.view.worldToScreen(x,0,z)",[x,z]);return (a['x'],a['y'])
    def tap(x,z):
        p.touchscreen.tap(*loc(x,z))
    def tool(k):
        p.locator('.free-ribbon [data-grade="'+k+'"]').tap()
    def confirm():
        assert not p.locator('.free-actions button:nth-child(4)').is_disabled(),p.locator('.free-status').inner_text()
        p.locator('.free-actions button:nth-child(4)').tap()
    p.wait_for_timeout(620)
    tool('platform')
    for a in [(10,.56),(13.75,.56),(13.75,2.4),(10,2.4)]:
        tap(*a)
    p.locator('.free-extra').get_by_text('Sätt steg',exact=True).first.tap()
    tap(11.9,2.48)
    confirm()
    p.wait_for_function('lot().platforms?.length===1')
    assert p.evaluate('lot().platforms[0].height===.72')
    tool('edit')
    anchor=p.evaluate('g.view.worldToScreen(11.9,.72,1.52)')
    p.touchscreen.tap(anchor['x'],anchor['y'])
    p.locator('.free-extra').get_by_text('Sänk',exact=True).first.tap()
    confirm()
    assert p.evaluate('lot().platforms[0].height===.54')
    p.locator('.free-actions button:nth-child(1)').tap()
    p.wait_for_function('lot().platforms[0].height===.72')
    p.set_viewport_size(dict(width=320,height=568))
    p.wait_for_timeout(370)
    for selector in ('.free-actions','.grade-ribbon','.free-status'):
        box=p.locator(selector).bounding_box()
        assert box and 0<=box['y'] and box['x']>=-1 and box['x']+box['width']<=321 and box['y']+box['height']<=569,box
    print("PASS split level, landing relocation, lower, undo and small phone")

def buy(p):
    p.locator('.mode-btn[data-mode="buy"]').tap()
    p.wait_for_function("g.mode()==='buy'")
    assert p.evaluate("""()=>{
        window.stand=Object.values(lot().objects).find(o=>o.defId==='tv-stand-low')
        return g.startMove(stand.id).ok
    }""")
    p.locator('.pose-controls button').nth(1).tap()
    dialog=p.locator('.free-options')
    for i,val in enumerate(('11.5','2.55','26')):
        dialog.locator('input[type="number"]').nth(i).fill(val)
    dialog.get_by_text('Visa',exact=True).tap()
    p.wait_for_function('g.placement().pose?.angle===26')
    p.wait_for_timeout(220)
    assert p.evaluate('g.confirmPlacement().ok')
    assert p.evaluate("""()=>{
        const v=lot().objects
        const tv=Object.values(v).find(o=>o.supportId===stand.id)
        return tv.pose.angle===26&&v[stand.id].pose.angle===26
    }""")
    print("PASS free TV stand and child screen via measurement fields")

def materials(p):
    p.locator('.mode-btn[data-mode="buy"]').tap()
    p.wait_for_function("g.mode()==='buy'")
    p.evaluate("""()=>{
        window.sofa=Object.values(lot().objects).find(o=>o.defId.includes('sofa'));
        g.selectObject(sofa.id);
    }""")
    p.locator('.mat-open').tap()
    m=p.locator('.hl-mat')
    # A local test swatch with a colourful asymmetric weave.
    import base64
    image=p.evaluate("""()=>{
      const c=document.createElement('canvas'),g=c.getContext('2d')
      c.width=c.height=12
      for(let x=0;x<12;x++)for(let y=0;y<12;y++){
        g.fillStyle=['#a2101d','#65f39d','#3831ed','#ffaa88'][(x+Math.floor(y*.33))%4]
        g.fillRect(x,y,1,1)
      }
      return c.toDataURL().split(',')[1]
    }""")
    m.locator('input[type=file]').set_input_files(dict(name="private.png",mimeType="image/png",buffer=base64.b64decode(image)))
    m.locator('.mat-controls canvas').wait_for()
    def snap():
        return m.locator('.mat-object canvas').evaluate('c=>c.toDataURL()')
    preview=snap()
    m.locator("input[type=range]").fill('100')
    assert snap()!=preview
    m.get_by_text('Spara',exact=True).tap()
    p.wait_for_function("sofa.facings?.length===1")
    assert p.evaluate("""()=>{
       const a=sofa.facings[0];
       if(a.cm!==100||a.pixels.length!==864)return false
       const image=(r,f)=>g.thumbnails.material(sofa,f,r).image.toDataURL()
       return [0,1,2,3].every(r=>image(r,[])!==image(r,[a])&&image(r,[a])!==image(r,[{...a,reverse:true}]))
    }""")
    p.wait_for_function("""()=>document.querySelector('.bb-object .bb-place-thumb img')?.src===g.thumbnails.material(sofa,sofa.facings,sofa.rot).image.toDataURL()""")
    p.evaluate('g.undo()')
    p.wait_for_function("!sofa.facings")
    print('PASS local textile on 3D surfaces, repeat scale, four live views, thumbnail and undo')

def catalogue(p):
    result=p.evaluate(r"""()=>{
        let v=g.gameView;
        const flat=[],empty=[],missing=[],badMotion=[];
        for (const d of Object.values(g.content.objects)){
          const id=d.id;
          const images=[];
          for(const angle of [0,27.32,65]){
            let f=v.furniture(id,0,{},null,0,null,{sx:1,sz:1,sy:1,angle})
            if(!f.mask.some(c=>c)) empty.push(id)
            if(d.slots.some(a=>a.posture==='seated'&&!f.layers?.[a.id]?.[v.r]))missing.push(id)
            images.push(f.c.toDataURL())
          }
          if(new Set(images).size<2)flat.push(id)
          if(['model-railway','billiard-table','square-bowling','square-stage','square-dj','square-lab','square-stars','square-studio','square-laundry'].includes(id)){
            const take=frame=>v.furniture(id,0,{},null,frame,null,{sx:1,sz:1,sy:1,angle:27.32}).c.toDataURL()
            if(new Set([take(0),take(2),take(6),take(8)]).size<3)badMotion.push(id)
          }
        }
        return {count:Object.keys(g.content.objects).length,flat,empty,missing,badMotion}
    }""")
    assert result['count']>=594 and not any(result[k] for k in ('flat','empty','missing','badMotion')),result
    print('PASS',result['count'],'catalogue models, three bearings, seat masks and moving parts')

if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        for test in (materials,catalogue,draw,buy,steps):
            p=start(browser)
            test(p)
            p.close()
            assert not errors,errors
        browser.close()
