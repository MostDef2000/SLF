# Changelog

## 4.4.400

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/active-preset-inventory-v3.json
- docs/audit/preset-vector-revision-2026-11.md
- specs/491-advisor-role-policy/plan.md
- specs/491-advisor-role-policy/spec.md
- specs/491-advisor-role-policy/tasks.md
- src/app/bundle-order.json
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tests/test-tactics-2026-semantics.mjs
- tools/test-llm-second-opinion.mjs
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- dd576250e9fe2891b7c0230c24ada72779c13d02

Approved commit:
- 7586e7f3092f0c7f612f5eb15fdda6161a46003e

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.399

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/441-llm-advisor-feedback-loop/plan.md
- specs/441-llm-advisor-feedback-loop/spec.md
- specs/441-llm-advisor-feedback-loop/tasks.md
- src/modules/match-reading/match-stats-parser.js
- tests/browser/test_llm_match_refresh.py
- tests/test-llm-match-refresh.mjs

Approved base commit:
- d2f0cc02ba4e840170f9804f60241735e19705d0

Approved commit:
- dd576250e9fe2891b7c0230c24ada72779c13d02

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.398

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .specify/templates/overrides/plan-template.md
- .specify/templates/overrides/spec-template.md
- .specify/templates/overrides/tasks-template.md
- specs/441-llm-advisor-feedback-loop/plan.md
- specs/441-llm-advisor-feedback-loop/spec.md
- specs/441-llm-advisor-feedback-loop/tasks.md
- src/modules/match-reading/match-stats-parser.js
- tests/browser/test_llm_match_refresh.py
- tests/test-llm-match-refresh.mjs

Approved base commit:
- 443f6729ca769458c2860f5bda684cc09b0886df

Approved commit:
- d2f0cc02ba4e840170f9804f60241735e19705d0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.397

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/manual-state-integrity.js
- tests/browser/test_exact_userscript.py
- tools/test-tactic-telemetry-envelope.mjs

Approved base commit:
- b30b37b68218c551077e6af78d3a2a6c86a004c6

Approved commit:
- 443f6729ca769458c2860f5bda684cc09b0886df

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.396

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/441-llm-advisor-feedback-loop/plan.md
- specs/441-llm-advisor-feedback-loop/spec.md
- specs/441-llm-advisor-feedback-loop/tasks.md
- src/app/bundle-order.json
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/match-reading/match-state-parser.js
- src/modules/match-reading/match-stats-parser.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tests/browser/test_exact_userscript.py
- tests/browser/test_llm_match_refresh.py
- tests/test-llm-match-refresh.mjs
- tools/test-llm-second-opinion.mjs

Approved base commit:
- 4c7f0c986904f259feb400edb8d82b96ed4cfd9c

Approved commit:
- b30b37b68218c551077e6af78d3a2a6c86a004c6

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.395

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- specs/weekly-form-training/plan.md
- specs/weekly-form-training/spec.md
- specs/weekly-form-training/tasks.md
- src/app/bootstrap.js
- src/app/bundle-order.json
- src/modules/team-management/team4-form-saved-choice-notice.js
- src/modules/team-management/weekly-form-training.js
- tests/browser/fixtures/weekly-form-form-empty.html
- tests/browser/fixtures/weekly-form-form-saved.html
- tests/browser/fixtures/weekly-form-playerstats.html
- tests/browser/fixtures/weekly-form-team4-club.html
- tests/browser/fixtures/weekly-form-team4-home.html
- tests/browser/fixtures/weekly-form-train-eligible.html
- tests/browser/fixtures/weekly-form-train-ineligible.html
- tests/browser/fixtures/weekly-form-train-unknown-base.html
- tests/browser/test_exact_userscript.py
- tests/test-weekly-form-training.mjs
- tools/test-boot-continuation.mjs

Approved base commit:
- 430559ab479b0b1c23caa430dcb93b2cd38d2eaa

Approved commit:
- 4c7f0c986904f259feb400edb8d82b96ed4cfd9c

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.394

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/479-parse-confirmation-visible/plan.md
- specs/479-parse-confirmation-visible/spec.md
- specs/479-parse-confirmation-visible/tasks.md
- src/app/ui-layer.js
- tests/browser/test_exact_userscript.py

Approved base commit:
- 1ff8489a3d8c057a885f30e2660330009b412e78

Approved commit:
- 430559ab479b0b1c23caa430dcb93b2cd38d2eaa

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.393

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/tactics/active-preset-inventory-v3.json
- specs/477-canon-situation-presets/canon-source.md
- specs/477-canon-situation-presets/plan.md
- specs/477-canon-situation-presets/spec.md
- specs/477-canon-situation-presets/tasks.md
- src/modules/strategy-data-recommendations/dave56-etalon-data.js
- src/modules/strategy-data-recommendations/dave56-etalon-layer.js
- src/modules/strategy-data-recommendations/final-tactic-merge-layer.js
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/active-preset-registry.js
- tests/browser/artifacts/fm2026-compact-recommendation.png
- tests/browser/artifacts/fm2026-compact-recommendation.zip
- tests/browser/artifacts/owned-live.png
- tests/browser/artifacts/owned-live.zip
- tests/browser/test_exact_userscript.py
- tools/test-477-canon-situation-presets.mjs
- tools/test-dave56-etalon-apply-contract.mjs
- tools/test-dave56-etalon-matcher.mjs
- tools/test-dave56-etalon-panel.mjs
- tools/test-final-tactic-merge.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py

Approved base commit:
- 78bda2bf54eb59157f78c7bdfa4632cab9cb1323

Approved commit:
- 1ff8489a3d8c057a885f30e2660330009b412e78

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.392

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/475-train-apply-selected-new-design/plan.md
- specs/475-train-apply-selected-new-design/spec.md
- specs/475-train-apply-selected-new-design/tasks.md
- src/modules/team-management/training-reference-guide.js
- tests/browser/fixtures/fm2026-training.html
- tests/browser/test_fm2026_design_adapter.py
- vps/api/advisor.py
- vps/api/test_advisor.py
- vps/exporter-rag/forum_official_claims.json
- vps/exporter-rag/test_slf_rag_build.py

Approved base commit:
- 7e6abce84828d458ba9fd6dcd58cfee7158d78d3

Approved commit:
- 78bda2bf54eb59157f78c7bdfa4632cab9cb1323

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.391

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- specs/434-llm-tactical-advisor/spec.md
- src/core/api.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py

Approved base commit:
- f9de0b7bd4846618b1ef68045d196618858760f4

Approved commit:
- 7e6abce84828d458ba9fd6dcd58cfee7158d78d3

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.390

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/modules/manual-match-telemetry/snapshot-engine.js
- tests/test-match-result-transport-compaction.mjs

Approved base commit:
- ea0733993ed59eb23db29f7481e51a09496042e1

Approved commit:
- f9de0b7bd4846618b1ef68045d196618858760f4

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.389

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/441-llm-advisor-feedback-loop/spec.md
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py

Approved base commit:
- 954ee6bb6d1efc2bf3625bd845b3c2aa086c49dc

Approved commit:
- ea0733993ed59eb23db29f7481e51a09496042e1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.388

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py

Approved base commit:
- a9baef0cac3339448db55746cee718aeb63e3513

Approved commit:
- 954ee6bb6d1efc2bf3625bd845b3c2aa086c49dc

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.387

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- specs/441-llm-advisor-feedback-loop/tasks.md
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/test_advisor.py

Approved base commit:
- 26908b628a843da4eb7d9d7785217e1a9c6a661c

Approved commit:
- a9baef0cac3339448db55746cee718aeb63e3513

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.386

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/test-lab-apply-order.mjs

Approved base commit:
- 5f937919d38d9f1b6ba2285c237af962cdb6f1b0

Approved commit:
- 26908b628a843da4eb7d9d7785217e1a9c6a661c

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.385

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/core/api.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-llm-second-opinion.mjs

Approved base commit:
- 5560d35f642bcdf1b30dc66915d5c65869ce1fb9

Approved commit:
- 5f937919d38d9f1b6ba2285c237af962cdb6f1b0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.384

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js

Approved base commit:
- 338eb492744385bdc9c5570ea890745670b03c22

Approved commit:
- 5560d35f642bcdf1b30dc66915d5c65869ce1fb9

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.383

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/contracts/fixtures-v1.json
- data/contracts/slf-contracts-v1.schema.json
- specs/441-llm-advisor-feedback-loop/tasks.md
- src/app/ui-layer.js
- src/core/api.js
- tools/test-api-status-analysis.mjs
- vps/api/advisor.py
- vps/api/server.py
- vps/api/test_advisor.py
- vps/api/test_server.py
- vps/api/test_server_contract.py

Approved base commit:
- f5a030bf89259b55bc37e6b18281fefb2b596b28

Approved commit:
- 338eb492744385bdc9c5570ea890745670b03c22

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.382

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/deploy-vps.yml
- specs/441-llm-advisor-feedback-loop/tasks.md
- src/app/version-badge.js
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/server.py
- vps/api/test_advisor.py
- vps/ops/deploy-code.sh
- vps/ops/tests/test_deploy_transport_contract.py

Approved base commit:
- 61cb44d7dfa8da13b726dae3c4283d0be7b226f2

Approved commit:
- f5a030bf89259b55bc37e6b18281fefb2b596b28

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.381

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- specs/434-llm-tactical-advisor/tasks.md
- specs/441-llm-advisor-feedback-loop/plan.md
- specs/441-llm-advisor-feedback-loop/spec.md
- specs/441-llm-advisor-feedback-loop/tasks.md
- src/app/bundle-order.json
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tests/browser/test_exact_userscript.py
- tests/browser/test_fm2026_design_adapter.py
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/server.py
- vps/api/test_advisor.py
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh
- vps/ops/test_service_contract.py

Approved base commit:
- 627189bc722fc083bfade8e65af04f43059fea4e

Approved commit:
- 61cb44d7dfa8da13b726dae3c4283d0be7b226f2

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.380

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/quality/reliability-budget-v1.json
- specs/434-llm-tactical-advisor/plan.md
- specs/434-llm-tactical-advisor/spec.md
- specs/434-llm-tactical-advisor/tasks.md
- src/app/bundle-order.json
- src/core/api.js
- src/modules/strategy-data-recommendations/llm-second-opinion.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-llm-second-opinion.mjs
- vps/api/advisor.py
- vps/api/server.py
- vps/api/test_advisor.py

Approved base commit:
- 5ae920320cd98c29a21c31d7d62e8e906c702851

Approved commit:
- 627189bc722fc083bfade8e65af04f43059fea4e

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.379

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/strategy-data-recommendations/cah-runtime-context.js
- tests/test-tactics-2026-semantics.mjs

Approved base commit:
- 25103f58b7f1f1abac9b3a4ba30fb8f2e1b23d16

Approved commit:
- 5ae920320cd98c29a21c31d7d62e8e906c702851

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.378

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-championship-table-swap.js

Approved base commit:
- 3f0a214d1290e9a05818121b372a3cca8ae33454

Approved commit:
- 25103f58b7f1f1abac9b3a4ba30fb8f2e1b23d16

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.377

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-championship-table-swap.js

Approved base commit:
- d3ea0d6ad24fbac608ccc713bb1e2dbd801e0386

Approved commit:
- 3f0a214d1290e9a05818121b372a3cca8ae33454

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.376

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .gitignore
- src/modules/team-management/team4-championship-table-swap.js
- src/modules/team-management/team4-form-saved-choice-notice.js

Approved base commit:
- e4adca3de1e4ac699b26ef579c4dd2200e8e2c20

Approved commit:
- d3ea0d6ad24fbac608ccc713bb1e2dbd801e0386

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.375

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/strategy-data-recommendations/cah-runtime-context.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tests/test-situation-telemetry.mjs

Approved base commit:
- e4d341437993911102f780c726c1028180fa8313

Approved commit:
- e4adca3de1e4ac699b26ef579c4dd2200e8e2c20

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.374

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/active-preset-inventory-v3.json
- src/modules/tactics-presets/active-preset-registry.js

Approved base commit:
- 10c266da604a978ce6f858f1bf1b16270db3c4e4

Approved commit:
- e4d341437993911102f780c726c1028180fa8313

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.373

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/active-preset-inventory-v3.json
- specs/361-lead-press-hold-v12/spec.md
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/active-preset-registry.js
- tests/test-preset-hints-rendering.mjs
- tests/test-tactic-suite-v12-lead-press-hold.mjs

Approved base commit:
- d5ab615fa7780a6a937eb1d311c5b3f5528bf1a5

Approved commit:
- 10c266da604a978ce6f858f1bf1b16270db3c4e4

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.372

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- aedd6453a3376abbdaa510a23d8452c2c8d2d727

Approved commit:
- d5ab615fa7780a6a937eb1d311c5b3f5528bf1a5

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.371

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- ace73edc582a980171146d248235a0c6ec251538

Approved commit:
- aedd6453a3376abbdaa510a23d8452c2c8d2d727

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.370

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- 992af0165742d57471332e522ba6423c0d5838f8

Approved commit:
- ace73edc582a980171146d248235a0c6ec251538

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.369

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- 93273c4671b3cd37db18b3fdfb2c0a575528f941

Approved commit:
- 992af0165742d57471332e522ba6423c0d5838f8

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.368

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bundle-order.json
- src/app/ui-layer.js
- src/modules/tactics-presets/tactic-control-engine.js
- tests/test-preset-native-storage.mjs

Approved base commit:
- b9411f7aea690e5d8196fa99143fe37db8e794cc

Approved commit:
- 93273c4671b3cd37db18b3fdfb2c0a575528f941

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.367

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/preset-storage.js
- tests/test-preset-native-storage.mjs

Approved base commit:
- ccdee1e62f21f0f6795e635b748b65b726516310

Approved commit:
- b9411f7aea690e5d8196fa99143fe37db8e794cc

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.366

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- specs/409-presets-native-templates/plan.md
- specs/409-presets-native-templates/spec.md
- specs/409-presets-native-templates/tasks.md
- src/app/bundle-order.json
- src/app/ui-layer.js
- src/modules/tactics-presets/native-template-api.js
- src/modules/tactics-presets/preset-migration.js
- src/modules/tactics-presets/preset-storage.js
- tests/browser/test_exact_userscript.py
- tests/browser/test_team4_tactic_header_selector.py
- tests/test-native-template-api.mjs
- tests/test-native-template-mapping.mjs
- tests/test-preset-migration.mjs
- tests/test-preset-native-storage.mjs
- tests/test-preset-storage-sync-status.mjs
- vps/exporter-rag/slf_rag_build.py
- vps/exporter-rag/test_slf_rag_build.py

Approved base commit:
- ef8ad9e673e316dd783530bb1228d9a2edbdc713

Approved commit:
- ccdee1e62f21f0f6795e635b748b65b726516310

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.365

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- data/tactics/tactical-lab-contract-v1.json
- docs/architecture/slf-system-contract.md
- docs/audit/claims-tactics-integration-2026-11.md
- docs/audit/preset-vector-revision-2026-11.md
- specs/405-tactics-2026-revision/plan.md
- specs/405-tactics-2026-revision/spec.md
- specs/405-tactics-2026-revision/tasks.md
- src/app/bundle-order.json
- src/modules/match-reading/match-state-parser.js
- src/modules/strategy-data-recommendations/cah-runtime-context.js
- src/modules/strategy-data-recommendations/preset-fit-scoring.js
- src/modules/strategy-data-recommendations/re-plan-engine.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/fixtures/beta-owned-live-match.html
- tests/browser/test_exact_userscript.py
- tests/test-tactical-lab-p04-transition.mjs
- tests/test-tactics-2026-semantics.mjs
- tools/test-dave56-etalon-panel.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/exporter-rag/forum_official_claims.json
- vps/exporter-rag/slf_manifest_integrity.py
- vps/exporter-rag/slf_rag_build.py
- vps/exporter-rag/test_slf_manifest_integrity.py
- vps/exporter-rag/test_slf_rag_build.py
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh
- vps/ops/tests/test_deploy_files_completeness.py

Approved base commit:
- e76229ef2c3937d3d6972e9b167ab435ac7a09b1

Approved commit:
- ef8ad9e673e316dd783530bb1228d9a2edbdc713

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.364

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- data/audit/manual-match-symbol-review-v1.json
- data/quality/reliability-budget-v1.json
- specs/325-tactical-suite-v9/spec.md
- specs/381-tactical-knowledge-pack-hints/plan.md
- specs/381-tactical-knowledge-pack-hints/spec.md
- specs/381-tactical-knowledge-pack-hints/tasks.md
- src/app/bundle-order.json
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/strategy-data-recommendations/tactical-knowledge-pack.js
- src/modules/tactics-presets/active-preset-registry.js
- tools/test-tactical-knowledge-pack.mjs

Approved base commit:
- 8a034e383fbf1e80e0ddac690ecb309bee6d089d

Approved commit:
- e76229ef2c3937d3d6972e9b167ab435ac7a09b1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.363

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/deploy-vps.yml
- .opencode/project-profile.json
- data/audit/manual-match-symbol-review-v1.json
- src/app/bundle-order.json
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tools/test-tactical-decision-linkage.mjs
- vps/exporter-rag/slf_tactical_lab_v1.py
- vps/exporter-rag/test_slf_tactical_lab_v1.py

Approved base commit:
- df520a4766aad1c2e2069be7c58a854391ea382a

Approved commit:
- 8a034e383fbf1e80e0ddac690ecb309bee6d089d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.362

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- docs/audit/tactical-lab-v1.md
- specs/252-tactical-data-quality/plan.md
- specs/252-tactical-data-quality/spec.md
- specs/252-tactical-data-quality/tasks.md
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/fixtures/beta-owned-live-match.html
- tests/browser/test_beta_tcseg_controls.py
- vps/exporter-rag/slf_tactical_lab_v1.py
- vps/exporter-rag/test_slf_tactical_lab_v1.py

Approved base commit:
- 1baf5ff49298499ef26a233808df7df4926de3e5

Approved commit:
- df520a4766aad1c2e2069be7c58a854391ea382a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.361

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-championship-table-swap.js
- tests/browser/test_team4_champ_table_swap.py

Approved base commit:
- 4f302fa62f9d40d2b09dee49d09f41b20f85c104

Approved commit:
- 1baf5ff49298499ef26a233808df7df4926de3e5

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.360

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- specs/slf-342-game-acceptance/spec.md
- specs/slf-342-game-acceptance/tasks.md
- src/app/bundle-order.json
- src/modules/team-management/team4-championship-table-swap.js
- tests/browser/test_team4_champ_table_swap.py
- tests/test-tactic-acceptance-contract.mjs
- vps/ops/PURGE_UNKNOWN_TACTICS.md
- vps/ops/purge_unknown_tactics.py
- vps/ops/tests/test_purge_unknown_tactics.py

Approved base commit:
- 3822a40b580066ff1c996f17532e5fa1cab90ac4

Approved commit:
- 4f302fa62f9d40d2b09dee49d09f41b20f85c104

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.359

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/test_exact_userscript.py

Approved base commit:
- 44e60486857a52c74b82c98a3d64e75ed8a9d1d5

Approved commit:
- 3822a40b580066ff1c996f17532e5fa1cab90ac4

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.358

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/380-tactical-attribution/plan.md
- specs/380-tactical-attribution/spec.md
- specs/380-tactical-attribution/tasks.md
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/manual-match-runtime.js
- tools/test-tactic-telemetry-envelope.mjs
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/exporter-rag/test_slf_preset_evidence_561.py

Approved base commit:
- 5088e44e15140fe9756f802ffa50fae3ef294209

Approved commit:
- 44e60486857a52c74b82c98a3d64e75ed8a9d1d5

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.357

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- src/app/bundle-order.json
- src/modules/manual-match-telemetry/manual-state-integrity.js
- src/modules/tactics-presets/tactic-control-bridge.js
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/test_exact_userscript.py

Approved base commit:
- 2a085893e6d8f3d1678aa7336e7269892fd4c19b

Approved commit:
- 5088e44e15140fe9756f802ffa50fae3ef294209

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.356

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/match-rendering-compatibility.js
- tests/browser/test_exact_userscript.py
- tests/browser/test_match_rendering_compatibility.py

Approved base commit:
- 38f159dd8c858a856763bd8e8b849d52c7f19d73

Approved commit:
- 2a085893e6d8f3d1678aa7336e7269892fd4c19b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.355

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/match-rendering-compatibility.js
- src/modules/manual-match-telemetry/manual-state-integrity.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/tactic-control-bridge.js
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/fixtures/fm2026-owned-live-match.html
- tests/browser/test_exact_userscript.py
- tests/browser/test_match_rendering_compatibility.py

Approved base commit:
- 59d3105409fd2cd1b7fa7ed83a5c5e4289eae22c

Approved commit:
- 38f159dd8c858a856763bd8e8b849d52c7f19d73

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.354

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- tests/browser/fixtures/fm2026-owned-live-match.html
- tests/browser/fixtures/foreign-live-match.html
- tests/browser/fixtures/owned-live-match.html
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- b564b1a9bc1823308e7f2717cee7508d32893f8a

Approved commit:
- 59d3105409fd2cd1b7fa7ed83a5c5e4289eae22c

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.353

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- fa0053bac0dc7e8a0b10f9a56a20f5e71fe8a4e3

Approved commit:
- b564b1a9bc1823308e7f2717cee7508d32893f8a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.352

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- src/app/bundle-order.json
- src/app/ui-layer.js
- src/core/dom-utils.js
- src/modules/manual-match-telemetry/manual-state-integrity.js
- src/modules/tactics-presets/tactic-control-bridge.js
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/fixtures/beta-owned-live-match.html
- tests/browser/test_beta_tcseg_controls.py
- tools/test-tactic-bridge-v10.mjs
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- 2761c3a1db37ac1c93612083921cca33c89b1fc9

Approved commit:
- fa0053bac0dc7e8a0b10f9a56a20f5e71fe8a4e3

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.351

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- src/app/version-badge.js
- src/core/dom-utils.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/fixtures/fm2026-v2-game.html
- tests/browser/fixtures/fm2026-v2-team-tactic.html
- tests/browser/test_fm2026_v2_mount.py

Approved base commit:
- f2697ed0d2841327facbc2caebfc8f3004e0a656

Approved commit:
- 2761c3a1db37ac1c93612083921cca33c89b1fc9

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.350

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- AGENTS.md
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/fixtures/fm2026-owned-live-match-late-controls.html
- tests/browser/test_tactical_lab_late_controls.py

Approved base commit:
- f498c3bb3b3d58e32659b43775e671d596e5ceb2

Approved commit:
- f2697ed0d2841327facbc2caebfc8f3004e0a656

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.349

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/365-roster-name-column/plan.md
- specs/365-roster-name-column/spec.md
- specs/365-roster-name-column/tasks.md
- src/modules/team-management/team4-leadership-upgrade-indicator.js
- tests/browser/fixtures/fm2026-team-main.html
- tests/browser/test_team4_championship_subtab_layout.py

Approved base commit:
- f4cceb75147140808d7eceead4622acf394bbb8b

Approved commit:
- f498c3bb3b3d58e32659b43775e671d596e5ceb2

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.348

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- specs/363-team4-subtab-layout/plan.md
- specs/363-team4-subtab-layout/spec.md
- specs/363-team4-subtab-layout/tasks.md
- src/app/bundle-order.json
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-main.html
- tests/browser/test_team4_championship_subtab_layout.py

Approved base commit:
- d667da6bd84cb2815cc5dcfc5c8ccdaf9a784bf1

Approved commit:
- f4cceb75147140808d7eceead4622acf394bbb8b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.347

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/active-preset-inventory-v3.json
- specs/357-dave56-wiki-supplement/plan.md
- specs/357-dave56-wiki-supplement/spec.md
- specs/357-dave56-wiki-supplement/tasks.md
- specs/361-lead-press-hold-v12/plan.md
- specs/361-lead-press-hold-v12/spec.md
- specs/361-lead-press-hold-v12/tasks.md
- src/modules/strategy-data-recommendations/dave56-etalon-layer.js
- src/modules/strategy-data-recommendations/final-tactic-merge-layer.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tests/browser/test_exact_userscript.py
- tests/test-tactic-suite-v12-lead-press-hold.mjs
- tools/sync-active-preset-inventory.mjs
- tools/test-coach-preset-aliases.mjs
- tools/test-dave56-etalon-apply-contract.mjs
- tools/test-dave56-etalon-matcher.mjs
- tools/test-dave56-etalon-panel.mjs
- tools/test-tactic-fallback-hold-current.mjs
- tools/test-tactic-transition-graph.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/exporter-rag/dave56_supplement.json
- vps/exporter-rag/slf_ai_export.py
- vps/exporter-rag/test_slf_ai_export.py
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh

Approved base commit:
- 1e58d38e1887c043be2d27360e75c5bd02815ba9

Approved commit:
- d667da6bd84cb2815cc5dcfc5c8ccdaf9a784bf1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.346

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- specs/slf-356-boot-hardening/plan.md
- specs/slf-356-boot-hardening/spec.md
- specs/slf-356-boot-hardening/tasks.md
- src/app/bootstrap.js
- src/modules/team-management/team4-leadership-upgrade-indicator.js
- src/modules/team-management/training-reference-guide.js
- tools/test-boot-continuation.mjs

Approved base commit:
- e775f72aaa8cc8b33b4cf20452d8dfca8cf5dba6

Approved commit:
- 1e58d38e1887c043be2d27360e75c5bd02815ba9

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.345

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- data/audit/runtime-reachability-review-v1.json
- specs/slf-353-loan-limit-fm2026/plan.md
- specs/slf-353-loan-limit-fm2026/spec.md
- specs/slf-353-loan-limit-fm2026/tasks.md
- src/modules/team-management/team-loan-limit-helper.js
- tools/test-loan-limit-fm2026.mjs

Approved base commit:
- 71478b01e6067104478cd3e61f8646e6b3e9106f

Approved commit:
- e775f72aaa8cc8b33b4cf20452d8dfca8cf5dba6

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.344

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- contracts/branches/strategy-data-recommendations.md
- data/quality/reliability-budget-v1.json
- specs/350-final-tactic-merge/plan.md
- specs/350-final-tactic-merge/spec.md
- specs/350-final-tactic-merge/tasks.md
- src/app/bundle-order.json
- src/core/config.js
- src/modules/strategy-data-recommendations/final-tactic-merge-layer.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-dave56-etalon-apply-contract.mjs
- tools/test-dave56-etalon-panel.mjs
- tools/test-final-tactic-merge.mjs

Approved base commit:
- 422027e62ee5275f69f508a938156d3f2b7992ea

Approved commit:
- 71478b01e6067104478cd3e61f8646e6b3e9106f

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.343

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- src/app/ui-layer.js
- tools/test-tactic-dropdown-mount.mjs

Approved base commit:
- 49b3663a8e5456ef909b58513d3f4116375a05d5

Approved commit:
- 422027e62ee5275f69f508a938156d3f2b7992ea

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.342

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-integration.yml
- contracts/branches/strategy-data-recommendations.md
- data/quality/reliability-budget-v1.json
- data/tactics/dave56-etalon-v1.json
- specs/348-dave56-etalon-hint/plan.md
- specs/348-dave56-etalon-hint/spec.md
- specs/348-dave56-etalon-hint/tasks.md
- specs/slf-342-game-acceptance/plan.md
- specs/slf-342-game-acceptance/spec.md
- specs/slf-342-game-acceptance/tasks.md
- src/app/bundle-order.json
- src/core/config.js
- src/modules/strategy-data-recommendations/dave-engine-knowledge.js
- src/modules/strategy-data-recommendations/dave56-etalon-data.js
- src/modules/strategy-data-recommendations/dave56-etalon-layer.js
- src/modules/strategy-data-recommendations/dave56-etalon-mapping.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/sync-dave56-etalon.mjs
- tools/test-dave56-etalon-apply-contract.mjs
- tools/test-dave56-etalon-data-sync.mjs
- tools/test-dave56-etalon-mapping.mjs
- tools/test-dave56-etalon-matcher.mjs
- tools/test-dave56-etalon-panel.mjs

Approved base commit:
- a46e9699fa11ca069738602f29ac7a5f8bdb9bf5

Approved commit:
- 49b3663a8e5456ef909b58513d3f4116375a05d5

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.341

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bundle-order.json
- src/modules/transfer-analyzer/transfer-candidate-full-market-policy.js
- src/modules/transfer-analyzer/transfer-history-visible-analysis-cleanup.js
- src/modules/transfer-analyzer/transfer-tm-profile-guard.js
- tests/browser/fixtures/fm2026-transfer-market.html

Approved base commit:
- b6c1340cc9e8c3b180a991dab63392fdac6f9be6

Approved commit:
- a46e9699fa11ca069738602f29ac7a5f8bdb9bf5

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.340

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/deploy-vps.yml
- .github/workflows/quality-integration.yml
- contracts/SLF_GOVERNANCE.md
- contracts/SLF_WORKFLOW_LIFECYCLE_POLICY.md
- contracts/branches/server-api-operations.md
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- data/quality/workflow-inventory-v1.json
- deploy/vps/slf-deploy-launcher
- docs/decision_records/DR-013-consolidated-ci-release-workflows.md
- specs/336-vps-deploy-transport/plan.md
- specs/336-vps-deploy-transport/spec.md
- specs/336-vps-deploy-transport/tasks.md
- src/app/bundle-order.json
- src/app/tactics-dropdown-ui-policy.js
- src/core/config.js
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/manual-state-integrity.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/strategy-data-recommendations/current-action-hint-engine.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/preset-storage.js
- src/modules/tactics-presets/tactic-control-bridge.js
- src/modules/tactics-presets/tactic-preset-library.js
- src/modules/transfer-analyzer/transfer-candidate-scanner.js
- src/modules/transfer-analyzer/transfer-history-vps-sync.js
- tests/test-preset-storage-sync-status.mjs
- tests/test-preset-usage-tracker-quota.mjs
- tests/test-scanner-legacy-storage-purge.mjs
- tools/validate-quality-governance.mjs
- tools/validate-workflow-inventory.mjs
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh
- vps/ops/tests/drill_deploy_transport.sh
- vps/ops/tests/test_deploy_files_completeness.py
- vps/ops/tests/test_deploy_transport_contract.py

Approved base commit:
- 4fd7aed02b25befefdad17274b7eb2c896fda051

Approved commit:
- b6c1340cc9e8c3b180a991dab63392fdac6f9be6

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.339

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/active-preset-inventory-v3.json
- specs/335-fixed-lineup-v11/plan.md
- specs/335-fixed-lineup-v11/spec.md
- specs/335-fixed-lineup-v11/tasks.md
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/preset-storage.js
- src/modules/tactics-presets/tactic-control-bridge.js
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- src/modules/tactics-presets/tactic-preset-library-panel.js
- tests/browser/test_exact_userscript.py
- tools/sync-active-preset-inventory.mjs
- tools/test-coach-preset-aliases.mjs
- tools/test-tactic-bridge-v10.mjs
- tools/test-tactic-fallback-hold-current.mjs
- tools/test-tactic-telemetry-envelope.mjs
- tools/test-tactic-transition-graph.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/exporter-rag/test_slf_preset_evidence_561.py

Approved base commit:
- 0ff8cd8953527d73d3bdc1e7087e0c6e865082d6

Approved commit:
- 4fd7aed02b25befefdad17274b7eb2c896fda051

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.338

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/tactics/active-preset-inventory-v3.json
- specs/333-coach-named-v10-presets/plan.md
- specs/333-coach-named-v10-presets/spec.md
- specs/333-coach-named-v10-presets/tasks.md
- src/app/tactics-dropdown-ui-policy.js
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/strategy-data-recommendations/re-preset-family.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/preset-storage.js
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- src/modules/tactics-presets/tactic-preset-library-panel.js
- src/modules/tactics-presets/tactic-preset-library.js
- tests/browser/test_exact_userscript.py
- tools/test-coach-preset-aliases.mjs
- tools/test-tactic-fallback-hold-current.mjs
- tools/test-tactic-transition-graph.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/exporter-rag/test_slf_preset_evidence_561.py

Approved base commit:
- 69e6e8047c2e6fdc208bcd40b072b44798c7c925

Approved commit:
- 0ff8cd8953527d73d3bdc1e7087e0c6e865082d6

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.337

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/active-preset-inventory-v3.json
- specs/327-post-v9-telemetry-integrity/tasks.md
- specs/331-tactical-suite-v10/plan.md
- specs/331-tactical-suite-v10/spec.md
- specs/331-tactical-suite-v10/tasks.md
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/preset-storage.js
- src/modules/tactics-presets/tactic-control-bridge.js
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/test_exact_userscript.py
- tools/sync-active-preset-inventory.mjs
- tools/test-tactic-bridge-v10.mjs
- tools/test-tactic-fallback-hold-current.mjs
- tools/test-tactic-telemetry-envelope.mjs
- tools/test-tactic-transition-graph.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/exporter-rag/test_slf_preset_evidence_561.py
- vps/ops/PURGE_INVALID_MATCH_RESULTS.md
- vps/ops/purge_invalid_match_results.py
- vps/ops/test_purge_invalid_match_results.py
- vps/ops/test_slf_tactics_audit_252.py

Approved base commit:
- 5f85e45c75299def71d094b0152d2e29fbf0a4d8

Approved commit:
- 69e6e8047c2e6fdc208bcd40b072b44798c7c925

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.336

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/327-post-v9-telemetry-integrity/plan.md
- specs/327-post-v9-telemetry-integrity/spec.md
- specs/327-post-v9-telemetry-integrity/tasks.md
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/manual-state-integrity.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/tactics-presets/tactic-control-engine.js
- tools/test-manual-match-runtime.mjs
- tools/test-tactical-record-keys.mjs
- vps/exporter-rag/run_daily_export.sh
- vps/exporter-rag/slf_manifest_integrity.py
- vps/exporter-rag/test_slf_manifest_integrity.py

Approved base commit:
- 58cb4653902706bb204ffcafa355530ef856b69e

Approved commit:
- 5f85e45c75299def71d094b0152d2e29fbf0a4d8

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.335

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- data/audit/runtime-reachability-review-v1.json
- data/tactics/active-preset-inventory-v3.json
- docs/audit/tactical-suite-v9-refresh.md
- specs/325-tactical-suite-v9/plan.md
- specs/325-tactical-suite-v9/spec.md
- specs/325-tactical-suite-v9/tasks.md
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/strategy-data-recommendations/cah-decision-core.js
- src/modules/strategy-data-recommendations/cah-runtime-context.js
- src/modules/strategy-data-recommendations/current-action-hint-engine.js
- src/modules/strategy-data-recommendations/re-plan-engine.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tools/aggregate-tactic-performance.mjs
- tools/sync-active-preset-inventory.mjs
- tools/test-tactic-analytics-pipeline.mjs
- tools/test-tactic-fallback-hold-current.mjs
- tools/test-tactic-telemetry-envelope.mjs
- tools/test-tactic-transition-graph.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/ops/backfill_finished_scores.py
- vps/ops/quarantine_duplicate_results.py
- vps/ops/slf_tactics_audit_252.py
- vps/ops/slf_tactics_audit_252_digest.py
- vps/ops/test_backfill_finished_scores.py
- vps/ops/test_quarantine_duplicate_results.py
- vps/ops/test_slf_tactics_audit_252.py
- vps/ops/test_slf_tactics_audit_252_digest.py

Approved base commit:
- d390a9dab807630edc78798f46c9cbb7c5fe9f54

Approved commit:
- 58cb4653902706bb204ffcafa355530ef856b69e

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.334

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/match-reading/match-stats-parser.js
- tests/browser/fixtures/finished-match-g3-pending.html
- tests/browser/fixtures/finished-match-g3.html
- tests/browser/test_exact_userscript.py

Approved base commit:
- f092545ef2d28b6a053d2f33df0d954cc6c4b695

Approved commit:
- d390a9dab807630edc78798f46c9cbb7c5fe9f54

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.333

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/match-reading/match-state-parser.js
- tests/browser/fixtures/finished-match-g3-pending.html
- tests/browser/fixtures/finished-match-g3.html
- tests/browser/test_exact_userscript.py

Approved base commit:
- b834190a1ddcaccee4fd03d46274337df96e73fa

Approved commit:
- f092545ef2d28b6a053d2f33df0d954cc6c4b695

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.332

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- contracts/branches/server-api-operations.md
- data/quality/workflow-inventory-v1.json
- docs/architecture/slf-system-contract.md
- docs/audit/tactical-lab-v1.md
- docs/decision_records/DR-009-private-vps-api-bearer-credential.md
- specs/302-security-ci-gates/plan.md
- specs/302-security-ci-gates/spec.md
- specs/302-security-ci-gates/tasks.md
- src/modules/manual-match-telemetry/snapshot-engine.js
- tests/browser/test_exact_userscript.py
- vps/api/server.py
- vps/api/test_server_contract.py
- vps/exporter-rag/run_daily_export.sh
- vps/exporter-rag/slf_rag_build.py
- vps/ops/PURGE_TACTICAL_DATA.md
- vps/ops/README.md
- vps/ops/deploy-code.sh
- vps/ops/purge_tactical_data.py
- vps/ops/rollback-code.sh
- vps/ops/slf-server.service
- vps/ops/test_service_contract.py
- vps/ops/verify_api_deployment.py

Approved base commit:
- 735d869a9b504f7034b9c942f6838cabb119bf63

Approved commit:
- b834190a1ddcaccee4fd03d46274337df96e73fa

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.331

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/audit/tactical-lab-v1.md
- specs/252-tactical-data-quality/plan.md
- specs/252-tactical-data-quality/spec.md
- specs/252-tactical-data-quality/tasks.md
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tests/browser/test_exact_userscript.py
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 44f14bf2e5f529c208f81e5288642afcb09bae43

Approved commit:
- 735d869a9b504f7034b9c942f6838cabb119bf63

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.330

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/quality/accepted-risks-v1.json
- docs/audit/tactical-lab-v1.md
- specs/252-tactical-data-quality/plan.md
- specs/252-tactical-data-quality/spec.md
- specs/252-tactical-data-quality/tasks.md
- src/modules/match-reading/match-state-parser.js
- tests/browser/fixtures/finished-match.html
- tests/browser/test_exact_userscript.py

Approved base commit:
- 67755f2a576130a3c5156e67297acb1f8f4d684d

Approved commit:
- 44f14bf2e5f529c208f81e5288642afcb09bae43

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.329

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- specs/003-api-status-analysis/plan.md
- specs/003-api-status-analysis/spec.md
- specs/003-api-status-analysis/tasks.md
- src/app/ui-layer.js
- src/core/api.js
- tools/test-api-status-analysis.mjs
- vps/ops/deploy-code.sh

Approved base commit:
- 619a78c3c575cefe45a59a17880371f745ebf073

Approved commit:
- 67755f2a576130a3c5156e67297acb1f8f4d684d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.328

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/audit/tactical-lab-v1.md
- specs/252-tactical-data-quality/plan.md
- specs/252-tactical-data-quality/spec.md
- specs/252-tactical-data-quality/tasks.md
- src/app/bundle-order.json
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/match-reading/match-state-parser.js
- tests/browser/test_exact_userscript.py
- tools/test-manual-match-runtime.mjs
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/exporter-rag/slf_tactical_lab_v1.py
- vps/exporter-rag/test_slf_preset_evidence_561.py
- vps/exporter-rag/test_slf_tactical_lab_v1.py

Approved base commit:
- dba05d6739c0ccde80276c4ea3361f6fa2f3e30d

Approved commit:
- 619a78c3c575cefe45a59a17880371f745ebf073

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.327

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/tactical-lab-contract-v1.json
- docs/audit/tactical-lab-v1.md
- src/modules/tactics-presets/tactical-lab-v1.js
- tests/browser/test_exact_userscript.py
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 66419aa840b87c1ec36530110e5c1a9e4d9fe863

Approved commit:
- dba05d6739c0ccde80276c4ea3361f6fa2f3e30d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.326

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/tactical-lab-contract-v1.json
- docs/audit/tactical-lab-v1.md
- src/modules/tactics-presets/tactical-lab-v1.js
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 30ea346ec352f8c64215757bba12e4dab10ac7a3

Approved commit:
- 66419aa840b87c1ec36530110e5c1a9e4d9fe863

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.325

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/version-badge.js

Approved base commit:
- da7f04e7476fc7882ad8ea225da6fb6980113cae

Approved commit:
- 30ea346ec352f8c64215757bba12e4dab10ac7a3

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.324

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-alter-current-season-minutes-fix.js

Approved base commit:
- a5fe22e0709d2cf3e0412e102e6eb3857591d29a

Approved commit:
- da7f04e7476fc7882ad8ea225da6fb6980113cae

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.323

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- src/app/bootstrap.js
- src/app/bundle-order.json
- src/app/header-matches-layout-compatibility.js
- src/app/match-rendering-compatibility.js
- src/app/tactics-dropdown-ui-policy.js

Approved base commit:
- 5c36248203082e48841fc76de6e1bb11659b77a4

Approved commit:
- a5fe22e0709d2cf3e0412e102e6eb3857591d29a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.322

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/slf-alter-layer.js

Approved base commit:
- 0f38fbb8cfdfe17b0edd49b46f2caa0e3124699a

Approved commit:
- 5c36248203082e48841fc76de6e1bb11659b77a4

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.321

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/modules/transfer-analyzer/slf-alter-layer.js
- tools/test-alter-layer-parsing.mjs

Approved base commit:
- b96673431319fa918498be760ac90c41ac779c82

Approved commit:
- 0f38fbb8cfdfe17b0edd49b46f2caa0e3124699a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.320

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- src/app/bundle-order.json

Approved base commit:
- 20239ce73941ee6173fcb926e790e713e625022f

Approved commit:
- b96673431319fa918498be760ac90c41ac779c82

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.319

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- src/app/bundle-order.json
- src/modules/transfer-analyzer/transfer-badge-marker-taxonomy.js
- src/modules/transfer-analyzer/transfer-badge-renderer.js
- src/modules/transfer-analyzer/transfer-badge-tooltip-portal.js
- src/modules/transfer-analyzer/transfer-badge-verdict-groups.js

Approved base commit:
- 1869f9935d1336b5ea033af19f547289980e281c

Approved commit:
- 20239ce73941ee6173fcb926e790e713e625022f

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.318

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .gitignore
- specs/002-refactoring-program/tasks.md
- src/app/bundle-order.json
- src/app/ui-layer.js
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/manual-state-integrity.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/tactics-presets/tactical-lab-v1.js
- src/modules/team-management/team4-alter-current-season-minutes-fix.js
- src/modules/transfer-analyzer/tm-enrichment-history-rumors.js
- src/modules/transfer-analyzer/transfer-history-vps-sync.js
- src/modules/transfer-analyzer/transfer-market-analyzer.js
- src/modules/transfer-analyzer/transfer-table-locator.js
- src/modules/transfer-analyzer/transfer-tm-profile-guard.js
- vps/exporter-rag/slf_ai_export.py
- vps/exporter-rag/slf_common_utils.py
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/exporter-rag/slf_tactical_lab_v1.py

Approved base commit:
- d239fb1ed86adff8553a0a572a3f659ca1347857

Approved commit:
- 1869f9935d1336b5ea033af19f547289980e281c

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.317

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/manual-match-symbol-review-v1.json
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- src/app/bundle-order.json
- src/modules/strategy-data-recommendations/cah-decision-core.js
- src/modules/strategy-data-recommendations/cah-runtime-context.js
- src/modules/strategy-data-recommendations/cah-value-utils.js
- src/modules/strategy-data-recommendations/current-action-hint-engine.js
- src/modules/strategy-data-recommendations/re-html-utils.js
- src/modules/strategy-data-recommendations/re-plan-engine.js
- src/modules/strategy-data-recommendations/re-preset-family.js
- src/modules/strategy-data-recommendations/re-snapshot-model.js
- src/modules/strategy-data-recommendations/recommendation-engine.js
- src/modules/tactics-presets/tactic-control-bridge.js
- src/modules/tactics-presets/tactic-control-engine.js
- src/modules/tactics-presets/tactical-lab-v1.js
- tools/test-manual-telemetry-legacy-boundary.mjs
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- c9b2824dcc2def99a98f3fc435c86967be9d5c9b

Approved commit:
- d239fb1ed86adff8553a0a572a3f659ca1347857

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.316

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- src/app/bundle-order.json
- src/modules/transfer-analyzer/tm-enrichment-cache.js
- src/modules/transfer-analyzer/tm-enrichment-history-rumors.js
- src/modules/transfer-analyzer/tm-enrichment-layer.js
- src/modules/transfer-analyzer/tm-enrichment-profile.js
- src/modules/transfer-analyzer/tm-enrichment-transport.js
- src/modules/transfer-analyzer/tm-enrichment-url-text-utils.js

Approved base commit:
- 333b09a452795c84be170453a5cff0fed3c119f5

Approved commit:
- c9b2824dcc2def99a98f3fc435c86967be9d5c9b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.315

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/manual-match-symbol-review-v1.json
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- src/app/bundle-order.json
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/manual-state-integrity.js
- tools/test-manual-match-runtime.mjs
- tools/test-manual-match-state-bridge.mjs
- tools/test-manual-match-workflow.mjs
- tools/test-manual-telemetry-final-boundary.mjs
- tools/test-manual-telemetry-legacy-boundary.mjs
- tools/test-telemetry-properties-and-mutations.mjs
- tools/test-versioned-contracts.mjs

Approved base commit:
- 1cee7822c3e9a4e03160fc29525aadf365dd428a

Approved commit:
- 333b09a452795c84be170453a5cff0fed3c119f5

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.314

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .gitignore
- .opencode/agents/slf-delivery-orchestrator.md
- .specify/memory/constitution.md
- AGENTS.md
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- specs/001-sdd-adoption/plan.md
- specs/001-sdd-adoption/spec.md
- specs/001-sdd-adoption/tasks.md
- specs/002-refactoring-program/plan.md
- specs/002-refactoring-program/spec.md
- specs/002-refactoring-program/tasks.md
- specs/README.md
- src/app/bundle-order.json
- src/modules/transfer-analyzer/transfer-analysis-cache.js
- src/modules/transfer-analyzer/transfer-badge-renderer.js
- src/modules/transfer-analyzer/transfer-details-html-builder.js
- src/modules/transfer-analyzer/transfer-history-vps-sync.js
- src/modules/transfer-analyzer/transfer-marker-builder.js
- src/modules/transfer-analyzer/transfer-market-analyzer.js
- src/modules/transfer-analyzer/transfer-market-baseline.js
- src/modules/transfer-analyzer/transfer-money-parser.js
- src/modules/transfer-analyzer/transfer-table-locator.js
- src/modules/transfer-analyzer/transfer-table-sorter.js
- src/modules/transfer-analyzer/transfer-verdict-engine.js

Approved base commit:
- 2eb0d5a15e6659bce65bf486cc1bbb07977c102f

Approved commit:
- 1cee7822c3e9a4e03160fc29525aadf365dd428a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.313

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/tactical-lab-contract-v1.json
- docs/audit/tactical-lab-v1.md
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/tactic-control-engine.js
- tests/browser/test_exact_userscript.py
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 1d85cf50d6aac1c10150f918a5d770dcb0a9a4ef

Approved commit:
- 2eb0d5a15e6659bce65bf486cc1bbb07977c102f

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.312

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/quality/fm2026-ui-migration-v1.json
- docs/quality/fm2026-ui-migration-audit.md
- docs/quality/fm2026-ui-migration.md
- src/modules/team-management/team4-leadership-upgrade-indicator.js
- tests/browser/test_fm2026_design_adapter.py

Approved base commit:
- a28b97bcb75151b600fec6ae048c33e7d8075942

Approved commit:
- 1d85cf50d6aac1c10150f918a5d770dcb0a9a4ef

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.311

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/tactic-preset-library-panel.js
- tests/browser/test_exact_userscript.py

Approved base commit:
- bef48c4db3f97caf698c57b0ba01968d8513e4e9

Approved commit:
- a28b97bcb75151b600fec6ae048c33e7d8075942

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.310

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/tactical-lab-contract-v1.json
- docs/audit/tactical-lab-v1.md
- src/modules/tactics-presets/tactic-control-engine.js
- tests/browser/test_exact_userscript.py
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- dbf1d56423bbcd3ab152f0b5a3a678aa1a9c5d05

Approved commit:
- bef48c4db3f97caf698c57b0ba01968d8513e4e9

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.309

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- data/quality/accepted-risks-v1.json
- docs/contracts/versioned-data-api-contracts.md
- docs/security/threat-model.md
- src/app/ui-layer.js
- src/app/userscript-header.js
- tests/browser/test_save_dialog_xss_fixtures.py
- tools/test-api-contract-compatibility.py
- tools/test-security-boundaries.mjs
- vendor/jquery-3.6.0.LICENSE.txt
- vendor/jquery-3.6.0.min.js
- vps/api/server.py
- vps/api/test_server.py

Approved base commit:
- 07bca7725b8e04bc340ec3a5a6f8e9b1f4e624b2

Approved commit:
- dbf1d56423bbcd3ab152f0b5a3a678aa1a9c5d05

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.308

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/ISSUE_TEMPLATE/slf-backlog-task.md
- .github/workflows/build-latest-release.yml
- .github/workflows/quality-governance.yml
- contracts/SLF_AGENT_SYSTEM_SPEC.md
- contracts/SLF_AUTOMATIC_RELEASE_POLICY.md
- contracts/SLF_GOVERNANCE.md
- contracts/SLF_ORCHESTRATION_LOOP.md
- contracts/SLF_ORCHESTRATOR_ENGINE.md
- contracts/SLF_SINGLE_CHAT_UNIVERSAL_AGENT.md
- contracts/SLF_STATE_MODEL.md
- contracts/branches/core-release.md
- contracts/branches/strategy-data-recommendations.md
- contracts/branches/team-management.md
- contracts/branches/transfer-analyzer.md
- contracts/runtime/COMMIT_APPROVAL_PROMPT.md
- contracts/runtime/RELEASE_READINESS_GATE.md
- contracts/runtime/SLF_TASK_RUNTIME.md
- data/quality/accepted-risks-v1.json
- data/quality/quality-gates-v1.json
- docs/architecture/slf-control-plane.md
- tools/test-tactic-analytics-pipeline.mjs
- tools/test-versioned-contracts.mjs
- vps/exporter-rag/run_daily_export.sh
- vps/exporter-rag/slf_tactical_lab_v1.py
- vps/exporter-rag/test_slf_tactical_lab_v1.py
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh
- vps/ops/test_service_contract.py

Approved base commit:
- b7f9d96b929ac71b81244985ad3319b07c6397a1

Approved commit:
- 07bca7725b8e04bc340ec3a5a6f8e9b1f4e624b2

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.307

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/manual-match-symbol-review-v1.json
- data/tactics/tactical-lab-contract-v1.json
- docs/audit/tactical-lab-v1.md
- src/modules/tactics-presets/tactic-control-engine.js
- tests/browser/test_exact_userscript.py
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 3bc408f996de619b4b26f8992a257da6a5adcfd3

Approved commit:
- b7f9d96b929ac71b81244985ad3319b07c6397a1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.306

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- src/modules/tactics-presets/tactic-preset-library-panel.js
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- a449db232a900f30ae8f78517876ab3b25952ede

Approved commit:
- 3bc408f996de619b4b26f8992a257da6a5adcfd3

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.305

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/strategy-data-recommendations/adaptive-opponent-style-layer.js
- src/modules/strategy-data-recommendations/coach-mode-policy.js
- src/modules/strategy-data-recommendations/moment-drift-stabilizer.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tools/test-tactic-analytics-pipeline.mjs
- tools/test-tactical-situation-diversity.mjs
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/exporter-rag/test_slf_preset_evidence_561.py

Approved base commit:
- f53345c66498350f1b2c733912d9f62e041e0f5c

Approved commit:
- a449db232a900f30ae8f78517876ab3b25952ede

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.304

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/tactics/tactic-evaluation-contract-v2.json
- docs/audit/tactic-telemetry-envelope-v2.md
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- tools/test-manual-match-runtime.mjs
- tools/test-manual-match-state-bridge.mjs
- tools/test-manual-match-workflow.mjs

Approved base commit:
- 10c869655bb8c33ce45083db817e67da654a1912

Approved commit:
- f53345c66498350f1b2c733912d9f62e041e0f5c

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.303

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/transfer-candidate-full-market-policy.js
- src/modules/transfer-analyzer/transfer-history-visible-analysis-cleanup.js
- src/modules/transfer-analyzer/transfer-tm-profile-guard.js
- tests/browser/fixtures/fm2026-transfer-market.html

Approved base commit:
- 757fca065ff1577a7bd8f6ff6179ffefa4525af1

Approved commit:
- 10c869655bb8c33ce45083db817e67da654a1912

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.302

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/transfer-candidate-full-market-policy.js
- src/modules/transfer-analyzer/transfer-candidate-pagination-policy.js
- src/modules/transfer-analyzer/transfer-tm-profile-guard.js
- tests/browser/fixtures/fm2026-transfer-market.html

Approved base commit:
- a75b7901379d25defda84b6c8ce1410de90f2aad

Approved commit:
- 757fca065ff1577a7bd8f6ff6179ffefa4525af1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.301

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/transfer-candidate-pagination-policy.js

Approved base commit:
- de7566b430e6b16a6118d8f34f2d335b465eff41

Approved commit:
- a75b7901379d25defda84b6c8ce1410de90f2aad

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.300

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/transfer-history-visible-analysis-cleanup.js

Approved base commit:
- 423a9f0dd83f41e564562f3c2fd66aaf9cf18061

Approved commit:
- de7566b430e6b16a6118d8f34f2d335b465eff41

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.299

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/transfer-candidate-pagination-policy.js
- src/modules/transfer-analyzer/transfer-history-visible-analysis-cleanup.js

Approved base commit:
- eeae6f59fd82c79a91eb93c040727e2fe8339325

Approved commit:
- 423a9f0dd83f41e564562f3c2fd66aaf9cf18061

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.298

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- src/modules/tactics-presets/preset-storage.js
- src/modules/tactics-presets/tactic-preset-library-panel.js
- tests/browser/test_exact_userscript.py

Approved base commit:
- 5c1727cb6baf66d2567f507099554fcb41dd319a

Approved commit:
- eeae6f59fd82c79a91eb93c040727e2fe8339325

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.297

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/ui-layer.js
- src/modules/tactics-presets/active-preset-registry.js
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 2691d48dd5bd002c0ae3cfc9fef765ccb385b84c

Approved commit:
- 5c1727cb6baf66d2567f507099554fcb41dd319a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.296

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/quality/quality-gates-v1.json
- src/modules/tactics-presets/active-preset-registry.js
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 6c9278bfe8f344aec755e5e35643dc410e7428a1

Approved commit:
- 2691d48dd5bd002c0ae3cfc9fef765ccb385b84c

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.295

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- contracts/SLF_AUTOMATIC_RELEASE_POLICY.md
- contracts/branches/core-release.md
- contracts/branches/project-manager.md
- contracts/runtime/RELEASE_READINESS_GATE.md
- contracts/runtime/SLF_TASK_RUNTIME.md
- data/quality/quality-gates-v1.json
- data/quality/workflow-inventory-v1.json
- docs/decision_records/DR-013-consolidated-ci-release-workflows.md
- tools/validate-quality-governance.mjs

Approved base commit:
- 2f18a83b255e306dcfd2ef1dbe6e01a05635d369

Approved commit:
- 6c9278bfe8f344aec755e5e35643dc410e7428a1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.294

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- src/app/userscript-header.js
- tools/build-latest-userscript.mjs
- tools/validate-release-provenance.mjs

Approved base commit:
- 7f7cb7c7a376a1e30a39b910017fa9ec6c186a23

Approved commit:
- 2f18a83b255e306dcfd2ef1dbe6e01a05635d369

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.293

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/browser-e2e.yml
- .github/workflows/build-latest-release.yml
- .github/workflows/manual-match-regression.yml
- .github/workflows/property-fuzz-reliability.yml
- .github/workflows/quality-governance.yml
- .github/workflows/quality-integration.yml
- .github/workflows/release-deployment-evidence.yml
- .github/workflows/runtime-reachability-audit.yml
- .github/workflows/security-boundaries.yml
- .github/workflows/tactic-analytics-smoke.yml
- .github/workflows/userscript-artifact-boundary.yml
- .github/workflows/versioned-contracts.yml
- contracts/SLF_AUTOMATIC_RELEASE_POLICY.md
- contracts/SLF_GOVERNANCE.md
- contracts/SLF_WORKFLOW_LIFECYCLE_POLICY.md
- contracts/branches/core-release.md
- contracts/branches/project-manager.md
- contracts/runtime/RELEASE_READINESS_GATE.md
- contracts/runtime/SLF_TASK_RUNTIME.md
- data/quality/quality-gates-v1.json
- data/quality/workflow-inventory-v1.json
- docs/decision_records/DR-013-consolidated-ci-release-workflows.md
- docs/decision_records/INDEX.md
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- src/modules/tactics-presets/tactic-preset-library-panel.js
- tools/test-tactical-situation-diversity.mjs
- tools/validate-quality-governance.mjs
- tools/validate-workflow-inventory.mjs

Approved base commit:
- 39e4a63da8835690f36d054a3440372a7cfa69a1

Approved commit:
- 2b60c4bb6a853eb92c5c85214927d5dd72ab8a99

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.292

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- tests/browser/fixtures/fm2026-header-matches.html
- tests/browser/test_header_matches_layout.py

Approved base commit:
- 7079d47aad4b25d41c51d2e6ff4cb09cc10c3e1d

Approved commit:
- b0caa43b19502efed91cbcf58d9c2de302ef15fa

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.291

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/tactic-preset-library-panel.js
- tests/browser/fixtures/owned-live-match.html
- tests/browser/test_exact_userscript.py

Approved base commit:
- e731c63393fd90b40466e2e4063269c5170a1f7a

Approved commit:
- b60206a24f69a20005be4e951dd939a9f6c76bb0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.290

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- tests/browser/fixtures/fm2026-header-matches.html
- tests/browser/test_header_matches_layout.py

Approved base commit:
- cc4d992dbf666f836405694fa9c7890a72cd6911

Approved commit:
- 5436966636bc5de4a945f54f9a9d2eb1e2ef5021

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.289

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- b8436e2654118fab0d8fd1594719aa2292de1795

Approved commit:
- 128b6fcdf1ef0684c9753bf50a5dc047dd4444f1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.288

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/training-reference-guide.js
- tests/browser/test_fm2026_design_adapter.py

Approved base commit:
- ed5a66f8e85e8952d38afae4477ea1d13a98c78b

Approved commit:
- adcc4d481f2b6a1cdc41c6579f41c878610359fb

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.287

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- tests/browser/test_fm2026_design_adapter.py

Approved base commit:
- ca4c07bd7e1607b420b057c88987e220f2e33a09

Approved commit:
- 088f32e74a664134a7f61e0d87980dbaa2165961

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.286

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- tools/test-tactical-situation-diversity.mjs

Approved base commit:
- 08ff239daedd0849323b774976170755cd999ebb

Approved commit:
- 8d78c05fd2a266782fd629dd1fd48739635b25c3

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.285

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/pull_request_template.md
- .github/workflows/quality-integration.yml
- contracts/SLF_GOVERNANCE.md
- contracts/SLF_MINIMAL_CONFIRMATION_POLICY.md
- contracts/SLF_SCOPE_APPROVAL_POLICY.md
- data/quality/deliberate-execution-contract-v1.json
- data/quality/deliberate-execution-fixtures-v1.json
- data/quality/quality-gates-v1.json
- docs/decision_records/DR-012-canonical-scope-approval-boundary.md
- docs/decision_records/INDEX.md
- docs/quality/deliberate-execution-contract.md
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-main.html
- tests/browser/test_team4_championship_external_layout.py
- tools/test-deliberate-execution-contract.mjs

Approved base commit:
- 4288bdb1bd23fcbeb341c19159da83c77920bcc5

Approved commit:
- c0f5eb20ac0624a64255372d8a01e24f009f1acd

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.284

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js

Approved base commit:
- a5468c3782e79b0705cbadcc326e1e4a558e2abb

Approved commit:
- 777e133842f769a4a831483236ba38e273f81e36

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.283

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/app/ui-layer.js
- tests/browser/fixtures/fm2026-team-tactic.html
- tests/browser/test_team4_tactic_header_selector.py

Approved base commit:
- 86fc477663ad86289c2f518541d476ce2fe66125

Approved commit:
- 45069bdb24991b3ad8b3e40353ff2d160dfe3a32

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.282

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-main.html

Approved base commit:
- c8f45d24f1434827d52485b34c9370247a25e9f8

Approved commit:
- 410909a216ee2e8c4f184da0b7ffc51563dc2269

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.281

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-late-layout.html
- tests/browser/fixtures/fm2026-team-main.html
- tests/browser/test_team_upcoming_late_layout.py

Approved base commit:
- 7c5637ae5dd60099d05e05e97bfb8ee68035528d

Approved commit:
- c2af6296a8ea2e5409b1c7ee3578badd0047d546

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.280

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-late-layout.html
- tests/browser/test_team_upcoming_late_layout.py

Approved base commit:
- 50e83c5ea3f923e1fed7d17bd70638dfea24cdbb

Approved commit:
- 2361f1e7708312b91dd35297d3813c52aca9ba0b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.279

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-late-layout.html
- tests/browser/test_team_upcoming_late_layout.py

Approved base commit:
- 7db419a8e968474a25f844c8a26940dcb83538dc

Approved commit:
- 0341bb662d96a97f33117836980da1761a9ac260

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.278

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-main.html

Approved base commit:
- 84f431e1855ad35a9cf84772c9a6220c72abb27d

Approved commit:
- b2310a5ed3fa73fbcf8e0def5098d87ee1b5edcf

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.277

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/version-badge.js
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-main.html

Approved base commit:
- c32b9153b60b988c8f28325da482a00ff66f7862

Approved commit:
- 319c44d5de29581b3a1d49fbc79e394708b0b048

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.276

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- src/app/bootstrap.js
- tests/browser/fixtures/fm2026-header-matches.html
- tests/browser/test_header_matches_layout.py

Approved base commit:
- 39bd2a17ea1b8bc1079a99ed16b9366833914bfa

Approved commit:
- f633891665ac8b4210c49dedd3977859f9ee152b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.275

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-leadership-upgrade-indicator.js
- tests/browser/fixtures/fm2026-team-main.html

Approved base commit:
- 374600c30d54c5c96191c4648c3e734a8bf36ffe

Approved commit:
- 9cc50b75e142696d31d103f3f3c2101ef076c78c

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.274

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/core/dom-utils.js
- tests/browser/test_match_rendering_compatibility.py

Approved base commit:
- c3f28bed1a1cd625fc3565bcf1574423cfde1f4e

Approved commit:
- 28f0c5e239e0eb4c28fd23b7ff8fee59c740ea97

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.273

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- tests/browser/test_match_rendering_compatibility.py

Approved base commit:
- 20b6986fb8c6531aa5492fa0778f4f568a4f00cc

Approved commit:
- b5609240a27fab89b4da3c463460a473bbc8a515

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.272

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- tests/browser/test_match_rendering_compatibility.py

Approved base commit:
- ea32ca904156d850c437e818297a413e43efae7b

Approved commit:
- 99933bef8143d3a55e240fd0f0cb0f01f77476ce

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.271

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js
- tests/browser/test_match_rendering_compatibility.py

Approved base commit:
- 73741fbdf50265ed5ae14fe27ae4e6b83a2967f7

Approved commit:
- a0594b22fe3c141989e893561f82af212c13a68a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.270

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/pull_request_template.md
- .github/workflows/quality-integration.yml
- data/quality/deliberate-execution-contract-v1.json
- data/quality/deliberate-execution-fixtures-v1.json
- data/quality/quality-gates-v1.json
- docs/quality/deliberate-execution-contract.md
- src/app/bootstrap.js
- tests/browser/test_match_rendering_compatibility.py
- tools/test-deliberate-execution-contract.mjs

Approved base commit:
- 4714601fa0973fea42f1cb70c0216a5942a4ecf8

Approved commit:
- 1a90fd0172f5f0e8eea74431a001670c5b8c804b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.269

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/transfer-history-visible-analysis-cleanup.js
- tests/browser/fixtures/fm2026-transfer-market.html

Approved base commit:
- 7213d1bc682b802471b48b91f829871bd4ad7952

Approved commit:
- e0137c54a8bf26758f9f5bffbf4608c763351800

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.268

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- src/modules/team-management/team4-form-saved-choice-notice.js
- tests/browser/fixtures/fm2026-team-main.html

Approved base commit:
- 41d58f5d12924101eb78ba396f8d58f9c6c8b22a

Approved commit:
- bbf9b3fffa8637988cfaddb288c0b26737ea43d1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.267

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/quality/fm2026-ui-migration-v1.json
- docs/quality/fm2026-ui-migration-audit.md
- src/modules/transfer-analyzer/transfer-tm-profile-guard.js
- tests/browser/test_fm2026_design_adapter.py

Approved base commit:
- a9e01d5e0bb95c35310d3da57a3d39cf4228b17a

Approved commit:
- 68785f9241d02b71223f34514d9d7b7ed4601647

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.266

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/runtime-reachability-review-v1.json
- docs/quality/fm2026-ui-migration.md
- src/modules/team-management/team4-leadership-upgrade-indicator.js
- tests/browser/fixtures/fm2026-team-main.html
- tests/browser/fixtures/fm2026-training.html
- tests/browser/test_fm2026_design_adapter.py

Approved base commit:
- 630ddaac8149698de9a7c357610fec1d008b6d71

Approved commit:
- 1bb932a99cf0eec283875ccee895b7b4b4ea83d7

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.265

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/quality/fm2026-ui-migration.md
- src/app/version-badge.js
- tests/browser/fixtures/fm2026-transfer-history.html
- tests/browser/fixtures/fm2026-transfer-market.html
- tests/browser/test_fm2026_design_adapter.py

Approved base commit:
- b27a9168b4edb052f8edd0611b68e8d70bef69fa

Approved commit:
- f530538d3c8850c0a5811148698c3261557fc136

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.264

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/CODEOWNERS
- .github/dependabot.yml
- .github/pull_request_template.md
- .github/workflows/browser-e2e.yml
- .github/workflows/property-fuzz-reliability.yml
- .github/workflows/quality-governance.yml
- .github/workflows/quality-integration.yml
- .github/workflows/release-deployment-evidence.yml
- .github/workflows/security-boundaries.yml
- .github/workflows/userscript-artifact-boundary.yml
- .github/workflows/versioned-contracts.yml
- data/audit/runtime-reachability-review-v1.json
- data/contracts/README.md
- data/contracts/contract-policy-v1.json
- data/contracts/fixtures-v1.json
- data/contracts/slf-contracts-v1.schema.json
- data/quality/accepted-risks-v1.json
- data/quality/quality-gates-v1.json
- data/quality/reliability-budget-v1.json
- docs/contracts/versioned-data-api-contracts.md
- docs/quality/fm2026-ui-migration.md
- docs/quality/governance-rollout.md
- docs/quality/property-fuzz-mutation-reliability.md
- docs/quality/test-design-review.md
- docs/quality/testing-policy.md
- docs/release/release-deployment-evidence.md
- docs/security/quality-security-control-map.md
- docs/security/threat-model.md
- src/app/version-badge.js
- tests/browser/README.md
- tests/browser/fixtures/finished-match.html
- tests/browser/fixtures/fm2026-owned-live-match.html
- tests/browser/fixtures/foreign-live-match.html
- tests/browser/fixtures/incomplete-match.html
- tests/browser/fixtures/owned-live-match.html
- tests/browser/fixtures/team-tactic.html
- tests/browser/fixtures/transfer-page.html
- tests/browser/requirements.txt
- tests/browser/test_exact_userscript.py
- tests/browser/test_fm2026_design_adapter.py
- tools/generate-release-evidence.mjs
- tools/test-api-adversarial.py
- tools/test-api-contract-compatibility.py
- tools/test-api-fuzz-and-recovery.py
- tools/test-deployment-evidence.py
- tools/test-security-boundaries.mjs
- tools/test-telemetry-properties-and-mutations.mjs
- tools/test-userscript-artifact-boundary.mjs
- tools/test-versioned-contracts.mjs
- tools/validate-quality-governance.mjs
- tools/validate-release-evidence.mjs

Approved base commit:
- e7b0c767c75f160988b7d4cacd1077fdfa048c07

Approved commit:
- 4382ab1441add6f5d8a45d8acf8df19591a02e2f

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.263

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/manual-match-telemetry/event-tracker.js
- tools/test-tactic-telemetry-envelope.mjs

Approved base commit:
- 5137d7ef5645c7312d63f9f4dcaf3f89d389b692

Approved commit:
- 7e2eeb25e295ee81e530bec2423eadc8a72eec09

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.262

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/manual-match-regression.yml

Approved base commit:
- 27f2f9b05a9877e27f6ed634e005f6bb77ede55b

Approved commit:
- f00972d8606d219a32a0aac2d8ae79d79e9af127

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.261

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/manual-match-symbol-review-v1.json
- data/audit/manual-state-envelope-v1.json
- docs/audit/legacy-live-parser-stage5-2026-08-03.md
- src/app/bundle-order.json
- src/core/config.js
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- tools/test-manual-telemetry-legacy-boundary.mjs
- tools/test-manual-match-runtime.mjs
- tools/test-manual-match-state-bridge.mjs
- tools/test-manual-match-workflow.mjs

Approved base commit:
- 4b640fb869ab663b7fa7b826da19a79c37517db3

Approved commit:
- ab47c7e31bdc6bfbf606772c5fe26b64834902c4

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.260

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/manual-match-regression.yml
- .github/workflows/tactic-analytics-smoke.yml
- contracts/branch-map.json
- contracts/branches/strategy-data-recommendations.md

Approved base commit:
- 2fcbde9afb15b5f9b4c2133631e070cf7d0d75ad

Approved commit:
- 61d3ca046d824fd18685def1ee5ccb932d201847

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.259

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/manual-match-symbol-review-v1.json
- data/audit/manual-state-envelope-v1.json
- docs/audit/legacy-live-parser-stage3-2026-08-03.md
- src/core/config.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- tools/test-manual-telemetry-legacy-boundary.mjs

Approved base commit:
- 98d2aeddd5589bf67faeb12aaf7b7eb85d242ad0

Approved commit:
- e2f6c73749eb949d563e9306b16fbb10dc0d4f25

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.258

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/manual-match-symbol-review-v1.json
- data/audit/manual-state-envelope-v1.json
- docs/audit/legacy-live-parser-stage2-2026-08-03.md
- src/app/bundle-order.json
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- tools/test-manual-telemetry-legacy-boundary.mjs

Approved base commit:
- 6441e1792ca78525ba02bd457b94311536c386e2

Approved commit:
- bbbff178bd5f7a4dcdad58332e342055da2bda0a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.257

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- data/audit/manual-match-symbol-review-v1.json
- docs/audit/legacy-live-parser-stage1-2026-08-03.md
- src/core/config.js
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/manual-match-runtime.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/strategy-data-recommendations/recommendation-engine.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- tools/test-manual-telemetry-legacy-boundary.mjs

Approved base commit:
- 5910c7107b6be3b81763fa97b5bac40437021c59

Approved commit:
- f295050b178e868179f2c0395d1ccac7cdc799eb

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.256

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/manual-match-regression.yml
- .github/workflows/runtime-reachability-audit.yml
- data/audit/manual-match-symbol-review-v1.json
- data/audit/manual-state-envelope-v1.json
- data/audit/runtime-reachability-review-v1.json
- docs/audit/manual-match-regression-boundary-2026-08-03.md
- docs/audit/manual-state-envelope-2026-08-03.md
- docs/audit/runtime-reachability-audit-2026-08-03.md
- src/modules/manual-match-telemetry/manual-match-runtime.js
- tools/audit-runtime-reachability.mjs
- tools/test-manual-telemetry-legacy-boundary.mjs
- tools/test-manual-match-state-bridge.mjs
- tools/test-manual-match-workflow.mjs
- tools/test-manual-match-runtime.mjs

Approved base commit:
- 69492a052538cb40f5ad6e0da4b81b0cb3bc17bc

Approved commit:
- ead000cf90b76fc435c97683bd58c677395f2876

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.255

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/tactic-analytics-smoke.yml
- docs/audit/tactical-data-quality-provenance-2026-08-03.md
- docs/operations/tactic-match-outcomes.md
- src/modules/manual-match-telemetry/manual-match-runtime.js
- tools/enrich-tactic-match-outcomes.mjs
- tools/run-tactic-analytics-pipeline.sh
- tools/test-manual-match-runtime.mjs
- tools/test-tactic-match-outcomes.mjs
- tools/test-tactic-telemetry-envelope.mjs
- tools/test-tactical-record-keys.mjs
- vps/api/requirements.txt
- vps/api/test_server.py
- vps/ops/README.md
- vps/ops/deploy-code.sh
- vps/ops/slf-server.service
- vps/ops/test_service_contract.py
- vps/ops/test_verify_api_deployment.py
- vps/ops/verify_api_deployment.py

Approved base commit:
- dee056556ae7b76e2fc4d1d8efca7428d6df2a29

Approved commit:
- 43bc4b2cc0ea19713b3b3d11e8fed6cb38eeedb4

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.254

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/tactic-analytics-smoke.yml
- docs/audit/tactic-telemetry-envelope-v1.md
- src/app/bundle-order.json
- src/modules/manual-match-telemetry/manual-match-runtime.js
- tools/test-manual-match-runtime.mjs

Approved base commit:
- f3d56b1851b4f687442c9cba1859906d0a80a9ba

Approved commit:
- 2f92ca42736b5d10d7c032494617955d27167f48

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.253

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/tactic-analytics-smoke.yml
- data/tactics/tactic-evaluation-contract-v1.json
- docs/audit/tactic-evaluation-contract-v1.md
- docs/operations/tactic-analytics-pipeline.md
- docs/operations/tactic-performance-aggregator.md
- docs/scope/tactics-remaining-stages.md
- src/modules/tactics-presets/preset-storage.js
- tools/aggregate-tactic-performance.mjs
- tools/export-tactic-telemetry.mjs
- tools/generate-tactic-policy-proposals.mjs
- tools/run-tactic-analytics-pipeline.sh
- tools/test-tactic-analytics-pipeline.mjs
- tools/validate-tactic-data-quality.mjs
- vps/api/server.py
- vps/api/test_server.py

Approved base commit:
- 451cc0f0625c9da345edb20fe362e4c730c72a3e

Approved commit:
- 926aa8922d6b7efa8a7e739a8ff107ee38776798

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.252

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/audit/tactic-telemetry-envelope-v1.md
- src/app/bootstrap.js
- src/modules/manual-match-telemetry/event-tracker.js

Approved base commit:
- c2161fdbb5cb04bf1172664015983a2f78885bff

Approved commit:
- c753c33a368599aab4a1b1fa928992c04f9ca070

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.251

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/audit/bold-recommendation-policy-v3.md
- src/modules/tactics-presets/tactic-preset-direction-policy.js

Approved base commit:
- 29841daabf8e9c1c5f799d481efd40f598c0a12c

Approved commit:
- 4860665f690eb01f282220be9b44f0f0f4788446

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.250

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- README.md
- data/tactics/active-preset-inventory-v1.json
- data/tactics/active-preset-inventory-v2.json
- docs/audit/active-tactics-inventory-v1.md
- docs/audit/active-tactics-retune-v2.md
- src/modules/tactics-presets/active-preset-registry.js

Approved base commit:
- 06d701f94806c3e68c87f49621dffe64ea996fdd

Approved commit:
- eeed1504aa18ba92d96b8282bae8efb9bb6cbdc0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.249

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-form-saved-choice-notice.js

Approved base commit:
- 8046fda9a02843f20a697c2bb2ec51a9adb9afcd

Approved commit:
- ed3665b7a8d41cdd210301cb42965a873a63582d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.248

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-form-saved-choice-notice.js

Approved base commit:
- 8a71b284fb2e2b9c8b6b2de17a8e4548b5f1ed24

Approved commit:
- 2f2f4f3b6c2c73dd6b70e60af512ded0c43dee2b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.247

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/team4-form-saved-choice-notice.js

Approved base commit:
- 823e63f4ec37c184f823bdcc3ce32e0aea68b440

Approved commit:
- 4b640debf2a5b704057437fc739e917608bbcf11

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.246

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/audit/rule-decision-44246.md
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/strategy-data-recommendations/current-action-hint-engine.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- vps/ops/PURGE_TACTICAL_DATA.md
- vps/ops/purge_tactical_data.py
- vps/ops/tests/README.md
- vps/ops/tests/__init__.py
- vps/ops/tests/test_purge_tactical_data.py

Approved base commit:
- a49d122f077d62a388dda3b295543aeeb2405777

Approved commit:
- 50fe858c5862e6d1c32fccdf3f1791ec5164039b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.245

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/audit/generator-561-tactic-rebuild-2026-07.md
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js
- vps/exporter-rag/generator_updates.json
- vps/exporter-rag/run_daily_export.sh
- vps/exporter-rag/slf_generator_update_rag.py
- vps/exporter-rag/slf_preset_evidence_561.py
- vps/ops/README.md
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh

Approved base commit:
- 2168d5600901e5a8cccf326762d966c5b4c92345

Approved commit:
- b08a2e513c8c54f174b546b500f76a5992217be0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.244

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bootstrap.js

Approved base commit:
- 9a3bc62de37208d5faa1d42edfb4c4bb96e3b4a0

Approved commit:
- 805a87017db60d4f56573f53461a70ac5209b4e6

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.243

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/tactics-presets/active-preset-registry.js
- src/modules/tactics-presets/tactic-preset-direction-policy.js

Approved base commit:
- eecedc2d90862fb139e6b84195a0915a279355be

Approved commit:
- 4641ae3911888da194516931d943b6135a235a2f

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.242

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js

Approved base commit:
- 2d995734bbb8f9098cfe25caaa4a06c13e62c94d

Approved commit:
- 495634db1b5115f7ce297a24ed63740b39d0a072

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.241

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js

Approved base commit:
- be8a3ab6dc958914139da620db4f4a9d5e68aaa0

Approved commit:
- d2f4de57a0310582c5feef47a653121d46834b9b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.240

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- contracts/branches/knowledge-export-rag.md
- contracts/branches/server-api-operations.md
- docs/architecture/slf-module-dependency-pilot.md
- docs/decision_records/DR-007-public-api-client-key-boundary.md
- docs/decision_records/DR-008-vps-source-control-and-deployment-model.md
- src/modules/strategy-data-recommendations/strategy-data-task-a-ui-extension.js
- vps/exporter-rag/run_daily_export.sh
- vps/ops/README.md
- vps/ops/deploy-code.sh
- vps/ops/rollback-code.sh

Approved base commit:
- 3ddce01b913a28c81cf194a979b44514cc2d9f1f

Approved commit:
- eef7960a3bda046ef453bacc77d9abb92f99c0f2

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.239

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/architecture/slf-module-dependency-pilot.md
- src/app/bundle-order.json
- tools/check-bundle-order.mjs

Approved base commit:
- 5ba3c31b0ce36512097f11ebf75fb712f17a8e4a

Approved commit:
- 196438c34d232ea5100eed28b3336a011b9f655d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.238

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- contracts/SLF_BACKLOG_PROCESS.md
- contracts/SLF_BACKLOG_TASK_CREATION_CONTRACT.md
- contracts/SLF_MINIMAL_CONFIRMATION_POLICY.md
- contracts/branch-map.json
- contracts/global-rules.md
- docs/architecture/slf-module-dependency-pilot.md
- docs/decision_records/DR-010-issues-as-backlog-source.md
- docs/decision_records/DR-011-task-intake-agent.md
- docs/decision_records/INDEX.md
- src/app/bundle-order.json
- tools/check-bundle-order.mjs

Approved base commit:
- c60acece5dcd5198645bec993e149052c6966b84

Approved commit:
- 8a4015b80c92f8b3ca4b0d0936796619f3148af9

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.237

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/architecture/slf-module-dependency-pilot.md
- src/app/bundle-order.json
- tools/check-bundle-order.mjs

Approved base commit:
- ebb260253ce3d335e2084210080e97e12b0d5af8

Approved commit:
- ed9a878fdb9385281da69260221df2a868467ee0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.236

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/training-reference-guide.js

Approved base commit:
- 84303ea5dd0e6e079c3771c49c620b09d64e2513

Approved commit:
- cc0580ba11a2aad87c5c620877e118b4b34560fe

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.235

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/training-reference-guide.js

Approved base commit:
- 70183907d3e856277e0455aec50ecfeab9040478

Approved commit:
- 2050cf91fe8d3e3fb8e8de94679b3e2299b74ee0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.234

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- contracts/SLF_SINGLE_CHAT_UNIVERSAL_AGENT.md
- src/modules/team-management/training-reference-guide.js

Approved base commit:
- fa74f9df61f7fc94ae056943257ebb42c09ec6d2

Approved commit:
- 71f9019b00cc101f9992bbb7ecebd38840791a8e

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.233

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/training-reference-guide.js

Approved base commit:
- 38fc64b5ce189e6b9ac4a8ec6e1e135a91a17c6a

Approved commit:
- 4db748f958d03bc291208b942d79268ecd02aedb

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.232

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/training-reference-guide.js

Approved base commit:
- 39ba5c85fa30eb51619ed9350f151591f2139334

Approved commit:
- b3b269abfcc761ba3c7d10fd0dbb68c14352ba66

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.231

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/training-reference-guide.js

Approved base commit:
- 6bfaaa06eaaf0f726e9f82bda2815eaccd32fc99

Approved commit:
- 26c31c9fe80558d9a9f6c831efbc6b2eed299e5b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.230

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/team-management/training-reference-guide.js

Approved base commit:
- d80bdef715f89a761e92af74fc589404f7b2b9a9

Approved commit:
- 4bb257f6b50cfba4be00253eee2d312f7057e08b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.229

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bundle-order.json
- src/modules/team-management/team4-leadership-upgrade-indicator.js

Approved base commit:
- 595b016dde0383a27a445ac1fc212a20c057e98e

Approved commit:
- 1d0868d8fa6b2d96588291e6a947a538c1b8030b

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.228

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/modules/transfer-analyzer/transfer-history-vps-skip-synced.js
- vps/api/server.py

Approved base commit:
- c904ce5903e4e8bae71cfa16096670f101c16a1d

Approved commit:
- cd9fb193c09f7c5866511df5cf259d287a7a5064

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.227

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- contracts/SLF_AGENT_SYSTEM_SPEC.md
- contracts/SLF_GIT_CONFLICT_STRATEGY.md
- contracts/SLF_ORCHESTRATION_LOOP.md
- contracts/SLF_ORCHESTRATOR_ENGINE.md
- contracts/SLF_SINGLE_CHAT_UNIVERSAL_AGENT.md
- contracts/SLF_STATE_MODEL.md
- src/modules/transfer-analyzer/transfer-history-vps-skip-synced.js

Approved base commit:
- 441d6e7f18f2fc7303c0607f2904d82f943e1e98

Approved commit:
- d2cc6db78b2c45093c9121a3f9e853b5352308c1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.226

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- src/app/bundle-order.json

Approved base commit:
- ed7d22c1a2c1609f7b880edc342cf43cab2a22ce

Approved commit:
- 14a28de72d5b7fee76bf4d2f3ebaeef15e224f23

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.225

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- README.md
- contracts/SLF_GOVERNANCE.md
- contracts/branches/knowledge-export-rag.md
- contracts/branches/server-api-operations.md
- contracts/branches/strategy-data-recommendations.md
- contracts/branches/team-management.md
- contracts/branches/transfer-analyzer.md
- docs/architecture/slf-system-contract.md
- docs/decision_records/DR-007-public-api-client-key-boundary.md
- docs/decision_records/DR-008-vps-source-control-and-deployment-model.md
- docs/decision_records/DR-009-private-vps-api-bearer-credential.md
- docs/decision_records/INDEX.md
- src/app/userscript-header.js
- src/core/config.js
- vps/api/requirements.txt
- vps/api/server.py
- vps/exporter-rag/requirements.txt
- vps/exporter-rag/run_daily_export.sh
- vps/exporter-rag/slf_ai_export.py
- vps/exporter-rag/slf_drive_filter.txt
- vps/exporter-rag/slf_rag_build.py
- vps/ops/slf-server.service

Approved base commit:
- ed4c0dcdee89f7d90d4c10edae38d9e0037e7ef3

Approved commit:
- 7abe668533e8dc32405d5de427f2fde65b392e0f

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.224

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/architecture/slf-system-contract.md
- src/app/ui-layer.js
- src/core/api.js
- src/modules/manual-match-telemetry/event-tracker.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/tactics-presets/preset-storage.js
- src/modules/transfer-analyzer/transfer-market-analyzer.js
- tools/check-bundle-order.mjs

Approved base commit:
- e8f8b61068bb7f65f0441ff048026d1594d5bdf9

Approved commit:
- 5f4c4d708b95d280e84e7b4b28c3138743651b00

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.223

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- contracts/SLF_GOVERNANCE.md
- docs/architecture/slf-system-contract.md
- docs/decision_records/DR-007-public-api-client-key-boundary.md
- docs/decision_records/INDEX.md
- src/app/bootstrap.js
- tools/check-bundle-order.mjs

Approved base commit:
- 48fd0497192dd5ee4c7bcdd48aa6244a97903f43

Approved commit:
- ea50b0ac51536617eff4fdc06ec6e9e500a5e072

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.222

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- docs/architecture/slf-module-dependency-pilot.md
- src/app/bundle-order.json
- tools/check-bundle-order.mjs

Approved base commit:
- 4f412b30d9737724b4cc3de80fbefec55376e6ba

Approved commit:
- 32820185ada25e478e90909e36d6208162724d5d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.221

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/ISSUE_TEMPLATE/slf-backlog-task.md
- contracts/SLF_AGENT_SYSTEM_SPEC.md
- contracts/SLF_BACKLOG_PROCESS.md
- contracts/SLF_GIT_CONFLICT_STRATEGY.md
- contracts/SLF_GOVERNANCE.md
- contracts/branches/core-release.md
- contracts/branches/project-manager.md
- contracts/branches/task-intake.md
- contracts/branches/team-management.md
- docs/decision_records/DR-005-standard-module-handoff.md
- src/app/module-registry.json
- tools/build-latest-userscript.mjs
- tools/check-bundle-order.mjs

Approved base commit:
- 53ae53eb7a664c4a6be9cf63bc1e1cdd72590e37

Approved commit:
- 1baa97914d3e70938955c53ccb25185980c96263

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.220

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- contracts/SLF_GOVERNANCE.md
- contracts/branches/project-manager.md
- contracts/branches/task-intake.md
- docs/architecture/slf-control-plane.md
- docs/decision_records/DR-005-issues-as-backlog-source.md
- docs/decision_records/DR-006-task-intake-agent.md
- src/app/bootstrap.js
- src/app/bundle-order.json
- src/app/userscript-header.js
- src/modules/manual-match-telemetry/snapshot-engine.js
- src/modules/transfer-analyzer/transfer-market-analyzer.js
- tools/build-latest-userscript.mjs
- tools/validate-release-provenance.mjs

Approved base commit:
- 284f0ed75fbcf3fd2cf2ebcecda6c092ba1bdf1e

Approved commit:
- 51b03748c4cd6b1fdd94ac369698f7cf87532631

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.219

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml

Approved base commit:
- e8f5706eedef45a9469d94ba653c34a11681cb92

Approved commit:
- 17c1e7cd7e8677531d4e65b8c13dc2f6af745ea1

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.218

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/build-latest-release.yml
- contracts/SLF_AUTOMATIC_RELEASE_POLICY.md
- contracts/SLF_GOVERNANCE.md
- contracts/branches/core-release.md
- contracts/branches/project-manager.md
- contracts/runtime/SLF_TASK_RUNTIME.md
- docs/decision_records/DR-003-capability-aware-autonomous-execution.md
- docs/decision_records/DR-004-loop-engineering-release-hardening.md
- tools/build-latest-userscript.mjs
- tools/check-bundle-order.mjs
- tools/validate-release-provenance.mjs
- tools/validate-team-management.mjs

Approved base commit:
- 0d20e96520bcc67395303d7d96bd918caabbee67

Approved commit:
- f17a2d2524280a81f09c9462ca13360660e1918d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.

## 4.4.217

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 977b09533f5b4a374d374052b54a0be85cf50cce

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.216

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 5f8ed28f3e41e0109e1788ce4f584e50da20d2d7

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.215

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 03f01e8518f175949bd0d8663c1b898134a891d8

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.214

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- a7030fc80048076ad90e7b2d2d91f3202ee2fdbd

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.213

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d8dffe5a5ecae2aca4a3cf7d5aa854cef78251dd

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.212

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d0a1e99a745e6a03a64557a7450ff6f37b943773

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.211

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 8873ccee0b08bcf956e33dfdaa373ed792c10d54

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.210

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 0aeb7709275fd8c3d40d5febf05ce1876af9706e

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.209

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 717b45ad719a45630fb2218784e768b0d4746089

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.208

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 3332ae3903bb1d24b2b523d090f42d6cdfab47f5

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.207

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 008d8d7a0a8101fb419b14e5af66c57956cbe2ad

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.206

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b6b470ce7f4ad9cc3b79d90ecd93ee48d429c49b

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.205

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d4f20e856d72a95da022a358a1921985dc7dadc4

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.204

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- cad74404df27513e35e5fb9b47a637393df0f815

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.203

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 6245fbc86217426ba824b01a443b2ed464a4b6da

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.202

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 0bf21ea7dc4af90919dc0bb9f1f729f10dfec96e

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.201

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- ac08e1c95c80e962745fe090c6a53decafd4ca91

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.200

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 501b6f76ae12db65eb22c42c77f6f3918ac80c37

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.199

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 604a3383ca4f735699be7b7ec7c8ade6802559fe

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.198

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- c0abe5339fdeeea6cc8243da271119996321777e

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.197

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 5b3b0db533ceda1cdde6dc8e97b2a56bfdb8ad38

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.196

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- e5f2fcd9a0f07aa994dbcc2b83183ff1c9912fff

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.195

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 32728fd1ab8901a97ccb494ad1e0b6d4f19fa0b0

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.194

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 8e99971b430cf13e3fe3628ed576155b0f8b454f

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.193

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 3a7904e29aa8b95df4f669de2ecfd3338376f58c

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.192

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d7dcd3275c4858d82d8033b08c78ca147fc7c58a

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.191

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 73560a08ba20bbd0a7295014234b45af1703583a

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.190

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 6c90e5ca536577ca34fc269f01aacb8d9316e46f

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.189

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d08299a676f1efd95f29ad2de3c3147d8ce9c533

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.188

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d08299a676f1efd95f29ad2de3c3147d8ce9c533

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.187

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 1030f53ef0e6469b90870768fa6c1917b251b736

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.186

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- a5988c9962745a8c3d1b146fad1a37704ca756c9

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.185

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 43e0f61c03583e04f338cf7af2aba4c2c77d1970

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.184

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b8e542d15e43e2f85511e35365d1d1789ef11d39

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.183

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- ddc474e49de1db8bf0a9c233a5f0559b4cba932c

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.182

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- cb9650471e3a96ad93d15450857a5e8bb0053ee0

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.181

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 62f014d8180642e12d139ba8b97db189b0169d3b

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.180

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 455591144a1de69970c1dd0b4bd2bfed5c5dbcf4

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.179

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 3928852419a9bfc5a1ee9069397ca9fe217c43d5

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.178

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b93e4101eccd777a5ae998199d41553806f6f152

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.177

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 3e62177dbed23f7bb0b78330fe9d38b8061f87e6

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.176

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 7d65aaa3f9820115c7ad3108848ba973b17ed5df

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.175

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- f76faecdbd19bfb5c5b11f5ab8565de07d8597a8

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.174

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- cab714d909745f65e71e524cf73b5722582f89e5

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.173

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d5ff594f54cc4240ec08c1098b087b704c0ef9c4

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.172

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- a05559c98539517ceb420d2a198f9167da0268e9

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.171

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b33cb16969dfd8ef87c7b29bb8fa4c7235247efa

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.170

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- a89679a143f1feebbd4ad4eab050fa4d8aae7077

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.169

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 6c3cfe986f3b7ec2c5af1a1d96414f00ee88f4f8

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.168

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 1143d1d0d8329eb445aeac6fc4e81ded6023cb9a

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.167

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 84b8c371884a6d790072d16171a50f739b3f14fa

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.166

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- baa84098d72cfbf556662352cf774024b6546b11

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.165

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 4ebbd6009a5d89501b792d407b386b76a110ac24

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.164

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- c8a8774d7eb1ccf90bc65b598ed326641e25c244

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.163

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 1eaddd0cab1c6c7463b1d288a18a0ac0dbae0cbc

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.162

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- ea0d548c72dea2c462481434b1ad8e43cb6dcd28

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.161

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 4236190613083dc4642b3bc9824d0c232730b98d

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.160

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 92780d177a7695fc7bfb37fc129f97d17607194f

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.159

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 1f4650383f9f40750625060dc0d6b3c86550605f

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.158

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 7bb5dc915c6ff3cfc96b38e30686473925033fb7

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.157

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 0060868afe23cbc841fd3a97647ef49fd61e6f5c

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.156

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 110b6a0f1390edac1c2f0634e4db8ab160ff973a

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.155

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- f84f4404b01896d5a335b27f22b69064dadc9a0a

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.154

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- eba7a690a40200ff9078542f4075b8f0fd767b7b

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.153

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 2e7919fe810147d27faed20ecf586541e19e0070

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.152

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 5d936598b60df80749dcdcf293f38850f942bf3c

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.151

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- ae06fabaebe8f506b2f6c05cd660f8e1116bdbcc

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.150

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 36fb35e126e8074ecb2ba3a12a3524d76f0a4604

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.149

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- c36070b78aed61464190c7e4fdb23fa20577dc76

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.148

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 413737bf6d8e79a054e60e219a91757986269669

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.147

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b8447fdc4c9f853898ab7dbbedd7acfd9edca993

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.146

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 62f3184bd407dbb891f0bb93fe30521d4a35e967

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.145

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b6d52ba8567d4f2af20a8ddb31bddd6686bde873

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.144

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- da38cbb3760e64fee42a9e0dc8699eff3cd99cac

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.143

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 892581e2dc34e490aeb22d50e4240bf25ee6887b

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.142

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 135edc26ff6d1739aceaac32013adf840a05f976

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.141

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 1bfb013f87673842bf77b1bca3d1081ff072fe77

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.140

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 705a16be887b6d07206c342fee8fbea5cb73917e

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.139

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- abe986a752ef3258580d7116e84af442a5c6c6ca

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.138

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 8ce460fddcf0c28c3651bbe22985685225e7d796

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.137

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- eeae203d1636376ffaccb4f97d798d91c2c68536

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.136

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 47ca7ea9d926e2d08d3d3434304656b1656fdcf4

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.135

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- edee9a8756b1f9354dc2820dbb16bc05321adce2

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.134

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b3af331058df824a87502480d64e250651dd3b6b

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.133

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- c427aa10e6dc1dbeb2db1bef6075e0c26e44bfca

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.132

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 0681c9f3b7661ec4e9ab3dd76d8d2d6caf97799d

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.131

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- d6ea15732a16dd3bf3988ece0130f4e0e4ac3324

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.130

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- b9663c6b8d209a58783519a9e7692e1953379b48

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.129

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- eae0f8160a70dd82bc366a4bed8c1bff8ad1b9cf

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.128

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 61eb93e1848e4d5d20a015d9a80b6483dc090a24

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.127

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 9cbe41949b0db61495325cc038d234a4ac145cf9

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.126

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 57e22d2d2a793e0608603194290b2a2116168186

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.125

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 6c864b91b8cd305a957c1ad81a76889c66ef7699

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.124

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 53a19fe7b066c702cd126972129cad8b6f6dcb82

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.123

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 750f357abd016e33caed0de9d8fff7924c2181b3

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.122

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- e24763591beb9c3b0f470263a0cf51bec8de90fa

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.121

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 209d0909b46e21e7f6d0386772e12179f52541da

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.120

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 5984d0d6ff7f9ff30c7b8c5b5c86382eef4b1a84

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.119

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 9c7085404983d7a4cae48a1bce94a4c0fe584c69

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.118

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 4c3617361f908d175d0b2e248423ee888cffc3cc

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.117

### Automatic latest-only build
- Built the latest Tampermonkey userscript from the current main branch.

Changed files:
- src/**

Approved commit:
- 138c92d90049fc5cb5ad383b57c3ec5b9ddc29e3

Source branch:
- main

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

Safety notes:
- No manual release-note input was provided; this entry was generated by the latest-only build workflow.

## 4.4.116

### strategy-data
- Simplified parser panel into manual analytics-first flow.

Changed files:
- src/app/ui-layer.js

Approved commit:
- 16b729c5581baaf8619d9e09c6146d47cfaee192

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.115

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- fc59841caf424610a648d308884e947d4cfd14ec

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.114

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 1e729df5de8bb097274f052d5df10c5d56e787c0

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.113

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 70b14d7677d19b64b96f0891178a954b3c910b11

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.112

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 2c59c692e1e70fb9f72a7c431b61d729c425b667

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.111

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 7482ad4a04903f1e345fcccad0e2261df0e74bcd

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.110

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 72535e883610fb42db071084ac369c441d476074

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.109

### team-management
- No module release notes provided.

Changed files:
- src/app/bootstrap.js
- src/app/bundle-order.json

Approved commit:
- f41e4d1b8a6e9c73b2d7f54a1e5bc9d63a7e821f

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.108

### Module change
- Restrict SLF Training Profiles panel to /train.php without query string

Changed files:
- src/modules/team-management/training-reference-guide.js

Approved commit:
- 6de2b48aef2684c1ef5c1aedfc5319e6b5b36e1d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.107

### team-management
- No module release notes provided.

Changed files:
- src/app/bundle-order.json

Approved commit:
- 932c90a634c532beada71af6019997d281c9147e

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.106

### team-management
- No module release notes provided.

Changed files:
- src/modules/team-management/team-loan-limit-helper.js

Approved commit:
- 7071210e1eef38046f634abcfdc5703623b1556a

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.105

### team-management
- No module release notes provided.

Changed files:
- src/modules/team-management/team-loan-limit-helper.js

Approved commit:
- b71f8c9e4a6d2f13c5e8a7b9d4f1c2e6a3b5d7f8

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.104

### team-management
- No module release notes provided.

Changed files:
- src/modules/team-management/team-loan-limit-helper.js

Approved commit:
- 8e8f2c5a4f1b7d3c9a6e41f7c2d9b8e5f3a1c7d4

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.103

### team-management
- Updated Team4 real-career status column header from 'обновить' to 'ТМ'.
- Increased icon size, contrast and alignment for better visibility.
- Preserved existing status calculations and tooltip behavior.

Changed files:
- src/modules/team-management/team4-real-career-arrow-ui-fix.js

Approved commit:
- 026cf96766017f7c97fb85bdbf975873e54f7372

Source branch:
- team-management

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.102

### team-management
- Team4 real-career status column now uses compact arrows/icons instead of text badges.
- Table becomes visually cleaner and closer to native SLF indicators.
- Existing real-career status calculations and tooltips are preserved.

Changed files:
- src/modules/team-management/team4-real-career-arrow-ui-fix.js
- src/app/bundle-order.json

Approved commit:
- 04d32cdf9a76c531a61d2fd77d9bca62e4b55400

Source branch:
- team-management

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.101

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 10bec0d771f8e26fb546d8376cf1a15aa00d3582

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.100

### core-release
- No module release notes provided.

Changed files:
- src/app/bundle-order.json

Approved commit:
- 5f2a8ebaed40a89f043e4c9357d1cefc26373f7d

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.99

### core-release
- No module release notes provided.

Changed files:
- src/app/bundle-order.json

Approved commit:
- 3ed0cad8e663effdb7b6dc36c78b2786262951d0

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.98

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 2f228fe102e53edac394edad9fc366cff1fc253f

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.97

### core-release
- No module release notes provided.

Changed files:
- src/app/bundle-order.json

Approved commit:
- f17d659529b3b1fe5c6ac61b872304b2d671f600

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order/module-registry changes needed: NO

## 4.4.96

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- f17d659529b3b1fe5c6ac61b872304b2d671f600

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.95

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 2bcb3fbad58c5d6da9182f36e0b4b8b5713ce676

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.94

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 5452983b78789433b7e617ca10e10b935b078109

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.93

### Release notes
- No module release notes provided.

Changed files:
- No changed files provided.

Approved commit:
- 7c7ef21d96aaf30f67751788c63d002b39a53c95

Compatibility / storage:
- Cache/schema/storage keys changed: UNKNOWN
- Bundle-order/module-registry changes needed: UNKNOWN

## 4.4.92

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.91

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.90

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.89

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.88

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.87

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.86

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.85

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.84

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.83

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.82

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.81

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.80

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.79

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.78

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.77

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.76

- Integrated approved Team Management alter-minutes season/player matching fix.

## 4.4.75

- Integrated approved team-management module release from `c93da71006691ab93b96b3297f26c04ee35a7d4e`.

## 4.4.74

- Integrated approved Team Management module release from `ddb02d3b587abd0c4e56ece214a8717a58ceaede`.
- Fixed Team4 tooltip linking for alter current-season minutes.
- Added runtime version export so `SLF.scriptVersion` and `SLF.versionInfo` report `4.4.74`.

## 4.4.73

- Integrated approved Team Management module release from `a50700c8ea13a309ef935292f7f3d40f60234b1e`.
- Added alter.php current-season minutes bridge for Team4 tooltip data.
- Preserved approved module business logic without reinterpretation.
- Expected acceptance: alterId/playerId `5024317` shows `MIN 1813` in Team4 tooltip after alter.php cache sync.

## 4.4.72

- Bootstrap GitHub/Tampermonkey release channel.

## 4.4.72 - canonical baseline import

- Imported `SLF_Tactics_Helper_4_4_72_tactics_release.txt` as the canonical baseline.
- Created GitHub/Tampermonkey release files:
  - `releases/latest.user.js`
  - `releases/latest.meta.js`
  - `releases/SLF_4_4_72.user.js`
- Added `data/version.json`.
- Split baseline source into `src/core`, `src/app`, and `src/modules` according to the SLF branch contracts.
- Added build-based fallback flow through `tools/build-userscript.mjs` and `.github/workflows/build-release.yml`.
- No module business logic changed.
- Baseline SHA-256: `018d49a3e71d7e0ce3d154ff01ce9ced8eaa737cd475046ed5ba6152b7feb2f3`.

## Repository setup

- Added stable branch contracts.
- Added module release manifest folders.
- Added GitHub/Tampermonkey release-channel structure.
