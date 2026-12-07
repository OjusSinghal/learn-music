/**
 * Famous Beginner Song Demos (Demo v2) — 6 Verified Classics · 18 Playable Parts
 *
 * Compiled directly from ear-verified canonical master scores (0.000s Bar 1 Beat 1 lock,
 * 0% target-instrument bleed, 100% Public Domain + strict-MIT $0.00 audio):
 *
 *   Piano (2 Famous Beginner Demos):
 *     1. demo_pno_amazing_grace   — "Amazing Grace" (EN Lyrical · Lv 2 · 68 BPM · 3/4 · G–C–D)
 *     2. demo_pno_canon_in_d      — "Canon in D" (Instrumental · Lv 3 · 72 BPM · 4/4 · D–A–Bm–F#m–G)
 *
 *   Ukulele (2 Famous Beginner Demos):
 *     3. demo_uku_la_bamba        — "La Bamba" (ES + EN Sub Lyrical · Lv 2 · 88 BPM · 4/4 · C–F–G)
 *     4. demo_uku_ode_to_joy      — "Ode to Joy" (Instrumental · Lv 1 · 84 BPM · 4/4 · C–G7)
 *
 *   Acoustic Guitar (2 Famous Beginner Demos):
 *     5. demo_gtr_rising_sun      — "House of the Rising Sun" (EN Lyrical · Lv 3 · 76 BPM · 6/8 · Am–C–D–F–E7)
 *     6. demo_gtr_spanish_romance — "Spanish Romance (Romanza)" (Instrumental · Lv 3 · 74 BPM · 3/4 · Em–Am–B7)
 *
 * Hindustani Classical Vocal remains 100% untouched (`getDemoSongsForInstrument("vocal") === []`).
 * All IDs use `demo_pno_*`, `demo_uku_*`, `demo_gtr_*` so Levels 1–9 curricula stay isolated.
 */

import { PianoFingeringEngine } from "../engine/fingering.js";
import {
    parseUkuleleChordBar,
    chordToTabNotes as ukuChordToTabNotes
} from "../ukulele/chords.js";
import {
    arrangeMelodyNotes as arrangeUkuMelody,
    resolveSimultaneousCollisions as resolveUkuCollisions
} from "../ukulele/arranger.js";
import {
    GUITAR_STRINGS,
    GUITAR_FINGER_PALETTE,
    parseGuitarChordBar,
    chordToTabNotes as gtrChordToTabNotes
} from "../guitar/chords.js";
import {
    arrangeMelodyNotes as arrangeGtrMelody,
    resolveSimultaneousCollisions as resolveGtrCollisions
} from "../guitar/arranger.js";

const ARTICULATION_GAP = 0.025;
const MIN_DUR = 0.14;

function r4(v) {
    return Math.round(v * 10000) / 10000;
}

/* ============================================================================
   Shared Beginner Strumming Patterns & Helpers
   ============================================================================ */

const DEMO_STRUM_PATTERNS = {
    la_bamba_44: {
        id: "la_bamba_44",
        name: "La Bamba Beginner Groove",
        notation: "D - D U | D - D U",
        description: "Steady upbeat Latin-folk groove — identical easy D-DU pattern on each half-bar chord change (C – F – G)",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2.0, dur: 1.0, dir: "down" },
            { beat: 3.0, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    la_bamba_anchor_44: {
        id: "la_bamba_anchor_44",
        name: "La Bamba Chord Anchor",
        notation: "D - D - / D - - -",
        description: "Clean downbeat chord strums on every C, F, and G change framing the vocal hook fills",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "down" }
        ]
    },
    ode_to_joy_half_44: {
        id: "ode_to_joy_half_44",
        name: "Beginner Half-Note Down-Strum",
        notation: "D - D -",
        description: "Relaxed absolute-beginner down-strums on beats 1 and 3 using only C and G7",
        beats: [
            { beat: 0, dur: 2.0, dir: "down" },
            { beat: 2.0, dur: 2.0, dir: "down" }
        ]
    },
    ode_to_joy_anchor_44: {
        id: "ode_to_joy_anchor_44",
        name: "Beat-1 Chord Anchor",
        notation: "D - - -",
        description: "Gentle beat-1 C or G7 down-strum anchoring Beethoven's 5-note melody",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "down" }
        ]
    },
    rising_sun_68: {
        id: "rising_sun_68",
        name: "6/8 Folk Ballad Sway",
        notation: "D - - D - U",
        description: "Warm swaying 6/8 folk-ballad strum respecting muted-bass open guitar chords (Am – C – D – F – E7)",
        beats: [
            { beat: 0.0, dur: 1.5, dir: "down" },
            { beat: 1.5, dur: 1.0, dir: "down" },
            { beat: 2.5, dur: 0.5, dir: "up" }
        ]
    },
    rising_sun_anchor_68: {
        id: "rising_sun_anchor_68",
        name: "6/8 Downbeat Chord Anchor",
        notation: "D - - - - -",
        description: "Resonant beat-1 chord strum interleaved with 6/8 arpeggios and vocal melody lines",
        beats: [
            { beat: 0.0, dur: 1.0, dir: "down" }
        ]
    },
    romanza_waltz_34: {
        id: "romanza_waltz_34",
        name: "3/4 Classical Downbeat Strum",
        notation: "D - -",
        description: "Serene 3/4 classical accompaniment strums on Em, Am, and B7",
        beats: [
            { beat: 0.0, dur: 2.85, dir: "down" }
        ]
    },
    romanza_triplet_arp: {
        id: "romanza_triplet_arp",
        name: "Romanza Triplet Arpeggio (p-a-m-i)",
        notation: "p+a m i | a m i | a m i",
        description: "Iconic Spanish Romance 3/4 triplet arpeggio: thumb bass + high E melody supported by open B & G inner strings",
        beats: [
            { beat: 0.0, dur: 0.3333, dir: "down" },
            { beat: 1.0, dur: 0.3333, dir: "down" },
            { beat: 2.0, dur: 0.3333, dir: "down" }
        ]
    }
};

function clonePatternMeta(key) {
    const def = DEMO_STRUM_PATTERNS[key];
    return {
        id: def.id,
        name: def.name,
        notation: def.notation,
        description: def.description,
        beats: def.beats.map((b) => ({ ...b }))
    };
}

function buildBeatGrid(numBars, bpm, beatsPerMeasure = 4, offsetSec = 0.0) {
    const beatSec = 60.0 / bpm;
    const grid = [];
    for (let bar = 1; bar <= numBars; bar++) {
        for (let beat = 1; beat <= beatsPerMeasure; beat++) {
            grid.push({
                bar,
                beat,
                time: r4(offsetSec + ((bar - 1) * beatsPerMeasure + (beat - 1)) * beatSec)
            });
        }
    }
    return grid;
}

function buildFrettedStrumNotes(instrument, chords, bpm, beatsPerMeasure, patternKey, options = {}) {
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const def = DEMO_STRUM_PATTERNS[patternKey];
    const parseBar = instrument === "guitar" ? parseGuitarChordBar : parseUkuleleChordBar;
    const toTab = instrument === "guitar" ? gtrChordToTabNotes : ukuChordToTabNotes;
    const notes = [];

    for (let m = 0; m < chords.length; m++) {
        const segs = parseBar(chords[m]);
        if (segs.length === 0) continue;
        const mStart = m * measureSec;
        const isFinalBar = m === chords.length - 1;

        if (isFinalBar && options.cadenceWholeLastBar && segs.length === 1) {
            const seg = segs[0];
            const dur = r4(Math.max(MIN_DUR, measureSec * (options.finalBarBeats ? options.finalBarBeats / beatsPerMeasure : 0.92) - ARTICULATION_GAP));
            const strum = toTab(seg.shape, r4(mStart), dur, {
                strumDir: "down",
                strumDirection: "down",
                playStyle: "strum",
                lane: "chords",
                hand: "left",
                chordSymbol: seg.symbol,
                chordGroupId: `demo_${instrument}_m${m}_cadence_${seg.symbol}`
            });
            for (const sn of strum) {
                sn.playStyle = "strum";
                sn.strumDirection = "down";
                sn.strumDir = "down";
                sn.isChordNote = true;
                notes.push(sn);
            }
            continue;
        }

        if (isFinalBar && options.cadenceSplitLastBar && segs.length === 2) {
            const halfDur = r4(Math.max(MIN_DUR, (beatsPerMeasure * 0.5) * beatSec - ARTICULATION_GAP));
            for (let s = 0; s < 2; s++) {
                const seg = segs[s];
                const t = r4(mStart + s * (beatsPerMeasure * 0.5) * beatSec);
                const strum = toTab(seg.shape, t, halfDur, {
                    strumDir: "down",
                    strumDirection: "down",
                    playStyle: "strum",
                    lane: "chords",
                    hand: "left",
                    chordSymbol: seg.symbol,
                    chordGroupId: `demo_${instrument}_m${m}_cadence_${s}_${seg.symbol}`
                });
                for (const sn of strum) {
                    sn.playStyle = "strum";
                    sn.strumDirection = "down";
                    sn.strumDir = "down";
                    sn.isChordNote = true;
                    notes.push(sn);
                }
            }
            continue;
        }

        const pulses = (segs.length > 1 && Array.isArray(def.splitBeats)) ? def.splitBeats : def.beats;
        for (let p = 0; p < pulses.length; p++) {
            const pulse = pulses[p];
            if (pulse.beat >= beatsPerMeasure - 1e-4) continue;
            const frac = pulse.beat / beatsPerMeasure;
            let seg = segs[0];
            for (let s = 0; s < segs.length; s++) {
                if (frac >= segs[s].startFraction - 1e-4 && frac < segs[s].endFraction - 1e-4) {
                    seg = segs[s];
                    break;
                }
            }
            const t = r4(mStart + pulse.beat * beatSec);
            const dur = r4(Math.max(MIN_DUR, pulse.dur * beatSec - ARTICULATION_GAP));
            const dir = pulse.dir === "up" ? "up" : "down";
            const strum = toTab(seg.shape, t, dur, {
                strumDir: dir,
                strumDirection: dir,
                playStyle: "strum",
                lane: "chords",
                hand: "left",
                chordSymbol: seg.symbol,
                chordGroupId: `demo_${instrument}_m${m}_p${p}_${seg.symbol}`
            });
            for (const sn of strum) {
                sn.playStyle = "strum";
                sn.strumDirection = dir;
                sn.strumDir = dir;
                sn.isChordNote = true;
                notes.push(sn);
            }
        }
    }
    return notes;
}

function makeGuitarTabNote(stringIdx, fret, time, duration, options = {}) {
    const openMidi = GUITAR_STRINGS[stringIdx].openMidi;
    const safeFret = Math.max(0, Math.min(12, Math.round(fret)));
    const finger = safeFret === 0 ? 0 : Math.max(1, Math.min(4, Math.round(options.finger ?? 1)));
    const palette = GUITAR_FINGER_PALETTE[finger] || GUITAR_FINGER_PALETTE[1];
    const lane = options.lane === "chords" ? "chords" : "melody";
    const hand = lane === "chords" ? "left" : "right";
    const note = {
        pitch: openMidi + safeFret,
        time: r4(Math.max(0, time)),
        duration: r4(Math.max(MIN_DUR, duration)),
        string: stringIdx,
        fret: safeFret,
        finger,
        fingerColor: palette.primary,
        lane,
        hand,
        playStyle: options.playStyle || "melody"
    };
    if (options.chordSymbol) note.chordSymbol = options.chordSymbol;
    return note;
}

function buildPianoNotesFromExactEvents(events) {
    const raw = [];
    for (let i = 0; i < events.length; i++) {
        const [time, duration, hand, pitches, chordSymbol] = events[i];
        const t = r4(Math.max(0, time));
        const dur = r4(Math.max(MIN_DUR, duration));
        const clef = hand === "left" ? "bass" : "treble";
        for (let k = 0; k < pitches.length; k++) {
            const p = Math.max(36, Math.min(96, Math.round(pitches[k])));
            const note = {
                pitch: p,
                time: t,
                duration: dur,
                clef,
                hand
            };
            if (chordSymbol) note.chordSymbol = chordSymbol;
            raw.push(note);
        }
    }
    return raw.sort((a, b) => (a.time - b.time) || (a.pitch - b.pitch));
}

function ensureCleanPianoSong(song) {
    return PianoFingeringEngine.ensureSongFingering(song);
}

/* ============================================================================
   PIANO DEMO 1: "AMAZING GRACE" (Lv 2 · 68 BPM · 3/4 · G Major · EN Lyrical)
   Verified Master Score: 17 bars · 32 exact melody notes · G – C – D
   ============================================================================ */

const AMAZING_GRACE_BPM = 68.0;
const AMAZING_GRACE_CHORDS = [
    "G",
    "G",
    "G",
    "C",
    "G",
    "G",
    "G",
    "D",
    "D",
    "G",
    "G",
    "C",
    "G",
    "G",
    "D",
    "G",
    "G"
];
const AMAZING_GRACE_CHORD_EVENTS = [
    [
        0.0,
        2.6471,
        3.0,
        "G",
        1,
        0.0
    ],
    [
        2.6471,
        2.6471,
        3.0,
        "G",
        2,
        0.0
    ],
    [
        5.2941,
        2.6471,
        3.0,
        "G",
        3,
        0.0
    ],
    [
        7.9412,
        2.6471,
        3.0,
        "C",
        4,
        0.0
    ],
    [
        10.5882,
        2.6471,
        3.0,
        "G",
        5,
        0.0
    ],
    [
        13.2353,
        2.6471,
        3.0,
        "G",
        6,
        0.0
    ],
    [
        15.8824,
        2.6471,
        3.0,
        "G",
        7,
        0.0
    ],
    [
        18.5294,
        2.6471,
        3.0,
        "D",
        8,
        0.0
    ],
    [
        21.1765,
        2.6471,
        3.0,
        "D",
        9,
        0.0
    ],
    [
        23.8235,
        2.6471,
        3.0,
        "G",
        10,
        0.0
    ],
    [
        26.4706,
        2.6471,
        3.0,
        "G",
        11,
        0.0
    ],
    [
        29.1176,
        2.6471,
        3.0,
        "C",
        12,
        0.0
    ],
    [
        31.7647,
        2.6471,
        3.0,
        "G",
        13,
        0.0
    ],
    [
        34.4118,
        2.6471,
        3.0,
        "G",
        14,
        0.0
    ],
    [
        37.0588,
        2.6471,
        3.0,
        "D",
        15,
        0.0
    ],
    [
        39.7059,
        2.6471,
        3.0,
        "G",
        16,
        0.0
    ],
    [
        42.3529,
        2.6471,
        3.0,
        "G",
        17,
        0.0
    ]
];
const AMAZING_GRACE_MELODY = [
    [
        1.7647,
        0.8624,
        62,
        "G",
        1,
        2.0
    ],
    [
        2.6471,
        1.7447,
        67,
        "G",
        2,
        0.0
    ],
    [
        4.4118,
        0.4212,
        71,
        "G",
        2,
        2.0
    ],
    [
        4.8529,
        0.4212,
        67,
        "G",
        2,
        2.5
    ],
    [
        5.2941,
        1.7447,
        71,
        "G",
        3,
        0.0
    ],
    [
        7.0588,
        0.8624,
        69,
        "G",
        3,
        2.0
    ],
    [
        7.9412,
        1.7447,
        67,
        "C",
        4,
        0.0
    ],
    [
        9.7059,
        0.8624,
        64,
        "C",
        4,
        2.0
    ],
    [
        10.5882,
        1.7447,
        62,
        "G",
        5,
        0.0
    ],
    [
        12.3529,
        0.8624,
        62,
        "G",
        5,
        2.0
    ],
    [
        13.2353,
        1.7447,
        67,
        "G",
        6,
        0.0
    ],
    [
        15.0,
        0.4212,
        71,
        "G",
        6,
        2.0
    ],
    [
        15.4412,
        0.4212,
        67,
        "G",
        6,
        2.5
    ],
    [
        15.8824,
        1.7447,
        71,
        "G",
        7,
        0.0
    ],
    [
        17.6471,
        0.8624,
        69,
        "G",
        7,
        2.0
    ],
    [
        18.5294,
        2.6271,
        74,
        "D",
        8,
        0.0
    ],
    [
        22.9412,
        0.8624,
        71,
        "D",
        9,
        2.0
    ],
    [
        23.8235,
        1.7447,
        74,
        "G",
        10,
        0.0
    ],
    [
        25.5882,
        0.4212,
        71,
        "G",
        10,
        2.0
    ],
    [
        26.0294,
        0.4212,
        67,
        "G",
        10,
        2.5
    ],
    [
        26.4706,
        1.7447,
        71,
        "G",
        11,
        0.0
    ],
    [
        28.2353,
        0.8624,
        69,
        "G",
        11,
        2.0
    ],
    [
        29.1176,
        1.7447,
        67,
        "C",
        12,
        0.0
    ],
    [
        30.8824,
        0.8624,
        64,
        "C",
        12,
        2.0
    ],
    [
        31.7647,
        1.7447,
        62,
        "G",
        13,
        0.0
    ],
    [
        33.5294,
        0.8624,
        62,
        "G",
        13,
        2.0
    ],
    [
        34.4118,
        1.7447,
        67,
        "G",
        14,
        0.0
    ],
    [
        36.1765,
        0.4212,
        71,
        "G",
        14,
        2.0
    ],
    [
        36.6176,
        0.4212,
        67,
        "G",
        14,
        2.5
    ],
    [
        37.0588,
        1.7447,
        71,
        "D",
        15,
        0.0
    ],
    [
        38.8235,
        0.8624,
        69,
        "D",
        15,
        2.0
    ],
    [
        39.7059,
        2.6271,
        67,
        "G",
        16,
        0.0
    ]
];
const AMAZING_GRACE_LYRICS = [
    {
        "time": 1.7647,
        "endTime": 12.2647,
        "text": "Amazing grace, how sweet the sound",
        "lang": "en",
        "translation": ""
    },
    {
        "time": 12.3529,
        "endTime": 22.8529,
        "text": "That saved a wretch like me",
        "lang": "en",
        "translation": ""
    },
    {
        "time": 22.9412,
        "endTime": 33.4412,
        "text": "I once was lost, but now am found",
        "lang": "en",
        "translation": ""
    },
    {
        "time": 33.5294,
        "endTime": 43.6765,
        "text": "Was blind, but now I see",
        "lang": "en",
        "translation": ""
    }
];

function buildAmazingGracePianoDemo() {
    const beatSec = 60.0 / AMAZING_GRACE_BPM;
    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: "piano",
        soundfontUrl: null,
        bandStemUrl: "audio_backing/demos/demo_pno_amazing_grace_band.m4a",
        vocalStemUrl: "audio_backing/demos/demo_pno_amazing_grace_vocal.m4a",
        audioOffsetSec: 0.0,
        bandGain: 0.85,
        vocalGain: 0.90,
        bandEvents: []
    };
    const beatGrid = buildBeatGrid(AMAZING_GRACE_CHORDS.length, AMAZING_GRACE_BPM, 3, 0.0);

    // Part 1: Verified RH Melody (exact JSON timestamps & pitches, D4..D5)
    const p1Events = AMAZING_GRACE_MELODY.map(([t, dur, midi, sym]) => [t, dur, "right", [midi], sym]);

    // Part 2: Beginner Chords — LH open 5th dyads + RH smooth voice-led G/C/D triads on downbeats
    const AG_VOICINGS = {
        G: { lh: [43, 50], rh: [62, 67, 71] },
        C: { lh: [48, 55], rh: [60, 64, 67] },
        D: { lh: [50, 57], rh: [62, 66, 69] }
    };
    const p2Events = [];
    for (let i = 0; i < AMAZING_GRACE_CHORD_EVENTS.length; i++) {
        const [t, barDur, , sym] = AMAZING_GRACE_CHORD_EVENTS[i];
        const v = AG_VOICINGS[sym] || AG_VOICINGS.G;
        const isFinal = i === AMAZING_GRACE_CHORD_EVENTS.length - 1;
        if (isFinal) {
            p2Events.push([t, r4(barDur - 0.08), "left", v.lh, sym]);
            p2Events.push([t, r4(barDur - 0.08), "right", v.rh, sym]);
        } else {
            // Beat 1: LH open 5th sustained across the bar + RH triad held 2 beats
            p2Events.push([t, r4(barDur - 0.08), "left", v.lh, sym]);
            p2Events.push([t, r4(2.0 * beatSec - ARTICULATION_GAP), "right", v.rh, sym]);
            // Beat 3: gentle RH waltz echo triad
            p2Events.push([r4(t + 2.0 * beatSec), r4(0.95 * beatSec - ARTICULATION_GAP), "right", v.rh, sym]);
        }
    }

    // Part 3: Combined — Easy beginner LH root/fifth dyad on Beat 1 + verified RH melody
    const p3Events = [...p1Events];
    for (let i = 0; i < AMAZING_GRACE_CHORD_EVENTS.length; i++) {
        const [t, barDur, , sym] = AMAZING_GRACE_CHORD_EVENTS[i];
        const v = AG_VOICINGS[sym] || AG_VOICINGS.G;
        p3Events.push([t, r4(barDur - 0.08), "left", v.lh, sym]);
    }

    const baseSongMeta = {
        artist: "Traditional (Public Domain)",
        bpm: AMAZING_GRACE_BPM,
        beatsPerMeasure: 3,
        timeSignature: [3, 4],
        keySignature: "G",
        backingStyle: "acoustic_pop",
        chords: [...AMAZING_GRACE_CHORDS],
        beatGrid,
        lyrics: AMAZING_GRACE_LYRICS.map((l) => ({ ...l })),
        backingConfig
    };

    const p1Song = ensureCleanPianoSong({
        ...baseSongMeta,
        id: "song_demo_pno_amazing_grace_p1",
        title: "Amazing Grace (Solo)",
        defaultTempoMultiplier: 0.90,
        notes: buildPianoNotesFromExactEvents(p1Events)
    });
    const p2Song = ensureCleanPianoSong({
        ...baseSongMeta,
        id: "song_demo_pno_amazing_grace_p2",
        title: "Amazing Grace (Chords)",
        defaultTempoMultiplier: 0.95,
        notes: buildPianoNotesFromExactEvents(p2Events)
    });
    const p3Song = ensureCleanPianoSong({
        ...baseSongMeta,
        id: "song_demo_pno_amazing_grace_p3",
        title: "Amazing Grace (Combined)",
        defaultTempoMultiplier: 1.0,
        notes: buildPianoNotesFromExactEvents(p3Events)
    });

    return {
        id: "demo_pno_amazing_grace",
        isDemo: true,
        isInstrumental: false,
        instrument: "piano",
        level: 2,
        order: 1,
        title: "Amazing Grace",
        artist: "Traditional",
        genre: "Soulful Classic",
        language: "English",
        languageCode: "EN",
        chordSummary: "3 Chords: G · C · D",
        sourceBadge: "2-Stem Organic Band + Vocal",
        planMode: "two_stem_audio",
        bleedBadge: "0% Piano Bleed",
        licenseNote: "Public Domain · $0 Open",
        description: "Timeless 3/4 classic with only G, C, and D chords — warm organic studio band & human-like vocal with piano cleanly removed.",
        modeFocus: "both",
        skills: ["G-Major Melody Phrasing", "3-Chord G–C–D Triads", "Two-Hand 3/4 Waltz"],
        parts: [
            {
                id: "demo_pno_amazing_grace_p1",
                lessonId: "demo_pno_amazing_grace",
                instrument: "piano",
                level: 2,
                partNumber: 1,
                title: "Amazing Grace — Solo",
                shortLabel: "1. Solo",
                subtitle: "Clean right-hand melody with ergonomic 5-finger shifts",
                partType: "solo",
                defaultTempoMultiplier: 0.90,
                targetHands: { left: false, right: true },
                xpReward: 70,
                song: p1Song
            },
            {
                id: "demo_pno_amazing_grace_p2",
                lessonId: "demo_pno_amazing_grace",
                instrument: "piano",
                level: 2,
                partNumber: 2,
                title: "Amazing Grace — Chords",
                shortLabel: "2. Chords",
                subtitle: "Gentle G, C, and D beginner bass dyads + treble triads",
                partType: "chords",
                defaultTempoMultiplier: 0.95,
                targetHands: { left: true, right: true },
                xpReward: 80,
                song: p2Song
            },
            {
                id: "demo_pno_amazing_grace_p3",
                lessonId: "demo_pno_amazing_grace",
                instrument: "piano",
                level: 2,
                partNumber: 3,
                title: "Amazing Grace — Combined",
                shortLabel: "3. Combined",
                subtitle: "Easy two-hand arrangement: LH open fifths + famous melody",
                partType: "combined",
                defaultTempoMultiplier: 1.0,
                targetHands: { left: true, right: true },
                xpReward: 95,
                song: p3Song
            }
        ]
    };
}

/* ============================================================================
   PIANO DEMO 2: "CANON IN D" (Lv 3 · 72 BPM · 4/4 · D Major · Instrumental)
   Verified Master Score: 13 bars · 33 exact melody notes · D–A–Bm–F#m–G–D–G–A
   ============================================================================ */

const CANON_BPM = 72.0;
const CANON_CHORDS = [
    "D | A",
    "Bm | F#m",
    "G | D",
    "G | A",
    "D | A",
    "Bm | F#m",
    "G | D",
    "G | A",
    "D | A",
    "Bm | F#m",
    "G | D",
    "G | A",
    "D"
];
const CANON_CHORD_EVENTS = [
    [
        0.0,
        1.6667,
        2.0,
        "D",
        1,
        0.0
    ],
    [
        1.6667,
        1.6667,
        2.0,
        "A",
        1,
        2.0
    ],
    [
        3.3333,
        1.6667,
        2.0,
        "Bm",
        2,
        0.0
    ],
    [
        5.0,
        1.6667,
        2.0,
        "F#m",
        2,
        2.0
    ],
    [
        6.6667,
        1.6667,
        2.0,
        "G",
        3,
        0.0
    ],
    [
        8.3333,
        1.6667,
        2.0,
        "D",
        3,
        2.0
    ],
    [
        10.0,
        1.6667,
        2.0,
        "G",
        4,
        0.0
    ],
    [
        11.6667,
        1.6667,
        2.0,
        "A",
        4,
        2.0
    ],
    [
        13.3333,
        1.6667,
        2.0,
        "D",
        5,
        0.0
    ],
    [
        15.0,
        1.6667,
        2.0,
        "A",
        5,
        2.0
    ],
    [
        16.6667,
        1.6667,
        2.0,
        "Bm",
        6,
        0.0
    ],
    [
        18.3333,
        1.6667,
        2.0,
        "F#m",
        6,
        2.0
    ],
    [
        20.0,
        1.6667,
        2.0,
        "G",
        7,
        0.0
    ],
    [
        21.6667,
        1.6667,
        2.0,
        "D",
        7,
        2.0
    ],
    [
        23.3333,
        1.6667,
        2.0,
        "G",
        8,
        0.0
    ],
    [
        25.0,
        1.6667,
        2.0,
        "A",
        8,
        2.0
    ],
    [
        26.6667,
        1.6667,
        2.0,
        "D",
        9,
        0.0
    ],
    [
        28.3333,
        1.6667,
        2.0,
        "A",
        9,
        2.0
    ],
    [
        30.0,
        1.6667,
        2.0,
        "Bm",
        10,
        0.0
    ],
    [
        31.6667,
        1.6667,
        2.0,
        "F#m",
        10,
        2.0
    ],
    [
        33.3333,
        1.6667,
        2.0,
        "G",
        11,
        0.0
    ],
    [
        35.0,
        1.6667,
        2.0,
        "D",
        11,
        2.0
    ],
    [
        36.6667,
        1.6667,
        2.0,
        "G",
        12,
        0.0
    ],
    [
        38.3333,
        1.6667,
        2.0,
        "A",
        12,
        2.0
    ],
    [
        40.0,
        3.3333,
        4.0,
        "D",
        13,
        0.0
    ]
];
const CANON_MELODY = [
    [
        0.0,
        1.6467,
        78,
        "D",
        1,
        0.0
    ],
    [
        1.6667,
        1.6467,
        76,
        "A",
        1,
        2.0
    ],
    [
        3.3333,
        1.6467,
        74,
        "Bm",
        2,
        0.0
    ],
    [
        5.0,
        1.6467,
        73,
        "F#m",
        2,
        2.0
    ],
    [
        6.6667,
        1.6467,
        71,
        "G",
        3,
        0.0
    ],
    [
        8.3333,
        1.6467,
        69,
        "D",
        3,
        2.0
    ],
    [
        10.0,
        1.6467,
        71,
        "G",
        4,
        0.0
    ],
    [
        11.6667,
        1.6467,
        73,
        "A",
        4,
        2.0
    ],
    [
        13.3333,
        1.6467,
        74,
        "D",
        5,
        0.0
    ],
    [
        15.0,
        1.6467,
        73,
        "A",
        5,
        2.0
    ],
    [
        16.6667,
        1.6467,
        71,
        "Bm",
        6,
        0.0
    ],
    [
        18.3333,
        1.6467,
        69,
        "F#m",
        6,
        2.0
    ],
    [
        20.0,
        1.6467,
        67,
        "G",
        7,
        0.0
    ],
    [
        21.6667,
        1.6467,
        66,
        "D",
        7,
        2.0
    ],
    [
        23.3333,
        1.6467,
        67,
        "G",
        8,
        0.0
    ],
    [
        25.0,
        1.6467,
        69,
        "A",
        8,
        2.0
    ],
    [
        26.6667,
        0.8133,
        74,
        "D",
        9,
        0.0
    ],
    [
        27.5,
        0.8133,
        78,
        "D",
        9,
        1.0
    ],
    [
        28.3333,
        0.8133,
        81,
        "A",
        9,
        2.0
    ],
    [
        29.1667,
        0.8133,
        79,
        "A",
        9,
        3.0
    ],
    [
        30.0,
        0.8133,
        78,
        "Bm",
        10,
        0.0
    ],
    [
        30.8333,
        0.8133,
        74,
        "Bm",
        10,
        1.0
    ],
    [
        31.6667,
        0.8133,
        78,
        "F#m",
        10,
        2.0
    ],
    [
        32.5,
        0.8133,
        76,
        "F#m",
        10,
        3.0
    ],
    [
        33.3333,
        0.8133,
        74,
        "G",
        11,
        0.0
    ],
    [
        34.1667,
        0.8133,
        71,
        "G",
        11,
        1.0
    ],
    [
        35.0,
        0.8133,
        74,
        "D",
        11,
        2.0
    ],
    [
        35.8333,
        0.8133,
        69,
        "D",
        11,
        3.0
    ],
    [
        36.6667,
        0.8133,
        71,
        "G",
        12,
        0.0
    ],
    [
        37.5,
        0.8133,
        74,
        "G",
        12,
        1.0
    ],
    [
        38.3333,
        0.8133,
        73,
        "A",
        12,
        2.0
    ],
    [
        39.1667,
        0.8133,
        76,
        "A",
        12,
        3.0
    ],
    [
        40.0,
        3.3133,
        74,
        "D",
        13,
        0.0
    ]
];

function buildCanonInDPianoDemo() {
    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: "piano",
        soundfontUrl: null,
        bandStemUrl: "audio_backing/demos/demo_pno_canon_in_d_band.m4a",
        vocalStemUrl: null,
        audioOffsetSec: 0.0,
        bandGain: 0.88,
        vocalGain: 0.0,
        bandEvents: []
    };
    const beatGrid = buildBeatGrid(CANON_CHORDS.length, CANON_BPM, 4, 0.0);

    // Part 1: Famous soothing RH melody (exact JSON timestamps & pitches, F#4..A5)
    const p1Events = CANON_MELODY.map(([t, dur, midi, sym]) => [t, dur, "right", [midi], sym]);

    // Part 2: Gentle LH bass + smooth voice-led RH chord shells on every exact half-note change
    const CANON_VOICINGS = {
        D:     { lhRoot: [50], lhDyad: [50, 57], rh: [62, 66, 69] },
        A:     { lhRoot: [45], lhDyad: [45, 52], rh: [61, 64, 69] },
        Bm:    { lhRoot: [47], lhDyad: [47, 54], rh: [59, 62, 66] },
        "F#m": { lhRoot: [42], lhDyad: [42, 49], rh: [57, 61, 66] },
        G:     { lhRoot: [43], lhDyad: [43, 50], rh: [59, 62, 67] }
    };
    const p2Events = [];
    for (let i = 0; i < CANON_CHORD_EVENTS.length; i++) {
        const [t, dur, , sym] = CANON_CHORD_EVENTS[i];
        const v = CANON_VOICINGS[sym] || CANON_VOICINGS.D;
        const holdDur = r4(Math.max(MIN_DUR, dur - 0.06));
        p2Events.push([t, holdDur, "left", v.lhRoot, sym]);
        p2Events.push([t, holdDur, "right", v.rh, sym]);
    }

    // Part 3: Iconic two-hand Canon in D — LH Baroque bass+fifth dyads + RH melody (zero crossover!)
    const p3Events = [...p1Events];
    for (let i = 0; i < CANON_CHORD_EVENTS.length; i++) {
        const [t, dur, , sym] = CANON_CHORD_EVENTS[i];
        const v = CANON_VOICINGS[sym] || CANON_VOICINGS.D;
        p3Events.push([t, r4(Math.max(MIN_DUR, dur - 0.06)), "left", v.lhDyad, sym]);
    }

    const baseSongMeta = {
        artist: "Johann Pachelbel (Public Domain)",
        bpm: CANON_BPM,
        beatsPerMeasure: 4,
        timeSignature: [4, 4],
        keySignature: "D",
        backingStyle: "classical_ballad",
        chords: [...CANON_CHORDS],
        beatGrid,
        lyrics: [],
        backingConfig
    };

    const p1Song = ensureCleanPianoSong({
        ...baseSongMeta,
        id: "song_demo_pno_canon_in_d_p1",
        title: "Canon in D (Solo)",
        defaultTempoMultiplier: 0.90,
        notes: buildPianoNotesFromExactEvents(p1Events)
    });
    const p2Song = ensureCleanPianoSong({
        ...baseSongMeta,
        id: "song_demo_pno_canon_in_d_p2",
        title: "Canon in D (Chords)",
        defaultTempoMultiplier: 0.95,
        notes: buildPianoNotesFromExactEvents(p2Events)
    });
    const p3Song = ensureCleanPianoSong({
        ...baseSongMeta,
        id: "song_demo_pno_canon_in_d_p3",
        title: "Canon in D (Combined)",
        defaultTempoMultiplier: 1.0,
        notes: buildPianoNotesFromExactEvents(p3Events)
    });

    return {
        id: "demo_pno_canon_in_d",
        isDemo: true,
        isInstrumental: true,
        instrument: "piano",
        level: 3,
        order: 2,
        title: "Canon in D",
        artist: "Johann Pachelbel",
        genre: "Classical Instrumental",
        language: "Instrumental",
        languageCode: null,
        chordSummary: "D · A · Bm · F#m · G",
        sourceBadge: "Stereo Chamber Ensemble",
        planMode: "two_stem_audio",
        bleedBadge: "0% Piano Bleed",
        licenseNote: "Public Domain · $0 Open",
        description: "Beloved Baroque instrumental backed by lush stereo cello, strings & harp — pure instrumental view with zero lyrics clutter.",
        modeFocus: "both",
        skills: ["Stepwise Classical Melody", "Pachelbel Ground Bass", "Two-Hand Baroque Flow"],
        parts: [
            {
                id: "demo_pno_canon_in_d_p1",
                lessonId: "demo_pno_canon_in_d",
                instrument: "piano",
                level: 3,
                partNumber: 1,
                title: "Canon in D — Solo",
                shortLabel: "1. Solo",
                subtitle: "Soothing descending treble theme & lyrical quarter-note variation",
                partType: "solo",
                defaultTempoMultiplier: 0.90,
                targetHands: { left: false, right: true },
                xpReward: 75,
                song: p1Song
            },
            {
                id: "demo_pno_canon_in_d_p2",
                lessonId: "demo_pno_canon_in_d",
                instrument: "piano",
                level: 3,
                partNumber: 2,
                title: "Canon in D — Chords",
                shortLabel: "2. Chords",
                subtitle: "Iconic D–A–Bm–F#m–G–D–G–A ground bass & treble triads",
                partType: "chords",
                defaultTempoMultiplier: 0.95,
                targetHands: { left: true, right: true },
                xpReward: 85,
                song: p2Song
            },
            {
                id: "demo_pno_canon_in_d_p3",
                lessonId: "demo_pno_canon_in_d",
                instrument: "piano",
                level: 3,
                partNumber: 3,
                title: "Canon in D — Combined",
                shortLabel: "3. Combined",
                subtitle: "Full two-hand Canon in D over stereo chamber strings",
                partType: "combined",
                defaultTempoMultiplier: 1.0,
                targetHands: { left: true, right: true },
                xpReward: 100,
                song: p3Song
            }
        ]
    };
}

/* ============================================================================
   UKULELE DEMO 1: "LA BAMBA" (Lv 2 · 88 BPM · 4/4 · C Major · ES+EN Lyrical)
   Verified Master Score: 16 bars · 82 exact melody notes · ONLY C – F – G!
   ============================================================================ */

const LA_BAMBA_BPM = 88.0;
const LA_BAMBA_CHORDS = [
    "C | F",
    "G",
    "C | F",
    "G",
    "C | F",
    "G",
    "C | F",
    "G",
    "C | F",
    "G",
    "C | F",
    "G",
    "C | F",
    "G",
    "C | F",
    "G | C"
];
const LA_BAMBA_MELODY = [
    [
        0.0,
        0.3209,
        60,
        "C",
        1,
        0.0
    ],
    [
        0.3409,
        0.3209,
        64,
        "C",
        1,
        0.5
    ],
    [
        0.6818,
        0.6618,
        67,
        "C",
        1,
        1.0
    ],
    [
        1.3636,
        0.6618,
        69,
        "F",
        1,
        2.0
    ],
    [
        2.0455,
        0.6618,
        65,
        "F",
        1,
        3.0
    ],
    [
        2.7273,
        0.3209,
        67,
        "G",
        2,
        0.0
    ],
    [
        3.0682,
        0.3209,
        71,
        "G",
        2,
        0.5
    ],
    [
        3.4091,
        0.6618,
        74,
        "G",
        2,
        1.0
    ],
    [
        4.0909,
        0.6618,
        72,
        "G",
        2,
        2.0
    ],
    [
        4.7727,
        0.6618,
        67,
        "G",
        2,
        3.0
    ],
    [
        5.4545,
        0.3209,
        60,
        "C",
        3,
        0.0
    ],
    [
        5.7955,
        0.3209,
        64,
        "C",
        3,
        0.5
    ],
    [
        6.1364,
        0.6618,
        67,
        "C",
        3,
        1.0
    ],
    [
        6.8182,
        0.6618,
        69,
        "F",
        3,
        2.0
    ],
    [
        7.5,
        0.6618,
        65,
        "F",
        3,
        3.0
    ],
    [
        8.1818,
        0.3209,
        67,
        "G",
        4,
        0.0
    ],
    [
        8.5227,
        0.3209,
        71,
        "G",
        4,
        0.5
    ],
    [
        8.8636,
        0.6618,
        74,
        "G",
        4,
        1.0
    ],
    [
        9.5455,
        0.3209,
        72,
        "G",
        4,
        2.0
    ],
    [
        9.8864,
        0.3209,
        67,
        "G",
        4,
        2.5
    ],
    [
        10.2273,
        0.3209,
        67,
        "G",
        4,
        3.0
    ],
    [
        10.5682,
        0.3209,
        67,
        "G",
        4,
        3.5
    ],
    [
        10.9091,
        0.3209,
        72,
        "C",
        5,
        0.0
    ],
    [
        11.25,
        0.3209,
        72,
        "C",
        5,
        0.5
    ],
    [
        11.5909,
        0.6618,
        72,
        "C",
        5,
        1.0
    ],
    [
        12.2727,
        1.0027,
        69,
        "F",
        5,
        2.0
    ],
    [
        13.6364,
        0.3209,
        71,
        "G",
        6,
        0.0
    ],
    [
        13.9773,
        0.3209,
        71,
        "G",
        6,
        0.5
    ],
    [
        14.3182,
        0.3209,
        71,
        "G",
        6,
        1.0
    ],
    [
        14.6591,
        0.3209,
        71,
        "G",
        6,
        1.5
    ],
    [
        15.0,
        0.3209,
        71,
        "G",
        6,
        2.0
    ],
    [
        15.3409,
        0.3209,
        71,
        "G",
        6,
        2.5
    ],
    [
        15.6818,
        0.3209,
        69,
        "G",
        6,
        3.0
    ],
    [
        16.0227,
        0.3209,
        67,
        "G",
        6,
        3.5
    ],
    [
        16.3636,
        0.3209,
        72,
        "C",
        7,
        0.0
    ],
    [
        16.7045,
        0.3209,
        72,
        "C",
        7,
        0.5
    ],
    [
        17.0455,
        0.3209,
        72,
        "C",
        7,
        1.0
    ],
    [
        17.3864,
        0.3209,
        72,
        "C",
        7,
        1.5
    ],
    [
        17.7273,
        0.3209,
        69,
        "F",
        7,
        2.0
    ],
    [
        18.0682,
        0.3209,
        69,
        "F",
        7,
        2.5
    ],
    [
        18.4091,
        0.3209,
        69,
        "F",
        7,
        3.0
    ],
    [
        18.75,
        0.3209,
        69,
        "F",
        7,
        3.5
    ],
    [
        19.0909,
        0.3209,
        67,
        "G",
        8,
        0.0
    ],
    [
        19.4318,
        0.6618,
        71,
        "G",
        8,
        0.5
    ],
    [
        20.1136,
        1.0027,
        69,
        "G",
        8,
        1.5
    ],
    [
        21.8182,
        0.3209,
        72,
        "C",
        9,
        0.0
    ],
    [
        22.1591,
        0.3209,
        72,
        "C",
        9,
        0.5
    ],
    [
        22.5,
        0.3209,
        72,
        "C",
        9,
        1.0
    ],
    [
        22.8409,
        0.3209,
        72,
        "C",
        9,
        1.5
    ],
    [
        23.1818,
        0.3209,
        69,
        "F",
        9,
        2.0
    ],
    [
        23.5227,
        0.6618,
        69,
        "F",
        9,
        2.5
    ],
    [
        24.2045,
        0.3209,
        69,
        "F",
        9,
        3.5
    ],
    [
        24.5455,
        0.3209,
        71,
        "G",
        10,
        0.0
    ],
    [
        24.8864,
        0.3209,
        71,
        "G",
        10,
        0.5
    ],
    [
        25.2273,
        0.3209,
        71,
        "G",
        10,
        1.0
    ],
    [
        25.5682,
        0.3209,
        71,
        "G",
        10,
        1.5
    ],
    [
        25.9091,
        0.3209,
        69,
        "G",
        10,
        2.0
    ],
    [
        26.25,
        0.6618,
        67,
        "G",
        10,
        2.5
    ],
    [
        27.2727,
        0.6618,
        76,
        "C",
        11,
        0.0
    ],
    [
        27.9545,
        0.3209,
        74,
        "C",
        11,
        1.0
    ],
    [
        28.2955,
        0.3209,
        72,
        "C",
        11,
        1.5
    ],
    [
        28.6364,
        0.6618,
        69,
        "F",
        11,
        2.0
    ],
    [
        29.3182,
        0.6618,
        69,
        "F",
        11,
        3.0
    ],
    [
        30.0,
        0.3209,
        71,
        "G",
        12,
        0.0
    ],
    [
        30.3409,
        0.3209,
        71,
        "G",
        12,
        0.5
    ],
    [
        30.6818,
        1.3436,
        67,
        "G",
        12,
        1.0
    ],
    [
        32.7273,
        0.6618,
        72,
        "C",
        13,
        0.0
    ],
    [
        33.4091,
        0.6618,
        67,
        "C",
        13,
        1.0
    ],
    [
        34.0909,
        0.6618,
        69,
        "F",
        13,
        2.0
    ],
    [
        34.7727,
        0.6618,
        65,
        "F",
        13,
        3.0
    ],
    [
        35.4545,
        0.6618,
        71,
        "G",
        14,
        0.0
    ],
    [
        36.1364,
        0.6618,
        67,
        "G",
        14,
        1.0
    ],
    [
        36.8182,
        0.6618,
        74,
        "G",
        14,
        2.0
    ],
    [
        37.5,
        0.6618,
        71,
        "G",
        14,
        3.0
    ],
    [
        38.1818,
        0.3209,
        72,
        "C",
        15,
        0.0
    ],
    [
        38.5227,
        0.3209,
        76,
        "C",
        15,
        0.5
    ],
    [
        38.8636,
        0.6618,
        74,
        "C",
        15,
        1.0
    ],
    [
        39.5455,
        0.6618,
        72,
        "F",
        15,
        2.0
    ],
    [
        40.2273,
        0.6618,
        69,
        "F",
        15,
        3.0
    ],
    [
        40.9091,
        0.6618,
        67,
        "G",
        16,
        0.0
    ],
    [
        41.5909,
        0.6618,
        71,
        "G",
        16,
        1.0
    ],
    [
        42.2727,
        1.3436,
        72,
        "C",
        16,
        2.0
    ]
];
const LA_BAMBA_LYRICS = [
    {
        "time": 12.2,
        "endTime": 16.3,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
    },
    {
        "time": 17.7,
        "endTime": 21.7,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
    },
    {
        "time": 22.3,
        "endTime": 27.2,
        "text": "Se necesita una poca de gracia",
        "lang": "es",
        "translation": "You need a little bit of grace"
    },
    {
        "time": 28.6,
        "endTime": 32.5,
        "text": "¡Ay, arriba y arriba!",
        "lang": "es",
        "translation": "Oh, up and up we go!"
    },
    {
        "time": 33.8,
        "endTime": 40.3,
        "text": "¡Bamba, bamba! ¡Bamba, bamba! ¡Arriba, arriba!",
        "lang": "es",
        "translation": "Bamba, bamba! Bamba, bamba! Up and up!"
    }
];

function buildLaBambaUkuleleDemo() {
    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: "ukulele",
        soundfontUrl: null,
        bandStemUrl: "audio_backing/demos/demo_uku_la_bamba_band.m4a",
        vocalStemUrl: "audio_backing/demos/demo_uku_la_bamba_vocal.m4a",
        audioOffsetSec: 0.0,
        bandGain: 0.85,
        vocalGain: 0.90,
        bandEvents: []
    };
    const beatGrid = buildBeatGrid(LA_BAMBA_CHORDS.length, LA_BAMBA_BPM, 4, 0.0);

    // Part 1: Verified Solo Melody Tab (exact JSON timestamps & pitches, low frets 0..5 + 2 E5 climaxes)
    const rawSolo = LA_BAMBA_MELODY.map(([t, dur, midi, sym]) => ({
        pitch: midi,
        time: t,
        duration: Math.max(MIN_DUR, dur),
        chordSymbol: sym,
        playStyle: "melody"
    }));
    const p1Notes = arrangeUkuMelody(rawSolo, {
        autoOctaveShift: false,
        lane: "melody",
        hand: "right",
        playStyle: "melody"
    });

    // Part 2: Easy Beginner C – F – G Down/Up Strum Bricks
    const p2Pattern = clonePatternMeta("la_bamba_44");
    const p2Notes = buildFrettedStrumNotes("ukulele", LA_BAMBA_CHORDS, LA_BAMBA_BPM, 4, "la_bamba_44", {
        cadenceSplitLastBar: true
    });

    // Part 3: Clean Interleaved C – F – G Downbeat Strums + Melody Fills (0 collisions, 0 overlaps)
    const p3Pattern = clonePatternMeta("la_bamba_anchor_44");
    const p3Strums = buildFrettedStrumNotes("ukulele", LA_BAMBA_CHORDS, LA_BAMBA_BPM, 4, "la_bamba_anchor_44", {
        cadenceSplitLastBar: true
    });
    const p3Notes = resolveUkuCollisions(p1Notes, p3Strums, {
        omitMelodyOnStrumBeat: true,
        clampStrumDurations: true
    }).notes;

    const baseSongMeta = {
        artist: "Traditional Son Jarocho (Public Domain)",
        bpm: LA_BAMBA_BPM,
        beatsPerMeasure: 4,
        timeSignature: [4, 4],
        keySignature: "C",
        instrument: "ukulele",
        tuning: "G4-C4-E4-A4",
        maxFret: 12,
        backingStyle: "latin_groove",
        chords: [...LA_BAMBA_CHORDS],
        beatGrid,
        lyrics: LA_BAMBA_LYRICS.map((l) => ({ ...l })),
        backingConfig
    };

    return {
        id: "demo_uku_la_bamba",
        isDemo: true,
        isInstrumental: false,
        instrument: "ukulele",
        level: 2,
        order: 1,
        title: "La Bamba",
        artist: "Traditional Son Jarocho",
        genre: "Latin Folk Classic",
        language: "Spanish",
        languageCode: "ES",
        chordSummary: "3 Chords: C · F · G",
        sourceBadge: "2-Stem Organic Band + Vocal",
        planMode: "two_stem_audio",
        bleedBadge: "0% Ukulele Bleed",
        licenseNote: "Public Domain · $0 Open",
        description: "Joyful Latin classic using only 3 open ukulele chords (C, F, G) — synced Spanish lyrics + English subtitles over organic band audio.",
        modeFocus: "both",
        skills: ["Iconic C–F–G Hook Tab", "Latin Down/Up Strum", "Chord-Melody Groove"],
        parts: [
            {
                id: "demo_uku_la_bamba_p1",
                lessonId: "demo_uku_la_bamba",
                instrument: "ukulele",
                level: 2,
                partNumber: 1,
                title: "La Bamba — Solo",
                shortLabel: "1. Solo",
                subtitle: "Playable low-fret melody & iconic intro riff in C Major",
                partType: "solo",
                playStyle: "melody",
                defaultTempoMultiplier: 0.85,
                targetHands: { left: false, right: true },
                xpReward: 70,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_uku_la_bamba_p1",
                    title: "La Bamba (Solo)",
                    defaultTempoMultiplier: 0.85,
                    playStyle: "melody",
                    notes: p1Notes
                }
            },
            {
                id: "demo_uku_la_bamba_p2",
                lessonId: "demo_uku_la_bamba",
                instrument: "ukulele",
                level: 2,
                partNumber: 2,
                title: "La Bamba — Chords",
                shortLabel: "2. Chords",
                subtitle: "Easy open C, F & G down/up strum bricks with synced Spanish lyrics",
                partType: "chords",
                playStyle: "strum",
                strumPattern: p2Pattern,
                defaultTempoMultiplier: 0.90,
                targetHands: { left: true, right: false },
                xpReward: 80,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_uku_la_bamba_p2",
                    title: "La Bamba (Chords)",
                    defaultTempoMultiplier: 0.90,
                    playStyle: "strum",
                    strumPattern: p2Pattern,
                    notes: p2Notes
                }
            },
            {
                id: "demo_uku_la_bamba_p3",
                lessonId: "demo_uku_la_bamba",
                instrument: "ukulele",
                level: 2,
                partNumber: 3,
                title: "La Bamba — Combined",
                shortLabel: "3. Combined",
                subtitle: "Clean interleaved C–F–G downbeat strums + melody fills",
                partType: "combined",
                playStyle: "combined",
                strumPattern: p3Pattern,
                defaultTempoMultiplier: 1.0,
                targetHands: { left: true, right: true },
                xpReward: 95,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_uku_la_bamba_p3",
                    title: "La Bamba (Combined)",
                    defaultTempoMultiplier: 1.0,
                    playStyle: "combined",
                    strumPattern: p3Pattern,
                    notes: p3Notes
                }
            }
        ]
    };
}

/* ============================================================================
   UKULELE DEMO 2: "ODE TO JOY" (Lv 1 · 84 BPM · 4/4 · C Major · Instrumental)
   Verified Master Score: 16 bars · 62 exact melody notes · ONLY C – G7!
   ============================================================================ */

const ODE_BPM = 84.0;
const ODE_CHORDS = [
    "C",
    "G7",
    "C",
    "C | G7",
    "C",
    "G7",
    "C",
    "G7 | C",
    "G7",
    "G7",
    "G7",
    "C | G7",
    "C",
    "G7",
    "C",
    "G7 | C"
];
const ODE_MELODY = [
    [
        0.0,
        0.6943,
        64,
        "C",
        1,
        0.0
    ],
    [
        0.7143,
        0.6943,
        64,
        "C",
        1,
        1.0
    ],
    [
        1.4286,
        0.6943,
        65,
        "C",
        1,
        2.0
    ],
    [
        2.1429,
        0.6943,
        67,
        "C",
        1,
        3.0
    ],
    [
        2.8571,
        0.6943,
        67,
        "G7",
        2,
        0.0
    ],
    [
        3.5714,
        0.6943,
        65,
        "G7",
        2,
        1.0
    ],
    [
        4.2857,
        0.6943,
        64,
        "G7",
        2,
        2.0
    ],
    [
        5.0,
        0.6943,
        62,
        "G7",
        2,
        3.0
    ],
    [
        5.7143,
        0.6943,
        60,
        "C",
        3,
        0.0
    ],
    [
        6.4286,
        0.6943,
        60,
        "C",
        3,
        1.0
    ],
    [
        7.1429,
        0.6943,
        62,
        "C",
        3,
        2.0
    ],
    [
        7.8571,
        0.6943,
        64,
        "C",
        3,
        3.0
    ],
    [
        8.5714,
        1.0514,
        64,
        "C",
        4,
        0.0
    ],
    [
        9.6429,
        0.3371,
        62,
        "C",
        4,
        1.5
    ],
    [
        10.0,
        1.4086,
        62,
        "G7",
        4,
        2.0
    ],
    [
        11.4286,
        0.6943,
        64,
        "C",
        5,
        0.0
    ],
    [
        12.1429,
        0.6943,
        64,
        "C",
        5,
        1.0
    ],
    [
        12.8571,
        0.6943,
        65,
        "C",
        5,
        2.0
    ],
    [
        13.5714,
        0.6943,
        67,
        "C",
        5,
        3.0
    ],
    [
        14.2857,
        0.6943,
        67,
        "G7",
        6,
        0.0
    ],
    [
        15.0,
        0.6943,
        65,
        "G7",
        6,
        1.0
    ],
    [
        15.7143,
        0.6943,
        64,
        "G7",
        6,
        2.0
    ],
    [
        16.4286,
        0.6943,
        62,
        "G7",
        6,
        3.0
    ],
    [
        17.1429,
        0.6943,
        60,
        "C",
        7,
        0.0
    ],
    [
        17.8571,
        0.6943,
        60,
        "C",
        7,
        1.0
    ],
    [
        18.5714,
        0.6943,
        62,
        "C",
        7,
        2.0
    ],
    [
        19.2857,
        0.6943,
        64,
        "C",
        7,
        3.0
    ],
    [
        20.0,
        1.0514,
        62,
        "G7",
        8,
        0.0
    ],
    [
        21.0714,
        0.3371,
        60,
        "G7",
        8,
        1.5
    ],
    [
        21.4286,
        1.4086,
        60,
        "C",
        8,
        2.0
    ],
    [
        22.8571,
        0.6943,
        62,
        "G7",
        9,
        0.0
    ],
    [
        23.5714,
        0.6943,
        62,
        "G7",
        9,
        1.0
    ],
    [
        24.2857,
        0.6943,
        64,
        "G7",
        9,
        2.0
    ],
    [
        25.0,
        0.6943,
        60,
        "G7",
        9,
        3.0
    ],
    [
        25.7143,
        0.6943,
        62,
        "G7",
        10,
        0.0
    ],
    [
        26.4286,
        0.3371,
        64,
        "G7",
        10,
        1.0
    ],
    [
        26.7857,
        0.3371,
        65,
        "G7",
        10,
        1.5
    ],
    [
        27.1429,
        0.6943,
        64,
        "G7",
        10,
        2.0
    ],
    [
        27.8571,
        0.6943,
        60,
        "G7",
        10,
        3.0
    ],
    [
        28.5714,
        0.6943,
        62,
        "G7",
        11,
        0.0
    ],
    [
        29.2857,
        0.3371,
        64,
        "G7",
        11,
        1.0
    ],
    [
        29.6429,
        0.3371,
        65,
        "G7",
        11,
        1.5
    ],
    [
        30.0,
        0.6943,
        64,
        "G7",
        11,
        2.0
    ],
    [
        30.7143,
        0.6943,
        62,
        "G7",
        11,
        3.0
    ],
    [
        31.4286,
        0.6943,
        60,
        "C",
        12,
        0.0
    ],
    [
        32.1429,
        0.6943,
        62,
        "C",
        12,
        1.0
    ],
    [
        32.8571,
        1.4086,
        67,
        "G7",
        12,
        2.0
    ],
    [
        34.2857,
        0.6943,
        64,
        "C",
        13,
        0.0
    ],
    [
        35.0,
        0.6943,
        64,
        "C",
        13,
        1.0
    ],
    [
        35.7143,
        0.6943,
        65,
        "C",
        13,
        2.0
    ],
    [
        36.4286,
        0.6943,
        67,
        "C",
        13,
        3.0
    ],
    [
        37.1429,
        0.6943,
        67,
        "G7",
        14,
        0.0
    ],
    [
        37.8571,
        0.6943,
        65,
        "G7",
        14,
        1.0
    ],
    [
        38.5714,
        0.6943,
        64,
        "G7",
        14,
        2.0
    ],
    [
        39.2857,
        0.6943,
        62,
        "G7",
        14,
        3.0
    ],
    [
        40.0,
        0.6943,
        60,
        "C",
        15,
        0.0
    ],
    [
        40.7143,
        0.6943,
        60,
        "C",
        15,
        1.0
    ],
    [
        41.4286,
        0.6943,
        62,
        "C",
        15,
        2.0
    ],
    [
        42.1429,
        0.6943,
        64,
        "C",
        15,
        3.0
    ],
    [
        42.8571,
        1.0514,
        62,
        "G7",
        16,
        0.0
    ],
    [
        43.9286,
        0.3371,
        60,
        "G7",
        16,
        1.5
    ],
    [
        44.2857,
        1.4086,
        60,
        "C",
        16,
        2.0
    ]
];

function buildOdeToJoyUkuleleDemo() {
    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: "ukulele",
        soundfontUrl: null,
        bandStemUrl: "audio_backing/demos/demo_uku_ode_to_joy_band.m4a",
        vocalStemUrl: null,
        audioOffsetSec: 0.0,
        bandGain: 0.88,
        vocalGain: 0.0,
        bandEvents: []
    };
    const beatGrid = buildBeatGrid(ODE_CHORDS.length, ODE_BPM, 4, 0.0);

    // Part 1: Absolute-Beginner 5-Note Melody (frets 0..3 ONLY: C4, D4, E4, F4, G4!)
    const rawSolo = ODE_MELODY.map(([t, dur, midi, sym]) => ({
        pitch: midi,
        time: t,
        duration: Math.max(MIN_DUR, dur),
        chordSymbol: sym,
        playStyle: "melody"
    }));
    const p1Notes = arrangeUkuMelody(rawSolo, {
        autoOctaveShift: false,
        lane: "melody",
        hand: "right",
        playStyle: "melody"
    });

    // Part 2: Level 1 Beginner Half-Note Down-Strums (ONLY C & G7!)
    const p2Pattern = clonePatternMeta("ode_to_joy_half_44");
    const p2Notes = buildFrettedStrumNotes("ukulele", ODE_CHORDS, ODE_BPM, 4, "ode_to_joy_half_44", {
        cadenceSplitLastBar: true
    });

    // Part 3: Combined — Beat-1 Chord Strums + 5-Note Melody Fills (0 collisions, 0 overlaps)
    const p3Pattern = clonePatternMeta("ode_to_joy_anchor_44");
    const p3Strums = buildFrettedStrumNotes("ukulele", ODE_CHORDS, ODE_BPM, 4, "ode_to_joy_anchor_44", {
        cadenceSplitLastBar: true
    });
    const p3Notes = resolveUkuCollisions(p1Notes, p3Strums, {
        omitMelodyOnStrumBeat: true,
        clampStrumDurations: true
    }).notes;

    const baseSongMeta = {
        artist: "Ludwig van Beethoven (Public Domain)",
        bpm: ODE_BPM,
        beatsPerMeasure: 4,
        timeSignature: [4, 4],
        keySignature: "C",
        instrument: "ukulele",
        tuning: "G4-C4-E4-A4",
        maxFret: 12,
        backingStyle: "classical_ballad",
        chords: [...ODE_CHORDS],
        beatGrid,
        lyrics: [],
        backingConfig
    };

    return {
        id: "demo_uku_ode_to_joy",
        isDemo: true,
        isInstrumental: true,
        instrument: "ukulele",
        level: 1,
        order: 2,
        title: "Ode to Joy",
        artist: "Ludwig van Beethoven",
        genre: "Classical Instrumental",
        language: "Instrumental",
        languageCode: null,
        chordSummary: "Only 2 Chords: C · G7",
        sourceBadge: "Stereo Chamber Ensemble",
        planMode: "two_stem_audio",
        bleedBadge: "0% Ukulele Bleed",
        licenseNote: "Public Domain · $0 Open",
        description: "The world's friendliest first melody — frets 0–3 and only 2 open chords (C & G7) over a warm stereo chamber backing.",
        modeFocus: "both",
        skills: ["Frets 0–3 5-Note Tab", "2-Chord C & G7 Switches", "Beat-1 Chord + Melody"],
        parts: [
            {
                id: "demo_uku_ode_to_joy_p1",
                lessonId: "demo_uku_ode_to_joy",
                instrument: "ukulele",
                level: 1,
                partNumber: 1,
                title: "Ode to Joy — Solo",
                shortLabel: "1. Solo",
                subtitle: "Super easy frets 0–3 iconic 5-note melody tab",
                partType: "solo",
                playStyle: "melody",
                defaultTempoMultiplier: 0.90,
                targetHands: { left: false, right: true },
                xpReward: 65,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_uku_ode_to_joy_p1",
                    title: "Ode to Joy (Solo)",
                    defaultTempoMultiplier: 0.90,
                    playStyle: "melody",
                    notes: p1Notes
                }
            },
            {
                id: "demo_uku_ode_to_joy_p2",
                lessonId: "demo_uku_ode_to_joy",
                instrument: "ukulele",
                level: 1,
                partNumber: 2,
                title: "Ode to Joy — Chords",
                shortLabel: "2. Chords",
                subtitle: "Easy half-note C & G7 down-strums with warm chamber strings",
                partType: "chords",
                playStyle: "strum",
                strumPattern: p2Pattern,
                defaultTempoMultiplier: 0.95,
                targetHands: { left: true, right: false },
                xpReward: 75,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_uku_ode_to_joy_p2",
                    title: "Ode to Joy (Chords)",
                    defaultTempoMultiplier: 0.95,
                    playStyle: "strum",
                    strumPattern: p2Pattern,
                    notes: p2Notes
                }
            },
            {
                id: "demo_uku_ode_to_joy_p3",
                lessonId: "demo_uku_ode_to_joy",
                instrument: "ukulele",
                level: 1,
                partNumber: 3,
                title: "Ode to Joy — Combined",
                shortLabel: "3. Combined",
                subtitle: "Beat-1 chord strums interleaved cleanly with Beethoven's melody",
                partType: "combined",
                playStyle: "combined",
                strumPattern: p3Pattern,
                defaultTempoMultiplier: 1.0,
                targetHands: { left: true, right: true },
                xpReward: 90,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_uku_ode_to_joy_p3",
                    title: "Ode to Joy (Combined)",
                    defaultTempoMultiplier: 1.0,
                    playStyle: "combined",
                    strumPattern: p3Pattern,
                    notes: p3Notes
                }
            }
        ]
    };
}

/* ============================================================================
   GUITAR DEMO 1: "HOUSE OF THE RISING SUN" (Lv 3 · 76 BPM · 6/8 · Am · EN Lyrical)
   Verified Master Score: 17 bars · 45 exact melody notes · Am–C–D–F–E7
   ============================================================================ */

const RISING_SUN_BPM = 76.0;
const RISING_SUN_CHORDS = [
    "Am",
    "Am",
    "C",
    "D",
    "F",
    "Am",
    "C",
    "E7",
    "E7",
    "Am",
    "C",
    "D",
    "F",
    "Am",
    "E7",
    "Am",
    "Am"
];
const RISING_SUN_MELODY = [
    [
        1.1842,
        0.3747,
        57,
        "Am",
        1,
        1.5
    ],
    [
        1.5789,
        0.3747,
        57,
        "Am",
        1,
        2.0
    ],
    [
        1.9737,
        0.3747,
        59,
        "Am",
        1,
        2.5
    ],
    [
        2.3684,
        1.1642,
        60,
        "Am",
        2,
        0.0
    ],
    [
        3.5526,
        0.3747,
        60,
        "Am",
        2,
        1.5
    ],
    [
        3.9474,
        0.3747,
        59,
        "Am",
        2,
        2.0
    ],
    [
        4.3421,
        0.3747,
        60,
        "Am",
        2,
        2.5
    ],
    [
        4.7368,
        1.5589,
        64,
        "C",
        3,
        0.0
    ],
    [
        6.7105,
        0.3747,
        64,
        "C",
        3,
        2.5
    ],
    [
        7.1053,
        1.1642,
        66,
        "D",
        4,
        0.0
    ],
    [
        8.2895,
        0.3747,
        62,
        "D",
        4,
        1.5
    ],
    [
        8.6842,
        0.3747,
        64,
        "D",
        4,
        2.0
    ],
    [
        9.0789,
        0.3747,
        62,
        "D",
        4,
        2.5
    ],
    [
        9.4737,
        1.1642,
        60,
        "F",
        5,
        0.0
    ],
    [
        10.6579,
        0.3747,
        57,
        "F",
        5,
        1.5
    ],
    [
        11.0526,
        0.3747,
        60,
        "F",
        5,
        2.0
    ],
    [
        11.4474,
        0.3747,
        62,
        "F",
        5,
        2.5
    ],
    [
        11.8421,
        0.7695,
        64,
        "Am",
        6,
        0.0
    ],
    [
        12.6316,
        0.3747,
        64,
        "Am",
        6,
        1.0
    ],
    [
        13.0263,
        0.3747,
        62,
        "Am",
        6,
        1.5
    ],
    [
        13.4211,
        0.3747,
        60,
        "Am",
        6,
        2.0
    ],
    [
        13.8158,
        0.3747,
        62,
        "Am",
        6,
        2.5
    ],
    [
        14.2105,
        0.7695,
        64,
        "C",
        7,
        0.0
    ],
    [
        15.0,
        0.3747,
        60,
        "C",
        7,
        1.0
    ],
    [
        15.3947,
        0.7695,
        60,
        "C",
        7,
        1.5
    ],
    [
        16.5789,
        2.3484,
        59,
        "E7",
        8,
        0.0
    ],
    [
        20.5263,
        0.3747,
        64,
        "E7",
        9,
        2.0
    ],
    [
        20.9211,
        0.3747,
        67,
        "E7",
        9,
        2.5
    ],
    [
        21.3158,
        1.1642,
        69,
        "Am",
        10,
        0.0
    ],
    [
        22.5,
        0.3747,
        67,
        "Am",
        10,
        1.5
    ],
    [
        22.8947,
        0.7695,
        64,
        "Am",
        10,
        2.0
    ],
    [
        23.6842,
        1.5589,
        64,
        "C",
        11,
        0.0
    ],
    [
        25.6579,
        0.3747,
        62,
        "C",
        11,
        2.5
    ],
    [
        26.0526,
        1.1642,
        66,
        "D",
        12,
        0.0
    ],
    [
        27.2368,
        0.3747,
        62,
        "D",
        12,
        1.5
    ],
    [
        27.6316,
        0.7695,
        62,
        "D",
        12,
        2.0
    ],
    [
        28.4211,
        1.1642,
        60,
        "F",
        13,
        0.0
    ],
    [
        29.6053,
        0.7695,
        57,
        "F",
        13,
        1.5
    ],
    [
        30.3947,
        0.3747,
        57,
        "F",
        13,
        2.5
    ],
    [
        30.7895,
        0.7695,
        60,
        "Am",
        14,
        0.0
    ],
    [
        31.5789,
        0.7695,
        60,
        "Am",
        14,
        1.0
    ],
    [
        32.3684,
        0.7695,
        57,
        "Am",
        14,
        2.0
    ],
    [
        33.1579,
        1.1642,
        59,
        "E7",
        15,
        0.0
    ],
    [
        34.3421,
        1.1642,
        56,
        "E7",
        15,
        1.5
    ],
    [
        35.5263,
        2.3484,
        57,
        "Am",
        16,
        0.0
    ]
];
const RISING_SUN_LYRICS = [
    {
        "time": 1.1,
        "endTime": 6.55,
        "text": "There is a house in New Orleans",
        "lang": "en",
        "translation": ""
    },
    {
        "time": 10.5,
        "endTime": 17.6,
        "text": "They call the Rising Sun",
        "lang": "en",
        "translation": ""
    },
    {
        "time": 25.5,
        "endTime": 29.0,
        "text": "Oh God, I know I'm one",
        "lang": "en",
        "translation": ""
    },
    {
        "time": 30.4,
        "endTime": 34.8,
        "text": "Yes I know, yes I'm one",
        "lang": "en",
        "translation": ""
    }
];

function buildRisingSunGuitarDemo() {
    const beatSec = 60.0 / RISING_SUN_BPM;
    const barSec = 3 * beatSec;
    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: "guitar",
        soundfontUrl: null,
        bandStemUrl: "audio_backing/demos/demo_gtr_rising_sun_band.m4a",
        vocalStemUrl: "audio_backing/demos/demo_gtr_rising_sun_vocal.m4a",
        audioOffsetSec: 0.0,
        bandGain: 0.85,
        vocalGain: 0.90,
        bandEvents: []
    };
    const beatGrid = buildBeatGrid(RISING_SUN_CHORDS.length, RISING_SUN_BPM, 3, 0.0);

    // Part 1: Verified Low-Fret Soulful Melody Tab (exact JSON timestamps & pitches, frets 0..5!)
    const rawSolo = RISING_SUN_MELODY.map(([t, dur, midi, sym]) => ({
        pitch: midi,
        time: t,
        duration: Math.max(MIN_DUR, dur),
        chordSymbol: sym,
        playStyle: "melody"
    }));
    const p1Notes = arrangeGtrMelody(rawSolo, {
        autoOctaveShift: false,
        lane: "melody",
        hand: "right",
        playStyle: "melody"
    });

    // Part 2: Beginner 6/8 Open-Chord Strum Bricks respecting Guitar muted-bass (Am/C/D/F/E7)
    const p2Pattern = clonePatternMeta("rising_sun_68");
    const p2Notes = buildFrettedStrumNotes("guitar", RISING_SUN_CHORDS, RISING_SUN_BPM, 3, "rising_sun_68", {
        cadenceWholeLastBar: true,
        finalBarBeats: 2.85
    });

    // Part 3: Combined — 6/8 Downbeat Chord Strums + Signature Open-Chord Arpeggio Fills + Exact Melody
    const p3Pattern = clonePatternMeta("rising_sun_anchor_68");
    const p3Strums = buildFrettedStrumNotes("guitar", RISING_SUN_CHORDS, RISING_SUN_BPM, 3, "rising_sun_anchor_68", {
        cadenceWholeLastBar: true,
        finalBarBeats: 2.85
    });

    // Signature 6/8 open-chord arpeggio fills strictly on vocal rest beats (never colliding with melody or strums)
    const eighthDur = r4(0.5 * beatSec - ARTICULATION_GAP);
    const risingSunArpFills = [
        // Bar 1 intro (Am, beats 0.5 & 1.0 before vocal pickup at beat 1.5): D3(f2)=E3 -> G3(f2)=A3
        makeGuitarTabNote(3, 2, 0 * barSec + 0.5 * beatSec, eighthDur, { finger: 2, lane: "chords", playStyle: "arpeggio", chordSymbol: "Am" }),
        makeGuitarTabNote(2, 2, 0 * barSec + 1.0 * beatSec, eighthDur, { finger: 3, lane: "chords", playStyle: "arpeggio", chordSymbol: "Am" }),
        // Bar 9 rest (E7, beats 0.5, 1.0, 1.5 before vocal pickup at beat 2.0): G3(f1)=G#3 -> B3(f0)=B3 -> E4(f0)=E4
        makeGuitarTabNote(2, 1, 8 * barSec + 0.5 * beatSec, eighthDur, { finger: 1, lane: "chords", playStyle: "arpeggio", chordSymbol: "E7" }),
        makeGuitarTabNote(1, 0, 8 * barSec + 1.0 * beatSec, eighthDur, { finger: 0, lane: "chords", playStyle: "arpeggio", chordSymbol: "E7" }),
        makeGuitarTabNote(0, 0, 8 * barSec + 1.5 * beatSec, eighthDur, { finger: 0, lane: "chords", playStyle: "arpeggio", chordSymbol: "E7" }),
        // Bar 16 outro roll (Am, beats 1.5, 2.0, 2.5 after final "one." settles): G3(f2)=A3 -> B3(f1)=C4 -> E4(f0)=E4
        makeGuitarTabNote(2, 2, 15 * barSec + 1.5 * beatSec, eighthDur, { finger: 3, lane: "chords", playStyle: "arpeggio", chordSymbol: "Am" }),
        makeGuitarTabNote(1, 1, 15 * barSec + 2.0 * beatSec, eighthDur, { finger: 1, lane: "chords", playStyle: "arpeggio", chordSymbol: "Am" }),
        makeGuitarTabNote(0, 0, 15 * barSec + 2.5 * beatSec, eighthDur, { finger: 0, lane: "chords", playStyle: "arpeggio", chordSymbol: "Am" })
    ];
    const p3Plucks = [...p1Notes, ...risingSunArpFills].sort((a, b) => (a.time - b.time) || (a.string - b.string));
    const p3Notes = resolveGtrCollisions(p3Plucks, p3Strums, {
        omitMelodyOnStrumBeat: true,
        clampStrumDurations: true
    }).notes;

    const baseSongMeta = {
        artist: "Traditional Folk Ballad (Public Domain)",
        bpm: RISING_SUN_BPM,
        beatsPerMeasure: 3,
        timeSignature: [6, 8],
        keySignature: "Am",
        instrument: "guitar",
        tuning: "E2-A2-D3-G3-B3-E4",
        maxFret: 12,
        backingStyle: "acoustic_pop",
        chords: [...RISING_SUN_CHORDS],
        beatGrid,
        lyrics: RISING_SUN_LYRICS.map((l) => ({ ...l })),
        backingConfig
    };

    return {
        id: "demo_gtr_rising_sun",
        isDemo: true,
        isInstrumental: false,
        instrument: "guitar",
        level: 3,
        order: 1,
        title: "House of the Rising Sun",
        artist: "Traditional Folk Ballad",
        genre: "Soulful Folk Classic",
        language: "English",
        languageCode: "EN",
        chordSummary: "Am · C · D · F · E7",
        sourceBadge: "2-Stem Organic Band + Vocal",
        planMode: "two_stem_audio",
        bleedBadge: "0% Guitar Bleed",
        licenseNote: "Public Domain · $0 Open",
        description: "Iconic 6/8 folk ballad with Am–C–D–F–E7 open chords, low-fret melody tab & soulful synced vocals — zero guitar bleed.",
        modeFocus: "both",
        skills: ["Frets 0–5 Soulful Lead", "6/8 Muted-Bass Strumming", "6/8 Arpeggio + Melody"],
        parts: [
            {
                id: "demo_gtr_rising_sun_p1",
                lessonId: "demo_gtr_rising_sun",
                instrument: "guitar",
                level: 3,
                partNumber: 1,
                title: "House of the Rising Sun — Solo",
                shortLabel: "1. Solo",
                subtitle: "Clean low-fret (0–5) soulful melody tab in A minor",
                partType: "solo",
                playStyle: "melody",
                defaultTempoMultiplier: 0.85,
                targetHands: { left: false, right: true },
                xpReward: 75,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_gtr_rising_sun_p1",
                    title: "House of the Rising Sun (Solo)",
                    defaultTempoMultiplier: 0.85,
                    playStyle: "melody",
                    notes: p1Notes
                }
            },
            {
                id: "demo_gtr_rising_sun_p2",
                lessonId: "demo_gtr_rising_sun",
                instrument: "guitar",
                level: 3,
                partNumber: 2,
                title: "House of the Rising Sun — Chords",
                shortLabel: "2. Chords",
                subtitle: "6/8 Am–C–D–F–E7 strum bricks honoring muted bass strings",
                partType: "chords",
                playStyle: "strum",
                strumPattern: p2Pattern,
                defaultTempoMultiplier: 0.90,
                targetHands: { left: true, right: false },
                xpReward: 85,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_gtr_rising_sun_p2",
                    title: "House of the Rising Sun (Chords)",
                    defaultTempoMultiplier: 0.90,
                    playStyle: "strum",
                    strumPattern: p2Pattern,
                    notes: p2Notes
                }
            },
            {
                id: "demo_gtr_rising_sun_p3",
                lessonId: "demo_gtr_rising_sun",
                instrument: "guitar",
                level: 3,
                partNumber: 3,
                title: "House of the Rising Sun — Combined",
                shortLabel: "3. Combined",
                subtitle: "Signature 6/8 chord strums, open-chord arpeggios & melody",
                partType: "combined",
                playStyle: "combined",
                strumPattern: p3Pattern,
                defaultTempoMultiplier: 1.0,
                targetHands: { left: true, right: true },
                xpReward: 100,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_gtr_rising_sun_p3",
                    title: "House of the Rising Sun (Combined)",
                    defaultTempoMultiplier: 1.0,
                    playStyle: "combined",
                    strumPattern: p3Pattern,
                    notes: p3Notes
                }
            }
        ]
    };
}

/* ============================================================================
   GUITAR DEMO 2: "SPANISH ROMANCE (ROMANZA)" (Lv 3 · 74 BPM · 3/4 · Em · Instrumental)
   Verified Master Score: 16 bars · 44 exact top-string E4 melody notes · Em–Am–B7
   ============================================================================ */

const ROMANZA_BPM = 74.0;
const ROMANZA_CHORDS = [
    "Em",
    "Em",
    "Em",
    "Em",
    "Em",
    "Em",
    "Am",
    "Am",
    "B7",
    "B7",
    "Em",
    "Em",
    "B7",
    "B7",
    "Em",
    "Em"
];
const ROMANZA_MELODY = [
    [
        0.0,
        0.7908,
        71,
        "Em",
        1,
        0.0
    ],
    [
        0.8108,
        0.7908,
        71,
        "Em",
        1,
        1.0
    ],
    [
        1.6216,
        0.7908,
        71,
        "Em",
        1,
        2.0
    ],
    [
        2.4324,
        0.7908,
        71,
        "Em",
        2,
        0.0
    ],
    [
        3.2432,
        0.7908,
        69,
        "Em",
        2,
        1.0
    ],
    [
        4.0541,
        0.7908,
        67,
        "Em",
        2,
        2.0
    ],
    [
        4.8649,
        0.7908,
        67,
        "Em",
        3,
        0.0
    ],
    [
        5.6757,
        0.7908,
        66,
        "Em",
        3,
        1.0
    ],
    [
        6.4865,
        0.7908,
        64,
        "Em",
        3,
        2.0
    ],
    [
        7.2973,
        0.7908,
        64,
        "Em",
        4,
        0.0
    ],
    [
        8.1081,
        0.7908,
        67,
        "Em",
        4,
        1.0
    ],
    [
        8.9189,
        0.7908,
        71,
        "Em",
        4,
        2.0
    ],
    [
        9.7297,
        0.7908,
        76,
        "Em",
        5,
        0.0
    ],
    [
        10.5405,
        0.7908,
        76,
        "Em",
        5,
        1.0
    ],
    [
        11.3514,
        0.7908,
        76,
        "Em",
        5,
        2.0
    ],
    [
        12.1622,
        0.7908,
        76,
        "Em",
        6,
        0.0
    ],
    [
        12.973,
        0.7908,
        74,
        "Em",
        6,
        1.0
    ],
    [
        13.7838,
        0.7908,
        72,
        "Em",
        6,
        2.0
    ],
    [
        14.5946,
        0.7908,
        72,
        "Am",
        7,
        0.0
    ],
    [
        15.4054,
        0.7908,
        71,
        "Am",
        7,
        1.0
    ],
    [
        16.2162,
        0.7908,
        69,
        "Am",
        7,
        2.0
    ],
    [
        17.027,
        0.7908,
        69,
        "Am",
        8,
        0.0
    ],
    [
        17.8378,
        0.7908,
        71,
        "Am",
        8,
        1.0
    ],
    [
        18.6486,
        0.7908,
        72,
        "Am",
        8,
        2.0
    ],
    [
        19.4595,
        0.7908,
        71,
        "B7",
        9,
        0.0
    ],
    [
        20.2703,
        0.7908,
        72,
        "B7",
        9,
        1.0
    ],
    [
        21.0811,
        0.7908,
        71,
        "B7",
        9,
        2.0
    ],
    [
        21.8919,
        0.7908,
        69,
        "B7",
        10,
        0.0
    ],
    [
        22.7027,
        0.7908,
        67,
        "B7",
        10,
        1.0
    ],
    [
        23.5135,
        0.7908,
        66,
        "B7",
        10,
        2.0
    ],
    [
        24.3243,
        0.7908,
        67,
        "Em",
        11,
        0.0
    ],
    [
        25.1351,
        0.7908,
        67,
        "Em",
        11,
        1.0
    ],
    [
        25.9459,
        0.7908,
        67,
        "Em",
        11,
        2.0
    ],
    [
        26.7568,
        0.7908,
        67,
        "Em",
        12,
        0.0
    ],
    [
        27.5676,
        0.7908,
        66,
        "Em",
        12,
        1.0
    ],
    [
        28.3784,
        0.7908,
        64,
        "Em",
        12,
        2.0
    ],
    [
        29.1892,
        0.7908,
        66,
        "B7",
        13,
        0.0
    ],
    [
        30.0,
        0.7908,
        66,
        "B7",
        13,
        1.0
    ],
    [
        30.8108,
        0.7908,
        66,
        "B7",
        13,
        2.0
    ],
    [
        31.6216,
        0.7908,
        66,
        "B7",
        14,
        0.0
    ],
    [
        32.4324,
        0.7908,
        67,
        "B7",
        14,
        1.0
    ],
    [
        33.2432,
        0.7908,
        66,
        "B7",
        14,
        2.0
    ],
    [
        34.0541,
        2.4124,
        64,
        "Em",
        15,
        0.0
    ],
    [
        36.4865,
        2.4124,
        64,
        "Em",
        16,
        0.0
    ]
];

function romanzaTopStringFinger(fret) {
    if (fret <= 0) return 0;
    if (fret <= 2) return 1;
    if (fret <= 3) return 2;
    if (fret <= 5) return 1;
    if (fret <= 7) return 1;
    if (fret <= 8) return 2;
    if (fret <= 10) return 3;
    return 4;
}

function buildSpanishRomanceGuitarDemo() {
    const beatSec = 60.0 / ROMANZA_BPM;
    const barSec = 3 * beatSec;
    const tripletSec = beatSec / 3.0;
    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: "guitar",
        soundfontUrl: null,
        bandStemUrl: "audio_backing/demos/demo_gtr_spanish_romance_band.m4a",
        vocalStemUrl: null,
        audioOffsetSec: 0.0,
        bandGain: 0.88,
        vocalGain: 0.0,
        bandEvents: []
    };
    const beatGrid = buildBeatGrid(ROMANZA_CHORDS.length, ROMANZA_BPM, 3, 0.0);

    // Part 1: Iconic top-string (High E4, string 0) lyrical melody tab (100% authentic Romanza!)
    const p1Notes = ROMANZA_MELODY.map(([t, dur, midi, sym]) => {
        const fret = midi - GUITAR_STRINGS[0].openMidi; // 64..76 -> frets 0..12 on High E4!
        return makeGuitarTabNote(0, fret, t, Math.max(MIN_DUR, dur), {
            finger: romanzaTopStringFinger(fret),
            lane: "melody",
            playStyle: "melody",
            chordSymbol: sym
        });
    });

    // Part 2: Gentle 3/4 Em – Am – B7 downbeat strum bricks
    const p2Pattern = clonePatternMeta("romanza_waltz_34");
    const p2Notes = buildFrettedStrumNotes("guitar", ROMANZA_CHORDS, ROMANZA_BPM, 3, "romanza_waltz_34", {
        cadenceWholeLastBar: true,
        finalBarBeats: 2.90
    });

    // Part 3: Signature authentic 3/4 Triplet Arpeggio (p-a-m-i) — 0 collisions, 0 strum+pluck overlaps!
    const p3Pattern = clonePatternMeta("romanza_triplet_arp");
    const p3Notes = [];
    const melodyByBarBeat = new Map();
    for (const [t, dur, midi, sym, bar, beat] of ROMANZA_MELODY) {
        melodyByBarBeat.set(`${bar}_${Math.round(beat)}`, { t, dur, midi, sym });
    }

    // Per-bar authentic Romanza bass + inner-voice string/fret map (all exact chord tones, ergonomic spans)
    function romanzaBarVoices(barNum, chordSym) {
        if (chordSym === "Am") {
            // Bars 7–8 (melody C5-B4-A4-B4-C5 on frets 5–8): open A2 bass + 5th-fret Am inner voices (E4, C4)
            return {
                bass: { str: 4, fret: 0, finger: 0 },
                mid:  { str: 1, fret: 5, finger: 1 }, // E4 (64)
                low:  { str: 2, fret: 5, finger: 1 }  // C4 (60)
            };
        }
        if (chordSym === "B7") {
            if (barNum === 9) {
                // Bar 9 (melody B4-C5-B4 on frets 7–8): classic 7th-fret B7 half-barre (B2, F#4, D#4)
                return {
                    bass: { str: 5, fret: 7, finger: 1 }, // B2 (47)
                    mid:  { str: 1, fret: 7, finger: 1 }, // F#4 (66)
                    low:  { str: 2, fret: 8, finger: 2 }  // D#4 (63)
                };
            }
            // Bars 10, 13–14 (melody frets 2–5): open-position B7 inner voices (B2, open B3, A3)
            return {
                bass: { str: 4, fret: 2, finger: 2 }, // B2 (47)
                mid:  { str: 1, fret: 0, finger: 0 }, // B3 (59)
                low:  { str: 2, fret: 2, finger: 3 }  // A3 (57)
            };
        }
        // Em bars (1–6, 11–12, 15–16): classic open E2 bass + open B3 & open G3 inner triplet strings!
        return {
            bass: { str: 5, fret: 0, finger: 0 }, // E2 (40)
            mid:  { str: 1, fret: 0, finger: 0 }, // B3 (59)
            low:  { str: 2, fret: 0, finger: 0 }  // G3 (55)
        };
    }

    const arpDur = r4(Math.max(MIN_DUR, tripletSec - 0.02));
    for (let barIdx = 0; barIdx < ROMANZA_CHORDS.length; barIdx++) {
        const barNum = barIdx + 1;
        const sym = ROMANZA_CHORDS[barIdx];
        const mStart = barIdx * barSec;
        const voices = romanzaBarVoices(barNum, sym);

        // Beat 1 thumb bass root (sustained cleanly across the bar)
        p3Notes.push(makeGuitarTabNote(voices.bass.str, voices.bass.fret, mStart, r4(barSec - 0.08), {
            finger: voices.bass.finger,
            lane: "chords",
            playStyle: "arpeggio",
            chordSymbol: sym
        }));

        if (barNum === 16) {
            // Final peaceful Em cadence: open E2 bass (above) + open G3, B3, E4 ringing together (all different strings)
            const mel16 = melodyByBarBeat.get("16_0");
            const endDur = r4(barSec - 0.08);
            p3Notes.push(makeGuitarTabNote(2, 0, mStart, endDur, { finger: 0, lane: "chords", playStyle: "arpeggio", chordSymbol: sym }));
            p3Notes.push(makeGuitarTabNote(1, 0, mStart, endDur, { finger: 0, lane: "chords", playStyle: "arpeggio", chordSymbol: sym }));
            p3Notes.push(makeGuitarTabNote(0, 0, mel16 ? mel16.t : mStart, mel16 ? mel16.dur : endDur, { finger: 0, lane: "melody", playStyle: "arpeggio", chordSymbol: sym }));
            continue;
        }

        // Triplet arpeggio across all 3 beats of the 3/4 bar: (a melody on beat) -> (m string 1 at +1/3) -> (i string 2 at +2/3)
        for (let b = 0; b < 3; b++) {
            const beatT = mStart + b * beatSec;
            const mel = melodyByBarBeat.get(`${barNum}_${b}`);
            if (mel) {
                const fret = mel.midi - GUITAR_STRINGS[0].openMidi;
                p3Notes.push(makeGuitarTabNote(0, fret, mel.t, Math.max(MIN_DUR, mel.dur), {
                    finger: romanzaTopStringFinger(fret),
                    lane: "melody",
                    playStyle: "arpeggio",
                    chordSymbol: sym
                }));
            }
            // Inner voice m (+1/3 beat) & i (+2/3 beat)
            p3Notes.push(makeGuitarTabNote(voices.mid.str, voices.mid.fret, beatT + tripletSec, arpDur, {
                finger: voices.mid.finger,
                lane: "chords",
                playStyle: "arpeggio",
                chordSymbol: sym
            }));
            p3Notes.push(makeGuitarTabNote(voices.low.str, voices.low.fret, beatT + 2 * tripletSec, arpDur, {
                finger: voices.low.finger,
                lane: "chords",
                playStyle: "arpeggio",
                chordSymbol: sym
            }));
        }
    }
    p3Notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));

    const baseSongMeta = {
        artist: "Anonymous 19th c. (Public Domain)",
        bpm: ROMANZA_BPM,
        beatsPerMeasure: 3,
        timeSignature: [3, 4],
        keySignature: "Em",
        instrument: "guitar",
        tuning: "E2-A2-D3-G3-B3-E4",
        maxFret: 12,
        backingStyle: "classical_ballad",
        chords: [...ROMANZA_CHORDS],
        beatGrid,
        lyrics: [],
        backingConfig
    };

    return {
        id: "demo_gtr_spanish_romance",
        isDemo: true,
        isInstrumental: true,
        instrument: "guitar",
        level: 3,
        order: 2,
        title: "Spanish Romance (Romanza)",
        artist: "Anonymous (19th c.)",
        genre: "Classical Instrumental",
        language: "Instrumental",
        languageCode: null,
        chordSummary: "3 Chords: Em · Am · B7",
        sourceBadge: "Stereo Chamber Ensemble",
        planMode: "two_stem_audio",
        bleedBadge: "0% Guitar Bleed",
        licenseNote: "Public Domain · $0 Open",
        description: "The most famous classical acoustic guitar melody — top-string E4 lead & signature 3/4 triplet arpeggio over warm stereo cello & strings.",
        modeFocus: "both",
        skills: ["Top-String E4 Melody", "3/4 Em–Am–B7 Chords", "p-a-m-i Triplet Arpeggio"],
        parts: [
            {
                id: "demo_gtr_spanish_romance_p1",
                lessonId: "demo_gtr_spanish_romance",
                instrument: "guitar",
                level: 3,
                partNumber: 1,
                title: "Spanish Romance — Solo",
                shortLabel: "1. Solo",
                subtitle: "Iconic high-E4 single-string lyrical melody tab",
                partType: "solo",
                playStyle: "melody",
                defaultTempoMultiplier: 0.85,
                targetHands: { left: false, right: true },
                xpReward: 75,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_gtr_spanish_romance_p1",
                    title: "Spanish Romance (Solo)",
                    defaultTempoMultiplier: 0.85,
                    playStyle: "melody",
                    notes: p1Notes
                }
            },
            {
                id: "demo_gtr_spanish_romance_p2",
                lessonId: "demo_gtr_spanish_romance",
                instrument: "guitar",
                level: 3,
                partNumber: 2,
                title: "Spanish Romance — Chords",
                shortLabel: "2. Chords",
                subtitle: "Gentle 3/4 Em–Am–B7 downbeat chord strums with chamber strings",
                partType: "chords",
                playStyle: "strum",
                strumPattern: p2Pattern,
                defaultTempoMultiplier: 0.90,
                targetHands: { left: true, right: false },
                xpReward: 85,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_gtr_spanish_romance_p2",
                    title: "Spanish Romance (Chords)",
                    defaultTempoMultiplier: 0.90,
                    playStyle: "strum",
                    strumPattern: p2Pattern,
                    notes: p2Notes
                }
            },
            {
                id: "demo_gtr_spanish_romance_p3",
                lessonId: "demo_gtr_spanish_romance",
                instrument: "guitar",
                level: 3,
                partNumber: 3,
                title: "Spanish Romance — Combined",
                shortLabel: "3. Combined",
                subtitle: "Signature 3/4 p-a-m-i triplet arpeggio with zero collisions",
                partType: "combined",
                playStyle: "arpeggio",
                strumPattern: p3Pattern,
                defaultTempoMultiplier: 1.0,
                targetHands: { left: true, right: true },
                xpReward: 105,
                song: {
                    ...baseSongMeta,
                    id: "song_demo_gtr_spanish_romance_p3",
                    title: "Spanish Romance (Combined)",
                    defaultTempoMultiplier: 1.0,
                    playStyle: "arpeggio",
                    strumPattern: p3Pattern,
                    notes: p3Notes
                }
            }
        ]
    };
}

/* ============================================================================
   Catalog Build & O(1) Lookup Helpers
   ============================================================================ */

const PIANO_DEMOS = [
    buildAmazingGracePianoDemo(),
    buildCanonInDPianoDemo()
];

const UKULELE_DEMOS = [
    buildLaBambaUkuleleDemo(),
    buildOdeToJoyUkuleleDemo()
];

const GUITAR_DEMOS = [
    buildRisingSunGuitarDemo(),
    buildSpanishRomanceGuitarDemo()
];

export const DEMO_SONGS_BY_INSTRUMENT = {
    piano: PIANO_DEMOS,
    ukulele: UKULELE_DEMOS,
    guitar: GUITAR_DEMOS
};

export const DEMO_SONGS_CATALOG = [
    ...PIANO_DEMOS,
    ...UKULELE_DEMOS,
    ...GUITAR_DEMOS
];

const DEMO_LESSON_BY_ID = new Map();
const DEMO_PART_ENTRY_BY_ID = new Map();
const DEMO_NEXT_PART_BY_ID = new Map();

for (const lesson of DEMO_SONGS_CATALOG) {
    DEMO_LESSON_BY_ID.set(lesson.id, lesson);
    const levelObj = {
        level: lesson.level,
        id: `demo_level_${lesson.level}`,
        title: `Level ${lesson.level} Famous Song Demo`
    };
    const parts = Array.isArray(lesson.parts) ? lesson.parts : [];
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const entry = {
            isDemo: true,
            instrument: lesson.instrument,
            level: levelObj,
            lesson,
            part
        };
        DEMO_PART_ENTRY_BY_ID.set(part.id, entry);
        if (i + 1 < parts.length) {
            DEMO_NEXT_PART_BY_ID.set(part.id, {
                isDemo: true,
                instrument: lesson.instrument,
                level: levelObj,
                lesson,
                part: parts[i + 1]
            });
        } else {
            DEMO_NEXT_PART_BY_ID.set(part.id, null);
        }
    }
}

/**
 * Returns the array of Famous Beginner Song Demo lessons for `"piano"`, `"ukulele"`, or `"guitar"`.
 * Returns `[]` for `"vocal"` (Hindustani Classical Vocal remains 100% untouched).
 */
export function getDemoSongsForInstrument(instrument) {
    const key = String(instrument || "").toLowerCase();
    return DEMO_SONGS_BY_INSTRUMENT[key] ? DEMO_SONGS_BY_INSTRUMENT[key] : [];
}

/**
 * Returns a Demo Lesson object by ID, or null if not found.
 */
export function getDemoLessonById(lessonId) {
    return DEMO_LESSON_BY_ID.get(String(lessonId || "")) || null;
}

/**
 * Returns `{ isDemo: true, instrument, level, lesson, part }` for a demo part ID, or null.
 */
export function getDemoPartById(partId) {
    return DEMO_PART_ENTRY_BY_ID.get(String(partId || "")) || null;
}

/**
 * Returns the next part entry (`p1 -> p2 -> p3 -> null`) within the same Demo Song.
 */
export function getNextDemoPart(partId) {
    return DEMO_NEXT_PART_BY_ID.get(String(partId || "")) || null;
}

/**
 * Returns true if `partId` belongs to one of the 18 Famous Song Demo parts.
 */
export function isDemoPartId(partId) {
    return DEMO_PART_ENTRY_BY_ID.has(String(partId || ""));
}
