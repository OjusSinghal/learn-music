> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Guitar Pedagogy](./README.md)

# Acoustic Guitar — Steel-String Synth, Progress & Shared Engine Integration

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

---

[↑ Section Hub](./README.md) · [← Detailed 36-Lesson Blueprint](./syllabus-36-lessons.md)
