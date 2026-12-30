from pathlib import Path
from neighbourhood import book, open_game, load_live, errors, sync_playwright, which, expect, click

out=Path('/tmp/v15')
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
    p=open_game(browser,True)
    p.set_default_timeout(10000)
    p.on('pageerror',lambda e: print(e,flush=True))
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
        s.clock.minutes=5*1440+600
        s.settings.autonomy=false
        s.settings.aging='off'
        for(const id of house().memberIds) s.people[id].queue.slice().forEach(x=>g.cancel(id,x.id))
        hearthside.debug.step(8)
    }""")
    book(p,'village')
    p.screenshot(path=out/'life.png')
    click(p,'Rörelser')
    expect(p.locator('.scene15')).to_be_visible()
    result=p.evaluate("""() => {
        const panel=document.querySelector('.hb-content')
        const next=Array.from(panel.querySelectorAll('button')).find(b=>b.textContent.trim()==='▶')
        const canvas=panel.querySelector('.scene15')
        let frames=new Set()
        for(let i=0;i<400;i++){
            next.click()
            frames.add(canvas.toDataURL())
        }
        return frames.size
    }""")
    print('Preview frames at starting pose',result,flush=True)
    assert result>100
    p.locator('.hb-content select').first.select_option('9')
    p.screenshot(path=out/'viewer.png')
    click(p,'Vänd')
    click(p,'Vänd')
    click(p,'Prova i spelvyn')
    p.wait_for_function('Object.values(s.journal.village.poses).some(p=>p.scene===45)')
    book(p,'village')
    click(p,'Gör tillsammans')
    p.evaluate('hearthside.debug.step(44)')
    assert p.evaluate("s.journal.evening.pairs.some(r=>r.kind==='passCup'&&r.start)")
    p.screenshot(path=out/'cup.png')
    p.evaluate('hearthside.debug.step(80)')
    book(p,'village')
    click(p,'Plantera blommor')
    p.locator('.hb-content select').evaluate_all("els=>els.find(i=>i.textContent.includes('Lugn plats')).value='2'")
    click(p,'Fågelbord')
    click(p,'Fira Lo')
    p.evaluate('hearthside.debug.step(260)')
    p.wait_for_timeout(250)
    p.screenshot(path=out/'birthday-phone.png')
    p.set_viewport_size(dict(width=1200,height=800))
    for k in range(4):
        p.evaluate('g.view.rotate(1)')
        p.wait_for_timeout(225)
        p.screenshot(path=out/('cake%d.png'%k))
    p.evaluate('hearthside.debug.step(36)')
    assert p.evaluate("s.journal.village.parties[house().id].lit")
    p.locator('.village-alert').tap()
    click(p,'Ta foto')
    assert p.evaluate("s.journal.album.length")
    p.locator('.phone-sheet').press('Escape')
    p.evaluate("""() => {
        const park=Object.values(s.lots).find(l=>l.venueType==='park')
        const r=g.travel(house().memberIds,park.id)
        if(!r.ok)throw Error(r.reason)
        hearthside.debug.step(4*90)
        if(s.activeLotId!==park.id)throw Error('Travel')
        g.gameView.focusOn(park.entry.x,park.entry.z,false)
    }""")
    for sky in ("rain","snow","clear"):
        p.evaluate("w => s.weather.current=w",sky)
        p.wait_for_timeout(650)
        assert not p.get_by_text("Något gick fel",exact=True).is_visible(),p.locator("body").inner_text()[-500:]
        assert not p.get_by_text("Something went wrong",exact=True).is_visible()
    p.wait_for_timeout(3500)
    p.screenshot(path=out/'market.png')
    assert not errors,errors
    print('PASS birthday, album, 4 views, viewer, paired handover, garden and street, mobile and desktop')
