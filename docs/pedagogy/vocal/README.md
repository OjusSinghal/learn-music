> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / **Vocal Pedagogy**

# Hindustani Classical Vocal — Conservatory Pedagogy, Curriculum & Repertoire Architecture

> **Scope & Purpose**: Implementation-ready specification for the **Vocal (Hindustani Classical)** third instrument in the Music Learner conservatory app (`/Users/ojus/official/piano-app`), mirroring Piano and Ukulele in structural rigor, visual polish, and headless verification. Covers the tonic-relative 12-swara / 3-saptak Bhatkhande notation system (`js/vocal/swaras.js`), calm Studio Obsidian & Acoustic Ivory color mapping, 7 authentic Tanpura & Tabla backing styles (`js/audio/backing_track.js`), the complete **Levels 1–9 Hindustani Vocal Curriculum** (`36` lessons · `108` playable parts in `js/vocal/curriculum.js`), **8 traditional Vocal Repertoire pieces** (`js/vocal/songs.js`), the universal **Piano/MIDI/MusicXML/OMR → Vocal Sargam Arranger** (`js/vocal/arranger.js`), and isolated Vocal gamification (`music_learner_vocal_progress_v1`).

---

## Section Map

- **[Swara, Saptak, 10-Thaat & Tanpura/Tabla Backing System](./swara-and-taal-system.md)** — Exact 12-Swara JI/12-TET table, 3-Saptak notation, 10 Bhatkhande Thaats, Male/Female `Sa` presets, palette, and 7 Hindustani backing styles.
- **[Tonic-Relative Schema & Master 9-Level Matrix](./schema-and-progression.md)** — Vocal Song JSON (`instrument: "vocal"`), curriculum module exports, and 9-level progression overview.
- **[Detailed Syllabus Blueprint: Levels 1–5](./syllabus-l1-l5.md)** — Lessons 1.1 through 5.4 (`voc_level_1..5`, 20 lessons / 60 parts).
- **[Detailed Syllabus Blueprint: Levels 6–9](./syllabus-l6-l9.md)** — Lessons 6.1 through 9.4 (`voc_level_6..9`, 16 lessons / 48 parts).
- **[Authentic Repertoire (8 Bandishes), `VocalArranger` & Gamification](./repertoire-and-arranger.md)** — Full melodic/lyric blueprints, universal movable-`Sa` arranger, and isolated Vocal ranks/achievements.
- *See also*: [Vocal Instrument Reference](../../instruments/vocal.md) · [Vocal Architecture](../../architecture/vocal/README.md) · [Vocal Acoustic DSP](../../dsp/vocal/README.md)

---

## 1. Pedagogical Foundation & Conservatory Equivalency

Hindustani Classical Vocal training (*Shastriya Sangeet*) develops pitch precision (*Sur*), rhythmic cycle mastery (*Laya* & *Taal*), melodic grammar (*Raga*), and expressive ornamentation (*Alankar, Kan, Meend, Andolan, Murki, Gamak, Taan*). Our Levels 1–9 syllabus synthesizes **Pandit V. N. Bhatkhande's** graded examination path (*Prarambhik → Praveshika → Madhyama → Visharad*) with modern interactive pitch-ribbon play-along feedback:

| Learn Music Levels | Bhatkhande / Prayag Sangeet Equivalency | Vocal Range (`swaraOffset`) | Core Musical Milestones |
| :---: | :--- | :---: | :--- |
| **Levels 1–2** | **Prarambhik** (Foundation) | `0..+12` → `-5..+14` | Achal `Sa–Pa` drone locking, Shuddha Bilawal Saptak, Mandra Kharaj, pentatonic *Bhupali* & *Durga*, first Vikrit swara **Tivra `Ma`** in *Yaman*, `Keherwa`, `Dadra`, `Teentaal` |
| **Levels 3–4** | **Praveshika Pratham & Purna** | `-5..+15` | All 4 **Komal** swaras (`n`, `g`, `r`, `d`) across *Khamaj, Kafi, Bhairav, Bhairavi*; asymmetric **Jhaptaal (10)** & **Rupak (7)**; Audava-Sampurna (*Bhimpalasi, Desh, Asavari*) & Dual-Ma Vakra (*Kedar*) |
| **Levels 5–6** | **Madhyama Pratham & Purna** | `-7..+17` | **Ektaal (12)**, Ma- & Ni-tuned Tanpura (*Bageshri, Malkauns, Marwa*), *Bihag*, **Dugun** layakari, *Hansadhwani* Murki, Sandhiprakash Thaats (**Poorvi, Marwa, Todi** → all **10 Thaats complete**) |
| **Levels 7–8** | **Visharad Pratham** | `-7..+19` (`ṃ..Ṗ`) | Heavy **Andolan** (*Darbari Kanada*), **Taar Saptak** extension to `Ṗ`, **Gamak**, *Miyan Malhar*, **Sapat / Vakra / Chhoot Taans**, mathematical **Tihais**, **Drut Tarana**, *Mishra Bhairavi* Thumri |
| **Level 9** | **Visharad Purna** (Concert Diploma) | `-7..+19` (`ṃ..Ṗ`) | *Multani*, Pa-less *Rageshri*, full **Alap → Bandish → Taan** Khayal architecture (*Yaman*), and multi-raga **Ragamala Concert Capstone** |

### Unified 3-Part Lesson Triad (Exact Mirror of Piano & Ukulele)

Every lesson across Levels 1–9 contains exactly **3 playable parts** (`partNumber: 1 | 2 | 3`) progressing from pure pitch anchoring to rhythmic ornamentation to complete composition:

| Part | `focus` | Vocal UI Badge | `partType` (Progress/CSS Key) | Pedagogical Role | Typical Tempo / Backing |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **Part 1** | `"swara_aroha"` | **Swara & Aroha** | `"solo"` | Pure raga scale ascent/descent (*Aroha–Avaroha*), Swara Sthapana, breath & shruti pitch locking | Slower (`bpm - 4` or `bpm`), Tanpura emphasis (`tanpura_free` or gentle theka) |
| **Part 2** | `"alankar_pakad"` | **Alankar & Pakad** | `"chords"` *(alias `"alankar"`)* | Structured *Palta/Alankar* melodic patterns, characteristic raga catch-phrase (*Pakad/Chalan*), and ornaments | Medium (`bpm`), clear Taal vibhag pulse |
| **Part 3** | `"bandish"` | **Bandish / Geet** | `"combined"` *(alias `"bandish"`)* | Complete *Sargam Geet*, *Chhota Khayal Bandish*, or *Tarana* (Sthayi + Antara) landing cleanly on **Sam (`X`)** | Concert groove (`bpm + 2..4`), full Tanpura + Tabla theka |

> **Important `GameEngine` / `NoteEvaluator` Invariant**: Because Hindustani singing is **monophonic**, every vocal note carries `lane: "vocal"`, `hand: "right"`, `clef: "treble"`. In Vocal mode, `NoteEvaluator` **always evaluates all `lane: "vocal"` notes** regardless of the footer dock's `Tanpura` / `Tabla` toggle buttons (never filtering vocal notes out when `#btnHandLeft` / `#btnHandRight` are toggled). Setting `targetHands: { left: false, right: true }` (Part 1), `{ left: true, right: true }` (Parts 2–3) plus `focus` & `partType` ensures zero evaluator drop-outs and seamless `ProgressManager` compatibility.

---

---

[↑ Section Hub](../README.md) · [Swara & Taal System →](./swara-and-taal-system.md)
