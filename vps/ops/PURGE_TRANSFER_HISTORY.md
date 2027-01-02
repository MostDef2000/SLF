# #525 — Permanent purge of the retired `transfer_history` archive (no backup)

## Purpose and boundaries

The `transfer_history` collection is retired (issue #525): the API no longer
accepts or serves it and the exporter no longer reads it. This tool removes
the three remaining production artifacts, permanently and **without any
backup, archive or quarantine copy** (owner decision: archive purge without
backup). Deletion is irreversible; do not run apply on uncertainty.

Exact targets — these three files, nothing recursive, nothing else:

1. `/opt/slf/slf-server/data/transfer_history.json` — retired source archive
2. `/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/cache/transfer_history.json` — exporter cache copy
3. `/var/www/html/slf_ai/data/transfer_market_summary.json` — public summary derived from the archive

The tool never touches any other collection (e.g. `match_results_v2`,
`preset_events_v2`, `preset_effects_v2`, `match_snapshots_v2`, scanner temp
collections), never deletes directories, and never deletes the Google Drive
folder `SLF AI RAG/current` (that folder is the live RAG export root — see
"Google Drive" below).

## Preview (default, read-only)

Safe to run anytime, as any user; performs no writes, no service changes, no
export and no backup:

```bash
python3 /opt/SLF/vps/ops/purge_transfer_history.py \
  --preview-out /root/transfer-history-preview.json
```

The preview binds, per target, the canonical path, existence, byte length,
SHA-256 and representation/schema (for the JSON source: parsed record
count), plus a deterministic removal-identity digest binding the parsed
bytes (index + per-record SHA-256, so a same-count byte change still
changes the digest). Cache and summary are bound separately, including the
confirmed presence/absence of other `transfer*` sibling files in each
target directory and of the secondary public artifacts
(`manifest.json`, `data/analytics_summary.json`). It also pins the SHA-256
of every other file in the source data directory (protected collections)
and reads the `DEPLOYED_GIT_COMMIT` markers when present. Counts and bytes
are the actual live values from this read — never historical estimates.

Output is one JSON report containing only metadata/digests (no raw
records), the frozen `manifest` (`slf_cleanup_preview_manifest_v1` via
`cleanup_guard.py`, extended with the target/protected/deployed bindings)
and its `manifestDigest`. `--preview-out` writes that manifest to a file;
keep it outside the data directory (e.g. `/root/...`).

## Apply

Apply is bound to the frozen preview. First deploy the reviewed API +
exporter-rag commits that retire `transfer_history` (separately approved
deploy process), then run a **fresh** preview immediately before apply —
telemetry landing in protected collections between preview and apply is a
legitimate reason for the preflight to refuse, in which case re-preview.

```bash
python3 /opt/SLF/vps/ops/purge_transfer_history.py \
  --apply \
  --ack-permanent-deletion \
  --preview-manifest /root/transfer-history-preview.json \
  --confirm-manifest-digest MANIFEST_DIGEST_FROM_PREVIEW \
  --expected-deployed-commit <40-hex-commit-both-markers-must-match>
```

Mandatory for apply: `--ack-permanent-deletion` (explicit
permanent-deletion acknowledgement) and `--confirm-manifest-digest`
(exact digest printed by the preview that produced the manifest).
`--preview-manifest` is **optional**: without it, the same invocation's
fresh preview manifest is used. `--expected-deployed-commit <40-hex>` is
**mandatory for production apply** (not for preview, and not in
test-override mode): both `DEPLOYED_GIT_COMMIT` markers must exist as
regular non-symlink files with valid 40-hex content equal to it —
missing/malformed/mismatched markers abort before any data or service
mutation. Production apply additionally requires root, the canonical
production paths above, non-symlink regular files, and a live API
retirement probe (below).

Sequence (lock → quiesce → verify → delete → verify → restart → export):

1. prints the current preview JSON (and writes `--preview-out` if given);
2. validates the frozen manifest's tool, schema, exact target set and
   no-backup disposition;
3. production gates before touching data or service: both deployed
   markers must be regular non-symlink 40-hex files equal to
   `--expected-deployed-commit`, and a live API retirement probe must
   pass — `SLF_API_TOKEN` is read from
   `/opt/slf/slf-server/slf_api.env` (`SLF_API_TOKEN=...`, falling back to
   the `SLF_API_TOKEN` environment variable), then
   `GET <api-base>/api/transfer_history` (default
   `http://127.0.0.1:5000`, `--api-base` override allowed for tests) with
   `Authorization: Bearer <token>` must return HTTP 400 (the retired
   exact name). Any other status, network error or missing token aborts
   before deletion. In test-override mode the probe runs only when
   `--api-base` is given explicitly (e.g. pointing at a local stub);
   then the same HTTP-400 rule applies;
4. takes an exclusive non-blocking **advisory** lock
   (`/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/.purge_transfer_history.lock`)
   and refuses if an exporter **or deploy** process is already running
   (`run_daily_export.sh`, `slf_ai_export.py`, `deploy-code.sh`,
   `slf-deploy-launcher` in `/proc` cmdlines) — do not run a deploy or
   export concurrently with apply. The lock is advisory only (it is not
   shared with cron/deploy); production safety comes from the deployed
   markers + API probe + service quiescence, not from the lock alone.
   The concurrency scan is re-run immediately before the export wrapper
   as well as before stopping the service;
5. determines the `slf-server.service` state fail-closed (an undeterminable
   state aborts before anything is written) and stops the service if active;
6. while quiesced, reruns the complete immutable preflight: fresh read of
   every target, SHA-256/size/record-count/representation and
   removal-identity digest compared against the frozen manifest, deployed
   `DEPLOYED_GIT_COMMIT` markers compared against the preview, and the
   pinned protected collections in the source data directory compared
   byte-for-byte. **Any** change — including a same-count byte change, a
   missing/extra target, a symlink, or a digest mismatch — aborts with
   nothing deleted;
7. deletes only the three individually validated files, one by one
   (no recursive removal, no backup);
8. verifies physical absence of all three targets and that protected files
   in all three target directories are unchanged, still while quiesced;
9. restarts the previously-active service and verifies
   `systemctl is-active` — on **every** path after a stop was attempted
   (success and error). The `systemctl start` result is captured; if the
   main operation failed **and** restart/health verification also failed,
   the raised error preserves the original failure details **and**
   reports the service-recovery failure (neither is masked). If the main
   operation succeeded but restart/health fails, the run is a non-zero
   failure. The report carries `serviceRestart` (attempted, returncode,
   active, healthVerified, error), `serviceHealthVerified` and
   `serviceRecoveryError`;
10. re-runs the concurrency scan, then runs the normal export wrapper
    (`/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/run_daily_export.sh`);
11. verifies post-export (all required, any failure is non-zero
    `ok: false`): all three targets still absent, the public summary
    absent, `manifest.json` **exists and parses as JSON**, has no
    `transferMarketSummary` file key and no
    `collectionCounts.transfer_history` (and no other
    `transfer_history`/`transfer_market_summary` reference), and
    `data/analytics_summary.json` **exists and parses as JSON** with no
    `transfer_history` collection. Missing/unparseable
    `manifest.json`/`analytics_summary.json` fails — a bogus export
    exiting 0 is not success. Drive evidence is reported honestly from
    the wrapper output (see below).

Only a fully green run prints `"ok": true`. A failure at the export or
verification step after deletion is reported as incomplete recovery with a
non-zero exit — never as success.

## Failure and recovery limits

- **No transactional rollback exists.** No backup is created, so deleted
  files cannot be restored by this tool. If deletion fails part-way, the
  tool reports exactly which targets were deleted and which remain
  (`deleted` / `remaining` in the error report) and exits non-zero; the
  service restart + health verification still runs on that path.
- Service restart/health verification runs on **every** path after a stop
  was attempted. If the main operation failed and recovery also failed,
  the error preserves both (original failure + `serviceRecoveryError` /
  `serviceRestart` in the report); if the main operation succeeded but
  restart/health fails, the run fails non-zero.
- Preflight failures (drift, digest mismatch, missing/symlink target,
  unknown service state, concurrent export/deploy, changed/missing/
  malformed deployed marker, missing `--expected-deployed-commit`, API
  probe not returning HTTP 400) delete nothing; run a fresh preview and
  re-apply.
- If the export wrapper fails after deletion, the three files are already
  gone permanently. Fix the exporter/deploy state, rerun
  `run_daily_export.sh` manually, and verify the post-export conditions
  above by hand. The retired API/exporter code cannot recreate
  `transfer_history` (the collection name is rejected), so a rerun of the
  export is safe.
- Code merge of this tool does not itself deploy or erase production data.

## Google Drive

No Drive folder is deleted. `run_daily_export.sh` ends with
`rclone sync` of `/var/www/html/slf_ai` to `gdrive:"SLF AI RAG/current"`
(filtered by `slf_drive_filter.txt`, which includes `/data/**`), so once
the exporter stops producing `transfer_market_summary.json`, the stale
summary disappears from the mirror on the next sync. The wrapper treats a
missing `rclone` binary as a warning (`WARN: rclone not found; Google
Drive sync skipped`) and still exits 0 — therefore wrapper success alone
is **not** proof of Drive reconciliation. The apply report includes the
wrapper-reported evidence (`wrapperReportedSyncCompleted` /
`wrapperReportedRcloneMissing`, `rclonePresent`); confirm the mirror
independently (e.g. `rclone ls gdrive:"SLF AI RAG/current/data"` shows no
`transfer_market_summary.json`) before closing issue #525. Historical
Drive folders outside `current` are untouched.

## Test override (not for production)

`testOverride` is true **only** when **all three** resolved targets differ
from their canonical production paths: `--root DIR` (re-roots the canonical
layout under a scratch directory: `DIR/opt/slf/...`,
`DIR/opt/slf_ai_exporter_v2/...`, `DIR/var/www/...`), or
`--source-path` / `--cache-path` / `--summary-path` overrides, provided
every resolved target ends up non-canonical. Only then are the root-user
and service-control requirements waived (service control is reported as
`skipped-test-override`). If any target override/root was supplied but the
resolved set is **mixed** (some targets canonical, some not — e.g.
`--source-path /tmp/decoy.json` alone, which leaves the other two targets
at their canonical production paths), the tool **refuses outright** before
anything else. `--root /` and explicit canonical-path overrides resolve to
the canonical production paths, so they are **not** overrides:
`testOverride` stays false and the production gates apply.

`testOverride` is **never** derived from `--lock-file`,
`--api-deployed-marker` / `--exporter-deployed-marker`,
`--export-command`, `--expected-deployed-commit`, `--api-base`, or any
other non-target flag. In particular `--lock-file /tmp/x` with canonical
targets does **not** set `testOverride` and does **not** disable the
service stop/restart or the deployed-revision/API-probe gates.
`--api-deployed-marker`, `--exporter-deployed-marker`, `--lock-file` and
`--export-command` remain usable path overrides, but on their own they
keep production semantics. Inside apply, when `testOverride` is false all
three resolved targets must equal the canonical paths exactly (otherwise
apply refuses), and the root + canonical-path + service-quiescence guards
run. Defense-in-depth: inside apply, `testOverride=true` with any resolved
target equal to a canonical production path is refused — the root-user
check is never waived while any target is canonical. In test-override
mode the API probe runs only when `--api-base` is given explicitly. Never
use an override on production.

## Validation

```bash
python3 -m py_compile vps/ops/purge_transfer_history.py
python3 -m unittest discover -s vps/ops/tests -p 'test_purge_transfer_history.py' -v
```
