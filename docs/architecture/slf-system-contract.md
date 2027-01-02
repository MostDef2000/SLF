# SLF System Contract v1

Version: 1.4.0

Status: Active

Owner: SLF Project Manager Agent

Scope: VPS API, export, RAG build, Google Drive mirror, runtime knowledge boundaries

Source of truth: `main` for deployable source and contracts, VPS for live data and generated artifacts

## 1. Purpose

This document records the current SLF runtime architecture across the repository and VPS.

It exists so that the Project Manager Agent can start any future SLF conversation with the correct assumptions about:

- where SLF data is collected and stored;
- how RAG artifacts are derived;
- how Google Drive is used;
- what is allowed for runtime userscript access;
- which layers are authoritative and which layers are mirrors.

This is an architecture and operations contract. It is not a runtime source file and does not require a Tampermonkey release build when updated.

## 2. Current architecture

```text
SLF System = 4 layers

1. Data Collection Layer (VPS)
   - Flask API server and JSON storage
   - source collections for matches, presets, players, wiki, tactics (transfer_history retired in #525; transfer analysis is live-only in the userscript)

2. Enrichment Layer (RAG Builder)
   - deterministic export-time derivation
   - creates rule extracts, forum notes, match evidence, tactical cases, search index, runtime knowledge pack

3. Storage Layer
   - public static export under /var/www/html/slf_ai
   - browser/API readable by stable HTTP paths

4. Distribution Layer
   - Google Drive mirror via rclone
   - AI-readable external mirror for ChatGPT connector access
```

Canonical flow:

```text
SLF userscript / parser
→ VPS API storage
→ slf_ai_export.py
→ /var/www/html/slf_ai/data/*
→ slf_rag_build.py
→ /var/www/html/slf_ai/rag/* and /tactics/*
→ rclone sync
→ Google Drive / SLF AI RAG / current
```

## 3. Source ownership and VPS paths

`MostDef2000/SLF` is the source of truth for deployable VPS code. The VPS is the source of truth for live SLF data, environment values, operational scheduler state, and generated export artifacts.

Canonical source mapping:

| Repository path | Current VPS path |
|---|---|
| `vps/api/server.py` | `/opt/slf/slf-server/server.py` |
| `vps/api/requirements.txt` | API virtual environment dependencies |
| `vps/exporter-rag/slf_ai_export.py` | `/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/slf_ai_export.py` |
| `vps/exporter-rag/slf_rag_build.py` | `/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/slf_rag_build.py` |
| `vps/exporter-rag/run_daily_export.sh` | `/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/run_daily_export.sh` |
| `vps/exporter-rag/slf_drive_filter.txt` | `/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/slf_drive_filter.txt` |
| `vps/exporter-rag/requirements.txt` | exporter virtual environment dependencies |
| `vps/ops/slf-server.service` | `/etc/systemd/system/slf-server.service` |

Known active paths:

```text
/opt/slf/slf-server/server.py
/opt/slf/slf-server/data/*.json
/opt/slf/slf-server/forum_faq/
/opt/slf/slf-server/slf_api.env
/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/slf_ai_export.py
/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/slf_rag_build.py
/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/run_daily_export.sh
/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/slf_drive_filter.txt
/var/www/html/slf_ai/
```

The imported repository files are a verified `legacy pre-git baseline`. They do not yet identify the deployed Git revision because no Git-backed deployment has been performed. Deployment and rollback are manual and require separate operational approval; their current boundaries are defined in `contracts/branches/server-api-operations.md`, `contracts/branches/knowledge-export-rag.md`, and proposed DR-008.

The PM must treat the mapping and paths above as the active architecture unless a newer inventory proves otherwise. `slf_api.env`, live data, forum content, virtual environments, cron configuration, rclone credentials, logs, backups, and generated exports must remain outside Git.

## 4. API and storage contract

The API server is the storage/API backend. Data sensitivity is determined by endpoint behavior and authorization. The shared bearer credential is a coarse access boundary, not per-user identity or fine-grained authorization.

Current model:

```text
Flask API server:
  /opt/slf/slf-server/server.py

Data storage:
  /opt/slf/slf-server/data/{collection}.json

Forum FAQ storage:
  /opt/slf/slf-server/forum_faq/index.json
  /opt/slf/slf-server/forum_faq/active/*.md
```

Known collections:

```text
match_results_v2
match_snapshots_v2
preset_events_v2
preset_effects_v2
player_observations
player_status_cache
tactics
wiki_docs
```

`transfer_history` is retired (#525): the exact collection name is rejected by the API (`is_valid_collection`), the exporter no longer reads it, and remaining VPS data is removed by `vps/ops/purge_transfer_history.py` (see `vps/ops/PURGE_TRANSFER_HISTORY.md`).

Operational rule:

```text
local API access: localhost preferred
remote bearer-only API endpoints: shared-credential access, without per-user authorization
public data: sanitized /slf_ai export only
```

The exporter should read from `http://127.0.0.1:5000/api` when running on the VPS.

### 4.1 Private bearer-credential boundary

`SLF_API_TOKEN` is a **private shared bearer credential** for the current API.

The server must read it from the process environment loaded from `/opt/slf/slf-server/slf_api.env` and must fail closed when the value is absent or empty. The value must not appear in repository source, generated artifacts, logs, chat, issues, pull requests, or deployment command history. Intended userscript installations store it only in Tampermonkey-local storage through `SLF: Set API token`.

Possession grants the same access to every bearer, including write access. The credential therefore provides only a shared access boundary and must not be represented as per-user identity, fine-grained authorization, or sufficient protection for higher-risk capabilities.

Separate real authentication and authorization become mandatory before an endpoint exposes:

- private data;
- destructive or administrative operations;
- material external cost;
- any capability the owner does not intend to expose to arbitrary callers.

Plain HTTP can expose or modify the credential in transit. Removing its value from Git resolves repository disclosure only; it does not solve transport security. HTTPS remains separate required hardening.

Production builds must not export userscript API closures, internal engines, or mutation methods to page globals through `window` or `unsafeWindow`. Legacy collection cleanup must not be callable from the page context.

The only permitted production page-global diagnostic surface is build-generated read-only version metadata:

```text
SLF.scriptVersion
SLF.versionInfo
```

It must contain no API methods, collection readers, cleanup entrypoints, or internal module references. Source validation must reject any return of privileged debug exports. Browser acceptance must verify that `SLF_DEBUG`, lowercase `slf`, and mutating methods are absent from production page globals.

This debug-surface boundary is independent from bearer-credential handling. Removing privileged page capabilities does not rotate or conceal the credential.

### 4.2 API transport error contract

All userscript API requests use one normalized transport contract:

- only HTTP `2xx` responses resolve;
- HTTP `4xx` and `5xx` responses reject before response-body parsing;
- successful GET responses with invalid JSON reject as `parse`;
- network, timeout, and abort failures reject as `network`, `timeout`, and `abort`;
- request timeout is `15000 ms`;
- rejected writes must never be logged or displayed as saved;
- callers must handle rejected background writes so they do not create unhandled promise rejections;
- server-side submission markers may advance only after confirmed write success.

Normalized errors expose only:

```text
name: SLFApiError
kind: http | parse | network | timeout | abort
method
collection
operation
status
statusText
response: safe status metadata
```

Errors and logs must not contain the Authorization header, the API bearer credential, raw request objects, or raw response bodies.

## 5. Static export contract

The public AI export is:

```text
/var/www/html/slf_ai/
```

Expected structure:

```text
/var/www/html/slf_ai/
  manifest.json
  ai_context.md
  data/
  rag/
  tactics/
  forum_faq/
  wiki/
```

Expected data summary files:

```text
data/analytics_summary.json
data/match_data_summary.json
data/player_observations_summary.json
data/preset_effects_summary.json
data/preset_events_summary.json
```

`data/transfer_market_summary.json` is no longer produced (retired with `transfer_history` in #525); the exporter must not recreate it.

Expected RAG files:

```text
rag/catalog.json
rag/search_index.json
rag/rule_extracts.jsonl
rag/forum_notes.jsonl
rag/match_evidence.jsonl
rag/tactical_cases.jsonl
```

Expected runtime pack:

```text
tactics/knowledge-pack.latest.json
```

## 6. RAG contract

RAG artifacts are derived and rebuildable. They are not primary data.

Source priority:

```text
1. game rules / wiki docs / hard mechanics
2. match evidence / observed completed match data
3. forum notes / soft heuristics and experience
4. tactical cases / derived synthesis
```

Artifact authority:

```text
rule_extracts:
  authority: hard_or_doc_rule
  source: wiki chunks / wiki docs

forum_notes:
  authority: soft_heuristic
  source: /opt/slf/slf-server/forum_faq

forum_official_claims:
  authority: official_claim
  source: versioned repo file vps/exporter-rag/forum_official_claims.json (owner-approved claims from Dave = developer / Eywa = forum admin; per owner directive Dave's answers are treated as authoritative statements, but they remain account-reported priors, NOT independently verified engine laws)

match_evidence:
  authority: observed_data
  source: exported match/preset summaries

tactical_cases:
  authority: mixed
  source: seed rules + match evidence + forum notes

search_index:
  authority: retrieval helper only
  source: derived from RAG artifacts

knowledge-pack.latest.json:
  authority: sanitized_runtime
  source: selected tactical cases/rules
```

RAG build rules:

```text
- deterministic export-time generation;
- rebuildable from VPS data;
- no external API dependency for local forum_faq;
- no secret credential exposure in public artifacts;
- no private raw API exposure to ChatGPT;
- no LLM-generated hidden state required for rebuild.
```

## 7. Google Drive mirror contract

Google Drive is a mirror only.

```text
Google Drive folder:
  SLF AI RAG/current

Role:
  AI-readable external mirror for ChatGPT connector access

Not allowed:
  using Drive as primary data storage
  letting userscript read Google Drive directly
  storing credentials or logs in the Drive mirror
```

Allowed mirror contents:

```text
manifest.json
ai_context.md
data/**
rag/**
tactics/**
forum_faq/**
```

Optional mirror contents:

```text
wiki/manifest.json
wiki/index.json
wiki/chunks.json
wiki/rules.json
wiki/docs/**
```

Disallowed mirror contents:

```text
wiki.bak/**
cache/**
*.log
*token*
*secret*
raw private API dumps
private env files
```

The filename filters above are data-minimization hygiene and must exclude the API bearer credential and private environment files.

## 8. rclone sync contract

All Drive sync must use a filter file.

Required rule:

```text
Use --filter-from only.
Do not mix --include and --exclude in the same sync command.
```

Canonical filter file:

```text
/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/slf_drive_filter.txt
```

Current minimal filter:

```text
+ /manifest.json
+ /ai_context.md
+ /data/**
+ /rag/**
+ /tactics/**
+ /forum_faq/**
- **
```

Archive sync is not part of the default stable pipeline unless explicitly re-enabled.

## 9. Daily export wrapper contract

The daily wrapper is:

```text
/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/run_daily_export.sh
```

Expected steps:

```text
1. load /opt/slf/slf-server/slf_api.env
2. export from API via slf_ai_export.py
3. build RAG via slf_rag_build.py
4. sync current mirror to Google Drive via rclone --filter-from
```

The wrapper must load the API bearer credential from the existing environment file rather than duplicating it in the crontab line.

Cron should call only the wrapper, not duplicate the raw exporter command.

## 10. Userscript runtime contract

The userscript must not read the full RAG corpus.

Allowed runtime knowledge endpoint:

```text
/slf_ai/tactics/knowledge-pack.latest.json
```

Not allowed for userscript runtime by default:

```text
/slf_ai/wiki/chunks.json
/slf_ai/rag/search_index.json
/slf_ai/rag/forum_notes.jsonl
/slf_ai/rag/rule_extracts.jsonl
/slf_ai/rag/match_evidence.jsonl
full Google Drive mirror
```

The large RAG corpus is for ChatGPT/Strategy Agent reasoning, not in-browser runtime by default.

## 11. Transfer Analyzer invariants

These invariants remain active and must not be violated by future RAG/storage work:

```text
- ZERO CACHE / LIVE ONLY.
- No persistent player-state cache in userscript.
- No localStorage player cache.
- Analyze players only after the user presses the visible analysis action.
- Button "Сброс cache" may clear old transfer-analysis layers only.
- Google Drive and RAG must not reintroduce Transfer Analyzer persistent state.
- Market rows come from the single FMX adapter (`.fmx-rows.fmx-market`); the Top 20 candidate scanner paginates the live market and keeps only its session temp collections.
- No transfer-history sync, purchase forecast, market baseline or compact-MKT persistent state (#525 retired all of these); TM/alter enrichment is fetched live and not persisted.
```

## 12. Tactical engine contract

Current tactical direction:

```text
moment-based coaching, not a full simulation engine
```

Expected output style:

```text
I observed metrics for the current match segment.
Recommendation: [single tactic/preset]
Reason:
- [signal 1]
- [signal 2]
- [signal 3]
Review again: [next snapshot / if game changes]
```

Inputs may include:

```text
score state
minute
pressure proxy
bad actions rate
fatigue/form if available
preset effects history
opponent weak zones
forum_notes soft heuristics
rule_extracts hard/doc rules
```

Do not turn this into a top-3 ranking, hidden simulation layer, or autonomous planner unless the user explicitly approves a new architecture.

## 13. PM bootstrap contract

When the SLF Project Manager Agent starts a task involving architecture, VPS, RAG, Drive, data exports, or tactical reasoning, it must treat this document as mandatory context.

PM must load or assume:

```text
1. docs/architecture/slf-system-contract.md
2. /var/www/html/slf_ai/manifest.json if VPS/Drive data is being inspected
3. rag/catalog.json if RAG reasoning is needed
4. tactics/knowledge-pack.latest.json if userscript runtime knowledge is being discussed
```

PM must assume:

```text
- VPS is source of truth for live data and generated artifacts.
- GitHub main is source of truth for userscript and deployable VPS source.
- Google Drive is mirror only.
- RAG is derived, rebuildable, and non-authoritative over source data.
- Userscript runtime must stay small and sanitized.
- Transfer Analyzer remains stateless/live-only.
```

PM must not:

```text
- reintroduce persistent player memory;
- treat Drive as a primary database;
- expose credentials in public artifacts or misrepresent the shared bearer credential as strong authentication;
- add runtime dependency on the full RAG corpus;
- request GitHub Actions for docs-only architecture updates.
```

## 14. Safe change rules

Architecture/docs-only updates to this document:

```text
runtime/build changes: NO
GitHub Actions: NO
```

Server/VPS script changes:

```text
runtime/build changes in GitHub userscript: NO
GitHub Actions: NO unless repository runtime/build files are also changed
```

Userscript runtime changes:

```text
must follow normal PM → module branch → Core Release → Actions gate
```

## 15. Current status snapshot

Last known stable state:

```text
VPS source baseline in Git: imported, not yet deployed from Git
Exact deployed Git revision: unknown
VPS exporter: OK
RAG builder: OK
forum_faq: OK
rclone remote: OK
Drive current sync: OK
Daily wrapper: OK after filter-file fix
ChatGPT Drive connector: may require correct Google account and direct file/folder access
Transfer history: retired in code (#525, live-only FMX analysis); VPS data purge via vps/ops/purge_transfer_history.py is a separate lane-B step
```

The PM must verify current state before making operational claims if the task depends on live VPS/Drive data.
