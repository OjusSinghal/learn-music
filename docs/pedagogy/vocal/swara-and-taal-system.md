> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Vocal Pedagogy](./README.md)

# Hindustani Vocal — Swara, Saptak, 10-Thaat & Tanpura/Tabla System

## 2. Swara, Saptak, Bhatkhande Notation & 10-Thaat System (`js/vocal/swaras.js`)

### 2.1 Exact 12-Swara Table (5-Limit Just Intonation vs. 12-TET)

Every swara is indexed `0..11` in semitones above Madhya **Shadja (`Sa = 0`)**. The ASCII code uses the canonical unambiguous Hindustani convention: Achal (immovable) swaras **`S`, `P`** are uppercase; the **lower** variant of every movable swara is lowercase (**`r, g, m, d, n`** — Komal `re/ga/dha/ni` and Shuddha `ma`); the **higher** variant is uppercase (**`R, G, M, D, N`** — Shuddha `Re/Ga/Dha/Ni` and Tivra `Ma`).

| `swaraIndex` | Code | Latin Sargam | Devanagari (Bhatkhande) | Bhatkhande Mark | Full Sanskrit Name | Category (`swaraRole`) | JI Ratio | JI Cents | 12-TET Cents | `ΔJI` (cents) | Context Shruti Note |
| :---: | :---: | :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `0` | `S` | `Sa` | `सा` | Plain (Achal) | Shadja | `achal` | `1/1` | `0.00¢` | `0¢` | `0.00¢` | Immutable tonic pillar |
| `1` | `r` | `re` | `रे॒` | Komal underline (`\u0952` / `r̲`) | Komal Rishabh | `komal` | `16/15` | `111.73¢` | `100¢` | `+11.73¢` | Ati-komal `256/243` (`90.2¢`) in Bhairav/Todi |
| `2` | `R` | `Re` | `रे` | Plain | Shuddha Rishabh | `shuddha_poorvang` | `9/8` | `203.91¢` | `200¢` | `+3.91¢` | Soft `10/9` (`182.4¢`) in Desh/Kafi |
| `3` | `g` | `ga` | `ग॒` | Komal underline (`\u0952` / `g̲`) | Komal Gandhar | `komal` | `6/5` | `315.64¢` | `300¢` | `+15.64¢` | Ati-komal `32/27` (`294.1¢`) in Darbari |
| `4` | `G` | `Ga` | `ग` | Plain | Shuddha Gandhar | `shuddha_poorvang` | `5/4` | `386.31¢` | `400¢` | `-13.69¢` | Pure `5:4` sweet resonance in Yaman/Bhupali |
| `5` | `m` | `ma` | `म` | Plain | Shuddha Madhyam | `shuddha_poorvang` | `4/3` | `498.05¢` | `500¢` | `-1.95¢` | Pure `4:3` pillar in Durga/Malkauns/Bageshri |
| `6` | `M` | `Ma` | `म॑` | Tivra vertical bar (`\u0951` / `M'`) | Tivra Madhyam | `tivra` | `45/32` | `590.22¢` | `600¢` | `-9.78¢` | Raised `64/45` (`609.8¢`) in Kalyan/Marwa |
| `7` | `P` | `Pa` | `प` | Plain (Achal) | Pancham | `achal` | `3/2` | `701.96¢` | `700¢` | `+1.96¢` | Immutable fifth pillar |
| `8` | `d` | `dha` | `ध॒` | Komal underline (`\u0952` / `d̲`) | Komal Dhaivat | `komal` | `8/5` | `813.69¢` | `800¢` | `+13.69¢` | Ati-komal `128/81` (`792.2¢`) in Bhairav/Darbari |
| `9` | `D` | `Dha` | `ध` | Plain | Shuddha Dhaivat | `shuddha_uttarang` | `5/3` | `884.36¢` | `900¢` | `-15.64¢` | Bright `27/16` (`905.9¢`) in Kalyan/Bilawal |
| `10` | `n` | `ni` | `नि॒` | Komal underline (`\u0952` / `n̲`) | Komal Nishad | `komal` | `9/5` | `1017.60¢` | `1000¢` | `+17.60¢` | Soft `16/9` (`996.1¢`) in Kafi/Bhimpalasi |
| `11` | `N` | `Ni` | `नि` | Plain | Shuddha Nishad | `shuddha_uttarang` | `15/8` | `1088.27¢` | `1100¢` | `-11.73¢` | Leading tone into Taar `Ṡ` |

### 2.2 3-Saptak (Octave) Offset & Notation Conventions

Standard vocal curriculum spans **27 chromatic swaras (`swaraOffset = -7 .. +19`, Mandra `ṃ` to Taar `Ṗ` — 2.25 octaves)**, while the compact `#vocalSwaraBoard` bar presents the core **25-pad `P̣..Ṗ` (`-5 .. +19`)** span (with helpers safely supporting `-12 .. +23`, `Ṣ .. Ṅ`):

| Saptak | `saptak` | `swaraOffset` Range | ASCII Shorthand (Authoring) | Bhatkhande Display (Latin) | Bhatkhande Canvas / UI Marker |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **Mandra Saptak** (Lower) | `-1` | `-7 .. -1` (board `-5..-1`, ext. `-12..-1`) | `.m .M .P .d .D .n .N` | `ṃ Ṃ P̣ ḍ Ḍ ṇ Ṇ` (`\u0323` dot below) | Crisp dot centered **below** glyph |
| **Madhya Saptak** (Middle) | `0` | `0 .. +11` | `S r R g G m M P d D n N` | `S r R g G m M P d D n N` | No octave dot |
| **Taar Saptak** (Upper) | `+1` | `+12 .. +19` (ext. `+12..+23`) | `S' r' R' g' G' m' M' P'` | `Ṡ ṙ Ṙ ġ Ġ ṁ Ṁ Ṗ` (`\u0307` dot above) | Crisp dot centered **above** glyph |

- **Canvas Rendering Rule**: On HTML5 Canvas (where Unicode combining dots/underlines vary across macOS/Android system fonts), `VocalPitchRenderer` and `VocalSwaraBoard` draw the base glyph (`Sa`, `re`, `Ma`, etc. or Devanagari `सा`, `रे`, `म`) cleanly and paint **geometric vector diacritics** directly:
  - Komal (`r, g, d, n`): crisp `1.5 px` horizontal underline bar below the label.
  - Tivra (`M`): crisp `1.5 px` vertical tick stroke above the label.
  - Mandra (`saptak === -1`): `2.2 px` circular dot centered below the glyph/underline.
  - Taar (`saptak === +1`): `2.2 px` circular dot centered above the glyph.

### 2.3 The 10 Bhatkhande Thaats (`THAAT_DEFINITIONS`)

| # | Thaat Name | Swara Formula | Semitone Offsets (`0..11`) | Western Mode Parallel | Signature Ragas in Curriculum |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Bilawal** | `S R G m P D N` | `[0, 2, 4, 5, 7, 9, 11]` | Ionian (Major) | Bilawal, Alhaiya Bilawal, Durga, Bihag, Hansadhwani |
| 2 | **Kalyan** | `S R G M P D N` | `[0, 2, 4, 6, 7, 9, 11]` | Lydian | Yaman, Bhupali, Kedar |
| 3 | **Khamaj** | `S R G m P D n` | `[0, 2, 4, 5, 7, 9, 10]` | Mixolydian | Khamaj, Desh, Rageshri |
| 4 | **Kafi** | `S R g m P D n` | `[0, 2, 3, 5, 7, 9, 10]` | Dorian | Kafi, Bhimpalasi, Bageshri, Miyan Malhar |
| 5 | **Asavari** | `S R g m P d n` | `[0, 2, 3, 5, 7, 8, 10]` | Aeolian (Natural Minor) | Asavari, Darbari Kanada |
| 6 | **Bhairavi** | `S r g m P d n` | `[0, 1, 3, 5, 7, 8, 10]` | Phrygian | Bhairavi, Malkauns, Mishra Bhairavi |
| 7 | **Bhairav** | `S r G m P d N` | `[0, 1, 4, 5, 7, 8, 11]` | Double Harmonic Major | Bhairav |
| 8 | **Poorvi** | `S r G M P d N` | `[0, 1, 4, 6, 7, 8, 11]` | Lydian `b2 b6` | Puriya Dhanashree |
| 9 | **Marwa** | `S r G M P D N` | `[0, 1, 4, 6, 7, 9, 11]` | Lydian `b2` | Marwa |
| 10 | **Todi** | `S r g M P d N` | `[0, 1, 3, 6, 7, 8, 11]` | — (`r, g, M, d`) | Miyan Ki Todi, Multani |

### 2.4 Tonic-Relative Schema & Male/Female `Sa` Presets (`VOCAL_VOICE_PRESETS`)

Every vocal curriculum part and vocal repertoire song is stored **tonic-relative** (`swaraOffset` in integer semitones from Madhya `Sa = 0`) and resolved dynamically on load or whenever the singer changes **Voice Type (`Male` / `Female`)**, **Tonic `Sa`**, or **Intonation (`Just` / `12-TET`)**:

```js
// Exact Pitch & Frequency Resolution Formula (js/vocal/swaras.js)
pitch = saMidi + swaraOffset;
saptak = Math.floor(swaraOffset / 12);                  // -1 (Mandra), 0 (Madhya), +1 (Taar)
swaraIndex = ((swaraOffset % 12) + 12) % 12;            // 0..11
saFreqHz = 440.0 * Math.pow(2, (saMidi - 69) / 12);
targetFreqHz = intonation === "just"
    ? saFreqHz * Math.pow(2, saptak) * SWARA_JI_RATIOS[swaraIndex]
    : 440.0 * Math.pow(2, (pitch - 69) / 12);
```

#### Male & Female Voice Presets & Harmonium Scale Names

| Voice Preset | Default `saMidi` | Western Note | Harmonium Scale Name | `Sa` Freq (Hz) | Full Span `ṃ..Ṗ` (`-7..+19`; Board `P̣..Ṗ` `-5..+19`) | Beginner Sweet Spot `Ḍ..Ṡ` (`-3..+12`) | Selectable Tonic Options |
| :--- | :---: | :---: | :--- | :---: | :--- | :--- | :--- |
| **`"male"`** | **`49`** | **`C#3`** | **Kali 1** *(Pahli Kali)* | `138.59 Hz` | `F#2 (42, 92.5 Hz)` / `G#2 (44)` – `G#4 (68, 415.3 Hz)` | `A#2 (46)` – `C#4 (61)` | `B2(47)`, `C3(48, Safed 1)`, **`C#3(49, Kali 1)`**, `D3(50, Safed 2)`, `D#3(51, Kali 2)`, `E3(52, Safed 3)`, `F3(53, Safed 4)` |
| **`"female"`** | **`56`** | **`G#3`** | **Kali 4** *(Chauthi Kali)* | `207.65 Hz` | `C#3 (49, 138.6 Hz)` / `D#3 (51)` – `D#5 (75, 622.3 Hz)` | `F3 (53)` – `G#4 (68)` | `F#3(54, Kali 3)`, `G3(55, Safed 5)`, **`G#3(56, Kali 4)`**, `A3(57, Safed 6)`, `A#3(58, Kali 5)`, `B3(59, Safed 7)`, `C4(60, Safed 1)` |

- Switching Male ↔ Female updates `saMidi` (`49` ↔ `56`), persists `localStorage["music_learner_vocal_settings_v1"]` (`{ voiceType, saMidi, intonation, notationScript }`), retunes the Tanpura & Tabla Dayan instantaneously, re-resolves every note in the active song via `transposeVocalSong()`, and re-centers the vocal pitch canvas and `#vocalSwaraBoard`!

---

## 3. Calm Conservatory Swara Color System (`VOCAL_SWARA_PALETTE`)

Strictly harmonized with **Studio Obsidian (`#0A0D12` / `#0E131B`)** and **Acoustic Ivory (`#EEF2F6` / `#E9D5A1`)**, reusing the exact 5 canonical conservatory colors shared by Piano (`FINGER_PALETTE`) and Ukulele (`UKULELE_FINGER_PALETTE`) — **zero neon greens, zero harsh red hexes**:

| Swara Role (`swaraRole`) | Swaras Included | Primary Hex | Light Highlight | Deep Shade | Text Hex | Musical Intuition |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **`achal`** (Drone Pillars) | `S`, `P` | `#48A870` | `#74C695` | `#2F8554` | `#FFFFFF` | Conservatory Sage — immovable Tanpura resonance anchors |
| **`shuddha_poorvang`** | `R`, `G`, `m` | `#4090F8` | `#98D8F8` | `#256EE0` | `#FFFFFF` | Cerulean Azure — calm lower-tetrachord natural swaras |
| **`shuddha_uttarang`** | `D`, `N` | `#F0C830` | `#F8E080` | `#C89D14` | `#0E131B` | Warm Gold — radiant upper-tetrachord ascent toward Taar `Ṡ` |
| **`komal`** (Flat Vikrit) | `r`, `g`, `d`, `n` | `#6848F8` | `#B0A0F8` | `#4C2FD9` | `#FFFFFF` | Royal Indigo — deep introspective flat swaras (+ underline) |
| **`tivra`** (Sharp 4th) | `M` | `#E86078` | `#F0A8B8` | `#C93B56` | `#FFFFFF` | Muted Rose — singular luminous Tivra Madhyam (+ top bar) |
| **Vadi / Sam Accent** | Vadi halo & Sam barline | `#E9D5A1` | `#F5E7C1` | `#C4AA6A` | `#0E131B` | Acoustic Champagne hairline accent (never overrides swara hue) |

---

## 4. Tanpura & Tabla Headphone Backing Architecture (`js/audio/backing_track.js`)

### 4.1 The 7 Hindustani Backing Styles (`VALID_BACKING_STYLES` Extension)

Add these 7 identifiers to `VALID_BACKING_STYLES` in `js/audio/backing_track.js`. Every vocal song specifies `backingStyle`, `taal`, `taalBeats`, `vibhags`, `beatsPerMeasure`, and `tanpuraTuning`:

| `backingStyle` | Taal Name | `taalBeats` (Avartan) | `vibhags` | `beatsPerMeasure` / `timeSignature` | `barsPerAvartan` | Sam (`X`) / Taali / Khali (`0`) Beats (1-indexed) | Authentic Tabla Theka (Bols by Matra) |
| :--- | :--- | :---: | :--- | :---: | :---: | :--- | :--- |
| `tanpura_free` | Alap (Free Drone) | `4` | `[4]` | `4` / `[4, 4]` | `1` | Drone only (no percussion) | *(Continuous 4-string shimmering Tanpura cycle only)* |
| `tanpura_teentaal` | **Teentaal** | `16` | `[4, 4, 4, 4]` | `4` / `[4, 4]` | `4` | `X`: 1 · Taali: 5, 13 · `0`: 9 | `Dha Dhin Dhin Dha` \| `Dha Dhin Dhin Dha` \| `Na Tin Tin Ta` \| `Ta Dhin Dhin Dha` |
| `tanpura_keherwa` | **Keherwa** | `8` | `[4, 4]` | `4` / `[4, 4]` | `2` | `X`: 1 · `0`: 5 | `Dha Ge Na Ti` \| `Na Ka Dhin Na` |
| `tanpura_dadra` | **Dadra** | `6` | `[3, 3]` | `3` / `[3, 4]` | `2` | `X`: 1 · `0`: 4 | `Dha Dhin Na` \| `Na Tin Na` |
| `tanpura_rupak` | **Rupak** | `7` | `[3, 2, 2]` | `7` / `[7, 4]` | `1` | `0/X`: 1 (starts on Khali!) · Taali: 4, 6 | `Tin Tin Na` \| `Dhin Na` \| `Dhin Na` |
| `tanpura_jhaptaal` | **Jhaptaal** | `10` | `[2, 3, 2, 3]` | `5` / `[5, 4]` | `2` | `X`: 1 · Taali: 3, 8 · `0`: 6 | `Dhi Na` \| `Dhi Dhi Na` \| `Ti Na` \| `Dhi Dhi Na` |
| `tanpura_ektaal` | **Ektaal** | `12` | `[2, 2, 2, 2, 2, 2]` | `6` / `[6, 4]` | `2` | `X`: 1 · `0`: 3, 7 · Taali: 5, 9, 11 | `Dhin Dhin` \| `DhaGe TiRaKiTa` \| `Tu Na` \| `Kat Ta` \| `DhaGe TiRaKiTa` \| `Dhi Na` |

> **Beat-to-Matra Mapping**: Because `Teentaal`, `Keherwa`, `Dadra`, `Jhaptaal`, and `Ektaal` subdivide evenly into compact vibhag bars (`beatsPerMeasure` = `3, 4, 5, 6, or 7`), count-ins stay crisp (`3–4` beats; for Rupak `7/4`, cap count-in to `3` or `4` beats) while `BackingTrackEngine` computes exact 1-based matra via `matra = ((Math.floor(beat) % taalBeats) + taalBeats) % taalBeats + 1`, guaranteeing accurate 16-, 12-, 10-, 8-, 7-, and 6-beat Tabla cycles regardless of barline grouping!

### 4.2 Tanpura Tuning & Acoustic Synthesis Spec (Headphone & Mic-Friendly)

1. **4-String Tanpura Pluck Cycle** (`~4.5 s` loop, gently stereo-panned `±0.35`, continuous whenever `backingAudioEnabled && tanpuraEnabled && isPlaying && !isWaiting`):
   - **String 1 (Kharaj / First string)** — selected by `song.tanpuraTuning`:
     - `"Pa"` *(default — Bilawal, Kalyan, Khamaj, Kafi, Bhairav, Bhairavi, Asavari, Poorvi, Todi)*: Mandra `P̣` (`saFreqHz * 3/4` = `-5` semitones)
     - `"Ma"` *(Pa-less / Ma-dominant — Malkauns, Bageshri, Rageshri, optional Durga)*: Mandra `ṃ` (`saFreqHz * 2/3` = `-7` semitones)
     - `"Ni"` *(Marwa / Puriya)*: Mandra `Ṇ` (`saFreqHz * 15/16` = `-1` semitone)
   - **Strings 2 & 3 (Jodi)**: Madhya `Sa` (`saFreqHz`, slight `+1.5¢` / `-1.5¢` natural shimmer chorus)
   - **String 4 (Kharaj Bass)**: Mandra `Ṣ` (`saFreqHz * 0.5`, `-12` semitones)
   - **Jawari Spectral Shaping**: Soft additive harmonic swell (`h1..h6` with slow `450 ms` envelope attack and `2.8 s` resonant decay) passed through a warm bandpass/LPF (`120 Hz – 1800 Hz`) so the drone supports vocal pitch without masking the singer's formant region or bleeding loudly into acoustic mics.
2. **Synthesized Tabla Bol Vocabulary** (tuned dynamically to the singer's active `saFreqHz`!):
   - **Dayan (Right treble drum)** tuned cleanly to **`Sa` (`saFreqHz` for Male or `saFreqHz * 1.0` / `260–360 Hz` resonant harmonic ring)**:
     - `Na` / `Ta`: crisp rim strike (`saFreqHz` + `2.0x` harmonic, `140 ms` decay)
     - `Tin`: open muted-center resonance (`saFreqHz * 0.99`, softer sustain, marks **Khali `0`** contrast)
     - `Ti` / `Te` / `Tu` / `Ra` / `Ki` / `Kat`: short damped damped-palm taps (`45–75 ms`, `1.2–2.8 kHz` filtered transient)
     - `TiRaKiTa`: crisp 4-subdivision 16th-note roll inside one matra (Matras 4 & 10 of Ektaal!)
   - **Bayan (Left bass drum)**: warm pitch-modulated sine membrane (`115 Hz → 82 Hz` gentle glide, `220 ms` decay) for `Ge` / `Ghe`, damped low slap for `Ka` / `Ke`.
   - **Combined Bols**: `Dha` = `Na` + `Ge` (resonant accent on **Sam `X`** & **Taali**); `Dhin` / `Dhi` = `Tin` + `Ge` (warm resonant sustain).
3. **Headphone Split & Independent Dock Controls**:
   - `BackingTrackEngine` (`backingAudioEnabled`, default `true`) plays **Tanpura + Tabla** independently of `#btnPlayAlongToggle` (`referenceAudioEnabled`, which toggles ONLY the **Vocal Guide Voice / Harmonium Synth** `js/audio/vocal_synth.js`).
   - In Vocal mode, the footer dock's two toggle buttons (`#btnHandLeft` / `#btnHandRight`) control **`Tanpura`** (`tanpuraEnabled`, default `true`) and **`Tabla`** (`tablaEnabled`, default `true`), allowing singers to practice with pure Tanpura Alap or full Tanpura + Tabla at any time without silencing evaluation!

---

---

[↑ Section Hub](./README.md) · [← Vocal Pedagogy Hub](./README.md) · [Schema & 9-Level Matrix →](./schema-and-progression.md)
