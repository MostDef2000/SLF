#!/usr/bin/env python3
"""Purge unknown-identity preset telemetry records and rebuild SLF RAG.

Deletes records from ``preset_events_v2`` and ``preset_effects_v2`` whose
preset identity is unknown: the extracted preset name is empty or literally
"unknown" (case-insensitive, whitespace-tolerant). The name is extracted
exactly like ``preset_name()`` in ``vps/exporter-rag/slf_preset_evidence_561.py``
(the exact-matcher evidence generator from issue #380): same dotted-path list,
same ``Mapping -> name|id`` unwrap, same ``str(value or "unknown")`` fallback.

Deliberate asymmetry versus the exporter's quarantine set: this tool deletes
ONLY empty/missing names and the literal "unknown" value. Names such as
"manual", "manual_change", "null" and "none", and records with conflicting
explicit identities, are different evidence categories and are NOT deleted
here (they stay in raw counts and diagnostics in slf_preset_evidence_561.py).

``match_snapshots_v2`` and ``match_results_v2`` are backed up but never
rewritten: unknown preset attribution in ``match_results_v2`` byFinalPreset
fields is a valid match outcome, not garbage.

The tool is criterion-based, has no date/cutoff lock, and is safe to re-run
(preview anytime, apply monthly) while unknown-identity telemetry keeps
arriving. Unlike purge_tactical_data.py, apply mode CREATES a verified backup
of all four collections before touching anything. The backup directory must
not already exist: the tool fails closed rather than overwriting it.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Any, Mapping, Sequence

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cleanup_guard  # noqa: E402

BACKUP_COLLECTIONS = (
    "match_snapshots_v2",
    "match_results_v2",
    "preset_events_v2",
    "preset_effects_v2",
)

PURGE_COLLECTIONS = (
    "preset_events_v2",
    "preset_effects_v2",
)

# Verbatim from vps/exporter-rag/slf_preset_evidence_561.py, preset_name().
# Kept in lockstep with the exporter on purpose; the unit tests load the
# exporter module and fail if the two lists drift apart.
PRESET_NAME_PATHS = (
    "presetName", "preset", "preset.name", "event.presetName", "event.preset",
    "tacticPreset", "appliedPreset", "tacticContext.appliedPreset",
    "telemetryContext.presetId", "phaseStart.presetId", "phaseEnd.presetId",
    "meta.presetName", "analysis.presetName"
)

UNKNOWN_IDENTITY = "unknown"

DEFAULT_DATA_DIR = Path("/opt/slf/slf-server/data")
DEFAULT_BACKUP_ROOT = Path("/var/backups/slf-unknown-purge")
DEFAULT_EXPORT_COMMAND = Path("/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/run_daily_export.sh")
DEFAULT_SERVICE = "slf-server.service"

SAMPLE_ID_LIMIT = 20


def get_path(record: Mapping[str, Any], dotted_path: str) -> Any:
    current: Any = record
    for part in dotted_path.split("."):
        if not isinstance(current, Mapping):
            return None
        current = current.get(part)
    return current


def first_path(record: Mapping[str, Any], paths: Sequence[str]) -> Any:
    for path in paths:
        value = get_path(record, path)
        if value not in (None, ""):
            return value
    return None


def preset_name(record: Mapping[str, Any]) -> str:
    """Mirror of preset_name() in vps/exporter-rag/slf_preset_evidence_561.py."""
    value = first_path(record, PRESET_NAME_PATHS)
    if isinstance(value, Mapping):
        value = value.get("name") or value.get("id")
    return str(value or UNKNOWN_IDENTITY)


def is_unknown_identity(record: Mapping[str, Any]) -> bool:
    """True iff the extracted preset name strips to empty or "unknown".

    Narrower than the exporter's comparable_preset_name() quarantine: names
    like "manual", "manual_change", "null", "none" and conflicting-identity
    records are NOT unknown-identity carriers and must survive this purge.
    """
    name = preset_name(record).strip()
    return not name or name.lower() == UNKNOWN_IDENTITY


def unknown_identity_kind(record: Mapping[str, Any]) -> str:
    """Classify an unknown-identity record: literal "unknown" vs empty/missing."""
    value = first_path(record, PRESET_NAME_PATHS)
    if isinstance(value, Mapping):
        value = value.get("name") or value.get("id")
    if not value or not str(value).strip():
        return "emptyOrMissing"
    return "literalUnknown"


def record_identifier(record: Mapping[str, Any], index: int) -> str:
    for key in ("id", "gameId", "ts"):
        value = record.get(key)
        if value not in (None, ""):
            return str(value)
    return f"<no-id:{index}>"


def parse_collection(raw: bytes, path: Path) -> list[dict[str, Any]]:
    """Parse one collection snapshot; the bytes are the caller's single read."""
    try:
        payload = json.loads(raw.decode("utf-8"))
    except UnicodeDecodeError as exc:
        raise RuntimeError(f"Cannot decode {path}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Invalid JSON in {path}: {exc}") from exc

    if not isinstance(payload, list):
        raise RuntimeError(f"Collection must be a JSON list: {path}")
    if any(not isinstance(row, dict) for row in payload):
        raise RuntimeError(f"Collection contains a non-object record: {path}")
    return payload


def load_collection_snapshot(path: Path) -> tuple[list[dict[str, Any]], bytes]:
    """Read a collection ONCE; return its rows and the exact bytes parsed.

    Every derived value (source digest, removal identities, survivors) must
    come from this one snapshot so a concurrent write between reads can never
    produce a manifest that describes bytes it did not parse.
    """
    try:
        raw = path.read_bytes()
    except FileNotFoundError as exc:
        raise RuntimeError(f"Missing collection file: {path}") from exc
    return parse_collection(raw, path), raw


def load_collection(path: Path) -> list[dict[str, Any]]:
    return load_collection_snapshot(path)[0]


def filter_unknown(records: Sequence[Mapping[str, Any]]) -> tuple[list[dict[str, Any]], dict[str, Any], list[str]]:
    kept: list[dict[str, Any]] = []
    removed_ids: list[str] = []
    literal_unknown = 0
    empty_or_missing = 0

    for index, record in enumerate(records):
        if is_unknown_identity(record):
            removed_ids.append(record_identifier(record, index))
            if unknown_identity_kind(record) == "literalUnknown":
                literal_unknown += 1
            else:
                empty_or_missing += 1
            continue
        kept.append(dict(record))

    stats = {
        "before": len(records),
        "removed": len(removed_ids),
        "kept": len(kept),
        "removedBreakdown": {
            "literalUnknown": literal_unknown,
            "emptyOrMissing": empty_or_missing,
        },
    }
    return kept, stats, removed_ids


def scan_snapshots(
    snapshots: Mapping[str, Sequence[Mapping[str, Any]]],
) -> tuple[dict[str, list[dict[str, Any]]], dict[str, dict[str, Any]], dict[str, list[str]]]:
    kept_map: dict[str, list[dict[str, Any]]] = {}
    stats_map: dict[str, dict[str, Any]] = {}
    removed_map: dict[str, list[str]] = {}
    for collection in PURGE_COLLECTIONS:
        kept, stats, removed_ids = filter_unknown(snapshots[collection])
        kept_map[collection] = kept
        stats_map[collection] = stats
        removed_map[collection] = removed_ids
    return kept_map, stats_map, removed_map


def snapshot_collections(data_dir: Path) -> dict[str, tuple[list[dict[str, Any]], bytes]]:
    """Read every backed-up collection exactly once."""
    return {
        collection: load_collection_snapshot(data_dir / f"{collection}.json")
        for collection in BACKUP_COLLECTIONS
    }


def scan_purge(data_dir: Path) -> tuple[dict[str, list[dict[str, Any]]], dict[str, dict[str, Any]], dict[str, list[str]]]:
    snapshots = snapshot_collections(data_dir)
    return scan_snapshots({collection: rows for collection, (rows, _) in snapshots.items()})


def build_guard_manifest_from_snapshots(
    snapshots: Mapping[str, tuple[Sequence[Mapping[str, Any]], bytes]],
    source_collections: Mapping[str, Path],
) -> dict[str, Any]:
    """Freeze a preview; every value comes from the one parsed snapshot.

    The source digest is taken from the exact bytes that produced the parsed
    rows, so a write between the parse read and the manifest can never make the
    frozen digest describe different data than the removal/survivor sets.
    """
    source_bytes = {collection: raw for collection, (_, raw) in snapshots.items()}
    removals: dict[str, list[str]] = {}
    survivors: dict[str, list[dict[str, Any]]] = {}
    criteria: dict[str, dict[str, int]] = {}
    for collection in BACKUP_COLLECTIONS:
        rows = list(snapshots[collection][0])
        if collection in PURGE_COLLECTIONS:
            kept, stats, removed_ids = filter_unknown(rows)
            removals[collection] = removed_ids
            survivors[collection] = kept
            criteria[collection] = dict(stats["removedBreakdown"])
        else:
            removals[collection] = []
            survivors[collection] = [dict(row) for row in rows]
    overlap_ids = sorted(set(removals[PURGE_COLLECTIONS[0]]) & set(removals[PURGE_COLLECTIONS[1]]))
    return cleanup_guard.build_preview_manifest(
        tool="purge_unknown_tactics",
        source_collections=source_collections,
        removals=removals,
        survivors=survivors,
        criteria=criteria,
        overlaps={
            "crossCollectionRemovalIdentityCount": len(overlap_ids),
            "crossCollectionRemovalIdentitySha256": cleanup_guard.identity_digest(overlap_ids),
        },
        backup={
            "createdOnApply": True,
            "collections": list(BACKUP_COLLECTIONS),
            "integrity": "sha256 of every copy verified against its source",
            "recovery": "restore the collection files from the backup directory",
            "irreversible": False,
        },
        source_bytes=source_bytes,
    )


def build_guard_manifest(data_dir: Path) -> dict[str, Any]:
    """Freeze the current preview into a manifest an apply run must match exactly."""
    return build_guard_manifest_from_snapshots(
        snapshot_collections(data_dir),
        {collection: data_dir / f"{collection}.json" for collection in BACKUP_COLLECTIONS},
    )


def build_preview(data_dir: Path, *, list_ids: bool = False) -> dict[str, Any]:
    snapshots = snapshot_collections(data_dir)
    _, stats, removed_ids = scan_snapshots({collection: rows for collection, (rows, _) in snapshots.items()})
    limit = None if list_ids else SAMPLE_ID_LIMIT
    samples = {
        collection: ids if limit is None else ids[:SAMPLE_ID_LIMIT]
        for collection, ids in removed_ids.items()
    }
    manifest = build_guard_manifest_from_snapshots(
        snapshots,
        {collection: data_dir / f"{collection}.json" for collection in BACKUP_COLLECTIONS},
    )
    return {
        "mode": "preview",
        "collections": stats,
        "samples": samples,
        "manifest": manifest,
        "manifestDigest": cleanup_guard.manifest_digest(manifest),
    }


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fsync_directory(path: Path) -> None:
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def create_backup(data_dir: Path, backup_dir: Path) -> dict[str, str]:
    """Copy all backed-up collections and verify every copy byte-for-byte.

    Fails closed if the backup directory already exists: the refusal is
    raised before any deletion and the existing directory is left untouched.
    The failure cleanup only ever removes a directory this call created.
    """
    created = False
    try:
        if backup_dir.exists():
            raise RuntimeError(
                f"Backup directory already exists, refusing to overwrite: {backup_dir}"
            )
        try:
            backup_dir.mkdir(parents=True, exist_ok=False)
        except FileExistsError as exc:
            raise RuntimeError(
                f"Backup directory already exists, refusing to overwrite: {backup_dir}"
            ) from exc
        created = True
        checksums: list[str] = []
        source_shas: dict[str, str] = {}
        for collection in BACKUP_COLLECTIONS:
            source = data_dir / f"{collection}.json"
            if not source.is_file():
                raise RuntimeError(f"Missing collection file: {source}")
            copy = backup_dir / f"{collection}.json"
            shutil.copy2(source, copy)
            source_sha = sha256_file(source)
            copy_sha = sha256_file(copy)
            if source_sha != copy_sha:
                raise RuntimeError(
                    f"Backup verification failed for {collection}: "
                    f"copy sha256 {copy_sha} != source sha256 {source_sha}"
                )
            checksums.append(f"{source_sha}  {copy.name}")
            source_shas[collection] = source_sha
        (backup_dir / "SHA256SUMS").write_text("\n".join(checksums) + "\n", encoding="utf-8")
    except Exception:
        if created:
            shutil.rmtree(backup_dir, ignore_errors=True)
        raise
    return source_shas


def replace_collections(
    data_dir: Path,
    kept: Mapping[str, Sequence[Mapping[str, Any]]],
    removed_counts: Mapping[str, int],
) -> list[str]:
    """Atomically rewrite only purge collections that actually lose records."""
    rewritten: list[str] = []
    staged: list[tuple[Path, Path]] = []
    try:
        for collection in PURGE_COLLECTIONS:
            if removed_counts[collection] == 0:
                continue
            target = data_dir / f"{collection}.json"
            temp = data_dir / f".{collection}.json.unknown-purge-tmp"
            mode = target.stat().st_mode & 0o777
            with temp.open("w", encoding="utf-8") as handle:
                json.dump(list(kept[collection]), handle, ensure_ascii=False, indent=2)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.chmod(temp, mode)
            staged.append((temp, target))
            rewritten.append(collection)

        for temp, target in staged:
            os.replace(temp, target)
        fsync_directory(data_dir)
    finally:
        for temp, _ in staged:
            temp.unlink(missing_ok=True)
    return rewritten


def run(command: Sequence[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, check=check, text=True, stdout=sys.stdout, stderr=sys.stderr)


def service_is_active(service: str) -> bool:
    """Whether the API service is running.

    "Cannot determine" is NOT "not active": a missing systemctl, or a unit
    state that is neither active nor inactive/failed, raises so the caller
    fails closed instead of proceeding with unverified quiescence (a skipped
    stop would also skip the restart). Mirrors
    quarantine_duplicate_results.py:service_is_active.
    """
    if shutil.which("systemctl") is None:
        raise RuntimeError(
            "Cannot determine service state: systemctl is unavailable; "
            "refusing to proceed without verified quiescence"
        )
    completed = subprocess.run(
        ["systemctl", "is-active", service],
        check=False,
        capture_output=True,
        text=True,
    )
    state = (completed.stdout or "").strip()
    if state in {"active", "activating", "reloading"}:
        return True
    if state in {"inactive", "failed"}:
        return False
    raise RuntimeError(
        f"Cannot determine service state for {service}: "
        f"systemctl is-active reported {state or completed.returncode!r}"
    )


def verify_clean(data_dir: Path) -> dict[str, dict[str, Any]]:
    _, stats, _ = scan_purge(data_dir)
    for collection, values in stats.items():
        if values["removed"] != 0:
            raise RuntimeError(f"Post-purge verification failed for {collection}: {values}")
    return stats


def untouched_collections() -> tuple[str, ...]:
    return tuple(c for c in BACKUP_COLLECTIONS if c not in PURGE_COLLECTIONS)


def verify_untouched(data_dir: Path, expected: Mapping[str, str]) -> None:
    for collection in untouched_collections():
        actual = sha256_file(data_dir / f"{collection}.json")
        if actual != expected[collection]:
            raise RuntimeError(
                f"Untouched collection {collection} changed during apply: "
                f"sha256 {actual} != expected {expected[collection]}"
            )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    parser.add_argument("--service", default=DEFAULT_SERVICE)
    parser.add_argument("--export-command", type=Path, default=DEFAULT_EXPORT_COMMAND)
    parser.add_argument(
        "--backup-dir",
        type=Path,
        default=None,
        help=f"Backup directory, must not already exist (default: {DEFAULT_BACKUP_ROOT}/<UTC timestamp>)",
    )
    parser.add_argument("--list-ids", action="store_true", help="Print all would-be-deleted identifiers, not just the first 20")
    parser.add_argument("--preview-out", type=Path, default=None, help="Write the frozen preview manifest JSON to this path")
    parser.add_argument("--preview-manifest", type=Path, default=None, help="Apply only against this frozen preview manifest")
    parser.add_argument("--confirm-manifest-digest", default=None, help="Confirmation digest of the frozen preview manifest")
    parser.add_argument("--apply", action="store_true", help="Perform the purge; otherwise only print a preview")
    return parser


def apply_purge(
    data_dir: Path,
    *,
    service: str,
    backup_dir: Path,
    export_command: Path,
    frozen_manifest: Mapping[str, Any],
    confirmation: str,
) -> dict[str, Any]:
    """Guarded apply: quiesce -> verify -> backup -> verify -> rewrite -> verify."""
    if os.geteuid() != 0:
        raise RuntimeError("Apply mode must run as root")
    missing = [c for c in BACKUP_COLLECTIONS if not (data_dir / f"{c}.json").is_file()]
    if missing:
        raise RuntimeError(f"Missing collection files, refusing to apply: {', '.join(missing)}")
    if not export_command.is_file():
        raise RuntimeError(f"Missing export command: {export_command}")
    source_collections = {collection: data_dir / f"{collection}.json" for collection in BACKUP_COLLECTIONS}

    def live_sets() -> tuple[dict[str, list[dict[str, Any]]], dict[str, dict[str, Any]], dict[str, list[dict[str, Any]]], dict[str, list[str]]]:
        kept, stats, removed = scan_purge(data_dir)
        survivors: dict[str, list[dict[str, Any]]] = {c: kept[c] for c in PURGE_COLLECTIONS}
        removals: dict[str, list[str]] = {c: removed[c] for c in PURGE_COLLECTIONS}
        for collection in untouched_collections():
            survivors[collection] = load_collection(data_dir / f"{collection}.json")
            removals[collection] = []
        return kept, stats, survivors, removals

    # Writers are quiesced BEFORE the final source verification and backup.
    was_active = service_is_active(service)
    if was_active:
        run(["systemctl", "stop", service])
    try:
        kept, apply_stats, survivors, removals = live_sets()
        manifest_digest = cleanup_guard.preflight(
            frozen_manifest,
            removals=removals,
            survivors=survivors,
            confirmation=confirmation,
            source_collections=source_collections,
        )
        source_shas = create_backup(data_dir, backup_dir)
        # Revalidate the frozen manifest immediately before mutation.
        kept, apply_stats, survivors, removals = live_sets()
        cleanup_guard.preflight(
            frozen_manifest,
            removals=removals,
            survivors=survivors,
            confirmation=confirmation,
            source_collections=source_collections,
        )
        removed_counts = {c: len(removals[c]) for c in PURGE_COLLECTIONS}
        rewritten = replace_collections(data_dir, kept, removed_counts)
        # Post-apply verification: survivor digests, untouched digests and
        # zero remaining matching records.
        final_kept, _, _ = scan_purge(data_dir)
        final_survivors: dict[str, list[dict[str, Any]]] = {c: final_kept[c] for c in PURGE_COLLECTIONS}
        for collection in untouched_collections():
            final_survivors[collection] = load_collection(data_dir / f"{collection}.json")
        untouched_evidence = cleanup_guard.verify_post_apply(
            frozen_manifest,
            survivors=final_survivors,
            untouched={c: data_dir / f"{c}.json" for c in untouched_collections()},
        )
        verify_clean(data_dir)
    finally:
        if was_active:
            run(["systemctl", "start", service], check=False)
    if was_active and not service_is_active(service):
        raise RuntimeError(f"Service failed to restart: {service}")

    run([str(export_command)])
    final_stats = verify_clean(data_dir)
    verify_untouched(data_dir, source_shas)

    return {
        "ok": True,
        "backupDir": str(backup_dir),
        "backupCreated": True,
        "manifestDigest": manifest_digest,
        "collections": apply_stats,
        "rewrittenCollections": rewritten,
        "postVerification": final_stats,
        "untouchedCollections": untouched_evidence,
        "exportCommand": str(export_command),
    }


def main() -> int:
    args = build_parser().parse_args()
    if not args.data_dir.is_dir():
        raise RuntimeError(f"Missing data directory: {args.data_dir}")

    preview = build_preview(args.data_dir, list_ids=args.list_ids)
    preview["mode"] = "apply" if args.apply else "preview"
    print(json.dumps(preview, ensure_ascii=False, indent=2))
    if args.preview_out is not None:
        cleanup_guard.write_manifest(args.preview_out, preview["manifest"])

    if not args.apply:
        return 0
    if not args.confirm_manifest_digest:
        raise RuntimeError("Apply requires --confirm-manifest-digest of a fresh preview")
    frozen_manifest = (
        cleanup_guard.load_manifest(args.preview_manifest)
        if args.preview_manifest is not None
        else preview["manifest"]
    )
    if args.backup_dir is not None:
        backup_dir = args.backup_dir
    else:
        timestamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        backup_dir = DEFAULT_BACKUP_ROOT / timestamp
    result = apply_purge(
        args.data_dir,
        service=args.service,
        backup_dir=backup_dir,
        export_command=args.export_command,
        frozen_manifest=frozen_manifest,
        confirmation=args.confirm_manifest_digest,
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)
