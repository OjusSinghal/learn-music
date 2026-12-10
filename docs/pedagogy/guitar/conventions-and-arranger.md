> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Guitar Pedagogy](./README.md)

# Acoustic Guitar — Conventions, Barre Schema & Universal Arranger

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

---

[↑ Section Hub](./README.md) · [← Guitar Pedagogy Hub](./README.md) · [Syllabus Overview →](./syllabus-overview.md)
