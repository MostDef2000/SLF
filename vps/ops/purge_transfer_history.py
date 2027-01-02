#!/usr/bin/env python3
"""Permanently purge the retired ``transfer_history`` archive (issue #525).

No-backup operation, bound to a frozen preview manifest (the
``purge_invalid_match_results.py`` pattern on top of ``cleanup_guard.py``):
preview is read-only and freezes the exact target set, bytes, record counts
and removal-identity digests; apply revalidates everything while the API
service is quiesced and only then deletes the three individually validated
files. No backup, archive or quarantine copy is ever created, and there is
no transactional rollback: a failure part-way through deletion is reported
with exactly which files remain.

Exact production targets (nothing recursive, nothing else):

1. ``/opt/slf/slf-server/data/transfer_history.json`` (retired source archive)
2. ``/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/cache/transfer_history.json``
3. ``/var/www/html/slf_ai/data/transfer_market_summary.json``

``--root`` / per-path target overrides exist for tests only: they re-root the
canonical layout under a scratch directory and waive the root-user and
service-control requirements (reported as ``testOverride`` in the output).
``testOverride`` is true ONLY when ALL THREE resolved targets differ from
their canonical production paths — never from ``--lock-file``, marker,
export-command, expected-commit or api-base flags, and never when any
resolved target is canonical (``--root /`` or explicit canonical paths are
not overrides). A mixed set (some canonical, some not) after any target
override/root is refused outright. Production apply without
an override requires root, the canonical paths, non-symlink regular files,
a confirmed frozen-manifest digest, ``--ack-permanent-deletion``, a
mandatory ``--expected-deployed-commit`` matching both deployed markers,
and a live API probe returning HTTP 400 for ``/api/transfer_history``.
The file lock is advisory only; production safety comes from the markers,
the probe and service quiescence.
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
from typing import Any, Mapping, Optional, Sequence
import urllib.error
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cleanup_guard  # noqa: E402

TOOL = "purge_transfer_history"
PREVIEW_SCHEMA = "slf_transfer_history_purge_preview_v1"
SERVICE = "slf-server.service"
DEFAULT_EXPORT_COMMAND = Path("/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/run_daily_export.sh")
COMMIT_RE = re.compile(r"^[0-9a-fA-F]{40}$")

SOURCE_PATH = Path("/opt/slf/slf-server/data/transfer_history.json")
CACHE_PATH = Path("/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/cache/transfer_history.json")
SUMMARY_PATH = Path("/var/www/html/slf_ai/data/transfer_market_summary.json")

API_DEPLOYED_MARKER = Path("/opt/slf/slf-server/DEPLOYED_GIT_COMMIT")
EXPORTER_DEPLOYED_MARKER = Path("/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/DEPLOYED_GIT_COMMIT")
DEFAULT_LOCK_FILE = Path("/opt/slf_ai_exporter_v2/slf_ai_exporter_v2/.purge_transfer_history.lock")
DEFAULT_API_BASE = "http://127.0.0.1:5000"
API_ENV_FILE = Path("/opt/slf/slf-server/slf_api.env")
API_PROBE_TIMEOUT_SECONDS = 5.0


def _canonical_targets() -> dict[str, Path]:
    """Canonical production targets from current module globals (patchable in tests)."""
    return {
        "transfer_history": Path(SOURCE_PATH),
        "transfer_history_cache": Path(CACHE_PATH),
        "transfer_market_summary": Path(SUMMARY_PATH),
    }

# Manifest keys for the three targets, in deletion order.
TARGET_KEYS = ("transfer_history", "transfer_history_cache", "transfer_market_summary")

NO_BACKUP_DISPOSITION = {
    "createdOnApply": False,
    "archiveCreated": False,
    "irreversible": True,
    "recovery": None,
}


class PartialPurgeError(RuntimeError):
    """Deletion failed part-way: carries the exact remaining-file report."""

    def __init__(self, message: str, report: Mapping[str, Any]) -> None:
        super().__init__(message)
        self.report = dict(report)


def _same_path(left: Path, right: Path) -> bool:
    """Path equality resistant to ``..``/``.``/symlink-prefix equivalence."""
    try:
        return Path(left).resolve() == Path(right).resolve()
    except (OSError, RuntimeError):
        return os.path.normpath(str(left)) == os.path.normpath(str(right))


def _canonical_flags(targets: Mapping[str, Path]) -> dict[str, bool]:
    canonical = _canonical_targets()
    return {key: _same_path(Path(targets[key]), canonical[key]) for key in TARGET_KEYS}


def _canonical_join(root: Optional[Path], canonical: Path) -> Path:
    if root is None:
        return Path(canonical)
    return Path(root) / str(canonical).lstrip("/")


def resolve_targets(
    *,
    root: Optional[Path] = None,
    source_path: Optional[Path] = None,
    cache_path: Optional[Path] = None,
    summary_path: Optional[Path] = None,
) -> dict[str, Path]:
    """The exact three targets, optionally re-rooted/overridden for tests."""
    return {
        "transfer_history": Path(source_path) if source_path is not None else _canonical_join(root, SOURCE_PATH),
        "transfer_history_cache": Path(cache_path) if cache_path is not None else _canonical_join(root, CACHE_PATH),
        "transfer_market_summary": Path(summary_path) if summary_path is not None else _canonical_join(root, SUMMARY_PATH),
    }


def resolve_deployed_markers(
    *,
    root: Optional[Path] = None,
    api_marker: Optional[Path] = None,
    exporter_marker: Optional[Path] = None,
) -> dict[str, Path]:
    return {
        "api": Path(api_marker) if api_marker is not None else _canonical_join(root, API_DEPLOYED_MARKER),
        "exporter-rag": Path(exporter_marker) if exporter_marker is not None else _canonical_join(root, EXPORTER_DEPLOYED_MARKER),
    }


def _lstat_or_none(path: Path) -> Optional[os.stat_result]:
    try:
        return path.lstat()
    except FileNotFoundError:
        return None


def parse_representation(parsed: Any, kind: str) -> dict[str, Any]:
    """Schema/representation metadata for one parsed target (no raw records)."""
    if isinstance(parsed, list):
        element_types = sorted({type(item).__name__ for item in parsed})
        return {
            "representation": "json_list",
            "recordCount": len(parsed),
            "elementTypes": element_types,
        }
    if isinstance(parsed, dict):
        info: dict[str, Any] = {
            "representation": "json_object",
            "recordCount": None,
            "topLevelKeys": sorted(str(key) for key in parsed),
        }
        schema = parsed.get("schema")
        if isinstance(schema, str):
            info["schemaVersion"] = schema
        return info
    return {"representation": f"json_{type(parsed).__name__}", "recordCount": None}


def removal_identities(parsed: Any, raw: bytes, kind: str) -> list[str]:
    """Deterministic removal identities binding the parsed bytes.

    For a JSON list each identity binds the record index and the SHA-256 of
    the canonical record, so a same-count byte change still changes the
    digest. For any other representation the identity binds the whole
    canonical payload (and, via the manifest source digest, the raw bytes).
    """
    if isinstance(parsed, list):
        return [
            f"{index}|{cleanup_guard.sha256_bytes(cleanup_guard.canonical_json(record))}"
            for index, record in enumerate(parsed)
        ]
    return [f"{kind}|{cleanup_guard.sha256_bytes(cleanup_guard.canonical_json(parsed))}"]


def inspect_target(path: Path, kind: str) -> tuple[dict[str, Any], Optional[bytes], Any]:
    """Bind one target from a single read; never follows a symlink.

    Returns (binding, raw_bytes_or_None, parsed_or_None). A missing target
    is bound as absent; a symlink or non-regular file is bound as such
    without reading through it (apply rejects both).
    """
    path = Path(path)
    binding: dict[str, Any] = {
        "key": kind,
        "path": str(path),
        "exists": False,
        "isSymlink": False,
        "isRegularFile": False,
        "sizeBytes": 0,
        "sha256": None,
        "representation": None,
        "recordCount": None,
    }
    info = _lstat_or_none(path)
    if info is None:
        return binding, None, None
    binding["exists"] = True
    binding["isSymlink"] = stat.S_ISLNK(info.st_mode)
    binding["isRegularFile"] = stat.S_ISREG(info.st_mode)
    if binding["isSymlink"] or not binding["isRegularFile"]:
        return binding, None, None
    raw = path.read_bytes()
    binding["sizeBytes"] = len(raw)
    binding["sha256"] = cleanup_guard.sha256_bytes(raw)
    try:
        parsed = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError(f"Refusing malformed JSON in target {path}: {error}") from error
    if kind == "transfer_history" and not isinstance(parsed, list):
        raise RuntimeError(f"Refusing non-list transfer_history source: {path}")
    binding.update(parse_representation(parsed, kind))
    return binding, raw, parsed


def snapshot_directory(directory: Path, exclude: Sequence[Path]) -> dict[str, Any]:
    """SHA-256/size of every regular non-symlink file directly in a directory."""
    directory = Path(directory)
    excluded = {str(Path(p)) for p in exclude}
    result: dict[str, Any] = {}
    if not directory.is_dir():
        return result
    for child in sorted(directory.iterdir(), key=lambda p: p.name):
        if str(child) in excluded:
            continue
        info = _lstat_or_none(child)
        if info is None or not stat.S_ISREG(info.st_mode):
            continue
        result[str(child)] = {
            "sizeBytes": info.st_size,
            "sha256": cleanup_guard.sha256_file(child),
        }
    return result


def sibling_transfer_files(targets: Mapping[str, Path]) -> dict[str, list[str]]:
    """Confirmed presence/absence of other transfer-named siblings per target dir."""
    result: dict[str, list[str]] = {}
    for key, path in targets.items():
        directory = Path(path).parent
        names: list[str] = []
        if directory.is_dir():
            for child in sorted(directory.iterdir(), key=lambda p: p.name):
                if child.name.startswith("transfer") and Path(child) != Path(path):
                    names.append(child.name)
        result[key] = names
    return result


def read_deployed_revisions(markers: Mapping[str, Path]) -> dict[str, Any]:
    """Read DEPLOYED_GIT_COMMIT markers when present (absent is recorded, not fatal)."""
    result: dict[str, Any] = {}
    for name, marker in markers.items():
        marker = Path(marker)
        entry: dict[str, Any] = {"path": str(marker), "exists": False, "commit": None, "malformed": False}
        info = _lstat_or_none(marker)
        if info is not None:
            entry["exists"] = True
            entry["isSymlink"] = stat.S_ISLNK(info.st_mode)
            if stat.S_ISREG(info.st_mode):
                value = marker.read_text(encoding="utf-8", errors="replace").strip()
                if COMMIT_RE.fullmatch(value):
                    entry["commit"] = value.lower()
                else:
                    entry["malformed"] = True
        result[name] = entry
    return result


def assert_deployed_revisions(
    markers: Mapping[str, Path],
    expected_deployed_commit: Optional[str],
) -> dict[str, Any]:
    """Production gate: both markers regular non-symlink 40-hex equal to expected.

    ``--expected-deployed-commit`` is mandatory for production apply. Missing,
    malformed, symlink, non-regular or mismatched markers abort before any
    data or service mutation.
    """
    if not expected_deployed_commit or not COMMIT_RE.fullmatch(str(expected_deployed_commit).strip()):
        raise RuntimeError(
            "--expected-deployed-commit <40-hex> is mandatory for production apply; "
            "refusing without a valid expected deployed commit"
        )
    expected = str(expected_deployed_commit).strip().lower()
    live = read_deployed_revisions(markers)
    for required in ("api", "exporter-rag"):
        if required not in live:
            raise RuntimeError(f"Missing deployed marker {required!r}; refusing production apply")
    for name, entry in live.items():
        if not entry.get("exists"):
            raise RuntimeError(f"Deployed marker missing for {name}: {entry.get('path')}; refusing production apply")
        if entry.get("isSymlink"):
            raise RuntimeError(f"Deployed marker is a symlink for {name}: {entry.get('path')}; refusing production apply")
        if not entry.get("commit"):
            raise RuntimeError(
                f"Deployed marker malformed/missing valid 40-hex commit for {name}: "
                f"{entry.get('path')}; refusing production apply"
            )
        if entry["commit"] != expected:
            raise RuntimeError(
                f"Deployed revision mismatch for {name}: {entry.get('commit')!r} != expected {expected!r}; "
                "refusing production apply"
            )
    return live


def read_api_token(env_file: Optional[Path] = None) -> str:
    """Read SLF_API_TOKEN from the API env file, falling back to the environment."""
    path = Path(env_file) if env_file is not None else Path(API_ENV_FILE)
    try:
        info = _lstat_or_none(path)
    except OSError:
        info = None
    if info is not None and stat.S_ISREG(info.st_mode) and not stat.S_ISLNK(info.st_mode):
        try:
            token_key = "SLF_API_TOKEN"
            for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
                stripped = line.strip()
                if stripped.startswith(token_key + "="):
                    value = stripped[len(token_key) + 1:].strip().strip('"').strip("'")
                    if value:
                        return value
        except OSError:
            pass
    value = (os.environ.get("SLF_API_TOKEN") or "").strip()
    if value:
        return value
    raise RuntimeError(
        f"Missing SLF_API_TOKEN (looked in {path} and environment); "
        "refusing production apply without API retirement probe credentials"
    )


def probe_api_retirement(
    api_base: Optional[str] = None,
    *,
    token: Optional[str] = None,
    env_file: Optional[Path] = None,
    timeout: float = API_PROBE_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Require the live API to reject transfer_history with HTTP 400 (retired).

    Any other status, network error or missing token aborts before deletion.
    Testable: tests may point ``api_base`` at a local stub or monkeypatch this.
    """
    base = (api_base or DEFAULT_API_BASE).rstrip("/")
    url = f"{base}/api/transfer_history"
    bearer = token or read_api_token(env_file)
    request = urllib.request.Request(
        url, headers={"Authorization": f"Bearer {bearer}"}, method="GET"
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status = int(response.getcode())
    except urllib.error.HTTPError as error:
        status = int(error.code)
        if status == 400:
            return {"ok": True, "status": 400, "url": url}
        raise RuntimeError(
            f"API retirement probe failed: GET {url} returned HTTP {status}, expected 400 "
            "(retired transfer_history); refusing to apply before deletion"
        ) from error
    except (urllib.error.URLError, OSError, TimeoutError, ValueError) as error:
        raise RuntimeError(
            f"API retirement probe failed: GET {url} error: {error}; refusing to apply before deletion"
        ) from error
    if status == 400:
        return {"ok": True, "status": 400, "url": url}
    raise RuntimeError(
        f"API retirement probe failed: GET {url} returned HTTP {status}, expected 400 "
        "(retired transfer_history); refusing to apply before deletion"
    )


def secondary_files_for(summary_path: Path) -> dict[str, Path]:
    """Public artifacts that must stop referencing transfer_history after export.

    Bound in the preview (presence + digest) but NOT deletion targets and
    NOT equality-checked at apply preflight: the exporter legitimately
    rewrites them. Post-export verification checks their content instead.
    """
    public_dir = Path(summary_path).parent.parent
    return {
        "publicManifest": public_dir / "manifest.json",
        "analyticsSummary": Path(summary_path).parent / "analytics_summary.json",
    }


def bind_secondary_files(paths: Mapping[str, Path]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for name, path in paths.items():
        info = _lstat_or_none(Path(path))
        if info is None:
            result[name] = {"path": str(path), "exists": False, "sizeBytes": 0, "sha256": None}
        elif stat.S_ISREG(info.st_mode):
            result[name] = {
                "path": str(path),
                "exists": True,
                "sizeBytes": info.st_size,
                "sha256": cleanup_guard.sha256_file(Path(path)),
            }
        else:
            result[name] = {"path": str(path), "exists": True, "sizeBytes": 0, "sha256": None}
    return result


def build_preview(
    targets: Mapping[str, Path],
    *,
    deployed_markers: Optional[Mapping[str, Path]] = None,
) -> dict[str, Any]:
    """Read-only preview: one read per target, frozen manifest, no writes."""
    bindings: dict[str, dict[str, Any]] = {}
    raws: dict[str, bytes] = {}
    removals: dict[str, list[str]] = {}
    criteria: dict[str, dict[str, int]] = {}
    for key in TARGET_KEYS:
        binding, raw, parsed = inspect_target(Path(targets[key]), key)
        bindings[key] = binding
        if raw is not None:
            raws[key] = raw
            removals[key] = removal_identities(parsed, raw, key)
        else:
            removals[key] = []
        criteria[key] = {
            "recordCount": int(binding["recordCount"] or 0),
            "sizeBytes": int(binding["sizeBytes"] or 0),
        }

    source_dir = Path(targets["transfer_history"]).parent
    protected_pinned = snapshot_directory(source_dir, exclude=[targets["transfer_history"]])
    protected_all = {
        key: snapshot_directory(Path(path).parent, exclude=[path])
        for key, path in targets.items()
    }
    deployed = read_deployed_revisions(deployed_markers or {})
    secondary = bind_secondary_files(secondary_files_for(Path(targets["transfer_market_summary"])))

    manifest = cleanup_guard.build_preview_manifest(
        tool=TOOL,
        source_collections={key: Path(targets[key]) for key in TARGET_KEYS},
        removals=removals,
        survivors={key: [] for key in TARGET_KEYS},
        criteria=criteria,
        overlaps={
            "targetSetSha256": cleanup_guard.sha256_bytes(cleanup_guard.canonical_json([
                {"key": key, "path": str(targets[key]), "sha256": bindings[key]["sha256"]}
                for key in TARGET_KEYS
            ])),
        },
        backup=dict(NO_BACKUP_DISPOSITION),
        source_bytes=raws,
    )
    # Extra frozen bindings (covered by manifest_digest, which hashes every
    # key except "confirmation"): per-target schema/count metadata, the
    # pinned protected collections in the source data dir, deployed
    # revisions, and the secondary public artifacts.
    manifest["targets"] = [bindings[key] for key in TARGET_KEYS]
    manifest["protectedCollections"] = protected_pinned
    manifest["deployedRevisions"] = deployed
    manifest["secondaryFiles"] = secondary

    total_bytes = sum(int(bindings[key]["sizeBytes"] or 0) for key in TARGET_KEYS)
    return {
        "schema": PREVIEW_SCHEMA,
        "mode": "preview",
        "tool": TOOL,
        "targets": [bindings[key] for key in TARGET_KEYS],
        "sourceRecordCount": bindings["transfer_history"]["recordCount"],
        "cacheRecordCount": bindings["transfer_history_cache"]["recordCount"],
        "totalBytes": total_bytes,
        "protectedCollections": protected_pinned,
        "protectedByDirectory": protected_all,
        "siblingTransferFiles": sibling_transfer_files(targets),
        "secondaryFiles": secondary,
        "deployedRevisions": deployed,
        "removalIdentitySha256": {
            key: cleanup_guard.identity_digest(removals[key]) for key in TARGET_KEYS
        },
        "backupCreated": False,
        "archiveCreated": False,
        "irreversible": True,
        "recovery": None,
        "manifest": manifest,
        "manifestDigest": cleanup_guard.manifest_digest(manifest),
    }


def validate_manifest_shape(manifest: Mapping[str, Any], targets: Mapping[str, Path]) -> None:
    """Exact tool/schema/target-set/no-backup validation of a frozen manifest."""
    if manifest.get("tool") != TOOL:
        raise RuntimeError(f"Preview manifest tool mismatch: {manifest.get('tool')!r} != {TOOL!r}")
    frozen = manifest.get("sourceCollections") or {}
    if sorted(frozen) != sorted(TARGET_KEYS):
        raise RuntimeError(
            f"Preview manifest target set mismatch: {sorted(frozen)} != {sorted(TARGET_KEYS)}"
        )
    for key in TARGET_KEYS:
        if str(frozen[key].get("path")) != str(Path(targets[key])):
            raise RuntimeError(
                f"Preview manifest path mismatch for {key}: "
                f"{frozen[key].get('path')} != {targets[key]}"
            )
    backup = manifest.get("backup") or {}
    for field, expected in NO_BACKUP_DISPOSITION.items():
        if backup.get(field) != expected:
            raise RuntimeError(
                f"Preview manifest backup disposition mismatch for {field}: "
                f"{backup.get(field)!r} != {expected!r}; refusing non-no-backup manifest"
            )
    frozen_targets = manifest.get("targets") or []
    if [entry.get("key") for entry in frozen_targets] != list(TARGET_KEYS):
        raise RuntimeError("Preview manifest targets list does not match the exact target set")


def service_is_active(service: str = SERVICE) -> bool:
    """Whether the API service is running; unknown state fails closed.

    Mirrors purge_invalid_match_results.py:service_is_active.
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


CONCURRENT_PROCESS_SUBSTRINGS = (
    "run_daily_export.sh",
    "slf_ai_export.py",
    "deploy-code.sh",
    "slf-deploy-launcher",
)


def assert_no_concurrent_export() -> None:
    """Refuse while an exporter/deploy process is running (best-effort /proc scan)."""
    proc = Path("/proc")
    if not proc.is_dir():
        return
    own = os.getpid()
    for entry in proc.iterdir():
        if not entry.name.isdigit() or int(entry.name) == own:
            continue
        try:
            cmdline = (entry / "cmdline").read_bytes().replace(b"\x00", b" ").decode("utf-8", "replace")
        except OSError:
            continue
        if any(needle in cmdline for needle in CONCURRENT_PROCESS_SUBSTRINGS):
            raise RuntimeError(
                f"Concurrent export/deploy already running (pid {entry.name}); refusing to apply"
            )


class _Lock:
    """Exclusive non-blocking advisory lock held for the whole apply."""

    def __init__(self, path: Path) -> None:
        self.path = Path(path)
        self._fd: Optional[int] = None

    def __enter__(self) -> "_Lock":
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._fd = os.open(str(self.path), os.O_RDWR | os.O_CREAT, 0o600)
        try:
            fcntl.flock(self._fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            os.close(self._fd)
            self._fd = None
            raise RuntimeError(f"Another purge/export lock is held ({self.path}); refusing to apply") from error
        return self

    def __exit__(self, *exc: Any) -> None:
        if self._fd is not None:
            fcntl.flock(self._fd, fcntl.LOCK_UN)
            os.close(self._fd)
            self._fd = None


def _fsync_dir(path: Path) -> None:
    fd = os.open(str(path), os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def _contains_string(value: Any, needles: Sequence[str]) -> bool:
    if isinstance(value, str):
        return any(needle in value for needle in needles)
    if isinstance(value, dict):
        return any(_contains_string(k, needles) or _contains_string(v, needles) for k, v in value.items())
    if isinstance(value, (list, tuple)):
        return any(_contains_string(item, needles) for item in value)
    return False


def verify_post_export(
    targets: Mapping[str, Path],
    *,
    export_output: str,
) -> dict[str, Any]:
    """Post-export absence checks + honest Drive evidence (never proof by itself)."""
    for key in TARGET_KEYS:
        if Path(targets[key]).exists() or Path(targets[key]).is_symlink():
            raise RuntimeError(
                f"Post-export verification failed: target {key} reappeared: {targets[key]}; "
                "recovery is incomplete"
            )
    public_dir = Path(targets["transfer_market_summary"]).parent.parent
    manifest_path = public_dir / "manifest.json"
    analytics_path = Path(targets["transfer_market_summary"]).parent / "analytics_summary.json"
    needles = ("transfer_market_summary", "transferMarketSummary")
    manifest_check: dict[str, Any] = {"path": str(manifest_path), "exists": manifest_path.is_file()}
    if not manifest_path.is_file():
        raise RuntimeError(
            f"Post-export manifest missing: {manifest_path}; recovery is incomplete"
        )
    try:
        parsed_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError(f"Post-export manifest unreadable: {error}; recovery is incomplete") from error
    manifest_files = parsed_manifest.get("files") if isinstance(parsed_manifest, dict) else None
    manifest_check["hasTransferMarketSummaryFileKey"] = bool(
        isinstance(manifest_files, dict) and "transferMarketSummary" in manifest_files
    )
    manifest_check["containsTransferSummaryReference"] = _contains_string(parsed_manifest, needles)
    manifest_check["containsTransferHistoryCollection"] = _contains_string(
        parsed_manifest, ('"transfer_history"',)
    ) or (
        isinstance(parsed_manifest, dict)
        and "transfer_history" in (parsed_manifest.get("collectionCounts") or {})
    )
    if (
        manifest_check["hasTransferMarketSummaryFileKey"]
        or manifest_check["containsTransferSummaryReference"]
        or manifest_check["containsTransferHistoryCollection"]
    ):
        raise RuntimeError(
            "Post-export manifest still references transfer_history/transfer_market_summary; "
            "recovery is incomplete"
        )
    analytics_check: dict[str, Any] = {"path": str(analytics_path), "exists": analytics_path.is_file()}
    if not analytics_path.is_file():
        raise RuntimeError(
            f"Post-export analytics missing: {analytics_path}; recovery is incomplete"
        )
    try:
        parsed_analytics = json.loads(analytics_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError(f"Post-export analytics unreadable: {error}; recovery is incomplete") from error
    collections = parsed_analytics.get("collections") if isinstance(parsed_analytics, dict) else None
    analytics_check["containsTransferHistoryCollection"] = bool(
        (isinstance(collections, dict) and "transfer_history" in collections)
        or (isinstance(parsed_analytics, dict) and "transfer_history" in parsed_analytics)
        or _contains_string(parsed_analytics, ('"transfer_history"',))
    )
    if analytics_check["containsTransferHistoryCollection"]:
        raise RuntimeError(
            "Post-export analytics_summary still contains a transfer_history collection; "
            "recovery is incomplete"
        )
    return {
        "targetsAbsent": True,
        "publicSummaryAbsent": not Path(targets["transfer_market_summary"]).exists(),
        "manifest": manifest_check,
        "analytics": analytics_check,
        "drive": {
            "rclonePresent": shutil.which("rclone") is not None,
            "wrapperReportedSyncCompleted": "Google Drive sync completed" in export_output,
            "wrapperReportedRcloneMissing": "rclone not found" in export_output,
            "evidence": (
                "wrapper-reported only; a missing rclone is a warning in run_daily_export.sh "
                "and wrapper success is not independent proof of Drive reconciliation"
            ),
        },
    }


def run_export(export_command: Path) -> str:
    """Run the normal export wrapper, echoing its output; failure is incomplete recovery."""
    completed = subprocess.run(
        [str(export_command)], check=False, capture_output=True, text=True
    )
    if completed.stdout:
        sys.stdout.write(completed.stdout)
    if completed.stderr:
        sys.stderr.write(completed.stderr)
    output = (completed.stdout or "") + (completed.stderr or "")
    if completed.returncode != 0:
        raise RuntimeError(
            f"Export wrapper failed (exit {completed.returncode}); "
            "deletion already happened, recovery is incomplete"
        )
    return output


def _attempt_service_restart(service: str, *, was_active: Optional[bool], stopped: bool) -> dict[str, Any]:
    """Start the service (if it was stopped) and verify it is active; never raises."""
    info: dict[str, Any] = {
        "attempted": False,
        "returncode": None,
        "active": None,
        "healthVerified": False,
        "error": None,
    }
    if not was_active or not stopped:
        info["reason"] = "service was not active or was not stopped"
        return info
    info["attempted"] = True
    errors: list[str] = []
    try:
        completed = subprocess.run(
            ["systemctl", "start", service], check=False, capture_output=True, text=True
        )
        info["returncode"] = completed.returncode
        if completed.returncode != 0:
            errors.append(
                f"systemctl start exited {completed.returncode}"
                + (f": {(completed.stderr or completed.stdout or '').strip()}" if (completed.stderr or completed.stdout) else "")
            )
    except Exception as error:  # noqa: BLE001 - recovery must report, not mask primary
        errors.append(f"systemctl start failed: {error}")
    try:
        active = service_is_active(service)
        info["active"] = active
        info["healthVerified"] = bool(active)
        if not active:
            errors.append("service is not active after restart")
    except Exception as error:  # noqa: BLE001
        info["active"] = None
        errors.append(f"service health check failed: {error}")
    if errors:
        info["error"] = "; ".join(errors)
    return info


def apply_purge(
    targets: Mapping[str, Path],
    *,
    frozen_manifest: Mapping[str, Any],
    confirmation: str,
    service: str,
    export_command: Path,
    deployed_markers: Mapping[str, Path],
    expected_deployed_commit: Optional[str] = None,
    lock_file: Path = DEFAULT_LOCK_FILE,
    test_override: bool = False,
    api_base: Optional[str] = None,
    api_env_file: Optional[Path] = None,
    token_override: Optional[str] = None,
) -> dict[str, Any]:
    """Guarded apply: gates -> lock -> quiesce -> preflight -> delete -> verify -> restart -> export.

    Restart + health verification runs on every path after a stop was
    attempted (success and error); a combined error preserves both the
    primary failure and any service-recovery failure.
    """
    # Normalize once (strip+lower) so a padded CLI value cannot pass
    # assert_deployed_revisions (which strips) and then fail preflight.
    if expected_deployed_commit:
        expected_deployed_commit = str(expected_deployed_commit).strip().lower() or None
    validate_manifest_shape(frozen_manifest, targets)
    canonical_flags = _canonical_flags(targets)
    if test_override and any(canonical_flags.values()):
        # Defense-in-depth: test_override may waive production gates ONLY
        # when every resolved target is non-canonical; a canonical target
        # must never ride along under a waived root/service check.
        canonical_keys = [key for key in TARGET_KEYS if canonical_flags[key]]
        raise RuntimeError(
            "Refusing test_override with canonical production target(s) "
            f"{canonical_keys}: test override requires ALL THREE targets to differ "
            "from their canonical production paths; refusing mixed canonical override"
        )
    if not test_override:
        # Fail-closed: production targets must be exactly canonical.
        canonical = _canonical_targets()
        for key in TARGET_KEYS:
            if Path(targets[key]) != canonical[key]:
                raise RuntimeError(f"Production apply is restricted to canonical paths; {key}={targets[key]}")
        if os.geteuid() != 0:
            raise RuntimeError("Production apply must run as root")
        if not Path(export_command).is_file():
            raise RuntimeError(f"Missing export command: {export_command}")
        # Deployed-revision gate + live API probe before touching data/service.
        assert_deployed_revisions(deployed_markers, expected_deployed_commit)
        probe_api_retirement(api_base, token=token_override, env_file=api_env_file)
    elif api_base is not None:
        # Test override may point --api-base at a local stub; then probe is enforced.
        probe_api_retirement(api_base, token=token_override, env_file=api_env_file)

    with _Lock(lock_file):
        assert_no_concurrent_export()
        was_active: Optional[bool] = None
        stopped = False
        primary_error: Optional[BaseException] = None
        deleted: list[str] = []
        service_restart: dict[str, Any] = {
            "attempted": False, "returncode": None, "active": None,
            "healthVerified": False, "error": None,
            "reason": "test-override" if test_override else "service was not stopped",
        }
        if not test_override:
            try:
                was_active = service_is_active(service)
                if was_active:
                    stopped = True
                    subprocess.run(["systemctl", "stop", service], check=True)
            except BaseException as error:  # noqa: BLE001 - restart below still runs if stopped
                primary_error = error
        try:
            if primary_error is not None:
                raise primary_error
            # Immutable preflight while quiesced: one fresh read per target,
            # compared against the frozen manifest (bytes, counts, removal
            # identities, deployed revisions, pinned protected collections).
            live_bindings: dict[str, dict[str, Any]] = {}
            live_removals: dict[str, list[str]] = {}
            for key in TARGET_KEYS:
                path = Path(targets[key])
                info = _lstat_or_none(path)
                if info is None:
                    raise RuntimeError(f"Target missing at apply, refusing: {key}={path}")
                if stat.S_ISLNK(info.st_mode) or not stat.S_ISREG(info.st_mode):
                    raise RuntimeError(f"Target is not a non-symlink regular file, refusing: {key}={path}")
                binding, raw, parsed = inspect_target(path, key)
                assert raw is not None and parsed is not None
                live_bindings[key] = binding
                live_removals[key] = removal_identities(parsed, raw, key)
            cleanup_guard.preflight(
                frozen_manifest,
                removals=live_removals,
                survivors={key: [] for key in TARGET_KEYS},
                confirmation=confirmation,
                source_collections={key: Path(targets[key]) for key in TARGET_KEYS},
            )
            frozen_targets = {entry["key"]: entry for entry in frozen_manifest.get("targets") or []}
            for key in TARGET_KEYS:
                live, frozen_entry = live_bindings[key], frozen_targets[key]
                for field in ("sizeBytes", "sha256", "recordCount", "representation"):
                    if live.get(field) != frozen_entry.get(field):
                        raise RuntimeError(
                            f"Target drift for {key} ({field}): {live.get(field)!r} != "
                            f"frozen {frozen_entry.get(field)!r}; nothing deleted, run a fresh preview"
                        )
            live_deployed = read_deployed_revisions(deployed_markers)
            if live_deployed != (frozen_manifest.get("deployedRevisions") or {}):
                raise RuntimeError(
                    "Deployed revision markers changed since preview; nothing deleted, run a fresh preview"
                )
            if expected_deployed_commit:
                for name, entry in live_deployed.items():
                    if entry.get("commit") != expected_deployed_commit:
                        raise RuntimeError(
                            f"Deployed revision mismatch for {name}: {entry.get('commit')!r} "
                            f"!= expected {expected_deployed_commit!r}"
                        )
            source_dir = Path(targets["transfer_history"]).parent
            live_protected = snapshot_directory(source_dir, exclude=[targets["transfer_history"]])
            if live_protected != (frozen_manifest.get("protectedCollections") or {}):
                raise RuntimeError(
                    "Protected collections in the source data dir changed since preview; "
                    "nothing deleted, run a fresh preview"
                )
            protected_before = {
                key: snapshot_directory(Path(path).parent, exclude=[path])
                for key, path in targets.items()
            }

            # Delete only the three individually validated files, one by one.
            remaining: list[str] = []
            try:
                for key in TARGET_KEYS:
                    path = Path(targets[key])
                    path.unlink()
                    _fsync_dir(path.parent)
                    deleted.append(key)
            except OSError as error:
                remaining = [key for key in TARGET_KEYS if Path(targets[key]).exists() or Path(targets[key]).is_symlink()]
                raise PartialPurgeError(
                    f"Partial deletion failure: {error}; deleted={deleted} remaining={remaining}; "
                    "no transactional rollback is possible (no backup was created)",
                    {
                        "deleted": list(deleted),
                        "remaining": remaining,
                        "backupCreated": False,
                        "archiveCreated": False,
                        "irreversible": True,
                        "recovery": None,
                    },
                ) from error

            # Verify physical absence + protected files unchanged, still quiesced.
            for key in TARGET_KEYS:
                path = Path(targets[key])
                if path.exists() or path.is_symlink():
                    raise RuntimeError(f"Post-delete verification failed: {key} still present: {path}")
            protected_after = {
                key: snapshot_directory(Path(path).parent, exclude=[path])
                for key, path in targets.items()
            }
            if protected_after != protected_before:
                raise RuntimeError(
                    "Protected files changed during deletion while quiesced; recovery is incomplete"
                )
        except BaseException as error:  # noqa: BLE001 - captured so restart always runs
            primary_error = error
        # Restart + health verification on EVERY path after a stop attempt.
        if stopped:
            service_restart = _attempt_service_restart(service, was_active=was_active, stopped=stopped)
        recovery_error = service_restart.get("error")
        if primary_error is not None:
            if recovery_error:
                combined = f"{primary_error}; service recovery failed: {recovery_error}"
                if isinstance(primary_error, PartialPurgeError):
                    report = dict(primary_error.report)
                    report["serviceRestart"] = service_restart
                    report["serviceRecoveryError"] = recovery_error
                    report["serviceWasActive"] = was_active
                    report["serviceHealthVerified"] = bool(service_restart.get("healthVerified"))
                    raise PartialPurgeError(combined, report) from primary_error
                combined_error = RuntimeError(combined)
                combined_error.service_restart = service_restart  # type: ignore[attr-defined]
                combined_error.service_recovery_error = recovery_error  # type: ignore[attr-defined]
                combined_error.service_was_active = was_active  # type: ignore[attr-defined]
                raise combined_error from primary_error
            raise primary_error
        if recovery_error:
            recovery_failure = RuntimeError(
                f"Service did not recover after deletion; recovery is incomplete: {recovery_error}"
            )
            recovery_failure.service_restart = service_restart  # type: ignore[attr-defined]
            recovery_failure.service_recovery_error = recovery_error  # type: ignore[attr-defined]
            recovery_failure.service_was_active = was_active  # type: ignore[attr-defined]
            raise recovery_failure

        export_output = ""
        export_ran = False
        if Path(export_command).is_file():
            assert_no_concurrent_export()
            export_output = run_export(Path(export_command))
            export_ran = True
        elif not test_override:
            raise RuntimeError(f"Missing export command: {export_command}; recovery is incomplete")
        post_export = verify_post_export(targets, export_output=export_output) if export_ran else {
            "targetsAbsent": all(not Path(targets[key]).exists() for key in TARGET_KEYS),
            "exportSkipped": "test-override mode without an export command",
        }
        return {
            "ok": True,
            "mode": "applied",
            "tool": TOOL,
            "deletedTargets": deleted,
            "remainingTargets": [],
            "backupCreated": False,
            "archiveCreated": False,
            "irreversible": True,
            "recovery": None,
            "serviceWasActive": was_active,
            "serviceRestarted": bool(service_restart.get("attempted") and service_restart.get("healthVerified")),
            "serviceRestart": service_restart,
            "serviceHealthVerified": bool(service_restart.get("healthVerified")),
            "serviceRecoveryError": recovery_error,
            "serviceControl": "skipped-test-override" if test_override else "systemctl",
            "exportCommand": str(export_command),
            "exportRan": export_ran,
            "postExportVerification": post_export,
            "manifestDigest": cleanup_guard.manifest_digest(frozen_manifest),
        }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Perform the irreversible purge; otherwise only print a preview")
    parser.add_argument("--ack-permanent-deletion", action="store_true", help="Acknowledge permanent, no-backup deletion (required for --apply)")
    parser.add_argument("--preview-out", type=Path, default=None, help="Write the frozen preview manifest JSON to this path")
    parser.add_argument("--preview-manifest", type=Path, default=None, help="Apply only against this frozen preview manifest")
    parser.add_argument("--confirm-manifest-digest", default=None, help="Confirmation digest of the frozen preview manifest")
    parser.add_argument("--service", default=SERVICE)
    parser.add_argument("--export-command", type=Path, default=None, help=f"Export wrapper (default: {DEFAULT_EXPORT_COMMAND})")
    parser.add_argument("--expected-deployed-commit", default=None, help="Mandatory for production apply: full 40-hex SHA both deployed markers must match")
    parser.add_argument("--api-base", default=None, help=f"API base for retirement probe (production default: {DEFAULT_API_BASE}; in test-override mode the probe runs only when this is given explicitly)")
    # Test overrides: re-root the canonical layout under a scratch tree.
    parser.add_argument("--root", type=Path, default=None, help="Test override: prefix all canonical production paths with this root")
    parser.add_argument("--source-path", type=Path, default=None, help="Test override: source target path")
    parser.add_argument("--cache-path", type=Path, default=None, help="Test override: cache target path")
    parser.add_argument("--summary-path", type=Path, default=None, help="Test override: public summary target path")
    parser.add_argument("--api-deployed-marker", type=Path, default=None, help="Test override: API DEPLOYED_GIT_COMMIT marker")
    parser.add_argument("--exporter-deployed-marker", type=Path, default=None, help="Test override: exporter DEPLOYED_GIT_COMMIT marker")
    parser.add_argument("--lock-file", type=Path, default=None, help="Test override: apply lock file path")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    targets = resolve_targets(
        root=args.root,
        source_path=args.source_path,
        cache_path=args.cache_path,
        summary_path=args.summary_path,
    )
    # test_override ONLY when ALL THREE resolved targets differ from their
    # canonical production paths. NEVER from --lock-file, deployed-marker
    # overrides, --export-command, --expected-deployed-commit, --api-base,
    # etc. --root / and explicit canonical paths resolve to canonical
    # targets, so they are NOT overrides (production gates apply). If any
    # target override/root was supplied but the resolved set is mixed
    # (some canonical, some not), refuse before anything else.
    override_supplied = any([
        args.root is not None,
        args.source_path is not None,
        args.cache_path is not None,
        args.summary_path is not None,
    ])
    canonical_flags = _canonical_flags(targets)
    canonical_count = sum(1 for key in TARGET_KEYS if canonical_flags[key])
    if override_supplied and 0 < canonical_count < len(TARGET_KEYS):
        canonical_keys = [key for key in TARGET_KEYS if canonical_flags[key]]
        non_canonical_keys = [key for key in TARGET_KEYS if not canonical_flags[key]]
        raise RuntimeError(
            "Refusing mixed canonical override: target override/root supplied but "
            f"resolved targets are mixed (canonical={canonical_keys}, "
            f"non-canonical={non_canonical_keys}); test override requires ALL THREE "
            "targets to differ from their canonical production paths — refusing "
            "mixed canonical override before anything else"
        )
    test_override = canonical_count == 0
    markers = resolve_deployed_markers(
        root=args.root,
        api_marker=args.api_deployed_marker,
        exporter_marker=args.exporter_deployed_marker,
    )
    export_command = (
        Path(args.export_command) if args.export_command is not None
        else _canonical_join(args.root, DEFAULT_EXPORT_COMMAND)
    )
    lock_file = (
        Path(args.lock_file) if args.lock_file is not None
        else _canonical_join(args.root, DEFAULT_LOCK_FILE)
    )

    preview = build_preview(targets, deployed_markers=markers)
    preview["mode"] = "apply" if args.apply else "preview"
    preview["testOverride"] = test_override
    print(json.dumps(preview, ensure_ascii=False, indent=2))
    if args.preview_out is not None:
        cleanup_guard.write_manifest(args.preview_out, preview["manifest"])
    if not args.apply:
        return 0

    if not args.ack_permanent_deletion:
        raise RuntimeError("Apply requires --ack-permanent-deletion (no backup is created; deletion is irreversible)")
    if not args.confirm_manifest_digest:
        raise RuntimeError("Apply requires --confirm-manifest-digest of a fresh preview")
    frozen_manifest = (
        cleanup_guard.load_manifest(args.preview_manifest)
        if args.preview_manifest is not None
        else preview["manifest"]
    )
    api_env_file = _canonical_join(args.root, API_ENV_FILE) if args.root is not None else Path(API_ENV_FILE)
    result = apply_purge(
        targets,
        frozen_manifest=frozen_manifest,
        confirmation=args.confirm_manifest_digest,
        service=args.service,
        export_command=export_command,
        deployed_markers=markers,
        expected_deployed_commit=args.expected_deployed_commit,
        lock_file=lock_file,
        test_override=test_override,
        api_base=args.api_base,
        api_env_file=api_env_file,
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except PartialPurgeError as error:
        print(json.dumps({"ok": False, "error": str(error), **error.report}, ensure_ascii=False, indent=2), file=sys.stderr)
        raise SystemExit(1)
    except (RuntimeError, OSError, ValueError, UnicodeError) as error:
        service_restart = getattr(error, "service_restart", None)
        if service_restart is not None:
            print(json.dumps({
                "ok": False,
                "error": str(error),
                "serviceRestart": service_restart,
                "serviceRecoveryError": getattr(error, "service_recovery_error", None),
                "serviceWasActive": getattr(error, "service_was_active", None),
                "serviceHealthVerified": bool(service_restart.get("healthVerified")) if isinstance(service_restart, dict) else False,
            }, ensure_ascii=False, indent=2), file=sys.stderr)
        else:
            print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)
