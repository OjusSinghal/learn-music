> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / **Vocal DSP**

# Hindustani Classical Vocal Acoustics, Monophonic Pitch DSP Research & Calibration Protocol

This research document establishes the vocal acoustics foundations, state-of-the-art pure-DSP real-time pitch detection architecture (`js/audio/vocal_detector.js` — `VocalPitchDetector`), comparative algorithm ablation plan (`scripts/calibrate_vocal.py`), 18-step Male & Female Voice/Tonic Calibration Trainer protocol (`js/trainer/vocal_curriculum.js`), Browser ↔ Android `AcousticCalibrator.kt` parity contract, and continuous vocal gameplay scoring tolerances (`js/engine/evaluator.js`) for the **Vocal (Hindustani Classical)** conservatory section of **Learn Music**.

It is engineered from first principles to run **zero-dependency** (vanilla ES modules + pure Python 3.9 stdlib + pure Kotlin) directly on the app's existing **`48,000 Hz` / `4096`-sample window / `1024`-sample hop (`21.33 ms`)** `AudioWorklet` stream (`js/audio/piano_worklet.js` + `js/audio/mic.js`) across **both Male and Female voices**.

---

## Executive Summary

Directly reusing `CalibratedPolyphonicDetector` (61-key Piano) or `UkulelePolyphonicDetector` (4-string Ukulele) for singing degrades intonation tracking because the human voice operates in a fundamentally different physical regime:

1. **Continuous Non-Quantized Pitch Trajectory**: Piano keys and ukulele frets are discrete 12-TET semitone lattices (`MIDI 36..96` / `55..84`). Hindustani Classical singing is monophonic and **continuous in log-frequency**, incorporating **Just Intonation (22-Shruti)** intervals (`±2¢` to `±18¢` off 12-TET), continuous pitch glides (*meend*), slow microtonal oscillations (*andolan*), rapid heavy oscillations (*gamak*), and natural vocal *vibrato/kampan* (`±20–50¢` at `4.5–7.0 Hz`).
2. **Time-Varying Vocal Tract Formants**: Unlike fixed wooden soundboxes, the human vocal tract shifts formants ($F_1, F_2, F_3$) on every syllable (`Sa, Re, Ga, Ma, Pa, Dha, Ni` / vowels `/a, e, i, o, u/`). Fixed per-note NMF harmonic templates cannot generalize across vowels where $h_2$ or $h_3$ routinely exceeds $h_1$ by `+6 to +15 dB` (triggering classic octave-up traps in naive autocorrelation, YIN, and MPM).
3. **Unvoiced Consonants, Breaths & Speaker Tanpura Bleed**: Syllabic onsets (`/s/, /p/, /dh/, /r/`) and inhalations inject broadband unvoiced noise, while speaker-mode Tanpura accompaniment injects stationary rich *jawari* harmonics at `Sa` and `Pa`/`Ma` that cause naive pitch trackers to emit phantom tonic detections during pauses or snap away from non-drone swaras.

**Selected Production Pipeline (`VocalPitchDetector`)**: A **6-stage zero-dependency real-time monophonic pitch tracker** combining:
1. Voice-adaptive bandpass pre-filtering (`Male 68–2400 Hz`, `Female 120–3800 Hz`, `Auto 68–3800 Hz`) + wideband/bandpassed dual RMS gate;
2. Voiced/Unvoiced consonant & breath pre-gate (ZCR, Spectral Flatness, Low-to-High Energy Ratio, Spectral Centroid);
3. Fast $\mathcal{O}(N \log N)$ **Wiener–Khinchin Hybrid NSDF (MPM) + Unbiased CMNDF (pYIN)** multi-candidate generator on the trailing `2048`-sample (`42.67 ms`) sub-frame (`Beta(2, 18)` probabilities + parabolic sub-sample refinement `< 0.5¢`, plus Boersma-compensated spectral-subtracted ACF during speaker-mode Tanpura bleed);
4. **Formant-Invariant Log-Harmonic-Comb (LHS) Octave-Error Verifier** & stationary **Tanpura Drone Comb Suppression** on the `8192`-pt Blackman-Harris FFT (`5.86 Hz/bin`);
5. **Sparse Causal Online HMM Pitch Tracker** (`0`-frame lookahead) preventing octave flips while smoothly tracking continuous *meend* glides and honoring mild score-informed priors;
6. **Vibrato/Andolan Center-Pitch Estimator**, ornament classifier, `Sa`-relative Swara/Saptak/22-Shruti mapper (`Just` default or `12-TET`), and continuous-to-onset hysteresis state machine.

Total compute budget: **`< 0.9 ms` per `21.33 ms` hop** in browser JS / Android WebView (`< 4.5%` single-core CPU), zero per-frame heap allocations, `< 1.0¢` steady-state MAE.

---

## Section Map

- **[Vocal Acoustic Physics, 22 Shrutis & Algorithm Comparison](./vocal-physics-and-shruti.md)** — Male/Female `Sa` scales, formant octave traps, consonant/breath rejection, ornaments, 5-limit JI/22-Shruti tables, and state-of-the-art comparison.
- **[Production 6-Stage `VocalPitchDetector` Pipeline](./pipeline-6-stage.md)** — Bandpass, consonant pre-gate, Wiener–Khinchin NSDF+CMNDF, LHS + Tanpura immunity, sparse online HMM, and vibrato/swara mapper.
- **[Quantitative Benchmark & Synthetic Ablation Plan](./benchmark-and-ablation.md)** — Pure-Python source–filter synthesizer, 10-slice Male+Female benchmark, and ablation targets.
- **[JS API, `CALIBRATED_VOCAL_PROFILE` & 18-Step Calibration Protocol](./api-profile-and-protocol.md)** — Detector JS contract, profile schema, 18-step trainer, and Python ↔ Kotlin parity spec.
- **[Continuous Vocal Evaluator Tolerances & Checklist](./evaluator-and-checklist.md)** — Tiered cents tolerances, Flow hold-coverage vs. rapid taans, Wait pitch-lock, and implementation checklist.

---

[↑ Section Hub](../README.md) · [Vocal Physics & 22 Shrutis →](./vocal-physics-and-shruti.md)
