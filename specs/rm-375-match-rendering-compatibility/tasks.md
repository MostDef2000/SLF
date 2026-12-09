# Tasks — Remove the obsolete #375 match-rendering compatibility layer (#497)

Issue: #497. Base: `48daa99b834e21f6b09cb4631581a5c71356bc48`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | Delete `src/app/match-rendering-compatibility.js` (178 lines: 800x550 overlay + inline data-URI grass, `set_render_scale` cap, `game2dSetFieldSize` wrapper). | all |
| T2 | `src/app/bundle-order.json`: remove the `files` entry and the `dependencyAudit` module object; `expectedModuleCount` 96 → 95. Keep `header-matches-layout-compatibility.js` → `bootstrap.js` order. | Scenario 2 |
| T3 | `data/audit/runtime-reachability-review-v1.json`: remove the manual `moduleReviews` entry for the deleted module; keep valid JSON and schema shape. | — |
| T4 | Reword dead filename references: `src/modules/tactics-presets/native-template-api.js` comment (cite `version-badge.js` only) and `specs/409-presets-native-templates/plan.md` (drop the pattern example). Comment/doc-only; no code change. | — |
| T5 | Specs: this spec set (`spec.md`, `plan.md`, `tasks.md`). | all |
| T6 | Verification: `node tools/check-bundle-order.mjs` (95 modules), `python3 -m json.tool` on both edited JSON files, marker grep over `src/` → 0 hits, local build + artifact marker grep → 0 hits, generated files restored from HEAD (`git show HEAD:<path> > <path>` for each touched file: `releases/latest.user.js`, `releases/latest.meta.js`, `data/version.json`, `CHANGELOG.md`; note `git checkout` may be policy-denied). | Scenario 1, 2 |
| T7 | Test worker (separate order, same issue): delete `tests/browser/test_match_rendering_compatibility.py`, remove its py_compile + execution from `.github/workflows/quality-integration.yml`, remove `assert_pitch_background_static()` from `tests/browser/test_exact_userscript.py`; CI browser-e2e green on the exact head. | Scenario 3 |

## Acceptance traceability

| Spec scenario | Tasks | Evidence |
|---|---|---|
| Scenario 1 — built artifact contains no layer markers | T1, T6 | Local build from 95 manifest-registered files; `grep -E "match-rendering-compatibility\|slf-match-rendering-compatibility\|slfClassicPerformance\|slfClassicPitchForced\|slfClassicRaster\|slfClassicMatchPerformance\|slfMatchRenderScale\|slfMatchRenderHooks\|__slfSmoothRenderScaleInstalled\|__slfClassicMatchPerformanceInstalled\|play_field6\|data:image/"` over `src/` and `releases/latest.user.js` → 0 hits (`play_field6` and `data:image/` absent after removal). |
| Scenario 2 — bundle manifest stays consistent | T2, T6 | `node tools/check-bundle-order.mjs` passes with 95 registered modules; `expectedModuleCount: 95`, 95 `files`, 95 `dependencyAudit.modules`; both JSONs valid. |
| Scenario 3 — match page renders natively | T7 | Adjusted browser suite + CI 7/7 required jobs green on the exact PR head, including the browser-e2e job that runs 10 browser scripts; no forced 800x550 geometry, no render-scale cap, no injected grass underlay. |

## Definition of Done

- [ ] The module file is deleted; no `tests/**` or `.github/**` file touched by the source side.
- [ ] Manifest consistent at 95: `node tools/check-bundle-order.mjs` PASS (evidence: tool tail in the delivery report).
- [ ] Marker grep zero: over `src/` (excluding `CHANGELOG.md`) and over the locally built `releases/latest.user.js` (evidence: grep counts in the delivery report).
- [ ] Both edited JSON files valid (`python3 -m json.tool … >/dev/null`, exit 0).
- [ ] CI 7/7 required jobs on the exact head, including the browser-e2e job that runs 10 browser scripts (test worker's PR; verified by the orchestrator before merge).
- [ ] Release artifact verified: automatic release publishes `latest.user.js` without the layer (`bundleFileCount=95`); generated outputs never hand-edited — local verification build restored from HEAD via `git show HEAD:<path> > <path>` for each touched generated file (`git checkout` may be policy-denied).
- [ ] No VPS deploy: no `vps/**` changes; lane-A not applicable.
- [ ] Acceptance traceability table complete; scenarios copied verbatim from issue #497.
