#!/usr/bin/env node
// P05 season population transition (issue #512). Asserts real behavior of the
// real tactical-lab-v1.js module (vm-realm load in bundle order, Map-backed
// localStorage — same harness pattern as tests/test-tactical-lab-p04-transition.mjs;
// no mocks of the code under test).
// Coverage:
//   T1  P05 identity: 2 equally weighted arms, ids EXP-561-P05-0001..0002,
//       generation 4, weights 50/50, frozen P04 baseline + press_line challenger.
//   T2  deterministic assignment through the existing hash + weight mechanism.
//   T3  P02/P03/P04 assignments survive activation (identity, events, controls).
//   T4  unknown historical population fails closed: no reset, no reassignment.
//   T5  P01 identity is preserved without inventing controls.
//   T6  naive transition RED (P04 activation/completed lost) vs real P05 GREEN.
//   T7  finished-result submission preserves the P04 assignment and completes it.
//   T8  unknown-version write paths fail closed: markIndeterminate and the
//       indeterminate checkpoint branch never persist a mutation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const SOURCES = {
  config: 'src/core/config.js',
  snapshotEngine: 'src/modules/manual-match-telemetry/snapshot-engine.js',
  eventTracker: 'src/modules/manual-match-telemetry/event-tracker.js',
  integrity: 'src/modules/manual-match-telemetry/manual-state-integrity.js',
  runtime: 'src/modules/manual-match-telemetry/manual-match-runtime.js',
  tacticalLab: 'src/modules/tactics-presets/tactical-lab-v1.js'
};

const P01_VERSION = 'slf_tactical_lab_561_p01';
const P02_VERSION = 'slf_tactical_lab_561_p02';
const P03_VERSION = 'slf_tactical_lab_561_p03';
const P04_VERSION = 'slf_tactical_lab_561_p04';
const P05_VERSION = 'slf_tactical_lab_561_p05';
const P05_WEIGHTS = [50, 50];

// Hard-coded P04 base (Emery_BalancedBase_v11 vector at base 823c82f) — the
// test pins the exact genomes, it does not read the live registry.
const P04_BASE = {
  def_line: '2', press_line: '2', def_width: '2', press_intense: '2',
  build_type: '2', build_temp: '2', build_long: '2', build_fast: '2',
  style: '3', pass_risk: '2', dribble: '2', cross: '2', corner: '1',
  shot: '2', priority: []
};

const clone = value => JSON.parse(JSON.stringify(value));

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

// FNV-1a 32-bit replica of the lab's hash32 — pins the selection hash inputs
// (population version + gameId) without importing module internals.
function hash32(text) {
  let value = 2166136261;
  for (const char of String(text || '')) {
    value ^= char.charCodeAt(0);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function expectedP05ExperimentId(gameId) {
  const bucket = hash32(`${P05_VERSION}|${gameId}`) % 100;
  let cumulative = 0;
  for (let index = 0; index < P05_WEIGHTS.length; index += 1) {
    cumulative += P05_WEIGHTS[index];
    if (bucket < cumulative) return `EXP-561-P05-${String(index + 1).padStart(4, '0')}`;
  }
  return `EXP-561-P05-${String(P05_WEIGHTS.length).padStart(4, '0')}`;
}

// ---------------------------------------------------------------------------
// Harness (mirrors tests/test-tactical-lab-p04-transition.mjs).
// ---------------------------------------------------------------------------
const labStorage = createStorage();
const posted = [];
let labGameId = 'game-boot';
let labTemplate = {
  gameId: 'game-boot',
  status: 'live',
  minute: 30,
  bucket: '16-30',
  score: { home: 1, away: 0 },
  teams: [1, 2],
  myTeam: 1,
  matchOwnership: 'owned',
  lineupRows: [],
  currentTactic: clone(P04_BASE),
  stats: [
    { teamId: 1, stats: { power: 100, badActionsPct: 10, possession: 55, defVector: 2, pressVector: 3 } },
    { teamId: 2, stats: { power: 98, badActionsPct: 11, possession: 45, defVector: 2, pressVector: 2 } }
  ]
};
const labContext = {
  console, Object, Array, Map, Set, Symbol, Date, Error, JSON, Math, String, Number, Promise, Boolean,
  setTimeout(fn) { fn(); return 1; },
  clearTimeout() {},
  setInterval() { return 1; },
  clearInterval() {},
  localStorage: labStorage,
  document: {
    readyState: 'complete',
    addEventListener() {},
    body: { addEventListener() {} },
    defaultView: null,
    getElementById() { return null; },
    querySelector(selector) { return String(selector).includes('.tc-seg') ? {} : null; },
    createElement() { return { style: {}, dataset: {}, append() {}, addEventListener() {} }; }
  },
  location: { pathname: '/other.php', href: 'https://sublime.example/other.php' },
  SLF_VERSION_INFO: { scriptVersion: 'test' },
  MatchStateParser: { getGameId() { return labGameId; } },
  MatchTimingModel: {
    getWindow() { return { index: 2, label: '16-30' }; },
    getTargetWindowAfterChange() { return { index: 2, label: '16-30' }; }
  },
  Api: {
    postAppend(collection, payload) { posted.push({ collection, payload }); return Promise.resolve({ status: 200 }); },
    post() { return Promise.resolve({ status: 200 }); }
  },
  UI: { addParserLog() {}, updateParserStatus() {}, updateLastPresetBox() {} },
  findTacticControl() { return {}; },
  hasLegacyPriorityInputs() { return false; },
  getCurrentTactic() { return clone(labTemplate.currentTactic || {}); },
  applyPresetAsync: async () => true
};
labContext.document.defaultView = { localStorage: labStorage };
labContext.window = {};
labContext.globalThis = labContext;
vm.createContext(labContext);
vm.runInContext(`${read(SOURCES.config)}\n;globalThis.__STATE = STATE;`, labContext, { filename: 'config.js' });
vm.runInContext(read(SOURCES.snapshotEngine), labContext, { filename: 'snapshot-engine.js' });
vm.runInContext(`${read(SOURCES.eventTracker)}\n;globalThis.__EventTracker = EventTracker;`, labContext, { filename: 'event-tracker.js' });
vm.runInContext(read(SOURCES.integrity), labContext, { filename: 'manual-state-integrity.js' });
vm.runInContext(`${read(SOURCES.runtime)}\n;globalThis.__SnapshotEngine = SnapshotEngine;`, labContext, { filename: 'manual-match-runtime.js' });
vm.runInContext(read(SOURCES.tacticalLab), labContext, { filename: 'tactical-lab-v1.js' });
labContext.__SnapshotEngine.build = function buildDeterministic() {
  return clone(labTemplate);
};
labContext.__SnapshotEngine.sendSnapshot = async function sendSnapshotOffline() {
  throw new Error('offline-test-realm');
};
const engine = labContext.__SnapshotEngine;
const state = labContext.__STATE;
const runtime = state.tacticalLabRuntime;
assert.ok(runtime, 'tactical lab runtime installed at boot');
const appliedControls = [];
state.tacticControlBridge = {
  applyTacticObject: async controls => {
    appliedControls.push(clone(controls));
    return { ok: true };
  }
};

function storageKeyFor(gameId) {
  const derived = engine.manualMatchState?.getStorageKey?.(gameId);
  return String(derived || `slf_manual_match_state_v1:${gameId}`);
}
function seedLabState(gameId, labState) {
  const envelope = { schema: 'slf_manual_match_state_v2', gameId, ts: Date.now(), tacticalLab: labState };
  labStorage.setItem(storageKeyFor(gameId), JSON.stringify(envelope));
}
function labStateFixture(gameId, populationVersion, experimentId, overrides = {}) {
  return {
    schema: 'slf_tactical_lab_state_v1',
    gameId,
    populationVersion,
    assignment: {
      assignmentId: `tactical_lab_assignment|${gameId}|${experimentId}`,
      experimentId,
      populationVersion,
      genomeFingerprint: 'tlab1-seeded',
      parentExperimentId: null,
      selectionWeightPct: null,
      assignedAt: 1700000000000
    },
    activation: null,
    completed: null,
    outbox: [],
    lastError: null,
    ...overrides
  };
}
function readLabState(gameId) {
  return engine.loadManualState(gameId)?.tacticalLab || null;
}
function activationEvent(gameId) {
  const outbox = readLabState(gameId)?.outbox || [];
  return outbox.find(item => item?.event?.kind === 'activation')?.event || null;
}
function useGame(gameId) {
  labGameId = gameId;
  labTemplate = { ...labTemplate, gameId };
}
async function onGamePath(callback) {
  labContext.location.pathname = '/game.php';
  try { return await callback(); } finally { labContext.location.pathname = '/other.php'; }
}

// ---------------------------------------------------------------------------
// T1: P05 identity, genomes and equal weights.
// ---------------------------------------------------------------------------
{
  assert.equal(runtime.populationVersion, P05_VERSION, 'runtime exposes the P05 population version');
  assert.equal(runtime.populationSize, 2, 'P05 has two arms');
  const population = runtime.getPopulation();
  assert.equal(population.length, 2, 'P05 population has 2 experiments');
  assert.deepEqual(population.map(item => item.experimentId), ['EXP-561-P05-0001', 'EXP-561-P05-0002'], 'ids EXP-561-P05-0001..0002 in selection order');
  population.forEach(item => {
    assert.equal(item.populationVersion, P05_VERSION, 'every P05 experiment carries the P05 version');
    assert.equal(item.generation, 4, 'P05 is generation 4 (P02=1, P03=2, P04=3)');
    assert.equal(item.parentExperimentId, null, 'P05 arms are season arms, not parent repeats');
  });
  assert.deepEqual(population.map(item => item.selectionWeightPct), [50, 50], 'equal 50/50 weights');
  assert.equal(population.reduce((sum, item) => sum + item.selectionWeightPct, 0), 100, 'weights sum to 100');
  assert.equal(population[0].origin, 'season_arm:frozen_baseline');
  assert.equal(population[1].origin, 'season_arm:press_line_challenger');
  assert.deepEqual(population[0].controls, P04_BASE, 'baseline arm is the exact frozen P04 base vector');
  assert.deepEqual(population[1].controls, { ...P04_BASE, press_line: '3' }, 'challenger varies press_line only');
  assert.equal(population[0].mutationDistance, 0, 'baseline is a distance-0 repeat');
  assert.ok(population[1].mutationDistance > 0, 'challenger has a non-zero distance');
  // The frozen P04 legacy population still resolves unchanged (6 arms).
  const legacy = runtime.getPopulation(P04_VERSION);
  assert.ok(legacy && legacy.length === 6, 'P04 legacy population stays resolvable with 6 arms');
  assert.equal(legacy[0].experimentId, 'EXP-561-P04-0001');
  assert.equal(legacy[0].generation, 3);
  assert.equal(legacy[0].selectionWeightPct, 35);
  console.log('[p05-transition] T1 P05 identity and genomes: ok');
}

// ---------------------------------------------------------------------------
// T2: deterministic assignment through the existing hash + weight mechanism.
// ---------------------------------------------------------------------------
{
  for (const gameId of ['game-p05-a', 'game-p05-b', 'game-p05-c', 'game-p05-d']) {
    useGame(gameId);
    await onGamePath(async () => { await runtime.mountUI(); });
    const assignment = runtime.getAssignment(gameId);
    assert.ok(assignment, `assignment exists for ${gameId}`);
    assert.equal(assignment.populationVersion, P05_VERSION, 'fresh assignment is P05');
    const expected = expectedP05ExperimentId(gameId);
    assert.equal(assignment.experimentId, expected, `hash(P05|${gameId}) + 50/50 weights predict ${expected}`);
    const selected = runtime.getPopulation().find(item => item.experimentId === expected);
    assert.equal(assignment.selectionWeightPct, selected.selectionWeightPct, 'assignment carries the arm weight');
  }
  console.log('[p05-transition] T2 deterministic assignment: ok');
}

// ---------------------------------------------------------------------------
// T3: P02/P03/P04 assignments survive activation with their identities.
// ---------------------------------------------------------------------------
{
  const cases = [
    { version: P02_VERSION, experimentId: 'EXP-561-P02-0012', origin: 'production_mutation' },
    { version: P03_VERSION, experimentId: 'EXP-561-P03-0001', origin: 'validation_repeat' },
    { version: P04_VERSION, experimentId: 'EXP-561-P04-0001', origin: 'hypothesis_factor:press_roles' }
  ];
  for (const item of cases) {
    const gameId = `game-preserve-${item.version}`;
    useGame(gameId);
    seedLabState(gameId, labStateFixture(gameId, item.version, item.experimentId));
    const appliedBefore = appliedControls.length;
    const result = await runtime.activate();
    assert.equal(result.ok, true, `${item.version} assignment resolves: ${result.reason || ''}`);
    assert.equal(result.experimentId, item.experimentId, `${item.version} resolves its own experiment id`);
    assert.equal(appliedControls.length, appliedBefore + 1, `${item.version} controls were applied`);
    const after = readLabState(gameId);
    assert.equal(after.assignment.populationVersion, item.version, `${item.version} assignment not replaced`);
    assert.equal(after.assignment.experimentId, item.experimentId, `${item.version} experiment identity unchanged`);
    assert.equal(after.assignment.assignedAt, 1700000000000, `${item.version} assignedAt unchanged`);
    const event = activationEvent(gameId);
    assert.ok(event, `${item.version} activation event queued`);
    assert.equal(event.populationVersion, item.version, `${item.version} event carries the historical version`);
    assert.equal(event.experimentId, item.experimentId, `${item.version} event attributes the historical experiment`);
    assert.equal(event.extra.origin, item.origin, `${item.version} arm keeps its origin`);
  }
  // A P04 assignment that was already activated/completed is never reset.
  const doneGame = 'game-p04-completed';
  useGame(doneGame);
  seedLabState(doneGame, labStateFixture(doneGame, P04_VERSION, 'EXP-561-P04-0002', {
    activation: { status: 'active', experimentId: 'EXP-561-P04-0002', startedAtTs: 1700000000001, startedAtMinute: 12 },
    completed: { experimentId: 'EXP-561-P04-0002', exitReason: 'prior_checkpoint' }
  }));
  const before = clone(readLabState(doneGame));
  const blocked = await runtime.activate();
  assert.equal(blocked.ok, false, 'completed P04 experiment is not reusable');
  assert.deepEqual(readLabState(doneGame), before, 'P04 activation/completed/assignment are byte-identical after the blocked activation');
  console.log('[p05-transition] T3 P02-P04 preservation: ok');
}

// ---------------------------------------------------------------------------
// T4: unknown historical population fails closed (no reset, no reassignment).
// ---------------------------------------------------------------------------
{
  const gameId = 'game-unknown-population';
  useGame(gameId);
  const unknownVersion = 'slf_tactical_lab_561_p99';
  seedLabState(gameId, labStateFixture(gameId, unknownVersion, 'EXP-561-P99-0001', {
    activation: { status: 'active', experimentId: 'EXP-561-P99-0001', startedAtTs: 1700000000001, startedAtMinute: 7 },
    completed: { experimentId: 'EXP-561-P99-0000', exitReason: 'historical' },
    lastError: 'historical-note'
  }));
  const before = clone(readLabState(gameId));
  await onGamePath(async () => { await runtime.mountUI(); });
  const afterMount = clone(readLabState(gameId));
  assert.deepEqual(afterMount, before, 'unknown version: mountUI leaves the stored state untouched (no reassignment)');
  const result = await runtime.activate();
  assert.equal(result.ok, false, 'unknown version cannot activate');
  assert.deepEqual(readLabState(gameId), before, 'unknown version: activation attempt leaves state untouched');
  assert.equal(readLabState(gameId).assignment.experimentId, 'EXP-561-P99-0001', 'unknown assignment identity preserved');
  assert.equal(activationEvent(gameId), null, 'no lifecycle event is fabricated for an unknown version');
  console.log('[p05-transition] T4 unknown population fails closed: ok');
}

// ---------------------------------------------------------------------------
// T5: P01 identity preserved without inventing controls.
// ---------------------------------------------------------------------------
{
  const gameId = 'game-p01-identity';
  useGame(gameId);
  seedLabState(gameId, labStateFixture(gameId, P01_VERSION, 'EXP-561-P01-0042'));
  const before = clone(readLabState(gameId));
  await onGamePath(async () => { await runtime.mountUI(); });
  assert.deepEqual(readLabState(gameId), before, 'P01 assignment identity preserved through mountUI');
  const appliedBefore = appliedControls.length;
  const result = await runtime.activate();
  assert.equal(result.ok, false, 'P01 has no resolver: activation reports not ready instead of inventing controls');
  assert.equal(appliedControls.length, appliedBefore, 'no controls were applied for P01');
  assert.deepEqual(readLabState(gameId), before, 'P01 state untouched');
  assert.equal(runtime.getPopulation(P01_VERSION), null, 'no P01 population is invented');
  console.log('[p05-transition] T5 P01 identity preservation: ok');
}

// ---------------------------------------------------------------------------
// T6: naive transition RED vs real P05 preservation GREEN.
// ---------------------------------------------------------------------------
{
  const fixture = () => labStateFixture('game-naive-p04', P04_VERSION, 'EXP-561-P04-0003', {
    activation: { status: 'active', experimentId: 'EXP-561-P04-0003', startedAtTs: 1700000000001, startedAtMinute: 20 },
    completed: { experimentId: 'EXP-561-P04-0002', exitReason: 'prior' }
  });
  // Pre-#512 ensureAssignment logic: only P02/P03 were preserved, so a P04
  // assignment was replaced and activation/completed were discarded.
  const naiveTransition = stateFixture => {
    const preserved = new Set([P02_VERSION, P03_VERSION]);
    const version = String(stateFixture.assignment?.populationVersion || stateFixture.populationVersion || '');
    if (!stateFixture.assignment || (version !== P05_VERSION && !preserved.has(version))) {
      stateFixture.populationVersion = P05_VERSION;
      stateFixture.assignment = {
        assignmentId: `tactical_lab_assignment|${stateFixture.gameId}|EXP-561-P05-0001`,
        experimentId: 'EXP-561-P05-0001',
        populationVersion: P05_VERSION,
        genomeFingerprint: 'tlab1-naive',
        parentExperimentId: null,
        selectionWeightPct: 50,
        assignedAt: 1800000000000
      };
      stateFixture.activation = null;
      stateFixture.completed = null;
      stateFixture.lastError = null;
    }
    return stateFixture;
  };
  // RED: the naive transition loses the P04 evidence.
  const naive = naiveTransition(fixture());
  assert.equal(naive.assignment.populationVersion, P05_VERSION, 'RED: naive transition reassigns the P04 state to P05');
  assert.equal(naive.activation, null, 'RED: naive transition drops the active P04 activation');
  assert.equal(naive.completed, null, 'RED: naive transition drops the completed P04 record');
  // GREEN: the real implementation preserves it.
  useGame('game-naive-p04');
  seedLabState('game-naive-p04', fixture());
  const before = clone(readLabState('game-naive-p04'));
  await onGamePath(async () => { await runtime.mountUI(); });
  assert.deepEqual(readLabState('game-naive-p04'), before, 'GREEN: real P05 transition preserves P04 assignment/activation/completed');
  console.log('[p05-transition] T6 naive transition RED, P05 preservation GREEN: ok');
}

// ---------------------------------------------------------------------------
// T7: finished-result submission preserves P04 identity and completes it.
// ---------------------------------------------------------------------------
{
  const gameId = 'game-p04-result';
  useGame(gameId);
  // P04-0005 is a control arm: its controls equal P04_BASE, so the finished
  // checkpoint closes as match_finished (no tactic_changed short-circuit).
  seedLabState(gameId, labStateFixture(gameId, P04_VERSION, 'EXP-561-P04-0005', {
    activation: { status: 'active', experimentId: 'EXP-561-P04-0005', activationId: `tactical_lab_activation|${gameId}|x`, startedAtTs: Date.now() - 60000, startedAtMinute: 20 }
  }));
  labTemplate = { ...labTemplate, gameId, status: 'finished', minute: 90, currentTactic: clone(P04_BASE) };
  await engine.sendMatchResult(clone(labTemplate));
  const after = readLabState(gameId);
  assert.equal(after.assignment.populationVersion, P04_VERSION, 'P04 assignment survives result submission');
  assert.equal(after.assignment.experimentId, 'EXP-561-P04-0005', 'P04 experiment identity survives result submission');
  assert.equal(after.activation, null, 'activation closed at the finished checkpoint');
  assert.equal(after.completed.experimentId, 'EXP-561-P04-0005', 'completion attributes the P04 experiment');
  assert.equal(after.completed.exitReason, 'match_finished', 'finished parse closes as match_finished');
  const resultRow = posted.find(item => item.collection === 'match_results_v2');
  assert.ok(resultRow, 'match_result was posted');
  assert.equal(resultRow.payload.tacticalLab.assignment.populationVersion, P04_VERSION, 'result carries the P04 assignment');
  assert.equal(resultRow.payload.tacticalLab.assignment.experimentId, 'EXP-561-P04-0005', 'result carries the P04 experiment id');
  console.log('[p05-transition] T7 result submission preservation: ok');
}

// ---------------------------------------------------------------------------
// T8: unknown-version write paths fail closed (markIndeterminate / checkpoint).
// ---------------------------------------------------------------------------
{
  const unknownVersion = 'slf_tactical_lab_561_p99';
  // markIndeterminate must not persist a mutation on an unknown assignment.
  const markGame = 'game-unknown-indeterminate';
  useGame(markGame);
  seedLabState(markGame, labStateFixture(markGame, unknownVersion, 'EXP-561-P99-0001', {
    activation: { status: 'active', experimentId: 'EXP-561-P99-0001', activationId: `tactical_lab_activation|${markGame}|x`, startedAtTs: 1700000000001, startedAtMinute: 7 },
    completed: { experimentId: 'EXP-561-P99-0000', exitReason: 'historical' }
  }));
  const markBefore = clone(readLabState(markGame));
  const marked = runtime.markIndeterminate('apply_unverified');
  assert.equal(marked, null, 'unknown version: markIndeterminate refuses to mutate');
  assert.deepEqual(readLabState(markGame), markBefore, 'unknown version: markIndeterminate leaves stored state byte-identical');

  // The checkpoint indeterminate branch must not persist either: the stored
  // observed fingerprint differs from the live one, so an unguarded path would
  // write lastObservedFingerprint/lastObservedAtTs.
  const checkpointGame = 'game-unknown-checkpoint';
  useGame(checkpointGame);
  seedLabState(checkpointGame, labStateFixture(checkpointGame, unknownVersion, 'EXP-561-P99-0001', {
    activation: {
      status: 'indeterminate', experimentId: 'EXP-561-P99-0001',
      activationId: `tactical_lab_activation|${checkpointGame}|x`,
      startedAtTs: 1700000000001, startedAtMinute: 7,
      lastObservedFingerprint: '__stale__', lastObservedAtTs: 1700000000002
    },
    completed: { experimentId: 'EXP-561-P99-0000', exitReason: 'historical' }
  }));
  const checkpointBefore = clone(readLabState(checkpointGame));
  const checkpointResult = await runtime.checkpoint('unknown_version_probe');
  assert.equal(checkpointResult.indeterminate, true, 'unknown version: checkpoint reports the indeterminate activation');
  assert.deepEqual(readLabState(checkpointGame), checkpointBefore, 'unknown version: checkpoint leaves stored state byte-identical');
  console.log('[p05-transition] T8 unknown-version write paths fail closed: ok');
}

console.log('[tactical-lab-p05-transition-test] passed');
