> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Guitar DSP](./README.md)

# Acoustic Guitar DSP — `CALIBRATED_GUITAR_PROFILE` & Calibration Math

## 3. `CALIBRATED_GUITAR_PROFILE` Schema (`js/audio/guitar_profile.js`) & Python/Kotlin Calibration Math

### 3.1 Canonical JSON / ES Module Schema (`js/audio/guitar_profile.js` & `audio_dataset/guitar/calibrated_profile.json`)

```json
{
  "version": "1.0.0-guitar-default",
  "calibrated": false,
  "generatedAt": "2026-12-02T00:00:00Z",
  "instrument": {
    "type": "guitar",
    "stringMaterial": "steel-phosphor-bronze",
    "defaultTuning": "standard",
    "minMidi": 38,
    "maxMidi": 79,
    "playableMinMidi": 40,
    "playableMaxMidi": 76,
    "numPitches": 42,
    "numStrings": 6,
    "maxFret": 12,
    "concertA4Hz": 440.0,
    "tunings": {
      "standard":       { "label": "Standard (E2-A2-D3-G3-B3-E4)",       "stringsTabOrder": [64,59,55,50,45,40], "stringsChordOrder": [40,45,50,55,59,64], "minMidi": 40, "maxMidi": 79, "hpfHz": 58.0 },
      "drop-d":         { "label": "Drop D (D2-A2-D3-G3-B3-E4)",         "stringsTabOrder": [64,59,55,50,45,38], "stringsChordOrder": [38,45,50,55,59,64], "minMidi": 38, "maxMidi": 79, "hpfHz": 48.0 },
      "half-step-down": { "label": "Half-Step Down (Eb2-Ab2-Db3-Gb3-Bb3-Eb4)", "stringsTabOrder": [63,58,54,49,44,39], "stringsChordOrder": [39,44,49,54,58,63], "minMidi": 39, "maxMidi": 78, "hpfHz": 48.0 },
      "dadgad":         { "label": "DADGAD (D2-A2-D3-G3-A3-D4)",         "stringsTabOrder": [62,57,55,50,45,38], "stringsChordOrder": [38,45,50,55,57,62], "minMidi": 38, "maxMidi": 77, "hpfHz": 48.0 },
      "open-g":         { "label": "Open G (D2-G2-D3-G3-B3-D4)",         "stringsTabOrder": [62,59,55,50,43,38], "stringsChordOrder": [38,43,50,55,59,62], "minMidi": 38, "maxMidi": 77, "hpfHz": 48.0 },
      "open-d":         { "label": "Open D (D2-A2-D3-F#3-A3-D4)",        "stringsTabOrder": [62,57,54,50,45,38], "stringsChordOrder": [38,45,50,54,57,62], "minMidi": 38, "maxMidi": 77, "hpfHz": 48.0 }
    }
  },
  "dsp": {
    "windowSize": 4096,
    "fftSize": 8192,
    "hopSize": 1024,
    "numHarmonics": 12,
    "calibrationSampleRate": 48000,
    "hpfHzStandard": 58.0,
    "hpfHzDropD": 48.0,
    "maxFreqHz": 10500.0,
    "strumWindowMs": 145,
    "pluckFlatnessGate": 0.46,
    "squeakLowBandRatioMin": 0.08,
    "windowEdgeRatioGate": 0.70,
    "maxVoices": 6
  },
  "acoustics": {
    "helmholtzHz": 102.0,
    "helmholtzQ": 5.5,
    "topPlateHz": 192.0,
    "topPlateQ": 4.8,
    "crossDipoleHz": 415.0,
    "pluckBendCentsMax": 16.0
  },
  "silenceProfile": {
    "medianRms": 0.0014,
    "p90Rms": 0.0032,
    "p98Rms": 0.0056,
    "recommendedRmsGate": 0.0062,
    "bandHz": 25.0,
    "noiseBands": [ "...400 values (0..10000 Hz @ 25 Hz/band)..." ]
  },
  "dynamics": {
    "softPluckPeakRms": 0.032,
    "hardStrumPeakRms": 0.240
  },
  "noiseRejection": {
    "chuckFlatnessMeasured": 0.56,
    "squeakLowBandRatioMeasured": 0.035,
    "negativeStepFalsePositives": 0
  },
  "anchors": {
    "40": { "midi": 40, "note": "E2", "peakRms": 0.085, "inharmonicityB": 0.000045, "centsOffset": 0.0, "weights": [ "...12 L2-normalized weights..." ] }
  },
  "templates": {
    "38": [ "...12 L2-normalized harmonic weights for every MIDI 38..79..." ]
  },
  "inharmonicity": {
    "38": 0.000042
  },
  "stringProfiles": {
    "45": {
      "midi": 45, "note": "A2", "calibrated": false,
      "positions": [
        { "string": 4, "fret": 0, "label": "A2·O",  "r2": 0.92, "r3": 0.68, "r4": 0.44, "r5": 0.26, "logR2": -0.067, "logR3": -0.364, "logR4": -0.787, "logR5": -1.291, "h3ToH2Log": -0.297, "h4ToH2Log": -0.720, "h5ToH3Log": -0.927, "inharmonicityB": 0.000050, "source": "physics_default" },
        { "string": 5, "fret": 5, "label": "E2·f5", "r2": 0.96, "r3": 0.52, "r4": 0.22, "r5": 0.09, "logR2": -0.025, "logR3": -0.625, "logR4": -1.448, "logR5": -2.254, "h3ToH2Log": -0.600, "h4ToH2Log": -1.423, "h5ToH3Log": -1.629, "inharmonicityB": 0.000125, "source": "physics_default" }
      ]
    },
    "50": { "midi": 50, "note": "D3", "calibrated": false, "positions": [ "...D3·O (string 3, fret 0) vs A2·f5 (string 4, fret 5)..." ] },
    "55": { "midi": 55, "note": "G3", "calibrated": false, "positions": [ "...G3·O (string 2, fret 0) vs D3·f5 (string 3, fret 5)..." ] },
    "59": { "midi": 59, "note": "B3", "calibrated": false, "positions": [ "...B3·O (string 1, fret 0) vs G3·f4 (string 2, fret 4)..." ] },
    "64": { "midi": 64, "note": "E4", "calibrated": false, "positions": [ "...E4·O (string 0, fret 0) vs B3·f5 (string 1, fret 5)..." ] }
  },
  "benchmarkSummary": {
    "mode": "synthetic_default",
    "anchorsCalibrated": 0,
    "wavSamplesUsed": 0
  }
}
```

### 3.2 Default Coupled Dreadnought Steel-String Physics Model (Out-of-the-Box `calibrated: false`)

Both `scripts/calibrate_guitar.py` (default profile generator & synthetic OOD benchmark) and Android `AcousticCalibrator.defaultGuitarPhysics(midi)` share the exact same coupled steel-string acoustic transfer function:

1. **Dreadnought / OM Body Transfer Function $H_{\text{body}}(f)$**:
   $$r = \frac{f}{92.0}, \quad H_{\text{rad}}(f) = \frac{r^2}{\sqrt{(1 - r^2)^2 + r^2}}$$
   $$H_{A0}(f) = \frac{0.62}{\sqrt{(1 - (f/102)^2)^2 + (f/(102 \cdot 5.5))^2}}, \quad H_{T1}(f) = \frac{0.52}{\sqrt{(1 - (f/192)^2)^2 + (f/(192 \cdot 4.8))^2}}, \quad H_{T2}(f) = \frac{0.26}{\sqrt{(1 - (f/415)^2)^2 + (f/(415 \cdot 4.0))^2}}$$
   $$H_{\text{body}}(f) = \max\!\Big(0.03,\; \big(H_{\text{rad}}(f) + 0.48 H_{A0}(f) + 0.42 H_{T1}(f) + 0.22 H_{T2}(f)\big) \cdot e^{-f / 5400}\Big)$$
   - Note how $H_{\text{body}}(82.4\text{ Hz})$ (`E2` $h_1$) is naturally attenuated relative to $H_{\text{body}}(164.8\text{ Hz})$ ($h_2$) and $H_{\text{body}}(247.2\text{ Hz})$ ($h_3$), matching real dreadnought physics!
2. **String Material Harmonic Slope $\alpha(m)$ & Default Inharmonicity $B(m)$**:
   - Wound bronze bass (`MIDI 38..58`, `D2..Bb3`): $\alpha = 1.05$ (`MIDI <= 47`) → `1.12` (`MIDI 48..58`), pluck position $\beta = 0.175$ (`pluckMod = max(0.32, |sin(pi * h * 0.175)|)`), $B_0 \approx 0.000040 + (m - 38) \cdot 0.0000035$.
   - Plain steel treble (`MIDI 59..79`, `B3..G5`): $\alpha = 1.18$ (`MIDI 59..68`) → `1.34` (`MIDI 69..79`), $B$ climbs sharply above `E4 (64)` as fret $n = m - 64$ rises: $B(m) = 0.000105 \cdot 2^{(m - 64)/6}$ (reaching `0.00042` at `E5 = 76`).

### 3.3 Real-WAV Calibration Math (`scripts/calibrate_guitar.py` ↔ `AcousticCalibrator.calibrateGuitar`)

Both Python (`scripts/calibrate_guitar.py`, pure stdlib — zero `numpy`/`scipy`) and Kotlin (`AcousticCalibrator.calibrateGuitar(samplesDir, manifest)`) implement identical 6-pass extraction:

1. **Pass 1 — Room Silence (`gtr_step_01_silence.wav`)**:
   - `WIN_SIZE = 4096`, `FFT_SIZE = 8192`, `HOP_SIZE = 1024`, `400 × 25 Hz` bands (`0..10000 Hz`).
   - `recommendedRmsGate = max(0.0058, p90Rms * 1.85)`.
2. **Pass 2 — 17 Single-Note Anchor Templates (`gtr_step_02_*` .. `gtr_step_18_*`)**:
   - **Explicitly skips** `category == "string_positions"` (`gtr_step_32..36`), `category == "dynamics_noise"` (`gtr_step_19..21`), and `category == "chords"` (`gtr_step_22..31`) so open-string templates (`E2, A2, D3, G3, B3, E4`) remain pure!
   - Filters out right-edge attack frames (`winRms >= rawRms * 0.78`), skips first `2` pick-click/body-thump frames (`above[2:12]` for steady steel sustain).
   - **Harmonic-Refined Steady $f_0$ Anchor (Weak-$h_1$ Safe)**:
     - For `midi >= 52`: measure parabolic peak at `h1` within `[-38¢, +42¢]` of $f_{0,\text{ideal}}$.
     - For `midi <= 51` (`E2..D#3`): measure parabolic peaks at `h1, h2, h3` (if `> 0.08 * maxAvg`), and take amplitude-weighted median of `[f1, f2/2, f3/3]` so weak/noisy `h1` on `E2` NEVER corrupts $f_{0,\text{anchor}}$ or $B$!
   - **Inharmonicity $B$ Grid Search**: searches `candB = bIdx * 0.00003` for `bIdx = 1..22` (`B ∈ [0.00003, 0.00066]`) across `h = 2..12` (`fh <= 10200 Hz`) with parabolic peak scoring around $f_h = h f_{0,\text{anchor}} \sqrt{1 + B h^2}$.
   - Extracts `12` L2-normalized harmonic weights (`weights[0..11]`), `peakRms`, and `centsOffset` (from steady `h1` for `midi >= 52`, or `h2/2` fallback for weak-$h_1$ bass).
3. **Pass 3 — Piece-Wise Linear Interpolation Across `MIDI 38..79`**:
   - Linearly interpolates `weights[0..11]` and `inharmonicityB` between adjacent measured anchors, **respecting the wound-to-plain boundary** (`MIDI 58 → 59` never blurs `G3` into `B3` because both `57 (A3)` and `59 (B3)` are direct anchors!).
   - For Drop-D extrapolation below `E2 (40)` (`MIDI 38..39`), copies `E2 (40)` weights and attenuates `w[0]` by `0.78×` (modeling additional sub-$A_0$ roll-off) while re-normalizing L2 norm to `1.0`.
4. **Pass 4 — Dynamics & Negative Noise Calibration (`gtr_step_19..21`)**:
   - Records `softPluckPeakRms` (Step 19) and `hardStrumPeakRms` (Step 20); ensures `recommendedRmsGate <= softPluckPeakRms * 0.35` (while `>= p90Rms * 1.55`).
   - Analyzes `gtr_step_21_noise_mute_slide.wav` to record `chuckFlatnessMeasured` and `squeakLowBandRatioMeasured` and verifies `0` false-positive detections on the negative noise clip.
5. **Pass 5 — All 5 Same-Pitch `stringProfiles` (`45, 50, 55, 59, 64`)**:
   - Extracts weak-$h_1$-immune signatures (`r2..r5`, `logR2..logR5`, `h3ToH2Log`, `h4ToH2Log`, `h5ToH3Log`, `inharmonicityB`) using `hpfHz = 58.0` and `pRef = max(p1, p2)` across steady frames `above[1:11]`:
     - `"45"` (`A2`): `gtr_step_03_open_a2` (`A2·O`, `string: 4, fret: 0`) vs. `gtr_step_32_e2_fret5_a2` (`E2·f5`, `string: 5, fret: 5`) — fallback extrapolates `E2·f5` from `gtr_step_08_fret_g2` (`E2·f3`, `bScale = 1.26`).
     - `"50"` (`D3`): `gtr_step_04_open_d3` (`D3·O`, `string: 3, fret: 0`) vs. `gtr_step_33_a2_fret5_d3` (`A2·f5`, `string: 4, fret: 5`) — fallback extrapolates `A2·f5` from `gtr_step_09_fret_c3` (`A2·f3`, `bScale = 1.26`).
     - `"55"` (`G3`): `gtr_step_05_open_g3` (`G3·O`, `string: 2, fret: 0`) vs. `gtr_step_34_d3_fret5_g3` (`D3·f5`, `string: 3, fret: 5`) — fallback extrapolates `D3·f5` from `gtr_step_10_fret_e3` + `gtr_step_11_fret_f3` (`bScale = 1.28`).
     - `"59"` (`B3`): `gtr_step_06_open_b3` (`B3·O`, `string: 1, fret: 0`) vs. `gtr_step_35_g3_fret4_b3` (`G3·f4`, `string: 2, fret: 4`) — fallback extrapolates `G3·f4` from `gtr_step_12_fret_a3` (`G3·f2`, `bScale = 1.26`).
     - `"64"` (`E4`): `gtr_step_07_open_e4` (`E4·O`, `string: 0, fret: 0`) vs. `gtr_step_36_b3_fret5_e4` (`B3·f5`, `string: 1, fret: 5`) — fallback extrapolates `B3·f5` from `gtr_step_13_fret_c4` + `gtr_step_14_fret_d4` (`bScale = 1.26`).
6. **Pass 6 — Zero-Leakage LOOCV + Zero-Shot 10-Chord Benchmark (Python CLI)**:
   - Runs 5-model ablation (`YIN`, `Raw FFT`, `Naive NMF`, `Proposed Guitar KL-NMF + 145ms Strum-Agg [Blind LOOCV]`, `Score-Informed Hybrid`) over all 36 steps (`17` single-note anchors under strict LOOCV; Silence, Noise Negative, Dynamics, and all `10` Chords strictly unseen zero-shot).
   - Writes `audio_dataset/guitar/calibrated_profile.json` and overwrites `js/audio/guitar_profile.js` with `calibrated: true` (`version: "1.0.0-guitar-calibrated"` in Python, `"1.0.0-android-guitar-calibrated"` in Kotlin).
   - **Strict Isolation**: Never touches `audio_dataset/samples/` (Piano), `audio_dataset/ukulele/`, or `audio_dataset/vocal/`.

---

---

[↑ Section Hub](./README.md) · [← 7-Stage Pipeline](./pipeline-7-stage.md) · [Tuner Engine & 3+3 Spec →](./tuner-spec.md)
