# 🎹🎸🎤 Learn Music — Piano, Ukulele & Hindustani Classical Vocal Conservatory (Browser & Android)

A zero-dependency, real-time interactive **Piano, Ukulele & Hindustani Classical Vocal** conservatory and play-along web + native Android application engineered to replicate and extend **Yousician** — supporting:
- **5-Octave 61-Key Piano (`C2–C7`, MIDI `36..96`)**
- **Standard High-G Re-Entrant Ukulele (`G4–C4–E4–A4`, frets `0..12`, MIDI `60..81`, Low-G `G3` DSP extensible)**
- **Hindustani Classical Vocal (Movable Tonic `Sa`: Male `C#3` Kali 1 / Female `G#3` Kali 4 / Auto, 12-Swara 5-Limit Just Intonation & `12-TET`, 22 Shrutis, 10 Bhatkhande Thaats, 7 Taals, 3-Saptak `ṃ/P̣..Ṗ` compass)**

Featuring seamless global **`Piano | Ukulele | Vocal`** switching, **stereo headphone backing accompaniment** (studio bands + 4-string Jawari Tanpura & Sa-tuned Tabla), **triple Levels 1–9 Structured Curricula (`108` lessons · `324` playable parts · `20,526` curriculum notes)**, **Universal Song Play-Alongs (`8` built-in/server Piano songs auto-arranged for both Ukulele & Vocal Sargam + `8` dedicated Hindustani Raga Bandishes & Taranas + MIDI/MusicXML/Gemini OMR/QuickComposer imports)**, **3-Way Isolated Gamified Mastery Progression**, and **Calibrated Acoustic DSP + Data Trainers** (`28`-step Piano + `31`-step Ukulele + `18`-step / Quick-8 Vocal Voice & Tonic Calibration).

---

## 📑 Table of Contents
1. [System Overview & 3-Instrument Architecture](#1-system-overview--3-instrument-architecture)
2. [Minimal Conservatory Home, `Piano | Ukulele | Vocal` Switch & Isolated Gamification](#2-minimal-conservatory-home-piano--ukulele--vocal-switch--isolated-gamification)
3. [Triple Structured Curricula (Levels 1–9 Piano, Ukulele & Hindustani Vocal)](#3-triple-structured-curricula-levels-19-piano-ukulele--hindustani-vocal)
4. [Ukulele 4-String Tab Canvas, Interactive Fretboard & `UkuleleArranger`](#4-ukulele-4-string-tab-canvas-interactive-fretboard--ukulelearranger)
5. [Hindustani Vocal Pitch-Lane Canvas, 25-Pad Swara Board & `VocalArranger`](#5-hindustani-vocal-pitch-lane-canvas-25-pad-swara-board--vocalarranger)
6. [Stereo Headphone Backing Band (incl. Tanpura & Tabla) vs. Play-Along Guide Toggle](#6-stereo-headphone-backing-band-incl-tanpura--tabla-vs-play-along-guide-toggle)
7. [61-Key Piano, High-G Ukulele & Hindustani Swara Pitch Mapping](#7-61-key-piano-high-g-ukulele--hindustani-swara-pitch-mapping)
8. [Calibrated Acoustic Audio DSP & Quantitative Benchmarks (Piano + Ukulele + Vocal)](#8-calibrated-acoustic-audio-dsp--quantitative-benchmarks-piano--ukulele--vocal)
9. [Acoustic Data Trainers & Live Recalibration (28-Step Piano · 31-Step Ukulele · 18-Step Vocal)](#9-acoustic-data-trainers--live-recalibration-28-step-piano--31-step-ukulele--18-step-vocal)
10. [Practice Modes, Scoring, Finger/Swara Colors & Session Recording](#10-practice-modes-scoring-fingerswara-colors--session-recording)
11. [Score Ingestion & OMR Pipeline](#11-score-ingestion--omr-pipeline)
12. [Project Structure & HTTP API Reference](#12-project-structure--http-api-reference)
13. [Android App Architecture, Bidirectional Parity & APK Packaging (`android/`)](#13-android-app-architecture-bidirectional-parity--apk-packaging-android)
14. [Running, Calibrating & Operating the App](#14-running-calibrating--operating-the-app)
15. [Antigravity Global Skill & Living Documentation Policy](#15-antigravity-global-skill--living-documentation-policy)
16. [Current Boundaries & Future Roadmap](#16-current-boundaries--future-roadmap)

---

## 1. System Overview & 3-Instrument Architecture

The application runs as a zero-dependency **49-module vanilla ES-module Single Page Application (SPA)** backed by a multi-threaded pure-stdlib Python 3 HTTP/API server (`server.py`, `ThreadingTCPServer`, `request_queue_size = 128`) on desktop and an embedded Kotlin loopback server (`LocalAppServer.kt`) inside the native Android APK. It combines **HTML5 High-DPI 2D Canvas (60 FPS)**, **Web Audio API (`AudioWorklet` + Stereo Headphone Synthesis + Acoustic Piano, Nylon Ukulele & Harmonium/Vocal-Formant Synthesizers)**, **MediaStream API**, and **Web MIDI API**.

```text
┌───────────────────────────────────────────────────────────────────────────────────────┐
│              MULTI-VIEW CONSERVATORY NAVIGATION + 3-WAY INSTRUMENT SWITCH             │
│  [Piano | Ukulele | Vocal]  │  Home (#viewHome) │ Learn (Lv 1–9) │ Songs │ Studio     │
└──────────────────┬──────────┴───────────────────┴────────────────┴───┬───┴────────┬───┘
                   │                                                   │            │
┌──────────────────▼───────────────────────────────────────────────────▼────────────▼───┐
│                                  USER INPUT SOURCES                                   │
│  Acoustic Piano / Ukulele / Singing Mic  │  USB/BLE MIDI (Web/Android) │ Touch / Keys │
└──────────────────┬───────────────────────┴──────────────┬──────────────┴──────────┬───┘
                   │ Raw Float32 PCM (48 kHz)             │ MIDI Note-On            │
                   ▼                                      │                         │
┌─────────────────────────────────────────────────────────┐                         │
│        OFF-MAIN-THREAD CAPTURE (AudioWorklet)           │                         │
│ • Instrument-Adaptive Biquad HPF:                       │                         │
│   Piano: 52 Hz | Ukulele: 180/135 Hz | Vocal: 65/118 Hz │                         │
│ • PianoCaptureWorkletProcessor (4096 win / 1024 hop)    │                         │
└──────────────────┬──────────────────────────────────────┘                         │
                   │ Transferable Float32Array + Score Priors + Tanpura State       │
                   ▼                                                                │
┌───────────────────────────────────────────────────────────────────────────────────┐
│               TRIPLE CALIBRATED ACOUSTIC DSP & PITCH TRACKING ENGINES             │
│ • Piano (`polyphonic_detector.js`): 8192-FFT + 61-Key KL-NMF + Odd-Harmonic       │
│   Bass Gate + Major-Triad Filter + Overtone Excess (`100%` Chord F1, `94.74%` F1) │
│ • Ukulele (`ukulele_detector.js`): 8192-FFT + Edge/SFM Gates + Nylon KL-NMF +     │
│   122 ms Strum-Agg + Empirical Same-Pitch String Profiles (`100%` Strum F1)       │
│ • Vocal (`vocal_detector.js`): Bandpass + ZCR/SFM/LHR Gate + 4096-pt Wiener-      │
│   Khinchin NSDF+CMNDF + Boersma Drone-Sub ACF + 8192-pt LHS Octave Verifier +     │
│   Causal Online HMM + Vibrato Center (`100.0%` RPA@25¢, `0%` OER/VFA/Tanpura FP)  │
└──────────────────┬────────────────────────────────────────────────────────────────┘
                   │ activeNotes[], onsetNotes[], continuous vocal frame, tunerNote
                   ▼
┌───────────────────────────────────────────────────────────────────────────────────────┐
│             MULTI-INSTRUMENT EVALUATOR, GAME ENGINE & ISOLATED GAMIFICATION           │
│ • `GameEngine.setInstrumentContext()` hot-swaps Renderer, Bottom Dock & Guide Synth   │
│ • Flow & Wait Modes: Piano Chords | Ukulele Unison/Strum | Vocal Hold-Coverage & Lock │
│ • Dock Toggles (`L`/`R`): `Left/Right` (Piano) ↔ `Chords/Melody` (Uku) ↔              │
│   `Tanpura/Tabla` (Vocal — toggles accompaniment only, never mutes vocal scoring!)    │
│ • 3 Isolated `ProgressManager` Stores: piano_v1 · ukulele_v1 · vocal_v1               │
└──────────────┬───────────────────────────────────────────────┬────────────────────────┘
               │ Render State & Live Pitch Ribbon              │ Shared AudioContext
               ▼                                               ▼
┌─────────────────────────────────────────────┐ ┌───────────────────────────────────────┐
│     STUDIO OBSIDIAN & IVORY PRESENTATION    │ │      HEADPHONE AUDIO ARCHITECTURE     │
│ • Piano: Dual Grand Staves + 61-Key 3D      │ │ • BackingTrackEngine (ALWAYS ON:      │
│ • Ukulele: 4-String Tab + 4×12 Fretboard    │ │   6 Studio Bands + 7 Tanpura/Tabla    │
│ • Vocal: 3-Saptak Swara Pitch-Lane, Taal    │ │   Thekas in Teentaal..Ektaal)         │
│   Sam/Khali Badges, Live Pitch Ribbon +     │ │ • Play-Along Toggle: Mutes/plays ONLY │
│   25-Pad Interactive Harmonium/Swara Board  │ │   guide Piano/Ukulele/Vocal voice     │
│ • Calm Non-Punitive Feedback (Zero Red)     │ │ • Clean 30 ms Voice Release on Pause  │
└─────────────────────────────────────────────┘ └───────────────────────────────────────┘
```

---

## 2. Minimal Conservatory Home, `Piano | Ukulele | Vocal` Switch & Isolated Gamification

### 2.1 Global 3-Way Instrument Switch & Collision-Free 4-View Layout (`index.html`, `style.css`, `js/app.js`)
A dedicated `50px` global `.app-header` (`38px` short landscape phones) holds strictly the brand (`#btnBrandHome` with dynamic `61-Key` / `G-C-E-A` / `Sa · C#3` badge), primary view pills (`Home | Learn | Songs | Studio`), the sleek obsidian/champagne **3-way `Piano | Ukulele | Vocal` segmented switcher (`#instrumentSwitcher`: `#btnInstrumentPiano`, `#btnInstrumentUkulele`, `#btnInstrumentVocal`)** persisted in `localStorage` (`"yousician_active_instrument"`), and the live gamification pill (`#headerGamificationPill`). Studio-specific controls live strictly inside `#viewStudio > .studio-toolbar` and the 2-row `footer.control-dock` (**`177/177`** matched DOM IDs):
1. **Minimal Home Page (`#viewHome`)**: Above-the-fold `margin: auto` flex centering with instrument-aware eyebrow (`61-Key Personal Conservatory · C2–C7`, `High-G Ukulele Conservatory · G4–C4–E4–A4`, or `Hindustani Classical Vocal Conservatory · Swara, Raga & Taal`), Rank/XP/Streak/Curriculum/Stars mastery strip, 1-click **`Continue Lesson →`**, **Learn** & **Songs** hero cards, quick utilities (*Open Free Studio*, *Import Sheet / MIDI / MusicXML*, Ukulele-only ***Ukulele Tuner*** `#btnHomeOpenTuner`, *Instrument Acoustic Data Trainer*), and milestone chips.
2. **Learn View (`#viewLearn`)**: Zero-overflow `repeat(9, minmax(0, 1fr))` Level `1` → Level `9` rail (`#levelTabsRail`), level banner, Ukulele-only quick ***Tuner*** button (`#btnLearnOpenTuner`), and expandable 4-lesson × 3-part cards dynamically bound to `PIANO_CURRICULUM` (`108` parts), `UKULELE_CURRICULUM` (`108` parts), or `VOCAL_CURRICULUM` (`108` parts with Raga/Thaat/Taal badges and `Swara` / `Alankar` / `Bandish` pills).
3. **Songs View (`#viewSongs`)**: Unified deduplicated grid with *All* / *Completed* / *In Progress* filters, search, manual checkmarks, and 1-click **`Play Along`**:
   - **Piano & Ukulele**: All **8** built-in & server songs plus custom imports (auto-arranged into 4-string tab + chords via `UkuleleArranger` in Ukulele mode).
   - **Vocal**: All **8** native Hindustani Vocal pieces (`VOCAL_SONGS`: Raga Bandishes, Sargam Geet & Drut Tarana with Raga & Taal chips) PLUS all **8** library & imported songs auto-arranged into movable-`Sa` Sargam melodies via `VocalArranger`.
4. **Studio View (`#viewStudio`)**:
   - **Contextual `.studio-toolbar`**: Mutually exclusive `#studioCurriculumBar` (`← Learn` · context · `Next Part →` · `Free Mode`) vs `#studioSongSelectWrap` + `#btnOpenImport`, Vocal-only **`#vocalControlWrap`** (`#btnVoiceMale`, `#btnVoiceFemale`, `#vocalSaSelect`, `#btnVocalTuningToggle` — stays visible in BOTH curriculum & song modes for instant live transposition!), Ukulele-only **`#btnOpenUkuleleTuner`** (plus clickable `#tunerDisplay` & `Shift+T` shortcut), `#btnOpenTrainer`, `.mic-control-bar` (live chromatic/chord/swara tuner + noise gate), and `#studioRightHints` (`#fingerLegendPill` in Piano/Ukulele ↔ `#vocalLegendPill` in Vocal).
   - **Instrument Stage & Bottom Dock**: Reuses `#yousicianCanvas` for `YousicianRenderer`, `UkuleleTabRenderer`, or `VocalPitchRenderer`, and toggles `.keyboard-section` (`142px` desktop / `104px` short landscape) cleanly between `#pianoKeyboard` (`61` keys), `#ukuleleFretboard` (`4×12` neck), and `#vocalSwaraBoard` (`25`-pad Harmonium/Swara board + live pitch rail). `footer.control-dock` keeps `.dock-scrubber-row` above `.dock-main-row`, relabeling `#btnHandLeft`/`#btnHandRight` dynamically (`Left`/`Right` ↔ `Chords`/`Melody` ↔ `Tanpura`/`Tabla`).

### 2.2 Isolated 3-Way Multi-Instrument Gamification (`js/gamification/progress.js`)
Piano, Ukulele, and Vocal maintain completely isolated `ProgressManager` stores so Level `1..9` mastery, Song stars (e.g., playing *Wise Men Say* on Piano vs Ukulele vs Vocal), Ranks, Achievements, and `Continue Lesson` pointers never collide:
- **Piano Store**: `localStorage["yousician_piano_progress_v1"]` · `PIANIST_RANKS` (*Initiate → Apprentice → Lyricist → Harmonist → Virtuoso → Concert Master*) · `ACHIEVEMENT_DEFINITIONS`.
- **Ukulele Store**: `localStorage["yousician_ukulele_progress_v1"]` · `UKULELE_RANKS` (*Open-String Novice → Strum Apprentice → Island Groover → Fretboard Voyager → Chord-Melody Virtuoso → Conservatory Ukulelist*) · `UKULELE_ACHIEVEMENT_DEFINITIONS`.
- **Vocal Store**: `localStorage["yousician_vocal_progress_v1"]` (`VOCAL_STORAGE_KEY`) · `VOCAL_RANKS` (*Shishya → Swara Sadhak → Raga Rasik → Bandish Gayak → Taan Visharad → Sangeet Acharya*) · `VOCAL_ACHIEVEMENT_DEFINITIONS` (*Pratham Swara, Alankar Sadhak, Bandish Gayak, Sur Shuddha, Swarna Kantha, Nitya Riyaz, Saptak Complete, Mehfil Repertoire*).
- **Shared Mechanics**: Star thresholds (`>=92%` = `3 ★`, `>=75%` = `2 ★`, `>=50%` or Wait completion = `1 ★`), cascading Part → Lesson (`+40 XP`) → Level (`+120 XP`) completion, manual completion toggles, UTC daily streaks, and `#completionModal` triggered by `GameEngine.onSongComplete`.

---

## 3. Triple Structured Curricula (Levels 1–9 Piano, Ukulele & Hindustani Vocal)

All three instruments follow an identical **9 Levels × 4 Lessons × 3 Parts = 108 Playable Parts** conservatory triad (**`108` lessons · `324` parts · `20,526` total curriculum notes**).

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

### 3.2 Ukulele Curriculum (`js/ukulele/curriculum.js`, `docs/UKULELE_CURRICULUM.md` — `9,090` Notes, `108` Parts, `uku_*` IDs)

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

### 3.3 Hindustani Classical Vocal Curriculum (`js/vocal/curriculum.js`, `docs/VOCAL_CURRICULUM.md` — `3,513` Notes, `108` Parts, `voc_*` IDs)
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

## 4. Ukulele 4-String Tab Canvas, Interactive Fretboard & `UkuleleArranger`

- **60 FPS Retina 4-String Tab Renderer (`js/ukulele/renderer.js`)**: Horizontal scrolling fretboard deck (`0=A4` top → `3=G4` bottom, `playheadRatio = 0.26`, `180 px/s`), nut tuning badges + indicator dots, chord headers, strum brackets + `↓`/`↑` arrows, finger-colored circular fret pills + duration tails, bouncing 3D guide orb + dotted parabolic trajectory (`computeBallPosition`), Wait halos, muted-lane blur, and compact live mini tuner.
- **Interactive 4×12 Horizontal Neck (`js/ukulele/fretboard.js`)**: `#ukuleleFretboard` inside `.keyboard-section` (`142px`), `52` multi-touch `PointerEvent` cells, 12-TET spacing, pearl inlays (`3,5,7,10,12`), chord badge, unison-chord target dots, and open-string nut dots (suppressed when `detectedFret > 0`).
- **Interactive Precision Ukulele Tuner (`js/ukulele/tuner_dsp.js`, `js/ukulele/tuner.js`)**: Launchable in 1 click from Home (`#btnHomeOpenTuner`), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenUkuleleTuner` or clicking `#tunerDisplay`), or `Shift+T` anywhere in Ukulele mode. Features a dedicated zero-allocation sub-cent monophonic DSP engine (`90–2600 Hz` bandpass, `95 Hz` live mic HPF override via `mic.setTunerMode(true)`, `8192`-pt Wiener–Khinchin McLeod NSDF + YIN CMNDF + Blackman-Harris odd-harmonic prominence octave verifier covering `98–1150 Hz` / `G2..D6`), **5 Ukulele Tuning Presets** (*Standard High-G `G4-C4-E4-A4`*, *Low-G `G3-C4-E4-A4`*, *D-Tuning `A4-D4-F#4-B4`*, *Baritone `D3-G3-B3-E4`*, *Open C / Slack-Key `G4-C4-E4-G4`*) + **Chromatic Mode** + **`A4` Reference Calibration (`430–450 Hz`)**, physically accurate 2+2 SVG ukulele headstock with tap-to-lock + nylon reference tone pegs (with automatic speaker self-hearing suppression), 60 FPS Retina Canvas needle dial (`-50¢..+50¢`, `±4¢` sage sweet-spot arc, `550 ms` circular hold-to-lock confirmation halo, optional chime, and scrolling 3.5 s pitch-stability trace), achieving **`100.0%` (`224/224` frames) accuracy on real recorded ukulele open strings**, `0` silence FP, and `< 0.3¢` error on severely detuned & weak-$h_1$ Low-G/Baritone strings.
- **Universal `UkuleleArranger` & 229-Shape Chord Engine (`js/ukulele/{chords,arranger}.js`)**: Automatically converts every Piano/server/imported song into dual-track Ukulele JSON (`lane: "melody"` via 2nd-Order Viterbi DP + `lane: "chords"` meter/style-matched strums) with `0` simultaneous same-string collisions (`1,629` verified notes across all 8 repertoire songs).

---

## 5. Hindustani Vocal Pitch-Lane Canvas, 25-Pad Swara Board & `VocalArranger`

- **60 FPS Retina Vocal Pitch-Lane Canvas (`js/vocal/renderer.js` — `VocalPitchRenderer`)**:
  - Dynamic 3-Saptak pitch canvas (`Mandra ṃ/P̣..Ṇ` → `Madhya S..N` → `Taar Ṡ..Ṗ`), prominent Achal `Sa`/`Pa` anchor lines, solid Shuddha & dashed Komal/Tivra lanes, left Bhatkhande Swara rail (Latin Sargam + Devanagari + vector octave/komal/tivra diacritics), Taal cycle barlines + **`Sam (✕)` / `Khali (○)` / `Taali (2,3)`** badges, top Raga/Thaat/Taal/`Sa` HUD chip, sustained swara ribbons with live coverage fill & `Meend` `quadraticCurveTo` glides, Wait-mode breathing pitch-lock halo (`waitLockProgress`), bouncing acoustic-ivory guide orb (`computeBallPosition`), real-time continuous sung pitch curve ribbon (calm sage / warm champagne / ivory), and top-right live Swara + Cents + Ornament mini tuner capsule.
- **Interactive 25-Pad 3-Saptak Harmonium / Swara Dock (`js/vocal/swara_board.js` — `VocalSwaraBoard`)**:
  - Mounts inside `.keyboard-section` (`#vocalSwaraBoard`, `142px` desktop / `104px` short landscape) with `25` chromatic pads (`-5..+19`, `P̣..Ṗ`), top `22px` live sung-pitch rail + orb + Swara/cents needle + Tonic `Sa`/Raga badge, and full multi-touch `PointerEvent`s (`pointerdown`/`pointerup`/`pointercancel`/`pointerleave`) for desktop & Android touch auditioning.
- **Native Hindustani Vocal Repertoire (`js/vocal/songs.js` — `8` Songs · `457` Notes)**:
  - *Eri Aali Piya Bina* (Yaman · Teentaal), *Prabhat Swara Malika* (Bhupali · Teentaal), *Jaago Mohan Pyare* (Bhairav · Teentaal), *Jaa Jaa Re Apne Mandirwa* (Bhimpalasi · Teentaal), *Pag Laagan De* (Malkauns · Ektaal · Ma-Tanpura), *Koyaliya Gaan Sunaave* (Khamaj · Dadra), *Kaun Gat Bhayi Mori* (Bageshri · Jhaptaal · Ma-Tanpura), and *Ta Na De Re Na* (Desh Drut Tarana · Teentaal).
- **Universal Movable-`Sa` `VocalArranger` (`js/vocal/arranger.js`)**:
  - Automatically converts all **8** built-in/server Piano songs (`316` arranged melody swaras) AND any imported MIDI/MusicXML/Gemini OMR piece into monophonic (`0` overlaps) Hindustani Sargam scores with inferred Thaat (`inferHindustaniThaat`) and Taal backing, plus real-time `transposeVocalSong()` whenever Voice Type (`Male` ↔ `Female`), Tonic `Sa` (`MIDI 47..60`), or Intonation (`Just` ↔ `12-TET`) changes.

---

## 6. Stereo Headphone Backing Band (incl. Tanpura & Tabla) vs. Play-Along Guide Toggle

Engineered for **headphone play-along** across all 3 instruments, `BackingTrackEngine` (`js/audio/backing_track.js`), `PianoSynthesizer` (`js/audio/synth.js`), `UkuleleSynthesizer` (`js/audio/ukulele_synth.js`), `VocalSynthesizer` (`js/audio/vocal_synth.js`), and `GameEngine` (`js/engine/game.js`) share **one `AudioContext`** with a strict two-bus split:

| Audio Control | Engine Property & UI Control | Default | Exact Headphone Behavior |
| :--- | :--- | :---: | :--- |
| **Song Backing Music** | `game.backingAudioEnabled` (`#btnBackingToggle` + `#backingVolumeSlider`) | **`ON` (`65%`)** | **ALWAYS plays** while advancing (`isPlaying && !isWaiting`) — synthesizing `6` studio grooves (`warm_pad`, `acoustic_pop`, `classical_strings`, `waltz_chamber`, `jazz_brushes`, `cinematic_pulse`) for Piano/Ukulele AND **`7` Hindustani Tanpura + Tabla cycles** (`tanpura_free`, `tanpura_teentaal`, `tanpura_keherwa`, `tanpura_dadra`, `tanpura_rupak`, `tanpura_jhaptaal`, `tanpura_ektaal`) with 4-string Jawari Tanpura (`Pa`/`Ma`/`Ni`) + Sa-tuned Dayan/Bayan Tabla — **even when `Play-Along` is `OFF`!** |
| **Play-Along Guide Notes** | `game.referenceAudioEnabled` (`#btnPlayAlongToggle`) | **`ON`** | **Exclusively plays or mutes guide notes** (`PianoSynthesizer.playNote`, `UkuleleSynthesizer.playStrum`/`playNote`, or `VocalSynthesizer.playNote`/`playGlide` Harmonium/Vocal-Formant guide). |
| **Vocal Accomp Stems** | `game.setVocalLayer("tanpura"\|"tabla", bool)` (`#btnHandLeft` / `#btnHandRight` in Vocal) | **`ON` / `ON`** | Independently toggles Tanpura drone and Tabla theka without ever muting vocal pitch evaluation. Wait mode halts Tabla (`stopRhythm()`) while optionally keeping the gentle Tanpura tonic humming. |

- **Zero Hanging Voices**: Pause, Wait freeze, seek, restart, instrument switch, or app background releases 100% of voices cleanly in `30 ms` (`getActiveVoiceCount() === 0`).

---

## 7. 61-Key Piano, High-G Ukulele & Hindustani Swara Pitch Mapping

- **61-Key Piano (`MIDI 36..96`, `C2–C7`, `key61 = midi - 35`)**: Key `#1` = `C2 (36, 65.41 Hz)` · `#25` = **Middle `C4 (60, 261.63 Hz)`** · `#34` = **`A4 (69, 440.00 Hz)`** · `#61` = `C7 (96, 2093.00 Hz)`.
- **High-G Ukulele (`G4–C4–E4–A4`, Frets `0..12`, `MIDI 60..81`)**: Tab `0` = Top **A4 (`69`)**, `1` = **E4 (`64`)**, `2` = **C4 (`60`)**, `3` = Bottom **G4 (`67`)** (Data Trainer mini diagram displays player's view with `G` chin-side on top).
- **Hindustani Classical Vocal (`js/vocal/swaras.js`)**:
  - **Male Preset**: Default `Sa = C#3` (Kali 1, MIDI `49`, `138.59 Hz`), selectable `B2..F3` (`47..53`), search `72–580 Hz`.
  - **Female Preset**: Default `Sa = G#3` (Kali 4, MIDI `56`, `207.65 Hz`), selectable `F3..C4` (`53..60`), search `128–1080 Hz`.
  - **5-Limit Just Intonation (`default: "just"`)**: `S 1/1 (0¢)`, `r 16/15 (111.7¢)`, `R 9/8 (203.9¢)`, `g 6/5 (315.6¢)`, `G 5/4 (386.3¢)`, `m 4/3 (498.0¢)`, `M 45/32 (590.2¢)`, `P 3/2 (702.0¢)`, `d 8/5 (813.7¢)`, `D 5/3 (884.4¢)`, `n 9/5 (1017.6¢)`, `N 15/8 (1088.3¢)` + `12-TET` toggle + `22-Shruti` telemetry.

---

## 8. Calibrated Acoustic Audio DSP & Quantitative Benchmarks (Piano + Ukulele + Vocal)

### 8.1 61-Key Piano Polyphonic DSP (`js/audio/polyphonic_detector.js`, [`CALIBRATION_BENCHMARK_REPORT.md`](./CALIBRATION_BENCHMARK_REPORT.md))
Calibrated from **28 lossless `48 kHz` WAV recordings** in `audio_dataset/samples/` (`python3 scripts/calibrate_and_benchmark.py`):

| Piano Detection Model (`28` Real WAVs — Strict LOOCV + Zero-Shot Chords) | Overall F1 | Recall | Polyphonic Chord F1 (Steps 23–28) | Exact Chords |
| :--- | :---: | :---: | :---: | :---: |
| Baseline Monophonic YIN (`js/audio/pitch.js`) | `71.87%` | `63.89%` | `19.05%` | `0 / 6` (`0.0%`) |
| Uncalibrated Generic KL-NMF ($1/h$) | `84.62%` | `91.67%` | `93.33%` | `5 / 6` (`83.3%`) |
| **Calibrated 61-Key Polyphonic & Score-Informed Engine** | **`94.74%`** | **`100.00%`** | **`100.00%`** | **`6 / 6` (`100.0%`)** |

### 8.2 Nylon-String Ukulele Polyphonic DSP (`js/audio/ukulele_detector.js`, [`docs/UKULELE_ACOUSTIC_RESEARCH.md`](./docs/UKULELE_ACOUSTIC_RESEARCH.md))
Calibrated from **31 lossless `48 kHz` WAV recordings** in `audio_dataset/ukulele/samples/` (`version: "2.0.0-ukulele-calibrated"`, `calibrated: true`) with 7-stage KL-NMF + `122 ms` Strum-Aggregation + empirically calibrated `stringProfiles` (`E·f3`/`G·O`, `G·f2`/`A·O`, `C·f4`/`E·O` at `6/6` `100%` Frame-1 accuracy & `17/17` live open-string accuracy):

| Ukulele Detection Model (`28` Core Steps — Strict LOOCV + Zero-Shot Strums) | Real WAVs F1 (`28` / `27` strummed) | Real WAVs Exact | Synthetic OOD F1 (`28` clips) | Synthetic Exact | Octave Errors |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 1. Single-Frame Monophonic YIN | `59.74%` | `17/28` (`60.7%`) | `51.95%` | `17/28` (`60.7%`) | `0` / `0` |
| 2. Raw FFT Peak Picking | `73.68%` | `7/28` (`25.0%`) | `75.19%` | `6/28` (`21.4%`) | `32` / `33` |
| 3. Naive Uncalibrated NMF (No Strum Agg) | `54.12%` | `12/28` (`42.9%`) | `71.79%` | `18/28` (`64.3%`) | `2` / `0` |
| **4. Tuned v2.0.0 Ukulele KL-NMF + Strum-Agg (Blind & Hybrid)** | **`97.96%` / `100.00%`** | **`27/28` (`27/27`)** | **`100.00%`** | **`28/28` (`100.0%`)** | **`0` / `0`** |

### 8.3 Hindustani Classical Vocal Monophonic Pitch DSP (`js/audio/vocal_detector.js`, [`docs/VOCAL_ACOUSTIC_RESEARCH.md`](./docs/VOCAL_ACOUSTIC_RESEARCH.md))
Zero-allocation 6-stage real-time vocal pitch tracker (`< 0.9 ms` / hop on `48 kHz` `4096/1024` `AudioWorklet` stream):
1. Voice-adaptive 2nd-order Butterworth bandpass (`68–2400 Hz` Male / `120–3800 Hz` Female) on trailing `2048`-sample (`42.7 ms`) sub-frame + dual RMS gate;
2. Voiced/Unvoiced consonant & breath pre-gate (`ZCR`, `SFM`, `LHR`, `SC`; rejects `/s/, /p/, /dh/` & breaths while preserving soft nasal hums);
3. `4096`-pt Wiener–Khinchin dual MPM NSDF + unbiased pYIN `Beta(2,18)` CMNDF multi-candidate generator + **Boersma (1993) window-compensated spectral-subtracted ACF** for speaker-mode Tanpura bleed;
4. `8192`-pt Blackman-Harris **Formant-Invariant Log-Harmonic Summation (`LHS`)** octave verifier solving both Trap 1 (weak-$h_1$ chest octave-up) and Trap 2 (soprano pure `/u/` sub-octave) + narrowband Tanpura comb immunity;
5. **Sparse Causal Online HMM** (`0`-frame lookahead) tracking fast *meend*/*gamak* while guarding single-frame octave flips;
6. **12-Frame Vibrato/Andolan Center-Pitch Estimator**, ornament classifier (`steady|vibrato|andolan|meend|gamak`), 12-Swara (`just`/`12tet`) + 22-Shruti mapper, and `±55¢` hysteresis onset emitter.

Verified via pure-Python 3.9 stdlib 3-formant Source–Filter Male + Female ablation (`python3 scripts/calibrate_vocal.py --synthetic-benchmark`):

| Vocal Pitch Model (`calibrate_vocal.py --synthetic-benchmark`) | `RPA@50¢` | `RPA@25¢` | `OER` | `VFA` | Vibrato MAE | Silence FP | Tanpura Idle FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Raw Time-Domain YIN | `93.93%` | `93.93%` | `6.07%` | `3.92%` | `21.0¢` | `0` | `4` |
| 2. Standard MPM / NSDF | `94.22%` | `94.22%` | `5.78%` | `1.96%` | `21.0¢` | `0` | `2` |
| 3. NSDF + CMNDF + LHS (No HMM / Drone Sub) | `100.00%` | `100.00%` | `0.00%` | `3.92%` | `21.0¢` | `0` | `4` |
| **4. Proposed 6-Stage `VocalPitchDetector` (Blind)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |
| **5. Proposed 6-Stage `VocalPitchDetector` (Hybrid)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |

- **Auto-Tonic Check**: Male `G2..F4 → male · Kali 1 (C#3, 138.59 Hz)` · Female `D3..D5 → female · Kali 4 (G#3, 207.65 Hz)`.
- **Headless JS Verification (`verify_piano_app.sh` Stage 3)**: Male weak-$h_1$ `G2 (98 Hz)` = `0.00¢` err, Female soprano `F5 (698.5 Hz)` = `0.11¢` err, Vibrato `Pa` center = `3.44¢` err, Sibilant = `0` FP, Idle Tanpura = `0` FP + sung `Ga` over Tanpura = `100%` tracked.

---

## 9. Acoustic Data Trainers & Live Recalibration (28-Step Piano · 31-Step Ukulele · 18-Step Vocal)

`SoundCollectionTrainer` (`js/trainer/trainer.js`) and `DatasetStorage` (`js/trainer/storage.js`) dynamically adapt to the active instrument while keeping all three datasets **100% isolated** (with a calm non-blocking two-click inline `"Confirm Reset?"` — zero `alert`/`confirm`):
- **Piano 28-Step Trainer (`js/trainer/curriculum.js` → `audio_dataset/samples/`)**: Mini 61-key preview; recalibrates via `POST /api/dataset/recalibrate` (`scripts/calibrate_and_benchmark.py` / Android `AcousticCalibrator.kt`).
- **Ukulele 31-Step Trainer (`js/trainer/ukulele_curriculum.js` → `audio_dataset/ukulele/samples/`)**: Clickable player's-view mini 4-string diagram (`G` chin-side top), staggered `playStrum` references, including Steps 29–31 Same-Pitch String Positions (`E·f3 G4`, `G·f2 A4`, `C·f4 E4`); recalibrates via `POST /api/dataset/ukulele/recalibrate` (`scripts/calibrate_ukulele.py --real-wavs` / `AcousticCalibrator.kt`).
- **Vocal 18-Step (Quick 8 Essential) Voice & Tonic Calibration (`js/trainer/vocal_curriculum.js` → `audio_dataset/vocal/samples/`)**:
  - **Quick 8 (`< 45 s`)**: Room Silence (Step 1) + pitch-agnostic Natural Rest, Mandra Low & Taar High range discovery (Steps 2–4) + `Sa`, `Ga`, `Pa`, `Taar Sa'` (Steps 5, 7, 9, 12) — automatically classifying Male vs Female voice (`M <= 52.5`) and recommending the singer's exact Hindustani Tonic `Sa` (`Kali 1–5 / Safed 1–7`), then dynamically transposing Steps 5–18 via `getVocalTrainingSteps(saMidi, voiceType, tuningSystem)`!
  - Full 18 steps add `Re, Ma, Dha, Ni`, `komal ga`, `tivra Ma#`, `Mandra Pa`, soft→strong dynamics, vibrato profiling, and `Sa → Pa` *meend* + quiet breath validation.
  - Recalibrates via `POST /api/dataset/vocal/recalibrate` (`scripts/calibrate_vocal.py --real-wavs` / Android `AcousticCalibrator.calibrateVocal`), hot-reloading `js/audio/vocal_profile.js` and auto-applying the calibrated voice preset & recommended `Sa`.

---

## 10. Practice Modes, Scoring, Finger/Swara Colors & Session Recording

- **Flow & Wait Modes (`js/engine/evaluator.js`, `js/engine/game.js`)**:
  - **Piano**: `±140 ms` Perfect / `±280 ms` Early-Late, `55 ms` Wait chord clusters, `L Left / R Right` frosted hand toggles.
  - **Ukulele**: `95 ms` Flow strum-stagger tolerance, simultaneous High-G unison auto-credit (`F, Am, G, D`), calibrated `(string, fret)` solo enforcement, `L Chords / R Melody` lane toggles.
  - **Vocal (`evaluateVocalFrame`)**: Continuous Flow hold-coverage (`>= 65%` Perfect / `>= 35%` Good, tiered `±30¢ / ±22¢ / ±15¢` Perfect + `+5¢` 12-TET cushion, `120 ms` attack / `80 ms` release grace, `< 0.45 s` taan 2-frame dwell, meend/andolan/gamak tolerance, **zero** unvoiced/breath wrong-note spam) and Wait steady pitch-lock dwell (`180 ms` sustained / `85 ms` short, `1`-frame drop tolerance, `waitLockProgress`), with `L Tanpura / R Tabla` accompaniment toggles completely decoupled from vocal scoring.
- **Calm Conservatory Palette (Zero Harsh Reds `#EF4444`/`#F87171`/`#B91C1C`, Zero `alert`/`confirm`)**:
  - Canonical 5 hues shared across Piano fingers, Ukulele fingers, and Vocal Swara roles: `#48A870` (Thumb `T` / Open `0` / Achal `S, P`), `#F0C830` (Index `1` / Uttarang `D, N`), `#6848F8` (Middle `2` / Komal `r, g, d, n`), `#4090F8` (Ring `3` / Poorvang `R, G, m`), `#E86078` (Pinky `4` / Tivra `M`), plus Vadi/Sam champagne `#E9D5A1`.
- **Automatic Last-Session Practice Recordings (`js/audio/session_recorder.js`, `scripts/analyze_session.py`)**:
  - Captures gapless 16-bit PCM WAV + synchronized telemetry (including `playback.vocalConfig` & swara annotations in Vocal mode) to gitignored `session_recordings/<piano|ukulele|vocal>/<session_id>.{wav,json}` upon `onSongComplete`. Inspect offline via `python3 scripts/analyze_session.py [--list | --latest | <piano|ukulele|vocal> <session_id>]`.

---

## 11. Score Ingestion & OMR Pipeline

Click **Import** on Home, Songs, or Studio to ingest external music — every imported piece is normalized, barline-aligned, given ergonomic piano fingerings + automatic headphone chords (`inferChordsFromNotes`), saved to `songs_data/`, and **instantly playable across Piano, Ukulele (`UkuleleArranger`), AND Vocal (`VocalArranger`)**:
1. **Sheet Music Image (Gemini Vision AI OMR)** (`js/parser/sheet.js` — `gemini-2.5-flash`).
2. **Standard MIDI (`.mid` / `.midi`)** (`js/parser/midi.js`, `server.py`, Android `MidiFileParser.kt`).
3. **MusicXML (`.musicxml` / `.xml`)** (`js/parser/musicxml.js`).
4. **Quick Score Shorthand Composer** (`js/parser/sheet.js`).

---

## 12. Project Structure & HTTP API Reference

```text
piano-app/
├── index.html                        # Multi-view SPA shell (177/177 DOM IDs, Piano|Ukulele|Vocal switch + Ukulele Tuner triggers)
├── style.css                         # Studio Obsidian & Acoustic Ivory UI (Piano, Ukulele & Vocal responsive styles)
├── server.py                         # Pure-Python 3 ThreadingTCPServer(q=128) HTTP & 12 GET + 13 POST REST API server
├── README.md                         # Living architecture, curriculum, DSP & developer guide
├── NOTE_DETECTION_RESEARCH.md        # Piano polyphonic DSP research
├── PIANO_FINGERING_RESEARCH.md       # Piano ergonomic Viterbi DP fingering research
├── CALIBRATION_BENCHMARK_REPORT.md   # 28-sample Piano calibration & benchmark tables
│
├── docs/
│   ├── CURRICULUM_RESEARCH.md        # Piano Levels 1–9 pedagogy & syllabus
│   ├── UKULELE_CURRICULUM.md         # Ukulele Levels 1–9 syllabus & arranger reference
│   ├── UKULELE_ACOUSTIC_RESEARCH.md  # Ukulele nylon physics, 7-stage DSP & 31-step protocol
│   ├── VOCAL_CURRICULUM.md           # Hindustani Vocal Levels 1–9 syllabus, 8 Bandishes & VocalArranger spec
│   ├── VOCAL_ACOUSTIC_RESEARCH.md    # Hindustani Vocal physics, 6-stage pitch DSP, 22-Shruti & 18-step protocol
│   └── VOCAL_ARCHITECTURE_PLAN.md    # Vocal full-stack architecture & Browser ↔ Android parity blueprint
│
├── agent-skills/
│   └── learn-music/                  # Byte-identical repo mirror of ~/.gemini/config/skills/learn-music/
│       ├── SKILL.md
│       ├── references/{architecture-and-formats,dsp-and-calibration}.md
│       └── scripts/verify_piano_app.sh # Permanent 6-stage Piano + Ukulele + Vocal & Browser ↔ Android parity suite
│
├── scripts/
│   ├── calibrate_and_benchmark.py    # Pure-Python 61-key Piano calibration & LOOCV benchmark
│   ├── calibrate_ukulele.py          # Pure-Python Ukulele synthetic ablation & real-WAV calibrator
│   ├── calibrate_vocal.py            # Pure-Python Hindustani Vocal 5-model ablation & Male/Female calibrator
│   ├── analyze_session.py            # Offline analyzer for saved last-completed sessions (piano|ukulele|vocal)
│   └── macos/{launch.sh,build_app.sh,AppIcon.png}
│
├── js/                               # 49 Zero-Dependency Vanilla ES Modules
│   ├── app.js                        # 3-instrument PianoApp router, Studio & Gamification controller
│   ├── audio/
│   │   ├── backing_track.js          # Stereo headphone engine (6 studio grooves + 7 Tanpura/Tabla Taals)
│   │   ├── calibrated_profile.js     # Calibrated 61-key Piano acoustic dictionary
│   │   ├── polyphonic_detector.js    # 61-key Piano 8192-FFT + KL-NMF polyphonic detector
│   │   ├── ukulele_profile.js        # Ukulele nylon acoustic profile (MIDI 55..84 + stringProfiles)
│   │   ├── ukulele_detector.js       # 7-stage Ukulele KL-NMF + 122ms Strum-Agg + G-C-E-A tuner
│   │   ├── vocal_profile.js          # Hindustani Vocal acoustic profile (Male/Female/Auto + 400 noise bands)
│   │   ├── vocal_detector.js         # 6-stage VocalPitchDetector (Wiener-Khinchin NSDF+CMNDF, LHS, HMM, Tanpura sub)
│   │   ├── piano_worklet.js          # Off-main-thread AudioWorkletProcessor (4096/1024 hop)
│   │   ├── mic.js                    # 3-instrument Mic + 52/180/135/65/118/95Hz HPF + triple detector & tuner bridge
│   │   ├── session_recorder.js       # Automatic last-completed-session PCM WAV + telemetry recorder (3 instruments)
│   │   ├── pitch.js                  # Legacy monophonic YIN baseline detector
│   │   ├── synth.js                  # Multi-harmonic Web Audio Piano synth & wooden metronome
│   │   ├── ukulele_synth.js          # Warm nylon-string Ukulele synth & 14ms staggered strum engine
│   │   ├── vocal_synth.js            # Warm Harmonium / Vocal-Formant Just/12-TET guide synth & Meend glide
│   │   └── midi.js                   # Web MIDI API input manager
│   ├── curriculum/{index,levels_1_to_4,levels_5_to_9}.js    # Piano Levels 1–9 (108 parts, 7,923 notes)
│   ├── ukulele/{chords,arranger,curriculum,renderer,fretboard,tuner_dsp,tuner}.js # Ukulele Lv 1–9 (108 parts), UI & Precision Tuner
│   ├── vocal/
│   │   ├── swaras.js                 # 12-Swara JI/12-TET, 22 Shrutis, 10 Thaats, 7 Taals, Male/Female presets
│   │   ├── arranger.js               # Universal Piano/Import -> Vocal Sargam arranger & movable-Sa transposer
│   │   ├── curriculum.js             # Hindustani Vocal Levels 1–9 (36 lessons, 108 parts, 3,513 notes)
│   │   ├── songs.js                  # 8 native Hindustani repertoire Bandishes, Sargam Geet & Tarana (457 notes)
│   │   ├── renderer.js               # 60 FPS Retina Vocal Pitch-Lane Canvas, Taal markers & live pitch ribbon
│   │   └── swara_board.js            # Interactive 25-pad 3-Saptak Harmonium/Swara dock + live pitch rail
│   ├── engine/{fingering,evaluator,game,renderer,keyboard}.js
│   ├── gamification/progress.js      # 3-way isolated ProgressManager (Piano, Ukulele & Vocal ranks/achievements)
│   ├── parser/{midi,musicxml,sheet}.js
│   ├── songs/{library,storage}.js
│   └── trainer/
│       ├── curriculum.js             # Piano 28-step calibration steps
│       ├── ukulele_curriculum.js     # Ukulele 31-step calibration steps
│       ├── vocal_curriculum.js       # Vocal 18-step (Quick 8) Voice & Tonic Sa calibration steps
│       ├── recorder.js               # 16-bit PCM WAV recorder & peak analyzer
│       ├── storage.js                # 3-way instrument-isolated DatasetStorage
│       └── trainer.js                # 3-instrument Data Trainer modal (61-key, 4-string & Vocal Swara guides)
│
├── audio_dataset/
│   ├── samples/                      # 28 Piano WAV recordings (NEVER delete or overwrite)
│   ├── ukulele/samples/              # 31 Ukulele WAV recordings (isolated; NEVER delete or overwrite)
│   └── vocal/                        # Isolated Vocal WAV dataset, manifest & calibrated_profile.json
├── android/                          # Native Android Kotlin/Gradle app (API 26–35, single-source-of-truth APK)
│   └── app/
│       ├── build.gradle.kts          # `syncWebAssets` bundling all 49 JS modules + profiles into `assets/www/`
│       └── src/
│           ├── main/java/com/ojussinghal/learnmusic/
│           │   ├── MainActivity.kt         # Hardware-accelerated WebView, mic/camera/file pickers, 3-way ZIP export
│           │   ├── LocalAppServer.kt       # 127.0.0.1 HTTP/1.1 + Range `206` + 12 GET / 13 POST REST parity
│           │   ├── AppDataStore.kt         # Persistent songs & 3-way isolated Piano/Ukulele/Vocal datasets + sessions
│           │   ├── AcousticCalibrator.kt   # Pure-Kotlin 8192-FFT Piano, Ukulele & Vocal (`calibrateVocal`) engine
│           │   ├── MidiFileParser.kt       # Pure-Kotlin SMF parser + 61-key clamping
│           │   ├── AndroidMidiBridge.kt    # Native USB-C/OTG & BLE MIDI bridge
│           │   └── AndroidJsBridge.kt      # `window.LearnMusicAndroid` bridge (wake lock, 3-way ZIP/JSON, MIDI)
│           └── test/java/com/ojussinghal/learnmusic/
│               ├── LocalAppServerTest.kt   # Concurrent assets + Piano/Ukulele/Vocal dataset & session isolation tests
│               ├── AcousticCalibratorTest.kt # Piano, Ukulele & Male/Female Vocal calibration tests
│               └── MidiFileParserTest.kt
├── samples/                          # Sample `.mid` and `.musicxml` import fixtures
└── songs_data/                       # Server-persisted repertoire & imported Song JSON files
```

### Local Server Endpoints (`server.py` ↔ Android `LocalAppServer.kt` — Exact 12 GET + 13 POST 1:1 Parity)
- **Songs & MIDI**: `GET /api/songs`, `POST /api/songs/save`, `POST /api/parse-midi`.
- **Piano Dataset (`audio_dataset/`)**: `GET /api/dataset/{summary,profile,zip}`, `POST /api/dataset/{sample,recalibrate,reset}`, Range `GET /audio_dataset/samples/<file>`.
- **Ukulele Dataset (`audio_dataset/ukulele/`)**: `GET /api/dataset/ukulele/{summary,profile,zip}`, `POST /api/dataset/ukulele/{sample,recalibrate,reset}`, Range `GET /audio_dataset/ukulele/samples/<file>`.
- **Vocal Dataset (`audio_dataset/vocal/`, 100% isolated)**:
  - `GET /api/dataset/vocal/summary`, `GET /api/dataset/vocal/profile`, `GET /api/dataset/vocal/zip` (`vocal_acoustic_dataset.zip`).
  - `POST /api/dataset/vocal/sample`, `POST /api/dataset/vocal/recalibrate` (`400` on 0 WAVs; runs `scripts/calibrate_vocal.py --real-wavs` / `AcousticCalibrator.calibrateVocal`), `POST /api/dataset/vocal/reset` (isolated — never touches Piano or Ukulele).
  - Range `206` `GET /audio_dataset/vocal/samples/<file>`.
- **Last-Session Practice Recordings (`session_recordings/<piano|ukulele|vocal>/`)**:
  - `POST /api/sessions/recording/audio?instrument=<piano|ukulele|vocal>&sessionId=<id>`, `POST /api/sessions/recording/meta`, `GET /api/sessions/recordings` (optional `?instrument=`), `GET /api/sessions/recordings/<inst>/<id>.json`, Range `GET /session_recordings/<inst>/<id>.wav`.

---

## 13. Android App Architecture, Bidirectional Parity & APK Packaging (`android/`)

The native Kotlin Android app (`com.ojussinghal.learnmusic`, `minSdk 26` / Android 8.0 through `targetSdk 35` / Android 15) supports **100% of Piano, Ukulele, and Hindustani Vocal features offline** (with optional internet for Gemini Vision OMR) using the exact same single-source-of-truth web codebase:
- **Single-Source Packaging**: Gradle `syncWebAssets` bundles `index.html`, `style.css`, all `49` ES modules under `js/` (including the interactive Ukulele Tuner), `assets/`, `songs_data/`, `samples/`, and optional `calibrated_profile.json` files (Piano, Ukulele, Vocal) into `assets/www/`.
- **Embedded Loopback Server (`LocalAppServer.kt`) & On-Device Calibrator (`AcousticCalibrator.kt`)**: Full 12 GET + 13 POST `/api/*` parity, Range `206` WAV streaming, isolated 3-instrument storage, and pure-Kotlin 8192-FFT calibration across Piano, Ukulele, AND Vocal (`calibrateVocal` mirroring `scripts/calibrate_vocal.py` 1:1).
- **Native Hardware, Multi-Touch & Mobile Ergonomics**: Runtime `RECORD_AUDIO`, USB-C/OTG & BLE MIDI (`AndroidMidiBridge.kt`), multi-touch `PointerEvent`s on `PianoKeyboard`, `UkuleleFretboard`, and `VocalSwaraBoard`, portrait + short-landscape (`max-height: 520px`) phone/tablet CSS + safe-area insets, Gallery/Camera OMR picker, `FileProvider` 3-instrument ZIP/JSON share sheet (`AndroidJsBridge.kt`, `MainActivity.kt`), wake lock, Back navigation, and background audio pause.
- **Mandatory Bidirectional Browser ↔ Android Parity Policy**: Any feature, bug fix, REST route, DSP/calibration update, or UI change completed and tested on Browser OR Android MUST be mirrored and verified on the counterpart platform before committing/pushing.

### Building & Testing the Android APK
```bash
cd android
./gradlew testDebugUnitTest
./gradlew assembleDebug    # android/app/build/outputs/apk/debug/learn-music-debug.apk
./gradlew assembleRelease  # signed via LEARN_MUSIC_KEYSTORE_* or gitignored android/keystore.properties
```

---

## 14. Running, Calibrating & Operating the App

- **GitHub Repository**: [`https://github.com/OjusSinghal/learn-music`](https://github.com/OjusSinghal/learn-music) (`git@github.com:OjusSinghal/learn-music.git`)

### 14.1 Start the Local Server
```bash
cd /Users/ojus/official/piano-app
python3 server.py 8080
```
Open **`http://localhost:8080`**, plug in **headphones**, and switch seamlessly between **Piano**, **Ukulele**, and **Vocal** in the top bar.

#### One-Click macOS App (Dock / Desktop / Applications)
Build/reinstall `Learn Music.app` via `bash /Users/ojus/official/piano-app/scripts/macos/build_app.sh` (starts `server.py 8080` via `scripts/macos/launch.sh` and opens `http://localhost:8080/`; stop via `launch.sh --stop`).

### 14.2 Offline Calibration & Benchmark Suites
```bash
# Piano 61-key calibration & LOOCV benchmark (28 WAVs in audio_dataset/samples/)
python3 /Users/ojus/official/piano-app/scripts/calibrate_and_benchmark.py

# Ukulele real-WAV calibration (31 WAVs) & OOD synthetic benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --real-wavs
python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --synthetic-benchmark

# Hindustani Vocal 5-model synthetic ablation & real-voice calibration
python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --synthetic-benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --real-wavs

# Offline last-session practice analysis (piano | ukulele | vocal)
python3 /Users/ojus/official/piano-app/scripts/analyze_session.py --latest
```

### 14.3 Studio Controls & Keyboard Shortcuts
- **`Piano | Ukulele | Vocal`** *(top header)*: Hot-swaps instrument across Home, Learn, Songs, Studio, Microphone DSP, and Data Trainer.
- **`Space` / `←` `→` / `Escape`**: Play/Pause, Seek `±3s`, Close Modals.
- **`L` / `R`**: Toggle `Left`/`Right` Hands (Piano), `Chords`/`Melody` lanes (Ukulele), or `Tanpura`/`Tabla` accompaniment stems (Vocal).
- **`Shift+T`** *(Ukulele mode)*: Opens the interactive **Ukulele Tuner** (5 tuning presets, Chromatic mode, `A4` calibration, 2+2 headstock reference tones `1–4` / `P`, Auto `A`, Chromatic `C`, `Esc` to close).
- **Vocal Controls (`.studio-toolbar` `#vocalControlWrap`)**: `M` / `F` Male/Female presets (`C#3` ↔ `G#3`), Tonic `Sa` dropdown (`MIDI 47..60`), `JI` / `12-TET` microtonal tuning toggle; computer keys `A–K` & `W,E,T,Y,U` audition Swaras on `#vocalSwaraBoard`.
- **`Play-Along ON/OFF` (`#btnPlayAlongToggle`)**: Mutes/plays only guide notes while **`Backing`** (`#btnBackingToggle`, default `65%`) continues playing stereo accompaniment (band or Tanpura+Tabla) in headphones.

---

## 15. Antigravity Global Skill & Living Documentation Policy

The `learn-music` Antigravity/Jetski development skill is maintained in **two byte-identical synchronized locations**:
- **Global Jetski Skill**: `~/.gemini/config/skills/learn-music/`
- **Repository Mirror**: [`agent-skills/learn-music/`](./agent-skills/learn-music/)

Sync the mirror after any skill update:
```bash
rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
  ~/.gemini/config/skills/learn-music/ \
  /Users/ojus/official/piano-app/agent-skills/learn-music/
```

### Automated 6-Stage Verification & Browser ↔ Android Parity Suite (`verify_piano_app.sh`)
Validates Python compilation (all `5` scripts), `ThreadingTCPServer(q=128)`, Piano/Ukulele/Vocal docs, zero harsh red/alert/confirm invariants across all **`51`** files, **`177/177`** matched DOM IDs, `.app-header`/`.studio-toolbar`/2-row `.control-dock`/`.keyboard-section` layout, all **`49` ES modules** + Piano/Ukulele/Vocal Studio sub-bar mutual exclusion in `jsc`, `6/6` Piano WAV fixtures, `116` Piano pieces (`8,525` notes), `8` Ukulele-arranged songs + `108` Ukulele parts (`9,090` notes) + `13/13` real Ukulele WAV fixtures + string-position enforcement + **dedicated Ukulele Tuner DSP (`5` presets, `A4` calibration, flat `C4`, weak-$h_1$ Low-G/Baritone, 4/4 lock, `5/5` real open-string/silence WAVs at `100%`, `95 Hz` Mic HPF & Modal)**, **`swaras.js` JI/12-TET + `108` Vocal curriculum parts (`3,513` notes) + `8` Hindustani `VOCAL_SONGS` (`457` notes) + `8` `VocalArranger` songs (`316` notes) + `VocalPitchDetector` Male weak-$h_1$/Female soprano/vibrato/sibilant/Tanpura bleed + `NoteEvaluator` Vocal Flow/Wait/Tanpura-Tabla immunity + `VocalPitchRenderer` & 25-pad `VocalSwaraBoard` + `GameEngine` 3-way swap & Vocal headphone split + 3-way `ProgressManager` isolation + `PracticeSessionRecorder` (`ukulele` & `vocal`)**, **`37`** concurrent `:8080` HTTP routes, **Stage 5 Browser ↔ Android Parity Audit** (exact 12 GET + 13 POST `/api/*` parity, Range routes, `syncWebAssets` & MIME coverage, JS↔Android bridges & `"vocal"` ZIP handling, Python↔Kotlin Piano/Ukulele/Vocal calibration & MIDI constant parity, multi-touch `pointerdown` on all 3 docks, Vocal tests in `LocalAppServerTest.kt` & `AcousticCalibratorTest.kt`, plus `./gradlew testDebugUnitTest` when JDK 17 + Android SDK are installed), and **Stage 6 `README.md` + Global Skill + Repo `agent-skills/` byte-for-byte mirror sync**:
```bash
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
# Or directly from the repo mirror (append --with-apk to also build the debug APK):
bash agent-skills/learn-music/scripts/verify_piano_app.sh
```

---

## 16. Current Boundaries & Future Roadmap

| Area | Current State | Next-Step Enhancement |
| :--- | :--- | :--- |
| **Vocal Real-Voice Calibration** | Ships with full 18-step (Quick 8) Male/Female Vocal Voice & Tonic Calibration Trainer, `calibrate_vocal.py`, and Android `AcousticCalibrator.calibrateVocal` (`100.0%` synthetic ablation RPA@25¢, `0%` OER/VFA/Tanpura FP). | Record Quick 8 / 18 steps in your own voice inside Data Trainer and click **Recalibrate Vocal Detector** to lock in your personal `Sa`, range, and vibrato profile. |
| **Ukulele Real-Instrument Profile** | Ships calibrated (`version: "2.0.0-ukulele-calibrated"`, `calibrated: true`) from 31 real WAVs (`97.96%` all-28 / `100%` strummed F1, `0` OctErr, `100%` Frame-1 string classification). | Add a `High-G | Low-G` UI toggle pill in Ukulele Studio toolbar (DSP already supports both). |
| **Headphone vs. Open-Speaker Mode** | Optimized for headphones (`Backing` always ON + `Play-Along` guide toggle), with Boersma drone-subtracted ACF for speaker-mode Tanpura bleed in Vocal mode. | Add adaptive loopback AEC inside `piano_worklet.js` for open-speaker Piano & Ukulele playback. |
| **Practice Analytics & Offline OMR** | 3-way isolated Stars, XP, 6 Ranks, Daily Streaks, 8 Achievements, last-session WAV/telemetry analysis, and Gemini Vision OMR (`gemini-2.5-flash`). | Add `A–B` measure-looping brackets on Canvas and an offline WASM/ONNX sheet OMR model. |
