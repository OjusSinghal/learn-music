> [Docs Hub](../../README.md) / [Architecture](../README.md) / **Vocal Architecture**

# Hindustani Classical Vocal — Full-Stack Architecture & Browser ↔ Android Parity Blueprint

> **Document Owner**: `arch-researcher`  
> **Target Repository**: `/Users/ojus/official/piano-app` (`Learn Music` — Browser ES Modules + Python 3 stdlib Server + Native Kotlin Android WebView App)  
> **Scope**: Adding **Vocal (Hindustani Classical)** as a first-class 3rd instrument alongside **61-Key Piano** and **4-String High-G Ukulele**, with **100% preservation of all existing Piano/Ukulele invariants** and **1:1 Bidirectional Browser ↔ Android Parity**.  
> **Companion Phase 1 Specs**:
> - DSP algorithm, pitch thresholds, & calibration math → [`docs/dsp/vocal/README.md`](../../dsp/vocal/README.md)
> - Hindustani pedagogy, Levels 1–9 syllabus, Raga/Taal/Bandish repertoire → [`docs/pedagogy/vocal/README.md`](../../pedagogy/vocal/README.md)

---

## Section Map

- **[Modules & File Ownership](./modules-and-integration.md)** — 11 new files, 13 existing web integration points, and 8 Android native integration points.
- **[UI & DOM ID Contract](./ui-and-dom-contract.md)** — Visual placement map, DOM ID inventory, collision-free toolbar/dock guarantees, and cross-instrument copy table.
- **[Data Schemas, Storage & REST API Parity](./schemas-and-api.md)** — Frozen Vocal Song JSON, `VocalPitchDetector` output, `CALIBRATED_VOCAL_PROFILE`, storage layout, and 1:1 HTTP endpoints.
- **[Verification & Implementation Plan](./verification-and-plan.md)** — `verify_piano_app.sh` Stage 1–6 updates and Phase 2 parallel orchestration plan.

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

---

[↑ Section Hub](../README.md) · [Modules & File Ownership →](./modules-and-integration.md)
