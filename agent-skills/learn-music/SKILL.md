---
name: learn-music
description: >-
  Develops, calibrates, debugs, and extends the Learn Music (Yousician Piano &
  Ukulele conservatory & play-along) web and native Android applications at
  /Users/ojus/official/piano-app, enforcing bidirectional Browser ↔ Android parity
  whenever a change is completed and tested on either platform. Activate this
  skill whenever the user asks to work on Learn Music, the piano or ukulele web
  or Android app, Piano | Ukulele switching, Minimal Home / Learn / Songs /
  Studio views, the Levels 1-9 structured Piano & Ukulele curricula (chords &
  solo play), universal UkuleleArranger, 4-string scrolling tab canvas & 4x12
  interactive fretboard, stereo headphone backing music vs Play-Along toggle,
  gamification/progress tracking, acoustic pitch/chord/strum detection, 61-key
  piano or 31-step ukulele audio dataset calibration, Flow/Wait/Hand/Lane
  practice modes, 60 FPS Canvas, 3D 61-key keyboard, Data Trainer, Android APK /
  Kotlin WebView / LocalAppServer / AcousticCalibrator, or MIDI, MusicXML, and
  Gemini OMR sheet music.
---

# Learn Music — Piano & Ukulele Conservatory Skill (Browser & Android)

## Project Location & Runtime Constraints

- **Workspace Root**: `/Users/ojus/official/piano-app`
- **GitHub Repository**: https://github.com/OjusSinghal/learn-music (`git@github.com:OjusSinghal/learn-music.git`)
- **Frontend Stack (Shared Single Source of Truth)**: Zero-dependency vanilla ES modules (**`37`** modules under `js/**`, plus `index.html` with **`164/164`** matched DOM IDs and `style.css`), HTML5 2D Retina Canvas, Web Audio API (`AudioWorklet` + `BackingTrackEngine` + `PianoSynthesizer` + `UkuleleSynthesizer` + `PracticeSessionRecorder`), MediaStream API, and Web MIDI API. Do **not** introduce npm bundlers or external CDN dependencies unless explicitly requested.
- **Browser/Desktop Backend & Scripts Stack**: Pure Python 3 standard library (`server.py` running `socketserver.ThreadingTCPServer` with `request_queue_size = 128` and `daemon_threads = True` for concurrent 37-module browser loads, plus `scripts/calibrate_and_benchmark.py`, `scripts/calibrate_ukulele.py`, `scripts/analyze_session.py`, and macOS launcher `scripts/macos/{launch,build_app}.sh`).
- **Android Native Stack (`android/`, Package `com.ojussinghal.learnmusic`, API `26..35`)**: Pure Kotlin + Gradle (`android/app/build.gradle.kts` with `syncWebAssets` bundling the live web app into `assets/www/`), hardware-accelerated WebView (`MainActivity.kt`), embedded multi-threaded `127.0.0.1:18080` HTTP/1.1 loopback server (`LocalAppServer.kt`), persistent on-device store (`AppDataStore.kt`), pure-Kotlin 8192-FFT Piano & Ukulele calibrator (`AcousticCalibrator.kt`), SMF parser (`MidiFileParser.kt`), native USB/BLE MIDI bridge (`AndroidMidiBridge.kt`), and JS bridge (`AndroidJsBridge.kt`).
- **Host Environment Gotchas (Critical)**:
  - `numpy` / `scipy` are **not** installed in `/usr/bin/python3` (Python 3.9). Keep Python DSP scripts pure-stdlib (`wave`, `struct`, `math`, `cmath`, `json`). Avoid backslashes inside `{...}` in Python 3.9 f-strings.
  - `node` and `curl` are **not** on default `PATH`.
    - Validate ES modules and run headless JS tests with macOS JavaScriptCore:
      `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m <script.js>`
    - Check HTTP endpoints using `python3 -c "import urllib.request; ..."` instead of `curl`.
  - JDK 17 / Android SDK may not be installed on every host. When installed, run `(cd android && ./gradlew testDebugUnitTest assembleDebug)` as part of parity verification; when absent, `verify_piano_app.sh` Stage 5 still strictly enforces static Browser ↔ Android contract parity (API routes, `syncWebAssets`/MIME, JS↔Kotlin bridges, DSP/MIDI constants, and touch/responsive rules) and reports that Gradle execution requires JDK 17 + Android SDK.
  - **Never delete or overwrite** the user's recorded acoustic WAV files in `/Users/ojus/official/piano-app/audio_dataset/samples/` (28 piano WAVs) or `/Users/ojus/official/piano-app/audio_dataset/ukulele/samples/` unless explicitly instructed by the user.

---

## Non-Negotiable Domain Invariants (Piano, Ukulele, Headphone Split, Curricula & Aesthetic)

1. **61-Key Piano Span (`MIDI 36..96`, `C2` to `C7`)**:
   - Key `#1` (`White #1`) = `C2 (36, 65.41 Hz)`; Key `#13` (`W#8`) = `C3 (48)`; Key `#22` (`W#13`) = `A3 (57, 220 Hz)`; Key `#25` (`W#15`) = **Middle `C4 (60, 261.63 Hz)`**; Key `#34` (`W#20`) = **Concert `A4 (69, 440 Hz)`**; Key `#61` (`W#36`) = `C7 (96, 2093 Hz)`. Formula: `key61 = midi - 35`.
   - Octave folding into `[36, 96]` applies across all parsers (`js/parser/{midi,musicxml,sheet}.js`, `server.py`) and `PianoKeyboard.clampTo61KeyRange`.
2. **Standard High-G Ukulele Conventions (`G4–C4–E4–A4`, Frets `0..12`, `MIDI 60..81`, Low-G `G3=55` DSP Extensible)**:
   - **Tab String Indexing**: `string: 0` = Top line **A4 (`69`)**, `1` = **E4 (`64`)**, `2` = **C4 (`60`)**, `3` = Bottom line **G4 (`67`)**. Always convert chord diagram arrays `[gFret, cFret, eFret, aFret]` via `gceaToTabOrder` / `tabOrderToGcea` in `js/ukulele/chords.js` so there are zero inversion bugs. **Data Trainer mini diagram (`renderMiniUkuleleDiagram`) is the exception in display order only**: it renders the PLAYER'S VIEW via `UKULELE_PLAYER_VIEW_STRINGS` (`G` top row = chin side, `A` bottom row = floor side, with "▲ Chin side / ▼ Floor side" captions) so it agrees with the physical "closest to your chin / floor" step instructions; Studio tab canvas & `UkuleleFretboard` keep tab order (`A` on top).
   - **Fretting Finger Palette (`UKULELE_FINGER_PALETTE`)**: Harmonized identically with Piano's 5 colors: `0` (Open `"O"`): `#48A870`, `1` (Index): `#F0C830`, `2` (Middle): `#6848F8`, `3` (Ring): `#4090F8`, `4` (Pinky): `#E86078`.
   - **Dual-Lane Arrangement (`UkuleleArranger`)**: Every built-in, server-saved, and imported song converts automatically into dual-track Ukulele JSON (`instrument: "ukulele"`, `lane: "melody"` → `hand: "right"`, `lane: "chords"` → `hand: "left"`), with `0` same-string simultaneous collisions (`|dt| <= 55 ms`) and `pitch === openMidi + fret`. `GameEngine.loadSong()` **must skip** `PianoFingeringEngine.ensureSongFingering()` when `song.instrument === "ukulele"`.
   - **High-G Unison Chords, Strum Stagger & Same-Pitch String Disambiguation (`NoteEvaluator`, `UkulelePolyphonicDetector`, `UkuleleFretboard`)**: In Ukulele mode, `NoteEvaluator` skips Piano's pitch-register split heuristic (since melody & chords overlap in `C4–A5`), honors `95 ms` strum-stagger tolerance in Flow mode, and auto-credits simultaneous (`<= 55 ms` or same `chordGroupId`) unison sibling strings (e.g., dual `A4=69` on `F [2,0,1,0]`, `Am`, `G`, `D`) on a single detected strike. For same-pitch High-G solo positions (`E·f3` vs `G·O` on `G4=67`, `G·f2` vs `A·O` on `A4=69`, `C·f4` vs `E·O` on `E4=64`), `UkulelePolyphonicDetector` classifies physical `(detectedString, detectedFret, stringLabel)` right on Frame 1 via `stringProfiles` (pluck-hardness-invariant `h3/h2` & `h3/h1` + settled steady-state `B`), `UkuleleFretboard.setTunerState()` suppresses open-string nut dots when `detectedFret > 0`, and `NoteEvaluator` rejects solo wrong-string matches on explicit clicks/keys (`explicitPosition: true`) immediately and on acoustic mic detections once Step 29–31 WAVs are recorded (`stringCalibrated: true && stringConfidence >= 0.78`).
3. **Isolated Multi-Instrument Datasets, Session Recordings & Progress**:
   - **Audio Datasets**: Piano stays strictly at `audio_dataset/` (`/api/dataset/*`); Ukulele stays strictly isolated at `audio_dataset/ukulele/` (`/api/dataset/ukulele/*`, `scripts/calibrate_ukulele.py`).
   - **Automatic Last-Session Practice Recordings**: `PracticeSessionRecorder` (`js/audio/session_recorder.js`) captures gapless 16-bit PCM WAV mic audio + synchronized detector/evaluator telemetry during live Studio playthroughs and automatically saves (overwriting only the previous run of that same lesson/song) to gitignored `session_recordings/<piano|ukulele>/<session_id>.{wav,json}` via `/api/sessions/recording/{audio,meta}` (`server.py` & Android `LocalAppServer.kt`) upon full completion (`onSongComplete`). Inspect offline via `python3 scripts/analyze_session.py [--list | --latest | <instrument> <session_id>]`.
   - **Progress Stores**: Piano uses `localStorage["yousician_piano_progress_v1"]` (`PIANO_CURRICULUM`, `PIANIST_RANKS`); Ukulele uses `localStorage["yousician_ukulele_progress_v1"]` (`UKULELE_CURRICULUM` with `uku_*` IDs, `UKULELE_RANKS`, `UKULELE_ACHIEVEMENT_DEFINITIONS`).
4. **Headphone-Safe JS & Headless Guards**: All `37` ES modules under `js/**` are dynamically imported in headless `jsc` (`verify_piano_app.sh` Stage 2); guard `window`, `document`, `performance.now()`, `requestAnimationFrame`, `AudioContext`, and `localStorage`.
5. **Strict Headphone Backing Music vs. Play-Along Guide Split (`backing_track.js`, `synth.js`, `ukulele_synth.js`, `game.js`, `app.js`)**:
   - `BackingTrackEngine` (`game.backingAudioEnabled`, default `true` at `0.65`) **ALWAYS plays** when `game.isPlaying && !game.isWaiting` — regardless of whether `Play-Along` is ON or OFF, for **both** Piano and Ukulele!
   - `#btnPlayAlongToggle` (`game.setReferenceAudio(bool)`) **exclusively plays/mutes guide notes** (`PianoSynthesizer.playNote` or `UkuleleSynthesizer.playStrum`/`playNote`). Both synths and `BackingTrackEngine` share ONE `AudioContext`; pause, Wait freeze, seek, restart, and instrument switch release all voices cleanly in `30 ms`.
6. **Canonical 5-Finger Piano Colors & Dual Levels 1–9 Curricula**:
   - Piano Levels 1–9 (`js/curriculum/index.js`, `36` lessons, `108` parts, `7,923` notes, `1,192` same-hand chords): RH ascending pitches strictly map to increasing fingers (`1 < 2 < 3 < 4 < 5`), LH ascending to decreasing (`5 > 4 > 3 > 2 > 1`), zero duplicate fingers, close-position 3-note LH triads `>= A2/C3`.
   - Ukulele Levels 1–9 (`js/ukulele/curriculum.js`, `36` lessons, `108` parts, `9,090` notes): every lesson follows the 3-part triad (`Part 1: solo`, `Part 2: chords`, `Part 3: combined`) with valid `backingStyle` and `0` collisions.
7. **Subtle Conservatory Aesthetic, Collision-Free Layout & Non-Punitive Feedback (`index.html`, `style.css`, `js/**`)**:
   - Calm **Studio Obsidian & Acoustic Ivory** across all views and both instruments — **ZERO neon green**, **ZERO harsh red hexes (`#EF4444`, `#F87171`, `#B91C1C`)**, **ZERO `"WRONG NOTE"` / `"MISSED"` floating banners or particle bursts**, and **ZERO `window.alert()` / `window.confirm()`** calls.
   - Global `.app-header` (`50px`) holds ONLY brand/nav + `#instrumentSwitcher` (`Piano | Ukulele`) + `#headerGamificationPill` (NEVER Studio controls).
   - `#viewStudio > .studio-toolbar` holds mutually exclusive `#studioCurriculumBar` vs `#studioSongSelectWrap` + `#btnOpenImport`, `.mic-control-bar`, and `#studioRightHints`; `footer.control-dock` keeps 2-row `.dock-scrubber-row` + `.dock-main-row`; `.keyboard-section` (`142px`) hosts sibling `#pianoKeyboard` and `#ukuleleFretboard`.
8. **Mandatory Bidirectional Browser ↔ Android Parity (ALWAYS ENFORCE UPON COMPLETION & TESTING)**:
   - **Core Rule**: Whenever ANY feature, bug fix, UI/UX change, REST endpoint, storage/session-recording flow, MIDI capability, DSP/calibration update, or static asset change is **completed and tested** on **either** the **Browser/Web app** (`index.html`, `style.css`, `js/**`, `server.py`, `scripts/**`) **or** the **Android app** (`android/**`), you **MUST** implement and verify full functional parity on the **counterpart platform** before considering the task complete or committing/pushing. Never ship a one-sided change unless the user explicitly asks to defer the other platform.
   - **Mandatory 6-Surface Parity Checklist** (check every surface touched by the change):
     1. **Shared Web Assets & Packaging (`index.html`, `style.css`, `js/**`, `assets/`, `songs_data/`, `samples/`, `audio_dataset/` ↔ `android/app/build.gradle.kts` `syncWebAssets` & `LocalAppServer.kt` `guessMimeType`)**: Any new folder, static asset, bundled JSON/profile, or file extension added for Browser MUST be included in `syncWebAssets` and mapped in `guessMimeType` (and seeded in `AppDataStore.kt` if mutable). Any Android-side UI/CSS/bridge addition MUST guard `window.LearnMusicAndroid` and keep full Browser desktop layout, mouse/keyboard controls, and headless `jsc` compatibility intact.
     2. **HTTP REST API & Persistent Storage (`server.py` ↔ `LocalAppServer.kt` + `AppDataStore.kt`)**: Every `GET`/`POST` `/api/*` endpoint, query param, request/response JSON or binary schema, HTTP status code (`200`/`206`/`400`/`403`/`404`), `Range` WAV playback, path-traversal guard, and Piano↔Ukulele isolation MUST match 1:1 on both platforms.
     3. **Acoustic Calibration & DSP (`scripts/calibrate_and_benchmark.py`, `scripts/calibrate_ukulele.py` ↔ `AcousticCalibrator.kt`)**: Any change to FFT/window/hop parameters (`4096/8192/1024`), harmonic counts, `dsp` metadata (`strumWindowMs`, `pluckFlatnessGate`, `windowEdgeRatioGate`, etc.), `silenceProfile`, template extraction, inharmonicity $B$ bounds, or `stringProfiles` (`MIDI 67/69/64`, Steps 29–31) MUST be mirrored identically between Python and pure-Kotlin `AcousticCalibrator.kt`.
     4. **MIDI Parsing & Live Hardware Input (`server.py` `MidiParser`, `js/parser/midi.js`, `js/audio/midi.js` ↔ `MidiFileParser.kt`, `AndroidMidiBridge.kt`)**: Changes to SMF parsing, 61-key `[36, 96]` octave folding, hand/timing normalization, or live MIDI Note-On/Off/device-status events MUST be kept in lockstep across Browser and Android.
     5. **Native Bridges, Downloads, File/Camera Pickers, Permissions & Mobile Touch (`js/**`, `style.css` ↔ `MainActivity.kt`, `AndroidJsBridge.kt`, `AndroidManifest.xml`, `res/xml/file_paths.xml`)**:
        - New Browser downloads/exports MUST also expose a native Android `window.LearnMusicAndroid.*` / `DownloadListener` / `FileProvider` Share/Save path; new `<input type="file">`, camera, mic, or permission flows MUST be wired in `MainActivity.kt` (`onShowFileChooser`, `onPermissionRequest`) and `AndroidManifest.xml`.
        - New Browser views, modals, or audio engines MUST integrate cleanly with Android Back navigation (`window.__learnMusicHandleBack` → `PianoApp.handleNativeBack`), background pause (`window.__learnMusicOnAppPause` → `PianoApp.handleAppPause`), multi-touch `PointerEvent`s, responsive phone/tablet `@media` rules (portrait + `max-height: 520px` landscape), and `env(safe-area-inset-*)`.
        - Conversely, any new capability added in Android MUST have an equivalent Browser path (or, for strictly OS-native affordances like Android `FLAG_KEEP_SCREEN_ON` or the macOS `Learn Music.app` launcher, an explicit documented graceful no-op fallback with zero regressions on the other platform).
     6. **Dual-Platform Tests (`verify_piano_app.sh` ↔ `android/app/src/test/java/com/ojussinghal/learnmusic/*Test.kt`)**: Add/update regression tests on BOTH sides (`verify_piano_app.sh` AND `LocalAppServerTest.kt` / `AcousticCalibratorTest.kt` / `MidiFileParserTest.kt`) whenever adding or modifying APIs, calibration, MIDI, or core behavior.
9. **Mandatory `README.md`, Global Jetski Skill & Repo `agent-skills/` Mirror Synchronization (ALWAYS ENFORCE)**:
   - Every time you make ANY change to `/Users/ojus/official/piano-app` (Browser, Android, or the skill itself), you **MUST** keep **all three** synchronized in the same turn and commit/push them together:
     1. `/Users/ojus/official/piano-app/README.md`
     2. **Global Jetski Skill**: `~/.gemini/config/skills/learn-music/` (`SKILL.md`, `references/*`, `scripts/verify_piano_app.sh`)
     3. **Repo Skill Mirror**: `/Users/ojus/official/piano-app/agent-skills/learn-music/` — MUST remain **100% byte-for-byte identical** to `~/.gemini/config/skills/learn-music/` (excluding `.DS_Store` / `__pycache__`, preserving `+x` on `scripts/verify_piano_app.sh`) and **MUST always be committed and pushed alongside any other app commits** to `git@github.com:OjusSinghal/learn-music.git`.
   - Mirror cleanly with:
     ```bash
     rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
       ~/.gemini/config/skills/learn-music/ \
       /Users/ojus/official/piano-app/agent-skills/learn-music/
     ```

---

## Core Workflows

### 1. Validating Changes (Always Run After Edits)
Run the permanent **6-stage** verification suite covering:
1. Python syntax (`server.py`, `calibrate_and_benchmark.py`, `calibrate_ukulele.py`, `analyze_session.py`), `ThreadingTCPServer(q=128)`, and static aesthetic/DOM/layout invariants (`164/164` DOM IDs, zero harsh reds/alerts across `39` files);
2. All `37` ES modules in `jsc`;
3. Regression suite (`6/6` Piano WAV fixtures, all `116` Piano pieces / `8,525` notes, all `8` Ukulele-arranged songs + `108` Ukulele curriculum parts / `9,090` notes, `UkulelePolyphonicDetector` DSP/tuner/strum/`stringProfiles` + `13/13` real WAV fixtures, `UkuleleFretboard` & `NoteEvaluator` string-position enforcement, `PracticeSessionRecorder` WAV/telemetry test, Piano↔Ukulele hot-swap + unison `F` chord + headphone split, dual `ProgressManager` isolation);
4. Concurrent `:8080` HTTP routes (when `server.py` is running);
5. **Browser ↔ Android Parity Audit** (1:1 GET/POST `/api/*` route equality between `server.py` and `LocalAppServer.kt`, static/Range media routes, `syncWebAssets` & MIME coverage, JS↔`AndroidJsBridge.kt` & `MainActivity.kt`→JS callback contract, Python↔Kotlin calibration & MIDI constant parity, multi-touch/responsive CSS guards, Android unit test presence, and automatic `./gradlew testDebugUnitTest` when JDK 17 + Android SDK are installed);
6. `README.md` (covering both Browser and Android source mtimes) + Global Skill + Repo `agent-skills/` byte-for-byte mirror sync:

```bash
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
# Optional: also build debug APK when JDK 17 + Android SDK are installed:
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh --with-apk
```

### 2. Calibrating & Benchmarking Polyphonic Note Detection (Piano & Ukulele)
Read [DSP & Calibration Reference](./references/dsp-and-calibration.md) before modifying DSP code.
- **Piano** (`js/audio/polyphonic_detector.js` ↔ `scripts/calibrate_and_benchmark.py`):
  ```bash
  python3 /Users/ojus/official/piano-app/scripts/calibrate_and_benchmark.py
  ```
  Targets: Recall `100.0%`, Polyphonic F1 (`steps 23–28`) `>= 96%` (`100.0%`, `6/6`), Overall LOOCV F1 `>= 94%` (`94.74%`).
- **Ukulele** (`js/audio/ukulele_detector.js` ↔ `scripts/calibrate_ukulele.py`, `version: "2.0.0-ukulele-calibrated"`, `calibrated: true` from `28` recorded WAVs in `audio_dataset/ukulele/samples/`):
  ```bash
  # Calibrate & benchmark on recorded WAVs in audio_dataset/ukulele/samples/:
  python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --real-wavs
  # Or run out-of-distribution synthetic nylon benchmark:
  python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --synthetic-benchmark
  ```
  Targets & Verified Results: Real WAVs Blind LOOCV & Hybrid `97.96%` F1 (`27/28` exact all steps; **`100.00%` / `27/27`** across all strummed steps excluding slow `1.07 s` broken-arpeggio `step 27`), Real Single-Note LOOCV `14/14 (100.0%)`, Real Precision `100.0%`, `0` Octave Errors; OOD Synthetic Blind LOOCV & Hybrid **`100.00%` (`28/28` exact, `8/8` unified chords, `0.94¢` Tuner MAE)**; Silence FP `0`.

### 3. Modifying Curricula, Arranger, UI, Headphone Backing, or Gameplay
Read [Architecture, Schemas & API Reference](./references/architecture-and-formats.md) (and `docs/CURRICULUM_RESEARCH.md` / `docs/UKULELE_CURRICULUM.md`) before editing schemas, `GameEngine`, `NoteEvaluator`, `YousicianRenderer`, `UkuleleTabRenderer`, `UkuleleFretboard`, `ProgressManager`, or `PianoApp`.

### 4. Starting / Restarting the Local Server (`port 8080`)
1. Check `lsof -i :8080`.
2. Start as daemon: `cd /Users/ojus/official/piano-app && python3 server.py 8080`.
3. Verify HTTP `200` via Python `urllib.request` on `http://127.0.0.1:8080/`.
4. **One-click macOS app**: `/Applications/Learn Music.app` (Dock tile + `~/Desktop/Learn Music` alias) runs `scripts/macos/launch.sh` — starts `/usr/bin/python3 server.py 8080` via `nohup` if not already answering `200`, logs to `~/Library/Logs/LearnMusic/server.log`, then `open http://localhost:8080/`. `launch.sh --stop` kills the `:8080` listener. Rebuild/reinstall with `bash scripts/macos/build_app.sh [--no-dock] [--no-desktop]` (bakes the repo path, generates `AppIcon.icns` from `scripts/macos/AppIcon.png`, ad-hoc signs, adds Dock tile idempotently). Re-run the build after editing `launch.sh` (the bundle carries its own copy).

### 5. Enforcing Browser ↔ Android Parity & Building/Testing the Android App (`android/`)
The native Kotlin Android app (`com.ojussinghal.learnmusic`, `minSdk 26`, `targetSdk 35`) packages the exact repo web app via Gradle's `syncWebAssets` task and runs an embedded `127.0.0.1:18080` server (`LocalAppServer.kt`), persistent store (`AppDataStore.kt`), on-device 8192-FFT calibrator (`AcousticCalibrator.kt`), SMF parser (`MidiFileParser.kt`), native USB/BLE MIDI bridge (`AndroidMidiBridge.kt`), and native `FileProvider` share/camera/file pickers (`MainActivity.kt`, `AndroidJsBridge.kt`).

**Post-Test Parity Workflow (run immediately once any change is completed & tested on Browser or Android)**:
1. Walk the 6 parity surfaces in Invariant #8 (see [Architecture & Parity Mapping](./references/architecture-and-formats.md#6-android-native-app-architecture--browser--android-parity-contract-android-package-comojussinghallearnmusic)):
   - Browser change completed & tested → mirror any new/updated routes in `LocalAppServer.kt` + `AppDataStore.kt`, calibration math in `AcousticCalibrator.kt`, MIDI parsing in `MidiFileParser.kt`, static assets/extensions in `build.gradle.kts` (`syncWebAssets`) & `guessMimeType`, downloads/pickers/permissions/back/pause hooks in `MainActivity.kt` + `AndroidJsBridge.kt` + `AndroidManifest.xml`, responsive/touch rules in `style.css`, and Kotlin unit tests in `android/app/src/test/java/com/ojussinghal/learnmusic/`.
   - Android change completed & tested → mirror any new/updated routes/storage in `server.py`, calibration math in `scripts/calibrate_{and_benchmark,ukulele}.py`, MIDI logic in `server.py`/`js/parser/midi.js`/`js/audio/midi.js`, guarded Browser fallbacks for any `window.LearnMusicAndroid` / `window.__learnMusic*` hooks in `js/**`, desktop UI/UX in `index.html`/`style.css`, and regression checks in `verify_piano_app.sh`.
2. Build & test the Android project whenever JDK 17 + Android SDK are installed:
```bash
cd android
./gradlew testDebugUnitTest assembleDebug
# Debug APK: android/app/build/outputs/apk/debug/learn-music-debug.apk
# Release APK (R8 minified + signed via LEARN_MUSIC_KEYSTORE_* env vars or gitignored android/keystore.properties):
./gradlew assembleRelease
```

---

## Mandatory Definition of Done (Run Before Completing Any Task)
1. **Enforce & Verify Browser ↔ Android Parity**: Whenever a change has been completed and tested on Browser OR Android, mirror it to the counterpart platform across all affected surfaces (shared web assets + `syncWebAssets`/MIME, `server.py` ↔ `LocalAppServer.kt` + `AppDataStore.kt`, `scripts/calibrate_*.py` ↔ `AcousticCalibrator.kt`, `MidiParser`/`js/audio/midi.js` ↔ `MidiFileParser.kt`/`AndroidMidiBridge.kt`, downloads/pickers/lifecycle/touch ↔ `MainActivity.kt`/`AndroidJsBridge.kt`/`style.css`, and dual-platform tests). Run `(cd android && ./gradlew testDebugUnitTest assembleDebug)` when JDK 17 + Android SDK are available (otherwise rely on Stage 5 contract checks and report clearly if Gradle could not run on this host).
2. **Update `README.md`**: Keep `/Users/ojus/official/piano-app/README.md` fully synchronized with every architectural, Browser, Android, UI, curriculum, DSP, or API change.
3. **Update Global Jetski Skill**: Keep `~/.gemini/config/skills/learn-music/` (`SKILL.md`, `references/*.md`, and `scripts/verify_piano_app.sh`) synchronized.
4. **Sync Repo `agent-skills/` Mirror**: Mirror the global skill byte-for-byte into `/Users/ojus/official/piano-app/agent-skills/learn-music/`:
   ```bash
   rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
     ~/.gemini/config/skills/learn-music/ \
     /Users/ojus/official/piano-app/agent-skills/learn-music/
   ```
   Verify zero diff (`diff -rq ~/.gemini/config/skills/learn-music /Users/ojus/official/piano-app/agent-skills/learn-music`).
5. **Code, Parity, Mirror & Regression Check**: Run `bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh` (or `bash /Users/ojus/official/piano-app/agent-skills/learn-music/scripts/verify_piano_app.sh`) and ensure **100% (6/6 stages)** pass.
6. **Commit & Push Together**: Whenever committing and pushing changes in `/Users/ojus/official/piano-app` to `git@github.com:OjusSinghal/learn-music.git`, **always include both Browser and Android parity changes, `agent-skills/learn-music/`, and `README.md`** together so neither platform nor the repository's skill copy ever drifts.

---

## Progressive Disclosure References
- **[DSP & Calibration Deep Dive](./references/dsp-and-calibration.md)**: Piano 61-key acoustic profile & 6-stage KL-NMF pipeline PLUS Ukulele nylon physics, 7-stage Strum-Aggregated KL-NMF pipeline, 5-model ablation benchmarks, 31-step calibration guide, and Python ↔ Android `AcousticCalibrator.kt` parity rules.
- **[Architecture, Schemas & API Reference](./references/architecture-and-formats.md)**: Full 37-module map, Piano & Ukulele Song/Curriculum schemas, `GameEngine.setInstrumentContext`, `UkuleleTabRenderer`/`UkuleleFretboard`, dual `ProgressManager`, `server.py` ↔ `LocalAppServer.kt` REST routes, and the complete Browser ↔ Android parity contract.
- **[Verification Script](./scripts/verify_piano_app.sh)**: Permanent 6-stage automated regression & Browser ↔ Android parity suite covering Piano + Ukulele end-to-end.
