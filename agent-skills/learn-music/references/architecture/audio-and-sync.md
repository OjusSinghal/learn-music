> [SKILL.md](../../SKILL.md) / [Architecture](./README.md) / **Audio, Stems & Latency Sync**

# Headphone Backing Split, Multi-Stem Audio, Karaoke & Dual-Clock Sync

## 1. Strict Headphone Backing vs. Play-Along Split
- `GameEngine.setInstrumentContext({ instrument, renderer, keyboard, synth })` pauses & releases voices (`30 ms`), hot-swaps active renderer, bottom dock, and guide synth while keeping **ONE shared `BackingTrackEngine` + `AudioContext`**.
- **`game.backingAudioEnabled` (`#btnBackingToggle`, default `true`, vol `0.65`)**: **ALWAYS plays** when `game.isPlaying && !game.isWaiting` — regardless of whether `Play-Along` is ON or OFF — across all 4 instruments (`6` on-beat studio grooves with felt-beater kicks + exact integer-beat count-in across `2/4..6/8` for Piano/Ukulele/Guitar + `7` stereo 4-string Jawari Tanpura & Sa-tuned Tabla cycles for Vocal + real-song SF3/multi-stem tracks).
- **`game.referenceAudioEnabled` (`#btnPlayAlongToggle`)**: **Exclusively plays or mutes guide notes** (`PianoSynthesizer`, `UkuleleSynthesizer`, `GuitarSynthesizer`, or `VocalSynthesizer`).
- **Vocal Isolation**: `setVocalLayer("tanpura"|"tabla", bool)` maps `#btnHandLeft`/`#btnHandRight` to Tanpura & Tabla without ever disabling vocal scoring; Wait mode halts Tabla (`stopRhythm()`) while optionally keeping the soft Tanpura drone alive; `_onTickHindustani` and all `tanpura_*` styles remain 100% isolated from Piano/Ukulele/Guitar real-song engines.
- **`0 ms` Beat-Phase Lock & Clean Release**: `GameEngine` uses `45 ms` hardware Web Audio lookahead across `0.5×..1.25×`. Pause, Wait freeze, seek, restart, instrument switch, or app background drops `getActiveVoiceCount()` to `0` within `30 ms`.

## 2. Soothing Stereo Play-Along (`AcousticGuideSampler`) & Piano Mute-Safe Audition
- Shared per-`AudioContext` singleton (`js/audio/acoustic_guide_sampler.js`) reusing `SampledBandEngine`'s cached vendored Apache-2.0 `SpessaSynth` + strict-MIT stereo `assets/soundfonts/studio_band.sf3` (`8.87 MiB`, `MuseScore_General.sf3` v0.2):
  - Piano: ch `0` (GM `0`), Ukulele: ch `1` (GM `24`), Guitar: ch `2` (GM `25`), Mute-Safe Audition: ch `3` (`useAuditionChannel: true`).
  - Mastering chain into each synth's `masterGain` via `connectChannel`: `30 ms` release gate → makeup gain (`4.8×` Piano / `4.4×` Uke & Guitar) → warm body EQ (`+1.5–1.6 dB` @ `205–240 Hz`) → anti-harshness dip (`-1.6 dB` @ `3.4 kHz`) → velvet lowpass (`5.3–6.0 kHz`) → procedural stereo wood-room `ConvolverNode` reverb (`19–21%` wet) → soft-limiter (`-8 dB`, `3.2:1`).
- `PianoSynthesizer.playNote(midi, dur, vel, startTimeOrOpts)` supports `{ startTime, ignoreMute }` (ch `3` or `_auditionFallbackFilter -> ctx.destination`) and adds `playChord(midis, dur, { ignoreMute })` (`18 ms` arpeggio roll) for `#chordUnlockModal`. `VocalSynthesizer` stays untouched.

## 3. Real-Song SF3 Band, Multi-Stem Slicing (`clipEndSec`), Stretched `nowOut` Fix & Karaoke Sweep
- When `song.backingConfig` is present (`two_stem_audio` or `sf3_plus_vocal`), `BackingTrackEngine` delegates to:
  1. **`SampledBandEngine`** (`8.87 MiB` stereo `assets/soundfonts/studio_band.sf3`, `18` presets, `0%` target-instrument bleed, ch `9` drums kept, Wait `holdWaitChord()`, `ensureReady()`).
  2. **`StemTrackPlayer`** (`50` `.m4a` L1–L3 stems `16.28 MiB`: `34` in `audio_backing/l1_l2/` `11.43 MiB` + `16` in `audio_backing/l3_l4/` `4.85 MiB`, plus legacy `audio_backing/demos/` & `.gitignore`d `audio_packs/`):
     - **Exact `clipEndSec` + `audioOffsetSec` Section Slicing**: `Part 1` (`0..clipEndSec`, 3-arg native `BufferSource.start` at `1.0×` or `src.start(t, off)` + `src.stop(stopAt)` when fallback rate `!== 1.0`, plus `30 ms` fade-out); `Part 2` (`audioOffsetSec..end`) and `Full Song` (`0..end`) reuse already-decoded buffers instantaneously via `sameStems` with score-zeroed `getAudioSongTimeSec()`.
     - **`1.0×` Native Bypass vs `0.5×–1.25×` `SignalsmithStretch.mjs`**: Critical **`numberOfInputs: 1`** AudioWorklet fix + **`nowOut = currentTime + (this.outputLatencySeconds || 0)` `timeMap` pruning fix** (preventing pure-zero silence on clipped stretched Part 1 lessons when `schedule({ active: false, outputTime: stopAt })` runs right after start!) + live tempo re-anchoring (`_reanchorOrRestartForTempo()`) + `onprocessorerror` recovery.
     - `ensureReady()` loading gate (drives `.btn-play.is-loading` via `onLoadingStateChange`, cancel-safe on Pause/load/switch), mid-song `onTick()` catch-up net, Bar 1 downbeat lock, and `clearBuffers()`.
- **Stall-Guarded Audio-Master Flow Clock**: `StemTrackPlayer.isActivelyPlaying()` checks running context, advancing `ctx.currentTime`, and `>= 1` started source before `GameEngine` phase-locks `currentTime` to `getAudioSongTimeSec() - audioVisualOffsetSec * tempoMultiplier` (`< 1 ms` Bar 1 lock preserving Bluetooth $\Delta_{\text{AV}}$ sync).
- **Wait Mode Smart Split**: Fades vocal stem in `30 ms` + sustains warm harmonic pad on Wait freeze.
- **Speaker-Safe Guardrail**: `#studioSpeakerSafePill` + `#btnStudioVocalToggle` auto-mutes vocal stem when mic runs on open speakers on Lyrical lessons (hidden on Instrumental lessons).
- **60 FPS Constant-Speed Karaoke Sweep**: `GameEngine.getActiveLyricState()` / `onLyricChange` emits `{ activeIndex, displayIndex, current, displayLine, next, hasLyrics, phase, isSinging, progress, songTime }` driving `--lyric-progress` linear-gradient `background-clip: text` in `#studioLyricsBar`, static `♪`, Wait freeze, `0.45 s`/`0.60 s` `.is-line-complete` hold, `0` DOM rebuilds, `34 px` bottom canvas clearance (`0 px` on Instrumental lessons).

## 4. Tempo-Scaled Dual-Clock Audio & Bluetooth Latency Sync
- Stored per output route in `localStorage["music_learner_audio_latency_v1"]` (`AudioLatencyStore`, `#btnOpenAudioSync` → `#audioSyncModal`).
- **`GameEngine.setLatencyCalibration(...)`**:
  - Schedules Metronome, `BackingTrackEngine`, and Play-Along synths ahead at `audioScheduleTime = currentTime + audioVisualOffsetSec * tempoMultiplier` (clamped to `waitCutoff` in Wait Mode).
  - Evaluates ONLY `"mic"` input + score-informed priors + Vocal traces at `evalTime = currentTime + (audioVisualOffset - micRoundTrip - dspLatency - onsetDelay) * tempoMultiplier` with a Flow miss-clock guard (`"midi"`/`"ui"` remain at `currentTime`, and `0 ms` Speakers/Wired is bit-identical).
- Paired with `AcousticLoopbackCalibrator` (`piano_worklet.js` `currentFrame` `calChunk`), `TapBeatCalibrator`, `PianoMicrophone` BT HFP/SCO `<= 16 kHz` warning, and Android `AudioRouteMonitor.kt` (`getAudioRoutingInfo`, `ensureA2dpMediaMode`, `__learnMusicOnAudioRouteChange`). See [Latency & Evaluator Reference](../dsp/latency-and-evaluator.md).
- **Non-Pausing Systematic Drift Monitor (`TimingDriftMonitor`, `js/audio/timing_drift_monitor.js`)**: Fed by `GameEngine.handleHit` strictly in Flow Mode (`windowSize = 8`, `minEvents = 5`, tempo-normalized `dt / tempoMultiplier * 1000`, chord/strum deduplication by `chordGroupId` / `55 ms` earliest-onset anchor); alerts `#timingDriftToast` **without pausing playback** on `>= 80%` directional consistency (`>= 110 ms`, `0` opposite outliers, `|median| >= 145 ms`, bounded MAD), auto-clears after `4` accurate events (`<= 90 ms`), `90 s` + `8`-event dismissal cooldown, synced cleanly with `PianoApp.showTimingDriftToast`/`hideTimingDriftToast` so `activeAlert` never deadlocks on UI suppression or pause.

---

[↑ Architecture Playbook](./README.md) · [← Data Schemas](./schemas.md) · [UI & Aesthetics →](./ui-and-aesthetics.md)
