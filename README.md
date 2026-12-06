# 🎹🎸🎤 Learn Music — Piano, Ukulele, Acoustic Guitar & Hindustani Classical Vocal Conservatory (Browser & Android)

A zero-dependency, real-time interactive **Piano, Ukulele, Steel-String Acoustic Guitar & Hindustani Classical Vocal** conservatory and play-along web + native Android application engineered to replicate and extend **Yousician** — supporting:
- **5-Octave 61-Key Piano (`C2–C7`, MIDI `36..96`)**
- **Standard High-G Re-Entrant Ukulele (`G4–C4–E4–A4`, frets `0..12`, MIDI `60..81`, Low-G `G3` DSP extensible)**
- **6-String Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`, frets `0..12`, MIDI `40..76`, Drop-D / DADGAD / Open G / Open D `MIDI 38..79` DSP & Tuner extensible)**
- **Hindustani Classical Vocal (Movable Tonic `Sa`: Male `C#3` Kali 1 / Female `G#3` Kali 4 / Auto, 12-Swara 5-Limit Just Intonation & `12-TET`, 22 Shrutis, 10 Bhatkhande Thaats, 7 Taals, 3-Saptak `ṃ/P̣..Ṗ` compass)**

Featuring seamless global **`Piano | Ukulele | Guitar | Vocal`** switching, **stereo headphone backing accompaniment** (studio bands + 4-string Jawari Tanpura & Sa-tuned Tabla), **quadruple Levels 1–9 Structured Curricula (`144` lessons · `432` playable parts · `32,298` curriculum notes)** with **continuous Down & Up chord strum bricks (zero strum+pluck beat overlaps, auto-clamped cleanly before the next note), interactive paused Chord How-To Popover & distinct plucked arpeggio tabs**, **Universal Song Play-Alongs (`8` built-in/server Piano songs auto-arranged for Ukulele, Acoustic Guitar & Vocal Sargam + `8` dedicated Hindustani Raga Bandishes & Taranas + MIDI/MusicXML/Gemini OMR/QuickComposer imports)**, **4-Way Isolated Gamified Mastery Progression**, **Interactive Precision Ukulele (2+2) & Acoustic Guitar (3+3) Tuners**, and **Calibrated Acoustic DSP + Data Trainers** (`28`-step Piano · `31`-step Ukulele · `36`-step / Quick-16 Acoustic Guitar · `18`-step / Quick-8 Vocal Voice & Tonic Calibration).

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

The application runs as a zero-dependency **62-module vanilla ES-module Single Page Application (SPA)** backed by a multi-threaded pure-stdlib Python 3 HTTP/API server (`server.py`, `ThreadingTCPServer`, `request_queue_size = 128`) on desktop and an embedded Kotlin loopback server (`LocalAppServer.kt`) inside the native Android APK. It combines **HTML5 High-DPI 2D Canvas (60 FPS)**, **Web Audio API (`AudioWorklet` + Stereo Headphone Synthesis + Acoustic Loopback Latency Calibration + Acoustic Piano, Nylon Ukulele, Steel-String Dreadnought Guitar & Harmonium/Vocal-Formant Synthesizers)**, **MediaStream API**, and **Web MIDI API**.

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
A dedicated `50px` global `.app-header` (`38px` short landscape phones) holds strictly the brand (`#btnBrandHome` with dynamic `61-Key` / `G-C-E-A` / `E-A-D-G-B-e` / `Sa · C#3` badge), primary view pills (`Home | Learn | Songs | Studio`), the sleek obsidian/champagne **4-way `Piano | Ukulele | Guitar | Vocal` segmented switcher (`#instrumentSwitcher`: `#btnInstrumentPiano`, `#btnInstrumentUkulele`, `#btnInstrumentGuitar`, `#btnInstrumentVocal`)** persisted in `localStorage` (`"yousician_active_instrument"`), and the live gamification pill (`#headerGamificationPill`). Studio-specific controls live strictly inside the single-row `#viewStudio > .studio-toolbar` and the 2-row `footer.control-dock` (**`212/212`** matched DOM IDs):
1. **Minimal Home Page (`#viewHome`)**: Above-the-fold `margin: auto` flex centering with instrument-aware eyebrow (`61-Key Personal Conservatory · C2–C7`, `High-G Ukulele Conservatory · G4–C4–E4–A4`, `Acoustic Guitar Conservatory · E2–A2–D3–G3–B3–E4`, or `Hindustani Classical Vocal Conservatory · Swara, Raga & Taal`), Rank/XP/Streak/Curriculum/Stars mastery strip, 1-click **`Continue Lesson →`**, **Learn** & **Songs** hero cards, quick utilities (*Open Free Studio*, *Import Sheet / MIDI / MusicXML*, dynamic ***Ukulele Tuner · G·C·E·A*** / ***Guitar Tuner · E·A·D·G·B·E*** `#btnHomeOpenTuner` with `#homeTunerLabel`, *Instrument Acoustic Data Trainer*), and milestone chips.
2. **Learn View (`#viewLearn`)**: Zero-overflow `repeat(9, minmax(0, 1fr))` Level `1` → Level `9` rail (`#levelTabsRail`), level banner, quick ***Tuner*** button (`#btnLearnOpenTuner` for Ukulele & Guitar), and expandable 4-lesson × 3-part cards dynamically bound to `PIANO_CURRICULUM` (`108` parts), `UKULELE_CURRICULUM` (`108` parts), `GUITAR_CURRICULUM` (`108` parts), or `VOCAL_CURRICULUM` (`108` parts).
3. **Songs View (`#viewSongs`)**: Unified deduplicated grid with *All* / *Completed* / *In Progress* filters, search, manual checkmarks, and 1-click **`Play Along`**:
   - **Piano, Ukulele & Acoustic Guitar**: All **8** built-in & server songs plus custom imports (auto-arranged into 4-string tab + chords via `UkuleleArranger` in Ukulele mode, or 6-string tab + muted-bass chords via `GuitarArranger` in Guitar mode).
   - **Vocal**: All **8** native Hindustani Vocal pieces (`VOCAL_SONGS`: Raga Bandishes, Sargam Geet & Drut Tarana) PLUS all **8** library & imported songs auto-arranged into movable-`Sa` Sargam melodies via `VocalArranger`.
4. **Studio View (`#viewStudio`)**:
   - **Contextual `.studio-toolbar`**: Mutually exclusive `#studioCurriculumBar` (`← Learn` · context · `Next Part →` · `Free Mode`) vs `#studioSongSelectWrap` + `#btnOpenImport`, subtle **`#studioStrumPatternPill`** (active Ukulele/Guitar strumming pattern or `Arpeggio · Plucked Strings` indicator kept cleanly single-row on desktop), Vocal-only **`#vocalControlWrap`** (`#btnVoiceMale`, `#btnVoiceFemale`, `#vocalSaSelect`, `#btnVocalTuningToggle`), Ukulele-only **`#btnOpenUkuleleTuner`**, Guitar-only **`#btnOpenGuitarTuner`** (with `#studioGuitarTunerBadge`, plus clickable `#tunerDisplay` & `Shift+T` shortcut), `#btnOpenTrainer`, `.mic-control-bar` (live chromatic/chord/swara tuner + noise gate), and `#studioRightHints` (clickable **`#fingerLegendPill`** button with `0` Open in Acoustic Pearl Ivory on Ukulele/Guitar and `T` Thumb in Calm Sage on Piano, opening the viewport-clamped **`#fingerLegendPopover`** explaining each finger number & color with `Enter`/`Space`/`Esc`/click-outside/Android `handleNativeBack()` dismissal ↔ `#vocalLegendPill` in Vocal).
   - **Instrument Stage, Paused Chord How-To Popover & Bottom Dock**: Reuses `#yousicianCanvas` for `YousicianRenderer`, `UkuleleTabRenderer`, `GuitarTabRenderer`, or `VocalPitchRenderer` — and when paused in Ukulele or Guitar mode, hovering or clicking/tapping any continuous chord strum brick opens **`#chordHelpPopover`** (vertical SVG chord diagram, 5-finger dots, barre bar, muted/open markers, active-string sweep arrow, plain-English finger steps, mute-safe `Hear Strum` audition, and live bottom-fretboard preview; closes on Play/`Esc`/Android Back). Toggles `.keyboard-section` (`142px` desktop / `104px` short landscape) cleanly between `#pianoKeyboard` (`61` keys), `#ukuleleFretboard` (`4×12` neck), `#guitarFretboard` (`6×12` / `78`-cell neck with `pan-x` mobile scroll), and `#vocalSwaraBoard` (`25`-pad Harmonium/Swara board). `footer.control-dock` keeps `.dock-scrubber-row` above `.dock-main-row`, relabeling `#btnHandLeft`/`#btnHandRight` dynamically (`Left`/`Right` ↔ `Chords`/`Melody` ↔ `Tanpura`/`Tabla`).

### 2.2 Isolated 4-Way Multi-Instrument Gamification (`js/gamification/progress.js`)
Piano, Ukulele, Acoustic Guitar, and Vocal maintain completely isolated `ProgressManager` stores so Level `1..9` mastery, Song stars, Ranks, Achievements, and `Continue Lesson` pointers never collide:
- **Piano Store**: `localStorage["yousician_piano_progress_v1"]` · `PIANIST_RANKS` (*Initiate → Concert Master*) · `ACHIEVEMENT_DEFINITIONS`.
- **Ukulele Store**: `localStorage["yousician_ukulele_progress_v1"]` · `UKULELE_RANKS` (*Open-String Novice → Conservatory Ukulelist*) · `UKULELE_ACHIEVEMENT_DEFINITIONS`.
- **Acoustic Guitar Store**: `localStorage["yousician_guitar_progress_v1"]` (`GUITAR_STORAGE_KEY`) · `GUITAR_RANKS` (*Open-String Novice `0` → Campfire Strummer `500` → Folk Balladeer `1,500` → Fingerstyle Artisan `3,200` → Fretboard Virtuoso `5,800` → Acoustic Conservatory Master `9,500`*) · `GUITAR_ACHIEVEMENT_DEFINITIONS` (*First Six-String Resonance, Muted-Bass Discipline, Campfire Groove, Travis Picker (95%+), Barre Breaker, Pentatonic Explorer, Full-Neck Voyager, Guitar Conservatory Graduate*).
- **Vocal Store**: `localStorage["yousician_vocal_progress_v1"]` (`VOCAL_STORAGE_KEY`) · `VOCAL_RANKS` (*Shishya → Sangeet Acharya*) · `VOCAL_ACHIEVEMENT_DEFINITIONS`.
- **Shared Mechanics**: Star thresholds (`>=92%` = `3 ★`, `>=75%` = `2 ★`, `>=50%` or Wait completion = `1 ★`), cascading Part → Lesson (`+40 XP`) → Level (`+120 XP`) completion, manual completion toggles, UTC daily streaks, and `#completionModal` triggered by `GameEngine.onSongComplete`.

---

## 3. Quadruple Structured Curricula (Levels 1–9 Piano, Ukulele, Acoustic Guitar & Hindustani Vocal)

All four instruments follow an identical **9 Levels × 4 Lessons × 3 Parts = 108 Playable Parts** conservatory triad (**`144` lessons · `432` parts · `32,298` total curriculum notes**).

### 3.1 Piano Curriculum (`js/curriculum/{index,levels_1_to_4,levels_5_to_9}.js`, `docs/CURRICULUM_RESEARCH.md` — `7,923` Notes, `1,192` Same-Hand Chords)

| Level | Title & Grade Tier | Register (`MIDI`) | Keys & Meters | Solo & Chords Skills (`12 Parts/Level`) |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **Piano Foundations & RH C Position** | `B3..G4` (`59..67`) | `C` · `4/4` (`72–84 BPM`) | RH `C4–G4` steps, skips & first 2-note harmonic dyads (`1-3`, `1-5`) |
| **2** | **Left-Hand Bass & Two-Hand Entry** | `C3..G4` (`48..67`) | `C`, `Am` · `4/4`, `3/4` | LH `C3–G3` bass walks, open 5ths, alternating → Beat-1 two-hand entry |
| **3** | **Primary Chords & Comping Grooves** | `A2..C5` (`45..72`) | `C`, `Am` · `4/4`, `3/4` | Root `C, F, G, Am` triads (`1-3-5` / `5-3-1`), broken chords & comping |
| **4** | **New Keys (`G`, `F`, `Am`), 8ths & Shifts** | `G2..E5` (`43..76`) | `G`, `F`, `Am`, `C` | Straight 8ths, `F#`/`Bb` black keys, `1-2-3-1-2-3-4-5` thumb-under shifts |
| **5** | **Inversions, Slash Chords & Ballads** | `F#2..G5` (`42..79`) | `D`, `Em`, `C`, `G` · `4/4`, `6/8` | 1st/2nd triad inversions, stepwise slash basslines (`C/B`, `D/F#`), ballads |
| **6** | **16th-Note Agility & Classical Alberti Bass** | `E2..A5` (`40..81`) | `C`, `Am`, `G`, `D` · `4/4`, `3/4`, `3/8` | 16th-note runs, Alberti bass (`5-1-3-1`), salon waltz, Baroque imitation |
| **7** | **Minor Scales, 7th Chords & Soul/Blues** | `D2..C6` (`38..84`) | `Am`, `Dm`, `Em`, `F`, `G` | 4-note `maj7`/`m7`/`dom7` voicings, harmonic minor, 12-bar blues & Neo-Soul |
| **8** | **Expressive Polyphony & Modulations** | `C2..E6` (`36..88`) | `Bm`, `Bb`, `Eb`, modulations | Romantic `6/8` nocturne, wide broken tenths/octaves, secondary dominants |
| **9** | **Virtuoso 61-Key Mastery & Capstones** | `C2..C7` (`36..96`) | `C`, `F`, `A`, `D`, `Dm` | Rootless `9th`/`13th` jazz voicings, full `C2..C7` cascades, concert finale |

### 3.2 Ukulele Curriculum (`js/ukulele/curriculum.js`, `docs/UKULELE_CURRICULUM.md` — `9,160` Notes, `1,889` Strum Bricks, `16` Strumming Patterns, `108` Parts, `uku_*` IDs)

| Level | Theme | Keys & Meters | Core Fret Range & Chords | Signature Skills (`Solo`, `Chords`, `Combined`) |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Open Strings & First Single-Finger Chords** | `C`, `Am` · `4/4` (`68–80 BPM`) | Frets `0–3` · `C6`, `C`, `Am`, `C7` | `G–C–E–A` open-string pulse, single-finger pivots, whole/half down-strums |
| **2** | **C Major Scale & Primary Strumming** | `C`, `Am` · `4/4`, `3/4` | Frets `0–3` · `C`, `F`, `G7`, `Am` | Full octave `C4–C5` scale, `F → G7` index pivot, quarter & `D–D–DU` strum |
| **3** | **Full G Major, Island Strum & Folk Melodies** | `C`, `G` · `4/4`, `3/4` | Frets `0–5` · `G`, `C`, `Am`, `F`, `D7` | Full `G [0232]`, syncopated Island Strum (`D–DU–UDU`), `F#` in G Major |
| **4** | **Minor Keys, Syncopated Picking & Pop Grooves** | `Am`, `Dm`, `Em`, `G` | Frets `0–5` · `Dm`, `Em`, `Am`, `C`, `G`, `D` | `Em` staircase (`0432`), natural minor phrasing, dotted-quarter syncopation |
| **5** | **G & D Major Positions & Arpeggio Fingerpicking** | `D`, `G`, `Em` · `4/4`, `6/8` | Frets `0–5` · `D`, `A`, `A7`, `Bm`, `Em`, `G` | `Bm` partial barre (`4222`), `T–I–M–A` rolling arpeggios, `6/8` ballad sway |
| **6** | **Movable Shapes, Bb Barre & 8th-Note Leads** | `F`, `Dm`, `D`, `C` | Frets `1–7` · `Bb`, `Gm`, `Cm`, `F#m`, `E7` | `Bb [3211]` partial barre, movable neck shapes, agile 8th-note scalar runs |
| **7** | **7th Chords, Blues & Jazzy Voicings** | `C`, `Am`, `A`, `G` | Frets `0–7` · `Cmaj7`, `Am7`, `Dm7`, `Fmaj7`, `G7`, `E7` | `ii7–V7–Imaj7` jazz comping, 12-bar ukulele blues, pentatonic blue notes |
| **8** | **Up-the-Neck Melody, Double-Stops & Campanella** | `C`, `G`, `D`, `F` | **Frets `5–12`** (`C5–A5`) | 5th–12th position clarity, 3rd/6th double-stops, harp-like campanella |
| **9** | **Chord-Melody Mastery, Modulations & Capstones** | `C`, `D`, `G`, `Eb` | Full `0–12` neck · `Cadd9`, `Gmaj7`, `B7`, slash chords | Top-string chord-melody arranging, secondary dominants, bossa & capstones |

### 3.3 Steel-String Acoustic Guitar Curriculum (`js/guitar/curriculum.js`, `docs/GUITAR_CURRICULUM.md` — `11,702` Notes, `1,903` Strum Bricks, `19` Strumming Patterns, `108` Parts, `gtr_*` IDs)

| Level | Theme | Keys & Meters | Core Fret Range & Chords | Signature Skills (`Solo`, `Chords`, `Combined`) |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Open Strings & First 2-Finger Chords** | `Em`, `G`, `C` · `4/4` (`68–80 BPM`) | Frets `0–3` · `Em`, `Asus2`, `Em7`, `G6`, `Cadd9` | `E2–E4` wound-vs-plain touch, first treble-string melodies, 2-finger open transitions |
| **2** | **Cowboy Chords & Muted-Bass Discipline** | `Am`, `D`, `C` · `4/4` (`74–88 BPM`) | Frets `0–3` · `E`, `Am`, `A`, `D`, `Dm`, `C`, `G` | Strict 6-string (`E`/`G`), 5-string (`Am`/`A`/`C` mute `E2`), & 4-string (`D`/`Dm` mute `E2, A2`) control |
| **3** | **Campfire Strumming, Anchor Pivots & 3/4 Waltz** | `G`, `D`, `C` · `4/4`, `3/4` | Frets `0–4` · `G`, `Cadd9`, `Em7`, `D`, `Dsus2/4`, `Fmaj7` | Syncopated Campfire Strum (`D–DU–UDU`), ring-finger anchor pivots, `3/4` waltz, `Fmaj7` bridge |
| **4** | **Boom-Chuck Bass-Strum, Dom 7ths & 6/8 Ballad** | `G`, `E`, `Em`, `Am` · `4/4`, `6/8` | Frets `0–5` · `G`, `C`, `D`, `E7`, `A7`, `D7`, `B7` | Alternating wound-bass boom-chuck, 5-string `B7`, `6/8` ballad arpeggio sway |
| **5** | **Fingerpicking Foundations & Travis Picking** | `C`, `G`, `Am` · `4/4` (`76–98 BPM`) | Frets `0–5` · `C`, `Am`, `Fmaj7`, `G`, `Em`, `D`, `E7` | Classical/folk `p–i–m–a` rolling patterns, independent alternating-bass Travis picking |
| **6** | **Full & Partial Barre Chords (`E` & `A` Shapes)** | `F`, `D`, `A`, `Dm` · `4/4`, `2/4` | Frets `1–7` · `F [133211]`, `Bm [x24432]`, `F#m`, `Gm`, `Bb` | Full 6-string `F` barre clarity, 5-string muted-low-E `Bm` barre, movable neck endurance |
| **7** | **Pentatonic/Major Scales, 12-Bar Blues & Jazz** | `Am`, `G`, `E`, `C` · `4/4` | Frets `0–8` · `Am7`, `Dm7`, `E7`, `B7`, `Cmaj7`, `G7` | Box 1/2 pentatonic phrases, 12-bar Delta/Piedmont blues shuffle, `ii7–V7–Imaj7` swing |
| **8** | **Up-the-Neck Soloing (`Frets 5–12`) & Slash Bass** | `C`, `G`, `D`, `E` · `4/4`, `3/4` | **Frets `5–12`** (`E2..E5`) · `G/B`, `D/F#`, `Em/D`, `B/D#` | 5th–12th position fluency, descending slash basslines, parallel 3rd/6th double-stops, pedal-point etude |
| **9** | **Chord-Melody, Bossa Nova & Concert Capstones** | `C`, `Bb`, `D`, `G` · `4/4`, `6/8` | **Full `0–12` Neck** (`40..76`) · `Bbmaj7`, `Dm7b5`, `Gmaj7` | Top-string chord-melody arranging, Bossa Nova clave, secondary dominants, 3-octave grand capstone |

### 3.4 Hindustani Classical Vocal Curriculum (`js/vocal/curriculum.js`, `docs/VOCAL_CURRICULUM.md` — `3,513` Notes, `108` Parts, `voc_*` IDs)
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

---

## 4. Ukulele 4-String Tab Canvas, Fretboard, Tuner & `UkuleleArranger`

- **60 FPS Retina 4-String Tab Renderer (`js/ukulele/renderer.js`)**: Horizontal scrolling fretboard deck (`0=A4` top → `3=G4` bottom, `playheadRatio = 0.26`, `180 px/s`), nut tuning badges + indicator dots, measure-exact chord rail, **continuous chord strum bricks** (`playStyle: "strum"` with stacked directional chevrons `∨`/`↓` Down in conservatory cerulean vs `∧`/`↑` Up in slate-teal-azure, bold left-aligned chord symbol, 4-tier feedback fills, and paused `hitTestStrumBrick()` hover/pin highlight opening `#chordHelpPopover`), **distinct individual plucked tab pills** for `playStyle: "arpeggio"` & `"melody"` (with delicate dashed contour guides, rendered ON TOP of dimmed bricks in Combined Part 3), bouncing 3D guide orb (`computeBallPosition`), Wait halos, muted-lane blur, and compact live mini tuner.
- **Interactive 4×12 Horizontal Neck (`js/ukulele/fretboard.js`)**: `#ukuleleFretboard` inside `.keyboard-section` (`142px`), `52` multi-touch `PointerEvent` cells, 12-TET spacing, pearl inlays (`3,5,7,10,12`), chord badge, unison-chord target dots (including live preview when inspecting a brick in `#chordHelpPopover`), and open-string nut dots (suppressed when `detectedFret > 0`).
- **Interactive Precision Ukulele Tuner (`js/ukulele/tuner_dsp.js`, `js/ukulele/tuner.js`)**: Launchable in 1 click from Home (`#btnHomeOpenTuner`), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenUkuleleTuner` or clicking `#tunerDisplay`), or `Shift+T` in Ukulele mode. Dedicated zero-allocation sub-cent monophonic DSP (`90–2600 Hz` bandpass, **`95 Hz`** live mic HPF via `mic.setTunerMode(true)`, `8192`-pt Wiener–Khinchin NSDF+CMNDF + odd-harmonic prominence verifier across `98–1150 Hz`), **5 presets** (*High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + Chromatic + `A4 (430–450 Hz)`, 2+2 SVG headstock with reference-tone pegs, 60 FPS needle dial + `550 ms` hold-to-lock (`100.0%` on `224/224` real recorded open-string frames, `< 0.3¢` error).
- **Universal `UkuleleArranger` & 229-Shape Chord Engine (`js/ukulele/{chords,arranger}.js`)**: Automatically converts every Piano/server/imported song into dual-track Ukulele JSON (`lane: "melody"` via 2nd-Order Viterbi DP + beat-anchored Down & Up `lane: "chords"` strum bricks [`565` bricks across 8 songs] or optional `chordPlayStyle: "arpeggio"`) with `0` simultaneous same-string collisions, plus `getUkuleleChordGuide()` / `describeUkuleleChordHowTo()` plain-English fingering helpers.

---

## 5. Steel-String Acoustic Guitar 6-String Tab Canvas, 78-Cell Fretboard, 3+3 Tuner & `GuitarArranger`

- **60 FPS Retina 6-String Tab Renderer (`js/guitar/renderer.js`)**: Horizontal scrolling 6-string tab (`0=e4` thinnest plain steel top → `5=E2` thickest wound phosphor-bronze bottom), progressive bronze vs steel rail rendering, measure-exact chord rail, **continuous active-string-span chord strum bricks** (`playStyle: "strum"` with stacked directional chevrons `∨`/`↓` Down Cerulean vs `∧`/`↑` Up Slate-Teal-Azure, bold chord symbol, slate muted-string `×` badges on skipped bass strings, and paused `hitTestStrumBrick()` hover/pin highlight opening `#chordHelpPopover`), **distinct individual plucked fret pills** for `playStyle: "arpeggio"` (PIMA, Travis picking pinches, single-string Boom-Chuck bass hits) & `"melody"` (drawn crisply ON TOP of bricks in Combined Part 3), uniform-gravity parabolic guide orb (`computeBallPosition`), Wait breathing halos, muted-lane blur, and compact live mini tuner.
- **Interactive 6×12 (78-Cell) Horizontal Guitar Neck (`js/guitar/fretboard.js`)**: `#guitarFretboard` inside `.keyboard-section` (`142px` desktop / `104px` short landscape, horizontal `pan-x` touch scroll on phones), `78` multi-touch `PointerEvent` cells, proportional 12-TET frets, classic pearloid inlay dots at `3, 5, 7, 9` & double-dot at `12`, wound-bronze vs plain-steel wires, nut muted `X` (`.is-muted`), barre span overlay (`.gtr-barre-layer`/`.gtr-barre-bar`), chord badge, live paused-popover chord preview, and open-string tuner dots suppressed whenever `detectedFret > 0`.
- **Interactive Precision Acoustic Guitar Tuner (`js/guitar/tuner_dsp.js`, `js/guitar/tuner.js`)**: Launchable in 1 click from Home (`#btnHomeOpenTuner` → *"Guitar Tuner · E·A·D·G·B·E"*), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenGuitarTuner` or clicking `#tunerDisplay`), or `Shift+T` in Guitar mode. Dedicated zero-allocation sub-cent monophonic DSP (`48–3200 Hz` bandpass, **`48 Hz`** live mic HPF override via `mic.setTunerMode(true)` while preserving `95 Hz` for Ukulele!, `8192`-pt Wiener–Khinchin NSDF+CMNDF + `{h1,h3,h5,h7}` odd-harmonic prominence sub-octave verifier across **`55–1200 Hz` `A1..D6`**, safe up to `96 kHz`), **6 tuning presets** (*Standard `EADGBE`*, *Drop D `DADGBE`*, *Half-Step Down `Eb`*, *DADGAD*, *Open G `DGDGBD`*, *Open D `DADF#AD`*) + **Chromatic** + **`A4 (430–450 Hz)`**, physically accurate **3+3 dreadnought SVG headstock** (warm bronze bass vs plain steel treble, clickable reference-tone pegs `1–6` with automatic speaker self-hearing suppression), 60 FPS Retina Canvas dial (`±4¢` sage zone + `550 ms` circular hold-to-lock halo + `3.5 s` stability trace). Verified: `0% h1` `E2` MAE **`0.201¢`**, `0% h1` Drop-D `D2` MAE **`0.168¢`** @ `48 kHz` / **`0.344¢`** @ `96 kHz` (`0` octave errors), `E4` MAE **`0.090¢`**, `6/6` string hold-to-lock, `0` silence FP.
- **Universal `GuitarArranger` & 305-Entry Chord Engine (`js/guitar/{chords,arranger}.js`)**: **`305` entries / `221` canonical shapes / `80` barre shapes** across all 12 roots, 16 qualities, 24 acoustic slash chords, `7sus4`, enharmonic synonyms, plus algorithmic `voiceGuitarChord` fallback and `getGuitarChordGuide()` / `describeGuitarChordHowTo()` plain-English fingering + barre + muted-bass helpers. Automatically converts all **8** built-in/server Piano songs (`wise_men_say`, `yousician_groove`, `fur_elise`, `ode_to_joy`, `canon_in_d`, `amazing_grace`, `happy_birthday`, `minuet_in_g`) and any imported MIDI/MusicXML/OMR piece into concert-pitch 6-string dual-lane tab (`40..76`, 2nd-Order Viterbi DP melody + beat-anchored muted-bass-respecting 4/5/6-string Down & Up strum bricks [`565` bricks across 8 songs] or optional `chordPlayStyle: "arpeggio"`) with **`0` simultaneous same-string collisions** and exact `pitch === openMidi + fret`.

---

## 6. Hindustani Vocal Pitch-Lane Canvas, 25-Pad Swara Board & `VocalArranger`

- **60 FPS Retina Vocal Pitch-Lane Canvas (`js/vocal/renderer.js` — `VocalPitchRenderer`)**: Dynamic 3-Saptak pitch canvas (`Mandra ṃ/P̣..Ṇ` → `Madhya S..N` → `Taar Ṡ..Ṗ`), prominent Achal `Sa`/`Pa` anchor lines, left Bhatkhande Swara rail (Latin Sargam + Devanagari + vector diacritics), Taal cycle barlines + **`Sam (✕)` / `Khali (○)` / `Taali (2,3)`** badges, top Raga/Thaat/Taal/`Sa` HUD chip, sustained swara ribbons with live coverage fill & `Meend` curves, Wait-mode breathing pitch-lock halo (`waitLockProgress`), bouncing acoustic-ivory guide orb (`computeBallPosition`), real-time continuous sung pitch curve ribbon, and live Swara + Cents + Ornament mini tuner capsule.
- **Interactive 25-Pad 3-Saptak Harmonium / Swara Dock (`js/vocal/swara_board.js`)**: `#vocalSwaraBoard` (`142px` desktop / `104px` short landscape) with `25` chromatic pads (`-5..+19`, `P̣..Ṗ`), `22px` live sung-pitch rail + orb + Swara/cents needle, and full multi-touch `PointerEvent`s.
- **Native Hindustani Vocal Repertoire (`js/vocal/songs.js` — `8` Songs · `457` Notes)** & **Universal Movable-`Sa` `VocalArranger` (`js/vocal/arranger.js`)**: All 8 native Bandishes/Sargam Geet/Drut Tarana PLUS all 8 library/imported songs auto-arranged into monophonic (`0` overlaps) movable-`Sa` Sargam scores with real-time `transposeVocalSong()`.

---

## 7. Stereo Headphone Backing Band (incl. Tanpura & Tabla) vs. Play-Along Guide Toggle

Engineered for **headphone play-along** across all 4 instruments, `BackingTrackEngine` (`js/audio/backing_track.js`), `PianoSynthesizer` (`js/audio/synth.js`), `UkuleleSynthesizer` (`js/audio/ukulele_synth.js`), `GuitarSynthesizer` (`js/audio/guitar_synth.js` — metallic `11 ms` pick transient, `102 Hz` $A_0$ + `192 Hz` $T(1,1)$ dreadnought soundbox EQ, `11 ms/string` 6-string strum), `VocalSynthesizer` (`js/audio/vocal_synth.js`), and `GameEngine` (`js/engine/game.js`) share **one `AudioContext`** with a strict two-bus split:

| Audio Control | Engine Property & UI Control | Default | Exact Headphone Behavior |
| :--- | :--- | :---: | :--- |
| **Song Backing Music** | `game.backingAudioEnabled` (`#btnBackingToggle` + `#backingVolumeSlider`) | **`ON` (`65%`)** | **ALWAYS plays** while advancing (`isPlaying && !isWaiting`) — synthesizing `6` studio grooves (`warm_pad`, `acoustic_pop`, `classical_strings`, `waltz_chamber`, `jazz_brushes`, `cinematic_pulse`) for Piano/Ukulele/Guitar AND **`7` Hindustani Tanpura + Tabla cycles** (`tanpura_free`..`tanpura_ektaal`) — **even when `Play-Along` is `OFF`!** |
| **Play-Along Guide Notes** | `game.referenceAudioEnabled` (`#btnPlayAlongToggle`) | **`ON`** | **Exclusively plays or mutes guide notes** (`PianoSynthesizer`, `UkuleleSynthesizer`, `GuitarSynthesizer`, or `VocalSynthesizer`). |
| **Vocal Accomp Stems** | `game.setVocalLayer("tanpura"\|"tabla", bool)` (`#btnHandLeft`/`#btnHandRight` in Vocal) | **`ON` / `ON`** | Independently toggles Tanpura drone and Tabla theka without ever muting vocal pitch evaluation. |

- **Zero Hanging Voices & `0 ms` Beat-Phase Lock**: `BackingTrackEngine` anchors `acoustic_pop`, `warm_pad`, `waltz_chamber`, and `cinematic_pulse` harmonic arps and audible felt-beater kicks strictly on primary beats (with exact integer-beat count-in across `2/4`, `3/4`, `4/4`, `6/8`, `3/8`), while `GameEngine` uses **`45 ms` hardware Web Audio lookahead** to lock Metronome clicks, `BackingTrackEngine`, and Play-Along guide notes/strums with `0 ms` drift across all tempo multipliers (`0.5×..1.25×`). Beginner Ukulele & Guitar solos, strums, and arranged chord tracks land squarely on integer beats (`k * 60 / bpm`), with subdivisions falling cleanly between anchored beats. Pause, Wait freeze, seek, restart, instrument switch, or app background releases 100% of voices cleanly in `30 ms` (`getActiveVoiceCount() === 0`).
- **Audio & Bluetooth Earbuds Sync (`#btnOpenAudioSync`, `#audioSyncModal`, `js/audio/{latency_calibrator,latency_modal}.js`, `GameEngine`, `AudioRouteMonitor.kt`)**:
  - **Tempo-Scaled Dual-Clock Compensation (`GameEngine`)**: Keeps `currentTime` purely visual (all 4 renderers, bouncing balls, scrubber, Wait freeze) while scheduling Metronome, `BackingTrackEngine`, and Play-Along synths ahead at `audioScheduleTime = currentTime + audioVisualOffsetSec * tempoMultiplier` (clamped to `waitCutoff` in Wait Mode so upcoming beats never pre-fire while frozen) and evaluating acoustic `"mic"` input + score-informed priors + Vocal pitch traces at `evalTime = currentTime + (audioVisualOffset - micRoundTrip - dspLatency - onsetDelay) * tempoMultiplier` with a Flow miss-clock guard (while `"midi"` and `"ui"` inputs stay at `currentTime`, and uncalibrated `0 ms` Speakers/Wired remains 100% bit-identical).
  - **Acoustic Loopback Calibrator (`AcousticLoopbackCalibrator`) & 8-Beat Tap Fallback (`TapBeatCalibrator`)**: Emits a `400 ms` `-36 dBFS` Bluetooth A2DP wake-up carrier + `7` Hann-tapered `900–4500 Hz` log-sweep chirps on `mic.getAudioContext()` matched against `AudioWorkletGlobalScope.currentFrame`-stamped raw `128`-sample `calChunk` frames (`piano_worklet.js` `setCalibrationMode`) using pure-JS Float64 Radix-2 FFT analytic-envelope cross-correlation (`< 0.05 ms` synthetic accuracy, `0` silence/noise FP, MAD outlier rejection), splitting measured hardware round-trip into `audioVisualOffsetMs` (`38 ms` desktop / `60 ms` Android baseline) and `micRoundTripMs`, alongside a mic-free 8-beat tap pad (`pointerdown` + `Space`) and live 60 FPS bouncing-ball + `Test Beat` visual preview canvas (`#audioSyncPreviewCanvas`).
  - **Microphone Input Picker, Bluetooth HFP/SCO Guard & Auto-Revert on Unplug**: `PianoMicrophone` exposes `listInputDevices()`, `listOutputDevices()`, `setInputDeviceId()`, auto-prefers Built-In mics over BT headset mics, flags `<= 16 kHz` HFP/SCO collapse in calm ochre (`#D9B86C`), and forwards Ukulele/Guitar strum-buffer `onsetDelayMs` (`0..160 ms`). `AudioLatencyStore` (`localStorage["yousician_audio_latency_v1"]`) saves profiles per output route and pairs with Browser `devicechange` + Android `AudioRouteMonitor.kt` (`getAudioRoutingInfo()`, `ensureA2dpMediaMode()`, `AudioDeviceCallback` → `window.__learnMusicOnAudioRouteChange`) so disconnecting earbuds auto-reverts to `Speakers / Wired (0 ms)` and reconnecting restores the saved Bluetooth profile.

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

- **Live Chord-Melody & Solo Robustness (`js/audio/ukulele_detector.js` ↔ `scripts/calibrate_ukulele.py`)**: Stage 5 adds real-fundamental (`highHasRealH1 = highH1 >= highH2 * 0.65`) and parent odd-harmonic (`lowOddProvesParent = lowH3 > highH2 * 1.5 && lowH3 > lowH1 * 0.55`) octave-overtone verification so bright open plucks (`A4` `h4` spikes) and dual-polarization `h1`-beating dips never emit phantom `+12` (`A5`) overtones. Stage 6 adds 4-voice cap hold-preservation (preventing temporarily masked ringing strings like open `C4` from dropping `wasHeld` and re-firing), transient `h1`-collapse clearing (`h1Now < prevKeyH1 * 0.60 && !isRmsAttack` clearing `keyH1Jumped` on sympathetic body-thump spikes), per-string re-attack detection (`strongStringReattack` using `max(prevKeyH1, prev2KeyH1)`), decaying `+12` post-trigger suppression (`320 ms`), and symmetric `isDecayingReentry` (`!isRmsAttack && !strumActive` across expected and unexpected pitches so quiet `spectralFlux` decay flickers never trigger phantom wrong notes). Stage 7 anchors `h2..h6` harmonic peak search across both `h·f1` and nominal `h·f0` (immune to Frame-1 Helmholtz body-thump pitch pulls), tracks `h5/h6` Parseval upper-harmonic brightness (resolving `1/3`-node comb-filter `r3` nulls on Open `G4`), and applies goodness-of-fit confidence scaling — verified at **`100.0%` (`130/130` Perfect, `0` Missed, `0` Wrong)** across live recorded sessions `uku_l1_1_p1/p2/p3` & `uku_l1_2_p1`, **`31/31` (`100%`)** exact blind/calibrated JS calibration WAVs, and **`6/6` (`100%`)** Frame-1 string-position separation.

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
- **Calm Conservatory Palette (Zero Harsh Reds `#EF4444`/`#F87171`/`#B91C1C`, Zero Harsh Banners, Zero `alert`/`confirm`)**:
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

---

## 13. Project Structure & HTTP API Reference

```text
piano-app/
├── index.html                        # Multi-view SPA shell (212/212 DOM IDs, 4-way switch, Audio Sync Modal, Chord How-To & Finger Color Guide Popovers, Uku & Guitar Tuners)
├── style.css                         # Studio Obsidian & Acoustic Ivory UI (Piano, Ukulele, Guitar & Vocal responsive styles)
├── server.py                         # Pure-Python 3 ThreadingTCPServer(q=128) HTTP & 15 GET + 16 POST REST API server
├── README.md                         # Living architecture, curriculum, DSP & developer guide
├── NOTE_DETECTION_RESEARCH.md        # Piano polyphonic DSP research
├── PIANO_FINGERING_RESEARCH.md       # Piano ergonomic Viterbi DP fingering research
├── CALIBRATION_BENCHMARK_REPORT.md   # 28-sample Piano calibration & benchmark tables
│
├── docs/
│   ├── CURRICULUM_RESEARCH.md        # Piano Levels 1–9 pedagogy & syllabus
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
├── js/                               # 62 Zero-Dependency Vanilla ES Modules
│   ├── app.js                        # 4-instrument PianoApp router, Studio, Audio Sync & Gamification controller
│   ├── audio/
│   │   ├── backing_track.js          # Stereo headphone engine (6 studio grooves + 7 Tanpura/Tabla Taals)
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
│   │   ├── synth.js                  # Multi-harmonic Web Audio Piano synth & wooden metronome
│   │   ├── ukulele_synth.js          # Warm nylon-string Ukulele synth & 14ms staggered strum engine
│   │   ├── guitar_synth.js           # Steel-string Dreadnought Guitar synth (102/192 Hz EQ + 11ms/string strum)
│   │   ├── vocal_synth.js            # Warm Harmonium / Vocal-Formant Just/12-TET guide synth & Meend glide
│   │   └── midi.js                   # Web MIDI API input manager
│   ├── curriculum/{index,levels_1_to_4,levels_5_to_9}.js                        # Piano Lv 1–9 (108 parts, 7,923 notes)
│   ├── ukulele/{chords,arranger,curriculum,renderer,fretboard,tuner_dsp,tuner}.js # Ukulele Lv 1–9 (108 parts, 9,160 notes, 16 patterns), Strum Bricks & 2+2 Tuner
│   ├── guitar/{chords,arranger,curriculum,renderer,fretboard,tuner_dsp,tuner}.js  # Guitar Lv 1–9 (108 parts, 11,702 notes, 19 patterns), 305 Chords, Strum Bricks & 3+3 Tuner
│   ├── vocal/{swaras,arranger,curriculum,songs,renderer,swara_board}.js         # Vocal Lv 1–9 (108 parts, 3,513 notes), 8 Bandishes & Swara Board
│   ├── engine/{fingering,evaluator,game,renderer,keyboard}.js
│   ├── gamification/progress.js      # 4-way isolated ProgressManager (Piano, Ukulele, Guitar & Vocal ranks/achievements)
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
│       ├── build.gradle.kts          # `syncWebAssets` bundling all 62 JS modules + profiles into `assets/www/`
│       └── src/
│           ├── main/java/com/ojussinghal/learnmusic/
│           │   ├── MainActivity.kt         # Hardware-accelerated WebView, mic/camera/file pickers, AudioRouteMonitor, 4-way ZIP export
│           │   ├── LocalAppServer.kt       # 127.0.0.1 HTTP/1.1 + Range `206` + 15 GET / 16 POST REST parity
│           │   ├── AppDataStore.kt         # Persistent songs & 4-way isolated Piano/Ukulele/Guitar/Vocal datasets + sessions
│           │   ├── AcousticCalibrator.kt   # Pure-Kotlin 8192-FFT Piano, Ukulele, Guitar (`calibrateGuitar`) & Vocal engine
│           │   ├── MidiFileParser.kt       # Pure-Kotlin SMF parser + 61-key clamping
│           │   ├── AndroidMidiBridge.kt    # Native USB-C/OTG & BLE MIDI bridge
│           │   ├── AudioRouteMonitor.kt    # Native AudioDeviceCallback BT A2DP/BLE/Wired/Speaker monitor + MODE_NORMAL SCO guard
│           │   └── AndroidJsBridge.kt      # `window.LearnMusicAndroid` bridge (wake lock, audio routing/A2DP, 4-way ZIP/JSON, MIDI)
│           └── test/java/com/ojussinghal/learnmusic/
│               ├── LocalAppServerTest.kt   # Concurrent assets + 4-way Piano/Ukulele/Guitar/Vocal isolation tests
│               ├── AcousticCalibratorTest.kt # Piano, Ukulele, Steel-String Guitar & Male/Female Vocal tests
│               ├── MidiFileParserTest.kt
│               └── AudioRouteMonitorTest.kt # Pure-JVM JUnit 4 audio route classifier, priority, SCO & JSON escaping tests
├── samples/                          # Sample `.mid` and `.musicxml` import fixtures
└── songs_data/                       # Server-persisted repertoire & imported Song JSON files
```

### Local Server Endpoints (`server.py` ↔ Android `LocalAppServer.kt` — Exact 15 GET + 16 POST 1:1 Parity)
- **Songs & MIDI (`1 GET` + `2 POST`)**: `GET /api/songs`, `POST /api/songs/save`, `POST /api/parse-midi`.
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
- **Single-Source Packaging**: Gradle `syncWebAssets` bundles `index.html`, `style.css`, all `62` ES modules under `js/` (including interactive Ukulele & Acoustic Guitar Tuners and the Audio & Bluetooth Sync modal/calibrator), `assets/`, `songs_data/`, `samples/`, and optional `calibrated_profile.json` files (Piano, Ukulele, Guitar, Vocal) into `assets/www/`.
- **Embedded Loopback Server (`LocalAppServer.kt`) & On-Device Calibrator (`AcousticCalibrator.kt`)**: Full **15 GET + 16 POST** `/api/*` parity, Range `206` WAV streaming, isolated 4-instrument storage, and pure-Kotlin 8192-FFT calibration across Piano, Ukulele, **Acoustic Guitar (`calibrateGuitar` mirroring `scripts/calibrate_guitar.py` 1:1)**, AND Vocal (`calibrateVocal`).
- **Native Hardware, Audio Routing, Multi-Touch & Mobile Ergonomics**: Runtime `RECORD_AUDIO`, native `AudioRouteMonitor.kt` (`AudioDeviceCallback` → `window.__learnMusicOnAudioRouteChange`, `getAudioRoutingInfo()`, and `ensureA2dpMediaMode()` forcing `MODE_NORMAL` + clearing BT SCO so WebView keeps 48 kHz A2DP stereo earbuds), USB-C/OTG & BLE MIDI (`AndroidMidiBridge.kt`), multi-touch `PointerEvent`s on `PianoKeyboard`, `UkuleleFretboard`, `GuitarFretboard`, `VocalSwaraBoard`, and the Audio Sync 8-Beat Tap Pad, portrait + short-landscape (`max-height: 520px`) phone/tablet CSS + safe-area insets, Gallery/Camera OMR picker, `FileProvider` 4-instrument ZIP/JSON share sheet (`AndroidJsBridge.kt`, `MainActivity.kt`), wake lock, Back navigation, and background audio pause.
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
Validates Python compilation (all `6` scripts), `ThreadingTCPServer(q=128)`, Piano/Ukulele/Guitar/Vocal docs, zero harsh red/alert/confirm invariants across all **`64`** web files, **`212/212`** matched DOM IDs, `.app-header`/single-row `.studio-toolbar`/`#studioStrumPatternPill`/`#chordHelpPopover`/`#fingerLegendPopover`/2-row `.control-dock` (`#btnOpenAudioSync`)/`#audioSyncModal`/`.keyboard-section` layout, decoupled Ukulele/Guitar `#DCE3EC` Open-String vs Piano `#48A870` Thumb palettes, Ukulele Stage 5/6 `highHasRealH1`/`lowOddProvesParent` JS↔Python parity & `session_recorder.js` `earlyLateCount` formula, all **`62` ES modules** + 4-instrument Studio sub-bar mutual exclusion in `jsc`, full 4-instrument + Audio Sync regression suites (Piano, Ukulele [`9,160` notes, `16` patterns, `1,889` strum bricks, `3` arpeggio P1 parts, `0` P3 strum+pluck overlaps & next-note brick clamping] + Tuner, **Acoustic Guitar** [305 chord entries + chord guides, 8 arranged songs with Down/Up strums + arpeggio mode, 108 curriculum parts / `11,702` notes / `19` patterns / `1,903` strum bricks / `7` arpeggio P1 parts + Boom-Chuck bass plucks / `0` P3 strum+pluck overlaps & next-note brick clamping, `GuitarPolyphonicDetector` weak-$h_1$/10-chord/5-pair/0-FP, `GuitarTunerEngine` 6 presets/`48 Hz` HPF/6-string lock, `GuitarTabRenderer` continuous strum bricks / muted `×` / arpeggio 0-brick guarantee / `hitTestStrumBrick`, `GuitarFretboard`/`GuitarSynthesizer` mute-safe directional audition, 36-step Quick-16 Trainer, `NoteEvaluator` 4-tier subtle grades, strict arpeggio scoring & `0.125 s` stagger, `GameEngine` 4-way swap / `45 ms` lookahead `0 ms` beat sync, guide duplicate dedup, fretboard handoff & fingering skip, `BackingTrackEngine` on-beat alignment, 4-way `ProgressManager` & `PracticeSessionRecorder`], Vocal, and **Audio Sync / Latency Calibration** [chirp FFT correlation `< 1 ms` error + `0 FP`, `AudioLatencyStore` BT auto-revert/restore, `TapBeatCalibrator`, worklet `setCalibrationMode`, mic HPF & BT SCO `<= 16 kHz` warning + `onsetDelayMs`, `GameEngine` tempo-scaled dual-clock / Wait clamp / `mic` vs `midi`/`ui` separation / Flow miss guard, and `PracticeSessionRecorder` `playback.latency`]), concurrent `:8080` HTTP routes, **Stage 5 Browser ↔ Android Parity Audit** (exact **15 GET + 16 POST** `/api/*` parity, Range routes, `syncWebAssets` & MIME, `AudioRouteMonitor.kt` + `AudioRouteMonitorTest.kt` + `getAudioRoutingInfo`/`ensureA2dpMediaMode`/`__learnMusicOnAudioRouteChange`, `"guitar"` & `"vocal"` ZIP bridges, Python↔Kotlin Piano/Ukulele/Guitar/Vocal calibration & MIDI constant parity, `pointerdown` multi-touch on all 4 docks + Audio Sync Tap Pad + `PointerEvent` chord & finger-legend popovers + `handleNativeBack()` dismissal, Kotlin unit tests), and **Stage 6 `README.md` + Global Skill + Repo `agent-skills/` byte-for-byte mirror sync**.

### 16.2 Current Boundaries & Future Roadmap

| Area | Current State | Next-Step Enhancement |
| :--- | :--- | :--- |
| **Steel-String Guitar Real-Instrument Calibration** | Ships ready for immediate acoustic data collection with the 36-step (**Quick 16 Essential**) Guitar Data Trainer (`audio_dataset/guitar/`), `calibrate_guitar.py`, and Android `AcousticCalibrator.calibrateGuitar` (`98.67%` Blind / `100.0%` Hybrid OOD synthetic F1, `0` OctErr, `10/10` 5-pair string separation). | Switch to **Guitar**, open **Data Trainer**, record the Quick 16 (or full 36) steps on your steel-string acoustic guitar, and click **Recalibrate Guitar Detector** to lock in your exact guitar's templates, inharmonicity $B$, and 5-pair string profiles! |
| **Vocal Real-Voice Calibration** | Ships with full 18-step (Quick 8) Male/Female Vocal Voice & Tonic Calibration Trainer, `calibrate_vocal.py`, and Android `AcousticCalibrator.calibrateVocal` (`100.0%` synthetic ablation RPA@25¢, `0%` OER/VFA/Tanpura FP). | Record Quick 8 / 18 steps in your own voice inside Data Trainer and click **Recalibrate Vocal Detector** to lock in your personal `Sa`, range, and vibrato profile. |
| **Ukulele Real-Instrument Profile** | Ships calibrated (`version: "2.0.0-ukulele-calibrated"`, `calibrated: true`) from 31 real WAVs (`97.96%` all-28 / `100%` strummed F1, `0` OctErr, `100%` Frame-1 string classification). | Add a `High-G | Low-G` UI toggle pill in Ukulele Studio toolbar (DSP & Tuner already support both). |
| **Headphone vs. Open-Speaker Mode** | Optimized for headphones (`Backing` always ON + `Play-Along` guide toggle), with Boersma drone-subtracted ACF for speaker-mode Tanpura bleed in Vocal mode. | Add adaptive loopback AEC inside `piano_worklet.js` for open-speaker Piano, Ukulele & Guitar playback. |
| **Practice Analytics & Offline OMR** | 4-way isolated Stars, XP, 6 Ranks, Daily Streaks, 8 Achievements, last-session WAV/telemetry analysis, and Gemini Vision OMR (`gemini-2.5-flash`). | Add `A–B` measure-looping brackets on Canvas and an offline WASM/ONNX sheet OMR model. |
