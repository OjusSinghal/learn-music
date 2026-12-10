> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Piano DSP](./README.md)

# Piano DSP — Signal Pipeline, Acoustic Physics & Polyphonic Methods

## 1. Deep Dive into the Current Implementation

### 1.1 Audio Pipeline & Signal Flow
The application's acoustic capture pipeline is structured as follows:

```
Microphone (getUserMedia)
  │ Raw Float32 PCM (44.1kHz / 48kHz, voice DSP disabled)
  ▼
[BiquadFilterNode] (High-pass at 45Hz, Q=0.7)
  ▼
[AnalyserNode] (fftSize = 4096 samples, ~92.8ms window)
  ▼
requestAnimationFrame (Main Thread, ~60 FPS)
  │ getFloatTimeDomainData()
  ▼
[PianoPitchDetector.detect()] in pitch.js
  ├─ Step 1: O(N²) Difference Function (tau: 21 to 801 samples)
  ├─ Step 2: Cumulative Mean Normalized Difference Function (CMNDF)
  ├─ Step 3: Absolute thresholding (yinThreshold = 0.15)
  ├─ Step 4: Parabolic interpolation on local minimum
  ├─ Step 5: Frequency to MIDI mapping & cents deviation
  └─ Step 6: RMS energy derivative onset detection (ΔRMS > 0.015, holdoff 90ms)
  ▼
[NoteEvaluator.evaluatePlayedNote()] in evaluator.js
  └─ Checks single playedMidi against currentWaitNote (Wait) or candidateNotes (Flow)
```

### 1.2 Identified Architectural Bottlenecks

#### A. Monophonic Mathematical Limitation
The core of YIN in [`PianoPitchDetector.detect()`](../../../js/audio/pitch.js#L51-L175) is the difference function:
$$d_t(\tau) = \sum_{j=1}^{W} \big(x_j - x_{j+\tau}\big)^2$$
When a single note of period $\tau_0$ is played, $d_t(\tau_0) \approx 0$. When two notes are played simultaneously (e.g., $C_4$ at $261.6\text{ Hz}$, period $168$ samples, and $G_4$ at $392.0\text{ Hz}$, period $112$ samples), the signal only repeats at the least common multiple of their periods ($337\text{ samples} \approx 130.8\text{ Hz} = C_3$, a subharmonic!). The normalized difference function:
$$d'_t(\tau) = \frac{d_t(\tau)}{\frac{1}{\tau}\sum_{j=1}^\tau d_t(j)}$$
rarely drops below the threshold $\theta = 0.15$. The algorithm falls back to the global search ([pitch.js, lines 95–108](../../../js/audio/pitch.js#L95-L108)), which either flags the buffer as `unpitched: true` (ignored by the game) or outputs a spurious subharmonic.

#### B. Main-Thread Computational Complexity ($O(N^2)$)
In [`PianoPitchDetector.detect()`](../../../js/audio/pitch.js#L63-L70):
```javascript
for (let tau = 0; tau < halfBuffer; tau++) {
    let diff = 0;
    for (let i = 0; i < halfBuffer; i++) {
        const delta = buffer[i] - buffer[i + tau];
        diff += delta * delta;
    }
    yinBuffer[tau] = diff;
}
```
For `bufferSize = 4096`, `halfBuffer = 2048`. The inner loop executes $2048 \times 2048 \approx 4,194,304$ iterations **every animation frame**. Running ~4.2 million floating-point operations at 60 Hz in the main JavaScript thread consumes substantial CPU resources, competing directly with Canvas rendering in [`VisualizerRenderer.render()`](../../../js/engine/renderer.js). Standard YIN avoids this by using Fast Fourier Transforms (FFT) via the Wiener-Khinchin theorem:
$$d_t(\tau) = r_t(0) + r_{t+\tau}(0) - 2 r_t(\tau)$$
where the autocorrelation $r_t(\tau)$ is computed via $\text{IFFT}(|\text{FFT}(x)|^2)$ in $O(N \log N)$ time.

#### C. Fixed Window Size vs. Heisenberg-Gabor Uncertainty
A fixed buffer of $4096$ samples at $44.1\text{ kHz}$ represents a time window of $92.8\text{ ms}$:
* **For Bass Notes ($A_1 = 55\text{ Hz}$)**: The period is $18.2\text{ ms}$. A $92.8\text{ ms}$ window contains only $\approx 5$ cycles, which is minimal for stable autocorrelation. For $A_0 = 27.5\text{ Hz}$, it contains only $2.5$ cycles.
* **For Treble Notes ($C_6 = 1046.5\text{ Hz}$)**: The period is $0.95\text{ ms}$. A $92.8\text{ ms}$ window contains over 97 cycles, introducing unnecessary temporal smearing and onset latency.

#### D. Evaluator State Machine is Single-Note Only
In [`NoteEvaluator.evaluateWaitMode()`](../../../js/engine/evaluator.js#L104-L155):
```javascript
const target = this.currentWaitNote || this.notes.find(n => n.state === "pending");
if (playedMidi === target.pitch) {
    target.state = "correct";
    // ...
    this.currentWaitNote = this.notes.find(n => n.state === "pending") || null;
}
```
In the preloaded song `"D-Major Groove"` in [library.js](../../../js/songs/library.js#L23-L26), both $B_4$ (MIDI 71) and $B_2$ (MIDI 47) have `time: 0.0`. In Wait Mode, the engine only selects the first pending note ($B_4$). Even if a polyphonic detector detected both notes, the engine would only accept $B_4$, immediately freeze on $B_2$, and demand the user strike them sequentially rather than as a unified chord.

---

## 2. Physics & Acoustic Challenges of Real Pianos

Acoustic pianos are among the most difficult instruments for Automatic Music Transcription (AMT). Understanding these acoustic phenomena is essential for designing an accurate detector:

```
┌────────────────────────────────────────────────────────────────────────┐
│                      ACOUSTIC PIANO CHALLENGES                         │
├────────────────────────────────┬───────────────────────────────────────┤
│ 1. String Inharmonicity        │ Overtones are sharp: fn ≈ n·f0·√(1+Bn²)│
├────────────────────────────────┼───────────────────────────────────────┤
│ 2. Missing Bass Fundamental    │ A0-C2 acoustic power is in 2nd-4th    │
│                                │ harmonics; speaker/mic cuts low end.  │
├────────────────────────────────┼───────────────────────────────────────┤
│ 3. Harmonic Collision / Chords │ Octaves & fifths share exact harmonic │
│                                │ frequencies (e.g. C3 partials in C4). │
├────────────────────────────────┼───────────────────────────────────────┤
│ 4. Attack Transient & Felt     │ Initial hammer strike produces wide-  │
│                                │ band percussive noise for 15-40ms.    │
├────────────────────────────────┼───────────────────────────────────────┤
│ 5. Sympathetic Resonance       │ Undamped strings vibrate sympathetically│
│                                │ when nearby strings are struck.       │
└────────────────────────────────┴───────────────────────────────────────┘
```

1. **String Inharmonicity ($B$ Parameter)**:
   Unlike ideal flexible strings, piano strings have physical stiffness, creating a shear restoring force. The frequencies of the partials deviate from exact harmonic integer multiples:
   $$f_n = n \cdot f_0 \cdot \sqrt{1 + B \cdot n^2}$$
   where $B$ is the inharmonicity coefficient (typically $10^{-4}$ in concert grands, but up to $10^{-3}$ or $3 \times 10^{-3}$ in short upright pianos). At the 8th partial, a note can be 30 to 60 cents sharp relative to ideal harmonic spacing. Generic comb filters or harmonic templates fail if they do not account for $B$.

2. **The "Phantom" Bass Fundamental**:
   On small upright pianos and consumer microphones, physical sound pressure at $A_0$ ($27.5\text{ Hz}$) or $C_1$ ($32.7\text{ Hz}$) is virtually non-existent. The human ear perceives the pitch because the auditory cortex reconstructs the fundamental from the difference between adjacent upper harmonics ($2f_0, 3f_0, 4f_0$). Monophonic pitch detectors that search for the lowest fundamental peak consistently misidentify bass notes as an octave or a twelfth higher ($2f_0$ or $3f_0$).

3. **Harmonic Overlap in Chords**:
   When playing a standard $C$ major triad ($C_4, E_4, G_4$):
   * The 3rd harmonic of $C_4$ ($3 \times 261.63 = 784.89\text{ Hz}$) aligns almost exactly with the 2nd harmonic of $G_4$ ($2 \times 392.00 = 784.00\text{ Hz}$).
   * In octaves ($C_3$ and $C_4$), **every single partial of $C_4$ directly collides with an even partial of $C_3$**. A simple peak detector cannot tell whether $C_4$ was struck or if $C_3$ is merely ringing loudly.

---

## 3. Best Ways to Improve Accuracy & Polyphonic Detection

To solve polyphony and improve accuracy, four viable algorithmic architectures exist for modern web browsers. Below is a comparative analysis:

### Approach 1: Lightweight Neural AMT — Spotify's Basic Pitch (Recommended for Unconstrained Transcription)

**How it Works**:  
Spotify's [Basic Pitch](https://github.com/spotify/basic-pitch) (Bittner et al., ICASSP 2022) is an open-source, multi-pitch estimation and note onset neural network designed specifically for lightweight client-side execution.
* **Front-end**: Computes a Constant-Q Transform (CQT) with harmonic stacking (evaluating fundamentals alongside their overtone channels).
* **Back-end**: Fully convolutional neural network with residual blocks and temporal convolutions.
* **Outputs**: Three synchronous output matrices across all 88 piano keys:
  1. `note_activations` ($T \times 88$): Frame-level probability of sustained notes.
  2. `onset_activations` ($T \times 88$): Exact strike attacks, separating re-struck notes from sustained ones.
  3. `contour_activations` ($T \times 88$): Microtonal pitch bend/cents deviation.
* **Web Deployment**: Available as `@spotify/basic-pitch` (TypeScript / TensorFlow.js) or exportable to **ONNX Runtime Web (`onnxruntime-web`)** executing via WebAssembly (WASM SIMD) or WebGPU.

**Performance & Latency**:
* Frame hop: 256 samples ($\approx 11.6\text{ ms}$ at $22.05\text{ kHz}$).
* Model size: ~15MB (quantized ONNX model: < 5MB).
* Inference time: 5–12ms per frame on modern Apple Silicon / WebGPU, easily running within a dedicated Web Worker without impacting the 60fps visualizer.

### Approach 2: Score-Informed Harmonic Hypothesis Testing (The Guided Play-Along Method)

**How it Works**:  
Interactive music-learning platforms do not perform unconstrained blind audio-to-sheet transcription during interactive play-along. Instead, **the application already knows the exact ground-truth score at timestamp $t$**.

Rather than asking the computationally hard question:
> *"Out of all $2^{88}$ possible key combinations, which subset is sounding right now?"*

The engine asks a simple, targeted hypothesis test:
> *"The score expects $\{B_2, B_4\}$. Does the incoming audio spectrum contain energy at the inharmonic partial frequencies of $B_2$ and $B_4$ with a sharp attack transient?"*

**Implementation Mechanics**:
1. At time $t$, obtain candidate note set $C = \{m_1, m_2, \dots, m_k\}$ from the active score.
2. Compute a fast 2048-point FFT using the Web Audio API or a small WASM FFT module.
3. For each candidate note $m_i$, evaluate the **Inharmonic Harmonic Energy Sum**:
   $$S(m_i) = \sum_{n=1}^{N_p} w_n \cdot |X(f_n(m_i, B))|^2$$
   where $f_n(m_i, B) = n \cdot f_0(m_i) \cdot \sqrt{1 + B \cdot n^2}$ and $w_n$ is a decaying harmonic weight (e.g., $1/\sqrt{n}$).
4. Compute an **Onset Contrast Metric**: Compare spectral energy at time $t$ against time $t - \Delta t$ specifically within the narrow frequency bands of candidate partials.
5. For "wrong note" detection, evaluate a small pool of adjacent distractor notes (e.g., semitones and fifths).

**Performance & Latency**:
* Extremely fast: < 0.5ms per frame.
* Zero external model dependencies (pure mathematical DSP in Web Audio / AudioWorklet).
* Virtually immune to octave confusion because upper harmonics are tested against the expected root.

### Approach 3: Real-Time Non-Negative Matrix Factorization (NMF) with Custom Spectral Dictionary

**How it Works**:  
NMF decomposes a magnitude spectrogram $V \in \mathbb{R}_{\ge 0}^{F \times T}$ into two low-rank non-negative matrices:
$$V \approx W \cdot H$$
* $W \in \mathbb{R}_{\ge 0}^{F \times 88}$: Pre-computed dictionary matrix where each column $k$ is the characteristic spectral template (fundamental + overtones + formant envelope) of piano key $k$.
* $H \in \mathbb{R}_{\ge 0}^{88 \times T}$: Activation matrix indicating the volume/presence of each key over time.

In real-time mode (Projective NMF or Non-Negative Least Squares), the dictionary $W$ is **fixed**, and the incoming spectral frame $v_t$ is projected onto $W$ to solve for $h_t$:
$$\min_{h_t \ge 0} D(v_t \,||\, W h_t) + \lambda \|h_t\|_1$$
where $D$ is the generalized Kullback-Leibler or Beta-divergence and $\|h_t\|_1$ enforces musical sparsity (preventing phantom notes).

### Approach 4: FFT-Accelerated Multi-Pitch Estimation (Iterative Spectral Subtraction / Klapuri's Sieve)

**How it Works**:
1. Compute the spectrum of the audio frame.
2. Identify the most prominent fundamental frequency using harmonic summation.
3. Subtract that note's estimated spectral footprint (fundamental + harmonics) from the spectrum.
4. Repeat the search on the residual spectrum to find the second note, third note, etc., until the residual falls below the noise floor.
* **Limitations**: Subtraction artifacts can either over-subtract (cancelling a real note that shares a harmonic) or under-subtract (leaving ghost notes).

---

### Comparison of Polyphonic Detection Methods

| Feature / Criteria | Current YIN (`pitch.js`) | Spotify Basic Pitch (ONNX) | Score-Informed Hypothesis Testing | Custom Dictionary NMF |
| :--- | :--- | :--- | :--- | :--- |
| **Polyphonic (Chords)** | ❌ No (Monophonic only) | ✅ Yes (Full 88 keys) | ✅ Yes (Targeted chord sets) | ✅ Yes (Polyphonic) |
| **Bass Accuracy ($A_0 - C_2$)** | ⚠️ Poor (Octave jumps) | ✅ High | ✅ Very High | ✅ High |
| **Inharmonicity Handling** | ❌ None | ✅ Learned by CNN | ✅ Exact formula ($B$ parameterized) | ✅ Exact (from templates) |
| **Latency** | ~90ms | ~25–35ms | **< 15ms** | ~20–30ms |
| **Browser CPU Footprint** | High ($O(N^2)$ main thread) | Moderate (WASM/WebGPU in Worker) | **Minimal (< 1% CPU)** | Low to Moderate |
| **Model / Asset Size** | 0 KB | ~5 MB (Quantized) | **0 KB** | ~200 KB (Templates) |
| **Works on Unseen Songs** | Monophonic only | ✅ Yes | Needs score metadata | ✅ Yes |
| **Wrong Note Catching** | Spurious on chords | ✅ High | ✅ Good (Distractor testing) | ✅ Good |

---

---

[↑ Section Hub](./README.md) · [← Piano DSP Hub](./README.md) · [Calibration Protocol & Roadmap →](./calibration-protocol-and-roadmap.md)
