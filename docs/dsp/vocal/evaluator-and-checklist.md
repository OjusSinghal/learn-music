> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Vocal DSP](./README.md)

# Hindustani Vocal DSP — Continuous Evaluator Tolerances & Checklist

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

---

[↑ Section Hub](./README.md) · [← JS API, Profile & 18-Step Protocol](./api-profile-and-protocol.md)
