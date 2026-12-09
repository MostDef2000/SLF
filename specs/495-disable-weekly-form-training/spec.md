# Spec — Disable the weekly form training entry point (#495)

Issue: #495. Base: `cfc3038fd02393081d82543db4eb4e35eeaa5b98`.
Contours: userscript (`src/**`) only. No VPS, no game mutation, no release artifact change in this task.

## Problem and decision

The weekly background form training module (`SLFWeeklyFormTraining`) is started once from `App.start()` in `src/app/bootstrap.js`; it installs listeners and schedules a locked weekly coordinator run that re-picks the three form-training players for every eligible club. The owner decided (2026-12-09) that the site form on the main page is sufficient: the automation is no longer wanted. The module is **disabled, not deleted** — its code stays in the bundle for reference and its entry point is commented out.

## Scope

1. `src/app/bootstrap.js` — the `SLFWeeklyFormTraining.start()` try/catch inside `App.start()` and its explanatory comment are commented out with a dated note. The rest of `App.start()` is unchanged.
2. `src/modules/team-management/weekly-form-training.js` — a short header note only; no logic change.
3. `src/app/bundle-order.json` — only the `bootstrap.js` `requires` entry for `SLFWeeklyFormTraining` is removed: `tools/check-bundle-order.mjs` masks comments, so a commented-out call is not a code reference. The module's own `files` entry, its `dependencyAudit.modules` entry and `expectedModuleCount: 96` stay.
4. `data/audit/runtime-reachability-review-v1.json` — the module review records that the module is still registered but no longer started.
5. Specs — this spec set; `specs/weekly-form-training/spec.md` is marked `Status: Disabled (kept for reference)`.

Out of scope: the separate form-expiry-date notice module (`src/modules/team-management/team4-form-saved-choice-notice.js`) is untouched, and the browser WFT case invocation is commented out in this issue with its machinery and fixtures kept for a future re-enable; `tests/test-weekly-form-training.mjs` stays unchanged.

## Acceptance

```gherkin
Feature: Weekly form training is disabled at its entry point

  Rule: R1 — App.start() never starts the weekly form training
    Scenario: The bootstrap start block is commented out
      Given the userscript loads on a top-level https://slf.fm page
      When App.start() runs
      Then SLFWeeklyFormTraining.start() is not called
      And no weekly-form-training lock is requested and no training request is sent

    Scenario: The rest of startup is unchanged
      Given App.start() runs after #495
      When startup continues
      Then the transfer market analyzer still starts
      And PresetStorage.loadFromServerAndMerge still schedules mountUI and the body observer

  Rule: R2 — The form-expiry-date notice stays
    Scenario: The notice module is untouched
      Given the owner opens a page where the form-expiry-date notice renders
      When the notice module runs
      Then its startup and rendering are unchanged by #495

  Rule: R3 — The module is kept in the bundle
    Scenario: The module ships inert
      Given src/app/bundle-order.json
      When the bundle is validated
      Then src/modules/team-management/weekly-form-training.js is still in files and dependencyAudit
      And expectedModuleCount is 96
      And bootstrap.js no longer declares a requires entry for SLFWeeklyFormTraining
```

## NFR assessment

- **No new network:** no new request path is introduced; the disabled module no longer wakes at all.
- **No game mutation:** no training request is sent from `App.start()` after this change.
- **Behavior isolation:** only the weekly form training entry point changes; the notice module and every other startup step are untouched.
- **Bundle contract:** the module stays registered and ships inert (96 modules); nothing is deleted from the bundle.
- **Maintainability:** one commented block with a dated pointer keeps a future re-enable cheap and reviewable.
