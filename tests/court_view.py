"""Invite a visiting fencer and control five exchanges with the phone HUD."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    p.set_default_timeout(8000)
    res=js("""()=>{
     window.rival=Object.values(s.people).find(u=>u.householdId!==actor.householdId&&['youngAdult','adult'].includes(u.lifeStage)&&u.location.kind==='lot'&&!u.queue.length)
     window.order=(key,value='')=>g.manage({kind:'square',step:50,key,value,personId:id})
     window.matchFoil=()=>s.journal.chapters.jobs.find(j=>j.bout)
     s.clock.minutes=5*1440+600
     const active=order('court')
     let r
     for(const q of Object.values(s.people)){
        if(q.householdId===actor.householdId||q.career)continue
        r=order('audience',q.id)
        if(r.ok){window.rival=q;break}
     }
     if(!r?.ok)for(const q of Object.values(s.people)){
        r=order('audience',q.id)
        if(r.ok){window.rival=q;break}
     }
     return [active,r]
    }""")
    assert res[1]["ok"],res
    assert js("walkUntil(()=>rival.location.kind==='lot'&&rival.location.lotId===home.id,130)[1]")
    assert js("walkUntil(()=>[actor,rival].every(q=>q.location.kind==='lot'&&q.location.lotId===home.id&&q.queue.every(a=>a.source==='autonomy')),120)[1]")
    res=js('order("duel",rival.id)')
    assert res['ok'],res
    assert js("walkUntil(()=>!!matchFoil()?.started,60)[1]")
    js("window.centreBout=()=>panTo(home.x+(actor.location.x+rival.location.x)/2,home.z+(actor.location.z+rival.location.z)/2,2.1);centreBout()")
    p.wait_for_timeout(390)
    panel=p.locator('.foil-kit')
    panel.wait_for(state='visible')
    for i,name in enumerate(['parry','attack','rest','feint']):
        panel.locator('[data-foil='+name+']').tap()
        assert js("matchFoil().bout.choose[0]")==[1,0,3,2][i]
        js('hearthside.debug.step(17);centreBout()')
        shot(p,'bout'+str(i))
        js('hearthside.debug.step(7);g.view.rotate(1)')
        p.wait_for_timeout(250)
    assert js("matchFoil().bout.rounds.length")==4
    js("hearthside.debug.step(40)")
    assert js("!matchFoil()&&s.journal.square.books[id].n.duel===1")
    shot(p,'boutScore')
    print('PASS guest, touch controls, four angles and final score')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastcourt')
            browser.close()
