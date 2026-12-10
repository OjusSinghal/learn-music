> [SKILL.md](../../SKILL.md) / [References](../README.md) / **Instruments Playbook**

# 4-Instrument Conventions, Curricula & Arranger Invariants

Read the relevant instrument sheet before modifying curricula, chord dictionaries, arrangers, tab/staff/pitch-lane renderers, interactive bottom docks, or tuners.

| Instrument | Reference Sheet | Active Scope | Repo Deep-Dives |
| :--- | :--- | :--- | :--- |
| **61-Key Piano** | [`piano.md`](./piano.md) | `MIDI 36..96`, L1–L3 active (`38` parts, `1,902` white-key notes) + L4–L9 roadmap | `docs/instruments/piano.md`, `docs/pedagogy/piano/README.md` |
| **High-G Ukulele** | [`ukulele.md`](./ukulele.md) | `G4–C4–E4–A4`, L1–L3 active (`37` parts, `3,677` notes, `798` bricks) + L4–L9 roadmap, 2+2 Tuner (`95 Hz` HPF) | `docs/instruments/ukulele.md`, `docs/pedagogy/ukulele/README.md` |
| **Steel-String Guitar** | [`guitar.md`](./guitar.md) | `E2–A2–D3–G3–B3–E4`, 4 indexing rules, `305` chords, L1–L3 active (`38` parts, `4,710` notes, `812` bricks) + L4–L9 roadmap, 3+3 Tuner (`48 Hz` HPF) | `docs/instruments/guitar.md`, `docs/pedagogy/guitar/README.md` |
| **Hindustani Vocal** | [`vocal.md`](./vocal.md) | Movable `Sa`, 12-Swara JI/12-TET, 22 Shrutis, 10 Thaats, 7 Taals, **all 9 active levels** (`108` parts, `3,513` notes — **100% isolated!**) | `docs/instruments/vocal.md`, `docs/pedagogy/vocal/README.md` |

- **Critical Engine Rule**: `GameEngine.loadSong()` **MUST skip** `PianoFingeringEngine.ensureSongFingering()` whenever `song.instrument === "ukulele" || song.instrument === "guitar" || song.instrument === "vocal"`.
- **Master 9-Level Pedagogy Source**: `docs/pedagogy/roadmap/README.md` and `js/curriculum/chord_theory.js` (`CHORD_THEORY_CATALOG`: `20` Piano, `22` Ukulele, `22` Guitar; `CHORD_COLOR_PALETTE`: `27` hues; `LEVELS_4_TO_9_ROADMAP`: `18` Coming Soon stubs).

---

[↑ Reference Tree](../README.md) · [Piano →](./piano.md)
