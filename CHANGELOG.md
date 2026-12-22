# Changelog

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

