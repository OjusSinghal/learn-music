> [SKILL.md](../../SKILL.md) / [Instruments](./README.md) / **61-Key Piano**

# 61-Key Piano Invariants & Curriculum (`C2–C7`, MIDI `36..96`)

## 1. Pitch & Keyboard Span
- Key `#1` (`White #1`) = `C2 (36, 65.41 Hz)`; Key `#13` (`W#8`) = `C3 (48)`; Key `#22` (`W#13`) = `A3 (57, 220 Hz)`; Key `#25` (`W#15`) = **Middle `C4 (60, 261.63 Hz)`**; Key `#34` (`W#20`) = **Concert `A4 (69, 440 Hz)`**; Key `#61` (`W#36`) = `C7 (96, 2093 Hz)`.
- **Formula**: `key61 = midi - 35`.
- Octave folding into `[36, 96]` applies across all parsers (`js/parser/{midi,musicxml,sheet}.js`, `server.py`, Android `MidiFileParser.kt`) and `PianoKeyboard.clampTo61KeyRange()`.

## 2. Anatomical Fingering & Palette (`js/engine/fingering.js`)
- `FINGER_PALETTE`: `1` Thumb (`T`) `#48A870` Calm Sage, `2` Index `#F0C830`, `3` Middle `#6848F8`, `4` Ring `#4090F8`, `5` Pinky `#E86078`.
- **Anatomical Chord Invariant**: Same-hand simultaneous notes (`<= 55 ms`): `<= 5` notes, `0` duplicate fingers, RH strictly increasing (`1<2<3<4<5`), LH strictly decreasing (`5>4>3>2>1`).
- Low-Interval Limit (`LIL`): Close Piano chord voicings in `chord_theory.js` keep lowest triad note `>= C3`.

## 3. Curriculum & `#chordUnlockModal`
- **`js/curriculum/index.js`** (`PIANO_CURRICULUM`, `l1_1_p1..l3_4_p4`):
  - Active **Levels 1–3**: `12` lessons, `38` musical-form parts, **`1,902` 100%-white-key notes** (`F#` saved for L4), chord ladder `C → G → F → Am → G7 → Dm`, `0` Combined in L1, L3 (`13` parts, `642` notes: *Scarborough Fair* `+G7`, *Brahms' Lullaby* Solo, *Wayfaring Stranger* `+Dm`, *Canon in C* 4-part Combined), `<= 1` new chord/lesson, `0` repetitive identical parts.
  - **Levels 4–9**: `6` structured Coming Soon roadmap stubs (`LEVELS_4_TO_9_ROADMAP.piano`), preserving compatibility exports in `levels_1_to_4.js` and `levels_5_to_9.js` for `LocalAppServerTest.kt`.
- `#chordUnlockModal` renders a 2-octave ivory/obsidian mini-keyboard SVG (`_renderPianoChordSvg`) with mute-safe `PianoSynthesizer.playChord(midis, dur, { ignoreMute: true })` (`18 ms` arpeggio roll).

## 4. Related References
- [Piano DSP & 28-WAV Calibration](../dsp/piano-dsp.md)
- Repo Docs: `docs/instruments/piano.md`, `docs/pedagogy/piano/README.md`, `docs/pedagogy/roadmap/README.md`

---

[↑ Instruments Playbook](./README.md) · [Ukulele →](./ukulele.md)
