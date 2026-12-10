> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Guitar DSP](./README.md)

# Acoustic Guitar DSP — `GuitarTunerEngine` & 3+3 Headstock Spec

## 4. Dedicated `GuitarTunerEngine` & `GuitarTunerModal` Spec (`js/guitar/tuner_dsp.js`, `js/guitar/tuner.js`)

### 4.1 Four-Stage Sub-Cent Monophonic Tuner DSP (`GuitarTunerEngine`)

Mirrors `UkuleleTunerEngine`'s exact public API (`detect`, `setPreset`, `setA4Hz`, `setMode`, `setSensitivity`, `setSampleRate`, `reset`, `resetTracking`, `resetTunedStrings`, `getPresetStringsWithFreqs`, `tunerMidiToFreq`, `tunerFreqToMidi`, `tunerCentsBetween`, `formatChromaticNote`), persisted at `localStorage["music_learner_guitar_tuner_settings_v1"]`, with **critical low-bass adaptations** for steel-string guitar:

| Parameter | Ukulele Tuner (`js/ukulele/tuner_dsp.js`) | Guitar Tuner (`js/guitar/tuner_dsp.js`) | Physical Reason |
| :--- | :--- | :--- | :--- |
| **Pitch Range** | `98.0–1150.0 Hz` (`G2..D6`) | **`55.0–1200.0 Hz` (`A1..D6`)** | Covers severely flat `D2 (73.4 Hz)` / `E2 (82.4 Hz)` down to `-500¢` (`A1 = 55 Hz`) and 12th-fret harmonics up to `D6 (1175 Hz)` |
| **Mic HPF Override (`mic.js`)** | `95 Hz` | **`48 Hz`** (`mic.setTunerMode(true)` checks active instrument!) | `95 Hz` would severely attenuate `E2 (82.41 Hz)` and `D2 (73.42 Hz)`; `48 Hz` removes DC/sub-sonic thumps while keeping `D2/E2` intact |
| **Internal Bandpass** | `90–2600 Hz` 2nd-order Butterworth | **`48–3200 Hz` 2nd-order Butterworth** | Passes `55 Hz` fundamentals AND steel `h2..h7` harmonics needed by the weak-$h_1$ odd-harmonic octave verifier |
| **FFT / Window Size** | `WIN_SIZE = 4096`, `FFT_SIZE = 8192` | **`WIN_SIZE = 4096`, `FFT_SIZE = 8192`** | Holds `7.03` full periods of `E2 (82.41 Hz)` and `6.26` full periods of `D2 (73.42 Hz)` @ `48 kHz` (`5.86 Hz/bin`) |
| **NSDF / CMNDF Buffer Length** | `1024` samples | **`2048` samples** (`Float32Array(2048)`) | At `48 kHz`, `tauMax(55 Hz) = 873`; at `96 kHz` audio interfaces, `tauMax(55 Hz) = 1746` — `2048` guarantees zero clamping! |
| **Sub-Octave Weak-$h_1$ Verifier Range** | `fSubNom <= 265 Hz` (`{h1, h3, h5}`) | **`fSubNom <= 220 Hz` (`{h1, h3, h5, h7}`)** | Directly defeats weak-$h_1$ octave-up errors on **`E2 (82.4 Hz)`**, **`D2 (73.4 Hz)`**, **`Eb2 (77.8 Hz)`**, **`G2 (98.0 Hz)`**, and **`A2 (110.0 Hz)`** even when `h1 = 0%`! |
| **Hold-to-Lock Confirmation** | `550 ms` within `±5¢` (`±4¢` in-tune) | **`550 ms` within `±5¢` (`±4¢` in-tune)** | Identical conservatory feel across all 6 strings (`tunedStrings` length `6`) |
| **A4 Calibration** | `430–450 Hz` (default `440 Hz`) | **`430–450 Hz` (default `440 Hz`)** | Supports orchestral `442 Hz`, baroque/vintage `432 Hz`, and concert `440 Hz` |

#### Weak-$h_1$ Odd-Harmonic Prominence Octave Verifier (Immune to `E2`/`D2` Octave-Up Errors!)
When McLeod NSDF (`>= 0.88 * globalMax`) proposes a candidate lag `bestTau` (`fCand = sr / bestTau`), a weak-$h_1$ low `E2 (82.41 Hz)` or `D2 (73.42 Hz)` on a phone microphone can occasionally produce its first strong NSDF lobe at `T0 / 2` (`fCand = 164.82 Hz = E3` or `146.83 Hz = D3`):
1. **Check Sub-Octave `2 * bestTau` (`fSub = fCand / 2`)** whenever `!lockedAtUpperOctaveDecay && fSub >= 55.0 && fSub <= 220.0`:
   - Search NSDF peak in `[2*bestTau - 6, 2*bestTau + 6]`. Because `E2`'s odd harmonics (`h3 = 247.2 Hz`, `h5 = 412.0 Hz`, `h7 = 576.9 Hz`) break half-period symmetry, `nsdf[subPeakTau]` is strong (`>= globalMax * 0.84` — often even HIGHER than `nsdf[bestTau]`!).
   - Inspect Blackman-Harris magnitude spectrum (`maxSpecBin` up to `4200 Hz`) at **`h1 (fSub), h2 (2*fSub), h3 (3*fSub), h5 (5*fSub), h7 (7*fSub)`**, measuring both amplitude relative to `refPk = max(h1, h2, h3)` and **local prominence** (ratio of peak to mean noise floor at offsets `±5..±11` bins):
     - `hasH1`: `isLocalPeak && prominence >= 3.8 && peak > refPk * 0.10`
     - `hasH3`: `isLocalPeak && prominence >= 4.0 && peak > refPk * 0.10`
     - `hasH5`: `isLocalPeak && prominence >= 3.8 && peak > refPk * 0.06`
     - `hasH7`: `isLocalPeak && prominence >= 3.5 && peak > refPk * 0.04`
   - **Accept `subPeakTau` as the true fundamental `E2`/`D2`** if:
     - `oddCount (h1 + h3 + h5 + h7) >= 2`, **OR**
     - **`!hasH1` (missing fundamental!) AND `hasH3 && hasH5` (or `hasH3 && hasH7`)** with `h3.prominence >= 5.0`!
   - Conversely, on a true `E3 (164.81 Hz)` string (`D3·f2`), `fSub = 82.41 Hz` has **zero** tonal peaks at `247.2 Hz (h3)`, `412.0 Hz (h5)`, and `576.9 Hz (h7)` (`oddCount = 0`), so `E3` NEVER drops a false octave!
2. **Check Octave-Up `bestTau / 2` (`2 * fCand`)**:
   - Guards against accidental `2*T0` sub-harmonic lock: promote `halfPeakTau` if `halfPeakVal >= bestClarity * 0.82` AND `h1`, `h3`, and `h5` of `fNow` are all weak (`prominence < 3.2` or `< 0.10 * h2`).
3. **Sub-Sample Parabolic Lag Refinement**:
   - Parabolic interpolation on `nsdf[bestTau - 1 .. bestTau + 1]` achieves **`< 0.20¢` MAE** across `D2..E4`, smoothed by Median-3 + adaptive log-frequency EMA (snapping instantly when `jumpCents > 75` or silence gap `> 180 ms`).

### 4.2 Canonical 6 Guitar Tuning Presets (`GUITAR_TUNING_PRESETS`) + Chromatic Mode

Strings are ordered in **physical front-of-headstock left-to-right nut order (`index 0 = String 6 Low E .. index 5 = String 1 High E`)**:

| Preset ID | Name | Short Label | Strings (`index 0..5` · String `#6..#1` · MIDI & Hz @ A4=440) |
| :--- | :--- | :--- | :--- |
| **`standard`** | **Standard** | `E·A·D·G·B·E` | `E2(40, 82.41)` · `A2(45, 110.00)` · `D3(50, 146.83)` · `G3(55, 196.00)` · `B3(59, 246.94)` · `E4(64, 329.63)` |
| **`drop-d`** | **Drop D** | `D·A·D·G·B·E` | `D2(38, 73.42)` · `A2(45, 110.00)` · `D3(50, 146.83)` · `G3(55, 196.00)` · `B3(59, 246.94)` · `E4(64, 329.63)` |
| **`half-step-down`** | **Half-Step Down (Eb)** | `Eb·Ab·Db·Gb·Bb·Eb` | `Eb2(39, 77.78)` · `Ab2(44, 103.83)` · `Db3(49, 138.59)` · `Gb3(54, 185.00)` · `Bb3(58, 233.08)` · `Eb4(63, 311.13)` |
| **`dadgad`** | **DADGAD (Celtic)** | `D·A·D·G·A·D` | `D2(38, 73.42)` · `A2(45, 110.00)` · `D3(50, 146.83)` · `G3(55, 196.00)` · `A3(57, 220.00)` · `D4(62, 293.66)` |
| **`open-g`** | **Open G** | `D·G·D·G·B·D` | `D2(38, 73.42)` · `G2(43, 98.00)` · `D3(50, 146.83)` · `G3(55, 196.00)` · `B3(59, 246.94)` · `D4(62, 293.66)` |
| **`open-d`** | **Open D (Vestapol)** | `D·A·D·F#·A·D` | `D2(38, 73.42)` · `A2(45, 110.00)` · `D3(50, 146.83)` · `F#3(54, 185.00)` · `A3(57, 220.00)` · `D4(62, 293.66)` |

Plus **Chromatic Mode** (`mode: "chromatic"`, `A1 [55 Hz] .. D6 [1200 Hz]`) for capos, 12th-fret intonation checks, and arbitrary alternate tunings.

### 4.3 Physically Accurate 3+3 Acoustic Guitar Headstock Geometry (`GuitarTunerModal`)

Viewed from the front of a classic 3+3 Dreadnought/OM headstock (nut at bottom, crown at top):

```
         ┌───────────────────┐
  [4 D3] ○──●             ●──○ [3 G3]    ← upper pegs (closest to tip)
         │  │             │  │
  [5 A2] ○──┼──●       ●──┼──○ [2 B3]    ← middle pegs
         │  │  │       │  │  │
  [6 E2] ○──┼──┼──● ●──┼──┼──○ [1 E4]    ← lower pegs (closest to nut)
         └──┴──┴──┴─┴──┴──┴──┘
             6  5  4 3  2  1             ← nut (left-to-right: E2 A2 D3 G3 B3 E4)
```

| String Index | String # | Tab Index | Standard Pitch | `pegSide` | `pegSlot` | Keyboard Shortcut |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `0` | **6** | `5` | **E2** | `"left"` | `"lower"` | `1` |
| `1` | **5** | `4` | **A2** | `"left"` | `"middle"` | `2` |
| `2` | **4** | `3` | **D3** | `"left"` | `"upper"` | `3` |
| `3` | **3** | `2` | **G3** | `"right"` | `"upper"` | `4` |
| `4` | **2** | `1` | **B3** | `"right"` | `"middle"` | `5` |
| `5` | **1** | `0` | **E4** | `"right"` | `"lower"` | `6` |

- Tapping any peg button locks `manual` mode to that string and triggers a synthetic reference pluck via `GuitarSynthesizer.playNote()` with `900 ms` self-hearing mic suppression.
- Duplicate pitches in alternate tunings (e.g. `Open G` `D3/D4` or `DADGAD` `D2/D3/D4`) stay distinct by octave; if a user plays an exact unison, `_pickAutoStringIndex` prefers un-tuned strings first (`tieBias = tuned ? 0.5 : 0.0`) with `24¢` switching hysteresis.
- Uses the identical calm Studio Obsidian & Acoustic Ivory status palette (`#94A3B8` idle, `#6EE7B7` in-tune, `#E9D5A1` slightly flat/sharp, `#93C5FD` too low, `#DDA7A7` too high — zero harsh red hexes) and 60 FPS Retina Canvas dial with `3.5 s` scrolling pitch ribbon.

---

---

[↑ Section Hub](./README.md) · [← Profile Schema & Calibration](./profile-and-calibration.md) · [36-Step Dataset Protocol →](./dataset-protocol-36-step.md)
