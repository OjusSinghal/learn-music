# Attributions & Open Licenses

Music Learner's Levels 1–3 Real-Song Curricula (`audio_backing/l1_l2/` & `audio_backing/l3_l4/`), Famous Beginner Demo archive tracks (`audio_backing/demos/`), stereo multi-sampled SoundFont band (`assets/soundfonts/studio_band.sf3`), client audio worklets (`js/vendor/`), and local `$0.00` production tooling rely exclusively on **2026 Public Domain** musical compositions, strict-MIT SoundFonts, Apache-2.0 / MIT open-weight audio models, and permissively licensed open-source software (zero paid APIs or proprietary sample packs).

---

## 1. Levels 1 & 2 Real-Song Curriculum Tracks (`audio_backing/l1_l2/`)

All **19** active public-domain track arrangements spanning **24 playable lessons / 74 musical-form parts** (`Solo`, `Chords`, `Combined`) across Piano, Ukulele, and Acoustic Guitar Levels 1 & 2 (**15 Lyrical + 4 Chamber Instrumental**) are verified **Worldwide 2026 Public Domain** compositions (pre-1900 / Traditional), produced locally at `$0.00` (`34` 44.1 kHz AAC-LC `.m4a` stems, `11.43 MiB` total) with **0% target-instrument bleed**, **0 clipped samples** (`peak < 0.99`), exact **`t = 0.000s` Bar 1 Beat 1** sync, and measured active-vocal synced lyrics on all lyrical tracks.

*(Remaining Level 4+ preview stems — `minuet_in_g_pno_band.m4a`, `fur_elise_pno_band.m4a`, `aura_lee_{pno,gtr,vocal}.m4a`, `greensleeves_gtr_band.m4a`, and `amazing_grace_pno_band.m4a` — remain archived outside the active app bundle in `~/music-factory/reserved_l3_l4/` for future Level 4 release; `la_bamba_uku_gtr_band.m4a`, `frere_jacques_uku_gtr_band.m4a`, and `canon_in_c_band.m4a` were promoted into `audio_backing/l3_l4/` for Level 3.)*

### A. Fifteen Famous Lyrical Tracks (`audio_backing/l1_l2/` — 30 `.m4a` Stems · 9.92 MiB)
*Production Provenance (`$0.00` Open-License Pipeline): Score-locked organic vocal covers generated locally with **ACE-Step 1.5** (`ACE-Music/ACE-Step-1.5`, **MIT License**), lead vocals isolated via **BS-RoFormer** (`model_bs_roformer_ep_317_sdr_12.9755.ckpt` via `python-audio-separator`, **MIT License**), target instrument stems removed via Meta's **`htdemucs_6s`** (**MIT License**), subtly glued with click-locked stereo **MuseScore_General.sf3** / acoustic studio accompaniment (**MIT License**) where needed, lag-aligned to `t = 0.000s`, and encoded via macOS CoreAudio AAC-LC (`44.1 kHz`, `64 kbps` stereo bands, `48 kbps` mono vocals).*

1. ***Mary Had a Little Lamb*** — Traditional melody & poem by Sarah Josepha Hale (1830) (**Public Domain**) · Shared Level 1.1 (Piano & Guitar · `70 BPM` · `4/4` · `C Major` · `C–G7` · English)
   - `audio_backing/l1_l2/mary_little_lamb_band.m4a` (0% Piano, Ukulele, Guitar & Vocal)
   - `audio_backing/l1_l2/mary_little_lamb_vocal.m4a` (isolated lead vocal)
2. ***Rain, Rain, Go Away*** — Traditional English folk melody & rhyme (17th century) (**Public Domain**) · Ukulele Level 1.1 (`100%` Open Strings `G–C–E–A` · `70 BPM` · `4/4` · `C Major` · `C–Am–F` · English)
   - `audio_backing/l1_l2/rain_rain_go_away_uku_band.m4a` (0% Ukulele, Guitar & Vocal)
   - `audio_backing/l1_l2/rain_rain_go_away_vocal.m4a` (isolated lead vocal)
3. ***Row, Row, Row Your Boat*** — Traditional American folk round (1852/1881) (**Public Domain**) · Shared Level 1.2 (Piano 3-part & Ukulele streamlined 2-part · `72 BPM` · `4/4` · `C Major` · pure `C` tonic pedal · English)
   - `audio_backing/l1_l2/row_your_boat_band.m4a` (0% Piano, Ukulele, Guitar & Vocal)
   - `audio_backing/l1_l2/row_your_boat_vocal.m4a`
4. ***Twinkle, Twinkle, Little Star*** — Traditional French melody (*Ah! vous dirai-je, maman*, 1761; Mozart K. 265) & lyrics by Jane Taylor (1806) (**Public Domain**) · Piano Level 1.3 (`76 BPM` · `4/4` · `C Major` · `C–F–G` · English)
   - `audio_backing/l1_l2/twinkle_star_pno_band.m4a` (0% Piano & Vocal)
   - `audio_backing/l1_l2/twinkle_star_vocal.m4a`
5. ***Frère Jacques*** — Traditional 18th-century French folk round (**Public Domain**) · Piano Level 1.4 (`84 BPM` · `4/4` · `C Major` · `C–G7` · French + EN subtitles)
   - `audio_backing/l1_l2/frere_jacques_pno_band.m4a` (0% Piano & Vocal)
   - `audio_backing/l1_l2/frere_jacques_vocal.m4a`
6. ***La Bamba*** — Traditional Mexican *son jarocho* folk song (Veracruz, 17th–18th c.) (**Public Domain**) · Piano Level 2.1 (`88 BPM` · `4/4` · `C Major` · `C–F–G` · Spanish + EN subtitles)
   - `audio_backing/l1_l2/la_bamba_pno_band.m4a` (0% Piano & Vocal)
   - `audio_backing/l1_l2/la_bamba_vocal.m4a`
7. ***Michael, Row the Boat Ashore*** — Traditional African-American spiritual (first published 1867, *Slave Songs of the United States*) (**Public Domain**) · Shared Ukulele Level 2.1 & Piano Level 2.3 (`76 BPM` · `4/4` · `C Major` · `C–F–Am` · English)
   - `audio_backing/l1_l2/michael_row_boat_band.m4a` (0% Piano, Ukulele, Guitar & Vocal)
   - `audio_backing/l1_l2/michael_row_boat_vocal.m4a`
8. ***Wade in the Water (A Minor)*** — Traditional African-American spiritual (19th century, Fisk Jubilee Singers 1901) (**Public Domain**) · Ukulele Level 1.4 (`72 BPM` · `4/4` · `A Minor` · `Am–C` · English)
   - `audio_backing/l1_l2/wade_in_the_water_am_band.m4a` (0% Ukulele, Guitar & Vocal)
   - `audio_backing/l1_l2/wade_in_the_water_am_vocal.m4a`
9. ***Wade in the Water (E Minor)*** — Traditional African-American spiritual (19th century) (**Public Domain**) · Acoustic Guitar Level 1.2 (`72 BPM` · `4/4` · `E Minor` · pure `Em` roots groove · English)
   - `audio_backing/l1_l2/wade_in_the_water_em_band.m4a` (0% Guitar & Vocal)
   - `audio_backing/l1_l2/wade_in_the_water_em_vocal.m4a`
10. ***Aloha ʻOe*** — Music & lyrics by Queen Liliʻuokalani (1878) (**Public Domain**) · Ukulele Level 2.3 (`74 BPM` · `4/4` · `C Major` · `C–F–G7` · Hawaiian/English + EN subtitles)
    - `audio_backing/l1_l2/aloha_oe_uku_band.m4a` (0% Ukulele & Vocal)
    - `audio_backing/l1_l2/aloha_oe_vocal.m4a`
11. ***Oh! Susanna*** — Music & lyrics by Stephen Foster (1848) (**Public Domain**) · Ukulele Level 2.4 (`88 BPM` · `4/4` · `C Major` · `C–F–G7` · English)
    - `audio_backing/l1_l2/oh_susanna_uku_band.m4a` (0% Ukulele & Vocal)
    - `audio_backing/l1_l2/oh_susanna_vocal.m4a`
12. ***What Shall We Do with a Drunken Sailor?*** — Traditional 19th-century sea shanty (documented 1839) (**Public Domain**) · Acoustic Guitar Level 1.4 (`78 BPM` · `4/4` · `E Minor` · `Em–D` · English)
    - `audio_backing/l1_l2/drunken_sailor_gtr_band.m4a` (0% Guitar & Vocal)
    - `audio_backing/l1_l2/drunken_sailor_vocal.m4a`
13. ***Down in the Valley*** — Traditional American folk ballad (19th century) (**Public Domain**) · Acoustic Guitar Level 2.1 (`74 BPM` · `3/4` · `G Major` · `G–D` · English)
    - `audio_backing/l1_l2/down_in_the_valley_gtr_band.m4a` (0% Guitar & Vocal)
    - `audio_backing/l1_l2/down_in_the_valley_vocal.m4a`
14. ***Amazing Grace*** — Traditional melody (*New Britain*, 1835) & lyrics by John Newton (1779) (**Public Domain**) · Acoustic Guitar Level 2.3 (`68 BPM` · `3/4` · `G Major` · `G–C–D` · English)
    - `audio_backing/l1_l2/amazing_grace_uku_gtr_band.m4a` (0% Guitar, Ukulele & Vocal)
    - `audio_backing/l1_l2/amazing_grace_vocal.m4a`
15. ***When the Saints Go Marching In*** — Traditional American gospel-folk hymn (1896) (**Public Domain**) · Acoustic Guitar Level 2.4 (`88 BPM` · `4/4` · `G Major` · `G–D–C` · English)
    - `audio_backing/l1_l2/when_the_saints_gtr_band.m4a` (0% Guitar & Vocal)
    - `audio_backing/l1_l2/when_the_saints_vocal.m4a`

### B. Four Famous Instrumental Chamber Tracks (`audio_backing/l1_l2/` — 4 `.m4a` Stems · 1.51 MiB)
*Production Provenance (`$0.00` Open-License Pipeline): Rendered directly from canonical master scores using the full unpruned stereo **MuseScore_General.sf3** v0.2 (**MIT License**) chamber ensemble palette (cello, contrabass, viola, stereo strings, harp, flute/clarinet/shakuhachi, subtle brushes — strictly excluding Piano, Ukulele, and Guitar for `0%` bleed across all instruments), shaped with CC11 dynamics, warm concert-hall convolution reverb, zero-phase analog warmth EQ, and encoded to `64 kbps` stereo 44.1 kHz AAC-LC (`+0.000 ms` Bar 1 Beat 1 lock, `vocalStemUrl: null`, `lyrics: []`).*

16. ***Ode to Joy*** — Ludwig van Beethoven (Symphony No. 9 in D minor, Op. 125, 1824) (**Public Domain**) · Shared Level 2.2 Spiral Tier 1 (Piano, Ukulele, Guitar · `84 BPM` · `4/4` · `C Major` · `C–G7`)
    - `audio_backing/l1_l2/ode_to_joy_band.m4a`
17. ***Sakura Sakura*** — Traditional Japanese Edo-period folk melody (**Public Domain**) · Ukulele Level 1.3 (`74 BPM` · `4/4` · `A Minor` pentatonic · `Am–Dm–E7`)
    - `audio_backing/l1_l2/sakura_sakura_uku_band.m4a`
18. ***Brahms' Lullaby*** — Johannes Brahms (*Wiegenlied*, Op. 49 No. 4, 1868) (**Public Domain**) · Acoustic Guitar Level 1.3 (`72 BPM` · `3/4` · `G Major` · `G–D7–C`)
    - `audio_backing/l1_l2/brahms_lullaby_gtr_band.m4a`
19. ***Auld Lang Syne*** — Traditional Scottish folk melody & poem by Robert Burns (1788) (**Public Domain**) · Piano Level 2.4 (`72 BPM` · `4/4` · `C Major` · `C–G–Am–F`)
    - `audio_backing/l1_l2/auld_lang_syne_band.m4a` (0% Piano, Ukulele & Guitar)

---

## 1b. Level 3 Real-Song Curriculum Tracks (`audio_backing/l3_l4/`)

All **12** Level 3 playable lessons (**39 musical-form parts**: `1 Solo · 2 Chords · 1 Combined` per instrument across Piano, Ukulele, and Acoustic Guitar; **9 Lyrical + 3 Chamber Instrumental**) are verified **Worldwide 2026 Public Domain** compositions (all pre-1927 / Traditional), backed by **`16` 44.1 kHz AAC-LC `.m4a` stems (`4.85 MiB` total)** in `audio_backing/l3_l4/` plus zero-byte cross-instrument vocal/band stem reuse from `audio_backing/l1_l2/` (`amazing_grace`, `la_bamba`, `frere_jacques`), with **0% target-instrument bleed**, **0 clipped samples** (`peak <= 0.965`), exact **`t = 0.000s` Bar 1 Beat 1** sync, and RMS-tightened `mlx-whisper` synced lyrics on every lyrical part.

### A. Five New Level 3 Lyrical Tracks (`audio_backing/l3_l4/` — 10 `.m4a` Stems · 2.89 MiB)
*Production Provenance (`$0.00` Open-License Pipeline): Score-locked studio vocal covers rendered locally with **ACE-Step 1.5** (**MIT License**), lead vocals isolated via **BS-RoFormer** (`model_bs_roformer_ep_317_sdr_12.9755.ckpt`, **MIT License**), target instrument stems removed via Meta's **`htdemucs_6s`** (**MIT License**), subtly glued with click-locked stereo **MuseScore_General.sf3** / `studio_band.sf3` (**MIT License**) zero-bleed stems, lag-aligned to `t = 0.000s`, lyrics aligned via offline **`mlx-whisper`** (**MIT License**), and encoded via macOS CoreAudio AAC-LC (`44.1 kHz`, `64 kbps` stereo bands, `48 kbps` mono vocals).*

1. ***Scarborough Fair (A Minor)*** — Traditional English ballad (17th century) (**Public Domain**) · Piano Level 3.1 (`80 BPM` · `3/4` · `A Minor` · `Am–C–G–F–G7` · English)
   - `audio_backing/l3_l4/scarborough_fair_am_band.m4a` (0% Piano & Vocal)
   - `audio_backing/l3_l4/scarborough_fair_am_vocal.m4a` (isolated lead vocal)
2. ***Wayfaring Stranger*** — Traditional American spiritual (c. 1858, *Bever's Christian Songster*) (**Public Domain**) · Piano Level 3.3 (`82 BPM` · `4/4` · `A Minor` · `Am–Dm–F–G7–C` · English)
   - `audio_backing/l3_l4/wayfaring_stranger_band.m4a` (0% Piano & Vocal)
   - `audio_backing/l3_l4/wayfaring_stranger_vocal.m4a` (isolated lead vocal)
3. ***Sloop John B (The John B. Sails)*** — Traditional Bahamian folk song (first published 1916 / Carl Sandburg *The American Songbag* 1927; pre-1927 **Public Domain**) · Ukulele Level 3.4 Capstone (`92 BPM` · `4/4` · `G Major` · `G–Em–C–D` · English)
   - `audio_backing/l3_l4/sloop_john_b_uku_band.m4a` (0% Ukulele & Vocal)
   - `audio_backing/l3_l4/sloop_john_b_vocal.m4a` (isolated lead vocal)
4. ***Tom Dooley*** — Traditional Appalachian folk ballad (1868, North Carolina; pre-1900 **Public Domain**) · Acoustic Guitar Level 3.1 (`88 BPM` · `4/4` · `D Major` · `D–A` · English)
   - `audio_backing/l3_l4/tom_dooley_gtr_band.m4a` (0% Guitar & Vocal)
   - `audio_backing/l3_l4/tom_dooley_vocal.m4a` (isolated lead vocal)
5. ***Red River Valley*** — Traditional North American folk ballad (c. 1879–1896) (**Public Domain**) · Acoustic Guitar Level 3.3 (`84 BPM` · `4/4` · `A Major` · `A–E–D` · English)
   - `audio_backing/l3_l4/red_river_valley_gtr_band.m4a` (0% Guitar & Vocal)
   - `audio_backing/l3_l4/red_river_valley_vocal.m4a` (isolated lead vocal)

### B. Six Chamber Instrumental & Cross-Instrument Band Stems (`audio_backing/l3_l4/` — 6 `.m4a` Stems · 1.97 MiB)
*Production Provenance (`$0.00` Open-License Pipeline): Rendered directly from canonical master scores using vendored **SpessaSynth** (**Apache-2.0**) + stereo **MuseScore_General.sf3** / `studio_band.sf3` (**MIT License**) chamber/acoustic ensembles strictly excluding Piano, Ukulele, and Guitar (`0%` bleed), mastered with warm acoustic reverb & zero-clipping headroom, and encoded to `64 kbps` stereo 44.1 kHz AAC-LC (`+0.000 ms` Bar 1 Beat 1 lock).*

6. ***Brahms' Lullaby (C Major)*** — Johannes Brahms (*Wiegenlied*, Op. 49 No. 4, 1868) (**Public Domain**) · Piano Level 3.2 Solo (`78 BPM` · `3/4` · `C Major` · Instrumental Chamber)
   - `audio_backing/l3_l4/brahms_lullaby_pno_band.m4a` (0% Piano, Ukulele & Guitar)
7. ***Canon in C*** — Johann Pachelbel (c. 1680) (**Public Domain**) · Piano Level 3.4 Capstone (`72 BPM` · `4/4` · `C Major` · Instrumental Chamber)
   - `audio_backing/l3_l4/canon_in_c_band.m4a` (0% Piano, Ukulele & Guitar)
8. ***La Bamba (Ukulele/Guitar Band)*** — Traditional Mexican *son jarocho* (17th–18th c.) (**Public Domain**) · Ukulele Level 3.1 (`88 BPM` · `4/4` · `C Major` · `C–F–G` · Spanish + EN subtitles; reuses `audio_backing/l1_l2/la_bamba_vocal.m4a`)
   - `audio_backing/l3_l4/la_bamba_uku_gtr_band.m4a` (0% Ukulele, Guitar & Vocal)
9. ***Frère Jacques (Ukulele Solo Band)*** — Traditional 18th-century French round (**Public Domain**) · Ukulele Level 3.3 (`84 BPM` · `4/4` · `C Major` · French + EN subtitles; reuses `audio_backing/l1_l2/frere_jacques_vocal.m4a`)
   - `audio_backing/l3_l4/frere_jacques_uku_gtr_band.m4a` (0% Ukulele, Guitar & Vocal)
10. ***Scarborough Fair (E Minor)*** — Traditional English ballad (17th century) (**Public Domain**) · Acoustic Guitar Level 3.2 Solo (`80 BPM` · `3/4` · `E Minor` · Instrumental Chamber)
    - `audio_backing/l3_l4/scarborough_fair_em_gtr_band.m4a` (0% Guitar, Ukulele & Piano)
11. ***Frère Jacques (Guitar C–Am–G Band)*** — Traditional 18th-century French round (**Public Domain**) · Acoustic Guitar Level 3.4 Capstone (`84 BPM` · `4/4` · `C Major` · `C–Am–G` · French + EN subtitles; reuses `audio_backing/l1_l2/frere_jacques_vocal.m4a`)
    - `audio_backing/l3_l4/frere_jacques_gtr_am_band.m4a` (0% Guitar, Ukulele & Piano)
12. ***Amazing Grace (Ukulele Tier 1 of 3)*** — Traditional melody (*New Britain*, 1835) & lyrics by John Newton (1779) (**Public Domain**) · Ukulele Level 3.2 (`68 BPM` · `3/4` · `G Major` · `G–C–D` · zero-byte reuse of `audio_backing/l1_l2/amazing_grace_uku_gtr_band.m4a` & `amazing_grace_vocal.m4a`)

---

## 2. Famous Beginner Demo Archive Tracks (`audio_backing/demos/`)

Legacy Demo v2 archive assets (`audio_backing/demos/`, 6 Public Domain classics: *Amazing Grace*, *Canon in D*, *La Bamba*, *Ode to Joy*, *House of the Rising Sun*, *Spanish Romance*) remain under the exact same Public Domain + MIT `ACE-Step 1.5` / `BS-RoFormer` / `htdemucs_6s` / `MuseScore_General.sf3` provenance.

---

## 3. Stereo Studio Band SoundFont (`assets/soundfonts/studio_band.sf3`)

- **File:** `assets/soundfonts/studio_band.sf3` (`8.874 MiB`, 18 stereo-capable acoustic conservatory & band presets — including true Stereo Acoustic Grand Piano, Nylon & Steel Acoustic Guitars, Bank 8 Ukulele, Upright & Fingered Bass, Cello, Harp, Stereo Strings, Flute, Warm Pad, Standard & Brush Drum Kits; see `assets/soundfonts/manifest.json`)
- **License:** **MIT License**
- **Upstream Source:** Pruned directly (preserving native SF3 Ogg Vorbis compression & true stereo sample pairs) from `MuseScore_General.sf3` v0.2:
  - Binary: `https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf3`
  - Upstream License: `https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General_License.md`
- **Required Upstream Copyright Notices (MIT License):**
  - `MuseScore_General` SoundFont: Copyright © 2018–2019 S. Christian Collins (MIT License)
  - Original Stereo Fluid (R3) SoundFont: Copyright © 2000–2002, 2008 Frank Wen `<getfrank@gmail.com>` (MIT License)
  - `FluidR3Mono` adaptations: Copyright © 2014–2017 Michael Cowgill (MIT License)
  - Temple Blocks instrument provided by Ethan Winer, Copyright © 2002
  - Drumline Percussion provided by Michael Schorsch, Copyright © 2016
  - Fluid & MuseScore SoundFont contributors acknowledged in upstream notices: Suren M. Seron, Scott Hanan, Steve Aupperle, Chris Gillman, Alex Taubr, Chris Prola, Andrew Klenk, Winfried Hubbe, Dylan, Tim, Gort, Uros Katic, Ethan Winer, and Toby Smithe.

---

## 4. Vendored Browser & WebView Audio Engines (`js/vendor/`)

See [`js/vendor/LICENSES.md`](js/vendor/LICENSES.md) for full license texts:
- **`SpessaSynth` (`spessasynth_lib@4.4.12`, `spessasynth_core@4.4.15`):** Apache-2.0 License (Copyright © 2026 Spessasus)
- **`stb-vorbis@0.0.8`:** Apache-2.0 License
- **`fflate@0.8.3`:** MIT License (Copyright © 2023 Arjun Barrett)
- **`Signalsmith Stretch` (`signalsmith-stretch@1.3.2`):** MIT License (Copyright © Geraint Luff / Signalsmith Audio Ltd.)

---

## 5. Optional Local `$0.00` Apple M5 Factory Tooling (`tools/import_byo_song.py` & `~/music-factory/`)

The local offline song factory and BYO audio importer (`tools/import_byo_song.py`) run strictly outside the app runtime on user-owned local audio (`audio_packs/` is `.gitignore`d) using permissively licensed open-source tools:
- **ACE-Step 1.5** (`ACE-Music/ACE-Step-1.5`): MIT License
- **python-audio-separator** (`nomadkaraoke/python-audio-separator`) & **BS-RoFormer** (`model_bs_roformer_ep_317_sdr_12.9755.ckpt`) & **Meta `htdemucs_6s`**: MIT License
- **Beat This!** (`CPJKU/beat_this`): MIT License
- **Basic Pitch** (`spotify/basic-pitch`): Apache-2.0 License
- **mlx-whisper** (`ml-explore/mlx-examples` / OpenAI Whisper): MIT License
- **PyAV (`av`)**, **librosa**, **scipy**, & **soundfile**: ISC / BSD-3-Clause
