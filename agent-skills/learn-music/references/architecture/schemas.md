> [SKILL.md](../../SKILL.md) / [Architecture](./README.md) / **Data Schemas**

# Internal Song JSON & Quadruple Curriculum Schemas

## 1. Piano Song JSON Schema
- `pitch`: Integer MIDI in `[36, 96]`, `time >= 0`, `duration >= 0.14s`, `clef: "treble"|"bass"`, `hand: "right"|"left"`, `finger: 1..5`, `fingerLabel: "T"|"1".."4"`, `fingerColor: "#48A870"|"#F0C830"|"#6848F8"|"#4090F8"|"#E86078"`, `chords` (`length === expectedBars`), `backingStyle` in `VALID_BACKING_STYLES`.
- **Anatomical Piano Chord Invariant**: Same-hand simultaneous notes (`<= 55 ms`): `<= 5` notes, `0` duplicate fingers, RH strictly increasing fingers (`1<2<3<4<5`), LH strictly decreasing (`5>4>3>2>1`).

## 2. Ukulele Song JSON Schema (`instrument: "ukulele"`)
- `tuning: "G4-C4-E4-A4"`, `maxFret: 12`, optional structured `strumPattern: { id, name, notation, beats[], description }`.
- `notes[]`: exact `pitch === UKULELE_STRINGS[string].openMidi + fret`, `string: 0..3` (`0=A4[69], 1=E4[64], 2=C4[60], 3=G4[67]`), `fret: 0..12`, `finger: 0..4` (`UKULELE_FINGER_PALETTE`: `0` Open in Acoustic Pearl Ivory `#DCE3EC` / dark ink `#0F172A`, `1–4` `#F0C830`/`#6848F8`/`#4090F8`/`#E86078`), `lane: "melody"|"chords"`, `hand: "right"|"left"`, `playStyle: "strum"|"arpeggio"|"melody"`, `strumDirection: "down"|"up"` (mirrored on `strumDir`), `chordSymbol`, `chordGroupId` (shared per strum stroke; omitted across staggered arpeggios), `isUnisonDouble`, **`0` same-string simultaneous collisions (`<= 55 ms`)**.

## 3. Steel-String Acoustic Guitar Song JSON Schema (`instrument: "guitar"`)
- `tuning: "E2-A2-D3-G3-B3-E4"`, `maxFret: 12`, optional structured `strumPattern: { id, name, notation, beats[], description }`.
- `notes[]`: exact `pitch === GUITAR_STRINGS[string].openMidi + fret` (`MIDI 40..76`), `string: 0..5` (`0=E4[64], 1=B3[59], 2=G3[55], 3=D3[50], 4=A2[45], 5=E2[40]`), `fret: 0..12`, `finger: 0..4` (`GUITAR_FINGER_PALETTE`: `0` Open in Acoustic Pearl Ivory `#DCE3EC` / dark ink `#0F172A`, `1–4` `#F0C830`/`#6848F8`/`#4090F8`/`#E86078`, `-1` muted slate `#64748B`), `lane: "melody"|"chords"`, `hand: "right"|"left"`, `playStyle: "strum"|"arpeggio"|"melody"`, `strumDirection: "down"|"up"` (mirrored on `strumDir`), `chordSymbol`, `chordGroupId`, optional `barre: { fret, finger, fromString, toString, fromTabString, toTabString }`, muted-string discipline (`targetFrets` `-1` omitted from `notes[]` and rendered as slate `×` markers outside the active-string brick span), and **`0` same-string simultaneous collisions (`<= 55 ms`)**.

## 4. Hindustani Classical Vocal Song JSON Schema (`instrument: "vocal"`)
```js
{
  id: "voc_curr_l2_4_p3",             // or "voc_song_yaman_eri_aali" / arranged song id
  instrument: "vocal",
  tonicRelative: true,
  saMidi: 49,                         // Active tonic Sa MIDI (47..60; Male 49 C#3 / Female 56 G#3)
  voiceType: "male",                  // "male" | "female"
  tuning: "just",                     // "just" (5-limit JI) | "12tet"
  raga: "Yaman",
  thaat: "Kalyan",                    // 1 of 10 Bhatkhande Thaats
  taal: "Teentaal",                   // Alap | Teentaal | Keherwa | Dadra | Rupak | Jhaptaal | Ektaal
  taalBeats: 16,
  vibhags: [4, 4, 4, 4],
  tanpuraTuning: "Pa",                // "Pa" | "Ma" | "Ni"
  ragaSwaras: [0, 2, 4, 6, 7, 9, 11],
  bpm: 82,
  beatsPerMeasure: 4,
  timeSignature: [4, 4],
  keySignature: "C#",
  backingStyle: "tanpura_teentaal",   // One of 7 tanpura_* styles in VALID_BACKING_STYLES
  chords: ["C#", "C#", ...],
  notes: [
    {
      swaraOffset: -1,                // Semitones relative to Madhya Sa=0 (-7..+19)
      pitch: 48,                      // Resolved integer MIDI === saMidi + swaraOffset
      targetFreqHz: 129.93,           // Exact 5-Limit Just Intonation or 12-TET Hz
      swaraIndex: 11,                 // 0..11 (S, r, R, g, G, m, M, P, d, D, n, N)
      saptak: "mandra",               // "mandra" | "madhya" | "taar" (saptakNumber: -1|0|+1)
      swaraCode: "N",
      sargam: "Ṇi",
      devanagari: "नि़",
      swaraRole: "shuddha_uttarang",
      swaraColor: "#F0C830",
      lyric: "Ṇi",
      ornament: null,                 // null | "kan" | "meend" | "andolan" | "gamak" | "murki" | "taan"
      meendFromOffset: null,
      time: 0.0,
      duration: 0.70,                 // >= 0.14s, 0 monophonic overlaps
      matra: 1,
      isSam: true,
      isKhali: false,
      lane: "vocal",
      hand: "right",
      clef: "treble"
    }
  ]
}
```

## 5. Quadruple Curriculum Schema (`PIANO_CURRICULUM`, `UKULELE_CURRICULUM`, `GUITAR_CURRICULUM`, `VOCAL_CURRICULUM`)
- **Piano, Ukulele & Acoustic Guitar**:
  - Active real-song levels (`L1–L3`: `12` lessons each = `36` lessons / **`113` musical-form parts** / **`10,289` notes** total; `0` Combined in L1; `1 Solo / 2 Chords / 1 Combined` in L3; `<= 1` new chord per lesson; `0` repetitive identical parts; Musical Form `2–3` parts on L1.1–L2.3 & L3.1–L3.3, 4-part capstones on L2.4 & L3.4; **`50` `.m4a` stems `16.28 MiB`** across `audio_backing/l1_l2/` [`34`, `11.43 MiB`] & `audio_backing/l3_l4/` [`16`, `4.85 MiB`] with cloned per-part `audioOffsetSec`/`clipEndSec`; `0%` bleed; `0.000 ms` sync) + `6` structured Coming Soon L4–L9 roadmap stubs per instrument (`18` total via `LEVELS_4_TO_9_ROADMAP` / `getComingSoonLevelsForInstrument()` in `js/curriculum/chord_theory.js`):
    - **Piano**: `level_*`, `l1_lesson_1..l3_lesson_4`, `l1_1_p1..l3_4_p4` (`38` parts, **`1,902` 100%-white-key notes**, `C→G→F→Am→G7→Dm`).
    - **Ukulele**: `uku_level_*`, `uku_l1_lesson_1..uku_l3_lesson_4`, `uku_l1_1_p1..uku_l3_4_p4` (`37` parts, **`3,677` notes**, 100% open-strings-only L1.1 *Rain, Rain, Go Away*, 2-part L1.2, frets `0–3` L1–L2 / `0–5` L3, `0` fretted solo skips, *Ode to Joy* `E-3` pinned `14x`, **`798` strum bricks / `3,192` strum notes**, `C→Am→F→G7→G→D→Em`).
    - **Acoustic Guitar**: `gtr_level_*`, `gtr_l1_lesson_1..gtr_l3_lesson_4`, `gtr_l1_1_p1..gtr_l3_4_p4` (`38` parts, **`4,710` notes**, frets `0–3` L1–L2 (`0` solo skips) / `0–4` L3, **`812` strum bricks / `4,216` strum notes**, `Em→D→G→C→A→E→Am`).
- **Vocal**: All `9` levels active (`voc_level_*`, `voc_l1_lesson_1`, `voc_l1_1_p1..voc_l9_4_p3`, `36` lessons, `108` parts, **`3,513` notes** — 100% untouched!). Total active across all 4 instruments: **`72` lessons · `221` parts · `13,802` notes**.

---

[↑ Architecture Playbook](./README.md) · [← Instrument Modules](./modules-instruments.md) · [Audio, Stems & Sync →](./audio-and-sync.md)
