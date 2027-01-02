#!/usr/bin/env node
// B7/#525: scanner storage cleanup and bundle-order initialization.
// The active runtime key is v10.  v1–v9 are legacy and must be purged, while
// an active resumable v10 record and unrelated keys must survive policy load.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const V10_KEY = 'slf_transfer_candidate_scanner_v10_meta';
const EXPECTED_CHAIN = [
    'v1', 'v2', 'v3_meta', 'v4_meta', 'v5_meta', 'v6_meta', 'v7_meta', 'v8_meta', 'v9_meta'
].map(suffix => `slf_transfer_candidate_scanner_${suffix}`);

function loadBundle({ preseed = null } = {}) {
    const storage = new Map();
    const writes = [];
    const removed = [];
    if (preseed) storage.set(V10_KEY, JSON.stringify(preseed));
    const context = {
        console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
        URL, URLSearchParams, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error,
        Node: { TEXT_NODE: 3 },
        location: { pathname: '/game.php', search: '', href: 'https://slf.fm/game.php', origin: 'https://slf.fm' },
        document: { readyState: 'complete', getElementById: () => null, addEventListener: () => {} },
        window: { addEventListener: () => {} },
        setTimeout: () => 0,
        clearTimeout: () => {},
        localStorage: {
            getItem: key => storage.has(key) ? storage.get(key) : null,
            setItem: (key, value) => { writes.push({ key, value: String(value) }); storage.set(key, String(value)); },
            removeItem: key => { removed.push(key); storage.delete(key); }
        }
    };
    context.globalThis = context;
    vm.createContext(context);
    for (const file of [
        'src/modules/transfer-analyzer/transfer-candidate-scanner.js',
        'src/modules/transfer-analyzer/transfer-candidate-pagination-policy.js',
        'src/modules/transfer-analyzer/transfer-candidate-full-market-policy.js',
        'src/modules/transfer-analyzer/transfer-candidate-four-ranking-policy.js'
    ]) vm.runInContext(read(file), context, { filename: file });
    vm.runInContext('globalThis.__Scanner = TransferCandidateScanner;', context);
    return { scanner: context.__Scanner, storage, writes, removed };
}

// 1. Effective runtime contract: v10 is active; the complete v1–v9 chain is
// declared by the scanner base, not by later policy load-order mutations.
{
    const { scanner } = loadBundle();
    assert.equal(scanner.storageKey, V10_KEY, 'active storageKey must be v10_meta');
    assert.equal(scanner.schema, V10_KEY, 'active schema must be v10_meta');
    assert.deepEqual(plain(scanner.legacyStorageKeys).sort(), [...EXPECTED_CHAIN].sort(), 'scanner declares the full v1–v9 legacy chain');
}

// 2. Bundle-order initialization: a preseeded resumable v10 record is not
// reset or re-pointed by pagination/full-market/four-ranking policy evaluation.
{
    const active = {
        schema: V10_KEY,
        baseUrl: 'https://slf.fm/transfers.php?sort=2',
        totalPlayers: 4106,
        pageSize: 50,
        totalPages: 83,
        nextPage: 4,
        scannedPages: 4,
        indexedPlayers: 200,
        enrichedPlayers: 20,
        maxPrice: 0,
        phase: 'scan'
    };
    const { scanner, storage, writes } = loadBundle({ preseed: active });
    assert.equal(scanner.state, null, 'policies must not initialize state during bundle evaluation');
    assert.equal(writes.length, 0, 'policies must not overwrite active metadata at load');
    const loaded = scanner.loadMeta();
    assert.equal(loaded.schema, V10_KEY);
    assert.equal(loaded.nextPage, 4, 'resumable checkpoint survives bundle order');
    assert.equal(loaded.totalPages, 83);
    assert.equal(loaded.phase, 'scan');
    assert.equal(JSON.parse(storage.get(V10_KEY)).nextPage, 4, 'preseeded bytes remain intact');
}

// 3. Purge v1–v9, preserve active v10 and unrelated keys.
{
    const active = { schema: V10_KEY, phase: 'scan', nextPage: 2, totalPages: 83 };
    const { scanner, storage, removed } = loadBundle({ preseed: active });
    [...EXPECTED_CHAIN, V10_KEY, 'slf_unrelated_key'].forEach(key => storage.set(key, '{"keep":true}'));
    // Restore the resumable value after seeding the purge fixtures.
    storage.set(V10_KEY, JSON.stringify(active));
    removed.length = 0;
    scanner.cleanupLegacyBrowserStorage();
    for (const key of EXPECTED_CHAIN) assert.equal(storage.has(key), false, `legacy key must be purged: ${key}`);
    assert.equal(storage.has(V10_KEY), true, 'active v10 metadata must never be deleted');
    assert.equal(removed.includes(V10_KEY), false, 'cleanup must not even attempt to remove active v10');
    assert.equal(storage.has('slf_unrelated_key'), true, 'unrelated keys are untouched');
    assert.equal(scanner.loadMeta().nextPage, 2, 'active resumable metadata remains readable after purge');
}

console.log('OK: scanner purges v1–v9, preserves active v10 metadata and unrelated keys; bundle order is non-destructive');
