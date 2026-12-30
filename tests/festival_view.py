"""Read the local paper and tap the flags at a real festival."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    p.set_default_timeout(12000)
    p.set_viewport_size(dict(width=360,height=694))
    wait(280)
    js("panTo(home.entry.x+2.6,home.front-4.9,1.8)")
    wait(375)
    q=js("""()=>{const q=v.screen(...v.visible.get('post:'+home.id)),b=v.canvas.getBoundingClientRect();return [q.x+b.x,q.y+b.y,g.view.pick(q.x,q.y)]}""")
    assert q[-1]['kind']=='mailbox'
    p.touchscreen.tap(*q[:2])
    p.get_by_text('Lokaltidning',exact=True).first.tap()
    assert p.locator('.town-archive[open]').count()==1
    assert js("document.querySelector('.show-bill').textContent.includes('Skördemarknad')")
    shot(p,'festMail')
    p.keyboard.press('Escape')
    wait(400)
    js=p.evaluate
    wait=p.wait_for_timeout
    p.set_default_timeout(12000)
    trip=js("""()=>{
     s.clock.minutes=603
     window.D=Object.values(s.lots).find(o=>o.venueType==='market')
     window.task=(key,value='')=>g.manage({kind:'square',key,step:7,personId:id,value})
     s.settings.visitors=true
     for(const q of Object.values(s.people))q.career=null
     if(!task('festival').ok)return 'trip failed'
     return walkUntil(()=>actor.location.kind==='lot'&&actor.location.lotId===D.id)
    }""")
    assert trip[1],trip
    wait(450)
    js("bring(f().plot,{x:D.entry.x,z:D.entry.z-3},1.95)")
    wait(350)
    shot(p,'festGround')
    js("""()=>{window.flags=()=>{
     const hit=v.hits.find(h=>h.p.kind==='festival')
     if(!hit)return []
     const rect=v.canvas.getBoundingClientRect()
     for(let x=45;x<rect.width-40;x+=3)for(let y=150;y<rect.height-110;y+=3){
        const r=g.view.pick(x,y)
        if(r.kind==='festival')return [x+rect.left,y+rect.top]
     }
     return []
    }}""")
    assert js("flags()")
    p.touchscreen.tap(*js("flags()"))
    wait(300)
    shot(p,'festPage')
    assert "Skördemarknad" in p.locator('.show-bill').inner_text()
    p.locator('[data-key=stage]').first.tap()
    assert js('walkUntil(()=>s.journal.square.contestants.some(c=>c.id===id))[1]')
    shot(p,'festFinal')
    print('PASS local news at the mailbox, travel, enter from the pennants and show score on mobile')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastfestival')
            browser.close()
