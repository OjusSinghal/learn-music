# DSP & Acoustic Calibration Reference (61-Key Piano, High-G Ukulele & Hindustani Classical Vocal)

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
1. **Stage 1**: Tuning-adaptive HPF (`180/135 Hz`), dual `rawRMS` & Blackman-Harris window-centered `winRMS` right-edge attack transient gate (`winRMS/rawRMS >= 0.70`).
2. **Stage 2**: `8192`-pt Blackman-Harris FFT (`4096/1024`), `1.75×` noise subtraction (`<= 8.5 kHz`).
3. **Stage 3**: Spectral Flatness (`SFM > 0.44`) & HNR pluck-click gate.
4. **Stage 4**: Asymmetric `[-30¢, +40¢]` peak gate + parabolic sub-cent `G-C-E-A` chromatic tuner.
5. **Stage 5**: Nylon KL-NMF (22 iters), unison-resilient scaling (`min(maxAct, secondAct * 1.45)`), symmetric adjacent-semitone skirt guard, two-ratio (`h2/h1` + `h4/h1`) octave verifier, and 4-string voice cap.
6. **Stage 6**: 2-frame `h1`-jump decaying-ring/overtone onset guard + persistence-verified `122 ms` Strum-Aggregation Window (with `0 ms` single-note melody bypass at `28.9 ms` latency).
7. **Stage 7**: Empirically calibrated `stringProfiles` same-pitch classifier (`MIDI 67/69/64`, Steps 29–31: `E·f3` vs `G·O`, `G·f2` vs `A·O`, `C·f4` vs `E·O`) achieving **`6/6` (`100%`, `conf >= 0.994`) Frame-1 calibration separation** and **`17/17` (`100%`) live open-string accuracy** + `identifyUkuleleChord()`.
- **Real-WAV Benchmark (`31` WAVs in `audio_dataset/ukulele/samples/`)**: Blind LOOCV & Hybrid **`97.96%` F1** across all 28 core steps (`27/28` exact; **`100.00%` / `27/27`** across all strummed steps excluding slow `1.07 s` broken-arpeggio `step 27`), `0` OctErr, Silence FP `0`.
- **OOD Synthetic 5-Model Ablation**: Tuned v2.0.0 Blind LOOCV & Hybrid **`100.00%` F1 (`28/28` exact, `8/8` unified chords, `0.94¢` tuner MAE, `0` OctErr)**.

### 4.1 Dedicated Precision Ukulele Tuner DSP (`js/ukulele/tuner_dsp.js` — `UkuleleTunerEngine`)
Because polyphonic gameplay gates to `180 Hz` and `[C4..C6]`, the interactive Ukulele Tuner runs a dedicated zero-allocation monophonic tracker (`mic.setTunerMode(true)` lowers live HPF to `95 Hz`) across **`98–1150 Hz` (`G2..D6`)** covering **5 presets** (*Standard High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + **Chromatic** + **`A4 (430–450 Hz)`**:
1. DC removal + 2nd-order Butterworth bandpass (`90–2600 Hz`, 64-sample reflected warm-up) + hysteresis RMS gate (`0.62×` sustain hold).
2. `8192`-pt zero-padded Wiener–Khinchin exact linear autocorrelation → McLeod Pitch Method (`NSDF`) + YIN `CMNDF` key-maxima (`clarity >= 0.78` onset / `0.72` sustain).
3. `8192`-pt Blackman-Harris spectral odd-harmonic prominence verifier (`prominence >= 4.0×` local floor outside ±3-bin mainlobe) solving weak-$h_1$ Low-G `G3` / Baritone `D3` octave-up traps while eliminating 100% of quiet decay-tail sub-octave drops + parabolic sub-sample refinement (`< 0.3¢` error).
4. Median-3 + adaptive log-frequency EMA smoother, hysteresis Auto string snap / Manual lock, and `550 ms` `±5¢` hold-to-lock confirmation.
- **Verified Accuracy**: **`100.0%` (`224/224` frames)** across the user's real recorded open-string WAVs (`G4`, `C4`, `E4`, `A4`, soft `C4`), **`0`** silence FP, and **`0.00–0.29¢`** error on severely detuned (`-100¢` flat `C4`, `+35¢` sharp `A4`) & weak-$h_1$ Low-G/Baritone synthetic benchmarks.

---

## PART C — Hindustani Classical Vocal Acoustics & 6-Stage Pitch DSP (`js/audio/vocal_detector.js`)

*(Full vocal acoustics study, 22-Shruti tables, and mathematical derivations in `/Users/ojus/official/piano-app/docs/VOCAL_ACOUSTIC_RESEARCH.md`.)*

### 5. Acoustic Physics of Hindustani Singing (Male & Female Voices)
1. **Movable Tonic (`Sa`) & Voice Operating Ranges**:
   - **Male (`voiceType: "male"`)**: Default `Sa = C#3` (Kali 1, MIDI `49`, `138.59 Hz`), operational compass `G2–G4` (`98–392 Hz`), detector search `72–580 Hz` (`MIDI 38..74`), Web Audio HPF `65 Hz`, in-detector bandpass `68–2400 Hz`.
   - **Female (`voiceType: "female"`)**: Default `Sa = G#3` (Kali 4, MIDI `56`, `207.65 Hz`), operational compass `D3–G5` (`147–784 Hz`), detector search `128–1080 Hz` (`MIDI 48..84`), Web Audio HPF `118 Hz`, in-detector bandpass `120–3800 Hz`.
   - **Auto / Wide (`voiceType: "auto"`)**: `72–1080 Hz` (`MIDI 38..84`), HPF `65 Hz`, bandpass `68–3800 Hz`.
2. **Dual Formant Octave-Error Traps**:
   - **Trap 1 (Weak-$h_1$ Formant Octave-Up, `f0 → 2 f0`)**: On low chest `/a/, /i/, /u/` (e.g., Male `G2 = 98 Hz`), $F_1$ amplifies $h_2/h_4$ by `+10..16 dB` over $h_1$, causing naive YIN & MPM to pick the first dip/peak at $\tau/2$ (`196 Hz`).
   - **Trap 2 (Soprano Pure Head-Voice Sub-Octave, `f0 → f0/2`)**: On high Female `/u/` (e.g., `F5 = 698.5 Hz`, $h_2 < -18\text{ dB}$), both $\tau$ and $2\tau$ yield near-zero CMNDF; naive pickers drop an octave.
3. **5-Limit Just Intonation (`default: "just"`) vs `12-TET` & 22 Shrutis**:
   - Canonical JI ratios relative to `Sa`: `1/1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8` (differing from 12-TET by up to `±17.6¢` on `Ga`, `Dha`, `ni`, `Ni`), plus nearest 22-Shruti telemetry (`SHRUTI_22`).
4. **Consonants, Breaths, Expressive Ornaments & Tanpura Bleed**:
   - Unvoiced sibilants (`/s/`), voiceless plosives (`/p/`), and breaths must be rejected (`0` wrong-note spam), while soft nasal hums (`/m/, /n/, Om`) are preserved.
   - Expressive *vibrato/kampan* (`4.5–7.0 Hz`, `±20–55¢`), *andolan* (`1.5–4.0 Hz`), *meend* glides, and *gamak* are tracked on the trailing **`2048`-sample (`42.67 ms`)** sub-frame (`21.3 ms` lower lag than `4096`).

### 6. Production 6-Stage Real-Time `VocalPitchDetector` Pipeline (`< 0.9 ms` / hop, zero per-frame allocations)
1. **Stage 1 — Voice-Adaptive 2nd-Order Butterworth Bandpass & Dual RMS Gate**:
   - Applies HPF (`68 Hz` Male/Auto, `120 Hz` Female) + LPF (`2400 Hz` Male, `3800 Hz` Female/Auto) with 128-sample pre-roll to the trailing `2048`-sample sub-frame while preserving raw `4096` samples for consonant/FFT analysis. Dual `rawRms` / `bpRms` gate scales smoothly with sensitivity (`baseRmsGate = 0.0060`, calibrated floor `>= 0.0055`).
2. **Stage 2 — Voiced / Unvoiced Consonant & Breath Pre-Gate**:
   - Rejects sibilants (`ZCR > 0.24 && LHR_dB < 2.0`), broadband breaths (`SFM > 0.42 && LHR_dB < 4.5`), and plosive clicks (`SC > 3400 Hz && bpRms < 0.45 * rawRms`) while preserving low-ZCR high-LHR nasal hums.
3. **Stage 3 — `4096`-pt Wiener–Khinchin Dual MPM NSDF + Unbiased pYIN `Beta(2, 18)` CMNDF + Boersma Drone-Subtracted ACF**:
   - Single `4096`-pt FFT/IFFT produces exact linear autocorrelation $r(\tau)$ + $\mathcal{O}(\tau_{\max})$ energy recursion $m(\tau)$ → simultaneous NSDF $n(\tau)$ and unbiased CMNDF $d'(\tau)$, parabolic sub-sample refinement (`< 0.5¢`), and top $K \le 6$ candidates (always retaining $\tau_0/2$ and $2\tau_0$).
   - During speaker-mode Tanpura bleed, applies **Boersma (1993) window-autocorrelation lag compensation** (`rwHann[tau]`) to the `1.15×` drone-subtracted `4096`-pt power spectrum, cleanly rejecting idle Tanpura while tracking both `Ga`/`Ma#` and sung `Sa`/`Pa`.
4. **Stage 4 — `8192`-pt Blackman-Harris Formant-Invariant Log-Harmonic Summation (`LHS`) & Tanpura Comb Immunity**:
   - Subtracts `1.65×` `400 × 25 Hz` room noise floor + narrowband `±22¢` Tanpura comb floor (`+4.5 dB` vocal presence excess on drone pitches).
   - Evaluates compressed $\text{LHS}(f)$ ($\gamma = 25.0$, $H = 8$, $\lambda_h = h^{-0.55}$) with explicit odd-harmonic ($h_1, h_3, h_5, h_7$) disambiguation solving **both** Trap 1 (`N_odd >= 2` promotes true sub-octave) and Trap 2 (`N_odd == 0` penalizes false sub-octave `-2.50`).
5. **Stage 5 — Sparse Causal Online HMM Pitch Tracker (`0`-Frame Lookahead, `<= 49` ops/frame)**:
   - Continuous transition kernel allows fast *meend*/*gamak* (`±2.2 st`/hop), guards single-frame octave glitches (`-3.60` unless expected or persistent `2` frames = `42.7 ms`), and outputs normalized `voicingProb` (`isVoiced` requires `voicingProb >= 0.58 && clarity >= 0.52`).
6. **Stage 6 — 12-Frame Vibrato/Andolan Center-Pitch Estimator, Swara/22-Shruti Mapper & Hysteresis Onset Emitter**:
   - Classifies `"steady" | "vibrato" | "andolan" | "meend" | "gamak"`; uses `median3` during glides/onsets (`21 ms` lag) and middle-60% `trimmedLogMean` over 1 oscillation cycle during vibrato/andolan; maps to `Sa`-relative 12-Swara (`just` or `12tet`) + 22-Shruti + `±55¢` hysteresis onset emitter.

### 7. Verified 5-Model Synthetic Ablation (`python3 scripts/calibrate_vocal.py --synthetic-benchmark`)
Pure Python 3.9 stdlib 3-formant Source–Filter Male + Female benchmark across silence, vowels, Trap 1 weak-$h_1$, Trap 2 soprano `/u/`, octave leaps, `±30¢ @ 5.5 Hz` vibrato, *meend*, consonants/breaths, and speaker-mode Tanpura bleed:

| Vocal Pitch Model (`calibrate_vocal.py --synthetic-benchmark`) | `RPA@50¢` | `RPA@25¢` | `OER` | `VFA` | Vibrato MAE | Silence FP | Tanpura Idle FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Raw Time-Domain YIN | `93.93%` | `93.93%` | `6.07%` | `3.92%` | `21.0¢` | `0` | `4` |
| 2. Standard MPM / NSDF | `94.22%` | `94.22%` | `5.78%` | `1.96%` | `21.0¢` | `0` | `2` |
| 3. NSDF + CMNDF + LHS (No HMM / Drone Sub) | `100.00%` | `100.00%` | `0.00%` | `3.92%` | `21.0¢` | `0` | `4` |
| **4. Proposed 6-Stage `VocalPitchDetector` (Blind)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |
| **5. Proposed 6-Stage `VocalPitchDetector` (Hybrid)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |

- **Auto-Tonic Recommendation Verification**: Male `G2..F4 → male · Kali 1 (C#3, 138.59 Hz)` · Female `D3..D5 → female · Kali 4 (G#3, 207.65 Hz)`.
- **Headless JS `VocalPitchDetector` Verification (`verify_piano_app.sh` Stage 3)**: Male weak-$h_1$ `G2 (98 Hz)` = `0.00¢` err (`0` OER), Female pure head-voice `F5 (698.5 Hz)` = `0.11¢` err (`0` OER), Vibrato `Pa` center = `3.44¢` err, Sibilant = `0` FP, Idle Tanpura = `0` FP + sung `Ga` over Tanpura = `100%` tracked.

### 8. 18-Step (Quick 8 Essential) Vocal Voice & Tonic Calibration Protocol (`js/trainer/vocal_curriculum.js` → `audio_dataset/vocal/samples/`)
- **Quick 8 Essential (`< 45 s`)**: Step 1 Room Silence (`3.0s`), Steps 2–4 Pitch-Agnostic Voice Range Discovery (Rest $R$, Mandra Low $L$, Taar High $H$), plus Steps 5 (`Sa`), 7 (`Ga`), 9 (`Pa`), and 12 (`Taar Sa'`).
- **Full 18 Steps**: Adds remaining Shuddha swaras (`Re, Ma, Dha, Ni`), Vikrit/Mandra anchors (`komal ga`, `tivra Ma#`, `Mandra Pa`), soft-to-strong dynamics (`Step 16`), vibrato/andolan profiling (`Step 17`), and `Sa → Pa` *meend* + quiet breath rejection (`Step 18`). Steps 5–18 transpose dynamically via `getVocalTrainingSteps(saMidi, voiceType, tuningSystem)`.
- **Automatic Voice Classification & Tonic `Sa` Formula** (identical in `scripts/calibrate_vocal.py` and Android `AcousticCalibrator.kt`):
  - $M = 0.50 R + 0.30 L + 0.20 (H - 12)$; $M \le 52.5 \implies \text{"male"}$, else `"female"`.
  - $\text{rawSa} = 0.45 (L + 5) + 0.35 R + 0.20 (H - 14)$, clamped Male `[47..53]` / Female `[53..61]`.

---

## PART D — Mandatory Browser ↔ Android Calibration & DSP Parity

- **Single-Source Runtime DSP**: Both Browser and Android WebView run the exact same `js/audio/polyphonic_detector.js`, `js/audio/ukulele_detector.js`, `js/audio/vocal_detector.js`, `js/audio/piano_worklet.js`, `js/audio/mic.js`, and bundled `js/audio/{calibrated,ukulele,vocal}_profile.js` (packaged via `android/app/build.gradle.kts` `syncWebAssets`).
- **Dual-Implementation Calibration Lockstep**: Whenever calibration math, FFT/window/hop sizes (`4096/2048/8192/4096/1024`), Piano (`10` harmonics), Ukulele (`8` harmonics, `strumWindowMs=122`, `pluckFlatnessGate=0.44`, `windowEdgeRatioGate=0.70`, `stringProfiles` Steps 29–31), or Vocal (`calibrateVocal`, `68–3800 Hz` bandpass, `400 × 25 Hz` silence floor `0.0055`, Wiener–Khinchin NSDF+CMNDF + LHS, `M <= 52.5` Male/Female split, `0.45*(L+5)+0.35*R+0.20*(H-14)` tonic formula, `voiceProfile`/`swaraOffsetsCents`) are modified in **`scripts/calibrate_{and_benchmark,ukulele,vocal}.py`** OR in **`android/app/src/main/java/com/ojussinghal/learnmusic/AcousticCalibrator.kt`**, you **MUST** port the exact change to the counterpart implementation and update `AcousticCalibratorTest.kt` + `verify_piano_app.sh` Stage 5 before finishing.
