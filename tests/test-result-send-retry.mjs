#!/usr/bin/env node
// SLF fix/result-send-retry: bounded transport retry for finished match results.
// ============================================================
// Approved design v2 (architect):
//   - Retry lives INSIDE Api.postAppend (postAppendWithTelemetryOutbox) around
//     postAppendBeforeV2, BEFORE the outbox success/failure handlers, and only
//     for CONFIG.COLLECTIONS.MATCH_RESULTS.
//   - compactTransportRecord runs once; the prepared JSON-compatible payload is
//     detached ONCE and that detached copy is used for both attempts AND for
//     terminal outbox queueing. gameId/outbox key are calculated once.
//   - First attempt is immediate. On error.kind network|timeout wait a fixed
//     1000ms and retry exactly once. http/parse/abort/unknown propagate
//     immediately. A second failure propagates unchanged. Max 2 transport
//     attempts per logical send.
//   - Detach failure (non-serializable payload) must surface as a promise
//     rejection (no sync throw, no null/{} substitution, no transport attempt).
//   - Unchanged: sendMatchResult pending/sent bookkeeping, player observations
//     once per logical send, outbox replay (direct postAppendBeforeV2) NOT
//     retried, other collections single-attempt, advisor untouched.
//
// Harness: loads the REAL snapshot-engine.js, event-tracker.js,
// manual-state-integrity.js and manual-match-runtime.js into one vm realm
// (bundle order). Only the base Api transport (postAppend/post/postJson) is
// stubbed; the retry/outbox wrapper chain is the real code under test.
// Timers are deterministic (fake setTimeout) so the 1000ms backoff is
// observed without real sleeps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const snapshotEngineSource = read('src/modules/manual-match-telemetry/snapshot-engine.js');
const eventTrackerSource = read('src/modules/manual-match-telemetry/event-tracker.js');
const integritySource = read('src/modules/manual-match-telemetry/manual-state-integrity.js');
const runtimeSource = read('src/modules/manual-match-telemetry/manual-match-runtime.js');

function createScheduler() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const scheduled = [];
  function setTimeoutFake(fn, ms = 0, ...args) {
    const id = nextId++;
    const delay = Number(ms) || 0;
    timers.set(id, { id, fn, args, at: now + delay, delay });
    scheduled.push({ id, delay });
    return id;
  }
  function clearTimeoutFake(id) { timers.delete(id); }
  async function flushMicrotasks() {
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
    await new Promise(resolve => setImmediate(resolve));
  }
  async function runNextTimer() {
    if (!timers.size) return false;
    const [id, timer] = [...timers.entries()]
      .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
    timers.delete(id);
    now = Math.max(now, timer.at);
    timer.fn(...timer.args);
    await flushMicrotasks();
    return true;
  }
  async function runAllTimers(max = 20) {
    let count = 0;
    while (timers.size && count < max) {
      await runNextTimer();
      count += 1;
    }
    await flushMicrotasks();
    return count;
  }
  return { setTimeout: setTimeoutFake, clearTimeout: clearTimeoutFake, scheduled, timers, flushMicrotasks, runNextTimer, runAllTimers };
}

function makeSnapshot(overrides = {}) {
  return {
    ts: 1700000000000,
    gameId: 'game-1',
    status: 'finished',
    rawStatus: 'finished',
    minute: 90,
    bucket: '76-90',
    generationWindow: { index: 6, label: '76-90', effectiveMinute: 90 },
    score: { home: 1, away: 0 },
    teams: [1, 2],
    teamNames: ['Mine', 'Opponent'],
    myTeam: 1,
    matchOwnership: 'owned',
    currentTactic: { def_line: '1', press_line: '1', priority: [] },
    lineupRows: [
      { playerId: 101, name: 'P1', side: 'home', isStarter: true, position: 'GK', normalizedPosition: 'GK', positions: ['GK'], gridPosition: 'r1c1', slotSource: 'lineup_rows', skill: 70 },
      { playerId: 102, name: 'P2', side: 'away', isStarter: true, position: 'ST', normalizedPosition: 'ST', positions: ['ST'], gridPosition: 'r1c2', slotSource: 'lineup_rows', skill: 71 }
    ],
    shotsTable: [{ minute: 10, teamId: 1, playerId: 101, kind: 'shot', onTarget: true, xg: 0.2 }],
    eventsText: "10' Mine: shot on target",
    developerHints: [{ text: 'hint', severity: 'info' }],
    stats: [
      { teamId: 1, stats: { xG: 1.2, shots: 5, badActionsPct: 10, power: 100, defVector: 1, pressVector: 2 } },
      { teamId: 2, stats: { xG: 0.4, shots: 2, badActionsPct: 12, power: 95, defVector: 1, pressVector: 1 } }
    ],
    tacticTelemetry: {
      schema: 'slf_tactic_telemetry_v1',
      libraryVersion: 'test',
      recommendationSchema: 'test',
      riskAppetite: 'standard',
      currentPreset: 'Preset_A',
      currentTacticFingerprint: 'fp-1',
      initialPreset: 'Preset_A',
      transitionCount: 1,
      latestDecision: null,
      transitions: [{ atMinute: 10, fromPreset: 'Preset_A', toPreset: 'Preset_A', source: 'preset_apply', tacticFingerprint: 'fp-1' }]
    },
    ruleDecision: null,
    ...overrides
  };
}

function createHarness({ outbox = null, transportQueue = [] } = {}) {
  const scheduler = createScheduler();
  const transportCalls = [];
  const postCalls = [];
  const storage = new Map();
  const persisted = [];
  if (outbox) {
    storage.set('slf_manual_match_state_v2:game-1', JSON.stringify({
      schema: 'slf_manual_match_state_v2',
      gameId: 'game-1',
      sessionId: 'match-session|game-1',
      ts: 1700000000000,
      url: 'https://slf.fm/other.php',
      phaseSequence: 0,
      controlChangeSequence: 0,
      droppedOutboxCount: 0,
      openPhase: null,
      lastClosedPhaseId: null,
      pendingPhaseStart: null,
      lastSnapshotKey: null,
      lastAutoSnapshotWindow: null,
      lastObservedScoreState: null,
      lastObservedTacticFingerprint: null,
      lastResultKey: null,
      outbox: JSON.parse(JSON.stringify(outbox)),
      pendingPresetEvent: null,
      pendingEffectRetry: false,
      consumedPresetEventKey: null,
      manualTacticEventPending: false,
      recommendationFreeze: null,
      presetProgression: null,
      lastRecommendationHtml: null,
      lastRecommendationMeta: null,
      migratedFrom: null
    }));
  }
  const localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) {
      storage.set(key, String(value));
      if (key.startsWith('slf_manual_match_state_v2:')) persisted.push(JSON.parse(String(value)));
    },
    removeItem(key) { storage.delete(key); }
  };
  const queue = transportQueue.slice();
  const context = {
    console, Object, Array, Map, Set, Symbol, Date, Error, Promise, String, Number, JSON, Math, Boolean, RegExp,
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
    setInterval() { return 1; },
    clearInterval() {},
    localStorage,
    document: {
      readyState: 'complete',
      body: { addEventListener() {} },
      addEventListener() {}
    },
    location: { pathname: '/other.php', href: 'https://slf.fm/other.php' },
    window: {
      SLFActivePresetRegistry: {
        active: [],
        presets: {},
        suiteVersion: 'test-suite',
        recommendationSchema: 'test-schema',
        defaultRiskAppetite: 'standard'
      }
    },
    SLF_VERSION_INFO: { scriptVersion: '9.9.9-test' },
    BASE_PRESETS: {
      standard: { def_line: '2', press_line: '2', priority: [] },
      Preset_A: { def_line: '1', press_line: '1', priority: [] },
      Preset_B: { def_line: '2', press_line: '1', priority: [] }
    },
    CONFIG: { COLLECTIONS: {
      MATCH_SNAPSHOTS: 'match_snapshots_v2',
      MATCH_RESULTS: 'match_results_v2',
      PRESET_EVENTS: 'preset_events_v2',
      PRESET_EFFECTS: 'preset_effects_v2',
      PLAYER_OBSERVATIONS: 'player_observations_v2'
    } },
    STATE: {
      pendingPresetEvent: null,
      lastRuleDecision: null,
      presetProgression: null,
      suppressManualWatcherUntil: 0,
      tacticWatcherStarted: false,
      lastManualTactic: null,
      manualChangeTimer: null,
      telemetryV2PollTimer: null,
      tacticTransitionSourceHint: null,
      lastManualTelemetryFingerprint: null
    },
    MatchStateParser: {
      getGameId() { return 'game-1'; },
      getGenerationWindow(value) { return { index: value < 16 ? 1 : 2, label: value < 16 ? '01-15' : '16-30', effectiveMinute: value }; }
    },
    MatchTimingModel: { getTargetWindowAfterChange() { return { index: 2, label: '16-30' }; } },
    applyPresetAsync: async () => true,
    getCurrentTactic() { return { def_line: '1', press_line: '1', priority: [] }; },
    debugWarn() {},
    debugLog() {},
    Api: {
      postAppend(collection, payload, label) {
        let body = null;
        let bodyError = null;
        try { body = JSON.stringify(payload); } catch (error) { bodyError = error; }
        transportCalls.push({ collection, payload, label, body, bodyError });
        if (bodyError) return Promise.reject(bodyError);
        const behavior = queue.shift();
        if (!behavior) return Promise.resolve({ status: 200 });
        if (behavior.reject) return Promise.reject(behavior.reject);
        return Promise.resolve(behavior.resolve || { status: 200 });
      },
      post(collection, payload, label) {
        postCalls.push({ collection, payload, label });
        return Promise.resolve({ status: 200 });
      },
      postJson(collection, payload, label) {
        postCalls.push({ collection, payload, label, json: true });
        return Promise.resolve({});
      }
    }
  };
  vm.createContext(context);
  vm.runInContext(snapshotEngineSource, context, { filename: 'snapshot-engine.js' });
  vm.runInContext(`${eventTrackerSource}\n;globalThis.__EventTracker = EventTracker;`, context, { filename: 'event-tracker.js' });
  vm.runInContext(integritySource, context, { filename: 'manual-state-integrity.js' });
  vm.runInContext(`${runtimeSource}\n;globalThis.__SnapshotEngine = SnapshotEngine;`, context, { filename: 'manual-match-runtime.js' });
  const engine = context.__SnapshotEngine;
  return {
    context, engine, scheduler, transportCalls, postCalls, persisted, storage,
    getState() {
      const raw = storage.get('slf_manual_match_state_v2:game-1');
      return raw ? JSON.parse(raw) : null;
    }
  };
}

function startSend(harness, snapshot) {
  let syncError = null;
  let promise = null;
  try { promise = harness.engine.sendMatchResult(snapshot); } catch (error) { syncError = error; }
  const outcome = promise
    ? promise.then(value => ({ ok: true, value }), error => ({ ok: false, error }))
    : Promise.resolve({ ok: false, error: syncError });
  return { promise, outcome, syncError };
}

function transportError(kind, status) {
  const error = Object.assign(new Error(`${kind || 'unknown'} transport failure`), { kind });
  if (status != null) error.status = status;
  return error;
}

const results = [];
async function runCase(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`[result-send-retry] PASS ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log(`[result-send-retry] FAIL ${name}: ${error.message}`);
  }
}

// ---------------------------------------------------------------------------
// 1. network->success and timeout->success: 2 attempts, exactly 1 delay,
//    IDENTICAL serialized bodies.
// ---------------------------------------------------------------------------
async function retryThenSuccess(kind) {
  const harness = createHarness({
    transportQueue: [{ reject: transportError(kind) }, { resolve: { status: 200 } }]
  });
  const snapshot = makeSnapshot();
  const { outcome } = startSend(harness, snapshot);
  await harness.scheduler.flushMicrotasks();
  assert.equal(harness.transportCalls.length, 1, 'first attempt is immediate');
  assert.equal(harness.scheduler.scheduled.length, 1, 'exactly one retry delay scheduled');
  assert.equal(harness.scheduler.scheduled[0].delay, 1000, 'retry delay is fixed 1000ms');
  await harness.scheduler.runAllTimers();
  const result = await outcome;
  assert.equal(result.ok, true, `retry after ${kind} succeeds`);
  assert.equal(harness.transportCalls.length, 2, 'exactly two transport attempts');
  assert.equal(harness.scheduler.scheduled.length, 1, 'still exactly one delay');
  assert.equal(harness.transportCalls[0].collection, 'match_results_v2');
  assert.equal(harness.transportCalls[1].collection, 'match_results_v2');
  assert.equal(harness.transportCalls[0].body, harness.transportCalls[1].body, 'serialized bodies are identical');
}
await runCase('1a network->success', () => retryThenSuccess('network'));
await runCase('1b timeout->success', () => retryThenSuccess('timeout'));

// ---------------------------------------------------------------------------
// 2. network->network and timeout->http: 2 attempts, second error propagated
//    unchanged (kind/status).
// ---------------------------------------------------------------------------
async function retryThenFail(kind1, kind2, expected) {
  const firstError = transportError(kind1);
  const secondError = transportError(kind2, expected.status);
  const harness = createHarness({
    transportQueue: [{ reject: firstError }, { reject: secondError }]
  });
  const { outcome } = startSend(harness, makeSnapshot());
  await harness.scheduler.flushMicrotasks();
  assert.equal(harness.transportCalls.length, 1);
  assert.equal(harness.scheduler.scheduled.length, 1);
  await harness.scheduler.runAllTimers();
  const result = await outcome;
  assert.equal(result.ok, false, 'second failure rejects');
  assert.equal(result.error, secondError, 'second error propagated unchanged');
  assert.equal(result.error.kind, expected.kind);
  if ('status' in expected) assert.equal(result.error.status, expected.status);
  assert.equal(harness.transportCalls.length, 2, 'exactly two transport attempts');
  assert.equal(harness.scheduler.scheduled.length, 1, 'exactly one delay');
}
await runCase('2a network->network', () => retryThenFail('network', 'network', { kind: 'network' }));
await runCase('2b timeout->http', () => retryThenFail('timeout', 'http', { kind: 'http', status: 503 }));

// ---------------------------------------------------------------------------
// 3. http 401, http 5xx, parse, abort, unknown-kind: exactly 1 attempt.
// ---------------------------------------------------------------------------
async function noRetry(kind, status) {
  const error = transportError(kind, status);
  const harness = createHarness({ transportQueue: [{ reject: error }] });
  const { outcome } = startSend(harness, makeSnapshot());
  await harness.scheduler.flushMicrotasks();
  const result = await outcome;
  assert.equal(result.ok, false);
  assert.equal(result.error, error, 'error propagated unchanged');
  assert.equal(harness.transportCalls.length, 1, `${kind}${status ? ` ${status}` : ''} is not retried`);
  assert.equal(harness.scheduler.scheduled.length, 0, 'no retry delay scheduled');
}
await runCase('3a http 401', () => noRetry('http', 401));
await runCase('3b http 5xx', () => noRetry('http', 503));
await runCase('3c parse', () => noRetry('parse'));
await runCase('3d abort', () => noRetry('abort'));
await runCase('3e unknown-kind', () => noRetry('unknown'));
await runCase('3f missing-kind', () => noRetry(undefined));

// ---------------------------------------------------------------------------
// 4. Concurrent same-key manual+auto send during backoff: one logical
//    operation (pending dedupe), max 2 transport attempts total.
// ---------------------------------------------------------------------------
await runCase('4 concurrent manual+auto same-key during backoff', async () => {
  const harness = createHarness({
    transportQueue: [{ reject: transportError('network') }, { resolve: { status: 200 } }]
  });
  const snapshot = makeSnapshot();
  const manual = startSend(harness, snapshot);
  const autoPromise = harness.engine.telemetryV2.captureFinishedResult(snapshot, 'poll_finished');
  const autoOutcome = autoPromise.then(value => ({ ok: true, value }), error => ({ ok: false, error }));
  await harness.scheduler.flushMicrotasks();
  assert.equal(harness.transportCalls.length, 1, 'one logical operation issues one first attempt');
  assert.equal(harness.scheduler.scheduled.length, 1, 'one retry delay for the logical operation');
  await harness.scheduler.runAllTimers();
  const [manualResult, autoResult] = await Promise.all([manual.outcome, autoOutcome]);
  assert.equal(manualResult.ok, true, 'manual send resolves after retry');
  assert.equal(autoResult.ok, true, 'auto capture resolves after retry');
  assert.equal(harness.transportCalls.length, 2, 'max 2 transport attempts total for concurrent same-key sends');
  assert.equal(harness.scheduler.scheduled.length, 1, 'still exactly one delay');
});

// ---------------------------------------------------------------------------
// 5. Successful retry -> subsequent same-key send returns existing 208 dedupe
//    response (no new transport attempt beyond dedupe path).
// ---------------------------------------------------------------------------
await runCase('5 successful retry then 208 dedupe', async () => {
  const harness = createHarness({
    transportQueue: [{ reject: transportError('network') }, { resolve: { status: 200 } }]
  });
  const snapshot = makeSnapshot();
  const first = startSend(harness, snapshot);
  await harness.scheduler.flushMicrotasks();
  await harness.scheduler.runAllTimers();
  const firstResult = await first.outcome;
  assert.equal(firstResult.ok, true);
  assert.equal(harness.transportCalls.length, 2);
  const second = startSend(harness, snapshot);
  const secondResult = await second.outcome;
  assert.equal(secondResult.ok, true);
  assert.equal(secondResult.value.status, 208, 'dedupe response status');
  assert.equal(secondResult.value.deduplicated, true, 'dedupe response flag');
  assert.equal(secondResult.value.resultKey, harness.engine.buildResultKey(snapshot));
  assert.equal(harness.transportCalls.length, 2, 'dedupe path issues no new transport attempt');
  assert.equal(harness.scheduler.scheduled.length, 1, 'dedupe path schedules no delay');
});

// ---------------------------------------------------------------------------
// 6. Exhausted retry -> pending removed, sent set unmarked, later explicit
//    send permitted and succeeds.
// ---------------------------------------------------------------------------
await runCase('6 exhausted retry then later explicit send succeeds', async () => {
  const harness = createHarness({
    transportQueue: [
      { reject: transportError('network') },
      { reject: transportError('network') },
      { resolve: { status: 200 } }
    ]
  });
  const snapshot = makeSnapshot();
  const first = startSend(harness, snapshot);
  await harness.scheduler.flushMicrotasks();
  await harness.scheduler.runAllTimers();
  const firstResult = await first.outcome;
  assert.equal(firstResult.ok, false, 'exhausted retry rejects');
  assert.equal(harness.transportCalls.length, 2, 'first logical send used 2 attempts');
  const second = startSend(harness, snapshot);
  const secondResult = await second.outcome;
  assert.equal(secondResult.ok, true, 'later explicit send permitted after exhausted retry');
  assert.equal(secondResult.value.status, 200);
  assert.equal(harness.transportCalls.length, 3, 'later send issues a fresh transport attempt');
});

// ---------------------------------------------------------------------------
// 7. ACTUAL outbox wrapper integration (real postAppendWithTelemetryOutbox
//    chain): no intermediate queue mutation on first failure; successful retry
//    preserves full 12-entry pre-existing outbox intact; terminal failure
//    queues detached payload exactly once.
// ---------------------------------------------------------------------------
function makeInitialOutbox() {
  return Array.from({ length: 12 }, (_, index) => ({
    key: `outbox-${index + 1}`,
    collection: 'match_snapshots_v2',
    label: 'pre-existing',
    payload: { gameId: 'game-1', snapshotKey: `outbox-${index + 1}`, marker: index + 1 },
    attempts: 1,
    firstQueuedAt: 1000 + index,
    lastQueuedAt: 1000 + index,
    lastErrorKind: 'network'
  }));
}

await runCase('7a successful retry preserves 12-entry outbox, no intermediate mutation', async () => {
  const initialOutbox = makeInitialOutbox();
  const harness = createHarness({
    outbox: initialOutbox,
    transportQueue: [{ reject: transportError('network') }, { resolve: { status: 200 } }]
  });
  const snapshot = makeSnapshot();
  const { outcome } = startSend(harness, snapshot);
  await harness.scheduler.flushMicrotasks();
  assert.equal(harness.transportCalls.length, 1);
  assert.deepEqual(harness.getState().outbox, initialOutbox, 'first failure does not mutate outbox');
  assert.equal(harness.persisted.length, 0, 'first failure performs no state write');
  await harness.scheduler.runAllTimers();
  const result = await outcome;
  assert.equal(result.ok, true);
  assert.equal(harness.transportCalls.length, 2);
  assert.deepEqual(harness.getState().outbox, initialOutbox, 'successful retry preserves full 12-entry outbox intact');
});

await runCase('7b terminal failure queues detached payload exactly once', async () => {
  const initialOutbox = makeInitialOutbox();
  const harness = createHarness({
    outbox: initialOutbox,
    transportQueue: [{ reject: transportError('network') }, { reject: transportError('network') }]
  });
  const snapshot = makeSnapshot();
  const { outcome } = startSend(harness, snapshot);
  await harness.scheduler.flushMicrotasks();
  await harness.scheduler.runAllTimers();
  const result = await outcome;
  assert.equal(result.ok, false);
  assert.equal(harness.transportCalls.length, 2);
  const state = harness.getState();
  assert.equal(state.outbox.length, 12, 'outbox stays bounded at 12');
  const queued = state.outbox.filter(item => item.collection === 'match_results_v2');
  assert.equal(queued.length, 1, 'terminal failure queues exactly one entry');
  const entry = queued[0];
  assert.equal(entry.key, harness.engine.buildResultKey(snapshot), 'outbox key is the result key');
  assert.equal(entry.attempts, 1, 'queueOutbox called once, not per attempt');
  assert.equal(JSON.stringify(entry.payload), harness.transportCalls[0].body, 'queued payload is the detached attempt body');
  assert.equal(JSON.stringify(entry.payload), harness.transportCalls[1].body, 'both attempts used the same detached payload');
  assert.deepEqual(state.outbox.slice(0, 11), initialOutbox.slice(1), 'oldest entry dropped, remaining pre-existing entries intact');
});

// ---------------------------------------------------------------------------
// 8. Nested mutation during backoff: mutate source snapshot nested object
//    after first failure; second attempt body byte-identical to first.
// ---------------------------------------------------------------------------
await runCase('8 nested source mutation during backoff does not change retry body', async () => {
  const harness = createHarness({
    transportQueue: [{ reject: transportError('network') }, { resolve: { status: 200 } }]
  });
  const snapshot = makeSnapshot();
  snapshot.nested = { deep: { value: 'original' } };
  const { outcome } = startSend(harness, snapshot);
  await harness.scheduler.flushMicrotasks();
  assert.equal(harness.transportCalls.length, 1);
  const firstBody = harness.transportCalls[0].body;
  snapshot.score.home = 9;
  snapshot.currentTactic.def_line = '9';
  snapshot.nested.deep.value = 'mutated';
  snapshot.tacticTelemetry.transitions.push({ atMinute: 99, source: 'mutated' });
  snapshot.lineupRows.push({ playerId: 999, name: 'Late', side: 'home' });
  await harness.scheduler.runAllTimers();
  const result = await outcome;
  assert.equal(result.ok, true);
  assert.equal(harness.transportCalls.length, 2);
  assert.equal(harness.transportCalls[1].body, firstBody, 'second attempt body is byte-identical after source mutation');
});

// ---------------------------------------------------------------------------
// 9. Player observations sent once per logical send; tactical enrichment not
//    repeated; advisor postJson single attempt on network error (guard).
// ---------------------------------------------------------------------------
await runCase('9a player observations once, tactical enrichment once', async () => {
  const harness = createHarness({
    transportQueue: [{ reject: transportError('network') }, { resolve: { status: 200 } }]
  });
  let enrichCalls = 0;
  const originalRecord = harness.context.__EventTracker.recordLastRuleDecision;
  harness.context.__EventTracker.recordLastRuleDecision = function recordSpy(...args) {
    enrichCalls += 1;
    return originalRecord.apply(this, args);
  };
  const snapshot = makeSnapshot();
  const { outcome } = startSend(harness, snapshot);
  await harness.scheduler.flushMicrotasks();
  await harness.scheduler.runAllTimers();
  const result = await outcome;
  assert.equal(result.ok, true);
  const observationPosts = harness.postCalls.filter(call => String(call.collection).startsWith('player_observations_v2'));
  assert.equal(observationPosts.length, 1, 'player observations sent once per logical send');
  assert.equal(observationPosts[0].payload.length, 2, 'all lineup rows included');
  assert.equal(enrichCalls, 1, 'tactical enrichment runs once per logical send');
});

await runCase('9b advisor postJson single attempt on network error', async () => {
  const requests = [];
  const context = {
    console, Object, Array, Map, Set, Date, JSON, String, Number, Promise, Math, RegExp, Error, Boolean, Symbol,
    setTimeout, clearTimeout,
    CONFIG: { SERVER_URL: 'https://slf-api.mostdef.ru' },
    getApiToken: () => 'test-token',
    warnMissingApiTokenOnce: () => {},
    debugLog: () => {},
    debugWarn: () => {},
    GM_xmlhttpRequest(request) {
      requests.push(request);
      request.onerror({ status: 0 });
    },
    document: { getElementById: () => null, createElement: () => ({}) }
  };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(`${read('src/core/api.js')}\n;globalThis.__Api = Api;`, context, { filename: 'api.js' });
  vm.runInContext(`${read('src/modules/strategy-data-recommendations/llm-second-opinion.js')}\n;globalThis.__LLM = LLMSecondOpinion;`, context, { filename: 'llm-second-opinion.js' });
  const LLM = context.__LLM;
  let error = null;
  try {
    await LLM.requestSecondOpinion({ schema: 'slf_llm_advisor_request_v1' });
  } catch (caught) {
    error = caught;
  }
  assert.ok(error, 'advisor network error rejects');
  assert.equal(error.kind, 'network');
  assert.equal(requests.length, 1, 'advisor postJson is not retried on network error');
});

// ---------------------------------------------------------------------------
// 10. Serialization failure: non-serializable transport payload (circular ref)
//     -> promise rejects (no sync throw, no null/{} submission, no transport
//     attempt with invalid body).
// ---------------------------------------------------------------------------
await runCase('10 circular payload rejects without sync throw or transport attempt', async () => {
  const harness = createHarness({ transportQueue: [{ resolve: { status: 200 } }] });
  const snapshot = makeSnapshot();
  snapshot.circular = {};
  snapshot.circular.self = snapshot.circular;
  let syncError = null;
  let promise = null;
  try {
    promise = harness.engine.sendMatchResult(snapshot);
  } catch (error) {
    syncError = error;
  }
  assert.equal(syncError, null, 'serialization failure must not throw synchronously');
  assert.ok(promise && typeof promise.then === 'function', 'returns a promise');
  const outcome = promise.then(value => ({ ok: true, value }), error => ({ ok: false, error }));
  const result = await outcome;
  assert.equal(result.ok, false, 'serialization failure rejects the promise');
  assert.ok(result.error instanceof Error || result.error?.name === 'TypeError', 'rejection carries the serialization error');
  assert.equal(harness.transportCalls.length, 0, 'no transport attempt with invalid body');
  const state = harness.getState();
  assert.equal(state?.outbox?.length || 0, 0, 'no null/{} payload substituted into outbox');
});

const failed = results.filter(item => !item.ok);
if (failed.length) {
  console.error(`[result-send-retry-test] FAILED ${failed.length}/${results.length}`);
  for (const item of failed) console.error(`  - ${item.name}: ${item.error?.stack || item.error}`);
  process.exit(1);
}
console.log(`[result-send-retry-test] passed (${results.length} cases)`);
