# Tasks — Live tactic mismatch (#523)

Issue: #523. Base: `fff7a385a0be0ee126e8178a4f36715e40fff0c5`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| CO1-T1 | `tactic-mismatch-model.js` (new pure module): `passiveOpening/passiveBuildup/passiveAttack`, `openingEligibility`, `equalGapException`, `computeTacticMismatch` with bridge validation, canon/s1–s6 gates, three reasons, deterministic messages. | R1–R3, R5–R10, R13 |
| CO1-T2 | `tactic-preset-direction-policy.js`: `openingMismatchCandidate` via shared `equalGapException` in `runTacticalSuiteV11`; single gap-branch change in `classifyTraced`. | R3, R4 |
| CO1-T3 | `re-plan-engine.js` `selectPreset`: hold/urgency clear, guard-ordered `computeFinalTactic` recompute (engine not re-called, safe degrade), attach/delete `ruleDecision.tacticMismatch`. | R11 |
| CO1-T4 | `bundle-order.json`: register module before `re-plan-engine.js`, dependency-audit entry, `expectedModuleCount` 97. | R5 (load order) |
| CO1-T5 | SDD set `specs/523-live-tactic-mismatch/{spec,plan,tasks}.md`. | all |
| CO1-T6 | Verification: bundle-order check, 9 existing suites, sync check, `git diff --check`, probe `/tmp/opencode/co1-523/probe.mjs` (i)–(v) + extras. | R1–R13 |
| CO2-T1 | Hint UI surface: render `ruleDecision.tacticMismatch` («Подсказка») + local projection apply button under the token-wide lifecycle (stale answer applies neither action). **Done** — verified by `tools/test-tactic-mismatch.mjs`, `tools/test-llm-second-opinion.mjs`, `tests/test-llm-match-refresh.mjs` (37/37). | R12 |
| CO2-T2 | LLM second-opinion payload carries `tacticMismatch`; advisor receives it as context, never as an apply instruction. **Done** — verified by `tools/test-llm-second-opinion.mjs`, `tools/test-tactic-mismatch.mjs`. | R12 |
| CO2-T3 | VPS advisor: `tacticMismatch` payload field + commentary; apply stays a local projection of `targetVector`. **Done** — verified by `vps/api/test_advisor.py` (170 tests). | R12 |
| TE1-T1 | Permanent `tools/` tests pinning R1–R13 and the spec Gherkin scenarios (promote CO1 probe cases). **Done** — `tools/test-tactic-mismatch.mjs` (1056 lines) + extended `tools/test-tactical-situation-diversity.mjs` + `vps/api/test_advisor.py` + `tests/test-llm-match-refresh.mjs`; CI workflows wired (`quality-integration.yml` + `build-latest-release.yml`). | R1–R13 |
| RV-T1 | Peer verification/review of CO1+CO2 diff against this spec. **Done** — peer verification PASS (1 MEDIUM: missing UI lifecycle tests → fixed in TE2); adversarial review REQUEST_CHANGES (F1 rejected with evidence — foreign-only `renderManualRecommendation` path; F2 tests gap accepted and closed by TE2). Review pack `/tmp/opencode/review-pack-523` (+ r2). | all |
| TE2-T1 | UI lifecycle tests via `window.SLFStrategyTaskAInternals` seam (slot mount/replace/clear, token-wide apply states, stale checks, late answer drop, sibling invalidation, real-engine chase/protection, missing `strengthContext`). **Done**. | R12 |
| DL-T1 | Delivery: commit/push/PR/merge per admitted scope; release via normal lane. | all |

## Acceptance traceability

| Spec rule | Tasks | Evidence |
|---|---|---|
| R1 passive predicate | CO1-T1 | probe (i)/(ii); model unit checks |
| R2 opening eligibility | CO1-T1 | probe (i), (iii) |
| R3 equal-only exception | CO1-T1, CO1-T2 | probe (i), (iii) |
| R4 classification | CO1-T2 | probe (i) flag-only path, (ii) unchanged fallback |
| R5 mismatch object | CO1-T1 | probe (v) targetVector/changedControls/message |
| R6 gates | CO1-T1 | probe extras (canon, s5, legitimate protection) |
| R7 passive_opening | CO1-T1 | probe (v) |
| R8 passive_chasing | CO1-T1 | probe extra chasing case |
| R9 reckless_protection | CO1-T1 | probe extra protection case |
| R10 no underdog warning | CO1-T1 | by construction (three reasons only); TE1 to pin |
| R11 guard recompute + attach | CO1-T3 | probe (iv) |
| R12 no auto-apply / stale | CO2-T1..T3, TE2-T1 | `tools/test-tactic-mismatch.mjs`, `tools/test-llm-second-opinion.mjs`, `vps/api/test_advisor.py` (170), `tests/test-llm-match-refresh.mjs` (37/37) |
| R13 canon unresolved | CO1-T1 | probe extra unresolved-canon case; 477 suite green |

## Definition of Done

- [x] Pure model module implements R1–R3, R5–R10, R13 fail-closed, with bridge validation.
- [x] Direction policy sets the flag only via shared `equalGapException`; the single gap-branch change preserves all other classification behaviour.
- [x] `selectPreset` recomputes `finalTactic` after the guard (no engine re-call) and attaches or deletes `tacticMismatch`; stale mismatch never survives.
- [x] Bundle registration + audit pass (`node tools/check-bundle-order.mjs`, 97 modules).
- [x] Existing suites green unchanged: tactical-situation-diversity, tactic-fallback-hold-current, dave56-etalon-matcher, 477-canon-situation-presets, final-tactic-merge, dave56-etalon-panel, dave56-etalon-apply-contract, llm-second-opinion, tactic-bridge-v10; `sync-dave56-etalon --check` and `git diff --check` clean. Probe evidence: `/tmp/opencode/co1-523/probe.mjs`.
- [x] SDD set created (`specs/523-live-tactic-mismatch/`).
- [x] CO2: hint UI surface + apply button (token-wide lifecycle), LLM payload, VPS advisor `tacticMismatch`.
- [x] TE1: permanent tests pinning R1–R13 / Gherkin scenarios.
- [x] Peer verification/review (PASS with 1 MEDIUM fixed in TE2; adversarial REQUEST_CHANGES dispositioned — F1 rejected with evidence, F2 closed by TE2).
- [ ] Delivery (commit/push/PR) under the admitted scope — pending orchestrator.
- [ ] No production data was mutated; nothing committed, pushed or deployed yet (CO1/CO2/TE1/TE2 all uncommitted in the working tree).
