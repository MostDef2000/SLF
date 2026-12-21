#!/usr/bin/env python3
"""Build privacy-safe Tactical Lab v1 aggregates from cached tactical collections."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slf_common_utils import read_json, write_json  # noqa: E402

SUMMARY_SCHEMA = "slf_tactical_lab_summary_v2"
QUALITY_SCHEMA = "slf_tactical_lab_quality_v2"
SUFFICIENCY_SCHEMA = "slf_tactical_lab_sufficiency_v1"
POPULATION_FALLBACK = "slf_tactical_lab_561_p01"
# The current season population (issue #512). P04 and older versions stay
# resolvable legacy populations; only P05 is prospective.
PROSPECTIVE_POPULATION = "slf_tactical_lab_561_p05"
SUFFICIENCY_GATE_PCT = 70
MINUTE_BUCKETS = ((0, 14, "0-14"), (15, 29, "15-29"), (30, 44, "30-44"), (45, 59, "45-59"), (60, 74, "60-74"), (75, 200, "75+"))


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()




def as_records(value: Any) -> List[Dict[str, Any]]:
    if isinstance(value, list):
        return [row for row in value if isinstance(row, dict)]
    if isinstance(value, dict):
        for key in ("data", "items", "records", "results"):
            if isinstance(value.get(key), list):
                return [row for row in value[key] if isinstance(row, dict)]
    return []


def number(value: Any) -> Optional[float]:
    try:
        parsed = float(value)
        return parsed if math.isfinite(parsed) else None
    except (TypeError, ValueError):
        return None


def integer(value: Any) -> Optional[int]:
    parsed = number(value)
    return int(parsed) if parsed is not None else None


def ratio(numerator: int, denominator: int) -> float:
    return round((numerator / denominator) if denominator else 0.0, 4)


def rounded(value: float, digits: int = 4) -> float:
    return round(float(value), digits)


def average(values: Iterable[Any]) -> Optional[float]:
    rows = [parsed for value in values if (parsed := number(value)) is not None]
    return rounded(sum(rows) / len(rows)) if rows else None


def median(values: Iterable[Any]) -> Optional[float]:
    rows = sorted(parsed for value in values if (parsed := number(value)) is not None)
    if not rows:
        return None
    middle = len(rows) // 2
    if len(rows) % 2:
        return rounded(rows[middle])
    return rounded((rows[middle - 1] + rows[middle]) / 2)


def minute_bucket(value: Any) -> str:
    minute = integer(value)
    if minute is None:
        return "unknown"
    for low, high, label in MINUTE_BUCKETS:
        if low <= minute <= high:
            return label
    return "unknown"


def counter_dict(values: Iterable[Any]) -> Dict[str, int]:
    counter = Counter(str(value or "unknown") for value in values)
    return dict(sorted(counter.items(), key=lambda item: (-item[1], item[0])))


def assignment_from_state(state: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(state, dict):
        return None
    assignment = state.get("assignment")
    if not isinstance(assignment, dict):
        return None
    experiment_id = str(assignment.get("experimentId") or "").strip()
    assignment_id = str(assignment.get("assignmentId") or "").strip()
    if not experiment_id or not assignment_id:
        return None
    return assignment


def lab_state(record: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    state = record.get("tacticalLab")
    return state if isinstance(state, dict) else None


def lifecycle(record: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    event = record.get("tacticalLabEvent")
    if not isinstance(event, dict) or event.get("schema") != "slf_tactical_lab_event_v1":
        return None
    if event.get("kind") not in {"activation", "exit"}:
        return None
    return event


def owned_result_diagnostic(record: Dict[str, Any]) -> Tuple[Optional[str], str]:
    if not isinstance(record, dict) or not record:
        return None, "missing_result_record"
    score = record.get("score") if isinstance(record.get("score"), dict) else {}
    teams = record.get("teams") if isinstance(record.get("teams"), list) else []
    my_team = record.get("myTeam")
    if len(teams) < 2:
        return None, "missing_teams"
    if my_team is None:
        return None, "missing_my_team"
    home = integer(score.get("home"))
    away = integer(score.get("away"))
    if home is None or away is None:
        return None, "missing_or_invalid_score"
    try:
        home_team = int(teams[0])
        away_team = int(teams[1])
        owned_team = int(my_team)
    except (TypeError, ValueError):
        home_team = str(teams[0])
        away_team = str(teams[1])
        owned_team = str(my_team)
    if owned_team == home_team:
        mine, theirs = home, away
    elif owned_team == away_team:
        mine, theirs = away, home
    else:
        return None, "owned_team_not_in_teams"
    return ("win" if mine > theirs else "loss" if mine < theirs else "draw"), "resolved"


def owned_result(record: Dict[str, Any]) -> Optional[str]:
    return owned_result_diagnostic(record)[0]


def safe_previous(context: Dict[str, Any]) -> str:
    previous = context.get("previous") if isinstance(context.get("previous"), dict) else {}
    preset = str(previous.get("presetId") or "").strip()
    if preset:
        return preset
    return "manual" if previous.get("tacticFingerprint") else "unknown"


# data-linkage v1: additive decision-linkage fields the client may carry on an
# entry context's productionRecommendation object. Their presence marks the
# context as decision-linked; legacy contexts without them stay valid.
DECISION_LINKAGE_FIELDS = ("decidedAt", "decidedMinute", "decisionSource", "decisionAgeMinutes")
OUTCOME_POINTS = {"win": 3, "draw": 1, "loss": 0}


def decision_linkage_recommendation(entry: Any) -> Optional[Dict[str, Any]]:
    """Return the entry-context recommendation when it carries decision linkage metadata.

    Legacy entry contexts (no linkage fields, or no recommendation object at
    all) are unlinked: the caller counts them as such and never fabricates
    decision metadata.
    """
    recommendation = entry.get("productionRecommendation") if isinstance(entry, dict) else None
    if not isinstance(recommendation, dict):
        return None
    if not any(field in recommendation for field in DECISION_LINKAGE_FIELDS):
        return None
    return recommendation


def decision_cell_key(
    entry: Any, result: str, population: str = "", experiment: str = ""
) -> Tuple[str, str, str, str, str, str, str]:
    """Aggregatable decision x context x outcome x arm cell key.

    Follows the match_outcomes summary conventions: outcome is win/draw/loss,
    missing context values fall back to the deterministic "unknown" sentinel
    (same convention as counter_dict/minute_bucket). A linked result whose
    entry context carries no decision recommendation keys under
    "no_decision" so cells stay summable per (decision, context, outcome).
    Arm identity (population version + experiment id) is part of the key so
    two arms sharing a decision preset are never merged.
    """
    recommendation = entry.get("productionRecommendation") if isinstance(entry, dict) else None
    preset = str(recommendation.get("presetId") or "").strip() if isinstance(recommendation, dict) else ""
    situation = str(recommendation.get("situationKey") or "").strip() if isinstance(recommendation, dict) else ""
    home_away = str(entry.get("homeAway") or "").strip() if isinstance(entry, dict) else ""
    score_state = str(entry.get("scoreState") or "").strip() if isinstance(entry, dict) else ""
    return (
        preset or "no_decision",
        situation or "unknown",
        home_away or "unknown",
        score_state or "unknown",
        result,
        population or "unknown",
        experiment or "unknown",
    )


def coverage_gate(numerator: int, denominator: int) -> Dict[str, Any]:
    """Exact integer 70% gate: 10*numerator >= 7*denominator.

    Integer arithmetic only: a rounded percentage can never flip the verdict
    (135/192 = 70.31% passes, 134/192 = 69.79% fails). A zero denominator is
    not applicable and never passes.
    """
    numerator = int(numerator)
    denominator = int(denominator)
    return {
        "numerator": numerator,
        "denominator": denominator,
        "ratio": ratio(numerator, denominator),
        "thresholdPct": SUFFICIENCY_GATE_PCT,
        "formula": "10*numerator >= 7*denominator",
        "applicable": denominator > 0,
        "passes": denominator > 0 and 10 * numerator >= 7 * denominator,
        "additionalToPass": max(0, math.ceil(7 * denominator / 10) - numerator) if denominator > 0 else 0,
    }


def growing_denominator_gate(numerator: int, denominator: int) -> Dict[str, Any]:
    """Arithmetic projection when every future activation is fully linked.

    The denominator grows together with the numerator, so the required extra
    count solves 10*(n+x) >= 7*(d+x), i.e. 3x >= 7d - 10n. This is an
    arithmetic assumption only: it promises no time-based convergence and
    predicts no future activations.
    """
    numerator = int(numerator)
    denominator = int(denominator)
    required = 0
    if not (denominator > 0 and 10 * numerator >= 7 * denominator):
        required = max(0, math.ceil((7 * denominator - 10 * numerator) / 3))
    projected = coverage_gate(numerator + required, denominator + required)
    return {
        "assumption": "every future activation is fully linked",
        "additionalLinkedActivations": required,
        "projectedNumerator": numerator + required,
        "projectedDenominator": denominator + required,
        "projectedRatio": projected["ratio"],
        "projectedPasses": projected["passes"],
    }


def arm_key(row: Dict[str, Any]) -> str:
    return f"{row.get('populationVersion') or POPULATION_FALLBACK}|{row.get('experimentId') or 'unknown'}"


def arm_counts(rows: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Per-arm assignment/activation/completion/linkage/resolution counts."""
    groups: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for row in rows:
        groups[arm_key(row)].append(row)
    arms: List[Dict[str, Any]] = []
    for key in sorted(groups):
        group = groups[key]
        population, experiment = key.split("|", 1)
        entries = [row["entry"] for row in group if row["activated"] and isinstance(row.get("entry"), dict)]
        arms.append({
            "populationVersion": population,
            "experimentId": experiment,
            "assignments": len(group),
            "activations": sum(1 for row in group if row["activated"]),
            "completedPhases": sum(1 for row in group if row["completed"]),
            "linkedResults": sum(1 for row in group if row["activated"] and row["resultLinked"]),
            "resolvedResults": sum(1 for row in group if row["activated"] and row["result"] in OUTCOME_POINTS),
            "completedWithResolvedOutcome": sum(1 for row in group if row["completed"] and row["result"] in OUTCOME_POINTS),
            "decisionLinkedEntries": sum(1 for entry in entries if decision_linkage_recommendation(entry) is not None),
        })
    return arms


def sufficiency_scope(rows: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    """One population scope: raw counts, exclusions, per-arm counts, 4 metrics.

    The four metrics are independent (no composite): finished-result linkage
    among activations, completed activations with resolved outcomes,
    production-decision availability/completeness, and final-preset
    attribution among eligible results. They stay on the raw denominators
    because they are data-quality measures of exactly the rows they count.

    Reason-coded exclusions feed the analysis-eligible block: arm counts and
    the decision/outcome metrics are recomputed over activations with NO
    exclusion reason, so an excluded activation moves the analysis-eligible
    denominators while the raw block keeps the unfiltered counts next to
    them. The one exception is ``resolvedOutcomeShare``: its denominator is
    every activation with a linked finished result (resolution-independent),
    so an unresolved outcome lowers the share instead of shrinking both
    numerator and denominator together.
    """
    activations = [row for row in rows if row["activated"]]
    completed = [row for row in rows if row["completed"]]
    linked = [row for row in activations if row["resultLinked"]]
    resolved = [row for row in linked if row["result"] in OUTCOME_POINTS]
    completed_resolved = [row for row in completed if row["result"] in OUTCOME_POINTS]
    entries = [row["entry"] for row in activations if isinstance(row.get("entry"), dict)]
    decision_available = sum(1 for entry in entries if completeness(entry, ("productionRecommendation.presetId",)))
    decision_linked = sum(1 for entry in entries if decision_linkage_recommendation(entry) is not None)
    decision_complete = sum(
        1 for entry in entries
        if completeness(entry, (
            "productionRecommendation.presetId",
            "productionRecommendation.decidedAt",
            "productionRecommendation.decisionSource",
        ))
    )
    eligible_results = [row for row in linked if isinstance(row.get("resultAttribution"), dict)]
    attributed = [row for row in eligible_results if completeness(row["resultAttribution"], ("lastAppliedPreset",))]

    # Reason-coded analytical exclusions: excluded from analysis denominators,
    # never deleted and never called corrupt.
    exclusion_counts: Counter[str] = Counter()
    primary_counts: Counter[str] = Counter()
    excluded = 0
    activation_reasons: List[List[str]] = []
    for row in activations:
        reasons: List[str] = []
        if not isinstance(row.get("entry"), dict):
            reasons.append("missingEntryContext")
        elif not completeness(row["entry"], ("productionRecommendation.presetId",)):
            reasons.append("missingDecisionRecommendation")
        if not row["completed"]:
            reasons.append("missingCompletedPhase")
        if not row["resultLinked"]:
            reasons.append("missingFinishedResult")
        elif row["result"] not in OUTCOME_POINTS:
            reasons.append("unresolvedResultOutcome")
        activation_reasons.append(reasons)
        if reasons:
            excluded += 1
            primary_counts[reasons[0]] += 1
            for reason in reasons:
                exclusion_counts[reason] += 1
    # Analysis-eligible = every activation with no exclusion reason. This set
    # is the denominator of the analysis-eligible arm counts and of the
    # decision/outcome metrics below; the raw metrics keep the unfiltered
    # denominators.
    analysis_eligible = [
        row for row, reasons in zip(activations, activation_reasons) if not reasons
    ]
    # Outcome-resolution share uses a denominator defined independently of
    # outcome resolution: every activation that reached a finished result
    # (linked), including rows whose outcome is still unresolved. A resolved
    # outcome can therefore be a strict subset and the share can be < 1.0;
    # deriving it from analysis_eligible would make it tautologically 1.0,
    # because unresolved outcomes are already excluded there.
    outcome_eligible = [row for row in activations if row["resultLinked"]]
    eligible_resolved = [row for row in analysis_eligible if row["result"] in OUTCOME_POINTS]
    eligible_outcomes = Counter(row["result"] for row in eligible_resolved)
    eligible_wins = eligible_outcomes.get("win", 0)
    eligible_draws = eligible_outcomes.get("draw", 0)
    arms = arm_counts(rows)
    metrics = {
        "finishedResultLinkageAmongActivations": coverage_gate(len(linked), len(activations)),
        "completedActivationsWithResolvedOutcomes": coverage_gate(len(completed_resolved), len(completed)),
        "productionDecisionAvailability": {
            **coverage_gate(decision_complete, len(entries)),
            "recommendationAvailable": decision_available,
            "decisionLinked": decision_linked,
            "samples": len(entries),
        },
        "finalPresetAttributionAmongEligibleResults": coverage_gate(len(attributed), len(eligible_results)),
    }
    return {
        "raw": {
            "assignments": len(rows),
            "activations": len(activations),
            "completedPhases": len(completed),
            "linkedFinishedResults": len(linked),
            "resolvedFinishedResults": len(resolved),
            "entryContexts": len(entries),
            "eligibleResults": len(eligible_results),
            "attributedResults": len(attributed),
        },
        "analysisEligible": {
            "activations": len(analysis_eligible),
            "excludedActivations": excluded,
        },
        "analysisEligibleArms": arm_counts(analysis_eligible),
        "analysisEligibleMetrics": {
            "denominator": "analysis_eligible_activations",
            "resolvedOutcomeShareDenominator": "activations_with_linked_finished_result",
            "resolvedOutcomeShare": coverage_gate(len(resolved), len(outcome_eligible)),
            "winRate": ratio(eligible_wins, len(eligible_resolved)),
            "pointsPerMatch": rounded((3 * eligible_wins + eligible_draws) / len(eligible_resolved), 3)
            if eligible_resolved
            else None,
            "outcomeCounts": dict(sorted(eligible_outcomes.items())),
        },
        "exclusions": {
            "byReason": dict(sorted(exclusion_counts.items())),
            "primaryReason": dict(sorted(primary_counts.items())),
            "zeroActivationArms": sum(1 for arm in arms if arm["activations"] == 0),
            "singleActivationArms": sum(1 for arm in arms if arm["activations"] == 1),
            "policy": "analytical_exclusion_only_never_deletion",
        },
        "arms": arms,
        "metrics": metrics,
        "gate": {
            "thresholdPct": SUFFICIENCY_GATE_PCT,
            "integerComparison": "10*numerator >= 7*denominator",
            "fixedDenominator": coverage_gate(len(linked), len(activations)),
            "growingDenominator": growing_denominator_gate(len(linked), len(activations)),
        },
    }


def build_sufficiency(rows: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    """Population-specific sufficiency: prospective P05 and cumulative independently."""
    p05_rows = [row for row in rows if row.get("populationVersion") == PROSPECTIVE_POPULATION]
    legacy = Counter(
        str(row.get("populationVersion") or POPULATION_FALLBACK)
        for row in rows
        if row.get("populationVersion") != PROSPECTIVE_POPULATION
    )
    return {
        "schema": SUFFICIENCY_SCHEMA,
        "prospectivePopulationVersion": PROSPECTIVE_POPULATION,
        "legacyPopulationVersions": dict(sorted(legacy.items())),
        "prospectiveP05": sufficiency_scope(p05_rows),
        "cumulative": sufficiency_scope(rows),
        "notes": [
            "The four metrics are reported independently; there is no composite score.",
            "The 70% gate is an exact integer comparison, never a rounded percentage.",
            "Zero/one-activation arms and missing-decision records are analytical exclusions, never deletion candidates.",
            "No time-based convergence is promised; required counts are arithmetic only.",
        ],
    }


def decision_availability(entry_contexts: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    """Explicit decision-availability diagnostics for entry contexts (counts only)."""
    counts: Counter[str] = Counter()
    for row in entry_contexts:
        recommendation = row.get("productionRecommendation")
        if not isinstance(recommendation, dict):
            counts["noRecommendationObject"] += 1
            continue
        if not completeness(recommendation, ("presetId",)):
            counts["recommendationWithoutPreset"] += 1
            continue
        counts["recommendationWithPreset"] += 1
        if not any(field in recommendation for field in DECISION_LINKAGE_FIELDS):
            counts["presetWithoutLinkageMetadata"] += 1
            continue
        counts["decisionLinked"] += 1
        for field in DECISION_LINKAGE_FIELDS:
            if recommendation.get(field) in (None, ""):
                counts[f"missing_{field}"] += 1
    absence = Counter(str(row.get("productionRecommendationAbsence")) for row in entry_contexts if row.get("productionRecommendationAbsence"))
    persisted_absence = Counter(str(row.get("persistedDecisionAbsence")) for row in entry_contexts if row.get("persistedDecisionAbsence"))
    return {
        "samples": len(entry_contexts),
        "recommendationWithPreset": counts.get("recommendationWithPreset", 0),
        "presetWithoutLinkageMetadata": counts.get("presetWithoutLinkageMetadata", 0),
        "decisionLinked": counts.get("decisionLinked", 0),
        "noRecommendationObject": counts.get("noRecommendationObject", 0),
        "recommendationWithoutPreset": counts.get("recommendationWithoutPreset", 0),
        "missingLinkageFields": {field: counts.get(f"missing_{field}", 0) for field in DECISION_LINKAGE_FIELDS},
        "absenceReasons": dict(sorted(absence.items())),
        "persistedDecisionAbsenceReasons": dict(sorted(persisted_absence.items())),
    }


def completeness(context: Any, fields: Sequence[str]) -> bool:
    if not isinstance(context, dict):
        return False
    for field in fields:
        current: Any = context
        for part in field.split("."):
            if not isinstance(current, dict) or part not in current:
                return False
            current = current.get(part)
        if current in (None, "", "unknown"):
            return False
    return True


def collect_evidence(snapshots: Sequence[Dict[str, Any]], results: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    assignments: Dict[str, Dict[str, Any]] = {}
    activation_events: Dict[str, Dict[str, Any]] = {}
    exit_events: Dict[str, Dict[str, Any]] = {}
    result_by_assignment: Dict[str, Dict[str, Any]] = {}
    duplicate_events = 0

    def remember_state(record: Dict[str, Any], is_result: bool = False) -> None:
        state = lab_state(record)
        assignment = assignment_from_state(state)
        if not assignment:
            return
        assignment_id = str(assignment["assignmentId"])
        current = assignments.get(assignment_id, {})
        assignments[assignment_id] = {
            "assignmentId": assignment_id,
            "experimentId": str(assignment.get("experimentId") or current.get("experimentId") or ""),
            "populationVersion": str(assignment.get("populationVersion") or state.get("populationVersion") or current.get("populationVersion") or POPULATION_FALLBACK),
            "genomeFingerprint": str(assignment.get("genomeFingerprint") or current.get("genomeFingerprint") or ""),
            "activation": state.get("activation") if isinstance(state.get("activation"), dict) else current.get("activation"),
            "completed": state.get("completed") if isinstance(state.get("completed"), dict) else current.get("completed"),
        }
        if is_result:
            result_by_assignment[assignment_id] = record

    for record in snapshots:
        remember_state(record)
        event = lifecycle(record)
        if not event:
            continue
        event_key = str(event.get("eventKey") or "").strip()
        assignment_id = str(event.get("assignmentId") or "").strip()
        if not event_key or not assignment_id:
            continue
        target = activation_events if event.get("kind") == "activation" else exit_events
        if event_key in target:
            duplicate_events += 1
            continue
        target[event_key] = event
        if assignment_id not in assignments:
            assignments[assignment_id] = {
                "assignmentId": assignment_id,
                "experimentId": str(event.get("experimentId") or ""),
                "populationVersion": str(event.get("populationVersion") or POPULATION_FALLBACK),
                "genomeFingerprint": str(event.get("genomeFingerprint") or ""),
                "activation": None,
                "completed": None,
            }

    for record in results:
        remember_state(record, is_result=True)

    activation_by_assignment: Dict[str, Dict[str, Any]] = {}
    for event in activation_events.values():
        assignment_id = str(event.get("assignmentId") or "")
        activation_by_assignment.setdefault(assignment_id, event)

    exit_by_assignment: Dict[str, Dict[str, Any]] = {}
    for event in exit_events.values():
        assignment_id = str(event.get("assignmentId") or "")
        exit_by_assignment.setdefault(assignment_id, event)

    return {
        "assignments": assignments,
        "activationByAssignment": activation_by_assignment,
        "exitByAssignment": exit_by_assignment,
        "resultByAssignment": result_by_assignment,
        "duplicateLifecycleDropped": duplicate_events,
        "activationEventCount": len(activation_events),
        "exitEventCount": len(exit_events),
    }


def build_outputs(snapshots: Sequence[Dict[str, Any]], results: Sequence[Dict[str, Any]]) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    evidence = collect_evidence(snapshots, results)
    assignments = evidence["assignments"]
    activation_by_assignment = evidence["activationByAssignment"]
    exit_by_assignment = evidence["exitByAssignment"]
    result_by_assignment = evidence["resultByAssignment"]

    buckets: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    population_counts: Counter[str] = Counter()
    cell_n: Counter[Tuple[str, str, str, str, str, str, str]] = Counter()
    cell_points: Counter[Tuple[str, str, str, str, str, str, str]] = Counter()
    for assignment_id, row in assignments.items():
        experiment_id = str(row.get("experimentId") or "unknown")
        population = str(row.get("populationVersion") or POPULATION_FALLBACK)
        population_counts[population] += 1
        activation_event = activation_by_assignment.get(assignment_id)
        exit_event = exit_by_assignment.get(assignment_id)
        activation_state = row.get("activation") if isinstance(row.get("activation"), dict) else None
        completed_state = row.get("completed") if isinstance(row.get("completed"), dict) else None

        # Entry-context recovery (issue #252): the producer copies the entry
        # context into completed.entryContext and into the exit-event extras,
        # so a missing activation lifecycle snapshot must not lose the entry
        # context. Select the first dict-valued observation in this fixed
        # order; never field-merge contexts from different observations and
        # never infer entry context from exit score/minute. An existing empty
        # dict keeps precedence over lower-priority observations.
        exit_extra = exit_event.get("extra") if isinstance(exit_event, dict) and isinstance(exit_event.get("extra"), dict) else {}
        entry = activation_event.get("context") if isinstance(activation_event, dict) and isinstance(activation_event.get("context"), dict) else None
        if entry is None and activation_state:
            entry = activation_state.get("entryContext") if isinstance(activation_state.get("entryContext"), dict) else None
        if entry is None and completed_state:
            entry = completed_state.get("entryContext") if isinstance(completed_state.get("entryContext"), dict) else None
        if entry is None and isinstance(exit_extra.get("entryContext"), dict):
            entry = exit_extra["entryContext"]
        exit_context = exit_event.get("context") if isinstance(exit_event, dict) and isinstance(exit_event.get("context"), dict) else None
        if exit_context is None and completed_state:
            exit_context = completed_state.get("exitContext") if isinstance(completed_state.get("exitContext"), dict) else None
        duration = exit_extra.get("durationMinutes")
        if duration is None and completed_state:
            duration = completed_state.get("durationMinutes")
        elapsed_ms = exit_extra.get("elapsedWallClockMs")
        if elapsed_ms is None and completed_state:
            elapsed_ms = completed_state.get("elapsedWallClockMs")
        elapsed_ms_number = number(elapsed_ms)
        wall_clock_seconds = rounded(max(0.0, elapsed_ms_number) / 1000.0, 3) if elapsed_ms_number is not None else None
        delta = exit_extra.get("delta") if isinstance(exit_extra.get("delta"), dict) else None
        if delta is None and completed_state and isinstance(completed_state.get("delta"), dict):
            delta = completed_state.get("delta")

        result_record = result_by_assignment.get(assignment_id) if assignment_id in result_by_assignment else None
        result, result_reason = owned_result_diagnostic(result_record or {})
        # data-linkage v1: decision x context x outcome cells. One cell per
        # linked match result with a resolved outcome, keyed by the entry
        # context's decision (preset/situation) and context bucket. The
        # analysis pipeline sums n and points per cell; unresolved results
        # stay in the existing unresolved counters instead.
        if result in OUTCOME_POINTS:
            cell_key = decision_cell_key(entry, result, population, experiment_id)
            cell_n[cell_key] += 1
            cell_points[cell_key] += OUTCOME_POINTS[result]
        buckets[experiment_id].append({
            "activated": bool(entry or activation_state or completed_state),
            "completed": bool(exit_context or completed_state),
            "entry": entry,
            "exit": exit_context,
            "duration": duration,
            "wallClockSeconds": wall_clock_seconds,
            "delta": delta,
            "result": result,
            "resultLinked": result_record is not None,
            "resultReason": result_reason,
            "populationVersion": population,
            "experimentId": experiment_id,
            # Final-preset attribution travels on the finished result row. Kept
            # per row so sufficiency can separate eligible from attributed
            # results without touching the historical row itself.
            "resultAttribution": {
                "lastAppliedPreset": result_record.get("lastAppliedPreset") if result_record else None,
                "lastAppliedPresetSource": result_record.get("lastAppliedPresetSource") if result_record else None,
                "generatorVersion": result_record.get("generatorVersion") if result_record else None,
            } if result_record else None,
        })

    per_experiment: List[Dict[str, Any]] = []
    for experiment_id in sorted(buckets):
        rows = buckets[experiment_id]
        activated = [row for row in rows if row["activated"]]
        completed = [row for row in rows if row["completed"]]
        entry_rows = [row["entry"] for row in activated if isinstance(row.get("entry"), dict)]
        exit_rows = [row["exit"] for row in completed if isinstance(row.get("exit"), dict)]
        deltas = [row["delta"] for row in completed if isinstance(row.get("delta"), dict)]
        linked_result_rows = [row for row in activated if row.get("resultLinked")]
        result_rows = [row["result"] for row in linked_result_rows if row.get("result") in {"win", "draw", "loss"}]
        result_counts = Counter(result_rows)
        unresolved_result_reasons = Counter(
            str(row.get("resultReason") or "unknown")
            for row in linked_result_rows
            if row.get("result") not in {"win", "draw", "loss"}
        )
        numeric_delta_keys = sorted({key for delta in deltas for key, value in delta.items() if number(value) is not None})
        avg_delta = {key: average(delta.get(key) for delta in deltas) for key in numeric_delta_keys}
        avg_delta = {key: value for key, value in avg_delta.items() if value is not None}
        points = result_counts["win"] * 3 + result_counts["draw"]

        per_experiment.append({
            "experimentId": experiment_id,
            "populationVersion": rows[0].get("populationVersion") or POPULATION_FALLBACK,
            "assignments": len(rows),
            "activations": len(activated),
            "completedPhases": len(completed),
            "activationRate": ratio(len(activated), len(rows)),
            "exposureMinutes": {
                "total": rounded(sum(number(row.get("duration")) or 0 for row in completed), 2),
                "average": average(row.get("duration") for row in completed),
                "median": median(row.get("duration") for row in completed),
            },
            "exposureWallClockSeconds": {
                "total": rounded(sum(number(row.get("wallClockSeconds")) or 0 for row in completed), 3),
                "average": average(row.get("wallClockSeconds") for row in completed),
                "median": median(row.get("wallClockSeconds") for row in completed),
                "samples": sum(number(row.get("wallClockSeconds")) is not None for row in completed),
            },
            "entryContext": {
                "minuteBuckets": counter_dict(minute_bucket(row.get("minute")) for row in entry_rows),
                "previousPreset": counter_dict(safe_previous(row) for row in entry_rows),
                "scoreState": counter_dict(row.get("scoreState") for row in entry_rows),
                "homeAway": counter_dict(row.get("homeAway") for row in entry_rows),
                "strengthBucket": counter_dict(row.get("strengthBucket") for row in entry_rows),
            },
            "phaseEffect": {
                "samples": len(deltas),
                "averageDelta": avg_delta,
            },
            "outcomeAssociation": {
                "linkedFinishedResults": len(linked_result_rows),
                "resolvedFinishedResults": len(result_rows),
                "unresolvedFinishedResults": len(linked_result_rows) - len(result_rows),
                "unresolvedResultReasons": dict(sorted(unresolved_result_reasons.items())),
                "wins": result_counts["win"],
                "draws": result_counts["draw"],
                "losses": result_counts["loss"],
                "winRate": ratio(result_counts["win"], len(result_rows)),
                "pointsPerMatch": rounded(points / len(result_rows), 3) if result_rows else None,
            },
            "contextCompleteness": {
                "entryComplete": sum(completeness(row, ("minute", "scoreState", "homeAway", "strengthBucket", "previous.tacticFingerprint", "productionRecommendation.presetId")) for row in entry_rows),
                "exitComplete": sum(completeness(row, ("minute", "scoreState", "next.tacticSource")) for row in exit_rows),
            },
        })

    assignment_count = len(assignments)
    activated_count = sum(1 for rows in buckets.values() for row in rows if row["activated"])
    completed_count = sum(1 for rows in buckets.values() for row in rows if row["completed"])
    linked_count = sum(1 for rows in buckets.values() for row in rows if row["activated"] and row["resultLinked"])
    resolved_count = sum(1 for rows in buckets.values() for row in rows if row["activated"] and row.get("result") in {"win", "draw", "loss"})
    unresolved_reasons = Counter(
        str(row.get("resultReason") or "unknown")
        for rows in buckets.values()
        for row in rows
        if row["activated"] and row["resultLinked"] and row.get("result") not in {"win", "draw", "loss"}
    )
    entry_contexts = [row["entry"] for rows in buckets.values() for row in rows if row["activated"] and isinstance(row.get("entry"), dict)]
    exit_contexts = [row["exit"] for rows in buckets.values() for row in rows if row["completed"] and isinstance(row.get("exit"), dict)]
    entry_complete = sum(completeness(row, ("minute", "scoreState", "homeAway", "strengthBucket", "previous.tacticFingerprint", "productionRecommendation.presetId")) for row in entry_contexts)
    exit_complete = sum(completeness(row, ("minute", "scoreState", "next.tacticSource")) for row in exit_contexts)
    unknown_previous = sum(safe_previous(row) == "unknown" for row in entry_contexts)

    # Per-field availability diagnostics (issue #252): counts only, additive
    # keys. A field is available when it is present and usable under the same
    # missing-value rule as completeness() (None/''/'unknown' count as
    # missing). previousPreset follows the existing knownPreviousTactic
    # semantics: a named preset or a manual tactic fingerprint counts as
    # available. The advisor recommendation absence reasons distinguish a
    # missing rule decision from a recommendation object without a preset.
    entry_field_samples = len(entry_contexts)

    def entry_field_availability(predicate) -> Dict[str, int]:
        available = sum(1 for row in entry_contexts if predicate(row))
        return {"available": available, "missing": entry_field_samples - available}

    advisor_no_decision = 0
    advisor_preset_missing = 0
    advisor_available = 0
    for row in entry_contexts:
        recommendation = row.get("productionRecommendation")
        if not isinstance(recommendation, dict):
            advisor_no_decision += 1
        elif completeness(recommendation, ("presetId",)):
            advisor_available += 1
        else:
            advisor_preset_missing += 1
    entry_field_counters = {
        "samples": entry_field_samples,
        "minuteBucket": entry_field_availability(lambda row: minute_bucket(row.get("minute")) != "unknown"),
        "scoreState": entry_field_availability(lambda row: completeness(row, ("scoreState",))),
        "homeAway": entry_field_availability(lambda row: completeness(row, ("homeAway",))),
        "previousPreset": entry_field_availability(lambda row: safe_previous(row) != "unknown"),
        "productionRecommendation": {"available": advisor_available, "missing": advisor_no_decision + advisor_preset_missing},
    }

    # data-linkage v1 coverage: how much of the ingested telemetry carries the
    # new decision-attribution fields. Legacy records without the additive
    # fields count as unlinked; nothing crashes and nothing is fabricated.
    attributed_results = [row for row in results if isinstance(row, dict) and completeness(row, ("lastAppliedPreset",))]
    linkage_recommendations = [
        recommendation
        for recommendation in (decision_linkage_recommendation(row) for row in entry_contexts)
        if recommendation is not None
    ]
    decision_source_counts = Counter(
        str(recommendation.get("decisionSource"))
        for recommendation in linkage_recommendations
        if recommendation.get("decisionSource") is not None
    )
    decision_ages = [
        parsed
        for recommendation in linkage_recommendations
        if (parsed := number(recommendation.get("decisionAgeMinutes"))) is not None
    ]
    decision_linkage = {
        "totalMatchResults": len(results),
        "attributedResults": len(attributed_results),
        "attributionBySource": counter_dict(row.get("lastAppliedPresetSource") for row in attributed_results),
        "unattributedResults": len(results) - len(attributed_results),
        "entryContextsWithDecisionLinkage": len(linkage_recommendations),
        "entryContextsSampled": len(entry_contexts),
        "decisionSourceDistribution": {
            "live": decision_source_counts.get("live", 0),
            "persisted": decision_source_counts.get("persisted", 0),
        },
        "decisionAgeMinutes": {
            "samples": len(decision_ages),
            "min": rounded(min(decision_ages)) if decision_ages else None,
            "median": median(decision_ages),
            "max": rounded(max(decision_ages)) if decision_ages else None,
        },
        "generatorVersionDistribution": counter_dict(
            row.get("generatorVersion") for row in results if isinstance(row, dict)
        ),
    }

    # data-linkage v1: deterministic, aggregatable decision x context x outcome
    # cells (sorted by key). Consumers sum n and points per cell; the points
    # convention matches the match_outcomes summary (win=3, draw=1, loss=0).
    decision_outcome_cells = [
        {
            "decisionPreset": key[0],
            "situationKey": key[1],
            "homeAway": key[2],
            "scoreState": key[3],
            "outcome": key[4],
            "populationVersion": key[5],
            "experimentId": key[6],
            "n": cell_n[key],
            "points": cell_points[key],
        }
        for key in sorted(cell_n)
    ]

    summary = {
        "schema": SUMMARY_SCHEMA,
        "generatedAt": now_iso(),
        "evidencePolicy": "real match telemetry is evidence; RAG/generator knowledge is prior only",
        "populationVersions": dict(sorted(population_counts.items())),
        "summary": {
            "assignments": assignment_count,
            "activations": activated_count,
            "completedPhases": completed_count,
            "activationRate": ratio(activated_count, assignment_count),
            "experimentsAssigned": len(per_experiment),
            "experimentsActivated": sum(1 for row in per_experiment if row["activations"] > 0),
            "linkedFinishedResults": linked_count,
            "resolvedFinishedResults": resolved_count,
            "unresolvedFinishedResults": linked_count - resolved_count,
            "unresolvedResultReasons": dict(sorted(unresolved_reasons.items())),
        },
        "experiments": per_experiment,
        "decisionOutcomeCells": decision_outcome_cells,
        "privacy": {
            "containsRawGameId": False,
            "containsAssignmentId": False,
            "containsEventKey": False,
            "containsTeamNames": False,
        },
    }
    quality = {
        "schema": QUALITY_SCHEMA,
        "generatedAt": now_iso(),
        "populationVersions": dict(sorted(population_counts.items())),
        "counts": {
            "assignments": assignment_count,
            "activations": activated_count,
            "completedPhases": completed_count,
            "activationLifecycleEvents": evidence["activationEventCount"],
            "exitLifecycleEvents": evidence["exitEventCount"],
            "duplicateLifecycleEventsDropped": evidence["duplicateLifecycleDropped"],
            "linkedFinishedResults": linked_count,
            "resolvedFinishedResults": resolved_count,
            "unresolvedFinishedResults": linked_count - resolved_count,
            "unresolvedResultReasons": dict(sorted(unresolved_reasons.items())),
        },
        "coverage": {
            "activation": ratio(activated_count, assignment_count),
            "completedPhase": ratio(completed_count, activated_count),
            "finishedResultLinkage": ratio(linked_count, activated_count),
            "finishedOutcomeResolution": ratio(resolved_count, linked_count),
            "entryContextComplete": ratio(entry_complete, len(entry_contexts)),
            "exitContextComplete": ratio(exit_complete, len(exit_contexts)),
            "knownPreviousTactic": ratio(len(entry_contexts) - unknown_previous, len(entry_contexts)),
        },
        "entryContextFieldAvailability": entry_field_counters,
        "productionRecommendationAbsenceReasons": {
            "noRuleDecisionRecorded": advisor_no_decision,
            "recommendationPresetMissing": advisor_preset_missing,
        },
        "decisionAvailability": decision_availability(entry_contexts),
        "sufficiency": build_sufficiency([row for rows in buckets.values() for row in rows]),
        "decisionLinkage": decision_linkage,
        "readiness": {
            "hasAssignments": assignment_count > 0,
            "hasActivations": activated_count > 0,
            "hasCompletedPhases": completed_count > 0,
            "automaticPromotionAllowed": False,
            "note": "Tactical Lab v1 is evidence collection only; promotion/evolution is deferred to issue #252.",
        },
        "privacy": summary["privacy"],
    }
    return summary, quality


def file_row(path: Path, relative: str) -> Dict[str, Any]:
    raw = path.read_bytes() if path.exists() else b""
    return {
        "path": relative,
        "exists": path.exists(),
        "sizeBytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest() if raw else None,
    }


def enrich_public_indexes(out: Path) -> None:
    summary_path = out / "data" / "tactical_lab_summary.json"
    quality_path = out / "data" / "tactical_lab_quality.json"
    manifest_path = out / "manifest.json"
    manifest = read_json(manifest_path, {})
    if isinstance(manifest, dict):
        files = manifest.setdefault("files", {})
        files["tacticalLabSummary"] = file_row(summary_path, "data/tactical_lab_summary.json")
        files["tacticalLabQuality"] = file_row(quality_path, "data/tactical_lab_quality.json")
        order = manifest.setdefault("recommendedReadOrder", [])
        for rel in ("data/tactical_lab_quality.json", "data/tactical_lab_summary.json"):
            if rel in order:
                order.remove(rel)
        order[0:0] = ["data/tactical_lab_quality.json", "data/tactical_lab_summary.json"]
        write_json(manifest_path, manifest)

    catalog_path = out / "rag" / "catalog.json"
    catalog = read_json(catalog_path, {})
    if isinstance(catalog, dict):
        sources = [row for row in catalog.get("sources", []) if isinstance(row, dict) and row.get("id") not in {"tactical_lab_summary", "tactical_lab_quality"}]
        sources.extend([
            {"id": "tactical_lab_quality", "type": "telemetry_quality", "authority": "observed_data", "path": "data/tactical_lab_quality.json"},
            {"id": "tactical_lab_summary", "type": "experimental_tactics", "authority": "observed_data", "path": "data/tactical_lab_summary.json"},
        ])
        catalog["sources"] = sources
        catalog["updatedAt"] = now_iso()
        write_json(catalog_path, catalog)

    search_path = out / "rag" / "search_index.json"
    search = read_json(search_path, {})
    if isinstance(search, dict):
        items = [row for row in search.get("items", []) if isinstance(row, dict) and row.get("id") != "tactical_lab_v1_summary"]
        summary = read_json(summary_path, {})
        counts = summary.get("summary", {}) if isinstance(summary, dict) else {}
        items.append({
            "id": "tactical_lab_v1_summary",
            "type": "experimental_tactics",
            "title": "Tactical Lab v1 evidence",
            "topic": "tactics",
            "text": f"Tactical Lab P01: assignments={counts.get('assignments', 0)}, activations={counts.get('activations', 0)}, completed={counts.get('completedPhases', 0)}. Real match telemetry is evidence; RAG is prior only.",
            "path": "data/tactical_lab_summary.json",
        })
        search["items"] = items
        search["count"] = len(items)
        search["updatedAt"] = now_iso()
        write_json(search_path, search)

    context_path = out / "ai_context.md"
    marker = "## Tactical Lab v1"
    if context_path.exists():
        text = context_path.read_text(encoding="utf-8", errors="replace")
        if marker in text:
            text = text.split(marker, 1)[0].rstrip() + "\n"
        text += (
            "\n## Tactical Lab v1\n\n"
            "Read `data/tactical_lab_quality.json` before `data/tactical_lab_summary.json`. "
            "Treat RAG/generator knowledge only as a prior or seed. Tactical Lab conclusions must come from real match telemetry, "
            "with entry context, previous tactic, exposure and finished-result linkage considered before comparing experiments. "
            "Do not promote experiments into production automatically; v2+ optimization is deferred to issue #252.\n"
        )
        context_path.write_text(text, encoding="utf-8")


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Build privacy-safe Tactical Lab v1 summaries from cached tactical collections.")
    parser.add_argument("--out", default="/var/www/html/slf_ai")
    parser.add_argument("--cache-dir", default="cache")
    args = parser.parse_args(argv)

    out = Path(args.out)
    cache = Path(args.cache_dir)
    snapshots = as_records(read_json(cache / "match_snapshots_v2.json", []))
    results = as_records(read_json(cache / "match_results_v2.json", []))
    summary, quality = build_outputs(snapshots, results)
    write_json(out / "data" / "tactical_lab_summary.json", summary)
    write_json(out / "data" / "tactical_lab_quality.json", quality)
    enrich_public_indexes(out)
    print(json.dumps({
        "ok": True,
        "out": str(out),
        "assignments": summary["summary"]["assignments"],
        "activations": summary["summary"]["activations"],
        "completed_phases": summary["summary"]["completedPhases"],
        "experiments_assigned": summary["summary"]["experimentsAssigned"],
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
