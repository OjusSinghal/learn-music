> [SKILL.md](../../SKILL.md) / [DSP Playbook](./README.md) / **Latency Calibration, Evaluator & Kotlin Parity**

# Audio/BT Latency Calibration, `NoteEvaluator` & Python ↔ Kotlin DSP Lockstep

## 1. Audio & Bluetooth Loopback Latency Calibration (`js/audio/latency_calibrator.js`, `piano_worklet.js`, `mic.js`)
1. **Shared Hardware Clock (`mic.getAudioContext()` + `AudioWorkletGlobalScope.currentFrame`)**:
   - `PianoCaptureWorkletProcessor` supports `setCalibrationMode({ enabled: true/false })`, emitting raw `128`-sample `calChunk` payloads stamped with `currentFrame` while pausing `4096`-window detection (zero overhead when disabled).
   - `AcousticLoopbackCalibrator` schedules a `400 ms` `-36 dBFS` Bluetooth A2DP wake-up carrier + `7` Hann-tapered `25 ms` `900–4500 Hz` log-sweep chirps spaced `520 ms` apart strictly on `mic.getAudioContext()` (zero cross-context clock drift).
2. **Matched-Filter Cross-Correlation & Hardware Split**:
   - Pure-JS Float64 Radix-2 FFT analytic/Hilbert-envelope normalized cross-correlation (`correlatePulseLagMs`) + parabolic sub-sample interpolation + out-of-band noise-floor SNR (`searchMinMs: 0`, `searchMaxMs: 460`) achieves **`<= 0.04 ms` error** across `0 / 45 / 185 / 310 ms` + heavy noise/phase shifts and **`0` FP** on silence/white noise.
   - `analyzeLoopbackResults` filters low-SNR pulses and rejects MAD outliers to compute median `roundTripHwMs`, `jitterMs`, and `confidence` (`high | medium | low`).
   - `computeLatencySplit(roundTripHwMs, opts)` derives `audioVisualOffsetMs = roundTripHwMs - estimatedInputPlusDisplayMs` (`38 ms` desktop / `60 ms` Android WebView baseline, clamped `0..450 ms`), `micRoundTripMs` (`0..600 ms`), and `dspLatencyMs` (`42 ms`).
3. **Bluetooth HFP/SCO Guard, Strum `onsetDelayMs` & 8-Beat Tap Fallback**:
   - `PianoMicrophone` prefers Built-In non-Bluetooth microphones on `auto`, exposes `listInputDevices()`/`setInputDeviceId()`, flags `<= 16 kHz` HFP/SCO collapse (`isLikelyBluetoothSco`), and forwards Ukulele/Guitar strum-buffer `onsetDelayMs` (`0..160 ms`) into `GameEngine` so chord strums are never late-biased.
   - `TapBeatCalibrator` discards 2 warm-up taps and computes median visual offset + jitter across beats 3–8 (`66 BPM`, covering `0..450 ms` without beat wraparound).

## 2. `NoteEvaluator` Timing Windows, Beat-Clustered Priors & Boundary Guards (`js/engine/evaluator.js`)
- **Flow Single-Beat Prior Clustering (`getExpectedMidisAtTime`)**: Mirrors Wait Mode by clustering strictly to the single nearest pending enabled-hand beat (`<= 55 ms`), preventing lookahead priors from bleeding across consecutive beats on Piano, Ukulele, and Guitar.
- **Piano**: `perfectWindowSec = 0.14`, `goodWindowSec = 0.28`, outer off-time tier `offTimeWindowSec = 0.42` (`early`/`late` before `missed`), `55 ms` Wait chord cluster, `activeHands` register guard.
- **Ukulele**: `0.14 / 0.28 / 0.42 s`, `strumStaggerToleranceSec = 0.095` in Flow mode, skips pitch-register split, auto-credits simultaneous High-G unison sibling strings, enforces calibrated `(string, fret)` on 3 solo overlaps (`67/69/64`), plus 3 boundary guards:
  - **`#5a`**: `_isSustainedPreviousHit` anchored at `Math.min(n.time, n.hitTime ?? n.time) - 0.08`.
  - **`#5b`**: `_isTrailingDuplicateOfPreviousHit` preventing trailing beat `k` onsets from stealing beat `k+1` as `EARLY`.
  - **`#5c`**: `NoteEvaluator.isPostSongTail()` + `GameEngine` `inPostTail` guard preventing post-last-note bumps from registering as wrong notes.
- **Acoustic Guitar**: `0.14 / 0.28 / 0.42 s`, `guitarStrumStaggerToleranceSec = 0.125` in Flow mode (preserving Ukulele `0.095`), skips Piano register split, auto-credits simultaneous unison siblings, and enforces calibrated `(string, fret)` (`stringCalibrated && stringConfidence >= 0.78` or `explicitPosition`) across all 5 canonical pairs (`45/50/55/59/64`).
- **Vocal (`evaluateVocalFrame`)**: Continuous Flow hold-coverage (`>= 65%` Perfect → `"perfect"`, `38%..65%` or Good → `"good"`, `22%..38%` or shifted entry → `"early"`/`"late"`, `< 22%` → `"missed"`; tiered `±30¢/±22¢/±15¢` + `+5¢` 12-TET cushion, `120 ms` attack / `80 ms` release grace, `< 0.45 s` taan 2-frame dwell) + Wait steady pitch-lock (`180 ms` sustained / `85 ms` short, `1`-frame drop tolerance, `waitLockProgress ∈ [0, 1]`).
- **`PracticeSessionRecorder` & `analyze_session.py` Parity**: `accuracyBreakdown` computes `earlyCount`/`lateCount`/`earlyLateCount * 0.55` matching `GameEngine.getPerformanceSummary()` 1:1; `scripts/analyze_session.py` filters `hitQuality.lower() != "perfect"` case-insensitively.
- **Systematic Drift Monitor (`js/audio/timing_drift_monitor.js`)**: Deduplicates multi-note chords/strums by `chordGroupId` or `55 ms` earliest-onset anchor in Flow Mode and emits non-pausing `late`/`early` earbud-sync alerts (`>= 80%` aligned `>= 110 ms`, `|median| >= 145 ms`, bounded MAD, auto-clears after `4` accurate hits `<= 90 ms`).

## 3. Mandatory Browser ↔ Android Calibration & DSP Parity Lockstep
- **Single-Source Runtime DSP**: Both Browser and Android WebView run the exact same `js/audio/*_{detector,profile}.js`, `js/{ukulele,guitar}/tuner_dsp.js`, `piano_worklet.js`, `mic.js`, and `latency_{calibrator,modal}.js` (packaged via `syncWebAssets`), paired with Android's `AudioRouteMonitor.kt`.
- **Dual-Implementation Calibration Lockstep**: Whenever calibration math, FFT/window/hop sizes (`4096/2048/8192/4096/1024`), Piano (`10` harmonics, clean single-note anchor guard), Ukulele (`8` harmonics, `strumWindowMs=122`, `pluckFlatnessGate=0.44`, `windowEdgeRatioGate=0.70`, 3-pair `stringProfiles`, clean anchor guard), Acoustic Guitar (`calibrateGuitar`, `MIDI 38..79`, `12` harmonics, `hpfHzStandard=58.0`, `hpfHzDropD=48.0`, `maxFreqHz=10500.0`, `strumWindowMs=145`, `pluckFlatnessGate=0.46`, `lowBandRatioGate=0.08`, `squeakLowBandRatioMin=0.08`, `windowEdgeRatioGate=0.70`, `B ∈ [0.00003..0.00066]`, weak-$h_1$-immune `pRef=max(p1,p2)` 5-pair `stringProfiles`), or Vocal (`calibrateVocal`, `68–3800 Hz`, Wiener–Khinchin NSDF+CMNDF + LHS with full 96 kHz `tauMax = VOCAL_SUB_WIN_SIZE - 4`, `v+1e-6` SFM breath gate, `M <= 52.5`, recording-tonic `tonicSaMidi` + `targetNotes[0].swaraIndex`) change in **`scripts/calibrate_*.py`** OR **`AcousticCalibrator.kt`** (which enforces PCM `audioFormat == 1`, multi-format/downmixed `24 MB`-capped `readWavMono`, and honest zero-anchor `calibrated: false`), you **MUST** port the exact change to the counterpart and update `AcousticCalibratorTest.kt` + `verify_piano_app.sh` Stage 5.

---

[↑ DSP Playbook](./README.md) · [← Vocal DSP](./vocal-dsp.md)
