> [Docs Hub](../README.md) / **Pedagogy & Curricula**

# Pedagogy & Curricula Hub

Structured conservatory curricula across all 4 instruments:
- **Piano, Ukulele & Acoustic Guitar**: **Levels 1–3** active real-song curricula (`36` lessons · `113` musical-form parts · `10,289` verified notes · `50` `.m4a` stems `16.28 MiB` across `audio_backing/l1_l2/` [`34`, `11.43 MiB`] & `audio_backing/l3_l4/` [`16`, `4.85 MiB`] · `0%` bleed · `0.000 ms` sync · `<= 1` new chord/lesson · `0` Combined in L1 · `0` repetitive identical parts · additive `CURRENT_CURRICULUM_VERSION = 3` preserving 100% of L1–L2 mastery) + **Levels 4–9** structured interactive "Coming Soon" roadmap (`18` stubs via `LEVELS_4_TO_9_ROADMAP` in `js/curriculum/chord_theory.js`).
- **Hindustani Classical Vocal**: All **9 active levels** (`36` lessons · `108` parts · `3,513` notes · `voc_*` IDs · all `10` Thaats & `7` `tanpura_*` styles — 100% isolated & untouched).
- **Total Active Across All 4 Instruments**: **`72` lessons · `221` parts · `13,802` notes**.

---

## Navigation

| Area | Hub / Document | Summary |
| :--- | :--- | :--- |
| **Master 9-Level Roadmap** | [`docs/pedagogy/roadmap/README.md`](./roadmap/README.md) | Authoritative Piano/Ukulele/Guitar L1–L9 invariants, difficulty guardrails, Spiral Repertoire & `#chordUnlockModal` design |
| **Piano Pedagogy** | [`docs/pedagogy/piano/README.md`](./piano/README.md) | 61-key ergonomics, Low-Interval Limit, L1–L9 syllabus & Automatic Piano Fingering (Viterbi DP) research |
| **Ukulele Pedagogy** | [`docs/pedagogy/ukulele/README.md`](./ukulele/README.md) | High-G conventions, strum brick vs. arpeggio UX, `UKULELE_STRUM_PATTERNS`, L1–L9 syllabus & `UkuleleArranger` |
| **Acoustic Guitar Pedagogy** | [`docs/pedagogy/guitar/README.md`](./guitar/README.md) | 4 indexing rules, barre/muted-string schema, 36-lesson L1–L9 blueprint & `GuitarArranger` |
| **Hindustani Vocal Pedagogy** | [`docs/pedagogy/vocal/README.md`](./vocal/README.md) | 12-Swara JI/12-TET, 10 Thaats, 7 Taals, full L1–L9 blueprint (`108` parts), `8` Bandishes & `VocalArranger` |
| **Public Domain Provenance** | [`ATTRIBUTIONS.md`](../../ATTRIBUTIONS.md) | Verified 2026 Public Domain compositions, stem provenance & open licenses |

---

## 1. Active Levels 1–3 Real-Song Curriculum (`js/curriculum/real_songs_l1_l2.js`, `js/curriculum/real_songs_l3.js`)

| Level · Slot | Piano (`1,902` notes · 100% White Keys · `C→G→F→Am→G7→Dm`) | Ukulele (`3,677` notes · `37` parts · `798` bricks · `C→Am→F→G7→G→D→Em`) | Acoustic Guitar (`4,710` notes · `38` parts · `812` bricks · `Em→D→G→C→A→E→Am`) | Focus |
| :---: | :--- | :--- | :--- | :--- |
| **L1.1** | *Mary Had a Little Lamb* (Solo, EN) | ***Rain, Rain, Go Away*** (Solo · 100% Open Strings `G–C–E–A`, EN) | *Mary Had a Little Lamb* (Solo, EN) | **Solo** · `0` new chords |
| **L1.2** | *Row, Row, Row Your Boat* (`+C`, EN) | *Row, Row, Row Your Boat* (`+C`, EN · 2 Non-Repetitive Parts) | *Wade in the Water* (`+Em`, EN) | **Chords** · 1st chord |
| **L1.3** | *Twinkle, Twinkle, Little Star* (Solo, EN) | *Sakura Sakura* (Solo, Inst) | *Brahms' Lullaby* (Solo, Inst) | **Solo** · `0` new chords |
| **L1.4** | *Frère Jacques* (`+G`, FR+EN) | *Wade in the Water* (`+Am`, EN) | *Drunken Sailor* (`+D`, EN) | **Chords** · 2nd chord |
| **L2.1** | *La Bamba* (`+F`, ES+EN) | *Michael, Row the Boat Ashore* (`+F`, EN) | *Down in the Valley* (`+G`, 3/4 EN) | **Chords** · 3rd chord |
| **L2.2** | *Ode to Joy* (Solo, Inst · ★ Tier 1/3) | *Ode to Joy* (Solo `E-3` pinned, Inst · ★ Tier 1/3) | *Ode to Joy* (Solo, Inst · ★ Tier 1/3) | **Solo** · Spiral Tier 1 |
| **L2.3** | *Michael, Row the Boat Ashore* (`+Am`, EN) | *Aloha ʻOe* (`+G7`, HAW+EN · ★ Tier 1/2) | *Amazing Grace* (`+C`, 3/4 EN · ★ Tier 1/3) | **Chords** · 4th chord |
| **L2.4** | *Auld Lang Syne* (4-Part Capstone, Inst) | *Oh! Susanna* (4-Part Capstone, EN) | *When the Saints Go Marching In* (4-Part Capstone, EN) | **Combined** · 4 parts |
| **L3.1** | *Scarborough Fair* (`+G7`, 3/4 EN) | *La Bamba* (`+G`, ES+EN · Island Strum) | *Tom Dooley* (`+A`, EN · Campfire Strum) | **Chords** · L3 opener |
| **L3.2** | *Brahms' Lullaby* (Solo, Inst `C4–C5`) | *Amazing Grace* (`+D`, 3/4 EN · ★ Tier 1/3) | *Scarborough Fair* (Solo, Inst Em frets `0–4`) | **Solo / Chords** |
| **L3.3** | *Wayfaring Stranger* (`+Dm`, EN) | *Frère Jacques* (Solo, FR+EN frets `0–3`) | *Red River Valley* (`+E`, EN · muted bass) | **Chords / Solo** |
| **L3.4** | *Canon in C* (4-Part Combined Capstone, Inst) | *Sloop John B* (`+Em`, 4-Part Capstone, EN frets `0–5`) | *Frère Jacques* (`+Am`, 4-Part Capstone, FR+EN) | **Combined** · 4 parts |

- **Levels 4–9 Coming Soon Roadmap (`LEVELS_4_TO_9_ROADMAP` in `js/curriculum/chord_theory.js`)**: `18` structured roadmap stubs (`6` each for Piano, Ukulele, Guitar) with `focusTags`, clickable `plannedChords` previews, `plannedTechniques`, and `plannedSongs` (including Spiral Repertoire returns at Levels 5, 8 & 9).
- *(Legacy `js/curriculum/demo_songs.js` & `audio_backing/demos/` remain intact for backwards-compatible part lookup while the separate top Demo preview banner is retired.)*

---

## 2. Hindustani Classical Vocal Curriculum (`js/vocal/curriculum.js` — All 9 Active Levels · `3,513` Notes)

Synthesizes Pandit V. N. Bhatkhande's graded path (*Prarambhik → Praveshika → Madhyama → Visharad*) across all **10 Thaats**, all **7 `tanpura_*` Taal cycles**, and `Pa`/`Ma`/`Ni` Tanpura tunings (`Part 1: Swara & Aroha` · `Part 2: Alankar & Pakad` · `Part 3: Bandish / Geet`):

| Level | Conservatory Title | Primary Ragas & Thaats | Taals & BPM | Range (`swaraOffset`) | Signature Skills & Ornaments |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **1** | **Swara Sthapana & Bilawal Foundation** | Bilawal (*Bilawal*) | Free Alap, Keherwa (8), Teentaal (16) · `60–76` | `0..+12` (`S..Ṡ`) | Breath support, `Sa–Pa` drone lock, 7 Shuddha swaras, 3- & 4-note Alankars, Sam landing |
| **2** | **Mandra Saptak, Pentatonics & First Tivra** | Bilawal, Bhupali, Durga, **Yaman** (*Kalyan*) | Free, Teentaal (16), Dadra (6) · `66–84` | `-5..+14` (`P̣..Ṙ`) | Mandra Kharaj (`P̣ Ḍ Ṇ`), Audava leaps, 6-beat Dadra, first Vikrit **Tivra `Ma`** (`M`) |
| **3** | **Komal Swaras: Khamaj, Kafi & Bhairav** | Khamaj, Kafi, Bhairav, Bhairavi | Dadra (6), Keherwa (8), Teentaal (16) · `74–90` | `-5..+14` (`P̣..Ṙ`) | Dual Nishad (`N`/`n`), all 4 Komal swaras (`r, g, d, n`), augmented-2nd Bhairav cadences |
| **4** | **Asymmetric Taals & Vakra Ragas** | Bhimpalasi, Desh, Asavari, Kedar | **Jhaptaal (10)**, **Rupak (7)**, Teentaal · `80–88` | `-5..+15` (`P̣..ġ`) | `2+3+2+3` Jhaptaal, Khali-start `3+2+2` Rupak, Audava-Sampurna & Dual-`m/M` Vakra |
| **5** | **Ektaal, Ma-Tanpura & Dugun Agility** | Bihag, Bageshri, Malkauns, Yaman/Bhupali | **Ektaal (12)**, Teentaal · `76–96` | `-7..+16` (`ṃ..Ġ`) | 12-beat Ektaal, **Ma-tuned Tanpura**, **Kan-Swara**, early **Meend**, **Dugun (2×)** |
| **6** | **Sandhiprakash Thaats & Murki Ornament** | Hansadhwani, Puriya Dhanashree (*Poorvi*), Marwa (*Marwa*), Todi (*Todi*) | Teentaal, Ektaal, Jhaptaal, Rupak · `74–104` | `-5..+17` (`P̣..ṁ`) | **Murki** turns, **Ni-Tanpura**, all **10 Thaats** complete, twilight `r/M/d` intonation |
| **7** | **Darbari Andolan, Gamak & Taar Command** | Darbari Kanada, Yaman/Bhupali Taar, Malkauns, Miyan Malhar | Ektaal (12), Teentaal (16) · `66–96` | **`-7..+19` (`ṃ..Ṗ`)** | Deep **Andolan** on `g`/`d`, full **Taar Saptak (`Ṗ`)**, **Gamak** drive, Malhar slides |
| **8** | **Virtuoso Taans, Tihais & Drut Tarana** | Yaman, Hansadhwani, Mishra Bhairavi | Teentaal (16), Dadra (6) · `92–128` | `-5..+19` (`P̣..Ṗ`) | **Sapat, Vakra & Chhoot Taans**, mathematical **Sam Tihais**, **Drut Tarana**, **Khatka** |
| **9** | **Concert Khayal & Ragamala Capstones** | Multani, Rageshri, Yaman Full Khayal, **Ragamala Suite** | Free, Ektaal, Jhaptaal, Teentaal · `68–132` | `-7..+19` (`ṃ..Ṗ`) | Full **Alap → Sthayi → Antara → Taan → Tihai**, Pa-less Rageshri, 4-raga modulation |

---

[↑ Docs Hub](../README.md) · [Piano Pedagogy →](./piano/README.md)
