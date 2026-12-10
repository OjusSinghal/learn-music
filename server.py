#!/usr/bin/env python3
"""
Music Learner - Local Server
Serves static web files, manages song library, and provides MIDI/Sheet parsing endpoints.
"""

import http.server
import socketserver
import os
import json
import urllib.parse
import mimetypes
import struct
import io
import cgi
import base64
import zipfile
import time
import subprocess
import sys
import re
import threading
import datetime
import math

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SONGS_DIR = os.path.join(BASE_DIR, "songs_data")
DATASET_DIR = os.path.join(BASE_DIR, "audio_dataset")
SAMPLES_DIR = os.path.join(DATASET_DIR, "samples")
MANIFEST_PATH = os.path.join(DATASET_DIR, "manifest.json")

# Dedicated Ukulele dataset directories (strictly isolated from Piano audio_dataset/samples/)
UKULELE_DATASET_DIR = os.path.join(DATASET_DIR, "ukulele")
UKULELE_SAMPLES_DIR = os.path.join(UKULELE_DATASET_DIR, "samples")
UKULELE_MANIFEST_PATH = os.path.join(UKULELE_DATASET_DIR, "manifest.json")
UKULELE_PROFILE_PATH = os.path.join(UKULELE_DATASET_DIR, "calibrated_profile.json")

# Dedicated Vocal dataset directories (strictly isolated from Piano & Ukulele datasets)
VOCAL_DATASET_DIR = os.path.join(DATASET_DIR, "vocal")
VOCAL_SAMPLES_DIR = os.path.join(VOCAL_DATASET_DIR, "samples")
VOCAL_MANIFEST_PATH = os.path.join(VOCAL_DATASET_DIR, "manifest.json")
VOCAL_PROFILE_PATH = os.path.join(VOCAL_DATASET_DIR, "calibrated_profile.json")

# Dedicated Guitar dataset directories (strictly isolated from Piano, Ukulele & Vocal datasets)
GUITAR_DATASET_DIR = os.path.join(DATASET_DIR, "guitar")
GUITAR_SAMPLES_DIR = os.path.join(GUITAR_DATASET_DIR, "samples")
GUITAR_MANIFEST_PATH = os.path.join(GUITAR_DATASET_DIR, "manifest.json")
GUITAR_PROFILE_PATH = os.path.join(GUITAR_DATASET_DIR, "calibrated_profile.json")
CALIBRATE_GUITAR_SCRIPT = os.path.join(BASE_DIR, "scripts", "calibrate_guitar.py")

# Last-completed-session practice recordings (audio WAV + synchronized telemetry JSON per lesson/song)
SESSION_RECORDINGS_DIR = os.path.join(BASE_DIR, "session_recordings")
SESSION_INDEX_PATH = os.path.join(SESSION_RECORDINGS_DIR, "index.json")
SESSION_INDEX_LOCK = threading.Lock()

# Bundled real-song backing assets, SoundFonts, vendored worklets & optional local BYO packs (gitignored)
AUDIO_BACKING_DIR = os.path.join(BASE_DIR, "audio_backing")
AUDIO_BACKING_DEMOS_DIR = os.path.join(AUDIO_BACKING_DIR, "demos")
AUDIO_BACKING_L1_L2_DIR = os.path.join(AUDIO_BACKING_DIR, "l1_l2")
AUDIO_BACKING_L3_L4_DIR = os.path.join(AUDIO_BACKING_DIR, "l3_l4")
CURRICULUM_BACKING_BATCHES = ("l1_l2", "l3_l4", "l5_l6", "l7_l8", "l9")
SOUNDFONTS_DIR = os.path.join(BASE_DIR, "assets", "soundfonts")
JS_VENDOR_DIR = os.path.join(BASE_DIR, "js", "vendor")
AUDIO_PACKS_DIR = os.path.join(BASE_DIR, "audio_packs")

# Per-session learning feedback store (user log file is gitignored; README.md documents schema)
LEARNING_FEEDBACK_DIR = os.path.join(BASE_DIR, "learning_feedback")
FEEDBACK_LOG_PATH = os.path.join(LEARNING_FEEDBACK_DIR, "feedback_log.json")
FEEDBACK_LOCK = threading.Lock()
FEEDBACK_SCHEMA_VERSION = 1
FEEDBACK_MAX_COMMENT_CHARS = 4000
FEEDBACK_MAX_TAGS = 12
FEEDBACK_MAX_TAG_CHARS = 48
VALID_INSTRUMENTS = ("piano", "ukulele", "guitar", "vocal")

STREAM_CHUNK_BYTES = 64 * 1024  # 64 KB streaming chunks (zero full-file RAM spikes)
IMMUTABLE_CACHE_CONTROL = "public, max-age=86400"
DEMO_AUDIO_EXTS = (".m4a", ".mp3", ".opus", ".ogg", ".webm", ".aac", ".wav")
SOUNDFONT_EXTS = (".sf3", ".sf2")


def _utc_now_iso_ms():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _sanitize_session_instrument(raw):
    val = str(raw or "").strip().lower()
    if val in ("ukulele", "vocal", "guitar"):
        return val
    return "piano"


def _sanitize_session_id(raw):
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(raw or "session").strip()).strip("_")[:96]
    return cleaned or "session"


MAX_FILE_STEM_CHARS = 96
RESERVED_METRIC_KEYS = frozenset({
    "accuracy",
    "tempoMultiplier",
    "stars",
    "practiceMode",
    "playAlongEnabled",
    "backingEnabled",
    "vocalEnabled",
    "completed",
})


def _sanitize_song_id(raw):
    base = str(raw or "").strip().replace("\\", "/").split("/")[-1]
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", base).lstrip(".")[:MAX_FILE_STEM_CHARS]
    if not cleaned or cleaned in (".", ".."):
        return f"song_{os.urandom(4).hex()}"
    return cleaned


def _sanitize_sample_filename(raw_filename, fallback_stem, default_prefix=""):
    fb_base = str(fallback_stem or "").strip().replace("\\", "/").split("/")[-1]
    fb_clean = re.sub(r"[^a-zA-Z0-9._-]+", "_", fb_base)
    if fb_clean.lower().endswith(".wav"):
        fb_clean = fb_clean[:-4]
    fb_clean = fb_clean.lstrip(".")[:MAX_FILE_STEM_CHARS]
    if not fb_clean or fb_clean in (".", ".."):
        fb_clean = f"{default_prefix}sample_{int(time.time())}"

    raw_str = str(raw_filename or "").strip()
    base = raw_str.replace("\\", "/").split("/")[-1]
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", base)
    if cleaned.lower().endswith(".wav"):
        cleaned = cleaned[:-4]
    stem = cleaned.lstrip(".")[:MAX_FILE_STEM_CHARS]
    if not stem or stem in (".", ".."):
        stem = fb_clean
    return f"{stem}.wav"


def _ensure_under_dir(base_dir, filename):
    base_real = os.path.realpath(base_dir)
    target_real = os.path.realpath(os.path.join(base_real, filename))
    if target_real == base_real or not target_real.startswith(base_real + os.sep):
        raise ValueError("Invalid path")
    return target_real


def _atomic_write_bytes(path, data_bytes):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp_path = f"{path}.{threading.get_ident()}.tmp"
    try:
        with open(tmp_path, "wb") as f:
            f.write(data_bytes)
        os.replace(tmp_path, path)
    except Exception:
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except Exception:
            pass
        raise


def _sanitize_feedback_id(raw):
    if raw is None or isinstance(raw, bool):
        return None
    if not isinstance(raw, str):
        return None
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", raw.strip()).strip("_")[:96]
    return cleaned or None


def _sanitize_short_text(raw, max_len):
    if raw is None or isinstance(raw, bool):
        return None
    if not isinstance(raw, str):
        return None
    cleaned = raw.replace("\x00", "").replace("\r\n", " ").replace("\r", " ").replace("\n", " ").strip()
    if not cleaned:
        return None
    return cleaned[:max_len]


def _sanitize_feedback_tags(raw_tags):
    if not isinstance(raw_tags, list):
        return []
    out = []
    seen = set()
    for item in raw_tags:
        if not isinstance(item, str):
            continue
        cleaned = re.sub(r"\s+", " ", item.replace("\x00", "")).strip()[:FEEDBACK_MAX_TAG_CHARS]
        if not cleaned or cleaned in seen:
            continue
        seen.add(cleaned)
        out.append(cleaned)
        if len(out) >= FEEDBACK_MAX_TAGS:
            break
    return out


def _sanitize_level_number(raw):
    if raw is None or isinstance(raw, bool):
        return None
    if isinstance(raw, int):
        return raw if 0 <= raw <= 99 else None
    if isinstance(raw, str):
        s = raw.strip()
        if s.isdigit():
            val = int(s)
            return val if 0 <= val <= 99 else None
    return None


def _sanitize_session_metrics(raw_metrics):
    if not isinstance(raw_metrics, dict):
        return {}
    clean = {}
    float_specs = (("accuracy", 2), ("tempoMultiplier", 3))
    for key, digits in float_specs:
        if key in raw_metrics:
            val = raw_metrics[key]
            if isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val)):
                clean[key] = round(float(val), digits)
    if "stars" in raw_metrics:
        val = raw_metrics["stars"]
        if isinstance(val, int) and not isinstance(val, bool):
            clean["stars"] = val
    if "practiceMode" in raw_metrics:
        mode = _sanitize_short_text(raw_metrics["practiceMode"], 32)
        if mode is not None:
            clean["practiceMode"] = mode
    for bkey in ("playAlongEnabled", "backingEnabled", "vocalEnabled", "completed"):
        if bkey in raw_metrics and isinstance(raw_metrics[bkey], bool):
            clean[bkey] = raw_metrics[bkey]
    # Preserve additional safe scalar metrics (up to 24 keys total), never bypassing reserved-key validation
    for k, v in raw_metrics.items():
        if len(clean) >= 24:
            break
        if not isinstance(k, str) or k in RESERVED_METRIC_KEYS or k in clean:
            continue
        safe_k = re.sub(r"[^a-zA-Z0-9_.-]+", "_", k.strip())[:48]
        if not safe_k or safe_k in RESERVED_METRIC_KEYS or safe_k in clean:
            continue
        if v is None or isinstance(v, bool):
            clean[safe_k] = v
        elif isinstance(v, int):
            clean[safe_k] = v
        elif isinstance(v, float) and math.isfinite(v):
            clean[safe_k] = round(v, 4)
        elif isinstance(v, str):
            clean[safe_k] = v.replace("\x00", "").strip()[:128]
    return clean


def _sanitize_feedback_round(raw):
    if isinstance(raw, bool) or raw is None:
        return 1
    if isinstance(raw, int):
        return raw if raw >= 1 else 1
    try:
        parsed = int(str(raw).strip())
        return parsed if parsed >= 1 else 1
    except Exception:
        return 1


def _sanitize_feedback_cleared_at(raw):
    if not isinstance(raw, str):
        return None
    cleaned = raw.replace("\x00", "").strip()[:64]
    return cleaned or None


def _load_feedback_log():
    if os.path.isfile(FEEDBACK_LOG_PATH):
        try:
            with open(FEEDBACK_LOG_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and isinstance(data.get("entries"), list):
                entries = [e for e in data["entries"] if isinstance(e, dict)]
                return {
                    "version": FEEDBACK_SCHEMA_VERSION,
                    "round": _sanitize_feedback_round(data.get("round")),
                    "clearedAt": _sanitize_feedback_cleared_at(data.get("clearedAt")),
                    "updatedAt": data.get("updatedAt"),
                    "entries": entries,
                }
        except Exception:
            pass
    return {
        "version": FEEDBACK_SCHEMA_VERSION,
        "round": 1,
        "clearedAt": None,
        "updatedAt": None,
        "entries": [],
    }


def _compute_feedback_summary(entries):
    rated_sum = 0
    rated_count = 0
    inst_stats = {}
    level_stats = {}
    tag_counts = {}

    for entry in entries:
        raw_rating = entry.get("rating")
        valid_rating = (
            raw_rating
            if isinstance(raw_rating, int) and not isinstance(raw_rating, bool) and 1 <= raw_rating <= 5
            else None
        )
        if valid_rating is not None:
            rated_sum += valid_rating
            rated_count += 1

        inst = entry.get("instrument") or "piano"
        ist = inst_stats.setdefault(inst, {"count": 0, "ratedCount": 0, "sum": 0})
        ist["count"] += 1
        if valid_rating is not None:
            ist["ratedCount"] += 1
            ist["sum"] += valid_rating

        lvl = entry.get("levelNumber")
        if isinstance(lvl, int) and not isinstance(lvl, bool):
            lkey = str(lvl)
            lst = level_stats.setdefault(lkey, {"count": 0, "ratedCount": 0, "sum": 0})
            lst["count"] += 1
            if valid_rating is not None:
                lst["ratedCount"] += 1
                lst["sum"] += valid_rating

        tags = entry.get("tags")
        if isinstance(tags, list):
            for tag in tags:
                if isinstance(tag, str) and tag.strip():
                    t = tag.strip()
                    tag_counts[t] = tag_counts.get(t, 0) + 1

    by_instrument = {}
    ordered_insts = list(VALID_INSTRUMENTS) + sorted(k for k in inst_stats.keys() if k not in VALID_INSTRUMENTS)
    for inst in ordered_insts:
        if inst not in inst_stats:
            continue
        st = inst_stats[inst]
        by_instrument[inst] = {
            "count": st["count"],
            "ratedCount": st["ratedCount"],
            "avgRating": round(st["sum"] / st["ratedCount"], 2) if st["ratedCount"] > 0 else None,
        }

    by_level = {}
    for lkey in sorted(level_stats.keys(), key=lambda s: int(s) if s.isdigit() else 9999):
        st = level_stats[lkey]
        by_level[lkey] = {
            "count": st["count"],
            "ratedCount": st["ratedCount"],
            "avgRating": round(st["sum"] / st["ratedCount"], 2) if st["ratedCount"] > 0 else None,
        }

    top_tags = {}
    for tag, cnt in sorted(tag_counts.items(), key=lambda kv: (-kv[1], kv[0])):
        top_tags[tag] = cnt

    return {
        "averageRating": round(rated_sum / rated_count, 2) if rated_count > 0 else None,
        "ratedCount": rated_count,
        "byInstrument": by_instrument,
        "byLevel": by_level,
        "topTags": top_tags,
    }


def _filter_feedback_entries(entries, instrument=None, level=None, lesson_id=None, part_id=None):
    ordered = list(entries)
    ordered.sort(key=lambda e: (str(e.get("timestamp") or ""), str(e.get("id") or "")), reverse=True)

    inst_q = str(instrument).strip().lower() if instrument is not None and str(instrument).strip() else None
    lesson_q = str(lesson_id).strip() if lesson_id is not None and str(lesson_id).strip() else None
    part_q = str(part_id).strip() if part_id is not None and str(part_id).strip() else None

    has_level_q = level is not None and str(level).strip() != ""
    level_int = None
    if has_level_q:
        try:
            level_int = int(str(level).strip())
        except ValueError:
            return []

    filtered = []
    for entry in ordered:
        if inst_q is not None and str(entry.get("instrument") or "").strip().lower() != inst_q:
            continue
        if has_level_q:
            elvl = entry.get("levelNumber")
            if not (isinstance(elvl, int) and not isinstance(elvl, bool) and elvl == level_int):
                continue
        if lesson_q is not None and str(entry.get("lessonId") or "").strip() != lesson_q:
            continue
        if part_q is not None and str(entry.get("partId") or "").strip() != part_q:
            continue
        filtered.append(entry)
    return filtered


def _save_feedback_entry(payload):
    if not isinstance(payload, dict):
        raise ValueError("Feedback payload must be a JSON object")

    raw_rating = payload.get("rating")
    if raw_rating is None:
        rating = None
    elif isinstance(raw_rating, bool) or not isinstance(raw_rating, int) or not (1 <= raw_rating <= 5):
        raise ValueError("rating must be an integer between 1 and 5")
    else:
        rating = raw_rating

    raw_comment = payload.get("comment")
    if raw_comment is None:
        comment = ""
    elif not isinstance(raw_comment, str):
        raise ValueError("comment must be a string")
    else:
        comment = (
            raw_comment.replace("\x00", "")
            .replace("\r\n", "\n")
            .replace("\r", "\n")
            .strip()[:FEEDBACK_MAX_COMMENT_CHARS]
        )

    if rating is None and not comment:
        raise ValueError("Provide a rating (1-5) or a non-empty written comment")

    now_iso = _utc_now_iso_ms()
    client_id = _sanitize_feedback_id(payload.get("id"))
    entry_id = client_id or f"fb_{int(time.time() * 1000)}_{os.urandom(4).hex()}"

    instrument = _sanitize_session_instrument(payload.get("instrument"))
    level_num = _sanitize_level_number(
        payload.get("levelNumber") if "levelNumber" in payload else payload.get("level")
    )
    lesson_id = _sanitize_short_text(payload.get("lessonId"), 128)
    lesson_title = _sanitize_short_text(payload.get("lessonTitle"), 200)
    part_id = _sanitize_short_text(payload.get("partId"), 128)
    part_type = _sanitize_short_text(payload.get("partType"), 64)
    is_instrumental = bool(payload["isInstrumental"]) if isinstance(payload.get("isInstrumental"), bool) else False
    tags = _sanitize_feedback_tags(payload.get("tags"))
    metrics = _sanitize_session_metrics(payload.get("sessionMetrics"))

    optional_part_title = _sanitize_short_text(payload.get("partTitle"), 200)
    optional_song_id = _sanitize_short_text(payload.get("songId"), 128)
    optional_source = _sanitize_short_text(payload.get("source"), 64)

    with FEEDBACK_LOCK:
        log_data = _load_feedback_log()
        log_round = _sanitize_feedback_round(log_data.get("round"))
        cleared_at = _sanitize_feedback_cleared_at(log_data.get("clearedAt"))
        entries = list(log_data.get("entries", []))
        existing_idx = next((i for i, e in enumerate(entries) if e.get("id") == entry_id), None)
        created_ts = (
            entries[existing_idx].get("timestamp")
            if existing_idx is not None and isinstance(entries[existing_idx].get("timestamp"), str) and entries[existing_idx].get("timestamp")
            else now_iso
        )

        entry = {
            "id": entry_id,
            "timestamp": created_ts,
            "updatedAt": now_iso,
            "instrument": instrument,
            "levelNumber": level_num,
            "lessonId": lesson_id,
            "lessonTitle": lesson_title,
            "partId": part_id,
            "partType": part_type,
            "isInstrumental": is_instrumental,
            "rating": rating,
            "tags": tags,
            "comment": comment,
            "sessionMetrics": metrics,
        }
        if optional_part_title is not None:
            entry["partTitle"] = optional_part_title
        if optional_song_id is not None:
            entry["songId"] = optional_song_id
        if optional_source is not None:
            entry["source"] = optional_source

        if existing_idx is not None:
            entries[existing_idx] = entry
        else:
            entries.insert(0, entry)

        entries.sort(key=lambda e: (str(e.get("timestamp") or ""), str(e.get("id") or "")), reverse=True)
        updated_log = {
            "version": FEEDBACK_SCHEMA_VERSION,
            "round": log_round,
            "clearedAt": cleared_at,
            "updatedAt": now_iso,
            "entries": entries,
        }
        _atomic_write_bytes(
            FEEDBACK_LOG_PATH,
            json.dumps(updated_log, indent=2, ensure_ascii=False).encode("utf-8"),
        )
        total_count = len(entries)

    return {
        "ok": True,
        "round": log_round,
        "clearedAt": cleared_at,
        "entry": entry,
        "totalCount": total_count,
    }


def _query_feedback(instrument=None, level=None, lesson_id=None, part_id=None, include_exported_at=False):
    with FEEDBACK_LOCK:
        log_data = _load_feedback_log()
        log_round = _sanitize_feedback_round(log_data.get("round"))
        cleared_at = _sanitize_feedback_cleared_at(log_data.get("clearedAt"))
        all_entries = list(log_data.get("entries", []))
    filtered = _filter_feedback_entries(
        all_entries,
        instrument=instrument,
        level=level,
        lesson_id=lesson_id,
        part_id=part_id,
    )
    summary = _compute_feedback_summary(filtered)
    resp = {
        "ok": True,
        "version": FEEDBACK_SCHEMA_VERSION,
        "round": log_round,
        "clearedAt": cleared_at,
        "count": len(filtered),
        "totalCount": len(all_entries),
        "summary": summary,
        "entries": filtered,
    }
    if include_exported_at:
        resp["exportedAt"] = _utc_now_iso_ms()
    return resp


def _load_session_index():
    if os.path.exists(SESSION_INDEX_PATH):
        try:
            with open(SESSION_INDEX_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and isinstance(data.get("recordings"), list):
                return data
        except Exception:
            pass
    return {"recordings": [], "updated_at": None}

os.makedirs(SONGS_DIR, exist_ok=True)
os.makedirs(SAMPLES_DIR, exist_ok=True)

# Ensure proper MIME types (mirrored 1:1 in Android LocalAppServer.kt)
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("audio/midi", ".mid")
mimetypes.add_type("audio/midi", ".midi")
mimetypes.add_type("application/xml", ".musicxml")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("audio/wav", ".wav")
mimetypes.add_type("audio/mp4", ".m4a")
mimetypes.add_type("audio/mpeg", ".mp3")
mimetypes.add_type("audio/ogg", ".opus")
mimetypes.add_type("audio/ogg", ".ogg")
mimetypes.add_type("audio/webm", ".webm")
mimetypes.add_type("audio/aac", ".aac")
mimetypes.add_type("application/octet-stream", ".sf3")
mimetypes.add_type("application/octet-stream", ".sf2")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/markdown", ".md")
mimetypes.add_type("text/plain", ".txt")

EXPLICIT_MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".mid": "audio/midi",
    ".midi": "audio/midi",
    ".musicxml": "application/xml; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".opus": "audio/ogg",
    ".ogg": "audio/ogg",
    ".webm": "audio/webm",
    ".aac": "audio/aac",
    ".sf3": "application/octet-stream",
    ".sf2": "application/octet-stream",
    ".wasm": "application/wasm",
    ".woff2": "font/woff2",
    ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
}


def _guess_media_mime(path):
    lower = str(path or "").lower()
    ext = os.path.splitext(lower)[1]
    if ext in EXPLICIT_MIME_TYPES:
        return EXPLICIT_MIME_TYPES[ext]
    guessed = mimetypes.guess_type(lower)[0]
    return guessed or "application/octet-stream"


def _has_path_traversal(raw_rel):
    if raw_rel is None:
        return True
    decoded = urllib.parse.unquote(raw_rel)
    if "\x00" in decoded or "\\" in decoded or decoded.startswith("/"):
        return True
    for seg in decoded.split("/"):
        if seg in ("..", "."):
            return True
    return False


def _safe_resolve_under(base_dir, rel_path):
    """
    Strictly resolves `rel_path` beneath `base_dir` via realpath prefix check.
    Returns (resolved_path, is_traversal_violation).
    """
    if _has_path_traversal(rel_path):
        return None, True
    decoded = urllib.parse.unquote(rel_path).strip("/")
    if not decoded:
        return None, False
    base_real = os.path.realpath(base_dir)
    candidate_real = os.path.realpath(os.path.join(base_real, decoded))
    if candidate_real == base_real or not candidate_real.startswith(base_real + os.sep):
        return None, True
    return candidate_real, False


def _list_backing_packs():
    """Returns JSON inventory of bundled demo assets, L1-L2 curriculum tracks, SoundFonts, and local BYO packs."""
    demos = []
    if os.path.isdir(AUDIO_BACKING_DEMOS_DIR):
        for fname in sorted(os.listdir(AUDIO_BACKING_DEMOS_DIR)):
            if fname.startswith(".") or fname.endswith(".tmp"):
                continue
            fpath = os.path.join(AUDIO_BACKING_DEMOS_DIR, fname)
            if os.path.isfile(fpath) and fname.lower().endswith(DEMO_AUDIO_EXTS):
                demos.append({
                    "filename": fname,
                    "url": f"/audio_backing/demos/{fname}",
                    "mimeType": _guess_media_mime(fname),
                    "sizeBytes": os.path.getsize(fpath),
                })

    l1_l2 = []
    l3_l4 = []
    curriculum_tracks = []
    for batch_name in CURRICULUM_BACKING_BATCHES:
        batch_dir = os.path.join(AUDIO_BACKING_DIR, batch_name)
        if not os.path.isdir(batch_dir):
            continue
        for fname in sorted(os.listdir(batch_dir)):
            if fname.startswith(".") or fname.endswith(".tmp"):
                continue
            fpath = os.path.join(batch_dir, fname)
            if os.path.isfile(fpath) and fname.lower().endswith(DEMO_AUDIO_EXTS):
                entry = {
                    "filename": fname,
                    "url": f"/audio_backing/{batch_name}/{fname}",
                    "mimeType": _guess_media_mime(fname),
                    "sizeBytes": os.path.getsize(fpath),
                }
                if batch_name == "l1_l2":
                    l1_l2.append(dict(entry))
                elif batch_name == "l3_l4":
                    l3_l4.append(dict(entry))
                curriculum_tracks.append({
                    "batch": batch_name,
                    **entry,
                })

    soundfonts = []
    if os.path.isdir(SOUNDFONTS_DIR):
        for fname in sorted(os.listdir(SOUNDFONTS_DIR)):
            if fname.startswith("."):
                continue
            fpath = os.path.join(SOUNDFONTS_DIR, fname)
            if os.path.isfile(fpath) and fname.lower().endswith(SOUNDFONT_EXTS):
                soundfonts.append({
                    "filename": fname,
                    "url": f"/assets/soundfonts/{fname}",
                    "mimeType": _guess_media_mime(fname),
                    "sizeBytes": os.path.getsize(fpath),
                })

    packs = []
    if os.path.isdir(AUDIO_PACKS_DIR):
        for pack_id in sorted(os.listdir(AUDIO_PACKS_DIR)):
            if pack_id.startswith("."):
                continue
            pack_dir = os.path.join(AUDIO_PACKS_DIR, pack_id)
            if not os.path.isdir(pack_dir):
                continue
            manifest_data = None
            for mname in ("pack_manifest.json", "pack.json", "manifest.json"):
                mpath = os.path.join(pack_dir, mname)
                if os.path.isfile(mpath):
                    try:
                        with open(mpath, "r", encoding="utf-8") as mf:
                            parsed_manifest = json.load(mf)
                        if isinstance(parsed_manifest, dict):
                            manifest_data = parsed_manifest
                            break
                    except Exception:
                        pass
            files = []
            total_bytes = 0
            for root, dirs, fnames in os.walk(pack_dir):
                dirs[:] = sorted(d for d in dirs if not d.startswith("."))
                for fname in sorted(fnames):
                    if fname.startswith(".") or fname.endswith(".tmp"):
                        continue
                    fpath = os.path.join(root, fname)
                    if not os.path.isfile(fpath):
                        continue
                    rel_file = os.path.relpath(fpath, pack_dir).replace(os.sep, "/")
                    fsize = os.path.getsize(fpath)
                    total_bytes += fsize
                    encoded_pack_id = urllib.parse.quote(pack_id, safe="")
                    encoded_rel = "/".join(urllib.parse.quote(seg, safe="") for seg in rel_file.split("/"))
                    files.append({
                        "filename": rel_file,
                        "url": f"/audio_packs/{encoded_pack_id}/{encoded_rel}",
                        "mimeType": _guess_media_mime(fname),
                        "sizeBytes": fsize,
                    })
            pack_entry = {
                "id": pack_id,
                "title": manifest_data.get("title") if (manifest_data and manifest_data.get("title")) else pack_id,
                "source": manifest_data.get("source") if (manifest_data and manifest_data.get("source")) else "local",
                "fileCount": len(files),
                "totalBytes": total_bytes,
                "files": files,
            }
            if manifest_data is not None:
                pack_entry["manifest"] = manifest_data
            packs.append(pack_entry)

    return {
        "demos": demos,
        "total_demos": len(demos),
        "l1_l2": l1_l2,
        "total_l1_l2": len(l1_l2),
        "l3_l4": l3_l4,
        "total_l3_l4": len(l3_l4),
        "curriculum_tracks": curriculum_tracks,
        "total_curriculum_tracks": len(curriculum_tracks),
        "soundfonts": soundfonts,
        "packs": packs,
        "total_packs": len(packs),
        "packs_dir": AUDIO_PACKS_DIR,
    }


class ServerFingeringEngine:
    """
    Pure-Python mirror of js/engine/fingering.js (Parncutt/Jacobs/Nakamura 2nd-Order Viterbi DP).
    Ensures server-parsed MIDI and persisted catalog songs in songs_data/ always carry
    ergonomic hand, finger (1..5), fingerLabel ("T", "1".."4"), and fingerColor.
    """
    FINGER_PALETTE = {
        1: {"finger": 1, "diagramLabel": "T", "name": "Thumb",  "primary": "#48A870"},
        2: {"finger": 2, "diagramLabel": "1", "name": "Index",  "primary": "#F0C830"},
        3: {"finger": 3, "diagramLabel": "2", "name": "Middle", "primary": "#6848F8"},
        4: {"finger": 4, "diagramLabel": "3", "name": "Ring",   "primary": "#4090F8"},
        5: {"finger": 5, "diagramLabel": "4", "name": "Pinky",  "primary": "#E86078"},
    }
    OCTAVE_WHITE_POS = [0.0, 0.58, 1.0, 1.62, 2.0, 3.0, 3.55, 4.0, 4.58, 5.0, 5.62, 6.0]
    IS_BLACK = [False, True, False, True, False, False, True, False, True, False, True, False]
    PAIR_SPAN = {
        (1, 2): (-5, -3, 1, 5, 8, 10),
        (1, 3): (-4, -2, 3, 7, 10, 12),
        (1, 4): (-3, -1, 5, 9, 12, 14),
        (1, 5): (-1,  1, 7, 10, 12, 15),
        (2, 3): ( 1,  1, 1, 2, 5, 7),
        (2, 4): ( 1,  2, 3, 4, 6, 8),
        (2, 5): ( 2,  4, 5, 6, 8, 10),
        (3, 4): ( 1,  1, 1, 2, 4, 5),
        (3, 5): ( 1,  2, 3, 4, 7, 8),
        (4, 5): ( 1,  1, 1, 2, 4, 5),
    }
    ORDERED_SUBSETS = {
        1: [[1], [2], [3], [4], [5]],
        2: [[1, 2], [1, 3], [1, 4], [1, 5], [2, 3], [2, 4], [2, 5], [3, 4], [3, 5], [4, 5]],
        3: [[1, 2, 3], [1, 2, 4], [1, 2, 5], [1, 3, 4], [1, 3, 5], [1, 4, 5], [2, 3, 4], [2, 3, 5], [2, 4, 5], [3, 4, 5]],
        4: [[1, 2, 3, 4], [1, 2, 3, 5], [1, 2, 4, 5], [1, 3, 4, 5], [2, 3, 4, 5]],
        5: [[1, 2, 3, 4, 5]],
    }
    CHORD_CLUSTER_SEC = 0.050

    @classmethod
    def clamp61(cls, midi):
        p = int(round(midi))
        while p < 36:
            p += 12
        while p > 96:
            p -= 12
        return p

    @classmethod
    def is_black(cls, midi):
        return cls.IS_BLACK[midi % 12]

    @classmethod
    def white_coord(cls, midi):
        octv = (midi // 12) - 1
        return (octv - 2) * 7.0 + cls.OCTAVE_WHITE_POS[midi % 12]

    @classmethod
    def anchor_x(cls, midi, finger, hand):
        direction = 1.0 if hand == "right" else -1.0
        return cls.white_coord(midi) - direction * (finger - 1)

    @classmethod
    def directed_span(cls, hand, fa, fb, pa, pb):
        if fa == fb:
            return abs(pb - pa)
        if fa < fb:
            return (pb - pa) if hand == "right" else (pa - pb)
        return (pa - pb) if hand == "right" else (pb - pa)

    @classmethod
    def partition_midi_hands(cls, notes):
        if not notes:
            return notes
        by_track = {}
        for n in notes:
            by_track.setdefault(n.get("track", 0), []).append(n)
        if len(by_track) == 2:
            items = sorted(by_track.items(), key=lambda kv: sum(x["pitch"] for x in kv[1]) / len(kv[1]))
            m0 = sum(x["pitch"] for x in items[0][1]) / len(items[0][1])
            m1 = sum(x["pitch"] for x in items[1][1]) / len(items[1][1])
            if m1 - m0 >= 6.0:
                for x in items[0][1]:
                    x["hand"] = "left"
                    x["clef"] = "bass"
                for x in items[1][1]:
                    x["hand"] = "right"
                    x["clef"] = "treble"
                return notes

        ordered = sorted(notes, key=lambda x: (x["time"], x["pitch"]))
        clusters = []
        for n in ordered:
            if clusters and abs(n["time"] - clusters[-1]["time"]) <= cls.CHORD_CLUSTER_SEC:
                clusters[-1]["notes"].append(n)
            else:
                clusters.append({"time": n["time"], "notes": [n]})

        prev_l, prev_r = 48.0, 67.0
        for cl in clusters:
            cl["notes"].sort(key=lambda x: x["pitch"])
            m = len(cl["notes"])
            best_s, best_cost = 0, float("inf")
            for s in range(m + 1):
                ls = cl["notes"][:s]
                rs = cl["notes"][s:]
                if (len(ls) > 5 and not rs) or (len(rs) > 5 and not ls):
                    continue
                cost = 0.0
                if ls:
                    sp = ls[-1]["pitch"] - ls[0]["pitch"]
                    if sp > 15:
                        cost += 50.0 + (sp - 15) * 12.0
                    elif sp > 12:
                        cost += (sp - 12) * 4.0
                    if ls[-1]["pitch"] > 64:
                        cost += (ls[-1]["pitch"] - 64) * 2.2
                    cost += abs(0.5 * (ls[0]["pitch"] + ls[-1]["pitch"]) - prev_l) * 0.35
                if rs:
                    sp = rs[-1]["pitch"] - rs[0]["pitch"]
                    if sp > 15:
                        cost += 50.0 + (sp - 15) * 12.0
                    elif sp > 12:
                        cost += (sp - 12) * 4.0
                    if rs[0]["pitch"] < 55:
                        cost += (55 - rs[0]["pitch"]) * 2.2
                    cost += abs(0.5 * (rs[0]["pitch"] + rs[-1]["pitch"]) - prev_r) * 0.35
                for ln in ls:
                    if ln["pitch"] >= 62:
                        cost += (ln["pitch"] - 61) * 1.4
                for rn in rs:
                    if rn["pitch"] <= 57:
                        cost += (58 - rn["pitch"]) * 1.4
                if cost < best_cost:
                    best_cost, best_s = cost, s
            for i, n in enumerate(cl["notes"]):
                n["hand"] = "left" if i < best_s else "right"
                n["clef"] = "bass" if i < best_s else "treble"
            if best_s > 0:
                prev_l = sum(x["pitch"] for x in cl["notes"][:best_s]) / best_s
            if best_s < m:
                prev_r = sum(x["pitch"] for x in cl["notes"][best_s:]) / (m - best_s)
        return notes

    @classmethod
    def _pair_chord_cost(cls, hand, f1, f2, p1, p2):
        fa, fb = (f1, f2) if f1 < f2 else (f2, f1)
        pa, pb = (p1, p2) if f1 < f2 else (p2, p1)
        d = cls.directed_span(hand, fa, fb, pa, pb)
        min_p, min_c, min_r, max_r, max_c, max_p = cls.PAIR_SPAN[(fa, fb)]
        if d <= 0:
            return 80.0 + abs(d) * 20.0
        cost = 0.0
        if d < min_r:
            cost += (min_r - d) * 0.85
        elif d > max_r:
            cost += (d - max_r) * 0.75
        if d < min_c:
            cost += (min_c - d) * 3.8
        elif d > max_c:
            cost += (d - max_c) * 3.6
        if d < min_p:
            cost += (min_p - d) * 16.0
        elif d > max_p:
            cost += (d - max_p) * 16.0
        dx = abs(cls.white_coord(pb) - cls.white_coord(pa))
        steps = fb - fa
        if steps == 1 and fa >= 2 and dx >= 1.85:
            cost += (dx - 1.0) * 1.65
        elif dx > steps + 2.2:
            cost += (dx - (steps + 2.2)) * 1.6
        return cost

    @classmethod
    def _single_voice_trans(cls, hand, p1, f1, p2, f2, dt, rest_gap, held=False):
        if p1 == p2:
            if dt < 0.13:
                return 1.1 if f1 == f2 else abs(f1 - f2) * 0.45
            return 0.0 if f1 == f2 else (2.1 + abs(f1 - f2) * 0.35)
        if f1 == f2:
            if held:
                return 18.0
            base = 1.6 if rest_gap >= 0.35 else 6.2
            return base + abs(p2 - p1) * 0.55
        fa, fb = (f1, f2) if f1 < f2 else (f2, f1)
        pa, pb = (p1, p2) if f1 < f2 else (p2, p1)
        d = cls.directed_span(hand, fa, fb, pa, pb)
        min_p, min_c, min_r, max_r, max_c, max_p = cls.PAIR_SPAN[(fa, fb)]
        cost = 0.0
        if d < 0:
            if held:
                cost += 12.0 + abs(d) * 4.0
            elif fa == 1 and fb <= 4:
                cost += 1.65 + abs(d) * 0.58
                if d < min_c:
                    cost += (min_c - d) * 2.8
                if d < min_p:
                    cost += (min_p - d) * 10.0
                tb, ob = cls.is_black(pa), cls.is_black(pb)
                if not tb and ob:
                    cost -= 0.55
                elif tb and not ob:
                    cost += 7.8
                elif tb and ob:
                    cost += 3.5
            elif fa == 1 and fb == 5:
                cost += 11.5 + abs(d) * 3.5
            else:
                cost += 12.5 + abs(d) * 3.8
        else:
            if d < min_r:
                cost += (min_r - d) * 0.55
            elif d > max_r:
                cost += (d - max_r) * 0.52
            if d < min_c:
                cost += (min_c - d) * 2.4
            elif d > max_c:
                cost += (d - max_c) * 2.5
            if d < min_p:
                cost += (min_p - d) * 9.5
            elif d > max_p:
                cost += (d - max_p) * 9.5
        if fa == 4 and fb == 5 and dt < 0.35 and d > 3:
            cost += (d - 3) * 1.4
        return cost

    @classmethod
    def ensure_song_fingering(cls, song, force=False):
        if isinstance(song, dict) and song.get("instrument") in ("ukulele", "vocal", "guitar"):
            return song
        notes = song.get("notes") if isinstance(song, dict) else None
        if not isinstance(notes, list) or not notes:
            return song
        if not force and all(isinstance(n.get("finger"), int) and 1 <= n["finger"] <= 5 and n.get("hand") in ("left", "right") for n in notes):
            for n in notes:
                n["pitch"] = cls.clamp61(n.get("pitch", n.get("midi", 60)))
                st = cls.FINGER_PALETTE[n["finger"]]
                n["fingerLabel"] = st["diagramLabel"]
                n["fingerColor"] = st["primary"]
                if not n.get("clef"):
                    n["clef"] = "bass" if n["hand"] == "left" else "treble"
            return song
        return cls.assign_song_fingering(song)

    @classmethod
    def assign_song_fingering(cls, song):
        notes = song.get("notes") if isinstance(song, dict) else None
        if not isinstance(notes, list) or not notes:
            return song
        for n in notes:
            n["pitch"] = cls.clamp61(n.get("pitch", n.get("midi", 60)))
            if n.get("hand") not in ("left", "right"):
                if n.get("clef") == "bass":
                    n["hand"] = "left"
                elif n.get("clef") == "treble":
                    n["hand"] = "right"
                else:
                    n["hand"] = "right" if n["pitch"] >= 60 else "left"
            if n.get("clef") not in ("bass", "treble"):
                n["clef"] = "bass" if n["hand"] == "left" else "treble"

        for hand in ("right", "left"):
            h_notes = [n for n in notes if n["hand"] == hand]
            if h_notes:
                cls._solve_hand(h_notes, hand)
        return song

    @classmethod
    def _solve_hand(cls, hand_notes, hand):
        ordered = sorted(hand_notes, key=lambda x: (x.get("time", 0.0), x["pitch"]))
        events = []
        for n in ordered:
            t = float(n.get("time", 0.0))
            dur = float(n.get("duration", 0.4))
            if events and abs(t - events[-1]["time"]) <= cls.CHORD_CLUSTER_SEC:
                events[-1]["notes"].append(n)
                events[-1]["end"] = max(events[-1]["end"], t + dur)
            else:
                events.append({"time": t, "end": t + dur, "notes": [n]})

        for ev in events:
            ev["notes"].sort(key=lambda x: x["pitch"])
            uniq = []
            for n in ev["notes"]:
                if not uniq or uniq[-1] != n["pitch"]:
                    uniq.append(n["pitch"])
            ev["uniq"] = uniq
            k = len(uniq)
            if k <= 5:
                subs = cls.ORDERED_SUBSETS[k]
                raw = [list(s) if hand == "right" else list(reversed(s)) for s in subs]
            else:
                base = [1, 2, 3, 4, 5] if hand == "right" else [5, 4, 3, 2, 1]
                raw = [[base[min(4, (i * 5) // k)] for i in range(k)]]
            ev["cands"] = [
                {
                    "fingers": fg,
                    "anchor": sum(cls.anchor_x(uniq[i], fg[i], hand) for i in range(k)) / k,
                }
                for fg in raw
            ]

        T = len(events)
        for t, ev in enumerate(events):
            prev_ev = events[t - 1] if t > 0 else None
            next_ev = events[t + 1] if t + 1 < T else None
            pitches = ev["uniq"]
            k = len(pitches)
            all_b = all(cls.is_black(p) for p in pitches)
            u_costs = []
            for cand in ev["cands"]:
                fg = cand["fingers"]
                c = 0.0
                for i, p in enumerate(pitches):
                    f = fg[i]
                    if cls.is_black(p):
                        if f == 1:
                            c += 1.1 if (k >= 2 and (all_b or pitches[-1] - pitches[0] >= 11)) else 3.1
                        elif f == 5:
                            c += 0.35 if k >= 2 else 1.15
                        else:
                            c -= 0.32
                    if k == 1:
                        if f == 4:
                            c += 0.24
                        elif f == 5:
                            peak = (
                                hand == "right"
                                and (not prev_ev or p >= prev_ev["uniq"][-1])
                                and (not next_ev or p >= next_ev["uniq"][-1])
                            ) or (
                                hand == "left"
                                and (not prev_ev or p <= prev_ev["uniq"][0])
                                and (not next_ev or p <= next_ev["uniq"][0])
                            )
                            c += 0.02 if peak else 0.34
                        elif f == 1:
                            c += 0.10
                if k >= 2:
                    for i in range(k):
                        for j in range(i + 1, k):
                            c += cls._pair_chord_cost(hand, fg[i], fg[j], pitches[i], pitches[j])
                    if k >= 3 and (pitches[-1] - pitches[0]) >= 6 and (1 in fg) and (5 in fg):
                        c -= 0.75
                    if 1 in fg:
                        ti = fg.index(1)
                        if cls.is_black(pitches[ti]):
                            if any(idx != ti and fg[idx] <= 4 and not cls.is_black(pitches[idx]) for idx in range(k)):
                                c += 2.4
                u_costs.append(c)
            ev["unary"] = u_costs

        def trans_cost(ev_p, cd_p, ev_c, cd_c):
            dt = max(0.001, ev_c["time"] - ev_p["time"])
            rg = ev_c["time"] - ev_p["end"]
            pw = 0.28 if (rg >= 0.75 or dt >= 2.4) else (0.58 if (rg >= 0.35 or dt >= 1.5) else (1.18 if dt < 0.28 else 1.0))
            cost = abs(cd_c["anchor"] - cd_p["anchor"]) * 0.72 * pw
            pp, fp = ev_p["uniq"], cd_p["fingers"]
            pc, fc = ev_c["uniq"], cd_c["fingers"]
            held = ev_p["end"] > ev_c["time"] + 0.055
            if len(pp) == 1 and len(pc) == 1:
                return cost + pw * cls._single_voice_trans(hand, pp[0], fp[0], pc[0], fc[0], dt, rg, held)
            li_p = len(pp) - 1 if hand == "right" else 0
            li_c = len(pc) - 1 if hand == "right" else 0
            lt = cls._single_voice_trans(hand, pp[li_p], fp[li_p], pc[li_c], fc[li_c], dt, rg, False)
            if len(pp) >= 2 and len(pc) >= 2 and fp[li_p] == fc[li_c] and pp[li_p] != pc[li_c]:
                lt *= 0.16 if (len(pp) >= 3 and len(pc) >= 3) else 0.35
            cost += pw * lt * 0.75
            if len(pp) >= 2 and len(pc) >= 2:
                bi_p = 0 if hand == "right" else len(pp) - 1
                bi_c = 0 if hand == "right" else len(pc) - 1
                bt = cls._single_voice_trans(hand, pp[bi_p], fp[bi_p], pc[bi_c], fc[bi_c], dt, rg, False)
                if fp[bi_p] == fc[bi_c] and pp[bi_p] != pc[bi_c]:
                    bt *= 0.16 if (len(pp) >= 3 and len(pc) >= 3) else 0.35
                cost += pw * bt * 0.45
            for i, pv in enumerate(pp):
                if pv in pc:
                    si = pc.index(pv)
                    if fp[i] == fc[si]:
                        cost -= 0.25
                    elif held:
                        cost += 4.0
                elif held and fp[i] in fc:
                    cost += 14.0
            return cost

        def trigram_cost(e0, c0, e1, c1, e2, c2):
            dt01 = e1["time"] - e0["time"]
            dt12 = e2["time"] - e1["time"]
            if dt01 > 1.4 or dt12 > 1.4:
                return 0.0
            cost = 0.0
            if abs(c1["anchor"] - c0["anchor"]) > 0.75 and abs(c2["anchor"] - c1["anchor"]) > 0.75 and abs(c2["anchor"] - c0["anchor"]) < 0.5:
                cost += 1.65
            if len(e0["uniq"]) == 1 and len(e1["uniq"]) == 1 and len(e2["uniq"]) == 1:
                p0, p1, p2 = e0["uniq"][0], e1["uniq"][0], e2["uniq"][0]
                f0, f1, f2 = c0["fingers"][0], c1["fingers"][0], c2["fingers"][0]
                mono = (p0 < p1 < p2) or (p0 > p1 > p2)
                if mono and f0 == 1 and f2 == 1 and f1 == 2:
                    cost += 4.2
                if mono and f0 == f2 and abs(p2 - p0) <= 4:
                    cost += 2.6
                if p0 == p2 and p0 != p1 and dt01 < 0.35 and dt12 < 0.35:
                    if ((f0 == 4 and f1 == 5) or (f0 == 5 and f1 == 4)) and not cls.is_black(p1):
                        cost += 1.4
            return cost

        if T == 1:
            best_i = min(range(len(events[0]["cands"])), key=lambda c: events[0]["unary"][c])
            chosen = [best_i]
        else:
            c0_n, c1_n = len(events[0]["cands"]), len(events[1]["cands"])
            dp_prev = [
                [
                    events[0]["unary"][c0] + events[1]["unary"][c1] + trans_cost(events[0], events[0]["cands"][c0], events[1], events[1]["cands"][c1])
                    for c1 in range(c1_n)
                ]
                for c0 in range(c0_n)
            ]
            bps = []
            for t in range(2, T):
                e0, e1, e2 = events[t - 2], events[t - 1], events[t]
                n0, n1, n2 = len(e0["cands"]), len(e1["cands"]), len(e2["cands"])
                dp_cur = [[0.0] * n2 for _ in range(n1)]
                bp_cur = [[0] * n2 for _ in range(n1)]
                for i1 in range(n1):
                    cd1 = e1["cands"][i1]
                    for i2 in range(n2):
                        cd2 = e2["cands"][i2]
                        bt = e2["unary"][i2] + trans_cost(e1, cd1, e2, cd2)
                        best_v, best_i0 = float("inf"), 0
                        for i0 in range(n0):
                            v = dp_prev[i0][i1] + bt + trigram_cost(e0, e0["cands"][i0], e1, cd1, e2, cd2)
                            if v < best_v:
                                best_v, best_i0 = v, i0
                        dp_cur[i1][i2] = best_v
                        bp_cur[i1][i2] = best_i0
                dp_prev = dp_cur
                bps.append(bp_cur)
            chosen = [0] * T
            best_end = float("inf")
            b1, b2 = 0, 0
            for i1 in range(len(dp_prev)):
                for i2 in range(len(dp_prev[i1])):
                    if dp_prev[i1][i2] < best_end:
                        best_end, b1, b2 = dp_prev[i1][i2], i1, i2
            chosen[T - 2], chosen[T - 1] = b1, b2
            for t in range(T - 1, 1, -1):
                chosen[t - 2] = bps[t - 2][chosen[t - 1]][chosen[t]]

        for t, ev in enumerate(events):
            cand = ev["cands"][chosen[t]]
            fmap = dict(zip(ev["uniq"], cand["fingers"]))
            for n in ev["notes"]:
                fg = fmap.get(n["pitch"], 1)
                st = cls.FINGER_PALETTE[fg]
                n["finger"] = fg
                n["fingerLabel"] = st["diagramLabel"]
                n["fingerColor"] = st["primary"]


class MidiParser:
    """Lightweight pure-python Standard MIDI File (SMF) parser."""

    @staticmethod
    def _read_vlq(t_stream):
        val = 0
        for _ in range(4):
            b = t_stream.read(1)
            if not b:
                return None
            byte_val = ord(b)
            val = (val << 7) | (byte_val & 0x7F)
            if not (byte_val & 0x80):
                return val
        # More than 4 continuation bytes: malformed VLQ
        return None

    @staticmethod
    def parse(midi_bytes):
        try:
            if not midi_bytes or len(midi_bytes) < 14:
                return {"error": "Invalid MIDI file (header too short)"}
            stream = io.BytesIO(midi_bytes)
            total_bytes = len(midi_bytes)
            header_chunk = stream.read(4)
            if header_chunk != b'MThd':
                return {"error": "Invalid MIDI file (header mismatch)"}

            header_length = struct.unpack(">I", stream.read(4))[0]
            if header_length < 6 or header_length > (total_bytes - stream.tell()):
                return {"error": f"Invalid MIDI header length: {header_length}"}
            fmt, num_tracks, division = struct.unpack(">HHH", stream.read(6))

            # Skip any extra header bytes
            if header_length > 6:
                stream.read(header_length - 6)

            is_smpte = bool(division & 0x8000)
            if is_smpte:
                signed_fps = ((division >> 8) & 0xFF) - 256
                fps = 29.97 if signed_fps == -29 else float(abs(signed_fps))
                if fps <= 0.0:
                    fps = 25.0
                ticks_per_frame = max(1, division & 0xFF)
                smpte_ticks_per_sec = fps * ticks_per_frame
                ticks_per_beat = max(1, int(round(smpte_ticks_per_sec * 0.5)))
            else:
                smpte_ticks_per_sec = None
                ticks_per_beat = max(1, division)

            min_dur_ticks = max(1, ticks_per_beat // 8)
            all_notes = []
            tempo_events = []      # (tick, order_idx, tempo_us)
            time_sig_events = []   # (tick, order_idx, beats_per_measure, beat_type)
            meta_order = 0
            key_signature = "C"
            song_title = "Imported MIDI Song"

            parsed_tracks = 0
            while parsed_tracks < num_tracks and stream.tell() < total_bytes:
                if total_bytes - stream.tell() < 8:
                    return {"error": "Truncated MIDI chunk header"}
                track_chunk = stream.read(4)
                track_len = struct.unpack(">I", stream.read(4))[0]
                if track_len > (total_bytes - stream.tell()):
                    return {"error": f"Invalid or truncated MIDI chunk length: {track_len}"}
                if track_chunk != b'MTrk':
                    stream.read(track_len)
                    continue
                track_idx = parsed_tracks
                parsed_tracks += 1
                track_data = stream.read(track_len)
                track_size = len(track_data)
                t_stream = io.BytesIO(track_data)

                current_tick = 0
                running_status = 0
                active_notes = {}  # ((channel << 8) | note_number) -> start_tick

                while t_stream.tell() < track_size:
                    delta = MidiParser._read_vlq(t_stream)
                    if delta is None:
                        break
                    current_tick += delta
                    peek = t_stream.read(1)
                    if not peek:
                        break
                    first_byte = ord(peek)
                    if first_byte >= 0x80:
                        status = first_byte
                        if status < 0xF0:
                            running_status = status
                        elif status <= 0xF7 or status == 0xFF:
                            running_status = 0
                    else:
                        status = running_status
                        t_stream.seek(-1, io.SEEK_CUR)
                    if status < 0x80:
                        break

                    if status == 0xFF:  # Meta event
                        mt = t_stream.read(1)
                        if not mt:
                            break
                        meta_type = ord(mt)
                        m_len = MidiParser._read_vlq(t_stream)
                        if m_len is None:
                            break
                        m_data = t_stream.read(m_len)
                        if meta_type == 0x2F:  # End of Track
                            break
                        elif meta_type == 0x51 and len(m_data) == 3:  # Set Tempo
                            parsed_tempo = (m_data[0] << 16) | (m_data[1] << 8) | m_data[2]
                            if parsed_tempo > 0:
                                tempo_events.append((current_tick, meta_order, parsed_tempo))
                                meta_order += 1
                        elif meta_type == 0x58 and len(m_data) >= 2:  # Time Signature
                            if m_data[0] > 0:
                                time_sig_events.append((current_tick, meta_order, m_data[0], 1 << min(6, m_data[1])))
                                meta_order += 1
                        elif meta_type == 0x59 and len(m_data) >= 2:  # Key Signature
                            sf = m_data[0] - 256 if m_data[0] > 127 else m_data[0]
                            mi = m_data[1]
                            major_map = {
                                -7: "Cb", -6: "Gb", -5: "Db", -4: "Ab", -3: "Eb", -2: "Bb", -1: "F",
                                0: "C", 1: "G", 2: "D", 3: "A", 4: "E", 5: "B", 6: "F#", 7: "C#"
                            }
                            minor_map = {
                                -7: "Abm", -6: "Ebm", -5: "Bbm", -4: "Fm", -3: "Cm", -2: "Gm", -1: "Dm",
                                0: "Am", 1: "Em", 2: "Bm", 3: "F#m", 4: "C#m", 5: "G#m", 6: "D#m", 7: "A#m"
                            }
                            kmap = minor_map if mi == 1 else major_map
                            if sf in kmap:
                                key_signature = kmap[sf]
                        elif meta_type == 0x03:  # Track/Song Name
                            txt = m_data.decode("utf-8", errors="ignore").strip()
                            if txt and song_title == "Imported MIDI Song":
                                song_title = txt
                    elif status in (0xF0, 0xF7):  # SysEx event
                        s_len = MidiParser._read_vlq(t_stream)
                        if s_len is None:
                            break
                        t_stream.read(s_len)
                    elif status == 0xF2:  # Song Position Pointer (2 data bytes)
                        t_stream.read(2)
                    elif status in (0xF1, 0xF3):  # MTC Quarter Frame / Song Select (1 data byte)
                        t_stream.read(1)
                    elif 0xF4 <= status <= 0xF6 or 0xF8 <= status <= 0xFE:
                        # Tune Request / Undefined System Common / System Real-Time (0 data bytes)
                        pass
                    elif (status & 0xF0) == 0x90:  # Note On
                        nb = t_stream.read(2)
                        if len(nb) < 2:
                            break
                        note_num, vel = nb[0], nb[1]
                        channel = status & 0x0F
                        note_key = (channel << 8) | note_num
                        if vel > 0:
                            if note_key in active_notes:
                                prev_start = active_notes.pop(note_key)
                                dur = current_tick - prev_start
                                all_notes.append({
                                    "pitch": note_num,
                                    "tick": prev_start,
                                    "duration_ticks": max(dur, min_dur_ticks),
                                    "track": track_idx,
                                    "channel": channel,
                                })
                            active_notes[note_key] = current_tick
                        elif note_key in active_notes:
                            start = active_notes.pop(note_key)
                            dur = current_tick - start
                            all_notes.append({
                                "pitch": note_num,
                                "tick": start,
                                "duration_ticks": max(dur, min_dur_ticks),
                                "track": track_idx,
                                "channel": channel,
                            })
                    elif (status & 0xF0) == 0x80:  # Note Off
                        nb = t_stream.read(2)
                        if len(nb) < 2:
                            break
                        note_num = nb[0]
                        channel = status & 0x0F
                        note_key = (channel << 8) | note_num
                        if note_key in active_notes:
                            start = active_notes.pop(note_key)
                            dur = current_tick - start
                            all_notes.append({
                                "pitch": note_num,
                                "tick": start,
                                "duration_ticks": max(dur, min_dur_ticks),
                                "track": track_idx,
                                "channel": channel,
                            })
                    elif (status & 0xF0) in (0xA0, 0xB0, 0xE0):
                        t_stream.read(2)
                    elif (status & 0xF0) in (0xC0, 0xD0):
                        t_stream.read(1)

                # Flush any notes still active at End-of-Track / EOF
                for note_key, start in list(active_notes.items()):
                    note_num = note_key & 0xFF
                    channel = (note_key >> 8) & 0x0F
                    dur = current_tick - start
                    all_notes.append({
                        "pitch": note_num,
                        "tick": start,
                        "duration_ticks": max(dur, min_dur_ticks),
                        "track": track_idx,
                        "channel": channel,
                    })
                active_notes.clear()

            # Build piecewise tempo map (sorted across all tracks)
            tempo_map = [(0, 500000)]
            for t_tick, _ord, us_per_beat in sorted(tempo_events, key=lambda x: (x[0], x[1])):
                if tempo_map and tempo_map[-1][0] == t_tick:
                    tempo_map[-1] = (t_tick, us_per_beat)
                else:
                    tempo_map.append((t_tick, us_per_beat))

            tempo_segments = []
            acc_sec = 0.0
            for idx_seg, (t_tick, us_val) in enumerate(tempo_map):
                if idx_seg > 0:
                    prev_tick, prev_us = tempo_map[idx_seg - 1]
                    acc_sec += (t_tick - prev_tick) * (prev_us / 1_000_000.0) / ticks_per_beat
                tempo_segments.append((t_tick, acc_sec, us_val))

            def tick_to_seconds(tick):
                if is_smpte:
                    return tick / smpte_ticks_per_sec
                lo, hi = 0, len(tempo_segments) - 1
                while lo < hi:
                    mid = (lo + hi + 1) // 2
                    if tempo_segments[mid][0] <= tick:
                        lo = mid
                    else:
                        hi = mid - 1
                seg_tick, seg_sec, seg_us = tempo_segments[lo]
                return seg_sec + (tick - seg_tick) * (seg_us / 1_000_000.0) / ticks_per_beat

            if time_sig_events:
                time_sig_events.sort(key=lambda x: (x[0], x[1]))
                beats_per_measure = time_sig_events[0][2]
                beat_type = time_sig_events[0][3]
            else:
                beats_per_measure = 4
                beat_type = 4

            initial_tempo = max(1, tempo_map[0][1])
            quarter_bpm = 60_000_000.0 / initial_tempo
            effective_bpm = round(max(25.0, min(220.0, quarter_bpm * (beat_type / 4.0))), 4)

            # Exclude GM Drum Channel 10 (channel == 9) unless the MIDI contains ONLY drum notes
            melodic_notes = [n for n in all_notes if n.get("channel") != 9]
            filtered_notes = melodic_notes if melodic_notes else all_notes

            ordered_raw = sorted(filtered_notes, key=lambda x: (x["tick"], x["pitch"]))
            ticks_per_measure = max(1, int(round(ticks_per_beat * beats_per_measure * (4.0 / beat_type))))
            first_tick = ordered_raw[0]["tick"] if ordered_raw else 0
            base_tick = (first_tick // ticks_per_measure) * ticks_per_measure
            base_sec = tick_to_seconds(base_tick)
            sixteenth_ticks = max(1.0, ticks_per_beat / 4.0)

            # Convert ticks to barline-aligned seconds and articulated durations
            parsed_notes = []
            for n in ordered_raw:
                start_sec = tick_to_seconds(n["tick"])
                end_sec = tick_to_seconds(n["tick"] + n["duration_ticks"])
                time_sec = max(0.0, start_sec - base_sec)
                raw_dur_sec = max(0.0, end_sec - start_sec)
                is_quantized = abs(n["duration_ticks"] - round(n["duration_ticks"] / sixteenth_ticks) * sixteenth_ticks) <= 2
                articulated_dur = max(0.15, raw_dur_sec - 0.025) if is_quantized else max(0.15, raw_dur_sec)
                pitch = ServerFingeringEngine.clamp61(n["pitch"])
                parsed_notes.append({
                    "pitch": pitch,
                    "time": round(time_sec, 4),
                    "duration": round(articulated_dur, 4),
                    "track": n.get("track", 0)
                })

            ServerFingeringEngine.partition_midi_hands(parsed_notes)
            for n in parsed_notes:
                n.pop("track", None)

            song_out = {
                "title": song_title,
                "bpm": effective_bpm,
                "beatsPerMeasure": beats_per_measure,
                "timeSignature": [beats_per_measure, beat_type],
                "keySignature": key_signature,
                "ticks_per_beat": ticks_per_beat,
                "total_notes": len(parsed_notes),
                "notes": parsed_notes
            }
            ServerFingeringEngine.assign_song_fingering(song_out)
            return song_out
        except Exception as e:
            return {"error": f"Error parsing MIDI: {str(e)}"}


class PianoAppRequestHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        **EXPLICIT_MIME_TYPES,
    }

    def __init__(self, *args, **kwargs):
        self._cache_control_override = None
        self._validated_origin = None
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def _bound_port(self):
        try:
            return int(self.server.server_address[1])
        except Exception:
            return PORT

    def _validate_host_and_origin(self, head_only=False):
        self._validated_origin = None
        bound_port = self._bound_port()

        host_values = self.headers.get_all("Host") or []
        if len(host_values) > 1:
            self._send_json_error(403, "Forbidden host", head_only=head_only)
            return False
        if len(host_values) == 0:
            if getattr(self, "request_version", "HTTP/1.1") != "HTTP/1.0":
                self._send_json_error(403, "Forbidden host", head_only=head_only)
                return False
        else:
            host_norm = host_values[0].strip().lower()
            allowed_hosts = {
                f"127.0.0.1:{bound_port}",
                f"localhost:{bound_port}",
                "127.0.0.1",
                "localhost",
            }
            if host_norm not in allowed_hosts:
                self._send_json_error(403, "Forbidden host", head_only=head_only)
                return False

        origin_values = self.headers.get_all("Origin") or []
        if len(origin_values) > 1:
            self._send_json_error(403, "Forbidden origin", head_only=head_only)
            return False
        if len(origin_values) == 1:
            raw_origin = origin_values[0].strip()
            allowed_origins = {
                f"http://127.0.0.1:{bound_port}",
                f"http://localhost:{bound_port}",
            }
            if raw_origin.lower() not in allowed_origins:
                self._send_json_error(403, "Forbidden origin", head_only=head_only)
                return False
            self._validated_origin = raw_origin

        return True

    def end_headers(self):
        # Strict same-origin CORS reflection (never wildcard *) + Vary: Origin
        validated_origin = getattr(self, "_validated_origin", None)
        if validated_origin:
            self.send_header("Access-Control-Allow-Origin", validated_origin)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Range")
        self.send_header("Access-Control-Expose-Headers", "Accept-Ranges, Content-Range, Content-Length")
        cache_ctl = getattr(self, "_cache_control_override", None) or "no-cache, no-store, must-revalidate"
        self._cache_control_override = None
        self.send_header("Cache-Control", cache_ctl)
        super().end_headers()

    def do_OPTIONS(self):
        if not self._validate_host_and_origin(head_only=True):
            return
        self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        if not self._validate_host_and_origin(head_only=True):
            return
        parsed = urllib.parse.urlparse(self.path)
        decoded_req_path = urllib.parse.unquote(parsed.path)
        if (
            "\x00" in decoded_req_path
            or "\\" in decoded_req_path
            or "/../" in decoded_req_path
            or decoded_req_path.endswith("/..")
            or decoded_req_path == ".."
        ):
            self._send_json_error(403, "Forbidden", head_only=True)
            return
        range_prefixes = (
            "/audio_dataset/ukulele/samples/",
            "/audio_dataset/guitar/samples/",
            "/audio_dataset/vocal/samples/",
            "/audio_dataset/samples/",
            "/session_recordings/",
            "/audio_backing/",
            "/assets/soundfonts/",
            "/js/vendor/",
            "/audio_packs/",
        )
        if parsed.path.startswith(range_prefixes) or parsed.path.startswith("/api/"):
            self.do_GET()
            return
        super().do_HEAD()

    def _stream_file_slice(self, file_path, start, length):
        remaining = length
        try:
            with open(file_path, "rb") as f:
                if start > 0:
                    f.seek(start)
                while remaining > 0:
                    chunk = f.read(min(STREAM_CHUNK_BYTES, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _send_json(self, status_code, payload_obj, head_only=False, extra_headers=None, indent=None):
        payload = json.dumps(payload_obj, indent=indent, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if not head_only:
            self.wfile.write(payload)

    def _send_json_error(self, status_code, message, head_only=False):
        self._send_json(status_code, {"error": message}, head_only=head_only)

    def _serve_file_with_range(self, file_path, content_type=None, cache_control=None, head_only=False):
        if not file_path or not os.path.isfile(file_path):
            self._send_json_error(404, "File not found", head_only=head_only)
            return

        if not content_type:
            content_type = _guess_media_mime(file_path)

        file_size = os.path.getsize(file_path)
        range_header = self.headers.get("Range")
        if range_header and range_header.strip().lower().startswith("bytes="):
            raw_specs = range_header.strip()[6:].strip()
            # Serve full 200 OK on multi-range requests (RFC 9110 §14.2) instead of silently truncating to first span.
            if "," not in raw_specs:
                try:
                    start_str, sep, end_str = raw_specs.partition("-")
                    if not sep:
                        raise ValueError("Invalid Range header")
                    start_str = start_str.strip()
                    end_str = end_str.strip()
                    if start_str == "" and end_str == "":
                        raise ValueError("Empty Range header")
                    if start_str == "":
                        if not end_str.isascii() or not end_str.isdigit():
                            raise ValueError("Invalid suffix range")
                        suffix = int(end_str)
                        if suffix <= 0:
                            raise ValueError("Invalid suffix range")
                        start = max(0, file_size - suffix)
                        end = file_size - 1
                    else:
                        if not start_str.isascii() or not start_str.isdigit():
                            raise ValueError("Invalid range start")
                        start = int(start_str)
                        if end_str != "":
                            if not end_str.isascii() or not end_str.isdigit():
                                raise ValueError("Invalid range end")
                            end = int(end_str)
                        else:
                            end = file_size - 1
                    end = min(end, file_size - 1)
                    if file_size <= 0 or start < 0 or start >= file_size or start > end:
                        self.send_response(416)
                        self.send_header("Accept-Ranges", "bytes")
                        self.send_header("Content-Range", f"bytes */{file_size}")
                        self.send_header("Content-Length", "0")
                        self.end_headers()
                        return
                    length = end - start + 1
                    if cache_control:
                        self._cache_control_override = cache_control
                    self.send_response(206)
                    self.send_header("Content-Type", content_type)
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
                    self.send_header("Content-Length", str(length))
                    self.end_headers()
                    if not head_only:
                        self._stream_file_slice(file_path, start, length)
                    return
                except ValueError:
                    self.send_response(416)
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes */{file_size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return

        if cache_control:
            self._cache_control_override = cache_control
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(file_size))
        self.end_headers()
        if not head_only:
            self._stream_file_slice(file_path, 0, file_size)

    def _serve_guarded_dir_with_range(self, base_dir, rel_path, cache_control=None, head_only=False):
        resolved, is_traversal = _safe_resolve_under(base_dir, rel_path)
        if is_traversal:
            self._send_json_error(403, "Forbidden", head_only=head_only)
            return
        if not resolved or not os.path.isfile(resolved):
            self._send_json_error(404, "File not found", head_only=head_only)
            return
        self._serve_file_with_range(
            resolved,
            content_type=_guess_media_mime(resolved),
            cache_control=cache_control,
            head_only=head_only,
        )

    def do_GET(self):
        head_only = (self.command == "HEAD")
        if not self._validate_host_and_origin(head_only=head_only):
            return
        parsed = urllib.parse.urlparse(self.path)
        decoded_req_path = urllib.parse.unquote(parsed.path)
        if (
            "\x00" in decoded_req_path
            or "\\" in decoded_req_path
            or "/../" in decoded_req_path
            or decoded_req_path.endswith("/..")
            or decoded_req_path == ".."
        ):
            self._send_json_error(403, "Forbidden", head_only=head_only)
            return
        if parsed.path == "/api/songs":
            # Scan songs_data folder for custom songs
            saved_songs = []
            for filename in sorted(os.listdir(SONGS_DIR)):
                if filename.endswith(".json"):
                    try:
                        with open(os.path.join(SONGS_DIR, filename), "r", encoding="utf-8") as f:
                            song_data = json.load(f)
                        ServerFingeringEngine.ensure_song_fingering(song_data)
                        saved_songs.append(song_data)
                    except Exception:
                        pass

            self._send_json(200, {"custom_songs": saved_songs}, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/summary":
            manifest = {}
            if os.path.exists(MANIFEST_PATH):
                try:
                    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
                        manifest = json.load(f)
                except Exception:
                    manifest = {}

            sample_files = [f for f in os.listdir(SAMPLES_DIR) if f.endswith(".wav")]
            response = {
                "total_samples": len(manifest.get("samples", [])),
                "wav_file_count": len(sample_files),
                "manifest": manifest,
                "dataset_dir": DATASET_DIR
            }
            self._send_json(200, response, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/zip":
            # Package all recorded samples and manifest into an in-memory ZIP file
            try:
                zip_buffer = io.BytesIO()
                with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
                    if os.path.exists(MANIFEST_PATH):
                        zip_file.write(MANIFEST_PATH, arcname="manifest.json")
                    for fname in sorted(os.listdir(SAMPLES_DIR)):
                        if fname.endswith(".wav"):
                            fpath = os.path.join(SAMPLES_DIR, fname)
                            zip_file.write(fpath, arcname=os.path.join("samples", fname))

                zip_bytes = zip_buffer.getvalue()
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", 'attachment; filename="piano_acoustic_dataset.zip"')
                self.send_header("Content-Length", str(len(zip_bytes)))
                self.end_headers()
                if not head_only:
                    self.wfile.write(zip_bytes)
                return
            except Exception as e:
                self._send_json(500, {"error": f"Failed to generate ZIP: {str(e)}"}, head_only=head_only)
                return

        elif parsed.path == "/api/dataset/ukulele/summary":
            manifest = {}
            if os.path.exists(UKULELE_MANIFEST_PATH):
                try:
                    with open(UKULELE_MANIFEST_PATH, "r", encoding="utf-8") as f:
                        manifest = json.load(f)
                except Exception:
                    manifest = {}

            sample_files = (
                [f for f in os.listdir(UKULELE_SAMPLES_DIR) if f.endswith(".wav")]
                if os.path.isdir(UKULELE_SAMPLES_DIR)
                else []
            )
            response = {
                "instrument": "ukulele",
                "total_samples": len(manifest.get("samples", [])),
                "wav_file_count": len(sample_files),
                "manifest": manifest,
                "dataset_dir": UKULELE_DATASET_DIR,
            }
            self._send_json(200, response, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/ukulele/zip":
            try:
                zip_buffer = io.BytesIO()
                with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
                    if os.path.exists(UKULELE_MANIFEST_PATH):
                        zip_file.write(UKULELE_MANIFEST_PATH, arcname="manifest.json")
                    if os.path.isdir(UKULELE_SAMPLES_DIR):
                        for fname in sorted(os.listdir(UKULELE_SAMPLES_DIR)):
                            if fname.endswith(".wav"):
                                fpath = os.path.join(UKULELE_SAMPLES_DIR, fname)
                                zip_file.write(fpath, arcname=os.path.join("samples", fname))

                zip_bytes = zip_buffer.getvalue()
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", 'attachment; filename="ukulele_acoustic_dataset.zip"')
                self.send_header("Content-Length", str(len(zip_bytes)))
                self.end_headers()
                if not head_only:
                    self.wfile.write(zip_bytes)
                return
            except Exception as e:
                self._send_json(500, {"error": f"Failed to generate ukulele ZIP: {str(e)}"}, head_only=head_only)
                return

        elif parsed.path == "/api/dataset/profile":
            profile_path = os.path.join(DATASET_DIR, "calibrated_profile.json")
            if os.path.exists(profile_path):
                try:
                    with open(profile_path, "r", encoding="utf-8") as f:
                        profile_data = json.load(f)
                    self._send_json(200, profile_data, head_only=head_only)
                    return
                except Exception:
                    pass
            self._send_json(404, {"error": "No calibrated piano profile available"}, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/ukulele/profile":
            if os.path.exists(UKULELE_PROFILE_PATH):
                try:
                    with open(UKULELE_PROFILE_PATH, "r", encoding="utf-8") as f:
                        profile_data = json.load(f)
                    self._send_json(200, profile_data, head_only=head_only)
                    return
                except Exception:
                    pass
            self._send_json(404, {"error": "No calibrated ukulele profile available"}, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/vocal/summary":
            manifest = {}
            if os.path.exists(VOCAL_MANIFEST_PATH):
                try:
                    with open(VOCAL_MANIFEST_PATH, "r", encoding="utf-8") as f:
                        manifest = json.load(f)
                except Exception:
                    manifest = {}

            sample_files = (
                [f for f in os.listdir(VOCAL_SAMPLES_DIR) if f.endswith(".wav")]
                if os.path.isdir(VOCAL_SAMPLES_DIR)
                else []
            )
            response = {
                "instrument": "vocal",
                "total_samples": len(manifest.get("samples", [])),
                "wav_file_count": len(sample_files),
                "manifest": manifest,
                "dataset_dir": VOCAL_DATASET_DIR,
            }
            self._send_json(200, response, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/vocal/zip":
            try:
                zip_buffer = io.BytesIO()
                with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
                    if os.path.exists(VOCAL_MANIFEST_PATH):
                        zip_file.write(VOCAL_MANIFEST_PATH, arcname="manifest.json")
                    if os.path.isdir(VOCAL_SAMPLES_DIR):
                        for fname in sorted(os.listdir(VOCAL_SAMPLES_DIR)):
                            if fname.endswith(".wav"):
                                fpath = os.path.join(VOCAL_SAMPLES_DIR, fname)
                                zip_file.write(fpath, arcname=os.path.join("samples", fname))

                zip_bytes = zip_buffer.getvalue()
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", 'attachment; filename="vocal_acoustic_dataset.zip"')
                self.send_header("Content-Length", str(len(zip_bytes)))
                self.end_headers()
                if not head_only:
                    self.wfile.write(zip_bytes)
                return
            except Exception as e:
                self._send_json(500, {"error": f"Failed to generate vocal ZIP: {str(e)}"}, head_only=head_only)
                return

        elif parsed.path == "/api/dataset/vocal/profile":
            if os.path.exists(VOCAL_PROFILE_PATH):
                try:
                    with open(VOCAL_PROFILE_PATH, "r", encoding="utf-8") as f:
                        profile_data = json.load(f)
                    self._send_json(200, profile_data, head_only=head_only)
                    return
                except Exception:
                    pass
            self._send_json(404, {"error": "No calibrated vocal profile available"}, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/guitar/summary":
            manifest = {}
            if os.path.exists(GUITAR_MANIFEST_PATH):
                try:
                    with open(GUITAR_MANIFEST_PATH, "r", encoding="utf-8") as f:
                        manifest = json.load(f)
                except Exception:
                    manifest = {}

            sample_files = (
                [f for f in os.listdir(GUITAR_SAMPLES_DIR) if f.endswith(".wav")]
                if os.path.isdir(GUITAR_SAMPLES_DIR)
                else []
            )
            response = {
                "instrument": "guitar",
                "total_samples": len(manifest.get("samples", [])),
                "wav_file_count": len(sample_files),
                "manifest": manifest,
                "dataset_dir": GUITAR_DATASET_DIR,
            }
            self._send_json(200, response, head_only=head_only)
            return

        elif parsed.path == "/api/dataset/guitar/zip":
            try:
                zip_buffer = io.BytesIO()
                with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
                    if os.path.exists(GUITAR_MANIFEST_PATH):
                        zip_file.write(GUITAR_MANIFEST_PATH, arcname="manifest.json")
                    if os.path.isdir(GUITAR_SAMPLES_DIR):
                        for fname in sorted(os.listdir(GUITAR_SAMPLES_DIR)):
                            if fname.endswith(".wav"):
                                fpath = os.path.join(GUITAR_SAMPLES_DIR, fname)
                                zip_file.write(fpath, arcname=os.path.join("samples", fname))

                zip_bytes = zip_buffer.getvalue()
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", 'attachment; filename="guitar_acoustic_dataset.zip"')
                self.send_header("Content-Length", str(len(zip_bytes)))
                self.end_headers()
                if not head_only:
                    self.wfile.write(zip_bytes)
                return
            except Exception as e:
                self._send_json(500, {"error": f"Failed to generate guitar ZIP: {str(e)}"}, head_only=head_only)
                return

        elif parsed.path == "/api/dataset/guitar/profile":
            if os.path.exists(GUITAR_PROFILE_PATH):
                try:
                    with open(GUITAR_PROFILE_PATH, "r", encoding="utf-8") as f:
                        profile_data = json.load(f)
                    self._send_json(200, profile_data, head_only=head_only)
                    return
                except Exception:
                    pass
            self._send_json(404, {"error": "No calibrated guitar profile available"}, head_only=head_only)
            return

        elif parsed.path.startswith("/audio_dataset/ukulele/samples/"):
            rel = parsed.path[len("/audio_dataset/ukulele/samples/"):]
            self._serve_guarded_dir_with_range(UKULELE_SAMPLES_DIR, rel, head_only=head_only)
            return

        elif parsed.path.startswith("/audio_dataset/guitar/samples/"):
            rel = parsed.path[len("/audio_dataset/guitar/samples/"):]
            self._serve_guarded_dir_with_range(GUITAR_SAMPLES_DIR, rel, head_only=head_only)
            return

        elif parsed.path.startswith("/audio_dataset/vocal/samples/"):
            rel = parsed.path[len("/audio_dataset/vocal/samples/"):]
            self._serve_guarded_dir_with_range(VOCAL_SAMPLES_DIR, rel, head_only=head_only)
            return

        elif parsed.path.startswith("/audio_dataset/samples/"):
            rel = parsed.path[len("/audio_dataset/samples/"):]
            self._serve_guarded_dir_with_range(SAMPLES_DIR, rel, head_only=head_only)
            return

        elif parsed.path == "/session_recordings/index.json":
            if os.path.isfile(SESSION_INDEX_PATH):
                self._serve_file_with_range(
                    SESSION_INDEX_PATH,
                    content_type="application/json; charset=utf-8",
                    head_only=head_only,
                )
            else:
                self._send_json(200, {"recordings": [], "updated_at": None}, head_only=head_only)
            return

        elif parsed.path.startswith("/session_recordings/"):
            rel = parsed.path[len("/session_recordings/"):]
            self._serve_guarded_dir_with_range(SESSION_RECORDINGS_DIR, rel, head_only=head_only)
            return

        elif parsed.path == "/api/backing/packs":
            self._send_json(200, _list_backing_packs(), head_only=head_only)
            return

        elif parsed.path.startswith("/audio_backing/"):
            rel = parsed.path[len("/audio_backing/"):]
            self._serve_guarded_dir_with_range(
                AUDIO_BACKING_DIR,
                rel,
                cache_control=IMMUTABLE_CACHE_CONTROL,
                head_only=head_only,
            )
            return

        elif parsed.path.startswith("/assets/soundfonts/"):
            rel = parsed.path[len("/assets/soundfonts/"):]
            self._serve_guarded_dir_with_range(
                SOUNDFONTS_DIR,
                rel,
                cache_control=IMMUTABLE_CACHE_CONTROL,
                head_only=head_only,
            )
            return

        elif parsed.path.startswith("/js/vendor/"):
            rel = parsed.path[len("/js/vendor/"):]
            self._serve_guarded_dir_with_range(
                JS_VENDOR_DIR,
                rel,
                cache_control=IMMUTABLE_CACHE_CONTROL,
                head_only=head_only,
            )
            return

        elif parsed.path.startswith("/audio_packs/"):
            rel = parsed.path[len("/audio_packs/"):]
            self._serve_guarded_dir_with_range(
                AUDIO_PACKS_DIR,
                rel,
                cache_control=IMMUTABLE_CACHE_CONTROL,
                head_only=head_only,
            )
            return

        elif parsed.path == "/api/sessions/recordings":
            qs = urllib.parse.parse_qs(parsed.query)
            inst_filter = qs.get("instrument", [None])[0]
            with SESSION_INDEX_LOCK:
                index_data = _load_session_index()
            recs = list(index_data.get("recordings", []))
            if inst_filter in ("piano", "ukulele", "vocal", "guitar"):
                recs = [r for r in recs if r.get("instrument") == inst_filter]
            recs.sort(key=lambda r: r.get("completedAt") or r.get("savedAt") or "", reverse=True)
            self._send_json(
                200,
                {
                    "recordings": recs,
                    "total_recordings": len(recs),
                    "updated_at": index_data.get("updated_at"),
                    "recordings_dir": SESSION_RECORDINGS_DIR,
                },
                head_only=head_only,
            )
            return

        elif parsed.path.startswith("/api/sessions/recordings/"):
            rel = parsed.path[len("/api/sessions/recordings/"):].strip("/")
            parts = rel.split("/")
            if len(parts) == 2 and parts[0] in ("piano", "ukulele", "vocal", "guitar") and parts[1].endswith(".json"):
                inst = _sanitize_session_instrument(parts[0])
                sid = _sanitize_session_id(parts[1][:-5])
                meta_path = os.path.join(SESSION_RECORDINGS_DIR, inst, f"{sid}.json")
                if os.path.exists(meta_path):
                    try:
                        with open(meta_path, "r", encoding="utf-8") as f:
                            meta_data = json.load(f)
                        self._send_json(200, meta_data, head_only=head_only)
                        return
                    except Exception:
                        pass
            self._send_json(404, {"error": "Session recording metadata not found"}, head_only=head_only)
            return

        elif parsed.path == "/api/feedback":
            qs = urllib.parse.parse_qs(parsed.query)
            inst_filter = qs.get("instrument", [None])[0]
            level_filter = qs.get("level", qs.get("levelNumber", [None]))[0]
            lesson_filter = qs.get("lessonId", [None])[0]
            part_filter = qs.get("partId", [None])[0]
            self._send_json(
                200,
                _query_feedback(
                    instrument=inst_filter,
                    level=level_filter,
                    lesson_id=lesson_filter,
                    part_id=part_filter,
                ),
                head_only=head_only,
            )
            return

        elif parsed.path == "/api/feedback/export":
            qs = urllib.parse.parse_qs(parsed.query)
            inst_filter = qs.get("instrument", [None])[0]
            level_filter = qs.get("level", qs.get("levelNumber", [None]))[0]
            lesson_filter = qs.get("lessonId", [None])[0]
            part_filter = qs.get("partId", [None])[0]
            self._send_json(
                200,
                _query_feedback(
                    instrument=inst_filter,
                    level=level_filter,
                    lesson_id=lesson_filter,
                    part_id=part_filter,
                    include_exported_at=True,
                ),
                head_only=head_only,
                extra_headers={"Content-Disposition": 'attachment; filename="learn_music_feedback.json"'},
                indent=2,
            )
            return

        if head_only:
            super().do_HEAD()
        else:
            super().do_GET()

    def do_POST(self):
        if not self._validate_host_and_origin(head_only=False):
            return
        parsed = urllib.parse.urlparse(self.path)
        raw_cl = self.headers.get("Content-Length")
        if raw_cl is None:
            content_len = 0
        else:
            cl_str = raw_cl.strip()
            if not cl_str.isascii() or not cl_str.isdigit():
                self._send_json_error(400, "Invalid Content-Length")
                return
            content_len = int(cl_str)
            if content_len > 50 * 1024 * 1024:
                self._send_json_error(413, "Payload too large")
                return
        post_body = self.rfile.read(content_len) if content_len > 0 else b""

        if parsed.path == "/api/parse-midi":
            result = MidiParser.parse(post_body)
            self._send_json(200, result)
            return

        elif parsed.path == "/api/songs/save":
            try:
                data = json.loads(post_body.decode("utf-8"))
                if not isinstance(data, dict):
                    raise ValueError("Song payload must be a JSON object")
                ServerFingeringEngine.ensure_song_fingering(data)
                song_id = _sanitize_song_id(data.get("id"))
                data["id"] = song_id
                filepath = _ensure_under_dir(SONGS_DIR, f"{song_id}.json")
                _atomic_write_bytes(filepath, json.dumps(data, indent=2).encode("utf-8"))
                self._send_json(200, {"success": True, "id": song_id})
            except Exception as e:
                self._send_json(400, {"error": str(e)})
            return

        elif parsed.path == "/api/dataset/sample":
            try:
                os.makedirs(SAMPLES_DIR, exist_ok=True)
                data = json.loads(post_body.decode("utf-8"))
                meta = data.get("metadata", {})
                if not isinstance(meta, dict):
                    meta = {}
                audio_b64 = data.get("audioBase64") or ""
                if not isinstance(audio_b64, str):
                    audio_b64 = ""

                step_id = str(meta.get("id") or f"sample_{int(time.time())}").strip() or f"sample_{int(time.time())}"
                filename = _sanitize_sample_filename(meta.get("filename"), step_id, default_prefix="")
                wav_path = _ensure_under_dir(SAMPLES_DIR, filename)

                # Write audio WAV file
                if audio_b64:
                    cleaned_b64 = audio_b64.split("base64,", 1)[1] if "base64," in audio_b64 else audio_b64
                    wav_bytes = base64.b64decode(cleaned_b64)
                    _atomic_write_bytes(wav_path, wav_bytes)
                    meta["file_size_bytes"] = len(wav_bytes)

                meta["id"] = step_id
                meta["filename"] = filename
                meta["saved_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                meta["audio_url"] = f"/audio_dataset/samples/{filename}"

                # Update manifest.json
                manifest = {"samples": [], "updated_at": meta["saved_at"]}
                if os.path.exists(MANIFEST_PATH):
                    try:
                        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
                            manifest = json.load(f)
                    except Exception:
                        manifest = {"samples": [], "updated_at": meta["saved_at"]}

                if "samples" not in manifest or not isinstance(manifest["samples"], list):
                    manifest["samples"] = []

                # Replace existing record for this step or append
                prev_filename = None
                existing_idx = next((i for i, s in enumerate(manifest["samples"]) if s.get("id") == step_id), None)
                if existing_idx is not None:
                    old_fn = manifest["samples"][existing_idx].get("filename")
                    if isinstance(old_fn, str) and old_fn and old_fn != filename:
                        prev_filename = old_fn
                    manifest["samples"][existing_idx] = meta
                else:
                    manifest["samples"].append(meta)

                manifest["updated_at"] = meta["saved_at"]
                _atomic_write_bytes(MANIFEST_PATH, json.dumps(manifest, indent=2).encode("utf-8"))

                if prev_filename and not any(s.get("filename") == prev_filename for s in manifest["samples"]):
                    try:
                        old_path = _ensure_under_dir(SAMPLES_DIR, prev_filename)
                        if os.path.isfile(old_path):
                            os.remove(old_path)
                    except Exception:
                        pass

                self._send_json(200, {
                    "success": True,
                    "filename": filename,
                    "total_samples": len(manifest["samples"]),
                    "sample": meta
                })
            except Exception as e:
                self._send_json(400, {"error": f"Failed to save sample: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/recalibrate":
            try:
                script_path = os.path.join(BASE_DIR, "scripts", "calibrate_and_benchmark.py")
                proc = subprocess.run(
                    [sys.executable, script_path],
                    cwd=BASE_DIR,
                    capture_output=True,
                    text=True,
                    timeout=60
                )
                if proc.returncode != 0:
                    raise RuntimeError(proc.stderr or proc.stdout or "Calibration script failed")

                profile_path = os.path.join(DATASET_DIR, "calibrated_profile.json")
                with open(profile_path, "r", encoding="utf-8") as f:
                    profile_data = json.load(f)

                self._send_json(200, {
                    "success": True,
                    "profile": profile_data
                })
            except Exception as e:
                self._send_json(500, {"error": f"Recalibration failed: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/reset":
            try:
                os.makedirs(SAMPLES_DIR, exist_ok=True)
                for fname in os.listdir(SAMPLES_DIR):
                    fpath = os.path.join(SAMPLES_DIR, fname)
                    if os.path.isfile(fpath):
                        os.remove(fpath)
                piano_profile_path = os.path.join(DATASET_DIR, "calibrated_profile.json")
                if os.path.isfile(piano_profile_path):
                    os.remove(piano_profile_path)

                _atomic_write_bytes(
                    MANIFEST_PATH,
                    json.dumps(
                        {"samples": [], "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())},
                        indent=2,
                    ).encode("utf-8"),
                )
                self._send_json(200, {"success": True, "message": "Dataset reset successfully."})
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        elif parsed.path == "/api/dataset/ukulele/sample":
            try:
                os.makedirs(UKULELE_SAMPLES_DIR, exist_ok=True)
                data = json.loads(post_body.decode("utf-8"))
                meta = data.get("metadata", {})
                if not isinstance(meta, dict):
                    meta = {}
                audio_b64 = data.get("audioBase64") or ""
                if not isinstance(audio_b64, str):
                    audio_b64 = ""

                step_id = str(meta.get("id") or f"uku_sample_{int(time.time())}").strip() or f"uku_sample_{int(time.time())}"
                filename = _sanitize_sample_filename(meta.get("filename"), step_id, default_prefix="uku_")
                wav_path = _ensure_under_dir(UKULELE_SAMPLES_DIR, filename)

                if audio_b64:
                    cleaned_b64 = audio_b64.split("base64,", 1)[1] if "base64," in audio_b64 else audio_b64
                    wav_bytes = base64.b64decode(cleaned_b64)
                    _atomic_write_bytes(wav_path, wav_bytes)
                    meta["file_size_bytes"] = len(wav_bytes)

                meta["id"] = step_id
                meta["filename"] = filename
                meta["instrument"] = "ukulele"
                meta["saved_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                meta["audio_url"] = f"/audio_dataset/ukulele/samples/{filename}"

                manifest = {"instrument": "ukulele", "samples": [], "updated_at": meta["saved_at"]}
                if os.path.exists(UKULELE_MANIFEST_PATH):
                    try:
                        with open(UKULELE_MANIFEST_PATH, "r", encoding="utf-8") as f:
                            manifest = json.load(f)
                    except Exception:
                        manifest = {"instrument": "ukulele", "samples": [], "updated_at": meta["saved_at"]}

                if "samples" not in manifest or not isinstance(manifest["samples"], list):
                    manifest["samples"] = []

                prev_filename = None
                existing_idx = next((i for i, s in enumerate(manifest["samples"]) if s.get("id") == step_id), None)
                if existing_idx is not None:
                    old_fn = manifest["samples"][existing_idx].get("filename")
                    if isinstance(old_fn, str) and old_fn and old_fn != filename:
                        prev_filename = old_fn
                    manifest["samples"][existing_idx] = meta
                else:
                    manifest["samples"].append(meta)

                manifest["instrument"] = "ukulele"
                manifest["updated_at"] = meta["saved_at"]
                _atomic_write_bytes(UKULELE_MANIFEST_PATH, json.dumps(manifest, indent=2).encode("utf-8"))

                if prev_filename and not any(s.get("filename") == prev_filename for s in manifest["samples"]):
                    try:
                        old_path = _ensure_under_dir(UKULELE_SAMPLES_DIR, prev_filename)
                        if os.path.isfile(old_path):
                            os.remove(old_path)
                    except Exception:
                        pass

                self._send_json(200, {
                    "success": True,
                    "instrument": "ukulele",
                    "filename": filename,
                    "total_samples": len(manifest["samples"]),
                    "sample": meta,
                })
            except Exception as e:
                self._send_json(400, {"error": f"Failed to save ukulele sample: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/ukulele/recalibrate":
            try:
                wav_files = (
                    [f for f in os.listdir(UKULELE_SAMPLES_DIR) if f.endswith(".wav")]
                    if os.path.isdir(UKULELE_SAMPLES_DIR)
                    else []
                )
                if not os.path.exists(UKULELE_MANIFEST_PATH) or len(wav_files) == 0:
                    self._send_json(400, {
                        "success": False,
                        "error": "No recorded ukulele WAV samples found. Record Room Silence and open-string steps first.",
                    })
                    return

                script_path = os.path.join(BASE_DIR, "scripts", "calibrate_ukulele.py")
                proc = subprocess.run(
                    [sys.executable, script_path, "--real-wavs"],
                    cwd=BASE_DIR,
                    capture_output=True,
                    text=True,
                    timeout=60,
                )
                if proc.returncode != 0:
                    raise RuntimeError(proc.stderr or proc.stdout or "Ukulele calibration script failed")

                with open(UKULELE_PROFILE_PATH, "r", encoding="utf-8") as f:
                    profile_data = json.load(f)

                self._send_json(200, {
                    "success": True,
                    "instrument": "ukulele",
                    "profile": profile_data,
                })
            except Exception as e:
                self._send_json(500, {"error": f"Ukulele recalibration failed: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/ukulele/reset":
            try:
                os.makedirs(UKULELE_SAMPLES_DIR, exist_ok=True)
                for fname in os.listdir(UKULELE_SAMPLES_DIR):
                    fpath = os.path.join(UKULELE_SAMPLES_DIR, fname)
                    if os.path.isfile(fpath):
                        os.remove(fpath)
                if os.path.isfile(UKULELE_PROFILE_PATH):
                    os.remove(UKULELE_PROFILE_PATH)

                _atomic_write_bytes(
                    UKULELE_MANIFEST_PATH,
                    json.dumps(
                        {
                            "instrument": "ukulele",
                            "samples": [],
                            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        },
                        indent=2,
                    ).encode("utf-8"),
                )
                self._send_json(200, {
                    "success": True,
                    "instrument": "ukulele",
                    "message": "Ukulele dataset reset successfully.",
                })
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        elif parsed.path == "/api/dataset/vocal/sample":
            try:
                os.makedirs(VOCAL_SAMPLES_DIR, exist_ok=True)
                data = json.loads(post_body.decode("utf-8"))
                meta = data.get("metadata", {})
                if not isinstance(meta, dict):
                    meta = {}
                audio_b64 = data.get("audioBase64") or ""
                if not isinstance(audio_b64, str):
                    audio_b64 = ""

                step_id = str(meta.get("id") or f"voc_sample_{int(time.time())}").strip() or f"voc_sample_{int(time.time())}"
                filename = _sanitize_sample_filename(meta.get("filename"), step_id, default_prefix="voc_")
                wav_path = _ensure_under_dir(VOCAL_SAMPLES_DIR, filename)

                if audio_b64:
                    cleaned_b64 = audio_b64.split("base64,", 1)[1] if "base64," in audio_b64 else audio_b64
                    wav_bytes = base64.b64decode(cleaned_b64)
                    _atomic_write_bytes(wav_path, wav_bytes)
                    meta["file_size_bytes"] = len(wav_bytes)

                meta["id"] = step_id
                meta["filename"] = filename
                meta["instrument"] = "vocal"
                meta["saved_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                meta["audio_url"] = f"/audio_dataset/vocal/samples/{filename}"

                manifest = {"instrument": "vocal", "samples": [], "updated_at": meta["saved_at"]}
                if os.path.exists(VOCAL_MANIFEST_PATH):
                    try:
                        with open(VOCAL_MANIFEST_PATH, "r", encoding="utf-8") as f:
                            manifest = json.load(f)
                    except Exception:
                        manifest = {"instrument": "vocal", "samples": [], "updated_at": meta["saved_at"]}

                if "samples" not in manifest or not isinstance(manifest["samples"], list):
                    manifest["samples"] = []

                prev_filename = None
                existing_idx = next((i for i, s in enumerate(manifest["samples"]) if s.get("id") == step_id), None)
                if existing_idx is not None:
                    old_fn = manifest["samples"][existing_idx].get("filename")
                    if isinstance(old_fn, str) and old_fn and old_fn != filename:
                        prev_filename = old_fn
                    manifest["samples"][existing_idx] = meta
                else:
                    manifest["samples"].append(meta)

                manifest["instrument"] = "vocal"
                manifest["updated_at"] = meta["saved_at"]
                _atomic_write_bytes(VOCAL_MANIFEST_PATH, json.dumps(manifest, indent=2).encode("utf-8"))

                if prev_filename and not any(s.get("filename") == prev_filename for s in manifest["samples"]):
                    try:
                        old_path = _ensure_under_dir(VOCAL_SAMPLES_DIR, prev_filename)
                        if os.path.isfile(old_path):
                            os.remove(old_path)
                    except Exception:
                        pass

                self._send_json(200, {
                    "success": True,
                    "instrument": "vocal",
                    "filename": filename,
                    "total_samples": len(manifest["samples"]),
                    "sample": meta,
                })
            except Exception as e:
                self._send_json(400, {"error": f"Failed to save vocal sample: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/vocal/recalibrate":
            try:
                wav_files = (
                    [f for f in os.listdir(VOCAL_SAMPLES_DIR) if f.endswith(".wav")]
                    if os.path.isdir(VOCAL_SAMPLES_DIR)
                    else []
                )
                if not os.path.exists(VOCAL_MANIFEST_PATH) or len(wav_files) == 0:
                    self._send_json(400, {
                        "success": False,
                        "error": "No recorded vocal WAV samples found. Record Room Silence and voice range steps first.",
                    })
                    return

                script_path = os.path.join(BASE_DIR, "scripts", "calibrate_vocal.py")
                proc = subprocess.run(
                    [sys.executable, script_path, "--real-wavs"],
                    cwd=BASE_DIR,
                    capture_output=True,
                    text=True,
                    timeout=60,
                )
                if proc.returncode != 0:
                    raise RuntimeError(proc.stderr or proc.stdout or "Vocal calibration script failed")

                with open(VOCAL_PROFILE_PATH, "r", encoding="utf-8") as f:
                    profile_data = json.load(f)

                self._send_json(200, {
                    "success": True,
                    "instrument": "vocal",
                    "profile": profile_data,
                })
            except Exception as e:
                self._send_json(500, {"error": f"Vocal recalibration failed: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/vocal/reset":
            try:
                os.makedirs(VOCAL_SAMPLES_DIR, exist_ok=True)
                for fname in os.listdir(VOCAL_SAMPLES_DIR):
                    fpath = os.path.join(VOCAL_SAMPLES_DIR, fname)
                    if os.path.isfile(fpath):
                        os.remove(fpath)
                if os.path.isfile(VOCAL_PROFILE_PATH):
                    os.remove(VOCAL_PROFILE_PATH)

                _atomic_write_bytes(
                    VOCAL_MANIFEST_PATH,
                    json.dumps(
                        {
                            "instrument": "vocal",
                            "samples": [],
                            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        },
                        indent=2,
                    ).encode("utf-8"),
                )
                self._send_json(200, {
                    "success": True,
                    "instrument": "vocal",
                    "message": "Vocal dataset reset successfully.",
                })
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        elif parsed.path == "/api/dataset/guitar/sample":
            try:
                os.makedirs(GUITAR_SAMPLES_DIR, exist_ok=True)
                data = json.loads(post_body.decode("utf-8"))
                meta = data.get("metadata", {})
                if not isinstance(meta, dict):
                    meta = {}
                audio_b64 = data.get("audioBase64") or ""
                if not isinstance(audio_b64, str):
                    audio_b64 = ""

                step_id = str(meta.get("id") or f"gtr_sample_{int(time.time())}").strip() or f"gtr_sample_{int(time.time())}"
                filename = _sanitize_sample_filename(meta.get("filename"), step_id, default_prefix="gtr_")
                wav_path = _ensure_under_dir(GUITAR_SAMPLES_DIR, filename)

                if audio_b64:
                    cleaned_b64 = audio_b64.split("base64,", 1)[1] if "base64," in audio_b64 else audio_b64
                    wav_bytes = base64.b64decode(cleaned_b64)
                    _atomic_write_bytes(wav_path, wav_bytes)
                    meta["file_size_bytes"] = len(wav_bytes)

                meta["id"] = step_id
                meta["filename"] = filename
                meta["instrument"] = "guitar"
                meta["saved_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                meta["audio_url"] = f"/audio_dataset/guitar/samples/{filename}"

                manifest = {"instrument": "guitar", "samples": [], "updated_at": meta["saved_at"]}
                if os.path.exists(GUITAR_MANIFEST_PATH):
                    try:
                        with open(GUITAR_MANIFEST_PATH, "r", encoding="utf-8") as f:
                            manifest = json.load(f)
                    except Exception:
                        manifest = {"instrument": "guitar", "samples": [], "updated_at": meta["saved_at"]}

                if "samples" not in manifest or not isinstance(manifest["samples"], list):
                    manifest["samples"] = []

                prev_filename = None
                existing_idx = next((i for i, s in enumerate(manifest["samples"]) if s.get("id") == step_id), None)
                if existing_idx is not None:
                    old_fn = manifest["samples"][existing_idx].get("filename")
                    if isinstance(old_fn, str) and old_fn and old_fn != filename:
                        prev_filename = old_fn
                    manifest["samples"][existing_idx] = meta
                else:
                    manifest["samples"].append(meta)

                manifest["instrument"] = "guitar"
                manifest["updated_at"] = meta["saved_at"]
                _atomic_write_bytes(GUITAR_MANIFEST_PATH, json.dumps(manifest, indent=2).encode("utf-8"))

                if prev_filename and not any(s.get("filename") == prev_filename for s in manifest["samples"]):
                    try:
                        old_path = _ensure_under_dir(GUITAR_SAMPLES_DIR, prev_filename)
                        if os.path.isfile(old_path):
                            os.remove(old_path)
                    except Exception:
                        pass

                self._send_json(200, {
                    "success": True,
                    "instrument": "guitar",
                    "filename": filename,
                    "total_samples": len(manifest["samples"]),
                    "sample": meta,
                })
            except Exception as e:
                self._send_json(400, {"error": f"Failed to save guitar sample: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/guitar/recalibrate":
            try:
                wav_files = (
                    [f for f in os.listdir(GUITAR_SAMPLES_DIR) if f.endswith(".wav")]
                    if os.path.isdir(GUITAR_SAMPLES_DIR)
                    else []
                )
                if not os.path.exists(GUITAR_MANIFEST_PATH) or len(wav_files) == 0:
                    self._send_json(400, {
                        "success": False,
                        "error": "No recorded guitar WAV samples found. Record Room Silence and open-string steps first.",
                    })
                    return

                proc = subprocess.run(
                    [sys.executable, CALIBRATE_GUITAR_SCRIPT, "--real-wavs"],
                    cwd=BASE_DIR,
                    capture_output=True,
                    text=True,
                    timeout=120,
                )
                if proc.returncode != 0:
                    raise RuntimeError(proc.stderr or proc.stdout or "Guitar calibration script failed")

                with open(GUITAR_PROFILE_PATH, "r", encoding="utf-8") as f:
                    profile_data = json.load(f)

                self._send_json(200, {
                    "success": True,
                    "instrument": "guitar",
                    "profile": profile_data,
                })
            except Exception as e:
                self._send_json(500, {"error": f"Guitar recalibration failed: {str(e)}"})
            return

        elif parsed.path == "/api/dataset/guitar/reset":
            try:
                os.makedirs(GUITAR_SAMPLES_DIR, exist_ok=True)
                for fname in os.listdir(GUITAR_SAMPLES_DIR):
                    fpath = os.path.join(GUITAR_SAMPLES_DIR, fname)
                    if os.path.isfile(fpath):
                        os.remove(fpath)
                if os.path.isfile(GUITAR_PROFILE_PATH):
                    os.remove(GUITAR_PROFILE_PATH)

                _atomic_write_bytes(
                    GUITAR_MANIFEST_PATH,
                    json.dumps(
                        {
                            "instrument": "guitar",
                            "samples": [],
                            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        },
                        indent=2,
                    ).encode("utf-8"),
                )
                self._send_json(200, {
                    "success": True,
                    "instrument": "guitar",
                    "message": "Guitar dataset reset successfully.",
                })
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        elif parsed.path == "/api/sessions/recording/audio":
            try:
                qs = urllib.parse.parse_qs(parsed.query)
                inst = _sanitize_session_instrument(qs.get("instrument", ["piano"])[0])
                sid = _sanitize_session_id(qs.get("sessionId", ["session"])[0])
                if not post_body or len(post_body) < 44 or post_body[:4] != b"RIFF":
                    raise ValueError("Invalid or empty WAV payload")
                inst_dir = os.path.join(SESSION_RECORDINGS_DIR, inst)
                filename = f"{sid}.wav"
                wav_path = os.path.join(inst_dir, filename)
                _atomic_write_bytes(wav_path, post_body)
                self._send_json(200, {
                    "success": True,
                    "instrument": inst,
                    "sessionId": sid,
                    "filename": filename,
                    "audio_url": f"/session_recordings/{inst}/{filename}",
                    "file_size_bytes": len(post_body),
                })
            except Exception as e:
                self._send_json(400, {"error": f"Failed to save session audio: {str(e)}"})
            return

        elif parsed.path == "/api/sessions/recording/meta":
            try:
                telemetry = json.loads(post_body.decode("utf-8"))
                inst = _sanitize_session_instrument(telemetry.get("instrument", "piano"))
                sid = _sanitize_session_id(telemetry.get("sessionId") or telemetry.get("partId") or telemetry.get("songId") or "session")
                saved_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

                telemetry["instrument"] = inst
                telemetry["sessionId"] = sid
                telemetry["savedAt"] = saved_at
                audio_info = telemetry.setdefault("audio", {})
                audio_info.setdefault("filename", f"{sid}.wav")
                audio_info.setdefault("audioUrl", f"/session_recordings/{inst}/{sid}.wav")

                inst_dir = os.path.join(SESSION_RECORDINGS_DIR, inst)
                meta_path = os.path.join(inst_dir, f"{sid}.json")
                _atomic_write_bytes(meta_path, json.dumps(telemetry, indent=2).encode("utf-8"))

                acc = telemetry.get("accuracyBreakdown", {})
                pb = telemetry.get("playback", {})
                summary_entry = {
                    "key": f"{inst}:{sid}",
                    "instrument": inst,
                    "sessionType": telemetry.get("sessionType", "song"),
                    "sessionId": sid,
                    "partId": telemetry.get("partId"),
                    "songId": telemetry.get("songId"),
                    "pieceTitle": telemetry.get("pieceTitle", sid),
                    "lessonTitle": telemetry.get("lessonTitle"),
                    "level": telemetry.get("level"),
                    "partNumber": telemetry.get("partNumber"),
                    "mode": pb.get("mode", "flow"),
                    "bpm": pb.get("bpm"),
                    "tempoMultiplier": pb.get("tempoMultiplier", 1.0),
                    "accuracy": acc.get("accuracy", 0),
                    "perfectCount": acc.get("perfectCount", 0),
                    "goodCount": acc.get("goodCount", 0),
                    "missedCount": acc.get("missedCount", 0),
                    "wrongCount": acc.get("wrongCount", 0),
                    "totalActiveNotes": acc.get("totalActiveNotes", 0),
                    "durationSec": audio_info.get("durationSec", 0),
                    "fileSizeBytes": audio_info.get("fileSizeBytes", 0),
                    "audioUrl": f"/session_recordings/{inst}/{sid}.wav",
                    "telemetryUrl": f"/api/sessions/recordings/{inst}/{sid}.json",
                    "completedAt": telemetry.get("completedAt", saved_at),
                    "savedAt": saved_at,
                }

                with SESSION_INDEX_LOCK:
                    index_data = _load_session_index()
                    recs = [r for r in index_data.get("recordings", []) if r.get("key") != summary_entry["key"]]
                    recs.append(summary_entry)
                    recs.sort(key=lambda r: r.get("completedAt") or r.get("savedAt") or "", reverse=True)
                    index_data["recordings"] = recs
                    index_data["updated_at"] = saved_at
                    _atomic_write_bytes(SESSION_INDEX_PATH, json.dumps(index_data, indent=2).encode("utf-8"))
                    total_recs = len(recs)

                self._send_json(200, {
                    "success": True,
                    "entry": summary_entry,
                    "telemetry_url": summary_entry["telemetryUrl"],
                    "total_recordings": total_recs,
                })
            except Exception as e:
                self._send_json(400, {"error": f"Failed to save session metadata: {str(e)}"})
            return

        elif parsed.path == "/api/feedback":
            try:
                data = json.loads(post_body.decode("utf-8"))
                result = _save_feedback_entry(data)
                self._send_json(200, result)
            except Exception as e:
                self._send_json(400, {"ok": False, "error": str(e)})
            return

        self._send_json_error(404, f"Unknown endpoint: {parsed.path}")


def run_server():
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    socketserver.ThreadingTCPServer.daemon_threads = True
    socketserver.ThreadingTCPServer.request_queue_size = 128
    with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), PianoAppRequestHandler) as httpd:
        print(f"🎵 Music Learner Server running at:")
        print(f"   Local:   http://localhost:{PORT}")
        print(f"   Network: http://127.0.0.1:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down server.")


if __name__ == "__main__":
    run_server()
