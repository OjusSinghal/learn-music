---
name: learn-music
description: >-
  Develops, calibrates, debugs, and extends the Music Learner (Piano,
  Ukulele, Steel-String Acoustic Guitar & Hindustani Classical Vocal
  conservatory & play-along) web and native Android applications at
  /Users/ojus/official/piano-app, enforcing bidirectional Browser ↔ Android
  parity whenever a change is completed and tested on either platform. Activate
  this skill whenever the user asks to work on Music Learner / Learn Music,
  the piano, ukulele, acoustic guitar, or Hindustani classical vocal web or
  Android app, 4-way Piano | Ukulele | Guitar | Vocal switching, Minimal Home
  / Learn / Songs / Studio views, Piano, Ukulele & Guitar real-song curricula
  & Coming Soon roadmaps (plus full Levels 1-9 Hindustani Vocal Swaras, Ragas,
  Thaats, Taals & Bandish), New Chord Unlocked modal & chord_theory.js,
  universal UkuleleArranger, GuitarArranger, or VocalArranger, 4-string Ukulele
  or 6-string Guitar scrolling tab canvas & fretboards, interactive Ukulele
  (2+2) or Acoustic Guitar (3+3) precision tuners, Hindustani Vocal Pitch-Lane
  Canvas & 25-pad Harmonium/Swara board, Tanpura & Tabla stereo headphone
  backing vs Play-Along guide toggle, StemTrackPlayer clipEndSec section
  slicing, gamification/progress tracking, acoustic pitch/chord/strum/vocal
  detection, 61-key piano, 31-step ukulele, 36-step (Quick 16) acoustic guitar,
  or 18-step (Quick 8) vocal voice & tonic Sa calibration, Flow/Wait/Hand/Lane/
  Accomp practice modes, 60 FPS Canvas, 3D 61-key keyboard, Data Trainer,
  Android APK / Kotlin WebView / LocalAppServer / AcousticCalibrator, or
  MIDI, MusicXML, and Gemini OMR sheet music.
---

# Music Learner — Conservatory Engineering Skill (Browser & Android)

This is the **Tier 1 routing hub** for developing **Music Learner** at `/Users/ojus/official/piano-app` (`https://github.com/OjusSinghal/learn-music`). Read only the domain playbooks and focused reference sheets you need for your current task.

---

## 1. Mandatory First Step (ALWAYS Run Before Starting Any Work)

Pull the latest changes from `origin/main` **before** reading, planning, editing files, or spawning subagents/swarm workers:
```bash
cd /Users/ojus/official/piano-app
git status -sb
git fetch origin
git pull --ff-only origin main
```
- If local uncommitted changes or unpushed commits exist, inspect `git status` / `git log` first and integrate cleanly (`git pull --rebase --autostash origin main` or ask the user) — never blindly overwrite local work or build on a stale `HEAD`.
- If `git pull` updated `agent-skills/learn-music/`, immediately mirror it back to `~/.gemini/config/skills/learn-music/` and re-read any updated instructions before proceeding:
  ```bash
  rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
    /Users/ojus/official/piano-app/agent-skills/learn-music/ \
    ~/.gemini/config/skills/learn-music/
  ```

---

## 2. Runtime & Environment Constraints (Critical Gotchas)

- **Shared Zero-Dependency Frontend**: Vanilla ES modules (`77` `.js` under `js/**` incl. `real_songs_l3.js`, `timing_drift_monitor.js` & `tempo_assist_monitor.js` + `SignalsmithStretch.mjs` = `78` ES modules, `6` vendored zero-CDN audio files in `js/vendor/`, `index.html` with `300/300` matched DOM IDs, `style.css` = `79` scanned web files), HTML5 Retina 2D Canvas, Web Audio API (`AudioWorklet`), MediaStream, and Web MIDI. **Never** add npm bundlers or CDN links unless explicitly requested.
- **Python 3.9 Pure Stdlib Only**: `/usr/bin/python3` has **no** `numpy`/`scipy`. Keep all `server.py`, `scripts/*.py`, and `tools/*.py` pure-stdlib (`wave`, `struct`, `math`, `cmath`, `json`). Avoid backslashes inside `{...}` in Python 3.9 f-strings.
- **No `node` / `curl` on Default `PATH`**:
  - Validate/run ES modules headlessly via macOS JavaScriptCore:
    `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m <script.js>`
  - Guard `window`, `document`, `console`, `performance.now()`, `requestAnimationFrame`, `AudioContext`, `AudioWorkletProcessor`, and `localStorage` so every ES module imports cleanly in headless `jsc`.
  - Check HTTP endpoints with `python3 -c "import urllib.request; ..."`.
- **Protected User Audio Datasets**: **NEVER delete or overwrite** the user's recorded acoustic WAVs in `audio_dataset/samples/` (`28` piano WAVs), `audio_dataset/ukulele/samples/` (`31` ukulele WAVs), `audio_dataset/guitar/samples/`, `audio_dataset/vocal/samples/`, or `session_recordings/` unless explicitly instructed.
- **Android Build/Test**: Package `com.ojussinghal.learnmusic` (API `26..35`, `app_name = "Music Learner"`). User-local Temurin JDK 17 (`~/Library/Java/JavaVirtualMachines/temurin-17.jdk`), Android SDK (`~/Library/Android/sdk`), and Pixel 6 API 35 ARM64 AVD (`learn_music_api35`) are installed locally on this Mac, so `verify_piano_app.sh` Stage 5 automatically compiles and runs all `87` Kotlin JUnit tests (pass `--with-apk` to also build the debug APK).

---

## 3. Domain Routing Table (Progressive Disclosure)

Jump directly to the nested playbook for your task (full index in [Reference Tree Map](./references/README.md)):

| Working On... | Read This Playbook First | Key Leaf References |
| :--- | :--- | :--- |
| **Modules, Schemas, Audio Engine, UI or REST API** | [Architecture Playbook](./references/architecture/README.md) | [Core Modules](./references/architecture/modules-core.md) · [Audio Modules](./references/architecture/modules-audio.md) · [Instrument Modules](./references/architecture/modules-instruments.md) · [Schemas](./references/architecture/schemas.md) · [Audio, Stems & Sync](./references/architecture/audio-and-sync.md) · [UI & Aesthetics](./references/architecture/ui-and-aesthetics.md) · [REST API & Storage](./references/architecture/api-and-storage.md) |
| **Piano, Ukulele, Guitar or Vocal Rules & Curricula** | [Instruments Playbook](./references/instruments/README.md) | [Piano](./references/instruments/piano.md) · [Ukulele](./references/instruments/ukulele.md) · [Acoustic Guitar](./references/instruments/guitar.md) · [Hindustani Vocal](./references/instruments/vocal.md) |
| **Acoustic Pitch/Chord DSP, Tuners, Calibration or Evaluator** | [DSP & Calibration Playbook](./references/dsp/README.md) | [Piano DSP](./references/dsp/piano-dsp.md) · [Ukulele DSP](./references/dsp/ukulele-dsp.md) · [Guitar DSP](./references/dsp/guitar-dsp.md) · [Vocal DSP](./references/dsp/vocal-dsp.md) · [Latency & Evaluator](./references/dsp/latency-and-evaluator.md) |
| **Android Kotlin, Gradle, Parity or Mobile QA** | [Android Parity Playbook](./references/android/README.md) | 6-surface parity matrix, `LocalAppServer.kt`, `AppDataStore.kt`, `AcousticCalibrator.kt`, `AudioRouteMonitor.kt`, MIDI, mobile touch & JUnit suites |
| **Verification, Calibration CLIs, Server or Feedback Archival** | [Operational Workflows](./references/workflows/README.md) | 6-stage `verify_piano_app.sh`, calibration benchmarks, `:8080` server & macOS app, session forensics, round archival, BYO factory |

*Repo deep-research docs live in `/Users/ojus/official/piano-app/docs/README.md` (`docs/{architecture,instruments,pedagogy,dsp,android}/`).*

---

## 4. Non-Negotiable Invariants (Executive Summary)

1. **61-Key Piano (`MIDI 36..96`, `C2..C7`)**: `key61 = midi - 35`; octave folding across parsers/keyboard; anatomical chord fingering invariant (`<= 5` notes, `0` duplicate fingers). → [Piano](./references/instruments/piano.md)
2. **High-G Ukulele (`G4–C4–E4–A4`, Frets `0..12`, `MIDI 60..81`)**: Tab `0=A4..3=G4` vs `[G,C,E,A]` via `gceaToTabOrder()`; Trainer mini diagram is Player's View (`G` top/chin); Open `0` is Acoustic Pearl Ivory `#DCE3EC` (decoupled from Piano Thumb `#48A870`); `95 Hz` Tuner HPF; `95 ms` Flow strum stagger; 3-pair `stringProfiles`. → [Ukulele](./references/instruments/ukulele.md)
3. **Steel-String Guitar (`E2–A2–D3–G3–B3–E4`, Frets `0..12`, `MIDI 40..76`)**: 4 strict indexing rules (Tab `0=E4..5=E2`, `[E2..E4]` via `eadgbeToTabOrder()`, Trainer Player's View `E2` top/chin, 3+3 headstock); `305`-entry chord/barre engine; `48 Hz` Tuner HPF; `125 ms` Flow strum stagger; weak-$h_1$ bass gate & 5-pair `stringProfiles`. → [Guitar](./references/instruments/guitar.md)
4. **Hindustani Classical Vocal (100% Isolated)**: Movable `Sa` (`47..60`, Male `C#3=49` / Female `G#3=56`), 12-Swara 5-Limit JI default + `12-TET`, 22 Shrutis, 10 Thaats, 7 `tanpura_*` Taals, all 9 active levels (`36` lessons / `108` parts / `3,513` notes, `VOCAL_CURRICULUM_VERSION = 1` **never reset**); `Tanpura`/`Tabla` toggles NEVER mute vocal scoring. → [Vocal](./references/instruments/vocal.md)
5. **Isolated 4-Way Datasets, Sessions, Progress & Feedback**: Separate `audio_dataset/`, `session_recordings/`, and `ProgressManager` stores per instrument; `learning_feedback/feedback_log.json` & `feedback_data/` with monotonic `round`/`clearedAt` anti-resurrection parity; `feedback_data/` & live feedback logs never bundled in APK. → [API & Storage](./references/architecture/api-and-storage.md)
6. **Headless `jsc` Safety**: Every module under `js/**/*.js` + `SignalsmithStretch.mjs` must import cleanly in headless `jsc` (Stage 2).
7. **Strict Headphone Backing vs. Play-Along Split, Audio Sync & Drift Monitor**: `BackingTrackEngine` (studio grooves, Tanpura/Tabla, MIT `studio_band.sf3`, `StemTrackPlayer` with `clipEndSec`/`SignalsmithStretch` across `50` `.m4a` stems in `l1_l2/` & `l3_l4/`) ALWAYS plays while advancing (`isPlaying && !isWaiting`); `#btnPlayAlongToggle` (visibly labeled `Play-Along` in `.dock-right`) gates ONLY guide notes (`AcousticGuideSampler`/`VocalSynthesizer`); shared `AudioContext`, `45 ms` lookahead, `30 ms` voice release, dual-clock Audio/BT latency sync, and non-pausing `TimingDriftMonitor` (`#timingDriftToast`) nudging earbud sync on consistent early/late Flow drift. → [Audio & Sync](./references/architecture/audio-and-sync.md)
8. **Per-Chord Strum Bricks, Strict Chord-Label Gating, `#chordUnlockModal` & Real-Song Curricula**: `CHORD_COLOR_PALETTE` (`27` hues, WCAG AA) tints `playStyle: "strum"` bricks while `arpeggio`/`melody` stay individual pills; chord rail pills, fretboard chord badges, and Piano measure chord labels are strictly gated to actual chord playing (`0` floating chord names on solo/arpeggio/single-note parts while keeping `song.chords` intact for `BackingTrackEngine`); Piano/Ukulele/Guitar active **Levels 1–3** real-song curricula (`36` lessons / `113` parts / `10,289` notes / `50` stems `16.28 MiB`, additive under `CURRENT_CURRICULUM_VERSION = 3` preserving L1–L2 progress) + `18` Coming Soon L4–L9 stubs (`LEVELS_4_TO_9_ROADMAP`); `GameEngine.loadSong()` skips `PianoFingeringEngine` for non-piano instruments. → [UI & Aesthetics](./references/architecture/ui-and-aesthetics.md)
9. **Calm Conservatory Aesthetic, Uncluttered Studio, Centered Lyrics, Single-Lane Gating, Tempo Assist & Standalone Fretboard Lab**: Studio Obsidian & Acoustic Ivory; **0** neon green, **0** harsh red hexes (`#EF4444`/`#F87171`/`#B91C1C`), **0** ALL-CAPS timing popups, **0** `alert()`/`confirm()`, **0** legacy brand substrings anywhere in repo/skill; 4-tier subtle feedback (`#5EB88A`/`#9FD6B7`/`#D9B86C`/`#C97A7E`); `.app-header` holds ONLY the 11 global nav/switch/pill controls; live `.studio-toolbar` stays minimal while Pause-on-Open `#studioSettingsModal` houses Data Trainer (`#btnOpenTrainer`) & secondary tools strictly outside `.app-header`/`.studio-toolbar`; single-row `.dock-main-row` gates single-lane Piano/Ukulele/Guitar `Left/Right` & `Chords/Melody` toggles (`NoteEvaluator.getSongAvailableHands`, Vocal `Tanpura/Tabla` always exempt); `.stage-bottom-bar` renders large dead-center lyrics decoupled from `#studioSpeakerSafePill`; `#timingDriftToast` & Flow-mode `-25%` `#tempoAssistToast` (`TempoAssistMonitor`) sit mutually exclusively inside `.main-stage` lifted via `--stage-bottom-bar-h`; Guitar & Ukulele `.keyboard-section` hides during song play (reclaiming `+142 px`) and opens as standalone **Interactive Fretboard** Studio Lab (`#viewStudio.is-fretboard-lab`, `setLiveKeyboardHighlightsEnabled(false)`). → [UI & Aesthetics](./references/architecture/ui-and-aesthetics.md)
10. **Mandatory Bidirectional Browser ↔ Android Parity**: Any completed & tested change on Browser OR Android MUST be mirrored and verified across all 6 surfaces on the counterpart platform before closing/committing. → [Android Parity Playbook](./references/android/README.md)
11. **Mandatory Docs + Global Skill + Repo `agent-skills/` Sync**: Keep `README.md` / `docs/`, `~/.gemini/config/skills/learn-music/`, and `agent-skills/learn-music/` byte-for-byte synchronized on every change.

---

## 5. Mandatory Definition of Done (Run Before Completing Any Task)

1. **Enforce & Verify Browser ↔ Android Parity** across all 6 surfaces ([Android Parity Playbook](./references/android/README.md)).
2. **Update Repo Docs** (`README.md` and relevant `docs/<domain>/` files) to reflect every change.
3. **Update Skill** (`~/.gemini/config/skills/learn-music/` — `SKILL.md` and/or nested `references/**`).
4. **Sync Repo Skill Mirror** byte-for-byte and confirm empty `diff -rq`:
   ```bash
   rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
     ~/.gemini/config/skills/learn-music/ \
     /Users/ojus/official/piano-app/agent-skills/learn-music/
   ```
5. **Run Full 6-Stage Verification** ([`scripts/verify_piano_app.sh`](./scripts/verify_piano_app.sh)) and confirm **100% (6/6) PASS**:
   ```bash
   bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
   # Append --with-apk when JDK 17 + Android SDK are installed
   ```
6. **Commit & Push Together**: Commit Browser + Android parity changes, `docs/` + `README.md`, and `agent-skills/learn-music/` together (only when the user asks to commit/push).
