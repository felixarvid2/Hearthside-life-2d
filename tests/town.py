from neighbourhood import book, open_game, load_live, errors, sync_playwright, which
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
 p=open_game(b, True)
 p.set_default_timeout(6000)
 p.get_by_role('button',name='Nytt spel',exact=True).first.tap()
 p.get_by_text('Familjen Berg',exact=True).first.tap()
 load_live(p)
 for key in ['pets','year','shifts','shops','bank','council','city']:
  book(p,key)
  p.wait_for_timeout(120)
  assert p.locator('.hb-content').evaluate('el=>el.scrollWidth-el.clientWidth')==0,key
  if key=='pets':
   p.locator('.hb-content input').first.fill('Luna')
   p.get_by_text('Adoptera · 85',exact=True).tap()
   p.get_by_text('Luna',exact=True).first.wait_for()
  if key=='shops':
   p.locator('.hb-content input').first.fill('Kim')
   p.get_by_text('Öppna · 200',exact=True).tap()
   p.get_by_text('Tillverka 3',exact=True).first.wait_for()
  if key=='city':
   p.locator('.hb-content input').first.fill('Björkvik')
   p.locator('.hb-content').get_by_text('Skapa',exact=True).tap()
   p.locator('.hb-content select').first.select_option(label='Björkvik · 1')
   p.locator('.hb-content').get_by_text('Bygg',exact=True).tap()
   p.get_by_text('Skola',exact=True).first.wait_for()
   p.locator('.hb-content').evaluate('e=>e.scrollTop=0')
  p.screenshot(path='/tmp/page'+key+'.png')
 p.keyboard.press('Escape')
 p.wait_for_timeout(500)
 p.screenshot(path='/tmp/petlive.png')
 assert not errors,errors[:4]
 print('New pages passed')
