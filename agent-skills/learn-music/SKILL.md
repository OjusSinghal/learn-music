---
name: learn-music
description: >-
  Develops, calibrates, debugs, and extends the Learn Music (Yousician Piano,
  Ukulele & Hindustani Classical Vocal conservatory & play-along) web and native
  Android applications at /Users/ojus/official/piano-app, enforcing
  bidirectional Browser ↔ Android parity whenever a change is completed and
  tested on either platform. Activate this skill whenever the user asks to work
  on Learn Music, the piano, ukulele, or Hindustani classical vocal web or
  Android app, 3-way Piano | Ukulele | Vocal switching, Minimal Home / Learn /
  Songs / Studio views, the Levels 1-9 structured Piano, Ukulele & Vocal
  curricula (Swaras, Ragas, Thaats, Taals, Bandish, chords & solo play),
  universal UkuleleArranger or VocalArranger, 4-string scrolling tab canvas &
  4x12 fretboard, Hindustani Vocal Pitch-Lane Canvas & 25-pad Harmonium/Swara
  board, Tanpura & Tabla stereo headphone backing vs Play-Along guide toggle,
  gamification/progress tracking, acoustic pitch/chord/strum/vocal detection,
  61-key piano, 31-step ukulele, or 18-step (Quick 8) vocal voice & tonic Sa
  calibration, Flow/Wait/Hand/Lane/Accomp practice modes, 60 FPS Canvas, 3D
  61-key keyboard, Data Trainer, Android APK / Kotlin WebView / LocalAppServer /
  AcousticCalibrator, or MIDI, MusicXML, and Gemini OMR sheet music.
---

# Learn Music — Piano, Ukulele & Hindustani Vocal Conservatory Skill (Browser & Android)

## Project Location & Runtime Constraints

- **Workspace Root**: `/Users/ojus/official/piano-app`
- **GitHub Repository**: https://github.com/OjusSinghal/learn-music (`git@github.com:OjusSinghal/learn-music.git`)
- **Frontend Stack (Shared Single Source of Truth)**: Zero-dependency vanilla ES modules (**`49`** modules under `js/**`, plus `index.html` with **`177/177`** matched DOM IDs and `style.css`), HTML5 2D Retina Canvas, Web Audio API (`AudioWorklet` + `BackingTrackEngine` [including stereo 4-string Jawari Tanpura & Sa-tuned Tabla] + `PianoSynthesizer` + `UkuleleSynthesizer` + `VocalSynthesizer` + `PracticeSessionRecorder`), MediaStream API, and Web MIDI API. Do **not** introduce npm bundlers or external CDN dependencies unless explicitly requested.
- **Browser/Desktop Backend & Scripts Stack**: Pure Python 3 standard library (`server.py` running `socketserver.ThreadingTCPServer` with `request_queue_size = 128` and `daemon_threads = True` for concurrent 49-module browser loads, plus `scripts/calibrate_and_benchmark.py`, `scripts/calibrate_ukulele.py`, `scripts/calibrate_vocal.py`, `scripts/analyze_session.py`, and macOS launcher `scripts/macos/{launch,build_app}.sh`).
- **Android Native Stack (`android/`, Package `com.ojussinghal.learnmusic`, API `26..35`)**: Pure Kotlin + Gradle (`android/app/build.gradle.kts` with `syncWebAssets` bundling the live web app into `assets/www/`), hardware-accelerated WebView (`MainActivity.kt`), embedded multi-threaded `127.0.0.1:18080` HTTP/1.1 loopback server (`LocalAppServer.kt`), persistent on-device store (`AppDataStore.kt`), pure-Kotlin 8192-FFT Piano, Ukulele & Vocal calibrator (`AcousticCalibrator.kt`), SMF parser (`MidiFileParser.kt`), native USB/BLE MIDI bridge (`AndroidMidiBridge.kt`), and JS bridge (`AndroidJsBridge.kt`).
- **Host Environment Gotchas (Critical)**:
  - `numpy` / `scipy` are **not** installed in `/usr/bin/python3` (Python 3.9). Keep Python DSP scripts pure-stdlib (`wave`, `struct`, `math`, `cmath`, `json`). Avoid backslashes inside `{...}` in Python 3.9 f-strings.
  - `node` and `curl` are **not** on default `PATH`.
    - Validate ES modules and run headless JS tests with macOS JavaScriptCore:
      `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m <script.js>`
    - Check HTTP endpoints using `python3 -c "import urllib.request; ..."` instead of `curl`.
  - JDK 17 / Android SDK may not be installed on every host. When installed, run `(cd android && ./gradlew testDebugUnitTest assembleDebug)` as part of parity verification; when absent, `verify_piano_app.sh` Stage 5 still strictly enforces static Browser ↔ Android contract parity (12 GET + 13 POST API routes, `syncWebAssets`/MIME, JS↔Kotlin bridges, Piano/Ukulele/Vocal DSP & MIDI constants, and touch/responsive rules) and reports that Gradle execution requires JDK 17 + Android SDK.
  - **Never delete or overwrite** the user's recorded acoustic WAV files in `/Users/ojus/official/piano-app/audio_dataset/samples/` (28 piano WAVs), `/Users/ojus/official/piano-app/audio_dataset/ukulele/samples/` (31 ukulele WAVs), or `/Users/ojus/official/piano-app/audio_dataset/vocal/samples/` unless explicitly instructed by the user.

---

## Non-Negotiable Domain Invariants (Piano, Ukulele, Vocal, Headphone Split, Curricula & Aesthetic)

1. **61-Key Piano Span (`MIDI 36..96`, `C2` to `C7`)**:
   - Key `#1` (`White #1`) = `C2 (36, 65.41 Hz)`; Key `#13` (`W#8`) = `C3 (48)`; Key `#22` (`W#13`) = `A3 (57, 220 Hz)`; Key `#25` (`W#15`) = **Middle `C4 (60, 261.63 Hz)`**; Key `#34` (`W#20`) = **Concert `A4 (69, 440 Hz)`**; Key `#61` (`W#36`) = `C7 (96, 2093 Hz)`. Formula: `key61 = midi - 35`.
   - Octave folding into `[36, 96]` applies across all parsers (`js/parser/{midi,musicxml,sheet}.js`, `server.py`) and `PianoKeyboard.clampTo61KeyRange`.
2. **Standard High-G Ukulele Conventions (`G4–C4–E4–A4`, Frets `0..12`, `MIDI 60..81`, Low-G `G3=55` DSP Extensible)**:
   - **Tab String Indexing**: `string: 0` = Top line **A4 (`69`)**, `1` = **E4 (`64`)**, `2` = **C4 (`60`)**, `3` = Bottom line **G4 (`67`)**. Always convert chord diagram arrays `[gFret, cFret, eFret, aFret]` via `gceaToTabOrder` / `tabOrderToGcea` in `js/ukulele/chords.js` so there are zero inversion bugs. **Data Trainer mini diagram (`renderMiniUkuleleDiagram`) is the exception in display order only**: it renders the PLAYER'S VIEW via `UKULELE_PLAYER_VIEW_STRINGS` (`G` top row = chin side, `A` bottom row = floor side) so it agrees with the physical step instructions; Studio tab canvas & `UkuleleFretboard` keep tab order (`A` on top).
   - **Fretting Finger Palette (`UKULELE_FINGER_PALETTE`)**: Harmonized identically with Piano's 5 colors: `0` (Open `"O"`): `#48A870`, `1` (Index): `#F0C830`, `2` (Middle): `#6848F8`, `3` (Ring): `#4090F8`, `4` (Pinky): `#E86078`.
   - **Dual-Lane Arrangement (`UkuleleArranger`)**: Every built-in, server-saved, and imported song converts automatically into dual-track Ukulele JSON (`instrument: "ukulele"`, `lane: "melody"` → `hand: "right"`, `lane: "chords"` → `hand: "left"`), with `0` same-string simultaneous collisions (`|dt| <= 55 ms`) and `pitch === openMidi + fret`. `GameEngine.loadSong()` **must skip** `PianoFingeringEngine.ensureSongFingering()` when `song.instrument === "ukulele" || song.instrument === "vocal"`.
   - **High-G Unison Chords, Strum Stagger & Same-Pitch String Disambiguation (`NoteEvaluator`, `UkulelePolyphonicDetector`, `UkuleleFretboard`)**: In Ukulele mode, `NoteEvaluator` skips Piano's pitch-register split heuristic, honors `95 ms` strum-stagger tolerance in Flow mode, and auto-credits simultaneous (`<= 55 ms` or same `chordGroupId`) unison sibling strings (`F [2,0,1,0]`, `Am`, `G`, `D`) on a single strike. Same-pitch solo pairs (`E·f3`/`G·O` on `G4=67`, `G·f2`/`A·O` on `A4=69`, `C·f4`/`E·O` on `E4=64`) are classified on Frame 1 via `stringProfiles` (`stringCalibrated: true && stringConfidence >= 0.78`), enforced in `NoteEvaluator`, and nut dots are suppressed when `detectedFret > 0`.
   - **Interactive Ukulele Tuner (`js/ukulele/tuner_dsp.js`, `js/ukulele/tuner.js`)**: Dedicated sub-cent monophonic tuner (`UkuleleTunerEngine` + `UkuleleTunerModal`, `localStorage["yousician_ukulele_tuner_settings_v1"]`) launchable from Home (`#btnHomeOpenTuner`), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenUkuleleTuner` / clickable `#tunerDisplay`), or `Shift+T`. Uses `mic.setTunerMode(true)` (`95 Hz` HPF override) + `8192`-pt Wiener–Khinchin McLeod NSDF/CMNDF + Blackman-Harris odd-harmonic prominence octave verifier (`98–1150 Hz`), 5 tuning presets (*High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + Chromatic + `A4 (430–450 Hz)`, physically accurate 2+2 SVG headstock with reference-tone pegs (with self-hearing suppression), and 60 FPS Retina Canvas needle dial with `550 ms` hold-to-lock confirmation.
3. **Hindustani Classical Vocal Conventions (`js/vocal/*`, `js/audio/vocal_*`, `js/trainer/vocal_curriculum.js`)**:
   - **Movable Tonic `Sa` & Male/Female Presets (`js/vocal/swaras.js`)**: Canonical 12-Swara Bhatkhande system (`S, r, R, g, G, m, M, P, d, D, n, N`), 5-Limit **Just Intonation** default (`1/1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8`) + `12-TET` toggle, complete **22-Shruti** table (`SHRUTI_22`), all **10 Thaats** (`THAAT_DEFINITIONS`), and all **7 Taals / `tanpura_*` styles** (`tanpura_free`, `tanpura_teentaal`, `tanpura_keherwa`, `tanpura_dadra`, `tanpura_rupak`, `tanpura_jhaptaal`, `tanpura_ektaal`). Default presets: **Male** (`C#3 = MIDI 49`, Kali 1, `138.59 Hz`, `68–2400 Hz` bandpass) and **Female** (`G#3 = MIDI 56`, Kali 4, `207.65 Hz`, `120–3800 Hz` bandpass), plus full chromatic `Sa` selector (`MIDI 47..60`, persisted in `localStorage["yousician_vocal_settings_v1"]`).
   - **Tonic-Relative Curriculum, Repertoire & Universal Arranger**: All `108` Vocal curriculum parts (`3,513` notes, `voc_*` IDs, 3-part triad: `swara` [`swara_aroha`] / `raga` [`alankar_pakad`] / `bandish`), all `8` native Hindustani repertoire pieces (`VOCAL_SONGS`, `457` notes across Yaman, Bhupali, Bhairav, Bhimpalasi, Malkauns, Khamaj, Bageshri, Desh Tarana), and all `8` existing Piano songs + any imported MIDI/MusicXML/OMR song arranged via `VocalArranger` (`0` monophonic overlaps) re-transpose cleanly in real time whenever Voice Type, Tonic `Sa`, or Just/12-TET changes.
   - **Continuous Vocal Scoring & Tanpura/Tabla Toggle Immunity (`NoteEvaluator`, `GameEngine`)**: Every vocal note uses `lane: "vocal"`, `hand: "right"`, `clef: "treble"`. `evaluateVocalFrame()` scores sustained swaras via continuous Flow hold-coverage (`>= 65%` Perfect, `>= 35%` Good, tiered `±30¢ / ±22¢ / ±15¢` Perfect, `120 ms` attack / `80 ms` release grace, `< 0.45 s` taan 2-frame dwell, meend/andolan/gamak tolerance, **zero** unvoiced/breath wrong-note spam) and Wait steady pitch-lock dwell (`180 ms` sustained / `85 ms` short, `1`-frame drop tolerance, exposing `waitLockProgress`). In Vocal mode, `#btnHandLeft` (`Tanpura`) and `#btnHandRight` (`Tabla`) toggle accompaniment layers ONLY — they **NEVER** disable vocal evaluation.
   - **Calm Swara Palette (`SWARA_PALETTE`)**: Reuses Learn Music's canonical 5 non-harsh colors (`achal` `S/P` `#48A870`, `shuddha_poorvang` `R/G/m` `#4090F8`, `shuddha_uttarang` `D/N` `#F0C830`, `komal` `r/g/d/n` `#6848F8`, `tivra` `M` `#E86078`, plus Vadi/Sam champagne `#E9D5A1` and pitch trace `#6EE7B7`/`#E9D5A1`/`#94A3B8`).
4. **Isolated 3-Instrument Datasets, Session Recordings & Progress**:
   - **Audio Datasets**: Piano strictly at `audio_dataset/` (`/api/dataset/*`); Ukulele strictly at `audio_dataset/ukulele/` (`/api/dataset/ukulele/*`, `scripts/calibrate_ukulele.py`); Vocal strictly at `audio_dataset/vocal/` (`/api/dataset/vocal/*`, `scripts/calibrate_vocal.py`). Resetting one instrument NEVER touches the others.
   - **Automatic Last-Session Practice Recordings**: `PracticeSessionRecorder` (`js/audio/session_recorder.js`) captures gapless 16-bit PCM WAV mic audio + synchronized detector/evaluator telemetry (including `vocalConfig` & swara pitch telemetry in Vocal mode) and automatically saves to gitignored `session_recordings/<piano|ukulele|vocal>/<session_id>.{wav,json}` via `/api/sessions/recording/{audio,meta}` (`server.py` & Android `LocalAppServer.kt`) upon `onSongComplete`. Inspect offline via `python3 scripts/analyze_session.py [--list | --latest | <piano|ukulele|vocal> <session_id>]`.
   - **Progress Stores**: Piano uses `localStorage["yousician_piano_progress_v1"]` (`PIANO_CURRICULUM`, `PIANIST_RANKS`); Ukulele uses `localStorage["yousician_ukulele_progress_v1"]` (`UKULELE_CURRICULUM` `uku_*`, `UKULELE_RANKS`); Vocal uses `localStorage["yousician_vocal_progress_v1"]` (`VOCAL_CURRICULUM` `voc_*`, `VOCAL_RANKS` [6 ranks: *Shishya → Sangeet Acharya*], `VOCAL_ACHIEVEMENT_DEFINITIONS` [8 milestones]).
5. **Headphone-Safe JS & Headless Guards**: All `49` ES modules under `js/**` are dynamically imported in headless `jsc` (`verify_piano_app.sh` Stage 2); guard `window`, `document`, `performance.now()`, `requestAnimationFrame`, `AudioContext`, and `localStorage`.
6. **Strict Headphone Backing Music vs. Play-Along Guide Split (`backing_track.js`, `synth.js`, `ukulele_synth.js`, `vocal_synth.js`, `game.js`, `app.js`)**:
   - `BackingTrackEngine` (`game.backingAudioEnabled`, default `true` at `0.65`) **ALWAYS plays** when `game.isPlaying && !game.isWaiting` — regardless of whether `Play-Along` is ON or OFF, across **all 3 instruments** (Piano studio grooves, Ukulele grooves, and Vocal stereo 4-string Jawari Tanpura [`Pa`/`Ma`/`Ni`] + Sa-tuned Tabla Thekas)! In Vocal Wait mode, Tabla halts (`stopRhythm()`) while the soft Tanpura drone may sustain tonic reference; `pause()`, seek, restart, and instrument switch release 100% of voices cleanly in `30 ms` (`getActiveVoiceCount() === 0`).
   - `#btnPlayAlongToggle` (`game.setReferenceAudio(bool)`) **exclusively plays/mutes guide notes** (`PianoSynthesizer.playNote`, `UkuleleSynthesizer.playStrum`/`playNote`, or `VocalSynthesizer.playNote`/`playGlide`). All three synths and `BackingTrackEngine` share ONE `AudioContext`.
7. **Canonical 5-Finger Colors & Triple Levels 1–9 Curricula (`108` Lessons · `324` Parts · `20,526` Notes)**:
   - **Piano** (`js/curriculum/index.js`): `36` lessons, `108` parts, `7,923` notes, `1,192` same-hand chords (`1<2<3<4<5` RH, `5>4>3>2>1` LH, 0 duplicate fingers).
   - **Ukulele** (`js/ukulele/curriculum.js`): `36` lessons, `108` parts, `9,090` notes (`solo`/`chords`/`combined`, `0` collisions).
   - **Hindustani Vocal** (`js/vocal/curriculum.js`): `36` lessons, `108` parts, `3,513` notes (`swara`/`raga`/`bandish`, all `10` Thaats & `7` `tanpura_*` styles, `0` overlaps, movable-`Sa` Male/Female verified).
8. **Subtle Conservatory Aesthetic, Collision-Free Layout & Non-Punitive Feedback (`index.html`, `style.css`, `js/**`)**:
   - Calm **Studio Obsidian & Acoustic Ivory** across all views and all 3 instruments — **ZERO neon green**, **ZERO harsh red hexes (`#EF4444`, `#F87171`, `#B91C1C`)**, **ZERO `"WRONG NOTE"` / `"MISSED"` floating banners or particle bursts**, and **ZERO `window.alert()` / `alert()` / `window.confirm()` / `confirm()`** calls across all `51` web files.
   - Global `.app-header` (`50px`) holds ONLY brand/nav + 3-way `#instrumentSwitcher` (`#btnInstrumentPiano`, `#btnInstrumentUkulele`, `#btnInstrumentVocal`) + `#headerGamificationPill` (NEVER Studio controls).
   - `#viewStudio > .studio-toolbar` holds mutually exclusive `#studioCurriculumBar` vs `#studioSongSelectWrap` + `#btnOpenImport`, Vocal-only `#vocalControlWrap` (`#btnVoiceMale`, `#btnVoiceFemale`, `#vocalSaSelect`, `#btnVocalTuningToggle`), Ukulele-only `#btnOpenUkuleleTuner`, `#btnOpenTrainer`, `.mic-control-bar`, and `#studioRightHints` (`#fingerLegendPill` vs `#vocalLegendPill`); `footer.control-dock` keeps 2-row `.dock-scrubber-row` + `.dock-main-row`; `.keyboard-section` (`142px`) hosts sibling `#pianoKeyboard`, `#ukuleleFretboard`, and `#vocalSwaraBoard`.
9. **Mandatory Bidirectional Browser ↔ Android Parity (ALWAYS ENFORCE UPON COMPLETION & TESTING)**:
   - **Core Rule**: Whenever ANY feature, bug fix, UI/UX change, REST endpoint, storage/session-recording flow, MIDI capability, DSP/calibration update, or static asset change is **completed and tested** on **either** Browser (`index.html`, `style.css`, `js/**`, `server.py`, `scripts/**`) **or** Android (`android/**`), you **MUST** implement and verify full functional parity on the **counterpart platform** before considering the task complete or committing/pushing.
   - **Mandatory 6-Surface Parity Checklist**:
     1. **Shared Web Assets & Packaging (`index.html`, `style.css`, `js/**` [49 modules], `assets/`, `songs_data/`, `samples/`, `audio_dataset/` ↔ `android/app/build.gradle.kts` `syncWebAssets` & `LocalAppServer.kt` `guessMimeType`)** — including optional `ukulele/calibrated_profile.json` and `vocal/calibrated_profile.json`.
     2. **HTTP REST API & Persistent Storage (`server.py` ↔ `LocalAppServer.kt` + `AppDataStore.kt`)** — exact 1:1 parity on all **12 GET + 13 POST `/api/*`** routes, Range `206` `/audio_dataset/{ukulele/samples,vocal/samples,samples}/` & `/session_recordings/<piano|ukulele|vocal>/`, path-traversal guards, and 3-way isolation.
     3. **Acoustic Calibration & DSP (`scripts/calibrate_{and_benchmark,ukulele,vocal}.py` ↔ `AcousticCalibrator.kt`)** — Piano (`36..96`, `10` harmonics), Ukulele (`55..84`, `8` harmonics, `strumWindowMs=122`, `stringProfiles`), and Vocal (`calibrateVocal`, `4096/2048/8192/4096/1024`, `68–3800 Hz` bandpass, Wiener–Khinchin NSDF+CMNDF + LHS octave verifier, `M <= 52.5` Male/Female classification, `0.45*(L+5)+0.35*R+0.20*(H-14)` tonic `Sa` recommender, `voiceProfile`/`swaraOffsetsCents` schema) mirrored 1:1.
     4. **MIDI Parsing & Live Hardware Input (`server.py`, `js/parser/midi.js`, `js/audio/midi.js` ↔ `MidiFileParser.kt`, `AndroidMidiBridge.kt`)**.
     5. **Native Bridges, Downloads, Pickers, Permissions & Mobile Touch (`js/**`, `style.css` ↔ `MainActivity.kt`, `AndroidJsBridge.kt`, `AndroidManifest.xml`, `res/xml/file_paths.xml`)** — including `"vocal"` ZIP export (`vocal_acoustic_dataset.zip`), multi-touch `PointerEvent`s on `PianoKeyboard`, `UkuleleFretboard`, AND `VocalSwaraBoard`, responsive `@media` phone portrait + short-landscape (`max-height: 520px`) rules, and `env(safe-area-inset-*)`.
     6. **Dual-Platform Tests (`verify_piano_app.sh` ↔ `android/app/src/test/java/com/ojussinghal/learnmusic/*Test.kt`)**.
10. **Mandatory `README.md`, Global Jetski Skill & Repo `agent-skills/` Mirror Synchronization (ALWAYS ENFORCE)**:
    - Every time you make ANY change to `/Users/ojus/official/piano-app` (Browser, Android, or the skill itself), keep all three synchronized and commit/push them together:
      1. `/Users/ojus/official/piano-app/README.md`
      2. **Global Jetski Skill**: `~/.gemini/config/skills/learn-music/`
      3. **Repo Skill Mirror**: `/Users/ojus/official/piano-app/agent-skills/learn-music/` — MUST remain **100% byte-for-byte identical** (`rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' ~/.gemini/config/skills/learn-music/ /Users/ojus/official/piano-app/agent-skills/learn-music/`).

---

## Core Workflows

### 1. Validating Changes (Always Run After Edits)
Run the permanent **6-stage** verification suite covering Piano + Ukulele + Hindustani Classical Vocal:
1. Python syntax (all `5` Python files: `server.py`, `calibrate_and_benchmark.py`, `calibrate_ukulele.py`, `calibrate_vocal.py`, `analyze_session.py`), `ThreadingTCPServer(q=128)`, Piano/Ukulele/Vocal research & curriculum docs, and static aesthetic/DOM/layout invariants (`177/177` matched DOM IDs, `#btnInstrumentVocal` in `.app-header`, `#vocalControlWrap`/`#vocalLegendPill`/`#btnOpenUkuleleTuner` in `.studio-toolbar`, `#vocalSwaraBoard` in `.keyboard-section`, zero harsh reds/alerts/confirms across all `51` files);
2. All **`49` ES modules** in `jsc` + Studio sub-bar mutual exclusion across Piano (`l9_4_p3`), Ukulele (`uku_l9_4_p3`), and Vocal (`voc_l9_4_p3`);
3. Regression suite (`6/6` Piano WAV fixtures, all `116` Piano pieces / `8,525` notes, all `8` Ukulele-arranged songs + `108` Ukulele curriculum parts / `9,090` notes, `UkulelePolyphonicDetector` + `13/13` real WAV fixtures + string-position enforcement, **dedicated `UkuleleTunerEngine` & `UkuleleTunerModal` [5 presets, A4 calibration, flat C4, weak-$h_1$ Low-G/Baritone, 4/4 lock, `5/5` real WAVs at 100%, `95 Hz` Mic HPF]**, **`swaras.js` JI/12-TET/22-Shruti/10-Thaat/7-Taal**, **all `108` `VOCAL_CURRICULUM` parts (`3,513` notes) + `8` `VOCAL_SONGS` (`457` notes) + `8` `VocalArranger` songs (`316` notes)**, **`VocalPitchDetector` Male weak-$h_1$ / Female soprano / vibrato / sibilant / silence / Tanpura bleed + 18-step trainer**, **`NoteEvaluator` Vocal Flow hold + Wait lock + Tanpura/Tabla immunity**, **`VocalPitchRenderer` & 25-pad `VocalSwaraBoard`**, **`GameEngine` 3-way `Piano↔Ukulele↔Vocal` swap & Vocal headphone split**, **3-way `ProgressManager` isolation**, and **`PracticeSessionRecorder` `"ukulele"` & `"vocal"` WAV/telemetry**);
4. Concurrent `:8080` HTTP routes (`37` endpoints incl. `/api/dataset/vocal/summary`, Ukulele Tuner modules, and all 10 Vocal ES modules);
5. **Browser ↔ Android Parity Audit** (exact **12 GET + 13 POST** `/api/*` equality, `/audio_dataset/vocal/samples/` Range ordering, `syncWebAssets` & MIME coverage, `AndroidJsBridge.kt` & `MainActivity.kt` `"vocal"` ZIP handling, Python↔Kotlin Piano/Ukulele/Vocal calibration & MIDI constant parity, `pointerdown` multi-touch on all 3 instruments, Vocal tests in `LocalAppServerTest.kt` & `AcousticCalibratorTest.kt`, and `./gradlew testDebugUnitTest` when JDK 17 + Android SDK are present);
6. `README.md` + Global Skill + Repo `agent-skills/` byte-for-byte mirror sync:

```bash
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
# Optional: also build debug APK when JDK 17 + Android SDK are installed:
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh --with-apk
```

### 2. Calibrating & Benchmarking Acoustic Detectors (Piano, Ukulele & Vocal)
Read [DSP & Calibration Reference](./references/dsp-and-calibration.md) before modifying DSP code.
- **Piano** (`js/audio/polyphonic_detector.js` ↔ `scripts/calibrate_and_benchmark.py`):
  ```bash
  python3 /Users/ojus/official/piano-app/scripts/calibrate_and_benchmark.py
  ```
  Verified: Recall `100.0%`, Polyphonic F1 (`steps 23–28`) `100.0%` (`6/6`), Overall LOOCV F1 `94.74%`.
- **Ukulele** (`js/audio/ukulele_detector.js` ↔ `scripts/calibrate_ukulele.py`, `version: "2.0.0-ukulele-calibrated"`, `calibrated: true` from `31` recorded WAVs):
  ```bash
  python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --real-wavs
  python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --synthetic-benchmark
  ```
  Verified: Real WAVs `97.96%` all-28 / `100.00%` strummed (`27/27`), `0` OctErr, `6/6` (`100%`) Frame-1 same-pitch string classification; OOD Synthetic `100.00%` (`28/28`, `0.94¢` MAE).
- **Hindustani Classical Vocal** (`js/audio/vocal_detector.js` ↔ `scripts/calibrate_vocal.py` ↔ `AcousticCalibrator.kt` `calibrateVocal`):
  ```bash
  # Pure-Python 5-model Male + Female synthetic ablation & auto-tonic check:
  python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --synthetic-benchmark
  # Real-voice calibration from recorded WAVs in audio_dataset/vocal/samples/:
  python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --real-wavs
  ```
  Verified Synthetic Ablation (Blind & Hybrid): **`100.00%` RPA@50¢, `100.00%` RPA@25¢, `0.00%` OER, `0.00%` VFA, `0` Silence FP, `0` Tanpura Idle FP**, `6.6¢` Python / `2.5–3.4¢` JS Vibrato center MAE, Male `G2..F4 → Kali 1 (C#3, 138.59 Hz)`, Female `D3..D5 → Kali 4 (G#3, 207.65 Hz)`.

### 3. Modifying Curricula, Arrangers, UI, Headphone Backing, or Gameplay
Read [Architecture, Schemas & API Reference](./references/architecture-and-formats.md) (and `docs/CURRICULUM_RESEARCH.md`, `docs/UKULELE_CURRICULUM.md`, `docs/VOCAL_CURRICULUM.md`, `docs/VOCAL_ARCHITECTURE_PLAN.md`) before editing schemas, `GameEngine`, `NoteEvaluator`, renderers, bottom instrument docks, `ProgressManager`, or `PianoApp`.

### 4. Starting / Restarting the Local Server (`port 8080`)
1. Check `lsof -i :8080`.
2. Start as daemon: `cd /Users/ojus/official/piano-app && python3 server.py 8080`.
3. Verify HTTP `200` via Python `urllib.request` on `http://127.0.0.1:8080/` and `http://127.0.0.1:8080/api/dataset/vocal/summary`.
4. **One-click macOS app**: `/Applications/Learn Music.app` runs `scripts/macos/launch.sh` (`launch.sh --stop` kills `:8080`; rebuild via `bash scripts/macos/build_app.sh`).

### 5. Enforcing Browser ↔ Android Parity & Building/Testing the Android App (`android/`)
Walk all 6 parity surfaces in Invariant #9 whenever editing Browser or Android, then run (when JDK 17 + Android SDK are installed):
```bash
cd android
./gradlew testDebugUnitTest assembleDebug
./gradlew assembleRelease
```

---

## Mandatory Definition of Done (Run Before Completing Any Task)
1. **Enforce & Verify Browser ↔ Android Parity** across all 6 surfaces (`syncWebAssets`/MIME, `server.py` ↔ `LocalAppServer.kt` + `AppDataStore.kt`, `scripts/calibrate_*.py` ↔ `AcousticCalibrator.kt`, MIDI, `MainActivity.kt`/`AndroidJsBridge.kt`/`style.css`, and dual-platform tests).
2. **Update `README.md`** to reflect every Browser, Android, UI, curriculum, DSP, or API change.
3. **Update Global Jetski Skill** (`~/.gemini/config/skills/learn-music/`).
4. **Sync Repo `agent-skills/` Mirror** byte-for-byte via `rsync` and confirm empty `diff -rq`.
5. **Run `verify_piano_app.sh`** and ensure **100% (6/6 stages) PASS**.
6. **Commit & Push Together**: Always commit Browser + Android parity changes, `agent-skills/learn-music/`, and `README.md` together.

---

## Progressive Disclosure References
- **[DSP & Calibration Deep Dive](./references/dsp-and-calibration.md)**: Piano 61-key 6-stage KL-NMF, Ukulele 7-stage Strum-Aggregated KL-NMF & `stringProfiles`, Hindustani Vocal 6-stage Wiener–Khinchin NSDF+CMNDF + LHS + Online HMM + Tanpura Suppression & 18-step (Quick 8) Voice/Tonic Calibration, and Python ↔ Android `AcousticCalibrator.kt` parity rules.
- **[Architecture, Schemas & API Reference](./references/architecture-and-formats.md)**: Full 47-module map, Piano/Ukulele/Vocal Song & Curriculum schemas, `GameEngine.setInstrumentContext`, all 3 Renderers & interactive docks, 3-way `ProgressManager`, `server.py` ↔ `LocalAppServer.kt` 12 GET + 13 POST REST routes, and the complete Browser ↔ Android parity contract.
- **[Verification Script](./scripts/verify_piano_app.sh)**: Permanent 6-stage automated regression & Browser ↔ Android parity suite covering Piano + Ukulele + Hindustani Classical Vocal end-to-end.
