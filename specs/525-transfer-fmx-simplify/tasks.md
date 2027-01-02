# Tasks — Transfer-analyzer fm2026 v2 adaptation + simplification (#525)

Issue: #525. Base: `1daadcefa3bf677e131e149dbeda024435696c46` (branch `feat/525-transfer-fmx`).
Architect: ARCH-525 APPROVE R2. All tasks unchecked until evidence is recorded.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| [ ] TE1 | Baseline oracles: sanitized FMX fixtures (market, mint history fragments, alter/player/TM, multi-page); RED on base `1daadce` in isolated baseline build (behavioral assertions, not harness exceptions); record failing assertions. Evidence: fixture files + RED run output. | R10 |
| [ ] CO1 | Market data: `transfer-table-locator.js` (single FMX adapter), `transfer-market-analyzer.js` (`parseRow(rowEl,index)` по `[data-col]`, badge/sort/reset на FMX-узлах), `transfer-money-parser.js` (прямой FMX extraction). Evidence: `tools/test-transfer-fmx-parsing.mjs` green. | R1, R2, R3 |
| [ ] CO2 | Alter: `slf-alter-layer.js` card parser по живому оракулу (151.31/153.00/136.85/−14.46/154.74; строки 433/17.82% и 1294/44.93%) + удаление персистентного alter-кэша (live-only). Evidence: расширенный `tools/test-alter-layer-parsing.mjs` green. | R4 |
| [ ] CO3 | UI/live-only removal: workspace rename → `transfer-workspace.js` + mount перед `.fmx-card--market`; compact-MKT dissolution (parallel live analysis в анализатор, concurrency 3, per-run Map, run guard); zero cache; MKT-зависимости вырезаны из marker/verdict/details/badge/taxonomy/groups/tooltip/tm-profile-guard без новых порогов. Evidence: browser tests (badges/verdict/details/tooltip, no history UI/requests). | R3, R5, R7 |
| [ ] CO4 | Scanner Top 20: v10 init один раз в базе (политики storage не инициализируют, старт после политик, reset чистит `rankingSourceRows`); FMX-проекция; пагинация mint-pager (1–50 из 4 106 → 83 страницы, zero-based internal / one-based URL, без ±1); сессии scan/enrich/resume, dedupe pinned ads по transfer key; scanner money patch удалён. Evidence: `tools/test-transfer-candidate-pagination.mjs` + scanner storage test green. | R6 |
| [ ] CO5 | Core integration: `config.js` (без `TRANSFER_HISTORY`), `api.js` (без transfers mapping), bootstrap, `ui-layer.js` (без transfers segment), `version-badge.js` (без forecast/legacy decoration). Evidence: `tools/test-api-status-analysis.mjs`, `tools/test-boot-continuation.mjs` green. | R7 |
| [ ] CO6 | VPS retirement: `vps/api/server.py` (exact-name retirement в `is_valid_collection`, удалены unique-keys/index/default-response), `vps/exporter-rag/slf_ai_export.py` (без коллекции/summary, `--collections transfer_history` отклоняется до cache fallback). Evidence: VPS tests (auth rejected/no file recreated, unauth 401, tactical+scanner unaffected). | R8 |
| [ ] CO7 | Purge tooling: `vps/ops/purge_transfer_history.py` + `PURGE_TRANSFER_HISTORY.md` + тесты (frozen preview, ровно 3 цели, no backup, symlink/path rejection, changed bytes, service/partial failures). Evidence: VPS purge tests green; preview dry-run output. | R9 |
| [ ] INT1 | Metadata/governance: bundle-order.json (87 модулей, rename workspace, dependencyAudit, hostCapabilities), reliability-budget expectedModules 87, audit review entries, fm2026-ui-migration data, CI workflows (`quality-integration.yml` + release validation), contracts/docs (`transfer-analyzer.md`, `slf-system-contract.md`). `data/release-evidence.json` руками не правится. Evidence: `check-bundle-order`, audit `--validate-review`, telemetry checks green. | R7, R10 |
| [ ] RV1 | Independent verification: peer review diff против spec/plan, RED→GREEN evidence, browser/VPS suites, `git diff --check`. Evidence: review pack + verification output. | all |
| [ ] DL1 | Integration: PR → CI → merge → release на merged main SHA. Evidence: green CI run + merge SHA. | all |
| [ ] DL2 | Lane A deploy: api, затем exporter-rag, на merged SHA; acceptance probes (retirement API, exporter omission). Evidence: deploy runs + probe output. | R8 |
| [ ] DL3 | Lane B purge: frozen preview → authorized purge (no backup, ровно 3 файла) → export wrapper + Drive reconciliation (sync-completion evidence; папки Drive не удаляются). Evidence: preview manifest/digest, apply log, absence checks, protected collections unchanged, health check. Issue #525 закрывается только после DL3 evidence. | R9 |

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

- [ ] TE1: санитизированные FMX-фикстуры; новые тесты красны на base `1daadce` (поведенческие assertions) и зелёны на кандидате.
- [ ] CO1: single FMX adapter + `parseRow` по `[data-col]`; legacy table path удалён.
- [ ] CO2: alter card parser по оракулу; персистентный alter-кэш удалён.
- [ ] CO3: workspace переименован и смонтирован; compact-MKT растворён; zero cache; MKT-зависимости удалены без новых порогов.
- [ ] CO4: scanner init v10 один раз; пагинация 1–50 из 4 106 → 83 страницы без ±1; сессии stop/resume; dedupe pinned ads.
- [ ] CO5: core без `TRANSFER_HISTORY`/transfers mapping/segment; version-badge без forecast.
- [ ] CO6: `transfer_history` retired exact-name на сервере; exporter без summary и без cache-fallback возврата.
- [ ] CO7: purge tool — frozen preview, ровно 3 цели, no backup; тесты guards зелёны.
- [ ] INT1: bundle-order/audit/budget/migration/CI/docs обновлены (87 модулей); `data/release-evidence.json` не тронут руками.
- [ ] RV1: независимая проверка PASS; RED→GREEN и browser/VPS evidence зафиксированы.
- [ ] DL1: PR→CI→merge→release на merged main SHA.
- [ ] DL2: lane A deploy api → exporter-rag на merged SHA; probes зелёны.
- [ ] DL3: frozen preview → authorized purge → export + Drive reconciliation; папки Drive не удалены; issue #525 закрыт только после DL3 evidence.
- [ ] SDD set created (`specs/525-transfer-fmx-simplify/{spec,plan,tasks}.md`).
