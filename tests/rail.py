from neighbourhood import book, open_game, load_live, errors, sync_playwright, which, expect
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'),args=['--no-sandbox'])
    p=open_game(browser,True)
    p.set_default_timeout(6000)
    p.get_by_role('button',name='Nytt spel',exact=True).first.tap()
    p.get_by_text('Familjen Berg',exact=True).first.tap()
    load_live(p)
    p.evaluate("""() => {
        s.settings.autonomy=false
        const id=g.selected(),who=s.people[id]
        who.queue.slice().forEach(x=>g.cancel(id,x.id))
        Object.assign(who.needs,{energy:55,bladder:45,hygiene:25})
        for(const k of ['useToilet','takeShower','sleep']){
          const opts=Object.keys(s.lots[s.activeLotId].objects).flatMap(objectId=>g.options(id,{kind:'object',objectId}))
          const o=opts.find(o=>o.interactionId===k&&o.enabled)
          if(!o||!g.queue(id,o).ok)throw Error(k+JSON.stringify(opts.map(x=>x.interactionId).slice(0,30)))
        }
    }""")
    icons=p.locator('.action-rail button')
    expect(icons).to_have_count(3)
    p.locator('.vitals-toggle').tap()
    for w,h in [(390,844),(844,390),(320,620),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(350)
        p.screenshot(path='/tmp/rail%d.png'%w)
        assert icons.first.evaluate("""b=>{let r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+15,r.y+15))}"""),w
        assert p.locator('.action-rail').inner_text()==''
    icons.nth(1).tap()
    expect(icons).to_have_count(2)
    assert p.evaluate("s.people[g.selected()].queue.map(x=>x.interactionId)")==['useToilet','sleep']
    book(p,'kinship')
    assert not errors,errors
    print('PASS icon queue, pinned needs, remove middle action, Two homes')
    p.keyboard.press('Escape')
    p.locator('.mode-btn[data-mode="buy"]').tap()
    expect(p.locator('.action-rail')).not_to_be_visible()
    p.locator('[aria-controls=bb-buy-search]').tap()
    for title in ['Tågbana','Biljardbord']:
        p.locator('#bb-buy-search input').fill(title)
        target=p.locator('.bb-card').filter(has_text=title).first
        expect(target).to_be_visible()
        target.tap()
        expect(p.locator('.bb-detail-name')).to_have_text(title)
        p.screenshot(path='/tmp/catalog'+title+'.png')
        p.locator('.bb-detail-top button').first.tap()
    assert not errors,errors
    print('PASS both Swedish catalogue entries and preview')
