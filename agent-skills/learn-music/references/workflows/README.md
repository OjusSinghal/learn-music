> [SKILL.md](../../SKILL.md) / [References](../README.md) / **Operational Workflows**

# Operational Runbooks & Verification Workflows

## 1. Automated 6-Stage Verification Suite (`scripts/verify_piano_app.sh`)
Always run after edits and confirm **100% (6/6) PASS**:
```bash
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh
# Append --with-apk when JDK 17 + Android SDK are installed:
bash ~/.gemini/config/skills/learn-music/scripts/verify_piano_app.sh --with-apk
```

### What the 6 Stages Enforce
1. **Stage 1 — Static Python, Brand, Nested Docs, Links, Assets & Layout**: Compiles all `7` Python files; 0-legacy-brand global scan across repo + skill (filenames & contents); `ThreadingTCPServer(q=128)`; nested `docs/` hubs (`docs/README.md`, `architecture/`, `instruments/`, `pedagogy/`, `dsp/`, `android/`) + zero broken relative markdown links & zero `file://` URLs across all repo & skill `.md` files; `ATTRIBUTIONS.md`, `learning_feedback/README.md`, `feedback_data/` archive, `js/vendor/LICENSES.md`; `chord_theory.js`, `real_songs_l1_l2.js`, `real_songs_l3.js`, `timing_drift_monitor.js`, `tempo_assist_monitor.js`, `feedback.js`, `acoustic_guide_sampler.js`, `studio_band.sf3`, all `34` `l1_l2/` (`<= 12 MiB`) + `16` `l3_l4/` (`<= 6 MiB`) `.m4a` stems; Ukulele Stage 1b/4/5/6 JS↔Python parity; zero harsh reds/alerts/confirms across all `79` web files; `300/300` matched DOM IDs and `.app-header` (exact 11 global IDs) / minimal `.studio-toolbar` (asserting `#btnOpenTrainer` is excluded) / `#studioSettingsModal` / `#tempoAssistToast` / `#timingDriftToast` / `#fretboardLabHeader` / airy 2-row `.control-dock` / modal placement invariants.
2. **Stage 2 — Headless ES Module Validation in `jsc`**: Dynamically imports all `77` `.js` modules under `js/**` + `SignalsmithStretch.mjs` (`78` ES modules total) in macOS JavaScriptCore + verifies 4-instrument Studio sub-bar mutual exclusion (`l3_4_p4`, `uku_l3_4_p4`, `gtr_l3_4_p4`, `voc_l9_4_p3`).
3. **Stage 3 — 4-Instrument Curriculum (L1–L3 + Vocal L1–L9), DSP, Chord Gating, Single-Lane Hand Gating, `TimingDriftMonitor`, `TempoAssistMonitor`, Fretboard Lab Highlight Suppression, Audio Sync & Gamification Suite**: Verifies Piano/Ukulele/Guitar L1–L3 real-song curricula (`36` lessons / `113` parts / `10,289` notes / `50` stems, `0%` bleed, `0.000 ms` sync, `0` repetitive identical parts), Coming Soon L4–L9 roadmap stubs (`18` stubs via `LEVELS_4_TO_9_ROADMAP`), Vocal L1–L9 untouched (`3,513` notes → `72` active lessons / `221` parts / `13,802` notes total), strict chord-label gating on individual-note parts, single-lane `NoteEvaluator.getSongAvailableHands` + `GameEngine` toggle gating (Vocal exempt), `TempoAssistMonitor` (`-25%` majority-wrong, passive guard, strum dedup, floor/cooldown/suppression), `GameEngine.setLiveKeyboardHighlightsEnabled(false)` preserving `previewChordOnFretboard`, non-pausing `TimingDriftMonitor`, `NoteEvaluator` Flow beat-clustering + `#5a/#5b/#5c`, `SignalsmithStretch.mjs` clipped `0.85×` Part 1 audio, `StemTrackPlayer` `clipEndSec`, `GameEngine` karaoke sweep, `CHORD_COLOR_PALETTE` & enlarged sentence-case feedback pills, `ProgressManager` `curriculumVersion: 3` additive L3 preserving L1–L2 mastery & `l2_4_p4 → l3_1_p1`, `SessionFeedbackManager` `round`/`clearedAt` anti-resurrection, `AcousticGuideSampler`, Tuners, and Audio Sync.
4. **Stage 4 — Concurrent `:8080` HTTP Routes**: Exercises live HTTP endpoints (static assets, `l1_l2/` & `l3_l4/` `.m4a` stems, `real_songs_l3.js`, `timing_drift_monitor.js`, `tempo_assist_monitor.js`, SoundFont manifest, `/api/feedback`, `/api/feedback/export`, `/api/backing/packs`, 4-way dataset & session routes).
5. **Stage 5 — Browser ↔ Android Parity Audit**: Verifies exact `18 GET + 17 POST` `/api/*` equality, `round`/`clearedAt` parity, `l3_l4` backing inventory parity, `syncWebAssets` + `noCompress` + `.gitignore` exclusions, MIME coverage, `strings.xml`, Kotlin test files (incl. `tempo_assist_monitor.js` & `timing_drift_monitor.js` in `LocalAppServerTest.kt`), Python↔Kotlin calibration & MIDI constants, mobile touch & `handleNativeBack()` (incl. `#studioSettingsModal`, Interactive Fretboard Lab, `#tempoAssistToast` & `#timingDriftToast`), zero legacy brand in `android/`, and executes `./gradlew testDebugUnitTest` (`87/87` tests; plus `assembleDebug` with `--with-apk`) automatically whenever JDK 17 + Android SDK are present.
6. **Stage 6 — Nested Docs & Skill Mirror Synchronization**: Confirms `README.md`, nested `docs/**/*.md`, `~/.gemini/config/skills/learn-music/**`, and repo `agent-skills/learn-music/**` are up-to-date and 100% byte-for-byte identical.

---

## 2. Offline Calibration, Benchmarks & Session Forensics
```bash
# Piano 61-key calibration & LOOCV benchmark (28 WAVs in audio_dataset/samples/)
python3 /Users/ojus/official/piano-app/scripts/calibrate_and_benchmark.py

# Ukulele real-WAV calibration (31 WAVs) & OOD synthetic benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --real-wavs
python3 /Users/ojus/official/piano-app/scripts/calibrate_ukulele.py --synthetic-benchmark

# Steel-String Acoustic Guitar OOD synthetic benchmark & real-guitar calibration
python3 /Users/ojus/official/piano-app/scripts/calibrate_guitar.py --synthetic-benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_guitar.py --real-wavs

# Hindustani Vocal 5-model synthetic ablation & real-voice calibration
python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --synthetic-benchmark
python3 /Users/ojus/official/piano-app/scripts/calibrate_vocal.py --real-wavs

# Offline last-session practice analysis (piano | ukulele | guitar | vocal)
python3 /Users/ojus/official/piano-app/scripts/analyze_session.py --list
python3 /Users/ojus/official/piano-app/scripts/analyze_session.py --latest
```

---

## 3. Starting / Restarting the Local Server (`port 8080`) & macOS App
1. Check existing process: `lsof -i :8080`
2. Start server as daemon: `cd /Users/ojus/official/piano-app && python3 server.py 8080`
3. Verify HTTP `200` with Python stdlib (remember `curl` is not on default `PATH`):
   ```bash
   python3 -c '
   import urllib.request
   for path in ("/", "/api/dataset/guitar/summary", "/api/dataset/vocal/summary"):
       with urllib.request.urlopen("http://127.0.0.1:8080" + path) as r:
           print(path, r.status)
   '
   ```
4. **One-Click macOS App (`/Applications/Learn Music.app`)**: Runs `scripts/macos/launch.sh` (`bash scripts/macos/launch.sh --stop` stops `:8080`; rebuild via `bash scripts/macos/build_app.sh`).

---

## 4. Feedback Round Archival & BYO Song Factory
- **Archiving a Feedback Round**: Follow `learning_feedback/README.md` — snapshot `learning_feedback/feedback_log.json` to `feedback_data/round_<N>_<instrument>_<scope>_<YYYY-MM-DD>.json`, increment `round`, set `clearedAt` to current ISO UTC, and clear `entries: []` so `SessionFeedbackManager` purges stale browser cache entries cleanly.
- **Local `$0.00` BYO Song Pack Importer**: `python3 tools/import_byo_song.py --help | --check` writes strictly to `.gitignore`d `audio_packs/<song_id>/` (integrating with optional out-of-repo `~/music-factory/`).

---

## 5. Skill Mirror Sync Command
Always keep `~/.gemini/config/skills/learn-music/` and `/Users/ojus/official/piano-app/agent-skills/learn-music/` **100% byte-for-byte identical**:
```bash
rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' \
  ~/.gemini/config/skills/learn-music/ \
  /Users/ojus/official/piano-app/agent-skills/learn-music/
diff -rq -x '.DS_Store' -x '__pycache__' \
  ~/.gemini/config/skills/learn-music/ \
  /Users/ojus/official/piano-app/agent-skills/learn-music/
```

---

[↑ Reference Tree](../README.md) · [← Android Parity Playbook](../android/README.md)
