#!/usr/bin/env python3

import json
import threading
import time
from contextlib import contextmanager
from email.utils import formatdate
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import Browser, Page, sync_playwright
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

ROOT = Path.cwd()
ARTIFACT = ROOT / "releases" / "latest.user.js"
VERSION_MANIFEST = json.loads((ROOT / "data" / "version.json").read_text(encoding="utf-8"))
EXPECTED_VERSION = VERSION_MANIFEST["scriptVersion"]
CURRENT_PRESET_NO_OP = (
    "Локальная оценка ситуации «Взлом автобуса»: "
    "модель согласна с текущим пресетом — менять нечего."
)
P05_POPULATION_VERSION = "slf_tactical_lab_561_p05"
P04_POPULATION_VERSION = "slf_tactical_lab_561_p04"
FIXTURES = ROOT / "tests" / "browser" / "fixtures"
ARTIFACTS = ROOT / "tests" / "browser" / "artifacts"

ROUTES = {
    "owned": FIXTURES / "owned-live-match.html",
    "foreign": FIXTURES / "foreign-live-match.html",
    "finished": FIXTURES / "finished-match.html",
    "finished-g3": FIXTURES / "finished-match-g3.html",
    "finished-g3-pending": FIXTURES / "finished-match-g3-pending.html",
    "incomplete": FIXTURES / "incomplete-match.html",
    "tactic": FIXTURES / "team-tactic.html",
    "transfer": FIXTURES / "transfer-page.html",
    "fm2026": FIXTURES / "fm2026-owned-live-match.html",
}


class FixtureHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        query = parse_qs(parsed.query)

        # #483: pre-LLM refresh fetches get_stat_desktop JSON (same-origin).
        # Serve a minimal valid observation for owned-live fixtures so the
        # existing LLM assertions keep their meaning after the refresh preflight.
        if parsed.path == "/ajax/game4.php":
            action = (query.get("action") or [None])[0]
            game_id = str((query.get("game_id") or [""])[0])
            if action != "get_stat_desktop":
                self.send_error(404)
                return
            # Team ids must match the served fixture: the fresh observation now
            # reaches SnapshotEngine.build(fresh), so a foreign match must stay
            # foreign (no my-team id) or the LLM preflight would emit snapshot
            # telemetry, which assert_foreign_live forbids.
            if game_id == "e2e-foreign":
                home_id, away_id = 11111, 22222
                home_stats = {
                    "goals": 1, "pos": 50, "shots": 4, "ontarget": 2, "xG": 0.60,
                    "1": 120, "2": 0, "-1": 18, "-2": 0, "ttx": 160, "defective": 11,
                    "def_height": 2, "press_height": 2, "-7": 3, "14": 1, "-10": 0,
                    "16": 0, "ind3": 8,
                }
                away_stats = {
                    "goals": 0, "pos": 50, "shots": 4, "ontarget": 2, "xG": 0.52,
                    "1": 120, "2": 0, "-1": 19, "-2": 0, "ttx": 160, "defective": 12,
                    "def_height": 2, "press_height": 2, "-7": 4, "14": 1, "-10": 0,
                    "16": 0, "ind3": 8,
                }
                comments = ["20' Alpha FC атакует", "18' Удар в створ"]
            else:
                # e2e-owned default: stats mirror owned-live-match.html so the
                # rule/canon decisions stay stable.
                home_id, away_id = 23698, 99999
                home_stats = {
                    "goals": 1, "pos": 54, "shots": 7, "ontarget": 4, "xG": 1.10,
                    "1": 180, "2": 0, "-1": 21, "-2": 0, "ttx": 220, "defective": 10,
                    "def_height": 2, "press_height": 3, "-7": 3, "14": 2, "-10": 1,
                    "16": 0, "ind3": 12,
                }
                away_stats = {
                    "goals": 0, "pos": 46, "shots": 4, "ontarget": 2, "xG": 0.55,
                    "1": 150, "2": 0, "-1": 25, "-2": 0, "ttx": 205, "defective": 13,
                    "def_height": 2, "press_height": 2, "-7": 4, "14": 1, "-10": 0,
                    "16": 0, "ind3": 10,
                }
                comments = ["20' Луч продолжает атаку", "18' Удар в створ"]
            payload_obj = {
                "status": 1,
                "finish": False,
                "halftime": False,
                "minute": "20",
                "live": [{"id": game_id or "e2e-owned", "team_1": home_id, "team_2": away_id}],
                "t": {str(home_id): home_stats, str(away_id): away_stats},
                "game_comments": comments,
                "events": [],
            }
            payload = json.dumps(payload_obj, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload)
            return

        if parsed.path == "/game.php":
            fixture_name = query.get("fixture", ["owned"])[0]
        elif parsed.path == "/team4.php":
            fixture_name = "tactic"
        elif parsed.path == "/transfers.php":
            fixture_name = "transfer"
        else:
            self.send_error(404)
            return

        fixture_path = ROUTES.get(fixture_name)
        if not fixture_path or not fixture_path.is_file():
            self.send_error(404)
            return

        payload = fixture_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, _format, *_args):
        return


@contextmanager
def fixture_server():
    server = ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


def browser_init_script(api_mode: str, advisor_preset: str = "Emery_BalancedBase_v11") -> str:
    # Return a switch recommendation; the bundle decides whether it is actionable.
    advisor_answer = json.dumps({
        "available": True,
        "adviceId": "e2e-advice-123",
        "preset": advisor_preset,
        "presetLabel": {
            "Emery_BalancedBase_v11": "Emery Balanced Base",
            "Guardiola_PositionalSiege_v11": "Guardiola Positional Siege",
        }.get(advisor_preset, "Retired fixture preset"),
        "confidence": "high",
        "reason": "Тестовый совет",
        "model": "test-model",
        "latencyMs": 1234,
    }, ensure_ascii=False)
    return f"""
(() => {{
  'use strict';
  const apiMode = {json.dumps(api_mode)};
  const gmStore = new Map();
  const jqDataStore = new WeakMap();

  window.__slfRequests = [];
  window.__slfMenuCommands = [];
  window.__slfAlerts = [];
  window.__slfUnhandled = [];
  window.unsafeWindow = window;

  window.localStorage.setItem('slf_custom_presets', JSON.stringify({{
    DeZerbi_BaitPress_bal3: {{ style: '3' }},
    DeZerbi_Release_att4: {{ style: '4' }},
    Henta_LeftTrap_att3: {{ style: '4' }},
    Klopp_WideTrap_att4: {{ style: '4' }},
    Mourinho_WeakSide_def3: {{ style: '2' }},
    Pep_StandardControl_bal3: {{ style: '3' }},
    Xabi_BoxMidfield_bal3: {{ style: '3' }},
    'Henta abuse': {{ style: '3', def_line: '1', press_line: '2' }}
  }}));

  window.addEventListener('error', event => {{
    window.__slfUnhandled.push(`error:${{event.message || 'unknown'}}`);
  }});
  window.addEventListener('unhandledrejection', event => {{
    window.__slfUnhandled.push(`rejection:${{String(event.reason?.message || event.reason || 'unknown')}}`);
  }});

  window.GM_getValue = (key, fallback = '') => {{
    if (key === 'slf_api_token') return 'browser-e2e-token';
    return gmStore.has(key) ? gmStore.get(key) : fallback;
  }};
  window.GM_setValue = (key, value) => gmStore.set(key, value);
  window.GM_deleteValue = key => gmStore.delete(key);
  window.GM_registerMenuCommand = (label, callback) => {{
    window.__slfMenuCommands.push({{ label, callbackType: typeof callback }});
    return window.__slfMenuCommands.length;
  }};

  window.GM_xmlhttpRequest = request => {{
    const entry = {{
      method: String(request.method || 'GET').toUpperCase(),
      url: String(request.url || ''),
      data: request.data == null ? null : String(request.data)
    }};
    window.__slfRequests.push(entry);

    setTimeout(() => {{
      if (apiMode === 'offline') {{
        if (typeof request.onerror === 'function') {{
          request.onerror({{ status: 0, statusText: 'offline', responseText: '', finalUrl: entry.url }});
        }}
        return;
      }}

      let responseText = '{{}}';
      if (entry.method === 'GET' && !entry.url.includes('/api/tactics')) responseText = '[]';
      if (entry.url.includes('/api/advisor') && !entry.url.includes('/api/advisor_apply')) responseText = {json.dumps(advisor_answer)};
      if (typeof request.onload === 'function') {{
        request.onload({{
          status: 200,
          statusText: 'OK',
          responseText,
          finalUrl: entry.url
        }});
      }}
    }}, 0);

    return {{ abort() {{}} }};
  }};

  const jq = function(target) {{
    const element = target && target.nodeType ? target : null;
    const api = {{
      on() {{ return this; }}, off() {{ return this; }}, find() {{ return this; }},
      each() {{ return this; }}, first() {{ return this; }}, text() {{ return ''; }},
      val() {{ return ''; }}, attr() {{ return undefined; }},
      data(key, value) {{
        if (!element) return arguments.length > 1 ? this : undefined;
        let store = jqDataStore.get(element);
        if (!store) {{
          store = {{}};
          jqDataStore.set(element, store);
        }}
        if (!Object.prototype.hasOwnProperty.call(store, key) && element.dataset && key in element.dataset) {{
          store[key] = element.dataset[key];
        }}
        if (arguments.length === 1) return store[key];
        store[key] = value;
        return this;
      }},
      append() {{ return this; }}, prepend() {{ return this; }}, remove() {{ return this; }},
      length: element ? 1 : 0
    }};
    return api;
  }};
  jq.ajax = () => Promise.resolve({{}});
  window.$ = window.jQuery = jq;

  window.alert = message => window.__slfAlerts.push(String(message));
  window.prompt = () => null;
}})();
"""


def request_rows(page: Page):
    return page.evaluate("window.__slfRequests.map(item => ({...item}))")


def assert_runtime_version(page: Page):
    page.wait_for_function(
        "expected => window.SLF && window.SLF.scriptVersion === expected",
        arg=EXPECTED_VERSION,
    )
    actual = page.evaluate("window.SLF.scriptVersion")
    assert actual == EXPECTED_VERSION, (actual, EXPECTED_VERSION)


def assert_clean_runtime(page: Page, page_errors):
    page.wait_for_timeout(100)
    unhandled = page.evaluate("window.__slfUnhandled.slice()")
    assert not page_errors, f"uncaught page errors: {page_errors}"
    assert not unhandled, f"unhandled browser events: {unhandled}"


def inject_exact_artifact(page: Page):
    assert ARTIFACT.is_file(), ARTIFACT
    page.add_script_tag(path=str(ARTIFACT))
    assert_runtime_version(page)


def seed_lab_assignment(page: Page, seed: dict):
    """Pin a stored tactical-lab assignment before the artifact mounts.

    The lab preserves any stored assignment on a KNOWN population version
    (current or legacy) byte-identically, so this is exactly what an in-flight
    assignment looks like after a reload. Seeding the arm keeps a case that
    needs a specific arm deterministic instead of depending on the hash draw.
    """
    page.evaluate(
        """seed => {
          const key = `slf_manual_match_state_v2:${seed.gameId}`;
          const envelope = {
            schema: 'slf_manual_match_state_v2',
            gameId: seed.gameId,
            ts: Date.now(),
            tacticalLab: {
              schema: 'slf_tactical_lab_state_v1',
              gameId: seed.gameId,
              populationVersion: seed.populationVersion,
              assignment: {
                assignmentId: `tactical_lab_assignment|${seed.gameId}|${seed.experimentId}`,
                experimentId: seed.experimentId,
                populationVersion: seed.populationVersion,
                genomeFingerprint: null,
                parentExperimentId: null,
                selectionWeightPct: null,
                assignedAt: Date.now()
              },
              activation: null,
              completed: null,
              outbox: [],
              lastError: null
            }
          };
          localStorage.setItem(key, JSON.stringify(envelope));
        }""",
        seed,
    )


# Cases that pin a specific arm. P05 arms are 50/50 over hash32(
# 'slf_tactical_lab_561_p05|<gameId>') % 100; a legacy case seeds P04 so the
# historical resolver is exercised exactly as an in-flight assignment.
LAB_ASSIGNMENT_SEEDS = {
    "fm2026-lab-ready": {
        "gameId": "e2e-fm2026-a",
        "populationVersion": P05_POPULATION_VERSION,
        "experimentId": "EXP-561-P05-0002",  # press_line_challenger
    },
    "hybrid-lab-priority-free-genome-ready": {
        "gameId": "e2e-hybrid-lab",
        "populationVersion": P04_POPULATION_VERSION,
        "experimentId": "EXP-561-P04-0005",  # control_base_a, exact P04 base vector
    },
}


def run_case(browser: Browser, base_url: str, name: str, path: str, api_mode: str, assertions, advisor_preset: str = "Emery_BalancedBase_v11"):
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    context = browser.new_context(locale="ru-RU")
    context.tracing.start(screenshots=True, snapshots=True, sources=True)
    page = context.new_page()
    page_errors = []
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    page.add_init_script(browser_init_script(api_mode, advisor_preset))

    try:
        page.goto(base_url + path, wait_until="domcontentloaded")
        if name == "owned-live":
            page.evaluate("document.querySelector('.score_board').innerHTML = '<div class=\"indarkbig\"><span>1</span><span>0</span></div>'")
        row8_advisor_case = name == "owned-live" or name.startswith("fm2026-compact-")
        if row8_advisor_case:
            seed_applied_emery_preset(page)
        if name == "finished-ambiguous":
            page.evaluate("""() => {
                const extra = document.createElement('span');
                extra.className = 'fm-score';
                extra.textContent = '4-4';
                document.querySelector('.match_content').appendChild(extra);
            }""")
        seed = LAB_ASSIGNMENT_SEEDS.get(name)
        if seed:
            seed_lab_assignment(page, seed)
        inject_exact_artifact(page)
        if row8_advisor_case:
            # The rule engine's signature table has legacy IDs only. Supply
            # the real registry signature so it detects the already-set DOM
            # controls without stubbing the decision or rewriting the payload.
            page.evaluate(
                """([emery, current]) => {
                    const engine = window.SLFCurrentActionHintEngine;
                    engine.TACTIC_SIGNATURES[current] = window.SLFActivePresetRegistry.presets[emery];
                    // The retired fixture id is detectable, not selectable in
                    // the advisor's active registry or request catalog.
                    if (current !== emery) engine.ACTIVE_PRESETS = [current, ...engine.ACTIVE_PRESETS];
                }""",
                [RELEASE_PRESET_ID, RETIRED_PRESET_ID if name == "fm2026-compact-unavailable-current-no-op" else RELEASE_PRESET_ID],
            )
        assertions(page)
        assert_clean_runtime(page, page_errors)
        context.tracing.stop()
        print(f"[browser-e2e] passed: {name}")
    except Exception:
        page.screenshot(path=str(ARTIFACTS / f"{name}.png"), full_page=True)
        context.tracing.stop(path=str(ARTIFACTS / f"{name}.zip"))
        raise
    finally:
        context.close()


def add_tactical_lab_control_fixture_values(page: Page):
    page.evaluate("""
      (() => {
        const ranges = {
          def_line:['1','2','3'], press_line:['1','2','3'],
          def_width:['1','2','3'], press_intense:['1','2','3','4','5'],
          build_type:['1','2','3'], build_temp:['1','2','3'], build_long:['1','2','3'],
          build_fast:['1','2','3'], style:['1','2','3','4','5'],
          pass_risk:['1','2','3','4','5'], dribble:['1','2','3','4','5'],
          cross:['1','2','3'], corner:['1','2'], shot:['1','2','3']
        };
        for (const [name, values] of Object.entries(ranges)) {
          for (const value of values) {
            if (document.querySelector(`input[name="${name}"][value="${value}"]`)) continue;
            const input = document.createElement('input');
            input.type = 'radio'; input.name = name; input.value = value; input.hidden = true;
            document.body.appendChild(input);
          }
        }
        for (const suffix of ['l','c','r']) {
            const name = `priority_${suffix}`;
            if (document.querySelector(`input[name="${name}"]`)) continue;
            const input = document.createElement('input');
            input.type = 'checkbox'; input.name = name; input.value = '1'; input.hidden = true;
            document.body.appendChild(input);
        }
      })();
    """)


# ── issue #375: β priority toggles on the fm2026 mint fixture ────────────────
# The β priority path (tactic-control-engine setPriorityAsync / getCurrentTactic,
# tactic-control-bridge preflight, tactical-lab controlsAvailable) engages only
# when the old-design priority checkboxes are ABSENT — the fixture mirrors the
# live dark design (aria-pressed dirs toggles). add_tactical_lab_control_fixture
# _values() would re-add those checkboxes and silently pin the page to the
# legacy path, so these cases use this radios-only variant of the value grid.
TACTIC_RADIO_RANGES = {
    "def_line": ["1", "2", "3"], "press_line": ["1", "2", "3"],
    "def_width": ["1", "2", "3"], "press_intense": ["1", "2", "3", "4", "5"],
    "build_type": ["1", "2", "3"], "build_temp": ["1", "2", "3"],
    "build_long": ["1", "2", "3"], "build_fast": ["1", "2", "3"],
    "style": ["1", "2", "3", "4", "5"], "pass_risk": ["1", "2", "3", "4", "5"],
    "dribble": ["1", "2", "3", "4", "5"], "cross": ["1", "2", "3"],
    "corner": ["1", "2"], "shot": ["1", "2", "3"],
}

PRIORITY_NAMES_TO_VALUES = {"priority_l": "left", "priority_c": "center", "priority_r": "right"}

# β readback selector of the fixed engine (tactic-control-engine.js), observed
# through the DOM — the bundle exposes no test globals (repo oracle convention,
# see tests/browser/test_beta_tcseg_controls.py header).
PRIORITY_STATE_JS = """() => {
  const out = {};
  document.querySelectorAll('.tc-seg--dirs button[data-option^="priority_"]').forEach(
    button => { out[button.dataset.option] = button.getAttribute('aria-pressed'); });
  return out;
}"""

PRIORITY_READBACK_JS = """() => Array.from(
    document.querySelectorAll('.tc-seg button[data-option^="priority_"][aria-pressed="true"]'))
  .map(el => ({priority_l: 'left', priority_c: 'center', priority_r: 'right'})[el.dataset.option])"""

# Conte_WideChannels_v11: registry preset with priority ["left","right"] —
# the vector shape that regressed as «нет элементов priority_left,
# priority_right» (issue #375). Applied via the dropdown change handler,
# the same tacticControlBridge.applyTacticObject entry the existing
# owned-live apply case uses.
PRIORITY_PRESET_ID = "Conte_WideChannels_v11"
RELEASE_PRESET_ID = "Emery_BalancedBase_v11"  # priority [] — release every lane
RETIRED_PRESET_ID = "fixture-retired-preset"

LAB_READY_TEXT = "Применить эксперимент"
LAB_LOADING_TEXT = "Тактика загружается…"


def add_tactic_radio_grid(page: Page):
    page.evaluate(
        """ranges => {
          for (const [name, values] of Object.entries(ranges)) {
            for (const value of values) {
              if (document.querySelector(`input[name="${name}"][value="${value}"]`)) continue;
              const input = document.createElement('input');
              input.type = 'radio'; input.name = name; input.value = value; input.hidden = true;
              document.body.appendChild(input);
            }
          }
        }""",
        TACTIC_RADIO_RANGES,
    )


def seed_applied_emery_preset(page: Page):
    # Seed the page's already-applied controls, not the advisor payload or
    # the rule recommendation. Snapshot capture must detect Emery from the DOM.
    page.evaluate("""
        () => {
          for (const name of ['press_line', 'press_intense', 'pass_risk']) {
            document.querySelector(`input[name="${name}"]:checked`).value = '2';
          }
          for (const box of document.querySelectorAll('input[name^="priority_"]')) box.checked = false;
          for (const toggle of document.querySelectorAll('.tc-seg button[data-option^="priority_"][aria-pressed]')) {
            toggle.setAttribute('aria-pressed', 'false');
          }
        }""")


def assert_row8_advisor_context(page: Page, current_preset: str = RELEASE_PRESET_ID):
    advisor_requests = [row for row in request_rows(page) if row["url"].endswith("/api/advisor")]
    assert len(advisor_requests) == 1, advisor_requests
    advisor_payload = json.loads(advisor_requests[0]["data"])
    assert advisor_payload["canonReference"]["matchedId"] == 8, advisor_payload
    assert advisor_payload["currentPreset"] == current_preset, advisor_payload
    return advisor_payload


def assert_advisor_switch_button(page: Page, preset: str):
    button = page.locator("#slf-llm-second-opinion-answer #slf-llm-apply-btn")
    assert button.count() == 1
    assert button.is_enabled()
    assert button.get_attribute("data-slf-llm-apply-preset") == preset
    assert button.get_attribute("data-slf-llm-apply-advice-id") == "e2e-advice-123"


def apply_fm2026_preset(page: Page, preset_id: str):
    add_tactic_radio_grid(page)
    page.wait_for_selector("#slf-tactics-dropdown select", timeout=10000)
    page.locator("#slf-tactics-dropdown select").select_option(preset_id)
    # The apply chain (preflight → per-key clicks → aria-pressed flips →
    # readback → «Пресет выбран» log) settles far below this budget on the
    # fixed build; on unfixed src it never lands, which is the RED signal.
    page.wait_for_timeout(4000)


def assert_fm2026_priority_apply(page: Page):
    apply_fm2026_preset(page, PRIORITY_PRESET_ID)
    log = page.locator("#slf-parser-log").text_content() or ""
    assert "Пресет выбран" in log, (
        f"applyTacticObject did not reach ok:true (expected no preflight failures "
        f"'priority_left'/'priority_right' with the β dirs toggles present); parser log: {log!r}"
    )
    state = page.evaluate(PRIORITY_STATE_JS)
    assert state == {"priority_l": "true", "priority_c": "false", "priority_r": "true"}, state


def assert_fm2026_priority_readback(page: Page):
    apply_fm2026_preset(page, PRIORITY_PRESET_ID)
    priorities = page.evaluate(PRIORITY_READBACK_JS)
    assert priorities == ["left", "right"], priorities


def assert_fm2026_lab_ready(page: Page):
    # LAB_ASSIGNMENT_SEEDS pins the P05 press_line_challenger arm for this game
    # (a stored assignment on the current population version is preserved
    # verbatim), so the panel must mount exactly EXP-561-P05-0002. Both P05
    # arms carry controls.priority [] (the frozen P04 base vector, one arm with
    # press_line "3"), so the apply button is gated only by the 14 non-priority
    # radio lanes. Pin the exact id so assignment drift stays RED.
    page.wait_for_selector("#slf-tactical-lab-panel", timeout=10000)
    experiment_id = page.locator("#slf-tactical-lab-panel").get_attribute("data-experiment-id")
    assert experiment_id == "EXP-561-P05-0002", experiment_id
    add_tactic_radio_grid(page)
    try:
        page.wait_for_function(
            """readyText => {
              const button = document.getElementById('slf-tactical-lab-apply');
              return !!button && !button.disabled && button.textContent.trim() === readyText;
            }""",
            arg=LAB_READY_TEXT,
            timeout=10000,
        )
    except PlaywrightTimeoutError:
        state = page.evaluate("""() => {
          const button = document.getElementById('slf-tactical-lab-apply');
          return button ? {text: button.textContent.trim(), disabled: button.disabled} : null;
        }""")
        raise AssertionError(
            "Tactical Lab apply button never reached ready: "
            f"expected {LAB_READY_TEXT!r} enabled within 10 s, observed {state!r} — "
            "P05 genomes carry priority [], so readiness is gated only by the 14 "
            "non-priority radio lanes (controlsAvailable must resolve them once "
            "add_tactic_radio_grid has run)."
        )


def assert_fm2026_priority_release(page: Page):
    apply_fm2026_preset(page, PRIORITY_PRESET_ID)
    setup_state = page.evaluate(PRIORITY_STATE_JS)
    assert setup_state == {"priority_l": "true", "priority_c": "false", "priority_r": "true"}, (
        f"release precondition (Case A state) not reached: {setup_state}"
    )
    page.locator("#slf-tactics-dropdown select").select_option(RELEASE_PRESET_ID)
    page.wait_for_function(
        """() => ['priority_l','priority_c','priority_r'].every(name =>
          document.querySelector(`.tc-seg--dirs button[data-option="${name}"]`)
            ?.getAttribute('aria-pressed') === 'false')""",
        timeout=10000,
    )
    state = page.evaluate(PRIORITY_STATE_JS)
    assert state == {"priority_l": "false", "priority_c": "false", "priority_r": "false"}, state
    assert page.evaluate(PRIORITY_READBACK_JS) == []


def assert_fm2026_compact_recommendation(
    page: Page, *, preset: str = RELEASE_PRESET_ID, current_preset: str = RELEASE_PRESET_ID
):
    # Ф2a (#441) — REPLACED contract. The original case asserted the compact
    # recommendation block (#slf-parser-recommendation [data-slf-rec-section=
    # "combined"]) rendered by the manual-hint click. That block is no longer
    # produced by any UI entry: the manual hint button is retired, and the LLM
    # path renders the answer container instead (it never writes the combined
    # rec block). The closest still-true contract assertion: the LLM button —
    # the new primary entry — runs the fresh pipeline and renders the answer.
    # #510: row 8 is advisory context, not a catalog switch restriction.
    # #479 R1/NFR: the dedicated parse status must stay readable in the dark
    # design — a long confirmation message must not be clipped or squeezed by
    # the flex panel.
    page.wait_for_selector("#slf-parser-status")
    status_readability = page.locator("#slf-parser-status").evaluate(
        """el => {
            el.textContent = 'Результат отправлен ✓';
            const style = getComputedStyle(el);
            return {
                height: el.getBoundingClientRect().height,
                overflow: style.overflow,
                clipped: el.scrollWidth > el.clientWidth + 1,
            };
        }"""
    )
    assert status_readability["height"] > 0, status_readability
    assert status_readability["overflow"] != "hidden", status_readability
    assert not status_readability["clipped"], status_readability
    page.locator("#slf-llm-second-opinion-btn").click()
    page.wait_for_function(
        "() => !!document.getElementById('slf-llm-second-opinion-answer')"
    )
    page.wait_for_timeout(400)
    structure = page.evaluate("""() => {
      const el = document.getElementById('slf-llm-second-opinion-answer');
      return {
        answer: !!el,
        answerText: el ? el.textContent : null,
      };
    }""")
    assert structure["answer"], "LLM answer container missing"
    advisor_payload = assert_row8_advisor_context(page, current_preset)
    assert advisor_payload["ruleDecision"]["preset"] == RELEASE_PRESET_ID, advisor_payload
    answer_text = structure["answerText"] or ""
    catalog_ids = {item["id"] for item in advisor_payload["presetCatalog"]}
    assert "канона" not in answer_text, structure
    if preset == RETIRED_PRESET_ID:
        assert preset not in catalog_ids, advisor_payload
        assert "Retired fixture preset" not in answer_text, structure
        assert page.locator("#slf-llm-apply-btn").count() == 0
        if preset == current_preset:
            assert CURRENT_PRESET_NO_OP in answer_text, structure
            assert "Не применено" not in answer_text, structure
        else:
            assert "Не применено — выбранный пресет недоступен в текущем каталоге." in answer_text, structure
            assert CURRENT_PRESET_NO_OP not in answer_text, structure
    else:
        assert preset in catalog_ids, advisor_payload
        assert "Не применено" not in answer_text and CURRENT_PRESET_NO_OP not in answer_text, structure
        assert_advisor_switch_button(page, preset)
    assert page.locator("#slf-llm-apply-adjust").count() == 0


def assert_owned_live(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    # Ф2a (#441): the manual hint button is never rendered; the LLM button is the
    # single primary entry and mounts on its own.
    page.wait_for_selector("#slf-llm-second-opinion-btn")
    page.wait_for_selector("#slf-tactics-dropdown")
    page.wait_for_selector("#slf-parser-recommendation #slf-tactical-lab-panel")
    page.wait_for_timeout(100)

    assert page.locator("#slf-match-parser-panel").count() == 1
    assert page.locator("#slf-manual-recommendation-btn").count() == 0
    assert page.locator("#slf-llm-second-opinion-btn").count() == 1
    assert page.locator("#slf-tactics-dropdown").count() == 1
    assert page.locator("#slf-live-lineup-preset-panel").count() == 0
    assert page.locator("#slf-live-lineup-preset-select").count() == 0
    assert page.locator("#slf-tactical-lab-panel").count() == 1
    assert page.locator("#slf-parser-recommendation > #slf-tactical-lab-panel").count() == 1
    experiment_id = page.locator("#slf-tactical-lab-panel").get_attribute("data-experiment-id")
    # hash32('slf_tactical_lab_561_p05|e2e-owned') % 100 = 51 → the 50/50 walk
    # lands on the second arm; exact ids keep assignment drift RED.
    assert experiment_id == "EXP-561-P05-0002", experiment_id
    assert page.locator("#slf-tactical-lab-panel").get_attribute("data-population-version") == P05_POPULATION_VERSION
    assert "blind challenger" in page.locator("#slf-tactical-lab-status").text_content()
    assert "расстановка игроков не меняется" in page.locator("#slf-tactical-lab-detail").text_content()

    expected_dropdown_ids = [
        "Guardiola_PositionalSiege_v11",
        "standard",
        "Conte_WideChannels_v11",
        "Guardiola_ControlledPush_v11",
        "Klopp_LateGegenpress_v11",
        "Arteta_SafePossession_v11",
        "Emery_BalancedBase_v11",
        "Flick_LeadPressHold_v12",
        "Guardiola_PressEscape_v11",
        "Mourinho_CleanCounter_v11",
        "Henta abuse",
        "Allegri_LeadOutlet_v11",
        "Guardiola_PressCooldown_v11",
        "Simeone_CompactLead_v11",
        "Simeone_EmergencyBlock_v11",
    ]
    # User-visible names must identify real coaches, not generic tactical labels.
    coach_labels = page.eval_on_selector_all(
        "#slf-tactics-dropdown select option",
        "options => options.map(option => ({value: option.value, text: option.textContent}))",
    )
    for identity, trainer in [
        ("Emery_BalancedBase_v11", "Emery"),
        ("Mourinho_CleanCounter_v11", "Mourinho"),
        ("Allegri_LeadOutlet_v11", "Allegri"),
        ("Arteta_SafePossession_v11", "Arteta"),
        ("Flick_LeadPressHold_v12", "Flick"),
        ]:
        assert any(x["value"] == identity and trainer in x["text"] for x in coach_labels), coach_labels

    dropdown_ids = page.eval_on_selector_all(
        "#slf-tactics-dropdown select option",
        "options => options.map(option => option.value)",
    )
    assert dropdown_ids == expected_dropdown_ids, dropdown_ids
    fixed = page.evaluate("() => window.SLFActivePresetRegistry?.fixedLineupProfile || null")
    assert fixed and fixed["id"] == "fixed_4231_cd1_cd3_rw_or_rm", fixed
    assert fixed["presetSwitchChangesFormation"] is False
    assert fixed["formationVariants"]["rw"] == ["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"]
    assert fixed["formationVariants"]["rm"] == ["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rm","st2"]
    assert page.evaluate("() => Object.values(window.SLFActivePresetRegistry.formations).every(positions => JSON.stringify(positions) === JSON.stringify(window.SLFActivePresetRegistry.fixedLineupProfile.canonicalPositions))")
    assert page.evaluate("() => window.SLFTacticDirectionPolicy.preferredPreset('default_start')") == "Emery_BalancedBase_v11"
    assert page.evaluate("() => window.SLFTacticDirectionPolicy.hardVeto('Arteta_SafePossession_v11', {}).vetoed") is True
    assert page.locator("button[data-slf-formation-preset]").count() == 0
    assert page.locator("#slf-preset-library-panel").count() in (0, 1)

    assert all(not value.startswith("EXP-") for value in dropdown_ids), dropdown_ids
    assert page.locator("#slf-tactics-dropdown select optgroup").count() == 5
    assert page.eval_on_selector_all(
        "#slf-tactics-dropdown select optgroup",
        "groups => groups.map(group => group.dataset.style)",
    ) == ["5", "4", "3", "2", "1"]

    retired_ids = {
        "Arteta_Control433_bal3",
        "Pep_BoxControl_bal2",
        "Pep_PressCooldown_bal2",
        "Pep_ControlledPush_att3",
        "Pep_TwoThreeFive_att3",
        "Conte_WingbackWidth_bal4",
        "Klopp_Gegenpress_att4",
        "Simeone_Compact442_def4",
        "Simeone_LowBlock_def5",
        "Emery_BalancedControl4231_neutr",
        "Mourinho_CompactCounter4411_neutr",
        "Allegri_LeadManagement4141_def1",
        "Compact_Counter_def3",
        "Bielsa_ChaosPress_att5",
        "MidBlock_Control4231_neutr",
        "MidBlock_Counter4411_neutr",
        "Lead_Outlet4141_def1",
        "DeZerbi_BaitPress_bal3",
        "DeZerbi_Release_att4",
        "Henta_LeftTrap_att3",
        "Klopp_WideTrap_att4",
        "Mourinho_WeakSide_def3",
        "Pep_StandardControl_bal3",
        "Xabi_BoxMidfield_bal3",
    }
    assert retired_ids.isdisjoint(dropdown_ids), dropdown_ids
    stored_custom_keys = page.evaluate(
        "Object.keys(JSON.parse(localStorage.getItem('slf_custom_presets') || '{}')).sort()"
    )
    assert stored_custom_keys == ["Henta abuse"], stored_custom_keys

    # Ф2a (#441): the manual hint button is gone. The LLM button is the primary
    # entry; clicking it runs the fresh pipeline and renders the answer. The
    # snapshot telemetry is sent on bootstrap (not by a button), so assert on
    # the bootstrap snapshot.
    page.locator("#slf-llm-second-opinion-btn").click()
    page.wait_for_function(
        "() => !!document.getElementById('slf-llm-second-opinion-answer')"
    )
    page.wait_for_function(
        "() => window.__slfRequests.some(item => item.url.includes('/api/match_snapshots_v2?mode=append'))"
    )

    snapshot_requests = [
        row for row in request_rows(page)
        if "/api/match_snapshots_v2?mode=append" in row["url"]
    ]
    assert len(snapshot_requests) == 1, snapshot_requests
    payload = json.loads(snapshot_requests[0]["data"])
    records = payload if isinstance(payload, list) else [payload]
    assert len(records) == 1
    record = records[0]
    assert record["recordType"] == "match_snapshot"
    assert record["snapshotKey"].startswith("match_snapshot|e2e-owned|")
    assert record["score"] == {"home": 1, "away": 0}
    assert record["telemetryContext"]["scoreState"] == "winning"
    assert record["source"]["scriptVersion"] == EXPECTED_VERSION
    assert record["tacticalLab"]["assignment"]["experimentId"] == experiment_id
    assert record["tacticalLab"]["populationVersion"] == P05_POPULATION_VERSION

    # #510: an available preset remains actionable even if it is already applied.
    assert_row8_advisor_context(page)
    assert page.locator("#slf-llm-second-opinion-answer").count() == 1
    answer_text = page.locator("#slf-llm-second-opinion-answer").text_content() or ""
    assert CURRENT_PRESET_NO_OP not in answer_text, answer_text
    assert "Не применено" not in answer_text and "канона" not in answer_text, answer_text
    assert_advisor_switch_button(page, RELEASE_PRESET_ID)
    assert page.locator("#slf-llm-apply-adjust").count() == 0

    page.evaluate("""
      const card = document.querySelector('.control_lineup[data-player="p-lw"]');
      const target = document.getElementById('control_am1');
      target.appendChild(card);
      card.dataset.position = 'am1';
      window.jQuery(card).data('position', 'am1');
      card.classList.add('position_modify');
      card.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      window.cf1_options_load();
    """)
    assert page.evaluate("window.__playerBindingHits") == 1
    assert page.locator('#control_am1 > .control_lineup[data-player="p-lw"]').count() == 1
    assert page.evaluate("window.__lineupSaveClicks") == 0

    page.locator(".lineup_send").click()
    assert page.evaluate("window.__lineupSaveClicks") == 1
    save_payload = page.evaluate("window.__lineupSavePayload")
    assert save_payload["am1"] == "p-lw", save_payload
    assert save_payload["sub1"] == "p-sub1", save_payload

    add_tactical_lab_control_fixture_values(page)
    # Ф2a (#441): the lab mounts on bootstrap and its apply button becomes ready
    # once the tactical radio lanes resolve — no manual-hint click required.
    page.wait_for_selector("#slf-parser-recommendation #slf-tactical-lab-panel")
    page.wait_for_function(
        "() => document.getElementById('slf-tactical-lab-apply') && !document.getElementById('slf-tactical-lab-apply').disabled"
    )
    lineup_before_lab = page.eval_on_selector_all(
        ".cf1-pitch .control_line > .control_lineup",
        "cards => cards.map(card => `${card.dataset.player}:${card.parentElement.dataset.position}`).sort()",
    )
    lineup_save_clicks_before_lab = page.evaluate("window.__lineupSaveClicks")
    lineup_preview_calls_before_lab = page.evaluate("window.__lineupPreviewCalls")

    page.locator("#slf-tactical-lab-apply").click()
    page.wait_for_function(
        "() => document.getElementById('slf-tactical-lab-status')?.textContent.includes('ACTIVE')"
    )
    assert page.evaluate("window.__lineupSaveClicks") == lineup_save_clicks_before_lab
    assert page.evaluate("window.__lineupPreviewCalls") == lineup_preview_calls_before_lab
    lineup_after_lab = page.eval_on_selector_all(
        ".cf1-pitch .control_line > .control_lineup",
        "cards => cards.map(card => `${card.dataset.player}:${card.parentElement.dataset.position}`).sort()",
    )
    assert lineup_after_lab == lineup_before_lab, (lineup_before_lab, lineup_after_lab)
    assert page.locator("#slf-parser-recommendation > #slf-tactical-lab-panel").count() == 1

    lab_state = page.evaluate(
        "JSON.parse(localStorage.getItem('slf_manual_match_state_v2:e2e-owned') || '{}').tacticalLab"
    )
    assert lab_state["populationVersion"] == P05_POPULATION_VERSION
    assert lab_state["assignment"]["experimentId"] == experiment_id
    assert lab_state["assignment"]["populationVersion"] == P05_POPULATION_VERSION
    assert lab_state["activation"]["status"] == "active"
    assert lab_state["activation"]["startedAtMinute"] is not None
    assert lab_state["activation"]["entryContext"]["productionRecommendation"] is not None
    page.wait_for_function(
        "() => window.__slfRequests.some(item => item.url.includes('/api/match_snapshots_v2?mode=append') && String(item.data || '').includes('tactical_lab_activation'))"
    )
    lab_snapshot_records = []
    for row in request_rows(page):
        if "/api/match_snapshots_v2?mode=append" not in row["url"]:
            continue
        decoded = json.loads(row["data"])
        for item in decoded if isinstance(decoded, list) else [decoded]:
            if item.get("tacticalLabEvent", {}).get("kind") == "activation":
                lab_snapshot_records.append(item)
    assert lab_snapshot_records, lab_snapshot_records
    assert len({item["snapshotKey"] for item in lab_snapshot_records}) == 1, lab_snapshot_records
    assert all(item["tacticalLabEvent"]["experimentId"] == experiment_id for item in lab_snapshot_records)
    assert all(item["tacticalLabEvent"]["populationVersion"] == P05_POPULATION_VERSION for item in lab_snapshot_records)
    assert all(item["tacticalLabEvent"]["extra"]["applicationScope"] == "tactical_controls_only" for item in lab_snapshot_records)
    assert "tactical_lab_activation" in lab_snapshot_records[0]["snapshotKey"]

    snapshot_request_count_before_idle = len([
        row for row in request_rows(page)
        if "/api/match_snapshots_v2?mode=append" in row["url"]
    ])
    page.wait_for_timeout(1250)
    snapshot_request_count_after_idle = len([
        row for row in request_rows(page)
        if "/api/match_snapshots_v2?mode=append" in row["url"]
    ])
    assert snapshot_request_count_after_idle == snapshot_request_count_before_idle, (
        snapshot_request_count_before_idle,
        snapshot_request_count_after_idle,
        request_rows(page),
    )
    assert "Следующая проверка" in page.locator("#slf-tactical-lab-detail").text_content()

    # Ф2a (#441): the lab stays mounted/active without a manual-hint refresh.
    page.wait_for_selector("#slf-parser-recommendation > #slf-tactical-lab-panel")
    assert page.locator("#slf-tactical-lab-panel").get_attribute("data-experiment-id") == experiment_id
    assert "ACTIVE" in page.locator("#slf-tactical-lab-status").text_content()

    page.locator("#slf-tactics-dropdown select").select_option("Emery_BalancedBase_v11")
    page.wait_for_function(
        "() => document.getElementById('slf-tactical-lab-status')?.textContent.includes('протестирован')"
    )
    page.wait_for_function(
        "() => window.__slfRequests.some(item => item.url.includes('/api/match_snapshots_v2?mode=append') && String(item.data || '').includes('tactical_lab_exit'))"
    )
    lab_state = page.evaluate(
        "JSON.parse(localStorage.getItem('slf_manual_match_state_v2:e2e-owned') || '{}').tacticalLab"
    )
    assert lab_state["activation"] is None
    assert lab_state["completed"]["experimentId"] == experiment_id
    assert lab_state["completed"]["exitReason"] == "user_selected_production"
    # Regression (live match 34919903): this fixture has no clock text, so snapshot
    # minutes are null. The old code coerced null to 0 and wrote exposure 0/0/0.
    # The owned fixture resolves snapshot minute 20; exposure uses it, never a
    # fabricated 0.
    assert lab_state["completed"]["fromMinute"] == 20, lab_state["completed"]
    assert lab_state["completed"]["toMinute"] == 20, lab_state["completed"]
    assert lab_state["completed"]["durationMinutes"] == 0, lab_state["completed"]
    assert page.locator("#slf-tactical-lab-apply").is_disabled()

    page.evaluate("""
      for (let index = 0; index < 40; index += 1) {
        const node = document.createElement('span');
        node.textContent = `mutation-${index}`;
        document.body.appendChild(node);
        node.remove();
      }
    """)
    page.wait_for_timeout(300)
    assert page.locator("#slf-match-parser-panel").count() == 1
    # Ф2a (#441): after DOM churn the manual hint button stays absent and the
    # LLM button stays the single primary entry.
    assert page.locator("#slf-manual-recommendation-btn").count() == 0
    assert page.locator("#slf-llm-second-opinion-btn").count() == 1
    assert page.locator("#slf-tactics-dropdown").count() == 1
    assert page.locator("#slf-live-lineup-preset-panel").count() == 0
    assert page.locator("#slf-live-lineup-preset-select").count() == 0
    assert page.locator("#slf-parser-recommendation > #slf-tactical-lab-panel").count() == 1
    assert page.locator("#slf-tactical-lab-panel").get_attribute("data-experiment-id") == experiment_id


def assert_lab_exposure_finished_parse(page: Page):
    # Regression (live match 34919903): exposure must survive a finished-parse
    # exit. The owned fixture resolves snapshot minute 20 (mock API); the finished
    # page has no live minute, so the exit must fall back to the last checkpoint
    # minute instead of writing 0/0/0.
    # Ф2a (#441): the manual hint button is gone. The lab mounts on bootstrap and
    # its apply button becomes ready once the tactical radio lanes resolve — no
    # manual-hint click required. Without a manual checkpoint after activation,
    # lastSeenMinute stays unset and the finished-parse exit records toMinute /
    # durationMinutes as null (no exposure tracked) rather than a fabricated 0.
    add_tactical_lab_control_fixture_values(page)
    page.wait_for_function(
        "() => document.getElementById('slf-tactical-lab-apply') && !document.getElementById('slf-tactical-lab-apply').disabled"
    )
    page.locator("#slf-tactical-lab-apply").click()
    page.wait_for_function(
        "() => document.getElementById('slf-tactical-lab-status')?.textContent.includes('ACTIVE')"
    )
    lab_state = page.evaluate(
        "JSON.parse(localStorage.getItem('slf_manual_match_state_v2:e2e-owned') || '{}').tacticalLab"
    )
    assert lab_state["activation"]["startedAtMinute"] == 20, lab_state["activation"]
    # No manual checkpoint after activation -> lastSeenMinute is not set.
    assert lab_state["activation"].get("lastSeenMinute") is None, lab_state["activation"]

    base_url = page.evaluate("location.origin")
    page.goto(f"{base_url}/game.php?id=e2e-owned&fixture=finished", wait_until="domcontentloaded")
    inject_exact_artifact(page)
    page.wait_for_selector("#slf-match-parser-panel")
    page.get_by_role("button", name="Спарсить завершённый").click()
    page.wait_for_function(
        "() => window.__slfRequests.some(item => item.url.includes('/api/match_results_v2?mode=append'))"
    )
    lab_state = page.evaluate(
        "JSON.parse(localStorage.getItem('slf_manual_match_state_v2:e2e-owned') || '{}').tacticalLab"
    )
    assert lab_state["activation"] is None, lab_state
    completed = lab_state["completed"]
    assert completed["exitReason"] == "tactic_changed_checkpoint", completed
    assert completed["fromMinute"] == 20, completed
    # No checkpoint after activation (manual hint button retired in Ф2a) -> the
    # exit records null exposure, not a fabricated 0/0/0.
    assert completed["toMinute"] is None, completed
    assert completed["durationMinutes"] is None, completed


def assert_offline_bootstrap(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    # Ф2a (#441): the manual hint button is never rendered; the LLM button is
    # the single primary entry and mounts on its own.
    page.wait_for_selector("#slf-llm-second-opinion-btn")
    page.wait_for_selector("#slf-tactics-dropdown")
    assert page.locator("#slf-manual-recommendation-btn").count() == 0
    assert page.locator("#slf-llm-second-opinion-btn").count() == 1
    rows = request_rows(page)
    # Issue #409 wave 1 retired the bootstrap VPS tactics sync — the canonical
    # store is now native site templates; the ONLY remaining /api/tactics read
    # is the manual migration's one-time import (preset-migration.js,
    # user-triggered, never on bootstrap). This flipped assertion is a
    # retirement guard: it fails on pre-wave-1 code, where the sync attempt
    # exists.
    assert not any("/api/tactics" in row["url"] for row in rows), rows
    assert page.locator("#slf-match-parser-panel").count() == 1


def assert_foreign_live(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    # Ф2a (#441): manual hint button gone; LLM button is the primary entry.
    page.wait_for_selector("#slf-llm-second-opinion-btn")
    page.wait_for_selector("#slf-foreign-match-target")
    assert page.locator("#slf-manual-recommendation-btn").count() == 0
    assert page.locator("#slf-llm-second-opinion-btn").count() == 1
    assert page.locator("#slf-tactics-dropdown").count() == 0
    assert page.locator("#slf-tactical-lab-panel").count() == 0

    # The LLM button runs the fresh pipeline; on a foreign match it must still
    # NOT post snapshot telemetry (the contract under test). The "Подсказка
    # обновлена вручную" status is unreachable now, so assert the LLM flow's
    # actual output: the answer container renders.
    page.locator("#slf-llm-second-opinion-btn").click()
    page.wait_for_function(
        "() => !!document.getElementById('slf-llm-second-opinion-answer')"
    )
    page.wait_for_timeout(150)
    rows = request_rows(page)
    assert not any("/api/match_snapshots_v2?mode=append" in row["url"] for row in rows), rows


def tactic_state(page: Page):
    return page.evaluate(
        """() => Array.from(document.querySelectorAll('input[type="radio"]'))
             .map(el => [el.name, el.value, el.checked])"""
    )


def assert_finished_match(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    tactics_before = tactic_state(page)
    page.get_by_role("button", name="Спарсить завершённый").click()
    page.wait_for_function(
        "() => window.__slfRequests.some(item => item.url.includes('/api/match_results_v2?mode=append'))"
    )
    rows = request_rows(page)
    result_rows = [row for row in rows if "/api/match_results_v2?mode=append" in row["url"]]
    assert len(result_rows) == 1, result_rows
    payload = json.loads(result_rows[0]["data"])
    records = payload if isinstance(payload, list) else [payload]
    assert records[0]["recordType"] == "match_result"
    assert records[0]["status"] == "finished"
    assert records[0]["score"] == {"home": 2, "away": 1}
    assert "|2:1|" in records[0]["resultKey"]
    assert not any("/api/match_snapshots_v2?mode=append" in row["url"] for row in rows), rows

    # #479 R1: the dedicated status element must confirm the finished-match
    # parse. The shared #slf-parser-log is a single-line, often-overwritten
    # channel, so a success line there is not a visible confirmation.
    page.wait_for_function(
        "() => (document.getElementById('slf-parser-status')?.textContent || '').includes('отправлен')",
        timeout=5000,
    )
    status_text = page.locator("#slf-parser-status").text_content() or ""
    assert "отправлен" in status_text, status_text
    status_style = page.locator("#slf-parser-status").evaluate(
        """el => {
            const style = getComputedStyle(el);
            return {
                height: el.getBoundingClientRect().height,
                overflow: style.overflow,
                clipped: el.scrollWidth > el.clientWidth + 1,
            };
        }"""
    )
    assert status_style["height"] > 0, status_style
    assert status_style["overflow"] != "hidden", status_style
    assert not status_style["clipped"], status_style

    # #479 R3: other writers own #slf-parser-log; they must not clobber the
    # confirmation in the dedicated status element.
    page.evaluate(
        "() => { document.getElementById('slf-parser-log').textContent = '[00:00:00] другое событие'; }"
    )
    status_after_log_write = page.locator("#slf-parser-status").text_content() or ""
    assert "отправлен" in status_after_log_write, status_after_log_write

    # #479 R4: displaying the confirmation issues no extra request and does not
    # mutate the tactic state.
    request_count = len(request_rows(page))
    page.wait_for_timeout(250)
    assert len(request_rows(page)) == request_count, (
        "status confirmation must not issue extra requests"
    )
    assert tactic_state(page) == tactics_before, "status confirmation must not mutate tactics"


def assert_finished_ambiguous(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    page.get_by_role("button", name="Спарсить завершённый").click()
    # #309 guard contract: a finished match whose score cannot be resolved
    # (ambiguous markup) must NOT be posted.  The parser log surfaces the
    # client-side kind=missing_score rejection instead of the success line.
    page.wait_for_function(
        "() => document.getElementById('slf-parser-log')?.textContent.includes('Ошибка отправки результата: missing_score')"
    )
    page.wait_for_timeout(150)
    log_text = page.locator("#slf-parser-log").text_content()
    assert "Ошибка отправки результата: missing_score" in log_text, log_text
    assert "Финальный результат отправлен" not in log_text, log_text
    # #479 R2: a rejected send must also surface in the dedicated status
    # element and name the error kind, with no success message.
    page.wait_for_function(
        "() => (document.getElementById('slf-parser-status')?.textContent || '').includes('missing_score')",
        timeout=5000,
    )
    status_text = page.locator("#slf-parser-status").text_content() or ""
    assert "missing_score" in status_text, status_text
    assert "отправлен" not in status_text, status_text
    rows = request_rows(page)
    assert not any("/api/match_results_v2?mode=append" in row["url"] for row in rows), rows


def assert_finished_g3(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    page.get_by_role("button", name="Спарсить завершённый").click()
    page.wait_for_function(
        "() => window.__slfRequests.some(item => item.url.includes('/api/match_results_v2?mode=append'))"
    )
    rows = request_rows(page)
    result_rows = [row for row in rows if "/api/match_results_v2?mode=append" in row["url"]]
    assert len(result_rows) == 1, result_rows
    payload = json.loads(result_rows[0]["data"])
    records = payload if isinstance(payload, list) else [payload]
    assert records[0]["recordType"] == "match_result"
    assert records[0]["status"] == "finished"
    assert records[0]["score"] == {"home": 3, "away": 0}
    assert "|3:0|" in records[0]["resultKey"]
    # issue #313: the g3-scoreline team names must win over the earlier foreign
    # roster.php link ("Боа"), and myTeam must resolve to luch (23698).
    assert records[0]["teamNames"] == {"home": "Луч", "away": "Соперник"}, records[0]["teamNames"]
    assert records[0]["myTeam"] == 23698, records[0]["myTeam"]
    assert not any("/api/match_snapshots_v2?mode=append" in row["url"] for row in rows), rows


def assert_finished_g3_pending(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    page.get_by_role("button", name="Спарсить завершённый").click()
    # #311 guard contract: a g3-layout finished match whose dynamic score nodes
    # are not populated yet must NOT be posted.  The parser log surfaces the
    # client-side kind=missing_score rejection instead of the success line.
    page.wait_for_function(
        "() => document.getElementById('slf-parser-log')?.textContent.includes('Ошибка отправки результата: missing_score')"
    )
    page.wait_for_timeout(150)
    log_text = page.locator("#slf-parser-log").text_content()
    assert "Ошибка отправки результата: missing_score" in log_text, log_text
    assert "Финальный результат отправлен" not in log_text, log_text
    rows = request_rows(page)
    assert not any("/api/match_results_v2?mode=append" in row["url"] for row in rows), rows


def assert_incomplete_match(page: Page):
    page.wait_for_selector("#slf-match-parser-panel")
    # Ф2a (#441): manual hint button gone; LLM button is the primary entry.
    page.wait_for_selector("#slf-llm-second-opinion-btn")
    assert page.locator("#slf-manual-recommendation-btn").count() == 0
    assert page.locator("#slf-llm-second-opinion-btn").count() == 1
    assert page.locator("#slf-tactics-dropdown").count() == 0


def assert_tactic_page(page: Page):
    page.wait_for_selector("#slf-tactics-dropdown")
    assert page.locator("#slf-tactics-dropdown").count() == 1
    assert page.locator("#slf-match-parser-panel").count() == 0
    tactic_ids = page.eval_on_selector_all(
        "#slf-tactics-dropdown select option",
        "options => options.map(option => option.value)",
    )
    assert "DeZerbi_BaitPress_bal3" not in tactic_ids
    assert "Henta_LeftTrap_att3" not in tactic_ids
    assert "Henta abuse" in tactic_ids
    assert all(not value.startswith("EXP-") for value in tactic_ids), tactic_ids


def assert_transfer_page(page: Page):
    page.wait_for_timeout(300)
    assert page.locator("#slf-match-parser-panel").count() == 0
    # Ф2a (#441): neither the (retired) manual hint button nor the LLM button
    # mounts off /game.php.
    assert page.locator("#slf-manual-recommendation-btn").count() == 0
    assert page.locator("#slf-llm-second-opinion-btn").count() == 0


# ── issue #377: hybrid priority markup pins the page to the checkbox family ──
# The engine's family predicate (hasLegacyPriorityInputs) is the single
# precedence source: ANY legacy priority checkbox on the page makes the
# checkbox family authoritative for every lane, and the β dirs toggles are
# ignored by engine, bridge preflight, lab controlsAvailable and the watcher.
def add_hybrid_priority_checkbox(page: Page, name: str):
    page.evaluate(
        """name => {
          if (document.querySelector(`input[name="${name}"]`)) return;
          const input = document.createElement('input');
          input.type = 'checkbox'; input.name = name; input.value = '1'; input.hidden = true;
          document.body.appendChild(input);
        }""",
        name,
    )


def assert_hybrid_priority_preflight_rejects_button_lane(page: Page):
    # One legacy checkbox flips the family: the β dirs toggle no longer
    # satisfies the bridge preflight for the lane it covers (issue #377).
    add_hybrid_priority_checkbox(page, "priority_r")
    # Capture-phase counter: the fix rejects BEFORE any native control
    # interaction. Base behavior was: preflight passed the β toggle, the
    # checkbox-family setter clicked priority_r (requested by this preset),
    # the readback mismatch rolled the click back — mutations with no net
    # effect. Zero clicks is the discriminator.
    page.evaluate(
        """() => {
          window.__slfNativeClicks = 0;
          document.addEventListener('click', () => { window.__slfNativeClicks += 1; }, true);
        }"""
    )
    apply_fm2026_preset(page, PRIORITY_PRESET_ID)
    log = page.locator("#slf-parser-log").text_content() or ""
    assert "Пресет выбран" not in log, (
        f"applyTacticObject reached ok:true on hybrid markup — the β dirs toggle "
        f"must not satisfy the preflight when a legacy priority checkbox exists; log: {log!r}"
    )
    clicks = page.evaluate("() => window.__slfNativeClicks")
    assert clicks == 0, (
        f"bridge preflight must reject the hybrid request before any native control "
        f"click (preset {PRIORITY_PRESET_ID} requests left+right; only priority_r "
        f"exists as a checkbox — preflight_failed, not click-then-rollback); observed clicks: {clicks}"
    )
    state = page.evaluate(PRIORITY_STATE_JS)
    assert state == {"priority_l": "false", "priority_c": "false", "priority_r": "false"}, (
        f"β toggles must stay untouched on a hybrid page (checkbox family authoritative): {state}"
    )


def assert_hybrid_priority_checkbox_authoritative_apply(page: Page):
    # Checkboxes for every lane: apply succeeds through the legacy path and
    # the β toggles remain untouched (issue #377).
    add_hybrid_priority_checkbox(page, "priority_l")
    add_hybrid_priority_checkbox(page, "priority_r")
    apply_fm2026_preset(page, PRIORITY_PRESET_ID)
    log = page.locator("#slf-parser-log").text_content() or ""
    assert "Пресет выбран" in log, (
        f"applyTacticObject failed with checkboxes present for every lane — "
        f"the legacy family must keep applying through checkboxes; log: {log!r}"
    )
    state = page.evaluate(PRIORITY_STATE_JS)
    assert state == {"priority_l": "false", "priority_c": "false", "priority_r": "false"}, (
        f"β toggles must stay untouched while checkboxes are driven: {state}"
    )
    checked = page.evaluate(
        """() => ['priority_l','priority_c','priority_r'].map(name =>
             document.querySelector(`input[name="${name}"]`)
               ? document.querySelector(`input[name="${name}"]`).checked
               : null)"""
    )
    assert checked == [True, None, True], checked


def assert_hybrid_lab_ready_priority_free_genome(page: Page):
    # Legacy-resolution case: LAB_ASSIGNMENT_SEEDS pins an in-flight P04
    # assignment (EXP-561-P04-0005, control_base_a = exact P04 base vector).
    # Its genome carries controls.priority [], so the issue #377 family gate in
    # controlsAvailable() — which only covers the priority lanes the genome
    # actually drives — has nothing to reject on this page: a legacy checkbox
    # must NOT block lab readiness. (Under P03 the assigned genome carried
    # ["left","right"] and the button stayed disabled here.) Pin the exact id
    # so a drift back to a priority-carrying genome cannot silently invert this
    # case.
    page.wait_for_selector("#slf-tactical-lab-panel", timeout=10000)
    experiment_id = page.locator("#slf-tactical-lab-panel").get_attribute("data-experiment-id")
    assert experiment_id == "EXP-561-P04-0005", experiment_id
    assert page.locator("#slf-tactical-lab-panel").get_attribute("data-population-version") == P04_POPULATION_VERSION
    add_hybrid_priority_checkbox(page, "priority_c")
    add_tactic_radio_grid(page)
    try:
        page.wait_for_function(
            """readyText => {
              const button = document.getElementById('slf-tactical-lab-apply');
              return !!button && !button.disabled && button.textContent.trim() === readyText;
            }""",
            arg=LAB_READY_TEXT,
            timeout=10000,
        )
    except PlaywrightTimeoutError:
        # Positive control: rule out a vacuous timeout — the non-priority
        # native lanes must all be present, so a failure here is the lab
        # readiness gate itself, not missing radio inputs.
        missing = page.evaluate(
            """ranges => Object.keys(ranges).filter(name =>
                 !document.querySelector(`input[name="${name}"]`))""",
            TACTIC_RADIO_RANGES,
        )
        assert not missing, (
            "Tactical Lab apply timeout must come from the readiness gate, "
            f"not missing non-priority controls; missing lanes: {missing}"
        )
        state = page.evaluate("""() => {
          const button = document.getElementById('slf-tactical-lab-apply');
          return button ? {text: button.textContent.trim(), disabled: button.disabled} : null;
        }""")
        raise AssertionError(
            "Tactical Lab apply button stayed disabled on hybrid markup — a P04 "
            "genome drives no priority lane, so the checkbox-family gate must not "
            f"block readiness; observed {state!r}, missing lanes: {missing}"
        )


# ── weekly form training: cross-tab browser e2e ──────────────────────────────
# ONE bounded case for src/modules/team-management/weekly-form-training.js,
# executed through the EXACT releases/latest.user.js artifact (repo oracle: this
# suite never reconstructs the userscript from source). The coordinator only
# arms on a top-level https://slf.fm page, so this case does not use the local
# fixture server: every https://slf.fm/** request is routed to the in-Python
# synthetic site below, every other route is aborted, and service workers are
# blocked. Two tabs share ONE browser context to exercise the cross-tab
# navigator.locks writer election; the two no-write controls run in their own
# contexts so they start from fresh storage.

WFT_STATE_KEY = "slf_weekly_form_training_v1:6945"
WFT_HOME = "18280"   # active team captured at cycle start (restore target)
WFT_AWAY = "20001"   # second club: base level 2, capacity 1 -> ineligible, no save
WFT_GAME_ID = "9001" # synthetic gamelist row -> gamestat request
# Exact application/x-www-form-urlencoded body the coordinator must POST:
# three coach[] picks (form top-5 -> ТТД top-3) + the observed submit label.
WFT_FORM_POST_BODY = (
    "coach%5B%5D=101&coach%5B%5D=102&coach%5B%5D=103&coach_set="
    "%D1%81%D0%BE%D1%85%D1%80%D0%B0%D0%BD%D0%B8%D1%82%D1%8C+"
    "%D0%B4%D0%BE%D0%BF%D0%BE%D0%BB%D0%BD%D0%B8%D1%82%D0%B5%D0%BB%D1%8C%D0%BD%D1%8B%D0%B5+"
    "%D1%82%D1%80%D0%B5%D0%BD%D0%B8%D1%80%D0%BE%D0%B2%D0%BA%D0%B8"
)
WFT_GAMESTAT_POST_BODY = f"gamechoice%5B%5D={WFT_GAME_ID}"
# weekly-form-training.js stamps fresh-load activity BEFORE its first wake
# (QUIET_MS = 120_000), so the idle guard holds the very first sweep until that
# much quiet time has really elapsed. The synthetic case models the elapsed
# time with the Playwright clock instead of bypassing the guard: jump the
# context clock past the quiet window and wake with focus.
WFT_QUIET_MS = 121_000  # strictly greater than the module's 120_000 window
# row[0] pid -> row[63] «ТТД всего» of the 68-element gamestat row.
WFT_TTD = {
    "101": 50, "102": 40, "103": 30, "104": 20, "105": 10, "106": 9,
    "107": 8, "108": 7, "109": 6, "110": 5, "111": 4, "199": 9999,
}
WFT_STATE_JS = """key => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) { return null; }
}"""
WFT_PHASE_JS = """key => {
  try {
    const state = JSON.parse(localStorage.getItem(key));
    return !!state && (state.phase === 'complete' || state.phase === 'partial');
  } catch (error) { return false; }
}"""


def wft_stat_payload():
    rows = []
    for pid, ttd in WFT_TTD.items():
        row = [pid] + [0] * 62 + [ttd] + [0] * 4
        assert len(row) == 68, (pid, len(row))
        rows.append(row)
    return {"stat": rows, "summary": [], "show": 1}


class WeeklyFormSyntheticSite:
    """In-Python https://slf.fm stand-in for the weekly form-training case.

    Modes:
      'sweep'        two clubs — home (base level 2, capacity 3 -> one save)
                     and away (capacity 1 -> ineligible, no save);
      'unknown-base' the train.php table has no is-current column -> both clubs
                     block before any save (no-write control);
      'identity'     serves only the foreign-identity page (foot_login_id != 6945)
                     -> the coordinator must not issue a single request.
    """

    TEMPLATES = {
        "home": FIXTURES / "weekly-form-team4-home.html",
        "club": FIXTURES / "weekly-form-team4-club.html",
        "form_empty": FIXTURES / "weekly-form-form-empty.html",
        "form_saved": FIXTURES / "weekly-form-form-saved.html",
        "train_eligible": FIXTURES / "weekly-form-train-eligible.html",
        "train_ineligible": FIXTURES / "weekly-form-train-ineligible.html",
        "train_unknown_base": FIXTURES / "weekly-form-train-unknown-base.html",
        "playerstats": FIXTURES / "weekly-form-playerstats.html",
    }

    def __init__(self, mode: str, identity: str = "6945"):
        if mode not in {"sweep", "unknown-base", "identity"}:
            raise ValueError(mode)
        self.mode = mode
        self.identity = identity
        self.current = WFT_HOME
        self.posted = False

    def attach(self, context):
        # Playwright inspects routes newest-first: the slf.fm site answers
        # first, the abort-everything route catches only non-slf.fm traffic.
        context.route("**/*", lambda route: route.abort())
        context.route("https://slf.fm/**", self.serve)

    def _headers(self, content_type: str):
        # The coordinator reads Date off every response as its server clock;
        # a missing Date fails discovery with server-clock.
        return {
            "Content-Type": content_type,
            "Date": formatdate(time.time(), usegmt=True),
            "Cache-Control": "no-store",
        }

    def _page(self, route, template: str):
        html = self.TEMPLATES[template].read_text(encoding="utf-8")
        route.fulfill(
            status=200,
            headers=self._headers("text/html; charset=utf-8"),
            body=html.replace("__LOGIN_ID__", self.identity),
        )

    def _json(self, route, payload):
        route.fulfill(
            status=200,
            headers=self._headers("application/json; charset=utf-8"),
            body=json.dumps(payload),
        )

    def serve(self, route):
        request = route.request
        parsed = urlparse(request.url)
        query = parse_qs(parsed.query, keep_blank_values=True)
        method, path = request.method, parsed.path

        if path == "/ajax/userset.php" and (query.get("action") or [None])[0] == "goto":
            team = (query.get("idteam") or [""])[0]
            if team.isdigit() and team != "0":
                self.current = team
            return self._json(route, {"result": "ok"})

        if path == "/train.php":
            if self.mode == "unknown-base":
                return self._page(route, "train_unknown_base")
            return self._page(
                route,
                "train_ineligible" if self.current == WFT_AWAY else "train_eligible",
            )

        if path == "/roster.php":
            # The unknown-identity control navigates here: no other artifact
            # module fetches from this path, so "zero requests" stays literal
            # (the team4 saved-choice notice is gated to team4.php main).
            return self._page(route, "home")

        if path == "/team4.php":
            action = (query.get("action") or [""])[0]
            if action == "lineup":
                return self._page(route, "club" if self.current == WFT_AWAY else "home")
            if action == "form":
                if method == "POST":
                    self.posted = True
                    return route.fulfill(
                        status=200,
                        headers=self._headers("text/html; charset=utf-8"),
                        body="<!doctype html><title>ok</title>ok",
                    )
                return self._page(route, "form_saved" if self.posted else "form_empty")
            if action == "playerstats":
                if method == "POST" and "gamestat" in query:
                    return self._json(route, wft_stat_payload())
                if "gamelist" in query:
                    return self._json(
                        route,
                        {"list": [[WFT_GAME_ID, f"/game.php?id={WFT_GAME_ID}", "Синтетическая игра"]]},
                    )
                return self._page(route, "playerstats")
            # team4.php main — the non-Form start page of the sweep.
            return self._page(route, "home")

        # Anything else on slf.fm is answered by the site itself (404); only
        # non-slf.fm traffic is aborted by the fallback route.
        route.fulfill(
            status=404,
            headers=self._headers("text/plain; charset=utf-8"),
            body="not found",
        )


def wft_track_requests(page: Page):
    """Snapshot of every https://slf.fm request the page issues after this
    call — register AFTER navigation and BEFORE injecting the artifact, so the
    rows contain only traffic the artifact itself produced."""
    rows = []

    def record(request):
        if request.url.startswith("https://slf.fm"):
            rows.append({
                "method": request.method,
                "url": request.url,
                "post": request.post_data,
                "headers": {name.lower(): value for name, value in request.headers.items()},
            })

    page.on("request", record)
    return rows


def wft_weekly_rows(rows):
    """Traffic of weekly-form-training.js: every cache-busted GET (its
    appendCacheBuster is the only `_=timestamp` producer in the bundle) plus
    its POSTs. Document loads, the team4 saved-choice notice fetch and other
    unbusted reads are not coordinator traffic and are excluded."""
    weekly = []
    for row in rows:
        parsed = urlparse(row["url"])
        query = parse_qs(parsed.query, keep_blank_values=True)
        if row["method"] == "POST" or "_" in query:
            weekly.append({**row, "path": parsed.path, "query": query})
    return weekly


def wft_run_two_tab_sweep(browser: Browser):
    site = WeeklyFormSyntheticSite("sweep")
    context = browser.new_context(locale="ru-RU", service_workers="block")
    context.tracing.start(screenshots=True, snapshots=True, sources=True)
    site.attach(context)
    context.add_init_script(browser_init_script("success"))
    page_a = context.new_page()
    page_b = context.new_page()
    errors_a, errors_b = [], []
    page_a.on("pageerror", lambda error: errors_a.append(str(error)))
    page_b.on("pageerror", lambda error: errors_b.append(str(error)))
    try:
        # This case owns the clock of the whole context: install() before
        # navigation puts every page script and the artifact on it, and
        # pause_at() then FREEZES both tabs so the fresh-load wake start()
        # schedules stays pending instead of firing at load time (a running
        # fake clock still fires timers in real time).
        page_a.clock.install()
        # Start on a NON-Form page (team4.php main, synthetic new-dark markup):
        # the sweep must arm from any top-level slf.fm page, not a form page.
        page_a.goto("https://slf.fm/team4.php", wait_until="domcontentloaded")
        page_b.goto("https://slf.fm/team4.php", wait_until="domcontentloaded")
        # pause_at() takes an absolute time in SECONDS (parse_time multiplies
        # by 1000), hence the /1000; +1 s margin keeps tab B's slightly newer
        # fake clock from going past the target. The freeze happens AFTER the
        # fixture load, so the page itself still loads on a normal clock.
        page_a.clock.pause_at(page_a.evaluate("Date.now()") / 1000 + 1)
        rows_a = wft_track_requests(page_a)
        rows_b = wft_track_requests(page_b)
        inject_exact_artifact(page_a)
        inject_exact_artifact(page_b)
        # start() records the load as recent activity BEFORE waking, so the
        # 120 s quiet guard holds the very first sweep. Model real elapsed
        # time instead of bypassing the guard: the jump fires both tabs'
        # pending load wakes on a clock 121 s past the recorded stamp (the
        # guard sees 121 s of quiet and lets the sweep run), resume() puts
        # time back in motion for the polls below, and a focus wake — focus
        # never re-stamps activity, unlike visibilitychange — re-arms both
        # tabs at the advanced clock. The guard itself is untouched.
        page_a.clock.fast_forward(WFT_QUIET_MS)
        page_a.clock.resume()
        for page in (page_a, page_b):
            page.evaluate("window.dispatchEvent(new Event('focus'))")
        # Both tabs race the exclusive navigator.locks probe on their wake.
        wft_assert_two_tab_sweep(site, page_a, page_b, rows_a, rows_b)
        assert_clean_runtime(page_a, errors_a)
        assert_clean_runtime(page_b, errors_b)
        context.tracing.stop()
    except Exception:
        page_a.screenshot(
            path=str(ARTIFACTS / "weekly-form-training-cross-tab.png"), full_page=True
        )
        context.tracing.stop(path=str(ARTIFACTS / "weekly-form-training-cross-tab.zip"))
        raise
    finally:
        context.close()


def wft_assert_two_tab_sweep(site, page_a, page_b, rows_a, rows_b):
    # The sweep closes 'complete' only after every club reached a terminal
    # status AND the cycle-start team was restored; with the pre-rebuild
    # artifact no state ever appears and this wait times out (the RED signal).
    page_a.wait_for_function(WFT_PHASE_JS, arg=WFT_STATE_KEY, timeout=30000)
    page_a.wait_for_timeout(300)  # let the trailing request events land
    state = page_a.evaluate(WFT_STATE_JS, WFT_STATE_KEY)
    assert state and state.get("phase") == "complete", (
        "the weekly sweep must close complete after verified saves + restore, "
        f"state={state!r}"
    )

    weekly_a = wft_weekly_rows(rows_a)
    weekly_b = wft_weekly_rows(rows_b)
    writers = [(tab, rows) for tab, rows in (("A", weekly_a), ("B", weekly_b)) if rows]
    assert len(writers) == 1, (
        "the cross-tab navigator.locks election must elect exactly one writer; "
        f"tab A rows={len(weekly_a)}, tab B rows={len(weekly_b)}"
    )
    writer, rows = writers[0]
    loser = weekly_b if writer == "A" else weekly_a
    assert loser == [], f"the losing tab must not issue any coordinator request: {loser}"

    # One team switch at a time: visit HOME, switch to AWAY, restore HOME —
    # and every switch is followed by the lineup read that proves it landed.
    gotos = [row for row in rows if row["path"] == "/ajax/userset.php"]
    teams = [(row["query"].get("idteam") or [""])[0] for row in gotos]
    assert teams == [WFT_HOME, WFT_AWAY, WFT_HOME], (
        "switch sequence must be visit-then-restore of the cycle-start team, "
        f"got {teams} (tab {writer})"
    )
    for row in gotos:
        assert row["query"].get("action") == ["goto"] and row["query"].get("todo") == ["0"], row["query"]
        assert row["headers"].get("x-requested-with") == "XMLHttpRequest", row["headers"]
    for index, row in enumerate(rows):
        if row["path"] != "/ajax/userset.php":
            continue
        follower = rows[index + 1] if index + 1 < len(rows) else None
        assert (
            follower is not None
            and follower["path"] == "/team4.php"
            and follower["query"].get("action") == ["lineup"]
        ), (
            "each switch must be observed (lineup read) before the next one; "
            f"row {index}={row['url']} followed by {follower and follower['url']}"
        )

    # Exactly one training POST with the exact encoded body.
    posts = [
        row for row in rows
        if row["method"] == "POST" and row["url"] == "https://slf.fm/team4.php?action=form&date=1"
    ]
    assert len(posts) == 1, f"exactly one training POST in the whole election, got {len(posts)}"
    post = posts[0]
    assert post["post"] == WFT_FORM_POST_BODY, (
        "exact urlencoded body (three coach[] + observed coach_set label): "
        f"expected {WFT_FORM_POST_BODY!r}, got {post['post']!r}"
    )
    assert post["headers"].get("content-type", "").startswith("application/x-www-form-urlencoded"), (
        post["headers"]
    )

    gamestat_posts = [row for row in rows if row["method"] == "POST" and "gamestat" in row["query"]]
    assert len(gamestat_posts) == 1 and gamestat_posts[0]["post"] == WFT_GAMESTAT_POST_BODY, [
        (row["url"], row["post"]) for row in gamestat_posts
    ]

    # Form reads are pinned: initial read + pre-save recheck BEFORE the POST,
    # and exactly one fresh verification read AFTER it.
    form_gets = [
        (index, row) for index, row in enumerate(rows)
        if row["method"] == "GET" and row["path"] == "/team4.php"
        and row["query"].get("action") == ["form"]
    ]
    post_index = next(index for index, row in enumerate(rows) if row is post)
    before = [item for item in form_gets if item[0] < post_index]
    after = [item for item in form_gets if item[0] > post_index]
    assert len(before) == 2, [row["url"] for _, row in before]
    assert len(after) == 1, [row["url"] for _, row in after]

    # Restoration to the cycle-start team + the persisted sweep record.
    assert teams[-1] == WFT_HOME and site.current == WFT_HOME, (
        f"the site session must end on the cycle-start team, current={site.current}"
    )
    assert state.get("homeTeamId") == WFT_HOME and state.get("restorePending") is False, state
    assert state.get("lastCompletedAt", 0) > 0, state
    home = (state.get("clubs") or {}).get(WFT_HOME) or {}
    away = (state.get("clubs") or {}).get(WFT_AWAY) or {}
    assert home.get("status") == "verified" and home.get("reason") == "state-verified", home
    assert home.get("intendedPids") == ["101", "102", "103"], home
    assert home.get("observedExpiry") == "01/01/2099" and home.get("extensionProven") is True, home
    assert away.get("status") == "ineligible" and away.get("reason") == "capacity", away

    # Forced focus/visibility wakes after completion must not re-arm a save:
    # the due gate keeps the weekly cadence and the election stays decided.
    before_counts = (len(wft_weekly_rows(rows_a)), len(wft_weekly_rows(rows_b)))
    for page in (page_a, page_b):
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page_a.wait_for_timeout(1500)
    after_counts = (len(wft_weekly_rows(rows_a)), len(wft_weekly_rows(rows_b)))
    assert after_counts == before_counts, (
        f"no coordinator traffic after forced wakes: {before_counts} -> {after_counts}"
    )
    all_posts = [
        row for row in wft_weekly_rows(rows_a) + wft_weekly_rows(rows_b)
        if row["method"] == "POST" and row["url"] == "https://slf.fm/team4.php?action=form&date=1"
    ]
    assert len(all_posts) == 1, "no duplicate training POST after forced focus/visibility wakes"


def wft_run_identity_control(browser: Browser):
    # Unknown identity -> zero requests. Same new-dark admission markup as the
    # sweep page; only foot_login_id differs (77777 != 6945).
    site = WeeklyFormSyntheticSite("identity", identity="77777")
    context = browser.new_context(locale="ru-RU", service_workers="block")
    site.attach(context)
    context.add_init_script(browser_init_script("success"))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        page.goto("https://slf.fm/roster.php?id=18280", wait_until="domcontentloaded")
        rows = wft_track_requests(page)
        inject_exact_artifact(page)  # version check: the artifact really ran
        page.wait_for_timeout(1500)
        traffic = [row for row in rows if not row["url"].endswith("/favicon.ico")]
        assert traffic == [], (
            "a foreign-identity page must not issue a single request after "
            f"injection (zero-write control): {traffic}"
        )
        assert page.evaluate(WFT_STATE_JS, WFT_STATE_KEY) is None, (
            "a foreign-identity page must not write weekly state"
        )
        assert_clean_runtime(page, errors)
    except Exception:
        page.screenshot(
            path=str(ARTIFACTS / "weekly-form-training-identity-control.png"), full_page=True
        )
        raise
    finally:
        context.close()


def wft_run_unknown_base_control(browser: Browser):
    # Unknown base level -> blocked with zero POST. The sweep still switches to
    # each club (that is how it reads the page) and restores home in finally.
    site = WeeklyFormSyntheticSite("unknown-base")
    context = browser.new_context(locale="ru-RU", service_workers="block")
    site.attach(context)
    context.add_init_script(browser_init_script("success"))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        # Same clock treatment as the sweep: the fresh-load wake stays pending
        # while the clock is frozen, so the 120 s quiet guard is modelled
        # (not bypassed) and the blocked sweep runs at the advanced clock.
        page.clock.install()
        page.goto("https://slf.fm/team4.php", wait_until="domcontentloaded")
        page.clock.pause_at(page.evaluate("Date.now()") / 1000 + 1)
        rows = wft_track_requests(page)
        inject_exact_artifact(page)
        page.clock.fast_forward(WFT_QUIET_MS)
        page.clock.resume()
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        page.wait_for_function(WFT_PHASE_JS, arg=WFT_STATE_KEY, timeout=30000)
        state = page.evaluate(WFT_STATE_JS, WFT_STATE_KEY)
        assert state, f"the blocked sweep must persist state, got {state!r}"
        weekly = wft_weekly_rows(rows)
        posts = [row for row in weekly if row["method"] == "POST"]
        assert posts == [], f"an unknown training-base schema must produce zero POSTs: {posts}"
        for club in (WFT_HOME, WFT_AWAY):
            record = (state.get("clubs") or {}).get(club) or {}
            assert record.get("status") == "blocked", (club, state)
            assert record.get("reason") == "current-column-missing", (club, state)
        assert state.get("phase") == "partial" and state.get("lastCompletedAt") == 0, state
        teams = [
            (row["query"].get("idteam") or [""])[0]
            for row in weekly if row["path"] == "/ajax/userset.php"
        ]
        assert teams and teams[-1] == WFT_HOME, (
            f"home must be restored even when every club blocks, got {teams}"
        )
        assert site.current == WFT_HOME, site.current
        assert_clean_runtime(page, errors)
    except Exception:
        page.screenshot(
            path=str(ARTIFACTS / "weekly-form-training-unknown-base-control.png"), full_page=True
        )
        raise
    finally:
        context.close()


def run_weekly_form_training_case(browser: Browser):
    """Disabled by #495; kept for reference for a future re-enable.

    Covers cross-tab writer election, the exact save contract, and the
    unknown-identity and unknown-base no-write controls.
    """
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    wft_run_two_tab_sweep(browser)
    wft_run_identity_control(browser)
    wft_run_unknown_base_control(browser)
    print(
        "[browser-e2e] passed: weekly-form-training-cross-tab "
        "(one writer, exact POST, verification read, restore, wake re-check; "
        "identity and unknown-base controls write nothing)"
    )


MANUAL_C = "20002"
MANUAL_FORM = "/team4.php?action=form&date=1"
MANUAL_MARKER = "slf_manual_form_fill_v1:6945"
MANUAL_INITIAL_DATE = "01/01/2020"
MANUAL_SAVED_DATE = "08/01/2030"
MANUAL_SERVER_DATE = formatdate(1893456000, usegmt=True)  # 01/01/2030 UTC
MANUAL_WINNERS = {WFT_HOME: ["101", "102", "103"], WFT_AWAY: ["202", "204", "205"]}
MANUAL_SUBMIT = parse_qs(WFT_FORM_POST_BODY)["coach_set"][0]


class ManualFormSyntheticSite(WeeklyFormSyntheticSite):
    """Same-origin authenticated site; POST response and later GET are separate."""

    def __init__(self, mode):
        super().__init__("sweep")
        self.control = mode
        self.saved = {}
        self.rows = []
        self.resume_stats = None

    def _headers(self, content_type):
        return {**super()._headers(content_type), "Date": MANUAL_SERVER_DATE}

    def _markup(self, template):
        return self.TEMPLATES[template].read_text(encoding="utf-8").replace("__LOGIN_ID__", self.identity)

    def _team(self):
        return (
            f'<div id="globalcontent" class="user-custom__team-{self.current}"></div>'
            f'<a class="fmc-navclub" href="/roster.php?id={self.current}">Клуб</a>'
        )

    def _players(self, html):
        if self.current == WFT_AWAY:
            for pid in range(101, 112):
                html = html.replace(str(pid), str(pid + 100))
        return html

    def _dashboard(self):
        html = self._players(self._markup("home"))
        start = html.index('<div class="fmc-tabs-host">')
        end = html.index("    <!-- Active team:", start)
        tabs = "".join(
            f"""<div data-team="{club}" class="{'b' if self.current == club else ''}"
                    onclick="setgo(this, {club}, 0, 0)">Клуб {club}</div>"""
            for club in (WFT_HOME, WFT_AWAY, MANUAL_C)
        )
        return (html[:start] + f'<div class="fmc-tabs-host"><div class="lt3 fmc-tabs">{tabs}</div></div>'
                + html[end:].replace(f"team-{WFT_HOME}", f"team-{self.current}")
                .replace(f"roster.php?id={WFT_HOME}", f"roster.php?id={self.current}")
                .replace("</body>", '<div class="team_general_calendar"></div></body>'))

    def _form(self, trio, *, frame_get):
        html = self._players(self._markup("form_empty"))
        html = html.replace(f"team-{WFT_HOME}", f"team-{self.current}")
        html = html.replace(f"roster.php?id={WFT_HOME}", f"roster.php?id={self.current}")
        if self.current == WFT_AWAY:
            html = html.replace("Игрок 201</a></td><td>9", "Игрок 201</a></td><td>5")
            html = html.replace("Игрок 205</a></td><td>5", "Игрок 205</a></td><td>9")
        control = self.control if frame_get else ""
        target = ' target="_top"' if control == "target" else ""
        html = html.replace('<form id="player_form">', f'<form id="player_form" method="post" action="{MANUAL_FORM}"{target}>')
        if trio:
            html = html.replace(MANUAL_INITIAL_DATE, MANUAL_SAVED_DATE)
            for pid in trio:
                html = html.replace(f'value="{pid}">', f'value="{pid}" checked>')
        if control == "covered":
            html = html.replace("</body>", '<div style="position:fixed;inset:0;z-index:2147483647"></div></body>')
        site_script = """
        <script>
        const form = document.getElementById('player_form');
        const submit = form.querySelector('[name=coach_set]');
        form.addEventListener('submit', event => parent.__manualNativeSubmits.push({
          club: CLUB, name: window.name, submitter: event.submitter === submit
        }));
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          form.addEventListener(type, event => {
            const el = event.target;
            if (el !== submit && el.name !== 'coach[]') return;
            const hit = document.elementFromPoint(event.clientX, event.clientY);
            parent.__manualEvents.push({
              club: CLUB, type, control: el === submit ? 'submit' : el.value,
              point: [event.clientX, event.clientY], hit: hit === el, trusted: event.isTrusted,
              time: parent.performance.now()
            });
          });
        }
        CANCEL
        </script>
        """
        site_script = site_script.replace("CLUB", json.dumps(self.current)).replace(
            "CANCEL", "submit.addEventListener('click', event => event.preventDefault());" if control == "canceled" else ""
        )
        return html.replace("</body>", site_script + "</body>")

    def _html(self, route, html):
        route.fulfill(status=200, headers=self._headers("text/html; charset=utf-8"), body=html)

    def serve(self, route):
        request = route.request
        parsed = urlparse(request.url)
        query = parse_qs(parsed.query, keep_blank_values=True)
        action = query.get("action", [""])[0]
        if parsed.path not in {"/team4.php", "/train.php", "/ajax/userset.php"}:
            return super().serve(route)
        row = dict(path=parsed.path, action=action, club=self.current, method=request.method,
                   navigation=request.is_navigation_request(), child=request.frame.parent_frame is not None,
                   body=parse_qs(request.post_data or "", keep_blank_values=True),
                   auth="manual_fixture=owner" in request.all_headers().get("cookie", ""))
        self.rows.append(row)
        if not row["auth"]:
            return route.fulfill(status=401)
        if parsed.path == "/ajax/userset.php" and action == "goto":
            row["destination"] = query["idteam"][0]
            self.current = row["destination"]
            return self._json(route, {"result": "ok"})
        if parsed.path == "/train.php":
            template = "train_ineligible" if self.current == MANUAL_C else "train_eligible"
            html = self._markup(template)
            if self.current == MANUAL_C:
                html = html.replace("<td>1</td><td>1</td>", "<td>2</td><td>1</td>")
            return self._html(route, html.replace("</body>", self._team() + "</body>"))
        if action == "form":
            trio = self.saved.get(self.current, [])
            if request.method == "POST":
                trio = row["body"].get("coach[]", [])
                self.saved[self.current] = trio
            elif self.control == "mismatch" and trio:
                trio = ["104", "105", "106"]
            row.update(trio=trio, date=MANUAL_SERVER_DATE,
                       site_date=MANUAL_SAVED_DATE if trio else MANUAL_INITIAL_DATE)
            return self._html(route, self._form(trio, frame_get=row["navigation"] and request.method == "GET"))
        if action == "playerstats":
            if "gamestat" in query and self.current == WFT_AWAY:
                scores = [10, 80, 20, 90, 100, 999, 5, 4, 3, 2, 1]
                payload = {"stat": [[pid] + [0] * 62 + [score] + [0] * 4 for pid, score in enumerate(scores, 201)]}
                if self.control == "stop":
                    # Keep club B between frame load and its first activation
                    # until Playwright presses the real top-page stop button.
                    self.resume_stats = lambda: self._json(route, payload)
                    return
                return self._json(route, payload)
            return super().serve(route)
        return self._html(route, self._dashboard())


def manual_form_posts(site):
    return [row for row in site.rows if row["action"] == "form" and row["method"] == "POST"]


def manual_wait_done(page, text):
    page.wait_for_function("text => window.__manualDone?.includes(text)", arg=text, timeout=45000)


def manual_assert_success(page, site, notice):
    manual_wait_done(page, "Исходный клуб восстановлен.")
    notice.get_by_text(MANUAL_SAVED_DATE, exact=True).wait_for(timeout=5000)
    posts = manual_form_posts(site)
    assert [row["club"] for row in posts] == [WFT_HOME, WFT_AWAY], site.rows
    for row in posts:
        club = row["club"]
        assert row["auth"] and row["child"] and row["navigation"], row
        assert row["body"] == {"coach[]": MANUAL_WINNERS[club], "coach_set": [MANUAL_SUBMIT]}, row
        later = site.rows[site.rows.index(row) + 1:]
        # Verification must precede the next club switch, so the final notice
        # refresh cannot accidentally satisfy the oracle for the home club.
        next_switch = next((idx for idx, item in enumerate(later) if item["action"] == "goto"), len(later))
        verification_reads = [
            item for item in later[:next_switch]
            if item["action"] == "form" and item["method"] == "GET" and not item["navigation"]
        ]
        assert verification_reads, later
        verify = verification_reads[0]
        assert not verify["navigation"] and verify["auth"] and verify["club"] == club, verify
        assert verify["trio"] == MANUAL_WINNERS[club] and verify["date"] == MANUAL_SERVER_DATE, verify
        assert verify["site_date"] == MANUAL_SAVED_DATE, verify
    switches = [row for row in site.rows if row["action"] == "goto"]
    assert [row["destination"] for row in switches] == [WFT_AWAY, MANUAL_C, WFT_HOME], switches
    restore_read = site.rows[site.rows.index(switches[-1]) + 1]
    assert restore_read["path"] == "/train.php" and restore_read["club"] == site.current == WFT_HOME, site.rows
    assert restore_read["auth"] and restore_read["method"] == "GET", restore_read
    assert not [row for row in site.rows if row["club"] == MANUAL_C and row["action"] == "form"], site.rows
    assert page.evaluate("window.__manualStatus.some(s => s.includes('проверено 2'))")
    native = page.evaluate("window.__manualNativeSubmits")
    assert [row["club"] for row in native] == [WFT_HOME, WFT_AWAY], native
    assert all(row["submitter"] and row["name"].startswith("slf-manual-form-run-") for row in native), native

    event_types = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]
    events = page.evaluate("window.__manualEvents")
    assert len(events) == 40, events
    for club in (WFT_HOME, WFT_AWAY):
        rows = [row for row in events if row["club"] == club]
        controls = []
        prior_click = None
        for idx in range(0, len(rows), 5):
            batch = rows[idx:idx + 5]
            assert [row["type"] for row in batch] == event_types, batch
            assert all(row["hit"] and not row["trusted"] and row["point"] == batch[0]["point"]
                       and row["control"] == batch[0]["control"] for row in batch), batch
            # Browser timers may be late under CI load; never allow firing
            # materially early, and leave slack above the 140 ms request.
            assert 55 <= batch[2]["time"] - batch[0]["time"] <= 3000, batch
            if prior_click is not None:
                assert batch[0]["time"] - prior_click >= 790, batch
            prior_click = batch[-1]["time"]
            controls.append(batch[0]["control"])
        assert sorted(controls[:-1]) == MANUAL_WINNERS[club] and controls[-1] == "submit", controls


def manual_assert_frame_guard(page, site):
    names = ["slf-manual-form-run-guard-control", "unmarked-control"]
    try:
        page.evaluate("""([names, url]) => {
            for (const name of names) {
                const frame = document.createElement('iframe');
                frame.name = name;
                frame.src = url;
                document.body.appendChild(frame);
            }
        }""", [names, MANUAL_FORM])
        # A provisional about:blank frame may not yet be named in Playwright.
        # Wait for the form document and the name before looking it up.
        page.wait_for_function("""([names, path]) => {
            const url = new URL(path, location.href).href;
            return names.every(name => Array.from(window.frames).some(
                child => child.name === name && child.location.href === url
            ));
        }""", arg=[names, MANUAL_FORM], timeout=10000)
        marked = page.frame(name=names[0])
        unmarked = page.frame(name=names[1])
        assert marked and unmarked
        for child in (marked, unmarked):
            child.wait_for_load_state("load", timeout=10000)
            # Late dynamic frames can miss the harness's DOMContentLoaded
            # injection. Ensure both controls execute the same built bytes.
            if not child.evaluate("window.__exactArtifactEvaluated === true"):
                child.add_script_tag(path=str(ARTIFACT))
        # App.start() requests native presets through the GM shim; the marked
        # child must neither start the app nor export the runtime version.
        assert marked.evaluate("""window.name.startsWith('slf-manual-form-run-') &&
            typeof window.SLF === 'undefined' && window.__slfRequests.length === 0""")
        unmarked.wait_for_function(
            "typeof window.SLF === 'object' && window.SLF?.versionInfo && window.__slfRequests.length > 0",
            timeout=10000,
        )
        assert unmarked.evaluate("window.SLF.versionInfo.scriptVersion") == EXPECTED_VERSION
        before = len(manual_form_posts(site))
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.request.frame == marked
            and urlparse(r.url).path == "/team4.php",
            timeout=10000,
        ) as submitted:
            marked.locator("#player_form input[name=coach_set]").click()
        assert submitted.value.ok
        [control_post] = manual_form_posts(site)[before:]
        assert control_post["navigation"] and control_post["child"] and control_post["club"] == WFT_HOME, control_post
        assert page.evaluate("window.__manualNativeSubmits.at(-1)") == {
            "club": WFT_HOME, "name": names[0], "submitter": True,
        }
    finally:
        page.evaluate("""names => document.querySelectorAll('iframe').forEach(frame => {
            if (names.includes(frame.name)) frame.remove();
        })""", names)


def run_manual_form_training_case(browser: Browser):
    # Inject exactly the built bytes on each document, including the actual
    # work iframe and its native POST response (not just a unit-test iframe).
    init = browser_init_script("success") + """
    window.__manualEvents = [];
    window.__manualNativeSubmits = [];
    window.__manualStatus = [];
    document.addEventListener('slf:manual-form-fill-status', e => __manualStatus.push(e.detail.text));
    document.addEventListener('slf:manual-form-fill-done', e => window.__manualDone = e.detail.text);
    const rawGet = GM_getValue, rawSet = GM_setValue;
    const marker = MARKER;
    window.GM_getValue = (key, fallback = '') =>
        key === marker ? (localStorage.getItem(key) ?? fallback) : rawGet(key, fallback);
    window.GM_setValue = (key, value) =>
        key === marker ? localStorage.setItem(key, value) : rawSet(key, value);
    document.addEventListener('DOMContentLoaded', () => {
        const script = document.createElement('script');
        script.textContent = ARTIFACT_BYTES;
        document.head.appendChild(script);
        window.__exactArtifactEvaluated = true;
    }, {once: true});
    """.replace("MARKER", json.dumps(MANUAL_MARKER)).replace(
        "ARTIFACT_BYTES", json.dumps(ARTIFACT.read_text(encoding="utf-8"))
    )
    for mode in ("success", "target", "canceled", "mismatch", "covered", "reload", "stop"):
        context = browser.new_context(locale="ru-RU", service_workers="block")
        try:
            context.add_cookies([{"name": "manual_fixture", "value": "owner", "url": "https://slf.fm"}])
            context.add_init_script(init)
            site = ManualFormSyntheticSite(mode)
            site.attach(context)
            page = context.new_page()
            page.set_default_timeout(10000)
            errors = []
            top_navigations = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.on("framenavigated", lambda frame: top_navigations.append(frame.url) if frame == page.main_frame else None)
            url = "https://slf.fm/team4.php"
            page.goto(url)
            assert_runtime_version(page)
            notice = page.locator("#slf-team4-form-saved-choice-notice")
            button = notice.get_by_role("button", name="Заполнить", exact=True)
            notice.get_by_text(MANUAL_INITIAL_DATE, exact=True).wait_for()
            button.wait_for()
            page.wait_for_timeout(300)
            assert [(r["action"], r["method"], r["navigation"]) for r in site.rows] == [
                ("", "GET", True), ("form", "GET", False),
            ], site.rows
            assert page.evaluate("key => !GM_getValue(key) && typeof window.SLFManualFormTraining === 'undefined'",
                                 MANUAL_MARKER)

            panel = page.locator("#slf-manual-form-training-panel")
            owner_clicks = """
                document.addEventListener('click', e => {
                    if (e.target.matches('.slf-form-fill-action')) window.__ownerClick = e.isTrusted;
                }, true);
            """
            page.evaluate(owner_clicks)
            if mode == "stop":
                with page.expect_request(
                    lambda r: r.method == "POST" and "gamestat" in r.url and site.current == WFT_AWAY,
                    timeout=30000,
                ):
                    button.click()
            else:
                button.click()
            assert page.evaluate("window.__ownerClick === true")
            panel.wait_for(state="visible")
            panel.locator("iframe").wait_for(state="visible")
            if mode == "stop":
                panel.get_by_role("button", name="Остановить", exact=True).click()
                assert site.resume_stats is not None
                site.resume_stats()
                manual_wait_done(page, "Остановлено: check-stop.")
                assert "Исходный клуб восстановлен." in page.evaluate("window.__manualDone")
                assert [r["club"] for r in manual_form_posts(site)] == [WFT_HOME], site.rows
                events = page.evaluate("window.__manualEvents")
                assert len(events) == 20 and all(e["club"] == WFT_HOME for e in events), events
                switches = [r for r in site.rows if r["action"] == "goto"]
                assert [r["destination"] for r in switches] == [WFT_AWAY, WFT_HOME], site.rows
                restore_read = site.rows[site.rows.index(switches[-1]) + 1]
                assert restore_read["path"] == "/train.php" and restore_read["auth"]
                assert restore_read["club"] == site.current == WFT_HOME, site.rows
            elif mode == "reload":
                page.wait_for_function("""key => {
                    const marker = JSON.parse(GM_getValue(key) || 'null');
                    return marker?.phase === 'editing' && marker.homeId !== marker.targetId;
                }""", arg=MANUAL_MARKER, timeout=30000)
                assert page.url == url and top_navigations == [url], top_navigations
                page.reload()
                recovery = notice.get_by_role("button", name="Вернуть исходный клуб", exact=True)
                recovery.wait_for()
                assert site.current == WFT_AWAY and len(manual_form_posts(site)) == 1, site.rows
                assert [r["destination"] for r in site.rows if r["action"] == "goto"] == [WFT_AWAY], site.rows
                recovery.click()
                manual_wait_done(page, "Исходный клуб восстановлен.")
                assert top_navigations == [url, url], top_navigations
                assert site.current == WFT_HOME and len(manual_form_posts(site)) == 1, site.rows
                assert [r["destination"] for r in site.rows if r["action"] == "goto"] == [WFT_AWAY, WFT_HOME], site.rows
            elif mode == "success":
                manual_assert_success(page, site, notice)
                manual_assert_frame_guard(page, site)
            else:
                expected = {
                    "target": "Остановлено: target.",
                    "covered": "Остановлено: check-covered-child.",
                    "canceled": "Сохранение не подтверждено:",
                    "mismatch": "Сохранение не подтверждено:",
                }[mode]
                manual_wait_done(page, expected)
                assert len(manual_form_posts(site)) == (1 if mode == "mismatch" else 0), site.rows
                clicks = page.evaluate("__manualEvents.filter(e => e.control === 'submit' && e.type === 'click')")
                assert len(clicks) == (1 if mode in {"canceled", "mismatch"} else 0), clicks
                assert not [r for r in site.rows if r["action"] == "goto"], site.rows
                assert "Исходный клуб восстановлен." in page.evaluate("window.__manualDone")
            if mode != "reload":
                assert page.url == url and top_navigations == [url], top_navigations
            panel.wait_for(state="detached")
            assert page.evaluate("key => !GM_getValue(key)", MANUAL_MARKER)
            assert_clean_runtime(page, errors)
            print(f"[browser-e2e] passed: manual-form-training/{mode}", flush=True)
        finally:
            context.close()


def main():
    cases = [
        ("owned-live", "/game.php?id=e2e-owned&fixture=owned", "success", assert_owned_live),
        ("owned-api-offline", "/game.php?id=e2e-offline&fixture=owned", "offline", assert_offline_bootstrap),
        ("foreign-live", "/game.php?id=e2e-foreign&fixture=foreign", "success", assert_foreign_live),
        ("finished-match", "/game.php?id=e2e-finished&fixture=finished", "success", assert_finished_match),
        ("finished-ambiguous", "/game.php?id=e2e-finished-ambiguous&fixture=finished", "success", assert_finished_ambiguous),
        ("finished-g3", "/game.php?id=e2e-finished-g3&fixture=finished-g3", "success", assert_finished_g3),
        ("finished-g3-pending", "/game.php?id=e2e-finished-g3p&fixture=finished-g3-pending", "success", assert_finished_g3_pending),
        ("incomplete-match", "/game.php?id=e2e-incomplete&fixture=incomplete", "success", assert_incomplete_match),
        ("team-tactic", "/team4.php?action=tactic", "success", assert_tactic_page),
        ("transfer-page", "/transfers.php", "success", assert_transfer_page),
        ("fm2026-priority-apply", "/game.php?id=e2e-fm2026-prio&fixture=fm2026", "success", assert_fm2026_priority_apply),
        ("fm2026-priority-readback", "/game.php?id=e2e-fm2026-prio&fixture=fm2026", "success", assert_fm2026_priority_readback),
        ("fm2026-lab-ready", "/game.php?id=e2e-fm2026-a&fixture=fm2026", "success", assert_fm2026_lab_ready),
        ("fm2026-priority-release", "/game.php?id=e2e-fm2026-prio&fixture=fm2026", "success", assert_fm2026_priority_release),
        ("fm2026-compact-recommendation", "/game.php?id=e2e-fm2026-prio&fixture=fm2026", "success", assert_fm2026_compact_recommendation),
        ("fm2026-compact-different-preset-actionable", "/game.php?id=e2e-fm2026-prio&fixture=fm2026", "success",
         lambda page: assert_fm2026_compact_recommendation(page, preset="Guardiola_PositionalSiege_v11"), "Guardiola_PositionalSiege_v11"),
        ("fm2026-compact-unavailable-preset-rejected", "/game.php?id=e2e-fm2026-prio&fixture=fm2026", "success",
         lambda page: assert_fm2026_compact_recommendation(page, preset=RETIRED_PRESET_ID), RETIRED_PRESET_ID),
        ("fm2026-compact-unavailable-current-no-op", "/game.php?id=e2e-fm2026-prio&fixture=fm2026", "success",
         lambda page: assert_fm2026_compact_recommendation(
             page, preset=RETIRED_PRESET_ID, current_preset=RETIRED_PRESET_ID), RETIRED_PRESET_ID),
        ("hybrid-priority-preflight-rejects-button-lane", "/game.php?id=e2e-hybrid-prio&fixture=fm2026", "success", assert_hybrid_priority_preflight_rejects_button_lane),
        ("hybrid-priority-checkbox-authoritative-apply", "/game.php?id=e2e-hybrid-prio&fixture=fm2026", "success", assert_hybrid_priority_checkbox_authoritative_apply),
        ("hybrid-lab-priority-free-genome-ready", "/game.php?id=e2e-hybrid-lab&fixture=fm2026", "success", assert_hybrid_lab_ready_priority_free_genome),
        ("lab-exposure-finished-parse", "/game.php?id=e2e-owned&fixture=owned", "success", assert_lab_exposure_finished_parse),
    ]

    with fixture_server() as base_url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        try:
            for case in cases:
                run_case(browser, base_url, *case)
            # 2026-12-09 (#495): weekly form training is disabled at its App.start() entry point;
            # the case asserts auto-start behavior that no longer exists. Machinery kept for a future re-enable.
            # run_weekly_form_training_case(browser)
            run_manual_form_training_case(browser)
        finally:
            browser.close()

    print(f"[browser-e2e] passed all: cases={len(cases) + 1} version={EXPECTED_VERSION}")


if __name__ == "__main__":
    main()
