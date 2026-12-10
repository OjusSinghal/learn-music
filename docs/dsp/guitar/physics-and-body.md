> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Guitar DSP](./README.md)

# Acoustic Guitar DSP — Physical Acoustics & Weak-h1 Bass Coupling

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

---

[↑ Section Hub](./README.md) · [← Guitar DSP Hub](./README.md) · [7-Stage Pipeline →](./pipeline-7-stage.md)
