"""Mobile fantasy forms, controls, moon swim and optional meters."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    js("""()=>{
     window.pers=s.people[g.selected()]; window.v=g.gameView;
     window.formAct=(step,key,value='')=>{let r=g.manage({kind:'square',step,key,value,personId:pers.id});if(!r.ok)throw Error(key+' '+r.reason);return true}
     window.inf=()=>s.journal.square.books[pers.id]
     window.progressGame=n=>hearthside.debug.step(n*4)
     s.clock.minutes=17*60;s.settings.autonomy=false;s.settings.visitors=false;s.settings.autoPayBills=true
     v.zoom=3.0
     formAct(53,'magic')
     formAct(53,'form2')
     progressGame(48)
    }""")
    wait(300)
    if p.locator('.vitals-bars').is_hidden():p.locator('.vitals-toggle').click()
    js("()=>{window.focusPers=()=>panTo(l(actor.location.lotId).x+actor.location.x,l(actor.location.lotId).z+actor.location.z);focusPers()}")
    wait(320)
    p.locator('.vital[data-need="form"]').wait_for()
    assert p.locator('.vital[data-need="form"]').inner_text().startswith('Lugn')
    shot(p,'wolffront')
    for i in [1,3,4,5,7,6]:
        js("""i=>{inf().n.rareSeed=1;inf().n.hue=(i+1)%6;formAct([0,53,53,54,54,55,55,57][i],'form'+i);progressGame(50)}""",i)
        wait(220)
        js("()=>focusPers()")
        wait(210)
        assert js("()=>inf().t.form")==['ghost','vampire','wolf','witch','plant','fairy','mermaid','alien'][i]
        assert p.locator('.vital[data-need="form"]').is_visible()==(i not in [3,7])
        shot(p,'form'+str(i))
        if i==6:
            js("()=>{formAct(55,'reef');progressGame(18)}")
            wait(210)
            js("()=>focusPers()")
            wait(220)
            assert js("()=>pers.outfits.current.category==='swim'&&pers.queue[0]?.data.moonBath")
            shot(p,'fins')
    js("()=>formAct(55,'magic')")
    p.locator('.vital[data-need="form"]').wait_for(state="hidden")
    assert not p.locator('.vital[data-need="power"]').is_visible()

    print('PASS visible powers, seven changes of form, a moon swim and clean switch to everyday mode')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastforms')
            browser.close()
