# Spec — Wiki refresh: retire the dave56 supplement, fail-closed wiki guards, attack-canon hints (#518)

Issue: #518. Base: `855b19c516e6762fd410cae0b249c70a530b8476`. Status: Active.
Contour: VPS exporter and ops (`vps/exporter-rag/**`, `vps/ops/**`) for Part A; userscript attack-canon hints (`src/**`, companion order) for Part B. No production data mutation by tests, no network/VPS calls in tests, no release artifact edit.

## Problem and decision

The daily exporter historically spliced a hand-shipped supplement
(`vps/exporter-rag/dave56_supplement.json`, 10 Dave 5.6 posts) into the
`wiki_docs` collection fetched from the private API, because the May-era
wiki scrape had truncated those posts to stubs. That layer is now obsolete:
the live wiki serves the full texts, and 18 ids were removed from the live
navigation (their pages now return an empty stub). Keeping a fail-open
supplement that silently overrides live content is the wrong failure mode —
a truncated or partial live payload must never quietly shrink the published
wiki, and a stale supplement must never mask live drift.

Owner/architect decisions for #518:

1. **Retire the supplement layer.** `dave56_supplement.json` is deleted; the
   exporter no longer loads, merges or references it. `wiki_docs` comes only
   from the live API (or its cache). Deploy removes the staged supplement
   and, after a successful export, removes any legacy copy from the exporter
   directory; rollback restores it only from a pre-migration backup that
   actually carries one.
2. **Raw validation before normalization.** The `wiki_docs` payload is read
   raw (`fetch_collection_raw`): it must be a JSON list whose every item is
   an object. Normalization that silently drops malformed entries is not
   applied to `wiki_docs`.
3. **Fail-closed integrity gate.** Every delivery path (API fetch, cache
   fallback on fetch failure, `--skip-api` cached data) must pass
   `validate_wiki_docs` before any cache write or export output: non-empty
   list, every item an object with non-blank text and a present, unique
   `str(postId)`, and the 11 mandatory ids
   `{238,241,243,244,245,246,249,252,254,255,258}` present with at least
   2000 chars of text each. A gate failure prints
   `ERROR: wiki_docs failed integrity gate: ...` to stderr, exits non-zero,
   and leaves previous outputs untouched. The gate runs outside the generic
   fetch `except` cache-fallback handler so it can never be swallowed.
4. **Loss guard vs the previous publication.** After the gate passes, ids
   present in the previous `wiki/index.json` but absent from the new payload
   are a loss. Loss is allowed only when every lost id is listed in
   `wiki_id_removal_authorization.json` (schema
   `slf_wiki_id_removal_authorization_v1`, next to the exporter script) or
   `--allow-wiki-id-removal` is passed. An unreadable/malformed previous
   index, or one without a `documents` list, fails closed — it is never
   treated as an empty baseline.
5. **Pruning only exporter-owned files, only after complete validation.**
   `build_wiki_export(..., prune=True)` deletes only `wiki_*.md` files in
   `wiki/docs` that the current run did not produce. Pruning runs only when
   the gate passed, `--allow-incomplete-wiki` is not set, and `wiki_docs`
   was requested. When `wiki_docs` is not in `--collections`, the wiki
   export is skipped entirely and existing wiki outputs stay untouched.
6. **Explicit subset runs are opt-in.** `--allow-incomplete-wiki` skips the
   integrity and loss gates and disables pruning. It is off by default.
7. **Attack-canon hints follow the refreshed wiki (Part B, companion
   order).** The userscript attack-canon hints (the «Шпаргалка: построение
   атаки» canon channel, #477) take their authority from the refreshed live
   wiki text — post 258, whose exported markdown must contain both
   «Острота передач» and «Шпаргалка» (pinned by the deploy gate). Hints stay
   advisory and bounded; a missing or malformed canon reference fails closed
   and no hint is fabricated.

## Scope

Part A (this order, CO1):

- `vps/exporter-rag/slf_ai_export.py`: supplement layer removed
  (`SUPPLEMENT_SCHEMA`, `SUPPLEMENT_FILENAME`, `_load_supplement_docs`,
  `_supplement_sort_key`, `_supplement_id_keys`, `_merge_supplement_docs`
  and the `main()` merge call site); `fetch_collection_raw`;
  `validate_wiki_docs`; `load_wiki_id_removal_authorization`;
  `check_wiki_loss_guard`; `build_wiki_export(..., prune=False)`;
  `--allow-incomplete-wiki` / `--allow-wiki-id-removal` flags; wiki export
  skipped when `wiki_docs` is not requested.
- `vps/exporter-rag/dave56_supplement.json`: deleted.
- `vps/exporter-rag/wiki_id_removal_authorization.json` (new): the 18 ids
  removed from the live nav (`28,77,80,111,113,125,132,134,137,163,165,185,192,194,197,201,233,253`).
- `vps/exporter-rag/test_slf_ai_export.py`: supplement tests removed;
  gate/loss/prune/skip-api/allow-flag tests added (offline, temp dirs,
  mocked fetches).
- `vps/ops/deploy-code.sh` (exporter-rag section): FILES swap
  (supplement out, authorization in), staged authorization assert, legacy
  supplement backup + post-export removal, new wiki gate one-liner.
- `vps/ops/rollback-code.sh` (exporter-rag section): FILES synced with
  deploy; legacy supplement restored only when the backup carries one,
  otherwise removed (clean migration state).
- `specs/518-wiki-refresh-attack-hints/{spec,plan,tasks}.md` (this set).

Part B (companion order, not CO1):

- `src/**` attack-canon hint surfaces: hints derived from / aligned to the
  refreshed live wiki canon (post 258), keeping the #477 bounded,
  fail-closed canon channel separate from page coach hints.

Out of scope: `src/**` changes in CO1, data/tactics mirrors, `vps/api/**`,
forum, KB, production data mutation, network/VPS calls from tests.

## Binding architecture

```text
Part A — exporter (slf_ai_export.py)
  wiki_docs requested?
    no  -> skip build_wiki_export entirely (previous wiki outputs untouched)
    yes -> raw payload (API fetch_collection_raw | cache fallback | --skip-api cache)
             -> validate_wiki_docs (raw list-of-objects, unique postId,
                non-blank text, 11 mandatory ids >= 2000 chars)
             -> fail: ERROR integrity gate, exit != 0, no cache write, no outputs
             -> pass: check_wiki_loss_guard vs previous wiki/index.json
                        (unreadable/missing documents -> fail closed;
                         lost ids need authorization file or --allow-wiki-id-removal)
             -> build_wiki_export(prune=True)   # only wiki_*.md not produced
  --allow-incomplete-wiki: gates skipped, prune=False (explicit subset runs)

Part A — deploy/rollback (vps/ops)
  deploy:   FILES += wiki_id_removal_authorization.json, -= dave56_supplement.json
            staged assert (schema + 18 removedIds); legacy supplement backed up;
            after successful export + wiki gate: rm legacy supplement
            wiki gate: non-empty, unique postIds, charCount > 0, manifest counts
            == index/chunks lengths, 11 mandatory ids >= 2000, post 258 markdown
            contains «Острота передач» and «Шпаргалка»
  rollback: FILES identical to deploy; supplement restored iff backup has one,
            else rm -f (clean migration state)

Part B — attack-canon hints (userscript, CO3/#521 fold)
  refreshed live wiki post 258 (exported wiki markdown)
    -> matched attack canon (whole-vector validated)
    -> folded once into finalTactic.vector (overrides.attack=attackCanon:<id>,
       referenceLine/notes mention attack); no separate advisory block;
       malformed/missing canon reference fails closed, no fabricated hint;
       developerHints budget unchanged
```

## Behavior clauses

- **R1 Supplement retired.** No code path loads or merges
  `dave56_supplement.json`; the file is deleted from the repo. The exporter
  contains no supplement schema/filename constants or merge helpers.
- **R2 Raw payload shape.** For `wiki_docs`, the payload (API, cache
  fallback, or `--skip-api` cache) must be a JSON list and every item must
  be an object. A wrapped payload, a non-list payload, or any non-object
  item fails the gate; entries are never silently dropped.
- **R3 Integrity gate.** `validate_wiki_docs` requires: non-empty list;
  every item an object; `get_doc_text(item)` non-blank for every item;
  `str(postId)` present and unique (duplicates fail); mandatory ids
  `{238,241,243,244,245,246,249,252,254,255,258}` all present, each with
  `len(get_doc_text) >= 2000`. The gate applies on all three delivery paths
  and runs before `write_json(cache_file, ...)` and before any export
  output is written. Failure prints
  `ERROR: wiki_docs failed integrity gate: ...` to stderr and exits
  non-zero; previous outputs stay byte-identical.
- **R4 Gate failure is not swallowed.** Validation runs outside the generic
  fetch `except Exception` cache-fallback handler (dedicated
  `WikiIntegrityError` type exists for this boundary); a fetch failure may
  fall back to cache, but an invalid payload — fetched or cached — always
  fails closed.
- **R5 Loss guard.** When a previous `wiki/index.json` exists it must parse
  as JSON with a `documents` list of objects carrying `postId`; otherwise
  the run fails closed. `lost = prev_ids - new_ids`; a non-empty loss is
  allowed only if every lost id is in
  `wiki_id_removal_authorization.json` (`removedIds`, schema
  `slf_wiki_id_removal_authorization_v1`; missing/malformed file = no
  authorization) or `--allow-wiki-id-removal` was passed. The shipped
  authorization file lists exactly the 18 live-nav removals.
- **R6 Pruning.** `build_wiki_export(docs, out_base, prune=False)` tracks
  produced filenames; with `prune=True` it deletes only `wiki_*.md` files
  in `wiki/docs` not among the produced names and never touches other
  files. `main()` passes `prune=True` only when the gate passed,
  `--allow-incomplete-wiki` is off, and `wiki_docs` was requested
  (including valid `--skip-api` runs).
- **R7 Wiki omitted = wiki untouched.** When `wiki_docs` is not in
  `--collections`, `build_wiki_export` is not called at all; existing wiki
  outputs (index, chunks, docs) are preserved byte-identically.
- **R8 Explicit subset runs.** `--allow-incomplete-wiki` skips R3/R5 and
  disables pruning; the subset is still exported and cached. Default off.
- **R9 Deploy gate.** `deploy-code.sh` stages
  `wiki_id_removal_authorization.json` (asserting schema and 18
  `removedIds`), backs up any legacy supplement, installs no supplement,
  and after a successful export removes the legacy supplement. Its wiki
  gate asserts: documents non-empty; postIds unique; every `charCount > 0`;
  manifest `documentCount`/`chunkCount` equal the index/chunks lengths;
  the 11 mandatory ids present with `charCount >= 2000`; and the post-258
  markdown (via its `markdownPath`) contains «Острота передач» and
  «Шпаргалка».
- **R10 Rollback compatibility.** Rollback FILES match deploy FILES exactly
  (same entries, same order). After restoring files, rollback installs the
  legacy supplement iff the backup contains one; otherwise it removes
  `$EXPORT_DIR/dave56_supplement.json`, leaving the clean migration state.
- **R11 Attack-canon hints (Part B, folded by CO3/#521).** Canon hints
  derive from the refreshed live wiki canon (post 258 markers «Острота
  передач» / «Шпаргалка»). A matched attack-canon decision
  (`slf_attack_canon_decision_v1`, attached by the dave56 etalon layer) is
  folded into the applicable final hint: `computeFinalTactic` validates the
  whole 5-key attack vector (all keys present as decimal strings in domain —
  pass_risk/dribble 1..5, cross/shot 1..3, corner 1..2) and, only when valid,
  applies it once to `result.finalTactic.vector` after branch selection
  (canonMatched / canonAddition / legacy) and before `deltaVsCurrent`, with
  `overrides.attack = 'attackCanon:<id>'`, an attack segment appended to
  `referenceLine` and attack setting notes added. There is no separate
  advisory attack block in the UI; the final hint block shows the merged
  attack values and the «канон атаки <id>» provenance. Non-matched statuses
  (ambiguous/missing_inputs/no_match), a wrong schema, or an
  invalid/incomplete vector leave the vector/reference/notes/overrides
  exactly as before (no partial application); the canon-unresolved early
  return keeps `vector: null`. The returned schema shape, `source` and
  `strong` are unchanged. A missing/malformed canon reference fails closed
  with no fabricated hint. (CO1 pins the exporter-side source of truth via
  R9; CO3 implements the fold.)

## Acceptance

```gherkin
Feature: Wiki refresh with fail-closed guards (#518)

  Rule: R1/R2 — supplement retired, raw payload shape enforced
    Scenario: Exporter has no supplement layer
      Given the exporter source and repo tree
      Then dave56_supplement.json does not exist
      And no supplement loader/merger symbols remain in slf_ai_export.py

    Scenario: Non-object entry in the raw wiki payload
      Given a wiki_docs payload that is a valid list plus one string item
      When the exporter fetches wiki_docs
      Then it exits non-zero with "ERROR: wiki_docs failed integrity gate:"
      And no cache file is written

  Rule: R3/R4 — integrity gate on every delivery path
    Scenario: Partial 5-doc payload from the API
      Given fetch returns only 5 of the mandatory posts
      When the exporter runs with wiki_docs requested
      Then it exits non-zero before writing cache or any export output
      And previous wiki/data outputs are byte-identical afterwards

    Scenario: Duplicate postId
      Given a payload with postId 238 twice
      When validate_wiki_docs runs
      Then it reports failure naming the duplicate

    Scenario: Missing mandatory id 258 or short mandatory text
      Given a payload without 258, or with 258 under 2000 chars
      When validate_wiki_docs runs
      Then it reports failure

    Scenario: Invalid cache fallback
      Given the API fetch fails and the cache holds a partial payload
      When the exporter falls back to cache
      Then the gate still fails closed (not swallowed by the fetch handler)

    Scenario: --skip-api with a partial cache
      Given --skip-api and a cached partial wiki_docs
      When the exporter runs
      Then it exits non-zero and writes no wiki output

  Rule: R5 — loss guard vs previous publication
    Scenario: Unauthorized lost id
      Given a previous index containing postId 999 and a valid new payload without it
      When the exporter runs
      Then it exits non-zero before writing outputs

    Scenario: Authorized lost id
      Given a previous index containing postId 28 (in wiki_id_removal_authorization.json)
      And a valid new payload without 28
      When the exporter runs
      Then it succeeds

    Scenario: Unreadable previous index
      Given wiki/index.json contains malformed JSON
      When the exporter runs with a valid payload
      Then it fails closed instead of treating the baseline as empty

  Rule: R6/R7/R8 — pruning, omission, subset runs
    Scenario: Prune after a complete valid run
      Given a stale wiki_999_stale.md and a keep.txt in wiki/docs
      When build_wiki_export runs with prune=True on a valid payload
      Then the stale wiki_*.md is deleted and keep.txt remains

    Scenario: wiki_docs not requested
      Given existing wiki outputs and --collections tactics
      When the exporter runs
      Then the wiki outputs are byte-identical afterwards

    Scenario: Explicit subset run
      Given --allow-incomplete-wiki and a 5-doc payload
      When the exporter runs
      Then it succeeds, exports the subset, and does not prune

  Rule: R9/R10 — deploy and rollback scripts
    Scenario: Deploy file set and gates
      Given deploy-code.sh and rollback-code.sh
      Then both FILES lists are identical and contain
        wiki_id_removal_authorization.json but not dave56_supplement.json
      And the deploy wiki gate asserts the 11 mandatory ids and the
        post-258 markers «Острота передач» and «Шпаргалка»

    Scenario: Rollback supplement handling
      Given a backup without dave56_supplement.json
      When rollback restores the exporter files
      Then $EXPORT_DIR/dave56_supplement.json is absent afterwards

  Rule: R11 — attack-canon hints follow the refreshed wiki (Part B)
    Scenario: Canon source of truth
      Given the exported wiki markdown for post 258
      Then it contains «Острота передач» and «Шпаргалка»
      And canon hints derived from it stay bounded and advisory
      And a missing/malformed canon reference produces no fabricated hint

    Scenario: Matched attack canon folds into the final hint
      Given a matched slf_attack_canon_decision_v1 with a valid 5-key vector
      When computeFinalTactic merges the final hint (any branch)
      Then finalTactic.vector carries the 5 attack values
      And overrides.attack is "attackCanon:<id>"
      And referenceLine and notes mention the attack situation and settings
      And schema, source, strong and priority are unchanged
      And the panel shows the merged attack values with «канон атаки <id>»
        provenance and no separate advisory attack block

    Scenario: Non-matched or invalid attack canon is not folded
      Given an ambiguous/missing_inputs/no_match attack decision, a wrong
        schema, or a vector with a missing/out-of-domain/non-string key
      When computeFinalTactic merges the final hint
      Then the attack keys, referenceLine, notes and overrides are unchanged
      And no partial attack application occurs

    Scenario: Canon unresolved suppresses the fold
      Given a canon decision that exists but did not resolve a row
      And a matched attack canon
      When computeFinalTactic runs
      Then finalTactic.vector is null
```

## NFR / evidence

- Fail-closed over fail-open for wiki publication: any doubt (shape,
  mandatory content, previous-index readability, unauthorized loss) stops
  the run before mutation; previous outputs remain the last valid
  publication.
- Offline verifiability: `test_slf_ai_export.py` (mocked fetches, temp
  dirs), ops completeness/transport tests, `py_compile`, `bash -n`.
- No network, VPS, secret or production-data access in tests.
