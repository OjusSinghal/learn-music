> [Docs Hub](../README.md) / [Android](./README.md) / **6-Surface Parity & QA Guide**

# 6-Surface Browser ↔ Android Parity Contract, Kotlin Modules & QA Guide

**Mandatory Bidirectional Parity Policy**: Whenever ANY feature, bug fix, UI/UX change, REST endpoint, storage/session-recording flow, MIDI capability, DSP/calibration update, or static asset change is **completed and tested** on **either** Browser (`index.html`, `style.css`, `js/**`, `server.py`, `scripts/**`) **or** Android (`android/**`), full functional parity **MUST** be implemented and verified on the counterpart platform before committing or pushing.

---

## 1. Kotlin Source & Test Module Map (`android/app/src/`)

### Main Sources (`main/java/com/ojussinghal/learnmusic/`)
| File | Responsibility |
| :--- | :--- |
| `MainActivity.kt` | Hardware-accelerated WebView, Android 15 `enableEdgeToEdge` + `LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS` + IME `WindowInsets`, symmetric `onStart()`/`onStop()` split-screen & MIDI lifecycle (`__learnMusicOnAppPause`/`__learnMusicOnAppResume`), queued `onPermissionRequest` + permanent `RECORD_AUDIO` denial Settings dialog, Gallery/Camera OMR picker (`onShowFileChooser` + 24h camera cache pruning), `FileProvider` streaming 4-instrument ZIP & `/api/feedback/export` Share Sheet, background-safe `onRenderProcessGone`, `BuildConfig.DEBUG` console logging, wake lock, Back navigation (`__learnMusicHandleBack`). |
| `LocalAppServer.kt` | Process-scoped `127.0.0.1:18080` HTTP/1.1 loopback server (`SO_REUSEADDR`, survives `recreate()`), exact **18 GET + 17 POST** `/api/*` + `HEAD` parity, strict loopback `Host`/`Origin` `403` (zero `*` CORS), wired `AssetManager.openFd()` + `RandomAccessFile` `64 KB` chunked Range `206`/`416` streaming (multi-range `200`, cached O(1) sizing), RFC 3986 `+`-safe decode, strict HTTP/1.1 POST/TE+CL/chunked/`100-continue` framing, streaming temp-file ZIP export (`writeDatasetZipToFile`), segment-based traversal `403` guards. |
| `AppDataStore.kt` | Persistent songs, 4-way isolated datasets + sessions (`200 MB` LRU `session_recordings/` cap), isolated `filesDir/backing_cache/`, deterministic `(timestamp, id)` `FeedbackLogState` (`filesDir/learning_feedback/feedback_log.json` preserving `round`/`clearedAt`), `fd.sync()` atomic writes + `.corrupt.bak` recovery + `JSONObject.NULL`-safe helpers + reserved metric key validation. |
| `AcousticCalibrator.kt` | Pure-Kotlin `8192`-FFT Piano, Ukulele, Steel-String Guitar (`calibrateGuitar`) & Male/Female Vocal (`calibrateVocal`) calibrator; multi-format/downmixed `24 MB`-capped `readWavMono`, honest zero-anchor `calibrated: false`, clean anchor guards, Guitar wound/plain & weak-$h_1$ `pRef=max(p1,p2)` 5-pair `stringProfiles`, Vocal `tonicSaMidi`/`targetNotes[0].swaraIndex` + `v+1e-6` SFM gate + 96 kHz `tauMax`. |
| `MidiFileParser.kt` | Pure-Kotlin SMF parser (`/api/parse-midi`): multi-tempo piecewise integration, `[25, 220]` BPM clamp, GM drum ch 10 exclusion, overlapping/unclosed notes, VLQ/EOT/SMPTE/running-status guards, `[36, 96]` 61-key clamping. |
| `AndroidMidiBridge.kt` | Native USB-C/OTG & BLE MIDI bridge: `PendingOpenTracker` stale-callback guard, per-port `MidiStreamParser` with aborted-SysEx recovery, Android-exclusive init (no Web MIDI double-fire), 7-bit velocity `1` normalization, `onNoteOff` release, `#studioMidiBadge`. |
| `AudioRouteMonitor.kt` | Native `AudioDeviceCallback` BT A2DP/BLE/Wired/Speaker monitor: API 33+ `getAudioDevicesForAttributes` active media routing, API 31–35 `MODE_NORMAL` SCO false-positive fix + dynamic comm-device/mode/SCO listeners → `window.__learnMusicOnAudioRouteChange` (trusting explicit boolean `isBluetoothOutput`), `getAudioRoutingInfo()`, call/redirect-safe `ensureA2dpMediaMode()`. |
| `AndroidJsBridge.kt` | `window.LearnMusicAndroid` JS bridge (`setKeepScreenOn`, `getAudioRoutingInfo`, `ensureA2dpMediaMode`, `downloadDatasetZip` for all 4 instruments, `exportManifestJson`, `getConnectedMidiDevices`). |

### JUnit 4 Test Suites (`test/java/com/ojussinghal/learnmusic/` — `8` Suites)
1. `LocalAppServerTest.kt` — Concurrent assets + 4-way Piano/Ukulele/Guitar/Vocal isolation tests.
2. `LocalAppServerRangeAndMediaTest.kt` — Media MIME (`.m4a/.opus/.sf3/.wasm`), `64 KB` Range `206`/`416`, `/api/backing/packs` & `403` traversal tests.
3. `FeedbackApiAndStoreTest.kt` — Feedback CRUD/upsert/`400` validation, filters/summary/export, `round`/`clearedAt` preservation, atomic isolation & `l1_l2` Range `206`.
4. `AcousticCalibratorTest.kt` — Piano, Ukulele, Steel-String Guitar & Male/Female Vocal calibration tests.
5. `MidiFileParserTest.kt` — Multi-tempo, GM drums, VLQ, running-status, and clamping tests.
6. `AudioRouteMonitorTest.kt` — Route classifier, priority, SCO guard & JSON escaping tests.
7. `AndroidJsBridgeTest.kt` — JS bridge contract & error-handling tests.
8. `AndroidMidiBridgeTest.kt` — Stale-open tracker & `MidiStreamParser` SysEx recovery tests.

---

## 2. Six-Surface Parity Matrix

| Parity Surface | Browser / Desktop | Android | Mandatory Sync Rule |
| :--- | :--- | :--- | :--- |
| **1. Web Assets & Packaging** | `index.html`, `style.css`, `js/**` (`78` ES modules incl. `real_songs_l3.js`, `timing_drift_monitor.js`, `tempo_assist_monitor.js`, `SignalsmithStretch.mjs`; `79` scanned web files), `assets/soundfonts/studio_band.sf3`, `audio_backing/{l1_l2,l3_l4}/` (`50` `.m4a` stems `16.28 MiB`), `songs_data/`, `samples/` | `build.gradle.kts` (`syncWebAssets` + `noCompress`), `strings.xml`, `LocalAppServer.kt` (`guessMimeType`) | Register every new asset dir/extension in `syncWebAssets`, `guessMimeType`, and `noCompress`; keep `audio_packs/`, `feedback_data/`, `learning_feedback/feedback_log.json`, and retired `demos/` excluded. |
| **2. REST API & Storage** | `server.py` | `LocalAppServer.kt` + `AppDataStore.kt` | Exact 1:1 **18 GET + 17 POST** routes, `HEAD`, `round`/`clearedAt` feedback anti-resurrection, `64 KB` streaming Range `206`/`416`, loopback `Host`/`Origin` `403`, atomic writes & 4-way isolation. |
| **3. Acoustic Calibration** | `scripts/calibrate_{and_benchmark,ukulele,guitar,vocal}.py` | `AcousticCalibrator.kt` | Mirror every FFT size, harmonic count, HPF/gate constant, Guitar 5-pair & Vocal tonic/SFM formula 1:1. |
| **4. MIDI Parsing & Hardware** | `server.py`, `js/parser/midi.js`, `js/audio/midi.js` | `MidiFileParser.kt`, `AndroidMidiBridge.kt` | Preserve `[36, 96]` octave folding, multi-tempo timing, GM drum exclusion & live Note-On/Off parity. |
| **5. Native Bridges, Routing & Touch** | `js/app.js`, `js/audio/mic.js`, `style.css`, `PointerEvent`s | `MainActivity.kt`, `AudioRouteMonitor.kt`, `AndroidJsBridge.kt`, `AndroidManifest.xml`, `res/xml/*`, `res/values-v35/themes.xml` | Guard all `window.LearnMusicAndroid.*` calls; preserve `handleNativeBack()` modal/popover/toast/Lab dismissal (`#studioSettingsModal`, `#tempoAssistToast`, `#timingDriftToast`, Interactive Fretboard Lab), `PointerEvent` multi-touch + `pan-x` scroll on all 4 docks, `env(safe-area-inset-*)`, `100dvh`, non-overlapping dead-center `.stage-bottom-bar` lyrics, and disabled Auto Backup (`allowBackup="false"`). |
| **6. Dual-Platform Tests** | `agent-skills/learn-music/scripts/verify_piano_app.sh` (6 stages) | `8` JUnit suites (`87` tests via `./gradlew testDebugUnitTest`) + Lint + APK + Pixel 6 API 35 ARM64 AVD | Mirror coverage for every new route, DSP constant, bridge, or UI lifecycle rule in both suites. |

---

## 3. Local macOS Android QA Toolchain & Regression Prevention

### 3.1 Why Earlier Android-Only Bugs Slipped Through (`91e778f`, `836e001`)
Across 9 desktop feature commits (`d3053bf`..`95180f2`), Android Kotlin/Gradle files were edited without a local JDK/SDK, so `verify_piano_app.sh` Stage 5 only ran static regex checks while skipping Gradle. Two remote agent passes (`91e778f`, `836e001`) later caught defects across **8 categories**: (1) API 31–35 Bluetooth SCO / `AudioRouteMonitor` routing, (2) Activity `onStart`/`onStop`, permission queueing, `onRenderProcessGone` & Android 15 edge-to-edge lifecycle, (3) loopback `Host`/`Origin` `403` security, `openFd()` FD/Range streaming & HTTP/1.1 framing, (4) `fd.sync()` atomic storage, `JSONObject.NULL` & `200 MB` LRU session caps, (5) Python ↔ Kotlin calibration drift, (6) USB/BLE MIDI stale-open races & SMF multi-tempo/VLQ edge cases, (7) APK size leaks (`demos/`, unused `audio_dataset/`) & adaptive monochrome icons, and (8) mobile WebView CSS/touch (`100dvh`, safe-area insets, scrollable docks, suspended `AudioContext` auto-resume).

### 3.2 Zero-`sudo` Local macOS Android Verification Setup
This Apple Silicon Mac now hosts a complete user-local Android toolchain (auto-detected by `verify_piano_app.sh` Stage 5 with zero env vars required):
- **Temurin JDK 17 (arm64)**: `~/Library/Java/JavaVirtualMachines/temurin-17.jdk`
- **Android SDK & Build Tools**: `~/Library/Android/sdk` (`cmdline-tools/latest`, `platform-tools` / `adb`, `platforms;android-35`, `build-tools;34.0.0` & `35.0.0`, plus gitignored `android/local.properties`)
- **Local Emulator AVD**: `emulator` + `system-images;android-35;google_apis;arm64-v8a` → Pixel 6 API 35 ARM64 AVD (`learn_music_api35`, HVF-accelerated)
- **What Runs Locally (Verified on Integrated Levels 1–3 + Tasks #1–#4)**:
  - `./gradlew testDebugUnitTest --rerun-tasks --no-daemon`: **`87/87` JUnit PASS** (`0` fail, `0` err, `0` skip) across all 8 suites (incl. `LocalAppServerTest` verifying `real_songs_l3.js`, `l3_l4` stems, and `34/16/50` backing packs).
  - `./gradlew lintDebug` + `lintVitalRelease`: **`0` errors** (3 benign `GradleDependency` notices).
  - `./gradlew assembleDebug` (`30.46 MiB`) + unsigned `assembleRelease` w/ R8 (`27.51 MiB`): `139` `assets/www/` entries (`77` js/mjs, `50` `.m4a` stems, `1` `studio_band.sf3`), **`51/51` `noCompress` `ZIP_STORED`**, **`0` forbidden leaks**.
  - **Live Pixel 6 Android 15 (API 35) Emulator E2E**: Cold launch `917 ms`, **`0` crashes / JS errors** in `adb logcat`, live `127.0.0.1:18080` `LocalAppServer.kt` serving `/api/backing/packs` (`34/16/50`), `206`/`416` Range streaming on `l3_l4/*.m4a`, `403` cross-origin rejection, `LearnMusicAndroid.getAudioRoutingInfo()`, Level 3 active & Levels 4–9 Coming Soon, Task #1 zero chord pills on Ukulele L1.1 Solo, and Task #3 non-pausing `#timingDriftToast` (`38 px` landscape, `0` overlap) dismissed cleanly via hardware `KEYCODE_BACK`; emulator shut down cleanly via `adb emu kill` after runs.
- **Hardware-Only Scope**: Physical Bluetooth A2DP/SCO earbud radios, physical USB/BLE MIDI plug-in, OEM mic AGC/AEC, and signed release builds (without keystore credentials) remain hardware/credential-bound.

---

[↑ Android Hub](./README.md) · [← Architecture Hub](../architecture/README.md)
