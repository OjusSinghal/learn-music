> [Docs Hub](../README.md) / [Instruments](./README.md) / **Hindustani Classical Vocal**

# Hindustani Classical Vocal (Movable Tonic `Sa`, 12 Swaras, 22 Shrutis, 10 Thaats & 7 Taals)

## 1. Swara, Tuning & Tonic Conventions (`js/vocal/swaras.js`)
- **12-Swara Bhatkhande System**: `S, r, R, g, G, m, M, P, d, D, n, N`, spanning 3 Saptaks (`Mandra ṃ/P̣..Ṇ`, `Madhya S..N`, `Taar Ṡ..Ṗ`, `swaraOffset ∈ [-7..+19]`).
- **5-Limit Just Intonation Default + `12-TET` Toggle**: Canonical JI ratios (`1/1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8`), complete **22-Shruti** table (`SHRUTI_22`), all **10 Bhatkhande Thaats**, and all **7 Taals / `tanpura_*` styles** (*Free Alap, Keherwa, Dadra, Rupak, Jhaptaal, Ektaal, Teentaal*).
- **Movable Tonic `Sa` Presets**: **Male** (`C#3 = MIDI 49`, Kali 1, `138.59 Hz`) and **Female** (`G#3 = MIDI 56`, Kali 4, `207.65 Hz`), plus chromatic `Sa` (`MIDI 47..60`, persisted in `localStorage["music_learner_vocal_settings_v1"]`).

## 2. Pitch-Lane Canvas, 25-Pad Swara Board, Native Repertoire & `VocalArranger`
- **60 FPS Retina Vocal Pitch-Lane Canvas (`js/vocal/renderer.js` — `VocalPitchRenderer`)**: Dynamic 3-Saptak pitch canvas (`Mandra` → `Madhya` → `Taar`), prominent Achal `Sa`/`Pa` anchor lines, left Bhatkhande Swara rail (Latin Sargam + Devanagari + vector diacritics), Taal cycle barlines + **`Sam (✕)` / `Khali (○)` / `Taali (2,3)`** badges, top Raga/Thaat/Taal/`Sa` HUD chip, sustained swara ribbons with live coverage fill & `Meend` curves, Wait-mode breathing pitch-lock halo (`waitLockProgress`), parabolic acoustic-ivory guide orb (`computeBallPosition`), real-time continuous sung pitch curve ribbon, enlarged sentence-case timing pills, and live Swara + Cents + Ornament mini tuner capsule.
- **Interactive 25-Pad 3-Saptak Harmonium / Swara Dock (`js/vocal/swara_board.js`)**: `#vocalSwaraBoard` (`142px` desktop / `104px` short landscape, horizontal `pan-x` touch scroll on phones) with `25` chromatic pads (`-5..+19`, `P̣..Ṗ`), `22px` live sung-pitch rail + orb + Swara/cents needle, and full multi-touch `PointerEvent`s.
- **Native Repertoire (`js/vocal/songs.js`) & Universal Movable-`Sa` `VocalArranger` (`js/vocal/arranger.js`)**: `8` native Hindustani repertoire pieces (`457` notes: Raga Bandishes, Sargam Geet & Drut Tarana across Yaman, Bhupali, Bhairav, Bhimpalasi, Malkauns, Khamaj, Bageshri, and Desh) PLUS all `8` built-in Piano songs & custom imports auto-arranged into monophonic (`0` overlaps) movable-`Sa` Sargam melodies with real-time `transposeVocalSong()`.
- **Complete Isolation Guarantee**: Vocal's 9-level curriculum (`36` lessons, `108` parts, `3,513` notes, `VOCAL_CURRICULUM_VERSION = 1`) and stereo 4-string Jawari Tanpura + Sa-tuned Tabla accompaniment (`_onTickHindustani`) remain 100% isolated from Piano/Ukulele/Guitar curriculum updates; `#btnHandLeft` (`Tanpura`) and `#btnHandRight` (`Tabla`) toggle accompaniment only and NEVER mute vocal scoring.

## 3. Related Deep-Dives
- [Hindustani Vocal 9-Level Curriculum, 10 Thaats & 8 Bandishes](../pedagogy/vocal/README.md)
- [Hindustani Vocal Full-Stack Architecture Blueprint](../architecture/vocal/README.md)
- [Hindustani Vocal Acoustics, 6-Stage Pitch DSP & 18-Step Protocol](../dsp/vocal/README.md)

---

[↑ Instruments Hub](./README.md) · [← Acoustic Guitar](./guitar.md)
