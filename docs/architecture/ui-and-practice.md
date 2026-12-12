> [Docs Hub](../README.md) / [Architecture](./README.md) / **UI, Palette & Practice Modes**

# Conservatory Aesthetic, Feedback Palette, Practice Modes & Controls

## 1. Calm Conservatory Aesthetic & Non-Punitive Invariants

All views and all 4 instruments share the **Studio Obsidian & Acoustic Ivory** design language:
- **ZERO** neon green, **ZERO** harsh red hexes (`#EF4444`, `#F87171`, `#B91C1C`), **ZERO** `"WRONG NOTE"` / `"MISSED"` harsh floating banners or particle bursts, **ZERO** ALL-CAPS timing popups, **ZERO** legacy brand strings anywhere in repo or skill, and **ZERO** `window.alert()` / `alert()` / `window.confirm()` / `confirm()` calls across all `79` scanned web files.

### Canonical 4-Tier Subtle Feedback Palette (All 4 Canvases & Bottom Docks)

| Grade | CSS Token & Dock Class | Hex (Highlight) | Timing / Vocal Rule |
| :--- | :--- | :--- | :--- |
| **Perfect** | `--feedback-perfect` / `.hit-perfect` | **`#5EB88A`** (`#76C99E`) muted sage-emerald | `|dt| <= 0.14 s` (or Vocal `>= 65%` Perfect-cents hold) |
| **Good** | `--feedback-good` / `.hit-good` | **`#9FD6B7`** (`#B7E3CA`) lighter mist-mint | `0.14 s < |dt| <= 0.28 s` (or Vocal `38%..65%` / Good-cents hold) |
| **Early / Late** | `--feedback-timing` / `.hit-early`, `.hit-late` | **`#D9B86C`** (`#E6CC8C`) subtle warm ochre | Outer Flow tier `0.28 s < |dt| <= 0.42 s` `offTimeWindowSec` (or Vocal `22%..38%` / shifted entry) |
| **Missed** | `--feedback-missed` / `.hit-missed` | **`#C97A7E`** (`#D8969A`) muted dusty-rose | Unplayed past `offTimeWindowSec` [+ strum stagger] (or Vocal `< 22%` hold) |

- **Enlarged Frosted-Obsidian Sentence-Case Feedback Pills (All 4 Renderers)**: `_formatFeedbackLabel()` formats `"Perfect"`, `"Good"`, `"Early"`, and `"Late"` strictly in sentence case at `700 15.5px` (`13.5px` compact `< 220px`) inside a frosted obsidian capsule (`rgba(11, 16, 26, 0.90)`, `28px`/`24px` height, tier-tinted `1.25px` border, `820 ms` duration, `0.96` hold plateau, `14px` lift clamped below HUD, anti-stacking, and `0` popups on `MISSED`/`WRONG`).

---

## 2. Finger, Open-String & Per-Chord Strum Brick Color Systems

### 2.1 Decoupled Open-String vs. Finger/Swara Hues
- **Shared Fingers `1–4`**:
  - Index `1` (Vocal Uttarang `D, N`): `#F0C830`
  - Middle `2` (Vocal Komal `r, g, d, n`): `#6848F8`
  - Ring `3` (Vocal Poorvang `R, G, m`): `#4090F8`
  - Pinky `4` (Vocal Tivra `M`): `#E86078`
- **Deliberate Open-String Decoupling**:
  - **Ukulele & Acoustic Guitar Open String (`0` / `O`)**: **Acoustic Pearl Ivory (`#DCE3EC`, light `#F1F5F9`, dark `#A9B5C6`, dark ink `#0F172A`, `13.7:1` contrast)** — deliberately decoupled from Piano Thumb (`T` / `1` = `#48A870` Calm Sage) and Vocal Achal (`Sa`/`Pa` = `#48A870`) so open-string pills and fretboard dots turn unmistakably from pearl ivory to sage-emerald `#5EB88A` when played accurately.
  - **Guitar Muted Strings (`×`)**: Muted slate `#64748B`.
- Click/tap **`#fingerLegendPill`** inside `#studioSettingsModal` anytime to open **`#fingerLegendPopover`** (raised above Settings at `z-index: 1050`) with an instrument-aware guide (`Enter`/`Space`/`Esc`/click-outside/Android `handleNativeBack()` dismissal).

### 2.2 Per-Chord Colored Continuous Strum Bricks (`CHORD_COLOR_PALETTE` in `js/curriculum/chord_theory.js`)
- `CHORD_COLOR_PALETTE` & `getChordColorStyle(chordSymbol)` provide **`27` curated conservatory chord hues** (WCAG AA `>= 4.79:1` vs `#FFFFFF`, min CIE ΔE `>= 28.1` [`>= 32.6` on L1–L2] from all 10 reserved finger & feedback colors; e.g., `C` Lagoon Teal, `Am` Velvet Mulberry, `F` Burnt Terracotta, `G7` Slate Sapphire, `G` Ochre Amber, `D` Cobalt Indigo, `Em` Deep Plum, plus enharmonic, slash-chord, transition `C → G7`, and 8-slot deterministic fallback support).
- **Strum Bricks vs. Plucked Arpeggios**:
  - `playStyle: "strum"` renders as **ONE continuous brick** spanning only active strummed strings (with Guitar muted-bass `×` badges on skipped strings), clamped cleanly before the next active event (`4–6 px` gap), tinted per chord with Down `∨`/`↓` satin top rim vs Up `∧`/`↑` luminous ivory bottom rim accents, and transitioning to the 4-tier feedback fills upon evaluation.
  - `playStyle: "arpeggio"` and `"melody"` ALWAYS render as **individual plucked tab pills** (`0` bricks, delicate dashed arpeggio guides) and score strictly per pluck.
  - Fretboard finger dots remain in canonical finger colors while active chord rail chips, fretboard chord badges, and `#chordHelpPopover` `.chord-help-color-dot` swatches share the chord's palette color.

### 2.3 Strict Chord-Label Gating on Individual-Note Parts
To prevent accidental chord-name leakage during single-note practice (while keeping `song.chords` 100% intact for `BackingTrackEngine` / `SampledBandEngine` harmony):
- **Ukulele & Guitar Canvas Rail (`_drawChordAndCountInRail`) & Fretboard Badges (`fretboard.js`, `game.js`)**: Render chord rail pills and colored fretboard chord badges **strictly** for active-lane strummed chords (`isNoteLaneEnabled(n) && _isStrumCandidateNote(n)` / `_isStrumChordNote`); Wait-mode top bar requires `>= 2` strummed chord notes. Solo melodies, plucked arpeggios, melody bars of Combined parts, and Melody-Only lane practice show **0** floating chord names and keep neutral `G·C·E·A` / `E·A·D·G·B·E` badges (paused `#chordHelpPopover` preview explicitly passes `playStyle: "strum"`).
- **Piano Canvas Measure Chords (`PianoStageRenderer._drawBeatAndChordLabels`)**: Uses cached `getActiveChordMeasures(song, measureDuration)` to show measure chord labels ONLY on measures where currently enabled hands contain same-hand simultaneous chord clusters (`>= 2` distinct pitches within `55 ms`), with the legacy hardcoded `["G","A","Bm","G"]` fallback removed. Solo lessons and single-note two-hand pieces show **0** chord labels.

---

## 3. Interactive Modals & Popovers

- **Pause-on-Open Studio Settings & Tools Modal (`#studioSettingsModal`)**: Triggered via `#btnOpenStudioSettings` in `.studio-toolbar` (frosted right-docked drawer on desktop, centered sheet on mobile, strictly outside `.app-header` and `.studio-toolbar`). Automatically pauses active playback on open (showing `#studioSettingsPausedPill` and `"Resume Playing"` CTA vs `"Done"` when already paused) and consolidates secondary tools out of live play: **Data Trainer (`#btnOpenTrainer`)**, **Interactive Fretboard Lab (`#btnOpenFretboardLab`)**, **Ukulele/Guitar Tuners**, **Import**, **Free Mode**, **Vocal `Sa`/Voice/Tuning (`#vocalControlWrap`)**, **Mic Sensitivity**, **Backing & Master Volume**, **Metronome**, **Audio Sync (`#btnOpenAudioSync`)**, **Session Feedback (`#btnOpenFeedback`)**, mirrored **Vocals Stem Toggle**, and **Finger Legend (`#fingerLegendPill`)**.
- **Standalone Interactive Fretboard Lab (`#viewStudio.is-fretboard-lab`)**: During Guitar and Ukulele song playback, `.keyboard-section` hides cleanly (reclaiming `+142 px` desktop / `+104 px` short-landscape for the scrolling tab canvas & large dead-center lyrics, with `GameEngine.setLiveKeyboardHighlightsEnabled(false)`). Opening the **Interactive Fretboard** from Home (`#btnHomeOpenFretboard`), Studio Settings (`#btnOpenFretboardLab`), or `#chordHelpPopover` (`#btnChordHelpExploreFretboard`) pauses playback and presents the full 4×12 Ukulele or 6×12 Guitar neck (`#fretboardLabHeader` + `#ukuleleFretboard`/`#guitarFretboard`) with Chord Explorer chips, mute-safe `Hear Strum`, and synth-only non-scoring audition.
- **Large Dead-Center Lyrics & Decoupled Speaker-Safe Pill**: `.stage-bottom-bar` renders `#studioLyricsBar` dead-center across 100% of the stage width (`clamp(19px, 2.0vw, 24px)` desktop / `clamp(16px, 4.2vw, 20px)` mobile / `16px` short-landscape) with symmetric `.has-speaker-pill` clearance and the compact `#studioSpeakerSafePill` anchored cleanly at the right edge (while Piano/Ukulele/Guitar renderers trim redundant internal `bottomLyricsPadding` from `34 px` → `12 px`).
- **"New Chord Unlocked" Modal (`#chordUnlockModal`)**: Auto-opens once per `(instrument, chordSymbol)` (`localStorage["music_learner_seen_chords_v1"]`) when starting a lesson that introduces a new chord, and re-opens anytime from Learn (`New Chord: <sym>`) or Studio (`#btnStudioChordGuide`). Renders a 2-octave ivory/obsidian Piano keyboard SVG (`_renderPianoChordSvg`) or Ukulele/Guitar vertical fretboard SVG, numbered finger steps, anchor tips, chord theory (`CHORD_THEORY_CATALOG`: `20` Piano, `22` Ukulele, `22` Guitar), and mute-safe `Hear Chord` audition (`pianoSynth.playChord(..., { ignoreMute: true })` / `game.auditionChordStrum`).
- **Paused Chord How-To Popover (`#chordHelpPopover`)**: Hovering or tapping any continuous strum brick while paused in Ukulele or Guitar mode opens `#chordHelpPopover` with a matching `.chord-help-color-dot` swatch, vertical SVG chord diagram, barre bar, muted/open markers, active-string sweep arrow, plain-English finger steps, mute-safe `Hear Strum` audition, and `#btnChordHelpExploreFretboard` link into the Interactive Fretboard Lab.
- **Non-Pausing Flow-Mode Slow-Down Prompt (`#tempoAssistToast`, `js/engine/tempo_assist_monitor.js`)**: Lives inside `#viewStudio > .main-stage` (strictly mutually exclusive with `#timingDriftToast`, lifted dynamically via `--stage-bottom-bar-h`). Monitors active Flow-mode musical events (passive-listening guarded via `hasUserAttempt`, chord/6-string strum deduplicated by `chordGroupId` or `<= 55 ms` into 1 event, `minEvaluatedEvents = 6` in a 10-event sliding window) and calmly prompts when `> 50%` are missed above the tempo floor (`max(0.25, 25 / baseBpm)`): **`Decrease by 25%`** (`#btnTempoAssistDecrease`, 25 s / 6-event grace), **`Keep this tempo`** (`#btnTempoAssistKeep`, 90 s / 10-event cooldown), or **`Don't show again for this song`** (`#btnTempoAssistSuppress`, persisted per song in `localStorage["music_learner_tempo_assist_suppressed_v1"]`).
- **Non-Pausing Earbud-Sync Corner Popup (`#timingDriftToast`)**: Lives inside `#viewStudio > .main-stage` (lifted dynamically via `--stage-bottom-bar-h` above `#studioLyricsBar` & `#studioSpeakerSafePill` with `12 px` desktop / `6 px` short-landscape clearance, `38 px` 1-row compact layout on `max-height: 520px` Android landscape, and `env(safe-area-inset-*)` support). Appears with a calm warm-ochre `#D9B86C` accent and signed `±ms` badge **without ever pausing playback** when `TimingDriftMonitor` detects consistent early or late Flow drift, offering a 1-click **"Sync Earbuds"** CTA (opens `#audioSyncModal` and pauses cleanly) and non-pausing **"Dismiss"** button.
- All modals, toasts, and popovers sit strictly outside `.app-header`/`.studio-toolbar`, clamp to the viewport, and dismiss cleanly on Close, backdrop click, `Esc`, `handleAppPause()`, or Android `handleNativeBack()`.

---

## 4. Practice Modes & Multi-Instrument Scoring (`js/engine/{evaluator,game}.js`)

- **Flow Mode** & **Wait Mode** across all 4 instruments:
  - **Piano**: `0.14 / 0.28 / 0.42 s` timing windows, `55 ms` Wait chord clusters, `L Left / R Right` frosted hand toggles, `activeHands` register guard.
  - **Ukulele**: `95 ms` Flow strum-stagger tolerance (`strumStaggerToleranceSec = 0.095`), skips Piano register split, simultaneous High-G unison sibling auto-credit, `#5a/#5b/#5c` boundary guards (`_isSustainedPreviousHit`, `_isTrailingDuplicateOfPreviousHit`, `isPostSongTail()`), 3-pair calibrated `(string, fret)` solo enforcement (`stringCalibrated && stringConfidence >= 0.78`), `L Chords / R Melody` toggles.
  - **Acoustic Guitar**: **`125 ms`** Flow strum-stagger tolerance (`guitarStrumStaggerToleranceSec = 0.125`), skips Piano register split, simultaneous unison sibling auto-credit, 5-pair calibrated `(string, fret)` solo enforcement (`45/50/55/59/64`), `L Chords / R Melody` toggles.
  - **Hindustani Vocal (`evaluateVocalFrame`)**: Continuous Flow hold-coverage (tiered `±30¢ / ±22¢ / ±15¢` + `+5¢` 12-TET cushion, `< 0.45 s` taan 2-frame dwell, meend/andolan/gamak tolerance, zero breath spam) and Wait steady pitch-lock (`180 ms` sustained / `85 ms` short, `waitLockProgress ∈ [0, 1]`), with `L Tanpura / R Tabla` decoupled from vocal scoring.
- **Parabolic Guide Orbs**: All 4 renderers compute `C0`-continuous uniform-gravity parabolas `y(u) = (1 - u)*y0 + u*y1 - 4*H*u*(1 - u)` along the playhead (`computeBallPosition`).

---

## 5. Studio Controls & Keyboard Shortcuts

- **`Piano | Ukulele | Guitar | Vocal`** *(top header)*: Hot-swaps instrument across Home, Learn, Songs, Studio, Microphone DSP, and Data Trainer.
- **`Space` / `←` `→` / `Escape`**: Play/Pause, Seek `±3 s`, Close Modals/Popovers.
- **`L` / `R`**: Toggle `Left`/`Right` Hands (Piano), `Chords`/`Melody` lanes (Ukulele & Guitar), or `Tanpura`/`Tabla` accompaniment stems (Vocal). On single-lane Piano, Ukulele, and Guitar parts (`NoteEvaluator.getSongAvailableHands`), absent/sole-lane controls, disabled-lane canvas banners, and `L`/`R` hotkeys are automatically gated so learners cannot mute the only active lane (2-lane parts remain toggleable while refusing both-OFF; Vocal `Tanpura`/`Tabla` always remain freely toggleable).
- **`Shift+T`** *(Ukulele or Guitar)*: Opens active **Ukulele Tuner** (`1–4` pegs) or **Acoustic Guitar Tuner** (`1–6` pegs, `P` play ref, `A` Auto, `C` Chromatic, `Esc` close).
- **`Settings` (`#btnOpenStudioSettings`)**: Pauses playback cleanly and opens `#studioSettingsModal` containing Vocal Controls (`#vocalControlWrap`: `M`/`F`, Tonic `Sa`, `JI`/`12-TET`), **Interactive Fretboard Lab (`#btnOpenFretboardLab`)**, **Data Trainer (`#btnOpenTrainer`)**, **Backing (`#btnBackingToggle`, default `65%`)**, **Audio Sync (`#btnOpenAudioSync`)**, **Feedback (`#btnOpenFeedback`)**, **Metronome**, **Import**, and **Finger Legend**.
- **`Play-Along ON/OFF` (`#btnPlayAlongToggle`)**: Stays visibly labeled `Play-Along` at the right edge of the single-row `.dock-main-row` (including compact mobile portrait spacing `<= 520px`) and mutes/plays only guide notes while **`Backing`** stays active in headphones.

---

[↑ Architecture Hub](./README.md) · [← Headphone Backing & Audio Sync](./audio-and-backing.md) · [HTTP API & Score Ingestion →](./api-and-ingestion.md)
