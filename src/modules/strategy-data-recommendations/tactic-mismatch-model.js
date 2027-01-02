// Tactic Mismatch Model (issue #523, CO1)
// ============================================================
// Pure classifier for the live «Подсказка» tactic-mismatch rule. Given the
// fresh snapshot (current tactic), the classified state, the guarded rule
// decision and the merged final tactic, it decides whether the tactic the
// user is actually playing contradicts the situation badly enough to warn:
//   - passive_opening:    passive buildup+attack in the opening window at
//                         equal (or slight-advantage) strength, 0:0-ish draw;
//   - passive_chasing:    losing while still playing passive buildup+attack,
//                         and the guarded target is materially more progressive;
//   - reckless_protection: winning late (>=70') with a reckless style/pass_risk
//                         while the guarded target is protective.
// The result is attached as ruleDecision.tacticMismatch by re-plan-engine;
// nothing is applied automatically (CO2 renders the hint + apply button).
// This module is pure: no DOM, no engine calls, no mutation of its inputs.

(function tacticMismatchModel() {
    'use strict';

    const SCHEMA = 'slf_tactic_mismatch_v1';

    // The 14 tactic controls (same order as TACTIC_CONTROL_KEYS /
    // NativeTemplateMapping.CONTROL_KEYS; duplicated locally so this pure
    // module has no load-time dependency on config.js).
    const CONTROL_KEYS = [
        'def_line', 'press_line', 'def_width', 'press_intense',
        'build_type', 'build_temp', 'build_long', 'build_fast',
        'style', 'pass_risk', 'dribble', 'cross', 'corner', 'shot'
    ];

    // Control domains, mirroring NativeTemplateMapping.CONTROL_DOMAINS.
    // Used only as a fallback when the bridge is not loaded in this context;
    // when the bridge is present its verdict is authoritative.
    const CONTROL_DOMAINS = {
        def_line: [1, 3], press_line: [1, 3], def_width: [1, 3], press_intense: [1, 5],
        build_type: [1, 3], build_temp: [1, 3], build_long: [1, 3], build_fast: [1, 3],
        style: [1, 5], pass_risk: [1, 5], dribble: [1, 5], cross: [1, 3],
        corner: [1, 2], shot: [1, 3]
    };

    const PROGRESS_KEYS = ['pass_risk', 'dribble', 'cross', 'shot', 'build_temp', 'build_fast', 'build_long', 'style'];
    const ATTACK_KEYS = ['pass_risk', 'dribble', 'cross', 'shot'];
    const LEGACY_SCENARIO_IDS = ['s1', 's2', 's3', 's4', 's5', 's6'];

    function finiteNumber(value) {
        const n = Number(value);
        return Number.isFinite(n) ? n : NaN;
    }

    function str(value) {
        return value === undefined || value === null ? null : String(value);
    }

    // --- predicates over a 14-key vector (string ordinals) -----------------

    function passiveBuildup(vector) {
        if (!vector || typeof vector !== 'object') return false;
        return str(vector.build_temp) === '1' && str(vector.build_long) === '1' && str(vector.build_fast) === '1';
    }

    function passiveAttack(vector) {
        if (!vector || typeof vector !== 'object') return false;
        return finiteNumber(vector.pass_risk) <= 2
            && str(vector.dribble) === '1'
            && (str(vector.cross) === '1' || str(vector.shot) === '1');
    }

    function passiveOpening(vector) {
        if (!vector || typeof vector !== 'object') return false;
        return passiveBuildup(vector) && passiveAttack(vector) && finiteNumber(vector.style) <= 3;
    }

    // --- vector normalization / validation ---------------------------------

    // Normalize a raw vector to the 14 string ordinals + priority array.
    // Returns null when any of the 14 controls is missing. `hasPriority`
    // records whether a priority array was actually present (a missing
    // priority is normalized to [] for validation but must not by itself
    // count as a changed control).
    function normalizeVector(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        const out = {};
        for (const key of CONTROL_KEYS) {
            const value = str(raw[key]);
            if (value === null || value === '') return null;
            out[key] = value;
        }
        const hasPriority = Array.isArray(raw.priority);
        out.priority = hasPriority ? raw.priority.map(String) : [];
        return { vector: out, hasPriority };
    }

    function resolveMapping() {
        try {
            if (typeof NativeTemplateMapping !== 'undefined' && NativeTemplateMapping
                && typeof NativeTemplateMapping.pluginVectorToSiteData === 'function') {
                return NativeTemplateMapping;
            }
        } catch (_) { /* fall through to window/globalThis */ }
        try {
            if (typeof window !== 'undefined' && window && window.NativeTemplateMapping
                && typeof window.NativeTemplateMapping.pluginVectorToSiteData === 'function') {
                return window.NativeTemplateMapping;
            }
        } catch (_) { /* fall through */ }
        try {
            if (typeof globalThis !== 'undefined' && globalThis.NativeTemplateMapping
                && typeof globalThis.NativeTemplateMapping.pluginVectorToSiteData === 'function') {
                return globalThis.NativeTemplateMapping;
            }
        } catch (_) { /* no bridge in this context */ }
        return null;
    }

    // Strict completeness+domain validation via the canonical bridge
    // (pluginVectorToSiteData requires every control and a priority array).
    // When the bridge is absent from the context, the identical local domain
    // check is used so the classifier stays pure and fail-closed.
    function isValidVector(vector) {
        if (!vector || typeof vector !== 'object') return false;
        const mapping = resolveMapping();
        if (mapping) {
            try {
                return mapping.pluginVectorToSiteData(vector).ok === true;
            } catch (_) {
                return false;
            }
        }
        if (!Array.isArray(vector.priority)) return false;
        const seen = Object.create(null);
        for (const member of vector.priority) {
            if (!['left', 'center', 'right'].includes(member) || seen[member]) return false;
            seen[member] = true;
        }
        for (const key of CONTROL_KEYS) {
            const value = finiteNumber(vector[key]);
            const [min, max] = CONTROL_DOMAINS[key];
            if (!Number.isInteger(value) || value < min || value > max) return false;
        }
        return true;
    }

    function currentVectorOf(snapshot, currentVector) {
        const raw = currentVector !== undefined && currentVector !== null
            ? currentVector
            : (snapshot && typeof snapshot === 'object' ? snapshot.currentTactic : null);
        return normalizeVector(raw);
    }

    function scoreStateOf(state) {
        if (!state || typeof state !== 'object') return 'unknown';
        return state.score?.state || state.scoreState || 'unknown';
    }

    function scoreLineOf(state) {
        const score = state && typeof state === 'object' ? state.score : null;
        if (score && Number.isFinite(Number(score.myGoals)) && Number.isFinite(Number(score.oppGoals))) {
            return `${Number(score.myGoals)}:${Number(score.oppGoals)}`;
        }
        return null;
    }

    function strengthModeOf(state) {
        const ctx = state && typeof state === 'object' ? state.strengthContext : null;
        if (!ctx || ctx.known !== true) return 'unknown';
        return ['equal', 'advantage', 'disadvantage'].includes(ctx.mode) ? ctx.mode : 'unknown';
    }

    function isOwnedLive(snapshot) {
        return !!snapshot && typeof snapshot === 'object'
            && snapshot.matchOwnership !== 'foreign'
            && snapshot.status !== 'finished';
    }

    // --- opening eligibility ------------------------------------------------

    // True only for a passive opening on an owned live snapshot: draw,
    // minute 10–14 inclusive, known strength equal or slight advantage, and
    // the current tactic satisfying PASSIVE_OPENING.
    function openingEligibility(snapshot, state) {
        if (!isOwnedLive(snapshot)) return false;
        if (!state || typeof state !== 'object') return false;
        if (scoreStateOf(state) !== 'draw') return false;
        const minute = finiteNumber(state.minute);
        if (!Number.isFinite(minute) || minute < 10 || minute > 14) return false;
        const ctx = state.strengthContext;
        if (!ctx || ctx.known !== true) return false;
        const strengthOk = ctx.mode === 'equal'
            || (ctx.mode === 'advantage' && ctx.bucket === 'slight_advantage');
        if (!strengthOk) return false;
        const current = currentVectorOf(snapshot, undefined);
        if (!current) return false;
        return passiveOpening(current.vector);
    }

    // The ONLY flag that may skip the numeric-gap classification fallback in
    // tactic-preset-direction-policy: equal strength (never slight advantage)
    // plus full opening eligibility.
    function equalGapException(snapshot, state) {
        return openingEligibility(snapshot, state)
            && !!state && typeof state === 'object'
            && state.strengthContext?.mode === 'equal';
    }

    // --- legacy etalon scenario detection -----------------------------------
    // computeEtalon (dave56-etalon-layer) exposes active scenarios as
    // etalon.scenarios=[{id:'s1'..'s6'}], etalon.situationIds.scenarios and
    // etalon.ids (defense/buildup ids + scenario ids). The merge layer mirrors
    // them as finalTactic.etalonIds and finalTactic.strong.scenario (first
    // scenario id). Any of these signals means a legacy scenario is active.
    function hasLegacyEtalonScenario(ruleDecision, finalTactic) {
        const etalon = ruleDecision && typeof ruleDecision === 'object' ? ruleDecision.etalon : null;
        const scenarioLists = [
            Array.isArray(etalon?.scenarios) ? etalon.scenarios.map(item => item && (item.id || item.slug)) : [],
            Array.isArray(etalon?.situationIds?.scenarios) ? etalon.situationIds.scenarios : [],
            Array.isArray(etalon?.ids) ? etalon.ids : [],
            Array.isArray(finalTactic?.etalonIds) ? finalTactic.etalonIds : []
        ];
        for (const list of scenarioLists) {
            for (const id of list) {
                if (LEGACY_SCENARIO_IDS.includes(String(id || ''))) return true;
            }
        }
        const strongScenario = finalTactic?.strong?.scenario;
        if (strongScenario && LEGACY_SCENARIO_IDS.includes(String(strongScenario))) return true;
        return false;
    }

    // --- mismatch computation ------------------------------------------------

    function progressOf(vector) {
        let sum = 0;
        for (const key of PROGRESS_KEYS) sum += finiteNumber(vector[key]);
        return sum;
    }

    function changedControlsOf(current, target) {
        const changed = [];
        for (const key of CONTROL_KEYS) {
            if (String(current[key]) !== String(target[key])) changed.push(key);
        }
        const norm = value => (Array.isArray(value) ? value : []).map(String).slice().sort().join(',');
        if (norm(current.priority) !== norm(target.priority)) changed.push('priority');
        return changed;
    }

    function situationOf(ruleDecision, situation) {
        if (situation) return String(situation);
        const rd = ruleDecision && typeof ruleDecision === 'object' ? ruleDecision : null;
        return rd?.classifiedSituation || rd?.situationKey || rd?.action?.decision || null;
    }

    function buildMessage(reason, facts) {
        const { scoreLine, minute, strengthMode } = facts;
        const scoreText = scoreLine ? `, ${scoreLine}` : '';
        if (reason === 'passive_opening') {
            const lead = strengthMode === 'advantage'
                ? `Вы немного сильнее${scoreText}, ${minute}-я минута.`
                : `Силы примерно равны${scoreText}, ${minute}-я минута.`;
            return `${lead} Сейчас низкий темп и почти нет обострения — перейдите к сбалансированному построению и средней остроте передач.`;
        }
        if (reason === 'passive_chasing') {
            const lead = scoreLine ? `Проигрываем ${scoreLine} на ${minute}-й минуте` : `Идёт погоня на ${minute}-й минуте`;
            return `${lead}, а тактика по-прежнему пассивная — перейдите к более активному построению и остроте передач.`;
        }
        // reckless_protection
        const lead = scoreLine ? `Ведёте ${scoreLine} на ${minute}-й минуте` : `Ведёте счёт на ${minute}-й минуте`;
        return `${lead}, а тактика слишком рискованная — перейдите к более осторожному построению и снижению остроты передач.`;
    }

    // computeTacticMismatch({ snapshot, state, ruleDecision, finalTactic,
    //                         situation, currentVector }) -> null | object
    // Pure: reads only its arguments (plus the optional bridge validator).
    function computeTacticMismatch(input) {
        const args = input && typeof input === 'object' ? input : {};
        const { snapshot, state, ruleDecision, finalTactic } = args;

        if (!isOwnedLive(snapshot)) return null;
        if (!state || typeof state !== 'object') return null;
        if (!finalTactic || typeof finalTactic !== 'object') return null;
        if (finalTactic.schema !== 'slf_final_tactic_v1') return null;
        if (!finalTactic.presetId || typeof finalTactic.presetId !== 'string') return null;
        // Guard result must be valid (not hold): a present ruleDecision whose
        // action preset is null is a hold_current and never warns.
        if (ruleDecision && typeof ruleDecision === 'object' && ruleDecision.action
            && (ruleDecision.action.preset === null || ruleDecision.action.preset === undefined)) {
            return null;
        }

        const targetNorm = normalizeVector(finalTactic.vector);
        if (!targetNorm || !targetNorm.hasPriority) return null;
        const targetVector = targetNorm.vector;
        if (!isValidVector(targetVector)) return null;

        const currentNorm = currentVectorOf(snapshot, args.currentVector);
        if (!currentNorm) return null;
        const currentVector = currentNorm.vector;
        if (!isValidVector(currentVector)) return null;

        const changedControls = changedControlsOf(currentVector, targetVector);
        if (!changedControls.length) return null;

        const scoreState = scoreStateOf(state);
        const minute = finiteNumber(state.minute);
        const situation = situationOf(ruleDecision, args.situation);
        const strengthMode = strengthModeOf(state);

        let reason = null;

        if (openingEligibility(snapshot, state)
            && passiveOpening(currentVector)
            && situation === 'default_start'
            && !(ruleDecision && typeof ruleDecision === 'object' && ruleDecision.canon != null)
            && !(finalTactic.canon != null)
            && !hasLegacyEtalonScenario(ruleDecision, finalTactic)) {
            reason = 'passive_opening';
        } else if (scoreState === 'losing'
            && ['controlled_chase', 'late_high_pressure', 'positional_siege'].includes(situation)
            && passiveAttack(currentVector)
            && passiveBuildup(currentVector)
            && progressOf(targetVector) >= progressOf(currentVector) + 3
            && ATTACK_KEYS.every(key => finiteNumber(targetVector[key]) >= finiteNumber(currentVector[key]))) {
            reason = 'passive_chasing';
        } else if (scoreState === 'winning'
            && Number.isFinite(minute) && minute >= 70
            && finiteNumber(currentVector.style) >= 4
            && finiteNumber(currentVector.pass_risk) >= 4
            && ['protect_lead', 'protect_lead_with_outlet', 'emergency_lock', 'lead_press_hold'].includes(situation)
            && (finiteNumber(targetVector.style) < finiteNumber(currentVector.style)
                || finiteNumber(targetVector.pass_risk) < finiteNumber(currentVector.pass_risk))
            && (finiteNumber(targetVector.style) <= 3 || finiteNumber(targetVector.pass_risk) <= 3)) {
            reason = 'reckless_protection';
        }

        if (!reason) return null;

        return {
            schema: SCHEMA,
            reason,
            strengthMode,
            minute: Number.isFinite(minute) ? minute : null,
            scoreState,
            targetPresetId: finalTactic.presetId,
            targetVector,
            changedControls,
            message: buildMessage(reason, {
                scoreLine: scoreLineOf(state),
                minute: Number.isFinite(minute) ? minute : '?',
                strengthMode
            })
        };
    }

    const api = {
        schema: SCHEMA,
        CONTROL_KEYS: CONTROL_KEYS.slice(),
        passiveOpening,
        isPassiveOpening: passiveOpening,
        passiveBuildup,
        isPassiveBuildup: passiveBuildup,
        passiveAttack,
        isPassiveAttack: passiveAttack,
        openingEligibility,
        equalGapException,
        computeTacticMismatch,
        normalizeVector,
        isValidVector,
        hasLegacyEtalonScenario
    };

    if (typeof window !== 'undefined' && window) {
        window.SLFTacticMismatchModel = api;
    }
})();
