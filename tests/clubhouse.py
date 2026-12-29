from pathlib import Path
Path('/tmp/v13').mkdir(parents=True, exist_ok=True)
from neighbourhood import book, open_game, load_live, errors, sync_playwright, which, expect,click
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
    p=open_game(browser,True)
    p.set_default_timeout(10000)
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
        s.settings.autonomy=false
        for(const id of house().memberIds) s.people[id].queue.slice().forEach(x=>g.cancel(id,x.id))
        hearthside.debug.step(8)
        let game=hearthside.core
        for(const item of ['billiard-table','model-railway']){
            game.setMode('buy')
            game.startPlacement(item)
            outer:for(let z=8;z<20;z++)for(let x=4;x<19;x++){
                game.placementTile(x,z)
                if(game.placement()?.ok)break outer
            }
            if(!game.confirmPlacement().ok)throw Error('placement')
            game.setMode('live')
        }
        g.setSpeed(0)
    }""")
    book(p,'clubhouse')
    p.locator('.hb-content select').first.select_option(index=1)
    expect(p.locator('.model-board button')).to_have_count(18)
    p.locator('.model-board button').first.tap()
    click(p,'Ångra')
    p.locator('.hb-content select').nth(1).select_option('1')
    p.locator('.model-board button').first.tap()
    click(p,'Spara bana')
    p.wait_for_function("Object.values(s.journal.evening.rails).some(v=>v.stops.startsWith('1'))")
    p.locator('.model-board').scroll_into_view_if_needed()
    p.screenshot(path='/tmp/v13/rails.png')
    p.locator('.hb-content select').first.select_option(index=0)
    p.get_by_label('Automatiska slag').uncheck()
    click(p,'Spela till 3')
    p.evaluate("hearthside.debug.step(4*40)")
    p.wait_for_function('s.journal.evening.pairs.some(x=>x.start)')
    p.locator('.live-match').tap()
    expect(p.locator('.baize')).to_be_visible()
    p.locator('.baize').scroll_into_view_if_needed()
    p.screenshot(path='/tmp/v13/aim.png')
    p.get_by_label('Sikte',exact=True).fill("67")
    p.get_by_label('Styrka',exact=True).fill("55")
    click(p,'Stöt')
    assert p.evaluate("s.journal.evening.pairs[0].score[0]")==1
    assert not errors,errors
    print('PASS mobile hobby UI, track edit, undo, station, score HUD, aiming and manual shot')
