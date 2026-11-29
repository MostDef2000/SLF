# Spec — LLM advisor Ф2: self-sufficient button, one-click apply, feedback loop

Issue: #441. Status: Active.

## Why

Ф1 (#434) delivered the advisor, but the «🤖 LLM» button is fail-closed on the manual hint snapshot: it refuses until «↻ Подсказка» is clicked. The owner no longer wants the manual hint flow. Ф2 makes the LLM button the single primary entry: it works standalone, applies the answer in one click, and the advisor gets smarter with every match from automatically collected feedback.

## Owner decisions (2026-11-16)

- RAG: all knowledge bases (forum claims, supplement, generator updates, tactical knowledge pack), server-side relevance selection.
- History: past matches (results, applied presets) + current-match advice history.
- Evaluation: automatic only (applied/not + score delta); no manual ratings.
- «↻ Подсказка» hidden from UI; rule ladder stays internal as the LLM's structured input.

## What (Ф2)

- **Ф2a**: self-sufficient LLM button (internal rule-ladder run), «Применить» one-click apply via the existing tactic-control path, `adviceId` in advisor response, apply events reported to server.
- **Ф2b**: server-side prompt enrichment from all knowledge bases + history, budget-capped.
- **Ф2c**: automatic outcome evaluation (advice → apply → score delta) and experience injection into future prompts.

## Honest expectation (recorded)

The model itself (free Nemotron via `SLF_ADVISOR_MODEL`) does not retrain. Improvement comes from the growing context: every match adds logged advice + outcomes + apply facts, and future prompts retrieve that experience.

## Measurable NFR targets

| NFR | Target | Evidence status |
|---|---|---|
| Self-sufficiency | LLM button works with zero manual-hint clicks in a fresh match | node test + live probe |
| Apply-by-click | Preset applies only on explicit click; never auto; apply failure rolls back and surfaces honestly | node test + review |
| Apply telemetry | Every apply event reaches the server keyed by `adviceId` | pytest + node test |
| Enrichment budget | Prompt knowledge block ≤ fixed char cap; request ≤ 64 KB | pytest |
| Feedback correctness | Evaluation links advice → apply → outcome per gameId; no cross-game leakage | pytest |
| Latency ceiling | Unchanged from Ф1 (2×15 s attempts, client 35 s) | existing tests |

## Acceptance

1. Fresh match → click «🤖 LLM» → validated answer renders without any manual hint click.
2. «Применить» applies the suggested preset through the existing bridge; failure surfaces honestly, no silent state.
3. Apply event lands on the server keyed by `adviceId` (visible in advisor log).
4. (Ф2b) Advisor prompt includes relevant knowledge + history within budget.
5. (Ф2c) After match end, advice records carry automatic outcome evaluation; future prompts include it.
6. Full CI green; release bumps; deploy + live probe per policy.

## Definition of Done

Per phase: PR merged to `main` with green CI; release (`src/**`) and/or deploy (`vps/api/**`) verified; live probe; JOURNAL updated.

## Two-mode advice (#467) — acceptance examples

The advisor may answer in two modes. These examples pin the behavior; they complement (not replace) the tests.

```gherkin
Feature: LLM advisor two-mode advice
  Rule: Normal play uses fine-grained slider adjustment; a full preset switch is reserved for a radical picture change.

  Scenario: Advisor proposes a small adjustment during normal play
    Given a live match with a current slider vector sent to the advisor
    When the model returns mode "adjust" with 1 to 3 in-domain control changes
    Then the answer renders a "Точечная подстройка" change list with an apply-adjust button
    And no whole-preset apply button is shown

  Scenario: Adjustment is applied only on explicit click and preserves priority
    Given an adjust answer with changes for "press_intense" and "style"
    And the current vector has priority ["center"]
    When the user clicks "Применить изменения"
    Then only those two controls are applied through the bridge with strict readback
    And the current priority ["center"] is preserved (not cleared to [])
    And an apply event is reported keyed by adviceId

  Scenario: Adjustment is never applied automatically
    Given an adjust answer is rendered
    When no click occurs
    Then no tactic control is changed

  Scenario: Radical picture change uses a full preset switch
    Given the model returns mode "switch" with a preset id from the catalog
    When the answer renders
    Then the existing "Применить пресет" button is shown
    And clicking it applies the whole preset through the unchanged switch path

  Scenario: Legacy answer stays compatible
    Given the model returns a preset-only answer with no "mode" field
    When the server validates and responds
    Then it is treated as mode "switch" with the same response shape as before

  Scenario: Invalid adjustment is rejected, not applied
    Given the model returns mode "adjust" with an unknown control, an out-of-domain value, more than 3 changes, or a duplicate control
    When the server validates the answer
    Then it follows the invalid_answer corrective-retry path and never reaches the client as an applicable change
```

## Pre-LLM forced match-data refresh (#483) — acceptance examples

The visible match DOM lags the server (minute, score, signal and stats are filled asynchronously), so an advisor answer built from it can describe an older state. Before every advisor request — «🤖 LLM» button, chat send, chat retry — the client now fetches ONE fresh match observation from the same-origin desktop JSON endpoint (`GET /ajax/game4.php?action=get_stat_desktop&game_id=<id>&...`, `no-store`, `redirect: error`, 5 s deadline covering the body read), validates it fail-closed, normalizes it into the snapshot via `SnapshotEngine.build(fresh)` and reruns the rules. Match-derived fields (game id, status, minute, score, per-team stats, xT, shots table, events) come from the fresh observation; DOM-only fields (team display names/aliases, power2/power, developer hints, lineup/formation, current tactic) still come from the page. The 35 s advisor deadline is unchanged.

```gherkin
Feature: Pre-LLM forced match-data refresh
  Rule: The advisor answers only from a fresh match observation fetched immediately before the request.

  Scenario: Stale DOM with a fresh desktop observation
    Given the visible DOM still shows minute 54 and score 1:0
    And the desktop observation returns minute 61, score 2:0 and a new signal for the same game id
    When the user clicks "🤖 LLM" (or sends a chat turn, or clicks "Повторить")
    Then exactly one advisor POST is made
    And its payload carries minute 61, score 2:0 and the fresh signal
    And the visible DOM is unchanged and the page is not reloaded
    And no tactic control is changed

  Scenario: DOM-only fields are not invented from JSON
    Given the fresh desktop observation carries no team display names, power2, hints, lineup/formation or current tactic
    When the payload is built from that observation
    Then those fields still come from the DOM
    And a field absent from both sources stays empty instead of being invented

  Rule: A refresh or validation failure fails closed — no advisor answer from stale or cached data.

  Scenario Outline: Refresh failure is retryable and sends nothing
    Given the pre-LLM refresh fails with <failure>
    When an advisor entry is triggered
    Then zero advisor POSTs are made
    And no cached or partial advisor answer is rendered
    And no assistant chat turn is added
    And a retryable message is shown
    And the request guard is released so a later retry is accepted

    Examples:
      | failure                                              |
      | non-JSON body (login or redirect page)               |
      | timeout, including a body read that exceeds 5 s      |
      | HTTP error status                                    |
      | identity mismatch (returned game id differs)         |

  Scenario: Retry after a failed refresh uses the same dialogue
    Given a chat send failed during the refresh
    And the user's turn was recorded once
    When the user clicks "Повторить" with a now-successful refresh
    Then the same dialogue is sent once
    And no duplicate user turn is added

  Rule: A match identity change during refresh aborts the request.

  Scenario: Game changes while the observation is in flight
    Given an advisor entry is triggered on game A
    And the page moves to game B before the refresh completes
    Then zero advisor POSTs are made
    And no answer or chat window is mounted into game B

  Rule: Inactive or ambiguous match states are refused honestly.

  Scenario Outline: Inactive state blocks the request
    Given the refreshed observation reports <state>
    When an advisor entry is triggered
    Then zero advisor POSTs are made
    And an honest message names the state
    And a retry control is offered only when <retry offered> is yes

    Examples:
      | state                | retry offered |
      | not started          | no            |
      | finished             | no            |
      | paused or suspended  | yes           |
      | ambiguous clock      | yes           |

  Rule: The refresh never mutates the page or the tactic.

  Scenario: No reload, no DOM replacement, no auto-apply
    Given an advisor entry completes or fails
    Then the page is not reloaded and the match DOM is not replaced
    And no tactic is applied without an explicit apply click
```

## Explicit empty live[] desktop observations (#488) — acceptance examples

The desktop endpoint sometimes answers with an explicit empty `live: []` for a match that is still live, while the per-team `t` tables are present. With no live entry there is no team-id source inside the JSON, so #488 narrows the identity contract instead of inventing one:

- **Semantic DOM ids only.** The home/away pair comes from `.g3-scoreline .g3-team--home/--away a[href*="roster.php?id="]` (home then away). On the real g3 DOM the roster anchor ITSELF carries `.g3-team__name`; there is no nested `.g3-team__name` wrapper, so the selector must not insert a `.g3-team__name ` descendant segment. Live probe on game 35185270: home roster id 11431, away roster id 12614, `live: []`, and the `t` keys 11431/12614 match the roster anchors — the nested selector returned no link and the refresh failed closed. Only when that pair is unavailable does the parser fall back to the positional `.g3-score .gn1/.gn2` goals nodes carrying `stat-<id>-goals` (gn1 = home, gn2 = away). Generic `stat-<id>-*` document order is never accepted as identity: it does not prove which side is home.
- **Pre-fetch immutable capture.** `fetchDesktopObservation` reads the semantic pair synchronously before the request and passes an immutable copy to normalization, so a DOM mutation while the request is in flight cannot change the identity used for it.
- **Classified capture failure.** An unexpected error while reading the semantic pair is classified as `invalid_observation` before any network request, never leaking as a raw unclassified error. The captured pair is validated unconditionally, so malformed captured identity rejects the observation even when a valid exact-live entry exists — a deliberate strict fail-closed tradeoff: a broken identity capture is never silently ignored.
- **Strict `live` handling.** `live` must be an array. Missing/non-array `live`, duplicate entries for the expected game id, a malformed exact entry, or a non-empty `live` list without the expected game id all fail closed. The DOM fallback is permitted only for an explicitly empty `live` list.
- **Exact-live precedence and conflict rejection.** When exactly one exact live entry exists it is used. If a DOM pair was captured, it must match that entry exactly in home/away order; otherwise the observation is rejected as an identity conflict (`identity_mismatch`).
- **Validated fallback pair.** A fallback pair must be exactly two distinct positive integer ids, and both `t[homeId]` and `t[awayId]` tables must exist. Single-sided, extra, non-distinct, zero or non-numeric ids are refused (`invalid_observation`).

```gherkin
Feature: Explicit empty live[] desktop observation
  Rule: With no live entry the match identity comes only from semantic home/away DOM nodes.

  Scenario: Empty live list with scoreline roster links
    Given the desktop observation has live [] for the expected game id
    And the scoreline exposes home and away roster links with distinct positive ids
    And t has a table for both ids
    When the refresh normalizes the observation
    Then the observation teams are [homeId, awayId] in scoreline order
    And goals come from t[homeId].goals and t[awayId].goals
    And the per-team stats carry those ids

  Scenario: Empty live list with only the positional goals fallback
    Given the desktop observation has live [] for the expected game id
    And the scoreline roster links are absent
    And .gn1 and .gn2 expose stat-<id>-goals with distinct positive ids
    Then gn1 is home and gn2 is away

  Scenario: Generic stat nodes are not an identity source
    Given the desktop observation has live [] for the expected game id
    And only generic stat-<id>-* nodes exist in document order
    When the refresh normalizes the observation
    Then it fails closed with identity_mismatch or invalid_observation

  Scenario Outline: Malformed live or identity input fails closed
    Given the observation has <condition>
    When the refresh normalizes it with any captured DOM pair
    Then it fails closed with a classified error
    And no snapshot is built from it

    Examples:
      | condition                                              |
      | a missing live field                                   |
      | a non-array live value                                 |
      | two entries for the expected game id                   |
      | a non-empty live list without the expected game id     |
      | an exact entry without two distinct positive team ids  |

  Scenario: Exact live entry and DOM pair must agree
    Given exactly one live entry matches the expected game id
    And a semantic DOM pair was captured before the fetch
    When the entry pair differs from the DOM pair in either slot
    Then the refresh fails closed with identity_mismatch
    And when the pairs match the exact live entry is used

  Scenario: Captured ids survive an in-flight DOM mutation
    Given the semantic pair is captured before the desktop request
    When the page DOM changes team ids while the request is in flight
    Then normalization still uses the captured pair

  Scenario: Unexpected DOM capture failure aborts before the request
    Given reading the semantic DOM team ids throws unexpectedly
    When the refresh starts for the expected game id
    Then it fails closed with a classified invalid_observation
    And no desktop request is made

  Scenario: Malformed captured ids fail closed even with a valid exact-live entry
    Given exactly one valid exact live entry matches the expected game id
    And the captured DOM pair is not two distinct positive integer ids
    When the refresh normalizes the observation
    Then it fails closed with invalid_observation
```

## Live HTML percentage vectors (#488) — acceptance examples

The same desktop observation carries the tactical vectors `def_height` and `press_height` as HTML percentage markup, not bare numbers. The second #488 live-probe defect was that `_decodeStrict` strips tags but then rejects the remaining `+24%` as non-numeric, so a usable observation failed closed as `invalid_observation`.

- **Real shape.** The #488 live probe (game 35185270, the same observation as the identity defect) returned values in this HTML percentage markup, such as `<b class="green">+24%</b>` for `def_height` and `<b class="smoke">+6%</b>` for `press_height`.
- **Narrow decoder only.** `_decodeVector` strips tags, trims, validates the complete residual shape (`^[+-]?\d+(?:\.\d+)?%?$` — one optional sign, digits, at most one optional trailing `%`) and only then drops the suffix and delegates to `_decodeStrict`. It is applied only to `def_height` and `press_height` in `_normalizeTeamCounters`; every other counter keeps the unchanged strict decoder.
- **Rejection preserved.** A plain numeric value, a tag-wrapped number, and an HTML percentage all decode; blank, boolean, non-finite, mixed-sign (`+-24%`, `-+24%`), double-suffixed (`24%%`), double-signed (`++24%`, `--24%`), trailing-junk (`+24%x`) or otherwise non-numeric values still fail closed with `invalid_observation`. `0` and negative plain numbers are preserved.
- **Behavior-only change.** No new network call, DOM mutation, UI path or auto-apply path is added; the decoded numbers feed the existing rule inputs unchanged.

```gherkin
Feature: Live HTML percentage vector decoding
  Rule: def_height and press_height accept the live HTML percentage shape and nothing looser.

  Scenario Outline: HTML percentage vector decodes to its number
    Given a team table carries <field> as <raw>
    When the refresh normalizes the observation
    Then the vector value is <number>

    Examples:
      | field        | raw                              | number |
      | def_height   | <b class="green">+24%</b>        | 24     |
      | press_height | <b class="smoke">+6%</b>         | 6      |
      | def_height   | <div class="v">2</div>           | 2      |
      | press_height | 3                                | 3      |

  Scenario Outline: Malformed vector values still fail closed
    Given a team table carries def_height as <raw>
    When the refresh normalizes the observation
    Then it fails closed with a classified error
    And no snapshot is built from it

    Examples:
      | raw            |
      | blank markup   |
      | +24%x          |
      | 24%%           |
      | ++24%          |
      | +-24%          |
      | -+24%          |

  Scenario: Only the two vector fields are relaxed
    Given a non-vector counter carries an HTML percentage string
    When the refresh normalizes the observation
    Then that counter still fails closed with invalid_observation
```
