from __future__ import annotations

import contextlib
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import runpy
import shlex
import subprocess
import sys
import tempfile
import unittest
import urllib.error
import urllib.request
from unittest import mock


OPS_DIR = Path(__file__).resolve().parents[1]
MODULE_PATH = OPS_DIR / "purge_transfer_history.py"
SPEC = importlib.util.spec_from_file_location("purge_transfer_history_under_test", MODULE_PATH)
assert SPEC and SPEC.loader
purge = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(purge)


def write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def tree_state(root: Path):
    """Capture files, directories and symlinks without following symlinks."""
    state = {}
    for path in sorted(root.rglob("*")):
        relative = str(path.relative_to(root))
        if path.is_symlink():
            state[relative] = ("symlink", os.readlink(path))
        elif path.is_dir():
            state[relative] = ("dir", None)
        elif path.is_file():
            state[relative] = ("file", path.read_bytes())
    return state


def decode_json_objects(text: str):
    """Decode the preview and result JSON objects printed by an apply run."""
    decoder = json.JSONDecoder()
    result = []
    position = 0
    while True:
        while position < len(text) and text[position].isspace():
            position += 1
        if position >= len(text):
            return result
        value, position = decoder.raw_decode(text, position)
        result.append(value)


class PurgeTransferHistoryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="purge-transfer-history-test-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.targets = purge.resolve_targets(root=self.root)
        self.markers = purge.resolve_deployed_markers(root=self.root)
        self.export_command = (
            self.root / "opt/slf_ai_exporter_v2/slf_ai_exporter_v2/run_daily_export.sh"
        )
        self.export_marker = self.root / "export-invoked.txt"
        self.lock_file = (
            self.root / "opt/slf_ai_exporter_v2/slf_ai_exporter_v2/.purge_transfer_history.lock"
        )
        self.public_manifest = self.root / "var/www/html/slf_ai/manifest.json"
        self.analytics_path = self.root / "var/www/html/slf_ai/data/analytics_summary.json"
        self.deployed_commit = "c" * 40
        self._make_tree()

    def _make_tree(self) -> None:
        source = self.targets["transfer_history"]
        cache = self.targets["transfer_history_cache"]
        summary = self.targets["transfer_market_summary"]
        write_json(source, [
            {"eventKey": "e1", "value": "aaaa"},
            {"eventKey": "e2", "value": "bbbb"},
        ])
        write_json(cache, [{"eventKey": "cache-1"}])
        write_json(summary, {
            "schema": "transfer_market_summary_v1",
            "sourceCollection": "transfer_history",
        })
        for marker in self.markers.values():
            marker.parent.mkdir(parents=True, exist_ok=True)
            marker.write_text(self.deployed_commit + "\n", encoding="utf-8")

        protected = {
            source.parent / "match_results_v2.json": [{"resultKey": "keep-result"}],
            source.parent / "transfer_candidate_scan_index_tmp.json": [{"eventKey": "keep-scan"}],
            cache.parent / "wiki_docs.json": [{"postId": "238"}],
            summary.parent / "keep.json": [{"keep": True}],
        }
        for path, payload in protected.items():
            write_json(path, payload)
        write_json(self.public_manifest, {
            "schema": "slf_ai_manifest_v1",
            "collectionCounts": {"tactics": 1},
            "files": {},
        })
        write_json(self.analytics_path, {
            "schema": "analytics_summary_v1",
            "collections": {"tactics": {"count": 1}},
        })
        self.protected_paths = [
            *protected.keys(),
            self.analytics_path,
            self.public_manifest,
        ]
        self.write_export_script(
            f"printf invoked > {shlex.quote(str(self.export_marker))}\n"
        )

    def write_export_script(self, body: str) -> None:
        self.export_command.parent.mkdir(parents=True, exist_ok=True)
        self.export_command.write_text("#!/bin/sh\n" + body, encoding="utf-8")
        self.export_command.chmod(0o755)

    def write_preview(self):
        preview = purge.build_preview(self.targets, deployed_markers=self.markers)
        manifest_path = self.root / "frozen-preview.json"
        purge.cleanup_guard.write_manifest(manifest_path, preview["manifest"])
        return preview, manifest_path

    def apply_args(self, preview, manifest_path: Path, *, ack: bool = True, digest=None, api_base=None):
        args = ["--root", str(self.root), "--apply"]
        if ack:
            args.append("--ack-permanent-deletion")
        args.extend([
            "--preview-manifest", str(manifest_path),
            "--confirm-manifest-digest", digest or preview["manifestDigest"],
        ])
        if api_base is not None:
            args.extend(["--api-base", api_base])
        return args

    def run_cli(self, args):
        """Run the real __main__ wrapper so failures have a real exit status."""
        stdout = io.StringIO()
        stderr = io.StringIO()
        old_argv = sys.argv
        real_iterdir = Path.iterdir

        def iterdir_without_proc_entries(path):
            # The CLI runs in-process; isolate its best-effort /proc scan from
            # unrelated test-runner processes just as the other purge tests
            # mock service/process boundaries.
            if path == Path("/proc"):
                return iter(())
            return real_iterdir(path)

        try:
            sys.argv = [str(MODULE_PATH), *[str(arg) for arg in args]]
            with mock.patch.object(Path, "iterdir", new=iterdir_without_proc_entries):
                with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                    with self.assertRaises(SystemExit) as caught:
                        runpy.run_path(str(MODULE_PATH), run_name="__main__")
        finally:
            sys.argv = old_argv
        return caught.exception.code, stdout.getvalue(), stderr.getvalue()

    def preview_via_main(self, args):
        """Run main() with patched canonical paths and decode its preview."""
        stdout = io.StringIO()
        with contextlib.redirect_stdout(stdout):
            rc = purge.main([str(arg) for arg in args])
        self.assertEqual(rc, 0)
        return json.loads(stdout.getvalue())

    def apply_direct(
        self,
        preview,
        *,
        test_override: bool,
        expected_deployed_commit=None,
        api_base=None,
        api_env_file=None,
        token_override=None,
    ):
        return purge.apply_purge(
            self.targets,
            frozen_manifest=preview["manifest"],
            confirmation=preview["manifestDigest"],
            service=purge.SERVICE,
            export_command=self.export_command,
            deployed_markers=self.markers,
            expected_deployed_commit=expected_deployed_commit,
            lock_file=self.lock_file,
            test_override=test_override,
            api_base=api_base,
            api_env_file=api_env_file,
            token_override=token_override,
        )

    def production_apply(self, preview, **kwargs):
        """Apply through the production branch with synthetic probe credentials."""
        kwargs.setdefault("expected_deployed_commit", self.deployed_commit)
        kwargs.setdefault("api_base", "http://127.0.0.1:5000")
        kwargs.setdefault("token_override", "placeholder-token")
        return self.apply_direct(preview, test_override=False, **kwargs)

    def assert_production_refusal(
        self,
        preview,
        *,
        expected,
        message,
        api_base="http://127.0.0.1:5000",
        api_env_file=None,
        token_override="placeholder-token",
        probe_mock=None,
    ):
        """Assert a production gate fails before lock, service, export, or deletion."""
        before = self.target_bytes()
        with contextlib.ExitStack() as stack:
            stack.enter_context(self.production_mode())
            stack.enter_context(mock.patch.object(purge.os, "geteuid", return_value=0))
            lock = stack.enter_context(mock.patch.object(purge, "_Lock"))
            service = stack.enter_context(mock.patch.object(purge, "service_is_active"))
            export = stack.enter_context(mock.patch.object(purge, "run_export"))
            if probe_mock is not None:
                stack.enter_context(mock.patch.object(
                    purge, "probe_api_retirement", new=probe_mock
                ))
            with self.assertRaisesRegex(RuntimeError, message):
                self.apply_direct(
                    preview,
                    test_override=False,
                    expected_deployed_commit=expected,
                    api_base=api_base,
                    api_env_file=api_env_file,
                    token_override=token_override,
                )
        lock.assert_not_called()
        service.assert_not_called()
        export.assert_not_called()
        self.assertEqual(self.target_bytes(), before)

    def production_mode(self):
        """Safely exercise the production branch with all paths re-pointed to tmp."""
        return mock.patch.multiple(
            purge,
            SOURCE_PATH=self.targets["transfer_history"],
            CACHE_PATH=self.targets["transfer_history_cache"],
            SUMMARY_PATH=self.targets["transfer_market_summary"],
            API_DEPLOYED_MARKER=self.markers["api"],
            EXPORTER_DEPLOYED_MARKER=self.markers["exporter-rag"],
            API_ENV_FILE=self.root / "opt/slf/slf-server/slf_api.env",
            DEFAULT_EXPORT_COMMAND=self.export_command,
            DEFAULT_LOCK_FILE=self.lock_file,
        )

    def target_bytes(self):
        return {
            key: path.read_bytes() if path.is_file() and not path.is_symlink() else None
            for key, path in self.targets.items()
        }

    def protected_hashes(self):
        return {
            path: hashlib.sha256(path.read_bytes()).hexdigest()
            for path in self.protected_paths
        }

    def assert_no_backup_artifacts(self) -> None:
        for path in self.root.rglob("*"):
            name = path.name.lower()
            self.assertNotIn("backup", name)
            self.assertNotIn("archive", name)
            self.assertNotIn("quarantine", name)

    def test_preview_is_read_only_deterministic_and_metadata_only(self) -> None:
        before = tree_state(self.root)
        with mock.patch.object(purge, "service_is_active") as service, \
                mock.patch.object(purge, "run_export") as export, \
                mock.patch.object(purge.subprocess, "run") as run:
            first_stdout = io.StringIO()
            with contextlib.redirect_stdout(first_stdout):
                first_rc = purge.main(["--root", str(self.root)])
            second_stdout = io.StringIO()
            with contextlib.redirect_stdout(second_stdout):
                second_rc = purge.main(["--root", str(self.root)])
        self.assertEqual((first_rc, second_rc), (0, 0))
        service.assert_not_called()
        export.assert_not_called()
        run.assert_not_called()
        self.assertEqual(tree_state(self.root), before)

        first = json.loads(first_stdout.getvalue())
        second = json.loads(second_stdout.getvalue())
        self.assertEqual(first["schema"], purge.PREVIEW_SCHEMA)
        self.assertEqual(first["mode"], "preview")
        self.assertTrue(first["testOverride"])
        self.assertEqual(len(first["targets"]), 3)
        for target in first["targets"]:
            self.assertEqual(target["path"], str(self.targets[target["key"]]))
            self.assertTrue(target["exists"])
            self.assertTrue(target["isRegularFile"])
            self.assertFalse(target["isSymlink"])
            self.assertGreater(target["sizeBytes"], 0)
            self.assertRegex(target["sha256"], r"^[0-9a-f]{64}$")
        self.assertEqual(first["sourceRecordCount"], 2)
        self.assertEqual(first["cacheRecordCount"], 1)
        self.assertEqual(
            first["totalBytes"], sum(target["sizeBytes"] for target in first["targets"])
        )
        self.assertEqual(set(first["removalIdentitySha256"]), set(purge.TARGET_KEYS))
        for digest in first["removalIdentitySha256"].values():
            self.assertRegex(digest, r"^[0-9a-f]{64}$")
        self.assertIn("manifest", first)
        self.assertIn("manifestDigest", first)
        self.assertEqual(first["manifest"]["tool"], purge.TOOL)
        self.assertEqual(
            first["manifestDigest"], purge.cleanup_guard.manifest_digest(first["manifest"])
        )
        self.assertEqual(first["manifest"], second["manifest"])
        self.assertEqual(first["manifestDigest"], second["manifestDigest"])
        self.assertNotIn("eventKey", first_stdout.getvalue(), "preview must not dump raw records")

    def test_apply_refuses_missing_target(self) -> None:
        preview, manifest_path = self.write_preview()
        before = self.target_bytes()
        self.targets["transfer_history"].unlink()
        code, _, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        self.assertIn("Target missing", stderr)
        after = self.target_bytes()
        self.assertIsNone(after["transfer_history"])
        self.assertEqual(after["transfer_history_cache"], before["transfer_history_cache"])
        self.assertEqual(after["transfer_market_summary"], before["transfer_market_summary"])

    def test_apply_refuses_extra_manifest_target(self) -> None:
        preview, _ = self.write_preview()
        before = self.target_bytes()
        bad_manifest = copy.deepcopy(preview["manifest"])
        bad_manifest["sourceCollections"]["extra_target"] = {
            "path": str(self.root / "extra.json")
        }
        bad_path = self.root / "extra-target-preview.json"
        purge.cleanup_guard.write_manifest(bad_path, bad_manifest)
        code, _, stderr = self.run_cli(self.apply_args(preview, bad_path))
        self.assertNotEqual(code, 0)
        self.assertIn("target set mismatch", stderr)
        self.assertEqual(self.target_bytes(), before)

    def test_apply_refuses_digest_mismatch(self) -> None:
        preview, manifest_path = self.write_preview()
        before = self.target_bytes()
        code, _, stderr = self.run_cli(
            self.apply_args(preview, manifest_path, digest="0" * 64)
        )
        self.assertNotEqual(code, 0)
        self.assertIn("Confirmation does not match", stderr)
        self.assertEqual(self.target_bytes(), before)

    def test_apply_refuses_same_count_byte_change(self) -> None:
        preview, manifest_path = self.write_preview()
        source = self.targets["transfer_history"]
        original = source.read_bytes()
        rows = json.loads(original)
        rows[0]["value"] = "cccc"  # same record count and same byte length
        write_json(source, rows)
        changed = source.read_bytes()
        self.assertEqual(len(rows), 2)
        self.assertEqual(len(changed), len(original))
        before = self.target_bytes()
        code, _, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        self.assertIn("Source drift", stderr)
        self.assertEqual(source.read_bytes(), changed)
        after = self.target_bytes()
        self.assertEqual(after["transfer_history_cache"], before["transfer_history_cache"])
        self.assertEqual(after["transfer_market_summary"], before["transfer_market_summary"])

    def test_apply_refuses_symlink_target(self) -> None:
        preview, manifest_path = self.write_preview()
        cache = self.targets["transfer_history_cache"]
        outside = self.root / "outside-cache.json"
        write_json(outside, [{"eventKey": "outside"}])
        outside_bytes = outside.read_bytes()
        cache.unlink()
        cache.symlink_to(outside)
        source_before = self.targets["transfer_history"].read_bytes()
        summary_before = self.targets["transfer_market_summary"].read_bytes()
        code, _, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        self.assertIn("not a non-symlink regular file", stderr)
        self.assertTrue(cache.is_symlink())
        self.assertEqual(outside.read_bytes(), outside_bytes)
        self.assertEqual(self.targets["transfer_history"].read_bytes(), source_before)
        self.assertEqual(self.targets["transfer_market_summary"].read_bytes(), summary_before)

    def test_apply_requires_ack_and_matching_preview_manifest(self) -> None:
        preview, manifest_path = self.write_preview()
        before = self.target_bytes()
        cases = [
            (
                "missing ack",
                self.apply_args(preview, manifest_path, ack=False),
                "--ack-permanent-deletion",
            ),
            (
                "missing manifest",
                self.apply_args(preview, self.root / "does-not-exist.json"),
                "Preview manifest not found",
            ),
        ]
        for label, args, message in cases:
            with self.subTest(label=label):
                code, _, stderr = self.run_cli(args)
                self.assertNotEqual(code, 0)
                self.assertIn(message, stderr)
                self.assertEqual(self.target_bytes(), before)

        bad_manifest = copy.deepcopy(preview["manifest"])
        bad_manifest["tool"] = "another_tool"
        bad_path = self.root / "wrong-tool-preview.json"
        purge.cleanup_guard.write_manifest(bad_path, bad_manifest)
        code, _, stderr = self.run_cli(self.apply_args(preview, bad_path))
        self.assertNotEqual(code, 0)
        self.assertIn("tool mismatch", stderr)
        self.assertEqual(self.target_bytes(), before)

    def test_apply_refuses_unknown_service_state_before_deletion(self) -> None:
        preview, _ = self.write_preview()
        before = self.target_bytes()
        unknown = subprocess.CompletedProcess(
            ["systemctl", "is-active", purge.SERVICE], 4, stdout="unknown\n", stderr=""
        )
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=0), \
                mock.patch.object(purge.shutil, "which", return_value="/usr/bin/systemctl"), \
                mock.patch.object(purge.subprocess, "run", return_value=unknown) as run, \
                mock.patch.object(purge, "assert_no_concurrent_export"), \
                mock.patch.object(purge, "probe_api_retirement", return_value={"status": 400}) as probe, \
                mock.patch.object(purge, "run_export") as export:
            with self.assertRaisesRegex(RuntimeError, "Cannot determine service state"):
                self.production_apply(preview)
        run.assert_called_once()
        probe.assert_called_once()
        export.assert_not_called()
        self.assertEqual(self.target_bytes(), before)

    def test_production_apply_requires_root(self) -> None:
        preview, _ = self.write_preview()
        before = self.target_bytes()
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=1000), \
                mock.patch.object(purge, "_Lock") as lock:
            with self.assertRaisesRegex(RuntimeError, "must run as root"):
                self.production_apply(preview)
        lock.assert_not_called()
        self.assertEqual(self.target_bytes(), before)

    def test_apply_success_on_rerooted_tree(self) -> None:
        preview, manifest_path = self.write_preview()
        protected_before = self.protected_hashes()
        code, stdout, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertEqual(code, 0, stderr)
        objects = decode_json_objects(stdout)
        self.assertGreaterEqual(len(objects), 2)
        result = objects[-1]
        self.assertTrue(result["ok"])
        self.assertEqual(result["deletedTargets"], list(purge.TARGET_KEYS))
        self.assertEqual(result["remainingTargets"], [])
        self.assertFalse(result["backupCreated"])
        self.assertFalse(result["archiveCreated"])
        self.assertTrue(result["exportRan"])
        self.assertEqual(result["serviceControl"], "skipped-test-override")
        self.assertTrue(result["postExportVerification"]["targetsAbsent"])
        for path in self.targets.values():
            self.assertFalse(path.exists())
            self.assertFalse(path.is_symlink())
        self.assertEqual(self.protected_hashes(), protected_before)
        self.assertTrue(self.export_marker.is_file())
        self.assert_no_backup_artifacts()

    def test_production_apply_stops_and_restarts_service(self) -> None:
        preview, _ = self.write_preview()
        protected_before = self.protected_hashes()
        completed = subprocess.CompletedProcess(["systemctl"], 0, stdout="", stderr="")
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=0), \
                mock.patch.object(purge, "service_is_active", side_effect=[True, True]), \
                mock.patch.object(purge.subprocess, "run", return_value=completed) as run, \
                mock.patch.object(purge, "assert_no_concurrent_export"), \
                mock.patch.object(purge, "probe_api_retirement", return_value={"status": 400}) as probe, \
                mock.patch.object(purge, "run_export", return_value="") as export:
            result = self.production_apply(preview)
        self.assertTrue(result["ok"])
        self.assertTrue(result["serviceRestarted"])
        self.assertTrue(result["serviceHealthVerified"])
        self.assertIsNone(result["serviceRecoveryError"])
        self.assertEqual(result["serviceControl"], "systemctl")
        probe.assert_called_once_with(
            "http://127.0.0.1:5000", token="placeholder-token", env_file=None
        )
        self.assertEqual(
            [call.args[0] for call in run.call_args_list],
            [
                ["systemctl", "stop", purge.SERVICE],
                ["systemctl", "start", purge.SERVICE],
            ],
        )
        export.assert_called_once_with(self.export_command)
        self.assertEqual(self.protected_hashes(), protected_before)
        for path in self.targets.values():
            self.assertFalse(path.exists())

    def test_partial_deletion_reports_exact_remaining_files_and_exits_nonzero(self) -> None:
        preview, manifest_path = self.write_preview()
        real_unlink = Path.unlink

        def interrupted_unlink(path, *args, **kwargs):
            if path == self.targets["transfer_history_cache"]:
                raise OSError("simulated interruption between deletions")
            return real_unlink(path, *args, **kwargs)

        with mock.patch.object(Path, "unlink", new=interrupted_unlink):
            code, stdout, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        report = json.loads(stderr)
        self.assertFalse(report["ok"])
        self.assertEqual(report["deleted"], ["transfer_history"])
        self.assertEqual(
            report["remaining"], ["transfer_history_cache", "transfer_market_summary"]
        )
        self.assertFalse(self.targets["transfer_history"].exists())
        self.assertTrue(self.targets["transfer_history_cache"].is_file())
        self.assertTrue(self.targets["transfer_market_summary"].is_file())
        self.assertFalse(self.export_marker.exists())
        self.assertNotIn('"ok": true', stdout + stderr)
        self.assert_no_backup_artifacts()

    def test_export_failure_after_deletion_is_incomplete_recovery(self) -> None:
        self.write_export_script(
            f"printf invoked > {shlex.quote(str(self.export_marker))}\n"
            "echo simulated export failure >&2\n"
            "exit 7\n"
        )
        preview, manifest_path = self.write_preview()
        code, stdout, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        self.assertIn("Export wrapper failed", stderr)
        self.assertIn("recovery is incomplete", stderr)
        self.assertTrue(self.export_marker.is_file())
        for path in self.targets.values():
            self.assertFalse(path.exists())
        self.assertNotIn('"ok": true', stdout + stderr)
        self.assert_no_backup_artifacts()

    def test_post_export_verification_failure_is_incomplete_recovery(self) -> None:
        bad_manifest = {"collectionCounts": {"transfer_history": 1}}
        self.write_export_script(
            f"echo {shlex.quote(json.dumps(bad_manifest))} > "
            f"{shlex.quote(str(self.public_manifest))}\n"
        )
        preview, manifest_path = self.write_preview()
        code, stdout, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        self.assertIn("Post-export manifest still references", stderr)
        self.assertIn("recovery is incomplete", stderr)
        for path in self.targets.values():
            self.assertFalse(path.exists())
        self.assertNotIn('"ok": true', stdout + stderr)
        self.assert_no_backup_artifacts()

    def test_non_override_flags_do_not_set_test_override(self) -> None:
        cases = {
            "lock-file": ["--lock-file", str(self.root / "custom.lock")],
            "export-command": ["--export-command", str(self.root / "no-export.sh")],
            "api-base": ["--api-base", "http://127.0.0.1:9"],
            "api-marker": ["--api-deployed-marker", str(self.root / "api-marker")],
            "exporter-marker": [
                "--exporter-deployed-marker", str(self.root / "exporter-marker")
            ],
            "expected-commit": ["--expected-deployed-commit", self.deployed_commit],
        }
        for label, extra in cases.items():
            with self.subTest(label=label):
                stdout = io.StringIO()
                with mock.patch.object(
                    purge,
                    "build_preview",
                    return_value={"manifest": {}, "manifestDigest": "digest"},
                ), contextlib.redirect_stdout(stdout):
                    rc = purge.main(extra)
                self.assertEqual(rc, 0)
                self.assertFalse(json.loads(stdout.getvalue())["testOverride"])

    def test_production_marker_and_expected_commit_gates_refuse_before_mutation(self) -> None:
        preview, _ = self.write_preview()
        cases = [
            ("missing expected", None, None, "mandatory"),
            ("missing marker", self.deployed_commit, "missing", "Deployed marker missing"),
            ("malformed marker", self.deployed_commit, "malformed", "malformed"),
            ("mismatched marker", self.deployed_commit, "mismatch", "Deployed revision mismatch"),
        ]
        for label, expected, mutation, message in cases:
            with self.subTest(label=label):
                for marker in self.markers.values():
                    marker.parent.mkdir(parents=True, exist_ok=True)
                    marker.write_text(self.deployed_commit + "\n", encoding="utf-8")
                if mutation == "missing":
                    self.markers["exporter-rag"].unlink()
                elif mutation == "malformed":
                    self.markers["api"].write_text("not-a-commit\n", encoding="utf-8")
                elif mutation == "mismatch":
                    self.markers["api"].write_text("d" * 40 + "\n", encoding="utf-8")
                probe = mock.Mock(return_value={"status": 400})
                self.assert_production_refusal(
                    preview,
                    expected=expected,
                    message=message,
                    probe_mock=probe,
                )
                probe.assert_not_called()

    def test_production_api_probe_http_and_network_failures_refuse_before_mutation(self) -> None:
        preview, _ = self.write_preview()
        cases = [
            ("http 200", 200, "expected 400"),
            ("http 401", 401, "expected 400"),
            ("network error", None, "API retirement probe failed"),
        ]
        for label, status, message in cases:
            with self.subTest(label=label):
                if status is None:
                    urlopen = mock.Mock(
                        side_effect=urllib.error.URLError("simulated network failure")
                    )
                elif status == 200:
                    response = mock.MagicMock()
                    response.__enter__.return_value = response
                    response.getcode.return_value = 200
                    urlopen = mock.Mock(return_value=response)
                else:
                    urlopen = mock.Mock(side_effect=urllib.error.HTTPError(
                        "http://127.0.0.1:5000/api/transfer_history",
                        status,
                        "refused",
                        None,
                        None,
                    ))
                with mock.patch.object(urllib.request, "urlopen", urlopen):
                    self.assert_production_refusal(
                        preview,
                        expected=self.deployed_commit,
                        message=message,
                    )
                urlopen.assert_called_once()

    def test_production_api_probe_missing_token_refuses_before_mutation(self) -> None:
        preview, _ = self.write_preview()
        with mock.patch.dict(purge.os.environ, {"SLF_API_TOKEN": ""}), \
                mock.patch.object(urllib.request, "urlopen") as urlopen:
            self.assert_production_refusal(
                preview,
                expected=self.deployed_commit,
                message="Missing SLF_API_TOKEN",
                api_env_file=self.root / "missing-api.env",
                token_override=None,
            )
        urlopen.assert_not_called()

    def test_production_api_probe_400_allows_apply(self) -> None:
        preview, _ = self.write_preview()
        error = urllib.error.HTTPError(
            "http://127.0.0.1:5000/api/transfer_history", 400, "retired", None, None
        )
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=0), \
                mock.patch.object(purge, "service_is_active", return_value=False), \
                mock.patch.object(purge, "assert_no_concurrent_export"), \
                mock.patch.object(purge, "run_export", return_value=""), \
                mock.patch.object(urllib.request, "urlopen", side_effect=error) as urlopen:
            result = self.production_apply(preview)
        self.assertTrue(result["ok"])
        self.assertEqual(result["deletedTargets"], list(purge.TARGET_KEYS))
        self.assertFalse(result["serviceWasActive"])
        urlopen.assert_called_once()
        for path in self.targets.values():
            self.assertFalse(path.exists())
        self.assert_no_backup_artifacts()

    def test_restart_health_failure_is_reported_after_deletion(self) -> None:
        preview, _ = self.write_preview()
        completed = subprocess.CompletedProcess(["systemctl"], 0, stdout="", stderr="")
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=0), \
                mock.patch.object(purge, "service_is_active", side_effect=[True, False]), \
                mock.patch.object(purge.subprocess, "run", return_value=completed), \
                mock.patch.object(purge, "assert_no_concurrent_export"), \
                mock.patch.object(purge, "probe_api_retirement", return_value={"status": 400}), \
                mock.patch.object(purge, "run_export") as export:
            with self.assertRaises(RuntimeError) as caught:
                self.production_apply(preview)
        error = caught.exception
        self.assertIn("Service did not recover", str(error))
        self.assertIn("service is not active after restart", str(error))
        self.assertFalse(error.service_restart["healthVerified"])
        self.assertFalse(error.service_restart["active"])
        self.assertIn("service is not active after restart", error.service_recovery_error)
        export.assert_not_called()
        for path in self.targets.values():
            self.assertFalse(path.exists())
        self.assert_no_backup_artifacts()

    def test_combined_primary_and_recovery_errors_are_preserved(self) -> None:
        preview, _ = self.write_preview()
        source = self.targets["transfer_history"]
        rows = json.loads(source.read_text(encoding="utf-8"))
        rows[0]["value"] = "zzzz"
        write_json(source, rows)
        completed = subprocess.CompletedProcess(["systemctl"], 0, stdout="", stderr="")
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=0), \
                mock.patch.object(purge, "service_is_active", side_effect=[True, False]), \
                mock.patch.object(purge.subprocess, "run", return_value=completed), \
                mock.patch.object(purge, "assert_no_concurrent_export"), \
                mock.patch.object(purge, "probe_api_retirement", return_value={"status": 400}), \
                mock.patch.object(purge, "run_export") as export:
            with self.assertRaises(RuntimeError) as caught:
                self.production_apply(preview)
        error = caught.exception
        self.assertIn("Source drift", str(error))
        self.assertIn("service recovery failed", str(error))
        self.assertIn("service is not active after restart", str(error))
        self.assertFalse(error.service_restart["healthVerified"])
        self.assertIn("service is not active after restart", error.service_recovery_error)
        export.assert_not_called()
        self.assertTrue(self.targets["transfer_history_cache"].is_file())
        self.assertTrue(self.targets["transfer_market_summary"].is_file())

    def test_partial_deletion_and_restart_failure_preserve_report(self) -> None:
        preview, _ = self.write_preview()
        real_unlink = Path.unlink

        def interrupted_unlink(path, *args, **kwargs):
            if path == self.targets["transfer_history_cache"]:
                raise OSError("simulated interruption between deletions")
            return real_unlink(path, *args, **kwargs)

        completed = subprocess.CompletedProcess(["systemctl"], 0, stdout="", stderr="")
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=0), \
                mock.patch.object(purge, "service_is_active", side_effect=[True, False]), \
                mock.patch.object(purge.subprocess, "run", return_value=completed), \
                mock.patch.object(purge, "assert_no_concurrent_export"), \
                mock.patch.object(purge, "probe_api_retirement", return_value={"status": 400}), \
                mock.patch.object(Path, "unlink", new=interrupted_unlink):
            with self.assertRaises(purge.PartialPurgeError) as caught:
                self.production_apply(preview)
        error = caught.exception
        self.assertIn("Partial deletion failure", str(error))
        self.assertIn("service recovery failed", str(error))
        report = error.report
        self.assertEqual(report["deleted"], ["transfer_history"])
        self.assertEqual(
            report["remaining"], ["transfer_history_cache", "transfer_market_summary"]
        )
        self.assertFalse(report["serviceRestart"]["healthVerified"])
        self.assertIn("service is not active after restart", report["serviceRecoveryError"])
        self.assertFalse(report["backupCreated"])
        self.assertFalse(report["archiveCreated"])
        self.assert_no_backup_artifacts()

    def test_post_export_missing_manifest_fails(self) -> None:
        self.write_export_script(f"rm -f {shlex.quote(str(self.public_manifest))}\n")
        preview, manifest_path = self.write_preview()
        code, stdout, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        self.assertIn("Post-export manifest missing", stderr)
        self.assertIn("recovery is incomplete", stderr)
        self.assertNotIn('"ok": true', stdout + stderr)
        for path in self.targets.values():
            self.assertFalse(path.exists())
        self.assert_no_backup_artifacts()

    def test_post_export_missing_analytics_fails(self) -> None:
        self.write_export_script(f"rm -f {shlex.quote(str(self.analytics_path))}\n")
        preview, manifest_path = self.write_preview()
        code, stdout, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertNotEqual(code, 0)
        self.assertIn("Post-export analytics missing", stderr)
        self.assertIn("recovery is incomplete", stderr)
        self.assertNotIn('"ok": true', stdout + stderr)
        for path in self.targets.values():
            self.assertFalse(path.exists())
        self.assert_no_backup_artifacts()

    def test_export_wrapper_without_transfer_summary_succeeds(self) -> None:
        self.write_export_script("true\n")
        preview, manifest_path = self.write_preview()
        code, stdout, stderr = self.run_cli(self.apply_args(preview, manifest_path))
        self.assertEqual(code, 0, stderr)
        result = decode_json_objects(stdout)[-1]
        self.assertTrue(result["ok"])
        self.assertFalse(self.targets["transfer_market_summary"].exists())
        self.assertTrue(self.public_manifest.is_file())
        self.assertTrue(self.analytics_path.is_file())
        self.assert_no_backup_artifacts()

    def test_apply_success_on_rerooted_tree_with_api_base_probe(self) -> None:
        preview, manifest_path = self.write_preview()
        api_base = "http://127.0.0.1:5000"
        error = urllib.error.HTTPError(
            f"{api_base}/api/transfer_history", 400, "retired", None, None
        )
        with mock.patch.dict(os.environ, {"SLF_API_TOKEN": "synthetic-token"}), \
                mock.patch.object(urllib.request, "urlopen", side_effect=error) as urlopen:
            code, stdout, stderr = self.run_cli(
                self.apply_args(preview, manifest_path, api_base=api_base)
            )
        self.assertEqual(code, 0, stderr)
        result = decode_json_objects(stdout)[-1]
        self.assertTrue(result["ok"])
        self.assertEqual(result["deletedTargets"], list(purge.TARGET_KEYS))
        self.assertEqual(len(result["deletedTargets"]), 3)
        for path in self.targets.values():
            self.assertFalse(path.exists())
            self.assertFalse(path.is_symlink())
        urlopen.assert_called_once()
        self.assert_no_backup_artifacts()

    def test_cli_single_source_override_refuses_mixed_canonical_set(self) -> None:
        decoy = self.root / "decoy-source.json"
        write_json(decoy, [{"eventKey": "decoy"}])
        before = tree_state(self.root)
        code, _, stderr = self.run_cli(["--source-path", str(decoy)])
        self.assertNotEqual(code, 0)
        self.assertIn("mixed canonical override", stderr)
        self.assertEqual(tree_state(self.root), before)

    def test_cli_single_cache_or_summary_override_refuses_mixed_canonical_set(self) -> None:
        for flag in ("--cache-path", "--summary-path"):
            with self.subTest(flag=flag):
                decoy = self.root / f"decoy-{flag[2:]}.json"
                write_json(decoy, [{"eventKey": "decoy"}])
                before = tree_state(self.root)
                code, _, stderr = self.run_cli([flag, str(decoy)])
                self.assertNotEqual(code, 0)
                self.assertIn("mixed canonical override", stderr)
                self.assertEqual(tree_state(self.root), before)

    def test_cli_root_plus_one_explicit_canonical_override_refuses_mixed(self) -> None:
        canonical_by_flag = {
            "--source-path": purge.SOURCE_PATH,
            "--cache-path": purge.CACHE_PATH,
            "--summary-path": purge.SUMMARY_PATH,
        }
        for flag, canonical in canonical_by_flag.items():
            with self.subTest(flag=flag):
                before = tree_state(self.root)
                code, _, stderr = self.run_cli([
                    "--root", str(self.root), flag, str(canonical),
                ])
                self.assertNotEqual(code, 0)
                self.assertIn("mixed canonical override", stderr)
                self.assertEqual(tree_state(self.root), before)

    def test_cli_root_slash_preview_and_apply_keep_production_gates(self) -> None:
        preview, manifest_path = self.write_preview()
        before = self.target_bytes()
        with self.production_mode():
            report = self.preview_via_main(["--root", "/"])
            self.assertFalse(report["testOverride"])
            cases = [
                ("root gate", 1000, ["--expected-deployed-commit", self.deployed_commit], "must run as root"),
                ("mandatory commit gate", 0, [], "mandatory"),
            ]
            for label, euid, extra, message in cases:
                with self.subTest(label=label):
                    args = [
                        "--root", "/", "--apply", "--ack-permanent-deletion",
                        "--preview-manifest", str(manifest_path),
                        "--confirm-manifest-digest", preview["manifestDigest"],
                        *extra,
                    ]
                    with mock.patch.object(purge.os, "geteuid", return_value=euid), \
                            mock.patch.object(purge, "_Lock") as lock, \
                            mock.patch.object(
                                Path, "unlink", side_effect=AssertionError("deletion attempted")
                            ) as unlink:
                        with contextlib.redirect_stdout(io.StringIO()):
                            with self.assertRaisesRegex(RuntimeError, message):
                                purge.main(args)
                    lock.assert_not_called()
                    unlink.assert_not_called()
                    self.assertEqual(self.target_bytes(), before)

    def test_cli_all_explicit_canonical_targets_are_not_test_override(self) -> None:
        with self.production_mode():
            report = self.preview_via_main([
                "--source-path", str(self.targets["transfer_history"]),
                "--cache-path", str(self.targets["transfer_history_cache"]),
                "--summary-path", str(self.targets["transfer_market_summary"]),
            ])
        self.assertFalse(report["testOverride"])

    def test_cli_single_explicit_canonical_source_is_not_test_override(self) -> None:
        with self.production_mode():
            report = self.preview_via_main([
                "--source-path", str(self.targets["transfer_history"]),
            ])
        self.assertFalse(report["testOverride"])

    def test_direct_test_override_rejects_any_single_canonical_target(self) -> None:
        with self.production_mode():
            for canonical_key in purge.TARGET_KEYS:
                with self.subTest(canonical_key=canonical_key):
                    targets = {
                        key: self.root / "noncanonical" / key / "target.json"
                        for key in purge.TARGET_KEYS
                    }
                    targets[canonical_key] = self.targets[canonical_key]
                    for key, path in targets.items():
                        payload = (
                            [{"eventKey": key}]
                            if key in ("transfer_history", "transfer_history_cache")
                            else {"schema": "transfer_market_summary_v1"}
                        )
                        write_json(path, payload)
                    preview = purge.build_preview(targets, deployed_markers=self.markers)
                    before = {key: path.read_bytes() for key, path in targets.items()}
                    with mock.patch.object(purge, "_Lock") as lock, \
                            mock.patch.object(
                                Path, "unlink", side_effect=AssertionError("deletion attempted")
                            ) as unlink:
                        with self.assertRaisesRegex(RuntimeError, "mixed canonical override"):
                            purge.apply_purge(
                                targets,
                                frozen_manifest=preview["manifest"],
                                confirmation=preview["manifestDigest"],
                                service=purge.SERVICE,
                                export_command=self.export_command,
                                deployed_markers=self.markers,
                                lock_file=self.lock_file,
                                test_override=True,
                            )
                    lock.assert_not_called()
                    unlink.assert_not_called()
                    self.assertEqual(
                        {key: path.read_bytes() for key, path in targets.items()}, before
                    )

    def test_direct_test_override_rejects_all_canonical_targets(self) -> None:
        preview, _ = self.write_preview()
        before = self.target_bytes()
        with self.production_mode(), \
                mock.patch.object(purge, "_Lock") as lock, \
                mock.patch.object(
                    Path, "unlink", side_effect=AssertionError("deletion attempted")
                ) as unlink:
            with self.assertRaisesRegex(RuntimeError, "mixed canonical override"):
                self.apply_direct(preview, test_override=True)
        lock.assert_not_called()
        unlink.assert_not_called()
        self.assertEqual(self.target_bytes(), before)

    def test_production_apply_accepts_padded_uppercase_expected_commit(self) -> None:
        preview, _ = self.write_preview()
        padded = f"  {self.deployed_commit.upper()}  "
        with self.production_mode(), \
                mock.patch.object(purge.os, "geteuid", return_value=0), \
                mock.patch.object(purge, "service_is_active", return_value=False), \
                mock.patch.object(purge, "assert_no_concurrent_export"), \
                mock.patch.object(
                    purge, "probe_api_retirement", return_value={"status": 400}
                ) as probe, \
                mock.patch.object(purge, "run_export", return_value=""):
            result = self.production_apply(preview, expected_deployed_commit=padded)
        self.assertTrue(result["ok"])
        probe.assert_called_once()
        for path in self.targets.values():
            self.assertFalse(path.exists())
        self.assert_no_backup_artifacts()

    def test_canonical_equivalent_dotdot_path_is_not_test_override(self) -> None:
        canonical = self.targets["transfer_history"]
        slf_dir = canonical.parents[2]
        equivalent = (
            slf_dir / ".." / slf_dir.name / "slf-server" / "data" / canonical.name
        )
        self.assertEqual(equivalent.resolve(), canonical.resolve())
        with self.production_mode():
            report = self.preview_via_main(["--source-path", str(equivalent)])
        self.assertFalse(report["testOverride"])

    def test_assert_no_concurrent_export_recognizes_deploy_processes(self) -> None:
        proc = self.root / "fake-proc"
        entry = proc / "999999999"
        entry.mkdir(parents=True)
        cmdline = entry / "cmdline"
        real_path = Path

        def fake_path(value):
            return proc if str(value) == "/proc" else real_path(value)

        for needle in purge.CONCURRENT_PROCESS_SUBSTRINGS:
            with self.subTest(needle=needle):
                cmdline.write_bytes(b"python " + needle.encode("utf-8") + b"\x00")
                with mock.patch.object(purge, "Path", new=fake_path):
                    with self.assertRaisesRegex(RuntimeError, "Concurrent export/deploy"):
                        purge.assert_no_concurrent_export()


if __name__ == "__main__":
    unittest.main()
