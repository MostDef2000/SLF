#!/usr/bin/env python3

import importlib.util
import json
import tempfile
from pathlib import Path

MODULE = Path(__file__).with_name("slf_tactical_lab_v1.py")
spec = importlib.util.spec_from_file_location("slf_tactical_lab_v1", MODULE)
lab = importlib.util.module_from_spec(spec)
assert spec.loader
spec.loader.exec_module(lab)


def snapshot(key, game, experiment, assignment, kind=None, context=None, extra=None, state=None):
    row = {
        "snapshotKey": key,
        "gameId": game,
        "status": "live",
        "minute": 48,
        "teams": [1, 2],
        "myTeam": 1,
        "score": {"home": 1, "away": 0},
        "tacticalLab": state or {
            "schema": "slf_tactical_lab_match_v1",
            "populationVersion": "slf_tactical_lab_561_p01",
            "assignment": {
                "assignmentId": assignment,
                "experimentId": experiment,
                "populationVersion": "slf_tactical_lab_561_p01",
                "genomeFingerprint": "tlab1-fixture",
            },
            "activation": None,
            "completed": None,
        },
    }
    if kind:
        row["tacticalLabEvent"] = {
            "schema": "slf_tactical_lab_event_v1",
            "eventKey": f"event-{kind}-{assignment}",
            "kind": kind,
            "assignmentId": assignment,
            "experimentId": experiment,
            "populationVersion": "slf_tactical_lab_561_p01",
            "genomeVersion": "slf_tactical_genome_v1",
            "genomeFingerprint": "tlab1-fixture",
            "context": context or {},
            "extra": extra or {},
        }
    return row


entry = {
    "minute": 48,
    "bucket": "46-60",
    "scoreState": "winning",
    "scoreDiff": 1,
    "homeAway": "home",
    "strengthGap": 4,
    "strengthBucket": "stronger",
    "previous": {
        "presetId": "Arteta_Control433_bal3",
        "tacticFingerprint": "prod-fingerprint",
        "phaseSequence": 2,
        "phaseDuration": 18,
    },
    "productionRecommendation": {"presetId": "Pep_ControlledPush_att3", "margin": 11},
}
exit_context = {
    "minute": 67,
    "scoreState": "winning",
    "scoreDiff": 1,
    "homeAway": "home",
    "strengthBucket": "stronger",
    "previous": {"tacticFingerprint": "lab-fingerprint"},
    "productionRecommendation": {"presetId": "Simeone_Compact442_def4"},
    "next": {"presetId": "Simeone_Compact442_def4", "tacticSource": "production", "tacticFingerprint": "next-fingerprint"},
}
assignment = "tactical_lab_assignment|game-secret-1|EXP-561-P01-0042"
experiment = "EXP-561-P01-0042"
completed = {
    "experimentId": experiment,
    "fromMinute": 48,
    "toMinute": 67,
    "durationMinutes": 19,
    "elapsedWallClockMs": 90500,
    "exitReason": "user_selected_production",
    "entryContext": entry,
    "exitContext": exit_context,
    "delta": {"myXG": 0.7, "oppXG": 0.2, "myShots": 4, "oppShots": 1},
}
state_completed = {
    "schema": "slf_tactical_lab_match_v1",
    "populationVersion": "slf_tactical_lab_561_p01",
    "assignment": {
        "assignmentId": assignment,
        "experimentId": experiment,
        "populationVersion": "slf_tactical_lab_561_p01",
        "genomeFingerprint": "tlab1-fixture",
    },
    "activation": None,
    "completed": completed,
}

snapshots = [
    snapshot("s0", "game-secret-1", experiment, assignment),
    snapshot("s1", "game-secret-1", experiment, assignment, "activation", entry, {"origin": "extreme"}),
    snapshot("s1-duplicate-http", "game-secret-1", experiment, assignment, "activation", entry, {"origin": "extreme"}),
    snapshot("s2", "game-secret-1", experiment, assignment, "exit", exit_context, {
        "durationMinutes": 19,
        "elapsedWallClockMs": 90500,
        "exitReason": "user_selected_production",
        "delta": {"myXG": 0.7, "oppXG": 0.2, "myShots": 4, "oppShots": 1},
        "entryContext": entry,
    }, state_completed),
]
results = [{
    "resultKey": "result-secret",
    "gameId": "game-secret-1",
    "status": "finished",
    "teams": [1, 2],
    "myTeam": 1,
    "score": {"home": 2, "away": 1},
    "tacticalLab": state_completed,
}]

summary, quality = lab.build_outputs(snapshots, results)
assert summary["schema"] == "slf_tactical_lab_summary_v2"
assert quality["schema"] == "slf_tactical_lab_quality_v2"
assert summary["summary"]["assignments"] == 1
assert summary["summary"]["activations"] == 1
assert summary["summary"]["completedPhases"] == 1
assert summary["summary"]["linkedFinishedResults"] == 1
assert quality["counts"]["duplicateLifecycleEventsDropped"] == 1
assert quality["coverage"]["finishedResultLinkage"] == 1
row = summary["experiments"][0]
assert row["experimentId"] == experiment
assert row["entryContext"]["previousPreset"]["Arteta_Control433_bal3"] == 1
assert row["entryContext"]["minuteBuckets"]["45-59"] == 1
assert row["phaseEffect"]["averageDelta"]["myXG"] == 0.7
assert row["exposureMinutes"]["total"] == 19
assert row["exposureWallClockSeconds"]["total"] == 90.5
assert row["exposureWallClockSeconds"]["samples"] == 1
assert row["outcomeAssociation"]["linkedFinishedResults"] == 1
assert row["outcomeAssociation"]["resolvedFinishedResults"] == 1
assert row["outcomeAssociation"]["wins"] == 1
assert row["outcomeAssociation"]["pointsPerMatch"] == 3
assert quality["coverage"]["finishedOutcomeResolution"] == 1

# --- data-linkage v2: decision x context x outcome cells + decisionLinkage coverage.
# The main fixture is a legacy record (no linkage fields): its linked win still
# emits a cell keyed by the entry-context recommendation, with the deterministic
# "unknown"/"no_decision" sentinels where metadata is absent.
assert summary["decisionOutcomeCells"] == [{
    "decisionPreset": "Pep_ControlledPush_att3",
    "situationKey": "unknown",
    "homeAway": "home",
    "scoreState": "winning",
    "outcome": "win",
    "populationVersion": "slf_tactical_lab_561_p01",
    "experimentId": "EXP-561-P01-0042",
    "n": 1,
    "points": 3,
}]
legacy_linkage = quality["decisionLinkage"]
assert legacy_linkage["totalMatchResults"] == 1
assert legacy_linkage["attributedResults"] == 0
assert legacy_linkage["attributionBySource"] == {}
assert legacy_linkage["unattributedResults"] == 1
assert legacy_linkage["entryContextsWithDecisionLinkage"] == 0
assert legacy_linkage["entryContextsSampled"] == 1
assert legacy_linkage["decisionSourceDistribution"] == {"live": 0, "persisted": 0}
assert legacy_linkage["decisionAgeMinutes"] == {"samples": 0, "min": None, "median": None, "max": None}
assert legacy_linkage["generatorVersionDistribution"] == {"unknown": 1}

broken_assignment = "tactical_lab_assignment|game-secret-2|EXP-561-P03-0001"
broken_state = {
    "schema": "slf_tactical_lab_match_v1",
    "populationVersion": "slf_tactical_lab_561_p03",
    "assignment": {
        "assignmentId": broken_assignment,
        "experimentId": "EXP-561-P03-0001",
        "populationVersion": "slf_tactical_lab_561_p03",
        "genomeFingerprint": "tlab-broken-result",
    },
    "activation": {"entryContext": entry},
    "completed": {
        "durationMinutes": 0,
        "elapsedWallClockMs": 12000,
        "entryContext": entry,
        "exitContext": exit_context,
        "delta": {"myXG": 0.1, "oppXG": 0.2},
    },
}
broken_snapshots = [snapshot("broken-s0", "game-secret-2", "EXP-561-P03-0001", broken_assignment, state=broken_state)]
broken_results = [{
    "resultKey": "broken-result-secret",
    "gameId": "game-secret-2",
    "status": "finished",
    "teams": [1, 2],
    "myTeam": 1,
    "score": None,
    "tacticalLab": broken_state,
}]
broken_summary, broken_quality = lab.build_outputs(broken_snapshots, broken_results)
broken_outcome = broken_summary["experiments"][0]["outcomeAssociation"]
assert broken_outcome["linkedFinishedResults"] == 1
assert broken_outcome["resolvedFinishedResults"] == 0
assert broken_outcome["unresolvedResultReasons"] == {"missing_or_invalid_score": 1}
assert broken_quality["counts"]["unresolvedResultReasons"] == {"missing_or_invalid_score": 1}
assert broken_quality["coverage"]["finishedOutcomeResolution"] == 0
# An unresolved linked result has no outcome -> no cell, no crash.
assert broken_summary["decisionOutcomeCells"] == []

# --- SLF #252 tactical data-quality: entry-context recovery, per-field counters,
# --- advisor absence reasons. Strict entryCompleteness semantics are unchanged.

# (a) activation event missing + completed.entryContext present -> entry context recovered
recovered_assignment = "tactical_lab_assignment|game-secret-3|EXP-561-P03-0002"
recovered_state = {
    "schema": "slf_tactical_lab_match_v1",
    "populationVersion": "slf_tactical_lab_561_p03",
    "assignment": {
        "assignmentId": recovered_assignment,
        "experimentId": "EXP-561-P03-0002",
        "populationVersion": "slf_tactical_lab_561_p03",
        "genomeFingerprint": "tlab1-recovered",
    },
    "activation": None,
    "completed": {
        "experimentId": "EXP-561-P03-0002",
        "durationMinutes": 12,
        "elapsedWallClockMs": 60000,
        "exitReason": "match_finished",
        "entryContext": entry,
        "exitContext": exit_context,
    },
}
recovered_summary, recovered_quality = lab.build_outputs(
    [snapshot("recovered-s0", "game-secret-3", "EXP-561-P03-0002", recovered_assignment, state=recovered_state)],
    [],
)
recovered_row = recovered_summary["experiments"][0]
assert recovered_row["activations"] == 1
assert recovered_row["completedPhases"] == 1
assert recovered_row["entryContext"]["minuteBuckets"] == {"45-59": 1}
assert recovered_row["entryContext"]["previousPreset"]["Arteta_Control433_bal3"] == 1
assert recovered_row["entryContext"]["scoreState"] == {"winning": 1}
assert recovered_row["entryContext"]["homeAway"] == {"home": 1}
assert recovered_quality["coverage"]["entryContextComplete"] == 1

# (a2) precedence: an empty activation-event context stays selected; a lower-priority
# completed.entryContext must not be field-merged into it.
precedence_assignment = "tactical_lab_assignment|game-secret-6|EXP-561-P03-0007"
precedence_state = {
    "schema": "slf_tactical_lab_match_v1",
    "populationVersion": "slf_tactical_lab_561_p03",
    "assignment": {
        "assignmentId": precedence_assignment,
        "experimentId": "EXP-561-P03-0007",
        "populationVersion": "slf_tactical_lab_561_p03",
        "genomeFingerprint": "tlab1-precedence",
    },
    "activation": None,
    "completed": {"entryContext": entry, "exitContext": exit_context},
}
precedence_summary, _ = lab.build_outputs([
    snapshot("prec-s0", "game-secret-6", "EXP-561-P03-0007", precedence_assignment, state=precedence_state),
    snapshot("prec-s1", "game-secret-6", "EXP-561-P03-0007", precedence_assignment, "activation", {}, {}),
], [])
precedence_row = precedence_summary["experiments"][0]
assert precedence_row["entryContext"]["minuteBuckets"] == {"unknown": 1}
assert "45-59" not in precedence_row["entryContext"]["minuteBuckets"]
assert precedence_row["entryContext"]["previousPreset"] == {"unknown": 1}

# (b) only exit event extra.entryContext -> entry context recovered
exit_only_assignment = "tactical_lab_assignment|game-secret-4|EXP-561-P03-0003"
exit_only_summary, exit_only_quality = lab.build_outputs(
    [snapshot("exit-only-s0", "game-secret-4", "EXP-561-P03-0003", exit_only_assignment, "exit", exit_context, {
        "durationMinutes": 19,
        "entryContext": entry,
    })],
    [],
)
exit_only_row = exit_only_summary["experiments"][0]
assert exit_only_row["activations"] == 1
assert exit_only_row["entryContext"]["minuteBuckets"] == {"45-59": 1}
assert exit_only_row["entryContext"]["homeAway"] == {"home": 1}
assert exit_only_quality["coverage"]["entryContextComplete"] == 1

# (c) nothing recoverable -> per-field counters show missing, strict completeness unchanged
unrecoverable_assignment = "tactical_lab_assignment|game-secret-5|EXP-561-P03-0005"
empty_entry = {
    "minute": None,
    "bucket": None,
    "scoreState": "unknown",
    "scoreDiff": None,
    "homeAway": "unknown",
    "strengthBucket": "unknown",
    "previous": {},
    "productionRecommendation": None,
}
unrec_summary, unrec_quality = lab.build_outputs(
    [snapshot("unrec-s0", "game-secret-5", "EXP-561-P03-0005", unrecoverable_assignment, "activation", empty_entry, {})],
    [],
)
unrec_row = unrec_summary["experiments"][0]
assert unrec_row["activations"] == 1
assert unrec_row["entryContext"]["minuteBuckets"] == {"unknown": 1}
assert unrec_quality["coverage"]["entryContextComplete"] == 0
unrec_availability = unrec_quality["entryContextFieldAvailability"]
assert unrec_availability["samples"] == 1
for field in ("minuteBucket", "scoreState", "homeAway", "previousPreset", "productionRecommendation"):
    assert unrec_availability[field] == {"available": 0, "missing": 1}, field
assert unrec_quality["productionRecommendationAbsenceReasons"] == {
    "noRuleDecisionRecorded": 1,
    "recommendationPresetMissing": 0,
}

# (d) per-field availability counters + advisor absence reason counts
null_preset_entry = {**entry, "productionRecommendation": {"presetId": None, "margin": 0}}
partial_entry = {
    "minute": None,
    "bucket": None,
    "scoreState": "unknown",
    "scoreDiff": None,
    "homeAway": "unknown",
    "strengthBucket": "even",
    "previous": {"tacticFingerprint": "manual-fingerprint"},
    "productionRecommendation": None,
}
advisor_snapshots = [
    snapshot("adv-s0", "game-secret-7", "EXP-561-P03-0006", "tactical_lab_assignment|game-secret-7|EXP-561-P03-0006", "activation", entry, {}),
    snapshot("adv-s1", "game-secret-8", "EXP-561-P03-0006", "tactical_lab_assignment|game-secret-8|EXP-561-P03-0006", "activation", null_preset_entry, {}),
    snapshot("adv-s2", "game-secret-9", "EXP-561-P03-0006", "tactical_lab_assignment|game-secret-9|EXP-561-P03-0006", "activation", partial_entry, {}),
]
advisor_summary, advisor_quality = lab.build_outputs(advisor_snapshots, [])
advisor_row = advisor_summary["experiments"][0]
assert advisor_row["entryContext"]["minuteBuckets"] == {"45-59": 2, "unknown": 1}
advisor_availability = advisor_quality["entryContextFieldAvailability"]
assert advisor_availability["samples"] == 3
assert advisor_availability["minuteBucket"] == {"available": 2, "missing": 1}
assert advisor_availability["scoreState"] == {"available": 2, "missing": 1}
assert advisor_availability["homeAway"] == {"available": 2, "missing": 1}
assert advisor_availability["previousPreset"] == {"available": 3, "missing": 0}
assert advisor_availability["productionRecommendation"] == {"available": 1, "missing": 2}
assert advisor_quality["productionRecommendationAbsenceReasons"] == {
    "noRuleDecisionRecorded": 1,
    "recommendationPresetMissing": 1,
}
assert advisor_quality["coverage"]["entryContextComplete"] == 0.3333

# (g) data-linkage v2: cells and coverage from records carrying the new client
# telemetry (live + persisted decision sources, result-level preset attribution,
# generatorVersion). Mixed with a legacy record that has no linkage fields.
linked_entry = {
    **entry,
    "homeAway": "away",
    "scoreState": "level",
    "productionRecommendation": {
        "presetId": "Pep_ControlledPush_att3",
        "situationKey": "balanced_buildup",
        "confidence": 0.62,
        "margin": 9,
        "decidedAt": 1700000000000,
        "decidedMinute": 12,
        "decisionSource": "live",
        "decisionAgeMinutes": 36,
    },
}
persisted_entry = {
    **entry,
    "homeAway": "away",
    "scoreState": "losing",
    "productionRecommendation": {
        "presetId": "Simeone_Compact442_def4",
        "situationKey": "chase_game",
        "decidedAt": 1700000000000,
        "decidedMinute": None,
        "decisionSource": "persisted",
        "decisionAgeMinutes": 95,
    },
}
linkage_assignment_a = "tactical_lab_assignment|game-secret-10|EXP-561-P03-0008"
linkage_assignment_b = "tactical_lab_assignment|game-secret-11|EXP-561-P03-0009"
linkage_assignment_c = "tactical_lab_assignment|game-secret-12|EXP-561-P03-0009"


def linkage_state(assignment_id, experiment_id):
    return {
        "schema": "slf_tactical_lab_match_v1",
        "populationVersion": "slf_tactical_lab_561_p03",
        "assignment": {
            "assignmentId": assignment_id,
            "experimentId": experiment_id,
            "populationVersion": "slf_tactical_lab_561_p03",
            "genomeFingerprint": "tlab1-linkage",
        },
        "activation": None,
        "completed": None,
    }


linkage_snapshots = [
    snapshot("link-s0", "game-secret-10", "EXP-561-P03-0008", linkage_assignment_a, "activation", linked_entry, {}),
    snapshot("link-s1", "game-secret-11", "EXP-561-P03-0009", linkage_assignment_b, "activation", persisted_entry, {}),
    snapshot("link-s2", "game-secret-12", "EXP-561-P03-0009b", linkage_assignment_c, "activation", entry, {}),
]
linkage_results = [
    {
        "resultKey": "link-result-a",
        "gameId": "game-secret-10",
        "status": "finished",
        "teams": [1, 2],
        "myTeam": 1,
        "score": {"home": 2, "away": 0},
        "lastAppliedPreset": "Pep_ControlledPush_att3",
        "lastAppliedPresetAt": 1700000300000,
        "lastAppliedPresetSource": "preset_progression",
        "generatorVersion": "5.61",
        "tacticalLab": linkage_state(linkage_assignment_a, "EXP-561-P03-0008"),
    },
    {
        "resultKey": "link-result-b",
        "gameId": "game-secret-11",
        "teams": [1, 2],
        "myTeam": 1,
        "score": {"home": 1, "away": 1},
        "lastAppliedPreset": "Simeone_Compact442_def4",
        "lastAppliedPresetAt": 1700000400000,
        "lastAppliedPresetSource": "usage_tracker",
        "generatorVersion": "5.61",
        "tacticalLab": linkage_state(linkage_assignment_b, "EXP-561-P03-0009"),
    },
    {
        # Legacy result row: no attribution fields at all.
        "resultKey": "link-result-c",
        "gameId": "game-secret-12",
        "teams": [1, 2],
        "myTeam": 1,
        "score": {"home": 0, "away": 1},
        "tacticalLab": linkage_state(linkage_assignment_c, "EXP-561-P03-0009b"),
    },
]
linkage_summary, linkage_quality = lab.build_outputs(linkage_snapshots, linkage_results)
assert linkage_summary["decisionOutcomeCells"] == [
    {
        "decisionPreset": "Pep_ControlledPush_att3",
        "situationKey": "balanced_buildup",
        "homeAway": "away",
        "scoreState": "level",
        "outcome": "win",
        "populationVersion": "slf_tactical_lab_561_p03",
        "experimentId": "EXP-561-P03-0008",
        "n": 1,
        "points": 3,
    },
    {
        "decisionPreset": "Pep_ControlledPush_att3",
        "situationKey": "unknown",
        "homeAway": "home",
        "scoreState": "winning",
        "outcome": "loss",
        "populationVersion": "slf_tactical_lab_561_p03",
        "experimentId": "EXP-561-P03-0009b",
        "n": 1,
        "points": 0,
    },
    {
        "decisionPreset": "Simeone_Compact442_def4",
        "situationKey": "chase_game",
        "homeAway": "away",
        "scoreState": "losing",
        "outcome": "draw",
        "populationVersion": "slf_tactical_lab_561_p03",
        "experimentId": "EXP-561-P03-0009",
        "n": 1,
        "points": 1,
    },
]
linkage_block = linkage_quality["decisionLinkage"]
assert linkage_block["totalMatchResults"] == 3
assert linkage_block["attributedResults"] == 2
assert linkage_block["attributionBySource"] == {"preset_progression": 1, "usage_tracker": 1}
assert linkage_block["unattributedResults"] == 1
assert linkage_block["entryContextsWithDecisionLinkage"] == 2
assert linkage_block["entryContextsSampled"] == 3
assert linkage_block["decisionSourceDistribution"] == {"live": 1, "persisted": 1}
assert linkage_block["decisionAgeMinutes"] == {"samples": 2, "min": 36, "median": 65.5, "max": 95}
assert linkage_block["generatorVersionDistribution"] == {"5.61": 2, "unknown": 1}
# Absence-reasons shape and semantics are unchanged by the v2 block.
assert linkage_quality["productionRecommendationAbsenceReasons"] == {
    "noRuleDecisionRecorded": 0,
    "recommendationPresetMissing": 0,
}
assert set(linkage_quality["productionRecommendationAbsenceReasons"]) == {"noRuleDecisionRecorded", "recommendationPresetMissing"}
assert all(isinstance(value, int) for value in linkage_block["decisionSourceDistribution"].values())
assert all(cell["outcome"] in {"win", "draw", "loss"} and isinstance(cell["n"], int) and isinstance(cell["points"], int)
           for cell in linkage_summary["decisionOutcomeCells"])

# (e) strict entryCompleteness semantics unchanged on the existing fixtures
assert quality["coverage"]["entryContextComplete"] == 1
assert quality["coverage"]["exitContextComplete"] == 1
assert quality["coverage"]["knownPreviousTactic"] == 1
assert broken_quality["coverage"]["entryContextComplete"] == 1
assert recovered_quality["coverage"]["entryContextComplete"] == 1
assert exit_only_quality["coverage"]["entryContextComplete"] == 1

# (f) privacy flags stay false on every sanitized output; counters are counts only
for payload in (summary, quality, recovered_summary, recovered_quality, exit_only_summary,
                exit_only_quality, unrec_summary, unrec_quality, advisor_summary, advisor_quality,
                linkage_summary, linkage_quality):
    assert payload["privacy"]["containsRawGameId"] is False
    assert payload["privacy"]["containsAssignmentId"] is False
    assert payload["privacy"]["containsEventKey"] is False
    assert payload["privacy"]["containsTeamNames"] is False
availability_all = quality["entryContextFieldAvailability"]
assert availability_all["samples"] == 1
for field in ("minuteBucket", "scoreState", "homeAway", "previousPreset", "productionRecommendation"):
    assert availability_all[field] == {"available": 1, "missing": 0}, field
    assert all(isinstance(value, int) for value in availability_all[field].values())
assert quality["productionRecommendationAbsenceReasons"] == {
    "noRuleDecisionRecorded": 0,
    "recommendationPresetMissing": 0,
}
assert all(isinstance(value, int) for value in quality["productionRecommendationAbsenceReasons"].values())

serialized_new = json.dumps({
    "recovered": [recovered_summary, recovered_quality],
    "exitOnly": [exit_only_summary, exit_only_quality],
    "unrecoverable": [unrec_summary, unrec_quality],
    "advisor": [advisor_summary, advisor_quality],
    "precedence": precedence_summary,
    "linkage": [linkage_summary, linkage_quality],
}, ensure_ascii=False)
for secret in ("game-secret-3", "game-secret-4", "game-secret-6", "game-secret-7", "game-secret-8", "game-secret-9",
               "game-secret-10", "game-secret-11", "game-secret-12",
               recovered_assignment, exit_only_assignment, precedence_assignment, unrecoverable_assignment,
               linkage_assignment_a, linkage_assignment_b, linkage_assignment_c,
               "link-result-a", "link-result-b", "link-result-c",
               "event-activation", "event-exit"):
    assert secret not in serialized_new, secret

serialized = json.dumps({"summary": summary, "quality": quality}, ensure_ascii=False)
for secret in ("game-secret-1", assignment, "result-secret", "event-activation"):
    assert secret not in serialized, secret
assert summary["privacy"]["containsRawGameId"] is False

# --- issue #512: exact integer gate, sufficiency, exclusions, arm identity.
# The 70% gate is 10*n >= 7*d on integers: 135/192 passes (70.31%) while
# 134/192 fails (69.79%). With the 89/192 baseline the fixed denominator needs
# 46 more links; under the growing denominator (every future activation
# linked) 151 more still fail and 152 pass: 240/343 = 69.97% vs 241/344 = 70.06%.
baseline_gate = lab.coverage_gate(89, 192)
assert baseline_gate["passes"] is False
assert baseline_gate["additionalToPass"] == 46
assert lab.coverage_gate(135, 192)["passes"] is True
assert lab.coverage_gate(134, 192)["passes"] is False
assert lab.coverage_gate(89 + 151, 192 + 151)["passes"] is False
assert lab.coverage_gate(89 + 152, 192 + 152)["passes"] is True
assert lab.coverage_gate(241, 344)["passes"] is True
growing = lab.growing_denominator_gate(89, 192)
assert growing["additionalLinkedActivations"] == 152
assert growing["projectedPasses"] is True
# Historical evidence is unchanged by a projection.
assert lab.coverage_gate(89, 192) == baseline_gate
# A zero denominator is not applicable and never passes (0/0 and n/0).
zero_gate = lab.coverage_gate(0, 0)
assert zero_gate["applicable"] is False
assert zero_gate["passes"] is False
assert lab.coverage_gate(5, 0)["passes"] is False
assert lab.growing_denominator_gate(0, 0)["projectedPasses"] is False

P05_VERSION = "slf_tactical_lab_561_p05"


def p05_state(assignment_id, experiment_id, activation=None, completed=None):
    return {
        "schema": "slf_tactical_lab_match_v1",
        "populationVersion": P05_VERSION,
        "assignment": {
            "assignmentId": assignment_id,
            "experimentId": experiment_id,
            "populationVersion": P05_VERSION,
            "genomeFingerprint": "tlab1-p05",
        },
        "activation": activation,
        "completed": completed,
    }


def p05_completed(experiment_id, entry_context):
    return {
        "experimentId": experiment_id,
        "fromMinute": 10,
        "toMinute": 25,
        "durationMinutes": 15,
        "elapsedWallClockMs": 50000,
        "exitReason": "tactic_changed",
        "entryContext": entry_context,
        "exitContext": exit_context,
        "delta": {"myXG": 0.2},
    }


p05_a1 = "tactical_lab_assignment|game-p05-1|EXP-561-P05-0001"
p05_a2 = "tactical_lab_assignment|game-p05-2|EXP-561-P05-0001"
p05_a3 = "tactical_lab_assignment|game-p05-3|EXP-561-P05-0002"
p05_a4 = "tactical_lab_assignment|game-p05-4|EXP-561-P05-0002"
p05_snapshots = [
    snapshot("p05-s0", "game-p05-1", "EXP-561-P05-0001", p05_a1),
    snapshot("p05-s1", "game-p05-1", "EXP-561-P05-0001", p05_a1, "activation", linked_entry, {},
             p05_state(p05_a1, "EXP-561-P05-0001",
                       activation={"entryContext": linked_entry},
                       completed=p05_completed("EXP-561-P05-0001", linked_entry))),
    snapshot("p05-s2", "game-p05-2", "EXP-561-P05-0001", p05_a2, "activation", empty_entry, {},
             p05_state(p05_a2, "EXP-561-P05-0001",
                       activation={"entryContext": empty_entry},
                       completed=p05_completed("EXP-561-P05-0001", empty_entry))),
    snapshot("p05-s3", "game-p05-3", "EXP-561-P05-0002", p05_a3, "activation", persisted_entry, {},
             p05_state(p05_a3, "EXP-561-P05-0002", activation={"entryContext": persisted_entry})),
    snapshot("p05-s4", "game-p05-4", "EXP-561-P05-0002", p05_a4, state=p05_state(p05_a4, "EXP-561-P05-0002")),
]
p05_results = [
    {"resultKey": "p05-r1", "gameId": "game-p05-1", "status": "finished", "teams": [1, 2], "myTeam": 1,
     "score": {"home": 2, "away": 0}, "lastAppliedPreset": "Pep_ControlledPush_att3",
     "tacticalLab": p05_state(p05_a1, "EXP-561-P05-0001")},
    {"resultKey": "p05-r2", "gameId": "game-p05-2", "status": "finished", "teams": [1, 2], "myTeam": 1,
     "score": {"home": 1, "away": 1}, "tacticalLab": p05_state(p05_a2, "EXP-561-P05-0001")},
    {"resultKey": "p05-r3", "gameId": "game-p05-3", "status": "finished", "teams": [1, 2], "myTeam": 1,
     "score": None, "tacticalLab": p05_state(p05_a3, "EXP-561-P05-0002")},
]
p05_summary, p05_quality = lab.build_outputs(p05_snapshots, p05_results)
sufficiency = p05_quality["sufficiency"]
assert sufficiency["schema"] == "slf_tactical_lab_sufficiency_v1"
assert sufficiency["prospectivePopulationVersion"] == P05_VERSION
p05_scope = sufficiency["prospectiveP05"]
assert p05_scope["raw"] == {
    "assignments": 4,
    "activations": 3,
    "completedPhases": 2,
    "linkedFinishedResults": 3,
    "resolvedFinishedResults": 2,
    "entryContexts": 3,
    "eligibleResults": 3,
    "attributedResults": 1,
}
assert p05_scope["analysisEligible"] == {"activations": 1, "excludedActivations": 2}
assert p05_scope["exclusions"]["byReason"] == {
    "missingCompletedPhase": 1,
    "missingDecisionRecommendation": 1,
    "unresolvedResultOutcome": 1,
}
assert p05_scope["exclusions"]["policy"] == "analytical_exclusion_only_never_deletion"
assert p05_scope["exclusions"]["zeroActivationArms"] == 0
assert p05_scope["exclusions"]["singleActivationArms"] == 1  # EXP-561-P05-0002 has one activation: analytical exclusion, not corruption
assert p05_scope["metrics"]["finishedResultLinkageAmongActivations"]["passes"] is True
assert p05_scope["metrics"]["completedActivationsWithResolvedOutcomes"]["numerator"] == 2
assert p05_scope["metrics"]["completedActivationsWithResolvedOutcomes"]["denominator"] == 2
assert p05_scope["metrics"]["productionDecisionAvailability"]["numerator"] == 2
assert p05_scope["metrics"]["productionDecisionAvailability"]["denominator"] == 3
assert p05_scope["metrics"]["productionDecisionAvailability"]["passes"] is False
assert p05_scope["metrics"]["finalPresetAttributionAmongEligibleResults"]["numerator"] == 1
assert p05_scope["metrics"]["finalPresetAttributionAmongEligibleResults"]["denominator"] == 3
assert p05_scope["gate"]["fixedDenominator"] == lab.coverage_gate(3, 3)
assert p05_scope["gate"]["growingDenominator"]["additionalLinkedActivations"] == 0
arms_by_id = {arm["experimentId"]: arm for arm in p05_scope["arms"]}
assert arms_by_id["EXP-561-P05-0001"]["assignments"] == 2
assert arms_by_id["EXP-561-P05-0001"]["activations"] == 2
assert arms_by_id["EXP-561-P05-0001"]["completedPhases"] == 2
assert arms_by_id["EXP-561-P05-0001"]["linkedResults"] == 2
assert arms_by_id["EXP-561-P05-0001"]["resolvedResults"] == 2
assert arms_by_id["EXP-561-P05-0002"]["assignments"] == 2
assert arms_by_id["EXP-561-P05-0002"]["activations"] == 1
assert arms_by_id["EXP-561-P05-0002"]["completedPhases"] == 0
assert arms_by_id["EXP-561-P05-0002"]["linkedResults"] == 1
assert arms_by_id["EXP-561-P05-0002"]["resolvedResults"] == 0
assert sufficiency["cumulative"]["raw"]["assignments"] == 4
assert sufficiency["legacyPopulationVersions"] == {}
# --- F6: exclusions feed the analysis-eligible denominators; raw stays raw.
# One extra activation with an incomplete entry context is excluded: the raw
# counts and the raw metric denominators grow, the analysis-eligible ones do not.
extra_assignment = "tactical_lab_assignment|game-p05-5|EXP-561-P05-0001"
extra_snapshots = p05_snapshots + [
    snapshot("p05-s5", "game-p05-5", "EXP-561-P05-0001", extra_assignment, "activation", empty_entry, {},
             p05_state(extra_assignment, "EXP-561-P05-0001", activation={"entryContext": empty_entry})),
]
_, extra_quality = lab.build_outputs(extra_snapshots, p05_results)
extra_scope = extra_quality["sufficiency"]["prospectiveP05"]
assert extra_scope["raw"]["activations"] == p05_scope["raw"]["activations"] + 1
assert extra_scope["analysisEligible"]["activations"] == p05_scope["analysisEligible"]["activations"]
assert extra_scope["analysisEligible"]["excludedActivations"] == p05_scope["analysisEligible"]["excludedActivations"] + 1
assert extra_scope["analysisEligibleMetrics"]["resolvedOutcomeShare"]["denominator"] == \
       p05_scope["analysisEligibleMetrics"]["resolvedOutcomeShare"]["denominator"]
assert extra_scope["metrics"]["finishedResultLinkageAmongActivations"]["denominator"] == \
       p05_scope["metrics"]["finishedResultLinkageAmongActivations"]["denominator"] + 1
assert p05_scope["analysisEligibleMetrics"]["denominator"] == "analysis_eligible_activations"
assert p05_scope["analysisEligibleMetrics"]["resolvedOutcomeShareDenominator"] == "activations_with_linked_finished_result"
# Resolution-independent denominator: 3 linked results, only 2 resolved
# outcomes (the third row is linked with an unparseable score), so the share
# is a real 2/3, not the tautological 1/1 of an analysis-eligible denominator.
share = p05_scope["analysisEligibleMetrics"]["resolvedOutcomeShare"]
assert share == lab.coverage_gate(2, 3), share
assert share["denominator"] > share["numerator"], share
assert share["passes"] is False, share
assert p05_scope["analysisEligibleMetrics"]["outcomeCounts"] == {"win": 1}
assert [arm["experimentId"] for arm in p05_scope["analysisEligibleArms"]] == ["EXP-561-P05-0001"]
assert p05_scope["analysisEligibleArms"][0]["activations"] == 1
# A reason-coded exclusion is an analytical exclusion only: the raw row stays.
assert p05_scope["raw"]["activations"] == 3
# Decision availability diagnostics.
assert p05_quality["decisionAvailability"]["decisionLinked"] == 2
assert p05_quality["decisionAvailability"]["noRecommendationObject"] == 1
assert quality["decisionAvailability"]["presetWithoutLinkageMetadata"] == 1
assert quality["decisionAvailability"]["decisionLinked"] == 0
assert linkage_quality["decisionAvailability"]["decisionLinked"] == 2
assert linkage_quality["decisionAvailability"]["presetWithoutLinkageMetadata"] == 1
# Explicit absence reasons forwarded from the client stay separate.
diag_assignment = "tactical_lab_assignment|game-diag|EXP-561-P05-0009"
diag_entry = {
    "minute": 5,
    "productionRecommendation": None,
    "productionRecommendationAbsence": "advisor_unavailable",
    "persistedDecisionAbsence": "game_identity_rejected",
}
_, diag_quality = lab.build_outputs([
    snapshot("diag-s0", "game-diag", "EXP-561-P05-0009", diag_assignment, "activation", diag_entry, {},
             p05_state(diag_assignment, "EXP-561-P05-0009"))
], [])
assert diag_quality["decisionAvailability"]["absenceReasons"] == {"advisor_unavailable": 1}
assert diag_quality["decisionAvailability"]["persistedDecisionAbsenceReasons"] == {"game_identity_rejected": 1}

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    cache = root / "cache"
    out = root / "out"
    (cache).mkdir(parents=True)
    (out / "rag").mkdir(parents=True)
    (cache / "match_snapshots_v2.json").write_text(json.dumps(snapshots), encoding="utf-8")
    (cache / "match_results_v2.json").write_text(json.dumps(results), encoding="utf-8")
    (out / "manifest.json").write_text(json.dumps({"files": {}, "recommendedReadOrder": ["data/match_outcomes_summary.json"]}), encoding="utf-8")
    (out / "rag" / "catalog.json").write_text(json.dumps({"sources": []}), encoding="utf-8")
    (out / "rag" / "search_index.json").write_text(json.dumps({"items": [], "count": 0}), encoding="utf-8")
    (out / "ai_context.md").write_text("# AI context\n", encoding="utf-8")
    assert lab.main(["--out", str(out), "--cache-dir", str(cache)]) == 0
    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["files"]["tacticalLabSummary"]["exists"] is True
    assert manifest["files"]["tacticalLabQuality"]["exists"] is True
    assert manifest["recommendedReadOrder"][:2] == ["data/tactical_lab_quality.json", "data/tactical_lab_summary.json"]
    catalog = json.loads((out / "rag" / "catalog.json").read_text(encoding="utf-8"))
    assert {row["id"] for row in catalog["sources"]} >= {"tactical_lab_summary", "tactical_lab_quality"}
    search = json.loads((out / "rag" / "search_index.json").read_text(encoding="utf-8"))
    assert any(row["id"] == "tactical_lab_v1_summary" for row in search["items"])
    assert "Tactical Lab v1" in (out / "ai_context.md").read_text(encoding="utf-8")

print("tactical lab v1 safe aggregation, privacy and RAG integration: OK")
