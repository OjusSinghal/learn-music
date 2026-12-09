# DSP & Acoustic Calibration Reference (61-Key Piano, High-G Ukulele, Steel-String Acoustic Guitar & Hindustani Classical Vocal)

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
1. **Coupled Wooden Soundbox Resonances**: Helmholtz soundhole mode $A_0 \approx 260\text{–}310\text{ Hz}$ + Top-plate mode $T(1,1) \approx 450\text{–}550\text{ Hz}$ (plus empirical `~349–372 Hz` body-thump mode).
2. **Nylon/Fluorocarbon String Dynamics**: `10–25 ms` pluck click, steep viscoelastic harmonic damping, `+5..+22¢` sharp pluck tension bend, and fret-dependent inharmonicity $B \propto L_{\text{eff}}^{-2}$.
3. **Re-Entrant Tuning & Unison Beating**: `180 Hz` High-G HPF (`135 Hz` Low-G `G3=55`); 6 of 8 essential chords (`Am, F, G, Dm, Em, D`) double `A4` or `G4` across two strings.
4. **Staggered Strum Sweeps (`20–105 ms`)**: Aggregated via the persistence-verified `122 ms` Strum-Aggregation Window.

### 4. Ukulele v2.0.0 7-Stage Polyphonic Pipeline & Verified Benchmarks (`scripts/calibrate_ukulele.py`)
1. **Stage 1**: Tuning-adaptive HPF (`180/135 Hz`), dual `rawRMS` & Blackman-Harris window-centered `winRMS` right-edge attack transient gate (`winRMS/rawRMS >= 0.70`, lowered to `0.52` on active/loud chord sweeps in Stage 1b alongside an `expectedChordSoftVoice` floor `0.055`/`0.06` so soft High-G `G4` voices inside strums are never blinded).
2. **Stage 2**: `8192`-pt Blackman-Harris FFT (`4096/1024`), `1.75×` noise subtraction (`<= 8.5 kHz`).
3. **Stage 3**: Spectral Flatness (`SFM > 0.44`) & HNR pluck-click gate.
4. **Stage 4**: Asymmetric `[-30¢, +40¢]` peak gate + parabolic sub-cent `G-C-E-A` chromatic tuner.
5. **Stage 5**: Nylon KL-NMF (22 iters), unison-resilient scaling (`min(maxAct, secondAct * 1.45)`), symmetric adjacent-semitone skirt guard, strengthened two-ratio (`h2/h1` + `h4/h1`) octave verifier requiring real upper fundamental (`highHasRealH1 = highH1 >= highH2 * 0.65`, blocking bright open-string `h4` spikes masquerading as `+12`), parent odd-harmonic guard (`lowOddProvesParent = lowH3 > highH2 * 1.5 && lowH3 > lowH1 * 0.55` on `strongIndependent`/`clearH2Excess`, blocking dual-polarization `h1`-dip octave ghosts), and `octH4Rescued` + perfect-fifth `fifthBlocksH4` guard (rescuing true `C5 (72)` over bright `C4` templates without admitting phantom `h4` octaves), plus 4-string voice cap.
6. **Stage 6**: 4-voice cap hold-preservation (keeps `activeHoldFrames[ki] >= 1` while `currKeyH1 >= 3.0 && prevKeyH1 >= 3.0 && currKeyH1 >= prevKeyH1 * 0.72` so temporarily masked ringing strings like open `C4` never drop `wasHeld` and re-fire), transient `h1`-collapse clearing (`h1Now < prevKeyH1 * 0.60 && !isRmsAttack` on `streakFrames >= 2` clears `keyH1Jumped` on sympathetic/body-thump spikes), 2-hop per-string staggered-strum re-attack detector (`strongStringReattack` using `prev2KeyEnergy` & `max(prevKeyH1, prev2KeyH1)`), genuine-attack-only `strumActiveSeen` held-voice co-emission + priority-ordered 4-voice cap in `_flushStrumBuffer`, `320 ms` decaying `+12` post-trigger guard in `isBeatingOrDecayingOct`, symmetric `isDecayingReentry` (`!isRmsAttack && !strumActive` across expected `1.02` and non-expected `1.04` notes so quiet `spectralFlux` decay flickers never emit phantom wrong notes while trailing chord voices like `B4` in `G7` remain intact), and persistence-verified `122 ms` Strum-Aggregation Window (with `0 ms` single-note melody bypass at `28.9 ms` latency). Paired with `NoteEvaluator` `#5a` early-hit `_isSustainedPreviousHit` (`Math.min(n.time, n.hitTime ?? n.time) - 0.08`), `#5b` `_isTrailingDuplicateOfPreviousHit`, and `#5c` `isPostSongTail()` post-song wrong-note guard.
7. **Stage 7**: Empirically calibrated `stringProfiles` same-pitch classifier (`MIDI 67/69/64`, Steps 29–31: `E·f3` vs `G·O`, `G·f2` vs `A·O`, `C·f4` vs `E·O`) with nominal+fundamental dual-anchored `h2..h6` search (immune to Frame-1 Helmholtz body-thump sharp `f1` pulls), `h5/h6` total upper-harmonic brightness (`measUb`, resolving `1/3`-node `r3` comb-filter nulls on Open `G4`), and honest confidence calibration (`<= 0.70` early attack `feat.count < 3`, `<= 0.72` overlap zone without strong stiffness `B`, preserving `6/6` Frame-1 cal labels & `>= 0.78` high-confidence enforcement), achieving **`6/6` (`100%`) Frame-1 calibration separation**, **`88.60% -> 96.73%` (`+8.13%`, `0` regressions, misses `252 -> 52`, wrongs `38 -> 17`) across 25 real user session WAV replays** (`uku_l1_1_p1/p2/p3` → `100.0%`, `uku_l1_2_p1/p2/p3` → `96.9%/100.0%/98.8%`, genuine user mistakes still caught honestly), and **`31/31` (`100%`)** exact JS calibration WAVs + `identifyUkuleleChord()`.
- **Real-WAV Benchmark (`31` WAVs in `audio_dataset/ukulele/samples/`)**: Blind LOOCV & Hybrid **`97.96%` F1** across all 28 core steps (`27/28` exact; **`100.00%` / `27/27`** across all strummed steps excluding slow `1.07 s` broken-arpeggio `step 27`), `0` OctErr, Silence FP `0`.
- **OOD Synthetic 5-Model Ablation**: Tuned v2.0.0 Blind LOOCV & Hybrid **`100.00%` F1 (`28/28` exact, `8/8` unified chords, `0.94¢` tuner MAE, `0` OctErr)**.

### 4.1 Dedicated Precision Ukulele Tuner DSP (`js/ukulele/tuner_dsp.js` — `UkuleleTunerEngine`)
Runs a dedicated zero-allocation monophonic tracker (`mic.setTunerMode(true)` sets live HPF to **`95 Hz`** for Ukulele) across **`98–1150 Hz` (`G2..D6`)** covering **5 presets** (*Standard High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + **Chromatic** + **`A4 (430–450 Hz)`**:
- `90–2600 Hz` 2nd-order Butterworth bandpass + `8192`-pt Wiener–Khinchin NSDF/CMNDF + Blackman-Harris odd-harmonic prominence verifier (`>= 4.0×` local floor) + `550 ms` `±5¢` hold-to-lock.
- **Verified Accuracy**: **`100.0%` (`224/224` frames)** on real recorded open-string WAVs (`G4`, `C4`, `E4`, `A4`, soft `C4`), `0` silence FP, `< 0.3¢` on detuned & weak-$h_1$ Low-G/Baritone benchmarks.

---

## PART C — Steel-String Acoustic Guitar Profile & 7-Stage DSP (`js/audio/guitar_detector.js`)

*(Full dreadnought/OM acoustic physics study, schema & 36-step protocol in `/Users/ojus/official/piano-app/docs/GUITAR_ACOUSTIC_RESEARCH.md`.)*

### 5. Acoustic Physics of Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`, MIDI `40..76`, Drop-D `D2=38`)
1. **Dreadnought / OM Body Resonances & Sub-$A_0$ Weak Fundamental**:
   - Helmholtz soundhole mode $A_0 \approx 95\text{–}115\text{ Hz}$ (peaks near `G2–A2`) and main top-plate monopole $T(1,1) \approx 175\text{–}210\text{ Hz}$ (peaks near `F3–G#3`).
   - Low `E2 (82.41 Hz)` and Drop-D `D2 (73.42 Hz)` fall **below $A_0$**, causing severe dipole air-cancellation of $h_1$ (`0%–18%` of $h_2/h_3$) — naive pitch pickers jump up an octave to `E3`/`D3`.
2. **Wound Phosphor-Bronze Bass (`E2, A2, D3, G3`) vs. Plain Steel Treble (`B3, E4`)**:
   - Crisp `G3 → B3` timbral boundary; rich `12–16` upper harmonics up to `10.5 kHz`; long `2.2–6.0 s` steel sustain; metallic pick/nail transient (`1.8–6.8 kHz`) and wound-string finger-slide squeaks (`2.0–5.0 kHz`, very low sub-`1.2 kHz` energy).
3. **Multi-Octave 4/5/6-String Chord Doublings & Strum Sweeps (`35–145 ms`)**:
   - Open & barre chords deliberately double octaves (`Em/E`: `E2+E3+E4` & `B2+B3`; `G`: `G2+G3+G4`; `F`: `F2+F3+F4` & `C3+C4`). Detector must preserve **true octave doublings** while suppressing spurious upper overtones (`+19, +24, +28`) and respecting muted bass strings (`Am/A/C/B7` mute `E2`; `D/Dm` mute `E2, A2`).
4. **5 Canonical Same-Pitch Adjacent-String Unison Pairs**:
   - `E2·f5 = A2·O [45]`, `A2·f5 = D3·O [50]`, `D3·f5 = G3·O [55]`, `G3·f4 = B3·O [59]`, `B3·f5 = E4·O [64]`. Because low strings have weak $h_1$, string-position features normalize harmonics against **`pRef = max(p1, p2)`** (`r2..r5`, `h3/h2`, `h4/h2`, `h5/h3`, stiffness $B$).

### 6. Steel-String Guitar 7-Stage Polyphonic Pipeline & Verified Benchmarks (`scripts/calibrate_guitar.py`)
1. **Stage 1 — Tuning-Adaptive HPF & Right-Edge Attack Gate**: `58.0 Hz` Standard / `48.0 Hz` Drop-D & alt tunings (`mic.js` + detector); dual `rawRMS` & Blackman-Harris `winRMS` gate (`windowEdgeRatioGate = 0.70`, `baseRmsGate = 0.0062`).
2. **Stage 2 — `8192`-pt Blackman-Harris FFT (`4096/1024`) & Noise Subtraction**: `400 × 25 Hz` room floor subtraction (`<= 10.5 kHz`, `12` harmonics, `MIDI 38..79` = `42` templates).
3. **Stage 3 — Metallic Chuck & Wound-String Slide-Squeak Rejection**: Rejects broadband palm-muted chucks (`SFM > 0.46`) and high-frequency finger-slide squeaks (`lowBandRatio < 0.08`, `squeakLowBandRatioMin = 0.08`).
4. **Stage 4 — Weak-$h_1$-Safe Candidate Peak Gate & Sub-Cent Tuner**:
   - Bass `MIDI 38..51`: allows weak/absent $h_1$ via `{h1, h3, h5, h7}` odd-harmonic prominence + Major-Triad sub-octave trap guard.
   - Mid/Treble `MIDI >= 52`: requires direct `h1` peak + asymmetric `[-30¢, +40¢]` tension-bend tolerance.
5. **Stage 5 — Multi-Octave-Preserving 6-String KL-NMF (24 iters)**: `maxVoices = 6`, adjacent-semitone skirt guard, dual-ratio octave residual (`rho1 >= 1.58 || rho2 >= 1.78`) preserving genuine guitar octave doubles (`E2+E3+E4`, `B2+B3`, `C3+C4`, `F2+F3+F4`) while pruning phantom harmonics.
6. **Stage 6 — `145 ms` Persistence-Verified Strum-Aggregation & Single-Note Bypass**: Unifies 4/5/6-string down-, up-, and slow-rolled barre strums within `145 ms`; bypasses immediately (`21.3 ms` latency) for single-note melody steps.
7. **Stage 7 — 5-Pair `stringProfiles` Classifier (Frozen Early-Attack EMA) & `identifyGuitarChord()`**: Classifies all 5 canonical unison pairs (`45/50/55/59/64`) using `pRef = max(p1, p2)` and freezes EMA after early attack (`count >= 12` or energy drop) to prevent long steel-sustain drift.

Verified via pure-Python 3.9 stdlib 5-model OOD dreadnought ablation (`python3 scripts/calibrate_guitar.py --synthetic-benchmark`):

| Steel-String Guitar Model (`31` Core Eval Steps — LOOCV + Zero-Shot Chords) | Overall F1 | Exact Steps | Single-Note LOOCV (`17`) | 4/5/6-Str Chords (`10`) | Chord Symbols | Octave Errors | Silence / Squeak / Chuck FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Monophonic YIN | `48.08%` | — | — | — | — | — | `0` |
| 2. Raw FFT Peak Picking | `60.08%` | — | — | — | — | `49` | — |
| 3. Naive Uncalibrated NMF | `53.70%` | — | — | — | — | — | — |
| **4. Proposed 7-Stage Guitar KL-NMF + Strum-Agg (Blind)** | **`98.67%`** | **`29/31`** | **`100.00%` (`17/17`)** | **`98.04%` (`8/10`)** | **`10/10 (100%)`** | **`0`** | **`0 / 0 / 0`** |
| **5. Proposed 7-Stage Guitar KL-NMF + Strum-Agg (Hybrid)** | **`100.00%`** | **`31/31`** | **`100.00%` (`17/17`)** | **`100.00%` (`10/10`)** | **`10/10 (100%)`** | **`0`** | **`0 / 0 / 0`** |

- **Additional Verified Metrics**: Tuner MAE **`1.07¢`**, single-note latency **`21.3 ms`**, `0` muted-bass FP, missing-$h_1$ stress (`E2 h1=0%`, `A2 weak`, `Drop-D D2 h1=0%`) **`3/3 PASS`**, all 5 string-position pairs **`10/10` Frame-1 & `10/10` Steady-State** (`conf 0.990–1.000`). Headless JS `GuitarPolyphonicDetector` matches (`0` FP, Blind chord F1 `97.1%` / 10/10 chord symbols, Hybrid `100.0%` 10/10 exact, `10/10` string positions).

### 6.1 Dedicated Precision Guitar Tuner DSP (`js/guitar/tuner_dsp.js` — `GuitarTunerEngine`)
Runs a zero-allocation monophonic tracker (`mic.setTunerMode(true)` sets live HPF to **`48 Hz`** when `instrument === "guitar"`, keeping **`95 Hz`** for Ukulele) across **`55–1200 Hz` (`A1..D6`)** covering **6 presets** (*Standard EADGBE*, *Drop D*, *Half-Step Down Eb*, *DADGAD*, *Open G*, *Open D*) + **Chromatic** + **`A4 (430–450 Hz)`**:
- `48–3200 Hz` 2nd-order Butterworth bandpass + `8192`-pt Wiener–Khinchin NSDF/CMNDF (`Float32Array(2048)` lag buffers safe up to `96 kHz`) + `{h1,h3,h5,h7}` odd-harmonic prominence sub-octave verifier + `550 ms` `±5¢` hold-to-lock.
- **Verified Accuracy**: `0% h1` `E2 (82.41 Hz)` MAE **`0.201¢`** (`0` oct err); `0% h1` Drop-D `D2 (73.42 Hz)` MAE **`0.168¢`** @ `48 kHz` and **`0.344¢`** @ `96 kHz` (`0` oct err); `E4` MAE **`0.090¢`**; `-85¢ G3` = `-85.0¢`; Chromatic `A4=432 Hz` = `0.0¢`; `6/6` string hold-to-lock; `0` silence FP.

### 6.2 36-Step (Quick 16 Essential) Acoustic Guitar Calibration Protocol (`js/trainer/guitar_curriculum.js` → `audio_dataset/guitar/`)
- **Categories (`36` steps)**: Step `1` Room Silence; Steps `2–7` All 6 Open Strings (`E2..E4`, `2.5–2.8 s` sustain); Steps `8–18` Fretboard & Inharmonicity Anchors (`F2`..`E5` fret 12, capturing wound→plain boundary & high-fret $B$); Steps `19–21` Dynamics & Negative Gate (soft `E3`, hard `G3`, palm-muted chucks + wound-string slide squeak `noise_negative`); Steps `22–31` 10 Essential 4/5/6-String Open & Barre Chords (`Em, E, Am, A, C, G, D, Dm [up], F [rolled barre], B7`); Steps `32–36` All 5 Same-Pitch Adjacent-String Pairs (`E2·f5`, `A2·f5`, `D3·f5`, `G3·f4`, `B3·f5`).
- **Quick 16 Essential**: Covers Silence, all 6 Open Strings, 4 Fretboard Anchors, Step 21 Negative Gate, `Em`/`C`/`D` chords, and `E2·f5` pair — ready for immediate user recording and live `POST /api/dataset/guitar/recalibrate` on both Browser (`calibrate_guitar.py --real-wavs`) and Android (`AcousticCalibrator.calibrateGuitar`).

---

## PART D — Hindustani Classical Vocal Acoustics & 6-Stage Pitch DSP (`js/audio/vocal_detector.js`)

*(Full vocal acoustics study, 22-Shruti tables, and mathematical derivations in `/Users/ojus/official/piano-app/docs/VOCAL_ACOUSTIC_RESEARCH.md`.)*

### 7. Acoustic Physics of Hindustani Singing (Male & Female Voices)
1. **Movable Tonic (`Sa`) & Voice Operating Ranges**:
   - **Male (`voiceType: "male"`)**: Default `Sa = C#3` (Kali 1, MIDI `49`, `138.59 Hz`), operational compass `G2–G4` (`98–392 Hz`), detector search `72–580 Hz` (`MIDI 38..74`), Web Audio HPF `65 Hz`, in-detector bandpass `68–2400 Hz`.
   - **Female (`voiceType: "female"`)**: Default `Sa = G#3` (Kali 4, MIDI `56`, `207.65 Hz`), operational compass `D3–G5` (`147–784 Hz`), detector search `128–1080 Hz` (`MIDI 48..84`), Web Audio HPF `118 Hz`, in-detector bandpass `120–3800 Hz`.
   - **Auto / Wide (`voiceType: "auto"`)**: `72–1080 Hz` (`MIDI 38..84`), HPF `65 Hz`, bandpass `68–3800 Hz`.
2. **Dual Formant Octave-Error Traps**:
   - **Trap 1 (Weak-$h_1$ Formant Octave-Up, `f0 → 2 f0`)**: On low chest `/a/, /i/, /u/` (e.g., Male `G2 = 98 Hz`), $F_1$ amplifies $h_2/h_4$ by `+10..16 dB` over $h_1$.
   - **Trap 2 (Soprano Pure Head-Voice Sub-Octave, `f0 → f0/2`)**: On high Female `/u/` (e.g., `F5 = 698.5 Hz`, $h_2 < -18\text{ dB}$), both $\tau$ and $2\tau$ yield near-zero CMNDF.
3. **5-Limit Just Intonation (`default: "just"`) vs `12-TET` & 22 Shrutis**:
   - Canonical JI ratios relative to `Sa`: `1/1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8` + `SHRUTI_22` telemetry.

### 8. Production 6-Stage Real-Time `VocalPitchDetector` Pipeline (`< 0.9 ms` / hop) & Verified Benchmarks
1. Voice-adaptive 2nd-order Butterworth bandpass (`68–2400 Hz` Male / `120–3800 Hz` Female) on trailing `2048`-sample sub-frame + dual RMS gate (`baseRmsGate = 0.0060`, calibrated floor `>= 0.0055`).
2. Voiced/Unvoiced consonant & breath pre-gate (`ZCR`, `SFM`, `LHR`, `SC`).
3. `4096`-pt Wiener–Khinchin dual MPM NSDF + unbiased pYIN `Beta(2, 18)` CMNDF + Boersma (1993) window-compensated drone-subtracted ACF.
4. `8192`-pt Blackman-Harris Formant-Invariant Log-Harmonic Summation (`LHS`) & narrowband `±22¢` Tanpura comb immunity solving both Trap 1 & Trap 2.
5. Sparse Causal Online HMM (`0`-frame lookahead, `voicingProb >= 0.58 && clarity >= 0.52`).
6. 12-Frame Vibrato/Andolan Center-Pitch Estimator, ornament classifier (`steady|vibrato|andolan|meend|gamak`), 12-Swara JI/12-TET + 22-Shruti mapper, and `±55¢` hysteresis onset emitter.

Verified via `python3 scripts/calibrate_vocal.py --synthetic-benchmark`:

| Vocal Pitch Model (`calibrate_vocal.py --synthetic-benchmark`) | `RPA@50¢` | `RPA@25¢` | `OER` | `VFA` | Vibrato MAE | Silence FP | Tanpura Idle FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Raw Time-Domain YIN | `93.93%` | `93.93%` | `6.07%` | `3.92%` | `21.0¢` | `0` | `4` |
| 2. Standard MPM / NSDF | `94.22%` | `94.22%` | `5.78%` | `1.96%` | `21.0¢` | `0` | `2` |
| 3. NSDF + CMNDF + LHS (No HMM / Drone Sub) | `100.00%` | `100.00%` | `0.00%` | `3.92%` | `21.0¢` | `0` | `4` |
| **4. Proposed 6-Stage `VocalPitchDetector` (Blind & Hybrid)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |

- **18-Step (Quick 8 Essential) Vocal Protocol (`js/trainer/vocal_curriculum.js`)**: $M = 0.50 R + 0.30 L + 0.20 (H - 12) \le 52.5 \implies \text{"male"}$, $\text{rawSa} = 0.45 (L + 5) + 0.35 R + 0.20 (H - 14)$ (clamped Male `[47..53]` / Female `[53..61]`).

---

## PART E — Audio & Bluetooth Loopback Latency Calibration (`js/audio/latency_calibrator.js`, `piano_worklet.js`, `mic.js`)

1. **Shared Hardware Clock (`mic.getAudioContext()` + `AudioWorkletGlobalScope.currentFrame`)**:
   - `PianoCaptureWorkletProcessor` supports `setCalibrationMode({ enabled: true/false })`, emitting raw `128`-sample `calChunk` payloads stamped with `currentFrame` while pausing `4096`-window detection (zero extra work when disabled).
   - `AcousticLoopbackCalibrator` schedules a `400 ms` `-36 dBFS` Bluetooth A2DP wake-up carrier + `7` Hann-tapered `25 ms` `900–4500 Hz` log-sweep chirps spaced `520 ms` apart strictly on `mic.getAudioContext()` (zero cross-context clock drift).
2. **Matched-Filter Cross-Correlation & Hardware Split**:
   - Pure-JS Float64 Radix-2 FFT analytic/Hilbert-envelope normalized cross-correlation (`correlatePulseLagMs`) + parabolic sub-sample interpolation + out-of-band noise-floor SNR (`searchMinMs: 0`, `searchMaxMs: 460`) achieves **`<= 0.04 ms` error** across `0 / 45 / 185 / 310 ms` + heavy noise/phase shifts and **`0` FP** on silence/white noise.
   - `analyzeLoopbackResults` filters low-SNR pulses and rejects MAD outliers to compute median `roundTripHwMs`, `jitterMs`, and `confidence` (`high | medium | low`).
   - `computeLatencySplit(roundTripHwMs, opts)` derives `audioVisualOffsetMs = roundTripHwMs - estimatedInputPlusDisplayMs` (`38 ms` desktop / `60 ms` Android WebView baseline, clamped `0..450 ms`), `micRoundTripMs` (`0..600 ms`), and `dspLatencyMs` (`42 ms`).
3. **Bluetooth HFP/SCO Guard, Strum `onsetDelayMs` & 8-Beat Tap Fallback**:
   - `PianoMicrophone` prefers Built-In non-Bluetooth microphones on `auto`, exposes `listInputDevices()`/`setInputDeviceId()`, flags `<= 16 kHz` HFP/SCO collapse (`isLikelyBluetoothSco`), and forwards Ukulele/Guitar strum-buffer `onsetDelayMs` (`0..160 ms`) into `GameEngine` so chord strums are never late-biased.
   - `TapBeatCalibrator` discards 2 warm-up taps and computes median visual offset + jitter across beats 3–8 (`66 BPM`, covering `0..450 ms` without beat wraparound).

---

## PART F — Mandatory Browser ↔ Android Calibration & DSP Parity

- **Single-Source Runtime DSP**: Both Browser and Android WebView run the exact same `js/audio/polyphonic_detector.js`, `js/audio/ukulele_detector.js`, `js/audio/guitar_detector.js`, `js/audio/vocal_detector.js`, `js/ukulele/tuner_dsp.js`, `js/guitar/tuner_dsp.js`, `js/audio/piano_worklet.js`, `js/audio/mic.js`, `js/audio/latency_calibrator.js`, `js/audio/latency_modal.js`, and bundled `js/audio/{calibrated,ukulele,guitar,vocal}_profile.js` (packaged via `android/app/build.gradle.kts` `syncWebAssets`), paired with Android's native `AudioRouteMonitor.kt` (API 33+ `getAudioDevicesForAttributes`, call-safe `MODE_NORMAL` A2DP guard + `AudioDeviceCallback`).
- **Dual-Implementation Calibration Lockstep**: Whenever calibration math, FFT/window/hop sizes (`4096/2048/8192/4096/1024`), Piano (`10` harmonics), Ukulele (`8` harmonics, `strumWindowMs=122`, `pluckFlatnessGate=0.44`, `windowEdgeRatioGate=0.70`, 3-pair `stringProfiles`), **Acoustic Guitar (`calibrateGuitar`, `MIDI 38..79`, `12` harmonics, `hpfHzStandard=58.0`, `hpfHzDropD=48.0`, `maxFreqHz=10500.0`, `strumWindowMs=145`, `pluckFlatnessGate=0.46`, `lowBandRatioGate=0.08`, `squeakLowBandRatioMin=0.08`, `windowEdgeRatioGate=0.70`, `B ∈ [0.00003..0.00066]`, weak-$h_1$-immune `pRef=max(p1,p2)` 5-pair `stringProfiles` `45/50/55/59/64`)**, or Vocal (`calibrateVocal`, `68–3800 Hz`, Wiener–Khinchin NSDF+CMNDF + LHS with full 96 kHz `tauMax = VOCAL_SUB_WIN_SIZE - 4` lag range, `M <= 52.5`, tonic `Sa` formula) are modified in **`scripts/calibrate_{and_benchmark,ukulele,guitar,vocal}.py`** OR in **`android/app/src/main/java/com/ojussinghal/learnmusic/AcousticCalibrator.kt`** (which streams post-processing WAVs on demand and enforces PCM `audioFormat == 1` + unsigned 32-bit chunk bounds in `readWavMono`), you **MUST** port the exact change to the counterpart implementation and update `AcousticCalibratorTest.kt` + `verify_piano_app.sh` Stage 5 before finishing.
