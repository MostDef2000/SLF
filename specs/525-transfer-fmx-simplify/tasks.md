# Tasks — Transfer-analyzer fm2026 v2 adaptation + simplification (#525)

Issue: #525. Base: `1daadcefa3bf677e131e149dbeda024435696c46` (branch `feat/525-transfer-fmx`).
Architect: ARCH-525 APPROVE R2. All tasks checked; evidence recorded below (2027-01-02).

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| [x] TE1 | Baseline oracles: sanitized FMX fixtures (market, mint history fragments, alter/player/TM, multi-page); RED on base `1daadce` in isolated baseline build (behavioral assertions, not harness exceptions); record failing assertions. Evidence: fixture files + RED run output. Status: done — sanitized FMX fixtures (market, scanner pages, alter real-layout, player); RED on base `1daadce`: FMX 9 failures, pagination 15, alter 7 (logs `/tmp/opencode/fix-t2-525/red-*.log`); purge pre-fix control 14 failures + 1 error over 10 C1 tests; API base RED 5 failures. | R10 |
| [x] CO1 | Market data: `transfer-table-locator.js` (single FMX adapter), `transfer-market-analyzer.js` (`parseRow(rowEl,index)` по `[data-col]`, badge/sort/reset на FMX-узлах), `transfer-money-parser.js` (прямой FMX extraction). Evidence: `tools/test-transfer-fmx-parsing.mjs` green. Status: done — `tools/test-transfer-fmx-parsing.mjs` 9/9 green (FMX root, row oracle, identity/name fallback, transfer-id cross-check, original-index once, slot-preserving sorter, money). | R1, R2, R3 |
| [x] CO2 | Alter: `slf-alter-layer.js` card parser по живому оракулу (151.31/153.00/136.85/−14.46/154.74; строки 433/17.82% и 1294/44.93%) + удаление персистентного alter-кэша (live-only). Evidence: расширенный `tools/test-alter-layer-parsing.mjs` green. Status: done — `tools/test-alter-layer-parsing.mjs` 7/7 green (oracle 151.31/153.00/136.85/−14.46/154.74; rows 433′/17.82% + 1294′/44.93%; VIP 2/152 & 2/162; 2023/24 2/130; aggregate excluded; calendar fallback; live-only cache). | R4 |
| [x] CO3 | UI/live-only removal: workspace rename → `transfer-workspace.js` + mount перед `.fmx-card--market`; compact-MKT dissolution (parallel live analysis в анализатор, concurrency 3, per-run Map, run guard); zero cache; MKT-зависимости вырезаны из marker/verdict/details/badge/taxonomy/groups/tooltip/tm-profile-guard без новых порогов. Evidence: browser tests (badges/verdict/details/tooltip, no history UI/requests). Status: done — browser e2e 18/18 passed locally via Playwright 1.60 (real chromium); jsdom smoke; workspace renamed `transfer-workspace.js` mounted before `.fmx-card--market`; compact-MKT dissolved; MKT/forecast/my-bids/history removed. | R3, R5, R7 |
| [x] CO4 | Scanner Top 20: v10 init один раз в базе (политики storage не инициализируют, старт после политик, reset чистит `rankingSourceRows`); FMX-проекция; пагинация mint-pager (1–50 из 4 106 → 83 страницы, zero-based internal / one-based URL, без ±1); сессии scan/enrich/resume, dedupe pinned ads по transfer key; scanner money patch удалён. Evidence: `tools/test-transfer-candidate-pagination.mjs` + scanner storage test green. Status: done — `tools/test-transfer-candidate-pagination.mjs` 18/18 green (pager 1–50 из 4 106 → 83, URLs, canonical init, resume mismatch, dedupe, v10 init, rankings); `tests/test-scanner-legacy-storage-purge.mjs` green. | R6 |
| [x] CO5 | Core integration: `config.js` (без `TRANSFER_HISTORY`), `api.js` (без transfers mapping), bootstrap, `ui-layer.js` (без transfers segment), `version-badge.js` (без forecast/legacy decoration). Evidence: `tools/test-api-status-analysis.mjs`, `tools/test-boot-continuation.mjs` green. Status: done — `tools/test-api-status-analysis.mjs` green; `tools/test-boot-continuation.mjs` T5 (scanner starts once after analyzer) green. | R7 |
| [x] CO6 | VPS retirement: `vps/api/server.py` (exact-name retirement в `is_valid_collection`, удалены unique-keys/index/default-response), `vps/exporter-rag/slf_ai_export.py` (без коллекции/summary, `--collections transfer_history` отклоняется до cache fallback). Evidence: VPS tests (auth rejected/no file recreated, unauth 401, tactical+scanner unaffected). Status: done — `vps/api/test_server.py` 41 OK; `vps/exporter-rag/test_slf_ai_export.py` 40 OK; live probes: GET/POST `/api/transfer_history` → 400 (auth) / 401 (unauth); `/api/analysis` 200 without `transfer_history`; exporter public manifest & analytics without transfer artifacts. | R8 |
| [x] CO7 | Purge tooling: `vps/ops/purge_transfer_history.py` + `PURGE_TRANSFER_HISTORY.md` + тесты (frozen preview, ровно 3 цели, no backup, symlink/path rejection, changed bytes, service/partial failures). Evidence: VPS purge tests green; preview dry-run output. Status: done — `vps/ops/tests/test_purge_transfer_history.py` 37 OK; live preview digest `fac8d1214328c3e158c5eb99c2bb45169d866649e307a19a08ac77c59606e834` (3 targets, 176 603 087 B total: 87 965 181 + 87 965 181 + 672 725); apply on merged SHA; post-purge preview: all three targets `exists:false`. | R9 |
| [x] INT1 | Metadata/governance: bundle-order.json (87 модулей, rename workspace, dependencyAudit, hostCapabilities), reliability-budget expectedModules 87, audit review entries, fm2026-ui-migration data, CI workflows (`quality-integration.yml` + release validation), contracts/docs (`transfer-analyzer.md`, `slf-system-contract.md`). `data/release-evidence.json` руками не правится. Evidence: `check-bundle-order`, audit `--validate-review`, telemetry checks green. Status: done — `check-bundle-order` OK 87 modules / 226 host capabilities; reliability-budget expectedModules 87; audit `--validate-review` OK; fm2026-ui-migration data updated; workflows wired (quality-integration + build-latest-release); docs updated; `data/release-evidence.json` not hand-edited (release pipeline). | R7, R10 |
| [x] RV1 | Independent verification: peer review diff против spec/plan, RED→GREEN evidence, browser/VPS suites, `git diff --check`. Evidence: review pack + verification output. Status: done — ARCH-525 APPROVE R2; RV1 r1 REQUEST_CHANGES → r2 (C1 critical) → fixes → r3 APPROVE (unanimous); peer verification PASS R2; validator accept_with_conditions (conditions satisfied); secret scan 0. | all |
| [x] DL1 | Integration: PR → CI → merge → release на merged main SHA. Evidence: green CI run + merge SHA. Status: done — PR #526 squash → main `a4dad559f4621acd18228e1b4846dfd97aaf2151`; PR CI 53276822198 green; push CI 53277641826 green; SLF Release 53277641803 success → release 4.4.414 (87 modules). | all |
| [x] DL2 | Lane A deploy: api, затем exporter-rag, на merged SHA; acceptance probes (retirement API, exporter omission). Evidence: deploy runs + probe output. Status: done — deploy-vps api run 53278094266 success; exporter-rag run 53278244103 success (same merged SHA); acceptance probes green (see CO6). | R8 |
| [x] DL3 | Lane B purge: frozen preview → authorized purge (no backup, ровно 3 файла) → export wrapper + Drive reconciliation (sync-completion evidence; папки Drive не удаляются). Evidence: preview manifest/digest, apply log, absence checks, protected collections unchanged, health check. Issue #525 закрывается только после DL3 evidence. Status: done — purge apply via `/opt/slf/slf-repo/vps/ops/purge_transfer_history.py` (merged-SHA checkout; markers = `a4dad559…`; testOverride false); SSH client timed out at 60 s while the remote process continued and completed (service restarted 19:30:45; export ran 19:31); post-verification: 3 targets absent, all three `exists:false` on post-purge preview, service active, public manifest `generatedAt 2027-01-02T09:31:16+00:00` without transfer history, Drive listing of `SLF AI RAG/current/data` without `transfer_market_summary.json`; protected collections unchanged per quiescent preflight. | R9 |

## Acceptance traceability

| Spec rule | Tasks | Evidence |
|---|---|---|
| R1 single FMX adapter | CO1, TE1 | `test-transfer-fmx-parsing.mjs`; RED on base |
| R2 FMX row contract | CO1 | FMX parsing suite (price 20200000, bids 0, name≠title) |
| R3 badge/sorting/reset | CO1, CO3 | browser tests: badge в `[data-col=name]`, sort/reset incl index 0, grid child counts, double-load |
| R4 alter oracle | CO2 | `test-alter-layer-parsing.mjs` (151.31/153.00/136.85/−14.46/154.74; 433/17.82%, 1294/44.93%) |
| R5 workspace | CO3 | browser tests: mount перед `.fmx-card--market`, идемпотентность |
| R6 scanner pagination/session/init | CO4 | `test-transfer-candidate-pagination.mjs` (83 страницы, dedupe, stop/resume); scanner storage test |
| R7 history retirement (client) | CO3, CO5, INT1 | bundle 87 модулей; api-status/boot suites; no history UI/requests |
| R8 server/exporter retirement | CO6 | VPS tests: invalid-collection, no file recreated, 401 unauth, exporter omission |
| R9 frozen purge | CO7, DL3 | purge tests; frozen preview manifest; apply + absence + Drive reconciliation evidence |
| R10 tests & RED | TE1, INT1, RV1 | RED assertions on base `1daadce`; GREEN on candidate; CI wiring |

## Definition of Done

- [x] TE1: санитизированные FMX-фикстуры; новые тесты красны на base `1daadce` (поведенческие assertions) и зелёны на кандидате.
- [x] CO1: single FMX adapter + `parseRow` по `[data-col]`; legacy table path удалён.
- [x] CO2: alter card parser по оракулу; персистентный alter-кэш удалён.
- [x] CO3: workspace переименован и смонтирован; compact-MKT растворён; zero cache; MKT-зависимости удалены без новых порогов.
- [x] CO4: scanner init v10 один раз; пагинация 1–50 из 4 106 → 83 страницы без ±1; сессии stop/resume; dedupe pinned ads.
- [x] CO5: core без `TRANSFER_HISTORY`/transfers mapping/segment; version-badge без forecast.
- [x] CO6: `transfer_history` retired exact-name на сервере; exporter без summary и без cache-fallback возврата.
- [x] CO7: purge tool — frozen preview, ровно 3 цели, no backup; тесты guards зелёны.
- [x] INT1: bundle-order/audit/budget/migration/CI/docs обновлены (87 модулей); `data/release-evidence.json` не тронут руками.
- [x] RV1: независимая проверка PASS; RED→GREEN и browser/VPS evidence зафиксированы.
- [x] DL1: PR→CI→merge→release на merged main SHA.
- [x] DL2: lane A deploy api → exporter-rag на merged SHA; probes зелёны.
- [x] DL3: frozen preview → authorized purge → export + Drive reconciliation; папки Drive не удалены; issue #525 закрыт только после DL3 evidence.
- [x] SDD set created (`specs/525-transfer-fmx-simplify/{spec,plan,tasks}.md`).
