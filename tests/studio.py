from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page(locale="sv-SE",viewport={'width':1160,'height':750},has_touch=True)
 p.set_default_timeout(4000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://127.0.0.1/**',lambda r:r.fulfill(path=Path('Hearthside-Life.html').resolve()) if r.request.url.endswith('html') else r.abort())
 p.goto("http://127.0.0.1/game.html")
 p.wait_for_function('hearthside.ready')

 p.get_by_text("Nytt spel",exact=True).first.tap()
 p.get_by_text('Skapa ett hushåll',exact=True).first.tap()
 def shot(k):
  p.wait_for_timeout(350)
  p.screenshot(path='/tmp/'+k+'.png')
 def pick(y,x=0):
  p.wait_for_timeout(280)
  l,t,sx,sy,a,b0,c,d,tx,ty,off,lift=map(float,p.locator('.cr-drag').get_attribute('data-pose').split(','))
  if y>31:y=31+(y-31)*(22-lift)/22
  p.touchscreen.tap(l+(x-tx)/a/sx,t+(y+off-ty)/d/sy)
  p.wait_for_timeout(250)
 for w,h in [(1160,750),(360,740),(320,620)]:
  p.set_viewport_size(dict(width=w,height=h))
  p.locator('.cr-pv-views [data-id=front]').tap()
  pick(15)
  p.locator('.cr-step-hair').wait_for()
  assert p.locator('.cr-gallery').first.locator('canvas').evaluate_all('cs=>new Set(cs.map(c=>c.toDataURL())).size')==28
  p.locator('.cr-tile[data-id=bun-top]').tap()
  shot('room'+str(w))
  pick(23)
  p.locator('.cr-step-facebody .cr-gallery').first.wait_for()
  pick(28)
  p.locator('.cr-step-facebody summary').first.wait_for()
  p.locator('.cr-pv-views [data-id=front]').tap()
  for y,k in [(36,'top'),(42,'bottom'),(48,'shoes'),(28,'accessories')]:
   pick(y,6 if y>30 else 13)
   p.locator('[data-layer='+k+']').first.wait_for()
   if k=='bottom':assert p.locator('[data-layer=bottom],[data-layer=full]').count()>0
 assert not errors,errors[:4]
 print('studio OK')
