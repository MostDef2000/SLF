# Plan — Remove the obsolete #375 match-rendering compatibility layer (#497)

Issue: #497. Base: `48daa99b834e21f6b09cb4631581a5c71356bc48`. Contour: userscript.

## 1. Removal mechanics

- `src/app/match-rendering-compatibility.js` — delete the whole file (178 lines).
- `src/app/bundle-order.json` — remove the `files` entry, the `dependencyAudit`
  module object (`installMatchRenderingCompatibility`), and set
  `expectedModuleCount` 96 → 95. `header-matches-layout-compatibility.js` and
  `bootstrap.js` keep their order; `tools/check-bundle-order.mjs` enforces
  `expectedModuleCount == modules.length`.
- `data/audit/runtime-reachability-review-v1.json` — remove the manual
  `moduleReviews` entry for the deleted module (hand-maintained file; scope
  narrative does not name it, so nothing else changes).
- Dead filename references reworded, meaning kept:
  `src/modules/tactics-presets/native-template-api.js` comment now cites
  `version-badge.js` only (same `unsafeWindow` fallback pattern, verified at
  `src/app/version-badge.js:183`); `specs/409-presets-native-templates/plan.md`
  drops the pattern example.
- Historical `#375` comments in `tactic-control-engine.js`,
  `manual-state-integrity.js`, `strategy-data-task-a-ui-extension.js` stay
  untouched (history, not live references).

## 2. Risk profile

Overall: **low-medium** — runtime removal inside the userscript; no server
contour, no data migration, no VPS deploy.

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Match page regresses without the overlay (site design not fully covering old paths) | low | medium | Owner verified the new design restored pitch/lawn underlay and performance; correct-course rule below. |
| Manifest drift (count vs entries) breaks the bundle check | medium if missed | low | `expectedModuleCount` 95 and both entry removals; `check-bundle-order.mjs` is a hard gate. |
| Stale reference to the deleted module survives somewhere | low | medium | Marker grep over `src/` and the built artifact (zero-hit gate). |
| Generated outputs accidentally committed | low | medium | Verification build runs locally, then each touched generated file is restored from HEAD: `git show HEAD:releases/latest.user.js > releases/latest.user.js` (repeat for `releases/latest.meta.js`, `data/version.json`, `CHANGELOG.md`); note `git checkout`/`git restore` may be policy-denied for workers. Diff must list only allowed paths. |
| Test/CI files broken by the source-side removal | low | medium | `tests/**` and `.github/**` are owned by a separate test worker in the same issue; source side does not touch them. |

## 3. Risk-based test design

- **Artifact marker grep** — build locally with
  `TARGET_VERSION=$(python3 -c …version.json…) node tools/build-latest-userscript.mjs`,
  then grep `releases/latest.user.js` for the layer markers
  (`match-rendering-compatibility`, `slf-match-rendering-compatibility`,
  `slfClassicPerformance`, `slfClassicPitchForced`, `slfClassicRaster`,
  `slfClassicMatchPerformance`, `slfMatchRenderScale`, `slfMatchRenderHooks`,
  `__slfSmoothRenderScaleInstalled`, `__slfClassicMatchPerformanceInstalled`,
  `play_field6`, `data:image/`) → 0 hits; restore generated files afterwards.
- **Manifest check** — `node tools/check-bundle-order.mjs` must pass with
  95 modules; both JSON files must stay valid (`python3 -m json.tool`).
- **Adjusted browser suite** — the browser test that asserted the forced pitch
  background is removed/reworked by the test worker (`tests/browser/**`);
  remaining browser cases must pass against the built artifact.
- **CI browser-e2e** — the PR gate requires 7/7 jobs green on the exact head,
  including the browser-e2e job that runs 10 browser scripts; this is the
  authoritative runtime check that the match
  page renders natively without the layer.

## 4. Correct-course rule

If the new site design regressed (pitch geometry, underlay or in-match rendering
breaks again after this removal), **open a new issue with runtime evidence — do
not restore the deleted layer blindly**. Any re-introduction is a fresh decision
with fresh scope, not a revert of #497.
