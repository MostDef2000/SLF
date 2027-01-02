#!/usr/bin/env node
// #483: pre-LLM match-data refresh.
// ============================================================
// The LLM advisor must never answer from a stale DOM snapshot. Before every
// advisor request (button, chat send, chat retry) the userscript fetches ONE
// fresh desktop observation (same-origin /ajax/game4.php JSON), validates it
// fail-closed, rebuilds the snapshot from it and reruns the rule ladder.
//
// This suite pins the four layers of that seam against the REAL module source
// loaded into Node vm realms (no network, no browser):
//   1. MatchStateParser.minuteInfoFromParts  — shared clock semantics.
//   2. MatchStatsParser.normalizeDesktopObservation — strict JSON validation.
//   3. MatchStatsParser.fetchDesktopObservation     — classified failures and
//      a deadline that also covers the body read.
//   4. SnapshotEngine.build(fresh) / build()        — fresh match-derived fields
//      vs DOM-only fields, unchanged no-arg path.
//   5. manual-match-runtime build wrapper           — argument forwarding.
//   6. UI preflight transaction                     — fresh payload, failure
//      without an advisor POST / cached answer / duplicate turn, identity and
//      control changes between checkpoint and payload, guard release.
//
// Only browser host capabilities (document/location/fetch/timers) are stubbed.
// The modules under test are read from src/ and executed as-is.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

function teamTable(goals, overrides = {}) {
    return Object.assign({
        goals,
        pos: 55,
        shots: 9,
        ontarget: 4,
        xG: 1.2,
        '1': 100,
        '2': 50,
        '-1': 20,
        '-2': 10,
        ttx: 180,
        defective: 12,
        def_height: '<div class="v">2</div>',
        press_height: '3',
        '-7': 5,
        '14': 3,
        '-10': 1,
        '16': 0,
        ind3: 7
    }, overrides);
}

function validDesktopPayload(overrides = {}) {
    const payload = {
        status: 1,
        // Deliberately stale top-level score: normalization must ignore it.
        score: { home: 0, away: 0 },
        minute: '55',
        live: [
            { id: 'other-game', team_1: 30, team_2: 40 },
            { id: '777', team_1: 10, team_2: 20 }
        ],
        t: {
            '10': teamTable(2),
            '20': teamTable(1, { pos: 45, shots: 5, ontarget: 2, xG: 0.4 })
        },
        xt: { home: 0.8, away: 0.4 },
        game_comments: ['<b>Гол!</b> 12-я минута', { text: '  Жёлтая карточка  ' }, '']
    };
    return Object.assign(payload, overrides);
}

// ---------------------------------------------------------------------------
// Realm 1/2/3: match-state-parser + match-stats-parser
// ---------------------------------------------------------------------------

function createParserRealm() {
    const sandbox = {
        console,
        URLSearchParams,
        AbortController,
        setTimeout,
        clearTimeout,
        JSON,
        Math,
        Number,
        String,
        Object,
        Array,
        Set,
        Map,
        Date,
        Error,
        Promise,
        Boolean,
        RegExp,
        Symbol,
        document: { body: { innerText: '' }, querySelector: () => null, querySelectorAll: () => [] },
        location: { search: '' }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(
        read('src/modules/match-reading/match-state-parser.js') + '\n;globalThis.__MatchStateParser = MatchStateParser;',
        sandbox,
        { filename: 'match-state-parser.js' }
    );
    vm.runInContext(
        read('src/modules/match-reading/match-stats-parser.js') + '\n;globalThis.__MatchStatsParser = MatchStatsParser;',
        sandbox,
        { filename: 'match-stats-parser.js' }
    );
    return sandbox;
}

test('minuteInfoFromParts: preserves zero/stoppage semantics and degrades invalid input', () => {
    const realm = createParserRealm();
    const parser = realm.__MatchStateParser;
    const degenerate = {
        rawMinute: null,
        baseMinute: null,
        stoppageMinute: 0,
        effectiveMinute: null,
        isStoppage: false
    };

    assert.deepEqual(plain(parser.minuteInfoFromParts(55)), {
        rawMinute: '55',
        baseMinute: 55,
        stoppageMinute: 0,
        effectiveMinute: 55,
        isStoppage: false
    });
    // Explicit stoppage 0 is "none", not an invalid clock.
    assert.deepEqual(parser.minuteInfoFromParts(55, 0), parser.minuteInfoFromParts(55));
    assert.deepEqual(plain(parser.minuteInfoFromParts(90, 3)), {
        rawMinute: '90+3',
        baseMinute: 90,
        stoppageMinute: 3,
        effectiveMinute: 90,
        isStoppage: true
    });
    // The official clock never exceeds 90; 91+ clamps and is flagged stoppage.
    assert.deepEqual(plain(parser.minuteInfoFromParts(93, 0)), {
        rawMinute: '93',
        baseMinute: 93,
        stoppageMinute: 0,
        effectiveMinute: 90,
        isStoppage: true
    });
    // Fractional stoppage truncates, never throws.
    assert.equal(parser.minuteInfoFromParts(45, 2.9).stoppageMinute, 2);

    for (const value of [null, undefined, 0, -3, 'abc', NaN, Infinity, 2.5, '']) {
        assert.deepEqual(
            plain(parser.minuteInfoFromParts(value)),
            degenerate,
            `minuteInfoFromParts(${String(value)}) must degrade, never throw`
        );
    }

    // readMinuteInfo() is the DOM-text delegate; no clock text -> degenerate.
    assert.deepEqual(plain(parser.readMinuteInfo()), degenerate);
    realm.document.body.innerText = "Идёт '67+2 мин";
    const fromDom = parser.readMinuteInfo();
    assert.equal(fromDom.baseMinute, 67);
    assert.equal(fromDom.stoppageMinute, 2);
    assert.equal(fromDom.effectiveMinute, 67);
});

test('normalizeDesktopObservation: maps fresh live JSON and ignores stale top-level score', () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const observation = parser.normalizeDesktopObservation(validDesktopPayload(), '777');

    assert.equal(observation.gameId, '777');
    assert.equal(observation.status, 'live');
    assert.deepEqual(plain(observation.teams), [10, 20]);
    assert.equal(observation.minuteInfo.effectiveMinute, 55);
    assert.equal(observation.minuteInfo.rawMinute, '55');
    // Goals come from t[teamId].goals, never from the stale raw.score.
    assert.deepEqual(plain(observation.score), { home: 2, away: 1 });
    assert.deepEqual(plain(observation.xT), { home: 0.8, away: 0.4 });
    assert.deepEqual(plain(observation.shotsTable), []);
    assert.deepEqual(plain(observation.eventsText), ['Гол! 12-я минута', 'Жёлтая карточка']);

    const [home, away] = observation.stats;
    assert.equal(home.teamId, 10);
    assert.equal(home.stats.possession, 55);
    assert.equal(home.stats.accuratePasses, 150, 'pass sums are 1+2');
    assert.equal(home.stats.inaccuratePasses, 30, 'inaccurate sums are -1 + -2');
    assert.equal(home.stats.defVector, 2, 'HTML-wrapped numeric value is decoded');
    assert.equal(home.stats.pressVector, 3);
    assert.equal(home.stats.power, undefined, 'power stays DOM-only (merged by SnapshotEngine)');
    assert.equal(away.teamId, 20);
    assert.equal(away.stats.possession, 45);
});

// SLF #488, second live-probe shape defect: real def_height/press_height values
// arrive as HTML percentages such as `<b class="green">+24%</b>` and
// `<b class="smoke">+6%</b>`. The strict decoder must strip the tags AND the
// leading '+' / trailing '%' so the numeric vector reaches the rule inputs.
// On current production `_decodeStrict` strips tags but then rejects '+24%'
// with invalid_observation — exactly the regression this case reproduces.
test('normalizeDesktopObservation: decodes live HTML percentage vectors (+N%) into numbers', () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const payload = validDesktopPayload({
        t: {
            '10': teamTable(2, {
                def_height: '<b class="green">+24%</b>',
                press_height: '<b class="smoke">+9%</b>'
            }),
            '20': teamTable(1, {
                pos: 45, shots: 5, ontarget: 2, xG: 0.4,
                def_height: '<b class="green">+38%</b>',
                press_height: '<b class="smoke">+6%</b>'
            })
        }
    });
    const observation = parser.normalizeDesktopObservation(payload, '777');

    const [home, away] = observation.stats;
    assert.equal(home.stats.defVector, 24, 'home def_height "+24%" decodes to 24');
    assert.equal(home.stats.pressVector, 9, 'home press_height "+9%" decodes to 9');
    assert.equal(away.stats.defVector, 38, 'away def_height "+38%" decodes to 38');
    assert.equal(away.stats.pressVector, 6, 'away press_height "+6%" decodes to 6');
});

// SLF #488 validator finding: _decodeVector strips one trailing '%' and one
// leading '+' before delegating to _decodeStrict. That narrow relaxation must
// NOT turn a mixed-sign string such as '+-24%' into a valid '-24'. Every
// malformed shape below must fail closed with invalid_observation. On current
// production '+-24%' is wrongly ACCEPTED as -24 — the regression this table
// reproduces (the other rows already reject and guard against over-relaxing).
test('normalizeDesktopObservation: malformed vector strings fail closed (invalid_observation)', () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const malformed = [
        '+-24%',      // mixed signs: '+' stripped leaves '-24' (wrongly accepted on base)
        '-+24%',      // mixed signs, reversed
        '++24%',      // doubled '+'
        '--24%',      // doubled '-'
        '24%%',       // doubled '%'
        '+24%x',      // trailing junk after '%'
        '<b>  </b>',  // blank markup
        '<b>%</b>'    // percent only, no digits
    ];
    for (const value of malformed) {
        for (const field of ['def_height', 'press_height']) {
            const payload = validDesktopPayload({
                t: {
                    '10': teamTable(2, { [field]: value }),
                    '20': teamTable(1, { pos: 45, shots: 5, ontarget: 2, xG: 0.4 })
                }
            });
            assert.throws(
                () => parser.normalizeDesktopObservation(payload, '777'),
                error => {
                    assert.equal(error && error.kind, 'invalid_observation',
                        `${field}=${JSON.stringify(value)} must reject as invalid_observation, got ${error && error.kind}: ${error && error.message}`);
                    return true;
                },
                `${field}=${JSON.stringify(value)} must reject`
            );
        }
    }
});

// The relaxation is intentionally narrow: plain numbers, HTML-wrapped numbers,
// a single optional leading '+', a single optional trailing '%', and negative
// percentages all stay valid. Pin the decoded values so a future "fix" cannot
// over-reject these real live-probe shapes.
test('normalizeDesktopObservation: valid vector forms still decode to numbers', () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const valid = [
        ['24', 24],
        ['<b>24</b>', 24],
        ['+24%', 24],
        ['-24%', -24],
        ['0%', 0],
        ['+24', 24]
    ];
    for (const [value, expected] of valid) {
        const payload = validDesktopPayload({
            t: {
                '10': teamTable(2, { def_height: value }),
                '20': teamTable(1, { pos: 45, shots: 5, ontarget: 2, xG: 0.4 })
            }
        });
        const observation = parser.normalizeDesktopObservation(payload, '777');
        assert.equal(observation.stats[0].stats.defVector, expected,
            `def_height=${JSON.stringify(value)} must decode to ${expected}`);
    }
});

test('normalizeDesktopObservation: selects the live entry by id and accepts halftime', () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const payload = validDesktopPayload({ halftime: true, minute: 45 });
    const observation = parser.normalizeDesktopObservation(payload, '777');
    assert.equal(observation.status, 'halftime');
    assert.equal(observation.minuteInfo.effectiveMinute, 45);
});

test('normalizeDesktopObservation: rejects identity, missing stats, inactive and malformed input', () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const rejects = (payload, expectedKind, gameId = '777') => {
        assert.throws(
            () => parser.normalizeDesktopObservation(payload, gameId),
            error => {
                assert.equal(error.kind, expectedKind, `${expectedKind}: ${error.message}`);
                return true;
            }
        );
    };

    // Identity mismatch: expected id absent from live[].
    rejects(validDesktopPayload(), 'identity_mismatch', '999');
    rejects(validDesktopPayload(), 'identity_mismatch', '');

    // Missing per-team stats table for the live entry.
    const missingTeam = validDesktopPayload();
    delete missingTeam.t['20'];
    rejects(missingTeam, 'invalid_observation');

    // Not started / finished are fail-closed, never treated as live.
    rejects(validDesktopPayload({ status: 0 }), 'not_started');
    rejects(validDesktopPayload({ finish: true }), 'finished');
    rejects(validDesktopPayload({ status: 'матч завершён' }), 'finished');

    // Paused / suspended without halftime is not a live observation.
    rejects(validDesktopPayload({ paused: true }), 'paused');
    rejects(validDesktopPayload({ stop_update: true }), 'paused');
    rejects(validDesktopPayload({ status: 'матч приостановлен' }), 'paused');

    // Uninterpretable clock.
    rejects(validDesktopPayload({ minute: 'скоро' }), 'unavailable');

    // Malformed counters fail closed instead of becoming NaN in rule inputs.
    for (const overrides of [{ pos: 'abc' }, { goals: '' }, { shots: true }, { xG: null }]) {
        const payload = validDesktopPayload();
        payload.t['10'] = teamTable(2, overrides);
        rejects(payload, 'invalid_observation');
    }
});

test('fetchDesktopObservation: classifies timeouts, HTTP, non-JSON and network failures', async () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const validBody = JSON.stringify(validDesktopPayload());

    // Deadline covers the BODY read: headers arrive at once, text() hangs.
    const slowBody = async () => {
        await new Promise(resolve => setTimeout(resolve, 40));
        return validBody;
    };
    await assert.rejects(
        parser.fetchDesktopObservation({
            gameId: '777',
            timeoutMs: 5,
            fetchImpl: async () => ({ ok: true, status: 200, text: slowBody })
        }),
        error => error.kind === 'timeout' && /timed out/.test(error.message),
        'a slow body read must hit the deadline'
    );

    // A fetch that never settles also times out.
    await assert.rejects(
        parser.fetchDesktopObservation({
            gameId: '777',
            timeoutMs: 5,
            fetchImpl: () => new Promise(() => {})
        }),
        error => error.kind === 'timeout'
    );

    await assert.rejects(
        parser.fetchDesktopObservation({
            gameId: '777',
            fetchImpl: async () => ({ ok: false, status: 503, text: async () => '' })
        }),
        error => error.kind === 'http_status' && error.status === 503
    );

    // Redirect/login page served with 200 is not JSON -> non_json.
    await assert.rejects(
        parser.fetchDesktopObservation({
            gameId: '777',
            fetchImpl: async () => ({ ok: true, status: 200, text: async () => '<html><form>login</form></html>' })
        }),
        error => error.kind === 'non_json' && /login|redirect/i.test(error.message)
    );

    await assert.rejects(
        parser.fetchDesktopObservation({
            gameId: '777',
            fetchImpl: async () => { throw new Error('socket closed'); }
        }),
        error => error.kind === 'network' && /socket closed/.test(error.message)
    );
});

test('fetchDesktopObservation: same-origin no-store GET and a normalized success', async () => {
    const { __MatchStatsParser: parser } = createParserRealm();
    const calls = [];
    const observation = await parser.fetchDesktopObservation({
        gameId: '777',
        cacheBust: 12345,
        fetchImpl: async (url, init) => {
            calls.push({ url, init });
            return { ok: true, status: 200, text: async () => JSON.stringify(validDesktopPayload()) };
        }
    });

    assert.equal(calls.length, 1);
    const [{ url, init }] = calls;
    assert.match(url, /^\/ajax\/game4\.php\?/);
    assert.match(url, /[?&]action=get_stat_desktop(?:&|$)/);
    assert.match(url, /[?&]game_id=777(?:&|$)/);
    assert.match(url, /[?&]goal_count=NaN(?:&|$)/);
    assert.match(url, /[?&]_slf=12345(?:&|$)/);
    assert.equal(init.method, 'GET');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Accept, 'application/json');

    assert.equal(observation.gameId, '777');
    assert.deepEqual(plain(observation.score), { home: 2, away: 1 });
});

// ---------------------------------------------------------------------------
// Realm 4: SnapshotEngine.build(fresh)
// ---------------------------------------------------------------------------

function createSnapshotRealm() {
    const calls = {
        getAllTeamIds: 0,
        readTeamNames: 0,
        readMinuteInfo: 0,
        readEventsText: 0,
        readXT: 0,
        readShotsTable: 0,
        readFullStats: 0,
        getGameId: 0,
        getStatus: 0,
        getGenerationWindow: 0,
        detectMyTeamId: 0
    };
    const currentTactic = { def_line: '2', style: '3', priority: [] };
    const sandbox = {
        console,
        Date,
        JSON,
        Math,
        Number,
        String,
        Object,
        Array,
        Set,
        Map,
        Promise,
        Boolean,
        Symbol,
        Error,
        RegExp,
        MatchTimingModel: { REAL_MATCH_MINUTES: 36, OFFICIAL_MATCH_MINUTES: 90 },
        MatchStateParser: {
            getGameId() { calls.getGameId += 1; return 'g-dom'; },
            getStatus() { calls.getStatus += 1; return 'live'; },
            readScore() { return { home: 0, away: 0 }; },
            readMinuteInfo() {
                calls.readMinuteInfo += 1;
                return { rawMinute: '20', baseMinute: 20, stoppageMinute: 0, effectiveMinute: 20, isStoppage: false };
            },
            getGenerationWindow(minute) {
                calls.getGenerationWindow += 1;
                return { label: `win-${minute}`, realMinuteEstimate: 1.1 };
            },
            getLegacyTenMinuteBucket(minute) { return `bucket-${minute}`; }
        },
        MatchStatsParser: {
            getAllTeamIds() { calls.getAllTeamIds += 1; return [1, 2]; },
            readTeamNames() { calls.readTeamNames += 1; return { home: 'Дом', away: 'Гость' }; },
            detectMyTeamId(ids) { calls.detectMyTeamId += 1; return ids[0]; },
            readEventsText() { calls.readEventsText += 1; return ['старое событие']; },
            readXT() { calls.readXT += 1; return { home: 0.1, away: 0.2 }; },
            readShotsTable() { calls.readShotsTable += 1; return [{ dom: true }]; },
            readFullStats(teamId) {
                calls.readFullStats += 1;
                return { power: 100 + Number(teamId), possession: 1, shots: 1 };
            }
        },
        DeveloperHintParser: {
            readHints() { return [{ text: 'дом-подсказка' }]; },
            getGeneratorQualitySignal() { return { detected: false }; }
        },
        SquadParser: {
            readLineupRows() { return [{ p: 1 }]; },
            readFormation() { return '4-4-2'; }
        },
        getCurrentTactic() { return currentTactic; },
        slfMatchRefreshError: (kind, message) => Object.assign(new Error(message || kind), { kind })
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(
        read('src/modules/manual-match-telemetry/snapshot-engine.js') + '\n;globalThis.__SnapshotEngine = SnapshotEngine;',
        sandbox,
        { filename: 'snapshot-engine.js' }
    );
    return { sandbox, engine: sandbox.__SnapshotEngine, calls, currentTactic };
}

test('SnapshotEngine.build: no-arg path is unchanged and fresh observation wins for match fields', () => {
    const { engine, calls, currentTactic } = createSnapshotRealm();

    const dom = engine.build();
    assert.equal(dom.gameId, 'g-dom');
    assert.equal(dom.status, 'live');
    assert.equal(dom.rawStatus, 'live');
    assert.equal(dom.minute, 20);
    assert.deepEqual(plain(dom.score), { home: 0, away: 0 });
    assert.deepEqual(plain(dom.xT), { home: 0.1, away: 0.2 });
    assert.deepEqual(plain(dom.eventsText), ['старое событие']);
    assert.deepEqual(plain(dom.teams), [1, 2]);
    assert.deepEqual(plain(dom.teamNames), { home: 'Дом', away: 'Гость' });
    assert.equal(dom.currentTactic, currentTactic);
    assert.deepEqual(plain(dom.shotsTable), [{ dom: true }]);
    assert.deepEqual(plain(dom.stats.map(entry => entry.teamId)), [1, 2]);

    const callsBeforeFresh = JSON.parse(JSON.stringify(calls));

    const fresh = {
        gameId: 'g-fresh',
        status: 'live',
        minuteInfo: { rawMinute: '55+2', baseMinute: 55, stoppageMinute: 2, effectiveMinute: 55, isStoppage: true },
        teams: [3, 4],
        score: { home: 2, away: 1 },
        stats: [
            { teamId: 3, stats: { possession: 60, shots: 8, power: 999 } },
            { teamId: 4, stats: { possession: 40, shots: 4, power: 888 } }
        ],
        xT: null,
        shotsTable: [{ fresh: true }],
        eventsText: ['свежее событие']
    };
    const built = engine.build(fresh);

    // Match-derived fields come from the observation.
    assert.equal(built.gameId, 'g-fresh');
    assert.equal(built.minute, 55);
    assert.equal(built.minuteRaw, '55+2');
    assert.equal(built.stoppageMinute, 2);
    assert.equal(built.isStoppage, true);
    assert.equal(built.status, 'live');
    assert.equal(built.statusAssumedLive, false);
    assert.equal(built.bucket, 'win-55');
    assert.deepEqual(plain(built.score), { home: 2, away: 1 });
    assert.equal(built.xT, null);
    assert.deepEqual(plain(built.teams), [3, 4]);
    assert.deepEqual(plain(built.shotsTable), [{ fresh: true }]);
    assert.deepEqual(plain(built.eventsText), ['свежее событие']);

    // DOM-only fields stay page-sourced.
    assert.deepEqual(plain(built.teamNames), { home: 'Дом', away: 'Гость' });
    assert.equal(built.currentTactic, currentTactic);
    assert.deepEqual(plain(built.lineupRows), [{ p: 1 }]);
    assert.equal(built.formation, '4-4-2');
    assert.deepEqual(plain(built.developerHints), [{ text: 'дом-подсказка' }]);

    // Team counters come from the observation; only power is merged from DOM.
    const [home, away] = built.stats;
    assert.equal(home.teamId, 3);
    assert.equal(home.stats.possession, 60);
    assert.equal(home.stats.power, 103, 'power is DOM-static and overridden per team');
    assert.equal(away.teamId, 4);
    assert.equal(away.stats.power, 104);

    // The stale DOM match readers were not consulted for fresh match data.
    assert.equal(calls.readMinuteInfo, callsBeforeFresh.readMinuteInfo, 'fresh path does not read the DOM clock');
    assert.equal(calls.readEventsText, callsBeforeFresh.readEventsText, 'fresh path does not read DOM events');
    assert.equal(calls.readXT, callsBeforeFresh.readXT, 'fresh path does not read DOM xT');
    assert.equal(calls.readShotsTable, callsBeforeFresh.readShotsTable, 'fresh path does not read DOM shots');
    assert.equal(calls.getGameId, callsBeforeFresh.getGameId, 'fresh path does not read the URL game id');
    assert.equal(calls.getStatus, callsBeforeFresh.getStatus, 'fresh path does not read the DOM status');
    assert.equal(calls.getGenerationWindow, callsBeforeFresh.getGenerationWindow + 1);
    assert.equal(calls.detectMyTeamId, callsBeforeFresh.detectMyTeamId + 1);
    assert.equal(calls.readFullStats, callsBeforeFresh.readFullStats + 2, 'power lookup only');

    // The no-arg build after the fresh build is still the original DOM path.
    const domAgain = engine.build();
    assert.equal(domAgain.gameId, 'g-dom');
    assert.equal(domAgain.minute, 20);
    assert.deepEqual(plain(domAgain.score), { home: 0, away: 0 });
    assert.deepEqual(plain(domAgain.eventsText), ['старое событие']);
});

// ---------------------------------------------------------------------------
// Realm 5: manual-match-runtime build wrapper forwards arguments
// ---------------------------------------------------------------------------

test('manual-match-runtime: buildWithTacticalPhaseV2 forwards build arguments', () => {
    const buildArgs = [];
    const engine = {
        __tacticalTelemetryV2Installed: false,
        build(...args) {
            buildArgs.push(args);
            return null; // null short-circuits the phase layer; forwarding is the contract
        }
    };
    const sandbox = {
        console,
        JSON,
        Math,
        Number,
        String,
        Object,
        Array,
        Set,
        Map,
        Date,
        Error,
        Promise,
        Boolean,
        Symbol,
        setTimeout() { return 1; },
        clearTimeout() {},
        setInterval() { return 1; },
        clearInterval() {},
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        document: { readyState: 'loading', addEventListener() {} },
        location: { pathname: '/game.php', href: 'https://sublime.example/game.php' },
        STATE: {},
        MatchStateParser: { getGameId: () => 'g-wrapper' },
        SnapshotEngine: engine,
        Api: { postAppend() {} },
        applyPresetAsync() {}
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(
        read('src/modules/manual-match-telemetry/manual-match-runtime.js'),
        sandbox,
        { filename: 'manual-match-runtime.js' }
    );

    const wrapper = engine.build;
    assert.equal(typeof wrapper, 'function');

    const fresh = { gameId: 'g-fresh', teams: [10, 20] };
    assert.equal(wrapper(fresh), null);
    assert.deepEqual(buildArgs[0], [fresh], 'the fresh observation is forwarded by identity');

    wrapper();
    assert.deepEqual(buildArgs[1], [], 'a no-arg build forwards no arguments');
});

// ---------------------------------------------------------------------------
// Realm 6: UI preflight transaction
// ---------------------------------------------------------------------------

function makeElement(id = '') {
    return {
        id,
        children: [],
        firstElementChild: null,
        removed: false,
        parentElement: null,
        html: '',
        innerHTMLWrites: 0,
        set innerHTML(html) {
            this.innerHTMLWrites += 1;
            this.html = String(html);
            const match = String(html).match(/id="([^"]+)"/);
            const child = makeElement(match ? match[1] : '');
            child.html = String(html);
            this.children.push(child);
            this.firstElementChild = child;
        },
        get innerHTML() { return this.html; },
        remove() { this.removed = true; },
        appendChild(child) {
            this.children.push(child);
            child.parentElement = this;
            if (!this.firstElementChild) this.firstElementChild = child;
            return child;
        },
        insertBefore(child) {
            this.children.push(child);
            return child;
        }
    };
}

function createUiRealm(options = {}) {
    const logs = [];
    const order = [];
    const advisorCalls = [];
    const checkpoints = [];
    const elements = new Map();
    const clickListeners = [];

    const panel = makeElement('slf-match-parser-panel');
    const status = makeElement('slf-parser-status');
    const answerPanel = makeElement('slf-parser-recommendation');
    const chatInput = Object.assign(makeElement('slf-llm-chat-input'), { value: '' });
    const chatSend = Object.assign(makeElement('slf-llm-chat-send'), { disabled: false, onclick: null });
    const foreignTarget = Object.assign(makeElement('slf-foreign-match-target'), { value: 'home' });
    elements.set('slf-match-parser-panel', panel);
    elements.set('slf-parser-status', status);
    elements.set('slf-parser-recommendation', answerPanel);
    elements.set('slf-llm-chat-input', chatInput);
    elements.set('slf-llm-chat-send', chatSend);
    elements.set('slf-foreign-match-target', foreignTarget);

    let currentGameId = options.gameId || 'g-1';
    let tactic = { def_line: '2', style: '3', priority: [] };
    let fetchError = null;
    let changeGameDuringRefresh = false;
    let changeControlsDuringCheckpoint = false;
    let changeTargetDuringCheckpoint = false;
    let reloadCalls = 0;
    let buildCalls = 0;

    const staleSnapshot = {
        gameId: 'g-1',
        minute: 20,
        bucket: '16-30',
        status: 'live',
        score: { home: 1, away: 0 },
        teams: [1, 2],
        myTeam: 1,
        matchOwnership: 'owned',
        developerHints: ['дом-подсказка'],
        currentTactic: tactic,
        stats: [
            { teamId: 1, stats: { possession: 50, power: 100 } },
            { teamId: 2, stats: { possession: 50, power: 90 } }
        ]
    };
    const freshObservation = {
        gameId: options.observationGameId || 'g-1',
        status: 'live',
        minuteInfo: { rawMinute: '55', baseMinute: 55, stoppageMinute: 0, effectiveMinute: 55, isStoppage: false },
        teams: [1, 2],
        score: { home: 2, away: 1 },
        stats: [
            { teamId: 1, stats: { possession: 60, shots: 9, power: 101 } },
            { teamId: 2, stats: { possession: 40, shots: 4, power: 91 } }
        ],
        xT: { home: 0.8, away: 0.4 },
        shotsTable: [],
        eventsText: ['свежее событие']
    };

    const cloneSnapshot = source => ({
        ...source,
        score: { ...source.score },
        teams: source.teams.slice(),
        stats: source.stats.map(entry => ({ teamId: entry.teamId, stats: { ...entry.stats } }))
    });

    const context = {
        console: {
            log() {},
            warn() {},
            error(...args) { logs.push(args.map(String).join(' ')); }
        },
        Object,
        Array,
        Map,
        Set,
        Symbol,
        Date,
        Error,
        JSON,
        Math,
        String,
        Number,
        Promise,
        Boolean,
        RegExp,
        setTimeout() { return 1; },
        clearTimeout() {},
        location: {
            pathname: '/game.php',
            href: 'https://sublime.example/game.php',
            reload() { reloadCalls += 1; }
        },
        localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
        document: {
            __slfFinalTacticApplyDelegation: false,
            __slfLlmApplyDelegation: false,
            getElementById(id) {
                if (elements.has(id)) return elements.get(id);
                const inPanel = (answerPanel.children || []).find(node => node && node.id === id && !node.removed);
                return inPanel || null;
            },
            createElement(tag) {
                const node = makeElement('');
                node.tagName = String(tag).toUpperCase();
                node.dataset = {};
                node.style = {};
                return node;
            },
            addEventListener(type, handler) {
                if (type === 'click' && typeof handler === 'function') clickListeners.push(handler);
            }
        },
        UI: {
            addMatchParserPanel() { return null; },
            addParserLog(message) { logs.push(String(message)); },
            updateParserStatus() {}
        },
        STATE: {
            llmDialogByGame: {},
            tacticalLabRuntime: {
                checkpoint: async (source, snapshot) => {
                    order.push('checkpoint');
                    checkpoints.push({ source, snapshot });
                    if (changeControlsDuringCheckpoint) {
                        tactic = { def_line: '3', style: '5', priority: ['left'] };
                    }
                    if (changeTargetDuringCheckpoint) foreignTarget.value = 'away';
                },
                mountUI: async () => {}
            }
        },
        MatchStateParser: {
            getGameId: () => currentGameId,
            getStatus: () => 'live',
            isActiveLiveStatus: status => status === 'live' || status === 'halftime' || status === 'unknown'
        },
        MatchStatsParser: {},
        slfMatchRefreshError: (kind, message, extra) => {
            const error = new Error(message || kind || 'match refresh failed');
            error.kind = kind || 'unavailable';
            if (extra && typeof extra === 'object') Object.assign(error, extra);
            return error;
        },
        getCurrentTactic: () => tactic,
        SnapshotEngine: {
            build(fresh) {
                buildCalls += 1;
                if (!fresh || typeof fresh !== 'object') return cloneSnapshot(staleSnapshot);
                return {
                    gameId: fresh.gameId,
                    minute: fresh.minuteInfo.effectiveMinute,
                    bucket: '46-60',
                    status: fresh.status,
                    score: { ...fresh.score },
                    xT: fresh.xT,
                    teams: fresh.teams.slice(),
                    myTeam: fresh.teams[0],
                    matchOwnership: 'owned',
                    developerHints: ['дом-подсказка'],
                    currentTactic: tactic,
                    stats: fresh.stats.map(entry => ({ teamId: entry.teamId, stats: { ...entry.stats } }))
                };
            },
            async fetchFreshObservation({ gameId } = {}) {
                order.push('refresh');
                if (fetchError) throw fetchError;
                if (changeGameDuringRefresh) currentGameId = 'g-2';
                return { ...freshObservation, gameId: gameId || freshObservation.gameId };
            }
        },
        RecommendationEngine: {
            __compactCoachModePatchedV4: true,
            __taskAPatchedLiveGate: true,
            __generator561RuleScorerApplied: true,
            hasEnoughLiveData: () => ({ ok: true }),
            make(snapshot) {
                const scoreState = snapshot.score.home > snapshot.score.away
                    ? 'winning'
                    : snapshot.score.home < snapshot.score.away ? 'losing' : 'drawing';
                snapshot.ruleDecision = {
                    action: { preset: 'Emery_BalancedBase_v11', decision: 'active_control' },
                    confidence: { level: 'medium' },
                    moment: { context: { minute: snapshot.minute, scoreState } },
                    candidates: [{ preset: 'Emery_BalancedBase_v11', score: 1.5, vetoed: false }]
                };
                return '<div data-slf-rec-section="combined">recommendation</div>';
            }
        },
        Api: {
            async postJson(collection, payload) {
                order.push('advisor');
                advisorCalls.push({ collection, payload });
                return {
                    available: true,
                    adviceId: 'adv-1',
                    preset: 'Emery_BalancedBase_v11',
                    presetLabel: 'Emery Balanced Base',
                    confidence: 'medium',
                    reason: 'держим баланс',
                    model: 'test-model',
                    latencyMs: 1200
                };
            }
        }
    };
    context.window = context;
    context.globalThis = context;
    context.SLFActivePresetRegistry = {
        active: ['Emery_BalancedBase_v11'],
        labels: { Emery_BalancedBase_v11: 'Emery Balanced Base' },
        meta: { Emery_BalancedBase_v11: { idea: 'баланс', use: 'база', risk: 'низкий' } }
    };
    vm.createContext(context);
    vm.runInContext(
        read('src/modules/strategy-data-recommendations/llm-second-opinion.js') + '\n;globalThis.__LLM = LLMSecondOpinion;',
        context,
        { filename: 'llm-second-opinion.js' }
    );
    vm.runInContext(
        read('src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js'),
        context,
        { filename: 'strategy-data-task-a-ui-extension.js' }
    );

    const internals = context.window.SLFStrategyTaskAInternals;
    assert.ok(internals && typeof internals.requestLlmSecondOpinionFresh === 'function', 'test seam is exposed');

    return {
        context,
        internals,
        staleSnapshot,
        freshObservation,
        advisorCalls,
        checkpoints,
        order,
        answerPanel,
        logs,
        get reloadCalls() { return reloadCalls; },
        get buildCalls() { return buildCalls; },
        get currentGameId() { return currentGameId; },
        get tactic() { return tactic; },
        set fetchError(value) { fetchError = value; },
        set changeGameDuringRefresh(value) { changeGameDuringRefresh = value; },
        set changeControlsDuringCheckpoint(value) { changeControlsDuringCheckpoint = value; },
        set changeTargetDuringCheckpoint(value) { changeTargetDuringCheckpoint = value; },
        foreignTarget
    };
}

function lastAnswerHtml(run) {
    const nodes = (run.answerPanel.children || [])
        .filter(node => node && !node.removed && node.id === 'slf-llm-second-opinion-answer');
    const node = nodes[nodes.length - 1];
    return node ? String(node.html || '') : '';
}

test('UI preflight: stale DOM + fresh JSON -> advisor payload and checkpoint use fresh match data', async () => {
    const run = createUiRealm();
    run.internals.rememberLlmDialogTurn('g-1', 'user', 'что менять?', 1000);
    const dialog = run.internals.llmDialogForGame('g-1').slice();

    const answer = await run.internals.requestLlmSecondOpinionFresh({ mode: 'send', gameId: 'g-1', dialog });

    assert.equal(answer && answer.available, true, 'advisor answer is returned');
    assert.equal(run.advisorCalls.length, 1, 'exactly one advisor POST');
    assert.deepEqual(run.order, ['refresh', 'checkpoint', 'advisor'], `refresh -> checkpoint -> advisor: ${run.order}`);

    const payload = run.advisorCalls[0].payload;
    assert.equal(payload.collection ?? run.advisorCalls[0].collection, 'advisor');
    assert.equal(payload.gameId, 'g-1');
    assert.equal(payload.minute, 55, 'payload minute comes from the fresh observation');
    assert.deepEqual(plain(payload.score), { home: 2, away: 1 }, 'payload score comes from the fresh observation');
    assert.equal(payload.signals.minute, 55);
    assert.equal(payload.signals.scoreState, 'winning', 'rules reran on the fresh score');

    assert.equal(run.checkpoints.length, 1);
    assert.equal(run.checkpoints[0].source, 'llm_second_opinion');
    assert.equal(run.checkpoints[0].snapshot.minute, 55);
    assert.deepEqual(plain(run.checkpoints[0].snapshot.score), { home: 2, away: 1 });

    // The visible page/DOM was not replaced and the page was not reloaded.
    assert.equal(run.answerPanel.innerHTMLWrites, 0, 'preflight never rewrites the recommendation panel');
    assert.equal(run.reloadCalls, 0, 'no page reload on refresh');
    assert.equal(run.staleSnapshot.minute, 20, 'the stale snapshot object is not mutated');
    assert.deepEqual(run.staleSnapshot.score, { home: 1, away: 0 });

    // One honest assistant turn was appended after a successful answer; the
    // existing user turn is not duplicated.
    const turns = run.internals.llmDialogForGame('g-1');
    assert.equal(turns.length, 2);
    assert.equal(turns[0].role, 'user');
    assert.equal(turns[1].role, 'assistant');
});

test('UI preflight: refresh failure -> zero advisor POSTs, retryable message, no assistant turn, guard released', async () => {
    const run = createUiRealm();
    run.internals.rememberLlmDialogTurn('g-1', 'user', 'нажми прессинг', 1000);
    const refreshError = Object.assign(new Error('offline'), { kind: 'network' });
    run.fetchError = refreshError;

    const dialog = run.internals.llmDialogForGame('g-1').slice();
    const answer = await run.internals.requestLlmSecondOpinionFresh({ mode: 'send', gameId: 'g-1', dialog });

    assert.equal(answer, null);
    assert.equal(run.advisorCalls.length, 0, 'a failed refresh never reaches the advisor');
    assert.equal(run.order.includes('advisor'), false);

    const rendered = lastAnswerHtml(run);
    assert.match(rendered, /Не удалось обновить данные матча/);
    assert.match(rendered, /Повторите попытку/);
    assert.match(rendered, /slf-llm-chat-retry/, 'chat failures carry the explicit retry control');

    // The failed refresh adds no assistant turn and does not duplicate the user.
    const turns = run.internals.llmDialogForGame('g-1');
    assert.equal(turns.length, 1, 'no assistant turn was invented');
    assert.equal(turns[0].role, 'user');
    assert.equal(turns[0].text, 'нажми прессинг');

    // The guard is released in finally: a second attempt reaches the advisor.
    run.fetchError = null;
    const retried = await run.internals.requestLlmSecondOpinionFresh({ mode: 'button' });
    assert.equal(retried && retried.available, true);
    assert.equal(run.advisorCalls.length, 1, 'guard released after the failed preflight');
});

test('UI preflight: non-retryable inactive states render without a retry control', async () => {
    const run = createUiRealm();
    for (const error of [
        Object.assign(new Error('not started'), { kind: 'not_started' }),
        Object.assign(new Error('finished'), { kind: 'finished' })
    ]) {
        run.fetchError = error;
        await run.internals.requestLlmSecondOpinionFresh({ mode: 'send', gameId: 'g-1', dialog: [] });
        const rendered = lastAnswerHtml(run);
        assert.match(rendered, /Матч ещё не начался|Матч завершён/);
        assert.doesNotMatch(rendered, /slf-llm-chat-retry/, 'inactive states are not retryable');
        assert.equal(run.advisorCalls.length, 0);
    }

    assert.equal(
        run.internals.llmRefreshErrorText(Object.assign(new Error('p'), { kind: 'paused' })),
        'Матч на паузе или статус недоступен. Обновите страницу и повторите попытку.'
    );
    assert.equal(
        run.internals.llmRefreshErrorText(Object.assign(new Error('s'), { kind: 'stale_tactic' })),
        'Тактика изменилась во время обновления данных. Запрос не отправлен. Повторите попытку.'
    );
});

test('UI preflight: game change during refresh -> identity mismatch, no advisor POST', async () => {
    const run = createUiRealm();
    run.changeGameDuringRefresh = true;

    const answer = await run.internals.requestLlmSecondOpinionFresh({ mode: 'button', gameId: 'g-1' });

    assert.equal(answer, null);
    assert.equal(run.advisorCalls.length, 0, 'a different match is never sent to the advisor');
    assert.equal(run.currentGameId, 'g-2');
    assert.equal(lastAnswerHtml(run).includes('Не удалось обновить данные матча'), true);
    assert.equal(run.checkpoints.length, 0, 'identity is rechecked before the checkpoint');
});

test('UI preflight: controls changed across the checkpoint -> stale_tactic, no advisor POST', async () => {
    const run = createUiRealm();
    run.changeControlsDuringCheckpoint = true;

    const answer = await run.internals.requestLlmSecondOpinionFresh({ mode: 'button', gameId: 'g-1' });

    assert.equal(answer, null);
    assert.equal(run.advisorCalls.length, 0, 'rules and payload would describe different tactics');
    assert.equal(run.checkpoints.length, 1, 'the checkpoint itself still ran');
    assert.match(lastAnswerHtml(run), /Тактика изменилась во время обновления данных/);

    // The guard is released after the stale_tactic rejection too.
    run.changeControlsDuringCheckpoint = false;
    const retried = await run.internals.requestLlmSecondOpinionFresh({ mode: 'button' });
    assert.equal(retried && retried.available, true);
    assert.equal(run.advisorCalls.length, 1);
});

test('UI preflight: foreign target changed across the checkpoint -> stale_tactic, no advisor POST', async () => {
    const run = createUiRealm();
    run.changeTargetDuringCheckpoint = true;

    const answer = await run.internals.requestLlmSecondOpinionFresh({ mode: 'button', gameId: 'g-1' });

    assert.equal(answer, null);
    assert.equal(run.advisorCalls.length, 0);
    assert.equal(run.foreignTarget.value, 'away');
    assert.match(lastAnswerHtml(run), /Тактика изменилась во время обновления данных/);
});

// ---------------------------------------------------------------------------
// Realm 7: explicit live=[] desktop observations (#488)
// ---------------------------------------------------------------------------
//
// On the real game.php page the two match teams are exposed semantically, in
// home/away order:
//   * .g3-scoreline .g3-team--home/--away a[href*="roster.php?id="]
//     (the roster anchor ITSELF carries .g3-team__name — there is no nested
//     .g3-team__name wrapper around it)
//   * .gn1 / .gn2 positional goals nodes carrying stat-<id>-goals (fallback)
// Generic stat-<id>-* counter nodes are NOT enough: their document order does
// not identify which side is home. The desktop JSON sometimes answers with an
// explicit empty `live: []` even though the match is live — the per-team
// counters are still present under `t`. There is then no live entry to read
// team ids from, so the refresh must capture them from the DOM BEFORE the
// fetch and pass them to normalizeDesktopObservation as its third argument,
// keeping that snapshot immutable for the rest of the transaction.
//
// These cases pin that contract against the real module source. On the
// unmodified source every "success" case below fails with `identity_mismatch`
// ("game id not found in live list") — exactly the regression they reproduce.

// Install a semantic DOM stub on a parser realm. Sources, in priority order:
//   g3HomeId/g3AwayId -> g3-scoreline roster links (home/away)
//   gn1Id/gn2Id       -> positional fallback (gn1 = home, gn2 = away)
//   statIds           -> generic stat nodes (insufficient on their own)
function installTeamIdDom(realm, {
    g3HomeId = null,
    g3AwayId = null,
    gn1Id = null,
    gn2Id = null,
    statIds = []
} = {}) {
    const link = id => id == null ? null : { href: `roster.php?id=${id}`, textContent: `team-${id}` };
    const g3Home = link(g3HomeId);
    const g3Away = link(g3AwayId);
    const gn1 = gn1Id == null ? null : { classList: ['indarkbig', 'gn1', `stat-${gn1Id}-goals`], textContent: '3' };
    const gn2 = gn2Id == null ? null : { classList: ['indarkbig', 'gn2', `stat-${gn2Id}-goals`], textContent: '0' };
    const genericStatNodes = statIds.flatMap(id =>
        ['power2', 'pos', 'shots'].map(key => ({ classList: [`stat-${id}-${key}`] }))
    );
    const allStatNodes = [gn1, gn2, ...genericStatNodes].filter(Boolean);

    realm.document = {
        body: { innerText: '' },
        querySelector(sel) {
            // Pin the EXACT real selector. On the real g3 DOM the roster anchor
            // itself carries .g3-team__name, so the correct selector has no
            // `.g3-team__name ` descendant segment. The old nested
            // `.g3-team__name a[...]` selector must return null here — that is
            // the live-probe defect this suite reproduces on current production.
            if (sel === '.g3-scoreline .g3-team--home a[href*="roster.php?id="]') return g3Home;
            if (sel === '.g3-scoreline .g3-team--away a[href*="roster.php?id="]') return g3Away;
            if (/\.gn1\b/.test(sel)) return gn1;
            if (/\.gn2\b/.test(sel)) return gn2;
            return null;
        },
        querySelectorAll(sel) {
            if (/\.gn1\b/.test(sel)) return gn1 ? [gn1] : [];
            if (/\.gn2\b/.test(sel)) return gn2 ? [gn2] : [];
            if (sel.includes('roster.php?id=')) return [g3Home, g3Away].filter(Boolean);
            if (sel.includes('stat-')) return allStatNodes;
            return [];
        }
    };
    return { g3HomeId, g3AwayId, gn1Id, gn2Id, statIds };
}

// Back-compat helper used by the original #488 cases: g3 roster links in
// home/away order plus generic stat nodes, mirroring the browser fixture.
function withSemanticTeamIds(realm, { homeId = 23698, awayId = 99999 } = {}) {
    return {
        ...installTeamIdDom(realm, { g3HomeId: homeId, g3AwayId: awayId, statIds: [homeId, awayId] }),
        homeId,
        awayId
    };
}

// A valid observation payload whose live[] is explicitly empty and whose t
// table is keyed by the DOM team ids (goals 1:3 -> scoreState 'losing').
function emptyLivePayload(homeId, awayId, overrides = {}) {
    const payload = validDesktopPayload({ live: [] });
    payload.t = {
        [String(homeId)]: teamTable(1, { pos: 48, shots: 6, ontarget: 2, xG: 0.7 }),
        [String(awayId)]: teamTable(3, { pos: 52, shots: 11, ontarget: 6, xG: 1.9 })
    };
    return Object.assign(payload, overrides);
}

function fetchWithPayload(parser, payload) {
    return parser.fetchDesktopObservation({
        gameId: '777',
        fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify(payload) })
    });
}

// Fail-closed assertions: the exact `kind` is part of the classified-error
// contract, but several guards legitimately map to either identity_mismatch
// (no usable identity) or invalid_observation (malformed data).
function throwsWithKind(fn, kinds, message) {
    assert.throws(fn, error => {
        assert.ok(kinds.includes(error && error.kind),
            `expected kind in [${kinds}], got ${error && error.kind}: ${error && error.message}`);
        return true;
    }, message);
}

function rejectsWithKind(promise, kinds, message) {
    return assert.rejects(promise, error => {
        assert.ok(kinds.includes(error && error.kind),
            `expected kind in [${kinds}], got ${error && error.kind}: ${error && error.message}`);
        return true;
    }, message);
}

test('empty live[]: fetchDesktopObservation captures semantic DOM team ids in home/away order', async () => {
    const realm = createParserRealm();
    const { homeId, awayId } = withSemanticTeamIds(realm);
    const parser = realm.__MatchStatsParser;

    const observation = await fetchWithPayload(parser, emptyLivePayload(homeId, awayId));

    assert.equal(observation.gameId, '777');
    assert.deepEqual(plain(observation.teams), [homeId, awayId], 'home/away order comes from the DOM');
    assert.deepEqual(plain(observation.score), { home: 1, away: 3 }, 'goals come from t[teamId], not raw.score');
    assert.equal(observation.status, 'live');
    assert.equal(observation.minuteInfo.effectiveMinute, 55);
    assert.equal(observation.stats[0].teamId, homeId);
    assert.equal(observation.stats[1].teamId, awayId);
});

test('empty live[]: normalizeDesktopObservation uses semantic DOM team ids directly', () => {
    const realm = createParserRealm();
    const { homeId, awayId } = withSemanticTeamIds(realm);
    const parser = realm.__MatchStatsParser;

    // The ids captured from the DOM are handed to normalize as its THIRD
    // argument: normalizeDesktopObservation(payload, gameId, [homeId, awayId]).
    const observation = parser.normalizeDesktopObservation(
        emptyLivePayload(homeId, awayId), '777', [homeId, awayId]
    );

    assert.deepEqual(plain(observation.teams), [homeId, awayId]);
    assert.deepEqual(plain(observation.score), { home: 1, away: 3 });
    assert.equal(observation.stats[0].teamId, homeId);
    assert.equal(observation.stats[1].teamId, awayId);
});

test('empty live[]: semantic team ids are captured before the fetch and stay immutable', async () => {
    const realm = createParserRealm();
    const { homeId, awayId } = withSemanticTeamIds(realm);
    const parser = realm.__MatchStatsParser;
    const payload = emptyLivePayload(homeId, awayId);

    const observation = await parser.fetchDesktopObservation({
        gameId: '777',
        fetchImpl: async () => {
            // The DOM changes while the request is in flight. The ids captured
            // before the fetch must still be the ones used for normalization.
            withSemanticTeamIds(realm, { homeId: 11111, awayId: 22222 });
            return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
        }
    });

    assert.deepEqual(plain(observation.teams), [homeId, awayId], 'pre-fetch ids survive a DOM mutation');
});

test('empty live[]: captured home/away order survives non-sorted ids and reversed t-key insertion', async () => {
    const realm = createParserRealm();
    const homeId = 99999; // home id > away id: not sorted ascending
    const awayId = 23698;
    installTeamIdDom(realm, { g3HomeId: homeId, g3AwayId: awayId });
    const parser = realm.__MatchStatsParser;

    const payload = emptyLivePayload(homeId, awayId);
    // Insert the away table first and the home table second: t-key insertion
    // order must not decide which side is home.
    const homeTable = payload.t[String(homeId)];
    const awayTable = payload.t[String(awayId)];
    payload.t = { [String(awayId)]: awayTable, [String(homeId)]: homeTable };

    const observation = await fetchWithPayload(parser, payload);

    assert.deepEqual(plain(observation.teams), [homeId, awayId],
        'home/away order comes from captured ids, not sorted ids or t-key order');
    assert.deepEqual(plain(observation.score), { home: 1, away: 3 },
        'home goals from t[homeId], away goals from t[awayId]');
    assert.equal(observation.stats[0].teamId, homeId);
    assert.equal(observation.stats[1].teamId, awayId);
});

test('empty live[]: gn1/gn2 positional ids are used when g3 home/away roster links are absent', async () => {
    const realm = createParserRealm();
    const homeId = 23698;
    const awayId = 99999;
    installTeamIdDom(realm, { gn1Id: homeId, gn2Id: awayId }); // no g3 links
    const parser = realm.__MatchStatsParser;

    const observation = await fetchWithPayload(parser, emptyLivePayload(homeId, awayId));

    assert.deepEqual(plain(observation.teams), [homeId, awayId], 'gn1 = home, gn2 = away');
    assert.deepEqual(plain(observation.score), { home: 1, away: 3 });
});

test('empty live[]: generic stat-node document order alone is not accepted as team ids', async () => {
    const realm = createParserRealm();
    installTeamIdDom(realm, { statIds: [23698, 99999] }); // generic stat nodes only
    const parser = realm.__MatchStatsParser;

    await rejectsWithKind(
        fetchWithPayload(parser, emptyLivePayload(23698, 99999)),
        ['identity_mismatch', 'invalid_observation'],
        'generic stat nodes do not identify home/away'
    );
});

test('empty live[]: an exact live entry matching the captured DOM ids is used', async () => {
    const realm = createParserRealm();
    withSemanticTeamIds(realm); // DOM ids 23698/99999
    const parser = realm.__MatchStatsParser;
    // live[] carries this game with the SAME pair as the DOM.
    const payload = validDesktopPayload({ live: [{ id: '777', team_1: 23698, team_2: 99999 }] });
    payload.t = {
        '23698': teamTable(2),
        '99999': teamTable(1, { pos: 45, shots: 5, ontarget: 2, xG: 0.4 })
    };

    const observation = await fetchWithPayload(parser, payload);

    assert.deepEqual(plain(observation.teams), [23698, 99999], 'exact live entry is preferred');
    assert.deepEqual(plain(observation.score), { home: 2, away: 1 });
});

test('empty live[]: an exact live pair conflicting with captured DOM ids rejects', async () => {
    const realm = createParserRealm();
    withSemanticTeamIds(realm); // DOM ids 23698/99999
    const parser = realm.__MatchStatsParser;
    // live[] carries this game with a DIFFERENT pair (10/20) than the DOM.
    const payload = validDesktopPayload();

    await rejectsWithKind(
        fetchWithPayload(parser, payload),
        ['identity_mismatch'],
        'a live pair that conflicts with the captured DOM pair must not be accepted'
    );
});

test('duplicate exact live entries reject instead of picking the first', async () => {
    const realm = createParserRealm();
    withSemanticTeamIds(realm);
    const parser = realm.__MatchStatsParser;
    const payload = validDesktopPayload();
    payload.live.push({ id: '777', team_1: 30, team_2: 40 }); // second entry for the same game

    await rejectsWithKind(
        fetchWithPayload(parser, payload),
        ['invalid_observation', 'identity_mismatch'],
        'two live entries for the same game id are ambiguous'
    );
});

test('missing or non-array live[] rejects instead of being treated as empty', () => {
    const realm = createParserRealm();
    const parser = realm.__MatchStatsParser;
    const captured = [23698, 99999];
    for (const live of [undefined, null, '[]', { 0: { id: '777' } }]) {
        const payload = validDesktopPayload();
        if (live === undefined) delete payload.live; else payload.live = live;
        throwsWithKind(
            () => parser.normalizeDesktopObservation(payload, '777', captured),
            ['invalid_observation', 'identity_mismatch', 'non_json'],
            `live=${JSON.stringify(live)} must not be treated as an empty live list`
        );
    }
});

test('malformed exact live entry rejects', () => {
    const realm = createParserRealm();
    const parser = realm.__MatchStatsParser;
    const captured = [23698, 99999];
    const malformed = [
        { id: '777' },                                  // no team ids
        { id: '777', team_1: 23698 },                   // only one side
        { id: '777', team_1: 23698, team_2: 23698 },    // non-distinct
        { id: '777', team_1: 'abc', team_2: 99999 },    // non-numeric
        { id: '777', team_1: 0, team_2: 99999 }         // invalid id
    ];
    for (const entry of malformed) {
        const payload = validDesktopPayload({ live: [entry] });
        throwsWithKind(
            () => parser.normalizeDesktopObservation(payload, '777', captured),
            ['invalid_observation'],
            `malformed live entry ${JSON.stringify(entry)} must reject`
        );
    }
});

test('empty live[]: invalid, extra or non-distinct captured ids reject', () => {
    const realm = createParserRealm();
    const parser = realm.__MatchStatsParser;
    const badCaptured = [
        [23698],                       // missing away id
        [23698, 23698],                // non-distinct
        [23698, 99999, 11111],         // extra id
        ['abc', 99999],                // non-numeric
        [0, 99999]                     // invalid id
    ];
    for (const captured of badCaptured) {
        throwsWithKind(
            () => parser.normalizeDesktopObservation(emptyLivePayload(23698, 99999), '777', captured),
            ['invalid_observation', 'identity_mismatch'],
            `captured ids ${JSON.stringify(captured)} must reject`
        );
    }
});

test('exact-live path still works when DOM ids are unavailable', async () => {
    const realm = createParserRealm(); // default document: no roster links / stat nodes
    const parser = realm.__MatchStatsParser;

    const observation = await fetchWithPayload(parser, validDesktopPayload());

    assert.deepEqual(plain(observation.teams), [10, 20], 'exact live entry is used without DOM ids');
    assert.deepEqual(plain(observation.score), { home: 2, away: 1 });
});

test('empty live[]: a non-empty live list without the expected id fails closed (no DOM fallback)', async () => {
    const realm = createParserRealm();
    withSemanticTeamIds(realm);
    const parser = realm.__MatchStatsParser;
    const payload = validDesktopPayload({ live: [{ id: 'another-game', team_1: 10, team_2: 20 }] });

    await rejectsWithKind(
        fetchWithPayload(parser, payload),
        ['identity_mismatch'],
        'a conflicting live list must not silently fall back to DOM ids'
    );
});

test('empty live[]: no semantic DOM team ids fails closed', async () => {
    const realm = createParserRealm(); // default document: no roster links / stat nodes
    const parser = realm.__MatchStatsParser;

    await rejectsWithKind(
        fetchWithPayload(parser, validDesktopPayload({ live: [] })),
        ['identity_mismatch', 'invalid_observation'],
        'no team ids -> no observation'
    );
});

test('empty live[]: ambiguous DOM team ids (single side) fail closed', async () => {
    const realm = createParserRealm();
    installTeamIdDom(realm, { g3HomeId: 23698 }); // only one side
    const parser = realm.__MatchStatsParser;
    const payload = validDesktopPayload({ live: [] });
    payload.t = { '23698': teamTable(1) };

    await rejectsWithKind(
        fetchWithPayload(parser, payload),
        ['identity_mismatch', 'invalid_observation'],
        'one team id cannot identify both sides'
    );
});

test('UI preflight: empty-live validation failure -> zero advisor POSTs, retryable message', async () => {
    const run = createUiRealm();
    run.internals.rememberLlmDialogTurn('g-1', 'user', 'что менять?', 1000);
    const dialog = run.internals.llmDialogForGame('g-1').slice();
    // Simulate the empty-live observation failing validation (no team ids).
    run.fetchError = Object.assign(new Error('game id not found in live list'), { kind: 'identity_mismatch' });

    const answer = await run.internals.requestLlmSecondOpinionFresh({ mode: 'send', gameId: 'g-1', dialog });

    assert.equal(answer, null);
    assert.equal(run.advisorCalls.length, 0, 'a failed empty-live refresh never reaches the advisor');
    assert.match(lastAnswerHtml(run), /Не удалось обновить данные матча/);
    assert.match(lastAnswerHtml(run), /Повторите попытку/);
    const turns = run.internals.llmDialogForGame('g-1');
    assert.equal(turns.length, 1, 'no assistant turn invented on validation failure');
});

// Adversarial-review finding (SLF #488): readMatchTeamIds() runs synchronously
// before the fetch/try block. An unexpected DOM failure there must be classified
// fail-closed (invalid_observation), never leak as a raw unclassified error, and
// must abort before any network request is made.
test('fetchDesktopObservation: a throwing DOM team-id capture is classified invalid_observation and never fetches', async () => {
    const realm = createParserRealm();
    const parser = realm.__MatchStatsParser;
    realm.document.querySelector = () => { throw new Error('DOM capture exploded'); };

    let fetchCalls = 0;
    const fetchImpl = async () => {
        fetchCalls += 1;
        return { ok: true, status: 200, text: async () => JSON.stringify(validDesktopPayload()) };
    };

    await assert.rejects(
        parser.fetchDesktopObservation({ gameId: '777', fetchImpl }),
        error => {
            assert.equal(error && error.kind, 'invalid_observation',
                `expected a classified invalid_observation, got ${error && error.kind}: ${error && error.message}`);
            return true;
        }
    );
    assert.equal(fetchCalls, 0, 'a failed DOM team-id capture must not reach the network');
});

// #523: the shared generation starts at zero and the fresh advisor transaction
// increments it before preflight, invalidating the previous action generation.
test('UI #523 generation initializes and fresh request increments it', async () => {
    const run = createUiRealm();
    assert.equal(run.internals.ensureRecommendationGeneration(), 0);
    const answer = await run.internals.requestLlmSecondOpinionFresh({ mode: 'button', gameId: 'g-1' });
    assert.equal(answer && answer.available, true);
    assert.equal(run.context.STATE.recommendationGeneration, 1);
});

// #523: an advisor response that arrives after the rule token was applied is
// dropped. The pre-request thinking placeholder may remain, but the late model
// answer itself must never be mounted.
test('UI #523 late advisor answer after application is dropped', async () => {
    const run = createUiRealm();
    let resolveAdvisor = null;
    run.context.Api.postJson = (collection, payload) => {
        if (collection === 'advisor') {
            run.order.push('advisor');
            run.advisorCalls.push({ collection, payload });
            return new Promise(resolve => {
                resolveAdvisor = () => resolve({
                    available: true,
                    adviceId: 'late-advice',
                    preset: 'Emery_BalancedBase_v11',
                    presetLabel: 'Emery Balanced Base',
                    confidence: 'medium',
                    reason: 'late-model-reason',
                    model: 'test-model',
                    latencyMs: 1200
                });
            });
        }
        return Promise.resolve({});
    };

    const pending = run.internals.requestLlmSecondOpinionFresh({ mode: 'button', gameId: 'g-1' });
    for (let i = 0; i < 20 && !resolveAdvisor; i += 1) {
        await new Promise(resolve => setImmediate(resolve));
    }
    assert.ok(resolveAdvisor, 'advisor request reached the pending mock');
    run.context.STATE.finalTacticRecommendation = {
        token: 'late-token', generation: run.context.STATE.recommendationGeneration
    };
    run.context.STATE.finalTacticApplyToken = 'late-token';
    run.context.STATE.finalTacticApplyStatus = 'applied';
    resolveAdvisor();
    const answer = await pending;
    assert.equal(answer, null, 'late answer is not returned as a fresh answer');
    const mountedAnswers = (run.answerPanel.children || []).filter(node =>
        node && !node.removed && node.id === 'slf-llm-second-opinion-answer');
    assert.equal(mountedAnswers.some(node => String(node.html || '').includes('late-model-reason')), false,
        'late model answer is not mounted');
    assert.ok(run.logs.some(line => line.includes('поздно')), 'late-answer drop is logged');
});
