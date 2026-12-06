# Plan — Canon switch eligibility note and no-op switch explanation (#493)

Issue: #493. Base: `7586e7f3092f0c7f612f5eb15fdda6161a46003e`. Contour: userscript.

## 1. Recommended design

**1. Eligibility note in `buildCanonReference` (`llm-second-opinion.js`).**
After the existing evidence array is computed, when `canon.status ===
'matched'` and `canon.id != null`, resolve the registry with the same fallback
chain as `validateSwitchAgainstCanon` (`this.__lastRegistry` →
`window.SLFActivePresetRegistry` → `SLFActivePresetRegistry`). If the registry
exposes `roleContracts`, collect the preset ids whose `contract.canon` is an
object with `exact === true`, `Number(mapping.row) === Number(canon.id)`, and a
matching variant (`null` normalizes to `'default'` on both sides — the same
normalization the switch validator uses), AND that pass the same stale-mapping
guards the switch validator applies: `registry.presets[id]` exists, its five
manual keys (`build_type`, `build_temp`, `build_long`, `build_fast`, `style`)
still equal `canon.vector`, and its `priority` lanes still match
`canon.priorityLanes` (both sides sorted). A drifted exact mapping is therefore
never advertised as exact. Prepend:

- none: `Точного switch для строки <id> нет — переключение запрещено, предлагай adjust.`
- some: `Точный switch для строки <id>: <ids joined by ', '>.` (ids sorted for
  determinism)

The note is sliced to 120 characters (the server `_clean_canon_reference` cap)
and evidence is re-capped at 20 items. A missing registry or `canon.id` adds no
note — legacy payloads stay byte-identical.

**2. No-op branch in `composeLocalExplanation` (`llm-second-opinion.js`).**
In the switch branch, when the switch is rejected (`!preset ||
!validateSwitchAgainstCanon(preset, canon).ok`), resolve the APPLIED preset:
`options.payload.currentPreset` when it is a non-empty string, otherwise `''`.
The recommendation (`options.ruleDecision.action.preset`) is never used — it is
the recommended preset, not the applied one, and falling back to it would
suppress a real change when the recommendation differs from the applied preset.
If the proposed preset equals the applied preset, return
`{ actionable: false, reason: 'Локальная оценка' + situationText + ': модель
согласна с текущим пресетом — менять нечего.' }`. Otherwise (including a
missing applied preset) return the existing `nonActionablePreset` rejection. A
valid switch (no canon, or an exact match) never enters the rejection branch,
so it is never converted to a no-op. Adjust and foreign-target paths are
untouched.

## 2. Implementation algorithm

```text
buildCanonReference(canon):
  evidence = canon.evidence (strings, ≤20)            // existing
  if canon.status == 'matched' and canon.id != null:
    registry = __lastRegistry || window.SLFActivePresetRegistry || SLFActivePresetRegistry
    contracts = registry.roleContracts (object) or null
    if contracts:
      expectedVariant = canon.variant ?? 'default'
      lanes = Array.isArray(canon.priorityLanes) ? canon.priorityLanes : []
      exactIds = sorted ids where contract.canon.exact === true
                 and Number(mapping.row) == Number(canon.id)
                 and String(mapping.variant ?? 'default') == expectedVariant
                 and registry.presets[id] exists
                 and its 5 manual keys == canon.vector[key]
                 and sorted(controls.priority) == sorted(lanes)
      note = exactIds.length
             ? `Точный switch для строки ${canon.id}: ${exactIds.join(', ')}.`
             : `Точного switch для строки ${canon.id} нет — переключение запрещено, предлагай adjust.`
      evidence = [note.slice(0, 120), ...evidence].slice(0, 20)
  return { ...existing fields, evidence }

composeLocalExplanation switch branch:
  if !preset or !validateSwitchAgainstCanon(preset, canon).ok:
    current = payload.currentPreset (non-empty string) || ''   // APPLIED preset only
    if preset and preset == current:
      return { actionable: false,
               reason: `Локальная оценка${situationText}: модель согласна с текущим пресетом — менять нечего.` }
    return nonActionablePreset
```

## 3. Risk profile

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Note misleads the model into proposing a switch it cannot apply | Low | Advice quality | The note is computed from the same `roleContracts` the validator reads; row+variant+controls+priority matching mirrors `validateSwitchAgainstCanon` exactly, so a drifted exact mapping is never advertised as exact |
| No-op branch swallows a genuine rejection | Low | Bad UX | Fires only when the proposed preset string-equals the APPLIED preset (`payload.currentPreset`); the recommendation is never used as current; a different preset or a missing applied preset keeps the canon rejection; a valid switch never reaches the branch |
| Evidence cap drops a real evidence line | Low | Prompt budget | Note is prepended and the list re-capped at 20 (server cap); the note itself is ≤120 chars (server cap) |
| Legacy payload drift | Low | Byte-identical contract | No note without a registry or `canon.id`; verified by probe (no registry / no id / non-matched → evidence untouched) |
| Regression tests pinned to the old rejection wording | High | Red CI until updated | Expected: the two old canon-rejection pins (current-preset cases) are updated by the test worker; behavior is intentional |

## 4. Test design

- Static: `node --check src/modules/strategy-data-recommendations/llm-second-opinion.js`.
- Read-only VM probe (module + real registry): row-8 no-exact note, row-1
  Emery note, row-8 no-op switch to the applied preset, row-8 rejection when the
  recommendation differs from the applied preset (divergence), row-8 rejection
  when the applied preset is missing, row-8 rejection for a different non-exact
  preset, a drifted-controls roleContract excluded from the exact note, valid
  adjust stays actionable, no-canon switch to the applied preset stays the valid
  switch reason, legacy byte-identity (no registry / no id / non-matched).
- Contract: `tools/test-llm-second-opinion.mjs` (expected reds: the two old
  canon-rejection pins at the current-preset cases — L657/L662 and the 10a UI
  case L1209 — updated by the test worker), `tools/test-477-canon-situation-presets.mjs`
  (must pass), `tests/test-tactics-2026-semantics.mjs` (must pass),
  `tools/check-bundle-order.mjs`.
- `git diff --check` clean.

## 5. Correct-course impact

If the owner later wants the eligibility note in a dedicated `canonReference`
field instead of `evidence`, only `buildCanonReference` and the server renderer
change; the no-op branch is independent. If the no-op wording should name the
preset, only the template changes. No VPS, model, transport or canon-mapping
change is implied by this scope.
