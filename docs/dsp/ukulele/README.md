> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / **Ukulele DSP**

# Ukulele Acoustic Physics, Polyphonic DSP Research & Calibration Protocol

This research document establishes the acoustic foundations, polyphonic detection architecture, comparative ablation benchmarks, and 28-step WAV data collection protocol for the **Ukulele learning section** of the Music Learner Piano & Ukulele app. It targets **Standard Re-Entrant High-G Ukulele (`G4–C4–E4–A4`, MIDI `67, 60, 64, 69`, frets `0..12` spanning `C4 [60]` to `A5 [81]` / `C6 [84]`)** with built-in extensibility for **Linear Low-G (`G3 = 55`)**.

---

## Section Map

- **[Nylon Acoustic Physics & 7-Stage DSP Pipeline](./physics-and-pipeline.md)** — Re-entrant High-G physics, unison beating, fret-dependent inharmonicity, method comparison, and 7-stage KL-NMF + `122 ms` Strum-Aggregation architecture.
- **[Benchmarks, Recording Protocol & v2.0.0 Empirical Findings](./benchmarks-and-protocol.md)** — Quantitative ablation, 28/31-step WAV collection protocol, real-instrument discoveries, and v2.0.0 real-WAV & OOD synthetic results.

---

[↑ Section Hub](../README.md) · [Physics & 7-Stage Pipeline →](./physics-and-pipeline.md)
