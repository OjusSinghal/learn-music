# Learning Feedback Store (`learning_feedback/`)

Optional per-session practice feedback (1–5 star rating, quick tags, written notes, and structured lesson/part/session metrics) persisted locally across both **Browser/Desktop (`server.py`)** and **Android (`LocalAppServer.kt` + `AppDataStore.kt`)** so cumulative learner feedback guides future curriculum batches (Levels 3–4, 5–6, 7–8, and 9).

> **Privacy & Git Hygiene:** The user's live log `learning_feedback/feedback_log.json` and any temporary atomic-write files (`learning_feedback/*.tmp`) are strictly `.gitignore`d and are never bundled into the Android APK (`syncWebAssets`).

---

## On-Device Storage Paths (Browser ↔ Android Parity)

| Platform | Path | Persistence & Isolation |
|---|---|---|
| Browser / Desktop (`server.py`) | `learning_feedback/feedback_log.json` | Thread-safe (`FEEDBACK_LOCK`), atomic temp file (`*.tmp`) + `os.replace()` |
| Android (`AppDataStore.kt`) | `filesDir/learning_feedback/feedback_log.json` | Synchronized, atomic temp file (`*.tmp`) + `Files.move(ATOMIC_MOVE, REPLACE_EXISTING)`; strictly isolated from Piano/Ukulele/Guitar/Vocal datasets and `backing_cache/` |

---

## REST API Contract (`server.py` ↔ `LocalAppServer.kt`)

### 1. `POST /api/feedback`

Creates a new feedback entry or updates an existing entry in place when `id` matches (upsert-by-`id`, preventing duplicate rows when editing a just-saved note).

**Request Body (`application/json`):**
```json
{
  "id": "optional_client_id",
  "instrument": "piano|ukulele|guitar|vocal",
  "levelNumber": 1,
  "lessonId": "uku_l1_2",
  "lessonTitle": "Frère Jacques",
  "partId": "uku_l1_2_p2",
  "partType": "chords",
  "isInstrumental": false,
  "rating": 4,
  "tags": ["Great song", "Too easy"],
  "comment": "Optional written feedback...",
  "sessionMetrics": {
    "accuracy": 92.4,
    "stars": 3,
    "tempoMultiplier": 0.9,
    "practiceMode": "flow",
    "playAlongEnabled": true,
    "backingEnabled": true,
    "vocalEnabled": true,
    "completed": true
  }
}
```

**Validation & Sanitization:**
- Requires either a `rating` integer in `1..5` **or** a non-empty trimmed `comment` (otherwise returns HTTP `400` `{ "ok": false, "error": "..." }`).
- Rejects non-integer ratings (including booleans/floats) or ratings outside `1..5` with HTTP `400`.
- Clamps `comment` to `<= 4000` characters, `tags` to `<= 12` deduplicated short strings (`<= 48` chars each).
- Preserves original ISO-8601 UTC `timestamp` on upsert-by-`id` while refreshing `updatedAt`.

**Response (`200 OK`):**
```json
{
  "ok": true,
  "round": 2,
  "clearedAt": "2026-12-09T16:00:00.000Z",
  "entry": {
    "id": "fb_1733541234000_a1b2c3d4",
    "timestamp": "2026-12-07T03:15:00.123Z",
    "updatedAt": "2026-12-07T03:15:00.123Z",
    "instrument": "ukulele",
    "levelNumber": 1,
    "lessonId": "uku_l1_2",
    "lessonTitle": "Frère Jacques",
    "partId": "uku_l1_2_p2",
    "partType": "chords",
    "isInstrumental": false,
    "rating": 4,
    "tags": ["Great song", "Too easy"],
    "comment": "Optional written feedback...",
    "sessionMetrics": {
      "accuracy": 92.4,
      "stars": 3,
      "tempoMultiplier": 0.9,
      "practiceMode": "flow",
      "playAlongEnabled": true,
      "backingEnabled": true,
      "vocalEnabled": true,
      "completed": true
    }
  },
  "totalCount": 1
}
```

### 2. `GET /api/feedback`

Returns filtered session feedback entries (newest first) along with aggregated summary statistics.

**Optional Query Parameters (combinable with logical AND):**
- `?instrument=piano|ukulele|guitar|vocal`
- `?level=1` (also accepts `?levelNumber=1`)
- `?lessonId=uku_l1_2`
- `?partId=uku_l1_2_p2`

**Response (`200 OK`):**
```json
{
  "ok": true,
  "version": 1,
  "round": 2,
  "clearedAt": "2026-12-09T16:00:00.000Z",
  "count": 1,
  "totalCount": 5,
  "summary": {
    "averageRating": 4.0,
    "ratedCount": 1,
    "byInstrument": {
      "ukulele": { "count": 1, "ratedCount": 1, "avgRating": 4.0 }
    },
    "byLevel": {
      "1": { "count": 1, "ratedCount": 1, "avgRating": 4.0 }
    },
    "topTags": {
      "Great song": 1,
      "Too easy": 1
    }
  },
  "entries": [ ... ]
}
```

### 3. `GET /api/feedback/export`

Returns HTTP `200` with `Content-Type: application/json; charset=utf-8` and `Content-Disposition: attachment; filename="learn_music_feedback.json"`, containing the pretty-printed structured JSON export (`ok`, `version`, `exportedAt`, `count`, `totalCount`, `summary`, `entries`). Supports the same optional query filters as `GET /api/feedback`.

---

## On-Disk File Format (`feedback_log.json`)

```json
{
  "version": 1,
  "round": 2,
  "clearedAt": "2026-12-09T16:00:00.000Z",
  "updatedAt": "2026-12-09T16:00:00.000Z",
  "entries": [ ... ]
}
```

---

## Round Archival & Clean Reset Workflow (`feedback_data/`)

When a testing round concludes (e.g., Round 1 Ukulele L1–L2):
1. Snapshot `learning_feedback/feedback_log.json` verbatim (plus `round`, `scope`, `archivedAt`, and `summary`) into `feedback_data/round_<N>_<instrument>_<scope>_<YYYY-MM-DD>.json`.
2. Reset live `learning_feedback/feedback_log.json` to `{"version": 1, "round": N + 1, "clearedAt": "<ISO UTC>", "updatedAt": "<ISO UTC>", "entries": []}`.
3. On next browser/WebView load, `SessionFeedbackManager.loadFeedback()` reads `round` and `clearedAt` from `GET /api/feedback` and purges all pre-clear / earlier-round cached entries from `localStorage["music_learner_session_feedback_v1"]` (including any stale `pendingSync: true` entries) so archived feedback never resurrects in the next round.
4. Both `learning_feedback/` and `feedback_data/` are excluded from Android APK packaging (`syncWebAssets` allowlist).
