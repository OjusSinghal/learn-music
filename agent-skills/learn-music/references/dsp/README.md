> [SKILL.md](../../SKILL.md) / [References](../README.md) / **DSP & Calibration Playbook**

# Acoustic DSP, Calibration & Evaluator Playbook

Read the relevant instrument sheet before modifying any detector (`js/audio/*_detector.js`), tuner DSP (`js/{ukulele,guitar}/tuner_dsp.js`), `piano_worklet.js`, `mic.js`, `evaluator.js`, pure-Python calibrator (`scripts/calibrate_*.py`), or Kotlin `AcousticCalibrator.kt`.

## Leaf References

| Reference Sheet | Covers | Key Benchmarks |
| :--- | :--- | :--- |
| [`piano-dsp.md`](./piano-dsp.md) | 61-Key Piano empirical keyboard profile & 6-stage KL-NMF pipeline (`polyphonic_detector.js`) | `94.74%` LOOCV F1 · `100.0%` Recall · `100.0%` Chord F1 (`6/6`) |
| [`ukulele-dsp.md`](./ukulele-dsp.md) | High-G Ukulele 7-stage KL-NMF, Stage 1b/4/5/6/7 session fixes, 3-pair `stringProfiles` & 2+2 Tuner (`95 Hz` HPF) | `97.96%` real-WAV (`100%` strummed) · **`99.44%`** Dec 10 (`5/8` `100%`, `0` false wrongs) & **`97.31%`** Dec 9 · `100%` OOD |
| [`guitar-dsp.md`](./guitar-dsp.md) | Steel-String Guitar 7-stage KL-NMF, weak-$h_1$ bass gate, non-falling flux guard, 5-pair `stringProfiles`, 3+3 Tuner (`48 Hz` HPF) & 36-step protocol | `98.67%` Blind / `100%` Hybrid OOD (`31/31`) · `8/10` unified strums · `0` OctErr/FP · `10/10` 5-pair strings |
| [`vocal-dsp.md`](./vocal-dsp.md) | Hindustani Vocal 6-stage Wiener–Khinchin NSDF+CMNDF + LHS + HMM + Tanpura immunity & 18-step protocol | `100%` `RPA@50¢`/`RPA@25¢` · `0%` OER/VFA · `0` Silence/Tanpura FP · `2.5–3.4¢` JS MAE |
| [`latency-and-evaluator.md`](./latency-and-evaluator.md) | Acoustic Loopback Chirp FFT Correlator, Tap Calibrator, `NoteEvaluator` (`#5a/#5b/#5c`), `PracticeSessionRecorder` & Python ↔ Kotlin DSP parity lockstep | `<= 0.04 ms` loopback error · `0` FP · Exact Kotlin parity |

---

[↑ Reference Tree](../README.md) · [Piano DSP →](./piano-dsp.md)
