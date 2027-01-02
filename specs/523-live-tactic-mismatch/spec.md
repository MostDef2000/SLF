# Spec — Live tactic mismatch: warn when the played tactic contradicts the situation (#523)

Issue: #523. Base: `fff7a385a0be0ee126e8178a4f36715e40fff0c5`. Status: Active.
Contour: userscript live hints (`src/**`) for the core rule (CO1) and the
hint/advisor surfaces (CO2); VPS advisor payload (`vps/**`, CO2). No
auto-apply, no network/VPS calls in tests, no release artifact edit.

## Problem and decisions

Owner request (match 35425924): the user played the whole match on the
default vector and lost 1:5 (shots 7:39, xG 0.61:4.34) without ever changing
the tactic or making a substitution. The played vector was the untouched
default `2/2/1/2 · 2/1/1/1 · 3 · 2/1/1/1/1`
(def_line/press_line/def_width/press_intense · build_type/build_temp/
build_long/build_fast · style · pass_risk/dribble/cross/corner/shot) —
low tempo, no diagonals, no one-touch play, minimal risk/dribble/cross/shot.
The hint system recommended presets, but nothing flagged that the tactic
actually on the pitch contradicted the match situation, so the passive
default survived the whole game.

Clarified owner answers:

1. **In-match only.** The rule fires during a live match on the fresh
   snapshot; it is not a pre-match or post-match report.
2. **General rule, not a one-off.** The classifier is a pure, deterministic
   rule over (current vector, classified state, guarded decision, merged
   final tactic) — no per-match special cases.
3. **Both surfaces.** The warning appears in the live «Подсказка» hint and
   is also carried to the VPS advisor (`tacticMismatch` payload) so the
   advisor sees the same verdict (CO2).
4. **Default vector is the trigger shape.** The passive-opening predicate
   is built around the default vector's signature (build_temp/build_long/
   build_fast = 1, low pass_risk, dribble = 1, cross or shot = 1, style ≤ 3).

Design v4 decisions (architecture APPROVE v4):

5. **Canon precedence (#477) is absolute.** A matched or addition manual
   canon (`ruleDecision.canon != null`) suppresses `passive_opening`; an
   unresolved canon yields `finalTactic.vector === null` and the rule must
   never apply or warn around it. It is forbidden to bypass an unresolved
   canon.
6. **Legacy etalon scenarios suppress the opening warning.** An active
   s1..s6 scenario (s5 clear-favourite draw included) means the etalon
   already owns the situation; no opening mismatch is raised.
7. **Equal-only gap classification exception.** The numeric-gap fallback
   (`strengthGap <= -8 → pressure_escape`) in `classifyTraced` is skipped
   ONLY when the shared `equalGapException` flag is set: equal strength,
   draw, minute 10–14, known strength, passive current vector. Slight
   advantage is opening-eligible for the diagnostic but never sets the
   classification flag.
8. **Shared opening eligibility.** `openingEligibility` (equal OR
   slight_advantage) is the single predicate used by both the classifier
   and the direction policy — no duplicated logic.
9. **Guard-ordered finalTactic recompute.** After `applyProgressionGuard`,
   if the guarded preset differs from `finalTactic.presetId`, the merged
   tactic is recomputed via the exported pure
   `SLFFinalTacticMergeLayer.computeFinalTactic(snapshot, state,
   snapshot.ruleDecision)` — the engine is never called again. A recompute
   failure leaves the existing `finalTactic` untouched.
10. **Three reasons only.** `passive_opening`, `passive_chasing`,
    `reckless_protection`. There is no generic underdog warning.
11. **No auto-apply.** The mismatch is a diagnostic attached as
    `ruleDecision.tacticMismatch` (`slf_tactic_mismatch_v1`); applying the
    target tactic happens only on an explicit user click (CO2 button),
    under the same token-wide action lifecycle as the final-hint button:
    a stale answer (superseded snapshot/token) applies neither action.
12. **Advisor payload + local projection (CO2).** The VPS advisor receives
    `tacticMismatch` in its payload and may comment on it; the apply button
    is a local projection of `targetVector` — the advisor never applies
    anything and never overrides the guarded target.

## Scope

CO1 (this order, core):

- `src/modules/strategy-data-recommendations/tactic-mismatch-model.js`
  (new pure module, `window.SLFTacticMismatchModel`): predicates,
  `openingEligibility`, `equalGapException`, `computeTacticMismatch`.
- `src/modules/tactics-presets/tactic-preset-direction-policy.js`:
  `openingMismatchCandidate` flag + the single gap-branch change.
- `src/modules/strategy-data-recommendations/re-plan-engine.js`:
  guard-ordered recompute + attach/clear `ruleDecision.tacticMismatch`.
- `src/app/bundle-order.json`: register the new module (97 modules) +
  dependency-audit entry.
- `specs/523-live-tactic-mismatch/{spec,plan,tasks}.md` (this set).

CO2 (companion order, not CO1): hint UI surface
(`strategy-data-task-a-ui-extension.js`), LLM second-opinion payload
(`llm-second-opinion.js`), VPS advisor `tacticMismatch` payload and the
local projection apply button.

Out of scope: preset ranking/veto changes beyond the one gap branch,
`finalTactic` schema/source/strong semantics, canon/etalon layers,
release artifacts, commits/pushes/deploys.

## Requirements

- **R1 — Passive opening predicate.** `passiveOpening(vector)` holds iff
  `build_temp='1' && build_long='1' && build_fast='1' && pass_risk<=2 &&
  dribble='1' && (cross='1' || shot='1') && style<=3` (string ordinals).
  `passiveBuildup` / `passiveAttack` are its two halves.
- **R2 — Opening eligibility.** True only when ALL hold: snapshot owned
  (`matchOwnership !== 'foreign'`) and live (`status !== 'finished'`);
  score state `draw`; minute in [10,14]; `strengthContext.known === true`
  and (mode `equal` OR mode `advantage` with bucket `slight_advantage`);
  current vector from `snapshot.currentTactic` satisfies R1 (missing → false).
- **R3 — Equal-only exception.** `equalGapException = openingEligibility &&
  mode === 'equal'`. It is the only flag that may skip the gap fallback.
- **R4 — Classification.** In `classifyTraced`, the last gap branch is
  `transitionThreat || (strengthGap <= -8 && openingMismatchCandidate !== true)
  || opponent_stronger → pressure_escape`; all earlier branches unchanged
  and evaluated first. Outside the flag, behaviour is byte-identical.
- **R5 — Mismatch object.** `computeTacticMismatch` returns null or
  `{schema:'slf_tactic_mismatch_v1', reason, strengthMode, minute,
  scoreState, targetPresetId, targetVector, changedControls, message}`
  where `targetVector` is exactly `finalTactic.vector` (14 string ordinals
  + priority), `changedControls` lists differing keys among the 14 +
  `priority`, and `message` is deterministic Russian ≤ ~200 chars.
- **R6 — Gates.** Null unless: `finalTactic.schema === 'slf_final_tactic_v1'`
  with a complete valid vector (validated via
  `NativeTemplateMapping.pluginVectorToSiteData`); current vector valid
  where used; at least one changed control; snapshot owned live; guard
  result valid (not hold).
- **R7 — passive_opening.** Requires R2 eligibility, guarded situation
  `default_start`, `ruleDecision.canon == null` (and no canon on
  finalTactic), no active legacy s1..s6 scenario, non-null target vector.
- **R8 — passive_chasing.** Score `losing`, situation in
  `controlled_chase|late_high_pressure|positional_siege`, current meets
  PASSIVE_ATTACK && PASSIVE_BUILDUP, target progress
  (pass_risk+dribble+cross+shot+build_temp+build_fast+build_long+style)
  ≥ current + 3, no attack-key regression, changedControls non-empty.
- **R9 — reckless_protection.** Score `winning`, minute ≥ 70,
  current style ≥ 4 and pass_risk ≥ 4, situation in
  `protect_lead|protect_lead_with_outlet|emergency_lock|lead_press_hold`,
  target protective (style or pass_risk lower, and at least one ≤ 3).
- **R10 — No generic underdog warning.** Disadvantage alone never warns.
- **R11 — Guard recompute.** In `selectPreset` after the guard: hold path
  clears `tacticMismatch`; preset mismatch recomputes `finalTactic` via
  the exported pure function (engine not re-called; failure keeps existing);
  then mismatch is computed from the guarded decision and attached, or the
  property is deleted when null. Stale mismatch never survives.
- **R12 — No auto-apply / stale answers.** Nothing is applied by the rule;
  CO2's apply action follows the token-wide lifecycle — a stale answer
  applies neither the final-hint action nor the mismatch action.
- **R13 — Canon unresolved.** `finalTactic.vector === null` → no mismatch,
  no rule apply; the unresolved-canon reference stays authoritative.

## Acceptance scenarios (Gherkin)

```gherkin
Feature: Live tactic mismatch (#523)

  Scenario: Passive equal opening warns with the exact guarded target
    Given an owned live snapshot, 0:0 at the 12th minute
    And powers 1643 vs 1684 (equal strength, gap -41)
    And the current tactic is the passive default vector
      2/2/1/2 · 2/1/1/1 · 3 · 2/1/1/1/1
    When the guarded decision classifies the situation
    Then classification reaches default_start only via the equal-gap flag
    And ruleDecision.tacticMismatch.reason == 'passive_opening'
    And tacticMismatch.targetVector == 2/2/2/2 · 2/2/2/2 · 3 · 3/2/2/1/2
      (the guarded Emery_BalancedBase_v11 vector for this scenario)
    And changedControls lists exactly the differing controls
    And nothing is applied until the user clicks the apply action (CO2)

  Scenario: Favourite +150 (slight advantage) passive opening is diagnostic only
    Given an owned live snapshot, 0:0 at the 12th minute
    And strength gap +150 (mode advantage, bucket slight_advantage)
    And the current tactic satisfies the passive-opening predicate
    Then openingEligibility is true but equalGapException is false
    And the classification flag is not set (gap fallback untouched)
    And any mismatch uses the Emery base without an equal_start attack fold

  Scenario: Legitimate protection does not warn
    Given an owned live snapshot, winning 1:0 at the 78th minute
    And the current tactic is passive (style <= 3, pass_risk <= 2)
    When the situation is protect_lead
    Then tacticMismatch is null

  Scenario: Reckless protection warns with a protective target
    Given an owned live snapshot, winning at minute >= 70
    And the current tactic has style >= 4 and pass_risk >= 4
    And the situation is protect_lead (or outlet/emergency/lead_press_hold)
    And the guarded target lowers style or pass_risk (at least one <= 3)
    Then tacticMismatch.reason == 'reckless_protection'
    And tacticMismatch.targetVector is the guarded protective vector

  Scenario: Unresolved manual canon blocks everything
    Given a canon decision exists but did not resolve a row
    Then finalTactic.vector is null
    And tacticMismatch is null and no rule apply happens

  Scenario: Clear favourite at 0:0 (legacy s5) gets no opening warning
    Given a draw with clear strength advantage (legacy scenario s5 active)
    And a passive current tactic in the opening window
    Then tacticMismatch is null (s5 owns the situation; no exception)

  Scenario: Equal strength outside the opening keeps old classification
    Given equal strength with strengthGap <= -8
    And minute 20, or a non-passive current vector at minute 12
    Then classification remains pressure_escape (unchanged behaviour)

  Scenario: Stale answer applies neither action
    Given a mismatch computed for a superseded snapshot/token
    When the user clicks an apply action from that stale answer
    Then neither the final-hint action nor the mismatch action applies (CO2)
```

## Binding architecture

```text
fresh snapshot (currentTactic = 14 string ordinals + priority)
  -> classifyState: score.state, minute, strengthContext{known,mode,bucket}
  -> direction policy runTacticalSuiteV11:
       mergedContext + equalGapException(snapshot, mergedContext)
         -> openingMismatchCandidate (equal only)
       classifyTraced: gap branch skipped only when flag set
         -> default_start (equal passive opening) | pressure_escape (else)
  -> etalon layer + final-tactic merge: result.finalTactic (slf_final_tactic_v1)
  -> re-plan-engine selectPreset:
       applyProgressionGuard (stamps ruleDecision.action.preset)
       hold -> delete tacticMismatch
       presetId mismatch -> computeFinalTactic(snapshot, state, ruleDecision)
       computeTacticMismatch({snapshot, state, ruleDecision, finalTactic,
                              situation, currentVector})
         -> ruleDecision.tacticMismatch | deleted
  -> CO2: «Подсказка» surface + advisor payload + local apply button
          (token-wide lifecycle; stale answer applies nothing)
```
