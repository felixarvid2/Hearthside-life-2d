"""Exercise special sprites, chapter navigation on a trip and shared file previews."""
from neighbourhood import book, open_game, load_live, errors, sync_playwright, which, expect, click
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=open_game(browser,True)
    p.set_default_timeout(12000)
    try:
        click(p,"Nytt spel")
        p.get_by_text("Familjen Berg",exact=True).first.tap()
        load_live(p)
        p.set_viewport_size({'width': 950, 'height': 750})
        p.evaluate("""() => {
            const game=hearthside.core
            s.settings.autonomy=false
            g.setSpeed(0)
            const personId=house().memberIds[0]
            // Keep the morning free for consecutive venue visits.
            s.people[personId].career=null
            window.doSquare=(step,key,value='')=>{
              const r=game.manage({kind:'square',step,key,value,personId})
              if(!r.ok)throw Error(key+' '+r.reason)
            }
            for(const item of ['bowling','wall','dj','studio','laundry','stars','lab','stage']){
                game.setMode('buy')
                game.startPlacement('square-'+item)
                outer:for(let z=6;z<20;z++)for(let x=3;x<20;x++){
                    game.placementTile(x,z)
                    if(game.placement()?.ok)break outer
                }
                if(!game.confirmPlacement().ok)throw Error('placement '+item)
                game.setMode('live')
            }
            doSquare(20,'newhen','Kim');doSquare(22,'newhorse','Storm');doSquare(50,'magic')
            doSquare(55,'form5')
            hearthside.debug.step(200)
        }""")
        p.wait_for_function("s.journal.square.books[house().memberIds[0]].t.form==='fairy'")
        p.wait_for_timeout(400)
        p.screenshot(path='/tmp/square-stations.png')
        assert not errors, errors
        print('PASS rendered stations, livestock and fairy form',flush=True)
        p.evaluate("""() => doSquare(6,'walk',Object.values(s.lots).find(a=>a.venueType==='park').id)""")
        expect(p.locator('.sq-junction')).to_be_visible()
        p.locator('.sq-junction').select_option(index=2)
        p.evaluate('hearthside.debug.step(240)')
        expect(p.locator('.sq-junction')).to_be_hidden()
        print('PASS journey controls',flush=True)
        for chapter,action,venue in [(12,'office','Torghuset'),(58,'sail','Solsund'),(8,'visit','Torgets museum'),(39,'visit','Lindvallen'),(31,'visit','Tegelbruket'),(36,'visit','Stjärnberget'),(40,'visit','Solvik')]:
            p.evaluate('([n,key])=>{doSquare(n,key);hearthside.debug.step(320)}',[chapter,action])
            p.wait_for_function('name=>s.lots[s.activeLotId].name===name',arg=venue)
            p.wait_for_timeout(300)
            p.screenshot(path='/tmp/square-'+venue+'.png')
            assert not p.evaluate('g.crashGuard.totalErrors'), p.evaluate('g.crashGuard.recent')
            print('PASS rendered venue',venue,flush=True)
        expect(p.locator('.sq-boat')).to_be_visible()
        p.locator('.sq-boat button').last.tap()
        expect(p.locator('.sq-boat')).to_have_attribute('data-coords','⛵ 1,0')
        p.route('https://square.test/market.json',lambda route:route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','ETag':'"1"','Access-Control-Expose-Headers':'ETag'},json={'format':'hearthside-market','version':1,'items':[]}))
        book(p,'square')
        p.locator('.sq-tabs button').nth(4).tap()
        p.locator('.sq-switch select').select_option('49')
        p.get_by_label('HTTPS · JSON').fill('https://square.test/market.json')
        click(p,'Läs och jämför')
        expect(p.locator('.hb-content').get_by_label('Sök',exact=True)).to_be_visible()
        assert not errors, errors
        assert not p.evaluate('g.crashGuard.totalErrors'), p.evaluate('g.crashGuard.recent')
        print('PASS remote catalog via mocked HTTPS',flush=True)
    finally:
        if errors:print(errors)
        if p.evaluate("window.g?.crashGuard.totalErrors"):print(p.evaluate("g.crashGuard.recent"))
        p.screenshot(path='/tmp/sq-stations-end.png')
        browser.close()
