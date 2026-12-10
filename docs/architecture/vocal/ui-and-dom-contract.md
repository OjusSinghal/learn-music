> [Docs Hub](../../README.md) / [Architecture](../README.md) / [Vocal Architecture](./README.md)

# Vocal Architecture — UI & DOM ID Contract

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

---

[↑ Section Hub](./README.md) · [← Modules & File Ownership](./modules-and-integration.md) · [Data Schemas & API Parity →](./schemas-and-api.md)
