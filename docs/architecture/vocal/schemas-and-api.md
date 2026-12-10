> [Docs Hub](../../README.md) / [Architecture](../README.md) / [Vocal Architecture](./README.md)

# Vocal Architecture — Data Contracts, Storage & REST API Parity

## 3. Frozen Cross-Module Data & Runtime Contracts

Locking these exact interfaces enables all Phase 2 workers to develop concurrently without integration mismatches:

### 3.1 Vocal Song JSON Schema (`instrument: "vocal"`)

```js
{
  id: "voc_curr_l1_1_p1",          // or "voc_yaman_sargam" / adapted song id
  instrument: "vocal",
  title: "Raga Yaman — Shuddha & Tivra Ma Alankar",
  artist: "Hindustani Conservatory",
  raga: "Yaman",                   // Display name (null for adapted Western songs)
  thaat: "Kalyan",                 // 1 of 10 Thaats (or "Major"/"Minor" for adapted songs)
  taal: "Teentaal",                // "Alap" | "Teentaal" | "Dadra" | "Keherwa" | "Rupak" | "Jhaptal" | "Ektaal"
  matras: 16,                      // Beats per avartan cycle (16, 6, 8, 7, 10, 12, or 4)
  samMatra: 1,                     // Downbeat (Sam ×)
  khaliMatra: 9,                   // Wave beat (Khali ○), null if none
  droneNote: "pa",                 // "pa" (3:2) | "ma" (4:3) | "ni" (15:8)
  ragaSwaras: [0, 2, 4, 6, 7, 9, 11], // Allowed semitone offsets mod 12
  saMidi: 49,                      // Active tonic Sa MIDI (dynamically updated on transpose!)
  voiceType: "male",               // "male" | "female"
  tuning: "just",                  // "just" | "12tet"
  bpm: 72,
  beatsPerMeasure: 4,              // Vibhag grouping for barlines
  timeSignature: [4, 4],
  keySignature: "C#",              // Synced to saMidi
  backingStyle: "tanpura_teentaal", // Must be in VALID_BACKING_STYLES
  chords: ["C#", "C#", ...],       // Length === expectedBars (compatibility with BackingTrackEngine)
  notes: [
    {
      swaraOffset: 0,              // Semitones relative to Madhya Sa (e.g. -5 = .P, 0 = S, 6 = M, 12 = S')
      pitch: 49,                   // Integer MIDI === saMidi + swaraOffset
      targetFreqHz: 138.5913,      // Exact Just Intonation OR 12-TET frequency in Hz
      time: 0.0,                   // Score seconds
      duration: 0.80,              // >= 0.14s
      swaraIndex: 0,               // ((swaraOffset % 12) + 12) % 12
      swaraName: "S",              // Bhatkhande ASCII: S r R g G m M P d D n N
      swaraDevanagari: "सा",
      saptak: "madhya",            // "mandra" | "madhya" | "taar"
      displayLabel: "S",           // ".P", "S", "M", "S'"
      lyric: "Sa",                 // Optional Bandish bol / syllable (e.g. "Ae", "ri", "aa")
      ornament: null,              // null | "meend" | "kan" | "andolan" | "gamak"
      meendFromOffset: null,       // Optional starting swaraOffset for glide curve
      swaraColor: "#E2C98A",       // Calm Studio Obsidian semantic hex
      lane: "vocal",
      hand: "right",               // Always "right" so evaluator keeps single vocal lane active
      clef: "treble"
    }
  ]
}
```

### 3.2 `VocalPitchDetector.detect(frame, context)` Output Contract

Compatible with `PianoMicrophone._processFrame`, `PracticeSessionRecorder`, `PianoApp.handleDetectedPitch`, `VocalCanvasRenderer.setTunerState`, `VocalSwaraBoard.setTunerState`, and `NoteEvaluator.evaluateVocalFrame`:

```js
{
  silence: boolean,
  rms: number,
  voicingConfidence: number,       // 0..1 harmonic periodicity / NSDF clarity
  f0Hz: number | null,             // Smoothed continuous fundamental Hz
  rawF0Hz: number | null,          // Instantaneous raw F0 Hz
  midiFloat: number | null,        // Continuous fractional MIDI = 69 + 12 * log2(f0Hz / 440)
  midi: number | null,             // Nearest integer MIDI
  swaraOffset: number | null,      // Nearest integer semitone offset from Madhya Sa
  swaraIndex: number | null,       // 0..11
  swaraName: string | null,        // "S", "r", "R", ..., "N"
  saptak: "mandra" | "madhya" | "taar" | null,
  centsOff: number | null,         // Signed cents from exact target swara (Just or 12-TET!)
  cents: number,                   // Math.round(centsOff || 0)
  confidence: number,              // 0..1
  isVibrato: boolean,
  vibratoRateHz: number,
  vibratoExtentCents: number,
  isGlide: boolean,                // True when |df0/dt| indicates meend slide
  isNewNoteOn: boolean,            // True on voiced attack or distinct swara change
  activeNotes: Array<{
    midi: number, noteName: string, swaraName: string, saptak: string,
    freq: number, f0Hz: number, midiFloat: number, cents: number, confidence: number
  }>,
  onsetNotes: Array<...>,          // Non-empty on vocal swara onset
  activeMidis: number[],
  onsetMidis: number[],
  dominantFreq: number | null,
  dominantMidi: number | null,
  tunerNote: { midi: number, name: string, swaraName: string, saptak: string, freq: number, cents: number } | null,
  detectedChord: null
}
```

### 3.3 `CALIBRATED_VOCAL_PROFILE` Schema (Python ↔ Kotlin ↔ JS 1:1 Parity)

```json
{
  "version": "1.0.0-vocal-calibrated",
  "calibrated": true,
  "generatedAt": "2026-12-01T18:00:00Z",
  "instrument": {
    "type": "vocal",
    "style": "hindustani_classical",
    "defaultTuning": "just",
    "concertA4Hz": 440.0
  },
  "dsp": {
    "windowSize": 4096,
    "fftSize": 8192,
    "hopSize": 1024,
    "calibrationSampleRate": 48000,
    "voicingThreshold": 0.62,
    "yinThreshold": 0.15,
    "octaveJumpPenalty": 0.35,
    "vibratoToleranceCents": 40,
    "perfectCentsGate": 35,
    "goodCentsGate": 55,
    "minSustainMs": 140
  },
  "silenceProfile": {
    "medianRms": 0.0012,
    "p90Rms": 0.0035,
    "p98Rms": 0.0060,
    "recommendedRmsGate": 0.0075,
    "bandHz": 25.0,
    "noiseBands": [ "... 400 floats ..." ]
  },
  "voiceProfile": {
    "voiceType": "male",
    "recommendedSaMidi": 49,
    "recommendedSaName": "C#3",
    "recommendedSaHz": 138.59,
    "comfortLowMidi": 43,
    "comfortHighMidi": 65,
    "minHz": 70.0,
    "maxHz": 540.0,
    "hpfHz": 70.0,
    "medianCentroidHz": 950.0,
    "tanpuraBleedRms": 0.0040
  },
  "swaraOffsets": {},
  "benchmarkSummary": {
    "stepsCalibrated": 0,
    "wavSamplesUsed": 0,
    "maleF0AccuracyPct": 98.0,
    "femaleF0AccuracyPct": 98.0,
    "octaveErrorRatePct": 0.0
  }
}
```

---

## 4. Exact REST API, Storage & Browser ↔ Android Parity Contract

### 4.1 Strictly Isolated Storage Layout (Browser `server.py` ↔ Android `AppDataStore.kt`)

| Surface | Piano (Unchanged) | Ukulele (Unchanged) | Vocal (NEW — Strictly Isolated) |
| :--- | :--- | :--- | :--- |
| **Dataset Root** | `audio_dataset/` | `audio_dataset/ukulele/` | `audio_dataset/vocal/` |
| **Sample WAVs** | `audio_dataset/samples/*.wav` | `audio_dataset/ukulele/samples/*.wav` | `audio_dataset/vocal/samples/*.wav` |
| **Manifest** | `audio_dataset/manifest.json` | `audio_dataset/ukulele/manifest.json` | `audio_dataset/vocal/manifest.json` |
| **Profile JSON** | `audio_dataset/calibrated_profile.json` | `audio_dataset/ukulele/calibrated_profile.json` | `audio_dataset/vocal/calibrated_profile.json` |
| **Session Recordings** | `session_recordings/piano/<id>.{wav,json}` | `session_recordings/ukulele/<id>.{wav,json}` | `session_recordings/vocal/<id>.{wav,json}` |
| **Progress Store** | `localStorage["music_learner_piano_progress_v1"]` | `localStorage["music_learner_ukulele_progress_v1"]` | `localStorage["music_learner_vocal_progress_v1"]` |
| **Dataset Local Cache** | `localStorage["music_learner_piano_dataset_manifest_v1"]` | `localStorage["music_learner_ukulele_dataset_manifest_v1"]` | `localStorage["music_learner_vocal_dataset_manifest_v1"]` |
| **Vocal Settings** | — | — | `localStorage["music_learner_vocal_settings_v1"]` |

### 4.2 Exact 1:1 HTTP REST Endpoints (`server.py` ↔ `LocalAppServer.kt`)

Every route below MUST be implemented identically in both `server.py` and `LocalAppServer.kt` (automatically enforced by `verify_piano_app.sh` Stage 5):

| Method | Route | Status Codes | Behavior & Payload Contract |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dataset/vocal/summary` | `200` | `{ instrument: "vocal", total_samples, wav_file_count, manifest, dataset_dir }` |
| `GET` | `/api/dataset/vocal/profile` | `200` / `404` | Returns `audio_dataset/vocal/calibrated_profile.json` or `404 { error }` |
| `GET` | `/api/dataset/vocal/zip` | `200` / `500` | In-memory ZIP (`Content-Disposition: attachment; filename="vocal_acoustic_dataset.zip"`) containing `manifest.json` + `samples/*.wav` |
| `POST` | `/api/dataset/vocal/sample` | `200` / `400` | Writes sanitized basename `.wav` to `audio_dataset/vocal/samples/`, updates `audio_dataset/vocal/manifest.json`, returns `{ success: true, instrument: "vocal", filename, total_samples, sample }` with `audio_url: "/audio_dataset/vocal/samples/<fname>"` |
| `POST` | `/api/dataset/vocal/recalibrate` | `200` / `400` / `500` | Returns `400 { success: false, error }` when 0 vocal WAVs exist; otherwise runs `scripts/calibrate_vocal.py --real-wavs` (Browser) or `AcousticCalibrator.calibrateVocal(...)` (Android) and returns `{ success: true, instrument: "vocal", profile }` |
| `POST` | `/api/dataset/vocal/reset` | `200` / `500` | Deletes ONLY `audio_dataset/vocal/samples/*` + `calibrated_profile.json` and resets `audio_dataset/vocal/manifest.json` (`{ instrument: "vocal", samples: [], updated_at }`). NEVER touches Piano or Ukulele! |
| `GET` | `/audio_dataset/vocal/samples/<file>` | `200` / `206` / `404` | Range-capable `audio/wav` playback (in `LocalAppServer.kt`, matched BEFORE `/audio_dataset/samples/`!) |
| `POST` | `/api/sessions/recording/audio?instrument=vocal&sessionId=<id>` | `200` / `400` | Atomic write of RIFF WAV to `session_recordings/vocal/<id>.wav` |
| `POST` | `/api/sessions/recording/meta` | `200` / `400` | Accepts `instrument: "vocal"`, writes `session_recordings/vocal/<id>.json`, updates `session_recordings/index.json` |
| `GET` | `/api/sessions/recordings?instrument=vocal` | `200` | Filters last-session recordings by `instrument=vocal` |
| `GET` | `/api/sessions/recordings/vocal/<id>.json` | `200` / `404` | Serves vocal session telemetry JSON |
| `GET` | `/session_recordings/vocal/<id>.wav` | `200` / `206` / `404` | Range-capable `audio/wav` playback |

### 4.3 Android Native Bridge & Lifecycle Parity Checklist

- **`AndroidJsBridge.kt`**: `downloadDatasetZip("vocal")` routes cleanly to `exportDatasetZip("vocal")`. No new `@JavascriptInterface` method names are required (existing 6 bridge methods cover 100% of vocal functionality).
- **`MainActivity.kt`**:
  - `shouldOverrideUrlLoading`: intercept `path == "/api/dataset/vocal/zip"` → `exportDatasetZip("vocal")`.
  - `DownloadListener`: match `url.contains("/api/dataset/vocal/zip")` → `exportDatasetZip("vocal")`.
  - `exportDatasetZip`: map `"vocal"` → `"vocal_acoustic_dataset.zip"`.
  - Existing `RECORD_AUDIO` permission flow, `FLAG_KEEP_SCREEN_ON`, `window.__learnMusicHandleBack`, `window.__learnMusicOnAppPause`, and `FileProvider` share sheet require zero changes and automatically support Vocal mode!
- **`android/app/build.gradle.kts`**: `syncWebAssets` copies the entire `js/` tree automatically; extend `audio_dataset` includes with optional `ukulele/calibrated_profile.json` and `vocal/calibrated_profile.json`.
- **Touch & Responsive Ergonomics**: `VocalSwaraBoard` MUST bind multi-touch `addEventListener("pointerdown", ...)` + `pointerup`/`pointercancel` (no mouse-only handlers), and `style.css` MUST add `.vocal-swara-board-host` / `.vocal-swara-board` to both the desktop `touch-action: none` rule and the `@media (max-width: 900px)` `overflow-x: auto; touch-action: pan-x;` + `@media (max-height: 520px) and (orientation: landscape)` `104px` rules!

---

---

[↑ Section Hub](./README.md) · [← UI & DOM ID Contract](./ui-and-dom-contract.md) · [Verification & Implementation Plan →](./verification-and-plan.md)
