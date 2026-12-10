> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Vocal DSP](./README.md)

# Hindustani Vocal DSP — Quantitative Benchmark & Synthetic Ablation

## 4. Quantitative Benchmark & Synthetic Ablation Plan (`scripts/calibrate_vocal.py`)

Because `/usr/bin/python3` (Python 3.9) has **no `numpy` or `scipy`**, `scripts/calibrate_vocal.py` implements an out-of-distribution **pure-stdlib Source–Filter Male + Female Vocal Synthesizer** (`math`, `cmath`, `random`, `struct`, `wave`, `json`) to benchmark all candidate pitch detectors reproducibly before and after real-voice calibration.

### 4.1 Pure-Python Source–Filter Vocal Synthesizer Architecture

1. **Glottal Pulse-Train Source (`_synth_glottal_source`)**:
   - Instantaneous phase integration $\phi[n] = \phi[n-1] + \frac{2\pi f_0[n]}{f_s}$ (supporting arbitrary vibrato $f_0(t) = f_{\text{base}} \cdot 2^{(A_{\text{vib}} \sin(2\pi f_{\text{vib}} t))/1200}$, *andolan*, *gamak*, and continuous sigmoidal *meend* glides!).
   - Sum $h = 1..16$ harmonics with realistic glottal spectral tilt $a_h = h^{-\alpha}$ ($\alpha = 1.25$ chest / `1.65` head voice), `±0.4%` cycle-to-cycle micro-jitter, `±2%` shimmer, and `-26 dB` breathy aspiration noise.
2. **3-Formant Cascade Biquad Resonator Filter (`_apply_formant_tract`)**:
   - Filters the glottal source through 3 cascaded 2nd-order digital resonator poles ($F_1, B_1; F_2, B_2; F_3, B_3$):
     $$r_k = e^{-\pi B_k / f_s}, \qquad a_{1,k} = -2 r_k \cos\!\left(\frac{2\pi F_k}{f_s}\right), \qquad a_{2,k} = r_k^2$$
     $$y_k[n] = (1 - r_k) x[n] - a_{1,k} y_k[n-1] - a_{2,k} y_k[n-2]$$
   - Parameterized separately for **Male** (`/a/: 730/1090/2440`, `/i/: 270/2290/3010`, `/u/: 300/870/2240`, `/e/: 530/1840/2480`) and **Female** (`/a/: 850/1220/2810`, `/i/: 310/2790/3310`, `/u/: 370/950/2670`, `/e/: 610/2330/2990`) with bandwidths $B_1=75\text{ Hz}, B_2=110\text{ Hz}, B_3=160\text{ Hz}$, plus lip radiation pre-emphasis $y_{\text{rad}}[n] = y[n] - 0.94 y[n-1]$ (`+6 dB/oct` radiation boost that naturally creates strong formant dominance over $h_1$!).
3. **Consonant, Breath & Speaker-Mode Tanpura Bleed Mixers**:
   - Prepends `55 ms` high-passed `/s/` sibilant (`3.8–8.5 kHz`), `20 ms` `/p/` burst, `40 ms` `/dh/` aspiration, or `350 ms` room breath noise; adds pink room noise (`RMS ≈ 0.0014`) + `60 Hz` mains hum; optionally overlays a synthetic **4-string *jawari* Tanpura drone** (`Pa_low, Sa, Sa, Sa_low` with rich $h_1..h_{12}$ slow-beating harmonics) at `-6 dB` and `-12 dB` SNR!

### 4.2 10-Slice Male + Female Synthetic Benchmark Suite (`--synthetic-benchmark`)

| Slice # | Test Category | Voice / Conditions | Ground-Truth Challenge Tested |
| :---: | :--- | :--- | :--- |
| 1 | **Room Silence** | Pink ambient + `60 Hz` hum (`2.0 s`) | Silence FP (`0` required) |
| 2 | **Male Vowels (Mandra → Taar)** | `Sa = C#3 (138.6 Hz)`, `G2..E4`, vowels `/a, e, i, o, u/` | Full male compass & vowel formant shifts |
| 3 | **Female Vowels (Mandra → Taar)** | `Sa = G#3 (207.7 Hz)`, `D3..G5`, vowels `/a, e, i, o, u/` | Full female compass & high head register |
| 4 | **Extreme Weak-$h_1$ Formant Trap** | Male `G2 (98 Hz)` & `C3 (130.8 Hz)` with $h_2/h_1 = +16\text{ dB}$ | Octave-up (`2 f0`) resistance (Trap 1) |
| 5 | **Soprano Pure Head-Voice Trap** | Female `F5 (698.5 Hz)` & `G5 (784 Hz)` `/u/` ($h_2 < -18\text{ dB}$) | Sub-octave (`f0/2`) resistance (Trap 2) |
| 6 | **Octave Leaps (`Sa → Sa' → Sa`)** | Male `C#3 ↔ C#4`, Female `G#3 ↔ G#4` (`300 ms` hold) | Confirms HMM octave guard allows real leaps in `<= 45 ms` |
| 7 | **Vibrato & *Andolan*** | `±35¢ @ 5.8 Hz` vibrato; `±60¢ @ 2.4 Hz` *andolan* (Male & Female) | Vibrato-center MAE (`<= 4¢`) & steady swara lock |
| 8 | **Continuous *Meend* Glides** | `Sa → Pa` (`+702¢` / `450 ms`), `Ga → Sa` (`-386¢` / `350 ms`) | Frame-by-frame RPA during glide + `0` spurious passing-tone onsets |
| 9 | **Consonants, Breaths & *Gamak*** | `/s/Sa`, `/p/Pa`, `/dh/Dha`, inhalations + `±140¢ @ 6.5 Hz` *gamak* | Voicing False Alarm (`VFA <= 2%`) & Voicing Recall (`VR >= 97%`) |
| 10 | **Speaker-Mode Tanpura Bleed** | Idle Tanpura alone + Voice singing `Sa`, `Ga (5/4)`, `Ma# (45/32)`, `Pa` over `-8 dB` Tanpura | `0` idle Tanpura FP + `>= 95%` RPA on BOTH `Sa/Pa` and non-drone swaras |

### 4.3 Ablation Models & Quantitative Acceptance Targets

`scripts/calibrate_vocal.py --synthetic-benchmark` runs 5 pure-Python detectors side-by-side on identical audio frames using standard MIREX vocal metrics (`RPA@50¢`, `RPA@25¢`, `RCA`, Gross Octave Error Rate `OER`, Voicing False Alarm `VFA`, Voicing Recall `VR`, Vibrato Center MAE, Silence/Tanpura FP):

| Model in Ablation (`calibrate_vocal.py`) | Expected `RPA@50¢` | Expected `OER` | Expected `VFA` | Expected Tanpura Idle FP | Role in Ablation |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **1. Raw Time-Domain YIN** (`pitch.js` style) | `~74–80%` | `~12–18%` | `~15%` | High (`> 90%`) | Baseline showing why naive YIN fails formants & drone |
| **2. Standard MPM / NSDF** ($k = 0.93$) | `~82–86%` | `~8–12%` | `~8%` | High (`> 85%`) | Shows Trap 1 weak-$h_1$ octave-up failures |
| **3. NSDF + CMNDF + LHS Octave Verifier** (no HMM/drone) | `~92–95%` | `~1.5–2.5%` | `~3%` | High (`> 80%`) | Quantifies gain of Stage 4 formant-invariant LHS |
| **4. Proposed 6-Stage `VocalPitchDetector` (Blind)** | **`>= 97.0%`** | **`<= 1.0%`** | **`<= 2.0%`** | **`0`** | Primary production target (`RPA@25¢ >= 94%`, Vib MAE `<= 4¢`) |
| **5. Proposed 6-Stage `VocalPitchDetector` (Score-Informed)** | **`>= 98.5%`** | **`<= 0.4%`** | **`<= 1.5%`** | **`0`** | Live Studio mode with soft `expectedMidis` prior |

---

---

[↑ Section Hub](./README.md) · [← 6-Stage Pipeline](./pipeline-6-stage.md) · [JS API, Profile & 18-Step Protocol →](./api-profile-and-protocol.md)
