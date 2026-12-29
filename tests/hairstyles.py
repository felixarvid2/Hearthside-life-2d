"""Exercise the live hair shortcuts, preview, discard, and save/reload on a phone."""
from pathlib import Path
from neighbourhood import open_game, load_live, click, errors, sync_playwright, which, expect

out = Path('/tmp/v1514')
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    p = open_game(browser, True)
    p.set_default_timeout(7000)
    click(p, 'Nytt spel')
    p.get_by_text('Familjen Berg', exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
      window.actor=s.people[g.selected()]
      window.v=g.gameView
      window.mirror=Object.values(s.lots[s.activeLotId].objects).find(o=>g.content.objects[o.defId].tags.includes('mirror'))
      window.center=o=>{v.zoom=2.4;v.focusOn(o.x,o.z,false)}
      center(actor.location)
    }""")
    def shot(name):
        p.wait_for_timeout(350)
        p.screenshot(path=out/(name+'.png'))

    def tap_person():
        p.evaluate('center(actor.location)')
        p.wait_for_timeout(600)
        p.touchscreen.tap(*p.evaluate("""() => {
          const {x,y}=v.anchorOf({personId:actor.id})
          return [x,y+v.scale*28]
        }"""))
        p.get_by_role('menuitem',name='Byt frisyr').tap()

    tab=p.locator('.cr-wardrobe-tabs [data-id=hair]')
    grid=p.locator('.cr-step-hair .cr-gallery').first
    before=p.evaluate('[actor.appearance.hair, actor.outfits, actor.queue, s.people[house().memberIds[1]].appearance]')
    style='space-buns' if before[0]['styleId']!='space-buns' else 'afro-coily'
    try:
        tap_person()
        expect(tab).to_have_attribute('aria-selected','true')
        expect(grid.locator('canvas')).to_have_count(28)
        assert grid.locator('canvas').evaluate_all('cs=>new Set(cs.map(c=>c.toDataURL())).size') == 28
        shot('start')
        grid.locator('[data-id='+style+']').tap()
        p.wait_for_function('id=>v.creatorScene.person.appearance.hair.styleId===id',arg=style)
        shot('try')
        assert p.evaluate('actor.appearance.hair') == before[0]
        click(p,'Spara')
        p.wait_for_function("g.mode()==='live'")
        assert p.evaluate('actor.appearance.hair.styleId') == style
        assert p.evaluate('[actor.outfits,actor.queue,s.people[house().memberIds[1]].appearance]') == before[1:]
        print('PASS 28 previews, live character shortcut, isolated save',flush=True)
        p.locator('.clothes').first.tap()
        p.wait_for_timeout(450)
        pose=p.locator('.cr-drag').get_attribute('data-pose')
        left,top,sx,sy,a,_,_,d,tx,ty,off,_=map(float,pose.split(','))
        p.touchscreen.tap(left-tx/a/sx,top+(15+off-ty)/d/sy)
        expect(tab).to_have_attribute('aria-selected','true')
        expect(grid.locator('[aria-checked=true]')).to_have_attribute('data-id',style)
        grid.locator('[data-id=quiff]').tap()
        p.locator('.cr-wardrobe-tabs [data-id=clothing]').tap()
        tab.tap()
        expect(grid.locator('[aria-checked=true]')).to_have_attribute('data-id','quiff')
        click(p,'Avbryt')
        click(p,'Kasta')
        p.wait_for_function("g.mode()==='live'")
        assert p.evaluate('actor.appearance.hair.styleId') == style
        print('PASS wardrobe tab, switching, discard',flush=True)
        # Look at the starter mirror from its front and use a visible glass pixel.
        p.evaluate('v.r=2;center(mirror)')
        p.wait_for_timeout(500)
        pos=p.evaluate("""() => {
            const {x,y}=v.anchorOf({objectId:mirror.id})
            // Mirrors are offset towards the wall. Find the middle of the visible face
            // without advancing the world's tap cycle for overlapping objects.
            const u=(x-v.cx)/v.scale, top=(y-v.cy)/v.scale
            const hits=v.hits.slice().reverse(), points=[]
            for(let j=2;j<55;j++) for(let i=-32;i<=32;i++) {
              const a=u+i+.5,b=top+j+.5
              if(hits.find(h=>h.test(a,b))?.p.objectId===mirror.id)
                points.push([v.cx+a*v.scale,v.cy+b*v.scale])
            }
            return points[Math.floor(points.length/2)]
        }""")
        assert pos
        p.touchscreen.tap(*pos)
        p.get_by_role('menuitem',name='Byt frisyr').tap()
        expect(tab).to_have_attribute('aria-selected','true')
        p.set_viewport_size(dict(width=320,height=620))
        shot('small')
        expect(p.locator('.toast-game:visible')).to_have_count(0)
        p.locator('.cr-step-hair summary').first.tap()
        p.locator('.cr-step-hair input[type=color]').first.evaluate("""i=>{
            i.value='#9e3941'
            for(const e of ['input','change'])i.dispatchEvent(new Event(e,{bubbles:true}))
        }""")
        p.wait_for_function("v.creatorScene.person.appearance.hair.color==='#9e3941'")
        click(p,'Spara')
        p.wait_for_function("g.mode()==='live'")
        assert p.evaluate('actor.appearance.hair.color')=='#9e3941'
        print('PASS mirror and custom colour at 320px',flush=True)
        assert p.evaluate("g.saveTo('slot-1','Hair')")['ok']
        p.reload()
        p.locator(".menu-continue-btn").tap()
        load_live(p)
        assert p.evaluate('s.people[g.selected()].appearance.hair.styleId') == style
        assert p.evaluate('s.people[g.selected()].appearance.hair.color') == '#9e3941'
        assert not errors,errors
        print('PASS new hairstyle survives reload')
    except Exception:
        shot('issue')
        print(errors, p.locator('body').inner_text()[-580:])
        raise
    finally:
        browser.close()
