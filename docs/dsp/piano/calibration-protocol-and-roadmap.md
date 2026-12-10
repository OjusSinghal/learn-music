> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Piano DSP](./README.md)

# Piano DSP — Acoustic Calibration Protocol & Implementation Roadmap

## 4. Would Providing Audio Data of Your Piano Help?

### Direct Answer: **YES, Substantially.**

Providing recorded audio of your piano playing individual notes and chords is one of the highest-leverage assets possible. Here is an in-depth breakdown of **why**, **how**, and **where** it creates a decisive advantage:

### 4.1 Custom Instrument Inharmonicity & Timbre Profiling ($B$ Coefficient)
Every physical piano is unique:
* A compact upright piano has short, stiff copper-wound and steel strings with a high inharmonicity coefficient ($B \approx 0.001 - 0.003$).
* A 7-foot or 9-foot grand piano has long strings with minimal inharmonicity ($B \approx 0.0003$).
* Hammer felt hardness varies: a worn or lacquered hammer produces sharp, bright high partials, while soft felt produces mellow, muted partials.

If we have clean recordings of your piano's individual notes, we can run high-resolution spectral peak estimation on each note to extract:
1. The **exact partial frequencies** $f_1, f_2, \dots, f_{10}$ for your specific strings.
2. The exact inharmonicity parameter $B$ per register.
3. The normalized spectral template dictionary $W$ for **Approach 2 (Score-Informed)** or **Approach 3 (NMF)**.

This eliminates the mismatch that occurs when a generic algorithm assumes ideal mathematical harmonics.

### 4.2 Room Acoustics & Microphone Equalization (Spectral Whitening)
When you practice, the sound does not travel directly into the algorithm—it travels through:
1. **Your room's acoustics**: Standing waves create room resonances (e.g., a strong peak at $110\text{ Hz}$ or a dead zone at $250\text{ Hz}$) and reverberant decay (RT60).
2. **Your microphone's frequency curve**: Built-in laptop microphones (such as on MacBooks) feature steep high-pass roll-offs below $80 - 100\text{ Hz}$ to reject desk vibrations, and aggressive presence boosts between $2\text{ kHz} - 5\text{ kHz}$ to optimize human speech intelligibility.

By analyzing a recording of your piano and ambient room silence, we can compute an **inverse calibration filter** (pre-emphasis / spectral whitening curve):
$$H_{\text{eq}}(f) = \frac{1}{\sqrt{|H_{\text{room+mic}}(f)|^2 + \epsilon}}$$
Applying this lightweight filter in the Web Audio graph immediately flattens the frequency response, preventing bass notes from disappearing and high notes from falsely triggering on key clicks.

### 4.3 Objective Ground-Truth Evaluation & Regression Test Suite
In signal processing and machine learning, **you cannot improve what you cannot measure**. 

Currently, evaluating pitch detection changes requires opening the browser, playing notes live on your piano, and subjectively seeing if notes turn green. This makes rapid iteration nearly impossible.

With recorded audio files accompanied by known MIDI timestamps:
* We can build an automated headless test runner (in Python or Node.js).
* We can benchmark candidate detectors against your real recordings and output quantitative metrics:
  * **Frame Precision & Recall**: $\text{F}_1 = \frac{2 \cdot P \cdot R}{P + R}$
  * **Polyphonic Chord Accuracy**: Percentage of multi-note chords where all constituents are detected simultaneously.
  * **Mean Cent Error**: Accuracy of microtonal pitch measurement.
  * **Onset Latency & Jitter**: Milliseconds between physical hammer strike and detected note-on.
  * **Octave Confusion Rate**: Percentage of $f_0$ detections mistaken for $2f_0$ or $f_0/2$.

### 4.4 Neural Model Threshold Calibration (Basic Pitch)
If we use a deep-learning model like Spotify's Basic Pitch, the model produces continuous probabilities ($0.0 - 1.0$) for note onset and frame presence. 

Default thresholds (`onset_threshold = 0.5`, `frame_threshold = 0.3`) are trained on academic datasets (like MAESTRO and MAPS) recorded on high-end Disklavier grand pianos in studio settings. On a real acoustic piano in a domestic room:
* Sustain resonance often causes notes to remain above `frame_threshold` long after release (creating sticky visual notes).
* Soft attacks ($p$) on heavy upright actions can fail to cross `onset_threshold = 0.5`.

Your audio data allows computing the **Receiver Operating Characteristic (ROC)** curve to find the exact optimal decision thresholds for your piano.

---

## 5. Recommended Audio Recording Protocol

If you choose to record your piano, following this standardized format will provide the highest possible data utility:

### Recording Setup
* **Microphone Position**: Place your laptop / microphone in the **exact location** where you normally keep it when practicing (e.g., on the piano music stand or desk next to you).
* **Audio Format**: Uncompressed WAV (`.wav`), $44.1\text{ kHz}$ or $48\text{ kHz}$, 16-bit or 24-bit, Mono or Stereo.
* **Recording Level**: Set input gain so that the loudest fortissimo notes peak around $-6\text{ dB}$ (avoid digital clipping / redlining).

### Data Collection Checklist

| Recording Item | Performance Instructions | Purpose |
| :--- | :--- | :--- |
| **1. Room Ambient Noise** | Record 10 seconds of complete silence in the room (no playing). | Profiles room noise floor, AC/fan hum, and mic hiss for the noise gate. |
| **2. 61-Key Register Survey (Single Notes)** | Play representative keys across all 5 octaves of the 61-key keyboard from leftmost key $C_2$ (Key #1, MIDI 36, $65.41\text{ Hz}$) through Middle $C_4$ (Key #25, MIDI 60) up to rightmost key $C_7$ (Key #61, MIDI 96, $2093\text{ Hz}$). Hold each note for ~2 seconds. | Generates individual spectral templates, inharmonicity coefficients, and fundamental frequencies across the full 61-key range. |
| **3. Dynamic Variations** | Strike Middle $C_4$ (Key #25) and representative keys ($C_2, C_3, C_4, C_5, C_6$) at Soft ($p$), Medium ($mf$), and Loud ($f$) dynamic levels. | Calibrates the RMS onset attack derivative across dynamic ranges. |
| **4. Two-Note Intervals (Dyads)** | Play common intervals around Middle C ($C_4$):<br>• Octave: $C_3 + C_4$<br>• Fifth: $C_4 + G_4$<br>• Major Third: $C_4 + E_4$ | Tests harmonic separation and verifies that octave partial collisions do not suppress root detection. |
| **5. Standard Chords (Triads & 4-Note)** | Play clean block chords:<br>• $C$ Major ($C_4 - E_4 - G_4$)<br>• $G$ Major ($G_3 - B_3 - D_4$)<br>• $A$ Minor ($A_3 - C_4 - E_4$)<br>• $F$ Major ($F_3 - A_3 - C_4$) | Serves as the primary benchmark dataset for polyphonic chord transcription. |
| **6. The D-Major Groove Motif** | Play the first 4 measures of the preloaded app song (Treble $B_4/D_5$ with Bass $B_2/G_2/D_3$). | Direct end-to-end regression test for the existing song library. |

---

## 6. Proposed Architectural Roadmap for Implementation

When ready to implement, the optimal architecture combines the low latency of DSP with the robustness of modern web standards:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   TARGET DUAL-ENGINE ARCHITECTURE                      │
└────────────────────────────────────────────────────────────────────────┘
                                 │
                     Audio Input (getUserMedia)
                                 │
                 ┌───────────────┴───────────────┐
                 ▼                               ▼
       [AudioWorklet Thread]            [Web Worker Thread]
    Score-Informed Fast Verifier        Polyphonic AMT Engine
     (Inharmonic Harmonic Sum)          (Spotify Basic Pitch ONNX)
                 │                               │
                 │ Low Latency (<10ms)           │ General Polyphony (~30ms)
                 │ Target Note / Chord Check     │ Full Keyboard Transcription
                 │                               │ & Wrong-Note Discovery
                 └───────────────┬───────────────┘
                                 │ Dispatched Note Events
                                 ▼
                    [Main UI / Game Thread]
                 ┌───────────────────────────────┐
                 │ • NoteEvaluator (Multi-Note)  │
                 │ • VisualizerRenderer (60 FPS) │
                 │ • 3D Piano Keyboard           │
                 └───────────────────────────────┘
```

### Phase 1: Evaluator & Game Engine Multi-Note Refactoring
* Update [`NoteEvaluator`](../../../js/engine/evaluator.js) to support **Chord Targets** in Wait Mode:
  * Instead of `currentWaitNote` holding a single note, it holds a `currentWaitChord` set (e.g. `{47, 71}`).
  * The engine unfreezes only when all notes in the active chord cluster are confirmed struck within a brief coincidence window (~100ms).
* Update Flow Mode evaluation to accept an array of simultaneous played notes `playedMidiArray` rather than a single integer.

### Phase 2: Audio Thread Offloading (AudioWorklet)
* Move audio capture and spectral processing off the browser main thread into an **`AudioWorkletProcessor`**.
* This eliminates audio dropouts and guarantees that heavy DSP will never drop frames on the 60 FPS Canvas visualizer.

### Phase 3: The Hybrid Polyphonic Pitch Engine
* **Primary Fast Path (Score-Informed Harmonic Verifier)**:
  * In Flow and Wait modes, test the expected score notes using inharmonic harmonic summation. Delivers instantaneous (<10ms) feedback for correct notes and chords.
* **Secondary Path (Basic Pitch ONNX Web / Web Worker)**:
  * Runs asynchronously in a background Web Worker.
  * Periodically verifies full-keyboard activity, accurately catching wrong notes, unexpected chord voicings, or free-play improvisation without sheet music.

### Phase 4: Custom Calibration Suite Integration
* Add an in-app "Calibrate Piano" modal:
  * Prompts the user to play 5 notes across the keyboard and 5 seconds of silence.
  * Automatically calculates local noise threshold, microphone EQ curve, and string inharmonicity factor.

---

## 7. Summary & Recommendations

1. **Polyphony requires departing from pure YIN**: YIN is fundamentally a monophonic algorithm. For chords and two-handed piano playing, it must be augmented with score-informed harmonic analysis or replaced with a polyphonic engine like Basic Pitch.
2. **Score-Informed Hypothesis Testing is the secret weapon**: Because the app knows the sheet music in advance, testing for expected notes is thousands of times faster and more accurate than unconstrained transcription.
3. **Your audio data is highly valuable**: If you provide audio recordings (even just an ambient noise sample, a chromatic scale, and a few chords), we can benchmark existing vs. new algorithms quantitatively, tune detection thresholds specifically to your instrument and room, and eliminate octave errors in the bass.

*(No changes have been made to the application codebase; all existing files remain intact).*

---

[↑ Section Hub](./README.md) · [← Detection Physics & Methods](./detection-physics-and-methods.md) · [28-WAV Calibration Benchmark →](./calibration-benchmark.md)
