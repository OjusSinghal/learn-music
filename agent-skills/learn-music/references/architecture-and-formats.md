# Architecture, Data Schemas & HTTP API Reference

## 1. Module Responsibilities (`/Users/ojus/official/piano-app/js/` — 49 ES Modules)

| Module | Primary Class / Export | Responsibility |
| :--- | :--- | :--- |
| `js/app.js` | `PianoApp` | 3-instrument (`"piano" \| "ukulele" \| "vocal"`, persisted in `"yousician_active_instrument"`) & multi-view SPA controller (`"home"`, `"learn"`, `"songs"`, `"studio"`, `177/177` matched `getElementById` bindings). Separates `50px` `.app-header` (brand, `.view-nav`, 3-way `#instrumentSwitcher`, `#headerGamificationPill`) from `#viewStudio > .studio-toolbar` (`updateStudioCurriculumBar()`, `#vocalControlWrap`, `#btnOpenUkuleleTuner`, `#vocalLegendPill`), `.keyboard-section` (`#pianoKeyboard` ↔ `#ukuleleFretboard` ↔ `#vocalSwaraBoard`), and 2-row `footer.control-dock`. Persists vocal config (`"yousician_vocal_settings_v1"`), orchestrates 3 renderers, 3 synths, `UkuleleTunerModal` (`openUkuleleTuner()`, `Shift+T`), 3 isolated `ProgressManager`s, `PracticeSessionRecorder`, cached `UkuleleArranger` & `VocalArranger` conversions, `_handleStudioResize()`, `#completionModal`, `#importModal`, and non-blocking `showToast`/`clearToasts`. |
| `js/curriculum/index.js` | `PIANO_CURRICULUM`, `getCurriculumLevels`, `getLevelByNumber`, `getLessonById`, `getPartById`, `getNextPart`, `getAllCurriculumParts`, `getCurriculumSongById` | Normalizes, finger-verifies, and indexes Piano Levels 1–9 (`36` lessons, `108` playable parts, `7,923` notes) with `O(1)` lookup maps and sequential traversal. |
| `js/curriculum/levels_1_to_4.js` | `LEVELS_1_TO_4` | Early Piano curriculum (Levels 1–4 · `16` lessons · `48` parts · `2,300` notes). |
| `js/curriculum/levels_5_to_9.js` | `LEVELS_5_TO_9` | Intermediate-to-virtuoso Piano curriculum (Levels 5–9 · `20` lessons · `60` parts · `5,623` notes). |
| `js/ukulele/chords.js` | `UKULELE_STRINGS`, `UKULELE_FINGER_PALETTE`, `UKULELE_CHORD_SHAPES`, `lookupUkuleleChord`, `voiceUkuleleChord`, `chordToTabNotes`, `gceaToTabOrder`, `tabOrderToGcea`, `parseUkuleleChordBar` | Standard High-G (`0=A4[69], 1=E4[64], 2=C4[60], 3=G4[67]`, frets `0..12`) chord dictionary (`229` shapes across all 12 roots + slash chords + split bars), algorithmic fallback voicer, and explicit `[G,C,E,A] ↔ tab` coordinate helpers. |
| `js/ukulele/arranger.js` | `UkuleleArranger`, `arrangeSongForUkulele`, `arrangeMelodyNotes`, `resolveSimultaneousCollisions`, `verifyUkuleleSong` | Universal Piano-to-Ukulele song arranger: extracts top melody + optimal octave shift + 2nd-Order Viterbi DP fretboard solver (`lane: "melody"`, `hand: "right"`), generates meter/style-matched 4-string chord strums (`lane: "chords"`, `hand: "left"`), eliminates same-string collisions, and marks High-G unison doubles (`chordGroupId`, `isUnisonDouble`). |
| `js/ukulele/curriculum.js` | `UKULELE_CURRICULUM`, `getUkuleleCurriculumLevels`, `getUkuleleLevelByNumber`, `getUkuleleLessonById`, `getUkulelePartById`, `getNextUkulelePart`, `getAllUkuleleCurriculumParts`, `getUkuleleCurriculumSongById` | Structured Ukulele Levels 1–9 curriculum (`36` lessons, `108` parts, `9,090` verified notes, `uku_*` IDs) with `Part 1: solo`, `Part 2: chords`, `Part 3: combined` in every lesson. |
| `js/ukulele/renderer.js` | `UkuleleTabRenderer`, `mapPitchToUkuleleTab` | 60 FPS High-DPI 2D Canvas 4-string horizontal scrolling tab renderer (`A4/E4/C4/G4`, finger-colored fret pills, strum brackets, parabolic guide orb `computeBallPosition`, Wait halos, muted-lane blur, mini tuner). |
| `js/ukulele/fretboard.js` | `UkuleleFretboard` | Interactive 4-string × 12-fret horizontal Ukulele neck (`52` multi-touch `PointerEvent` cells, proportional 12-TET frets, pearl inlays, chord badge, live open-string tuner dots suppressed when `detectedFret > 0`, unison-chord target dots). |
| `js/ukulele/tuner_dsp.js` | `UkuleleTunerEngine`, `UKULELE_TUNING_PRESETS`, `getUkuleleTuningPreset`, `tunerMidiToFreq`, `tunerFreqToMidi`, `tunerCentsBetween`, `formatChromaticNote` | Dedicated zero-allocation sub-cent monophonic Ukulele tuner DSP (`90–2600 Hz` bandpass, `8192`-pt Wiener–Khinchin McLeod NSDF + YIN CMNDF + Blackman-Harris odd-harmonic prominence octave verifier across `98–1150 Hz`), 5 tuning presets (*High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + Chromatic + `A4 (430–450 Hz)`, hysteresis auto-string snap / manual lock, and `550 ms` hold-to-lock confirmation. |
| `js/ukulele/tuner.js` | `UkuleleTunerModal` | Interactive Ukulele Tuner modal (`localStorage["yousician_ukulele_tuner_settings_v1"]`) with physically accurate 2+2 SVG headstock, tap-to-lock & reference-tone pegs (with self-hearing suppression), 60 FPS Retina Canvas needle dial (`-50¢..+50¢`, `±4¢` sage zone, circular lock halo, 3.5 s pitch-stability trace), optional chime, and Browser/Android Back/Pause/WakeLock parity. |
| `js/vocal/swaras.js` | `SWARA_DEFS`, `JUST_RATIOS`/`SWARA_JI_RATIOS`, `SHRUTI_22`, `THAAT_DEFINITIONS`, `TAAL_DEFINITIONS`, `VOCAL_BACKING_STYLES`, `VOICE_PRESETS`/`VOCAL_VOICE_PRESETS`, `TONIC_SA_OPTIONS`, `SWARA_PALETTE`, `swaraToFreq`, `midiToJustFreq`, `freqToSwaraInfo`, `midiToSwaraLabel`, `formatSwaraDisplay`, `swaraOffsetToInfo`, `parseSwaraToken`, `getSwaraColor`, `getSwaraStyle`, `resolveVocalRange`, `getRagaDroneNote`, `resolveVocalSongForTonic` | Pure Hindustani 12-Swara (`S..N`) & 22-Shruti math engine supporting 5-limit Just Intonation (`1/1..15/8`) and 12-TET, all 10 Bhatkhande Thaats, all 7 Taals, Male (`C#3=49`, Kali 1) / Female (`G#3=56`, Kali 4) / Auto presets, chromatic `Sa` (`MIDI 47..60`), calm conservatory palette, and movable-`Sa` song resolution. |
| `js/vocal/arranger.js` | `VocalArranger`, `arrangeSongForVocal`, `transposeVocalSong`, `resolveVocalSongForTonic`, `verifyVocalSong`, `extractVocalMelody`, `fitMelodyToVocalRange`, `inferHindustaniThaat` | Universal Piano/Import-to-Vocal Sargam arranger & real-time movable-`Sa` transposer: extracts monophonic top melody (`0` overlaps), fits optimal vocal tessitura (`[-5..+19]` / `[-7..+19]`), infers Thaat & Hindustani Taal backing, and validates every vocal piece (`verifyVocalSong`). |
| `js/vocal/curriculum.js` | `VOCAL_CURRICULUM`, `getVocalCurriculumLevels`, `getVocalLevelByNumber`, `getVocalLessonById`, `getVocalPartById`, `getNextVocalPart`, `getAllVocalCurriculumParts`, `getVocalCurriculumSongById`, `getVocalPartSongResolved` | Structured Hindustani Classical Vocal Levels 1–9 curriculum (`36` lessons, `108` parts, `3,513` tonic-relative notes, `voc_*` IDs, `partType: "swara"\|"raga"\|"bandish"`, `focus: "swara_aroha"\|"alankar_pakad"\|"bandish"`) spanning all 10 Thaats, all 7 `tanpura_*` styles, and `Pa`/`Ma`/`Ni` Tanpura tunings. |
| `js/vocal/songs.js` | `VOCAL_SONGS`, `VOCAL_SONG_LIBRARY`, `getVocalSongById`, `getVocalSongsForTonic` | `8` native Hindustani Classical repertoire pieces (`457` notes, full Sthayi + Antara with lyrics & raga metadata) across Yaman, Bhupali, Bhairav, Bhimpalasi, Malkauns, Khamaj, Bageshri, and Desh (Drut Tarana). |
| `js/vocal/renderer.js` | `VocalPitchRenderer` (alias `VocalCanvasRenderer`) | 60 FPS Retina Hindustani Pitch-Lane Canvas (`Mandra ṃ/P̣..Ṇ` → `Madhya S..N` → `Taar Ṡ..Ṗ`), left Bhatkhande Swara rail (Latin Sargam + Devanagari + vector diacritics), `Sam (✕)` / `Khali (○)` / `Taali` Taal cycle markers, Raga/Thaat/Taal/`Sa` HUD chip, sustained Swara ribbons + live coverage fill + `Meend` curves + Wait breathing pitch-lock halo (`waitLockProgress`), bouncing guide orb (`computeBallPosition`), real-time continuous sung pitch curve ribbon, calm ripples/ghost marks, and top-right live Swara+cents+ornament mini tuner. |
| `js/vocal/swara_board.js` | `VocalSwaraBoard`, `VOCAL_BOARD_OFFSETS` | Interactive 25-pad 3-Saptak Harmonium/Swara dock (`-5..+19`, `P̣..Ṗ`) in `#vocalSwaraBoard` (`142px` `.keyboard-section`), featuring a `22px` live pitch rail + cents needle + Tonic `Sa`/Raga badge, multi-touch `PointerEvent`s (`pointerdown`/`pointerup`/`pointercancel`/`pointerleave`), and full `PianoKeyboard`/`UkuleleFretboard` API parity. |
| `js/audio/backing_track.js` | `BackingTrackEngine`, `VALID_BACKING_STYLES`, `parseKeySignature`, `parseChordSymbol`, `inferChordsFromNotes` | Stereo headphone accompaniment engine covering `6` Piano/Ukulele grooves (`warm_pad`, `acoustic_pop`, `classical_strings`, `waltz_chamber`, `jazz_brushes`, `cinematic_pulse`) PLUS all **`7` Hindustani Vocal styles** (`tanpura_free`, `tanpura_teentaal`, `tanpura_keherwa`, `tanpura_dadra`, `tanpura_rupak`, `tanpura_jhaptaal`, `tanpura_ektaal` + aliases): 4-string Jawari Tanpura (`Pa`/`Ma`/`Ni`) + Sa-tuned Dayan/Bayan Tabla Thekas, `setVocalLayers`, `setTonicSa`/`setVocalTonic`, `setTanpuraTuning`, `stopRhythm` (halts Tabla while sustaining Tanpura in Vocal Wait mode), and `30 ms` `stopAll()`. |
| `js/audio/synth.js` | `PianoSynthesizer` | Multi-harmonic Web Audio piano synth (`playNote`, `stopAllNotes`, `playNoteCount`), wooden metronome (`playMetronomeClick`), and shared `AudioContext` host whose mute never silences `BackingTrackEngine`. |
| `js/audio/ukulele_synth.js` | `UkuleleSynthesizer` | Nylon-string acoustic ukulele Web Audio synth sharing Piano's `AudioContext` + `BackingTrackEngine` (`playStrum`, `playNote`, `stopAllNotes`, `playMetronomeClick`). |
| `js/audio/vocal_synth.js` | `VocalSynthesizer` | Warm Harmonium / Vocal-Formant guide synthesizer sharing Piano's `AudioContext` + `BackingTrackEngine`: exact Just Intonation / 12-TET `getFrequency`, smooth breath attack, `playNote`, `playGlide` (`meend`), `stopAllNotes` (`30 ms`), `playMetronomeClick`, and isolated guide mute (`setMuted` never mutes `BackingTrackEngine`). |
| `js/audio/calibrated_profile.js` | `CALIBRATED_61KEY_PROFILE` | Calibrated 61-key Piano acoustic dictionary (`templates`, `inharmonicity`, `silenceProfile`, `benchmarkSummary`). |
| `js/audio/polyphonic_detector.js` | `CalibratedPolyphonicDetector` | Real-time 61-key Piano 8192-FFT + KL-NMF + odd-harmonic + score-informed detector. |
| `js/audio/ukulele_profile.js` | `CALIBRATED_UKULELE_PROFILE` | Ukulele nylon acoustic profile (`MIDI 55..84`, `calibrated: true` from 31 real WAVs + `stringProfiles` for `MIDI 67/69/64`). |
| `js/audio/ukulele_detector.js` | `UkulelePolyphonicDetector`, `identifyUkuleleChord` | 7-stage v2.0.0 Ukulele DSP engine (HPF + edge gate, 8192-FFT, SFM pluck gate, tuner, nylon KL-NMF + two-ratio octave verifier, `122 ms` Strum-Agg, `stringProfiles` same-pitch classifier, chord classifier). |
| `js/audio/vocal_profile.js` | `CALIBRATED_VOCAL_PROFILE` | Default & recalibratable Hindustani Vocal profile (Male `C#3/49` + Female `G#3/56` + Auto presets, `400 × 25 Hz` noise bands, `voiceProfile`/`dsp`/`silenceProfile`/`dynamics`/`swaraOffsetsCents` schema). |
| `js/audio/vocal_detector.js` | `VocalPitchDetector` | Zero-allocation 6-stage Hindustani Vocal monophonic pitch tracker: voice-adaptive Butterworth bandpass (`68–2400 Hz` Male / `120–3800 Hz` Female), ZCR/SFM/LHR/SC consonant & breath gate, `4096`-pt Wiener–Khinchin dual MPM NSDF + unbiased pYIN `Beta(2,18)` CMNDF + Boersma spectral-subtracted ACF for Tanpura bleed, `8192`-pt Blackman-Harris LHS octave verifier, Sparse Causal Online HMM, 12-frame Vibrato/Andolan center-pitch estimator, 12-Swara JI/12-TET + 22-Shruti mapper, and hysteresis onset emitter. |
| `js/audio/piano_worklet.js` | `PianoCaptureWorkletProcessor` | Off-main-thread `AudioWorkletProcessor` (`"piano-capture-worklet"`) streaming `4096`-sample windows every `1024` samples. |
| `js/audio/mic.js` | `PianoMicrophone` | 3-instrument MediaStream + dynamic Biquad HPF (`52 Hz` piano / `180 Hz` High-G / `135 Hz` Low-G / `65 Hz` Male or Auto Vocal / `118 Hz` Female Vocal / `95 Hz` Tuner mode via `setTunerMode`) + Worklet/Analyser bridge holding `pianoDetector`, `ukuleleDetector`, and `vocalDetector` (`setInstrument`, `setTunerMode`, `setVocalConfig`, `setTanpuraState`, `reloadCalibrationProfile`, continuous `onVocalFrame` + `onAudioFrame`). |
| `js/audio/session_recorder.js` | `PracticeSessionRecorder`, `encodeChunksToWav16Buffer`, `sanitizeSessionId` | Captures gapless mono 16-bit PCM WAV hops + synchronized detector/evaluator telemetry (including `playback.vocalConfig` & swara pitch fields) across `"piano" \| "ukulele" \| "vocal"`; uploads on `onSongComplete`. |
| `js/audio/pitch.js` | `PitchDetector` | Legacy monophonic YIN baseline pitch tracker. |
| `js/audio/midi.js` | `MidiInputManager` | Web MIDI API USB/Bluetooth controller listener (+ Android `window.__learnMusicAndroidMidi` hook). |
| `js/engine/fingering.js` | `PianoFingeringEngine`, `FINGER_PALETTE` | Ergonomic 2nd-Order Viterbi DP piano fingering solver + bimanual MIDI partitioner (`1..5` → `T,1..4`). |
| `js/engine/evaluator.js` | `NoteEvaluator` | Multi-instrument Flow/Wait scoring engine: Piano hands, Ukulele lanes (strum stagger, High-G unison auto-credit, calibrated `(string, fret)` enforcement), and **Vocal continuous pitch evaluation (`evaluateVocalFrame`)** — Flow hold-coverage (`>=65%` Perfect / `>=35%` Good, tiered `±30¢/±22¢/±15¢` + 12-TET cushion, `<0.45s` taan 2-frame dwell, meend/andolan/gamak tolerance, 0 breath spam), Wait steady pitch-lock (`180ms`/`85ms`, `waitLockProgress`), Swara Board click support, and full Tanpura/Tabla toggle immunity. |
| `js/engine/game.js` | `GameEngine` | 3-instrument timeline loop (`gameLoop` + `step(deltaSec)`), `setInstrumentContext`, `setVocalConfig`, `setVocalLayer`/`toggleVocalLayer`/`getVocalLayers` (`left`→`tanpura`, `right`→`tabla`), `handleVocalPitchFrame`, strict headphone split across all 3 instruments, skipping `PianoFingeringEngine` for ukulele & vocal, and `onSongComplete`. |
| `js/engine/renderer.js` | `YousicianRenderer` | 60 FPS Retina 2D Canvas Piano grand-staff renderer with independent parabolic 3D spheres (`computeBallPosition`), frosted hand blur, ripples, and ghostMarks. |
| `js/engine/keyboard.js` | `PianoKeyboard` | Interactive 61-key (`MIDI 36..96`) multi-touch `PointerEvent` 3D piano keyboard (`clampTo61KeyRange`). |
| `js/gamification/progress.js` | `ProgressManager`, `PIANIST_RANKS`, `ACHIEVEMENT_DEFINITIONS`, `UKULELE_RANKS`, `UKULELE_ACHIEVEMENT_DEFINITIONS`, `VOCAL_STORAGE_KEY`, `VOCAL_RANKS`, `VOCAL_ACHIEVEMENT_DEFINITIONS` | 3-instrument isolated progress manager persisting Piano (`"yousician_piano_progress_v1"`), Ukulele (`"yousician_ukulele_progress_v1"`), and Vocal (`"yousician_vocal_progress_v1"`) stars, XP, 6 ranks each, streaks, 8 achievements each, and cascading Part → Lesson → Level completion. |
| `js/songs/library.js` | `SONG_LIBRARY` | Preloaded 5 Piano songs + 3 server songs in `songs_data/*.json` = `8` repertoire songs (`602` piano notes), all auto-arranged for both Ukulele (`UkuleleArranger`) and Hindustani Vocal (`VocalArranger`). |
| `js/songs/storage.js` | `SongStorage` | LocalStorage + server `/api/songs` persistence for custom/imported songs. |
| `js/trainer/curriculum.js` | `DATASET_STEPS`, `CATEGORIES`, `KEYBOARD_61_SPEC` | 28-step 61-key Piano acoustic calibration protocol. |
| `js/trainer/ukulele_curriculum.js` | `UKULELE_TRAINING_CURRICULUM`, `UKULELE_DATASET_CATEGORIES`, `UKULELE_SPEC` | 31-step High-G Ukulele calibration protocol (including Steps 29–31 Same-Pitch String Positions). |
| `js/trainer/vocal_curriculum.js` | `VOCAL_TRAINING_CURRICULUM`, `VOCAL_DATASET_CATEGORIES`, `VOCAL_SPEC`, `getVocalTrainingSteps` | 18-step (Quick 8 Essential) Hindustani Vocal Voice & Tonic Calibration protocol with dynamic movable-`Sa` transposition on Steps 5–18 for Male & Female vocalists. |
| `js/trainer/recorder.js` | `AudioDatasetRecorder` | 16-bit PCM WAV recorder & peak-window analyzer. |
| `js/trainer/storage.js` | `DatasetStorage` | 3-way instrument-isolated dataset storage (`new DatasetStorage("piano" \| "ukulele" \| "vocal")`, routing `/api/dataset/*`, `/api/dataset/ukulele/*`, or `/api/dataset/vocal/*` and separate `localStorage` manifests). |
| `js/trainer/trainer.js` | `SoundCollectionTrainer` | 3-instrument Data Trainer modal (28-step Piano / 31-step Ukulele / 18-step Quick-8 Vocal): mini 61-key keyboard, player's-view mini 4-string chord diagram, or interactive `.vocal-trainer-diagram` Swara/Sa guide; `"SING & HOLD"` capture; auto-applied Male/Female calibrated `Sa`; calm two-click inline `"Confirm Reset?"` (zero `confirm()`). |
| `js/parser/{midi,musicxml,sheet}.js` | `MidiFileParser`, `MusicXmlParser`, `SheetMusicScanner` | Converts `.mid`, `.musicxml`, Gemini Vision sheet scans, and QuickComposer shorthand into barline-aligned Song JSON playable on Piano, Ukulele, and Vocal. |

*(Reference docs: `docs/CURRICULUM_RESEARCH.md`, `docs/UKULELE_CURRICULUM.md`, `docs/UKULELE_ACOUSTIC_RESEARCH.md`, `docs/VOCAL_CURRICULUM.md`, `docs/VOCAL_ACOUSTIC_RESEARCH.md`, `docs/VOCAL_ARCHITECTURE_PLAN.md`.)*

---

## 2. Internal Song JSON & Curriculum Schemas

### 2.1 Piano Song JSON Schema
- `pitch`: Integer MIDI in `[36, 96]`, `time >= 0`, `duration >= 0.14s`, `clef: "treble"|"bass"`, `hand: "right"|"left"`, `finger: 1..5`, `fingerLabel: "T"|"1".."4"`, `fingerColor: "#48A870"|"#F0C830"|"#6848F8"|"#4090F8"|"#E86078"`, `chords` (`length === expectedBars`), `backingStyle` in `VALID_BACKING_STYLES`.
- **Anatomical Piano Chord Invariant**: Same-hand simultaneous notes (`<= 55 ms`): `<= 5` notes, `0` duplicate fingers, RH strictly increasing fingers (`1<2<3<4<5`), LH strictly decreasing (`5>4>3>2>1`).

### 2.2 Ukulele Song JSON Schema (`instrument: "ukulele"`)
- `tuning: "G4-C4-E4-A4"`, `maxFret: 12`, `notes[]` with exact `pitch === UKULELE_STRINGS[string].openMidi + fret`, `string: 0..3` (`0=A4, 1=E4, 2=C4, 3=G4`), `fret: 0..12`, `finger: 0..4`, `lane: "melody"|"chords"`, `hand: "right"|"left"`, `strumDir: "down"|"up"`, `chordGroupId`, `isUnisonDouble`, `0` same-string simultaneous collisions (`<= 55 ms`).

### 2.3 Hindustani Classical Vocal Song JSON Schema (`instrument: "vocal"`)
```js
{
  id: "voc_curr_l2_4_p3",             // or "voc_song_yaman_eri_aali" / arranged song id
  instrument: "vocal",
  tonicRelative: true,
  saMidi: 49,                         // Active tonic Sa MIDI (47..60; Male 49 C#3 / Female 56 G#3)
  voiceType: "male",                  // "male" | "female"
  tuning: "just",                     // "just" (5-limit JI) | "12tet"
  raga: "Yaman",
  thaat: "Kalyan",                    // 1 of 10 Bhatkhande Thaats
  taal: "Teentaal",                   // Alap | Teentaal | Keherwa | Dadra | Rupak | Jhaptaal | Ektaal
  taalBeats: 16,
  vibhags: [4, 4, 4, 4],
  tanpuraTuning: "Pa",                // "Pa" | "Ma" | "Ni"
  ragaSwaras: [0, 2, 4, 6, 7, 9, 11],
  bpm: 82,
  beatsPerMeasure: 4,
  timeSignature: [4, 4],
  keySignature: "C#",
  backingStyle: "tanpura_teentaal",   // One of 7 tanpura_* styles in VALID_BACKING_STYLES
  chords: ["C#", "C#", ...],
  notes: [
    {
      swaraOffset: -1,                // Semitones relative to Madhya Sa=0 (-7..+19)
      pitch: 48,                      // Resolved integer MIDI === saMidi + swaraOffset
      targetFreqHz: 129.93,           // Exact 5-Limit Just Intonation or 12-TET Hz
      swaraIndex: 11,                 // 0..11 (S, r, R, g, G, m, M, P, d, D, n, N)
      saptak: "mandra",               // "mandra" | "madhya" | "taar" (saptakNumber: -1|0|+1)
      swaraCode: "N",
      sargam: "Ṇi",
      devanagari: "नि़",
      swaraRole: "shuddha_uttarang",
      swaraColor: "#F0C830",
      lyric: "Ṇi",
      ornament: null,                 // null | "kan" | "meend" | "andolan" | "gamak" | "murki" | "taan"
      meendFromOffset: null,
      time: 0.0,
      duration: 0.70,                 // >= 0.14s, 0 monophonic overlaps
      matra: 1,
      isSam: true,
      isKhali: false,
      lane: "vocal",
      hand: "right",
      clef: "treble"
    }
  ]
}
```

### 2.4 Triple Levels 1–9 Curriculum Schema (`PIANO_CURRICULUM`, `UKULELE_CURRICULUM`, `VOCAL_CURRICULUM`)
All three curricula expose identical Level (`1..9`) → Lesson (`4/level`, `36` each) → Part (`3/lesson`, `108` each = `324` total parts) structures with zero ID collisions:
- Piano: `level_*`, `l1_lesson_1`, `l1_1_p1` (`solo` / `chords` / `combined`, `7,923` notes).
- Ukulele: `uku_level_*`, `uku_l1_lesson_1`, `uku_l1_1_p1`, `uku_curr_*` (`solo` / `chords` / `combined`, `9,090` notes).
- Vocal: `voc_level_*`, `voc_l1_lesson_1`, `voc_l1_1_p1`, `voc_curr_*` (`partType`: `swara` / `raga` / `bandish`, `focus`: `swara_aroha` / `alankar_pakad` / `bandish`, `3,513` notes).

---

## 3. Multi-Instrument `GameEngine`, Headphone Split & `ProgressManager`

- **`GameEngine.setInstrumentContext({ instrument, renderer, keyboard, synth })`**: Cleanly pauses & releases voices (`30 ms`), hot-swaps active renderer (`YousicianRenderer` ↔ `UkuleleTabRenderer` ↔ `VocalPitchRenderer`), bottom dock (`PianoKeyboard` ↔ `UkuleleFretboard` ↔ `VocalSwaraBoard`), and guide synth (`PianoSynthesizer` ↔ `UkuleleSynthesizer` ↔ `VocalSynthesizer`) while keeping ONE shared `BackingTrackEngine` + `AudioContext`.
- **Headphone Split**: `backingAudioEnabled` (default `true`, vol `0.65`) always plays `BackingTrackEngine` (studio bands or Tanpura+Tabla) when `isPlaying && !isWaiting`; `referenceAudioEnabled` (`#btnPlayAlongToggle`) gates ONLY guide notes. In Vocal mode, `setVocalLayer("tanpura"|"tabla", bool)` maps `#btnHandLeft`/`#btnHandRight` to Tanpura & Tabla without ever disabling vocal scoring; Wait mode halts Tabla (`stopRhythm()`) while optionally keeping the soft Tanpura drone alive; `pause()` drops `getActiveVoiceCount()` to `0`.
- **3-Way `ProgressManager`**: Isolated stores under `"yousician_piano_progress_v1"`, `"yousician_ukulele_progress_v1"`, and `"yousician_vocal_progress_v1"`.

---

## 4. Evaluator & Canvas Ballistic Math

- **Piano**: `perfectWindowSec = 0.14`, `goodWindowSec = 0.28`, `55 ms` Wait chord cluster, `activeHands` register guard.
- **Ukulele**: `strumStaggerToleranceSec = 0.095` in Flow mode, skips pitch-register split, auto-credits simultaneous High-G unison sibling strings, enforces calibrated `(string, fret)` on solo overlaps.
- **Vocal (`evaluateVocalFrame`)**: Continuous Flow hold-coverage (`>=65%` Perfect / `>=35%` Good, tiered `±30¢/±22¢/±15¢` Perfect & `±52¢/±42¢/±30¢` Good + `+5¢` 12-TET cushion, `120 ms` attack / `80 ms` release grace, `< 0.45 s` taan 2-frame dwell, meend/andolan/gamak tolerance, zero breath/unvoiced wrong-note spam) + Wait steady pitch-lock (`180 ms` sustained / `85 ms` short, `1`-frame drop tolerance, `waitLockProgress ∈ [0, 1]`).
- **Parabolic Jumping Orbs**: `YousicianRenderer`, `UkuleleTabRenderer`, and `VocalPitchRenderer` all compute `C0`-continuous uniform-gravity parabolas `y(u) = (1 - u)*y0 + u*y1 - 4*H*u*(1 - u)` along the playhead.

---

## 5. Backend Server Endpoints (`server.py` ↔ Android `LocalAppServer.kt` + `AppDataStore.kt` — Exact 12 GET + 13 POST Parity)

Every route below **MUST** exist with identical HTTP methods, query parameters, JSON/binary schemas, status codes (`200`/`206`/`400`/`403`/`404`), `Range` WAV support, and 3-way Piano↔Ukulele↔Vocal isolation on **both** `server.py` (`ThreadingTCPServer`, `request_queue_size = 128`) and Android's `LocalAppServer.kt` + `AppDataStore.kt`:

- **Songs & MIDI (`1 GET` + `2 POST`)**: `GET /api/songs`, `POST /api/songs/save`, `POST /api/parse-midi`.
- **Piano Dataset (`audio_dataset/`, `3 GET` + `3 POST`)**: `GET /api/dataset/{summary,profile,zip}`, `POST /api/dataset/{sample,recalibrate,reset}`, plus Range `206` `GET /audio_dataset/samples/<file>`.
- **Ukulele Dataset (`audio_dataset/ukulele/`, `3 GET` + `3 POST`)**: `GET /api/dataset/ukulele/{summary,profile,zip}`, `POST /api/dataset/ukulele/{sample,recalibrate,reset}`, plus Range `206` `GET /audio_dataset/ukulele/samples/<file>`.
- **Vocal Dataset (`audio_dataset/vocal/`, `3 GET` + `3 POST`)**:
  - `GET /api/dataset/vocal/summary`, `GET /api/dataset/vocal/profile`, `GET /api/dataset/vocal/zip` (`vocal_acoustic_dataset.zip`).
  - `POST /api/dataset/vocal/sample` (writes sanitized `.wav` + updates `audio_dataset/vocal/manifest.json`), `POST /api/dataset/vocal/recalibrate` (`400` if 0 WAVs; runs `scripts/calibrate_vocal.py --real-wavs` on desktop or `AcousticCalibrator.calibrateVocal` on Android), `POST /api/dataset/vocal/reset` (isolated — deletes ONLY vocal samples & profile).
  - Range `206` `GET /audio_dataset/vocal/samples/<file>` (in `LocalAppServer.kt`, matched BEFORE `/audio_dataset/samples/`).
- **Last-Session Practice Recordings (`session_recordings/<piano|ukulele|vocal>/`, `2 GET` + `2 POST`)**:
  - `POST /api/sessions/recording/audio?instrument=<piano|ukulele|vocal>&sessionId=<id>`
  - `POST /api/sessions/recording/meta`
  - `GET /api/sessions/recordings` (optional `?instrument=piano|ukulele|vocal`)
  - `GET /api/sessions/recordings/<inst>/<id>.json` & Range `206` `GET /session_recordings/<inst>/<id>.wav`.

---

## 6. Android Native App Architecture & Browser ↔ Android Parity Contract (`android/`, Package `com.ojussinghal.learnmusic`)

**Bidirectional Parity Mandate**: Whenever any change is completed and tested on **Browser** OR **Android**, the counterpart platform **MUST** be updated and verified before the task is closed or committed.

| Parity Surface | Browser / Desktop (`piano-app/`) | Android (`android/app/`) | Contract & Sync Rule |
| :--- | :--- | :--- | :--- |
| **Shared Web App & Static Assets** | `index.html`, `style.css`, `js/**` (`49` modules), `assets/`, `songs_data/`, `samples/`, `audio_dataset/` | `build.gradle.kts` (`syncWebAssets` → `assets/www/`, incl. optional `ukulele/calibrated_profile.json` & `vocal/calibrated_profile.json`), `LocalAppServer.kt` (`guessMimeType`) | Add any new top-level web asset dir/file to `syncWebAssets` and any new file extension to `guessMimeType`; seed mutable initial data in `AppDataStore.kt`. |
| **REST API & Storage** | `server.py` (`do_GET`, `do_POST`) | `LocalAppServer.kt` (`handleGet`, `handlePost`) + `AppDataStore.kt` | Exact 1:1 **12 GET + 13 POST** `/api/*` route, payload, status code, Range `206` (`/audio_dataset/{ukulele/samples,vocal/samples,samples}/`, `/session_recordings/<inst>/`), path-traversal guard & 3-way isolation parity (enforced by `verify_piano_app.sh` Stage 5). |
| **Acoustic Calibration** | `scripts/calibrate_and_benchmark.py`, `scripts/calibrate_ukulele.py`, `scripts/calibrate_vocal.py` | `AcousticCalibrator.kt` (`calibratePiano`, `calibrateUkulele`, `calibrateVocal`) | Keep FFT sizes (`4096/8192/1024`), Piano (`36..96`, `10` harmonics), Ukulele (`55..84`, `8` harmonics, `strumWindowMs=122`, `stringProfiles` Steps 29–31), and Vocal (`2048` sub-frame, `68–3800 Hz`, Wiener–Khinchin NSDF+CMNDF + LHS, `M <= 52.5` Male/Female split, `0.45*(L+5)+0.35*R+0.20*(H-14)` tonic `Sa` formula, `voiceProfile`/`swaraOffsetsCents`) identical. |
| **MIDI Parsing & Live Input** | `server.py` (`MidiParser`), `js/parser/midi.js`, `js/audio/midi.js` (Web MIDI) | `MidiFileParser.kt` (`/api/parse-midi`), `AndroidMidiBridge.kt` (`MidiManager` USB/BLE → `window.__learnMusicAndroidMidi`) | Keep SMF `[36, 96]` octave folding, timing/barline normalization, and Note-On/Off/device-status semantics identical. |
| **Native Bridges, Downloads, Pickers & Lifecycle** | `<a download>`, `<input type="file">`, `getUserMedia`, `PianoApp.handleNativeBack()`, `PianoApp.handleAppPause()` | `MainActivity.kt`, `AndroidJsBridge.kt` (`window.LearnMusicAndroid`), `AndroidManifest.xml`, `res/xml/file_paths.xml` | Guard every `window.LearnMusicAndroid.<fn>()` call (`setKeepScreenOn`, `downloadDatasetZip` supporting `"piano"|"ukulele"|"vocal"`, `exportManifestJson`, `getConnectedMidiDevices`) and keep `/api/dataset/vocal/zip` + `vocal_acoustic_dataset.zip` wired in `MainActivity.kt` alongside `window.__learnMusicHandleBack` & `window.__learnMusicOnAppPause`. |
| **Touch & Responsive UI** | Desktop mouse/keys + responsive CSS (`style.css`), `PointerEvent` (`pointerdown`) in `keyboard.js`, `fretboard.js`, AND `swara_board.js` | Hardware-accelerated WebView + system bar/cutout insets (`MainActivity.kt`) | Preserve multi-touch `PointerEvent`s on all 3 bottom docks, phone/tablet `@media` breakpoints (portrait + `max-height: 520px` landscape), and `env(safe-area-inset-*)`. |
| **Automated Tests** | `scripts/verify_piano_app.sh` (6 stages) | `android/app/src/test/java/com/ojussinghal/learnmusic/` (`LocalAppServerTest.kt`, `AcousticCalibratorTest.kt`, `MidiFileParserTest.kt`) | Mirror Piano, Ukulele, and Vocal API/calibration/MIDI coverage in both test suites; run `./gradlew testDebugUnitTest assembleDebug` whenever JDK 17 + Android SDK are installed. |
