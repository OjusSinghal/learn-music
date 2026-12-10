> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / **Piano Pedagogy**

# 61-Key Piano Pedagogy & Levels 1–9 Curriculum Research

> **Scope & Purpose**: Reference pedagogical architecture, ergonomic 61-key (`MIDI 36..96`, `C2..C7`) register map, bimanual skill matrix, headphone backing-band mix specification, and historical **Levels 1–9 Syllabus Blueprint** for the Music Learner Piano App (`/Users/ojus/official/piano-app`). *(See [`docs/pedagogy/roadmap/README.md`](../roadmap/README.md) for the redesigned ~40/40/20 Solo/Chords/Combined curriculum & musical-form phrase chunking.)*

---

## Section Map

- **[61-Key Ergonomics, Progression Matrix & Headphone Backing](./ergonomics-and-backing.md)** — Register envelope, Low-Interval Limit (LIL), biomechanical invariants, progression matrix, and stereo backing catalog.
- **[Levels 1–9 Syllabus Blueprint & Repertoire Cross-Reference](./syllabus-l1-l9.md)** — Complete Level 1 through Level 9 Piano syllabus and `SONG_LIBRARY` cross-reference.
- **[Automatic Piano Fingering (APF) & Viterbi DP Research](./fingering-research.md)** — Literature review, conservatory fingering principles, pairwise span table, and 2nd-Order Viterbi DP formulation.
- *See also*: [9-Level Real-Song Pedagogy Roadmap](../roadmap/README.md) · [Piano Instrument Spec](../../instruments/piano.md) · [Piano DSP Research](../../dsp/piano/README.md)

---

## 1. Comparative Pedagogy Synthesis

Modern structured piano education converges from four complementary traditions. Our Levels 1–9 curriculum synthesizes their strongest mechanisms while eliminating common adult-learner bottlenecks:

| Curriculum System | Core Strength | Known Limitation on 61-Key / Self-Guided App | How Our Levels 1–9 Syllabus Adapts It |
| :--- | :--- | :--- | :--- |
| **Modern Interactive Play-Along (Levels 1–9)** | Splits learning into **Classical/Solo** (melody, notation, bimanual independence) and **Pop/Chords** (groove comping, inversions, band play-alongs) over studio backing tracks. | Learners who stay exclusively in one track either struggle to comp chords by ear or struggle to play independent melodies. | **Balanced Curriculum Mix**: Pairs dedicated **Solo**, **Chords**, and authentic **Combined** lessons over synchronized headphone backing music ([`docs/pedagogy/roadmap/README.md`](../roadmap/README.md)). |
| **Alfred's Basic Adult All-In-One (Books 1–3)** | Rapid harmonic gratification: anchors early lessons in clear C/G/F hand positions and introduces primary chords (`I`, `IV`, `V7`) early so beginners sound musical immediately. | Staying locked in fixed 5-finger positions too long creates a "finger-number = pitch" crutch (`1` always means `C4`). | Anchor **Levels 1–2** in tactile C5 pentascales (`C4–G4` & `C3–G3`) with canonical 5-finger colors, introduce `C–F–G–Am` comping in **Level 3**, then break fixed-position habits in **Level 4** via thumb-under shifts and `G`/`F`/`Am` anchors. |
| **Faber Adult Piano Adventures (Books 1–2 → Lv 3B/4)** | Strong **intervallic reading** (2nds, 3rds, 4ths, 5ths), dedicated rhythm/upbeat phrasing clinics, and gradual progression from 2-note dyads/shells to broken chords and full triads. | Slower initial pop-accompaniment density if not paired with groove backing tracks. | Use **harmonic dyads (3rds/5ths/6ths)** in Levels 1–2 and **3rd+7th shell voicings** in Level 7 as ergonomic bridges before dense 3- and 4-note voicings; support sparse early textures with lush headphone backing bands. |
| **ABRSM / RCM Practical Grades (Grades 1–6)** | Rigorous tonal progression across circle-of-fifths keys (`0` to `3+` sharps/flats), diverse meters (`4/4`, `3/4`, `2/4`, `6/8`, `3/8`), articulation contrast, and polyphonic voice balance. | Grades 4–6 assume an 88-key grand (`A0..C8`) with 4-octave scales and contra-octave (`A0–B1`) Romantic bass octaves that clip on 61-key keyboards. | Cap scalar/arpeggio spans at **2–3 octaves** within `C2..C7` (`MIDI 36..96`), voice bass roots/octaves in `C2–B2` (`36–47`), and keep close-position LH chords at or above `C3` (`MIDI 48`) to respect acoustic low-interval limits. |

### Grade Equivalency Mapping
- **Levels 1–2**: Music Learner Foundations (Lv 1–2) · Faber Adult Book 1 (Units 1–6) · Pre-Grade 1
- **Levels 3–4**: Music Learner Lv 3–4 · Alfred Adult Book 1 / Faber Adult Book 2 · ABRSM/RCM **Grade 1**
- **Levels 5–6**: Music Learner Lv 5–6 · Alfred Adult Book 2–3 · ABRSM/RCM **Grades 2–3**
- **Levels 7–8**: Music Learner Lv 7–8 · Intermediate Repertoire · ABRSM/RCM **Grades 4–5** (61-key adapted)
- **Level 9**: Music Learner Lv 9 Mastery · Early-Advanced Concert & Jazz Etudes · ABRSM/RCM **Grade 5–6** (5-octave voiced)

---

---

[↑ Section Hub](../README.md) · [Ergonomics & Backing →](./ergonomics-and-backing.md)
