"""Tap through a collection, choose a starting card and play three rounds without opening the book."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    p.set_default_timeout(12000)
    js=p.evaluate
    wait=p.wait_for_timeout
    tap=lambda sel:p.locator(sel).first.tap()
    p.set_viewport_size(dict(width=355,height=710))
    js('s.clock.minutes=5*1440+600;Object.values(s.people).forEach(p=>p.queue=p.queue.filter(a=>a.interactionId!==\'goToSchool\'))')

    wait(220)
    def sheet():
        tap('.phone-btn')
        tap('[data-app=family]')
        tap('[data-activity="30"]')
    sheet()
    shot(p,'deck0')
    tap('[data-key=pack]')
    shot(p,'deck1')
    for i in range(5):tap('[data-key=pack]')
    album=p.locator('.pack-grid').last
    album.scroll_into_view_if_needed()
    shot(p,'album')
    assert js('new Set([...document.querySelectorAll(".pack-item canvas")].map(e=>e.toDataURL())).size')==30
    tap('.pack-item[data-pick="21"]')
    tap('[data-key="startCard.21"]')
    assert js('document.querySelector(".opening-five button").textContent.includes("★")')

    p.locator('[data-key=beginCards]').locator('..').locator('select').first.select_option(index=1)
    tap('[data-key=beginCards]')
    shot(p,'matchReady')
    for n in range(1,4):
        assert p.locator('.card-match button[data-play]').count()==6-n
        tap('.card-match button[data-play]')
        assert js('walkUntil(()=>s.journal.square.cards[id]?.turns.length==='+str(n)+')')[1]
        wait(180)
        if n==3:assert 'Slutresultat' in p.locator('.live-match').inner_text()
        tap('.live-match')
        shot(p,'cardsScore'+str(n))
        assert p.locator('.card-turn').count()==n
        assert js('!document.querySelector(".hb-book")')
    assert js('s.journal.square.cards[id].done')
    print('PASS 30 distinct pixel animals, pinned first pick, 3-touch rounds and live final score at 355px')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastcards')
            browser.close()
