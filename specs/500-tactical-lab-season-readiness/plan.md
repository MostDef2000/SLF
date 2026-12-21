# Plan — Season readiness: P05 two-arm population and sufficiency evidence (#512)

Issue: #512. Base: `a3625a65457acc930d0f00a48bf59cced053a626`.
Contours: userscript (`src/**`), VPS exporter (`vps/exporter-rag/**`), VPS ops (`vps/ops/**`), tools/tests.

## 1. Decisions

- **D1 — P05 is a two-arm season population over the frozen P04 base.** `P05_SELECTION` is
  `[{code:'frozen_baseline',weight:50,vary:null},{code:'press_line_challenger',weight:50,vary:{press_line:'3'}}]`.
  Both arms are built from the hard-coded `P04_BASE` vector (never the live preset registry), so
  registry drift cannot rewrite the baseline. The challenger varies exactly one control; the
  season answer is "press line 3 vs 2" and nothing wider. `generation` is 4 (`P02=1, P03=2, P04=3`)
  and `parentExperimentId` is `null`: these are season arms, not parent repeats.
- **D2 — Every historical population is frozen explicitly.** `makeExperiment` takes
  `populationCode`, `populationVersion` and `generation` as options; P02/P03/P04 builders pass
  them explicitly and P04 additionally pins `P04_SELECTION` (weights 35/35/10/10/5/5). A future
  selection change therefore cannot silently rewrite in-flight legacy assignments. P04 is kept
  exactly as shipped; P02 and P03 builders are unchanged in behavior.
- **D3 — Assignment preservation is ordered before reassignment.** `ensureAssignment` first
  returns untouched for an unknown historical version, then keeps any assignment whose version is
  in `KNOWN_POPULATION_VERSIONS` (P01–P04), and only assigns P05 when there is no assignment or
  the assignment is already P05. `experimentFor` resolves controls per version; P01 and unknown
  versions have no resolver and never get invented controls.
- **D4 — Linkage absence is explicit and the fact sources are separated.** The production
  decision capture returns `{decision, absence, persistedAbsence}`. `productionRecommendation`
  stays `null` when there is no decision; the two reason fields are written to the activation entry
  context independently. `decidedScoreState` is taken only from the durable record and is never
  substituted with the activation-time score; `score` and `vetoedPresets` are additive raw values.
- **D5 — Sufficiency is per population scope, per arm, with an integer gate.**
  `build_sufficiency` reports `prospectiveP05` (only P05 rows) and `cumulative` (all rows) plus
  `legacyPopulationVersions`; rows are grouped by `populationVersion|experimentId`. The four
  metrics are independent `coverage_gate` objects; the gate is `10*n >= 7*d` on integers (a
  rounded percentage can never flip the verdict) and a zero denominator never passes.
  `growing_denominator_gate` solves `10(n+x) >= 7(d+x)` and labels the result as an arithmetic
  assumption ("every future activation is fully linked"), not a forecast.
- **D6 — Cleanup tools apply only against a frozen, confirmed preview.** `cleanup_guard.py`
  freezes a preview into `slf_cleanup_preview_manifest_v1` (source sha256 per collection, removal
  count + identity digest, survivor count + payload digest, criteria, overlaps, backup) and
  `preflight` re-verifies all of it against the live data immediately before mutation, then
  requires the operator-provided manifest digest. Identity digests make a same-count identity
  replacement a mismatch; post-apply verification raises instead of returning partial success.
  The narrow tools keep their own backup/quiesce/rewrite logic and stay dry-run by default.

## 2. Implementation algorithm

```text
userscript:
  install()
    population = buildPopulation()                 # P05, 2 arms
    STATE.tacticalLabRuntime = { populationVersion: P05, populationSize: 2,
      getPopulation(version):
        P05 | P04 | P03 | P02 -> frozen builder (cached), anything else -> null }

  selectExperiment(gameId):
    bucket = hash32("slf_tactical_lab_561_p05|" + gameId) % 100
    walk arms by cumulative selectionWeightPct (50, 50)

  ensureAssignment:
    if assignment exists and version is unknown in KNOWN_POPULATION_VERSIONS -> return untouched
    if assignment exists and version is P01..P04 -> preserve
    else -> assign P05 (reset activation/completed/lastError only here)

  captureActivationProductionDecision:
    live advisor / snapshot.ruleDecision
      no action -> {absence:'decision_missing_action', persistedAbsence:null}
      ok        -> decisionSource:'live', decidedAt, decidedMinute
    else durable lastRuleDecisionRecord
      missing/schema/catch -> record_unavailable
      gameId mismatch      -> game_identity_rejected
      no action            -> decision_missing_action
      ok                   -> decisionSource:'persisted', decidedScoreState forwarded verbatim
    else absence = advisorAvailable ? 'no_valid_decision' : 'advisor_unavailable'
```

```text
exporter:
  sufficiency_scope(rows):
    activations / completed / linked / resolved / completedResolved
    entries -> decision available / decision linked / decision complete
    eligibleResults -> attributed
    exclusions by reason (primary reason + per-reason), zero/single-activation arms
    arms = group by populationVersion|experimentId
    metrics = 4 x coverage_gate(...)
    gate = {fixedDenominator: coverage_gate(linked, activations),
            growingDenominator: growing_denominator_gate(linked, activations)}
  build_sufficiency(rows):
    prospectiveP05 = scope(rows where version == P05)
    cumulative     = scope(all rows)
    legacyPopulationVersions = counts of non-P05 versions
```

```text
ops:
  preview  -> manifest = {sourceCollections, removal, survivors, criteria, overlaps, backup}
              digest = sha256(canonical manifest without "confirmation")
  apply    -> quiesce service
           -> preflight: verify sources (sha256), removals (count + identity digest),
                         survivors (count + payload digest), require confirmation digest
           -> backup (refuse to overwrite; SHA256SUMS)
           -> preflight again against the backed-up state
           -> rewrite collections
           -> post-apply: survivor digest + untouched collection digests
           -> restart service
```

## 3. Risk profile

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Contract consumers still pin P04 population values (e.g. `tools/test-tactical-situation-diversity.mjs`) | certain | medium | The runtime behavior is verified independently; the depending test was retargeted to the P05 contract and the frozen P04 legacy population (`legacyPopulations`) and is a green verifier in this delivery. |
| Legacy builder rewritten by a future selection change | low | high | Explicit code/version/generation options; P04 selection pinned; transition tests assert historical identities. |
| Unknown population silently reassigned | low | high | `isUnknownHistoricalAssignment` returns untouched before any assignment logic; test asserts byte-identical state. |
| Fabricated or misattributed decision | medium | high | Absence reasons instead of nulls-only; `decidedScoreState` only from the durable record; game identity checked before forwarding. |
| Rounded percentage flips a gate verdict | medium | medium | Integer comparison `10n >= 7d` only; boundary cases pinned. |
| Growing-denominator projection read as a promise | medium | medium | Explicit `assumption` field and spec text; historical gate evidence is immutable. |
| Cleanup deletes after source drift | low | critical | Frozen manifest with source sha256; preflight immediately before mutation; same-count replacement is a digest mismatch; backup before rewrite. |
| Confirmation digest reused after a new preview | medium | high | Digest covers the canonical manifest; stale digest is rejected. |
| Premature promotion from an arm lead | medium | high | `automaticProductionPromotion: false`; `promotionRequiresHumanApproval: true`; 30 effective samples treated as a collection threshold only. |

## 4. Test design

- **P05 transition:** `node tests/test-tactical-lab-p05-transition.mjs` — identity/genomes/weights,
  deterministic assignment (FNV-1a replica), P02–P04 preservation, unknown fail-closed, P01
  identity, naive-transition RED vs real GREEN, finished-result preservation.
- **P04 legacy regression:** `node tests/test-tactical-lab-p04-transition.mjs` — P04 assertions
  resolve through `getPopulation('slf_tactical_lab_561_p04')`; a fresh match draws P05.
- **Decision linkage:** `node tools/test-tactical-decision-linkage.mjs` — absence reasons,
  persisted fallback, game-identity rejection, missing/empty action, live vs persisted fact sources,
  `score`/`vetoedPresets`.
- **Exporter direct test:** `python3 vps/exporter-rag/test_slf_tactical_lab_v1.py` — gate
  boundaries, sufficiency scopes, exclusions, arm counts, decision availability, privacy.
- **Ops suite:** `python -m unittest discover -s vps/ops -t . -p 'test_*.py'` plus
  `vps/ops/tests/test_cleanup_guards.py` (source drift, quiesce order, stale preview, survivor
  mismatch, gate boundary, overlap identity digest). 74 tests in `vps/ops/tests` reported green in the delivery run (165 by root discovery).
- **Bundle contract:** `node tools/check-bundle-order.mjs`.
- **Diff hygiene:** `git status --short` limited to the authorized paths.

The situation-diversity test is part of this verification set: it was retargeted to the P05
contract values and to the frozen P04 legacy population (`legacyPopulations`); see §3.

## 5. Correct-course impact

- If the P05 arms show no separation after sufficient linkage, the correct course is to keep the
  baseline and let the next season population supersede P05 with a new version id; P05 is never
  mutated in place.
- If a legacy resolver proves wrong, fix the builder for that version only and keep the version id:
  in-flight assignments must resolve to their historical genomes, not to a new interpretation.
- If the gate policy changes, add a new metric or a new gate object; never rewrite the pinned
  historical numbers or the integer formula in place.
- If a cleanup guard proves insufficient, add the new binding to the manifest schema and bump it;
  never weaken an existing verification to make an apply run pass.
