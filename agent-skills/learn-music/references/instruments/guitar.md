> [SKILL.md](../../SKILL.md) / [Instruments](./README.md) / **Steel-String Acoustic Guitar**

# Steel-String Acoustic Guitar Invariants (`E2–A2–D3–G3–B3–E4`, Frets `0..12`, MIDI `40..76`)

*(Drop-D / Alt Tunings `MIDI 38..79` DSP & Tuner extensible.)*

## 1. Four Strict String-Indexing Rules (`js/guitar/chords.js`)
1. **Tab String Indexing (`string: 0..5`)**: `0` = Top line **High `E4` (`64`, plain `.012`)**, `1` = **`B3` (`59`, plain `.016`)**, `2` = **`G3` (`55`, wound `.024w`)**, `3` = **`D3` (`50`, wound `.032w`)**, `4` = **`A2` (`45`, wound `.042w`)**, `5` = Bottom line **Low `E2` (`40`, wound `.053w`)**. Used by `GuitarTabRenderer`, `GuitarFretboard`, `GuitarArranger`, `GUITAR_CURRICULUM`, and `NoteEvaluator`.
2. **Chord Diagram Order (`[E2, A2, D3, G3, B3, E4]`)**: `-1` = muted `X`, `0` = open `O`, `1..12` = fretted. Always convert via `eadgbeToTabOrder()` / `tabOrderToEadgbe()`.
3. **Data Trainer Player's View (`renderMiniGuitarDiagram`, `GUITAR_PLAYER_VIEW_STRINGS`)**: Row `0` (top) = thickest wound **Low `E2` (`"▲ Chin / Bass side"`)** → Row `5` (bottom) = thinnest plain **High `E4` (`"▼ Floor / Treble side"`)**, showing muted `×`, open `O`, wound vs plain wires, finger-colored dots, barre span overlay, and clickable audition cells.
4. **3+3 Acoustic Headstock (`GuitarTunerModal`)**: Left lower→upper = `E2 (6), A2 (5), D3 (4)`; Right upper→lower = `G3 (3), B3 (2), E4 (1)`.

## 2. 305-Entry Chord Engine, Barre Metadata & `GuitarArranger`
- **`js/guitar/chords.js`**: **`305` entries / `221` canonical shapes / `80` barre shapes** across all 12 roots + 16 qualities + 24 acoustic slash chords + `7sus4` + enharmonic synonyms + algorithmic `voiceGuitarChord`. `GUITAR_FINGER_PALETTE` uses Acoustic Pearl Ivory (`#DCE3EC` / dark ink `#0F172A`) for `0` Open, canonical `1–4`, muted slate `-1` (`#64748B`), plus optional `barre: { fret, finger, fromString, toString, fromTabString, toTabString }`.
- **`js/guitar/arranger.js`**: Converts every Piano/server/imported song into 6-string Guitar JSON (`instrument: "guitar"`, concert pitch `[40..76]`, sweet spot `[52..72]`, 2nd-Order Viterbi DP `lane: "melody"` → `hand: "right"`, muted-bass-respecting 4/5/6-string `lane: "chords"` → `hand: "left"`), with `0` simultaneous same-string collisions and exact `pitch === openMidi + fret`.

## 3. Active Curriculum (`js/guitar/curriculum.js`)
- Active **Levels 1–3**: `12` lessons, `38` parts (`gtr_l1_1_p1..gtr_l3_4_p4`), **`4,710` notes**, reconciled Option A chord ladder `Em → D → G → C → A → E → Am`, frets `0–3` (L1–L2, `0` solo skips) / `0–4` (L3), **`812` strum bricks / `4,216` strum notes**, L3 (`13` parts, `2,293` notes, `441` bricks, Campfire Strum `D - D U - U D U`: *Tom Dooley* `+A`, *Scarborough Fair* Solo, *Red River Valley* `+E`, *Frère Jacques* `+Am` 4-part Combined), `0` Combined overlaps.
- **Levels 4–9**: `6` Coming Soon roadmap stubs (`LEVELS_4_TO_9_ROADMAP.guitar`).

## 4. Evaluator, 5-Pair String Disambiguation & Interactive 3+3 Tuner
- `NoteEvaluator`: skips Piano register split, honors **`125 ms`** Flow strum stagger (`guitarStrumStaggerToleranceSec = 0.125`, preserving Ukulele `0.095`), auto-credits simultaneous unison siblings, and enforces Frame-1 calibrated `stringProfiles` (`stringCalibrated && stringConfidence >= 0.78`) across all **5** canonical adjacent-string pairs (`45: E2·f5/A2·O`, `50: A2·f5/D3·O`, `55: D3·f5/G3·O`, `59: G3·f4/B3·O`, `64: B3·f5/E4·O`).
- **Interactive Steel-String Guitar Tuner (`js/guitar/{tuner_dsp,tuner}.js`)**: `localStorage["music_learner_guitar_tuner_settings_v1"]`, launchable from Home/Learn/Studio (`#btnOpenGuitarTuner` / `#tunerDisplay`) or `Shift+T`. Uses `mic.setTunerMode(true)` (**`48 Hz` HPF override for Guitar**, while Ukulele stays **`95 Hz`**!), `48–3200 Hz` bandpass, `8192`-pt Wiener–Khinchin NSDF/CMNDF + `{h1,h3,h5,h7}` odd-harmonic verifier (`55–1200 Hz` `A1..D6`), **6 presets** (*Standard EADGBE*, *Drop D*, *Half-Step Down Eb*, *DADGAD*, *Open G*, *Open D*) + Chromatic + `A4 (430–450 Hz)`, 3+3 dreadnought SVG headstock, and `550 ms` `±5¢` hold-to-lock.

## 5. Related References
- [Guitar 7-Stage DSP, Weak-$h_1$ Bass Gate & 36-Step Protocol](../dsp/guitar-dsp.md)
- Repo Docs: `docs/instruments/guitar.md`, `docs/pedagogy/guitar/README.md`, `docs/pedagogy/roadmap/README.md`

---

[↑ Instruments Playbook](./README.md) · [← Ukulele](./ukulele.md) · [Hindustani Vocal →](./vocal.md)
