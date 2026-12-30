"""Control a late relative in the city, with separate playable identity."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    p.set_default_timeout(10000)
    result=js("""()=>{
     window.sim=hearthside.core.sim
     window.child=s.people[house().memberIds[1]]
     const a=sim.celebrateCake(child.id)
     s.clock.minutes+=1440
     const z=sim.celebrateCake(child.id)
     const r=g.manage({kind:'square',step:51,key:'magic',personId:id})
     const died=sim.accident(actor)
     g.select(child.id)
     window.echo=()=>s.journal.square.echoes?.[house().id]
     window.act=(key,value='')=>g.manage({kind:'square',step:51,key,personId:child.id,value})
     return [a,z,r,died]
    }""")
    assert result[-1] and result[1]['ok'],result
    from neighbourhood import book
    book(p,'square')
    p.locator('.sq-tabs button').nth(5).tap()
    p.locator('.sq-switch select').select_option('51')
    p.locator('[data-key=summon]').tap()
    panel=p.locator('.shade-kit')
    panel.wait_for(state='visible')
    assert js('echo()?.pilot===child.id')
    shot(p,'summoned')
    panel.locator('[data-spirit=help]').tap()
    assert js('echo().charge===80')
    p.wait_for_timeout(300)
    pt=js("""()=>{
     for(let z=150;z<534;z+=7)for(let x=45;x<347;x+=7){
       const b=v.canvas.getBoundingClientRect()
       const hit=g.view.pick(x-b.x,z-b.y)
       if(hit.kind==='spirit')return [x,z]
     }
    }""")
    assert pt
    p.touchscreen.tap(*pt)
    p.locator('.phone-sheet [data-key=visitBeyond]').first.tap()
    assert js('echo().to!==echo().lot')
    js('hearthside.debug.step(26)')
    shot(p,'echoRoad')
    assert js('walkUntil(()=>echo().lot===echo().to,170)[1]')
    shot(p,'echoTrip')
    panel.locator('[data-spirit=recall]').tap()
    assert js('walkUntil(()=>echo().lot===home.id,170)[1]')
    panel.locator('[data-spirit=release]').tap()
    assert not js('!!echo().pilot')
    assert js('!s.people[id]&&house().memberIds.length===1')

    print('PASS ancestral appearance, pick the spirit, follow the journey on screen and return control')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastspirits')
            browser.close()
