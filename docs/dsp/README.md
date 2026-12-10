> [Docs Hub](../README.md) / **Acoustic DSP & Calibration**

# Calibrated Acoustic Audio DSP, Data Trainers & Benchmarks Hub

Real-time zero-allocation acoustic detection across all 4 instruments, backed by isolated Data Trainers (`28` Piano · `31` Ukulele · `36` Quick-16 Guitar · `18` Quick-8 Vocal), pure-Python 3.9 stdlib offline calibrators (`scripts/calibrate_*.py`), and exact pure-Kotlin Android parity (`AcousticCalibrator.kt`).

## Instrument DSP Deep-Dives

| Instrument | Deep-Dive Hub | Production Pipeline | Verified Headline Metrics |
| :--- | :--- | :--- | :--- |
| **61-Key Piano** | [`docs/dsp/piano/README.md`](./piano/README.md) | 6-stage `8192`-FFT + 61-key KL-NMF + odd-harmonic bass & Major-Triad gate (`js/audio/polyphonic_detector.js`) | `94.74%` LOOCV F1 · `100.0%` Recall · `100.0%` Chord F1 (`6/6`) across `28` real WAVs |
| **High-G Ukulele** | [`docs/dsp/ukulele/README.md`](./ukulele/README.md) | 7-stage `8192`-FFT + Nylon KL-NMF + `122 ms` Strum-Agg + 3-pair `stringProfiles` (`js/audio/ukulele_detector.js`) + 2+2 Tuner (`95 Hz` HPF) | `97.96%` real-WAV F1 (`100%` strummed `27/27`) · `0` OctErr · `6/6` Frame-1 strings · **`99.44%`** Dec 10 (`5/8` at `100%`, `0` false wrongs) & **`97.31%`** Dec 9 replays · `100.0%` OOD |
| **Steel-String Guitar** | [`docs/dsp/guitar/README.md`](./guitar/README.md) | 7-stage `8192`-FFT + 12-harmonic KL-NMF + weak-$h_1$ bass gate + chuck/squeak gates + `145 ms` Strum-Agg + 5-pair `stringProfiles` (`js/audio/guitar_detector.js`) + 3+3 Tuner (`48 Hz` HPF) | `98.67%` Blind / `100.00%` Hybrid OOD F1 (`31/31`) · `0` OctErr · `0` Silence/Chuck/Squeak FP · `10/10` 5-pair strings · `0.201¢` `0% h1` `E2` tuner MAE |
| **Hindustani Vocal** | [`docs/dsp/vocal/README.md`](./vocal/README.md) | 6-stage Butterworth bandpass + ZCR/SFM/LHR gate + `4096`-pt Wiener–Khinchin NSDF+CMNDF + Boersma drone-sub ACF + `8192`-pt LHS + online HMM (`js/audio/vocal_detector.js`) | `100.00%` `RPA@50¢` & `RPA@25¢` · `0.00%` OER/VFA · `0` Silence/Tanpura FP · `6.6¢` Python / `2.5–3.4¢` JS vibrato MAE |

---

## 1. Quantitative Benchmark Summaries

### 1.1 61-Key Piano (`28` Real WAVs in `audio_dataset/samples/`)
| Piano Detection Model (Strict LOOCV + Zero-Shot Chords) | Overall F1 | Recall | Polyphonic Chord F1 (Steps 23–28) | Exact Chords |
| :--- | :---: | :---: | :---: | :---: |
| Baseline Monophonic YIN (`js/audio/pitch.js`) | `71.87%` | `63.89%` | `19.05%` | `0 / 6` (`0.0%`) |
| Uncalibrated Generic KL-NMF ($1/h$) | `84.62%` | `91.67%` | `93.33%` | `5 / 6` (`83.3%`) |
| **Calibrated 61-Key Polyphonic & Score-Informed Engine** | **`94.74%`** | **`100.00%`** | **`100.00%`** | **`6 / 6` (`100.0%`)** |

### 1.2 Nylon-String Ukulele (`31` Real WAVs in `audio_dataset/ukulele/samples/`)
| Ukulele Detection Model (`28` Core Steps — LOOCV + Zero-Shot Strums) | Real WAVs F1 (`28` / `27` strummed) | Real Exact | Synthetic OOD F1 (`28` clips) | Synthetic Exact | Octave Errors |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 1. Single-Frame Monophonic YIN | `59.74%` | `17/28` | `51.95%` | `17/28` | `0 / 0` |
| 2. Raw FFT Peak Picking | `73.68%` | `7/28` | `75.19%` | `6/28` | `32 / 33` |
| 3. Naive Uncalibrated NMF (No Strum Agg) | `54.12%` | `12/28` | `71.79%` | `18/28` | `2 / 0` |
| **4. Tuned v2.0.0 Ukulele KL-NMF + Strum-Agg (Blind & Hybrid)** | **`97.96%` / `100.00%`** | **`27/28` (`27/27`)** | **`100.00%`** | **`28/28`** | **`0 / 0`** |

- **Live Real-Session Replay Robustness (7 General DSP & Evaluator Fixes)**:
  - **Flow Beat-Clustered Priors (`js/engine/evaluator.js`)**: `getExpectedMidisAtTime()` clusters strictly to the single nearest pending enabled-hand beat (`<= 55 ms`), preventing lookahead priors from bleeding across consecutive beats (mirrors Wait Mode across Piano, Ukulele & Guitar).
  - **Ukulele & Guitar Attack / Strum-Buffer / Soft-Voice / Overtone Physics (`ukulele_detector.js`, `guitar_detector.js`, `calibrate_{ukulele,guitar}.py`)**: Non-falling `winRms >= prevWinRms * 0.985` guard on flux-driven `isPluckAttack` & 1-frame fast-track (also improved Guitar unified strums `7/10 → 8/10`); 2-hop trough-aware `isRmsAttack` (`prev2WinRms`) + amplitude-normalized broadband flux burst for gentle up-strums; `recentRmsAttack` (`<= 65 ms`) + monotonic-decay non-attack buffer suppression (`strumPeakWinRms`) + `lastNoteTriggerMs` restoration on pruned notes; sympathetic held non-expected string guard; Stage 4 `h1`-relative harmonic completeness (`minComp = 0.44`) & `expectedChordSoftVoice` floor (`0.042`/`0.048`); relaxed `octH4Rescued` (`0.35×`), single-bin `+24` double-octave rejection, tightened `clearH4Proof`, and `lowRecentlyTriggered` (`<= 450 ms`) non-attack decay suppression; plus case-insensitive `hitQuality` check in `scripts/analyze_session.py`.
  - **Verified Replay Accuracy**: Dec 10 final-part replays (`8` sessions, `1,102` notes) jumped **`97.54% → 99.44%`** (**`5/8` at `100.0%`**, `0` false wrong notes; remaining `7` misses/`8` good/`3` early-late confirmed genuine user mutes/mistakes); Dec 9 cohort (`15` sessions, `916` notes) jumped **`95.3% → 97.31%`** (**`6/15` at `100.0%`**); `31/31` exact calibration WAVs & `100.0%` (`28/28`) OOD synthetic preserved with `0` regressions.

### 1.3 Steel-String Acoustic Guitar (`31` Core Eval Steps — Pure-Python 5-Model OOD Dreadnought Ablation)
| Steel-String Guitar Model | Overall F1 | Exact Steps | Single-Note LOOCV (`17`) | 4/5/6-Str Chords (`10`) | Chord Symbols | Octave Errors | Silence / Chuck / Squeak FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Monophonic YIN | `48.08%` | — | — | — | — | — | `0` |
| 2. Raw FFT Peak Picking | `60.08%` | — | — | — | — | `49` | — |
| 3. Naive Uncalibrated NMF | `53.70%` | — | — | — | — | — | — |
| **4. 7-Stage Guitar KL-NMF + 145 ms Strum-Agg (Blind LOOCV)** | **`98.67%`** | **`29/31`** | **`100.00%` (`17/17`)** | **`98.04%` (`8/10`)** | **`10/10`** | **`0`** | **`0 / 0 / 0`** |
| **5. 7-Stage Guitar KL-NMF + 145 ms Strum-Agg (Hybrid)** | **`100.00%`** | **`31/31`** | **`100.00%` (`17/17`)** | **`100.00%` (`10/10`)** | **`10/10`** | **`0`** | **`0 / 0 / 0`** |

- Tuner MAE **`1.07¢`**, single-note latency **`21.3 ms`**, unified single-event strums **`8/10`** (up from `7/10` with non-falling `winRms >= prevWinRms * 0.985` flux guard), missing-$h_1$ stress (`E2`/`A2`/`Drop-D D2`) **`3/3 PASS`**, all 5 string-position pairs **`10/10` Frame-1 & Steady-State**.

### 1.4 Hindustani Classical Vocal (`calibrate_vocal.py --synthetic-benchmark`)
| Vocal Pitch Model | `RPA@50¢` | `RPA@25¢` | `OER` | `VFA` | Vibrato MAE | Silence FP | Tanpura Idle FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Raw Time-Domain YIN | `93.93%` | `93.93%` | `6.07%` | `3.92%` | `21.0¢` | `0` | `4` |
| 2. Standard MPM / NSDF | `94.22%` | `94.22%` | `5.78%` | `1.96%` | `21.0¢` | `0` | `2` |
| 3. NSDF + CMNDF + LHS (No HMM / Drone Sub) | `100.00%` | `100.00%` | `0.00%` | `3.92%` | `21.0¢` | `0` | `4` |
| **4. Proposed 6-Stage `VocalPitchDetector` (Blind & Hybrid)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |

---

## 2. Isolated Acoustic Data Trainers (`js/trainer/`)

`SoundCollectionTrainer` (`js/trainer/trainer.js`) & `DatasetStorage` (`js/trainer/storage.js`) keep all 4 datasets **100% isolated** (with a calm non-blocking two-click inline `"Confirm Reset?"`):
- **Piano (`28` steps → `audio_dataset/samples/`)**: Mini 61-key preview; recalibrates via `POST /api/dataset/recalibrate`.
- **Ukulele (`31` steps → `audio_dataset/ukulele/samples/`)**: Clickable player's-view 4-string diagram (`G` chin-side top), staggered `playStrum` references, Steps 29–31 Same-Pitch String Positions; recalibrates via `POST /api/dataset/ukulele/recalibrate`.
- **Acoustic Guitar (`36` steps / Quick `16` Essential → `audio_dataset/guitar/samples/`)**: Clickable player's-view 6-string diagram (`renderMiniGuitarDiagram`: Low `E2` top `"▲ Chin / Bass side"` → High `E4` bottom `"▼ Floor / Treble side"`, muted `×`, open `O`, wound vs plain wires, barre span overlay), Silence, 6 Open Strings, Frets 1–12 Anchors, Dynamics + Chuck/Slide-Squeak negative gate, 10 Essential Open & Barre Chords, and all 5 Same-Pitch Pairs; recalibrates via `POST /api/dataset/guitar/recalibrate`.
- **Hindustani Vocal (`18` steps / Quick `8` Essential → `audio_dataset/vocal/samples/`)**: Pitch-agnostic range discovery + auto-detected Male/Female voice & recommended Tonic `Sa`, dynamically transposing Steps 5–18 via `getVocalTrainingSteps`; recalibrates via `POST /api/dataset/vocal/recalibrate`.

---

## 3. Offline Calibration & Session Analysis Commands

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

---

[↑ Docs Hub](../README.md) · [Piano DSP →](./piano/README.md)
