"""Launch through a Pages-style subpath, save, then restart offline in a new tab."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import json
import sys
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

# Optional prior Pages tree to exercise a real service worker and IndexedDB upgrade.
prior = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else None
current = Path("docs").resolve()
version = json.loads(Path("package.json").read_text())["version"]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass
    def do_GET(self):
        if not self.path.startswith('/Hearthside-life-2d/'):
            return self.send_error(404)
        self.path = self.path[len('/Hearthside-life-2d'):]
        self.directory=str(prior or current)
        # Worktrees checked out after a build have newer mtimes than the release.
        # Emulate Pages invalidating the old ETag when the deployed files change.
        if self.headers.get("If-Modified-Since"): del self.headers["If-Modified-Since"]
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
    snapshot='''()=>{const g=hearthside.game;g.setSpeed(0)
        const s=g.state(),h=s.households[s.activeHouseholdId],l=s.lots[h.homeLotId]
        return [s.seed,h.funds,h.memberIds.map(id=>[id,s.people[id].firstName]),Object.keys(l.objects).sort()]}'''
    before=page.evaluate(snapshot)
    assert page.evaluate("hearthside.game.saveTo('slot-1','Tre generationer')")['ok']
    if prior:
        old=page.title()
        previous=page.evaluate("caches.keys()")
        prior=None
        page.close()
        page=launch()
        assert old!=page.title() and version in page.title(),(old,page.title(),version)
        # The game registers the worker on load. Let the browser complete that update.
        for _ in range(500):
            keys=page.evaluate("caches.keys()")
            if len(keys)==1 and keys[0] not in previous: break
            page.wait_for_timeout(200)
        else: raise AssertionError((keys, previous))
        cached=page.evaluate('''async()=> (await (await caches.match('./index.html')).text()).split('<title>')[1].split('</title>')[0]''')
        assert version in cached,cached
        print('PASS service worker update',old,'→',cached)
    page.close()
    ctx.set_offline(True)
    page=launch()
    assert version in page.title(),page.title()
    assert page.evaluate("(async()=> (await (await fetch('./manifest.webmanifest')).json()).icons.length)()")==3
    page.locator('.menu-continue-btn').tap()
    page.wait_for_function("hearthside.game.mode()==='live'")
    assert before==page.evaluate(snapshot)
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
