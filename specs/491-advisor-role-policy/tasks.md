# Tasks — Advisor role policy, conditional ПИ note, protected-answer projection (#491)

Issue: #491. Base: `dd576250e9fe2891b7c0230c24ada72779c13d02`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | `active-preset-registry.js`: soften `Mourinho_CleanCounter_v11` to `def_line=2`, `build_long=2`, `build_fast=2`, every other field unchanged. | R1 |
| T2 | `active-preset-registry.js`: remove the unconditional high-press note mutation; add `isProtectedOwnership` + contextual `useText`; export both. | R2 |
| T3 | `tactic-preset-direction-policy.js`: `choose(context, snapshot)` composes its reason through `registry.useText`; `engine.run` passes the request snapshot. | R2 |
| T4 | `llm-second-opinion.js`: catalog `use` goes through the accessor; add pure `projectAnswer`/`composeLocalExplanation`/`isProtectedTargetFor`/`malformedChange`; label local reasons in `renderAnswer`. | R2, R3 |
| T5 | `strategy-data-task-a-ui-extension.js`: call `projectAnswer` exactly once immediately after `requestSecondOpinion` and before `mountAnswer`; the returned object feeds panel, history and next request. | R3 |
| T6 | Regenerate `data/tactics/active-preset-inventory-v3.json` via `node tools/sync-active-preset-inventory.mjs --write`; `--check` green. | R1 |
| T7 | Run the verification suite; the admitted scope explicitly included edits to the test/tool files; old-behavior pins were updated with strengthened assertions, never weakened. | all |

## Acceptance traceability

| Spec rule | task | evidence |
|---|---|---|
| R1 softened vector | T1, T6 | inventory diff shows exactly `def_line/build_long/build_fast=2`; `--check` green |
| R1 inventory regenerated | T6 | sync-tool console output |
| R2 note only for foreign | T2, T3, T4 | predicate probe; accessor probe own vs foreign |
| R3 protected projection | T4, T5 | projection probe: valid switch/adjust kept, malformed rejected without echo, foreign preserved |
| R3 stored/resent projected | T5 | history stores `answer.reason` (projected); payload resends dialog |

## Definition of Done

- [x] Mourinho vector is `2 2 2 2 1 3 2 2 3 2 2 2 1 2` with `priority: []`; ID, aliases, `pressure_counter` contract and formation unchanged.
- [x] Inventory regenerated with the canonical tool; `--check` reports in sync.
- [x] A single contextual `useText` accessor and a single ownership predicate drive both the deterministic reason and the LLM catalog.
- [x] Protected targets get a locally composed explanation; foreign targets keep model prose; malformed actions are fixed non-actionable messages with no echoed field.
- [x] The projected answer is what is mounted, stored in history and resent.
- [x] `node --check`, `git diff --check` clean; verification suite run with exact results reported (expected reds on old-behavior pins).
- [x] The admitted scope explicitly included the test/tool files (`tests/test-tactics-2026-semantics.mjs`, `tools/test-llm-second-opinion.mjs`, `tools/test-tactical-situation-diversity.mjs`); their assertions were strengthened, not weakened; no generated file hand-edited; no commit/push/merge/release/deploy; no network call to slf.fm.
