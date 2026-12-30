"""Review and replace missing furniture in a new revision of a shared room"""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    from neighbourhood import book
    book(p,'square')
    p.locator('.sq-tabs button').nth(4).tap()
    def visit(step):
        p.locator('.sq-switch select').select_option(str(step))
    import json
    visit(43)
    p.set_viewport_size(dict(width=320,height=670))
    def button(name):
        return p.get_by_role('button',name=name,exact=True)
    p.get_by_label('Sök i galleriet',exact=True).fill('kök middag')
    item=p.locator('.market-card').first
    item.scroll_into_view_if_needed()
    shot(p,'cinnamon')
    assert 'Kanelbullen' in item.inner_text()
    item.get_by_role('button',name='Spara offline',exact=True).tap()
    button('Visa min samling').tap()
    p.get_by_label('Sök i samling',exact=True).wait_for()
    fav=button('Favorit')
    fav.tap()
    button('Avmarkera').wait_for()
    p.get_by_label('Ta med i fil',exact=True).check()
    with p.expect_download() as downloaded:
        p.get_by_role('button',name='Exportera markerade · 1',exact=True).tap()
    shelf=json.loads(downloaded.value.path().read_bytes())
    assert len(shelf['items'])==1
    old=shelf['items'][0]
    design=json.loads(old['data'])
    for part in design['plan']['objects']+design['requirements']:
        for k in ('defId','id'):
            if part.get(k)=='chair-dining-oak':
                part[k]='chair-lost-vintage'
    new=dict(old,edition=2,data=json.dumps(design))
    shelf['items'].append(new)
    p.route('https://api.github.com/repos/felixarvid2/Hearthside-life-2d/issues?**',lambda route:route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json=[dict(number=2026,user={'login':'Vilda'},labels=[{'name':'gallery'}],body='HEARTHSIDE-FILE\n'+json.dumps(shelf),state='open')]))
    button('Läs granskade bidrag från GitHub').tap()
    p.get_by_text('✓ GitHub · 2',exact=True).wait_for(timeout=7000)
    item.locator('select').first.wait_for(timeout=4000)
    p.get_by_label('Sök i galleriet',exact=True).fill('Vilda')
    assert item.get_attribute('data-issue')=='2'
    item.get_by_role('button',name='Granska',exact=True).tap()
    replace=p.locator('[data-replace=chair-lost-vintage]')
    replace.select_option('chair-dining-oak')
    assert replace.input_value()=='chair-dining-oak'
    replace.scroll_into_view_if_needed()
    shot(p,'edition')
    item.locator('.hb-routes summary').tap()
    item.locator('.hb-routes canvas').first.scroll_into_view_if_needed()
    shot(p,'galleryWalk')
    assert item.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    item.locator('select').first.select_option('1')
    assert not replace.count()
    assert item.get_attribute('data-issue')=='1'
    button('Hämta').first.tap()
    p.wait_for_function("s.journal.designs.some(d=>d.name==='Kanelbullen')")
    print('PASS touch gallery, favorites, export, reviewed revisions, replacement and walkability at 320px')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastgallery')
            browser.close()
