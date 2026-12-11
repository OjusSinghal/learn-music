> [SKILL.md](../../SKILL.md) / [References](../README.md) / **Android Parity Playbook**

# Mandatory Bidirectional Browser ↔ Android Parity Playbook (`android/`)

**Package**: `com.ojussinghal.learnmusic` · **API**: `minSdk 26` .. `targetSdk 35` (Android 15) · **`app_name`**: `"Music Learner"`

**Core Rule**: Whenever ANY feature, bug fix, UI/UX change, REST endpoint, storage/session-recording flow, MIDI capability, DSP/calibration update, or static asset change is **completed and tested** on **either** Browser (`index.html`, `style.css`, `js/**`, `server.py`, `scripts/**`) **or** Android (`android/**`), you **MUST** implement and verify full functional parity on the **counterpart platform** before considering the task complete or committing/pushing.

*(Repo deep-dive: `docs/android/README.md` & `docs/android/parity-and-qa.md`.)*

---

## Mandatory 6-Surface Parity Matrix

| Parity Surface | Browser / Desktop (`piano-app/`) | Android (`android/app/`) | Contract & Sync Rule |
| :--- | :--- | :--- | :--- |
| **1. Shared Web Assets & Packaging** | `index.html`, `style.css`, `js/**` (`77` `.js` + `SignalsmithStretch.mjs` = `78` ES modules incl. `real_songs_l3.js`, `timing_drift_monitor.js`, `tempo_assist_monitor.js`; `79` scanned web files), `assets/soundfonts/studio_band.sf3` (`8.87 MiB`), `audio_backing/{l1_l2,l3_l4}/` (`50` `.m4a` `16.28 MiB`), `songs_data/`, `samples/` | `build.gradle.kts` (`syncWebAssets` → `assets/www/`, `noCompress` for `m4a/opus/webm/ogg/mp3/aac/sf3/sf2/wasm`; excludes retired `audio_backing/demos/**`, unused `audio_dataset/*calibrated_profile.json`, `feedback_data/`, `.gitignore`d `audio_packs/`, `learning_feedback/feedback_log.json`, `*.tmp`), `strings.xml`, `LocalAppServer.kt` (`guessMimeType`) | Register any new top-level web asset dir/file in `syncWebAssets` and any new media/WASM extension in `guessMimeType` + `noCompress`; keep `levels_1_to_4.js`/`levels_5_to_9.js` stubs; never bundle private/archived feedback or retired demos. |
| **2. HTTP REST API & Storage** | `server.py` (`do_GET`, `do_HEAD`, `do_POST`, strict loopback `Host`/`Origin` `403`, `64 KB` `_serve_file_with_range`, multi-range `200`, atomic `learning_feedback/feedback_log.json` preserving `round`/`clearedAt`) | `LocalAppServer.kt` (strict loopback `Host`/`Origin` `403`, `SO_REUSEADDR` + process-scoped handle surviving `recreate()`, RFC 3986 `+`-safe decode, strict HTTP/1.1 POST/TE+CL/chunked framing, streaming temp-file ZIP export, wired `AssetManager.openFd()` `64 KB` streaming & O(1) sizing) + `AppDataStore.kt` (`fd.sync()` atomic writes, `.corrupt.bak` recovery, `JSONObject.NULL`-safe `optNullableString`, `200 MB` LRU `session_recordings/` cap, isolated `filesDir/backing_cache/` & deterministic `(timestamp, id)` `FeedbackLogState` preserving `round`/`clearedAt`) | Exact 1:1 **18 GET + 17 POST** `/api/*` parity (incl. `POST/GET /api/feedback`, `GET`/`HEAD /api/feedback/export`, `HEAD` across all GET `/api/*`, `GET /api/backing/packs` recognizing `pack_manifest.json`/`pack.json`/`manifest.json`), `64 KB` Range `206`/`416`, segment-based path-traversal `403` guard & strict 4-way isolation. |
| **3. Acoustic Calibration & DSP** | `scripts/calibrate_{and_benchmark,ukulele,guitar,vocal}.py` | `AcousticCalibrator.kt` (`calibratePiano`, `calibrateUkulele`, `calibrateGuitar`, `calibrateVocal`; `24 MB`-capped multi-format `readWavMono`, honest zero-anchor `calibrated: false`) | Mirror every FFT/hop constant, harmonic count, HPF/gate threshold, clean single-note anchor guard, Guitar wound/plain + 5-pair `pRef=max(p1,p2)` `stringProfiles`, and Vocal `tonicSaMidi`/SFM/96 kHz `tauMax` formula 1:1. |
| **4. MIDI Parsing & Live Hardware** | `server.py` (`MidiParser`), `js/parser/midi.js`, `js/audio/midi.js` (Android-exclusive init, 7-bit vel `1`, `onNoteOff`, `#studioMidiBadge`) | `MidiFileParser.kt` (multi-tempo piecewise integration, `[25, 220]` BPM clamp, GM drum ch 10 exclusion, overlapping/unclosed notes, VLQ/EOT/SMPTE/running-status guards, `[36, 96]` clamp), `AndroidMidiBridge.kt` (`PendingOpenTracker` stale-open guard + per-port `MidiStreamParser` aborted-SysEx recovery → `window.__learnMusicAndroidMidi`) | Keep SMF parsing, octave folding, chunk bounds safety, and live Note-On/Off/device-status semantics identical. |
| **5. Native Bridges, Audio Routing, Lifecycle & Mobile Touch** | `js/app.js`, `js/audio/mic.js` (`devicechange`, `handleAudioRouteChange` trusting explicit boolean `isBluetoothOutput`), `handleNativeBack()` (dismissing modals, popovers, `#studioSettingsModal`, Interactive Fretboard Lab, `#timingDriftToast` & `#tempoAssistToast`), `handleAppPause()`/`Resume()`, `x-goog-api-key` Gemini header, responsive `style.css` (`100dvh`, `user-select: text` on inputs, portrait `.trainer-arena`, mobile portrait pinned `.studio-toolbar-right` / `#btnOpenStudioSettings` + non-shrinking portrait `.control-dock`, 1-row short-landscape header, dead-center `.stage-bottom-bar` lyrics, compact short-landscape `#timingDriftToast` & `#tempoAssistToast`, `#viewStudio.is-fretboard-lab`, scroll cues, `env(safe-area-inset-*)`), `PointerEvent` (`pointerdown`) + suspended `AudioContext` auto-resume on all 4 docks & `#btnAudioSyncTapPad` | `MainActivity.kt` (symmetric `onStart()`/`onStop()` pause/resume & MIDI lifecycle, queued `onPermissionRequest` + permanent `RECORD_AUDIO` denial Settings dialog, `onShowFileChooser` contract fix + 24h camera prune, `/api/feedback/export` & streaming ZIP Share Sheet, Android 15 `enableEdgeToEdge` + `LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS` + IME `WindowInsets`, `BuildConfig.DEBUG` console logs, background-safe `onRenderProcessGone`), `AudioRouteMonitor.kt` (API 33+ `getAudioDevicesForAttributes`, API 31–35 `MODE_NORMAL` SCO fix + dynamic comm/mode/SCO listeners, call/redirect-safe `ensureA2dpMediaMode`), `AndroidJsBridge.kt`, `AndroidManifest.xml` (`allowBackup="false"`), `res/xml/{file_paths,data_extraction_rules}.xml`, `res/values-v35/themes.xml` | Guard every `window.LearnMusicAndroid.*` call (`setKeepScreenOn`, `getAudioRoutingInfo`, `ensureA2dpMediaMode`, `downloadDatasetZip` 4-way, `exportManifestJson`, `getConnectedMidiDevices`); keep `window.__learnMusicHandleBack` dismissing `#chordUnlockModal`/`#sessionFeedbackModal`/`#studioSettingsModal`/Interactive Fretboard Lab/popovers/`#timingDriftToast`/`#tempoAssistToast`, `__learnMusicOnAppPause`/`Resume`, and `__learnMusicOnAudioRouteChange` wired cleanly. |
| **6. Dual-Platform Tests** | `scripts/verify_piano_app.sh` (6 stages; auto-runs Gradle locally!) | `8` JUnit 4 suites (`87` tests) under `android/app/src/test/java/com/ojussinghal/learnmusic/`: `LocalAppServerTest`, `LocalAppServerRangeAndMediaTest`, `FeedbackApiAndStoreTest`, `AcousticCalibratorTest`, `MidiFileParserTest`, `AudioRouteMonitorTest`, `AndroidJsBridgeTest`, `AndroidMidiBridgeTest` | Mirror new API, DSP, MIDI, audio-route, and packaging tests in both suites; run Gradle tests, Lint & APK build locally using user-local Temurin JDK 17 + `~/Library/Android/sdk` + Pixel 6 API 35 AVD (`learn_music_api35`). |

---

## Local macOS Android Toolchain & Build/Test Commands
User-local toolchain (zero `sudo`, auto-discovered by Gradle and `verify_piano_app.sh` Stage 5):
- Temurin JDK 17 (arm64): `~/Library/Java/JavaVirtualMachines/temurin-17.jdk`
- Android SDK + Emulator: `~/Library/Android/sdk` (`adb`, `platforms;android-35`, `build-tools;34.0.0`/`35.0.0`, Pixel 6 API 35 ARM64 AVD `learn_music_api35`)
- **Verified Integrated Baseline**: `87/87` JUnit PASS, `0` Lint errors, Debug APK `30.46 MiB` / R8 Release APK `27.51 MiB` (`139` `assets/www/` entries, `51/51` `noCompress` `ZIP_STORED`, `0` leaks), live Android 15 WebView + `127.0.0.1:18080` E2E PASS (`0` logcat errors, `KEYCODE_BACK` verified; shut down via `adb emu kill` after emulator runs).

```bash
cd /Users/ojus/official/piano-app/android
./gradlew testDebugUnitTest
./gradlew lintDebug
./gradlew assembleDebug    # android/app/build/outputs/apk/debug/learn-music-debug.apk
./gradlew assembleRelease  # signed via LEARN_MUSIC_KEYSTORE_* or gitignored android/keystore.properties
```

---

[↑ Reference Tree](../README.md) · [Operational Workflows →](../workflows/README.md)
