#!/usr/bin/env python3
"""Issue #507: execute the exact userscript on an HTTP champ-view fixture."""

import os
import re
import threading
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ARTIFACT = Path(os.environ.get("SLF_TEST_ARTIFACT") or ROOT / "releases/latest.user.js")
FIXTURE = Path(__file__).with_name("fixtures") / "fm2026-champ-view.html"
VIEW = "/champ.php?action=view&id=56627"
TABLE = "table.tourney_table"
HEADER = f"{TABLE} thead th.ct-c-form"
ROWS = f"{TABLE} tbody tr[data-team]"
FORMS = f"{ROWS} > td.ct-form"
OWNED = '[data-slf-form="1"]'
STYLE = "#slf-champ-form-column-style"


def expected_version() -> str:
    match = re.search(r"^//\s*@version\s+(\S+)", ARTIFACT.read_text(encoding="utf-8"), re.M)
    assert match, f"no // @version header in {ARTIFACT}"
    return match.group(1)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path not in ("/champ.php", "/other.php"):
            self.send_error(404)
            return
        payload = FIXTURE.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, _format, *_args):
        pass


@contextmanager
def server():
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as instance:
        thread = threading.Thread(target=instance.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{instance.server_port}"
        finally:
            instance.shutdown()
            thread.join()


def init_script() -> str:
    return """
    (() => {
      const store = new Map();
      window.GM_getValue = (key, fallback = '') => store.has(key) ? store.get(key) : fallback;
      window.GM_setValue = (key, value) => store.set(key, value);
      window.GM_deleteValue = key => store.delete(key);
      window.GM_registerMenuCommand = () => 1;
      window.GM_xmlhttpRequest = request => {
        setTimeout(() => request.onload?.({status:200, statusText:'OK', responseText:'[]'}), 0);
        return {abort(){}};
      };
    })();
    """


@contextmanager
def fixture_page(browser, base_url, route):
    page = browser.new_page(viewport={"width": 1200, "height": 800})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(base_url + "/") else route.abort())
    page.add_init_script(init_script())
    try:
        url = base_url + route
        response = page.goto(url, wait_until="domcontentloaded")
        assert response and response.ok and page.url == url, url
        expect(page.locator(ROWS)).to_have_count(4)
        yield page
        assert not errors, (route, errors)
    finally:
        page.close()


def inject(page, version):
    page.add_script_tag(path=str(ARTIFACT))
    page.wait_for_function("version => window.SLF?.scriptVersion === version", arg=version)


def assert_forms(page, first, second):
    expect(page.locator(HEADER)).to_have_count(1)
    expect(page.locator(f"{HEADER}{OWNED} > .tablesorter-header-inner")).to_have_text("Форма")
    expect(page.locator(f"{TABLE} thead th")).to_have_count(12)
    expect(page.locator(f"{TABLE} thead tr th").last).to_have_attribute("data-slf-form", "1")
    expect(page.locator(FORMS)).to_have_count(4)
    for team, value in (("101", first), ("102", second), ("103", "—"), ("104", "Сайт")):
        row = page.locator(f'{ROWS}[data-team="{team}"]')
        cell = row.locator("td.ct-form")
        expect(cell).to_have_count(1)
        expect(row.locator("td:last-child")).to_have_class("ct-form")
        expect(cell).to_have_text(value)
        if team == "104":
            expect(cell.locator("strong")).to_have_text(value)
            expect(row.locator(f"td.ct-form{OWNED}")).to_have_count(0)
        else:
            expect(row.locator(f"td.ct-form{OWNED}")).to_have_count(1)
            spans = cell.locator("span")
            letters = [] if value == "—" else list(value)
            expect(spans).to_have_count(len(letters))
            for index, letter in enumerate(letters):
                expect(spans.nth(index)).to_have_class(f"slf-form-result slf-form-{letter.lower()}")
                expect(spans.nth(index)).to_have_text(letter)
    clone = page.locator(f"{TABLE} tbody tr.tablesorter-headerRow")
    expect(clone.locator(":scope > *")).to_have_count(11)
    expect(clone.locator(f".ct-form, .ct-c-form, {OWNED}")).to_have_count(0)


def assert_observer_settles(page):
    writes = page.locator(f"{TABLE} tbody").evaluate("""async body => {
      const observer = new MutationObserver(records => { writes += records.length; });
      let writes = 0;
      observer.observe(body, {childList: true, subtree: true, attributes: true, characterData: true});
      // Trigger a real tbody mutation without changing the displayed form.
      body.appendChild(document.createComment('unchanged standings'));
      observer.takeRecords();
      for (let frame = 0; frame < 12; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      observer.disconnect();
      return writes;
    }""")
    assert writes == 0, f"unchanged standings caused {writes} further tbody writes"


def assert_happy_path(browser, base_url, version):
    with fixture_page(browser, base_url, VIEW) as page:
        page.evaluate("window.originalNativeCell = document.querySelector('td.ct-form')")
        inject(page, version)
        assert_forms(page, "DLWWD", "DWLLD")
        expect(page.locator(STYLE)).to_have_count(1)
        assert page.evaluate("() => originalNativeCell === document.querySelector('[data-team=\"104\"] .ct-form')")
        expect(page.locator(HEADER)).to_be_visible()
        expect(page.locator(f"{FORMS}{OWNED}").first).to_be_visible()

        slider = page.locator("#ct_tour")
        slider.press("Home")
        expect(slider).to_have_value("0")
        assert_forms(page, "W", "L")
        for mode in ("home", "all", "home"):
            # Observe the synchronous site redraw before the async repair can run.
            remaining = page.locator(f'[data-ct-mode="{mode}"]').evaluate(
                "(button, selector) => { button.click(); return document.querySelectorAll(selector).length; }",
                f"{FORMS}{OWNED}",
            )
            assert remaining == 0, f"{mode} did not remove the injected cells"
            assert_forms(page, "W", "L")
        slider.press("End")
        expect(slider).to_have_value("5")
        assert_forms(page, "DLWWD", "DWLLD")
        assert_observer_settles(page)

        for direction, order in (("ascending", ["103", "104", "102", "101"]),
                                 ("descending", ["101", "102", "103", "104"])):
            page.locator("#points").click()
            expect(page.locator("#points")).to_have_attribute("aria-sort", direction)
            assert page.locator(ROWS).evaluate_all("rows => rows.map(row => row.dataset.team)") == order
            assert_forms(page, "DLWWD", "DWLLD")

        page.set_viewport_size({"width": 390, "height": 800})
        expect(page.locator(HEADER)).to_be_hidden()
        for cell in page.locator(FORMS).all():
            expect(cell).to_be_hidden()
        expect(page.locator("#points")).to_be_visible()
        table_width, container_width, document_width, viewport_width = page.locator(TABLE).evaluate(
            "table => [table.getBoundingClientRect().width, table.closest('#league').clientWidth, "
            "document.documentElement.scrollWidth, innerWidth]"
        )
        assert 0 < table_width <= container_width + 1 and document_width <= viewport_width, (
            table_width, container_width, document_width, viewport_width
        )
    print(f"[champ-form-column] passed: forms, rebuilds, idle observer, sorting, narrow layout; version={version}")


def assert_unchanged(browser, base_url, version, label, route):
    with fixture_page(browser, base_url, route) as page:
        table = page.locator(TABLE)
        before = table.inner_html()
        table.evaluate("""table => {
          window.tableWrites = 0;
          new MutationObserver(records => { window.tableWrites += records.length; })
            .observe(table, {childList: true, subtree: true, attributes: true, characterData: true});
        }""")
        inject(page, version)
        page.evaluate("async () => { for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame); }")
        assert page.evaluate("window.tableWrites") == 0, f"{label}: standings were rewritten"
        assert table.inner_html() == before, f"{label}: standings markup changed"
        expect(page.locator(OWNED)).to_have_count(0)
        if label == "native-column":
            expect(page.locator(HEADER)).to_have_text("Форма сайта")
            expect(page.locator(FORMS)).to_have_count(4)
        else:
            expect(page.locator(STYLE)).to_have_count(0)
    print(f"[champ-form-column] passed: {label}; version={version}")


def main():
    version = expected_version()
    with server() as base_url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        try:
            assert_happy_path(browser, base_url, version)
            for label, route in (
                ("native-column", VIEW + "&case=native-column"),
                ("wrong-path", VIEW.replace("/champ.php", "/other.php")),
                ("wrong-action", VIEW.replace("action=view", "action=other")),
                ("non-fm2026", VIEW + "&case=legacy"),
                ("missing-config", VIEW + "&case=missing-config"),
            ):
                assert_unchanged(browser, base_url, version, label, route)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
