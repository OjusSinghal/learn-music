> [← Project README](../README.md) · [Agent Skill Hub](../agent-skills/learn-music/SKILL.md)

# Music Learner — Documentation Hub

Welcome to the nested documentation tree for **Music Learner** (Piano, Ukulele, Steel-String Acoustic Guitar & Hindustani Classical Vocal Conservatory — Browser & Native Android). High-level hubs route directly to focused, scannable topic guides and deep engineering research.

---

## Domain Hubs

| Domain | Hub | What Lives Here |
| :--- | :--- | :--- |
| **System Architecture** | [`docs/architecture/README.md`](./architecture/README.md) | 4-instrument SPA overview, stereo headphone backing & stem engine, Audio/BT sync, UI/aesthetic invariants, `18 GET + 17 POST` REST API, score ingestion/OMR, and Vocal architecture blueprint |
| **Instruments** | [`docs/instruments/README.md`](./instruments/README.md) | Pitch mapping, coordinate conventions, tab/staff/pitch-lane renderers, bottom docks, arrangers, and interactive tuners for Piano, Ukulele, Guitar & Vocal |
| **Pedagogy & Curricula** | [`docs/pedagogy/README.md`](./pedagogy/README.md) | Researched L1–L2 real-song curricula + L3–L9 roadmap, full L1–L9 Vocal syllabus, piano fingering research, chord ladders, and per-instrument syllabi |
| **Acoustic DSP & Calibration** | [`docs/dsp/README.md`](./dsp/README.md) | Physics, 6/7-stage polyphonic & vocal pitch pipelines, tuner DSP, Data Trainer protocols (`28/31/36/18` steps), and quantitative benchmarks |
| **Native Android & Parity** | [`docs/android/README.md`](./android/README.md) | Kotlin/Gradle single-source packaging, 6-surface Browser ↔ Android parity contract, `LocalAppServer.kt`, `AcousticCalibrator.kt`, `AudioRouteMonitor.kt`, and JUnit suites |

---

## Co-Located Repository & Skill Docs

- **[Project Overview & Quick Start](../README.md)** — Executive landing page, quick start, and top-level map.
- **[Attributions & Open Licenses](../ATTRIBUTIONS.md)** — Verified 2026 Public Domain tracks, strict-MIT `MuseScore_General.sf3`, Apache-2.0/MIT audio engines, and local factory licenses.
- **[Vendored Library Licenses](../js/vendor/LICENSES.md)** — Full license texts for `SpessaSynth`, `stb-vorbis`, `fflate`, and `SignalsmithStretch`.
- **[Learning Feedback Store](../learning_feedback/README.md)** — `POST/GET /api/feedback` & `/api/feedback/export` schema, `round`/`clearedAt` anti-resurrection parity, and reset workflow.
- **[Learning Feedback Archive](../feedback_data/README.md)** — Historical round snapshots (`round_1_ukulele_l1_l2_2026-12-09.json`, excluded from APK bundling).
- **[9-Level Pedagogy & Chord Theory Roadmap](./pedagogy/roadmap/README.md)** — Authoritative L1–L9 Piano, Ukulele & Guitar pedagogy invariants, difficulty guardrails, Spiral Repertoire, and `#chordUnlockModal` design.
- **[Antigravity Agent Skill (`learn-music`)](../agent-skills/learn-music/SKILL.md)** — Concise AI agent skill hub mirrored byte-for-byte with `~/.gemini/config/skills/learn-music/`.
