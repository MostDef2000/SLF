# Tasks — Manual one-click form training (#499)

Issue: #499. Base: `241b2fad0a0720829209f639005b6d1c086e3a69`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | `weekly-form-training.js`: add `readFormValues(doc)`, extract `parseTtdRows(text)` from `fetchTtd`, add the frozen `read` facade (`SLFWeeklyFormTraining.read`). `start()` and all existing behavior unchanged. | R1, R4 |
| T2 | `manual-form-training.js` (new): bundle-local `SLFManualFormTraining` with `requestFill`, `requestRecovery`, `describeState`; lock, strict marker schema with write+read-back, admission guards, strict switcher, proven switch, eligibility, XI, visible same-origin iframe, TTD ranking, pre-submit assertions, humanized activation, one-shot submit, fresh-read verification, guarded restore, stop control, status events, recovery. | R1–R12 |
| T3 | `team4-form-saved-choice-notice.js`: «Заполнить» / «Вернуть исходный клуб» button and `role="status"` line in the notice root; bind after each render; listen to `slf:manual-form-fill-status` and `slf:manual-form-fill-done` (the latter re-runs `start()`); keep the existing link/date/mount/selector behavior and `window.SLFTeam4FormSavedChoiceNotice`. | R11 |
| T4 | `tools/build-latest-userscript.mjs`: helper-frame guard after `'use strict';` and before the first `runtimeBlock(version)`. | R13 |
| T5 | `src/app/bundle-order.json`: files tail order `…championship-table-swap, weekly-form-training, manual-form-training, team4-form-saved-choice-notice, team4-leadership-upgrade-indicator, header-matches-layout-compatibility, bootstrap`; `expectedModuleCount` 96; dependency-audit entries for manual (requires WFT runtime) and notice (requires manual runtime). | R1, R4, R13 |
| T6 | `data/quality/reliability-budget-v1.json`: only `bundle.expectedModules` 96. | R11 |
| T7 | `data/audit/runtime-reachability-review-v1.json`: ACTIVE review entry for the new module (reached from the notice) plus a #499 evidence line on the kept WFT entry. | R1, R2 |
| T8 | `specs/499-manual-form-training/{spec,plan,tasks}.md` (this set), Status Active. | all |
| T9 | Verification: `node tools/check-bundle-order.mjs`; `node --check` per file; `TARGET_VERSION=4.4.404 node tools/build-latest-userscript.mjs` + `node tools/audit-runtime-reachability.mjs --validate-review`; `node tools/test-telemetry-properties-and-mutations.mjs`; `node tests/test-weekly-form-training.mjs`; python AST of the browser case; `git status --short`; restore generated files byte-exactly. | all |

## Acceptance traceability

| Spec rule | task | evidence |
|---|---|---|
| R1 lock + marker | T2, T5 | `LOCK_NAME`/`MARKER_KEY` plus strict schema and write+read-back in `manual-form-training.js`; dependency audit declares the module. |
| R2 guards | T2 | `validateFillRequest` + `readSwitcherStrict`; rejected before any request on ambiguity. |
| R3 proven switch | T2 | `switchTo` verifies with a fresh `TRAIN_TEAM_URL` read; no retry. |
| R4 eligibility/ranking | T1, T2 | facade `parseEligibility`/`parseLineupPids`/`parseTtdRows`/`rankCandidates`; capacity ≠ 3 skipped, unknown schema blocked. |
| R5 visible work area | T2 | fixed panel + visible iframe, name before `src`, generation counter, document assertions. |
| R6 pre-submit | T2 | `preSubmitAssert` + `assertFormDocument` + `submitPending` read-back. |
| R7 activation | T2 | serialized `activateControl`, both hit-tests, one cancelable click, randomized waits, post-check. |
| R8 verification | T2 | `verifySaved`: fresh FORM GET, owner/team/trio/site date; uncertain path stops saves. |
| R9 restore | T2 | `restoreHome`: fresh read, one switch from the expected target, marker kept on ambiguity. |
| R10 stop | T2 | «Остановить» sets the flag; activation refuses after it; restore always runs. |
| R11 UI/status | T2, T3, T6 | status events + notice rendering; no new observer/interval; budget 96. |
| R12 recovery | T2 | `requestRecovery`/`runRecovery`: reads only, never ranks or saves. |
| R13 helper frame | T4 | build guard keyed by `window.name` prefix. |

## Definition of Done

- [ ] `SLFWeeklyFormTraining.read` is frozen, read-only, and contains no fetch/save/storage/scheduler capability; `start()` unchanged.
- [ ] `SLFManualFormTraining` exposes `requestFill`, `requestRecovery`, `describeState`; no page-global.
- [ ] The notice keeps its existing behavior/API and adds the button + status line bound after every render.
- [ ] The bundle guard is emitted after `'use strict';` and before the first runtime block.
- [ ] `node tools/check-bundle-order.mjs` passes at 96 modules with matching declares/public/requires/hostCapabilities.
- [ ] `node --check` passes for every changed/new JS file.
- [ ] The rebuilt artifact passes `node tools/audit-runtime-reachability.mjs --validate-review`.
- [ ] `node tools/test-telemetry-properties-and-mutations.mjs` stays 9 intervals / 10 observers.
- [ ] `node tests/test-weekly-form-training.mjs` stays 53/53.
- [ ] The browser-case Python AST parses.
- [ ] `git status --short` lists only the allowed paths; generated files are restored byte-exactly; no commit/push.
