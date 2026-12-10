> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [9-Level Roadmap](./README.md)

# Spiral Repertoire & "New Chord Unlocked" Theory Architecture

## 4. Spiral Repertoire Architecture & Musical Escalation

Only **4 iconic masterpieces** recur per instrument (~85%+ fresh songs across 36 lessons):

1. **Spiral #1 (Universal 3-Tier) — Beethoven's *Ode to Joy* (`L2.2` → `L5.4` → `L8.4`)**:
   - **Level 2 (`Solo`)**: Pure single-position melody (`frets 0–3` with `0` string skips on Ukulele/Guitar; `C4–G4` RH on Piano) split into First Half (`0.85×`) → Second Half (`0.90×`) → Full Song (`1.00×`).
   - **Level 5 (`Combined`)**: Ukulele PIMA fingerstyle harmony / Guitar alternating-thumb Travis bass + melody / Piano two-hand harmonized ballad with inverted broken chords and connected sustain pedal.
   - **Level 8 (`Combined`)**: Full concert arrangement — Ukulele campanella & upper-neck chord-melody (`0–10`) / Guitar 3-octave classical fingerstyle with slash bass (`G → D/F# → Em`) / Piano Romantic octave-fifth LH arpeggios, two-voice RH chord-melody, and dramatic key modulation (`C → D`).
2. **Spiral #2 (Universal 3-Tier) — *Amazing Grace* (`L2.3/L3.2/L4.1` → `L5.2` → `L9.4`)**:
   - **Early (`Chords`)**: Serene `68 BPM` `3/4` waltz (`G, C, D`) → **Level 5 (`Solo`)**: Singing legato melody with slides, arpeggios, or sustain pedal → **Level 9 (`Combined`)**: Grand concert gospel-jazz chord-melody finale (`Fm` / `Gmaj7` / `G#dim7`).
3. **Spiral #3 (Instrument Signature 2-Tier)**: Ukulele ***Aloha ʻOe*** (`L2.3 Chords` → `L8.3 Hawaiian 3rd/6th Double-Stops`) · Guitar ***Greensleeves*** (`L4.4 Solo` → `L8.1 Concert Fingerstyle`) · Piano ***Für Elise*** (`L4.4 Easy Theme` → `L7.4 Complete Bagatelle`).
4. **Spiral #4 (Baroque / Folk 2-Tier)**: Ukulele ***Canon in C*** (`L4.3 Chords` → `L7.4 Jazz-Baroque`) · Guitar ***House of the Rising Sun*** (`L4.3 6/8 Arpeggio` → `L7.4 Blues-Fingerstyle Fills`) · Piano ***Minuet in G*** (`L4.2 RH Melody` → `L6.4 Two-Voice Counterpoint`).

---

## 5. "New Chord Unlocked" Modal & Interactive Theory Architecture

Every lesson with `lesson.newChordUnlocked !== null` triggers `#chordUnlockModal` automatically on first open (tracked per `(instrument, chordSymbol)` in `localStorage["music_learner_seen_chords_v1"]`, and reopenable anytime from Learn cards or Studio):

* **Visual Fretboard / Keyboard SVG**: Reuses canonical 5-finger colors (`O` Pearl Ivory `#DCE3EC` / Piano `T` Sage `#48A870`, `1` Gold `#F0C830`, `2` Indigo `#6848F8`, `3` Cerulean `#4090F8`, `4` Rose `#E86078`), showing open `O`, muted `×`, barre arcs, and a 2-octave mini-keyboard SVG for Piano with tap-to-audition keys.
* **Mute-Safe `Hear Chord` Audition**: Always audible via `auditionChordStrum()` (Ukulele/Guitar) or `PianoSynthesizer.playChord(..., { ignoreMute: true })` (Piano), even when the Play-Along guide is muted.
* **Actionable Coaching + Bite-Sized Music Theory**: Powered directly by `getChordUnlockInfo(instrument, symbol)` in `js/curriculum/chord_theory.js` — combining numbered plain-English finger steps, anchor/pivot transition tips, interval formula (`+3` vs `+4` semitones, `+7` perfect 5th, `+10` flat 7th, `+11` major 7th), note pills, and a punchy 2–3 sentence explanation of *why the chord has its name*.

---

[↑ Roadmap Hub](./README.md) · [← Levels 1–9 Matrices](./l1-l9-matrices.md)
