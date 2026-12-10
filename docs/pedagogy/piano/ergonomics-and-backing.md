> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Piano Pedagogy](./README.md)

# 61-Key Piano Pedagogy — Ergonomics, Progression Matrix & Headphone Backing

## 2. Ergonomic Progression on a 61-Key Keyboard (`MIDI 36..96`, `C2..C7`)

Our target instrument spans **61 keys** (`5 full octaves`), calibrated across keys `#1` (`C2`, `MIDI 36`, `65.41 Hz`) through `#61` (`C7`, `MIDI 96`, `2093.00 Hz`) with **Middle `C4` (`MIDI 60`)** at Key `#25` (White Key `#15`).

### 2.1 Register Expansion Envelope Across Levels 1–9

```
61-Key Keyboard Span: C2 (36) ──────────────────────── Middle C4 (60) ──────────────────────── C7 (96)
Lv 1 (RH Foundation):                                  [C4 ── G4] (60..67)
Lv 2 (Bimanual C5):                    [C3 ── G3]      [C4 ── G4] (48..67)
Lv 3 (Primary Comping):             [A2 ─── G3]        [C4 ──── C5] (45..72)
Lv 4 (Shifts & 1-#/1-b):          [G2 ───── A3]       [B3 ────── E5] (43..76)
Lv 5 (Inversions/Slash):        [F#2 ────── B3]      [A3 ──────── G5] (42..79)
Lv 6 (Alberti & Agility):      [E2 ──────── C4]      [A3 ────────── A5] (40..81)
Lv 7 (7ths & Blues/Soul):     [D2 ───────── C4]     [G3 ──────────── C6] (38..84)
Lv 8 (Romantic/Modulation):  [C2 ────────── D4]     [G3 ────────────── E6] (36..88)
Lv 9 (Virtuoso 61-Key Span): [C2 ────────── E4]     [G3 ────────────────── C7] (36..96)
```

### 2.2 Acoustic Low-Interval Limit (LIL) & 61-Key Voicing Rules
1. **Never place close-position 3-note triads below `A2` (`MIDI 45`)** (ideally keep LH block triads in `C3..C4`, `MIDI 48..60`): Below `C3` (`130.81 Hz`), major/minor thirds (`3–4 semitones`) generate strong acoustic beating and clash with the headphone backing bass.
2. **Low Bass Octave (`C2..B2`, `MIDI 36..47`) Usage**:
   - **Levels 1–2**: Unused (keeps beginners centered in the visual sweet spot around Middle `C4` without extreme ledger lines).
   - **Levels 3–5**: Single bass root notes (`F2=41`, `F#2=42`, `G2=43`, `A2=45`, `B2=47`) or root–fifth open dyads (`G2–D3`, `A2–E3`), matching `wise_men_say` and `d_major_groove` in `js/songs/library.js`.
   - **Levels 6–9**: Single roots (`C2=36..B2=47`), broken octave–fifth–octave arpeggios (`C2–G2–C3` with `5-2-1` fingering), or broken Romantic tenths (`C2 -> G2 -> E3`).
3. **Upper Treble Octave (`C6..C7`, `MIDI 84..96`) Usage**:
   - Reserved for **Levels 7–9** climax bell tones, cascading arpeggio peaks, and concert endings so standard Levels 1–6 pieces read cleanly on the treble staff with minimal ledger lines (`A3..A5`, `MIDI 57..81`).

### 2.3 Biomechanical & `PianoFingeringEngine` Invariants
All curriculum parts pass through `PianoFingeringEngine` (`js/engine/fingering.js`) and MUST satisfy these strict pedagogical invariants:
- **Canonical 5-Finger Color & Label Scheme**:
  - `1` (`"T"` Thumb): `#48A870` (Emerald Sage)
  - `2` (`"1"` Index): `#F0C830` (Warm Amber-Gold)
  - `3` (`"2"` Middle): `#6848F8` (Royal Violet)
  - `4` (`"3"` Ring): `#4090F8` (Cerulean Blue)
  - `5` (`"4"` Pinky): `#E86078` (Coral Rose)
- **Simultaneous Intra-Hand Chord Ordering (Non-Negotiable)**:
  - Never assign the same finger to two distinct simultaneous pitches in the same hand.
  - **Right Hand** ascending pitches (`p0 < p1 < ...`) strictly map to **increasing** fingers (`f0 < f1 < ...`):
    - Dyads: `3rd` = `1-3` (or `2-4` / `3-5`); `5th` = `1-5`; `6th` = `1-5` (or `1-4`).
    - Root Triad (`C4-E4-G4`): `1-3-5`
    - 1st Inversion Triad (`E4-G4-C5`): `1-2-5`
    - 2nd Inversion Triad (`G4-C5-E5`): `1-3-5`
    - 4-Note 7th Chord (`C4-E4-G4-B4`): `1-2-3-5` (or `1-2-4-5` depending on black/white geometry).
  - **Left Hand** ascending pitches (`p0 < p1 < ...`) strictly map to **decreasing** fingers (`f0 > f1 > ...`):
    - Dyads: `5th` (`C3-G3`) = `5-1`; `3rd` (`C3-E3`) = `5-3` or `3-1`; `6th` (`B2-G3`) = `5-1`.
    - Root Triad (`C3-E3-G3`): `5-3-1`
    - 1st Inversion Triad (`E3-G3-C4`): `5-3-1`
    - 2nd Inversion Triad (`G2-C3-E3` / `G3-C4-E4`): `5-2-1`
    - 4-Note 7th Chord (`C3-E3-G3-B3`): `5-3-2-1` (or `5-4-2-1`).
- **Chopin's Terrain Rule (Black-Key Ergonomics)**:
  - Avoid placing Thumb (`1`) on black keys (`F#`, `C#`, `G#`, `Bb`, `Eb`) during scalar melodies; favor passing `1` onto an adjacent white key (`E4 -> F#4 -> G4` or `A4 -> Bb4 -> C5` using `1-2-3` or `1-2-3-1-2-3-4`).
- **Grid & Articulation Precision**:
  - Every `time >= 0.0` aligns exact beat/subdivision multiples from `t = 0.0s` (Measure `0`, Beat `1`).
  - Every `duration = gridDurationSec - 0.025` (`>= 0.15s`), creating a clean `25 ms` articulation release between repeated notes so visual pills and `NoteEvaluator` hit windows never merge.

---

## 3. Progression Matrix: Solo, Chords, Coordination, Keys, Rhythms & Backing

| Level | Pedagogical Theme | Keys | Meters & Tempo (BPM) | Rhythmic Vocabulary | Solo Melody Skills (`Part 1`) | Chords & Comping (`Part 2`) | Bimanual Coordination (`Part 3`) | Ideal Headphone `backingStyle` |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Piano Foundations & RH C Position** | `C` | `4/4` · `68–84 BPM` | Whole, half, quarter notes & quarter rests | RH `C4–G4` (`1..5`) steps, repeated-note articulation, first skips (`3rds`) | First harmonic 2-note dyads in RH (`C4+E4` `1-3`, `C4+G4` `1-5`, `B3+G4` `1-5` or `D4+G4` `2-5`) | Single-hand RH mastery (`targetHands: {left:false, right:true}`) locking pulse to headphone pad/click | `warm_pad`, `acoustic_pop` |
| **2** | **Left-Hand Bass & Two-Hand Entry** | `C`, `Am` (white-key) | `4/4`, `3/4` · `72–92 BPM` | Dotted half (`3 beats`), ties across beats, half + quarter patterns | LH `C3–G3` (`5..1`) bass walks + RH `C4–G4` lyrical phrases | LH open 5th (`C3+G3` `5-1`) & 3rd dyads; basic `C`–`G`–`Am`–`F` bass roots | Alternating LH/RH call-and-response → synchronized Beat-1 two-hand attacks (`Ode to Joy` tier) | `warm_pad`, `waltz_chamber`, `acoustic_pop` |
| **3** | **Primary Triads & Comping Grooves** | `C`, `Am` | `4/4`, `3/4` · `80–100 BPM` | Quarter-note comping pulses, half-note bass against quarter chords, broken triad quarters | Expressive `C4–A4` melodies with 4th/5th intervals and phrase breaths | Root-position triads (`C`, `F`, `G`, `Am`), broken-chord patterns, pop four-on-the-floor comping | **Dual Role**: (a) LH block/broken triad + RH melody; (b) LH bass root + RH rhythmic chord comping | `acoustic_pop`, `warm_pad`, `waltz_chamber` |
| **4** | **New Keys (`G`, `F`, `Am`), 8th Notes & Shifts** | `G`, `F`, `Am`, `C` | `4/4`, `3/4`, `2/4` · `84–108 BPM` | Straight eighth notes (`1 & 2 &`), dotted quarter + eighth (`1.. &`), pickup anacrusis | First black keys (`F#4`, `Bb4`), `1-2-3-1-2-3-4-5` thumb-under scale crossings & smooth position shifts | `G`–`C`–`D`–`Em` and `F`–`Bb`–`C`–`Dm` progressions, eighth-note broken chords | Independent RH eighth-note melody over LH half/quarter harmonic accompaniment (*Minuet in G* / *Amazing Grace* tier) | `acoustic_pop`, `classical_strings`, `waltz_chamber` |
| **5** | **Chord Inversions, Slash Chords & Ballads** | `D`, `Em`, `C`, `G` | `4/4`, `6/8` · `66–104 BPM` | Syncopated anticipation (`& of 2` / `dotted-quarter + quarter`), `6/8` compound lilt | Cantabile `D Major` & `E Minor` melodies spanning `A3–G5` (`F#`, `C#`) with wide interval leaps | **1st & 2nd Triad Inversions** (`C -> E-G-C`, `C-E-G -> C-F-A -> B-D-G`) + **Slash Chords** (`D/F#`, `G/B`, `C/E`, `Am/G`) | Stepwise LH basslines under RH syncopated comping & melodic fills (*D-Major Groove* / *Canon in D* tier) | `acoustic_pop`, `warm_pad`, `cinematic_pulse` |
| **6** | **16th-Note Agility & Classical Alberti Bass** | `C`, `G`, `D`, `Am` | `4/4`, `3/4`, `3/8` · `76–116 BPM` | Sixteenth-note groups (`1 e & a`), eighth + two sixteenths, `3/8` classical flow | Classical scalar runs, neighbor-tone turns (`E5-D#5-E5`), crisp staccato vs. legato phrasing | **Alberti Bass** (`low–high–mid–high`, e.g. `C3-G3-E3-G3` `5-1-3-1`) & waltz `bass–chord–chord` | Continuous LH Alberti/arpeggio accompaniment supporting independent RH classical themes (*Für Elise* tier) | `classical_strings`, `waltz_chamber` |
| **7** | **Minor Scales, 7th Chords & Soul/Blues** | `Am`, `Dm`, `Em`, `F`, `G` | `4/4`, `12/8` (or `6/8`) · `78–112 BPM` | Charleston syncopation (dotted quarter + eighth rest/tie), blues triplet/compound groove | Harmonic minor (`G#`, `C#`), natural minor arpeggios, & minor-pentatonic/blues solo riffs (`Bb`/`Eb` blue notes) | **4-Note & Shell 7th Chords** (`Cmaj7`, `Dm7`, `G7`, `Am7`, `Fmaj7`, `E7`), `ii7–V7–Imaj7` guide-tone voice leading (`3rd` & `7th`) | LH groove basslines (root–5th–b7th) against RH syncopated 7th shell chords & blues solo responses | `jazz_brushes`, `acoustic_pop`, `cinematic_pulse` |
| **8** | **Expressive Polyphony, Modulations & Romanticism** | `Bb`, `Eb`, `Bm`, `D`, `Gm` | `6/8`, `3/4`, `4/4` · `63–108 BPM` | Sweeping `6/8` arpeggios, two-voice counterpoint rhythms, expressive phrase cadences | Lyric melodies in 2-flat/2-sharp keys (`Bb`, `Eb`, `F#`, `C#`), inner-voice harmony below top melody | Wide **Octave/Fifth/Tenth LH Arpeggios** (`D3-A3-F#4` / `G2-D3-B3`), secondary dominants (`C#7 -> F#m`, `B7 -> Em`), pivot modulations | Sweeping LH multi-octave arpeggios + expressive RH chord-melody voicing (*Wise Men Say* full arrangement tier) | `classical_strings`, `waltz_chamber`, `cinematic_pulse` |
| **9** | **Virtuoso Mastery: Extended Jazz & Concert Capstones** | `C`, `Db`/`Fm`, `A`, `Eb`, `Dm` | `4/4`, `3/4`, `6/8` · `88–126 BPM` | Rapid 16th-note scalar/arpeggio cascades, syncopated cross-accents, dramatic concert cadences | 2-to-3 octave scalar & broken-chord runs across `C2..C7`, octave melody reinforcement, concert dynamics | **Extended & Rootless Voicings** (`maj9`, `m9`, `13`, `sus4`, `7b9`, `dim7`, cinematic quartal/add9 stacks) | Full bimanual independence: contrapuntal bass + inner harmonic comping + soaring upper-register lead across the full 61-key span | `cinematic_pulse`, `jazz_brushes`, `classical_strings` |

---

## 4. Headphone Backing-Band Acoustic & Mix Architecture

Because `/Users/ojus/official/piano-app` is engineered for **headphone practice** where:
1. **Song Backing Music (`BackingTrackEngine`) ALWAYS plays** by default during gameplay (`backingAudioEnabled = true`), and
2. **Play-Along Toggle (`#btnPlayAlongToggle` / `referenceAudioEnabled`)** exclusively toggles the **reference piano score notes** ON/OFF,

the Web Audio backing synthesizer and curriculum score voicings must cooperate acoustically so the live piano (played via MIDI or acoustic keyboard + closed-back headphones) sits effortlessly in the center of the mix without muddiness or ear fatigue.

### 4.1 Frequency & Stereo Pocket Rules
1. **Sub & Bass Pocket (`55 Hz – 190 Hz`, Dead Center Pan `0.0`)**:
   - Backing bass plays warm low-passed triangle/sine-fundamental notes on chord roots, fifths, and **explicit slash-chord bass notes** (`D/F#` → `F#2`, `G/B` → `B2`, `C/E` → `E2`).
   - *Curriculum Rule*: Keep beginner/intermediate piano LH triads at `>= C3` (`130.8 Hz`) so piano thirds never collide with the backing bass fundamental.
2. **Piano Clarity Pocket (`220 Hz – 1.4 kHz`) & Wide Stereo Pad (`Pan ±0.45..0.65`)**:
   - Sustained synth/string pads easily mask Middle `C4–C5` (`261–523 Hz`). Keep pad oscillators high-passed above `150 Hz`, gently low-pass filtered (`900–1400 Hz` warm roll-off), and stereo-spread left/right so the center image belongs strictly to the user's piano.
3. **Fatigue-Free Studio Percussion (`Felt Kick` + `Soft Brush/Shaker`)**:
   - Avoid sharp `1.5–3.5 kHz` snare transients that compete with piano hammer attacks or bleed out of headphones into the acoustic microphone (`52 Hz` HPF + `CalibratedPolyphonicDetector`). Use soft felt low-end thumps (`65–95 Hz`) and gentle filtered noise brushes (`3.5–7 kHz` at low gain).
4. **Count-In & Wait-Mode Continuity**:
   - During pre-roll count-in measures (`currentTime < 0`), provide a subtle preparatory harmonic breath/pulse so the player feels the tempo and key before Measure `0` Beat `1`.
   - When `Wait` mode freezes at an unplayed chord (`isWaiting === true`), release active backing oscillators cleanly (`~30 ms` ramp) so zero hanging drones persist while the student studies finger placement.

### 4.2 Backing Style Catalog (`song.backingStyle`)

| `backingStyle` ID | Sonic Palette & Groove | Ideal Meter & Tempo | Primary Curriculum Levels |
| :--- | :--- | :--- | :--- |
| `"warm_pad"` | Lush analog-warm detuned stereo pad + gentle root/fifth sub-bass breath, minimal percussion | `4/4`, `3/4`, `6/8` · `64–88 BPM` | **Levels 1, 2, 3, 5** (calm foundational focus & lyrical ballads) |
| `"acoustic_pop"` | Warm studio bass + soft felt kick on beats `1`/`3` + light brush shaker on `8ths` + airy triad pad | `4/4`, `6/8` · `76–108 BPM` | **Levels 1, 2, 3, 4, 5, 7** (chord comping, pop progressions, slash chords) |
| `"classical_strings"` | Chamber cello/contrabass pizzicato-arco bass + warm legato string ensemble pad (no drum kit) | `4/4`, `2/4`, `3/8`, `6/8` · `70–120 BPM` | **Levels 4, 6, 8, 9** (Alberti bass, classical etudes, Romantic polyphony) |
| `"waltz_chamber"` | Triple-meter `1 - 2 - 3` warm bass on Beat `1` + gentle chamber string/harp swells on Beats `2–3` | `3/4`, `3/8` · `78–116 BPM` | **Levels 2, 3, 4, 6, 8** (minuets, waltzes, romantic triple-meter pieces) |
| `"jazz_brushes"` | Walking/two-feel upright bass + warm Rhodes/velvet pad + swung ride/brush hi-hat on `2 & 4` | `4/4`, `6/8`/`12/8` · `76–112 BPM` | **Levels 7, 9** (`ii7–V7–Imaj7` shells, blues/soul grooves, extended 9ths/13ths) |
| `"cinematic_pulse"` | Deep evolving sub-bass pedal + rhythmic muted arpeggio pulse + wide orchestral/synth horizon | `4/4`, `6/8`, `3/4` · `80–126 BPM` | **Levels 5, 7, 8, 9** (epic modulations, capstone performances, modern scores) |

---

---

[↑ Section Hub](./README.md) · [← Piano Pedagogy Hub](./README.md) · [Levels 1–9 Syllabus →](./syllabus-l1-l9.md)
