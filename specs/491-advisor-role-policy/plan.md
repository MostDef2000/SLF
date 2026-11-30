# Plan — Advisor role policy, conditional ПИ note, protected-answer projection (#491)

Issue: #491. Base: `dd576250e9fe2891b7c0230c24ada72779c13d02`. Contour: userscript.

## 1. Recommended design

**1. Soften Mourinho in the registry, regenerate the inventory.** Change only
`def_line` `1→2`, `build_long` `3→2`, `build_fast` `3→2` in `PRESETS["Mourinho_CleanCounter_v11"]`
(`src/modules/tactics-presets/active-preset-registry.js`). The vector feeds
`presets`, `roleContracts[].controls`, pairwise distances and nearest pairs in
the inventory, so the inventory is regenerated with the canonical tool
(`node tools/sync-active-preset-inventory.mjs --write`), never hand-edited.

**2. One contextual `use` accessor; one ownership predicate.** Remove the
unconditional `META[name].use` mutation. Add to the registry:

- `isProtectedOwnership(snapshot)` — the predicate above; reads the seven ids
  from `CONFIG.MY_TEAMS` at call time, fails safe to protected.
- `useText(name, snapshot)` — base `META.use` by default; append the existing
  high-press ПИ note only when `press_intense >= 3` and the target is
  positively foreign.

Export both on `window.SLFActivePresetRegistry`. Use `useText` in:

- the deterministic reason path: `choose(context, snapshot)` composes its reason
  with `registry.useText(selected.preset, snapshot)`; `engine.run` passes the
  request `snapshot`;
- the LLM catalog: `buildPayload` maps each catalog entry through
  `registry.useText(id, snapshot)` (falling back to raw `meta.use` for test
  registries without the accessor).

Both surfaces therefore agree per snapshot. Because the note is removed from
`meta.use`, the preset-hints first-sentence renderer is unchanged.

**3. Pure answer projection in the LLM module.** Add `projectAnswer(answer,
options)` to `LLMSecondOpinion`:

- returns the input unchanged for unavailable answers and for positively foreign
  targets (model prose preserved);
- for protected targets returns a shallow copy whose `reason` is a locally
  composed explanation from the validated situation (canon row text / decision
  situation) and validated change data; marks it `reasonLocal: true`;
- a malformed action (unknown control, out-of-range value, wrong-variant preset,
  empty/oversized change list) yields a fixed non-actionable message, strips
  `preset`/`presetLabel`/`changes` and sets `mode: 'info'` — the rejected field
  is never echoed;
- keeps `adviceId` and the explicit-click apply path for every valid action.

The projection is called exactly once in
`requestLlmSecondOpinion`: `projectAnswer(await requestSecondOpinion(payload), …)`,
immediately before `mountAnswer`, and the same object is returned. The chat
history stores `answer.reason` and resends it on the next request, so history
also carries the projected text. `renderAnswer` prefixes a «Локальное
пояснение» label when `answer.reasonLocal` is set so a local explanation is
never read as a model quotation.

## 2. Ownership predicate (authoritative)

```
protected(snapshot) =
  snapshot is not an object                         -> true
  matchOwnership !== 'foreign'                      -> true
  myTeam not a finite positive id                   -> true
  CONFIG.MY_TEAMS unavailable                        -> true
  myTeam is one of CONFIG.MY_TEAMS                  -> true
  otherwise                                          -> false  // foreign
```

## 3. Risk profile

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Projection hides a genuinely useful model remark on own matches | Medium | Advice less rich | Local explanation keeps situation + validated action; foreign path keeps prose; advisory-only |
| Wrong ownership flips note visibility | Low | Cosmetic | Fail-safe to protected; own id wins; single predicate shared by both surfaces |
| Malformed action still actionable | Low | Bad apply | Structural + domain + canon validation; actionable fields stripped on failure |
| Inventory drift after vector change | Medium | CI fail | Regenerated via canonical tool; `--check` green |
| Regression tests pinned to old vector/note/prose | High | Red CI until updated | Expected: the test worker updates those assertions; behavior is intentional |

## 4. Test design

- Static: `node --check` on all four edited modules.
- Contract: `tools/sync-active-preset-inventory.mjs --check`,
  `tools/test-llm-second-opinion.mjs`, `tools/test-tactical-situation-diversity.mjs`,
  `tools/test-coach-preset-aliases.mjs`, `tools/build-latest-userscript.mjs`,
  `tools/check-bundle-order.mjs`, `tests/test-tactics-2026-semantics.mjs`,
  `tests/test-preset-hints-rendering.mjs`, `tools/test-477-canon-situation-presets.mjs`.
- Expected reds against the OLD behavior were resolved inside this admitted scope:
  the touched test/tool files were updated with strengthened assertions, never
  weakened — the Mourinho `[1,2,2,2,1,3,3,3,…]` vector pins, the
  unconditional-note-in-reason assertion, and the raw assistant-turn reason
  assertion now encode the new admitted behavior.

## 5. Correct-course impact

If the owner later wants the note hidden for foreign targets too, only
`useText`/the predicate change; the projection and vector stay. No VPS or game
change is implied.
