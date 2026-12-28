"""Move a world from an older release through the phone and desktop UI in fresh profiles.
Run python tests/transfer.py FILE.json, or omit FILE to create a new family.
"""
import json
from pathlib import Path
from shutil import which
import sys
import tempfile
from playwright.sync_api import sync_playwright,expect

game=Path(__file__).resolve().parents[1]/'Hearthside-Life.html'
old=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else None
errors=[]
url='http://127.0.0.1/Hearthside-Life.html'

def open_game(browser, width, height, locale, path):
    page=browser.new_page(viewport={'width': width, 'height':height},locale=locale,is_mobile=width<900,has_touch=True)
    page.set_default_timeout(12000)
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.route(url,lambda r:r.fulfill(path=game))
    page.goto(url)
    page.wait_for_function('window.hearthside?.ready===true')
    swedish=locale.startswith('sv')
    if path:
        page.get_by_role('button',name='Ladda spel' if swedish else 'Load Game',exact=True).first.tap()
        with page.expect_file_chooser() as picker:
            page.get_by_role('button',name='Importera en värld' if swedish else 'Import a world file',exact=True).first.tap()
        picker.value.set_files(path)
    else:
        page.get_by_role('button',name='Nytt spel',exact=True).first.tap()
        page.get_by_text('Familjen Berg',exact=True).first.tap()
    page.wait_for_function("hearthside.game.mode()==='live'")
    page.evaluate('window.g=hearthside.game;g.setSpeed(0);window.s=g.state()')
    page.locator('.book-btn').tap()
    expect(page.locator('.hb-content')).to_have_attribute('data-page','overview')
    return page

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    mobile=open_game(browser,390,844,'sv-SE',old)
    assert mobile.evaluate('s.journal.routines.length')==0
    mobile.get_by_role('button',name='Morgonrutiner',exact=True).first.tap()
    mobile.get_by_role('button',name='Spara rutin',exact=True).tap()
    mobile.locator('.hb-index').tap()
    mobile.locator('.hb-link[data-page=overview]').tap()
    with mobile.expect_download() as grab:
        mobile.get_by_role('button',name='Hämta sparfil',exact=True).tap()
    dest=Path(tmp)/'world.json'
    grab.value.save_as(dest)
    data=json.loads(dest.read_bytes())['world']
    assert len(data['journal']['routines'])==1
    mobile.close()
    desktop=open_game(browser,1366,768,'en-GB',dest)
    assert data['seed']==desktop.evaluate('s.seed')
    assert desktop.evaluate('s.journal.routines')==data['journal']['routines']
    assert 'Lo' in desktop.locator('.hb-people').inner_text()
    desktop.locator('.hb-link[data-page=routines]').tap()
    assert desktop.locator('.hb-sequence li').count()==3
    assert not errors,errors
    browser.close()
    print('PASS file chooser, phone export, clean desktop import, household and routines')
