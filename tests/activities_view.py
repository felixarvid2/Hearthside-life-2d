"""Audit live activity buttons against the book in a two-person save."""
from city_view import start,shot,open_game,sync_playwright,which
from neighbourhood import errors

def exercise(p):
    js=p.evaluate
    wait=p.wait_for_timeout
    def tap(sel):p.locator(sel).first.tap()
    for w,h in [(320,550),(350,760),(412,745),(720,342),(842,388),(988,500),(1120,750),(1366,800)]:
        p.set_viewport_size(dict(width=w,height=h))
        wait(310)
        assert js("""()=>['.book-btn','.phone-btn','.funds-btn','.member.is-selected'].every(sel=>{
           const b=document.querySelector(sel),q=b.getBoundingClientRect()
           return q.x>=0&&q.y>=0&&q.right<=innerWidth&&q.bottom<=innerHeight&&q.width>=32&&q.height>=29&&
             b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))
        })"""),w
        tap('.phone-btn')
        assert js("document.querySelector('.phone-sheet').scrollWidth<=document.querySelector('.phone-sheet').clientWidth")
        shot(p,'phone'+str(w))
        tap('.phone-sheet .modal-header button:last-child')
    p.set_viewport_size(dict(width=340,height=707))
    wait(340)
    tap('.book-btn')
    pages=js("""()=>{
      window.actions=(root)=>[...root.querySelectorAll('button, input, select, textarea')].filter(e=>
          !e.closest('.hb-people,.arc-tabs,.sq-switch,.sq-tabs,.phone-jump'))
          .map(e=>e.tagName+':'+(e.dataset.key||e.type||'')).sort().join(',')
      window.base={}
      const list=[...document.querySelectorAll('.hb-link')].map(b=>b.dataset.page)
      for(const id of list) {
        document.querySelector('.hb-link[data-page="'+id+'"]').click()
        const root=()=>document.querySelector('.hb-content')
        if(id!=='square') {base[id]=actions(root());continue}
        for(let i=0;i<60;i++){
           if(i%10===0)root().querySelectorAll('.sq-tabs button')[Math.floor(i/10)].click()
           const sel=root().querySelector('.sq-switch select')
           sel.value=String(i)
           sel.dispatchEvent(new Event('change'))
           base[i]=actions(root())
        }
      }
      return Object.keys(base)
    }""")
    p.keyboard.press('Escape')
    tap('.phone-btn')
    apps=js('''()=>{
      const issues=[]
      for(const id of [...document.querySelectorAll('.phone-grid button')].map(e=>e.dataset.app)){
         document.querySelector('.phone-grid [data-app="'+id+'"]').click()
         if(!document.querySelector('.phone-op')||document.querySelector('.phone-controls'))issues.push(id)
         document.querySelector('.phone-back').click()
      }
      return issues
    }''')
    assert not apps,apps
    tap('.phone-all')
    missing=js("""keys=>keys.filter(k=>!document.querySelector('.phone-op[data-activity="'+k+'"]'))""",pages)
    assert not missing,missing
    problems=[]
    for i in range(0,len(pages),12):
        data=js("""ids=>ids.map(k=>{
          const live=()=>document.querySelector('.phone-sheet')
          const choice=document.querySelector('.phone-op[data-activity="'+k+'"]')
          if(!choice)return {k,err:'no choice'}
          choice.click()
          const root=live()?.querySelector('.phone-controls')
          if(!root||document.querySelector('.hb.modal'))return {k,err:'wrong interface'}
          const width=root.getBoundingClientRect().right
          const over=[...root.querySelectorAll('button,input,select,textarea,canvas,p,h3')].filter(el=>el.clientWidth&&el.getBoundingClientRect().right>width+5&&!el.closest('.phone-jump')).map(el=>el.className+' '+el.textContent.slice(0,20))
          const check=actions(root)
          const res={k,count:check.split(',').length,before:base[k].split(',').length,equal:base[k]===check,over}
          live().querySelector('.phone-back').click()
          return res
        })""",pages[i:i+12])
        problems.extend(x for x in data if x.get('err') or not x['equal'] or x['over'])
    assert not problems, problems[:15]
    assert not errors,errors[:6]
    print('PASS every live form matches the corresponding book controls on a narrow phone',len(pages))
    tap('.phone-back')
    p.locator('.phone-search input').fill('veterinär')
    tap('[data-activity="19"]')
    shot(p,'phoneVet')
    tap('.phone-top')
    tap('.phone-users button:nth-child(2)')
    tap('[data-app=family]')
    assert not p.locator('[data-activity=cosy]').count()
    p.keyboard.press('Escape')
    tap('.member.is-selected')
    p.keyboard.press('Escape')
    js("()=>{window.fr=Object.values(home.lot.objects).find(o=>o.defId.startsWith('fridge')); bring(home,fr,1.8)}")
    wait(460)
    p.touchscreen.tap(*js('touch(fr)')[:2])
    tap('.ctx-item[data-activity=pantry]')
    assert p.locator('.phone-sheet[data-screen=pantry]').is_visible()
    p.keyboard.press('Escape')
    assert not errors,errors[:8]
    print('PASS handheld and desktop controls, field search, child actor switch and direct fridge actions')
    js('s.clock.minutes=7680')
    tap('.phone-btn')
    tap('.phone-quick[data-activity=contacts]')
    shot(p,'phoneContacts')
    first=p.locator('.call-card:enabled').first
    guest=first.get_attribute('data-guest')
    name=first.locator('b').inner_text()
    p.locator('.call-list input').fill(name)
    assert first.get_attribute('data-guest')==guest
    first.tap()
    assert js("g=>!!s.journal.chapters.jobs.find(j=>j.id===g&&j.key==='village.call')",guest)
    assert js("g=>walkUntil(()=>Object.values(s.passages).some(r=>r.purpose==='visit'&&r.people.includes(g)),25)[1]",guest)
    assert js("g=>walkUntil(()=>s.people[g].location.kind==='lot'&&s.people[g].location.lotId===home.id,60)[1]",guest)
    print('PASS every app opens, phone contact search, call and visitor arrival')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        p.set_default_timeout(10000)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastPhone')
            browser.close()
