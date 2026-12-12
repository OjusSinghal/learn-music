# 🎹🎸🎤 Music Learner — Piano, Ukulele, Acoustic Guitar & Hindustani Classical Vocal Conservatory (Browser & Android)

A zero-dependency, real-time interactive **Piano, Ukulele, Steel-String Acoustic Guitar & Hindustani Classical Vocal** conservatory and play-along web + native Android application (**Music Learner** interim brand).

- **5-Octave 61-Key Piano** (`C2–C7`, MIDI `36..96`)
- **Standard High-G Re-Entrant Ukulele** (`G4–C4–E4–A4`, frets `0..12`, MIDI `60..81`; Low-G `G3` DSP extensible)
- **6-String Steel-String Acoustic Guitar** (`E2–A2–D3–G3–B3–E4`, frets `0..12`, MIDI `40..76`; Drop-D / DADGAD / Open G / Open D `MIDI 38..79`)
- **Hindustani Classical Vocal** (Movable Tonic `Sa`: Male `C#3` Kali 1 / Female `G#3` Kali 4 / Auto, 12-Swara 5-Limit Just Intonation & `12-TET`, 22 Shrutis, 10 Thaats, 7 Taals, 3-Saptak `ṃ/P̣..Ṗ`)

**Repository**: [`https://github.com/OjusSinghal/learn-music`](https://github.com/OjusSinghal/learn-music) (`git@github.com:OjusSinghal/learn-music.git`)

---

## Key Highlights

- **Global 4-Way Switching, Focused Studio & Isolated Mastery**: Seamless `Piano | Ukulele | Guitar | Vocal` switching across uncluttered Home, Learn, Songs, and Studio views with a Pause-on-Open **Studio Settings & Tools** modal (`#studioSettingsModal` housing Data Trainer, Tuners, Import, Backing/Mix, Audio Sync, Feedback & Legend out of live play, with `#btnOpenStudioSettings` pinned on the right edge of mobile portrait toolbars alongside a non-shrinking single-row `.control-dock`), four completely isolated `ProgressManager` stores, optional per-session star/tag/note feedback (`#resultsFeedbackCard` + `#sessionFeedbackModal`), and automatic gapless last-session WAV + telemetry recording.
- **Researched Real-Song Curricula & Hindustani L1–L9**:
  - **Piano, Ukulele & Guitar**: Active **Levels 1–3** real-song curricula (`36` lessons · `113` musical-form parts · `10,289` notes · `50` `.m4a` stems `16.28 MiB` across `audio_backing/l1_l2/` [`34`, `11.43 MiB`] & `audio_backing/l3_l4/` [`16`, `4.85 MiB`] · `0%` bleed · `0.000 ms` sync · `<= 1` new chord/lesson · additive `CURRENT_CURRICULUM_VERSION = 3` preserving 100% of L1–L2 mastery) + interactive **Levels 4–9 Coming Soon** roadmap (`18` stubs) and **"New Chord Unlocked"** theory/audio modal (`#chordUnlockModal`).
  - **Hindustani Classical Vocal**: Complete **9-level** syllabus (`36` lessons · `108` parts · `3,513` notes — `72` active lessons · `221` active parts · `13,802` active notes across all 4 instruments) + `8` native Bandishes/Taranas (`100%` isolated).
- **Stereo Headphone Backing Band vs. Soothing Play-Along Split, Centered Lyrics & Live Assist**: Always-on stereo backing (`6` studio grooves + `7` stereo Jawari Tanpura & Sa-tuned Tabla cycles + live MIT `MuseScore_General.sf3` studio band + pitch-preserving `SignalsmithStretch` multi-stem `.m4a` slicing + large dead-center 60 FPS karaoke lyrics decoupled from the right-edge Speaker-Safe pill) cleanly separated from the `Play-Along` dock toggle (`#btnPlayAlongToggle`, `AcousticGuideSampler` stereo wood-room reverb), paired with **Audio & Bluetooth Latency Sync** (`#audioSyncModal`), a non-pausing corner **`TimingDriftMonitor` earbud-sync nudge** (`#timingDriftToast`), and a non-pausing Flow-mode **`TempoAssistMonitor` slow-down prompt** (`#tempoAssistToast`: `Decrease by 25%` / `Keep this tempo` / `Don't show again for this song` when an active player misses `> 50%` of recent musical events).
- **Calibrated Acoustic DSP, Precision Tuners & Standalone Interactive Fretboard Lab**: Off-main-thread `AudioWorklet` + `8192`-FFT KL-NMF polyphonic detectors (Piano `94.74%` LOOCV / `100%` chord F1; Ukulele `97.96%` real-WAV / **`99.44%`** Dec 10 & **`97.31%`** Dec 9 session replay; Guitar `98.67%` Blind / `100%` Hybrid OOD F1; Vocal `100%` `RPA@25¢` & `0%` OER/VFA), interactive 2+2 Ukulele (`95 Hz` HPF) & 3+3 Guitar (`48 Hz` HPF) tuners, standalone **Interactive Fretboard** Studio Lab (`#viewStudio.is-fretboard-lab`, freeing `+142 px` during Guitar & Ukulele song play while providing spacious chord exploration & audition), and isolated 4-instrument Data Trainers.
- **Calm Conservatory Aesthetic, Single-Lane Gating & Full Android Parity**: Studio Obsidian & Acoustic Ivory design (`0` harsh reds, `0` blocking `alert`/`confirm`), 4-tier subtle feedback colors (`#5EB88A` / `#9FD6B7` / `#D9B86C` / `#C97A7E`), per-chord colored continuous strum bricks (`CHORD_COLOR_PALETTE`), strict chord-label gating (zero floating chord names on solo/arpeggio/single-note parts while preserving full `BackingTrackEngine` harmony), automatic single-lane `Left/Right` & `Chords/Melody` toggle gating on single-track Piano/Ukulele/Guitar parts (Vocal `Tanpura/Tabla` always freely toggleable), and full single-source native Kotlin Android APK parity (`com.ojussinghal.learnmusic`, API `26–35`, locally verified with Temurin JDK 17 + Android SDK + Pixel 6 API 35 ARM64 AVD).

---

## Documentation Map

Detailed documentation is organized in a clean nested hierarchy under [`docs/`](./docs/README.md):

| Section | Entry Hub | Highlights |
| :--- | :--- | :--- |
| **All Documentation** | [`docs/README.md`](./docs/README.md) | Master documentation index & cross-reference hub |
| **System Architecture** | [`docs/architecture/README.md`](./docs/architecture/README.md) | [System Overview & Project Tree](./docs/architecture/system-overview.md) · [Headphone Backing, Stems & Latency Sync](./docs/architecture/audio-and-backing.md) · [UI, Palette & Practice Modes](./docs/architecture/ui-and-practice.md) · [REST API & OMR Ingestion](./docs/architecture/api-and-ingestion.md) · [Vocal Blueprint](./docs/architecture/vocal/README.md) |
| **Instruments** | [`docs/instruments/README.md`](./docs/instruments/README.md) | [61-Key Piano](./docs/instruments/piano.md) · [High-G Ukulele](./docs/instruments/ukulele.md) · [Steel-String Guitar](./docs/instruments/guitar.md) · [Hindustani Vocal](./docs/instruments/vocal.md) |
| **Pedagogy & Curricula** | [`docs/pedagogy/README.md`](./docs/pedagogy/README.md) | [9-Level Roadmap](./docs/pedagogy/roadmap/README.md) · [Piano](./docs/pedagogy/piano/README.md) · [Ukulele](./docs/pedagogy/ukulele/README.md) · [Guitar](./docs/pedagogy/guitar/README.md) · [Vocal](./docs/pedagogy/vocal/README.md) |
| **Acoustic DSP & Benchmarks** | [`docs/dsp/README.md`](./docs/dsp/README.md) | [Piano DSP](./docs/dsp/piano/README.md) · [Ukulele DSP](./docs/dsp/ukulele/README.md) · [Guitar DSP](./docs/dsp/guitar/README.md) · [Vocal DSP](./docs/dsp/vocal/README.md) |
| **Native Android & Parity** | [`docs/android/README.md`](./docs/android/README.md) | [6-Surface Browser ↔ Android Parity, Kotlin Modules & QA](./docs/android/parity-and-qa.md) |
| **Licenses & Feedback Data** | [`ATTRIBUTIONS.md`](./ATTRIBUTIONS.md) | [Vendored Licenses](./js/vendor/LICENSES.md) · [Feedback Store Schema](./learning_feedback/README.md) · [Feedback Round Archive](./feedback_data/README.md) |
| **Antigravity Agent Skill** | [`agent-skills/learn-music/SKILL.md`](./agent-skills/learn-music/SKILL.md) | Concise Tier 1 agent routing hub + nested [`references/`](./agent-skills/learn-music/references/README.md) mirrored byte-for-byte with `~/.gemini/config/skills/learn-music/` |

---

## Quick Start

### 1. Run Locally (Browser / Desktop)
```bash
cd /Users/ojus/official/piano-app
python3 server.py 8080
```
Open **`http://localhost:8080`**, plug in **headphones**, and switch between **Piano**, **Ukulele**, **Guitar**, and **Vocal** in the top header.
- **One-Click macOS App**: Build/reinstall `/Applications/Learn Music.app` via `bash scripts/macos/build_app.sh` (runs `scripts/macos/launch.sh`; stop with `scripts/macos/launch.sh --stop`).

### 2. Run Calibration, Benchmarks & Session Forensics
```bash
python3 scripts/calibrate_and_benchmark.py                    # Piano 61-key (28 WAVs)
python3 scripts/calibrate_ukulele.py --real-wavs              # Ukulele (31 WAVs)
python3 scripts/calibrate_ukulele.py --synthetic-benchmark    # Ukulele OOD ablation
python3 scripts/calibrate_guitar.py --synthetic-benchmark     # Guitar OOD ablation
python3 scripts/calibrate_guitar.py --real-wavs               # Guitar real WAVs
python3 scripts/calibrate_vocal.py --synthetic-benchmark      # Vocal 5-model ablation
python3 scripts/calibrate_vocal.py --real-wavs                # Vocal real WAVs
python3 scripts/analyze_session.py --latest                   # Last-session replay forensics
```

### 3. Build & Test the Android App
```bash
cd /Users/ojus/official/piano-app/android
./gradlew testDebugUnitTest assembleDebug
./gradlew assembleRelease   # signed via LEARN_MUSIC_KEYSTORE_* or gitignored android/keystore.properties
```

### 4. Run Automated 6-Stage Verification & Mirror Skill Sync
```bash
rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
  ~/.gemini/config/skills/learn-music/ \
  /Users/ojus/official/piano-app/agent-skills/learn-music/

bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
# Append --with-apk when JDK 17 + Android SDK are installed
```

---

## Current Boundaries & Future Roadmap

| Area | Current State | Next-Step Enhancement |
| :--- | :--- | :--- |
| **Steel-String Guitar Calibration** | Ships ready for recording with 36-step (**Quick 16**) Data Trainer (`audio_dataset/guitar/`), `calibrate_guitar.py` & Android `AcousticCalibrator.calibrateGuitar` (`98.67%` Blind / `100%` Hybrid OOD F1). | Record Quick 16 / 36 steps on a real steel-string acoustic guitar and recalibrate. |
| **Vocal Real-Voice Calibration** | Ships with 18-step (**Quick 8**) Male/Female Voice & Tonic Trainer, `calibrate_vocal.py` & Android `AcousticCalibrator.calibrateVocal` (`100%` `RPA@25¢`, `0%` OER/VFA). | Record Quick 8 / 18 steps in your own voice to lock personal `Sa`, range, and vibrato profile. |
| **Ukulele Real-Instrument Profile** | Calibrated from `31` real WAVs (`97.96%` all-28 / `100%` strummed, `99.44%` Dec 10 & `97.31%` Dec 9 real user session replays, `0` false wrong notes). | Add a `High-G | Low-G` UI toggle pill in Ukulele Studio toolbar (DSP & Tuner already support both). |
| **Headphone vs. Open-Speaker Mode** | Optimized for headphones + Boersma drone-subtracted ACF for Vocal Tanpura bleed + Speaker-Safe lyrical vocal mute. | Add adaptive loopback AEC inside `piano_worklet.js` for open-speaker Piano/Ukulele/Guitar. |
| **Practice Analytics & Offline OMR** | 4-way isolated Stars/XP/Ranks/Streaks/Achievements, session WAV/telemetry forensics & Gemini Vision OMR (`gemini-2.5-flash`). | Add `A–B` measure-looping brackets on Canvas and an offline WASM/ONNX sheet OMR model. |
