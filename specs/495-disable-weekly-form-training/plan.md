# Plan — Disable the weekly form training entry point (#495)

Issue: #495. Base: `cfc3038fd02393081d82543db4eb4e35eeaa5b98`. Contour: userscript.

## 1. Recommended design

**1. `src/app/bootstrap.js`.** Inside `App.start()`, keep `TransferMarketAnalyzer.start()` first and `PresetStorage.loadFromServerAndMerge(...)` after; only the `SLFWeeklyFormTraining.start()` try/catch and its explanatory comment become comments:

```js
// 2026-12-09 (#495): weekly form training disabled by owner decision — the site form on the main page is sufficient.
// Kept for reference; do not start. See specs/495-disable-weekly-form-training/.
//
// Weekly background form training: installs listeners and schedules a
// locked coordinator run, then returns immediately. It must not be
// called from mountUI() — the body observer would re-run it.
// try {
//     SLFWeeklyFormTraining.start();
// } catch (error) {
//     console.warn('[SLF] weekly-form-training failed; continuing startup', error);
// }
```

**2. `src/modules/team-management/weekly-form-training.js`.** Header note only; the closure and every line of logic stay byte-identical.

**3. `src/app/bundle-order.json`.** `tools/check-bundle-order.mjs` masks comments before looking for symbol references, so the commented-out call no longer counts as a use of `SLFWeeklyFormTraining`. Remove only the `bootstrap.js` `requires` entry (`{file, symbols: ["SLFWeeklyFormTraining"], phase: "runtime"}`). Keep the module in `files`, keep its `dependencyAudit.modules` entry (declares/public/hostCapabilities), keep `expectedModuleCount: 96` and the 96-module count.

**4. `data/audit/runtime-reachability-review-v1.json`.** Update only the `moduleReviews` entry for the module: classification `DISABLED_KEPT_FOR_REFERENCE`, evidence stating that it is still registered but no longer started from `App.start()` since 2026-12-09 (#495), disabled by a commented-out entry point and kept for reference, and that the form-expiry-date notice is a separate untouched module.

## 2. Implementation algorithm

```text
App.start():
  TransferMarketAnalyzer.start()
  // #495: commented-out SLFWeeklyFormTraining.start() try/catch
  PresetStorage.loadFromServerAndMerge(callback -> mountUI + observer)

check-bundle-order:
  maskNonCode(bootstrap.js) -> SLFWeeklyFormTraining absent from code
  manifest requires[bootstrap] must not list it
  module stays in files/dependencyAudit -> 96 modules
```

## 3. Risk profile

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Owner wants the automation back later | medium | low | Future re-enable requires three edits: uncomment the call in `App.start()`, restore the `bootstrap.js` `requires` entry in `bundle-order.json`, and uncomment the browser test invocation. The module logic is unchanged. |
| The module is deleted by mistake | low | medium | It stays in `files` and `dependencyAudit`; the review entry is kept; `expectedModuleCount: 96` catches removal. |
| The form-expiry-date notice is broken by the change | low | high | It is a separate module and is not edited; R2 plus a static reference check cover it. |
| A stale `requires` entry fails `check-bundle-order` | high if kept | low | Remove exactly that entry; the tool masks comments. |

## 4. Test design

- **Syntax:** `src/app/bootstrap.js` is a bundle segment and cannot be checked literally; check it with `{ echo '(function () {'; echo "'use strict';"; cat src/app/bootstrap.js; } | node --check -`. Check the standalone module with `node --check src/modules/team-management/weekly-form-training.js`.
- **Bundle contract:** `node tools/check-bundle-order.mjs`.
- **Reachability review:** `TARGET_VERSION=4.4.402 node tools/build-latest-userscript.mjs` then `node tools/audit-runtime-reachability.mjs --validate-review` (the audit reads `releases/latest.user.js`); generated files are restored with `git checkout --` afterwards.
- **Static references:** `grep -rn "SLFWeeklyFormTraining" src/` must show only the module definition, the bundle-order metadata and the commented bootstrap note.
- **Hygiene:** `git diff --check`.
- **Out of scope:** `tests/test-weekly-form-training.mjs` stays unchanged; the browser WFT case invocation is commented out in this issue while its machinery and fixtures stay for a future re-enable.
