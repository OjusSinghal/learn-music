> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / **Piano DSP**

# 🎹 Acoustic Piano Note Detection & Polyphonic Accuracy Research

**Document Version**: 1.0  
**Target Application**: Music Learner Piano Studio (`/Users/ojus/official/piano-app`)  
**Status**: Research & In-App Sound Collection Trainer Active (`js/trainer/`)

---

## Executive Summary

The Music Learner Piano application currently implements an acoustic listener using the **YIN pitch tracking algorithm** in [pitch.js](../../../js/audio/pitch.js) coupled with short-time RMS energy onset detection. While YIN is an industry-standard algorithm for **monophonic** audio (such as singing, flute, or single-note guitar leads), it is mathematically constrained to detecting a **single dominant periodicity**. 

When applied to an acoustic piano playing multiple notes simultaneously (chords, intervals, or two-handed staves), the superposition of complex harmonic series destroys the single periodic dip in the autocorrelation difference function. As a result, the current implementation exhibits:
1. **Total failure on chords / polyphony**: Drops into unpitched mode, misses notes, or arbitrarily latches onto whichever harmonic happens to dominate the frame.
2. **Octave ambiguity in the bass**: Missing or weak fundamental frequencies ($A_0 - C_2$) cause octave doubling/jumping.
3. **Severe main-thread computational overhead**: The $O(N^2)$ time-domain difference function runs on the browser's UI thread 60 times per second, executing over 4 million floating-point operations per frame.
4. **Single-note evaluator coupling**: The game evaluator in [evaluator.js](../../../js/engine/evaluator.js) expects a single target MIDI note at a time, making simultaneous multi-note evaluation in Wait Mode impossible.

**Key Finding on User Audio**: Providing audio recordings of your specific piano **will dramatically improve detection accuracy**. Beyond providing an objective ground-truth benchmark suite to quantitatively measure precision and recall, your recordings allow profiling the unique **string inharmonicity coefficient ($B$)**, measuring your room's acoustic resonance and microphone frequency roll-off, and calibrating detection thresholds for neural or dictionary-based models.

---

## Section Map

- **[Detection Pipeline, Piano Physics & Polyphonic Methods](./detection-physics-and-methods.md)** — Signal flow, bottlenecks, acoustic piano physics, and comparison of 4 polyphonic detection approaches.
- **[Calibration Data Protocol & Implementation Roadmap](./calibration-protocol-and-roadmap.md)** — Custom inharmonicity/whitening value, recording protocol, and 4-phase architecture roadmap.
- **[61-Key Acoustic Calibration & Benchmark Report](./calibration-benchmark.md)** — Empirical 19 single-key harmonic templates (`C2–C7`), LOOCV vs. zero-shot chord benchmarks (`94.74%` F1 / `100%` chord F1), and per-recording breakdown across all 28 WAVs.

---

[↑ Section Hub](../README.md) · [Detection Physics & Methods →](./detection-physics-and-methods.md)
