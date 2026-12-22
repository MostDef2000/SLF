import importlib.util
import json
import os
import pathlib
import tempfile
import threading
import time
import unittest


class FinishedScoreContractTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.TemporaryDirectory()
        os.environ["SLF_API_TOKEN"] = "contract-test-token"
        os.environ["SLF_DATA_DIR"] = cls.temp_dir.name
        os.environ["SLF_FORUM_FAQ_DIR"] = os.path.join(cls.temp_dir.name, "forum")
        server_path = pathlib.Path(__file__).with_name("server.py")
        spec = importlib.util.spec_from_file_location("slf_api_server_contract_test", server_path)
        assert spec is not None and spec.loader is not None
        cls.server = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.server)
        cls.client = cls.server.app.test_client()
        cls.auth = {"Authorization": "Bearer contract-test-token"}

    @classmethod
    def tearDownClass(cls):
        cls.temp_dir.cleanup()

    def setUp(self):
        # A previous test's background refresh must finish before its files
        # are removed, otherwise it can recreate advisor_log_v1 mid-test.
        self.drain_refresh()
        for path in pathlib.Path(self.temp_dir.name).glob("*.json"):
            path.unlink()

    def tearDown(self):
        self.drain_refresh()

    def wait_until(self, predicate, timeout=10, message="condition"):
        deadline = time.monotonic() + timeout
        while True:
            if predicate():
                return
            if time.monotonic() >= deadline:
                self.fail(f"timed out waiting for {message}")
            threading.Event().wait(0.01)

    def drain_refresh(self, timeout=10):
        """Wait until the background results-refresh scheduler is idle."""
        lock = getattr(self.server, "_RESULTS_REFRESH_LOCK", None)
        if lock is None:
            return

        def idle():
            with lock:
                return (
                    not getattr(self.server, "_RESULTS_REFRESH_ACTIVE", False)
                    and getattr(self.server, "_RESULTS_REFRESH_PENDING", None) is None
                )

        self.wait_until(idle, timeout=timeout, message="background results refresh to drain")

    def read_collection(self, name):
        with open(os.path.join(self.temp_dir.name, f"{name}.json"), "r", encoding="utf-8") as file_handle:
            return json.load(file_handle)

    def write_collection(self, name, value):
        with open(os.path.join(self.temp_dir.name, f"{name}.json"), "w", encoding="utf-8") as file_handle:
            json.dump(value, file_handle)

    def collection_path(self, name):
        return os.path.join(self.temp_dir.name, f"{name}.json")

    def finished_result(self, result_key, score, game_id="game-finished"):
        return {
            "recordType": "match_result",
            "resultType": "finished_match",
            "schemaVersion": 2,
            "parserVersion": "match_result_append_v1",
            "resultKey": result_key,
            "gameId": game_id,
            "status": "finished",
            "score": score,
            "parsedAt": 1770000000000,
        }

    def post_append(self, collection, payload):
        return self.client.post(f"/api/{collection}?mode=append", json=payload, headers=self.auth)

    def test_finished_result_with_score_is_appended_and_read_back(self):
        record = self.finished_result("match_result|game-a|finished_match|2:1|1-2", {"home": 2, "away": 1}, "game-a")
        response = self.post_append("match_results_v2", record)
        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["added"], 1)
        self.assertEqual(body["received"], 1)

        stored = self.client.get("/api/match_results_v2", headers=self.auth).get_json()
        self.assertEqual(len(stored), 1)
        self.assertEqual(stored[0]["score"], {"home": 2, "away": 1})
        self.assertEqual(stored[0]["resultKey"], "match_result|game-a|finished_match|2:1|1-2")
        self.assertIn("|2:1|", stored[0]["resultKey"])

    def test_draw_score_is_not_treated_as_missing(self):
        record = self.finished_result("match_result|game-b|finished_match|1:1|1-2", {"home": 1, "away": 1}, "game-b")
        response = self.post_append("match_results_v2", record)
        self.assertEqual(response.status_code, 200)
        stored = self.client.get("/api/match_results_v2", headers=self.auth).get_json()
        self.assertEqual(stored[0]["score"], {"home": 1, "away": 1})

    def test_zero_scores_are_persisted_exactly(self):
        payload = [
            self.finished_result("match_result|game-c0|finished_match|0:0|1-2", {"home": 0, "away": 0}, "game-c0"),
            self.finished_result("match_result|game-c1|finished_match|1:0|1-2", {"home": 1, "away": 0}, "game-c1"),
            self.finished_result("match_result|game-c2|finished_match|0:2|1-2", {"home": 0, "away": 2}, "game-c2"),
        ]
        response = self.post_append("match_results_v2", payload)
        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["added"], 3)
        self.assertEqual(body["received"], 3)

        stored = self.client.get("/api/match_results_v2", headers=self.auth).get_json()
        scores = {row["resultKey"]: row["score"] for row in stored}
        self.assertEqual(scores["match_result|game-c0|finished_match|0:0|1-2"], {"home": 0, "away": 0})
        self.assertEqual(scores["match_result|game-c1|finished_match|1:0|1-2"], {"home": 1, "away": 0})
        self.assertEqual(scores["match_result|game-c2|finished_match|0:2|1-2"], {"home": 0, "away": 2})

    def test_finished_result_without_valid_score_is_rejected_before_persistence(self):
        invalid_scores = {
            "null": None,
            "string": {"home": "2", "away": 1},
            "bool_home": {"home": True, "away": 1},
            "bool_away": {"home": 2, "away": False},
            "out_of_range": {"home": 100, "away": 0},
        }
        for name, score in invalid_scores.items():
            with self.subTest(case=name):
                for path in pathlib.Path(self.temp_dir.name).glob("*.json"):
                    path.unlink()
                record = self.finished_result(
                    f"match_result|game-d|finished_match|?:?|1-2", score, "game-d"
                )
                response = self.post_append("match_results_v2", record)
                body = response.get_json()
                self.assertEqual(response.status_code, 422)
                self.assertEqual(body["error"], "Finished match result requires a valid score")
                self.assertEqual(body["kind"], "invalid_finished_score")
                self.assertEqual(body["collection"], "match_results_v2")
                self.assertEqual(body["invalidFinishedScore"], 1)
                self.assertEqual(body["received"], 1)
                self.assertFalse(os.path.exists(self.collection_path("match_results_v2")))
                stored = self.client.get("/api/match_results_v2", headers=self.auth).get_json()
                self.assertEqual(stored, [])

    def test_mixed_append_rejects_whole_request_without_partial_write(self):
        payload = [
            self.finished_result("match_result|game-e1|finished_match|2:1|1-2", {"home": 2, "away": 1}, "game-e1"),
            self.finished_result("match_result|game-e2|finished_match|?:?|1-2", None, "game-e2"),
        ]
        response = self.post_append("match_results_v2", payload)
        body = response.get_json()
        self.assertEqual(response.status_code, 422)
        self.assertEqual(body["kind"], "invalid_finished_score")
        self.assertEqual(body["invalidFinishedScore"], 1)
        self.assertEqual(body["received"], 2)
        self.assertFalse(os.path.exists(self.collection_path("match_results_v2")))

    def test_non_finished_result_without_score_is_accepted(self):
        record = {
            "recordType": "match_result",
            "resultKey": "match_result|game-f|live|?:?|1-2",
            "gameId": "game-f",
            "status": "live",
        }
        response = self.post_append("match_results_v2", record)
        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["added"], 1)
        stored = self.client.get("/api/match_results_v2", headers=self.auth).get_json()
        self.assertEqual(stored[0]["status"], "live")

    def test_finished_snapshot_without_score_is_accepted(self):
        record = {
            "recordType": "match_snapshot",
            "schemaVersion": 2,
            "parserVersion": "match_snapshot_append_v1",
            "snapshotKey": "match_snapshot|game-g|finished|||?:?|1-2",
            "gameId": "game-g",
            "status": "finished",
        }
        response = self.post_append("match_snapshots_v2", record)
        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["added"], 1)
        stored = self.client.get("/api/match_snapshots_v2", headers=self.auth).get_json()
        self.assertEqual(len(stored), 1)

    def test_finished_result_without_valid_score_leaves_evaluation_untouched(self):
        # Ф2c (#441): the 422 gate runs before persistence, so it must not
        # reach the append evaluation hook either; a valid finished result
        # still gets evaluated (positive control).
        self.write_collection("advisor_log_v1", [{
            "id": "a",
            "ts": 1,
            "outcome": "ok",
            "gameId": "game-finished",
            "evaluationGameId": "game-finished",
            "scoreAtAdvice": {"home": 0, "away": 0},
        }])
        record = self.finished_result("match_result|game-finished|finished_match|?:?|1-2", None)
        response = self.post_append("match_results_v2", record)
        self.assertEqual(response.status_code, 422)
        self.assertFalse(os.path.exists(self.collection_path("match_results_v2")))
        self.drain_refresh()
        self.assertNotIn("evaluation", self.read_collection("advisor_log_v1")[0])

        valid = self.finished_result(
            "match_result|game-finished|finished_match|2:1|1-2", {"home": 2, "away": 1})
        self.assertEqual(self.post_append("match_results_v2", valid).status_code, 200)
        self.wait_until(
            lambda: "evaluation" in self.read_collection("advisor_log_v1")[0],
            message="background evaluation materialization",
        )
        self.assertEqual(
            self.read_collection("advisor_log_v1")[0]["evaluation"]["finalScore"],
            {"home": 2, "away": 1},
        )

    def test_duplicate_finished_result_key_is_skipped(self):
        record = self.finished_result("match_result|game-h|finished_match|2:1|1-2", {"home": 2, "away": 1}, "game-h")
        first = self.post_append("match_results_v2", record)
        second = self.post_append("match_results_v2", {**record, "parsedAt": 1770000000999})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.get_json()["added"], 1)
        second_body = second.get_json()
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second_body["added"], 0)
        self.assertEqual(second_body["skippedDuplicates"], 1)
        self.assertEqual(len(self.read_collection("match_results_v2")), 1)


if __name__ == "__main__":
    unittest.main()
