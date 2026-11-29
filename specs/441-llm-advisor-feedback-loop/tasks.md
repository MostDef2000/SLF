# Tasks — LLM advisor Ф2 (#441)

Issue: #441. Branch: `feat/441-llm-first-button` (Ф2a).

## Ф2a — self-sufficient button + one-click apply

- [x] Explore: map current wiring (LLM button, manual hint flow, snapshot, apply bridge, telemetry path) with file:line evidence.
- [x] `src/modules/strategy-data-recommendations/llm-second-opinion.js`: self-sufficient payload entry (internal `ruleDecision`, no snapshot dependency).
- [x] UI wiring: LLM button → new entry; «↻ Подсказка» hidden; «Применить» on answer → `applyPresetAsync` + apply event with `adviceId`.
- [x] `vps/api/`: `adviceId` in advisor response; apply-event recording (token-gated, stdlib-only).
- [x] Tests: node (payload without snapshot, apply-by-click, honest failure) + pytest (`adviceId`, apply event); existing suites green.
- [x] PR → green CI → merge → release (`src`) + deploy (`vps/api`) → live probe.

**Ф2a evidence (2026-11-16):** PR #442 (squash-merged `61cb44d7dfa8da13b726dae3c4283d0be7b226f2`); commits `ba5d19f` (code+unit tests, 7 files +395/−49), `cd53110` (e2e suite 1, 19/19), `2d1f2a6` (e2e suite 2 fm2026 design adapter, 10/10). Gates observed: pytest 41 passed + 4 subtests; node suite green; py_compile; bundle-order audit OK; RED-on-base `fc07ba3` verified in temp worktree (5 pytest failures + node assertion failures + standalone apply-button probe). Cross-family peer review (Claude Haiku) + incremental re-reviews of 4 accepted findings (ok:false failure reporting, stale-diagnostics reset, UnicodeDecodeError in both log writers, adviceId length cap 128) — no divergence. Release workflow success on main; lane-A deploy dispatched for `61cb44d` (run 43835890428): host accepted (`DEPLOYMENT_ACCEPTED` marker ✓), live probes from sandbox: `/api/analysis` 401, `/api/advisor` 401, `/api/advisor_apply` 401 (new endpoint live). Workflow health probe from GitHub runners fails with edge 403 — pre-existing drift since ~16 Nov 00:55, tracked in #444 (deploy itself green; rollback not needed).

**Ф2a residual risks (recorded):** `append_log` blind-overwrite on corrupt log (pre-existing, unchanged); advisor stub in e2e not gated by api_mode (trap for future "advisor unavailable" cases); lab exposure data-loss — `lastSeenMinute`/`toMinute`/`durationMinutes` now null without the retired manual checkpoint (Ф2c recovery point: replacement checkpoint trigger from the LLM fresh path); dead CSS selector `#slf-manual-recommendation-btn` in `version-badge.js:64` (chore).

## Ф2b — server-side context enrichment

- [x] Explore: data foundations mapped (log schema `advisor_log_v1.json` single-array cap 5000; collections + per-collection RLocks; prompt anatomy; `_LOG_LOCK` vs collection locks; test seams) with file:line evidence.
- [x] `vps/api/advisor.py`: `build_enrichment()` — history (same-gameId ≤8, pad ≤4 recent others; compact RU lines with apply facts: применён успешно / применение не удалось / применение не отмечено / консультация с ошибкой) + knowledge pack rules (id/when/preset/reason/confidence, 400-char entry cap, honest provenance label «сеяные гипотезы, не проверенные законы движка»); `ENRICHMENT_BUDGET_CHARS = 6000`, whole-entry assembly + «(усечено по бюджету)»; empty/corrupt sources → empty sections, never fail the consultation.
- [x] `vps/api/server.py`: `read_knowledge_pack()` — daily exporter artifact `/var/www/html/slf_ai/tactics/knowledge-pack.latest.json` (env `SLF_KNOWLEDGE_PACK_PATH`), None on any failure; `_LOG_LOCK` snapshot released before the provider call, never recursive; corrective retry reuses the enriched messages.
- [x] Source decision (evidence-based): `tactics` collection REJECTED — retired legacy (client never writes; production holds preset vectors, not hypotheses); knowledge pack file chosen per spec «tactical knowledge pack», availability proven (live fetch + `run_daily_export.sh` on-box).
- [x] `build_messages(context, enrichment="")`: byte-identical to pre-Ф2b when empty (independent oracle test); enrichment inserted before «Дай JSON-ответ.».
- [x] Tests: 9 enrichment tests (apply-fact renderings, same-game priority, byte identity, budget/entry-boundary truncation, corrupt log, missing/corrupt/raising/garbage pack reader, `read_knowledge=None`, pack rendering with entry-cap length pin); RED-on-base verified (8/9 fail at `48a053e`).
- [x] PR → green CI → merge → deploy (`vps/api`) → live probes.

**Ф2b evidence (2026-11-16):** PR #447 (squash-merged `7f69fb699875bbaed1a7a095c72e40b3877aab41`); gates observed by orchestrator: `vps.api.test_advisor` 38/38 (29 pre-existing + 9 enrichment), `test_server` 12/12, `test_server_contract` 8/8, `py_compile` OK; RED-on-base re-verified in detached worktree (8/9 new tests fail at base; the passing one is the deliberate byte-identity absence assertion). Cross-family adversarial review (Claude Haiku): budget bound, entry cap, lock discipline, failure tolerance, contract safety verified; 2 MINOR findings accepted and fixed (entry-cap length assertion strengthened; «не применён» → «применение не отмечено» — absence of an apply event does not imply an attempted apply). Lane-A deploy run 43846975929 green (gate ✓, deploy ✓, on-box `API_READINESS_OK` marker ✓); live probes: `/api/analysis` 401, `/api/advisor` 401, `/api/advisor_apply` 401.

**Ф2b NFR interpretation (recorded):** spec «request ≤ 64 KB» = the existing client-context cap (`validate_context`, unchanged); the enrichment block is bounded by its own fixed cap (`ENRICHMENT_BUDGET_CHARS = 6000`, covering history + knowledge — stricter than the spec's knowledge-block-only wording). Scoped out (→ Ф2c): advice → apply → score-delta evaluation (`match_results_v2` join); relevance scoring of knowledge entries (generator order used); forum claims / dave supplement / generator updates raw sources (the knowledge pack already distils them).

## Ф2c — automatic feedback loop

- [x] Explore: outcome data mapped (finished-result shape, positional score, `resultKey` non-uniqueness, gameId join, best-effort delivery) with file:line evidence; advisor side + legacy audit mapped.
- [x] Architecture review (cross-family): eager materialization with two triggers; exact identity; positional-only deltas; corrupt-log preservation; bounded work orders.
- [x] `vps/api/advisor.py`: exact `evaluationGameId` + `scoreAtAdvice` persisted; `select_match_result` (single winner policy); `compute_evaluation` (positional deltas, `baselineScore`, honest statuses, orientation from RAW team positions); `materialize_evaluations` (O(1) per record via prebuilt index built outside `_LOG_LOCK`, idempotent, atomic); corrupt log quarantined to a unique `.corrupt-<ms>-<uuid>` backup instead of silent reset; provider field from the OpenRouter payload.
- [x] `vps/api/server.py`: two triggers — result-append hook (uses the in-memory array, zero extra I/O, repairs earlier misses) + advice-completion hook (closes the provider-in-flight race); small `{gameId → winner}` index cached by `(mtime_ns, ctime_ns, ino, size)` and published as ONE atomic tuple; raw 13.5 MB results list never retained; evaluation failure never fails a successful append.
- [x] Rendering: 400-char history cap; claim + qualification inseparable; cross-game rows labelled `[опыт другого матча]`; history grouping by EXACT id (no 40-char-prefix leakage); no evaluation → no invented facts.
- [x] Client (PR #449, release 4.4.382): provider shown next to the model in the answer meta line (graceful when absent); lab exposure checkpoint restored from the LLM fresh path (`lastSeenMinute`/`toMinute`/`durationMinutes`); dead `#slf-manual-recommendation-btn` CSS selector removed.
- [x] PR → green CI → merge → deploy (`vps/api`) → live probes.

**Ф2c evidence (2026-11-16):** client PR #449 → `f5a030b` (CI 7/7, release workflow run 43855398859 published 4.4.382); server PR #450 (commits `b342147` WO-1 + `4eaab0b` WO-2) → squash-merged `1fd6de936165e4494365f0866d9a98e9a2a1c037`, CI 7/7. Gates observed by orchestrator: `test_advisor` 81/81, `test_server` 23/23, `test_server_contract` 9/9, `py_compile` OK; RED-on-base re-verified twice in detached worktrees (WO-1: 38 failing new/changed tests at `8ad9992`; WO-2: 11 failing new tests at `b342147`). Two cross-family adversarial reviews (Claude Haiku): WO-1 — 1 MAJOR (cross-game leakage via the truncated id) + 2 MINOR fixed; WO-2 — 1 MAJOR (torn cache publication) + 2 MINOR + 2 nits fixed, incl. a deterministic barrier-based interleaving test. Lane-A deploy run 43859747796 green (gate ✓, deploy ✓); live probes `/api/analysis` 401, `/api/advisor` 401, `/api/advisor_apply` 401.

**Ф2c decisions (recorded):** score is POSITIONAL (scoreboard order vs statistics-DOM order are independent) → only positional deltas with an explicit «не оценка эффекта пресета» qualification; no own-team goals, no causal/preset-reward claims. Join key = the EXACT raw gameId (the 40-char truncated id is display-only). `outcome` stays consultation status; the new field is `evaluation`. Non-string client gameIds never join (conservative, no false joins). Results that never arrive → no fabricated evaluation. Residual (pre-existing, out of scope): a corrupt `match_results_v2.json` can make the generic append path return 500 (no `CollectionCorruptError` handler there); the advisor-side index handles corruption gracefully.

### Full-history aggregate extension (2026-11-17, #458)

- `build_enrichment()` now prepends a compact aggregate over the retained `advisor_log_v1` (the last 5000 records, per `LOG_MAX_RECORDS`) under the existing «История советов (сервер):» header, before the unchanged 8+4 recent tail: total consultations, distinct exact `evaluationGameId`s, per-`llmPreset` recommendation counts split by apply outcome («применён успешно» / «применение не удалось» / «применение не отмечено»), and a positional-delta tally derived through `_evaluation_fact_units()`. The aggregate has its own guard: a failing aggregate is dropped while the recent tail history still renders.
- Honesty constraints: every aggregate line is labelled «по сохранённой истории (до 5000 записей)» (the log is capped at 5000, never «вся история»); delta facts keep the «не оценка эффекта пресета» and «своя сторона неизвестна» qualifications; no average effect, impact or causal claim is produced. Top 5 presets by count; the aggregate (both lines) is capped at `ENRICHMENT_AGGREGATE_CHARS = 600`; `ENRICHMENT_BUDGET_CHARS = 6000` and the whole-entry truncation marker are unchanged.
- Verification: `test_advisor` green (+6 aggregate tests incl. 5-digit-count char-cap and aggregate-failure tail retention; the existing budget and same-game-order assertions extended, none weakened); RED-on-base `26908b6` confirmed; no causal wording introduced.

## Acceptance traceability

| spec NFR | task | evidence |
|---|---|---|
| Self-sufficiency | Ф2a | node test: payload without snapshot |
| Apply-by-click | Ф2a | node test: click→apply, no auto path |
| Apply telemetry | Ф2a | pytest: apply event keyed by `adviceId` |
| Enrichment budget | Ф2b | pytest: `ENRICHMENT_BUDGET_CHARS` whole-block cap + entry-cap length pin (PR #447) |
| Feedback correctness | Ф2c | pytest: exact-id join, no cross-game leakage, positional deltas (PR #450) |

## Definition of Done

All Ф2a boxes checked with observed evidence; release + deploy verified; live probe; JOURNAL entry.

## Pre-LLM forced match-data refresh (#483)

Issue: #483. Branch: `feat/441-llm-pre-refresh` (base `4c7f0c986904f259feb400edb8d82b96ed4cfd9c`).

- [x] Explore: all advisor entries (button, chat send, chat retry), the DOM snapshot seam, DOM-only fields, and the desktop JSON endpoint shape (`get_stat_desktop` params incl. `goal_count=NaN`; goal counters in `t[teamId].goals`, stale top-level `score` ignored; live entry identity) with file:line evidence.
- [x] `src/modules/match-reading/match-stats-parser.js`: `buildDesktopUrl`; `fetchDesktopObservation` (same-origin GET, `no-store`, `redirect:error`, one 5 s `AbortController` deadline covering request and body read, injectable `fetchImpl`); `normalizeDesktopObservation` (strict numeric decode, distinct team ids, goals from `t[teamId].goals`, status classification finished/not_started/paused/halftime, min-minute validation); classified `slfMatchRefreshError`.
- [x] `src/modules/match-reading/match-state-parser.js`: `minuteInfoFromParts` shared clock semantics; `readMinuteInfo` delegates to it with unchanged DOM behavior.
- [x] `src/modules/manual-match-telemetry/snapshot-engine.js`: `build(fresh = null)` — fresh observation supplies gameId/status/minute/score/xT/teams/stats/shotsTable/eventsText, DOM-only team names, power, hints, lineup/formation and current tactic stay from the page; the no-arg path is unchanged; `fetchFreshObservation` re-validates identity.
- [x] `src/modules/manual-match-telemetry/manual-match-runtime.js`: the phase wrapper forwards build arguments.
- [x] `src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js`: one guarded transaction for button/send/retry (single busy guard, released in `finally`); 5 s preflight before payload; identity rechecks before build, after the checkpoint and after the rules; control/foreign-target drift → `stale_tactic`; honest fail-closed messages with retry only for retryable kinds; user chat turn recorded once (no duplicate on retry); no late mount into another game; test-only seam `window.SLFStrategyTaskAInternals`.
- [x] VM tests: `node tests/test-llm-match-refresh.mjs` — **14/14 green** (observed 2026-11-28). `tools/test-llm-second-opinion.mjs` updated for the refresh seam and still green.
- [ ] Browser e2e: authored for the real artifact (stale DOM/fresh POST, refresh failure/retry, game change, inactive states, no reload/DOM replacement/auto-apply); execution pending — precondition-blocked because `tests/browser/**` runs `releases/latest.user.js`, still published from `1ff8489` (#477) until the #483 bundle is rebuilt.
- [ ] `py_compile` of the touched browser test and full CI (`quality-integration`) on the exact head — pending execution evidence.
- [ ] Release publish (`src/**`), lane-A deploy and live probe — pending.

**#483 acceptance mapping:** fresh payload ↔ VM UI preflight + SnapshotEngine.build cases; failure/retry ↔ fetch-classification cases + UI failure-with-retry case; game change ↔ identity-mismatch UI case; inactive states ↔ non-retryable UI case; no reload/DOM replacement/auto-apply ↔ refresh is a JSON read only, no apply path added (review + e2e invariant).

## Explicit empty live[] refresh (#488)

Issue: #488. Base: `ad7f1f7` (committed RED tests only). Source of truth: `src/modules/match-reading/match-stats-parser.js`.

- [x] `readMatchTeamIds()`: preferred `.g3-scoreline .g3-team--home/--away a[href*="roster.php?id="]` positive integer ids in home/away order (the roster anchor itself carries `.g3-team__name`, so no nested descendant segment); fallback `.g3-score .gn1/.gn2` with `stat-<id>-goals`; generic `stat-<id>-*` document order is never used; incomplete pairs return `null`.
- [x] Live-probe correction (game 35185270): home roster id 11431, away roster id 12614, `live: []`, `t` keys 11431/12614 match the roster anchors. The earlier nested `.g3-team__name a[...]` selector found no link on the real DOM; the two selectors were corrected to drop the descendant segment. gn1/gn2 fallback and all validation are unchanged.
- [x] Second live-probe shape defect (same observation): `def_height`/`press_height` arrive as HTML percentages (`<b class="green">+24%</b>`, `<b class="smoke">+6%</b>`), which `_decodeStrict` rejects as non-numeric. Added a narrow `_decodeVector` (strip tags → trim → validate the complete `^[+-]?\d+(?:\.\d+)?%?$` shape first → drop one trailing `%` → drop one optional leading `+` → delegate to `_decodeStrict`) used only for `def_height`/`press_height` in `_normalizeTeamCounters`; every other counter and malformed vector shape stay fail-closed. Validator follow-up: the full-shape guard now runs before suffix/sign removal, so mixed-sign strings such as `+-24%`/`-+24%` cannot normalise into valid numbers. No page, workflow or UI change.
- [x] `normalizeDesktopObservation(payload, expectedGameId, domTeamIds = null)`: `live` must be an array; duplicate exact entries rejected; exact entry preferred; captured DOM pair must match the exact entry or `identity_mismatch`; fallback only for explicit empty `live`; fallback pair must be exactly two distinct positive integer ids and both `t` tables present.
- [x] `fetchDesktopObservation`: captures `readMatchTeamIds()` synchronously before any await, passes a frozen copy as the third normalize argument; exact-live behavior and existing error kinds preserved.
- [x] Adversarial-review fix: the synchronous DOM capture is wrapped in a classified guard — an unexpected capture error becomes `invalid_observation` before any fetch, and malformed captured identity is documented as intentionally rejecting even a valid exact-live entry (strict fail-closed tradeoff).
- [x] Linked spec/plan updated with the narrowed behavior, acceptance examples, design rationale and honest test traceability.
- [x] VM suite `node tests/test-llm-match-refresh.mjs` — **35/35 pass** on the tracked suite (original 14 + 21 #488 cases, including the three semantic-DOM-id cases, the classified DOM-capture-failure case, the HTML-percentage vector case and the malformed-vector table covering mixed-sign/doubled-marker shapes). Observed 2026-11-29.
- [x] Browser e2e `tests/browser/test_llm_match_refresh.py` A/B/C/D — **4/4 pass** in the isolated checkout `/tmp/opencode/slf-488-browser-r5`, after building artifact **4.4.389** from the final selector+vector candidate (not a pre-fix snapshot). A live parser probe on game 35186012 succeeded against that same final candidate. The built artifact itself stays outside this work order.
- [ ] Full CI on the exact head, merge, release publish (`src/**`), lane-A deploy and post-deploy live re-probe (identity pair and HTML percentage vectors on a still-live match) — pending; protected actions are outside this work order.

**#488 acceptance mapping (all 35 tracked cases pass):** pre-fetch capture/order ↔ explicit g3 ids + reversed-t insertion + immutability with explicit ids; gn fallback ↔ gn1/gn2 case; generic-node refusal ↔ generic stat-node case; exact-live precedence/conflict ↔ matching pair + conflicting pair cases; duplicate ambiguities ↔ duplicate exact-live case; classified DOM-capture failure ↔ throwing-capture case (invalid_observation, zero fetches); malformed captured identity vs valid exact-live ↔ direct-normalization invalid/extra/non-distinct pair cases; fail-closed live handling ↔ missing/non-array live + malformed exact + non-empty-without-id + no-DOM + single-side cases; mixed-sign/doubled-marker vectors ↔ malformed-vector table case (both fields, `invalid_observation`) plus the valid-forms table (`24`, `<b>24</b>`, `+24%`, `-24%`, `0%`, `+24`).
