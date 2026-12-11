> [SKILL.md](../../SKILL.md) / [References](../README.md) / **Architecture Playbook**

# Architecture, Schemas & API Playbook

Use this playbook when modifying the vanilla ES-module SPA (`77` `.js` modules + `SignalsmithStretch.mjs` = `78` ES modules; `79` scanned web files; `300/300` matched DOM IDs), Song/Curriculum JSON schemas, `GameEngine`, `TempoAssistMonitor`, headphone audio/stem playback, Audio Sync / `TimingDriftMonitor`, Conservatory UI/CSS (`#studioSettingsModal`, `#tempoAssistToast`, Interactive Fretboard Lab), or `server.py` ↔ `LocalAppServer.kt` REST endpoints.

## Leaf References

- **[Core SPA, Engine, Curriculum, Gamification, Parsers & Trainer Modules](./modules-core.md)** — Responsibilities and exports for `app.js`, `curriculum/*`, `engine/*`, `gamification/*`, `songs/*`, `parser/*`, and `trainer/*`.
- **[Audio & Vendored Worklet Modules](./modules-audio.md)** — Responsibilities and exports for `js/audio/*` and `js/vendor/**`.
- **[Ukulele, Guitar & Vocal Modules](./modules-instruments.md)** — Responsibilities and exports for `js/ukulele/*`, `js/guitar/*`, and `js/vocal/*`.
- **[Song JSON, Curriculum & Chord Theory Schemas](./schemas.md)** — Canonical Piano, Ukulele, Guitar, and Vocal Song JSON schemas, anatomical invariants, and quadruple curriculum schema.
- **[Headphone Backing, Multi-Stem Audio, Karaoke & Dual-Clock Latency Sync](./audio-and-sync.md)** — Strict Backing vs. Play-Along split, `AcousticGuideSampler`, `SampledBandEngine`, `StemTrackPlayer` (`clipEndSec`, `SignalsmithStretch` `nowOut` fix), Wait Smart Split, Speaker-Safe guardrail, 60 FPS karaoke sweep, and Audio/BT sync.
- **[Conservatory Aesthetic, 4-Tier Palette, Strum Bricks & DOM Layout Invariants](./ui-and-aesthetics.md)** — Studio Obsidian colors, 4-tier subtle feedback, enlarged sentence-case timing pills, `CHORD_COLOR_PALETTE`, decoupled Open-String ivory, and strict `.app-header`/`.studio-toolbar`/`.control-dock`/modal layout rules.
- **[Backend REST API (`18 GET + 17 POST`) & Isolated Storage Contract](./api-and-storage.md)** — Exact `server.py` ↔ `LocalAppServer.kt` + `AppDataStore.kt` routes, `64 KB` Range streaming, 4-way dataset isolation, `session_recordings/`, and `learning_feedback/` + `feedback_data/` `round`/`clearedAt` anti-resurrection.

---

[↑ Reference Tree](../README.md) · [Core Modules →](./modules-core.md)
