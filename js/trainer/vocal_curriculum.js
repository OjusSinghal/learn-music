/**
 * Hindustani Classical Vocal Voice & Tonic Calibration Curriculum (18 Steps / Quick 8)
 * ====================================================================================
 * Practical recording protocol aligned with `js/trainer/curriculum.js` and
 * `js/trainer/ukulele_curriculum.js` so `SoundCollectionTrainer` can reuse it directly
 * for Male & Female vocal range discovery, automatic Tonic `Sa` recommendation
 * (Kali 1–5 / Safed 1–7), vowel formant profiling, and intonation calibration.
 *
 * Dynamic Tonic Transposition:
 * - Steps 1–4 are pitch-agnostic (Room Silence, Natural Rest Pitch, Lowest Note, Highest Note).
 * - Steps 5–18 transpose automatically around `saMidi` via `getVocalTrainingSteps(saMidi, voiceType, tuningSystem)`
 *   so Male (`C#3 = 49`) and Female (`G#3 = 56`) singers always sing effortlessly in their own register.
 *
 * Headless-safe vanilla ES module (zero dependencies).
 */

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const HINDUSTANI_SCALE_NAMES = [
    "Safed 1", "Kali 1", "Safed 2", "Kali 2",
    "Safed 3", "Safed 4", "Kali 3", "Safed 5",
    "Kali 4", "Safed 6", "Kali 5", "Safed 7"
];
const JUST_12_RATIOS = [
    1 / 1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3,
    45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8
];
const SWARA_NAMES = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma#", "Pa", "dha", "Dha", "ni", "Ni"];
const SWARA_SYMBOLS = ["S", "r", "R", "g", "G", "m", "M", "P", "d", "D", "n", "N"];
const SWARA_DEV = ["सा", "रे॒", "रे", "ग॒", "ग", "म", "म॑", "प", "ध॒", "ध", "नि॒", "नि"];

function _midiToName(midi) {
    const m = Math.round(midi);
    return `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

function _midiToFreq12Tet(midi) {
    return 440.0 * Math.pow(2.0, (midi - 69.0) / 12.0);
}

function _resolveTargetFreq(saMidi, swaraOffset, tuningSystem = "just") {
    const midi = saMidi + swaraOffset;
    if (tuningSystem === "12tet") {
        return Math.round(_midiToFreq12Tet(midi) * 100) / 100;
    }
    const saptak = Math.floor(swaraOffset / 12);
    const idx = ((swaraOffset % 12) + 12) % 12;
    const saHz = _midiToFreq12Tet(saMidi);
    return Math.round(saHz * Math.pow(2.0, saptak) * JUST_12_RATIOS[idx] * 100) / 100;
}

export const VOCAL_SPEC = {
    instrument: "vocal",
    tradition: "Hindustani Classical Vocal",
    defaultMaleSaMidi: 49,    // C#3 (Kali 1, 138.59 Hz)
    defaultFemaleSaMidi: 56,  // G#3 (Kali 4, 207.65 Hz)
    minMidi: 38,              // D2 (73.4 Hz)
    maxMidi: 84,              // C6 (1046.5 Hz)
    minFreqHz: 72.0,
    maxFreqHz: 1080.0,
    totalSteps: 18,
    quickEssentialCount: 8,
    presets: {
        male: { label: "Male (Kali 1 · C#3)", saMidi: 49, saName: "C#3", scaleName: "Kali 1", freqHz: 138.59 },
        female: { label: "Female (Kali 4 · G#3)", saMidi: 56, saName: "G#3", scaleName: "Kali 4", freqHz: 207.65 }
    }
};

// Base step templates (swaraOffset: null for pitch-agnostic silence/range discovery steps)
const BASE_VOCAL_STEP_TEMPLATES = [
    // =========================================================================
    // 1. AMBIENT ROOM SILENCE (Step 1)
    // =========================================================================
    {
        id: "voc_step_01_silence",
        order: 1,
        category: "silence",
        categoryLabel: "Room Silence",
        title: "Ambient Room Silence",
        subtitle: "Vocal Baseline · Background Noise Floor Calibration",
        swaraOffset: null,
        swaraIndex: null,
        swaraLabel: "Silence",
        vowel: null,
        durationSec: 3.0,
        recordDurationSec: 3.0,
        instructions: "Sit comfortably facing your microphone and keep completely quiet for 3 seconds without speaking or humming.",
        tip: "Profiles room AC/fan hum and establishes your microphone's noise gate across 400 x 25 Hz frequency bands.",
        quickEssential: true
    },

    // =========================================================================
    // 2. VOICE RANGE & AUTOMATIC TONIC SA DISCOVERY (Steps 2–4)
    // =========================================================================
    {
        id: "voc_step_02_range_rest",
        order: 2,
        category: "voice_range",
        categoryLabel: "Voice Range & Tonic Sa",
        title: "Natural Resting Voice (Comfortable Hum)",
        subtitle: "Automatic Male/Female Classification & Tonic Anchor",
        swaraOffset: null,
        swaraIndex: null,
        swaraLabel: "Natural Sa",
        vowel: "/a/ or Om",
        durationSec: 3.0,
        recordDurationSec: 3.0,
        instructions: "Without straining, hum or sing a steady, effortless 'Aaa' or 'Om' right at your natural speaking-voice comfort pitch.",
        tip: "Measures your natural resting pitch (R) and baseline voicing clarity to recommend your ideal Hindustani Sa scale.",
        quickEssential: true
    },
    {
        id: "voc_step_03_range_low",
        order: 3,
        category: "voice_range",
        categoryLabel: "Voice Range & Tonic Sa",
        title: "Comfortable Lowest Note (Mandra Floor)",
        subtitle: "Lower Compass Anchor · Sets Highpass & Mandra Range",
        swaraOffset: null,
        swaraIndex: null,
        swaraLabel: "Mandra Low",
        vowel: "/a/ or /o/",
        durationSec: 3.0,
        recordDurationSec: 3.0,
        instructions: "Sing and hold the lowest note you can produce clearly and warmly without vocal fry or pushing your throat.",
        tip: "Sets your Mandra Saptak floor (L) so Male/Female tonic recommendation always leaves comfortable room down to Mandra Pa.",
        quickEssential: true
    },
    {
        id: "voc_step_04_range_high",
        order: 4,
        category: "voice_range",
        categoryLabel: "Voice Range & Tonic Sa",
        title: "Comfortable Highest Note (Taar Ceiling)",
        subtitle: "Upper Compass Anchor · Finalizes Recommended Sa Scale",
        swaraOffset: null,
        swaraIndex: null,
        swaraLabel: "Taar High",
        vowel: "/a/ or /i/",
        durationSec: 3.0,
        recordDurationSec: 3.0,
        instructions: "Sing and hold a clear, comfortable high note in your upper register (no straining or shouting).",
        tip: "Combines with your resting & low notes to recommend your exact Kali 1–5 / Safed 1–7 Tonic Sa automatically.",
        quickEssential: true
    },

    // =========================================================================
    // 3. SHUDDHA SWARAS ACROSS MADHYA SAPTAK & OCTAVE SA' (Steps 5–12)
    // =========================================================================
    {
        id: "voc_step_05_swara_sa",
        order: 5,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Madhya Shadja — Sa (/a/)",
        swaraOffset: 0,
        swaraIndex: 0,
        swaraLabel: "Sa",
        vowel: "/a/",
        durationSec: 2.8,
        recordDurationSec: 2.8,
        instructions: "Listen to the reference tonic and sing a steady, open 'Saaa' anchored cleanly on Madhya Sa.",
        tip: "Calibrates your core tonic intonation bias and open /a/ Aakar vowel formant balance.",
        quickEssential: true
    },
    {
        id: "voc_step_06_swara_re",
        order: 6,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Shuddha Rishabh — Re (/e/)",
        swaraOffset: 2,
        swaraIndex: 2,
        swaraLabel: "Re",
        vowel: "/e/",
        durationSec: 2.5,
        recordDurationSec: 2.5,
        instructions: "Sing a steady, clear 'Reee' (+2 semitones above Sa) and hold until the ring completes.",
        tip: "Profiles the bright /e/ Ekaar formant transition and pure 9:8 Shuddha Re intonation.",
        quickEssential: false
    },
    {
        id: "voc_step_07_swara_ga",
        order: 7,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Shuddha Gandhar — Ga (/a/)",
        swaraOffset: 4,
        swaraIndex: 4,
        swaraLabel: "Ga",
        vowel: "/a/",
        durationSec: 2.5,
        recordDurationSec: 2.5,
        instructions: "Sing a warm, sweet 'Gaaa' (major third above Sa) and hold it steady.",
        tip: "Measures your natural pure 5:4 Just Gandhar (-13.7 cents vs 12-TET) resonance.",
        quickEssential: true
    },
    {
        id: "voc_step_08_swara_ma",
        order: 8,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Shuddha Madhyam — Ma (/m/+/a/)",
        swaraOffset: 5,
        swaraIndex: 5,
        swaraLabel: "Ma",
        vowel: "/m/+/a/",
        durationSec: 2.5,
        recordDurationSec: 2.5,
        instructions: "Begin with a gentle nasal 'Mmm' flowing into open 'Maaa' (perfect fourth above Sa) and hold.",
        tip: "Verifies smooth tracking through the nasal /m/ murmur into pure 4:3 Shuddha Madhyam.",
        quickEssential: false
    },
    {
        id: "voc_step_09_swara_pa",
        order: 9,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Pancham — Pa (/p/+/a/)",
        swaraOffset: 7,
        swaraIndex: 7,
        swaraLabel: "Pa",
        vowel: "/p/+/a/",
        durationSec: 2.8,
        recordDurationSec: 2.8,
        instructions: "Articulate 'Paaa' cleanly and hold a rock-steady Pancham (perfect fifth above Sa).",
        tip: "Tests voiceless /p/ plosive burst rejection and locks your Achal 3:2 Pancham pillar.",
        quickEssential: true
    },
    {
        id: "voc_step_10_swara_dha",
        order: 10,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Shuddha Dhaivat — Dha (/dh/+/a/)",
        swaraOffset: 9,
        swaraIndex: 9,
        swaraLabel: "Dha",
        vowel: "/dh/+/a/",
        durationSec: 2.5,
        recordDurationSec: 2.5,
        instructions: "Sing 'Dhaaa' cleanly with natural Hindi dental aspiration and hold steady on Shuddha Dha.",
        tip: "Verifies aspirated /dh/ consonant gating and pure 5:3 Shuddha Dhaivat resonance.",
        quickEssential: false
    },
    {
        id: "voc_step_11_swara_ni",
        order: 11,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Shuddha Nishad — Ni (/n/+/i/)",
        swaraOffset: 11,
        swaraIndex: 11,
        swaraLabel: "Ni",
        vowel: "/n/+/i/",
        durationSec: 2.5,
        recordDurationSec: 2.5,
        instructions: "Sing a bright, focused 'Niii' (leading tone just below Taar Sa) and hold steady.",
        tip: "Calibrates the high-F2 /i/ Eekar vowel spectrum where upper harmonics sit high.",
        quickEssential: false
    },
    {
        id: "voc_step_12_swara_taar_sa",
        order: 12,
        category: "shuddha_swaras",
        categoryLabel: "Shuddha Swaras (Sa–Sa')",
        title: "Taar Shadja — Upper Sa' (Octave)",
        swaraOffset: 12,
        swaraIndex: 0,
        swaraLabel: "Sa'",
        vowel: "/a/ or /i/",
        durationSec: 2.8,
        recordDurationSec: 2.8,
        instructions: "Sing a clear, resonant Taar Sa' (one full octave above Madhya Sa) and sustain steadily.",
        tip: "Verifies upper-octave head/mixed-voice tracking with zero sub-octave drop errors.",
        quickEssential: true
    },

    // =========================================================================
    // 4. VIKRIT SWARAS & MANDRA EXTENSION (Steps 13–15)
    // =========================================================================
    {
        id: "voc_step_13_komal_ga",
        order: 13,
        category: "vikrit_mandra",
        categoryLabel: "Vikrit & Mandra Anchors",
        title: "Komal Gandhar — ga (Flat 3rd)",
        swaraOffset: 3,
        swaraIndex: 3,
        swaraLabel: "ga",
        vowel: "/a/",
        durationSec: 2.5,
        recordDurationSec: 2.5,
        instructions: "Sing a gentle, expressive Komal 'gaaa' (minor third above Sa, as in Kafi or Bhimpalasi).",
        tip: "Validates crisp semitone discrimination between Re, Komal ga, and Shuddha Ga.",
        quickEssential: false
    },
    {
        id: "voc_step_14_teevra_ma",
        order: 14,
        category: "vikrit_mandra",
        categoryLabel: "Vikrit & Mandra Anchors",
        title: "Tivra Madhyam — Ma# (Sharp 4th)",
        swaraOffset: 6,
        swaraIndex: 6,
        swaraLabel: "Ma#",
        vowel: "/a/",
        durationSec: 2.5,
        recordDurationSec: 2.5,
        instructions: "Sing luminous Tivra 'Maaa' (augmented fourth above Sa, signature swara of Raga Yaman).",
        tip: "Verifies precision between Shuddha Ma, Tivra Ma#, and Achal Pa.",
        quickEssential: false
    },
    {
        id: "voc_step_15_mandra_pa",
        order: 15,
        category: "vikrit_mandra",
        categoryLabel: "Vikrit & Mandra Anchors",
        title: "Mandra Pancham — Lower Pa (Kharaj)",
        swaraOffset: -5,
        swaraIndex: 7,
        swaraLabel: ".Pa",
        vowel: "/a/ or /o/",
        durationSec: 2.8,
        recordDurationSec: 2.8,
        instructions: "Relax your throat and sing a deep, resonant Mandra Pa (5 semitones below Madhya Sa).",
        tip: "Stress-tests low chest-voice formant dominance (where h2 > h1) so Mandra notes never jump an octave up.",
        quickEssential: false
    },

    // =========================================================================
    // 5. DYNAMICS, VIBRATO / ANDOLAN & MEEND / BREATH (Steps 16–18)
    // =========================================================================
    {
        id: "voc_step_16_dyn_soft_loud",
        order: 16,
        category: "expression",
        categoryLabel: "Dynamics & Ornaments",
        title: "Dynamics: Soft Hum to Full Voice (Sa)",
        swaraOffset: 0,
        swaraIndex: 0,
        swaraLabel: "Sa (p → f)",
        vowel: "/a/",
        durationSec: 3.5,
        recordDurationSec: 3.5,
        instructions: "Start singing Madhya Sa very softly (gentle hum), then swell smoothly into full resonant concert volume.",
        tip: "Calibrates your soft-singing RMS sensitivity floor and loud dynamic headroom.",
        quickEssential: false
    },
    {
        id: "voc_step_17_vibrato_andolan",
        order: 17,
        category: "expression",
        categoryLabel: "Dynamics & Ornaments",
        title: "Vibrato / Andolan Center Check (Pa)",
        swaraOffset: 7,
        swaraIndex: 7,
        swaraLabel: "Pa (~)",
        vowel: "/a/",
        durationSec: 3.2,
        recordDurationSec: 3.2,
        instructions: "Hold Pancham (Pa) with a gentle, natural vibrato or slow microtonal Andolan oscillation.",
        tip: "Measures your personal vibrato rate (Hz) and extent (cents) so the center-pitch tracker locks accurately.",
        quickEssential: false
    },
    {
        id: "voc_step_18_meend_breath",
        order: 18,
        category: "expression",
        categoryLabel: "Dynamics & Ornaments",
        title: "Meend Glide (Sa → Pa) & Breath Check",
        swaraOffset: 0,
        swaraEndOffset: 7,
        swaraIndex: 0,
        swaraLabel: "Sa → Pa",
        vowel: "/a/ + breath",
        durationSec: 3.5,
        recordDurationSec: 3.5,
        instructions: "Glide smoothly on 'Aaa' from Madhya Sa up to Pa in one breath, pause briefly, and exhale softly.",
        tip: "Validates continuous Meend pitch-ribbon tracking and verifies exhaled breath triggers zero false notes.",
        quickEssential: false
    }
];

/**
 * Resolves all 18 Vocal Calibration steps dynamically around the singer's active `saMidi`
 * (e.g. Male `49` C#3 Kali 1 or Female `56` G#3 Kali 4) and tuning system (`"just"` | `"12tet"`).
 */
export function getVocalTrainingSteps(saMidi = 49, voiceType = "male", tuningSystem = "just") {
    const safeSa = Number.isFinite(saMidi) ? Math.max(43, Math.min(64, Math.round(saMidi))) : 49;
    const tun = tuningSystem === "12tet" ? "12tet" : "just";
    const saName = _midiToName(safeSa);
    const scaleName = HINDUSTANI_SCALE_NAMES[((safeSa % 12) + 12) % 12];

    return BASE_VOCAL_STEP_TEMPLATES.map((tpl) => {
        const hasPitch = typeof tpl.swaraOffset === "number";
        let expectedMidis = [];
        let targetNotes = [];
        let subtitle = tpl.subtitle || "";

        if (hasPitch) {
            const midi = safeSa + tpl.swaraOffset;
            const freq = _resolveTargetFreq(safeSa, tpl.swaraOffset, tun);
            const name = _midiToName(midi);
            const idx = ((tpl.swaraOffset % 12) + 12) % 12;
            const saptakOffset = Math.floor(tpl.swaraOffset / 12);
            const saptak = saptakOffset < 0 ? "mandra" : (saptakOffset > 0 ? "taar" : "madhya");

            expectedMidis = [midi];
            targetNotes = [
                {
                    midi,
                    name,
                    freq,
                    swara: SWARA_NAMES[idx],
                    swaraSymbol: SWARA_SYMBOLS[idx],
                    swaraDevanagari: SWARA_DEV[idx],
                    swaraOffset: tpl.swaraOffset,
                    swaraIndex: idx,
                    saptak,
                    clef: "treble"
                }
            ];

            if (typeof tpl.swaraEndOffset === "number") {
                const endMidi = safeSa + tpl.swaraEndOffset;
                const endFreq = _resolveTargetFreq(safeSa, tpl.swaraEndOffset, tun);
                const endIdx = ((tpl.swaraEndOffset % 12) + 12) % 12;
                expectedMidis.push(endMidi);
                targetNotes.push({
                    midi: endMidi,
                    name: _midiToName(endMidi),
                    freq: endFreq,
                    swara: SWARA_NAMES[endIdx],
                    swaraSymbol: SWARA_SYMBOLS[endIdx],
                    swaraDevanagari: SWARA_DEV[endIdx],
                    swaraOffset: tpl.swaraEndOffset,
                    swaraIndex: endIdx,
                    saptak: "madhya",
                    clef: "treble"
                });
                subtitle = `${tpl.swaraLabel} · ${name} (${freq.toFixed(1)} Hz) → ${_midiToName(endMidi)} (${endFreq.toFixed(1)} Hz) · Sa=${saName} (${scaleName})`;
            } else {
                subtitle = `${tpl.swaraLabel} (${SWARA_DEV[idx]}) · ${name} · MIDI ${midi} · ${freq.toFixed(1)} Hz · Sa=${saName} (${scaleName}, ${tun === "just" ? "Just" : "12-TET"})`;
            }
        }

        return {
            ...tpl,
            subtitle,
            saMidi: safeSa,
            voiceType,
            tuningSystem: tun,
            expectedMidis,
            targetNotes,
            instruction: tpl.instructions,
            essential: Boolean(tpl.quickEssential),
            quickEssential: Boolean(tpl.quickEssential)
        };
    });
}

export const VOCAL_TRAINING_CURRICULUM = getVocalTrainingSteps(
    VOCAL_SPEC.defaultMaleSaMidi,
    "male",
    "just"
);

export const VOCAL_DATASET_CATEGORIES = [
    { id: "all", label: "All Vocal Steps (18)" },
    { id: "quick", label: "Quick 8 Essential" },
    { id: "silence", label: "Room Silence (1)" },
    { id: "voice_range", label: "Voice Range & Sa (3)" },
    { id: "shuddha_swaras", label: "Shuddha Swaras (8)" },
    { id: "vikrit_mandra", label: "Vikrit & Mandra (3)" },
    { id: "expression", label: "Dynamics & Ornaments (3)" }
];

// Backward-compatible aliases matching js/trainer/curriculum.js & ukulele_curriculum.js
export const VOCAL_CATEGORIES = VOCAL_DATASET_CATEGORIES;
export const DATASET_STEPS = VOCAL_TRAINING_CURRICULUM;
export const CATEGORIES = VOCAL_DATASET_CATEGORIES;
