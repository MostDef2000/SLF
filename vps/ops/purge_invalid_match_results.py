#!/usr/bin/env python3
"""Permanently remove invalid-score finished result rows, never other telemetry.

The operator explicitly requested no archive or backup of deleted rows.
Production apply is bound to a frozen preview manifest: it requires the exact
preview source bytes, removal identities, survivor payload and the operator's
confirmation digest of that manifest, in addition to the matching dry-run count
and whole-file SHA-256.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile
from typing import Any, Mapping

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cleanup_guard  # noqa: E402

RESULTS_FILE = Path('/opt/slf/slf-server/data/match_results_v2.json')
SERVICE = 'slf-server.service'
COLLECTION = 'match_results_v2'


def valid_score(score: Any) -> bool:
    return (isinstance(score, dict)
            and type(score.get('home')) is int
            and type(score.get('away')) is int
            and 0 <= score['home'] <= 99
            and 0 <= score['away'] <= 99)


def removal_identities(rows: list[dict]) -> list[str]:
    """Removal identities (original index + stable row identity).

    Shared by the plan and the frozen manifest so the two can never disagree.
    """
    return [
        f"{index}|{row.get('resultKey') or row.get('gameId') or ''}"
        for index, row in enumerate(rows)
        if not valid_score(row.get('score'))
    ]


def parse_rows(raw: bytes, path: Path) -> list[dict]:
    rows = json.loads(raw.decode('utf-8'))
    if not isinstance(rows, list) or any(not isinstance(x, dict) for x in rows):
        raise RuntimeError('Refusing malformed match_results_v2 collection')
    return rows


def read_rows(path: Path) -> tuple[list[dict], bytes]:
    """Read the collection ONCE; the plan and its digests use these bytes."""
    raw = Path(path).read_bytes()
    return parse_rows(raw, Path(path)), raw


def plan_from_rows(rows: list[dict], raw: bytes, path: Path) -> tuple[dict[str, Any], list[dict], list[dict]]:
    valid, invalid = [], []
    for index, row in enumerate(rows):
        if row.get('recordType') != 'match_result' or row.get('resultType') != 'finished_match':
            raise RuntimeError(f'Refusing unexpected record schema at index {index}')
        if valid_score(row.get('score')):
            valid.append(row)
        else:
            invalid.append(row)
    valid_payload = json.dumps(valid, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8')
    # Removal identities (original index + stable row identity) as one
    # deterministic digest: a same-count identity replacement still changes it.
    invalid_identities = removal_identities(rows)
    removal_identity_payload = json.dumps(invalid_identities, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8')
    meta = {
        'schema': 'slf_invalid_result_purge_plan_v1',
        'path': str(path),
        'totalRows': len(rows),
        'validRowsPreserved': len(valid),
        'invalidRowsToDelete': len(invalid),
        'missingScoreRows': sum(x.get('score') is None for x in invalid),
        'malformedScoreRows': sum(x.get('score') is not None for x in invalid),
        'sourceSha256': hashlib.sha256(raw).hexdigest(),
        'survivorDigestSha256': hashlib.sha256(valid_payload).hexdigest(),
        'removalIdentitySha256': hashlib.sha256(removal_identity_payload).hexdigest(),
        'destructive': True,
        'backupCreated': False,
        'archiveCreated': False,
        'irreversible': True,
        'recovery': None,
        'otherCollectionsTouched': False,
    }
    return meta, valid, invalid


def inspect(path: Path) -> tuple[dict[str, Any], list[dict], list[dict]]:
    rows, raw = read_rows(path)
    return plan_from_rows(rows, raw, Path(path))


def build_guard_manifest(path: Path, rows: list[dict], valid: list[dict], invalid: list[dict], raw: bytes) -> dict[str, Any]:
    """Freeze the plan; source digest, removals and survivors share one read."""
    return cleanup_guard.build_preview_manifest(
        tool='purge_invalid_match_results',
        source_collections={COLLECTION: Path(path)},
        removals={COLLECTION: removal_identities(rows)},
        survivors={COLLECTION: valid},
        criteria={COLLECTION: {
            'totalRows': len(rows),
            'invalidRowsToDelete': len(invalid),
            'missingScoreRows': sum(x.get('score') is None for x in invalid),
            'malformedScoreRows': sum(x.get('score') is not None for x in invalid),
        }},
        backup={
            'createdOnApply': False,
            'archiveCreated': False,
            'irreversible': True,
            'recovery': None,
        },
        source_bytes={COLLECTION: raw},
    )


def _fsync_dir(path: Path) -> None:
    fd = os.open(str(path), os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def rewrite_atomic(path: Path, survivors: list[dict]) -> None:
    original = path.stat()
    fd, temp_name = tempfile.mkstemp(prefix='.match_results_v2.purge-', suffix='.tmp', dir=path.parent)
    tmp = Path(temp_name)
    try:
        os.fchmod(fd, stat.S_IMODE(original.st_mode))
        if hasattr(os, 'fchown') and os.geteuid() == 0:
            os.fchown(fd, original.st_uid, original.st_gid)
        with os.fdopen(fd, 'w', encoding='utf-8') as handle:
            json.dump(survivors, handle, ensure_ascii=False, indent=2)
            handle.write('\n')
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, path)
        _fsync_dir(path.parent)
    finally:
        tmp.unlink(missing_ok=True)


def delete_if_exact(path: Path, expected_count: int, expected_sha: str, expected_identity: str | None = None) -> dict[str, Any]:
    before, survivors, _ = inspect(path)
    if before['invalidRowsToDelete'] != expected_count:
        raise RuntimeError('Invalid row count drift; nothing deleted')
    if expected_identity is not None and before['removalIdentitySha256'] != expected_identity:
        raise RuntimeError('Invalid row identity drift; nothing deleted')
    if before['sourceSha256'] != expected_sha:
        raise RuntimeError('Source bytes changed since preview; nothing deleted')
    if expected_count <= 0:
        raise RuntimeError('Refusing a non-positive irreversible deletion count')
    rewrite_atomic(path, survivors)
    after, retained, _ = inspect(path)
    if after['invalidRowsToDelete'] != 0 or len(retained) != before['validRowsPreserved'] or after['survivorDigestSha256'] != before['survivorDigestSha256']:
        raise RuntimeError('Post-delete survivor integrity check FAILED')
    return {
        'ok': True,
        'deletedRows': expected_count,
        'remainingValidRows': after['validRowsPreserved'],
        'postSourceSha256': after['sourceSha256'],
        'survivorDigestSha256': after['survivorDigestSha256'],
        'otherCollectionsTouched': False,
        'archiveCreated': False,
        'backupCreated': False,
    }


def service_is_active(service: str = SERVICE) -> bool:
    """Whether the API service is running.

    "Cannot determine" is NOT "not active": a missing systemctl, or a unit
    state that is neither active nor inactive/failed, raises so the caller
    fails closed instead of proceeding with unverified quiescence (a skipped
    stop would also skip the restart). Mirrors
    quarantine_duplicate_results.py:service_is_active.
    """
    if shutil.which('systemctl') is None:
        raise RuntimeError(
            'Cannot determine service state: systemctl is unavailable; '
            'refusing to proceed without verified quiescence'
        )
    completed = subprocess.run(
        ['systemctl', 'is-active', service],
        check=False,
        capture_output=True,
        text=True,
    )
    state = (completed.stdout or '').strip()
    if state in {'active', 'activating', 'reloading'}:
        return True
    if state in {'inactive', 'failed'}:
        return False
    raise RuntimeError(
        f'Cannot determine service state for {service}: '
        f'systemctl is-active reported {state or completed.returncode!r}'
    )


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--results-path', type=Path, default=RESULTS_FILE)
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--expected-invalid-count', type=int)
    ap.add_argument('--expected-sha256')
    ap.add_argument('--expected-removal-identity-sha256')
    ap.add_argument('--ack-permanent-deletion', action='store_true')
    ap.add_argument('--preview-out', type=Path, default=None, help='Write the frozen preview manifest JSON to this path')
    ap.add_argument('--preview-manifest', type=Path, default=None, help='Apply only against this frozen preview manifest')
    ap.add_argument('--confirm-manifest-digest', default=None, help='Confirmation digest of the frozen preview manifest')
    args = ap.parse_args(argv)
    path = args.results_path

    # The plan, its digests and the frozen manifest all come from ONE read.
    rows, raw = read_rows(path)
    plan, valid, invalid = plan_from_rows(rows, raw, path)
    manifest = build_guard_manifest(path, rows, valid, invalid, raw)
    manifest_digest = cleanup_guard.manifest_digest(manifest)
    print(json.dumps(
        {**plan, 'manifest': manifest, 'manifestDigest': manifest_digest, 'mode': 'dry_run'},
        ensure_ascii=False, indent=2,
    ))
    if args.preview_out is not None:
        cleanup_guard.write_manifest(args.preview_out, manifest)
    if not args.apply:
        return 0
    if path.is_symlink() or path.resolve() != RESULTS_FILE or os.geteuid() != 0:
        raise RuntimeError('Production apply is restricted to canonical file and root')
    if not args.ack_permanent_deletion or args.expected_invalid_count is None or not args.expected_sha256:
        raise RuntimeError('Apply requires deletion acknowledgement, exact count and preview source SHA')
    if not args.confirm_manifest_digest:
        raise RuntimeError('Apply requires --confirm-manifest-digest of a fresh preview')
    frozen_manifest = (
        cleanup_guard.load_manifest(args.preview_manifest)
        if args.preview_manifest is not None
        else manifest
    )
    # No file mutation happens until the service state is KNOWN and the
    # service is stopped; an undeterminable state aborts right here.
    active = service_is_active(SERVICE)
    if active:
        subprocess.run(['systemctl', 'stop', SERVICE], check=True)
    try:
        cleanup_guard.preflight(
            frozen_manifest,
            removals={COLLECTION: removal_identities(rows)},
            survivors={COLLECTION: valid},
            confirmation=args.confirm_manifest_digest,
            source_collections={COLLECTION: path},
        )
        result = delete_if_exact(path, args.expected_invalid_count, args.expected_sha256, args.expected_removal_identity_sha256)
    finally:
        if active:
            subprocess.run(['systemctl', 'start', SERVICE], check=True)
    if active and not service_is_active(SERVICE):
        raise RuntimeError('Service did not recover after deletion')
    _, retained, _ = inspect(path)
    cleanup_guard.verify_post_apply(
        frozen_manifest,
        survivors={COLLECTION: retained},
        untouched={},
    )
    print(json.dumps(
        {**result, 'manifestDigest': manifest_digest, 'mode': 'applied'},
        ensure_ascii=False, indent=2,
    ))
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (RuntimeError, OSError, ValueError, UnicodeError) as error:
        print(f'ERROR: {error}', file=sys.stderr)
        raise SystemExit(1)
