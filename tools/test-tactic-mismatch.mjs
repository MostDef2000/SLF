#!/usr/bin/env node
// #523 — deterministic contract tests for the live tactic-mismatch rule.
// The core tests execute the real model, direction policy, etalon/merge chain
// and re-plan engine in a vm sandbox. Browser host capabilities are faked;
// there is no network access or production write.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const jeq = (actual, expected, message) => assert.equal(JSON.stringify(actual), JSON.stringify(expected), message);

const CONTROL_KEYS = [
  'def_line', 'press_line', 'def_width', 'press_intense',
  'build_type', 'build_temp', 'build_long', 'build_fast',
  'style', 'pass_risk', 'dribble', 'cross', 'corner', 'shot'
];
const DEFAULT_VECTOR = {
  def_line: '2', press_line: '2', def_width: '1', press_intense: '2',
  build_type: '2', build_temp: '1', build_long: '1', build_fast: '1',
  style: '3', pass_risk: '2', dribble: '1', cross: '1', corner: '1', shot: '1',
  priority: []
};
const EMERY_VECTOR = {
  def_line: '2', press_line: '2', def_width: '2', press_intense: '2',
  build_type: '2', build_temp: '2', build_long: '2', build_fast: '2',
  style: '3', pass_risk: '2', dribble: '2', cross: '2', corner: '1', shot: '2',
  priority: []
};
const EQUAL_TARGET_VECTOR = { ...EMERY_VECTOR, pass_risk: '3' };
const vector = (overrides = {}) => ({
  ...DEFAULT_VECTOR,
  ...overrides,
  priority: Array.isArray(overrides.priority) ? overrides.priority.slice() : []
});

function makeState({
  scoreState = 'draw', minute = 12, mode = 'equal', bucket = 'near_equal',
  known = true, gap = -41, myGoals = 0, oppGoals = 0
} = {}) {
  return {
    minute,
    score: { state: scoreState, myGoals, oppGoals, diff: myGoals - oppGoals, known: true },
    strengthGap: gap,
    strengthContext: { known, mode, bucket, strengthGap: gap },
    tags: []
  };
}

function makeSnapshot(current = DEFAULT_VECTOR, overrides = {}) {
  return {
    gameId: 'g1', myTeam: 101, teams: [101, 202], minute: 12, status: 'live',
    matchOwnership: 'own', currentTactic: clone(current),
    score: { home: 0, away: 0, diff: 0 },
    stats: [
      { teamId: 101, stats: { defVector: 5, pressVector: 10, xG: 0.2, possession: 45, badActionsPct: 10, fouls: 1, power: 1643 } },
      { teamId: 202, stats: { defVector: 20, pressVector: 10, xG: 0.1, possession: 55, power: 1684 } }
    ],
    ...overrides
  };
}

function makeFinal(tactic, presetId = 'Emery_BalancedBase_v11') {
  return {
    schema: 'slf_final_tactic_v1', source: 'test:merge', base: `preset:${presetId}`,
    presetId, vector: clone(tactic),
    overrides: { defense: 'preset', buildup: 'preset', style: 'preset', attack: 'preset', priority: 'preset' },
    etalonIds: [], strong: { defense: false, buildup: false, scenario: null },
    deltaVsCurrent: null, insufficientData: [], notes: [], referenceLine: null, canon: null
  };
}

function makeDecision(finalTactic, situation = 'default_start', presetId = finalTactic?.presetId || 'Emery_BalancedBase_v11') {
  return {
    action: { preset: presetId, decision: situation, reason: 'test' },
    classifiedSituation: situation, situationKey: situation,
    canon: null, etalon: null, finalTactic
  };
}

// ---------------------------------------------------------------------------
// Real bundle harness. The order mirrors the userscript bundle closely enough
// for the policy and merge wrappers to install exactly as they do in production.
// ---------------------------------------------------------------------------
function makeCoreSandbox() {
  let currentTactic = clone(DEFAULT_VECTOR);
  const listeners = [];
  const sandbox = {
    console: { log() {}, error() {}, warn() {}, info() {}, debug() {} },
    Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error,
    setTimeout: () => 0, clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      readyState: 'complete', querySelector: () => null, defaultView: null,
      getElementById: () => null,
      addEventListener: (type, fn) => listeners.push({ type, fn }),
      createElement: () => ({ style: { cssText: '' }, children: [], appendChild(child) { this.children.push(child); } })
    },
    location: { pathname: '/game.php' },
    UI: { addMatchParserPanel() {}, addParserLog() {}, updateParserStatus() {} },
    RecommendationEngine: {
      normalizePlan(plan) { return Object.assign({ developer: [] }, plan); },
      dedupeRows(rows) { return [...new Set(rows)]; },
      getTeamStats: () => null,
      getScoreState: () => ({ known: false }),
      getEffectiveMinute: () => null,
      getPresetTitle: name => name,
      getPresetScheme: () => null,
      hasEnoughLiveData: () => ({ ok: true }),
      make: () => '',
      escapeHtml(value) {
        return String(value == null ? '' : value)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;')
          .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }
    },
    SnapshotEngine: { build: () => null },
    MatchStateParser: { getGameId: () => 'g1' },
    getCurrentTactic: () => clone(currentTactic)
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const files = [
    'src/core/config.js',
    'src/modules/strategy-data-recommendations/current-action-hint-engine.js',
    'src/modules/strategy-data-recommendations/cah-value-utils.js',
    'src/modules/strategy-data-recommendations/cah-runtime-context.js',
    'src/modules/strategy-data-recommendations/cah-decision-core.js',
    'src/modules/strategy-data-recommendations/coach-hint-snapshot-context-layer.js',
    'src/modules/tactics-presets/active-preset-registry.js',
    'src/modules/strategy-data-recommendations/tactic-mismatch-model.js',
    'src/modules/tactics-presets/tactic-preset-direction-policy.js',
    'src/modules/strategy-data-recommendations/signal-noise-filter-layer.js',
    'src/modules/strategy-data-recommendations/adaptive-opponent-style-layer.js',
    'src/modules/strategy-data-recommendations/coach-mode-policy.js',
    'src/modules/strategy-data-recommendations/moment-drift-stabilizer.js',
    'src/modules/strategy-data-recommendations/dave56-etalon-data.js',
    'src/modules/strategy-data-recommendations/dave56-etalon-mapping.js',
    'src/modules/strategy-data-recommendations/dave56-etalon-layer.js',
    'src/modules/strategy-data-recommendations/final-tactic-merge-layer.js',
    'src/modules/strategy-data-recommendations/re-plan-engine.js',
    'src/modules/strategy-data-recommendations/re-html-utils.js',
    'src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js'
  ];
  for (const file of files) vm.runInContext(read(file), sandbox, { filename: file });
  vm.runInContext('this.__STATE = (typeof STATE !== "undefined") ? STATE : undefined;', sandbox);
  return {
    sandbox, STATE: sandbox.__STATE, listeners,
    engine: sandbox.window.SLFCurrentActionHintEngine,
    model: sandbox.window.SLFTacticMismatchModel,
    policy: sandbox.window.SLFTacticDirectionPolicy,
    merge: sandbox.window.SLFFinalTacticMergeLayer,
    RE: sandbox.RecommendationEngine,
    setCurrentTactic(value) { currentTactic = clone(value); }
  };
}

const core = makeCoreSandbox();
const { model, policy, engine, merge, RE } = core;
assert.ok(model && policy && engine && merge && RE, 'real #523 bundle installed');

function computeMismatch({ snapshot, state, decision, finalTactic = decision.finalTactic, situation }) {
  return model.computeTacticMismatch({
    snapshot, state, ruleDecision: decision, finalTactic,
    situation: situation || decision.classifiedSituation || decision.situationKey,
    currentVector: snapshot.currentTactic
  });
}

function baseContext() {
  return {
    tags: [], score: { state: 'draw', diff: 0, myGoals: 0, oppGoals: 0, known: true },
    minute: 12, myBad: 10, myFouls: 1, myXg: 0.2, oppXg: 0.1,
    myPossession: 45, oppPossession: 55, oppPressVector: 5, oppDefVector: 0,
    strengthContext: { known: true, mode: 'equal', bucket: 'near_equal', strengthGap: -41 },
    strengthGap: -41, myPower: 1643, oppPower: 1684
  };
}

function runPipeline({ current = DEFAULT_VECTOR, snapshotOverrides = {}, contextOverrides = {} } = {}) {
  core.setCurrentTactic(current);
  const snapshot = makeSnapshot(current, snapshotOverrides);
  const context = { ...baseContext(), ...contextOverrides };
  if (contextOverrides.omitStrengthContext) delete context.strengthContext;
  delete context.omitStrengthContext;
  const decision = engine.run(snapshot, clone(context));
  snapshot.ruleDecision = decision;
  return { snapshot, context, decision, mismatch: computeMismatch({ snapshot, state: context, decision }) };
}

// ---------------------------------------------------------------------------
// A1 — passive predicates and opening eligibility.
// ---------------------------------------------------------------------------
assert.equal(model.passiveOpening(DEFAULT_VECTOR), true, 'owner default is a passive opening');
assert.equal(model.passiveBuildup(DEFAULT_VECTOR), true);
assert.equal(model.passiveAttack(DEFAULT_VECTOR), true);
for (const near of [
  vector({ pass_risk: '1' }),
  vector({ cross: '2', shot: '1' }),
  vector({ style: '2', build_type: '3', def_line: '3' })
]) assert.equal(model.passiveOpening(near), true, 'near variant preserves every passive anchor');
for (const [label, changed] of Object.entries({
  build_temp: { build_temp: '2' }, dribble: { dribble: '2' },
  pass_risk: { pass_risk: '3' }, style: { style: '4' },
  cross_and_shot: { cross: '2', shot: '2' }
})) {
  assert.equal(model.passiveOpening(vector(changed)), false, `${label} breaks passive opening`);
}
assert.equal(model.passiveBuildup(vector({ build_temp: '2' })), false);
assert.equal(model.passiveAttack(vector({ dribble: '2' })), false);
assert.equal(model.passiveAttack(vector({ pass_risk: '3' })), false);
assert.equal(model.passiveAttack(vector({ cross: '2', shot: '2' })), false);

const eligibleSnapshot = makeSnapshot();
assert.equal(model.openingEligibility(eligibleSnapshot, makeState()), true, 'owned draw minute 12 equal 1643/1684');
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ minute: 9 })), false);
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ minute: 15 })), false);
assert.equal(model.openingEligibility(makeSnapshot(vector({ build_temp: '2' })), makeState()), false);
assert.equal(model.openingEligibility(makeSnapshot(DEFAULT_VECTOR, { matchOwnership: 'foreign' }), makeState()), false);
assert.equal(model.openingEligibility(makeSnapshot(DEFAULT_VECTOR, { status: 'finished' }), makeState()), false);
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ known: false })), false);
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ mode: 'advantage', bucket: 'slight_advantage', gap: 150 })), true);
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ mode: 'advantage', bucket: 'clear_advantage', gap: 300 })), false);
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ mode: 'disadvantage', bucket: 'disadvantage', gap: -300 })), false);
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ scoreState: 'winning', myGoals: 1 })), false);
assert.equal(model.openingEligibility(eligibleSnapshot, makeState({ scoreState: 'losing', oppGoals: 1 })), false);
assert.equal(model.equalGapException(eligibleSnapshot, makeState()), true);
assert.equal(model.equalGapException(eligibleSnapshot, makeState({ mode: 'advantage', bucket: 'slight_advantage', gap: 150 })), false, 'slight advantage is diagnostic only');

// ---------------------------------------------------------------------------
// A4 — real direction policy classification and trace consistency.
// ---------------------------------------------------------------------------
const classificationCases = [
  { name: 'equal passive opening', expected: 'default_start', exception: true },
  { name: 'outside opening', expected: 'pressure_escape', exception: false, minute: 20 },
  { name: 'non-passive opening', expected: 'pressure_escape', exception: false, current: vector({ build_temp: '2' }) },
  { name: 'foreign opening', expected: 'pressure_escape', exception: false, snapshot: { matchOwnership: 'foreign' } },
  { name: 'slight advantage', expected: 'default_start', exception: false, gap: 150, mode: 'advantage', bucket: 'slight_advantage' },
  { name: 'missing strength context', expected: 'pressure_escape', exception: false, omitStrengthContext: true }
];
for (const item of classificationCases) {
  const minute = item.minute || 12;
  const run = runPipeline({
    current: item.current || DEFAULT_VECTOR,
    snapshotOverrides: { ...item.snapshot, minute },
    contextOverrides: {
      minute,
      ...(item.gap !== undefined ? { strengthGap: item.gap } : {}),
      ...(item.mode ? { strengthContext: { known: true, mode: item.mode, bucket: item.bucket, strengthGap: item.gap } } : {}),
      ...(item.omitStrengthContext ? { omitStrengthContext: true } : {})
    }
  });
  assert.equal(run.decision.situationKey, item.expected, `${item.name}: situation`);
  const flag = model.equalGapException(run.snapshot, run.context);
  assert.equal(flag, item.exception, `${item.name}: equal-only exception flag`);
  const ranked = policy.rank({ ...run.context, openingMismatchCandidate: flag });
  assert.equal(run.decision.classifiedSituation, ranked.classifiedSituation, `${item.name}: classified trace result`);
  jeq(run.decision.situationTrace, ranked.situationTrace, `${item.name}: situationTrace unchanged by ranking`);
}

// ---------------------------------------------------------------------------
// A5 — real engine + merge pipeline mismatch objects and suppression gates.
// ---------------------------------------------------------------------------
const equal = runPipeline();
assert.equal(equal.decision.situationKey, 'default_start');
assert.ok(equal.mismatch, 'equal passive opening produces a mismatch');
assert.equal(equal.mismatch.reason, 'passive_opening');
assert.equal(equal.mismatch.strengthMode, 'equal');
assert.equal(equal.mismatch.targetPresetId, 'Emery_BalancedBase_v11');
jeq(equal.mismatch.targetVector, EQUAL_TARGET_VECTOR, 'equal_start attack fold is present in the exact target');
jeq(equal.mismatch.targetVector, equal.decision.finalTactic.vector, 'targetVector is finalTactic.vector');
jeq(equal.mismatch.changedControls, [
  'def_width', 'build_temp', 'build_long', 'build_fast',
  'pass_risk', 'dribble', 'cross', 'shot'
], 'changedControls are exactly the affected keys in CONTROL_KEYS order');
assert.match(equal.mismatch.message, /12/);
assert.match(equal.mismatch.message, /0:0/);

const slight = runPipeline({
  contextOverrides: {
    strengthGap: 150,
    strengthContext: { known: true, mode: 'advantage', bucket: 'slight_advantage', strengthGap: 150 }
  }
});
assert.equal(slight.decision.situationKey, 'default_start');
assert.ok(slight.mismatch, 'slight-advantage passive opening is diagnostic');
assert.equal(slight.mismatch.reason, 'passive_opening');
assert.equal(slight.mismatch.strengthMode, 'advantage');
jeq(slight.mismatch.targetVector, EMERY_VECTOR, 'slight advantage keeps the Emery base, without equal_start attack fold');
jeq({
  pass_risk: slight.mismatch.targetVector.pass_risk,
  dribble: slight.mismatch.targetVector.dribble,
  cross: slight.mismatch.targetVector.cross,
  corner: slight.mismatch.targetVector.corner,
  shot: slight.mismatch.targetVector.shot
}, { pass_risk: '2', dribble: '2', cross: '2', corner: '1', shot: '2' }, 'Emery attack block is 2/2/2/1/2');
assert.equal(slight.decision.finalTactic.overrides.attack, 'preset');
jeq(slight.mismatch.targetVector, slight.decision.finalTactic.vector);

// Unresolved manual canon is authoritative and must never be bypassed.
const unresolved = runPipeline();
unresolved.decision.canon = {
  schema: 'slf_canon_decision_v1', status: 'missing_inputs', id: null,
  vector: null, missingInputs: ['relative_xi_or_situation'], candidates: []
};
unresolved.decision.finalTactic = merge.computeFinalTactic(unresolved.snapshot, unresolved.context, unresolved.decision);
assert.equal(unresolved.decision.finalTactic.vector, null);
assert.equal(computeMismatch(unresolved), null, 'unresolved canon suppresses mismatch');

// A matched manual canon also suppresses the opening diagnostic.
const matched = runPipeline();
matched.decision.canon = {
  schema: 'slf_canon_decision_v1', status: 'matched', id: 1, variant: 'default',
  situationText: 'Равный матч', vector: {
    build_type: '2', build_temp: '2', build_long: '2', build_fast: '2', style: '3', priority: '000'
  }, priorityLanes: [], settingText: {}, candidates: [], evidence: [], missingInputs: []
};
matched.decision.finalTactic = merge.computeFinalTactic(matched.snapshot, matched.context, matched.decision);
assert.ok(matched.decision.finalTactic.vector, 'matched canon still has a complete target');
assert.equal(computeMismatch(matched), null, 'matched manual canon suppresses passive_opening');

// Legacy s5 owns the clear-favourite situation; it must not be warned around.
const clearFavourite = runPipeline({
  contextOverrides: {
    strengthGap: 300,
    strengthContext: { known: true, mode: 'advantage', bucket: 'clear_advantage', strengthGap: 300 }
  }
});
clearFavourite.decision.finalTactic.etalonIds = ['s5'];
clearFavourite.decision.finalTactic.strong = { ...clearFavourite.decision.finalTactic.strong, scenario: 's5' };
assert.equal(computeMismatch(clearFavourite), null, 'clear favourite + s5 has no opening mismatch');
const legacyScenario = runPipeline();
legacyScenario.decision.finalTactic.etalonIds = ['s5'];
assert.equal(computeMismatch(legacyScenario), null, 'legacy s1..s6 suppression is independent of strength');

// No generic underdog warning and no warning outside the protection window.
const underdogDecision = makeDecision(makeFinal(EMERY_VECTOR));
assert.equal(computeMismatch({
  snapshot: makeSnapshot(), state: makeState({ mode: 'disadvantage', bucket: 'disadvantage', gap: -300 }),
  decision: underdogDecision
}), null, 'disadvantage alone never warns');
const recklessCurrent = vector({ style: '4', pass_risk: '4', dribble: '2', cross: '2', shot: '2' });
const protectiveTarget = vector({ style: '2', pass_risk: '2', dribble: '2', cross: '2', shot: '2' });
const protectionDecision = makeDecision(makeFinal(protectiveTarget, 'Simeone_CompactLead_v11'), 'protect_lead', 'Simeone_CompactLead_v11');
assert.equal(computeMismatch({
  snapshot: makeSnapshot(recklessCurrent),
  state: makeState({ scoreState: 'winning', minute: 69, myGoals: 2, mode: 'advantage', bucket: 'clear_advantage', gap: 300 }),
  decision: protectionDecision
}), null, 'winning before minute 70 is not reckless_protection');
assert.equal(computeMismatch({
  snapshot: makeSnapshot(), state: makeState({ scoreState: 'winning', minute: 78, myGoals: 2 }),
  decision: protectionDecision
}), null, 'legitimate passive protection does not warn');
assert.equal(computeMismatch({
  snapshot: makeSnapshot(recklessCurrent),
  state: makeState({ scoreState: 'winning', minute: 78, myGoals: 2 }),
  decision: makeDecision(makeFinal(protectiveTarget), 'default_start')
}), null, 'winning without a protective situation does not warn');

// passive_chasing: losing + controlled chase + materially progressive target.
const chaseTarget = vector({
  press_line: '3', press_intense: '3', build_temp: '3', build_long: '2', build_fast: '3',
  style: '4', pass_risk: '3', dribble: '3', cross: '2', shot: '3'
});
const chaseDecision = makeDecision(makeFinal(chaseTarget, 'Guardiola_ControlledPush_v11'), 'controlled_chase', 'Guardiola_ControlledPush_v11');
const chaseState = makeState({ scoreState: 'losing', minute: 55, oppGoals: 1, mode: 'disadvantage', bucket: 'disadvantage', gap: -300 });
const chase = computeMismatch({ snapshot: makeSnapshot(), state: chaseState, decision: chaseDecision });
assert.ok(chase, 'progressive target while losing produces passive_chasing');
assert.equal(chase.reason, 'passive_chasing');
const nonProgressiveDecision = makeDecision(makeFinal(vector({ def_line: '3' }), 'Guardiola_ControlledPush_v11'), 'controlled_chase', 'Guardiola_ControlledPush_v11');
assert.equal(computeMismatch({ snapshot: makeSnapshot(), state: chaseState, decision: nonProgressiveDecision }), null, 'non-progressive target does not warn');

// reckless_protection: winning late + reckless current + protective target.
const reckless = computeMismatch({
  snapshot: makeSnapshot(recklessCurrent),
  state: makeState({ scoreState: 'winning', minute: 78, myGoals: 2, mode: 'advantage', bucket: 'clear_advantage', gap: 300 }),
  decision: protectionDecision
});
assert.ok(reckless, 'reckless current tactic with protective target warns');
assert.equal(reckless.reason, 'reckless_protection');
const nonProtectiveDecision = makeDecision(makeFinal(vector({ ...recklessCurrent, def_line: '3' }), 'Simeone_CompactLead_v11'), 'protect_lead', 'Simeone_CompactLead_v11');
assert.equal(computeMismatch({
  snapshot: makeSnapshot(recklessCurrent),
  state: makeState({ scoreState: 'winning', minute: 78, myGoals: 2 }),
  decision: nonProtectiveDecision
}), null, 'non-protective target does not warn');

// Real engine situations drive the same mismatch reasons; no hand-passed
// situation is used for these two pipeline cases.
const engineChase = runPipeline({
  snapshotOverrides: { minute: 55, score: { home: 0, away: 1, diff: -1 } },
  contextOverrides: {
    minute: 55, attackNeed: 48, myBad: 10, lowBadActions: true, attackFlank: 'left',
    score: { state: 'losing', diff: -1, myGoals: 0, oppGoals: 1, known: true },
    strengthGap: -300,
    strengthContext: { known: true, mode: 'disadvantage', bucket: 'disadvantage', strengthGap: -300 }
  }
});
assert.equal(engineChase.decision.situationKey, 'controlled_chase');
assert.ok(engineChase.mismatch, 'real controlled_chase engine decision produces passive_chasing');
assert.equal(engineChase.mismatch.reason, 'passive_chasing');

const engineProtection = runPipeline({
  current: recklessCurrent,
  snapshotOverrides: { minute: 78, score: { home: 2, away: 0, diff: 2 } },
  contextOverrides: {
    minute: 78, attackNeed: 0, counterExitAvailable: false, oppPressVector: 0,
    score: { state: 'winning', diff: 2, myGoals: 2, oppGoals: 0, known: true },
    strengthGap: 300,
    strengthContext: { known: true, mode: 'advantage', bucket: 'clear_advantage', strengthGap: 300 }
  }
});
assert.equal(engineProtection.decision.situationKey, 'protect_lead');
assert.ok(engineProtection.mismatch, 'real protect_lead engine decision produces reckless_protection');
assert.equal(engineProtection.mismatch.reason, 'reckless_protection');

// A6 — fail-closed guards.
const guardBase = () => ({
  snapshot: makeSnapshot(), state: makeState(),
  decision: makeDecision(makeFinal(EQUAL_TARGET_VECTOR))
});
assert.equal(computeMismatch({
  ...guardBase(), decision: makeDecision(makeFinal(DEFAULT_VECTOR))
}), null, 'no changed controls -> null');
assert.equal(computeMismatch({ ...guardBase(), snapshot: makeSnapshot(DEFAULT_VECTOR, { matchOwnership: 'foreign' }) }), null, 'foreign -> null');
assert.equal(computeMismatch({ ...guardBase(), snapshot: makeSnapshot(DEFAULT_VECTOR, { status: 'finished' }) }), null, 'finished -> null');
const holdBase = guardBase();
holdBase.decision.action.preset = null;
assert.equal(computeMismatch(holdBase), null, 'hold action -> null');
const invalidTarget = guardBase();
invalidTarget.decision.finalTactic.vector.build_temp = '9';
assert.equal(computeMismatch(invalidTarget), null, 'out-of-domain target -> null');
const incompleteTarget = guardBase();
delete incompleteTarget.decision.finalTactic.vector.shot;
assert.equal(computeMismatch(incompleteTarget), null, 'incomplete target -> null');
const missingPriority = guardBase();
delete missingPriority.decision.finalTactic.vector.priority;
assert.equal(computeMismatch(missingPriority), null, 'missing priority -> null');
const badSchema = guardBase();
badSchema.decision.finalTactic.schema = 'other';
assert.equal(computeMismatch(badSchema), null, 'wrong finalTactic schema -> null');
const noPreset = guardBase();
noPreset.decision.finalTactic.presetId = null;
assert.equal(computeMismatch(noPreset), null, 'missing target preset -> null');

// ---------------------------------------------------------------------------
// A8 — UI and LLM bounded surfaces. The action lifecycle is covered below
// through SLFStrategyTaskAInternals and a fake DOM in this same suite.
// ---------------------------------------------------------------------------
core.setCurrentTactic(DEFAULT_VECTOR);
const uiSnapshot = makeSnapshot();
const uiDecision = makeDecision(makeFinal(EQUAL_TARGET_VECTOR));
uiSnapshot.ruleDecision = uiDecision;
const uiMessage = 'Rule <b>warning</b> & "quote"';
uiDecision.tacticMismatch = { message: uiMessage };
const withMismatchHtml = RE.compactPlan({}, uiSnapshot, '');
const escapedMessage = 'Rule &lt;b&gt;warning&lt;/b&gt; &amp; &quot;quote&quot;';
assert.ok(withMismatchHtml.includes(escapedMessage), 'mismatch message is HTML-escaped');
assert.ok(withMismatchHtml.indexOf(escapedMessage) < withMismatchHtml.indexOf('<div>Δ:'), 'mismatch message is above the delta line');
delete uiDecision.tacticMismatch;
const withoutMismatchHtml = RE.compactPlan({}, uiSnapshot, '');
for (const oldKey of ['Рекомендация:', 'Вектор:', 'Δ:', 'slf-final-tactic-apply-btn', 'Подробнее']) {
  assert.ok(withoutMismatchHtml.includes(oldKey), `legacy panel key remains: ${oldKey}`);
}
assert.equal(withoutMismatchHtml.includes('color:#ffd76a;font-weight:bold'), false, 'no mismatch markup without a mismatch');
const normalizeToken = html => html.replace(/data-token="[^"]*"/g, 'data-token="TOKEN"');
const withoutMessage = withMismatchHtml.replace(/<div style="color:#ffd76a;font-weight:bold;">.*?<\/div>/, '');
assert.equal(normalizeToken(withoutMessage), normalizeToken(withoutMismatchHtml), 'without mismatch the old panel markup is unchanged apart from the random token');

// LLM payload cleaning is additive and fail-closed.
function loadLlmModule() {
  const registry = {
    active: ['Emery_BalancedBase_v11'],
    labels: { Emery_BalancedBase_v11: 'Emery Balanced Base' },
    meta: { Emery_BalancedBase_v11: { idea: 'баланс', use: 'база', risk: 'низкий' } }
  };
  const context = { console, SLFActivePresetRegistry: registry };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(read('src/modules/strategy-data-recommendations/llm-second-opinion.js') + '\n;globalThis.__LLM = LLMSecondOpinion;', context, { filename: 'llm-second-opinion.js' });
  return context.__LLM;
}
const llm = loadLlmModule();
const llmSnapshot = { gameId: 'g-123', minute: 12, bucket: '11-15', score: { home: 0, away: 0 }, developerHints: [] };
const llmDecision = {
  action: { preset: 'Emery_BalancedBase_v11', decision: 'default_start' },
  confidence: { level: 'medium' }, telemetry: { currentPreset: 'Emery_BalancedBase_v11' },
  moment: { context: { minute: 12, gameMode: 'default_start' } }, candidates: []
};
const validMismatch = {
  schema: 'slf_tactic_mismatch_v1', reason: 'passive_opening', strengthMode: 'equal',
  minute: 12, scoreState: 'draw', targetPresetId: 'Emery_BalancedBase_v11',
  targetVector: EQUAL_TARGET_VECTOR, changedControls: ['def_width'], message: 'not sent'
};
const buildLlmPayload = decision => llm.buildPayload({ snapshot: llmSnapshot, ruleDecision: decision, registry: { active: ['Emery_BalancedBase_v11'], labels: { Emery_BalancedBase_v11: 'Emery' }, meta: {} } });
const legacyPayload = buildLlmPayload(llmDecision);
const mismatchPayload = buildLlmPayload({ ...llmDecision, tacticMismatch: validMismatch });
jeq(Object.keys(mismatchPayload.tacticMismatch), ['reason', 'strengthMode', 'targetPresetId', 'targetVector', 'changedControls'], 'payload carries exactly five bounded fields');
jeq(mismatchPayload.tacticMismatch.targetVector, EQUAL_TARGET_VECTOR);
assert.equal('message' in mismatchPayload.tacticMismatch, false);
assert.equal('minute' in mismatchPayload.tacticMismatch, false);
const invalidMismatches = [
  { ...validMismatch, reason: 'other' },
  { ...validMismatch, strengthMode: 'extreme' },
  { ...validMismatch, targetPresetId: ' ' },
  { ...validMismatch, targetVector: { ...EQUAL_TARGET_VECTOR, build_temp: '9' } },
  { ...validMismatch, targetVector: { ...EQUAL_TARGET_VECTOR, shot: 'x' } },
  { ...validMismatch, targetVector: { ...EQUAL_TARGET_VECTOR, priority: ['left', 'left'] } },
  { ...validMismatch, targetVector: { ...EQUAL_TARGET_VECTOR, priority: ['bad'] } },
  { ...validMismatch, changedControls: [] },
  { ...validMismatch, changedControls: ['unknown'] },
  { ...validMismatch, changedControls: ['def_line', 'def_line'] }
];
for (const invalid of invalidMismatches) {
  const payload = buildLlmPayload({ ...llmDecision, tacticMismatch: invalid });
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'tacticMismatch'), false, 'invalid mismatch omitted');
  jeq(payload, legacyPayload, 'invalid mismatch leaves legacy payload bytes unchanged');
}
const noMismatchPayload = buildLlmPayload({ ...llmDecision, tacticMismatch: null });
jeq(noMismatchPayload, legacyPayload, 'absent mismatch leaves legacy payload bytes unchanged');

const answer = { available: true, preset: '', presetLabel: '', confidence: 'low', reason: 'r', model: 'm', latencyMs: 100 };
const ruleAction = { token: 'tok"<>', generation: 7, message: 'Rule <b>&"' };
const ruleHtml = llm.renderAnswer(answer, { ruleAction });
assert.ok(ruleHtml.includes('id="slf-rule-recommend-apply-btn"'));
assert.ok(ruleHtml.includes('data-token="tok&quot;&lt;&gt;"'));
assert.ok(ruleHtml.includes('data-generation="7"'));
assert.ok(ruleHtml.includes('Rule &lt;b&gt;&amp;&quot;'));
assert.equal(ruleHtml.includes('Rule <b>'), false);
assert.equal(llm.renderAnswer(answer).includes('slf-rule-recommend-apply-btn'), false, 'no rule button without ruleAction');
assert.equal(llm.renderAnswer({ available: false, error: 'x' }, { ruleAction }).includes('slf-rule-recommend-apply-btn'), false, 'unavailable answer has no rule button');

// ---------------------------------------------------------------------------
// A6/A7 — re-plan guard ordering and stale-mismatch cleanup.
// ---------------------------------------------------------------------------
const guardCore = makeCoreSandbox();
const gRE = guardCore.RE;
function guardPipeline() {
  guardCore.setCurrentTactic(DEFAULT_VECTOR);
  const snapshot = makeSnapshot();
  const context = baseContext();
  const decision = guardCore.engine.run(snapshot, clone(context));
  snapshot.ruleDecision = decision;
  return { snapshot, context, decision };
}
Object.assign(gRE, {
  selectRawPreset: () => ({ name: 'Emery_BalancedBase_v11', reason: 'raw' }),
  applyProgressionGuard: (raw, snapshot) => {
    snapshot.ruleDecision.action.preset = 'Guardiola_PressEscape_v11';
    return { name: 'Guardiola_PressEscape_v11', reason: 'guarded', progressionAction: 'family_step' };
  },
  getPresetGroup: () => 'test', getPresetRank: () => 1,
  getConcisePresetAction: () => '', getProgressionActionLabel: () => ''
});
{
  const run = guardPipeline();
  const plan = { preset: [] };
  gRE.selectPreset(run.snapshot, {}, {}, [], plan, { ...run.context, urgency: { allowPreset: true } });
  assert.equal(run.snapshot.ruleDecision.action.preset, 'Guardiola_PressEscape_v11', 'guard stamps the guarded preset');
  assert.equal(run.snapshot.ruleDecision.finalTactic.presetId, 'Guardiola_PressEscape_v11', 'finalTactic is recomputed for the guarded preset');
  assert.ok(run.snapshot.ruleDecision.tacticMismatch, 'guarded decision can still carry a mismatch');
  jeq(run.snapshot.ruleDecision.tacticMismatch.targetVector, run.snapshot.ruleDecision.finalTactic.vector, 'mismatch target follows the rebuilt guarded vector');
}
{
  const run = guardPipeline();
  run.decision.tacticMismatch = { stale: true };
  gRE.selectPreset(run.snapshot, {}, {}, [], { preset: [] }, { ...run.context, urgency: { allowPreset: false, reason: 'stop' } });
  assert.equal(Object.prototype.hasOwnProperty.call(run.decision, 'tacticMismatch'), false, 'allowPreset=false deletes stale mismatch');
}
{
  const run = guardPipeline();
  run.decision.tacticMismatch = { stale: true };
  gRE.selectRawPreset = () => null;
  gRE.applyProgressionGuard = () => null;
  gRE.selectPreset(run.snapshot, {}, {}, [], { preset: [] }, { ...run.context, urgency: { allowPreset: true } });
  assert.equal(Object.prototype.hasOwnProperty.call(run.decision, 'tacticMismatch'), false, 'hold path deletes stale mismatch');
}

// ---------------------------------------------------------------------------
// #523 action lifecycle — fake DOM + the production test seam. The DOM is
// intentionally small, but implements the same id/token queries used by the
// userscript so the real delegated listeners and internals are exercised.
// ---------------------------------------------------------------------------
class FakeNode {
  constructor(id = '', tagName = 'div') {
    this.id = id;
    this.tagName = String(tagName).toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.removed = false;
    this.dataset = {};
    this.style = {};
    this.disabled = false;
    this.textContent = '';
    this.value = '';
    this.html = '';
  }
  set innerHTML(html) {
    this.html = String(html);
    this.children = [];
    const tagPattern = /<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi;
    let match;
    while ((match = tagPattern.exec(this.html))) {
      const node = new FakeNode(match[2], match[1]);
      const tag = match[0];
      const token = tag.match(/\bdata-token="([^"]*)"/);
      const generation = tag.match(/\bdata-generation="([^"]*)"/);
      if (token) node.dataset.token = token[1];
      if (generation) node.dataset.generation = generation[1];
      node.disabled = /\sdisabled(?:\s|=|>)/.test(tag);
      this.appendChild(node);
    }
  }
  get innerHTML() { return this.html; }
  querySelector(selector) {
    if (!selector.startsWith('#')) return null;
    const id = selector.slice(1);
    for (const child of this.children) {
      if (child.id === id) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
  appendChild(child) {
    if (child.parentElement === this) this.removeChild(child);
    else if (child.parentElement) child.parentElement.removeChild(child);
    this.children.push(child);
    child.parentElement = this;
    child.removed = false;
    return child;
  }
  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parentElement = null;
    child.removed = true;
    return child;
  }
  replaceChild(next, previous) {
    const index = this.children.indexOf(previous);
    if (index < 0) throw new Error('replaceChild: previous node is not a child');
    this.children[index] = next;
    previous.parentElement = null;
    previous.removed = true;
    next.parentElement = this;
    next.removed = false;
    return previous;
  }
  remove() {
    if (this.parentElement) this.parentElement.removeChild(this);
    else this.removed = true;
  }
}

function makeFakeDocument() {
  const panel = new FakeNode('slf-parser-recommendation');
  const roots = [panel];
  const listeners = [];
  const all = () => {
    const out = [];
    const visit = node => {
      if (node.removed) return;
      out.push(node);
      for (const child of node.children) visit(child);
    };
    roots.forEach(visit);
    return out;
  };
  const document = {
    panel, roots, listeners, readyState: 'complete', defaultView: null,
    getElementById(id) { return all().find(node => node.id === id) || null; },
    querySelectorAll(selector) {
      const out = [];
      const seen = new Set();
      for (const part of String(selector).split(',')) {
        const query = part.trim();
        let matches = [];
        if (query.startsWith('#')) matches = all().filter(node => node.id === query.slice(1));
        else {
          const tokenQuery = query.match(/^\[data-token="([^"]*)"\]$/);
          if (tokenQuery) matches = all().filter(node => String(node.dataset?.token ?? '') === tokenQuery[1]);
        }
        for (const node of matches) {
          if (!seen.has(node)) { seen.add(node); out.push(node); }
        }
      }
      return out;
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
    createElement(tag) { return new FakeNode('', tag); },
    addEventListener(type, fn) { listeners.push({ type, fn }); }
  };
  return { document, panel, roots, listeners, all };
}

function makeLifecycleHarness() {
  const h = makeCoreSandbox();
  const dom = makeFakeDocument();
  h.dom = dom;
  h.panel = dom.panel;
  h.logs = [];
  h.statuses = [];
  h.timers = [];
  // Replace the host object after bundle installation. The delegated listeners
  // captured by makeCoreSandbox remain available in h.listeners and use this
  // document through the vm global binding.
  h.sandbox.document = dom.document;
  h.sandbox.setTimeout = (fn, ms) => { h.timers.push({ fn, ms }); return h.timers.length; };
  h.sandbox.clearTimeout = () => {};
  h.sandbox.UI.addParserLog = text => h.logs.push(String(text));
  h.sandbox.UI.updateParserStatus = text => h.statuses.push(String(text));
  h.sandbox.SnapshotEngine.build = () => null;
  h.sandbox.MatchStateParser.getGameId = () => 'g1';
  h.sandbox.Api = { postJson: async () => ({}) };
  // The UI extension resolves this global at click time. Loading the real
  // module here lets the delegated preset/adjust paths run without a network.
  vm.runInContext(
    read('src/modules/strategy-data-recommendations/llm-second-opinion.js')
      + '\n;globalThis.LLMSecondOpinion = LLMSecondOpinion;',
    h.sandbox,
    { filename: 'llm-second-opinion-lifecycle.js' }
  );
  h.internals = h.sandbox.window.SLFStrategyTaskAInternals;
  assert.ok(h.internals && typeof h.internals.applyFinalTactic === 'function', 'lifecycle test seam exposed');
  return h;
}

function lifecycleRec(h, overrides = {}) {
  const rec = {
    token: 'token-1', vector: clone(EQUAL_TARGET_VECTOR), source: 'test:merge',
    gameId: 'g1', generation: 1, controlsSignature: JSON.stringify(DEFAULT_VECTOR),
    foreign: false, ...overrides
  };
  h.STATE.finalTacticRecommendation = rec;
  h.STATE.recommendationGeneration = rec.generation;
  h.STATE.finalTacticApplyToken = null;
  h.STATE.finalTacticApplyStatus = 'idle';
  h.STATE.tacticControlBridgeApplyInProgress = false;
  h.STATE.lastRecommendationSnapshot = null;
  return rec;
}

function lifecycleButtons(h, token = 'token-1', generation = 1) {
  const make = (id, withToken = true) => {
    const button = h.dom.document.createElement('button');
    button.id = id;
    button.dataset = withToken
      ? { token, generation: String(generation) }
      : { generation: String(generation) };
    button.disabled = false;
    button.textContent = 'Применить';
    h.panel.appendChild(button);
    return button;
  };
  return {
    finalBtn: make('slf-final-tactic-apply-btn'),
    ruleBtn: make('slf-rule-recommend-apply-btn'),
    llmBtn: make('slf-llm-apply-btn', false),
    adjustBtn: make('slf-llm-apply-adjust', false)
  };
}

async function delegatedClick(h, selector, button) {
  for (const entry of h.listeners) {
    if (entry.type === 'click') {
      entry.fn({ target: { closest: candidate => candidate === selector ? button : null } });
    }
  }
  for (let i = 0; i < 5; i += 1) await new Promise(resolve => setImmediate(resolve));
}

const successfulBridge = { ok: true, failures: [], mismatches: [], applicationStatus: 'ui_readback_confirmed' };

// 1/9 — rule slot mounting, replacement, sibling preservation and id uniqueness.
{
  const h = makeLifecycleHarness();
  const answer = h.dom.document.createElement('div');
  answer.id = 'slf-llm-second-opinion-answer';
  answer.innerHTML = '<div>answer-sentinel</div>';
  const chat = h.dom.document.createElement('div');
  chat.id = 'slf-llm-chat';
  chat.innerHTML = '<div>chat-sentinel</div>';
  h.panel.appendChild(answer);
  h.panel.appendChild(chat);
  const html = '<div><button id="slf-final-tactic-apply-btn" data-token="token-1" data-generation="1">Применить</button></div>';
  assert.equal(h.internals.mountRuleRecommendationSlot(html), true);
  let slots = h.dom.document.querySelectorAll('#slf-rule-recommendation-slot');
  assert.equal(slots.length, 1, 'one rule slot after first mount');
  assert.equal(slots[0].innerHTML, html, 'slot preserves the supplied HTML');
  assert.equal(h.dom.document.querySelectorAll('#slf-final-tactic-apply-btn').length, 1, 'slot HTML has exactly one final apply button');
  const firstSlot = slots[0];
  assert.equal(h.internals.mountRuleRecommendationSlot(html), true);
  slots = h.dom.document.querySelectorAll('#slf-rule-recommendation-slot');
  assert.equal(slots.length, 1, 'second mount replaces rather than duplicates the slot');
  assert.notEqual(slots[0], firstSlot);
  assert.equal(firstSlot.removed, true, 'previous slot removed');
  assert.equal(h.dom.document.querySelectorAll('#slf-final-tactic-apply-btn').length, 1);
  assert.equal(answer.parentElement, h.panel, 'answer sibling preserved');
  assert.equal(chat.parentElement, h.panel, 'chat sibling preserved');
  assert.equal(answer.innerHTML, '<div>answer-sentinel</div>');
  assert.equal(chat.innerHTML, '<div>chat-sentinel</div>');

  // The LLM rule action has its own id, distinct from the slot's final button.
  answer.innerHTML = '<button id="slf-rule-recommend-apply-btn" data-token="token-1" data-generation="1">Применить рекомендацию правил</button>';
  const finalButtons = h.dom.document.querySelectorAll('#slf-final-tactic-apply-btn');
  const ruleButtons = h.dom.document.querySelectorAll('#slf-rule-recommend-apply-btn');
  assert.equal(finalButtons.length, 1);
  assert.equal(ruleButtons.length, 1);
  assert.notEqual(finalButtons[0].id, ruleButtons[0].id, 'combined DOM has no duplicate action id');
  const ids = h.dom.all().map(node => node.id).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, 'all mounted ids are unique');

  h.internals.clearRuleRecommendationSlot();
  assert.equal(h.dom.document.querySelectorAll('#slf-rule-recommendation-slot').length, 0, 'clear removes the slot');
}
{
  const h = makeLifecycleHarness();
  h.internals.mountRuleRecommendationSlot('<div>rule-only</div>');
  const buttons = lifecycleButtons(h);
  h.internals.disablePreviousRecommendationActions();
  assert.equal(h.dom.document.querySelectorAll('#slf-rule-recommendation-slot').length, 0, 'disablePrevious clears the slot');
  for (const button of Object.values(buttons)) {
    assert.equal(button.disabled, true, `${button.id} disabled by disablePreviousRecommendationActions`);
  }
}

// 2 — token-wide applyFinalTactic lifecycle with two same-token buttons.
function makeApplyHarness(bridge = successfulBridge) {
  const h = makeLifecycleHarness();
  const rec = lifecycleRec(h);
  const buttons = lifecycleButtons(h);
  h.bridgeCalls = [];
  h.STATE.tacticControlBridge = {
    applyTacticObject: async (vector, opts) => {
      h.bridgeCalls.push({ vector, opts });
      return typeof bridge === 'function' ? bridge(vector, opts) : bridge;
    }
  };
  return { h, rec, ...buttons };
}
{
  let resolveBridge;
  const pending = new Promise(resolve => { resolveBridge = resolve; });
  const { h, finalBtn, ruleBtn, llmBtn, adjustBtn } = makeApplyHarness(() => pending);
  const applying = h.internals.applyFinalTactic(ruleBtn);
  assert.equal(h.bridgeCalls.length, 1, 'bridge called once while pending');
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, true, 'both same-token buttons disabled while applying');
    assert.equal(button.textContent, 'Применяю…');
  }
  resolveBridge(successfulBridge);
  await applying;
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, true, 'success locks both same-token buttons');
    assert.equal(button.textContent, 'Применено ✓');
  }
  assert.equal(llmBtn.disabled, true, 'success disables LLM preset sibling');
  assert.equal(adjustBtn.disabled, true, 'success disables LLM adjust sibling');
  assert.ok(h.logs.some(line => line.includes('Рекомендация применена (readback подтверждён)')), 'readback log present');
}
{
  const { h, finalBtn, ruleBtn } = makeApplyHarness({
    ok: false, reason: 'post_apply_rolled_back', rolledBack: true,
    applicationStatus: 'apply_failed_rolled_back', failures: [], mismatches: []
  });
  await h.internals.applyFinalTactic(ruleBtn);
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, true);
    assert.equal(button.textContent, 'Отклонено — откачено');
  }
  const timer = h.timers.find(entry => entry.ms === 5000);
  assert.ok(timer, 'verified rollback schedules the 5s retry timer');
  timer.fn();
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, false, 'verified rollback re-enables both buttons');
    assert.equal(button.textContent, 'Применить');
  }
}
{
  const { h, finalBtn, ruleBtn } = makeApplyHarness({
    ok: false, reason: 'rollback_unverified', rolledBack: false,
    applicationStatus: 'apply_failed_unverified', failures: [], mismatches: []
  });
  await h.internals.applyFinalTactic(ruleBtn);
  const timersBefore = h.timers.length;
  for (const timer of h.timers.slice(timersBefore)) timer.fn();
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, true, 'unverified rollback keeps both buttons locked');
    assert.equal(button.textContent, '⚠ Откат не подтверждён');
  }
}
for (const [name, result] of [
  ['preflight_failed', { ok: false, reason: 'preflight_failed', failures: ['def_line'], mismatches: [] }],
  ['apply_in_progress', { ok: false, reason: 'apply_in_progress', failures: ['reentrancy'], mismatches: [] }],
  ['generic_failure', { ok: false, reason: 'unknown', failures: [], mismatches: [] }]
]) {
  const { h, finalBtn, ruleBtn } = makeApplyHarness(result);
  await h.internals.applyFinalTactic(ruleBtn);
  assert.equal(h.bridgeCalls.length, 1, `${name}: one bridge attempt`);
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, false, `${name}: both buttons re-enabled`);
    assert.equal(button.textContent, 'Применить', `${name}: honest retry label`);
  }
  if (name === 'generic_failure') assert.ok(h.logs.some(line => line.includes('unknown')), 'generic failure is logged honestly');
  if (name === 'apply_in_progress') assert.ok(h.logs.some(line => line.includes('уже выполняется')), 'apply-in-progress is logged honestly');
}

// 3 — fail-closed stale reasons and the real delegated click path.
{
  const h = makeLifecycleHarness();
  const rec = lifecycleRec(h);
  const { ruleBtn } = lifecycleButtons(h);
  assert.equal(h.internals.finalTacticStaleReason(ruleBtn, rec), null, 'fresh recommendation is actionable');
  const originalToken = rec.token;
  rec.token = 'different-token';
  assert.equal(h.internals.finalTacticStaleReason(ruleBtn, rec), 'token', 'wrong token rejected');
  rec.token = originalToken;
  h.STATE.recommendationGeneration = 2;
  assert.equal(h.internals.finalTacticStaleReason(ruleBtn, rec), 'generation', 'generation mismatch rejected');
  h.STATE.recommendationGeneration = 1;
  h.sandbox.MatchStateParser.getGameId = () => 'other-game';
  assert.equal(h.internals.finalTacticStaleReason(ruleBtn, rec), 'game', 'game mismatch rejected');
  h.sandbox.MatchStateParser.getGameId = () => 'g1';
  h.setCurrentTactic({ ...DEFAULT_VECTOR, priority: ['left'] });
  assert.equal(h.internals.finalTacticStaleReason(ruleBtn, rec), 'controls', 'priority-only controls change rejected');
  h.setCurrentTactic(DEFAULT_VECTOR);
  h.sandbox.SnapshotEngine.build = () => makeSnapshot(DEFAULT_VECTOR, { matchOwnership: 'foreign' });
  assert.equal(h.internals.finalTacticStaleReason(ruleBtn, rec), 'foreign', 'foreign snapshot rejected');
  h.sandbox.SnapshotEngine.build = () => null;
  for (const status of ['applied', 'failed_unverified']) {
    h.STATE.finalTacticApplyToken = rec.token;
    h.STATE.finalTacticApplyStatus = status;
    assert.equal(h.internals.finalTacticStaleReason(ruleBtn, rec), 'status', `${status} terminal status rejected`);
  }
}
{
  const h = makeLifecycleHarness();
  lifecycleRec(h);
  const { ruleBtn } = lifecycleButtons(h);
  ruleBtn.dataset.token = 'stale-token';
  let staleBridgeCalls = 0;
  h.STATE.tacticControlBridge = { applyTacticObject: async () => { staleBridgeCalls += 1; return successfulBridge; } };
  await delegatedClick(h, '#slf-rule-recommend-apply-btn', ruleBtn);
  assert.equal(ruleBtn.disabled, true, 'stale delegated click disables clicked button');
  assert.equal(ruleBtn.textContent, 'Данные устарели — ↻ Подсказка');
  assert.equal(staleBridgeCalls, 0, 'stale delegated click never reaches the bridge');
}
{
  const { h, rec, finalBtn } = makeApplyHarness(successfulBridge);
  await delegatedClick(h, '#slf-final-tactic-apply-btn', finalBtn);
  assert.equal(h.bridgeCalls.length, 1, 'fresh delegated click calls bridge exactly once');
  jeq(h.bridgeCalls[0].opts, { strict: true, source: rec.source });
  jeq(h.bridgeCalls[0].vector, rec.vector);
}

// 4 — buildRuleAction ownership, freshness and terminal-state gates.
{
  const h = makeLifecycleHarness();
  const rec = lifecycleRec(h);
  const snapshot = makeSnapshot();
  snapshot.ruleDecision = { tacticMismatch: { message: 'rule message' } };
  jeq(h.internals.buildRuleAction(snapshot), { token: rec.token, generation: rec.generation, message: 'rule message' });
  delete snapshot.ruleDecision.tacticMismatch;
  assert.equal(h.internals.buildRuleAction(snapshot), null, 'no mismatch -> null');
  snapshot.ruleDecision.tacticMismatch = { message: 'rule message' };
  snapshot.matchOwnership = 'foreign';
  assert.equal(h.internals.buildRuleAction(snapshot), null, 'foreign -> null');
  snapshot.matchOwnership = 'own';
  h.STATE.recommendationGeneration = 2;
  assert.equal(h.internals.buildRuleAction(snapshot), null, 'stale generation -> null');
  h.STATE.recommendationGeneration = 1;
  h.setCurrentTactic({ ...DEFAULT_VECTOR, priority: ['left'] });
  assert.equal(h.internals.buildRuleAction(snapshot), null, 'changed controls -> null');
  h.setCurrentTactic(DEFAULT_VECTOR);
  for (const status of ['applied', 'applying', 'failed_unverified']) {
    h.STATE.finalTacticApplyToken = rec.token;
    h.STATE.finalTacticApplyStatus = status;
    assert.equal(h.internals.buildRuleAction(snapshot), null, `${status} -> null`);
  }
}

// 5 — generation initialization/increment and direct sibling invalidation.
{
  const h = makeLifecycleHarness();
  delete h.STATE.recommendationGeneration;
  assert.equal(h.internals.ensureRecommendationGeneration(), 0, 'generation initializes to zero');
  h.STATE.recommendationGeneration = h.internals.ensureRecommendationGeneration() + 1;
  assert.equal(h.STATE.recommendationGeneration, 1, 'generation increment is observable');
  const rec = lifecycleRec(h);
  const { finalBtn, ruleBtn } = lifecycleButtons(h);
  h.internals.invalidateRuleRecommendationButtons();
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, true, 'invalidate disables same-token rule buttons');
    assert.equal(button.textContent, 'Применено ✓');
  }
  assert.equal(rec.token, 'token-1');
}

// 6 — delegated LLM preset/adjust generation guards and success invalidation.
{
  const h = makeLifecycleHarness();
  lifecycleRec(h);
  h.STATE.recommendationGeneration = 2;
  let presetCalls = 0;
  h.sandbox.applyPresetAsync = async () => { presetCalls += 1; return true; };
  const presetBtn = h.dom.document.createElement('button');
  presetBtn.id = 'slf-llm-apply-btn';
  presetBtn.dataset = {
    slfLlmApplyPreset: 'Emery_BalancedBase_v11', slfLlmApplyAdviceId: '', generation: '1'
  };
  await delegatedClick(h, '#slf-llm-apply-btn', presetBtn);
  assert.equal(presetBtn.disabled, true, 'stale preset generation disables button');
  assert.equal(presetCalls, 0, 'stale preset generation never applies');
  assert.ok(h.logs.some(line => line.includes('Данные устарели — обновите подсказку')));

  let adjustCalls = 0;
  h.STATE.tacticControlBridge = { applyTacticObject: async () => { adjustCalls += 1; return successfulBridge; } };
  const adjustBtn = h.dom.document.createElement('button');
  adjustBtn.id = 'slf-llm-apply-adjust';
  adjustBtn.dataset = {
    slfLlmApplyChanges: JSON.stringify([{ control: 'shot', value: '3' }]),
    slfLlmApplyAdviceId: '', generation: '1'
  };
  await delegatedClick(h, '#slf-llm-apply-adjust', adjustBtn);
  assert.equal(adjustBtn.disabled, true, 'stale adjust generation disables button');
  assert.equal(adjustCalls, 0, 'stale adjust generation never applies');
  assert.ok(h.logs.some(line => line.includes('Данные устарели — обновите подсказку')));
}
{
  const { h, finalBtn, ruleBtn } = makeApplyHarness(successfulBridge);
  h.sandbox.applyPresetAsync = async () => true;
  const presetBtn = h.dom.document.createElement('button');
  presetBtn.id = 'slf-llm-apply-btn';
  presetBtn.dataset = {
    slfLlmApplyPreset: 'Emery_BalancedBase_v11', slfLlmApplyAdviceId: '', generation: '1'
  };
  await delegatedClick(h, '#slf-llm-apply-btn', presetBtn);
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, true, 'LLM preset success disables sibling rule button');
    assert.equal(button.textContent, 'Применено ✓');
  }
}
{
  const { h, finalBtn, ruleBtn } = makeApplyHarness(successfulBridge);
  const adjustBtn = h.dom.document.createElement('button');
  adjustBtn.id = 'slf-llm-apply-adjust';
  adjustBtn.dataset = {
    slfLlmApplyChanges: JSON.stringify([{ control: 'shot', value: '3' }]),
    slfLlmApplyAdviceId: '', generation: '1'
  };
  await delegatedClick(h, '#slf-llm-apply-adjust', adjustBtn);
  for (const button of [finalBtn, ruleBtn]) {
    assert.equal(button.disabled, true, 'LLM adjust success disables sibling rule button');
    assert.equal(button.textContent, 'Применено ✓');
  }
}

// CO5/F1 — mount a real compactPlan block over the «Спарсить завершённый»
// residue without duplicating the final apply id or removing preserved nodes.
function realMismatchBlockHtml(h, message) {
  h.setCurrentTactic(DEFAULT_VECTOR);
  const snapshot = makeSnapshot();
  const decision = makeDecision(makeFinal(EQUAL_TARGET_VECTOR));
  decision.tacticMismatch = { message };
  snapshot.ruleDecision = decision;
  const html = h.RE.compactPlan({}, snapshot, '');
  assert.ok(html.includes('slf-final-tactic-apply-btn'), 'real compactPlan block contains the apply button');
  assert.ok(html.includes(message), 'real compactPlan block contains the mismatch message');
  return html;
}
{
  const h = makeLifecycleHarness();
  const staleHtml = realMismatchBlockHtml(h, 'CO5 stale real block');
  const mountedHtml = realMismatchBlockHtml(h, 'CO5 mounted real mismatch');
  const staleBlock = h.dom.document.createElement('div');
  staleBlock.innerHTML = staleHtml;
  const neutral = h.dom.document.createElement('div');
  neutral.innerHTML = '<div>neutral placeholder</div>';
  const answer = h.dom.document.createElement('div');
  answer.id = 'slf-llm-second-opinion-answer';
  answer.innerHTML = '<button id="slf-rule-recommend-apply-btn" data-token="token-1" data-generation="1">Применить рекомендацию правил</button>';
  const chat = h.dom.document.createElement('div');
  chat.id = 'slf-llm-chat';
  chat.innerHTML = '<div>chat sentinel</div>';
  const lab = h.dom.document.createElement('div');
  lab.id = 'slf-tactical-lab-panel';
  lab.innerHTML = '<div>lab sentinel</div>';
  for (const child of [staleBlock, neutral, answer, chat, lab]) h.panel.appendChild(child);

  const finalIdCount = () => h.panel.children.reduce((count, child) => {
    const html = String(child.innerHTML || child.html || '');
    return count + (html.match(/id="slf-final-tactic-apply-btn"/g) || []).length;
  }, 0);
  assert.equal(h.internals.mountRuleRecommendationSlot(mountedHtml), true);
  assert.equal(staleBlock.removed, true, 'CO5 removes the stale direct recommendation block');
  assert.equal(staleBlock.parentElement, null);
  assert.equal(h.panel.children.includes(staleBlock), false);
  assert.equal(neutral.parentElement, h.panel, 'neutral placeholder is not over-removed');
  for (const preserved of [answer, chat, lab]) {
    assert.equal(preserved.parentElement, h.panel, `${preserved.id} identity/parent preserved`);
    assert.equal(h.panel.children.includes(preserved), true);
  }
  let slots = h.panel.children.filter(child => child.id === 'slf-rule-recommendation-slot');
  assert.equal(slots.length, 1, 'exactly one direct rule slot');
  assert.equal(slots[0].innerHTML, mountedHtml, 'slot contains the exact mounted real block HTML');
  assert.ok(slots[0].innerHTML.includes('CO5 mounted real mismatch'), 'slot carries the mismatch message');
  assert.equal((slots[0].innerHTML.match(/id="slf-final-tactic-apply-btn"/g) || []).length, 1, 'slot has one apply button');
  assert.equal(finalIdCount(), 1, 'CO5 dedupe leaves exactly one final apply id across panel children');
  assert.ok(answer.innerHTML.includes('slf-rule-recommend-apply-btn'), 'LLM answer keeps its distinct rule action id');
  assert.equal(slots[0].innerHTML.includes('slf-rule-recommend-apply-btn'), false, 'rule action id is not duplicated in the slot');

  const firstSlot = slots[0];
  assert.equal(h.internals.mountRuleRecommendationSlot(mountedHtml), true);
  slots = h.panel.children.filter(child => child.id === 'slf-rule-recommendation-slot');
  assert.equal(slots.length, 1, 'second mount still has exactly one slot');
  assert.notEqual(slots[0], firstSlot, 'second mount replaces the old slot');
  assert.equal(firstSlot.removed, true, 'old slot removed on replacement');
  assert.equal(finalIdCount(), 1, 'replacement does not duplicate the final apply id');
  for (const preserved of [neutral, answer, chat, lab]) {
    assert.equal(preserved.parentElement, h.panel, `${preserved.id || 'neutral'} survives replacement`);
  }

  h.internals.clearRuleRecommendationSlot();
  assert.equal(h.panel.children.some(child => child.id === 'slf-rule-recommendation-slot'), false, 'clear removes only the slot');
  for (const preserved of [neutral, answer, chat, lab]) {
    assert.equal(preserved.parentElement, h.panel, `${preserved.id || 'neutral'} survives clear`);
  }
  assert.equal(finalIdCount(), 0, 'clearing the only slot leaves no stale final button behind');
}

console.log('tactic mismatch model, policy, merge/engine, guards, UI/LLM surfaces and action lifecycle: OK');
