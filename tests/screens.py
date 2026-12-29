"""Tap the real objects in the pixel edition. Optional argument: deployed URL."""
import base64, re
from pathlib import Path
from neighbourhood import open_game,load_live,click,errors,sync_playwright,which

out=Path('/tmp/v1513')
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=open_game(browser,True)
    p.set_default_timeout(5000)
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
        s.settings.autonomy=false
        window.actor = s.people[house().memberIds[0]]
        actor.career=null
        window.v=g.gameView
        window.objects=Object.values(s.lots[s.activeLotId].objects)
        window.tv=objects.find(o=>o.defId==='tv-flatscreen')
        window.pc=objects.find(o=>o.defId==='computer-desktop')
        window.center=(o,r=0,z=3)=>{
          v.r=r; v.zoom=z; v.focusOn(o.x+.5,o.z+.5,false)
        }
        window.runUntil=(test)=>{
          for(let i=0;i<320;i++){
            if(test())return
            hearthside.debug.step(1)
          }
          throw Error(JSON.stringify([actor.location,actor.queue,s.feed.slice(-1)]))
        }
        window.play=()=>runUntil(()=>actor.queue[0]?.phase==='perform'&&actor.queue[0].elapsed>=7)
        center(tv)
    }""")
    # Render every catalog screen with the live object renderer. Only the two front
    # views should gain coloured pixels, and they must land on the model.
    atlas=p.evaluate("""() => {
      const defs=Object.values(g.content.objects).filter(d=>d.interactions.some(k=>k==='watchTv'||k==='playComputerGames'))
      const canvas=document.createElement('canvas'), chart=document.createElement('canvas')
      canvas.width=144;canvas.height=132;chart.width=144*5;chart.height=132*Math.ceil(defs.length/5)
      const ctx=canvas.getContext('2d'), summary=chart.getContext('2d')
      const demo=Object.assign(Object.create(v),{ctx,visible:new Map(),hits:[],project:()=>[72,98],onAir:new Map(),opts:{...v.opts,shadows:false}})
      const draw=(d,r,id)=>{
        ctx.clearRect(0,0,144,132)
        demo.onAir.set('test',{content:id})
        demo.r=r
        demo.object({id:'test',defId:d.id,x:0,z:0,rot:0})
        return new Uint32Array(ctx.getImageData(0,0,144,132).data.buffer)
      }
      for(const [i,d] of defs.entries()){
        for(let r=0;r<4;r++){
          const a=draw(d,r,null),b=draw(d,r,'reef')
          let diff=0, spill=0
          for(let j=0;j<a.length;j++)if(a[j]!==b[j]){diff++; if(!a[j])spill++}
          if((diff>0)!==(r<2)||spill>diff*.1)throw Error([d.id,r,diff,spill])
          if(r===0){
            summary.drawImage(canvas,i%5*144,Math.floor(i/5)*132)
            summary.fillStyle='#eee'
            summary.fillText(d.id,i%5*144,Math.floor(i/5)*132+12)
          }
        }
      }
      const tv=defs.find(d=>d.id==='tv-flatscreen'), seen=new Set()
      for(const id of ['news','reef','match','food','orbit','forecast','race','blocks','flight','garden',
                       'code','article','book','paper','research','jobs','family','study']){
        demo.clock=0
        const first=draw(tv,0,id).join(',')
        demo.clock=1.5
        if(seen.has(first)||first===draw(tv,0,id).join(','))throw Error('Missing animation or duplicate '+id)
        seen.add(first)
      }
      return [defs.length,chart.toDataURL().split(',')[1]]
    }""")
    (out/'atlas.png').write_bytes(base64.b64decode(atlas[1]))
    assert atlas[0]==20
    print('PASS 20 screens x 4 rotations',flush=True)

    def tap(name):
        # A school run may start while another household member watches TV.
        for _ in range(10):
            if not p.evaluate('v.following'): break
            p.get_by_role('button',name=re.compile('Visa tomt|Nästa resa')).tap()
            p.wait_for_timeout(200)
        p.evaluate('center('+name+')')
        p.wait_for_function('id=>v.anchorOf({objectId:id})?.visible',arg=p.evaluate(name+'.id'))
        p.wait_for_timeout(350)
        pos=p.evaluate("""o=>{
            let {x,y}=v.anchorOf({objectId:o.id})
            y+=v.scale*9
            const box=v.canvas.getBoundingClientRect()
            return [x+box.left,y+box.top]
        }""",p.evaluate(name))
        p.touchscreen.tap(*pos)
        p.wait_for_timeout(260)
        assert not errors,errors

    def choose(name,action,programme):
        tap(name)
        p.locator('[data-media="'+action+'"]').tap()
        p.wait_for_timeout(200)
        if programme=='reef':p.screenshot(path=out/'picker.png')
        p.locator('[data-programme="'+programme+'"]').tap()
        p.evaluate('play()')
        p.wait_for_timeout(300)
        state=p.evaluate('''() => [actor.queue[0].data.programme,actor.location.posture,actor.queue.length,
            v.onAir.get(actor.queue[0].target.objectId)?.content]''')
        print(action, state,flush=True)
        assert state==[programme,'seated',1,programme],state
        assert not errors,errors

    try:
        choose('tv','watchTv','reef')
        start=p.evaluate('actor.queue[0].id')
        for r in range(4):
            p.evaluate('r=>center({x:(actor.location.x+tv.x)/2-.25,z:(actor.location.z+tv.z)/2-.25},r,2.1)',r)
            p.wait_for_timeout(320)
            p.screenshot(path=out/f'sofa{r}.png')
        choose('tv','watchTv','match')
        assert p.evaluate('actor.queue[0].id')==start
        p.evaluate('g.cancel(actor.id,actor.queue[0].id);runUntil(()=>!actor.queue.length)')
        p.wait_for_timeout(250)
        assert not p.evaluate('v.onAir.has(tv.id)')
        choose('pc','playComputerGames','race')
        for r in range(4):
            p.evaluate('r=>center(pc,r,3.8)',r)
            p.wait_for_timeout(300)
            p.screenshot(path=out/f'pc{r}.png')
        choose('pc','playComputerGames','blocks')
        p.evaluate('g.cancel(actor.id,actor.queue[0].id);runUntil(()=>!actor.queue.length)')
        choose('pc','streamVideo','forecast')
        print('PASS mobile programme selection, switch, four views, stop and stream')
    except Exception:
        print(errors, p.locator("body").inner_text()[-450:],flush=True)
        p.screenshot(path=out/'issue.png')
        raise
    finally:
        browser.close()
