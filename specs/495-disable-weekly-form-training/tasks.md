# Tasks — Disable the weekly form training entry point (#495)

Issue: #495. Base: `cfc3038fd02393081d82543db4eb4e35eeaa5b98`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | `src/app/bootstrap.js`: comment out the `SLFWeeklyFormTraining.start()` try/catch and its explanatory comment with the dated #495 note; the rest of `App.start()` stays intact. | R1 |
| T2 | `src/app/bundle-order.json`: remove only the `bootstrap.js` `requires` entry for `SLFWeeklyFormTraining`; keep the module in `files` and `dependencyAudit`, keep 96 modules. | R3 |
| T3 | `src/modules/team-management/weekly-form-training.js`: header note only, no logic change. `data/audit/runtime-reachability-review-v1.json`: module review records disabled-but-registered. `specs/weekly-form-training/spec.md`: status disabled with the #495 blockquote. | R2, R3 |
| T4 | Run the wrapped bootstrap bundle-segment check (`{ echo '(function () {'; echo "'use strict';"; cat src/app/bootstrap.js; } \| node --check -`), `node --check src/modules/team-management/weekly-form-training.js`, `node tools/check-bundle-order.mjs`, build + `node tools/audit-runtime-reachability.mjs --validate-review`, the `SLFWeeklyFormTraining` reference grep and `git diff --check`; restore generated files. | all |

## Acceptance traceability

| Spec rule | task | evidence |
|---|---|---|
| R1 no start from `App.start()` | T1, T4 | `bootstrap.js` diff: the call is commented out; `grep -rn "SLFWeeklyFormTraining" src/` shows the bootstrap occurrence only inside the comment. |
| R1 rest of startup unchanged | T1 | Diff touches only the weekly-form-training block; `TransferMarketAnalyzer.start()` and `PresetStorage.loadFromServerAndMerge` are untouched. |
| R2 notice module stays | T3 | `team4-form-saved-choice-notice.js` is not edited; `git diff --stat` lists no notice file. |
| R3 module kept in bundle, 96 modules | T2, T4 | `node tools/check-bundle-order.mjs` passes; `expectedModuleCount: 96`, 96 `files`, 96 `dependencyAudit.modules`. |
| R3 review entry kept | T3 | The `moduleReviews` entry exists with `classification: DISABLED_KEPT_FOR_REFERENCE` and evidence (no deletion); `--validate-review` passes. |

## Definition of Done

- [x] The `SLFWeeklyFormTraining.start()` block in `App.start()` is commented out with the dated #495 note; no other startup step changed.
- [x] The module is kept (files + dependencyAudit), ships inert, and the bundle still has 96 modules; only the bootstrap `requires` entry was removed.
- [x] The module header note is added and no module logic changed.
- [x] The runtime reachability review entry is updated (not deleted) and `--validate-review` passes **after rebuilding the artifact** with `TARGET_VERSION=4.4.402 node tools/build-latest-userscript.mjs`; the tracked `releases/latest.user.js` at the base is stale (95 markers), so the raw command exits 1 without a rebuild — pre-existing, not caused by #495.
- [x] `specs/weekly-form-training/spec.md` is marked disabled; this spec set exists.
- [x] Syntax checks clean: `{ echo '(function () {'; echo "'use strict';"; cat src/app/bootstrap.js; } | node --check -` for the bootstrap bundle segment (not valid standalone), and `node --check src/modules/team-management/weekly-form-training.js` for the standalone module; `tools/check-bundle-order.mjs` passes; `git diff --check` clean; generated files restored.
- [x] The browser WFT case invocation is commented out; its machinery and fixtures are kept for a future re-enable. No other test file changed, no notice-module change, no generated artifact in the diff, no commit/push/branch change.
