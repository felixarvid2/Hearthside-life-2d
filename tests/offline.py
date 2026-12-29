"""Launch through a Pages-style subpath, save, then restart offline in a new tab."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass
    def do_GET(self):
        if not self.path.startswith('/Hearthside-life-2d/'):
            return self.send_error(404)
        self.path = self.path[len('/Hearthside-life-2d'):]
        return super().do_GET()

server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(Path("docs").resolve())))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Hearthside-life-2d/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'))
    ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,locale='sv-SE')
    errors=[]
    def launch():
        page=ctx.new_page()
        page.set_default_timeout(12000)
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_function('window.hearthside?.ready===true')
        return page
    page=launch()
    page.wait_for_function('navigator.serviceWorker.controller!==null')
    assert page.evaluate('document.querySelector("link[rel=manifest]").href')==url+'manifest.webmanifest'
    assert page.evaluate("navigator.serviceWorker.controller.scriptURL")==url+'sw.js'
    page.get_by_role('button',name='Offline',exact=True).tap()
    page.get_by_text("Spelet finns sparat offline",exact=False).wait_for()
    assert page.locator('a[download][href*="downloads/Hearthside-Life-"]').count()==0
    page.keyboard.press('Escape')
    page.get_by_role('button',name='Nytt spel',exact=True).tap()
    page.get_by_text('Tre generationer',exact=True).tap()
    page.wait_for_function("hearthside.game.mode()==='live'")
    assert page.evaluate("hearthside.game.saveTo('slot-1','Tre generationer')")['ok']
    page.close()
    ctx.set_offline(True)
    page=launch()
    assert page.evaluate("(async()=> (await (await fetch('./manifest.webmanifest')).json()).icons.length)()")==3
    page.locator('.menu-continue-btn').tap()
    page.wait_for_function("hearthside.game.mode()==='live'")
    page.locator('.book-btn').tap()
    page.locator('.hb-content').get_by_role('button',name='Generationer',exact=True).tap()
    page.get_by_text('1 / 6', exact=True).wait_for()
    page.get_by_text('Delta i en fritidsgrupp efter skolan.',exact=True).tap()
    assert page.locator('.hb-content').get_attribute('data-page')=='afterSchool'
    assert 'Nils' in page.locator('.hb').inner_text()
    assert not errors,errors
    browser.close()
server.shutdown()
print("PASS install shell, cold offline restart, continue Ek, generations and school pages under a subpath")
