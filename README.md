# 🎹🎸🎤 Music Learner — Piano, Ukulele, Acoustic Guitar & Hindustani Classical Vocal Conservatory (Browser & Android)

A zero-dependency, real-time interactive **Piano, Ukulele, Steel-String Acoustic Guitar & Hindustani Classical Vocal** conservatory and play-along web + native Android application (**Music Learner** interim brand) — supporting:
- **5-Octave 61-Key Piano (`C2–C7`, MIDI `36..96`)**
- **Standard High-G Re-Entrant Ukulele (`G4–C4–E4–A4`, frets `0..12`, MIDI `60..81`, Low-G `G3` DSP extensible)**
- **6-String Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`, frets `0..12`, MIDI `40..76`, Drop-D / DADGAD / Open G / Open D `MIDI 38..79` DSP & Tuner extensible)**
- **Hindustani Classical Vocal (Movable Tonic `Sa`: Male `C#3` Kali 1 / Female `G#3` Kali 4 / Auto, 12-Swara 5-Limit Just Intonation & `12-TET`, 22 Shrutis, 10 Bhatkhande Thaats, 7 Taals, 3-Saptak `ṃ/P̣..Ṗ` compass)**

Featuring seamless global **`Piano | Ukulele | Guitar | Vocal`** switching, **stereo headphone backing accompaniment & soothing stereo Play-Along** (procedural grooves + 4-string Jawari Tanpura & Sa-tuned Tabla AND **famous 2026 Public Domain real-song backing stems** powered by a live stereo MIT `MuseScore_General.sf3` studio band + `AcousticGuideSampler` stereo wood-room guide + pitch-preserving multi-stem `.m4a` vocal/band tracks with `clipEndSec`/`audioOffsetSec` section slicing + acoustic/Whisper-aligned 60 FPS constant-speed karaoke sweep lyrics), **Researched Levels 1–2 Pedagogical Real-Song Curricula (`19` famous Public Domain classics across `24` lessons · `74` musical-form parts · `5,611` notes · `34` `.m4a` stems `11.43 MiB` · `75%` Lyrical / `25%` Instrumental · `0%` bleed · `0.000 ms` sync · `<= 1` new chord per lesson · `3 Solo / 4 Chords / 1 Combined` split · `0` Combined in L1 · `0` repetitive identical parts · 100% white-key Piano · 100% Open-Strings Ukulele L1.1 + streamlined 2-part Ukulele L1.2 · Frets `0–3` & `0` fretted solo string skips on Ukulele/Guitar) + Interactive Levels 3–9 "Coming Soon" Pedagogy Roadmap** (`docs/PEDAGOGY_9_LEVEL_ROADMAP.md`, `js/curriculum/chord_theory.js`) paired with **Hindustani Classical Vocal's complete 9-Level Curriculum (`36` lessons · `108` parts · `3,513` notes — `60` active lessons · `182` active parts · `9,124` active notes across all 4 instruments, `curriculumVersion: 3` auto-reset preserving Vocal `v1` untouched)**, **Interactive "New Chord Unlocked" Modal (`#chordUnlockModal`)** across Piano, Ukulele & Guitar with chord theory & mute-safe audio preview, **per-chord distinct color-coded continuous Down & Up chord strum bricks (`CHORD_COLOR_PALETTE`, `27` curated conservatory hues, zero strum+pluck beat overlaps, auto-clamped cleanly before the next note), interactive paused Chord How-To Popover (with chord color swatch) & distinct plucked arpeggio tabs, enlarged frosted-obsidian sentence-case timing pills (`Perfect`, `Good`, `Early`, `Late`) across all 4 canvases**, **Optional Per-Session Rating & Feedback** (`1–5` star ratings, quick tags, written notes, JSON export, `feedback_data/` round archive & Browser↔Android `round`/`clearedAt` anti-resurrection parity on both Results and anytime Studio modal), **Universal Song Play-Alongs (`8` built-in/server Piano songs auto-arranged for Ukulele, Acoustic Guitar & Vocal Sargam + `8` dedicated Hindustani Raga Bandishes & Taranas + MIDI/MusicXML/Gemini OMR/QuickComposer imports)**, **4-Way Isolated Gamified Mastery Progression**, **Interactive Precision Ukulele (2+2) & Acoustic Guitar (3+3) Tuners**, and **Calibrated Acoustic DSP + Data Trainers** (`28`-step Piano · `31`-step Ukulele [`88.60% -> 96.73%` 25-session real-WAV replay accuracy] · `36`-step / Quick-16 Acoustic Guitar · `18`-step / Quick-8 Vocal Voice & Tonic Calibration).

---

## 📑 Table of Contents
1. [System Overview & 4-Instrument Architecture](#1-system-overview--4-instrument-architecture)
2. [Minimal Conservatory Home, `Piano | Ukulele | Guitar | Vocal` Switch & Isolated Gamification](#2-minimal-conservatory-home-piano--ukulele--guitar--vocal-switch--isolated-gamification)
3. [Quadruple Structured Curricula (Levels 1–9 Piano, Ukulele, Acoustic Guitar & Hindustani Vocal)](#3-quadruple-structured-curricula-levels-19-piano-ukulele-acoustic-guitar--hindustani-vocal)
4. [Ukulele 4-String Tab Canvas, Fretboard, Tuner & `UkuleleArranger`](#4-ukulele-4-string-tab-canvas-fretboard-tuner--ukulelearranger)
5. [Steel-String Acoustic Guitar 6-String Tab Canvas, 78-Cell Fretboard, 3+3 Tuner & `GuitarArranger`](#5-steel-string-acoustic-guitar-6-string-tab-canvas-78-cell-fretboard-33-tuner--guitararranger)
6. [Hindustani Vocal Pitch-Lane Canvas, 25-Pad Swara Board & `VocalArranger`](#6-hindustani-vocal-pitch-lane-canvas-25-pad-swara-board--vocalarranger)
7. [Stereo Headphone Backing Band (incl. Tanpura & Tabla) vs. Play-Along Guide Toggle](#7-stereo-headphone-backing-band-incl-tanpura--tabla-vs-play-along-guide-toggle)
8. [Pitch Mapping & Coordinate Conventions (Piano, Ukulele, Guitar & Vocal)](#8-pitch-mapping--coordinate-conventions-piano-ukulele-guitar--vocal)
9. [Calibrated Acoustic Audio DSP & Quantitative Benchmarks (Piano · Ukulele · Guitar · Vocal)](#9-calibrated-acoustic-audio-dsp--quantitative-benchmarks-piano--ukulele--guitar--vocal)
10. [Acoustic Data Trainers & Live Recalibration (28 Piano · 31 Ukulele · 36 Guitar · 18 Vocal)](#10-acoustic-data-trainers--live-recalibration-28-piano--31-ukulele--36-guitar--18-vocal)
11. [Practice Modes, Scoring, Finger/Swara Colors & Session Recording](#11-practice-modes-scoring-fingerswara-colors--session-recording)
12. [Score Ingestion & OMR Pipeline](#12-score-ingestion--omr-pipeline)
13. [Project Structure & HTTP API Reference](#13-project-structure--http-api-reference)
14. [Android App Architecture, Bidirectional Parity & APK Packaging (`android/`)](#14-android-app-architecture-bidirectional-parity--apk-packaging-android)
15. [Running, Calibrating & Operating the App](#15-running-calibrating--operating-the-app)
16. [Antigravity Global Skill, Verification & Roadmap](#16-antigravity-global-skill-verification--roadmap)

---

## 1. System Overview & 4-Instrument Architecture

The application runs as a zero-dependency **74-module vanilla ES-module Single Page Application (SPA)** (`74` `.js` modules under `js/**` incl. `js/curriculum/chord_theory.js`, `js/curriculum/real_songs_l1_l2.js`, `js/gamification/feedback.js`, `js/audio/acoustic_guide_sampler.js`, `js/audio/sampled_band_engine.js`, `js/audio/stem_track_player.js` + `SignalsmithStretch.mjs` [`75` ES modules total, incl. `6` zero-CDN vendored audio-engine files under `js/vendor/`], **`76`** scanned web files, and **`260/260`** matched DOM IDs) backed by a multi-threaded pure-stdlib Python 3 HTTP/API server (`server.py`, `ThreadingTCPServer`, `request_queue_size = 128`, `daemon_threads = True`, **`18 GET + 17 POST`** `/api/*` routes) on desktop and an embedded Kotlin loopback server (`LocalAppServer.kt`) inside the native Android APK. It combines **HTML5 High-DPI 2D Canvas (60 FPS)**, **Web Audio API (`AudioWorklet` + Stereo Headphone Synthesis + Live Stereo MIT `MuseScore_General.sf3` Studio Band & `AcousticGuideSampler` via SpessaSynth + procedural wood-room `ConvolverNode` reverb + Pitch-Preserving Multi-Stem `.m4a` Playback with `clipEndSec` section slicing via `SignalsmithStretch` WASM + Acoustic Loopback Latency Calibration + Softened Acoustic Piano [with mute-safe `playChord` / `ignoreMute` audition], Nylon Ukulele, Steel-String Dreadnought Guitar & Harmonium/Vocal-Formant Synthesizers)**, **MediaStream API**, and **Web MIDI API**.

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

## 2. Minimal Conservatory Home, `Piano | Ukulele | Guitar | Vocal` Switch & Isolated Gamification

### 2.1 Global 4-Way Instrument Switch & Collision-Free 4-View Layout (`index.html`, `style.css`, `js/app.js`)
A dedicated `50px` global `.app-header` (`38px` 1-row short landscape phones) holds strictly the brand (`#btnBrandHome` showing **Music Learner** with dynamic `61-Key` / `G-C-E-A` / `E-A-D-G-B-e` / `Sa · C#3` badge), primary view pills (`Home | Learn | Songs | Studio`), the sleek obsidian/champagne **4-way `Piano | Ukulele | Guitar | Vocal` segmented switcher (`#instrumentSwitcher`: `#btnInstrumentPiano`, `#btnInstrumentUkulele`, `#btnInstrumentGuitar`, `#btnInstrumentVocal`)** persisted in `localStorage` (`"music_learner_active_instrument"`), and the live gamification pill (`#headerGamificationPill`). Studio-specific controls live strictly inside the single-row `#viewStudio > .studio-toolbar` and the 2-row `footer.control-dock` (**`262/262`** matched DOM IDs):
1. **Minimal Home Page (`#viewHome`)**: Above-the-fold `margin: auto` flex centering with instrument-aware eyebrow (`61-Key Personal Conservatory · C2–C7`, `High-G Ukulele Conservatory · G4–C4–E4–A4`, `Acoustic Guitar Conservatory · E2–A2–D3–G3–B3–E4`, or `Hindustani Classical Vocal Conservatory · Swara, Raga & Taal`), Rank/XP/Streak/Curriculum/Stars mastery strip, 1-click **`Continue Lesson →`**, **Learn** & **Songs** hero cards, quick utilities (*Open Free Studio*, *Import Sheet / MIDI / MusicXML*, dynamic ***Ukulele Tuner · G·C·E·A*** / ***Guitar Tuner · E·A·D·G·B·E*** `#btnHomeOpenTuner` with `#homeTunerLabel`, *Instrument Acoustic Data Trainer*), and milestone chips.
2. **Learn View (`#viewLearn`)**: Clean zero-overflow `repeat(9, minmax(0, 1fr))` Level `1` → Level `9` rail (`#levelTabsRail`), level banner, quick ***Tuner*** button (`#btnLearnOpenTuner` for Ukulele & Guitar), and expandable lesson cards dynamically bound to `PIANO_CURRICULUM` (`2` active levels / `25` parts + `7` Coming Soon roadmap levels), `UKULELE_CURRICULUM` (`2` active levels / `24` parts + `7` Coming Soon roadmap levels), `GUITAR_CURRICULUM` (`2` active levels / `25` parts + `7` Coming Soon roadmap levels), or `VOCAL_CURRICULUM` (all `9` active levels / `108` parts). For Piano, Ukulele & Guitar **Levels 1 & 2**, lesson cards display `Solo` / `Chords` / `Combined` badges, Spiral Repertoire badges (`★ Tier 1 of 3 · Returns Lv 5 & 8`), clickable **`New Chord: <symbol>`** buttons launching `#chordUnlockModal`, Lyrical/Instrumental & language tags, `0% Bleed`, saved star-rating pills (`.lesson-rating-pill`), and dynamic 2-part (non-repetitive Ukulele L1.2), 3-part (`First Half` / `Second Half` / `Full Song`), or 4-part (L2.4 capstones) rows. Clicking any **Levels 3–9** tab renders a Studio Obsidian **Coming Soon Roadmap Card** (`.coming-soon-roadmap-card`) with `focusTags`, clickable `plannedChords` pills (previewing diagrams & audio!), `plannedTechniques`, `plannedSongs` (including Spiral Tier badges), and quick links to *Practice Levels 1–2* or *Share Song Feedback*.
3. **Songs View (`#viewSongs`)**: Unified deduplicated grid with *All* / *Completed* / *In Progress* filters, search, manual checkmarks, and 1-click **`Play Along`**:
   - **Piano, Ukulele & Acoustic Guitar**: All **8** built-in & server songs plus custom imports (auto-arranged into 4-string tab + chords via `UkuleleArranger` in Ukulele mode, or 6-string tab + muted-bass chords via `GuitarArranger` in Guitar mode).
   - **Vocal**: All **8** native Hindustani Vocal pieces (`VOCAL_SONGS`: Raga Bandishes, Sargam Geet & Drut Tarana) PLUS all **8** library & imported songs auto-arranged into movable-`Sa` Sargam melodies via `VocalArranger`.
4. **Studio View (`#viewStudio`)**:
   - **Contextual `.studio-toolbar`**: Mutually exclusive `#studioCurriculumBar` (`← Learn` · context · inline **`#studioDemoPartSwitcher`** supporting 2-, 3-, and 4-part musical-form lessons [`.is-four-parts`] on all `24` L1–L2 real-song lessons · clickable **`#btnStudioChordGuide`** [`Chord: <sym>`] when the active lesson unlocks a chord · `Next Part →` · `Free Mode`) vs `#studioSongSelectWrap` + `#btnOpenImport`, subtle **`#studioStrumPatternPill`** (active Ukulele/Guitar strumming pattern or `Arpeggio · Plucked Strings` indicator kept cleanly single-row on desktop), Vocal-only **`#vocalControlWrap`** (`#btnVoiceMale`, `#btnVoiceFemale`, `#vocalSaSelect`, `#btnVocalTuningToggle`), Ukulele-only **`#btnOpenUkuleleTuner`**, Guitar-only **`#btnOpenGuitarTuner`** (with `#studioGuitarTunerBadge`, plus clickable `#tunerDisplay` & `Shift+T` shortcut), connected hardware **`#studioMidiBadge`** (`#studioMidiDeviceName`, hidden until a MIDI device connects), `#btnOpenTrainer`, `.mic-control-bar` (live chromatic/chord/swara tuner + noise gate), and `#studioRightHints` (clickable **`#fingerLegendPill`** button with `0` Open in Acoustic Pearl Ivory on Ukulele/Guitar and `T` Thumb in Calm Sage on Piano, opening the viewport-clamped **`#fingerLegendPopover`** explaining each finger number & color plus distinct per-chord strum brick colors with `Enter`/`Space`/`Esc`/click-outside/Android `handleNativeBack()` dismissal ↔ `#vocalLegendPill` in Vocal).
   - **Instrument Stage, Synced Karaoke Sweep Lyrics, Speaker-Safe Guardrail, "New Chord Unlocked" Modal, Paused Chord How-To Popover, Optional Session Feedback & Bottom Dock**: Reuses **`#stageCanvas`** for **`PianoStageRenderer`**, `UkuleleTabRenderer`, `GuitarTabRenderer`, or `VocalPitchRenderer` inside a flex-column `.main-stage`. Lyrical L1–L2 lessons render **`#studioLyricsBar`** (EN / FR+EN / ES+EN / HAW+EN lines driven by `GameEngine.getActiveLyricState()` + `game.onLyricChange` with 60 FPS constant-speed `--lyric-progress` linear-gradient `background-clip: text` karaoke roll-over [`.studio-lyrics-bar.is-karaoke-sweep .studio-lyrics-current`], static `♪` via `.studio-lyrics-primary::before`, Wait Mode freeze, graceful `0.45 s`/`0.60 s` `.is-line-complete` hold, and `0` DOM rebuilds during active singing) and **`#studioSpeakerSafePill`** + **`#btnStudioVocalToggle`** (auto-muting the vocal stem when acoustic mic input runs over open speakers to prevent bleed, with manual `ON/OFF` override) inside a slim non-overlapping `.stage-bottom-bar` flex row below `#stageCanvas` so strings and canvas HUD readouts are never covered on phones or tablets, while Instrumental lessons cleanly hide both (`0 px` tall). Starting a lesson that introduces a new chord automatically opens the **"New Chord Unlocked" Modal (`#chordUnlockModal`)** once per `(instrument, chordSymbol)` (persisted in `localStorage["music_learner_seen_chords_v1"]`, re-openable anytime from Learn or `#btnStudioChordGuide`) with a 2-octave ivory/obsidian Piano keyboard SVG (`_renderPianoChordSvg`) or Ukulele/Guitar vertical fretboard SVG, numbered finger steps, anchor tips, chord theory (`CHORD_THEORY_CATALOG` in `js/curriculum/chord_theory.js`), and mute-safe `Hear Chord` audition (`pianoSynth.playChord(..., { ignoreMute: true })` / `game.auditionChordStrum`); dismissed via Close, Continue, backdrop, `Esc`, `handleAppPause()`, or Android `handleNativeBack()`. Pressing Play during cold stem decode/stretch startup drives a calm non-blocking `.btn-play.is-loading` indicator via `game.onLoadingStateChange` (cancel-safe on Pause/load/switch). When paused in Ukulele or Guitar mode, hovering or clicking/tapping any continuous chord strum brick opens **`#chordHelpPopover`** (with a matching `.chord-help-color-dot` chord swatch beside `#chordHelpSymbol`, vertical SVG chord diagram, 5-finger dots, barre bar, muted/open markers, active-string sweep arrow, plain-English finger steps, mute-safe `Hear Strum` audition, and live bottom-fretboard preview; closes on Play/`Esc`/Android Back). Toggles `.keyboard-section` (`142px` desktop / `104px` short landscape) cleanly between `#pianoKeyboard` (`61` keys), `#ukuleleFretboard` (`4×12` neck with scrollable mobile host & `pan-x` touch), `#guitarFretboard` (`6×12` / `78`-cell neck with scrollable mobile host & `pan-x` touch), and `#vocalSwaraBoard` (`25`-pad Harmonium/Swara board with scrollable mobile pads & `pan-x` touch). `footer.control-dock` keeps `.dock-scrubber-row` above `.dock-main-row` (with subtle mobile horizontal scroll cues, compact `#btnOpenAudioSync`, and anytime **`#btnOpenFeedback`** launching **`#sessionFeedbackModal`**), relabeling `#btnHandLeft`/`#btnHandRight` dynamically (`Left`/`Right` ↔ `Chords`/`Melody` ↔ `Tanpura`/`Tabla`).

### 2.2 Isolated 4-Way Multi-Instrument Gamification & Optional Per-Session Feedback (`js/gamification/{progress,feedback}.js`)
Piano, Ukulele, Acoustic Guitar, and Vocal maintain completely isolated `ProgressManager` stores so active Level mastery, Song stars, Ranks, Achievements, and `Continue Lesson` pointers never collide:
- **Piano Store**: `localStorage["music_learner_piano_progress_v1"]` (`CURRENT_CURRICULUM_VERSION = 3`, `totalLevels === 2` active L1–L2 skipping `comingSoon` L3–L9) · `PIANIST_RANKS` (*Initiate → Concert Master*) · `ACHIEVEMENT_DEFINITIONS`.
- **Ukulele Store**: `localStorage["music_learner_ukulele_progress_v1"]` (`UKULELE_STORAGE_KEY`, `CURRENT_CURRICULUM_VERSION = 3`, `totalLevels === 2` active L1–L2) · `UKULELE_RANKS` (*Open-String Novice → Conservatory Ukulelist*) · `UKULELE_ACHIEVEMENT_DEFINITIONS`.
- **Acoustic Guitar Store**: `localStorage["music_learner_guitar_progress_v1"]` (`GUITAR_STORAGE_KEY`, `CURRENT_CURRICULUM_VERSION = 3`, `totalLevels === 2` active L1–L2) · `GUITAR_RANKS` (*Open-String Novice `0` → Campfire Strummer `500` → Folk Balladeer `1,500` → Fingerstyle Artisan `3,200` → Fretboard Virtuoso `5,800` → Acoustic Conservatory Master `9,500`*) · `GUITAR_ACHIEVEMENT_DEFINITIONS` (*First Six-String Resonance, Muted-Bass Discipline, Campfire Groove, Travis Picker (95%+), Barre Breaker, Pentatonic Explorer, Full-Neck Voyager, Guitar Conservatory Graduate*).
- **Vocal Store**: `localStorage["music_learner_vocal_progress_v1"]` (`VOCAL_STORAGE_KEY`, `VOCAL_CURRICULUM_VERSION = 1` — **never reset!**, all `9` levels active) · `VOCAL_RANKS` (*Shishya → Sangeet Acharya*) · `VOCAL_ACHIEVEMENT_DEFINITIONS`.
- **Curriculum Version 3 Auto-Reset & Coming Soon Skipping**: Upgrading to the researched L1–L2 Musical-Form & Levels 3–9 Coming Soon syllabus automatically resets legacy `curriculumVersion < 3` curriculum mastery (`parts`, `lessons`, `levels`, bonuses, `lastPartId`, curriculum XP) for Piano, Ukulele, and Guitar while preserving all `songs` mastery, song XP, and daily `streak`; `_indexCurriculum()` skips `comingSoon: true` or empty levels so completing L1–L2 reaches `100%` (`2/2` levels), while Hindustani Vocal remains `version 1` (`9/9` active levels) and is 100% untouched.
- **Shared Mechanics**: Star thresholds (`>=92%` = `3 ★`, `>=75%` = `2 ★`, `>=50%` or Wait completion = `1 ★`), cascading Part → Lesson (`+40 XP`) → Level (`+120 XP`) completion, manual completion toggles, UTC daily streaks, and `#completionModal` triggered by `GameEngine.onSongComplete`.
- **Optional Per-Session Rating & Feedback (`js/gamification/feedback.js`, `learning_feedback/README.md`)**:
  - **Surface A — Session Complete (`#resultsFeedbackCard` inside `#completionModal`)**: Optional compact rating card with 5 interactive Champagne `#D9B86C` star buttons (pointer + keyboard accessible), 7 quick tags (*Great song, Sync off, Too easy, Too hard, Too synthetic, Love lyrics, Play-Along tone*), optional written note (`<= 4000` chars), and `#btnSaveResultsFeedback` (sage `#5EB88A` `"Saved ✓"`, upsert-by-`id`).
  - **Surface B — Anytime Mid-Session Modal (`#btnOpenFeedback` in `footer.control-dock` → `#sessionFeedbackModal`)**: Opens pre-filled with the active instrument/level/lesson/part/metrics, lets the user submit or update ratings/tags/comments anytime, displays **Recent Feedback**, and exposes a 1-click **Export JSON** link (`/api/feedback/export`); dismissed via `Esc`, backdrop click, or Android `handleNativeBack()`.
  - **Persistence, Feedback Archive (`feedback_data/`) & `round`/`clearedAt` Anti-Resurrection Parity**: Writes atomically via `POST /api/feedback` to gitignored `learning_feedback/feedback_log.json` (Desktop `server.py`) / `filesDir/learning_feedback/feedback_log.json` (Android `AppDataStore.kt`) with `localStorage["music_learner_session_feedback_v1"]` fallback and `GET /api/feedback` filtering + summary stats. Completed review rounds are archived in **`feedback_data/`** (starting with `feedback_data/round_1_ukulele_l1_l2_2026-12-09.json`, `20` Round 1 entries, `4.79★` avg; strictly excluded from Android `syncWebAssets` APK bundling). Both `server.py` and Android `AppDataStore.kt` preserve and emit monotonic `round` + `clearedAt` metadata across `GET /api/feedback`, `GET /api/feedback/export`, and `POST /api/feedback`; on unfiltered `loadFeedback()`, `SessionFeedbackManager` compares server `(round, clearedAt)` against its local cache and purges any stale earlier-round or pre-`clearedAt` entries (including offline `pendingSync: true` drafts!) while keeping genuinely post-clear entries — guaranteeing cleared feedback rounds never resurrect on reload!

---

## 3. Quadruple Structured Curricula (Researched L1–L2 + Coming Soon L3–L9 Roadmap & Vocal L1–L9)

Across **Piano, Ukulele, and Acoustic Guitar**, **Levels 1 & 2 (`24` lessons · `74` musical-form parts · `5,611` verified notes)** follow the researched 9-level conservatory pedagogy documented in [`docs/PEDAGOGY_9_LEVEL_ROADMAP.md`](./docs/PEDAGOGY_9_LEVEL_ROADMAP.md) (`3 Solo / 4 Chords / 1 Combined` song-type split per instrument, `0` Combined in Level 1, `<= 1` new chord per lesson, `0` new chords on Solo & L2.4 capstones, `0` identical repetitive parts across all lessons, Musical Form progression `2–3` parts on L1.1–L2.3 and 4-part capstone form on L2.4, Spiral Repertoire returning at Levels 5/8/9, 100% white-key Piano, 100% Open-Strings Ukulele L1.1 + streamlined 2-part Ukulele L1.2, and frets `0–3` / `0` fretted solo string skips on Ukulele & Guitar), while **Levels 3–9** are structured interactive **"Coming Soon" roadmap stubs** (`comingSoon: true, lessons: []` from `js/curriculum/chord_theory.js`) until tuned via learner feedback. **Hindustani Classical Vocal** keeps all **9 active levels (`36` lessons · `108` parts · `3,513` notes)** 100% intact (**`60` active lessons · `182` active parts · `9,124` active notes across all 4 instruments**).

### 3.1 Piano Curriculum (`js/curriculum/{index,real_songs_l1_l2,chord_theory,levels_1_to_4,levels_5_to_9}.js` — `2` Active Levels `1,260` Notes + `7` Coming Soon Roadmap Levels)

| Level | Status & Title | New Chords & Register | Lessons / Planned Milestones (`docs/PEDAGOGY_9_LEVEL_ROADMAP.md`) |
| :---: | :--- | :--- | :--- |
| **1** | **Active · First Melodies & C–G Foundations** | `C`, `G` · 100% White Keys | `L1.1` *Mary Had a Little Lamb* (Solo) · `L1.2` *Row, Row, Row Your Boat* (Chords `+C`) · `L1.3` *Twinkle, Twinkle, Little Star* (Solo) · `L1.4` *Frère Jacques* (Chords `+G`) |
| **2** | **Active · Primary White-Key Chords & First Two-Hand Capstone** | `F`, `Am` · 100% White Keys | `L2.1` *La Bamba* (Chords `+F`) · `L2.2` *Ode to Joy* (Solo · ★ Tier 1/3) · `L2.3` *Michael, Row the Boat Ashore* (Chords `+Am`) · `L2.4` *Auld Lang Syne* (4-Part Combined Capstone) |
| **3–9** | **Coming Soon · Planned 9-Level Roadmap** | `Dm, G7, Em, D, A7, E7, Bb, Cmaj7..13th` | `7` structured roadmap tabs (`LEVELS_3_TO_9_ROADMAP.piano`: `14` Solo / `15` Chords / `7` Combined total across L1–L9, incl. *Ode to Joy* Tiers 2 & 3 at L5 & L8) |

### 3.2 Ukulele Curriculum (`js/ukulele/curriculum.js`, `js/curriculum/{real_songs_l1_l2,chord_theory}.js` — `2` Active Levels `24` Parts · `1,934` Notes, `400` Strum Bricks + `7` Coming Soon Roadmap Levels)

| Level | Status & Title | New Chords & Fret Span | Lessons / Planned Milestones (`docs/PEDAGOGY_9_LEVEL_ROADMAP.md`) |
| :---: | :--- | :--- | :--- |
| **1** | **Active · Open Strings & 1-Finger Chords (`C`, `Am`)** | `C`, `Am` · `L1.1` Fret `0` Open Only; Frets `0–3` (`0` fretted skips) | `L1.1` ***Rain, Rain, Go Away*** (Solo, 100% Open Strings `G–C–E–A` · 3 Parts) · `L1.2` *Row, Row, Row Your Boat* (Chords `+C` · 2 Non-Repetitive Parts: Whole-Note → Half-Note Full Song) · `L1.3` *Sakura Sakura* (Solo) · `L1.4` *Wade in the Water* (Chords `+Am`: Whole-Note → Half-Note → Full Song) |
| **2** | **Active · Primary Triad Progression (`F`, `G7`) & First Capstone** | `F`, `G7` · Frets `0–3` (`0` skips) | `L2.1` *Michael, Row the Boat Ashore* (Chords `+F`) · `L2.2` *Ode to Joy* (Solo · `E-3` pinned · ★ Tier 1/3) · `L2.3` *Aloha ʻOe* (Chords `+G7` · ★ Tier 1/2) · `L2.4` *Oh! Susanna* (4-Part Combined Capstone) |
| **3–9** | **Coming Soon · Planned 9-Level Roadmap** | `G, Dm, Em, D, A7, Bb, Bm, 7ths..Campanella` | `7` structured roadmap tabs (`LEVELS_3_TO_9_ROADMAP.ukulele`: Island Strum, partial barres, rolling arpeggios, *Ode to Joy* L5/L8 & *Aloha ʻOe* L8) |

### 3.3 Steel-String Acoustic Guitar Curriculum (`js/guitar/curriculum.js`, `js/curriculum/{real_songs_l1_l2,chord_theory}.js` — `2` Active Levels `2,417` Notes, `371` Strum Bricks + `7` Coming Soon Roadmap Levels)

| Level | Status & Title | New Chords & Fret Span | Lessons / Planned Milestones (`docs/PEDAGOGY_9_LEVEL_ROADMAP.md`) |
| :---: | :--- | :--- | :--- |
| **1** | **Active · Open Melodies & First Cowboy Chords (`Em`, `D`)** | `Em`, `D` · Frets `0–3` (`0` skips) | `L1.1` *Mary Had a Little Lamb* (Solo) · `L1.2` *Wade in the Water* (Chords `+Em`) · `L1.3` *Brahms' Lullaby* (Solo) · `L1.4` *Drunken Sailor* (Chords `+D`) |
| **2** | **Active · Campfire Trio (`G`, `C`), 3/4 Waltz & First Capstone** | `G`, `C` · Frets `0–3` (`0` skips) | `L2.1` *Down in the Valley* (Chords `+G`, 3/4) · `L2.2` *Ode to Joy* (Solo · ★ Tier 1/3) · `L2.3` *Amazing Grace* (Chords `+C`, 3/4 · ★ Tier 1/3) · `L2.4` *When the Saints Go Marching In* (4-Part Combined Capstone) |
| **3–9** | **Coming Soon · Planned 9-Level Roadmap** | `Am, E, A, Dm, A7, D7, F/Bm Barres..Bossa` | `7` structured roadmap tabs (`LEVELS_3_TO_9_ROADMAP.guitar`: Campfire strum, Boom-Chuck, Travis picking, full `F`/`Bm` barres, *Ode to Joy* L5/L8 & *Amazing Grace* L5/L9) |

### 3.4 Hindustani Classical Vocal Curriculum (`js/vocal/curriculum.js`, `docs/VOCAL_CURRICULUM.md` — `9` Active Levels · `3,513` Notes, `108` Parts, `voc_*` IDs)
Synthesizes Pandit V. N. Bhatkhande's graded path (*Prarambhik → Praveshika → Madhyama → Visharad*) across all **10 Thaats**, all **7 `tanpura_*` Taal cycles**, and `Pa`/`Ma`/`Ni` Tanpura tunings (`Part 1: Swara & Aroha` · `Part 2: Alankar & Pakad` · `Part 3: Bandish / Geet`):

| Level | Conservatory Title | Primary Ragas & Thaats | Taals & BPM | Range (`swaraOffset`) | Signature Vocal Skills & Ornaments |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **1** | **Swara Sthapana & Bilawal Foundation** | Bilawal (*Bilawal*) | Free Alap, Keherwa (8), Teentaal (16) · `60–76` | `0..+12` (`S..Ṡ`) | Breath support, `Sa–Pa` drone lock, 7 Shuddha swaras, 3- & 4-note Alankars, Sam landing |
| **2** | **Mandra Saptak, Pentatonics & First Tivra** | Bilawal, Bhupali, Durga, **Yaman** (*Kalyan*) | Free, Teentaal (16), Dadra (6) · `66–84` | `-5..+14` (`P̣..Ṙ`) | Mandra Kharaj (`P̣ Ḍ Ṇ`), Audava leaps, 6-beat Dadra, first Vikrit **Tivra `Ma`** (`M`) |
| **3** | **Komal Swaras: Khamaj, Kafi & Bhairav** | Khamaj, Kafi, Bhairav, Bhairavi | Dadra (6), Keherwa (8), Teentaal (16) · `74–90` | `-5..+14` (`P̣..Ṙ`) | Dual Nishad (`N`/`n`), all 4 Komal swaras (`r, g, d, n`), augmented-2nd Bhairav cadences |
| **4** | **Asymmetric Taals & Vakra Ragas** | Bhimpalasi, Desh, Asavari, Kedar | **Jhaptaal (10)**, **Rupak (7)**, Teentaal · `80–88` | `-5..+15` (`P̣..ġ`) | `2+3+2+3` Jhaptaal, Khali-start `3+2+2` Rupak, Audava-Sampurna & Dual-`m/M` Vakra |
| **5** | **Ektaal, Ma-Tanpura & Dugun Agility** | Bihag, Bageshri, Malkauns, Yaman/Bhupali | **Ektaal (12)**, Teentaal · `76–96` | `-7..+16` (`ṃ..Ġ`) | 12-beat Ektaal, **Ma-tuned Tanpura**, **Kan-Swara**, early **Meend**, **Dugun (2×)** |
| **6** | **Sandhiprakash Thaats & Murki Ornament** | Hansadhwani, Puriya Dhanashree (*Poorvi*), Marwa (*Marwa*), Todi (*Todi*) | Teentaal, Ektaal, Jhaptaal, Rupak · `74–104` | `-5..+17` (`P̣..ṁ`) | **Murki** turns, **Ni-Tanpura**, all **10 Thaats** complete, twilight `r/M/d` intonation |
| **7** | **Darbari Andolan, Gamak & Taar Command** | Darbari Kanada, Yaman/Bhupali Taar, Malkauns, Miyan Malhar | Ektaal (12), Teentaal (16) · `66–96` | **`-7..+19` (`ṃ..Ṗ`)** | Deep **Andolan** on `g`/`d`, full **Taar Saptak (`Ṗ`)**, **Gamak** drive, Malhar slides |
| **8** | **Virtuoso Taans, Tihais & Drut Tarana** | Yaman, Hansadhwani, Mishra Bhairavi | Teentaal (16), Dadra (6) · `92–128` | `-5..+19` (`P̣..Ṗ`) | **Sapat, Vakra & Chhoot Taans**, mathematical **Sam Tihais**, **Drut Tarana**, **Khatka** |
| **9** | **Concert Khayal & Ragamala Capstones** | Multani, Rageshri, Yaman Full Khayal, **Ragamala Suite** | Free, Ektaal, Jhaptaal, Teentaal · `68–132` | `-7..+19` (`ṃ..Ṗ`) | Full **Alap → Sthayi → Antara → Taan → Tihai**, Pa-less Rageshri, 4-raga modulation |

### 3.5 Levels 1 & 2 Pedagogical Real-Song Suite (`js/curriculum/{real_songs_l1_l2,chord_theory}.js`, `audio_backing/l1_l2/` — `19` Famous Songs · `24` Lessons · `74` Musical-Form Parts · `5,611` Notes · `34` Stems `11.43 MiB`)
Directly powering **Levels 1 & 2** inside `#viewLearn` for **Piano, Ukulele, and Acoustic Guitar** (keeping **Hindustani Classical Vocal 100% isolated & untouched**), all **19** verified **2026 Public Domain** classics (**`6` Lyrical + `2` Instrumental per instrument = `75%` Lyrical / `25%` Instrumental**) deliver **non-repetitive Musical Form chunking** (`Part 1: First Half` [`audioOffsetSec: 0, clipEndSec`] → `Part 2: Second Half` [`audioOffsetSec > 0`] → `Part 3: Full Song`, streamlined 2-part Whole-Note → Half-Note Full Song on Ukulele L1.2, and 4-part L2.4 capstones), **`0%` target-instrument bleed**, **`0.000 ms` verified Bar-1-Beat-1 sync**, acoustic + `mlx_whisper`-aligned 60 FPS karaoke sweep lyrics (`#studioLyricsBar`) on Lyrical tracks (cleanly hidden with `vocalStemUrl: null` and `bottomLyricsPadding === 0` on Instrumental tracks), and **`34` bundled `44.1 kHz` AAC-LC `.m4a` stems (`11.43 MiB` total** in `audio_backing/l1_l2/`, produced at `$0.00` via MIT `ACE-Step 1.5` + `BS-RoFormer` + `htdemucs_6s` + stereo `MuseScore_General.sf3` and credited in [`ATTRIBUTIONS.md`](./ATTRIBUTIONS.md)):

| Level · Slot | Piano (`1,260` notes · `C→G→F→Am`) | Ukulele (`1,934` notes · `24` parts · `C→Am→F→G7`) | Acoustic Guitar (`2,417` notes · `Em→D→G→C`) | Focus |
| :---: | :--- | :--- | :--- | :--- |
| **L1.1** | *Mary Had a Little Lamb* (Solo, EN) | ***Rain, Rain, Go Away*** (Solo · 100% Open Strings `G–C–E–A`, EN) | *Mary Had a Little Lamb* (Solo, EN) | **Solo** · `0` new chords |
| **L1.2** | *Row, Row, Row Your Boat* (`+C`, EN) | *Row, Row, Row Your Boat* (`+C`, EN · 2 Parts) | *Wade in the Water* (`+Em`, EN) | **Chords** · 1st chord |
| **L1.3** | *Twinkle, Twinkle, Little Star* (Solo, EN) | *Sakura Sakura* (Solo, Inst) | *Brahms' Lullaby* (Solo, Inst) | **Solo** · `0` new chords |
| **L1.4** | *Frère Jacques* (`+G`, FR+EN) | *Wade in the Water* (`+Am`, EN) | *Drunken Sailor* (`+D`, EN) | **Chords** · 2nd chord |
| **L2.1** | *La Bamba* (`+F`, ES+EN) | *Michael, Row the Boat Ashore* (`+F`, EN) | *Down in the Valley* (`+G`, 3/4 EN) | **Chords** · 3rd chord |
| **L2.2** | *Ode to Joy* (Solo, Inst · ★ Tier 1/3) | *Ode to Joy* (Solo `E-3`, Inst · ★ Tier 1/3) | *Ode to Joy* (Solo, Inst · ★ Tier 1/3) | **Solo** · Spiral Tier 1 |
| **L2.3** | *Michael, Row the Boat Ashore* (`+Am`, EN) | *Aloha ʻOe* (`+G7`, HAW+EN · ★ Tier 1/2) | *Amazing Grace* (`+C`, 3/4 EN · ★ Tier 1/3) | **Chords** · 4th chord |
| **L2.4** | *Auld Lang Syne* (4-Part Capstone, Inst) | *Oh! Susanna* (4-Part Capstone, EN) | *When the Saints Go Marching In* (4-Part Capstone, EN) | **Combined** · 4 parts |

*(Legacy `js/curriculum/demo_songs.js` & `audio_backing/demos/` remain intact for backwards-compatible part lookup while the separate top Demo preview banner is retired.)*

---

## 4. Ukulele 4-String Tab Canvas, Fretboard, Tuner & `UkuleleArranger`

- **60 FPS Retina 4-String Tab Renderer (`js/ukulele/renderer.js`)**: Horizontal scrolling fretboard deck (`0=A4` top → `3=G4` bottom, `playheadRatio = 0.26`, `180 px/s`), nut tuning badges + indicator dots, chord-color-tinted measure-exact chord rail, **per-chord distinctly color-coded continuous chord strum bricks** (`playStyle: "strum"`, colored via `getChordColorStyle(chordSymbol)` from `CHORD_COLOR_PALETTE` — e.g. `C` Lagoon Teal, `Am` Velvet Mulberry, `F` Burnt Terracotta, `G7` Slate Sapphire — paired with enhanced Down `∨`/`↓` satin top rim vs Up `∧`/`↑` luminous ivory bottom rim accents, bold left-aligned chord symbol, 4-tier evaluated hit/miss fills `#5EB88A`/`#9FD6B7`/`#D9B86C`/`#C97A7E`, and paused `hitTestStrumBrick()` hover/pin highlight opening `#chordHelpPopover`), **distinct individual plucked tab pills** for `playStyle: "arpeggio"` & `"melody"` (with delicate dashed contour guides, rendered ON TOP of dimmed bricks in Combined Part 3), enlarged frosted-obsidian sentence-case feedback pills (`"Perfect"`, `"Good"`, `"Early"`, `"Late"`, `820 ms`), bouncing 3D guide orb (`computeBallPosition`), Wait halos, muted-lane blur, and compact live mini tuner.
- **Interactive 4×12 Horizontal Neck (`js/ukulele/fretboard.js`)**: `#ukuleleFretboard` inside `.keyboard-section` (`142px`), `52` multi-touch `PointerEvent` cells, 12-TET spacing, pearl inlays (`3,5,7,10,12`), chord-color-tinted active `.uku-chord-badge.has-chord` badge, unison-chord target dots (kept in canonical finger colors, including live preview when inspecting a brick in `#chordHelpPopover`), and open-string nut dots (suppressed when `detectedFret > 0`).
- **Interactive Precision Ukulele Tuner (`js/ukulele/tuner_dsp.js`, `js/ukulele/tuner.js`)**: Launchable in 1 click from Home (`#btnHomeOpenTuner`), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenUkuleleTuner` or clicking `#tunerDisplay`), or `Shift+T` in Ukulele mode. Dedicated zero-allocation sub-cent monophonic DSP (`90–2600 Hz` bandpass, **`95 Hz`** live mic HPF via `mic.setTunerMode(true)`, `8192`-pt Wiener–Khinchin NSDF+CMNDF + odd-harmonic prominence verifier across `98–1150 Hz`), **5 presets** (*High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + Chromatic + `A4 (430–450 Hz)`, 2+2 SVG headstock with reference-tone pegs, 60 FPS needle dial + `550 ms` hold-to-lock (`100.0%` on `224/224` real recorded open-string frames, `< 0.3¢` error).
- **Universal `UkuleleArranger` & 229-Shape Chord Engine (`js/ukulele/{chords,arranger}.js`)**: Automatically converts every Piano/server/imported song into dual-track Ukulele JSON (`lane: "melody"` via 2nd-Order Viterbi DP + beat-anchored Down & Up `lane: "chords"` strum bricks [`565` bricks across 8 songs] or optional `chordPlayStyle: "arpeggio"`) with `0` simultaneous same-string collisions, plus `getUkuleleChordGuide()` / `describeUkuleleChordHowTo()` plain-English fingering helpers.

---

## 5. Steel-String Acoustic Guitar 6-String Tab Canvas, 78-Cell Fretboard, 3+3 Tuner & `GuitarArranger`

- **60 FPS Retina 6-String Tab Renderer (`js/guitar/renderer.js`)**: Horizontal scrolling 6-string tab (`0=e4` thinnest plain steel top → `5=E2` thickest wound phosphor-bronze bottom), progressive bronze vs steel rail rendering, chord-color-tinted measure-exact chord rail, **per-chord distinctly color-coded continuous active-string-span chord strum bricks** (`playStyle: "strum"`, colored via `getChordColorStyle(chordSymbol)` from `CHORD_COLOR_PALETTE` with enhanced Down `∨`/`↓` vs Up `∧`/`↑` accents, bold chord symbol, slate muted-string `×` badges on skipped bass strings, 4-tier evaluated hit/miss fills, and paused `hitTestStrumBrick()` hover/pin highlight opening `#chordHelpPopover`), **distinct individual plucked fret pills** for `playStyle: "arpeggio"` (PIMA, Travis picking pinches, single-string Boom-Chuck bass hits) & `"melody"` (drawn crisply ON TOP of bricks in Combined Part 3), enlarged frosted-obsidian sentence-case feedback pills (`"Perfect"`, `"Good"`, `"Early"`, `"Late"`), uniform-gravity parabolic guide orb (`computeBallPosition`), Wait breathing halos, muted-lane blur, and compact live mini tuner.
- **Interactive 6×12 (78-Cell) Horizontal Guitar Neck (`js/guitar/fretboard.js`)**: `#guitarFretboard` inside `.keyboard-section` (`142px` desktop / `104px` short landscape, horizontal `pan-x` touch scroll on phones), `78` multi-touch `PointerEvent` cells, proportional 12-TET frets, classic pearloid inlay dots at `3, 5, 7, 9` & double-dot at `12`, wound-bronze vs plain-steel wires, nut muted `X` (`.is-muted`), barre span overlay (`.gtr-barre-layer`/`.gtr-barre-bar`), chord-color-tinted active `.gtr-chord-badge.has-chord` badge, live paused-popover chord preview, and open-string tuner dots suppressed whenever `detectedFret > 0`.
- **Interactive Precision Acoustic Guitar Tuner (`js/guitar/tuner_dsp.js`, `js/guitar/tuner.js`)**: Launchable in 1 click from Home (`#btnHomeOpenTuner` → *"Guitar Tuner · E·A·D·G·B·E"*), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenGuitarTuner` or clicking `#tunerDisplay`), or `Shift+T` in Guitar mode. Dedicated zero-allocation sub-cent monophonic DSP (`48–3200 Hz` bandpass, **`48 Hz`** live mic HPF override via `mic.setTunerMode(true)` while preserving `95 Hz` for Ukulele!, `8192`-pt Wiener–Khinchin NSDF+CMNDF + `{h1,h3,h5,h7}` odd-harmonic prominence sub-octave verifier across **`55–1200 Hz` `A1..D6`**, safe up to `96 kHz`), **6 tuning presets** (*Standard `EADGBE`*, *Drop D `DADGBE`*, *Half-Step Down `Eb`*, *DADGAD*, *Open G `DGDGBD`*, *Open D `DADF#AD`*) + **Chromatic** + **`A4 (430–450 Hz)`**, physically accurate **3+3 dreadnought SVG headstock** (warm bronze bass vs plain steel treble, clickable reference-tone pegs `1–6` with automatic speaker self-hearing suppression), 60 FPS Retina Canvas dial (`±4¢` sage zone + `550 ms` circular hold-to-lock halo + `3.5 s` stability trace). Verified: `0% h1` `E2` MAE **`0.201¢`**, `0% h1` Drop-D `D2` MAE **`0.168¢`** @ `48 kHz` / **`0.344¢`** @ `96 kHz` (`0` octave errors), `E4` MAE **`0.090¢`**, `6/6` string hold-to-lock, `0` silence FP.
- **Universal `GuitarArranger` & 305-Entry Chord Engine (`js/guitar/{chords,arranger}.js`)**: **`305` entries / `221` canonical shapes / `80` barre shapes** across all 12 roots, 16 qualities, 24 acoustic slash chords, `7sus4`, enharmonic synonyms, plus algorithmic `voiceGuitarChord` fallback and `getGuitarChordGuide()` / `describeGuitarChordHowTo()` plain-English fingering + barre + muted-bass helpers. Automatically converts all **8** built-in/server Piano songs (`wise_men_say`, `d_major_groove`, `fur_elise`, `ode_to_joy`, `canon_in_d`, `amazing_grace`, `happy_birthday`, `minuet_in_g`) and any imported MIDI/MusicXML/OMR piece into concert-pitch 6-string dual-lane tab (`40..76`, 2nd-Order Viterbi DP melody + beat-anchored muted-bass-respecting 4/5/6-string Down & Up strum bricks [`565` bricks across 8 songs] or optional `chordPlayStyle: "arpeggio"`) with **`0` simultaneous same-string collisions** and exact `pitch === openMidi + fret`.

---

## 6. Hindustani Vocal Pitch-Lane Canvas, 25-Pad Swara Board & `VocalArranger`

- **60 FPS Retina Vocal Pitch-Lane Canvas (`js/vocal/renderer.js` — `VocalPitchRenderer`)**: Dynamic 3-Saptak pitch canvas (`Mandra ṃ/P̣..Ṇ` → `Madhya S..N` → `Taar Ṡ..Ṗ`), prominent Achal `Sa`/`Pa` anchor lines, left Bhatkhande Swara rail (Latin Sargam + Devanagari + vector diacritics), Taal cycle barlines + **`Sam (✕)` / `Khali (○)` / `Taali (2,3)`** badges, top Raga/Thaat/Taal/`Sa` HUD chip, sustained swara ribbons with live coverage fill & `Meend` curves, Wait-mode breathing pitch-lock halo (`waitLockProgress`), bouncing acoustic-ivory guide orb (`computeBallPosition`), real-time continuous sung pitch curve ribbon, and live Swara + Cents + Ornament mini tuner capsule.
- **Interactive 25-Pad 3-Saptak Harmonium / Swara Dock (`js/vocal/swara_board.js`)**: `#vocalSwaraBoard` (`142px` desktop / `104px` short landscape) with `25` chromatic pads (`-5..+19`, `P̣..Ṗ`), `22px` live sung-pitch rail + orb + Swara/cents needle, and full multi-touch `PointerEvent`s.
- **Native Hindustani Vocal Repertoire (`js/vocal/songs.js` — `8` Songs · `457` Notes)** & **Universal Movable-`Sa` `VocalArranger` (`js/vocal/arranger.js`)**: All 8 native Bandishes/Sargam Geet/Drut Tarana PLUS all 8 library/imported songs auto-arranged into monophonic (`0` overlaps) movable-`Sa` Sargam scores with real-time `transposeVocalSong()`.

---

## 7. Stereo Headphone Backing Band (incl. Tanpura & Tabla) vs. Play-Along Guide Toggle

Engineered for **headphone play-along** across all 4 instruments, `BackingTrackEngine` (`js/audio/backing_track.js`), `AcousticGuideSampler` (`js/audio/acoustic_guide_sampler.js`), `PianoSynthesizer` (`js/audio/synth.js`), `UkuleleSynthesizer` (`js/audio/ukulele_synth.js`), `GuitarSynthesizer` (`js/audio/guitar_synth.js` — metallic `11 ms` pick transient, `102 Hz` $A_0$ + `192 Hz` $T(1,1)$ dreadnought soundbox EQ, `11 ms/string` 6-string strum), `VocalSynthesizer` (`js/audio/vocal_synth.js`), and `GameEngine` (`js/engine/game.js`) share **one `AudioContext`** with a strict two-bus split:

| Audio Control | Engine Property & UI Control | Default | Exact Headphone Behavior |
| :--- | :--- | :---: | :--- |
| **Song Backing Music** | `game.backingAudioEnabled` (`#btnBackingToggle` + `#backingVolumeSlider`) | **`ON` (`65%`)** | **ALWAYS plays** while advancing (`isPlaying && !isWaiting`) — synthesizing `6` studio grooves (`warm_pad`, `acoustic_pop`, `classical_strings`, `waltz_chamber`, `jazz_brushes`, `cinematic_pulse`) for Piano/Ukulele/Guitar, playing L1–L2 real-song `.m4a` stems / SF3 studio bands, AND synthesizing **`7` Hindustani Tanpura + Tabla cycles** (`tanpura_free`..`tanpura_ektaal`) — **even when `Play-Along` is `OFF`!** |
| **Play-Along Guide Notes** | `game.referenceAudioEnabled` (`#btnPlayAlongToggle`) | **`ON`** | **Exclusively plays or mutes guide notes** via `AcousticGuideSampler` (soothing stereo MIT `MuseScore_General.sf3` + procedural wood-room reverb for Piano, Ukulele & Guitar, with softened Web Audio fallback) or `VocalSynthesizer` (Hindustani Vocal). |
| **Vocal Accomp Stems** | `game.setVocalLayer("tanpura"\|"tabla", bool)` (`#btnHandLeft`/`#btnHandRight` in Vocal) | **`ON` / `ON`** | Independently toggles Tanpura drone and Tabla theka without ever muting vocal pitch evaluation. |

- **Soothing Stereo Play-Along Guide Sampler (`js/audio/acoustic_guide_sampler.js` — `AcousticGuideSampler`)**:
  - Shared per-`AudioContext` singleton reusing `SampledBandEngine`'s cached vendored Apache-2.0 `SpessaSynth` worklet and upgraded strict-MIT stereo **`assets/soundfonts/studio_band.sf3` (`8.87 MiB`, `MuseScore_General.sf3` v0.2)** across **Piano** (ch `0`, GM `0` Stereo Grand Piano), **Ukulele** (ch `1`, GM `24` Warm Nylon Guitar), **Acoustic Guitar** (ch `2`, GM `25` Steel-String Guitar), and mute-safe **Audition** (ch `3`, `ignoreMute: true`).
  - Routes each instrument via `connectChannel` directly into its synth's `masterGain` through a soothing conservatory mastering chain: `30 ms` release gate → calibrated makeup gain (`4.8×` Piano / `4.4×` Uke & Guitar) → warm body EQ (`+1.5–1.6 dB` @ `205–240 Hz`) → anti-harshness upper-mid dip (`-1.6 dB` @ `3.4 kHz`) → velvet lowpass (`5.3–6.0 kHz`, `Q=0.6`) → parallel dry (`0.84`) + procedural stereo wood-room `ConvolverNode` reverb (`19–21%` wet send, zero external IR file) → `DynamicsCompressorNode` soft-limiter (`-8 dB`, `3.2:1`). Built-in Web Audio fallbacks across all 3 synths are likewise softened, `VocalSynthesizer` stays untouched, and `stopAll()`/`stopAllNotes()` releases cleanly in `30 ms` (`getActiveVoiceCount() === 0`).
- **Real-Song Multi-Stem & Stereo MIT SoundFont Band Engine (`js/audio/{sampled_band_engine,stem_track_player}.js`, `js/vendor/**`, `assets/soundfonts/studio_band.sf3`)**:
  - **Stereo MIT SF3 Studio Band (`SampledBandEngine`)**: Runs vendored zero-CDN Apache-2.0 `SpessaSynth` (`js/vendor/spessasynth/`, incl. `stb_vorbis.js` & MIT `fflate.js`) against the pruned **`8.87 MiB` (`9,305,378 B`) strict-MIT stereo `assets/soundfonts/studio_band.sf3`** (`18` presets pruned from `MuseScore_General.sf3` v0.2 incl. Stereo Grand Piano, Bank 8 Ukulele, Nylon & Steel Guitars, Cello, Harp, Stereo Strings, Flute, Warm Pad, Standard/Brush Kits; see `assets/soundfonts/manifest.json`) on the shared `AudioContext`, with automatic target-instrument exclusion (`0%` bleed of piano/guitar/ukulele; channel 9 drums always kept), `45 ms` lookahead, `holdWaitChord()` SF3 Warm Pad sustain, `isReadyToPlay()`/`ensureReady()`, graceful Web Audio fallback, and `30 ms` `stopAll()`.
  - **Pitch-Preserving Multi-Stem Audio, Section-Clip Slicing (`clipEndSec`) & Reliability Fixes (`StemTrackPlayer`, `SignalsmithStretch.mjs`)**: Plays **`34` bundled `44.1 kHz` AAC-LC `.m4a` L1–L2 real-song stems (`11.43 MiB` total** in `audio_backing/l1_l2/` across `19` active L1–L2 songs, `0.000 ms` verified Bar-1-Beat-1 sync), legacy archive stems (`audio_backing/demos/`), and local BYO packs (`audio_packs/`). Supports exact **`clipEndSec` + `audioOffsetSec` section slicing** so `Part 1 (First Half)` (`0..clipEndSec`, 3-arg native `BufferSource.start` at `1.0×` or `src.start(t, off)` + `src.stop(stopAt)` when fallback rate `!== 1.0`, plus 30ms click-free fade-out), `Part 2 (Second Half)` (`audioOffsetSec..end`), and `Part 3/4 (Full Song)` (`0..end`) reuse the SAME already-decoded full-song stems instantaneously (`sameStems` zero-redecode path) with zero extra `.m4a` bloat and score-zeroed `getAudioSongTimeSec()`. Uses **native `AudioBufferSourceNode` bypass at `1.0×`** (`0%` extra CPU, `0 ms` latency) and switches automatically to the vendored MIT **`SignalsmithStretch` WASM AudioWorklet** (`js/vendor/signalsmith_stretch/SignalsmithStretch.mjs`) across **`0.5×–1.25×`** with the critical **`numberOfInputs: 1`** AudioWorklet fix, the **`nowOut = currentTime + (this.outputLatencySeconds || 0)` `timeMap` pruning fix** (eliminating pure-zero silence on all 25 clipped stretched Part 1 lessons when `schedule({ active: false, outputTime: stopAt })` runs right after start!), clipped `{ active: false }` boundary scheduling + live tempo re-anchoring (`_reanchorOrRestartForTempo()`), and `onprocessorerror` automatic recovery. Adds raw `.m4a` pre-fetch before first gesture, serialized per-`(loadToken, kind)` `_stretchInitPromises` + `playGeneration` + `isReadyToPlay()`/`await ensureReady()` loading gate (`GameEngine.play()` fires `onLoadingStateChange`, cancel-safe on Pause/load/switch), mid-song `onTick()` catch-up safety net, and single-active-song RAM cleanup (`clearBuffers()`).
  - **Stall-Guarded Audio-Master Flow Clock, Wait Mode Smart Split & Speaker-Safe Guardrail (`GameEngine`, `BackingTrackEngine`)**: During stem Flow playback, `StemTrackPlayer.isActivelyPlaying()` verifies a running context, advancing `ctx.currentTime`, and `>= 1` started source before `GameEngine` phase-locks `currentTime` to `getAudioSongTimeSec() - audioVisualOffsetSec * tempoMultiplier` (`< 1 ms` Bar 1 Beat 1 lock while preserving Bluetooth $\Delta_{\text{AV}}$ sync). Freezing in Wait Mode executes a **Smart Split** (`30 ms` vocal-stem fade + sustained warm harmonic chord pad); enabling the acoustic mic on open speakers activates the **Speaker-Safe Vocal-Mute Guardrail** (`#studioSpeakerSafePill` + `#btnStudioVocalToggle`) on Lyrical demos (hidden on Instrumental demos). Hindustani Classical Vocal (`_onTickHindustani` and all `tanpura_*` styles) remains 100% isolated and untouched.
- **Zero Hanging Voices & `0 ms` Beat-Phase Lock**: `BackingTrackEngine` anchors `acoustic_pop`, `warm_pad`, `waltz_chamber`, and `cinematic_pulse` harmonic arps and audible felt-beater kicks strictly on primary beats (with exact integer-beat count-in across `2/4`, `3/4`, `4/4`, `6/8`, `3/8`), while `GameEngine` uses **`45 ms` hardware Web Audio lookahead** to lock Metronome clicks, `BackingTrackEngine`, and Play-Along guide notes/strums with `0 ms` drift across all tempo multipliers (`0.5×..1.25×`). Beginner Ukulele & Guitar solos, strums, and arranged chord tracks land squarely on integer beats (`k * 60 / bpm`), with subdivisions falling cleanly between anchored beats. Pause, Wait freeze, seek, restart, instrument switch, or app background releases 100% of voices cleanly in `30 ms` (`getActiveVoiceCount() === 0`).
- **Audio & Bluetooth Earbuds Sync (`#btnOpenAudioSync`, `#audioSyncModal`, `js/audio/{latency_calibrator,latency_modal}.js`, `GameEngine`, `AudioRouteMonitor.kt`)**:
  - **Tempo-Scaled Dual-Clock Compensation (`GameEngine`)**: Keeps `currentTime` purely visual (all 4 renderers, bouncing balls, scrubber, Wait freeze) while scheduling Metronome, `BackingTrackEngine`, and Play-Along synths ahead at `audioScheduleTime = currentTime + audioVisualOffsetSec * tempoMultiplier` (clamped to `waitCutoff` in Wait Mode so upcoming beats never pre-fire while frozen) and evaluating acoustic `"mic"` input + score-informed priors + Vocal pitch traces at `evalTime = currentTime + (audioVisualOffset - micRoundTrip - dspLatency - onsetDelay) * tempoMultiplier` with a Flow miss-clock guard (while `"midi"` and `"ui"` inputs stay at `currentTime`, and uncalibrated `0 ms` Speakers/Wired remains 100% bit-identical).
  - **Acoustic Loopback Calibrator (`AcousticLoopbackCalibrator`) & 8-Beat Tap Fallback (`TapBeatCalibrator`)**: Emits a `400 ms` `-36 dBFS` Bluetooth A2DP wake-up carrier + `7` Hann-tapered `900–4500 Hz` log-sweep chirps on `mic.getAudioContext()` matched against `AudioWorkletGlobalScope.currentFrame`-stamped raw `128`-sample `calChunk` frames (`piano_worklet.js` `setCalibrationMode`) using pure-JS Float64 Radix-2 FFT analytic-envelope cross-correlation (`< 0.05 ms` synthetic accuracy, `0` silence/noise FP, MAD outlier rejection), splitting measured hardware round-trip into `audioVisualOffsetMs` (`38 ms` desktop / `60 ms` Android baseline) and `micRoundTripMs`, alongside a mic-free 8-beat tap pad (`pointerdown` + `Space`) and live 60 FPS bouncing-ball + `Test Beat` visual preview canvas (`#audioSyncPreviewCanvas`).
  - **Microphone Input Picker, Bluetooth HFP/SCO Guard & Auto-Revert on Unplug**: `PianoMicrophone` exposes `listInputDevices()`, `listOutputDevices()`, `setInputDeviceId()`, auto-prefers Built-In mics over BT headset mics, flags `<= 16 kHz` HFP/SCO collapse in calm ochre (`#D9B86C`), and forwards Ukulele/Guitar strum-buffer `onsetDelayMs` (`0..160 ms`). `AudioLatencyStore` (`localStorage["music_learner_audio_latency_v1"]`) saves profiles per output route and pairs with Browser `devicechange` + Android `AudioRouteMonitor.kt` (`getAudioRoutingInfo()`, `ensureA2dpMediaMode()`, `AudioDeviceCallback` → `window.__learnMusicOnAudioRouteChange`) so disconnecting earbuds auto-reverts to `Speakers / Wired (0 ms)` and reconnecting restores the saved Bluetooth profile.

---

## 8. Pitch Mapping & Coordinate Conventions (Piano, Ukulele, Guitar & Vocal)

- **61-Key Piano (`MIDI 36..96`, `C2–C7`, `key61 = midi - 35`)**: Key `#1` = `C2 (36)` · `#25` = **Middle `C4 (60)`** · `#34` = **`A4 (69, 440 Hz)`** · `#61` = `C7 (96)`.
- **High-G Ukulele (`G4–C4–E4–A4`, Frets `0..12`, `MIDI 60..81`)**: Tab `0` = Top **A4 (`69`)**, `1` = **E4 (`64`)**, `2` = **C4 (`60`)**, `3` = Bottom **G4 (`67`)** (Trainer mini diagram uses player's view with `G` chin-side on top).
- **Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`, Frets `0..12`, `MIDI 40..76`, Drop-D `D2=38`)**:
  1. **Tab String Indexing (`string: 0..5`)**: `0` = Top **High `E4 (64)`** (plain), `1` = **`B3 (59)`** (plain), `2` = **`G3 (55)`** (wound), `3` = **`D3 (50)`** (wound), `4` = **`A2 (45)`** (wound), `5` = Bottom **Low `E2 (40)`** (wound).
  2. **Chord Diagram Order (`targetFrets`)**: `[E2, A2, D3, G3, B3, E4]` (`-1` muted `X`, `0` open `O`, `1..12` fretted), converted explicitly via `eadgbeToTabOrder()` / `tabOrderToEadgbe()`.
  3. **Data Trainer Player's View (`GUITAR_PLAYER_VIEW_STRINGS`)**: Row `0` (top) = thickest Low `E2` (`▲ Chin / Bass side`) → Row `5` (bottom) = thinnest High `E4` (`▼ Floor / Treble side`).
  4. **3+3 Acoustic Headstock (`GuitarTunerModal`)**: Left lower→upper = `E2 (6), A2 (5), D3 (4)`; Right upper→lower = `G3 (3), B3 (2), E4 (1)`.
- **Hindustani Classical Vocal (`js/vocal/swaras.js`)**: Male `Sa = C#3 (49, Kali 1)` / Female `Sa = G#3 (56, Kali 4)`, selectable `MIDI 47..60`, 5-Limit Just Intonation default (`1/1..15/8`) + `12-TET` toggle + `22-Shruti` telemetry.

---

## 9. Calibrated Acoustic Audio DSP & Quantitative Benchmarks (Piano · Ukulele · Guitar · Vocal)

### 9.1 61-Key Piano Polyphonic DSP (`js/audio/polyphonic_detector.js`, [`CALIBRATION_BENCHMARK_REPORT.md`](./CALIBRATION_BENCHMARK_REPORT.md))
Calibrated from **28 lossless `48 kHz` WAV recordings** in `audio_dataset/samples/` (`python3 scripts/calibrate_and_benchmark.py`):

| Piano Detection Model (`28` Real WAVs — Strict LOOCV + Zero-Shot Chords) | Overall F1 | Recall | Polyphonic Chord F1 (Steps 23–28) | Exact Chords |
| :--- | :---: | :---: | :---: | :---: |
| Baseline Monophonic YIN (`js/audio/pitch.js`) | `71.87%` | `63.89%` | `19.05%` | `0 / 6` (`0.0%`) |
| Uncalibrated Generic KL-NMF ($1/h$) | `84.62%` | `91.67%` | `93.33%` | `5 / 6` (`83.3%`) |
| **Calibrated 61-Key Polyphonic & Score-Informed Engine** | **`94.74%`** | **`100.00%`** | **`100.00%`** | **`6 / 6` (`100.0%`)** |

### 9.2 Nylon-String Ukulele Polyphonic DSP (`js/audio/ukulele_detector.js`, [`docs/UKULELE_ACOUSTIC_RESEARCH.md`](./docs/UKULELE_ACOUSTIC_RESEARCH.md))
Calibrated from **31 lossless `48 kHz` WAV recordings** in `audio_dataset/ukulele/samples/` (`version: "2.0.0-ukulele-calibrated"`, `calibrated: true`) with 7-stage KL-NMF + `122 ms` Strum-Aggregation + 3-pair `stringProfiles` (`6/6` `100%` Frame-1 accuracy & `17/17` live open-string accuracy):

| Ukulele Detection Model (`28` Core Steps — Strict LOOCV + Zero-Shot Strums) | Real WAVs F1 (`28` / `27` strummed) | Real WAVs Exact | Synthetic OOD F1 (`28` clips) | Synthetic Exact | Octave Errors |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 1. Single-Frame Monophonic YIN | `59.74%` | `17/28` (`60.7%`) | `51.95%` | `17/28` (`60.7%`) | `0` / `0` |
| 2. Raw FFT Peak Picking | `73.68%` | `7/28` (`25.0%`) | `75.19%` | `6/28` (`21.4%`) | `32` / `33` |
| 3. Naive Uncalibrated NMF (No Strum Agg) | `54.12%` | `12/28` (`42.9%`) | `71.79%` | `18/28` (`64.3%`) | `2` / `0` |
| **4. Tuned v2.0.0 Ukulele KL-NMF + Strum-Agg (Blind & Hybrid)** | **`97.96%` / `100.00%`** | **`27/28` (`27/27`)** | **`100.00%`** | **`28/28` (`100.0%`)** | **`0` / `0`** |

- **Live Chord-Melody, Solo & Real-Session Replay Robustness (`js/audio/ukulele_detector.js` ↔ `scripts/calibrate_ukulele.py`, `js/engine/{evaluator,game}.js`)**:
  - **Stage 1b/5/6/7 DSP Enhancements**: Stage 1b lowers the chord-sweep `edgeRatioGate` (`0.70 -> 0.52` on active/loud sweeps) and adds an `expectedChordSoftVoice` floor (`0.055`/`0.06`) so soft High-G `G4` voices inside strums are never blinded. Stage 5 pairs `highHasRealH1`/`lowOddProvesParent` with `octH4Rescued` + perfect-fifth `fifthBlocksH4` guard rescuing true `C5 (72)` over bright `C4` templates without admitting `h4` octave ghosts. Stage 6 adds 4-voice cap hold-preservation, transient `h1`-collapse clearing, 2-hop `prev2KeyEnergy` re-attack detection, genuine-attack-only `strumActiveSeen` held-voice co-emission + priority-ordered 4-voice cap in `_flushStrumBuffer`, `320 ms` decaying `+12` suppression, and symmetric `isDecayingReentry`. Stage 7 calibrates honest string-position confidence (`<= 0.70` early attack `feat.count < 3`, `<= 0.72` overlap zone without strong stiffness `B`, preserving `6/6` Frame-1 cal labels & `>= 0.78` high-confidence enforcement).
  - **Evaluator Boundary Guards (`NoteEvaluator`, `GameEngine`)**: Anchors `_isSustainedPreviousHit` at `Math.min(n.time, n.hitTime ?? n.time) - 0.08` (`#5a`), adds `_isTrailingDuplicateOfPreviousHit` so a trailing beat `k` onset never steals beat `k+1` as `EARLY` (`#5b`), and adds `NoteEvaluator.isPostSongTail()` + `GameEngine` `inPostTail` guard so post-last-note bumps never register as `WRONG NOTE` (`#5c`).
  - **Verified Real-Session Replay Benchmark (`25` Real User WAV Sessions)**: Mean replay accuracy jumped **`88.60% -> 96.73%` (`+8.13%`, `0` regressions, misses `252 -> 52`, wrongs `38 -> 17`)** — including `uku_l1_1_p1/p2/p3` → **`100.0%`** and `uku_l1_2_p1/p2/p3` → **`96.9% / 100.0% / 98.8%`** (while genuine user mistakes are still caught honestly!), **`31/31` (`100%`)** exact blind/calibrated JS calibration WAVs, **`97.96%` (`27/28`)** Python `--real-wavs` / **`100.0%` (`28/28`)** `--synthetic-benchmark`, and **`6/6` (`100%`)** Frame-1 string-position separation.

### 9.3 Steel-String Acoustic Guitar Polyphonic DSP (`js/audio/guitar_detector.js`, [`docs/GUITAR_ACOUSTIC_RESEARCH.md`](./docs/GUITAR_ACOUSTIC_RESEARCH.md))
Zero-allocation 7-stage real-time steel-string detector engineered for dreadnought/OM physics (`A0 ~95–115 Hz`, `T(1,1) ~175–210 Hz`, weak/missing $h_1$ on `E2=82.41 Hz` & Drop-D `D2=73.42 Hz`, wound-bronze vs plain-steel `G3→B3` boundary, `12` harmonics up to `10.5 kHz`, `58/48 Hz` HPF, `SFM > 0.46` chuck & `2–5 kHz` finger-squeak rejection, multi-octave-preserving 6-string KL-NMF, `145 ms` Strum-Aggregation, and weak-$h_1$-immune `pRef=max(p1,p2)` 5-pair `stringProfiles` for `45, 50, 55, 59, 64`). Verified via pure-Python 3.9 stdlib 5-model OOD dreadnought ablation (`python3 scripts/calibrate_guitar.py --synthetic-benchmark`):

| Steel-String Guitar Model (`31` Core Eval Steps — LOOCV + Zero-Shot Chords) | Overall F1 | Exact Steps | Single-Note LOOCV (`17`) | 4/5/6-Str Chords (`10`) | Chord Symbols | Octave Errors | Silence / Chuck / Squeak FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Monophonic YIN | `48.08%` | — | — | — | — | — | `0` |
| 2. Raw FFT Peak Picking | `60.08%` | — | — | — | — | `49` | — |
| 3. Naive Uncalibrated NMF | `53.70%` | — | — | — | — | — | — |
| **4. 7-Stage Guitar KL-NMF + 145 ms Strum-Agg (Blind LOOCV)** | **`98.67%`** | **`29/31`** | **`100.00%` (`17/17`)** | **`98.04%` (`8/10`)** | **`10/10 (100%)`** | **`0`** | **`0 / 0 / 0`** |
| **5. 7-Stage Guitar KL-NMF + 145 ms Strum-Agg (Hybrid)** | **`100.00%`** | **`31/31`** | **`100.00%` (`17/17`)** | **`100.00%` (`10/10`)** | **`10/10 (100%)`** | **`0`** | **`0 / 0 / 0`** |

- **Additional Verified Metrics**: Tuner MAE **`1.07¢`**, single-note latency **`21.3 ms`**, **`0`** muted-bass FP, missing-$h_1$ stress (`E2 h1=0%`, `A2 weak`, `Drop-D D2 h1=0%`) **`3/3 PASS`**, all 5 string-position pairs **`10/10` Frame-1 & Steady-State** (`conf 0.990–1.000`). Headless JS `GuitarPolyphonicDetector` matches (`0` Silence/Squeak/Chuck FP, 10 chords Blind F1 `97.1%` / 10/10 chord symbols / Hybrid `100.0%` 10/10 exact, `10/10` string positions).

### 9.4 Hindustani Classical Vocal Monophonic Pitch DSP (`js/audio/vocal_detector.js`, [`docs/VOCAL_ACOUSTIC_RESEARCH.md`](./docs/VOCAL_ACOUSTIC_RESEARCH.md))
Zero-allocation 6-stage real-time vocal pitch tracker (`< 0.9 ms` / hop: voice-adaptive Butterworth bandpass, ZCR/SFM/LHR/SC consonant & breath gate, `4096`-pt Wiener–Khinchin NSDF+CMNDF + Boersma drone-subtracted ACF, `8192`-pt LHS octave verifier, Sparse Causal Online HMM, 12-frame Vibrato/Andolan center-pitch estimator):

| Vocal Pitch Model (`calibrate_vocal.py --synthetic-benchmark`) | `RPA@50¢` | `RPA@25¢` | `OER` | `VFA` | Vibrato MAE | Silence FP | Tanpura Idle FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Raw Time-Domain YIN | `93.93%` | `93.93%` | `6.07%` | `3.92%` | `21.0¢` | `0` | `4` |
| 2. Standard MPM / NSDF | `94.22%` | `94.22%` | `5.78%` | `1.96%` | `21.0¢` | `0` | `2` |
| 3. NSDF + CMNDF + LHS (No HMM / Drone Sub) | `100.00%` | `100.00%` | `0.00%` | `3.92%` | `21.0¢` | `0` | `4` |
| **4. Proposed 6-Stage `VocalPitchDetector` (Blind & Hybrid)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |

---

## 10. Acoustic Data Trainers & Live Recalibration (28 Piano · 31 Ukulele · 36 Guitar · 18 Vocal)

`SoundCollectionTrainer` (`js/trainer/trainer.js`) and `DatasetStorage` (`js/trainer/storage.js`) dynamically adapt to the active instrument while keeping all four datasets **100% isolated** (with a calm non-blocking two-click inline `"Confirm Reset?"` — zero `alert`/`confirm`):
- **Piano 28-Step Trainer (`js/trainer/curriculum.js` → `audio_dataset/samples/`)**: Mini 61-key preview; recalibrates via `POST /api/dataset/recalibrate` (`scripts/calibrate_and_benchmark.py` / Android `AcousticCalibrator.kt`).
- **Ukulele 31-Step Trainer (`js/trainer/ukulele_curriculum.js` → `audio_dataset/ukulele/samples/`)**: Clickable player's-view mini 4-string diagram (`G` chin-side top), staggered `playStrum` references, including Steps 29–31 Same-Pitch String Positions; recalibrates via `POST /api/dataset/ukulele/recalibrate`.
- **Acoustic Guitar 36-Step (Quick 16 Essential) Trainer (`js/trainer/guitar_curriculum.js` → `audio_dataset/guitar/samples/`) — Ready for Immediate Recording**:
  - Clickable **Player's-View mini 6-string diagram** (`renderMiniGuitarDiagram`: Low `E2` top `"▲ Chin / Bass side"` → High `E4` bottom `"▼ Floor / Treble side"`, muted `×`, open `O`, wound-bronze vs plain-steel wires, finger-colored dots, barre span overlay, `playStrum`/`playNote` audition, `0.0055` quiet RMS floor).
  - Covers Room Silence (Step 1), all 6 Open Strings (`E2..E4`, Steps 2–7), Frets `1–12` Anchors (`F2..E5`, Steps 8–18), Dynamics + Muted Chuck & Wound-String Slide Squeak negative gate (Steps 19–21), 10 Essential 4/5/6-String Open & Barre Chords (`Em, E, Am, A, C, G, D, Dm [up], F [rolled barre], B7`, Steps 22–31), and all 5 Same-Pitch Adjacent-String Unison Pairs (`45, 50, 55, 59, 64`, Steps 32–36).
  - Recalibrates via `POST /api/dataset/guitar/recalibrate` (`scripts/calibrate_guitar.py --real-wavs` / Android `AcousticCalibrator.calibrateGuitar`), hot-reloading `GuitarPolyphonicDetector` & `GuitarTunerEngine` and exporting `guitar_acoustic_dataset.zip`.
- **Vocal 18-Step (Quick 8 Essential) Voice & Tonic Calibration (`js/trainer/vocal_curriculum.js` → `audio_dataset/vocal/samples/`)**: Pitch-agnostic range discovery + auto-detected Male/Female voice & recommended Tonic `Sa`, dynamically transposing Steps 5–18 via `getVocalTrainingSteps`; recalibrates via `POST /api/dataset/vocal/recalibrate`.

---

## 11. Practice Modes, Scoring, Finger/Swara Colors & Session Recording

- **Flow & Wait Modes (`js/engine/evaluator.js`, `js/engine/game.js`)**:
  - **4-Tier Subtle Timing & Miss Grading (All 4 Instruments)**:
    - **Perfect** (`"perfect"`, `|dt| <= 0.14 s`, or Vocal `>= 65%` Perfect-cents hold): muted sage-emerald green **`#5EB88A`** (`#76C99E` highlight)
    - **Good / Almost Perfect** (`"good"`, `0.14 s < |dt| <= 0.28 s`, or Vocal `38%..65%` / Good-cents hold): lighter mist-mint green **`#9FD6B7`** (`#B7E3CA` highlight)
    - **Too Early / Too Late** (`"early"` / `"late"`, outer Flow tier `0.28 s < |dt| <= 0.42 s` `offTimeWindowSec`, or Vocal `22%..38%` / shifted partial hold): subtle warm ochre yellow **`#D9B86C`** (`#E6CC8C` highlight)
    - **Missed** (`"missed"`, unplayed past `offTimeWindowSec` [+ strum stagger], or Vocal `< 22%` hold): pleasant muted dusty-rose / terracotta red **`#C97A7E`** (`#D8969A` highlight)
  - **Piano**: `55 ms` Wait chord clusters, `L Left / R Right` frosted hand toggles.
  - **Ukulele**: `95 ms` Flow strum-stagger tolerance, simultaneous High-G unison auto-credit, 3-pair calibrated `(string, fret)` solo enforcement, `L Chords / R Melody` lane toggles.
  - **Acoustic Guitar**: **`125 ms`** Flow strum-stagger tolerance (`guitarStrumStaggerToleranceSec = 0.125`), skips Piano pitch-register split heuristic, simultaneous unison sibling auto-credit, 5-pair calibrated `(string, fret)` solo enforcement (`stringCalibrated && stringConfidence >= 0.78`), `L Chords / R Melody` lane toggles.
  - **Vocal (`evaluateVocalFrame`)**: Continuous Flow hold-coverage (tiered `±30¢ / ±22¢ / ±15¢` + `+5¢` 12-TET cushion, `< 0.45 s` taan 2-frame dwell, meend/andolan/gamak tolerance, zero breath spam) and Wait steady pitch-lock (`180 ms` / `85 ms`, `waitLockProgress`), with `L Tanpura / R Tabla` decoupled from vocal scoring.
- **Calm Conservatory Palette, Per-Chord Brick Hues & Enlarged Sentence-Case Timing Pills (Zero Harsh Reds `#EF4444`/`#F87171`/`#B91C1C`, Zero Harsh Banners, Zero `alert`/`confirm`)**:
  - **Distinct Per-Chord Strum Brick Palette (`CHORD_COLOR_PALETTE` & `getChordColorStyle` in `js/curriculum/chord_theory.js`)**: `27` curated conservatory chord hues (WCAG AA `>= 4.79:1` vs `#FFFFFF`, min CIE ΔE `>= 28.1` [`>= 32.6` on L1–L2] from all 10 reserved finger & feedback colors; e.g., `C` Lagoon Teal, `Am` Velvet Mulberry, `F` Burnt Terracotta, `G7` Slate Sapphire, `G` Ochre Amber, `D` Cobalt Indigo, `Em` Deep Plum, plus enharmonic, slash-chord, transition `C → G7`, and 8-slot deterministic fallback support) tint Ukulele & Guitar strum bricks, chord rail chips, active fretboard chord badges, and `#chordHelpPopover` swatches — while fretboard finger dots remain in canonical finger colors and evaluated hits/misses transition cleanly to the 4-tier feedback palette (`#5EB88A` / `#9FD6B7` / `#D9B86C` / `#C97A7E`).
  - **Enlarged Frosted-Obsidian Sentence-Case Feedback Pills (All 4 Renderers)**: `_formatFeedbackLabel()` renders `"Perfect"`, `"Good"`, `"Early"`, and `"Late"` strictly in sentence case (zero ALL-CAPS) at `700 15.5px` (`13.5px` compact `< 220px`) inside a frosted obsidian capsule (`rgba(11, 16, 26, 0.90)`, `28px`/`24px` height, tier-tinted `1.25px` border, shadow, `820 ms` duration, `0.96` hold plateau, `14px` lift clamped below HUD, anti-stacking, and `0` popups on `MISSED`/`WRONG`).
  - **Decoupled Open-String vs. Finger/Swara Hues**: Fingers `1–4` share `#F0C830` (Index `1` / Uttarang `D, N`), `#6848F8` (Middle `2` / Komal `r, g, d, n`), `#4090F8` (Ring `3` / Poorvang `R, G, m`), and `#E86078` (Pinky `4` / Tivra `M`), while **Ukulele & Acoustic Guitar Open String (`0` / `O`) uses Acoustic Pearl Ivory (`#DCE3EC`, light `#F1F5F9`, dark `#A9B5C6`, dark ink `#0F172A`, `13.7:1` contrast)** — deliberately decoupled from Piano Thumb (`T` / `1` = `#48A870` Calm Sage) and Vocal Achal (`Sa`/`Pa` = `#48A870`) so open-string tab pills & fretboard dots transition unmistakably from neutral pearl ivory to sage green when played accurately! Plus muted slate `#64748B` (`×` on Guitar) & champagne `#E9D5A1`, paired with the 4-tier subtle feedback tokens (`--feedback-perfect: #5EB88A`, `--feedback-good: #9FD6B7`, `--feedback-timing: #D9B86C`, `--feedback-missed: #C97A7E`) across all 4 canvases and bottom docks (`.hit-perfect`, `.hit-good`, `.hit-early`, `.hit-late`, `.hit-missed`). Click/tap **`#fingerLegendPill`** in `.studio-toolbar` anytime to open **`#fingerLegendPopover`** with a color-coded guide for the active instrument.
- **Automatic Last-Session Practice Recordings (`js/audio/session_recorder.js`, `scripts/analyze_session.py`)**:
  - Captures gapless 16-bit PCM WAV + synchronized telemetry (including `playback.ukuleleTuning`, `playback.guitarTuning`, `playback.vocalConfig`, `playback.latency`, per-onset `onsetDelayMs`, and `accuracyBreakdown` with `earlyCount`/`lateCount`/`earlyLateCount * 0.55` matching `GameEngine.getPerformanceSummary()` 1:1) to gitignored `session_recordings/<piano|ukulele|guitar|vocal>/<session_id>.{wav,json}` upon `onSongComplete`. Inspect offline via `python3 scripts/analyze_session.py [--list | --latest | <piano|ukulele|guitar|vocal> <session_id>]`.

---

## 12. Score Ingestion & OMR Pipeline

Click **Import** on Home, Songs, or Studio to ingest external music — every imported piece is normalized, barline-aligned, given ergonomic piano fingerings + automatic headphone chords (`inferChordsFromNotes`), saved to `songs_data/`, and **instantly playable across Piano, Ukulele (`UkuleleArranger`), Acoustic Guitar (`GuitarArranger`), AND Vocal (`VocalArranger`)**:
1. **Sheet Music Image (Gemini Vision AI OMR)** (`js/parser/sheet.js` — `gemini-2.5-flash`).
2. **Standard MIDI (`.mid` / `.midi`)** (`js/parser/midi.js`, `server.py`, Android `MidiFileParser.kt`).
3. **MusicXML (`.musicxml` / `.xml`)** (`js/parser/musicxml.js`).
4. **Quick Score Shorthand Composer** (`js/parser/sheet.js`).
5. **Local `$0.00` Apple M5 Song Factory & BYO Importer (`tools/import_byo_song.py` + `~/music-factory/`)**: Pure-stdlib outer CLI (`python3 tools/import_byo_song.py --help | --check`) that imports user-owned local audio into **`.gitignore`d `audio_packs/<song_id>/`** (never committed or bundled into the APK) using the optional out-of-repo Apple M5 factory (`~/music-factory/`: `uv` Python `3.11`, `ace-step-1.5/.venv` on MLX/MPS + `audio-post/.venv` with `audio-separator`, `beat-this`, `mlx-whisper`, `basic-pitch`, `av`, `soundfile`).

---

## 13. Project Structure & HTTP API Reference

```text
piano-app/
├── index.html                        # Multi-view SPA shell (262/262 DOM IDs, #stageCanvas, 4-way switch, L1-L2 Real-Song Controls, #studioMidiBadge, #chordUnlockModal, Session Feedback Card & Modal, Non-Overlapping Lyrics/Speaker-Safe Bar, Audio Sync Modal, Popovers & Tuners)
├── style.css                         # Studio Obsidian & Acoustic Ivory UI (Piano, Ukulele, Guitar & Vocal responsive styles, Coming Soon roadmap & Chord Unlock modal)
├── server.py                         # Pure-Python 3 ThreadingTCPServer(q=128) HTTP, 64 KB streaming Range 206 & 18 GET + 17 POST REST API server
├── README.md                         # Living architecture, curriculum, DSP & developer guide
├── ATTRIBUTIONS.md                   # Complete 19-song PD L1-L2, MIT MuseScore_General.sf3, MIT ACE-Step/RoFormer/Demucs & Apache-2.0/MIT worklet attributions
├── NOTE_DETECTION_RESEARCH.md        # Piano polyphonic DSP research
├── PIANO_FINGERING_RESEARCH.md       # Piano ergonomic Viterbi DP fingering research
├── CALIBRATION_BENCHMARK_REPORT.md   # 28-sample Piano calibration & benchmark tables (incl. step_28_playalong_groove.wav)
│
├── assets/soundfonts/
│   ├── studio_band.sf3               # 8.87 MiB pruned strict-MIT stereo SoundFont (18 GM/Drum presets from MuseScore_General.sf3 v0.2)
│   └── manifest.json                 # Preset & MIDI program inventory for studio_band.sf3
├── audio_backing/
│   ├── l1_l2/                        # 34 bundled 44.1 kHz AAC-LC .m4a L1-L2 Real-Song stems across 19 active classics (11.43 MiB total)
│   └── demos/                        # Legacy Demo v2 archive stems (9 .m4a files, backwards-compatible lookup)
├── audio_packs/                      # (.gitignore'd) Optional local BYO / M5-factory song packs served via /api/backing/packs & /audio_packs/
├── feedback_data/
│   ├── README.md                     # Historical round-by-round learner feedback archive format (never bundled in Android APK)
│   └── round_1_ukulele_l1_l2_2026-12-09.json # Archived Round 1 Ukulele L1–L2 review dump (20 verbatim entries, 4.79★ avg)
├── learning_feedback/
│   └── README.md                     # Schema (`round`/`clearedAt` anti-resurrection) & REST API docs (live feedback_log.json & *.tmp are strictly .gitignore'd & never bundled in APK)
├── tools/
│   └── import_byo_song.py            # Pure-stdlib $0 local BYO song pack CLI (integrates with out-of-repo ~/music-factory/)
│
├── docs/
│   ├── PEDAGOGY_9_LEVEL_ROADMAP.md   # Researched 9-level Piano/Ukulele/Guitar pedagogy, chord ladders, 40/40/20 split, Spiral Repertoire & Coming Soon roadmap
│   ├── CURRICULUM_RESEARCH.md        # Piano pedagogy & syllabus research
│   ├── UKULELE_CURRICULUM.md         # Ukulele Levels 1–9 syllabus & arranger reference
│   ├── UKULELE_ACOUSTIC_RESEARCH.md  # Ukulele nylon physics, 7-stage DSP & 31-step protocol
│   ├── GUITAR_CURRICULUM.md          # Steel-String Acoustic Guitar Levels 1–9 syllabus, 4 indexing rules & arranger spec
│   ├── GUITAR_ACOUSTIC_RESEARCH.md   # Dreadnought steel-string physics, 7-stage DSP, 3+3 tuner & 36-step protocol
│   ├── VOCAL_CURRICULUM.md           # Hindustani Vocal Levels 1–9 syllabus, 8 Bandishes & VocalArranger spec
│   ├── VOCAL_ACOUSTIC_RESEARCH.md    # Hindustani Vocal physics, 6-stage pitch DSP, 22-Shruti & 18-step protocol
│   └── VOCAL_ARCHITECTURE_PLAN.md    # Vocal full-stack architecture & Browser ↔ Android parity blueprint
│
├── agent-skills/
│   └── learn-music/                  # Byte-identical repo mirror of ~/.gemini/config/skills/learn-music/
│       ├── SKILL.md
│       ├── references/{architecture-and-formats,dsp-and-calibration}.md
│       └── scripts/verify_piano_app.sh # Permanent 6-stage 4-instrument & Browser ↔ Android parity suite
│
├── scripts/                          # 6 Python files (incl. server.py)
│   ├── calibrate_and_benchmark.py    # Pure-Python 61-key Piano calibration & LOOCV benchmark
│   ├── calibrate_ukulele.py          # Pure-Python Ukulele synthetic ablation & real-WAV calibrator
│   ├── calibrate_guitar.py           # Pure-Python Steel-String Guitar 5-model OOD ablation & real-WAV calibrator
│   ├── calibrate_vocal.py            # Pure-Python Hindustani Vocal 5-model ablation & Male/Female calibrator
│   ├── analyze_session.py            # Offline analyzer for saved last-completed sessions (piano|ukulele|guitar|vocal)
│   └── macos/{launch.sh,build_app.sh,AppIcon.png}
│
├── js/                               # 74 Vanilla ES Modules (.js) + SignalsmithStretch.mjs = 75 ES Modules (incl. 6 vendored zero-CDN audio files under js/vendor/)
│   ├── app.js                        # 4-instrument PianoApp router, L1-L2 Real-Song Badges/Switcher, Coming Soon Roadmap, #chordUnlockModal, Session Feedback UI, Lyrics, Speaker-Safe, Play loading, Studio, Audio Sync & Gamification
│   ├── audio/
│   │   ├── backing_track.js          # Stereo headphone engine (6 grooves + 7 Tanpura/Tabla Taals + SF3/Multi-Stem delegation & ensureReady)
│   │   ├── acoustic_guide_sampler.js # Soothing stereo Play-Along sampler (MIT MuseScore_General.sf3 GM 0/24/25 + procedural wood-room ConvolverNode reverb + ch 3 audition)
│   │   ├── sampled_band_engine.js    # Stereo MIT SF3 studio band via vendored SpessaSynth (0% target-instrument bleed, Wait pad, ensureReady, 30 ms release)
│   │   ├── stem_track_player.js      # Multi-stem .m4a player (clipEndSec/audioOffsetSec section slicing, sameStems reuse, 1.0x native bypass, 0.5x–1.25x SignalsmithStretch, ensureReady, catch-up net)
│   │   ├── calibrated_profile.js     # Calibrated 61-key Piano acoustic dictionary
│   │   ├── polyphonic_detector.js    # 61-key Piano 8192-FFT + KL-NMF polyphonic detector
│   │   ├── ukulele_profile.js        # Ukulele nylon acoustic profile (MIDI 55..84 + 3-pair stringProfiles)
│   │   ├── ukulele_detector.js       # 7-stage Ukulele KL-NMF + 122ms Strum-Agg + onsetDelayMs + G-C-E-A tuner
│   │   ├── guitar_profile.js         # Steel-string Guitar profile (42 pitches MIDI 38..79 × 12 harmonics + 5-pair stringProfiles)
│   │   ├── guitar_detector.js        # 7-stage Guitar KL-NMF + Weak-h1 Bass Gate + 145ms Strum-Agg + onsetDelayMs + Chuck/Squeak Gates
│   │   ├── vocal_profile.js          # Hindustani Vocal acoustic profile (Male/Female/Auto + 400 noise bands)
│   │   ├── vocal_detector.js         # 6-stage VocalPitchDetector (Wiener-Khinchin NSDF+CMNDF, LHS, HMM, Tanpura sub)
│   │   ├── piano_worklet.js          # Off-main-thread AudioWorkletProcessor (4096/1024 hop + raw currentFrame calibration tap)
│   │   ├── mic.js                    # 4-instrument Mic + HPF + Input Device Picker + BT SCO guard + calibration tap + 4-detector bridge
│   │   ├── latency_calibrator.js     # Acoustic Loopback Chirp FFT Correlator, AudioLatencyStore & 8-Beat TapBeatCalibrator
│   │   ├── latency_modal.js          # Audio & Bluetooth Sync Modal (Live 60 FPS Ball-vs-Beat Preview, Loopback, Tap & Route UI)
│   │   ├── session_recorder.js       # Automatic last-completed-session PCM WAV + telemetry & latency provenance recorder (4 instruments)
│   │   ├── pitch.js                  # Legacy monophonic YIN baseline detector
│   │   ├── synth.js                  # PianoSynthesizer (SF3 + warm felt-piano fallback, mute-safe ignoreMute audition + playChord 18ms roll & metronome)
│   │   ├── ukulele_synth.js          # Warm nylon-string Ukulele synth & 14ms staggered strum engine
│   │   ├── guitar_synth.js           # Steel-string Dreadnought Guitar synth (102/192 Hz EQ + 11ms/string strum)
│   │   ├── vocal_synth.js            # Warm Harmonium / Vocal-Formant Just/12-TET guide synth & Meend glide
│   │   └── midi.js                   # Web MIDI API input manager
│   ├── curriculum/{index,chord_theory,real_songs_l1_l2,levels_1_to_4,levels_5_to_9,demo_songs}.js # Piano L1–L2 (25 parts, 1,260 white-key notes) + chord_theory.js (64 chords, 27-hue CHORD_COLOR_PALETTE & 21 Coming Soon stubs) + L1–L2 Real-Song Suite (19 songs / 24 lessons / 74 parts / 5,611 notes across P/U/G) + legacy demo_songs archive
│   ├── vendor/                                                                  # Zero-CDN Apache-2.0/MIT browser audio worklets + LICENSES.md
│   │   ├── spessasynth/{spessasynth_lib,spessasynth_core,spessasynth_processor.min,stb_vorbis,fflate}.js
│   │   └── signalsmith_stretch/SignalsmithStretch.mjs                           # Self-contained MIT WASM pitch-preserving time-stretcher (incl. clipped nowOut timeMap fix)
│   ├── ukulele/{chords,arranger,curriculum,renderer,fretboard,tuner_dsp,tuner}.js # Ukulele L1–L2 (24 parts, 1,934 notes, 400 bricks, open-string L1.1, 2-part L1.2, frets 0-3) + L3–L9 Coming Soon & 2+2 Tuner
│   ├── guitar/{chords,arranger,curriculum,renderer,fretboard,tuner_dsp,tuner}.js  # Guitar L1–L2 (25 parts, 2,417 notes, 371 bricks, frets 0-3, 305 Chords) + L3–L9 Coming Soon & 3+3 Tuner
│   ├── vocal/{swaras,arranger,curriculum,songs,renderer,swara_board}.js         # Vocal Lv 1–9 (108 parts, 3,513 notes, untouched), 8 Bandishes & Swara Board
│   ├── engine/{fingering,evaluator,game,renderer,keyboard}.js                   # PianoStageRenderer, GameEngine (karaoke sweep + post-tail guard), NoteEvaluator (#5a/#5b/#5c), PianoFingeringEngine, PianoKeyboard
│   ├── gamification/
│   │   ├── progress.js               # 4-way isolated ProgressManager (music_learner_* keys, curriculumVersion: 3 auto-reset, comingSoon L3–L9 skipping; Vocal stays v1 untouched)
│   │   └── feedback.js               # Optional Per-Session Feedback manager (POST/GET /api/feedback, /api/feedback/export, round/clearedAt anti-resurrection, music_learner_session_feedback_v1 fallback)
│   ├── parser/{midi,musicxml,sheet}.js
│   ├── songs/{library,storage}.js
│   └── trainer/
│       ├── curriculum.js             # Piano 28-step calibration steps
│       ├── ukulele_curriculum.js     # Ukulele 31-step calibration steps
│       ├── guitar_curriculum.js      # Steel-String Guitar 36-step (Quick 16 Essential) calibration steps
│       ├── vocal_curriculum.js       # Vocal 18-step (Quick 8) Voice & Tonic Sa calibration steps
│       ├── recorder.js               # 16-bit PCM WAV recorder & peak analyzer
│       ├── storage.js                # 4-way instrument-isolated DatasetStorage
│       └── trainer.js                # 4-instrument Data Trainer modal (61-key, 4-string, 6-string & Vocal Swara guides)
│
├── audio_dataset/
│   ├── samples/                      # 28 Piano WAV recordings (NEVER delete or overwrite)
│   ├── ukulele/samples/              # 31 Ukulele WAV recordings (isolated; NEVER delete or overwrite)
│   ├── guitar/                       # Isolated Steel-String Guitar WAV dataset (ready for real recordings!)
│   └── vocal/                        # Isolated Vocal WAV dataset, manifest & calibrated_profile.json
├── android/                          # Native Android Kotlin/Gradle app (API 26–35, single-source-of-truth APK)
│   └── app/
│       ├── build.gradle.kts          # `syncWebAssets` bundling all 74 JS modules + SignalsmithStretch.mjs + js/vendor + assets/soundfonts + audio_backing/l1_l2 + `noCompress` media extensions (excludes audio_packs/, feedback_data/ & learning_feedback/feedback_log.json)
│       └── src/
│           ├── main/java/com/ojussinghal/learnmusic/
│           │   ├── MainActivity.kt         # Hardware-accelerated WebView, mic/camera/file pickers, AudioRouteMonitor, 4-way ZIP export
│           │   ├── LocalAppServer.kt       # 127.0.0.1 HTTP/1.1 + 64 KB chunked Range `206`/`416` + 18 GET / 17 POST REST parity + media MIME
│           │   ├── AppDataStore.kt         # Persistent songs, 4-way isolated datasets + sessions, isolated `filesDir/backing_cache/` & atomic `filesDir/learning_feedback/feedback_log.json`
│           │   ├── AcousticCalibrator.kt   # Pure-Kotlin 8192-FFT Piano, Ukulele, Guitar (`calibrateGuitar`) & Vocal engine
│           │   ├── MidiFileParser.kt       # Pure-Kotlin SMF parser + 61-key clamping
│           │   ├── AndroidMidiBridge.kt    # Native USB-C/OTG & BLE MIDI bridge
│           │   ├── AudioRouteMonitor.kt    # Native AudioDeviceCallback BT A2DP/BLE/Wired/Speaker monitor + MODE_NORMAL SCO guard
│           │   └── AndroidJsBridge.kt      # `window.LearnMusicAndroid` bridge (wake lock, audio routing/A2DP, 4-way ZIP/JSON, MIDI)
│           └── test/java/com/ojussinghal/learnmusic/
│               ├── LocalAppServerTest.kt   # Concurrent assets + 4-way Piano/Ukulele/Guitar/Vocal isolation tests
│               ├── LocalAppServerRangeAndMediaTest.kt # MIME (.m4a/.opus/.sf3/.wasm), 64 KB Range 206/416, /api/backing/packs & 403 traversal tests
│               ├── FeedbackApiAndStoreTest.kt # 5 JUnit 4 suites: feedback CRUD/upsert/400 validation, filters/summary/export, round/clearedAt preservation, atomic isolation & l1_l2 Range 206
│               ├── AcousticCalibratorTest.kt # Piano, Ukulele, Steel-String Guitar & Male/Female Vocal tests
│               ├── MidiFileParserTest.kt
│               └── AudioRouteMonitorTest.kt # Pure-JVM JUnit 4 audio route classifier, priority, SCO & JSON escaping tests
├── samples/                          # Sample `.mid` and `.musicxml` import fixtures
└── songs_data/                       # Server-persisted repertoire & imported Song JSON files
```

### Local Server Endpoints (`server.py` ↔ Android `LocalAppServer.kt` — Exact 18 GET + 17 POST 1:1 Parity)
- **Songs, MIDI & Real-Song Backing Packs (`2 GET` + `2 POST`)**: `GET /api/songs`, `GET /api/backing/packs` (inventory of bundled `audio_backing/l1_l2/` [`total_l1_l2: 34`], `audio_backing/demos/`, `assets/soundfonts/`, and local `audio_packs/` / Android `filesDir/backing_cache/`), `POST /api/songs/save`, `POST /api/parse-midi`, plus `64 KB` chunked HTTP `Range 206` / `416` (`Cache-Control: public, max-age=86400`, path-traversal `403`) on `/audio_backing/l1_l2/`, `/audio_backing/`, `/assets/soundfonts/`, `/js/vendor/`, and `/audio_packs/<pack_id>/<file>`.
- **Optional Per-Session Feedback (`2 GET` + `1 POST`, isolated `learning_feedback/feedback_log.json` + `round`/`clearedAt` anti-resurrection parity)**:
  - `POST /api/feedback` (validates integer `1..5` rating or non-empty trimmed comment, `400` on invalid input, upsert-by-`id`, preserves `round` & `clearedAt`, thread-safe atomic temp + replace write).
  - `GET /api/feedback` (filters `?instrument=`, `?level=`/`?levelNumber=`, `?lessonId=`, `?partId=`; returns `round`, `clearedAt`, newest-first entries + aggregated summary stats).
  - `GET` & `HEAD /api/feedback/export` (`Content-Type: application/json; charset=utf-8`, `Content-Disposition: attachment; filename="learn_music_feedback.json"`, including `round` & `clearedAt`).
- **Piano Dataset (`audio_dataset/`, `3 GET` + `3 POST`)**: `GET /api/dataset/{summary,profile,zip}`, `POST /api/dataset/{sample,recalibrate,reset}`, Range `GET /audio_dataset/samples/<file>`.
- **Ukulele Dataset (`audio_dataset/ukulele/`, `3 GET` + `3 POST`)**: `GET /api/dataset/ukulele/{summary,profile,zip}`, `POST /api/dataset/ukulele/{sample,recalibrate,reset}`, Range `GET /audio_dataset/ukulele/samples/<file>`.
- **Acoustic Guitar Dataset (`audio_dataset/guitar/`, `3 GET` + `3 POST`, 100% isolated)**:
  - `GET /api/dataset/guitar/summary`, `GET /api/dataset/guitar/profile`, `GET /api/dataset/guitar/zip` (`guitar_acoustic_dataset.zip`).
  - `POST /api/dataset/guitar/sample`, `POST /api/dataset/guitar/recalibrate` (`400` on 0 WAVs; runs `scripts/calibrate_guitar.py --real-wavs` / `AcousticCalibrator.calibrateGuitar`), `POST /api/dataset/guitar/reset` (isolated — never touches Piano, Ukulele, or Vocal).
  - Range `206` `GET /audio_dataset/guitar/samples/<file>`.
- **Vocal Dataset (`audio_dataset/vocal/`, `3 GET` + `3 POST`, 100% isolated)**:
  - `GET /api/dataset/vocal/{summary,profile,zip}`, `POST /api/dataset/vocal/{sample,recalibrate,reset}`, Range `206` `GET /audio_dataset/vocal/samples/<file>`.
- **Last-Session Practice Recordings (`session_recordings/<piano|ukulele|guitar|vocal>/`, `2 GET` + `2 POST`)**:
  - `POST /api/sessions/recording/audio?instrument=<piano|ukulele|guitar|vocal>&sessionId=<id>`, `POST /api/sessions/recording/meta`, `GET /api/sessions/recordings` (optional `?instrument=`), `GET /api/sessions/recordings/<inst>/<id>.json`, Range `GET /session_recordings/<inst>/<id>.wav`.

---

## 14. Android App Architecture, Bidirectional Parity & APK Packaging (`android/`)

The native Kotlin Android app (`com.ojussinghal.learnmusic`, `minSdk 26` / Android 8.0 through `targetSdk 35` / Android 15) supports **100% of Piano, Ukulele, Acoustic Guitar, and Hindustani Vocal features offline** (with optional internet for Gemini Vision OMR) using the exact same single-source-of-truth web codebase:
- **Single-Source Packaging**: Gradle `syncWebAssets` bundles `index.html`, `style.css`, all `74` ES modules under `js/` + `SignalsmithStretch.mjs` (incl. `chord_theory.js`, `real_songs_l1_l2.js`, `feedback.js`, `acoustic_guide_sampler.js`, `js/vendor/` SpessaSynth & SignalsmithStretch worklets, interactive Ukulele & Acoustic Guitar Tuners, and Audio Sync), `assets/` (incl. `8.87 MiB` stereo MIT `assets/soundfonts/studio_band.sf3`), `audio_backing/` (all `34` `.m4a` L1–L2 real-song stems `11.43 MiB`, excluding retired `audio_backing/demos/`), `songs_data/`, and `samples/` into `assets/www/` (never bundling `.gitignore`d `audio_packs/`, `feedback_data/`, `learning_feedback/feedback_log.json` / `*.tmp`, or unused `audio_dataset/*calibrated_profile.json` since defaults compile into `js/audio/*_profile.js` and custom calibrations persist in `filesDir`), with `androidResources { noCompress += listOf("m4a", "opus", "webm", "ogg", "mp3", "aac", "sf3", "sf2", "wasm") }` so `AssetManager.openFd()` serves compressed media directly with zero ZIP overhead.
- **Embedded Loopback Server (`LocalAppServer.kt`) & On-Device Calibrator (`AcousticCalibrator.kt`)**: Full **18 GET + 17 POST** `/api/*` parity (incl. `POST/GET /api/feedback` and `GET`/`HEAD /api/feedback/export` preserving `round`/`clearedAt` anti-resurrection metadata, `HEAD` across all GET `/api/*`, `GET /api/backing/packs` recognizing `pack_manifest.json`/`pack.json`/`manifest.json` with O(1) cached `AssetManager.openFd()` sizing, `/session_recordings/index.json`, and percent-encoded `/audio_packs/`), strict loopback `Host`/`Origin` `403` enforcement (zero wildcard `*` CORS), `SO_REUSEADDR` + process-scoped server handle surviving `recreate()`, wired `AssetManager.openFd()` + `RandomAccessFile` `64 KB` chunked HTTP `Range 206`/`416` streaming (multi-range `200`), streaming temp-file dataset ZIP export (`writeDatasetZipToFile`), RFC 3986 `+`-safe path decoding, strict HTTP/1.1 POST/TE+CL/chunked/`100-continue` framing, bounded daemon worker pool with fast active-socket `stop()`, `fd.sync()` atomic writes + `.corrupt.bak` recovery + `JSONObject.NULL`-safe `AppDataStore.kt` with `200 MB` LRU `session_recordings/` eviction cap, deterministic `(timestamp, id)` feedback sorting + `FeedbackLogState` (`round`/`clearedAt`), reserved metric key validation, and strict 4-way + `backing_cache/` + `learning_feedback/` isolation, multi-tempo/GM-drum-ch-10/overlapping-note/VLQ/EOT/SMPTE-safe `MidiFileParser.kt`, multi-format/downmixed `24 MB`-capped `readWavMono` + honest zero-anchor `calibrated: false` + clean anchor/Guitar-wound-plain/Vocal-tonic-SFM parity in `AcousticCalibrator.kt`, and **8 JUnit suites** incl. `LocalAppServerRangeAndMediaTest.kt`, `FeedbackApiAndStoreTest.kt`, `AndroidJsBridgeTest.kt`, and `AndroidMidiBridgeTest.kt`.
- **Native Hardware, Audio Routing, Multi-Touch & Mobile Ergonomics**: Runtime `RECORD_AUDIO` with queued `onPermissionRequest`, permanent-denial "Open Settings" dark `AlertDialog`, and symmetric `onStart()`/`onStop()` split-screen & MIDI lifecycle (`window.__learnMusicOnAppPause` / `window.__learnMusicOnAppResume`, suspended `AudioContext` auto-resume on dock taps), native `AudioRouteMonitor.kt` (API 33+ `getAudioDevicesForAttributes` active media routing, API 31–35 `MODE_NORMAL` SCO false-positive fix + dynamic comm-device/mode/SCO listeners → `window.__learnMusicOnAudioRouteChange`, trusting explicit boolean `isBluetoothOutput`, `getAudioRoutingInfo()`, and call/redirect-safe `ensureA2dpMediaMode()`), USB-OTG & OS-bridged MIDI (`AndroidMidiBridge.kt` with `PendingOpenTracker` stale-callback guard, per-port `MidiStreamParser` aborted-SysEx recovery, Android-exclusive init, 7-bit velocity `1`, `onNoteOff` release & `#studioMidiBadge`), multi-touch `PointerEvent`s & scrollable mobile hosts on all 4 docks (`PianoKeyboard`, `UkuleleFretboard`, `GuitarFretboard`, `VocalSwaraBoard`) and `#btnAudioSyncTapPad`, portrait Data Trainer `.trainer-arena` stacking, 1-row short-landscape (`max-height: 520px`) header, non-overlapping `.stage-bottom-bar` (`#studioLyricsBar`/`#studioSpeakerSafePill`), mobile scroll cues, Android 15 `enableEdgeToEdge` + `LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS` + `values-v35/themes.xml` + IME `WindowInsets` + dark `AppCompat` dialogs + adaptive monochrome icon, `BuildConfig.DEBUG`-gated console logging + `x-goog-api-key` Gemini header, Gallery/Camera OMR picker (`onShowFileChooser` contract fix + 24h camera cache pruning), `FileProvider` streaming 4-instrument dataset ZIP & `/api/feedback/export` (`learn_music_feedback.json`) share sheet (`AndroidJsBridge.kt`, `MainActivity.kt`), disabled Auto Backup (`allowBackup="false"`, `fullBackupContent="false"`, `res/xml/data_extraction_rules.xml`), background-safe `onRenderProcessGone` recovery, wake lock (incl. Data Trainer), and Back navigation.
- **Mandatory Bidirectional Browser ↔ Android Parity Policy**: Any feature, bug fix, REST route, DSP/calibration update, or UI change completed and tested on Browser OR Android MUST be mirrored and verified on the counterpart platform before committing/pushing.

### Building & Testing the Android APK
```bash
cd android
./gradlew testDebugUnitTest
./gradlew assembleDebug    # android/app/build/outputs/apk/debug/learn-music-debug.apk
./gradlew assembleRelease  # signed via LEARN_MUSIC_KEYSTORE_* or gitignored android/keystore.properties
```

---

## 15. Running, Calibrating & Operating the App

- **GitHub Repository**: [`https://github.com/OjusSinghal/learn-music`](https://github.com/OjusSinghal/learn-music) (`git@github.com:OjusSinghal/learn-music.git`)

### 15.1 Start the Local Server
```bash
cd /Users/ojus/official/piano-app
python3 server.py 8080
```
Open **`http://localhost:8080`**, plug in **headphones**, and switch seamlessly between **Piano**, **Ukulele**, **Guitar**, and **Vocal** in the top bar.

#### One-Click macOS App (Dock / Desktop / Applications)
Build/reinstall `Learn Music.app` via `bash /Users/ojus/official/piano-app/scripts/macos/build_app.sh` (starts `server.py 8080` via `scripts/macos/launch.sh` and opens `http://localhost:8080/`; stop via `launch.sh --stop`).

### 15.2 Offline Calibration & Benchmark Suites
```bash
# Piano 61-key calibration & LOOCV benchmark (28 WAVs in audio_dataset/samples/)
python3 /Users/ojus/official/piano-app/scripts/calibrate_and_benchmark.py

# Ukulele real-WAV calibration (31 WAVs) & OOD synthetic benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --real-wavs
python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --synthetic-benchmark

# Steel-String Acoustic Guitar OOD synthetic benchmark & real-guitar calibration
python3 /Users/ojus/official/piano-app/scripts/calibrate_guitar.py --synthetic-benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_guitar.py --real-wavs

# Hindustani Vocal 5-model synthetic ablation & real-voice calibration
python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --synthetic-benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --real-wavs

# Offline last-session practice analysis (piano | ukulele | guitar | vocal)
python3 /Users/ojus/official/piano-app/scripts/analyze_session.py --latest
```

### 15.3 Studio Controls & Keyboard Shortcuts
- **`Piano | Ukulele | Guitar | Vocal`** *(top header)*: Hot-swaps instrument across Home, Learn, Songs, Studio, Microphone DSP, and Data Trainer.
- **`Space` / `←` `→` / `Escape`**: Play/Pause, Seek `±3s`, Close Modals.
- **`L` / `R`**: Toggle `Left`/`Right` Hands (Piano), `Chords`/`Melody` lanes (Ukulele & Guitar), or `Tanpura`/`Tabla` accompaniment stems (Vocal).
- **`Shift+T`** *(Ukulele or Guitar mode)*: Opens the active interactive **Ukulele Tuner** (5 presets, 2+2 headstock, `1–4` pegs) or **Acoustic Guitar Tuner** (6 presets, 3+3 headstock, `1–6` pegs, `P` play ref, `A` Auto, `C` Chromatic, `Esc` close).
- **Vocal Controls (`.studio-toolbar` `#vocalControlWrap`)**: `M` / `F` Male/Female presets (`C#3` ↔ `G#3`), Tonic `Sa` dropdown (`MIDI 47..60`), `JI` / `12-TET` microtonal tuning toggle.
- **`Play-Along ON/OFF` (`#btnPlayAlongToggle`)**: Mutes/plays only guide notes while **`Backing`** (`#btnBackingToggle`, default `65%`) continues playing stereo accompaniment in headphones.
- **`Sync · 0ms` (`#btnOpenAudioSync` in `footer.control-dock`)**: Opens **Audio & Bluetooth Sync (`#audioSyncModal`)** with output route detection, microphone device selector + BT HFP/SCO ochre warning, `Speakers / Wired (0 ms)` & `Bluetooth Earbuds (~160 ms)` presets, Acoustic Loopback Chirp Calibrator, 8-Beat Tap Fallback (`pointerdown` / `Space`), and Live 60 FPS Ball-vs-Beat Preview + manual fine-tune sliders.
- **`Feedback` (`#btnOpenFeedback` in `footer.control-dock`) & Results Card (`#resultsFeedbackCard`)**: Opens optional per-session `1–5` star rating, quick tags, written feedback, Recent Feedback log, and `/api/feedback/export` JSON download (`learning_feedback/feedback_log.json`).

---

## 16. Antigravity Global Skill, Verification & Roadmap

### 16.1 Synchronized Skill & Automated 6-Stage Verification Suite (`verify_piano_app.sh`)
The `learn-music` Antigravity/Jetski development skill is maintained in **two byte-identical synchronized locations** (`~/.gemini/config/skills/learn-music/` ↔ [`agent-skills/learn-music/`](./agent-skills/learn-music/)):
```bash
rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
  ~/.gemini/config/skills/learn-music/ \
  /Users/ojus/official/piano-app/agent-skills/learn-music/

bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
# Append --with-apk when JDK 17 + Android SDK are installed
```
Validates Python compilation (all `6` scripts + `tools/import_byo_song.py`), permanent **0-legacy-brand global regression check** across the entire repository and skill, `ThreadingTCPServer(q=128)`, Piano/Ukulele/Guitar/Vocal + `docs/PEDAGOGY_9_LEVEL_ROADMAP.md` docs, `ATTRIBUTIONS.md`, `learning_feedback/README.md`, `feedback_data/` archive (`round_1_ukulele_l1_l2_2026-12-09.json`), `js/curriculum/chord_theory.js`, `js/curriculum/real_songs_l1_l2.js`, `js/gamification/feedback.js`, `js/audio/acoustic_guide_sampler.js`, `assets/soundfonts/studio_band.sf3`, & all `34` `audio_backing/l1_l2/*.m4a` stems (`11.43 MiB <= 12 MiB`), zero harsh red/alert/confirm invariants across all **`76`** web files, **`262/262`** matched DOM IDs, `.app-header`/single-row `.studio-toolbar`/`#studioStrumPatternPill`/`#studioDemoPartSwitcher`/`#btnStudioChordGuide`/`#studioMidiBadge`/`#stageCanvas`/`#studioLyricsBar`/`#studioSpeakerSafePill`/`#chordUnlockModal`/`#chordHelpPopover`/`#fingerLegendPopover`/2-row `.control-dock` (`#btnOpenAudioSync`, `#btnOpenFeedback`)/`#audioSyncModal`/`#sessionFeedbackModal`/`#resultsFeedbackCard`/`.keyboard-section` layout (confirming `#learnDemosSection` retired), decoupled Ukulele/Guitar `#DCE3EC` Open-String vs Piano `#48A870` Thumb palettes, Ukulele Stage 5/6 `highHasRealH1`/`lowOddProvesParent`/`octH4Rescued` JS↔Python parity & `session_recorder.js` `earlyLateCount` formula, all **`74` `.js` ES modules** + `SignalsmithStretch.mjs` (`75` total ES modules incl. `6` vendored under `js/vendor/`) + 4-instrument Studio sub-bar mutual exclusion (`l2_4_p4`, `uku_l2_4_p4`, `gtr_l2_4_p4`, `voc_l9_4_p3`) in `jsc`, full 4-instrument + **Researched Levels 1 & 2 Real-Song Curriculum & Levels 3–9 Coming Soon Roadmap** (`19` songs / `24` lessons / `74` musical-form parts / `5,611` notes / `34` stems / `75%` Lyrical / `0%` bleed / `0.000 ms` sync / `0` repetitive identical parts, `60` active lessons / `182` active parts / `9,124` active notes across all 4 instruments, real embedded-WASM `SignalsmithStretch.mjs` clipped `0.85×` Part 1 audio verification, `StemTrackPlayer` `clipEndSec` native + stretched tempo re-anchor slicing, `GameEngine` continuous karaoke lyric sweep + `uku_l2_4_p2` clean cue, `CHORD_COLOR_PALETTE` distinct chord hues & enlarged sentence-case feedback pills across all 4 renderers, `NoteEvaluator` `#5a/#5b/#5c` `isPostSongTail()`, `PianoSynthesizer` `ignoreMute`/`playChord`, `chord_theory.js` `64` chords + `27` chord hues + `21` roadmap stubs, `CURRENT_CURRICULUM_VERSION = 3` auto-reset & `comingSoon` skipping preserving Vocal `v1` untouched, `SessionFeedbackManager` `round`/`clearedAt` anti-resurrection & `AcousticGuideSampler` verified) + Audio Sync regression suites (Piano [`1,260` 100%-white-key notes], Ukulele [`24` parts, `1,934` notes, 100% open-string L1.1 *Rain, Rain, Go Away*, 2-part L1.2, frets `0–3`, `0` fretted solo skips, *Ode to Joy* `E-3` pinned, `400` strum bricks] + Tuner, **Acoustic Guitar** [305 chord entries + chord guides, 8 arranged songs with Down/Up strums + arpeggio mode, `2,417` L1–L2 notes / frets `0–3` / `0` solo skips / `371` strum bricks, `GuitarPolyphonicDetector` weak-$h_1$/10-chord/5-pair/0-FP, `GuitarTunerEngine` 6 presets/`48 Hz` HPF/6-string lock, `GuitarTabRenderer` continuous per-chord-colored strum bricks / muted `×` / arpeggio 0-brick guarantee / `hitTestStrumBrick`, `GuitarFretboard`/`GuitarSynthesizer` mute-safe directional audition, 36-step Quick-16 Trainer, `NoteEvaluator` 4-tier subtle grades, strict arpeggio scoring & `0.125 s` stagger, `GameEngine` 4-way swap / `45 ms` lookahead `0 ms` beat sync, guide duplicate dedup, fretboard handoff & fingering skip, `BackingTrackEngine` on-beat alignment, 4-way `ProgressManager` & `PracticeSessionRecorder`], Vocal [`3,513` notes untouched], and **Audio Sync / Latency Calibration**), concurrent `:8080` HTTP routes (`67` endpoints incl. `/js/curriculum/chord_theory.js`, `/audio_backing/l1_l2/rain_rain_go_away_uku_band.m4a`, `/audio_backing/l1_l2/rain_rain_go_away_vocal.m4a`, `/audio_backing/l1_l2/auld_lang_syne_band.m4a`, `/api/feedback`, `/api/feedback/export`, `/api/backing/packs`, `/audio_backing/l1_l2/ode_to_joy_band.m4a`, `/audio_backing/l1_l2/frere_jacques_vocal.m4a`, `/js/curriculum/real_songs_l1_l2.js`, `/js/gamification/feedback.js`, `studio_band.sf3`, and `/js/audio/acoustic_guide_sampler.js`), **Stage 5 Browser ↔ Android Parity Audit** (exact **18 GET + 17 POST** `/api/*` parity, `64 KB` streaming Range `206` routes, `syncWebAssets` + `noCompress` & `.gitignore` exclusions for `audio_packs/`, `feedback_data/`, unused `audio_dataset/`, and `learning_feedback/feedback_log.json`, `round`/`clearedAt` parity across `server.py` ↔ `AppDataStore.kt`, `LocalAppServerRangeAndMediaTest.kt`, `FeedbackApiAndStoreTest.kt`, `AudioRouteMonitor.kt` + `AudioRouteMonitorTest.kt`, `"guitar"` & `"vocal"` ZIP bridges, `strings.xml` `Music Learner`, Python↔Kotlin calibration & MIDI constant parity, `pointerdown` multi-touch on all 4 docks + Audio Sync Tap Pad + `PointerEvent` popovers + `handleNativeBack()` dismissal incl. `#chordUnlockModal` & `#sessionFeedbackModal`, and 8 Android JUnit suites), and **Stage 6 `README.md` + Global Skill + Repo `agent-skills/` byte-for-byte mirror sync**.

### 16.2 Current Boundaries & Future Roadmap

| Area | Current State | Next-Step Enhancement |
| :--- | :--- | :--- |
| **Steel-String Guitar Real-Instrument Calibration** | Ships ready for immediate acoustic data collection with the 36-step (**Quick 16 Essential**) Guitar Data Trainer (`audio_dataset/guitar/`), `calibrate_guitar.py`, and Android `AcousticCalibrator.calibrateGuitar` (`98.67%` Blind / `100.0%` Hybrid OOD synthetic F1, `0` OctErr, `10/10` 5-pair string separation). | Switch to **Guitar**, open **Data Trainer**, record the Quick 16 (or full 36) steps on your steel-string acoustic guitar, and click **Recalibrate Guitar Detector** to lock in your exact guitar's templates, inharmonicity $B$, and 5-pair string profiles! |
| **Vocal Real-Voice Calibration** | Ships with full 18-step (Quick 8) Male/Female Vocal Voice & Tonic Calibration Trainer, `calibrate_vocal.py`, and Android `AcousticCalibrator.calibrateVocal` (`100.0%` synthetic ablation RPA@25¢, `0%` OER/VFA/Tanpura FP). | Record Quick 8 / 18 steps in your own voice inside Data Trainer and click **Recalibrate Vocal Detector** to lock in your personal `Sa`, range, and vibrato profile. |
| **Ukulele Real-Instrument Profile** | Ships calibrated (`version: "2.0.0-ukulele-calibrated"`, `calibrated: true`) from 31 real WAVs (`97.96%` all-28 / `100%` strummed F1, `0` OctErr, `100%` Frame-1 string classification, **`88.60% -> 96.73%`** across 25 real user session WAV replays). | Add a `High-G | Low-G` UI toggle pill in Ukulele Studio toolbar (DSP & Tuner already support both). |
| **Headphone vs. Open-Speaker Mode** | Optimized for headphones (`Backing` always ON + `Play-Along` guide toggle), with Boersma drone-subtracted ACF for speaker-mode Tanpura bleed in Vocal mode. | Add adaptive loopback AEC inside `piano_worklet.js` for open-speaker Piano, Ukulele & Guitar playback. |
| **Practice Analytics & Offline OMR** | 4-way isolated Stars, XP, 6 Ranks, Daily Streaks, 8 Achievements, last-session WAV/telemetry analysis, and Gemini Vision OMR (`gemini-2.5-flash`). | Add `A–B` measure-looping brackets on Canvas and an offline WASM/ONNX sheet OMR model. |
