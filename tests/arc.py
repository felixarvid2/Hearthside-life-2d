from pathlib import Path
from neighbourhood import open_game,load_live,click,errors,sync_playwright,which,expect,book
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=open_game(browser,True)
    p.set_default_timeout(9000)
    click(p,'Nytt spel')
    p.get_by_text('Familjen Berg',exact=True).first.tap()
    load_live(p)
    try:
        p.set_viewport_size({'width':360,'height':694})
        for name in ['together','feelings','beginnings','heart','pantry','class','details24','cafe']:
            book(p,name)
            p.wait_for_timeout(160)
            assert p.locator('.hb-content').evaluate('e=>e.scrollWidth<=e.clientWidth'),name
            p.screenshot(path='/tmp/arc-'+name+'.png')
            assert not errors,errors
        p.locator('.hb-content input[type=text]').first.fill('Majs kök')
        click(p,'Starta för $75')
        expect(p.locator('.hb-content')).to_contain_text('Inträde')
        p.screenshot(path='/tmp/arc-new.png')
        click(p,'Checka in')
        expect(p.locator('.hb-content')).to_contain_text('Servera')
        assert not errors,errors
        p.wait_for_timeout(300)
        assert not p.evaluate('g.crashGuard.totalErrors'),p.evaluate('g.crashGuard.recent')
        result=p.evaluate("""async()=>{
          g.setSpeed(0)
          const slot='slot-3',t=g.state().clock.minutes
          const a=await g.saveTo(slot,'Before')
          hearthside.debug.step(60)
          const t2=g.state().clock.minutes
          const b=await g.saveTo(slot,'After')
          const list=await g.historyFor(slot)
          const r=await g.loadFrom(slot,1)
          const first=g.state().clock.minutes
          const r2=await g.loadFrom(slot)
          return [a.ok,b.ok,list.length,r.ok,t===first,t<t2,r2.ok,g.state().clock.minutes===t2]
        }""")
        assert result==[True,True,1,True,True,True,True,True],result
        print("PASS mobile layout, café and revision history")
        restored=p.evaluate('''async()=>{
          const slot='slot-2',s=g.state(),home=s.lots[s.activeLotId],member=s.households[s.activeHouseholdId].memberIds[0]
          g.setSpeed(0)
          for(const shop of s.journal.arc.cafes[s.activeHouseholdId])shop.tabs=[]
          for(const person of Object.values(s.people))for(const a of [...person.queue])g.cancel(person.id,a.id)
          s.settings.autonomy=false
          hearthside.debug.step(40)
          const old=home.name
          await g.saveTo(slot,'Old')
          home.name='Changed'
          await g.saveTo(slot,'New')
          const raw=s.clock.minutes
          const preview=await g.restoreHome(slot,1)
          if(!preview.ok)return [preview.reason,s.lots[home.id].levels,Object.values(s.people).filter(u=>u.location.kind==='lot'&&u.location.lotId===home.id).map(u=>[u.firstName,u.location.level,u.queue.map(a=>[a.interactionId,a.phase])]),s.journal.arc.cafes[s.activeHouseholdId].map(v=>v.tabs.length)]
          if(home.name!=='Changed')return 'Preview mutated home'
          const r=await g.restoreHome(slot,1,preview.cost)
          return r.ok && g.state().lots[home.id].name===old&&g.state().clock.minutes===raw&&g.state().people[member].id===member
        }''')
        assert restored is True,restored
        print("PASS restore only home")
        p.wait_for_timeout(500)
        assert not p.evaluate('g.crashGuard.totalErrors'),p.evaluate('g.crashGuard.recent')
        for _ in range(3):
            if not p.locator('.modal').count(): break
            p.keyboard.press('Escape')
            p.wait_for_timeout(150)
        p.locator('.mode-btn[data-mode="build"]').tap()
        p.get_by_text('Ritningar',exact=True).filter(visible=True).first.tap()
        click(p,'Kopiera våningen som enplanshus')
        assert p.evaluate('g.state().journal.designs.length>0')
        click(p,'Form & detaljer')
        expect(p.get_by_text('Kontrollera våningen',exact=True)).to_be_visible()
        p.screenshot(path='/tmp/arc-wall.png')
        p.set_viewport_size({'width':1280,'height':768})
        click(p,'Välj arbetsrum')
        assert p.evaluate('!!g.state().journal.arc.designs[g.state().activeLotId].choice.study')
        print('PASS copy plan and choose study')
        for version in ('18.2.0','24.0.0-rc.1'):
            old=Path(__file__).resolve().parents[2]/f'Hearthside-Life-{version}.html'
            if not old.exists(): continue
            previous=browser.new_page(locale='sv-SE',has_touch=True)
            previous.on('pageerror', lambda e: errors.append(str(e)))
            address='http://127.0.0.1/previous.html'
            previous.route(address,lambda r: r.fulfill(path=old))
            previous.goto(address)
            assert version in previous.title()
            previous.wait_for_function('window.hearthside?.ready === true')
            click(previous,'Nytt spel')
            previous.get_by_text('Familjen Berg',exact=True).first.tap()
            load_live(previous)
            world=previous.evaluate('g.exportWorld()')
            previous.close()
            if p.locator('.hb.modal').count(): p.keyboard.press('Escape')
            if p.evaluate("g.mode() !== 'live'"): p.locator('.mode-btn[data-mode="live"]').tap()
            assert p.evaluate('async world=>(await g.importWorld(world)).ok',world)
            p.evaluate('hearthside.debug.step(120)')
            book(p,'together')
            print(f'PASS v{version} world migration')
        assert not p.evaluate('g.crashGuard.totalErrors'),p.evaluate('g.crashGuard.recent')
        assert not errors,errors
    finally:
        print(errors,p.evaluate('g.crashGuard.recent'))
        p.screenshot(path='/tmp/arc-end.png')
        browser.close()
