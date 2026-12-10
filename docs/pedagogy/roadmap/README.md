> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / **9-Level Roadmap**

# Music Learner — Levels 1–9 Pedagogy, Chord Theory & Repertoire Roadmap

> **Scope & Purpose**: Permanent conservatory reference synthesizing authoritative music pedagogy, biomechanical chord progressions, quantitative beginner ceilings, `~40% Solo / ~40% Chords / ~20% Combined` song-type distribution, musical-form phrase chunking, and the 4-icon Spiral Repertoire across **Levels 1–9** for **High-G Ukulele (`G4–C4–E4–A4`)**, **Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`)**, and **61-Key Piano (`C2–C7`, MIDI `36–96`)**.
>
> **Runtime Source of Truth**: [`js/curriculum/chord_theory.js`](../../../js/curriculum/chord_theory.js) (`CHORD_THEORY_CATALOG`, `getChordUnlockInfo`, `getPianoChordGuide`, `LEVELS_3_TO_9_ROADMAP`) and [`js/curriculum/real_songs_l1_l2.js`](../../../js/curriculum/real_songs_l1_l2.js) (Levels 1–2 playable real songs).

## Section Map

- **[Levels 1–9 Curriculum Matrices (Ukulele, Guitar & Piano)](./l1-l9-matrices.md)** — Complete 36-lesson chord sequences and level tables across all three instruments.
- **[Spiral Repertoire & "New Chord Unlocked" Theory Architecture](./spiral-and-chord-theory.md)** — 4-icon Spiral Repertoire escalation and `#chordUnlockModal` interactive coaching spec.

---

## 1. Authoritative Pedagogical Foundations & Core Design Invariants

Our Levels 1–9 learning journey synthesizes gold-standard conservatory and contemporary instrumental curricula — **ABRSM** (Initial–Grade 8), **RCM** (Prep A–Level 8), **Faber Adult Piano Adventures**, **Alfred's Basic** (Ukulele & Adult Piano Books 1–3), **Bastien Piano Basics**, **Hal Leonard** (Ukulele & Guitar Method Books 1–3), **James Hill & J. Chalmers Doane** (*Ukulele in the Classroom* & *The Ukulele Way*), **JustinGuitar** (Grades 1–5), **Fender Play**, **Mel Bay & Berklee Modern Method for Guitar / Berklee Pop Piano**, and **Rockschool & Trinity College London Acoustic Guitar** — combined with motor-learning science (**Sweller's Cognitive Load Theory**, **Schmidt's Motor Schema Theory**, and **Jerome Bruner's Spiral Curriculum**).

### Six Non-Negotiable Curriculum Invariants

1. **Genuinely First-Time Approachable Level 1**: Level 1 assumes zero prior contact with the instrument. Tempos stay relaxed (`58–78 BPM`, scaffolded to `~60 BPM` in Part 1), note values are strictly **whole, half, and quarter notes** (zero 8th-note runs, zero dotted-quarter + eighth syncopation, zero 16th notes), frets remain strictly `0–3` (Piano 100% white keys), and **Level 1 contains ZERO Combined lessons**.
2. **Strict `≤ 1` New Chord Per Lesson**: No lesson ever unlocks more than one new chord. Every **Solo** lesson introduces **0** new chords, and dedicated Consolidation / Capstone / Spiral lessons introduce **0** new chords so prior grips consolidate into automatic procedural memory.
3. **Biomechanical Anchor & Pivot Chains**: New fretted chords build systematically from mastered grips via explicit **anchor fingers** (stationary guide rail on same string/fret) and **pivot fingers** (rotational hinge), while steel-string acoustic guitar scaffolds string-muting discipline (`6-string` → `4-string` → `5-string`) and defers full barre chords (`F`, `Bm`) until **Level 6**.
4. **Authentic `~40% Solo / ~40% Chords / ~20% Combined` Song-Type Split**: Across all 36 lessons per instrument (Levels 1–9, 4 lessons/level), every instrument follows the exact distribution:
   - **Levels 1–2 (8 Playable Lessons)**: `3 Solo (37.5%) · 4 Chords (50.0%) · 1 Combined (12.5%)` — slot pattern `L1: [So, Ch, So, Ch]`, `L2: [Ch, So, Ch, Co]`.
   - **Full Levels 1–9 (36 Lessons)**: **`14 Solo (38.9%) · 15 Chords (41.7%) · 7 Combined (19.4%)`**.
   - **Combined Authenticity**: Combined lessons ONLY occur where melody and harmony genuinely belong together (Piano RH melody + LH whole-note/broken accompaniment; Ukulele/Guitar alternating chord-strum verses + clean single-note melodic hooks, fingerstyle bass + melody, or true chord-melody — never deleting beat-1 melody notes to cram isolated strums).
5. **Musical-Form Phrase Chunking (2–4 Non-Repetitive Parts Per Lesson)**: Every lesson stays locked to its song's authentic role and segments the piece along natural musical boundaries — **Part 1: First Half / Slow Foundation** (`0.80–0.90×` tempo) → **Part 2: Second Half / Contrasting Section or Pattern Upgrade** (`0.85–0.95×` tempo) → **Part 3: Full Song Together** (`0.95–1.00×` tempo), streamlining 1-chord beginner songs to **2 non-repetitive parts** (`Slow Whole-Note` → `Full Song Half-Note`) when Verse 2 repeats Verse 1, plus **4-Part Extended Form** on `L2.4` Combined Capstones — guaranteeing every part introduces genuinely new strings, notes, chords, lyrics, or strumming rhythm while slicing a single full-song `.m4a` studio stem via `[audioOffsetSec, clipEndSec]` (`0` extra audio bloat).
6. **Curated 4-Icon Spiral Repertoire**: Only 4 universally beloved works recur per instrument (~85%+ completely fresh repertoire), anchored on all three instruments by **Beethoven's *Ode to Joy* (Levels 2 · 5 · 8)** and ***Amazing Grace* (Levels 2/3 · 5 · 9)** so learners experience unmistakable, audible mastery growth.

---

## 2. Quantitative Difficulty Guardrails Across Levels 1–9

| Level | Mastery Tier & Exam Equivalent | Allowable Rhythms & Subdivisions | Max Notes / Bar | Chord Change Rate | Ukulele BPM · Frets | Guitar BPM · Frets | Piano BPM · Register |
| :---: | :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| **1** | **First Touch Foundations** *(Pre-Grade / Primer)* | Whole, Half, Quarter notes + rests (**NO 8ths, NO dotted-Q+8th**) | `2–4` | `1` per `2–4` bars (`D - - -`, `D - D -`) | `60–74 BPM` · Frets `0–3` (1–2 str, `0` skips) | `58–78 BPM` · Frets `0–3` (treble `G/B/e`, `0` skips) | `60–84 BPM` (`0.80×` P1) · White keys `C4–A4` |
| **2** | **Early Beginner** *(Faber Bk 1 / ABRSM Initial)* | Above + Dotted half (`3/4`), gentle ties, max `1–2` dotted-Q+8th cadences/phrase | `3–5` | `1` per `1–2` bars (`D D D D`, `D - D - D - D U`) | `72–88 BPM` · Frets `0–3` (`C, Am, F, G7`) | `68–88 BPM` · Frets `0–3` (`Em, D, G, C`) | `72–88 BPM` · White keys `F2–C5` (`C, G, F, Am`) |
| **3** | **Confident Beginner** *(Hal Leonard Bk 1 / RCM Prep)* | Straight 8ths (`1 & 2 &`), `3/4` waltz, pickups, Island/Campfire syncopation | `4–6` | `1`/bar | `80–96 BPM` · Frets `0–5` | `78–94 BPM` · Frets `0–4` | `78–96 BPM` · `A2–C5` |
| **4** | **Late Beginner** *(ABRSM Grade 1 / JustinGuitar G2)* | Sustained 8th runs, dotted-Q+8th throughout, `2/4` & `6/8` ballads | `5–8` | `1–2`/bar | `84–100 BPM` · Frets `0–5` | `80–98 BPM` · Frets `0–5` | `82–104 BPM` · `G2–E5` (1# `G`, 1b `F`) |
| **5** | **Early Intermediate** *(ABRSM Grade 2 / Rockschool G2–3)* | Off-beat anticipations, `6/8` compound sway, PIMA & Travis picking 8ths | `6–8` | `1–2`/bar + slash walk-downs | `70–98 BPM` · Frets `0–5` | `74–98 BPM` · Frets `0–5` | `72–100 BPM` · `F#2–G5` (inversions & pedal) |
| **6** | **Intermediate I** *(ABRSM Grade 3 / Rockschool G3–4)* | 16th-note bursts, reggae off-beat skank, classical `3/8` & Alberti bass | `8–12` | `1–2`/bar incl. barre switches | `84–104 BPM` · Frets `1–8` | `78–104 BPM` · Frets `1–7` | `76–112 BPM` · `E2–A5` |
| **7** | **Intermediate II** *(ABRSM Grade 4 / Rockschool G5)* | Swung 8th triplets (blues/jazz), Charleston syncopation, 12-bar shuffle | `8–12` | `2`/bar (`ii7–V7–Imaj7`) | `84–100 BPM` · Frets `0–8` | `86–108 BPM` · Frets `0–8` | `78–108 BPM` · `D2–C6` |
| **8** | **Upper Intermediate** *(ABRSM Grade 5 / Rockschool G6–7)* | Continuous 16th grooves, `6/8` sweeping arpeggios, two-voice counterpoint | `10–14` | `2`/bar + secondary dominants | `72–104 BPM` · Frets `5–12` | `76–108 BPM` · Frets `5–12` | `64–106 BPM` · `C2–E6` |
| **9** | **Conservatory Mastery** *(ABRSM Grade 6 / Rockschool G8)* | Rapid 16th cascades, bossa nova clave, full chord-melody independence | `12–16` | Full jazz/concert rhythm | `74–112 BPM` · Full `0–12` | `78–114 BPM` · Full `0–12` | `86–124 BPM` · Full `C2–C7` |

---

[↑ Pedagogy Hub](../README.md) · [Levels 1–9 Matrices →](./l1-l9-matrices.md)
