> [Docs Hub](../README.md) / **Architecture**

# System Architecture Hub

End-to-end architecture for the zero-dependency vanilla ES-module SPA (`74` `.js` modules + `SignalsmithStretch.mjs`), pure-Python 3 desktop server (`server.py`), stereo headphone audio/stem engine, conservatory UI & practice system, score ingestion pipeline, and Hindustani Vocal full-stack blueprint.

## Architecture Guides

- **[System Overview, Navigation, Gamification & Project Tree](./system-overview.md)** — 4-instrument SPA dataflow diagram, Minimal Home / Learn / Songs / Studio layout, 4-way isolated `ProgressManager`, optional per-session feedback (`SessionFeedbackManager`), automatic session recording, and complete repository layout.
- **[Headphone Backing Band, Multi-Stem Audio, Karaoke & Latency Sync](./audio-and-backing.md)** — Strict Backing vs. Play-Along split, `AcousticGuideSampler`, MIT `studio_band.sf3` (`SampledBandEngine`), `StemTrackPlayer` (`clipEndSec`/`SignalsmithStretch`), stall-guarded Audio-Master Flow clock, Wait Smart Split, Speaker-Safe guardrail, 60 FPS karaoke sweep, and Audio/Bluetooth Latency Sync.
- **[Conservatory UI, Feedback Palette, Practice Modes & Controls](./ui-and-practice.md)** — Studio Obsidian & Acoustic Ivory tokens, canonical 4-tier subtle feedback colors, enlarged sentence-case timing pills, `CHORD_COLOR_PALETTE`, continuous strum bricks vs. arpeggios, `#chordUnlockModal`, Flow/Wait scoring, and Studio keyboard shortcuts.
- **[HTTP REST API (`18 GET + 17 POST`) & Score Ingestion / OMR](./api-and-ingestion.md)** — Full endpoint contract (`server.py` ↔ `LocalAppServer.kt`), `64 KB` chunked Range streaming, MIDI/MusicXML/Gemini Vision OMR/QuickComposer parsers, and `$0.00` local BYO song factory (`tools/import_byo_song.py`).
- **[Hindustani Classical Vocal Architecture Blueprint](./vocal/README.md)** — Dedicated 5-part blueprint covering preservation invariants, module ownership, UI/DOM contract, frozen data schemas, REST parity, and verification spec.

---

[↑ Docs Hub](../README.md) · [System Overview →](./system-overview.md)
