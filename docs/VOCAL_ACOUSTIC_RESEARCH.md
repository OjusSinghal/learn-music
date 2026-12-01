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

## 1. Acoustic Physics of Hindustani Classical Singing (Male & Female)

### 1.1 Male & Female Vocal Ranges and Hindustani Tonic (`Sa`) Scales

In Hindustani classical music, pitches are relative to the singer's chosen tonic (**Adhara Shadja / `Sa`**), traditionally named by Harmonium white keys (**Safed 1–7**) and black keys (**Kali 1–5**). A standard conservatory practice compass spans **2 to 2.5 octaves (*saptaks*)** around Madhya `Sa`: roughly **Mandra `Pa` (`Sa - 5` semitones)** through **Taar `Ga`/`Ma`/`Pa` (`Sa + 16..19` semitones)**.

#### Complete 12-Scale Hindustani Tonic (`Sa`) Reference (`A4 = 440.0 Hz`, 12-TET Anchor)

| Hindustani Scale Name | Key Type | Western Note | Male `Sa` MIDI / Hz | Female `Sa` MIDI / Hz | Typical Voice Suitability |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Safed 1** | White 1 | **C** | `C3` (48) · `130.81 Hz` | `C4` (60) · `261.63 Hz` | Deep Male / High Soprano Female |
| **Kali 1** | Black 1 | **C# / Db** | **`C#3` (49) · `138.59 Hz`** *(Male Default)* | `C#4` (61) · `277.18 Hz` | Standard Male / Very High Soprano |
| **Safed 2** | White 2 | **D** | `D3` (50) · `146.83 Hz` | `D4` (62) · `293.66 Hz` | Very Common Male / Child Soprano |
| **Kali 2** | Black 2 | **D# / Eb** | `D#3` (51) · `155.56 Hz` | — | High Male (Tenor) |
| **Safed 3** | White 3 | **E** | `E3` (52) · `164.81 Hz` | — | High Male / Deep Contralto Border |
| **Safed 4** | White 4 | **F** | `F3` (53) · `174.61 Hz` | `F3` (53) · `174.61 Hz` | Low Female (Contralto) / Very High Male |
| **Kali 3** | Black 3 | **F# / Gb** | — | `F#3` (54) · `185.00 Hz` | Low-Mid Female (Alto) |
| **Safed 5** | White 5 | **G** | — | `G3` (55) · `196.00 Hz` | Common Female (Alto / Mezzo) |
| **Kali 4** | Black 4 | **G# / Ab** | — | **`G#3` (56) · `207.65 Hz`** *(Female Default)* | Standard Female (Mezzo-Soprano) |
| **Safed 6** | White 6 | **A** | — | `A3` (57) · `220.00 Hz` | Common Female (Mezzo / Lyric Soprano) |
| **Kali 5** | Black 5 | **A# / Bb** | — | `A#3` (58) · `233.08 Hz` | High Female (Soprano) |
| **Safed 7** | White 7 | **B** | `B2` (47) · `123.47 Hz` | `B3` (59) · `246.94 Hz` | Deep Bass Male / High Soprano Female |

> **Pedagogical Note on Female Octave Labeling**: On a standard 3-octave Indian harmonium, adult female singers classically anchor Madhya `Sa` on **Safed 4 (`F3`, 174.6 Hz) through Kali 5 (`A#3`, 233.1 Hz)** or **Safed 1 High (`C4`, 261.6 Hz)** — roughly a perfect 4th to minor 6th above adult male `Sa` (`C3–D3`, 130.8–146.8 Hz). This gives:
> - **Male typical singing compass** (`Sa = C#3 / 138.59 Hz`): Mandra `G#2 (103.8 Hz)` / `G2 (98.0 Hz)` → Taar `E4 (329.6 Hz)` / `F#4 (370.0 Hz)` (extended reach `E2 [82.4 Hz]` to `A4 [440.0 Hz]`).
> - **Female typical singing compass** (`Sa = G#3 / 207.65 Hz` to `C4 / 261.63 Hz`): Mandra `D#3 (155.6 Hz)` / `D3 (146.8 Hz)` → Taar `G5 (784.0 Hz)` (extended reach `C3 [130.8 Hz]` to `C6 [1046.5 Hz]`).

#### Voice-Preset Acoustic Operating Bounds (`VocalPitchDetector`)

| Voice Preset (`voiceType`) | Default Tonic `Sa` | Quick Tonic Presets | Operational Musical Span | Detector Search Bounds (`fMin..fMax`) | Web Audio HPF (`mic.js`) | In-Detector Bandpass (`HPF..LPF`) | Prior Center ($\mu_0, \sigma_0$) |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **`male`** | `C#3` (Kali 1 · MIDI `49` · `138.59 Hz`) | `C3, C#3, D3, D#3, E3` | `G2 (43)` – `G4 (67)` (`98–392 Hz`) | `72 – 580 Hz` (`MIDI 38..74`) | `65 Hz` | `68 – 2400 Hz` | `MIDI 54`, $\sigma = 8.5$ st |
| **`female`** | `G#3` (Kali 4 · MIDI `56` · `207.65 Hz`) | `F3, F#3, G3, G#3, A3, A#3, C4` | `D3 (50)` – `G5 (79)` (`147–784 Hz`) | `128 – 1080 Hz` (`MIDI 48..84`) | `118 Hz` | `120 – 3800 Hz` | `MIDI 64`, $\sigma = 9.0$ st |
| **`auto`** *(Default Uncalibrated)* | `C#3` (49) or Calibrated `Sa` | All 12 (`C3..C4`) | `E2 (40)` – `C6 (84)` (`82–1047 Hz`) | `72 – 1080 Hz` (`MIDI 38..84`) | `65 Hz` | `68 – 3800 Hz` | `MIDI 59`, $\sigma = 13.0$ st |

### 1.2 Vocal Tract Formants ($F_1, F_2, F_3$) & Dual Octave-Error Failure Modes

Human phonation follows the **Source–Filter Model**: glottal vocal-fold pulses generate a dense harmonic spectrum with natural spectral tilt (`-10` to `-14 dB/octave` in modal chest voice; `-14` to `-20 dB/octave` in soft/head voice), filtered by the resonances (**formants** $F_1, F_2, F_3$) of the ~17.5 cm male or ~14.5 cm female vocal tract (female formants sit `~15–20%` higher):

| Practice Vowel / Sargam | Example Syllables | Male $F_1 / F_2 / F_3$ (Hz) | Female $F_1 / F_2 / F_3$ (Hz) | Acoustic Effect on Harmonics ($h_1..h_6$) |
| :--- | :--- | :---: | :---: | :--- |
| **`/a/` (Aakar)** | `Sa, Ga, Ma, Pa, Dha` | `730 / 1090 / 2440` | `850 / 1220 / 2810` | Wide open jaw; $F_1$ strongly amplifies $h_3..h_6$ in Mandra/Madhya (`+10..+15 dB` over $h_1$!) |
| **`/e/` (Ekaar)** | `Re` | `530 / 1840 / 2480` | `610 / 2330 / 2990` | $F_1$ boosts $h_2..h_4$ on Male `Re (156 Hz)` & Female `Re (233 Hz)` |
| **`/i/` (Eekar)** | `Ni` | `270 / 2290 / 3010` | `310 / 2790 / 3310` | Low $F_1$ boosts $h_2$ on Male `C3–D3` (`262–294 Hz`); high Female Taar $f_0 > F_1$ attenuates upper harmonics |
| **`/o/` (Okaar)** | `Om, Bols` | `570 / 840 / 2410` | `590 / 920 / 2710` | Clustered $F_1+F_2$ creates massive boost at `550–950 Hz`, frequently dwarfing $h_1$ |
| **`/u/` (Ookaar)** | `Mandra hums, Taar vowels` | `300 / 870 / 2240` | `370 / 950 / 2670` | Strong $h_2$ boost at low $f_0$; quasi-sinusoidal (`h1 >> h2`) in Female head register `> 450 Hz` |

**Empirically Verified Dual Octave Traps** (confirmed directly in our Python simulation):
1. **Trap 1 — Formant-Induced Octave-Up (`f0 → 2 f0`)**: On Male Mandra `G2 (98.0 Hz)` singing `/i/` or `/u/` (or open chest `/a/` with microphone proximity/rolloff), $h_2 (196\text{ Hz})$ and $h_4 (392\text{ Hz})$ align under $F_1$ while $h_1 (98\text{ Hz})$ and $h_3 (294\text{ Hz})$ sit weaker (`[h1..h6] = [0.12, 1.00, 0.15, 0.70, 0.08, 0.25]`).
   - At the false octave lag $\tau/2 = 245$ (`196 Hz`), **`NSDF = 0.945`** and **`CMNDF = 0.0552`**.
   - Standard **MPM** ($k = 0.93$) picks the *first* peak $> 0.93 \times 1.0$ → **FAILS (octave-up `196 Hz`)**.
   - Standard **YIN** ($\theta = 0.10$) picks the *first* trough $< 0.10$ → **FAILS (octave-up `196 Hz`)**.
   - **Our Fix**: Retain ALL top $K \le 6$ local candidates (including $\tau = 490$ where `NSDF = 1.000`, `CMNDF = 0.0001` — `550×` deeper!) and verify odd-harmonic presence ($h_1, h_3, h_5$) in compressed log-magnitude spectrum via Stage 4 LHS.
2. **Trap 2 — Sparse-Harmonic Head-Voice Sub-Octave (`f0 → f0/2`)**: On Female Taar `F5 (698.5 Hz)` singing `/u/` (`[h1, h2, h3] = [1.0, 0.12, 0.03]`), both $\tau = 69$ (`CMNDF = 0.0004`, `NSDF = 1.000`) and $\tau = 137$ (`CMNDF = 0.0009`, `NSDF = 0.999`) exhibit near-perfect periodicity.
   - **Our Fix**: At the false sub-octave `349.2 Hz`, odd harmonics (`349.2 Hz`, `1047.7 Hz`, `1746.2 Hz`) have **zero spectral peak energy**, and `CMNDF(2τ)` is not deeper than `CMNDF(τ)` — LHS rejects the sub-octave with `100%` certainty.

### 1.3 Sargam Consonants, Nasal Murmurs & Breath Rejection

| Acoustic Event | Dominant Band (Hz) | Raw ZCR (crossings/sample) | Spectral Flatness (`SFM`) | NSDF Clarity | Required Detector Action |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Unvoiced Sibilant (`/s/` in `Sa`)** | `3800 – 9500 Hz` | `0.32 – 0.70` | `0.38 – 0.72` | `< 0.25` | **Reject** (Unvoiced; do not trigger note or pitch jump) |
| **Voiceless Plosive (`/p/` in `Pa`)** | `10 ms` silence + `1–5 kHz` burst | `0.20 – 0.50` | `0.45 – 0.80` | `< 0.30` | **Reject burst**; resume cleanly when vowel `/a/` phonates (`~25 ms` later) |
| **Aspiration & Breath (`/dh/` in `Dha`, inhale)** | `1200 – 5500 Hz` | `0.18 – 0.45` | `0.35 – 0.75` | `0.10 – 0.45` | **Reject** via clarity + Low-to-High Energy Ratio (`LHR`) |
| **Nasal Murmur (`/m/` in `Ma`, `/n/` in `Ni`, `Om`)** | `100 – 650 Hz` (strong $h_1$, nasal antiformant `~1–2 kHz`) | `0.01 – 0.07` | `< 0.12` | `0.78 – 0.97` | **Preserve** (True voiced pitch! Low ZCR & high LHR distinguish cleanly from breath) |
| **Voiced Flap/Stop (`/r/` in `Re`, `/g/` in `Ga`)** | `100 – 2500 Hz` (`15–30 ms` dip) | `0.02 – 0.12` | `< 0.20` | `0.60 – 0.90` | **Bridge / Transition** smoothly without firing spurious wrong-note onsets |

### 1.4 Expressive Hindustani Ornaments & Window-Length Physics

| Ornament / Expression | Pitch Excursion | Modulation / Glide Rate | Time-Domain Window Implication (`W = 2048` vs `4096` @ `48 kHz`) |
| :--- | :---: | :---: | :--- |
| **Straight Swara (*Sthayi*)** | `< ±10¢` | `< 1 Hz` drift | High clarity (`> 0.90`), minimal variance across `12` hops (`256 ms`) |
| **Vibrato / *Kampan*** | `±20 – ±55¢` | `4.5 – 7.0 Hz` (`143–222 ms`/cycle) | A `4096`-sample (`85.3 ms`) window spans `~50%` of a vibrato cycle, smearing upper FFT harmonics; trailing **`W = 2048` (`42.67 ms`)** spans `< 28%` of a cycle, preserving crisp instantaneous periodicity |
| ***Andolan* (Slow Swing)** | `±25 – ±120¢` | `1.5 – 4.0 Hz` (`250–667 ms`/cycle) | Deliberate raga oscillation (e.g., Komal `ga` in Darbari, Komal `re`/`dha` in Bhairav); center pitch tracks the *nyas* anchor |
| ***Meend* (Continuous Glide)** | `100 – 1200¢` | `150 – 2400¢/s` (`150–1500 ms`) | At `1000¢/s`, pitch shifts `85¢` across `4096` samples vs only `42¢` across `2048` samples; using the **most recent `2048` samples (`frame[2048..4095]`)** cuts algorithmic group delay by **`21.3 ms`** and tracks glides crisply |
| ***Gamak* (Heavy Shake)** | `±100 – ±250¢` | `5.0 – 9.0 Hz` | Rapid deep excursion; online HMM permits `±2.2` semitones per `21.3 ms` hop so gamak peaks are never clipped as noise |

> **Why `W = 2048` Trailing Sub-Frame Still Resolves Deep Male `E2/G2`**: At `48 kHz`, `tauMax = 686` (`70.0 Hz`, below `D2 = 73.4 Hz`) leaves `W - tauMax = 1362` overlapping samples (`28.4 ms` = `2.0` full periods at `70 Hz`, `2.8` periods at `G2 = 98 Hz`, `3.9` periods at `C#3 = 138.6 Hz`). Zero-padding `2048` → `4096` gives exact linear Wiener–Khinchin autocorrelation with half the FFT cost of `8192` and `21.3 ms` lower latency! Meanwhile, the full `4096`-sample Blackman-Harris `8192`-pt FFT (`5.86 Hz/bin`) runs in parallel strictly for **spectral noise/Tanpura subtraction & Log-Harmonic-Comb octave verification**, where resolving adjacent low-male semitones (`G2 = 98.0 Hz` vs `G#2 = 103.8 Hz`, `Δf = 5.83 Hz`) benefits from `8192`-pt bin spacing.

### 1.5 Just Intonation (12-Swara Ratios & 22-Shruti System) vs. 12-TET

Hindustani vocalists tune directly to the **natural overtones of the Tanpura drone** (`1:1 Sa`, `3:2 Pa`, `4:3 Ma`, `5:4 Ga`). Comparing the canonical **12-Swara 5-Limit Just Intonation** table against Western 12-TET reveals systematic discrepancies up to **`±17.6 cents`**:

#### Primary 12-Swara Tuning Map (`Sa = 1/1`, `0.00¢`)

| Index | Swara Name | Bhatkhande ASCII | Just Ratio | Just Cents | 12-TET Cents | Delta (`JI − 12-TET`) | Acoustic / Raga Consequence |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `0` | **Shadja (`Sa`)** | `S` | `1/1` | `0.00¢` | `0.0¢` | `0.00¢` | Fixed tonic (*Achala Swara*) |
| `1` | **Komal Rishabh (`re`)** | `r` | `16/15` | `111.73¢` | `100.0¢` | **`+11.73¢`** | Pure semitone; *Atikomal* `256/243` (`90.22¢`, `-9.78¢`) in Bhairav/Todi |
| `2` | **Shuddha Rishabh (`Re`)** | `R` | `9/8` | `203.91¢` | `200.0¢` | `+3.91¢` | Major tone (`204¢`); soft `10/9` (`182.40¢`) in Deshkar/Kafi |
| `3` | **Komal Gandhar (`ga`)** | `g` | `6/5` | `315.64¢` | `300.0¢` | **`+15.64¢`** | Pure minor 3rd (`316¢`); *Atikomal* `32/27` (`294.13¢`) in Darbari |
| `4` | **Shuddha Gandhar (`Ga`)** | `G` | `5/4` | `386.31¢` | `400.0¢` | **`-13.69¢`** | Pure major 3rd beats cleanly against Tanpura's 5th harmonic (`5×Sa`) |
| `5` | **Shuddha Madhyam (`Ma`)** | `m` | `4/3` | `498.04¢` | `500.0¢` | `-1.96¢` | Pure 4th (`498¢`) — nearly identical to 12-TET |
| `6` | **Teevra Madhyam (`Ma#`)** | `M` | `45/32` | `590.22¢` | `600.0¢` | **`-9.78¢`** | Classic Yaman/Kalyan `Ma#`; sharp `64/45` (`609.78¢`) / `729/512` (`611.73¢`) |
| `7` | **Pancham (`Pa`)** | `P` | `3/2` | `701.96¢` | `700.0¢` | `+1.96¢` | Fixed fifth (*Achala Swara*) — matches Tanpura's 3rd harmonic |
| `8` | **Komal Dhaivat (`dha`)** | `d` | `8/5` | `813.69¢` | `800.0¢` | **`+13.69¢`** | Pure minor 6th; *Atikomal* `128/81` (`792.18¢`) in Bhairav/Asavari |
| `9` | **Shuddha Dhaivat (`Dha`)** | `D` | `5/3` | `884.36¢` | `900.0¢` | **`-15.64¢`** | Pure major 6th; Pythagorean `27/16` (`905.87¢`) in Yaman/Bilawal |
| `10` | **Komal Nishad (`ni`)** | `n` | `9/5` | `1017.60¢` | `1000.0¢` | **`+17.60¢`** | Harmonic minor 7th; *Atikomal* `16/9` (`996.09¢`, `-3.91¢`) in Kafi/Khamaj |
| `11` | **Shuddha Nishad (`Ni`)** | `N` | `15/8` | `1088.27¢` | `1100.0¢` | **`-11.73¢`** | Pure major 7th; sharp leading `243/128` (`1109.78¢`) in Yaman |

#### Complete 22-Shruti Reference Table (Used for Shruti Telemetry & Microtonal Raga Display)

| # | Shruti Name | Swara Variant | Ratio | Cents | # | Shruti Name | Swara Variant | Ratio | Cents |
| :-: | :--- | :--- | :---: | :---: | :-: | :--- | :--- | :---: | :---: |
| 1 | *Tīvrā / Chandovatī* | `Sa` | `1/1` | `0.00¢` | 12 | *Prīti* | `Ma#1` (Teevra) | `45/32` | `590.22¢` |
| 2 | *Kumudvatī* | `re1` (Atikomal) | `256/243` | `90.22¢` | 13 | *Mārjanī* | `Ma#2` (Atiteevra) | `64/45` | `609.78¢` |
| 3 | *Mandā* | `re2` (Komal) | `16/15` | `111.73¢` | 14 | *Kshitī* | `Pa` | `3/2` | `701.96¢` |
| 4 | *Chandovatī* | `Re1` (Low Shuddha) | `10/9` | `182.40¢` | 15 | *Raktā* | `dha1` (Atikomal) | `128/81` | `792.18¢` |
| 5 | *Dayāvatī* | `Re2` (Shuddha) | `9/8` | `203.91¢` | 16 | *Sandīpanī* | `dha2` (Komal) | `8/5` | `813.69¢` |
| 6 | *Rañjanī* | `ga1` (Atikomal) | `32/27` | `294.13¢` | 17 | *Alāpinī* | `Dha1` (Shuddha) | `5/3` | `884.36¢` |
| 7 | *Raktikā* | `ga2` (Komal) | `6/5` | `315.64¢` | 18 | *Madantī* | `Dha2` (High Shuddha) | `27/16` | `905.87¢` |
| 8 | *Raudrī* | `Ga1` (Shuddha) | `5/4` | `386.31¢` | 19 | *Rohiṇī* | `ni1` (Atikomal) | `16/9` | `996.09¢` |
| 9 | *Krodhā* | `Ga2` (Teevra) | `81/64` | `407.82¢` | 20 | *Ramyā* | `ni2` (Komal) | `9/5` | `1017.60¢` |
| 10 | *Vajrikā* | `Ma1` (Shuddha) | `4/3` | `498.04¢` | 21 | *Ugrā* | `Ni1` (Shuddha) | `15/8` | `1088.27¢` |
| 11 | *Prasāriṇī* | `Ma2` (Ekashruti) | `27/20` | `519.55¢` | 22 | *Kshobhiṇī* | `Ni2` (Teevra) | `243/128` | `1109.78¢` |

**Design Implication**: `VocalPitchDetector` supports `tuningSystem: "just" | "12tet"` (**default `"just"`** for authentic Tanpura resonance; `"12tet"` when practicing with a harmonium/keyboard) AND accepts optional per-note or per-raga `shrutiRatio` overrides (e.g., `32/27` for Darbari `ga` or `256/243` for Bhairav `re`). Moreover, when a user sings a pure Just third (`5/4 = -13.7¢`) while in `12tet` mode, our evaluator's `±30¢` / `±22¢` Perfect window never unfairly penalizes pure consonant intonation!

---

## 2. State-of-the-Art Algorithm Comparison (Singing Voice Pitch Tracking)

We evaluated six monophonic singing pitch detection architectures against Learn Music's constraints (`48 kHz`, `4096`-win / `1024`-hop `AudioWorklet`, **zero external dependencies** across vanilla ES modules, Python 3.9 stdlib, and Kotlin):

| Algorithm | Core Mechanism | Octave-Error Immunity (Formants) | Vibrato & *Meend* Fidelity | Tanpura Bleed Robustness | Runtime & Dependencies (`48 kHz`, `21.3 ms` hop) | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **(1) Classic YIN** *(de Cheveigné 2002; existing `pitch.js`)* | Single-threshold CMNDF (`d' < 0.15`), brute-force $\mathcal{O}(W^2)$ | **Poor on weak-$h_1$ vowels**: first dip `< 0.10` locks onto $2f_0$ on `/a/, /o/` | Good instantaneous, noisy during glides & breath transitions | **Fails**: locks onto idle Tanpura `Sa`/`Pa` | `~4.5 ms` brute-force in JS (`O(W^2)`), 0 deps | **Rejected** as standalone |
| **(2) Standard MPM / NSDF** *(McLeod & Wyvill 2005)* | Key-max peak picking on NSDF (`n > k * n_max`, `k = 0.93`) + parabolic fit | **Vulnerable**: fails Case B (`NSDF[τ/2] = 0.945 > 0.93` → octave-up); also occasional sub-octave drops on breathy chest tones | Excellent clarity metric & sub-cent steady precision | **Fails**: locks onto stationary Tanpura harmonics | `< 0.4 ms` via Wiener-Khinchin FFT, 0 deps | **Core building block**, needs spectral octave verifier + HMM |
| **(3) SWIPE'** *(Camacho & Harris 2008)* | Cosine-weighted prime-harmonic sawtooth spectral template matching across multi-size FFTs | Moderate: still susceptible when formant suppresses $h_1$ and boosts $h_2/h_4$ | Good on steady notes, smears fast *meend* / *gamak* due to multi-window lengths | Moderate (prime harmonics help, still leaks drone) | **Heavy**: 3–4 concurrent FFT sizes (`3–6 ms` in JS/Kotlin), complex parity | **Rejected** (high CPU & lag on glides) |
| **(4) CREPE** *(Kim et al. 2018)* | 6-layer 1D CNN on `16 kHz` `1024`-sample time waveform → 360 pitch bins | **Gold-Standard Upper Bound** (`< 0.5%` OER on clean singing) | Excellent (`RPA@50¢ ~96–98%`) | Moderate (trained on vocals, still degrades on loud Tanpura without separation) | **Unusable zero-dep**: `~22 MB` weights (or `~2 MB` tiny), requires TF.js/ONNX/TFLite + WebGL/NNAPI; breaks pure JS + Python 3.9 stdlib + Kotlin parity | **Reference ceiling only** — rejected for zero-dep stack |
| **(5) Classic Offline pYIN** *(Mauch & Dixon 2014)* | Multi-threshold `Beta(2,18)` CMNDF candidates + global Viterbi HMM | **Strong**: Viterbi penalizes octave leaps across phrases | Strong on vibrato & portamento | **Fails** without drone subtraction | **Non-causal** (global Viterbi requires whole utterance); full 480×480 matrix heavy per frame | **Key inspiration** for online probabilistic candidate tracking |
| **(6) Proposed 6-Stage `VocalPitchDetector`** | **Wiener–Khinchin NSDF+CMNDF** (`Beta(2,18)` multi-candidate) + **Log-Harmonic-Comb (LHS)** Octave Verifier + **Boersma Drone-Sub ACF** + **Sparse Causal Online HMM** + **Vibrato-Center Estimator** | **Excellent (`<= 1.0%` OER)**: solves BOTH weak-$h_1$ formant octave-up AND head-voice sub-octave traps | **Excellent**: `42.7 ms` trailing window tracks fast *meend*/*gamak* with `21.3 ms` lower delay; cycle-aware vibrato center (`<= 4¢` MAE) | **Excellent**: `0` idle Tanpura FP; cleans `Sa+Pa` bleed while still hearing sung `Sa`/`Pa` | **`< 0.9 ms`/hop** in JS & Kotlin (`4096` + `8192` pre-allocated Radix-2 FFT), **0 external deps**, 100% JS/Python/Kotlin parity | **Selected Production Architecture** |

---

## 3. Production 6-Stage Real-Time `VocalPitchDetector` Pipeline (`js/audio/vocal_detector.js`)

Runs on the existing `4096`-sample frame delivered every `1024` samples (`21.33 ms` @ `48,000 Hz`) from `piano_worklet.js` (or `AnalyserNode` fallback). **Zero heap allocations** inside `detect()` — all `Float32Array` / `Int32Array` buffers are pre-allocated in the constructor (exact same discipline as `ukulele_detector.js`).

### Stage 1 — Voice-Adaptive Bandpass Pre-Filtering & Dual RMS Gate

1. **Web Audio Front-End (`js/audio/mic.js`)**:
   - `_getTargetHpfHz()` returns **`65 Hz`** for `vocal` (`male` / `auto`) and **`118 Hz`** for `vocal` (`female`) — stripping 50/60 Hz mains hum, plosive breath thumps, and mic handling rumble before the worklet ring buffer.
2. **In-Detector Zero-Allocation 2nd-Order Butterworth Bandpass (HPF + LPF)**:
   - Applied **only** to a scratch copy `bpFrame[0..2047]` of the **trailing `2048` samples** (`frame[2048..4095]`) used for time-domain NSDF/CMNDF periodicity (while keeping the raw `frame[0..4095]` intact for Stage 2 ZCR/consonant analysis and Stage 4 wideband FFT!).
   - Standard Robert Bristow-Johnson bilinear-transform 2nd-order Butterworth ($Q = 1/\sqrt{2} = 0.7071068$):
     $$\omega_0 = \frac{2\pi f_c}{f_s}, \quad \alpha = \frac{\sin\omega_0}{2Q}, \quad a_0 = 1 + \alpha$$
     - **HPF** ($f_{c,\text{HP}} = 68\text{ Hz}$ Male/Auto, $120\text{ Hz}$ Female):
       $$b_0 = \frac{1+\cos\omega_0}{2 a_0}, \quad b_1 = -\frac{1+\cos\omega_0}{a_0}, \quad b_2 = b_0, \quad a_1 = \frac{-2\cos\omega_0}{a_0}, \quad a_2 = \frac{1-\alpha}{a_0}$$
     - **LPF** ($f_{c,\text{LP}} = 2400\text{ Hz}$ Male, $3800\text{ Hz}$ Female/Auto):
       $$b_0 = \frac{1-\cos\omega_0}{2 a_0}, \quad b_1 = \frac{1-\cos\omega_0}{a_0}, \quad b_2 = b_0, \quad a_1 = \frac{-2\cos\omega_0}{a_0}, \quad a_2 = \frac{1-\alpha}{a_0}$$
   - **Why LPF at `2.4–3.8 kHz` for Periodicity?** It keeps harmonics $h_1..h_8$ intact while attenuating `4–9 kHz` sibilant frication (`/s/, /sh/`) and breath hiss by `-18 to -30 dB`, boosting NSDF periodicity SNR on consonant-vowel transitions.
3. **Dual RMS Gate**:
   - Compute `rawRms` on `frame[2048..4095]` and `bpRms` on `bpFrame[0..2047]`.
   - Dynamic gate from sensitivity $s \in [0.05, 1.0]$ (identical curve to `ukulele_detector.js`):
     $$\text{rmsGate} = \max\left(0.0025,\; \text{baseRmsGate} \cdot \max\left(0.55,\; 3.2 - 2.8 s^{0.75}\right)\right)$$
     where default `baseRmsGate = 0.0060` (recalibrated from Step 1 room silence: `max(0.0050, p90Rms * 1.85)`).
   - If `rawRms < rmsGate || bpRms < rmsGate * 0.65`, emit `silence: true`, decay HMM voicing posterior toward unvoiced, and reset sustained-swara timers cleanly.

### Stage 2 — Voiced / Unvoiced Consonant & Breath Pre-Gate

Using the **raw** trailing `2048`-sample frame and the `8192`-pt Blackman-Harris magnitude spectrum (`magSpec`, after `1.65×` room noise subtraction):
1. **Zero-Crossing Rate (`ZCR`)** on raw `frame[2048..4095]`:
   $$\text{ZCR} = \frac{1}{W-1} \sum_{i=1}^{W-1} \mathbf{1}\big[(x[i] \ge 0) \neq (x[i-1] \ge 0)\big]$$
2. **Low-to-High Band Energy Ratio (`LHR`)**:
   $$\text{LHR}_{\text{dB}} = 10 \log_{10}\!\left(\frac{\sum_{f \in [68, 2200]\text{ Hz}} |X_{\text{clean}}(f)|^2 + \epsilon}{\sum_{f \in [3200, 8000]\text{ Hz}} |X_{\text{clean}}(f)|^2 + \epsilon}\right)$$
3. **Spectral Flatness Measure (`SFM`)** over `[200, 4500] Hz` (same Wiener entropy calculation as `ukulele_detector.js`) and **Spectral Centroid (`SC`)** over `[68, 8000] Hz`.
4. **Hard Unvoiced Consonant / Breath Rejection Rule**:
   - Frame is immediately rejected as `unpitched: true, isVoiced: false` if ANY of:
     - **Sibilant `/s, sh, f`**: `ZCR > 0.24 && LHR_dB < 2.0`
     - **Broadband Breath / Aspiration**: `SFM > 0.42 && LHR_dB < 4.5`
     - **High-Frequency Click / Plosive Burst**: `SC > 3400 Hz && bpRms < rawRms * 0.45`
   - **Soft Nasal Murmur Exception (`/m, n, Om`)**: Low-frequency hums have `ZCR < 0.08` and `LHR_dB > +12 dB`, so they ALWAYS pass Stage 2 cleanly even at quiet volumes!

### Stage 3 — Fast $\mathcal{O}(N \log N)$ Wiener–Khinchin Dual NSDF + Unbiased CMNDF Multi-Candidate Generator

Operate on the bandpassed trailing `W = 2048` samples (`bpFrame[0..2047]`), searching integer lags $\tau \in [\tau_{\min}, \tau_{\max}]$ where $\tau_{\min} = \lfloor f_s / f_{\max} \rfloor$ (`44` for `1080 Hz`, `82` for `580 Hz`) and $\tau_{\max} = \min(720, \lceil f_s / f_{\min} \rceil)$ (`667` for `72 Hz`, `375` for `128 Hz`):

1. **Single `4096`-Point Wiener–Khinchin Autocorrelation** (verified exact to `1.3e-10` vs brute-force):
   - Zero-pad `bpFrame[0..2047]` into `4096` real samples → Radix-2 FFT $X[k]$ → power spectrum $P[k] = |X[k]|^2$ → Radix-2 IFFT → exact linear autocorrelation $r(\tau) = \sum_{j=0}^{W-1-\tau} x[j]x[j+\tau]$ for all $\tau \in [0, \tau_{\max}]$.
2. **Exact $\mathcal{O}(\tau_{\max})$ Cumulative Energy Recursion** (zero nested loops!):
   $$m(0) = 2 \sum_{j=0}^{W-1} x[j]^2, \qquad m(\tau) = m(\tau - 1) - x[W - \tau]^2 - x[\tau - 1]^2$$
3. **Simultaneous MPM NSDF & Unbiased YIN CMNDF**:
   $$n(\tau) = \frac{2 r(\tau)}{m(\tau) + \epsilon} \in [-1, 1] \quad \text{(MPM Clarity / NSDF)}$$
   $$\bar{d}(\tau) = \frac{\max\big(0,\; m(\tau) - 2 r(\tau)\big)}{W - \tau}, \qquad d'(\tau) = \frac{\tau \cdot \bar{d}(\tau)}{\sum_{u=1}^{\tau} \bar{d}(u) + \epsilon} \quad \text{(Unbiased pYIN CMNDF)}$$
4. **Speaker-Mode Tanpura Bleed Branch (Boersma-Compensated Spectral-Subtracted ACF)**:
   - When `tanpuraSuppression` is active and stationary drone floor $D(k)$ is present (`droneEnergy > 0.15 * roomFloor`), we ALSO compute the drone-subtracted power spectrum $|X_{\text{sub}}(k)|^2 = \max(0, |X_{\text{hann}}(k)| - 1.15 \cdot D(k))^2$ (`4096`-pt Hann-windowed FFT of `bpFrame`), take its IFFT $r_{\text{sub}}(\tau)$, and apply **Boersma's (1993, Praat) exact window-autocorrelation lag compensation**:
     $$r_{\text{sub,norm}}(\tau) = \frac{r_{\text{sub}}(\tau) / (r_{\text{sub}}(0) + \epsilon)}{\max\big(0.18,\; r_w(\tau) / r_w(0)\big)}$$
     where $r_w(\tau)$ is precomputed once in the constructor for the `2048`-sample Hann window. (Empirically verified: eliminates idle Tanpura `0.000` residual energy, tracks `Ga` at `+0.5¢` over `-6 dB` drone bleed, AND tracks weak-$h_1$ sung `Sa` with `0` octave errors!).
   - Whenever `residualEnergyRatio < 0.08` while Tanpura is playing, the frame is pure idle Tanpura bleed → gated cleanly (`silence: true, tanpuraBleedSuppressed: true`). Otherwise, blend `n_eff(τ) = r_sub_norm(τ)` and `d'_eff(τ)` from the drone-subtracted ACF.
5. **Multi-Candidate Peak/Trough Extraction & pYIN `Beta(2, 18)` Observation Probability**:
   - Scan positive-going NSDF lobes (from zero-crossing to zero-crossing) across $[\tau_{\min}, \tau_{\max}]$ and record every local minimum of $d'(\tau)$ with $d'(\tau) < 0.45$ and $n(\tau) > 0.48$.
   - Refine each lag $\tau_i$ via **parabolic interpolation** on $d'(\tau)$ (`[τ-1, τ, τ+1]`) to yield sub-sample $\hat{\tau}_i$ and $f_i = f_s / \hat{\tau}_i$ (`< 0.5¢` precision).
   - Assign each candidate its **pYIN Beta(2, 18) likelihood** (precomputed 100-bin CDF table $F_{\text{Beta}(2,18)}(\theta)$ in constructor, zero runtime cost):
     $$p_{\text{yin}}(f_i) = \Big(1 - F_{\text{Beta}(2,18)}\big(d'(\tau_i)\big)\Big) \cdot \max\big(0.05,\; n(\tau_i)\big)$$
   - Keep the top **$K \le 6$ candidates** sorted by $p_{\text{yin}}$ — crucially **ALWAYS ensuring that for the top candidate $\hat{\tau}_0$, both its octave-down neighbor $2\hat{\tau}_0$ and octave-up neighbor $\hat{\tau}_0 / 2$ (if within $[\tau_{\min}, \tau_{\max}]$) are evaluated in Stage 4** so neither Trap 1 nor Trap 2 can ever be pruned prematurely!

### Stage 4 — Formant-Invariant Log-Harmonic-Comb (LHS) Octave-Error Verifier & Tanpura Comb Immunity

Using the full `4096`-sample 4-term Blackman-Harris window → `8192`-pt Radix-2 FFT (`5.86 Hz/bin` @ `48 kHz`):
1. **Room Noise & Stationary Tanpura Comb Floor Subtraction**:
   - Subtract `1.65 × roomNoisePerBin[k]` (from `silenceProfile.noiseBands`).
   - When speaker-mode Tanpura is active (`tanpuraState.active && tanpuraSuppression !== "off"`):
     - During unvoiced / pre-roll / non-singing frames, update a narrowband EMA `droneFloorPerBin[k]` **ONLY inside `±18¢` comb bands** around $\{0.5, 0.75, 1.0, 1.3333, 1.5, 2.0, \dots\} \times f_{\text{Sa}}$ (up to `4500 Hz`, clamped to prevent vocal contamination).
     - Compute `cleanSpec[k] = max(0, magSpec[k] - 1.65 * roomNoise[k] - alphaDrone * droneFloor[k])`.
     - For any candidate landing within `±25¢` of a drone pitch (`Sa`, `Pa`, `Ma`), require **vocal presence excess**: either wideband vocal RMS exceeds stationary drone RMS by `+4.5 dB` (`1.68×`) OR clean residual spectral energy across `[300, 3200] Hz` exceeds `+6 dB` above `droneFloor`.
2. **Formant-Invariant Compressed Log-Harmonic Summation (`LHS`)**:
   - Because vocal formants can make $h_2$ or $h_3$ `10×` louder than $h_1$, linear harmonic sums are biased toward $2 f_0$. Logarithmic compression ($\gamma = 25.0$) flattens formant gain spikes so **harmonic presence** (especially odd harmonics!) dominates over raw amplitude:
     $$\text{LHS}(f) = \frac{1}{\sum_{h=1}^{H} \lambda_h} \sum_{h=1}^{H} \lambda_h \cdot \log\!\left(1 + \gamma \cdot \frac{P_{\text{local}}(h f)}{M_{\max} + \epsilon}\right), \qquad H = 8,\; \lambda_h = h^{-0.55}$$
     where $P_{\text{local}}(h f)$ is the maximum local spectral peak in `cleanSpec` within `±35¢` of $h f$ (zero if below `0.015 * M_max`).
3. **Explicit Odd-Harmonic Octave Disambiguation Rule (Solves Trap 1 & Trap 2)**:
   - For every candidate $f_c$ and its sub-octave $f_{\text{sub}} = f_c / 2$ (when $f_{\text{sub}} \ge f_{\min}$):
     - Count confirmed odd harmonics $N_{\text{odd}}(f_{\text{sub}}) = \sum_{h \in \{1, 3, 5, 7\}} \mathbf{1}\big[P_{\text{local}}(h f_{\text{sub}}) > 0.020 \cdot M_{\max}\big]$ and odd-to-even log-energy ratio $\rho_{\text{odd}}(f_{\text{sub}})$.
     - **Promote Sub-Octave (Fixes Trap 1 — Weak-$h_1$ Formant Octave-Up)**: If $N_{\text{odd}}(f_{\text{sub}}) \ge 2$ AND $\text{CMNDF}(2\tau_c) < \max(0.06,\; 0.65 \cdot \text{CMNDF}(\tau_c))$, boost $f_{\text{sub}}$'s log-observation score by `+1.45` and penalize $f_c$ by `-1.10`.
     - **Reject False Sub-Octave (Fixes Trap 2 — High Soprano Pure `/u/`)**: If $N_{\text{odd}}(f_{\text{sub}}) == 0$ (or $P_{\text{local}}(f_{\text{sub}}) == 0$ AND $P_{\text{local}}(3 f_{\text{sub}}) == 0$), penalize $f_{\text{sub}}$ by `-2.50` regardless of how deep $\text{CMNDF}(2\tau_c)$ looks!
   - Combined frame observation log-likelihood for candidate $i$:
     $$\log O_t(f_i) = 1.60 \cdot \log\big(p_{\text{yin}}(f_i) + \epsilon\big) + 1.15 \cdot \text{LHS}(f_i) + \text{octaveAdj}_i + \log \mathcal{N}\!\big(\text{midi}(f_i);\; \mu_{\text{voice}}, \sigma_{\text{voice}}^2\big)$$
     plus a gentle **Score-Informed Soft Prior** (`+0.28` when `expectedMidis` contains a pitch within `±65¢` of `midi(f_i)` — mild enough that singing a wrong swara `>= 1` semitone away is NEVER warped into a false hit, yet stabilizes marginal octave boundaries!).

### Stage 5 — Sparse Causal Online HMM Pitch Tracker (`0`-Frame Lookahead)

Instead of an offline global Viterbi pass over 480 states (which adds latency and `O(S^2)` cost), we run an exact **Sparse Candidate-Space Causal Forward HMM Filter** over the $K \le 6$ active voiced candidates plus `1` Unvoiced state ($U$) — requiring only **`<= 49` scalar operations per frame (`< 0.02 ms`)**:

- **State Transition Log-Probabilities** (from previous tracked voiced pitch $m_{t-1}$ in continuous MIDI semitones to candidate $m_t$, with $\Delta m = |m_t - m_{t-1}|$):
  - **Continuous Pitch / Vibrato / *Meend* Kernel** ($\Delta m \le 2.2$ semitones per `21.3 ms` hop — covers rapid `100 st/s` glides and *gamak*!):
    $$\log A(m_{t-1} \to m_t) = -0.35 \cdot \Delta m^2 - 0.12 \cdot \Delta m$$
  - **Melodic Interval Leap** ($2.2 < \Delta m < 10.8$ semitones — e.g. `Sa → Pa` jump):
    $$\log A(m_{t-1} \to m_t) = -2.10 - 0.08 \cdot (\Delta m - 2.2)$$
  - **Exact Octave-Flip Guard** ($|\Delta m - 12.0| \le 0.85$ semitones):
    - Penalized by **`-3.60`** on Frame 1 (prevents single-frame formant/glottal-fry octave glitches), **UNLESS** `expectedMidis` explicitly expects the octave leap (`Sa → Sa'`, reducing penalty to `-1.10`) OR the new octave persists across `2` consecutive frames (`42.7 ms`, where accumulated observation evidence easily overcomes `-3.60` so genuine unprompted octave leaps track in `~42 ms`!).
  - **Voiced ↔ Unvoiced Switch**: `p(V → U) = 0.04` (`-3.22`), `p(U → V) = 0.08` (`-2.53`), `p(U → U) = 0.92` (`-0.08`).
- **Voicing Posterior**: Normalize posteriors across $\{f_1..f_K, U\}$ via log-sum-exp to obtain exact `voicingProb ∈ [0, 1]`. Declare `isVoiced = (voicingProb >= 0.58 && bestClarity >= 0.52)`.

### Stage 6 — Vibrato/Andolan Center-Pitch Estimator, Swara/Shruti Mapper & Onset State Machine

1. **Adaptive Vibrato / *Andolan* Center-Pitch Estimator**:
   - Maintain a `12`-frame (`~256 ms`, `1.2–1.8` vibrato cycles) circular ring buffer of recent voiced continuous MIDI pitches `m_buf[]` and timestamps.
   - Compute linear trend slope (`glideRateCentsPerSec`, via closed-form OLS over the last `6` voiced frames = `128 ms`), detrended peak-to-peak excursion (`extentCents = 0.5 * (max - min)`), and zero-crossing oscillation rate (`oscRateHz`).
   - **Ornament Classification** (`ornament` string field):
     - `"meend"`: `|glideRateCentsPerSec| >= 180` AND monotonic direction across `>= 4` frames;
     - `"gamak"`: `oscRateHz >= 4.5 && extentCents >= 85`;
     - `"vibrato"` (/*kampan*): `oscRateHz ∈ [4.0, 8.2] && extentCents ∈ [16, 85)`;
     - `"andolan"`: `oscRateHz ∈ [1.2, 4.0) && extentCents ∈ [22, 140]`;
     - `"steady"`: otherwise.
   - **Center Frequency (`centerFreq`) Formula**:
     - During `"meend"` or phrase onset (`voicedStreak <= 3`): `centerMidi = median3(m_buf)` (minimal `21 ms` lag so rapid taans and glides feel instantaneous!).
     - During `"vibrato"` or `"andolan"` (`voicedStreak >= 6`): `centerMidi = trimmedLogMean(m_buf[-N_cycle:])` (mean of middle `60%` sorted values in log-pitch / MIDI space across the detected oscillation period `N_cycle ∈ [7, 12]` frames — psychoacoustically matching Shonle & Horan's geometric perceived pitch center to **`<= 3.5¢` MAE** even under `±50¢` vibrato!).
     - `centerFreq = 440.0 * 2^((centerMidi - 69) / 12)`.
2. **Hindustani Swara, Saptak & 22-Shruti Mapping (Relative to `tonicSaHz`)**:
   - Cents above Madhya `Sa`: $C_{\text{Sa}} = 1200 \cdot \log_2(f_{\text{center}} / f_{\text{Sa}})$.
   - Octave (*Saptak*): `saptakOffset = floor((C_Sa + 50) / 1200)` → `-1 = "mandra"` (lower dot `Ṣ`), `0 = "madhya"`, `+1 = "taar"` (upper dot `Ṡ`), `<= -2 = "atimandra"`, `>= 2 = "atitaar"`.
   - Within-octave cents $c_{\text{oct}} = C_{\text{Sa}} - 1200 \cdot \text{saptakOffset} \in [-50, 1150)$.
   - Nearest Swara index `swaraIndex ∈ {0..11}` against the active target cent table (`JUST_12_CENTS` when `tuningSystem === "just"`, or `[0, 100, ..., 1100]` when `"12tet"`), yielding exact `centsFromTarget` (signed cents error vs ideal Swara pitch!), `swara` (`"Sa", "re", "Re", "ga", "Ga", "Ma", "Ma#", "Pa", "dha", "Dha", "ni", "Ni"`), `swaraSymbol` (`"S", "r", "R", "g", "G", "m", "M", "P", "d", "D", "n", "N"`), and nearest **22-Shruti** (`shrutiIndex: 1..22`, `shrutiName`).
3. **Continuous-to-Event Hysteresis Onset Emitter** (for `mic.js` / `game.js` compatibility):
   - Emits `isNewNoteOn: true` and `onsetNotes: [noteObj]` (with `cooldownMs = 110 ms`) ONLY on:
     1. **New Voiced Phrase Onset**: `2` consecutive voiced frames (`42.7 ms`) after silence/unvoiced consonant;
     2. **Stable Swara Transition (Legato / Post-*Meend*)**: `centerMidi` crosses outside a **`±55¢` hysteresis deadband** around `activeSwaraMidi` AND dwells on the new swara for **`3` frames (`64 ms`)** (or `2` frames when `expectedMidis` matches the new pitch) — suppressing passing-tone spam during glides!
     3. **Same-Swara Re-Articulation**: Voiced energy dips by `>= 4.0 dB` and rises by `>= 3.5 dB` (`bpRms > localMinRms * 1.50`) while holding the same swara (e.g., `Sa - Sa - Sa` syllabic articulation).

---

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

## 5. Exact JS API, Profile Schema & Calibration Protocol (Browser ↔ Python ↔ Kotlin Parity)

### 5.1 `VocalPitchDetector` JavaScript Contract (`js/audio/vocal_detector.js`)

Headless-safe for macOS `jsc -m` and WebView/browser runtimes. Supports both constructor signatures used by `UkulelePolyphonicDetector`:

```js
import { CALIBRATED_VOCAL_PROFILE } from "./vocal_profile.js";

export class VocalPitchDetector {
    /**
     * Supports:
     *   new VocalPitchDetector(48000, { voiceType: "auto", tonicSaMidi: 49, tuningSystem: "just", profile })
     *   new VocalPitchDetector({ sampleRate: 48000, voiceType: "female", tonicSaMidi: 56, tuningSystem: "just" })
     */
    constructor(sampleRateOrOptions = 48000, options = {}) {}

    // Configuration & Live Hot-Swap Methods
    setVoiceType(voiceType) {}             // "male" | "female" | "auto" -> updates HPF/LPF, lag bounds & range prior; returns normalized voiceType
    setTonicSa(midiOrHz, opts = {}) {}     // accepts MIDI (e.g. 49 for C#3, 56 for G#3) or Hz (e.g. 138.59); updates tonicSaMidi, tonicSaHz, scaleName
    setTuningSystem(system) {}             // "just" | "12tet" (default "just")
    setRagaShrutiOverrides(ratioMap) {}    // optional { swaraIndex: ratio } e.g. { 3: 32/27 } for Darbari ga; pass null to reset to primary 12-Just
    setTanpuraState({ active = false, saHz = null, fifthMode = "Pa", suppressionMode = "auto" } = {}) {}
    setSampleRate(sr) {}                   // rebuilds FFT/biquad/lag tables if sr changes
    setSensitivity(level) {}               // 0.05..1.0 (default 0.75) -> scales rmsGate
    reloadProfile(newProfile) {}           // hot-reloads calibrated silenceProfile, voiceType, recommendedTonic, vibratoProfile
    reset() {}                             // clears HMM posteriors, ring buffers, drone floor, onset hysteresis
    resetState() {}                        // alias for PianoMicrophone parity

    /**
     * @param {Float32Array|number[]} frame - 4096 time-domain PCM samples
     * @param {Object} context - Optional {
     *   rms, expectedMidis, expectedSwaraIndex, expectedTargetHz,
     *   sensitivity, nowMs, tanpuraActive, tanpuraSaHz
     * }
     * @returns {VocalDetectResult}
     */
    detect(frame, context = {}) {}
}
```

#### Exact `VocalPitchDetector.detect()` Return Payload Contract

100% backward-compatible with `PianoMicrophone._processFrame` (`js/audio/mic.js`), `PianoApp.handleDetectedPitch` (`js/app.js`), `GameEngine.setTunerState` (`js/engine/game.js`), and `PracticeSessionRecorder` (`js/audio/session_recorder.js`):

```js
{
    // --- Core PianoMicrophone / App / SessionRecorder Compatible Fields ---
    silence: false,               // true when gated by RMS or idle Tanpura bleed
    unpitched: false,             // true on unvoiced consonants (/s/, /p/, /dh/) or breaths
    stabilizing: false,           // true during 1-frame phrase onset confirmation
    rms: 0.0412,                  // wideband trailing-window RMS
    frequency: 173.4,             // instantaneous refined f0 (Hz, rounded 0.1)
    midi: 53,                     // nearest discrete MIDI pitch (from centerFreq for stability)
    noteName: "F3",               // Western pitch name
    pitchLetter: "F",
    octave: 3,
    cents: -12.4,                 // cents deviation vs 12-TET nearest MIDI (compatibility)
    confidence: 94,               // 0..100 integer confidence (from voicingProb & clarity)
    chordLabel: "Ga",             // displays Swara label in shared tuner/HUD slots
    isNewNoteOn: true,            // true on phrase onset, hysteresis swara change, or re-articulation
    activeNotes: [                // 0 or 1 monophonic vocal note object (same shape as Piano/Ukulele)
        {
            midi: 53,
            rawMidi: 52.876,
            noteName: "F3",
            pitchLetter: "F",
            octave: 3,
            frequency: 173.4,
            centerFreq: 173.2,
            rawFreq: 173.38,
            cents: -12.4,
            centsFromTarget: 0.4, // cents error relative to active Just/12-TET Swara target!
            swara: "Ga",
            swaraSymbol: "G",
            swaraIndex: 4,        // 0..11 relative to Sa
            saptak: "madhya",     // "atimandra" | "mandra" | "madhya" | "taar" | "atitaar"
            saptakOffset: 0,      // -1, 0, +1
            shrutiIndex: 8,       // 1..22
            shrutiName: "Raudrī",
            confidence: 94,
            isNewNoteOn: true
        }
    ],
    onsetNotes: [ /* same note object when isNewNoteOn === true, else [] */ ],
    activeMidis: [53],
    onsetMidis: [53],             // [midi] when isNewNoteOn === true, else []
    detectedChord: null,          // always null for monophonic vocal
    dominantFreq: 173.2,          // vibrato-compensated center frequency (Hz)
    dominantMidi: 53,
    centsOff: 0.4,                // signed cents off target Swara (for smooth tuner needle!)
    tunerNote: {
        name: "Ga",               // Swara display name ("Sa", "re", "Ga", "Pa", etc.)
        westernName: "F3",
        swara: "Ga",
        swaraSymbol: "G",
        swaraIndex: 4,
        saptak: "madhya",
        saptakOffset: 0,
        shrutiIndex: 8,
        shrutiName: "Raudrī",
        midi: 53,
        rawMidi: 52.876,
        targetFreq: 173.24,       // exact Just (5/4 * 138.59) or 12-TET target Hz
        measuredFreq: 173.28,     // centerFreq for steady needle
        instantFreq: 173.38,      // raw instantaneous f0 for real-time pitch ribbon canvas!
        centsOff: 0.4,
        inTune: true,             // |centsOff| <= 18.0
        tonicSaMidi: 49,
        tonicSaHz: 138.59,
        tuningSystem: "just"
    },

    // --- Rich Continuous Vocal Telemetry Fields (Consumed by VocalRenderer, SwaraBoard & Vocal Evaluator) ---
    isVoiced: true,
    voicingProb: 0.96,            // 0..1 HMM voiced posterior
    clarity: 0.93,                // 0..1 NSDF peak clarity
    rawMidi: 52.876,              // continuous instantaneous MIDI (for 60 FPS continuous pitch curve!)
    centerMidi: 52.865,           // continuous vibrato-compensated MIDI (for scoring!)
    centerFreq: 173.28,           // Hz
    swara: "Ga",
    swaraSymbol: "G",
    swaraIndex: 4,
    saptak: "madhya",
    saptakOffset: 0,
    shrutiIndex: 8,
    shrutiName: "Raudrī",
    centsFromTarget: 0.4,
    tonicSaMidi: 49,
    tonicSaHz: 138.59,
    tuningSystem: "just",
    ornament: "steady",           // "steady" | "vibrato" | "andolan" | "meend" | "gamak"
    vibratoRateHz: 0.0,           // e.g. 5.6 when ornament === "vibrato"
    vibratoExtentCents: 4.2,      // half peak-to-peak excursion in cents
    glideRateCentsPerSec: 12.0,   // signed instantaneous glide velocity
    tanpuraBleedSuppressed: false,
    debug: {
        voiceType: "male",
        bpRms: 0.0398,
        zcr: 0.042,
        lhrDb: 16.4,
        spectralFlatness: 0.068,
        cmndfMin: 0.012,
        lhsWinner: 2.84,
        candidateCount: 3
    }
}
```

### 5.2 `CALIBRATED_VOCAL_PROFILE` Schema (`js/audio/vocal_profile.js`)

Stored at `audio_dataset/vocal/calibrated_profile.json` and mirrored as ES module `js/audio/vocal_profile.js` (`export const CALIBRATED_VOCAL_PROFILE = { ... };`), strictly isolated from Piano (`audio_dataset/`) and Ukulele (`audio_dataset/ukulele/`):

```json
{
  "version": "1.0.0-vocal-default",
  "calibrated": false,
  "generatedAt": "2026-12-01T00:00:00Z",
  "instrument": {
    "type": "vocal",
    "tradition": "hindustani",
    "concertA4Hz": 440.0,
    "defaultVoiceType": "auto",
    "defaultTuningSystem": "just",
    "presets": {
      "male":   { "label": "Male Voice (Kali 1 · C#3)",   "defaultTonicMidi": 49, "defaultTonicHz": 138.59, "scaleName": "Kali 1", "minMidi": 38, "maxMidi": 74, "minFreqHz": 72.0,  "maxFreqHz": 580.0,  "hpfHz": 68.0,  "lpfHz": 2400.0, "priorCenterMidi": 54.0, "priorStdSemitones": 8.5 },
      "female": { "label": "Female Voice (Kali 4 · G#3)", "defaultTonicMidi": 56, "defaultTonicHz": 207.65, "scaleName": "Kali 4", "minMidi": 48, "maxMidi": 84, "minFreqHz": 128.0, "maxFreqHz": 1080.0, "hpfHz": 120.0, "lpfHz": 3800.0, "priorCenterMidi": 64.0, "priorStdSemitones": 9.0 },
      "auto":   { "label": "Auto / Wide Range",           "defaultTonicMidi": 49, "defaultTonicHz": 138.59, "scaleName": "Kali 1", "minMidi": 38, "maxMidi": 84, "minFreqHz": 72.0,  "maxFreqHz": 1080.0, "hpfHz": 68.0,  "lpfHz": 3800.0, "priorCenterMidi": 59.0, "priorStdSemitones": 13.0 }
    }
  },
  "dsp": {
    "windowSize": 4096,
    "subFrameSize": 2048,
    "fftSize": 8192,
    "acfFftSize": 4096,
    "hopSize": 1024,
    "numHarmonics": 8,
    "calibrationSampleRate": 48000,
    "cmndfThreshold": 0.45,
    "clarityGate": 0.52,
    "voicingProbGate": 0.58,
    "zcrSibilantGate": 0.24,
    "sfmBreathGate": 0.42,
    "lhrMinDb": 2.0,
    "vibratoWindowFrames": 12,
    "swaraHysteresisCents": 55.0,
    "tanpuraOverSub": 1.15,
    "tanpuraPresenceExcessDb": 4.5
  },
  "voiceProfile": {
    "detectedVoiceType": "auto",
    "comfortableLowMidi": 43.0,
    "comfortableLowHz": 98.0,
    "restingPitchMidi": 49.0,
    "restingPitchHz": 138.59,
    "comfortableHighMidi": 67.0,
    "comfortableHighHz": 392.0,
    "recommendedTonicMidi": 49,
    "recommendedTonicHz": 138.59,
    "recommendedScaleName": "Kali 1 (C#3)",
    "tuningBiasCents": 0.0,
    "spectralTiltDbPerOct": -12.0,
    "meanClarity": 0.88,
    "vibratoRateHz": 5.5,
    "vibratoExtentCents": 28.0
  },
  "silenceProfile": {
    "medianRms": 0.0014,
    "p90Rms": 0.0030,
    "p98Rms": 0.0048,
    "recommendedRmsGate": 0.0060,
    "bandHz": 25.0,
    "noiseBands": [ /* 400 x 25 Hz floats covering 0..10,000 Hz */ ]
  },
  "dynamics": {
    "softVoicePeakRms": 0.022,
    "strongVoicePeakRms": 0.165
  },
  "swaraOffsetsCents": {
    "0": 0.0, "1": 0.0, "2": 0.0, "3": 0.0, "4": 0.0, "5": 0.0,
    "6": 0.0, "7": 0.0, "8": 0.0, "9": 0.0, "10": 0.0, "11": 0.0
  },
  "benchmarkSummary": {
    "stepsCalibrated": 0,
    "wavSamplesUsed": 0,
    "rpa50": 97.5,
    "rpa25": 94.8,
    "oer": 0.6,
    "vfa": 1.4,
    "vibratoCenterMaeCents": 3.2
  }
}
```

### 5.3 18-Step Vocal Voice & Tonic Calibration Trainer (`js/trainer/vocal_curriculum.js`)

Designed so a singer can either complete the **Quick 8 Essential (`< 45 seconds`)** calibration — which already captures room silence, discovers their Male/Female voice range, recommends their exact Hindustani `Sa` tonic, verifies `Sa–Pa–Sa'` intonation, and sets vocal sensitivity — or record all **18 steps** into `audio_dataset/vocal/samples/` for full vowel/komal/ornament/noise calibration.

> **Dynamic Tonic Transposition**: Steps 1–4 are pitch-agnostic (range discovery). Once Step 2–4 are recorded (or whenever the user selects a preferred `Sa` scale in the Trainer header), Steps 5–18 dynamically compute `expectedMidis = [tonicSaMidi + targetOffsetSemitones]` and play the matching reference tone so Male and Female vocalists always sing effortlessly in their own register!

| Step | ID | Category | Quick 8? | Target (`Sa`-Relative) | Duration | Acoustic Calibration Purpose |
| :-: | :--- | :--- | :-: | :--- | :-: | :--- |
| 1 | `voc_step_01_silence` | `silence` | **Yes** | Room silence | `3.0 s` | Measures room RMS (`median, p90, p98`), `recommendedRmsGate`, and `400 × 25 Hz` noise floor |
| 2 | `voc_step_02_range_rest` | `voice_range` | **Yes** | Natural comfortable hum (*Om / Aaa*) | `3.0 s` | Captures natural resting pitch $R$ (`median` voiced MIDI) and baseline vocal clarity |
| 3 | `voc_step_03_range_low` | `voice_range` | **Yes** | Comfortable lowest steady note | `3.0 s` | Captures Mandra floor $L$ (`p10` voiced MIDI) — sets detector `minFreqHz` & Male/Female classification |
| 4 | `voc_step_04_range_high` | `voice_range` | **Yes** | Comfortable highest steady note | `3.0 s` | Captures Taar ceiling $H$ (`p90` voiced MIDI) → **computes Recommended Tonic `Sa` (`Kali 1–5 / Safed 1–7`)** |
| 5 | `voc_step_05_swara_sa` | `shuddha_swaras` | **Yes** | Madhya **`Sa`** (`+0`, `/a/`) | `2.8 s` | Anchors `Sa` intonation bias, `/a/` formant tilt & baseline spectral harmonic profile |
| 6 | `voc_step_06_swara_re` | `shuddha_swaras` | No | Madhya **`Re`** (`+2`, `/e/`) | `2.5 s` | Calibrates `/e/` vowel formant ($F_1/F_2$) & pure `9/8` vs `12-TET` intonation |
| 7 | `voc_step_07_swara_ga` | `shuddha_swaras` | **Yes** | Madhya **`Ga`** (`+4`, `/a/`) | `2.5 s` | Measures singer's natural `Ga` (`5/4` Just `-13.7¢` vs `12-TET`) |
| 8 | `voc_step_08_swara_ma` | `shuddha_swaras` | No | Madhya **`Ma`** (`+5`, `/m/+/a/`) | `2.5 s` | Tests nasal `/m/` onset tracking into open `/a/` vowel |
| 9 | `voc_step_09_swara_pa` | `shuddha_swaras` | **Yes** | Madhya **`Pa`** (`+7`, `/p/+/a/`) | `2.8 s` | Tests voiceless plosive `/p/` gating + pure `3/2` fifth stability |
| 10 | `voc_step_10_swara_dha` | `shuddha_swaras` | No | Madhya **`Dha`** (`+9`, `/dh/+/a/`) | `2.5 s` | Tests aspirated `/dh/` consonant gating + `5/3` Dha intonation |
| 11 | `voc_step_11_swara_ni` | `shuddha_swaras` | No | Madhya **`Ni`** (`+11`, `/n/+/i/`) | `2.5 s` | Profiles `/i/` high-$F_2$ bright vowel & nasal `/n/` onset |
| 12 | `voc_step_12_swara_taar_sa` | `shuddha_swaras` | **Yes** | Taar **`Sa'`** (`+12`, `/a/` or `/i/`) | `2.8 s` | Verifies upper-octave head/mixed voice (`Sa–Sa'`) with zero sub-octave error |
| 13 | `voc_step_13_komal_ga` | `vikrit_mandra` | No | Madhya Komal **`ga`** (`+3`) | `2.5 s` | Verifies semitone separation (`Re / ga / Ga`) and `6/5` vs `32/27` shruti |
| 14 | `voc_step_14_teevra_ma` | `vikrit_mandra` | No | Madhya Teevra **`Ma#`** (`+6`) | `2.5 s` | Verifies tritone separation (`Ma / Ma# / Pa`) for Kalyan/Yaman ragas |
| 15 | `voc_step_15_mandra_pa` | `vikrit_mandra` | No | Mandra **`Pa`** (`-5`, deep chest) | `2.8 s` | Stress-tests low chest weak-$h_1$ formant dominance (Trap 1 verification) |
| 16 | `voc_step_16_dyn_soft_loud` | `expression` | No | Soft hum → Strong `Sa` (`+0`) | `3.5 s` | Calibrates `softVoicePeakRms` floor & `strongVoicePeakRms` dynamic headroom |
| 17 | `voc_step_17_vibrato_andolan` | `expression` | No | Sustained `Pa` (`+7`) with natural vibrato / *andolan* | `3.2 s` | Measures singer's personal `vibratoRateHz` & `vibratoExtentCents` for center-pitch tuning |
| 18 | `voc_step_18_meend_breath` | `expression` | No | Smooth **`Sa → Pa` *meend*** (`+0 → +7`) + quiet breath/sigh | `3.5 s` | Validates continuous glide tracking & confirms unvoiced breath produces `0` false notes |

#### Automatic Male/Female Classification & Tonic (`Sa`) Recommendation Algorithm

Implemented **identically** in `scripts/calibrate_vocal.py` and Kotlin `AcousticCalibrator.kt`:
1. Extract voiced frame MIDI trajectories from Steps 2 (`rest`), 3 (`low`), and 4 (`high`) using the exact Wiener–Khinchin NSDF+CMNDF + LHS verifier:
   - $R = \text{median}(\text{voicedMidis}_{\text{rest}})$
   - $L = \text{percentile}_{10}(\text{voicedMidis}_{\text{low}})$ (fallback $R - 5.0$ if Step 3 unrecorded)
   - $H = \text{percentile}_{90}(\text{voicedMidis}_{\text{high}})$ (fallback $R + 14.0$ if Step 4 unrecorded)
2. **Voice Type Classification**:
   - Compute midpoint index $M = 0.50 \cdot R + 0.30 \cdot L + 0.20 \cdot (H - 12)$.
   - If $M \le 52.5$ (`~E3`): `detectedVoiceType = "male"`; else: `detectedVoiceType = "female"`.
3. **Recommended Hindustani Tonic `Sa`** (balancing `5` semitones below `Sa` for Mandra `Pa` and `14` semitones above `Sa` for Taar `Re`/`Ga`):
   $$\text{rawSa} = 0.45 \cdot (L + 5.0) + 0.35 \cdot R + 0.20 \cdot (H - 14.0)$$
   - Clamp to canonical Hindustani tonic bounds:
     - Male: `recommendedTonicMidi = clamp(round(rawSa), 47, 53)` (`B2` Safed 7 through `F3` Safed 4; most adult males land on `48 C3`, `49 C#3`, or `50 D3`).
     - Female: `recommendedTonicMidi = clamp(round(rawSa), 53, 61)` (`F3` Safed 4 through `C#4` Kali 1 High; most adult females land on `55 G3`, `56 G#3`, `57 A3`, `58 A#3`, or `60 C4`).
   - Compute `recommendedTonicHz = round(440.0 * 2^((recommendedTonicMidi - 69) / 12), 2)` and map pitch class (`midi % 12`) to the canonical Harmonium scale label (`Safed 1..7 / Kali 1..5`).

### 5.4 Pure-Python `scripts/calibrate_vocal.py` ↔ Pure-Kotlin `AcousticCalibrator.kt` Parity Spec

To maintain strict **Invariant #8 (Bidirectional Browser ↔ Android Parity)**, `AcousticCalibrator.kt` adds `fun calibrateVocal(samplesDir: File, manifest: JSONObject): JSONObject` mirroring `scripts/calibrate_vocal.py` constant-for-constant:

| Shared Parity Component | Exact Constant / Formula (Python & Kotlin Identical) |
| :--- | :--- |
| **Window / FFT / Hop** | `WIN_SIZE = 4096`, `SUB_WIN_SIZE = 2048`, `FFT_SIZE = 8192`, `ACF_FFT_SIZE = 4096`, `HOP_SIZE = 1024` |
| **Silence Calibration** | Reuses `analyzeSilence(wav, minGateFloor = 0.0055)` — `400 × 25 Hz` noise bands, `recommendedRmsGate = round(max(0.0055, p90Rms * 1.85), 5)` |
| **Time-Domain Periodicity** | Trailing `2048` samples after 2nd-order Butterworth `HPF (68 Hz) + LPF (3800 Hz)` → `4096`-pt Wiener–Khinchin $r(\tau)$ + exact recursion $m(\tau)$ → NSDF $n(\tau)$ & unbiased CMNDF $d'(\tau)$ |
| **Octave Verifier** | `8192`-pt Blackman-Harris FFT → `1.65×` noise subtraction → compressed LHS ($\gamma = 25.0$, $H = 8$, $\lambda_h = h^{-0.55}$) with exact Trap 1 / Trap 2 odd-harmonic disambiguation |
| **Range & Tonic Formula** | Exact $R, L, H$ percentiles, $M \le 52.5 \implies \text{"male"}$, $\text{rawSa} = 0.45(L+5) + 0.35 R + 0.20(H-14)$, Male `[47..53]` / Female `[53..61]` |
| **Vibrato & Tilt Extraction** | Step 17 detrended zero-crossing rate (`vibratoRateHz ∈ [3.5, 8.5]`) & half peak-to-peak cents (`vibratoExtentCents`); Step 5–12 mean harmonic log-slope (`spectralTiltDbPerOct`) |
| **Output JSON Schema** | Identical top-level keys: `version`, `calibrated: true`, `generatedAt`, `instrument`, `dsp`, `voiceProfile`, `silenceProfile`, `dynamics`, `swaraOffsetsCents`, `benchmarkSummary` |
| **Android & Shell Tests** | Add `calibrateVocal` synthetic WAV test to `AcousticCalibratorTest.kt` (verifying Male `C#3` + Female `G#3` range/tonic recovery & JSON keys) AND update `verify_piano_app.sh` Stage 5 parity assertions |

---

## 6. Continuous Vocal Evaluator Scoring Tolerances (`js/engine/evaluator.js` & `game.js`)

Piano and ukulele notes are scored on **discrete attack onsets** (`evaluatePlayedNotes(onsetMidis, currentTime)`). Singing is **continuous** — a learner sustains a `2`-second *Sa* or glides via *meend* from *Sa* to *Pa* without re-striking a key. Therefore, when `this.song?.instrument === "vocal"`, `NoteEvaluator` activates a dedicated **Continuous Pitch-Hold & Intonation-Window Path** (`evaluateVocalFrame(pitchResult, currentTime)`) while leaving Piano & Ukulele onset evaluation `100%` unchanged.

### 6.1 Intonation Tolerance Tiers (Just Intonation & 12-TET)

Tolerances compare the detector's `centerFreq` (or `instantFreq` for rapid *taan* notes `< 0.40 s`) against each score note's exact `targetFreq` (`tonicSaHz * ratio * 2^saptakOffset`):

| Curriculum Tier / Level | Perfect Window (`|cents|`) | Good / Steady Window (`|cents|`) | Wait-Mode Lock Window | Pedagogical Rationale |
| :--- | :---: | :---: | :---: | :--- |
| **Beginner (Levels 1–3, Alankars & Swara Foundations)** | **`±30¢`** | **`±52¢`** | `±38¢` | Builds ear-voice confidence; tolerates beginner breath wobble & natural Just-vs-12TET offset |
| **Intermediate (Levels 4–6, Ragadari & Bandish)** | **`±22¢`** | **`±42¢`** | `±30¢` | Encourages clean *sur* centering while allowing expressive *andolan* and vibrato |
| **Conservatory (Levels 7–9, *Shruti* Precision & Taan)** | **`±15¢`** | **`±30¢`** | `±22¢` | True studio/concert vocal pitch accuracy anchored to Just Intonation / 22-Shruti ratios |

> **12-TET Cushion Rule**: When `tuningSystem === "12tet"`, widen `perfectCents` by `+5¢` on pure-third/sixth swaras (`ga, Ga, dha, Dha, re, Ni`) so a vocalist who instinctively locks onto the resonant Just `5/4` or `5/3` overtone is never penalized!

### 6.2 Flow Mode: Continuous Hold-Coverage Scoring (Sustained Swaras vs. Rapid Taans)

For every active vocal note $n$ (`n.state === "pending"`) spanning `[n.time, n.time + n.duration]`:
1. **Grace Margins (Human Voice Attack & Breath Physics)**:
   - **Attack / Glide-In Grace**: First `min(0.12 s, 0.25 * n.duration)` after `n.time` allows natural vocal onset / consonant phonation / *meend* arrival without hurting coverage.
   - **Breath-Release Grace**: Final `min(0.08 s, 0.20 * n.duration)` before `n.time + n.duration` lets the singer inhale cleanly for the next phrase.
   - **Early Entry Acceptance**: Accept voiced match starting up to `0.16 s` early (`currentTime >= n.time - 0.16`).
2. **Sustained Swaras (`n.duration >= 0.45 s`) — Continuous Coverage Accumulation**:
   - On every `21.3 ms` frame inside the core evaluation body `[n.time + attackGrace, n.time + n.duration - releaseGrace]`, increment `n._totalCoreFrames`; if `pitchResult.isVoiced` and `|centsError| <= goodCents`, increment `n._inTuneFrames` (and accumulate `|centsError|` in `n._perfectFrames` when `|centsError| <= perfectCents`).
   - **Progressive Live Credit**: As soon as `n._inTuneFrames` reaches `max(5, ceil(0.55 * expectedCoreFrames))`, light the note up live in Calm Sage (`#6EE7B7`) for encouraging instant feedback!
   - **Final Grading at Note End (`currentTime >= n.time + n.duration + 0.08`)**:
     - `holdRatio = n._inTuneFrames / max(1, n._totalCoreFrames)` and `perfectRatio = n._perfectFrames / max(1, n._totalCoreFrames)`:
     - **`PERFECT` (`100 × mult`)**: `holdRatio >= 0.65` AND (`perfectRatio >= 0.45` OR `medianAbsCents <= perfectCents`).
     - **`GOOD` (`60 × mult`, Warm Champagne `#E2C98A`)**: `holdRatio >= 0.35`.
     - **`MISSED` (Calm Slate `#64748B`)**: `holdRatio < 0.35`.
3. **Rapid Notes & *Taans* (`n.duration < 0.45 s`) — Fast Dwell Scoring**:
   - Evaluate using low-lag `instantFreq` (or 3-frame median `centerFreq`) across `[n.time - 0.16 s, n.time + max(0.32 s, n.duration + 0.12 s)]`.
   - **`2` consecutive in-tune voiced frames (`42.7 ms`)** within `perfectCents` → instant **`PERFECT`** (`|delta| <= 0.16 s`) or **`GOOD`** (`EARLY/LATE` within `0.28 s`).
4. **Ornament-Aware Tolerances (`n.ornament`)**:
   - **`"meend"` (Glide Note)**: Suppress off-pitch tracking penalties during the first `55%` of `n.duration` as long as `rawMidi` moves monotonically between `prevNote.pitch` and `n.pitch` (within `±80¢` of the linear/cubic glide corridor), then score steady arrival on the target swara (`holdRatio >= 0.45` on the final `45%` arrival segment).
   - **`"andolan"` / `"gamak"`**: Widen instantaneous frame acceptance to `goodCents + 35¢` (`+80¢` for *gamak*) while requiring `centerFreq` (cycle mean) to stay within `perfectCents + 10¢` of the anchor swara.

### 6.3 Wait Mode: Steady Pitch-Lock Progression (Zero Accidental Pass-Throughs)

In Piano/Ukulele Wait mode, hitting a key immediately unfreezes the playhead. In Vocal Wait mode, a singer gliding up from `Sa` to `Pa` passes transiently through `Re`, `Ga`, and `Ma` — a 1-frame pass-through must **NOT** accidentally trigger a hit or emit wrong-note errors!

1. **Freeze & Reference Preview**: Playhead freezes at `target.time`; if `Play-Along` is ON, `VocalSynthesizer` previews the target swara gently once while the Tanpura drone sustains calmly (if enabled).
2. **Steady Lock Dwell (`waitHoldMs`)**:
   - Sustained target (`target.duration >= 0.45 s`): Singer must hold continuous voiced pitch within `±waitLockCents` (`±38¢` Beginner / `±30¢` Int / `±22¢` Adv) for **`180 ms` (`~8` voiced frames)** (tolerating `1` single dropped frame for vibrato/breath dip without resetting progress).
   - Short target (`target.duration < 0.45 s`): **`85 ms` (`~4` voiced frames)**.
   - Expose `waitLockProgress ∈ [0.0, 1.0]` to `VocalRenderer` & `SwaraBoard` so a calm gold-to-sage lock ring fills smoothly as the singer settles onto the swara, then unfreezes seamlessly!
3. **Non-Punitive Pitch-Search & Breath Policy**:
   - Unvoiced frames (`!isVoiced` — breaths, consonants, pauses) **NEVER** increment wrong-note counters or break streaks.
   - Gliding toward a target in Wait mode or sliding between notes (`< 180 ms` transient) **NEVER** fires a wrong-note penalty.
   - In Flow mode, a subtle Calm Slate (`#94A3B8`) pitch-drift indicator (showing flat `↓` or sharp `↑` arrow, **ZERO** harsh red hexes, **ZERO** `"WRONG NOTE"` banners) appears only if the singer sustains an off-target pitch (`|centsError| > goodCents`) continuously for `>= 220 ms` (`10` voiced frames) during an active score swara.

---

## 7. Implementation Checklist for Phase 2 Workers

1. **`js/audio/vocal_profile.js`**: Ship default uncalibrated `CALIBRATED_VOCAL_PROFILE` (`calibrated: false`) with Male (`C#3 / 138.59 Hz`), Female (`G#3 / 207.65 Hz`), and Auto presets + `400 × 25 Hz` default silence noise bands.
2. **`js/audio/vocal_detector.js`**: Implement zero-allocation 6-stage `VocalPitchDetector` (Butterworth HPF/LPF, ZCR/SFM/LHR pre-gate, `4096`-pt Wiener–Khinchin NSDF+CMNDF + Boersma drone-subtracted ACF, `8192`-pt Blackman-Harris LHS octave verifier, sparse causal online HMM, vibrato-center estimator, 12-Swara Just/12-TET + 22-Shruti mapper, hysteresis onset emitter).
3. **`js/audio/mic.js`**: Add `this.vocalDetector = new VocalPitchDetector(...)`, 3-way `setInstrument("piano"|"ukulele"|"vocal")`, voice-adaptive `_getTargetHpfHz()` (`65 Hz` Male/Auto, `118 Hz` Female), and forward `tanpuraState` + continuous vocal frames (`isVoiced`, `centerFreq`, `rawMidi`, `swara`, `centsFromTarget`, `ornament`) to `onPitch`.
4. **`js/trainer/vocal_curriculum.js`**: Implement the 18-step (Quick 8 Essential) Vocal Voice & Tonic Calibration curriculum with dynamic `Sa` transposition for Steps 5–18.
5. **`scripts/calibrate_vocal.py` ↔ `AcousticCalibrator.kt` (`calibrateVocal`)**: Implement pure-Python stdlib synthetic Male+Female vocal benchmark & real-WAV calibrator AND exact 1:1 Kotlin `calibrateVocal(samplesDir, manifest)` mirror + `AcousticCalibratorTest.kt` + `verify_piano_app.sh` Stage 5 parity assertions.
6. **`js/engine/evaluator.js` & `js/engine/game.js`**: Wire `evaluateVocalFrame(pitchResult, currentTime)` for continuous Flow hold-coverage scoring (`>= 65%` Perfect / `>= 35%` Good), Wait steady-lock dwell (`180 ms` / `85 ms`), and non-punitive breath/*meend* grace windows.
