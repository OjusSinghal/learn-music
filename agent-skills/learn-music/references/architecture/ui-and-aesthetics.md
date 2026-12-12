> [SKILL.md](../../SKILL.md) / [Architecture](./README.md) / **UI, Palette & Layout**

# Conservatory Aesthetic, Feedback Palette, Strum Bricks & DOM Layout Invariants

## 1. Strict Aesthetic Rules (`index.html`, `style.css`, `js/**`)
- Calm **Studio Obsidian & Acoustic Ivory** across all views and all 4 instruments.
- **ZERO** neon green.
- **ZERO** harsh red hexes (`#EF4444`, `#F87171`, `#B91C1C`) — statically enforced across all `79` web files by `verify_piano_app.sh` Stage 1.
- **ZERO** `window.alert()`, `alert()`, `window.confirm()`, or `confirm()` calls — use inline non-blocking UI / `showToast()`.
- **ZERO** `"WRONG NOTE"` / `"MISSED"` harsh floating banners or particle explosions.
- **ZERO** ALL-CAPS timing popups — all 4 renderers format `"Perfect"`, `"Good"`, `"Early"`, `"Late"` strictly via `_formatFeedbackLabel()` at `700 15.5px` (`13.5px` compact `< 220px`) inside frosted obsidian capsules `rgba(11, 16, 26, 0.90)` for `820 ms`, `0.96` hold plateau, `14 px` lift clamped below HUD, anti-stacking, and `0` popups on `MISSED`/`WRONG`.
- **ZERO** legacy brand substring anywhere in repository or global skill (filenames AND contents, Stage 1 check).

## 2. Canonical 4-Tier Subtle Feedback Palette (All 4 Renderers & Bottom Docks)

| Tier | Token / Dock Class | Base Hex | Highlight Hex | Rule |
| :--- | :--- | :---: | :---: | :--- |
| **Perfect** (`"perfect"`) | `--feedback-perfect` / `.hit-perfect` | **`#5EB88A`** | `#76C99E` | `|dt| <= 0.14 s` (or Vocal `>= 65%` Perfect-cents hold) |
| **Good** (`"good"`) | `--feedback-good` / `.hit-good` | **`#9FD6B7`** | `#B7E3CA` | `0.14 s < |dt| <= 0.28 s` (or Vocal `38%..65%` / Good-cents hold) |
| **Early / Late** (`"early" \| "late"`) | `--feedback-timing` / `.hit-early`, `.hit-late` | **`#D9B86C`** | `#E6CC8C` | `0.28 s < |dt| <= 0.42 s` `offTimeWindowSec` (or Vocal `22%..38%` / shifted entry) |
| **Missed** (`"missed"`) | `--feedback-missed` / `.hit-missed` | **`#C97A7E`** | `#D8969A` | Unplayed past `offTimeWindowSec` [+ stagger] (or Vocal `< 22%` hold) |

## 3. Finger Colors, Decoupled Open Strings & Per-Chord Strum Bricks
- **Fingers `1–4` (Shared Across All 4 Instruments)**: `1` Index / Vocal Uttarang `#F0C830`, `2` Middle / Vocal Komal `#6848F8`, `3` Ring / Vocal Poorvang `#4090F8`, `4` Pinky / Vocal Tivra `#E86078`.
- **Deliberate Open-String Decoupling**:
  - **Ukulele & Guitar Open String (`0` / `O`)**: **Acoustic Pearl Ivory (`#DCE3EC`, light `#F1F5F9`, dark `#A9B5C6`, dark ink `#0F172A`, `13.7:1` contrast)** — deliberately decoupled from Piano Thumb (`T` = `#48A870`) & Vocal Achal (`Sa`/`Pa` = `#48A870`) so sage-emerald `#5EB88A` hits pop cleanly.
  - **Guitar Muted String (`×`)**: Muted slate `#64748B`.
- **Per-Chord Colored Continuous Strum Bricks (`CHORD_COLOR_PALETTE` in `js/curriculum/chord_theory.js`)**:
  - `27` curated conservatory hues (WCAG AA `>= 4.79:1`, min CIE ΔE `>= 28.1` [`>= 32.6` L1–L2] from all 10 reserved finger/feedback colors) + enharmonic/slash/transition (`C → G7`) + 8-slot fallback support via `getChordColorStyle(chordSymbol)`.
  - `playStyle: "strum"` (`strumDirection === strumDir ∈ {"down","up"}`, shared `chordGroupId`/`chordSymbol`) renders as ONE continuous brick spanning only active strummed strings (with Guitar muted-bass `×` badges on skipped bass strings), clamped cleanly (`4–6 px` gap) before the next active event, with Down `∨`/`↓` satin top rim vs Up `∧`/`↑` luminous ivory bottom rim accents.
  - `playStyle: "arpeggio"` and `"melody"` ALWAYS render as individual plucked tab pills (`0` bricks) and score strictly per pluck.
  - Combined parts omit simultaneous melody pills on strum beats (`0` overlaps, intact chord voicings), while Arranged Repertoire Songs preserve independent L/R lanes with duplicate suppression & `GameEngine` guide dedup/fretboard handoff.
  - Hovering/tapping any strum brick while paused opens `#chordHelpPopover` (with `.chord-help-color-dot` chord swatch, vertical SVG diagram, mute-safe `Hear Strum` audition, and fretboard preview).
- **Strict Chord-Label Gating on Individual-Note Parts (`song.chords` untouched for `BackingTrackEngine`)**:
  - Ukulele & Guitar `_drawChordAndCountInRail` and `fretboard.js`/`game.js` chord badges render chord names **strictly** for active-lane strummed chords (`playStyle === "strum"` / `_isStrumChordNote`); Wait top bar requires `>= 2` strummed chord notes; `song.chords` fallback removed so Solo, Arpeggio, combined melody bars, and Melody-Only practice show **0** floating chord names and keep neutral `G·C·E·A` / `E·A·D·G·B·E` badges.
  - Piano `PianoStageRenderer._drawBeatAndChordLabels` uses `getActiveChordMeasures()` (same-hand simultaneous clusters `>= 2` pitches within `55 ms` on enabled hands) with the legacy `["G","A","Bm","G"]` fallback removed — **0** chord labels on Solo or single-note two-hand pieces.

## 4. Strict DOM & Layout Invariants (Enforced by `verify_piano_app.sh` Stage 1)
- **Global `.app-header` (`50px` desktop / `38px` 1-row short-landscape `max-height: 520px`)**: Holds **ONLY** the 11 global controls (`#btnBrandHome`, `#navBtnHome`, `#navBtnLearn`, `#navBtnSongs`, `#navBtnStudio`, `#instrumentSwitcher` [`#btnInstrumentPiano`, `#btnInstrumentUkulele`, `#btnInstrumentGuitar`, `#btnInstrumentVocal`], `#headerGamificationPill`). **NEVER** place Studio controls here.
- **Minimal Live `#viewStudio > .studio-toolbar`**: Holds mutually exclusive `#studioCurriculumBar` (with `#studioDemoPartSwitcher` [`.is-four-parts`] & `#btnStudioChordGuide`) vs `#studioSongSelectWrap`, `#studioStrumPatternPill`, `#studioVocalSaPill`, `#studioMidiBadge`, `#btnMicToggle`, `#tunerDisplay`, and `#btnOpenStudioSettings` (`#studioSettingsWarnDot`, `#studioSettingsSyncBadge`). On mobile portrait (`<= 900px`), `.studio-toolbar-left` scrolls horizontally while `.studio-toolbar-right` stays pinned on the right edge so `#btnOpenStudioSettings` remains always tappable inside the viewport. Secondary tools — especially **`#btnOpenTrainer` (Data Trainer)** — MUST NOT sit in `.studio-toolbar` or `.app-header`.
- **Pause-on-Open `#studioSettingsModal`** *(strictly outside `.app-header` & `.studio-toolbar`)*: Auto-pauses playback on open (showing `#studioSettingsPausedPill` and `"Resume Playing"` vs `"Done"`) and hosts `#btnOpenTrainer`, `#btnOpenAudioSync`, `#btnOpenFeedback`, `#btnOpenFretboardLab`, `#btnOpenUkuleleTuner`, `#btnOpenGuitarTuner`, `#btnOpenImport`, `#btnStudioFreeMode`, `#vocalControlWrap`, `#micSensSlider`, `#btnBackingToggle`, `#backingVolumeSlider`, `#btnMetronome`, `#volumeSlider`, `#settingsVocalStemRow` / `#btnSettingsVocalToggle`, and `#studioRightHints` (`#fingerLegendPill` ↔ `#vocalLegendPill`).
- **`#viewStudio .main-stage`**: Hosts `#stageCanvas`, the mutually exclusive non-pausing `#timingDriftToast` and Flow-mode `-25%` `#tempoAssistToast` (`#btnTempoAssistDecrease`, `#btnTempoAssistKeep`, `#btnTempoAssistSuppress`; both lifted dynamically via `--stage-bottom-bar-h`, compact 1-row short-landscape layout, dismissed via `Escape`/`handleNativeBack()`/`handleAppPause()`), and non-overlapping `.stage-bottom-bar` with large dead-center `#studioLyricsBar` (`clamp(19px, 2.0vw, 24px)` desktop / `clamp(16px, 4.2vw, 20px)` mobile / `16px` short-landscape, symmetric `.has-speaker-pill` clearance) decoupled from right-edge `#studioSpeakerSafePill` + `#btnStudioVocalToggle`.
- **`#viewStudio footer.control-dock`**: Strict 2-row `.dock-scrubber-row` (`#timeCurrent`, `#timelineSlider`, `#timeTotal`) + airy single-row `.dock-main-row` (`#btnPlayPause`, `#btnRestart`, `#btnModeFlow`, `#btnModeWait`, `#handSwitchGroup` [`#btnHandLeft`, `#btnHandRight`], `#btnTempoDown`, `#tempoReadout`, `#btnTempoUp`, `#tempoSlider`, `#btnPlayAlongToggle` labeled **`Play-Along`**), with single-lane Piano/Ukulele/Guitar toggle gating (Vocal `Tanpura/Tabla` always freely toggleable) and non-shrinking portrait dock sections (`flex-shrink: 0` `<= 900px`, hiding `#tempoSlider` `<= 520px` while keeping `−5`/BPM/`+5` and `Play-Along` collision-free).
- **`#viewStudio .keyboard-section` (`142px` / `104px` short-landscape for Piano & Vocal; hidden during Guitar/Ukulele song play)**: Hosts sibling `#pianoKeyboard`, `#ukuleleFretboard`, `#guitarFretboard`, `#vocalSwaraBoard`, and `#fretboardLabHeader` (`#fretboardLabChordChips`, `#btnFretboardLabStrum`, `#btnCloseFretboardLab`). Opens on demand as the standalone **Interactive Fretboard** Studio Lab (`#viewStudio.is-fretboard-lab`, synth-only non-scoring audition, `setLiveKeyboardHighlightsEnabled(false)`).
- **Modals & Popovers Outside Header/Toolbar**: `#studioSettingsModal`, `#chordUnlockModal`, `#chordHelpPopover`, `#fingerLegendPopover` (`z-index: 1050`), `#audioSyncModal`, `#sessionFeedbackModal` MUST sit strictly outside `.app-header` and `.studio-toolbar`, with `#resultsFeedbackCard` inside `#completionModal`, retired `#learnDemosSection`/`#learnDemosGrid` absent, viewport clamping, `PointerEvent`/keyboard accessibility, and Android `handleNativeBack()` dismissal.
- **Parabolic Jumping Orbs**: All 4 renderers compute `C0`-continuous uniform-gravity parabolas `y(u) = (1 - u)*y0 + u*y1 - 4*H*u*(1 - u)` along the playhead.

---

[↑ Architecture Playbook](./README.md) · [← Audio, Stems & Sync](./audio-and-sync.md) · [REST API & Storage →](./api-and-storage.md)
