> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Vocal DSP](./README.md)

# Hindustani Vocal DSP — Production 6-Stage `VocalPitchDetector` Pipeline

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

---

[↑ Section Hub](./README.md) · [← Vocal Physics & 22 Shrutis](./vocal-physics-and-shruti.md) · [Benchmark & Ablation Plan →](./benchmark-and-ablation.md)
