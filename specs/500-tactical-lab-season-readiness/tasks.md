# Tasks — Season readiness: P05 two-arm population and sufficiency evidence (#512)

Issue: #512. Base: `a3625a65457acc930d0f00a48bf59cced053a626`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | `src/modules/tactics-presets/tactical-lab-v1.js`: `P05_SELECTION` (2 arms, 50/50), `buildPopulation()` generation 4, frozen P02–P04 builders with explicit code/version/generation, `getPopulation(version)` resolver, `KNOWN_POPULATION_VERSIONS` preservation and unknown fail-closed in `ensureAssignment`/`experimentFor`, explicit decision absence reasons and decision-time fact forwarding. | R1, R2, R3 |
| T2 | `tests/test-tactical-lab-p05-transition.mjs` (new): T1 identity/genomes/weights; T2 deterministic assignment via the FNV-1a replica; T3 P02/P03/P04 preservation with identity, events and controls, completed experiment not reused; T4 unknown fail-closed; T5 P01 identity without invented controls; T6 naive-transition RED vs real GREEN; T7 finished-result preservation. | R1, R2 |
| T3 | `tests/test-tactical-lab-p04-transition.mjs`: P04 assertions retargeted to the frozen legacy resolver; fresh assignment is now P05. Existing P04 coverage is not weakened. | R1, R2 |
| T4 | `tools/test-tactical-decision-linkage.mjs`: entry-context key set with both absence fields, `advisor_unavailable`/`no_valid_decision`/`decision_missing_action` (missing action and empty action object, live and persisted), `record_unavailable`/`game_identity_rejected`, persisted `decidedScoreState` forwarded verbatim, live decision does not invent it, `score` and `vetoedPresets` propagated. | R3 |
| T5 | `vps/exporter-rag/slf_tactical_lab_v1.py`: `PROSPECTIVE_POPULATION`, `coverage_gate`, `growing_denominator_gate`, arm identity in cell keys and `arm_counts`, `sufficiency_scope`, `build_sufficiency`, `decision_availability`; `vps/exporter-rag/test_slf_tactical_lab_v1.py` pins 135/192 pass, 134/192 fail, 241/344 pass, 240/343 fail, zero denominator, exclusion reasons, per-arm counts, privacy. | R4 |
| T6 | `vps/ops/cleanup_guard.py` (new) and the narrow tools (`purge_unknown_tactics.py`, `purge_invalid_match_results.py`, `quarantine_duplicate_results.py`): frozen manifest, preflight immediately before mutation, quiesce-before-backup ordering, stale-preview rejection, post-apply survivor/untouched verification, operator digest required for apply; `vps/ops/tests/test_cleanup_guards.py` proves each guard RED without it. | R5 |
| T7 | `data/tactics/tactical-lab-contract-v1.json`: P05 population block (`slf_tactical_lab_561_p05`, supersedes `..._p04`, size 2, `season_arm: 2`, weights 50/50, unchanged native domains) plus explicit `legacyPopulations` for P02/P03/P04. | R1, R2 |
| T8 | `specs/500-tactical-lab-season-readiness/{spec,plan,tasks}.md` (this set), Status Active. | all |
| T9 | Verification (delivery run, not re-run by the spec follow-up): `node tests/test-tactical-lab-p05-transition.mjs`; `node tests/test-tactical-lab-p04-transition.mjs`; `node tools/test-tactical-decision-linkage.mjs`; `python3 vps/exporter-rag/test_slf_tactical_lab_v1.py`; the VPS ops suite including `vps/ops/tests/test_cleanup_guards.py` (74 tests in `vps/ops/tests`, 165 by root discovery); `node tools/check-bundle-order.mjs`; `git status --short`. | all |

## Acceptance traceability

| Spec rule | Tasks | Evidence |
|---|---|---|
| R1 population identity | T1, T2, T7 | P05 transition T1/T2; contract `populationVersion`, `groups`, `selectionWeightsPct` |
| R2 legacy resolution and fail-closed | T1, T2, T3, T7 | P05 transition T3–T7; P04 transition; `legacyPopulations` |
| R3 linkage diagnostics | T1, T4 | decision-linkage assertions; `captureActivationProductionDecision` |
| R4 sufficiency metrics and gate | T5 | exporter direct test; `sufficiency_scope`/`coverage_gate` |
| R5 cleanup manifest binding | T6 | ops guard tests (6 guards) |
| R6 no automatic promotion | T5, T7 | contract `productionBoundary.automaticProductionPromotion: false`; evaluation contract `promotionRequiresHumanApproval: true` |

## Definition of Done

- [ ] P05 is the current population: 2 arms, 50/50, generation 4, ids `EXP-561-P05-0001..0002`, baseline = exact P04 base, challenger = `press_line` 3 only.
- [ ] P02/P03/P04 in-flight assignments keep identity, controls, activation and completion; P04 is frozen exactly as shipped.
- [ ] Unknown historical population versions are never reset or reassigned; P01 stays identity-only.
- [ ] `productionRecommendation` is never fabricated: absence is reason-coded (`advisor_unavailable`, `no_valid_decision`, `decision_missing_action`) and the persisted fallback reason is separate (`record_unavailable`, `game_identity_rejected`).
- [ ] `decidedScoreState` is forwarded only from the durable record and never from the activation-time score state.
- [ ] The exporter reports four independent metrics per scope and per arm, with no composite, and the gate is the exact integer `10n >= 7d`; 135/192 passes, 134/192 fails, 241/344 passes, 240/343 fails.
- [ ] Growing-denominator output is labeled as an arithmetic assumption and does not rewrite historical evidence.
- [ ] Cleanup apply verifies the frozen manifest immediately before mutation and requires the operator digest; source drift (including same-count identity replacement), stale preview and survivor mismatch all abort without a successful apply.
- [ ] Writers are quiesced before the final verification and the backup; the backup precedes the rewrite.
- [ ] No automatic promotion exists, and 30 effective samples is documented as a collection threshold, not proof of superiority.
- [ ] `data/tactics/tactical-lab-contract-v1.json` is valid JSON and keeps every other field (native domains included).
- [ ] No production data was mutated, nothing was committed, pushed or deployed.
