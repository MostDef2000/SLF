# Changelog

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

