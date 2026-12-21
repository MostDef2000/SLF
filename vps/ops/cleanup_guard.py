#!/usr/bin/env python3
"""Frozen-preview manifest guards for the narrow tactical cleanup tools.

Code-only helpers: a preview is frozen into a manifest that binds the exact
source bytes, removal identities, survivor payloads and backup characteristics.
An apply run may only proceed when the live collections still match that frozen
manifest, immediately before mutation, and the operator confirmed its digest.
The tools keep their own backup/quiesce/rewrite logic; this module never
touches production data by itself.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence

MANIFEST_SCHEMA = "slf_cleanup_preview_manifest_v1"


class CleanupGuardError(RuntimeError):
    """A frozen preview no longer matches the live data: abort without mutation."""


def canonical_json(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def collection_binding(path: Path, raw: Optional[bytes] = None) -> Dict[str, Any]:
    """Binding of one collection: exact bytes when the caller already has them.

    A caller that parsed a collection must pass those exact bytes so the
    frozen source digest can never describe a later re-read (TOCTOU).
    """
    target = Path(path)
    if raw is not None:
        return {"path": str(target), "exists": True, "sizeBytes": len(raw), "sha256": sha256_bytes(raw)}
    if not target.is_file():
        return {"path": str(target), "exists": False, "sizeBytes": 0, "sha256": None}
    raw = target.read_bytes()
    return {"path": str(target), "exists": True, "sizeBytes": len(raw), "sha256": sha256_bytes(raw)}


def identity_digest(identities: Iterable[Any]) -> str:
    return sha256_bytes(canonical_json([str(item) for item in identities]))


def survivor_digest(rows: Sequence[Mapping[str, Any]]) -> str:
    return sha256_bytes(canonical_json([dict(row) for row in rows]))


def build_preview_manifest(
    *,
    tool: str,
    source_collections: Mapping[str, Path],
    removals: Mapping[str, Sequence[Any]],
    survivors: Mapping[str, Sequence[Mapping[str, Any]]],
    criteria: Optional[Mapping[str, Mapping[str, int]]] = None,
    overlaps: Optional[Mapping[str, Any]] = None,
    backup: Optional[Mapping[str, Any]] = None,
    source_bytes: Optional[Mapping[str, bytes]] = None,
) -> Dict[str, Any]:
    """Freeze one preview into a self-describing manifest.

    ``source_collections`` must cover every affected collection (rewritten and
    backed-up-but-untouched); ``removals`` and ``survivors`` are keyed by the
    same collection names. Removal identities are stored as a deterministic
    digest so a same-count identity replacement is still a mismatch.
    ``source_bytes`` carries the exact bytes a collection was parsed from: when
    given, the frozen source digest is computed from that snapshot instead of
    re-reading the file (a write between reads can never desynchronize them).
    """
    collections: List[str] = sorted(source_collections)
    snapshots = dict(source_bytes or {})
    removal_rows = {name: list(removals.get(name, ())) for name in collections}
    survivor_rows = {name: list(survivors.get(name, ())) for name in collections}
    manifest: Dict[str, Any] = {
        "schema": MANIFEST_SCHEMA,
        "tool": str(tool),
        "sourceCollections": {
            name: collection_binding(source_collections[name], snapshots.get(name)) for name in collections
        },
        "removal": {
            name: {
                "count": len(removal_rows[name]),
                "identitySha256": identity_digest(removal_rows[name]),
            }
            for name in collections
        },
        "survivors": {
            name: {
                "count": len(survivor_rows[name]),
                "payloadSha256": survivor_digest(survivor_rows[name]),
            }
            for name in collections
        },
        "criteria": {
            name: dict(sorted((criteria or {}).get(name, {}).items())) for name in sorted(criteria or {})
        },
        "overlaps": dict(overlaps or {}),
        "backup": dict(backup or {}),
    }
    return manifest


def manifest_digest(manifest: Mapping[str, Any]) -> str:
    """Digest of the frozen manifest (its own confirmation token)."""
    return sha256_bytes(canonical_json({key: value for key, value in manifest.items() if key != "confirmation"}))


def write_manifest(path: Path, manifest: Mapping[str, Any]) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def load_manifest(path: Path) -> Dict[str, Any]:
    try:
        manifest = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise CleanupGuardError(f"Preview manifest not found: {path}") from error
    except json.JSONDecodeError as error:
        raise CleanupGuardError(f"Invalid preview manifest JSON in {path}: {error}") from error
    if not isinstance(manifest, dict) or manifest.get("schema") != MANIFEST_SCHEMA:
        raise CleanupGuardError(f"Not a {MANIFEST_SCHEMA} manifest: {path}")
    return manifest


def verify_sources(manifest: Mapping[str, Any], source_collections: Optional[Mapping[str, Path]] = None) -> None:
    """Every bound collection must still have the frozen bytes.

    A changed file is rejected even when it still holds the same number of
    records (same-count identity replacement included).
    """
    frozen = manifest.get("sourceCollections") or {}
    if not frozen:
        raise CleanupGuardError("Preview manifest has no source collections")
    for name in sorted(frozen):
        expected = frozen[name]
        if source_collections is not None and name in source_collections:
            path = Path(source_collections[name])
        else:
            path = Path(str(expected.get("path") or ""))
        actual = collection_binding(path)
        if actual["exists"] != expected.get("exists") or actual["sha256"] != expected.get("sha256"):
            raise CleanupGuardError(
                f"Source drift for {name}: sha256 {actual['sha256']} != frozen {expected.get('sha256')}; "
                "nothing deleted, run a fresh preview"
            )


def verify_removals(manifest: Mapping[str, Any], removals: Mapping[str, Sequence[Any]]) -> None:
    frozen = manifest.get("removal") or {}
    for name in sorted(frozen):
        rows = list(removals.get(name, ()))
        actual_digest = identity_digest(rows)
        if len(rows) != frozen[name].get("count") or actual_digest != frozen[name].get("identitySha256"):
            raise CleanupGuardError(
                f"Removal set changed for {name}: {len(rows)} rows / {actual_digest} "
                f"!= frozen {frozen[name].get('count')} / {frozen[name].get('identitySha256')}"
            )


def verify_survivors(manifest: Mapping[str, Any], survivors: Mapping[str, Sequence[Mapping[str, Any]]]) -> None:
    frozen = manifest.get("survivors") or {}
    for name in sorted(frozen):
        rows = list(survivors.get(name, ()))
        actual_digest = survivor_digest(rows)
        if len(rows) != frozen[name].get("count") or actual_digest != frozen[name].get("payloadSha256"):
            raise CleanupGuardError(
                f"Survivor set changed for {name}: {len(rows)} rows / {actual_digest} "
                f"!= frozen {frozen[name].get('count')} / {frozen[name].get('payloadSha256')}"
            )


def require_confirmation(manifest: Mapping[str, Any], confirmation: Optional[str]) -> str:
    digest = manifest_digest(manifest)
    if str(confirmation or "") != digest:
        raise CleanupGuardError(
            "Confirmation does not match the frozen preview manifest; "
            f"expected {digest}, got {confirmation or '<missing>'}. "
            "Run a fresh preview and confirm its digest."
        )
    return digest


def preflight(
    manifest: Mapping[str, Any],
    *,
    removals: Mapping[str, Sequence[Any]],
    survivors: Mapping[str, Sequence[Mapping[str, Any]]],
    confirmation: Optional[str],
    source_collections: Optional[Mapping[str, Path]] = None,
) -> str:
    """Validate a frozen preview immediately before mutation.

    Any mismatch (source bytes, removal identity or survivor payload) aborts
    with CleanupGuardError before the caller deletes anything.
    """
    verify_sources(manifest, source_collections=source_collections)
    verify_removals(manifest, removals)
    verify_survivors(manifest, survivors)
    return require_confirmation(manifest, confirmation)


def verify_post_apply(
    manifest: Mapping[str, Any],
    *,
    survivors: Mapping[str, Sequence[Mapping[str, Any]]],
    untouched: Mapping[str, Path],
) -> Dict[str, Dict[str, Any]]:
    """Verify survivor digests and untouched collection digests after a rewrite.

    Raises instead of returning partial success: a mismatch can never be
    reported as a successful apply.
    """
    verify_survivors(manifest, survivors)
    frozen = manifest.get("sourceCollections") or {}
    evidence: Dict[str, Dict[str, Any]] = {}
    for name in sorted(untouched):
        expected = frozen.get(name)
        if expected is None:
            raise CleanupGuardError(f"Untouched collection {name} is not bound in the preview manifest")
        actual = collection_binding(untouched[name])
        if actual["sha256"] != expected.get("sha256"):
            raise CleanupGuardError(
                f"Untouched collection {name} changed: sha256 {actual['sha256']} != frozen {expected.get('sha256')}"
            )
        evidence[name] = {"sha256Verified": True, "sha256": actual["sha256"]}
    return evidence
