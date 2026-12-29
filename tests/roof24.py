"""Exercise both roof controls against a local build or a Pages URL."""
from neighbourhood import open_game, load_live, click, errors, sync_playwright, which

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    p = open_game(browser, True)
    p.set_viewport_size({'width': 1180, 'height': 865})
    try:
        click(p, 'Nytt spel')
        p.get_by_text('Familjen Berg', exact=True).first.tap()
        load_live(p)
        p.locator('.mode-btn[data-mode="build"]').tap()
        p.wait_for_function("hearthside.game.mode()==='build'")
        p.locator('.bb-build-panel').get_by_text('Tak', exact=True).first.tap()
        p.evaluate("""() => {
            window.lot = () => s.lots[s.activeLotId]
            if (!Object.keys(lot().roofs||{}).length) {
                const spec = g.buildTool().spec
                g.setBuildTool({kind:'roof', shape:'auto', spec})
                g.buildApply({from:{x:0,z:0}})
            }
        }""")
        p.get_by_text('Justera', exact=True).filter(visible=True).first.tap()
        for unit, dx, dy in [('°', 0, -27), ('cm', 45, 0)]:
            control = p.locator('.bb-handle:visible').filter(has_text=unit).first
            old = control.inner_text()
            box = control.bounding_box()
            x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
            p.mouse.move(x, y)
            p.mouse.down()
            p.mouse.move(x + dx, y + dy, steps=6)
            p.mouse.up()
            assert old != control.inner_text()
        assert p.evaluate("Object.values(lot().roofs).some(r => r.pitch === 41 && r.eaves === 30)")
        assert not errors, errors
        print('PASS roof pitch and eaves in build mode')
    finally:
        browser.close()
