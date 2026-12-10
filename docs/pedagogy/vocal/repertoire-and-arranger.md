> [Docs Hub](../../README.md) / [Pedagogy](../README.md) / [Vocal Pedagogy](./README.md)

# Hindustani Vocal — 8 Authentic Bandishes, `VocalArranger` & Gamification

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

---

[↑ Section Hub](./README.md) · [← Syllabus Levels 6–9](./syllabus-l6-l9.md)
