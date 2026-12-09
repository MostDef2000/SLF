# Spec — Remove the obsolete #375 match-rendering compatibility layer (#497)

Issue: #497. Base: `48daa99b834e21f6b09cb4631581a5c71356bc48`.
Contours: userscript (`src/**`) only. No VPS, no game mutation, no new dependencies.

Status: Active

## Context and owner decision

`src/app/match-rendering-compatibility.js` (issue #375) was a `/game.php`-only CSS
overlay forcing classic 800x550 pitch geometry with an inline data-URI grass
texture, plus monkey-patches of `game_2d.set_render_scale` (cap 1) and
`game2dSetFieldSize` ("in-match optimization"). It was a verbatim extraction from
`bootstrap.js` made when the site's redesign broke pitch underlay and in-match
rendering performance.

Owner decision 2026-12-09: the site's new design restored proper pitch/lawn
underlay support and in-match rendering performance. The compatibility hacks are
obsolete and are **removed entirely — not disabled, not kept for reference**
(unlike the #495 precedent, where the module stayed in the bundle inert).

## Behavior removed vs retained

Removed:

- The `/game.php` style overlay: forced 800x550 field geometry, solid classic
  green fallback (`#1d6f36`) and the inline base64 grass underlay image.
- The `set_render_scale` cap (`MAX_RENDER_SCALE = 1`) and its interval guard.
- The `game2dSetFieldSize` wrapper.
- The module itself, its `files` + `dependencyAudit` manifest entries, its manual
  runtime-reachability review entry, and dead filename references in
  `native-template-api.js` (comment) and `specs/409-presets-native-templates/plan.md`.

Retained:

- `src/app/header-matches-layout-compatibility.js` (a separate #278 adapter, still
  active) and the `bootstrap.js` orchestrator, in the same bundle order.
- Native site pitch rendering: the match page uses the site's own geometry,
  underlay and render scaling with no userscript interference.
- Everything else in the userscript; no behavior beyond the removed layer changes.

Out of scope (owned elsewhere / generated): `tests/**` and `.github/**` (separate
test worker), generated outputs (`releases/**`, `data/version.json`,
`data/release-evidence.json`, `CHANGELOG.md`), `vps/**`, historical `#375`
comments in unrelated modules (`tactic-control-engine.js`,
`manual-state-integrity.js`, `strategy-data-task-a-ui-extension.js`).

## Acceptance

```gherkin
Feature: Remove the obsolete #375 match-rendering compatibility layer

  Rule: The userscript no longer modifies pitch geometry, underlay, or render scale.

  Scenario: Built artifact contains no layer markers
    Given the userscript built from this change
    When the artifact is searched for slf-match-rendering-compatibility, slfClassicMatchPerformance, slfMatchRenderScale, play_field6, and data:image/
    Then no runtime occurrence remains

  Scenario: Bundle manifest stays consistent
    Given the manifest after removal
    When node tools/check-bundle-order.mjs runs
    Then it passes with 95 registered modules

  Scenario: Match page renders natively
    Given the new site design's own pitch and in-match rendering
    When a match page loads with the updated userscript
    Then no forced 800x550 geometry, no render-scale cap, and no injected grass underlay are applied
```

(Scenarios copied verbatim from issue #497.)

## NFR assessment

- **Contour:** userscript release contour only; no VPS change, no `vps/**` edits,
  no deploy (lane-A not applicable).
- **No new dependencies:** pure removal; the bundle shrinks by one module (96 → 95).
- **No secrets:** the deleted module contained an inline base64 image; nothing
  credential-shaped is introduced or exposed.
- **Performance:** strictly positive — the render-scale cap and per-tick overlay
  work disappear; the site's own rendering path is used.
- **Maintainability:** one obsolete compatibility layer fewer; the manual audit
  file stays consistent with the manifest.
- **Rollback:** single bounded PR; revert = drop the branch diff. Runtime
  rollback: reinstall the previous `release`-branch userscript.
