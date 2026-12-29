"""Verify camera settings, reset and persistence at narrow width and with a mouse."""
from neighbourhood import open_game,load_live,click,errors,sync_playwright,which

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=open_game(browser,True)
    p.set_default_timeout(7000)
    p.set_viewport_size({'width':360,'height':694})
    try:
        click(p,'Inställningar')
        panel=p.locator('.settings-modal')
        panel.get_by_text('Stora',exact=True).first.tap()
        panel.get_by_text('Långsamt',exact=True).first.tap()
        panel.get_by_text('Alternativ kamera',exact=True).filter(visible=True).first.tap()
        assert p.evaluate("hearthside.game.settings().alternateCamera")
        assert p.evaluate("document.documentElement.dataset.catalog==='large'")
        assert p.evaluate("document.documentElement.dataset.fade==='slow'")
        assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        panel.locator('select').filter(has=p.locator('option[value=catalogSize]')).select_option('catalogSize')
        click(p,'Återställ valt alternativ')
        assert p.evaluate("document.documentElement.dataset.catalog==='normal'")
        p.reload()
        p.wait_for_function("hearthside?.ready===true")
        assert p.evaluate("hearthside.game.settings().alternateCamera&&hearthside.game.settings().fadeSpeed==='slow'")
        p.set_viewport_size({'width':1200,'height':800})
        click(p,'Nytt spel')
        p.get_by_text('Familjen Berg',exact=True).first.tap()
        load_live(p)
        r=p.evaluate("g.gameView.r")
        p.mouse.move(580,390)
        p.mouse.down(button='right')
        p.mouse.move(665,390,steps=6)
        p.mouse.up(button='right')
        assert p.evaluate("g.gameView.r")!=r
        for age,days in [('baby',0),('baby',1),('child',3),('child',8)]:
            p.evaluate('''([age,days])=>{
              const kid=s.people[house().memberIds[1]],v=g.gameView
              kid.lifeStage=age;kid.stageDays=days;v.zoom=4
              g.select(kid.id)
              v.focusOn(kid.location.x,kid.location.z,false)
            }''',[age,days])
            p.wait_for_timeout(360)
            p.screenshot(path=f'/tmp/age24-{age}{days}.png')
            assert not p.evaluate('g.crashGuard.totalErrors'),p.evaluate('g.crashGuard.recent')
        assert not errors,errors
        print("PASS alternate mouse rotation, narrow settings, independent reset and persistence")
    finally:
        print(errors)
        p.screenshot(path='/tmp/options24.png')
        browser.close()
