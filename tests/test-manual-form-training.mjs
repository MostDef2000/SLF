#!/usr/bin/env node
// VM regressions using the real coordinator and WFT facade. The browser suite
// separately proves selectors, hit testing and actual HTML form navigation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = name => readFileSync(new URL(`../src/modules/team-management/${name}.js`, import.meta.url), 'utf8');
const weekly = source('weekly-form-training');
const manual = source('manual-form-training');
const KEY = 'slf_manual_form_fill_v1:6945';
const LOCK = 'slf:weekly-form-training:v1';
const ORIGIN = 'https://slf.fm';
const FORM = '/team4.php?action=form&date=1';
const TRAIN = '/train.php?action=team';
const GAMESTAT = '/team4.php?action=playerstats&team_id=&season=0&gamestat';
const gotoClub = id => `/ajax/userset.php?action=goto&idteam=${id}&todo=0`;
const NOW = Date.UTC(2030, 0, 1);
const SERVER_DATE = new Date(NOW).toUTCString();
const ID = 'let foot_login_id = 6945;';
const MATCH = 'var fm_md_today = null; var fm_md_next = null;';
const HOME = '18280', AWAY = '20001', OTHER = '20002';
const XI = Array.from({ length: 11 }, (_, i) => String(101 + i));
const WINNERS = ['101', '104', '102'];
const SWITCHER = 'div.fmc-tabs-host > div.lt3.fmc-tabs > div[data-team]';
const PLAYER_LINK = 'a[href*="player.php?action=view&id="]';
const SUBMIT = 'input[type=submit][name="coach_set"]';
const CHECKBOXES = '#player_form input[type=checkbox]';
const CHECKED = '#player_form input.coachd:checked, #player_form input[name="coach[]"]:checked';
const TRUSTED = { isTrusted: true };
const IDLE_STATE = { busy: false, pendingRecovery: false, malformedMarker: false, storageUnavailable: false };
const VALID_MARKER = {
    v: 1, userId: '6945', runId: 'prior-run', phase: 'submitPending',
    homeId: HOME, targetId: AWAY, startedAt: NOW - 90 * 86400000, rev: 8,
};

function node(attrs = {}, queries = {}, props = {}) {
    const listeners = new Map();
    return {
        getAttribute: name => attrs[name] ?? null,
        classList: { contains: cls => (attrs.class || '').split(' ').includes(cls) },
        querySelectorAll(selector) {
            const result = queries[selector];
            return typeof result === 'function' ? result() : result || [];
        },
        querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
        addEventListener(type, cb) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(cb);
        },
        removeEventListener(type, cb) { listeners.get(type)?.delete(cb); },
        dispatchEvent(event) {
            for (const cb of listeners.get(event.type) || []) cb(event);
            return true;
        },
        appendChild(el) { el.parentNode = this; el.isConnected = true; },
        removeChild(el) { el.parentNode = null; el.isConnected = false; },
        setAttribute(name, value) { attrs[name] = value; },
        ...props,
    };
}

function tab(id, active, arg = id) {
    return node({ 'data-team': id, class: active ? 'b' : '', onclick: `setgo(this, ${arg}, 0, 0)` });
}

function player(pid) {
    return node({ href: `/player.php?action=view&id=${pid}` });
}

function statRow(pid, value) {
    const row = Array(68).fill(0);
    row[0] = Number(pid);
    row[63] = value;
    return row;
}

function statRows() {
    // Two ties at the ТТД cutoff, and a ПОСЛЕ tie at the top-five cutoff.
    // Sixth starter and reserve would win if incorrectly allowed to compete.
    return [...XI.map((pid, i) => statRow(pid, [25, 20, 20, 21, 20, 999][i] ?? 2)), statRow('199', 9999)];
}

function mount(options = {}) {
    const session = options.session ?? { active: options.active || HOME, marker: options.marker ?? '', locks: new Set() };
    let hit = null;
    let frame, stopButton;
    let lockHeld = false;
    const requests = [], writes = [], reads = [], locks = [], submits = [], status = [], warnings = [];
    const frameLoads = [], controlClicks = [], markerClears = [];
    let done;
    const finished = new Promise(resolve => { done = resolve; });
    const documents = new Map();
    const saved = new Map();
    const geometry = { left: 10, top: 10, width: 10, height: 10 };
    const eventTypes = class {
        constructor(type, props) { Object.assign(this, { type, ...props }); }
    };
    function doc(club, { train = false, form = false, live = false, foreign = false, checked = [], expiry = '01/01/2020' } = {}) {
        const scripts = [{ textContent: `${foreign ? ID.replace('6945', '7') : ID} ${MATCH}` }];
        const current = node({ class: options.unknownSchema ? '' : 'is-current' }, {}, { cellIndex: 1 });
        const capacity = node({}, {}, {
            textContent: String((club === HOME ? options.homeCapacity : undefined) ?? options.capacity ?? 3),
        });
        const row = node({}, {}, { textContent: 'Тренировки формы игроков', children: [node(), capacity] });
        const trainTable = node({}, { 'tr': [row], 'th,td': [current] });
        const pitch = node({}, { [PLAYER_LINK]: XI.toReversed().map(player) });
        const head = node({}, {}, { children: [node(), node({}, {}, { textContent: 'ПОСЛЕ' })] });
        // 102/103 tie for third by both ТТД and ПОСЛЕ; 105/106 tie for fifth
        // by ПОСЛЕ. Reverse fixture ordering to expose unstable tie-breaking.
        const formRows = [...XI, '199'].map((pid, i) => node({}, { [PLAYER_LINK]: [player(pid)] }, {
            children: [node(), node({}, {}, { textContent: String([10, 9, 9, 7, 5, 5, 3, 2, 1, 0, -1, 99][i]) })],
        })).reverse();
        const expiryNode = node({}, {}, { textContent: expiry });
        const table = node({}, { tr: [head, ...formRows] });
        const checkboxes = XI.map(pid => node({ type: 'checkbox', value: pid, class: 'coachd' }, {}, {
            tagName: 'INPUT', name: 'coach[]', type: 'checkbox', value: pid, checked: checked.includes(pid),
        }));
        const submitter = node({ value: 'Сохранить' }, {}, {
            tagName: 'INPUT', type: 'submit', name: 'coach_set', value: 'Сохранить',
        });
        const extra = [];
        const fields = [...checkboxes, submitter];
        const formNode = node({}, {
            [SUBMIT]: [submitter],
            'input[name="coach_set"][type="submit"]': [submitter],
            'input[name="coach[]"], input.coachd': checkboxes,
            'input.coachd:checked, input[name="coach[]"]:checked, input.coachd[checked], input[name="coach[]"][checked]':
                () => checkboxes.filter(el => el.checked),
            '.coach_expire': [expiryNode],
            table: [table],
        }, { id: 'player_form', tagName: 'FORM', elements: fields,
            method: 'post', action: ORIGIN + FORM, target: '', enctype: 'application/x-www-form-urlencoded' });
        if (live) options.edit?.({ form: formNode, submitter, checkboxes, fields, extra });
        const document = node({}, {
            '#globalcontent': [node({}, {}, { className: `user-custom__team-${club}` })],
            '.fmc-navclub[href*="/roster.php?id="]': [node({ href: `/roster.php?id=${club}` })],
            '.fm-topbar, .fm-stage, .content-ui__wrapper': [node()],
            [SWITCHER]: options.tabs || [tab(HOME, club === HOME), tab(AWAY, club === AWAY), tab(OTHER, club === OTHER)],
            '.fcpitch': [pitch],
            'table.tt-base': train ? [trainTable] : [],
            '#player_form': form ? [formNode] : [],
            'form': form ? [formNode, ...extra] : [],
            [CHECKBOXES]: checkboxes,
            [CHECKED]: () => checkboxes.filter(el => el.checked && el.name === 'coach[]'),
            'div.need_base[data-base="1"]': form ? [node()] : [],
        }, {
            body: node({ class: options.dark === false ? '' : 'dark-theme' }), scripts,
            documentElement: { outerHTML: scripts[0].textContent },
            location: { href: ORIGIN + FORM }, baseURI: ORIGIN + FORM,
            defaultView: { MouseEvent: eventTypes, PointerEvent: eventTypes },
            elementFromPoint: () => hit,
        });
        for (const control of [...checkboxes, submitter]) {
            Object.assign(control, {
                ownerDocument: document, isConnected: true, getBoundingClientRect: () => geometry,
                scrollIntoView: () => { hit = control; },
                dispatchEvent(event) {
                    if (event.type !== 'click') return true;
                    controlClicks.push({ club, control: control.name, value: control.value });
                    if (control !== submitter) { control.checked = !control.checked; return true; }
                    submits.push({ club, lockHeld, payload: fields.filter(el => el.checked).map(el => el.value),
                        marker: JSON.parse(session.marker) });
                    if (options.canceled) return false;
                    saved.set(club, submits.at(-1).payload);
                    navigateFrame();
                    return true;
                },
            });
        }
        return document;
    }

    function navigateFrame() {
        const club = session.active;
        queueMicrotask(() => {
            frame.contentDocument = doc(club, { form: true, live: true, checked: saved.get(club) });
            frame.dispatchEvent({ type: 'load' });
        });
    }

    const document = doc(session.active, { foreign: options.foreign });
    document.elementFromPoint = () => frame;
    document.getElementById = () => null;
    document.createElement = tag => {
        const el = node({}, {}, { getBoundingClientRect: () => geometry });
        if (tag === 'iframe') {
            frame = el;
            Object.defineProperty(el, 'src', { set(url) {
                frameLoads.push({ url, club: session.active });
                navigateFrame();
            } });
        }
        if (tag === 'button') stopButton = el;
        return el;
    };
    document.addEventListener('slf:manual-form-fill-done', e => done(e.detail.text));
    document.addEventListener('slf:manual-form-fill-status', e => status.push(e.detail.text));

    function response(text, date = SERVER_DATE) {
        return { ok: true, status: 200, text: async () => text, headers: { get: key => key === 'date' ? date : null } };
    }
    async function fetch(url, opts) {
        const request = { url, opts, active: session.active, lockHeld };
        requests.push(request);
        if (options.beforeFetch) await options.beforeFetch(request);
        if (url.startsWith('/ajax/userset.php')) {
            session.active = new URL(url, ORIGIN).searchParams.get('idteam');
            return response('{}');
        }
        if (url.includes('&gamestat')) return response(JSON.stringify(options.stats ?? { stat: statRows() }));
        if (url.includes('&gamelist')) return response(JSON.stringify({ list: [
            [9012, '/game.php?id=9012'], [9001, '/game.php?id=9001'],
        ] }));
        if (url === '/team4.php?action=playerstats') return response('');
        const foreign = url === TRAIN && options.drift;
        const text = `${foreign ? ID.replace('6945', '7') : ID} ${MATCH}\n<!-- response ${requests.length} -->`;
        // The switch changes the session, but its first TRAIN read can still
        // contradict it. A later restore read sees the actual session.
        const active = options.contradictorySwitch && url === TRAIN && requests.at(-2)?.url === gotoClub(AWAY)
            ? HOME : session.active;
        documents.set(text, doc(active, {
            train: url === TRAIN, form: url === FORM,
            checked: options.wrongTrio ? ['101', '105', '107'] : saved.get(active),
            expiry: options.oldExpiry ? '01/01/2020' : '08/01/2030',
        }));
        return response(text, url === FORM ? options.verificationDate : undefined);
    }

    const lockAPI = {
        async request(name, opts, cb) {
            locks.push([name, opts.mode, opts.ifAvailable]);
            if (options.lock === 'acquisition-aborted') throw new DOMException('lock request aborted', 'AbortError');
            if (options.lock === 'busy' || session.locks.has(name)) return cb(null);
            session.locks.add(name);
            lockHeld = true;
            try { return await cb({ name }); } finally {
                lockHeld = false;
                session.locks.delete(name);
            }
        },
    };
    const location = new URL(options.url || ORIGIN + '/team4.php');
    const world = {
        document, location, fetch, URL, URLSearchParams,
        Date: class extends Date {
            constructor(...args) { super(...(args.length ? args : [options.clientNow ?? NOW])); }
            static now() { return options.clientNow ?? NOW; }
        },
        navigator: options.lock === 'unavailable' ? {} : { locks: lockAPI },
        Math: Object.assign(Object.create(Math), { random: () => 0.5 }),
        // Navigation is completed by explicit load events. Advance only
        // pacing delays; the frame watchdog must be cancelable, not immediate.
        setTimeout: (cb, delay) => delay === 15000 ? 1 : queueMicrotask(cb),
        clearTimeout() {},
        CustomEvent: eventTypes,
        DOMParser: class { parseFromString(text) { return documents.get(text); } },
        console: { warn: (...args) => warnings.push(args.join(' ')) },
        GM_getValue(key, fallback) {
            assert.equal(key, KEY);
            if (options.storage === 'throws') throw new Error('marker storage unavailable');
            reads.push(session.marker || fallback);
            return session.marker || fallback;
        },
        GM_setValue(key, value) {
            assert.equal(key, KEY);
            writes.push(value);
            if (value === '') markerClears.push({ lockHeld, active: session.active });
            if (!options.dropWrites) session.marker = value;
        },
    };
    if (options.storage === 'missing') delete world.GM_getValue;
    world.window = world;
    world.top = options.child ? {} : world;
    vm.createContext(world);
    vm.runInContext(weekly + '\n' + manual, world);
    const api = vm.runInContext('SLFManualFormTraining', world);
    return {
        world, api, requests, locks, writes, reads, submits, status, warnings, finished,
        frameLoads, controlClicks, markerClears,
        clickStop() {
            assert.equal(stopButton?.textContent, 'Остановить');
            stopButton.dispatchEvent({ type: 'click', ...TRUSTED });
        },
        state: () => ({ ...api.describeState() }),
        stored: () => session.marker,
        active: () => session.active,
    };
}

let count = 0;
async function scenario(name, task) {
    await task();
    count++;
    console.log(`PASS ${name}`);
}

const oneClub = { tabs: [tab(HOME, true)] };
async function completed(run, action = 'requestFill') {
    run.api[action](TRUSTED);
    assert.equal(run.state().busy, true);
    const result = await run.finished;
    assert.equal(run.state().busy, false);
    return result;
}
function inert(run) {
    for (const row of [run.requests, run.locks, run.writes, run.submits]) assert.deepEqual(row, []);
}

await scenario('idle, untrusted fill/recovery and no page-global export', () => {
    const run = mount();
    inert(run);
    assert.deepEqual(run.reads, []);
    assert.equal(run.world.SLFManualFormTraining, undefined);
    run.api.requestFill({ isTrusted: false });
    run.api.requestRecovery({ isTrusted: false });
    inert(run);
    assert.deepEqual(run.reads, []);
    assert.deepEqual(run.state(), IDLE_STATE);
});

for (const [reason, opts] of Object.entries({
    origin: { url: 'https://example.test/team4.php' },
    page: { url: `${ORIGIN}/team4.php?action=form` },
    design: { dark: false },
    identity: { foreign: true },
    'not-top': { child: true },
    'switcher-duplicate': { tabs: [tab(HOME, true), tab(HOME, false)] },
    'switcher-active-ambiguous': { tabs: [tab(HOME, true), tab(AWAY, true)] },
    'switcher-argument-mismatch': { tabs: [tab(HOME, true), tab(AWAY, false, OTHER)] },
})) {
    await scenario(`admission: ${reason} rejected before any action`, () => {
        const run = mount(opts);
        run.api.requestFill(TRUSTED);
        inert(run);
        assert.match(run.warnings.join('\n'), new RegExp(`fill-rejected ${reason}$`));
    });
}

for (const [name, marker, malformedMarker] of [
    ['bad JSON', '{broken', true],
    ['bad schema', JSON.stringify({ ...VALID_MARKER, targetId: 20001 }), true],
    ['stale valid', JSON.stringify(VALID_MARKER), false],
]) {
    await scenario(`marker precludes a new run: ${name}`, () => {
        const run = mount({ marker });
        inert(run);
        assert.deepEqual(run.state(), { ...IDLE_STATE, pendingRecovery: !malformedMarker, malformedMarker });
        run.api.requestFill(TRUSTED);
        inert(run);
        assert.equal(run.stored(), marker);
    });
}

await scenario('malformed marker blocks fill; trusted reset clears it under the lock without site activity', async () => {
    const marker = '{broken';
    const run = mount({ marker });
    run.api.requestFill(TRUSTED);
    inert(run);
    assert.ok(run.reads.length > 0 && run.reads.every(value => value === marker));
    assert.match(run.status.at(-1), /Маркер восстановления повреждён: нажмите «Сбросить маркер»/);
    assert.equal(run.stored(), marker);

    assert.match(await completed(run, 'requestResetMarker'), /Повреждённый маркер сброшен/);
    assert.deepEqual(run.locks, [[LOCK, 'exclusive', true]]);
    assert.deepEqual(run.writes, ['']);
    assert.deepEqual(run.requests, []);
    assert.deepEqual(run.submits, []);
    assert.equal(run.stored(), '');
    assert.deepEqual(run.state(), IDLE_STATE);
});

for (const [name, marker, message] of [
    ['valid marker', JSON.stringify(VALID_MARKER), /используйте «Вернуть исходный клуб»; маркер не сброшен/],
    ['missing marker', '', /Маркер восстановления отсутствует: сбрасывать нечего/],
]) {
    await scenario(`reset: ${name} is left untouched`, async () => {
        const run = mount({ marker });
        assert.match(await completed(run, 'requestResetMarker'), message);
        assert.deepEqual(run.locks, [[LOCK, 'exclusive', true]]);
        assert.deepEqual(run.writes, []);
        assert.deepEqual(run.requests, []);
        assert.deepEqual(run.submits, []);
        assert.equal(run.stored(), marker);
        assert.deepEqual(run.state(), { ...IDLE_STATE, pendingRecovery: Boolean(marker) });
    });
}

await scenario('reset: untrusted event cannot clear a malformed marker', () => {
    const run = mount({ marker: '{broken' });
    run.api.requestResetMarker({ isTrusted: false });
    inert(run);
    assert.deepEqual(run.reads, []);
    assert.match(run.warnings.join('\n'), /reset-untrusted/);
    assert.equal(run.stored(), '{broken');
});

for (const storage of ['throws', 'missing']) {
    await scenario(`storage unavailable: ${storage} GM_getValue fails closed with a distinct status`, () => {
        const run = mount({ storage });
        assert.deepEqual(run.state(), { ...IDLE_STATE, storageUnavailable: true });
        run.api.requestFill(TRUSTED);
        inert(run);
        assert.deepEqual(run.status, ['Хранилище расширения недоступно — заполнение не запущено.']);
        assert.deepEqual(run.state(), { ...IDLE_STATE, storageUnavailable: true });
    });
}

for (const lock of ['busy', 'acquisition-aborted', 'unavailable']) {
    await scenario(`locking: ${lock} fails closed`, async () => {
        const run = mount({ lock });
        assert.match(await completed(run), /Запуск не начался/);
        assert.deepEqual(run.locks, lock === 'unavailable' ? [] : [[LOCK, 'exclusive', true]]);
        assert.deepEqual(run.requests, []);
        assert.deepEqual(run.writes, []);
        assert.deepEqual(run.submits, []);
    });
}

await scenario('marker write without read-back blocks editing and submit', async () => {
    const run = mount({ ...oneClub, dropWrites: true });
    assert.match(await completed(run), /Остановлено: marker/);
    assert.equal(run.writes.length, 1);
    assert.ok(!run.reads.includes(run.writes[0]));
    assert.deepEqual(run.submits, []);
    assert.deepEqual(run.requests.map(r => r.url), [TRAIN]);
});

await scenario('ranking from real facade, durable marker round-trip and independent verification', async () => {
    const run = mount(oneClub);
    assert.match(await completed(run), /Исходный клуб восстановлен/);
    assert.equal(run.submits.length, 1);
    const [{ payload, marker, lockHeld }] = run.submits;
    assert.deepEqual(payload, WINNERS.toSorted());
    assert.equal(lockHeld, true);
    assert.match(marker.runId, /^[A-Za-z0-9_-]{6,64}$/);
    assert.deepEqual(marker, { v: 1, userId: '6945', runId: marker.runId, phase: 'submitPending',
        homeId: HOME, targetId: HOME, startedAt: NOW, rev: 3 });
    assert.ok(run.reads.includes(JSON.stringify(marker)));
    const [verify] = run.requests.filter(r => r.url === FORM);
    assert.equal(verify.opts.credentials, 'include');
    assert.equal(verify.opts.cache, 'no-store');
    assert.deepEqual(run.state(), IDLE_STATE);
    assert.equal(run.stored(), '');
});

await scenario('manual ТТД sends the exact gamestat POST for the served games', async () => {
    const run = mount(oneClub);
    await completed(run);
    const posts = run.requests.filter(r => r.opts.method === 'POST');
    assert.deepEqual(posts.map(({ url, opts }) => [url, opts.body]), [
        [GAMESTAT, 'gamechoice%5B%5D=9012&gamechoice%5B%5D=9001'],
    ], 'manual gamestat POST must encode both gamelist IDs');
    assert.equal(run.submits.length, 1);
});

await scenario('successful goto with contradictory TRAIN evidence stops before opening a form', async () => {
    const run = mount({ homeCapacity: 2, contradictorySwitch: true, tabs: [tab(HOME, true), tab(AWAY, false)] });
    const result = await completed(run);
    assert.deepEqual(run.frameLoads, [], 'unverified switch must not open the form even if subsequent TRAIN evidence agrees');
    assert.deepEqual(run.submits, []);
    assert.match(result, /Остановлено: verify-team\. Исходный клуб восстановлен\./);
    const afterSwitch = run.requests.map(r => r.url).slice(run.requests.findIndex(r => r.url === gotoClub(AWAY)));
    assert.deepEqual(afterSwitch, [gotoClub(AWAY), TRAIN, TRAIN, gotoClub(HOME), TRAIN]);
    assert.ok(run.writes.filter(Boolean).some(value => JSON.parse(value).phase === 'restoring'));
    assert.equal(run.active(), HOME);
    assert.equal(run.stored(), '');
});

await scenario('stop button prevents the next activation and restores home under lock', async () => {
    const entered = Promise.withResolvers();
    const resume = Promise.withResolvers();
    const run = mount({
        beforeFetch(request) {
            if (request.url === GAMESTAT && request.active === AWAY) {
                entered.resolve(true);
                return resume.promise;
            }
        },
    });
    run.api.requestFill(TRUSTED);
    assert.equal(await Promise.race([entered.promise, run.finished]), true, 'run must reach club B before stopping');
    const clicksBefore = run.controlClicks.slice();
    assert.deepEqual(run.submits.map(r => r.club), [HOME]);
    try { run.clickStop(); } finally { resume.resolve(); }
    const result = await run.finished;
    assert.deepEqual(run.controlClicks.slice(clicksBefore.length), [], 'Остановить must prevent all subsequent control activations');
    assert.deepEqual(run.submits.map(r => r.club), [HOME]);
    assert.match(result, /Остановлено: check-stop\. Исходный клуб восстановлен\./);
    assert.deepEqual(run.requests.filter(r => r.url.startsWith('/ajax/')).map(r => r.url), [gotoClub(AWAY), gotoClub(HOME)]);
    assert.ok(run.requests.every(r => r.lockHeld));
    assert.equal(run.active(), HOME);
    assert.deepEqual(run.markerClears, [{ lockHeld: true, active: HOME }], 'final marker clear must happen under the restore lock');
});

for (const [reason, mutate] of Object.entries({
    missing: rows => rows.splice(4, 1),
    duplicate: rows => rows.push(rows[4]),
    invalid: rows => { rows[4][63] = -1; },
})) {
    await scenario(`ranking: ${reason} top-five ТТД blocks without promotion`, async () => {
        const stat = statRows();
        mutate(stat);
        const run = mount({ ...oneClub, stats: { stat } });
        await completed(run);
        assert.ok(run.requests.some(r => r.url.includes('&gamestat')));
        assert.deepEqual(run.submits, []);
    });
}

for (const [reason, opts] of Object.entries({ skipped: { capacity: 2 }, blocked: { unknownSchema: true } })) {
    await scenario(`training eligibility: ${reason}`, async () => {
        const run = mount({ ...oneClub, ...opts });
        const result = await completed(run);
        if (reason === 'blocked') assert.match(result, /eligibility-current-column-missing/);
        else assert.doesNotMatch(result, /Остановлено/);
        assert.deepEqual(run.requests.map(r => r.url), [TRAIN, TRAIN, TRAIN]);
        assert.deepEqual(run.submits, []);
    });
}

const hidden = (name, value) => ({ tagName: 'INPUT', type: 'hidden', name, value });

await scenario('native payload: unrelated second form does not prevent save or pollute its payload', async () => {
    const run = mount({ ...oneClub, edit({ extra }) {
        extra.push(node({}, {}, { id: 'search', tagName: 'FORM', elements: [hidden('search', 'club')] }));
    } });
    assert.match(await completed(run), /^Исходный клуб восстановлен\.$/);
    assert.deepEqual(run.submits.map(r => r.payload), [WINNERS.toSorted()]);
});

for (const [name, reason, edit] of [
    ['method', 'method', ({ form }) => { form.method = 'get'; }],
    ['action', 'action-target', ({ submitter }) => { submitter.formAction = 'https://example.test/team4.php'; }],
    ['target', 'target', ({ submitter }) => { submitter.formTarget = '_top'; }],
    ['enctype', 'enctype', ({ form }) => { form.enctype = 'multipart/form-data'; }],
    ['extra coach[]', 'coach-values', ({ fields }) => fields.push(hidden('coach[]', '199'))],
    ['missing coach[]', 'coach-values', ({ checkboxes }) => { checkboxes[1].name = ''; }],
    ['duplicate coach[]', 'coach-values', ({ checkboxes, fields }) => {
        checkboxes[1].name = '';
        fields.push(hidden('coach[]', '104'));
    }],
    ['extra successful field', 'extra-fields', ({ fields }) => fields.push(hidden('unexpected', '1'))],
    ['wrong coach_set', 'coach-set', ({ fields }) => fields.push(hidden('coach_set', 'wrong'))],
    ['competing coach form', 'frame-frame-form-ambiguous', ({ extra }) => {
        extra.push(node({}, { '[name="coach[]"], [name="coach_set"]': [node()] }));
    }],
]) {
    await scenario(`native payload: rejects ${name} without activating submit`, async () => {
        const run = mount({ ...oneClub, edit });
        assert.match(await completed(run), new RegExp(`Остановлено: ${reason}\\.`));
        assert.deepEqual(run.submits, []);
        assert.ok(!run.writes.filter(Boolean).some(value => JSON.parse(value).phase === 'submitPending'));
    });
}

for (const [name, opts] of Object.entries({
    'canceled click': { canceled: true },
    'verification wrong trio': { wrongTrio: true },
    'verification old expiry': { oldExpiry: true },
    'verification missing Date': { verificationDate: null },
    'verification invalid Date': { verificationDate: 'invalid' },
    'verification expiry equals server date despite being future on client': {
        verificationDate: new Date(Date.UTC(2030, 0, 8)).toUTCString(),
    },
})) {
    await scenario(`one-shot: ${name} is uncertain and stops the sweep`, async () => {
        const run = mount(opts);
        assert.match(await completed(run), /Сохранение не подтверждено: клуб 18280/);
        assert.equal(run.submits.length, 1);
        assert.ok(run.requests.every(r => r.active === HOME && !r.url.startsWith('/ajax/')));
        assert.equal(run.requests.filter(r => r.url === FORM).length, opts.canceled ? 0 : 1);
        assert.equal(run.active(), HOME);
    });
}

await scenario('verification accepts a site expiry future on server even when past on client', async () => {
    const run = mount({ ...oneClub, clientNow: Date.UTC(2030, 0, 9) });
    assert.match(await completed(run), /^Исходный клуб восстановлен\.$/);
    assert.equal(run.submits.length, 1);
    assert.equal(run.requests.filter(r => r.url === FORM).length, 1);
});

for (const [name, active, drift, switched, kept] of [
    ['already home', HOME, false, false, false],
    ['expected target', AWAY, false, true, false],
    ['neither home nor target', OTHER, false, false, true],
    ['fresh identity drift', AWAY, true, false, true],
]) {
    await scenario(`restore-only recovery: ${name}`, async () => {
        const run = mount({ active, drift, marker: JSON.stringify(VALID_MARKER) });
        assert.equal(run.state().pendingRecovery, true);
        inert(run);
        const result = await completed(run, 'requestRecovery');
        assert.equal(run.state().pendingRecovery, kept);
        assert.deepEqual(run.requests.map(r => r.url), switched
            ? [TRAIN, `/ajax/userset.php?action=goto&idteam=${HOME}&todo=0`, TRAIN]
            : active === OTHER ? [] : [TRAIN]);
        assert.ok(run.requests.every(r => r.lockHeld));
        assert.deepEqual(run.submits, []);
        assert.equal(run.active(), kept ? active : HOME);
        if (!kept) assert.match(result, /Исходный клуб восстановлен/);
    });
}

await scenario('lock held during restore: another VM cannot switch or clear the shared marker', async () => {
    // Both VMs use the same site session, marker storage and lock manager.
    // Pause on the restore GET before the owner can issue its switch home.
    const session = { active: HOME, marker: '', locks: new Set() };
    const entered = Promise.withResolvers();
    const resume = Promise.withResolvers();
    const owner = mount({
        session, capacity: 2, tabs: [tab(HOME, true), tab(AWAY, false)],
        beforeFetch(request) {
            if (request.url === TRAIN && request.active === AWAY && JSON.parse(session.marker || 'null')?.phase === 'restoring') {
                entered.resolve(true);
                return resume.promise;
            }
        },
    });
    owner.api.requestFill(TRUSTED);
    assert.equal(await Promise.race([entered.promise, owner.finished]), true, 'owner must reach the paused restore GET');
    let contender;
    try {
        const marker = session.marker;
        contender = mount({ session });
        assert.equal(contender.state().pendingRecovery, true);
        assert.match(await completed(contender, 'requestRecovery'), /Восстановление не запущено: занято другим окном/);
        assert.deepEqual(contender.locks, [[LOCK, 'exclusive', true]]);
        assert.deepEqual(contender.requests, []);
        assert.deepEqual(contender.writes, []);
        assert.deepEqual(contender.submits, []);
        assert.equal(session.marker, marker);
        assert.equal(session.active, AWAY);
    } finally {
        resume.resolve();
    }

    assert.match(await owner.finished, /Исходный клуб восстановлен/);
    const switches = owner.requests.filter(r => r.url.startsWith('/ajax/'));
    assert.deepEqual(switches.map(r => new URL(r.url, ORIGIN).searchParams.get('idteam')), [AWAY, HOME]);
    assert.ok(owner.requests.every(r => r.lockHeld));
    assert.equal(session.active, HOME);
    assert.equal(session.marker, '');
    assert.deepEqual(owner.markerClears, [{ lockHeld: true, active: HOME }]);
    assert.deepEqual(contender.state(), IDLE_STATE);
});

console.log(`test-manual-form-training: all ${count} scenarios passed`);
