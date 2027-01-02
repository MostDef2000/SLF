# Changelog

## 4.4.414

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- contracts/branches/transfer-analyzer.md
- data/audit/runtime-reachability-review-v1.json
- data/quality/fm2026-ui-migration-v1.json
- data/quality/reliability-budget-v1.json
- docs/architecture/slf-system-contract.md
- specs/525-transfer-fmx-simplify/plan.md
- specs/525-transfer-fmx-simplify/spec.md
- specs/525-transfer-fmx-simplify/tasks.md
- src/app/bootstrap.js
- src/app/bundle-order.json
- src/app/ui-layer.js
- src/app/version-badge.js
- src/core/api.js
- src/core/config.js
- src/modules/transfer-analyzer/purchase-forecast-full-date-policy.js
- src/modules/transfer-analyzer/slf-alter-layer.js
- src/modules/transfer-analyzer/tm-enrichment-cache.js
- src/modules/transfer-analyzer/transfer-analysis-cache.js
- src/modules/transfer-analyzer/transfer-badge-marker-taxonomy.js
- src/modules/transfer-analyzer/transfer-badge-renderer.js
- src/modules/transfer-analyzer/transfer-badge-tooltip-portal.js
- src/modules/transfer-analyzer/transfer-badge-verdict-groups.js
- src/modules/transfer-analyzer/transfer-candidate-four-ranking-policy.js
- src/modules/transfer-analyzer/transfer-candidate-full-market-policy.js
- src/modules/transfer-analyzer/transfer-candidate-pagination-policy.js
- src/modules/transfer-analyzer/transfer-candidate-scanner-money-parser.js
- src/modules/transfer-analyzer/transfer-candidate-scanner.js
- src/modules/transfer-analyzer/transfer-details-html-builder.js
- src/modules/transfer-analyzer/transfer-history-money-parser.js
- src/modules/transfer-analyzer/transfer-history-vps-skip-synced.js
- src/modules/transfer-analyzer/transfer-history-vps-sync.js
- src/modules/transfer-analyzer/transfer-marker-builder.js
- src/modules/transfer-analyzer/transfer-market-analyzer.js
- src/modules/transfer-analyzer/transfer-market-baseline.js
- src/modules/transfer-analyzer/transfer-market-ui-compact-mkt.js
- src/modules/transfer-analyzer/transfer-money-parser.js
- src/modules/transfer-analyzer/transfer-my-bids-cache-policy.js
- src/modules/transfer-analyzer/transfer-my-bids-rank.js
- src/modules/transfer-analyzer/transfer-table-locator.js
- src/modules/transfer-analyzer/transfer-table-sorter.js
- src/modules/transfer-analyzer/transfer-tm-profile-guard.js
- src/modules/transfer-analyzer/transfer-verdict-engine.js
- src/modules/transfer-analyzer/transfer-workspace.js
- tests/browser/fixtures/fm2026-transfer-alter.html
- tests/browser/fixtures/fm2026-transfer-history.html
- tests/browser/fixtures/fm2026-transfer-market-page2.html
- tests/browser/fixtures/fm2026-transfer-market-scanner-page2.html
- tests/browser/fixtures/fm2026-transfer-market-scanner.html
- tests/browser/fixtures/fm2026-transfer-market.html
- tests/browser/fixtures/fm2026-transfer-player.html
- tests/browser/test_fm2026_design_adapter.py
- tests/test-scanner-legacy-storage-purge.mjs
- tools/test-alter-layer-parsing.mjs
- tools/test-api-status-analysis.mjs
- tools/test-boot-continuation.mjs
- tools/test-transfer-candidate-pagination.mjs
- tools/test-transfer-fmx-parsing.mjs
- vps/api/server.py
- vps/api/test_server.py
- vps/exporter-rag/slf_ai_export.py
- vps/exporter-rag/test_slf_ai_export.py
- vps/ops/PURGE_TACTICAL_DATA.md
- vps/ops/PURGE_TRANSFER_HISTORY.md
- vps/ops/purge_transfer_history.py
- vps/ops/tests/test_purge_transfer_history.py

Approved base commit:
- 1daadcefa3bf677e131e149dbeda024435696c46

Approved commit:
- a4dad559f4621acd18228e1b4846dfd97aaf2151

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.413

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- specs/523-live-tactic-mismatch/plan.md
- specs/523-live-tactic-mismatch/spec.md
- specs/523-live-tactic-mismatch/tasks.md
- src/app/bundle-order.json
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/re-plan-engine.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/strategy-data-recommendations/tactic-mismatch-model.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tests/test-llm-match-refresh.mjs
- tools/test-tactic-mismatch.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py

Approved base commit:
- fff7a385a0be0ee126e8178a4f36715e40fff0c5

Approved commit:
- 1daadcefa3bf677e131e149dbeda024435696c46

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.412

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/518-wiki-refresh-attack-hints/plan.md
- specs/518-wiki-refresh-attack-hints/spec.md
- specs/518-wiki-refresh-attack-hints/tasks.md
- src/modules/strategy-data-recommendations/final-tactic-merge-layer.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-dave56-etalon-apply-contract.mjs
- tools/test-dave56-etalon-panel.mjs
- tools/test-final-tactic-merge.mjs

Approved base commit:
- c700ab19bbf4786744801af432ce761a0e588e3e

Approved commit:
- fff7a385a0be0ee126e8178a4f36715e40fff0c5

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.411

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/dave56-etalon-v1.json
- specs/518-wiki-refresh-attack-hints/plan.md
- specs/518-wiki-refresh-attack-hints/spec.md
- specs/518-wiki-refresh-attack-hints/tasks.md
- src/modules/strategy-data-recommendations/dave56-etalon-data.js
- src/modules/strategy-data-recommendations/dave56-etalon-layer.js
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/sync-dave56-etalon.mjs
- tools/test-dave56-etalon-data-sync.mjs
- tools/test-dave56-etalon-matcher.mjs
- tools/test-dave56-etalon-panel.mjs
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py
- vps/exporter-rag/dave56_supplement.json
- vps/exporter-rag/slf_ai_export.py
- vps/exporter-rag/test_slf_ai_export.py
- vps/exporter-rag/wiki_id_removal_authorization.json
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh

Approved base commit:
- da6a2f40b3b63b37ad2492999144663d2d7c97cf

Approved commit:
- c700ab19bbf4786744801af432ce761a0e588e3e

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.410

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/modules/manual-match-telemetry/manual-match-runtime.js
- tests/test-result-send-retry.mjs
- vps/api/server.py
- vps/api/test_server.py
- vps/api/test_server_contract.py

Approved base commit:
- cf36d7b7cf7e79f837354a2d4356541755315691

Approved commit:
- da6a2f40b3b63b37ad2492999144663d2d7c97cf

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.409

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/match-reading/match-state-parser.js
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- tests/test-llm-advisor-timeout.mjs
- tests/test-match-state-parser-live-clock.mjs
- tools/test-llm-second-opinion.mjs

Approved base commit:
- ab71c1772b8a7635b4d847a504c2f53d7efc974d

Approved commit:
- cf36d7b7cf7e79f837354a2d4356541755315691

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.408

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- data/tactics/tactical-lab-contract-v1.json
- specs/500-tactical-lab-season-readiness/plan.md
- specs/500-tactical-lab-season-readiness/spec.md
- specs/500-tactical-lab-season-readiness/tasks.md
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/test_exact_userscript.py
- tests/test-tactical-lab-p04-transition.mjs
- tests/test-tactical-lab-p05-transition.mjs
- tools/test-tactical-decision-linkage.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/exporter-rag/slf_tactical_lab_v1.py
- vps/exporter-rag/test_slf_tactical_lab_v1.py
- vps/ops/PURGE_INVALID_MATCH_RESULTS.md
- vps/ops/PURGE_UNKNOWN_TACTICS.md
- vps/ops/cleanup_guard.py
- vps/ops/purge_invalid_match_results.py
- vps/ops/purge_unknown_tactics.py
- vps/ops/quarantine_duplicate_results.py
- vps/ops/test_quarantine_duplicate_results.py
- vps/ops/tests/test_cleanup_guards.py

Approved base commit:
- a3625a65457acc930d0f00a48bf59cced053a626

Approved commit:
- ab71c1772b8a7635b4d847a504c2f53d7efc974d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.407

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tests/browser/test_exact_userscript.py
- tools/test-477-canon-situation-presets.mjs
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py

Approved base commit:
- c50c51050a6cd2de90e0d9f40c2a988722681e19

Approved commit:
- a3625a65457acc930d0f00a48bf59cced053a626

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.406

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- data/quality/reliability-budget-v1.json
- specs/507-champ-form-column/plan.md
- specs/507-champ-form-column/spec.md
- specs/507-champ-form-column/tasks.md
- src/app/bundle-order.json
- src/modules/team-management/champ-table-form-column.js
- tests/browser/fixtures/fm2026-champ-view.html
- tests/browser/test_champ_table_form_column.py
- tools/test-champ-table-form-column.mjs

Approved base commit:
- a34e797a56dfca5493103fb91cd0dd8a8ccdb241

Approved commit:
- c50c51050a6cd2de90e0d9f40c2a988722681e19

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.405

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- data/quality/reliability-budget-v1.json
- specs/507-champ-form-column/plan.md
- specs/507-champ-form-column/spec.md
- specs/507-champ-form-column/tasks.md
- src/app/bundle-order.json
- src/modules/team-management/champ-table-form-column.js
- tests/browser/fixtures/fm2026-champ-view.html
- tests/browser/test_champ_table_form_column.py
- tools/test-champ-table-form-column.mjs

Approved base commit:
- f028538fce26e8d919943b52df50a97a84331404

Approved commit:
- a34e797a56dfca5493103fb91cd0dd8a8ccdb241

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.404

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- docs/decision_records/DR-009-private-vps-api-bearer-credential.md

Approved base commit:
- e94298614cb5104e2d12510538ceccce410c0c23

Approved commit:
- f028538fce26e8d919943b52df50a97a84331404

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

