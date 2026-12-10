> [SKILL.md](../../SKILL.md) / [Architecture](./README.md) / **REST API & Storage**

# Backend REST API (`18 GET + 17 POST`) & Isolated Storage Contract

Every route below **MUST** exist with identical HTTP methods, query parameters, JSON/binary schemas, status codes (`200`/`206`/`400`/`403`/`404`/`416`), `HEAD` support on all GET routes, `64 KB` chunked streaming `Range` support, immutable media `Cache-Control: public, max-age=86400`, strict loopback `Host`/`Origin` `403` guards (zero `*` CORS), segment-based path-traversal `403` guards, and 4-way Piano↔Ukulele↔Guitar↔Vocal isolation on **both** `server.py` (`ThreadingTCPServer`, `request_queue_size = 128`, `daemon_threads = True`) and Android's `LocalAppServer.kt` + `AppDataStore.kt`.

---

## 1. Songs, MIDI & Real-Song Backing Packs (`2 GET` + `2 POST`)
- `GET /api/songs`
- `GET /api/backing/packs` — Inventory of bundled `audio_backing/l1_l2/` (`total_l1_l2: 34`), `audio_backing/l3_l4/` (`total_l3_l4: 16`, `total_curriculum_tracks: 50`), optional `audio_backing/demos/`, `assets/soundfonts/`, and local `audio_packs/` / Android `filesDir/backing_cache/` recognizing `pack_manifest.json`/`pack.json`/`manifest.json`.
- `POST /api/songs/save`
- `POST /api/parse-midi`
- **64 KB Chunked `Range 206`/`416` (`HEAD` supported)** on `/audio_backing/l1_l2/`, `/audio_backing/l3_l4/`, `/audio_backing/`, `/assets/soundfonts/`, `/js/vendor/`, and percent-encoded `/audio_packs/<pack_id>/<file>`.

## 2. Optional Per-Session Feedback (`2 GET` + `1 POST`)
- Isolated storage: `.gitignore`d `learning_feedback/feedback_log.json` (Desktop) / `filesDir/learning_feedback/feedback_log.json` (Android). Never bundled in APK. Schema & archival workflow documented in `learning_feedback/README.md` & `feedback_data/README.md`.
- `POST /api/feedback`: Validates integer `1..5` rating or non-empty trimmed comment (`400` on invalid payload), clamps comment `<= 4000` chars & tags `<= 12` unique `<= 48` chars, upsert-by-`id`, preserves monotonic `round` & `clearedAt`, thread-safe atomic temp + replace write (`fd.sync()` on Android).
- `GET /api/feedback`: Combinable filters `?instrument=`, `?level=`/`?levelNumber=` (with blank-`level` fallback), `?lessonId=`, `?partId=`; returns `round`, `clearedAt`, newest-first `(timestamp, id)` deterministic entries + aggregated summary math.
- `GET` & `HEAD /api/feedback/export`: `Content-Type: application/json; charset=utf-8`, `Content-Disposition: attachment; filename="learn_music_feedback.json"`, including `round` & `clearedAt` (intercepted via native Share Sheet on Android).
- **`round`/`clearedAt` Anti-Resurrection**: Historical rounds archive into `feedback_data/round_<N>_<inst>_<scope>_<YYYY-MM-DD>.json` (excluded from APK). On unfiltered `loadFeedback()`, `SessionFeedbackManager` compares server `(round, clearedAt)` against `localStorage["music_learner_session_feedback_v1"]` and purges earlier-round / pre-`clearedAt` entries (including offline `pendingSync: true` drafts) while keeping genuinely post-clear entries.

## 3. Isolated 4-Instrument Acoustic Datasets (`12 GET` + `12 POST`)
Resetting one instrument NEVER touches the others:
- **Piano (`audio_dataset/`, `3 GET` + `3 POST`)**: `GET /api/dataset/{summary,profile,zip}`, `POST /api/dataset/{sample,recalibrate,reset}`, Range `206` `GET /audio_dataset/samples/<file>`.
- **Ukulele (`audio_dataset/ukulele/`, `3 GET` + `3 POST`)**: `GET /api/dataset/ukulele/{summary,profile,zip}`, `POST /api/dataset/ukulele/{sample,recalibrate,reset}`, Range `206` `GET /audio_dataset/ukulele/samples/<file>`.
- **Acoustic Guitar (`audio_dataset/guitar/`, `3 GET` + `3 POST`)**:
  - `GET /api/dataset/guitar/{summary,profile,zip}` (`guitar_acoustic_dataset.zip`)
  - `POST /api/dataset/guitar/{sample,recalibrate,reset}` (`400` if 0 WAVs; runs `scripts/calibrate_guitar.py --real-wavs` / `AcousticCalibrator.calibrateGuitar`)
  - Range `206` `GET /audio_dataset/guitar/samples/<file>` (in `LocalAppServer.kt`, matched BEFORE `/audio_dataset/samples/`).
- **Vocal (`audio_dataset/vocal/`, `3 GET` + `3 POST`)**:
  - `GET /api/dataset/vocal/{summary,profile,zip}` (`vocal_acoustic_dataset.zip`)
  - `POST /api/dataset/vocal/{sample,recalibrate,reset}` (`400` if 0 WAVs; runs `scripts/calibrate_vocal.py --real-wavs` / `AcousticCalibrator.calibrateVocal`)
  - Range `206` `GET /audio_dataset/vocal/samples/<file>` (matched BEFORE `/audio_dataset/samples/`).

## 4. Last-Session Practice Recordings (`2 GET` + `2 POST`)
- Isolated at `.gitignore`d `session_recordings/<piano|ukulele|guitar|vocal>/` (`200 MB` LRU eviction cap on Android):
  - `POST /api/sessions/recording/audio?instrument=<piano|ukulele|guitar|vocal>&sessionId=<id>`
  - `POST /api/sessions/recording/meta`
  - `GET /api/sessions/recordings` (optional `?instrument=piano|ukulele|guitar|vocal`)
  - `GET /api/sessions/recordings/<inst>/<id>.json`, `GET /session_recordings/index.json` & Range `206` `GET /session_recordings/<inst>/<id>.wav`

## 5. Isolated 4-Way `ProgressManager` Keys (`js/gamification/progress.js`)
- Piano: `"music_learner_piano_progress_v1"` (`CURRENT_CURRICULUM_VERSION = 3`, skips `comingSoon: true` L4–L9 → `totalLevels === 3`)
- Ukulele: `"music_learner_ukulele_progress_v1"` (`UKULELE_STORAGE_KEY`, `CURRENT_CURRICULUM_VERSION = 3`, `totalLevels === 3`)
- Guitar: `"music_learner_guitar_progress_v1"` (`GUITAR_STORAGE_KEY`, `CURRENT_CURRICULUM_VERSION = 3`, `totalLevels === 3`)
- Vocal: `"music_learner_vocal_progress_v1"` (`VOCAL_STORAGE_KEY`, `VOCAL_CURRICULUM_VERSION = 1` — **NEVER reset!**, `totalLevels === 9`)
- Level 3 is purely additive under `CURRENT_CURRICULUM_VERSION = 3`: existing `v3` users keep **100%** of L1–L2 mastery/stars/XP/streaks/songs/achievements and `Continue Learning` advances `l2_4_p4 → l3_1_p1`. Legacy `v1`/`v2` users still auto-migrate cleanly (preserving `songs` & `streak`).

---

[↑ Architecture Playbook](./README.md) · [← UI & Aesthetics](./ui-and-aesthetics.md)
