# Hindustani Classical Vocal — Full-Stack Architecture & Browser ↔ Android Parity Blueprint

> **Document Owner**: `arch-researcher`  
> **Target Repository**: `/Users/ojus/official/piano-app` (`Learn Music` — Browser ES Modules + Python 3 stdlib Server + Native Kotlin Android WebView App)  
> **Scope**: Adding **Vocal (Hindustani Classical)** as a first-class 3rd instrument alongside **61-Key Piano** and **4-String High-G Ukulele**, with **100% preservation of all existing Piano/Ukulele invariants** and **1:1 Bidirectional Browser ↔ Android Parity**.  
> **Companion Phase 1 Specs**:
> - DSP algorithm, pitch thresholds, & calibration math → `docs/VOCAL_ACOUSTIC_RESEARCH.md`
> - Hindustani pedagogy, Levels 1–9 syllabus, Raga/Taal/Bandish repertoire → `docs/VOCAL_CURRICULUM.md`

---

## 0. Non-Negotiable Preservation Invariants

Every change in this blueprint strictly upholds all existing conservatory invariants verified by `verify_piano_app.sh` (Stages 1–6):

1. **Zero Regression on Piano & Ukulele**:
   - Piano `61-key [36..96]` span, `108` Piano curriculum parts (`7,923` notes), `8` repertoire songs (`602` notes), `6/6` Piano WAV fixtures, and `music_learner_piano_progress_v1` remain 100% untouched.
   - Ukulele `G4–C4–E4–A4` tab/fretboard, `108` Ukulele curriculum parts (`9,090` notes), `UkuleleArranger`, `13/13` Ukulele WAV fixtures, same-pitch string disambiguation (`E·f3`/`G·f2`/`C·f4`), and `music_learner_ukulele_progress_v1` remain 100% untouched.
   - Existing recorded WAV files in `audio_dataset/samples/` and `audio_dataset/ukulele/samples/` are NEVER modified or deleted.
2. **Zero External Dependencies**:
   - Frontend remains 100% vanilla ES modules (zero npm, zero bundlers, zero CDN), headless-safe in macOS JavaScriptCore (`jsc -m`).
   - Backend & calibration scripts remain 100% pure Python 3.9 standard library (NO `numpy`/`scipy`, NO backslashes inside `{...}` f-strings).
   - Android remains pure Kotlin + Gradle with `syncWebAssets` packaging the single-source-of-truth web app.
3. **Calm Studio Obsidian & Acoustic Ivory Aesthetic**:
   - **ZERO** neon green, **ZERO** harsh red hexes (`#EF4444`, `#F87171`, `#B91C1C`), **ZERO** `"WRONG NOTE"` / `"MISSED"` floating popups or particle bursts, **ZERO** `window.alert()` / `window.confirm()` calls.
   - Approved Vocal semantic palette (harmonized with `FINGER_PALETTE` & `style.css` tokens):
     - **Tonic / Anchors (`Sa`, `Pa`)**: Warm Champagne Gold `#E2C98A` (`light: #F2E2B8`, `dark: #B89D58`)
     - **Shuddha Swaras (`R, G, m, D, N`)**: Conservatory Sage `#48A870` (`light: #74C695`, `dark: #2F8554`)
     - **Komal Swaras (`r, g, d, n`)**: Conservatory Indigo `#6848F8` (`light: #B0A0F8`, `dark: #4C2FD9`)
     - **Tivra Madhyam (`M`)**: Conservatory Azure `#4090F8` (`light: #98D8F8`, `dark: #256EE0`)
     - **Live Pitch Trace (In-Tune / Slight Drift / Off-Target)**: Soft Sage `#6EE7B7` / Warm Champagne `#E2C98A` / Muted Slate `#8B95A5`
4. **Layout Geometry Invariants**:
   - `.app-header` stays `50px` desktop (`38px` short landscape phone) with ONLY brand/nav + `#instrumentSwitcher` + `#headerGamificationPill`.
   - `#viewStudio > .studio-toolbar` holds all Studio contextual controls (mutually exclusive `#studioCurriculumBar` vs `#studioSongSelectWrap` + `#btnOpenImport`, plus Vocal-only `#vocalControlWrap`, `#btnOpenTrainer`, `.mic-control-bar`, and `#studioRightHints`).
   - `.keyboard-section` stays `142px` (`104px` short landscape phone), hosting 3 mutually exclusive sibling hosts: `#pianoKeyboard`, `#ukuleleFretboard`, `#vocalSwaraBoard`.
   - `footer.control-dock` keeps its exact 2-row `.dock-scrubber-row` + `.dock-main-row` structure.
5. **Strict Headphone Backing Split**:
   - ONE shared `AudioContext` owned by `PianoSynthesizer` and shared across `UkuleleSynthesizer`, `VocalSynthesizer`, and `BackingTrackEngine`.
   - `#btnPlayAlongToggle` (`game.referenceAudioEnabled`) **exclusively** gates guide notes (`VocalSynthesizer` harmonium/vocal guide melody).
   - `#btnBackingToggle` (`game.backingAudioEnabled`, default `true`, volume `0.65`) gates `BackingTrackEngine` (stereo **Tanpura Drone + Tabla Theka**), which ALWAYS plays when `isPlaying` regardless of whether `Play-Along` is ON or OFF!
   - `pause()`, `seek()`, `restart()`, `setInstrumentContext()`, and `handleAppPause()` release ALL voices cleanly in `30 ms` (`getActiveVoiceCount() === 0`).

---

## 1. Module Map & Exact File Ownership

### 1.1 New Files (11 Files Total: 10 ES Modules + 1 Python Script)

Adding 10 new ES modules brings the frontend from **`37` → `47` ES modules** under `js/**`:

| File Path | Primary Exports | Responsibility & Frozen Contract |
| :--- | :--- | :--- |
| `js/vocal/swaras.js` | `SWARA_DEFS`, `VOICE_PRESETS`, `TONIC_SA_OPTIONS`, `SWARA_PALETTE`, `JUST_RATIOS`, `swaraToFreq`, `midiToJustFreq`, `freqToSwaraInfo`, `midiToSwaraLabel`, `formatSwaraDisplay`, `resolveVocalRange`, `getRagaDroneNote` | Pure Hindustani 12-Swara & 22-Shruti math engine. Supports **Just Intonation** (`1/1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8`) and **12-TET** (`2^(k/12)`). Voice presets: `male` (default `Sa = C#3`, MIDI `49`, `138.59 Hz`, comfortable span `G2–F4`, HPF `70 Hz`) and `female` (default `Sa = G#3/A3`, MIDI `56`/`57`, `207.65–220.00 Hz`, comfortable span `D3–E5`, HPF `120 Hz`). Full chromatic `Sa` options `G2 (43)`..`D4 (62)` with Hindustani Kali 1–5 / Safed 1–7 labels. Zero DOM dependencies. |
| `js/vocal/arranger.js` | `VocalArranger`, `arrangeSongForVocal`, `transposeVocalSong`, `verifyVocalSong` | Universal movable-`Sa` Vocal arranger & transposer. (1) Converts any Piano/imported Song JSON into monophonic Vocal Song JSON (`instrument: "vocal"`, `lane: "vocal"`, `hand: "right"`, `clef: "treble"`): extracts top melody voice, resolves simultaneous overlaps (`0` overlaps), optimal-octave folds into `[saMidi - 5, saMidi + 19]` (Mandra `Pa` to Taar `Pa`), tags each note with `swaraOffset`, `swaraIndex`, `swaraName`, `swaraDevanagari`, `saptak`, `targetFreqHz`, `swaraColor`. (2) Dynamically re-transposes native `Sa`-relative Vocal curriculum parts & Raga songs whenever `{ voiceType, saMidi, tuning }` changes, without mutating canonical templates. `verifyVocalSong(song)` enforces 0 overlaps, valid `pitch`/`targetFreqHz`, valid `backingStyle`. |
| `js/vocal/curriculum.js` | `VOCAL_CURRICULUM`, `getVocalCurriculumLevels`, `getVocalLevelByNumber`, `getVocalLessonById`, `getVocalPartById`, `getNextVocalPart`, `getAllVocalCurriculumParts`, `getVocalCurriculumSongById` | Structured Hindustani Classical Vocal **Levels 1–9** curriculum (`9` levels × `4` lessons × `3` parts = **`36` lessons, `108` playable parts**). IDs strictly prefixed `voc_level_*`, `voc_l1_lesson_1`, `voc_l1_1_p1`, `voc_curr_*` (0 collisions with Piano `l*` or Ukulele `uku_*`). Every lesson has 3 parts (`partType: "swara" | "raga" | "bandish"`), authentic Raga/Thaat/Taal metadata, `backingStyle` in `VALID_BACKING_STYLES`, and `Sa`-relative `swaraOffset` + default `pitch` anchored at default Male `Sa = 49` (dynamically re-transposable via `transposeVocalSong`). |
| `js/vocal/songs.js` | `VOCAL_SONG_LIBRARY`, `getVocalSongById` | Curated native Hindustani Classical repertoire (Sargam Geets, Traditional Bandishes, Lakshan Geets across Yaman, Bhupali, Bhairav, Kafi, Khamaj, Bilawal, Bhimpalasi, Desh, Bageshri, Malkauns — aligned with `docs/VOCAL_CURRICULUM.md`), stored in movable-`Sa` Vocal Song JSON (`instrument: "vocal"`, `raga`, `thaat`, `taal`, `matras`, `droneNote`, `backingStyle`, `bols`/lyrics). |
| `js/vocal/renderer.js` | `VocalCanvasRenderer` | 60 FPS Retina 2D Canvas Hindustani Pitch-Ribbon & Swara-Lane visualizer sharing `#stageCanvas`. Full `PianoStageRenderer`/`UkuleleTabRenderer` API parity: `render(gameState)`, `addHitFeedback`, `setActiveHands`, `setTunerState`, `setVocalConfig`, `resetEffects`, `clearWrongHints`, `resize`, `computeBallPosition`. Features: horizontal swara guide lanes (champagne hairlines on `Sa`/`Pa`, sage on active Raga swaras), left-rail Bhatkhande swara badges (`.P .. S .. S'`), scrolling sustained swara bars with lyric/bol captions & `meend` glide curves, progressive in-tune fill, real-time continuous voice pitch-trace spline (`f0Hz` history ring buffer) with calm sage/champagne/slate coloring, top Raga/Taal/Matra (`Sam ×`, `Tali`, `Khali ○`) HUD strip, and optional top-right pitch/cents mini-capsule. |
| `js/vocal/swara_board.js` | `VocalSwaraBoard` | Interactive bottom Harmonium / Swara Reference Dock mounted in `#vocalSwaraBoard` (`.keyboard-section`, `142px`). Full `PianoKeyboard`/`UkuleleFretboard` API parity: `activeKeys`, `pressKey`, `releaseKey`, `clearAll`, `setTargetNotes`, `clearTargetHighlights`, `setTunerState`, `setVocalConfig`, `getNoteInfo`, `destroy`. Top `22px` bar hosts Raga/`Sa` badge + live continuous **−50¢…0¢…+50¢ Pitch Needle Meter** + Saptak indicator; main strip renders 25-pad (`Mandra Pa .P` → `Taar Pa P'`) two-tier Harmonium/Swara keys (lower Shuddha keys, raised upper Komal/Tivra keys, champagne accent on `Sa`/`Pa`, active Raga indicator dots). Multi-touch `PointerEvent`s (`pointerdown`, `pointerup`, `pointercancel`) so both desktop mouse/touch and Android touch play reference tones and evaluate hits. |
| `js/audio/vocal_profile.js` | `CALIBRATED_VOCAL_PROFILE` | Default & recalibratable Vocal Acoustic Profile JSON schema (`version`, `calibrated`, `instrument: { type: "vocal", ... }`, `dsp`, `silenceProfile` [400 × 25 Hz bands], `voiceProfile: { voiceType, recommendedSaMidi, comfortLowMidi, comfortHighMidi, minHz, maxHz, hpfHz, vibratoToleranceCents, tanpuraBleedFloor }`, `swaraOffsets`, `benchmarkSummary`). Updated by `scripts/calibrate_vocal.py` and overridable at runtime via `/api/dataset/vocal/profile`. |
| `js/audio/vocal_detector.js` | `VocalPitchDetector` | Zero-dependency real-time monophonic singing pitch detector running on the existing `48 kHz` / `4096`-win / `1024`-hop `AudioWorklet` stream (exact algorithm constants from `docs/VOCAL_ACOUSTIC_RESEARCH.md`: voice-adaptive bandpass, CMNDF/NSDF + harmonic-comb octave-error verifier + median/hysteresis tracker + voicing clarity/ZCR consonant rejection + vibrato center estimator + Tanpura bleed immunity). API parity with `CalibratedPolyphonicDetector` / `UkulelePolyphonicDetector`: `setSampleRate`, `setSensitivity`, `setVocalConfig`, `reloadProfile`, `resetState`, `detect(frame, context)`. |
| `js/audio/vocal_synth.js` | `VocalSynthesizer` | Warm Harmonium + Soft Vowel-Formant / Bansuri guide synthesizer sharing `PianoSynthesizer`'s `AudioContext` + `BackingTrackEngine` (`new VocalSynthesizer(pianoSynth)`). Supports Just Intonation & 12-TET exact `freqHz`, smooth breath envelope (`25 ms` attack), `playNote(midi, dur, vel, meta)`, `playGlide(fromFreq, toFreq, dur, vel)` for `meend`, `stopAllNotes()` (30 ms fade), `playMetronomeClick(isDownbeat)` (soft Manjira/Sam wood click), `setMuted(bool)` (NEVER mutes `BackingTrackEngine`), `setVolume(vol)`, `setVocalConfig`, plus `playNoteCount` & `metronomeClickCount` counters. |
| `js/trainer/vocal_curriculum.js` | `VOCAL_TRAINING_CURRICULUM`, `VOCAL_DATASET_CATEGORIES`, `VOCAL_SPEC`, `getVocalTrainingSteps` | Vocal Voice & Tonic Calibration Trainer protocol (Room Silence, Low/Mid/High comfortable voice range → automatic Male/Female `Sa` recommendation, sustained Madhya Saptak swaras, Komal/Tivra pitch check, Meend/Vibrato stability, optional Tanpura bleed check — exact step count & IDs aligned with `docs/VOCAL_ACOUSTIC_RESEARCH.md`). Dynamic `getVocalTrainingSteps(saMidi, voiceType)` computes exact target frequencies & swara labels for the user's selected `Sa`. |
| `scripts/calibrate_vocal.py` | CLI `--real-wavs` / `--synthetic-benchmark` | Pure Python 3.9 stdlib vocal calibration & benchmark script (NO numpy/scipy). Reads `audio_dataset/vocal/{manifest.json, samples/*.wav}`, computes `silenceProfile` (400 × 25 Hz bands), runs pure-Python YIN/NSDF + harmonic octave-check F0 analysis to measure vocal range (`minHz`, `maxHz`, `recommendedSaMidi`, `voiceType`), writes `audio_dataset/vocal/calibrated_profile.json` and updates `js/audio/vocal_profile.js`. `--synthetic-benchmark` validates Male & Female formants, octave leaps, vibrato, meend, consonants, silence, and Tanpura bleed. |

---

### 1.2 Exact Integration Points in Existing Web Files (13 Files)

| File | Exact Surgical Edits |
| :--- | :--- |
| `index.html` | Add **8 exact DOM IDs** (see §2.2 for exact hierarchy): `#btnInstrumentVocal` inside `#instrumentSwitcher`; `#vocalControlWrap` (`#btnVoiceMale`, `#btnVoiceFemale`, `#vocalSaSelect`, `#btnVocalTuningToggle`) inside `#studioHeaderControls`; `#vocalLegendPill` inside `#studioRightHints`; `#vocalSwaraBoard` inside `.keyboard-section`. Update `<title>` cleanly. |
| `style.css` | Add `body[data-instrument="vocal"]` subtle Warm Champagne / Amber-Ivory accent theme (zero harsh red/neon green), compact 3-button `.instrument-switcher` sizing across desktop + `@media (max-width: 900px)` + `@media (max-width: 780px)` + `@media (max-height: 520px) and (orientation: landscape)`, `.vocal-control-wrap` toolbar capsule, `.vocal-swara-board-host` & `.vocal-swara-board` (`142px` / `104px` landscape, `touch-action: none` desktop + `touch-action: pan-x` mobile), and `.vocal-trainer-diagram` inside Data Trainer. |
| `js/app.js` | Bind all 8 new DOM IDs (`172/172` matched). Extend `activeInstrument` to `"piano" \| "ukulele" \| "vocal"` (persisted in `"music_learner_active_instrument"`). Persist vocal settings (`{ voiceType, saMidi, tuning }`) in `"music_learner_vocal_settings_v1"`. Instantiate `vocalSynth`, `vocalRenderer`, `vocalSwaraBoard`, `vocalProgress` (`"music_learner_vocal_progress_v1"`), `_vocalSongCache`. Add `isVocalMode()`, `setVocalConfig()`, `getActiveSongs()`, `VOCAL_KEY_MAP` (`A..K` + `W,E,T,Y,U`). Extend `setInstrument`, `updateInstrumentCopyUI`, `updateStudioCurriculumBar` (keep headless `mockApp` safe!), `_resolvePartEntry` (`voc_` prefix), `startCurriculumPart`, `toggleHandPractice`/`updateHandToggleUI` (`Tanpura`/`Tabla` in Vocal mode), `handleDetectedPitch`/`updateTunerUI`, `_hydrateCustomCalibrationProfiles`, `renderLearnView`, `renderSongsView`, `_saveCompletedSessionRecording`, `volumeSlider`, `toggleMicrophone`. |
| `js/engine/game.js` | Accept `"vocal"` in `constructor`, `setInstrumentContext`, `loadSong`. Add `_isVocalMode()`, skip `PianoFingeringEngine` when `instrument === "ukulele" \|\| instrument === "vocal"`. Add `vocalLayers = { tanpura: true, tabla: true }`, `vocalConfig = { voiceType, saMidi, tuning }`, `setVocalLayer`, `toggleVocalLayer`, `getVocalLayers`, `setVocalConfig`, `handleVocalPitchFrame(pitchResult)`. Extend `_playGuideNotesBatch` for Vocal (`freqHz`, `meendFromFreqHz`) and `processAudioAndEvents` so Tanpura+Tabla respect headphone split and `pause()` drops active voices to `0`. |
| `js/engine/evaluator.js` | Add `isVocalSong()` helper. Skip Piano pitch-register split in `_shouldIgnoreDisabledHandInput` when `isVocalSong()`. Add `evaluateVocalFrame(pitchResult, currentTime)` for continuous monophonic singing sustain scoring in both **Flow** (accumulated in-tune dwell over target swara window, glide/breath grace, zero spam wrong notes) and **Wait** (continuous pitch lock dwell `>= 140 ms` within `±40¢` of `targetFreqHz`, plus full compatibility with discrete `evaluatePlayedNotes` clicks/keys/tests). |
| `js/audio/mic.js` | Import `VocalPitchDetector`. Instantiate `this.vocalDetector`. Extend `instrument` to `"piano" \| "ukulele" \| "vocal"`. Add `setVocalConfig({ voiceType, saMidi, tuning, ragaSwaras })`. Update `_getTargetHpfHz()` (`52 Hz` Piano, `180/135 Hz` Ukulele, `70 Hz` Male / `120 Hz` Female Vocal). Forward `{ rms, expectedMidis, expectedTargetFreqs }` and emit continuous vocal pitch telemetry every hop (`~21.3 ms`) to `onPitch` & `onAudioFrame`. |
| `js/audio/backing_track.js` | Add 7 Hindustani backing styles to `VALID_BACKING_STYLES`: `tanpura_alap`, `tanpura_teentaal`, `tanpura_dadra`, `tanpura_keherwa`, `tanpura_rupak`, `tanpura_jhaptal`, `tanpura_ektaal`. Add `vocalLayers = { tanpura: true, tabla: true }`, `setVocalLayers`, `setVocalTonic(saMidi, tuning, droneNote)`. Implement stereo 4-string Jawari Tanpura synthesizer (`Pa/Ma/Ni – Sa' – Sa' – Sa`) and Web Audio Tabla synthesizer (Bayan `Ge/Ghe` + Dayan `Na/Ta/Tin/Te`, `Dha`, `Dhin`). In Vocal Wait Mode, pause Tabla immediately (`stopRhythm()`) while optionally sustaining soft Tanpura; on `pause()` / `seek()` / `!enabled`, `stopAll()` releases 100% of voices in `30 ms`. |
| `js/audio/session_recorder.js` | Accept `"vocal"` in `beginSession()` (`"piano" \| "ukulele" \| "vocal"`). Persist `vocalConfig` in `telemetry.playback` and optional vocal pitch fields (`f0Hz`, `swaraName`, `centsOff`, `voicingConfidence`) in `detectorOnsets`. |
| `js/gamification/progress.js` | Add `VOCAL_STORAGE_KEY = "music_learner_vocal_progress_v1"`, export `VOCAL_RANKS` (6 Hindustani ranks) and `VOCAL_ACHIEVEMENT_DEFINITIONS` (8 milestones). Extend `ProgressManager` constructor to recognize `instrument === "vocal"`. Extend `_evaluateAchievements` so `"raga"` unlocks `chord_explorer` and `"bandish"` unlocks `two_hand_harmony`. |
| `js/trainer/storage.js` | Extend `setInstrument` for `"vocal"` (`storageKey: "music_learner_vocal_dataset_manifest_v1"`, `apiBase: "/api/dataset/vocal"`, `samplesUrlPrefix: "/audio_dataset/vocal/samples"`, `zipFilename: "vocal_acoustic_dataset.zip"`). Extend `fetchCustomProfile()` to accept both `(templates && silenceProfile)` AND `(voiceProfile && silenceProfile)`. |
| `js/trainer/trainer.js` | Import `VOCAL_TRAINING_CURRICULUM`, `VOCAL_DATASET_CATEGORIES`, `getVocalTrainingSteps`. Extend `setInstrument("vocal", { synth, keyboard, vocalConfig })`, `_getInstrumentHeaderCopy()`, `renderActiveStep()`, `renderMiniVocalGuide(step)`, `playReferenceTone()`, `executeRecordingWindow()` (`"SING & HOLD"`), `finishRecording()`, recalibration status message (recommended `Sa` + vocal range). Replace blocking reset dialog with calm two-click inline `"Confirm Reset?"` state (zero `alert`/`confirm`). |
| `server.py` | Add `VOCAL_DATASET_DIR`, `VOCAL_SAMPLES_DIR`, `VOCAL_MANIFEST_PATH`, `VOCAL_PROFILE_PATH`. Add all 6 `/api/dataset/vocal/{summary,profile,zip,sample,recalibrate,reset}` routes. Extend `_sanitize_session_instrument` and `/api/sessions/recordings*` filters to accept `"vocal"`. |
| `scripts/analyze_session.py` | Accept `"vocal"` instrument argument, display `vocalConfig` (`voiceType`, `saMidi`, `tuning`) and swara-annotated non-perfect notes in session analysis reports. |

---

### 1.3 Exact Integration Points in Android Native Files (8 Files)

| File | Exact Surgical Edits |
| :--- | :--- |
| `android/app/build.gradle.kts` | `js/` sync automatically bundles all `js/vocal/*.js`, `js/audio/vocal_*.js`, `js/trainer/vocal_curriculum.js`. Update `audio_dataset` sync block to optionally include `ukulele/calibrated_profile.json` and `vocal/calibrated_profile.json` alongside `calibrated_profile.json` (zero extra extensions needed in `guessMimeType`). |
| `android/app/src/main/java/com/ojussinghal/learnmusic/AppDataStore.kt` | Add `vocalDatasetDir`, `vocalSamplesDir`, `vocalManifestFile`, `vocalProfileFile` under `audio_dataset/vocal/` (`init` calls `vocalSamplesDir.mkdirs()`). Replace binary `isUkulele(inst)` with 3-way `normalizeInstrument(raw)` (`"piano" \| "ukulele" \| "vocal"`). Route `recalibrate("vocal")` → `AcousticCalibrator.calibrateVocal(sDir, manifest)`. Route `audio_url` → `/audio_dataset/vocal/samples/$filename`. Update `normalizeSessionInstrument(raw)` to accept `"vocal"`. Guarantee `resetDataset("vocal")` never touches Piano or Ukulele. |
| `android/app/src/main/java/com/ojussinghal/learnmusic/LocalAppServer.kt` | Add exact 1:1 GET routes: `/api/dataset/vocal/summary`, `/api/dataset/vocal/profile`, `/api/dataset/vocal/zip`, `/audio_dataset/vocal/samples/` (Range `206`, placed BEFORE `/audio_dataset/samples/`). Add exact 1:1 POST routes: `/api/dataset/vocal/sample`, `/api/dataset/vocal/recalibrate` (`400` on 0 WAVs), `/api/dataset/vocal/reset`. Expand `/api/sessions/recordings*` & `/session_recordings/*` instrument guard from `("piano", "ukulele")` to `setOf("piano", "ukulele", "vocal")`. |
| `android/app/src/main/java/com/ojussinghal/learnmusic/AcousticCalibrator.kt` | Add `calibrateVocal(samplesDir: File, manifest: JSONObject): JSONObject` mirroring `scripts/calibrate_vocal.py` 1:1 (throws `IllegalStateException` on 0 WAVs, computes 400-band `silenceProfile`, pure-Kotlin YIN/NSDF + harmonic octave-check F0 analysis across voiced frames, derives `comfortLowMidi`, `comfortHighMidi`, `recommendedSaMidi`, `voiceType`, `hpfHz`, `tanpuraBleedFloor`, returns exact `CALIBRATED_VOCAL_PROFILE` JSON schema). |
| `android/app/src/main/java/com/ojussinghal/learnmusic/AndroidJsBridge.kt` | Update `downloadDatasetZip(instrument: String)` to pass `"vocal"` as well as `"ukulele"` and `"piano"`. |
| `android/app/src/main/java/com/ojussinghal/learnmusic/MainActivity.kt` | Intercept `path == "/api/dataset/vocal/zip"` in `shouldOverrideUrlLoading`, match `url.contains("/api/dataset/vocal/zip")` in `DownloadListener`, and map `"vocal"` → `"vocal_acoustic_dataset.zip"` in `exportDatasetZip(instrument)`. (Mic permissions, `FLAG_KEEP_SCREEN_ON`, Back/Pause hooks, and `FileProvider` share sheet already work automatically for Vocal!) |
| `android/app/src/test/java/com/ojussinghal/learnmusic/LocalAppServerTest.kt` | Add new Vocal JS routes & `/api/dataset/vocal/summary` to concurrent asset test; add `enforcesVocalDatasetAndSessionRecordingLifecycleAndIsolation()` verifying `400` empty recalibrate, sample upload, Range `206`, ZIP contents, recalibrate, profile GET, vocal session recording audio/meta/Range, and 3-way reset isolation. |
| `android/app/src/test/java/com/ojussinghal/learnmusic/AcousticCalibratorTest.kt` | Add `calibratesMaleAndFemaleVocalProfilesFromSyntheticWavs()` and `vocalCalibrationFailsCleanlyWithZeroWavs()`. |

---

## 2. Exact UI & DOM ID Contract (Stage 1 Layout Invariant Safe)

### 2.1 Visual & Structural Placement Map

```
header.app-header (50px desktop / 38px short landscape phone)
 ├─ .header-left
 │   ├─ button#btnBrandHome (Brand mark + "Music Learner <Piano|Ukulele|Vocal>" + #brandStageBadge)
 │   ├─ nav.view-nav (Home | Learn | Songs | Studio)
 │   └─ div#instrumentSwitcher (3-way segmented pill:
 │        #btnInstrumentPiano ("Piano")
 │        #btnInstrumentUkulele ("Ukulele")
 │        #btnInstrumentVocal ("Vocal")   <-- NEW #1
 │      )
 └─ .header-right
     └─ button#headerGamificationPill (Streak · Rank · XP — isolated per instrument!)

div#viewStudio.studio-view
 ├─ div.studio-toolbar
 │   ├─ div#studioHeaderControls.studio-toolbar-left
 │   │   ├─ div#studioCurriculumBar          (Curriculum mode only)
 │   │   ├─ div#studioSongSelectWrap         (Song/Free mode only)
 │   │   ├─ button#btnOpenImport             (Song/Free mode only)
 │   │   ├─ div#vocalControlWrap             <-- NEW #2 (display:none unless Vocal; stays visible in BOTH Curriculum & Song modes!)
 │   │   │   ├─ .vocal-voice-group
 │   │   │   │   ├─ button#btnVoiceMale      <-- NEW #3 ("M" · Male preset, default C#3)
 │   │   │   │   └─ button#btnVoiceFemale    <-- NEW #4 ("F" · Female preset, default G#3/A3)
 │   │   │   ├─ select#vocalSaSelect         <-- NEW #5 (Tonic Sa dropdown: "Sa: C#3 · Kali 1", etc.)
 │   │   │   └─ button#btnVocalTuningToggle  <-- NEW #6 ("JI" / "12-TET" microtonal tuning toggle)
 │   │   └─ button#btnOpenTrainer            (Data Trainer · 0/28 Piano, 0/31 Ukulele, 0/N Vocal)
 │   └─ div.studio-toolbar-right
 │       ├─ div.mic-control-bar (#btnMicToggle, #tunerDisplay, #micSensSlider)
 │       └─ div#studioRightHints
 │           ├─ div#fingerLegendPill         (Hidden in Vocal mode)
 │           ├─ div#vocalLegendPill          <-- NEW #7 (Shown ONLY in Vocal mode: "S·P" Anchor, "Shuddha", "Vikrit")
 │           └─ span.header-shortcuts-hint   ("Space Play · L R <Hands|Tracks|Accomp>")
 │
 ├─ main.main-stage
 │   └─ canvas#stageCanvas                   (Shared 60 FPS Retina Canvas: Piano ↔ Ukulele ↔ Vocal)
 │
 ├─ section.keyboard-section (142px desktop / 104px short landscape phone)
 │   ├─ div#pianoKeyboard                    (Piano only)
 │   ├─ div#ukuleleFretboard                 (Ukulele only)
 │   └─ div#vocalSwaraBoard                  <-- NEW #8 (Vocal only: 22px Pitch Needle + 25-pad Harmonium Swara Bar)
 │
 └─ footer.control-dock (2-row dock — UNCHANGED DOM structure!)
     ├─ div.dock-scrubber-row (#timeCurrent, #timelineSlider, #timeTotal)
     └─ div.dock-main-row
         ├─ .dock-left: Play/Pause, Restart, Flow/Wait, #btnHandLeft ("Tanpura" in Vocal), #btnHandRight ("Tabla" in Vocal)
         ├─ .dock-center: Tempo (-5 / readout / +5 / slider) + 50/75/100/125% presets
         └─ .dock-right: #btnPlayAlongToggle (Guide Voice ONLY), .backing-audio-capsule (Tanpura+Tabla Backing), Metronome, Volume
```

### 2.2 Exact Inventory of 8 New DOM IDs (`164 → 172` Matched Bindings)

Every ID below MUST exist verbatim in `index.html` AND be bound via `document.getElementById("...")` in `js/app.js` (`this.dom`) so `verify_piano_app.sh` Stage 1 reports **`172/172` matched DOM IDs** with zero missing or orphaned bindings:

| # | DOM ID | Tag | Required Ancestor (Stage 1 Audit) | Default Visibility | Purpose |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `btnInstrumentVocal` | `<button>` | `.app-header` → `#instrumentSwitcher` | Visible | 3rd instrument switcher pill (`data-instrument="vocal"`, `aria-pressed="false"`, title `"Hindustani Classical Vocal Conservatory (Swaras, Ragas & Bandish)"`) |
| 2 | `vocalControlWrap` | `<div>` | `#viewStudio` → `.studio-toolbar` → `#studioHeaderControls` | `display: none` | Compact inline vocal scale/voice capsule; shown ONLY when `activeInstrument === "vocal"` (visible in BOTH Curriculum and Song/Free modes) |
| 3 | `btnVoiceMale` | `<button>` | `#viewStudio` → `.studio-toolbar` → `#vocalControlWrap` | Inside `#vocalControlWrap` | Selects Male voice preset (default `Sa = C#3 / MIDI 49`, HPF `70 Hz`, range `G2–F4`) |
| 4 | `btnVoiceFemale` | `<button>` | `#viewStudio` → `.studio-toolbar` → `#vocalControlWrap` | Inside `#vocalControlWrap` | Selects Female voice preset (default `Sa = G#3 / MIDI 56` or `A3 / MIDI 57`, HPF `120 Hz`, range `D3–E5`) |
| 5 | `vocalSaSelect` | `<select>` | `#viewStudio` → `.studio-toolbar` → `#vocalControlWrap` | Inside `#vocalControlWrap` | Chromatic Tonic `Sa` selector (`G2`–`D4`) with Hindustani Kali/Safed labels; dynamically transposes active Vocal piece & updates Tanpura tonic + detector + Swara Board |
| 6 | `btnVocalTuningToggle` | `<button>` | `#viewStudio` → `.studio-toolbar` → `#vocalControlWrap` | Inside `#vocalControlWrap` | Toggles **Just Intonation (`JI`, default)** ↔ **12-TET (`12-TET`)** reference frequencies across `VocalSynthesizer`, `VocalPitchDetector`, `BackingTrackEngine`, and `NoteEvaluator` |
| 7 | `vocalLegendPill` | `<div>` | `#viewStudio` → `.studio-toolbar` → `#studioRightHints` | `display: none` | Calm 3-chip legend shown ONLY in Vocal mode (`S·P` Champagne, `Shuddha` Sage, `Vikrit` Indigo/Azure); hides at `@media (max-width: 1040px)` matching `#fingerLegendPill` |
| 8 | `vocalSwaraBoard` | `<div>` | `#viewStudio` → `.keyboard-section` | `display: none` | Sibling host to `#pianoKeyboard` and `#ukuleleFretboard` for `VocalSwaraBoard` (`.vocal-swara-board-host`) |

### 2.3 Collision-Free Guarantees in `.app-header`, `.studio-toolbar`, and `footer.control-dock`

1. **`.app-header` Compact Mobile/Android Ergonomics**:
   - At desktop (`> 900px`): `.inst-switch-btn` uses `padding: 3.5px 9px; font-size: 11px;` — 3 pills (`Piano | Ukulele | Vocal`) occupy only `~168px` total width, leaving ample room inside the `50px` header.
   - At mobile (`<= 780px` & `<= 900px`): `.inst-switch-btn` uses `padding: 3px 7px; font-size: 10.5px;` (`~142px` total), fitting cleanly alongside `.view-nav` and `#headerGamificationPill`.
   - At short landscape phones (`max-height: 520px and orientation: landscape`): `.app-header` stays `38px` `flex-wrap: nowrap`, `.brand-title-light` and `.stage-badge` stay compact so zero elements clip.
2. **`.studio-toolbar` Mutual Exclusion Safety**:
   - `PianoApp.prototype.updateStudioCurriculumBar()` MUST preserve its exact existing behavior for `studioCurriculumBar`, `studioSongSelectWrap`, and `btnOpenImport`, and MUST safely guard optional DOM nodes (`this.dom.vocalControlWrap`) so Stage 2's headless `mockApp` test (which omits `activeInstrument` and `vocalControlWrap`) passes unchanged.
   - `#vocalControlWrap` visibility depends **only** on `this.activeInstrument === "vocal"` (`inline-flex` in Vocal mode, `none` in Piano/Ukulele) — NOT on curriculum vs song mode, because singers need Male/Female & Tonic `Sa` adjustment while practicing Level 1–9 Raga lessons as well as Songs.
   - Compact sizing (`~225px` total width for `[M|F]` + `Sa: C#3 ▾` + `[JI]`) prevents crowding alongside `#studioCurriculumBar` (whose label ellipsizes cleanly) on desktop and scrolls smoothly horizontally inside `.studio-toolbar` on `<= 900px` mobile/Android.
3. **`footer.control-dock` Semantic Contract in Vocal Mode**:
   - **`#btnHandLeft` (Shortcut `L`)**: Displays **`Tanpura`** (`ON`/`OFF`). Calls `game.toggleVocalLayer("tanpura")` → enables/mutes the Tanpura drone stem inside `BackingTrackEngine`. **NEVER** disables vocal note evaluation!
   - **`#btnHandRight` (Shortcut `R`)**: Displays **`Tabla`** (`ON`/`OFF`). Calls `game.toggleVocalLayer("tabla")` → enables/mutes the Tabla theka stem inside `BackingTrackEngine`. **NEVER** disables vocal note evaluation!
   - **`#btnPlayAlongToggle` (`Play-Along`)**: Exclusively plays/mutes `VocalSynthesizer` guide melody notes. Turning `Play-Along OFF` mutes ONLY the guide voice while Tanpura + Tabla continue in headphones.
   - **`#btnBackingToggle` (`Backing`) & `#backingVolumeSlider`**: Master headphone accompaniment switch & gain (`default true, 0.65`) for `BackingTrackEngine` (Tanpura + Tabla combined).
   - **Wait Mode Interaction**: In Piano/Ukulele, `isWaiting` calls `backingTrack.stopAll()`. In Vocal mode, `isWaiting` immediately halts Tabla percussion (`stopRhythm()`) while optionally keeping the gentle Tanpura drone humming if `isPlaying && backingAudioEnabled && vocalLayers.tanpura` (so the singer never loses Tonic `Sa` reference while holding for the next swara). On `pause()`, `seek()`, `restart()`, `setBackingAudio(false)`, or `setInstrumentContext()`, `backingTrack.stopAll()` fades ALL Tanpura + Tabla oscillators to zero in `30 ms` (`getActiveVoiceCount() === 0`).

### 2.4 Copy & Label Table Across All 3 Instruments (`updateInstrumentCopyUI`)

| DOM Target | Piano (`piano`) | Ukulele (`ukulele`) | Vocal (`vocal`) |
| :--- | :--- | :--- | :--- |
| `#brandInstrumentLabel` | `Piano` | `Ukulele` | `Vocal` |
| `#brandStageBadge` | `61-Key` | `G-C-E-A` | `Sa · C#3` (dynamic!) |
| `#homeConservatoryEyebrow` | `61-Key Personal Conservatory · C2–C7` | `High-G Ukulele Conservatory · G4–C4–E4–A4` | `Hindustani Classical Vocal Conservatory · Swara, Raga & Taal` |
| `#homeTrainerLabel` | `61-Key Acoustic Data Trainer` | `Ukulele Acoustic Data Trainer` | `Vocal Voice & Tonic Calibration` |
| `#learnEyebrow` | `Structured Piano Syllabus · 61 Keys (C2–C7)` | `Structured Ukulele Syllabus · High-G (G-C-E-A · Frets 0–12)` | `Structured Hindustani Vocal Syllabus · Levels 1–9 (Movable Sa)` |
| `#learnTitle` | `Learn Piano · Levels 1–9` | `Learn Ukulele · Levels 1–9` | `Learn Vocal · Levels 1–9` |
| `#songsEyebrow` | `Repertoire Library & Headphone Accompaniment` | `4-String Ukulele Arrangements & Headphone Accompaniment` | `Raga Bandish, Sargam Geet & Vocal Play-Alongs` |
| `#handLeftLabel` / `#handRightLabel` | `Left` / `Right` | `Chords` / `Melody` | `Tanpura` / `Tabla` |
| `#shortcutsHandsLabel` | `Hands` | `Tracks` | `Accomp` |
| `#tunerCents` (idle) | `Calibrated` | `G·C·E·A` | `Sa=C#3 · JI` (dynamic!) |

---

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

## 5. Exact `verify_piano_app.sh` Stage 1–6 Verification Updates

| Stage | Required Updates in `~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh` |
| :---: | :--- |
| **Stage 1** | 1. Add `"$APP_DIR/scripts/calibrate_vocal.py"` to `python3 -m py_compile`.<br>2. Verify `docs/VOCAL_ACOUSTIC_RESEARCH.md`, `docs/VOCAL_CURRICULUM.md`, and `docs/VOCAL_ARCHITECTURE_PLAN.md` exist and are non-trivial.<br>3. Bump DOM ID match minimum from `164` → `172` (`172/172` matched).<br>4. Add `"btnInstrumentVocal"` to `.app-header` required IDs, `"vocalSwaraBoard"` to `.keyboard-section` required IDs, and `"vocalControlWrap"`, `"btnVoiceMale"`, `"btnVoiceFemale"`, `"vocalSaSelect"`, `"btnVocalTuningToggle"`, `"vocalLegendPill"` to `#viewStudio > .studio-toolbar` required IDs.<br>5. Harsh-red & blocking-dialog scanner automatically scans all 10 new JS modules. |
| **Stage 2** | 1. Add all 10 new Vocal ES modules to `required` list and bump module count floor from `37` → **`47`**.<br>2. Extend `updateStudioCurriculumBar` smoke check to verify both Piano (`l9_4_p3`) and Vocal (`voc_l9_4_p3`) curriculum bars work cleanly with and without `vocalControlWrap` in `mockApp.dom`. |
| **Stage 3** | Add **Section 12 — Permanent Vocal (Hindustani Classical) Regression Suite**:<br>- **12a**: `swaras.js` Just Intonation (`3:2` Pa = `701.955¢`, `5:4` Ga = `386.314¢`, `4:3` Ma = `498.045¢`) & 12-TET accuracy, Male/Female presets & Bhatkhande labels.<br>- **12b**: `VocalArranger` across all `8` built-in/server songs (`verifyVocalSong` 0 overlaps, valid Male/Female range) + dynamic `Sa` transposition (`C#3` ↔ `A3`).<br>- **12c**: All 9 Vocal Curriculum Levels (`36` lessons, `108` parts, zero ID collisions with Piano/Ukulele, valid `VALID_BACKING_STYLES`, Flow & Wait playthroughs, `getNextVocalPart` chain = `108`) + `VOCAL_SONG_LIBRARY`.<br>- **12d**: `VocalPitchDetector` DSP suite (digital silence = `0` FP, Male `C#3` formant-heavy `h2 > h1` with `0` octave error & `< 4¢` accuracy, Female `A3` & Just `3:2` `E4`, `±30¢ @ 5.5 Hz` vibrato tracking, unvoiced breath/consonant rejection, Tanpura drone bleed rejection).<br>- **12e**: `GameEngine` 3-way hot-swap (`Piano → Ukulele → Vocal → Piano`), strict Vocal Headphone Split (`Play-Along OFF` mutes `VocalSynthesizer` while Tanpura+Tabla keep scheduling; toggling `Tanpura`/`Tabla` never disables vocal scoring; `pause()` drops `getActiveVoiceCount()` to `0`), continuous vocal sustain Flow & Wait evaluation, `VocalCanvasRenderer.render()` + `VocalSwaraBoard` smoke test.<br>- **12f**: 3-way `ProgressManager` isolation (`piano` vs `ukulele` vs `vocal`), `VOCAL_RANKS` (`6`), and `PracticeSessionRecorder` with `instrument: "vocal"`. |
| **Stage 4** | Add `/api/dataset/vocal/summary` and all 10 new Vocal ES modules to the concurrent `:8080` HTTP 200 fetch list. |
| **Stage 5** | 1. Automatic 1:1 `server.py` ↔ `LocalAppServer.kt` GET/POST `/api/*` parity verifies all 6 new `/api/dataset/vocal/*` routes.<br>2. Add `"/audio_dataset/vocal/samples/"` to required Range-capable media routes in `LocalAppServer.kt`.<br>3. Add `scripts/calibrate_vocal.py` ↔ `AcousticCalibrator.kt` (`calibrateVocal`, `voiceProfile`, `recommendedSaMidi`, `voicingThreshold`) constant/schema parity checks.<br>4. Add `addEventListener("pointerdown"` multi-touch parity check on `js/vocal/swara_board.js`.<br>5. Verify `MainActivity.kt` & `AndroidJsBridge.kt` wire `/api/dataset/vocal/zip` & `"vocal"`. |
| **Stage 6** | Keep `README.md`, `~/.gemini/config/skills/learn-music/` (`SKILL.md`, `references/*`, `scripts/verify_piano_app.sh`), and `agent-skills/learn-music/` byte-for-byte synchronized (`rsync` + zero diff). |

---

## 6. Phase 2 Parallel Implementation Plan (5 Disjoint Workers + Dedicated Verifier)

Because every cross-module export, JSON schema, DOM ID, and REST route is frozen in §§1–4 above, **all 5 implementation workers have strictly disjoint file ownership (0 overlapping files)** and can execute in parallel, followed by an independent `verifier` worker:

| Worker Name | Wave | Strictly Owned Files (ZERO Overlap) | Done Criteria |
| :--- | :---: | :--- | :--- |
| **`vocal-theory`** | **Wave 1** (Parallel) | **NEW**: `js/vocal/swaras.js`, `js/vocal/arranger.js`, `js/vocal/curriculum.js`, `js/vocal/songs.js` | All 4 modules import cleanly in `jsc -m`; `108` vocal parts (`36` lessons, `9` levels) + `VOCAL_SONG_LIBRARY` + `VocalArranger` on all 8 songs pass `verifyVocalSong` (0 overlaps, movable `Sa` transposition verified). |
| **`vocal-dsp-audio`** | **Wave 1** (Parallel) | **NEW**: `js/audio/vocal_profile.js`, `js/audio/vocal_detector.js`, `js/audio/vocal_synth.js`, `js/trainer/vocal_curriculum.js`, `scripts/calibrate_vocal.py`<br>**EDIT**: `js/audio/backing_track.js`, `js/audio/mic.js`, `js/audio/session_recorder.js` | `calibrate_vocal.py --synthetic-benchmark` passes Male/Female F0, octave, vibrato, consonant & Tanpura-bleed targets; `VocalPitchDetector`, `VocalSynthesizer`, and `BackingTrackEngine` Tanpura+Tabla pass `jsc` tests (headphone split + `30 ms` `stopAll`). |
| **`vocal-engine-ui`** | **Wave 1** (Parallel) | **NEW**: `js/vocal/renderer.js`, `js/vocal/swara_board.js`<br>**EDIT**: `js/engine/evaluator.js`, `js/engine/game.js`, `js/gamification/progress.js` | `VocalCanvasRenderer` & `VocalSwaraBoard` (`pointerdown` multi-touch) render cleanly in `jsc`; `GameEngine` 3-way swap + `vocalLayers` + continuous Flow/Wait sustain evaluation + 3-way `ProgressManager` isolation verified. |
| **`backend-android`** | **Wave 1** (Parallel) | **EDIT**: `server.py`, `scripts/analyze_session.py`, `android/app/build.gradle.kts`, `android/.../AppDataStore.kt`, `android/.../LocalAppServer.kt`, `android/.../AcousticCalibrator.kt`, `android/.../AndroidJsBridge.kt`, `android/.../MainActivity.kt`, `android/.../LocalAppServerTest.kt`, `android/.../AcousticCalibratorTest.kt` | All 6 `/api/dataset/vocal/*` routes + Range `/audio_dataset/vocal/samples/*` + `instrument=vocal` session recordings match 1:1 between Python and Kotlin; `AcousticCalibrator.calibrateVocal` matches `calibrate_vocal.py` schema; Kotlin unit tests pass (if JDK/SDK installed). |
| **`app-integrator`** | **Wave 1b / 2** (Can draft CSS/HTML immediately, finalize wiring once Wave 1 exports land) | **EDIT**: `index.html`, `style.css`, `js/app.js`, `js/trainer/storage.js`, `js/trainer/trainer.js` | All `172/172` DOM IDs matched; 3-way `Piano \| Ukulele \| Vocal` switcher, `#vocalControlWrap`, `#vocalSwaraBoard`, `Tanpura`/`Tabla` dock controls, Vocal Data Trainer, and responsive mobile/Android CSS wired cleanly with zero harsh red / zero `alert`/`confirm`. |
| **`verifier`** | **Wave 3** (Final Gate) | **EDIT**: `README.md`, `~/.gemini/config/skills/learn-music/{SKILL.md, references/*, scripts/verify_piano_app.sh}`<br>**SYNC**: `agent-skills/learn-music/` (`rsync`) | Updates `verify_piano_app.sh` Stages 1–6, runs full `verify_piano_app.sh` (all **6/6 stages PASS**), verifies `:8080` live server concurrent fetch + `calibrate_vocal.py --synthetic-benchmark` + Android Gradle tests (if SDK present), and sends targeted bug reports to file owners on any failure until 100% green. |

### Recommended Orchestration Order
1. Spawn **`vocal-theory`**, **`vocal-dsp-audio`**, **`vocal-engine-ui`**, **`backend-android`**, and **`app-integrator`** simultaneously — every cross-file boundary is pinned to the contracts in §§1–4 (with `docs/VOCAL_ACOUSTIC_RESEARCH.md` and `docs/VOCAL_CURRICULUM.md` attached to their briefs).
2. As soon as all 5 workers post `[done]`, run a fast cross-check (e.g., `jsc -m` import of `js/app.js`) and wake **`verifier`** to add Stage 1–6 Vocal regression & parity assertions, sync `README.md` + Global Skill + `agent-skills/learn-music/`, and run the complete `verify_piano_app.sh` suite end-to-end.
3. If `verifier` surfaces any contract mismatch or test failure, hand off peer-to-peer directly to the single file owner (never cross-edit another worker's files) and re-run `verify_piano_app.sh` until `6/6` stages pass cleanly.
