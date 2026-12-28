"""Test the Android build's JS file bridge with offline Chromium.

Usage: python tests/android_files.py path/to/Hearthside-Life-3.0.0.apk

The bytes come from the APK. Browser automation stands in for WebView and
the user-controlled system file picker. Native launch is a separate test.
"""

import json
import re
from pathlib import Path
from shutil import which
import sys
import tempfile
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

apk = Path(sys.argv[1])
origin = "https://appassets.androidplatform.net/"
root = Path(__file__).resolve().parents[1]
errors = []
activity = (root / "platform/android/MainActivity.java").read_text()
callback = re.search(r'SAVE_RESULT =\s*"([^"]+)"', activity).group(1)
# evaluateJavascript snippets bypass esbuild. Optional calls are invalid on WebView 74.
assert "?." not in callback and "'%s'" in callback
with ZipFile(apk) as archive:
    assert not archive.testzip()
    assert {"classes.dex", "AndroidManifest.xml", "assets/index.html"} <= set(archive.namelist())
    assert callback.encode() in archive.read("classes.dex"), "APK lacks the tested callback"
    payload = archive.read("assets/index.html")
    assert payload == (root / "Hearthside-Life.html").read_bytes()
    assert payload == (root / "docs/index.html").read_bytes()


def launch(browser):
    context = browser.new_context(
        offline=True, locale="sv-SE", has_touch=True, is_mobile=True,
        viewport={"width": 360, "height": 780},
    )
    page = context.new_page()
    page.set_default_timeout(30000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("download", lambda _: errors.append("Unexpected browser download"))
    page.route(origin, lambda r: r.fulfill(body=payload, content_type="text/html; charset=UTF-8"))
    page.add_init_script("""
        window.files = [];
        window.action = 'saved';
        window.HearthsideAndroid = {
            save(name, value) {
                if (window.action === 'saved') window.files.push({name, value});
                queueMicrotask(() => { /* notify */ });
            }
        };
    """.replace("/* notify */", callback.replace("'%s'", "window.action")))
    page.goto(origin)
    page.wait_for_function("window.hearthside?.ready === true")
    assert not page.evaluate("document.querySelector('link[rel=manifest]')")
    return page


def click(page, label):
    page.get_by_role("button", name=label, exact=True).first.tap()


with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    page = launch(browser)
    click(page, "Nytt spel")
    page.get_by_text("Familjens kvarter", exact=True).tap()
    expect(page.locator(".hb-content")).to_have_attribute("data-page", "quarter")
    page.locator(".hb-pin").first.tap()
    click(page, "Bygg på tomten")
    click(page, "Karta")
    click(page, "Släkt")
    page.locator(".hb-content textarea").fill("Min första sommar vid sjön.")
    click(page, "Skriv i gästboken")
    click(page, "Dela")
    save = "Hämta med familjen"
    for status in ("cancel", "error", "saved"):
        page.evaluate("s => window.action = s", status)
        click(page, save)
        page.wait_for_function("!window.hearthsideSaved")
        if status != "saved":
            assert page.evaluate("window.files.length") == 0
    expect(page.locator(".hb-info")).to_have_text("Filen har sparats.")
    data = page.evaluate("window.files[0]")
    assert data["name"].endswith("-family.json")
    value = json.loads(data["value"])
    assert value["world"]["journal"]["letters"][0]["text"] == "Min första sommar vid sjön."
    click(page, "Hämta utan boende")
    assert page.evaluate("files.length === 2")
    assert "Min första sommar" not in page.evaluate("files[1].value")
    page.locator(".hb-index").tap()
    page.locator('.hb-link[data-page="transfer"]').tap()
    click(page, "Hämta flyttfil")
    assert page.evaluate("files.length === 3 && files[2].name.endsWith('-world.json')")
    file = Path(temp) / data["name"]
    file.write_text(data["value"])
    page.context.close()
    page = launch(browser)
    click(page, "Ladda spel")
    with page.expect_file_chooser() as picker:
        click(page, "Importera en värld")
    picker.value.set_files(file)
    click(page, "Öppna kvarteret")
    page.wait_for_function("hearthside.game.mode() === 'live'")
    assert page.evaluate("hearthside.game.speed() === 0")
    page.locator(".book-btn").tap()
    click(page, "Släkt")
    expect(page.locator(".hb-letter")).to_contain_text("Min första sommar vid sjön.")
    assert not errors, errors
    browser.close()
    print("PASS identical APK payload, offline JS bridge, cancel, error, retry, private/public exports and import")
