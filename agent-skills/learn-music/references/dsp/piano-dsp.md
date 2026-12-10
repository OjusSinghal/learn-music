> [SKILL.md](../../SKILL.md) / [DSP Playbook](./README.md) / **Piano DSP**

# 61-Key Piano Acoustic Profile & 6-Stage Polyphonic DSP (`js/audio/polyphonic_detector.js`)

*(Deep research & 28-WAV report in repo: `docs/dsp/piano/README.md`, `docs/dsp/piano/calibration-benchmark.md`.)*

## 1. Empirical Acoustic Characteristics (`28` WAVs in `audio_dataset/samples/`)
Measured from the 28 lossless `48,000 Hz` 16-bit mono WAV recordings:
1. **Ambient Room Floor (`step_01_silence.wav`)**: Median frame RMS `0.001007`, 90th-percentile RMS `0.005095`, default `recommendedRmsGate: 0.00841`.
2. **Missing Fundamental in Deep Bass (`C2–C3`, `MIDI 36..48`)**:
   - `C2 (36)`: `[h1..h6] = [0.00, 0.00, 0.32, 0.41, 0.19, 0.81]` (`0%` energy at `65.41 Hz`).
   - `G2 (43)`: `[0.00, 0.36, 0.39, 0.40, 0.15, 0.73]`; `B2 (47)`: `[0.00, 0.83, 0.46, 0.10, 0.28, 0.06]`; `C3 (48)`: `[0.00, 0.91, 0.27, 0.15, 0.14, 0.10]` (plus strong $h_7$ at `915.7 Hz`).
3. **Sample-Layer Boundary (`D4 [62]` → `E4 [64]`)**: `E3 (52)–D4 (62)` carry strong $h_1$ (`0.20–0.73`) and $h_2$ (`0.66–0.89`); `E4 (64)–C7 (96)` carry `90%–100%` of energy in $h_1$.
4. **Tuning & Inharmonicity ($B$)**: Concert `A4 = 440.0 Hz`, $f_h = h f_0 \sqrt{1 + B h^2}$ (`B ≈ 0.00010–0.00060`).

## 2. Piano 6-Stage Polyphonic Pipeline
1. **Off-Main-Thread Capture (`piano_worklet.js`, `mic.js`)**: Raw PCM (no AEC/NS/AGC), `52 Hz` Butterworth HPF (`Q=0.7`), `4096`-sample ring buffer dispatched every `1024` samples (`21.3 ms` @ `48 kHz`) via zero-gain sink; automatic `AnalyserNode` fallback.
2. **8192-Point Blackman-Harris FFT & Noise Subtraction**: `-92 dB` sidelobe window, `5.86 Hz/bin`, `overSub ≈ 1.8` subtraction against calibrated `25 Hz` room noise bands.
3. **Local Peak Extraction & Physical Acoustic Gate**:
   - `MIDI >= 52`: `hasH1Peak == true` AND `completeness >= 0.55`.
   - `MIDI <= 51`: `completeness >= 0.52` AND `>= 2` odd harmonics in `{h1, h3, h5, h7}` (`> 0.030 * maxClean`).
   - **Major Triad Sub-Octave Trap**: Suppresses bass `m <= 51` when `(m+12, m+16, m+19)` are all candidates unless `hasH1` or `hasH7` (or score-expected).
4. **Multiplicative KL-NMF (20 iters)** over sparse L1-normalized calibrated columns (`1.55×` prior for `expectedMidis`).
5. **Overtone Excess & Temporal Stability**: `h2/h3 >= 2.35` (`1.95` expected) on bass octaves, upper-harmonic suppression (`+19,+24,+28,+31,+34,+36`), 2-frame blind confirmation (1-frame expected+attack), `95 ms` cooldown, 3-frame sustain bridge.
6. **Anti-Leakage Benchmark (`scripts/calibrate_and_benchmark.py`)**: Strict LOOCV on single-note anchors (`steps 02–20`) + zero-shot chords (`steps 23–28`): **`94.74%` Overall F1**, **`100.0%` Recall**, **`100.0%` Polyphonic Chord F1 (`6/6` exact)**.

---

[↑ DSP Playbook](./README.md) · [Ukulele DSP →](./ukulele-dsp.md)
