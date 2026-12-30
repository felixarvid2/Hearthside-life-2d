"""A live outdoor competition with touch controls and eight distinct flowers."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=350,height=730))
    p.set_default_timeout(12000)
    js('''()=>{
     window.school=()=>s.journal.chapters.jobs.find(j=>j.practice)
     window.data=()=>s.journal.square.books[id]
     window.wood=()=>s.journal.square.books[s.activeHouseholdId]
     window.go=pred=>walkUntil(pred,90)[1]
     for(const q of Object.values(s.people))q.queue=q.queue.filter(a=>a.interactionId!=='goToSchool')
     s.clock.minutes=17*60
    }''')
    def woods():
        tap('.phone-btn')
        tap('[data-app=journeys]')
        tap('[data-activity="38"]')
        p.locator('.forest-game').wait_for()
    woods()
    shot(p,'woodsA')
    tap('.aim-target')
    tap('[data-key="bow"]')
    assert js('go(()=>school()?.started)')
    js('advance(s.clock.minutes+8)')
    wait(210)
    js('panTo(home.x+school().practice.tx+.5,home.z+school().practice.tz+.5,2.4)')
    shot(p,'woodsB')
    assert js('go(()=>!school())')
    woods()

    target=js('''[...document.querySelectorAll(".plant-picks canvas")].findIndex(c=>c.toDataURL()===document.querySelector(".plant-focus canvas").toDataURL())''')
    assert target>=0
    assert js('new Set([...document.querySelectorAll(".plant-picks canvas")].map(e=>e.toDataURL())).size')==8
    tap('[data-bloom="'+str(target)+'"]')
    p.locator('.plant-picks').scroll_into_view_if_needed()
    shot(p,'woodsC')
    tap('[data-key="plants"]')
    assert js('go(()=>!school())')

    woods()
    tap('[data-key="challenge"]')
    shot(p,'woodsD')

    assert js('data().n.herbs===1&&data().n.bow===1')
    for stage in range(1,4):
        tap('.aim-target')
        target=js('''[...document.querySelectorAll(".plant-picks canvas")].findIndex(c=>c.toDataURL()===document.querySelector(".plant-focus canvas").toDataURL())''')
        tap('[data-bloom="'+str(target)+'"]')
        tap('[data-key="round"]')
        assert js('go(()=>!school())')
        assert js('wood().n.round')==stage
        woods()
    shot(p,'woodsE')
    assert js('wood().t.winner&&data().n.roundScore>=18')
    print('PASS aim on a 350px phone, practise outside, enter a team and finish the competition')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastforest')
            browser.close()
