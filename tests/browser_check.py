"""Optional Playwright regression checks against local or hosted SecurePass.

Use only synthetic inputs. No traces, password screenshots in reveal mode,
real clipboard writes or third-party requests are needed.
"""
import argparse
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:5000/"
ASSETS = {
    "", "static/mark.svg", "static/shield.svg", "static/css/style.css",
    "static/js/main.js", "static/js/analysis.js", "static/js/words.js",
    "static/js/generator.js",
}
SCREENSHOTS = Path(__file__).resolve().parents[1] / "screenshots"


def check(browser, width, height, screenshots):
    mobile = width < 500
    page = browser.new_page(
        viewport={"width": width, "height": height}, has_touch=mobile,
        reduced_motion="reduce" if width == 320 else "no-preference",
    )
    page.set_default_timeout(15000)
    events, requests = [], []

    def intercept(route):
        request = route.request
        if (request.url not in {URL + path for path in ASSETS}
                or request.method != "GET" or request.post_data is not None):
            events.append("unexpected request")
            route.abort()
        else:
            requests.append(request.url)
            route.continue_()

    page.route("**/*", intercept)
    page.on("console", lambda msg: events.append("console " + msg.type))
    page.on("pageerror", lambda _: events.append("JavaScript error"))
    page.on("websocket", lambda _: events.append("WebSocket"))
    response = page.goto(URL, wait_until="networkidle", timeout=90000)
    assert response.ok and page.url == URL
    assert "connect-src 'none'" in response.headers["content-security-policy"]
    assert page.evaluate("isSecureContext && !!crypto.getRandomValues && !!navigator.clipboard")
    assert len(requests) == len(ASSETS), (width, len(requests), events)
    initial = len(requests)

    def item(key):
        return page.locator("#" + key)

    def click(key):
        control = item(key)
        control.tap() if mobile else control.click()

    def text(key):
        return item(key).inner_text()

    def layout():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width

    def capture(name):
        if not screenshots or width not in (1440, 390):
            return
        SCREENSHOTS.mkdir(exist_ok=True)
        assert page.locator(".field input[type=text]").count() == 0
        page.mouse.move(1, 1)
        page.evaluate("() => Promise.allSettled(document.getAnimations().map(a => a.finished)).then(() => true)")
        page.screenshot(path=SCREENSHOTS / (name + ".png"), full_page=True)

    sample = item("sample")
    assert sample.is_enabled() and text("level") == "Awaiting input"
    if width == 1440:
        capture("main-dashboard")
        page.keyboard.press("Tab")
        assert item("nav-analyzer").evaluate("e => e === document.activeElement")
        page.keyboard.press("Tab")
        page.keyboard.press("Enter")
        assert item("generator").is_visible()
        page.keyboard.press("Tab")
        assert item("password-length").evaluate("e => e === document.activeElement")
        click("nav-analyzer")
        page.keyboard.press("Tab")
        assert sample.evaluate("e => e === document.activeElement")
    if width == 320:
        assert item("arc").evaluate("e => getComputedStyle(e).transitionDuration") == "0s"
    layout()
    sample.press_sequentially("Abc")
    assert text("length") == "3"
    sample.fill("V!xy9876")
    assert item("pattern-warning").is_visible() and not item("warning").is_visible()
    assert "sequence" in text("pattern-warning")
    for fixture, rating, score in [
        ("Password123!", "Very Weak", 12), ("kzN5H", "Weak", 25),
        ("R7q!d3Vb", "Moderate", 45), ("cF4%0hZ@98Dtmk!a", "Very Strong", 89),
        ("L9!g75Dpx8-r", "Strong", 67),
    ]:
        sample.fill(fixture)
        assert text("score") == str(score) and text("level") == rating
        assert item("meter").get_attribute("aria-valuenow") == str(score)
        assert item("arc").get_attribute("stroke-dashoffset") == str(100 - score)
        assert fixture not in page.locator("body").inner_text()
        if rating == "Very Weak":
            assert item("warning").is_visible() and text("common") == "Match"
            assert text("patterns") == "Sequence" and text("dictionary") == "1"
            assert "Replace it" in text("tips")
            sample.blur()
            if width == 1440:
                capture("common-password-warning")
        if rating == "Weak" and width == 1440:
            sample.blur()
            capture("weak-password")
        layout()
    sample.blur()
    assert text("entropy") == "78.8 bits" and page.locator(".met").count() == 4
    assert text("met-count") == "4/5" and not item("pattern-warning").is_visible()
    capture("mobile-analyzer" if mobile else "strong-password")
    click("visibility")
    assert sample.get_attribute("type") == "text"
    assert sample.evaluate("e => !e.dispatchEvent(new Event('dragstart', {cancelable:true}))")
    click("visibility")
    assert sample.get_attribute("type") == "password"
    sample.fill("🔐中Éé٢🔐")
    assert [text(k) for k in ("length", "upper", "lower", "otherLetters", "numbers",
                              "special", "repeated")] == ["6", "1", "1", "1", "1", "2", "1"]
    layout()
    sample.fill('<b id="fixture">example</b>')
    assert not item("fixture").count()
    sample.press("Enter")
    sample.fill("Ax8!" * 5000)
    assert text("length") == "20000" and text("level") == "Very Weak"
    sample.evaluate("""e => { e.value = 'x'.repeat(131073); e.dispatchEvent(new Event('input')) }""")
    assert item("limit-error").is_visible() and not sample.input_value()
    sample.fill("welcome")
    assert not item("limit-error").is_visible()
    click("clear")
    assert not sample.input_value() and text("score") == "0"
    assert text("met-count") == "0/5"
    assert not page.locator(".met").count()
    click("to-generator")
    assert item("generator-title").evaluate("e => e === document.activeElement")
    click("back")
    assert item("nav-analyzer").get_attribute("aria-current") == "page"

    def tooltip(name):
        button = page.locator('[aria-describedby="' + name + '"]')
        # The expanded analysis cards slide into view before the first tap.
        button.evaluate("""el => Promise.allSettled(
            el.closest("section").getAnimations({subtree: true}).map(a => a.finished)
        ).then(() => true)""")
        button.tap() if mobile else button.hover()
        assert item(name).is_visible()
        box = item(name).bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= width
        button.tap() if mobile else page.keyboard.press("Escape")
        assert not item(name).is_visible()

    for name in ("score-help", "entropy-help", "rules-help", "analysis-help"):
        tooltip(name)
    click("open-architecture")
    assert item("architecture").is_visible()
    page.keyboard.press("Escape")
    assert not item("architecture").is_visible()
    click("open-architecture")
    click("close-architecture")
    assert not item("architecture").is_visible()
    sample.fill("R7q!d3Vb")
    click("visibility")
    click("nav-generator")
    assert sample.get_attribute("type") == "password"
    field = item("generated-password")
    assert item("password-length").input_value() == "20"
    assert page.locator("[data-group]:checked").count() == 4
    assert item("copy").is_disabled()
    click("generate")
    assert field.evaluate("e => e.value.length === 20")
    assert item("copy").evaluate("e => e.getBoundingClientRect().bottom <= innerHeight")
    layout()
    capture("mobile-generator" if mobile else "password-generator")
    click("reveal-generated")
    assert field.get_attribute("type") == "text"
    click("regenerate")
    assert field.get_attribute("type") == "password"
    tooltip("generated-entropy-help")
    click("analyze-generated")
    assert text("generated-length") == "20" and text("generated-tips")
    assert field.evaluate("e => !document.body.innerText.includes(e.value) && !e.hasAttribute('value')")
    layout()
    if width == 1440:
        capture("generated-password-analysis")
    tooltip("generated-analysis-help")
    click("analyze-generated")
    assert not item("generated-analysis").is_visible()

    # Replace the clipboard with an isolated equality check. No secret leaves the tab.
    page.evaluate("""() => {
      Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
        writeText: async text => {
          if (!text || text !== document.querySelector('#generated-password').value) throw Error();
          window.copyMatched = true;
        }
      }});
    }""")
    click("copy")
    assert page.evaluate("window.copyMatched") and "Copied" in text("copy-status")
    assert text("copy") == "Copied"
    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw Error() } }")
    click("copy")
    assert "unavailable" in text("copy-status")
    page.evaluate("() => { navigator.clipboard.writeText = () => new Promise(r => window.done = r) }")
    click("copy")
    assert item("copy").is_disabled()
    click("regenerate")
    page.evaluate("window.done()")
    assert text("copy-status") == ""
    page.evaluate("() => { Object.defineProperty(navigator, 'clipboard', {value:undefined}) }")
    click("copy")
    assert "unavailable" in text("copy-status")
    click("clear-generated")
    assert field.evaluate("e => !e.value") and item("copy").is_disabled()

    for key, length in (("Home", 8), ("End", 128)):
        item("password-length").press(key)
        assert field.evaluate("e => !e.value")
        click("generate")
        assert field.evaluate("(e,n) => e.value.length === n", length)
    click("exclude-ambiguous")
    assert item("exclude-ambiguous").is_checked()
    group = page.locator("[data-group]").first
    for expected in [False, True]:
        group.tap() if mobile else group.click()
        assert group.is_checked() == expected
    assert page.evaluate(r"""() => {
      const field = document.querySelector('#generated-password');
      const generate = document.querySelector('#generate');
      const boxes = [...document.querySelectorAll('[data-group]')];
      const groups = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/];
      for (let mask=0; mask<16; mask++) {
        boxes.forEach((box,i) => { if(box.checked !== Boolean(mask & (1<<i))) box.click() });
        if (!mask) {
          if (!generate.disabled || document.querySelector('#config-error').hidden) return false;
          continue;
        }
        generate.click();
        if (field.value.length !== 128 || /[0Oo1IiLl|]/.test(field.value)) return false;
        if (groups.some((test,i) => test.test(field.value) !== boxes[i].checked)) return false;
      }
      return true;
    }""")
    page.evaluate("() => { crypto.getRandomValues = () => { throw Error() } }")
    click("regenerate")
    assert item("config-error").is_visible() and field.evaluate("e => !e.value")
    page.evaluate("delete crypto.getRandomValues")
    click("generate")
    click("reveal-generated")
    click("back")
    assert field.get_attribute("type") == "password" and text("score") == "45"
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))")
    assert not sample.input_value() and field.evaluate("e => !e.value")
    assert not page.context.cookies()
    assert page.evaluate("localStorage.length + sessionStorage.length") == 0
    assert not events and len(requests) == initial, (events, len(requests))
    print(f"{width}x{height} passed, {initial} same-origin loads, zero further requests", flush=True)
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default=URL, help="Local address or HTTPS Render service URL")
    parser.add_argument("--screenshots", action="store_true", help="Refresh masked README screenshots")
    args = parser.parse_args()
    if args.url != URL and not re.fullmatch(r"https://[a-z0-9][a-z0-9-]*\.onrender\.com/?", args.url):
        parser.error("Use the local default or an HTTPS Render service URL.")
    URL = args.url.rstrip("/") + "/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, args=["--disable-lcd-text", "--disable-logging"])
        try:
            for size in [(1440, 940), (390, 844), (1920, 1080), (1366, 768),
                         (800, 1024), (768, 1024), (360, 800), (320, 640)]:
                check(browser, *size, args.screenshots)
        finally:
            browser.close()
