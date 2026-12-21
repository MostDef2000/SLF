# Spec — Season readiness: P05 two-arm population and sufficiency evidence (#512)

Issue: #512. Base: `a3625a65457acc930d0f00a48bf59cced053a626`. Status: Active.
Contour: userscript (`src/**`), VPS exporter and ops (`vps/**`), tools/tests. No production data mutation, no game mutation by tests, no release artifact edit.

## Problem and decision

Three generations of the tactical lab have been discovery populations: P02 (64 seeded mutations, orthogonal, deterministic-random and extreme controls), P03 (six validation repeats of the strongest P02 parents) and P04 (six one-factor-at-a-time hypothesis arms on the production base vector). The lab can attribute outcomes per arm, but the season question is different: does one clearly defined challenger beat the frozen baseline over a season while every historical assignment stays resolvable and attributable?

Owner decisions for #512:

1. **Two-arm season population.** P05 has exactly two equally weighted arms (50/50): a frozen baseline that repeats the exact P04 base vector (`Emery_BalancedBase_v11`) and a challenger that differs only in `press_line` (`3` instead of `2`). No other control changes, so the season comparison stays one-factor-at-a-time against an unchanged historical baseline.
2. **History stays resolvable.** P02, P03 and P04 are legacy populations: an in-flight assignment keeps its identity, its controls, its activation and its completion record. P04 is frozen exactly as shipped, so a future selection change can never rewrite in-flight P04 assignments.
3. **Unknown fails closed.** A stored assignment on an unknown historical version is never reset, never reassigned, and no lifecycle event is invented for it. P01 stays identity-only: its assignment is preserved but no controls are invented.
4. **Evidence before any claim.** Four independent sufficiency metrics, no composite; the 70% gate is an exact integer comparison. A growing-denominator projection is arithmetic only and never rewrites historical evidence.
5. **Cleanup is bound to a frozen preview.** The narrow tactical cleanup tools may delete nothing unless the live collections still match the preview manifest and the operator confirmed that manifest's digest.
6. **No automatic promotion.** Thirty effective samples is a collection threshold, not proof of superiority. Nothing is promoted, applied or made the production default automatically.

## Scope

- `src/modules/tactics-presets/tactical-lab-v1.js`: P05 selection and builder, frozen P02–P04 legacy builders, preservation/fail-closed assignment logic, explicit decision-linkage diagnostics and decision-time fact forwarding.
- `tests/test-tactical-lab-p05-transition.mjs` (new) and `tests/test-tactical-lab-p04-transition.mjs` (P04 assertions retargeted to the frozen legacy resolver).
- `tools/test-tactical-decision-linkage.mjs`: absence reasons, no fabricated decisions, `decidedScoreState`, `score`, `vetoedPresets`.
- `tools/test-tactical-situation-diversity.mjs`: P05 contract values and the frozen P04 legacy population (no pre-P05 pinning left).
- `vps/exporter-rag/slf_tactical_lab_v1.py` (+ direct test): arm identity, sufficiency scopes, four independent metrics, exact integer 70% gate, growing-denominator arithmetic, reason-coded exclusions.
- `vps/ops/cleanup_guard.py` (new), `vps/ops/purge_unknown_tactics.py`, `vps/ops/purge_invalid_match_results.py`, `vps/ops/quarantine_duplicate_results.py` (+ ops tests): frozen-preview manifest binding, quiesce ordering, operator confirmation.
- `data/tactics/tactical-lab-contract-v1.json`: P05 population block with declared legacy populations.
- `specs/500-tactical-lab-season-readiness/{spec,plan,tasks}.md` (this set).

Out of scope: production data mutation, automatic promotion or policy change, new raw collections, release artifact edits, and any change to the production advisor's decision logic.

## Binding architecture

```text
userscript (tactical-lab-v1.js)
  P05_SELECTION ──> buildPopulation() ──> assignment (hash32("P05|gameId") % 100, weights 50/50)
  legacy builders ──> getPopulation(<version>) / experimentFor(state)
  ensureAssignment: unknown -> untouched | known legacy (P01-P04) -> preserved | none/current -> assign P05
  captureActivationProductionDecision
    live advisor / snapshot.ruleDecision ──> recommendation (+ additive linkage fields)
    durable lastRuleDecisionRecord ──> persisted fallback (+ decidedScoreState verbatim)
    none ──> {productionRecommendation: null, productionRecommendationAbsence, persistedDecisionAbsence}

VPS exporter (slf_tactical_lab_v1.py)
  assignment + activation + completion + result rows
    ──> arm_counts keyed by "populationVersion|experimentId"
    ──> sufficiency_scope: 4 independent metrics + integer 70% gate + reason-coded exclusions
    ──> build_sufficiency: prospective P05 scope | cumulative scope | legacy version counts

VPS ops (cleanup_guard.py + narrow tools)
  preview ──> frozen manifest (source sha256, removal identity digest,
              survivor payload digest, criteria, overlaps, backup)
  apply ──> quiesce ──> preflight(manifest, live, confirmation digest)
        ──> backup ──> re-verify ──> rewrite ──> post-verify (survivors + untouched)
```

## Behavior clauses

- **R1 Population identity.** P05 is `slf_tactical_lab_561_p05`, size 2, deterministic, immutable ids, generation 4: `EXP-561-P05-0001` (`season_arm:frozen_baseline`, exact P04 base vector, distance 0) and `EXP-561-P05-0002` (`season_arm:press_line_challenger`, base vector with `press_line: "3"`, non-zero distance). Weights are 50/50 and sum to 100. Assignment is `hash32("slf_tactical_lab_561_p05|<gameId>") % 100` walked against the cumulative weights, so the same game id always yields the same arm and the assignment carries that arm's weight.
- **R2 Legacy resolution and fail-closed.** `getPopulation(<version>)` resolves P02 (64 arms, generation 1), P03 (6 arms, generation 2, weights 35/35/10/10/5/5), P04 (6 arms, generation 3, weights 35/35/10/10/5/5) and P05; P01 and unknown versions return `null`. A stored assignment on a known version is preserved byte-identically through mount, activation and finished-result submission; the activation event and the result row carry that historical version and experiment id. A completed experiment is never reused. An unknown version leaves the stored state byte-identical (no reset, no reassignment, no fabricated event) and cannot activate. P01 keeps its identity and applies no controls.
- **R3 Linkage diagnostics.** The activation entry context always keeps `productionRecommendation` explicit: a real decision object, or `null`. When it is `null`, `productionRecommendationAbsence` is one of `advisor_unavailable` (no advisor and no snapshot decision), `no_valid_decision` (advisor available but returned nothing) or `decision_missing_action` (a decision object without a usable action: missing action or empty preset; no persisted fallback is attempted). Independently, `persistedDecisionAbsence` is `record_unavailable`, `game_identity_rejected` (durable record belongs to another game), `decision_missing_action` (the durable record's decision has no usable action) or `null` (no fallback attempted / fallback succeeded). A recommendation is never fabricated from partial data: a decision is usable only when its compacted action carries a non-empty preset, so an empty action object is reported as `decision_missing_action`, never compacted into a recommendation with a null preset. Decision-time facts are forwarded verbatim and never substituted: `decidedScoreState` comes only from the durable record, never from the activation-time score state, and is absent for live decisions; `score` and `vetoedPresets` are additive raw values.
- **R4 Sufficiency metrics and gate.** The exporter scopes rows into `prospectiveP05` (only `slf_tactical_lab_561_p05`) and `cumulative` (all rows, with `legacyPopulationVersions` counted separately), and reports per scope: raw counts, analysis-eligible activations, reason-coded exclusions (`missingEntryContext`, `missingDecisionRecommendation`, `missingCompletedPhase`, `missingFinishedResult`, `unresolvedResultOutcome`; primary reason plus per-reason counts, zero/single-activation arms; policy `analytical_exclusion_only_never_deletion`), per-arm counts keyed by `populationVersion|experimentId`, and four independent metrics with no composite: `finishedResultLinkageAmongActivations`, `completedActivationsWithResolvedOutcomes`, `productionDecisionAvailability` (with `recommendationAvailable`, `decisionLinked`, `samples`) and `finalPresetAttributionAmongEligibleResults`. The gate is exact integer arithmetic: with denominator `d > 0`, it passes iff `10*n >= 7*d`; a zero denominator is not applicable and never passes. The growing-denominator projection solves `10*(n+x) >= 7*(d+x)` (i.e. `3x >= 7d - 10n`) under the explicit assumption that every future activation is fully linked; it promises no time-based convergence and rewrites no history.
- **R5 Cleanup manifest binding.** A preview freezes into `slf_cleanup_preview_manifest_v1`: per source collection `{path, exists, sizeBytes, sha256}`, removal `{count, identitySha256}`, survivors `{count, payloadSha256}`, criteria, overlaps and backup characteristics. An apply run verifies source bytes, removal identities and survivor payloads against the manifest immediately before mutation, and requires the operator-supplied digest of that manifest. Any mismatch aborts with no deletion. Writers are quiesced before the final verification and the backup; the backup precedes the rewrite and the service restart follows it. A stale preview from an earlier sequential run is rejected and needs a fresh preview plus its own digest. Post-apply verification raises on any survivor or untouched-collection mismatch instead of reporting partial success.
- **R6 No automatic promotion.** Arm counts and gate results are evidence for a human decision only. The production boundary keeps `automaticProductionPromotion: false`, the evaluation contract keeps `promotionRequiresHumanApproval: true`, and a sample threshold (including `effectiveSamples.minimumForAutomaticPolicyChange: 30`) is a collection/eligibility gate, never proof that one arm is superior.

## Acceptance

```gherkin
Feature: Season-ready tactical population and sufficiency evidence

  Rule: R1 — P05 assigns one of two equally weighted season arms
    Scenario: A fresh match draws a P05 arm deterministically
      Given no stored tactical-lab assignment for the game
      When the lab assigns an experiment
      Then the assignment population version is "slf_tactical_lab_561_p05"
      And the arm is hash32("slf_tactical_lab_561_p05|<gameId>") % 100 walked against weights [50, 50]
      And the same game id always yields the same arm
      And the assignment carries the selected arm's weight

    Scenario: The two arms differ only by press_line
      Given the P05 population
      Then EXP-561-P05-0001 is the exact frozen P04 base vector
      And EXP-561-P05-0002 equals the base vector with press_line "3"
      And both arms are generation 4 with no parent experiment
      And their weights are 50 and 50

  Rule: R2 — Historical populations resolve; unknown populations fail closed
    Scenario: A P02, P03 or P04 in-flight assignment survives the P05 switch
      Given a stored assignment on "slf_tactical_lab_561_p02", "..._p03" or "..._p04"
      When the P05 runtime mounts and activates
      Then the assignment identity, activation and completion records are unchanged
      And the applied controls come from that historical population
      And the activation event carries the historical population version and experiment id

    Scenario: An already completed experiment is never reused
      Given a P04 assignment with an active activation and a completed record
      When activation is attempted
      Then it is refused
      And the stored state is byte-identical afterwards

    Scenario: Unknown historical population
      Given a stored assignment on "slf_tactical_lab_561_p99"
      When the runtime mounts or tries to activate
      Then the stored state is untouched (no reset, no reassignment)
      And no lifecycle event is fabricated
      And no controls are invented

    Scenario: P01 is identity-only
      Given a P01 assignment
      When the runtime mounts or activates
      Then its identity is preserved
      And no P01 population and no controls are invented

    Scenario: The contract declares the current and legacy populations
      Given data/tactics/tactical-lab-contract-v1.json
      Then populationVersion is "slf_tactical_lab_561_p05"
      And it supersedes "slf_tactical_lab_561_p04"
      And legacyPopulations lists P02, P03 and P04 as resolvable
      And the native control domains are unchanged

  Rule: R3 — Decision linkage is explicit, never fabricated
    Scenario: No advisor and no durable record
      Given the snapshot has no advisor and no persisted decision
      When the activation entry context is built
      Then productionRecommendation is null
      And productionRecommendationAbsence is "advisor_unavailable"
      And persistedDecisionAbsence is "record_unavailable"

    Scenario: Advisor available but returns no decision
      Given the advisor is available and yields nothing
      And no durable record exists
      Then productionRecommendationAbsence is "no_valid_decision"
      And persistedDecisionAbsence is "record_unavailable"

    Scenario: Decision object without a usable action
      Given a decision object with no action or an empty action object
      Then productionRecommendation is null
      And productionRecommendationAbsence is "decision_missing_action"
      And no persisted fallback is attempted
      And persistedDecisionAbsence is null

    Scenario: Durable record belongs to another game
      Given the persisted record's gameId differs from the match
      Then productionRecommendation is null
      And persistedDecisionAbsence is "game_identity_rejected"

    Scenario: Durable record without a usable action
      Given the durable record's decision has an empty action object
      Then productionRecommendation is null
      And persistedDecisionAbsence is "decision_missing_action"

    Scenario: A persisted decision after reload forwards decision-time facts
      Given the durable record carries decidedScoreState
      When it becomes the activation recommendation
      Then decidedScoreState is forwarded verbatim
      And it is never replaced by the activation-time score state
      And score and vetoedPresets are carried additively

    Scenario: A live decision invents no decision-time score state
      Given a live advisor decision
      Then decidedScoreState is absent
      And decidedAt, decidedMinute and decisionAgeMinutes describe the live decision

  Rule: R4 — Four independent metrics behind an exact integer gate
    Scenario: One scope reports four independent metrics
      Then finishedResultLinkageAmongActivations, completedActivationsWithResolvedOutcomes,
           productionDecisionAvailability and finalPresetAttributionAmongEligibleResults
           are each reported with numerator, denominator, ratio and pass verdict
      And no composite score exists

    Scenario Outline: Fixed denominator
      Given <n> of <d> activations have linked finished results
      Then the gate passes exactly when 10*<n> >= 7*<d>
      Examples:
        | n   | d   | passes | note           |
        | 135 | 192 | yes    | 70.31 percent  |
        | 134 | 192 | no     | 69.79 percent  |
        | 89  | 192 | no     | needs 46 more  |

    Scenario: Growing denominator is arithmetic only
      Given 89 of 192 activations are linked
      When every future activation is assumed fully linked
      Then 151 more links still fail (240/343)
      And 152 more links pass (241/344)
      And the historical 89/192 evidence is unchanged

    Scenario: A zero denominator never passes
      Given no activations in scope
      Then the gate is not applicable
      And it does not pass

    Scenario: Arm identity separates cells
      Given two arms share the same decision preset and context
      Then their decision outcome cells stay separate by populationVersion and experimentId
      And per-arm counts are keyed by "populationVersion|experimentId"

  Rule: R5 — Cleanup applies only against a frozen, confirmed preview
    Scenario: Source drift after preview
      Given a frozen preview manifest
      And a source collection changed after the preview
      When apply preflight runs
      Then it aborts with a source-drift error
      And nothing is deleted

    Scenario: Same-count identity replacement
      Given one removable row was replaced by another with the same count
      When apply preflight runs
      Then the removal identity digest mismatches
      And it aborts with nothing deleted

    Scenario: Writers are quiesced before the backup
      Given an apply run against a live service
      Then the service stop precedes the final verification and the backup
      And the backup precedes the rewrite
      And the service restart follows the rewrite

    Scenario: Stale sequential preview
      Given another narrow tool purged the same collection after my preview
      When I apply with the old confirmation digest
      Then the run is rejected
      And a fresh preview plus its own digest is required

    Scenario: Survivor digest mismatch
      Given the rewrite loses or changes one survivor
      Then post-apply verification fails
      And no successful apply is reported

    Scenario: No production deletion without operator confirmation
      Given the operator did not supply the frozen manifest digest
      Then apply refuses to run
      And no collection is modified

  Rule: R6 — Nothing is promoted automatically
    Scenario: An arm reaches the effective-sample threshold
      Given one arm has 30 effective samples
      Then its data may be considered for ranking
      But 30 is a collection threshold, not proof of superiority
      And no arm is promoted, applied or made the production default automatically
```

## NFR assessment

| NFR | Measurable target | Evidence | Status |
|---|---|---|---|
| Safety | Zero deletions without a matching frozen manifest and operator digest; zero reassignments of unknown or legacy in-flight populations; zero automatic promotions | `vps/ops/tests/test_cleanup_guards.py`; `tests/test-tactical-lab-p05-transition.mjs`; contract `productionBoundary` | green in the #512 delivery verification |
| Determinism | The same game id always yields the same P05 arm; each population version keeps immutable ids and genomes | P05 transition test T1/T2; P04 transition test | green in the #512 delivery verification |
| Evidence quality | Four independent metrics, integer gate (`10n >= 7d`), pinned boundaries 135/192, 134/192, 241/344, 240/343 | `vps/exporter-rag/test_slf_tactical_lab_v1.py` | green in the #512 delivery verification |
| Observability | Every unlinked activation carries a reason; every arm is counted separately | exporter exclusions and `arm_counts`; decision-linkage assertions | green in the #512 delivery verification |
| Compatibility | P01–P04 stored assignments, activations and completions are preserved byte-identically | P05 transition test T3–T7; P04 transition test | green in the #512 delivery verification |
| Privacy | Aggregates only; no raw game ids, secrets or tokens in summaries | existing exporter privacy assertions | green in the #512 delivery verification |
| Operability | Cleanup apply is dry-run by default and requires an explicit preview manifest plus digest | `purge_unknown_tactics.py`, `purge_invalid_match_results.py`, `quarantine_duplicate_results.py` CLI contracts | green in the #512 delivery verification |

Evidence status honesty: the verifier commands are listed in `tasks.md` T9; this spec-only follow-up does not re-run them.

## Risks

- **Stale contract consumers.** Any test or tool that pins the contract's P04 population values must move to the frozen legacy resolver or to `legacyPopulations`; otherwise it fails after the P05 update even though runtime behavior is correct. See `plan.md` §3.
- **Small-sample noise.** Two arms with 50/50 assignment collect slowly; the gate can pass or fail on a handful of results. The metrics are descriptive, and the growing-denominator projection is explicitly not a promise.
- **Legacy attribution drift.** If a legacy builder were ever changed implicitly, in-flight assignments would resolve to different controls. The builders pass code, version and generation explicitly and P04 is pinned exactly.
- **Cleanup is destructive by nature.** The manifest binding reduces the risk to "preview exactly what was confirmed"; a mistaken preview is still possible, so the operator digest and the backup remain the last line of defense.
- **Decision absence is not causal.** A missing recommendation is recorded with a reason, never filled in; the season analysis must treat unlinked rows as exclusions, not as neutral outcomes.
