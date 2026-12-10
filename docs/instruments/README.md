> [Docs Hub](../README.md) / **Instruments**

# Instruments Hub — Conventions, Canvases, Docks, Arrangers & Tuners

Music Learner supports four instruments from one shared codebase with hot-swappable renderers, interactive bottom docks, headphone backing tracks, calibrated acoustic DSP, and isolated progress stores.

## Pitch Mapping & Coordinate Quick Reference

| Instrument | Tuning / Compass | Coordinate System | Dedicated Guide |
| :--- | :--- | :--- | :--- |
| **61-Key Piano** | `C2–C7` (`MIDI 36..96`) | `key61 = midi - 35` (`#1 = C2`, `#25 = C4`, `#34 = A4 440 Hz`, `#61 = C7`) | [`piano.md`](./piano.md) |
| **High-G Ukulele** | `G4–C4–E4–A4` (frets `0..12`, `MIDI 60..81`; Low-G `G3=55` DSP extensible) | Tab `0=A4(69), 1=E4(64), 2=C4(60), 3=G4(67)`; Chord arrays `[G,C,E,A]` via `gceaToTabOrder` | [`ukulele.md`](./ukulele.md) |
| **Steel-String Guitar** | `E2–A2–D3–G3–B3–E4` (frets `0..12`, `MIDI 40..76`; Drop-D/Alt `MIDI 38..79`) | Tab `0=E4(64)..5=E2(40)`; Chord arrays `[E2..E4]` via `eadgbeToTabOrder`; 4 strict indexing rules | [`guitar.md`](./guitar.md) |
| **Hindustani Vocal** | Movable `Sa` (`MIDI 47..60`; Male `C#3=49` / Female `G#3=56`), 3 Saptaks `ṃ/P̣..Ṗ` | 12-Swara Bhatkhande (`S..N`), 5-Limit JI default + `12-TET` toggle, 22 Shrutis, 10 Thaats, 7 Taals | [`vocal.md`](./vocal.md) |

---

[↑ Docs Hub](../README.md) · [Piano →](./piano.md)
