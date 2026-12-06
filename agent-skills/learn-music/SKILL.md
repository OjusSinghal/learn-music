---
name: learn-music
description: >-
  Develops, calibrates, debugs, and extends the Learn Music (Yousician Piano,
  Ukulele, Steel-String Acoustic Guitar & Hindustani Classical Vocal
  conservatory & play-along) web and native Android applications at
  /Users/ojus/official/piano-app, enforcing bidirectional Browser ↔ Android
  parity whenever a change is completed and tested on either platform. Activate
  this skill whenever the user asks to work on Learn Music, the piano, ukulele,
  acoustic guitar, or Hindustani classical vocal web or Android app, 4-way
  Piano | Ukulele | Guitar | Vocal switching, Minimal Home / Learn / Songs /
  Studio views, the Levels 1-9 structured Piano, Ukulele, Guitar & Vocal
  curricula (Swaras, Ragas, Thaats, Taals, Bandish, chords, barre shapes,
  Travis picking & solo play), universal UkuleleArranger, GuitarArranger, or
  VocalArranger, 4-string Ukulele or 6-string Guitar scrolling tab canvas &
  fretboards, interactive Ukulele (2+2) or Acoustic Guitar (3+3) precision
  tuners, Hindustani Vocal Pitch-Lane Canvas & 25-pad Harmonium/Swara board,
  Tanpura & Tabla stereo headphone backing vs Play-Along guide toggle,
  gamification/progress tracking, acoustic pitch/chord/strum/vocal detection,
  61-key piano, 31-step ukulele, 36-step (Quick 16) acoustic guitar, or 18-step
  (Quick 8) vocal voice & tonic Sa calibration, Flow/Wait/Hand/Lane/Accomp
  practice modes, 60 FPS Canvas, 3D 61-key keyboard, Data Trainer, Android APK /
  Kotlin WebView / LocalAppServer / AcousticCalibrator, or MIDI, MusicXML, and
  Gemini OMR sheet music.
---

# Learn Music — Piano, Ukulele, Acoustic Guitar & Hindustani Vocal Conservatory Skill (Browser & Android)

## Project Location & Runtime Constraints

- **Workspace Root**: `/Users/ojus/official/piano-app`
- **GitHub Repository**: https://github.com/OjusSinghal/learn-music (`git@github.com:OjusSinghal/learn-music.git`)
- **Frontend Stack (Shared Single Source of Truth)**: Zero-dependency vanilla ES modules (**`62`** modules under `js/**`, plus `index.html` with **`212/212`** matched DOM IDs and `style.css` = **`64`** web files), HTML5 2D Retina Canvas, Web Audio API (`AudioWorklet` + `BackingTrackEngine` [including stereo 4-string Jawari Tanpura & Sa-tuned Tabla] + `PianoSynthesizer` + `UkuleleSynthesizer` + `GuitarSynthesizer` + `VocalSynthesizer` + `AcousticLoopbackCalibrator` + `AudioSyncModal` + `PracticeSessionRecorder`), MediaStream API, and Web MIDI API. Do **not** introduce npm bundlers or external CDN dependencies unless explicitly requested.
- **Browser/Desktop Backend & Scripts Stack**: Pure Python 3 standard library (**`6`** Python files: `server.py` running `socketserver.ThreadingTCPServer` with `request_queue_size = 128` and `daemon_threads = True` for concurrent 62-module browser loads, plus `scripts/calibrate_and_benchmark.py`, `scripts/calibrate_ukulele.py`, `scripts/calibrate_guitar.py`, `scripts/calibrate_vocal.py`, `scripts/analyze_session.py`, and macOS launcher `scripts/macos/{launch,build_app}.sh`).
- **Android Native Stack (`android/`, Package `com.ojussinghal.learnmusic`, API `26..35`)**: Pure Kotlin + Gradle (`android/app/build.gradle.kts` with `syncWebAssets` bundling the live web app into `assets/www/`), hardware-accelerated WebView (`MainActivity.kt`), embedded multi-threaded `127.0.0.1:18080` HTTP/1.1 loopback server (`LocalAppServer.kt`), persistent on-device store (`AppDataStore.kt`), pure-Kotlin 8192-FFT Piano, Ukulele, Acoustic Guitar & Vocal calibrator (`AcousticCalibrator.kt`), SMF parser (`MidiFileParser.kt`), native USB/BLE MIDI bridge (`AndroidMidiBridge.kt`), native BT A2DP/SCO audio route monitor (`AudioRouteMonitor.kt`), and JS bridge (`AndroidJsBridge.kt`).
- **Host Environment Gotchas (Critical)**:
  - `numpy` / `scipy` are **not** installed in `/usr/bin/python3` (Python 3.9). Keep Python DSP scripts pure-stdlib (`wave`, `struct`, `math`, `cmath`, `json`). Avoid backslashes inside `{...}` in Python 3.9 f-strings.
  - `node` and `curl` are **not** on default `PATH`.
    - Validate ES modules and run headless JS tests with macOS JavaScriptCore:
      `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m <script.js>`
    - Check HTTP endpoints using `python3 -c "import urllib.request; ..."` instead of `curl`.
  - JDK 17 / Android SDK may not be installed on every host. When installed, run `(cd android && ./gradlew testDebugUnitTest assembleDebug)` as part of parity verification; when absent, `verify_piano_app.sh` Stage 5 still strictly enforces static Browser ↔ Android contract parity (15 GET + 16 POST API routes, `syncWebAssets`/MIME, JS↔Kotlin bridges, Piano/Ukulele/Guitar/Vocal DSP & MIDI constants, and touch/responsive rules) and reports that Gradle execution requires JDK 17 + Android SDK.
  - **Never delete or overwrite** the user's recorded acoustic WAV files in `/Users/ojus/official/piano-app/audio_dataset/samples/` (28 piano WAVs), `/Users/ojus/official/piano-app/audio_dataset/ukulele/samples/` (31 ukulele WAVs), `/Users/ojus/official/piano-app/audio_dataset/guitar/samples/` (user's acoustic guitar recordings once captured), or `/Users/ojus/official/piano-app/audio_dataset/vocal/samples/` unless explicitly instructed by the user.

---

## Non-Negotiable Domain Invariants (Piano, Ukulele, Guitar, Vocal, Headphone Split, Curricula & Aesthetic)

1. **61-Key Piano Span (`MIDI 36..96`, `C2` to `C7`)**:
   - Key `#1` (`White #1`) = `C2 (36, 65.41 Hz)`; Key `#13` (`W#8`) = `C3 (48)`; Key `#22` (`W#13`) = `A3 (57, 220 Hz)`; Key `#25` (`W#15`) = **Middle `C4 (60, 261.63 Hz)`**; Key `#34` (`W#20`) = **Concert `A4 (69, 440 Hz)`**; Key `#61` (`W#36`) = `C7 (96, 2093 Hz)`. Formula: `key61 = midi - 35`.
   - Octave folding into `[36, 96]` applies across all parsers (`js/parser/{midi,musicxml,sheet}.js`, `server.py`) and `PianoKeyboard.clampTo61KeyRange`.
2. **Standard High-G Ukulele Conventions (`G4–C4–E4–A4`, Frets `0..12`, `MIDI 60..81`, Low-G `G3=55` DSP Extensible)**:
   - **Tab String Indexing**: `string: 0` = Top line **A4 (`69`)**, `1` = **E4 (`64`)**, `2` = **C4 (`60`)**, `3` = Bottom line **G4 (`67`)**. Always convert chord diagram arrays `[gFret, cFret, eFret, aFret]` via `gceaToTabOrder` / `tabOrderToGcea` in `js/ukulele/chords.js` so there are zero inversion bugs. **Data Trainer mini diagram (`renderMiniUkuleleDiagram`) is the exception in display order only**: it renders the PLAYER'S VIEW via `UKULELE_PLAYER_VIEW_STRINGS` (`G` top row = chin side, `A` bottom row = floor side); Studio tab canvas & `UkuleleFretboard` keep tab order (`A` on top).
   - **Fretting Finger Palette (`UKULELE_FINGER_PALETTE`)**: Fingers `1–4` harmonized with Piano & Guitar (`1` Index `#F0C830`, `2` Middle `#6848F8`, `3` Ring `#4090F8`, `4` Pinky `#E86078`), while **`0` (Open `"0"` / `"O"`) uses Acoustic Pearl Ivory (`#DCE3EC`, light `#F1F5F9`, dark `#A9B5C6`, dark ink `#0F172A`)** — deliberately decoupled from Piano Thumb `#48A870` so accurate play-along hits turning sage-emerald `#5EB88A` are unmistakable!
   - **Dual-Lane Arrangement (`UkuleleArranger`)**: Converts every built-in, server-saved, and imported song into dual-track Ukulele JSON (`instrument: "ukulele"`, `lane: "melody"` → `hand: "right"`, `lane: "chords"` → `hand: "left"`), with `0` same-string simultaneous collisions (`|dt| <= 55 ms`) and `pitch === openMidi + fret`.
   - **High-G Unison Chords, Strum Stagger & Same-Pitch String Disambiguation**: `NoteEvaluator` skips Piano's pitch-register split heuristic, honors `95 ms` Flow strum-stagger tolerance, auto-credits simultaneous (`<= 55 ms` or same `chordGroupId`) unison sibling strings (`F [2,0,1,0]`, `Am`, `G`, `D`), and enforces Frame-1 calibrated `stringProfiles` (`E·f3`/`G·O` [67], `G·f2`/`A·O` [69], `C·f4`/`E·O` [64]) when `stringCalibrated && stringConfidence >= 0.78`.
   - **Interactive Ukulele Tuner (`js/ukulele/tuner_dsp.js`, `js/ukulele/tuner.js`)**: Dedicated sub-cent monophonic tuner (`UkuleleTunerEngine` + `UkuleleTunerModal`, `localStorage["yousician_ukulele_tuner_settings_v1"]`) using `mic.setTunerMode(true)` (**`95 Hz` HPF override — NEVER break this for Ukulele!**), `8192`-pt Wiener–Khinchin NSDF/CMNDF + Blackman-Harris odd-harmonic prominence verifier (`98–1150 Hz`), 5 tuning presets + Chromatic + `A4 (430–450 Hz)`, 2+2 SVG headstock, and `550 ms` hold-to-lock confirmation.
3. **Steel-String Acoustic Guitar Conventions (`E2–A2–D3–G3–B3–E4`, Frets `0..12`, `MIDI 40..76`, Drop-D/Alt `MIDI 38..79`)**:
   - **4 Strict String-Indexing Rules (`js/guitar/chords.js`, `docs/GUITAR_CURRICULUM.md`)**:
     1. **Tab String Indexing (`string: 0..5`)**: `0` = Top line **High `E4` (`64`, plain `.012`)**, `1` = **`B3` (`59`, plain `.016`)**, `2` = **`G3` (`55`, wound `.024w`)**, `3` = **`D3` (`50`, wound `.032w`)**, `4` = **`A2` (`45`, wound `.042w`)**, `5` = Bottom line **Low `E2` (`40`, wound `.053w`)**. Used by `GuitarTabRenderer`, `GuitarFretboard`, `GuitarArranger`, `GUITAR_CURRICULUM`, and `NoteEvaluator`.
     2. **Chord Diagram Array Order (`[E2, A2, D3, G3, B3, E4]`)**: `-1` = muted `X`, `0` = open `O`, `1..12` = fretted. Always convert via `eadgbeToTabOrder()` / `tabOrderToEadgbe()` so there are zero inversion bugs.
     3. **Data Trainer Player's View (`renderMiniGuitarDiagram`, `GUITAR_PLAYER_VIEW_STRINGS`)**: Row `0` (top) = thickest wound **Low `E2` (`"▲ Chin / Bass side"`)** down to Row `5` (bottom) = thinnest plain **High `E4` (`"▼ Floor / Treble side"`)**, matching physical instructions and down-strum direction; displays muted `×`, open `O`, wound vs plain wires, finger-colored dots, barre span overlay, and clickable audition cells.
     4. **3+3 Acoustic Guitar Headstock Pegs (`GuitarTunerModal`)**: Left side lower→upper = `E2 (6), A2 (5), D3 (4)`; Right side upper→lower = `G3 (3), B3 (2), E4 (1)`.
   - **Chord Engine, Palette & Barre Metadata (`js/guitar/chords.js`)**: **`305` entries / `221` canonical shapes / `80` barre shapes** across all 12 roots + 16 qualities + 24 acoustic slash chords + `7sus4` + enharmonic synonyms + algorithmic `voiceGuitarChord`. Uses `GUITAR_FINGER_PALETTE` (`0` Open in Acoustic Pearl Ivory `#DCE3EC` / dark ink `#0F172A`, `1–4` identical to Piano & Ukulele, plus muted slate `-1` `#64748B`), with optional `barre: { fret, finger, fromString, toString, fromTabString, toTabString }`.
   - **Dual-Lane Arrangement (`js/guitar/arranger.js`)**: Converts every Piano/server/imported song into 6-string Guitar JSON (`instrument: "guitar"`, concert pitch `[40..76]`, sweet spot `[52..72]`, 2nd-Order Viterbi DP `lane: "melody"` → `hand: "right"`, muted-bass-respecting 4/5/6-string `lane: "chords"` → `hand: "left"`), with `0` simultaneous same-string collisions and exact `pitch === openMidi + fret`. `GameEngine.loadSong()` **MUST skip** `PianoFingeringEngine.ensureSongFingering()` when `song.instrument === "ukulele" || song.instrument === "guitar" || song.instrument === "vocal"`.
   - **6-String Strum Stagger, Weak-$h_1$ Bass & 5-Pair String Disambiguation (`GuitarPolyphonicDetector`, `NoteEvaluator`)**: `NoteEvaluator` skips Piano's pitch-register split heuristic for Guitar, honors **`125 ms`** Flow strum-stagger tolerance (`guitarStrumStaggerToleranceSec = 0.125`, preserving Ukulele `0.095`), auto-credits simultaneous unison siblings, and enforces Frame-1 calibrated `stringProfiles` (`stringCalibrated && stringConfidence >= 0.78`) across all **5** canonical same-pitch adjacent-string pairs (`45: E2·f5/A2·O`, `50: A2·f5/D3·O`, `55: D3·f5/G3·O`, `59: G3·f4/B3·O`, `64: B3·f5/E4·O`). `GuitarPolyphonicDetector` uses `58 Hz` Standard / `48 Hz` Drop-D HPF, `12` harmonics, odd-harmonic prominence gate for weak-$h_1$ wound bass (`MIDI 38..51`), multi-octave-preserving 6-string KL-NMF, `145 ms` Strum-Aggregation, and `2–5 kHz` wound-string squeak + palm-mute chuck gates.
   - **Interactive Steel-String Guitar Tuner (`js/guitar/tuner_dsp.js`, `js/guitar/tuner.js`)**: Dedicated sub-cent monophonic tuner (`GuitarTunerEngine` + `GuitarTunerModal`, `localStorage["yousician_guitar_tuner_settings_v1"]`) launchable from Home (`#btnHomeOpenTuner`), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenGuitarTuner` / clickable `#tunerDisplay`), or `Shift+T`. Uses `mic.setTunerMode(true)` (**`48 Hz` HPF override for Guitar**, while Ukulele stays **`95 Hz`**!), `48–3200 Hz` bandpass, `8192`-pt Wiener–Khinchin NSDF/CMNDF + `{h1, h3, h5, h7}` odd-harmonic prominence verifier (`55–1200 Hz` `A1..D6`), **6 tuning presets** (*Standard EADGBE*, *Drop D*, *Half-Step Down Eb*, *DADGAD*, *Open G*, *Open D*) + Chromatic + `A4 (430–450 Hz)`, physically accurate 3+3 dreadnought SVG headstock with clickable reference-tone pegs (`1–6`, `P`, `A`, `C`, `Esc`), and `550 ms` `±5¢` hold-to-lock confirmation.
4. **Hindustani Classical Vocal Conventions (`js/vocal/*`, `js/audio/vocal_*`, `js/trainer/vocal_curriculum.js`)**:
   - **Movable Tonic `Sa` & Male/Female Presets (`js/vocal/swaras.js`)**: Canonical 12-Swara Bhatkhande system (`S, r, R, g, G, m, M, P, d, D, n, N`), 5-Limit **Just Intonation** default + `12-TET` toggle, complete **22-Shruti** table (`SHRUTI_22`), all **10 Thaats**, and all **7 Taals / `tanpura_*` styles**. Default presets: **Male** (`C#3 = MIDI 49`, Kali 1, `138.59 Hz`) and **Female** (`G#3 = MIDI 56`, Kali 4, `207.65 Hz`), plus chromatic `Sa` (`MIDI 47..60`, persisted in `localStorage["yousician_vocal_settings_v1"]`).
   - **Tonic-Relative Curriculum, Repertoire & Universal Arranger**: `108` Vocal curriculum parts (`3,513` notes, `voc_*` IDs), `8` native Hindustani repertoire pieces (`VOCAL_SONGS`, `457` notes), and all `8` Piano songs + imports arranged via `VocalArranger` (`0` monophonic overlaps) with instant movable-`Sa` re-transposition.
   - **Continuous Vocal Scoring & Tanpura/Tabla Toggle Immunity**: `evaluateVocalFrame()` scores sustained swaras via continuous Flow hold-coverage (`>= 65%` Perfect-cents → `"perfect"`, `38%..65%` or Good-cents → `"good"`, `22%..38%` or shifted early/late entry → `"early"`/`"late"`, `< 22%` → `"missed"`; tiered `±30¢/±22¢/±15¢` + `+5¢` 12-TET cushion, `< 0.45 s` taan 2-frame dwell, meend/andolan/gamak tolerance, zero unvoiced/breath spam) and Wait steady pitch-lock (`180 ms` / `85 ms`, `waitLockProgress`). `#btnHandLeft` (`Tanpura`) and `#btnHandRight` (`Tabla`) toggle accompaniment ONLY — NEVER vocal scoring.
5. **Isolated 4-Instrument Datasets, Session Recordings & Progress**:
   - **Audio Datasets**: Piano strictly at `audio_dataset/` (`/api/dataset/*`); Ukulele strictly at `audio_dataset/ukulele/` (`/api/dataset/ukulele/*`, `scripts/calibrate_ukulele.py`); Acoustic Guitar strictly at `audio_dataset/guitar/` (`/api/dataset/guitar/*`, `scripts/calibrate_guitar.py`, 36-step / Quick-16 protocol); Vocal strictly at `audio_dataset/vocal/` (`/api/dataset/vocal/*`, `scripts/calibrate_vocal.py`). Resetting one instrument NEVER touches the others.
   - **Automatic Last-Session Practice Recordings**: `PracticeSessionRecorder` (`js/audio/session_recorder.js`) captures gapless 16-bit PCM WAV mic audio + synchronized detector/evaluator telemetry to gitignored `session_recordings/<piano|ukulele|guitar|vocal>/<session_id>.{wav,json}` via `/api/sessions/recording/{audio,meta}` (`server.py` & Android `LocalAppServer.kt`) upon `onSongComplete`. Inspect offline via `python3 scripts/analyze_session.py [--list | --latest | <piano|ukulele|guitar|vocal> <session_id>]`.
   - **Progress Stores**: Piano (`"yousician_piano_progress_v1"`, `PIANIST_RANKS`); Ukulele (`"yousician_ukulele_progress_v1"`, `UKULELE_RANKS`); Guitar (`"yousician_guitar_progress_v1"`, `GUITAR_STORAGE_KEY`, `GUITAR_RANKS` [6 ranks: *Open-String Novice* `0` → *Acoustic Conservatory Master* `9500`], `GUITAR_ACHIEVEMENT_DEFINITIONS` [8 milestones]); Vocal (`"yousician_vocal_progress_v1"`, `VOCAL_STORAGE_KEY`, `VOCAL_RANKS`).
6. **Headphone-Safe JS & Headless Guards**: All `62` ES modules under `js/**` are dynamically imported in headless `jsc` (`verify_piano_app.sh` Stage 2); guard `window`, `document`, `performance.now()`, `requestAnimationFrame`, `AudioContext`, and `localStorage`.
7. **Strict Headphone Backing Music vs. Play-Along Guide Split, `0 ms` Beat-Phase Alignment & Tempo-Scaled Dual-Clock Audio Sync (`backing_track.js`, `synth.js`, `ukulele_synth.js`, `guitar_synth.js`, `vocal_synth.js`, `latency_calibrator.js`, `latency_modal.js`, `piano_worklet.js`, `mic.js`, `game.js`, `app.js`)**:
   - `BackingTrackEngine` (`game.backingAudioEnabled`, default `true` at `0.65`) **ALWAYS plays** when `game.isPlaying && !game.isWaiting` — regardless of whether `Play-Along` is ON or OFF, across **all 4 instruments** (6 studio grooves anchored on primary beats with audible felt-beater kicks + exact integer-beat lead-in across `2/4..6/8` for Piano/Ukulele/Guitar + 7 stereo Jawari Tanpura & Sa-tuned Tabla cycles for Vocal)! `GameEngine` uses `45 ms` hardware Web Audio lookahead to keep Metronome clicks, `BackingTrackEngine`, and Play-Along guide notes/strums locked at `0 ms` drift across all tempo multipliers (`0.5×..1.25×`). Beginner Ukulele & Guitar solos/strums and arranged chord tracks anchor normal beats on integer beats (`k * 60 / bpm`), with subdivisions falling cleanly between beats. `pause()`, seek, restart, and instrument switch release 100% of voices cleanly in `30 ms` (`getActiveVoiceCount() === 0`).
   - `#btnPlayAlongToggle` (`game.setReferenceAudio(bool)`) **exclusively plays/mutes guide notes** (`PianoSynthesizer`, `UkuleleSynthesizer`, `GuitarSynthesizer`, or `VocalSynthesizer`). All four synths and `BackingTrackEngine` share ONE `AudioContext`.
   - **Audio & Bluetooth Latency Sync (`#btnOpenAudioSync` in `footer.control-dock` → `#audioSyncModal`, `localStorage["yousician_audio_latency_v1"]`)**: `GameEngine.setLatencyCalibration(...)` schedules audio ahead at `audioScheduleTime = currentTime + audioVisualOffsetSec * tempoMultiplier` (clamped to `waitCutoff` in Wait Mode), back-dates ONLY `"mic"` input + priors + Vocal pitch traces by `(audioVisualOffset - micRoundTrip - dspLatency - onsetDelay) * tempoMultiplier` (preserving `"midi"`/`"ui"` at `currentTime` and `0 ms` Speakers/Wired identity) with a Flow miss-clock guard. `AcousticLoopbackCalibrator` emits a `400 ms` A2DP wake-up + `7` `900–4500 Hz` log-sweep chirps on `mic.getAudioContext()` correlated against `piano_worklet.js` `currentFrame`-stamped `128`-sample `calChunk` frames (`< 1 ms` error, `0` FP) + `TapBeatCalibrator` (`66 BPM`, `pointerdown`/`Space`) + live 60 FPS preview canvas. `PianoMicrophone` exposes `listInputDevices()`/`setInputDeviceId()`/BT SCO `<= 16 kHz` warning + `onsetDelayMs` forwarding, paired with `AudioRouteMonitor.kt` (`getAudioRoutingInfo`, `ensureA2dpMediaMode`, `__learnMusicOnAudioRouteChange`) for automatic `0 ms` Speakers revert & Bluetooth profile restore.
8. **Canonical 5-Finger Colors, Continuous Chord Strum Bricks vs. Arpeggios & Quadruple Levels 1–9 Curricula (`144` Lessons · `432` Parts · `32,298` Notes)**:
   - **Continuous Chord Strum Bricks & Paused Chord How-To Popover (Ukulele & Guitar)**: `playStyle: "strum"` chords (`strumDirection === strumDir ∈ {"down","up"}`, shared `chordGroupId`/`chordSymbol`) render as ONE continuous brick spanning only active strummed strings (with Guitar muted-bass `×` badges on skipped bass strings), clamped cleanly before the earliest upcoming active event (next strum brick `4–5 px` gap OR next plucked note pill head `4–6 px` gap — never stretching behind subsequent plucks, while keeping full sustain in Chords-Only mode), with stacked physical-motion chevrons (`∨`/`↓` Down in conservatory cerulean vs `∧`/`↑` Up in slate-teal-azure), bold left-aligned auto-scaled chord symbol, and 4-tier feedback fills — whereas `playStyle: "arpeggio"` (PIMA, Travis picking, campanella, Boom-Chuck bass plucks) and `"melody"` ALWAYS render as individual plucked tab pills (`0` bricks) and score strictly per pluck. Curriculum Part 3 (`combined`) invokes `resolveSimultaneousCollisions(..., { omitMelodyOnStrumBeat: true, clampStrumDurations: true })` so multi-string strum beats contain ONLY the intact chord strum (`0` simultaneous pills on strum beats, `0` carved non-Boom-Chuck chord voicings), while Arranged Repertoire Songs preserve independent L/R lanes with renderer exact-pitch duplicate suppression, `GameEngine._playGuideNotesBatch` exact-pitch guide dedup, and `updateKeyboardTargetHighlights` handoff. Hovering OR clicking/tapping any strum brick while paused opens `#chordHelpPopover` (interactive vertical SVG chord diagram, canonical 5-finger dots, barre bar, muted/open markers, active-string sweep arrow, plain-English finger steps, mute-safe `Hear Strum` audition, bottom-fretboard preview, auto-dismiss on Play/`Esc`/Android Back).
   - **Piano** (`js/curriculum/index.js`): `36` lessons, `108` parts, `7,923` notes, `1,192` same-hand chords (`1<2<3<4<5` RH, `5>4>3>2>1` LH, 0 duplicate fingers).
   - **Ukulele** (`js/ukulele/curriculum.js`): `36` lessons, `108` parts, **`9,160` notes** (`7,556` strum across `1,889` bricks [`1,356`D/`533`U] spanning `16` distinct progressive strumming patterns, `240` arpeggio across `3` dedicated arpeggio P1 parts, `1,364` melody, `0` collisions, `0` P3 strum+pluck overlaps, beat-anchored Levels 1–4).
   - **Acoustic Guitar** (`js/guitar/curriculum.js`): `36` lessons, `108` parts, **`11,702` notes** (`gtr_*` IDs, `9,861` strum across `1,903` bricks [`1,335`D/`568`U] spanning `19` distinct progressive strumming patterns incl. Campfire, Boom-Chuck, Reggae Skank, 16th Groove & Bossa, `575` arpeggio across `7` dedicated arpeggio P1 parts & Boom-Chuck bass plucks, `1,266` melody, `0` collisions, `0` P3 strum+pluck overlaps, frets `0..12`, `MIDI 40..76`, beat-anchored Levels 1–4).
   - **Hindustani Vocal** (`js/vocal/curriculum.js`): `36` lessons, `108` parts, `3,513` notes (`swara`/`raga`/`bandish`, all `10` Thaats & `7` `tanpura_*` styles, `0` overlaps).
9. **Subtle Conservatory Aesthetic, 4-Tier Feedback Palette, Collision-Free Layout & Non-Punitive Feedback (`index.html`, `style.css`, `js/**`)**:
   - Calm **Studio Obsidian & Acoustic Ivory** across all views and all 4 instruments — **ZERO neon green**, **ZERO harsh red hexes (`#EF4444`, `#F87171`, `#B91C1C`)**, **ZERO `"WRONG NOTE"` / `"MISSED"` harsh floating banners or particle bursts**, and **ZERO `window.alert()` / `alert()` / `window.confirm()` / `confirm()`** calls across all `64` web files.
   - **Canonical 4-Tier Subtle Feedback Colors (All 4 Instruments — Canvas & Bottom Docks `.hit-perfect`, `.hit-good`, `.hit-early`, `.hit-late`, `.hit-missed`)**:
     - **Perfect** (`"perfect"`, `|dt| <= 0.14s` or Vocal `>= 65%` Perfect-cents hold): muted sage-emerald green **`#5EB88A`** (`--feedback-perfect`, highlight `#76C99E`)
     - **Good / Almost Perfect** (`"good"`, `0.14s < |dt| <= 0.28s` or Vocal `38%..65%` / Good-cents hold): lighter mist-mint green **`#9FD6B7`** (`--feedback-good`, highlight `#B7E3CA`)
     - **Too Early / Too Late** (`"early" | "late"`, outer Flow tier `0.28s < |dt| <= 0.42s` `offTimeWindowSec`, or Vocal `22%..38%` / shifted partial hold): subtle warm ochre yellow **`#D9B86C`** (`--feedback-timing`, highlight `#E6CC8C`)
     - **Missed** (`"missed"`, unplayed past `offTimeWindowSec` [+ strum stagger], or Vocal `< 22%` hold): pleasant muted dusty-rose / terracotta red **`#C97A7E`** (`--feedback-missed`, highlight `#D8969A`)
   - Global `.app-header` (`50px`) holds ONLY brand/nav + 4-way `#instrumentSwitcher` (`#btnInstrumentPiano`, `#btnInstrumentUkulele`, `#btnInstrumentGuitar`, `#btnInstrumentVocal`) + `#headerGamificationPill` (NEVER Studio controls).
   - `#viewStudio > .studio-toolbar` holds mutually exclusive `#studioCurriculumBar` vs `#studioSongSelectWrap` + `#btnOpenImport`, subtle `#studioStrumPatternPill` (single-row desktop toolbar `<= 48px`), Vocal-only `#vocalControlWrap`, Ukulele-only `#btnOpenUkuleleTuner`, Guitar-only `#btnOpenGuitarTuner`, `#btnOpenTrainer`, `.mic-control-bar`, and `#studioRightHints` (clickable `#fingerLegendPill` button opening `#fingerLegendPopover` vs `#vocalLegendPill`); `footer.control-dock` keeps 2-row `.dock-scrubber-row` + `.dock-main-row` (including compact `#btnOpenAudioSync` opening `#audioSyncModal` outside `.app-header`); `.keyboard-section` (`142px`) hosts sibling `#pianoKeyboard`, `#ukuleleFretboard`, `#guitarFretboard`, and `#vocalSwaraBoard`. Both `#chordHelpPopover` and `#fingerLegendPopover` sit outside `.app-header` with `PointerEvent`/keyboard accessibility, viewport clamping, and Android `handleNativeBack()` dismissal.
10. **Mandatory Bidirectional Browser ↔ Android Parity (ALWAYS ENFORCE UPON COMPLETION & TESTING)**:
    - **Core Rule**: Whenever ANY feature, bug fix, UI/UX change, REST endpoint, storage/session-recording flow, MIDI capability, DSP/calibration update, or static asset change is **completed and tested** on **either** Browser (`index.html`, `style.css`, `js/**`, `server.py`, `scripts/**`) **or** Android (`android/**`), you **MUST** implement and verify full functional parity on the **counterpart platform** before considering the task complete or committing/pushing.
    - **Mandatory 6-Surface Parity Checklist**:
      1. **Shared Web Assets & Packaging (`index.html`, `style.css`, `js/**` [62 modules], `assets/`, `songs_data/`, `samples/`, `audio_dataset/` ↔ `android/app/build.gradle.kts` `syncWebAssets` & `LocalAppServer.kt` `guessMimeType`)** — including optional `ukulele/calibrated_profile.json`, `guitar/calibrated_profile.json`, and `vocal/calibrated_profile.json`.
      2. **HTTP REST API & Persistent Storage (`server.py` ↔ `LocalAppServer.kt` + `AppDataStore.kt`)** — exact 1:1 parity on all **15 GET + 16 POST `/api/*`** routes, Range `206` `/audio_dataset/{ukulele/samples,guitar/samples,vocal/samples,samples}/` & `/session_recordings/<piano|ukulele|guitar|vocal>/`, path-traversal guards, and 4-way isolation.
      3. **Acoustic Calibration & DSP (`scripts/calibrate_{and_benchmark,ukulele,guitar,vocal}.py` ↔ `AcousticCalibrator.kt`)** — Piano (`36..96`, `10` harmonics), Ukulele (`55..84`, `8` harmonics, `strumWindowMs=122`, `stringProfiles`), Acoustic Guitar (`calibrateGuitar`, `38..79`, `12` harmonics, `hpfHzStandard=58.0`, `hpfHzDropD=48.0`, `maxFreqHz=10500.0`, `strumWindowMs=145`, `pluckFlatnessGate=0.46`, `lowBandRatioGate=0.08`, `squeakLowBandRatioMin=0.08`, `windowEdgeRatioGate=0.70`, weak-$h_1$-immune `pRef=max(p1,p2)` 5-pair `stringProfiles`), and Vocal (`calibrateVocal`, `68–3800 Hz`, Wiener–Khinchin NSDF+CMNDF + LHS, `M <= 52.5`, tonic `Sa` formula) mirrored 1:1.
      4. **MIDI Parsing & Live Hardware Input (`server.py`, `js/parser/midi.js`, `js/audio/midi.js` ↔ `MidiFileParser.kt`, `AndroidMidiBridge.kt`)**.
      5. **Native Bridges, Audio Routing, Downloads, Pickers, Permissions & Mobile Touch (`js/**`, `style.css` ↔ `MainActivity.kt`, `AudioRouteMonitor.kt`, `AndroidJsBridge.kt`, `AndroidManifest.xml`, `res/xml/file_paths.xml`)** — including `getAudioRoutingInfo()`, `ensureA2dpMediaMode()`, `AudioDeviceCallback` → `window.__learnMusicOnAudioRouteChange`, `"guitar"` & `"vocal"` ZIP export (`guitar_acoustic_dataset.zip`, `vocal_acoustic_dataset.zip`), multi-touch `PointerEvent`s on all 4 docks (`PianoKeyboard`, `UkuleleFretboard`, `GuitarFretboard`, `VocalSwaraBoard`) & `#btnAudioSyncTapPad`, responsive `@media` phone portrait + short-landscape (`max-height: 520px`) rules, and `env(safe-area-inset-*)`.
      6. **Dual-Platform Tests (`verify_piano_app.sh` ↔ `android/app/src/test/java/com/ojussinghal/learnmusic/*Test.kt` incl. `AudioRouteMonitorTest.kt`)**.
11. **Mandatory `README.md`, Global Jetski Skill & Repo `agent-skills/` Mirror Synchronization (ALWAYS ENFORCE)**:
    - Every time you make ANY change to `/Users/ojus/official/piano-app` (Browser, Android, or the skill itself), keep all three synchronized and commit/push them together:
      1. `/Users/ojus/official/piano-app/README.md`
      2. **Global Jetski Skill**: `~/.gemini/config/skills/learn-music/`
      3. **Repo Skill Mirror**: `/Users/ojus/official/piano-app/agent-skills/learn-music/` — MUST remain **100% byte-for-byte identical** (`rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' ~/.gemini/config/skills/learn-music/ /Users/ojus/official/piano-app/agent-skills/learn-music/`).

---

## Core Workflows

### 1. Validating Changes (Always Run After Edits)
Run the permanent **6-stage** verification suite covering Piano + Ukulele + Acoustic Guitar + Hindustani Classical Vocal:
1. Python syntax (all `6` Python files: `server.py`, `calibrate_and_benchmark.py`, `calibrate_ukulele.py`, `calibrate_guitar.py`, `calibrate_vocal.py`, `analyze_session.py`), `ThreadingTCPServer(q=128)`, Piano/Ukulele/Guitar/Vocal research & curriculum docs, and static aesthetic/DOM/layout invariants (`212/212` matched DOM IDs, `#btnInstrumentGuitar`/`#btnInstrumentVocal` in `.app-header`, `#studioStrumPatternPill`/`#btnOpenGuitarTuner`/`#btnOpenUkuleleTuner`/`#vocalControlWrap`/`#fingerLegendPill` in `.studio-toolbar`, `#btnOpenAudioSync` in `.dock-main-row`, `#audioSyncModal`/`#chordHelpPopover`/`#fingerLegendPopover` outside `.app-header`, `#guitarFretboard`/`#vocalSwaraBoard` in `.keyboard-section`, Ukulele Stage 5/6 `highHasRealH1`/`lowOddProvesParent` JS↔Python parity & `session_recorder.js` `earlyLateCount` formula, zero harsh reds/alerts/confirms across all `64` web files);
2. All **`62` ES modules** (incl. `latency_calibrator.js` & `latency_modal.js`) in `jsc` + Studio sub-bar mutual exclusion across Piano (`l9_4_p3`), Ukulele (`uku_l9_4_p3`), Guitar (`gtr_l9_4_p3`), and Vocal (`voc_l9_4_p3`);
3. Full 4-instrument + Audio Sync regression suite (Piano, Ukulele [`9,160` notes, `16` patterns, `1,889` strum bricks, `0` P3 strum+pluck overlaps & next-note brick clamping] + Ukulele Tuner, **Guitar**, Hindustani Vocal, and **Audio Sync / Dual-Clock / Acoustic Loopback Calibrator** [chirp FFT correlation `< 1 ms` error + `0 FP`, `AudioLatencyStore`, `TapBeatCalibrator`, worklet `setCalibrationMode`, mic HPF & BT SCO warning + `onsetDelayMs`, `GameEngine` dual-clock `0.5x–1.25x` + Wait clamp + `mic` vs `midi`/`ui` separation + Flow miss guard, and `PracticeSessionRecorder` `playback.latency`]);
4. Concurrent `:8080` HTTP routes (including `/api/dataset/guitar/summary`, `latency_calibrator.js`, `latency_modal.js`, and all 11 Guitar ES modules);
5. **Browser ↔ Android Parity Audit** (exact **15 GET + 16 POST** `/api/*` equality, `/audio_dataset/guitar/samples/` & `/audio_dataset/vocal/samples/` Range ordering, `syncWebAssets` & MIME coverage, `AudioRouteMonitor.kt` + `AudioRouteMonitorTest.kt` + `getAudioRoutingInfo`/`ensureA2dpMediaMode`/`__learnMusicOnAudioRouteChange`, `AndroidJsBridge.kt` & `MainActivity.kt` `"guitar"` & `"vocal"` ZIP handling, Python↔Kotlin Piano/Ukulele/Guitar/Vocal calibration & MIDI constant parity, `pointerdown` multi-touch on all 4 docks + Audio Sync Tap Pad, Guitar/Vocal/AudioRoute tests, and `./gradlew testDebugUnitTest` when JDK 17 + Android SDK are present);
6. `README.md` + Global Skill + Repo `agent-skills/` byte-for-byte mirror sync:

```bash
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
# Optional: also build debug APK when JDK 17 + Android SDK are installed:
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh --with-apk
```

### 2. Calibrating & Benchmarking Acoustic Detectors (Piano, Ukulele, Acoustic Guitar & Vocal)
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
  Verified: Real WAVs `97.96%` all-28 / `100.00%` strummed (`27/27`), `0` OctErr, `6/6` (`100%`) Frame-1 string classification; JS live session replays `100.0%` (`130/130`, `0` Wrong across `uku_l1_1_p1/p2/p3` & `uku_l1_2_p1`) & `31/31` exact cal WAVs via Stage 5/6 `highHasRealH1`/`lowOddProvesParent`/4-voice hold-preservation/transient `h1`-collapse/symmetric `isDecayingReentry` guards; OOD Synthetic `100.00%` (`28/28`, `0.94¢` MAE).
- **Steel-String Acoustic Guitar** (`js/audio/guitar_detector.js` ↔ `scripts/calibrate_guitar.py` ↔ `AcousticCalibrator.kt` `calibrateGuitar`):
  ```bash
  # Pure-Python 5-model OOD dreadnought steel-string ablation (36-step protocol + missing-h1 stress):
  python3 /Users/ojus/official/piano-app/scripts/calibrate_guitar.py --synthetic-benchmark
  # Real-guitar calibration once user records WAVs in audio_dataset/guitar/samples/:
  python3 /Users/ojus/official/piano-app/scripts/calibrate_guitar.py --real-wavs
  ```
  Verified OOD Synthetic Ablation: Overall (`31` eval steps) Blind LOOCV **`98.67%` F1** (`29/31` Exact, `0` OctErr) / Hybrid **`100.00%` F1 (`31/31` Exact)**; Single-Note Anchors **`100.00%` (`17/17`, `1.07¢` MAE, `21.3 ms`)**; 4/5/6-String Chords Blind **`98.04%` F1** / Hybrid **`100.00%` (`10/10` Exact, `10/10` Chord Symbols, `0` muted-bass FP)**; Silence/Chuck/Slide-Squeak FP **`0`**; Missing-$h_1$ `E2`/`A2`/`D2` **`3/3 PASS`**; 5 String-Position Pairs **`10/10` Frame-1 & Steady-State**. Ready for immediate real-guitar data collection (`audio_dataset/guitar/`).
- **Hindustani Classical Vocal** (`js/audio/vocal_detector.js` ↔ `scripts/calibrate_vocal.py` ↔ `AcousticCalibrator.kt` `calibrateVocal`):
  ```bash
  python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --synthetic-benchmark
  python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --real-wavs
  ```
  Verified Synthetic Ablation (Blind & Hybrid): **`100.00%` RPA@50¢, `100.00%` RPA@25¢, `0.00%` OER, `0.00%` VFA, `0` Silence FP, `0` Tanpura Idle FP**, `6.6¢` Python / `2.5–3.4¢` JS Vibrato MAE.

### 3. Modifying Curricula, Arrangers, UI, Headphone Backing, or Gameplay
Read [Architecture, Schemas & API Reference](./references/architecture-and-formats.md) (and `docs/CURRICULUM_RESEARCH.md`, `docs/UKULELE_CURRICULUM.md`, `docs/GUITAR_CURRICULUM.md`, `docs/GUITAR_ACOUSTIC_RESEARCH.md`, `docs/VOCAL_CURRICULUM.md`, `docs/VOCAL_ARCHITECTURE_PLAN.md`) before editing schemas, `GameEngine`, `NoteEvaluator`, renderers, bottom instrument docks, `ProgressManager`, or `PianoApp`.

### 4. Starting / Restarting the Local Server (`port 8080`)
1. Check `lsof -i :8080`.
2. Start as daemon: `cd /Users/ojus/official/piano-app && python3 server.py 8080`.
3. Verify HTTP `200` via Python `urllib.request` on `http://127.0.0.1:8080/`, `http://127.0.0.1:8080/api/dataset/guitar/summary`, and `http://127.0.0.1:8080/api/dataset/vocal/summary`.
4. **One-click macOS app**: `/Applications/Learn Music.app` runs `scripts/macos/launch.sh` (`launch.sh --stop` kills `:8080`; rebuild via `bash scripts/macos/build_app.sh`).

### 5. Enforcing Browser ↔ Android Parity & Building/Testing the Android App (`android/`)
Walk all 6 parity surfaces in Invariant #10 whenever editing Browser or Android, then run (when JDK 17 + Android SDK are installed):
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
- **[DSP & Calibration Deep Dive](./references/dsp-and-calibration.md)**: Piano 61-key 6-stage KL-NMF, Ukulele 7-stage Strum-Aggregated KL-NMF & `stringProfiles` + 2+2 Tuner, **Steel-String Acoustic Guitar 7-stage Multi-Octave KL-NMF, Weak-$h_1$ Bass Gate, 5-Pair `stringProfiles`, 3+3 Tuner (`48 Hz` HPF) & 36-Step (Quick 16) Protocol**, Hindustani Vocal 6-stage Wiener–Khinchin NSDF+CMNDF + LHS + Online HMM + Tanpura Suppression & 18-step (Quick 8) Calibration, and Python ↔ Android `AcousticCalibrator.kt` parity rules.
- **[Architecture, Schemas & API Reference](./references/architecture-and-formats.md)**: Full **62-module** map, Piano/Ukulele/Guitar/Vocal Song & Curriculum schemas (`144` lessons, `432` parts, `32,298` notes, continuous strum bricks vs arpeggios, next-note brick clamping & chord-guide API), `GameEngine.setInstrumentContext` & dual-clock Audio Sync calibration, all 4 Renderers & interactive docks, 4-way `ProgressManager`, `server.py` ↔ `LocalAppServer.kt` **15 GET + 16 POST** REST routes, and the complete Browser ↔ Android parity contract (incl. `AudioRouteMonitor.kt`).
- **[Verification Script](./scripts/verify_piano_app.sh)**: Permanent 6-stage automated regression & Browser ↔ Android parity suite covering Piano + Ukulele + Acoustic Guitar + Hindustani Classical Vocal end-to-end.
