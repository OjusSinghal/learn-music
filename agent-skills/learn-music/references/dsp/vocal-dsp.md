> [SKILL.md](../../SKILL.md) / [DSP Playbook](./README.md) / **Vocal DSP**

# Hindustani Classical Vocal Acoustics, 6-Stage Pitch DSP & 18-Step Calibration (`js/audio/vocal_detector.js`)

*(Full vocal acoustics study, 22-Shruti tables & math in repo: `docs/dsp/vocal/README.md`.)*

## 1. Acoustic Physics of Hindustani Singing (Male & Female Voices)
1. **Movable Tonic (`Sa`) & Voice Operating Ranges**:
   - **Male (`voiceType: "male"`)**: Default `Sa = C#3` (Kali 1, MIDI `49`, `138.59 Hz`), operational compass `G2–G4` (`98–392 Hz`), detector search `72–580 Hz` (`MIDI 38..74`), Web Audio HPF `65 Hz`, in-detector bandpass `68–2400 Hz`.
   - **Female (`voiceType: "female"`)**: Default `Sa = G#3` (Kali 4, MIDI `56`, `207.65 Hz`), operational compass `D3–G5` (`147–784 Hz`), detector search `128–1080 Hz` (`MIDI 48..84`), Web Audio HPF `118 Hz`, in-detector bandpass `120–3800 Hz`.
   - **Auto / Wide (`voiceType: "auto"`)**: `72–1080 Hz` (`MIDI 38..84`), HPF `65 Hz`, bandpass `68–3800 Hz`.
2. **Dual Formant Octave-Error Traps**:
   - **Trap 1 (Weak-$h_1$ Formant Octave-Up, `f0 → 2 f0`)**: On low chest `/a/, /i/, /u/` (e.g., Male `G2 = 98 Hz`), $F_1$ amplifies $h_2/h_4$ by `+10..16 dB` over $h_1$.
   - **Trap 2 (Soprano Pure Head-Voice Sub-Octave, `f0 → f0/2`)**: On high Female `/u/` (e.g., `F5 = 698.5 Hz`, $h_2 < -18\text{ dB}$), both $\tau$ and $2\tau$ yield near-zero CMNDF.
3. **5-Limit Just Intonation (`default: "just"`) vs `12-TET` & 22 Shrutis**: Canonical JI ratios relative to `Sa`: `1/1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8` + `SHRUTI_22` telemetry.

## 2. Production 6-Stage Real-Time `VocalPitchDetector` Pipeline (`< 0.9 ms` / hop)
1. Voice-adaptive 2nd-order Butterworth bandpass (`68–2400 Hz` Male / `120–3800 Hz` Female) on trailing `2048`-sample sub-frame + dual RMS gate (`baseRmsGate = 0.0060`, calibrated floor `>= 0.0055`).
2. Voiced/Unvoiced consonant & breath pre-gate (`ZCR`, `SFM`, `LHR`, `SC`).
3. `4096`-pt Wiener–Khinchin dual MPM NSDF + unbiased pYIN `Beta(2, 18)` CMNDF + Boersma (1993) window-compensated drone-subtracted ACF.
4. `8192`-pt Blackman-Harris Formant-Invariant Log-Harmonic Summation (`LHS`) & narrowband `±22¢` Tanpura comb immunity solving both Trap 1 & Trap 2.
5. Sparse Causal Online HMM (`0`-frame lookahead, `voicingProb >= 0.58 && clarity >= 0.52`).
6. 12-Frame Vibrato/Andolan Center-Pitch Estimator, ornament classifier (`steady|vibrato|andolan|meend|gamak`), 12-Swara JI/12-TET + 22-Shruti mapper, and `±55¢` hysteresis onset emitter.

### Verified Synthetic Ablation (`calibrate_vocal.py --synthetic-benchmark`)
| Vocal Pitch Model | `RPA@50¢` | `RPA@25¢` | `OER` | `VFA` | Vibrato MAE | Silence FP | Tanpura Idle FP |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Raw Time-Domain YIN | `93.93%` | `93.93%` | `6.07%` | `3.92%` | `21.0¢` | `0` | `4` |
| 2. Standard MPM / NSDF | `94.22%` | `94.22%` | `5.78%` | `1.96%` | `21.0¢` | `0` | `2` |
| 3. NSDF + CMNDF + LHS (No HMM / Drone Sub) | `100.00%` | `100.00%` | `0.00%` | `3.92%` | `21.0¢` | `0` | `4` |
| **4. Proposed 6-Stage `VocalPitchDetector` (Blind & Hybrid)** | **`100.00%`** | **`100.00%`** | **`0.00%`** | **`0.00%`** | **`6.6¢`** (`2.5–3.4¢` JS) | **`0`** | **`0`** |

## 3. 18-Step (Quick 8 Essential) Vocal Calibration Formulas (`js/trainer/vocal_curriculum.js`)
- Voice classification: $M = 0.50 R + 0.30 L + 0.20 (H - 12) \le 52.5 \implies \text{"male"}$ (else `"female"`).
- Recommended Tonic `Sa`: $\text{rawSa} = 0.45 (L + 5) + 0.35 R + 0.20 (H - 14)$, clamped Male `[47..53]` / Female `[53..61]`.

---

[↑ DSP Playbook](./README.md) · [← Guitar DSP](./guitar-dsp.md) · [Latency & Evaluator →](./latency-and-evaluator.md)
