# Tasks — Wiki refresh: retire the dave56 supplement, fail-closed wiki guards, attack-canon hints (#518)

Issue: #518. Base: `855b19c516e6762fd410cae0b249c70a530b8476`.

## Work and acceptance traceability

| Task | Work and evidence | Spec |
|---|---|---|
| T1 | `vps/exporter-rag/slf_ai_export.py`: remove supplement constants/helpers/call site; add `fetch_collection_raw`, `validate_wiki_docs`, `load_wiki_id_removal_authorization`, `check_wiki_loss_guard`, `WikiIntegrityError`; `build_wiki_export(..., prune=False)`; `--allow-incomplete-wiki` / `--allow-wiki-id-removal`; gate on API/cache-fallback/`--skip-api` before cache write and outputs; loss guard before outputs; wiki export skipped when `wiki_docs` not requested. | R1–R8 |
| T2 | `vps/exporter-rag/dave56_supplement.json` deleted; `vps/exporter-rag/wiki_id_removal_authorization.json` created (schema `slf_wiki_id_removal_authorization_v1`, issue 518, the 18 live-nav removals). | R1, R5 |
| T3 | `vps/exporter-rag/test_slf_ai_export.py`: supplement tests removed; gate/loss/prune/skip-api/allow-flag/omitted-wiki tests added (offline, mocked fetches, temp dirs); `get_doc_text` and API-base tests kept. | R2–R8 |
| T4 | `vps/ops/deploy-code.sh` (exporter-rag): FILES swap, staged authorization assert (schema + 18 ids), legacy supplement backup, authorization install, post-export legacy removal, new wiki gate one-liner (counts, uniqueness, mandatory ids, post-258 markers). | R9 |
| T5 | `vps/ops/rollback-code.sh` (exporter-rag): FILES synced with deploy; supplement restored iff backup carries one, else removed. | R10 |
| T6 | Part B (CO3/#521): matched attack canon (post 258) folded into `finalTactic.vector` in `final-tactic-merge-layer.js` (whole-vector validation, applied once after branch selection before `deltaVsCurrent`, `overrides.attack='attackCanon:<id>'`, referenceLine/notes mentions; schema/source/strong unchanged); separate advisory UI block removed from `strategy-data-task-a-ui-extension.js`, provenance renders «канон атаки <id>». Tests: `test-final-tactic-merge.mjs`, `test-dave56-etalon-panel.mjs`, `test-dave56-etalon-apply-contract.mjs`. | R11 |
| T7 | `specs/518-wiki-refresh-attack-hints/{spec,plan,tasks}.md` (this set), Status Active. | all |
| T8 | Verification: `/tmp/opencode/slf-venv/bin/python vps/exporter-rag/test_slf_ai_export.py`; `python3 -m unittest vps/ops/tests/test_deploy_files_completeness.py vps/ops/tests/test_deploy_transport_contract.py -v`; `python3 -m py_compile vps/exporter-rag/slf_ai_export.py`; `bash -n vps/ops/deploy-code.sh vps/ops/rollback-code.sh`. No network calls. | all |

## Acceptance traceability

| Spec rule | Tasks | Evidence |
|---|---|---|
| R1 supplement retired | T1, T2 | file deleted; no supplement symbols in exporter (grep) |
| R2 raw payload shape | T1, T3 | `fetch_collection_raw`; non-dict/non-list gate tests |
| R3 integrity gate | T1, T3 | `validate_wiki_docs` unit tests; main() no-cache/no-output tests |
| R4 gate not swallowed | T1, T3 | cache-fallback-invalid and `--skip-api` tests |
| R5 loss guard | T1, T2, T3 | unauthorized/authorized/unreadable-index tests; shipped authorization file (18 ids) |
| R6 pruning | T1, T3 | prune unit tests (stale `wiki_*.md` gone, other files kept) |
| R7 wiki omitted untouched | T1, T3 | omitted-wiki integration test |
| R8 subset runs | T1, T3 | `--allow-incomplete-wiki` bypass + no-prune test |
| R9 deploy gate | T4 | deploy script staged assert + wiki gate one-liner; `bash -n` |
| R10 rollback compatibility | T5 | FILES equality test; supplement restore/remove block |
| R11 attack-canon hints | T6 (CO3/#521) | post-258 markers pinned by R9 deploy gate; fold pinned by `test-final-tactic-merge.mjs` (CO3-A..H), panel provenance/no-separate-block pins, apply-contract folded FAVOURITE vector |

## Definition of Done

- [x] `dave56_supplement.json` deleted; exporter has no supplement loader/merger/constants or stale supplement comments.
- [x] `wiki_docs` is fetched raw and gated (`validate_wiki_docs`) on API, cache-fallback and `--skip-api` paths, before any cache write or export output; failures exit non-zero with `ERROR: wiki_docs failed integrity gate:` and leave previous outputs untouched.
- [x] Mandatory ids `{238,241,243,244,245,246,249,252,254,255,258}` are required at ≥ 2000 chars; duplicates, blank texts, missing postIds and non-object items fail.
- [x] Loss guard fails closed on unreadable/documents-less previous index and on unauthorized lost ids; the 18 live-nav removals are authorized by the shipped `wiki_id_removal_authorization.json`.
- [x] Pruning deletes only unproduced `wiki_*.md` files and only after a passed gate without `--allow-incomplete-wiki`; omitted `wiki_docs` leaves wiki outputs untouched.
- [x] Deploy/rollback FILES are identical (authorization in, supplement out); deploy backs up and then removes the legacy supplement, rollback restores it only from a backup that carries one; deploy wiki gate asserts counts, uniqueness, mandatory ids and post-258 markers.
- [x] Offline tests pass (exporter suite, ops completeness/transport, `py_compile`, `bash -n`); no network/VPS calls were made.
- [x] Part B attack-canon hints (CO3/#521) — matched attack canon folded into the final hint; separate advisory block removed; provenance renders «канон атаки <id>».
- [ ] No production data was mutated, nothing was committed, pushed or deployed by CO1.
