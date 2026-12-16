# Plan — Championship table form column (#507)

Issue: #507. Base: `0fb9c0b65c8dc3d014a734db49a427ce16e1049e`. Contour: userscript.

## 1. Design decisions

1. **Private, self-starting IIFE.** `const SLFChampTableFormColumn = (() => { ... })();` followed by
   `SLFChampTableFormColumn.start();`. The API stays bundle-local (no `window` export,
   `public: []`); the only top-level declaration is the module constant.
2. **Gate before any write.** `isChampView()` (pathname `/champ.php` + `action=view`),
   `isFm2026Design()`, `table.tourney_table`, and a non-empty numeric tour key set must all hold
   before the style element, header, cells or observer are created.
3. **Slider-window semantics.** The slider `#ct_tour` is 0-based, so the inclusive upper tour
   bound is `value + 1`; without a slider the last tour key is the bound. Tours are iterated in
   numeric order, so per-team history stays chronological and `slice(-5)` is the last five.
4. **Results from the page's own data.** `CHAMP_TABLE_CFG.league_table.tours[tour]` holds
   `[homeId, awayId, goalsHome, goalsAway]`. Only entries where all four fields are finite numbers
   count; home and away get complementary W/D/L. `0-0` is a real draw and is not skipped.
5. **Site-native classes plus an ownership marker.** Injected nodes use `ct-c-form`/`ct-form`
   (already styled by the site) and `data-slf-form="1"`. Native form nodes without the marker are
   never modified and are never duplicated.
6. **Write-free reconciliation.** Desired content is a compact signature (`"WWDLW"` or `—`) kept
   in `data-slf-form-value`. A cell whose signature and text already match is not touched; a
   changed cell is the only node rewritten. Letters are individual spans with `slf-form-*`
   classes and `textContent`, never `innerHTML`.
7. **No tablesorter coupling.** The header `th.ct-c-form` is appended inert; the module never
   reinitializes, reconfigures or triggers tablesorter (`trigger('update')` included). The
   tablesorter header clone row in `tbody` has no `data-team` and is skipped.
8. **Scoped observation.** A single `MutationObserver` on the league `tbody`
   (`childList: true, subtree: true`) with a `requestAnimationFrame` debounce re-applies the
   column after the site rebuilds rows from its snapshot. Mutations caused by our own writes
   converge to a write-free pass. No global observer, polling, timer, network or storage.
9. **Isolation.** Page globals (`CHAMP_TABLE_CFG`) are read through guarded `unsafeWindow` with a
   `window` fallback, matching the precedent in `weekly-form-training.js`. The module starts at
   document-idle and defers to `DOMContentLoaded` while the document is still loading.

## 2. Reliability budget ratchet

`bundle.expectedModules` 96 → 97 (one new registered module) and
`runtimeStaticInventory.maxMutationObservers` 10 → 11. Reason: exactly one new scoped observer;
there are no new intervals. Current artifact 1,679,166 / 2,000,000 bytes; no other budget value
changes.

## 3. Risk profile

- **Low: data shape drift.** If the site changes the tour result tuple, the finite-number check
  skips bad entries and the column degrades to fewer letters or `—`, never to an error page.
- **Low: tablesorter interaction.** No tablesorter API is touched; the appended header has no
  sorter handler (verified in the prototype).
- **Low: observer loop.** Reconciliation is write-free when content matches, so the pass after
  our own writes performs no mutation.
- **Medium: row rebuilds.** The site replaces `tr.innerHTML` from a pre-userscript snapshot; the
  observer is the only re-application path. If the site ever stops mutating `tbody` on slider
  input, the column would keep the previous window until the next rebuild.
- **Low: page-global access.** `unsafeWindow` access is guarded; a missing config keeps the module
  inert.

## 4. Test design

- Static: `node --check src/modules/team-management/champ-table-form-column.js`.
- Manifest: `node tools/check-bundle-order.mjs` validates registration, top-level declarations,
  host capabilities and the 97-module audit.
- Logic: a throwaway local fixture (outside the repo) with the champ table structure, slider and
  `CHAMP_TABLE_CFG` exercises the gate, slider window, last-five, `—`, header/row insertion,
  idempotent reconciliation and re-application after a `tbody` rebuild.
- Repo tests, build and release are out of this contour; `git status --porcelain=v1` must list only
  the four allowed targets.
