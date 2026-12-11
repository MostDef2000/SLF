# Changelog

## 4.4.404

### Automatic latest-only build
- Built deterministic latest-only artifacts from the approved source commit.

Changed files:
- .github/workflows/quality-integration.yml
- data/audit/runtime-reachability-review-v1.json
- data/quality/reliability-budget-v1.json
- specs/499-manual-form-training/plan.md
- specs/499-manual-form-training/spec.md
- specs/499-manual-form-training/tasks.md
- src/app/bundle-order.json
- src/modules/team-management/manual-form-training.js
- src/modules/team-management/team4-form-saved-choice-notice.js
- src/modules/team-management/weekly-form-training.js
- tests/browser/test_exact_userscript.py
- tests/test-manual-form-training.mjs
- tools/build-latest-userscript.mjs

Approved base commit:
- 241b2fad0a0720829209f639005b6d1c086e3a69

Approved commit:
- b4d1ab63a6e534d0629d7f302214bc144c6eb829

Compatibility / storage:
- Cache/schema/storage keys changed: NO
- Bundle-order changes needed: NO

Safety notes:
- Generated artifacts are workflow outputs and must not be edited manually.
