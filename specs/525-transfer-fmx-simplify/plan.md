# Plan — Transfer-analyzer fm2026 v2 adaptation + simplification (#525)

Issue: #525. Base: `1daadcefa3bf677e131e149dbeda024435696c46` (branch `feat/525-transfer-fmx`).
Contours: userscript (`src/**`), VPS API/exporter (`vps/api/**`, `vps/exporter-rag/**`),
ops purge (`vps/ops/**`), metadata/governance (`src/app/bundle-order.json`, audit/budget data,
CI workflows, contracts/docs). Architect: ARCH-525 APPROVE R2 (F1–F8).

## 1. Decisions

- **D1 — Single FMX adapter, no legacy table path.** `transfer-table-locator.js`:
  table scoring/header detection заменены на `isPage()` (точный `/transfers.php`),
  `findTransferTable(doc)` → `.fmx-rows.fmx-market`, `marketRowElements(root)` — прямые
  `:scope > .fmx-row.fmx-tmarket`, `parseVisibleRows()` пропускает только подлинно скрытые
  строки (не column-hidden ячейки). Общий FMX identity extraction для player/alter/transfer
  ссылок. FMX market root обязателен до монтирования (offers/requests — `.mint-table.*`).
- **D2 — FMX row field mapping.** `parseRow(rowEl, index)` в `transfer-market-analyzer.js`
  (таблица — spec R2): playerId из URL `[data-col=name] a[href*="player.php"]` (fallback
  `[data-col=real] a[href*="alter.php"]`), transferId `^tl-(\d+)$` + `[data-col=actions]
  a.fmx-goto` с кросс-проверкой (row `tl-<id>` авторитетен над actions-ссылкой;
  канонический `transferDetailUrl` — из верифицированного id, не из сырого href),
  имя парсится из ячейки `[data-col=name]` независимо от якоря
  (`.wide_format`→`.mobile_format`→текст якоря→текст ячейки без `.flags`/`img`; никогда title),
  original index захватывается один раз и не перезаписывается при повторном парсинге,
  позиции `b`+`.extra_position`, возраст — текст `[data-col=age] span[title]`, talent/skill —
  `[data-col=talent]`/`[data-col=skill] .fmx-rating`, потенциал — числовой basename
  `/potencial/` или null, цена — `[data-col=price] > span[title]` (`20.20M`→20200000),
  номинал только при положительном ratio+price (никогда loan/TM), ставки —
  `[data-col=bets] .fmx-bets__count` (ноль сохраняется), дата — `[data-col=date] .wide_format`,
  TM — `[data-col=tm] a.fmx-tmv` + `.fmx-tmv__num`/title с валидацией хоста/пути.
  `textContent` для detached docs. `transfer-money-parser.js`: parseMoney/formatSlfMoneyShort/
  parseNominalRatio сохранены, legacy price-cell inference заменена прямым FMX extraction;
  тот же парсер переиспользуется сканером (scanner money patch удаляется). TM resolver
  сохранён (`player.php` anchor работает).
- **D3 — Badge/sorting/reset on FMX rows.** Бейдж — `span`-хост внутри прямого
  `[data-col=name]` вне ссылки игрока; CSS обёртки имени — только для проанализированных
  строк, бейдж — своя flex-линия, ширина ограничена (без max-content расширения), без новой
  колонки грида/обёртки строки/переноса actions; потомки бейджа width-bounded внутри
  ячейки имени (`max-width: 100%`); scoped CSS против portal `!important`.
  Tooltip portal + escaped details сохранены; `renderRankVerdictChip(verdict)` восстановлен.
  Сортировщик и rank-запросы badge-renderer переведены на общее перечисление FMX-строк:
  slot-preserving reorder — участвующие строки переставляются только в свои слоты среди
  прямых детей корня, не участвующие дети (скрытые/нераспарсенные строки, не-строковые
  узлы) сохраняют позиции и не перемещаются; missing последними, tie-break original index;
  `slfOriginalIndex` один раз до первой сортировки; reset по числовому индексу включая 0.
  `slfMktBargain`/`slfMktOverpriced` и T-up метрика удалены. Chip И details финализируются
  после параллельного прогона.
- **D4 — Workspace mount.** `transfer-history-visible-analysis-cleanup.js` →
  `transfer-workspace.js`: id workspace/status/style и двухколоночный responsive CSS,
  candidate tabs/toolbar decoration, status grouping/wrapping сохранены; forecast CSS/ссылки,
  history method deletion, obsolete price-input selectors удалены. Монтирование — перед
  `.fmx-card--market` под `.content-ui__wrapper`, не внутри грида рынка. Toolbar+сканер —
  детерминированно в workspace; идемпотентная адаптация на mount/scanner render предпочтительнее
  безусловного whole-body observer (если observer нужен — scope на корень рынка, стоп после mount).
  `version-badge.js`: убраны forecast styling, legacy table decoration, forecast mount;
  сохранены panel decoration + `data-slf-mount="fm2026-transfer-content"`; bootstrap entry —
  `TransferMarketAnalyzer.start()`.
- **D5 — Alter card parser oracle.** Замена regex/table traversal карточным извлечением
  (spec R4): current `.alt-scout .alt-scout__top .alt-scout__v` (fallback `.alt-meta` scout-skill
  title, затем labelled text), final `.alt-scout__sum--total b`, возраст/талант — labelled
  `.alt-meta > span` + вложенный `b`, сезонный агрегат — `.alt-scout__sum:not(--total) b`,
  класс — labelled `.alt-sk__s`+`.alt-sk__v`, seasonSkills — `.alt-car .alt-sh .mint-card__title`
  с положительным чипом `в скилле <number>` (исключены `не в скилле`, base-only bars, missing-data).
  Сезонные диапазоны: 2025, 2023/24 (end year 2024), полногодовые. Строки сезона —
  `.mint-table.alt-st-t > .mint-row:not(.alt-sum)`: VIP-пара `2/152` из `.alt-lg .alt-ts`
  (`.alt-lvl` не заменяет), игры `.alt-g` (`7/27`), старты — следующая числовая ячейка, минуты —
  числовая перед `.alt-pct` (skip substitute), минуты % — после `доля минут сезона:` в title
  `.alt-pct` (fallback отображаемый %, не объяснение 50%). Агрегат `1727′` исключён.
  Ожидаемо: 433 мин / 17.82% и 1294 мин / 44.93%. Текущий сезон: явный current-маркер,
  когда присутствует; иначе календарный fallback (actual/end year == текущий календарный
  год); новейший исторический сезон current никогда не становится; missing VIP —
  минуты практики есть, league compare неизвестен. Transport, `parse()` контракт,
  `buildAnalysis`, `pickBestRow`, пороги сохранены; персистентный alter-кэш удалён (live-only).
- **D6 — Top 20 pagination rules.** `nav.mint.mint-pager`, `.mint-pages__info`
  («1–50 из 4 106» → pageCapacity = end−start+1 = 50, не число DOM-строк; 83 страницы),
  валидные якоря, текущий индикатор, terminal link подтверждает конец. Свежий запуск и
  init с не-первой страницы строят URL страницы 1 из ТЕКУЩЕГО канонического market URL
  (никогда из устаревшего сохранённого `state.baseUrl`); resume — только после равенства
  нормализованных baseUrl, несовпадение отказывает; запуск не с первой
  страницы фетчит каноническую страницу 1; нет пейджера — валидный одностраничный рынок;
  malformed — явный fail. Внутренний индекс zero-based; URL: 0 → канонический без `page`,
  1 → `page=2`; фильтры/sort/orderby/ucs сохраняются, фрагменты отбрасываются. Ноль ±1
  угадываний: одна валидированная URL на логическую страницу; валидация market root /
  ожидаемой страницы / непустоты / сигнатуры; без тихой подмены. Число страниц заморожено
  на прогон; resume-валидация толерантна к колебаниям числа игроков.
- **D7 — Scanner v10 init fix + session semantics.** Схема v10 storage объявляется один раз
  в базе сканера; legacy v1–v9 cleanup сохранён; policy-level storage init/overwrites удалены;
  сканер стартует один раз после всех политик (bootstrap); reset очищает `rankingSourceRows`;
  свежие дефолты — до инициализированных итогов. Сохранены: errorText, collection wrappers,
  browserFetch/fetchDocumentUrl, общие identity helpers, bounded detail fallback с
  `.trv__player-name`. Header/parsePage заменены общим FMX-парсингом + сериализуемой проекцией
  сканера (key, transferId, transferDetailUrl, playerId, playerUrl, page, pageUrl,
  originalIndex, name, positions, club, age, talent, potentialLevel, potentialText, scoutSkill,
  price, bids, endDateText, tmUrl, tmDisplayedValueEur, flags, preScore); ключ `transfer:<id>`
  иначе `player:<id>`; rowEl/HTML/params не сериализуются. Сессия: `transfer_candidate_scan_index_tmp`,
  `transfer_candidate_scan_enriched_tmp`; фазы idle→scan→enrich→complete; checkpoint `nextPage`
  после успешного append; resume реконструирует сигнатуры/ключи из индекса; не продвигаться на
  wrong/empty/replayed странице; pinned ads дедупятся по transfer key (55 строк при диапазоне 50).
  Enrichment: full-market, per-row VPS append, skip-successful, stop, failed-row retry сохранены;
  missing/malformed index или failed enrichment не помечают complete и не чистят прогресс; при
  успехе результаты остаются в памяти, обе temp-коллекции очищаются. Четыре ранга: legacy
  name/flag parsePage wrapper удалён, флаги — из `.flags` в той же name-ячейке (native class
  tokens) или опущены; скоринг/пороги/tie-order/`slice(0,20)` сохранены. Scanner money patch
  (`transfer-candidate-scanner-money-parser.js`) удалён, консолидация на FMX money parser.
- **D8 — Removal matrix (10 deleted, 1 renamed, 97→87).** Удаляются:
  `transfer-history-vps-sync.js`, `transfer-history-vps-skip-synced.js`,
  `transfer-history-money-parser.js`, `transfer-market-baseline.js`,
  `purchase-forecast-full-date-policy.js`, `transfer-my-bids-rank.js`,
  `transfer-my-bids-cache-policy.js`, `transfer-market-ui-compact-mkt.js` (растворён),
  `transfer-analysis-cache.js`, `transfer-candidate-scanner-money-parser.js`.
  Переименовывается: `transfer-history-visible-analysis-cleanup.js` → `transfer-workspace.js`.
  Выжившие правки: analyzer — без baseline/cache state, history/baseline loading, history toolbar
  branch, T-up/MKT кнопок и хендлеров, cached rendering, serial analysis; сохранены 4 сортировки,
  reset, legacy analysis-cache clear, live status; compact-MKT параллельный live-анализ
  (concurrency 3, per-run Map, independent settle, run guard, disabled button + finally; parser
  exception восстанавливает кнопку; failed rows — terminal error) перенесён в анализатор.
  Zero cache: alter persistence удалена; tm-enrichment-cache — минимальный non-persistent
  интерфейс; узкое удаление старых analysis ключей (никогда scanner metadata).
  `transfer-tm-profile-guard.js`: profile/value/trend + strict TM selectors сохранены,
  snapshot/forecast helpers + compatibility bridge удалены. `transfer-marker-builder.js`: market
  marker invocation/method (MKT) удалён; TM transfer-history/academy сохранены.
  `transfer-verdict-engine.js`: market зависимости упрощены без новых порогов; hard stops/
  readiness/other markers сохранены. `transfer-details-html-builder.js`: market score category +
  p75/ratio rendering удалены; actual price, valid nominal, skill/activity, non-MKT reasons
  сохранены. `transfer-badge-renderer.js`: cell/history handling заменён; MKT метрики + obsolete
  cleanup удалены; loading/error + portal binding сохранены. Taxonomy: market classification/
  placeholder удалены. Verdict groups: упрощены, verdict + compact core markers сохранены,
  ratio-derived reasons удалены. Tooltip portal: MKT CSS/branch удалён, MIN chip presentation
  сохранена. Scanner base: redundant legacy table/page методы, old fetch/price-filter,
  overridden impls, superseded rank/render удалены. Core/app: `CONFIG.COLLECTIONS.TRANSFER_HISTORY`
  (config.js), api.js transfers mapping, ui-layer.js transfers segment удалены; version-badge +
  bootstrap обновлены. Metadata: bundle-order.json (files, dependencyAudit, hostCapabilities,
  expectedModuleCount 87), reliability-budget expectedModules 87, audit review entries (rename
  workspace, refresh evidence), fm2026-ui-migration data (без forecast/history claims; sink review
  updates). `data/release-evidence.json` руками НЕ правится. Contracts/docs:
  `contracts/branches/transfer-analyzer.md`, `docs/architecture/slf-system-contract.md`;
  `vps/ops/PURGE_TACTICAL_DATA.md` — safety intent без изменений.
- **D9 — Server retirement.** `vps/api/server.py`: удалены `transfer_history_unique_keys`,
  ветка в `unique_keys_for_item`, `build_transfer_history_index`, default/index response;
  точное имя `transfer_history` выведено из `is_valid_collection` через существующий
  invalid-collection response (GET/POST/enumeration). Тесты: auth history GET/index/append/replace
  отклонены, файл не пересоздаётся; unauth — 401; tactical + scanner temp коллекции не затронуты.
- **D10 — Exporter removal.** `vps/exporter-rag/slf_ai_export.py`: удалены `transfer_history` из
  `DEFAULT_COLLECTIONS`, transfer константы, transfer-only helpers, read-order, compute/write/files
  entry summary. Общие helpers сохранены. Явный `--collections transfer_history` отклоняется
  fail-closed: exit 2 + stderr, ДО fetch/cache read/write и записей `--out` (также `--skip-api`
  и в комбинации с другими коллекциями) — stale cache не может вернуть артефакт.
- **D11 — Purge tool design (3 exact targets, frozen preview, no backup).** Новый
  `vps/ops/purge_transfer_history.py` + `PURGE_TRANSFER_HISTORY.md` + тесты; паттерн —
  `cleanup_guard.py` frozen preview + `purge_invalid_match_results.py` no-backup. Цели (ровно 3):
  `/opt/slf/slf-server/data/transfer_history.json`,
  `/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/cache/transfer_history.json`,
  `/var/www/html/slf_ai/data/transfer_market_summary.json`. Preview default read-only: canonical
  path, existence, bytes, sha256, schema; count + deterministic removal identity digest; parsed
  bytes привязаны; cache/summary — отдельно, включая подтверждённое отсутствие опциональных
  вторичных файлов; target set + no-backup disposition заморожены. Apply: canonical prod paths,
  root only, non-symlink regular files, exact tool/schema/target-set validation, confirmed fresh
  manifest digest, explicit permanent-deletion ack; production gate before any mutation: both
  `DEPLOYED_GIT_COMMIT` markers valid 40-hex equal to mandatory `--expected-deployed-commit`,
  plus live API retirement probe (authenticated GET `/api/transfer_history` → HTTP 400);
  test overrides only for re-rooted/non-canonical targets; prevent concurrent
  export/deploy; service state fail-closed; stop API if active; rerun immutable preflight; reject
  any change incl same-count bytes; delete only the three validated files; partial failure —
  explicitly; verify absence + protected collections unchanged; restart + health on every path
  after a stop; run export wrapper; post-export verify `manifest.json` + `data/analytics_summary.json`
  exist and exclude transfer history + Drive reconciliation;
  failure = incomplete recovery. No transactional rollback claim. Drive: папки не удаляются;
  `run_daily_export.sh` уже делает `rclone sync gdrive:"SLF AI RAG/current"` по
  `slf_drive_filter.txt` (+ `/data/**`) → stale summary исчезает из зеркала; требуется фактическое
  подтверждение sync-completion (wrapper трактует missing rclone как warning). `archive/` не трогается.

## 2. Invariants

- **No legacy table path:** ни одного fallback на `table.trans_market_offers`/`tr`/`td` в рынке,
  сканере и alter; offers/requests поверхности не монтируются как рынок.
- **Native DOM intact:** бейдж не добавляет колонку грида и не оборачивает строку; native links
  целы; счётчики детей грида равны до/после анализа.
- **Zero persistent cache:** alter/TM/analysis кэши не персистятся; scanner metadata не чистится
  узкой чисткой старых ключей.
- **Scoring unchanged:** пороги, tie-order и `slice(0,20)` Top 4 и verdict-предикаты не меняются
  сверх удаления MKT-зависимостей; новых порогов не вводится.
- **Exact-name retirement:** generic POST не может пересоздать `transfer_history`; exporter не
  может вернуть summary из stale cache.
- **Purge safety:** ровно 3 канонических файла, frozen digest, no backup, no Drive folder deletion;
  любое изменение после preview отклоняет apply; protected collections неизменны.

## 3. Contours (files)

CO1 market data: `transfer-table-locator.js`, `transfer-market-analyzer.js`,
`transfer-money-parser.js`. CO2 alter: `slf-alter-layer.js` + cache removal. CO3 UI/live-only
removal: analyzer UI-ветки, badge/details/marker/verdict/tooltip/taxonomy/groups, tm-profile-guard,
compact-MKT dissolution. CO4 scanner: scanner base + pagination/full-market/four-ranking policies.
CO5 core integration: `config.js`, `api.js`, bootstrap, `ui-layer.js`, `version-badge.js`.
CO6 VPS retirement: `vps/api/server.py`, `vps/exporter-rag/slf_ai_export.py`. CO7 purge tooling:
`vps/ops/purge_transfer_history.py` + doc + tests. INT1 metadata/governance: bundle-order, audit,
budget, migration data, CI workflows, contracts/docs. TE1: тесты и RED. RV1: независимая проверка.
DL1→DL3: доставка (см. §5). No concurrent ownership of analyzer/bootstrap/bundle manifest/workflows.

## 4. Test design

- **Sanitized FMX fixtures:** рынок + mint history фрагменты + alter/player/TM/мультистраничные
  фикстуры, реконструированные из дампов; сырые дампы не коммитятся (strip scripts/inline
  handlers/personalized content/incidental params/external resources).
- **Browser:** переписанные сценарии `test_fm2026_design_adapter.py` (без history/forecast;
  visible analysis, badges, verdict, details, tooltip, no history UI/requests; hostile-input на
  именах рынка/TM тексте/candidate labels/URL; accessibility/width; multi-page scanner + stop/resume).
  Тестируется собранный userscript; native links intact, grid child counts equal, sort/reset после
  reanalysis, double-load без дублей; `test_exact_userscript` off-route тест сохранён.
- **Node vm suites:** новый `tools/test-transfer-fmx-parsing.mjs`; расширенный
  `tools/test-alter-layer-parsing.mjs`; новый `tools/test-transfer-candidate-pagination.mjs`;
  обновлённые `tests/test-scanner-legacy-storage-purge.mjs`,
  `tools/test-api-status-analysis.mjs` (без config mapping/positive count, без transfers key,
  negative raw fetch сохранён), `tools/test-boot-continuation.mjs` (scanner stub, если bootstrap
  его стартует).
- **VPS tests:** API retirement; exporter omission; frozen purge guards; symlink/path rejection;
  changed bytes; service failures; partial failure; scanner collections preserved.
- **CI:** новые сьюты подключены в `quality-integration.yml` + release validation list; metadata
  checks сохранены (`check-bundle-order`, audit `--validate-review`, telemetry properties
  expectedModules).
- **RED requirement:** новые поведенческие тесты падают на base `1daadce` в изолированной
  baseline-сборке (не missing-file/harness exceptions); падающие assertions зафиксированы; затем
  зелёны на кандидате.

## 5. Delivery order

- **DL1 — Integration:** PR → CI → merge → release (lane A по умолчанию на merged main SHA).
- **DL2 — Lane A deploy:** сначала api, затем exporter-rag, на merged SHA; acceptance probes.
- **DL3 — Lane B purge:** frozen preview → authorized purge (no backup) → export + Drive
  reconciliation (sync-completion evidence). Issue #525 не закрывается на DL1/DL2 — только после
  DL3 evidence.

## 6. Risks

- FMX-разметка может дрейфовать дальше: `[data-col]` — стабильная идентичность (fmx_cols скрывает
  и переупорядочивает колонки), парсер не должен зависеть от видимости/порядка колонок.
- Pinned ads (55 строк при диапазоне 50) и колебания total между страницами: freeze count на
  прогон + dedupe по transfer key; resume толерантен к колебаниям.
- Удаление кэшей меняет поведение повторных анализов (live-only): приемлемо по решению владельца,
  но тесты не должны полагаться на персистентность.
- Purge без бэкапа необратим: frozen preview + digest + ack — единственная защита; partial failure
  = incomplete recovery, без обещания отката.
- Drive sync: wrapper трактует missing rclone как warning — DL3 требует фактического
  sync-completion evidence, а не только запуска wrapper.
- `data/release-evidence.json` не правится руками: расхождение до релизного пайплайна — ожидаемо.

## 7. Correct-course impact

Откат контура CO1–CO5 — возврат к табличному парсеру на base (поведение fm2026 v2 при этом
известно сломанным). Откат CO6 — возврат коллекции в whitelist/exporter до DL3. После DL3
purge необратим (no backup): точка невозврата — authorized apply; до неё frozen preview
позволяет остановиться без изменений.
