"""Mailbox input, order and collect on a narrow phone."""
from city_view import start,shot,open_game,sync_playwright,which

def postal(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    p.set_viewport_size(dict(width=360,height=694))
    wait(250)
    
    js("panTo(home.entry.x+2.6,home.front-4.9,1.8)")
    wait(300)
    def letter():
        q=js("""()=>{const q=v.screen(...v.visible.get('post:'+home.id)),b=v.canvas.getBoundingClientRect();return [q.x+b.x,q.y+b.y,g.view.pick(q.x,q.y)]}""")
        assert q[-1]['kind']=='mailbox'
        p.touchscreen.tap(*q[:2])
        wait(250)
    shot(p,'post1')
    letter()
    shot(p,'post2')
    p.get_by_text('Skriv brev',exact=True).first.tap(timeout=3000)
    p.locator('.mail-paper textarea').fill('Vill ni komma på middag på lördag?')
    shot(p,'post3')
    p.get_by_text('Skicka · $1',exact=True).first.tap(timeout=3000)
    wait(300)
    p.get_by_text('Beställ 10 råvaror · $26',exact=True).first.tap(timeout=3000)
    wait(400)
    
    assert js("s.post.length===2&&s.post[0].text.includes('middag')")
    assert js("[...document.querySelectorAll('.mailbox button')].every(b=>b.getBoundingClientRect().right<=innerWidth)")
    p.keyboard.press('Escape')
    wait(250)
    js('actor.career=null;walkUntil(()=>s.post[1].at!==undefined,245)')
    wait(250)
    js("panTo(home.entry.x+2.6,home.front-4.9,1.8)")
    wait(240)
    shot(p,'post4')
    letter()
    p.get_by_text('Hämta post · 1',exact=True).first.tap()
    assert js("walkUntil(()=>s.post[1].opened!==undefined,90)[1]")
    print('PASS tap mailbox at 360×694, write to neighbour, order produce, wait for the real round and collect',flush=True)

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(12000)
        try:
            start(p)
            postal(p)
        finally:
            shot(p,'lastPost')
            browser.close()
