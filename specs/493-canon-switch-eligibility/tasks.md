# Tasks — Canon switch eligibility note and no-op switch explanation (#493)

Issue: #493. Base: `7586e7f3092f0c7f612f5eb15fdda6161a46003e`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | `llm-second-opinion.js` `buildCanonReference`: prepend the bounded exact-switch eligibility note to `evidence` for matched rows, computed from `roleContracts` with the validator's registry fallback AND the validator's controls/priority stale-mapping guards (a drifted exact mapping is never advertised as exact); no note without a registry or `canon.id`. | R1 |
| T2 | `llm-second-opinion.js` `composeLocalExplanation`: a canon-rejected switch to the APPLIED preset (`payload.currentPreset`) returns the no-op explanation; the recommendation is never used as current; a different preset or a missing applied preset keeps the canon rejection; a valid switch is never converted. | R2 |
| T3 | Read-only VM probe: row-8/row-1 notes, no-op, rejection, adjust, no-canon switch, legacy byte-identity. | R1, R2 |
| T4 | Run the verification suite; report the exact expected reds (old canon-rejection pins) without editing tests. | all |

## Acceptance traceability

| Spec rule | task | evidence |
|---|---|---|
| R1 row-8 no-exact note | T1, T3 | probe: `evidence[0]` = «Точного switch для строки 8 нет — переключение запрещено, предлагай adjust.» |
| R1 row-1 exact note | T1, T3 | probe: `evidence[0]` = «Точный switch для строки 1: Emery_BalancedBase_v11.» |
| R1 drifted mapping not exact | T1, T3 | probe: a drifted-controls roleContract is excluded → «Точного switch для строки 1 нет — переключение запрещено, предлагай adjust.» |
| R1 legacy byte-identical | T1, T3 | probe: no registry / no canon.id / non-matched → evidence untouched |
| R2 no-op switch (applied) | T2, T3 | probe: row-8 switch to the applied preset → «модель согласна с текущим пресетом — менять нечего.», non-actionable info |
| R2 divergence not no-op | T2, T3 | probe: applied=Emery_BalancedBase_v11, recommendation=Guardiola_PositionalSiege_v11, proposed=Guardiola_PositionalSiege_v11 → existing canon rejection, no no-op wording |
| R2 missing applied rejected | T2, T3 | probe: no applied preset → existing canon rejection, no no-op wording |
| R2 different preset rejected | T2, T3 | probe: row-8 switch to Guardiola_PositionalSiege_v11 → existing canon rejection |
| R2 valid switch untouched | T2, T3 | probe: no-canon switch to the applied preset → valid switch reason with apply control |
| R2 adjust unchanged | T2, T3 | probe: valid corner adjustment stays actionable |

## Definition of Done

- [x] `buildCanonReference` prepends the ≤120-char eligibility note for matched rows with a registry and `canon.id`; a preset is listed only when it passes the validator's controls/priority stale-mapping guards; evidence stays ≤20 items; legacy payloads are byte-identical.
- [x] A canon-rejected switch to the APPLIED preset (`payload.currentPreset`) is explained as a no-op; the recommendation is never used as current; a different preset or a missing applied preset keeps the canon rejection; a valid switch (no canon or exact match) is never converted.
- [x] `node --check` clean; read-only VM probe passes all checks (row-8/row-1 notes, no-op, divergence, missing-applied, drifted-controls, adjust, no-canon switch, legacy byte-identity).
- [x] `tools/test-477-canon-situation-presets.mjs`, `tests/test-tactics-2026-semantics.mjs`, `tools/check-bundle-order.mjs` pass; `git diff --check` clean.
- [x] `tools/test-llm-second-opinion.mjs` fails only on the old canon-rejection pins that assert the recommendation-as-current no-op — expected, updated by the test worker; no test edited in this scope.
- [x] No server/model/transport/canon-mapping change; no generated file hand-edited; no commit/push/merge/release/deploy; no network call to slf.fm.
