> [Docs Hub](../README.md) / [Instruments](./README.md) / **61-Key Piano**

# 61-Key Piano (`C2–C7`, MIDI `36..96`)

## 1. Pitch & Keyboard Conventions
- **5-Octave 61-Key Span**: Key `#1` (`White #1`) = `C2 (36, 65.41 Hz)`; `#13` (`W#8`) = `C3 (48)`; `#22` (`W#13`) = `A3 (57, 220 Hz)`; `#25` (`W#15`) = **Middle `C4 (60, 261.63 Hz)`**; `#34` (`W#20`) = **Concert `A4 (69, 440 Hz)`**; `#61` (`W#36`) = `C7 (96, 2093 Hz)`. Formula: `key61 = midi - 35`.
- Octave folding into `[36, 96]` applies across all parsers (`js/parser/{midi,musicxml,sheet}.js`, `server.py`, Android `MidiFileParser.kt`) and `PianoKeyboard.clampTo61KeyRange()`.
- **Canonical 5-Finger Colors (`js/engine/fingering.js`)**: `1` Thumb (`T`) `#48A870` Calm Sage, `2` Index `#F0C830`, `3` Middle `#6848F8`, `4` Ring `#4090F8`, `5` Pinky `#E86078`.

## 2. Canvas Stage, 3D Keyboard, Fingering & Synthesizer
- **60 FPS Dual Grand-Staff Canvas (`js/engine/renderer.js` — `PianoStageRenderer`)**: Renders `#stageCanvas` (reserving `34 px` bottom clearance when `song.lyrics` is active), independent uniform-gravity parabolic 3D guide spheres (`computeBallPosition`), frosted hand blur when muting `L`/`R`, measure chord labels strictly gated via `getActiveChordMeasures()` to measures containing same-hand simultaneous chord clusters (`>= 2` pitches within `55 ms`; zero labels on solo or single-note two-hand pieces), enlarged frosted-obsidian sentence-case timing pills (`"Perfect"`, `"Good"`, `"Early"`, `"Late"`), ripples, and ghost marks.
- **Interactive 61-Key 3D Keyboard (`js/engine/keyboard.js` — `PianoKeyboard`)**: Multi-touch `PointerEvent` (`pointerdown`) 61-key dock in `#pianoKeyboard` (`142px` `.keyboard-section`), auto-resuming suspended `AudioContext` on touch.
- **Automatic Piano Fingering (`js/engine/fingering.js` — `PianoFingeringEngine`)**: 2nd-Order Viterbi DP solver guaranteeing `<= 5` simultaneous same-hand notes, `0` duplicate fingers, RH strictly ascending (`1<2<3<4<5`), and LH strictly descending (`5>4>3>2>1`). Always skipped by `GameEngine.loadSong()` when `song.instrument` is `"ukulele"`, `"guitar"`, or `"vocal"`.
- **Piano Synthesizer (`js/audio/synth.js` — `PianoSynthesizer`)**: Shared `AudioContext` host powered by stereo `AcousticGuideSampler` (GM `0` Stereo Grand Piano + wood-room reverb) with softened multi-harmonic Web Audio fallback, mute-safe `{ ignoreMute: true }` audition routing (ch `3` / `_auditionFallbackFilter`), `playChord(midis, dur, { ignoreMute })` (`18 ms` arpeggio roll for `#chordUnlockModal`), and wooden metronome.

## 3. Related Deep-Dives
- [Piano Pedagogy, Ergonomics, Syllabus & Fingering Research](../pedagogy/piano/README.md)
- [9-Level Real-Song Pedagogy Roadmap](../pedagogy/roadmap/README.md)
- [Piano Acoustic Detection Research & 28-WAV Calibration Benchmark](../dsp/piano/README.md)

---

[↑ Instruments Hub](./README.md) · [Ukulele →](./ukulele.md)
