# Tasks — Championship table form column (#507)

Issue: #507. Base: `0fb9c0b65c8dc3d014a734db49a427ce16e1049e`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | `champ-table-form-column.js` (new): private self-starting IIFE `SLFChampTableFormColumn`; gate (`/champ.php`, `action=view`, fm2026 marker, `table.tourney_table`, non-empty `CHAMP_TABLE_CFG.league_table.tours`); guarded `unsafeWindow`; document-idle/`DOMContentLoaded` start. | R1, R6 |
| T2 | Form computation: numeric tour sort, slider bound `Number(#ct_tour.value) + 1` else last tour, finite-score games only, complementary W/D/L, chronological per team, last five, `—` when empty. | R2 |
| T3 | Insertion and ownership: one inert `th.ct-c-form` with `.tablesorter-header-inner` «Форма»; one `td.ct-form[data-slf-form="1"]` per `tbody tr[data-team]`; skip rows without `data-team`; leave native `ct-c-form`/`ct-form` nodes untouched; locally created spans (`slf-form-w|d|l`), `textContent` only. | R3 |
| T4 | Reconciliation: signature in `data-slf-form-value`; identical content means no writes; changed content updates only that cell; idempotent. | R4 |
| T5 | Observation: one `MutationObserver` on the league `tbody` (`childList`, `subtree`), rAF-debounced, installed once; no tablesorter reinit/config/trigger, no global observer, polling, timer, network or storage. | R5 |
| T6 | `src/app/bundle-order.json`: register the file immediately after `team4-championship-table-swap.js`; dependency-audit entry `declares: ["SLFChampTableFormColumn"]`, `public: []`, `requires: []`, host capabilities actually referenced; `expectedModuleCount` 97; bootstrap last; audit status `complete`. | all |
| T7 | `data/quality/reliability-budget-v1.json`: only `bundle.expectedModules` 97 and `runtimeStaticInventory.maxMutationObservers` 11. | R5 |
| T8 | `specs/507-champ-form-column/{spec,plan,tasks}.md` (this set), Status Active. | all |
| T9 | Verification: `node --check src/modules/team-management/champ-table-form-column.js`; `node tools/check-bundle-order.mjs`; `git diff --stat`; `git status --porcelain=v1`. | all |

## Acceptance traceability

| Spec rule | Task | Evidence |
|---|---|---|
| R1 gate | T1 | `isChampView()`/`isFm2026Design()`/`readChampConfig()` and the early return in `run()` before `ensureStyle()`. |
| R2 form | T2 | `resolveTourBound()` and `computeFormByTeam()` (finite-number filter, inverted away result, `slice(-5)`). |
| R3 column | T3 | `reconcileHeader()`/`reconcileRow()` with `data-slf-form="1"`, `ct-c-form`/`ct-form`, span rendering. |
| R4 write-free | T4 | signature + text comparison before `fillCell()`. |
| R5 observer | T5, T7 | single scoped `observe()`; no tablesorter call; budget 11 observers with reason. |
| R6 isolation | T1 | guarded `pageWindow()`; `DOMContentLoaded` guard; try/catch in `run()` and the rAF callback. |

## Definition of Done

- [ ] `SLFChampTableFormColumn` is the only top-level declaration; `public: []`; no page-global.
- [ ] The gate is fail-closed: no style, node or observer on a non-matching page or empty tours.
- [ ] Slider window, last five and `—` behave as specified; malformed games are skipped.
- [ ] Exactly one owned header and one owned cell per `data-team` row; clone row and native form nodes untouched.
- [ ] Reconciliation performs no write when content is unchanged and updates only changed cells.
- [ ] One scoped `tbody` observer; no tablesorter reinit/config/trigger; no other observer, timer, network or storage.
- [ ] `node --check src/modules/team-management/champ-table-form-column.js` passes.
- [ ] `node tools/check-bundle-order.mjs` passes at 97 modules with matching `declares/public/requires/hostCapabilities`.
- [ ] `git status --porcelain=v1` lists only the four allowed targets; no commit, push or generated artifact.
