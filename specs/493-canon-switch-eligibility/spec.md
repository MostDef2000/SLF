# Spec — Canon switch eligibility note and no-op switch explanation (#493)

Issue: #493. Base: `7586e7f3092f0c7f612f5eb15fdda6161a46003e`.
Contours: userscript (`src/**`) only. No VPS, no game mutation.

## Problem and decision

In game 35236679 the local canon matcher resolved row 8 («Взлом автобуса») and
the advisor answered `mode=switch` to `Guardiola_PressEscape_v11` — which was
already the applied preset (rulesPreset = llmPreset). The local canon guard
correctly rejected the switch (row 8 has no exact preset realization), and the
panel showed only the canon rejection: «Не применено — выбранный пресет не
реализует строку 8 канона точно». Two coupled defects:

1. **The advisor does not know switch eligibility.** The canon reference
   channel sends the matched row, candidates and evidence, but never whether
   ANY preset can exactly realize the row. The model therefore keeps proposing
   switches the local guard must always reject (row 8 has only non-exact
   associations).
2. **A rejected no-op reads as a rejection.** When the rejected switch target
   equals the current preset, the model actually agrees with the applied
   tactics. The fixed rejection message blames the preset instead of saying
   there is nothing to change.

Decision (client-only, two source changes in `llm-second-opinion.js`):

1. `buildCanonReference` prepends a bounded exact-switch eligibility note to
   `canonReference.evidence` for `status === 'matched'` decisions, computed
   from the same `roleContracts` the switch validator reads:
   - no exact preset for the row:
     `Точного switch для строки <id> нет — переключение запрещено, предлагай adjust.`
   - one or more:
     `Точный switch для строки <id>: <ids joined by ', '>.`
   A preset id is listed only when it passes the SAME stale-mapping guards the
   switch validator applies: the declared preset controls (`registry.presets[id]`)
   still equal the selected manual vector (`canon.vector`) on the five manual
   keys, and the preset priority lanes still match `canon.priorityLanes`. A
   drifted exact mapping is therefore never advertised as exact. The note is
   ≤120 characters (the server `_clean_canon_reference` cap), evidence stays
   ≤20 items, and a missing registry or `canon.id` adds no note (legacy
   payloads stay byte-identical).
2. `composeLocalExplanation` switch branch: when the switch is canon-rejected
   and the proposed preset equals the APPLIED preset (`payload.currentPreset`,
   the `telemetry.currentPreset` at runtime), the local explanation becomes the
   no-op: `Локальная оценка${situationText}: модель согласна с текущим
   пресетом — менять нечего.` The recommendation (`ruleDecision.action.preset`)
   is NEVER used as the current preset — falling back to it would suppress a
   real change when the recommendation differs from the applied preset. A
   missing applied preset keeps the canon rejection (no no-op). A valid switch
   (no canon, or an exact match) is never converted to a no-op; a rejected
   switch to a preset different from the applied one keeps the existing canon
   rejection.

## Acceptance

```gherkin
Feature: The advisor knows switch eligibility and a no-op switch is explained as agreement

  Rule: R1 — The canon reference states exact-switch eligibility for a matched row

    Scenario: A matched row with no exact preset
      Given a matched canon decision for row 8
      And the registry role contracts carry no exact mapping for row 8
      When the canon reference is built
      Then evidence[0] is «Точного switch для строки 8 нет — переключение запрещено, предлагай adjust.»
      And every evidence line is at most 120 characters and the list is at most 20 items

    Scenario: A matched row with an exact preset
      Given a matched canon decision for row 1
      And Emery_BalancedBase_v11 is the only exact mapping for row 1 variant default
      And the preset controls still equal the selected manual vector and the priority lanes match
      When the canon reference is built
      Then evidence[0] is «Точный switch для строки 1: Emery_BalancedBase_v11.»

    Scenario: A drifted exact mapping is not advertised as exact
      Given a matched canon decision for row 1
      And Emery_BalancedBase_v11 is the only exact mapping for row 1 variant default
      And the preset controls no longer equal the selected manual vector, or the priority lanes differ
      When the canon reference is built
      Then evidence[0] is «Точного switch для строки 1 нет — переключение запрещено, предлагай adjust.»

    Scenario: Legacy payloads stay byte-identical
      Given a matched canon decision without a loaded registry, or without canon.id
      When the canon reference is built
      Then evidence is exactly the original canon evidence with no note added

  Rule: R2 — A canon-rejected switch to the applied preset is a no-op

    Scenario: The model agrees with the applied preset
      Given a protected own-team match with a matched row 8 canon
      And the applied preset (payload.currentPreset) is Guardiola_PressEscape_v11
      When the advisor returns a switch to Guardiola_PressEscape_v11
      Then the local explanation is «Локальная оценка ситуации «Взлом автобуса»: модель согласна с текущим пресетом — менять нечего.»
      And the answer is non-actionable info with no apply control
      And the model prose is never shown

    Scenario: A recommendation that differs from the applied preset is not a no-op
      Given a protected own-team match with a matched row 8 canon
      And the applied preset (payload.currentPreset) is Emery_BalancedBase_v11
      And the rules recommendation (ruleDecision.action.preset) is Guardiola_PositionalSiege_v11
      When the advisor returns a switch to Guardiola_PositionalSiege_v11
      Then the local explanation is the existing canon rejection naming row 8
      And the no-op wording is never shown

    Scenario: A missing applied preset keeps the canon rejection
      Given a protected own-team match with a matched row 8 canon
      And no applied preset (payload.currentPreset absent)
      When the advisor returns a switch to a non-exact preset
      Then the local explanation is the existing canon rejection naming row 8
      And the no-op wording is never shown

    Scenario: A rejected switch to a preset different from the applied one keeps the canon rejection
      Given the same row 8 situation
      When the advisor returns a switch to Guardiola_PositionalSiege_v11
      Then the local explanation is the existing canon rejection naming row 8

    Scenario: A valid switch is never converted to a no-op
      Given a request without a canon decision
      And the applied preset (payload.currentPreset) is Emery_BalancedBase_v11
      When the advisor returns a switch to Emery_BalancedBase_v11
      Then the answer stays the valid switch explanation with its apply control

    Scenario: Adjust behavior is unchanged
      Given a matched row 8 canon
      When the advisor returns a valid in-domain adjustment
      Then the answer stays actionable with the validated change list
```

## NFR assessment

Design verdicts, not runtime test results:

| Area | Verdict | Basis |
|---|---|---|
| Security | PASS | No new endpoint, credential, permission or HTML injection. The note is a fixed local string built from registry data; the no-op message is a fixed template. Model prose is still never rendered on protected targets. |
| Privacy | PASS | No new logging, storage or telemetry. The note travels in the existing `canonReference.evidence` channel already sent to the advisor. |
| Performance | PASS | One O(roleContracts) pass (13 entries) per payload build; no polling or network. |
| Compatibility | PASS | The server `_clean_canon_reference` already accepts ≤120-char evidence strings and ≤20 items; no server/model/transport change. Legacy payloads (no registry / no canon.id / non-matched) are byte-identical. |
| Accessibility | PASS | Panel text changes only in wording; the same non-actionable rendering path and labels apply. |

## Out of scope

- No server, model, transport or canon-mapping change: `vps/**`,
  `CANON_MAPPINGS` and the advisor prompt are untouched.
- No change to `validateSwitchAgainstCanon` semantics: a non-exact preset
  still cannot authorize a switch.
- No change to adjust validation, foreign-target behavior or the
  apply-on-click contract.
- No test edits in this scope (the test worker updates the two old
  canon-rejection pins).
- No commit/push/merge/release/deploy, no network call to slf.fm.
