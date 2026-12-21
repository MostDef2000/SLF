// Tactical Lab v1 scheduler (deferred boot)
// Extracted verbatim from tactic-control-engine.js (stage 4 refactor).

    // Tactical Lab v1 is installed after the synchronous bundle has defined
    // match parsing, telemetry and the production recommendation stack.
    (function scheduleTacticalLabV1() {
        const LEGACY_P01_VERSION = 'slf_tactical_lab_561_p01';
        const LEGACY_P02_VERSION = 'slf_tactical_lab_561_p02';
        const LEGACY_P02_CODE = 'P02';
        const LEGACY_P03_VERSION = 'slf_tactical_lab_561_p03';
        const LEGACY_P03_CODE = 'P03';
        const LEGACY_P04_VERSION = 'slf_tactical_lab_561_p04';
        const LEGACY_P04_CODE = 'P04';
        const POPULATION_VERSION = 'slf_tactical_lab_561_p05';
        const POPULATION_CODE = 'P05';
        const GENOME_VERSION = 'slf_tactical_genome_v1';
        const POPULATION_SIZE = 2;
        const P03_SELECTION = [
            {parentExperimentId:'EXP-561-P02-0012',weight:35},
            {parentExperimentId:'EXP-561-P02-0018',weight:35},
            {parentExperimentId:'EXP-561-P02-0040',weight:10},
            {parentExperimentId:'EXP-561-P02-0058',weight:10},
            {parentExperimentId:'EXP-561-P02-0011',weight:5},
            {parentExperimentId:'EXP-561-P02-0055',weight:5}
        ];
        // P04 base = Emery_BalancedBase_v11 vector, hard-coded (same convention as
        // seedPresets below) so registry drift can never silently rewrite lab
        // genomes. Source: active-preset-registry.js PRESETS.Emery_BalancedBase_v11
        // at base 823c82f29eb40b5fc0855fdef2cc4fa480f0f9ff.
        const P04_BASE = {def_line:'2',press_line:'2',def_width:'2',press_intense:'2',build_type:'2',build_temp:'2',build_long:'2',build_fast:'2',style:'3',pass_risk:'2',dribble:'2',cross:'2',corner:'1',shot:'2',priority:[]};
        // P04 one-factor-at-a-time hypothesis arms (spec 405 R3). Each genome varies
        // EXACTLY ONE control from P04_BASE; weights 35/35/10/10/5/5. The hypothesis
        // code travels in origin (`hypothesis_factor:<code>`) — telemetry-safe, no
        // new experiment fields:
        //   press_roles      H1 (C324, C329): higher press intensity — outcome/fitness
        //                    effect; ПИ role coverage is a user responsibility
        //                    (registry note F7), the lab measures the vector effect only.
        //   line_transition  H2 (C325): higher line → transition exposure after a
        //                    broken press.
        //   aerial_cross     H3 (C323): cross affects aerial crosses only.
        //   center_pass_risk H4 (C316, C326): center attacks work through passes,
        //                    not dribbling.
        //   control_base_a/b (C1, C234): exact P04_BASE repeats — variance control +
        //                    application-timing observation.
        const P04_SELECTION = [
            {code:'press_roles',weight:35,vary:{press_intense:'3'}},
            {code:'line_transition',weight:35,vary:{press_line:'3'}},
            {code:'aerial_cross',weight:10,vary:{cross:'3'}},
            {code:'center_pass_risk',weight:10,vary:{pass_risk:'3'}},
            {code:'control_base_a',weight:5,vary:null},
            {code:'control_base_b',weight:5,vary:null}
        ];
        // P05 season population (issue #512): two equally weighted arms over the
        // frozen P04 base vector. The baseline arm is the exact P04_BASE repeat;
        // the challenger varies press_line only, so the season comparison stays
        // one-factor-at-a-time against an unchanged historical baseline.
        const P05_SELECTION = [
            {code:'frozen_baseline',weight:50,vary:null},
            {code:'press_line_challenger',weight:50,vary:{press_line:'3'}}
        ];
        const PANEL_ID = 'slf-tactical-lab-panel';
        const BUTTON_ID = 'slf-tactical-lab-apply';
        const STATUS_ID = 'slf-tactical-lab-status';
        const DETAIL_ID = 'slf-tactical-lab-detail';
        const MAX_OUTBOX = 6;
        // P03 exact repeats MUST keep the original P02 11-preset seed order.
        // Switching to the current production registry would silently rewrite
        // parent genomes when Tactical Suite v10 replaces v9.
        const historicalP02ProductionIds = [
            'Arteta_Control433_bal3','Pep_BoxControl_bal2','Pep_PressCooldown_bal2',
            'Pep_ControlledPush_att3','Pep_TwoThreeFive_att3','Conte_WingbackWidth_bal4',
            'Klopp_Gegenpress_att4','Simeone_Compact442_def4','Simeone_LowBlock_def5','Bielsa_ChaosPress_att5'
        ];
        const seedPresets = {
            Arteta_Control433_bal3:{def_line:'2',press_line:'3',def_width:'2',press_intense:'3',build_type:'2',build_temp:'2',build_long:'1',build_fast:'2',style:'3',pass_risk:'3',dribble:'2',cross:'2',corner:'1',shot:'2',priority:[]},
            Pep_BoxControl_bal2:{def_line:'2',press_line:'2',def_width:'2',press_intense:'2',build_type:'2',build_temp:'1',build_long:'1',build_fast:'2',style:'3',pass_risk:'2',dribble:'2',cross:'1',corner:'1',shot:'2',priority:[]},
            Pep_PressCooldown_bal2:{def_line:'1',press_line:'2',def_width:'3',press_intense:'1',build_type:'1',build_temp:'2',build_long:'4',build_fast:'2',style:'2',pass_risk:'2',dribble:'1',cross:'2',corner:'1',shot:'1',priority:[]},
            Compact_Counter_def3:{def_line:'1',press_line:'1',def_width:'2',press_intense:'2',build_type:'1',build_temp:'3',build_long:'4',build_fast:'4',style:'3',pass_risk:'2',dribble:'3',cross:'2',corner:'1',shot:'3',priority:[]},
            Pep_ControlledPush_att3:{def_line:'3',press_line:'3',def_width:'2',press_intense:'3',build_type:'2',build_temp:'3',build_long:'1',build_fast:'4',style:'4',pass_risk:'4',dribble:'3',cross:'2',corner:'1',shot:'3',priority:[]},
            Pep_TwoThreeFive_att3:{def_line:'4',press_line:'4',def_width:'4',press_intense:'4',build_type:'2',build_temp:'2',build_long:'1',build_fast:'3',style:'5',pass_risk:'4',dribble:'3',cross:'2',corner:'1',shot:'4',priority:[]},
            Conte_WingbackWidth_bal4:{def_line:'2',press_line:'2',def_width:'5',press_intense:'3',build_type:'3',build_temp:'2',build_long:'3',build_fast:'3',style:'4',pass_risk:'3',dribble:'4',cross:'5',corner:'1',shot:'2',priority:['left','right']},
            Klopp_Gegenpress_att4:{def_line:'4',press_line:'5',def_width:'3',press_intense:'5',build_type:'3',build_temp:'3',build_long:'2',build_fast:'5',style:'5',pass_risk:'4',dribble:'4',cross:'3',corner:'1',shot:'4',priority:[]},
            Simeone_Compact442_def4:{def_line:'1',press_line:'2',def_width:'1',press_intense:'4',build_type:'1',build_temp:'1',build_long:'3',build_fast:'2',style:'1',pass_risk:'2',dribble:'1',cross:'2',corner:'1',shot:'1',priority:[]},
            Simeone_LowBlock_def5:{def_line:'1',press_line:'1',def_width:'1',press_intense:'1',build_type:'1',build_temp:'1',build_long:'5',build_fast:'2',style:'1',pass_risk:'1',dribble:'1',cross:'1',corner:'1',shot:'1',priority:[]},
            Bielsa_ChaosPress_att5:{def_line:'5',press_line:'5',def_width:'5',press_intense:'5',build_type:'3',build_temp:'3',build_long:'4',build_fast:'5',style:'5',pass_risk:'5',dribble:'5',cross:'5',corner:'1',shot:'5',priority:[]}
        };
        const ranges = {
            def_line:['1','2','3'], press_line:['1','2','3'], def_width:['1','2','3'], press_intense:['1','2','3','4','5'],
            build_type:['1','2','3'], build_temp:['1','2','3'], build_long:['1','2','3'], build_fast:['1','2','3'],
            style:['1','2','3','4','5'], pass_risk:['1','2','3','4','5'], dribble:['1','2','3','4','5'], cross:['1','2','3'],
            corner:['1','2'], shot:['1','2','3']
        };
        const priorityValues = new Set(['left','center','right']);
        const labControlKeys = Object.keys(ranges);
        let population = null;
        let legacyP02Population = null;
        let legacyP03Population = null;
        let legacyP04Population = null;
        // Every population version this build can still resolve. P01 is identity-
        // only: its stored assignment is preserved verbatim but no controls are
        // invented for it (no P01 builder exists). Anything outside this set is an
        // unknown historical version and fails closed.
        const KNOWN_POPULATION_VERSIONS = new Set([LEGACY_P01_VERSION, LEGACY_P02_VERSION, LEGACY_P03_VERSION, LEGACY_P04_VERSION]);
        let cachedState = null;
        let cachedGameId = '';
        let flushPromise = null;
        let telemetryWrapped = false;
        let persistWrapped = false;

        const clone = value => {
            if (value == null) return value;
            try { return JSON.parse(JSON.stringify(value)); } catch (_) { return null; }
        };
        const hash32 = text => {
            let value = 2166136261;
            for (const char of String(text || '')) {
                value ^= char.charCodeAt(0);
                value = Math.imul(value, 16777619);
            }
            return value >>> 0;
        };
        const hashHex = text => hash32(text).toString(16).padStart(8, '0');
        const makeRng = seed => {
            let state = hash32(seed) || 0x9e3779b9;
            return () => {
                state ^= state << 13;
                state ^= state >>> 17;
                state ^= state << 5;
                return (state >>> 0) / 4294967296;
            };
        };
        const normalizePriority = value => (Array.isArray(value) ? value : value ? [value] : [])
            .map(String)
            .filter(item => priorityValues.has(item))
            .sort();
        // Minute 0 is never a real match minute: readMinuteInfo() returns null when
        // the page has no clock text (just-loaded or finished page), and Number(null)
        // coerces to 0. Coercing null to 0 corrupted exposure minutes (regression
        // match 34919903: fromMinute/toMinute/duration all 0).
        const minuteOrNull = value => (value != null && Number.isFinite(Number(value))) ? Number(value) : null;
        const nearestAllowedValue = (key, value) => {
            const values = ranges[key] || [];
            const requested = String(value ?? '');
            if (values.includes(requested)) return requested;
            if (!values.length) return requested;
            const numeric = Number(requested);
            if (!Number.isFinite(numeric)) return values[Math.floor((values.length - 1) / 2)];
            return values.reduce((best, candidate) =>
                Math.abs(Number(candidate) - numeric) < Math.abs(Number(best) - numeric) ? candidate : best
            , values[0]);
        };
        const normalizeLabControls = controls => {
            const normalized = {};
            labControlKeys.forEach(key => { normalized[key] = nearestAllowedValue(key, controls?.[key]); });
            normalized.priority = normalizePriority(controls?.priority);
            return normalized;
        };
        const tacticFingerprint = tactic => labControlKeys.concat(['priority'])
            .map(key => `${key}:${JSON.stringify(key === 'priority' ? normalizePriority(tactic?.[key]) : String(tactic?.[key] ?? ''))}`)
            .join('|');
        const genomeFingerprint = controls => `tlab1-${hashHex(tacticFingerprint(controls))}`;
        const mutationDistance = (before, after) => {
            const keys = labControlKeys.concat(['priority']);
            const changed = keys.filter(key => JSON.stringify(key === 'priority' ? normalizePriority(before?.[key]) : before?.[key]) !== JSON.stringify(key === 'priority' ? normalizePriority(after?.[key]) : after?.[key])).length;
            return Number((changed / keys.length).toFixed(3));
        };
        const priorityFor = index => {
            const options = [[],['left'],['center'],['right'],['left','right'],['left','center'],['center','right']];
            return options[index % options.length].slice();
        };
        const makeExperiment = (index, origin, controls, parentExperimentId = null, distance = null, options = {}) => {
            const normalizedControls = normalizeLabControls(controls);
            const populationCode = String(options.populationCode || POPULATION_CODE);
            const populationVersion = String(options.populationVersion || POPULATION_VERSION);
            const generation = Number(options.generation ?? 2);
            const selectionWeightPct = Number(options.selectionWeightPct || 0);
            const experiment = {
                experimentId: `EXP-561-${populationCode}-${String(index + 1).padStart(4, '0')}`,
                populationVersion,
                generation,
                genomeVersion: GENOME_VERSION,
                origin,
                parentExperimentId,
                mutationDistance: distance,
                controls: normalizedControls,
                tacticFingerprint: tacticFingerprint(normalizedControls),
                genomeFingerprint: genomeFingerprint(normalizedControls)
            };
            if (selectionWeightPct > 0) experiment.selectionWeightPct = selectionWeightPct;
            return experiment;
        };

        function buildP02Population() {
            const result = [];
            const p02Options = {populationCode:LEGACY_P02_CODE,populationVersion:LEGACY_P02_VERSION,generation:1};
            const mutableKeys = labControlKeys.filter(key => key !== 'corner');
            for (let index = 0; index < 16; index += 1) {
                const seedId = historicalP02ProductionIds[index % historicalP02ProductionIds.length];
                const baseline = normalizeLabControls(seedPresets[seedId]);
                const controls = clone(baseline);
                for (let step = 0; step < 3; step += 1) {
                    const key = mutableKeys[(index * 3 + step * 5) % mutableKeys.length];
                    const values = ranges[key];
                    const currentIndex = Math.max(0, values.indexOf(String(controls[key])));
                    const shift = ((index + step) % 2 === 0 ? 1 : -1);
                    controls[key] = values[(currentIndex + shift + values.length) % values.length];
                }
                if (index % 4 === 3) controls.priority = priorityFor(index);
                result.push(makeExperiment(index, 'production_mutation', controls, seedId, mutationDistance(baseline, controls), p02Options));
            }
            for (let local = 0; local < 16; local += 1) {
                const index = 16 + local;
                const controls = {};
                labControlKeys.forEach((key, keyIndex) => {
                    const values = ranges[key];
                    controls[key] = values[(local * 2 + keyIndex * 3) % values.length];
                });
                controls.priority = priorityFor(local + 2);
                result.push(makeExperiment(index, 'orthogonal', controls, null, 1, p02Options));
            }
            for (let local = 0; local < 16; local += 1) {
                const index = 32 + local;
                const rng = makeRng(`${LEGACY_P02_VERSION}|random|${local}`);
                const controls = {};
                labControlKeys.forEach(key => {
                    const values = ranges[key];
                    controls[key] = values[Math.floor(rng() * values.length) % values.length];
                });
                controls.priority = priorityFor(Math.floor(rng() * 100));
                result.push(makeExperiment(index, 'deterministic_random', controls, null, 1, p02Options));
            }
            for (let local = 0; local < 16; local += 1) {
                const index = 48 + local;
                const controls = {};
                labControlKeys.forEach((key, keyIndex) => {
                    const values = ranges[key];
                    controls[key] = values.length === 1 ? values[0] : ((local + keyIndex) % 2 === 0 ? values[0] : values[values.length - 1]);
                });
                controls.priority = priorityFor(local + 4);
                result.push(makeExperiment(index, 'extreme', controls, null, 1, p02Options));
            }
            return result;
        }

        // P03 builder kept for legacy resolution: in-flight P03 assignments must
        // stay resolvable (and attributable) after the P04 switch. Population
        // code/version are passed EXPLICITLY (P02-builder pattern): makeExperiment's
        // defaults now point at P04, and the pre-switch builder implicitly relied
        // on them being P03.
        function buildP03Population() {
            const p02 = legacyP02Population || (legacyP02Population = buildP02Population());
            const p03Options = {populationCode:LEGACY_P03_CODE,populationVersion:LEGACY_P03_VERSION,generation:2};
            return P03_SELECTION.map((selection, index) => {
                const parent = p02.find(item => item.experimentId === selection.parentExperimentId);
                if (!parent) throw new Error(`[SLF Tactical Lab] missing P03 validation parent ${selection.parentExperimentId}`);
                return makeExperiment(index, 'validation_repeat', parent.controls, parent.experimentId, 0, {
                    ...p03Options,
                    selectionWeightPct:selection.weight
                });
            });
        }

        // P04 is FROZEN legacy (issue #512): historical identity, generation,
        // weights and genomes are passed explicitly, exactly as shipped, so a
        // future selection change can never rewrite in-flight P04 assignments.
        function buildP04Population() {
            return P04_SELECTION.map((selection, index) => {
                const controls = clone(P04_BASE);
                if (selection.vary) Object.assign(controls, selection.vary);
                return makeExperiment(index, `hypothesis_factor:${selection.code}`, controls, null, mutationDistance(P04_BASE, controls), {
                    populationCode:LEGACY_P04_CODE,
                    populationVersion:LEGACY_P04_VERSION,
                    generation:3,
                    selectionWeightPct:selection.weight
                });
            });
        }

        function buildPopulation() {
            return P05_SELECTION.map((selection, index) => {
                const controls = clone(P04_BASE);
                if (selection.vary) Object.assign(controls, selection.vary);
                return makeExperiment(index, `season_arm:${selection.code}`, controls, null, mutationDistance(P04_BASE, controls), {
                    generation:4,
                    selectionWeightPct:selection.weight
                });
            });
        }

        function storage() {
            try { return document.defaultView?.localStorage || null; } catch (_) { return null; }
        }
        function getGameId(snapshot = null) {
            return String(snapshot?.gameId || MatchStateParser.getGameId() || '');
        }
        function stateStorageKey(gameId) {
            try {
                const key = SnapshotEngine.manualMatchState?.getStorageKey?.(gameId);
                if (key) return String(key);
            } catch (_) {}
            return `slf_manual_match_state_v1:${gameId}`;
        }
        function emptyState(gameId) {
            return {
                schema:'slf_tactical_lab_state_v1',
                gameId,
                populationVersion:POPULATION_VERSION,
                assignment:null,
                activation:null,
                completed:null,
                outbox:[],
                lastError:null
            };
        }
        function readStoredLabState(gameId) {
            const store = storage();
            if (!store || !gameId) return null;
            try {
                const envelope = JSON.parse(store.getItem(stateStorageKey(gameId)) || 'null');
                const lab = envelope?.tacticalLab;
                return lab?.schema === 'slf_tactical_lab_state_v1' && String(lab.gameId || '') === String(gameId) ? lab : null;
            } catch (_) { return null; }
        }
        function loadState(gameId) {
            gameId = String(gameId || '');
            if (!gameId) return null;
            if (cachedState && cachedGameId === gameId) return cachedState;
            const state = readStoredLabState(gameId) || emptyState(gameId);
            state.outbox = Array.isArray(state.outbox) ? state.outbox.slice(-MAX_OUTBOX) : [];
            cachedGameId = gameId;
            cachedState = state;
            return state;
        }
        function persistState(state) {
            if (!state?.gameId) return null;
            cachedGameId = String(state.gameId);
            cachedState = state;
            const store = storage();
            if (!store) return state;
            const key = stateStorageKey(state.gameId);
            try {
                let envelope = JSON.parse(store.getItem(key) || 'null');
                if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
                    if (typeof SnapshotEngine.persistManualState === 'function') SnapshotEngine.persistManualState({});
                    envelope = JSON.parse(store.getItem(key) || 'null');
                }
                if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
                    envelope = { schema:'slf_manual_match_state_v1', gameId:state.gameId, ts:Date.now() };
                }
                envelope.tacticalLab = clone(state);
                envelope.ts = Date.now();
                store.setItem(key, JSON.stringify(envelope));
            } catch (error) { debugWarn('[SLF Tactical Lab] state persist failed', error); }
            return state;
        }
        function installPersistBridge() {
            if (persistWrapped || typeof SnapshotEngine.persistManualState !== 'function') return;
            persistWrapped = true;
            const originalPersist = SnapshotEngine.persistManualState.bind(SnapshotEngine);
            SnapshotEngine.persistManualState = function persistManualStateWithTacticalLab(extra = {}) {
                const result = originalPersist(extra);
                const gameId = String(MatchStateParser.getGameId() || cachedGameId || '');
                const state = gameId ? (cachedGameId === gameId ? cachedState : readStoredLabState(gameId)) : null;
                if (state) persistState(state);
                return result;
            };
        }

        function selectExperiment(gameId) {
            const items = population || (population = buildPopulation());
            const bucket = hash32(`${POPULATION_VERSION}|${gameId}`) % 100;
            let cumulative = 0;
            for (const item of items) {
                cumulative += Number(item.selectionWeightPct || 0);
                if (bucket < cumulative) return item;
            }
            return items[items.length - 1];
        }
        function assignmentPopulationVersion(state) {
            return String(state?.assignment?.populationVersion || state?.populationVersion || '');
        }
        function preserveLegacyAssignment(state) {
            return !!state?.assignment && KNOWN_POPULATION_VERSIONS.has(assignmentPopulationVersion(state));
        }
        function isUnknownHistoricalAssignment(state) {
            const version = assignmentPopulationVersion(state);
            return !!state?.assignment && !!version && version !== POPULATION_VERSION && !KNOWN_POPULATION_VERSIONS.has(version);
        }
        function ensureAssignment(snapshot) {
            const gameId = getGameId(snapshot);
            const state = loadState(gameId);
            if (!state) return null;
            // Unknown historical population: fail closed. Never reset the
            // assignment, activation or completed record and never reassign.
            if (isUnknownHistoricalAssignment(state)) return state;
            const assignmentVersion = assignmentPopulationVersion(state);
            if (!state.assignment || (assignmentVersion !== POPULATION_VERSION && !preserveLegacyAssignment(state))) {
                const selected = selectExperiment(gameId);
                state.populationVersion = POPULATION_VERSION;
                state.assignment = {
                    assignmentId:`tactical_lab_assignment|${gameId}|${selected.experimentId}`,
                    experimentId:selected.experimentId,
                    populationVersion:POPULATION_VERSION,
                    genomeFingerprint:selected.genomeFingerprint,
                    parentExperimentId:selected.parentExperimentId || null,
                    selectionWeightPct:selected.selectionWeightPct || null,
                    assignedAt:Date.now()
                };
                state.activation = null;
                state.completed = null;
                state.lastError = null;
            }
            persistState(state);
            return state;
        }
        function experimentFor(state) {
            const assignmentVersion = assignmentPopulationVersion(state);
            const items = assignmentVersion === LEGACY_P02_VERSION
                ? (legacyP02Population || (legacyP02Population = buildP02Population()))
                : assignmentVersion === LEGACY_P03_VERSION
                    ? (legacyP03Population || (legacyP03Population = buildP03Population()))
                    : assignmentVersion === LEGACY_P04_VERSION
                        ? (legacyP04Population || (legacyP04Population = buildP04Population()))
                        : (assignmentVersion === POPULATION_VERSION || !assignmentVersion)
                            ? (population || (population = buildPopulation()))
                            // P01 (identity-only) and unknown versions have no
                            // resolver: never invent controls for them.
                            : null;
            return items ? items.find(item => item.experimentId === state?.assignment?.experimentId) || null : null;
        }
        function isOwnedLive(snapshot) {
            // Foreign-normalized snapshots alias myTeam to the analyzed side
            // (strategy-data-task-a-ui-extension normalizeForeignSnapshot), so
            // myTeam alone never proves ownership — matchOwnership does.
            return !!snapshot?.gameId && !!snapshot?.myTeam && snapshot.status !== 'finished' && snapshot.matchOwnership !== 'foreign';
        }
        function scoreContext(snapshot) {
            const score = snapshot?.score || {};
            const teams = Array.isArray(snapshot?.teams) ? snapshot.teams : [];
            const myTeam = snapshot?.myTeam;
            // Side is observed evidence, never a default: with a missing/short
            // teams array the old Number(teams[0]) === Number(myTeam) comparison
            // produced NaN === myTeam -> false and silently assumed 'away'.
            const sidesKnown = teams.length === 2 && myTeam != null;
            const isHome = sidesKnown ? Number(teams[0]) === Number(myTeam) : false;
            // readScore() is fail-closed, but guard the coercion path anyway:
            // Number('') and Number(null) coerce to 0 and would fabricate a
            // draw. Raw values must be finite numbers (issue #309 convention)
            // before any numeric comparison.
            const isScoreValue = value => typeof value === 'number' && Number.isFinite(value);
            const scoreValid = isScoreValue(score.home) && isScoreValue(score.away);
            if (!sidesKnown || !scoreValid) {
                return {scoreState:'unknown',scoreDiff:null,homeAway:sidesKnown?(isHome?'home':'away'):'unknown'};
            }
            const myGoals = isHome ? score.home : score.away;
            const oppGoals = isHome ? score.away : score.home;
            return {scoreState:myGoals>oppGoals?'winning':myGoals<oppGoals?'losing':'draw',scoreDiff:myGoals-oppGoals,homeAway:isHome?'home':'away'};
        }
        function teamStats(snapshot, own) {
            if (!snapshot?.myTeam || !Array.isArray(snapshot?.stats)) return null;
            return snapshot.stats.find(item => own
                ? Number(item?.teamId) === Number(snapshot.myTeam)
                : Number(item?.teamId) !== Number(snapshot.myTeam))?.stats || null;
        }
        function finiteMetric(value) {
            if (value == null || value === '') return null;
            const parsed = Number(value);
            return Number.isFinite(parsed) ? parsed : null;
        }
        function metrics(snapshot) {
            const my = teamStats(snapshot, true);
            const opp = teamStats(snapshot, false);
            return {
                myXG:finiteMetric(my?.xG),oppXG:finiteMetric(opp?.xG),myShots:finiteMetric(my?.shots),oppShots:finiteMetric(opp?.shots),
                myBadActionsPct:finiteMetric(my?.badActionsPct),oppBadActionsPct:finiteMetric(opp?.badActionsPct),
                myPower:finiteMetric(my?.power),oppPower:finiteMetric(opp?.power),
                myDefVector:finiteMetric(my?.defVector),oppDefVector:finiteMetric(opp?.defVector),
                myPressVector:finiteMetric(my?.pressVector),oppPressVector:finiteMetric(opp?.pressVector)
            };
        }
        function metricDelta(before, after) {
            const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])];
            return Object.fromEntries(keys.map(key => {
                const start = finiteMetric(before?.[key]);
                const end = finiteMetric(after?.[key]);
                return [key,start == null || end == null ? null : Number((end-start).toFixed(4))];
            }));
        }
        function productionRecommendation(decision = STATE.lastRuleDecision || null) {
            const compact = EventTracker.compactRuleDecision?.(decision) || null;
            const runnerUp = decision?.runnerUp || (decision?.candidates || []).find(item => !item?.vetoed && item?.preset !== decision?.action?.preset) || null;
            if (!compact) return null;
            const recommendation = {
                presetId:compact.action?.preset || null,
                situationKey:decision?.situationKey || compact.action?.decision || null,
                confidence:clone(decision?.confidence || compact.confidence || null),
                runnerUp:runnerUp?{preset:runnerUp.preset||null,score:Number(runnerUp.score||0)}:null,
                margin:Number(decision?.margin ?? compact.margin ?? 0),
                riskAppetite:compact.riskAppetite || null,
                // data-linkage v1 (additive): the selected preset's score and the
                // veto information the production advisor already computed. Raw
                // values only; nothing is re-scored here.
                score:Number(compact.action?.score || 0),
                vetoedPresets:clone(decision?.vetoedPresets || compact.vetoedPresets || {})
            };
            // data-linkage v1: decision linkage metadata (additive). Only
            // decisions captured through captureActivationProductionDecision
            // carry decisionSource; legacy call sites (exit context) keep the
            // exact prior shape. Absence stays null — never a dict of nulls.
            if (decision.decisionSource) {
                const decidedAt = Number(decision.decidedAt) || null;
                recommendation.decidedAt = decidedAt;
                recommendation.decidedMinute = decision.decidedMinute != null ? minuteOrNull(decision.decidedMinute) : null;
                recommendation.decisionSource = decision.decisionSource === 'persisted' ? 'persisted' : 'live';
                recommendation.decisionAgeMinutes = decidedAt != null ? Math.round((Date.now() - decidedAt) / 60000) : null;
            }
            // data-linkage v1 (additive): decision-time score state forwarded
            // verbatim from the durable record. It is never substituted with the
            // activation-time score, and absence stays explicit null.
            if (decision.decidedScoreState !== undefined) {
                recommendation.decidedScoreState = decision.decidedScoreState != null ? clone(decision.decidedScoreState) : null;
            }
            return recommendation;
        }
        // data-linkage v1: a decision is usable only when its compacted action
        // carries a non-empty preset. An empty action object is truthy, so
        // `!decision.action` alone would let it become a recommendation with
        // presetId null and no absence reason.
        function usableRuleDecision(decision) {
            const compact = EventTracker.compactRuleDecision?.(decision) || null;
            const preset = compact?.action?.preset;
            return preset != null && String(preset).trim() !== '' ? compact : null;
        }
        // data-linkage v1 (telemetry only): the durable last-production-decision
        // record persisted by EventTracker.recordLastRuleDecision in the manual
        // match state envelope. Used as the activation fallback when neither the
        // exact snapshot nor the live advisor yields a decision (e.g. activation
        // after a page reload, where STATE.lastRuleDecision is gone).
        function persistedLastRuleDecisionRecord(gameId) {
            const diagnostic = {record:null,reason:null};
            if (gameId == null || gameId === '') {
                diagnostic.reason = 'record_unavailable';
                return diagnostic;
            }
            try {
                if (typeof SnapshotEngine?.loadManualState !== 'function') {
                    diagnostic.reason = 'record_unavailable';
                    return diagnostic;
                }
                const record = SnapshotEngine.loadManualState(gameId)?.lastRuleDecisionRecord || null;
                if (!record || record.schema !== EventTracker.lastRuleDecisionRecordSchema) {
                    diagnostic.reason = 'record_unavailable';
                    return diagnostic;
                }
                if (String(record.gameId || '') !== String(gameId)) {
                    diagnostic.reason = 'game_identity_rejected';
                    return diagnostic;
                }
                if (!usableRuleDecision(record?.decision)) {
                    diagnostic.reason = 'decision_missing_action';
                    return diagnostic;
                }
                diagnostic.record = record;
                return diagnostic;
            } catch (_) {
                diagnostic.reason = 'record_unavailable';
                return diagnostic;
            }
        }
        // Returns {decision, absence, persistedAbsence}. Absence is explicit and
        // reason-coded: the recommendation itself stays null (never fabricated),
        // and the activation entry context records why. persistedAbsence covers
        // the durable-record fallback chain independently, so an unavailable
        // record is distinguishable from a rejected game identity.
        function captureActivationProductionDecision(snapshot) {
            const advisor = document.defaultView?.SLFCurrentActionHintEngine || null;
            const advisorAvailable = !!(advisor && typeof advisor.run === 'function');
            let decision = null;
            if (!advisorAvailable) {
                decision = snapshot?.ruleDecision || null;
            } else {
                try {
                    decision = advisor.run(snapshot, {});
                    decision = snapshot?.ruleDecision || decision || null;
                } catch (error) {
                    debugWarn('[SLF Tactical Lab] activation recommendation capture failed', error);
                    decision = snapshot?.ruleDecision || null;
                }
            }
            if (decision) {
                if (!usableRuleDecision(decision)) return {decision:null,absence:'decision_missing_action',persistedAbsence:null};
                // Live decision: linkage metadata travels on a clone so the
                // engine's decision object and the snapshot are never mutated.
                return {
                    decision:Object.assign(clone(decision) || {}, {
                        decisionSource:'live',
                        decidedAt:Number(decision.generatedAt) || null,
                        decidedMinute:minuteOrNull(decision.moment?.minute)
                    }),
                    absence:null,
                    persistedAbsence:null
                };
            }
            const persisted = persistedLastRuleDecisionRecord(getGameId(snapshot));
            if (!persisted.record) {
                return {
                    decision:null,
                    absence:advisorAvailable ? 'no_valid_decision' : 'advisor_unavailable',
                    persistedAbsence:persisted.reason || 'record_unavailable'
                };
            }
            const record = persisted.record;
            const forwarded = Object.assign(clone(record.decision) || {}, {
                decisionSource:'persisted',
                decidedAt:Number(record.decidedAt) || null,
                decidedMinute:record.decidedMinute != null ? minuteOrNull(record.decidedMinute) : null
            });
            // Decision-time score state forwarded verbatim from the durable record
            // (never the activation-time score). Absence stays explicit null.
            forwarded.decidedScoreState = record.decidedScoreState != null ? clone(record.decidedScoreState) : null;
            return {decision:forwarded,absence:null,persistedAbsence:null};
        }
        function buildContext(snapshot, decision = STATE.lastRuleDecision || null) {
            const my = teamStats(snapshot, true) || {};
            const opp = teamStats(snapshot, false) || {};
            const score = scoreContext(snapshot);
            const gap = Number(my.power || 0) - Number(opp.power || 0);
            const decisionContext = decision?.moment?.context || {};
            const transitions = Array.isArray(snapshot?.tacticTelemetry?.transitions) ? snapshot.tacticTelemetry.transitions : [];
            const latest = transitions[transitions.length - 1] || null;
            const minute = minuteOrNull(snapshot?.minute);
            const transitionMinute = Number.isFinite(Number(latest?.minute)) ? Number(latest.minute) : null;
            const currentFingerprint = snapshot?.tacticTelemetry?.currentTacticFingerprint || tacticFingerprint(snapshot?.currentTactic || {});
            const currentPreset = snapshot?.tacticTelemetry?.currentPreset || null;
            return {
                minute,bucket:snapshot?.bucket||null,score:clone(snapshot?.score||null),scoreState:score.scoreState,scoreDiff:score.scoreDiff,homeAway:score.homeAway,
                strengthGap:Number.isFinite(gap)?Number(gap.toFixed(2)):null,
                strengthBucket:gap<=-10?'much_weaker':gap<-3?'weaker':gap<=3?'even':gap<10?'stronger':'much_stronger',
                previous:{
                    phaseSequence:Number(snapshot?.tacticTelemetry?.transitionCount || transitions.length || 0),
                    phaseDuration:minute!=null&&transitionMinute!=null?Math.max(0,minute-transitionMinute):null,
                    presetId:currentPreset,
                    tacticSource:currentPreset?'production':'manual',
                    tacticFingerprint:currentFingerprint
                },
                state:{
                    pressureRisk:Number(decisionContext.pressureRisk||0),
                    attackNeed:Number(decisionContext.attackNeed||0),
                    powerDropPct:Number(decisionContext.myPowerDropPct||0),
                    badActionsPct:Number(my.badActionsPct||0),
                    possession:Number(my.possession ?? my.pos ?? 0)
                },
                productionRecommendation:productionRecommendation(decision)
            };
        }
        function publicState(state) {
            if (!state) return null;
            return {
                schema:'slf_tactical_lab_match_v1',
                populationVersion:state.assignment?.populationVersion || state.populationVersion || POPULATION_VERSION,
                assignment:clone(state.assignment),
                activation:clone(state.activation),
                completed:clone(state.completed),
                offered:true,
                activated:!!state.activation || !!state.completed
            };
        }
        function lifecycleEvent(state, kind, context, extra) {
            const experiment = experimentFor(state);
            return {
                schema:'slf_tactical_lab_event_v1',
                eventKey:`tactical_lab_${kind}|${state.gameId}|${state.assignment?.assignmentId || ''}`,
                kind,
                assignmentId:state.assignment?.assignmentId || null,
                experimentId:experiment?.experimentId || null,
                populationVersion:experiment?.populationVersion || state.assignment?.populationVersion || state.populationVersion || POPULATION_VERSION,
                genomeVersion:experiment?.genomeVersion || GENOME_VERSION,
                genomeFingerprint:experiment?.genomeFingerprint || null,
                blind:true,
                context:clone(context),
                extra:clone(extra || null),
                recordedAt:Date.now()
            };
        }
        function queueLifecycle(state, kind, context, extra) {
            if (!state?.assignment) return;
            const event = lifecycleEvent(state, kind, context, extra);
            state.outbox = (Array.isArray(state.outbox) ? state.outbox : []).filter(item => item?.eventKey !== event.eventKey);
            state.outbox.push({eventKey:event.eventKey,event});
            state.outbox = state.outbox.slice(-MAX_OUTBOX);
            persistState(state);
            void flushOutbox(state);
        }
        async function flushOutbox(state) {
            if (flushPromise || !state?.outbox?.length || typeof SnapshotEngine.sendSnapshot !== 'function') return flushPromise;
            flushPromise = (async () => {
                for (const item of state.outbox.slice()) {
                    try {
                        const snapshot = SnapshotEngine.build();
                        if (!snapshot?.myTeam || String(snapshot.gameId || '') !== String(state.gameId || '')) break;
                        snapshot.tacticalLabEvent = clone(item.event);
                        snapshot.tacticalLab = publicState(state);
                        await SnapshotEngine.sendSnapshot(snapshot);
                        state.outbox = state.outbox.filter(row => row?.eventKey !== item.eventKey);
                        persistState(state);
                    } catch (_) { break; }
                }
            })().finally(() => { flushPromise = null; });
            return flushPromise;
        }

        function installTelemetryBridge() {
            if (telemetryWrapped || typeof SnapshotEngine.buildSnapshotKey !== 'function') return;
            telemetryWrapped = true;
            const originalKey = SnapshotEngine.buildSnapshotKey.bind(SnapshotEngine);
            SnapshotEngine.buildSnapshotKey = function buildSnapshotKeyWithTacticalLab(snapshot) {
                const base = originalKey(snapshot);
                return snapshot?.tacticalLabEvent?.eventKey ? `${base}|${snapshot.tacticalLabEvent.eventKey}` : base;
            };
            if (typeof SnapshotEngine.sendPlayerObservations === 'function') {
                const originalPlayers = SnapshotEngine.sendPlayerObservations.bind(SnapshotEngine);
                SnapshotEngine.sendPlayerObservations = function sendPlayerObservationsWithoutLabEventFanout(snapshot) {
                    if (snapshot?.tacticalLabEvent) return Promise.resolve(null);
                    return originalPlayers(snapshot);
                };
            }
            if (typeof SnapshotEngine.buildSnapshotRecord === 'function') {
                const originalRecord = SnapshotEngine.buildSnapshotRecord.bind(SnapshotEngine);
                SnapshotEngine.buildSnapshotRecord = function buildSnapshotRecordWithTacticalLab(snapshot) {
                    const record = originalRecord(snapshot);
                    const gameId = getGameId(snapshot);
                    const state = gameId ? loadState(gameId) : null;
                    if (state?.assignment) record.tacticalLab = clone(snapshot?.tacticalLab || publicState(state));
                    if (snapshot?.tacticalLabEvent) record.tacticalLabEvent = clone(snapshot.tacticalLabEvent);
                    return record;
                };
            }
            if (typeof SnapshotEngine.sendMatchResult === 'function') {
                const originalResult = SnapshotEngine.sendMatchResult.bind(SnapshotEngine);
                SnapshotEngine.sendMatchResult = async function sendMatchResultWithTacticalLab(snapshot) {
                    const gameId = getGameId(snapshot);
                    const state = gameId ? loadState(gameId) : null;
                    if (state?.activation?.status === 'active' && snapshot?.status === 'finished') {
                        await checkpoint('finished_parse', snapshot);
                    }
                    const finalState = gameId ? loadState(gameId) : null;
                    if (finalState?.assignment) snapshot.tacticalLab = publicState(finalState);
                    return originalResult(snapshot);
                };
            }
        }

        function controlsAvailable(controls) {
            if (!controls || typeof controls !== 'object') return false;
            for (const key of labControlKeys) {
                const value = String(controls[key] ?? '');
                if (!(ranges[key] || []).includes(value)) return false;
                if (!findTacticControl(key, value)) return false; // β: tc-seg fallback (engine resolver)
            }
            // Issue #377: same family precedence as the engine preflight —
            // legacy checkboxes anywhere make the checkbox family authoritative
            // for every lane; β toggles decide only on checkbox-free pages.
            const legacyFamily = hasLegacyPriorityInputs();
            for (const value of normalizePriority(controls.priority)) {
                const suffix = value === 'left' ? 'l' : value === 'center' ? 'c' : value === 'right' ? 'r' : '';
                const domInput = legacyFamily
                    ? document.querySelector(`input[type="checkbox"][name="priority_${suffix}"]`)
                    : document.querySelector(`.tc-seg button[data-option="priority_${suffix}"]`);
                if (!suffix || !domInput) return false;
            }
            return true;
        }

        async function activate() {
            const snapshot = SnapshotEngine.build();
            if (!isOwnedLive(snapshot)) return {ok:false,reason:'Матч недоступен для Tactical Lab.'};
            const state = ensureAssignment(snapshot);
            if (!state?.assignment) return {ok:false,reason:'Эксперимент ещё не назначен.'};
            if (state.activation || state.completed) return {ok:false,reason:'Эксперимент уже использован в этом матче.'};
            const experiment = experimentFor(state);
            const bridge = STATE.tacticControlBridge;
            if (!experiment || !bridge) return {ok:false,reason:'Механизм применения тактики ещё не готов.'};
            if (!controlsAvailable(experiment.controls)) return {ok:false,reason:'Точные native controls эксперимента ещё недоступны на странице.'};

            const capturedDecision = captureActivationProductionDecision(snapshot);
            const entryContext = buildContext(snapshot, capturedDecision.decision);
            if (!entryContext.productionRecommendation) {
                // Explicit absence stays explicit (null recommendation); the
                // reasons distinguish the live chain from the persisted chain.
                entryContext.productionRecommendationAbsence = capturedDecision.absence || null;
                entryContext.persistedDecisionAbsence = capturedDecision.persistedAbsence || null;
            }
            const baselineMetrics = metrics(snapshot);
            const beforeTactic = getCurrentTactic();
            const applied = await bridge.applyTacticObject(experiment.controls,{source:`tactical_lab:${experiment.experimentId}`,strict:true});
            if (!applied?.ok) {
                await bridge.applyTacticObject(beforeTactic,{source:`tactical_lab_rollback:${experiment.experimentId}`,strict:false});
                const failedKeys = [...new Set([...(applied?.failures || []), ...(applied?.mismatches || [])])];
                state.lastError = `Controls не применились: ${failedKeys.join(', ') || 'unknown'}`;
                persistState(state);
                renderUI();
                return {ok:false,reason:state.lastError};
            }

            state.activation = {
                status:'active',
                activationId:`tactical_lab_activation|${state.gameId}|${state.assignment.assignmentId}`,
                experimentId:experiment.experimentId,
                startedAtTs:Date.now(),
                startedAtMinute:minuteOrNull(snapshot.minute),
                entryContext,
                baselineMetrics
            };
            state.lastError = null;
            persistState(state);
            queueLifecycle(state,'activation',entryContext,{
                tacticFingerprint:experiment.tacticFingerprint,
                genomeFingerprint:experiment.genomeFingerprint,
                origin:experiment.origin,
                parentExperimentId:experiment.parentExperimentId,
                mutationDistance:experiment.mutationDistance,
                selectionWeightPct:experiment.selectionWeightPct || null,
                applicationScope:'tactical_controls_only'
            });
            renderUI();
            return {ok:true,experimentId:experiment.experimentId};
        }

        async function closeActive(reason, snapshot = null, next = {}) {
            snapshot = snapshot || SnapshotEngine.build();
            const state = loadState(getGameId(snapshot));
            if (!state?.activation || (state.activation.status !== 'active' && state.activation.status !== 'indeterminate')) return null;
            const experiment = experimentFor(state);
            if (!experiment) return null;
            const activation = clone(state.activation);
            const exitContext = buildContext(snapshot);
            exitContext.next = {
                presetId:next?.nextPresetId || exitContext.previous?.presetId || null,
                tacticSource:next?.nextTacticSource || 'unknown',
                tacticFingerprint:next?.nextTacticFingerprint || exitContext.previous?.tacticFingerprint || null
            };
            const completedAt = Date.now();
            // A finished-parse snapshot has no clock text (minute null); the last
            // minute seen at an earlier checkpoint is the honest exposure end.
            const endMinute = minuteOrNull(snapshot?.minute) ?? minuteOrNull(activation.lastSeenMinute);
            const duration = activation.startedAtMinute != null && endMinute != null ? Math.max(0,endMinute-activation.startedAtMinute) : null;
            const elapsedWallClockMs = Number.isFinite(Number(activation.startedAtTs)) ? Math.max(0,completedAt - Number(activation.startedAtTs)) : null;
            const delta = metricDelta(activation.baselineMetrics || {},metrics(snapshot));
            state.completed = {
                experimentId:experiment.experimentId,
                activationId:activation.activationId,
                fromMinute:activation.startedAtMinute,
                toMinute:endMinute,
                durationMinutes:duration,
                elapsedWallClockMs,
                exitReason:reason || 'tactic_changed',
                entryContext:clone(activation.entryContext),
                exitContext:clone(exitContext),
                delta,
                completedAt
            };
            state.activation = null;
            persistState(state);
            queueLifecycle(state,'exit',exitContext,{durationMinutes:duration,elapsedWallClockMs,exitReason:state.completed.exitReason,delta,entryContext:activation.entryContext});
            renderUI();
            return clone(state.completed);
        }

        function isActive() {
            const state = loadState(String(MatchStateParser.getGameId() || ''));
            // An indeterminate activation is still in progress (never reusable
            // and never completed): the shared apply path must be able to
            // resolve it with a later confirmed production preset.
            return state?.activation?.status === 'active' || state?.activation?.status === 'indeterminate';
        }
        // A failed production preset apply that may have left the native
        // controls unconfirmed: keep the activation (it must never be silently
        // reusable or reported as a completed experiment) and record the honest
        // indeterminate status. Never writes `completed`.
        function markIndeterminate(reason, failure = null) {
            const state = loadState(String(MatchStateParser.getGameId() || ''));
            if (!state?.activation || state.activation.status !== 'active') return null;
            // Unknown historical population: fail closed, the stored state
            // stays byte-identical (never mutate an unresolvable assignment).
            if (isUnknownHistoricalAssignment(state)) return null;
            state.activation.status = 'indeterminate';
            state.activation.indeterminateReason = reason || 'apply_unverified';
            state.activation.indeterminateAtTs = Date.now();
            state.activation.failure = clone(failure || null);
            persistState(state);
            renderUI();
            return clone(state.activation);
        }
        async function checkpoint(source = 'explicit_checkpoint', snapshot = null) {
            snapshot = snapshot || SnapshotEngine.build();
            const state = loadState(getGameId(snapshot));
            if (!state?.assignment) return {active:false,completed:null};
            if (state.outbox?.length) void flushOutbox(state);
            if (state?.activation?.status === 'indeterminate') {
                // Unknown historical population: fail closed, never persist a
                // mutation to an unresolvable assignment.
                if (isUnknownHistoricalAssignment(state)) {
                    renderUI();
                    return {active:false,indeterminate:true,completed:clone(state.completed || null)};
                }
                // An unconfirmed apply stays indeterminate: record the observed
                // fingerprint honestly instead of fabricating a tactic_changed
                // completion the exit telemetry could not confirm.
                const actual = tacticFingerprint(getCurrentTactic());
                if (state.activation.lastObservedFingerprint !== actual) {
                    state.activation.lastObservedFingerprint = actual;
                    state.activation.lastObservedAtTs = Date.now();
                    persistState(state);
                }
                renderUI();
                return {active:false,indeterminate:true,completed:clone(state.completed || null)};
            }
            if (!state?.activation || state.activation.status !== 'active') {
                renderUI();
                return {active:false,completed:clone(state.completed || null)};
            }
            const experiment = experimentFor(state);
            if (!experiment) return {active:true,completed:null};

            const seenMinute = minuteOrNull(snapshot?.minute);
            if (seenMinute != null && (state.activation.lastSeenMinute == null || seenMinute > state.activation.lastSeenMinute)) {
                state.activation.lastSeenMinute = seenMinute;
                persistState(state);
            }

            const actual = tacticFingerprint(getCurrentTactic());
            if (actual !== experiment.tacticFingerprint) {
                const completed = await closeActive('tactic_changed_checkpoint', snapshot, {
                    nextTacticSource:String(source || 'explicit_checkpoint'),
                    nextTacticFingerprint:actual
                });
                return {active:false,completed};
            }
            if (snapshot?.status === 'finished') {
                const completed = await closeActive('match_finished', snapshot, {nextTacticSource:'finished'});
                return {active:false,completed};
            }

            renderUI();
            return {active:true,completed:null};
        }
        // Lazy redraw watcher: while the panel shows «Тактика загружается…», native
        // tactic controls may still be absent and can be injected anywhere in the
        // document (outside the match-page recovery observer's roots). Re-render
        // on a short interval until controls appear, the experiment resolves, or
        // the panel is removed. The tick budget is per burst (~40 ticks × 300 ms
        // ≈ 12 s), not one-shot: every external renderUI() call restarts the
        // poller with a fresh budget while the button is still waiting, so the
        // watcher keeps running in ~12 s bursts. Never duplicated.
        let readyPollerTimer = null;
        let readyPollerTicks = 0;
        function stopReadyPoller() {
            if (readyPollerTimer == null) return;
            clearInterval(readyPollerTimer);
            readyPollerTimer = null;
        }
        function ensureReadyPoller() {
            if (readyPollerTimer != null) return;
            readyPollerTicks = 0;
            readyPollerTimer = setInterval(() => {
                try {
                    readyPollerTicks += 1;
                    if (!document.getElementById(PANEL_ID) || readyPollerTicks >= 40) { stopReadyPoller(); return; }
                    renderUI();
                    const state = loadState(String(MatchStateParser.getGameId() || ''));
                    const experiment = experimentFor(state);
                    if (!experiment || state?.activation?.status === 'active' || state?.completed) { stopReadyPoller(); return; }
                    if (STATE.tacticControlBridge && controlsAvailable(experiment.controls)) stopReadyPoller();
                } catch (error) {
                    stopReadyPoller();
                    debugWarn('[SLF Tactical Lab] ready poller stopped', error);
                }
            },300);
        }
        function renderUI() {
            const panel = document.getElementById(PANEL_ID);
            if (!panel) return;
            const state = loadState(String(MatchStateParser.getGameId() || ''));
            const experiment = experimentFor(state);
            const status = document.getElementById(STATUS_ID);
            const detail = document.getElementById(DETAIL_ID);
            const button = document.getElementById(BUTTON_ID);
            if (!state || !experiment || !status || !detail || !button) return;
            const populationVersion = state.assignment?.populationVersion || experiment.populationVersion || POPULATION_VERSION;
            const populationCode = experiment.experimentId.match(/^EXP-561-(P\d+)-/)?.[1] || POPULATION_CODE;
            const shortId = experiment.experimentId.replace(/^EXP-561-P\d+-/,'EXP-');
            panel.dataset.experimentId = experiment.experimentId;
            panel.dataset.populationVersion = populationVersion;
            if (state.activation?.status === 'indeterminate') {
                status.textContent = `● ${shortId} ПРЕРВАН · состояние тактики не подтверждено`;
                status.style.color = '#ff9f43';
                detail.textContent = `Применение пресета не подтвердилось (${state.activation.indeterminateReason || 'apply_unverified'}). Тест не завершён и не будет засчитан как обычный.`;
                button.disabled = true;
                button.textContent = 'Тест прерван';
            } else if (state.activation?.status === 'active') {
                status.textContent = `● ${shortId} ACTIVE${state.activation.startedAtMinute!=null?` · применён на ${state.activation.startedAtMinute}'`:''}`;
                status.style.color = '#43f58c';
                detail.textContent = 'Эксперимент применён. Следующая проверка — только по ↻ Подсказка, выбору production preset или финальному парсингу.';
                button.disabled = true;
                button.textContent = 'Эксперимент активен';
            } else if (state.completed) {
                status.textContent = `${shortId} протестирован`;
                status.style.color = '#aeb6cf';
                detail.textContent = `${state.completed.fromMinute ?? '?'}' → ${state.completed.toMinute ?? '?'}' · exposure ${state.completed.durationMinutes ?? '?'}m · ${state.completed.exitReason}`;
                button.disabled = true;
                button.textContent = 'Тест завершён';
            } else {
                status.textContent = `${shortId} · blind challenger · Population ${populationCode}`;
                status.style.color = '#ffd76a';
                detail.textContent = state.lastError || 'Параметры скрыты. Один клик применит только tactical controls; расстановка игроков не меняется.';
                const ready = !!STATE.tacticControlBridge && controlsAvailable(experiment.controls);
                button.disabled = !ready;
                button.textContent = ready ? 'Применить эксперимент' : 'Тактика загружается…';
                if (!ready) ensureReadyPoller();
            }
        }
        async function mountUI(snapshot = null) {
            if (!location.pathname.includes('/game.php')) return false;
            if (!snapshot) {
                try { snapshot = SnapshotEngine.build(); } catch (_) { return false; }
            }
            if (!isOwnedLive(snapshot)) return false;
            const state = ensureAssignment(snapshot);
            if (!state?.assignment) return false;
            const recommendation = document.getElementById('slf-parser-recommendation');
            // fm2026v2 tactic cards (issue #370)
            const fallback = document.getElementById('slf-match-parser-panel') ||
                document.querySelector('.control_field_1') ||
                document.querySelector('.ui-tactic-manager__form, form.tactics__form, .ui-tactic__wrap');
            if (!recommendation && !fallback) return false;
            let panel = document.getElementById(PANEL_ID);
            if (!panel) {
                panel = document.createElement('section');
                panel.id = PANEL_ID;
                panel.style.cssText = 'display:flex;align-items:center;gap:7px;flex-wrap:wrap;width:100%;margin:7px 0 0;padding:7px 9px;box-sizing:border-box;background:#141824;border-top:1px solid #6f5c20;border-radius:6px;color:#eef1f8;font-family:Arial,sans-serif;font-size:11px;';
                const title = document.createElement('strong');
                title.textContent = 'Tactical Lab';
                title.style.cssText = 'color:#ffd76a;white-space:nowrap;';
                const status = document.createElement('span'); status.id = STATUS_ID; status.style.cssText = 'font-weight:600;';
                const button = document.createElement('button'); button.id = BUTTON_ID; button.type = 'button'; button.textContent = 'Применить эксперимент';
                button.style.cssText = 'padding:5px 9px;border:1px solid #8b7328;border-radius:7px;background:#2b2718;color:#ffe18a;cursor:pointer;font-weight:600;';
                button.addEventListener('click',async()=>{
                    if (button.disabled) return;
                    button.disabled = true; button.textContent = 'Применяю…';
                    const result = await activate();
                    if (!result?.ok) {
                        const current = loadState(String(MatchStateParser.getGameId() || ''));
                        if (current) { current.lastError = result?.reason || current.lastError || 'Не удалось применить эксперимент.'; persistState(current); }
                    }
                    renderUI();
                });
                const detail = document.createElement('span'); detail.id = DETAIL_ID; detail.style.cssText = 'flex:1 1 100%;color:#aeb6cf;font-size:10px;line-height:1.3;';
                panel.append(title,status,button,detail);
                if (recommendation) recommendation.appendChild(panel);
                else if (fallback?.parentNode) fallback.parentNode.insertBefore(panel,fallback.nextSibling);
            } else if (recommendation && panel.parentElement !== recommendation) {
                recommendation.appendChild(panel);
            }
            renderUI();
            return true;
        }

        function install() {
            if (STATE.tacticalLabRuntime?.schema === 'slf_tactical_lab_runtime_v1' && STATE.tacticalLabRuntime?.populationVersion === POPULATION_VERSION) return true;
            if (typeof SnapshotEngine === 'undefined' || typeof EventTracker === 'undefined' || typeof MatchStateParser === 'undefined') return false;
            population = buildPopulation();
            installPersistBridge();
            installTelemetryBridge();
            STATE.tacticalLabRuntime = {
                schema:'slf_tactical_lab_runtime_v1',
                populationVersion:POPULATION_VERSION,
                populationSize:POPULATION_SIZE,
                getPopulation(populationVersion){
                    const version = populationVersion == null ? '' : String(populationVersion);
                    if (!version || version === POPULATION_VERSION) return clone(population || (population = buildPopulation()));
                    if (version === LEGACY_P04_VERSION) return clone(legacyP04Population || (legacyP04Population = buildP04Population()));
                    if (version === LEGACY_P03_VERSION) return clone(legacyP03Population || (legacyP03Population = buildP03Population()));
                    if (version === LEGACY_P02_VERSION) return clone(legacyP02Population || (legacyP02Population = buildP02Population()));
                    return null;
                },
                getAssignment(gameId){return clone(loadState(String(gameId||MatchStateParser.getGameId()||''))?.assignment||null);},
                assignForGame(gameId){const experiment=selectExperiment(String(gameId||''));return {experimentId:experiment.experimentId,genomeFingerprint:experiment.genomeFingerprint,parentExperimentId:experiment.parentExperimentId,selectionWeightPct:experiment.selectionWeightPct};},
                activate,closeActive,checkpoint,isActive,markIndeterminate,mountUI,
                flushOutbox(){return flushOutbox(loadState(String(MatchStateParser.getGameId()||'')));}
            };
            void mountUI();
            const state = loadState(String(MatchStateParser.getGameId() || ''));
            if (state?.outbox?.length) void flushOutbox(state);
            return true;
        }

        const boot = () => {
            if (install()) return;
            let attempts = 0;
            const timer = setInterval(()=>{
                attempts += 1;
                if (install() || attempts >= 40) clearInterval(timer);
            },100);
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,0),{once:true});
        else setTimeout(boot,0);
    })();
