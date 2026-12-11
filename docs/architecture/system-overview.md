> [Docs Hub](../README.md) / [Architecture](./README.md) / **System Overview**

# System Overview, 4-View Navigation, Gamification & Project Structure

## 1. 4-Instrument Architecture

Music Learner runs as a zero-dependency **77-module vanilla ES-module Single Page Application (SPA)** (`77` `.js` modules under `js/**` incl. `tempo_assist_monitor.js` plus `js/vendor/signalsmith_stretch/SignalsmithStretch.mjs` = `78` ES modules total, incl. `6` zero-CDN vendored audio-engine files under `js/vendor/`, `79` scanned web files, and `300/300` matched DOM IDs) backed by a multi-threaded pure-stdlib Python 3 HTTP/API server (`server.py`, `ThreadingTCPServer`, `request_queue_size = 128`, `daemon_threads = True`, `18 GET + 17 POST` `/api/*` routes) on desktop and an embedded Kotlin loopback server (`LocalAppServer.kt`) inside the native Android APK.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│               MULTI-VIEW CONSERVATORY NAVIGATION + 4-WAY INSTRUMENT SWITCH               │
│  [Piano | Ukulele | Guitar | Vocal] │ Home (#viewHome) │ Learn (Lv 1–9) │ Songs │ Studio │
└──────────────────┬──────────────────┴──────────────────┴────────────────┴───┬───┴────┬───┘
                   │                                                          │        │
┌──────────────────▼──────────────────────────────────────────────────────────▼────────▼───┐
│                                    USER INPUT SOURCES                                    │
│  Acoustic Piano / Ukulele / Guitar / Singing Mic │ USB/BLE MIDI (Web/Android) │ Touch    │
└──────────────────┬───────────────────────────────┴──────────────┬─────────────┴──────┬───┘
                   │ Raw Float32 PCM (48 kHz)                     │ MIDI Note-On       │
                   ▼                                              │                    │
┌─────────────────────────────────────────────────────────────┐   │                    │
│          OFF-MAIN-THREAD CAPTURE (AudioWorklet)             │   │                    │
│ • Instrument-Adaptive Biquad HPF:                           │   │                    │
│   Piano: 52 Hz | Uku: 180/135 (95 Tuner) |                  │   │                    │
│   Guitar: 58/48 (48 Tuner) | Vocal: 65/118 Hz               │   │                    │
│ • PianoCaptureWorkletProcessor (4096 win / 1024 hop)        │   │                    │
└──────────────────┬──────────────────────────────────────────┘   │                    │
                   │ Transferable Float32Array + Score Priors + Tanpura State          │
                   ▼                                                                   │
┌──────────────────────────────────────────────────────────────────────────────────────┐
│               QUADRUPLE CALIBRATED ACOUSTIC DSP & PITCH TRACKING ENGINES             │
│ • Piano (`polyphonic_detector.js`): 8192-FFT + 61-Key KL-NMF + Odd-Harmonic Bass     │
│   Gate + Major-Triad Filter + Overtone Excess (`100%` Chord F1, `94.74%` LOOCV F1)   │
│ • Ukulele (`ukulele_detector.js`): 8192-FFT + Edge/SFM Gates + Nylon KL-NMF +        │
│   122 ms Strum-Agg + 3-Pair String Profiles (`100%` Strum F1) + 2+2 Tuner (`95 Hz`)  │
│ • Guitar (`guitar_detector.js`): 8192-FFT + 12-Harmonic Steel-Bronze KL-NMF +        │
│   Weak-h1 Odd-Harmonic Bass Gate + Chuck/2–5 kHz Squeak Gates + 145 ms Strum-Agg +   │
│   5-Pair String Profiles (`98.67%` Blind / `100%` Hybrid OOD F1) + 3+3 Tuner (`48Hz`)│
│ • Vocal (`vocal_detector.js`): Bandpass + ZCR/SFM/LHR Gate + 4096-pt Wiener-Khinchin │
│   NSDF+CMNDF + Boersma Drone-Sub ACF + 8192-pt LHS + Online HMM (`100%` RPA@25¢)     │
└──────────────────┬───────────────────────────────────────────────────────────────────┘
                   │ activeNotes[], onsetNotes[], continuous vocal frame, tunerNote
                   ▼
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│             MULTI-INSTRUMENT EVALUATOR, GAME ENGINE & 4-WAY ISOLATED GAMIFICATION        │
│ • `GameEngine.setInstrumentContext()` hot-swaps Renderer, Bottom Dock & Guide Synth      │
│ • Flow & Wait Modes: Piano Chords | Ukulele (95ms) | Guitar (125ms, 5 Pairs) | Vocal     │
│ • Dock Toggles (`L`/`R`): `Left/Right` (Piano) ↔ `Chords/Melody` (Uku/Guitar) ↔          │
│   `Tanpura/Tabla` (Vocal — toggles accompaniment only, never mutes vocal scoring!)       │
│ • 4 Isolated `ProgressManager` Stores: piano_v1 · ukulele_v1 · guitar_v1 · vocal_v1      │
└──────────────┬──────────────────────────────────────────────────┬────────────────────────┘
               │ Render State & Live Pitch Ribbon                 │ Shared AudioContext
               ▼                                                  ▼
┌────────────────────────────────────────────────┐ ┌───────────────────────────────────────┐
│      STUDIO OBSIDIAN & IVORY PRESENTATION      │ │      HEADPHONE AUDIO ARCHITECTURE     │
│ • Piano: Dual Grand Staves + 61-Key 3D         │ │ • BackingTrackEngine (ALWAYS ON:      │
│ • Ukulele: 4-String Tab + 4×12 Fretboard       │ │   6 Studio Bands + 7 Tanpura/Tabla    │
│ • Guitar: 6-String Tab (Bronze/Steel, Barre,   │ │   Thekas in Teentaal..Ektaal)         │
│   Muted X) + 6×12 (78-Cell) Fretboard          │ │ • Play-Along Toggle: Mutes/plays ONLY │
│ • Vocal: 3-Saptak Swara Pitch-Lane, Taal       │ │   guide Piano/Uku/Guitar/Vocal voice  │
│   Sam/Khali Badges + 25-Pad Swara Board        │ │ • Clean 30 ms Voice Release on Pause  │
└────────────────────────────────────────────────┘ └───────────────────────────────────────┘
```

---

## 2. Global 4-Way Instrument Switch & 4-View Layout (`index.html`, `style.css`, `js/app.js`)

A dedicated `50px` global `.app-header` (`38px` 1-row on short landscape phones) holds **strictly** the 11 global navigation, instrument-switcher, and gamification controls (`#btnBrandHome` **Music Learner**, primary view pills `Home | Learn | Songs | Studio`, the obsidian/champagne **4-way `Piano | Ukulele | Guitar | Vocal` segmented switcher `#instrumentSwitcher`** persisted in `localStorage["music_learner_active_instrument"]`, and `#headerGamificationPill`). Studio controls never enter `.app-header` — live performance controls live in the streamlined `#viewStudio > .studio-toolbar` and airy single-row `footer.control-dock > .dock-main-row`, while secondary Studio tools live in the Pause-on-Open `#studioSettingsModal` (`300/300` matched DOM IDs):

1. **Uncluttered Home Page (`#viewHome`)**: Above-the-fold `margin: auto` flex centering with instrument-aware eyebrow, clean hero cards (**Learn**, **Songs**, 1-click **`Continue Lesson →`**), streamlined quick utilities (*Open Free Studio*, *Import Sheet / MIDI / MusicXML*, dynamic ***Ukulele Tuner*** / ***Guitar Tuner*** `#btnHomeOpenTuner`, ***Interactive Fretboard*** `#btnHomeOpenFretboard` for Ukulele & Guitar, and *Acoustic Data Trainer*), and calm milestone chips.
2. **Learn View (`#viewLearn`)**: Zero-overflow `repeat(9, minmax(0, 1fr))` Level `1` → Level `9` rail (`#levelTabsRail`, horizontal strip on mobile), clean level banner with default-expanded active lesson, quick ***Tuner*** button (`#btnLearnOpenTuner` for Ukulele & Guitar), and expandable lesson cards bound to `PIANO_CURRICULUM`, `UKULELE_CURRICULUM`, `GUITAR_CURRICULUM`, or `VOCAL_CURRICULUM`.
   - Active Piano, Ukulele & Guitar **Levels 1–3** display clean `Solo` / `Chords` / `Combined` badges, clickable **`New Chord: <symbol>`** buttons launching `#chordUnlockModal`, saved star-rating pills (`.lesson-rating-pill`), and dynamic 2-, 3-, or 4-part Musical Form rows.
   - **Levels 4–9** render interactive Studio Obsidian **Coming Soon Roadmap Cards** (`.coming-soon-roadmap-card`) with `focusTags`, clickable `plannedChords` preview pills, `plannedTechniques`, `plannedSongs`, and dynamic links to practice active levels (`Levels 1–3`) or share song feedback.
3. **Songs View (`#viewSongs`)**: Unified deduplicated grid with *All* / *Completed* / *In Progress* filters, search, manual checkmarks, concise metadata, and 1-click **`Play Along`** across all `8` built-in/server Piano songs (auto-arranged for Ukulele, Guitar, and Vocal via their respective arrangers), `8` native Hindustani `VOCAL_SONGS`, plus custom imports.
4. **Studio View (`#viewStudio`)**:
   - **Minimal `.studio-toolbar`**: Live-play essentials only — mutually exclusive `#studioCurriculumBar` (with inline 2/3/4-part `#studioDemoPartSwitcher` [`.is-four-parts`] and `#btnStudioChordGuide`) vs `#studioSongSelectWrap`, subtle `#studioStrumPatternPill`, compact `#studioVocalSaPill`, hardware `#studioMidiBadge`, `#btnMicToggle`, `#tunerDisplay`, and **`#btnOpenStudioSettings`** (with `#studioSettingsWarnDot` & `#studioSettingsSyncBadge`). Secondary tools (`#btnOpenTrainer` Data Trainer, `#btnOpenUkuleleTuner`, `#btnOpenGuitarTuner`, `#btnOpenImport`, `#btnStudioFreeMode`, `#vocalControlWrap`, `#micSensSlider`, `#btnBackingToggle`, `#backingVolumeSlider`, `#btnMetronome`, `#btnOpenAudioSync`, `#btnOpenFeedback`, `#volumeSlider`, `#btnOpenFretboardLab`, and `#studioRightHints` / `#fingerLegendPill` / `#vocalLegendPill`) live cleanly inside the **Pause-on-Open `#studioSettingsModal`** (strictly outside `.app-header` and `.studio-toolbar`).
   - **`.main-stage`**: Hosts `#stageCanvas`, the mutually exclusive non-pausing frosted-obsidian corner toasts (`#timingDriftToast` earbud-sync nudge and `#tempoAssistToast` Flow-mode `-25%` slow-down prompt, both lifted dynamically above `.stage-bottom-bar`), and the non-overlapping `.stage-bottom-bar` containing large dead-center `#studioLyricsBar` (`clamp(19px, 2.0vw, 24px)` desktop / `clamp(16px, 4.2vw, 20px)` mobile / `16px` short-landscape, 60 FPS karaoke sweep) symmetrically decoupled from the right-edge `#studioSpeakerSafePill` + `#btnStudioVocalToggle` (hidden with `0 px` height on Instrumental lessons).
   - **`.keyboard-section` (`142px` desktop / `104px` short landscape for Piano & Vocal; standalone Interactive Fretboard Lab for Ukulele & Guitar)**: Keeps sibling `#pianoKeyboard` (`61` keys), `#ukuleleFretboard` (`4×12`), `#guitarFretboard` (`6×12`, `78` cells), `#vocalSwaraBoard` (`25` pads), and `#fretboardLabHeader` mounted inside `.keyboard-section`. During Guitar and Ukulele song playback, `.keyboard-section` hides cleanly (reclaiming `+142px` desktop / `+104px` short-landscape for `#stageCanvas` & centered lyrics, with `GameEngine.setLiveKeyboardHighlightsEnabled(false)`), and opens spaciously on demand as the standalone **Interactive Fretboard** Studio Lab (`#viewStudio.is-fretboard-lab`, accessible from Home, Studio Settings, or `#chordHelpPopover`) with Chord Explorer chips, mute-safe `Hear Strum`, and synth-only non-scoring audition.
   - **`footer.control-dock`**: Clean 2-row `.dock-scrubber-row` + airy single-row `.dock-main-row` (`#btnPlayPause`, `#btnRestart`, `#btnModeFlow`, `#btnModeWait`, `#handSwitchGroup` [`#btnHandLeft`, `#btnHandRight`], `#btnTempoDown`, `#tempoReadout`, `#btnTempoUp`, `#tempoSlider`, `#btnPlayAlongToggle`), automatically gating single-lane Piano/Ukulele/Guitar parts while keeping Vocal `Tanpura`/`Tabla` always freely toggleable.

---

## 3. Isolated 4-Way Gamification, Session Feedback & Practice Recording

### 3.1 Isolated `ProgressManager` Stores (`js/gamification/progress.js`)
Piano, Ukulele, Acoustic Guitar, and Vocal maintain completely isolated progress stores so mastery, stars, XP, ranks, achievements, and `Continue Lesson` pointers never collide:

| Instrument | `localStorage` Key | Curriculum Version | Active Levels | Ranks & Achievements |
| :--- | :--- | :---: | :---: | :--- |
| **Piano** | `"music_learner_piano_progress_v1"` | `CURRENT_CURRICULUM_VERSION = 3` | `3` active (L4–L9 `comingSoon`) | `PIANIST_RANKS` (*Initiate → Concert Master*) · `ACHIEVEMENT_DEFINITIONS` |
| **Ukulele** | `"music_learner_ukulele_progress_v1"` (`UKULELE_STORAGE_KEY`) | `CURRENT_CURRICULUM_VERSION = 3` | `3` active (L4–L9 `comingSoon`) | `UKULELE_RANKS` (*Open-String Novice → Conservatory Ukulelist*) · `UKULELE_ACHIEVEMENT_DEFINITIONS` |
| **Acoustic Guitar** | `"music_learner_guitar_progress_v1"` (`GUITAR_STORAGE_KEY`) | `CURRENT_CURRICULUM_VERSION = 3` | `3` active (L4–L9 `comingSoon`) | `GUITAR_RANKS` (*Open-String Novice `0` → Acoustic Conservatory Master `9,500`*) · `GUITAR_ACHIEVEMENT_DEFINITIONS` |
| **Hindustani Vocal** | `"music_learner_vocal_progress_v1"` (`VOCAL_STORAGE_KEY`) | `VOCAL_CURRICULUM_VERSION = 1` (**never reset!**) | `9` active (`108` parts) | `VOCAL_RANKS` (*Shishya → Sangeet Acharya*) · `VOCAL_ACHIEVEMENT_DEFINITIONS` |

- **Curriculum Version 3 Additive Level 3 & Coming Soon Skipping**: Level 3 is purely additive under `CURRENT_CURRICULUM_VERSION = 3` — existing `v3` learners keep **100%** of Levels 1–2 mastery, stars, XP, streaks, songs, and achievements while `Continue Learning` advances seamlessly from `l2_4_p4` → `l3_1_p1` (`totalLevels === 3`). Legacy `curriculumVersion < 3` users still auto-migrate cleanly (preserving `songs` and `streak`). `_indexCurriculum()` skips `comingSoon: true` Levels 4–9. Hindustani Vocal remains `version 1` (`9/9` active) and is 100% untouched.
- **Shared Mechanics**: Star thresholds (`>=92%` = `3 ★`, `>=75%` = `2 ★`, `>=50%` or Wait completion = `1 ★`), cascading Part → Lesson (`+40 XP`) → Level (`+120 XP`) completion, manual checkmarks, UTC daily streaks, and `#completionModal` triggered by `GameEngine.onSongComplete`.

### 3.2 Optional Per-Session Rating & Feedback (`js/gamification/feedback.js`)
- **Surface A (`#resultsFeedbackCard` inside `#completionModal`)**: Optional compact rating card with 5 Champagne `#D9B86C` stars, 7 quick tags (*Great song, Sync off, Too easy, Too hard, Too synthetic, Love lyrics, Play-Along tone*), optional written note (`<= 4000` chars), and upsert-by-`id` save.
- **Surface B (`#btnOpenFeedback` → `#sessionFeedbackModal`)**: Anytime mid-session feedback modal with Recent Feedback list and 1-click `/api/feedback/export` JSON download.
- **Persistence & `round`/`clearedAt` Anti-Resurrection**: Persists atomically to gitignored `learning_feedback/feedback_log.json` (Desktop) / `filesDir/learning_feedback/feedback_log.json` (Android) with `localStorage["music_learner_session_feedback_v1"]` offline fallback. Archived rounds live in [`feedback_data/`](../../feedback_data/README.md) (strictly excluded from Android APK bundling). See [`learning_feedback/README.md`](../../learning_feedback/README.md) for full schema and anti-resurrection rules.

### 3.3 Automatic Last-Session Practice Recordings (`js/audio/session_recorder.js`, `scripts/analyze_session.py`)
Captures gapless mono 16-bit PCM WAV + synchronized detector/evaluator telemetry (including `playback.ukuleleTuning`, `playback.guitarTuning`, `playback.vocalConfig`, `playback.latency`, per-onset `onsetDelayMs`, and `accuracyBreakdown` with `earlyCount`/`lateCount`/`earlyLateCount * 0.55` matching `GameEngine.getPerformanceSummary()` 1:1) to gitignored `session_recordings/<piano|ukulele|guitar|vocal>/<session_id>.{wav,json}` upon `onSongComplete`. Inspect offline via:
```bash
python3 scripts/analyze_session.py [--list | --latest | <piano|ukulele|guitar|vocal> <session_id>]
```

---

## 4. Project Directory Layout

```text
piano-app/
├── index.html                        # Multi-view SPA shell (300/300 DOM IDs, #stageCanvas, #studioSettingsModal, #tempoAssistToast, #timingDriftToast, Interactive Fretboard Lab, 4-way switch & tuners)
├── style.css                         # Studio Obsidian & Acoustic Ivory responsive UI (all 4 instruments)
├── server.py                         # Pure-Python 3 ThreadingTCPServer(q=128) HTTP, 64 KB Range 206 & 18 GET + 17 POST API
├── README.md                         # Concise high-level project hub
├── ATTRIBUTIONS.md                   # Complete 2026 PD tracks, MIT SF3 & Apache-2.0/MIT open-license attributions
│
├── docs/                             # Nested 3-tier documentation tree (docs/README.md)
│   ├── README.md                     # Master documentation router
│   ├── pedagogy/roadmap/README.md   # Researched 9-level Piano/Ukulele/Guitar pedagogy & Coming Soon roadmap
│   ├── architecture/                 # SPA overview, audio/backing, UI/practice, API/ingestion & vocal/ blueprint
│   ├── instruments/                  # Piano, Ukulele, Guitar & Vocal specs, conventions, arrangers & tuners
│   ├── pedagogy/                     # Per-instrument syllabi, fingering research & Vocal L1–L9 blueprints
│   ├── dsp/                          # Per-instrument acoustic physics, 6/7-stage DSP, calibration & benchmarks
│   └── android/                      # Native Android Kotlin architecture, 6-surface parity & QA guide
│
├── agent-skills/learn-music/         # Byte-identical mirror of ~/.gemini/config/skills/learn-music/
│   ├── SKILL.md                      # Concise Tier 1 agent routing hub
│   ├── references/                   # Nested domain playbooks & topic reference sheets
│   └── scripts/verify_piano_app.sh   # Permanent 6-stage automated verification & Browser ↔ Android parity suite
│
├── assets/soundfonts/                # 8.87 MiB strict-MIT stereo studio_band.sf3 (18 presets) + manifest.json
├── audio_backing/                    # 50 bundled 44.1 kHz AAC-LC .m4a real-song stems (l1_l2/ 34 stems 11.43 MiB + l3_l4/ 16 stems 4.85 MiB) + demos/ archive
├── audio_packs/                      # (.gitignore'd) Local BYO / M5-factory song packs (/api/backing/packs)
├── audio_dataset/                    # Isolated 4-instrument WAV datasets (samples/, ukulele/, guitar/, vocal/)
├── feedback_data/                    # Archived round snapshots (never bundled in Android APK)
├── learning_feedback/                # Schema README; live feedback_log.json & *.tmp strictly .gitignore'd
├── session_recordings/               # (.gitignore'd) Auto-captured last-completed-session WAV + telemetry
├── songs_data/ & samples/            # Persisted Song JSON library + .mid / .musicxml import fixtures
├── tools/import_byo_song.py          # Pure-stdlib $0 local BYO song pack CLI (integrates with ~/music-factory/)
├── scripts/                          # 4 pure-Python calibrators, analyze_session.py & macos/{launch,build_app}.sh
├── js/                               # 77 Vanilla ES Modules (.js) + SignalsmithStretch.mjs = 78 ES Modules
│   ├── app.js                        # 4-instrument PianoApp SPA router, Pause-on-Open Studio Settings, Interactive Fretboard Lab, #tempoAssistToast & #timingDriftToast orchestrator
│   ├── audio/                        # Backing, AcousticGuideSampler, SF3, StemTrackPlayer, 4 detectors, 4 synths, Sync, TimingDriftMonitor, Recorder, MIDI
│   ├── curriculum/                   # index, chord_theory, real_songs_l1_l2, real_songs_l3, levels_1_to_4, levels_5_to_9, demo_songs
│   ├── vendor/                       # Zero-CDN Apache-2.0 SpessaSynth + MIT SignalsmithStretch.mjs + LICENSES.md
│   ├── ukulele/                      # chords, arranger, curriculum, renderer, fretboard, tuner_dsp, tuner
│   ├── guitar/                       # chords, arranger, curriculum, renderer, fretboard, tuner_dsp, tuner
│   ├── vocal/                        # swaras, arranger, curriculum, songs, renderer, swara_board
│   ├── engine/                       # fingering, evaluator, game, tempo_assist_monitor, renderer, keyboard
│   ├── gamification/                 # progress.js (4-way isolated) & feedback.js (round/clearedAt anti-resurrection)
│   ├── parser/                       # midi.js, musicxml.js, sheet.js (Gemini Vision OMR & QuickComposer)
│   ├── songs/                        # library.js & storage.js
│   └── trainer/                      # 4 instrument calibration curricula, recorder.js, storage.js, trainer.js
└── android/                          # Native Kotlin/Gradle Android app (API 26–35, 8 Kotlin modules, 8 JUnit suites)
```

---

[↑ Architecture Hub](./README.md) · [Headphone Backing & Audio Sync →](./audio-and-backing.md)
