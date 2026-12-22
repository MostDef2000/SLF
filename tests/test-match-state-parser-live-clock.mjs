#!/usr/bin/env node
// SLF fix: markerless live match DOM clock (.current_minute) + status precedence.
// ============================================================
// Reproduces the live-page defect: the FM2026 live page renders the clock in
// `.current_minute` (e.g. "63") and has NO textual status markers in innerText
// (no "Идёт N мин", no "Матч окончен", no "Перерыв"). Base getStatus() returns
// "unknown" and readMinuteInfo() returns the null-clock record.
//
// Contract under test (architect design v2):
//   getStatus() precedence:
//     1. finished text regex
//     2. live-minute text regex
//     3. halftime text regex
//     4. valid `.current_minute` DOM clock -> live
//     5. unknown
//   DOM clock: trimmed textContent, complete decimal integer 1..120 only;
//   reject missing/empty/0/121/malformed.
//   readMinuteInfo(): textual regex first (incl. "90+3"), else DOM clock via
//   minuteInfoFromParts(domMinute), else null-clock record.
//
// Real evidence (sanitized):
//   live page: .current_minute="63", .g3-score, .g3-timeline__scale "1' 45' 90'",
//              no status markers in innerText.
//   finished page: "Матч окончен" text, no .current_minute.
//
// Modules are loaded from src/ into a Node vm realm; only browser host
// capabilities (document/location) are stubbed. No mocks of the parser.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

const DEGENERATE_MINUTE = {
    rawMinute: null,
    baseMinute: null,
    stoppageMinute: 0,
    effectiveMinute: null,
    isStoppage: false
};

const LIVE_PAGE_TEXT = "Луч 1 : 0 Соперник\n1' 45' 90'\nВладение 55% 45%";
const FINISHED_PAGE_TEXT = 'Матч окончен. Финальный свисток.\nЛуч 3 : 0 Соперник';
const PRE_MATCH_TEXT = 'Луч 0 : 0 Соперник\nМатч ещё не начался';
const HALFTIME_TEXT = 'Перерыв\nЛуч 1 : 0 Соперник';

function createParserRealm({ innerText = '', clockText = null, hasClock = false } = {}) {
    const clockElement = hasClock ? { textContent: clockText } : null;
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
        document: {
            body: { innerText },
            querySelector(selector) {
                if (selector === '.current_minute') return clockElement;
                return null;
            },
            querySelectorAll: () => []
        },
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
    return sandbox.__MatchStateParser;
}

test('case 1: markerless live page with .current_minute="63" -> live, minute 63', () => {
    const parser = createParserRealm({ innerText: LIVE_PAGE_TEXT, hasClock: true, clockText: '63' });
    assert.equal(parser.getStatus(), 'live');
    assert.deepEqual(plain(parser.readMinuteInfo()), {
        rawMinute: '63',
        baseMinute: 63,
        stoppageMinute: 0,
        effectiveMinute: 63,
        isStoppage: false
    });
    assert.equal(parser.readMinute(), 63);
});

test('case 1b: DOM clock textContent is trimmed before validation', () => {
    const parser = createParserRealm({ innerText: LIVE_PAGE_TEXT, hasClock: true, clockText: ' 63 ' });
    assert.equal(parser.getStatus(), 'live');
    assert.equal(parser.readMinuteInfo().baseMinute, 63);
    assert.equal(parser.readMinute(), 63);
});

test('case 2: finished page with "Матч окончен" and no clock -> finished', () => {
    const parser = createParserRealm({ innerText: FINISHED_PAGE_TEXT, hasClock: false });
    assert.equal(parser.getStatus(), 'finished');
    assert.deepEqual(plain(parser.readMinuteInfo()), DEGENERATE_MINUTE);
    assert.equal(parser.readMinute(), null);
});

test('case 3: finished marker plus stale .current_minute="63" -> finished precedence', () => {
    const parser = createParserRealm({ innerText: FINISHED_PAGE_TEXT, hasClock: true, clockText: '63' });
    assert.equal(parser.getStatus(), 'finished');
});

test('case 4: pre-match 0:0, no clock, no markers -> unknown, minute null', () => {
    const parser = createParserRealm({ innerText: PRE_MATCH_TEXT, hasClock: false });
    assert.equal(parser.getStatus(), 'unknown');
    assert.deepEqual(plain(parser.readMinuteInfo()), DEGENERATE_MINUTE);
    assert.equal(parser.readMinute(), null);
});

test('case 5: halftime marker plus retained .current_minute -> halftime precedence, clock still readable', () => {
    const parser = createParserRealm({ innerText: HALFTIME_TEXT, hasClock: true, clockText: '45' });
    assert.equal(parser.getStatus(), 'halftime');
    // readMinuteInfo has no status gate: textual regex first, else DOM clock.
    assert.deepEqual(plain(parser.readMinuteInfo()), {
        rawMinute: '45',
        baseMinute: 45,
        stoppageMinute: 0,
        effectiveMinute: 45,
        isStoppage: false
    });
});

test('case 6: completed 0:0 with finished marker -> finished', () => {
    const parser = createParserRealm({
        innerText: 'Матч окончен. Финальный свисток.\nЛуч 0 : 0 Соперник',
        hasClock: false
    });
    assert.equal(parser.getStatus(), 'finished');
    assert.deepEqual(plain(parser.readMinuteInfo()), DEGENERATE_MINUTE);
});

test('case 7: invalid DOM clock values never infer live', () => {
    for (const clockText of ['0', '121', '', 'abc', '63x']) {
        const parser = createParserRealm({ innerText: LIVE_PAGE_TEXT, hasClock: true, clockText });
        assert.equal(parser.getStatus(), 'unknown', `clock ${JSON.stringify(clockText)} must not infer live`);
        assert.deepEqual(
            plain(parser.readMinuteInfo()),
            DEGENERATE_MINUTE,
            `clock ${JSON.stringify(clockText)} must degrade to the null-clock record`
        );
        assert.equal(parser.readMinute(), null);
    }
});

test('case 8: valid DOM clock 90/91/120 -> live with existing normalization preserved', () => {
    const cases = [
        { clockText: '90', expected: { rawMinute: '90', baseMinute: 90, stoppageMinute: 0, effectiveMinute: 90, isStoppage: false } },
        { clockText: '91', expected: { rawMinute: '91', baseMinute: 91, stoppageMinute: 0, effectiveMinute: 90, isStoppage: true } },
        { clockText: '120', expected: { rawMinute: '120', baseMinute: 120, stoppageMinute: 0, effectiveMinute: 90, isStoppage: true } }
    ];
    for (const { clockText, expected } of cases) {
        const parser = createParserRealm({ innerText: LIVE_PAGE_TEXT, hasClock: true, clockText });
        assert.equal(parser.getStatus(), 'live', `clock ${clockText} must infer live`);
        assert.deepEqual(plain(parser.readMinuteInfo()), expected, `clock ${clockText} normalization`);
        assert.equal(parser.readMinute(), 90, `clock ${clockText} effective minute clamps to 90`);
    }
});

test('case 9: textual "90+3" minute plus DOM clock -> textual stoppage semantics win', () => {
    const parser = createParserRealm({
        innerText: "Идёт '90+3 мин\nЛуч 1 : 0 Соперник",
        hasClock: true,
        clockText: '63'
    });
    assert.equal(parser.getStatus(), 'live');
    assert.deepEqual(plain(parser.readMinuteInfo()), {
        rawMinute: '90+3',
        baseMinute: 90,
        stoppageMinute: 3,
        effectiveMinute: 90,
        isStoppage: true
    });
    assert.equal(parser.readMinute(), 90);
});
