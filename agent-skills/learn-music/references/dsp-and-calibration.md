# DSP & Acoustic Calibration Reference (61-Key Piano & High-G Ukulele)

---

## PART A — 61-Key Piano Acoustic Profile & 6-Stage DSP (`js/audio/polyphonic_detector.js`)

### 1. Empirical Acoustic Characteristics of the User's 61-Key Keyboard
Measured from the 28 lossless `48,000 Hz` 16-bit mono WAV files in `/Users/ojus/official/piano-app/audio_dataset/samples/`:

1. **Ambient Room Floor (`step_01_silence.wav`)**:
   - Median frame RMS: `0.001007`, 90th-percentile RMS: `0.005095`, default `recommendedRmsGate`: `0.00841`.
2. **Missing Fundamental in Deep Bass (`C2–C3`, `MIDI 36..48`)**:
   - `C2 (36)`: `[h1..h6] = [0.00, 0.00, 0.32, 0.41, 0.19, 0.81]` (`0%` energy at `65.41 Hz`).
   - `G2 (43)`: `[0.00, 0.36, 0.39, 0.40, 0.15, 0.73]`; `B2 (47)`: `[0.00, 0.83, 0.46, 0.10, 0.28, 0.06]`; `C3 (48)`: `[0.00, 0.91, 0.27, 0.15, 0.14, 0.10]` (plus strong $h_7$ at `915.7 Hz`).
3. **Sample-Layer Boundary (`D4 [62]` → `E4 [64]`)**:
   - `E3 (52)–D4 (62)` carry strong $h_1$ (`0.20–0.73`) and $h_2$ (`0.66–0.89`); `E4 (64)–C7 (96)` carry `90%–100%` of energy in $h_1$.
4. **Tuning & Inharmonicity ($B$)**: Concert `A4 = 440.0 Hz`, $f_h = h f_0 \sqrt{1 + B h^2}$ (`B ≈ 0.00010–0.00060`).

### 2. Piano 6-Stage Polyphonic Pipeline
1. **Off-Main-Thread Capture (`piano_worklet.js`, `mic.js`)**: Raw PCM (no echo cancellation/noise suppression/AGC), `52 Hz` Butterworth HPF (`Q=0.7`), `4096`-sample ring buffer dispatched every `1024` samples (`21.3 ms` @ `48 kHz`) via zero-gain sink; automatic `AnalyserNode` fallback.
2. **8192-Point Blackman-Harris FFT & Noise Subtraction**: `-92 dB` sidelobe window, `5.86 Hz/bin`, `overSub ≈ 1.8` subtraction against calibrated `25 Hz` room noise bands.
3. **Local Peak Extraction & Physical Acoustic Gate**:
   - `MIDI >= 52`: `hasH1Peak == true` AND `completeness >= 0.55`.
   - `MIDI <= 51`: `completeness >= 0.52` AND `>= 2` odd harmonics in `{h1, h3, h5, h7}` (`> 0.030 * maxClean`).
   - **Major Triad Sub-Octave Trap**: Suppresses bass `m <= 51` when `(m+12, m+16, m+19)` are all candidates unless `hasH1` or `hasH7` (or score-expected).
4. **Multiplicative KL-NMF (20 iters)** over sparse L1-normalized calibrated columns (`1.55×` prior for `expectedMidis`).
5. **Overtone Excess & Temporal Stability**: `h2/h3 >= 2.35` (`1.95` expected) on bass octaves, upper-harmonic suppression (`+19,+24,+28,+31,+34,+36`), 2-frame blind confirmation (1-frame expected+attack), `95 ms` cooldown, 3-frame sustain bridge.
6. **Anti-Leakage Benchmark (`scripts/calibrate_and_benchmark.py`)**: Strict LOOCV on single-note anchors (`steps 02–20`) + zero-shot chords (`steps 23–28`): **`94.74%` Overall F1**, **`100.0%` Recall**, **`100.0%` Polyphonic Chord F1 (`6/6` exact)**.

---

## PART B — Nylon-String Ukulele Acoustic Profile & 7-Stage DSP (`js/audio/ukulele_detector.js`)

*(Full physics study & literature comparison in `/Users/ojus/official/piano-app/docs/UKULELE_ACOUSTIC_RESEARCH.md`.)*

### 3. Acoustic Physics of Standard High-G Ukulele (`G4–C4–E4–A4`, MIDI `67, 60, 64, 69`, Frets `0..12`)
1. **Coupled Wooden Soundbox Resonances**:
   - Helmholtz soundhole air mode **$A_0 \approx 260\text{–}310\text{ Hz}$** (`C4–D#4`) + Main top-plate mode **$T(1,1) \approx 450\text{–}550\text{ Hz}$** (`A4–C#5`), strongly shaping `C4–D4` fundamentals and their $h_2$.
2. **Nylon/Fluorocarbon String Dynamics**:
   - **`10–25 ms` broadband pluck click** (`1.2–6.5 kHz`), steep viscoelastic harmonic damping (`85–95%` of energy in $h_1..h_5$), short high-fret decay (`0.35–0.65 s`), **`+5..+22 cents` initial sharp tension bend** on hard plucks, and fret-dependent inharmonicity $B \propto L_{\text{eff}}^{-2}$ (quadrupling by fret 12).
3. **Re-Entrant Tuning & Unison String Beating**:
   - High-G has **no playable notes below `C4 (261.63 Hz)`** — a **`180 Hz` HPF** (`mic.js` + `ukulele_detector.js`) strips room rumble, speech fundamentals, and sub-C4 phantom roots cleanly (`135 Hz` in `tuning: "low-g"` for `G3 = 196 Hz`, which also enables an odd-harmonic guard on `MIDI 55..59`).
   - **6 of 8 essential chords (`Am, F, G, Dm, Em, D`) double one pitch across two separate strings** (`A4+A4` or `G4+G4`). The doubled note produces `~1.7×–2.0×` NMF activation plus `2–8¢` beating dips, which causes naive `maxAct` thresholds to drop single-string chord voices (`C4`, `D4`, `F4`, `B4`).
4. **Staggered Strum Sweeps (`20–85 ms`)**: Down-strums (`G→C→E→A`), up-strums (`A→E→C→G`), and thumb arpeggios sweep across 4 strings sequentially; without aggregation, chords fragment into 3–4 separate blips.

### 4. Ukulele v2.0.0 7-Stage Polyphonic Pipeline (`js/audio/ukulele_detector.js`)
1. **Stage 1 — Tuning-Adaptive HPF, Dual RMS & Right-Edge Attack Transient Gate**: `180 Hz` High-G (`MIDI 60..84`) or `135 Hz` Low-G (`MIDI 55..84`), dynamically scaled by sensitivity (`0.05..1.0`). Computes both `rawRMS` and Blackman-Harris **window-centered `winRMS`**; gates frames where `winRMS < rmsGate * 0.90` or `winRMS < rawRMS * 0.70` (rejecting outer-skirt window truncation slivers that fire early body-thump ghosts before string energy enters the center of the `85.3 ms` window) while keeping held sustain alive.
2. **Stage 2 — 8192-Point Blackman-Harris FFT & Noise Subtraction**: `4096` win / `1024` hop (`21.3 ms`), `-92 dB` sidelobes, `1.75×` room noise subtraction, `8.5 kHz` upper cutoff, and sensitivity-scaled `maxClean` floor (`max(0.18, rmsGate * 72)`).
3. **Stage 3 — Spectral Flatness (SFM) & HNR Pluck-Click Gate**: Rejects percussive broadband pluck transients / muted chucks (`SFM > 0.44 && peakEnergyRatio < 0.24`).
4. **Stage 4 — Asymmetric `[-30¢, +40¢]` Peak Gate & Sub-Cent Chromatic Tuner**: Absorbs hard-pluck sharp bends and computes parabolic sub-bin pitch across `180..1150 Hz` (`135..1150 Hz` Low-G), returning `{ dominantFreq, dominantMidi, centsOff, tunerNote: { name, midi, targetFreq, measuredFreq, centsOff, inTune, nearestOpenString } }`.
5. **Stage 5 — Nylon KL-NMF (22 iters), Unison Scaling, Symmetric Skirt Guard & Two-Ratio (`h2+h4`) Octave Verifier**:
   - Caps normalization reference at `refAct = min(maxAct, secondAct * 1.45)` when polyphonic so unison strings (`A4+A4`, `G4+G4`) never suppress single-string tones; uses `0.12` threshold for high-completeness (`>= 0.78`) 4th voices when `>= 3` strong voices ring (capturing soft `B4` in `G7` up-strums).
   - **Symmetric Adjacent-Semitone Skirt Guard**: Rejects `act < 0.30 * max(acts[m-1], acts[m+1])` on BOTH sides (`m-1` and `m+1`), preventing `F#4` leakage below `G4`.
   - **Two-Ratio Octave Verifier**: Combines `h2/h1` excess (`exp_h2 >= 0.24`) with **`h4/h1` (`highH2`) proof** (`h4_excess >= 3.2 && highH2 > lowH3 * 0.90`), cleanly verifying `C4+C5` in `C Major` (`C6` is `7×–20×` above `C4`'s calibrated `h4`) while rejecting solo `E4/A4/F#4` overtones.
   - Enforces physical 4-string voice cap (`maxVoices = 4`).
6. **Stage 6 — 2-Frame `h1`-Jump Unison-Beating / Decaying-Ring Guard & Persistence-Verified `122 ms` Strum-Aggregation Window**:
   - **2-Frame Raw-`h1` Jump & Continuous-Play Decaying-Ring Guard**: Rejects phantom `+12` onsets (`A5` during `F Major` unison `A4+A4` beating dips, `F#5`/`E5`/`G5` unmasked decaying harmonics) AND re-emerging decaying open strings (`midi >= 60`, `!isExpected`, `keyH1Jumped === 0`, `!isPluckAttack`, `winRms <= prevWinRms * 1.04`), keeping them in `activeNotes` without firing false new onsets during continuous melodies.
   - **Melody Bypass (`0 ms` buffer) & Post-Hit Protection**: `mic.js` only sets `isChordExpected = expectedMidis.length > 1` when `expectedMidis` is non-empty; in score-informed single-note mode (`expectedMidis !== null`), expected targets emit in `1` frame (`~28.9 ms` mean latency) while unexpected distractors require `4` frames. When `expectedMidis` turns `null` right after a hit, the `122 ms` strum buffer catches residual 1–2 frame wooden body-thump transients (`F#4 = 66` on `A4`) and never resurrects them on empty flush (`bestFrames >= 3` required for fallback).
   - **Continuous-Play Benchmark (`uku_l1_1_p1` 25-note real-WAV sequence)**: **`100.0%` accuracy (`25/25` Perfect, `0` Wrong, `0` Missed)** in both Flow and Wait mode.
7. **Stage 7 — Same-Pitch String-Position Classifier (`stringProfiles`), Score-Informed Priors & Chord Symbol Classifier**:
   - **Same-Pitch String Disambiguation (High-G `MIDI 67/69/64`, `calibrated: true` from 31 Real WAVs)**: Separates all 3 identical-fundamental string overlaps (`E·f3` vs `G·O` on `G4=67`, `G·f2` vs `A·O` on `A4=69`, `C·f4` vs `E·O` on `E4=64`) on solo/dyad frames (`frameAccepted.length <= 2`) using an **asymmetric one-sided open-vs-fretted log-harmonic envelope** (`MAX_OPEN_SPAN = 0.85`, adaptive feature weights for `logR2`, `logR3`, `h3ToH2Log`, optional `logR4` only when `r4 > 0.008`), **decay-tail EMA freeze** (`p1 < 28%` peak after `>= 6` frames), and bounded settled steady-state inharmonicity $B$ (accumulated ONLY once `count >= 3` and `|centsDrift| < 12¢` so the `~350–372 Hz` attack body-thump `-38..-47¢` pull never poisons $B$). Because thicker fretted strings are physically low-pass damped by string gauge + fingertip termination (`E·f3`: `r2=0.053, r3=0.042`; `G·f2`: `r2=0.074, r3/r2=1.9`; `C·f4`: `r2=0.076, r3=0.0002`) while open thinner strings span from soft live thumb plucks up to bright Data-Trainer plucks, capping `openRef = min(openPos, fretPos + 0.85)` achieves **`6/6` (`100%`, `conf >= 0.994`) Frame-1 calibration separation**, **`17/17` (`100%`) live session open-string accuracy** (`4/4 G·O`, `8/8 E·O`, `5/5 A·O`), and **`10/10` end-to-end `NoteEvaluator` wrong-string cross-checks** (`stringCalibrated === true && stringConfidence >= 0.78`).
   - `1.55×` NMF prior + 1-frame attack confirmation + `identifyUkuleleChord(activeMidis)`.

### 5. Real-WAV Calibration (`28` Recorded WAVs) & OOD Synthetic Benchmarks (`scripts/calibrate_ukulele.py`)
- **Empirical Acoustics (`audio_dataset/ukulele/samples/`, `28` `48 kHz` WAVs)**:
  - **Room Floor (`uku_step_01_silence.wav`)**: `medianRms = 0.002202`, `p90Rms = 0.002457`, `recommendedRmsGate = 0.00550`.
  - **Wooden Soundbox Resonance**: Strong body mode at `~349–372 Hz` (`F4` `pkRMS=0.2561`, `F#4` `pkRMS=0.2071`, `3–4×` louder than adjacent notes), producing a damped `30–50 ms` attack body-thump at `~365–372 Hz` on every pluck/strum; `extract_anchor_template` measures steady $f_0$ before fitting $B \in [0.00005, 0.00055]$ (also mirrored in Android `AcousticCalibrator.kt`).
- **Real-WAV Benchmark (`python3 scripts/calibrate_ukulele.py --real-wavs`, Strict LOOCV on `steps 02–15`, Zero-Shot on `01, 16–28`)**:
  - **Tuned v2.0.0 Blind LOOCV & Hybrid (All 28 Steps)**: **`F1 = 97.96%`, `Prec = 100.00%`, `Rec = 96.00%`, `Exact = 27/28 (96.4%)`, `OctErr = 0`** | Single-Note LOOCV **`14/14 (100.0%)`** | Strummed Set (27 steps excl. `1.07 s` broken-arpeggio `step 27`): **`100.00%` F1 (`27/27` Exact, `7/7` Chord Symbols)** | Silence FP `0` | Latency: Single `28.9 ms`, Strum `149.3 ms`. (Up from `70.59%` Blind / `85.71%` Hybrid before tuning; verified 1:1 in macOS `jsc`.)
- **OOD Synthetic 5-Model Ablation (`python3 scripts/calibrate_ukulele.py --synthetic-benchmark`)**:
  - **Single-Frame Monophonic YIN**: Overall `F1=51.95%`, Chords/Dyads `F1=19.05%` (`1/11` exact).
  - **Raw FFT Peak Picking**: Overall `F1=75.19%`, `Prec=60.24%`, `OctErr=33` (`6/28` exact).
  - **Naive Uncalibrated NMF (No Strum Agg)**: Overall `F1=71.79%`, Chords/Dyads `Rec=38.71%` (`F1=55.81%`).
  - **Tuned v2.0.0 Ukulele KL-NMF + Strum-Agg (Blind LOOCV) & Hybrid**: **Overall `F1=100.00%`, `Prec=100.00%`, `Rec=100.00%`, Exact `28/28 (100.0%)`, `OctErr=0`** | Single-Note LOOCV `14/14 (100.0%)` | Chords & Dyads `11/11 (100.0%)` | Silence FP `0` | Chord Symbols `8/8 (100%)` | Unified 1-Burst Strums `8/8` | Tuner MAE `0.94¢` | Latency: Single `21.3 ms`, Strum `154.7 ms`.

### 6. 31-Step Ukulele WAV Data Collection (`js/trainer/ukulele_curriculum.js` → `audio_dataset/ukulele/samples/`)
- Step 1: Room Silence (`3.0s`) · Steps 2–5: Open `G4, C4, E4, A4` · Steps 6–15: 10 fret anchors up to fret 12 (`D4..A5`) · Steps 16–17: Soft pluck vs hard forte strum · Steps 18–20: `C4+E4`, `E4+G4`, Unison `A4+A4` · Steps 21–28: `C, Am, F, G, G7` (up-strum), `Dm, Em` (slow arpeggio), `D` · **Steps 29–31 (`category: "string_positions"`, optional Same-Pitch Strings)**: `uku_step_29_e_fret3_g4` (`E-f3` G4), `uku_step_30_g_fret2_a4` (`G-f2` A4), `uku_step_31_c_fret4_e4` (`C-f4` E4).
- Clicking **`Recalibrate Ukulele Detector`** (or running `python3 scripts/calibrate_ukulele.py --real-wavs`) extracts real templates, measured-$f_0$ inharmonicity $B$, room noise floor, and `stringProfiles` (`MIDI 67/69/64`, physics-extrapolated until Steps 29–31 are recorded, then `calibrated: true` empirical) from `audio_dataset/ukulele/samples/`, runs zero-leakage LOOCV on the 28 core steps, writes `audio_dataset/ukulele/calibrated_profile.json`, and updates `js/audio/ukulele_profile.js` (`calibrated: true`) for live hot-reload. (Mirrored in Android `AcousticCalibrator.kt`.)

---

## PART C — Mandatory Browser ↔ Android Calibration & DSP Parity

- **Single-Source Runtime DSP**: Both Browser and Android WebView run the exact same `js/audio/polyphonic_detector.js`, `js/audio/ukulele_detector.js`, `js/audio/piano_worklet.js`, `js/audio/mic.js`, and bundled `js/audio/{calibrated,ukulele}_profile.js` (packaged via `android/app/build.gradle.kts` `syncWebAssets`).
- **Dual-Implementation Calibration Lockstep**: Whenever calibration math, FFT/window/hop sizes (`4096/8192/1024`), harmonic counts (`10` Piano / `8` Ukulele), `dsp` metadata (`strumWindowMs=122`, `pluckFlatnessGate=0.44`, `windowEdgeRatioGate=0.70`), `silenceProfile`, `templates`, `inharmonicity` $B$ bounds, or `stringProfiles` (`MIDI 67/69/64`, Steps 29–31) are changed and tested in **`scripts/calibrate_and_benchmark.py` / `scripts/calibrate_ukulele.py`** OR in **`android/app/src/main/java/com/ojussinghal/learnmusic/AcousticCalibrator.kt`**, you **MUST** port the exact change to the other implementation (and update `AcousticCalibratorTest.kt` + `verify_piano_app.sh` Stage 5) before finishing.
