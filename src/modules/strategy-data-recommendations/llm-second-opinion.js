// LLM Second Opinion (specs/434-llm-tactical-advisor, phase F1)
// ============================================================
// Advisory-only layer: sends the current rules-decision context to the VPS
// /api/advisor endpoint and renders the validated LLM answer next to the
// rules hint. The rules engine stays the primary decider; this module NEVER
// applies tactics, never mutates engine or registry state, and degrades to
// a muted inline message on any failure.

const LLMSecondOpinion = {
    ENDPOINT_COLLECTION: 'advisor',
    REQUEST_TIMEOUT_MS: 60000,
    MAX_HINTS: 20,
    MAX_HINT_CHARS: 300,
    MAX_CATALOG_ENTRIES: 40,
    // #465: the 14 slider controls + priority read from getCurrentTactic()
    // and sent as the current vector so the advisor can propose fine-grained
    // «adjust» changes. Mirrors the server control names.
    CONTROL_KEYS: [
        'def_line', 'press_line', 'def_width', 'press_intense',
        'build_type', 'build_temp', 'build_long', 'build_fast',
        'style', 'pass_risk', 'dribble', 'cross', 'corner', 'shot'
    ],
    PRIORITY_DIRECTIONS: ['left', 'center', 'right'],
    // Phase 1 (#459): optional per-match dialogue. Mirrors the server caps.
    MAX_DIALOG_TURNS: 20,
    MAX_DIALOG_TURN_CHARS: 500,
    // #461: partial-data mode. On an early match the rules engine has no
    // decision yet; the payload then says so honestly instead of refusing.
    PARTIAL_DATA_NOTE: 'Правила не дали решения на текущих данных матча',

    // Compact whitelist of decision-context signals sent to the advisor.
    // Everything else in the moment context stays local (payload budget).
    SIGNAL_KEYS: [
        'minute', 'scoreState', 'scoreDiff', 'strengthGap', 'pressureRisk',
        'attackNeed', 'controlNeed', 'preservationNeed', 'pressingOpportunity',
        'pressingCost', 'strengthAdvantage', 'defensiveStability',
        'pressingResponse', 'widthOpportunity', 'gameMode', 'underPressure',
        'attackingMomentum', 'transitionThreat', 'centerClosed', 'wideQuality',
        'myXg', 'oppXg', 'myXT', 'oppXT', 'myShots', 'oppShots', 'myBad',
        'oppBad', 'myPower', 'oppPower', 'myPowerDropPct', 'oppPowerDropPct',
        'myPressVector', 'oppPressVector', 'ownRedCard', 'opponentRedCard'
    ],

    escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    },

    // Client-side cleaning for the dialogue: only {role: user|assistant,
    // text: string} turns survive, text is trimmed/capped, ts is kept only
    // when numeric, and the list is capped at MAX_DIALOG_TURNS.
    cleanDialog(dialog) {
        if (!Array.isArray(dialog)) return [];
        return dialog
            .map(turn => {
                if (!turn || typeof turn !== 'object') return null;
                const role = turn.role === 'user' || turn.role === 'assistant' ? turn.role : '';
                const text = typeof turn.text === 'string'
                    ? turn.text.trim().slice(0, this.MAX_DIALOG_TURN_CHARS)
                    : '';
                if (!role || !text) return null;
                const cleaned = { role, text };
                if (typeof turn.ts === 'number' && Number.isFinite(turn.ts)) cleaned.ts = turn.ts;
                return cleaned;
            })
            .filter(Boolean)
            .slice(0, this.MAX_DIALOG_TURNS);
    },

    // #465: client-side cleaning for the current slider vector. Only known
    // control keys with non-empty string values survive; priority keeps a
    // de-duplicated subset of left/center/right. Anything else is dropped and
    // an empty vector is omitted entirely (the server handles absence).
    cleanCurrentControls(currentControls) {
        if (!currentControls || typeof currentControls !== 'object' || Array.isArray(currentControls)) return null;
        const cleaned = {};
        for (const key of this.CONTROL_KEYS) {
            const value = currentControls[key];
            if (typeof value === 'string' && value.trim()) cleaned[key] = value.trim();
        }
        const priority = Array.isArray(currentControls.priority)
            ? currentControls.priority.filter((direction, index, list) =>
                this.PRIORITY_DIRECTIONS.includes(direction) && list.indexOf(direction) === index)
            : [];
        if (priority.length) cleaned.priority = priority;
        return Object.keys(cleaned).length ? cleaned : null;
    },

    // #477: canon manual channel. The decision comes from the local matcher
    // (finalTactic.canon); it is sent to the advisor as its own structured
    // field and is NEVER mixed into developerHints (page coach hints keep
    // their full 20-line budget).
    canonDecisionFrom(ruleDecision) {
        const canon = ruleDecision && ruleDecision.finalTactic ? ruleDecision.finalTactic.canon : null;
        if (!canon || typeof canon !== 'object' || canon.schema !== 'slf_canon_decision_v1') return null;
        if (typeof canon.status !== 'string') return null;
        return canon;
    },

    // #518: attack-block hint canon (wiki id=258). Advisory only — sent as
    // its own optional sibling field, never mixed into canonReference.
    attackCanonDecisionFrom(ruleDecision) {
        const direct = ruleDecision && ruleDecision.attackCanon ? ruleDecision.attackCanon : null;
        const nested = ruleDecision && ruleDecision.finalTactic
            ? ruleDecision.finalTactic.attackCanon : null;
        const decision = direct || nested || null;
        if (!decision || typeof decision !== 'object' || decision.schema !== 'slf_attack_canon_decision_v1') return null;
        if (decision.status !== 'matched' && decision.status !== 'ambiguous') return null;
        return decision;
    },

    // #523: bounded tactic-mismatch context from ruleDecision.tacticMismatch
    // (CO1 classifier). Only the five bounded fields travel — never the
    // message or paths. Anything partial/invalid yields null and the payload
    // key is omitted entirely (legacy payload stays byte-identical).
    cleanTacticMismatch(mismatch) {
        if (!mismatch || typeof mismatch !== 'object' || Array.isArray(mismatch)) return null;
        if (mismatch.schema !== 'slf_tactic_mismatch_v1') return null;
        if (!['passive_opening', 'passive_chasing', 'reckless_protection'].includes(mismatch.reason)) return null;
        if (!['equal', 'advantage', 'disadvantage', 'unknown'].includes(mismatch.strengthMode)) return null;
        if (typeof mismatch.targetPresetId !== 'string' || !mismatch.targetPresetId.trim()
            || mismatch.targetPresetId.length > 100) return null;
        const rawVector = mismatch.targetVector;
        if (!rawVector || typeof rawVector !== 'object' || Array.isArray(rawVector)) return null;
        const targetVector = {};
        for (const key of this.CONTROL_KEYS) {
            const value = rawVector[key];
            const text = typeof value === 'string' ? value.trim() : '';
            if (!/^\d{1,2}$/.test(text)) return null;
            const [low, high] = this.CONTROL_DOMAINS[key];
            if (Number(text) < low || Number(text) > high) return null;
            targetVector[key] = text;
        }
        if (!Array.isArray(rawVector.priority)) return null;
        const priority = [];
        for (const direction of rawVector.priority) {
            if (!this.PRIORITY_DIRECTIONS.includes(direction) || priority.includes(direction)) return null;
            priority.push(direction);
        }
        targetVector.priority = priority;
        const changed = mismatch.changedControls;
        if (!Array.isArray(changed) || !changed.length || changed.length > 15) return null;
        const allowed = new Set([...this.CONTROL_KEYS, 'priority']);
        const seen = new Set();
        for (const key of changed) {
            if (typeof key !== 'string' || !allowed.has(key) || seen.has(key)) return null;
            seen.add(key);
        }
        return {
            reason: mismatch.reason,
            strengthMode: mismatch.strengthMode,
            targetPresetId: mismatch.targetPresetId,
            targetVector,
            changedControls: changed.slice()
        };
    },

    buildAttackCanonReference(decision) {
        if (!decision) return null;
        const reference = {
            version: typeof decision.version === 'string' ? decision.version : null,
            status: decision.status,
            id: decision.id == null ? null : decision.id,
            situationText: typeof decision.situationText === 'string' ? decision.situationText : null,
            settingText: decision.settingText && typeof decision.settingText === 'object'
                ? Object.assign({}, decision.settingText) : null,
            vector: decision.vector && typeof decision.vector === 'object'
                ? Object.assign({}, decision.vector) : null,
            candidates: Array.isArray(decision.candidates) ? decision.candidates
                .filter(item => item && typeof item === 'object' && item.id != null)
                .slice(0, 5)
                .map(item => ({
                    id: item.id,
                    situationText: typeof item.situationText === 'string' ? item.situationText : null
                })) : [],
            evidence: Array.isArray(decision.evidence)
                ? decision.evidence.filter(item => typeof item === 'string').slice(0, 20) : [],
            missingInputs: Array.isArray(decision.missingInputs)
                ? decision.missingInputs.filter(item => typeof item === 'string').slice(0, 10) : []
        };
        // Trim empty arrays/objects and nulls to the minimal shape; version
        // and status always ride along.
        for (const key of Object.keys(reference)) {
            if (key === 'version' || key === 'status') continue;
            const value = reference[key];
            if (value === null || (Array.isArray(value) && !value.length)
                || (value && typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length)) {
                delete reference[key];
            }
        }
        return reference;
    },

    buildCanonReference(canon) {
        if (!canon) return null;
        const vector = canon.vector && typeof canon.vector === 'object' ? canon.vector : null;
        // #477 P1-5: the bounded alternatives travel in the reference channel so
        // the advisor can weigh them without receiving the full 12-row catalog.
        // The matched row + candidates + legend are the decision; the catalog
        // itself stays out of the prompt.
        const candidates = Array.isArray(canon.candidates) ? canon.candidates
            .filter(item => item && typeof item === 'object' && item.id != null)
            .slice(0, 12)
            .map(item => ({
                id: Number(item.id),
                variant: item.variant == null ? null : String(item.variant),
                situationText: typeof item.situationText === 'string'
                    ? item.situationText.slice(0, 200)
                    : null
            })) : [];
        const evidence = Array.isArray(canon.evidence) ? canon.evidence.filter(item => typeof item === 'string').slice(0, 20) : [];
        // #510: the canon is advisory context only. The reference carries the
        // matcher's factual decision (row, vector, legend, evidence, bounded
        // alternatives); eligibility/prohibition notes are not injected here.
        return {
            version: typeof canon.version === 'string' ? canon.version : null,
            title: 'Шпаргалка: построение атаки',
            status: canon.status,
            matchedId: canon.id == null ? null : canon.id,
            variant: canon.variant == null ? null : canon.variant,
            situationText: typeof canon.situationText === 'string' ? canon.situationText : null,
            vector: vector ? Object.assign({}, vector) : null,
            legend: Array.isArray(canon.legend) ? canon.legend.filter(line => typeof line === 'string').slice(0, 8) : [],
            evidence: evidence.slice(0, 20),
            missingInputs: Array.isArray(canon.missingInputs) ? canon.missingInputs.filter(item => typeof item === 'string').slice(0, 10) : [],
            additions: Array.isArray(canon.additions) ? canon.additions.slice(0, 5) : [],
            candidates,
            // #477 R9: the club's dated own-league starting baseline travels
            // with the decision so the advisor can present it as a baseline,
            // never as a live-opponent observation.
            leagueStart: canon.leagueStart && typeof canon.leagueStart === 'object'
                ? Object.assign({}, canon.leagueStart)
                : null
        };
    },

    // Client-boundary structural validation for «adjust» (#510). Independent
    // of any canon decision: 1..3 changes, known sliders, no duplicates,
    // in-domain decimal string values. A mixed proposal is rejected whole
    // (never apply the valid half of an invalid answer).
    CONTROL_DOMAINS: {
        def_line: [1, 3], press_line: [1, 3], def_width: [1, 3], press_intense: [1, 5],
        build_type: [1, 3], build_temp: [1, 3], build_long: [1, 3], build_fast: [1, 3],
        style: [1, 5], pass_risk: [1, 5], dribble: [1, 5], cross: [1, 3], corner: [1, 2], shot: [1, 3]
    },

    validateAdjustChanges(changes) {
        if (!Array.isArray(changes) || !changes.length) return { ok: false, reason: 'пустой список изменений' };
        if (changes.length > 3) return { ok: false, reason: 'больше 3 изменений за раз' };
        const seen = new Set();
        for (const change of changes) {
            if (!change || typeof change !== 'object') return { ok: false, reason: 'изменение не объект' };
            const control = change.control;
            const value = change.value;
            if (typeof control !== 'string' || !Object.prototype.hasOwnProperty.call(this.CONTROL_DOMAINS, control)) {
                return { ok: false, reason: `неизвестный ползунок ${String(control)}` };
            }
            if (seen.has(control)) return { ok: false, reason: `ползунок ${control} повторяется` };
            seen.add(control);
            const text = typeof value === 'string' ? value.trim() : '';
            if (!/^\d{1,2}$/.test(text)) return { ok: false, reason: `значение ${control} вне диапазона` };
            const [low, high] = this.CONTROL_DOMAINS[control];
            if (Number(text) < low || Number(text) > high) return { ok: false, reason: `значение ${control} вне диапазона` };
        }
        return { ok: true, changes };
    },

    // #510: the catalog of the request that produced the answer. options.payload
    // is the originating request when the caller has it; otherwise the last
    // built payload (the apply button only exists for the newest answer).
    // Falls back to the active registry so an isolated click still checks
    // against a real catalog.
    resolveCatalogIds(options = {}) {
        const payload = options && options.payload;
        if (payload && Array.isArray(payload.presetCatalog)) {
            return new Set(payload.presetCatalog.map(entry => entry && entry.id).filter(Boolean));
        }
        if (this.__lastCatalogIds) return this.__lastCatalogIds;
        const registry = this.resolveRegistry(options);
        const active = registry && Array.isArray(registry.active) ? registry.active : null;
        return active ? new Set(active) : null;
    },

    resolveRegistry(options = {}) {
        return (options && options.registry)
            || this.__lastRegistry
            || (typeof window !== 'undefined' && window.SLFActivePresetRegistry ? window.SLFActivePresetRegistry : null)
            || (typeof SLFActivePresetRegistry !== 'undefined' ? SLFActivePresetRegistry : null);
    },

    // Client-boundary structural validation for «switch» (#510). The preset
    // must be a member of the originating request's catalog AND available in
    // the active registry. Canon agreement is not checked: canon is advice.
    validateSwitchPreset(preset, options = {}) {
        if (typeof preset !== 'string' || !preset) return { ok: false, reason: 'нет данных о пресете' };
        const registry = this.resolveRegistry(options);
        if (!registry) return { ok: false, reason: 'нет данных о пресетах' };
        const catalogIds = this.resolveCatalogIds(options);
        if (!catalogIds) return { ok: false, reason: 'нет данных о каталоге запроса' };
        if (!catalogIds.has(preset)) return { ok: false, reason: 'пресет отсутствует в каталоге запроса' };
        const active = Array.isArray(registry.active) ? registry.active : [];
        if (!active.includes(preset)) return { ok: false, reason: 'пресет недоступен в активном реестре' };
        return { ok: true };
    },

    // Fail-closed on "nothing to advise with": no registry or an empty catalog
    // still yields null (partial mode additionally needs the snapshot). #461: a
    // missing rules decision (early match, phase collect) no longer refuses the
    // request — it becomes an explicitly marked partial payload.
    buildPayload({ snapshot, ruleDecision, registry, dialog, currentControls }) {
        if (!registry || typeof registry !== 'object') return null;
        const active = Array.isArray(registry.active) ? registry.active : [];
        if (!active.length) return null;
        const partial = !ruleDecision || typeof ruleDecision !== 'object';
        // #461: only partial mode requires the snapshot's own situation to be
        // meaningful; full mode keeps the pre-existing contract untouched.
        if (partial && (!snapshot || typeof snapshot !== 'object')) return null;
        const decision = partial ? null : ruleDecision;

        const catalog = active.slice(0, this.MAX_CATALOG_ENTRIES).map(id => {
            const meta = (registry.meta && registry.meta[id]) || {};
            // #491: one contextual accessor — base use text by default; the
            // high-press ПИ note only for a positively identified foreign
            // target. Falls back to the raw meta.use for registries without it.
            const useText = typeof registry.useText === 'function'
                ? registry.useText(id, snapshot)
                : (typeof meta.use === 'string' ? meta.use : '');
            return {
                id,
                label: (registry.labels && registry.labels[id]) || id,
                idea: typeof meta.idea === 'string' ? meta.idea : '',
                use: typeof useText === 'string' ? useText : '',
                risk: typeof meta.risk === 'string' ? meta.risk : ''
            };
        }).filter(entry => entry.id);

        // The decision's moment context is the only signal source; in partial
        // mode there is none, and the situation (score/minute) still rides in
        // the top-level fields below.
        const context = partial ? {} : ((decision.moment && decision.moment.context) || {});
        const signals = {};
        for (const key of this.SIGNAL_KEYS) {
            if (context[key] !== undefined && context[key] !== null) signals[key] = context[key];
        }

        const hints = (Array.isArray(snapshot && snapshot.developerHints) ? snapshot.developerHints : [])
            .map(hint => {
                // Hints may be plain strings or {text} objects; never
                // stringify the object itself ('[object Object]').
                const text = (hint && typeof hint === 'object') ? hint.text : hint;
                return String(text || '').trim().slice(0, this.MAX_HINT_CHARS);
            })
            .filter(Boolean)
            .slice(0, this.MAX_HINTS);

        const candidates = (Array.isArray(decision && decision.candidates) ? decision.candidates : [])
            .filter(item => item && !item.vetoed && (item.preset || item.id))
            .slice(0, 5)
            .map(item => ({ id: item.preset || item.id, score: typeof item.score === 'number' ? item.score : null }));

        const payload = {
            schema: 'slf_llm_advisor_request_v1',
            gameId: (snapshot && snapshot.gameId) || null,
            minute: (snapshot && snapshot.minute != null) ? snapshot.minute : (context.minute ?? null),
            bucket: (snapshot && snapshot.bucket) || '',
            score: (snapshot && snapshot.score) || null,
            currentPreset: context.currentPreset
                || (decision && decision.telemetry && decision.telemetry.currentPreset)
                || (snapshot && snapshot.presetName)
                || null,
            developerHints: hints,
            ruleDecision: partial ? null : {
                preset: (decision.action && decision.action.preset) || null,
                gameMode: context.gameMode || (decision.action && decision.action.decision) || null,
                // confidence is {level, gap, ...} from the scorer; accept a bare string too.
                confidence: (decision.confidence && decision.confidence.level) || decision.confidence || null,
                topCandidates: candidates
            },
            signals,
            presetCatalog: catalog
        };
        // #461: the partial marker is appended only in partial mode, so a
        // full-data payload keeps the exact legacy shape/bytes.
        if (partial) {
            payload.dataCompleteness = 'partial';
            payload.dataNote = this.PARTIAL_DATA_NOTE;
        }
        // Phase 1 (#459): the dialogue key is appended only when turns survive
        // cleaning, so a no-dialog payload keeps the exact legacy shape/bytes.
        const dialogTurns = this.cleanDialog(dialog);
        if (dialogTurns.length) payload.dialog = dialogTurns;
        // #465: the current slider vector is appended only when it survives
        // cleaning, so a caller without it keeps the exact legacy bytes.
        const controls = this.cleanCurrentControls(currentControls);
        if (controls) payload.currentControls = controls;
        // #477: the canon reference rides in its own field, appended only when
        // the local matcher produced one. Legacy (no canon) requests keep the
        // exact legacy payload bytes. #510: the canon is advisory context for
        // the model, not a constraint on its answer.
        const canon = this.canonDecisionFrom(ruleDecision);
        this.__lastRegistry = registry;
        this.__lastCatalogIds = new Set(catalog.map(entry => entry.id));
        if (canon) payload.canonReference = this.buildCanonReference(canon);
        // #518: the attack-canon reference is appended only for a matched or
        // ambiguous attack decision; otherwise the key is omitted entirely
        // and legacy requests stay byte-identical.
        const attackCanon = this.attackCanonDecisionFrom(ruleDecision);
        if (attackCanon) payload.attackCanonReference = this.buildAttackCanonReference(attackCanon);
        // #523: the tactic-mismatch verdict rides in its own bounded field,
        // appended only when the CO1 classifier produced a valid one. Legacy
        // (no mismatch) requests keep the exact legacy payload bytes.
        const tacticMismatch = this.cleanTacticMismatch(decision && decision.tacticMismatch);
        if (tacticMismatch) payload.tacticMismatch = tacticMismatch;
        return payload;
    },

    requestSecondOpinion(payload) {
        return Api.postJson(this.ENDPOINT_COLLECTION, payload, 'llm-advisor', this.REQUEST_TIMEOUT_MS);
    },

    // #491 answer projection. Runs exactly once, immediately after the advisor
    // request and before rendering. For a protected (own-team) target it
    // replaces arbitrary model prose with a locally composed explanation built
    // from the validated situation/change data; foreign targets keep the model
    // prose. It is a pure transformation: the input answer is never mutated,
    // adviceId / preset / changes survive for a valid action, and a malformed
    // action becomes a fixed non-actionable message whose rejected field is
    // never echoed.
    isProtectedTargetFor(snapshot) {
        const registry = this.__lastRegistry
            || (typeof window !== 'undefined' && window.SLFActivePresetRegistry ? window.SLFActivePresetRegistry : null)
            || null;
        if (registry && typeof registry.isProtectedOwnership === 'function') {
            return registry.isProtectedOwnership(snapshot) === true;
        }
        // No ownership predicate available: fail safe to protected.
        return true;
    },

    localSituationLabel(ruleDecision, canon) {
        try {
            if (canon && typeof canon.situationText === 'string' && canon.situationText.trim()) {
                return canon.situationText.trim();
            }
            const canonId = canon && canon.id != null ? canon.id : (canon && canon.matchedId);
            if (canonId != null && canonId !== '') return `строка ${canonId}`;
            if (ruleDecision && ruleDecision.action
                && typeof ruleDecision.action.decision === 'string' && ruleDecision.action.decision) {
                return ruleDecision.action.decision;
            }
            if (ruleDecision && typeof ruleDecision.situationKey === 'string' && ruleDecision.situationKey) {
                return ruleDecision.situationKey;
            }
            if (ruleDecision && typeof ruleDecision.classifiedSituation === 'string' && ruleDecision.classifiedSituation) {
                return ruleDecision.classifiedSituation;
            }
        } catch (_) { /* local label only, never throws */ }
        return '';
    },

    composeLocalExplanation(answer, options = {}) {
        const ruleDecision = options.ruleDecision || null;
        // #510: the canon reference is context for the wording only; it no
        // longer decides whether an action is allowed.
        const canon = (options.payload && options.payload.canonReference) || null;
        const situation = this.localSituationLabel(ruleDecision, canon);
        const situationText = situation ? ` ситуации «${situation}»` : '';
        const changes = Array.isArray(answer.changes) ? answer.changes : [];
        const preset = typeof answer.preset === 'string' ? answer.preset : '';
        const mode = typeof answer.mode === 'string' ? answer.mode : '';
        const nonActionableChange = { actionable: false, reason: 'Локальная оценка: модель предложила недопустимое изменение, совет не применён.' };
        // A structurally unusable switch is explained locally; the rejected
        // preset id/label and any model prose are never echoed.
        const nonActionablePreset = { actionable: false, reason: 'Локальная оценка: Не применено — выбранный пресет недоступен в текущем каталоге.' };
        if (mode === 'adjust' || changes.length) {
            if (!this.validateAdjustChanges(changes).ok) return nonActionableChange;
            const rows = changes
                .map(change => `${change.control}: ${String(change.value).trim()}`)
                .join(', ');
            return { actionable: true, reason: `Локальная оценка${situationText}: точечная подстройка ${rows}.` };
        }
        if (mode === 'switch' || preset) {
            if (!preset || !this.validateSwitchPreset(preset, options).ok) {
                // A structurally unusable switch to the APPLIED preset is a
                // no-op, not a rejection: the model agrees with what is
                // already applied. The applied preset is payload.currentPreset;
                // the recommendation (ruleDecision.action.preset) is NEVER used
                // here. A valid switch never reaches this check.
                const current = (options.payload && typeof options.payload.currentPreset === 'string' && options.payload.currentPreset)
                    || '';
                if (preset && preset === current) {
                    return { actionable: false, reason: `Локальная оценка${situationText}: модель согласна с текущим пресетом — менять нечего.` };
                }
                return nonActionablePreset;
            }
            const label = typeof answer.presetLabel === 'string' && answer.presetLabel.trim()
                ? answer.presetLabel.trim()
                : preset;
            return { actionable: true, reason: `Локальная оценка${situationText}: подходит пресет ${label}.` };
        }
        return { actionable: true, reason: `Локальная оценка${situationText}: готового действия нет, оставьте текущую тактику.` };
    },

    projectAnswer(answer, options = {}) {
        if (!answer || typeof answer !== 'object' || answer.available !== true) return answer;
        if (!this.isProtectedTargetFor(options && options.snapshot)) return answer;
        const projected = Object.assign({}, answer);
        const local = this.composeLocalExplanation(projected, options);
        projected.reason = local.reason;
        // Marker so no consumer mistakes the local explanation for a model
        // quotation (renderer adds a «Локальное пояснение» label).
        projected.reasonLocal = true;
        if (local.actionable === false) {
            delete projected.changes;
            delete projected.preset;
            delete projected.presetLabel;
            projected.mode = 'info';
        }
        return projected;
    },

    renderAnswer(answer, options = {}) {
        if (!answer || answer.available !== true) {
            const message = this.escapeHtml((answer && answer.error) || 'LLM недоступен');
            return `<div id="slf-llm-second-opinion-answer" style="margin:5px 0;background:#181818;border:1px dashed #555;border-radius:5px;color:#999;padding:7px 9px;font-size:12px;">🤖 LLM недоступен: ${message}</div>`;
        }
        // #461: the advisor answered without a rules decision (early match).
        // Mark the advice as preliminary; the answer itself is unchanged.
        const partial = !!(options && options.partial === true);
        const partialHtml = partial
            ? '<div style="opacity:.75;margin-bottom:4px;color:#e8c87a;">Предварительный совет на неполных данных (правила не дали решения)</div>'
            : '';
        // #523: locally composed rule-apply section. The caller passes a
        // valid ruleAction only for an owned actionable mismatch whose token
        // is still idle; the model never supplies this button and it carries
        // no advisor adviceId. Absent/invalid → no markup (legacy bytes).
        const ruleAction = (options && options.ruleAction && typeof options.ruleAction === 'object')
            ? options.ruleAction : null;
        const ruleHtml = ruleAction
            && typeof ruleAction.token === 'string' && ruleAction.token
            && ruleAction.generation !== undefined && ruleAction.generation !== null && String(ruleAction.generation) !== ''
            && typeof ruleAction.message === 'string' && ruleAction.message
            ? `<div style="margin-top:6px;">🛠 Совет правил: ${this.escapeHtml(ruleAction.message)}<br>` +
              `<button id="slf-rule-recommend-apply-btn" type="button" data-token="${this.escapeHtml(ruleAction.token)}" data-generation="${this.escapeHtml(ruleAction.generation)}"` +
              ` style="padding:4px 10px;background:#345;color:#fff;border:1px solid #79a;border-radius:3px;cursor:pointer;font-size:12px;">Применить рекомендацию правил</button>` +
              ` <span style="opacity:.55;">применение только по клику</span></div>`
            : '';
        // #523: the request generation rides on the model's own apply buttons
        // only when the caller supplies it, so legacy renders stay identical.
        const generationAttr = (options && options.generation !== undefined && options.generation !== null && String(options.generation) !== '')
            ? ` data-generation="${this.escapeHtml(options.generation)}"` : '';
        const label = this.escapeHtml(answer.presetLabel || answer.preset || '');
        const confidence = this.escapeHtml(answer.confidence || '');
        const reasonEscaped = this.escapeHtml(answer.reason || '');
        // #491: a locally composed explanation must never read as a model
        // quotation — label it explicitly when the answer was projected.
        const reason = answer.reasonLocal
            ? `<span style="opacity:.72;">Локальное пояснение:</span> ${reasonEscaped}`
            : reasonEscaped;
        // Show which model served the answer AND (when the server reports it)
        // the upstream provider. The provider is optional — an older server or
        // an upstream payload without it must keep the pre-existing
        // `<model> · <latency>` line, never a dangling separator.
        const provider = typeof answer.provider === 'string' ? answer.provider.trim() : '';
        const metaParts = [answer.model || ''];
        if (provider) metaParts.push(provider);
        metaParts.push(`${(Number(answer.latencyMs) / 1000).toFixed(1)}s`);
        const meta = this.escapeHtml(metaParts.join(' · '));
        // #465: «adjust» answers change individual sliders, not the preset.
        // They render a compact change list plus their own click-only apply
        // button; the preset apply button belongs to «switch»/legacy answers
        // only. Model-derived values are escaped in both the text and the
        // JSON data attribute.
        const adjustChanges = Array.isArray(answer.changes) ? answer.changes : [];
        if (answer.mode === 'adjust' || adjustChanges.length) {
            // #510: structural fail-closed gate before rendering an apply
            // control (domains, uniqueness, 1..3 changes). The canon is not
            // consulted: it no longer decides whether the advice is allowed.
            const check = this.validateAdjustChanges(adjustChanges);
            if (!check.ok) {
                const rejected = this.escapeHtml(check.reason || 'предложение не прошло структурную проверку');
                return `<div id="slf-llm-second-opinion-answer" style="margin:5px 0;background:#181818;border:1px dashed #555;border-radius:5px;color:#bbb;padding:7px 9px;font-size:12px;line-height:1.45;">` +
                    partialHtml +
                    `<b style="color:#8fd3ff;">🤖 Второе мнение (LLM):</b> <b>Точечная подстройка</b> <span style="opacity:.7;">(уверенность: ${confidence})</span><br>` +
                    `<span style="color:#e8c87a;">Совет не применён: ${rejected}</span><br>` +
                    `${reason}<br>` +
                    `<span style="opacity:.55;">${meta} · только совет, тактика не применена</span>${ruleHtml}</div>`;
            }
            const changeRows = adjustChanges
                .filter(change => change && typeof change === 'object' && change.control != null)
                .map(change => `${this.escapeHtml(change.control)}: ${this.escapeHtml(change.value)}`)
                .join(', ');
            const adjustAdviceId = typeof answer.adviceId === 'string' ? answer.adviceId : '';
            const adjustApplyHtml = adjustChanges.length
                ? `<div style="margin-top:6px;"><button id="slf-llm-apply-adjust" type="button"` +
                  ` data-slf-llm-apply-changes="${this.escapeHtml(JSON.stringify(adjustChanges))}"` +
                  ` data-slf-llm-apply-advice-id="${this.escapeHtml(adjustAdviceId)}"${generationAttr}` +
                  ` style="padding:4px 10px;background:#2a4a2a;color:#cfc;border:1px solid #4a7;border-radius:3px;cursor:pointer;font-size:12px;">Применить изменения</button>` +
                  `<span style="opacity:.55;margin-left:6px;">применение только по клику</span></div>`
                : '';
            return `<div id="slf-llm-second-opinion-answer" style="margin:5px 0;background:#141a14;border:1px solid #3a5a3a;border-radius:5px;color:#cde;padding:7px 9px;font-size:12px;line-height:1.45;">` +
                partialHtml +
                `<b style="color:#8fd3ff;">🤖 Второе мнение (LLM):</b> <b>Точечная подстройка</b> <span style="opacity:.7;">(уверенность: ${confidence})</span><br>` +
                `${changeRows ? `${changeRows}<br>` : ''}` +
                `${reason}<br>` +
                `<span style="opacity:.55;">${meta} · только совет, тактика не применена</span>${adjustApplyHtml}${ruleHtml}</div>`;
        }
        // Ф2a (#441): one-click apply. The button only carries data; the
        // click handler lives in the ui-extension (event delegation) and
        // applies strictly on explicit click — never auto.
        const presetId = typeof answer.preset === 'string' ? answer.preset : '';
        const adviceId = typeof answer.adviceId === 'string' ? answer.adviceId : '';
        // #510: the switch is structurally checked against the originating
        // request's catalog and the active registry; canon agreement is not
        // checked. Without payload/registry data the check falls back to the
        // last built request (fail-closed when nothing is known).
        const switchCheck = presetId ? this.validateSwitchPreset(presetId, options) : { ok: true };
        if (presetId && !switchCheck.ok) {
            const rejected = this.escapeHtml(switchCheck.reason || 'предложение не прошло структурную проверку');
            return `<div id="slf-llm-second-opinion-answer" style="margin:5px 0;background:#181818;border:1px dashed #555;border-radius:5px;color:#bbb;padding:7px 9px;font-size:12px;line-height:1.45;">` +
                partialHtml +
                `<b style="color:#8fd3ff;">🤖 Второе мнение (LLM):</b> <b>Смена пресета</b> <span style="opacity:.7;">(уверенность: ${confidence})</span><br>` +
                `<span style="color:#e8c87a;">Совет не применён: ${rejected}</span><br>` +
                `${reason}<br>` +
                `<span style="opacity:.55;">${meta} · только совет, тактика не применена</span>${ruleHtml}</div>`;
        }
        const applyHtml = presetId
            ? `<div style="margin-top:6px;"><button id="slf-llm-apply-btn" type="button"` +
              ` data-slf-llm-apply-preset="${this.escapeHtml(presetId)}"` +
              ` data-slf-llm-apply-advice-id="${this.escapeHtml(adviceId)}"${generationAttr}` +
              ` style="padding:4px 10px;background:#2a4a2a;color:#cfc;border:1px solid #4a7;border-radius:3px;cursor:pointer;font-size:12px;">Применить пресет</button>` +
              `<span style="opacity:.55;margin-left:6px;">применение только по клику</span></div>`
            : '';
        return `<div id="slf-llm-second-opinion-answer" style="margin:5px 0;background:#141a14;border:1px solid #3a5a3a;border-radius:5px;color:#cde;padding:7px 9px;font-size:12px;line-height:1.45;">` +
            partialHtml +
            `<b style="color:#8fd3ff;">🤖 Второе мнение (LLM):</b> <b>${label}</b> <span style="opacity:.7;">(уверенность: ${confidence})</span><br>` +
            `${reason}<br>` +
            `<span style="opacity:.55;">${meta} · только совет, тактика не применена</span>${applyHtml}${ruleHtml}</div>`;
    },

    // Mount the answer inside the recommendation panel; a fresh hint render
    // wipes it together with the panel content (the answer belongs to the
    // hint that produced it). Returns true when mounted.
    mountAnswer(answerHtml) {
        const panel = document.getElementById('slf-parser-recommendation');
        if (!panel) return false;
        const existing = document.getElementById('slf-llm-second-opinion-answer');
        if (existing) existing.remove();
        const holder = document.createElement('div');
        holder.innerHTML = answerHtml;
        const node = holder.firstElementChild;
        if (!node) return false;
        panel.appendChild(node);
        return true;
    },

    // Phase 1 (#459): compact chat window for the current match. Turns are
    // user/assistant remarks about tactics; every text is escaped and the
    // send control is disabled while a request is in flight. The window never
    // applies anything — the answer's «Применить пресет» button stays the only
    // trigger.
    renderChat({ turns, busy } = {}) {
        const safeTurns = this.cleanDialog(turns);
        const rows = safeTurns.map(turn =>
            `<div data-slf-llm-chat-turn="${turn.role}" style="margin:2px 0;line-height:1.4;">` +
            `<span style="opacity:.6;">${turn.role === 'assistant' ? 'LLM' : 'Вы'}:</span> ` +
            `${this.escapeHtml(turn.text)}</div>`
        ).join('');
        const placeholder = safeTurns.length
            ? ''
            : '<div style="opacity:.55;margin:2px 0;">Пока нет реплик — напишите замечание по тактике.</div>';
        const disabled = busy ? ' disabled' : '';
        const busyStyle = busy ? 'opacity:.55;cursor:not-allowed;' : 'cursor:pointer;';
        return '<div id="slf-llm-chat" style="margin:5px 0;background:#141414;border:1px solid #444;border-radius:5px;color:#ddd;padding:7px 9px;font-size:12px;">' +
            '<b style="color:#8fd3ff;">💬 Диалог с тренером:</b>' +
            `<div id="slf-llm-chat-turns" style="max-height:150px;overflow-y:auto;margin:5px 0;">${rows || placeholder}</div>` +
            '<div style="display:flex;gap:5px;align-items:flex-start;">' +
            `<input id="slf-llm-chat-input" type="text" maxlength="${this.MAX_DIALOG_TURN_CHARS}"` +
            ' placeholder="Замечание по тактике…"' +
            `${disabled} style="flex:1;min-width:0;padding:4px 6px;background:#222;color:#eee;border:1px solid #555;border-radius:3px;font-size:12px;" />` +
            `<button id="slf-llm-chat-send" type="button"${disabled}` +
            ` style="padding:4px 10px;background:#254;color:#fff;border:1px solid #4a7;border-radius:3px;${busyStyle}font-size:12px;">Отправить</button>` +
            '</div>' +
            '<span style="opacity:.55;">Реплики уходят в LLM вместе с ситуацией; пресет применяется только кнопкой.</span>' +
            '</div>';
    },

    // Mount the chat window inside the recommendation panel, replacing any
    // previous chat node (distinct id, never collides with the answer node).
    mountChat(chatHtml) {
        const panel = document.getElementById('slf-parser-recommendation');
        if (!panel) return false;
        const existing = document.getElementById('slf-llm-chat');
        if (existing) existing.remove();
        const holder = document.createElement('div');
        holder.innerHTML = chatHtml;
        const node = holder.firstElementChild;
        if (!node) return false;
        panel.appendChild(node);
        return true;
    }
};

if (typeof window !== 'undefined') {
    window.SLFLLMSecondOpinion = LLMSecondOpinion;
}
