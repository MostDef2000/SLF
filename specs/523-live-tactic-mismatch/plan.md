# Plan — Live tactic mismatch (#523)

Issue: #523. Base: `fff7a385a0be0ee126e8178a4f36715e40fff0c5`.
Contours: CO1 core (`src/**` classifier + wiring + bundle registration);
CO2 surfaces/advisor (hint UI, LLM payload, VPS advisor); TE1 tests.

## 1. Decisions

- **D1 — Pure classifier module.** All mismatch logic lives in
  `tactic-mismatch-model.js` as pure functions over plain data
  (`window.SLFTacticMismatchModel`): no DOM, no engine calls, no input
  mutation. Fail-closed: any missing/invalid input yields `null`.
- **D2 — One shared eligibility predicate.** `openingEligibility` and
  `equalGapException` are defined once in the model and consumed by the
  direction policy; the policy contains no duplicated predicate logic.
- **D3 — Single classification change.** Only the last gap branch of
  `classifyTraced` gains `&& c.openingMismatchCandidate !== true`. Earlier
  branches, choose/rank/vetoes and the trace shape are untouched, so every
  context outside the flag classifies byte-identically to before.
- **D4 — Guard-ordered recompute, engine never re-called.** The progression
  guard runs first and stamps `ruleDecision.action.preset`; only then, if
  `finalTactic.presetId` disagrees, `computeFinalTactic` (exported pure
  function of the merge layer) rebuilds the merged tactic for the guarded
  preset. Throw/null → existing `finalTactic` kept.
- **D5 — Attach or delete, never stale.** `selectPreset` always ends with
  either a fresh `tacticMismatch` or no property at all (hold path and
  no-preset path included).
- **D6 — Bridge-validated vectors.** Target (and current, where used) are
  validated with `NativeTemplateMapping.pluginVectorToSiteData`, which
  requires all 14 controls in domain plus a priority array — stricter than
  the preset bridge alone. If the bridge is absent in a harness, an
  identical local domain check is the fallback; a bridge rejection is final.
- **D7 — Canon/etalon precedence preserved.** `passive_opening` requires
  `canon == null` on both the decision and the final tactic, and no active
  legacy s1..s6 scenario (checked across `etalon.scenarios`,
  `etalon.situationIds.scenarios`, `etalon.ids`, `finalTactic.etalonIds`,
  `finalTactic.strong.scenario`). Unresolved canon keeps `vector: null`.
- **D8 — No auto-apply, token-wide lifecycle (CO2).** CO1 only attaches the
  verdict. CO2 renders it and its apply button as a local projection of
  `targetVector`, gated by the same snapshot/token lifecycle as the
  final-hint button: stale answers apply neither action. The advisor
  receives `tacticMismatch` as payload context only.

## 2. Invariants

- **#477 canon precedence:** matched/addition canon suppresses the opening
  warning; unresolved canon → `vector: null`, no mismatch, no apply. The
  rule never bypasses an unresolved canon.
- **Single attack fold (#521):** the recompute goes through
  `computeFinalTactic`, so a matched attack canon is folded exactly once,
  inside the merge layer — the mismatch model never folds anything itself.
- **`finalTactic` schema/source/strong unchanged:** recompute reuses the
  existing merge output shape (`slf_final_tactic_v1`); CO1 does not alter
  `source`, `strong`, `presetId` semantics beyond rebuilding for the
  guarded preset.
- **Guard recompute:** order is guard → recompute → mismatch; the engine
  (`CurrentActionHintEngine.run`) is never invoked from `selectPreset`.
- **Classifier pure & fail-closed:** invalid vectors, hold decisions,
  foreign/finished snapshots, unknown strength (for opening) all → `null`.
- **No auto-apply:** `autoApply` stays false everywhere; mismatch is
  diagnostic until a user click in CO2.

## 3. Contours (files)

CO1 (this order):

- `src/modules/strategy-data-recommendations/tactic-mismatch-model.js` (new)
- `src/modules/tactics-presets/tactic-preset-direction-policy.js` (flag + gap branch)
- `src/modules/strategy-data-recommendations/re-plan-engine.js` (recompute + attach)
- `src/app/bundle-order.json` (registration before `re-plan-engine.js`; audit entry; 97 modules)
- `specs/523-live-tactic-mismatch/{spec,plan,tasks}.md`

CO2 (companion order): `strategy-data-task-a-ui-extension.js` (hint surface
+ apply button), `llm-second-opinion.js` (payload), VPS advisor
`tacticMismatch` payload + local projection button.

TE1 (companion order): dedicated mismatch tests under `tools/` pinning
R1–R13 and the Gherkin scenarios.

## 4. Test design

- Existing suites must stay green unchanged (no expectation edits):
  bundle-order, tactical-situation-diversity, tactic-fallback-hold-current,
  dave56-etalon-matcher, 477-canon-situation-presets, final-tactic-merge,
  dave56-etalon-panel, dave56-etalon-apply-contract, llm-second-opinion,
  tactic-bridge-v10, sync-dave56-etalon --check, `git diff --check`.
- CO1 probe (`/tmp/opencode/co1-523/probe.mjs`, scratch evidence): vm
  sandboxes proving (i) equal passive 12′ reaches `default_start` only via
  the flag (non-passive control → `pressure_escape`); (ii) minute 20 →
  `pressure_escape`; (iii) +150 slight advantage eligibility true /
  `equalGapException` false; (iv) guard-changed preset triggers
  `computeFinalTactic` recompute in `selectPreset`; (v) `targetVector`
  deep-equals `finalTactic.vector` with exact `changedControls`; extras for
  chasing/protection/canon/s5 gates.
- TE1 will promote the probe scenarios into permanent `tools/` tests.

## 5. Risks

- `snapshot.currentTactic` absent/partial in some harnesses → eligibility
  false, old classification preserved (safe direction).
- `strengthContext.known === false` still reports mode `equal` from gap 0
  in `StrengthContextModel`; eligibility therefore requires `known === true`
  explicitly, and `strengthMode` reports `unknown` when not known.
- Bridge absence in a test harness: local domain fallback mirrors
  `CONTROL_DOMAINS`; production bundle always loads the bridge first.
- Recompute with a missing `ruleDecision` is skipped (nothing to stamp);
  mismatch then deletes any stale property.

## 6. Correct-course impact

If review finds the flag/recompute wiring wrong, the blast radius is
contained: reverting the one gap-branch condition and the `selectPreset`
insertion restores prior behaviour exactly; the pure model module is
inert unless called. No data, schema or release artifacts are touched.
