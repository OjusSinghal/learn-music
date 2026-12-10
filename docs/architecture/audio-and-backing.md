> [Docs Hub](../README.md) / [Architecture](./README.md) / **Headphone Backing, Stems & Latency Sync**

# Stereo Headphone Backing Band, Multi-Stem Engine, Karaoke & Audio Sync

Engineered for **headphone play-along** across all 4 instruments, `BackingTrackEngine` (`js/audio/backing_track.js`), `AcousticGuideSampler` (`js/audio/acoustic_guide_sampler.js`), `SampledBandEngine` (`js/audio/sampled_band_engine.js`), `StemTrackPlayer` (`js/audio/stem_track_player.js`), `PianoSynthesizer`, `UkuleleSynthesizer`, `GuitarSynthesizer`, `VocalSynthesizer`, and `GameEngine` share **one `AudioContext`** with a strict two-bus split.

---

## 1. Strict Headphone Backing vs. Play-Along Split

| Audio Control | Engine Property & UI Control | Default | Exact Headphone Behavior |
| :--- | :--- | :---: | :--- |
| **Song Backing Music** | `game.backingAudioEnabled` (`#btnBackingToggle` + `#backingVolumeSlider`) | **`ON` (`65%`)** | **ALWAYS plays** while advancing (`isPlaying && !isWaiting`) — synthesizing `6` studio grooves (`warm_pad`, `acoustic_pop`, `classical_strings`, `waltz_chamber`, `jazz_brushes`, `cinematic_pulse`) for Piano/Ukulele/Guitar, playing L1–L2 real-song `.m4a` stems / SF3 studio bands, AND synthesizing **`7` Hindustani Tanpura + Tabla cycles** (`tanpura_free`..`tanpura_ektaal`) — **even when `Play-Along` is `OFF`!** |
| **Play-Along Guide Notes** | `game.referenceAudioEnabled` (`#btnPlayAlongToggle`) | **`ON`** | **Exclusively plays or mutes guide notes** via `AcousticGuideSampler` (soothing stereo MIT `MuseScore_General.sf3` + procedural wood-room reverb for Piano, Ukulele & Guitar, with softened Web Audio fallback) or `VocalSynthesizer` (Hindustani Vocal). |
| **Vocal Accomp Stems** | `game.setVocalLayer("tanpura"\|"tabla", bool)` (`#btnHandLeft`/`#btnHandRight` in Vocal) | **`ON` / `ON`** | Independently toggles Tanpura drone and Tabla theka without ever muting vocal pitch evaluation. |

- **Zero Hanging Voices & `0 ms` Beat-Phase Lock**: `BackingTrackEngine` anchors `acoustic_pop`, `warm_pad`, `waltz_chamber`, and `cinematic_pulse` harmonic arps and audible felt-beater kicks strictly on primary beats (with exact integer-beat count-in across `2/4`, `3/4`, `4/4`, `6/8`, `3/8`). `GameEngine` uses **`45 ms` hardware Web Audio lookahead** to lock Metronome clicks, `BackingTrackEngine`, and Play-Along guide notes/strums with `0 ms` drift across all tempo multipliers (`0.5×..1.25×`). Pause, Wait freeze, seek, restart, instrument switch, or app background releases 100% of voices cleanly in `30 ms` (`getActiveVoiceCount() === 0`).

---

## 2. Soothing Stereo Play-Along Guide Sampler (`js/audio/acoustic_guide_sampler.js`)

- Shared per-`AudioContext` singleton reusing `SampledBandEngine`'s cached vendored Apache-2.0 `SpessaSynth` worklet and upgraded strict-MIT stereo **`assets/soundfonts/studio_band.sf3` (`8.87 MiB`, `MuseScore_General.sf3` v0.2)** across:
  - **Piano**: ch `0`, GM `0` Stereo Grand Piano
  - **Ukulele**: ch `1`, GM `24` Warm Nylon Guitar
  - **Acoustic Guitar**: ch `2`, GM `25` Steel-String Guitar
  - **Mute-Safe Audition**: ch `3` (`useAuditionChannel: true`, `ignoreMute: true`)
- Routes each instrument via `connectChannel` directly into its synth's `masterGain` through a soothing conservatory mastering chain:
  1. `30 ms` release gate
  2. Calibrated makeup gain (`4.8×` Piano / `4.4×` Uke & Guitar)
  3. Warm body EQ (`+1.5–1.6 dB` @ `205–240 Hz`)
  4. Anti-harshness upper-mid dip (`-1.6 dB` @ `3.4 kHz`)
  5. Velvet lowpass (`5.3–6.0 kHz`, `Q=0.6`)
  6. Parallel dry (`0.84`) + procedural stereo wood-room `ConvolverNode` reverb (`19–21%` wet send, zero external IR file)
  7. `DynamicsCompressorNode` soft-limiter (`-8 dB`, `3.2:1`)
- Built-in Web Audio fallbacks across Piano, Ukulele, and Guitar synths are likewise softened (`PianoSynthesizer.playNote` accepts `{ startTime, ignoreMute }` and adds `playChord()` with `18 ms` roll for `#chordUnlockModal`); `VocalSynthesizer` stays untouched.

---

## 3. Real-Song Stereo MIT SF3 Band & Multi-Stem Engine

### 3.1 Stereo MIT SF3 Studio Band (`js/audio/sampled_band_engine.js`)
- Runs vendored zero-CDN Apache-2.0 `SpessaSynth` (`js/vendor/spessasynth/`, incl. `stb_vorbis.js` & MIT `fflate.js`) against the pruned **`8.87 MiB` (`9,305,378 B`) strict-MIT stereo `assets/soundfonts/studio_band.sf3`** (`18` GM/Drum presets from `MuseScore_General.sf3` v0.2; see `assets/soundfonts/manifest.json`) on the shared `AudioContext`.
- Automatic target-instrument exclusion (`0%` bleed of piano/guitar/ukulele; channel 9 drums always kept), `45 ms` lookahead across `0.25×–2.0×`, `holdWaitChord()` SF3 Warm Pad sustain, `isReadyToPlay()`/`ensureReady()`, graceful Web Audio fallback, and `30 ms` `stopAll()`.

### 3.2 Multi-Stem `.m4a` Player, `clipEndSec` Slicing & `SignalsmithStretch` (`js/audio/stem_track_player.js`)
- Plays **`50` bundled `44.1 kHz` AAC-LC `.m4a` L1–L3 real-song stems (`16.28 MiB` total**: `34` stems `11.43 MiB` in `audio_backing/l1_l2/` + `16` stems `4.85 MiB` in `audio_backing/l3_l4/`, `0%` target-instrument bleed, `0.000 ms` verified Bar-1-Beat-1 sync), legacy archive stems (`audio_backing/demos/`), and local BYO packs (`audio_packs/`).
- **Exact `clipEndSec` + `audioOffsetSec` Section Slicing**:
  - `Part 1 (First Half)` (`0..clipEndSec`): 3-arg native `BufferSource.start` at `1.0×` or `src.start(t, off)` + `src.stop(stopAt)` when fallback rate `!== 1.0`, plus `30 ms` click-free fade-out.
  - `Part 2 (Second Half)` (`audioOffsetSec..end`) and `Part 3/4 (Full Song)` (`0..end`): instantaneously reuse the already-decoded full-song stems via `sameStems` zero-redecode path with score-zeroed `getAudioSongTimeSec()`.
- **Pitch-Preserving Time-Stretching (`0.5×–1.25×`)**:
  - Uses **native `AudioBufferSourceNode` bypass at `1.0×`** (`0%` extra CPU, `0 ms` latency).
  - Switches automatically to vendored MIT **`SignalsmithStretch` WASM AudioWorklet** (`js/vendor/signalsmith_stretch/SignalsmithStretch.mjs`) across `0.5×–1.25×`, incorporating:
    - `numberOfInputs: 1` AudioWorklet fix.
    - **`nowOut = currentTime + (this.outputLatencySeconds || 0)` `timeMap` pruning fix** (eliminating pure-zero silence on all 25 clipped stretched Part 1 lessons when `schedule({ active: false, outputTime: stopAt })` runs right after start).
    - Clipped `{ active: false }` boundary scheduling + live tempo re-anchoring (`_reanchorOrRestartForTempo()`) and `onprocessorerror` recovery.
- Includes raw `.m4a` pre-fetch before first gesture, serialized per-`(loadToken, kind)` `_stretchInitPromises` + `playGeneration` + `isReadyToPlay()`/`await ensureReady()` loading gate (driving `.btn-play.is-loading` via `game.onLoadingStateChange`), mid-song `onTick()` catch-up net, and single-active-song RAM cleanup (`clearBuffers()`).

### 3.3 Flow Clock Lock, Wait Smart Split, Speaker-Safe Guardrail & 60 FPS Karaoke Sweep
- **Stall-Guarded Audio-Master Flow Clock**: `StemTrackPlayer.isActivelyPlaying()` verifies a running context, advancing `ctx.currentTime`, and `>= 1` started source before `GameEngine` phase-locks `currentTime` to `getAudioSongTimeSec() - audioVisualOffsetSec * tempoMultiplier` (`< 1 ms` Bar 1 Beat 1 lock while preserving Bluetooth $\Delta_{\text{AV}}$ sync).
- **Wait Mode Smart Split**: Freezing in Wait Mode fades the vocal stem in `30 ms` while sustaining a warm harmonic chord pad.
- **Speaker-Safe Vocal-Mute Guardrail**: Enabling the acoustic mic over open speakers activates `#studioSpeakerSafePill` + `#btnStudioVocalToggle` on Lyrical lessons (auto-muting the vocal stem to prevent bleed, with manual `ON/OFF` override; hidden on Instrumental lessons).
- **60 FPS Constant-Speed Karaoke Sweep**: `GameEngine.getActiveLyricState()` + `game.onLyricChange` drives `#studioLyricsBar` (`--lyric-progress` linear-gradient `background-clip: text` sweep, static `♪`, Wait Mode freeze, `0.45 s`/`0.60 s` `.is-line-complete` hold, `0` DOM rebuilds during active singing, `34 px` canvas bottom clearance on Lyrical lessons / `0 px` & hidden on Instrumental lessons).
- **Vocal Isolation**: Hindustani Classical Vocal (`_onTickHindustani` and all `tanpura_*` styles, `108` parts, `3,513` notes) remains 100% isolated and untouched.

---

## 4. Audio & Bluetooth Earbuds Latency Sync (`js/audio/{latency_calibrator,latency_modal}.js`)

Accessible via `#btnOpenAudioSync` in `footer.control-dock` → `#audioSyncModal` (persisted in `localStorage["music_learner_audio_latency_v1"]`):

1. **Tempo-Scaled Dual-Clock Compensation (`GameEngine`)**:
   - Keeps `currentTime` purely visual (all 4 renderers, bouncing balls, scrubber, Wait freeze).
   - Schedules Metronome, `BackingTrackEngine`, and Play-Along synths ahead at `audioScheduleTime = currentTime + audioVisualOffsetSec * tempoMultiplier` (clamped to `waitCutoff` in Wait Mode so upcoming beats never pre-fire while frozen).
   - Back-dates ONLY `"mic"` input + score-informed priors + Vocal pitch traces to `evalTime = currentTime + (audioVisualOffset - micRoundTrip - dspLatency - onsetDelay) * tempoMultiplier` with a Flow miss-clock guard (`"midi"` and `"ui"` remain at `currentTime`, and `0 ms` Speakers/Wired is 100% bit-identical).
2. **Acoustic Loopback Chirp Calibrator (`AcousticLoopbackCalibrator`)**:
   - Emits a `400 ms` `-36 dBFS` Bluetooth A2DP wake-up carrier + `7` Hann-tapered `25 ms` `900–4500 Hz` log-sweep chirps on `mic.getAudioContext()` matched against `piano_worklet.js` `currentFrame`-stamped `128`-sample `calChunk` frames via pure-JS Float64 Radix-2 FFT analytic-envelope cross-correlation (`<= 0.04 ms` synthetic error, `0` silence/noise FP, MAD outlier rejection).
   - `computeLatencySplit` derives `audioVisualOffsetMs` (`38 ms` desktop / `60 ms` Android WebView baseline) and `micRoundTripMs`.
3. **8-Beat Tap Fallback (`TapBeatCalibrator`) & Live 60 FPS Preview**:
   - Mic-free 8-beat tap pad (`66 BPM`, `pointerdown` + `Space`) discarding 2 warm-up taps + `#audioSyncPreviewCanvas` bouncing-ball-vs-beat preview + `Test Beat` + manual sliders.
4. **Mic Picker, BT HFP/SCO Guard & Auto-Revert on Unplug**:
   - `PianoMicrophone` exposes `listInputDevices()`/`listOutputDevices()`/`setInputDeviceId()`, prefers Built-In mics over BT headset mics, flags `<= 16 kHz` HFP/SCO collapse in calm ochre (`#D9B86C`), and forwards Ukulele/Guitar strum-buffer `onsetDelayMs` (`0..160 ms`).
   - Pairs Browser `devicechange` + Android `AudioRouteMonitor.kt` (`getAudioRoutingInfo()`, `ensureA2dpMediaMode()`, `__learnMusicOnAudioRouteChange`) to auto-revert to `Speakers / Wired (0 ms)` on unplug and restore the saved Bluetooth profile on reconnect.
5. **Non-Pausing Systematic Early/Late Drift Detector (`TimingDriftMonitor`, `js/audio/timing_drift_monitor.js`)**:
   - Monitors a sliding window (`windowSize = 8`, `minEvents = 5`) of tempo-normalized wall-clock signed hit offsets (`dt / tempoMultiplier * 1000`) strictly in **Flow Mode** (ignoring Wait Mode) across all 4 instruments, deduplicating multi-note Piano chords and 4/6-string strums by `chordGroupId` or `55 ms` onset clustering (anchored on earliest struck string so `95–125 ms` strum sweeps never bias late).
   - Triggers a non-pausing `late` or `early` corner nudge (`#timingDriftToast`) only on strong directional consistency (`>= 80%` events `>= 110 ms` in the same direction, `0` strong opposite outliers, `|median| >= 145 ms`, bounded MAD), auto-clears after `4` consecutive accurate events (`<= 90 ms`), enforces a `90 s` + `8`-event dismissal cooldown, and resets cleanly on song restart/load, instrument switch, seek/mode change, or audio sync calibration.

---

[↑ Architecture Hub](./README.md) · [← System Overview](./system-overview.md) · [UI & Practice Modes →](./ui-and-practice.md)
