> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / **Guitar DSP**

# Steel-String Acoustic Guitar Physics, Polyphonic DSP Architecture, Tuner Spec & 36-Step Calibration Protocol

This engineering research specification establishes the acoustic physics, 7-stage polyphonic DSP architecture (`js/audio/guitar_detector.js`), calibration profile schema (`js/audio/guitar_profile.js`), Python/Kotlin offline & on-device calibration math (`scripts/calibrate_guitar.py` ↔ `AcousticCalibrator.calibrateGuitar`), dedicated sub-cent monophonic tuner engine (`js/guitar/tuner_dsp.js` & `js/guitar/tuner.js`), and complete **36-step acoustic WAV data collection protocol** (`js/trainer/guitar_curriculum.js`) for the **Acoustic Guitar learning section** of the Learn Music conservatory.

It targets a **6-string steel / phosphor-bronze acoustic guitar** (Dreadnought / OM / Grand Auditorium / Concert body) in standard linear tuning **`E2–A2–D3–G3–B3–E4` (`MIDI 40, 45, 50, 55, 59, 64`)**, frets `0..12` spanning **3 full octaves (`E2 [40, 82.41 Hz]` through `E5 [76, 659.25 Hz]`)**, with built-in DSP & tuner extensibility down to **`D2 (MIDI 38, 73.42 Hz)`** (*Drop D*, *Half-Step Down Eb*, *DADGAD*, *Open G*, *Open D*) and upper reach to **`G5 (MIDI 79, 783.99 Hz)`** (`42` dictionary pitches: `ABS_MIN_MIDI = 38 .. ABS_MAX_MIDI = 79`).

---

## Section Map

- **[Physical Acoustics, Weak-$h_1$ Bass & Soundbox Coupling](./physics-and-body.md)** — Comparative regime vs. Piano/Ukulele and dreadnought $A_0$/$T(1,1)$ coupling physics.
- **[Production 7-Stage `GuitarPolyphonicDetector` Pipeline](./pipeline-7-stage.md)** — Pre-allocated buffers and complete stage-by-stage steel-string DSP specification.
- **[`CALIBRATED_GUITAR_PROFILE` Schema & Real-WAV Calibration Math](./profile-and-calibration.md)** — Canonical JSON/JS schema, default dreadnought physics model, and Python ↔ Kotlin calibration math.
- **[Dedicated `GuitarTunerEngine` & 3+3 Headstock Spec](./tuner-spec.md)** — 4-stage sub-cent tuner DSP (`48 Hz` HPF), 6 tuning presets, and physically accurate 3+3 headstock geometry.
- **[36-Step (Quick 16) Data Protocol & Acceptance Criteria](./dataset-protocol-36-step.md)** — Recording setup, complete 36-step table, step object contract, and benchmark targets.

---

[↑ Section Hub](../README.md) · [Physics & Body Coupling →](./physics-and-body.md)
