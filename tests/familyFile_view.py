"""Select, rename and export a family on the smallest phone, then move them to their own house."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    from neighbourhood import book
    book(p,'square')
    p.locator('.sq-tabs button').nth(4).tap()
    def visit(step):
        p.locator('.sq-switch select').select_option(str(step))
    import json
    visit(44)
    p.set_viewport_size(dict(width=320,height=660))
    scope=p.locator('.family-export')
    def act(name):
        scope.get_by_role('button',name=name,exact=True).tap()
    act('Byt till påhittade namn')
    scope.get_by_label('Hushållets namn',exact=True).fill('Nyrud')
    scope.get_by_label('Förnamn',exact=True).first.fill('Yrsa')
    scope.locator('.hb-check input').first.uncheck()
    assert scope.get_by_role('button',name='Exportera hushåll',exact=True).is_disabled()
    scope.locator('.hb-check input').first.check()
    scope.locator('.family-proof').scroll_into_view_if_needed()
    shot(p,'fileNyrud')
    def fits():
        return scope.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    assert fits()
    assert scope.locator('.family-proof img').count()==2
    with p.expect_download() as downloaded:
        act('Exportera hushåll')
    template=downloaded.value.path().read_bytes()
    d=json.loads(template)
    assert d['household']['name']=='Nyrud'
    assert d['household']['members'][0]['firstName']=='Yrsa'
    assert d['household']['members'][1]['firstName']!='Liv'
    assert p.evaluate('actor.firstName')=='Lo'
    scope.locator('input[type=file]').set_input_files({'name':'test.json','mimeType':'application/json','buffer':template})
    scope.locator('.family-settle').wait_for()
    scope.locator('.family-settle select').select_option('new.house')
    scope.locator('.family-settle').scroll_into_view_if_needed()
    shot(p,'fileSettle')
    assert fits()
    act('Flytta in')
    p.wait_for_function("Object.values(s.households).some(h=>h.name==='Nyrud'&&h.memberIds.length===2)")
    assert p.evaluate("house().name==='Berg'")
    print('PASS selected family, aliases, preview, export, fresh move and new address on 320px')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastfamilyFile')
            browser.close()
