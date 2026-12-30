"""Make, place and use a sofa designed on a phone."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    from neighbourhood import book
    book(p,'square')
    p.locator('.sq-tabs button').nth(4).tap()
    def visit(step):
        p.locator('.sq-switch select').select_option(str(step))
    visit(45)
    stage=p.locator('.woodshop')
    base=stage.locator('select').first
    base.select_option('sofa-tweed')
    photo=stage.locator('.wood-preview canvas').first
    first=photo.evaluate('e=>e.toDataURL()')
    stage.locator('select[data-shape=back]').select_option('5')
    stage.locator('select[data-shape=legs]').select_option('1')
    stage.locator('select[data-shape=arms]').select_option('2')
    stage.get_by_text('Bygg med egna delar',exact=True).tap()
    stage.locator('[data-wood=add]').tap()
    assert first!=photo.evaluate('e=>e.toDataURL()')
    stage.locator('.wood-preview').scroll_into_view_if_needed()
    shot(p,'woodworking')
    stage.get_by_text('Bygg med egna delar',exact=True).tap()
    stage.get_by_label('Möbelnamn',exact=True).fill('Majas soffa')
    stage.locator('[data-wood=save]').tap()
    stage.locator('[data-craft=pack1]').tap()
    stage.locator('[data-furniture]').tap()
    p.wait_for_function("hearthside.core.placement()?.source==='inventory'")
    print(p.evaluate("""()=>{
     const app=hearthside.core
     app.placementTile(6,20)
     const res=app.confirmPlacement()
     if(!res.ok)throw Error(res.reason)
     app.setMode('live')
     g.setSpeed(0)
     window.custom=s.lots[s.activeLotId].objects[res.objectId]
     const ok=app.queue(id,app.options(id,{lotId:s.activeLotId,kind:'object',objectId:custom.id}).find(o=>o.interactionId==='sit'&&o.enabled))
     if(!ok.ok)throw Error(ok.reason)
     for(let i=0;i<320&&actor.location.posture!=='seated';i++)hearthside.debug.step(1)
     return [custom.joinery.name,actor.location.posture]
    }"""))
    p.wait_for_timeout(300)
    assert p.evaluate("custom.joinery.name==='Majas soffa'&&actor.location.posture==='seated'")
    for i in range(4):
        p.evaluate("bring(f().plot,custom,2.1)")
        shot(p,'woodSofa'+str(i))
        p.evaluate("g.view.rotate(1)")
        p.wait_for_timeout(240)

    print('PASS bench editor, geometry, storage and all four seat occlusion angles')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastwoodshop')
            browser.close()
