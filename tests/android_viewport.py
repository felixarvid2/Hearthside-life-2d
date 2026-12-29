"""Exercise browser chrome discrepancies on Android-sized Chromium pages.

Pass the deployed URL to test Pages. No Samsung device is needed to reproduce
the metrics mismatch, but these tests do not emulate the Samsung engine.
"""
from pathlib import Path
from shutil import which
import sys
from playwright.sync_api import sync_playwright, expect
from neighbourhood import click, load_live

ROOT = Path(__file__).resolve().parents[1]
OUT = Path('/tmp/v1511')
OUT.mkdir(exist_ok=True)
URL = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1/Hearthside-Life.html'


def phone(browser, brand, height, reported, installed=False):
    ua = ('Mozilla/5.0 (Linux; Android 15; Mobile) AppleWebKit/537.36 '
          + brand + ' Chrome/134.0.0.0 Mobile Safari/537.36')
    p = browser.new_page(viewport=dict(width=360,height=height), screen=dict(width=360,height=780),
                         locale='sv-SE', has_touch=True, is_mobile=True, user_agent=ua)
    p.set_default_timeout(10000)
    if len(sys.argv)==1:
        p.route(URL, lambda r:r.fulfill(path=ROOT/'Hearthside-Life.html'))
    p.add_init_script('''(() => {
        window.reported = %d
        Object.defineProperty(window.visualViewport,'height',{get:()=>window.reported})
        window.metrics = (h,event='resize')=>{
            window.reported=h
            visualViewport.dispatchEvent(new Event(event))
        }
        if (%s) {
            const original=matchMedia.bind(window)
            window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true,addEventListener(){}}:original(q)
        }
    })()''' % (reported, 'true' if installed else 'false'))
    p.goto(URL)
    p.wait_for_function('window.hearthside?.ready === true')
    click(p,'Nytt spel')
    p.get_by_text('Familjen Berg',exact=True).first.tap()
    load_live(p)
    p.locator('.vitals-toggle').tap()
    expect(p.locator('.vitals-bars')).to_be_visible()
    return p


def check(p, height, label, exact=True):
    p.wait_for_timeout(350)
    result = p.evaluate('''() => {
        const rect=s=>document.querySelector(s).getBoundingClientRect()
        const bar=rect('.hud-bottom'), dock=rect('.camera-dock')
        return [rect('#app').height,rect('#game-canvas').height,
                bar.bottom,bar.top,dock.bottom,rect('.vitals-bars').bottom]
    }''')
    h, canvas, bottom, top, dock, meters=result
    assert h==canvas and bottom<=height and meters<=dock<=top, (label, height, result)
    assert height-(8 if exact else 20)<=bottom,(label, height, result)
    assert p.evaluate('''() => [...document.querySelectorAll('.hud-bottom button,.camera-dock button')]
         .filter(b=>b.offsetWidth).every(b=>{
           const r=b.getBoundingClientRect()
           return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
         })'''), label
    print('PASS',label,result,flush=True)


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=phone(browser,'SamsungBrowser/28.0',638,780)
    check(p,638,'Samsung oversized visual viewport')
    p.screenshot(path=OUT/'samsung.png')
    p.locator('.camera-toggle').tap()
    expect(p.locator('#camera-tools')).to_be_visible()
    p.locator('.camera-toggle').tap()
    p.locator('.mode-btn[data-mode="buy"]').tap()
    p.wait_for_timeout(350)
    assert p.locator('.hud-bottom').bounding_box()['y']<638
    p.locator('.mode-btn[data-mode="live"]').tap()
    # Retracting browser bars changes the viewport, keeping the display size fixed.
    cdp = p.context.new_cdp_session(p)
    cdp.send('Emulation.setDeviceMetricsOverride', dict(width=360,height=720,
             screenWidth=360,screenHeight=780,mobile=True,deviceScaleFactor=1))
    # Simulate svh remaining small even after the address bar retracts.
    p.add_style_tag(content='body > [style*="100svh"] { height: 638px !important; }')
    p.evaluate('metrics(720)')
    check(p,720,'Collapsed toolbar')
    p.evaluate('metrics(616,"scroll")')
    check(p,616,'Toolbar restored, only visual viewport shrank')
    p.evaluate('metrics(0)')
    check(p,720,'Temporary zero visual height')
    p.evaluate('metrics(640)')
    p.locator('.book-btn').tap()
    expect(p.locator('.hb.modal')).to_be_visible()
    p.wait_for_timeout(250)
    assert p.locator('.hb.modal').evaluate('e=>e.getBoundingClientRect().bottom<=640')
    p.close()

    p=phone(browser,'Vivaldi/7.5',584,584)
    check(p,584,'Vivaldi unchanged')
    p.screenshot(path=OUT/'vivaldi.png')
    p.close()
    p=phone(browser,'SamsungBrowser/28.0',780,780)
    check(p,638,'Samsung tab reporting entire screen',exact=False)
    p.add_style_tag(content='body > [style*="100svh"] { height: 620px !important; }')
    check(p,620,'Only the small CSS viewport changes')
    p.close()
    p=phone(browser,'SamsungBrowser/28.0',780,780,True)
    check(p,780,'Standalone keeps full height')
    browser.close()
