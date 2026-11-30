#!/usr/bin/env node
// SLF issue #405 — Tactics 2026 revision: R2 semantic fixes (work order R2).
// Regression layer over the REAL modules (vm sandbox, no mocks of the code
// under test — mirrors tests/test-tactic-suite-v12-lead-press-hold.mjs).
//
// Covered behavior (fix sites F1–F7, claim citations in comments):
//   F1  cross control label = «навесы верхом» (C323: настройка влияет только
//       на верховые кроссы; низовые driven by острота/центр/диагонали).
//   F2  re-plan cross advice qualifies aerial vs ground (C323); the
//       crosses_bad_total branch keeps its semantics.
//   F3  user-facing «хаос» phrasing replaced by risk wording (C335: no
//       controllable chaos mechanism exists).
//   F4  aerial-cross fit penalty applies only to explicit cross traits;
//       width-only traits are no longer penalized as aerial-cross conflicts
//       (C323) — asserted on synthetic future-schema fixtures; a real-registry
//       case pins that production TRAITS (no strengths key) never take the
//       penalty (no production ranking change).
//   F5  19×5-minute segment model (C1: матч — 19 отрезков по 5 минут, каждый
//       генерируется прямо перед показом; смена тактики сдвигает ближайший
//       отрезок) alongside the legacy analytical GENERATION_WINDOWS; legacy
//       window fields keep their values (persisted telemetry compatibility).
//   F6  generationWindowIndex fallback derives the analytical generation window
//       from the model's own window boundaries (same window-space unit, 1-7, the
//       snapshot carries and hysteresis consumes) instead of the retired
//       10-minute bucket implication.
//   F7  high-press presets (press_intense>=3) expose the ПИ-role note (C324,
//       C379) only for an explicitly foreign target — a note, not a veto;
//       entry conditions unchanged.
//   R1  tripwire: all 13×15 PRESETS numeric vectors are pinned; #491 changes
//       exactly Mourinho def_line/build_long/build_fast.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

// --- F1: cross control label is aerial-only (C323) ----------------------------
// strategy-data-task-a-ui-extension.js is a load-time UI IIFE (DOM-bound), so
// the label map is asserted against the source (established source-text
// convention, see test-tactic-suite-v12-lead-press-hold.mjs §2).
{
    const source = read('src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js');
    assert.ok(source.includes("cross: 'навесы верхом'"), "F1: FINAL_CONTROL_LABELS.cross reads «навесы верхом» (C323)");
    assert.ok(!source.includes("cross: 'кроссы'"), 'F1: old ambiguous «кроссы» label removed');
}

// --- F2/F3: re-plan advice wording (C323, C335) -------------------------------
{
    const source = read('src/modules/strategy-data-recommendations/re-plan-engine.js');
    assert.ok(
        source.includes('проверьте отдельно верховые и низовые; настройка навесов влияет только на верховые (C323)'),
        'F2: developer advice qualifies aerial vs ground crosses (C323)'
    );
    assert.ok(
        source.includes('не повышать навесы верхом; низовой вход — острота передач, атаки по центру, диагонали (C323)'),
        'F2: control advice targets aerial crosses only; ground entry via острота/центр/диагонали'
    );
    assert.ok(
        source.includes('Кроссы в целом слабые'),
        'F2: crosses_bad_total branch semantics preserved'
    );
    assert.ok(!source.includes('убрать хаос'), 'F3: «убрать хаос» phrasing removed (C335)');
    assert.ok(!source.includes('снижение хаоса'), 'F3: «снижение хаоса» phrasing removed (C335)');
    assert.ok(source.includes('снижение риска'), 'F3: risk phrasing present');
}

// --- F4: aerial-cross vs width fit scoring (C323) ------------------------------
const scoringSandbox = {
    console, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise,
    setTimeout: () => 0, clearTimeout: () => {}
};
scoringSandbox.window = scoringSandbox;
scoringSandbox.globalThis = scoringSandbox;
scoringSandbox.RecommendationEngine = {};
vm.createContext(scoringSandbox);
vm.runInContext(read('src/modules/strategy-data-recommendations/preset-fit-scoring.js'), scoringSandbox, { filename: 'preset-fit-scoring.js' });
const Fit = scoringSandbox.RecommendationEngine;

{
    const ownCrossBad = { tags: ['own_open_play_crosses_bad'] };

    // Synthetic-strengths fixtures (a)-(e): fixture shape for FUTURE trait
    // schemas — production TRAITS carry no `strengths` key at all (covered by
    // the real-registry case (f) below).

    // (a) explicit cross trait still takes the aerial-cross conflict penalty
    const crossFit = Fit.scorePresetCrossFit(
        { strengths: ['aerial_crosses'], avoids: [], build: 'patient_progression' },
        ownCrossBad
    );
    assert.equal(crossFit.score, -3, 'F4: explicit cross strength keeps the -3 aerial-cross conflict penalty');
    assert.ok(crossFit.reasons.some(r => r.delta === -3), 'F4: penalty reason recorded');

    // (b) width-only trait is NOT penalized as an aerial-cross conflict
    const wideOnlyFit = Fit.scorePresetCrossFit(
        { strengths: ['wide_channels'], avoids: [], build: 'fixed_lineup_wide_channels' },
        ownCrossBad
    );
    assert.equal(wideOnlyFit.score, 0, 'F4: width-only traits no longer take the aerial-cross penalty (C323: ground crosses ≠ width)');

    // (c) mixed: wide + explicit cross still penalized
    const wideAndCross = Fit.scorePresetCrossFit(
        { strengths: ['wide_channels', 'crosses'], avoids: [], build: 'wide' },
        ownCrossBad
    );
    assert.equal(wideAndCross.score, -3, 'F4: explicit cross alongside width still penalized');

    // (d) avoid-bonus path unchanged: +2 for the explicit avoid, and the
    // avoid path must not also apply the aerial-cross penalty.
    const avoidFit = Fit.scorePresetCrossFit(
        { strengths: ['aerial_crosses'], avoids: ['own_crosses_bad'], build: 'patient_progression' },
        ownCrossBad
    );
    assert.equal(avoidFit.score, 2, 'F4: own_crosses_bad avoid-bonus unchanged (+2)');
    assert.ok(avoidFit.reasons.some(reason => reason.delta === 2), 'F4: avoid-bonus reason recorded');
    assert.ok(!avoidFit.reasons.some(reason => reason.delta === -3), 'F4: avoid-bonus path does not also apply the penalty');

    // (e) ranking impact through the real fusion scorer: a width-only preset
    // no longer loses to the -3 aerial-cross penalty under bad own crosses.
    const library = {
        getTraits(name) {
            return name === 'preset_cross'
                ? { strengths: ['crosses'], avoids: [], build: 'aerial_loading', tempo: 'medium', press: 'medium', risk: 'medium' }
                : { strengths: ['wide_channels'], avoids: [], build: 'fixed_lineup_wide_channels', tempo: 'medium', press: 'medium', risk: 'medium' };
        }
    };
    const rankSandbox = {
        console, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise,
        setTimeout: () => 0, clearTimeout: () => {}
    };
    rankSandbox.window = rankSandbox;
    rankSandbox.globalThis = rankSandbox;
    rankSandbox.RecommendationEngine = {};
    rankSandbox.TacticPresetLibrary = library;
    vm.createContext(rankSandbox);
    vm.runInContext(read('src/modules/strategy-data-recommendations/preset-fit-scoring.js'), rankSandbox, { filename: 'preset-fit-scoring.js' });
    const rankState = { tags: ['own_open_play_crosses_bad'], minute: 30, score: { state: 'draw', diff: 0 } };
    const crossRanked = rankSandbox.RecommendationEngine.scorePresetFit('preset_cross', rankState);
    const wideRanked = rankSandbox.RecommendationEngine.scorePresetFit('preset_wide', rankState);
    assert.equal(crossRanked.parts.cross.score, -3, 'F4: cross-trait preset fit score carries the -3 penalty');
    assert.ok(!wideRanked.reasons.some(reason => reason.delta === -3), 'F4: wide-only preset is not aerial-cross penalized');
    assert.ok(wideRanked.score > crossRanked.score, 'F4: ranking changes — wide-only preset now outranks cross-trait preset under bad own crosses');

    // (f) real-registry case: production TRAITS (active-preset-registry.js)
    // carry NO `strengths` key for any of the 13 presets, and the only `build`
    // containing 'wide' (Conte_WideChannels_v11) avoids 'own_crosses_bad' — so
    // the pre-#405 penalty branch was already unreachable in production. Pin
    // the real shapes: no preset takes the -3 penalty; Conte keeps the +2
    // avoid-bonus. (Review MAJOR-1: no production ranking change.)
    const registrySandbox = {
        console, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise,
        setTimeout: () => 0, clearTimeout: () => {},
        localStorage: { getItem: () => null },
        document: { readyState: 'complete', querySelector: () => null, defaultView: null }
    };
    registrySandbox.window = registrySandbox;
    registrySandbox.globalThis = registrySandbox;
    registrySandbox.window.SLFCurrentActionHintEngine = { schema: 'slf_rule_decision_v11_tactical_suite', run: () => ({}) };
    registrySandbox.RecommendationEngine = {
        getPresetLadder() { return []; },
        applyProgressionGuard(candidate) { return candidate; }
    };
    vm.createContext(registrySandbox);
    vm.runInContext(read('src/modules/tactics-presets/active-preset-registry.js'), registrySandbox, { filename: 'active-preset-registry.js' });
    const RealRegistry = registrySandbox.window.SLFActivePresetRegistry;
    assert.ok(RealRegistry?.traits, 'real registry exposes traits');
    const realTraitNames = Object.keys(RealRegistry.traits);
    assert.equal(realTraitNames.length, 13, 'real registry carries all 13 presets');
    assert.equal(
        realTraitNames.filter(name => 'strengths' in (RealRegistry.traits[name] || {})).length,
        0,
        'F4 fact: production TRAITS carry no strengths key for any preset'
    );
    for (const name of realTraitNames) {
        const fit = Fit.scorePresetCrossFit(RealRegistry.traits[name], ownCrossBad);
        assert.ok(fit.score >= 0, `F4: real traits ${name} take no aerial-cross penalty (score ${fit.score} >= 0)`);
        assert.ok(!fit.reasons.some(reason => reason.delta === -3), `F4: real traits ${name} produce no -3 penalty reason`);
    }
    const conteFit = Fit.scorePresetCrossFit(RealRegistry.traits.Conte_WideChannels_v11, ownCrossBad);
    assert.equal(conteFit.score, 2, 'F4: Conte avoid-bonus score is exactly +2 on real traits');
    assert.ok(
        RealRegistry.traits['Conte_WideChannels_v11'].avoids.includes('own_crosses_bad'),
        'F4: Conte avoids own_crosses_bad on real traits'
    );
    assert.ok(
        conteFit.reasons.some(reason => reason.delta === 2),
        'F4: Conte_WideChannels_v11 gets the +2 own_crosses_bad avoid-bonus on real traits'
    );
}

// --- F5: 19×5-minute segment model + legacy windows (C1, C234) -----------------
const timingSandbox = {
    console, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise,
    setTimeout: () => 0, clearTimeout: () => {},
    document: { readyState: 'complete', querySelector: () => null, body: { innerText: '' } },
    location: { search: '' }, URLSearchParams, URL
};
timingSandbox.window = timingSandbox;
timingSandbox.globalThis = timingSandbox;
vm.createContext(timingSandbox);
vm.runInContext(read('src/modules/match-reading/match-state-parser.js'), timingSandbox, { filename: 'match-state-parser.js' });
vm.runInContext('this.__slf405Timing = { MatchTimingModel, MatchStateParser };', timingSandbox, { filename: 'timing-bridge.js' });
const Timing = timingSandbox.window.__slf405Timing.MatchTimingModel;

{
    // Segment model constants (C1: 19 отрезков по 5 минут)
    assert.equal(Timing.SEGMENT_COUNT, 19, '19 segments in the 2026 generation model');
    assert.equal(Timing.SEGMENT_MINUTES, 5, 'segments are 5 official minutes');

    // Boundaries: segment N covers minutes (N-1)*5+1 .. N*5; segment 19 = 91-95 stoppage.
    assert.deepEqual(
        [1, 5, 6, 11, 45, 46, 85, 86, 90, 91, 95].map(m => {
            const s = Timing.getSegment(m);
            return [s.index, s.from, s.to];
        }),
        [
            [1, 1, 5], [1, 1, 5], [2, 6, 10], [3, 11, 15], [9, 41, 45], [10, 46, 50],
            [17, 81, 85], [18, 86, 90], [18, 86, 90], [19, 91, 95], [19, 91, 95]
        ],
        'segment boundaries: 19×5 minutes, segment 19 covers stoppage 91-95'
    );
    assert.equal(Timing.getSegment(97).index, 19, 'stoppage beyond 95 clamps to segment 19');
    assert.equal(Timing.getSegment(0).index, 0, 'unknown minute → segment 0');
    assert.equal(Timing.getSegment(null).index, 0, 'missing minute → segment 0');
    assert.equal(Timing.getSegmentIndex(12), 3, 'segment index helper: minute 12 → 3');
    assert.equal(Timing.getSegmentIndex(91), 19, 'segment index helper: stoppage 91 → 19');

    // Contiguity: 19 segments tile 1..95 without gaps.
    for (let index = 1; index <= 19; index++) {
        const segment = Timing.getSegment(index * 5);
        assert.equal(segment.index, index, `minute ${index * 5} → segment ${index}`);
        assert.equal(segment.to - segment.from + 1, 5, `segment ${index} spans 5 minutes`);
        if (index > 1) assert.equal(segment.from, Timing.getSegment((index - 1) * 5).to + 1, 'segments are contiguous');
    }

    // getTargetWindowAfterChange targets the NEXT 5-minute segment (C1: a
    // tactics change shifts the nearest segment), legacy fields unchanged.
    const target = Timing.getTargetWindowAfterChange(12);
    assert.equal(target.segmentIndex, 4, 'target segment after a change at minute 12 is segment 4');
    assert.equal(target.segmentFrom, 16, 'target segment starts at the next 5-minute boundary');
    assert.equal(target.segmentTo, 20, 'target segment ends at minute 20');
    assert.equal(target.segmentLabel, '16-20', 'target segment label');
    // Legacy analytical fields keep their pre-#405 values (telemetry compat):
    assert.equal(target.index, 2, 'legacy analytical window index unchanged (16-30 window)');
    assert.equal(target.label, '16-30', 'legacy analytical window label unchanged');
    assert.equal(target.generationMinutes, 15, 'legacy generationMinutes unchanged');

    // Legacy analytical windows intact (persisted telemetry compatibility).
    assert.equal(Timing.GENERATION_WINDOWS.length, 7, '7 analytical GENERATION_WINDOWS kept');
    assert.equal(Timing.getWindow(12).index, 1, 'getWindow(12) → analytical window 1');
    assert.equal(Timing.getWindow(12).label, '01-15', 'analytical window label unchanged');
    assert.equal(Timing.getWindow(80).index, 6, 'analytical window 76-84 unchanged');
    assert.equal(Timing.getWindow(88).isFinal, true, 'analytical window fields untouched (window 7 stays final)');
    assert.equal(Timing.getLegacyTenMinuteBucket(25), '21-30', 'legacy 10-minute bucket kept as-is');
    assert.equal(Timing.getLegacyTenMinuteBucket(5), '1-10', 'legacy 10-minute bucket start boundary unchanged');
}

// --- F6: generationWindowIndex fallback derives the analytical window ---------
const cahSandbox = {
    console, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise,
    setTimeout: () => 0, clearTimeout: () => {},
    document: { readyState: 'complete', querySelector: () => null, body: { innerText: '' } },
    location: { search: '' }, URLSearchParams
};
cahSandbox.window = cahSandbox;
cahSandbox.globalThis = cahSandbox;
vm.createContext(cahSandbox);
vm.runInContext(read('src/modules/match-reading/match-state-parser.js'), cahSandbox, { filename: 'match-state-parser.js' });
vm.runInContext(read('src/modules/strategy-data-recommendations/current-action-hint-engine.js'), cahSandbox, { filename: 'current-action-hint-engine.js' });
vm.runInContext(read('src/modules/strategy-data-recommendations/cah-value-utils.js'), cahSandbox, { filename: 'cah-value-utils.js' });
vm.runInContext(read('src/modules/strategy-data-recommendations/cah-runtime-context.js'), cahSandbox, { filename: 'cah-runtime-context.js' });
const Cah = cahSandbox.window.SLFCurrentActionHintEngine;

{
    // Fallback (no snapshot.generationWindow): analytical window index from the
    // model's own window boundaries — the SAME unit snapshot.generationWindow
    // .index carries and applyHysteresis/detectedPresetSinceWindow consume.
    assert.equal(
        Cah.MatchDecisionSignals.build(Cah, { minute: 12 }, {}, null).generationWindowIndex,
        1,
        'F6: fallback window index is window-space (minute 12 → analytical window 1, not a segment/bucket index)'
    );
    assert.equal(
        Cah.MatchDecisionSignals.build(Cah, { minute: 91 }, {}, null).generationWindowIndex,
        7,
        'F6: stoppage minute 91 clamps into the final analytical window 7'
    );
    // Snapshot value stays preferred (fallback only).
    assert.equal(
        Cah.MatchDecisionSignals.build(Cah, { minute: 12, generationWindow: { index: 2 } }, {}, null).generationWindowIndex,
        2,
        'F6: snapshot generationWindow.index preferred over the derived fallback'
    );
    // Unknown minute → explicit unknown (0), not a fabricated bucket.
    assert.equal(
        Cah.MatchDecisionSignals.build(Cah, {}, {}, null).generationWindowIndex,
        0,
        'F6: unknown minute → 0 (unknown), never a fabricated index'
    );
}

// --- F8: compact_counter_control trigger needs real deficit or heavy pressure ---
{
    // Stronger team (gap +100) under mild pressure (pressureRisk < 55) must NOT
    // collapse into compact_counter_control. The pre-fix `underPressure`-only
    // branch fired here; telemetry showed those phases underperforming on both
    // attack and defense (5/12 low-pressure fires, 2 with a stronger team).
    const mild = Cah.MatchDecisionSignals.build(Cah, {}, {
        minute: 30, scoreState: 'draw', myPower: 2000, oppPower: 1900,
        myXg: 0.1, oppXg: 0.6, myXT: 0, oppXT: 0,
        myShots: 0, oppShots: 0, myPressVector: 0, oppPressVector: 0
    }, null);
    assert.ok(mild.pressureRisk < 55, 'F8: fixture keeps pressureRisk below the 55 gate');
    assert.notEqual(mild.gameMode, 'compact_counter_control',
        'F8: stronger team + mild pressure must not go compact_counter_control');

    // Genuine strength deficit (gap < -40) still selects compact_counter_control.
    const weaker = Cah.MatchDecisionSignals.build(Cah, {}, {
        minute: 30, scoreState: 'draw', myPower: 1800, oppPower: 1900,
        myXg: 0.1, oppXg: 0.1, myXT: 0, oppXT: 0,
        myShots: 0, oppShots: 0
    }, null);
    assert.equal(weaker.gameMode, 'compact_counter_control',
        'F8: real strength deficit still selects compact_counter_control');

    // Heavy pressure (pressureRisk >= 55) still selects compact_counter_control.
    const heavy = Cah.MatchDecisionSignals.build(Cah, {}, {
        minute: 30, scoreState: 'draw', myPower: 2000, oppPower: 1900,
        myXg: 0.1, oppXg: 2.0, myXT: 0, oppXT: 0.5,
        myShots: 0, oppShots: 0
    }, null);
    assert.ok(heavy.pressureRisk >= 55, 'F8: fixture pushes pressureRisk above the 55 gate');
    assert.equal(heavy.gameMode, 'compact_counter_control',
        'F8: heavy pressure still selects compact_counter_control');
}

// --- F7: high-press ПИ-role note (C324, C379) ----------------------------------
const policySandbox = {
    console, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise,
    setTimeout: () => 0, clearTimeout: () => {},
    localStorage: { getItem: () => null },
    document: { readyState: 'complete', querySelector: () => null, defaultView: null }
};
policySandbox.window = policySandbox;
policySandbox.globalThis = policySandbox;
policySandbox.window.SLFCurrentActionHintEngine = { schema: 'slf_rule_decision_v11_tactical_suite', run: () => ({}) };
policySandbox.RecommendationEngine = {
    getPresetLadder() { return []; },
    applyProgressionGuard(candidate) { return candidate; }
};
vm.createContext(policySandbox);
vm.runInContext(read('src/core/config.js'), policySandbox, { filename: 'config.js' });
vm.runInContext('globalThis.__TEST_CONFIG = CONFIG;', policySandbox, { filename: 'config-bridge.js' });
vm.runInContext(read('src/modules/tactics-presets/active-preset-registry.js'), policySandbox, { filename: 'active-preset-registry.js' });
vm.runInContext(read('src/modules/tactics-presets/tactic-preset-direction-policy.js'), policySandbox, { filename: 'tactic-preset-direction-policy.js' });
const Registry = policySandbox.window.SLFActivePresetRegistry;
const Policy = policySandbox.window.SLFTacticDirectionPolicy;
const HintEngine = policySandbox.window.SLFCurrentActionHintEngine;
assert.ok(Registry && Policy, 'registry and direction policy installed');

const HIGH_PRESS_NOTE = 'Для высокого прессинга назначьте 1–3 ПИ; при паре CD роль ПИ у CD не работает (C324, C379)';

{
    // R1 tripwire: all 13×15 numeric vectors are pinned. Issue #491 softens
    // exactly three Mourinho controls; every other vector stays unchanged.
    const expectedVectors = {
        Emery_BalancedBase_v11: [2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 2, 2, 1, 2, []],
        Mourinho_CleanCounter_v11: [2, 2, 2, 2, 1, 3, 2, 2, 3, 2, 2, 2, 1, 2, []],
        Guardiola_PressEscape_v11: [2, 2, 2, 2, 2, 1, 1, 2, 3, 2, 1, 1, 1, 2, []],
        Arteta_SafePossession_v11: [2, 2, 2, 2, 2, 2, 1, 2, 3, 2, 2, 2, 1, 2, []],
        Guardiola_PressCooldown_v11: [1, 2, 2, 1, 1, 2, 2, 2, 2, 1, 1, 1, 1, 1, []],
        Guardiola_ControlledPush_v11: [2, 3, 2, 3, 2, 3, 2, 3, 4, 3, 3, 2, 1, 3, []],
        Guardiola_PositionalSiege_v11: [3, 3, 3, 4, 2, 2, 2, 3, 5, 4, 3, 3, 1, 3, []],
        Conte_WideChannels_v11: [2, 2, 3, 3, 3, 2, 2, 3, 4, 3, 3, 3, 1, 2, ['left', 'right']],
        Klopp_LateGegenpress_v11: [3, 3, 2, 4, 3, 3, 2, 3, 4, 3, 3, 3, 1, 3, []],
        Simeone_CompactLead_v11: [1, 2, 1, 2, 1, 2, 2, 2, 2, 2, 1, 2, 1, 1, []],
        Simeone_EmergencyBlock_v11: [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, []],
        Allegri_LeadOutlet_v11: [2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 1, 2, 1, 1, []],
        Flick_LeadPressHold_v12: [2, 2, 2, 3, 2, 1, 2, 2, 3, 2, 2, 2, 1, 2, []]
    };
    const keys = ['def_line', 'press_line', 'def_width', 'press_intense', 'build_type', 'build_temp', 'build_long', 'build_fast', 'style', 'pass_risk', 'dribble', 'cross', 'corner', 'shot', 'priority'];
    for (const [name, vector] of Object.entries(expectedVectors)) {
        keys.forEach((key, i) => {
            const actual = Registry.presets[name][key];
            const expected = Array.isArray(vector[i]) ? vector[i] : String(vector[i]);
            assert.deepEqual(
                Array.isArray(actual) ? [...actual].sort() : actual,
                Array.isArray(expected) ? [...expected].sort() : expected,
                `R1 tripwire: ${name}.${key} pinned`
            );
        });
    }

    // High-press presets per the registry (press_intense >= 3).
    const highPress = Registry.active.filter(name => Number(Registry.presets[name].press_intense) >= 3);
    assert.deepEqual(
        [...highPress].sort(),
        ['Conte_WideChannels_v11', 'Flick_LeadPressHold_v12', 'Guardiola_ControlledPush_v11', 'Guardiola_PositionalSiege_v11', 'Klopp_LateGegenpress_v11'].sort(),
        'exactly the five work-order presets carry press_intense >= 3'
    );

    // #491 ownership predicate: the seven own ids always win; foreign behavior
    // needs both the explicit marker and a resolved non-owner target.
    const ownTeamIds = [23698, 21473, 18280, 22962, 79252, 19703, 105995];
    assert.deepEqual(Object.values(policySandbox.__TEST_CONFIG.MY_TEAMS), ownTeamIds, 'the canonical seven own-team ids are unchanged');
    for (const id of ownTeamIds) {
        assert.equal(Registry.isProtectedOwnership({ matchOwnership: 'foreign', myTeam: id }), true,
            `own id ${id} stays protected despite a foreign marker`);
        assert.equal(Registry.isProtectedOwnership({ matchOwnership: 'foreign', myTeam: String(id) }), true,
            `string own id ${id} stays protected despite a foreign marker`);
    }
    assert.equal(Registry.isProtectedOwnership({ matchOwnership: 'foreign', myTeam: 4242 }), false,
        'explicit foreign marker plus numeric non-owner id is foreign');
    assert.equal(Registry.isProtectedOwnership({ matchOwnership: 'foreign', myTeam: '4242' }), false,
        'explicit foreign marker plus string non-owner id is foreign');
    for (const snapshot of [
        undefined, null, {}, { myTeam: 4242 }, { matchOwnership: 'own', myTeam: 4242 },
        { matchOwnership: 'foreign' }, { matchOwnership: 'foreign', myTeam: null },
        { matchOwnership: 'foreign', myTeam: '' }, { matchOwnership: 'foreign', myTeam: 0 },
        { matchOwnership: 'foreign', myTeam: -1 }, { matchOwnership: 'foreign', myTeam: NaN },
        { matchOwnership: 'foreign', myTeam: Infinity }, { matchOwnership: 'foreign', myTeam: 'not-an-id' },
        { matchOwnership: 'foreign', myTeam: {} }
    ]) {
        assert.equal(Registry.isProtectedOwnership(snapshot), true,
            `missing or contradictory identity fails protected: ${JSON.stringify(snapshot)}`);
    }
    const savedMyTeams = policySandbox.__TEST_CONFIG.MY_TEAMS;
    policySandbox.__TEST_CONFIG.MY_TEAMS = null;
    try {
        assert.equal(Registry.isProtectedOwnership({ matchOwnership: 'foreign', myTeam: 4242 }), true,
            'missing CONFIG.MY_TEAMS fails protected');
    } finally {
        policySandbox.__TEST_CONFIG.MY_TEAMS = savedMyTeams;
    }

    // The raw meta text is context-free; only useText adds the note, and only
    // for a high-press preset on a positively identified foreign target.
    const conteBaseUse = Registry.meta.Conte_WideChannels_v11.use;
    assert.ok(!conteBaseUse.includes(HIGH_PRESS_NOTE), 'raw META.use no longer carries the unconditional ПИ note');
    for (const snapshot of [
        undefined, {}, { myTeam: 23698 },
        { matchOwnership: 'foreign', myTeam: '23698' },
        { matchOwnership: 'foreign', myTeam: 0 }
    ]) {
        assert.equal(Registry.useText('Conte_WideChannels_v11', snapshot), conteBaseUse,
            `protected target gets base use text only: ${JSON.stringify(snapshot)}`);
    }
    const foreignSnapshot = { matchOwnership: 'foreign', myTeam: 4242 };
    assert.equal(Registry.useText('Conte_WideChannels_v11', foreignSnapshot), `${conteBaseUse}. ${HIGH_PRESS_NOTE}`,
        'explicit foreign high-press target gets the contextual ПИ note');
    assert.equal(Registry.useText('Emery_BalancedBase_v11', foreignSnapshot), Registry.meta.Emery_BalancedBase_v11.use,
        'foreign low-press target still gets no ПИ note');

    // No snapshot and own-team context yield NO note; selection is unchanged.
    const widthCtx = { centerClosed: true, wideQuality: true };
    const conteRun = HintEngine.run({}, widthCtx);
    assert.equal(conteRun.action.preset, 'Conte_WideChannels_v11', 'Conte selected for width_attack');
    assert.ok(!conteRun.action.reason.includes(HIGH_PRESS_NOTE), 'F7: no-snapshot recommendation has no ПИ note');
    const ownConteRun = HintEngine.run({ myTeam: 23698 }, widthCtx);
    assert.equal(ownConteRun.action.preset, 'Conte_WideChannels_v11', 'Conte still selected for an own-team target');
    assert.ok(!ownConteRun.action.reason.includes(HIGH_PRESS_NOTE), 'F7: own-team recommendation has no ПИ note');
    const foreignConteRun = HintEngine.run(foreignSnapshot, widthCtx);
    assert.equal(foreignConteRun.action.preset, 'Conte_WideChannels_v11', 'Conte still selected for a foreign target');
    assert.ok(foreignConteRun.action.reason.includes(HIGH_PRESS_NOTE), 'F7: explicit foreign recommendation carries the ПИ note');

    // The pressing lead option behaves the same way (Flick, lead_press_hold).
    const flickCtx = { scoreState: 'winning', minute: 70, opponentPressVector: 25, score: { state: 'winning', diff: 1 } };
    const flickRun = HintEngine.run({}, flickCtx);
    assert.equal(flickRun.action.preset, 'Flick_LeadPressHold_v12', 'Flick selected for lead_press_hold');
    assert.ok(!flickRun.action.reason.includes(HIGH_PRESS_NOTE), 'F7: no-snapshot Flick reason has no ПИ note');
    const foreignFlickRun = HintEngine.run(foreignSnapshot, flickCtx);
    assert.equal(foreignFlickRun.action.preset, 'Flick_LeadPressHold_v12', 'Flick still selected for a foreign target');
    assert.ok(foreignFlickRun.action.reason.includes(HIGH_PRESS_NOTE), 'F7: explicit foreign Flick reason carries the ПИ note');

    // …and NOT for a low-press recommendation (Emery, default_start).
    const emeryRun = HintEngine.run({}, {});
    assert.equal(emeryRun.action.preset, 'Emery_BalancedBase_v11', 'Emery selected for default_start');
    assert.ok(!emeryRun.action.reason.includes(HIGH_PRESS_NOTE), 'F7: no high-press note for press_intense < 3');
    // Note is NOT a veto: Conte remains eligible and selected.
    assert.equal(conteRun.action.decision, 'width_attack', 'F7: note did not change the decision/situation');
    assert.ok(!conteRun.vetoedPresets?.Conte_WideChannels_v11, 'F7: note is not a hard veto');
}

console.log('tests/test-tactics-2026-semantics.mjs: all assertions passed');
