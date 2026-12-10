> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Guitar DSP](./README.md)

# Acoustic Guitar DSP — Production 7-Stage `GuitarPolyphonicDetector`

## 2. Production 7-Stage `GuitarPolyphonicDetector` Architecture (`js/audio/guitar_detector.js`)

`GuitarPolyphonicDetector` mirrors `UkulelePolyphonicDetector`'s public API (`constructor(sampleRateOrOptions, options)`, `setTuning(tuning)`, `setSampleRate(sr)`, `reloadProfile(profile)`, `setSensitivity(level)`, `reset()`, `resetState()`, `detect(frame, context)`) and exports `identifyGuitarChord(midis)`, while implementing steel-string guitar physics across **7 zero-allocation real-time stages** (`< 1.4 ms / hop` @ `48 kHz`):

### Constants & Pre-Allocated Buffers
- `ABS_MIN_MIDI = 38` (`D2`, `73.42 Hz`), `ABS_MAX_MIDI = 79` (`G5`, `783.99 Hz`), `TOTAL_PITCHES = 42`.
- `WIN_SIZE = 4096` (`85.33 ms` @ `48 kHz`), `FFT_SIZE = 8192` (`5.859 Hz/bin`), `HOP_SIZE = 1024` (`21.33 ms`), `HALF_FFT = 4096`.
- `NUM_HARMONICS = 12` (covers `h1..h12` across steel-string overtones up to `10.5 kHz`).
- `maxVoices = 6` (physical 6-string guitar limit).
- All FFT, spectral, NMF, and per-pitch state arrays (`Float32Array` / `Float64Array` / `Uint8Array`) are pre-allocated once in the constructor (zero per-frame GC).

### Stage-by-Stage DSP Specification

#### Stage 1 — Tuning-Adaptive HPF, Dual Window-Centered RMS Gate & Right-Edge Attack Gate
1. **Tuning-Adaptive HPF (`mic.js` Web Audio Biquad + Detector `minBin`)**:
   - `standard` (`E2–A2–D3–G3–B3–E4`, `minMidi = 40, maxMidi = 79`): **`hpfHz = 58.0 Hz`** (`minBin = floor(58 / binHz) ≈ 9` @ `48 kHz`). Strips `50 Hz` mains hum, footsteps, and sub-58 Hz rumble while passing `E2 (82.41 Hz)` with `< 0.5 dB` attenuation.
   - `drop-d`, `half-step-down`, `dadgad`, `open-g`, `open-d` (`minMidi = 38..39`): **`hpfHz = 48.0 Hz`** (`minBin = floor(48 / binHz) ≈ 8`), passing `D2 (73.42 Hz)` and `Eb2 (77.78 Hz)` cleanly.
   - `maxBin = floor(10500.0 / binHz)` (`10.5 kHz` upper cutoff captures 12th partials of treble notes while rejecting high-frequency mic hiss).
2. **Dual Silence Gate**:
   - Computes raw `rms` and Blackman-Harris power-normalized `winRms = sqrt(sum((x[n]*w[n])^2) / sum(w[n]^2))`.
   - Sensitivity slider (`0.05..1.0`, default `0.75`): `scale = 3.2 - 2.8 * sensitivity^0.75`, `rmsGate = max(0.0028, baseRmsGate * max(0.55, scale))`.
   - Gates to silence if `rms < rmsGate || winRms < rmsGate * 0.90` (flushing any pending strum buffer immediately on drop to silence).
3. **Right-Edge Attack Transient Gate (`winRms < rms * 0.70`)**:
   - Prevents truncated `5–25 ms` right-edge window slivers of pick hits or dreadnought body thumps (`A0 ~105 Hz` / `T(1,1) ~190 Hz`) from firing phantom attacks before string vibration enters the window center (`~21–42 ms`). Active sustained notes remain alive during edge gating.

#### Stage 2 — Zero-Allocation 8192-Point Blackman-Harris FFT & Room Noise Subtraction
- Applies the 4-term Blackman-Harris window (`-92 dB` sidelobes: `0.35875 - 0.48829 cos + 0.14128 cos2 - 0.01168 cos3`) over `4096` samples, zero-padded to `8192`-point radix-2 FFT.
- Subtracts calibrated room spectral floor from `gtr_step_01_silence.wav` (`400 × 25 Hz` bands up to `10 kHz`):
  `clean[k] = max(0, mag[k] - overSub * noisePerBin[k])` where `overSub = 1.75 * (rmsGate / baseRmsGate)`.
- Accumulates positive `spectralFlux` and rejects frames with `maxClean <= max(0.18, rmsGate * 72.0)`.

#### Stage 3 — Dual Pick-Click / Palm-Mute Chuck & `2–5 kHz` Wound-String Finger-Squeak Gate
Steel-string acoustic guitars produce **two** distinct unpitched artifacts that must be rejected cleanly before candidate pitch gating:
1. **Broadband Pick-Click, Palm-Mute "Chuck" & Body-Tap Gate**:
   - Computes Spectral Flatness Measure (`SFM`, Wiener entropy) over `120–5500 Hz` and Peak Energy Ratio (`peakEnergyRatio = peakEnergy / (totalCleanEnergy + 1e-9)`), plus `hnrDb`.
   - Local peaks (`isPeak[k]`) require `clean[k] > maxClean * 0.014 && clean[k] >= clean[k-1] && clean[k] >= clean[k+1]`.
   - Rejects broadband percussive transients when **`spectralFlatness > pluckFlatnessGate (0.46) && peakEnergyRatio < 0.22`**.
2. **High-Band Wound-String Finger-Slide Squeak Gate (`2.0–5.2 kHz`)**:
   - Computes `lowBandEnergy = sum_{k: hpfHz..1200 Hz} clean[k]^2` and `lowBandRatio = lowBandEnergy / (totalCleanEnergy + 1e-9)`.
   - **Physical Proof**: Every playable guitar fundamental (`D2 = 73.4 Hz` through `G5 = 784.0 Hz`) — and for weak-$h_1$ bass `E2`, its entire `h2..h12` stack (`165..989 Hz`) — sits strictly below `1200 Hz`, yielding `lowBandRatio ∈ [0.28, 0.98]`. By contrast, left-hand finger friction squeaks along wound bronze strings (`2.0–5.2 kHz`) and metallic pick scrapes concentrate `> 92%` of energy above `1200 Hz` (`lowBandRatio < 0.08`).
   - Rejects frame as `unpitched: true` (`debug.isFingerSqueak: true`) whenever **`lowBandRatio < squeakLowBandRatioMin (0.08)`** (calibrated/verified from `gtr_step_21_noise_mute_slide.wav`).

#### Stage 4 — Asymmetric Steel-Bend Peak Extraction & Weak-$h_1$ Bass Odd-Harmonic Prominence Gate
- Precomputed harmonic search windows per pitch (`MIDI 38..79`, `h = 1..12` where `wh >= 0.008` and `fh < min(10200, sr * 0.45)`):
  - **Asymmetric pluck-bend window**: **`[-26 cents, +34 cents]`** around $f_h = h f_0 \sqrt{1 + B h^2}$ (slightly tighter than nylon ukulele's `[-30, +40¢]` because steel tension bend is smaller `~4–18¢`, reducing semitone cross-talk in low bass where `E2=82.4 Hz` and `F2=87.3 Hz` are only `4.9 Hz` / `0.84 bins` apart!).
  - **Tight Low-Bass Bin Guard (`fh < 140 Hz`)**: When `fh < 140 Hz` (`MIDI 38..49` `h1`), cap search half-width to `±1` FFT bin around `round(kCenter)` so `E2 (82.4 Hz, bin 14.06)` and `F2 (87.3 Hz, bin 14.90)` never steal each other's peak; their separation is decisively resolved by `h2..h12` (`bin 28 vs 30`, `bin 42 vs 45`, `bin 56 vs 60`, etc.)!
- **Two-Regime Physical Candidate Pitch Gate**:
  1. **Mid & Treble Regime (`MIDI 52..79`, `E3 [164.81 Hz] .. G5 [783.99 Hz]`)**:
     - Sits near or above main top-plate mode $T(1,1)$ — fundamental `h1` is **always** physically present.
     - Requires `hasH1Peak && hPeaks[1] >= maxClean * 0.022` and weighted harmonic `completeness >= (midi >= 72 ? 0.42 : 0.46)` (significant harmonic weight cutoff `wh >= 0.06`).
  2. **Wound Bass Weak-$h_1$ Regime (`MIDI 38..51`, `D2 [73.42 Hz] .. D#3 [155.56 Hz]`)**:
     - Fundamental `h1` may be attenuated or absent (`E2 = 82.41 Hz`, `D2 = 73.42 Hz`).
     - Counts **prominent odd harmonics `{h1, h3, h5, h7}`** (`oddProminentCount`: local peak `> maxClean * 0.025` AND peak-to-local-floor prominence `>= 2.6×` across offsets `±4..±9` bins — preventing noisy low-mid chord dense spectra from accidentally passing the odd gate!) plus strong `h2` (`hPeaks[2] > maxClean * 0.035`).
     - Candidate passes iff:
       - `(hasH1Peak && completeness >= 0.44)` OR
       - `(oddProminentCount >= 2 && hPeaks[2] > maxClean * 0.035 && completeness >= 0.46)` OR
       - `(oddProminentCount >= 1 && hasH7Peak && hPeaks[2] > maxClean * 0.045 && hPeaks[4] > maxClean * 0.030 && completeness >= 0.50)`.
  3. **Sub-Octave Major-Triad Ghost Guard (`MIDI 38..51`)**:
     - Suppresses phantom sub-octave bass roots (e.g., phantom `D2` under `D3–F#3–A3`, or phantom `E2` under `E3–G#3–B3` when `E2` is not actually struck!) whenever `midi <= 51 && !st.hasH1 && !st.hasH7 && !(expectedMidis?.has(midi)) && candMidiSet.has(midi + 12) && candMidiSet.has(midi + 16) && candMidiSet.has(midi + 19)`.
     - Similarly guards phantom `A2` (`45`) under muted-bass `D` (`D3-A3-D4-F#4`) and phantom `E2` (`40`) under 5-string `Am`/`C` by requiring `oddProminentCount >= 2` with `h3`/`h5` NOT already fully explained by higher candidates!

#### Stage 5 — 12-Harmonic Steel KL-NMF, Polyphony-Resilient Scaling & Multi-Octave Template-Residual Verifier
1. **Sparse `L1`-Normalized KL-NMF Basis (`W_bins`)**:
   - Built over all `12` calibrated harmonics using Gaussian mainlobes (`sigma = 1.15` bins for `fh < 350 Hz` to preserve bass semitone resolution; `sigma = 1.25` bins above `350 Hz` to absorb slight fret intonation/beating).
   - **24 multiplicative KL-divergence iterations** on `peakOnlySpec`:
     - Initialization: `acts[ki] = expectedMidis?.has(midi) ? 1.55 : 1.0`.
     - Multiplicative update with gentle sparsity damping: `acts[ki] = ak * (gradPos / 1.030)`; prune `< maxClean * 0.008`.
2. **Polyphony-Resilient Reference Activation (`refAct`)**:
   - On dreadnought guitars, Helmholtz $A_0$ (`G2/A2`) and top-plate $T(1,1)$ (`F3/G3`) can make 1–2 bass strings `2.0×–2.6×` stronger than plain steel `B3`/`E4`.
   - Sort active candidate NMF activations descending (`a_1 >= a_2 >= a_3 >= ...`):
     - If `a_3 >= 0.20 * a_1` (3–6 string chord): `refAct = min(a_1, a_3 * 1.85)`
     - Else if `a_2 >= 0.24 * a_1` (2-note dyad): `refAct = min(a_1, a_2 * 1.45)`
     - Else (solo note): `refAct = a_1`.
3. **Symmetric Adjacent-Semitone Skirt Guard**:
   - For unexpected pitches (`!isExpected`), reject if `act < max(acts[ki - 1], acts[ki + 1]) * 0.28` (checks BOTH `midi - 1` and `midi + 1`, protecting against bass semitone skirt leakage such as `F2` beside `E2` or `G#3` beside `G3`).
4. **Polyphonic-Context-Aware Multi-Octave & Overtone Verifier (Preserves `E2+E3+E4` & `B2+B3`, Rejects Solo Overtones!)**:
   - Pre-pass computes `nonHarmonicStrongVoices`: number of candidate pitches with `act >= refAct * 0.24` whose pitch-class interval above the lowest strong bass candidate is NOT in `{0, 7}` (i.e. independent chord tones such as `G3` in `Em`, `C4` in `Am`, `D3` in `G`, `F#4` in `D`, `A3` in `F`).
   - Define `inPolyChordContext = (nonHarmonicStrongVoices >= 2) || isChordExpected`.
   - Process candidates strictly **low → high MIDI** (`acceptedMidis`):
     - Compute the **Cumulative Lower-Voice Predicted Spectral Energy** at `midi`'s `h1` (`f0`) and `h2` (`2*f0`) using all already-accepted lower voices `lowMidi < midi`:
       $$\hat{E}_{\text{lower}}(f) = \sum_{m < \text{midi}} \text{act}[m] \cdot \max_{k \in [k_f - 1, k_f + 1]} W_{m}[k]$$
       and measure the **Template-Residual Excess Ratios**:
       $$\rho_1 = \frac{\text{peak}(f_0)}{\max(\hat{E}_{\text{lower}}(f_0), \varepsilon)}, \qquad \rho_2 = \frac{\text{peak}(2 f_0)}{\max(\hat{E}_{\text{lower}}(2 f_0), \varepsilon)}$$
     - **Case A — Octave (`diff === 12`, e.g., `E2→E3`, `E3→E4`, `B2→B3`, `A2→A3`, `G2→G3`, `G3→G4`, `D3→D4`, `C3→C4`, `F2→F3`, `F3→F4`)**:
       - **In Solo Context (`!inPolyChordContext`, e.g. solo `E2`, `A2`, `D3`)**:
         - If `lowMidi <= 51` (weak-$h_1$ bass): compute even-to-odd excess `eoExcess = (lowH2 / max(lowH3, 1e-6)) / expectedSoloEo(lowMidi)`. Reject as overtone unless (`isExpected && (act >= lowAct * 0.16 || eoExcess >= 1.35 || rho2 >= 1.6)`) OR (`!isExpected && ((eoExcess >= 1.75 && rho2 >= 1.85 && act >= lowAct * 0.30) || (act >= lowAct * 0.72 && rho2 >= 1.55))`).
         - If `lowMidi >= 52` (strong-$h_1$ mid/treble): exact two-ratio (`octaveExcess` on `h2/h1` + `h4Excess` on `h4/h1`) verifier mirroring Ukulele v2.0.0 (`strongIndependent`, `clearH2Excess`, `clearH4Proof`).
       - **In Polyphonic Chord Context (`inPolyChordContext === true`)**:
         - Genuine chord octave doubles (`E3` & `E4` in `Em`, `B3` in `Em/G/B7`, `A3` in `Am/A`, `C4` in `C`, `D4` in `D/Dm`, `G3` & `G4` in `G`, `F3` & `F4` in `F`) pass if **ANY** of:
           1. Score-expected (`isExpected`): `act >= lowAct * 0.10 || rho1 >= 1.15 || rho2 >= 1.35`;
           2. Blind chord: `rho1 >= 1.45 || rho2 >= 1.65 || (act >= refAct * 0.18 && st.completeness >= 0.58)` (while spurious unplayed `E5` above `Em` has `rho1 ≈ 1.0`, `rho2 ≈ 1.0`, `act < 0.12 * refAct`, and is cleanly rejected!).
     - **Case B — Twelfth (`diff === 19`, e.g., `E2→B3`, `A2→E4`, `B2→F#4`) & Double Octave (`diff === 24`, e.g., `E2→E4`, `G2→G4`, `F2→F4`)**:
       - **Chain-Consistent Rule**: If `diff === 24` and the intermediate octave `lowMidi + 12` is ALREADY accepted (e.g. `E2` and `E3` are both accepted, and we are testing `E4`), skip the redundant `lowMidi` `+24` hard-ratio rejection and let `lowMidi + 12`'s `+12` check + cumulative residual `(\rho_1, \rho_2)` decide `E4`!
       - **In Polyphonic Chord Context**: accept genuine chord twelfths/double-octaves (`B3` in `Em`, `E4` in `Am/A`, `F#4` in `B7`) when `isExpected ? (act >= refAct * 0.10 || rho1 >= 1.15) : (rho1 >= 1.48 || rho2 >= 1.70 || (act >= refAct * 0.20 && st.completeness >= 0.62))`.
       - **In Solo Context**: strict `minRatio = isExpected ? 0.18 : 0.62` (plus `diff in {28, 31, 36}` rejected below `0.68 * lowAct` in solo mode).
5. **Acceptance Threshold & 6-String Cap**:
   - `minThresh`:
     - Score-informed (`expectedMidis !== null`): `isExpected ? 0.11 : 0.36`
     - Blind 3+ string chord (`strongPolyCount >= 3 && st.completeness >= 0.72`): `0.12` (captures delicate top `E4`/`B3` strings inside full 6-string dreadnought strums!)
     - Blind default: `st.completeness >= 0.68 ? 0.18 : 0.25`.
   - Cap `frameAccepted` at **`maxVoices = 6`** (prioritizing `act * (isExpected ? 1.5 : 1.0)`).

#### Stage 6 — Adaptive `145 ms` Strum-Aggregation Window, Long-Sustain Bridge & Sympathetic-Ring Guard
1. **Multi-Frame Confirmation & Sympathetic-Ring Rejection**:
   - Expected attack (`isExpected && (isPluckAttack || keyEnergyJump)`): **`1` frame** confirmation (`~26–32 ms` latency).
   - Blind mode: **`2` stable frames** (`~42 ms`).
   - Unexpected distractor during single-note score mode (`bypassStrumBuffer && !isExpected`): **`4` frames**.
   - **Sympathetic-Ring & Decaying-Reentry Guard**: Track 2-frame raw `h1` jump (`keyH1Jumped`, or `h2` jump for weak-$h_1$ bass `MIDI <= 51`: `keyDomHarmJumped`). An unexpected note with `keyDomHarmJumped === 0 && !isPluckAttack && winRms <= prevWinRms * 1.04` (slow sympathetic swell or decaying-string re-entry) is held in sustain or suppressed without firing a false `isNewNoteOn`!
   - **Sustain Bridge**: `activeHoldFrames[ki] = 5` (`~106 ms`) bridges low-frequency acoustic beating dips across steel strings while `winRms >= rmsGate * 1.40`.
   - Per-pitch re-trigger cooldown: `95 ms` (allows fast alternate picking up to `10.5 notes/sec`, ~16th notes at `157 BPM`).
2. **Adaptive `145 ms` 6-String Strum-Aggregation Window**:
   - **Single-Note Melody Bypass (`0 ms` buffer delay)**: when `(expectedMidis && expectedMidis.size === 1 && !isChordExpected) || context.isChordExpected === false`, flush immediately on confirmation!
   - **Unified 4/5/6-String Chord Buffering (`strumWindowMs = 145 ms`)**: accumulates staggered notes (`35–145 ms` down-strums, up-strums, and slow thumb rolls) with per-voice `strumMeta` (`seenFrames`, `peakAct`, `lastSeenMs`) to prune 1–2 frame body-thump ghosts at flush time.
   - **Smart Early-Flush Triggers**:
     1. `allExpectedCaptured`: every MIDI in `expectedMidis` (`size >= 2`) is alive in `strumMeta`.
     2. `fullSixStringStrum`: `aliveMidis.size >= 6 && !isStillRising && !hasAdjSemitone && elapsed >= 85`.
     3. `settledFourOrFiveStringStrum` (critical for 4-string `D/Dm` & 5-string `Am/A/C/B7` in blind mode!): `aliveMidis.size >= 4 && !isStillRising && !hasAdjSemitone && elapsed >= 85 && (now - strumLastAddedMs) >= 48`.
     4. `blindSingleSettled`: `!expectedMidis && !isChordExpected && aliveMidis.size === 1 && frameAccepted.length === 1 && !isPluckAttack && !isStillRising && elapsed >= 45`.
     5. `windowExpired`: `elapsed >= strumWindowMs` (`145 ms`).

#### Stage 7 — 5-Pair Same-Pitch String Classifier (`stringProfiles`), Auxiliary Chord ID & Live Tuner Readout
1. **Same-Pitch Adjacent-String Unison Classifier (`_classifyStringPosition`)**:
   - Active on solo/duet notes (`frameAccepted.length <= 2`) in `standard` tuning for all **5 canonical guitar unison pairs**:
     | MIDI | Pitch | Hz | Open Position (`fret: 0`) | Adjacent Fretted Position | Primary Acoustic Discriminators |
     | :---: | :---: | :---: | :--- | :--- | :--- |
     | **`45`** | **A2** | `110.00` | `A2·O` (`tabIndex: 4, fret: 0`) | **`E2·f5`** (`tabIndex: 5, fret: 5`) | `E2` (`.053"w`) shortened to `0.749 L`: **`2.2–2.6×` higher `B`**, darker `h4/h2` & `h5/h3` |
     | **`50`** | **D3** | `146.83` | `D3·O` (`tabIndex: 3, fret: 0`) | **`A2·f5`** (`tabIndex: 4, fret: 5`) | `A2` (`.042"w`) at fret 5: **`~2.1×` higher `B`**, fingertip damping on `h4..h6` |
     | **`55`** | **G3** | `196.00` | `G3·O` (`tabIndex: 2, fret: 0`) | **`D3·f5`** (`tabIndex: 3, fret: 5`) | `D3` (`.032"w`) at fret 5: **`~2.0×` higher `B`**, warmer `h3/h2` & `h4/h2` |
     | **`59`** | **B3** | `246.94` | `B3·O` (`tabIndex: 1, fret: 0`) | **`G3·f4`** (`tabIndex: 2, fret: 4`) | **Strongest pair**: wound bronze `G3` vs. plain steel `B3` — huge contrast in `h3/h2`, `h4/h2`, `h5/h3`, & `B` |
     | **`64`** | **E4** | `329.63` | `E4·O` (`tabIndex: 0, fret: 0`) | **`B3·f5`** (`tabIndex: 1, fret: 5`) | Plain `.016"` `B3` at fret 5 vs. `.012"` open `E4`: **`~2.4×` higher `B`**, muted upper brightness |
   - **Weak-$h_1$-Immune Feature Vector**: Because Pairs 1 (`A2 = 110 Hz`) and 2 (`D3 = 146.8 Hz`) can have weaker `h1` than `h2`, normalize harmonic magnitudes against `pRef = max(p1, p2)` and extract **`r2 = p2/pRef`, `r3 = p3/pRef`, `r4 = p4/pRef`, `r5 = p5/pRef`, `h3ToH2Log = ln((p3+eps)/(p2+eps))`, `h4ToH2Log = ln((p4+eps)/(p2+eps))`, `h5ToH3Log = ln((p5+eps)/(p3+eps))`**, plus **harmonic-refined steady-state `inharmonicityB`** (accumulated from frames `>= 3` once attack body-thump settles and `centsDrift < 10¢`, frozen in decay tail when `pRef < 0.28 * peakPRef`).
   - Uses asymmetric open-vs-fretted Mahalanobis-style distance (capping `MAX_OPEN_SPAN = 0.85` so soft thumb plucks on open strings still classify open, while bright pick plucks incur zero penalty), yielding `{ detectedString, detectedFret, stringLabel, stringConfidence, stringCalibrated }` (enforced in `NoteEvaluator` when `stringCalibrated && stringConfidence >= 0.78`).
2. **Auxiliary Guitar Chord Symbol Identifier (`identifyGuitarChord(midis)`)**:
   - Extends `CHORD_TEMPLATES` with guitar-idiomatic voicings including power chords (`5`: `[0, 7]`, when 2 distinct pitch classes and `midis.length >= 2`), triads (`"", "m", "sus2", "sus4", "dim", "aug"`), 6ths (`6, m6`), 7ths (`7, maj7, m7, dim7, m7b5`), and 9ths (`add9, 9`), weighting lowest bass pitch (`sortedMidis[0] % 12 === root` gets `+2.4` bonus so guitar root-position chords like `Am` vs `C6`, `Em` vs `G6`, and slash bass inversions are disambiguated cleanly!).
3. **Inline Tuner Readout (`_estimateTuner`)**:
   - Uses harmonic-verified frequency (preferring `h2/2` refined frequency when `h1` is weak below `160 Hz`) and maps to the nearest open string of the active guitar tuning (`E2–A2–D3–G3–B3–E4` or alternate preset).

---

---

[↑ Section Hub](./README.md) · [← Physics & Body Coupling](./physics-and-body.md) · [Profile Schema & Calibration →](./profile-and-calibration.md)
