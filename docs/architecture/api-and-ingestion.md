> [Docs Hub](../README.md) / [Architecture](./README.md) / **HTTP API & Score Ingestion**

# Local HTTP REST API Reference & Score Ingestion / OMR Pipeline

## 1. Local Server Endpoints (`server.py` ↔ Android `LocalAppServer.kt` — Exact `18 GET + 17 POST` 1:1 Parity)

Both the pure-Python 3 desktop server (`server.py`: `ThreadingTCPServer`, `request_queue_size = 128`, `daemon_threads = True`, strict loopback `Host`/`Origin` `403`, `64 KB` streaming `Range 206`/`416`) and Android's embedded loopback server (`LocalAppServer.kt` + `AppDataStore.kt`) enforce exact 1:1 parity across all **18 GET + 17 POST `/api/*`** routes (plus `HEAD` on all GET routes, immutable media `Cache-Control: public, max-age=86400`, segment-based path-traversal `403` guards, and strict 4-way isolation):

### Songs, MIDI & Real-Song Backing Packs (`2 GET` + `2 POST`)
- `GET /api/songs` — Lists server-persisted songs from `songs_data/`.
- `GET /api/backing/packs` — Inventory of bundled `audio_backing/l1_l2/` (`total_l1_l2: 34`), `audio_backing/l3_l4/` (`total_l3_l4: 16`, `total_curriculum_tracks: 50`), legacy `audio_backing/demos/`, `assets/soundfonts/`, and local `audio_packs/` (Android `filesDir/backing_cache/`, recognizing `pack_manifest.json`/`pack.json`/`manifest.json`).
- `POST /api/songs/save` — Persists imported/custom Song JSON.
- `POST /api/parse-midi` — Pure-Python / pure-Kotlin Standard MIDI File parser with multi-tempo piecewise integration, `[25, 220]` BPM clamp, GM drum ch 10 exclusion, and 61-key octave folding (`MIDI 36..96`).
- **64 KB Chunked HTTP `Range 206` / `416` (`HEAD` supported)** on `/audio_backing/l1_l2/`, `/audio_backing/l3_l4/`, `/audio_backing/`, `/assets/soundfonts/`, `/js/vendor/`, and `/audio_packs/<pack_id>/<file>`.

### Optional Per-Session Feedback (`2 GET` + `1 POST`)
- Isolated at `learning_feedback/feedback_log.json` (Desktop) / `filesDir/learning_feedback/feedback_log.json` (Android), preserving monotonic `round` + `clearedAt` anti-resurrection metadata (full JSON schemas in [`learning_feedback/README.md`](../../learning_feedback/README.md)):
  - `POST /api/feedback` — Validates integer `1..5` rating or non-empty trimmed comment (`400` on invalid payload), clamps comment `<= 4000` chars & tags `<= 12`, upsert-by-`id`, preserves `round` & `clearedAt`, atomic temp + replace write.
  - `GET /api/feedback` — Filters `?instrument=`, `?level=`/`?levelNumber=`, `?lessonId=`, `?partId=`; returns `round`, `clearedAt`, newest-first `(timestamp, id)` entries + summary statistics.
  - `GET` & `HEAD /api/feedback/export` — Returns `learn_music_feedback.json` (`Content-Disposition: attachment`, including `round` & `clearedAt`; intercepted via native Share Sheet on Android).

### Isolated 4-Instrument Acoustic Datasets (`12 GET` + `12 POST`)
Resetting any instrument **never** touches the other three:
- **Piano (`audio_dataset/`, `3 GET` + `3 POST`)**:
  - `GET /api/dataset/{summary,profile,zip}` · `POST /api/dataset/{sample,recalibrate,reset}` · Range `206` `GET /audio_dataset/samples/<file>`
- **Ukulele (`audio_dataset/ukulele/`, `3 GET` + `3 POST`)**:
  - `GET /api/dataset/ukulele/{summary,profile,zip}` · `POST /api/dataset/ukulele/{sample,recalibrate,reset}` · Range `206` `GET /audio_dataset/ukulele/samples/<file>`
- **Acoustic Guitar (`audio_dataset/guitar/`, `3 GET` + `3 POST`)**:
  - `GET /api/dataset/guitar/{summary,profile,zip}` (`guitar_acoustic_dataset.zip`)
  - `POST /api/dataset/guitar/{sample,recalibrate,reset}` (`400` on 0 WAVs; runs `scripts/calibrate_guitar.py --real-wavs` / `AcousticCalibrator.calibrateGuitar`)
  - Range `206` `GET /audio_dataset/guitar/samples/<file>`
- **Hindustani Vocal (`audio_dataset/vocal/`, `3 GET` + `3 POST`)**:
  - `GET /api/dataset/vocal/{summary,profile,zip}` (`vocal_acoustic_dataset.zip`)
  - `POST /api/dataset/vocal/{sample,recalibrate,reset}` (`400` on 0 WAVs; runs `scripts/calibrate_vocal.py --real-wavs` / `AcousticCalibrator.calibrateVocal`)
  - Range `206` `GET /audio_dataset/vocal/samples/<file>`

### Last-Session Practice Recordings (`2 GET` + `2 POST`)
- Isolated at gitignored `session_recordings/<piano|ukulele|guitar|vocal>/` (Android `200 MB` LRU eviction cap):
  - `POST /api/sessions/recording/audio?instrument=<piano|ukulele|guitar|vocal>&sessionId=<id>`
  - `POST /api/sessions/recording/meta`
  - `GET /api/sessions/recordings` (optional `?instrument=`)
  - `GET /api/sessions/recordings/<inst>/<id>.json`, `GET /session_recordings/index.json` & Range `206` `GET /session_recordings/<inst>/<id>.wav`

---

## 2. Score Ingestion & OMR Pipeline (`js/parser/`)

Click **Import** on Home, Songs, or Studio to ingest external music — every imported piece is normalized, barline-aligned, given ergonomic piano fingerings + automatic headphone chords (`inferChordsFromNotes`), saved to `songs_data/`, and **instantly playable across Piano, Ukulele (`UkuleleArranger`), Acoustic Guitar (`GuitarArranger`), AND Hindustani Vocal (`VocalArranger`)**:

1. **Sheet Music Image (Gemini Vision AI OMR)** (`js/parser/sheet.js` — `gemini-2.5-flash`, passing API key via `x-goog-api-key` header; Gallery/Camera picker on Android).
2. **Standard MIDI (`.mid` / `.midi`)** (`js/parser/midi.js`, `server.py`, Android `MidiFileParser.kt`).
3. **MusicXML (`.musicxml` / `.xml`)** (`js/parser/musicxml.js`).
4. **Quick Score Shorthand Composer** (`js/parser/sheet.js`).
5. **Local `$0.00` Apple M5 Song Factory & BYO Importer (`tools/import_byo_song.py` + `~/music-factory/`)**: Pure-stdlib outer CLI (`python3 tools/import_byo_song.py --help | --check`) importing user-owned local audio into `.gitignore`d `audio_packs/<song_id>/` (never committed or bundled into the APK) using the optional out-of-repo Apple M5 factory (`uv` Python `3.11`, `ACE-Step 1.5` on MLX/MPS + `audio-separator`/`BS-RoFormer`/`htdemucs_6s`, `beat-this`, `mlx-whisper`, `basic-pitch`, `av`, `soundfile`). See [`ATTRIBUTIONS.md`](../../ATTRIBUTIONS.md) for open-license provenance.

---

[↑ Architecture Hub](./README.md) · [← UI & Practice Modes](./ui-and-practice.md) · [Vocal Architecture Blueprint →](./vocal/README.md)
