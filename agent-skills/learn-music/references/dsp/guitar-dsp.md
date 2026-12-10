> [SKILL.md](../../SKILL.md) / [DSP Playbook](./README.md) / **Guitar DSP**

# Steel-String Acoustic Guitar Profile, 7-Stage DSP & 3+3 Tuner (`js/audio/guitar_detector.js`)

*(Full dreadnought/OM physics study, schema & 36-step protocol in repo: `docs/dsp/guitar/README.md`.)*

## 1. Acoustic Physics of Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`, MIDI `40..76`, Drop-D `D2=38`)
1. **Dreadnought / OM Body Resonances & Sub-$A_0$ Weak Fundamental**:
   - Helmholtz soundhole mode $A_0 \approx 95\text{–}115\text{ Hz}$ (peaks near `G2–A2`) and main top-plate monopole $T(1,1) \approx 175\text{–}210\text{ Hz}$ (peaks near `F3–G#3`).
   - Low `E2 (82.41 Hz)` and Drop-D `D2 (73.42 Hz)` fall **below $A_0$**, causing severe dipole air-cancellation of $h_1$ (`0%–18%` of $h_2/h_3$) — naive pitch pickers jump up an octave to `E3`/`D3`.
2. **Wound Phosphor-Bronze Bass (`E2, A2, D3, G3`) vs. Plain Steel Treble (`B3, E4`)**: Crisp `G3 → B3` timbral boundary; rich `12–16` harmonics up to `10.5 kHz`; long `2.2–6.0 s` steel sustain; metallic pick transient (`1.8–6.8 kHz`) and wound-string finger-slide squeaks (`2.0–5.0 kHz`, very low sub-`1.2 kHz` energy).
3. **Multi-Octave 4/5/6-String Chord Doublings & Strum Sweeps (`35–145 ms`)**: Open & barre chords deliberately double octaves (`Em/E`: `E2+E3+E4` & `B2+B3`; `G`: `G2+G3+G4`; `F`: `F2+F3+F4` & `C3+C4`) while muting unused bass strings (`Am/A/C/B7` mute `E2`; `D/Dm` mute `E2, A2`).
4. **5 Canonical Same-Pitch Adjacent-String Unison Pairs**: `E2·f5 = A2·O [45]`, `A2·f5 = D3·O [50]`, `D3·f5 = G3·O [55]`, `G3·f4 = B3·O [59]`, `B3·f5 = E4·O [64]`. Features normalize harmonics against **`pRef = max(p1, p2)`** (`r2..r5`, `h3/h2`, `h4/h2`, `h5/h3`, stiffness $B$).

## 2. Steel-String Guitar 7-Stage Polyphonic Pipeline (`scripts/calibrate_guitar.py`)
1. **Stage 1 — Tuning-Adaptive HPF & Right-Edge Attack Gate**: `58.0 Hz` Standard / `48.0 Hz` Drop-D & alt tunings (`mic.js` + detector); dual `rawRMS` & Blackman-Harris `winRMS` gate (`windowEdgeRatioGate = 0.70`, `baseRmsGate = 0.0062`).
2. **Stage 2 — `8192`-pt Blackman-Harris FFT (`4096/1024`) & Noise Subtraction**: `400 × 25 Hz` room floor subtraction (`<= 10.5 kHz`, `12` harmonics, `MIDI 38..79` = `42` templates).
3. **Stage 3 — Metallic Chuck & Wound-String Slide-Squeak Rejection**: Rejects palm-muted chucks (`SFM > 0.46`) and finger-slide squeaks (`lowBandRatio < 0.08`, `squeakLowBandRatioMin = 0.08`).
4. **Stage 4 — Weak-$h_1$-Safe Candidate Peak Gate & Sub-Cent Tuner**:
   - Bass `MIDI 38..51`: allows weak/absent $h_1$ via `{h1, h3, h5, h7}` odd-harmonic prominence + Major-Triad sub-octave trap guard.
   - Mid/Treble `MIDI >= 52`: requires direct `h1` peak + asymmetric `[-30¢, +40¢]` tension-bend tolerance.
5. **Stage 5 — Multi-Octave-Preserving 6-String KL-NMF (24 iters)**: `maxVoices = 6`, adjacent-semitone skirt guard, dual-ratio octave residual (`rho1 >= 1.58 || rho2 >= 1.78`) preserving genuine octave doubles while pruning phantom harmonics.
6. **Stage 6 — `145 ms` Persistence-Verified Strum-Aggregation & Non-Falling Flux Attack Guard**: Mirrors Ukulele's non-falling `winRms >= prevWinRms * 0.985` guard on flux-driven `isPluckAttack` (improving unified single-event chord strums `7/10 → 8/10`); unifies 4/5/6-string down-, up-, and slow-rolled barre strums within `145 ms` and bypasses immediately (`21.3 ms` latency) for single-note melody steps.
7. **Stage 7 — 5-Pair `stringProfiles` Classifier (Frozen Early-Attack EMA) & `identifyGuitarChord()`**: Classifies all 5 pairs (`45/50/55/59/64`) using `pRef = max(p1, p2)` and freezes EMA after early attack (`count >= 12` or energy drop).

### Verified OOD Synthetic Ablation (`calibrate_guitar.py --synthetic-benchmark`)
| Model (`31` Core Eval Steps) | Overall F1 | Exact | Single-Note (`17`) | 4/5/6-Str Chords (`10`) | Symbols | OctErr | Silence/Squeak/Chuck FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Monophonic YIN | `48.08%` | — | — | — | — | — | `0` |
| 2. Raw FFT Peak Picking | `60.08%` | — | — | — | — | `49` | — |
| 3. Naive Uncalibrated NMF | `53.70%` | — | — | — | — | — | — |
| **4. 7-Stage Guitar KL-NMF + Strum-Agg (Blind)** | **`98.67%`** | **`29/31`** | **`100.00%` (`17/17`)** | **`98.04%` (`8/10`)** | **`10/10`** | **`0`** | **`0 / 0 / 0`** |
| **5. 7-Stage Guitar KL-NMF + Strum-Agg (Hybrid)** | **`100.00%`** | **`31/31`** | **`100.00%` (`17/17`)** | **`100.00%` (`10/10`)** | **`10/10`** | **`0`** | **`0 / 0 / 0`** |

- Tuner MAE **`1.07¢`**, single-note latency **`21.3 ms`**, unified single-event strums **`8/10`**, `0` muted-bass FP, missing-$h_1$ stress (`E2`/`A2`/`Drop-D D2`) **`3/3 PASS`**, all 5 string-position pairs **`10/10` Frame-1 & Steady-State**. Headless JS matches (`97.1%` Blind / `100.0%` Hybrid chords, `10/10` symbols & string positions).

## 3. Dedicated Precision Guitar Tuner DSP (`js/guitar/tuner_dsp.js` — `GuitarTunerEngine`)
- `mic.setTunerMode(true)` sets live HPF to **`48 Hz`** when `instrument === "guitar"` (keeping **`95 Hz`** for Ukulele!) across **`55–1200 Hz` (`A1..D6`)** covering **6 presets** (*Standard EADGBE*, *Drop D*, *Half-Step Down Eb*, *DADGAD*, *Open G*, *Open D*) + Chromatic + `A4 (430–450 Hz)`.
- `48–3200 Hz` 2nd-order Butterworth bandpass + `8192`-pt Wiener–Khinchin NSDF/CMNDF (`Float32Array(2048)` lag buffers safe up to `96 kHz`) + `{h1,h3,h5,h7}` odd-harmonic prominence sub-octave verifier + `550 ms` `±5¢` hold-to-lock.
- **Verified**: `0% h1` `E2` MAE **`0.201¢`**, `0% h1` Drop-D `D2` MAE **`0.168¢`** @ `48 kHz` / **`0.344¢`** @ `96 kHz` (`0` oct err), `E4` **`0.090¢`**, `6/6` hold-to-lock, `0` silence FP.

## 4. 36-Step (Quick 16 Essential) Calibration Protocol (`js/trainer/guitar_curriculum.js`)
- Step `1` Room Silence; Steps `2–7` All 6 Open Strings (`E2..E4`, `2.5–2.8 s`); Steps `8–18` Fretboard Anchors (`F2..E5` fret 12); Steps `19–21` Dynamics + Muted Chuck/Slide-Squeak negative gate; Steps `22–31` 10 Essential Open & Barre Chords (`Em, E, Am, A, C, G, D, Dm [up], F [rolled barre], B7`); Steps `32–36` All 5 Same-Pitch Pairs (`45/50/55/59/64`).
- **Quick 16 Essential**: Silence + 6 Open Strings + 4 Anchors + Step 21 Negative Gate + `Em`/`C`/`D` + `E2·f5`.

---

[↑ DSP Playbook](./README.md) · [← Ukulele DSP](./ukulele-dsp.md) · [Vocal DSP →](./vocal-dsp.md)
