// Team Management: manual one-click form training (#499)
// Owner-initiated only: one trusted click on the Team4 form notice fills every
// eligible club inside a visible same-origin iframe work area with human-paced
// synthetic clicks on the live form controls and the site's native submit.
// Every save is independently verified by a fresh authenticated form GET and
// the original active club is restored and verified. No background timer, no
// automatic run, no fetch-based save, no new permissions, no top-level
// navigation. No page-global export is provided.

const SLFManualFormTraining = (() => {
    'use strict';

    const EXPECTED_USER_ID = '6945';
    const LOCK_NAME = 'slf:weekly-form-training:v1';
    const MARKER_KEY = `slf_manual_form_fill_v1:${EXPECTED_USER_ID}`;
    const ORIGIN = 'https://slf.fm';
    const FORM_URL = '/team4.php?action=form&date=1';
    const LINEUP_URL = '/team4.php?action=lineup';
    const TRAIN_TEAM_URL = '/train.php?action=team';
    const PLAYERSTATS_URL = '/team4.php?action=playerstats';
    const GAMELIST_URL = '/team4.php?action=playerstats&team_id=&season=0&gamelist&gametype%5B%5D=3';
    const GAMESTAT_URL = '/team4.php?action=playerstats&team_id=&season=0&gamestat';
    const PANEL_ID = 'slf-manual-form-training-panel';
    const FRAME_TIMEOUT_MS = 15000;
    const PHASES = Object.freeze(['discovered', 'switchPending', 'editing', 'submitPending', 'restoring']);

    let busy = false;
    let stopRequested = false;
    let currentRun = null;
    let statusText = '';
    let finalStatusText = '';
    let panel = null;
    let frame = null;
    let frameGeneration = 0;
    let activationChain = Promise.resolve();

    function report(code, detail) {
        try {
            if (detail === undefined) console.warn(`[SLF Manual Form Training] ${code}`);
            else console.warn(`[SLF Manual Form Training] ${code}`, detail);
        } catch (_) {}
    }

    function errorCode(error) {
        return String(error && (error.code || error.name) || 'error');
    }

    function wft() {
        return SLFWeeklyFormTraining.read;
    }

    function isTopLevel() {
        try { return window.top === window; } catch (_) { return false; }
    }

    function isWriterOrigin() {
        try { return location.origin === ORIGIN; } catch (_) { return false; }
    }

    function isTeam4MainPage() {
        try {
            if (!/^\/team4\.php$/i.test(location.pathname || '')) return false;
            return !new URLSearchParams(location.search || '').get('action');
        } catch (_) { return false; }
    }

    function parseHtml(text) {
        return new DOMParser().parseFromString(String(text || ''), 'text/html');
    }

    function scriptText(doc) {
        try { return [...doc.scripts].map(script => script.textContent || '').join('\n'); } catch (_) { return ''; }
    }

    function identityOkIn(doc) {
        const read = wft();
        if (!read) return false;
        try {
            if (read.identityOkFromHtml(scriptText(doc))) return true;
        } catch (_) {}
        try { return read.identityOkFromHtml(doc.documentElement.outerHTML); } catch (_) { return false; }
    }

    function identityOk() {
        return identityOkIn(document);
    }

    function matchDayFromDocument(doc) {
        const read = wft();
        try { return read.readMatchDayFromText(scriptText(doc)); } catch (_) { return { known: false }; }
    }

    function newRunId() {
        return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }

    // ---------------------------------------------------------------------
    // Durable run marker (GM storage). A marker never authorizes a submit or a
    // new run: a stale marker only offers guarded restore.
    // ---------------------------------------------------------------------
    function gmGet(key, fallback) {
        try { if (typeof GM_getValue === 'function') return GM_getValue(key, fallback); } catch (_) {}
        return fallback;
    }

    function gmSet(key, value) {
        try {
            if (typeof GM_setValue === 'function') { GM_setValue(key, value); return true; }
        } catch (_) {}
        return false;
    }

    function isValidMarker(value) {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
        if (value.v !== 1) return false;
        if (String(value.userId) !== EXPECTED_USER_ID) return false;
        if (typeof value.runId !== 'string' || !/^[A-Za-z0-9_-]{6,64}$/.test(value.runId)) return false;
        if (!PHASES.includes(value.phase)) return false;
        for (const key of ['homeId', 'targetId']) {
            if (typeof value[key] !== 'string' || !/^\d+$/.test(value[key]) || value[key] === '0') return false;
        }
        if (!Number.isFinite(value.startedAt) || value.startedAt <= 0) return false;
        if (!Number.isInteger(value.rev) || value.rev < 0) return false;
        return true;
    }

    function markerStatus() {
        let raw;
        try {
            if (typeof GM_getValue !== 'function') return { status: 'unavailable' };
            raw = GM_getValue(MARKER_KEY, '');
        } catch (_) {
            return { status: 'unavailable' };
        }
        if (raw === '' || raw === null || raw === undefined) return { status: 'missing' };
        let value = raw;
        if (typeof raw === 'string') {
            try { value = JSON.parse(raw); } catch (_) { return { status: 'malformed' }; }
        }
        if (!isValidMarker(value)) return { status: 'malformed' };
        return { status: 'ok', marker: value };
    }

    function writeMarker(marker) {
        marker.rev = (Number(marker.rev) || 0) + 1;
        const serialized = JSON.stringify(marker);
        if (!gmSet(MARKER_KEY, serialized)) throw new Error('marker-write');
        if (gmGet(MARKER_KEY, '') !== serialized) throw new Error('marker-readback');
    }

    function persistRunMarker(run) {
        const marker = {
            v: 1,
            userId: EXPECTED_USER_ID,
            runId: run.runId,
            phase: run.phase,
            homeId: String(run.homeId),
            targetId: String(run.targetId),
            startedAt: run.startedAt,
            rev: Number(run.rev) || 0
        };
        try {
            writeMarker(marker);
            run.rev = marker.rev;
            return true;
        } catch (_) {
            return false;
        }
    }

    function clearMarker() {
        if (!gmSet(MARKER_KEY, '')) return false;
        return gmGet(MARKER_KEY, '') === '';
    }

    // ---------------------------------------------------------------------
    // Cross-tab lock. Same lock name as the weekly form training, so the two
    // can never mutate the same session concurrently.
    // ---------------------------------------------------------------------
    async function withLock(task) {
        if (typeof navigator === 'undefined' || !navigator.locks || typeof navigator.locks.request !== 'function') {
            return { ok: false, reason: 'locks-unavailable' };
        }
        let result = { ok: false, reason: 'lock-busy' };
        await navigator.locks.request(LOCK_NAME, { mode: 'exclusive', ifAvailable: true }, async lock => {
            if (!lock) return;
            result = { ok: true, acquired: true, value: await task() };
        });
        return result;
    }

    // ---------------------------------------------------------------------
    // Strict switcher evidence: duplicates, ambiguous active state and a
    // data-team / setgo argument mismatch stop the run before any action.
    // ---------------------------------------------------------------------
    function readSwitcherStrict(doc) {
        const nodes = [...doc.querySelectorAll('div.fmc-tabs-host > div.lt3.fmc-tabs > div[data-team]')];
        if (!nodes.length) return { ok: false, reason: 'switcher-empty' };
        const seen = new Set();
        const entries = [];
        for (const node of nodes) {
            const id = String(node.getAttribute('data-team') || '').trim();
            if (!/^\d+$/.test(id) || id === '0') return { ok: false, reason: 'switcher-id' };
            if (seen.has(id)) return { ok: false, reason: 'switcher-duplicate' };
            seen.add(id);
            const match = /setgo\s*\(\s*[^,]+,\s*(\d+)/.exec(String(node.getAttribute('onclick') || ''));
            if (!match || match[1] !== id) return { ok: false, reason: 'switcher-argument-mismatch' };
            entries.push({ id, active: node.classList.contains('b') });
        }
        const active = entries.filter(entry => entry.active);
        if (active.length !== 1) return { ok: false, reason: 'switcher-active-ambiguous' };
        return { ok: true, entries, activeId: active[0].id };
    }

    // ---------------------------------------------------------------------
    // Network reads (credentials included, never cached).
    // ---------------------------------------------------------------------
    async function getText(url) {
        const read = wft();
        try {
            const response = await fetch(url, { credentials: 'include', cache: 'no-store', redirect: 'follow' });
            const text = await response.text();
            return {
                ok: response.ok,
                status: response.status,
                text,
                serverNow: read ? read.parseDateHeader(response.headers.get('date')) : 0
            };
        } catch (_) {
            return { ok: false, status: 0, text: '', serverNow: 0 };
        }
    }

    async function postForm(url, body) {
        const read = wft();
        try {
            const response = await fetch(url, {
                method: 'POST',
                credentials: 'include',
                cache: 'no-store',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                body
            });
            const text = await response.text();
            return {
                ok: response.ok,
                status: response.status,
                text,
                serverNow: read ? read.parseDateHeader(response.headers.get('date')) : 0
            };
        } catch (_) {
            return { ok: false, status: 0, text: '', serverNow: 0 };
        }
    }

    // The one existing same-origin switch request. A JSON success is not team
    // proof: the fresh training-page read below is the only accepted evidence.
    async function switchTo(clubId) {
        const read = wft();
        try {
            await fetch(`/ajax/userset.php?action=goto&idteam=${encodeURIComponent(clubId)}&todo=0`, {
                method: 'GET',
                credentials: 'include',
                cache: 'no-store',
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            });
        } catch (_) {
            return { ok: false, reason: 'goto-transport' };
        }
        const fresh = await getText(TRAIN_TEAM_URL);
        if (!fresh.ok || !fresh.serverNow) return { ok: false, reason: 'verify-read' };
        if (!read.identityOkFromHtml(fresh.text)) return { ok: false, reason: 'verify-identity' };
        const doc = parseHtml(fresh.text);
        if (read.readActiveTeam(doc) !== clubId) return { ok: false, reason: 'verify-team' };
        return { ok: true, serverNow: fresh.serverNow, text: fresh.text, doc };
    }

    async function fetchTtdChain() {
        const read = wft();
        const page = await getText(PLAYERSTATS_URL);
        let serverNow = page.serverNow;
        if (!page.ok) return { ok: false, reason: 'playerstats-http', serverNow };
        let gids = [];
        const list = await getText(GAMELIST_URL);
        serverNow = list.serverNow || serverNow;
        if (list.ok) gids = read.extractGameIds(list.text);
        if (!gids.length) gids = read.extractGameIds(page.text);
        if (!gids.length) return { ok: false, reason: 'gamelist-empty', serverNow };
        const body = gids.map(gid => `gamechoice%5B%5D=${encodeURIComponent(gid)}`).join('&');
        const stat = await postForm(GAMESTAT_URL, body);
        serverNow = stat.serverNow || serverNow;
        if (!stat.ok) return { ok: false, reason: 'gamestat-http', serverNow };
        const parsed = read.parseTtdRows(stat.text);
        if (!parsed.ok) return { ok: false, reason: parsed.reason, serverNow };
        return { ok: true, rows: parsed.rows, serverNow };
    }

    // ---------------------------------------------------------------------
    // Visible same-origin iframe work area.
    // ---------------------------------------------------------------------
    function ensurePanel() {
        if (panel && panel.isConnected && frame && frame.isConnected) return panel;
        const existing = document.getElementById(PANEL_ID);
        if (existing) existing.remove();
        panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.setAttribute('style', 'position:fixed;top:16px;left:16px;z-index:2147483000;box-sizing:border-box;padding:8px;background:#181818;border:1px solid #555;border-radius:6px;box-shadow:0 4px 18px rgba(0,0,0,.5);color:#ddd;font:12px Verdana,Arial,sans-serif;');
        const head = document.createElement('div');
        head.setAttribute('style', 'display:flex;align-items:center;gap:10px;margin:0 0 6px;');
        const status = document.createElement('span');
        status.className = 'slf-mft-status';
        status.setAttribute('role', 'status');
        status.setAttribute('style', 'flex:1 1 auto;min-width:0;line-height:1.35;');
        status.textContent = statusText;
        const stop = document.createElement('button');
        stop.type = 'button';
        stop.className = 'slf-mft-stop';
        stop.textContent = 'Остановить';
        stop.setAttribute('style', 'flex:0 0 auto;padding:4px 10px;cursor:pointer;');
        stop.addEventListener('click', () => {
            stopRequested = true;
            emitStatus('Останавливаю после текущего шага…');
        });
        head.appendChild(status);
        head.appendChild(stop);
        const iframe = document.createElement('iframe');
        iframe.className = 'slf-mft-frame';
        iframe.title = 'Тренировка формы';
        iframe.setAttribute('style', 'display:block;width:min(1000px,calc(100vw - 56px));height:min(700px,calc(100vh - 120px));border:1px solid #444;background:#fff;');
        panel.appendChild(head);
        panel.appendChild(iframe);
        document.body.appendChild(panel);
        frame = iframe;
        return panel;
    }

    function removePanel() {
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        panel = null;
        frame = null;
    }

    function emitStatus(text, done = false) {
        statusText = String(text || '');
        if (panel) {
            const node = panel.querySelector('.slf-mft-status');
            if (node) node.textContent = statusText;
        }
        try {
            if (typeof CustomEvent !== 'function') return;
            const markerState = markerStatus().status;
            document.dispatchEvent(new CustomEvent('slf:manual-form-fill-status', {
                detail: {
                    text: statusText,
                    busy,
                    pendingRecovery: markerState === 'ok' || markerState === 'malformed',
                    done: Boolean(done)
                }
            }));
            if (done) {
                document.dispatchEvent(new CustomEvent('slf:manual-form-fill-done', { detail: { text: statusText } }));
            }
        } catch (_) {}
    }

    function progressText(index, total, outcomes) {
        const counts = { verified: 0, skipped: 0, blocked: 0, uncertain: 0 };
        for (const value of outcomes.values()) if (Object.hasOwn(counts, value)) counts[value] += 1;
        return `Клуб ${index + 1} из ${total} · проверено ${counts.verified} · пропущено ${counts.skipped} · заблокировано ${counts.blocked} · неясно ${counts.uncertain}`;
    }

    // ---------------------------------------------------------------------
    // Human pacing. Every wait is drawn independently and awaited in full.
    // ---------------------------------------------------------------------
    function randomBetween(min, max) {
        return min + Math.random() * (max - min);
    }

    function humanWait(min, max) {
        return new Promise(resolve => setTimeout(resolve, Math.round(randomBetween(min, max))));
    }

    function pageWait() {
        return humanWait(900, 2200);
    }

    function enqueue(task) {
        const next = activationChain.then(task, task);
        activationChain = next.then(() => undefined, () => undefined);
        return next;
    }

    // ---------------------------------------------------------------------
    // Iframe navigation with a generation counter: initial about:blank and
    // stale loads are ignored, and every load/error/timeout is bounded.
    // ---------------------------------------------------------------------
    function waitForFrameLoad(generation) {
        return new Promise(resolve => {
            if (!frame) { resolve({ ok: false, reason: 'frame-missing' }); return; }
            let settled = false;
            let timer = 0;
            const finish = value => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                frame.removeEventListener('load', onLoad);
                frame.removeEventListener('error', onError);
                resolve(value);
            };
            const onLoad = () => {
                if (generation !== frameGeneration) return;
                let doc;
                try { doc = frame.contentDocument; } catch (_) { return; }
                if (!doc || !doc.location || !doc.documentElement) return;
                if (doc.location.href === 'about:blank') return;
                finish({ ok: true, doc });
            };
            const onError = () => finish({ ok: false, reason: 'frame-error' });
            timer = setTimeout(() => finish({ ok: false, reason: 'frame-timeout' }), FRAME_TIMEOUT_MS);
            frame.addEventListener('load', onLoad);
            frame.addEventListener('error', onError);
        });
    }

    async function loadFrameDocument(run, clubId) {
        ensurePanel();
        if (!frame) return { ok: false, reason: 'frame-missing' };
        // The browsing-context name must exist before the helper document is
        // requested: the bundle guard in the build reads window.name and
        // returns early. Setting the element's name attribute after the
        // context already exists does not update window.name, so the context
        // name is assigned explicitly and a failure is fail-closed.
        const frameName = `slf-manual-form-run-${run.runId}-${clubId}`;
        // A connected iframe always has a browsing context in a browser; a DOM
        // without contentWindow has no context to name (VM harness) and keeps
        // the attribute only. A real assignment failure is fail-closed.
        const frameWindow = frame.contentWindow;
        if (frameWindow) {
            try { frameWindow.name = frameName; } catch (_) { return { ok: false, reason: 'frame-name' }; }
        }
        frame.setAttribute('name', frameName);
        frameGeneration += 1;
        const generation = frameGeneration;
        const wait = waitForFrameLoad(generation);
        try { frame.src = FORM_URL; } catch (_) { return { ok: false, reason: 'frame-src' }; }
        const loaded = await wait;
        if (!loaded.ok) return loaded;
        const doc = loaded.doc;
        let origin = '';
        try { origin = new URL(doc.location.href).origin; } catch (_) {}
        if (origin !== ORIGIN) return { ok: false, reason: 'frame-origin' };
        const read = wft();
        if (!identityOkIn(doc)) return { ok: false, reason: 'frame-identity' };
        if (read.readActiveTeam(doc) !== clubId) return { ok: false, reason: 'frame-team' };
        if (doc.querySelectorAll('#player_form').length !== 1) return { ok: false, reason: 'frame-player-form' };
        if (!doc.querySelector('div.need_base[data-base="1"]')) return { ok: false, reason: 'frame-need-base' };
        if (hasAmbiguousCoachForm(doc)) return { ok: false, reason: 'frame-form-ambiguous' };
        return { ok: true, doc };
    }

    // ---------------------------------------------------------------------
    // Humanized activation of one live control. Serialized, hit-tested from
    // both realms, and never performed invisibly.
    // ---------------------------------------------------------------------
    function isActivatable(element) {
        if (!element || !element.isConnected || element.disabled) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function eventInit(doc, x, y, extra) {
        return Object.assign({
            bubbles: true,
            cancelable: true,
            composed: true,
            view: doc.defaultView,
            clientX: x,
            clientY: y,
            screenX: x,
            screenY: y,
            button: 0,
            detail: 0
        }, extra || {});
    }

    function pointerOrMouse(doc, type, x, y, pointer, extra) {
        const view = doc.defaultView;
        if (!view) return null;
        const init = eventInit(doc, x, y, extra);
        if (pointer && typeof view.PointerEvent === 'function') {
            return new view.PointerEvent(type, Object.assign({ pointerId: 1, isPrimary: true, pointerType: 'mouse' }, init));
        }
        if (typeof view.MouseEvent === 'function') return new view.MouseEvent(type, init);
        return null;
    }

    function dispatchPress(element, x, y) {
        const doc = element.ownerDocument;
        const events = [
            ['pointerover', true, { buttons: 0 }],
            ['mouseover', false, { buttons: 0 }],
            ['pointerdown', true, { buttons: 1 }],
            ['mousedown', false, { buttons: 1 }]
        ];
        for (const [type, pointer, extra] of events) {
            const event = pointerOrMouse(doc, type, x, y, pointer, extra);
            if (event) element.dispatchEvent(event);
        }
    }

    // Returns true when the single cancelable click kept its default action.
    function dispatchReleaseClick(element, x, y) {
        const doc = element.ownerDocument;
        for (const [type, pointer, extra] of [
            ['pointerup', true, { buttons: 0 }],
            ['mouseup', false, { buttons: 0 }]
        ]) {
            const event = pointerOrMouse(doc, type, x, y, pointer, extra);
            if (event) element.dispatchEvent(event);
        }
        const click = pointerOrMouse(doc, 'click', x, y, false, { buttons: 0, detail: 1 });
        if (!click) return false;
        return element.dispatchEvent(click);
    }

    function activateControl(resolve, expected) {
        return enqueue(async () => {
            if (stopRequested || document.hidden) return { ok: false, reason: 'stop' };
            const initial = resolve();
            if (!isActivatable(initial)) return { ok: false, reason: 'control' };
            try { initial.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) { return { ok: false, reason: 'scroll' }; }
            await humanWait(350, 900);
            if (stopRequested || document.hidden) return { ok: false, reason: 'stop' };
            const element = resolve();
            if (!element || element !== initial || !isActivatable(element)) return { ok: false, reason: 'control-changed' };
            const rect = element.getBoundingClientRect();
            const x = Math.round(rect.left + rect.width / 2);
            const y = Math.round(rect.top + rect.height / 2);
            const childDoc = element.ownerDocument;
            const childHit = typeof childDoc.elementFromPoint === 'function' ? childDoc.elementFromPoint(x, y) : null;
            if (!(childHit === element || (childHit && element.contains(childHit)))) {
                return { ok: false, reason: 'covered-child' };
            }
            const frameRect = frame.getBoundingClientRect();
            const parentX = frameRect.left + (frame.clientLeft || 0) + x;
            const parentY = frameRect.top + (frame.clientTop || 0) + y;
            const parentHit = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(parentX, parentY) : null;
            // The frame point must land on the frame itself: any other element
            // (panel header, overlay, foreign node) covers the control.
            if (parentHit !== frame) return { ok: false, reason: 'covered-parent' };
            dispatchPress(element, x, y);
            await humanWait(60, 140);
            if (stopRequested || document.hidden) return { ok: false, reason: 'stop' };
            const keptDefault = dispatchReleaseClick(element, x, y);
            if (expected === 'navigation') return { ok: true, canceled: !keptDefault };
            const want = Boolean(expected && expected.checked);
            if (element.checked !== want) return { ok: false, reason: 'no-change' };
            return { ok: true };
        });
    }

    // ---------------------------------------------------------------------
    // Form evidence and one-shot submit.
    // ---------------------------------------------------------------------
    function winnerControl(doc, pid) {
        const list = [...doc.querySelectorAll('#player_form input[type=checkbox]')]
            .filter(element => !element.disabled
                && String(element.value) === pid
                && (element.name === 'coach[]' || element.classList.contains('coachd')));
        return list.length === 1 ? list[0] : null;
    }

    function checkedNonTarget(doc, intended) {
        const allowed = new Set(intended);
        const list = [...doc.querySelectorAll('#player_form input[type=checkbox]')]
            .filter(element => element.checked && !element.disabled && !allowed.has(String(element.value)));
        return list[0] || null;
    }

    function submitterControl(doc) {
        const form = doc.querySelector('#player_form');
        if (!form) return null;
        const list = [...form.querySelectorAll('input[type=submit][name="coach_set"]')].filter(element => !element.disabled);
        return list.length === 1 ? list[0] : null;
    }

    // Unrelated page forms are allowed, but no OTHER form may carry coach
    // controls: that would make the native submit payload ambiguous.
    function hasAmbiguousCoachForm(doc) {
        for (const form of doc.querySelectorAll('form')) {
            if (form.id === 'player_form') continue;
            if (form.querySelector('[name="coach[]"], [name="coach_set"]')) return true;
        }
        return false;
    }

    // Browser-successful controls of the form (form.elements already includes
    // controls associated through the form="" attribute).
    function successfulControls(form, submitter) {
        const entries = [];
        for (const element of form.elements) {
            const tag = String(element.tagName || '').toLowerCase();
            const type = String(element.type || '').toLowerCase();
            if (element.disabled) continue;
            if (element.closest && element.closest('fieldset[disabled]')) continue;
            const name = String(element.name || '');
            if (!name) continue;
            if (tag === 'fieldset' || tag === 'output' || tag === 'object') continue;
            if (tag === 'button' || (tag === 'input' && ['submit', 'reset', 'button', 'image'].includes(type))) {
                if (element === submitter && tag === 'input' && type === 'submit') entries.push({ name, value: String(element.value) });
                continue;
            }
            if (tag === 'input' && (type === 'checkbox' || type === 'radio')) {
                if (element.checked) entries.push({ name, value: String(element.value) });
                continue;
            }
            if (tag === 'select') {
                for (const option of element.options) {
                    if (option.selected && !option.disabled) entries.push({ name, value: String(option.value) });
                }
                continue;
            }
            if (tag === 'input' && type === 'file') continue;
            entries.push({ name, value: String(element.value) });
        }
        return entries;
    }

    function assertFormDocument(doc, intended) {
        const playerForms = [...doc.querySelectorAll('#player_form')];
        if (playerForms.length !== 1) return { ok: false, reason: 'player-form' };
        const form = playerForms[0];
        if (String(form.tagName || '').toLowerCase() !== 'form') return { ok: false, reason: 'player-form-not-form' };
        if (hasAmbiguousCoachForm(doc)) return { ok: false, reason: 'form-ambiguous' };
        const submitters = [...form.querySelectorAll('input[type=submit][name="coach_set"]')].filter(element => !element.disabled);
        if (submitters.length !== 1) return { ok: false, reason: 'submitter' };
        const submitter = submitters[0];
        // Effective submission attributes: submitter overrides win over form.
        const effectiveAction = submitter.formAction || form.action;
        const effectiveMethod = submitter.formMethod || form.method;
        const effectiveEnctype = submitter.formEnctype || form.enctype;
        const effectiveTarget = submitter.formTarget || form.target;
        let action;
        try { action = new URL(effectiveAction, doc.baseURI); } catch (_) { return { ok: false, reason: 'action' }; }
        if (action.origin !== ORIGIN || !/^\/team4\.php/.test(action.pathname)) return { ok: false, reason: 'action-target' };
        if (String(effectiveMethod || '').toLowerCase() !== 'post') return { ok: false, reason: 'method' };
        if (String(effectiveEnctype || '').toLowerCase() !== 'application/x-www-form-urlencoded') return { ok: false, reason: 'enctype' };
        const target = String(effectiveTarget || '').toLowerCase();
        if (target && target !== '_self') return { ok: false, reason: 'target' };
        const base = doc.querySelector('base[target]');
        if (base) {
            const baseTarget = String(base.getAttribute('target') || '').toLowerCase();
            if (baseTarget && baseTarget !== '_self') return { ok: false, reason: 'base-target' };
        }
        const winners = [];
        for (const pid of intended) {
            const control = winnerControl(doc, pid);
            if (!control) return { ok: false, reason: 'winner-control' };
            if (!control.checked) return { ok: false, reason: 'winner-not-checked' };
            winners.push(control);
        }
        const successful = successfulControls(form, submitter);
        const coach = successful.filter(entry => entry.name === 'coach[]').map(entry => entry.value);
        const coachSet = successful.filter(entry => entry.name === 'coach_set');
        if (coach.length !== 3 || new Set(coach).size !== 3) return { ok: false, reason: 'coach-values' };
        if (!intended.every(pid => coach.includes(pid))) return { ok: false, reason: 'coach-mismatch' };
        if (coachSet.length !== 1 || coachSet[0].value !== String(submitter.value)) return { ok: false, reason: 'coach-set' };
        if (successful.some(entry => entry.name !== 'coach[]' && entry.name !== 'coach_set')) return { ok: false, reason: 'extra-fields' };
        return { ok: true, form, submitter, winners };
    }

    async function preSubmitAssert(run, clubId, doc, intended) {
        const read = wft();
        if (currentRun !== run) return { ok: false, reason: 'run-changed' };
        if (stopRequested) return { ok: false, reason: 'stop' };
        if (document.hidden) return { ok: false, reason: 'hidden' };
        if (!frame || frame.contentDocument !== doc) return { ok: false, reason: 'frame-changed' };
        // Team evidence comes from the live iframe document and the fresh
        // training-page read below. The parent dashboard DOM is stale after an
        // AJAX session switch (the page is never re-rendered by setgo), so it
        // must not be used as active-team evidence here.
        if (read.readActiveTeam(doc) !== clubId) return { ok: false, reason: 'frame-team' };
        if (!identityOk()) return { ok: false, reason: 'identity' };
        const train = await getText(TRAIN_TEAM_URL);
        if (!train.ok || !train.serverNow) return { ok: false, reason: 'train-read' };
        if (!read.identityOkFromHtml(train.text)) return { ok: false, reason: 'train-identity' };
        const trainDoc = parseHtml(train.text);
        if (read.readActiveTeam(trainDoc) !== clubId) return { ok: false, reason: 'train-team' };
        const eligibility = read.parseEligibility(trainDoc);
        if (!eligibility.eligible) return { ok: false, reason: 'eligibility' };
        const guard = read.matchGuard(read.readMatchDayFromText(train.text), train.serverNow);
        if (!guard.safe) return { ok: false, reason: guard.reason };
        if (stopRequested || document.hidden) return { ok: false, reason: 'stop' };
        return assertFormDocument(doc, intended);
    }

    async function verifySaved(clubId, intended) {
        const read = wft();
        const response = await getText(FORM_URL);
        if (!response.ok) return { ok: false, reason: 'verify-http' };
        if (!response.serverNow) return { ok: false, reason: 'verify-clock' };
        if (!read.identityOkFromHtml(response.text)) return { ok: false, reason: 'verify-identity' };
        const doc = parseHtml(response.text);
        if (read.readActiveTeam(doc) !== clubId) return { ok: false, reason: 'verify-team' };
        const values = read.readFormValues(doc);
        const checked = [...new Set([...doc.querySelectorAll('#player_form input.coachd:checked, #player_form input[name="coach[]"]:checked')]
            .map(element => String(element.value || '').trim())
            .filter(Boolean))];
        if (checked.length !== 3 || !intended.every(pid => checked.includes(pid))) return { ok: false, reason: 'verify-checked' };
        if (!values.expiry || !read.expiryIsFuture(values.expiry, response.serverNow)) return { ok: false, reason: 'verify-expiry' };
        return { ok: true, expiry: values.expiry.raw, serverNow: response.serverNow };
    }

    async function fillAndSubmit(run, clubId, doc, intended) {
        for (let guard = 0; guard < 40; guard += 1) {
            if (!checkedNonTarget(doc, intended)) break;
            const result = await activateControl(() => checkedNonTarget(doc, intended), { checked: false });
            if (!result.ok) return { ok: false, reason: `uncheck-${result.reason}` };
            await humanWait(450, 1200);
        }
        for (const pid of intended) {
            const control = winnerControl(doc, pid);
            if (!control) return { ok: false, reason: 'winner-control' };
            if (control.checked) continue;
            const result = await activateControl(() => winnerControl(doc, pid), { checked: true });
            if (!result.ok) return { ok: false, reason: `check-${result.reason}` };
            await humanWait(450, 1200);
        }
        const checked = [...doc.querySelectorAll('#player_form input[type=checkbox]')].filter(element => element.checked).map(element => String(element.value));
        const unique = new Set(checked);
        if (checked.length !== 3 || unique.size !== 3 || !intended.every(pid => unique.has(pid))) {
            return { ok: false, reason: 'trio' };
        }
        const assertion = await preSubmitAssert(run, clubId, doc, intended);
        if (!assertion.ok) return { ok: false, reason: assertion.reason };
        run.phase = 'submitPending';
        if (!persistRunMarker(run)) return { ok: false, reason: 'marker' };
        // At most one activation of the real submitter; the navigation wait is
        // registered BEFORE the click so no new document can be missed.
        frameGeneration += 1;
        const navigation = waitForFrameLoad(frameGeneration);
        const click = await activateControl(() => submitterControl(doc), 'navigation');
        if (!click.ok) return { ok: false, reason: `submit-${click.reason}` };
        if (click.canceled) return { ok: false, uncertain: true, reason: 'submit-canceled' };
        const loaded = await navigation;
        if (!loaded.ok) return { ok: false, uncertain: true, reason: `submit-${loaded.reason}` };
        const verified = await verifySaved(clubId, intended);
        if (!verified.ok) return { ok: false, uncertain: true, reason: verified.reason };
        return { ok: true, expiry: verified.expiry };
    }

    // ---------------------------------------------------------------------
    // Restore: never blind. Only a fresh read that shows the expected target
    // (or home) allows one switch home; anything else keeps the marker.
    // ---------------------------------------------------------------------
    async function restoreHome(run) {
        run.phase = 'restoring';
        if (!persistRunMarker(run)) return { ok: false, reason: 'marker', active: '' };
        const read = wft();
        const fresh = await getText(TRAIN_TEAM_URL);
        if (!fresh.ok || !fresh.serverNow) return { ok: false, reason: 'restore-read', active: '' };
        if (!read.identityOkFromHtml(fresh.text)) return { ok: false, reason: 'restore-identity', active: '' };
        const active = read.readActiveTeam(parseHtml(fresh.text));
        if (!active) return { ok: false, reason: 'restore-active', active: '' };
        if (active === run.homeId) return { ok: true, active };
        if (active !== run.targetId) return { ok: false, reason: 'restore-ambiguous', active };
        await pageWait();
        const switched = await switchTo(run.homeId);
        if (!switched.ok) return { ok: false, reason: 'restore-switch', active };
        return { ok: true, active: run.homeId };
    }

    // ---------------------------------------------------------------------
    // The owner-initiated run.
    // ---------------------------------------------------------------------
    function validateFillRequest(event) {
        if (!event || event.isTrusted !== true) return { ok: false, reason: 'untrusted' };
        if (!isTopLevel()) return { ok: false, reason: 'not-top' };
        if (!isWriterOrigin()) return { ok: false, reason: 'origin' };
        if (!isTeam4MainPage()) return { ok: false, reason: 'page' };
        const read = wft();
        if (!read) return { ok: false, reason: 'facade' };
        if (!read.isNewDarkDesign(document)) return { ok: false, reason: 'design' };
        if (!identityOk()) return { ok: false, reason: 'identity' };
        const switcher = readSwitcherStrict(document);
        if (!switcher.ok) return switcher;
        const active = read.readActiveTeam(document);
        if (!active || active !== switcher.activeId) return { ok: false, reason: 'active-team' };
        const guard = read.matchGuard(matchDayFromDocument(document), Date.now());
        if (!guard.safe) return { ok: false, reason: guard.reason };
        const clubs = [active, ...switcher.entries.map(entry => entry.id).filter(id => id !== active)];
        return { ok: true, home: active, clubs };
    }

    function runExclusive(task) {
        busy = true;
        stopRequested = false;
        finalStatusText = '';
        return task()
            .catch(error => report('task-failed', errorCode(error)))
            .finally(() => {
                busy = false;
                currentRun = null;
                const text = finalStatusText || statusText;
                if (text) emitStatus(text, true);
            });
    }

    function requestFill(event) {
        const guard = validateFillRequest(event);
        if (!guard.ok) { report('fill-rejected', guard.reason); return; }
        if (busy) { report('fill-busy'); return; }
        const marker = markerStatus();
        if (marker.status === 'unavailable') {
            report('fill-storage-unavailable');
            emitStatus('Хранилище расширения недоступно — заполнение не запущено.');
            return;
        }
        if (marker.status === 'malformed') {
            report('fill-malformed-marker');
            emitStatus('Маркер восстановления повреждён: нажмите «Сбросить маркер».');
            return;
        }
        if (marker.status === 'ok') {
            report('fill-pending-marker');
            emitStatus('Есть незавершённый запуск: сначала верните исходный клуб.');
            return;
        }
        void runExclusive(() => runFill(guard));
    }

    async function runFill(guard) {
        const read = wft();
        const run = {
            runId: newRunId(),
            homeId: guard.home,
            targetId: guard.home,
            phase: 'discovered',
            startedAt: Date.now(),
            rev: 0
        };
        currentRun = run;
        const returnScrollY = Number(window.scrollY) || 0;
        const outcomes = new Map();
        let markerWritten = false;
        let currentClub = guard.home;
        let uncertainClub = '';
        let unsettled = '';
        let restore = { ok: false, reason: 'not-started', active: '' };
        let markerCleared = false;
        try {
            const locked = await withLock(async () => {
                const stored = markerStatus();
                if (stored.status !== 'missing') { unsettled = `marker-${stored.status}`; return; }
                const initial = await getText(TRAIN_TEAM_URL);
                if (!initial.ok || !initial.serverNow) { unsettled = 'initial-read'; return; }
                if (!read.identityOkFromHtml(initial.text)) { unsettled = 'initial-identity'; return; }
                if (read.readActiveTeam(parseHtml(initial.text)) !== guard.home) { unsettled = 'initial-team'; return; }
                const initialGuard = read.matchGuard(read.readMatchDayFromText(initial.text), initial.serverNow);
                if (!initialGuard.safe) { unsettled = initialGuard.reason; return; }
                if (!persistRunMarker(run)) { unsettled = 'marker'; return; }
                markerWritten = true;
                // The lock covers the club loop AND the final restore/marker
                // clear: a recovery in another tab can never interleave
                // session switches or marker writes with this run.
                try {
                    for (let index = 0; index < guard.clubs.length; index += 1) {
                        if (stopRequested) { unsettled = 'stopped'; break; }
                        const clubId = guard.clubs[index];
                        emitStatus(progressText(index, guard.clubs.length, outcomes));
                        run.targetId = clubId;
                        if (clubId !== currentClub) {
                            run.phase = 'switchPending';
                            if (!persistRunMarker(run)) { unsettled = 'marker'; break; }
                            await pageWait();
                            const switched = await switchTo(clubId);
                            if (!switched.ok) { unsettled = switched.reason; break; }
                            currentClub = clubId;
                        }
                        const train = await getText(TRAIN_TEAM_URL);
                        if (!train.ok || !train.serverNow) { unsettled = 'train-read'; break; }
                        if (!read.identityOkFromHtml(train.text)) { unsettled = 'train-identity'; break; }
                        const trainDoc = parseHtml(train.text);
                        if (read.readActiveTeam(trainDoc) !== clubId) { unsettled = 'train-team'; break; }
                        const matchGuard = read.matchGuard(read.readMatchDayFromText(train.text), train.serverNow);
                        if (!matchGuard.safe) { unsettled = matchGuard.reason; break; }
                        const eligibility = read.parseEligibility(trainDoc);
                        if (eligibility.blocked) {
                            outcomes.set(clubId, 'blocked');
                            unsettled = `eligibility-${eligibility.reason}`;
                            break;
                        }
                        if (!eligibility.eligible) { outcomes.set(clubId, 'skipped'); continue; }
                        const lineup = await getText(LINEUP_URL);
                        if (!lineup.ok || !read.identityOkFromHtml(lineup.text)) { unsettled = 'lineup-read'; break; }
                        const lineupDoc = parseHtml(lineup.text);
                        if (read.readActiveTeam(lineupDoc) !== clubId) { unsettled = 'lineup-team'; break; }
                        const xi = read.parseLineupPids(lineupDoc);
                        if (!xi.ok) { outcomes.set(clubId, 'blocked'); await pageWait(); continue; }
                        await pageWait();
                        const frameDoc = await loadFrameDocument(run, clubId);
                        if (!frameDoc.ok) { outcomes.set(clubId, 'blocked'); unsettled = `frame-${frameDoc.reason}`; break; }
                        const values = read.readFormValues(frameDoc.doc);
                        if (!values.formMap || values.formReason) { outcomes.set(clubId, 'blocked'); unsettled = 'form-map'; break; }
                        const missingForm = xi.pids.filter(pid => !Number.isFinite(values.formMap.get(pid)));
                        if (missingForm.length) { outcomes.set(clubId, 'blocked'); unsettled = 'form-incomplete'; break; }
                        const ttd = await fetchTtdChain();
                        if (!ttd.ok) { outcomes.set(clubId, 'blocked'); await pageWait(); continue; }
                        const ranked = read.rankCandidates(xi.pids, values.formMap, ttd.rows);
                        if (!ranked.ok) { outcomes.set(clubId, 'blocked'); await pageWait(); continue; }
                        run.phase = 'editing';
                        if (!persistRunMarker(run)) { unsettled = 'marker'; break; }
                        const saved = await fillAndSubmit(run, clubId, frameDoc.doc, ranked.three);
                        if (saved.ok) { outcomes.set(clubId, 'verified'); }
                        else {
                            if (saved.uncertain) { outcomes.set(clubId, 'uncertain'); uncertainClub = clubId; }
                            else outcomes.set(clubId, 'blocked');
                            unsettled = saved.reason;
                            break;
                        }
                    }
                } finally {
                    try { restore = await restoreHome(run); } catch (_) { restore = { ok: false, reason: 'restore-error', active: '' }; }
                    if (restore.ok) markerCleared = clearMarker();
                }
            });
            if (locked && !locked.ok && !unsettled) unsettled = locked.reason;
        } finally {
            const parts = [];
            if (uncertainClub) parts.push(`Сохранение не подтверждено: клуб ${uncertainClub}.`);
            else if (unsettled) parts.push(`Остановлено: ${unsettled}.`);
            if (markerWritten) {
                if (restore.ok && markerCleared) parts.push('Исходный клуб восстановлен.');
                else if (restore.ok) parts.push('Исходный клуб восстановлен, но маркер восстановления не удалён — нажмите «Вернуть исходный клуб».');
                else parts.push(`Исходный клуб НЕ восстановлен (активен ${restore.active || 'неизвестный'}) — нажмите «Вернуть исходный клуб».`);
            } else {
                parts.push('Запуск не начался.');
            }
            try { window.scrollTo(0, returnScrollY); } catch (_) {}
            removePanel();
            finalStatusText = parts.join(' ');
        }
    }

    // ---------------------------------------------------------------------
    // Recovery: guarded restore only. Never ranks and never saves.
    // ---------------------------------------------------------------------
    function requestRecovery(event) {
        if (!event || event.isTrusted !== true) { report('recovery-untrusted'); return; }
        if (!isTopLevel() || !isWriterOrigin() || !isTeam4MainPage()) { report('recovery-page'); return; }
        if (busy) { report('recovery-busy'); return; }
        const status = markerStatus();
        if (status.status === 'missing') { report('recovery-no-marker'); return; }
        void runExclusive(() => runRecovery(status.status === 'ok' ? status.marker : null));
    }

    async function runRecovery(expectedMarker) {
        const locked = await withLock(async () => {
            const status = markerStatus();
            if (status.status !== 'ok' || !status.marker) {
                finalStatusText = 'Маркер восстановления отсутствует или повреждён: автоматическое восстановление остановлено.';
                return;
            }
            const marker = status.marker;
            if (expectedMarker && marker.runId !== expectedMarker.runId) {
                finalStatusText = 'Маркер восстановления изменился: повторите действие.';
                return;
            }
            const read = wft();
            if (!read.isNewDarkDesign(document) || !identityOk()) {
                finalStatusText = `Исходный клуб: ${marker.homeId}. Восстановление остановлено: страница или владелец не подтверждены.`;
                return;
            }
            const switcher = readSwitcherStrict(document);
            if (!switcher.ok) {
                finalStatusText = `Исходный клуб: ${marker.homeId}. Восстановление остановлено: ${switcher.reason}.`;
                return;
            }
            const active = read.readActiveTeam(document);
            if (!active || active !== switcher.activeId) {
                finalStatusText = `Исходный клуб: ${marker.homeId}. Восстановление остановлено: активный клуб не подтверждён.`;
                return;
            }
            if (active !== marker.targetId && active !== marker.homeId) {
                finalStatusText = `Исходный клуб: ${marker.homeId}. Восстановление остановлено: активен неизвестный клуб ${active}.`;
                return;
            }
            const run = {
                runId: marker.runId,
                homeId: marker.homeId,
                targetId: marker.targetId,
                phase: marker.phase,
                startedAt: marker.startedAt,
                rev: marker.rev
            };
            const restore = await restoreHome(run);
            if (!restore.ok) {
                finalStatusText = `Исходный клуб: ${marker.homeId}. Восстановление не подтверждено (активен ${restore.active || 'неизвестный'}) — повторите позже.`;
                return;
            }
            if (!clearMarker()) {
                finalStatusText = 'Исходный клуб восстановлен, но маркер восстановления не удалось очистить.';
                return;
            }
            finalStatusText = 'Исходный клуб восстановлен.';
        });
        if (locked && !locked.ok) {
            report('recovery-lock', locked.reason);
            finalStatusText = finalStatusText || 'Восстановление не запущено: занято другим окном.';
        }
    }

    // Reset of a malformed marker only: it never switches clubs, ranks or
    // saves, and it refuses to touch a valid marker (that one needs recovery).
    function requestResetMarker(event) {
        if (!event || event.isTrusted !== true) { report('reset-untrusted'); return; }
        if (!isTopLevel() || !isWriterOrigin() || !isTeam4MainPage()) { report('reset-page'); return; }
        if (busy) { report('reset-busy'); return; }
        void runExclusive(() => runResetMarker());
    }

    async function runResetMarker() {
        const locked = await withLock(async () => {
            const status = markerStatus();
            if (status.status === 'ok') {
                finalStatusText = `Маркер указывает на клуб ${status.marker.homeId}: используйте «Вернуть исходный клуб»; маркер не сброшен.`;
                return;
            }
            if (status.status === 'missing') {
                finalStatusText = 'Маркер восстановления отсутствует: сбрасывать нечего.';
                return;
            }
            if (status.status !== 'malformed') {
                finalStatusText = 'Хранилище расширения недоступно: маркер не сброшен.';
                return;
            }
            if (!clearMarker()) {
                finalStatusText = 'Повреждённый маркер найден, но удалить его не удалось.';
                return;
            }
            finalStatusText = 'Повреждённый маркер сброшен. Активный клуб — тот, что показывает страница; заполнение не запускалось.';
        });
        if (locked && !locked.ok) {
            report('reset-lock', locked.reason);
            finalStatusText = finalStatusText || 'Сброс маркера не запущен: занято другим окном.';
        }
    }

    // Synchronous state for the notice.
    function describeState() {
        const marker = markerStatus();
        return {
            busy,
            pendingRecovery: marker.status === 'ok',
            malformedMarker: marker.status === 'malformed',
            storageUnavailable: marker.status === 'unavailable'
        };
    }

    return { requestFill, requestRecovery, requestResetMarker, describeState };
})();
