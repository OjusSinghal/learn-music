# Music Learner — Levels 1–9 Pedagogy, Chord Theory & Repertoire Roadmap

> **Scope & Purpose**: Permanent conservatory reference synthesizing authoritative music pedagogy, biomechanical chord progressions, quantitative beginner ceilings, `~40% Solo / ~40% Chords / ~20% Combined` song-type distribution, musical-form phrase chunking, and the 4-icon Spiral Repertoire across **Levels 1–9** for **High-G Ukulele (`G4–C4–E4–A4`)**, **Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`)**, and **61-Key Piano (`C2–C7`, MIDI `36–96`)**.
>
> **Runtime Source of Truth**: [`js/curriculum/chord_theory.js`](file:///Users/ojus/official/piano-app/js/curriculum/chord_theory.js) (`CHORD_THEORY_CATALOG`, `getChordUnlockInfo`, `getPianoChordGuide`, `LEVELS_3_TO_9_ROADMAP`) and [`js/curriculum/real_songs_l1_l2.js`](file:///Users/ojus/official/piano-app/js/curriculum/real_songs_l1_l2.js) (Levels 1–2 playable real songs).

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

## 3. Complete Levels 1–9 Curriculum Roadmap (Ukulele, Acoustic Guitar & 61-Key Piano)

> **Status**: **Levels 1 & 2** (`24` lessons across Ukulele, Guitar, and Piano) are live and playable with studio `.m4a` backing + vocal stems. **Levels 3–9** are structured as visible **"Coming Soon"** conservatory roadmap tabs powered by `LEVELS_3_TO_9_ROADMAP` in `js/curriculum/chord_theory.js`.

### 3.1 High-G Ukulele (`G4–C4–E4–A4`) — 36 Lessons (`14 Solo · 15 Chords · 7 Combined`)

* **Chord Introduction Sequence (`19` core chords, `≤ 1` per lesson)**:  
  - **L1–L2 (Playable)**: `C [0,0,0,3]` (1f Ring `3`) → `Am [2,0,0,0]` (1f Mid `2`) → `F [2,0,1,0]` (2f `Am` anchor!) → `G7 [0,2,1,2]` (3f `F` index pivot!)
  - **L3–L9 (Coming Soon)**: `G` → `D` → `Em` → `Dm` (`F` double-anchor) → `E7` → `A` (`Am` anchor) → `Bm` (fret-2 barre) → `Bb` (2-str partial barre) → `C7` → `Dm7` → `Cmaj7` → `Gm` → `E` (`4442`) → `Bbmaj7` → `Fm`.

| Lv | Status | Lesson 1 | Lesson 2 | Lesson 3 | Lesson 4 | Core Techniques Unlocked |
| :-: | :-: | :--- | :--- | :--- | :--- | :--- |
| **1** | Live | **Rain, Rain, Go Away** `[Solo · Open Strings]` | **Row, Row, Row Your Boat** `[Chords · +C · 2-part]` | **Sakura Sakura** `[Solo]` | **Wade in the Water** `[Chords · +Am]` | **100% open strings `G–C–E–A` (`0` frets!)**, Ring-3 `C` (2-part `D - - -` → `D - D -`), `0`-skip tab (`0–3`), 1f `C ↔ Am` |
| **2** | Live | **Michael, Row the Boat Ashore** `[Chords · +F]` | **Ode to Joy (T1)** ★ `[Solo]` | **Aloha ʻOe (T1)** ★ `[Chords · +G7]` | **Oh! Susanna** `[Combined · 4-part]` | `Am→F` anchor, `F→G7` pivot, `E-3` zero-skip `G4` tab, `D D D D`, Folk `D - D - D - D U`, Verse+Hook |
| **3** | Soon | **La Bamba** `[Chords · +G]` | **Amazing Grace (T1)** ★ `[Chords · +D]` | **Frère Jacques** `[Solo]` | **Sloop John B** `[Combined · +Em]` | Key of G, **Island Strum** (`D - D U - U D U`), `3/4` Waltz, straight 8th picking |
| **4** | Soon | **Wayfaring Stranger** `[Chords · +Dm]` | **Scarborough Fair** `[Solo]` | **Canon in C (T1)** ★ `[Chords · +E7]` | **Drunken Sailor** `[Solo]` | `F→Dm` double-anchor, `T–I–M–A` rolling fingerpicking, `Am–Dm–E7` minor turnaround |
| **5** | Soon | **Danny Boy** `[Chords · +A]` | **Amazing Grace (T2)** ★ `[Solo]` | **Auld Lang Syne** `[Chords · +Bm]` | **Ode to Joy (T2)** ★ `[Combined]` | Key of D, **1st fret-2 barre (`Bm`)**, hammer-ons/pull-offs/slides, PIMA fingerstyle |
| **6** | Soon | **Home on the Range** `[Chords · +Bb]` | **Korobeiniki** `[Solo]` | **Red River Valley** `[Chords · +C7]` | **Simple Gifts** `[Solo]` | **Partial 2-string `Bb` barre**, percussive **chuck mute**, mid-neck frets `3–7`, 16th bursts |
| **7** | Soon | **House of the Rising Sun** `[Chords · +Dm7]` | **Careless Love** `[Solo]` | **Midnight Special** `[Solo]` | **Canon in C (T2)** ★ `[Combined · +Cmaj7]` | `Dm7–G7–Cmaj7` jazz swing, 12-bar blues pentatonic soloing & micro-bends |
| **8** | Soon | **Greensleeves** `[Solo]` | **On the Sunny Side** `[Chords · +Gm]` | **Aloha ʻOe (T2)** ★ `[Solo]` | **Ode to Joy (T3)** ★ `[Combined]` | **Campanella** harp picking, parallel 3rd/6th double-stops (frets `5–12`), concert chord-melody |
| **9** | Soon | **Georgia on My Mind** `[Chords · +E]` | **The Entertainer** `[Combined · +Bbmaj7]` | **Turkish March** `[Solo]` | **Amazing Grace (T3)** ★ `[Combined · +Fm]` | Open `E [4442]`, **Bossa Nova clave**, full `0–12` cascades, `F→Fm→C` concert capstone |

### 3.2 Steel-String Acoustic Guitar (`E2–A2–D3–G3–B3–E4`) — 36 Lessons (`14 Solo · 15 Chords · 7 Combined`)

* **Chord Introduction Sequence (`18` core chords, Reconciled Option A, `≤ 1` per lesson)**:
  - **L1–L2 (Playable)**: `Em [0,2,2,0,0,0]` (2f, all 6 strings!) → `D [-1,-1,0,2,3,2]` (compact 3f triangle, 4-str) → `G [3,2,0,0,0,3]` (6-str) → `C [-1,3,2,0,1,0]` (5-str)
  - **L3–L9 (Coming Soon)**: `A` → `E` → `Am` (`Am↔C` double-anchor!) → `D7` → `Fmaj7` (zero-barre `F` bridge!) → `Cadd9` → `F` (L6 full 6-str E-barre!) → `Bm` (L6 5-str A-barre!) → `B7` → `A7` → `D/F#` → `Cmaj7` → `Dm7` → `Gmaj7`.

| Lv | Status | Lesson 1 | Lesson 2 | Lesson 3 | Lesson 4 | Core Techniques Unlocked |
| :-: | :-: | :--- | :--- | :--- | :--- | :--- |
| **1** | Live | **Mary Had a Little Lamb** `[Solo]` | **Wade in the Water** `[Chords · +Em]` | **Brahms' Lullaby** `[Solo]` | **Drunken Sailor** `[Chords · +D]` | Plain treble strings `B/e` (`0` skips), 2f `Em` (6-str), compact `D` (4-str `X X`), `D - - -`/`D - D -` |
| **2** | Live | **Down in the Valley** `[Chords · +G]` | **Ode to Joy (T1)** ★ `[Solo]` | **Amazing Grace (T1)** ★ `[Chords · +C]` | **When the Saints** `[Combined · 4-part]` | `G↔D` 4-bar holds, `3/4` Waltz `D - U`/`D D U`, 5-str `C`, Call-and-Response riff + Chorus strums |
| **3** | Soon | **Tom Dooley** `[Chords · +A]` | **Scarborough Fair** `[Solo]` | **Red River Valley** `[Chords · +E]` | **Frère Jacques** `[Combined · +Am]` | All open cowboy chords, **Campfire Strum**, `A↔D` & `Am↔C` anchors, alternate picking (`↓ ↑`) |
| **4** | Soon | **Aura Lee** `[Chords · +D7]` | **Wildwood Flower** `[Solo]` | **House of the Rising Sun (T1)** ★ `[Chords · +Fmaj7]` | **Greensleeves (T1)** ★ `[Solo]` | **Boom-Chuck** alternating bass-strum, zero-barre `Fmaj7`, flatpicking bass walks, `6/8` arpeggios |
| **5** | Soon | **Danny Boy** `[Chords · +Cadd9]` | **Amazing Grace (T2)** ★ `[Solo]` | **Spanish Romance (Sec A)** `[Chords]` | **Ode to Joy (T2)** ★ `[Combined]` | `G↔Cadd9` anchor pivots, `p–i–m–a` classical/folk arpeggios, **Travis picking** thumb independence |
| **6** | Soon | **La Bamba** `[Chords · +F]` | **Minuet in G** `[Solo]` | **Canon in D** `[Chords · +Bm]` | **Simple Gifts** `[Solo]` | **Full 6-str `F` & 5-str `Bm` barres** (bony edge + arm weight), hammer-ons/pull-offs, **palm muting** |
| **7** | Soon | **Careless Love** `[Chords · +B7]` | **St. Louis Blues** `[Solo]` | **Midnight Special** `[Solo]` | **House of the Rising Sun (T2)** ★ `[Combined · +A7]` | 12-bar acoustic blues shuffle (`E–A7–B7`), **Minor Pentatonic Box 1** + **string bending** |
| **8** | Soon | **Greensleeves (T2)** ★ `[Solo]` | **On the Sunny Side** `[Chords · +D/F#]` | **Lágrima (Tárrega)** `[Solo]` | **Ode to Joy (T3)** ★ `[Combined]` | **Slash bass walk-downs (`D/F#`)**, frets `5–12` double-stops, 3-octave classical fingerstyle |
| **9** | Soon | **Georgia on My Mind** `[Chords · +Cmaj7]` | **Spanish Romance (Full)** `[Combined · +Dm7]` | **Bourrée in Em (Bach)** `[Solo]` | **Amazing Grace (T3)** ★ `[Combined · +Gmaj7]` | Jazz `ii7–V7–Imaj7`, **Bossa Nova clave**, Baroque counterpoint, full `0–12` concert chord-melody |

### 3.3 61-Key Piano (`C2–C7`, MIDI `36–96`) — 36 Lessons (`14 Solo · 15 Chords · 7 Combined`)

* **Chord Introduction Sequence (`18` core chords, Acoustic Low-Interval Limit `>= C3` for close triads, `≤ 1` per lesson)**:
  - **L1–L2 (Playable, 100% ALL WHITE KEYS!)**: `C` (`C4–E4–G4`) → `G` (`G3–B3–D4`) → `F` (`F3–A3–C4`) → `Am` (`A3–C4–E4`)
  - **L3–L9 (Coming Soon)**: `G7` (zero-jump `B3–F4–G4` shell) → `Dm` → `D` (1st black key `F#`) → `Em` → `A` (+ inversions) → `Bm` → `E7` → `Bb` → `Cmaj7` → `Dm7` → `Eb` → `Dm9` (rootless) → `Cmaj9` → `G#dim7`.

| Lv | Status | Lesson 1 | Lesson 2 | Lesson 3 | Lesson 4 | Core Techniques Unlocked |
| :-: | :-: | :--- | :--- | :--- | :--- | :--- |
| **1** | Live | **Mary Had a Little Lamb** `[Solo]` | **Row, Row, Row Your Boat** `[Chords · +C]` | **Twinkle, Twinkle** `[Solo]` | **Frère Jacques** `[Chords · +G]` | RH Middle-C `1–5`, open-5th shell → `1–3–5` white triads, frozen arch `C ↔ G`, zero 8ths |
| **2** | Live | **La Bamba** `[Chords · +F]` | **Ode to Joy (T1)** ★ `[Solo]` | **Michael, Row the Boat Ashore** `[Chords · +Am]` | **Auld Lang Syne** `[Combined · 4-part]` | `C–G–F–Am` white-key quartet, LH root bass, gentle dotted-Q+8th, 1st Beat-1 hands-together |
| **3** | Soon | **Scarborough Fair** `[Chords · +G7]` | **Brahms' Lullaby** `[Solo]` | **Wayfaring Stranger** `[Chords · +Dm]` | **Canon in C** `[Combined]` | Zero-jump C-pos `G7` (`1–4–5`), legato vs. staccato bounce, rolling broken-triad waves |
| **4** | Soon | **Amazing Grace (T1)** ★ `[Chords · +D]` | **Minuet in G (T1)** ★ `[Solo]` | **Aura Lee** `[Chords · +Em]` | **Für Elise (T1)** ★ `[Solo]` | 1st black key (`F#`), **thumb-under octave scales (`1–2–3–1`)**, straight 8ths, chromatic turns |
| **5** | Soon | **Gymnopédie No. 1** `[Chords · +A]` | **Amazing Grace (T2)** ★ `[Solo]` | **Danny Boy** `[Chords · +Bm]` | **Ode to Joy (T2)** ★ `[Combined]` | **1st & 2nd triad inversions**, **connected sustain pedal**, slash bass walk-downs, harmonized ballad |
| **6** | Soon | **Prelude in C (Bach)** `[Chords · +E7]` | **Swan Lake Theme** `[Solo]` | **Greensleeves** `[Chords · +Bb]` | **Minuet in G (T2)** ★ `[Solo]` | **Classical Alberti bass (`5–1–3–1`)**, Harmonic Minor (`G#`), Key of F (`Bb`), Baroque 2-voice |
| **7** | Soon | **On the Sunny Side** `[Chords · +Cmaj7]` | **St. Louis Blues** `[Solo]` | **The Entertainer** `[Solo]` | **Für Elise (T2)** ★ `[Combined · +Dm7]` | **4-note & guide-tone 7th shells (`ii7–V7–Imaj7`)**, blues triplets, ragtime stride syncopation |
| **8** | Soon | **Moonlight Sonata (1st)** `[Solo]` | **Georgia on My Mind** `[Chords · +Eb]` | **Turkish March** `[Solo]` | **Ode to Joy (T3)** ★ `[Combined]` | Flat keys (`Eb`), wide LH `1–5–8` & `1–5–10` arpeggios, two-voice cantabile, `C → D` modulation |
| **9** | Soon | **Body and Soul** `[Chords · +Dm9]` | **Rhapsody in Blue** `[Combined · +Cmaj9]` | **Clair de Lune** `[Solo]` | **Amazing Grace (T3)** ★ `[Combined · +G#dim7]` | **Rootless 9th/13th jazz voicings**, symmetrical `dim7`, full 5-octave `C2–C7` concert mastery |

---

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
