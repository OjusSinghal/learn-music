> [Docs Hub](../README.md) / **Native Android & Parity**

# Native Android App Architecture & Browser ↔ Android Parity (`android/`)

The native Kotlin Android application (`com.ojussinghal.learnmusic`, `minSdk 26` / Android 8.0 through `targetSdk 35` / Android 15, `app_name = "Music Learner"`) delivers **100% of Piano, Ukulele, Acoustic Guitar, and Hindustani Vocal features offline** (with optional internet for Gemini Vision OMR) using the exact same single-source-of-truth web codebase.

## Guides
- **[6-Surface Browser ↔ Android Parity Contract, Kotlin Architecture & QA Guide](./parity-and-qa.md)** — Complete parity matrix across assets, REST API/storage, calibration math, MIDI, native bridges/audio routing, mobile touch/Android 15 edge-to-edge, 8 JUnit suites, and regression prevention.

---

## Single-Source Packaging Overview (`android/app/build.gradle.kts`)
- Gradle `syncWebAssets` bundles `index.html`, `style.css`, all `76` ES modules under `js/` + `SignalsmithStretch.mjs` (incl. `real_songs_l3.js`, `timing_drift_monitor.js`, and `js/vendor/` SpessaSynth & SignalsmithStretch worklets), `assets/` (`8.87 MiB` stereo MIT `assets/soundfonts/studio_band.sf3`), `audio_backing/` (`50` `.m4a` stems `16.28 MiB`: `34` in `l1_l2/` + `16` in `l3_l4/`), `songs_data/`, and `samples/` into `assets/www/`.
- **Explicit Exclusions**: Never bundles retired `audio_backing/demos/`, unused `audio_dataset/*calibrated_profile.json`, `feedback_data/`, `.gitignore`d `audio_packs/`, `learning_feedback/feedback_log.json`, or `*.tmp`.
- **`noCompress` Media Optimization**: `androidResources { noCompress += listOf("m4a", "opus", "webm", "ogg", "mp3", "aac", "sf3", "sf2", "wasm") }` ensures `AssetManager.openFd()` streams media directly with zero ZIP decompression overhead.

## Building & Testing the Android APK
```bash
cd /Users/ojus/official/piano-app/android
./gradlew testDebugUnitTest
./gradlew lintDebug
./gradlew assembleDebug    # android/app/build/outputs/apk/debug/learn-music-debug.apk
./gradlew assembleRelease  # signed via LEARN_MUSIC_KEYSTORE_* or gitignored android/keystore.properties
```

---

[↑ Docs Hub](../README.md) · [6-Surface Parity & QA Guide →](./parity-and-qa.md)
