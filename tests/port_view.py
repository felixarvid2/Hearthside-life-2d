"""Complete the optional mechanical beacon puzzle on a small touch screen."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=358,height=718))
    p.set_default_timeout(12000)
    js("""()=>{
     window.sea=()=>s.journal.square.books.town?.t
     window.here=()=>s.journal.square.books[s.activeHouseholdId].n
     window.call=(key,value='')=>{let r=g.manage({kind:'square',step:56,key,value,personId:id});if(!r.ok)throw Error(key+' '+r.reason)}
     s.clock.minutes=17*60
     for(const q of Object.values(s.people))q.queue=q.queue.filter(a=>a.interactionId!=='goToSchool')
     call('magic')
     call('sail')
    }""")
    assert js("walkUntil(()=>s.activeLotId===sea().harbour,90)[1]")
    js("""()=>{
     window.portEnd=()=>walkUntil(()=>!actor.queue.length,86)[1]
     for(let i=0;i<3;i++){call('clue');if(!portEnd())throw Error('clue '+i)}
     window.port=()=>Object.values(s.lots[s.activeLotId].objects).find(o=>o.defId==='fountain-park')
    }""")
    assert js("here().mystery===3")
    wait(330)
    js("()=>bring(l(sea().harbour),port(),1.42)")
    wait(350)
    shot(p,'portView')
    tap('.phone-btn')
    tap('[data-app=keepsakes]')
    tap('[data-activity="56"]')
    p.locator('.port-board').wait_for()
    shot(p,'portDial')
    assert p.locator('.port-lens button').count()==3
    assert js("document.querySelector('.port-board').getBoundingClientRect().right<=innerWidth")
    for i in range(3):
        key=f'[data-key="ring.{i}"]'
        for k in range(4):
            if p.locator(key).get_attribute('data-match')=='true':break
            tap(key)
    assert not p.locator('[data-key=prism]').is_disabled()
    tap('[data-key=prism]')
    assert js("portEnd()&&here().mystery===4")
    wait(360)
    js("()=>bring(l(sea().harbour),port(),1.52)")
    wait(350)
    shot(p,'portLight')

    print('PASS 358px ferry, staged clues and rotating lenses relight the island beacon')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastport')
            browser.close()
