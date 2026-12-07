# Acoustic Guitar Levels 1–9 Conservatory Curriculum, Conventions & Universal Arrangement Architecture

> **Scope & Purpose**: Complete engineering and pedagogical specification for the **6-string Steel-String Acoustic Guitar** (`E2–A2–D3–G3–B3–E4`, frets `0..12`, `MIDI 40..76`) conservatory curriculum (`36` lessons · `108` playable parts · `11,702` notes · `1,903` continuous strum bricks [`1,335` down / `568` up], `gtr_*` IDs), coordinate & chord-voicing / how-to guide library (`js/guitar/chords.js`), universal Piano-to-Guitar dual-lane song arranger (`js/guitar/arranger.js`), continuous strum-brick tab canvas (`js/guitar/renderer.js`), paused Chord How-To Popover (`#chordHelpPopover`), steel-string acoustic synthesizer (`js/audio/guitar_synth.js`), and evaluator/gamification integration.

---

## 1. Tuning, Coordinate, Barre & Finger Color Conventions (`js/guitar/chords.js`)

Standard linear **6-String Steel-String Acoustic Guitar** tuning spanning **12 frets** (**3 full octaves**: `E2 [MIDI 40, 82.41 Hz]` through `E5 [MIDI 76, 659.25 Hz]`):

### 1.1 Exact String Indexing Table (Zero Inversion Bugs)

| Tab String Index (`string`) | Position on 6-Line Tab & Studio Fretboard | String # | String Name | Open MIDI | Frequency (Hz) | Light-Gauge Steel / Bronze | Chord Diagram Index (`EADGBE`) | Data Trainer Player's-View Row |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :--- |
| **`0`** | Top line (1st string, thinnest) | **1** | **E4** | `64` | `329.63` | `.012"` Plain Steel | **`5`** (rightmost) | Row `6` (bottom — floor side) |
| **`1`** | 2nd line | **2** | **B3** | `59` | `246.94` | `.016"` Plain Steel | **`4`** | Row `5` |
| **`2`** | 3rd line | **3** | **G3** | `55` | `196.00` | `.024"w` Wound Bronze | **`3`** | Row `4` |
| **`3`** | 4th line | **4** | **D3** | `50` | `146.83` | `.032"w` Wound Bronze | **`2`** | Row `3` |
| **`4`** | 5th line | **5** | **A2** | `45` | `110.00` | `.042"w` Wound Bronze | **`1`** | Row `2` |
| **`5`** | Bottom line (6th string, thickest) | **6** | **E2** | `40` | `82.41` | `.053"w` Wound Bronze | **`0`** (leftmost) | Row `1` (top — chin side) |

### 1.2 Three Explicit Coordinate Systems & Mandatory Conversion Helpers

1. **Tab / Canvas / Fretboard Coordinate Order (`GUITAR_STRINGS`, index `0..5`)**:
   - `string: 0` = Top tab line **E4 (`64`)** … `string: 5` = Bottom tab line **E2 (`40`)**.
   - Used in `GuitarTabRenderer` (6-line scrolling tab canvas), `GuitarFretboard` (interactive `6 × 12` fretboard dock), `GuitarArranger`, `GUITAR_CURRICULUM` notes, and `targetNotes[].string` in `guitar_curriculum.js`.
2. **Chord Diagram Order (`EADGBE_OPEN_MIDIS = [40, 45, 50, 55, 59, 64]`, index `0..5`)**:
   - Traditional guitar chord box left-to-right `[E2, A2, D3, G3, B3, E4]`, where:
     - **`-1`** = muted / unplayed string (`X`, strictly omitted from sounding chord notes!),
     - **`0`** = open string (`O`),
     - **`1..12`** = fretted position.
   - **Mandatory Conversion Helpers** (exported from `js/guitar/chords.js`, eliminating off-by-one or inversion bugs):
     ```js
     export const GUITAR_MAX_FRET = 12;
     export const GUITAR_MIN_MIDI = 40; // E2 (open 6th string)
     export const GUITAR_MAX_MIDI = 76; // E5 (1st string E4 fret 12)
     export const EADGBE_OPEN_MIDIS = [40, 45, 50, 55, 59, 64];
     export const EADGBE_STRING_NAMES = ["E", "A", "D", "G", "B", "e"];

     export function eadgbeToTabOrder(arr) {
       if (!Array.isArray(arr) || arr.length < 6) return [-1, -1, -1, -1, -1, -1];
       return [arr[5], arr[4], arr[3], arr[2], arr[1], arr[0]];
     }
     export function tabOrderToEadgbe(arr) {
       if (!Array.isArray(arr) || arr.length < 6) return [-1, -1, -1, -1, -1, -1];
       return [arr[5], arr[4], arr[3], arr[2], arr[1], arr[0]];
     }
     export function eadgbeIndexToTabString(eadgbeIdx) { return 5 - eadgbeIdx; }
     export function tabStringToEadgbeIndex(stringIndex) { return 5 - stringIndex; }
     export function getMidiForStringFret(stringIndex, fret) {
       const s = GUITAR_STRINGS[stringIndex];
       return (!s || fret < 0) ? null : s.openMidi + fret;
     }
     ```
3. **Player's View for Data Trainer Mini Diagram ONLY (`GUITAR_PLAYER_VIEW_STRINGS`)**:
   - In `SoundCollectionTrainer` (`renderMiniGuitarDiagram`), strings render in **Player's View** as you hold the guitar and look down: **`E2` (thickest, chin side) on the top row** → `A2` → `D3` → `G3` → `B3` → **`E4` (thinnest, floor side) on the bottom row**, matching written instructions ("top Low E string closest to your chin" / "bottom High E string closest to the floor") and making down-strums sweep top-to-bottom.
   - Definition: `const GUITAR_PLAYER_VIEW_STRINGS = [...GUITAR_TAB_STRINGS].reverse();` (where row `0` = `chordIndex 0 / tabIndex 5 [E2]`, …, row `5` = `chordIndex 5 / tabIndex 0 [E4]`).
   - Studio `GuitarTabRenderer` and bottom-dock `GuitarFretboard` ALWAYS keep standard tab order (`0 = E4` top .. `5 = E2` bottom).

### 1.3 Canonical 5-Finger Palette (`GUITAR_FINGER_PALETTE`)

100% identical to Piano `FINGER_PALETTE` (`js/engine/fingering.js`) and `UKULELE_FINGER_PALETTE` (`js/ukulele/chords.js`) — **zero neon green, zero harsh red hexes**:

| Finger Value | Label | Name | `primary` | `light` | `dark` | `text` |
| :---: | :---: | :--- | :---: | :---: | :---: | :---: |
| **`0`** | `"O"` | Open | `#48A870` | `#74C695` | `#2F8554` | `#FFFFFF` |
| **`1`** | `"1"` | Index (also Barre) | `#F0C830` | `#F8E080` | `#C89D14` | `#FFFFFF` |
| **`2`** | `"2"` | Middle | `#6848F8` | `#B0A0F8` | `#4C2FD9` | `#FFFFFF` |
| **`3`** | `"3"` | Ring | `#4090F8` | `#98D8F8` | `#256EE0` | `#FFFFFF` |
| **`4`** | `"4"` | Pinky | `#E86078` | `#F0A8B8` | `#C93B56` | `#FFFFFF` |
| *Muted (`-1`)* | `"X"` | Muted / Skip | `#64748B` | `#94A3B8` | `#475569` | `#CBD5E1` |

### 1.4 Barre, Muted-String & Chord Record Schema (`GUITAR_CHORD_SHAPES`)

Because guitar chords span 4, 5, or 6 strings and rely heavily on full and partial index barres, every chord record built by `_buildChordRecord()` carries explicit **barre span** and **bass/mute metadata**:

```js
{
  symbol: "F",
  canonicalSymbol: "F",
  rootPc: 5,
  quality: "maj",
  fretsEADGBE:   [1, 3, 3, 2, 1, 1],       // -1 = muted (X), 0 = open (O), 1..12 = fret
  fingersEADGBE: [1, 3, 4, 2, 1, 1],       // -1 = muted, 0 = open, 1..4 = fretting finger
  fretsTab:      [1, 1, 2, 3, 3, 1],       // eadgbeToTabOrder(fretsEADGBE)
  fingersTab:    [1, 1, 2, 4, 3, 1],       // eadgbeToTabOrder(fingersEADGBE)
  pitchesEADGBE: [41, 48, 53, 57, 60, 65], // null on muted (-1) strings
  pitchesTab:    [65, 60, 57, 53, 48, 41],
  mutedStrings:  [],                       // EADGBE indices with fret === -1 (e.g. [0] for Am/C, [0,1] for D/Dm)
  bassStringIdx: 0,                        // Lowest sounding EADGBE index (0=E2, 1=A2, 2=D3)
  soundingCount: 6,                        // 4, 5, or 6 strings
  barre: {                                 // null if non-barre
    fret: 1,
    finger: 1,
    fromString: 0,                         // EADGBE start index (0=full 6-str, 1=A-shape 5-str, 2=4-str, 4=2-str)
    toString: 5,                           // EADGBE end index (usually 5 = High E)
    fromTabString: 5,                      // eadgbeIndexToTabString(fromString)
    toTabString: 0                         // eadgbeIndexToTabString(toString)
  },
  baseFret: 1,                             // maxPos > 4 ? minPos : 1
  difficulty: 3                            // 1 (open easy) .. 4 (upper barre/jazz)
}
```

#### Reference Essential Acoustic Guitar Voicings (`RAW_GUITAR_CHORD_SHAPES` Core Set)

`js/guitar/chords.js` registers all 12 roots across major, minor, `7`, `maj7`, `m7`, `sus2`, `sus4`, `add9`, `5` (power), `dim`, `dim7`, `aug`, `6`, `m6`, `9`, `m7b5` (plus enharmonic synonyms `Db/C#`, `Eb/D#`, `Gb/F#`, `Ab/G#`, `Bb/A#`, idiomatic acoustic slash voicings, and algorithmic fallback `voiceGuitarChord()`):

| Chord | `[E2,A2,D3,G3,B3,E4]` | Fingers | Strings | Barre Metadata | Sounding MIDI Pitches |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **`Em`** | `[0, 2, 2, 0, 0, 0]` | `[0, 2, 3, 0, 0, 0]` | 6 | `null` | `40, 47, 52, 55, 59, 64` |
| **`Em7`** | `[0, 2, 0, 0, 0, 0]` | `[0, 2, 0, 0, 0, 0]` | 6 | `null` | `40, 47, 50, 55, 59, 64` |
| **`E`** | `[0, 2, 2, 1, 0, 0]` | `[0, 2, 3, 1, 0, 0]` | 6 | `null` | `40, 47, 52, 56, 59, 64` |
| **`E7`** | `[0, 2, 0, 1, 0, 0]` | `[0, 2, 0, 1, 0, 0]` | 6 | `null` | `40, 47, 50, 56, 59, 64` |
| **`Asus2`** | `[-1, 0, 2, 2, 0, 0]` | `[-1, 0, 2, 3, 0, 0]` | 5 | `null` | `45, 52, 57, 59, 64` |
| **`Am`** | `[-1, 0, 2, 2, 1, 0]` | `[-1, 0, 2, 3, 1, 0]` | 5 | `null` | `45, 52, 57, 60, 64` |
| **`Am7`** | `[-1, 0, 2, 0, 1, 0]` | `[-1, 0, 2, 0, 1, 0]` | 5 | `null` | `45, 52, 55, 60, 64` |
| **`A`** | `[-1, 0, 2, 2, 2, 0]` | `[-1, 0, 1, 2, 3, 0]` | 5 | `null` | `45, 52, 57, 61, 64` |
| **`A7`** | `[-1, 0, 2, 0, 2, 0]` | `[-1, 0, 2, 0, 3, 0]` | 5 | `null` | `45, 52, 55, 61, 64` |
| **`C`** | `[-1, 3, 2, 0, 1, 0]` | `[-1, 3, 2, 0, 1, 0]` | 5 | `null` | `48, 52, 55, 60, 64` |
| **`Cmaj7`** | `[-1, 3, 2, 0, 0, 0]` | `[-1, 3, 2, 0, 0, 0]` | 5 | `null` | `48, 52, 55, 59, 64` |
| **`Cadd9`** | `[-1, 3, 2, 0, 3, 3]` | `[-1, 2, 1, 0, 3, 4]` | 5 | `null` | `48, 52, 55, 62, 67` |
| **`G`** | `[3, 2, 0, 0, 0, 3]` | `[2, 1, 0, 0, 0, 3]` | 6 | `null` | `43, 47, 50, 55, 59, 67` |
| **`G6`** | `[3, 2, 0, 0, 0, 0]` | `[2, 1, 0, 0, 0, 0]` | 6 | `null` | `43, 47, 50, 55, 59, 64` |
| **`G7`** | `[3, 2, 0, 0, 0, 1]` | `[3, 2, 0, 0, 0, 1]` | 6 | `null` | `43, 47, 50, 55, 59, 65` |
| **`Gmaj7`** | `[3, 2, 0, 0, 0, 2]` | `[3, 1, 0, 0, 0, 2]` | 6 | `null` | `43, 47, 50, 55, 59, 66` |
| **`D`** | `[-1, -1, 0, 2, 3, 2]` | `[-1, -1, 0, 1, 3, 2]` | 4 | `null` | `50, 57, 62, 66` |
| **`Dm`** | `[-1, -1, 0, 2, 3, 1]` | `[-1, -1, 0, 2, 3, 1]` | 4 | `null` | `50, 57, 62, 65` |
| **`D7`** | `[-1, -1, 0, 2, 1, 2]` | `[-1, -1, 0, 2, 1, 3]` | 4 | `null` | `50, 57, 60, 66` |
| **`Dm7`** | `[-1, -1, 0, 2, 1, 1]` | `[-1, -1, 0, 2, 1, 1]` | 4 | `{ fret: 1, finger: 1, fromString: 4, toString: 5 }` | `50, 57, 60, 65` |
| **`Dsus2`** | `[-1, -1, 0, 2, 3, 0]` | `[-1, -1, 0, 1, 3, 0]` | 4 | `null` | `50, 57, 62, 64` |
| **`Dsus4`** | `[-1, -1, 0, 2, 3, 3]` | `[-1, -1, 0, 1, 3, 4]` | 4 | `null` | `50, 57, 62, 67` |
| **`Fmaj7`** | `[-1, -1, 3, 2, 1, 0]` | `[-1, -1, 3, 2, 1, 0]` | 4 | `null` | `53, 57, 60, 64` |
| **`F`** | `[1, 3, 3, 2, 1, 1]` | `[1, 3, 4, 2, 1, 1]` | 6 | `{ fret: 1, finger: 1, fromString: 0, toString: 5 }` | `41, 48, 53, 57, 60, 65` |
| **`B7`** | `[-1, 2, 1, 2, 0, 2]` | `[-1, 2, 1, 3, 0, 4]` | 5 | `null` | `47, 51, 57, 59, 66` |
| **`Bm`** | `[-1, 2, 4, 4, 3, 2]` | `[-1, 1, 3, 4, 2, 1]` | 5 | `{ fret: 2, finger: 1, fromString: 1, toString: 5 }` | `47, 54, 59, 62, 66` |
| **`F#m`** | `[2, 4, 4, 2, 2, 2]` | `[1, 3, 4, 1, 1, 1]` | 6 | `{ fret: 2, finger: 1, fromString: 0, toString: 5 }` | `42, 49, 54, 57, 61, 66` |
| **`Bb`** | `[-1, 1, 3, 3, 3, 1]` | `[-1, 1, 2, 3, 4, 1]` | 5 | `{ fret: 1, finger: 1, fromString: 1, toString: 5 }` | `46, 53, 58, 62, 65` |
| **`Gm`** | `[3, 5, 5, 3, 3, 3]` | `[1, 3, 4, 1, 1, 1]` | 6 | `{ fret: 3, finger: 1, fromString: 0, toString: 5 }` | `43, 50, 55, 58, 62, 67` |
| **`Cm`** | `[-1, 3, 5, 5, 4, 3]` | `[-1, 1, 3, 4, 2, 1]` | 5 | `{ fret: 3, finger: 1, fromString: 1, toString: 5 }` | `48, 55, 60, 63, 67` |
| **`D/F#`** | `[2, 0, 0, 2, 3, 2]` | `[1, 0, 0, 2, 4, 3]` | 6 | `null` | `42, 45, 50, 57, 62, 66` |
| **`G/B`** | `[-1, 2, 0, 0, 3, 3]` | `[-1, 1, 0, 0, 3, 4]` | 5 | `null` | `47, 50, 55, 62, 67` |
| **`C/G`** | `[3, 3, 2, 0, 1, 0]` | `[3, 4, 2, 0, 1, 0]` | 6 | `null` | `43, 48, 52, 55, 60, 64` |
| **`Am/G`** | `[3, 0, 2, 2, 1, 0]` | `[4, 0, 2, 3, 1, 0]` | 6 | `null` | `43, 45, 52, 57, 60, 64` |

- **Algorithmic Fallback Voicer (`voiceGuitarChord(symbol)`)**: When given an arbitrary chord symbol (e.g. `Ebmaj9`, `G#m7b5`, `A7sus4`, `D/C`), searches root-on-6th (6-string), root-on-5th (5-string, `E2 = -1`), and root-on-4th (4-string, `E2 = A2 = -1`) candidate templates within a `<= 4`-fret ergonomic span (`frets 0..12`), enforcing that the lowest sounding string matches `parsed.bassPc`, scoring required chord tones (root, 3rd/sus, 7th/color), open-string resonance, low fret ergonomics, and automatic barre detection (`assignChordFingers`).

---

## 2. Universal Song Arrangement (`js/guitar/arranger.js` — `GuitarArranger`)

Every Piano song (built-in `SONG_LIBRARY`, `songs_data/*.json`, and any imported MIDI, MusicXML, Sheet Music scan, or QuickComposer piece) converts automatically into a dual-lane 6-string Guitar Song JSON (`instrument: "guitar"`, `tuning: "E2-A2-D3-G3-B3-E4"`, `maxFret: 12`) via `GuitarArranger.arrangeSongForGuitar(pianoSong, options)`:

### 2.1 Public API (Exact Mirror of `UkuleleArranger`)
- `arrangeSongForGuitar(pianoSong, options)` (idempotent passthrough when `pianoSong.instrument === "guitar" && !options.forceRearrange`)
- `arrangeMelodyNotes(rawNotes, options)`
- `generateChordTrack(pianoSong, melodyNotes, options)`
- `resolveSimultaneousCollisions(melodyNotes, chordNotes)`
- `verifyGuitarSong(guitarSong)`
- Class facade `GuitarArranger` exposing all 5 static methods.

### 2.2 Dual-Track Architecture & Concert-Pitch 3-Octave Fitting

1. **Melody Track (`lane: "melody"`, `hand: "right"`, `clef: "treble"`)**:
   - Extracts the singing top melodic line from piano treble/right-hand notes (collapsing `<= 55 ms` chords to top voice, maintaining `25 ms` articulation gap and `>= 0.15 s` min duration).
   - **3-Octave Concert-Pitch Fitting (`fitMelodyToGuitarRange`)**: Because 6-string guitar spans `E2 (40) .. E5 (76)` (**3 full octaves**), tests global shifts `[-24, -12, 0, +12]` with sweet-spot band **`sweetLow = 52 (E3) .. sweetHigh = 72 (C5)`** (frets `0..8` on middle/treble strings). Most standard piano melodies fit at **`octaveShift = 0`** (true concert pitch!) or `-12` for high soprano melodies above `E5`, folding any rare outlier cleanly into `[40, 76]`.
   - **6-String 2nd-Order Viterbi DP Fretboard Solver (`arrangeMelodyNotes`)**:
     - Builds up to **`12` candidate `(string, fret, finger, anchor)` states** per note across `string ∈ [0..5]`, pruning high redundant positions (`fret > 8`) when an open/first-position fret (`<= 4`) exists unless `options.minFret >= 4` (upper-neck exercises).
     - **Unary Cost**: Favors resonant open strings (`-1.45` in open position), golden 1-finger-per-fret alignment in 1st position (`fret <= 4 && finger === fret`: `-1.25`), comfortable mid-treble singing strings (`0..3` slightly preferred over muddy high frets on thick wound `E2/A2` above fret 5: `+0.35` penalty when `string >= 4 && fret > 5`), and upper-neck anchor framing `[minFret .. minFret + 4]` when requested.
     - **Pairwise Transition Cost**: Strongly preserves exact `(string, fret, finger)` on repeated pitches (`-0.4` vs `+4.6` shift), scales string-crossing cost across 6 strings (`strDist * 0.45 * phraseWeight`, discouraging wide 3–5 string leaps during fast 8th/16th passages), grants free hand-reposition breaths on open strings, penalizes anchor jumps (`anchorShift * 1.42`) and rapid same-finger hops (`4.2`), and rewards smooth 1-finger-per-fret box sequences (`-0.55`).
     - **Trigram Cost**: Preserves hand-box anchor continuity through intervening open strings (`c1.fret === 0`), penalizes jump-and-snap-back position jitter (`+2.2`), and avoids rapid string zig-zags (`+0.65`).
     - **Intra-Melody Double-Stop Guard**: Guarantees simultaneous melody notes (`|dt| <= 55 ms`) never claim two different frets on the same string.

2. **Chords Track (`lane: "chords"`, `hand: "left"`, `clef: "bass"`)**:
   - Honors explicit `song.chords` (including split bars like `"G → D"` and intentional `""` pickup/solo bars) or runs `inferChordsFromNotes(pianoSong)`.
   - Selects idiomatic, 100% beat-anchored acoustic guitar Down & Up strumming patterns matched to meter, BPM, and `backingStyle` (`ballad_68_lilt`, `waltz_38`, `waltz_34`, `waltz_gentle_34`, `canon_24`, `duple_24`, `ballad_du_44`, `folk_pop_44`, `folk_du_44`, `jazz_swing_44`, `quarter_strum_44`) — generating `3,194` notes and `565` strum bricks (`303` down / `262` up) across the 8 repertoire songs with `0` collisions, emitting structured `song.strumPattern` metadata alongside legacy `song.arrangement.strumPattern` string, plus optional `chordPlayStyle: "arpeggio"` broken-chord picking.
   - Emits notes via `chordToTabNotes()` in physical strum order with `playStyle: "strum"`, `strumDirection: "down" | "up"` (mirrored to `strumDir`), `chordGroupId`, and `chordSymbol`:
     - **`"down"` strum**: `E2(5) → A2(4) → D3(3) → G3(2) → B3(1) → E4(0)` — **strictly skipping `-1` muted strings** (`D/Dm` emit 4 notes, `Am/A/C/B7` emit 5 notes, `Em/E/G/F` emit 6 notes)!
     - **`"up"` strum**: `E4(0) → B3(1) → G3(2) → D3(3) → A2(4) → E2(5)` (also skipping `-1` muted strings).
   - Tags multi-octave doublings (`isOctaveDouble: true` when pitch class already sounded an octave lower inside the same `chordGroupId`, `isUnisonDouble: false` unless two strings share exact MIDI pitch) so `NoteEvaluator` and `GuitarTabRenderer` render continuous active-span strum bricks and score 4/5/6-string strums cleanly.

3. **Zero Same-String Simultaneous Collisions (`resolveSimultaneousCollisions`)**:
   Guarantees **`0` same-string simultaneous different-fret collisions (`|dt| <= 55 ms`)** whenever Melody (`right`) and Chords (`left`) play together:
   1. **Exact-Pitch Alignment**: If melody pitch `m.pitch` already exists in the simultaneous chord voicing (and does not clash with a sibling double-stop), lock `m` onto that exact `(string, fret, finger)` — eliminating redundant left-hand changes!
   2. **Conflict-Free Alternate Relocation**: If `m.string` collides with a simultaneous chord note at a different fret, search `getPlayablePositionsForPitch(m.pitch, 12)` for a string in `[0..5]` free of both chord and sibling-melody conflicts (preferring strings closest to `m.fret` and favoring treble strings `0..2`).
   3. **Targeted Chord-String Trim**: If no conflict-free alternate exists (e.g., passing melody note on `E4` during a 6-string strum), omit **only** the colliding chord string from that beat while preserving the chord's bass root and remaining harmonic voices.

4. **Strict Verification Invariants (`verifyGuitarSong`)**:
   Every arranged song and all `108` curriculum parts MUST pass `verifyGuitarSong(song).valid === true`:
   - `song.instrument === "guitar"`, `song.tuning === "E2-A2-D3-G3-B3-E4"`, `song.maxFret === 12`
   - Every note satisfies: `Number.isInteger(n.string) && n.string >= 0 && n.string <= 5`, `Number.isInteger(n.fret) && n.fret >= 0 && n.fret <= 12`, **`n.pitch === GUITAR_STRINGS[n.string].openMidi + n.fret`** (exact 1:1 physical truth!), `n.fret === 0 ? n.finger === 0 : (n.finger >= 1 && n.finger <= 4)`, `n.fingerColor ∈ GUITAR_FINGER_PALETTE`, `n.lane ∈ {"melody", "chords"}`, `n.hand ∈ {"right", "left"}`, `n.time >= 0`, `n.duration >= 0.1`
   - **Zero simultaneous same-string different-fret collisions (`collisions === 0` within `55 ms`)**
   - `GameEngine.loadSong()` MUST skip `PianoFingeringEngine.ensureSongFingering()` whenever `song.instrument === "guitar"` (just as it does for `"ukulele"` and `"vocal"`).

---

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

### 3.3 Detailed 36-Lesson / 108-Part Syllabus Blueprint

> Every lesson builds `Part 1 (solo)`, `Part 2 (chords)`, and `Part 3 (combined)`. All `chords` arrays span 8 bars (or 12 bars for blues lessons `gtr_l7_lesson_3`) with authentic acoustic guitar progressions.

#### Level 1 — Open Strings & First 2-Finger Shapes (`gtr_level_1`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l1_lesson_1` | **Meet the Six Steel Strings (`E2–E4`)** | `Em` · `4/4` · `62` | `warm_pad` | `Em, Em, Em7, Em7, Em, Em, Em7, Em` | `0–2` | Open Bass-to-Treble Pulse · Whole-Note `Em` & `Em7` Strums · First 6-String Acoustic Resonance |
| `gtr_l1_lesson_2` | **Open-String Fingerstyle Arpeggios** | `Em` · `4/4` · `68` | `classical_strings` | `Em, Em, Asus2, Asus2, Em, Asus2, Em, Em` | `0–2` | Classic `E2–G3–B3–E4` Open Arpeggio · Half-Note `Em ↔ Asus2` 2-Finger Strums · Quiet Dusk Fingerstyle |
| `gtr_l1_lesson_3` | **2-Finger Pivots: `Em`, `Asus2` & `G6`** | `G` · `4/4` · `72` | `acoustic_pop` | `G6, G6, Em, Em, Asus2, Asus2, G6, G6` | `0–3` | Treble String Walking Melody (`G3–E4`) · Steady Quarter-Note Down-Strums · Campfire Morning Groove |
| `gtr_l1_lesson_4` | **Level 1 Showcase: Six-String Sunrise** | `Em` · `4/4` · `76` | `acoustic_pop` | `Em, G6, Asus2, Em, Em, G6, Asus2, Em` | `0–3` | Open & 2nd-Fret Singing Line · Smooth 2-Finger Chord Changes · Level 1 Acoustic Finale |

#### Level 2 — Cowboy Chords & 4/5/6-String Bass Discipline (`gtr_level_2`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l2_lesson_1` | **6-String Power vs. 5-String Control (`E`, `Am`, `A`)** | `Am` · `4/4` · `74` | `acoustic_pop` | `Am, Am, E, E, Am, E, Am, Am` | `0–3` | First-Position `A` Natural Minor Motif · 5-String `Am` (`X` Low E) ↔ 6-String `E` · Midnight Ember Groove |
| `gtr_l2_lesson_2` | **4-String Treble Discipline (`D` & `Dm`)** | `D` · `4/4` · `78` | `warm_pad` | `D, D, A, A, D, G, A, D` | `0–3` | `D` Major First-Position Scale (`D3–F#4`) · 4-String `D` (`X X`) ↔ 5-String `A` ↔ 6-String `G` · Golden Meadow Folk |
| `gtr_l2_lesson_3` | **Open `C` & `G` Major + Folk `D–D–DU` Strum** | `C` · `4/4` · `82` | `acoustic_pop` | `C, C, G, G, Am, Am, G, C` | `0–3` | `C` Major Scale (`C3–E4` Across 4 Strings) · 5-String `C` & 6-String `G` Folk Strum · Riverbend Road |
| `gtr_l2_lesson_4` | **Level 2 Showcase: Full Cowboy Chord Medley** | `C` · `4/4` · `88` | `acoustic_pop` | `C, G, Am, Dm, C, G, Am → G, C` | `0–3` | Lyrical C-Major Acoustic Lead · Complete 4/5/6-String Muted-Bass Discipline · Level 2 Acoustic Capstone |

#### Level 3 — Campfire Strumming Grooves, Anchor Pivots & 3/4 Waltz (`gtr_level_3`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l3_lesson_1` | **The Campfire Strum (`D–DU–UDU`)** | `G` · `4/4` · `84` | `acoustic_pop` | `G, D, Em, C, G, D, C, G` | `0–3` | `G` Major Folk Melody (`G3–G4`) · Syncopated Acoustic Campfire Groove · Four-Chord Anthem |
| `gtr_l3_lesson_2` | **Anchor-Finger Pivots (`G`, `Cadd9`, `Em7`, `D`)** | `G` · `4/4` · `90` | `acoustic_pop` | `G, Cadd9, Em7, D, G, Cadd9, D, G` | `0–3` | Ring-Finger Anchor Melodic Arpeggio · Seamless `G ↔ Cadd9 ↔ D` Pop Strums · Modern Acoustic Unplugged |
| `gtr_l3_lesson_3` | **Acoustic 3/4 Waltz & `Dsus2`/`Dsus4` Colors** | `D` · `3/4` · `88` | `waltz_chamber` | `D, Dsus4, G, A, D, Dsus2, A, D` | `0–4` | Flowing `3/4` Treble Waltz Theme · Suspended-Chord `3/4` Acoustic Strums · Highland Cedar Waltz |
| `gtr_l3_lesson_4` | **Level 3 Showcase: Easy `Fmaj7` Bridge & Syncopation** | `C` · `4/4` · `96` | `acoustic_pop` | `C, G, Am, Fmaj7, C, G, Fmaj7 → G, C` | `0–4` | Syncopated 8th-Note Acoustic Lead · 4-String `Fmaj7` Campfire Groove · Level 3 Campfire Finale |

#### Level 4 — Boom-Chuck Bass-Strum, Dominant 7ths & Minor Storytelling (`gtr_level_4`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l4_lesson_1` | **Alternating-Bass Boom-Chuck (`G`, `C`, `D`)** | `G` · `4/4` · `92` | `acoustic_pop` | `G, G, C, C, D, D, G, G` | `0–4` | Alternating Wound-Bass Walks (`G2–D3`, `C3–G3`) · Country/Folk Bass-Strum Boom-Chuck · Front-Porch Bluegrass |
| `gtr_l4_lesson_2` | **Dominant 7th Tension (`E7`, `A7`, `D7`, `B7`)** | `E` · `4/4` · `88` | `jazz_brushes` | `E, A7, E, B7, A7, E, B7, E` | `0–4` | Blues-Inflected `E` Mixolydian Riff · Crisp 5-String `B7` & `E7/A7` Comping · Crossroads Acoustic Shuffle |
| `gtr_l4_lesson_3` | **6/8 Arpeggiated Acoustic Ballad** | `Em` · `6/8` · `68` | `warm_pad` | `Em, C, G, D, Em, C, B7, Em` | `0–5` | Sweeping `6/8` Cross-String Ballad Melody · Gentle `6/8` Sway Strums · Rain on the Soundboard |
| `gtr_l4_lesson_4` | **Level 4 Showcase: Minor-Key Acoustic Balladeer** | `Am` · `4/4` · `102` | `cinematic_pulse` | `Am, G, Fmaj7, E7, Am, Dm, E7, Am` | `0–5` | Expressive `A` Harmonic/Natural Minor Solo · Dynamic Minor Groove (`E7` Turnaround) · Level 4 Storytelling Finale |

#### Level 5 — Fingerpicking Foundations & Travis Picking (`gtr_level_5`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l5_lesson_1` | **Classical & Folk `p–i–m–a` Rolling Patterns** | `C` · `4/4` · `76` | `classical_strings` | `C, Am, Fmaj7, G, C, Am, Dm, G` | `0–5` | Six-String `p–i–m–a–m–i` Arpeggio Etude · Warm Half-Note Harmonic Cushion · Morning Nylon-to-Steel Prelude |
| `gtr_l5_lesson_2` | **Travis Picking I: Thumb Bass Independence** | `C` · `4/4` · `84` | `acoustic_pop` | `C, C, Am, Am, Fmaj7, G, C, C` | `0–5` | Steady Thumb `A2–D3` + Syncopated `G3/B3/E4` Pinch · Folk Acoustic Strum Bed · Dust in the Sunbeam |
| `gtr_l5_lesson_3` | **Travis Picking II: Alternating `G`, `Em`, `C`, `D`** | `G` · `4/4` · `92` | `acoustic_pop` | `G, Em, C, D, G, Em, C → D, G` | `0–5` | Full 6-String Alternating-Bass Travis Pattern · Crisp Acoustic Driving Groove · Appalachian Trail Fingerpicking |
| `gtr_l5_lesson_4` | **Level 5 Showcase: Acoustic Fingerstyle Artistry** | `Am` · `4/4` · `98` | `warm_pad` | `Am, C, G, Fmaj7, Am, C, E7, Am` | `0–5` | Articulated 8th-Note Melodic Fingerpicking · Lush Syncopated Chords · Level 5 Fingerstyle Capstone |

#### Level 6 — Full & Partial Barre Chords (`E`-Shape & `A`-Shape CAGED) (`gtr_level_6`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l6_lesson_1` | **Conquering the Full 6-String `F` Barre (`133211`)** | `F` · `4/4` · `80` | `acoustic_pop` | `F, C, Dm, Bb, F, C, Bb, F` | `1–5` | `F` Major Closed-Position Scale (`F2–F4`) · Full `F` Barre Transitions & Clean Treble Ring · First-Fret Triumph |
| `gtr_l6_lesson_2` | **5-String `A`-Shape Minor Barre (`Bm [x24432]`)** | `D` · `4/4` · `88` | `acoustic_pop` | `D, A, Bm, G, D, A, Bm → G, D` | `0–5` | `D` Major 2nd-Position Lead (`D3–A4`) · Crisp `Bm` Muted-Low-E Barre Comping · Autumn Timber Groove |
| `gtr_l6_lesson_3` | **Movable E-Shape Minor & Major (`F#m`, `Gm`, `Bb`)** | `A` · `4/4` · `96` | `cinematic_pulse` | `A, E, F#m, D, A, F#m, D → E, A` | `1–7` | Agile 8th-Note A-Major Neck Run · Movable 2nd-Fret `F#m` Driving Rhythm · Steel-String Horizon |
| `gtr_l6_lesson_4` | **Level 6 Showcase: Movable Barre Mastery** | `Dm` · `2/4` · `104` | `acoustic_pop` | `Dm, Bb, F, C, Gm, Dm, A7, Dm` | `1–7` | 3rd-Position `D` Minor Melodic Run · Full `F`, `Bb`, `Gm` Barre Endurance · Level 6 Barre Finale |

#### Level 7 — Pentatonic & Major Scales, Acoustic Blues & 7th/9th Jazz (`gtr_level_7`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8/12 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l7_lesson_1` | **`Em` & `Am` Minor Pentatonic (Box 1 & 2)** | `Am` · `4/4` · `92` | `acoustic_pop` | `Am7, Dm7, Am7, E7, Fmaj7, E7, Am7, Am7` | `0–8` | Box 1 (Frets `5–8`) & Open `Am` Pentatonic Phrases · Soulful `Am7/Dm7` Acoustic Comping · Velvet Unplugged |
| `gtr_l7_lesson_2` | **`G` & `C` Major Pentatonic Melodic Hooks** | `G` · `4/4` · `100` | `acoustic_pop` | `G, Em7, Cadd9, D, G, Bm, Cadd9 → D, G` | `0–7` | Singing Major Pentatonic Cross-String Lines · Crisp Driving Acoustic Strums · Country-Folk Lead Guitar |
| `gtr_l7_lesson_3` | **12-Bar Acoustic Delta & Piedmont Blues** | `E` · `4/4` · `96` | `jazz_brushes` | `E7, A7, E7, E7, A7, A7, E7, E7, B7, A7, E7, B7` *(12 bars)* | `0–7` | Iconic Blues Box Riff + Descending Bass Turnaround · Swung Acoustic Shuffle `E7–A7–B7` · Porchlight Blues |
| `gtr_l7_lesson_4` | **Level 7 Showcase: Acoustic `ii7–V7–Imaj7` Jazz** | `C` · `4/4` · `108` | `jazz_brushes` | `Cmaj7, Am7, Dm7, G7, Em7, A7, Dm7 → G7, Cmaj7` | `0–8` | Chromatic Approach-Tone Jazz Solo · Four-on-the-Floor Swing Comping · Level 7 Jazz Acoustic Capstone |

#### Level 8 — Up-the-Neck Soloing (`Frets 5–12`), Slash Basslines & Etudes (`gtr_level_8`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l8_lesson_1` | **5th–9th Position Fluency (`A` & `C` Shapes)** | `C` · `4/4` · `90` | `classical_strings` | `C, G/B, Am, C/G, F, C/E, Dm7 → G, C` | `5–9` | High-Neck Singing Melody (`C4–C5` at Frets `5–9`) · Smooth Acoustic Walk-Down Chords · Upper-Register Etude |
| `gtr_l8_lesson_2` | **Descending Slash-Chord Voice Leading** | `G` · `4/4` · `86` | `warm_pad` | `G, D/F#, Em, Em/D, C, G/B, Am7 → D, G` | `0–7` | Counterpoint Bass + Treble Line (`G2–F#2–E2–D2`) · Authentic `D/F#` & `G/B` Slash Voicings · Cathedral Walk-Down |
| `gtr_l8_lesson_3` | **Parallel 3rd & 6th Double-Stops (Frets `5–12`)** | `D` · `3/4` · `92` | `waltz_chamber` | `D, A, Bm, G, D, G, A, D` | `5–12` | Harmonized 3rd/6th Double-Stops up to Fret 12 (`E5`) · Expressive `3/4` Acoustic Comping · Alpine Harp-Guitar Waltz |
| `gtr_l8_lesson_4` | **Level 8 Showcase: Open-String Pedal-Point Etude** | `E` · `4/4` · `108` | `cinematic_pulse` | `E, B/D#, C#m, A, E, C#m, A → B, E` | `0–12` | High-Neck Melodies Ringing Against Open `E2/B3/E4` · Lush Movable Drone Voicings · Level 8 Virtuoso Etude |

#### Level 9 — Acoustic Chord-Melody, Bossa Nova & Concert Capstones (`gtr_level_9`)
| Lesson ID | Title | Key · Meter · BPM | `backingStyle` | Chords (8 Bars) | Fret Span | Part 1 (`solo`) / Part 2 (`chords`) / Part 3 (`combined`) |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `gtr_l9_lesson_1` | **Chord-Melody Arranging: Melody on Top Strings** | `C` · `4/4` · `80` | `warm_pad` | `Cmaj7, A7, Dm7, G7, Em7, Am7, Dm7 → G7, Cmaj7` | `0–10` | Expressive Top-String Jazz Ballad Melody · Rich Extended Guitar Voicings · Solo Guitar Chord-Melody Study |
| `gtr_l9_lesson_2` | **Acoustic Bossa Nova Clave in `Bb` Major** | `Bb` · `4/4` · `98` | `jazz_brushes` | `Bbmaj7, Gm7, Cm7, F7, Dm7b5, G7, Cm7 → F7, Bbmaj7` | `1–10` | Syncopated Rio Acoustic Lead (`F3–D5`) · Authentic Bossa Syncopated Comping · Copacabana Six-String |
| `gtr_l9_lesson_3` | **Secondary Dominants & Key-Change Storytelling** | `D` · `6/8` · `78` | `cinematic_pulse` | `D, F#7, Bm, D7, G, Gm, D → A7, D` | `0–12` | Dramatic Modulating Fingerstyle Aria (`D3–E5`) · Flowing `6/8` Dynamic Swells · Starlight Over the Fretboard |
| `gtr_l9_lesson_4` | **Level 9 Concert Capstone: Cathedral of Six Strings** | `G` · `4/4` · `114` | `cinematic_pulse` | `Gmaj7, D/F#, Em7, Cmaj7, Bm, Em7, Am7 → D7, G` | **`0–12`** | Full 3-Octave Concert Lead (`E2` Bass to `E5` Fret 12) · Symphonic Acoustic Groove Finale · **Grand Conservatory Capstone** |

---

## 4. Steel-String Synthesizer, Gamification & Shared Engine Integration

### 4.1 Steel-String Acoustic Guitar Synthesizer (`js/audio/guitar_synth.js`)
Mirrors `UkuleleSynthesizer` / `PianoSynthesizer`'s public API (`playNote`, `playStrum`, `playChord`, `setMuted`, `stopAll`, `getActiveVoiceCount`, shared single `AudioContext`):
- **Metallic Pick / Nail Transient**: `11 ms` bandpassed white/pink noise impulse (`1.8–6.8 kHz`, sharper than nylon's `14 ms` warm thump) scaled by string gauge.
- **Harmonic Synthesis Contour**:
  - Wound bass (`MIDI < 59`): warm steel-bronze harmonic stack with gentle `h1` roll-off below `110 Hz`, strong `h2..h6` shimmer, and long natural sustain (`2.2–4.2 s`).
  - Plain steel (`MIDI >= 59`): bright crisp fundamental + shimmering `h2..h8` partials with `+5¢` `14 ms` tension bloom.
- **Dreadnought Soundbox EQ Chain**: Dual peaking biquads at **`102 Hz` ($A_0$, `Q=4.5, +4 dB`)** and **`192 Hz` ($T(1,1)$, `Q=3.8, +3.5 dB`)** plus mild upper-mid presence shelf (`2800 Hz`) into a `6800 Hz` natural air low-pass.
- **Directional 6-String Strum & Mute-Safe Audition Engine**: `playStrum(notes, dur, "down" | "up", { ignoreMute })` applies authentic **`11 ms/string`** warm bass-to-treble (`E2→E4`) down-strum or brisk brighter treble-to-bass (`E4→E2`) up-strum sweep spacing (`~55 ms` across 6 strings) and subtle stereo spread; `ignoreMute: true` enables paused Chord How-To audition even when Play-Along is muted.
- **Strict Headphone Split**: `setMuted(true)` silences ONLY guide guitar playback while `BackingTrackEngine` (`game.backingAudioEnabled`, default `true`) and metronome clicks always play cleanly.

### 4.2 Isolated Guitar Progress & Conservatory Ranks (`js/gamification/progress.js`)
- Storage key: **`localStorage["music_learner_guitar_progress_v1"]`** (100% isolated from Piano, Ukulele, and Vocal stores).
- **`GUITAR_RANKS`** (6 tiers): *Open-String Novice* (`0 XP`) → *Campfire Strummer* (`500 XP`) → *Folk Balladeer* (`1,500 XP`) → *Fingerstyle Artisan* (`3,200 XP`) → *Fretboard Virtuoso* (`5,800 XP`) → *Acoustic Conservatory Master* (`9,500 XP`).
- **`GUITAR_ACHIEVEMENT_DEFINITIONS`** (8 milestones): *First Six-String Resonance*, *Muted-Bass Discipline*, *Campfire Groove*, *Travis Picker*, *Barre Breaker*, *Pentatonic Explorer*, *Full-Neck Voyager*, *Guitar Conservatory Graduate*.

### 4.3 `NoteEvaluator`, `GuitarTabRenderer`, Paused Chord How-To Popover & `GuitarFretboard` Integration Notes
- **`NoteEvaluator`**:
  - In `"guitar"` mode, skips Piano's pitch-register split heuristic, honors **`125 ms` strum-stagger tolerance** in Flow mode for `playStyle === "strum"` chords, enforces **same-pitch string-position classification** on solo/arpeggio notes when `stringCalibrated && stringConfidence >= 0.78` (for all 5 canonical pairs `45, 50, 55, 59, 64`), evaluates `playStyle === "arpeggio"` (including PIMA rolls, Travis thumb+treble pinches, and Boom-Chuck bass plucks) strictly per pluck without strum stagger grace, and credits multi-octave chord voicings cleanly per `chordGroupId`.
- **`GuitarTabRenderer` (`js/guitar/renderer.js`)**:
  - 6 horizontal steel/bronze-tinted string lines (`0=E4` thinnest `1.2 px` top .. `5=E2` thickest `2.6 px` wound-bronze bottom).
  - **Continuous Active-Span Strum Bricks (`playStyle === "strum"`)**: Solid rounded vertical chord bricks spanning ONLY the active strummed strings (6-string `Em/G/F` covers `0..5`; 5-string `Am/A/C/B7/Bm` covers `0..4` with a crisp slate muted `×` badge on `E2`; 4-string `D/Dm/Fmaj7` & Boom-Chuck treble strums cover `0..3` with muted `×` badges on skipped bass strings), `4–6 px` inter-brick gap, bold auto-scaled chord symbol left-aligned inside, 3–4 soft stacked directional chevron bands matching literal physical hand motion (**`∨` downward** Conservatory Cerulean `#3A8AD8 → #2974C2 → #1E5A9B` for Down-strums bass→treble; **`∧` upward** Slate-Teal-Azure `#3E9BB8 → #2B7E9B → #1E5F78` for Up-strums treble→bass), canonical 4-tier evaluated colors (`#5EB88A/#9FD6B7/#D9B86C/#C97A7E`), Warm Acoustic Ivory `#E2C98A` Wait/Hover/Pin outline, and parabolic ball landing cleanly on `brickTop - ballRadius + 0.5`.
  - **Arpeggio & Melody Distinction**: `playStyle === "arpeggio"` (PIMA rolls, Travis picking, open arpeggios, pedal-point etudes, and Boom-Chuck single root/alt bass plucks) and `"melody"` render exclusively as individual finger-colored circular fret pills (`GUITAR_FINGER_PALETTE`) with delicate dashed arpeggio contour lines — drawn cleanly ON TOP of dimmed (`0.78` alpha) strum bricks in Combined Part 3.
  - **Paused Chord How-To Popover (`#chordHelpPopover`) & Studio Pattern Pill (`#studioStrumPatternPill`)**: While paused (`!game.isPlaying`), hovering (`pointermove`) previews and clicking/tapping (`pointerdown`/`click`, desktop & Android touch parity) pins `#chordHelpPopover` near any brick via `hitTestStrumBrick()` + `getGuitarChordGuide()`, showing a 6-string `E–A–D–G–B–e` SVG chord box (finger-colored dots, open `O`, muted `×`, gold barre bar, directional sweep arrow), plain-English finger & muted-bass instructions, active `strumPattern` chip, and mute-safe **`Hear Strum`** audition synchronized with `#guitarFretboard`.
- **`GuitarFretboard` (`js/guitar/fretboard.js`)**:
  - Interactive `6 × 12` Retina multi-touch fretboard (`pointerdown`/`pointerup` for Browser & Android parity) hosted as sibling `#guitarFretboard` inside `.keyboard-section` alongside `#pianoKeyboard`, `#ukuleleFretboard`, and `#vocalSwaraBoard`, with classic pearloid fret inlay dots at **Frets `3, 5, 7, 9`** and double-dot at **Fret `12`**, suppressing open nut indicators whenever `detectedFret > 0`.
