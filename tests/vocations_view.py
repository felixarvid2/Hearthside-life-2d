"""Custom assignments, branching, reusable content and rules from the editor on a phone."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    from neighbourhood import book
    book(p,'square')
    p.locator('.sq-tabs button').nth(4).tap()
    def visit(step):
        p.locator('.sq-switch select').select_option(str(step))
    visit(46)
    p.set_viewport_size(dict(width=320,height=660))
    pane=p.locator('.addon-panel')
    p.set_default_timeout(6000)
    find=lambda name:pane.locator('label.hb-field').filter(has=p.get_by_text(name,exact=True)).locator('select,input')
    find('Namn').fill('Lostjärnan')
    find('Anställning').select_option('part')
    find('Passet börjar').fill('1615')
    find('Minuter').fill('120')
    find('Lön per pass').fill('124')
    assert pane.locator('.addon-week input:checked').count()==5
    pane.locator('.addon-week input').nth(6).check()
    find('Uppgift 1').select_option('2')
    pane.get_by_text('Lägg till ett pass').tap()
    find('Uppgift 2').select_option('7')
    find('Färdighet').select_option('logic')
    pane.locator('.addon-week').scroll_into_view_if_needed()
    shot(p,'contract')
    assert p.locator('.hb-content').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    pane.get_by_text('Skapa tillägg').tap()
    get=lambda i=1:p.evaluate("i=>JSON.parse(s.journal.square.books[s.activeHouseholdId].t['pack'+i])",i)
    item=get()
    assert item['name']=='Lostjärnan' and item['days']=='012346' and item['hour']==16
    assert item['career']['minute']==15 and item['career']['duties']==[2,7]
    find('Ny version av').select_option('pack1')
    assert find('Uppgift 2').input_value()=='7'
    find('Lön per pass').fill('147')
    pane.get_by_text('Skapa tillägg').tap()
    assert get()['career']['pay']==147 and get()['revision']==2
    visit(47)
    find('Typ').select_option('social')
    find('Namn').fill('Rimstuga')
    find('Sällskap').select_option('family')
    find('Aktivitet').select_option('music')
    find('Ja-svar').fill('Å vad kul!')
    pane.get_by_text('Skapa tillägg').tap()
    assert get(2)['moment']['role']=='family'
    visit(45)
    find('Namn').fill('Morgonkram')
    find('Utlösare').select_option('meal')
    find('Behov').select_option('social')
    pane.get_by_text('Skapa tillägg').tap()
    assert get(3)['moment']['need']=='social'
    visit(48)
    assert p.locator('.hb-content').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    print('PASS 320px custom career, exact 24h time, revising a package and creating social and event rules')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastvocations')
            browser.close()
