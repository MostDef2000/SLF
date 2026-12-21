"""RED/GREEN guard tests for the narrow tactical cleanup tools (issue #512).

Code-only: every test works on temporary collections. No production data path
is ever read or written. Each test fails if its guard is reverted:

  1. source drift after preview (including a same-count identity replacement)
     is rejected before any deletion;
  2. writers are quiesced before the final verification and the backup;
  3. a stale sequential preview is rejected and needs a renewed preview plus
     its confirmation digest;
  4. a survivor-digest mismatch fails verification and is never reported as a
     successful apply;
  5. the growing-denominator 70% gate: 151 additional linked activations still
     fail, 152 pass, and the historical gate evidence is unchanged;
  6. overlap sets are recorded, and a duplicated removal identity is not the
     same digest as a distinct one;
  7. the quarantine plan and its source digest come from ONE read: a write
     between preview reads is rejected before any mutation;
  8. quarantine quiesces writers before the final revalidation, the backup and
     the rewrite, and restarts the service afterwards;
  9. a missing (or undeterminable) systemctl fails closed before mutation;
 10. a corrupt backup is rejected immediately, before the rewrite.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

OPS_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = OPS_DIR.parents[1]
sys.path.insert(0, str(OPS_DIR))
import cleanup_guard  # noqa: E402


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


purge_unknown = load_module("purge_unknown_tactics_guards", OPS_DIR / "purge_unknown_tactics.py")
purge_invalid = load_module("purge_invalid_match_results_guards", OPS_DIR / "purge_invalid_match_results.py")
quarantine = load_module("quarantine_duplicate_results_guards", OPS_DIR / "quarantine_duplicate_results.py")
exporter = load_module("slf_tactical_lab_exporter_guards", REPO_ROOT / "vps" / "exporter-rag" / "slf_tactical_lab_v1.py")


def write_collection(path: Path, records: list[dict]) -> None:
    path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def make_data_dir(root: Path) -> Path:
    data = root / "data"
    data.mkdir()
    write_collection(data / "match_snapshots_v2.json", [{"id": "s1"}])
    write_collection(data / "match_results_v2.json", [{"id": "r1"}])
    write_collection(data / "preset_events_v2.json", [
        {"id": "known-1", "presetName": "4-4-2 v11"},
        {"id": "dup-id", "presetName": "unknown"},
        {"id": "unknown-1", "presetName": "unknown"},
    ])
    write_collection(data / "preset_effects_v2.json", [
        {"id": "dup-id", "presetName": ""},
        {"id": "known-2", "presetName": "Simeone_CompactLead_v11"},
    ])
    return data


def sources(data: Path) -> dict[str, Path]:
    return {collection: data / f"{collection}.json" for collection in purge_unknown.BACKUP_COLLECTIONS}


def live_sets(data: Path):
    kept, stats, removed = purge_unknown.scan_purge(data)
    survivors = {collection: kept[collection] for collection in purge_unknown.PURGE_COLLECTIONS}
    removals = {collection: removed[collection] for collection in purge_unknown.PURGE_COLLECTIONS}
    for collection in purge_unknown.untouched_collections():
        survivors[collection] = purge_unknown.load_collection(data / f"{collection}.json")
        removals[collection] = []
    return kept, stats, survivors, removals


class SourceDriftGuardTests(unittest.TestCase):
    def test_same_count_identity_replacement_is_rejected_before_deletion(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            data = make_data_dir(Path(tmp))
            manifest = purge_unknown.build_guard_manifest(data)
            _, _, survivors, removals = live_sets(data)
            cleanup_guard.preflight(
                manifest,
                removals=removals,
                survivors=survivors,
                confirmation=cleanup_guard.manifest_digest(manifest),
                source_collections=sources(data),
            )
            # Same counts, different identities: one unknown row replaced by another.
            events_path = data / "preset_events_v2.json"
            rows = json.loads(events_path.read_text(encoding="utf-8"))
            rows[2] = {"id": "unknown-1-replaced", "presetName": "Unknown"}
            write_collection(events_path, rows)
            _, _, survivors, removals = live_sets(data)
            self.assertEqual(len(removals["preset_events_v2"]), 2, "removal count is unchanged by the replacement")
            before_reject = events_path.read_bytes()
            with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Source drift"):
                cleanup_guard.preflight(
                    manifest,
                    removals=removals,
                    survivors=survivors,
                    confirmation=cleanup_guard.manifest_digest(manifest),
                    source_collections=sources(data),
                )
            self.assertEqual(events_path.read_bytes(), before_reject, "a rejected preflight deletes nothing")


class QuiesceOrderingTests(unittest.TestCase):
    def test_writers_are_quiesced_before_verification_and_backup(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = make_data_dir(root)
            preview = purge_unknown.build_preview(data)
            export_command = root / "export.sh"
            export_command.write_text("#!/bin/sh\n", encoding="utf-8")
            order: list[str] = []
            real_create_backup = purge_unknown.create_backup
            real_replace = purge_unknown.replace_collections
            real_preflight = cleanup_guard.preflight

            def recording_backup(data_dir, backup_dir):
                order.append("backup")
                return real_create_backup(data_dir, backup_dir)

            def recording_replace(*args, **kwargs):
                order.append("rewrite")
                return real_replace(*args, **kwargs)

            def recording_preflight(*args, **kwargs):
                order.append("preflight")
                return real_preflight(*args, **kwargs)

            def recording_run(command, **kwargs):
                text = " ".join(str(part) for part in command)
                order.append("stop" if "stop" in text else "start" if "start" in text else "other")
                return subprocess.CompletedProcess(command, 0)

            with mock.patch.object(purge_unknown.os, "geteuid", return_value=0), \
                    mock.patch.object(purge_unknown, "service_is_active", return_value=True), \
                    mock.patch.object(purge_unknown, "run", side_effect=recording_run), \
                    mock.patch.object(cleanup_guard, "preflight", side_effect=recording_preflight), \
                    mock.patch.object(purge_unknown, "create_backup", side_effect=recording_backup), \
                    mock.patch.object(purge_unknown, "replace_collections", side_effect=recording_replace):
                result = purge_unknown.apply_purge(
                    data,
                    service="slf-server.service",
                    backup_dir=root / "backup",
                    export_command=export_command,
                    frozen_manifest=preview["manifest"],
                    confirmation=preview["manifestDigest"],
                )
            self.assertTrue(result["ok"])
            self.assertLess(order.index("stop"), order.index("backup"), "service is stopped before the backup")
            self.assertLess(order.index("backup"), order.index("rewrite"), "backup precedes the rewrite")
            self.assertLess(order.index("rewrite"), order.index("start"), "service restarts after the rewrite")
            preflights = [index for index, step in enumerate(order) if step == "preflight"]
            self.assertEqual(len(preflights), 2, "preflight runs before the backup and again immediately before the rewrite")
            self.assertLess(order.index("stop"), preflights[0], "writers are quiesced before the final verification")
            self.assertLess(order.index("backup"), preflights[1], "the frozen manifest is revalidated after the backup")
            self.assertLess(preflights[1], order.index("rewrite"), "the final verification precedes the rewrite")


class StaleSequentialPreviewTests(unittest.TestCase):
    def test_stale_preview_requires_renewed_preview_and_confirmation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            data = make_data_dir(Path(tmp))
            stale = purge_unknown.build_guard_manifest(data)
            stale_digest = cleanup_guard.manifest_digest(stale)
            # Another narrow tool applies its own purge to the same collection.
            kept, stats, _ = purge_unknown.scan_purge(data)
            purge_unknown.replace_collections(
                data, kept, {collection: stats[collection]["removed"] for collection in purge_unknown.PURGE_COLLECTIONS}
            )
            _, _, survivors, removals = live_sets(data)
            with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Source drift"):
                cleanup_guard.preflight(
                    stale,
                    removals=removals,
                    survivors=survivors,
                    confirmation=stale_digest,
                    source_collections=sources(data),
                )
            # Renewed preview: the old confirmation is refused, the fresh digest passes.
            fresh = purge_unknown.build_guard_manifest(data)
            fresh_digest = cleanup_guard.manifest_digest(fresh)
            with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Confirmation does not match"):
                cleanup_guard.require_confirmation(fresh, stale_digest)
            cleanup_guard.preflight(
                fresh,
                removals=removals,
                survivors=survivors,
                confirmation=fresh_digest,
                source_collections=sources(data),
            )


class SurvivorVerificationTests(unittest.TestCase):
    def test_survivor_mismatch_fails_and_never_reports_success(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = make_data_dir(root)
            manifest = purge_unknown.build_guard_manifest(data)
            _, _, survivors, _ = live_sets(data)
            tampered = {collection: list(rows) for collection, rows in survivors.items()}
            tampered["preset_events_v2"] = tampered["preset_events_v2"][:-1]
            with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Survivor set changed"):
                cleanup_guard.verify_survivors(manifest, tampered)
            with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Survivor set changed"):
                cleanup_guard.verify_post_apply(
                    manifest,
                    survivors=tampered,
                    untouched={collection: data / f"{collection}.json" for collection in purge_unknown.untouched_collections()},
                )

            # End-to-end: a rewrite that loses one survivor must abort apply_purge
            # (no ok result is ever returned).
            preview = purge_unknown.build_preview(data)
            export_command = root / "export.sh"
            export_command.write_text("#!/bin/sh\n", encoding="utf-8")

            def corrupting_replace(data_dir, kept, removed_counts):
                write_collection(data_dir / "preset_events_v2.json", kept["preset_events_v2"][:-1])
                return ["preset_events_v2"]

            with mock.patch.object(purge_unknown.os, "geteuid", return_value=0), \
                    mock.patch.object(purge_unknown, "service_is_active", return_value=False), \
                    mock.patch.object(purge_unknown, "replace_collections", side_effect=corrupting_replace):
                with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Survivor set changed"):
                    purge_unknown.apply_purge(
                        data,
                        service="slf-server.service",
                        backup_dir=root / "backup",
                        export_command=export_command,
                        frozen_manifest=preview["manifest"],
                        confirmation=preview["manifestDigest"],
                    )

    def test_untouched_collection_mismatch_fails_post_apply(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            data = make_data_dir(Path(tmp))
            manifest = purge_unknown.build_guard_manifest(data)
            _, _, survivors, _ = live_sets(data)
            untouched = {collection: data / f"{collection}.json" for collection in purge_unknown.untouched_collections()}
            # Positive control: unchanged untouched collections are verified and reported.
            evidence = cleanup_guard.verify_post_apply(manifest, survivors=survivors, untouched=untouched)
            self.assertEqual(set(evidence), set(untouched))
            self.assertTrue(all(item["sha256Verified"] for item in evidence.values()))
            # A changed untouched collection is a post-apply failure, never partial success.
            first = untouched[sorted(untouched)[0]]
            write_collection(first, [{"id": "tampered"}])
            with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Untouched collection .* changed"):
                cleanup_guard.verify_post_apply(manifest, survivors=survivors, untouched=untouched)


class GrowingDenominatorGateTests(unittest.TestCase):
    def test_151_fails_152_passes_and_history_is_unchanged(self) -> None:
        baseline = exporter.coverage_gate(89, 192)
        self.assertFalse(baseline["passes"])
        self.assertEqual(baseline["additionalToPass"], 46)
        self.assertTrue(exporter.coverage_gate(135, 192)["passes"])
        self.assertFalse(exporter.coverage_gate(134, 192)["passes"])
        self.assertFalse(exporter.coverage_gate(89 + 151, 192 + 151)["passes"])
        self.assertTrue(exporter.coverage_gate(89 + 152, 192 + 152)["passes"])
        self.assertEqual(exporter.growing_denominator_gate(89, 192)["additionalLinkedActivations"], 152)
        # Historical evidence is not rewritten by a projection.
        self.assertEqual(exporter.coverage_gate(89, 192), baseline)


class OverlapTests(unittest.TestCase):
    def test_overlap_sets_are_recorded_and_identity_digest_is_exact(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            data = make_data_dir(Path(tmp))
            manifest = purge_unknown.build_guard_manifest(data)
            self.assertEqual(manifest["overlaps"]["crossCollectionRemovalIdentityCount"], 1)
            self.assertEqual(manifest["removal"]["preset_events_v2"]["count"], 2)
            self.assertEqual(manifest["removal"]["preset_effects_v2"]["count"], 1)
            self.assertEqual(manifest["criteria"]["preset_events_v2"], {"literalUnknown": 2, "emptyOrMissing": 0})
            self.assertEqual(manifest["criteria"]["preset_effects_v2"], {"literalUnknown": 0, "emptyOrMissing": 1})
            self.assertNotEqual(
                cleanup_guard.identity_digest(["x", "y"]),
                cleanup_guard.identity_digest(["x", "x"]),
                "duplicated identities are not the same removal set as distinct ones",
            )


def make_quarantine_results(root: Path) -> Path:
    path = root / "match_results_v2.json"
    write_collection(path, [
        {"gameId": 1, "resultKey": "g1-a", "score": {"home": 2, "away": 1}, "parsedAt": 100},
        {"gameId": 1, "resultKey": "g1-b", "score": {"home": 2, "away": 1}, "parsedAt": 200},
        {"gameId": 2, "resultKey": "g2-a", "score": {"home": 0, "away": 0}, "parsedAt": 300},
    ])
    return path


def quarantine_confirm_args(path: Path, rules: tuple[str, ...] = ("1:2:1",)) -> list[str]:
    """Confirmation digest of a fresh quarantine preview (operator flow)."""
    plan, _ = quarantine.build_preview(str(path), [quarantine.parse_rule(rule) for rule in rules], "dry_run")
    return ["--confirm-manifest-digest", plan["manifestDigest"]]


def make_invalid_results(root: Path) -> Path:
    path = root / "match_results_v2.json"
    write_collection(path, [
        {"gameId": "g1", "recordType": "match_result", "resultType": "finished_match", "resultKey": "g1-a", "score": {"home": 1, "away": 0}},
        {"gameId": "g1", "recordType": "match_result", "resultType": "finished_match", "resultKey": "g1-b", "score": None},
        {"gameId": "g2", "recordType": "match_result", "resultType": "finished_match", "resultKey": "g2-a", "score": {"home": 1.0, "away": 0}},
    ])
    return path


class QuarantineFrozenPreviewTests(unittest.TestCase):
    def test_plan_and_source_digest_come_from_one_read(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = make_quarantine_results(Path(tmp))
            real_build_plan = quarantine.build_plan
            confirm_args = quarantine_confirm_args(path)

            def build_plan_then_write(results, rules, mode):
                plan, indices = real_build_plan(results, rules, mode)
                # Same-count identity replacement between the preview read and
                # any later read: the plan no longer describes the file.
                rows = json.loads(path.read_text(encoding="utf-8"))
                rows[1]["resultKey"] = "g1-b-replaced"
                write_collection(path, rows)
                return plan, indices

            with mock.patch.object(quarantine, "build_plan", side_effect=build_plan_then_write), \
                    mock.patch.object(quarantine, "service_is_active", return_value=False), \
                    mock.patch.object(quarantine, "create_backup") as backup_mock, \
                    mock.patch.object(quarantine, "write_atomically") as rewrite_mock:
                with self.assertRaisesRegex(RuntimeError, "Source bytes changed"):
                    quarantine.main([
                        "--results", str(path), "--quarantine", "1:2:1", "--apply",
                        *confirm_args,
                    ])
            backup_mock.assert_not_called()
            rewrite_mock.assert_not_called()


class QuarantineQuiesceOrderingTests(unittest.TestCase):
    def test_quiesce_precedes_final_revalidation_backup_and_rewrite(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = make_quarantine_results(Path(tmp))
            order: list[str] = []
            real_revalidate = quarantine.revalidate_source
            real_backup = quarantine.create_backup
            real_replace = quarantine.write_atomically

            def recording_revalidate(*args, **kwargs):
                order.append("revalidate")
                return real_revalidate(*args, **kwargs)

            def recording_backup(*args, **kwargs):
                order.append("backup")
                return real_backup(*args, **kwargs)

            def recording_replace(*args, **kwargs):
                order.append("rewrite")
                return real_replace(*args, **kwargs)

            def recording_run(command, **kwargs):
                text = " ".join(str(part) for part in command)
                order.append("stop" if "stop" in text else "start" if "start" in text else "other")
                return subprocess.CompletedProcess(command, 0)

            confirm_args = quarantine_confirm_args(path)
            with mock.patch.object(quarantine, "service_is_active", return_value=True), \
                    mock.patch.object(quarantine.subprocess, "run", side_effect=recording_run), \
                    mock.patch.object(quarantine, "revalidate_source", side_effect=recording_revalidate), \
                    mock.patch.object(quarantine, "create_backup", side_effect=recording_backup), \
                    mock.patch.object(quarantine, "write_atomically", side_effect=recording_replace):
                code = quarantine.main([
                    "--results", str(path), "--quarantine", "1:2:1", "--apply", *confirm_args,
                ])
            self.assertEqual(code, 0)
            self.assertLess(order.index("stop"), order.index("revalidate"), "writers are quiesced before final revalidation")
            self.assertLess(order.index("revalidate"), order.index("backup"), "final revalidation precedes the backup")
            self.assertLess(order.index("backup"), order.index("rewrite"), "backup precedes the rewrite")
            self.assertLess(order.index("rewrite"), order.index("start"), "service restarts after the rewrite")


class QuarantineServiceStateTests(unittest.TestCase):
    def test_undeterminable_service_state_fails_closed_before_mutation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = make_quarantine_results(Path(tmp))
            confirm_args = quarantine_confirm_args(path)
            with mock.patch.object(quarantine.shutil, "which", return_value=None), \
                    mock.patch.object(quarantine, "create_backup") as backup_mock:
                with self.assertRaisesRegex(RuntimeError, "Cannot determine service state"):
                    quarantine.service_is_active()
                with self.assertRaisesRegex(RuntimeError, "Cannot determine service state"):
                    quarantine.main([
                        "--results", str(path), "--quarantine", "1:2:1", "--apply", *confirm_args,
                    ])
            backup_mock.assert_not_called()

    def test_unknown_unit_state_is_not_treated_as_inactive(self) -> None:
        with mock.patch.object(quarantine.shutil, "which", return_value="/usr/bin/systemctl"), \
                mock.patch.object(
                    quarantine.subprocess,
                    "run",
                    return_value=subprocess.CompletedProcess(["systemctl"], 4, stdout="unknown\n", stderr=""),
                ):
            with self.assertRaisesRegex(RuntimeError, "Cannot determine service state"):
                quarantine.service_is_active()
        with mock.patch.object(quarantine.shutil, "which", return_value="/usr/bin/systemctl"), \
                mock.patch.object(
                    quarantine.subprocess,
                    "run",
                    return_value=subprocess.CompletedProcess(["systemctl"], 3, stdout="inactive\n", stderr=""),
                ):
            self.assertFalse(quarantine.service_is_active())


class QuarantineBackupIntegrityTests(unittest.TestCase):
    def test_corrupt_backup_is_rejected_before_rewrite(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = make_quarantine_results(Path(tmp))
            original = json.loads(path.read_text(encoding="utf-8"))
            rewrite_mock = mock.Mock()

            def corrupt_backup(results_path, backup_path, **kwargs):
                Path(backup_path).write_bytes(b"corrupt backup bytes\n")
                return backup_path

            confirm_args = quarantine_confirm_args(path)
            with mock.patch.object(quarantine, "service_is_active", return_value=False), \
                    mock.patch.object(quarantine, "create_backup", side_effect=corrupt_backup), \
                    mock.patch.object(quarantine, "write_atomically", rewrite_mock):
                with self.assertRaisesRegex(RuntimeError, "Backup integrity check FAILED"):
                    quarantine.main([
                        "--results", str(path), "--quarantine", "1:2:1", "--apply", *confirm_args,
                    ])
            rewrite_mock.assert_not_called()
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), original, "the results file is untouched")


class PurgeUnknownSingleSnapshotTests(unittest.TestCase):
    def test_manifest_source_sha_comes_from_the_parsed_snapshot(self) -> None:
        """A write between the parse read and the digest read cannot desync them.

        The wrapper simulates the TOCTOU: at the first raw read of the events
        collection it replaces one removable row (same count) before returning
        the new bytes. A manifest built from two reads then carries the NEW
        source digest next to removal identities parsed from the OLD rows.
        """
        with tempfile.TemporaryDirectory() as tmp:
            data = make_data_dir(Path(tmp))
            events_path = data / "preset_events_v2.json"
            real_read_bytes = Path.read_bytes
            writes: list[bool] = []

            def read_bytes_with_interleaved_write(self):
                if self.name == "preset_events_v2.json" and not writes:
                    writes.append(True)
                    rows = json.loads(real_read_bytes(self))
                    rows[2] = {"id": "unknown-1-replaced", "presetName": "Unknown"}
                    write_collection(self, rows)
                return real_read_bytes(self)

            with mock.patch.object(Path, "read_bytes", read_bytes_with_interleaved_write):
                manifest = purge_unknown.build_guard_manifest(data)
            self.assertEqual(len(writes), 1, "the interleaved write really happened")
            live_bytes = events_path.read_bytes()
            self.assertEqual(
                manifest["sourceCollections"]["preset_events_v2"]["sha256"],
                hashlib.sha256(live_bytes).hexdigest(),
                "the frozen source digest describes the bytes that were parsed",
            )
            self.assertEqual(
                manifest["removal"]["preset_events_v2"]["identitySha256"],
                cleanup_guard.identity_digest(["dup-id", "unknown-1-replaced"]),
                "removal identities come from the SAME snapshot as the source digest",
            )
            self.assertEqual(
                manifest["survivors"]["preset_events_v2"]["payloadSha256"],
                cleanup_guard.survivor_digest([{"id": "known-1", "presetName": "4-4-2 v11"}]),
            )

            # And a further same-count replacement is rejected at apply time.
            rows = json.loads(live_bytes)
            rows[2] = {"id": "unknown-2", "presetName": "unknown"}
            write_collection(events_path, rows)
            with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Source drift"):
                cleanup_guard.verify_sources(manifest)


class ServiceStateFailClosedTests(unittest.TestCase):
    """Missing/unknown systemctl aborts BEFORE backup, preflight or rewrite."""

    def test_purge_unknown_aborts_before_backup_preflight_rewrite(self) -> None:
        for state in (None, "unknown"):
            with self.subTest(state=state), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                data = make_data_dir(root)
                preview = purge_unknown.build_preview(data)
                export_command = root / "export.sh"
                export_command.write_text("#!/bin/sh\n", encoding="utf-8")
                before = {path.name: path.read_bytes() for path in data.glob("*.json")}
                which = None if state is None else "/usr/bin/systemctl"
                completed = subprocess.CompletedProcess(["systemctl"], 4, stdout=f"{state}\n", stderr="")
                with mock.patch.object(purge_unknown.os, "geteuid", return_value=0), \
                        mock.patch.object(purge_unknown.shutil, "which", return_value=which), \
                        mock.patch.object(purge_unknown.subprocess, "run", return_value=completed), \
                        mock.patch.object(purge_unknown, "create_backup") as backup_mock, \
                        mock.patch.object(cleanup_guard, "preflight") as preflight_mock, \
                        mock.patch.object(purge_unknown, "replace_collections") as rewrite_mock:
                    with self.assertRaisesRegex(RuntimeError, "Cannot determine service state"):
                        purge_unknown.apply_purge(
                            data,
                            service="slf-server.service",
                            backup_dir=root / "backup",
                            export_command=export_command,
                            frozen_manifest=preview["manifest"],
                            confirmation=preview["manifestDigest"],
                        )
                backup_mock.assert_not_called()
                preflight_mock.assert_not_called()
                rewrite_mock.assert_not_called()
                self.assertEqual({path.name: path.read_bytes() for path in data.glob("*.json")}, before)
                self.assertFalse((root / "backup").exists())

    def test_purge_invalid_aborts_before_preflight_rewrite(self) -> None:
        for state in (None, "unknown"):
            with self.subTest(state=state), tempfile.TemporaryDirectory() as tmp:
                path = make_invalid_results(Path(tmp))
                rows, raw = purge_invalid.read_rows(path)
                plan, valid, invalid = purge_invalid.plan_from_rows(rows, raw, path)
                manifest = purge_invalid.build_guard_manifest(path, rows, valid, invalid, raw)
                digest = cleanup_guard.manifest_digest(manifest)
                original = path.read_bytes()
                which = None if state is None else "/usr/bin/systemctl"
                completed = subprocess.CompletedProcess(["systemctl"], 4, stdout=f"{state}\n", stderr="")
                with mock.patch.object(purge_invalid, "RESULTS_FILE", path.resolve()), \
                        mock.patch.object(purge_invalid.os, "geteuid", return_value=0), \
                        mock.patch.object(purge_invalid.shutil, "which", return_value=which), \
                        mock.patch.object(purge_invalid.subprocess, "run", return_value=completed), \
                        mock.patch.object(cleanup_guard, "preflight") as preflight_mock, \
                        mock.patch.object(purge_invalid, "rewrite_atomic") as rewrite_mock:
                    with self.assertRaisesRegex(RuntimeError, "Cannot determine service state"):
                        purge_invalid.main([
                            "--results-path", str(path),
                            "--apply",
                            "--ack-permanent-deletion",
                            "--expected-invalid-count", str(plan["invalidRowsToDelete"]),
                            "--expected-sha256", plan["sourceSha256"],
                            "--confirm-manifest-digest", digest,
                        ])
                preflight_mock.assert_not_called()
                rewrite_mock.assert_not_called()
                self.assertEqual(path.read_bytes(), original)


class StalePreviewRejectionTests(unittest.TestCase):
    def test_quarantine_stale_preview_is_rejected_before_mutation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = make_quarantine_results(root)
            plan, _ = quarantine.build_preview(
                str(path), [quarantine.parse_rule("1:2:1")], "dry_run"
            )
            manifest_path = root / "preview-manifest.json"
            cleanup_guard.write_manifest(manifest_path, plan["manifest"])
            # A later run replaces one row identity without changing the count.
            rows = json.loads(path.read_text(encoding="utf-8"))
            rows[1]["resultKey"] = "g1-b-replaced"
            write_collection(path, rows)
            with mock.patch.object(quarantine, "service_is_active", return_value=False), \
                    mock.patch.object(quarantine, "create_backup") as backup_mock, \
                    mock.patch.object(quarantine, "write_atomically") as rewrite_mock:
                with self.assertRaisesRegex(RuntimeError, "Source drift"):
                    quarantine.main([
                        "--results", str(path),
                        "--quarantine", "1:2:1",
                        "--apply",
                        "--preview-manifest", str(manifest_path),
                        "--confirm-manifest-digest", plan["manifestDigest"],
                    ])
            backup_mock.assert_not_called()
            rewrite_mock.assert_not_called()

    def test_purge_invalid_stale_preview_is_rejected_before_rewrite(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = make_invalid_results(root)
            rows, raw = purge_invalid.read_rows(path)
            plan, valid, invalid = purge_invalid.plan_from_rows(rows, raw, path)
            manifest = purge_invalid.build_guard_manifest(path, rows, valid, invalid, raw)
            digest = cleanup_guard.manifest_digest(manifest)
            manifest_path = root / "preview-manifest.json"
            cleanup_guard.write_manifest(manifest_path, manifest)
            # Same-count identity replacement after the preview was frozen.
            rows[1]["resultKey"] = "g1-b-replaced"
            write_collection(path, rows)
            original = path.read_bytes()
            with mock.patch.object(purge_invalid, "RESULTS_FILE", path.resolve()), \
                    mock.patch.object(purge_invalid.os, "geteuid", return_value=0), \
                    mock.patch.object(purge_invalid, "service_is_active", return_value=False), \
                    mock.patch.object(purge_invalid, "rewrite_atomic") as rewrite_mock:
                with self.assertRaisesRegex(cleanup_guard.CleanupGuardError, "Source drift"):
                    purge_invalid.main([
                        "--results-path", str(path),
                        "--apply",
                        "--ack-permanent-deletion",
                        "--expected-invalid-count", str(plan["invalidRowsToDelete"]),
                        "--expected-sha256", plan["sourceSha256"],
                        "--preview-manifest", str(manifest_path),
                        "--confirm-manifest-digest", digest,
                    ])
            rewrite_mock.assert_not_called()
            self.assertEqual(path.read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
