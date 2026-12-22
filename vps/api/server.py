from flask import Flask, request, jsonify
from flask_cors import CORS
import hmac
import os
import json
import time
import re
import threading
from contextlib import contextmanager

try:
    import advisor
except ImportError:  # direct-script contexts without the package layout
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import advisor

app = Flask(__name__)

# QR-003: explicit CORS allowlist. The userscript transport uses
# GM_xmlhttpRequest, which is not subject to browser CORS, so restricting
# origins cannot break Tampermonkey sync.
ALLOWED_ORIGINS = [
    "https://slf.fm",
    "https://www.slf.fm",
    "https://soccerlife.ru",
    "https://www.soccerlife.ru"
]
CORS(app, origins=ALLOWED_ORIGINS)

# QR-002: explicit operational request-body limit. Tactical payloads are
# kilobyte-scale; 1 MiB is a reviewed ceiling with a JSON 413 response.
app.config["MAX_CONTENT_LENGTH"] = 1024 * 1024

API_TOKEN = os.environ.get("SLF_API_TOKEN", "").strip()
if not API_TOKEN:
    raise RuntimeError("SLF_API_TOKEN must be set")

DATA_DIR = os.environ.get("SLF_DATA_DIR", "data")
FORUM_FAQ_DIR = os.environ.get("SLF_FORUM_FAQ_DIR", "forum_faq")
KNOWLEDGE_PACK_PATH = os.environ.get(
    "SLF_KNOWLEDGE_PACK_PATH",
    "/var/www/html/slf_ai/tactics/knowledge-pack.latest.json",
)
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(FORUM_FAQ_DIR, exist_ok=True)

COLLECTION_RE = re.compile(r"^[a-zA-Z0-9_-]+$")
TACTICAL_UNIQUE_KEYS = {
    "match_snapshots_v2": "snapshotKey",
    "match_results_v2": "resultKey",
    "preset_events_v2": "eventKey",
    "preset_effects_v2": "effectKey"
}
_COLLECTION_LOCKS = {}
_COLLECTION_LOCKS_GUARD = threading.Lock()


class CollectionCorruptError(RuntimeError):
    pass


def check_token():
    auth = request.headers.get("Authorization", "")
    return hmac.compare_digest(auth, f"Bearer {API_TOKEN}")


def is_valid_collection(collection):
    return bool(COLLECTION_RE.match(collection or ""))


def get_file_path(collection):
    return os.path.join(DATA_DIR, f"{collection}.json")


def get_collection_lock(collection):
    with _COLLECTION_LOCKS_GUARD:
        if collection not in _COLLECTION_LOCKS:
            _COLLECTION_LOCKS[collection] = threading.RLock()
        return _COLLECTION_LOCKS[collection]


@contextmanager
def collection_lock(collection):
    lock = get_collection_lock(collection)
    lock.acquire()
    try:
        yield
    finally:
        lock.release()


def load_collection(collection, default=None):
    if default is None:
        default = {}
    path = get_file_path(collection)
    if not os.path.exists(path):
        return default
    try:
        with open(path, "r", encoding="utf-8") as file_handle:
            return json.load(file_handle)
    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as error:
        raise CollectionCorruptError(f"collection {collection} cannot be read: {error}") from error


def save_collection(collection, data):
    path = get_file_path(collection)
    directory = os.path.dirname(path) or "."
    os.makedirs(directory, exist_ok=True)
    temp_path = os.path.join(directory, f".{os.path.basename(path)}.tmp-{os.getpid()}-{threading.get_ident()}")
    try:
        with open(temp_path, "w", encoding="utf-8") as file_handle:
            json.dump(data, file_handle, ensure_ascii=False, indent=2)
            file_handle.write("\n")
            file_handle.flush()
            os.fsync(file_handle.fileno())
        os.replace(temp_path, path)
        try:
            directory_fd = os.open(directory, os.O_RDONLY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass
    finally:
        if os.path.exists(temp_path):
            try:
                os.unlink(temp_path)
            except OSError:
                pass


# Ф2c (#441): finished-result evaluation hooks.  The results collection is
# snapshot-heavy (13.5 MB and growing), so the server keeps a process-local
# cache of ONE winning finished result per exact gameId — never the parsed
# row list.  One Gunicorn worker with four threads: the cache is process-local
# and the append hook below refreshes it in-process.
RESULTS_COLLECTION = "match_results_v2"
# One atomic slot: "state" always holds exactly one (signature, index) tuple,
# so a concurrent reader can never pair a new signature with an old index.
# Published as a single assignment; readers take one local snapshot.
_RESULTS_INDEX_CACHE = {"state": (None, {})}


def results_file_signature():
    """Stat signature of the persisted results collection, or None.

    Inode and ctime are part of the signature on purpose: a same-size rewrite
    inside one filesystem timestamp tick (e.g. `cp -p`, rsync -t) must still
    invalidate the cached winners.
    """
    try:
        stat = os.stat(get_file_path(RESULTS_COLLECTION))
    except OSError:
        return None
    return (stat.st_mtime_ns, stat.st_ctime_ns, stat.st_ino, stat.st_size)


def build_results_index(rows):
    """Group rows by exact non-blank string gameId; one winner per group."""
    groups = {}
    if isinstance(rows, list):
        for row in rows:
            if not isinstance(row, dict):
                continue
            game_id = row.get("gameId")
            if not isinstance(game_id, str) or not game_id.strip():
                continue
            groups.setdefault(game_id, []).append(row)
    index = {}
    for game_id, group in groups.items():
        winner = advisor.select_match_result(group, game_id)
        if winner is not None:
            index[game_id] = winner
    return index


def read_results_index():
    """{exact gameId: winning finished result} via the stat-guarded cache.

    An unchanged signature returns the cached dict without a file read or
    parse.  On change the collection is parsed under its RLock and only the
    winners dict is retained; the parsed row list stays transient.  The cache
    is published as one (signature, index) tuple after the index is fully
    built, so a concurrent reader never sees a new signature over an old
    index.  Any failure returns an empty dict — evaluation never fails a
    request.
    """
    signature = results_file_signature()
    cached_signature, cached_index = _RESULTS_INDEX_CACHE["state"]
    if signature is None:
        _RESULTS_INDEX_CACHE["state"] = (None, {})
        return {}
    if cached_signature == signature:
        return cached_index
    try:
        with collection_lock(RESULTS_COLLECTION):
            rows = load_collection(RESULTS_COLLECTION, default=[])
        index = build_results_index(rows)
    except CollectionCorruptError:
        # Cache the empty index under this signature: repeated consultations
        # stay cheap and the next rewrite (new signature) rebuilds normally.
        app.logger.warning("match results index unavailable: collection corrupt")
        _RESULTS_INDEX_CACHE["state"] = (signature, {})
        return {}
    except OSError as error:
        app.logger.warning("match results index unavailable: %s", error)
        return {}
    _RESULTS_INDEX_CACHE["state"] = (signature, index)
    return index


# Asynchronous evaluation refresh (design A): the append path only records
# the newest snapshot; one daemon worker materializes it outside the
# collection lock, so a slow advisor-log pass never delays an append.  The
# scheduler keeps at most one active worker and one replaceable pending
# snapshot, so a burst of appends coalesces into a single pass over the
# latest rows.  Best-effort and in-process: a restart may discard a pending
# snapshot, and the next append re-schedules it.
_RESULTS_REFRESH_LOCK = threading.Lock()
_RESULTS_REFRESH_PENDING = None
_RESULTS_REFRESH_ACTIVE = False
_RESULTS_REFRESH_GENERATION = 0
# Serializes background materialize passes with the post-consultation repair
# in api_advisor.  The append path never acquires it.  Lock order stays
# acyclic: collection -> scheduler(short) on append; eval-pass ->
# scheduler(short)/collection/log in the worker and the repair; the
# collection lock is never held while waiting for the eval pass.
_RESULTS_EVAL_PASS_LOCK = threading.Lock()


def _register_results_refresh(signature, rows):
    """Record the newest results snapshot; True when a worker must be started.

    Called from the append path while the results collection lock is held, so
    (signature, rows) identify exactly the file just persisted.  The pending
    slot is replaceable: a newer snapshot supersedes an older one.  Rows are
    transferred by reference (the caller never mutates them afterwards) --
    no deepcopy of a multi-megabyte list.
    """
    global _RESULTS_REFRESH_PENDING, _RESULTS_REFRESH_ACTIVE, _RESULTS_REFRESH_GENERATION
    with _RESULTS_REFRESH_LOCK:
        _RESULTS_REFRESH_GENERATION += 1
        _RESULTS_REFRESH_PENDING = (signature, rows, _RESULTS_REFRESH_GENERATION)
        if _RESULTS_REFRESH_ACTIVE:
            return False
        _RESULTS_REFRESH_ACTIVE = True
        return True


def _start_results_refresh_worker():
    """Start the single daemon worker; called with no collection lock held."""
    global _RESULTS_REFRESH_PENDING, _RESULTS_REFRESH_ACTIVE
    try:
        thread = threading.Thread(target=_results_refresh_worker, daemon=True)
        thread.start()
    except Exception as error:  # a failed start never fails the append
        with _RESULTS_REFRESH_LOCK:
            _RESULTS_REFRESH_ACTIVE = False
            _RESULTS_REFRESH_PENDING = None
        app.logger.warning("advisor evaluation refresh worker start failed: %s", error)


def _results_generation_is_current(generation):
    with _RESULTS_REFRESH_LOCK:
        return generation == _RESULTS_REFRESH_GENERATION


def _results_refresh_worker():
    global _RESULTS_REFRESH_PENDING, _RESULTS_REFRESH_ACTIVE
    while True:
        # Consume the pending snapshot and go idle in one critical section:
        # a registration can never slip between the final check and idle.
        with _RESULTS_REFRESH_LOCK:
            pending = _RESULTS_REFRESH_PENDING
            _RESULTS_REFRESH_PENDING = None
            if pending is None:
                _RESULTS_REFRESH_ACTIVE = False
                return
        signature, rows, generation = pending
        try:
            # Index building runs outside every lock; only the cache
            # publication takes the short scheduler mutex.
            index = build_results_index(rows)
            with _RESULTS_REFRESH_LOCK:
                if generation != _RESULTS_REFRESH_GENERATION:
                    # Superseded while building: never publish an old index
                    # under a newer signature; the pending pass owns that.
                    continue
                if signature is not None:
                    _RESULTS_INDEX_CACHE["state"] = (signature, index)
            with _RESULTS_EVAL_PASS_LOCK:
                # Re-check freshness once the guard is held: a newer snapshot
                # may have arrived while this pass was waiting for it.
                if not _results_generation_is_current(generation):
                    continue
                advisor.materialize_evaluations(DATA_DIR, index)
        except Exception as error:  # one bad pass never stops the worker
            app.logger.warning("advisor evaluation refresh failed: %s", error)


def read_knowledge_pack():
    """Read the daily tactical knowledge-pack artifact (specs/441, Ф2b).

    Generated on the VPS by the exporter (run_daily_export.sh) and served
    publicly; read-only, and None on any failure so enrichment degrades to
    history-only. Not a DATA_DIR collection — no collection lock.
    """
    try:
        with open(KNOWLEDGE_PACK_PATH, "r", encoding="utf-8") as handle:
            return json.load(handle)
    except (json.JSONDecodeError, UnicodeDecodeError, OSError, ValueError):
        return None


def list_collections():
    result = []
    for filename in os.listdir(DATA_DIR):
        if not filename.endswith(".json"):
            continue
        collection = filename[:-5]
        if is_valid_collection(collection):
            result.append(collection)
    return sorted(result)


def count_items(data):
    if isinstance(data, list):
        return len(data)
    if isinstance(data, dict):
        return len(data.keys())
    return 1 if data is not None else 0


def transfer_history_unique_keys(item):
    if not isinstance(item, dict):
        return []
    keys = []
    if item.get("eventKey"):
        keys.append(f"event:{item['eventKey']}")
    if item.get("eventKeySource"):
        keys.append(f"source:{item['eventKeySource']}")
    return keys


def unique_keys_for_item(collection, item):
    if collection == "transfer_history":
        return transfer_history_unique_keys(item)
    field = TACTICAL_UNIQUE_KEYS.get(collection)
    if not field or not isinstance(item, dict) or not item.get(field):
        return []
    return [f"{field}:{item[field]}"]


def valid_finished_score(score):
    # QR-010: a finished match result must carry a resolvable score.  The
    # append path used to persist payloads verbatim, so a client-side
    # MatchStateParser.readScore() failure wrote score:null and the finished
    # outcome was silently lost.  Fail closed on any missing or malformed
    # score before persistence; ints only (bool is excluded).
    if not isinstance(score, dict):
        return False
    home = score.get("home")
    away = score.get("away")
    if type(home) is not int or type(away) is not int:
        return False
    return 0 <= home <= 99 and 0 <= away <= 99


def filter_append_duplicates(collection, existing, incoming):
    existing_keys = set()
    for item in existing:
        existing_keys.update(str(key) for key in unique_keys_for_item(collection, item))
    accepted = []
    skipped = 0
    missing_unique_key = 0
    for item in incoming:
        item_keys = [str(key) for key in unique_keys_for_item(collection, item)]
        if collection in TACTICAL_UNIQUE_KEYS and not item_keys:
            missing_unique_key += 1
        if item_keys and any(key in existing_keys for key in item_keys):
            skipped += 1
            continue
        accepted.append(item)
        existing_keys.update(item_keys)
    return accepted, skipped, missing_unique_key


def build_transfer_history_index(data):
    if not isinstance(data, list):
        return []
    result = []
    for item in data:
        if not isinstance(item, dict):
            continue
        record_type = item.get("recordType") or item.get("eventType")
        if record_type != "completed_transfer":
            continue
        player = item.get("player") if isinstance(item.get("player"), dict) else {}
        transfer = item.get("transfer") if isinstance(item.get("transfer"), dict) else {}
        player_id = player.get("playerId") or item.get("playerId") or ""
        price = transfer.get("price") if transfer.get("price") is not None else item.get("price")
        date_text = transfer.get("dateText") or item.get("dateText") or ""
        date_ts = transfer.get("dateTs") if transfer.get("dateTs") is not None else item.get("dateTs")
        compact = {"recordType": "completed_transfer", "playerId": str(player_id).strip(), "dateText": str(date_text).strip()}
        if price is not None:
            compact["price"] = price
        if date_ts is not None:
            compact["dateTs"] = date_ts
        result.append(compact)
    return result


def load_forum_faq(default=None):
    if default is None:
        default = {"source": "forum_faq", "updated_at": None, "documents": []}
    index_path = os.path.join(FORUM_FAQ_DIR, "index.json")
    if not os.path.exists(index_path):
        return default
    try:
        with open(index_path, "r", encoding="utf-8") as file_handle:
            index_data = json.load(file_handle)
    except (json.JSONDecodeError, UnicodeDecodeError, OSError):
        return default
    result_documents = []
    for doc in index_data.get("documents", []):
        if not isinstance(doc, dict) or not doc.get("file"):
            continue
        normalized = os.path.normpath(doc["file"])
        if normalized.startswith("..") or os.path.isabs(normalized):
            continue
        full_path = os.path.join(FORUM_FAQ_DIR, normalized)
        item = dict(doc)
        item["markdown"] = ""
        if os.path.isfile(full_path):
            with open(full_path, "r", encoding="utf-8") as markdown_file:
                item["markdown"] = markdown_file.read()
        result_documents.append(item)
    return {"source": index_data.get("source", "forum_faq"), "updated_at": index_data.get("updated_at"), "documents": result_documents, "count": len(result_documents)}


def collection_health(collection):
    path = get_file_path(collection)
    result = {"exists": os.path.exists(path), "valid": True, "type": "missing", "count": 0, "fileSize": 0, "duplicateKeys": 0, "missingUniqueKeys": 0, "oldestTimestamp": None, "newestTimestamp": None}
    if not result["exists"]:
        return result
    result["fileSize"] = os.path.getsize(path)
    try:
        data = load_collection(collection, default=[])
    except CollectionCorruptError as error:
        result.update({"valid": False, "type": "corrupt", "error": str(error)})
        return result
    result["type"] = "list" if isinstance(data, list) else "dict" if isinstance(data, dict) else type(data).__name__
    result["count"] = count_items(data)
    if not isinstance(data, list):
        return result
    seen = set()
    timestamps = []
    for item in data:
        keys = unique_keys_for_item(collection, item)
        if collection in TACTICAL_UNIQUE_KEYS and not keys:
            result["missingUniqueKeys"] += 1
        for key in keys:
            if key in seen:
                result["duplicateKeys"] += 1
            seen.add(key)
        if isinstance(item, dict):
            for field in ("ts", "parsedAt", "collectedAt", "dateTs"):
                value = item.get(field)
                if isinstance(value, (int, float)):
                    timestamps.append(int(value))
                    break
    if timestamps:
        result["oldestTimestamp"] = min(timestamps)
        result["newestTimestamp"] = max(timestamps)
    return result


@app.errorhandler(413)
def handle_payload_too_large(error):
    return jsonify({
        "error": "Request body exceeds the configured limit",
        "kind": "payload_too_large",
        "limitBytes": app.config["MAX_CONTENT_LENGTH"]
    }), 413


@app.errorhandler(CollectionCorruptError)
def handle_collection_corruption(error):
    app.logger.error("collection corruption detected: %s", error)
    return jsonify({"error": "Collection data is corrupt", "kind": "collection_corrupt"}), 500


@app.route("/api/advisor", methods=["POST"])
def api_advisor():
    """LLM second opinion (specs/434-llm-tactical-advisor). Advisory only."""
    if not check_token():
        return jsonify({"error": "Unauthorized"}), 401
    data = request.get_json(silent=True)
    if data is None:
        return jsonify({"error": "No JSON"}), 400
    response, status = advisor.handle_advisor_request(data, DATA_DIR, read_knowledge_pack)
    # Ф2c (#441): race repair — a finished result may land while the provider
    # is thinking (the advice record is appended after the provider call).
    # read_results_index is stat-guarded, so an unchanged results file costs
    # one os.stat; evaluation repair never fails the advice response.  The
    # index is read INSIDE the eval-pass guard so a concurrent background
    # refresh cannot interleave a newer winner between the read and the
    # materialize (which would regress the evaluation to the older one).
    try:
        with _RESULTS_EVAL_PASS_LOCK:
            advisor.materialize_evaluations(DATA_DIR, read_results_index())
    except Exception as error:
        app.logger.warning("advisor post-consultation evaluation failed: %s", error)
    return jsonify(response), status


@app.route("/api/advisor_apply", methods=["POST"])
def api_advisor_apply():
    """Apply-event reporting for advisor advice (specs/441, Ф2a).

    Body: {"adviceId": str, "ok": bool}. Updates the advisor log record
    found by id with {"apply": {"ok": bool, "at": iso8601}}. Honest codes:
    unknown id -> 404, malformed body -> 400, persistence failure -> 500.
    """
    if not check_token():
        return jsonify({"error": "Unauthorized"}), 401
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "No JSON"}), 400
    advice_id = data.get("adviceId")
    ok = data.get("ok")
    if not isinstance(advice_id, str) or not advice_id.strip() or not isinstance(ok, bool):
        return jsonify({"error": "Invalid payload"}), 400
    # Cap the id length before the lock-protected log scan: real ids are
    # uuid4().hex (32 chars); anything longer is malformed, not "unknown".
    if len(advice_id) > 128:
        return jsonify({"error": "Invalid payload"}), 400
    result = advisor.update_log_record_apply(DATA_DIR, advice_id.strip(), ok)
    if result == "updated":
        return jsonify({"ok": True}), 200
    if result == "not_found":
        return jsonify({"error": "Unknown adviceId"}), 404
    return jsonify({"error": "Failed to persist apply event"}), 500


@app.route("/api/forum_faq", methods=["GET"])
def api_forum_faq():
    if not check_token():
        return jsonify({"error": "Unauthorized"}), 401
    return jsonify(load_forum_faq())


@app.route("/api/<collection>", methods=["GET"])
def api_get(collection):
    if not check_token():
        return jsonify({"error": "Unauthorized"}), 401
    if not is_valid_collection(collection):
        return jsonify({"error": "Invalid collection"}), 400
    with collection_lock(collection):
        data = load_collection(collection, default=[] if collection in TACTICAL_UNIQUE_KEYS or collection == "transfer_history" else {})
    if collection == "transfer_history" and request.args.get("view") == "index":
        return jsonify(build_transfer_history_index(data))
    return jsonify(data)


@app.route("/api/<collection>", methods=["POST"])
def api_post(collection):
    if not check_token():
        return jsonify({"error": "Unauthorized"}), 401
    if not is_valid_collection(collection):
        return jsonify({"error": "Invalid collection"}), 400
    data = request.get_json(silent=True)
    if data is None:
        return jsonify({"error": "No JSON"}), 400
    mode = request.args.get("mode", "replace")
    refresh_start = False
    append_response = None
    with collection_lock(collection):
        if mode == "append":
            existing = load_collection(collection, default=[])
            if not isinstance(existing, list):
                return jsonify({"error": "Append requires list collection", "kind": "collection_type"}), 409
            received = len(data) if isinstance(data, list) else 1
            incoming = data if isinstance(data, list) else [data]
            # QR-001: reject missing tactical identity before persistence.
            # Fail closed: no partial writes when any incoming record lacks
            # the configured unique key for a tactical collection.
            if collection in TACTICAL_UNIQUE_KEYS:
                missing_unique_key = sum(1 for item in incoming if not unique_keys_for_item(collection, item))
                if missing_unique_key:
                    return jsonify({
                        "error": "Tactical append requires the configured unique key",
                        "kind": "missing_unique_key",
                        "collection": collection,
                        "missingUniqueKey": missing_unique_key,
                        "received": received
                    }), 400
            # QR-010: finished match results must carry a valid score.  Reject
            # the whole request fail-closed before any persistence, mirroring
            # the missing_unique_key 400 path.  Only match_results_v2 finished
            # records are subject to this contract; snapshots and non-finished
            # match_results stay untouched.
            if collection == "match_results_v2":
                invalid_finished_score = sum(
                    1 for item in incoming
                    if isinstance(item, dict)
                    and item.get("status") == "finished"
                    and not valid_finished_score(item.get("score"))
                )
                if invalid_finished_score:
                    return jsonify({
                        "error": "Finished match result requires a valid score",
                        "kind": "invalid_finished_score",
                        "collection": collection,
                        "invalidFinishedScore": invalid_finished_score,
                        "received": received
                    }), 422
            accepted, skipped_duplicates, missing_unique_key = filter_append_duplicates(collection, existing, incoming)
            existing.extend(accepted)
            save_collection(collection, existing)
            # Ф2c (#441): primary evaluation trigger — a finished result lands
            # here.  Runs even for duplicate-only appends to repair an earlier
            # evaluation write failure; never changes this response.  The
            # snapshot is registered while the collection lock is still held,
            # so its signature identifies exactly the file just saved; it is
            # materialized by the worker after this lock is released.
            if collection == RESULTS_COLLECTION:
                refresh_start = _register_results_refresh(results_file_signature(), existing)
            append_response = jsonify({
                "status": "appended", "collection": collection, "received": received,
                "added": len(accepted), "skippedDuplicates": skipped_duplicates,
                "missingUniqueKey": missing_unique_key, "count": len(existing)
            })
        elif mode == "replace":
            save_collection(collection, data)
            return jsonify({"status": "saved", "collection": collection, "count": count_items(data)})
        elif mode == "merge":
            if collection != "tactics" or not isinstance(data, dict):
                return jsonify({"error": "Merge is supported only for tactics objects"}), 400
            existing = load_collection(collection, default={})
            if not isinstance(existing, dict):
                return jsonify({"error": "Tactics collection is not an object", "kind": "collection_type"}), 409
            existing.update(data)
            save_collection(collection, existing)
            return jsonify({"status": "merged", "collection": collection, "updated": len(data), "count": len(existing)})
        elif mode == "delete-key":
            if collection != "tactics" or not isinstance(data, dict) or not data.get("key"):
                return jsonify({"error": "delete-key requires a tactics key"}), 400
            existing = load_collection(collection, default={})
            removed = existing.pop(str(data["key"]), None) is not None
            save_collection(collection, existing)
            return jsonify({"status": "deleted" if removed else "not_found", "collection": collection, "key": str(data["key"]), "count": len(existing)})
        else:
            return jsonify({"error": "Invalid mode"}), 400
    if refresh_start:
        _start_results_refresh_worker()
    return append_response


@app.route("/api/analysis", methods=["GET"])
def api_analysis():
    if not check_token():
        return jsonify({"error": "Unauthorized"}), 401
    stats = {}
    all_game_ids = set()
    overall_status = "ok"
    for collection in list_collections():
        with collection_lock(collection):
            health = collection_health(collection)
            stats[collection] = health
            if not health.get("valid", True):
                overall_status = "degraded"
                continue
            try:
                data = load_collection(collection, default=[])
            except CollectionCorruptError:
                overall_status = "degraded"
                continue
        if isinstance(data, list):
            for item in data:
                if isinstance(item, dict) and item.get("gameId"):
                    all_game_ids.add(str(item["gameId"]))
        elif isinstance(data, dict) and data.get("gameId"):
            all_game_ids.add(str(data["gameId"]))
    # #441: surface the configured advisor model on demand. Additive and
    # failure-isolated: a config read problem must never fail this endpoint,
    # and the API key half of get_config() is discarded (never serialized).
    advisor_model = None
    try:
        _, advisor_model = advisor.get_config()
    except Exception:
        advisor_model = None
    return jsonify({
        "status": overall_status,
        "games": len(all_game_ids),
        "collections": stats,
        "serverTime": int(time.time()),
        "advisor": {"model": advisor_model, "service": "OpenRouter"},
    })


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000)
