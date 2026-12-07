# Steel-String Acoustic Guitar Physics, Polyphonic DSP Architecture, Tuner Spec & 36-Step Calibration Protocol

This engineering research specification establishes the acoustic physics, 7-stage polyphonic DSP architecture (`js/audio/guitar_detector.js`), calibration profile schema (`js/audio/guitar_profile.js`), Python/Kotlin offline & on-device calibration math (`scripts/calibrate_guitar.py` ↔ `AcousticCalibrator.calibrateGuitar`), dedicated sub-cent monophonic tuner engine (`js/guitar/tuner_dsp.js` & `js/guitar/tuner.js`), and complete **36-step acoustic WAV data collection protocol** (`js/trainer/guitar_curriculum.js`) for the **Acoustic Guitar learning section** of the Learn Music conservatory.

It targets a **6-string steel / phosphor-bronze acoustic guitar** (Dreadnought / OM / Grand Auditorium / Concert body) in standard linear tuning **`E2–A2–D3–G3–B3–E4` (`MIDI 40, 45, 50, 55, 59, 64`)**, frets `0..12` spanning **3 full octaves (`E2 [40, 82.41 Hz]` through `E5 [76, 659.25 Hz]`)**, with built-in DSP & tuner extensibility down to **`D2 (MIDI 38, 73.42 Hz)`** (*Drop D*, *Half-Step Down Eb*, *DADGAD*, *Open G*, *Open D*) and upper reach to **`G5 (MIDI 79, 783.99 Hz)`** (`42` dictionary pitches: `ABS_MIN_MIDI = 38 .. ABS_MAX_MIDI = 79`).

---

## 1. Physical Acoustics: Steel-String Acoustic Guitar vs. Piano & Nylon Ukulele

Neither the 61-key Piano detector nor the nylon High-G Ukulele detector transfers directly to a steel-string acoustic guitar. Steel-string acoustic guitars sit at the intersection of **piano-like low-frequency weak-$h_1$ wound-string physics** and **ukulele-like staggered strum sweeps, pluck transients, and multi-string same-pitch positions**, while introducing two uniquely challenging guitar phenomena: **ubiquitous 2–3 octave chord doublings** (`E2+E3+E4`, `B2+B3`, `G2+G3+G4`, `F2+F3+F4`) and **ribbed phosphor-bronze finger-slide squeaks (`2–5 kHz`)**.

### 1.1 Comparative Physical Regime

| Acoustic Property | 61-Key Piano (`C2–C7`) | High-G Nylon Ukulele (`G4–C4–E4–A4`) | Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`) | Guitar DSP Design Implication |
| :--- | :--- | :--- | :--- | :--- |
| **String Material & Tension** | High-tension steel (`~700–900 N`), felt hammer | Low-tension nylon/fluorocarbon (`~30–55 N`), finger/thumb | **4 phosphor-bronze / 80-20 bronze wound bass strings** (`E2 .053"w, A2 .042"w, D3 .032"w, G3 .024"w`) + **2 plain high-carbon steel treble strings** (`B3 .016", E4 .012"`); total tension `~700–800 N` (`~100–145 N`/string) | Sharp timbre discontinuity across the **wound `G3` → plain `B3` boundary**; bright metallic sustain through **`h12–h16`**; moderate initial pluck sharp-bend (`+4..+18¢`, less extreme than nylon) |
| **Soundbox Resonances** | Broad soundboard / speaker | Small body: $A_0 \approx 260\text{–}310\text{ Hz}$, $T(1,1) \approx 450\text{–}550\text{ Hz}$ | **Dreadnought / OM coupled wooden body**: Helmholtz soundhole **$A_0 \approx 95\text{–}115\text{ Hz}$** (`G2–A#2`) + Main spruce top-plate monopole **$T(1,1) \approx 175\text{–}210\text{ Hz}$** (`F3–G#3`) + Cross-dipole $T(2,1) \approx 380\text{–}450\text{ Hz}$ | **`E2 (82.41 Hz)` and `D2 (73.42 Hz)` sit BELOW $A_0$** (weak/missing $h_1$, strong $h_2/h_3/h_4$); `G2–A2` & `F3–G3` experience `+6..+12 dB` wooden body boost & `30–55 ms` low-mid attack body-thump |
| **Lowest Fundamental & HPF** | `C2 (65.41 Hz)`; `52 Hz` HPF | `C4 (261.63 Hz)`; `180 Hz` HPF (`135 Hz` Low-G) | Standard **`E2 (82.41 Hz)`**; Drop-D / Open **`D2 (73.42 Hz)`**; frets `0..12` reach **`E5 (659.25 Hz)`** (`G5 = 784 Hz` fret 15) | **`58 Hz` HPF** (Standard `EADGBE`, rejects 50 Hz mains & sub-58 Hz rumble while passing `E2 = 82.41 Hz` cleanly) / **`48 Hz` HPF** (Drop-D, Eb, DADGAD, Open G/D & **Guitar Tuner mode**) |
| **Harmonic Spectrum** | `10` harmonics, bright steel | `8` harmonics, steep nylon viscoelastic rolloff (`85–95%` in $h_1..h_5$) | **Rich metallic spectrum through `12–16` partials** (`h1..h12` calibrated up to `10.5 kHz`); wound bass strings radiate dominant `h2..h6` and substantial energy up to `h10..h12` | Use **`12`-harmonic** KL-NMF templates (`MIDI 38..79`), FFT upper cutoff `10.5 kHz` (`maxBin`), and odd-harmonic prominence gate for weak-$h_1$ bass (`MIDI 38..51`) |
| **Attack & Non-Pitched Artifacts** | `5–15 ms` felt hammer thump | `10–25 ms` nail click + body tap | **`8–22 ms` bright metallic pick/nail click (`1.5–8 kHz`)**, muted percussive palm-mute **"chucks"**, body knocks, AND **`50–180 ms` wound-string left-hand finger-slide squeaks (`2.0–5.2 kHz`)** | Requires dual Stage-3 gate: **SFM + Peak Energy Ratio (HNR) transient gate** AND **Low-Band Fundamental Energy Ratio gate (`lowBandRatio < 0.08` below `1200 Hz`)** to reject `2–5 kHz` finger squeaks with zero false notes |
| **Inharmonicity $B(m, \text{fret})$** | Large in extreme treble/short bass | Small open (`~0.00008`), `4×` by fret 12 | Small on long `648 mm` (`25.5"`) open strings (`B ≈ 0.00003–0.00010`, lowest on wound `E2/A2` flexible core, higher on solid plain `B3/E4`), scaling as $B(n) = B_0 \cdot 2^{n/6}$ (**`4×`** by fret 12, reaching `0.00025–0.00055`) | Grid-search $B \in [0.00002, 0.00065]$ around measured steady $f_0$ (using harmonic-refined $f_0$ when $h_1$ is weak on `MIDI 40..51`) |
| **Sustain & Sympathetic Ring** | `3–8 s` sustain | Short (`0.35–1.2 s`) | **Long steel sustain (`3–9 s` bass, `1.5–4 s` treble)** + **sympathetic open-string ringing** (e.g. `E2` excites open `B3` & `E4`; `A2` excites `E4` & `A3` at `-18..-28 dB`) | Requires **2-frame raw-`h1` jump + envelope-slope decay reentry guard** so decaying sympathetic resonances never fire phantom re-onsets |
| **Chord Voicing & Octave Doubles** | Wide 2-hand chords | 4 strings, frequent **unison** doubles (`A4+A4`, `G4+G4`) | **4, 5, or 6 strings** (`X` muted bass strings on `D/Dm` [4-str] and `Am/A/C/B7` [5-str]); ubiquitous **2-octave & 3-octave doublings** (`E2+E3+E4`, `B2+B3`, `G2+G3+G4`, `F2+F3+F4`, `A2+A3`, `C3+C4`, `D3+D4`) | **6-string voice cap (`maxVoices = 6`)**, polyphony-resilient `refAct` scaling (preventing booming bass from masking `B3/E4`), and **Polyphonic-Context-Aware Multi-Octave Template-Residual Verifier** |
| **Strum Sweep Stagger** | Simultaneous (`5–18 ms`) | `20–95 ms` across 4 strings (`122 ms` window) | **`35–145 ms` sweep across 6 strings** (crisp pick `35–65 ms`, folk strum `65–105 ms`, slow acoustic thumb roll `105–145 ms`) | **`145 ms` Adaptive Strum-Aggregation Window** with settled 4/5/6-string early flush (`>= 85 ms` + `48 ms` idle gap) and `0 ms` single-note melody bypass |

---

### 1.2 Deep Dive: Wound Bass Weak-$h_1$ Physics & Soundbox Coupling

On a standard dreadnought or OM steel-string acoustic guitar (`648 mm` / `25.5"` scale length, light `.012–.053` phosphor-bronze set):

1. **Helmholtz Cavity ($A_0 \approx 95\text{–}115\text{ Hz}$) & Main Top Plate ($T(1,1) \approx 175\text{–}210\text{ Hz}$)**:
   - Below $A_0$, acoustic radiation from the wooden box rolls off steeply (`~12–18 dB/octave`). Furthermore, laptop and smartphone MEMS microphones often exhibit a secondary roll-off below `100–120 Hz`.
   - Consequently, open **`E2 (82.41 Hz)`**, Drop-D **`D2 (73.42 Hz)`**, and fretted **`F2–F#2 (87.3–92.5 Hz)`** frequently radiate **`h1` at `-12 to -30 dB` below `h2` (`164.8 Hz`) and `h3` (`247.2 Hz`)**—and on small phone microphones `h1` can drop completely into the noise floor (`< 2%` of spectral energy)!
   - Even **`A2 (110.00 Hz)`** and **`B2–C3 (123–131 Hz)`** sit on the upper skirt of $A_0$ while their `h2` (`220–262 Hz`) and `h3` (`330–392 Hz`) sit near top-plate/cross-dipole modes, routinely making `h2 > h1` and `h3 >= h1`.
   - **DSP Consequence**: Requiring a strong `h1` peak below `MIDI 52 (E3, 164.81 Hz)` would drop open `E2`, `F2`, `G2`, and soft `A2`. Instead, **bass candidates (`MIDI 38..51`) use an Odd-Harmonic Prominence Gate (`{h1, h3, h5, h7}`)** combined with a **Sub-Octave Major-Triad Ghost Guard** (identical in principle to Piano's proven `MIDI 36..51` guard, extended with prominence verification).

2. **Wound Phosphor-Bronze (`E2, A2, D3, G3`) vs. Plain Steel (`B3, E4`) Discontinuity**:
   - The four bass strings have a thin hexagonal steel core wrapped in phosphor-bronze wire, giving lower bending stiffness ($B_0 \approx 0.00003\text{–}0.00007$) than an equivalent solid wire, warmer upper decay above `4 kHz`, and high longitudinal friction (generating `2–5 kHz` finger-slide squeaks).
   - The two treble strings (`B3`, `E4`) are solid high-carbon steel with crisp, shimmering partials (`h1..h10`) and distinct bending stiffness ($B_0 \approx 0.00007\text{–}0.00012$).
   - Crucially, the **5 canonical same-pitch adjacent-string unison pairs** (`E2·f5 = A2·O`, `A2·f5 = D3·O`, `D3·f5 = G3·O`, **`G3·f4 = B3·O`**, `B3·f5 = E4·O`) exhibit strong, measurable differences in **harmonic ratios (`r2..r5`, `h3/h2`, `h4/h2`, `h5/h3`)** and **inharmonicity $B$**—most dramatically on `G3·f4` (wound bronze shortened to `0.794 L` + fingertip damping) vs. `B3·O` (open plain steel at full `1.0 L`)!

3. **Stiffness Inharmonicity $B(m, \text{fret})$**:
   - Partial frequencies obey the stiff-string dispersion law:
     $$f_h = h \, f_0 \sqrt{1 + B \, h^2}, \qquad B = \frac{\pi^3 E_{\text{eff}} d_{\text{core}}^4}{64 \, T \, L_{\text{eff}}^2}$$
   - Fretting at fret $n \in [0, 12]$ shortens vibrating length to $L_{\text{eff}}(n) = L_0 \cdot 2^{-n/12}$, so stiffness inharmonicity scales exponentially with fret:
     $$B(s, n) = B_0(s) \cdot 2^{n/6}$$
   - At fret 5 ($2^{5/6} \approx 1.78\times$), a thicker lower string already exhibits `~1.8×–2.6×` the inharmonicity of the thinner adjacent open string at the exact same pitch; by fret 12 ($2^{12/6} = 4.0\times$), `E5 (E4·f12)` reaches $B \approx 0.00035\text{–}0.00055$, shifting `h10` sharp by **`+24 to +45 cents`**! Calibrating $B$ across `12` harmonics prevents upper-partial template misalignment at high frets.

4. **Multi-Octave Chord Doubling Physics (`Em, E, Am, A, C, G, D, Dm, F, B7`)**:
   - Every essential 4/5/6-string guitar chord contains **intentional octave and triple-octave doublings** (and 12th intervals `root + 19` such as `E2 + B3` in `Em/E` and `A2 + E4` in `Am/A`):
     - **`Em [0,2,2,0,0,0]`**: `E2(40), B2(47), E3(52), G3(55), B3(59), E4(64)` → **3× E (`E2+E3+E4`)**, **2× B (`B2+B3`)**, plus `B3 = E2+19`!
     - **`E [0,2,2,1,0,0]`**: `E2(40), B2(47), E3(52), G#3(56), B3(59), E4(64)` → **3× E**, **2× B**.
     - **`Am [-1,0,2,2,1,0]`**: `A2(45), E3(52), A3(57), C4(60), E4(64)` → **2× A (`A2+A3`)**, **2× E (`E3+E4`)**, plus `E4 = A2+19`!
     - **`A [-1,0,2,2,2,0]`**: `A2(45), E3(52), A3(57), C#4(61), E4(64)` → **2× A**, **2× E**.
     - **`C [-1,3,2,0,1,0]`**: `C3(48), E3(52), G3(55), C4(60), E4(64)` → **2× C (`C3+C4`)**, **2× E (`E3+E4`)**.
     - **`G [3,2,0,0,0,3]`**: `G2(43), B2(47), D3(50), G3(55), B3(59), G4(67)` → **3× G (`G2+G3+G4`)**, **2× B (`B2+B3`)**.
     - **`D [-1,-1,0,2,3,2]`**: `D3(50), A3(57), D4(62), F#4(66)` → **2× D (`D3+D4`)** (`E2, A2` muted!).
     - **`Dm [-1,-1,0,2,3,1]`**: `D3(50), A3(57), D4(62), F4(65)` → **2× D (`D3+D4`)** (`E2, A2` muted!).
     - **`F [1,3,3,2,1,1]`**: `F2(41), C3(48), F3(53), A3(57), C4(60), F4(65)` → **3× F (`F2+F3+F4`)**, **2× C (`C3+C4`)**.
     - **`B7 [-1,2,1,2,0,2]`**: `B2(47), D#3(51), A3(57), B3(59), F#4(66)` → **2× B (`B2+B3`)**, plus `F#4 = B2+19` (`E2` muted!).
   - A naive piano/ukulele `+12 / +19 / +24` overtone killer would delete `E3`, `B3`, and `E4` out of `Em`, leaving only `[E2, B2, G3]`! Conversely, disabling overtone suppression would emit phantom `E3+B3+E4` on every solo `E2` pluck! Section 2 Stage 5 solves both simultaneously via **Polyphonic-Context-Aware Cumulative Template-Residual Excess Verification**.

---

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

## 5. Complete 36-Step Acoustic Guitar Data Collection Protocol (`js/trainer/guitar_curriculum.js`)

The 36-step protocol (`GUITAR_TRAINING_CURRICULUM`, stored in isolated **`audio_dataset/guitar/samples/`** via `/api/dataset/guitar/*`) personalizes `GuitarPolyphonicDetector` to the player's exact guitar body ($A_0$, $T(1,1)$), string set (phosphor-bronze vs. 80/20 bronze, gauge `.011/.012/.013`), pick vs. fingerstyle attack, room acoustics, and microphone frequency response.

### 5.1 Recording Setup Best Practices
1. **Tune all 6 strings first** using `GuitarTunerModal` (`Standard E2–A2–D3–G3–B3–E4` within `±4¢`).
2. **Microphone Placement**: Sit `40–60 cm` (`16–24 in`) from the microphone, angled slightly toward the **12th-fret / neck-body joint** (pointing directly at the soundhole exaggerates boomy `100 Hz` $A_0$ rumble and blurs treble steel strings).
3. **Raw Acoustic Capture**: `PianoMicrophone` disables browser `echoCancellation`, `noiseSuppression`, and `autoGainControl`, recording lossless `48 kHz` 16-bit mono PCM WAV.
4. **Player's-View Mini Diagram**: In the Data Trainer modal, `renderMiniGuitarDiagram` displays strings in **Player's View** (`E2` thickest string on the **top row / chin side** → `A2` → `D3` → `G3` → `B3` → `E4` thinnest string on the **bottom row / floor side**) so down-strums sweep top-to-bottom and match the written instructions 1:1.

### 5.2 Category & Filter Summary (`GUITAR_CATEGORIES`)

| Category ID | UI Label | Steps | Purpose |
| :--- | :--- | :---: | :--- |
| `all` | `All Guitar Steps (36)` | `1–36` | Full conservatory calibration + zero-shot validation + all 5 string-position pairs |
| `quick` | `Quick 16 Essential` | 16 marked `★` | Rapid `< 60 s` calibration covering silence, 6 open strings, 3 key anchors, soft/noise, 3 chord sizes (4/5/6-str), and 1 string pair |
| `silence` | `Silence (1)` | `1` | Room RMS floor & `400 × 25 Hz` noise bands |
| `open_strings` | `Open Strings (6)` | `2–7` | All 6 open strings (`E2, A2, D3, G3, B3, E4`) with full steel sustain |
| `fretboard_anchors` | `Fretboard Anchors (11)` | `8–18` | `MIDI 43..76` across all 6 strings up to fret 12 (max gap `<= 3–4` semitones, mapping $A_0$, $T(1,1)$, wound→plain transition, & $B(m, \text{fret})$) |
| `dynamics_noise` | `Dynamics & Noise (3)` | `19–21` | Soft finger pluck, hard pick strum, & negative palm-mute chuck + wound-string slide squeak |
| `chords` | `Essential Chords (10)` | `22–31` | 4/5/6-string open & barre chords (`Em, E, Am, A, C, G, D, Dm, F, B7`) testing muted bass & multi-octave doubles |
| `string_positions` | `Same-Pitch Strings (5)` | `32–36` | All 5 canonical adjacent-string unison pairs (`E2·f5, A2·f5, D3·f5, G3·f4, B3·f5`) |

### 5.3 Complete 36-Step Recording Table (`GUITAR_TRAINING_CURRICULUM`)

> **Notation**: `targetFrets` uses standard chord-diagram order `[E2, A2, D3, G3, B3, E4]` (`-1` = muted `X`, `0` = open `O`, `1..12` = fretted). `targetStrings` uses tab-order indices (`0=E4, 1=B3, 2=G3, 3=D3, 4=A2, 5=E2`). `★` marks the **Quick 16 Essential** subset (`quickEssential: true`).

| # | Step ID | Cat | ★ | Title & Fret Shape `[E2,A2,D3,G3,B3,E4]` | Target Strings (Tab) | Expected MIDI Array | Type / Dur | Player's-View Instruction | Acoustic Purpose |
| :---: | :--- | :--- | :-: | :--- | :--- | :--- | :---: | :--- | :--- |
| **1** | `gtr_step_01_silence` | `silence` | ★ | **Ambient Room Silence** `[-1,-1,-1,-1,-1,-1]` | `[]` | `[]` | `silence` · `3.0 s` | Hold your guitar still with hands resting lightly to stop open strings from humming; keep the room quiet for 3 seconds. | Measures room RMS (`median`, `p90`) & `400 × 25 Hz` noise floor above `58 Hz` (`48 Hz` Drop-D). |
| **2** | `gtr_step_02_open_e2` | `open_strings` | ★ | **Open String 6 — Low E (`E2`, 82.41 Hz)** `[0,-1,-1,-1,-1,-1]` | `[5]` | `[40]` | `pluck` · `2.8 s` | Pluck the thickest **Low E2** string (TOP row, closest to your chin) cleanly with a pick or thumb and let it ring fully. | Captures sub-$A_0$ weak-$h_1$ wound bass harmonics (`h1..h12`), open $B_0$, and long sustain. |
| **3** | `gtr_step_03_open_a2` | `open_strings` | ★ | **Open String 5 — `A2` (110.00 Hz)** `[-1,0,-1,-1,-1,-1]` | `[4]` | `[45]` | `pluck` · `2.8 s` | Pluck the open **A2** string (2nd row down from chin) cleanly and let it sustain without touching neighboring strings. | Anchors Helmholtz $A_0$ upper skirt (`110 Hz`) & serves as open reference for `A2·O` vs `E2·f5`. |
| **4** | `gtr_step_04_open_d3` | `open_strings` | ★ | **Open String 4 — `D3` (146.83 Hz)** `[-1,-1,0,-1,-1,-1]` | `[3]` | `[50]` | `pluck` · `2.8 s` | Pluck the open **D3** string (3rd row down from chin) cleanly and let it ring naturally. | Anchors mid-bass wound timbre between $A_0$ & $T(1,1)$ and open reference for `D3·O` vs `A2·f5`. |
| **5** | `gtr_step_05_open_g3` | `open_strings` | ★ | **Open String 3 — `G3` (196.00 Hz)** `[-1,-1,-1,0,-1,-1]` | `[2]` | `[55]` | `pluck` · `2.5 s` | Pluck the open **G3** string (4th row down — thinnest wound bronze string) cleanly and let it ring. | Sits directly on top-plate $T(1,1)$ (`175–210 Hz`) & anchors open `G3·O` vs `D3·f5`. |
| **6** | `gtr_step_06_open_b3` | `open_strings` | ★ | **Open String 2 — `B3` (246.94 Hz)** `[-1,-1,-1,-1,0,-1]` | `[1]` | `[59]` | `pluck` · `2.5 s` | Pluck the open **B3** string (5th row down — first plain steel string) cleanly and let it ring. | Captures wound→plain steel brightness shift & anchors open `B3·O` vs wound `G3·f4`. |
| **7** | `gtr_step_07_open_e4` | `open_strings` | ★ | **Open String 1 — High E (`E4`, 329.63 Hz)** `[-1,-1,-1,-1,-1,0]` | `[0]` | `[64]` | `pluck` · `2.5 s` | Pluck the thinnest **High E4** string (BOTTOM row, closest to the floor) cleanly and let it ring. | Captures plain steel treble spectrum (`h1..h12`) & anchors open `E4·O` vs `B3·f5`. |
| **8** | `gtr_step_08_fret_g2` | `fretboard_anchors` | ★ | **Fret Anchor: `G2` (`E2·f3`, 98.00 Hz)** `[3,-1,-1,-1,-1,-1]` | `[5]` | `[43]` | `pluck` · `2.4 s` | Fret the top **Low E** string at **Fret 3** (1st dot, Ring finger `3`), pluck cleanly, and hold steady. | Maps exact dreadnought Helmholtz $A_0$ resonance peak (`~98–105 Hz`) & open `G` chord root. |
| **9** | `gtr_step_09_fret_c3` | `fretboard_anchors` | | **Fret Anchor: `C3` (`A2·f3`, 130.81 Hz)** `[-1,3,-1,-1,-1,-1]` | `[4]` | `[48]` | `pluck` · `2.4 s` | Fret the **A-string** (2nd row) at **Fret 3** (Ring finger `3`), pluck once cleanly, and hold. | Maps wound `A2` fretted timbre, `C` chord bass root, and lower octave partner of `C4`. |
| **10** | `gtr_step_10_fret_e3` | `fretboard_anchors` | | **Fret Anchor: `E3` (`D3·f2`, 164.81 Hz)** `[-1,-1,2,-1,-1,-1]` | `[3]` | `[52]` | `pluck` · `2.2 s` | Fret the **D-string** (3rd row) at **Fret 2** (Middle finger `2`), pluck once cleanly, and hold. | Marks lower boundary of strong-$h_1$ regime (`MIDI 52`) & middle octave of `E2–E3–E4`. |
| **11** | `gtr_step_11_fret_f3` | `fretboard_anchors` | ★ | **Fret Anchor: `F3` (`D3·f3`, 174.61 Hz)** `[-1,-1,3,-1,-1,-1]` | `[3]` | `[53]` | `pluck` · `2.2 s` | Fret the **D-string** (3rd row) at **Fret 3** (Ring finger `3`), pluck firmly, and hold steady. | Samples lower half of top-plate monopole $T(1,1)$ (`175–210 Hz`) & inner voice of `F` barre. |
| **12** | `gtr_step_12_fret_a3` | `fretboard_anchors` | | **Fret Anchor: `A3` (`G3·f2`, 220.00 Hz)** `[-1,-1,-1,2,-1,-1]` | `[2]` | `[57]` | `pluck` · `2.2 s` | Fret the **G-string** (4th row) at **Fret 2** (Middle finger `2`), pluck cleanly, and hold. | Profiles fretted wound `G3` above $T(1,1)$ & octave partner of `A2` in `Am/A/D/Dm/B7`. |
| **13** | `gtr_step_13_fret_c4` | `fretboard_anchors` | | **Fret Anchor: `C4` (`B3·f1`, 261.63 Hz)** `[-1,-1,-1,-1,1,-1]` | `[1]` | `[60]` | `pluck` · `2.2 s` | Fret the **B-string** (5th row) at **Fret 1** (Index finger `1`), pluck cleanly, and hold. | Middle C on plain steel (`1st`-fret nut-tension intonation) & core voice of `C/Am/F`. |
| **14** | `gtr_step_14_fret_d4` | `fretboard_anchors` | | **Fret Anchor: `D4` (`B3·f3`, 293.66 Hz)** `[-1,-1,-1,-1,3,-1]` | `[1]` | `[62]` | `pluck` · `2.2 s` | Fret the **B-string** (5th row) at **Fret 3** (Ring finger `3`), pluck cleanly, and hold. | Plain steel `B3` mid-position anchor & octave partner of `D3` in `D/Dm`. |
| **15** | `gtr_step_15_fret_g4` | `fretboard_anchors` | | **Fret Anchor: `G4` (`E4·f3`, 392.00 Hz)** `[-1,-1,-1,-1,-1,3]` | `[0]` | `[67]` | `pluck` · `2.0 s` | Fret the bottom **High E** string at **Fret 3** (Ring finger `3`), pluck cleanly, and hold. | Samples cross-dipole $T(2,1)$ (`~390–430 Hz`) & top treble voice of `G` Major. |
| **16** | `gtr_step_16_fret_a4` | `fretboard_anchors` | | **Fret Anchor: `A4` (`E4·f5`, 440.00 Hz)** `[-1,-1,-1,-1,-1,5]` | `[0]` | `[69]` | `pluck` · `2.0 s` | Fret the bottom **High E** string at **Fret 5** (5th-fret dot, Index finger `1`), pluck clearly, and hold. | Concert `440 Hz` intonation anchor & mid-neck plain-steel stiffness $B$ curve. |
| **17** | `gtr_step_17_fret_cs5` | `fretboard_anchors` | | **Fret Anchor: `C#5` (`E4·f9`, 554.37 Hz)** `[-1,-1,-1,-1,-1,9]` | `[0]` | `[73]` | `pluck` · `2.0 s` | Fret the bottom **High E** string at **Fret 9** (9th-fret dot, Ring finger `3`), pluck firmly, and hold. | Upper-neck treble bridge (`69 → 73 → 76`) tracking rising `B` & shorter treble sustain. |
| **18** | `gtr_step_18_fret_e5` | `fretboard_anchors` | ★ | **Fret Anchor: High `E5` (`E4·f12`, 659.25 Hz)** `[-1,-1,-1,-1,-1,12]` | `[0]` | `[76]` | `pluck` · `2.0 s` | Fret the bottom **High E** string at **Fret 12** (double-dot octave marker), pluck cleanly, and hold. | Top boundary of 3-octave neck (`4×` open $B$, high-fret decay rate, octave verification). |
| **19** | `gtr_step_19_dyn_soft` | `dynamics_noise` | ★ | **Soft Finger Pluck (`p` — Open `A2`)** `[-1,0,-1,-1,-1,-1]` | `[4]` | `[45]` | `pluck` (`soft`) · `2.5 s` | Pluck the open **A2** string (2nd row down) **very softly** with the flesh of your thumb; let it ring gently. | Sets low-dynamic RMS floor so delicate acoustic fingerpicking is never dropped. |
| **20** | `gtr_step_20_dyn_hard` | `dynamics_noise` | | **Hard Pick Strum (`f` — Open `E` Major)** `[0,2,2,1,0,0]` | `[5,4,3,2,1,0]` | `[40,47,52,56,59,64]` | `down_strum` (`loud`) · `2.8 s` | Hold **E Major `[0,2,2,1,0,0]`** and play one strong, energetic pick down-strum across all 6 strings; let it ring. | Profiles loud metallic pick transient, strong bass compression, & `+8..18¢` sharp steel bend. |
| **21** | `gtr_step_21_noise_mute_slide` | `dynamics_noise` | ★ | **Negative Noise: Palm-Mute Chuck & Fret Slide** `[-1,-1,-1,-1,-1,-1]` | `[]` | `[]` | `noise_negative` · `2.6 s` | Lightly mute all 6 strings with your fretting hand, play **2 muted rhythmic pick "chucks"**, then slide a finger slowly along the wound Low E & A strings (no pitched note). | Calibrates Stage-3 `pluckFlatnessGate` & `squeakLowBandRatioMin` (`2–5 kHz`) for **0 false positives**. |
| **22** | `gtr_step_22_chord_em` | `chords` | ★ | **E Minor (`Em`) — 6-String Down-Strum** `[0,2,2,0,0,0]` | `[5,4,3,2,1,0]` | `[40,47,52,55,59,64]` | `down_strum` · `2.8 s` | Hold **Em** (`A2` Fret 2, `D3` Fret 2; other 4 strings open) and sweep smoothly down all **6 strings** (`E2 → E4`). | Validates 6-string triple-octave `E2+E3+E4` & double-octave `B2+B3` preservation. |
| **23** | `gtr_step_23_chord_e` | `chords` | | **E Major (`E`) — 6-String Down-Strum** `[0,2,2,1,0,0]` | `[5,4,3,2,1,0]` | `[40,47,52,56,59,64]` | `down_strum` · `2.8 s` | Hold **E Major** (`A2` f2, `D3` f2, `G3` f1; `E2, B3, E4` open) and sweep down all **6 strings**; let it ring. | Tests `G#3 (56)` vs `G3 (55)` major/minor semitone precision inside full 6-string voicing. |
| **24** | `gtr_step_24_chord_am` | `chords` | | **A Minor (`Am`) — 5-String Down-Strum** `[-1,0,2,2,1,0]` | `[4,3,2,1,0]` | `[45,52,57,60,64]` | `down_strum` · `2.8 s` | Hold **Am** (`D3` f2, `G3` f2, `B3` f1; `A2 & E4` open; **skip/mute top Low E2** `X`) and strum from **A2 down to E4** (5 strings). | Tests 5-string muted-`E2` discipline + `A2/A3` & `E3/E4` octaves + `E4 = A2+19`. |
| **25** | `gtr_step_25_chord_a` | `chords` | | **A Major (`A`) — 5-String Down-Strum** `[-1,0,2,2,2,0]` | `[4,3,2,1,0]` | `[45,52,57,61,64]` | `down_strum` · `2.8 s` | Hold **A Major** (`D3, G3, B3` all at Fret 2; `A2 & E4` open; **skip Low E2** `X`) and strum 5 strings `A2 → E4`. | Verifies `C#4 (61)` vs `C4 (60)` tight cluster separation against `Am`. |
| **26** | `gtr_step_26_chord_c` | `chords` | ★ | **C Major (`C`) — 5-String Down-Strum** `[-1,3,2,0,1,0]` | `[4,3,2,1,0]` | `[48,52,55,60,64]` | `down_strum` · `2.8 s` | Hold **C Major** (`A2` f3, `D3` f2, `G3` open, `B3` f1, `E4` open; **skip Low E2** `X`) and strum 5 strings `A2 → E4`. | Core 5-string cowboy chord with `C3+C4` & `E3+E4` octaves and muted Low `E2`. |
| **27** | `gtr_step_27_chord_g` | `chords` | | **G Major (`G`) — 6-String Down-Strum** `[3,2,0,0,0,3]` | `[5,4,3,2,1,0]` | `[43,47,50,55,59,67]` | `down_strum` · `2.8 s` | Hold **G Major** (`E2` f3, `A2` f2, `D3/G3/B3` open, `E4` f3) and sweep all **6 strings** (`E2 → E4`); let ring. | Tests triple-octave `G2+G3+G4` + `B2+B3` under strong Helmholtz `G2` resonance. |
| **28** | `gtr_step_28_chord_d` | `chords` | ★ | **D Major (`D`) — 4-String Down-Strum** `[-1,-1,0,2,3,2]` | `[3,2,1,0]` | `[50,57,62,66]` | `down_strum` · `2.6 s` | Hold **D Major** (`D3` open, `G3` f2, `B3` f3, `E4` f2; **skip Low E2 & A2** `X X`) and strum only the bottom **4 strings** (`D3 → E4`). | Validates 4-string treble-chord bass discipline (zero phantom `E2`/`A2` sub-octaves) & `D3+D4`. |
| **29** | `gtr_step_29_chord_dm` | `chords` | | **D Minor (`Dm`) — 4-String Up-Strum** `[-1,-1,0,2,3,1]` | `[0,1,2,3]` | `[50,57,62,65]` | `up_strum` · `2.6 s` | Hold **Dm** (`D3` open, `G3` f2, `B3` f3, `E4` f1; **skip E2 & A2** `X X`) and sweep an **UP-strum** from **E4 up to D3** (4 strings). | Validates reversed **up-strum** stagger (`F4` first → `D3` last) & `F4` vs `F#4` vs `D`. |
| **30** | `gtr_step_30_chord_f` | `chords` | | **F Major Barre (`F`) — Slow Rolled 6-String Strum** `[1,3,3,2,1,1]` | `[5,4,3,2,1,0]` | `[41,48,53,57,60,65]` | `arpeggio` · `3.0 s` | Hold **F Major Barre** (Index `1` across all 6 strings at Fret 1, `A2/D3` f3, `G3` f2) and **roll slowly** across all 6 strings (`~110 ms` sweep). | Stress-tests `145 ms` strum-aggregation window, full 6-string barre intonation, & triple-octave `F2+F3+F4`. |
| **31** | `gtr_step_31_chord_b7` | `chords` | | **B7 Dominant — 5-String Down-Strum** `[-1,2,1,2,0,2]` | `[4,3,2,1,0]` | `[47,51,57,59,66]` | `down_strum` · `2.8 s` | Hold **B7** (`A2` f2, `D3` f1, `G3` f2, `B3` open, `E4` f2; **skip Low E2** `X`) and strum 5 strings `A2 → E4`. | Validates 4-pitch-class dominant 7th chord (`B, D#, F#, A`), `B2+B3` octave, & `B2+19 = F#4`. |
| **32** | `gtr_step_32_e2_fret5_a2` | `string_positions` | | **Same-Pitch `A2`: Low E-String, Fret 5 (`E2·f5`)** `[5,-1,-1,-1,-1,-1]` | `[5]` | `[45]` | `pluck` · `2.4 s` | Press the top **Low E2** string (1st row from chin) at **Fret 5** (dot marker) and pluck **ONLY** the Low E string — do not touch open A2. | Calibrates thicker fretted `E2·f5` vs. Open `A2·O` (Step 3) for MIDI `45` string ID. |
| **33** | `gtr_step_33_a2_fret5_d3` | `string_positions` | | **Same-Pitch `D3`: A-String, Fret 5 (`A2·f5`)** `[-1,5,-1,-1,-1,-1]` | `[4]` | `[50]` | `pluck` · `2.4 s` | Press the **A-string** (2nd row from chin) at **Fret 5** (dot marker) and pluck **ONLY** the A-string — do not touch open D3. | Calibrates fretted `A2·f5` vs. Open `D3·O` (Step 4) for MIDI `50` string ID. |
| **34** | `gtr_step_34_d3_fret5_g3` | `string_positions` | | **Same-Pitch `G3`: D-String, Fret 5 (`D3·f5`)** `[-1,-1,5,-1,-1,-1]` | `[3]` | `[55]` | `pluck` · `2.4 s` | Press the **D-string** (3rd row from chin) at **Fret 5** (dot marker) and pluck **ONLY** the D-string — do not touch open G3. | Calibrates fretted `D3·f5` vs. Open `G3·O` (Step 5) for MIDI `55` string ID. |
| **35** | `gtr_step_35_g3_fret4_b3` | `string_positions` | ★ | **Same-Pitch `B3`: G-String, Fret 4 (`G3·f4`)** `[-1,-1,-1,4,-1,-1]` | `[2]` | `[59]` | `pluck` · `2.4 s` | Press the **G-string** (4th row from chin — thinnest wound string) at **Fret 4** and pluck **ONLY** the G-string — do not touch open B3. | Calibrates **wound bronze `G3·f4` vs. plain steel `B3·O`** (Step 6) for MIDI `59` string ID. |
| **36** | `gtr_step_36_b3_fret5_e4` | `string_positions` | | **Same-Pitch `E4`: B-String, Fret 5 (`B3·f5`)** `[-1,-1,-1,-1,5,-1]` | `[1]` | `[64]` | `pluck` · `2.4 s` | Press the **B-string** (5th row from chin) at **Fret 5** (dot marker) and pluck **ONLY** the B-string — do not touch open High E4. | Calibrates fretted `B3·f5` vs. Open `E4·O` (Step 7) for MIDI `64` string ID. |

### 5.4 Step Object Contract (`js/trainer/guitar_curriculum.js`)

Every entry in `GUITAR_TRAINING_CURRICULUM` matches `UKULELE_TRAINING_CURRICULUM`'s exact contract so `SoundCollectionTrainer` and `DatasetStorage("guitar")` work seamlessly with zero special-case hacks:

- Exports: `GUITAR_SPEC`, `GUITAR_TRAINING_CURRICULUM`, `GUITAR_CATEGORIES`, plus backward-compatible aliases `GUITAR_DATASET_CATEGORIES`, `DATASET_STEPS`, `CATEGORIES`.
- Each step carries: `{ id, order, category, categoryLabel, title, subtitle, targetStrings, targetFrets, expectedMidis, strumType, durationSec, recordDurationSec, instructions, instruction, targetNotes: [{ midi, name, freq, string, fret, finger, clef }], tip, quickEssential }` plus optional `chordSymbol`, `expectedDynamic`, and `barre`.
- Clef assignment on `targetNotes`: `midi < 60 ? "bass" : "treble"` (or `"treble"` uniformly for tab notes — note `targetNotes.string` is always in tab order `0=E4 .. 5=E2`, while `targetFrets` is always in chord-diagram `[E2, A2, D3, G3, B3, E4]` order).

---

## 6. Target Benchmark & Verification Acceptance Criteria (Wave 2 Builders)

When `scripts/calibrate_guitar.py --synthetic-benchmark` runs against an out-of-distribution steel-string dreadnought physical synthesizer ($A_0 = 104\text{ Hz}$, $T(1,1) = 196\text{ Hz}$, weak-$h_1$ `E2`/`F2`/`G2`, `14` metallic partials, `14 ms` bright pick click, `+4..+16¢` steel tension bend, `45–125 ms` down/up/rolled 4/5/6-string strums, `2.6–4.4 kHz` finger-slide squeak + palm-mute chucks in Step 21, and pink room noise + 60 Hz hum):

| Metric | Target Threshold |
| :--- | :---: |
| **Silence & Negative Noise False Positives (`Steps 1 & 21`)** | **`0` FP** (both Blind & Hybrid) |
| **Single-Note Anchors Strict LOOCV (`Steps 2–18`, `17/17`)** | **`>= 95%` Blind F1 / `100%` Hybrid F1** (`0` octave errors on `E2`/`A2`) |
| **Unseen 4/5/6-String Chords Zero-Shot (`Steps 22–31`, `10/10`)** | **`>= 92%` Blind F1 / `>= 98%` Hybrid F1** (`10/10` unified single-burst strums, `0` muted-bass FP on `D/Dm/Am/A/C/B7`, true octave doubles preserved!) |
| **Chord Symbol Accuracy (`Em, E, Am, A, C, G, D, Dm, F, B7`)** | **`10/10 (100%)`** |
| **Same-Pitch String Classification (`Steps 32–36` vs Open `3–7`)** | **`10/10 (100%)` steady-state & `>= 9/10` Frame-1** (with `G3·f4` vs `B3·O` at `100%`) |
| **`GuitarTunerEngine` Weak-$h_1$ `E2` & Drop-D `D2` Accuracy** | **`< 0.5¢` MAE**, **`0` octave-up errors** even with `h1 = 0%` (missing fundamental), `6/6` string lock verified |
| **Browser ↔ Python ↔ Android Kotlin Parity** | 1:1 schema, constants (`WIN_SIZE=4096, FFT_SIZE=8192, HOP_SIZE=1024, NUM_HARMONICS=12, MIN_MIDI=38, MAX_MIDI=79, STRUM_WINDOW_MS=145, HPF_STANDARD=58, HPF_DROPD=48`), and `/api/dataset/guitar/*` REST routes |
