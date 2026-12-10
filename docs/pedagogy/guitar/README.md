> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / **Guitar Pedagogy**

# Acoustic Guitar Levels 1–9 Conservatory Curriculum, Conventions & Universal Arrangement Architecture

> **Scope & Purpose**: Complete engineering and pedagogical specification for the **6-string Steel-String Acoustic Guitar** (`E2–A2–D3–G3–B3–E4`, frets `0..12`, `MIDI 40..76`) conservatory curriculum (`36` lessons · `108` playable parts · `11,702` notes · `1,903` continuous strum bricks [`1,335` down / `568` up], `gtr_*` IDs), coordinate & chord-voicing / how-to guide library (`js/guitar/chords.js`), universal Piano-to-Guitar dual-lane song arranger (`js/guitar/arranger.js`), continuous strum-brick tab canvas (`js/guitar/renderer.js`), paused Chord How-To Popover (`#chordHelpPopover`), steel-string acoustic synthesizer (`js/audio/guitar_synth.js`), and evaluator/gamification integration.

---

## Section Map

- **[Conventions, Barre Schema & `GuitarArranger`](./conventions-and-arranger.md)** — 4 string-indexing rules, 5-finger palette, `GUITAR_CHORD_SHAPES` barre/muted-string schema, and universal 6-string arrangement.
- **[Levels 1–9 Syllabus Overview & Strumming Progression](./syllabus-overview.md)** — Conservatory schema, O(1) lookup API, and level-by-level strumming/arpeggio map.
- **[Detailed 36-Lesson / 108-Part Syllabus Blueprint](./syllabus-36-lessons.md)** — Full lesson-by-lesson progression across Levels 1–9 (`gtr_level_1..9`).
- **[Steel-String Synth, Gamification & Engine Integration](./synth-and-integration.md)** — `GuitarSynthesizer`, isolated Guitar progress/ranks, and `NoteEvaluator`/`GuitarTabRenderer`/`GuitarFretboard` integration.
- *See also*: [9-Level Real-Song Pedagogy Roadmap](../roadmap/README.md) · [Guitar Instrument Reference](../../instruments/guitar.md) · [Guitar Acoustic DSP](../../dsp/guitar/README.md)

---

[↑ Section Hub](../README.md) · [Conventions & Arranger →](./conventions-and-arranger.md)
