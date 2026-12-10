> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Guitar Pedagogy](./README.md)

# Acoustic Guitar — Levels 1–9 Syllabus Overview & Strumming Map

## 3. Levels 1–9 Structured Acoustic Guitar Curriculum Blueprint (`js/guitar/curriculum.js`)

### 3.1 Conservatory Schema, IDs & O(1) Lookup API

Mirrors `js/curriculum/index.js` (Piano) and `js/ukulele/curriculum.js` (Ukulele) 1:1 so `Learn` view, `Studio` curriculum bar, and `ProgressManager` require zero structural branching:

- **9 Levels**: `gtr_level_1` .. `gtr_level_9`
- **36 Lessons** (`4` per level): `gtr_l1_lesson_1` .. `gtr_l9_lesson_4`
- **108 Playable Parts** (`3` per lesson): `gtr_l1_1_p1` .. `gtr_l9_4_p3` (song IDs `gtr_curr_l1_1_p1` .. `gtr_curr_l9_4_p3`)
  - **Part 1 (`partType: "solo"`)**: Single-note picking, open-string fingerstyle, scales, bass walks, Travis picking & melodic leads (`targetHands: { left: false, right: true }`, `lane: "melody"`, `hand: "right"`).
  - **Part 2 (`partType: "chords"`)**: 4/5/6-string strumming grooves, muted-bass discipline, boom-chuck, barre transitions & rhythmic comping (`targetHands: { left: true, right: false }`, `lane: "chords"`, `hand: "left"`).
  - **Part 3 (`partType: "combined"`)**: Zero-collision Chord-Melody & full acoustic groove capstones (`targetHands: { left: true, right: true }`, `lane: "melody" + "chords"`, `p3Bpm = min(124, bpm + 2)`).
- **Valid `backingStyle` Values** (strictly from `VALID_BACKING_STYLES` in `js/audio/backing_track.js`): `"warm_pad"`, `"acoustic_pop"`, `"classical_strings"`, `"waltz_chamber"`, `"jazz_brushes"`, `"cinematic_pulse"`.
- **Exported Symbols**: `GUITAR_CURRICULUM`, `GUITAR_STRUM_PATTERNS`, `getGuitarCurriculumLevels()`, `getGuitarLevelByNumber(n)`, `getGuitarLessonById(id)`, `getGuitarPartById(id)`, `getNextGuitarPart(id)`, `getAllGuitarCurriculumParts()`, `getGuitarCurriculumSongById(id)`.
- **Play-Style & Strumming Metadata**: Every note carries `playStyle: "strum" | "arpeggio" | "melody"` (`11,702` total notes across `108` parts: `9,861` `"strum"` notes across **`1,903` continuous strum bricks** [`1,335` down / `568` up], `575` `"arpeggio"` notes [including single-string Boom-Chuck root/alt bass plucks], and `1,266` `"melody"` notes). Curriculum Part 3 (`combined`) invokes `resolveSimultaneousCollisions(..., { omitMelodyOnStrumBeat: true, clampStrumDurations: true })` so multi-string strum beats carry ONLY the complete, intact chord strum (preserving Boom-Chuck bass plucks) and every strum stops cleanly before the next plucked note (`GuitarTabRenderer` also clamps bricks dynamically against the earliest upcoming active event across all notes and suppresses redundant exact-pitch duplicate pills in Arranged Songs when both lanes are ON). Every chord/combined part and song attaches structured `strumPattern: { id, name, notation, beats, description }` (solo parts set `strumPattern: null` and `playStyle: "arpeggio" | "melody"`).

### 3.2 Level-by-Level Overview & Strumming / Arpeggio Progression (`9` Levels · `36` Lessons · `108` Parts)

| Level | Theme | Keys & Meters | Core Fret Range & Chords | Part 2 Strum Patterns (L.1 / L.2 / L.3 / L.4) & Dedicated Arpeggio Part 1s |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Open Strings & First 2-Finger Shapes** | `Em`, `A`, `G` · `4/4` (`62–76 BPM`) | Frets `0–3` · `Em`, `Asus2`, `Em7`, `G6` | `whole_44` / `half_44` / `quarter_44` / `quarter_44` · **Arpeggio P1**: `gtr_l1_2_p1` (Open `E2–G3–B3–E4`) |
| **2** | **Cowboy Chords & Muted-Bass Discipline** | `Am`, `D`, `C` · `4/4` (`74–88 BPM`) | Frets `0–3` · `E`, `Am`, `A`, `C`, `G`, `D`, `Dm` | `half_44` / `quarter_44` / `folk_du_44` / `eighth_du_44` *(100% beat-anchored L1–L2)* |
| **3** | **Campfire Strumming Grooves, Anchor Pivots & 3/4 Waltz** | `G`, `D`, `C` · `4/4`, `3/4` (`84–96 BPM`) | Frets `0–4` · `G`, `Cadd9`, `Em7`, `D`, `Dsus4`, `Dsus2`, `Fmaj7` | **`campfire_44`** / `folk_pop_44` / `waltz_34` / **`campfire_44`** · **Arpeggio P1**: `gtr_l3_2_p1` (Anchor) |
| **4** | **Alternating Bass Boom-Chuck, Dominant 7ths & Minor Keys** | `G`, `E`, `Em`, `Am` · `4/4`, `6/8` (`68–102 BPM`) | Frets `0–5` · `B7`, `E7`, `A7`, `D7`, `G7`, `Dm`, `Fmaj7` | **`boom_chuck_44`** *(bass pill + treble brick!)* / `blues_shuffle_44` / `ballad_68_lilt` / `folk_pop_44` · **Arpeggio P1**: `gtr_l4_3_p1` (`6/8` ballad) |
| **5** | **Fingerpicking Foundations & Travis Picking** | `C`, `G`, `Am` · `4/4` (`76–98 BPM`) | Frets `0–5` · `C`, `Am`, `Fmaj7`, `G`, `Em`, `D`, `E7` | `half_44` / `folk_du_44` / `campfire_44` / **`reggae_skank_44`** · **Arpeggio P1s**: `gtr_l5_1_p1` (`p–i–m–a`), `gtr_l5_2_p1` (Travis I), `gtr_l5_3_p1` (Travis II) |
| **6** | **Full & Partial Barre Chords (E-Shape & A-Shape CAGED)** | `F`, `D`, `A`, `Dm` · `4/4`, `2/4` (`80–104 BPM`) | Frets `1–7` · `F [133211]`, `Bm [x24432]`, `F#m`, `Bb`, `Gm` | `folk_du_44` / `campfire_44` / `driving_rock_44` / `duple_24` |
| **7** | **Pentatonic & Major Scales, Acoustic Blues & 7th/9th Jazz** | `Am`, `G`, `E`, `C` · `4/4` (`92–108 BPM`) | Frets `0–8` · `E7`, `A7`, `B7`, `Cmaj7`, `Dm7`, `G7`, `Am7`, `Fmaj7` | **`sixteenth_groove_44`** *(92 BPM)* / `driving_rock_44` *(P3 `campfire_44`)* / `blues_shuffle_44` *(12-bar)* / `jazz_swing_44` *(P3 `bossa_44`)* |
| **8** | **Up-the-Neck Soloing (Frets 5–12), Slash Basslines & Etudes** | `C`, `G`, `D`, `E` · `4/4`, `3/4` (`86–108 BPM`) | **Frets `5–12`** (`A3–E5`) · `D/F#`, `G/B`, `C/G`, `Em/D`, `B/D#` | `half_44` / **`boom_chuck_du_44`** / **`waltz_boom_chuck_34`** / `folk_pop_44` · **Arpeggio P1**: `gtr_l8_4_p1` (Pedal-point) |
| **9** | **Acoustic Chord-Melody, Bossa Nova & Concert Capstones** | `C`, `Bb`, `D`, `G` · `4/4`, `6/8` (`78–114 BPM`) | Full **`0–12`** neck (`E2–E5`) · `Bbmaj7`, `Gm7`, `Cm7`, `Dm7b5`, `Gmaj7` | **`sixteenth_groove_44`** *(80 BPM)* / **`bossa_44`** / `ballad_68_lilt` / `driving_rock_44` *(P3 `campfire_44`)* |

#### Progressive Guitar Strumming Pattern Catalog (`GUITAR_STRUM_PATTERNS` — `19` Distinct Part 2 Patterns)

| Pattern ID | Display Name | Notation | Meter | Acoustic Guitar Technique & Feel |
| :--- | :--- | :--- | :---: | :--- |
| `whole_44` | **Whole-Note Down** | `D - - -` | `4/4` | Full 4/5/6-string down-strum letting resonance bloom across the measure |
| `half_44` | **Half-Note Pulse** | `D - D -` | `4/4` | Beats 1 & 3 down-strums for clean cowboy-chord & slash-bass transitions |
| `quarter_44` | **Quarter-Note Drive** | `D D D D` | `4/4` | Even 4-beat down-strums building muted-bass pick aim |
| `eighth_du_44` | **Basic 8th Down-Up** | `D U D U D U D U` | `4/4` | Continuous pendulum strumming (down on numbers, crisp up on every `&`) |
| `folk_du_44` | **Folk Down-Up** | `D - D - D - D U` | `4/4` | Classic folk downbeats with a lifted up-strum pickup on `&` of beat 4 |
| `folk_pop_44` | **Folk-Pop Groove** | `D - D U D - D U` | `4/4` | Unplugged acoustic pop bounce (`pop_sync_44` alias) |
| `campfire_44` | **Campfire Strum** | `D - D U - U D U` | `4/4` | Iconic syncopated campfire groove (`island_44` alias) — ghost beat-3 air-strum |
| `boom_chuck_44` | **Boom-Chuck Bass-Strum** | `B D B' D` | `4/4` | Single root/alt bass plucks (`playStyle:"arpeggio"`, beats 1 & 3) + treble down bricks (2 & 4) |
| `boom_chuck_du_44` | **Boom-Chuck Down-Up** | `B D U B' D U` | `4/4` | Alternating bass plucks paired with lively down-up treble strums (`D/F#` walk-downs) |
| `waltz_34` / `waltz_gentle_34` | **Waltz 3/4** / **Gentle Hymn** | `D D U` / `D - U` | `3/4` | Triple-meter acoustic sway with strong beat 1 and lifted beat-3 up-strum |
| `waltz_boom_chuck_34` | **Waltz Boom-Chuck** | `B D U` | `3/4` | Country-folk `3/4` root bass pluck (`playStyle:"arpeggio"`) + treble down-up bricks |
| `duple_24` | **2/4 Folk Drive** | `D - D U` | `2/4` | Spirited `2/4` acoustic march with upbeat `&` of 2 up-strum |
| `ballad_68` / `ballad_68_lilt` | **6/8 Ballad Pulse** / **Sway** | `D - - D - -` / `D - U D - U` | `6/8` | Rolling compound `6/8` ballad sway across dotted-quarter pulses |
| `reggae_skank_44` | **Reggae / Ska Up-Strum** | `- U - U - U - U` | `4/4` | Syncopated off-beat up-strums on every `&` with crisp between-beat muting |
| `driving_rock_44` | **Driving 8th Groove** | `D U D - D U D U` | `4/4` | Driving acoustic rock-folk 8th-note down-up propulsion |
| `sixteenth_groove_44` | **16th-Note Acoustic Groove** | `D - - U D - U - D - - U D - U -` | `4/4` | Dotted-8th + 16th up-strum anticipation (`<= 96 BPM`, `>= 156 ms` spacing) |
| `blues_shuffle_44` | **Swung Blues Shuffle** | `D - D U D - D U` | `4/4` | Triplet-swung acoustic blues shuffle (`0, 1, 1.67, 2, 3, 3.67`) |
| `jazz_swing_44` / `jazz_four_44` | **Jazz Swing Comp** / **4-Beat** | `D - D U D - D U` / `D D D D` | `4/4` | Swung lounge comping & acoustic four-to-the-bar jazz rhythm |
| `bossa_44` | **Bossa Nova Clave** | `D - - U - U D -` | `4/4` | Syncopated Brazilian bossa nova clave with floating off-beat up-strums |

---

[↑ Section Hub](./README.md) · [← Conventions & Arranger](./conventions-and-arranger.md) · [Detailed 36-Lesson Blueprint →](./syllabus-36-lessons.md)
