> [Docs Hub](../README.md) / [Instruments](./README.md) / **High-G Ukulele**

# Standard High-G Ukulele (`G4–C4–E4–A4`, Frets `0..12`, MIDI `60..81`)

## 1. String Indexing & Finger Palette Conventions (`js/ukulele/chords.js`)
- **Tab String Indexing (`string: 0..3`)**: `0` = Top line **A4 (`69`)**, `1` = **E4 (`64`)**, `2` = **C4 (`60`)**, `3` = Bottom line **G4 (`67`)**.
- **Chord Diagram Order**: `[gFret, cFret, eFret, aFret]` — ALWAYS convert via `gceaToTabOrder()` / `tabOrderToGcea()` to prevent inversion bugs.
- **Data Trainer Player's View Exception (`renderMiniUkuleleDiagram`)**: Renders `UKULELE_PLAYER_VIEW_STRINGS` (`G` top row = chin side, `A` bottom row = floor side) to match physical holding orientation; Studio tab canvas and `UkuleleFretboard` remain in standard tab order (`A` on top).
- **Decoupled Open-String Palette (`UKULELE_FINGER_PALETTE`)**: Fingers `1–4` match Piano & Guitar (`#F0C830`, `#6848F8`, `#4090F8`, `#E86078`), while **`0` (Open `"0"`/`"O"`) uses Acoustic Pearl Ivory (`#DCE3EC`, dark ink `#0F172A`)** so accurate sage-emerald `#5EB88A` feedback hits are unmistakable.

## 2. 4-String Tab Canvas, 4×12 Fretboard, 2+2 Tuner & `UkuleleArranger`
- **60 FPS Retina 4-String Tab Renderer (`js/ukulele/renderer.js`)**: Horizontal scrolling deck (`0=A4` top → `3=G4` bottom, `playheadRatio = 0.26`, `180 px/s`), nut tuning badges + indicator dots, chord-color-tinted measure-exact chord rail **strictly gated to active-lane strummed chords** (`playStyle === "strum"`; zero floating chord pills on solo, arpeggio, or melody-only parts while `BackingTrackEngine` harmony stays intact), **per-chord distinctly color-coded continuous strum bricks** (`playStyle: "strum"`, colored via `getChordColorStyle` from `CHORD_COLOR_PALETTE` — e.g. `C` Lagoon Teal, `Am` Velvet Mulberry, `F` Burnt Terracotta, `G7` Slate Sapphire — with Down `∨`/`↓` satin top rim vs Up `∧`/`↑` luminous ivory bottom rim accents, 4-tier evaluated hit/miss fills, and paused `hitTestStrumBrick()` hover/pin highlight opening `#chordHelpPopover`), **individual plucked tab pills** for `playStyle: "arpeggio"` & `"melody"`, enlarged sentence-case feedback pills, parabolic guide orb, Wait halos, muted-lane blur, and live mini tuner.
- **Standalone Interactive 4×12 Fretboard Lab (`js/ukulele/fretboard.js`)**: `#ukuleleFretboard` sits mounted inside `.keyboard-section` alongside `#fretboardLabHeader` (`52` multi-touch `PointerEvent` cells, 12-TET spacing, pearl inlays `3,5,7,10,12`, chord-color-tinted active `.uku-chord-badge.has-chord` gated to strummed chord notes `_isStrumChordNote`, canonical finger-colored unison-chord target dots, and open-string nut dots suppressed when `detectedFret > 0`). Hidden during Ukulele song play (reclaiming `+142 px` desktop / `+104 px` short-landscape for the scrolling tab canvas & large centered lyrics) and opened on demand as the spacious **Interactive Fretboard** Studio Lab (`#viewStudio.is-fretboard-lab`, accessible from Home, Studio Settings, or `#chordHelpPopover`) with Chord Explorer chips, mute-safe `Hear Strum`, and synth-only non-scoring audition.
- **Interactive Precision Ukulele Tuner (`js/ukulele/tuner_dsp.js`, `js/ukulele/tuner.js`)**: Launchable from Home (`#btnHomeOpenTuner`), Learn (`#btnLearnOpenTuner`), Studio (`#btnOpenUkuleleTuner` / `#tunerDisplay`), or `Shift+T`. Uses `mic.setTunerMode(true)` (**`95 Hz` HPF override — never break for Ukulele!**), `90–2600 Hz` bandpass, `8192`-pt Wiener–Khinchin NSDF+CMNDF + Blackman-Harris odd-harmonic prominence verifier (`98–1150 Hz`), **5 presets** (*High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + Chromatic + `A4 (430–450 Hz)`, 2+2 SVG headstock with self-hearing-suppressed reference pegs, and `550 ms` hold-to-lock (`100.0%` on `224/224` real open-string frames, `< 0.3¢` error).
- **Universal `UkuleleArranger` & 229-Shape Chord Engine (`js/ukulele/{chords,arranger}.js`)**: Converts every built-in, server-saved, and imported song into dual-track Ukulele JSON (`lane: "melody"` via 2nd-Order Viterbi DP + beat-anchored Down & Up `lane: "chords"` strum bricks [`565` bricks across `8` songs] or `chordPlayStyle: "arpeggio"`) with `0` same-string collisions (`|dt| <= 55 ms`), `pitch === openMidi + fret`, and `getUkuleleChordGuide()` / `describeUkuleleChordHowTo()`.

## 3. Related Deep-Dives
- [Ukulele Curriculum, Strumming Map & Arranger](../pedagogy/ukulele/README.md)
- [9-Level Real-Song Pedagogy Roadmap](../pedagogy/roadmap/README.md)
- [Ukulele Acoustic Physics, 7-Stage DSP & 31-Step Calibration](../dsp/ukulele/README.md)

---

[↑ Instruments Hub](./README.md) · [← Piano](./piano.md) · [Acoustic Guitar →](./guitar.md)
