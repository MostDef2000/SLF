# SLF Project Adapter

SLF (MostDef2000/SLF) is a Tampermonkey userscript (`src/**`) plus a Flask API and
exporter/RAG service (`vps/api/**`, `vps/exporter-rag/**`, `vps/ops/**`); live data and
secrets stay on the VPS, never in Git.

The global unified delivery contract applies on top. This is a thin adapter: project
invariants only; it does not restate or loosen the global rules.

## Release model
`SLF Release` (`.github/workflows/build-latest-release.yml`) builds deterministic
latest-only artifacts from `src/**` and publishes them to the generated `release`
branch; the Tampermonkey update URL depends on `release`. `main` carries the same
generated state periodically (one-time synchronization after the 2026-12-11 history
reset) — routine releases update only `release`. Version policy: latest-only, no
archive files.

## Deploy gate
`SLF VPS Deploy` is workflow_dispatch only, with a full 40-hex SHA that must be an
ancestor of `origin/main` and have a green `quality-integration` push run on that exact
SHA (`deploy confirmed` input).

## Canonical sources
`contracts/SLF_GOVERNANCE.md` · `contracts/SLF_SCOPE_APPROVAL_POLICY.md` ·
`contracts/SLF_MINIMAL_CONFIRMATION_POLICY.md` · `contracts/runtime/SLF_TASK_RUNTIME.md` ·
`docs/quality/deliberate-execution-contract.md` · `docs/decision_records/INDEX.md` ·
`specs/README.md`
