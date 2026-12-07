# Hindustani Classical Vocal — Conservatory Pedagogy, Curriculum & Repertoire Architecture

> **Scope & Purpose**: Implementation-ready specification for the **Vocal (Hindustani Classical)** third instrument in the Music Learner conservatory app (`/Users/ojus/official/piano-app`), mirroring Piano and Ukulele in structural rigor, visual polish, and headless verification. Covers the tonic-relative 12-swara / 3-saptak Bhatkhande notation system (`js/vocal/swaras.js`), calm Studio Obsidian & Acoustic Ivory color mapping, 7 authentic Tanpura & Tabla backing styles (`js/audio/backing_track.js`), the complete **Levels 1–9 Hindustani Vocal Curriculum** (`36` lessons · `108` playable parts in `js/vocal/curriculum.js`), **8 traditional Vocal Repertoire pieces** (`js/vocal/songs.js`), the universal **Piano/MIDI/MusicXML/OMR → Vocal Sargam Arranger** (`js/vocal/arranger.js`), and isolated Vocal gamification (`music_learner_vocal_progress_v1`).

---

## 1. Pedagogical Foundation & Conservatory Equivalency

Hindustani Classical Vocal training (*Shastriya Sangeet*) develops pitch precision (*Sur*), rhythmic cycle mastery (*Laya* & *Taal*), melodic grammar (*Raga*), and expressive ornamentation (*Alankar, Kan, Meend, Andolan, Murki, Gamak, Taan*). Our Levels 1–9 syllabus synthesizes **Pandit V. N. Bhatkhande's** graded examination path (*Prarambhik → Praveshika → Madhyama → Visharad*) with modern interactive pitch-ribbon play-along feedback:

| Learn Music Levels | Bhatkhande / Prayag Sangeet Equivalency | Vocal Range (`swaraOffset`) | Core Musical Milestones |
| :---: | :--- | :---: | :--- |
| **Levels 1–2** | **Prarambhik** (Foundation) | `0..+12` → `-5..+14` | Achal `Sa–Pa` drone locking, Shuddha Bilawal Saptak, Mandra Kharaj, pentatonic *Bhupali* & *Durga*, first Vikrit swara **Tivra `Ma`** in *Yaman*, `Keherwa`, `Dadra`, `Teentaal` |
| **Levels 3–4** | **Praveshika Pratham & Purna** | `-5..+15` | All 4 **Komal** swaras (`n`, `g`, `r`, `d`) across *Khamaj, Kafi, Bhairav, Bhairavi*; asymmetric **Jhaptaal (10)** & **Rupak (7)**; Audava-Sampurna (*Bhimpalasi, Desh, Asavari*) & Dual-Ma Vakra (*Kedar*) |
| **Levels 5–6** | **Madhyama Pratham & Purna** | `-7..+17` | **Ektaal (12)**, Ma- & Ni-tuned Tanpura (*Bageshri, Malkauns, Marwa*), *Bihag*, **Dugun** layakari, *Hansadhwani* Murki, Sandhiprakash Thaats (**Poorvi, Marwa, Todi** → all **10 Thaats complete**) |
| **Levels 7–8** | **Visharad Pratham** | `-7..+19` (`ṃ..Ṗ`) | Heavy **Andolan** (*Darbari Kanada*), **Taar Saptak** extension to `Ṗ`, **Gamak**, *Miyan Malhar*, **Sapat / Vakra / Chhoot Taans**, mathematical **Tihais**, **Drut Tarana**, *Mishra Bhairavi* Thumri |
| **Level 9** | **Visharad Purna** (Concert Diploma) | `-7..+19` (`ṃ..Ṗ`) | *Multani*, Pa-less *Rageshri*, full **Alap → Bandish → Taan** Khayal architecture (*Yaman*), and multi-raga **Ragamala Concert Capstone** |

### Unified 3-Part Lesson Triad (Exact Mirror of Piano & Ukulele)

Every lesson across Levels 1–9 contains exactly **3 playable parts** (`partNumber: 1 | 2 | 3`) progressing from pure pitch anchoring to rhythmic ornamentation to complete composition:

| Part | `focus` | Vocal UI Badge | `partType` (Progress/CSS Key) | Pedagogical Role | Typical Tempo / Backing |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **Part 1** | `"swara_aroha"` | **Swara & Aroha** | `"solo"` | Pure raga scale ascent/descent (*Aroha–Avaroha*), Swara Sthapana, breath & shruti pitch locking | Slower (`bpm - 4` or `bpm`), Tanpura emphasis (`tanpura_free` or gentle theka) |
| **Part 2** | `"alankar_pakad"` | **Alankar & Pakad** | `"chords"` *(alias `"alankar"`)* | Structured *Palta/Alankar* melodic patterns, characteristic raga catch-phrase (*Pakad/Chalan*), and ornaments | Medium (`bpm`), clear Taal vibhag pulse |
| **Part 3** | `"bandish"` | **Bandish / Geet** | `"combined"` *(alias `"bandish"`)* | Complete *Sargam Geet*, *Chhota Khayal Bandish*, or *Tarana* (Sthayi + Antara) landing cleanly on **Sam (`X`)** | Concert groove (`bpm + 2..4`), full Tanpura + Tabla theka |

> **Important `GameEngine` / `NoteEvaluator` Invariant**: Because Hindustani singing is **monophonic**, every vocal note carries `lane: "vocal"`, `hand: "right"`, `clef: "treble"`. In Vocal mode, `NoteEvaluator` **always evaluates all `lane: "vocal"` notes** regardless of the footer dock's `Tanpura` / `Tabla` toggle buttons (never filtering vocal notes out when `#btnHandLeft` / `#btnHandRight` are toggled). Setting `targetHands: { left: false, right: true }` (Part 1), `{ left: true, right: true }` (Parts 2–3) plus `focus` & `partType` ensures zero evaluator drop-outs and seamless `ProgressManager` compatibility.

---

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

## 5. Tonic-Relative Vocal Song & Curriculum JSON Schema

### 5.1 Vocal Song JSON (`instrument: "vocal"`)

```js
{
    id: "voc_curr_l2_4_p3",            // or "voc_song_yaman_eri_aali" for repertoire
    title: "Yaman Evening Sargam Geet",
    artist: "Hindustani Conservatory Level 2 · Lesson 4",
    instrument: "vocal",
    tonicRelative: true,
    defaultSaMidi: 49,                 // C#3 (Male Kali 1); dynamically transposed to active saMidi on load
    saMidi: 49,                        // Resolved active tonic MIDI (47..60)
    intonation: "just",                // "just" (5-limit JI) | "12tet"
    raga: "Yaman",
    thaat: "Kalyan",
    jati: "Sampurna-Sampurna",
    prahar: "Evening (6 PM – 9 PM)",
    vadi: "G",
    samvadi: "N",
    aroha: "Ṇ R G M D N Ṡ",
    avaroha: "Ṡ N D P M G R S",
    pakad: "Ṇ R G R S, Ṇ R G M D N, D P M G R S",
    taal: "Teentaal",
    taalBeats: 16,
    vibhags: [4, 4, 4, 4],
    samBeat: 1,
    khaliBeats: [9],
    taaliBeats: [1, 5, 13],
    tanpuraTuning: "Pa",               // "Pa" | "Ma" | "Ni"
    bpm: 84,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    keySignature: "C#",                // Synced to resolved saMidi
    backingStyle: "tanpura_teentaal",
    chords: ["C#", "C#", "C#", "C#", "C#", "C#", "C#", "C#"], // 1 entry per bar (root drone)
    notes: [
        {
            swaraOffset: -1,           // Integer semitones from Madhya Sa=0 (-7..+19)
            pitch: 48,                 // Resolved integer MIDI === saMidi + swaraOffset
            targetFreqHz: 129.93,      // Exact JI or 12-TET frequency for detector/synth
            swaraIndex: 11,            // 0..11
            saptak: -1,                // -1 Mandra | 0 Madhya | +1 Taar
            swaraCode: "N",            // "S"|"r"|"R"|"g"|"G"|"m"|"M"|"P"|"d"|"D"|"n"|"N"
            sargam: "Ṇi",             // Display Latin Sargam with octave dot
            devanagari: "नि़",          // Display Devanagari Bhatkhande
            swaraRole: "shuddha_uttarang",
            swaraColor: "#F0C830",
            isVadi: false,
            isSamvadi: true,
            lyric: "Ṇi",              // Bandish / Tarana syllable (defaults to sargam)
            ornament: null,            // null | "kan" | "meend" | "andolan" | "gamak" | "murki" | "taan"
            glideFromOffset: null,     // Optional predecessor swaraOffset for Meend ribbon
            kanOffset: null,           // Optional grace-note swaraOffset for Kan
            time: 0.0,                 // Seconds from t=0.0 (Bar 0, Matra 1 / Sam)
            duration: 0.6893,          // >= 0.14s (legato or phrase-breath separated)
            matra: 1,                  // 1..taalBeats
            isSam: true,
            isKhali: false,
            lane: "vocal",
            hand: "right",
            clef: "treble",
            isChordNote: false
        }
    ]
}
```

### 5.2 Curriculum Module Exports (`js/vocal/curriculum.js`)

Exact O(1) lookup API parity with `js/curriculum/index.js` and `js/ukulele/curriculum.js`:
- `VOCAL_CURRICULUM` (sorted 9-level array: `voc_level_1`..`voc_level_9`)
- `getVocalCurriculumLevels()`, `getVocalLevelByNumber(levelNum)`, `getVocalLessonById(lessonId)`, `getVocalPartById(partId)`, `getNextVocalPart(partId)`, `getAllVocalCurriculumParts()`, `getVocalCurriculumSongById(songId)`
- `getVocalPartSongResolved(partId, { saMidi, intonation })` — returns a freshly transposed copy resolved to the singer's active Male/Female `saMidi` without mutating `VOCAL_CURRICULUM`.

---

## 6. Structured Levels 1–9 Hindustani Vocal Syllabus (`36` Lessons · `108` Playable Parts)

### 6.1 Master 9-Level Progression Matrix

| Level | `id` | Conservatory Title | Primary Ragas & Thaats | Taals & Tempo (BPM) | Range (`swaraOffset`) | Signature Skills & Ornaments |
| :---: | :--- | :--- | :--- | :--- | :---: | :--- |
| **1** | `voc_level_1` | **Swara Sthapana & Bilawal Foundation** | Bilawal (`Bilawal`) | Free Alap, Keherwa (8), Teentaal (16) · `60–76` | `0..+12` (`S..Ṡ`) | Breath support, Tanpura `Sa–Pa` lock, 7 Shuddha swaras, 3- & 4-note Alankars, Sam landing |
| **2** | `voc_level_2` | **Mandra Saptak, Pentatonics & First Tivra** | Bilawal, Bhupali (`Kalyan`), Durga (`Bilawal`), Yaman (`Kalyan`) | Free, Teentaal (16), Dadra (6) · `66–84` | `-5..+14` (`P̣..Ṙ`) | Kharaj/Mandra resonance (`P̣ Ḍ Ṇ`), Audava leaps, 6-beat Dadra, **Tivra `Ma`** (`M`) |
| **3** | `voc_level_3` | **Komal Swaras: Khamaj, Kafi & Bhairav** | Khamaj (`Khamaj`), Kafi (`Kafi`), Bhairav (`Bhairav`), Bhairavi (`Bhairavi`) | Dadra (6), Keherwa (8), Teentaal (16) · `74–90` | `-5..+14` (`P̣..Ṙ`) | Dual Nishad (`N`/`n`), Komal `g, n`, augmented-2nd Komal `r, d`, all 4 Komal swaras |
| **4** | `voc_level_4` | **Asymmetric Taals & Vakra Ragas** | Bhimpalasi (`Kafi`), Desh (`Khamaj`), Asavari (`Asavari`), Kedar (`Kalyan`) | **Jhaptaal (10)**, **Rupak (7)**, Teentaal (16) · `80–88` | `-5..+15` (`P̣..ġ`) | `2+3+2+3` Jhaptaal, Khali-start `3+2+2` Rupak, Audava-Sampurna asymmetry, **Dual `m/M`** Vakra |
| **5** | `voc_level_5` | **Ektaal, Ma-Tanpura & Dugun Agility** | Bihag (`Bilawal`), Bageshri (`Kafi`), Malkauns (`Bhairavi`), Yaman/Bhupali | **Ektaal (12)**, Teentaal (16) · `76–96` | `-7..+16` (`ṃ..Ġ`) | 12-beat Ektaal, **Ma-tuned Tanpura**, **Kan-Swara**, early **Meend** glides, **Dugun (2×)** paltas |
| **6** | `voc_level_6` | **Sandhiprakash Thaats & Murki Ornament** | Hansadhwani (`Bilawal`), Puriya Dhanashree (`Poorvi`), Marwa (`Marwa`), Todi (`Todi`) | Teentaal (16), Ektaal (12), Jhaptaal (10), Rupak (7) · `74–104` | `-5..+17` (`P̣..ṁ`) | **Murki** turns, **Ni-Tanpura**, all **10 Thaats** mastered, twilight `r/M/d` intonation |
| **7** | `voc_level_7` | **Darbari Andolan, Gamak & Taar Command** | Darbari Kanada (`Asavari`), Yaman/Bhupali Taar, Malkauns, Miyan Malhar (`Kafi`) | Ektaal (12), Teentaal (16) · `66–96` | **`-7..+19` (`ṃ..Ṗ`)** | Deep **Andolan** on `g`/`d`, full **Taar Saptak (`Ṗ`)**, **Gamak** impulse, `m-R-P` & `n-D-N-Ṡ` slides |
| **8** | `voc_level_8` | **Virtuoso Taans, Tihais & Drut Tarana** | Yaman, Bhupali/Hansadhwani, Mishra Bhairavi (`Bhairavi`) | Teentaal (16), Dadra (6) · `92–128` | `-5..+19` (`P̣..Ṗ`) | **Sapat, Vakra & Chhoot Taans**, mathematical **Tihais**, **Drut Tarana** bols, **Bol-Banao** & **Khatka** |
| **9** | `voc_level_9` | **Concert Khayal & Ragamala Capstones** | Multani (`Todi`), Rageshri (`Khamaj`), Yaman Full Khayal, **Ragamala Suite** | Free Alap, Ektaal (12), Jhaptaal (10), Teentaal (16) · `68–132` | `-7..+19` (`ṃ..Ṗ`) | Full **Alap → Sthayi → Antara → Taan → Tihai** architecture, Pa-less Rageshri, live 4-raga modulation |

---

### 6.2 Detailed 36-Lesson / 108-Part Blueprint

> Notation below uses concise Hindustani ASCII tokens (`P̣/Ḍ/Ṇ` = Mandra, `S..N` = Madhya, `Ṡ..Ṗ` = Taar; `|` = bar/vibhag boundary; `—` = held beat). Every part uses 8–16 bars (2–4 Avartans) with clean phrase breaths (`duration = gridSec - 0.025s` on articulated notes; full legato on Meend sustains).

#### Level 1 — Swara Sthapana & Bilawal Foundation (`voc_level_1`)
`focusTags: ["Sa–Pa Drone", "Bilawal Shuddha", "3- & 4-Note Alankars", "Keherwa & Teentaal"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l1_lesson_1`**<br>Achal Swara Foundation: Sa & Pa Drone Alignment | Bilawal (Achal)<br>Thaat: Bilawal<br>V/S: `S` / `P` | `tanpura_free`<br>`60 BPM` · `"Pa"` | `S, P, Ṡ`<br>`0..+12` | Steady breath, `±15¢` Tanpura pitch lock, clean vowel `"Aa"` onset | **P1** `voc_l1_1_p1` (*Sa–Pa Meditative Sustains*, 50 XP): 4-beat sustains `S — — — \| P — — — \| S — — — \| Ṡ — — — \| P — — — \| S — — —`<br>**P2** `voc_l1_1_p2` (*Achal Fifth & Octave Anchors*, 55 XP): 2-beat intervals `S — P — \| P — S — \| S — P — \| Ṡ — P — \| Ṡ — P — \| S — — —`<br>**P3** `voc_l1_1_p3` (*First Shruti Invocation*, 65 XP): 8-bar calm Alap cycling `S → P → Ṡ → P → S` |
| **`voc_l1_lesson_2`**<br>Poorvang Swaras: Sa–Re–Ga–ma–Pa | Bilawal Poorvang<br>Thaat: Bilawal<br>V/S: `G` / `P` | `tanpura_keherwa`<br>`68 BPM` · `"Pa"` | `S R G m P`<br>`0..+7` | Stepwise Shuddha tuning, clean `G–m` half-step, 8-beat Keherwa pulse | **P1** `voc_l1_2_p1` (*Poorvang Aroha–Avaroha*, 55 XP): `S R G m \| P — m G \| R S R G \| m P m G \| R — S —`<br>**P2** `voc_l1_2_p2` (*First 3-Note Alankars*, 60 XP): `S R G R \| G m G m \| P — P m \| G m G R \| G R S —`<br>**P3** `voc_l1_2_p3` (*Prabhat Poorvang Geet*, 70 XP): 8-bar Keherwa Sargam Geet (`S R G G \| m P m G \| R G m P \| m G R S`) |
| **`voc_l1_lesson_3`**<br>Uttarang & Complete Bilawal Saptak | Shuddha Bilawal<br>Thaat: Bilawal<br>V/S: `D` / `G` | `tanpura_keherwa`<br>`72 BPM` · `"Pa"` | `S R G m P D N Ṡ`<br>`0..+12` | Full 8-swara octave span, smooth `P–D–N–Ṡ` head-mix bridge | **P1** `voc_l1_3_p1` (*Full Bilawal Aroha–Avaroha*, 60 XP): `S R G m \| P D N Ṡ \| Ṡ N D P \| m G R S` (2 cycles)<br>**P2** `voc_l1_3_p2` (*4-Note Palta Ladder*, 65 XP): `S R G m \| R G m P \| G m P D \| m P D N \| P D N Ṡ` & mirror descent<br>**P3** `voc_l1_3_p3` (*Bilawal Saptak Sargam Geet*, 75 XP): 8-bar full-octave Keherwa composition with Sthayi (`S..P`) & Antara (`P..Ṡ`) |
| **`voc_l1_lesson_4`**<br>First Teentaal Cycle & Bilawal Chalan | Bilawal (Chalan)<br>Thaat: Bilawal<br>V/S: `D` / `G` | `tanpura_teentaal`<br>`76 BPM` · `"Pa"` | `S R G m P D N Ṡ`<br>`0..+12` | 16-beat Teentaal (`X=1, 2=5, 0=9, 3=13`), intervals of 3rds | **P1** `voc_l1_4_p1` (*Bilawal Chalan & Sam Landing*, 65 XP): `G R G P \| D N Ṡ — \| Ṡ N D P \| m G m R \| S — — —`<br>**P2** `voc_l1_4_p2` (*Teentaal Third-Skip Alankar*, 70 XP): `S G R m \| G P m D \| P N D Ṡ \| Ṡ D N P \| D m P G \| m R G S`<br>**P3** `voc_l1_4_p3` (*Level 1 Capstone: Bilawal Teentaal Geet*, 80 XP): Complete 2-Avartan (8-bar) Sthayi + Antara Sargam Geet landing on Matra 1 Sam |

#### Level 2 — Mandra Saptak, Pentatonics & First Tivra (`voc_level_2`)
`focusTags: ["Mandra Kharaj", "Bhupali & Durga", "Dadra (6)", "Tivra Ma · Yaman"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l2_lesson_1`**<br>Mandra Saptak Expansion & Kharaj Riyaz | Bilawal (Mandra)<br>Thaat: Bilawal<br>V/S: `S` / `P` | `tanpura_free`<br>`66 BPM` · `"Pa"` | `P̣ Ḍ Ṇ S R G m P`<br>`-5..+7` | Relaxed throat in lower octave (`P̣ Ḍ Ṇ`), steady breath below `Sa` | **P1** `voc_l2_1_p1` (*Mandra Descent Anchors*, 65 XP): `S — Ṇ — \| Ḍ — P̣ — \| P̣ Ḍ Ṇ S \| S — — —`<br>**P2** `voc_l2_1_p2` (*Mandra–Madhya Bridge Paltas*, 70 XP): `P̣ Ḍ Ṇ S \| Ḍ Ṇ S R \| Ṇ S R G \| S R G m` & reverse to `P̣`<br>**P3** `voc_l2_1_p3` (*Morning Kharaj Alap*, 80 XP): 8-bar resonant lower-register invocation balancing `P̣`, `S`, and `P` |
| **`voc_l2_lesson_2`**<br>Raga Bhupali: Pentatonic Clarity | **Bhupali**<br>Thaat: Kalyan<br>V/S: `G` / `D` | `tanpura_teentaal`<br>`80 BPM` · `"Pa"` | `Ḍ S R G P D Ṡ Ṙ`<br>`-3..+14` | Audava-Audava purity (omit `m, N`), clean `G–P` & `D–Ṡ` skips | **P1** `voc_l2_2_p1` (*Bhupali Aroha–Avaroha*, 70 XP): `S R G P \| D Ṡ — — \| Ṡ D P G \| R S Ḍ S`<br>**P2** `voc_l2_2_p2` (*Bhupali Pentatonic Palta & Pakad*, 75 XP): `S R G, R G P, G P D, P D Ṡ` + Pakad `G R S Ḍ, S R G, P G, D P G, R S`<br>**P3** `voc_l2_2_p3` (*Bhupali Sargam Geet (Teentaal)*, 85 XP): 8-bar Teentaal Sthayi & Antara reaching `G P D Ṡ Ṙ Ṡ D P G` |
| **`voc_l2_lesson_3`**<br>Raga Durga: Devotional Pentatonic in Dadra | **Durga**<br>Thaat: Bilawal<br>V/S: `m` / `S` | `tanpura_dadra`<br>`84 BPM` · `"Pa"` | `Ḍ S R m P D Ṡ`<br>`-3..+12` | 6-beat Dadra lilt (`3+3`), characteristic `m–R` & `D–m` leaps | **P1** `voc_l2_3_p1` (*Durga Aroha–Avaroha*, 70 XP): `S R m \| P D Ṡ \| Ṡ D P \| m R S \| Ḍ S —`<br>**P2** `voc_l2_3_p2` (*Durga Alankar & Pakad*, 75 XP): `m P D \| m R Ḍ \| S R m \| P D P \| m R S`<br>**P3** `voc_l2_3_p3` (*Durga Devotional Geet (Dadra)*, 85 XP): 12-bar (6-Avartan) Dadra Sargam Geet anchored on Vadi `m` |
| **`voc_l2_lesson_4`**<br>Raga Yaman & Tivra Madhyam (Kalyan Thaat) | **Yaman**<br>Thaat: Kalyan<br>V/S: `G` / `N` | `tanpura_teentaal`<br>`82 BPM` · `"Pa"` | `Ṇ R G M P D N Ṡ Ṙ`<br>`-1..+14` | First Vikrit swara **Tivra `M` (+6)**, Mandra `Ṇ R G` entry | **P1** `voc_l2_4_p1` (*Yaman Aroha–Avaroha*, 75 XP): `Ṇ R G M \| D N Ṡ — \| Ṡ N D P \| M G R S`<br>**P2** `voc_l2_4_p2` (*Yaman Kalyan Palta & Pakad*, 80 XP): `Ṇ R G R \| S — Ṇ R \| G M D N \| D P M G \| R S — —`<br>**P3** `voc_l2_4_p3` (*Level 2 Capstone: Yaman Evening Geet*, 90 XP): 8-bar Teentaal Sthayi + Antara showcasing luminous Tivra `M` & Vadi `G` |

#### Level 3 — Komal Swaras: Khamaj, Kafi, Bhairav & Bhairavi (`voc_level_3`)
`focusTags: ["Komal ni & ga", "Komal re & dha", "Dual Nishad", "4 New Thaats"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l3_lesson_1`**<br>Raga Khamaj: Dual Nishad (Shuddha N & Komal n) | **Khamaj**<br>Thaat: Khamaj<br>V/S: `G` / `N` | `tanpura_dadra`<br>`88 BPM` · `"Pa"` | `Ṇ S R G m P D n N Ṡ`<br>`-1..+12` | Ascending `N` (`+11`) vs descending **Komal `n` (`+10`)**, omit `R` in ascent | **P1** `voc_l3_1_p1` (*Khamaj Aroha–Avaroha*, 80 XP): `S G m \| P D N \| Ṡ — — \| Ṡ n D \| P m G \| R S —`<br>**P2** `voc_l3_1_p2` (*Dual-Ni Contrast & Pakad*, 85 XP): `P D N \| Ṡ n D \| P m G \| m P D \| n D P \| m G R \| S Ṇ S`<br>**P3** `voc_l3_1_p3` (*Khamaj Playful Geet (Dadra)*, 95 XP): 12-bar romantic Dadra composition alternating `P D N Ṡ` and `Ṡ n D P` |
| **`voc_l3_lesson_2`**<br>Raga Kafi: Komal Ga & Komal Ni | **Kafi**<br>Thaat: Kafi<br>V/S: `P` / `S` | `tanpura_keherwa`<br>`90 BPM` · `"Pa"` | `ṇ S R g m P D n Ṡ Ṙ`<br>`-2..+14` | Pure `6:5` **Komal `g` (`+3`)** & `9:5` Komal `n`, Dorian buoyancy | **P1** `voc_l3_2_p1` (*Kafi Aroha–Avaroha*, 80 XP): `S R g m \| P D n Ṡ \| Ṡ n D P \| m g R S`<br>**P2** `voc_l3_2_p2` (*Kafi 4-Note Palta & Pakad*, 85 XP): `S R R g \| m P — — \| D n D P \| m g R S`<br>**P3** `voc_l3_2_p3` (*Kafi Hori Sargam Geet (Keherwa)*, 95 XP): 8-bar festive Keherwa piece resting cleanly on Vadi `P` |
| **`voc_l3_lesson_3`**<br>Raga Bhairav: Komal Re & Komal Dha | **Bhairav**<br>Thaat: Bhairav<br>V/S: `d` / `r` | `tanpura_teentaal`<br>`74 BPM` · `"Pa"` | `ḍ Ṇ S r G m P d N Ṡ`<br>`-4..+13` | **Komal `r` (`+1`)** & **Komal `d` (`+8`)**, `r→G` & `d→N` aug-2nd spans, early Andolan | **P1** `voc_l3_3_p1` (*Bhairav Aroha–Avaroha*, 85 XP): `S r G m \| P d N Ṡ \| Ṡ N d P \| m G r S`<br>**P2** `voc_l3_3_p2` (*Bhairav Pakad & Dawn Cadences*, 90 XP): `G m P d \| — P m G \| m r — S \| G m d P \| m G r S`<br>**P3** `voc_l3_3_p3` (*Bhairav Dawn Bandish Study*, 100 XP): 8-bar solemn Teentaal composition highlighting `G m d~ P` and `m G r~ S` |
| **`voc_l3_lesson_4`**<br>Raga Bhairavi: All Four Komal Swaras | **Bhairavi**<br>Thaat: Bhairavi<br>V/S: `m` / `S` | `tanpura_teentaal`<br>`82 BPM` · `"Pa"` | `P̣ ḍ ṇ S r g m P d n Ṡ`<br>`-5..+14` | Cohesive intonation across all 4 komal swaras (`r, g, d, n`) | **P1** `voc_l3_4_p1` (*Bhairavi Aroha–Avaroha*, 85 XP): `S r g m \| P d n Ṡ \| Ṡ n d P \| m g r S`<br>**P2** `voc_l3_4_p2` (*4-Komal Palta & Pakad*, 90 XP): `ḍ ṇ S g \| m — d P \| m g m r \| S — — —`<br>**P3** `voc_l3_4_p3` (*Level 3 Capstone: Bhairavi Devotional Geet*, 100 XP): 8-bar soulful Teentaal capstone uniting Mandra `ḍ ṇ S` and Taar `Ṡ ṙ ġ` |

#### Level 4 — Asymmetric Taals (Jhaptaal & Rupak) & Vakra Ragas (`voc_level_4`)
`focusTags: ["Jhaptaal (10)", "Rupak (7 · Khali)", "Bhimpalasi & Desh", "Kedar Dual-Ma"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l4_lesson_1`**<br>Raga Bhimpalasi & Jhaptaal (10 Beats) | **Bhimpalasi**<br>Thaat: Kafi<br>V/S: `m` / `S` | `tanpura_jhaptaal`<br>`82 BPM` · `"Pa"` | `ṇ S R g m P D n Ṡ ġ`<br>`-2..+15` | `2+3+2+3` Jhaptaal groove, Audava ascent (`ṇ S g m P n Ṡ`) vs Sampurna descent | **P1** `voc_l4_1_p1` (*Bhimpalasi Aroha–Avaroha*, 90 XP): `ṇ S \| g m P \| n Ṡ \| Ṡ n D \| P m \| g R S`<br>**P2** `voc_l4_1_p2` (*Jhaptaal Pakad & Asymmetric Paltas*, 95 XP): `ṇ S \| g m P \| m g \| m g R \| S — \| — — —`<br>**P3** `voc_l4_1_p3` (*Bhimpalasi Afternoon Bandish (Jhaptaal)*, 105 XP): 8-bar (4-Avartan) 10-beat lyrical Bandish opening on Sam |
| **`voc_l4_lesson_2`**<br>Raga Desh & Rupak Taal (7 Beats, Khali Start) | **Desh**<br>Thaat: Khamaj<br>V/S: `R` / `P` | `tanpura_rupak`<br>`88 BPM` · `"Pa"` | `P̣ Ṇ S R G m P D n N Ṡ Ṙ`<br>`-5..+14` | **7-beat Rupak (`3+2+2`, Matra 1 = Khali `0`)**, omit `G, D` in ascent, Dual `N/n` | **P1** `voc_l4_2_p1` (*Desh Aroha–Avaroha*, 95 XP): `Ṇ S R \| m P \| N Ṡ` / `Ṡ n D \| P m \| G R` / `G Ṇ S \| — — \| — —`<br>**P2** `voc_l4_2_p2` (*Desh Rupak Pakad & Monsoon Turns*, 100 XP): `R m P \| N Ṡ \| n D` / `P m G \| R G \| Ṇ S`<br>**P3** `voc_l4_2_p3` (*Desh Monsoon Geet (Rupak)*, 110 XP): 8-Avartan joyful 7-beat Desh composition celebrating `R m P` and `n D P m G R` |
| **`voc_l4_lesson_3`**<br>Raga Asavari: Aeolian Pathos (Asavari Thaat) | **Asavari**<br>Thaat: Asavari<br>V/S: `d` / `g` | `tanpura_jhaptaal`<br>`80 BPM` · `"Pa"` | `P̣ ḍ ṇ S R g m P d n Ṡ`<br>`-5..+14` | Asavari Thaat (`g, d, n`), omit `g, n` in ascent (`S R m P d Ṡ`) | **P1** `voc_l4_3_p1` (*Asavari Aroha–Avaroha*, 95 XP): `S R \| m P d \| Ṡ — \| Ṡ n d \| P m \| g R S`<br>**P2** `voc_l4_3_p2` (*Asavari Pakad & Komal-d Focus*, 100 XP): `R m \| P d P \| m P \| g R S`<br>**P3** `voc_l4_3_p3` (*Asavari Morning Bandish (Jhaptaal)*, 110 XP): 8-bar poignant Jhaptaal composition emphasizing `m P d Ṡ` & `d P m g R S` |
| **`voc_l4_lesson_4`**<br>Raga Kedar: Dual Madhyam & Vakra Chalan | **Kedar**<br>Thaat: Kalyan<br>V/S: `m` / `S` | `tanpura_teentaal`<br>`88 BPM` · `"Pa"` | `P̣ Ḍ Ṇ S R G m M P D N Ṡ Ṙ`<br>`-5..+14` | First **Dual Madhyam (`m` & `M`)**, curved (*Vakra*) leaps `S–m` & `M P D P m` | **P1** `voc_l4_4_p1` (*Kedar Vakra Aroha–Avaroha*, 100 XP): `S m m P \| D P N D \| Ṡ — Ṡ N \| D P M P \| D P m R \| S — — —`<br>**P2** `voc_l4_4_p2` (*Kedar Dual-Ma Pakad & Phrases*, 105 XP): `S m, m P, M P D P m, G m R S`<br>**P3** `voc_l4_4_p3` (*Level 4 Capstone: Kedar Evening Bandish*, 115 XP): 8-bar Teentaal Bandish weaving `S–m` leaps and `M P D P m` cadences |

#### Level 5 — Ektaal (12 Beats), Ma-Tanpura, Meend & Dugun Agility (`voc_level_5`)
`focusTags: ["Ektaal (12)", "Ma-Tanpura", "Bihag · Bageshri · Malkauns", "Dugun 2×"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l5_lesson_1`**<br>Raga Bihag: Night-Romance & Kan-Swara | **Bihag**<br>Thaat: Bilawal<br>V/S: `G` / `N` | `tanpura_teentaal`<br>`88 BPM` · `"Pa"` | `P̣ Ṇ S R G m M P D N Ṡ Ġ`<br>`-5..+16` | Ascending Shuddha `m` (`Ṇ S G m P N Ṡ`), descending jewel Tivra `M` (`P M G m G`), light **Kan** | **P1** `voc_l5_1_p1` (*Bihag Aroha–Avaroha*, 105 XP): `Ṇ S G m \| P N Ṡ — \| Ṡ N D P \| M G m G \| R S — —`<br>**P2** `voc_l5_1_p2` (*Bihag Kan-Swara & Pakad*, 110 XP): `Ṇ S G m P, G m P N Ṡ, N D P M G m G R S`<br>**P3** `voc_l5_1_p3` (*Bihag Romantic Bandish (Teentaal)*, 120 XP): 8-bar Teentaal Bandish soaring cleanly to Taar `Ġ` |
| **`voc_l5_lesson_2`**<br>Raga Bageshri: Ma-Tanpura, Meend & Ektaal | **Bageshri**<br>Thaat: Kafi<br>V/S: `m` / `S` | `tanpura_ektaal`<br>`78 BPM` · **`"Ma"`** | `ṃ Ḍ ṇ S R g m P D n Ṡ ġ`<br>`-7..+15` | **12-beat Ektaal**, **Ma-tuned Tanpura**, smooth **Meend** glides (`D→m`, `m→g→S`) | **P1** `voc_l5_2_p1` (*Bageshri Aroha–Avaroha*, 110 XP): `ṇ S g m D n \| Ṡ — Ṡ n D m \| P D g m R S`<br>**P2** `voc_l5_2_p2` (*Bageshri Meend & Pakad*, 115 XP): `Ḍ ṇ S m, m D n D~m, m P D g, m~g R S`<br>**P3** `voc_l5_2_p3` (*Bageshri Nocturnal Bandish (Ektaal)*, 125 XP): 8-bar (4-Avartan) 12-beat Bandish with expressive `D→m` meends |
| **`voc_l5_lesson_3`**<br>Raga Malkauns: Midnight Pentatonic Gravity | **Malkauns**<br>Thaat: Bhairavi<br>V/S: `m` / `S` | `tanpura_ektaal`<br>`76 BPM` · **`"Ma"`** | `ṃ ḍ ṇ S g m d n Ṡ ġ`<br>`-7..+15` | Singing without Pancham (`P`), solemn **Meend** (`m→g→S`, `d→m`), deep `ṃ ḍ ṇ S` | **P1** `voc_l5_3_p1` (*Malkauns Aroha–Avaroha*, 110 XP): `ḍ ṇ S g m d \| n Ṡ — Ṡ n d \| m g S — — —`<br>**P2** `voc_l5_3_p2` (*Malkauns Pakad & Deep Glides*, 115 XP): `g m d m, g m g~S, ṃ ḍ ṇ S g m`<br>**P3** `voc_l5_3_p3` (*Malkauns Midnight Bandish (Ektaal)*, 125 XP): 8-bar majestic 12-beat Bandish spanning `ṃ..ġ` |
| **`voc_l5_lesson_4`**<br>Dugun Layakari & Speed Alankar Clinic | **Yaman & Bhupali**<br>Thaat: Kalyan<br>V/S: `G` / `N` | `tanpura_teentaal`<br>`96 BPM` · `"Pa"` | `Ḍ Ṇ S R G M P D N Ṡ Ṙ Ġ`<br>`-3..+16` | **Thah (1×) → Dugun (2×)** eighth-note acceleration, crisp 5-note paltas | **P1** `voc_l5_4_p1` (*Thah-to-Dugun Scalar Bridge*, 115 XP): Quarter-note Bhupali/Yaman ascent doubled cleanly to 8th notes<br>**P2** `voc_l5_4_p2` (*5-Note Zigzag Dugun Paltas*, 120 XP): `S R G M P, R G M P D, G M P D N, M P D N Ṡ` & mirror<br>**P3** `voc_l5_4_p3` (*Level 5 Capstone: Yaman Dugun Showcase*, 130 XP): 8-bar Teentaal Sthayi + Antara culminating in crisp 2× Dugun runs |

#### Level 6 — Sandhiprakash Thaats (Poorvi, Marwa, Todi) & Murki (`voc_level_6`)
`focusTags: ["All 10 Thaats", "Murki Turns", "Ni-Tanpura", "Hansadhwani · Todi"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l6_lesson_1`**<br>Raga Hansadhwani: Sparkling Pentatonic & Murki | **Hansadhwani**<br>Thaat: Bilawal<br>V/S: `R` / `P` | `tanpura_teentaal`<br>`104 BPM` · `"Pa"` | `P̣ Ṇ S R G P N Ṡ Ṙ Ġ`<br>`-5..+16` | Brisk pentatonic skips (`G–P–N–Ṡ`), delicate 3-note **Murki** turns (`G P G`, `N Ṡ N`) | **P1** `voc_l6_1_p1` (*Hansadhwani Aroha–Avaroha*, 120 XP): `Ṇ S R G \| P N Ṡ — \| Ṡ N P G \| R S Ṇ S`<br>**P2** `voc_l6_1_p2` (*Hansadhwani Murki & Pakad*, 125 XP): `G R S Ṇ, S R G P, (N Ṡ N) P G (R G R) S`<br>**P3** `voc_l6_1_p3` (*Hansadhwani Drut Bandish (Teentaal)*, 135 XP): 8-bar joyful brisk composition climbing to Taar `Ṙ Ġ` |
| **`voc_l6_lesson_2`**<br>Raga Puriya Dhanashree: Poorvi Thaat Dusk | **Puriya Dhanashree**<br>Thaat: **Poorvi**<br>V/S: `P` / `S` | `tanpura_ektaal`<br>`78 BPM` · `"Pa"` | `P̣ ḍ Ṇ S r G M P d N Ṡ ṙ Ġ`<br>`-5..+16` | Poorvi Thaat (`r, M, d` + **Shuddha `G`!**), poignant `M r G, r S` vakra cadence | **P1** `voc_l6_2_p1` (*Puriya Dhanashree Aroha–Avaroha*, 125 XP): `Ṇ r G M P d \| N Ṡ — Ṡ N d \| P M G M r G \| r S — — — —`<br>**P2** `voc_l6_2_p2` (*Dusk Pakad & Twilight Turns*, 130 XP): `Ṇ r G M P, M d P, M G M r G, r S`<br>**P3** `voc_l6_2_p3` (*Puriya Dhanashree Sunset Bandish (Ektaal)*, 140 XP): 8-bar deeply moving 12-beat sunset composition |
| **`voc_l6_lesson_3`**<br>Raga Marwa: Pa-less Tension & Ni-Tanpura | **Marwa**<br>Thaat: **Marwa**<br>V/S: `r` / `D` | `tanpura_jhaptaal`<br>`74 BPM` · **`"Ni"`** | `Ḍ Ṇ S r G M D N Ṡ ṙ Ġ`<br>`-3..+16` | Marwa Thaat (`r, M`, omit `P`!), **Ni-tuned Tanpura**, lingering tension on `r` & `D` | **P1** `voc_l6_3_p1` (*Marwa Aroha–Avaroha*, 125 XP): `Ḍ Ṇ \| r G M \| D N \| Ṡ — — \| Ṡ N \| D M G \| r — \| Ḍ Ṇ S`<br>**P2** `voc_l6_3_p2` (*Marwa r–D Axis & Pakad*, 130 XP): `Ḍ Ṇ r, G M D, M G r, Ṇ Ḍ S`<br>**P3** `voc_l6_3_p3` (*Marwa Twilight Bandish (Jhaptaal)*, 140 XP): 8-bar contemplative 10-beat dusk Bandish |
| **`voc_l6_lesson_4`**<br>Raga Miyan Ki Todi: All 10 Thaats Complete | **Miyan Ki Todi**<br>Thaat: **Todi**<br>V/S: `d` / `g` | `tanpura_rupak`<br>`78 BPM` · `"Pa"` | `P̣ ḍ Ṇ S r g M P d N Ṡ ṙ ġ`<br>`-5..+15` | Todi Thaat (`r, g, M, d`), skip `P` in ascent, weeping `r→g→r→S` meend | **P1** `voc_l6_4_p1` (*Todi Aroha–Avaroha*, 130 XP): `S r g \| M d \| N Ṡ` / `Ṡ N d \| P M \| g r` / `g r S \| — — \| — —`<br>**P2** `voc_l6_4_p2` (*Todi Pakad & Meend Study*, 135 XP): `ḍ Ṇ S r g, r g M d P, M g r g r S`<br>**P3** `voc_l6_4_p3` (*Level 6 Capstone: Miyan Ki Todi Bandish (Rupak)*, 145 XP): 8-Avartan 7-beat morning masterpiece completing all 10 Thaats |

#### Level 7 — Darbari Andolan, Taar Saptak Command & Gamak (`voc_level_7`)
`focusTags: ["Darbari Andolan", "Taar Saptak Ṗ", "Gamak Impulse", "Miyan Malhar"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l7_lesson_1`**<br>Raga Darbari Kanada: Heavy Andolan & Majesty | **Darbari Kanada**<br>Thaat: Asavari<br>V/S: `R` / `P` | `tanpura_ektaal`<br>`66 BPM` · `"Pa"` | `P̣ ḍ ṇ S R g m P d n Ṡ Ṙ`<br>`-5..+14` | Heavy **Andolan** on Ati-Komal `g` & `d`, Mandra Kharaj power, `d n P, m P g, m R S` | **P1** `voc_l7_1_p1` (*Darbari Mandra–Madhya Chalan*, 135 XP): `P̣ ḍ ṇ S R g~ R S \| m P d~ n Ṡ \| Ṡ d~ n P m P g~ m R S`<br>**P2** `voc_l7_1_p2` (*Darbari Andolan & Kanada Pakad*, 140 XP): Sustained slow pitch oscillations on `g` & `d` (`R g~ m R S`, `m P d~ n P`)<br>**P3** `voc_l7_1_p3` (*Darbari Midnight Court Bandish (Ektaal)*, 150 XP): 8-bar regal 12-beat composition in Tansen court style |
| **`voc_l7_lesson_2`**<br>Taar Saptak Extension (`Ṡ` to `Ṗ`) & High Breath | **Yaman & Bhupali**<br>Thaat: Kalyan<br>V/S: `G` / `D` | `tanpura_teentaal`<br>`92 BPM` · `"Pa"` | `S R G M P D N Ṡ Ṙ Ġ Ṁ Ṗ`<br>**`0..+19`** | Opening full **Taar Saptak (`Ṡ..Ṗ`)**, relaxed head-mix resonance without strain | **P1** `voc_l7_2_p1` (*Taar Saptak Stepwise Climbs*, 135 XP): `P D N Ṡ \| Ṙ Ġ Ṁ Ṗ \| Ṗ Ṁ Ġ Ṙ \| Ṡ N D P`<br>**P2** `voc_l7_2_p2` (*Antara Peak Pentatonic Paltas*, 140 XP): `P D Ṡ Ṙ Ġ, D Ṡ Ṙ Ġ Ṗ, Ṗ Ġ Ṙ Ṡ D P`<br>**P3** `voc_l7_2_p3` (*Soaring Kalyan Antara Etude*, 150 XP): 8-bar Teentaal showcase cresting cleanly on sustained Taar `Ġ` and `Ṗ` |
| **`voc_l7_lesson_3`**<br>Gamak Technique & Diaphragmatic Drive | **Malkauns**<br>Thaat: Bhairavi<br>V/S: `m` / `S` | `tanpura_teentaal`<br>`96 BPM` · `"Ma"` | `ṃ ḍ ṇ S g m d n Ṡ ġ ṁ`<br>`-7..+17` | Energetic **Gamak** lower-neighbor shakes on every beat with abdominal bounce | **P1** `voc_l7_3_p1` (*Gamak Impulse Foundations*, 140 XP): Pairwise neighbor shakes `(ṇ)S (S)g (g)m (m)d (d)n (n)Ṡ`<br>**P2** `voc_l7_3_p2` (*Malkauns Gamak Alankars*, 145 XP): Connected undulating Gamak climbs across `ṇ..ġ`<br>**P3** `voc_l7_3_p3` (*Malkauns Gamak-Ang Bandish (Teentaal)*, 155 XP): 8-bar driving Bandish ending with a forceful Gamak Taan onto Sam |
| **`voc_l7_lesson_4`**<br>Raga Miyan Malhar: Monsoon Slides & Dual-Ni | **Miyan Malhar**<br>Thaat: Kafi<br>V/S: `m` / `S` | `tanpura_ektaal`<br>`82 BPM` · `"Pa"` | `P̣ ṇ Ṇ S R g m P D n N Ṡ Ṙ ṁ`<br>`-5..+17` | Thunderbolt `m R P` leap, adjacent `n D N Ṡ` dual-Nishad glide, rolling `g m R S` | **P1** `voc_l7_4_p1` (*Miyan Malhar Vakra Aroha–Avaroha*, 145 XP): `Ṇ S m R P m \| P n D N Ṡ — \| Ṡ n P m P g \| m R S — — —`<br>**P2** `voc_l7_4_p2` (*Malhar Pakad & Dual-Ni Slide*, 150 XP): `m R P, m P g~ m R S, m P n~ D N Ṡ`<br>**P3** `voc_l7_4_p3` (*Level 7 Capstone: Miyan Malhar Bandish (Ektaal)*, 160 XP): 8-bar dramatic monsoon Ektaal capstone |

#### Level 8 — Virtuoso Taans, Mathematical Tihais & Drut Tarana (`voc_level_8`)
`focusTags: ["Sapat & Chhoot Taans", "Sam Tihai", "Drut Tarana", "Bol-Banao & Khatka"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l8_lesson_1`**<br>Sapat & Vakra Taans (Full-Octave Velocity) | **Yaman**<br>Thaat: Kalyan<br>V/S: `G` / `N` | `tanpura_teentaal`<br>`112 BPM` · `"Pa"` | `Ḍ Ṇ S R G M P D N Ṡ Ṙ Ġ Ṁ`<br>`-3..+18` | Rapid unbroken **Sapat Taans** & permutational **Vakra Taans** in 16th/8th drive | **P1** `voc_l8_1_p1` (*Yaman Sapat Taan Escalator*, 150 XP): `Ṇ R G M P D N Ṡ Ṙ Ġ Ṙ Ṡ N D P M G R S` across progressive speed ramps<br>**P2** `voc_l8_1_p2` (*Vakra & Koot Taan Permutations*, 155 XP): `Ṇ R G R, G M G M, P M P D, P D N Ṡ` descending to Sam<br>**P3** `voc_l8_1_p3` (*Yaman Drut Taan Bandish*, 165 XP): Bandish Mukhda alternating with 4 escalating Sapat & Vakra Taans |
| **`voc_l8_lesson_2`**<br>Chhoot Taans & Mathematical Sam Tihais | **Hansadhwani**<br>Thaat: Bilawal<br>V/S: `R` / `P` | `tanpura_teentaal`<br>`116 BPM` · `"Pa"` | `P̣ Ṇ S R G P N Ṡ Ṙ Ġ Ṗ`<br>`-5..+19` | Wide-interval **Chhoot Taans** (`S–P, R–N, G–Ṡ, P–Ġ`) + 3× **Damdar/Bedam Tihai** snapping onto Matra 1 | **P1** `voc_l8_2_p1` (*Chhoot Taan Wide Leaps*, 150 XP): Clean scoop-free leaps `S P, R N, G Ṡ, P Ṙ, N Ġ, Ṡ Ṗ`<br>**P2** `voc_l8_2_p2` (*Sam Tihai Mathematics*, 155 XP): Exact 5-beat + 1-beat pause × 3 (`G P N Ṡ N P G R S` × 3 → Sam)<br>**P3** `voc_l8_2_p3` (*Hansadhwani Chhoot & Tihai Etude*, 165 XP): Exhilarating Teentaal finale crowned by a tight Bedam Tihai |
| **`voc_l8_lesson_3`**<br>Drut Tarana Mastery (Rhythmic Bol Syllables) | **Yaman**<br>Thaat: Kalyan<br>V/S: `G` / `N` | `tanpura_teentaal`<br>`128 BPM` · `"Pa"` | `Ṇ R G M P D N Ṡ Ṙ Ġ Ṁ`<br>`-1..+18` | Brisk **Tarana** syllables (`ta na de re na, o da ni, dir dir tom`) with crisp diction | **P1** `voc_l8_3_p1` (*Tarana Bol Articulation*, 155 XP): `Ta na de re na \| o da ni \| dim ta na na` on Yaman phrases<br>**P2** `voc_l8_3_p2` (*Tarana Antara & Dir-Dir Taans*, 160 XP): High-register `M D N Ṡ \| Ṙ Ṡ N D P M G R S` with `dir dir tom`<br>**P3** `voc_l8_3_p3` (*Yaman Drut Tarana (Teentaal)*, 170 XP): Full concert-tempo Drut Tarana with sparkling Sam Tihai |
| **`voc_l8_lesson_4`**<br>Mishra Bhairavi: Thumri, Khatka & Bol-Banao | **Mishra Bhairavi**<br>Thaat: Bhairavi<br>V/S: `m` / `S` | `tanpura_dadra`<br>`92 BPM` · `"Pa"` | `P̣ ḍ ṇ S r R g G m M P d D n N Ṡ ṁ`<br>`-5..+17` | **Bol-Banao** expressive variations, nimble **Khatka** clusters, tasteful chromatic passing hues | **P1** `voc_l8_4_p1` (*Bhairavi Khatka & Murki Clinic*, 155 XP): Rapid grace clusters on `g m P d P m g r S` + touching `R`/`M`<br>**P2** `voc_l8_4_p2` (*Bol-Banao Three-Mood Study*, 160 XP): 3 progressive emotional variations of one Dadra line<br>**P3** `voc_l8_4_p3` (*Level 8 Capstone: Bhairavi Thumri Finale (Dadra)*, 170 XP): Expressive semi-classical showpiece |

#### Level 9 — Concert Khayal Architecture & Conservatory Capstones (`voc_level_9`)
`focusTags: ["Multani & Rageshri", "Full Khayal Arc", "P̣..Ṗ Full Span", "Ragamala Capstone"]`

| Lesson ID & Title | Raga · Thaat · Vadi/Samvadi | Taal · BPM · Tanpura | Swara Set & Range | Ornament / Skill Goal | Parts 1–3 (ID, Title, `xpReward`, Core Swara Pattern) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`voc_l9_lesson_1`**<br>Raga Multani: Todi Thaat Afternoon Concert Gem | **Multani**<br>Thaat: Todi<br>V/S: `P` / `S` | `tanpura_ektaal`<br>`82 BPM` · `"Pa"` | `P̣ Ṇ S r g M P d N Ṡ ṙ ġ Ṁ`<br>`-5..+18` | Audava-Sampurna Todi-family (`Ṇ S g M P N Ṡ` / `Ṡ N d P M g r S`), omit `r, d` in ascent | **P1** `voc_l9_1_p1` (*Multani Aroha–Avaroha & Badhat*, 165 XP): `Ṇ S g M P N \| Ṡ — Ṡ N d P \| M g r S — —`<br>**P2** `voc_l9_1_p2` (*Multani Pakad & Ektaal Taans*, 170 XP): `P̣ Ṇ S g M P, M g M g r S` + crisp 12-beat Ektaal Taans<br>**P3** `voc_l9_1_p3` (*Multani Concert Bandish (Ektaal)*, 180 XP): Full Sthayi + Antara + Taan resolution |
| **`voc_l9_lesson_2`**<br>Raga Rageshri: Pa-less Velvet Night Khayal | **Rageshri**<br>Thaat: Khamaj<br>V/S: `G` / `n` | `tanpura_jhaptaal`<br>`84 BPM` · **`"Ma"`** | `ṃ Ḍ ṇ S R G m D n Ṡ Ṙ Ġ ṁ`<br>`-7..+17` | Completely Pa-less (`S G m D n Ṡ` / `Ṡ n D m G R S`), bright `G` contrast vs Bageshri's `g` | **P1** `voc_l9_2_p1` (*Rageshri Aroha–Avaroha*, 165 XP): `Ḍ ṇ \| S G m \| D n \| Ṡ — — \| Ṡ n \| D m G \| R S`<br>**P2** `voc_l9_2_p2` (*Rageshri Pakad & Jhaptaal Alankars*, 170 XP): `Ḍ ṇ S, G m D, n D m, G m R S`<br>**P3** `voc_l9_2_p3` (*Rageshri Concert Bandish (Jhaptaal)*, 180 XP): Lush 10-beat midnight Khayal with flowing Meends |
| **`voc_l9_lesson_3`**<br>Complete Khayal Arc: Alap → Bandish → Taan | **Yaman**<br>Thaat: Kalyan<br>V/S: `G` / `N` | `tanpura_free` (`68`) → `tanpura_teentaal` (`100` → `124`) · `"Pa"` | `P̣ Ḍ Ṇ S R G M P D N Ṡ Ṙ Ġ Ṁ Ṗ`<br>**`-5..+19`** | End-to-end recital structure spanning the entire 2-octave `P̣..Ṗ` conservatory voice | **P1** `voc_l9_3_p1` (*Yaman Concert Alap (Free Rhythm)*, 175 XP): Unhurried Mandra–Madhya–Taar raga unfolding (`P̣..Ġ`)<br>**P2** `voc_l9_3_p2` (*Yaman Madhya Khayal & Sargam Taans*, 180 XP): Sthayi + Antara woven with 8- & 16-beat Sargam Taans<br>**P3** `voc_l9_3_p3` (*Yaman Drut Taans & Grand Tihai*, 190 XP): Virtuoso `P̣..Ṗ` Chhoot + Sapat + Gamak Taans snapping to Sam |
| **`voc_l9_lesson_4`**<br>Level 9 Grand Capstone: Ragamala Concert Finale | **Ragamala Suite**<br>(`Yaman → Bhimpalasi → Malkauns → Bhairavi`) | `tanpura_teentaal`<br>`108–132 BPM` · `"Pa"` | All 12 Swaras<br>**`-7..+19`** | Live 4-raga tonic-locked modulation without losing `Sa`, concert stage mastery | **P1** `voc_l9_4_p1` (*Ragamala Swara Modulations*, 185 XP): Clean pivots on `Sa` across Kalyan → Kafi → Malkauns → Bhairavi<br>**P2** `voc_l9_4_p2` (*Four-Raga Pakad & Tarana Bridge*, 190 XP): Chaining all 4 iconic raga Pakads seamlessly inside Teentaal<br>**P3** `voc_l9_4_p3` (*Level 9 Grand Finale: Ragamala Showcase*, 200 XP): Full conservatory diploma finale culminating in a triumphant Sam Tihai |

---

## 7. Authentic Hindustani Vocal Repertoire (`js/vocal/songs.js` — 8 Songs)

These 8 dedicated conservatory vocal pieces appear alongside the auto-arranged library songs whenever the user switches to **Vocal** mode in **Songs** or **Studio**. Each is tonic-relative (`swaraOffset`), fully notated with **Sthayi + Antara** (8–16 bars / 32–72+ vocal notes), phonetic Bandish/Sargam/Tarana lyrics (`lyric`), exact Raga metadata, and authentic Tanpura + Tabla backing.

### 7.1 Vocal Repertoire Catalog Overview

| # | `id` | Title & Form | Raga (Thaat) | Taal & `backingStyle` | BPM | Tanpura | Range (`swaraOffset`) | Tier |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| 1 | `voc_song_yaman_eri_aali` | **Eri Aali Piya Bina** *(Chhota Khayal)* | **Yaman** (Kalyan) | Teentaal (16) · `tanpura_teentaal` | `96` | `"Pa"` | `-1..+16` (`Ṇ..Ġ`) | Lv 2–3 |
| 2 | `voc_song_bhupali_sargam` | **Prabhat Swara Malika** *(Sargam Geet)* | **Bhupali** (Kalyan) | Teentaal (16) · `tanpura_teentaal` | `92` | `"Pa"` | `-3..+16` (`Ḍ..Ġ`) | Lv 2 |
| 3 | `voc_song_bhairav_jaago` | **Jaago Mohan Pyare** *(Dawn Bandish)* | **Bhairav** (Bhairav) | Teentaal (16) · `tanpura_teentaal` | `84` | `"Pa"` | `-1..+16` (`Ṇ..Ġ`) | Lv 3–4 |
| 4 | `voc_song_bhimpalasi_ja_ja_re` | **Jaa Jaa Re Apne Mandirwa** *(Bandish)* | **Bhimpalasi** (Kafi) | Teentaal (16) · `tanpura_teentaal` | `94` | `"Pa"` | `-2..+15` (`ṇ..ġ`) | Lv 4 |
| 5 | `voc_song_malkauns_pag_laagan` | **Pag Laagan De** *(Midnight Bandish)* | **Malkauns** (Bhairavi) | Ektaal (12) · `tanpura_ektaal` | `78` | `"Ma"` | `-4..+15` (`ḍ..ġ`) | Lv 5 |
| 6 | `voc_song_khamaj_koyaliya` | **Koyaliya Gaan Sunaave** *(Thumri-Ang)* | **Khamaj** (Khamaj) | Dadra (6) · `tanpura_dadra` | `92` | `"Pa"` | `-1..+16` (`Ṇ..Ġ`) | Lv 3 |
| 7 | `voc_song_bageshri_kaun_gat` | **Kaun Gat Bhayi Mori** *(Khayal)* | **Bageshri** (Kafi) | Jhaptaal (10) · `tanpura_jhaptaal` | `82` | `"Ma"` | `-3..+15` (`Ḍ..ġ`) | Lv 5–6 |
| 8 | `voc_song_desh_tarana` | **Ta Na De Re Na** *(Drut Tarana)* | **Desh** (Khamaj) | Teentaal (16) · `tanpura_teentaal` | `122` | `"Pa"` | `-5..+16` (`P̣..Ġ`) | Lv 6–8 |

### 7.2 Full Melodic & Lyric Phrase Blueprints (Sthayi + Antara)

> Format: `swara(lyric):beats` grouped by vibhag/bar (`|`). Implementers convert directly via `buildVocalPhraseNotes(bars, bpm, beatsPerMeasure, taalMeta)`.

1. **`voc_song_yaman_eri_aali` — "Eri Aali Piya Bina" (Yaman · Teentaal · 96 BPM)**
   - *Raga*: `Aroha: Ṇ R G M D N Ṡ` · `Avaroha: Ṡ N D P M G R S` · `Vadi: G`, `Samvadi: N` · `Prahar: Evening`
   - **Sthayi (Bars 0–7, 2 Avartans)**:
     - B0 (Sam): `P(E-):1 P(ri):1 M(Aa-):1 G(li):1` | B1: `R(Pi-):1 G(ya):1 R(bi-):1 S(na):1`
     - B2 (Khali): `Ṇ(Sa-):1 R(khi):1 G(e-):1 M(ri):1` | B3: `D(Aa-):1 N(li):1 Ṡ(pi-):1 —`
     - B4 (Sam): `Ṡ(ya):1 N(bi-):1 D(na):1 P(—):1` | B5: `M(ka-):1 D(la):1 P(na):1 M(pa-):1`
     - B6 (Khali): `G(ra-):1 M(ta):1 G(mo-):1 R(he):1` | B7: `Ṇ(gha-):1 R(di):1 G(pa-):1 R(la):1`
   - **Antara (Bars 8–15, 2 Avartans)**:
     - B8 (Sam): `M(Ja-):1 D(ba):1 N(se):1 Ṡ(pi-):1` | B9: `Ṡ(ya):1 Ṡ(pa-):1 Ṙ(ra-):1 Ṡ(de-):1`
     - B10 (Khali): `N(sa):1 D(ga-):1 N(ye):1 Ṡ(—):1` | B11: `Ġ(gha-):1 Ṙ(di):1 Ṡ(pa-):1 N(la):1`
     - B12 (Sam): `D(chhi-):1 P(na):1 M(di-):1 G(na):1` | B13: `R(rain):1 G(a):1 M(bi-):1 P(na):1`
     - B14 (Khali): `M(E-):1 D(ri):1 P(Aa-):1 M(li):1` | B15: `G(Pi-):1 R(ya):1 S(bi-):2` (resolving onto Sam `S`)

2. **`voc_song_bhupali_sargam` — "Prabhat Swara Malika" (Bhupali · Teentaal · 92 BPM)**
   - *Raga*: `Aroha: S R G P D Ṡ` · `Avaroha: Ṡ D P G R S` · `Vadi: G`, `Samvadi: D` · `Prahar: Evening`
   - **Sthayi (Bars 0–7)**:
     - B0: `G(Ga):1 R(Re):1 S(Sa):1 Ḍ(Ḍha):1` | B1: `S(Sa):1 R(Re):1 G(Ga):1 P(Pa):1`
     - B2: `G(Ga):1 P(Pa):1 D(Dha):1 P(Pa):1` | B3: `G(Ga):1 R(Re):1 S(Sa):2`
     - B4: `S(Sa):1 R(Re):1 G(Ga):1 G(Ga):1` | B5: `P(Pa):1 G(Ga):1 D(Dha):1 P(Pa):1`
     - B6: `G(Ga):1 R(Re):1 G(Ga):1 P(Pa):1` | B7: `G(Ga):1 R(Re):1 S(Sa):2`
   - **Antara (Bars 8–15)**:
     - B8: `G(Ga):1 P(Pa):1 D(Dha):1 Ṡ(Ṡa):1` | B9: `Ṡ(Ṡa):1 Ṡ(Ṡa):1 D(Dha):1 Ṡ(Ṡa):1`
     - B10: `Ṙ(Ṙe):1 Ġ(Ġa):1 Ṙ(Ṙe):1 Ṡ(Ṡa):1` | B11: `D(Dha):1 P(Pa):1 G(Ga):2`
     - B12: `G(Ga):1 P(Pa):1 D(Dha):1 Ṡ(Ṡa):1` | B13: `Ṙ(Ṙe):1 Ṡ(Ṡa):1 D(Dha):1 P(Pa):1`
     - B14: `G(Ga):1 P(Pa):1 D(Dha):1 P(Pa):1` | B15: `G(Ga):1 R(Re):1 S(Sa):2`

3. **`voc_song_bhairav_jaago` — "Jaago Mohan Pyare" (Bhairav · Teentaal · 84 BPM)**
   - *Raga*: `Aroha: S r G m P d N Ṡ` · `Avaroha: Ṡ N d P m G r S` · `Vadi: d`, `Samvadi: r` · `Prahar: Dawn`
   - **Sthayi (Bars 0–7)**:
     - B0: `r(Jaa-):1 G(go):1 m(Mo-):1 d(han):1` | B1: `d(Pyaa-):1 P(re):1 m(—):2` *(Andolan on `d`)*
     - B2: `m(San-):1 P(wa-):1 d(ri):1 P(soo-):1` | B3: `m(rat):1 G(mo-):1 m(re):1 G(man):1`
     - B4: `r(bhaa-):1 G(ve):1 m(Jaa-):1 d(go):1` | B5: `P(Mo-):1 m(han):1 G(Pyaa-):1 r(re):1`
     - B6: `S(Sun-):1 m(dar):1 m(Shya-):1 P(ma):1` | B7: `d(ha-):1 P(maa-):1 m(re):1 S(—):1`
   - **Antara (Bars 8–15)**:
     - B8: `m(Bho-):1 P(ra):1 d(bha-):1 N(yi):1` | B9: `Ṡ(u-):1 Ṡ(tha):1 Ṡ(Nan-):1 Ṡ(da):1`
     - B10: `ṙ(du-):1 Ġ(laa-):1 ṙ(re):1 Ṡ(—):1` | B11: `N(gaa-):1 d(va-):1 P(ta):1 d(sa-):1`
     - B12: `N(ba):1 Ṡ(na-):1 N(ra):1 d(naa-):1` | B13: `P(ri):1 m(dwaa-):1 G(re):1 m(—):1`
     - B14: `G(Jaa-):1 m(go):1 d(Mo-):1 P(han):1` | B15: `m(Pyaa-):1 G(re):1 r(—):1 S(—):1`

4. **`voc_song_bhimpalasi_ja_ja_re` — "Jaa Jaa Re Apne Mandirwa" (Bhimpalasi · Teentaal · 94 BPM)**
   - *Raga*: `Aroha: ṇ S g m P n Ṡ` · `Avaroha: Ṡ n D P m g R S` · `Vadi: m`, `Samvadi: S` · `Prahar: Afternoon`
   - **Sthayi (Bars 0–7)**:
     - B0: `P(Jaa):1 n(Jaa):1 Ṡ(Re):1 n(A-):1` | B1: `D(pne):1 P(Man-):1 m(di-):1 g(ra-):1`
     - B2: `m(wa):2 g(Su-):1 m(na):1` | B3: `P(paa-):1 n(ve-):1 Ṡ(gi):1 n(mo-):1`
     - B4: `D(ri):1 P(Saa-):1 m(sa):1 g(na-):1` | B5: `m(nan-):1 g(di-):1 R(ya):1 S(—):1`
     - B6: `ṇ(Jaa):1 S(Jaa):1 g(Re):1 m(A-):1` | B7: `P(pne):1 m(Man-):1 g(di-):1 R(ra):1`
   - **Antara (Bars 8–15)**:
     - B8: `g(Su-):1 m(na):1 P(pa-):1 n(ve):1` | B9: `Ṡ(gi):1 Ṡ(mo-):1 Ṡ(ri):1 Ṡ(saa-):1`
     - B10: `ġ(sa):1 Ṙ(na-):1 Ṡ(nan-):1 n(di-):1` | B11: `D(ya):1 P(ba-):1 n(ri):1 Ṡ(re):1`
     - B12: `Ṡ(Jaa):1 n(Jaa):1 D(Re):1 P(A-):1` | B13: `m(pne):1 g(Man-):1 m(di-):1 P(ra-):1`
     - B14: `m(wa):1 g(Su-):1 R(na):1 S(paa-):1` | B15: `ṇ(ve-):1 S(gi):1 g(—):1 S(—):1`

5. **`voc_song_malkauns_pag_laagan` — "Pag Laagan De" (Malkauns · Ektaal · 78 BPM · Ma-Tanpura)**
   - *Raga*: `Aroha: ḍ ṇ S g m d n Ṡ` · `Avaroha: Ṡ n d m g S` · `Vadi: m`, `Samvadi: S` · `Prahar: Late Night`
   - **Sthayi (Bars 0–3, 2 Avartans × 6-beat half-bars)**:
     - B0: `m(Pa-):1 g(ga):1 S(laa-):1 ḍ(ga-):1 ṇ(na):1 S(de):1`
     - B1: `g(Ma-):1 m(ha-):1 d(raa-):1 m(ja):1 g(Kun-):1 m(wa-):1`
     - B2: `g(ra):2 S(Pa-):1 ṇ(ga):1 ḍ(laa-):1 ṇ(ga-):1`
     - B3: `S(na):1 g(de):1 m(—):2 g(—):1 S(—):1`
   - **Antara (Bars 4–7, 2 Avartans)**:
     - B4: `g(Tu-):1 m(ma):1 d(bi-):1 n(na):1 Ṡ(ka-):1 Ṡ(u-):1`
     - B5: `ġ(na):1 Ṡ(ha-):1 n(maa-):1 d(ro):1 m(—):2`
     - B6: `d(da-):1 n(yaa):1 Ṡ(ka-):1 n(ro):1 d(Ma-):1 m(ha-):1`
     - B7: `g(raa-):1 m(ja):1 g(Pa-):1 S(ga):2 —`

6. **`voc_song_khamaj_koyaliya` — "Koyaliya Gaan Sunaave" (Khamaj · Dadra · 92 BPM)**
   - *Raga*: `Aroha: S G m P D N Ṡ` · `Avaroha: Ṡ n D P m G R S` · `Vadi: G`, `Samvadi: N/n` · `Prahar: Late Evening`
   - **Sthayi (Bars 0–7, 4 Avartans × 3-beat bars)**:
     - B0: `G(Ko-):1 m(ya-):1 P(li-):1` | B1: `D(ya):1 n(gaa-):1 D(na):1`
     - B2: `P(su-):1 m(naa-):1 G(ve):1` | B3: `R(—):1 S(—):1 Ṇ(—):1`
     - B4: `S(Ba-):1 G(gi-):1 m(yan):1` | B5: `P(men):1 D(ku-):1 P(hu):1`
     - B6: `m(ku-):1 G(hu):1 R(bo-):1` | B7: `S(le):2 —`
   - **Antara (Bars 8–15, 4 Avartans)**:
     - B8: `G(A-):1 m(ma-):1 P(ra-):1` | B9: `D(yi):1 N(da-):1 Ṡ(li):1`
     - B10: `Ṡ(pe):1 Ṙ(ba-):1 Ġ(yi-):1` | B11: `Ṙ(thi):1 Ṡ(gaa-):1 n(ve):1`
     - B12: `D(Ko-):1 P(ya-):1 D(li-):1` | B13: `n(ya):1 D(gaa-):1 P(na):1`
     - B14: `m(su-):1 G(naa-):1 R(ve):1` | B15: `S(—):2 —`

7. **`voc_song_bageshri_kaun_gat` — "Kaun Gat Bhayi Mori" (Bageshri · Jhaptaal · 82 BPM · Ma-Tanpura)**
   - *Raga*: `Aroha: ṇ S g m D n Ṡ` · `Avaroha: Ṡ n D m P D g m R S` · `Vadi: m`, `Samvadi: S` · `Prahar: Midnight`
   - **Sthayi (Bars 0–3, 2 Avartans × 5-beat half-bars)**:
     - B0: `Ḍ(Ka-):1 ṇ(u-):1 S(na):1 g(ga-):1 m(ta):1`
     - B1: `D(bha-):1 n(yi):1 D(mo-):1 m(ri):2` *(Meend `D→m`)*
     - B2: `m(pi-):1 P(ya):1 D(bi-):1 g(na):1 m(—):1`
     - B3: `g(ka-):1 R(u-):1 S(na):1 ṇ(ga-):1 S(ta):1`
   - **Antara (Bars 4–7, 2 Avartans)**:
     - B4: `g(Ta-):1 m(da-):1 D(pa-):1 n(ta):1 Ṡ(rai-):1`
     - B5: `Ṡ(na):1 ġ(bi-):1 Ṙ(ta-):1 Ṡ(yi):1 n(—):1`
     - B6: `D(ni-):1 n(sa):1 D(di-):1 m(na):1 P(ta-):1`
     - B7: `D(ka-):1 g(ta):1 m(ra-):1 R(hi):1 S(—):1`

8. **`voc_song_desh_tarana` — "Ta Na De Re Na" (Desh · Teentaal · 122 BPM · Drut Tarana)**
   - *Raga*: `Aroha: Ṇ S R m P N Ṡ` · `Avaroha: Ṡ n D P m G R G Ṇ S` · `Vadi: R`, `Samvadi: P` · `Prahar: Evening / Monsoon`
   - **Sthayi (Bars 0–7, 2 Avartans)**:
     - B0: `R(Ta):0.5 m(na):0.5 P(de):0.5 P(re):0.5 N(na):1 Ṡ(—):1` | B1: `n(O):1 D(da):1 P(ni):1 m(—):1`
     - B2: `G(Ta):0.5 R(da):0.5 G(re):0.5 m(da):0.5 P(ni):1 m(—):1` | B3: `G(Dim):1 R(ta):0.5 G(na):0.5 Ṇ(na):1 S(—):1`
     - B4: `P̣(Dir):0.5 Ṇ(dir):0.5 S(tom):1 R(ta):0.5 m(na):0.5 P(na):1` | B5: `m(Ta):0.5 P(na):0.5 N(de):0.5 Ṡ(re):0.5 n(na):1 D(—):1`
     - B6: `P(O):1 m(da):1 G(ni):1 R(ta):1` | B7: `G(na):0.5 R(na):0.5 Ṇ(de):1 S(re):1`
   - **Antara + Tihai (Bars 8–15, 2 Avartans)**:
     - B8: `m(Ya):1 P(la):1 N(li):1 Ṡ(—):1` | B9: `Ṡ(ya):0.5 Ṙ(la):0.5 Ġ(li):1 Ṙ(to-):1 Ṡ(m):1`
     - B10: `n(Ta):0.5 D(na):0.5 P(de):0.5 m(re):0.5 G(na):1 R(—):1` | B11: `R(Dir):0.5 m(dir):0.5 P(dir):0.5 N(dir):0.5 Ṡ(tom):2`
     - B12–B15 (Closing 3× Sam Tihai): `[n(Ta):0.5 D(na):0.5 P(de):0.5 m(re):0.5 G(na):0.5 R(ta):0.5 S(—):1]` × 3 resolving squarely onto final Sam `S(Tom):4`!

---

## 8. Universal `VocalArranger` (`js/vocal/arranger.js`)

Mirrors `UkuleleArranger` (`js/ukulele/arranger.js`) so **all 8 existing Piano songs** (`wise_men_say`, `d_major_groove`, `fur_elise`, `ode_to_joy`, `canon_in_d`, `imported_amazing_grace`, `imported_happy_birthday`, `imported_minuet_in_g`) AND **every user-imported MIDI, MusicXML, Gemini OMR Sheet Scan, or QuickComposer piece** automatically becomes a singable, tonic-transposable Hindustani Sargam score!

### 8.1 Arrangement Pipeline (`arrangeSongForVocal(sourceSong, options = {})`)

```js
options = {
    saMidi: 49,                  // Active user tonic (49 = Male C#3, 56 = Female G#3, or 47..60)
    intonation: "just",          // "just" | "12tet"
    preserveConcertKey: false,   // false = movable-Sa (transpose melody onto singer's comfortable Sa)
    minOffset: -5,               // Mandra P̣ (25-pad board floor; -7 Mandra ṃ also supported for Ma-Tanpura)
    maxOffset: 19,               // Taar Ṗ
    sweetMinOffset: -3,          // Mandra Ḍ
    sweetMaxOffset: 14,          // Taar Ṙ
    forceRearrange: false
}
```

1. **Idempotent Native Passthrough (`sourceSong.instrument === "vocal"`)**:
   - Clones `sourceSong` and calls `transposeVocalSong(clone, options.saMidi, { intonation })` — recomputing `pitch = saMidi + swaraOffset`, `targetFreqHz`, and `keySignature` in `O(N)`.
2. **Singing Voice Extraction (`extractVocalMelody`)**:
   - Prefers `hand === "right"` or `clef === "treble"` (fallback all notes).
   - Collapses simultaneous chord clusters (`|dt| <= 55 ms`) to the highest singing pitch so output is strictly **monophonic** (`0` simultaneous note collisions!).
   - Trims overlapping durations (`dt - 0.025 s`) while enforcing `duration >= 0.14 s` so every note is singable and evaluable.
3. **Key-to-Sa Offset Mapping (`computeSongKeyRootPc`)**:
   - Parses `sourceSong.keySignature` via `parseKeySignature` (`C → 0`, `D → 2`, `G → 7`, `Am → 9`). If absent, infers tonic from final cadence note + pitch-class duration histogram.
   - Expresses every melody pitch as a key-relative semitone offset (`rawOffset = pitch - baseTonicMidi`).
4. **Singable Vocal Tessitura Fitting (`fitMelodyToVocalRange`)**:
   - Evaluates global octave shifts `[-24, -12, 0, +12, +24]` minimizing penalty outside `[minOffset, maxOffset]` (`-5..+19`, or `-7..+19` for Ma-Tanpura) and soft penalty outside the vocal comfort zone `[-3..+14]` (`Ḍ..Ṙ`).
   - Folds any remaining wide instrumental leap (e.g., *Für Elise*'s high arpeggio) by `±12` into `[minOffset, maxOffset]` while preserving `swaraIndex` (`0..11`) identically.
   - Resolves `pitch = saMidi + swaraOffset` (movable-Sa default) so **both Male (`C#3`) and Female (`G#3`) singers sing every imported Western song effortlessly in their natural voice!**
5. **Thaat & Hindustani Backing Inference**:
   - Classifies the song's unique `swaraIndex` set against `THAAT_DEFINITIONS` (`[0,2,4,5,7,9,11]` → `"Bilawal"`, `[0,2,3,5,7,8,10]` → `"Asavari"`, chromatic/modulating → `"Mishra"`).
   - Maps meter to authentic Hindustani backing: `3/4`, `3/8`, or `6/8` → `tanpura_dadra` (`6`-beat); `4/4` or `2/4` → `tanpura_keherwa` (`8`-beat) or `tanpura_teentaal` (`16`-beat).
6. **Validator (`verifyVocalSong(vocalSong)`)**:
   - Enforces: `instrument === "vocal"`, `notes.length > 0`, every note has `pitch === saMidi + swaraOffset`, `swaraOffset ∈ [-12, 24]`, `duration >= 0.14`, valid calm `swaraColor`, `0` simultaneous note overlaps (`|dt| <= 55 ms`), and valid `backingStyle ∈ VALID_BACKING_STYLES`.

### 8.2 Auto-Arrangement Verification Preview (All 8 Built-In Piano Songs)

| Existing Song | Original Key / Meter | Inferred Thaat | Opening Sargam (`swaraOffset`) | Vocal `backingStyle` |
| :--- | :--- | :--- | :--- | :--- |
| **Ode to Joy** (`ode_to_joy`) | `C` · `4/4` | Bilawal | `G G m P P m G R S S R G G R R` | `tanpura_teentaal` |
| **Wise Men Say** (`wise_men_say`) | `D` · `6/8` | Bilawal / Mishra | `S P S R G m G R P̣ Ṇ S R G m G R S` | `tanpura_dadra` |
| **D-Major Groove** (`d_major_groove`) | `D` · `4/4` | Bilawal | `G R S Ḍ S R G P` | `tanpura_keherwa` |
| **Canon in D** (`canon_in_d`) | `D` · `2/4` | Bilawal | `G R S Ṇ Ḍ P̣ Ḍ Ṇ` | `tanpura_keherwa` |
| **Für Elise** (`fur_elise`) | `Am` · `3/8` | Asavari / Mishra | `P M P M P R m G S` *(relative to `Am` Sa)* | `tanpura_dadra` |
| **Amazing Grace** (`imported_amazing_grace`) | `G` · `3/4` | Bhupali / Bilawal | `P̣ S G S G R S Ḍ P̣` *(pure pentatonic!)* | `tanpura_dadra` |
| **Happy Birthday** (`imported_happy_birthday`) | `C` · `3/4` | Bilawal | `P̣ P̣ Ḍ P̣ S Ṇ \| P̣ P̣ Ḍ P̣ R S` | `tanpura_dadra` |
| **Minuet in G** (`imported_minuet_in_g`) | `G` · `3/4` | Bilawal | `P S R G m P S S` | `tanpura_dadra` |

---

## 9. Isolated Vocal Gamification (`js/gamification/progress.js`)

Vocal progression is strictly isolated under **`localStorage["music_learner_vocal_progress_v1"]`** (`VOCAL_STORAGE_KEY`), mirroring Piano (`"music_learner_piano_progress_v1"`) and Ukulele (`"music_learner_ukulele_progress_v1"`).

### 9.1 `VOCAL_RANKS` (6 Hindustani Conservatory Ranks)

```js
export const VOCAL_RANKS = [
    { rank: 1, id: "shishya",         title: "Shishya",         minXp: 0 },
    { rank: 2, id: "swara_sadhak",    title: "Swara Sadhak",    minXp: 250 },
    { rank: 3, id: "raga_rasik",      title: "Raga Rasik",      minXp: 650 },
    { rank: 4, id: "bandish_gayak",   title: "Bandish Gayak",   minXp: 1300 },
    { rank: 5, id: "taan_visharad",   title: "Taan Visharad",   minXp: 2400 },
    { rank: 6, id: "sangeet_acharya", title: "Sangeet Acharya", minXp: 4000 }
];
```

### 9.2 `VOCAL_ACHIEVEMENT_DEFINITIONS` (8 Achievements — Exact `ProgressManager` ID Parity)

```js
export const VOCAL_ACHIEVEMENT_DEFINITIONS = [
    {
        id: "first_steps",
        title: "Pratham Swara",
        description: "Complete your first vocal curriculum part or bandish play-along."
    },
    {
        id: "chord_explorer",
        title: "Alankar Sadhak",
        description: "Complete an Alankar & Pakad study part."
    },
    {
        id: "two_hand_harmony",
        title: "Bandish Gayak",
        description: "Complete a full Sargam Geet or Bandish performance part."
    },
    {
        id: "precision_95",
        title: "Sur Shuddha (95%+)",
        description: "Finish any vocal lesson part or song with 95% or higher pitch & taal accuracy."
    },
    {
        id: "golden_touch",
        title: "Swarna Kantha",
        description: "Earn 3 stars on 5 different vocal curriculum parts or repertoire songs."
    },
    {
        id: "streak_3",
        title: "Nitya Riyaz",
        description: "Practice vocal riyaz on 3 consecutive days."
    },
    {
        id: "level_complete",
        title: "Saptak Complete",
        description: "Complete every lesson and part in a full vocal curriculum level."
    },
    {
        id: "concert_repertoire",
        title: "Mehfil Repertoire",
        description: "Complete 3 full vocal repertoire Bandishes or Taranas."
    }
];
```

### 9.3 `ProgressManager` Constructor Integration Contract

In `js/gamification/progress.js`:
- Accept `options.instrument` in `"piano" | "ukulele" | "vocal"` (default `"piano"`).
- Default `storageKey` → `VOCAL_STORAGE_KEY` (`"music_learner_vocal_progress_v1"`), `ranks` → `VOCAL_RANKS`, `achievementDefinitions` → `VOCAL_ACHIEVEMENT_DEFINITIONS` when `instrument === "vocal"`.
- In `_evaluateAchievements()`, match:
  - `chord_explorer` on `part.partType === "chords" || part.partType === "alankar" || part.focus === "alankar_pakad"`.
  - `two_hand_harmony` on `part.partType === "combined" || part.partType === "bandish" || part.focus === "bandish"`.
- Maintain identical star thresholds (`>= 92%` → `3 ★`, `>= 75%` → `2 ★`, `>= 50%` or Wait completion → `1 ★`) and cascading Part → Lesson (`+40 XP`) → Level (`+120 XP`) completion bonuses across all `108` vocal parts.
