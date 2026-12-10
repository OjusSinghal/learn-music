> [Docs Hub](../../README.md) / [Acoustic DSP](../README.md) / [Vocal DSP](./README.md)

# Hindustani Vocal DSP — JS API, Profile Schema & 18-Step Calibration Protocol

## 5. Exact JS API, Profile Schema & Calibration Protocol (Browser ↔ Python ↔ Kotlin Parity)

### 5.1 `VocalPitchDetector` JavaScript Contract (`js/audio/vocal_detector.js`)

Headless-safe for macOS `jsc -m` and WebView/browser runtimes. Supports both constructor signatures used by `UkulelePolyphonicDetector`:

```js
import { CALIBRATED_VOCAL_PROFILE } from "./vocal_profile.js";

export class VocalPitchDetector {
    /**
     * Supports:
     *   new VocalPitchDetector(48000, { voiceType: "auto", tonicSaMidi: 49, tuningSystem: "just", profile })
     *   new VocalPitchDetector({ sampleRate: 48000, voiceType: "female", tonicSaMidi: 56, tuningSystem: "just" })
     */
    constructor(sampleRateOrOptions = 48000, options = {}) {}

    // Configuration & Live Hot-Swap Methods
    setVoiceType(voiceType) {}             // "male" | "female" | "auto" -> updates HPF/LPF, lag bounds & range prior; returns normalized voiceType
    setTonicSa(midiOrHz, opts = {}) {}     // accepts MIDI (e.g. 49 for C#3, 56 for G#3) or Hz (e.g. 138.59); updates tonicSaMidi, tonicSaHz, scaleName
    setTuningSystem(system) {}             // "just" | "12tet" (default "just")
    setRagaShrutiOverrides(ratioMap) {}    // optional { swaraIndex: ratio } e.g. { 3: 32/27 } for Darbari ga; pass null to reset to primary 12-Just
    setTanpuraState({ active = false, saHz = null, fifthMode = "Pa", suppressionMode = "auto" } = {}) {}
    setSampleRate(sr) {}                   // rebuilds FFT/biquad/lag tables if sr changes
    setSensitivity(level) {}               // 0.05..1.0 (default 0.75) -> scales rmsGate
    reloadProfile(newProfile) {}           // hot-reloads calibrated silenceProfile, voiceType, recommendedTonic, vibratoProfile
    reset() {}                             // clears HMM posteriors, ring buffers, drone floor, onset hysteresis
    resetState() {}                        // alias for PianoMicrophone parity

    /**
     * @param {Float32Array|number[]} frame - 4096 time-domain PCM samples
     * @param {Object} context - Optional {
     *   rms, expectedMidis, expectedSwaraIndex, expectedTargetHz,
     *   sensitivity, nowMs, tanpuraActive, tanpuraSaHz
     * }
     * @returns {VocalDetectResult}
     */
    detect(frame, context = {}) {}
}
```

#### Exact `VocalPitchDetector.detect()` Return Payload Contract

100% backward-compatible with `PianoMicrophone._processFrame` (`js/audio/mic.js`), `PianoApp.handleDetectedPitch` (`js/app.js`), `GameEngine.setTunerState` (`js/engine/game.js`), and `PracticeSessionRecorder` (`js/audio/session_recorder.js`):

```js
{
    // --- Core PianoMicrophone / App / SessionRecorder Compatible Fields ---
    silence: false,               // true when gated by RMS or idle Tanpura bleed
    unpitched: false,             // true on unvoiced consonants (/s/, /p/, /dh/) or breaths
    stabilizing: false,           // true during 1-frame phrase onset confirmation
    rms: 0.0412,                  // wideband trailing-window RMS
    frequency: 173.4,             // instantaneous refined f0 (Hz, rounded 0.1)
    midi: 53,                     // nearest discrete MIDI pitch (from centerFreq for stability)
    noteName: "F3",               // Western pitch name
    pitchLetter: "F",
    octave: 3,
    cents: -12.4,                 // cents deviation vs 12-TET nearest MIDI (compatibility)
    confidence: 94,               // 0..100 integer confidence (from voicingProb & clarity)
    chordLabel: "Ga",             // displays Swara label in shared tuner/HUD slots
    isNewNoteOn: true,            // true on phrase onset, hysteresis swara change, or re-articulation
    activeNotes: [                // 0 or 1 monophonic vocal note object (same shape as Piano/Ukulele)
        {
            midi: 53,
            rawMidi: 52.876,
            noteName: "F3",
            pitchLetter: "F",
            octave: 3,
            frequency: 173.4,
            centerFreq: 173.2,
            rawFreq: 173.38,
            cents: -12.4,
            centsFromTarget: 0.4, // cents error relative to active Just/12-TET Swara target!
            swara: "Ga",
            swaraSymbol: "G",
            swaraIndex: 4,        // 0..11 relative to Sa
            saptak: "madhya",     // "atimandra" | "mandra" | "madhya" | "taar" | "atitaar"
            saptakOffset: 0,      // -1, 0, +1
            shrutiIndex: 8,       // 1..22
            shrutiName: "Raudrī",
            confidence: 94,
            isNewNoteOn: true
        }
    ],
    onsetNotes: [ /* same note object when isNewNoteOn === true, else [] */ ],
    activeMidis: [53],
    onsetMidis: [53],             // [midi] when isNewNoteOn === true, else []
    detectedChord: null,          // always null for monophonic vocal
    dominantFreq: 173.2,          // vibrato-compensated center frequency (Hz)
    dominantMidi: 53,
    centsOff: 0.4,                // signed cents off target Swara (for smooth tuner needle!)
    tunerNote: {
        name: "Ga",               // Swara display name ("Sa", "re", "Ga", "Pa", etc.)
        westernName: "F3",
        swara: "Ga",
        swaraSymbol: "G",
        swaraIndex: 4,
        saptak: "madhya",
        saptakOffset: 0,
        shrutiIndex: 8,
        shrutiName: "Raudrī",
        midi: 53,
        rawMidi: 52.876,
        targetFreq: 173.24,       // exact Just (5/4 * 138.59) or 12-TET target Hz
        measuredFreq: 173.28,     // centerFreq for steady needle
        instantFreq: 173.38,      // raw instantaneous f0 for real-time pitch ribbon canvas!
        centsOff: 0.4,
        inTune: true,             // |centsOff| <= 18.0
        tonicSaMidi: 49,
        tonicSaHz: 138.59,
        tuningSystem: "just"
    },

    // --- Rich Continuous Vocal Telemetry Fields (Consumed by VocalRenderer, SwaraBoard & Vocal Evaluator) ---
    isVoiced: true,
    voicingProb: 0.96,            // 0..1 HMM voiced posterior
    clarity: 0.93,                // 0..1 NSDF peak clarity
    rawMidi: 52.876,              // continuous instantaneous MIDI (for 60 FPS continuous pitch curve!)
    centerMidi: 52.865,           // continuous vibrato-compensated MIDI (for scoring!)
    centerFreq: 173.28,           // Hz
    swara: "Ga",
    swaraSymbol: "G",
    swaraIndex: 4,
    saptak: "madhya",
    saptakOffset: 0,
    shrutiIndex: 8,
    shrutiName: "Raudrī",
    centsFromTarget: 0.4,
    tonicSaMidi: 49,
    tonicSaHz: 138.59,
    tuningSystem: "just",
    ornament: "steady",           // "steady" | "vibrato" | "andolan" | "meend" | "gamak"
    vibratoRateHz: 0.0,           // e.g. 5.6 when ornament === "vibrato"
    vibratoExtentCents: 4.2,      // half peak-to-peak excursion in cents
    glideRateCentsPerSec: 12.0,   // signed instantaneous glide velocity
    tanpuraBleedSuppressed: false,
    debug: {
        voiceType: "male",
        bpRms: 0.0398,
        zcr: 0.042,
        lhrDb: 16.4,
        spectralFlatness: 0.068,
        cmndfMin: 0.012,
        lhsWinner: 2.84,
        candidateCount: 3
    }
}
```

### 5.2 `CALIBRATED_VOCAL_PROFILE` Schema (`js/audio/vocal_profile.js`)

Stored at `audio_dataset/vocal/calibrated_profile.json` and mirrored as ES module `js/audio/vocal_profile.js` (`export const CALIBRATED_VOCAL_PROFILE = { ... };`), strictly isolated from Piano (`audio_dataset/`) and Ukulele (`audio_dataset/ukulele/`):

```json
{
  "version": "1.0.0-vocal-default",
  "calibrated": false,
  "generatedAt": "2026-12-01T00:00:00Z",
  "instrument": {
    "type": "vocal",
    "tradition": "hindustani",
    "concertA4Hz": 440.0,
    "defaultVoiceType": "auto",
    "defaultTuningSystem": "just",
    "presets": {
      "male":   { "label": "Male Voice (Kali 1 · C#3)",   "defaultTonicMidi": 49, "defaultTonicHz": 138.59, "scaleName": "Kali 1", "minMidi": 38, "maxMidi": 74, "minFreqHz": 72.0,  "maxFreqHz": 580.0,  "hpfHz": 68.0,  "lpfHz": 2400.0, "priorCenterMidi": 54.0, "priorStdSemitones": 8.5 },
      "female": { "label": "Female Voice (Kali 4 · G#3)", "defaultTonicMidi": 56, "defaultTonicHz": 207.65, "scaleName": "Kali 4", "minMidi": 48, "maxMidi": 84, "minFreqHz": 128.0, "maxFreqHz": 1080.0, "hpfHz": 120.0, "lpfHz": 3800.0, "priorCenterMidi": 64.0, "priorStdSemitones": 9.0 },
      "auto":   { "label": "Auto / Wide Range",           "defaultTonicMidi": 49, "defaultTonicHz": 138.59, "scaleName": "Kali 1", "minMidi": 38, "maxMidi": 84, "minFreqHz": 72.0,  "maxFreqHz": 1080.0, "hpfHz": 68.0,  "lpfHz": 3800.0, "priorCenterMidi": 59.0, "priorStdSemitones": 13.0 }
    }
  },
  "dsp": {
    "windowSize": 4096,
    "subFrameSize": 2048,
    "fftSize": 8192,
    "acfFftSize": 4096,
    "hopSize": 1024,
    "numHarmonics": 8,
    "calibrationSampleRate": 48000,
    "cmndfThreshold": 0.45,
    "clarityGate": 0.52,
    "voicingProbGate": 0.58,
    "zcrSibilantGate": 0.24,
    "sfmBreathGate": 0.42,
    "lhrMinDb": 2.0,
    "vibratoWindowFrames": 12,
    "swaraHysteresisCents": 55.0,
    "tanpuraOverSub": 1.15,
    "tanpuraPresenceExcessDb": 4.5
  },
  "voiceProfile": {
    "detectedVoiceType": "auto",
    "comfortableLowMidi": 43.0,
    "comfortableLowHz": 98.0,
    "restingPitchMidi": 49.0,
    "restingPitchHz": 138.59,
    "comfortableHighMidi": 67.0,
    "comfortableHighHz": 392.0,
    "recommendedTonicMidi": 49,
    "recommendedTonicHz": 138.59,
    "recommendedScaleName": "Kali 1 (C#3)",
    "tuningBiasCents": 0.0,
    "spectralTiltDbPerOct": -12.0,
    "meanClarity": 0.88,
    "vibratoRateHz": 5.5,
    "vibratoExtentCents": 28.0
  },
  "silenceProfile": {
    "medianRms": 0.0014,
    "p90Rms": 0.0030,
    "p98Rms": 0.0048,
    "recommendedRmsGate": 0.0060,
    "bandHz": 25.0,
    "noiseBands": [ /* 400 x 25 Hz floats covering 0..10,000 Hz */ ]
  },
  "dynamics": {
    "softVoicePeakRms": 0.022,
    "strongVoicePeakRms": 0.165
  },
  "swaraOffsetsCents": {
    "0": 0.0, "1": 0.0, "2": 0.0, "3": 0.0, "4": 0.0, "5": 0.0,
    "6": 0.0, "7": 0.0, "8": 0.0, "9": 0.0, "10": 0.0, "11": 0.0
  },
  "benchmarkSummary": {
    "stepsCalibrated": 0,
    "wavSamplesUsed": 0,
    "rpa50": 97.5,
    "rpa25": 94.8,
    "oer": 0.6,
    "vfa": 1.4,
    "vibratoCenterMaeCents": 3.2
  }
}
```

### 5.3 18-Step Vocal Voice & Tonic Calibration Trainer (`js/trainer/vocal_curriculum.js`)

Designed so a singer can either complete the **Quick 8 Essential (`< 45 seconds`)** calibration — which already captures room silence, discovers their Male/Female voice range, recommends their exact Hindustani `Sa` tonic, verifies `Sa–Pa–Sa'` intonation, and sets vocal sensitivity — or record all **18 steps** into `audio_dataset/vocal/samples/` for full vowel/komal/ornament/noise calibration.

> **Dynamic Tonic Transposition**: Steps 1–4 are pitch-agnostic (range discovery). Once Step 2–4 are recorded (or whenever the user selects a preferred `Sa` scale in the Trainer header), Steps 5–18 dynamically compute `expectedMidis = [tonicSaMidi + targetOffsetSemitones]` and play the matching reference tone so Male and Female vocalists always sing effortlessly in their own register!

| Step | ID | Category | Quick 8? | Target (`Sa`-Relative) | Duration | Acoustic Calibration Purpose |
| :-: | :--- | :--- | :-: | :--- | :-: | :--- |
| 1 | `voc_step_01_silence` | `silence` | **Yes** | Room silence | `3.0 s` | Measures room RMS (`median, p90, p98`), `recommendedRmsGate`, and `400 × 25 Hz` noise floor |
| 2 | `voc_step_02_range_rest` | `voice_range` | **Yes** | Natural comfortable hum (*Om / Aaa*) | `3.0 s` | Captures natural resting pitch $R$ (`median` voiced MIDI) and baseline vocal clarity |
| 3 | `voc_step_03_range_low` | `voice_range` | **Yes** | Comfortable lowest steady note | `3.0 s` | Captures Mandra floor $L$ (`p10` voiced MIDI) — sets detector `minFreqHz` & Male/Female classification |
| 4 | `voc_step_04_range_high` | `voice_range` | **Yes** | Comfortable highest steady note | `3.0 s` | Captures Taar ceiling $H$ (`p90` voiced MIDI) → **computes Recommended Tonic `Sa` (`Kali 1–5 / Safed 1–7`)** |
| 5 | `voc_step_05_swara_sa` | `shuddha_swaras` | **Yes** | Madhya **`Sa`** (`+0`, `/a/`) | `2.8 s` | Anchors `Sa` intonation bias, `/a/` formant tilt & baseline spectral harmonic profile |
| 6 | `voc_step_06_swara_re` | `shuddha_swaras` | No | Madhya **`Re`** (`+2`, `/e/`) | `2.5 s` | Calibrates `/e/` vowel formant ($F_1/F_2$) & pure `9/8` vs `12-TET` intonation |
| 7 | `voc_step_07_swara_ga` | `shuddha_swaras` | **Yes** | Madhya **`Ga`** (`+4`, `/a/`) | `2.5 s` | Measures singer's natural `Ga` (`5/4` Just `-13.7¢` vs `12-TET`) |
| 8 | `voc_step_08_swara_ma` | `shuddha_swaras` | No | Madhya **`Ma`** (`+5`, `/m/+/a/`) | `2.5 s` | Tests nasal `/m/` onset tracking into open `/a/` vowel |
| 9 | `voc_step_09_swara_pa` | `shuddha_swaras` | **Yes** | Madhya **`Pa`** (`+7`, `/p/+/a/`) | `2.8 s` | Tests voiceless plosive `/p/` gating + pure `3/2` fifth stability |
| 10 | `voc_step_10_swara_dha` | `shuddha_swaras` | No | Madhya **`Dha`** (`+9`, `/dh/+/a/`) | `2.5 s` | Tests aspirated `/dh/` consonant gating + `5/3` Dha intonation |
| 11 | `voc_step_11_swara_ni` | `shuddha_swaras` | No | Madhya **`Ni`** (`+11`, `/n/+/i/`) | `2.5 s` | Profiles `/i/` high-$F_2$ bright vowel & nasal `/n/` onset |
| 12 | `voc_step_12_swara_taar_sa` | `shuddha_swaras` | **Yes** | Taar **`Sa'`** (`+12`, `/a/` or `/i/`) | `2.8 s` | Verifies upper-octave head/mixed voice (`Sa–Sa'`) with zero sub-octave error |
| 13 | `voc_step_13_komal_ga` | `vikrit_mandra` | No | Madhya Komal **`ga`** (`+3`) | `2.5 s` | Verifies semitone separation (`Re / ga / Ga`) and `6/5` vs `32/27` shruti |
| 14 | `voc_step_14_teevra_ma` | `vikrit_mandra` | No | Madhya Teevra **`Ma#`** (`+6`) | `2.5 s` | Verifies tritone separation (`Ma / Ma# / Pa`) for Kalyan/Yaman ragas |
| 15 | `voc_step_15_mandra_pa` | `vikrit_mandra` | No | Mandra **`Pa`** (`-5`, deep chest) | `2.8 s` | Stress-tests low chest weak-$h_1$ formant dominance (Trap 1 verification) |
| 16 | `voc_step_16_dyn_soft_loud` | `expression` | No | Soft hum → Strong `Sa` (`+0`) | `3.5 s` | Calibrates `softVoicePeakRms` floor & `strongVoicePeakRms` dynamic headroom |
| 17 | `voc_step_17_vibrato_andolan` | `expression` | No | Sustained `Pa` (`+7`) with natural vibrato / *andolan* | `3.2 s` | Measures singer's personal `vibratoRateHz` & `vibratoExtentCents` for center-pitch tuning |
| 18 | `voc_step_18_meend_breath` | `expression` | No | Smooth **`Sa → Pa` *meend*** (`+0 → +7`) + quiet breath/sigh | `3.5 s` | Validates continuous glide tracking & confirms unvoiced breath produces `0` false notes |

#### Automatic Male/Female Classification & Tonic (`Sa`) Recommendation Algorithm

Implemented **identically** in `scripts/calibrate_vocal.py` and Kotlin `AcousticCalibrator.kt`:
1. Extract voiced frame MIDI trajectories from Steps 2 (`rest`), 3 (`low`), and 4 (`high`) using the exact Wiener–Khinchin NSDF+CMNDF + LHS verifier:
   - $R = \text{median}(\text{voicedMidis}_{\text{rest}})$
   - $L = \text{percentile}_{10}(\text{voicedMidis}_{\text{low}})$ (fallback $R - 5.0$ if Step 3 unrecorded)
   - $H = \text{percentile}_{90}(\text{voicedMidis}_{\text{high}})$ (fallback $R + 14.0$ if Step 4 unrecorded)
2. **Voice Type Classification**:
   - Compute midpoint index $M = 0.50 \cdot R + 0.30 \cdot L + 0.20 \cdot (H - 12)$.
   - If $M \le 52.5$ (`~E3`): `detectedVoiceType = "male"`; else: `detectedVoiceType = "female"`.
3. **Recommended Hindustani Tonic `Sa`** (balancing `5` semitones below `Sa` for Mandra `Pa` and `14` semitones above `Sa` for Taar `Re`/`Ga`):
   $$\text{rawSa} = 0.45 \cdot (L + 5.0) + 0.35 \cdot R + 0.20 \cdot (H - 14.0)$$
   - Clamp to canonical Hindustani tonic bounds:
     - Male: `recommendedTonicMidi = clamp(round(rawSa), 47, 53)` (`B2` Safed 7 through `F3` Safed 4; most adult males land on `48 C3`, `49 C#3`, or `50 D3`).
     - Female: `recommendedTonicMidi = clamp(round(rawSa), 53, 61)` (`F3` Safed 4 through `C#4` Kali 1 High; most adult females land on `55 G3`, `56 G#3`, `57 A3`, `58 A#3`, or `60 C4`).
   - Compute `recommendedTonicHz = round(440.0 * 2^((recommendedTonicMidi - 69) / 12), 2)` and map pitch class (`midi % 12`) to the canonical Harmonium scale label (`Safed 1..7 / Kali 1..5`).

### 5.4 Pure-Python `scripts/calibrate_vocal.py` ↔ Pure-Kotlin `AcousticCalibrator.kt` Parity Spec

To maintain strict **Invariant #8 (Bidirectional Browser ↔ Android Parity)**, `AcousticCalibrator.kt` adds `fun calibrateVocal(samplesDir: File, manifest: JSONObject): JSONObject` mirroring `scripts/calibrate_vocal.py` constant-for-constant:

| Shared Parity Component | Exact Constant / Formula (Python & Kotlin Identical) |
| :--- | :--- |
| **Window / FFT / Hop** | `WIN_SIZE = 4096`, `SUB_WIN_SIZE = 2048`, `FFT_SIZE = 8192`, `ACF_FFT_SIZE = 4096`, `HOP_SIZE = 1024` |
| **Silence Calibration** | Reuses `analyzeSilence(wav, minGateFloor = 0.0055)` — `400 × 25 Hz` noise bands, `recommendedRmsGate = round(max(0.0055, p90Rms * 1.85), 5)` |
| **Time-Domain Periodicity** | Trailing `2048` samples after 2nd-order Butterworth `HPF (68 Hz) + LPF (3800 Hz)` → `4096`-pt Wiener–Khinchin $r(\tau)$ + exact recursion $m(\tau)$ → NSDF $n(\tau)$ & unbiased CMNDF $d'(\tau)$ |
| **Octave Verifier** | `8192`-pt Blackman-Harris FFT → `1.65×` noise subtraction → compressed LHS ($\gamma = 25.0$, $H = 8$, $\lambda_h = h^{-0.55}$) with exact Trap 1 / Trap 2 odd-harmonic disambiguation |
| **Range & Tonic Formula** | Exact $R, L, H$ percentiles, $M \le 52.5 \implies \text{"male"}$, $\text{rawSa} = 0.45(L+5) + 0.35 R + 0.20(H-14)$, Male `[47..53]` / Female `[53..61]` |
| **Vibrato & Tilt Extraction** | Step 17 detrended zero-crossing rate (`vibratoRateHz ∈ [3.5, 8.5]`) & half peak-to-peak cents (`vibratoExtentCents`); Step 5–12 mean harmonic log-slope (`spectralTiltDbPerOct`) |
| **Output JSON Schema** | Identical top-level keys: `version`, `calibrated: true`, `generatedAt`, `instrument`, `dsp`, `voiceProfile`, `silenceProfile`, `dynamics`, `swaraOffsetsCents`, `benchmarkSummary` |
| **Android & Shell Tests** | Add `calibrateVocal` synthetic WAV test to `AcousticCalibratorTest.kt` (verifying Male `C#3` + Female `G#3` range/tonic recovery & JSON keys) AND update `verify_piano_app.sh` Stage 5 parity assertions |

---

---

[↑ Section Hub](./README.md) · [← Benchmark & Ablation Plan](./benchmark-and-ablation.md) · [Evaluator Tolerances & Checklist →](./evaluator-and-checklist.md)
