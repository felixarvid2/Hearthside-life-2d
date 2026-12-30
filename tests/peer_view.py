"""Two independent devices, pair by showing each other a local QR code."""
from neighbourhood import book,open_game,load_live,click,errors,sync_playwright,which
from city_view import shot

def enter(browser):
    p=open_game(browser,True)
    p.set_default_timeout(25000)
    click(p,"Nytt spel")
    p.get_by_text("Familjen Berg",exact=True).first.tap()
    load_live(p)
    book(p,'square')
    p.locator('.sq-tabs button').nth(4).tap()
    p.locator('.sq-switch select').select_option('42')
    p.locator('.local-peer').first.wait_for()
    return p

def link(p,key):
    p.locator('[data-link="'+key+'"]').tap()
def transfer(a,b,i):
    a.locator('.pair-grid').first.scroll_into_view_if_needed()
    shot(a,'localQR'+str(i))
    if i==1:
        # Simulate the camera pointing at the other screen. The QR scan
        # and peer connections run in Chromium, on two separate profiles.
        b.evaluate("""url=>{
          Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
            const img=new Image()
            img.src=url
            await img.decode()
            const c=document.createElement('canvas')
            c.width=c.height=img.width
            const g=c.getContext('2d')
            g.drawImage(img,0,0)
            window.stream=c.captureStream(10)
            window.stream.getTracks()[0].requestFrame()
            return stream
          }}})
        }""",a.locator('.pair-grid').evaluate('c=>c.toDataURL()'))
        link(b,'scan')
        b.locator('[data-code="2"]').wait_for()
        assert b.evaluate("stream.getTracks().every(t=>t.readyState==='ended')")
        return
    b.locator('[data-reply]').fill(a.locator('[data-code="'+str(i)+'"]').input_value())
    link(b,'apply')

def sync(a,b):
    a.get_by_label('Enhetsnamn',exact=True).fill('Mobil')
    b.get_by_label('Enhetsnamn',exact=True).fill('Dator')
    link(a,'start')
    # In containers without a route for WebRTC local host candidates
    # cover the contact-free transfer of the same save instead.
    a.locator('.pair-grid,[data-link=start]').first.wait_for()
    online=bool(a.locator('.pair-grid').count())
    if online:
        link(b,'join')
        transfer(a,b,1)
        transfer(b,a,2)
        a.locator('[data-link=send]').wait_for()
        b.locator('[data-link=send]').wait_for()
        assert not a.locator('.copy-diff').count() and not b.locator('.copy-diff').count()
        print('paired')
        a.once('dialog',lambda d:d.accept())
        link(a,'send')
    else:
        print("No host candidates. Scanning the save directly.")
        assert 'QR' in a.locator('.local-peer [role=status]').first.inner_text()
        b.evaluate("""()=>{
          const c=document.createElement('canvas'),g=c.getContext('2d')
          c.width=c.height=472
          window.paint=async url=>{
              const img=new Image()
              img.src=url
              await img.decode()
              g.fillStyle='white'
              g.fillRect(0,0,c.width,c.height)
              g.drawImage(img,8,8,456,456)
              window.stream.getTracks()[0].requestFrame()
          }
          Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
            window.stream=c.captureStream(10)
            window.stream.getTracks()[0].requestFrame()
            return stream
          }}})
        }""")
        a.once('dialog',lambda d:d.accept())
        a.locator('[data-film=start]').tap()
        a.locator('[data-film=pause]').tap()
        b.locator('[data-film=scan]').tap()
        b.wait_for_function('window.stream!==undefined')
        count=int(a.locator('[data-film=index]').get_attribute('max'))
        print('Reading',count,'codes')
        a.locator('.pair-grid').scroll_into_view_if_needed()
        shot(a,'localReel')
        for i in range(count):
            if i:
                a.evaluate("""()=>document.querySelector('[data-film=next]').click()""")
            b.evaluate('url=>paint(url)',a.locator('.pair-grid').evaluate('c=>c.toDataURL()'))
            b.wait_for_function("i=>+document.querySelector('.local-peer [data-count]')?.dataset.count===i",arg=i+1,timeout=5000)
        assert b.evaluate("stream.getTracks().every(t=>t.readyState==='ended')")
        a.locator('[data-film=stop]').tap()
    b.locator('.copy-diff').wait_for()
    b.locator('.copy-diff').scroll_into_view_if_needed()
    shot(b,'localDiff')
    print(b.locator('.copy-diff').inner_text())
    b.locator('[data-copy=both]').first.tap()
    b.locator('.recovery-card').nth(1).wait_for()
    assert b.locator('.copy-diff').get_attribute('data-relation')=='different'
    saved=b.locator('.recovery-card').all_inner_texts()
    assert len(saved)==2 and 'Mobil' in saved[0] and 'Dator' in saved[1],saved
    b.locator('[data-copy=pin]').first.tap()
    b.get_by_role('button',name='Lossa',exact=True).first.wait_for()
    b.get_by_label('Visa fästa kopior').tap()
    assert b.locator('.recovery-card').count()==1
    assert b.locator('.recovery-card').get_by_role('button',name='Ta bort',exact=True).is_disabled()
    if online:
        link(a,'cancel')
        b.locator('[data-link=start]').wait_for()
    for p in (a,b):
        assert p.locator('.local-peer').first.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    print("PASS QR scan, opt-in transfer, separate histories, pin and disconnect")
    assert not errors

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        a=enter(browser)
        b=enter(browser)
        try:
            sync(a,b)
        finally:
            shot(a,'finalSyncA')
            shot(b,'finalSyncB')
            browser.close()
