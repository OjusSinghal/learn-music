> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Ukulele Pedagogy](./README.md)

# Ukulele Levels 1–9 Conservatory Curriculum & Arrangement Architecture

> **Scope & Purpose**: Complete pedagogical, visual, and engineering reference for the standard High-G (`G4–C4–E4–A4`) Ukulele Levels 1–9 conservatory curriculum (`36` lessons · `108` playable parts · `9,160` notes · `1,889` continuous strum bricks [`1,356` down / `533` up]), universal Piano-to-Ukulele song arranger (`js/ukulele/arranger.js`), chord voicing & how-to guide engine (`js/ukulele/chords.js`), continuous strum-brick tab canvas (`js/ukulele/renderer.js`), paused Chord How-To Popover (`#chordHelpPopover`), and acoustic nylon-string synthesizer (`js/audio/ukulele_synth.js`).

---

## 1. Tuning, Coordinate & Finger Color Conventions

Standard re-entrant **High-G Soprano / Concert / Tenor** tuning spanning **12 frets** (`C4 [MIDI 60]` through `A5 [MIDI 81]`):

| Tab String Index | Position on 4-Line Tab | String Name | Open MIDI | Frequency (Hz) | G-C-E-A Chord Diagram Index |
| :---: | :--- | :---: | :---: | :---: | :---: |
| `0` | Top line (1st string) | **A4** | `69` | `440.00` | `3` |
| `1` | 2nd line (2nd string) | **E4** | `64` | `329.63` | `2` |
| `2` | 3rd line (3rd string) | **C4** | `60` | `261.63` | `1` |
| `3` | Bottom line (4th string) | **G4** | `67` | `392.00` | `0` |

- Explicit conversion helpers (`gceaToTabOrder`, `tabOrderToGcea`, `gceaIndexToTabString`, `tabStringToGceaIndex`) eliminate inversion bugs between chord shapes (`[G, C, E, A]`) and tab lanes (`0=A, 1=E, 2=C, 3=G`).
- **Fretting Finger Palette** (exact match to canonical `FINGER_PALETTE`, zero harsh red hexes):
  - `0` (`"O"` Open string): `#48A870` (Conservatory Sage)
  - `1` (`"1"` Index): `#F0C830` (Warm Gold)
  - `2` (`"2"` Middle): `#6848F8` (Royal Indigo)
  - `3` (`"3"` Ring): `#4090F8` (Cerulean Azure)
  - `4` (`"4"` Pinky): `#E86078` (Muted Rose)

---

## 2. Universal Song Arrangement (`js/ukulele/arranger.js`)

Every Piano song (built-in `SONG_LIBRARY`, `songs_data/*.json`, and any imported MIDI, MusicXML, Sheet Music scan, or QuickComposer piece) converts automatically via `UkuleleArranger.arrangeSongForUkulele(pianoSong)`:

1. **Dual-Track Lane & Hand Architecture**:
   - **Melody Track** (`lane: "melody"`, `hand: "right"`, `clef: "treble"`): Extracts the singing top melody line, selects optimal octave transposition into `C4..A5` (`MIDI 60..81`), and runs a **2nd-Order Viterbi DP Fretboard Solver** minimizing hand-box shifts, favoring open strings and 1-finger-per-fret ergonomics (`frets 0..5`), and preserving hand-anchor continuity across open strings.
   - **Chords Track** (`lane: "chords"`, `hand: "left"`, `clef: "bass"`): Uses `song.chords` (supporting split bars like `"G → C"` and intentional `""` pickup/solo bars) or automatic harmonic inference (`inferChordsFromNotes`), generating meter- and `backingStyle`-matched 4-string strum patterns (`4/4`, `3/4`, `2/4`, `6/8`, `3/8`).
2. **Play-Mode Reuse**: Because Melody maps to `hand: "right"` and Chords maps to `hand: "left"`, `NoteEvaluator`'s existing `activeHands` toggle seamlessly powers **Melody Only**, **Chords Only**, and **Full Chord-Melody** practice in Flow and Wait modes.
3. **Rich Down/Up Arrangement & Arpeggio Mode**: Across all `8` built-in repertoire songs, `UkuleleArranger` produces `2,508` verified notes with `565` continuous strum bricks (`303` down / `262` up), `0` collisions, 100% beat-anchored off-beat up-strums (Stage 3 Invariant `15b`), structured `song.strumPattern` metadata (preserving legacy `song.arrangement.strumPattern` string), and optional `chordPlayStyle: "arpeggio"` broken-chord output (`playStyle: "arpeggio"`, distinct per-string timestamps, never collapsed into strum bricks).
4. **Zero Same-String Collisions & Clean Strum Beats**: `resolveSimultaneousCollisions(melodyNotes, chordNotes, options)` supports `{ omitMelodyOnStrumBeat: true, clampStrumDurations: true }` for Curriculum Part 3 combined lessons (keeping ONLY intact 4-string chord strums on strum beats with zero overlapping plucked pills, and clamping each strum's duration cleanly before the next plucked note), while keeping independent Melody (`right`) and Chords (`left`) tracks intact on Arranged Repertoire Songs so Melody-Only and Chords-Only lane toggles stay complete (with renderer duplicate-pill suppression & dynamic next-event brick clamping when both lanes are active).
5. **High-G Unison Doubling & Play-Style Schema**: Because High-G re-entrant chords like `F [2,0,1,0]`, `Am [2,0,0,0]`, `G [0,2,3,2]`, and `D [2,2,2,0]` naturally sound two strings at the same MIDI pitch (`A4=69` or `G4=67`), chord strum notes carry `playStyle: "strum"`, `strumDirection` (mirrored to legacy `strumDir`), `chordGroupId`, `chordSymbol`, and `isUnisonDouble` so polyphonic scoring credits unison strings cleanly on a single strum while keeping `playStyle: "arpeggio"` and `"melody"` notes strictly evaluated per pluck.

---

## 3. Continuous Chord Strum Bricks, Arpeggio Distinction & Paused Chord How-To UX

### 3.1 Event & Part Schema (`js/ukulele/chords.js`, `js/ukulele/curriculum.js`, `js/ukulele/arranger.js`)
- **`playStyle`**: `"strum" | "arpeggio" | "melody"` on every ukulele note (`7,556` `"strum"` notes across `1,889` bricks, `240` `"arpeggio"` notes, `1,364` `"melody"` notes in the Levels 1–9 curriculum).
  - `"strum"`: Simultaneous multi-string chord strokes sharing identical `time`, `chordGroupId`, `chordSymbol`, `strumDirection: "down" | "up"`, and backwards-compatible `strumDir`.
  - `"arpeggio"`: Individually plucked broken-chord notes (e.g., `T–I–M–A` rolling arpeggios, open-string broken chords, campanella). Never collapsed into strum bricks and never linked by a shared `chordGroupId` across staggered timestamps.
  - `"melody"`: Single-note leads, scales, riffs, and parallel 3rd/6th double-stops.
- **Part & Song `strumPattern` Object**: Every chord/combined curriculum part (`part.strumPattern`, `part.song.strumPattern`) and arranged song carries `{ id, name, notation, beats, description }` (solo parts set `part.strumPattern = null` and `part.playStyle = "arpeggio" | "melody"`).

### 3.2 Tab Canvas Visual Convention (`js/ukulele/renderer.js`)
- **Physical Hand-Motion Arrow Convention**: Standard tab orientation stays fixed (`0 = A4` top .. `3 = G4` bottom). Directional chevrons inside every strum brick match **literal strumming-hand motion** so players are never confused:
  - **Down-Strum (`"down"`)**: 3–4 soft stacked translucent downward chevrons (`∨`) + subtle `↓` tick beneath fretboard — Conservatory Cerulean gradient (`#3A8AD8 → #2974C2 → #1E5A9B`), sweeping bass/chin (`G4`) → treble/floor (`A4`).
  - **Up-Strum (`"up"`)**: 3–4 soft stacked translucent upward chevrons (`∧`) + subtle `↑` tick beneath fretboard — distinct Slate-Teal-Azure gradient (`#3E9BB8 → #2B7E9B → #1E5F78`), sweeping treble/floor (`A4`) → bass/chin (`G4`).
- **Brick Geometry & Layering**: Solid rounded vertical brick spanning all active strummed strings, dynamically clamped cleanly before the earliest upcoming active event (`4–5 px` gap before consecutive strum bricks; `4–6 px` gap before subsequent plucked fret pill heads so bricks never extend behind upcoming notes, while expanding to full chord sustain when Melody is muted), bold left-aligned auto-scaled chord symbol inside, canonical 4-tier evaluated colors (`#5EB88A` Perfect / `#9FD6B7` Good / `#D9B86C` Early-Late / `#C97A7E` Missed — zero neon green or harsh red), Warm Acoustic Ivory `#E2C98A` highlight on Wait/Hover/Pin, and parabolic bouncing ball landing cleanly on `brickTop - ballRadius + 0.5`. Bricks stay crisp (`0.96` alpha) whenever uncluttered and dim softly (`0.78` alpha) only when a non-duplicate active pill overlaps horizontally.
- **Arpeggio Visual Distinction**: `playStyle: "arpeggio"` notes render exclusively as individual circular finger-colored fret pills (`#48A870 / #F0C830 / #6848F8 / #4090F8 / #E86078`) with delicate dashed arpeggio contour arcs — never as strum bricks.

### 3.3 Paused Chord How-To Popover (`#chordHelpPopover`) & Studio Pattern Badge
- **Paused-Only Interactive Guide**: When paused (`!game.isPlaying`), hovering (`pointermove`, `80 ms` dwell, `180 ms` leave grace) previews and clicking/tapping (`pointerdown`/`click`, desktop & Android touch) pins `#chordHelpPopover` near any strum brick (viewport-clamped, auto-closing on Play/Space, `Esc`, seek, empty canvas click, instrument switch, or Android back).
- **Content**: Chord name & quality, Down/Up strum pill (`↓ Down Strum` / `↑ Up Strum`), active `strumPattern` chip, vertical `G–C–E–A` SVG chord box with canonical 5-finger dots, open `O` markers, barre bar, directional sweep arrow (`→` down / `←` up), plain-English `fingerSteps` from `getUkuleleChordGuide()`, and a **`Hear Strum`** audition button (`auditionChordStrum`, audible even if Play-Along guide is muted) synchronized with live bottom-fretboard chord preview.
- **Studio Pattern Indicator**: `#studioStrumPatternPill` displays the active pattern (e.g., `Island Strum · D - D U - U D U` or `Arpeggio`) cleanly in the Studio toolbar without touching `.app-header`.

---

## 4. Levels 1–9 Ukulele Curriculum Syllabus & Progressive Strumming Map (`36` Lessons · `108` Parts)

Every lesson follows the **3-Part Conservatory Triad** (`Part 1: solo` [Melody or Arpeggio picking · `right`], `Part 2: chords` [Progressive Down & Up Strumming · `left`], `Part 3: combined` [Zero-Collision Chord-Melody · `left + right`]), using unique `uku_` IDs (`uku_level_1`..`uku_level_9`, `uku_l1_lesson_1`..`uku_l9_lesson_4`, `uku_l1_1_p1`..`uku_l9_4_p3`) and curated headphone `backingStyle` accompaniment.

### 4.1 Progressive Strumming Pattern Catalog (`UKULELE_STRUM_PATTERNS`)

| Pattern ID | Display Name | Notation | Meter | Pedagogical Role & Feel |
| :--- | :--- | :--- | :---: | :--- |
| `whole_44` | **Whole-Note Down** | `D - - -` | `4/4` | Open-string resonance & beat-1 chord anchoring |
| `half_44` | **Half-Note Pulse** | `D - D -` | `4/4` | Beats 1 & 3 down-strums for calm beginner transitions & barre/upper-neck support |
| `quarter_44` | **Quarter-Note Drive** | `D D D D` | `4/4` | Even 4-beat wrist pulse establishing steady internal clock |
| `eighth_du_44` | **Basic 8th Down-Up** | `D U D U D U D U` | `4/4` | Continuous pendulum wrist motion (beat-anchored beginner bridge) |
| `folk_du_44` | **Folk Down-Up** | `D - D - D - D U` | `4/4` | Steady folk downbeats with lifted up-strum pickup on `&` of beat 4 |
| `folk_pop_44` | **Folk-Pop Groove** | `D - D U D - D U` | `4/4` | Acoustic pop bounce with crisp up-strums on `&` of beats 2 & 4 (`pop_sync_44` alias) |
| `island_44` | **Island Strum** | `D - D U - U D U` | `4/4` | Iconic Hawaiian/Calypso syncopated groove with ghosted beat-3 air-strum |
| `waltz_34` / `waltz_gentle_34` | **Waltz 3/4** / **Gentle Hymn** | `D D U` / `D - U` | `3/4` | Triple-meter sway with strong beat-1 down and lifted beat-3 up-strum |
| `duple_24` | **2/4 Folk Drive** | `D - D U` | `2/4` | Brisk duple-meter acoustic drive (catalog & `UkuleleArranger`) |
| `ballad_68` / `ballad_68_lilt` | **6/8 Ballad Pulse** / **Sway** | `D - - D - -` / `D - U D - U` | `6/8` | Compound 6/8 rolling ballad lilt across two dotted-quarter pulses |
| `reggae_skank_44` | **Reggae / Ska Up-Strum** | `- U - U - U - U` | `4/4` | Syncopated off-beat up-strums paired with movable/closed shapes for crisp mutes |
| `driving_rock_44` | **Driving 8th Groove** | `D U D - D U D U` | `4/4` | High-energy 8th-note pop-rock propulsion with paired down-up sweeps |
| `sixteenth_groove_44` | **16th-Note Acoustic Groove** | `D - - U D - U - D - - U D - U -` | `4/4` | Dotted-8th + 16th up-strum anticipation (`<= 96 BPM`, `>= 156 ms` spacing) |
| `jazz_four_44` / `jazz_swing_44` | **Four-to-the-Bar** / **Jazz Swing** | `D D D D` / `D - D U D - D U` | `4/4` | Tin Pan Alley 4-beat comping & swung triplet up-strum lounge comping |
| `blues_shuffle_44` | **Swung Blues Shuffle** | `D - D U D - D U` | `4/4` | 12-bar triplet-swung ukulele blues shuffle (`0, 1, 1.67, 2, 3, 3.67`) |
| `bossa_44` | **Bossa Nova Clave** | `D - - U - U D -` | `4/4` | Syncopated Brazilian bossa nova clave with floating off-beat up-strums |

### 4.2 Level-by-Level Syllabus, Part 2 Patterns & Arpeggio Parts (`16` Distinct Part 2 Patterns · `3` Dedicated Arpeggio Parts)

| Level | Theme | Keys & Meters | Core Fret Range & Chords | Part 2 Strum Patterns (L.1 / L.2 / L.3 / L.4) & Arpeggio Part 1s |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Open Strings & First Single-Finger Chords** | `C`, `Am` · `4/4` (`68–80 BPM`) | Frets `0–3` · `C6`, `C`, `Am`, `C7` | `whole_44` / `half_44` / `half_44` / `quarter_44` · **Arpeggio P1**: `uku_l1_1_p1` (Open G–C–E–A) |
| **2** | **C Major Scale & Primary Strumming** | `C`, `Am` · `4/4`, `3/4` (`76–90 BPM`) | Frets `0–3` · `C`, `F`, `G7`, `Am` | `half_44` / `quarter_44` *(P3 `eighth_du_44`)* / `folk_du_44` / `waltz_34` *(beat-anchored L1–L2)* |
| **3** | **Full G Major, Island Strum & Folk Melodies** | `C`, `G` · `4/4` (`84–96 BPM`) | Frets `0–5` · `G`, `C`, `Am`, `F`, `D7`, `Em` | `eighth_du_44` / **`island_44`** / `folk_du_44` / **`island_44`** |
| **4** | **Minor Keys, Syncopated Picking & Pop Grooves** | `Am`, `G`, `Em` · `4/4` (`84–100 BPM`) | Frets `0–5` · `Dm`, `Em`, `Am`, `C`, `G`, `D`, `E7` | `folk_du_44` / `folk_pop_44` / `folk_pop_44` / `island_44` |
| **5** | **D Major Position, Bm Barre & Fingerpicking** | `D`, `G` · `4/4`, `6/8` (`66–92 BPM`) | Frets `0–5` · `D`, `A`, `A7`, `Bm`, `F#m`, `Em`, `G` | `folk_du_44` / `half_44` / `half_44` / `ballad_68_lilt` · **Arpeggio P1**: `uku_l5_3_p1` (`T–I–M–A` rolling) |
| **6** | **Movable Shapes, Bb Barre & 8th-Note Leads** | `F`, `Dm`, `C` · `4/4` (`92–104 BPM`) | Frets `1–8` · `Bb`, `Gm`, `Cm`, `F`, `Dm`, `A7`, `C7` | `island_44` / **`reggae_skank_44`** *(movable closed shapes!)* / `driving_rock_44` / `driving_rock_44` |
| **7** | **7th Chords, Blues & Jazzy Voicings** | `C` · `4/4` (`88–96 BPM`) | Frets `0–7` · `Cmaj7`, `Am7`, `Dm7`, `Fmaj7`, `G7`, `E7`, `C7`, `F7`, `D7` | `jazz_swing_44` / `jazz_four_44` / `blues_shuffle_44` *(12-bar)* / `jazz_swing_44` *(P3 `bossa_44`)* |
| **8** | **Up-the-Neck Melody, Double-Stops & Campanella** | `C`, `D` · `4/4` (`90–96 BPM`) | **Frets `5–12`** (`C5–A5`) · high voicings | `half_44` / **`sixteenth_groove_44`** *(96 BPM)* / `island_44` / `half_44` · **Arpeggio P1**: `uku_l8_4_p1` (Campanella) |
| **9** | **Chord-Melody Mastery, Modulations & Capstones** | `C`, `D`, `Bb`, `G` · `4/4`, `6/8` (`72–112 BPM`) | Full `0–12` neck · `Cadd9`, `Gmaj7`, `C#7`, `B7`, `Bbmaj7`, `Dm7b5`, `G/B` | **`sixteenth_groove_44`** *(88 BPM)* / `ballad_68_lilt` / **`bossa_44`** / `driving_rock_44` *(P3 `island_44`)* |

---

## 5. Nylon-String Acoustic Synthesizer (`js/audio/ukulele_synth.js`)

`UkuleleSynthesizer` mirrors `PianoSynthesizer`'s public API and shares the single app `AudioContext` + `BackingTrackEngine`:
- **Pluck Transient**: `14 ms` bandpassed pink-noise attack burst simulating nylon finger pluck.
- **Harmonic Contour**: Warm fundamental + rapidly damped 2nd/3rd/4th nylon partials with `+6 cent` 18 ms tension bloom.
- **Soundbox Resonance**: Dual peaking biquads at `300 Hz` (Helmholtz cavity) and `520 Hz` (top-plate resonance) into a `3800 Hz` warm low-pass roll-off.
- **Directional Strum & Mute-Safe Audition Engine**: `playStrum(notes, dur, "down" | "up", { ignoreMute })` applies authentic `14 ms` warm bass-to-treble (`G→C→E→A`) down-strum or brisk brighter treble-to-bass (`A→E→C→G`) up-strum brush timing and stereo spread; `ignoreMute: true` powers paused Chord How-To audition even when Play-Along is muted.
- **Headphone Split**: `setMuted(true)` silences only guide ukulele notes while leaving `BackingTrackEngine` and wooden metronome clicks unaffected.

---

[↑ Section Hub](./README.md) · [← Ukulele Pedagogy Hub](./README.md)
