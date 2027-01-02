#!/usr/bin/env python3
"""Offline tests for slf_ai_export wiki integrity/loss/prune guards (#518).

The dave56 supplement layer is retired: wiki_docs now comes only from the
live API (or its cache), and a partial/truncated/lossy payload must fail
closed before any cache write or export output is touched. All tests run
offline in temp directories with mocked fetches.
"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import slf_ai_export

MANDATORY_IDS = ["238", "241", "243", "244", "245", "246", "249", "252", "254", "255", "258"]


def make_doc(post_id, text_len=2100):
    return {
        "postId": post_id,
        "title": f"Doc {post_id}",
        "markdown": ("x" * text_len),
    }


def valid_wiki_docs(extra_ids=()):
    docs = [make_doc(pid) for pid in MANDATORY_IDS]
    docs.extend(make_doc(pid) for pid in extra_ids)
    return docs


def partial_wiki_docs(count=5):
    return [make_doc(pid) for pid in MANDATORY_IDS[:count]]


def write_json_file(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")


def file_snapshot(root):
    """Return every file below root as bytes, or None when root is absent."""
    root = Path(root)
    if not root.exists():
        return None
    return {
        str(path.relative_to(root)): path.read_bytes()
        for path in root.rglob("*") if path.is_file()
    }


def run_main(argv):
    stderr = io.StringIO()
    with contextlib.redirect_stderr(stderr):
        rc = slf_ai_export.main(argv)
    return rc, stderr.getvalue()


class GetDocTextTests(unittest.TestCase):
    def test_get_doc_text_recognizes_article_text(self):
        doc = {"postId": 238, "articleText": "full article body"}
        self.assertEqual(slf_ai_export.get_doc_text(doc), "full article body")
        # Explicit ordering guard: markdown still wins when both keys exist.
        self.assertEqual(slf_ai_export.get_doc_text({"markdown": "md body", "articleText": "at body"}), "md body")


class ValidateWikiDocsTests(unittest.TestCase):
    def test_accepts_valid_fixture(self):
        ok, errors = slf_ai_export.validate_wiki_docs(valid_wiki_docs(extra_ids=["999"]))
        self.assertTrue(ok, errors)
        self.assertEqual(errors, [])

    def test_rejects_partial_five_doc_set(self):
        ok, errors = slf_ai_export.validate_wiki_docs(partial_wiki_docs(5))
        self.assertFalse(ok)
        self.assertTrue(any("missing" in e for e in errors), errors)

    def test_rejects_missing_mandatory_id(self):
        docs = [d for d in valid_wiki_docs() if str(d["postId"]) != "258"]
        ok, errors = slf_ai_export.validate_wiki_docs(docs)
        self.assertFalse(ok)
        self.assertTrue(any("258" in e for e in errors), errors)

    def test_rejects_short_mandatory_text(self):
        docs = valid_wiki_docs()
        docs[0] = make_doc(docs[0]["postId"], text_len=100)
        ok, errors = slf_ai_export.validate_wiki_docs(docs)
        self.assertFalse(ok)
        self.assertTrue(any("too short" in e for e in errors), errors)

    def test_rejects_duplicate_post_id(self):
        docs = valid_wiki_docs()
        docs.append(make_doc("238"))
        ok, errors = slf_ai_export.validate_wiki_docs(docs)
        self.assertFalse(ok)
        self.assertTrue(any("duplicated" in e for e in errors), errors)

    def test_rejects_non_dict_raw_payload(self):
        for payload in (
            {"items": valid_wiki_docs()},
            "not-a-list",
            None,
            valid_wiki_docs() + ["nope"],
            [42] + valid_wiki_docs(),
        ):
            with self.subTest(payload=type(payload).__name__):
                ok, errors = slf_ai_export.validate_wiki_docs(payload)
                self.assertFalse(ok)
                self.assertTrue(errors)

    def test_rejects_empty_and_blank_and_missing_id(self):
        ok, _ = slf_ai_export.validate_wiki_docs([])
        self.assertFalse(ok)
        docs = valid_wiki_docs()
        docs[0] = {"postId": "238", "title": "t", "markdown": "   "}
        ok, errors = slf_ai_export.validate_wiki_docs(docs)
        self.assertFalse(ok)
        self.assertTrue(any("blank" in e for e in errors), errors)
        docs = valid_wiki_docs()
        docs[0] = {"title": "t", "markdown": "x" * 2100}
        ok, errors = slf_ai_export.validate_wiki_docs(docs)
        self.assertFalse(ok)
        self.assertTrue(any("missing postId" in e for e in errors), errors)


class WikiGateMainTests(unittest.TestCase):
    """End-to-end main() gate behaviour with mocked raw fetches (offline)."""

    def api_args(self, tmp, extra=()):
        return [
            "--api-token", "synthetic-token", "--collections", "wiki_docs",
            "--out", str(Path(tmp) / "out"), "--cache-dir", str(Path(tmp) / "cache"),
            *extra,
        ]

    def test_gate_failure_does_not_write_cache(self):
        with tempfile.TemporaryDirectory() as tmp:
            def fake_raw(*args, **kwargs):
                return partial_wiki_docs(5)

            with mock.patch.object(slf_ai_export, "fetch_collection_raw", fake_raw):
                rc, stderr = run_main(self.api_args(tmp))
            self.assertNotEqual(rc, 0)
            self.assertIn("ERROR: wiki_docs failed integrity gate:", stderr)
            self.assertFalse((Path(tmp) / "cache" / "wiki_docs.json").exists())
            self.assertFalse((Path(tmp) / "out" / "wiki" / "index.json").exists())
            self.assertFalse((Path(tmp) / "out" / "data" / "analytics_summary.json").exists())

    def test_gate_failure_does_not_overwrite_existing_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            index_path = out / "wiki" / "index.json"
            write_json_file(index_path, {"schema": "wiki_index_v1", "documents": [{"postId": "238"}]})
            sentinel = index_path.read_text(encoding="utf-8")
            data_path = out / "data" / "analytics_summary.json"
            write_json_file(data_path, {"sentinel": True})
            data_sentinel = data_path.read_text(encoding="utf-8")

            def fake_raw(*args, **kwargs):
                return partial_wiki_docs(5)

            with mock.patch.object(slf_ai_export, "fetch_collection_raw", fake_raw):
                rc, stderr = run_main(self.api_args(tmp))
            self.assertNotEqual(rc, 0)
            self.assertIn("integrity gate", stderr)
            self.assertEqual(index_path.read_text(encoding="utf-8"), sentinel)
            self.assertEqual(data_path.read_text(encoding="utf-8"), data_sentinel)

    def test_non_dict_raw_payload_fails_gate(self):
        with tempfile.TemporaryDirectory() as tmp:
            def fake_raw(*args, **kwargs):
                return valid_wiki_docs() + ["nope"]

            with mock.patch.object(slf_ai_export, "fetch_collection_raw", fake_raw):
                rc, stderr = run_main(self.api_args(tmp))
            self.assertNotEqual(rc, 0)
            self.assertIn("ERROR: wiki_docs failed integrity gate:", stderr)
            self.assertFalse((Path(tmp) / "cache" / "wiki_docs.json").exists())

    def test_cache_fallback_invalid_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            cache_dir = Path(tmp) / "cache"
            write_json_file(cache_dir / "wiki_docs.json", partial_wiki_docs(5))

            def boom(*args, **kwargs):
                raise slf_ai_export.ApiError("synthetic fetch failure")

            with mock.patch.object(slf_ai_export, "fetch_collection_raw", boom):
                rc, stderr = run_main(self.api_args(tmp))
            self.assertNotEqual(rc, 0)
            self.assertIn("ERROR: wiki_docs failed integrity gate:", stderr)
            self.assertFalse((Path(tmp) / "out" / "wiki" / "index.json").exists())

    def test_skip_api_gate_rejects_partial_cache(self):
        with tempfile.TemporaryDirectory() as tmp:
            cache_dir = Path(tmp) / "cache"
            write_json_file(cache_dir / "wiki_docs.json", partial_wiki_docs(5))
            rc, stderr = run_main([
                "--skip-api", "--collections", "wiki_docs",
                "--out", str(Path(tmp) / "out"), "--cache-dir", str(cache_dir),
            ])
            self.assertNotEqual(rc, 0)
            self.assertIn("ERROR: wiki_docs failed integrity gate:", stderr)
            self.assertFalse((Path(tmp) / "out" / "wiki" / "index.json").exists())

    def test_skip_api_valid_cache_passes_and_prunes(self):
        with tempfile.TemporaryDirectory() as tmp:
            cache_dir = Path(tmp) / "cache"
            write_json_file(cache_dir / "wiki_docs.json", valid_wiki_docs())
            out = Path(tmp) / "out"
            stale = out / "wiki" / "docs" / "wiki_999_stale.md"
            stale.parent.mkdir(parents=True, exist_ok=True)
            stale.write_text("stale", encoding="utf-8")
            rc, stderr = run_main([
                "--skip-api", "--collections", "wiki_docs",
                "--out", str(out), "--cache-dir", str(cache_dir),
            ])
            self.assertEqual(rc, 0, stderr)
            self.assertFalse(stale.exists())
            index = json.loads((out / "wiki" / "index.json").read_text(encoding="utf-8"))
            self.assertEqual(len(index["documents"]), len(MANDATORY_IDS))

    def test_allow_incomplete_wiki_bypasses_gate_and_disables_prune(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            stale = out / "wiki" / "docs" / "wiki_999_stale.md"
            stale.parent.mkdir(parents=True, exist_ok=True)
            stale.write_text("stale", encoding="utf-8")

            def fake_raw(*args, **kwargs):
                return partial_wiki_docs(5)

            with mock.patch.object(slf_ai_export, "fetch_collection_raw", fake_raw):
                rc, stderr = run_main(self.api_args(tmp, extra=["--allow-incomplete-wiki"]))
            self.assertEqual(rc, 0, stderr)
            # No pruning on an explicit subset run.
            self.assertTrue(stale.exists())
            index = json.loads((out / "wiki" / "index.json").read_text(encoding="utf-8"))
            self.assertEqual(len(index["documents"]), 5)
            # Cache is written for the explicit subset run.
            self.assertTrue((Path(tmp) / "cache" / "wiki_docs.json").exists())

    def test_valid_api_fetch_writes_cache_and_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            def fake_raw(*args, **kwargs):
                return valid_wiki_docs()

            with mock.patch.object(slf_ai_export, "fetch_collection_raw", fake_raw):
                rc, stderr = run_main(self.api_args(tmp))
            self.assertEqual(rc, 0, stderr)
            self.assertTrue((Path(tmp) / "cache" / "wiki_docs.json").exists())
            index = json.loads((Path(tmp) / "out" / "wiki" / "index.json").read_text(encoding="utf-8"))
            self.assertEqual({str(d["postId"]) for d in index["documents"]}, set(MANDATORY_IDS))

    def test_wiki_docs_omitted_leaves_existing_wiki_outputs_untouched(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            index_path = out / "wiki" / "index.json"
            write_json_file(index_path, {"schema": "wiki_index_v1", "documents": [{"postId": "238"}]})
            sentinel = index_path.read_text(encoding="utf-8")
            old_doc = out / "wiki" / "docs" / "wiki_238_old.md"
            old_doc.parent.mkdir(parents=True, exist_ok=True)
            old_doc.write_text("old", encoding="utf-8")

            def fake_fetch(*args, **kwargs):
                return []

            with mock.patch.object(slf_ai_export, "fetch_collection", fake_fetch):
                rc, stderr = run_main([
                    "--api-token", "synthetic-token", "--collections", "tactics",
                    "--out", str(out), "--cache-dir", str(Path(tmp) / "cache"),
                ])
            self.assertEqual(rc, 0, stderr)
            self.assertEqual(index_path.read_text(encoding="utf-8"), sentinel)
            self.assertTrue(old_doc.exists())


class WikiLossGuardTests(unittest.TestCase):
    def write_prev_index(self, out, documents):
        write_json_file(Path(out) / "wiki" / "index.json",
                        {"schema": "wiki_index_v1", "documents": documents})

    def test_unauthorized_lost_id_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            prev = [{"postId": pid} for pid in MANDATORY_IDS] + [{"postId": "999"}]
            self.write_prev_index(out, prev)
            ok, errors = slf_ai_export.check_wiki_loss_guard(out, valid_wiki_docs())
            self.assertFalse(ok)
            self.assertTrue(any("999" in e for e in errors), errors)

    def test_lost_id_authorized_via_file_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            prev = [{"postId": pid} for pid in MANDATORY_IDS] + [{"postId": "28"}]
            self.write_prev_index(out, prev)
            auth_path = Path(tmp) / "wiki_id_removal_authorization.json"
            write_json_file(auth_path, {
                "schema": "slf_wiki_id_removal_authorization_v1",
                "removedIds": ["28"],
            })
            ok, errors = slf_ai_export.check_wiki_loss_guard(
                out, valid_wiki_docs(), authorization_path=auth_path)
            self.assertTrue(ok, errors)

    def test_lost_id_authorized_via_repo_file_passes(self):
        # Id 28 is in the shipped wiki_id_removal_authorization.json (#518).
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            prev = [{"postId": pid} for pid in MANDATORY_IDS] + [{"postId": "28"}]
            self.write_prev_index(out, prev)
            ok, errors = slf_ai_export.check_wiki_loss_guard(out, valid_wiki_docs())
            self.assertTrue(ok, errors)

    def test_allow_removal_flag_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            prev = [{"postId": pid} for pid in MANDATORY_IDS] + [{"postId": "999"}]
            self.write_prev_index(out, prev)
            ok, errors = slf_ai_export.check_wiki_loss_guard(
                out, valid_wiki_docs(), allow_removal=True)
            self.assertTrue(ok, errors)

    def test_unreadable_previous_index_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            index_path = out / "wiki" / "index.json"
            index_path.parent.mkdir(parents=True, exist_ok=True)
            index_path.write_text("{not json", encoding="utf-8")
            ok, errors = slf_ai_export.check_wiki_loss_guard(out, valid_wiki_docs())
            self.assertFalse(ok)
            self.assertTrue(errors)

    def test_previous_index_without_documents_list_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            # Payload missing the documents list entirely.
            write_json_file(out / "wiki" / "index.json", {"schema": "wiki_index_v1"})
            ok, errors = slf_ai_export.check_wiki_loss_guard(out, valid_wiki_docs())
            self.assertFalse(ok)

    def test_missing_previous_index_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            ok, errors = slf_ai_export.check_wiki_loss_guard(Path(tmp) / "out", valid_wiki_docs())
            self.assertTrue(ok, errors)

    def test_authorization_loader_missing_or_malformed_means_no_authorization(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(
                slf_ai_export.load_wiki_id_removal_authorization(Path(tmp) / "missing.json"), set())
            bad = Path(tmp) / "bad.json"
            bad.write_text("{not json", encoding="utf-8")
            self.assertEqual(slf_ai_export.load_wiki_id_removal_authorization(bad), set())
            wrong_schema = Path(tmp) / "wrong.json"
            write_json_file(wrong_schema, {"schema": "other_v9", "removedIds": ["28"]})
            self.assertEqual(slf_ai_export.load_wiki_id_removal_authorization(wrong_schema), set())

    def test_main_loss_guard_blocks_before_writing_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            prev = [{"postId": pid} for pid in MANDATORY_IDS] + [{"postId": "999"}]
            self.write_prev_index(out, prev)
            sentinel = (out / "wiki" / "index.json").read_text(encoding="utf-8")

            def fake_raw(*args, **kwargs):
                return valid_wiki_docs()

            with mock.patch.object(slf_ai_export, "fetch_collection_raw", fake_raw):
                rc, stderr = run_main([
                    "--api-token", "synthetic-token", "--collections", "wiki_docs",
                    "--out", str(out), "--cache-dir", str(Path(tmp) / "cache"),
                ])
            self.assertNotEqual(rc, 0)
            self.assertIn("ERROR", stderr)
            self.assertEqual((out / "wiki" / "index.json").read_text(encoding="utf-8"), sentinel)
            self.assertFalse((out / "data" / "analytics_summary.json").exists())


class BuildWikiExportPruneTests(unittest.TestCase):
    def test_prune_removes_stale_wiki_md_and_keeps_other_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            docs_dir = out / "wiki" / "docs"
            docs_dir.mkdir(parents=True)
            stale = docs_dir / "wiki_999_stale.md"
            stale.write_text("stale", encoding="utf-8")
            keep_txt = docs_dir / "keep.txt"
            keep_txt.write_text("keep", encoding="utf-8")
            keep_md = docs_dir / "notes.md"
            keep_md.write_text("keep", encoding="utf-8")
            keep_wiki_txt = docs_dir / "wiki_notes.txt"
            keep_wiki_txt.write_text("keep", encoding="utf-8")

            manifest = slf_ai_export.build_wiki_export(valid_wiki_docs(), out, prune=True)
            self.assertEqual(manifest["documentCount"], len(MANDATORY_IDS))
            self.assertFalse(stale.exists())
            self.assertTrue(keep_txt.exists())
            self.assertTrue(keep_md.exists())
            self.assertTrue(keep_wiki_txt.exists())

    def test_no_prune_by_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            docs_dir = out / "wiki" / "docs"
            docs_dir.mkdir(parents=True)
            stale = docs_dir / "wiki_999_stale.md"
            stale.write_text("stale", encoding="utf-8")
            slf_ai_export.build_wiki_export(valid_wiki_docs(), out)
            self.assertTrue(stale.exists())


class ApiBaseValidationTests(unittest.TestCase):
    """The effective API base is validated before any fetch or cache fallback.

    Runs fully offline: fetch_collection / requests.get are patched, no
    external network is touched.
    """

    def test_default_api_base_is_loopback(self):
        captured = {}

        def fake_fetch(api_base, token, collection, timeout=60):
            captured["api_base"] = api_base
            return []

        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.object(slf_ai_export, "fetch_collection", fake_fetch):
                rc = slf_ai_export.main([
                    "--api-token", "synthetic-token", "--collections", "tactics",
                    "--out", tmp, "--cache-dir", tmp,
                ])
        self.assertEqual(rc, 0)
        self.assertEqual(captured["api_base"], "http://127.0.0.1:5000/api")

    def test_loopback_http_accepted(self):
        for base in ("http://127.0.0.1:5000/api", "http://localhost:5000/api", "http://[::1]:5000/api"):
            with self.subTest(base=base):
                self.assertEqual(slf_ai_export.validate_api_base(base), base)

    def test_https_remote_host_accepted(self):
        base = "https://api.example.com/slf"
        self.assertEqual(slf_ai_export.validate_api_base(base), base)

    def test_http_remote_rejected_before_any_network_call(self):
        def boom(*args, **kwargs):
            raise AssertionError("requests.get must not be called for a rejected base")

        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.object(slf_ai_export.requests, "get", boom):
                rc = slf_ai_export.main([
                    "--api-base", "http://api.example.com/slf",
                    "--api-token", "synthetic-token", "--collections", "tactics",
                    "--out", tmp, "--cache-dir", tmp,
                ])
        self.assertEqual(rc, 2)

    def test_misleading_hosts_rejected(self):
        for base in ("http://127.0.0.1.evil.com/api", "http://localhost@evil.com/api"):
            with self.subTest(base=base):
                with self.assertRaises(slf_ai_export.ApiError):
                    slf_ai_export.validate_api_base(base)

    def test_malformed_url_rejected(self):
        for base in ("not a url", "http://[::1", "ftp://127.0.0.1/api", "http://127.0.0.1:notaport/api"):
            with self.subTest(base=base):
                with self.assertRaises(slf_ai_export.ApiError):
                    slf_ai_export.validate_api_base(base)

    def test_error_never_echoes_userinfo(self):
        secret = "synthetic-secret-token"
        with self.assertRaises(slf_ai_export.ApiError) as ctx:
            slf_ai_export.validate_api_base(f"http://user:{secret}@127.0.0.1:5000/api")
        message = str(ctx.exception)
        self.assertNotIn(secret, message)
        self.assertNotIn("user", message)

    def test_skip_api_runs_without_base_validation(self):
        # A remote http base would be rejected on the fetch path; --skip-api
        # must not validate it at all.
        with tempfile.TemporaryDirectory() as tmp:
            rc = slf_ai_export.main([
                "--skip-api", "--api-base", "http://api.example.com/slf",
                "--collections", "tactics", "--out", tmp, "--cache-dir", tmp,
            ])
        self.assertEqual(rc, 0)


class TransferHistoryRetirementTests(unittest.TestCase):
    """Explicit retired-collection requests fail closed before any I/O."""

    retired_error = "ERROR: collection transfer_history is retired (#525); refusing to export"

    def test_default_collections_exclude_transfer_history(self):
        self.assertNotIn("transfer_history", slf_ai_export.DEFAULT_COLLECTIONS)

    def test_explicit_transfer_history_alone_is_ignored_before_fetch(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            cache = Path(tmp) / "cache"
            write_json_file(out / "manifest.json", {"sentinel": "keep-manifest"})
            write_json_file(out / "data" / "analytics_summary.json", {"sentinel": "keep-analytics"})
            out_before = file_snapshot(out)
            with mock.patch.object(slf_ai_export, "fetch_collection") as fetch, \
                    mock.patch.object(slf_ai_export, "normalize_api_payload") as normalize:
                rc, stderr = run_main([
                    "--api-token", "synthetic-token",
                    "--collections", "transfer_history",
                    "--out", str(out), "--cache-dir", str(cache),
                ])
            self.assertEqual(rc, 2)
            self.assertIn(self.retired_error, stderr)
            fetch.assert_not_called()
            normalize.assert_not_called()
            self.assertFalse(cache.exists(), "retired request must not create cache_dir")
            self.assertEqual(file_snapshot(out), out_before,
                             "existing output files must remain byte-identical")

    def test_explicit_transfer_history_combined_with_tactics_is_ignored(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            cache = Path(tmp) / "cache"
            write_json_file(out / "manifest.json", {"sentinel": "keep-manifest"})
            out_before = file_snapshot(out)
            with mock.patch.object(slf_ai_export, "fetch_collection") as fetch, \
                    mock.patch.object(slf_ai_export, "fetch_collection_raw") as fetch_raw:
                rc, stderr = run_main([
                    "--api-token", "synthetic-token",
                    "--collections", "transfer_history,tactics",
                    "--out", str(out), "--cache-dir", str(cache),
                ])
            self.assertEqual(rc, 2)
            self.assertIn(self.retired_error, stderr)
            fetch.assert_not_called()
            fetch_raw.assert_not_called()  # tactics must not be fetched after refusal
            self.assertFalse(cache.exists(), "retired request must not create cache_dir")
            self.assertEqual(file_snapshot(out), out_before,
                             "combined request must not export tactics or alter outputs")

    def test_skip_api_does_not_read_stale_transfer_history_cache(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            cache = Path(tmp) / "cache"
            sentinel = "STALE_TRANSFER_SENTINEL"
            write_json_file(cache / "transfer_history.json", [
                {"eventKey": sentinel, "transfer": {"price": 123}},
            ])
            write_json_file(cache / "tactics.json", [{"gameId": "g1"}])
            write_json_file(out / "manifest.json", {"sentinel": "keep-manifest"})
            cache_before = file_snapshot(cache)
            out_before = file_snapshot(out)

            def unexpected_read(path, *args, **kwargs):
                raise AssertionError(f"retired request read a file before refusal: {path}")

            with mock.patch.object(slf_ai_export, "fetch_collection") as fetch, \
                    mock.patch.object(
                        slf_ai_export,
                        "normalize_api_payload",
                        wraps=slf_ai_export.normalize_api_payload,
                    ) as normalize, \
                    mock.patch.object(Path, "read_text", new=unexpected_read):
                rc, stderr = run_main([
                    "--skip-api", "--collections", "transfer_history,tactics",
                    "--out", str(out), "--cache-dir", str(cache),
                ])
            self.assertEqual(rc, 2)
            self.assertIn(self.retired_error, stderr)
            self.assertNotIn(sentinel, stderr)
            fetch.assert_not_called()
            normalize.assert_not_called()  # stale cache must never be normalized
            self.assertEqual(file_snapshot(cache), cache_before,
                             "pre-existing cache files must remain byte-identical")
            self.assertEqual(file_snapshot(out), out_before,
                             "skip-api refusal must not alter existing outputs")


if __name__ == "__main__":
    unittest.main()
