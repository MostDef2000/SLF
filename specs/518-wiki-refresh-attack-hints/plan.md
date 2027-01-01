# Plan — Wiki refresh: retire the dave56 supplement, fail-closed wiki guards, attack-canon hints (#518)

Issue: #518. Base: `855b19c516e6762fd410cae0b249c70a530b8476`.
Contours: VPS exporter (`vps/exporter-rag/**`), VPS ops (`vps/ops/**`) for Part A (CO1); userscript attack-canon hints (`src/**`) for Part B (companion order).

## 1. Decisions

- **D1 — The supplement is deleted, not disabled.** A fail-open override
  layer that silently replaces live content is the defect class being
  retired. `dave56_supplement.json`, its loader/merger helpers and the
  `main()` merge call site are removed outright; `wiki_docs_records` is
  `collections_map.get("wiki_docs", [])` directly. Deploy/rollback keep a
  narrow legacy bridge (backup/restore/remove of the on-VPS copy) so a
  rollback to the old exporter still works from a pre-migration backup.
- **D2 — Raw fetch for wiki_docs only.** `fetch_collection_raw` returns the
  parsed JSON untouched; `fetch_collection` keeps its normalize behaviour
  for every other collection. Only `wiki_docs` needs the no-silent-drop
  guarantee, so only `wiki_docs` pays for raw validation.
- **D3 — One gate function, three delivery paths.** `validate_wiki_docs`
  is the single integrity definition. `main()` applies it to the raw
  payload on the API path, the cache-fallback path and `--skip-api`,
  always before `write_json(cache_file, ...)` and before any export
  output. The API-path gate sits after/outside the fetch `try/except`
  (with a dedicated `WikiIntegrityError` type marking the boundary) so a
  validation failure can never be swallowed into cache fallback.
- **D4 — Loss guard compares against the last valid publication.** The
  previous `wiki/index.json` is the baseline. Unreadable/malformed or
  `documents`-less baselines fail closed — treating them as empty would
  silently authorize arbitrary loss. Authorized removals live in a
  data file next to the script (`wiki_id_removal_authorization.json`,
  schema `slf_wiki_id_removal_authorization_v1`) so the migration's 18
  live-nav removals are reviewable in-repo; missing/malformed file means
  zero authorization. `--allow-wiki-id-removal` is the explicit operator
  override.
- **D5 — Pruning is scoped to exporter-owned names.** `build_wiki_export`
  tracks the filenames it produced; `prune=True` unlinks only `wiki_*.md`
  files in `wiki/docs` outside that set. `main()` enables pruning only
  after a passed gate without `--allow-incomplete-wiki` and with
  `wiki_docs` requested — a subset or omitted run can never delete.
- **D6 — Omitted wiki means untouched wiki.** When `wiki_docs` is not in
  `--collections`, `build_wiki_export` is not called at all (previously an
  empty wiki was rebuilt). This makes partial-collection runs safe by
  construction.
- **D7 — Deploy gate mirrors the exporter gate.** The deploy wiki
  one-liner re-asserts the publication invariants on the produced files
  (non-empty, unique ids, `charCount > 0`, manifest/index/chunk count
  agreement, 11 mandatory ids ≥ 2000 chars, post-258 markers) so a bad
  export cannot pass deploy even if the exporter gate were bypassed.
- **D8 — Part B consumes the refreshed canon, folded into the final hint
  (CO3/#521).** Attack-canon hints keep the #477 architecture: a structured
  canon channel separate from the 20-line page coach-hint budget, bounded
  fields, fail-closed on malformed references. CO1 pins the exporter-side
  source (post 258 markdown markers). CO3 folds a matched
  `slf_attack_canon_decision_v1` into `result.finalTactic.vector` inside
  `computeFinalTactic`: the whole 5-key vector is validated (decimal strings
  in domain) and applied once after branch selection, before
  `deltaVsCurrent`, with `overrides.attack='attackCanon:<id>'` plus
  referenceLine/notes mentions; schema/source/strong/priority unchanged.
  The separate advisory UI block is removed — the final hint block shows
  the merged attack values and «канон атаки <id>» provenance. Non-matched
  or invalid vectors are ignored wholly; the canon-unresolved early return
  (`vector: null`) is untouched.

## 2. Implementation algorithm

```text
exporter main():
  parse args (+ --allow-incomplete-wiki, --allow-wiki-id-removal)
  validate_api_base (unless --skip-api)                      # unchanged
  for name in collections:
    if name == wiki_docs:
      skip_api:  raw = cache JSON (missing -> [], malformed -> gate error)
      api:       try raw = fetch_collection_raw(...)
                 except: WARN; fail_fast -> raise;
                         cache -> raw = cache JSON (malformed -> invalid sentinel)
                         else raw = []
      gate (outside try/except, unless --allow-incomplete-wiki):
                 validate_wiki_docs(raw) -> ERROR integrity gate, return 2
      records = raw list | normalize(raw)   # waived runs only
      write cache (after gate)
    else: existing fetch/normalize/cache behaviour
  if wiki requested and not --allow-incomplete-wiki:
      check_wiki_loss_guard(out_base, wiki_docs, allow_removal=flag)
        prev index exists? unreadable/no documents -> ERROR loss guard, return 2
        lost - authorized(file) non-empty and not flag -> ERROR, return 2
  write data summaries
  if wiki requested:
      build_wiki_export(wiki_docs, out_base, prune=not --allow-incomplete-wiki)
  write manifest; report

build_wiki_export(docs, out_base, prune=False):
  produced = {}
  for doc: write wiki/docs/wiki_<id>_<slug>.md; produced.add(filename); index/chunks
  if prune: unlink wiki/docs/wiki_*.md not in produced
  write index/chunks/rules/manifest

deploy-code.sh (exporter-rag):
  FILES: - dave56_supplement.json + wiki_id_removal_authorization.json
  staged assert: schema == slf_wiki_id_removal_authorization_v1, len(removedIds) == 18
  backup: legacy $EXPORT_DIR/dave56_supplement.json -> $BACKUP_DIR/ (if present)
  install authorization file; no supplement install
  run daily export; file/manifest checks; wiki gate one-liner (R9)
  rm -f $EXPORT_DIR/dave56_supplement.json   # after successful gates

rollback-code.sh (exporter-rag):
  FILES identical to deploy (same order)
  restore loop; then: backup has supplement -> install it, else rm -f it
```

## 3. Risks and mitigations

- **Live payload legitimately shrinks beyond the 18 authorized ids** →
  loss guard fails closed; operator either extends the authorization file
  in-repo or passes `--allow-wiki-id-removal` explicitly. No silent loss.
- **Previous index corrupted on the VPS** → fail closed with a clear
  error; operator restores the last valid publication or removes the
  corrupt index deliberately. Never auto-baselined as empty.
- **Rollback to pre-#518 exporter without its supplement** → deploy backs
  up the legacy supplement before removing it; rollback restores it iff
  the backup carries one, else leaves the clean migration state.
- **Subset/debug runs deleting wiki files** → pruning requires a passed
  gate, no `--allow-incomplete-wiki`, and `wiki_docs` requested; omitted
  wiki is not rebuilt at all.
- **Part B drift** → the deploy gate pins post-258 markers in the exported
  markdown, so the canon source the hints consume is verified at deploy
  time independent of the userscript change.

## 4. Test design

- `vps/exporter-rag/test_slf_ai_export.py`: `validate_wiki_docs` unit
  cases (valid fixture with the 11 ids ≥ 2000 chars; partial 5-doc set;
  missing mandatory id; short mandatory text; duplicate postId; non-dict /
  non-list raw payloads; empty/blank/missing-id); `main()` integration
  with mocked `fetch_collection_raw` (gate failure writes no cache and no
  outputs, existing outputs untouched, cache-fallback invalid fails,
  `--skip-api` gate, `--allow-incomplete-wiki` bypass + no prune, valid
  fetch writes cache+outputs, wiki omitted leaves outputs untouched);
  loss-guard unit + integration (unauthorized lost id, authorized via
  file and via shipped repo file, `--allow-wiki-id-removal`, unreadable /
  documents-less previous index, loader missing/malformed = no
  authorization); prune unit tests (stale `wiki_*.md` removed, other files
  kept, default no-prune). Existing `get_doc_text` and API-base tests kept.
- Ops: `vps/ops/tests/test_deploy_files_completeness.py` (FILES equality
  deploy↔rollback, every referenced repo JSON staged — this pins
  `wiki_id_removal_authorization.json` into both FILES lists) and
  `test_deploy_transport_contract.py`; `bash -n` on both scripts;
  `py_compile` on the exporter.
- Part B (CO3/#521): `test-final-tactic-merge.mjs` pins the fold in all
  three branches (canonMatched/canonAddition/legacy), non-matched statuses
  unchanged, canon-unresolved → `vector: null`, invalid/incomplete vectors
  rejected wholly, `overrides.attack` marker, reference/notes mentions,
  schema/source/strong unchanged, delta computed after the fold;
  `test-dave56-etalon-panel.mjs` pins no separate block, merged summary
  values and «канон атаки <id>» provenance (never «пресет»);
  `test-dave56-etalon-apply-contract.mjs` pins the folded FAVOURITE vector
  (`pass_risk '3'`) reaching the apply bridge and the ambiguous LEAD
  fixture unchanged.
