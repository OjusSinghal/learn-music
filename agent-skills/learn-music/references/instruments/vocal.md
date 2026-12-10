> [SKILL.md](../../SKILL.md) / [Instruments](./README.md) / **Hindustani Classical Vocal**

# Hindustani Classical Vocal Invariants (`js/vocal/*`, `js/audio/vocal_*`)

> **Isolation Mandate**: Hindustani Classical Vocal (`VOCAL_CURRICULUM_VERSION = 1`, all 9 active levels, `108` parts, `3,513` notes, `_onTickHindustani` & all `7` `tanpura_*` styles, `VocalSynthesizer`) MUST remain **100% isolated and untouched** when modifying Piano, Ukulele, or Guitar curricula or real-song audio stems.

## 1. Movable Tonic `Sa`, 12 Swaras, 22 Shrutis, 10 Thaats & 7 Taals (`js/vocal/swaras.js`)
- Canonical 12-Swara Bhatkhande system (`S, r, R, g, G, m, M, P, d, D, n, N`), 5-Limit **Just Intonation** default (`1/1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8`) + `12-TET` toggle, complete **22-Shruti** table (`SHRUTI_22`), all **10 Thaats**, and all **7 Taals / `tanpura_*` styles** (`tanpura_free`..`tanpura_ektaal`).
- Default presets: **Male** (`C#3 = MIDI 49`, Kali 1, `138.59 Hz`) and **Female** (`G#3 = MIDI 56`, Kali 4, `207.65 Hz`), plus chromatic `Sa` (`MIDI 47..60`, persisted in `localStorage["music_learner_vocal_settings_v1"]`).

## 2. Curriculum, Repertoire & Universal Movable-`Sa` Arranger
- **`js/vocal/curriculum.js`**: All **9 active levels** (`36` lessons, `108` parts, `voc_l1_1_p1..voc_l9_4_p3`, **`3,513` tonic-relative notes**), spanning all 10 Thaats, all 7 `tanpura_*` styles, and `Pa`/`Ma`/`Ni` Tanpura tunings.
- **`js/vocal/songs.js`**: `8` native Hindustani repertoire pieces (`VOCAL_SONGS`, `457` notes) with full Sthayi + Antara.
- **`js/vocal/arranger.js`**: Arranges all `8` built-in Piano songs + custom imports into monophonic (`0` overlaps) movable-`Sa` Sargam melodies with instant `transposeVocalSong()`.

## 3. Continuous Vocal Scoring & Accompaniment Toggle Immunity
- **`evaluateVocalFrame()` (`js/engine/evaluator.js`)**:
  - **Flow Hold-Coverage**: `>= 65%` Perfect-cents → `"perfect"`, `38%..65%` or Good-cents → `"good"`, `22%..38%` or shifted early/late entry → `"early"`/`"late"`, `< 22%` → `"missed"`; tiered `±30¢/±22¢/±15¢` Perfect + `+5¢` 12-TET cushion, `120 ms` attack / `80 ms` release grace, `< 0.45 s` taan 2-frame dwell, meend/andolan/gamak tolerance, zero unvoiced/breath spam.
  - **Wait Steady Pitch-Lock**: `180 ms` sustained / `85 ms` short, `1`-frame drop tolerance, `waitLockProgress ∈ [0, 1]`.
- **Accompaniment Immunity**: `#btnHandLeft` (`Tanpura`) and `#btnHandRight` (`Tabla`) toggle accompaniment stems ONLY (`setVocalLayer("tanpura"|"tabla", bool)`) — NEVER mute or disable vocal pitch scoring!

## 4. Related References
- [Vocal 6-Stage Pitch DSP & 18-Step Calibration](../dsp/vocal-dsp.md)
- Repo Docs: `docs/instruments/vocal.md`, `docs/pedagogy/vocal/README.md`, `docs/architecture/vocal/README.md`, `docs/dsp/vocal/README.md`

---

[↑ Instruments Playbook](./README.md) · [← Acoustic Guitar](./guitar.md)
