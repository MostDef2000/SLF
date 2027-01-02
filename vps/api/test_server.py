import importlib.util
import json
import os
import pathlib
import tempfile
import threading
import time
import unittest
from unittest import mock


class ServerTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.TemporaryDirectory()
        os.environ["SLF_API_TOKEN"] = "test-token"
        os.environ["SLF_DATA_DIR"] = cls.temp_dir.name
        os.environ["SLF_FORUM_FAQ_DIR"] = os.path.join(cls.temp_dir.name, "forum")
        server_path = pathlib.Path(__file__).with_name("server.py")
        spec = importlib.util.spec_from_file_location("slf_api_server_test", server_path)
        cls.server = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.server)
        cls.client = cls.server.app.test_client()
        cls.auth = {"Authorization": "Bearer test-token"}

    @classmethod
    def tearDownClass(cls):
        cls.temp_dir.cleanup()

    def setUp(self):
        for path in pathlib.Path(self.temp_dir.name).glob("*.json"):
            path.unlink()

    def write_collection(self, name, value):
        with open(os.path.join(self.temp_dir.name, f"{name}.json"), "w", encoding="utf-8") as file_handle:
            json.dump(value, file_handle)

    def read_collection(self, name):
        with open(os.path.join(self.temp_dir.name, f"{name}.json"), "r", encoding="utf-8") as file_handle:
            return json.load(file_handle)

    def test_unauthorized_request_is_rejected(self):
        response = self.client.get("/api/match_snapshots_v2")
        self.assertEqual(response.status_code, 401)

    def test_transfer_history_get_and_index_are_retired(self):
        for suffix in ("", "?view=index"):
            with self.subTest(suffix=suffix):
                response = self.client.get(f"/api/transfer_history{suffix}", headers=self.auth)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.get_json(), {"error": "Invalid collection"})
        self.assertFalse(os.path.exists(os.path.join(self.temp_dir.name, "transfer_history.json")))

    def test_transfer_history_append_and_replace_do_not_create_file(self):
        cases = (
            ("append", [{"eventKey": "retired-1", "gameId": "g1"}]),
            ("replace", [{"eventKey": "retired-2", "gameId": "g2"}]),
        )
        for mode, payload in cases:
            with self.subTest(mode=mode):
                response = self.client.post(
                    f"/api/transfer_history?mode={mode}", json=payload, headers=self.auth
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.get_json(), {"error": "Invalid collection"})
                self.assertFalse(
                    os.path.exists(os.path.join(self.temp_dir.name, "transfer_history.json"))
                )

    def test_transfer_history_unauthenticated_request_is_still_401(self):
        get_response = self.client.get("/api/transfer_history")
        post_response = self.client.post(
            "/api/transfer_history?mode=append", json=[{"eventKey": "retired"}]
        )
        self.assertEqual(get_response.status_code, 401)
        self.assertEqual(post_response.status_code, 401)
        self.assertFalse(os.path.exists(os.path.join(self.temp_dir.name, "transfer_history.json")))

    def test_analysis_omits_retired_transfer_history(self):
        self.write_collection("transfer_history", [{"eventKey": "stale"}])
        self.write_collection("match_snapshots_v2", [{"snapshotKey": "s1", "gameId": "g1"}])
        response = self.client.get("/api/analysis", headers=self.auth)
        self.assertEqual(response.status_code, 200)
        collections = response.get_json()["collections"]
        self.assertNotIn("transfer_history", collections)
        self.assertIn("match_snapshots_v2", collections)

    def test_tactical_append_and_health_remain_available(self):
        payload = {"snapshotKey": "snapshot-retirement", "gameId": "g-retirement", "ts": 1}
        appended = self.client.post(
            "/api/match_snapshots_v2?mode=append", json=payload, headers=self.auth
        )
        self.assertEqual(appended.status_code, 200)
        self.assertEqual(appended.get_json()["added"], 1)
        fetched = self.client.get("/api/match_snapshots_v2", headers=self.auth)
        self.assertEqual(fetched.status_code, 200)
        self.assertEqual(fetched.get_json(), [payload])
        analysis = self.client.get("/api/analysis", headers=self.auth)
        health = analysis.get_json()["collections"]["match_snapshots_v2"]
        self.assertTrue(health["exists"])
        self.assertTrue(health["valid"])
        self.assertEqual(health["count"], 1)

    def test_scanner_temp_collections_get_append_and_clear_remain_available(self):
        for collection in (
            "transfer_candidate_scan_index_tmp",
            "transfer_candidate_scan_enriched_tmp",
        ):
            with self.subTest(collection=collection):
                payload = [{"eventKey": f"{collection}-1", "gameId": "g1"}]
                appended = self.client.post(
                    f"/api/{collection}?mode=append", json=payload, headers=self.auth
                )
                self.assertEqual(appended.status_code, 200)
                fetched = self.client.get(f"/api/{collection}", headers=self.auth)
                self.assertEqual(fetched.status_code, 200)
                self.assertEqual(fetched.get_json(), payload)
                cleared = self.client.post(f"/api/{collection}", json=[], headers=self.auth)
                self.assertEqual(cleared.status_code, 200)
                self.assertEqual(cleared.get_json()["status"], "saved")
                self.assertEqual(self.client.get(f"/api/{collection}", headers=self.auth).get_json(), [])

    def test_tactical_append_is_idempotent(self):
        payload = {"snapshotKey": "snapshot-1", "gameId": "g1", "ts": 1}
        first = self.client.post("/api/match_snapshots_v2?mode=append", json=payload, headers=self.auth)
        second = self.client.post("/api/match_snapshots_v2?mode=append", json=payload, headers=self.auth)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.get_json()["added"], 1)
        self.assertEqual(second.get_json()["added"], 0)
        self.assertEqual(second.get_json()["skippedDuplicates"], 1)
        self.assertEqual(len(self.read_collection("match_snapshots_v2")), 1)

    def test_all_tactical_collections_reject_retried_logical_records(self):
        cases = {
            "match_snapshots_v2": {"snapshotKey": "snapshot-1", "gameId": "g1"},
            "match_results_v2": {"resultKey": "result-1", "gameId": "g1"},
            "preset_events_v2": {"eventKey": "event-1", "gameId": "g1"},
            "preset_effects_v2": {"effectKey": "effect-1", "gameId": "g1"}
        }
        for collection, payload in cases.items():
            with self.subTest(collection=collection):
                first = self.client.post(
                    f"/api/{collection}?mode=append",
                    json=payload,
                    headers=self.auth
                )
                second = self.client.post(
                    f"/api/{collection}?mode=append",
                    json={**payload, "ts": 999, "source": {"trigger": "retry"}},
                    headers=self.auth
                )
                self.assertEqual(first.status_code, 200)
                self.assertEqual(second.status_code, 200)
                self.assertEqual(first.get_json()["added"], 1)
                self.assertEqual(second.get_json()["added"], 0)
                self.assertEqual(second.get_json()["skippedDuplicates"], 1)
                self.assertEqual(len(self.read_collection(collection)), 1)

    def test_duplicate_inside_single_request_is_skipped(self):
        payload = [
            {"eventKey": "event-1", "gameId": "g1"},
            {"eventKey": "event-1", "gameId": "g1"}
        ]
        response = self.client.post("/api/preset_events_v2?mode=append", json=payload, headers=self.auth)
        body = response.get_json()
        self.assertEqual(body["received"], 2)
        self.assertEqual(body["added"], 1)
        self.assertEqual(body["skippedDuplicates"], 1)

    def test_missing_unique_key_is_rejected_before_persistence(self):
        response = self.client.post(
            "/api/preset_effects_v2?mode=append",
            json={"gameId": "legacy"},
            headers=self.auth
        )
        body = response.get_json()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(body["kind"], "missing_unique_key")
        self.assertEqual(body["missingUniqueKey"], 1)
        self.assertFalse(os.path.exists(os.path.join(self.temp_dir.name, "preset_effects_v2.json")))

    def test_mixed_append_with_missing_key_is_rejected_without_partial_write(self):
        payload = [
            {"effectKey": "effect-1", "gameId": "g1"},
            {"gameId": "g1"}
        ]
        response = self.client.post("/api/preset_effects_v2?mode=append", json=payload, headers=self.auth)
        body = response.get_json()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(body["kind"], "missing_unique_key")
        self.assertEqual(body["missingUniqueKey"], 1)
        self.assertFalse(os.path.exists(os.path.join(self.temp_dir.name, "preset_effects_v2.json")))

    def test_oversized_request_body_is_rejected(self):
        oversized = {"gameId": "g1", "blob": "x" * (1024 * 1024 + 1)}
        response = self.client.post("/api/tactics?mode=replace", json=oversized, headers=self.auth)
        body = response.get_json()
        self.assertEqual(response.status_code, 413)
        self.assertEqual(body["kind"], "payload_too_large")
        self.assertEqual(body["limitBytes"], 1024 * 1024)

    def test_cors_allows_explicit_origins_only(self):
        allowed = self.client.get(
            "/api/analysis",
            headers={**self.auth, "Origin": "https://slf.fm"}
        )
        self.assertEqual(allowed.headers.get("Access-Control-Allow-Origin"), "https://slf.fm")
        denied = self.client.get(
            "/api/analysis",
            headers={**self.auth, "Origin": "https://evil.example"}
        )
        self.assertIsNone(denied.headers.get("Access-Control-Allow-Origin"))

    def test_corrupt_collection_returns_controlled_error(self):
        with open(os.path.join(self.temp_dir.name, "preset_effects_v2.json"), "w", encoding="utf-8") as file_handle:
            file_handle.write("{invalid\n")
        response = self.client.get("/api/preset_effects_v2", headers=self.auth)
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.get_json()["kind"], "collection_corrupt")

    def test_failed_replace_preserves_previous_file(self):
        self.write_collection("match_results_v2", [{"resultKey": "old"}])
        with mock.patch.object(self.server.os, "replace", side_effect=OSError("simulated")):
            with self.assertRaises(OSError):
                self.server.save_collection("match_results_v2", [{"resultKey": "new"}])
        self.assertEqual(self.read_collection("match_results_v2"), [{"resultKey": "old"}])

    def test_concurrent_appends_preserve_all_unique_records(self):
        errors = []

        def append(index):
            try:
                with self.server.collection_lock("preset_effects_v2"):
                    existing = self.server.load_collection("preset_effects_v2", default=[])
                    accepted, _, _ = self.server.filter_append_duplicates(
                        "preset_effects_v2",
                        existing,
                        [{"effectKey": f"effect-{index}", "gameId": "g1"}]
                    )
                    existing.extend(accepted)
                    self.server.save_collection("preset_effects_v2", existing)
            except Exception as error:
                errors.append(error)

        threads = [threading.Thread(target=append, args=(index,)) for index in range(20)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(errors, [])
        self.assertEqual(len(self.read_collection("preset_effects_v2")), 20)

    def test_analysis_reports_duplicate_and_missing_keys(self):
        self.write_collection("preset_events_v2", [
            {"eventKey": "event-1", "gameId": "g1", "ts": 1},
            {"eventKey": "event-1", "gameId": "g1", "ts": 2},
            {"gameId": "g1", "ts": 3}
        ])
        response = self.client.get("/api/analysis", headers=self.auth)
        health = response.get_json()["collections"]["preset_events_v2"]
        self.assertEqual(health["duplicateKeys"], 1)
        self.assertEqual(health["missingUniqueKeys"], 1)
        self.assertEqual(health["oldestTimestamp"], 1)
        self.assertEqual(health["newestTimestamp"], 3)

    def test_analysis_reports_configured_advisor_model_without_api_key(self):
        # Build the sentinel at runtime so no literal secret-shaped value is
        # embedded in the test source.
        sentinel_key = "unit" + "-test-" + "advisor-key-441"
        with mock.patch.dict(
            os.environ,
            {"SLF_ADVISOR_MODEL": "vendor/test-model-441:free", "OPENROUTER_API_KEY": sentinel_key},
        ):
            response = self.client.get("/api/analysis", headers=self.auth)
        body = response.get_json()
        self.assertEqual(body["advisor"]["model"], "vendor/test-model-441:free")
        self.assertEqual(body["advisor"]["service"], "OpenRouter")
        self.assertNotIn(sentinel_key, response.get_data(as_text=True))

    def test_analysis_survives_advisor_config_failure(self):
        with mock.patch.object(self.server.advisor, "get_config", side_effect=RuntimeError("boom")):
            response = self.client.get("/api/analysis", headers=self.auth)
        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertIsNone(body["advisor"]["model"])
        self.assertEqual(body["advisor"]["service"], "OpenRouter")


class _ProbingCache(dict):
    """Cache dict that reports every visible state, as a reader sees it.

    A dict write is atomic, so each notification is exactly one publication:
    the test asserts every published (signature, index) pair is coherent.
    """

    def __init__(self, initial, on_publish):
        super().__init__(initial)
        self._on_publish = on_publish

    def __setitem__(self, key, value):
        super().__setitem__(key, value)
        # Report what a reader would see now, whatever shape the cache has:
        # a single "state" slot, or (regression guard) split keys.
        state = self.get("state")
        if state is None:
            state = (self.get("signature"), self.get("index"))
        if state is not None:
            self._on_publish(state)


class _MaterializeProbe:
    """Deterministic probe for advisor.materialize_evaluations calls.

    Replaces the module function so tests can observe background refresh
    passes without knowing the scheduler's internals.  `gates` maps a call
    index to (entered_event, release_event): the call signals entered, waits
    for release, then delegates to the real function.  `fail_calls` raises
    for the listed call indices.  Every call records its index argument and
    completion; active/max_active expose single-flight concurrency.
    """

    def __init__(self, real, gates=None, fail_calls=()):
        self.real = real
        self.gates = dict(gates or {})
        self.fail_calls = set(fail_calls)
        self.calls = []
        self.completed = []
        self.active = 0
        self.max_active = 0
        self._lock = threading.Lock()

    def __call__(self, data_dir, results_or_index, *args, **kwargs):
        with self._lock:
            call_index = len(self.calls)
            self.calls.append(results_or_index)
            self.active += 1
            self.max_active = max(self.max_active, self.active)
        try:
            gate = self.gates.get(call_index)
            if gate is not None:
                entered, release = gate
                entered.set()
                if not release.wait(timeout=10):
                    raise RuntimeError(f"materialize call {call_index} was never released")
            if call_index in self.fail_calls:
                raise RuntimeError("simulated materialize failure")
            return self.real(data_dir, results_or_index, *args, **kwargs)
        finally:
            with self._lock:
                self.active -= 1
                self.completed.append(call_index)

    def completed_indices(self):
        with self._lock:
            return list(self.completed)

    def wait_idle(self, quiet=0.2, timeout=10):
        """Wait until no call is active and no new call arrives for `quiet`."""
        deadline = time.monotonic() + timeout
        last_count = -1
        stable_since = None
        while time.monotonic() < deadline:
            with self._lock:
                active = self.active
                count = len(self.calls)
            if active == 0 and count == last_count:
                if stable_since is None:
                    stable_since = time.monotonic()
                elif time.monotonic() - stable_since >= quiet:
                    return
            else:
                last_count = count
                stable_since = None
            threading.Event().wait(0.01)
        raise AssertionError("materialize probe did not become idle")


class EvaluationHookTestCase(unittest.TestCase):
    """Ф2c (#441): server-side evaluation triggers and the results index cache.

    Covers the append hook (primary trigger), the cache contract (winners
    only, stat-guarded reuse) and the lock order under concurrency.
    """

    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.TemporaryDirectory()
        os.environ["SLF_API_TOKEN"] = "test-token"
        os.environ["SLF_DATA_DIR"] = cls.temp_dir.name
        os.environ["SLF_FORUM_FAQ_DIR"] = os.path.join(cls.temp_dir.name, "forum")
        server_path = pathlib.Path(__file__).with_name("server.py")
        spec = importlib.util.spec_from_file_location("slf_api_server_evaluation_test", server_path)
        cls.server = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.server)
        cls.advisor = cls.server.advisor
        cls.client = cls.server.app.test_client()
        cls.auth = {"Authorization": "Bearer test-token"}

    @classmethod
    def tearDownClass(cls):
        cls.temp_dir.cleanup()

    def setUp(self):
        for path in pathlib.Path(self.temp_dir.name).glob("*.json"):
            path.unlink()
        cache = getattr(self.server, "_RESULTS_INDEX_CACHE", None)
        if isinstance(cache, dict):
            cache["state"] = (None, {})

    def write_collection(self, name, value):
        with open(os.path.join(self.temp_dir.name, f"{name}.json"), "w", encoding="utf-8") as file_handle:
            json.dump(value, file_handle)

    def read_collection(self, name):
        with open(os.path.join(self.temp_dir.name, f"{name}.json"), "r", encoding="utf-8") as file_handle:
            return json.load(file_handle)

    def finished_result(self, result_key, score, game_id="g-123", parsed_at=2000):
        return {
            "recordType": "match_result",
            "resultType": "finished_match",
            "schemaVersion": 2,
            "resultKey": result_key,
            "gameId": game_id,
            "status": "finished",
            "score": score,
            "parsedAt": parsed_at,
        }

    def advice_record(self, advice_id="a", game_id="g-123"):
        return {
            "id": advice_id,
            "ts": 1,
            "gameId": game_id[:40],
            "evaluationGameId": game_id,
            "scoreAtAdvice": {"home": 0, "away": 0},
            "outcome": "ok",
        }

    def post_append(self, payload, collection="match_results_v2"):
        return self.client.post(f"/api/{collection}?mode=append", json=payload, headers=self.auth)

    def read_log(self):
        return {record["id"]: record for record in self.read_collection("advisor_log_v1")}

    def wait_until(self, predicate, timeout=10, message="condition"):
        deadline = time.monotonic() + timeout
        while True:
            if predicate():
                return
            if time.monotonic() >= deadline:
                self.fail(f"timed out waiting for {message}")
            threading.Event().wait(0.01)

    def settle(self, seconds=0.2):
        threading.Event().wait(seconds)

    def wait_for_evaluation(self, advice_id="a", timeout=10):
        self.wait_until(
            lambda: "evaluation" in self.read_log().get(advice_id, {}),
            timeout=timeout,
            message=f"evaluation on advice record {advice_id}",
        )

    def start_post_append(self, payload, collection="match_results_v2"):
        """POST an append on its own test client in a daemon thread."""
        result = {}
        client = self.server.app.test_client()

        def run():
            try:
                result["response"] = client.post(
                    f"/api/{collection}?mode=append", json=payload, headers=self.auth)
            except Exception as error:  # surfaced by the test, never swallowed
                result["error"] = error

        thread = threading.Thread(target=run, daemon=True)
        thread.start()
        return thread, result

    def advisor_body(self):
        return {
            "gameId": "g-123",
            "minute": 30,
            "bucket": "16-30",
            "score": {"home": 0, "away": 0},
            "ruleDecision": {"preset": "Emery_BalancedBase_v11"},
            "presetCatalog": [
                {"id": "Emery_BalancedBase_v11", "label": "Emery Balanced Base"},
            ],
        }

    def advisor_answer(self):
        return json.dumps({
            "preset": "Emery_BalancedBase_v11",
            "confidence": "medium",
            "reason": "Счёт 0:0, держим баланс.",
        }, ensure_ascii=False)

    def result_keys(self, results_or_index):
        if isinstance(results_or_index, dict):
            rows = results_or_index.values()
        elif isinstance(results_or_index, list):
            rows = results_or_index
        else:
            return set()
        return {row.get("resultKey") for row in rows if isinstance(row, dict)}

    def tearDown(self):
        # Let any background refresh worker finish before the next test
        # removes its temp files or restores mocks.
        self.settle(0.2)

    # -- append hook (primary trigger) ---------------------------------------

    def test_append_hook_evaluates_matching_advice_record(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        response = self.post_append(self.finished_result("rk-1", {"home": 2, "away": 1}))
        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["added"], 1)
        self.wait_for_evaluation("a")
        log = self.read_log()
        self.assertEqual(log["a"]["evaluation"]["finalScore"], {"home": 2, "away": 1})
        self.assertEqual(log["a"]["evaluation"]["scoreDelta"], {"home": 2, "away": 1})

    def test_duplicate_only_append_repairs_evaluation_without_counter_change(self):
        self.write_collection("match_results_v2", [self.finished_result("rk-1", {"home": 2, "away": 1})])
        self.write_collection("advisor_log_v1", [self.advice_record()])
        response = self.post_append(
            self.finished_result("rk-1", {"home": 2, "away": 1}, parsed_at=9000))
        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["received"], 1)
        self.assertEqual(body["added"], 0)
        self.assertEqual(body["skippedDuplicates"], 1)
        self.assertEqual(body["count"], 1)
        self.wait_for_evaluation("a")
        self.assertEqual(self.read_log()["a"]["evaluation"]["finalScore"], {"home": 2, "away": 1})

    def test_failed_evaluation_never_erases_accepted_results(self):
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real, fail_calls={0})
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            with self.assertLogs(self.server.app.logger, level="WARNING") as cm:
                response = self.post_append(self.finished_result("rk-1", {"home": 2, "away": 1}))
                # Keep the log capture open until the background pass has
                # actually failed and logged its warning.
                self.wait_until(lambda: len(cm.output) >= 1, message="refresh failure warning")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["added"], 1)
        stored = self.read_collection("match_results_v2")
        self.assertEqual(len(stored), 1)
        self.assertEqual(stored[0]["score"], {"home": 2, "away": 1})

    # -- identity isolation --------------------------------------------------

    def test_result_for_another_game_never_evaluates_advice(self):
        self.write_collection("advisor_log_v1", [self.advice_record(game_id="g-other")])
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real)
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            self.post_append(self.finished_result("rk-1", {"home": 2, "away": 1}, game_id="g-123"))
            self.wait_until(lambda: len(probe.completed) >= 1, message="first refresh pass")
            self.assertNotIn("evaluation", self.read_log()["a"])
            # Positive control: the same advice record is evaluated once its
            # own game's result lands.
            self.post_append(self.finished_result("rk-2", {"home": 0, "away": 0}, game_id="g-other"))
            self.wait_for_evaluation("a")
        self.assertEqual(self.read_log()["a"]["evaluation"]["finalScore"], {"home": 0, "away": 0})

    def test_ids_sharing_the_truncated_prefix_stay_isolated(self):
        prefix = "g" * 40
        self.write_collection("advisor_log_v1", [
            self.advice_record("alpha", prefix + "-alpha"),
            self.advice_record("beta", prefix + "-beta"),
        ])
        self.post_append(self.finished_result("rk-beta", {"home": 1, "away": 0}, prefix + "-beta"))
        self.wait_for_evaluation("beta")
        log = self.read_log()
        self.assertNotIn("evaluation", log["alpha"])
        self.assertEqual(log["beta"]["evaluation"]["finalScore"], {"home": 1, "away": 0})
        self.post_append(self.finished_result("rk-alpha", {"home": 3, "away": 2}, prefix + "-alpha"))
        self.wait_for_evaluation("alpha")
        log = self.read_log()
        self.assertEqual(log["alpha"]["evaluation"]["finalScore"], {"home": 3, "away": 2})
        self.assertEqual(log["beta"]["evaluation"]["finalScore"], {"home": 1, "away": 0})

    def test_missing_blank_or_non_string_ids_never_join(self):
        rows = [
            self.finished_result("rk-1", {"home": 1, "away": 0}, game_id="  "),
            self.finished_result("rk-2", {"home": 1, "away": 0}, game_id=123),
            {key: value for key, value in
             self.finished_result("rk-3", {"home": 1, "away": 0}).items() if key != "gameId"},
            self.finished_result("rk-4", {"home": 2, "away": 0}, game_id="g-123"),
        ]
        self.write_collection("match_results_v2", rows)
        index = self.server.read_results_index()
        self.assertEqual(list(index), ["g-123"])
        self.write_collection("advisor_log_v1", [
            {"id": "none", "outcome": "ok", "evaluationGameId": None, "scoreAtAdvice": {"home": 0, "away": 0}},
            {"id": "blank", "outcome": "ok", "evaluationGameId": "", "scoreAtAdvice": {"home": 0, "away": 0}},
            {"id": "numeric", "outcome": "ok", "evaluationGameId": 123, "scoreAtAdvice": {"home": 0, "away": 0}},
        ])
        self.assertEqual(self.advisor.materialize_evaluations(self.server.DATA_DIR, index), 0)
        log = self.read_log()
        for advice_id in ("none", "blank", "numeric"):
            self.assertNotIn("evaluation", log[advice_id])

    # -- cache ---------------------------------------------------------------

    def test_index_cache_is_reused_until_the_results_file_changes(self):
        self.write_collection("match_results_v2", [
            self.finished_result("rk-1", {"home": 1, "away": 0}, game_id="g-a")])
        with mock.patch.object(self.server, "load_collection",
                               wraps=self.server.load_collection) as loader:
            cold = self.server.read_results_index()
            warm = self.server.read_results_index()
            self.assertEqual(loader.call_count, 1, "unchanged file must not be re-parsed")
            self.assertIs(warm, cold)
            self.assertIsInstance(cold, dict)
            self.assertNotIsInstance(cold, list, "the raw results list is never retained")
            self.assertEqual(list(cold), ["g-a"])
            self.assertEqual(cold["g-a"]["resultKey"], "rk-1")
            self.assertIs(self.server._RESULTS_INDEX_CACHE["state"][1], cold)
            self.write_collection("match_results_v2", [
                self.finished_result("rk-1", {"home": 1, "away": 0}, game_id="g-a"),
                self.finished_result("rk-2", {"home": 2, "away": 0}, game_id="g-b"),
                {key: value for key, value in
                 self.finished_result("rk-3", {"home": 0, "away": 0}, game_id="g-a").items()
                 if key != "status"},
            ])
            rebuilt = self.server.read_results_index()
            self.assertEqual(loader.call_count, 2, "a changed file must be re-parsed")
        self.assertIsNot(rebuilt, cold)
        self.assertEqual(sorted(rebuilt), ["g-a", "g-b"])

    def test_index_keeps_only_the_winner_per_game(self):
        live_only = self.finished_result("rk-live", {"home": 0, "away": 0}, game_id="g-live")
        live_only["status"] = "live"
        self.write_collection("match_results_v2", [
            self.finished_result("rk-older", {"home": 1, "away": 0}, parsed_at=1000),
            self.finished_result("rk-newer", {"home": 3, "away": 2}, parsed_at=2000),
            live_only,
        ])
        index = self.server.read_results_index()
        self.assertEqual(list(index), ["g-123"])
        self.assertEqual(index["g-123"]["resultKey"], "rk-newer")

    def test_same_size_rewrite_with_preserved_mtime_invalidates_the_cache(self):
        path = os.path.join(self.temp_dir.name, "match_results_v2.json")
        self.write_collection("match_results_v2", [
            self.finished_result("rk-aaaa", {"home": 1, "away": 0}, game_id="g-aa")])
        first = self.server.read_results_index()
        self.assertEqual(list(first), ["g-aa"])
        original = os.stat(path)
        original_signature = self.server.results_file_signature()
        self.write_collection("match_results_v2", [
            self.finished_result("rk-bbbb", {"home": 2, "away": 0}, game_id="g-bb")])
        self.assertEqual(os.path.getsize(path), original.st_size,
                         "fixture must rewrite the same byte count")
        os.utime(path, ns=(original.st_atime_ns, original.st_mtime_ns))
        self.assertEqual(os.stat(path).st_mtime_ns, original.st_mtime_ns,
                         "mtime must stay frozen for the test to mean anything")
        self.assertNotEqual(self.server.results_file_signature(), original_signature)
        rebuilt = self.server.read_results_index()
        self.assertEqual(list(rebuilt), ["g-bb"])
        self.assertIsNot(rebuilt, first)

    def test_cache_publication_is_atomic_across_a_rebuild(self):
        # First publication: the old (signature, index) pair.
        self.write_collection("match_results_v2", [
            self.finished_result("rk-old", {"home": 1, "away": 0}, game_id="g-aa")])
        old_index = self.server.read_results_index()
        old_signature = self.server._RESULTS_INDEX_CACHE["state"][0]
        self.assertEqual(list(old_index), ["g-aa"])

        # A rewrite produces a new signature and a different index.
        self.write_collection("match_results_v2", [
            self.finished_result("rk-new", {"home": 2, "away": 0}, game_id="g-bb"),
            self.finished_result("rk-old", {"home": 1, "away": 0}, game_id="g-aa"),
        ])
        new_signature = self.server.results_file_signature()
        self.assertNotEqual(new_signature, old_signature)

        published = []
        recorder = _ProbingCache({"state": (old_signature, old_index)}, published.append)
        real_build = self.server.build_results_index
        built = threading.Event()
        release = threading.Event()

        def spying_build(rows):
            index = real_build(rows)
            built.set()
            self.assertTrue(release.wait(timeout=10), "writer was never released")
            return index

        writer = {}

        def rebuild():
            writer["index"] = self.server.read_results_index()

        original_cache = self.server._RESULTS_INDEX_CACHE
        self.server._RESULTS_INDEX_CACHE = recorder
        try:
            with mock.patch.object(self.server, "build_results_index", side_effect=spying_build):
                thread = threading.Thread(target=rebuild, daemon=True)
                thread.start()
                try:
                    self.assertTrue(built.wait(timeout=10),
                                    "writer never reached the publish window")
                    # Reader inside the window: the cache still publishes the
                    # OLD pair — never the new signature over the old index.
                    signature_now, index_now = recorder["state"]
                    self.assertEqual(signature_now, old_signature)
                    self.assertIs(index_now, old_index)
                finally:
                    release.set()
                thread.join(timeout=10)
                self.assertFalse(thread.is_alive(), "writer did not finish")
        finally:
            self.server._RESULTS_INDEX_CACHE = original_cache

        self.assertEqual(sorted(writer["index"]), ["g-aa", "g-bb"])
        self.assertEqual(recorder["state"], (new_signature, writer["index"]))
        coherent = [(old_signature, old_index), (new_signature, writer["index"])]
        self.assertEqual(len(published), 1, "exactly one publication of the new pair")
        for pair in published:
            self.assertIn(pair, coherent, "torn publication: signature/index mismatch")

    # -- lock order ----------------------------------------------------------

    def test_concurrent_append_read_and_evaluation_never_deadlocks(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        errors = []
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real)

        def append(index):
            try:
                client = self.server.app.test_client()
                response = client.post(
                    "/api/match_results_v2?mode=append",
                    json=self.finished_result(
                        f"rk-{index}", {"home": index, "away": 0}, parsed_at=1000 + index),
                    headers=self.auth,
                )
                if response.status_code != 200:
                    errors.append(AssertionError(f"append {index} -> {response.status_code}"))
            except Exception as error:
                errors.append(error)

        def read_and_evaluate():
            try:
                self.advisor.materialize_evaluations(
                    self.server.DATA_DIR, self.server.read_results_index())
            except Exception as error:
                errors.append(error)

        def apply_event():
            try:
                self.advisor.update_log_record_apply(self.server.DATA_DIR, "a", True)
            except Exception as error:
                errors.append(error)

        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            threads = [threading.Thread(target=append, args=(index,), daemon=True) for index in range(6)]
            threads += [threading.Thread(target=read_and_evaluate, daemon=True) for _ in range(6)]
            threads += [threading.Thread(target=apply_event, daemon=True) for _ in range(2)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=15)
                self.assertFalse(thread.is_alive(), "lock-order deadlock")
            self.assertEqual(errors, [])
            self.assertEqual(len(self.read_collection("match_results_v2")), 6)
            probe.wait_idle()

    # -- asynchronous refresh contract (design A) ----------------------------

    def test_append_returns_before_slow_materialize_finishes(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        entered = threading.Event()
        release = threading.Event()
        done = threading.Event()
        real = self.advisor.materialize_evaluations

        def slow(data_dir, results_or_index, *args, **kwargs):
            entered.set()
            release.wait(timeout=10)
            try:
                return real(data_dir, results_or_index, *args, **kwargs)
            finally:
                done.set()

        with mock.patch.object(self.advisor, "materialize_evaluations", side_effect=slow):
            thread, result = self.start_post_append(
                self.finished_result("rk-1", {"home": 2, "away": 1}))
            try:
                self.assertTrue(entered.wait(timeout=10), "materialize never started")
                thread.join(timeout=2)
                self.assertFalse(thread.is_alive(), "append blocked on materialize")
                self.assertEqual(result["response"].status_code, 200)
            finally:
                release.set()
                thread.join(timeout=10)
                done.wait(timeout=10)

    def test_second_append_completes_while_first_materialize_is_blocked(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        entered = threading.Event()
        release = threading.Event()
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real, gates={0: (entered, release)})
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            first_thread, first_result = self.start_post_append(
                self.finished_result("rk-1", {"home": 1, "away": 0}, parsed_at=1001))
            second_thread = None
            try:
                self.assertTrue(entered.wait(timeout=10), "first materialize never started")
                second_thread, second_result = self.start_post_append(
                    self.finished_result("rk-2", {"home": 2, "away": 0}, parsed_at=1002))
                second_thread.join(timeout=2)
                self.assertFalse(second_thread.is_alive(),
                                 "second append blocked behind first materialize")
                self.assertEqual(second_result["response"].status_code, 200)
            finally:
                release.set()
                first_thread.join(timeout=10)
                if second_thread is not None:
                    second_thread.join(timeout=10)
                probe.wait_idle()

    def test_burst_appends_coalesce_to_one_latest_refresh_pass(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        entered = threading.Event()
        release = threading.Event()
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real, gates={0: (entered, release)})
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            first_thread, first_result = self.start_post_append(
                self.finished_result("rk-1", {"home": 1, "away": 0}, parsed_at=1001))
            burst_thread = None
            burst_results = []
            try:
                self.assertTrue(entered.wait(timeout=10), "first materialize never started")

                def burst():
                    client = self.server.app.test_client()
                    for index in range(2, 6):
                        response = client.post(
                            "/api/match_results_v2?mode=append",
                            json=self.finished_result(
                                f"rk-{index}", {"home": index, "away": 0},
                                parsed_at=1000 + index),
                            headers=self.auth,
                        )
                        burst_results.append(response)

                burst_thread = threading.Thread(target=burst, daemon=True)
                burst_thread.start()
                burst_thread.join(timeout=2)
                self.assertFalse(burst_thread.is_alive(),
                                 "burst append blocked behind first materialize")
                self.assertEqual([r.status_code for r in burst_results], [200] * 4)
            finally:
                release.set()
                first_thread.join(timeout=10)
                if burst_thread is not None:
                    burst_thread.join(timeout=10)
                probe.wait_idle()
        self.assertEqual(probe.max_active, 1, "more than one refresh pass ran concurrently")
        self.assertEqual(len(probe.calls), 2, "burst must coalesce into one latest pass")
        self.assertIn("rk-5", self.result_keys(probe.calls[1]))

    def test_append_during_second_pass_is_processed_eventually(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        entered0 = threading.Event()
        release0 = threading.Event()
        entered1 = threading.Event()
        release1 = threading.Event()
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(
            real, gates={0: (entered0, release0), 1: (entered1, release1)})
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            t1, r1 = self.start_post_append(
                self.finished_result("rk-1", {"home": 1, "away": 0}, parsed_at=1001))
            t2 = t3 = None
            try:
                self.assertTrue(entered0.wait(timeout=10), "first pass never started")
                t2, r2 = self.start_post_append(
                    self.finished_result("rk-2", {"home": 2, "away": 0}, parsed_at=1002))
                t2.join(timeout=2)
                self.assertFalse(t2.is_alive(), "append during first pass blocked")
                self.assertEqual(r2["response"].status_code, 200)
                release0.set()
                self.assertTrue(entered1.wait(timeout=10), "second pass never started")
                t3, r3 = self.start_post_append(
                    self.finished_result("rk-3", {"home": 3, "away": 0}, parsed_at=1003))
                t3.join(timeout=2)
                self.assertFalse(t3.is_alive(), "append during second pass blocked")
                self.assertEqual(r3["response"].status_code, 200)
            finally:
                release0.set()
                release1.set()
                for thread in (t1, t2, t3):
                    if thread is not None:
                        thread.join(timeout=10)
                probe.wait_idle()
        self.assertEqual(probe.max_active, 1)
        self.assertGreaterEqual(len(probe.calls), 3)
        self.assertIn("rk-3", self.result_keys(probe.calls[-1]))

    def test_duplicate_only_append_repairs_failed_evaluation(self):
        self.write_collection("match_results_v2", [
            self.finished_result("rk-1", {"home": 2, "away": 1})])
        self.write_collection("advisor_log_v1", [self.advice_record()])
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real, fail_calls={0})
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            first = self.post_append(
                self.finished_result("rk-1", {"home": 2, "away": 1}, parsed_at=9000))
            self.assertEqual(first.status_code, 200)
            self.wait_until(lambda: len(probe.completed) >= 1, message="failed first pass")
            self.assertNotIn("evaluation", self.read_log()["a"])
            second = self.post_append(
                self.finished_result("rk-1", {"home": 2, "away": 1}, parsed_at=9000))
            body = second.get_json()
            self.assertEqual(second.status_code, 200)
            self.assertEqual(body["received"], 1)
            self.assertEqual(body["added"], 0)
            self.assertEqual(body["skippedDuplicates"], 1)
            self.assertEqual(body["count"], 1)
            self.wait_for_evaluation("a")
            self.assertEqual(
                self.read_log()["a"]["evaluation"]["finalScore"], {"home": 2, "away": 1})

    def test_worker_failure_logs_warning_and_next_append_recovers(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real, fail_calls={0})
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            with self.assertLogs(self.server.app.logger, level="WARNING") as cm:
                first = self.post_append(
                    self.finished_result("rk-1", {"home": 1, "away": 0}, parsed_at=1001))
                self.assertEqual(first.status_code, 200)
                self.wait_until(lambda: len(cm.output) >= 1, message="worker failure warning")
                second = self.post_append(
                    self.finished_result("rk-2", {"home": 2, "away": 0}, parsed_at=1002))
                self.assertEqual(second.status_code, 200)
                self.wait_for_evaluation("a")
            self.assertEqual(
                self.read_log()["a"]["evaluation"]["finalScore"], {"home": 2, "away": 0})

    def test_thread_start_failure_keeps_append_200_and_recovers(self):
        self.write_collection("advisor_log_v1", [self.advice_record()])
        with mock.patch.object(threading.Thread, "start",
                               side_effect=RuntimeError("thread start failed")):
            with self.assertLogs(self.server.app.logger, level="WARNING") as cm:
                response = self.post_append(
                    self.finished_result("rk-1", {"home": 2, "away": 1}, parsed_at=1001))
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.get_json()["added"], 1)
            self.assertTrue(cm.output, "thread-start failure must be logged as a warning")
        stored = self.read_collection("match_results_v2")
        self.assertEqual(len(stored), 1)
        self.assertEqual(stored[0]["score"], {"home": 2, "away": 1})
        second = self.post_append(
            self.finished_result("rk-2", {"home": 3, "away": 1}, parsed_at=1002))
        self.assertEqual(second.status_code, 200)
        self.wait_for_evaluation("a")
        self.assertEqual(
            self.read_log()["a"]["evaluation"]["finalScore"], {"home": 3, "away": 1})

    def test_superseded_snapshot_is_never_published_under_newer_signature(self):
        self.write_collection("match_results_v2", [
            self.finished_result("rk-old", {"home": 1, "away": 0},
                                 game_id="g-aa", parsed_at=1000)])
        self.server._RESULTS_INDEX_CACHE["state"] = (None, {})
        real_build = self.server.build_results_index
        build_entered = threading.Event()
        build_release = threading.Event()
        build_calls = []

        def spying_build(rows):
            build_calls.append(rows)
            if len(build_calls) == 1:
                build_entered.set()
                if not build_release.wait(timeout=10):
                    raise RuntimeError("build was never released")
            return real_build(rows)

        published = []
        recorder = _ProbingCache({"state": (None, {})}, published.append)
        real_materialize = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real_materialize)
        original_cache = self.server._RESULTS_INDEX_CACHE
        self.server._RESULTS_INDEX_CACHE = recorder
        try:
            with mock.patch.object(self.server, "build_results_index", side_effect=spying_build):
                with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
                    t_a, r_a = self.start_post_append(
                        self.finished_result("rk-a", {"home": 2, "away": 0},
                                             game_id="g-aa", parsed_at=2000))
                    t_b = None
                    try:
                        self.assertTrue(build_entered.wait(timeout=10),
                                        "old snapshot build never started")
                        sig_a = self.server.results_file_signature()
                        t_b, r_b = self.start_post_append(
                            self.finished_result("rk-b", {"home": 3, "away": 0},
                                                 game_id="g-bb", parsed_at=3000))
                        t_b.join(timeout=2)
                        self.assertFalse(t_b.is_alive(),
                                         "newer append blocked behind old index build")
                        self.assertEqual(r_b["response"].status_code, 200)
                        sig_b = self.server.results_file_signature()
                        self.assertNotEqual(sig_a, sig_b)
                    finally:
                        build_release.set()
                        t_a.join(timeout=10)
                        if t_b is not None:
                            t_b.join(timeout=10)
                        probe.wait_idle()
                    self.wait_until(
                        lambda: recorder["state"][0] == sig_b,
                        message="cache publication for the newer signature",
                    )
                    self.assertEqual(recorder["state"][0], sig_b)
                    self.assertIn("rk-b", self.result_keys(recorder["state"][1]))
                    self.assertEqual(len(published), 1,
                                     "superseded snapshot must not be published")
                    self.assertEqual(published[0][0], sig_b)
                    self.assertIn("rk-b", self.result_keys(published[0][1]))
        finally:
            self.server._RESULTS_INDEX_CACHE = original_cache

    def test_consultation_repair_does_not_regress_to_older_winner(self):
        self.write_collection("match_results_v2", [
            self.finished_result("rk-old", {"home": 1, "away": 0},
                                 game_id="g-123", parsed_at=1000)])
        self.write_collection("advisor_log_v1", [self.advice_record()])
        self.server._RESULTS_INDEX_CACHE["state"] = (None, {})
        real_read = self.server.read_results_index
        repair_read_entered = threading.Event()
        repair_read_release = threading.Event()
        read_calls = []

        def gated_read():
            read_calls.append(1)
            if len(read_calls) == 1:
                old_index = real_read()
                repair_read_entered.set()
                if not repair_read_release.wait(timeout=10):
                    raise RuntimeError("repair read was never released")
                return old_index
            return real_read()

        real_materialize = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real_materialize)
        advisor_result = {}
        advisor_client = self.server.app.test_client()

        def run_advisor():
            try:
                advisor_result["response"] = advisor_client.post(
                    "/api/advisor", json=self.advisor_body(), headers=self.auth)
            except Exception as error:
                advisor_result["error"] = error

        with mock.patch.object(self.server, "read_results_index", side_effect=gated_read):
            with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
                with mock.patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}):
                    with mock.patch.object(
                            self.advisor, "call_openrouter",
                            return_value=(self.advisor_answer(), 700)):
                        advisor_thread = threading.Thread(target=run_advisor, daemon=True)
                        advisor_thread.start()
                        try:
                            self.assertTrue(
                                repair_read_entered.wait(timeout=10),
                                "post-consultation repair never read the index")
                            append_response = self.post_append(
                                self.finished_result("rk-new", {"home": 2, "away": 0},
                                                     game_id="g-123", parsed_at=2000))
                            self.assertEqual(append_response.status_code, 200)
                        finally:
                            repair_read_release.set()
                            advisor_thread.join(timeout=10)
                        self.assertFalse(advisor_thread.is_alive(),
                                         "advisor request did not finish")
                        self.wait_until(
                            lambda: any(
                                "rk-new" in self.result_keys(probe.calls[i])
                                for i in probe.completed_indices()
                            ),
                            message="background refresh with the newer winner",
                        )
                        probe.wait_idle()
        self.assertEqual(advisor_result["response"].status_code, 200)
        log = self.read_log()
        self.assertEqual(log["a"]["evaluation"]["finalScore"], {"home": 2, "away": 0})
        self.assertEqual(log["a"]["evaluation"]["resultKey"], "rk-new")

    def test_non_target_requests_do_not_schedule_results_refresh(self):
        real = self.advisor.materialize_evaluations
        probe = _MaterializeProbe(real)
        with mock.patch.object(self.advisor, "materialize_evaluations", new=probe):
            invalid = self.post_append(
                self.finished_result("rk-bad", {"home": None, "away": 1}))
            self.assertEqual(invalid.status_code, 422)
            replace = self.client.post(
                "/api/match_results_v2?mode=replace",
                json=[self.finished_result("rk-replace", {"home": 1, "away": 0})],
                headers=self.auth,
            )
            self.assertEqual(replace.status_code, 200)
            other = self.post_append(
                {"snapshotKey": "snapshot-1", "gameId": "g-1"},
                collection="match_snapshots_v2")
            self.assertEqual(other.status_code, 200)
            self.settle(0.3)
            self.assertEqual(probe.calls, [],
                             "non-target requests must not schedule a refresh")


if __name__ == "__main__":
    unittest.main()
