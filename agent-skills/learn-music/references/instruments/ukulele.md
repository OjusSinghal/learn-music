> [SKILL.md](../../SKILL.md) / [Instruments](./README.md) / **High-G Ukulele**

# Standard High-G Ukulele Invariants (`G4–C4–E4–A4`, Frets `0..12`, MIDI `60..81`)

*(Low-G `G3=55` DSP & Tuner extensible.)*

## 1. String Indexing & Player's View Exception (`js/ukulele/chords.js`)
- **Tab String Indexing (`string: 0..3`)**: `0` = Top line **A4 (`69`)**, `1` = **E4 (`64`)**, `2` = **C4 (`60`)**, `3` = Bottom line **G4 (`67`)**.
- **Chord Diagram Order**: `[gFret, cFret, eFret, aFret]` — ALWAYS convert via `gceaToTabOrder()` / `tabOrderToGcea()` so there are zero inversion bugs.
- **Data Trainer Mini Diagram Exception (`renderMiniUkuleleDiagram`)**: Renders **PLAYER'S VIEW** via `UKULELE_PLAYER_VIEW_STRINGS` (`G` top row = chin side, `A` bottom row = floor side); Studio tab canvas (`UkuleleTabRenderer`) & `UkuleleFretboard` keep standard tab order (`A` on top).

## 2. Palette, Strum Bricks & `UkuleleArranger`
- **`UKULELE_FINGER_PALETTE`**: Fingers `1–4` match Piano & Guitar (`1` `#F0C830`, `2` `#6848F8`, `3` `#4090F8`, `4` `#E86078`), while **`0` (Open `"0"`/`"O"`) uses Acoustic Pearl Ivory (`#DCE3EC`, light `#F1F5F9`, dark `#A9B5C6`, dark ink `#0F172A`)** — deliberately decoupled from Piano Thumb `#48A870`.
- **Dual-Lane Arrangement (`js/ukulele/arranger.js`)**: Converts every built-in, server-saved, and imported song into dual-track Ukulele JSON (`instrument: "ukulele"`, `lane: "melody"` → `hand: "right"`, `lane: "chords"` → `hand: "left"`), `229` chord shapes, **`0` same-string simultaneous collisions (`|dt| <= 55 ms`)**, and exact `pitch === openMidi + fret`.
- **Continuous Per-Chord Strum Bricks**: `playStyle: "strum"` renders as one chord-colored brick (`CHORD_COLOR_PALETTE`), whereas `"arpeggio"` and `"melody"` render strictly as individual tab pills (`0` bricks).

## 3. Active Curriculum (`js/ukulele/curriculum.js`)
- Active **Levels 1–3**: `12` lessons, **`37` parts** (`uku_l1_1_p1..uku_l3_4_p4`), **`3,677` notes**, chord ladder `C → Am → F → G7 → G → D → Em`, **100% open-strings-only L1.1 *Rain, Rain, Go Away*** (`openStringsOnly: true`), **2-part non-repetitive L1.2 *Row, Row, Row Your Boat***, frets `0–3` (L1–L2) / `0–5` (L3), `0` skips on fretted solos, *Ode to Joy* `E-3` pinned `14x`, **`798` strum bricks / `3,192` strum notes**, L3 (`13` parts, `1,743` notes, `398` bricks, Island Strum `D - D U - U D U`: *La Bamba* `+G`, *Amazing Grace* `+D`, *Frère Jacques* Solo, *Sloop John B* `+Em` 4-part Combined), `0` Combined overlaps.
- **Levels 4–9**: `6` Coming Soon roadmap stubs (`LEVELS_4_TO_9_ROADMAP.ukulele`).

## 4. Evaluator, String Disambiguation & Interactive 2+2 Tuner
- `NoteEvaluator`: skips Piano register split, honors **`95 ms`** Flow strum stagger, auto-credits simultaneous (`<= 55 ms` or same `chordGroupId`) High-G unison sibling strings (`F [2,0,1,0]`, `Am`, `G`, `D`), enforces `#5a/#5b/#5c` boundary guards (`isPostSongTail()`), and enforces calibrated `stringProfiles` (`E·f3`/`G·O` [67], `G·f2`/`A·O` [69], `C·f4`/`E·O` [64]) when `stringCalibrated && stringConfidence >= 0.78`.
- **Interactive Ukulele Tuner (`js/ukulele/{tuner_dsp,tuner}.js`)**: `localStorage["music_learner_ukulele_tuner_settings_v1"]`, `mic.setTunerMode(true)` (**`95 Hz` HPF override — NEVER break for Ukulele!**), `8192`-pt Wiener–Khinchin NSDF/CMNDF + odd-harmonic verifier (`98–1150 Hz`), 5 tuning presets + Chromatic + `A4 (430–450 Hz)`, 2+2 SVG headstock, `550 ms` hold-to-lock.

## 5. Related References
- [Ukulele 7-Stage DSP, Session Fixes & 31-Step Calibration](../dsp/ukulele-dsp.md)
- Repo Docs: `docs/instruments/ukulele.md`, `docs/pedagogy/ukulele/README.md`, `docs/pedagogy/roadmap/README.md`

---

[↑ Instruments Playbook](./README.md) · [← Piano](./piano.md) · [Acoustic Guitar →](./guitar.md)
