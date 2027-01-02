# Spec — Transfer-analyzer: адаптация к fm2026 v2, упрощение, удаление истории и очистка архива (#525)

Issue: #525. Base: `1daadcefa3bf677e131e149dbeda024435696c46` (branch `feat/525-transfer-fmx`). Status: Active.
Contour: userscript (`src/**`, transfer-analyzer + scanner Top 20), VPS API/exporter
(`vps/api/**`, `vps/exporter-rag/**`), ops purge tool (`vps/ops/**`). No release artifact edit,
no hand-edit of `data/release-evidence.json` (pipeline regenerates it).

## Problem and decisions

Рынок fm2026 v2 перестал быть таблицей: строки — `div.fmx-row.fmx-tmarket` внутри
`.fmx-rows.fmx-market`, ячейки — `span[data-col=...]`, пагинация — `nav.mint.mint-pager`.
Текущий анализатор ищет `table.trans_market_offers` / `tr`/`td` и на живом рынке 4.4.405
не находит ни одной строки.

Доказательство поломки (live probe, base `1daadce`): анализ видимых строк завершается
сообщением «Игроки не найдены: структура строк рынка не распознана», бейджей анализа — 0.
Сортировка, бейджи, сканер кандидатов и alter-парсер привязаны к старой табличной разметке
и на fm2026 v2 не работают; история (`transfers.php?action=history`) тянет за собой
VPS-синхронизацию, baseline/MKT-метрики, прогноз покупок и кэши.

Решения владельца (2026-01-02):

1. **Top 20 сохранён как главный инструмент.** Сканер кандидатов не удаляется, а
   адаптируется к FMX и чинится (инициализация, пагинация, сессии).
2. **Модуль истории удалён.** История трансферов, её VPS-синхронизация, baseline и
   зависящие от неё метрики (MKT p75, прогноз покупок, мои ставки) выводятся из продукта.
3. **Очистка архива — БЕЗ бэкапа.** Пурж выполняется по замороженному превью с явным
   подтверждением необратимого удаления; резервная копия не создаётся.
4. **Папку Drive НЕ удалять.** Папка от 14.10 (`1k4iAN_2vyHVDdDrz7xDcrkKBz8_BdhsR`) — это
   живой корень экспорта `SLF AI RAG/current` (finding F1 архитектора): её удаление
   уничтожило бы все RAG-экспорты. Устаревший `transfer_market_summary.json` уходит из
   зеркала только через `rclone sync` после остановки экспортёра.
5. **Ядро — вариант A сохранён.** Один FMX-адаптер, без legacy-табличного пути:
   парсинг рынка, alter-карточки и сканера идёт только через FMX-контракт.

Архитектурные решения (ARCH-525, APPROVE R2; F1 закрыт исключением Drive из scope,
F2–F8 учтены в R1–R10 ниже):

6. **Exact-name retirement на сервере.** Имя коллекции `transfer_history` выводится из
   `is_valid_collection`, чтобы generic POST не мог пересоздать файл (F2).
7. **Compact-MKT растворён.** Параллельный live-анализ перенесён в анализатор;
   персистентные кэши удалены, verdict chip сохранён (F3).
8. **Scanner init один раз.** Схема v10 объявляется один раз в базе сканера; политики
   storage не инициализируют; старт — один раз после всех политик (F4).
9. **Нативная пагинация.** Диапазоны вида «1–50 из 4 106» → 83 страницы; URL one-based,
   внутренний индекс zero-based; без угадываний ±1 (F5).
10. **Alter-семантика по живому оракулу.** Текущий scout skill — 151.31, класс — 153.00,
    финал — 136.85, дельта −14.46, сезон 2025 — 154.74; текущий сезон — по явному признаку карточки, иначе по календарному году (actual/end year карточки равен текущему календарному году); новейший исторический сезон current никогда не становится (F6).
11. **Бейдж внутри заблокированной ячейки.** Бейдж живёт в `[data-col=name]` с
    ограниченной шириной; финализация ранга покрывает chip и details (F7).
12. **Release-evidence не правится руками** — его перегенерирует пайплайн (F8).

## Scope

- FMX-адаптер рынка: `transfer-table-locator.js`, `transfer-market-analyzer.js`,
  `transfer-money-parser.js` (single FMX path, legacy table parser удалён).
- Alter-парсер карточки fm2026 v2 (`slf-alter-layer.js`) + удаление персистентного кэша.
- Workspace: `transfer-history-visible-analysis-cleanup.js` → `transfer-workspace.js`,
  монтирование перед `.fmx-card--market`.
- Сканер Top 20: FMX-парсинг, пагинация, сессии, init-фикс v10.
- Удаление 10 модулей истории/прогноза/кэшей, переименование 1; бандл 97 → 87 модулей.
- Сервер/экспортёр: retirement коллекции `transfer_history`, удаление summary-артефакта.
- Purge tool: ровно 3 целевых файла, frozen preview, без бэкапа, без удаления папок Drive.

Out of scope: удаление каких-либо папок Drive (включая папку от 14.10); поддерево `archive/`
на Drive; ручная правка `data/release-evidence.json`; закрытие issue #525 на merge/deploy
(закрытие — только после пуржа данных и подтверждения зеркала); изменения скоринга/порогов
Top 4 и verdict-движка сверх удаления MKT-зависимостей.

## Requirements

- **R1 — Single FMX adapter.** `isPage()` — точный маршрут `/transfers.php` (рынок);
  `findTransferTable()` возвращает `.fmx-rows.fmx-market`; строки — прямые
  `:scope > .fmx-row.fmx-tmarket`. Legacy table scoring/header detection удалён;
  offers/requests (`.mint-table.off-reg__table` / `.mint-table.rq-table`) не монтируются.
- **R2 — FMX row contract.** `parseRow(rowEl, index)` читает только `[data-col]`:
  playerId/playerUrl из `[data-col=name] a[href*="player.php"]` (fallback — alter-ссылка
  в `[data-col=real]`), transferId кросс-чекается: `^tl-(\d+)$` строки авторитетен над
  `[data-col=actions] a.fmx-goto`, канонический `transferDetailUrl` строится из
  верифицированного id (не из сырого href); имя парсится из ячейки `[data-col=name]`
  независимо от наличия якоря (`.wide_format` → `.mobile_format` → текст якоря → текст
  ячейки без `.flags`/`img`; никогда `title` = клуб), позиции —
  `b` + `.extra_position`, возраст — текст `[data-col=age] span[title]`, talent/skill —
  `[data-col=talent]` / `[data-col=skill] .fmx-rating`, потенциал — числовой basename
  `img[src*="/potencial/"]` в `[data-col=pot]` или null, цена — числовой токен
  `[data-col=price] > span[title]` (`20.20M` → 20200000), номинал — только при
  положительном ratio+price и никогда loan/TM, ставки — `[data-col=bets] .fmx-bets__count`
  (ноль сохраняется), дата — `[data-col=date] .wide_format`, TM — `[data-col=tm] a.fmx-tmv`
  с валидацией хоста/пути; отображаемое TM-значение отлично от live-значения профиля.
  Original index захватывается один раз при первом парсинге и не перезаписывается
  при повторном парсинге после сортировки.
- **R3 — Badge, sorting, reset.** Один `.slf-transfer-analysis-badge` — `span`-хост внутри
  прямого `[data-col=name]`, вне ссылки игрока, без новой колонки грида и без расширения
  строки; потомки бейджа ограничены по ширине внутри ячейки имени (`max-width: 100%`,
  без расширения строки/колонки); tooltip-portal и экранированные details сохранены,
  `renderRankVerdictChip` восстановлен. Сортировка slot-preserving: участвующие FMX-строки
  переставляются только в свои существующие слоты среди прямых детей корня, а
  не участвующие дети (скрытые/нераспарсенные строки, не-строковые узлы) сохраняют
  позиции и не перемещаются (missing — последними, tie-break — original index);
  `slfOriginalIndex` присваивается
  один раз до первой сортировки и сортировкой не переопределяется; reset — по числовому
  индексу, включая 0. Метрики `slfMktBargain`/`slfMktOverpriced` и T-up сортировка удалены.
  Chip и details финализируются после параллельного прогона.
- **R4 — Alter card parser.** Карточный оракул живого alter: возраст 24, талант 2,
  текущий scout skill 151.31 (`.alt-scout .alt-scout__top .alt-scout__v`), взвешенный по
  сезонам 132.82, класс 153.00, финал 136.85 (`.alt-scout__sum--total b`), дельта −14.46,
  сезон 2025 — 154.74. Сезонные строки — `.mint-table.alt-st-t > .mint-row:not(.alt-sum)`:
  VIP-пара `2/152` (первое — сравнимая база таланта; `.alt-lvl` её не заменяет), игры
  `7/27`, минуты — числовая ячейка перед `.alt-pct` (колонка запасного игнорируется),
  минуты % — после `доля минут сезона:` в title `.alt-pct`. Агрегатная строка (`1727′`)
  исключается; ожидаемые строки — 433 мин / 17.82% и 1294 мин / 44.93%. Текущий сезон:
  явный current-маркер карточки, когда он присутствует; иначе сохраняется существующий
  календарный fallback — current считается сезон, чей actual/end year равен текущему
  календарному году; новейший исторический сезон (last active) current никогда не
  становится. Персистентный alter-кэш удалён
  (live-only).
- **R5 — Workspace.** `transfer-workspace.js` монтируется перед `.fmx-card--market` под
  `.content-ui__wrapper` (не внутри грида рынка); id workspace/status/style и двухколоночный
  responsive CSS сохранены; forecast CSS/ссылки, history-удаление методов и устаревшие
  price-input селекторы удалены. Toolbar+сканер вставляются в workspace детерминированно;
  адаптация идемпотентна при mount/render (observer, если нужен, — только на корень рынка
  и останавливается после монтирования).
- **R6 — Top 20 scanner: init + pagination + session.** Схема v10 storage объявляется один
  раз в базе сканера (legacy v1–v9 cleanup сохранён); политики storage не инициализируют;
  сканер стартует один раз после политик; reset очищает `rankingSourceRows`; свежие дефолты
  — до инициализированных итогов. Пагинация: `nav.mint.mint-pager`, `.mint-pages__info`
  («1–50 из 4 106» → pageCapacity = end−start+1 = 50, всего 83 страницы), валидные якоря,
  текущий индикатор; свежий запуск и init с не-первой страницы строят URL страницы 1
  из ТЕКУЩЕГО канонического market URL (никогда из устаревшего сохранённого
  `state.baseUrl`); запуск не с первой страницы фетчит каноническую страницу 1;
  resume — только после равенства нормализованных baseUrl (сохранённый vs текущий
  канонический), при несовпадении — отказ без продолжения; без пейджера —
  валидный одностраничный рынок; битая разметка — явный fail. URL: индекс 0 → без `page`,
  индекс 1 → `page=2`; фильтры/sort/orderby/ucs сохраняются, фрагменты отбрасываются;
  одна валидированная URL на логическую страницу, без ±1 и без тихой подмены. Число страниц
  заморожено на прогон. Сессия: `transfer_candidate_scan_index_tmp` /
  `transfer_candidate_scan_enriched_tmp`, фазы idle→scan→enrich→complete, checkpoint
  `nextPage` после успешного append; pinned ads дедупятся по transfer key (55 строк при
  диапазоне 50). Ключ проекции: `transfer:<id>`, иначе `player:<id>`; rowEl/HTML/params
  не сериализуются. Скоринг/пороги/tie-order/`slice(0,20)` четырёх рангов не меняются.
- **R7 — History retirement (client).** Удаляются 10 модулей: `transfer-history-vps-sync.js`,
  `transfer-history-vps-skip-synced.js`, `transfer-history-money-parser.js`,
  `transfer-market-baseline.js`, `purchase-forecast-full-date-policy.js`,
  `transfer-my-bids-rank.js`, `transfer-my-bids-cache-policy.js`,
  `transfer-market-ui-compact-mkt.js` (растворён: параллельный live-анализ с concurrency 3,
  per-run Map, run guard — в анализаторе), `transfer-analysis-cache.js`,
  `transfer-candidate-scanner-money-parser.js`. Переименовывается 1:
  `transfer-history-visible-analysis-cleanup.js` → `transfer-workspace.js`. Бандл: 97 → 87
  модулей. Из ядра уходят `CONFIG.COLLECTIONS.TRANSFER_HISTORY`, маппинг `transfers` в api и
  сегмент в ui-layer; MKT-зависимости вырезаны из marker/verdict/details/badge-модулей без
  новых порогов; TM transfer-history/academy (не SLF-история) сохранены. Кэши: ноль
  персистентности (alter и TM — только live), узкая чистка старых analysis-ключей, метаданные
  сканера не трогаются.
- **R8 — Server/exporter retirement.** `vps/api/server.py`: удалены
  `transfer_history_unique_keys`, ветка в `unique_keys_for_item`, `build_transfer_history_index`,
  default/index response; точное имя `transfer_history` выведено из `is_valid_collection`
  (invalid-collection response для GET/POST/enumeration; unauth — по-прежнему 401).
  `vps/exporter-rag/slf_ai_export.py`: удалены коллекция из `DEFAULT_COLLECTIONS`, константы,
  transfer-only helpers, read-order и compute/write/files entry summary; явный
  `--collections transfer_history` отклоняется fail-closed: ненулевой exit (2) с ошибкой
  в stderr, ДО любого fetch, чтения/записи кэша или записей `--out` (включая `--skip-api`,
  а также в комбинации с другими коллекциями), чтобы stale cache не вернул артефакт.
  Tactical и scanner temp коллекции не затронуты.
- **R9 — Frozen purge, no backup, no Drive deletion.** Purge tool
  (`vps/ops/purge_transfer_history.py` + `PURGE_TRANSFER_HISTORY.md` + тесты) удаляет ровно
  3 файла: `/opt/slf/slf-server/data/transfer_history.json`,
  `/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/cache/transfer_history.json`,
  `/var/www/html/slf_ai/data/transfer_market_summary.json`. Preview по умолчанию read-only:
  канонический путь, существование, байты, sha256, схема; count + детерминированный digest
  идентичности удаления; байты привязаны, кэш/summary — отдельно, включая подтверждённое
  отсутствие опциональных вторичных файлов; множество целей и no-backup disposition
  заморожены. Apply: только канонические prod-пути, root, не-symlink regular files, точная
  валидация tool/schema/target-set, свежий manifest digest, явный ack необратимого удаления,
  production-гейт до любой мутации: оба `DEPLOYED_GIT_COMMIT` маркера — валидные 40-hex,
  равные обязательному `--expected-deployed-commit`, и живая API retirement-проба
  (аутентифицированный GET `/api/transfer_history` → HTTP 400); test-override применим
  только к re-rooted/non-canonical целям; запрет конкурентного export/deploy, fail-closed
  service state, повторный immutable preflight (любое изменение, включая same-count bytes,
  отклоняется), удаление только трёх валидированных файлов, явная обработка partial failure,
  проверка отсутствия + неизменности защищённых коллекций, restart + health check на каждом
  пути после остановки сервиса, запуск export wrapper, post-export проверка: `manifest.json`
  и `data/analytics_summary.json` существуют и не содержат transfer history, Drive reconciliation.
  Транзакционного отката не обещается. Папки Drive не удаляются: `rclone sync`
  `gdrive:"SLF AI RAG/current"` уносит stale summary из зеркала; требуется фактическое
  подтверждение завершения sync; поддерево `archive/` не трогается.
- **R10 — Tests & RED.** Санитизированные FMX-фикстуры (рынок, mint-история фрагментами,
  alter/player/TM, мультистраничный рынок; без сырых дампов, скриптов, inline handlers,
  персонализированного контента и внешних ресурсов). Node vm-сьюты:
  `tools/test-transfer-fmx-parsing.mjs`, расширенный `tools/test-alter-layer-parsing.mjs`,
  `tools/test-transfer-candidate-pagination.mjs`, обновлённые scanner-storage/api-status/boot
  тесты. Browser-тесты на собранном userscript: видимый анализ, бейджи, verdict, details,
  tooltip, отсутствие history UI/запросов, hostile-input покрытие, доступность/ширина,
  мультистраничный сканер со stop/resume, intact native links, равные счётчики детей грида,
  sort/reset после повторного анализа, double-load без дублей контролов. VPS-тесты: retirement
  API, omission экспортёра, frozen purge guards, symlink/path rejection, changed bytes,
  service failures, partial failure, сохранность scanner-коллекций. Новые поведенческие тесты
  обязаны падать на base `1daadce` в изолированной baseline-сборке (не на missing-file/harness
  исключениях) и быть зелёными на кандидате; падающие assertions фиксируются.

## Acceptance scenarios (Gherkin)

```gherkin
Feature: Transfer-analyzer fm2026 v2 (#525)

  Scenario: FMX-строка рынка распознана по контракту data-col
    Given живой рынок fm2026 v2: .fmx-rows.fmx-market с 55 строками .fmx-row.fmx-tmarket
    And строка tl-<id> с ценой 20.20M, ставками 0 и именем в .wide_format
    When выполняется анализ видимых строк
    Then сообщение «структура строк рынка не распознана» не появляется
    And каждая видимая строка получает бейдж анализа внутри [data-col=name]
    And slfPrice == 20200000, slfBids == 0, имя не равно title (клубу)
    And имя взято из ячейки имени независимо от якоря, transfer id строки tl-<id> авторитетен над actions-ссылкой, transferDetailUrl построен из верифицированного id
    And original index захвачен один раз и не перезаписан повторным парсингом

  Scenario: Бейдж не ломает грид и переживает сортировку и reset
    Given проанализированные FMX-строки в исходном порядке
    When пользователь сортирует по скиллу и нажимает reset
    Then строки возвращаются в исходный порядок, включая строку с индексом 0
    And число детей грида не изменилось, native-ссылки игрока целы
    And не участвующие дети грида (скрытые/нераспарсенные строки, не-строковые узлы) сохранили позиции
    And потомки бейджа ограничены по ширине внутри ячейки имени
    And повторная загрузка не создаёт дублей контролов

  Scenario: Alter-карточка даёт точные числа оракула
    Given живая alter-карточка: возраст 24, талант 2
    When парсер читает карточку
    Then current scout skill == 151.31, class skill == 153.00
    And final skill == 136.85, delta == -14.46, сезон 2025 == 154.74
    And сезонные строки: 433 мин / 17.82% и 1294 мин / 44.93%, агрегат исключён
    And текущий сезон определён явным current-маркером карточки, когда он присутствует
    And без явного маркера current — сезон, чей actual/end year равен текущему календарному году
    And новейший исторический сезон карточки current не становится

  Scenario: Пагинация Top 20 по нативному диапазону
    Given пейджер «1–50 из 4 106» на рынке
    When сканер запускается не с первой страницы
    Then он фетчит каноническую страницу 1 и планирует 83 страницы по 50
    And URL страницы 2 — одна валидированная, без ±1-угадываний
    And pinned ads дедупятся по transfer key: 55 строк не дают дублей в индексе
    And свежий запуск и init с не-первой страницы строят страницу 1 из текущего канонического market URL, не из устаревшего state.baseUrl
    And resume продолжается только при равенстве нормализованных baseUrl, при несовпадении — отказ
    And stop/resume продолжает с checkpoint nextPage после успешного append

  Scenario: История выведена из продукта
    Given собранный userscript после изменений #525
    When открывается рынок и страница истории
    Then history UI, forecast и MKT-кнопки отсутствуют, history-запросов нет
    And бандл содержит 87 модулей, transfer-workspace.js вместо cleanup-модуля
    And CONFIG.COLLECTIONS.TRANSFER_HISTORY и transfers-сегмент отсутствуют

  Scenario: Сервер не пересоздаёт коллекцию transfer_history
    Given задеплоенный API после retirement
    When клиент делает GET/POST в коллекцию transfer_history
    Then возвращается invalid-collection response, файл не создаётся
    And неавторизованный запрос по-прежнему получает 401
    And tactical и scanner temp коллекции работают как раньше

  Scenario: Экспортёр отклоняет transfer_history fail-closed
    Given экспортёр с явным --collections transfer_history (в т.ч. с --skip-api или в комбинации с другими коллекциями)
    When запускается экспорт
    Then exit ненулевой (2) с ошибкой в stderr
    And ни fetch, ни чтение/запись кэша, ни записи --out не выполнялись

  Scenario: Замороженный пурж без бэкапа удаляет ровно три файла
    Given frozen preview: 3 канонических пути, sha256 и digest зафиксированы
    When оператор подтверждает apply с ack необратимого удаления
    Then удалены только три валидированных файла, бэкап не создан
    And любое изменение байтов после preview отклоняет apply
    And папки Drive не удалены: stale summary исчезает только через rclone sync
    And production apply до мутации требует оба валидных 40-hex DEPLOYED_GIT_COMMIT маркера, равные --expected-deployed-commit, и живую пробу GET /api/transfer_history → HTTP 400
    And защищённые коллекции неизменны, сервис перезапущен и здоров на каждом пути после остановки
    And post-export manifest.json и data/analytics_summary.json существуют и не содержат transfer history

  Scenario: Новые тесты красны на базе и зелёны на кандидате
    Given изолированная baseline-сборка base 1daadce
    When запускаются новые FMX/alter/pagination тесты
    Then они падают на поведенческих assertions, а не на harness-исключениях
    And на кандидате те же тесты зелёны
```

## Binding architecture

```text
transfers.php (fm2026 v2)
  -> transfer-table-locator: isPage / findTransferTable (.fmx-rows.fmx-market)
  -> transfer-market-analyzer.parseRow(rowEl, index) по [data-col]  (R1, R2)
  -> badge в [data-col=name] + сортировка FMX-узлов + reset        (R3)
  -> alter.php карточка -> slf-alter-layer (live-only, без кэша)   (R4)
  -> transfer-workspace перед .fmx-card--market                    (R5)
  -> Top 20 scanner: FMX-проекция + mint-pager пагинация + сессии  (R6)
  -> 10 модулей удалено, 1 переименован, бандл 87                  (R7)
  -> VPS API/exporter: transfer_history retired                    (R8)
  -> purge: frozen preview -> apply (3 файла, no backup) -> sync  (R9)
```
