# DR-014 — Sanitization and history reset

Status: Active
Date: 2026-12-11

## Decision

The repository is sanitized of confidential/infra literals in the working tree and its published history is reset to a new baseline. Historical commits that predate the reset stay reachable only through residual Git refs until GitHub Support purges them; they are not part of the new canonical history.

This record is the boundary annotation for every pre-reset SHA citation in the repository. It states the facts and the residual surface; it does not rewrite earlier records.

## Verified fact — historical bearer values rejected at the live edge

The two historical 64-character bearer values that appeared in pre-reset history are rejected by the live edge: `HTTP 401` with body `{"error":"Unauthorized"}` on `https://slf-api.mostdef.ru/api/*`, tested 2026-12-11.

This is evidence of rejection at the tested edge. It is NOT proof of universal revocation: the values could still be accepted by another endpoint, a stale backup, a cached credential, or a service that shares the same secret store. Treat them as compromised-but-rejected-at-the-edge, never as safe.

## Gitleaks evidence on the new history

The new history is scanned with the pinned gitleaks v8.30.1 under two policies:

- the candidate CI policy (the `GITLEAKS_CONFIG_TOML` carried by `.github/workflows/quality-integration.yml`) yields **zero findings**;
- an independent default-rules scan yields **exactly one finding**: an adjudicated false positive — `generic-api-key` at `vps/exporter-rag/slf_preset_evidence_561.py`, where the public collection name `match_results_v2` is passed to `fetch_collection` next to the token argument (adjudicated 2026-10-05 in #302, re-adjudicated for this reset in #503). The exception is bound to the baseline commit, the `generic-api-key` rule, the exact path and the exact value; a different secret at the same path, and any repeat of the call at a later commit, remains detectable.

Acceptance wording: **one adjudicated false positive, zero unadjudicated findings** — not "zero raw findings". The scanner version, binary hash, candidate commit IDs and the policy digest are recorded in the cutover manifest and the reset RUNBOOK evidence at execution time.

## History reset mechanics

The working-tree sanitization (this record's PRs) lands on `main` first. The reset then rebuilds the published history in three stages, executed once:

- **S1 — publication baseline root:** a fresh root commit whose tree is the sanitized post-merge `main` tree, with `CHANGELOG.md` reduced to the header so the release builder can generate the 4.4.404 entry.
- **S2 — sanitization delta:** one real, reviewed delta on the baseline: the historical gitleaks allowlist block is removed from CI (the scan itself stays; the fresh history has no findings) and this record's reset annotation is appended to DR-009. Its non-empty file list is the reviewed source delta for the publication.
- **S3 — publication commit:** built by the repository's own release flow (`build-latest-userscript` with `APPROVED_BASE_COMMIT=S1`, `APPROVED_COMMIT=S2`, `TARGET_VERSION=4.4.404`; evidence generated and validated; artifact bytes identical to the published 4.4.404). Commit subject: `release: publish SLF 4.4.404 latest-only`.

`main` and `release` are synchronized once at S3; routine releases after that update only `release`, while `main` stays the source state per DR-002 and DR-013. Historical SHA citations inside the reset commits are not rewritten: S2's delta references only the S1/S2 identifiers in the generated release metadata, and all earlier citations remain pre-reset records per the section below.

## Historical citations remain pre-reset records

SHA citations in DR-001 through DR-013, `specs/499`, and `data/quality/quality-gates-v1.json` refer to pre-reset commits. They are historical records, not current pointers: after the reset those SHAs are not ancestors of the new `main`. This record is their boundary annotation. Do not rewrite those documents to chase the reset.

## Residual surface

- **PR head refs** keep the old commits reachable until a GitHub Support purge removes them (`refs/pull/*/head` survives a history rewrite).
- **Issues and PRs content audit** remains open: pasted content in Issues/PR comments is not touched by a Git history reset.
- **VPS `DEPLOYED_GIT_COMMIT` markers** become stale: they point at pre-reset SHAs after the reset.
- **Post-reset redispatch of a pre-reset SHA** fails the `origin/main` ancestry gate in the deploy workflow. The on-box launcher backup rollback path must therefore be verified before the next deploy.
- No secret values are recorded in this document or anywhere in the repository.
