"""Roundtrip a private world including phone-only favourites and merge the library on its own.

python tests/devices.py [path-to-installed-game.html]
"""
from pathlib import Path
import tempfile
import sys
import json
from shutil import which
from playwright.sync_api import sync_playwright,expect

game = Path(__file__).resolve().parents[1] / 'Hearthside-Life.html'
desktop = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else game
errors=[]
url='http://127.0.0.1/Hearthside-Life.html'

def open_game(browser,phone):
    page=browser.new_page(viewport={'width':390,'height':844} if phone else {'width':1366,'height':768},is_mobile=phone,has_touch=True,locale='sv-SE' if phone else 'en-GB')
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_default_timeout(22000)
    if phone:
        page.route(url,lambda r:r.fulfill(path=game))
        page.goto(url)
    else:
        page.context.set_offline(True)
        # The managed Chromium profile blocks file://. Serve the extracted bytes
        # only to this browser, with network access offline throughout.
        pc_url='http://127.0.0.1/offline/Hearthside-Life.html'
        page.route(pc_url,lambda r:r.fulfill(path=desktop))
        page.goto(pc_url)
    page.wait_for_function('window.hearthside?.ready===true')
    return page

def tap(page,name):
    page.get_by_role('button',name=name,exact=True).first.tap()

def live(page):
    page.wait_for_function("hearthside.game.mode()==='live'")
    page.evaluate("window.g=hearthside.game;g.setSpeed(0);window.s=g.state();window.p=s.people[g.selected()]")

def chapter(page,id):
    if not page.locator('.hb.modal').count():page.locator('.book-btn').tap()
    if not page.locator('.hb-nav').is_visible():page.locator('.hb-index').tap()
    page.locator('.hb-link[data-page="'+id+'"]').tap()
    expect(page.locator('.hb-content')).to_have_attribute('data-page',id)

def download(page,name,path):
    with page.expect_download() as grab:tap(page,name)
    grab.value.save_as(path)
    return json.loads(path.read_text())

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=which('chromium'))
    mobile=open_game(br,True)
    tap(mobile,'Nytt spel')
    mobile.get_by_text('Familjen Berg',exact=True).tap()
    live(mobile)
    mobile.evaluate("""()=>{
      localStorage.setItem('hearthside-pixel.looks.v1', JSON.stringify([{name:'Morning',hair:p.appearance.hair,category:'everyday',outfit:p.outfits.outfits.everyday[0]}]));
      localStorage.setItem('hearthside-pixel.room-styles.v1', JSON.stringify([{name:'Valvet',style:{height:1.2,wall:null,floor:null,doorDef:'',doorSide:'n',windowDef:'',windowSide:'s'}}]));
      const r=g.manage({kind:'savePalette',scheme:{name:'Lupin',wall:'#6151c8',floor:'#f2bb82',detail:'#ffffff',body:'#bc739d',wallPattern:'stripe',floorPattern:'wood'}});
      if(!r.ok)throw Error(r.reason);
    }""")
    chapter(mobile,'district')
    tap(mobile,'Skapa kvarter')
    tap(mobile,'Bygg på tomten')
    tap(mobile,'Spara mitt hus')
    chapter(mobile,'transfer')
    expect(mobile.locator('.hb-content')).to_contain_text('1 favoritlooks')
    private=Path(tmp)/'private.json'
    public=Path(tmp)/'library.json'
    data=download(mobile,'Hämta flyttfil',private)
    assert len(data['creatorShelves']['styles'])==len(data['creatorShelves']['looks'])==1
    assert len(data['world']['journal']['districts'])==1
    assert list(download(mobile,'Hämta byggbibliotek',public).keys())==['format','version','designs','palettes']
    mobile.close()
    pc=open_game(br,False)
    tap(pc,'Load Game')
    with pc.expect_file_chooser() as picker:tap(pc,'Import a world file')
    picker.value.set_files(private)
    tap(pc,'Add favourites')
    live(pc)
    assert pc.evaluate("""s.journal.palettes[0].name==='Lupin'&&s.journal.districts[0].plots[0]&&s.journal.designs.length===1""")
    assert pc.evaluate("JSON.parse(localStorage.getItem('hearthside-pixel.looks.v1'))[0].name")== 'Morning'
    assert pc.evaluate("JSON.parse(localStorage.getItem('hearthside-pixel.room-styles.v1'))[0].name")== 'Valvet'
    pc.close()
    other=open_game(br,False)
    tap(other,'Quick Play')
    live(other)
    chapter(other,'transfer')
    def send():
        with other.expect_file_chooser() as picker:tap(other,'Open design library')
        picker.value.set_files(public)
    send()
    tap(other,'Add to library')
    assert other.evaluate("s.journal.designs.length===1&&s.journal.palettes.length===1&&!s.journal.districts.length")
    assert not other.evaluate("localStorage.getItem('hearthside-pixel.looks.v1')")
    send()
    expect(other.locator('.hb-content')).to_contain_text('2 duplicates')
    assert not errors,errors
    print('PASS mobile private world and independent library imported into offline desktop games')
    br.close()
