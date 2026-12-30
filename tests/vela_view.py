"""Study two words with a Vela family member and reply using the phone."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=358,height=718))
    p.set_default_timeout(12000)
    js("""()=>{
     window.star=()=>s.journal.square.books.town?.t.visitors
     window.call=(key,value='')=>{let r=g.manage({kind:'square',step:key==='astro'?36:57,key,value,personId:id});if(!r.ok)throw Error(key+' '+r.reason)}
     s.clock.minutes=5*1440+480
     window.study=()=>s.journal.square.books[id].n
     call('astro')
     walkUntil(()=>study().astro)
     call('magic')
     for(let w of ['Vela','Tari','Oru'])call('decode',w)
     call('welcome','new.house')
     hearthside.debug.step(22)
     call('visit')
     window.host=()=>s.people[s.households[star()].memberIds[0]]
     window.available=()=>walkUntil(()=>s.activeLotId===s.households[star()].homeLotId&&[host(),actor].every(q=>q.location.kind==='lot'&&q.location.lotId===s.activeLotId&&q.queue.every(a=>a.source==='autonomy')),165)[1]
    }""")
    def words():
        assert js("available()")
        tap('.phone-btn')
        tap('[data-app=keepsakes]')
        tap('[data-activity="57"]')
        p.locator('.star-book').wait_for()
    words()
    host=js("host().id")
    for i in range(2):
        tap(f'[data-key="word.{host}"]')
        assert js("walkUntil(()=>study().lessons==="+str(i+1)+",84)[1]")
        words()
    shot(p,'starWords')
    answers=p.locator(f'[data-key="phrase.{host}"]')
    assert answers.count()==6
    question=answers.first.locator('xpath=../..').locator('strong').inner_text().split(' · ')[-1]
    tap(f'[data-key="phrase.{host}"][data-words="{question}"]')
    assert js("walkUntil(()=>study().sentences===1,90)[1]")
    shot(p,'starHouse')

    print('PASS two visits to the dictionary and an in-person exchange in the Vela family home')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastvela')
            browser.close()
