/**
 * Hindustani Classical Vocal — Swara, Saptak, 22-Shruti, 10-Thaat & Tonic Engine
 *
 * Pure zero-dependency ES module (headless macOS `jsc -m` safe — zero DOM dependencies).
 * Provides:
 *   - Exact 12-swara Hindustani system (`S, r, R, g, G, m, M, P, d, D, n, N`),
 *     Latin Sargam, Bhatkhande Devanagari, 5-limit Just Intonation ratios & 12-TET math
 *   - Complete 22-Shruti telemetry table (`SHRUTI_22`)
 *   - All 10 Bhatkhande Thaats (`THAAT_DEFINITIONS`) & 7 Hindustani Taals (`TAAL_DEFINITIONS`)
 *   - Male (`C#3` = MIDI 49, Kali 1) & Female (`G#3` = MIDI 56, Kali 4) voice presets
 *     plus full chromatic `Sa` tonic options (`MIDI 47..60`, extensible `43..62`)
 *   - Calm Studio Obsidian & Acoustic Ivory Swara Palette (`SWARA_PALETTE` / `VOCAL_SWARA_PALETTE`)
 *     harmonized with canonical conservatory colors (zero neon green, zero harsh red hexes)
 *   - Movable-Sa song transposition (`resolveVocalSongForTonic` / `transposeVocalSong`)
 */

export const VOCAL_MIN_OFFSET = -7;        // Mandra Shuddha Ma (ṃ) for Ma-Tanpura ragas
export const VOCAL_BOARD_MIN_OFFSET = -5;  // Mandra Pa (P̣) — 25-pad interactive board floor
export const VOCAL_MAX_OFFSET = 19;        // Taar Pa (Ṗ) — 25-pad interactive board ceiling
export const VOCAL_EXTENDED_MIN_OFFSET = -12; // Mandra Sa (Ṣ)
export const VOCAL_EXTENDED_MAX_OFFSET = 23;  // Taar Ni (Ṅ)
export const CONCERT_A4_HZ = 440.0;

/**
 * Canonical 5-limit Hindustani Just Intonation frequency ratios relative to Madhya Sa = 1/1.
 * Index 0..11 corresponds to: S, r, R, g, G, m, M, P, d, D, n, N.
 */
export const JUST_RATIOS = Object.freeze([
    1 / 1,     // 0: S  (Sa)   — 0.00¢
    16 / 15,   // 1: r  (re)   — 111.73¢
    9 / 8,     // 2: R  (Re)   — 203.91¢
    6 / 5,     // 3: g  (ga)   — 315.64¢
    5 / 4,     // 4: G  (Ga)   — 386.31¢
    4 / 3,     // 5: m  (ma)   — 498.05¢
    45 / 32,   // 6: M  (Ma#)  — 590.22¢
    3 / 2,     // 7: P  (Pa)   — 701.96¢
    8 / 5,     // 8: d  (dha)  — 813.69¢
    5 / 3,     // 9: D  (Dha)  — 884.36¢
    9 / 5,     // 10: n (ni)   — 1017.60¢
    15 / 8     // 11: N (Ni)   — 1088.27¢
]);

export const SWARA_JI_RATIOS = JUST_RATIOS;

/**
 * Calm Studio Obsidian & Acoustic Ivory Swara Palette.
 * Harmonized strictly with Learn Music's canonical conservatory hex family
 * (zero neon green, zero harsh reds).
 */
export const SWARA_PALETTE = Object.freeze({
    achal: Object.freeze({
        role: "achal",
        name: "Achal Pillar (Sa / Pa)",
        primary: "#48A870",
        light: "#74C695",
        dark: "#2F8554",
        text: "#FFFFFF"
    }),
    shuddha_poorvang: Object.freeze({
        role: "shuddha_poorvang",
        name: "Poorvang Shuddha (Re / Ga / ma)",
        primary: "#4090F8",
        light: "#98D8F8",
        dark: "#256EE0",
        text: "#FFFFFF"
    }),
    shuddha_uttarang: Object.freeze({
        role: "shuddha_uttarang",
        name: "Uttarang Shuddha (Dha / Ni)",
        primary: "#F0C830",
        light: "#F8E080",
        dark: "#C89D14",
        text: "#0E131B"
    }),
    komal: Object.freeze({
        role: "komal",
        name: "Komal Swara (re / ga / dha / ni)",
        primary: "#6848F8",
        light: "#B0A0F8",
        dark: "#4C2FD9",
        text: "#FFFFFF"
    }),
    tivra: Object.freeze({
        role: "tivra",
        name: "Tivra Madhyam (Ma)",
        primary: "#E86078",
        light: "#F0A8B8",
        dark: "#C93B56",
        text: "#FFFFFF"
    }),
    vadi: Object.freeze({
        role: "vadi",
        name: "Vadi / Sam Champagne Accent",
        primary: "#E9D5A1",
        light: "#F5E7C1",
        dark: "#C4AA6A",
        text: "#0E131B"
    }),
    // Semantic lookup aliases for renderer convenience
    anchor: Object.freeze({
        role: "achal",
        name: "Anchor (Sa / Pa)",
        primary: "#48A870",
        light: "#74C695",
        dark: "#2F8554",
        text: "#FFFFFF"
    }),
    shuddha: Object.freeze({
        role: "shuddha_poorvang",
        name: "Shuddha Swara",
        primary: "#4090F8",
        light: "#98D8F8",
        dark: "#256EE0",
        text: "#FFFFFF"
    }),
    vikrit: Object.freeze({
        role: "komal",
        name: "Vikrit Swara",
        primary: "#6848F8",
        light: "#B0A0F8",
        dark: "#4C2FD9",
        text: "#FFFFFF"
    }),
    trace: Object.freeze({
        inTune: "#6EE7B7",
        near: "#E9D5A1",
        gliding: "#94A3B8"
    })
});

export const VOCAL_SWARA_PALETTE = SWARA_PALETTE;

function ratioToCents(ratio) {
    return Math.round(1200 * Math.log2(ratio) * 100) / 100;
}

/**
 * Exact 12-Swara Hindustani table (`0..11` semitones above Madhya `Sa`).
 */
export const SWARA_DEFS = Object.freeze([
    {
        index: 0, code: "S", swaraCode: "S", swaraName: "S", sargam: "Sa",
        devanagari: "सा", swaraDevanagari: "सा", fullName: "Shadja",
        role: "achal", swaraRole: "achal", isAchal: true, isKomal: false, isTivra: false,
        bhatkhandeMark: "plain",
        jiRatio: JUST_RATIOS[0], justRatio: JUST_RATIOS[0],
        jiCents: ratioToCents(JUST_RATIOS[0]), tetCents: 0, deltaJiCents: 0,
        color: SWARA_PALETTE.achal.primary, swaraColor: SWARA_PALETTE.achal.primary
    },
    {
        index: 1, code: "r", swaraCode: "r", swaraName: "r", sargam: "re",
        devanagari: "रे॒", swaraDevanagari: "रे॒", fullName: "Komal Rishabh",
        role: "komal", swaraRole: "komal", isAchal: false, isKomal: true, isTivra: false,
        bhatkhandeMark: "underline",
        jiRatio: JUST_RATIOS[1], justRatio: JUST_RATIOS[1],
        jiCents: ratioToCents(JUST_RATIOS[1]), tetCents: 100, deltaJiCents: 11.73,
        color: SWARA_PALETTE.komal.primary, swaraColor: SWARA_PALETTE.komal.primary
    },
    {
        index: 2, code: "R", swaraCode: "R", swaraName: "R", sargam: "Re",
        devanagari: "रे", swaraDevanagari: "रे", fullName: "Shuddha Rishabh",
        role: "shuddha_poorvang", swaraRole: "shuddha_poorvang", isAchal: false, isKomal: false, isTivra: false,
        bhatkhandeMark: "plain",
        jiRatio: JUST_RATIOS[2], justRatio: JUST_RATIOS[2],
        jiCents: ratioToCents(JUST_RATIOS[2]), tetCents: 200, deltaJiCents: 3.91,
        color: SWARA_PALETTE.shuddha_poorvang.primary, swaraColor: SWARA_PALETTE.shuddha_poorvang.primary
    },
    {
        index: 3, code: "g", swaraCode: "g", swaraName: "g", sargam: "ga",
        devanagari: "ग॒", swaraDevanagari: "ग॒", fullName: "Komal Gandhar",
        role: "komal", swaraRole: "komal", isAchal: false, isKomal: true, isTivra: false,
        bhatkhandeMark: "underline",
        jiRatio: JUST_RATIOS[3], justRatio: JUST_RATIOS[3],
        jiCents: ratioToCents(JUST_RATIOS[3]), tetCents: 300, deltaJiCents: 15.64,
        color: SWARA_PALETTE.komal.primary, swaraColor: SWARA_PALETTE.komal.primary
    },
    {
        index: 4, code: "G", swaraCode: "G", swaraName: "G", sargam: "Ga",
        devanagari: "ग", swaraDevanagari: "ग", fullName: "Shuddha Gandhar",
        role: "shuddha_poorvang", swaraRole: "shuddha_poorvang", isAchal: false, isKomal: false, isTivra: false,
        bhatkhandeMark: "plain",
        jiRatio: JUST_RATIOS[4], justRatio: JUST_RATIOS[4],
        jiCents: ratioToCents(JUST_RATIOS[4]), tetCents: 400, deltaJiCents: -13.69,
        color: SWARA_PALETTE.shuddha_poorvang.primary, swaraColor: SWARA_PALETTE.shuddha_poorvang.primary
    },
    {
        index: 5, code: "m", swaraCode: "m", swaraName: "m", sargam: "ma",
        devanagari: "म", swaraDevanagari: "म", fullName: "Shuddha Madhyam",
        role: "shuddha_poorvang", swaraRole: "shuddha_poorvang", isAchal: false, isKomal: false, isTivra: false,
        bhatkhandeMark: "plain",
        jiRatio: JUST_RATIOS[5], justRatio: JUST_RATIOS[5],
        jiCents: ratioToCents(JUST_RATIOS[5]), tetCents: 500, deltaJiCents: -1.96,
        color: SWARA_PALETTE.shuddha_poorvang.primary, swaraColor: SWARA_PALETTE.shuddha_poorvang.primary
    },
    {
        index: 6, code: "M", swaraCode: "M", swaraName: "M", sargam: "Ma",
        devanagari: "म॑", swaraDevanagari: "म॑", fullName: "Tivra Madhyam",
        role: "tivra", swaraRole: "tivra", isAchal: false, isKomal: false, isTivra: true,
        bhatkhandeMark: "vertical_bar",
        jiRatio: JUST_RATIOS[6], justRatio: JUST_RATIOS[6],
        jiCents: ratioToCents(JUST_RATIOS[6]), tetCents: 600, deltaJiCents: -9.78,
        color: SWARA_PALETTE.tivra.primary, swaraColor: SWARA_PALETTE.tivra.primary
    },
    {
        index: 7, code: "P", swaraCode: "P", swaraName: "P", sargam: "Pa",
        devanagari: "प", swaraDevanagari: "प", fullName: "Pancham",
        role: "achal", swaraRole: "achal", isAchal: true, isKomal: false, isTivra: false,
        bhatkhandeMark: "plain",
        jiRatio: JUST_RATIOS[7], justRatio: JUST_RATIOS[7],
        jiCents: ratioToCents(JUST_RATIOS[7]), tetCents: 700, deltaJiCents: 1.96,
        color: SWARA_PALETTE.achal.primary, swaraColor: SWARA_PALETTE.achal.primary
    },
    {
        index: 8, code: "d", swaraCode: "d", swaraName: "d", sargam: "dha",
        devanagari: "ध॒", swaraDevanagari: "ध॒", fullName: "Komal Dhaivat",
        role: "komal", swaraRole: "komal", isAchal: false, isKomal: true, isTivra: false,
        bhatkhandeMark: "underline",
        jiRatio: JUST_RATIOS[8], justRatio: JUST_RATIOS[8],
        jiCents: ratioToCents(JUST_RATIOS[8]), tetCents: 800, deltaJiCents: 13.69,
        color: SWARA_PALETTE.komal.primary, swaraColor: SWARA_PALETTE.komal.primary
    },
    {
        index: 9, code: "D", swaraCode: "D", swaraName: "D", sargam: "Dha",
        devanagari: "ध", swaraDevanagari: "ध", fullName: "Shuddha Dhaivat",
        role: "shuddha_uttarang", swaraRole: "shuddha_uttarang", isAchal: false, isKomal: false, isTivra: false,
        bhatkhandeMark: "plain",
        jiRatio: JUST_RATIOS[9], justRatio: JUST_RATIOS[9],
        jiCents: ratioToCents(JUST_RATIOS[9]), tetCents: 900, deltaJiCents: -15.64,
        color: SWARA_PALETTE.shuddha_uttarang.primary, swaraColor: SWARA_PALETTE.shuddha_uttarang.primary
    },
    {
        index: 10, code: "n", swaraCode: "n", swaraName: "n", sargam: "ni",
        devanagari: "नि॒", swaraDevanagari: "नि॒", fullName: "Komal Nishad",
        role: "komal", swaraRole: "komal", isAchal: false, isKomal: true, isTivra: false,
        bhatkhandeMark: "underline",
        jiRatio: JUST_RATIOS[10], justRatio: JUST_RATIOS[10],
        jiCents: ratioToCents(JUST_RATIOS[10]), tetCents: 1000, deltaJiCents: 17.60,
        color: SWARA_PALETTE.komal.primary, swaraColor: SWARA_PALETTE.komal.primary
    },
    {
        index: 11, code: "N", swaraCode: "N", swaraName: "N", sargam: "Ni",
        devanagari: "नि", swaraDevanagari: "नि", fullName: "Shuddha Nishad",
        role: "shuddha_uttarang", swaraRole: "shuddha_uttarang", isAchal: false, isKomal: false, isTivra: false,
        bhatkhandeMark: "plain",
        jiRatio: JUST_RATIOS[11], justRatio: JUST_RATIOS[11],
        jiCents: ratioToCents(JUST_RATIOS[11]), tetCents: 1100, deltaJiCents: -11.73,
        color: SWARA_PALETTE.shuddha_uttarang.primary, swaraColor: SWARA_PALETTE.shuddha_uttarang.primary
    }
]);

const CODE_TO_SWARA_INDEX = Object.freeze({
    S: 0, Sa: 0,
    r: 1, re: 1,
    R: 2, Re: 2,
    g: 3, ga: 3,
    G: 4, Ga: 4,
    m: 5, ma: 5,
    M: 6, Ma: 6, "M#": 6, "m#": 6,
    P: 7, Pa: 7,
    d: 8, dha: 8,
    D: 9, Dha: 9,
    n: 10, ni: 10,
    N: 11, Ni: 11
});

/**
 * Complete 22-Shruti microtonal reference table (aligned 1:1 with `docs/VOCAL_ACOUSTIC_RESEARCH.md`).
 */
export const SHRUTI_22 = Object.freeze([
    { index: 1,  name: "Chandovatī", variant: "Sa",    swaraIndex: 0,  ratio: 1 / 1,     cents: 0.00 },
    { index: 2,  name: "Kumudvatī",  variant: "re1",   swaraIndex: 1,  ratio: 256 / 243, cents: 90.22 },
    { index: 3,  name: "Mandā",      variant: "re2",   swaraIndex: 1,  ratio: 16 / 15,   cents: 111.73 },
    { index: 4,  name: "Tīvrā",      variant: "Re1",   swaraIndex: 2,  ratio: 10 / 9,    cents: 182.40 },
    { index: 5,  name: "Dayāvatī",   variant: "Re2",   swaraIndex: 2,  ratio: 9 / 8,     cents: 203.91 },
    { index: 6,  name: "Rañjanī",    variant: "ga1",   swaraIndex: 3,  ratio: 32 / 27,   cents: 294.13 },
    { index: 7,  name: "Raktikā",    variant: "ga2",   swaraIndex: 3,  ratio: 6 / 5,     cents: 315.64 },
    { index: 8,  name: "Raudrī",     variant: "Ga1",   swaraIndex: 4,  ratio: 5 / 4,     cents: 386.31 },
    { index: 9,  name: "Krodhā",     variant: "Ga2",   swaraIndex: 4,  ratio: 81 / 64,   cents: 407.82 },
    { index: 10, name: "Vajrikā",    variant: "ma1",   swaraIndex: 5,  ratio: 4 / 3,     cents: 498.05 },
    { index: 11, name: "Prasāriṇī",  variant: "ma2",   swaraIndex: 5,  ratio: 27 / 20,   cents: 519.55 },
    { index: 12, name: "Prīti",      variant: "Ma1",   swaraIndex: 6,  ratio: 45 / 32,   cents: 590.22 },
    { index: 13, name: "Mārjanī",    variant: "Ma2",   swaraIndex: 6,  ratio: 64 / 45,   cents: 609.78 },
    { index: 14, name: "Kshitī",     variant: "Pa",    swaraIndex: 7,  ratio: 3 / 2,     cents: 701.96 },
    { index: 15, name: "Raktā",      variant: "dha1",  swaraIndex: 8,  ratio: 128 / 81,  cents: 792.18 },
    { index: 16, name: "Sandīpanī",  variant: "dha2",  swaraIndex: 8,  ratio: 8 / 5,     cents: 813.69 },
    { index: 17, name: "Alāpinī",    variant: "Dha1",  swaraIndex: 9,  ratio: 5 / 3,     cents: 884.36 },
    { index: 18, name: "Madantī",    variant: "Dha2",  swaraIndex: 9,  ratio: 27 / 16,   cents: 905.87 },
    { index: 19, name: "Rohiṇī",     variant: "ni1",   swaraIndex: 10, ratio: 16 / 9,    cents: 996.09 },
    { index: 20, name: "Ramyā",      variant: "ni2",   swaraIndex: 10, ratio: 9 / 5,     cents: 1017.60 },
    { index: 21, name: "Ugrā",       variant: "Ni1",   swaraIndex: 11, ratio: 15 / 8,    cents: 1088.27 },
    { index: 22, name: "Kshobhiṇī",  variant: "Ni2",   swaraIndex: 11, ratio: 243 / 128, cents: 1109.78 }
]);

/**
 * All 10 Pandit V. N. Bhatkhande Parent Thaats.
 */
export const THAAT_DEFINITIONS = Object.freeze({
    Bilawal:  Object.freeze({ name: "Bilawal",  swaras: [0, 2, 4, 5, 7, 9, 11], formula: "S R G m P D N", modeParallel: "Ionian (Major)" }),
    Kalyan:   Object.freeze({ name: "Kalyan",   swaras: [0, 2, 4, 6, 7, 9, 11], formula: "S R G M P D N", modeParallel: "Lydian" }),
    Khamaj:   Object.freeze({ name: "Khamaj",   swaras: [0, 2, 4, 5, 7, 9, 10], formula: "S R G m P D n", modeParallel: "Mixolydian" }),
    Kafi:     Object.freeze({ name: "Kafi",     swaras: [0, 2, 3, 5, 7, 9, 10], formula: "S R g m P D n", modeParallel: "Dorian" }),
    Asavari:  Object.freeze({ name: "Asavari",  swaras: [0, 2, 3, 5, 7, 8, 10], formula: "S R g m P d n", modeParallel: "Aeolian (Minor)" }),
    Bhairavi: Object.freeze({ name: "Bhairavi", swaras: [0, 1, 3, 5, 7, 8, 10], formula: "S r g m P d n", modeParallel: "Phrygian" }),
    Bhairav:  Object.freeze({ name: "Bhairav",  swaras: [0, 1, 4, 5, 7, 8, 11], formula: "S r G m P d N", modeParallel: "Double Harmonic" }),
    Poorvi:   Object.freeze({ name: "Poorvi",   swaras: [0, 1, 4, 6, 7, 8, 11], formula: "S r G M P d N", modeParallel: "Lydian b2 b6" }),
    Marwa:    Object.freeze({ name: "Marwa",    swaras: [0, 1, 4, 6, 7, 9, 11], formula: "S r G M P D N", modeParallel: "Lydian b2" }),
    Todi:     Object.freeze({ name: "Todi",     swaras: [0, 1, 3, 6, 7, 8, 11], formula: "S r g M P d N", modeParallel: "Todi" })
});

/**
 * Canonical 7 Hindustani Vocal Backing Styles & Taal Structures.
 */
export const TAAL_DEFINITIONS = Object.freeze({
    tanpura_free: Object.freeze({
        backingStyle: "tanpura_free",
        taal: "Alap (Free)",
        taalBeats: 4,
        matras: 4,
        beatsPerMeasure: 4,
        timeSignature: [4, 4],
        barsPerAvartan: 1,
        vibhags: [4],
        samBeat: 1,
        samMatra: 1,
        khaliBeats: [],
        khaliMatra: null,
        taaliBeats: [],
        bols: ["—", "—", "—", "—"]
    }),
    tanpura_teentaal: Object.freeze({
        backingStyle: "tanpura_teentaal",
        taal: "Teentaal",
        taalBeats: 16,
        matras: 16,
        beatsPerMeasure: 4,
        timeSignature: [4, 4],
        barsPerAvartan: 4,
        vibhags: [4, 4, 4, 4],
        samBeat: 1,
        samMatra: 1,
        khaliBeats: [9],
        khaliMatra: 9,
        taaliBeats: [1, 5, 13],
        bols: [
            "Dha", "Dhin", "Dhin", "Dha",
            "Dha", "Dhin", "Dhin", "Dha",
            "Na",  "Tin",  "Tin",  "Ta",
            "Ta",  "Dhin", "Dhin", "Dha"
        ]
    }),
    tanpura_keherwa: Object.freeze({
        backingStyle: "tanpura_keherwa",
        taal: "Keherwa",
        taalBeats: 8,
        matras: 8,
        beatsPerMeasure: 4,
        timeSignature: [4, 4],
        barsPerAvartan: 2,
        vibhags: [4, 4],
        samBeat: 1,
        samMatra: 1,
        khaliBeats: [5],
        khaliMatra: 5,
        taaliBeats: [1],
        bols: ["Dha", "Ge", "Na", "Ti", "Na", "Ka", "Dhin", "Na"]
    }),
    tanpura_dadra: Object.freeze({
        backingStyle: "tanpura_dadra",
        taal: "Dadra",
        taalBeats: 6,
        matras: 6,
        beatsPerMeasure: 3,
        timeSignature: [3, 4],
        barsPerAvartan: 2,
        vibhags: [3, 3],
        samBeat: 1,
        samMatra: 1,
        khaliBeats: [4],
        khaliMatra: 4,
        taaliBeats: [1],
        bols: ["Dha", "Dhin", "Na", "Na", "Tin", "Na"]
    }),
    tanpura_rupak: Object.freeze({
        backingStyle: "tanpura_rupak",
        taal: "Rupak",
        taalBeats: 7,
        matras: 7,
        beatsPerMeasure: 7,
        timeSignature: [7, 4],
        barsPerAvartan: 1,
        vibhags: [3, 2, 2],
        samBeat: 1,
        samMatra: 1,
        khaliBeats: [1],
        khaliMatra: 1,
        taaliBeats: [4, 6],
        bols: ["Tin", "Tin", "Na", "Dhin", "Na", "Dhin", "Na"]
    }),
    tanpura_jhaptaal: Object.freeze({
        backingStyle: "tanpura_jhaptaal",
        taal: "Jhaptaal",
        taalBeats: 10,
        matras: 10,
        beatsPerMeasure: 5,
        timeSignature: [5, 4],
        barsPerAvartan: 2,
        vibhags: [2, 3, 2, 3],
        samBeat: 1,
        samMatra: 1,
        khaliBeats: [6],
        khaliMatra: 6,
        taaliBeats: [1, 3, 8],
        bols: ["Dhi", "Na", "Dhi", "Dhi", "Na", "Ti", "Na", "Dhi", "Dhi", "Na"]
    }),
    tanpura_ektaal: Object.freeze({
        backingStyle: "tanpura_ektaal",
        taal: "Ektaal",
        taalBeats: 12,
        matras: 12,
        beatsPerMeasure: 6,
        timeSignature: [6, 4],
        barsPerAvartan: 2,
        vibhags: [2, 2, 2, 2, 2, 2],
        samBeat: 1,
        samMatra: 1,
        khaliBeats: [3, 7],
        khaliMatra: 3,
        taaliBeats: [1, 5, 9, 11],
        bols: ["Dhin", "Dhin", "DhaGe", "TiRaKiTa", "Tu", "Na", "Kat", "Ta", "DhaGe", "TiRaKiTa", "Dhi", "Na"]
    })
});

export const VOCAL_BACKING_STYLES = new Set(Object.keys(TAAL_DEFINITIONS));

const NOTE_NAMES_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const KEY_SIG_BY_PC = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const HARMONIUM_SCALE_BY_PC = [
    "Safed 1", "Kali 1", "Safed 2", "Kali 2",
    "Safed 3", "Safed 4", "Kali 3", "Safed 5",
    "Kali 4", "Safed 6", "Kali 5", "Safed 7"
];

export function midiToFreq12Tet(midi) {
    return CONCERT_A4_HZ * Math.pow(2, (Number(midi) - 69) / 12);
}

export function freqToMidiFloat(freqHz) {
    const f = Number(freqHz);
    if (!Number.isFinite(f) || f <= 0) return null;
    return 69 + 12 * Math.log2(f / CONCERT_A4_HZ);
}

export function midiToNoteName(midi) {
    const m = Math.round(Number(midi));
    if (!Number.isFinite(m)) return "C#3";
    const pc = ((m % 12) + 12) % 12;
    const oct = Math.floor(m / 12) - 1;
    return `${NOTE_NAMES_SHARP[pc]}${oct}`;
}

export function midiToKeySignature(midi) {
    const m = Math.round(Number(midi));
    if (!Number.isFinite(m)) return "C#";
    return KEY_SIG_BY_PC[((m % 12) + 12) % 12];
}

/**
 * Male, Female & Auto voice presets with authentic Hindustani default `Sa` scales.
 */
export const VOICE_PRESETS = Object.freeze({
    male: Object.freeze({
        id: "male",
        voiceType: "male",
        label: "Male",
        shortLabel: "M",
        defaultSaMidi: 49,           // C#3 (Kali 1)
        saMidi: 49,
        saNoteName: "C#3",
        harmoniumScale: "Kali 1",
        saFreqHz: Math.round(midiToFreq12Tet(49) * 10000) / 10000,
        minOffset: VOCAL_BOARD_MIN_OFFSET,
        maxOffset: VOCAL_MAX_OFFSET,
        comfortLowMidi: 43,          // G2
        comfortHighMidi: 67,         // G4
        minHz: 72,
        maxHz: 580,
        hpfHz: 65,
        quickSaMidis: [48, 49, 50, 51, 52]
    }),
    female: Object.freeze({
        id: "female",
        voiceType: "female",
        label: "Female",
        shortLabel: "F",
        defaultSaMidi: 56,           // G#3 (Kali 4)
        saMidi: 56,
        saNoteName: "G#3",
        harmoniumScale: "Kali 4",
        saFreqHz: Math.round(midiToFreq12Tet(56) * 10000) / 10000,
        minOffset: VOCAL_BOARD_MIN_OFFSET,
        maxOffset: VOCAL_MAX_OFFSET,
        comfortLowMidi: 50,          // D3
        comfortHighMidi: 79,         // G5
        minHz: 128,
        maxHz: 1080,
        hpfHz: 118,
        quickSaMidis: [53, 54, 55, 56, 57, 58, 60]
    }),
    auto: Object.freeze({
        id: "auto",
        voiceType: "auto",
        label: "Auto",
        shortLabel: "A",
        defaultSaMidi: 49,
        saMidi: 49,
        saNoteName: "C#3",
        harmoniumScale: "Kali 1",
        saFreqHz: Math.round(midiToFreq12Tet(49) * 10000) / 10000,
        minOffset: VOCAL_BOARD_MIN_OFFSET,
        maxOffset: VOCAL_MAX_OFFSET,
        comfortLowMidi: 40,          // E2
        comfortHighMidi: 84,         // C6
        minHz: 72,
        maxHz: 1080,
        hpfHz: 65,
        quickSaMidis: [48, 49, 50, 53, 55, 56, 57, 58, 60]
    })
});

export const VOCAL_VOICE_PRESETS = VOICE_PRESETS;

/**
 * Full selectable Tonic `Sa` options covering Male & Female scales (`B2 [47]` .. `C4 [60]`).
 */
export const TONIC_SA_OPTIONS = Object.freeze(
    Array.from({ length: 14 }, (_, idx) => {
        const midi = 47 + idx; // 47 (B2) .. 60 (C4)
        const pc = ((midi % 12) + 12) % 12;
        const noteName = midiToNoteName(midi);
        const harmoniumName = HARMONIUM_SCALE_BY_PC[pc];
        const recommendedVoice = midi <= 52 ? "male" : "female";
        const defaultTag = midi === 49 ? " · Male Default" : (midi === 56 ? " · Female Default" : "");
        return Object.freeze({
            midi,
            noteName,
            keySignature: KEY_SIG_BY_PC[pc],
            harmoniumName,
            recommendedVoice,
            freqHz: Math.round(midiToFreq12Tet(midi) * 100) / 100,
            label: `Sa: ${noteName} (${harmoniumName})${defaultTag}`,
            shortLabel: `${noteName} · ${harmoniumName}`
        });
    })
);

function normalizeTuningSystem(tuning) {
    const raw = String(tuning || "just").toLowerCase();
    return (raw === "12tet" || raw === "12-tet" || raw === "equal" || raw === "et") ? "12tet" : "just";
}

/**
 * Returns the calm conservatory palette entry for any swara offset or swaraIndex (0..11).
 */
export function getSwaraStyle(swaraOffsetOrIndex) {
    const idx = ((Math.round(Number(swaraOffsetOrIndex) || 0) % 12) + 12) % 12;
    const def = SWARA_DEFS[idx];
    return SWARA_PALETTE[def.role] || SWARA_PALETTE.achal;
}

export function getSwaraColor(swaraOffsetOrIndex) {
    return getSwaraStyle(swaraOffsetOrIndex).primary;
}

/**
 * Formats a swara offset (`-12..+23`) into ASCII, Bhatkhande Unicode, Latin Sargam, or Devanagari.
 */
export function formatSwaraDisplay(swaraOffset, options = {}) {
    const off = Math.round(Number(swaraOffset) || 0);
    const saptakNum = Math.floor(off / 12);
    const idx = ((off % 12) + 12) % 12;
    const def = SWARA_DEFS[idx];
    const format = options.format || "ascii";

    if (format === "devanagari") {
        if (saptakNum < 0) return `${def.devanagari}़`;
        if (saptakNum > 0) return `${def.devanagari}̇`;
        return def.devanagari;
    }
    if (format === "sargam") {
        if (saptakNum < 0) return `.${def.sargam}`;
        if (saptakNum > 0) return `${def.sargam}'`;
        return def.sargam;
    }
    if (format === "bhatkhande") {
        if (saptakNum < 0) return `${def.code}\u0323`;
        if (saptakNum > 0) return `${def.code}\u0307`;
        return def.code;
    }
    // Default compact ASCII (`.P`, `S`, `M`, `S'`)
    if (saptakNum < 0) return `.${def.code}`;
    if (saptakNum > 0) return `${def.code}'`;
    return def.code;
}

/**
 * Returns full metadata for an integer `swaraOffset` relative to Madhya `Sa = 0`.
 */
export function swaraOffsetToInfo(swaraOffset) {
    const off = Math.round(Number(swaraOffset) || 0);
    const saptakNumber = Math.floor(off / 12);
    const saptak = saptakNumber < 0 ? "mandra" : (saptakNumber > 0 ? "taar" : "madhya");
    const swaraIndex = ((off % 12) + 12) % 12;
    const def = SWARA_DEFS[swaraIndex];
    const colorStyle = SWARA_PALETTE[def.role] || SWARA_PALETTE.achal;

    return {
        swaraOffset: off,
        swaraIndex,
        saptak,
        saptakNumber,
        swaraCode: def.code,
        swaraName: def.code,
        sargam: formatSwaraDisplay(off, { format: "sargam" }),
        baseSargam: def.sargam,
        devanagari: def.devanagari,
        swaraDevanagari: def.devanagari,
        displayLabel: formatSwaraDisplay(off, { format: "ascii" }),
        bhatkhandeDisplay: formatSwaraDisplay(off, { format: "bhatkhande" }),
        fullName: def.fullName,
        swaraRole: def.role,
        swaraColor: colorStyle.primary,
        colorStyle,
        isAchal: def.isAchal,
        isKomal: def.isKomal,
        isTivra: def.isTivra,
        jiRatio: def.jiRatio
    };
}

/**
 * Parses a Bhatkhande ASCII or Unicode swara token (`"S"`, `"r"`, `"M"`, `".P"`, `"P̣"`, `"S'"`, `"Ṡ"`, `".n"`, `"g'"`)
 * into its exact integer `swaraOffset` relative to Madhya `Sa = 0`.
 */
export function parseSwaraToken(token) {
    if (typeof token === "number" && Number.isFinite(token)) {
        return Math.round(token);
    }
    if (typeof token !== "string") return 0;
    const raw = token.trim();
    if (!raw) return 0;

    let octaveDelta = 0;
    let body = raw;

    // Mandra prefixes/suffixes (`.` prefix or Unicode dot-below `\u0323`)
    if (body.startsWith(".")) {
        octaveDelta -= 1;
        body = body.slice(1);
    }
    if (body.includes("\u0323")) {
        octaveDelta -= 1;
        body = body.replace(/\u0323/g, "");
    }
    // Taar suffixes (`'` / `’` / Unicode dot-above `\u0307`)
    while (body.endsWith("'") || body.endsWith("’")) {
        octaveDelta += 1;
        body = body.slice(0, -1);
    }
    if (body.includes("\u0307")) {
        octaveDelta += 1;
        body = body.replace(/\u0307/g, "");
    }
    // Strip optional ornament tilde (~)
    body = body.replace(/~/g, "").trim();

    const idx = CODE_TO_SWARA_INDEX[body];
    if (idx === undefined) {
        return 0;
    }
    return octaveDelta * 12 + idx;
}

/**
 * Computes exact target frequency in Hz for a given `swaraOffset` above `saMidi`.
 * Supports `"just"` (5-limit Just Intonation, default) and `"12tet"`.
 */
export function swaraToFreq(swaraOffset, saMidi = 49, tuning = "just") {
    const off = Math.round(Number(swaraOffset) || 0);
    const tonicMidi = Number.isFinite(Number(saMidi)) ? Number(saMidi) : 49;
    const mode = normalizeTuningSystem(tuning);
    if (mode === "12tet") {
        return Math.round(midiToFreq12Tet(tonicMidi + off) * 10000) / 10000;
    }
    const saHz = midiToFreq12Tet(tonicMidi);
    const saptakNum = Math.floor(off / 12);
    const idx = ((off % 12) + 12) % 12;
    const freq = saHz * Math.pow(2, saptakNum) * JUST_RATIOS[idx];
    return Math.round(freq * 10000) / 10000;
}

/**
 * Computes exact target frequency in Hz for a resolved MIDI pitch anchored to `saMidi`.
 */
export function midiToJustFreq(midi, saMidi = 49, tuning = "just") {
    const m = Math.round(Number(midi));
    const tonicMidi = Number.isFinite(Number(saMidi)) ? Math.round(Number(saMidi)) : 49;
    if (!Number.isFinite(m)) return midiToFreq12Tet(tonicMidi);
    return swaraToFreq(m - tonicMidi, tonicMidi, tuning);
}

/**
 * Maps a detected singing frequency (`freqHz`) to nearest Hindustani Swara, Saptak,
 * signed cents error relative to Just Intonation or 12-TET target, and nearest 22-Shruti.
 */
export function freqToSwaraInfo(freqHz, saMidi = 49, tuning = "just") {
    const f = Number(freqHz);
    if (!Number.isFinite(f) || f <= 0) return null;

    const tonicMidi = Number.isFinite(Number(saMidi)) ? Math.round(Number(saMidi)) : 49;
    const mode = normalizeTuningSystem(tuning);
    const saHz = midiToFreq12Tet(tonicMidi);
    const centsFromSaTotal = 1200 * Math.log2(f / saHz);
    const midiFloat = freqToMidiFloat(f);

    // Find nearest integer swaraOffset across [-24..+36]
    const approxOffset = Math.round(centsFromSaTotal / 100);
    let bestOffset = approxOffset;
    let bestCentsOff = Infinity;
    let bestTargetFreq = saHz;

    for (let cand = approxOffset - 1; cand <= approxOffset + 1; cand++) {
        const candHz = swaraToFreq(cand, tonicMidi, mode);
        const diffCents = 1200 * Math.log2(f / candHz);
        if (Math.abs(diffCents) < Math.abs(bestCentsOff)) {
            bestCentsOff = diffCents;
            bestOffset = cand;
            bestTargetFreq = candHz;
        }
    }

    const info = swaraOffsetToInfo(bestOffset);

    // Nearest 22-Shruti within octave [0, 1200)
    const centsMod = ((centsFromSaTotal % 1200) + 1200) % 1200;
    let nearestShruti = SHRUTI_22[0];
    let bestShrutiDist = Infinity;
    for (let i = 0; i < SHRUTI_22.length; i++) {
        const sh = SHRUTI_22[i];
        let d = Math.abs(centsMod - sh.cents);
        if (d > 600) d = 1200 - d;
        if (d < bestShrutiDist) {
            bestShrutiDist = d;
            nearestShruti = sh;
        }
    }
    // Check wrap to octave Sa (1200¢)
    if (1200 - centsMod < bestShrutiDist) {
        nearestShruti = SHRUTI_22[0];
    }

    const roundedCentsOff = Math.round(bestCentsOff * 10) / 10;

    return {
        ...info,
        freqHz: Math.round(f * 100) / 100,
        midiFloat: Math.round(midiFloat * 1000) / 1000,
        midi: tonicMidi + bestOffset,
        noteName: midiToNoteName(tonicMidi + bestOffset),
        targetFreqHz: bestTargetFreq,
        centsOff: roundedCentsOff,
        cents: Math.round(bestCentsOff),
        shrutiIndex: nearestShruti.index,
        shrutiName: nearestShruti.name,
        shrutiVariant: nearestShruti.variant,
        tuning: mode,
        tuningSystem: mode,
        saMidi: tonicMidi,
        saFreqHz: Math.round(saHz * 100) / 100
    };
}

/**
 * Formats a MIDI pitch into a Hindustani swara label relative to `saMidi`.
 */
export function midiToSwaraLabel(midi, saMidi = 49, options = {}) {
    const m = Math.round(Number(midi));
    const tonicMidi = Number.isFinite(Number(saMidi)) ? Math.round(Number(saMidi)) : 49;
    if (!Number.isFinite(m)) return "S";
    return formatSwaraDisplay(m - tonicMidi, options);
}

/**
 * Resolves operational acoustic and musical vocal bounds for a voice type and tonic `Sa`.
 */
export function resolveVocalRange(voiceType = "male", saMidi = null) {
    const key = String(voiceType || "male").toLowerCase();
    const preset = VOICE_PRESETS[key] || VOICE_PRESETS.male;
    const resolvedSa = Number.isFinite(Number(saMidi)) ? Math.round(Number(saMidi)) : preset.defaultSaMidi;
    const boardLowMidi = resolvedSa + VOCAL_BOARD_MIN_OFFSET;
    const boardHighMidi = resolvedSa + VOCAL_MAX_OFFSET;
    const fullLowMidi = resolvedSa + VOCAL_MIN_OFFSET;

    return {
        voiceType: preset.voiceType,
        saMidi: resolvedSa,
        saNoteName: midiToNoteName(resolvedSa),
        saFreqHz: Math.round(midiToFreq12Tet(resolvedSa) * 10000) / 10000,
        minOffset: VOCAL_BOARD_MIN_OFFSET,
        fullMinOffset: VOCAL_MIN_OFFSET,
        maxOffset: VOCAL_MAX_OFFSET,
        boardLowMidi,
        boardHighMidi,
        fullLowMidi,
        comfortLowMidi: Math.min(preset.comfortLowMidi, boardLowMidi),
        comfortHighMidi: Math.max(preset.comfortHighMidi, boardHighMidi),
        minHz: preset.minHz,
        maxHz: preset.maxHz,
        hpfHz: preset.hpfHz
    };
}

/**
 * Resolves authentic Tanpura first-string tuning (`"pa"`, `"ma"`, or `"ni"`) for a raga or explicit hint.
 */
export function getRagaDroneNote(ragaOrTuning = "Pa") {
    const raw = String(ragaOrTuning || "Pa").trim().toLowerCase();
    if (raw === "ma" || raw === "m" || raw.includes("malkauns") || raw.includes("bageshri") || raw.includes("rageshri") || raw.includes("chandrakauns")) {
        return "ma";
    }
    if (raw === "ni" || raw === "n" || raw.includes("marwa") || raw.includes("puriya") && !raw.includes("dhanashree")) {
        return "ni";
    }
    return "pa";
}

export function normalizeTanpuraTuningLabel(droneOrTuning = "Pa") {
    const d = getRagaDroneNote(droneOrTuning);
    if (d === "ma") return "Ma";
    if (d === "ni") return "Ni";
    return "Pa";
}

/**
 * Dynamically resolves / transposes any tonic-relative Vocal Song JSON to the active
 * `{ saMidi, voiceType, voiceProfile, tuning, tuningSystem, intonation }` without mutating the source.
 */
export function resolveVocalSongForTonic(song, options = {}) {
    if (!song || typeof song !== "object") return null;

    const voiceRaw = options.voiceType || options.voiceProfile || song.voiceType || "male";
    const voiceType = String(voiceRaw).toLowerCase() === "female"
        ? "female"
        : (String(voiceRaw).toLowerCase() === "auto" ? "auto" : "male");
    const preset = VOICE_PRESETS[voiceType] || VOICE_PRESETS.male;

    const saMidi = Number.isFinite(Number(options.saMidi))
        ? Math.round(Number(options.saMidi))
        : (Number.isFinite(Number(options.tonicSaMidi))
            ? Math.round(Number(options.tonicSaMidi))
            : (Number.isFinite(Number(song.saMidi))
                ? Math.round(Number(song.saMidi))
                : (Number.isFinite(Number(song.defaultSaMidi)) ? Math.round(Number(song.defaultSaMidi)) : preset.defaultSaMidi)));

    const tuning = normalizeTuningSystem(
        options.tuning ?? options.tuningSystem ?? options.intonation ?? song.tuning ?? song.tuningSystem ?? song.intonation ?? "just"
    );

    const keySignature = midiToKeySignature(saMidi);
    const vadiCode = song.vadi ? String(song.vadi).trim() : null;
    const samvadiCode = song.samvadi ? String(song.samvadi).trim() : null;
    const baseSaMidi = Number.isFinite(Number(song.saMidi))
        ? Math.round(Number(song.saMidi))
        : (Number.isFinite(Number(song.defaultSaMidi)) ? Math.round(Number(song.defaultSaMidi)) : 49);

    const clonedNotes = Array.isArray(song.notes)
        ? song.notes.map((n) => {
            const offset = Number.isFinite(Number(n.swaraOffset))
                ? Math.round(Number(n.swaraOffset))
                : (Number.isFinite(Number(n.pitch)) ? Math.round(Number(n.pitch)) - baseSaMidi : 0);
            const info = swaraOffsetToInfo(offset);
            const resolvedPitch = saMidi + offset;
            const targetFreqHz = swaraToFreq(offset, saMidi, tuning);
            const meendFrom = n.meendFromOffset ?? n.glideFromOffset ?? null;
            const meendFromFreqHz = Number.isFinite(Number(meendFrom))
                ? swaraToFreq(Number(meendFrom), saMidi, tuning)
                : null;

            return {
                ...n,
                swaraOffset: offset,
                pitch: resolvedPitch,
                targetFreqHz,
                freqHz: targetFreqHz,
                swaraIndex: info.swaraIndex,
                saptak: info.saptak,
                saptakNumber: info.saptakNumber,
                swaraCode: info.swaraCode,
                swaraName: info.swaraName,
                sargam: n.sargam || info.sargam,
                displayLabel: info.displayLabel,
                bhatkhandeDisplay: info.bhatkhandeDisplay,
                devanagari: info.devanagari,
                swaraDevanagari: info.swaraDevanagari,
                swaraRole: info.swaraRole,
                swaraColor: info.swaraColor,
                isVadi: vadiCode ? info.swaraCode === vadiCode : Boolean(n.isVadi),
                isSamvadi: samvadiCode ? info.swaraCode === samvadiCode : Boolean(n.isSamvadi),
                lyric: (typeof n.lyric === "string" && n.lyric.length > 0) ? n.lyric : info.sargam,
                glideFromOffset: meendFrom,
                meendFromOffset: meendFrom,
                meendFromFreqHz,
                lane: "vocal",
                hand: "right",
                clef: "treble",
                isChordNote: false
            };
        })
        : [];

    const barCount = Array.isArray(song.chords) && song.chords.length > 0
        ? song.chords.length
        : Math.max(1, Math.ceil((clonedNotes.reduce((mx, n) => Math.max(mx, n.time + n.duration), 0)) / ((song.beatsPerMeasure || 4) * (60 / (song.bpm || 80)))));

    const droneNote = getRagaDroneNote(song.droneNote || song.tanpuraTuning || song.raga || "Pa");
    const tanpuraTuning = normalizeTanpuraTuningLabel(droneNote);

    return {
        ...song,
        instrument: "vocal",
        tonicRelative: true,
        saMidi,
        tonicSaMidi: saMidi,
        saNoteName: midiToNoteName(saMidi),
        saFreqHz: Math.round(midiToFreq12Tet(saMidi) * 10000) / 10000,
        voiceType,
        voiceProfile: voiceType,
        tuning,
        tuningSystem: tuning,
        intonation: tuning,
        keySignature,
        droneNote,
        tanpuraTuning,
        chords: Array.from({ length: barCount }, () => keySignature),
        notes: clonedNotes
    };
}
