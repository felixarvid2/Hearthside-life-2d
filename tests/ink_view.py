"""Paint and magnify a design, invite an actual client and print the pose."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    p.set_default_timeout(12000)
    js=p.evaluate
    wait=p.wait_for_timeout
    def tap(sel):p.locator(sel).first.tap()
    def button(key):tap('button[data-key="'+key+'"]')
    def sheet():
        tap('.phone-btn')
        tap('[data-app=profession]')
        tap('[data-activity="15"]')
    p.set_viewport_size(dict(width=340,height=710))
    js("""()=>{
        s.clock.minutes=7680
        for(const u of Object.values(s.people)){
            u.career=null
            for(const a of u.queue)if(a.interactionId==='goToSchool')g.cancel(u.id,a.id)
        }
        window.inks=()=>s.journal.square.books[s.activeHouseholdId].t
        window.proof=()=>s.journal.square.books[id].t
        hearthside.debug.step(4)
    }""")
    wait(350)
    sheet()
    tap('.ink-shelf button:nth-child(4)')
    p.locator('.ink-size').select_option('32')
    tap('.ink-palette button:nth-child(12)')
    tap('.ink-paper button:nth-child(18)')
    assert js("document.querySelector('.ink-paper').children[17].dataset.ink==='b'")
    p.get_by_role('button',name='Förstora ritytan').tap()
    tap('.ink-pan button:last-child')
    assert js("document.querySelector('.ink-viewport').scrollLeft>0")
    shot(p,'magnified')
    p.get_by_role('button',name='Förstora ritytan').tap()
    p.get_by_text('Spara motiv',exact=True).first.tap()
    assert js('inks().motif.length===1024')
    assert js("inks().motif[17]==='b'")
    shot(p,'tattooEditor')
    button('studio')
    button('booking')
    p.locator('select:has(option[value="wave"])').first.select_option('wave')
    button('portrait')
    assert js('walkUntil(()=>!!proof().proofId,95)[1]')
    assert js('proof().proofPose==="wave"&&proof().proofInk===inks().motif')
    sheet()
    p.locator('.ink-proof').scroll_into_view_if_needed()
    shot(p,'inkProof')
    p.get_by_text('Spara porträtt i albumet',exact=True).tap()
    assert js("s.journal.album.some(a=>a.sourceId===proof().proofId)")
    print('PASS 32 by 32 on a narrow phone, colour and zoom, artist, chosen portrait and photo album')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastInk')
            browser.close()
