// 10.1 Strategy Data Task A UI extension
// ============================================================

(function strategyDataTaskAExtension() {
    'use strict';

    const GENERATOR_VERSION = '5.61';

    // #483: pre-LLM forced match-data refresh. Every advisor entry (button,
    // chat send, chat retry) fetches one fresh desktop observation, builds the
    // snapshot from it and reruns the rules BEFORE building the payload.
    const LLM_REFRESH_TIMEOUT_MS = 5000;
    const LLM_REFRESH_FAILED_TEXT = 'Не удалось обновить данные матча. Запрос к советнику не отправлен. Повторите попытку.';
    const LLM_REFRESH_STALE_TACTIC_TEXT = 'Тактика изменилась во время обновления данных. Запрос не отправлен. Повторите попытку.';


    function getFallbackTargetTeam(snapshot) {
        const teams = Array.isArray(snapshot?.teams) ? snapshot.teams : [];
        if (!teams.length) return null;
        const selector = document.getElementById('slf-foreign-match-target');
        const side = selector?.value || 'home';
        return side === 'away' ? teams[1] : teams[0];
    }

    function normalizeForeignSnapshot(snapshot) {
        if (!snapshot || snapshot.myTeam || !Array.isArray(snapshot.teams) || snapshot.teams.length < 2) return snapshot;
        const targetTeam = getFallbackTargetTeam(snapshot);
        if (!targetTeam) return snapshot;

        snapshot.matchOwnership = 'foreign';
        snapshot.targetSide = Number(snapshot.teams[1]) === Number(targetTeam) ? 'away' : 'home';
        snapshot.myTeam = targetTeam;
        return snapshot;
    }

    function patchSnapshotBuild() {
        if (typeof SnapshotEngine === 'undefined' || SnapshotEngine.__taskAPatchedBuild) return;
        const originalBuild = SnapshotEngine.build;
        SnapshotEngine.build = function patchedTaskABuild() {
            return normalizeForeignSnapshot(originalBuild.apply(this, arguments));
        };
        SnapshotEngine.__taskAPatchedBuild = true;
    }

    function patchHasEnoughLiveData() {
        if (typeof RecommendationEngine === 'undefined' || RecommendationEngine.__taskAPatchedLiveGate) return;
        const originalHasEnoughLiveData = RecommendationEngine.hasEnoughLiveData;
        RecommendationEngine.hasEnoughLiveData = function patchedTaskAHasEnoughLiveData(snapshot) {
            const gate = originalHasEnoughLiveData.apply(this, arguments);
            const minute = this.getEffectiveMinute(snapshot);

            if (gate?.phase === 'collect' && Number.isFinite(minute) && minute >= 10) {
                return { ok: true, phase: 'pre_window' };
            }

            if (gate?.phase === 'collect') {
                return Object.assign({}, gate, {
                    reason: 'Сбор данных до первого pre-window. Первая предварительная рекомендация появится с 10-й минуты, чтобы подготовить смену до 15-й.'
                });
            }

            return gate;
        };
        RecommendationEngine.__taskAPatchedLiveGate = true;
    }

    function patchLateLosingPressCooldownGuard() {
        if (typeof RecommendationEngine === 'undefined' || RecommendationEngine.__lateLosingPressCooldownGuardV3) return;
        // The scored 4.4.246 policy already handles late losing, fatigue, vetoes and emergency overrides.
        // Do not wrap it with the legacy first-match override.
        if (RecommendationEngine.__generator561RuleScorerApplied) {
            RecommendationEngine.__lateLosingPressCooldownGuardV3 = true;
            return;
        }
        if (typeof RecommendationEngine.selectRawPreset !== 'function') return;

        const original = RecommendationEngine.selectRawPreset;
        RecommendationEngine.selectRawPreset = function(snapshot, state) {
            const candidate = original.apply(this, arguments);
            if (candidate?.name !== 'Pep_PressCooldown_bal2') return candidate;
            if (!state?.pressFatigue?.active) return candidate;

            const score = state.score || this.getScoreState(snapshot);
            const minute = Number(state.minute ?? this.getEffectiveMinute(snapshot));
            if (score?.state !== 'losing' || !Number.isFinite(minute) || minute < 75) return candidate;

            const myBad = Number(state.myBad || 0);
            return {
                name: myBad > 0 && myBad <= 16 ? 'Pep_TwoThreeFive_att3' : 'Pep_ControlledPush_att3',
                reason: 'legacy late override: нужен гол, но fatigue исключает автоматический chaos press'
            };
        };

        RecommendationEngine.__lateLosingPressCooldownGuard = true;
        RecommendationEngine.__lateLosingPressCooldownGuardV2 = true;
        RecommendationEngine.__lateLosingPressCooldownGuardV3 = true;
    }

    function finiteNumber(value) {
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    }

    function statValue(stats, keys) {
        for (const key of keys) {
            const value = finiteNumber(stats?.[key]);
            if (value !== null) return value;
        }
        return null;
    }

    function buildCompactContext(snapshot) {
        const pack = RecommendationEngine.getTeamStats(snapshot);
        const my = pack?.my?.stats || null;
        const opp = pack?.opp?.stats || null;
        const score = RecommendationEngine.getScoreState(snapshot);
        const minute = RecommendationEngine.getEffectiveMinute(snapshot);
        const decisionSignals = snapshot?.ruleDecision?.moment?.context || null;
        const parts = [];

        if (minute) parts.push(`${minute}'`);
        if (score?.known) parts.push(`${score.myGoals}:${score.oppGoals}`);

        const myXg = statValue(my, ['xG']);
        const oppXg = statValue(opp, ['xG']);
        if (myXg !== null && oppXg !== null) parts.push(`xG ${myXg.toFixed(2)}–${oppXg.toFixed(2)}`);

        const myPower = statValue(my, ['power']);
        const oppPower = statValue(opp, ['power']);
        if (myPower !== null && oppPower !== null) {
            const gap = myPower - oppPower;
            const drop = finiteNumber(decisionSignals?.myPowerDropPct);
            const dropText = drop !== null && drop > 0 ? `; падение ${drop.toFixed(1)}%` : '';
            parts.push(`сила ${Math.round(myPower)}–${Math.round(oppPower)} (${gap >= 0 ? '+' : ''}${Math.round(gap)}${dropText})`);
        }

        const myDef = statValue(my, ['defVector']);
        const myPress = statValue(my, ['pressVector']);
        const oppDef = statValue(opp, ['defVector']);
        const oppPress = statValue(opp, ['pressVector']);
        if (myDef !== null && myPress !== null) {
            const opponentText = oppDef !== null && oppPress !== null ? `; соп. ${Math.round(oppDef)}/${Math.round(oppPress)}` : '';
            parts.push(`векторы об/пр ${Math.round(myDef)}/${Math.round(myPress)}${opponentText}`);
        }

        const bad = statValue(my, ['badActionsPct', 'defective']);
        if (bad !== null && bad > 0) parts.push(`брак ${Math.round(bad)}%`);

        return parts.join(' · ');
    }

    function pickGeneratorSignals(rows) {
        // Issue #375: the compact block surfaces at most the top-1 signal.
        return (Array.isArray(rows) ? rows : [])
            .map(row => String(row || '').trim())
            .filter(row => row && !row.includes('Детали «подробнее»'))
            .sort((a, b) => {
                const rank = row => row.includes('Каналы генератора') ? 0 : row.startsWith('Генератор:') ? 1 : 2;
                return rank(a) - rank(b);
            })
            .slice(0, 1);
    }

    function resolveRecommendedPresetName(snapshot, primaryPresetName) {
        if (snapshot?.ruleDecision?.action?.preset) return snapshot.ruleDecision.action.preset;
        if (primaryPresetName) return primaryPresetName;
        const progression = STATE?.presetProgression || null;
        if (!progression) return '';
        if (String(progression.gameId || '') !== String(snapshot?.gameId || '')) return '';
        return progression.lastRecommendedPreset || progression.lastAppliedPreset || '';
    }

    function buildRecommendedAction(snapshot, primaryPresetName) {
        const presetName = resolveRecommendedPresetName(snapshot, primaryPresetName);
        if (!presetName) return 'Сохранить текущую тактику.';

        const title = RecommendationEngine.getPresetTitle(presetName) || presetName;
        const scheme = RecommendationEngine.getPresetScheme(presetName);
        return scheme ? `${title}. Схема: ${scheme}.` : `${title}.`;
    }

    function formatDecisionReason(reason) {
        const text = String(reason || '').trim();
        return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
    }

    function buildDecisionExplanation(snapshot) {
        const decision = snapshot?.ruleDecision;
        if (!decision?.action) return '';

        const confidence = decision.confidence?.level || 'low';
        const confidenceLabel = confidence === 'high' ? 'высокая' : confidence === 'medium' ? 'средняя' : 'низкая';
        const modeLabels = {
            front_foot_squeeze: 'раннее давление',
            active_control: 'активный контроль',
            compact_counter_control: 'компактность и контратака',
            controlled_chase: 'контролируемая погоня',
            emergency_lock: 'аварийное удержание'
        };
        const mode = modeLabels[decision.action.decision] || decision.action.decision || 'активный контроль';
        const reason = formatDecisionReason(decision.action.reason);
        const guard = decision.action.guardType && decision.action.guardType !== 'top_score'
            ? ` Ограничитель: ${decision.action.guardReason}.`
            : '';
        return `Режим: ${mode}. Уверенность: ${confidenceLabel}; разрыв ${Number(decision.margin || 0).toFixed(1)}. ${reason}.${guard}`;
    }

    function buildCandidateSummary(snapshot) {
        const rows = (snapshot?.ruleDecision?.candidates || [])
            .filter(item => !item.vetoed)
            .slice(0, 3);
        if (!rows.length) return '';
        return rows.map(item => {
            const title = RecommendationEngine.getPresetTitle(item.preset) || item.preset;
            return `${title} ${item.score >= 0 ? '+' : ''}${Number(item.score || 0).toFixed(1)}`;
        }).join(' · ');
    }

    // ============================================================
    // Final merged tactic recommendation (#350): the v11 preset (base)
    // merged with the Dave 5.6 etalon (situational overrides) into ONE
    // «Рекомендация» block with a single «Применить» button. The block is
    // display-only here; the button is the ONLY trigger and the v11 preset
    // engine / direction policy (autoApply:false) is untouched.
    // ============================================================

    const FINAL_CONTROL_LABELS = {
        def_line: 'линия', press_line: 'прессинг', def_width: 'ширина', press_intense: 'интенс',
        build_type: 'выход', build_temp: 'темп', build_long: 'диаг', build_fast: 'касание',
        style: 'стиль', pass_risk: 'риск', dribble: 'дриблинг', cross: 'навесы верхом',
        corner: 'угловые', shot: 'удары', priority: 'фланги'
    };
    const FINAL_GROUP_KEYS = {
        defense: ['def_line', 'press_line', 'def_width', 'press_intense'],
        buildup: ['build_type', 'build_temp', 'build_long', 'build_fast'],
        style: ['style'],
        attack: ['pass_risk', 'dribble', 'cross', 'corner', 'shot']
    };
    const FINAL_GROUP_LABELS = { defense: 'оборона', buildup: 'построение', style: 'стиль', attack: 'атака' };
    const FINAL_INSUFFICIENT_LABELS = {
        score_state: 'счёт не определён',
        def_press_vectors: 'векторы об/пр недоступны',
        fouls: 'фолы недоступны',
        xg: 'xG недоступен',
        b10_lane_play: 'игра через «столба» не распознаётся',
        exception: 'ошибка вычисления',
        etalon_layer_absent: 'эталон недоступен',
        stale_preset_name: 'пресет не найден в реестре'
    };
    const FINAL_LANE_LABELS = { left: 'Л', center: 'Ц', right: 'П' };

    function etalonEscape(value) {
        return RecommendationEngine.escapeHtml ? RecommendationEngine.escapeHtml(value) : String(value ?? '');
    }

    function safeGetCurrentTactic() {
        try {
            return typeof getCurrentTactic === 'function' ? getCurrentTactic() : null;
        } catch (_) {
            return null;
        }
    }

    function etalonPriorityEquals(a, b) {
        const norm = value => (Array.isArray(value) ? value : []).map(String).sort().join(',');
        return norm(a) === norm(b);
    }

    function etalonVectorMatchesCurrent(vector, current) {
        if (!vector || !current) return false;
        return Object.entries(vector).every(([key, value]) => key === 'priority'
            ? etalonPriorityEquals(value, current.priority)
            : String(current[key] ?? '') === String(value));
    }

    function finalTacticApplyVector(rec) {
        const vector = rec?.vector;
        if (!vector || typeof vector !== 'object' || !Object.keys(vector).length) return null;
        const copy = {};
        for (const [key, value] of Object.entries(vector)) {
            copy[key] = key === 'priority' ? (Array.isArray(value) ? value.slice() : value) : value;
        }
        return copy;
    }

    function finalTacticSourceMissing(rec) {
        return rec?.schema !== 'slf_final_tactic_v1';
    }

    function finalTacticVectorSummary(rec) {
        const vector = rec?.vector || {};
        const parts = [];
        for (const [group, keys] of Object.entries(FINAL_GROUP_KEYS)) {
            const present = keys.filter(key => vector[key] !== undefined && vector[key] !== null);
            if (!present.length) continue;
            const label = FINAL_GROUP_LABELS[group] || group;
            if (present.length === 1) {
                parts.push(`${label}: ${vector[present[0]]}`);
            } else {
                const names = present.map(key => FINAL_CONTROL_LABELS[key] || key).join('/');
                const values = present.map(key => vector[key]).join('/');
                parts.push(`${label} ${names}: ${values}`);
            }
        }
        const lanes = Array.isArray(vector.priority) && vector.priority.length
            ? vector.priority.map(lane => FINAL_LANE_LABELS[lane] || lane).join('+')
            : null;
        if (lanes) parts.push(`фланги: ${lanes}`);
        return parts.join(' · ');
    }

    function finalTacticProvenanceText(rec) {
        const overrides = rec?.overrides || {};
        const etalonText = `эталон ${(Array.isArray(rec?.etalonIds) ? rec.etalonIds : []).join('+')}`;
        const presetText = `пресет ${rec?.presetId || '?'}`;
        const render = value => {
            if (typeof value === 'string' && value.startsWith('etalon')) return etalonText;
            if (typeof value === 'string' && value.startsWith('attackCanon:')) return `канон атаки ${value.slice('attackCanon:'.length)}`;
            if (typeof value === 'string' && value.startsWith('canon:')) return `канон ${value.slice(6)}`;
            if (value === 'current') return 'текущая тактика';
            return presetText;
        };
        const groups = [
            ['оборона', overrides.defense],
            ['построение', overrides.buildup],
            ['стиль', overrides.style],
            ['атака', overrides.attack]
        ];
        const parts = [];
        let currentText = null;
        let bucket = [];
        for (const [label, value] of groups) {
            const text = render(value);
            if (!currentText) {
                currentText = text;
                bucket = [label];
            } else if (text === currentText) {
                bucket.push(label);
            } else {
                parts.push(`${bucket.join('/')} ← ${currentText}`);
                currentText = text;
                bucket = [label];
            }
        }
        if (bucket.length) parts.push(`${bucket.join('/')} ← ${currentText}`);
        return parts.join(' · ');
    }

    function finalTacticInsufficientText(rec) {
        const keys = Array.isArray(rec?.insufficientData) ? rec.insufficientData : [];
        // b10_lane_play is a permanent known limitation of the etalon data —
        // it is pushed unconditionally by the etalon layer; surfacing it on
        // every recommendation (even a confident T5) is noise. Telemetry keeps
        // the full list; display filters it.
        return keys.filter(key => key !== 'b10_lane_play')
            .map(key => FINAL_INSUFFICIENT_LABELS[key] || key).filter(Boolean).join(', ');
    }

    function finalTacticDeltaText(rec, snapshot) {
        let delta = Array.isArray(rec?.deltaVsCurrent) ? rec.deltaVsCurrent : null;
        if (!delta) {
            const current = safeGetCurrentTactic();
            const vector = finalTacticApplyVector(rec);
            if (current && vector) {
                delta = Object.entries(vector)
                    .filter(([key, value]) => key === 'priority'
                        ? !etalonPriorityEquals(value, current.priority)
                        : String(current[key] ?? '') !== String(value))
                    .map(([key, value]) => ({
                        key,
                        from: key === 'priority' ? (current.priority || []).join('+') : current[key] ?? null,
                        to: key === 'priority' ? value.join('+') : value
                    }));
            }
        }
        if (!delta || !delta.length) return '';
        return delta.map(item => `${FINAL_CONTROL_LABELS[item.key] || item.key} ${item.from ?? '?'}→${item.to}`).join(' · ');
    }

    // #523: shared request generation. Every fresh advisor request bumps it
    // and invalidates the previous generation's actions (rule slot + all
    // apply buttons); a late response whose generation no longer matches is
    // dropped instead of resurrecting an apply control.
    function ensureRecommendationGeneration() {
        if (typeof STATE === 'undefined' || !STATE) return 0;
        if (typeof STATE.recommendationGeneration !== 'number' || !Number.isFinite(STATE.recommendationGeneration)) {
            STATE.recommendationGeneration = 0;
        }
        return STATE.recommendationGeneration;
    }

    // #523: token-wide button collection. Both rule surfaces share
    // data-token; every lifecycle transition updates ALL same-token buttons.
    // The clicked button is always included (test harnesses use detached
    // fake buttons that querySelectorAll cannot see).
    function recommendationButtonsForToken(token, extraBtn) {
        const out = [];
        const seen = new Set();
        const push = btn => { if (btn && !seen.has(btn)) { seen.add(btn); out.push(btn); } };
        if (extraBtn) push(extraBtn);
        if (typeof document !== 'undefined' && document) {
            for (const id of ['slf-final-tactic-apply-btn', 'slf-rule-recommend-apply-btn']) {
                try { push(document.getElementById(id)); } catch (_) { /* stub DOM */ }
            }
            try {
                if (token && typeof document.querySelectorAll === 'function') {
                    const safeToken = String(token).replace(/["\\]/g, '');
                    document.querySelectorAll(`[data-token="${safeToken}"]`).forEach(push);
                }
            } catch (_) { /* stub DOM */ }
        }
        if (!token) return out;
        return out.filter(btn => !btn.dataset || !btn.dataset.token || String(btn.dataset.token) === String(token));
    }

    function setRecommendationButtonsState(token, text, disabled, extraBtn) {
        for (const btn of recommendationButtonsForToken(token, extraBtn)) {
            if (text !== null && text !== undefined) btn.textContent = text;
            if (disabled !== null && disabled !== undefined) btn.disabled = disabled;
        }
    }

    function disableLlmAnswerButtons() {
        if (typeof document === 'undefined' || !document) return;
        for (const id of ['slf-llm-apply-btn', 'slf-llm-apply-adjust']) {
            try { const node = document.getElementById(id); if (node) node.disabled = true; } catch (_) { /* stub DOM */ }
        }
        try {
            if (typeof document.querySelectorAll === 'function') {
                document.querySelectorAll('#slf-llm-apply-btn, #slf-llm-apply-adjust')
                    .forEach(node => { node.disabled = true; });
            }
        } catch (_) { /* stub DOM */ }
    }

    function findRuleRecommendationSlot(panel) {
        if (typeof document !== 'undefined' && document) {
            try {
                const node = document.getElementById('slf-rule-recommendation-slot');
                if (node) return node;
            } catch (_) { /* stub DOM */ }
        }
        let host = panel || null;
        if (!host && typeof document !== 'undefined' && document) {
            try { host = document.getElementById('slf-parser-recommendation'); } catch (_) { host = null; }
        }
        const children = host && host.children ? Array.from(host.children) : [];
        return children.find(node => node && node.id === 'slf-rule-recommendation-slot') || null;
    }

    function clearRuleRecommendationSlot() {
        try {
            const slot = findRuleRecommendationSlot();
            if (slot && typeof slot.remove === 'function') slot.remove();
        } catch (_) { /* slot cleanup is best-effort */ }
    }

    // #523 A1: mount the preflight-built rule hint into its own slot sibling
    // inside #slf-parser-recommendation. Only the slot node is replaced —
    // answer/chat nodes are never touched.
    function mountRuleRecommendationSlot(html) {
        if (typeof document === 'undefined' || !document || !html) return false;
        const panel = document.getElementById('slf-parser-recommendation');
        if (!panel) return false;
        const slot = document.createElement('div');
        slot.id = 'slf-rule-recommendation-slot';
        slot.innerHTML = html;
        const existing = findRuleRecommendationSlot(panel);
        // #523 CO5 (F1): RecommendationEngine.update() can leave a block with
        // #slf-final-tactic-apply-btn as a direct panel child; mounting the
        // slot (same block html) would duplicate that id. Remove any other
        // direct child carrying the final apply button, preserving the LLM
        // answer/chat/lab nodes and the old slot (handled below).
        try {
            const preservedIds = ['slf-llm-second-opinion-answer', 'slf-llm-chat', 'slf-tactical-lab-panel'];
            const children = panel.children ? Array.from(panel.children) : [];
            for (const child of children) {
                if (!child || child === existing || child === slot) continue;
                if (preservedIds.includes(child.id)) continue;
                let carriesFinalButton = child.id === 'slf-final-tactic-apply-btn';
                if (!carriesFinalButton) {
                    try {
                        carriesFinalButton = !!(child.querySelector
                            && child.querySelector('#slf-final-tactic-apply-btn'));
                    } catch (_) { carriesFinalButton = false; }
                }
                if (!carriesFinalButton) {
                    try {
                        carriesFinalButton = String(child.innerHTML || child.html || '')
                            .includes('slf-final-tactic-apply-btn');
                    } catch (_) { carriesFinalButton = false; }
                }
                if (!carriesFinalButton) continue;
                try {
                    if (typeof child.remove === 'function') child.remove();
                    else if (typeof panel.removeChild === 'function') panel.removeChild(child);
                } catch (_) { /* defensive: stub DOMs may lack removal */ }
            }
        } catch (_) { /* defensive: never block the slot mount */ }
        try {
            if (existing && existing !== slot && typeof panel.replaceChild === 'function'
                && existing.parentElement === panel) {
                panel.replaceChild(slot, existing);
            } else if (existing && typeof existing.remove === 'function') {
                existing.remove();
                panel.appendChild(slot);
            } else {
                panel.appendChild(slot);
            }
        } catch (_) {
            try { panel.appendChild(slot); } catch (__) { return false; }
        }
        return true;
    }

    function disablePreviousRecommendationActions() {
        clearRuleRecommendationSlot();
        if (typeof document === 'undefined' || !document) return;
        const ids = ['slf-final-tactic-apply-btn', 'slf-rule-recommend-apply-btn', 'slf-llm-apply-btn', 'slf-llm-apply-adjust'];
        for (const id of ids) {
            try { const node = document.getElementById(id); if (node) node.disabled = true; } catch (_) { /* stub DOM */ }
        }
        try {
            if (typeof document.querySelectorAll === 'function') {
                document.querySelectorAll('#slf-final-tactic-apply-btn, #slf-rule-recommend-apply-btn, #slf-llm-apply-btn, #slf-llm-apply-adjust')
                    .forEach(node => { node.disabled = true; });
            }
        } catch (_) { /* stub DOM */ }
    }

    // #523: cheap reliable ownership recheck at apply/mount time. A freshly
    // built snapshot is authoritative when available; otherwise fall back to
    // the stored last snapshot, then to the ownership recorded on the
    // recommendation itself. A null build is not evidence of foreignness.
    function snapshotIsForeignForRec(rec) {
        try {
            if (typeof SnapshotEngine !== 'undefined' && SnapshotEngine && typeof SnapshotEngine.build === 'function') {
                const fresh = normalizeForeignSnapshot(SnapshotEngine.build());
                if (fresh && typeof fresh === 'object') return fresh.matchOwnership === 'foreign';
            }
        } catch (_) { /* fall through to stored snapshot */ }
        const stored = (typeof STATE !== 'undefined' && STATE && STATE.lastRecommendationSnapshot) || null;
        if (stored && typeof stored === 'object') return stored.matchOwnership === 'foreign';
        return !!(rec && rec.foreign === true);
    }

    // #523 A3: fail-closed stale check before ANY rule apply. Returns a
    // reason string, or null when the apply may proceed.
    function finalTacticStaleReason(btn, rec) {
        if (!rec || !btn || !btn.dataset || btn.dataset.token !== rec.token) return 'token';
        const generation = ensureRecommendationGeneration();
        if (String(rec.generation) !== String(generation)) return 'generation';
        if (btn.dataset.generation !== undefined && btn.dataset.generation !== null
            && String(btn.dataset.generation) !== String(generation)) return 'generation';
        if (rec.gameId && currentMatchId() !== String(rec.gameId)) return 'game';
        if (rec.controlsSignature !== undefined && rec.controlsSignature !== null
            && llmControlsSignature(safeGetCurrentTactic()) !== rec.controlsSignature) return 'controls';
        if (snapshotIsForeignForRec(rec)) return 'foreign';
        if (typeof STATE !== 'undefined' && STATE && STATE.finalTacticApplyToken === rec.token
            && (STATE.finalTacticApplyStatus === 'applied' || STATE.finalTacticApplyStatus === 'failed_unverified')) {
            return 'status';
        }
        return null;
    }

    // #523 A2: the ruleAction for the LLM answer's local apply button — only
    // for an owned actionable mismatch whose token is still idle/valid.
    function buildRuleAction(snapshot) {
        if (typeof STATE === 'undefined' || !STATE) return null;
        const rec = STATE.finalTacticRecommendation;
        const mismatch = snapshot && snapshot.ruleDecision ? snapshot.ruleDecision.tacticMismatch : null;
        if (!rec || !mismatch || typeof mismatch.message !== 'string' || !mismatch.message) return null;
        if (snapshot.matchOwnership === 'foreign') return null;
        if (String(rec.generation) !== String(ensureRecommendationGeneration())) return null;
        if (STATE.finalTacticApplyToken === rec.token
            && (STATE.finalTacticApplyStatus === 'applied' || STATE.finalTacticApplyStatus === 'applying'
                || STATE.finalTacticApplyStatus === 'failed_unverified')) return null;
        if (rec.gameId && currentMatchId() && currentMatchId() !== String(rec.gameId)) return null;
        if (rec.controlsSignature !== undefined && rec.controlsSignature !== null
            && llmControlsSignature(safeGetCurrentTactic()) !== rec.controlsSignature) return null;
        if (snapshotIsForeignForRec(rec)) return null;
        return { token: rec.token, generation: rec.generation, message: mismatch.message };
    }

    function invalidateRuleRecommendationButtons() {
        const rec = (typeof STATE !== 'undefined' && STATE) ? STATE.finalTacticRecommendation : null;
        if (rec && rec.token) {
            setRecommendationButtonsState(rec.token, 'Применено ✓', true, null);
            return;
        }
        if (typeof document === 'undefined' || !document) return;
        for (const id of ['slf-final-tactic-apply-btn', 'slf-rule-recommend-apply-btn']) {
            try {
                const node = document.getElementById(id);
                if (node) { node.disabled = true; node.textContent = 'Применено ✓'; }
            } catch (_) { /* stub DOM */ }
        }
    }

    function finalTacticRenderState(snapshot, rec) {
        const vector = finalTacticApplyVector(rec);
        if (!vector) return null;

        const current = safeGetCurrentTactic();
        if (current && etalonVectorMatchesCurrent(vector, current)) {
            return { status: 'already_applied', label: 'Уже применено', disabled: true, title: 'Рекомендованный вектор уже совпадает с текущей тактикой' };
        }
        if (snapshot?.matchOwnership === 'foreign') {
            return { status: 'idle', label: 'Применить', disabled: true, title: 'Чужой матч — применение тактики недоступно' };
        }
        if (snapshot?.status === 'finished') {
            return { status: 'idle', label: 'Применить', disabled: true, title: 'Матч завершён — применение недоступно' };
        }
        if (typeof STATE !== 'undefined' && STATE?.tacticControlBridgeApplyInProgress) {
            return { status: 'idle', label: 'Применить', disabled: true, title: 'Идёт применение тактики — подождите' };
        }
        // #523: an unverified-rollback lock for THIS token keeps the rebuilt
        // button disabled; a fresh token (new render) replaces the lock.
        if (typeof STATE !== 'undefined' && STATE && STATE.finalTacticApplyStatus === 'failed_unverified'
            && STATE.finalTacticApplyToken && STATE.finalTacticRecommendation
            && STATE.finalTacticApplyToken === STATE.finalTacticRecommendation.token) {
            return { status: 'failed_unverified', label: '⚠ Откат не подтверждён', disabled: true, title: 'Откат не подтверждён — обновите подсказку' };
        }
        return { status: 'idle', label: 'Применить', disabled: false, title: 'Применить итоговую рекомендацию одним кликом' };
    }

    function rememberFinalTacticRecommendation(snapshot, rec) {
        if (typeof STATE === 'undefined' || !STATE) return null;
        const vector = finalTacticApplyVector(rec);
        if (!vector) {
            STATE.finalTacticRecommendation = null;
            return null;
        }
        const recommendation = {
            token: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
            vector,
            source: String(rec.source || ''),
            ids: Array.isArray(rec.etalonIds) ? rec.etalonIds.filter(Boolean).slice() : [],
            gameId: String(snapshot?.gameId || ''),
            generation: ensureRecommendationGeneration(),
            controlsSignature: llmControlsSignature(safeGetCurrentTactic()),
            foreign: snapshot?.matchOwnership === 'foreign',
            minute: snapshot?.minute ?? snapshot?.effectiveMinute ?? null,
            ts: Date.now()
        };
        STATE.finalTacticRecommendation = recommendation;
        return recommendation;
    }

    function buildFinalTacticTitle(rec) {
        if (rec?.base === 'current_tactic' || !rec?.presetId) return 'оставить текущую тактику';
        const title = RecommendationEngine.getPresetTitle(rec.presetId) || rec.presetId;
        let scheme = RecommendationEngine.getPresetScheme(rec.presetId);
        // The scheme string can embed the preset title as its suffix («Fixed
        // 4-2-3-1 RW/RM — Antonio Conte — Wide Channels») — strip one trailing
        // « — title» duplicate so the line does not say the name twice (#375).
        const duplicateSuffix = ` — ${title}`;
        if (scheme && scheme.endsWith(duplicateSuffix)) {
            scheme = scheme.slice(0, duplicateSuffix.length * -1).trim();
        }
        return scheme ? `${title}. Схема: ${scheme}.` : `${title}.`;
    }

    // Issue #375: secondary recommendation rows collapse into one quiet
    // «Подробнее» disclosure (module-inline styling, no new colors).
    function finalTacticMoreDetailsHtml(rowsHtml) {
        if (!rowsHtml) return '';
        return `<details class="slf-final-tactic-more" style="margin-top:9px;">`
            + `<summary style="cursor:pointer;opacity:.6;font-size:11px;letter-spacing:.4px;text-transform:uppercase;">Подробнее</summary>`
            + `<div style="margin-top:5px;">${rowsHtml}</div></details>`;
    }

    // Match-time preset hints (presentation-only): role grouping + the existing
    // META «use» text + a risk color derived from roleContracts.riskClass,
    // appended to the «Подробнее» rows of the merged recommendation block.
    // Read-only over window.SLFActivePresetRegistry; a preset without a
    // contract renders without hints — this never throws and never touches
    // recommendation logic or scoring.
    const FINAL_HINT_RISK_COLORS = { green: '#75ff75', amber: '#ffd76a', red: '#ff7a7a' };
    const FINAL_HINT_RISK_TONES = {
        very_low: 'green', low: 'green',
        medium: 'amber', medium_high: 'amber',
        high: 'red', very_high: 'red'
    };

    function finalHintRegistry() {
        if (typeof window === 'undefined') return null;
        const registry = window.SLFActivePresetRegistry;
        return registry && registry.roleContracts && typeof registry.roleContracts === 'object' ? registry : null;
    }

    function finalHintTruncate(text, limit) {
        const clean = String(text || '').replace(/\s+/g, ' ').trim();
        return clean.length <= limit ? clean : `${clean.slice(0, limit - 1).trimEnd()}…`;
    }

    function finalHintWhyText(registry, presetId) {
        const use = String(registry.meta?.[presetId]?.use || '').trim();
        if (use) {
            const firstSentence = use.split('. ')[0] || use;
            return finalHintTruncate(firstSentence.length <= 140 ? firstSentence : use, 140);
        }
        const conditions = registry.roleContracts[presetId]?.entryConditions;
        const russian = (Array.isArray(conditions) ? conditions : []).map(String)
            .find(text => /[А-Яа-яЁё]/.test(text));
        return russian ? finalHintTruncate(russian, 140) : '';
    }

    function finalHintPresetTitle(presetId) {
        const title = typeof RecommendationEngine !== 'undefined' && RecommendationEngine.getPresetTitle
            ? RecommendationEngine.getPresetTitle(presetId) : null;
        return title || presetId;
    }

    function finalTacticHintsHtml(snapshot, rec) {
        try {
            const registry = finalHintRegistry();
            if (!registry) return '';

            const ids = [];
            const push = value => {
                const id = String(value || '').trim();
                if (id && !ids.includes(id)) ids.push(id);
            };
            if (rec && rec.base !== 'current_tactic') push(rec.presetId);
            const candidates = Array.isArray(snapshot?.ruleDecision?.candidates) ? snapshot.ruleDecision.candidates : [];
            for (const item of candidates) {
                if (item && !item.vetoed) push(item.preset);
            }
            const hinted = ids.filter(id => Boolean(registry.roleContracts[id]));
            if (!hinted.length) return '';

            const groups = new Map();
            for (const id of hinted) {
                const role = String(registry.roleContracts[id].role || '').trim() || id;
                if (!groups.has(role)) groups.set(role, []);
                groups.get(role).push(id);
            }

            const rows = [];
            for (const [role, presetIds] of groups) {
                const items = presetIds.map(id => {
                    const contract = registry.roleContracts[id];
                    const tone = FINAL_HINT_RISK_TONES[String(contract.riskClass || '').trim()] || '';
                    const color = tone ? FINAL_HINT_RISK_COLORS[tone] : '';
                    const riskDot = color
                        ? ` <span style="color:${color};" title="${etalonEscape(`риск: ${contract.riskClass}`)}">●</span>`
                        : '';
                    const manualMarker = contract.manualOnly
                        ? ' · <span style="color:#8fd3ff;">ручной выбор</span>' : '';
                    const why = finalHintWhyText(registry, id);
                    return `<div style="margin:2px 0 2px 12px;line-height:1.35;">`
                        + `${etalonEscape(finalHintPresetTitle(id))}${riskDot}${manualMarker}`
                        + `${why ? ` — ${etalonEscape(why)}` : ''}</div>`;
                });
                rows.push(`<div style="margin-top:4px;"><span style="opacity:.7;">${etalonEscape(role)}</span>${items.join('')}</div>`);
            }
            return rows.length
                ? `<div style="margin-top:5px;line-height:1.35;font-size:11px;opacity:.9;">`
                    + `<b>Пресеты по ролям:</b>${rows.join('')}</div>`
                : '';
        } catch (_) {
            return ''; // hints are presentation-only — never break the block
        }
    }

    function buildFinalTacticBlockHtml(snapshot, extras = {}) {
        try {
            const rec = snapshot?.ruleDecision?.finalTactic;
            if (!rec || finalTacticSourceMissing(rec)) return null;
            if (!finalTacticApplyVector(rec)) return null;

            const recommendation = rememberFinalTacticRecommendation(snapshot, rec);
            if (!recommendation) return null;

            const state = finalTacticRenderState(snapshot, rec);
            if (typeof STATE !== 'undefined' && STATE) {
                STATE.finalTacticApplyStatus = state?.status === 'already_applied'
                    ? 'already_applied'
                    : (state?.status === 'failed_unverified' ? 'failed_unverified' : 'idle');
                if (STATE.finalTacticApplyStatus !== 'failed_unverified') {
                    STATE.finalTacticApplyToken = recommendation.token;
                }
            }

            const title = '<b style="color:#75ff75;">Рекомендация:</b> ';
            const summary = finalTacticVectorSummary(rec);
            const delta = finalTacticDeltaText(rec, snapshot);
            const provenance = finalTacticProvenanceText(rec);
            const referenceLine = typeof rec.referenceLine === 'string' ? rec.referenceLine : '';
            const insufficientText = finalTacticInsufficientText(rec);
            const notes = Array.isArray(rec.notes) ? rec.notes.filter(Boolean) : [];

            const btnStyle = 'padding:4px 8px;background:#345;color:#fff;border:1px solid #79a;'
                + 'border-radius:3px;cursor:pointer;margin-top:5px;'
                + (state?.disabled ? 'opacity:.55;cursor:not-allowed;' : '');
            const button = `<button id="slf-final-tactic-apply-btn" type="button" data-token="${etalonEscape(recommendation.token)}" data-generation="${etalonEscape(recommendation.generation)}"`
                + ` title="${etalonEscape(state?.title || '')}"`
                + `${state?.disabled ? ' disabled' : ''} style="${btnStyle}">${etalonEscape(state?.label || 'Применить')}</button>`;

            // Always visible: title + Δ + button. Everything secondary lives
            // in the collapsed «Подробнее» row (issue #375).
            const moreRows = `${extras.signalHtml || ''}`
                + `${summary ? `<div>Вектор: ${etalonEscape(summary)}</div>` : ''}`
                + `${provenance ? `<div style="opacity:.9;">${etalonEscape(provenance)}</div>` : ''}`
                + `${referenceLine ? `<div style="opacity:.9;">${etalonEscape(referenceLine)}</div>` : ''}`
                + `${insufficientText ? `<div>Эталон: недостаточно данных${insufficientText ? ` (${etalonEscape(insufficientText)})` : ''}</div>` : ''}`
                + `${notes.length ? `<div style="opacity:.9;">Совет: ${etalonEscape(notes.join('; '))}</div>` : ''}`
                + `${extras.decisionHtml || ''}${extras.candidateHtml || ''}`
                + finalTacticHintsHtml(snapshot, rec);

            // #523: the mismatch verdict rides ABOVE the Δ line, prominent.
            // No mismatch → empty string, markup stays byte-identical.
            const mismatchMessage = (typeof snapshot?.ruleDecision?.tacticMismatch?.message === 'string'
                && snapshot.ruleDecision.tacticMismatch.message)
                ? snapshot.ruleDecision.tacticMismatch.message : '';
            return `<div style="line-height:1.4;margin-top:5px;border-top:1px solid #333;padding-top:5px;">`
                + `${title}${etalonEscape(buildFinalTacticTitle(rec))}`
                + `${mismatchMessage ? `<div style="color:#ffd76a;font-weight:bold;">${etalonEscape(mismatchMessage)}</div>` : ''}`
                + `${delta ? `<div>Δ: ${etalonEscape(delta)}</div>` : ''}`
                + `${button}${finalTacticMoreDetailsHtml(moreRows)}</div>`;
        } catch (_) {
            return null;
        }
    }

    async function applyFinalTactic(btn) {
        if (typeof STATE === 'undefined' || !STATE) return;
        const rec = STATE.finalTacticRecommendation;

        // #523 A3/A4: fail-closed stale recheck (token, generation, game,
        // controls incl. priority, ownership, terminal status) before ANY
        // bridge call. The clicked button is disabled and logged honestly.
        if (finalTacticStaleReason(btn, rec)) {
            if (btn) {
                btn.disabled = true;
                btn.textContent = 'Данные устарели — ↻ Подсказка';
            }
            UI.addParserLog('Рекомендация: данные устарели — обновите подсказку (↻ Подсказка)');
            return;
        }
        if (STATE.tacticControlBridgeApplyInProgress) {
            UI.addParserLog('Рекомендация: применение тактики уже выполняется — подождите');
            return;
        }

        // The merged vector carries all 14 controls + priority; the source
        // names the etalon ids and the base preset/current tactic.
        const token = rec.token;
        const source = rec.source;
        STATE.finalTacticApplyStatus = 'applying';
        STATE.finalTacticApplyToken = token;
        setRecommendationButtonsState(token, 'Применяю…', true, btn);

        let result = null;
        try {
            result = await STATE.tacticControlBridge.applyTacticObject(rec.vector, { strict: true, source });
        } catch (error) {
            console.error('[SLF] Final tactic apply failed', error);
            result = { ok: false, reason: 'exception', failures: [], mismatches: [], rolledBack: false };
        }

        const reenableAfterRollbackNote = () => {
            // Keep the rollback notice visible for 5s, then restore the idle
            // buttons token-wide if this token is still the current one.
            setTimeout(() => {
                if (STATE.finalTacticApplyStatus === 'failed_rolled_back'
                    && STATE.finalTacticRecommendation?.token === token) {
                    setRecommendationButtonsState(token, 'Применить', false, btn);
                }
            }, 5000);
        };

        if (result?.ok && !result.failures?.length && !result.mismatches?.length) {
            STATE.finalTacticApplyStatus = 'applied';
            STATE.finalTacticApplyToken = token;
            setRecommendationButtonsState(token, 'Применено ✓', true, btn);
            // #523: the sibling LLM action is invalidated by a rule apply.
            disableLlmAnswerButtons();
            UI.addParserLog('Рекомендация применена (readback подтверждён)');
            UI.updateParserStatus('Рекомендация применена (readback подтверждён)');
            return;
        }

        const reason = String(result?.reason || 'unknown');
        const applicationStatus = String(result?.applicationStatus || '');
        const failureKeys = (Array.isArray(result?.failures) ? result.failures : []).join(', ');

        if (reason === 'preflight_failed') {
            // Nothing was changed — allow an immediate retry.
            STATE.finalTacticApplyStatus = 'failed_rolled_back';
            STATE.finalTacticApplyToken = token;
            setRecommendationButtonsState(token, 'Применить', false, btn);
            UI.addParserLog(`Не удалось: нет элементов ${failureKeys || '?'} — ничего не менялось`);
            UI.updateParserStatus('Рекомендация: предпроверка не пройдена, ничего не менялось');
            return;
        }

        if (reason === 'post_apply_rolled_back' || reason === 'exception_rolled_back'
            || applicationStatus === 'apply_failed_rolled_back') {
            STATE.finalTacticApplyStatus = 'failed_rolled_back';
            STATE.finalTacticApplyToken = token;
            setRecommendationButtonsState(token, 'Отклонено — откачено', true, btn);
            UI.addParserLog('Изменение отклонено страницей, тактика откачена');
            UI.updateParserStatus('Изменение отклонено страницей, тактика откачена');
            reenableAfterRollbackNote();
            return;
        }

        if (reason === 'rollback_unverified' || applicationStatus === 'apply_failed_unverified') {
            // Unsafe state: keep ALL same-token buttons disabled until a
            // fresh recommendation generation/token replaces them.
            STATE.finalTacticApplyStatus = 'failed_unverified';
            STATE.finalTacticApplyToken = token;
            setRecommendationButtonsState(token, '⚠ Откат не подтверждён', true, btn);
            UI.addParserLog('⚠ Откат не подтверждён — проверьте тактику вручную');
            UI.updateParserStatus('⚠ Откат не подтверждён — проверьте тактику вручную');
            return;
        }

        if (reason === 'apply_in_progress') {
            STATE.finalTacticApplyStatus = 'idle';
            STATE.finalTacticApplyToken = token;
            setRecommendationButtonsState(token, 'Применить', false, btn);
            UI.addParserLog('Рекомендация: применение тактики уже выполняется — попробуйте ещё раз');
            return;
        }

        STATE.finalTacticApplyStatus = 'failed_rolled_back';
        STATE.finalTacticApplyToken = token;
        setRecommendationButtonsState(token, 'Применить', false, btn);
        UI.addParserLog(`Рекомендация: применение не подтверждено (${reason})`);
        UI.updateParserStatus('Рекомендация: применение не подтверждено');
    }

    function bindFinalTacticApplyDelegation() {
        if (typeof document === 'undefined' || document.__slfFinalTacticApplyDelegation) return;
        document.__slfFinalTacticApplyDelegation = true;
        document.addEventListener('click', event => {
            const btn = event?.target?.closest ? event.target.closest('#slf-final-tactic-apply-btn') : null;
            if (btn) {
                void applyFinalTactic(btn);
                return;
            }
            // #523 A2: the LLM answer's local rule button reuses the same
            // token-bound apply path. Separate closest() call — harnesses
            // mock exact selectors.
            const ruleBtn = event?.target?.closest ? event.target.closest('#slf-rule-recommend-apply-btn') : null;
            if (ruleBtn) void applyFinalTactic(ruleBtn);
        });
    }

    // Knowledge-pack provenance (specs/381): one display-only line under the
    // coach heading attributing the DISPLAYED preset (final merged action,
    // not blindly the original winner) to matched knowledge-pack seed rules.
    // Seed priors are labeled hypotheses, not outcome evidence. Read-only:
    // a completed pack fetch affects the NEXT hint, never this render.
    function resolveDisplayedKnowledgePreset(snapshot, primaryPresetName) {
        const finalTactic = snapshot?.ruleDecision?.finalTactic;
        if (finalTactic && finalTactic.base !== 'current_tactic' && finalTactic.presetId) return String(finalTactic.presetId);
        return resolveRecommendedPresetName(snapshot, primaryPresetName);
    }

    function buildKnowledgeProvenanceHtml(snapshot, primaryPresetName) {
        let matched = false;
        let canonLabel = '';
        try {
            const decision = snapshot?.ruleDecision || null;
            // #477: a matched canon row is the authority the hint displays, so
            // the knowledge attribution follows that row — not the preset that
            // only supplied the base/defense/attack controls. base/presetId
            // stay untouched; this is display attribution only.
            const canon = decision?.finalTactic?.canon;
            if (canon && canon.status === 'matched') {
                const variant = canon.variant == null ? '' : ` · вариант ${canon.variant}`;
                const situation = typeof canon.situationText === 'string' && canon.situationText
                    ? ` · ${canon.situationText}`
                    : '';
                canonLabel = `База: канон №${canon.id}${variant}${situation}`;
            }
            if (!canonLabel) {
                const preset = resolveDisplayedKnowledgePreset(snapshot, primaryPresetName);
                // Prefer the decision's OWN computed adjustment (same-decision data):
                // the candidate parts carry the boundedEvidenceAdjustment the policy
                // actually applied. This never diverges from the decision, unlike a
                // live re-evaluation on the raw moment.context (whose normalized
                // fields — e.g. signal-derived underPressure — can differ). Fall back
                // to a live assessment only when the candidate parts are unavailable.
                const candidate = Array.isArray(decision?.candidates)
                    ? decision.candidates.find(item => item && item.preset === preset)
                    : null;
                if (candidate && candidate.parts && typeof candidate.parts.boundedEvidenceAdjustment === 'number') {
                    matched = candidate.parts.boundedEvidenceAdjustment !== 0;
                } else {
                    const registry = typeof window !== 'undefined' ? window.SLFActivePresetRegistry : null;
                    const assessment = registry && typeof registry.knowledgeAssessment === 'function'
                        ? registry.knowledgeAssessment({
                            preset,
                            situation: decision?.situation || decision?.moment?.context?.gameMode || '',
                            context: decision?.moment?.context || null
                        })
                        : null;
                    matched = Boolean(assessment && assessment.source === 'seed'
                        && Array.isArray(assessment.ruleIds) && assessment.ruleIds.length > 0);
                }
            }
        } catch (_) {
            matched = false; // attribution unavailable → none-variant
            canonLabel = '';
        }
        const label = canonLabel || (matched ? 'База: seed (гипотеза)' : 'База: нет совпавших данных');
        return `<div style="line-height:1.4;opacity:.85;">${etalonEscape(label)}</div>`;
    }

    function patchCompactCoachMode() {
        if (typeof RecommendationEngine === 'undefined' || RecommendationEngine.__compactCoachModePatchedV4) return;

        RecommendationEngine.compactPlan = function compactCoachPlan(plan, snapshot, primaryPresetName = '') {
            const clean = this.normalizePlan(plan);
            const context = buildCompactContext(snapshot);
            const signalText = pickGeneratorSignals(clean.developer).join(' ');
            const actionText = buildRecommendedAction(snapshot, primaryPresetName);
            const decisionText = buildDecisionExplanation(snapshot);
            const candidateText = buildCandidateSummary(snapshot);
            // #350: one merged «Рекомендация» block (preset base + etalon
            // overrides + ONE apply button). Falls back to the legacy
            // «Действие» row when the merge layer is unavailable.
            // Issue #375: secondary rows collapse into «Подробнее» in both paths.
            const extras = {
                signalHtml: signalText ? `<div style="line-height:1.4;margin-top:5px;"><b style="color:#c8ff7a;">Сигналы:</b> ${this.escapeHtml(signalText)}</div>` : '',
                decisionHtml: decisionText ? `<div style="line-height:1.4;margin-top:5px;"><b style="color:#ffd76a;">Решение:</b> ${this.escapeHtml(decisionText)}</div>` : '',
                candidateHtml: candidateText ? `<div style="line-height:1.4;margin-top:5px;opacity:.85;"><b>Кандидаты:</b> ${this.escapeHtml(candidateText)}</div>` : ''
            };
            const finalTacticHtml = buildFinalTacticBlockHtml(snapshot, extras);
            const fallbackMoreHtml = finalTacticHtml === null
                ? finalTacticMoreDetailsHtml(`${extras.signalHtml}${extras.decisionHtml}${extras.candidateHtml}`)
                : '';
            const knowledgeProvenanceHtml = buildKnowledgeProvenanceHtml(snapshot, primaryPresetName);

            return `
                <div data-slf-rec-priority="1" data-slf-rec-section="combined" style="margin:5px 0;background:#151515;border:1px solid #444;border-radius:5px;color:#ddd;padding:9px;">
                    <div style="font-weight:bold;color:#75ff75;text-align:center;margin-bottom:7px;">Подсказка</div>
                    ${knowledgeProvenanceHtml}
                    ${context ? `<div style="line-height:1.4;"><b style="color:#8fd3ff;">Ситуация:</b> ${this.escapeHtml(context)}</div>` : ''}
                    ${finalTacticHtml !== null
                        ? finalTacticHtml
                        : `<div style="line-height:1.4;margin-top:5px;"><b style="color:#75ff75;">Действие:</b> ${this.escapeHtml(actionText)}</div>${fallbackMoreHtml}`}
                </div>`;
        };

        RecommendationEngine.__compactCoachModePatched = true;
        RecommendationEngine.__compactCoachModePatchedV2 = true;
        RecommendationEngine.__compactCoachModePatchedV3 = true;
        RecommendationEngine.__compactCoachModePatchedV4 = true;
    }

    function resetManualRecommendationState() {
        if (typeof STATE === 'undefined') return;
        STATE.recommendationFreeze = null;
        // Keep pendingPresetEvent until the target generation window is reached.
    }

    function submitManualTelemetry(snapshot) {
        if (typeof SnapshotEngine?.submitManualTelemetry !== 'function') return;
        SnapshotEngine.submitManualTelemetry(snapshot, GENERATOR_VERSION);
    }

    function buildManualRecommendationHtml(snapshot) {
        if (typeof RecommendationEngine === 'undefined') {
            return '<div style="padding:7px 9px;background:#181818;border:1px solid #444;border-radius:5px;color:#ddd;">RecommendationEngine недоступен.</div>';
        }

        return RecommendationEngine.make(snapshot);
    }

    function rememberManualRecommendation(html, snapshot) {
        if (typeof STATE === 'undefined' || typeof RecommendationEngine === 'undefined') return;
        if (RecommendationEngine.isPlaceholderHtml && RecommendationEngine.isPlaceholderHtml(html)) return;

        STATE.lastRecommendationHtml = html;
        STATE.lastRecommendationSnapshot = snapshot;
        STATE.lastRuleDecision = snapshot?.ruleDecision || STATE.lastRuleDecision || null;
        STATE.lastRecommendationMeta = {
            schema: 'slf_manual_hint_render_v2',
            savedAt: Date.now(),
            gameId: snapshot?.gameId || MatchStateParser.getGameId(),
            bucket: snapshot?.bucket || '',
            minute: snapshot?.minute ?? null,
            source: 'manual_hint_button',
            generatorVersion: GENERATOR_VERSION,
            recommendedPreset: snapshot?.ruleDecision?.action?.preset || null,
            confidence: snapshot?.ruleDecision?.confidence || null,
            margin: snapshot?.ruleDecision?.margin ?? null
        };
    }

    async function renderManualRecommendation() {
        resetManualRecommendationState();

        const snapshot = normalizeForeignSnapshot(SnapshotEngine.build());
        if (!snapshot) return;

        snapshot.recommendationSource = 'manual_hint_button';
        snapshot.manualRecommendationRefresh = true;
        snapshot.generatorVersion = GENERATOR_VERSION;

        if (typeof STATE !== 'undefined' && STATE.tacticalLabRuntime?.checkpoint && snapshot.matchOwnership !== 'foreign') {
            await STATE.tacticalLabRuntime.checkpoint('manual_hint', snapshot);
        }

        if (typeof SnapshotEngine !== 'undefined' && SnapshotEngine.rememberManualSnapshot) {
            SnapshotEngine.rememberManualSnapshot(snapshot);
        }

        const el = document.getElementById('slf-parser-recommendation');
        // Build the scored recommendation before sending telemetry so the same snapshot
        // contains candidate scores, veto reasons, vectors and confidence.
        const html = buildManualRecommendationHtml(snapshot);
        if (el) el.innerHTML = html;
        // The panel redraw wipes the chat node with the rest of the content;
        // re-mount it from STATE so the dialogue survives the refresh.
        mountLlmChatWindow();
        rememberManualRecommendation(html, snapshot);
        submitManualTelemetry(snapshot);

        if (typeof STATE !== 'undefined' && STATE.tacticalLabRuntime?.mountUI && snapshot.matchOwnership !== 'foreign') {
            await STATE.tacticalLabRuntime.mountUI(snapshot);
        }

        UI.addParserLog('Подсказка обновлена по текущему snapshot');
        UI.updateParserStatus('Подсказка обновлена вручную');
    }

    function mountManualButton() {
        if (!location.pathname.includes('/game.php')) return;
        const panel = document.getElementById('slf-match-parser-panel');
        if (!panel || document.getElementById('slf-llm-second-opinion-btn')) return;

        // Ф2a (#441): the manual hint button is hidden from the UI; the rule
        // ladder stays internal as the LLM's structured input. The LLM button
        // is the single primary entry and mounts on its own — its presence no
        // longer depends on the manual button being rendered.
        const llmBtn = document.createElement('button');
        llmBtn.id = 'slf-llm-second-opinion-btn';
        llmBtn.type = 'button';
        llmBtn.textContent = '🤖 LLM';
        llmBtn.title = 'Второе мнение от LLM по текущему состоянию матча. Только совет — тактика применяется только по явному клику.';
        llmBtn.style.cssText = 'padding:5px 8px;background:#254;color:#fff;border:1px solid #4a7;border-radius:3px;cursor:pointer;';
        llmBtn.onclick = () => runLlmSecondOpinionButton();

        const status = document.getElementById('slf-parser-status');
        panel.insertBefore(llmBtn, status || null);
    }

    // Server-side advisor failure kinds (vps/api/advisor.py messages_by_kind).
    // The API layer carries the body's errorKind on the error object; the UI
    // must surface the real cause instead of guessing from the HTTP status.
    const LLM_ADVISOR_ERROR_KIND_TEXT = {
        rate_limited: 'LLM перегружен (лимит провайдера), попробуйте позже',
        network: 'LLM-провайдер недоступен (сеть), попробуйте позже',
        upstream_error: 'LLM-провайдер временно ошибается, попробуйте позже',
        upstream_rejected: 'запрос отклонён LLM-провайдером',
        invalid_answer: 'LLM вернул невалидный ответ, попробуйте ещё раз',
        empty_answer: 'модель вернула пустой ответ, попробуйте ещё раз',
        misconfigured: 'advisor сконфигурирован неверно (SLF_ADVISOR_PROXY), обратитесь к администратору'
    };

    // #471: a truncated-empty reply (finishReason=length) is its own honest
    // cause — the generic empty_answer text would hide the exhausted limit.
    const LLM_EMPTY_ANSWER_LENGTH_TEXT = 'Модель исчерпала лимит ответа и ничего не вернула. Попробуйте ещё раз.';

    function llmSecondOpinionErrorText(error) {
        const status = error && error.status;
        const serverKind = error && error.errorKind;
        if (serverKind === 'empty_answer' && error && error.finishReason === 'length') {
            return LLM_EMPTY_ANSWER_LENGTH_TEXT;
        }
        if (typeof serverKind === 'string'
            && Object.prototype.hasOwnProperty.call(LLM_ADVISOR_ERROR_KIND_TEXT, serverKind)) {
            return LLM_ADVISOR_ERROR_KIND_TEXT[serverKind];
        }
        if (error && typeof error.serverError === 'string' && error.serverError.trim()) {
            return error.serverError;
        }
        if (error && error.kind === 'timeout') return 'Таймаут запроса к LLM (35 с)';
        if (error && error.kind === 'network') return 'Сервер недоступен';
        if (status === 503) return 'LLM-советник не настроен на сервере или перегружен';
        if (status === 502) return 'LLM вернул невалидный ответ';
        if (status === 400) return 'Некорректный запрос к советнику';
        return `Ошибка советника${status ? ` (HTTP ${status})` : ''}`;
    }

    // #471: «Повторить» for the chat answer area — appended to the chat-path
    // failure answer only. While a request is in flight the whole answer node
    // is replaced by «Думает…» (the control disappears); on the next failure
    // the node is mounted again with a fresh, enabled button.
    function llmChatRetryHtml(answerHtml) {
        const btn = '<button id="slf-llm-chat-retry" type="button"'
            + ' style="margin-left:6px;padding:2px 8px;background:#254;color:#fff;border:1px solid #4a7;border-radius:3px;cursor:pointer;font-size:12px;">Повторить</button>';
        const close = answerHtml.lastIndexOf('</div>');
        if (close === -1) return answerHtml + btn;
        return answerHtml.slice(0, close) + btn + answerHtml.slice(close);
    }

    async function requestLlmSecondOpinion(freshSnapshot, dialog, options = {}) {
        if (typeof LLMSecondOpinion === 'undefined' || typeof Api === 'undefined') return null;
        const settings = options && typeof options === 'object' ? options : {};
        // #461: in partial mode a stale STATE.lastRuleDecision must never stand
        // in for the current state — the request goes out with ruleDecision:null.
        const partial = settings.partial === true;
        // #471: the chat path marks its failures with a «Повторить» control.
        const chat = settings.chat === true;
        // #523 A3: generation captured for this request (the fresh path bumps
        // it before preflight and passes it down; direct callers capture the
        // current generation). A late response whose generation moved on —
        // or whose rule token was applied/applying/unverified-locked while
        // the advisor was in flight — is dropped, never mounted.
        const requestGeneration = (settings.generation !== undefined && settings.generation !== null)
            ? settings.generation : ensureRecommendationGeneration();
        const isLateAnswer = () => {
            if (String(requestGeneration) !== String(ensureRecommendationGeneration())) return true;
            const recNow = (typeof STATE !== 'undefined' && STATE) ? STATE.finalTacticRecommendation : null;
            return !!(recNow && STATE.finalTacticApplyToken === recNow.token
                && (STATE.finalTacticApplyStatus === 'applied' || STATE.finalTacticApplyStatus === 'applying'
                    || STATE.finalTacticApplyStatus === 'failed_unverified'));
        };
        const snapshot = freshSnapshot
            || (typeof STATE !== 'undefined' && STATE.lastRecommendationSnapshot)
            || null;
        const ruleDecision = partial
            ? null
            : ((snapshot && snapshot.ruleDecision)
                || (typeof STATE !== 'undefined' ? STATE.lastRuleDecision : null)
                || null);
        const registry = (typeof window !== 'undefined' && window.SLFActivePresetRegistry) || null;
        // #465: the current slider vector (14 controls + priority) lets the
        // advisor propose fine-grained «adjust» changes. Absence is honest:
        // buildPayload omits the key and the prompt then allows switch only.
        const currentControls = safeGetCurrentTactic();
        const payload = LLMSecondOpinion.buildPayload({ snapshot, ruleDecision, registry, dialog, currentControls });
        if (!payload) {
            LLMSecondOpinion.mountAnswer(LLMSecondOpinion.renderAnswer({
                available: false,
                error: 'Недостаточно данных: правило не дало решения или каталог пресетов пуст'
            }, { partial }));
            return null;
        }
        LLMSecondOpinion.mountAnswer('<div id="slf-llm-second-opinion-answer" style="margin:5px 0;background:#181818;border:1px dashed #555;border-radius:5px;color:#999;padding:7px 9px;font-size:12px;">🤖 Думает…</div>');
        try {
            const rawAnswer = await LLMSecondOpinion.requestSecondOpinion(payload);
            // #491: project the answer exactly once, immediately after the
            // request and before any mount. For protected (own-team) targets the
            // model prose is replaced by a locally composed explanation; the
            // SAME projected object feeds the panel, the chat history and the
            // next request.
            const answer = LLMSecondOpinion.projectAnswer(rawAnswer, {
                snapshot,
                ruleDecision,
                payload,
                partial
            });
            if (isLateAnswer()) {
                UI.addParserLog('Совет LLM: ответ пришёл поздно (данные устарели) — не показан');
                return null;
            }
            // #523 A2: local rule-apply button only for an owned actionable
            // mismatch whose token is still idle/valid at mount time.
            let ruleAction = buildRuleAction(snapshot);
            if (!ruleAction && ruleDecision && ruleDecision.tacticMismatch) {
                ruleAction = buildRuleAction(Object.assign({}, snapshot || {}, { ruleDecision }));
            }
            if (typeof STATE !== 'undefined' && STATE) STATE.llmAnswerGeneration = requestGeneration;
            LLMSecondOpinion.mountAnswer(LLMSecondOpinion.renderAnswer(answer, { partial, payload, ruleAction, generation: requestGeneration }));
            return answer || null;
        } catch (error) {
            if (isLateAnswer()) {
                UI.addParserLog('Совет LLM: ответ пришёл поздно (данные устарели) — не показан');
                return null;
            }
            console.error('[SLF] LLM second opinion request failed', error);
            const errorHtml = LLMSecondOpinion.renderAnswer({
                available: false,
                error: llmSecondOpinionErrorText(error)
            }, { partial, payload });
            // #471: only the chat path gets «Повторить» — the one-shot button
            // has no dialogue to resend.
            LLMSecondOpinion.mountAnswer(chat ? llmChatRetryHtml(errorHtml) : errorHtml);
            return null;
        }
    }

    // Phase 1 (#459): per-match dialogue kept in STATE so it survives panel
    // redraws. Mirrors the server caps (≤20 turns, ≤500 chars per turn).
    let llmChatBusy = false;

    function llmDialogTurnCap() {
        return (typeof LLMSecondOpinion !== 'undefined' && LLMSecondOpinion.MAX_DIALOG_TURNS) || 20;
    }

    function llmDialogForGame(gameId) {
        if (typeof STATE === 'undefined' || !STATE) return [];
        // No gameId -> no dialogue: a shared placeholder key would mix
        // different matches together and send dialogue with gameId:null.
        const key = gameId ? String(gameId) : '';
        if (!key) return [];
        if (!STATE.llmDialogByGame || typeof STATE.llmDialogByGame !== 'object') {
            STATE.llmDialogByGame = {};
        }
        const turns = Array.isArray(STATE.llmDialogByGame[key]) ? STATE.llmDialogByGame[key] : [];
        STATE.llmDialogByGame[key] = turns;
        return turns;
    }

    function rememberLlmDialogTurn(gameId, role, text, ts) {
        if (!gameId) return []; // nothing is stored without a real gameId
        const turns = llmDialogForGame(gameId);
        const turnCap = llmDialogTurnCap();
        const charCap = (typeof LLMSecondOpinion !== 'undefined' && LLMSecondOpinion.MAX_DIALOG_TURN_CHARS) || 500;
        turns.push({
            role: role === 'assistant' ? 'assistant' : 'user',
            text: String(text || '').trim().slice(0, charCap),
            ts: typeof ts === 'number' ? ts : Date.now()
        });
        while (turns.length > turnCap) turns.shift();
        return turns.slice();
    }

    function currentLlmGameId() {
        const last = (typeof STATE !== 'undefined' && STATE.lastRecommendationSnapshot) || null;
        if (last && last.gameId) return String(last.gameId);
        try {
            if (typeof SnapshotEngine !== 'undefined' && typeof SnapshotEngine.build === 'function') {
                const snapshot = SnapshotEngine.build();
                if (snapshot && snapshot.gameId) return String(snapshot.gameId);
            }
        } catch (_) {
            // No snapshot: the chat renders empty and sending is refused.
        }
        return '';
    }

    function wireLlmChatControls() {
        const send = document.getElementById('slf-llm-chat-send');
        // Direct handler (the node is freshly mounted) — same delegation-free
        // pattern as the LLM button; the promise is returned for testability.
        if (send) send.onclick = () => sendLlmChatTurn();
    }

    function renderLlmChatWindow(gameId) {
        if (typeof LLMSecondOpinion === 'undefined' || typeof LLMSecondOpinion.renderChat !== 'function') return;
        const turns = llmDialogForGame(gameId || currentLlmGameId());
        LLMSecondOpinion.mountChat(LLMSecondOpinion.renderChat({ turns, busy: llmChatBusy }));
        wireLlmChatControls();
    }

    function mountLlmChatWindow() {
        if (typeof document === 'undefined') return;
        if (typeof location !== 'undefined' && !location.pathname.includes('/game.php')) return;
        if (!document.getElementById('slf-parser-recommendation')) return;
        renderLlmChatWindow();
    }

    // One chat turn = one advisor request carrying the WHOLE accumulated
    // dialogue. The answer still renders through the unchanged renderAnswer
    // (with the «Применить пресет» button) — nothing is applied automatically.
    // #483: send/retry/button share one guarded transaction that refreshes the
    // match data before the payload is built.

    // User-facing text for a preflight (refresh/validation) failure. Advisor
    // dispatch failures keep their own classification in requestLlmSecondOpinion.
    function llmRefreshErrorText(error) {
        const kind = error && error.kind;
        switch (kind) {
            case 'not_started':
                return 'Матч ещё не начался — советник пока недоступен.';
            case 'finished':
                return 'Матч завершён — live-советы недоступны.';
            case 'stale_tactic':
                return LLM_REFRESH_STALE_TACTIC_TEXT;
            case 'paused':
                return 'Матч на паузе или статус недоступен. Обновите страницу и повторите попытку.';
            default:
                return LLM_REFRESH_FAILED_TEXT;
        }
    }

    function llmRefreshRetryable(error) {
        const kind = error && error.kind;
        return kind !== 'not_started' && kind !== 'finished';
    }

    function currentMatchId() {
        try {
            return typeof MatchStateParser !== 'undefined' && typeof MatchStateParser.getGameId === 'function'
                ? String(MatchStateParser.getGameId() || '')
                : '';
        } catch (_) {
            return '';
        }
    }

    function llmControlsSignature(tactic) {
        try { return JSON.stringify(tactic || null); } catch (_) { return ''; }
    }

    function currentForeignTargetSignature() {
        const selector = typeof document !== 'undefined' ? document.getElementById('slf-foreign-match-target') : null;
        return selector ? String(selector.value || '') : '';
    }

    function setLlmControlsBusy(busy) {
        if (typeof document === 'undefined') return;
        for (const [id, prop] of [
            ['slf-llm-second-opinion-btn', 'disabled'],
            ['slf-llm-chat-send', 'disabled'],
            ['slf-llm-chat-input', 'disabled']
        ]) {
            const node = document.getElementById(id);
            if (node) node[prop] = busy === true;
        }
    }

    function mountPreflightFailure(error, chat) {
        if (typeof LLMSecondOpinion === 'undefined') return;
        const html = LLMSecondOpinion.renderAnswer({
            available: false,
            error: llmRefreshErrorText(error)
        });
        LLMSecondOpinion.mountAnswer(chat && llmRefreshRetryable(error) ? llmChatRetryHtml(html) : html);
    }

    // #483 preflight: ONE fresh observation -> validated snapshot -> rules.
    // Everything here is synchronous with respect to the guard acquired by the
    // caller (no stale fallback, no cached snapshot).
    async function llmAdvisorPreflight(gameId) {
        const observation = await SnapshotEngine.fetchFreshObservation({ gameId, timeoutMs: LLM_REFRESH_TIMEOUT_MS });
        if (!observation || String(observation.gameId) !== gameId) {
            throw slfMatchRefreshError('identity_mismatch', 'identity changed after refresh');
        }
        // Recheck the URL identity before any build side effects.
        if (currentMatchId() !== gameId) {
            throw slfMatchRefreshError('identity_mismatch', 'match changed during refresh');
        }

        const controlsBefore = llmControlsSignature(safeGetCurrentTactic());
        const targetBefore = currentForeignTargetSignature();

        const snapshot = normalizeForeignSnapshot(SnapshotEngine.build(observation));
        if (!snapshot || String(snapshot.gameId || '') !== gameId) {
            throw slfMatchRefreshError('identity_mismatch', 'snapshot identity mismatch');
        }
        snapshot.recommendationSource = 'llm_second_opinion';
        snapshot.generatorVersion = GENERATOR_VERSION;

        if (typeof STATE !== 'undefined' && STATE.tacticalLabRuntime?.checkpoint && snapshot.matchOwnership !== 'foreign') {
            await STATE.tacticalLabRuntime.checkpoint('llm_second_opinion', snapshot);
        }
        // Never continue into a different match after the checkpoint await.
        if (currentMatchId() !== gameId) {
            throw slfMatchRefreshError('identity_mismatch', 'match changed during checkpoint');
        }

        // Rules run on the fresh snapshot; the payload then reads the live
        // controls. If controls or the selected foreign side moved across the
        // checkpoint, rules and payload would describe different tactics/sides.
        const recommendationHtml = buildManualRecommendationHtml(snapshot);
        const partial = !snapshot.ruleDecision;

        const controlsAfter = llmControlsSignature(safeGetCurrentTactic());
        const targetAfter = currentForeignTargetSignature();
        if (controlsAfter !== controlsBefore || targetAfter !== targetBefore) {
            throw slfMatchRefreshError('stale_tactic', 'tactics changed during refresh');
        }
        return { snapshot, partial, recommendationHtml };
    }

    let llmRefreshBusy = false;

    // Shared guarded transaction used by the button, chat send and chat retry.
    // Guarantees: one advisor POST at most, no cached answer on refresh failure,
    // no duplicate dialogue turn, guard released in `finally`.
    async function requestLlmSecondOpinionFresh(options = {}) {
        const settings = options && typeof options === 'object' ? options : {};
        const mode = settings.mode === 'send' || settings.mode === 'retry' ? settings.mode : 'button';
        const chat = mode !== 'button';
        const dialog = Array.isArray(settings.dialog) ? settings.dialog.slice() : [];
        if (typeof LLMSecondOpinion === 'undefined' || typeof SnapshotEngine === 'undefined') return null;

        // Single guard for button + send + retry; acquired before any await.
        if (llmRefreshBusy || llmChatBusy) return null;
        const gameId = settings.gameId != null && String(settings.gameId) !== ''
            ? String(settings.gameId)
            : currentMatchId();
        if (!gameId) {
            LLMSecondOpinion.mountAnswer(LLMSecondOpinion.renderAnswer({
                available: false,
                error: 'Диалог доступен только на странице матча'
            }));
            return null;
        }

        llmRefreshBusy = true;
        llmChatBusy = true;
        // #523 A3: bump the shared generation BEFORE preflight and invalidate
        // the previous generation's actions (rule slot + all apply buttons).
        const requestGeneration = ensureRecommendationGeneration() + 1;
        if (typeof STATE !== 'undefined' && STATE) STATE.recommendationGeneration = requestGeneration;
        disablePreviousRecommendationActions();
        setLlmControlsBusy(true);
        renderLlmChatWindow(gameId);
        try {
            let preflight;
            try {
                preflight = await llmAdvisorPreflight(gameId);
            } catch (error) {
                console.error('[SLF] LLM fresh-data refresh failed', error);
                mountPreflightFailure(error, chat);
                return null;
            }

            // #523 A1: mount the preflight-built rule hint into its slot
            // right after preflight success (visible even if the advisor
            // request later fails). Only for an owned actionable mismatch;
            // otherwise ensure no stale slot remains. No second
            // make/preflight/checkpoint/telemetry run.
            if (preflight.snapshot?.ruleDecision?.tacticMismatch
                && preflight.snapshot.ruleDecision.finalTactic?.vector
                && preflight.snapshot.matchOwnership !== 'foreign') {
                mountRuleRecommendationSlot(preflight.recommendationHtml);
            } else {
                clearRuleRecommendationSlot();
            }

            // Separate stage: the advisor's own error classification (inside
            // requestLlmSecondOpinion) is preserved unchanged.
            const answer = await requestLlmSecondOpinion(preflight.snapshot, dialog, {
                partial: preflight.partial,
                chat,
                generation: requestGeneration
            });
            if (chat && answer && answer.available === true) {
                const summary = typeof answer.reason === 'string' && answer.reason.trim()
                    ? answer.reason
                    : `${answer.presetLabel || answer.preset || 'совет'} (уверенность: ${answer.confidence || '?'})`;
                rememberLlmDialogTurn(gameId, 'assistant', summary, Date.now());
            }
            return answer;
        } finally {
            llmRefreshBusy = false;
            llmChatBusy = false;
            setLlmControlsBusy(false);
            // No late mount in a different game.
            if (currentMatchId() === gameId) renderLlmChatWindow(gameId);
        }
    }

    async function runLlmSecondOpinionButton() {
        try {
            await requestLlmSecondOpinionFresh({ mode: 'button' });
        } catch (error) {
            console.error('[SLF] LLM second opinion failed', error);
        }
    }

    async function sendLlmChatTurn() {
        if (llmRefreshBusy || llmChatBusy) return null;
        if (typeof LLMSecondOpinion === 'undefined' || typeof SnapshotEngine === 'undefined') return null;
        const input = document.getElementById('slf-llm-chat-input');
        const text = input && typeof input.value === 'string' ? input.value.trim() : '';
        if (!text) return null; // blank input is ignored
        const gameId = currentMatchId();
        if (!gameId) {
            // Without a match id the dialogue would be shared across matches
            // and sent with gameId:null — refuse honestly, store nothing.
            LLMSecondOpinion.mountAnswer(LLMSecondOpinion.renderAnswer({
                available: false,
                error: 'Диалог доступен только на странице матча'
            }));
            return null;
        }
        // Record the user turn exactly once, before the refresh; a failed
        // refresh keeps it so «Повторить» can resend the same dialogue.
        const dialog = rememberLlmDialogTurn(gameId, 'user', text, Date.now());
        if (input) input.value = '';
        return requestLlmSecondOpinionFresh({ mode: 'send', gameId, dialog });
    }

    // #471/#483: explicit retry of the LAST dialogue — the stored turns go out
    // as-is, no new user turn is appended (a retry never duplicates the user's
    // words). Same guard and render path as a normal send.
    async function retryLlmChatTurn() {
        if (llmRefreshBusy || llmChatBusy) return null;
        if (typeof LLMSecondOpinion === 'undefined' || typeof SnapshotEngine === 'undefined') return null;
        const gameId = currentMatchId();
        if (!gameId) return null; // no match id -> nothing to resend
        const dialog = llmDialogForGame(gameId).slice();
        if (!dialog.length || dialog[dialog.length - 1].role !== 'user') {
            // Retry only makes sense after a failed send: the last stored
            // turn must be the unanswered user remark.
            return null;
        }
        return requestLlmSecondOpinionFresh({ mode: 'retry', gameId, dialog });
    }

    // #523 A3: an LLM answer button carries the generation of the request
    // that mounted it. If the shared generation has moved on, the answer is
    // stale — disable and log, never apply. Buttons without a generation
    // (legacy/direct mounts) skip the check.
    function llmBtnGenerationStale(btn) {
        const gen = btn && btn.dataset ? btn.dataset.generation : undefined;
        if (gen === undefined || gen === null || String(gen) === '') return false;
        if (typeof STATE === 'undefined' || !STATE || typeof STATE.recommendationGeneration !== 'number') return false;
        return String(gen) !== String(STATE.recommendationGeneration);
    }

    // Ф2a (#441): one-click apply of the suggested preset. Runs ONLY on an
    // explicit click (event delegation below) — no timers, no auto-apply,
    // no auto-retry. Success = UI readback confirmed by applyPresetAsync;
    // no game-server acknowledgement is claimed anywhere.
    async function applyLlmSuggestedPreset(btn) {
        const presetId = (btn && btn.dataset && btn.dataset.slfLlmApplyPreset) || '';
        if (!presetId || typeof applyPresetAsync !== 'function') return;
        if (btn.dataset.slfApplyInFlight === '1') return;
        if (llmBtnGenerationStale(btn)) {
            btn.disabled = true;
            UI.addParserLog('Данные устарели — обновите подсказку');
            return;
        }
        // #510: independent structural re-check at the click boundary (the
        // button data is not trusted on its own): the preset must belong to
        // the originating request's catalog and the active registry. A
        // missing validator fails closed.
        const switchCheck = typeof LLMSecondOpinion !== 'undefined'
            && typeof LLMSecondOpinion.validateSwitchPreset === 'function'
            ? LLMSecondOpinion.validateSwitchPreset(presetId)
            : null;
        if (!switchCheck || !switchCheck.ok) {
            UI.addParserLog('Совет LLM: пресет не прошёл структурную проверку — ничего не применено');
            return;
        }
        btn.dataset.slfApplyInFlight = '1';
        btn.disabled = true;
        btn.textContent = 'Применяю…';
        let applied = false;
        try {
            // applyPresetAsync returns false on the early "preset not found"
            // path without writing lastTacticApplyFailure — clear stale
            // diagnostics from an unrelated earlier failure so the failure
            // branch below reports honestly.
            if (typeof STATE !== 'undefined') STATE.lastTacticApplyFailure = null;
            applied = (await applyPresetAsync(presetId)) === true;
        } catch (error) {
            console.error('[SLF] LLM suggested preset apply failed', error);
            applied = false;
        }
        btn.dataset.slfApplyInFlight = '';
        const adviceId = (btn.dataset && btn.dataset.slfLlmApplyAdviceId) || '';
        if (applied) {
            btn.disabled = true;
            btn.textContent = 'Применено ✓ (подтверждено в интерфейсе)';
            // #523: the sibling rule recommendation is invalidated.
            invalidateRuleRecommendationButtons();
            UI.addParserLog('Пресет из совета LLM применён (readback подтверждён)');
            if (adviceId) void reportLlmApplyEvent(adviceId, true);
            return;
        }
        // Honest failure: surface the bridge diagnostics, keep the button
        // enabled for a manual retry, never report success.
        btn.disabled = false;
        btn.textContent = 'Применить';
        const failure = (typeof STATE !== 'undefined' && STATE.lastTacticApplyFailure) || null;
        const reason = failure && failure.reason ? String(failure.reason) : 'не диагностирована';
        UI.addParserLog(`Не удалось применить пресет (${reason}) — можно повторить`);
        UI.updateParserStatus('Применение пресета не подтверждено');
        if (adviceId) void reportLlmApplyEvent(adviceId, false);
    }

    async function reportLlmApplyEvent(adviceId, ok) {
        if (typeof Api === 'undefined' || !adviceId) return;
        try {
            await Api.postJson('advisor_apply', { adviceId: String(adviceId), ok: ok === true }, 'llm-advisor-apply', 10000);
        } catch (error) {
            console.error('[SLF] LLM apply event report failed', error);
            UI.addParserLog('Событие применения не доставлено на сервер');
        }
    }

    // #465: build the PARTIAL tactic object for an «adjust» answer. Only the
    // changed controls are requested, but the CURRENT priority is included
    // explicitly: the bridge's normalizePresets() turns an absent priority
    // into [] and the apply would silently clear the direction priorities.
    function llmAdjustTactic(changes, current) {
        if (!Array.isArray(changes)) return null;
        const tactic = {};
        for (const change of changes) {
            if (!change || typeof change !== 'object') continue;
            const control = typeof change.control === 'string' ? change.control : '';
            if (!control || change.value === undefined || change.value === null) continue;
            tactic[control] = String(change.value);
        }
        if (!Object.keys(tactic).length) return null;
        tactic.priority = Array.isArray(current?.priority) ? current.priority.slice() : [];
        return tactic;
    }

    function parseLlmAdjustChanges(btn) {
        const raw = btn?.dataset?.slfLlmApplyChanges;
        if (typeof raw !== 'string' || !raw) return null;
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : null;
        } catch (_) {
            return null;
        }
    }

    // #465: one-click apply of an «adjust» answer. Runs ONLY on the explicit
    // click (delegation below); the bridge is the same readback path the preset
    // and final-tactic applies use. Honest failure reporting, never success.
    async function applyLlmSuggestedAdjust(btn) {
        if (!btn || btn.dataset?.slfApplyInFlight === '1') return;
        if (llmBtnGenerationStale(btn)) {
            btn.disabled = true;
            UI.addParserLog('Данные устарели — обновите подсказку');
            return;
        }
        const changes = parseLlmAdjustChanges(btn);
        if (!changes || !changes.length) {
            UI.addParserLog('Совет LLM: список изменений не прочитан — ничего не применено');
            return;
        }
        // #510: independent structural re-check at the click boundary. The
        // button data is reconstructed from the DOM, so it is validated again
        // (known controls, no duplicates, 1..3 changes, in-domain values)
        // before any bridge call. A missing validator fails closed.
        const changesCheck = typeof LLMSecondOpinion !== 'undefined'
            && typeof LLMSecondOpinion.validateAdjustChanges === 'function'
            ? LLMSecondOpinion.validateAdjustChanges(changes)
            : null;
        if (!changesCheck || !changesCheck.ok) {
            UI.addParserLog('Совет LLM: изменения не прошли структурную проверку — ничего не применено');
            return;
        }
        const current = safeGetCurrentTactic();
        if (!current || typeof STATE === 'undefined' || !STATE?.tacticControlBridge
            || typeof STATE.tacticControlBridge.applyTacticObject !== 'function') {
            UI.addParserLog('Совет LLM: мост управления тактикой недоступен — изменения не применены');
            return;
        }
        const tactic = llmAdjustTactic(changes, current);
        if (!tactic) {
            UI.addParserLog('Совет LLM: пустой список изменений — ничего не применено');
            return;
        }
        btn.dataset.slfApplyInFlight = '1';
        btn.disabled = true;
        btn.textContent = 'Применяю…';
        let result = null;
        try {
            result = await STATE.tacticControlBridge.applyTacticObject(tactic, {
                strict: true,
                source: 'llm_adjust'
            });
        } catch (error) {
            console.error('[SLF] LLM adjust apply failed', error);
            result = { ok: false, reason: 'exception', failures: [], mismatches: [], rolledBack: false };
        }
        const adviceId = (btn.dataset && btn.dataset.slfLlmApplyAdviceId) || '';
        if (result?.ok && !result.failures?.length && !result.mismatches?.length) {
            btn.disabled = true;
            btn.textContent = 'Применено ✓ (подтверждено в интерфейсе)';
            // #523: the sibling rule recommendation is invalidated.
            invalidateRuleRecommendationButtons();
            UI.addParserLog('Точечная подстройка из совета LLM применена (readback подтверждён)');
            if (adviceId) void reportLlmApplyEvent(adviceId, true);
            return;
        }
        // Honest failure: keep the diagnostics visible and the button usable.
        btn.dataset.slfApplyInFlight = '';
        btn.disabled = false;
        btn.textContent = 'Применить изменения';
        const reason = String(result?.reason || 'не диагностирована');
        const failureKeys = (Array.isArray(result?.failures) ? result.failures : []).join(', ');
        UI.addParserLog(`Не удалось применить изменения (${reason}${failureKeys ? `: ${failureKeys}` : ''}) — можно повторить`);
        UI.updateParserStatus('Точечная подстройка не подтверждена');
        if (adviceId) void reportLlmApplyEvent(adviceId, false);
    }

    function bindLlmApplyDelegation() {
        if (typeof document === 'undefined' || document.__slfLlmApplyDelegation) return;
        document.__slfLlmApplyDelegation = true;
        document.addEventListener('click', event => {
            const btn = event?.target?.closest ? event.target.closest('#slf-llm-apply-btn') : null;
            if (!btn) return;
            void applyLlmSuggestedPreset(btn);
        });
        document.addEventListener('click', event => {
            const btn = event?.target?.closest ? event.target.closest('#slf-llm-apply-adjust') : null;
            if (!btn) return;
            void applyLlmSuggestedAdjust(btn);
        });
        // #471: chat «Повторить» — resends the existing dialogue without a
        // new user turn. Disabled on click; a failure re-mounts it enabled.
        document.addEventListener('click', event => {
            const btn = event?.target?.closest ? event.target.closest('#slf-llm-chat-retry') : null;
            if (!btn) return;
            btn.disabled = true;
            void retryLlmChatTurn();
        });
    }

    function mountForeignSelector() {
        if (!location.pathname.includes('/game.php')) return;
        const panel = document.getElementById('slf-match-parser-panel');
        if (!panel || document.getElementById('slf-foreign-match-target')) return;

        const snapshot = SnapshotEngine.build();
        if (!snapshot || snapshot.matchOwnership !== 'foreign') return;

        const select = document.createElement('select');
        select.id = 'slf-foreign-match-target';
        select.title = 'Тестовый режим чужого матча: выбрать сторону для подсказок';
        select.style.cssText = 'padding:4px 6px;background:#333;color:#fff;border:1px solid #777;border-radius:3px;';
        select.innerHTML = '<option value="home">Анализ: хозяева</option><option value="away">Анализ: гости</option>';
        select.onchange = () => { void renderManualRecommendation(); };

        const status = document.getElementById('slf-parser-status');
        panel.insertBefore(select, status || null);
    }

    function mount() {
        patchSnapshotBuild();
        patchHasEnoughLiveData();
        patchLateLosingPressCooldownGuard();
        patchCompactCoachMode();
        mountManualButton();
        mountForeignSelector();
        mountLlmChatWindow();
        bindFinalTacticApplyDelegation();
        bindLlmApplyDelegation();
    }

    const originalAddMatchParserPanel = UI.addMatchParserPanel;
    UI.addMatchParserPanel = function patchedTaskAAddMatchParserPanel() {
        const result = originalAddMatchParserPanel.apply(this, arguments);
        mount();
        if (typeof STATE !== 'undefined' && STATE.tacticalLabRuntime?.mountUI) {
            const snapshot = normalizeForeignSnapshot(SnapshotEngine.build());
            if (snapshot?.matchOwnership !== 'foreign') void STATE.tacticalLabRuntime.mountUI(snapshot);
        }
        return result;
    };

    mount();

    // Test seam: same convention as `window.SLFLLMSecondOpinion`. Exposes the
    // guarded transaction entry points to the vm/browser harness; it grants no
    // production behavior — callers still go through the DOM controls.
    if (typeof window !== 'undefined') {
        window.SLFStrategyTaskAInternals = {
            requestLlmSecondOpinionFresh,
            runLlmSecondOpinionButton,
            sendLlmChatTurn,
            retryLlmChatTurn,
            llmDialogForGame,
            rememberLlmDialogTurn,
            llmRefreshErrorText,
            // #523: lifecycle internals for the test harness (same seam).
            applyFinalTactic,
            finalTacticStaleReason,
            buildRuleAction,
            mountRuleRecommendationSlot,
            clearRuleRecommendationSlot,
            setRecommendationButtonsState,
            invalidateRuleRecommendationButtons,
            disablePreviousRecommendationActions,
            ensureRecommendationGeneration
        };
    }
})();

// ============================================================