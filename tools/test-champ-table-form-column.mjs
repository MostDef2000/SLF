#!/usr/bin/env node
// Issue #507 — evaluate the real bundle-local module, minus its auto-start.
// RED authenticity: an empty-map computation stub fails the chronological
// last-five, home/away/draw, slider-zero and mixed-validity result assertions
// below (not just an API-existence check). The base SHA lacks this module.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const modulePath = new URL('../src/modules/team-management/champ-table-form-column.js', import.meta.url);
const source = readFileSync(modulePath, 'utf8');
const autoStart = /\nSLFChampTableFormColumn\.start\(\);\s*$/;
assert.match(source, autoStart);

function load({ window = {}, slider = null, ...globals } = {}) {
    const document = { getElementById: id => id === 'ct_tour' ? slider : null };
    return vm.runInNewContext(
        source.replace(autoStart, '') + '\nSLFChampTableFormColumn;',
        { document, window, ...globals },
        { filename: modulePath.pathname }
    );
}

const config = tours => ({ CHAMP_TABLE_CFG: { league_table: { tours } } });
// Join the VM arrays into strings so no assertion depends on realm prototypes.
const texts = form => Object.fromEntries([...form].map(([id, letters]) => [id, letters.join('')]));

test('orders tours numerically and keeps only each team’s last five eligible games', () => {
    // JS ordinarily enumerates integer keys in numeric order even without a sort.
    // Supply shuffled keys so both a missing sort and lexicographic sort go RED.
    const tours = new Proxy({
        1: [[10, 20, 2, 0]],
        2: [[20, 10, 0, 0]],
        3: [[20, 10, 2, 0]],
        4: [[10, 20, 1, 0]],
        10: [[20, 10, 0, 1], [30, 40, 0, 2]],
        11: [[10, 20, 1, 1]],
        12: [[10, 30, 0, 1]],
    }, { ownKeys: () => ['11', '2', '12', '3', '10', '1', '4'] });
    const { computeFormByTeam, resolveTourBound } = load();
    assert.equal(resolveTourBound(tours), 12, 'without a slider, include the final tour');
    assert.deepEqual(texts(computeFormByTeam(tours, resolveTourBound(tours))), {
        10: 'LWWDL', 20: 'DWLLD', 30: 'LW', 40: 'W',
    });
});

test('inverts away results, counts draws for both teams, and includes tour one at slider zero', () => {
    const slider = { value: '0' };
    const { computeFormByTeam, resolveTourBound } = load({ slider });
    const tours = { 1: [[10, 20, 2, 0]], 2: [[20, 10, 3, 0]], 3: [[10, 20, 1, 1]] };
    assert.equal(resolveTourBound(tours), 1);
    assert.deepEqual(texts(computeFormByTeam(tours, resolveTourBound(tours))), { 10: 'W', 20: 'L' });
    slider.value = '2';
    assert.deepEqual(texts(computeFormByTeam(tours, resolveTourBound(tours))), { 10: 'WLD', 20: 'LWD' });
});

test('ignores malformed and unplayed games and returns empty history when none qualify', () => {
    const { computeFormByTeam } = load();
    const tours = {
        1: [[10, 20, 2], [10, 20, null, 0], [10, 20, '1', 0], ['10', 20, 1, 0],
            [10, 20, Infinity, 0], [10, 20, 0, NaN], [10, 20, 0, 0]],
        2: { games: [[10, 20, 1, 0]] },
    };
    assert.deepEqual(texts(computeFormByTeam(tours, 2)), { 10: 'D', 20: 'D' });
    assert.deepEqual(texts(computeFormByTeam(tours, 0)), {});
    assert.deepEqual(texts(computeFormByTeam({}, 2)), {});
});

test('rejects invalid config and has no bound for empty or nonnumeric tours', () => {
    for (const window of [{}, { CHAMP_TABLE_CFG: {} }, config(null), config('not tours')]) {
        assert.equal(load({ window }).readChampConfig(), null);
    }
    for (const tours of [{}, { postponed: [] }]) {
        const api = load({ window: config(tours), slider: { value: '0' } });
        assert.equal(api.resolveTourBound(api.readChampConfig()), null);
    }
});

test('prefers the independent page realm and falls back to the userscript window', () => {
    const pageTours = { 1: [[10, 20, 1, 0]] };
    const localTours = { 1: [[30, 40, 0, 0]] };
    const window = config(localTours);
    assert.equal(load({ window, unsafeWindow: config(pageTours) }).readChampConfig(), pageTours);
    assert.equal(load({ unsafeWindow: config(pageTours) }).readChampConfig(), pageTours);
    assert.equal(load({ window }).readChampConfig(), localTours);
    assert.equal(load({ window, unsafeWindow: config(null) }).readChampConfig(), localTours);
});
