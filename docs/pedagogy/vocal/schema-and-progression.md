> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Vocal Pedagogy](./README.md)

# Hindustani Vocal — Tonic-Relative Schema & 9-Level Progression Matrix

## 5. Tonic-Relative Vocal Song & Curriculum JSON Schema

### 5.1 Vocal Song JSON (`instrument: "vocal"`)

```js
{
    id: "voc_curr_l2_4_p3",            // or "voc_song_yaman_eri_aali" for repertoire
    title: "Yaman Evening Sargam Geet",
    artist: "Hindustani Conservatory Level 2 · Lesson 4",
    instrument: "vocal",
    tonicRelative: true,
    defaultSaMidi: 49,                 // C#3 (Male Kali 1); dynamically transposed to active saMidi on load
    saMidi: 49,                        // Resolved active tonic MIDI (47..60)
    intonation: "just",                // "just" (5-limit JI) | "12tet"
    raga: "Yaman",
    thaat: "Kalyan",
    jati: "Sampurna-Sampurna",
    prahar: "Evening (6 PM – 9 PM)",
    vadi: "G",
    samvadi: "N",
    aroha: "Ṇ R G M D N Ṡ",
    avaroha: "Ṡ N D P M G R S",
    pakad: "Ṇ R G R S, Ṇ R G M D N, D P M G R S",
    taal: "Teentaal",
    taalBeats: 16,
    vibhags: [4, 4, 4, 4],
    samBeat: 1,
    khaliBeats: [9],
    taaliBeats: [1, 5, 13],
    tanpuraTuning: "Pa",               // "Pa" | "Ma" | "Ni"
    bpm: 84,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    keySignature: "C#",                // Synced to resolved saMidi
    backingStyle: "tanpura_teentaal",
    chords: ["C#", "C#", "C#", "C#", "C#", "C#", "C#", "C#"], // 1 entry per bar (root drone)
    notes: [
        {
            swaraOffset: -1,           // Integer semitones from Madhya Sa=0 (-7..+19)
            pitch: 48,                 // Resolved integer MIDI === saMidi + swaraOffset
            targetFreqHz: 129.93,      // Exact JI or 12-TET frequency for detector/synth
            swaraIndex: 11,            // 0..11
            saptak: -1,                // -1 Mandra | 0 Madhya | +1 Taar
            swaraCode: "N",            // "S"|"r"|"R"|"g"|"G"|"m"|"M"|"P"|"d"|"D"|"n"|"N"
            sargam: "Ṇi",             // Display Latin Sargam with octave dot
            devanagari: "नि़",          // Display Devanagari Bhatkhande
            swaraRole: "shuddha_uttarang",
            swaraColor: "#F0C830",
            isVadi: false,
            isSamvadi: true,
            lyric: "Ṇi",              // Bandish / Tarana syllable (defaults to sargam)
            ornament: null,            // null | "kan" | "meend" | "andolan" | "gamak" | "murki" | "taan"
            glideFromOffset: null,     // Optional predecessor swaraOffset for Meend ribbon
            kanOffset: null,           // Optional grace-note swaraOffset for Kan
            time: 0.0,                 // Seconds from t=0.0 (Bar 0, Matra 1 / Sam)
            duration: 0.6893,          // >= 0.14s (legato or phrase-breath separated)
            matra: 1,                  // 1..taalBeats
            isSam: true,
            isKhali: false,
            lane: "vocal",
            hand: "right",
            clef: "treble",
            isChordNote: false
        }
    ]
}
```

### 5.2 Curriculum Module Exports (`js/vocal/curriculum.js`)

Exact O(1) lookup API parity with `js/curriculum/index.js` and `js/ukulele/curriculum.js`:
- `VOCAL_CURRICULUM` (sorted 9-level array: `voc_level_1`..`voc_level_9`)
- `getVocalCurriculumLevels()`, `getVocalLevelByNumber(levelNum)`, `getVocalLessonById(lessonId)`, `getVocalPartById(partId)`, `getNextVocalPart(partId)`, `getAllVocalCurriculumParts()`, `getVocalCurriculumSongById(songId)`
- `getVocalPartSongResolved(partId, { saMidi, intonation })` — returns a freshly transposed copy resolved to the singer's active Male/Female `saMidi` without mutating `VOCAL_CURRICULUM`.

---

## 6. Structured Levels 1–9 Hindustani Vocal Syllabus (`36` Lessons · `108` Playable Parts)

### 6.1 Master 9-Level Progression Matrix

| Level | `id` | Conservatory Title | Primary Ragas & Thaats | Taals & Tempo (BPM) | Range (`swaraOffset`) | Signature Skills & Ornaments |
| :---: | :--- | :--- | :--- | :--- | :---: | :--- |
| **1** | `voc_level_1` | **Swara Sthapana & Bilawal Foundation** | Bilawal (`Bilawal`) | Free Alap, Keherwa (8), Teentaal (16) · `60–76` | `0..+12` (`S..Ṡ`) | Breath support, Tanpura `Sa–Pa` lock, 7 Shuddha swaras, 3- & 4-note Alankars, Sam landing |
| **2** | `voc_level_2` | **Mandra Saptak, Pentatonics & First Tivra** | Bilawal, Bhupali (`Kalyan`), Durga (`Bilawal`), Yaman (`Kalyan`) | Free, Teentaal (16), Dadra (6) · `66–84` | `-5..+14` (`P̣..Ṙ`) | Kharaj/Mandra resonance (`P̣ Ḍ Ṇ`), Audava leaps, 6-beat Dadra, **Tivra `Ma`** (`M`) |
| **3** | `voc_level_3` | **Komal Swaras: Khamaj, Kafi & Bhairav** | Khamaj (`Khamaj`), Kafi (`Kafi`), Bhairav (`Bhairav`), Bhairavi (`Bhairavi`) | Dadra (6), Keherwa (8), Teentaal (16) · `74–90` | `-5..+14` (`P̣..Ṙ`) | Dual Nishad (`N`/`n`), Komal `g, n`, augmented-2nd Komal `r, d`, all 4 Komal swaras |
| **4** | `voc_level_4` | **Asymmetric Taals & Vakra Ragas** | Bhimpalasi (`Kafi`), Desh (`Khamaj`), Asavari (`Asavari`), Kedar (`Kalyan`) | **Jhaptaal (10)**, **Rupak (7)**, Teentaal (16) · `80–88` | `-5..+15` (`P̣..ġ`) | `2+3+2+3` Jhaptaal, Khali-start `3+2+2` Rupak, Audava-Sampurna asymmetry, **Dual `m/M`** Vakra |
| **5** | `voc_level_5` | **Ektaal, Ma-Tanpura & Dugun Agility** | Bihag (`Bilawal`), Bageshri (`Kafi`), Malkauns (`Bhairavi`), Yaman/Bhupali | **Ektaal (12)**, Teentaal (16) · `76–96` | `-7..+16` (`ṃ..Ġ`) | 12-beat Ektaal, **Ma-tuned Tanpura**, **Kan-Swara**, early **Meend** glides, **Dugun (2×)** paltas |
| **6** | `voc_level_6` | **Sandhiprakash Thaats & Murki Ornament** | Hansadhwani (`Bilawal`), Puriya Dhanashree (`Poorvi`), Marwa (`Marwa`), Todi (`Todi`) | Teentaal (16), Ektaal (12), Jhaptaal (10), Rupak (7) · `74–104` | `-5..+17` (`P̣..ṁ`) | **Murki** turns, **Ni-Tanpura**, all **10 Thaats** mastered, twilight `r/M/d` intonation |
| **7** | `voc_level_7` | **Darbari Andolan, Gamak & Taar Command** | Darbari Kanada (`Asavari`), Yaman/Bhupali Taar, Malkauns, Miyan Malhar (`Kafi`) | Ektaal (12), Teentaal (16) · `66–96` | **`-7..+19` (`ṃ..Ṗ`)** | Deep **Andolan** on `g`/`d`, full **Taar Saptak (`Ṗ`)**, **Gamak** impulse, `m-R-P` & `n-D-N-Ṡ` slides |
| **8** | `voc_level_8` | **Virtuoso Taans, Tihais & Drut Tarana** | Yaman, Bhupali/Hansadhwani, Mishra Bhairavi (`Bhairavi`) | Teentaal (16), Dadra (6) · `92–128` | `-5..+19` (`P̣..Ṗ`) | **Sapat, Vakra & Chhoot Taans**, mathematical **Tihais**, **Drut Tarana** bols, **Bol-Banao** & **Khatka** |
| **9** | `voc_level_9` | **Concert Khayal & Ragamala Capstones** | Multani (`Todi`), Rageshri (`Khamaj`), Yaman Full Khayal, **Ragamala Suite** | Free Alap, Ektaal (12), Jhaptaal (10), Teentaal (16) · `68–132` | `-7..+19` (`ṃ..Ṗ`) | Full **Alap → Sthayi → Antara → Taan → Tihai** architecture, Pa-less Rageshri, live 4-raga modulation |

---

---

[↑ Section Hub](./README.md) · [← Swara & Taal System](./swara-and-taal-system.md) · [Syllabus Levels 1–5 →](./syllabus-l1-l5.md)
