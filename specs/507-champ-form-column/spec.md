# Spec — Championship table form column (#507)

Issue: #507. Base: `0fb9c0b65c8dc3d014a734db49a427ce16e1049e`. Status: Active.
Contour: userscript (`src/**`) only. No VPS, no release artifact edit, no game mutation.

## Problem and decision

The `champ.php?action=view` league table shows each team's position, games, goals and points but
not the recent form that the owner scans before a match. The page already ships the full tour
results as public data (`CHAMP_TABLE_CFG.league_table.tours`), so the userscript can derive a
read-only «Форма» column (last five W/D/L) locally without any new request, storage or game
mutation.

Owner-facing decision for #507: one extra, read-only column at the end of the league table,
computed from the page's own tour results, following the visible slider window, and left
untouched when the page already provides its own form column.

## Scope

- `src/modules/team-management/champ-table-form-column.js` (new): bundle-local
  `SLFChampTableFormColumn` (private IIFE, `public: []`), no page-global export.
- `src/app/bundle-order.json`: module registration right after
  `team4-championship-table-swap.js`, matching dependency-audit entry, 96 → 97 modules.
- `data/quality/reliability-budget-v1.json`: `bundle.expectedModules` 96 → 97 and
  `runtimeStaticInventory.maxMutationObservers` 10 → 11 only.
- `specs/507-champ-form-column/{spec,plan,tasks}.md` (this set).

Out of scope: tests (`tests/**`), `tools/**`, CI, generated artifacts, `releases/**`,
`data/version.json`, `CHANGELOG.md`, site files, and tablesorter configuration or internals.

## Rules

- **R1 Gate.** The module acts only when all of these hold: pathname is `/champ.php`,
  `URLSearchParams` `action=view`, the fm2026 marker
  (`document.documentElement.dataset.slfDesign === 'fm2026'` or `.fm-stage .content-ui__wrapper`),
  `table.tourney_table` exists, and `CHAMP_TABLE_CFG.league_table.tours` has at least one numeric
  tour key. Otherwise it is a no-op with no DOM writes (not even the style element).
- **R2 Form computation.** Tour keys are sorted numerically. The inclusive upper bound is
  `Number(document.getElementById('ct_tour').value) + 1` when the slider exists (0-based index),
  otherwise the last tour key. Only tours ≤ bound are iterated. For each game with four finite
  numeric fields `[homeId, awayId, goalsHome, goalsAway]` the home team gets W/D/L from
  `goalsHome` vs `goalsAway` and the away team gets the inverted result; malformed or unplayed
  entries are skipped. Results are kept per team in chronological order and the last five are
  shown. A team with no eligible history shows `—`.
- **R3 Ownership and insertion.** Exactly one `th.ct-c-form` containing
  `.tablesorter-header-inner` with text «Форма» is appended to `thead tr`, and one `td.ct-form`
  per `tbody tr[data-team]` row. Rows without `data-team` (the tablesorter header clone) are
  skipped. The site-native `ct-c-form`/`ct-form` classes are reused; every injected node carries
  the module's own `data-slf-form="1"` marker. A native `.ct-form` cell without the marker is left
  untouched. Letters are locally created spans (`slf-form-result` + `slf-form-w|d|l`), written
  through `textContent` only; page data is never interpolated as HTML.
- **R4 Reconciliation.** If an owned cell already holds the desired content, no DOM write happens.
  If the content changed, only that cell is updated. The reconciliation is idempotent.
- **R5 Observation.** One `MutationObserver` scoped to the league `tbody`
  (`childList: true, subtree: true`), debounced through `requestAnimationFrame`, installed once.
  No global observer, no polling, no timers other than rAF, no network, no storage. Tablesorter
  is not reinitialized, configured or triggered (`update` included).
- **R6 Isolation and safety.** Page globals are read through guarded `unsafeWindow` with a
  `window` fallback. The module starts at document-idle (or after `DOMContentLoaded` while
  loading) and catches its own errors without breaking the rest of the bundle.

## Acceptance

Gherkin for issue #507, limited to the rules above (no new product requirements):

```gherkin
Feature: Championship table form column on champ.php

  Background:
    Given the userscript runs on https://slf.fm/champ.php?action=view
    And the fm2026 design marker is present
    And table.tourney_table is present
    And CHAMP_TABLE_CFG.league_table.tours contains played tour results

  Rule: R1 - the column appears only on the champ view page
    Scenario: Another page or action
      Given the pathname is not /champ.php or action is not view
      Then no style, header, cell or observer is added

    Scenario: Missing marker, table or data
      Given the fm2026 marker is absent, or the league table is absent, or tours is empty
      Then the module is a no-op and writes nothing

  Rule: R2 - form is the last five results inside the slider window
    Scenario: Slider window
      Given #ct_tour has the 0-based value N
      Then only tours 1..N+1 contribute to the form
      And with no slider every tour contributes

    Scenario: Result accumulation
      Given a game [homeId, awayId, goalsHome, goalsAway] with finite numeric scores
      Then the home team gets W, D or L by goalsHome versus goalsAway
      And the away team gets the inverted result

    Scenario: Malformed or unplayed games
      Given a game with a non-numeric or missing score
      Then it is skipped and no form letter is added

    Scenario: Last five
      Given a team has more than five results
      Then only its last five results in chronological order are shown

    Scenario: No history
      Given a team has no eligible result
      Then its cell shows "—"

  Rule: R3 - one owned form column, native columns untouched
    Scenario: Header and rows
      Given the league table was rendered
      Then exactly one th.ct-c-form with .tablesorter-header-inner "Форма" is in thead
      And one td.ct-form with data-slf-form="1" is in every tbody tr[data-team]

    Scenario: Tablesorter header clone row
      Given a tbody row without data-team
      Then no form cell is added to it

    Scenario: Native form column
      Given a th.ct-c-form or td.ct-form without data-slf-form="1" already exists
      Then the module leaves it untouched and does not add a second one there

    Scenario: Letter rendering
      Given a team has W, D and L results
      Then each letter is a locally created span with slf-form-w, slf-form-d or slf-form-l
      And no page data is written as HTML

  Rule: R4 - reconciliation is write-free when nothing changed
    Scenario: Observer fires without a content change
      Given the owned cells already match the desired form
      When the tbody observer fires
      Then no cell is rewritten

    Scenario: Content changed
      Given a row was rebuilt by the site with different form history
      Then only that row's owned cell is updated

  Rule: R5 - observation stays scoped
    Scenario: Site re-renders rows on a mode or slider change
      Given the site rebuilds tbody rows from its snapshot
      Then the scoped observer re-applies the owned cells
      And tablesorter is not reinitialized, configured or triggered
      And no global observer, polling, timer, network or storage call is added
```

## NFR and evidence status

- **Runtime cost.** One scoped observer (budget ratchet 10 → 11 with reason), one rAF-debounced
  pass per burst, O(games) computation per pass (350 games across 35 tours in the live evidence).
  No new intervals.
- **Artifact size.** Current artifact 1,679,166 / 2,000,000 bytes; the module is a small addition
  and the budget stays unchanged apart from the module count.
- **Evidence (live, 2026-12-16, https://slf.fm/champ.php?action=view&id=56627).** tours keys
  1..35, 350 games `[homeId, awayId, goalsHome, goalsAway]` all numeric, 20 distinct team ids
  matching 20 `tbody tr[data-team]` rows; 11-column `table.tourney_table`; site CSS already
  styles `.ct-c-form`/`.ct-form` and hides them on narrow containers; site JS sets
  `headers[11] = {sorter:false}` when `th.ct-c-form` exists; `applyTable()` rebuilds rows via
  `tr.innerHTML` and an injected `td.ct-form` vanishes after a mode click.
- **Prototype.** 20 cells injected, 90px cell, table 666px, no overflow; the appended
  `th.ct-c-form` has no tablesorter click handler (inert, desired).
- **Verification status.** `node --check` and `node tools/check-bundle-order.mjs` pass; build and
  release are not run in this contour.
