/**
 * Real-Song Conservatory Curriculum — Levels 1 & 2 (Piano, Ukulele & Acoustic Guitar)
 *
 * 24 Verified Famous Beginner Real-Song Lessons · 72 Playable Parts (`Solo`, `Chords`, `Combined`)
 *   - 5 Lyrical + 3 Instrumental per instrument (62.5% Lyrical / 37.5% Instrumental)
 *   - Compiled directly from ear-verified canonical master score JSONs (`t = 0.000s`, `audioOffsetSec: 0.0`)
 *   - 100% 2026 Public Domain compositions + $0.00 strict-MIT audio stems (`audio_backing/l1_l2/*.m4a`)
 *   - Preserves exact legacy Level/Lesson/Part/Song IDs (`l1_1_p1..l2_4_p3`, `uku_l1_1_p1..uku_l2_4_p3`,
 *     `gtr_l1_1_p1..gtr_l2_4_p3`) while leaving Levels 3–9 and Hindustani Classical Vocal 100% untouched.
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

/* ============================================================================
   Beat-Anchored Beginner Strumming Patterns (Ukulele & Guitar Levels 1–2)
   Every off-beat up-strum follows an integer-beat down-strum (0 unanchored strums).
   ============================================================================ */

const L1_L2_STRUM_PATTERNS = {
    whole_44: {
        id: "whole_44",
        name: "Whole-Note Down",
        notation: "D - - -",
        description: "One resonant down-strum on beat 1 letting every chord ring clearly across the bar",
        beats: [
            { beat: 0, dur: 4.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 2.0, dir: "down" },
            { beat: 2.0, dur: 2.0, dir: "down" }
        ]
    },
    half_44: {
        id: "half_44",
        name: "Half-Note Pulse",
        notation: "D - D -",
        description: "Relaxed beginner down-strums on beats 1 and 3 for effortless chord transitions",
        beats: [
            { beat: 0, dur: 2.0, dir: "down" },
            { beat: 2.0, dur: 2.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 2.0, dir: "down" },
            { beat: 2.0, dur: 2.0, dir: "down" }
        ]
    },
    quarter_44: {
        id: "quarter_44",
        name: "Quarter-Note Drive",
        notation: "D D D D",
        description: "Steady even down-strums on every beat (1–2–3–4)",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "down" },
            { beat: 3.0, dur: 1.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "down" },
            { beat: 3.0, dur: 1.0, dir: "down" }
        ]
    },
    folk_du_44: {
        id: "folk_du_44",
        name: "Folk Down-Up",
        notation: "D - D - D - D U",
        description: "Steady down-strums on beats 1–4 with a gentle lifted up-strum on the '&' of beat 4",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "down" },
            { beat: 3.0, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2.0, dur: 1.0, dir: "down" },
            { beat: 3.0, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    la_bamba_44: {
        id: "la_bamba_44",
        name: "La Bamba Beginner Groove",
        notation: "D - D U | D - D U",
        description: "Upbeat Latin-folk groove — beat-anchored D - D U on every half-bar C, F, and G change",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2.0, dur: 1.0, dir: "down" },
            { beat: 3.0, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2.0, dur: 1.0, dir: "down" },
            { beat: 3.0, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    waltz_gentle_34: {
        id: "waltz_gentle_34",
        name: "Gentle 3/4 Waltz Sway",
        notation: "D - U",
        description: "Open 3/4 ballad sway letting beats 1–2 ring before a light beat-3 up-strum",
        beats: [
            { beat: 0, dur: 2.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "up" }
        ],
        splitBeats: [
            { beat: 0, dur: 2.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "up" }
        ]
    },
    waltz_34: {
        id: "waltz_34",
        name: "Waltz 3/4",
        notation: "D D U",
        description: "Graceful 3/4 waltz pulse: warm beat-1 down, steady beat-2 down, lifted beat-3 up",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "up" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "up" }
        ]
    },
    anchor_44: {
        id: "anchor_44",
        name: "Beat-1 Chord Anchor",
        notation: "D - - -",
        description: "Clean downbeat chord strums on every chord change framing the singing melody",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 2.0, dur: 1.0, dir: "down" }
        ]
    },
    anchor_34: {
        id: "anchor_34",
        name: "3/4 Downbeat Anchor",
        notation: "D - -",
        description: "Warm beat-1 chord strum framing the 3/4 melody line",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 1.0, dir: "down" }
        ]
    }
};

function clonePatternMeta(key) {
    const def = L1_L2_STRUM_PATTERNS[key] || L1_L2_STRUM_PATTERNS.half_44;
    return {
        id: def.id,
        name: def.name,
        notation: def.notation,
        description: def.description,
        beats: def.beats.map((b) => ({ ...b }))
    };
}

/* ============================================================================
   Ergonomic 61-Key Piano Beginner Voicings (Zero LH/RH Crossover)
   ============================================================================ */

const PIANO_VOICINGS = {
    C:  { root: [48], lh: [48, 55], rhShell: [60, 64],     rh: [60, 64, 67] },
    G7: { root: [43], lh: [43, 50], rhShell: [59, 65],     rh: [59, 62, 65] },
    G:  { root: [43], lh: [43, 50], rhShell: [62, 67],     rh: [62, 67, 71] },
    F:  { root: [41], lh: [41, 48], rhShell: [60, 65],     rh: [60, 65, 69] },
    D:  { root: [50], lh: [50, 57], rhShell: [62, 66],     rh: [62, 66, 69] },
    D7: { root: [50], lh: [50, 57], rhShell: [60, 66],     rh: [60, 66, 69] },
    Am: { root: [45], lh: [45, 52], rhShell: [60, 64],     rh: [60, 64, 69] },
    Dm: { root: [50], lh: [50, 57], rhShell: [62, 65],     rh: [62, 65, 69] },
    Em: { root: [40], lh: [40, 47], rhShell: [59, 64],     rh: [59, 64, 67] },
    E7: { root: [40], lh: [40, 47], rhShell: [56, 62],     rh: [56, 59, 64] },
    A7: { root: [45], lh: [45, 52], rhShell: [61, 67],     rh: [61, 64, 67] }
};

function getPianoVoicing(symbol) {
    return PIANO_VOICINGS[symbol] || PIANO_VOICINGS.C;
}

function buildPianoNotesFromEvents(events) {
    const raw = [];
    for (let i = 0; i < events.length; i++) {
        const [time, duration, hand, pitches, chordSymbol] = events[i];
        const t = r4(Math.max(0, time));
        const dur = r4(Math.max(MIN_DUR, duration));
        const clef = hand === "left" ? "bass" : "treble";
        const uniq = [...new Set(pitches.map((p) => Math.max(36, Math.min(96, Math.round(p)))))].sort((a, b) => a - b);
        for (let k = 0; k < uniq.length; k++) {
            const note = { pitch: uniq[k], time: t, duration: dur, clef, hand };
            if (chordSymbol) note.chordSymbol = chordSymbol;
            raw.push(note);
        }
    }
    return raw.sort((a, b) => (a.time - b.time) || (a.pitch - b.pitch));
}

function pickSafePianoLh(voicing, mode, minMelInWindow) {
    let lh = mode === "dyad" ? [...voicing.lh] : [...voicing.root];
    if (Number.isFinite(minMelInWindow)) {
        if (Math.max(...lh) >= minMelInWindow) {
            lh = [...voicing.root];
        }
        while (Math.max(...lh) >= minMelInWindow && Math.min(...lh) - 12 >= 36) {
            lh = lh.map((p) => p - 12);
        }
    }
    return lh;
}

function buildPianoLesson(spec) {
    const beatSec = 60.0 / spec.bpm;
    const lessonId = `l${spec.level}_lesson_${spec.order}`;
    const p1Id = `l${spec.level}_${spec.order}_p1`;
    const p2Id = `l${spec.level}_${spec.order}_p2`;
    const p3Id = `l${spec.level}_${spec.order}_p3`;

    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: "piano",
        soundfontUrl: null,
        bandStemUrl: spec.bandStemUrl,
        vocalStemUrl: spec.isInstrumental ? null : spec.vocalStemUrl,
        audioOffsetSec: 0.0,
        bandGain: spec.isInstrumental ? 0.88 : 0.85,
        vocalGain: spec.isInstrumental ? 0.0 : 0.90,
        bandEvents: []
    };

    const beatGrid = buildBeatGrid(spec.totalBars, spec.bpm, spec.beatsPerMeasure, 0.0);

    // Part 1: Exact verified RH melody
    const p1Events = spec.melodyEvents.map(([t, dur, midi, sym]) => [t, dur, "right", [midi], sym]);

    // Part 2: Beginner Chords (progressive from RH shells in L1.1-1.2 to two-hand triads in L1.3-L2.4)
    const p2Events = [];
    const chordMode = spec.pianoChordMode || "l2_ballad";
    const p2TwoHand = chordMode !== "l1_rh_shell";

    for (let i = 0; i < spec.chordEvents.length; i++) {
        const [t, cDur, cBeats, sym] = spec.chordEvents[i];
        const v = getPianoVoicing(sym);
        const isFinal = i === spec.chordEvents.length - 1;
        const holdDur = r4(Math.max(MIN_DUR, cDur - 0.08));

        if (chordMode === "l1_rh_shell") {
            if (isFinal || cBeats <= 2.1) {
                p2Events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                p2Events.push([t, r4(Math.max(MIN_DUR, 2.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                p2Events.push([r4(t + 2.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 2.0) * beatSec - ARTICULATION_GAP)), "right", v.rhShell, sym]);
            }
        } else if (chordMode === "l1_two_hand") {
            p2Events.push([t, holdDur, "left", v.root, sym]);
            p2Events.push([t, holdDur, "right", v.rh, sym]);
        } else if (chordMode === "l2_waltz") {
            p2Events.push([t, holdDur, "left", v.lh, sym]);
            if (isFinal || cBeats <= 2.1) {
                p2Events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                p2Events.push([t, r4(Math.max(MIN_DUR, 2.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                p2Events.push([r4(t + 2.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 2.0) * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
            }
        } else if (chordMode === "l2_pop") {
            p2Events.push([t, holdDur, "left", v.lh, sym]);
            if (isFinal || cBeats <= 1.5) {
                p2Events.push([t, holdDur, "right", v.rh, sym]);
            } else if (cBeats <= 2.1) {
                p2Events.push([t, r4(Math.max(MIN_DUR, 1.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                p2Events.push([r4(t + 1.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 1.0) * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
            } else {
                p2Events.push([t, r4(Math.max(MIN_DUR, 2.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                p2Events.push([r4(t + 2.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 2.0) * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
            }
        } else {
            // l2_ballad
            p2Events.push([t, holdDur, "left", v.lh, sym]);
            if (isFinal || cBeats <= 2.1) {
                p2Events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                p2Events.push([t, r4(Math.max(MIN_DUR, 2.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                p2Events.push([r4(t + 2.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 2.0) * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
            }
        }
    }

    // Part 3: Combined — Verified RH melody + safe LH bass roots (L1) or open-5th dyads (L2)
    const p3Events = [...p1Events];
    for (let i = 0; i < spec.chordEvents.length; i++) {
        const [t, cDur, , sym] = spec.chordEvents[i];
        const v = getPianoVoicing(sym);
        let minMel = Infinity;
        for (let j = 0; j < spec.melodyEvents.length; j++) {
            const mt = spec.melodyEvents[j][0];
            if (mt >= t - 0.05 && mt < t + cDur - 0.02) {
                if (spec.melodyEvents[j][2] < minMel) minMel = spec.melodyEvents[j][2];
            }
        }
        const safeLh = pickSafePianoLh(v, spec.pianoCombinedLh || "root", minMel);
        p3Events.push([t, r4(Math.max(MIN_DUR, cDur - 0.08)), "left", safeLh, sym]);
    }

    const baseSongMeta = {
        artist: /public domain/i.test(spec.composer) ? spec.composer : `${spec.composer} (Public Domain)`,
        bpm: spec.bpm,
        beatsPerMeasure: spec.beatsPerMeasure,
        timeSignature: [...spec.timeSignature],
        keySignature: spec.keySignature,
        backingStyle: spec.backingStyle,
        chords: [...spec.barChords],
        beatGrid,
        lyrics: spec.isInstrumental ? [] : spec.lyrics.map((l) => ({ ...l })),
        backingConfig
    };

    const p1Song = PianoFingeringEngine.ensureSongFingering({
        ...baseSongMeta,
        id: `curr_l${spec.level}_${spec.order}_p1`,
        title: `${spec.title} (Solo)`,
        defaultTempoMultiplier: spec.tempoMults[0],
        notes: buildPianoNotesFromEvents(p1Events)
    });
    const p2Song = PianoFingeringEngine.ensureSongFingering({
        ...baseSongMeta,
        id: `curr_l${spec.level}_${spec.order}_p2`,
        title: `${spec.title} (Chords)`,
        defaultTempoMultiplier: spec.tempoMults[1],
        notes: buildPianoNotesFromEvents(p2Events)
    });
    const p3Song = PianoFingeringEngine.ensureSongFingering({
        ...baseSongMeta,
        id: `curr_l${spec.level}_${spec.order}_p3`,
        title: `${spec.title} (Combined)`,
        defaultTempoMultiplier: spec.tempoMults[2],
        notes: buildPianoNotesFromEvents(p3Events)
    });

    return {
        id: lessonId,
        level: spec.level,
        order: spec.order,
        instrument: "piano",
        isRealSong: true,
        songSlug: spec.songId,
        isInstrumental: Boolean(spec.isInstrumental),
        title: spec.title,
        artist: spec.artist,
        language: spec.language,
        languageCode: spec.languageCode,
        chordSummary: spec.chordSummary,
        bleedBadge: "0% Piano Bleed",
        licenseNote: "Public Domain",
        description: spec.description,
        modeFocus: spec.modeFocus,
        skills: [...spec.skills],
        parts: [
            {
                id: p1Id,
                lessonId,
                level: spec.level,
                partNumber: 1,
                instrument: "piano",
                title: `${spec.title} — Solo`,
                shortLabel: "1. Solo",
                subtitle: spec.p1Sub,
                partType: "solo",
                defaultTempoMultiplier: spec.tempoMults[0],
                targetHands: { left: false, right: true },
                xpReward: spec.xpBase,
                song: p1Song
            },
            {
                id: p2Id,
                lessonId,
                level: spec.level,
                partNumber: 2,
                instrument: "piano",
                title: `${spec.title} — Chords`,
                shortLabel: "2. Chords",
                subtitle: spec.p2Sub,
                partType: "chords",
                defaultTempoMultiplier: spec.tempoMults[1],
                targetHands: { left: p2TwoHand, right: true },
                xpReward: spec.xpBase + 5,
                song: p2Song
            },
            {
                id: p3Id,
                lessonId,
                level: spec.level,
                partNumber: 3,
                instrument: "piano",
                title: `${spec.title} — Combined`,
                shortLabel: "3. Combined",
                subtitle: spec.p3Sub,
                partType: "combined",
                defaultTempoMultiplier: spec.tempoMults[2],
                targetHands: { left: true, right: true },
                xpReward: spec.xpBase + 15,
                song: p3Song
            }
        ]
    };
}

function buildFrettedStrumsFromEvents(instrument, spec, patternKey, isCombinedAnchor = false) {
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;
    const def = L1_L2_STRUM_PATTERNS[patternKey] || L1_L2_STRUM_PATTERNS.half_44;
    const parseBar = instrument === "guitar" ? parseGuitarChordBar : parseUkuleleChordBar;
    const toTab = instrument === "guitar" ? gtrChordToTabNotes : ukuChordToTabNotes;

    // Group chord events by 1-based bar number
    const byBar = new Map();
    for (let i = 0; i < spec.chordEvents.length; i++) {
        const ev = spec.chordEvents[i];
        const barNum = ev[4];
        if (!byBar.has(barNum)) byBar.set(barNum, []);
        byBar.get(barNum).push(ev);
    }

    const resolveSymbolAtBarBeat = (barNum, beatOffset) => {
        const list = byBar.get(barNum) || [];
        if (list.length === 0) return spec.barChords[barNum - 1]?.split(" → ")[0] || "C";
        let picked = list[0];
        for (let k = 0; k < list.length; k++) {
            const evBeat = list[k][5];
            if (beatOffset >= evBeat - 1e-3) picked = list[k];
        }
        return picked[3];
    };

    const notes = [];
    for (let m = 0; m < spec.totalBars; m++) {
        const barNum = m + 1;
        const barEvs = byBar.get(barNum) || [];
        const isSplit = barEvs.length > 1;
        const isFinalBar = m === spec.totalBars - 1;
        const mStart = m * measureSec;

        if (isCombinedAnchor) {
            // Emit one clean downbeat strum at each chord event onset inside this bar
            const anchors = barEvs.length > 0
                ? barEvs
                : [[mStart, measureSec, spec.beatsPerMeasure, resolveSymbolAtBarBeat(barNum, 0), barNum, 0]];
            for (let a = 0; a < anchors.length; a++) {
                const ev = anchors[a];
                const sym = ev[3];
                const parsed = parseBar(sym)[0];
                if (!parsed) continue;
                const t = r4(ev[0]);
                const dur = r4(Math.max(MIN_DUR, Math.min(ev[1], beatSec * (isFinalBar ? spec.beatsPerMeasure * 0.9 : 1.0)) - ARTICULATION_GAP));
                const strum = toTab(parsed.shape, t, dur, {
                    strumDir: "down",
                    strumDirection: "down",
                    playStyle: "strum",
                    lane: "chords",
                    hand: "left",
                    chordSymbol: parsed.symbol,
                    chordGroupId: `l12_${instrument}_${spec.songId}_m${m}_a${a}_${parsed.symbol}`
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

        if (isFinalBar && !isSplit) {
            const sym = resolveSymbolAtBarBeat(barNum, 0);
            const parsed = parseBar(sym)[0];
            if (parsed) {
                const dur = r4(Math.max(MIN_DUR, measureSec * 0.90 - ARTICULATION_GAP));
                const strum = toTab(parsed.shape, r4(mStart), dur, {
                    strumDir: "down",
                    strumDirection: "down",
                    playStyle: "strum",
                    lane: "chords",
                    hand: "left",
                    chordSymbol: parsed.symbol,
                    chordGroupId: `l12_${instrument}_${spec.songId}_m${m}_cad_${parsed.symbol}`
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
        }

        const pulses = (isSplit && Array.isArray(def.splitBeats)) ? def.splitBeats : def.beats;
        for (let p = 0; p < pulses.length; p++) {
            const pulse = pulses[p];
            if (pulse.beat >= spec.beatsPerMeasure - 1e-4) continue;
            const sym = resolveSymbolAtBarBeat(barNum, pulse.beat);
            const parsed = parseBar(sym)[0];
            if (!parsed) continue;
            const t = r4(mStart + pulse.beat * beatSec);
            const dur = r4(Math.max(MIN_DUR, pulse.dur * beatSec - ARTICULATION_GAP));
            const dir = pulse.dir === "up" ? "up" : "down";
            const strum = toTab(parsed.shape, t, dur, {
                strumDir: dir,
                strumDirection: dir,
                playStyle: "strum",
                lane: "chords",
                hand: "left",
                chordSymbol: parsed.symbol,
                chordGroupId: `l12_${instrument}_${spec.songId}_m${m}_p${p}_${parsed.symbol}`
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

    return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
}

function buildFrettedLesson(spec) {
    const inst = spec.instrument;
    const prefix = inst === "guitar" ? "gtr" : "uku";
    const tuning = inst === "guitar" ? "E2-A2-D3-G3-B3-E4" : "G4-C4-E4-A4";
    const arrangeMel = inst === "guitar" ? arrangeGtrMelody : arrangeUkuMelody;
    const resolveCol = inst === "guitar" ? resolveGtrCollisions : resolveUkuCollisions;
    const bleedBadge = inst === "guitar" ? "0% Guitar Bleed" : "0% Ukulele Bleed";

    const lessonId = `${prefix}_l${spec.level}_lesson_${spec.order}`;
    const p1Id = `${prefix}_l${spec.level}_${spec.order}_p1`;
    const p2Id = `${prefix}_l${spec.level}_${spec.order}_p2`;
    const p3Id = `${prefix}_l${spec.level}_${spec.order}_p3`;

    const backingConfig = {
        mode: "two_stem_audio",
        excludeInstrument: inst,
        soundfontUrl: null,
        bandStemUrl: spec.bandStemUrl,
        vocalStemUrl: spec.isInstrumental ? null : spec.vocalStemUrl,
        audioOffsetSec: 0.0,
        bandGain: spec.isInstrumental ? 0.88 : 0.85,
        vocalGain: spec.isInstrumental ? 0.0 : 0.90,
        bandEvents: []
    };

    const beatGrid = buildBeatGrid(spec.totalBars, spec.bpm, spec.beatsPerMeasure, 0.0);

    // Part 1: Beginner-friendly Melody Tab
    const rawSolo = spec.melodyEvents.map(([t, dur, midi, sym]) => ({
        pitch: midi,
        time: t,
        duration: r4(Math.max(MIN_DUR, dur)),
        chordSymbol: sym,
        playStyle: "melody"
    }));
    const p1Notes = arrangeMel(rawSolo, {
        autoOctaveShift: false,
        lane: "melody",
        hand: "right",
        playStyle: "melody"
    });

    // Part 2: Beat-Anchored Chord Strums
    const p2Pattern = clonePatternMeta(spec.strumPattern);
    const p2Notes = buildFrettedStrumsFromEvents(inst, spec, spec.strumPattern, false);

    // Part 3: Combined — Downbeat Chord Anchors + Melody (0 collisions, 0 P3 strum+pluck overlaps)
    const p3Pattern = clonePatternMeta(spec.combinedStrumPattern);
    const p3Strums = buildFrettedStrumsFromEvents(inst, spec, spec.combinedStrumPattern, true);
    const p3Notes = resolveCol(p1Notes, p3Strums, {
        omitMelodyOnStrumBeat: true,
        clampStrumDurations: true
    }).notes;

    const baseSongMeta = {
        artist: /public domain/i.test(spec.composer) ? spec.composer : `${spec.composer} (Public Domain)`,
        instrument: inst,
        tuning,
        maxFret: 12,
        bpm: spec.bpm,
        beatsPerMeasure: spec.beatsPerMeasure,
        timeSignature: [...spec.timeSignature],
        keySignature: spec.keySignature,
        backingStyle: spec.backingStyle,
        chords: [...spec.barChords],
        beatGrid,
        lyrics: spec.isInstrumental ? [] : spec.lyrics.map((l) => ({ ...l })),
        backingConfig
    };

    return {
        id: lessonId,
        level: spec.level,
        order: spec.order,
        instrument: inst,
        isRealSong: true,
        songSlug: spec.songId,
        isInstrumental: Boolean(spec.isInstrumental),
        title: spec.title,
        artist: spec.artist,
        language: spec.language,
        languageCode: spec.languageCode,
        chordSummary: spec.chordSummary,
        bleedBadge,
        licenseNote: "Public Domain",
        description: spec.description,
        modeFocus: spec.modeFocus,
        skills: [...spec.skills],
        strumPattern: p2Pattern,
        parts: [
            {
                id: p1Id,
                lessonId,
                level: spec.level,
                partNumber: 1,
                instrument: inst,
                title: `${spec.title} — Solo`,
                shortLabel: "1. Solo",
                subtitle: spec.p1Sub,
                partType: "solo",
                playStyle: "melody",
                strumPattern: null,
                defaultTempoMultiplier: spec.tempoMults[0],
                targetHands: { left: false, right: true },
                xpReward: spec.xpBase,
                song: {
                    ...baseSongMeta,
                    id: `${prefix}_curr_l${spec.level}_${spec.order}_p1`,
                    title: `${spec.title} (Solo)`,
                    defaultTempoMultiplier: spec.tempoMults[0],
                    playStyle: "melody",
                    strumPattern: null,
                    notes: p1Notes
                }
            },
            {
                id: p2Id,
                lessonId,
                level: spec.level,
                partNumber: 2,
                instrument: inst,
                title: `${spec.title} — Chords`,
                shortLabel: "2. Chords",
                subtitle: spec.p2Sub,
                partType: "chords",
                playStyle: "strum",
                strumPattern: p2Pattern,
                defaultTempoMultiplier: spec.tempoMults[1],
                targetHands: { left: true, right: false },
                xpReward: spec.xpBase + 5,
                song: {
                    ...baseSongMeta,
                    id: `${prefix}_curr_l${spec.level}_${spec.order}_p2`,
                    title: `${spec.title} (Chords)`,
                    defaultTempoMultiplier: spec.tempoMults[1],
                    playStyle: "strum",
                    strumPattern: p2Pattern,
                    notes: p2Notes
                }
            },
            {
                id: p3Id,
                lessonId,
                level: spec.level,
                partNumber: 3,
                instrument: inst,
                title: `${spec.title} — Combined`,
                shortLabel: "3. Combined",
                subtitle: spec.p3Sub,
                partType: "combined",
                playStyle: "combined",
                strumPattern: p3Pattern,
                defaultTempoMultiplier: spec.tempoMults[2],
                targetHands: { left: true, right: true },
                xpReward: spec.xpBase + 15,
                song: {
                    ...baseSongMeta,
                    id: `${prefix}_curr_l${spec.level}_${spec.order}_p3`,
                    title: `${spec.title} (Combined)`,
                    defaultTempoMultiplier: spec.tempoMults[2],
                    playStyle: "combined",
                    strumPattern: p3Pattern,
                    notes: p3Notes
                }
            }
        ]
    };
}

const REAL_SONG_SPECS = [
  {
    "instrument": "piano",
    "level": 1,
    "order": 1,
    "songId": "ode_to_joy",
    "isInstrumental": true,
    "title": "Ode to Joy",
    "artist": "Ludwig van Beethoven",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "2 Chords: C · G7",
    "backingStyle": "classical_strings",
    "modeFocus": "solo",
    "xpBase": 55,
    "description": "Beethoven's famous five-note melody right in Middle C position (C4–G4) paired with easy C & G7 harmony over a warm chamber ensemble.",
    "skills": [
      "C4–G4 5-Finger Position",
      "C & G7 Beginner Chords",
      "First Two-Hand Melody"
    ],
    "p1Sub": "Iconic 5-finger right-hand melody in Middle C position",
    "p2Sub": "Gentle beginner C & G7 harmony on beats 1 and 3",
    "p3Sub": "Beethoven's melody in RH anchored by easy single-note LH bass roots",
    "pianoChordMode": "l1_rh_shell",
    "pianoCombinedLh": "root",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 84.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "G7",
      "C",
      "C → G7",
      "C",
      "G7",
      "C",
      "G7 → C",
      "G7",
      "G7",
      "G7",
      "C → G7",
      "C",
      "G7",
      "C",
      "G7 → C"
    ],
    "chordEvents": [
      [
        0.0,
        2.8571,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        2.8571,
        2.8571,
        4.0,
        "G7",
        2,
        0.0
      ],
      [
        5.7143,
        2.8571,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        8.5714,
        1.4286,
        2.0,
        "C",
        4,
        0.0
      ],
      [
        10.0,
        1.4286,
        2.0,
        "G7",
        4,
        2.0
      ],
      [
        11.4286,
        2.8571,
        4.0,
        "C",
        5,
        0.0
      ],
      [
        14.2857,
        2.8571,
        4.0,
        "G7",
        6,
        0.0
      ],
      [
        17.1429,
        2.8571,
        4.0,
        "C",
        7,
        0.0
      ],
      [
        20.0,
        1.4286,
        2.0,
        "G7",
        8,
        0.0
      ],
      [
        21.4286,
        1.4286,
        2.0,
        "C",
        8,
        2.0
      ],
      [
        22.8571,
        2.8571,
        4.0,
        "G7",
        9,
        0.0
      ],
      [
        25.7143,
        2.8571,
        4.0,
        "G7",
        10,
        0.0
      ],
      [
        28.5714,
        2.8571,
        4.0,
        "G7",
        11,
        0.0
      ],
      [
        31.4286,
        1.4286,
        2.0,
        "C",
        12,
        0.0
      ],
      [
        32.8571,
        1.4286,
        2.0,
        "G7",
        12,
        2.0
      ],
      [
        34.2857,
        2.8571,
        4.0,
        "C",
        13,
        0.0
      ],
      [
        37.1429,
        2.8571,
        4.0,
        "G7",
        14,
        0.0
      ],
      [
        40.0,
        2.8571,
        4.0,
        "C",
        15,
        0.0
      ],
      [
        42.8571,
        1.4286,
        2.0,
        "G7",
        16,
        0.0
      ],
      [
        44.2857,
        1.4286,
        2.0,
        "C",
        16,
        2.0
      ]
    ],
    "melodyEvents": [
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
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/ode_to_joy_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Ludwig van Beethoven (Symphony No. 9, 1824 · Public Domain)"
  },
  {
    "instrument": "piano",
    "level": 1,
    "order": 2,
    "songId": "frere_jacques",
    "isInstrumental": false,
    "title": "Frère Jacques",
    "artist": "Traditional French Folk",
    "language": "French",
    "languageCode": "FR",
    "chordSummary": "2 Chords: C · G7",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 60,
    "description": "Beloved French folk classic with synced French lyrics + English subtitles, stepwise melody, and relaxed C–G7 changes.",
    "skills": [
      "Stepwise Melody Reading",
      "Synced Lyric Phrasing",
      "C ↔ G7 Chord Pulse"
    ],
    "p1Sub": "Clear singalong right-hand melody with synced French + EN lyrics",
    "p2Sub": "Steady C & G7 beginner chord shells locked to the folk band",
    "p3Sub": "Right-hand melody paired with gentle left-hand bass roots",
    "pianoChordMode": "l1_rh_shell",
    "pianoCombinedLh": "root",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 84.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 14,
    "keySignature": "C",
    "barChords": [
      "C",
      "G7",
      "C",
      "C",
      "C → G7",
      "C → G7",
      "G7 → C",
      "G7 → C",
      "C",
      "C",
      "G7 → C",
      "G7 → C",
      "C",
      "C"
    ],
    "chordEvents": [
      [
        0.0,
        2.8571,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        2.8571,
        2.8571,
        4.0,
        "G7",
        2,
        0.0
      ],
      [
        5.7143,
        2.8571,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        8.5714,
        2.8571,
        4.0,
        "C",
        4,
        0.0
      ],
      [
        11.4286,
        1.4286,
        2.0,
        "C",
        5,
        0.0
      ],
      [
        12.8571,
        1.4286,
        2.0,
        "G7",
        5,
        2.0
      ],
      [
        14.2857,
        1.4286,
        2.0,
        "C",
        6,
        0.0
      ],
      [
        15.7143,
        1.4286,
        2.0,
        "G7",
        6,
        2.0
      ],
      [
        17.1429,
        1.4286,
        2.0,
        "G7",
        7,
        0.0
      ],
      [
        18.5714,
        1.4286,
        2.0,
        "C",
        7,
        2.0
      ],
      [
        20.0,
        1.4286,
        2.0,
        "G7",
        8,
        0.0
      ],
      [
        21.4286,
        1.4286,
        2.0,
        "C",
        8,
        2.0
      ],
      [
        22.8571,
        2.8571,
        4.0,
        "C",
        9,
        0.0
      ],
      [
        25.7143,
        2.8571,
        4.0,
        "C",
        10,
        0.0
      ],
      [
        28.5714,
        1.4286,
        2.0,
        "G7",
        11,
        0.0
      ],
      [
        30.0,
        1.4286,
        2.0,
        "C",
        11,
        2.0
      ],
      [
        31.4286,
        1.4286,
        2.0,
        "G7",
        12,
        0.0
      ],
      [
        32.8571,
        1.4286,
        2.0,
        "C",
        12,
        2.0
      ],
      [
        34.2857,
        2.8571,
        4.0,
        "C",
        13,
        0.0
      ],
      [
        37.1429,
        2.8571,
        4.0,
        "C",
        14,
        0.0
      ]
    ],
    "melodyEvents": [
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
        62,
        "C",
        3,
        1.0
      ],
      [
        7.1429,
        0.6943,
        64,
        "C",
        3,
        2.0
      ],
      [
        7.8571,
        0.6943,
        60,
        "C",
        3,
        3.0
      ],
      [
        8.5714,
        0.6943,
        60,
        "C",
        4,
        0.0
      ],
      [
        9.2857,
        0.6943,
        62,
        "C",
        4,
        1.0
      ],
      [
        10.0,
        0.6943,
        64,
        "C",
        4,
        2.0
      ],
      [
        10.7143,
        0.6943,
        60,
        "C",
        4,
        3.0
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
        65,
        "C",
        5,
        1.0
      ],
      [
        12.8571,
        1.4086,
        67,
        "G7",
        5,
        2.0
      ],
      [
        14.2857,
        0.6943,
        64,
        "C",
        6,
        0.0
      ],
      [
        15.0,
        0.6943,
        65,
        "C",
        6,
        1.0
      ],
      [
        15.7143,
        1.4086,
        67,
        "G7",
        6,
        2.0
      ],
      [
        17.1429,
        0.3371,
        67,
        "G7",
        7,
        0.0
      ],
      [
        17.5,
        0.3371,
        69,
        "G7",
        7,
        0.5
      ],
      [
        17.8571,
        0.3371,
        67,
        "G7",
        7,
        1.0
      ],
      [
        18.2143,
        0.3371,
        65,
        "G7",
        7,
        1.5
      ],
      [
        18.5714,
        0.6943,
        64,
        "C",
        7,
        2.0
      ],
      [
        19.2857,
        0.6943,
        60,
        "C",
        7,
        3.0
      ],
      [
        20.0,
        0.3371,
        67,
        "G7",
        8,
        0.0
      ],
      [
        20.3571,
        0.3371,
        69,
        "G7",
        8,
        0.5
      ],
      [
        20.7143,
        0.3371,
        67,
        "G7",
        8,
        1.0
      ],
      [
        21.0714,
        0.3371,
        65,
        "G7",
        8,
        1.5
      ],
      [
        21.4286,
        0.6943,
        64,
        "C",
        8,
        2.0
      ],
      [
        22.1429,
        0.6943,
        60,
        "C",
        8,
        3.0
      ],
      [
        22.8571,
        0.6943,
        60,
        "C",
        9,
        0.0
      ],
      [
        23.5714,
        0.6943,
        55,
        "C",
        9,
        1.0
      ],
      [
        24.2857,
        1.4086,
        60,
        "C",
        9,
        2.0
      ],
      [
        25.7143,
        0.6943,
        60,
        "C",
        10,
        0.0
      ],
      [
        26.4286,
        0.6943,
        55,
        "C",
        10,
        1.0
      ],
      [
        27.1429,
        1.4086,
        60,
        "C",
        10,
        2.0
      ],
      [
        28.5714,
        0.3371,
        67,
        "G7",
        11,
        0.0
      ],
      [
        28.9286,
        0.3371,
        69,
        "G7",
        11,
        0.5
      ],
      [
        29.2857,
        0.3371,
        67,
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
        "C",
        11,
        2.0
      ],
      [
        30.7143,
        0.6943,
        60,
        "C",
        11,
        3.0
      ],
      [
        31.4286,
        0.3371,
        67,
        "G7",
        12,
        0.0
      ],
      [
        31.7857,
        0.3371,
        69,
        "G7",
        12,
        0.5
      ],
      [
        32.1429,
        0.3371,
        67,
        "G7",
        12,
        1.0
      ],
      [
        32.5,
        0.3371,
        65,
        "G7",
        12,
        1.5
      ],
      [
        32.8571,
        0.6943,
        64,
        "C",
        12,
        2.0
      ],
      [
        33.5714,
        0.6943,
        60,
        "C",
        12,
        3.0
      ],
      [
        34.2857,
        0.6943,
        60,
        "C",
        13,
        0.0
      ],
      [
        35.0,
        0.6943,
        55,
        "C",
        13,
        1.0
      ],
      [
        35.7143,
        1.4086,
        60,
        "C",
        13,
        2.0
      ],
      [
        37.1429,
        0.6943,
        60,
        "C",
        14,
        0.0
      ],
      [
        37.8571,
        0.6943,
        55,
        "C",
        14,
        1.0
      ],
      [
        38.5714,
        1.4086,
        60,
        "C",
        14,
        2.0
      ]
    ],
    "lyrics": [
      {
        "time": 11.4,
        "endTime": 13.7,
        "text": "Frère Jacques, dormez-vous?",
        "lang": "fr",
        "translation": "Brother John, are you sleeping?"
      },
      {
        "time": 14.2,
        "endTime": 16.5,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 17.0,
        "endTime": 19.0,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 19.6,
        "endTime": 21.8,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      },
      {
        "time": 22.8,
        "endTime": 26.0,
        "text": "Din, dan, don! Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong! Ding, dang, dong!"
      },
      {
        "time": 28.4,
        "endTime": 30.7,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 31.0,
        "endTime": 33.6,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 33.7,
        "endTime": 36.0,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/frere_jacques_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/frere_jacques_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional French Folk (18th Century · Public Domain)"
  },
  {
    "instrument": "piano",
    "level": 1,
    "order": 3,
    "songId": "twinkle_star",
    "isInstrumental": false,
    "title": "Twinkle, Twinkle, Little Star",
    "artist": "Traditional / Mozart Theme",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "3 Chords: C · F · G",
    "backingStyle": "warm_pad",
    "modeFocus": "both",
    "xpBase": 65,
    "description": "Timeless gentle acoustic lullaby introducing the classic 3-chord C–F–G triad family with singing English vocals.",
    "skills": [
      "5th Leap (C4–G4)",
      "Primary C · F · G Triads",
      "Two-Hand Lullaby"
    ],
    "p1Sub": "Warm stepwise & fifth-leap right-hand lullaby melody",
    "p2Sub": "Easy LH root + RH C, F, and G primary triads",
    "p3Sub": "Singing right-hand melody over gentle left-hand root anchors",
    "pianoChordMode": "l1_two_hand",
    "pianoCombinedLh": "root",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 76.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 14,
    "keySignature": "C",
    "barChords": [
      "C",
      "G",
      "C",
      "F → C",
      "F → C",
      "G → C",
      "C → F",
      "C → G",
      "C → F",
      "C → G",
      "C",
      "F → C",
      "F → C",
      "G → C"
    ],
    "chordEvents": [
      [
        0.0,
        3.1579,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        3.1579,
        3.1579,
        4.0,
        "G",
        2,
        0.0
      ],
      [
        6.3158,
        3.1579,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        9.4737,
        1.5789,
        2.0,
        "F",
        4,
        0.0
      ],
      [
        11.0526,
        1.5789,
        2.0,
        "C",
        4,
        2.0
      ],
      [
        12.6316,
        1.5789,
        2.0,
        "F",
        5,
        0.0
      ],
      [
        14.2105,
        1.5789,
        2.0,
        "C",
        5,
        2.0
      ],
      [
        15.7895,
        1.5789,
        2.0,
        "G",
        6,
        0.0
      ],
      [
        17.3684,
        1.5789,
        2.0,
        "C",
        6,
        2.0
      ],
      [
        18.9474,
        1.5789,
        2.0,
        "C",
        7,
        0.0
      ],
      [
        20.5263,
        1.5789,
        2.0,
        "F",
        7,
        2.0
      ],
      [
        22.1053,
        1.5789,
        2.0,
        "C",
        8,
        0.0
      ],
      [
        23.6842,
        1.5789,
        2.0,
        "G",
        8,
        2.0
      ],
      [
        25.2632,
        1.5789,
        2.0,
        "C",
        9,
        0.0
      ],
      [
        26.8421,
        1.5789,
        2.0,
        "F",
        9,
        2.0
      ],
      [
        28.4211,
        1.5789,
        2.0,
        "C",
        10,
        0.0
      ],
      [
        30.0,
        1.5789,
        2.0,
        "G",
        10,
        2.0
      ],
      [
        31.5789,
        3.1579,
        4.0,
        "C",
        11,
        0.0
      ],
      [
        34.7368,
        1.5789,
        2.0,
        "F",
        12,
        0.0
      ],
      [
        36.3158,
        1.5789,
        2.0,
        "C",
        12,
        2.0
      ],
      [
        37.8947,
        1.5789,
        2.0,
        "F",
        13,
        0.0
      ],
      [
        39.4737,
        1.5789,
        2.0,
        "C",
        13,
        2.0
      ],
      [
        41.0526,
        1.5789,
        2.0,
        "G",
        14,
        0.0
      ],
      [
        42.6316,
        1.5789,
        2.0,
        "C",
        14,
        2.0
      ]
    ],
    "melodyEvents": [
      [
        6.3158,
        0.7695,
        60,
        "C",
        3,
        0.0
      ],
      [
        7.1053,
        0.7695,
        60,
        "C",
        3,
        1.0
      ],
      [
        7.8947,
        0.7695,
        67,
        "C",
        3,
        2.0
      ],
      [
        8.6842,
        0.7695,
        67,
        "C",
        3,
        3.0
      ],
      [
        9.4737,
        0.7695,
        69,
        "F",
        4,
        0.0
      ],
      [
        10.2632,
        0.7695,
        69,
        "F",
        4,
        1.0
      ],
      [
        11.0526,
        1.5589,
        67,
        "C",
        4,
        2.0
      ],
      [
        12.6316,
        0.7695,
        65,
        "F",
        5,
        0.0
      ],
      [
        13.4211,
        0.7695,
        65,
        "F",
        5,
        1.0
      ],
      [
        14.2105,
        0.7695,
        64,
        "C",
        5,
        2.0
      ],
      [
        15.0,
        0.7695,
        64,
        "C",
        5,
        3.0
      ],
      [
        15.7895,
        0.7695,
        62,
        "G",
        6,
        0.0
      ],
      [
        16.5789,
        0.7695,
        62,
        "G",
        6,
        1.0
      ],
      [
        17.3684,
        1.5589,
        60,
        "C",
        6,
        2.0
      ],
      [
        18.9474,
        0.7695,
        67,
        "C",
        7,
        0.0
      ],
      [
        19.7368,
        0.7695,
        67,
        "C",
        7,
        1.0
      ],
      [
        20.5263,
        0.7695,
        65,
        "F",
        7,
        2.0
      ],
      [
        21.3158,
        0.7695,
        65,
        "F",
        7,
        3.0
      ],
      [
        22.1053,
        0.7695,
        64,
        "C",
        8,
        0.0
      ],
      [
        22.8947,
        0.7695,
        64,
        "C",
        8,
        1.0
      ],
      [
        23.6842,
        1.5589,
        62,
        "G",
        8,
        2.0
      ],
      [
        25.2632,
        0.7695,
        67,
        "C",
        9,
        0.0
      ],
      [
        26.0526,
        0.7695,
        67,
        "C",
        9,
        1.0
      ],
      [
        26.8421,
        0.7695,
        65,
        "F",
        9,
        2.0
      ],
      [
        27.6316,
        0.7695,
        65,
        "F",
        9,
        3.0
      ],
      [
        28.4211,
        0.7695,
        64,
        "C",
        10,
        0.0
      ],
      [
        29.2105,
        0.7695,
        64,
        "C",
        10,
        1.0
      ],
      [
        30.0,
        1.5589,
        62,
        "G",
        10,
        2.0
      ],
      [
        31.5789,
        0.7695,
        60,
        "C",
        11,
        0.0
      ],
      [
        32.3684,
        0.7695,
        60,
        "C",
        11,
        1.0
      ],
      [
        33.1579,
        0.7695,
        67,
        "C",
        11,
        2.0
      ],
      [
        33.9474,
        0.7695,
        67,
        "C",
        11,
        3.0
      ],
      [
        34.7368,
        0.7695,
        69,
        "F",
        12,
        0.0
      ],
      [
        35.5263,
        0.7695,
        69,
        "F",
        12,
        1.0
      ],
      [
        36.3158,
        1.5589,
        67,
        "C",
        12,
        2.0
      ],
      [
        37.8947,
        0.7695,
        65,
        "F",
        13,
        0.0
      ],
      [
        38.6842,
        0.7695,
        65,
        "F",
        13,
        1.0
      ],
      [
        39.4737,
        0.7695,
        64,
        "C",
        13,
        2.0
      ],
      [
        40.2632,
        0.7695,
        64,
        "C",
        13,
        3.0
      ],
      [
        41.0526,
        0.7695,
        62,
        "G",
        14,
        0.0
      ],
      [
        41.8421,
        0.7695,
        62,
        "G",
        14,
        1.0
      ],
      [
        42.6316,
        1.5589,
        60,
        "C",
        14,
        2.0
      ]
    ],
    "lyrics": [
      {
        "time": 6.6,
        "endTime": 10.2,
        "text": "Twinkle, twinkle, little star",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 11.8,
        "endTime": 15.7,
        "text": "How I wonder what you are",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 32.2,
        "endTime": 35.6,
        "text": "Twinkle, twinkle, little star",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 36.7,
        "endTime": 40.7,
        "text": "How I wonder what you are",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/twinkle_star_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/twinkle_star_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional / Jane Taylor (1806 · Public Domain)"
  },
  {
    "instrument": "piano",
    "level": 1,
    "order": 4,
    "songId": "minuet_in_g",
    "isInstrumental": true,
    "title": "Minuet in G",
    "artist": "Christian Petzold / J.S. Bach Notebook",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "G · C · D · Em · Am",
    "backingStyle": "waltz_chamber",
    "modeFocus": "both",
    "xpBase": 70,
    "description": "One of the most famous Baroque keyboard minuets in graceful 3/4 time, backed by warm chamber cello, strings, and flute.",
    "skills": [
      "3/4 Baroque Minuet Feel",
      "G Major (F#) Hand Shape",
      "Two-Hand 3/4 Balance"
    ],
    "p1Sub": "Graceful 3/4 Baroque right-hand melody in G Major",
    "p2Sub": "Warm 3/4 downbeat LH bass + RH G, C, D, Em, and Am triads",
    "p3Sub": "Classic Minuet melody paired with steady Baroque left-hand bass",
    "pianoChordMode": "l1_two_hand",
    "pianoCombinedLh": "root",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 82.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 16,
    "keySignature": "G",
    "barChords": [
      "G",
      "G",
      "C",
      "G",
      "Am",
      "G",
      "D",
      "D",
      "G",
      "G",
      "C",
      "G",
      "C",
      "Em",
      "D",
      "G"
    ],
    "chordEvents": [
      [
        0.0,
        2.1951,
        3.0,
        "G",
        1,
        0.0
      ],
      [
        2.1951,
        2.1951,
        3.0,
        "G",
        2,
        0.0
      ],
      [
        4.3902,
        2.1951,
        3.0,
        "C",
        3,
        0.0
      ],
      [
        6.5854,
        2.1951,
        3.0,
        "G",
        4,
        0.0
      ],
      [
        8.7805,
        2.1951,
        3.0,
        "Am",
        5,
        0.0
      ],
      [
        10.9756,
        2.1951,
        3.0,
        "G",
        6,
        0.0
      ],
      [
        13.1707,
        2.1951,
        3.0,
        "D",
        7,
        0.0
      ],
      [
        15.3659,
        2.1951,
        3.0,
        "D",
        8,
        0.0
      ],
      [
        17.561,
        2.1951,
        3.0,
        "G",
        9,
        0.0
      ],
      [
        19.7561,
        2.1951,
        3.0,
        "G",
        10,
        0.0
      ],
      [
        21.9512,
        2.1951,
        3.0,
        "C",
        11,
        0.0
      ],
      [
        24.1463,
        2.1951,
        3.0,
        "G",
        12,
        0.0
      ],
      [
        26.3415,
        2.1951,
        3.0,
        "C",
        13,
        0.0
      ],
      [
        28.5366,
        2.1951,
        3.0,
        "Em",
        14,
        0.0
      ],
      [
        30.7317,
        2.1951,
        3.0,
        "D",
        15,
        0.0
      ],
      [
        32.9268,
        2.1951,
        3.0,
        "G",
        16,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        0.0,
        0.7117,
        74,
        "G",
        1,
        0.0
      ],
      [
        0.7317,
        0.3459,
        67,
        "G",
        1,
        1.0
      ],
      [
        1.0976,
        0.3459,
        69,
        "G",
        1,
        1.5
      ],
      [
        1.4634,
        0.3459,
        71,
        "G",
        1,
        2.0
      ],
      [
        1.8293,
        0.3459,
        72,
        "G",
        1,
        2.5
      ],
      [
        2.1951,
        0.7117,
        74,
        "G",
        2,
        0.0
      ],
      [
        2.9268,
        0.7117,
        67,
        "G",
        2,
        1.0
      ],
      [
        3.6585,
        0.7117,
        67,
        "G",
        2,
        2.0
      ],
      [
        4.3902,
        0.7117,
        76,
        "C",
        3,
        0.0
      ],
      [
        5.122,
        0.3459,
        72,
        "C",
        3,
        1.0
      ],
      [
        5.4878,
        0.3459,
        74,
        "C",
        3,
        1.5
      ],
      [
        5.8537,
        0.3459,
        76,
        "C",
        3,
        2.0
      ],
      [
        6.2195,
        0.3459,
        78,
        "C",
        3,
        2.5
      ],
      [
        6.5854,
        0.7117,
        79,
        "G",
        4,
        0.0
      ],
      [
        7.3171,
        0.7117,
        67,
        "G",
        4,
        1.0
      ],
      [
        8.0488,
        0.7117,
        67,
        "G",
        4,
        2.0
      ],
      [
        8.7805,
        0.7117,
        72,
        "Am",
        5,
        0.0
      ],
      [
        9.5122,
        0.3459,
        74,
        "Am",
        5,
        1.0
      ],
      [
        9.878,
        0.3459,
        72,
        "Am",
        5,
        1.5
      ],
      [
        10.2439,
        0.3459,
        71,
        "Am",
        5,
        2.0
      ],
      [
        10.6098,
        0.3459,
        69,
        "Am",
        5,
        2.5
      ],
      [
        10.9756,
        0.7117,
        71,
        "G",
        6,
        0.0
      ],
      [
        11.7073,
        0.3459,
        72,
        "G",
        6,
        1.0
      ],
      [
        12.0732,
        0.3459,
        71,
        "G",
        6,
        1.5
      ],
      [
        12.439,
        0.3459,
        69,
        "G",
        6,
        2.0
      ],
      [
        12.8049,
        0.3459,
        67,
        "G",
        6,
        2.5
      ],
      [
        13.1707,
        0.7117,
        66,
        "D",
        7,
        0.0
      ],
      [
        13.9024,
        0.3459,
        67,
        "D",
        7,
        1.0
      ],
      [
        14.2683,
        0.3459,
        69,
        "D",
        7,
        1.5
      ],
      [
        14.6341,
        0.3459,
        71,
        "D",
        7,
        2.0
      ],
      [
        15.0,
        0.3459,
        67,
        "D",
        7,
        2.5
      ],
      [
        15.3659,
        2.1751,
        69,
        "D",
        8,
        0.0
      ],
      [
        17.561,
        0.7117,
        74,
        "G",
        9,
        0.0
      ],
      [
        18.2927,
        0.3459,
        67,
        "G",
        9,
        1.0
      ],
      [
        18.6585,
        0.3459,
        69,
        "G",
        9,
        1.5
      ],
      [
        19.0244,
        0.3459,
        71,
        "G",
        9,
        2.0
      ],
      [
        19.3902,
        0.3459,
        72,
        "G",
        9,
        2.5
      ],
      [
        19.7561,
        0.7117,
        74,
        "G",
        10,
        0.0
      ],
      [
        20.4878,
        0.7117,
        67,
        "G",
        10,
        1.0
      ],
      [
        21.2195,
        0.7117,
        67,
        "G",
        10,
        2.0
      ],
      [
        21.9512,
        0.7117,
        76,
        "C",
        11,
        0.0
      ],
      [
        22.6829,
        0.3459,
        72,
        "C",
        11,
        1.0
      ],
      [
        23.0488,
        0.3459,
        74,
        "C",
        11,
        1.5
      ],
      [
        23.4146,
        0.3459,
        76,
        "C",
        11,
        2.0
      ],
      [
        23.7805,
        0.3459,
        78,
        "C",
        11,
        2.5
      ],
      [
        24.1463,
        0.7117,
        79,
        "G",
        12,
        0.0
      ],
      [
        24.878,
        0.7117,
        67,
        "G",
        12,
        1.0
      ],
      [
        25.6098,
        0.7117,
        67,
        "G",
        12,
        2.0
      ],
      [
        26.3415,
        0.7117,
        72,
        "C",
        13,
        0.0
      ],
      [
        27.0732,
        0.3459,
        74,
        "C",
        13,
        1.0
      ],
      [
        27.439,
        0.3459,
        72,
        "C",
        13,
        1.5
      ],
      [
        27.8049,
        0.3459,
        71,
        "C",
        13,
        2.0
      ],
      [
        28.1707,
        0.3459,
        69,
        "C",
        13,
        2.5
      ],
      [
        28.5366,
        0.7117,
        71,
        "Em",
        14,
        0.0
      ],
      [
        29.2683,
        0.3459,
        72,
        "Em",
        14,
        1.0
      ],
      [
        29.6341,
        0.3459,
        71,
        "Em",
        14,
        1.5
      ],
      [
        30.0,
        0.3459,
        69,
        "Em",
        14,
        2.0
      ],
      [
        30.3659,
        0.3459,
        67,
        "Em",
        14,
        2.5
      ],
      [
        30.7317,
        0.7117,
        69,
        "D",
        15,
        0.0
      ],
      [
        31.4634,
        0.3459,
        71,
        "D",
        15,
        1.0
      ],
      [
        31.8293,
        0.3459,
        69,
        "D",
        15,
        1.5
      ],
      [
        32.1951,
        0.3459,
        67,
        "D",
        15,
        2.0
      ],
      [
        32.561,
        0.3459,
        66,
        "D",
        15,
        2.5
      ],
      [
        32.9268,
        2.1751,
        67,
        "G",
        16,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/minuet_in_g_pno_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Christian Petzold / J.S. Bach BWV Anh. 114 (c. 1725 · Public Domain)"
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 1,
    "songId": "amazing_grace",
    "isInstrumental": false,
    "title": "Amazing Grace",
    "artist": "Traditional (New Britain)",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "3 Chords: G · C · D",
    "backingStyle": "waltz_chamber",
    "modeFocus": "both",
    "xpBase": 75,
    "description": "Soulful 3/4 folk-gospel classic using only G, C, and D chords over a warm organic studio band & human vocal.",
    "skills": [
      "3/4 Expressive Phrasing",
      "G · C · D Open-5th Bass",
      "Two-Hand Hymn Waltz"
    ],
    "p1Sub": "Singing right-hand melody in G Major with ergonomic shifts",
    "p2Sub": "Warm LH open-5th bass dyads + RH G, C, and D waltz triads",
    "p3Sub": "Full two-hand performance: singing melody + resonant LH dyads",
    "pianoChordMode": "l2_waltz",
    "pianoCombinedLh": "dyad",
    "tempoMults": [
      0.9,
      0.95,
      1.0
    ],
    "bpm": 68.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 17,
    "keySignature": "G",
    "barChords": [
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
    ],
    "chordEvents": [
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
    ],
    "melodyEvents": [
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
    ],
    "lyrics": [
      {
        "time": 1.6,
        "endTime": 5.3,
        "text": "Amazing grace",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 6.9,
        "endTime": 10.0,
        "text": "How sweet the sound",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.0,
        "endTime": 16.4,
        "text": "That saved",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 22.6,
        "endTime": 25.6,
        "text": "I once was lost",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 28.2,
        "endTime": 31.1,
        "text": "But now am found",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.6,
        "endTime": 36.7,
        "text": "Was blind",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 38.1,
        "endTime": 42.0,
        "text": "But now I see",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/amazing_grace_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/amazing_grace_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "John Newton / William Walker (1779 / 1835 · Public Domain)"
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 2,
    "songId": "la_bamba",
    "isInstrumental": false,
    "title": "La Bamba",
    "artist": "Traditional Mexican Folk",
    "language": "Spanish",
    "languageCode": "ES",
    "chordSummary": "3 Chords: C · F · G",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 80,
    "description": "Joyful Latin-folk rock anthem powered by the famous C–F–G groove with synced Spanish lyrics and English subtitles.",
    "skills": [
      "Syncopated Folk Hook",
      "Upbeat C · F · G Comping",
      "Two-Hand Latin Groove"
    ],
    "p1Sub": "Iconic upbeat melody & vocal hook in C Major",
    "p2Sub": "Energetic C–F–G two-hand groove comping on half-bar changes",
    "p3Sub": "Play the singing melody over driving left-hand C–F–G bass dyads",
    "pianoChordMode": "l2_pop",
    "pianoCombinedLh": "dyad",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 88.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G → C"
    ],
    "chordEvents": [
      [
        0.0,
        1.3636,
        2.0,
        "C",
        1,
        0.0
      ],
      [
        1.3636,
        1.3636,
        2.0,
        "F",
        1,
        2.0
      ],
      [
        2.7273,
        2.7273,
        4.0,
        "G",
        2,
        0.0
      ],
      [
        5.4545,
        1.3636,
        2.0,
        "C",
        3,
        0.0
      ],
      [
        6.8182,
        1.3636,
        2.0,
        "F",
        3,
        2.0
      ],
      [
        8.1818,
        2.7273,
        4.0,
        "G",
        4,
        0.0
      ],
      [
        10.9091,
        1.3636,
        2.0,
        "C",
        5,
        0.0
      ],
      [
        12.2727,
        1.3636,
        2.0,
        "F",
        5,
        2.0
      ],
      [
        13.6364,
        2.7273,
        4.0,
        "G",
        6,
        0.0
      ],
      [
        16.3636,
        1.3636,
        2.0,
        "C",
        7,
        0.0
      ],
      [
        17.7273,
        1.3636,
        2.0,
        "F",
        7,
        2.0
      ],
      [
        19.0909,
        2.7273,
        4.0,
        "G",
        8,
        0.0
      ],
      [
        21.8182,
        1.3636,
        2.0,
        "C",
        9,
        0.0
      ],
      [
        23.1818,
        1.3636,
        2.0,
        "F",
        9,
        2.0
      ],
      [
        24.5455,
        2.7273,
        4.0,
        "G",
        10,
        0.0
      ],
      [
        27.2727,
        1.3636,
        2.0,
        "C",
        11,
        0.0
      ],
      [
        28.6364,
        1.3636,
        2.0,
        "F",
        11,
        2.0
      ],
      [
        30.0,
        2.7273,
        4.0,
        "G",
        12,
        0.0
      ],
      [
        32.7273,
        1.3636,
        2.0,
        "C",
        13,
        0.0
      ],
      [
        34.0909,
        1.3636,
        2.0,
        "F",
        13,
        2.0
      ],
      [
        35.4545,
        2.7273,
        4.0,
        "G",
        14,
        0.0
      ],
      [
        38.1818,
        1.3636,
        2.0,
        "C",
        15,
        0.0
      ],
      [
        39.5455,
        1.3636,
        2.0,
        "F",
        15,
        2.0
      ],
      [
        40.9091,
        1.3636,
        2.0,
        "G",
        16,
        0.0
      ],
      [
        42.2727,
        1.3636,
        2.0,
        "C",
        16,
        2.0
      ]
    ],
    "melodyEvents": [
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
    ],
    "lyrics": [
      {
        "time": 12.3,
        "endTime": 16.1,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 17.8,
        "endTime": 21.5,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 22.4,
        "endTime": 27.0,
        "text": "Se necesita una poca de gracia",
        "lang": "es",
        "translation": "You need a little bit of grace"
      },
      {
        "time": 28.8,
        "endTime": 32.3,
        "text": "¡Ay, arriba y arriba!",
        "lang": "es",
        "translation": "Oh, up and up we go!"
      },
      {
        "time": 33.9,
        "endTime": 38.0,
        "text": "¡Bamba, bamba! ¡Bamba, bamba!",
        "lang": "es",
        "translation": "Bamba, bamba! Bamba, bamba!"
      },
      {
        "time": 38.4,
        "endTime": 40.0,
        "text": "¡Arriba, arriba!",
        "lang": "es",
        "translation": "Up and up!"
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/la_bamba_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/la_bamba_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional Son Jarocho (Veracruz, Mexico · Public Domain)"
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 3,
    "songId": "aura_lee",
    "isInstrumental": false,
    "title": "Aura Lee",
    "artist": "George R. Poulton (1861)",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "4 Chords: G · A7 · D7 · C",
    "backingStyle": "warm_pad",
    "modeFocus": "both",
    "xpBase": 85,
    "description": "The beloved 1861 American ballad melody with tender legato phrasing and colorful A7 & D7 secondary-dominant harmony.",
    "skills": [
      "Legato Ballad Touch",
      "G · A7 · D7 · C Voicings",
      "Two-Hand Ballad Flow"
    ],
    "p1Sub": "Smooth singing ballad melody in G Major with 1861 PD lyrics",
    "p2Sub": "Rich LH fifths + smooth RH G, A7, D7, and C ballad chords",
    "p3Sub": "Expressive two-hand ballad pairing melody with warm LH dyads",
    "pianoChordMode": "l2_ballad",
    "pianoCombinedLh": "dyad",
    "tempoMults": [
      0.9,
      0.95,
      1.0
    ],
    "bpm": 72.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 12,
    "keySignature": "G",
    "barChords": [
      "G",
      "D7",
      "G → A7",
      "D7 → G",
      "G → A7",
      "D7 → G",
      "G",
      "D7 → G",
      "C → A7",
      "D7 → G",
      "C → D7",
      "G"
    ],
    "chordEvents": [
      [
        0.0,
        3.3333,
        4.0,
        "G",
        1,
        0.0
      ],
      [
        3.3333,
        3.3333,
        4.0,
        "D7",
        2,
        0.0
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
        "A7",
        3,
        2.0
      ],
      [
        10.0,
        1.6667,
        2.0,
        "D7",
        4,
        0.0
      ],
      [
        11.6667,
        1.6667,
        2.0,
        "G",
        4,
        2.0
      ],
      [
        13.3333,
        1.6667,
        2.0,
        "G",
        5,
        0.0
      ],
      [
        15.0,
        1.6667,
        2.0,
        "A7",
        5,
        2.0
      ],
      [
        16.6667,
        1.6667,
        2.0,
        "D7",
        6,
        0.0
      ],
      [
        18.3333,
        1.6667,
        2.0,
        "G",
        6,
        2.0
      ],
      [
        20.0,
        3.3333,
        4.0,
        "G",
        7,
        0.0
      ],
      [
        23.3333,
        1.6667,
        2.0,
        "D7",
        8,
        0.0
      ],
      [
        25.0,
        1.6667,
        2.0,
        "G",
        8,
        2.0
      ],
      [
        26.6667,
        1.6667,
        2.0,
        "C",
        9,
        0.0
      ],
      [
        28.3333,
        1.6667,
        2.0,
        "A7",
        9,
        2.0
      ],
      [
        30.0,
        1.6667,
        2.0,
        "D7",
        10,
        0.0
      ],
      [
        31.6667,
        1.6667,
        2.0,
        "G",
        10,
        2.0
      ],
      [
        33.3333,
        1.6667,
        2.0,
        "C",
        11,
        0.0
      ],
      [
        35.0,
        1.6667,
        2.0,
        "D7",
        11,
        2.0
      ],
      [
        36.6667,
        3.3333,
        4.0,
        "G",
        12,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        6.6667,
        0.3967,
        62,
        "G",
        3,
        0.0
      ],
      [
        7.0833,
        0.3967,
        67,
        "G",
        3,
        0.5
      ],
      [
        7.5,
        0.3967,
        66,
        "G",
        3,
        1.0
      ],
      [
        7.9167,
        0.3967,
        67,
        "G",
        3,
        1.5
      ],
      [
        8.3333,
        0.3967,
        69,
        "A7",
        3,
        2.0
      ],
      [
        8.75,
        0.3967,
        64,
        "A7",
        3,
        2.5
      ],
      [
        9.1667,
        0.8133,
        69,
        "A7",
        3,
        3.0
      ],
      [
        10.0,
        0.3967,
        67,
        "D7",
        4,
        0.0
      ],
      [
        10.4167,
        0.3967,
        66,
        "D7",
        4,
        0.5
      ],
      [
        10.8333,
        0.3967,
        64,
        "D7",
        4,
        1.0
      ],
      [
        11.25,
        0.3967,
        66,
        "D7",
        4,
        1.5
      ],
      [
        11.6667,
        1.6467,
        67,
        "G",
        4,
        2.0
      ],
      [
        13.3333,
        0.3967,
        62,
        "G",
        5,
        0.0
      ],
      [
        13.75,
        0.3967,
        67,
        "G",
        5,
        0.5
      ],
      [
        14.1667,
        0.3967,
        66,
        "G",
        5,
        1.0
      ],
      [
        14.5833,
        0.3967,
        67,
        "G",
        5,
        1.5
      ],
      [
        15.0,
        0.3967,
        69,
        "A7",
        5,
        2.0
      ],
      [
        15.4167,
        0.3967,
        64,
        "A7",
        5,
        2.5
      ],
      [
        15.8333,
        0.8133,
        69,
        "A7",
        5,
        3.0
      ],
      [
        16.6667,
        0.3967,
        67,
        "D7",
        6,
        0.0
      ],
      [
        17.0833,
        0.3967,
        66,
        "D7",
        6,
        0.5
      ],
      [
        17.5,
        0.3967,
        64,
        "D7",
        6,
        1.0
      ],
      [
        17.9167,
        0.3967,
        66,
        "D7",
        6,
        1.5
      ],
      [
        18.3333,
        1.6467,
        67,
        "G",
        6,
        2.0
      ],
      [
        20.0,
        0.3967,
        71,
        "G",
        7,
        0.0
      ],
      [
        20.4167,
        0.3967,
        71,
        "G",
        7,
        0.5
      ],
      [
        20.8333,
        0.8133,
        71,
        "G",
        7,
        1.0
      ],
      [
        21.6667,
        0.3967,
        71,
        "G",
        7,
        2.0
      ],
      [
        22.0833,
        0.3967,
        71,
        "G",
        7,
        2.5
      ],
      [
        22.5,
        0.8133,
        71,
        "G",
        7,
        3.0
      ],
      [
        23.3333,
        0.3967,
        71,
        "D7",
        8,
        0.0
      ],
      [
        23.75,
        0.3967,
        69,
        "D7",
        8,
        0.5
      ],
      [
        24.1667,
        0.3967,
        67,
        "D7",
        8,
        1.0
      ],
      [
        24.5833,
        0.3967,
        69,
        "D7",
        8,
        1.5
      ],
      [
        25.0,
        1.6467,
        71,
        "G",
        8,
        2.0
      ],
      [
        26.6667,
        0.3967,
        71,
        "C",
        9,
        0.0
      ],
      [
        27.0833,
        0.3967,
        71,
        "C",
        9,
        0.5
      ],
      [
        27.5,
        0.3967,
        72,
        "C",
        9,
        1.0
      ],
      [
        27.9167,
        0.3967,
        71,
        "C",
        9,
        1.5
      ],
      [
        28.3333,
        0.3967,
        69,
        "A7",
        9,
        2.0
      ],
      [
        28.75,
        0.3967,
        64,
        "A7",
        9,
        2.5
      ],
      [
        29.1667,
        0.8133,
        69,
        "A7",
        9,
        3.0
      ],
      [
        30.0,
        0.1883,
        67,
        "D7",
        10,
        0.0
      ],
      [
        30.2083,
        0.1883,
        67,
        "D7",
        10,
        0.25
      ],
      [
        30.4167,
        0.3967,
        66,
        "D7",
        10,
        0.5
      ],
      [
        30.8333,
        0.3967,
        64,
        "D7",
        10,
        1.0
      ],
      [
        31.25,
        0.3967,
        66,
        "D7",
        10,
        1.5
      ],
      [
        31.6667,
        1.6467,
        67,
        "G",
        10,
        2.0
      ]
    ],
    "lyrics": [
      {
        "time": 14.1,
        "endTime": 17.2,
        "text": "As the blackbird in the spring",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 17.4,
        "endTime": 20.9,
        "text": "Sat and piped, I heard him sing",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 27.4,
        "endTime": 28.5,
        "text": "Aura Lee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 29.1,
        "endTime": 30.2,
        "text": "Aura Lee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 31.0,
        "endTime": 34.1,
        "text": "Sunshine came along with thee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 34.6,
        "endTime": 39.1,
        "text": "And swallows in the air",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/aura_lee_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/aura_lee_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "George R. Poulton & W. W. Fosdick (1861 · Public Domain)"
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 4,
    "songId": "fur_elise",
    "isInstrumental": true,
    "title": "Für Elise (Easy)",
    "artist": "Ludwig van Beethoven",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "Am · E7 · C · G",
    "backingStyle": "classical_strings",
    "modeFocus": "both",
    "xpBase": 90,
    "description": "Beethoven's unmistakable Bagatelle opening theme arranged gently at 76 BPM over lush orchestral strings, cello, and harp.",
    "skills": [
      "Iconic E5–D#5 Motif",
      "A Minor & E7 Harmony",
      "Level 2 Capstone Performance"
    ],
    "p1Sub": "Beethoven's famous E5–D#5–E5 opening motif in comfortable tempo",
    "p2Sub": "Warm A minor, E7, C, and G two-hand classical chord accompaniment",
    "p3Sub": "Level 2 Capstone: iconic right-hand theme with warm LH bass dyads",
    "pianoChordMode": "l2_waltz",
    "pianoCombinedLh": "dyad",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 76.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 17,
    "keySignature": "Am",
    "barChords": [
      "Am",
      "Am",
      "Am",
      "E7",
      "Am",
      "Am",
      "Am",
      "E7",
      "Am",
      "C",
      "G",
      "Am",
      "E7",
      "Am",
      "Am",
      "E7",
      "Am"
    ],
    "chordEvents": [
      [
        0.0,
        2.3684,
        3.0,
        "Am",
        1,
        0.0
      ],
      [
        2.3684,
        2.3684,
        3.0,
        "Am",
        2,
        0.0
      ],
      [
        4.7368,
        2.3684,
        3.0,
        "Am",
        3,
        0.0
      ],
      [
        7.1053,
        2.3684,
        3.0,
        "E7",
        4,
        0.0
      ],
      [
        9.4737,
        2.3684,
        3.0,
        "Am",
        5,
        0.0
      ],
      [
        11.8421,
        2.3684,
        3.0,
        "Am",
        6,
        0.0
      ],
      [
        14.2105,
        2.3684,
        3.0,
        "Am",
        7,
        0.0
      ],
      [
        16.5789,
        2.3684,
        3.0,
        "E7",
        8,
        0.0
      ],
      [
        18.9474,
        2.3684,
        3.0,
        "Am",
        9,
        0.0
      ],
      [
        21.3158,
        2.3684,
        3.0,
        "C",
        10,
        0.0
      ],
      [
        23.6842,
        2.3684,
        3.0,
        "G",
        11,
        0.0
      ],
      [
        26.0526,
        2.3684,
        3.0,
        "Am",
        12,
        0.0
      ],
      [
        28.4211,
        2.3684,
        3.0,
        "E7",
        13,
        0.0
      ],
      [
        30.7895,
        2.3684,
        3.0,
        "Am",
        14,
        0.0
      ],
      [
        33.1579,
        2.3684,
        3.0,
        "Am",
        15,
        0.0
      ],
      [
        35.5263,
        2.3684,
        3.0,
        "E7",
        16,
        0.0
      ],
      [
        37.8947,
        2.3684,
        3.0,
        "Am",
        17,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        1.5789,
        0.3747,
        76,
        "Am",
        1,
        2.0
      ],
      [
        1.9737,
        0.3747,
        75,
        "Am",
        1,
        2.5
      ],
      [
        2.3684,
        0.3747,
        76,
        "Am",
        2,
        0.0
      ],
      [
        2.7632,
        0.3747,
        75,
        "Am",
        2,
        0.5
      ],
      [
        3.1579,
        0.3747,
        76,
        "Am",
        2,
        1.0
      ],
      [
        3.5526,
        0.3747,
        71,
        "Am",
        2,
        1.5
      ],
      [
        3.9474,
        0.3747,
        74,
        "Am",
        2,
        2.0
      ],
      [
        4.3421,
        0.3747,
        72,
        "Am",
        2,
        2.5
      ],
      [
        4.7368,
        0.7695,
        69,
        "Am",
        3,
        0.0
      ],
      [
        5.9211,
        0.3747,
        60,
        "Am",
        3,
        1.5
      ],
      [
        6.3158,
        0.3747,
        64,
        "Am",
        3,
        2.0
      ],
      [
        6.7105,
        0.3747,
        69,
        "Am",
        3,
        2.5
      ],
      [
        7.1053,
        0.7695,
        71,
        "E7",
        4,
        0.0
      ],
      [
        8.2895,
        0.3747,
        64,
        "E7",
        4,
        1.5
      ],
      [
        8.6842,
        0.3747,
        68,
        "E7",
        4,
        2.0
      ],
      [
        9.0789,
        0.3747,
        71,
        "E7",
        4,
        2.5
      ],
      [
        9.4737,
        0.7695,
        72,
        "Am",
        5,
        0.0
      ],
      [
        10.6579,
        0.3747,
        64,
        "Am",
        5,
        1.5
      ],
      [
        11.0526,
        0.3747,
        76,
        "Am",
        5,
        2.0
      ],
      [
        11.4474,
        0.3747,
        75,
        "Am",
        5,
        2.5
      ],
      [
        11.8421,
        0.3747,
        76,
        "Am",
        6,
        0.0
      ],
      [
        12.2368,
        0.3747,
        75,
        "Am",
        6,
        0.5
      ],
      [
        12.6316,
        0.3747,
        76,
        "Am",
        6,
        1.0
      ],
      [
        13.0263,
        0.3747,
        71,
        "Am",
        6,
        1.5
      ],
      [
        13.4211,
        0.3747,
        74,
        "Am",
        6,
        2.0
      ],
      [
        13.8158,
        0.3747,
        72,
        "Am",
        6,
        2.5
      ],
      [
        14.2105,
        0.7695,
        69,
        "Am",
        7,
        0.0
      ],
      [
        15.3947,
        0.3747,
        60,
        "Am",
        7,
        1.5
      ],
      [
        15.7895,
        0.3747,
        64,
        "Am",
        7,
        2.0
      ],
      [
        16.1842,
        0.3747,
        69,
        "Am",
        7,
        2.5
      ],
      [
        16.5789,
        0.7695,
        71,
        "E7",
        8,
        0.0
      ],
      [
        17.7632,
        0.3747,
        64,
        "E7",
        8,
        1.5
      ],
      [
        18.1579,
        0.3747,
        72,
        "E7",
        8,
        2.0
      ],
      [
        18.5526,
        0.3747,
        71,
        "E7",
        8,
        2.5
      ],
      [
        18.9474,
        0.7695,
        69,
        "Am",
        9,
        0.0
      ],
      [
        20.1316,
        0.3747,
        71,
        "Am",
        9,
        1.5
      ],
      [
        20.5263,
        0.3747,
        72,
        "Am",
        9,
        2.0
      ],
      [
        20.9211,
        0.3747,
        74,
        "Am",
        9,
        2.5
      ],
      [
        21.3158,
        1.1642,
        76,
        "C",
        10,
        0.0
      ],
      [
        22.5,
        0.3747,
        67,
        "C",
        10,
        1.5
      ],
      [
        22.8947,
        0.3747,
        77,
        "C",
        10,
        2.0
      ],
      [
        23.2895,
        0.3747,
        76,
        "C",
        10,
        2.5
      ],
      [
        23.6842,
        1.1642,
        74,
        "G",
        11,
        0.0
      ],
      [
        24.8684,
        0.3747,
        65,
        "G",
        11,
        1.5
      ],
      [
        25.2632,
        0.3747,
        76,
        "G",
        11,
        2.0
      ],
      [
        25.6579,
        0.3747,
        74,
        "G",
        11,
        2.5
      ],
      [
        26.0526,
        1.1642,
        72,
        "Am",
        12,
        0.0
      ],
      [
        27.2368,
        0.3747,
        64,
        "Am",
        12,
        1.5
      ],
      [
        27.6316,
        0.3747,
        74,
        "Am",
        12,
        2.0
      ],
      [
        28.0263,
        0.3747,
        72,
        "Am",
        12,
        2.5
      ],
      [
        28.4211,
        1.1642,
        71,
        "E7",
        13,
        0.0
      ],
      [
        29.6053,
        0.3747,
        64,
        "E7",
        13,
        1.5
      ],
      [
        30.0,
        0.3747,
        76,
        "E7",
        13,
        2.0
      ],
      [
        30.3947,
        0.3747,
        75,
        "E7",
        13,
        2.5
      ],
      [
        30.7895,
        0.3747,
        76,
        "Am",
        14,
        0.0
      ],
      [
        31.1842,
        0.3747,
        75,
        "Am",
        14,
        0.5
      ],
      [
        31.5789,
        0.3747,
        76,
        "Am",
        14,
        1.0
      ],
      [
        31.9737,
        0.3747,
        71,
        "Am",
        14,
        1.5
      ],
      [
        32.3684,
        0.3747,
        74,
        "Am",
        14,
        2.0
      ],
      [
        32.7632,
        0.3747,
        72,
        "Am",
        14,
        2.5
      ],
      [
        33.1579,
        0.7695,
        69,
        "Am",
        15,
        0.0
      ],
      [
        34.3421,
        0.3747,
        60,
        "Am",
        15,
        1.5
      ],
      [
        34.7368,
        0.3747,
        64,
        "Am",
        15,
        2.0
      ],
      [
        35.1316,
        0.3747,
        69,
        "Am",
        15,
        2.5
      ],
      [
        35.5263,
        0.7695,
        71,
        "E7",
        16,
        0.0
      ],
      [
        36.7105,
        0.3747,
        64,
        "E7",
        16,
        1.5
      ],
      [
        37.1053,
        0.3747,
        72,
        "E7",
        16,
        2.0
      ],
      [
        37.5,
        0.3747,
        71,
        "E7",
        16,
        2.5
      ],
      [
        37.8947,
        2.3484,
        69,
        "Am",
        17,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/fur_elise_pno_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Ludwig van Beethoven (WoO 59, 1810 · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 1,
    "songId": "ode_to_joy",
    "isInstrumental": true,
    "title": "Ode to Joy",
    "artist": "Ludwig van Beethoven",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "2 Chords: C · G7",
    "backingStyle": "classical_strings",
    "modeFocus": "both",
    "xpBase": 55,
    "description": "The world's friendliest first ukulele melody — frets 0–3 and only two open chords (C & G7) backed by a warm chamber ensemble.",
    "skills": [
      "Frets 0–3 5-Note Tab",
      "2-Chord C & G7 Switches",
      "Beat-1 Chord + Melody"
    ],
    "p1Sub": "Super easy frets 0–3 Beethoven melody across C & E strings",
    "p2Sub": "Relaxed half-note C & G7 down-strums locked to chamber strings",
    "p3Sub": "Beat-1 C & G7 chord strums framing Beethoven's famous melody",
    "strumPattern": "half_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 84.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "G7",
      "C",
      "C → G7",
      "C",
      "G7",
      "C",
      "G7 → C",
      "G7",
      "G7",
      "G7",
      "C → G7",
      "C",
      "G7",
      "C",
      "G7 → C"
    ],
    "chordEvents": [
      [
        0.0,
        2.8571,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        2.8571,
        2.8571,
        4.0,
        "G7",
        2,
        0.0
      ],
      [
        5.7143,
        2.8571,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        8.5714,
        1.4286,
        2.0,
        "C",
        4,
        0.0
      ],
      [
        10.0,
        1.4286,
        2.0,
        "G7",
        4,
        2.0
      ],
      [
        11.4286,
        2.8571,
        4.0,
        "C",
        5,
        0.0
      ],
      [
        14.2857,
        2.8571,
        4.0,
        "G7",
        6,
        0.0
      ],
      [
        17.1429,
        2.8571,
        4.0,
        "C",
        7,
        0.0
      ],
      [
        20.0,
        1.4286,
        2.0,
        "G7",
        8,
        0.0
      ],
      [
        21.4286,
        1.4286,
        2.0,
        "C",
        8,
        2.0
      ],
      [
        22.8571,
        2.8571,
        4.0,
        "G7",
        9,
        0.0
      ],
      [
        25.7143,
        2.8571,
        4.0,
        "G7",
        10,
        0.0
      ],
      [
        28.5714,
        2.8571,
        4.0,
        "G7",
        11,
        0.0
      ],
      [
        31.4286,
        1.4286,
        2.0,
        "C",
        12,
        0.0
      ],
      [
        32.8571,
        1.4286,
        2.0,
        "G7",
        12,
        2.0
      ],
      [
        34.2857,
        2.8571,
        4.0,
        "C",
        13,
        0.0
      ],
      [
        37.1429,
        2.8571,
        4.0,
        "G7",
        14,
        0.0
      ],
      [
        40.0,
        2.8571,
        4.0,
        "C",
        15,
        0.0
      ],
      [
        42.8571,
        1.4286,
        2.0,
        "G7",
        16,
        0.0
      ],
      [
        44.2857,
        1.4286,
        2.0,
        "C",
        16,
        2.0
      ]
    ],
    "melodyEvents": [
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
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/ode_to_joy_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Ludwig van Beethoven (Symphony No. 9, 1824 · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 2,
    "songId": "frere_jacques",
    "isInstrumental": false,
    "title": "Frère Jacques",
    "artist": "Traditional French Folk",
    "language": "French",
    "languageCode": "FR",
    "chordSummary": "2 Chords: C · G7",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 60,
    "description": "Classic French folk round with synced French + English lyrics, easy open-position tab, and steady C & G7 half-note strums.",
    "skills": [
      "Open-Position C4–A4 Tab",
      "Smooth C ↔ G7 Half-Strums",
      "Synced Vocal Play-Along"
    ],
    "p1Sub": "Easy open-position melody tab with synced French + EN lyrics",
    "p2Sub": "Steady half-note C & G7 down-strums with the acoustic band",
    "p3Sub": "Combine beat-1 C & G7 strums with crisp melodic fills",
    "strumPattern": "half_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 84.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 14,
    "keySignature": "C",
    "barChords": [
      "C",
      "G7",
      "C",
      "C",
      "C → G7",
      "C → G7",
      "G7 → C",
      "G7 → C",
      "C",
      "C",
      "G7 → C",
      "G7 → C",
      "C",
      "C"
    ],
    "chordEvents": [
      [
        0.0,
        2.8571,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        2.8571,
        2.8571,
        4.0,
        "G7",
        2,
        0.0
      ],
      [
        5.7143,
        2.8571,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        8.5714,
        2.8571,
        4.0,
        "C",
        4,
        0.0
      ],
      [
        11.4286,
        1.4286,
        2.0,
        "C",
        5,
        0.0
      ],
      [
        12.8571,
        1.4286,
        2.0,
        "G7",
        5,
        2.0
      ],
      [
        14.2857,
        1.4286,
        2.0,
        "C",
        6,
        0.0
      ],
      [
        15.7143,
        1.4286,
        2.0,
        "G7",
        6,
        2.0
      ],
      [
        17.1429,
        1.4286,
        2.0,
        "G7",
        7,
        0.0
      ],
      [
        18.5714,
        1.4286,
        2.0,
        "C",
        7,
        2.0
      ],
      [
        20.0,
        1.4286,
        2.0,
        "G7",
        8,
        0.0
      ],
      [
        21.4286,
        1.4286,
        2.0,
        "C",
        8,
        2.0
      ],
      [
        22.8571,
        2.8571,
        4.0,
        "C",
        9,
        0.0
      ],
      [
        25.7143,
        2.8571,
        4.0,
        "C",
        10,
        0.0
      ],
      [
        28.5714,
        1.4286,
        2.0,
        "G7",
        11,
        0.0
      ],
      [
        30.0,
        1.4286,
        2.0,
        "C",
        11,
        2.0
      ],
      [
        31.4286,
        1.4286,
        2.0,
        "G7",
        12,
        0.0
      ],
      [
        32.8571,
        1.4286,
        2.0,
        "C",
        12,
        2.0
      ],
      [
        34.2857,
        2.8571,
        4.0,
        "C",
        13,
        0.0
      ],
      [
        37.1429,
        2.8571,
        4.0,
        "C",
        14,
        0.0
      ]
    ],
    "melodyEvents": [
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
        62,
        "C",
        3,
        1.0
      ],
      [
        7.1429,
        0.6943,
        64,
        "C",
        3,
        2.0
      ],
      [
        7.8571,
        0.6943,
        60,
        "C",
        3,
        3.0
      ],
      [
        8.5714,
        0.6943,
        60,
        "C",
        4,
        0.0
      ],
      [
        9.2857,
        0.6943,
        62,
        "C",
        4,
        1.0
      ],
      [
        10.0,
        0.6943,
        64,
        "C",
        4,
        2.0
      ],
      [
        10.7143,
        0.6943,
        60,
        "C",
        4,
        3.0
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
        65,
        "C",
        5,
        1.0
      ],
      [
        12.8571,
        1.4086,
        67,
        "G7",
        5,
        2.0
      ],
      [
        14.2857,
        0.6943,
        64,
        "C",
        6,
        0.0
      ],
      [
        15.0,
        0.6943,
        65,
        "C",
        6,
        1.0
      ],
      [
        15.7143,
        1.4086,
        67,
        "G7",
        6,
        2.0
      ],
      [
        17.1429,
        0.3371,
        67,
        "G7",
        7,
        0.0
      ],
      [
        17.5,
        0.3371,
        69,
        "G7",
        7,
        0.5
      ],
      [
        17.8571,
        0.3371,
        67,
        "G7",
        7,
        1.0
      ],
      [
        18.2143,
        0.3371,
        65,
        "G7",
        7,
        1.5
      ],
      [
        18.5714,
        0.6943,
        64,
        "C",
        7,
        2.0
      ],
      [
        19.2857,
        0.6943,
        60,
        "C",
        7,
        3.0
      ],
      [
        20.0,
        0.3371,
        67,
        "G7",
        8,
        0.0
      ],
      [
        20.3571,
        0.3371,
        69,
        "G7",
        8,
        0.5
      ],
      [
        20.7143,
        0.3371,
        67,
        "G7",
        8,
        1.0
      ],
      [
        21.0714,
        0.3371,
        65,
        "G7",
        8,
        1.5
      ],
      [
        21.4286,
        0.6943,
        64,
        "C",
        8,
        2.0
      ],
      [
        22.1429,
        0.6943,
        60,
        "C",
        8,
        3.0
      ],
      [
        22.8571,
        0.6943,
        60,
        "C",
        9,
        0.0
      ],
      [
        23.5714,
        0.6943,
        67,
        "C",
        9,
        1.0
      ],
      [
        24.2857,
        1.4086,
        60,
        "C",
        9,
        2.0
      ],
      [
        25.7143,
        0.6943,
        60,
        "C",
        10,
        0.0
      ],
      [
        26.4286,
        0.6943,
        67,
        "C",
        10,
        1.0
      ],
      [
        27.1429,
        1.4086,
        60,
        "C",
        10,
        2.0
      ],
      [
        28.5714,
        0.3371,
        67,
        "G7",
        11,
        0.0
      ],
      [
        28.9286,
        0.3371,
        69,
        "G7",
        11,
        0.5
      ],
      [
        29.2857,
        0.3371,
        67,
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
        "C",
        11,
        2.0
      ],
      [
        30.7143,
        0.6943,
        60,
        "C",
        11,
        3.0
      ],
      [
        31.4286,
        0.3371,
        67,
        "G7",
        12,
        0.0
      ],
      [
        31.7857,
        0.3371,
        69,
        "G7",
        12,
        0.5
      ],
      [
        32.1429,
        0.3371,
        67,
        "G7",
        12,
        1.0
      ],
      [
        32.5,
        0.3371,
        65,
        "G7",
        12,
        1.5
      ],
      [
        32.8571,
        0.6943,
        64,
        "C",
        12,
        2.0
      ],
      [
        33.5714,
        0.6943,
        60,
        "C",
        12,
        3.0
      ],
      [
        34.2857,
        0.6943,
        60,
        "C",
        13,
        0.0
      ],
      [
        35.0,
        0.6943,
        67,
        "C",
        13,
        1.0
      ],
      [
        35.7143,
        1.4086,
        60,
        "C",
        13,
        2.0
      ],
      [
        37.1429,
        0.6943,
        60,
        "C",
        14,
        0.0
      ],
      [
        37.8571,
        0.6943,
        67,
        "C",
        14,
        1.0
      ],
      [
        38.5714,
        1.4086,
        60,
        "C",
        14,
        2.0
      ]
    ],
    "lyrics": [
      {
        "time": 11.4,
        "endTime": 13.7,
        "text": "Frère Jacques, dormez-vous?",
        "lang": "fr",
        "translation": "Brother John, are you sleeping?"
      },
      {
        "time": 14.2,
        "endTime": 16.5,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 17.0,
        "endTime": 19.0,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 19.6,
        "endTime": 21.8,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      },
      {
        "time": 22.8,
        "endTime": 26.0,
        "text": "Din, dan, don! Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong! Ding, dang, dong!"
      },
      {
        "time": 28.4,
        "endTime": 30.7,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 31.0,
        "endTime": 33.6,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 33.7,
        "endTime": 36.0,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/frere_jacques_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/frere_jacques_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional French Folk (18th Century · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 3,
    "songId": "oh_susanna",
    "isInstrumental": false,
    "title": "Oh! Susanna",
    "artist": "Stephen Foster (1848)",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "3 Chords: C · F · G7",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 65,
    "description": "Cheerful American country-folk singalong introducing the essential three-chord ukulele family: C, F, and G7!",
    "skills": [
      "C · F · G7 Trio",
      "Quarter-Note Country Drive",
      "1st-Position Folk Tab"
    ],
    "p1Sub": "Bouncy 1st-position C Major melody tab with synced lyrics",
    "p2Sub": "Upbeat quarter-note down-strums across C, F, and G7",
    "p3Sub": "Chord-melody campfire groove linking C–F–G7 strums & hooks",
    "strumPattern": "quarter_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 88.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 17,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "C",
      "C",
      "G7",
      "C",
      "C",
      "C → G7",
      "C",
      "F",
      "F",
      "C",
      "G7",
      "C",
      "C",
      "C → G7",
      "C"
    ],
    "chordEvents": [
      [
        0.0,
        2.7273,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        2.7273,
        2.7273,
        4.0,
        "C",
        2,
        0.0
      ],
      [
        5.4545,
        2.7273,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        8.1818,
        2.7273,
        4.0,
        "C",
        4,
        0.0
      ],
      [
        10.9091,
        2.7273,
        4.0,
        "G7",
        5,
        0.0
      ],
      [
        13.6364,
        2.7273,
        4.0,
        "C",
        6,
        0.0
      ],
      [
        16.3636,
        2.7273,
        4.0,
        "C",
        7,
        0.0
      ],
      [
        19.0909,
        1.3636,
        2.0,
        "C",
        8,
        0.0
      ],
      [
        20.4545,
        1.3636,
        2.0,
        "G7",
        8,
        2.0
      ],
      [
        21.8182,
        2.7273,
        4.0,
        "C",
        9,
        0.0
      ],
      [
        24.5455,
        2.7273,
        4.0,
        "F",
        10,
        0.0
      ],
      [
        27.2727,
        2.7273,
        4.0,
        "F",
        11,
        0.0
      ],
      [
        30.0,
        2.7273,
        4.0,
        "C",
        12,
        0.0
      ],
      [
        32.7273,
        2.7273,
        4.0,
        "G7",
        13,
        0.0
      ],
      [
        35.4545,
        2.7273,
        4.0,
        "C",
        14,
        0.0
      ],
      [
        38.1818,
        2.7273,
        4.0,
        "C",
        15,
        0.0
      ],
      [
        40.9091,
        1.3636,
        2.0,
        "C",
        16,
        0.0
      ],
      [
        42.2727,
        1.3636,
        2.0,
        "G7",
        16,
        2.0
      ],
      [
        43.6364,
        2.7273,
        4.0,
        "C",
        17,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        2.0455,
        0.3209,
        60,
        "C",
        1,
        3.0
      ],
      [
        2.3864,
        0.3209,
        62,
        "C",
        1,
        3.5
      ],
      [
        2.7273,
        0.6618,
        64,
        "C",
        2,
        0.0
      ],
      [
        3.4091,
        0.6618,
        67,
        "C",
        2,
        1.0
      ],
      [
        4.0909,
        1.0027,
        67,
        "C",
        2,
        2.0
      ],
      [
        5.1136,
        0.3209,
        69,
        "C",
        2,
        3.5
      ],
      [
        5.4545,
        0.6618,
        67,
        "C",
        3,
        0.0
      ],
      [
        6.1364,
        0.6618,
        64,
        "C",
        3,
        1.0
      ],
      [
        6.8182,
        1.0027,
        60,
        "C",
        3,
        2.0
      ],
      [
        7.8409,
        0.3209,
        62,
        "C",
        3,
        3.5
      ],
      [
        8.1818,
        0.6618,
        64,
        "C",
        4,
        0.0
      ],
      [
        8.8636,
        0.6618,
        64,
        "C",
        4,
        1.0
      ],
      [
        9.5455,
        0.6618,
        62,
        "C",
        4,
        2.0
      ],
      [
        10.2273,
        0.6618,
        60,
        "C",
        4,
        3.0
      ],
      [
        10.9091,
        2.0255,
        62,
        "G7",
        5,
        0.0
      ],
      [
        12.9545,
        0.3209,
        60,
        "G7",
        5,
        3.0
      ],
      [
        13.2955,
        0.3209,
        62,
        "G7",
        5,
        3.5
      ],
      [
        13.6364,
        0.6618,
        64,
        "C",
        6,
        0.0
      ],
      [
        14.3182,
        0.6618,
        67,
        "C",
        6,
        1.0
      ],
      [
        15.0,
        1.0027,
        67,
        "C",
        6,
        2.0
      ],
      [
        16.0227,
        0.3209,
        69,
        "C",
        6,
        3.5
      ],
      [
        16.3636,
        0.6618,
        67,
        "C",
        7,
        0.0
      ],
      [
        17.0455,
        0.6618,
        64,
        "C",
        7,
        1.0
      ],
      [
        17.7273,
        1.0027,
        60,
        "C",
        7,
        2.0
      ],
      [
        18.75,
        0.3209,
        62,
        "C",
        7,
        3.5
      ],
      [
        19.0909,
        0.6618,
        64,
        "C",
        8,
        0.0
      ],
      [
        19.7727,
        0.6618,
        64,
        "C",
        8,
        1.0
      ],
      [
        20.4545,
        0.6618,
        62,
        "G7",
        8,
        2.0
      ],
      [
        21.1364,
        0.6618,
        62,
        "G7",
        8,
        3.0
      ],
      [
        21.8182,
        2.7073,
        60,
        "C",
        9,
        0.0
      ],
      [
        24.5455,
        1.3436,
        65,
        "F",
        10,
        0.0
      ],
      [
        25.9091,
        1.3436,
        65,
        "F",
        10,
        2.0
      ],
      [
        27.2727,
        0.6618,
        69,
        "F",
        11,
        0.0
      ],
      [
        27.9545,
        1.3436,
        69,
        "F",
        11,
        1.0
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
        0.6618,
        67,
        "C",
        12,
        0.0
      ],
      [
        30.6818,
        0.6618,
        67,
        "C",
        12,
        1.0
      ],
      [
        31.3636,
        0.6618,
        64,
        "C",
        12,
        2.0
      ],
      [
        32.0455,
        0.6618,
        60,
        "C",
        12,
        3.0
      ],
      [
        32.7273,
        2.0255,
        62,
        "G7",
        13,
        0.0
      ],
      [
        34.7727,
        0.3209,
        60,
        "G7",
        13,
        3.0
      ],
      [
        35.1136,
        0.3209,
        62,
        "G7",
        13,
        3.5
      ],
      [
        35.4545,
        0.6618,
        64,
        "C",
        14,
        0.0
      ],
      [
        36.1364,
        0.6618,
        67,
        "C",
        14,
        1.0
      ],
      [
        36.8182,
        1.0027,
        67,
        "C",
        14,
        2.0
      ],
      [
        37.8409,
        0.3209,
        69,
        "C",
        14,
        3.5
      ],
      [
        38.1818,
        0.6618,
        67,
        "C",
        15,
        0.0
      ],
      [
        38.8636,
        0.6618,
        64,
        "C",
        15,
        1.0
      ],
      [
        39.5455,
        1.0027,
        60,
        "C",
        15,
        2.0
      ],
      [
        40.5682,
        0.3209,
        62,
        "C",
        15,
        3.5
      ],
      [
        40.9091,
        0.6618,
        64,
        "C",
        16,
        0.0
      ],
      [
        41.5909,
        0.6618,
        64,
        "C",
        16,
        1.0
      ],
      [
        42.2727,
        0.6618,
        62,
        "G7",
        16,
        2.0
      ],
      [
        42.9545,
        0.6618,
        62,
        "G7",
        16,
        3.0
      ],
      [
        43.6364,
        2.7073,
        60,
        "C",
        17,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 2.3,
        "endTime": 7.3,
        "text": "I come from Alabama with my banjo on my knee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.2,
        "endTime": 18.2,
        "text": "I come from Alabama with my banjo on my knee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 24.5,
        "endTime": 29.9,
        "text": "Oh! Susanna, oh don't you cry for me",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 35.0,
        "endTime": 40.0,
        "text": "For I come from Alabama with my banjo on my knee",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/oh_susanna_uku_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/oh_susanna_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Stephen Foster (1848 · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 4,
    "songId": "sakura_sakura",
    "isInstrumental": true,
    "title": "Sakura Sakura",
    "artist": "Traditional Japanese (Edo Period)",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "3 Chords: Am · Dm · E7",
    "backingStyle": "classical_strings",
    "modeFocus": "solo",
    "xpBase": 70,
    "description": "Serene traditional Japanese cherry-blossom melody using pure pentatonic frets 0–3 over soothing flute, harp, and cello.",
    "skills": [
      "A-Minor Pentatonic Tab",
      "Am · Dm · E7 Open Chords",
      "Resonant Whole-Note Strums"
    ],
    "p1Sub": "Meditative frets 0–3 pentatonic cherry-blossom melody",
    "p2Sub": "Lush whole-note Am, Dm, and E7 down-strums letting strings ring",
    "p3Sub": "Level 1 Capstone: serene chord swells framing Sakura melody",
    "strumPattern": "whole_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 74.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 14,
    "keySignature": "Am",
    "barChords": [
      "Am",
      "Am",
      "Am",
      "Dm",
      "Am",
      "E7",
      "Am",
      "Dm",
      "Am",
      "E7",
      "Am",
      "Am",
      "Dm",
      "Am"
    ],
    "chordEvents": [
      [
        0.0,
        3.2432,
        4.0,
        "Am",
        1,
        0.0
      ],
      [
        3.2432,
        3.2432,
        4.0,
        "Am",
        2,
        0.0
      ],
      [
        6.4865,
        3.2432,
        4.0,
        "Am",
        3,
        0.0
      ],
      [
        9.7297,
        3.2432,
        4.0,
        "Dm",
        4,
        0.0
      ],
      [
        12.973,
        3.2432,
        4.0,
        "Am",
        5,
        0.0
      ],
      [
        16.2162,
        3.2432,
        4.0,
        "E7",
        6,
        0.0
      ],
      [
        19.4595,
        3.2432,
        4.0,
        "Am",
        7,
        0.0
      ],
      [
        22.7027,
        3.2432,
        4.0,
        "Dm",
        8,
        0.0
      ],
      [
        25.9459,
        3.2432,
        4.0,
        "Am",
        9,
        0.0
      ],
      [
        29.1892,
        3.2432,
        4.0,
        "E7",
        10,
        0.0
      ],
      [
        32.4324,
        3.2432,
        4.0,
        "Am",
        11,
        0.0
      ],
      [
        35.6757,
        3.2432,
        4.0,
        "Am",
        12,
        0.0
      ],
      [
        38.9189,
        3.2432,
        4.0,
        "Dm",
        13,
        0.0
      ],
      [
        42.1622,
        3.2432,
        4.0,
        "Am",
        14,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        0.0,
        0.7908,
        69,
        "Am",
        1,
        0.0
      ],
      [
        0.8108,
        0.7908,
        69,
        "Am",
        1,
        1.0
      ],
      [
        1.6216,
        1.6016,
        71,
        "Am",
        1,
        2.0
      ],
      [
        3.2432,
        0.7908,
        69,
        "Am",
        2,
        0.0
      ],
      [
        4.0541,
        0.7908,
        69,
        "Am",
        2,
        1.0
      ],
      [
        4.8649,
        1.6016,
        71,
        "Am",
        2,
        2.0
      ],
      [
        6.4865,
        0.7908,
        69,
        "Am",
        3,
        0.0
      ],
      [
        7.2973,
        0.7908,
        71,
        "Am",
        3,
        1.0
      ],
      [
        8.1081,
        0.7908,
        72,
        "Am",
        3,
        2.0
      ],
      [
        8.9189,
        0.7908,
        71,
        "Am",
        3,
        3.0
      ],
      [
        9.7297,
        0.7908,
        69,
        "Dm",
        4,
        0.0
      ],
      [
        10.5405,
        0.3854,
        71,
        "Dm",
        4,
        1.0
      ],
      [
        10.9459,
        0.3854,
        69,
        "Dm",
        4,
        1.5
      ],
      [
        11.3514,
        1.6016,
        65,
        "Dm",
        4,
        2.0
      ],
      [
        12.973,
        0.7908,
        64,
        "Am",
        5,
        0.0
      ],
      [
        13.7838,
        0.7908,
        60,
        "Am",
        5,
        1.0
      ],
      [
        14.5946,
        0.7908,
        64,
        "Am",
        5,
        2.0
      ],
      [
        15.4054,
        0.7908,
        65,
        "Am",
        5,
        3.0
      ],
      [
        16.2162,
        0.7908,
        64,
        "E7",
        6,
        0.0
      ],
      [
        17.027,
        0.3854,
        65,
        "E7",
        6,
        1.0
      ],
      [
        17.4324,
        0.3854,
        64,
        "E7",
        6,
        1.5
      ],
      [
        17.8378,
        1.6016,
        64,
        "E7",
        6,
        2.0
      ],
      [
        19.4595,
        0.7908,
        69,
        "Am",
        7,
        0.0
      ],
      [
        20.2703,
        0.7908,
        71,
        "Am",
        7,
        1.0
      ],
      [
        21.0811,
        0.7908,
        72,
        "Am",
        7,
        2.0
      ],
      [
        21.8919,
        0.7908,
        71,
        "Am",
        7,
        3.0
      ],
      [
        22.7027,
        0.7908,
        69,
        "Dm",
        8,
        0.0
      ],
      [
        23.5135,
        0.3854,
        71,
        "Dm",
        8,
        1.0
      ],
      [
        23.9189,
        0.3854,
        69,
        "Dm",
        8,
        1.5
      ],
      [
        24.3243,
        1.6016,
        65,
        "Dm",
        8,
        2.0
      ],
      [
        25.9459,
        0.7908,
        64,
        "Am",
        9,
        0.0
      ],
      [
        26.7568,
        0.7908,
        60,
        "Am",
        9,
        1.0
      ],
      [
        27.5676,
        0.7908,
        64,
        "Am",
        9,
        2.0
      ],
      [
        28.3784,
        0.7908,
        65,
        "Am",
        9,
        3.0
      ],
      [
        29.1892,
        0.7908,
        64,
        "E7",
        10,
        0.0
      ],
      [
        30.0,
        0.3854,
        65,
        "E7",
        10,
        1.0
      ],
      [
        30.4054,
        0.3854,
        64,
        "E7",
        10,
        1.5
      ],
      [
        30.8108,
        1.6016,
        64,
        "E7",
        10,
        2.0
      ],
      [
        32.4324,
        0.7908,
        69,
        "Am",
        11,
        0.0
      ],
      [
        33.2432,
        0.7908,
        69,
        "Am",
        11,
        1.0
      ],
      [
        34.0541,
        1.6016,
        71,
        "Am",
        11,
        2.0
      ],
      [
        35.6757,
        0.7908,
        69,
        "Am",
        12,
        0.0
      ],
      [
        36.4865,
        0.7908,
        69,
        "Am",
        12,
        1.0
      ],
      [
        37.2973,
        1.6016,
        71,
        "Am",
        12,
        2.0
      ],
      [
        38.9189,
        0.7908,
        64,
        "Dm",
        13,
        0.0
      ],
      [
        39.7297,
        0.7908,
        65,
        "Dm",
        13,
        1.0
      ],
      [
        40.5405,
        0.3854,
        71,
        "Dm",
        13,
        2.0
      ],
      [
        40.9459,
        0.3854,
        69,
        "Dm",
        13,
        2.5
      ],
      [
        41.3514,
        0.7908,
        65,
        "Dm",
        13,
        3.0
      ],
      [
        42.1622,
        3.2232,
        64,
        "Am",
        14,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/sakura_sakura_uku_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional Japanese (Edo Period · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 1,
    "songId": "amazing_grace",
    "isInstrumental": false,
    "title": "Amazing Grace",
    "artist": "Traditional (New Britain)",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "3 Chords: G · C · D",
    "backingStyle": "waltz_chamber",
    "modeFocus": "both",
    "xpBase": 75,
    "description": "Timeless 3/4 waltz classic building clean G, C, and D open ukulele shapes with a gentle Down-Up waltz sway.",
    "skills": [
      "3/4 Hymn Waltz (D - U)",
      "G · C · D Chord Changes",
      "Singing Ukulele Melody"
    ],
    "p1Sub": "Expressive frets 0–5 G Major melody with synced vocal lyrics",
    "p2Sub": "Gentle 3/4 D - U waltz strumming across G, C, and D",
    "p3Sub": "Beat-1 3/4 chord strums interwoven with the iconic hymn melody",
    "strumPattern": "waltz_gentle_34",
    "combinedStrumPattern": "anchor_34",
    "tempoMults": [
      0.9,
      0.95,
      1.0
    ],
    "bpm": 68.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 17,
    "keySignature": "G",
    "barChords": [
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
    ],
    "chordEvents": [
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
    ],
    "melodyEvents": [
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
    ],
    "lyrics": [
      {
        "time": 1.6,
        "endTime": 5.3,
        "text": "Amazing grace",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 6.9,
        "endTime": 10.0,
        "text": "How sweet the sound",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.0,
        "endTime": 16.4,
        "text": "That saved",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 22.6,
        "endTime": 25.6,
        "text": "I once was lost",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 28.2,
        "endTime": 31.1,
        "text": "But now am found",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.6,
        "endTime": 36.7,
        "text": "Was blind",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 38.1,
        "endTime": 42.0,
        "text": "But now I see",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/amazing_grace_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/amazing_grace_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "John Newton / William Walker (1779 / 1835 · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 2,
    "songId": "la_bamba",
    "isInstrumental": false,
    "title": "La Bamba",
    "artist": "Traditional Mexican Folk",
    "language": "Spanish",
    "languageCode": "ES",
    "chordSummary": "3 Chords: C · F · G",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 80,
    "description": "Festive Spanish folk-rock favorite with synced Spanish + English subtitles, easy C–F–G changes, and upbeat D–DU strums.",
    "skills": [
      "D - D U Latin Groove",
      "Fast C · F · G Half-Bars",
      "Frets 0–3 Hook Picking"
    ],
    "p1Sub": "Iconic frets 0–3 vocal melody & riff in C Major",
    "p2Sub": "Upbeat D - D U | D - D U groove on C, F, and G",
    "p3Sub": "Downbeat C–F–G strums combined with punchy vocal hook fills",
    "strumPattern": "la_bamba_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 88.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G → C"
    ],
    "chordEvents": [
      [
        0.0,
        1.3636,
        2.0,
        "C",
        1,
        0.0
      ],
      [
        1.3636,
        1.3636,
        2.0,
        "F",
        1,
        2.0
      ],
      [
        2.7273,
        2.7273,
        4.0,
        "G",
        2,
        0.0
      ],
      [
        5.4545,
        1.3636,
        2.0,
        "C",
        3,
        0.0
      ],
      [
        6.8182,
        1.3636,
        2.0,
        "F",
        3,
        2.0
      ],
      [
        8.1818,
        2.7273,
        4.0,
        "G",
        4,
        0.0
      ],
      [
        10.9091,
        1.3636,
        2.0,
        "C",
        5,
        0.0
      ],
      [
        12.2727,
        1.3636,
        2.0,
        "F",
        5,
        2.0
      ],
      [
        13.6364,
        2.7273,
        4.0,
        "G",
        6,
        0.0
      ],
      [
        16.3636,
        1.3636,
        2.0,
        "C",
        7,
        0.0
      ],
      [
        17.7273,
        1.3636,
        2.0,
        "F",
        7,
        2.0
      ],
      [
        19.0909,
        2.7273,
        4.0,
        "G",
        8,
        0.0
      ],
      [
        21.8182,
        1.3636,
        2.0,
        "C",
        9,
        0.0
      ],
      [
        23.1818,
        1.3636,
        2.0,
        "F",
        9,
        2.0
      ],
      [
        24.5455,
        2.7273,
        4.0,
        "G",
        10,
        0.0
      ],
      [
        27.2727,
        1.3636,
        2.0,
        "C",
        11,
        0.0
      ],
      [
        28.6364,
        1.3636,
        2.0,
        "F",
        11,
        2.0
      ],
      [
        30.0,
        2.7273,
        4.0,
        "G",
        12,
        0.0
      ],
      [
        32.7273,
        1.3636,
        2.0,
        "C",
        13,
        0.0
      ],
      [
        34.0909,
        1.3636,
        2.0,
        "F",
        13,
        2.0
      ],
      [
        35.4545,
        2.7273,
        4.0,
        "G",
        14,
        0.0
      ],
      [
        38.1818,
        1.3636,
        2.0,
        "C",
        15,
        0.0
      ],
      [
        39.5455,
        1.3636,
        2.0,
        "F",
        15,
        2.0
      ],
      [
        40.9091,
        1.3636,
        2.0,
        "G",
        16,
        0.0
      ],
      [
        42.2727,
        1.3636,
        2.0,
        "C",
        16,
        2.0
      ]
    ],
    "melodyEvents": [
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
    ],
    "lyrics": [
      {
        "time": 12.3,
        "endTime": 16.1,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 17.8,
        "endTime": 21.5,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 22.4,
        "endTime": 27.0,
        "text": "Se necesita una poca de gracia",
        "lang": "es",
        "translation": "You need a little bit of grace"
      },
      {
        "time": 28.8,
        "endTime": 32.3,
        "text": "¡Ay, arriba y arriba!",
        "lang": "es",
        "translation": "Oh, up and up we go!"
      },
      {
        "time": 33.9,
        "endTime": 38.0,
        "text": "¡Bamba, bamba! ¡Bamba, bamba!",
        "lang": "es",
        "translation": "Bamba, bamba! Bamba, bamba!"
      },
      {
        "time": 38.4,
        "endTime": 40.0,
        "text": "¡Arriba, arriba!",
        "lang": "es",
        "translation": "Up and up!"
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/la_bamba_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/la_bamba_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional Son Jarocho (Veracruz, Mexico · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 3,
    "songId": "aloha_oe",
    "isInstrumental": false,
    "title": "Aloha ʻOe",
    "artist": "Queen Liliʻuokalani (1878)",
    "language": "Hawaiian/English",
    "languageCode": "HAW",
    "chordSummary": "3 Chords: C · F · G7",
    "backingStyle": "warm_pad",
    "modeFocus": "both",
    "xpBase": 85,
    "description": "Hawaii's most iconic ukulele ballad by Queen Liliʻuokalani — warm C–F–G7 Folk Down-Up strumming with synced Hawaiian/EN lyrics.",
    "skills": [
      "Authentic Hawaiian Ballad",
      "Folk D–D–D–DU Up-Strums",
      "Warm C · F · G7 Phrasing"
    ],
    "p1Sub": "Lyrical Hawaiian ballad melody in comfortable 1st position",
    "p2Sub": "Relaxed Folk Down-Up (D - D - D - D U) strumming on C, F, and G7",
    "p3Sub": "Lush beat-1 island chord anchors framing Queen Liliʻuokalani's melody",
    "strumPattern": "folk_du_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.9,
      0.95,
      1.0
    ],
    "bpm": 74.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 14,
    "keySignature": "C",
    "barChords": [
      "C",
      "G7",
      "F",
      "C",
      "G7",
      "C",
      "F",
      "C",
      "G7",
      "C",
      "F",
      "C",
      "G7",
      "C"
    ],
    "chordEvents": [
      [
        0.0,
        3.2432,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        3.2432,
        3.2432,
        4.0,
        "G7",
        2,
        0.0
      ],
      [
        6.4865,
        3.2432,
        4.0,
        "F",
        3,
        0.0
      ],
      [
        9.7297,
        3.2432,
        4.0,
        "C",
        4,
        0.0
      ],
      [
        12.973,
        3.2432,
        4.0,
        "G7",
        5,
        0.0
      ],
      [
        16.2162,
        3.2432,
        4.0,
        "C",
        6,
        0.0
      ],
      [
        19.4595,
        3.2432,
        4.0,
        "F",
        7,
        0.0
      ],
      [
        22.7027,
        3.2432,
        4.0,
        "C",
        8,
        0.0
      ],
      [
        25.9459,
        3.2432,
        4.0,
        "G7",
        9,
        0.0
      ],
      [
        29.1892,
        3.2432,
        4.0,
        "C",
        10,
        0.0
      ],
      [
        32.4324,
        3.2432,
        4.0,
        "F",
        11,
        0.0
      ],
      [
        35.6757,
        3.2432,
        4.0,
        "C",
        12,
        0.0
      ],
      [
        38.9189,
        3.2432,
        4.0,
        "G7",
        13,
        0.0
      ],
      [
        42.1622,
        3.2432,
        4.0,
        "C",
        14,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        6.0811,
        0.3854,
        67,
        "G7",
        2,
        3.5
      ],
      [
        6.4865,
        0.7908,
        69,
        "F",
        3,
        0.0
      ],
      [
        7.2973,
        0.7908,
        72,
        "F",
        3,
        1.0
      ],
      [
        8.1081,
        1.1962,
        77,
        "F",
        3,
        2.0
      ],
      [
        9.3243,
        0.3854,
        69,
        "F",
        3,
        3.5
      ],
      [
        9.7297,
        0.7908,
        67,
        "C",
        4,
        0.0
      ],
      [
        10.5405,
        0.7908,
        72,
        "C",
        4,
        1.0
      ],
      [
        11.3514,
        1.1962,
        76,
        "C",
        4,
        2.0
      ],
      [
        12.5676,
        0.3854,
        72,
        "C",
        4,
        3.5
      ],
      [
        12.973,
        0.5881,
        71,
        "G7",
        5,
        0.0
      ],
      [
        13.5811,
        0.1827,
        69,
        "G7",
        5,
        0.75
      ],
      [
        13.7838,
        0.3854,
        71,
        "G7",
        5,
        1.0
      ],
      [
        14.1892,
        0.3854,
        72,
        "G7",
        5,
        1.5
      ],
      [
        14.5946,
        0.3854,
        74,
        "G7",
        5,
        2.0
      ],
      [
        15.0,
        0.3854,
        74,
        "G7",
        5,
        2.5
      ],
      [
        15.4054,
        0.3854,
        77,
        "G7",
        5,
        3.0
      ],
      [
        15.8108,
        0.3854,
        77,
        "G7",
        5,
        3.5
      ],
      [
        16.2162,
        1.6016,
        76,
        "C",
        6,
        0.0
      ],
      [
        17.8378,
        1.1962,
        72,
        "C",
        6,
        2.0
      ],
      [
        19.0541,
        0.3854,
        67,
        "C",
        6,
        3.5
      ],
      [
        19.4595,
        0.7908,
        69,
        "F",
        7,
        0.0
      ],
      [
        20.2703,
        0.7908,
        72,
        "F",
        7,
        1.0
      ],
      [
        21.0811,
        1.1962,
        77,
        "F",
        7,
        2.0
      ],
      [
        22.2973,
        0.3854,
        69,
        "F",
        7,
        3.5
      ],
      [
        22.7027,
        0.3854,
        67,
        "C",
        8,
        0.0
      ],
      [
        23.1081,
        0.3854,
        67,
        "C",
        8,
        0.5
      ],
      [
        23.5135,
        0.3854,
        72,
        "C",
        8,
        1.0
      ],
      [
        23.9189,
        0.3854,
        72,
        "C",
        8,
        1.5
      ],
      [
        24.3243,
        1.1962,
        76,
        "C",
        8,
        2.0
      ],
      [
        25.5405,
        0.3854,
        72,
        "C",
        8,
        3.5
      ],
      [
        25.9459,
        1.1962,
        71,
        "G7",
        9,
        0.0
      ],
      [
        27.1622,
        0.3854,
        72,
        "G7",
        9,
        1.5
      ],
      [
        27.5676,
        0.3854,
        76,
        "G7",
        9,
        2.0
      ],
      [
        27.973,
        0.7908,
        74,
        "G7",
        9,
        2.5
      ],
      [
        28.7838,
        0.3854,
        71,
        "G7",
        9,
        3.5
      ],
      [
        29.1892,
        2.8178,
        72,
        "C",
        10,
        0.0
      ],
      [
        32.027,
        0.3854,
        67,
        "C",
        10,
        3.5
      ],
      [
        32.4324,
        0.7908,
        69,
        "F",
        11,
        0.0
      ],
      [
        33.2432,
        0.7908,
        72,
        "F",
        11,
        1.0
      ],
      [
        34.0541,
        1.1962,
        77,
        "F",
        11,
        2.0
      ],
      [
        35.2703,
        0.3854,
        69,
        "F",
        11,
        3.5
      ],
      [
        35.6757,
        0.3854,
        67,
        "C",
        12,
        0.0
      ],
      [
        36.0811,
        0.3854,
        67,
        "C",
        12,
        0.5
      ],
      [
        36.4865,
        0.3854,
        72,
        "C",
        12,
        1.0
      ],
      [
        36.8919,
        0.3854,
        72,
        "C",
        12,
        1.5
      ],
      [
        37.2973,
        1.1962,
        76,
        "C",
        12,
        2.0
      ],
      [
        38.5135,
        0.3854,
        72,
        "C",
        12,
        3.5
      ],
      [
        38.9189,
        1.1962,
        71,
        "G7",
        13,
        0.0
      ],
      [
        40.1351,
        0.3854,
        72,
        "G7",
        13,
        1.5
      ],
      [
        40.5405,
        0.3854,
        76,
        "G7",
        13,
        2.0
      ],
      [
        40.9459,
        0.7908,
        74,
        "G7",
        13,
        2.5
      ],
      [
        41.7568,
        0.3854,
        71,
        "G7",
        13,
        3.5
      ],
      [
        42.1622,
        3.2232,
        72,
        "C",
        14,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 19.1,
        "endTime": 20.4,
        "text": "Aloha ʻoe",
        "lang": "haw",
        "translation": "Farewell to thee"
      },
      {
        "time": 21.1,
        "endTime": 23.5,
        "text": "Aloha ʻoe",
        "lang": "haw",
        "translation": "Farewell to thee"
      },
      {
        "time": 24.7,
        "endTime": 29.3,
        "text": "Until we meet again",
        "lang": "haw",
        "translation": ""
      },
      {
        "time": 40.0,
        "endTime": 41.2,
        "text": "We meet again",
        "lang": "haw",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/aloha_oe_uku_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/aloha_oe_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Queen Liliʻuokalani (1878 · Public Domain)"
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 4,
    "songId": "canon_in_c",
    "isInstrumental": true,
    "title": "Canon in C",
    "artist": "Johann Pachelbel (c. 1680)",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "C · G · Am · Em · F",
    "backingStyle": "classical_strings",
    "modeFocus": "both",
    "xpBase": 90,
    "description": "Pachelbel's immortal Canon arranged in beginner-friendly C Major (frets 0–7) over lush stereo strings, cello, and harp.",
    "skills": [
      "5-Chord Pachelbel Cycle",
      "Frets 0–7 Melodic Shift",
      "Level 2 Capstone Performance"
    ],
    "p1Sub": "Soothing descending Pachelbel melody across frets 0–7",
    "p2Sub": "Steady half-note down-strums cycling C–G–Am–Em–F–C–F–G",
    "p3Sub": "Level 2 Capstone: Pachelbel chord anchors + singing upper melody",
    "strumPattern": "half_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 72.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 13,
    "keySignature": "C",
    "barChords": [
      "C → G",
      "Am → Em",
      "F → C",
      "F → G",
      "C → G",
      "Am → Em",
      "F → C",
      "F → G",
      "C → G",
      "Am → Em",
      "F → C",
      "F → G",
      "C"
    ],
    "chordEvents": [
      [
        0.0,
        1.6667,
        2.0,
        "C",
        1,
        0.0
      ],
      [
        1.6667,
        1.6667,
        2.0,
        "G",
        1,
        2.0
      ],
      [
        3.3333,
        1.6667,
        2.0,
        "Am",
        2,
        0.0
      ],
      [
        5.0,
        1.6667,
        2.0,
        "Em",
        2,
        2.0
      ],
      [
        6.6667,
        1.6667,
        2.0,
        "F",
        3,
        0.0
      ],
      [
        8.3333,
        1.6667,
        2.0,
        "C",
        3,
        2.0
      ],
      [
        10.0,
        1.6667,
        2.0,
        "F",
        4,
        0.0
      ],
      [
        11.6667,
        1.6667,
        2.0,
        "G",
        4,
        2.0
      ],
      [
        13.3333,
        1.6667,
        2.0,
        "C",
        5,
        0.0
      ],
      [
        15.0,
        1.6667,
        2.0,
        "G",
        5,
        2.0
      ],
      [
        16.6667,
        1.6667,
        2.0,
        "Am",
        6,
        0.0
      ],
      [
        18.3333,
        1.6667,
        2.0,
        "Em",
        6,
        2.0
      ],
      [
        20.0,
        1.6667,
        2.0,
        "F",
        7,
        0.0
      ],
      [
        21.6667,
        1.6667,
        2.0,
        "C",
        7,
        2.0
      ],
      [
        23.3333,
        1.6667,
        2.0,
        "F",
        8,
        0.0
      ],
      [
        25.0,
        1.6667,
        2.0,
        "G",
        8,
        2.0
      ],
      [
        26.6667,
        1.6667,
        2.0,
        "C",
        9,
        0.0
      ],
      [
        28.3333,
        1.6667,
        2.0,
        "G",
        9,
        2.0
      ],
      [
        30.0,
        1.6667,
        2.0,
        "Am",
        10,
        0.0
      ],
      [
        31.6667,
        1.6667,
        2.0,
        "Em",
        10,
        2.0
      ],
      [
        33.3333,
        1.6667,
        2.0,
        "F",
        11,
        0.0
      ],
      [
        35.0,
        1.6667,
        2.0,
        "C",
        11,
        2.0
      ],
      [
        36.6667,
        1.6667,
        2.0,
        "F",
        12,
        0.0
      ],
      [
        38.3333,
        1.6667,
        2.0,
        "G",
        12,
        2.0
      ],
      [
        40.0,
        3.3333,
        4.0,
        "C",
        13,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        0.0,
        1.6467,
        76,
        "C",
        1,
        0.0
      ],
      [
        1.6667,
        1.6467,
        74,
        "G",
        1,
        2.0
      ],
      [
        3.3333,
        1.6467,
        72,
        "Am",
        2,
        0.0
      ],
      [
        5.0,
        1.6467,
        71,
        "Em",
        2,
        2.0
      ],
      [
        6.6667,
        1.6467,
        69,
        "F",
        3,
        0.0
      ],
      [
        8.3333,
        1.6467,
        67,
        "C",
        3,
        2.0
      ],
      [
        10.0,
        1.6467,
        69,
        "F",
        4,
        0.0
      ],
      [
        11.6667,
        1.6467,
        71,
        "G",
        4,
        2.0
      ],
      [
        13.3333,
        1.6467,
        72,
        "C",
        5,
        0.0
      ],
      [
        15.0,
        1.6467,
        71,
        "G",
        5,
        2.0
      ],
      [
        16.6667,
        1.6467,
        69,
        "Am",
        6,
        0.0
      ],
      [
        18.3333,
        1.6467,
        67,
        "Em",
        6,
        2.0
      ],
      [
        20.0,
        1.6467,
        65,
        "F",
        7,
        0.0
      ],
      [
        21.6667,
        1.6467,
        64,
        "C",
        7,
        2.0
      ],
      [
        23.3333,
        1.6467,
        65,
        "F",
        8,
        0.0
      ],
      [
        25.0,
        1.6467,
        67,
        "G",
        8,
        2.0
      ],
      [
        26.6667,
        0.8133,
        72,
        "C",
        9,
        0.0
      ],
      [
        27.5,
        0.3967,
        76,
        "C",
        9,
        1.0
      ],
      [
        27.9167,
        0.3967,
        74,
        "C",
        9,
        1.5
      ],
      [
        28.3333,
        0.8133,
        71,
        "G",
        9,
        2.0
      ],
      [
        29.1667,
        0.3967,
        74,
        "G",
        9,
        3.0
      ],
      [
        29.5833,
        0.3967,
        72,
        "G",
        9,
        3.5
      ],
      [
        30.0,
        0.8133,
        69,
        "Am",
        10,
        0.0
      ],
      [
        30.8333,
        0.3967,
        72,
        "Am",
        10,
        1.0
      ],
      [
        31.25,
        0.3967,
        71,
        "Am",
        10,
        1.5
      ],
      [
        31.6667,
        0.8133,
        67,
        "Em",
        10,
        2.0
      ],
      [
        32.5,
        0.3967,
        71,
        "Em",
        10,
        3.0
      ],
      [
        32.9167,
        0.3967,
        69,
        "Em",
        10,
        3.5
      ],
      [
        33.3333,
        0.8133,
        65,
        "F",
        11,
        0.0
      ],
      [
        34.1667,
        0.3967,
        69,
        "F",
        11,
        1.0
      ],
      [
        34.5833,
        0.3967,
        67,
        "F",
        11,
        1.5
      ],
      [
        35.0,
        0.8133,
        64,
        "C",
        11,
        2.0
      ],
      [
        35.8333,
        0.3967,
        67,
        "C",
        11,
        3.0
      ],
      [
        36.25,
        0.3967,
        72,
        "C",
        11,
        3.5
      ],
      [
        36.6667,
        0.8133,
        69,
        "F",
        12,
        0.0
      ],
      [
        37.5,
        0.3967,
        72,
        "F",
        12,
        1.0
      ],
      [
        37.9167,
        0.3967,
        69,
        "F",
        12,
        1.5
      ],
      [
        38.3333,
        0.8133,
        71,
        "G",
        12,
        2.0
      ],
      [
        39.1667,
        0.3967,
        74,
        "G",
        12,
        3.0
      ],
      [
        39.5833,
        0.3967,
        71,
        "G",
        12,
        3.5
      ],
      [
        40.0,
        3.3133,
        72,
        "C",
        13,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/canon_in_c_uku_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Johann Pachelbel (c. 1680, arr. C Major · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 1,
    "songId": "ode_to_joy",
    "isInstrumental": true,
    "title": "Ode to Joy",
    "artist": "Ludwig van Beethoven",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "2 Chords: C · G7",
    "backingStyle": "classical_strings",
    "modeFocus": "both",
    "xpBase": 55,
    "description": "Beethoven's famous five-note melody on open frets 0–3 paired with easy open C & G7 acoustic strums and warm chamber strings.",
    "skills": [
      "Frets 0–3 Treble Picking",
      "Open C (5-String) & G7",
      "First Guitar Chord-Melody"
    ],
    "p1Sub": "Absolute-beginner frets 0–3 melody on B & High-E strings",
    "p2Sub": "Relaxed half-note down-strums on C (muted low E) & G7",
    "p3Sub": "Beat-1 open C & G7 strums framing Beethoven's famous melody",
    "strumPattern": "half_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 84.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "G7",
      "C",
      "C → G7",
      "C",
      "G7",
      "C",
      "G7 → C",
      "G7",
      "G7",
      "G7",
      "C → G7",
      "C",
      "G7",
      "C",
      "G7 → C"
    ],
    "chordEvents": [
      [
        0.0,
        2.8571,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        2.8571,
        2.8571,
        4.0,
        "G7",
        2,
        0.0
      ],
      [
        5.7143,
        2.8571,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        8.5714,
        1.4286,
        2.0,
        "C",
        4,
        0.0
      ],
      [
        10.0,
        1.4286,
        2.0,
        "G7",
        4,
        2.0
      ],
      [
        11.4286,
        2.8571,
        4.0,
        "C",
        5,
        0.0
      ],
      [
        14.2857,
        2.8571,
        4.0,
        "G7",
        6,
        0.0
      ],
      [
        17.1429,
        2.8571,
        4.0,
        "C",
        7,
        0.0
      ],
      [
        20.0,
        1.4286,
        2.0,
        "G7",
        8,
        0.0
      ],
      [
        21.4286,
        1.4286,
        2.0,
        "C",
        8,
        2.0
      ],
      [
        22.8571,
        2.8571,
        4.0,
        "G7",
        9,
        0.0
      ],
      [
        25.7143,
        2.8571,
        4.0,
        "G7",
        10,
        0.0
      ],
      [
        28.5714,
        2.8571,
        4.0,
        "G7",
        11,
        0.0
      ],
      [
        31.4286,
        1.4286,
        2.0,
        "C",
        12,
        0.0
      ],
      [
        32.8571,
        1.4286,
        2.0,
        "G7",
        12,
        2.0
      ],
      [
        34.2857,
        2.8571,
        4.0,
        "C",
        13,
        0.0
      ],
      [
        37.1429,
        2.8571,
        4.0,
        "G7",
        14,
        0.0
      ],
      [
        40.0,
        2.8571,
        4.0,
        "C",
        15,
        0.0
      ],
      [
        42.8571,
        1.4286,
        2.0,
        "G7",
        16,
        0.0
      ],
      [
        44.2857,
        1.4286,
        2.0,
        "C",
        16,
        2.0
      ]
    ],
    "melodyEvents": [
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
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/ode_to_joy_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Ludwig van Beethoven (Symphony No. 9, 1824 · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 2,
    "songId": "frere_jacques",
    "isInstrumental": false,
    "title": "Frère Jacques",
    "artist": "Traditional French Folk",
    "language": "French",
    "languageCode": "FR",
    "chordSummary": "2 Chords: C · G7",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 60,
    "description": "Charming French acoustic folk round with synced French + English lyrics, frets 0–3 open-position picking, and steady C–G7 strums.",
    "skills": [
      "Open-Position Frets 0–3",
      "C ↔ G7 Muted-Bass Switch",
      "Synced Lyric Play-Along"
    ],
    "p1Sub": "Clear frets 0–3 acoustic melody tab with French + EN lyrics",
    "p2Sub": "Steady half-note C & G7 down-strums locked to the folk band",
    "p3Sub": "Warm open C & G7 downbeat strums paired with melody phrases",
    "strumPattern": "half_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 84.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 14,
    "keySignature": "C",
    "barChords": [
      "C",
      "G7",
      "C",
      "C",
      "C → G7",
      "C → G7",
      "G7 → C",
      "G7 → C",
      "C",
      "C",
      "G7 → C",
      "G7 → C",
      "C",
      "C"
    ],
    "chordEvents": [
      [
        0.0,
        2.8571,
        4.0,
        "C",
        1,
        0.0
      ],
      [
        2.8571,
        2.8571,
        4.0,
        "G7",
        2,
        0.0
      ],
      [
        5.7143,
        2.8571,
        4.0,
        "C",
        3,
        0.0
      ],
      [
        8.5714,
        2.8571,
        4.0,
        "C",
        4,
        0.0
      ],
      [
        11.4286,
        1.4286,
        2.0,
        "C",
        5,
        0.0
      ],
      [
        12.8571,
        1.4286,
        2.0,
        "G7",
        5,
        2.0
      ],
      [
        14.2857,
        1.4286,
        2.0,
        "C",
        6,
        0.0
      ],
      [
        15.7143,
        1.4286,
        2.0,
        "G7",
        6,
        2.0
      ],
      [
        17.1429,
        1.4286,
        2.0,
        "G7",
        7,
        0.0
      ],
      [
        18.5714,
        1.4286,
        2.0,
        "C",
        7,
        2.0
      ],
      [
        20.0,
        1.4286,
        2.0,
        "G7",
        8,
        0.0
      ],
      [
        21.4286,
        1.4286,
        2.0,
        "C",
        8,
        2.0
      ],
      [
        22.8571,
        2.8571,
        4.0,
        "C",
        9,
        0.0
      ],
      [
        25.7143,
        2.8571,
        4.0,
        "C",
        10,
        0.0
      ],
      [
        28.5714,
        1.4286,
        2.0,
        "G7",
        11,
        0.0
      ],
      [
        30.0,
        1.4286,
        2.0,
        "C",
        11,
        2.0
      ],
      [
        31.4286,
        1.4286,
        2.0,
        "G7",
        12,
        0.0
      ],
      [
        32.8571,
        1.4286,
        2.0,
        "C",
        12,
        2.0
      ],
      [
        34.2857,
        2.8571,
        4.0,
        "C",
        13,
        0.0
      ],
      [
        37.1429,
        2.8571,
        4.0,
        "C",
        14,
        0.0
      ]
    ],
    "melodyEvents": [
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
        62,
        "C",
        3,
        1.0
      ],
      [
        7.1429,
        0.6943,
        64,
        "C",
        3,
        2.0
      ],
      [
        7.8571,
        0.6943,
        60,
        "C",
        3,
        3.0
      ],
      [
        8.5714,
        0.6943,
        60,
        "C",
        4,
        0.0
      ],
      [
        9.2857,
        0.6943,
        62,
        "C",
        4,
        1.0
      ],
      [
        10.0,
        0.6943,
        64,
        "C",
        4,
        2.0
      ],
      [
        10.7143,
        0.6943,
        60,
        "C",
        4,
        3.0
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
        65,
        "C",
        5,
        1.0
      ],
      [
        12.8571,
        1.4086,
        67,
        "G7",
        5,
        2.0
      ],
      [
        14.2857,
        0.6943,
        64,
        "C",
        6,
        0.0
      ],
      [
        15.0,
        0.6943,
        65,
        "C",
        6,
        1.0
      ],
      [
        15.7143,
        1.4086,
        67,
        "G7",
        6,
        2.0
      ],
      [
        17.1429,
        0.3371,
        67,
        "G7",
        7,
        0.0
      ],
      [
        17.5,
        0.3371,
        69,
        "G7",
        7,
        0.5
      ],
      [
        17.8571,
        0.3371,
        67,
        "G7",
        7,
        1.0
      ],
      [
        18.2143,
        0.3371,
        65,
        "G7",
        7,
        1.5
      ],
      [
        18.5714,
        0.6943,
        64,
        "C",
        7,
        2.0
      ],
      [
        19.2857,
        0.6943,
        60,
        "C",
        7,
        3.0
      ],
      [
        20.0,
        0.3371,
        67,
        "G7",
        8,
        0.0
      ],
      [
        20.3571,
        0.3371,
        69,
        "G7",
        8,
        0.5
      ],
      [
        20.7143,
        0.3371,
        67,
        "G7",
        8,
        1.0
      ],
      [
        21.0714,
        0.3371,
        65,
        "G7",
        8,
        1.5
      ],
      [
        21.4286,
        0.6943,
        64,
        "C",
        8,
        2.0
      ],
      [
        22.1429,
        0.6943,
        60,
        "C",
        8,
        3.0
      ],
      [
        22.8571,
        0.6943,
        60,
        "C",
        9,
        0.0
      ],
      [
        23.5714,
        0.6943,
        55,
        "C",
        9,
        1.0
      ],
      [
        24.2857,
        1.4086,
        60,
        "C",
        9,
        2.0
      ],
      [
        25.7143,
        0.6943,
        60,
        "C",
        10,
        0.0
      ],
      [
        26.4286,
        0.6943,
        55,
        "C",
        10,
        1.0
      ],
      [
        27.1429,
        1.4086,
        60,
        "C",
        10,
        2.0
      ],
      [
        28.5714,
        0.3371,
        67,
        "G7",
        11,
        0.0
      ],
      [
        28.9286,
        0.3371,
        69,
        "G7",
        11,
        0.5
      ],
      [
        29.2857,
        0.3371,
        67,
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
        "C",
        11,
        2.0
      ],
      [
        30.7143,
        0.6943,
        60,
        "C",
        11,
        3.0
      ],
      [
        31.4286,
        0.3371,
        67,
        "G7",
        12,
        0.0
      ],
      [
        31.7857,
        0.3371,
        69,
        "G7",
        12,
        0.5
      ],
      [
        32.1429,
        0.3371,
        67,
        "G7",
        12,
        1.0
      ],
      [
        32.5,
        0.3371,
        65,
        "G7",
        12,
        1.5
      ],
      [
        32.8571,
        0.6943,
        64,
        "C",
        12,
        2.0
      ],
      [
        33.5714,
        0.6943,
        60,
        "C",
        12,
        3.0
      ],
      [
        34.2857,
        0.6943,
        60,
        "C",
        13,
        0.0
      ],
      [
        35.0,
        0.6943,
        55,
        "C",
        13,
        1.0
      ],
      [
        35.7143,
        1.4086,
        60,
        "C",
        13,
        2.0
      ],
      [
        37.1429,
        0.6943,
        60,
        "C",
        14,
        0.0
      ],
      [
        37.8571,
        0.6943,
        55,
        "C",
        14,
        1.0
      ],
      [
        38.5714,
        1.4086,
        60,
        "C",
        14,
        2.0
      ]
    ],
    "lyrics": [
      {
        "time": 11.4,
        "endTime": 13.7,
        "text": "Frère Jacques, dormez-vous?",
        "lang": "fr",
        "translation": "Brother John, are you sleeping?"
      },
      {
        "time": 14.2,
        "endTime": 16.5,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 17.0,
        "endTime": 19.0,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 19.6,
        "endTime": 21.8,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      },
      {
        "time": 22.8,
        "endTime": 26.0,
        "text": "Din, dan, don! Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong! Ding, dang, dong!"
      },
      {
        "time": 28.4,
        "endTime": 30.7,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 31.0,
        "endTime": 33.6,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 33.7,
        "endTime": 36.0,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/frere_jacques_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/frere_jacques_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional French Folk (18th Century · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 3,
    "songId": "when_the_saints",
    "isInstrumental": false,
    "title": "When the Saints Go Marching In",
    "artist": "Traditional Gospel Folk (1896)",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "3 Chords: G · D7 · C",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 65,
    "description": "Joyful gospel-folk anthem built on the three easiest campfire guitar chords (G, D7, C) with strict 4/5/6-string bass discipline.",
    "skills": [
      "G · D7 · C Campfire Trio",
      "Quarter-Note Acoustic Drive",
      "Muted-Bass D7 & C"
    ],
    "p1Sub": "Singalong open-position G Major melody across frets 0–3",
    "p2Sub": "Driving quarter-note down-strums on G (6-str), C (5-str), and D7 (4-str)",
    "p3Sub": "Beat-1 G, D7, and C strums interwoven with the famous gospel hook",
    "strumPattern": "quarter_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 88.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "G",
    "barChords": [
      "G",
      "G",
      "G",
      "G",
      "G",
      "G",
      "G",
      "D7",
      "G",
      "G",
      "G",
      "C",
      "C",
      "G",
      "G → D7",
      "G"
    ],
    "chordEvents": [
      [
        0.0,
        2.7273,
        4.0,
        "G",
        1,
        0.0
      ],
      [
        2.7273,
        2.7273,
        4.0,
        "G",
        2,
        0.0
      ],
      [
        5.4545,
        2.7273,
        4.0,
        "G",
        3,
        0.0
      ],
      [
        8.1818,
        2.7273,
        4.0,
        "G",
        4,
        0.0
      ],
      [
        10.9091,
        2.7273,
        4.0,
        "G",
        5,
        0.0
      ],
      [
        13.6364,
        2.7273,
        4.0,
        "G",
        6,
        0.0
      ],
      [
        16.3636,
        2.7273,
        4.0,
        "G",
        7,
        0.0
      ],
      [
        19.0909,
        2.7273,
        4.0,
        "D7",
        8,
        0.0
      ],
      [
        21.8182,
        2.7273,
        4.0,
        "G",
        9,
        0.0
      ],
      [
        24.5455,
        2.7273,
        4.0,
        "G",
        10,
        0.0
      ],
      [
        27.2727,
        2.7273,
        4.0,
        "G",
        11,
        0.0
      ],
      [
        30.0,
        2.7273,
        4.0,
        "C",
        12,
        0.0
      ],
      [
        32.7273,
        2.7273,
        4.0,
        "C",
        13,
        0.0
      ],
      [
        35.4545,
        2.7273,
        4.0,
        "G",
        14,
        0.0
      ],
      [
        38.1818,
        1.3636,
        2.0,
        "G",
        15,
        0.0
      ],
      [
        39.5455,
        1.3636,
        2.0,
        "D7",
        15,
        2.0
      ],
      [
        40.9091,
        2.7273,
        4.0,
        "G",
        16,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        0.6818,
        0.6618,
        55,
        "G",
        1,
        1.0
      ],
      [
        1.3636,
        0.6618,
        59,
        "G",
        1,
        2.0
      ],
      [
        2.0455,
        0.6618,
        60,
        "G",
        1,
        3.0
      ],
      [
        2.7273,
        2.7073,
        62,
        "G",
        2,
        0.0
      ],
      [
        6.1364,
        0.6618,
        55,
        "G",
        3,
        1.0
      ],
      [
        6.8182,
        0.6618,
        59,
        "G",
        3,
        2.0
      ],
      [
        7.5,
        0.6618,
        60,
        "G",
        3,
        3.0
      ],
      [
        8.1818,
        2.7073,
        62,
        "G",
        4,
        0.0
      ],
      [
        11.5909,
        0.6618,
        55,
        "G",
        5,
        1.0
      ],
      [
        12.2727,
        0.6618,
        59,
        "G",
        5,
        2.0
      ],
      [
        12.9545,
        0.6618,
        60,
        "G",
        5,
        3.0
      ],
      [
        13.6364,
        1.3436,
        62,
        "G",
        6,
        0.0
      ],
      [
        15.0,
        1.3436,
        59,
        "G",
        6,
        2.0
      ],
      [
        16.3636,
        1.3436,
        55,
        "G",
        7,
        0.0
      ],
      [
        17.7273,
        1.3436,
        59,
        "G",
        7,
        2.0
      ],
      [
        19.0909,
        2.7073,
        57,
        "D7",
        8,
        0.0
      ],
      [
        22.5,
        0.6618,
        59,
        "G",
        9,
        1.0
      ],
      [
        23.1818,
        0.6618,
        59,
        "G",
        9,
        2.0
      ],
      [
        23.8636,
        0.6618,
        57,
        "G",
        9,
        3.0
      ],
      [
        24.5455,
        2.0255,
        55,
        "G",
        10,
        0.0
      ],
      [
        26.5909,
        0.6618,
        55,
        "G",
        10,
        3.0
      ],
      [
        27.2727,
        1.3436,
        59,
        "G",
        11,
        0.0
      ],
      [
        28.6364,
        0.6618,
        62,
        "G",
        11,
        2.0
      ],
      [
        29.3182,
        0.6618,
        62,
        "G",
        11,
        3.0
      ],
      [
        30.0,
        1.3436,
        60,
        "C",
        12,
        0.0
      ],
      [
        31.3636,
        1.3436,
        60,
        "C",
        12,
        2.0
      ],
      [
        34.0909,
        0.6618,
        59,
        "C",
        13,
        2.0
      ],
      [
        34.7727,
        0.6618,
        60,
        "C",
        13,
        3.0
      ],
      [
        35.4545,
        1.3436,
        62,
        "G",
        14,
        0.0
      ],
      [
        36.8182,
        1.3436,
        59,
        "G",
        14,
        2.0
      ],
      [
        38.1818,
        1.3436,
        55,
        "G",
        15,
        0.0
      ],
      [
        39.5455,
        1.3436,
        57,
        "D7",
        15,
        2.0
      ],
      [
        40.9091,
        2.7073,
        55,
        "G",
        16,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 0.0,
        "endTime": 2.0,
        "text": "Oh, when the saints",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 3.0,
        "endTime": 7.4,
        "text": "Go marching in",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 11.2,
        "endTime": 13.0,
        "text": "Oh, when the saints",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.9,
        "endTime": 15.6,
        "text": "Go marching in",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 17.0,
        "endTime": 18.3,
        "text": "When the saints",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 28.0,
        "endTime": 29.7,
        "text": "Oh Lord, I...",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 30.2,
        "endTime": 32.0,
        "text": "...be in that number",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 38.4,
        "endTime": 40.4,
        "text": "Oh...",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/when_the_saints_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/when_the_saints_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional American Gospel (1896 · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 4,
    "songId": "brahms_lullaby",
    "isInstrumental": true,
    "title": "Brahms' Lullaby",
    "artist": "Johannes Brahms (Op. 49 No. 4, 1868)",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "3 Chords: G · D7 · C",
    "backingStyle": "waltz_chamber",
    "modeFocus": "both",
    "xpBase": 70,
    "description": "Brahms' universally loved 3/4 cradle song arranged in warm open-position guitar register (frets 0–3) over cello, harp, and soft strings.",
    "skills": [
      "Gentle 3/4 Waltz Sway",
      "Frets 0–3 G3–G4 Melody",
      "Level 1 Capstone Ballad"
    ],
    "p1Sub": "Warm frets 0–3 acoustic lullaby melody across G, B & E strings",
    "p2Sub": "Gentle 3/4 D - U waltz strumming on G, D7, and C",
    "p3Sub": "Level 1 Capstone: serene 3/4 chord strums + Brahms' lullaby melody",
    "strumPattern": "waltz_gentle_34",
    "combinedStrumPattern": "anchor_34",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 72.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 17,
    "keySignature": "G",
    "barChords": [
      "G",
      "G",
      "G",
      "G",
      "D7",
      "D7",
      "D7",
      "D7",
      "G",
      "C",
      "G",
      "C",
      "D7",
      "C",
      "G",
      "D7",
      "G"
    ],
    "chordEvents": [
      [
        0.0,
        2.5,
        3.0,
        "G",
        1,
        0.0
      ],
      [
        2.5,
        2.5,
        3.0,
        "G",
        2,
        0.0
      ],
      [
        5.0,
        2.5,
        3.0,
        "G",
        3,
        0.0
      ],
      [
        7.5,
        2.5,
        3.0,
        "G",
        4,
        0.0
      ],
      [
        10.0,
        2.5,
        3.0,
        "D7",
        5,
        0.0
      ],
      [
        12.5,
        2.5,
        3.0,
        "D7",
        6,
        0.0
      ],
      [
        15.0,
        2.5,
        3.0,
        "D7",
        7,
        0.0
      ],
      [
        17.5,
        2.5,
        3.0,
        "D7",
        8,
        0.0
      ],
      [
        20.0,
        2.5,
        3.0,
        "G",
        9,
        0.0
      ],
      [
        22.5,
        2.5,
        3.0,
        "C",
        10,
        0.0
      ],
      [
        25.0,
        2.5,
        3.0,
        "G",
        11,
        0.0
      ],
      [
        27.5,
        2.5,
        3.0,
        "C",
        12,
        0.0
      ],
      [
        30.0,
        2.5,
        3.0,
        "D7",
        13,
        0.0
      ],
      [
        32.5,
        2.5,
        3.0,
        "C",
        14,
        0.0
      ],
      [
        35.0,
        2.5,
        3.0,
        "G",
        15,
        0.0
      ],
      [
        37.5,
        2.5,
        3.0,
        "D7",
        16,
        0.0
      ],
      [
        40.0,
        2.5,
        3.0,
        "G",
        17,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        1.6667,
        0.3967,
        59,
        "G",
        1,
        2.0
      ],
      [
        2.0833,
        0.3967,
        59,
        "G",
        1,
        2.5
      ],
      [
        2.5,
        1.6467,
        62,
        "G",
        2,
        0.0
      ],
      [
        4.1667,
        0.3967,
        59,
        "G",
        2,
        2.0
      ],
      [
        4.5833,
        0.3967,
        59,
        "G",
        2,
        2.5
      ],
      [
        5.0,
        1.6467,
        62,
        "G",
        3,
        0.0
      ],
      [
        6.6667,
        0.3967,
        59,
        "G",
        3,
        2.0
      ],
      [
        7.0833,
        0.3967,
        62,
        "G",
        3,
        2.5
      ],
      [
        7.5,
        0.8133,
        67,
        "G",
        4,
        0.0
      ],
      [
        8.3333,
        1.23,
        66,
        "G",
        4,
        1.0
      ],
      [
        9.5833,
        0.3967,
        64,
        "G",
        4,
        2.5
      ],
      [
        10.0,
        0.8133,
        64,
        "D7",
        5,
        0.0
      ],
      [
        10.8333,
        0.8133,
        62,
        "D7",
        5,
        1.0
      ],
      [
        11.6667,
        0.3967,
        57,
        "D7",
        5,
        2.0
      ],
      [
        12.0833,
        0.3967,
        59,
        "D7",
        5,
        2.5
      ],
      [
        12.5,
        0.8133,
        60,
        "D7",
        6,
        0.0
      ],
      [
        13.3333,
        0.8133,
        57,
        "D7",
        6,
        1.0
      ],
      [
        14.1667,
        0.3967,
        57,
        "D7",
        6,
        2.0
      ],
      [
        14.5833,
        0.3967,
        59,
        "D7",
        6,
        2.5
      ],
      [
        15.0,
        1.6467,
        60,
        "D7",
        7,
        0.0
      ],
      [
        16.6667,
        0.3967,
        57,
        "D7",
        7,
        2.0
      ],
      [
        17.0833,
        0.3967,
        60,
        "D7",
        7,
        2.5
      ],
      [
        17.5,
        0.3967,
        66,
        "D7",
        8,
        0.0
      ],
      [
        17.9167,
        0.3967,
        64,
        "D7",
        8,
        0.5
      ],
      [
        18.3333,
        0.8133,
        62,
        "D7",
        8,
        1.0
      ],
      [
        19.1667,
        0.8133,
        66,
        "D7",
        8,
        2.0
      ],
      [
        20.0,
        1.6467,
        67,
        "G",
        9,
        0.0
      ],
      [
        21.6667,
        0.3967,
        55,
        "G",
        9,
        2.0
      ],
      [
        22.0833,
        0.3967,
        55,
        "G",
        9,
        2.5
      ],
      [
        22.5,
        1.6467,
        67,
        "C",
        10,
        0.0
      ],
      [
        24.1667,
        0.3967,
        64,
        "C",
        10,
        2.0
      ],
      [
        24.5833,
        0.3967,
        60,
        "C",
        10,
        2.5
      ],
      [
        25.0,
        1.6467,
        62,
        "G",
        11,
        0.0
      ],
      [
        26.6667,
        0.3967,
        59,
        "G",
        11,
        2.0
      ],
      [
        27.0833,
        0.3967,
        55,
        "G",
        11,
        2.5
      ],
      [
        27.5,
        0.8133,
        60,
        "C",
        12,
        0.0
      ],
      [
        28.3333,
        0.8133,
        62,
        "C",
        12,
        1.0
      ],
      [
        29.1667,
        0.8133,
        64,
        "C",
        12,
        2.0
      ],
      [
        30.0,
        1.6467,
        62,
        "D7",
        13,
        0.0
      ],
      [
        31.6667,
        0.3967,
        55,
        "D7",
        13,
        2.0
      ],
      [
        32.0833,
        0.3967,
        55,
        "D7",
        13,
        2.5
      ],
      [
        32.5,
        1.6467,
        67,
        "C",
        14,
        0.0
      ],
      [
        34.1667,
        0.3967,
        64,
        "C",
        14,
        2.0
      ],
      [
        34.5833,
        0.3967,
        60,
        "C",
        14,
        2.5
      ],
      [
        35.0,
        1.6467,
        62,
        "G",
        15,
        0.0
      ],
      [
        36.6667,
        0.3967,
        59,
        "G",
        15,
        2.0
      ],
      [
        37.0833,
        0.3967,
        55,
        "G",
        15,
        2.5
      ],
      [
        37.5,
        0.8133,
        60,
        "D7",
        16,
        0.0
      ],
      [
        38.3333,
        0.8133,
        59,
        "D7",
        16,
        1.0
      ],
      [
        39.1667,
        0.8133,
        57,
        "D7",
        16,
        2.0
      ],
      [
        40.0,
        2.48,
        55,
        "G",
        17,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/brahms_lullaby_gtr_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Johannes Brahms (Wiegenlied Op. 49 No. 4, 1868 · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 1,
    "songId": "amazing_grace",
    "isInstrumental": false,
    "title": "Amazing Grace",
    "artist": "Traditional (New Britain)",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "3 Chords: G · C · D",
    "backingStyle": "waltz_chamber",
    "modeFocus": "both",
    "xpBase": 75,
    "description": "Timeless 3/4 acoustic classic mastering the essential cowboy-chord triangle (G, C, D) with strict 6/5/4-string bass discipline.",
    "skills": [
      "Cowboy G · C · D Trio",
      "3/4 D D U Acoustic Waltz",
      "Open-Position Hymn Lead"
    ],
    "p1Sub": "Warm open-position D3–D4 melody tab (frets 0–3) with vocal lyrics",
    "p2Sub": "Resonant 3/4 D D U waltz strums honoring muted bass on C & D",
    "p3Sub": "Downbeat G, C, and D chords framing the timeless hymn melody",
    "strumPattern": "waltz_34",
    "combinedStrumPattern": "anchor_34",
    "tempoMults": [
      0.9,
      0.95,
      1.0
    ],
    "bpm": 68.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 17,
    "keySignature": "G",
    "barChords": [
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
    ],
    "chordEvents": [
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
    ],
    "melodyEvents": [
      [
        1.7647,
        0.8624,
        50,
        "G",
        1,
        2.0
      ],
      [
        2.6471,
        1.7447,
        55,
        "G",
        2,
        0.0
      ],
      [
        4.4118,
        0.4212,
        59,
        "G",
        2,
        2.0
      ],
      [
        4.8529,
        0.4212,
        55,
        "G",
        2,
        2.5
      ],
      [
        5.2941,
        1.7447,
        59,
        "G",
        3,
        0.0
      ],
      [
        7.0588,
        0.8624,
        57,
        "G",
        3,
        2.0
      ],
      [
        7.9412,
        1.7447,
        55,
        "C",
        4,
        0.0
      ],
      [
        9.7059,
        0.8624,
        52,
        "C",
        4,
        2.0
      ],
      [
        10.5882,
        1.7447,
        50,
        "G",
        5,
        0.0
      ],
      [
        12.3529,
        0.8624,
        50,
        "G",
        5,
        2.0
      ],
      [
        13.2353,
        1.7447,
        55,
        "G",
        6,
        0.0
      ],
      [
        15.0,
        0.4212,
        59,
        "G",
        6,
        2.0
      ],
      [
        15.4412,
        0.4212,
        55,
        "G",
        6,
        2.5
      ],
      [
        15.8824,
        1.7447,
        59,
        "G",
        7,
        0.0
      ],
      [
        17.6471,
        0.8624,
        57,
        "G",
        7,
        2.0
      ],
      [
        18.5294,
        2.6271,
        62,
        "D",
        8,
        0.0
      ],
      [
        22.9412,
        0.8624,
        59,
        "D",
        9,
        2.0
      ],
      [
        23.8235,
        1.7447,
        62,
        "G",
        10,
        0.0
      ],
      [
        25.5882,
        0.4212,
        59,
        "G",
        10,
        2.0
      ],
      [
        26.0294,
        0.4212,
        55,
        "G",
        10,
        2.5
      ],
      [
        26.4706,
        1.7447,
        59,
        "G",
        11,
        0.0
      ],
      [
        28.2353,
        0.8624,
        57,
        "G",
        11,
        2.0
      ],
      [
        29.1176,
        1.7447,
        55,
        "C",
        12,
        0.0
      ],
      [
        30.8824,
        0.8624,
        52,
        "C",
        12,
        2.0
      ],
      [
        31.7647,
        1.7447,
        50,
        "G",
        13,
        0.0
      ],
      [
        33.5294,
        0.8624,
        50,
        "G",
        13,
        2.0
      ],
      [
        34.4118,
        1.7447,
        55,
        "G",
        14,
        0.0
      ],
      [
        36.1765,
        0.4212,
        59,
        "G",
        14,
        2.0
      ],
      [
        36.6176,
        0.4212,
        55,
        "G",
        14,
        2.5
      ],
      [
        37.0588,
        1.7447,
        59,
        "D",
        15,
        0.0
      ],
      [
        38.8235,
        0.8624,
        57,
        "D",
        15,
        2.0
      ],
      [
        39.7059,
        2.6271,
        55,
        "G",
        16,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 1.6,
        "endTime": 5.3,
        "text": "Amazing grace",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 6.9,
        "endTime": 10.0,
        "text": "How sweet the sound",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.0,
        "endTime": 16.4,
        "text": "That saved",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 22.6,
        "endTime": 25.6,
        "text": "I once was lost",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 28.2,
        "endTime": 31.1,
        "text": "But now am found",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.6,
        "endTime": 36.7,
        "text": "Was blind",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 38.1,
        "endTime": 42.0,
        "text": "But now I see",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/amazing_grace_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/amazing_grace_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": -12,
    "composer": "John Newton / William Walker (1779 / 1835 · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 2,
    "songId": "la_bamba",
    "isInstrumental": false,
    "title": "La Bamba",
    "artist": "Traditional Mexican Folk",
    "language": "Spanish",
    "languageCode": "ES",
    "chordSummary": "3 Chords: C · F · G",
    "backingStyle": "acoustic_pop",
    "modeFocus": "both",
    "xpBase": 80,
    "description": "Iconic Latin-folk rock groove with synced Spanish + English lyrics, punchy frets 0–3 bass-to-mid riff, and lively D–DU strumming.",
    "skills": [
      "D - D U Latin Folk Groove",
      "C · F · G Half-Bar Changes",
      "Frets 0–3 Acoustic Riff"
    ],
    "p1Sub": "Crisp frets 0–3 acoustic melody & hook in C Major",
    "p2Sub": "Upbeat D - D U | D - D U strumming through C, F, and G",
    "p3Sub": "Downbeat C–F–G chord strums fused with the La Bamba melody hook",
    "strumPattern": "la_bamba_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 88.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G",
      "C → F",
      "G → C"
    ],
    "chordEvents": [
      [
        0.0,
        1.3636,
        2.0,
        "C",
        1,
        0.0
      ],
      [
        1.3636,
        1.3636,
        2.0,
        "F",
        1,
        2.0
      ],
      [
        2.7273,
        2.7273,
        4.0,
        "G",
        2,
        0.0
      ],
      [
        5.4545,
        1.3636,
        2.0,
        "C",
        3,
        0.0
      ],
      [
        6.8182,
        1.3636,
        2.0,
        "F",
        3,
        2.0
      ],
      [
        8.1818,
        2.7273,
        4.0,
        "G",
        4,
        0.0
      ],
      [
        10.9091,
        1.3636,
        2.0,
        "C",
        5,
        0.0
      ],
      [
        12.2727,
        1.3636,
        2.0,
        "F",
        5,
        2.0
      ],
      [
        13.6364,
        2.7273,
        4.0,
        "G",
        6,
        0.0
      ],
      [
        16.3636,
        1.3636,
        2.0,
        "C",
        7,
        0.0
      ],
      [
        17.7273,
        1.3636,
        2.0,
        "F",
        7,
        2.0
      ],
      [
        19.0909,
        2.7273,
        4.0,
        "G",
        8,
        0.0
      ],
      [
        21.8182,
        1.3636,
        2.0,
        "C",
        9,
        0.0
      ],
      [
        23.1818,
        1.3636,
        2.0,
        "F",
        9,
        2.0
      ],
      [
        24.5455,
        2.7273,
        4.0,
        "G",
        10,
        0.0
      ],
      [
        27.2727,
        1.3636,
        2.0,
        "C",
        11,
        0.0
      ],
      [
        28.6364,
        1.3636,
        2.0,
        "F",
        11,
        2.0
      ],
      [
        30.0,
        2.7273,
        4.0,
        "G",
        12,
        0.0
      ],
      [
        32.7273,
        1.3636,
        2.0,
        "C",
        13,
        0.0
      ],
      [
        34.0909,
        1.3636,
        2.0,
        "F",
        13,
        2.0
      ],
      [
        35.4545,
        2.7273,
        4.0,
        "G",
        14,
        0.0
      ],
      [
        38.1818,
        1.3636,
        2.0,
        "C",
        15,
        0.0
      ],
      [
        39.5455,
        1.3636,
        2.0,
        "F",
        15,
        2.0
      ],
      [
        40.9091,
        1.3636,
        2.0,
        "G",
        16,
        0.0
      ],
      [
        42.2727,
        1.3636,
        2.0,
        "C",
        16,
        2.0
      ]
    ],
    "melodyEvents": [
      [
        0.0,
        0.3209,
        48,
        "C",
        1,
        0.0
      ],
      [
        0.3409,
        0.3209,
        52,
        "C",
        1,
        0.5
      ],
      [
        0.6818,
        0.6618,
        55,
        "C",
        1,
        1.0
      ],
      [
        1.3636,
        0.6618,
        57,
        "F",
        1,
        2.0
      ],
      [
        2.0455,
        0.6618,
        53,
        "F",
        1,
        3.0
      ],
      [
        2.7273,
        0.3209,
        55,
        "G",
        2,
        0.0
      ],
      [
        3.0682,
        0.3209,
        59,
        "G",
        2,
        0.5
      ],
      [
        3.4091,
        0.6618,
        62,
        "G",
        2,
        1.0
      ],
      [
        4.0909,
        0.6618,
        60,
        "G",
        2,
        2.0
      ],
      [
        4.7727,
        0.6618,
        55,
        "G",
        2,
        3.0
      ],
      [
        5.4545,
        0.3209,
        48,
        "C",
        3,
        0.0
      ],
      [
        5.7955,
        0.3209,
        52,
        "C",
        3,
        0.5
      ],
      [
        6.1364,
        0.6618,
        55,
        "C",
        3,
        1.0
      ],
      [
        6.8182,
        0.6618,
        57,
        "F",
        3,
        2.0
      ],
      [
        7.5,
        0.6618,
        53,
        "F",
        3,
        3.0
      ],
      [
        8.1818,
        0.3209,
        55,
        "G",
        4,
        0.0
      ],
      [
        8.5227,
        0.3209,
        59,
        "G",
        4,
        0.5
      ],
      [
        8.8636,
        0.6618,
        62,
        "G",
        4,
        1.0
      ],
      [
        9.5455,
        0.3209,
        60,
        "G",
        4,
        2.0
      ],
      [
        9.8864,
        0.3209,
        55,
        "G",
        4,
        2.5
      ],
      [
        10.2273,
        0.3209,
        55,
        "G",
        4,
        3.0
      ],
      [
        10.5682,
        0.3209,
        55,
        "G",
        4,
        3.5
      ],
      [
        10.9091,
        0.3209,
        60,
        "C",
        5,
        0.0
      ],
      [
        11.25,
        0.3209,
        60,
        "C",
        5,
        0.5
      ],
      [
        11.5909,
        0.6618,
        60,
        "C",
        5,
        1.0
      ],
      [
        12.2727,
        1.0027,
        57,
        "F",
        5,
        2.0
      ],
      [
        13.6364,
        0.3209,
        59,
        "G",
        6,
        0.0
      ],
      [
        13.9773,
        0.3209,
        59,
        "G",
        6,
        0.5
      ],
      [
        14.3182,
        0.3209,
        59,
        "G",
        6,
        1.0
      ],
      [
        14.6591,
        0.3209,
        59,
        "G",
        6,
        1.5
      ],
      [
        15.0,
        0.3209,
        59,
        "G",
        6,
        2.0
      ],
      [
        15.3409,
        0.3209,
        59,
        "G",
        6,
        2.5
      ],
      [
        15.6818,
        0.3209,
        57,
        "G",
        6,
        3.0
      ],
      [
        16.0227,
        0.3209,
        55,
        "G",
        6,
        3.5
      ],
      [
        16.3636,
        0.3209,
        60,
        "C",
        7,
        0.0
      ],
      [
        16.7045,
        0.3209,
        60,
        "C",
        7,
        0.5
      ],
      [
        17.0455,
        0.3209,
        60,
        "C",
        7,
        1.0
      ],
      [
        17.3864,
        0.3209,
        60,
        "C",
        7,
        1.5
      ],
      [
        17.7273,
        0.3209,
        57,
        "F",
        7,
        2.0
      ],
      [
        18.0682,
        0.3209,
        57,
        "F",
        7,
        2.5
      ],
      [
        18.4091,
        0.3209,
        57,
        "F",
        7,
        3.0
      ],
      [
        18.75,
        0.3209,
        57,
        "F",
        7,
        3.5
      ],
      [
        19.0909,
        0.3209,
        55,
        "G",
        8,
        0.0
      ],
      [
        19.4318,
        0.6618,
        59,
        "G",
        8,
        0.5
      ],
      [
        20.1136,
        1.0027,
        57,
        "G",
        8,
        1.5
      ],
      [
        21.8182,
        0.3209,
        60,
        "C",
        9,
        0.0
      ],
      [
        22.1591,
        0.3209,
        60,
        "C",
        9,
        0.5
      ],
      [
        22.5,
        0.3209,
        60,
        "C",
        9,
        1.0
      ],
      [
        22.8409,
        0.3209,
        60,
        "C",
        9,
        1.5
      ],
      [
        23.1818,
        0.3209,
        57,
        "F",
        9,
        2.0
      ],
      [
        23.5227,
        0.6618,
        57,
        "F",
        9,
        2.5
      ],
      [
        24.2045,
        0.3209,
        57,
        "F",
        9,
        3.5
      ],
      [
        24.5455,
        0.3209,
        59,
        "G",
        10,
        0.0
      ],
      [
        24.8864,
        0.3209,
        59,
        "G",
        10,
        0.5
      ],
      [
        25.2273,
        0.3209,
        59,
        "G",
        10,
        1.0
      ],
      [
        25.5682,
        0.3209,
        59,
        "G",
        10,
        1.5
      ],
      [
        25.9091,
        0.3209,
        57,
        "G",
        10,
        2.0
      ],
      [
        26.25,
        0.6618,
        55,
        "G",
        10,
        2.5
      ],
      [
        27.2727,
        0.6618,
        64,
        "C",
        11,
        0.0
      ],
      [
        27.9545,
        0.3209,
        62,
        "C",
        11,
        1.0
      ],
      [
        28.2955,
        0.3209,
        60,
        "C",
        11,
        1.5
      ],
      [
        28.6364,
        0.6618,
        57,
        "F",
        11,
        2.0
      ],
      [
        29.3182,
        0.6618,
        57,
        "F",
        11,
        3.0
      ],
      [
        30.0,
        0.3209,
        59,
        "G",
        12,
        0.0
      ],
      [
        30.3409,
        0.3209,
        59,
        "G",
        12,
        0.5
      ],
      [
        30.6818,
        1.3436,
        55,
        "G",
        12,
        1.0
      ],
      [
        32.7273,
        0.6618,
        60,
        "C",
        13,
        0.0
      ],
      [
        33.4091,
        0.6618,
        55,
        "C",
        13,
        1.0
      ],
      [
        34.0909,
        0.6618,
        57,
        "F",
        13,
        2.0
      ],
      [
        34.7727,
        0.6618,
        53,
        "F",
        13,
        3.0
      ],
      [
        35.4545,
        0.6618,
        59,
        "G",
        14,
        0.0
      ],
      [
        36.1364,
        0.6618,
        55,
        "G",
        14,
        1.0
      ],
      [
        36.8182,
        0.6618,
        62,
        "G",
        14,
        2.0
      ],
      [
        37.5,
        0.6618,
        59,
        "G",
        14,
        3.0
      ],
      [
        38.1818,
        0.3209,
        60,
        "C",
        15,
        0.0
      ],
      [
        38.5227,
        0.3209,
        64,
        "C",
        15,
        0.5
      ],
      [
        38.8636,
        0.6618,
        62,
        "C",
        15,
        1.0
      ],
      [
        39.5455,
        0.6618,
        60,
        "F",
        15,
        2.0
      ],
      [
        40.2273,
        0.6618,
        57,
        "F",
        15,
        3.0
      ],
      [
        40.9091,
        0.6618,
        55,
        "G",
        16,
        0.0
      ],
      [
        41.5909,
        0.6618,
        59,
        "G",
        16,
        1.0
      ],
      [
        42.2727,
        1.3436,
        60,
        "C",
        16,
        2.0
      ]
    ],
    "lyrics": [
      {
        "time": 12.3,
        "endTime": 16.1,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 17.8,
        "endTime": 21.5,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 22.4,
        "endTime": 27.0,
        "text": "Se necesita una poca de gracia",
        "lang": "es",
        "translation": "You need a little bit of grace"
      },
      {
        "time": 28.8,
        "endTime": 32.3,
        "text": "¡Ay, arriba y arriba!",
        "lang": "es",
        "translation": "Oh, up and up we go!"
      },
      {
        "time": 33.9,
        "endTime": 38.0,
        "text": "¡Bamba, bamba! ¡Bamba, bamba!",
        "lang": "es",
        "translation": "Bamba, bamba! Bamba, bamba!"
      },
      {
        "time": 38.4,
        "endTime": 40.0,
        "text": "¡Arriba, arriba!",
        "lang": "es",
        "translation": "Up and up!"
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/la_bamba_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/la_bamba_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": -12,
    "composer": "Traditional Son Jarocho (Veracruz, Mexico · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 3,
    "songId": "aura_lee",
    "isInstrumental": false,
    "title": "Aura Lee",
    "artist": "George R. Poulton (1861)",
    "language": "English",
    "languageCode": "EN",
    "chordSummary": "4 Chords: G · A7 · D7 · C",
    "backingStyle": "warm_pad",
    "modeFocus": "both",
    "xpBase": 85,
    "description": "Expressive 1861 American acoustic ballad showcasing open G, 2-finger A7, D7, and C chords with Folk Down-Up strumming.",
    "skills": [
      "Open A7 & D7 Transitions",
      "Folk Down-Up (D-D-D-DU)",
      "Warm Open-Position Melody"
    ],
    "p1Sub": "Lyrical frets 0–3 ballad melody with synced 1861 English lyrics",
    "p2Sub": "Relaxed Folk Down-Up strumming across G, A7, D7, and C",
    "p3Sub": "Warm downbeat cowboy chords paired with singing ballad phrases",
    "strumPattern": "folk_du_44",
    "combinedStrumPattern": "anchor_44",
    "tempoMults": [
      0.9,
      0.95,
      1.0
    ],
    "bpm": 72.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 12,
    "keySignature": "G",
    "barChords": [
      "G",
      "D7",
      "G → A7",
      "D7 → G",
      "G → A7",
      "D7 → G",
      "G",
      "D7 → G",
      "C → A7",
      "D7 → G",
      "C → D7",
      "G"
    ],
    "chordEvents": [
      [
        0.0,
        3.3333,
        4.0,
        "G",
        1,
        0.0
      ],
      [
        3.3333,
        3.3333,
        4.0,
        "D7",
        2,
        0.0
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
        "A7",
        3,
        2.0
      ],
      [
        10.0,
        1.6667,
        2.0,
        "D7",
        4,
        0.0
      ],
      [
        11.6667,
        1.6667,
        2.0,
        "G",
        4,
        2.0
      ],
      [
        13.3333,
        1.6667,
        2.0,
        "G",
        5,
        0.0
      ],
      [
        15.0,
        1.6667,
        2.0,
        "A7",
        5,
        2.0
      ],
      [
        16.6667,
        1.6667,
        2.0,
        "D7",
        6,
        0.0
      ],
      [
        18.3333,
        1.6667,
        2.0,
        "G",
        6,
        2.0
      ],
      [
        20.0,
        3.3333,
        4.0,
        "G",
        7,
        0.0
      ],
      [
        23.3333,
        1.6667,
        2.0,
        "D7",
        8,
        0.0
      ],
      [
        25.0,
        1.6667,
        2.0,
        "G",
        8,
        2.0
      ],
      [
        26.6667,
        1.6667,
        2.0,
        "C",
        9,
        0.0
      ],
      [
        28.3333,
        1.6667,
        2.0,
        "A7",
        9,
        2.0
      ],
      [
        30.0,
        1.6667,
        2.0,
        "D7",
        10,
        0.0
      ],
      [
        31.6667,
        1.6667,
        2.0,
        "G",
        10,
        2.0
      ],
      [
        33.3333,
        1.6667,
        2.0,
        "C",
        11,
        0.0
      ],
      [
        35.0,
        1.6667,
        2.0,
        "D7",
        11,
        2.0
      ],
      [
        36.6667,
        3.3333,
        4.0,
        "G",
        12,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        6.6667,
        0.3967,
        50,
        "G",
        3,
        0.0
      ],
      [
        7.0833,
        0.3967,
        55,
        "G",
        3,
        0.5
      ],
      [
        7.5,
        0.3967,
        54,
        "G",
        3,
        1.0
      ],
      [
        7.9167,
        0.3967,
        55,
        "G",
        3,
        1.5
      ],
      [
        8.3333,
        0.3967,
        57,
        "A7",
        3,
        2.0
      ],
      [
        8.75,
        0.3967,
        52,
        "A7",
        3,
        2.5
      ],
      [
        9.1667,
        0.8133,
        57,
        "A7",
        3,
        3.0
      ],
      [
        10.0,
        0.3967,
        55,
        "D7",
        4,
        0.0
      ],
      [
        10.4167,
        0.3967,
        54,
        "D7",
        4,
        0.5
      ],
      [
        10.8333,
        0.3967,
        52,
        "D7",
        4,
        1.0
      ],
      [
        11.25,
        0.3967,
        54,
        "D7",
        4,
        1.5
      ],
      [
        11.6667,
        1.6467,
        55,
        "G",
        4,
        2.0
      ],
      [
        13.3333,
        0.3967,
        50,
        "G",
        5,
        0.0
      ],
      [
        13.75,
        0.3967,
        55,
        "G",
        5,
        0.5
      ],
      [
        14.1667,
        0.3967,
        54,
        "G",
        5,
        1.0
      ],
      [
        14.5833,
        0.3967,
        55,
        "G",
        5,
        1.5
      ],
      [
        15.0,
        0.3967,
        57,
        "A7",
        5,
        2.0
      ],
      [
        15.4167,
        0.3967,
        52,
        "A7",
        5,
        2.5
      ],
      [
        15.8333,
        0.8133,
        57,
        "A7",
        5,
        3.0
      ],
      [
        16.6667,
        0.3967,
        55,
        "D7",
        6,
        0.0
      ],
      [
        17.0833,
        0.3967,
        54,
        "D7",
        6,
        0.5
      ],
      [
        17.5,
        0.3967,
        52,
        "D7",
        6,
        1.0
      ],
      [
        17.9167,
        0.3967,
        54,
        "D7",
        6,
        1.5
      ],
      [
        18.3333,
        1.6467,
        55,
        "G",
        6,
        2.0
      ],
      [
        20.0,
        0.3967,
        59,
        "G",
        7,
        0.0
      ],
      [
        20.4167,
        0.3967,
        59,
        "G",
        7,
        0.5
      ],
      [
        20.8333,
        0.8133,
        59,
        "G",
        7,
        1.0
      ],
      [
        21.6667,
        0.3967,
        59,
        "G",
        7,
        2.0
      ],
      [
        22.0833,
        0.3967,
        59,
        "G",
        7,
        2.5
      ],
      [
        22.5,
        0.8133,
        59,
        "G",
        7,
        3.0
      ],
      [
        23.3333,
        0.3967,
        59,
        "D7",
        8,
        0.0
      ],
      [
        23.75,
        0.3967,
        57,
        "D7",
        8,
        0.5
      ],
      [
        24.1667,
        0.3967,
        55,
        "D7",
        8,
        1.0
      ],
      [
        24.5833,
        0.3967,
        57,
        "D7",
        8,
        1.5
      ],
      [
        25.0,
        1.6467,
        59,
        "G",
        8,
        2.0
      ],
      [
        26.6667,
        0.3967,
        59,
        "C",
        9,
        0.0
      ],
      [
        27.0833,
        0.3967,
        59,
        "C",
        9,
        0.5
      ],
      [
        27.5,
        0.3967,
        60,
        "C",
        9,
        1.0
      ],
      [
        27.9167,
        0.3967,
        59,
        "C",
        9,
        1.5
      ],
      [
        28.3333,
        0.3967,
        57,
        "A7",
        9,
        2.0
      ],
      [
        28.75,
        0.3967,
        52,
        "A7",
        9,
        2.5
      ],
      [
        29.1667,
        0.8133,
        57,
        "A7",
        9,
        3.0
      ],
      [
        30.0,
        0.1883,
        55,
        "D7",
        10,
        0.0
      ],
      [
        30.2083,
        0.1883,
        55,
        "D7",
        10,
        0.25
      ],
      [
        30.4167,
        0.3967,
        54,
        "D7",
        10,
        0.5
      ],
      [
        30.8333,
        0.3967,
        52,
        "D7",
        10,
        1.0
      ],
      [
        31.25,
        0.3967,
        54,
        "D7",
        10,
        1.5
      ],
      [
        31.6667,
        1.6467,
        55,
        "G",
        10,
        2.0
      ]
    ],
    "lyrics": [
      {
        "time": 14.1,
        "endTime": 17.2,
        "text": "As the blackbird in the spring",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 17.4,
        "endTime": 20.9,
        "text": "Sat and piped, I heard him sing",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 27.4,
        "endTime": 28.5,
        "text": "Aura Lee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 29.1,
        "endTime": 30.2,
        "text": "Aura Lee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 31.0,
        "endTime": 34.1,
        "text": "Sunshine came along with thee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 34.6,
        "endTime": 39.1,
        "text": "And swallows in the air",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/aura_lee_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/aura_lee_vocal.m4a",
    "audioOffsetSec": 0.0,
    "octaveShift": -12,
    "composer": "George R. Poulton & W. W. Fosdick (1861 · Public Domain)"
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 4,
    "songId": "greensleeves",
    "isInstrumental": true,
    "title": "Greensleeves",
    "artist": "Traditional 16th c. English",
    "language": "Instrumental",
    "languageCode": null,
    "chordSummary": "Am · G · F · E7 · C",
    "backingStyle": "waltz_chamber",
    "modeFocus": "both",
    "xpBase": 90,
    "description": "Haunting Renaissance acoustic classic in 3/4 A minor — frets 0–3 melody and rich Am–G–F–E7–C chords over Celtic flute, cello, and harp.",
    "skills": [
      "A-Minor Open Melody (Frets 0–3)",
      "Am · G · F · E7 Progression",
      "Level 2 Capstone Performance"
    ],
    "p1Sub": "Expressive frets 0–3 Renaissance acoustic melody in A minor",
    "p2Sub": "Warm 3/4 D - U accompaniment across Am, C, G, F, and E7",
    "p3Sub": "Level 2 Capstone: resonant 3/4 chords framing Greensleeves' melody",
    "strumPattern": "waltz_gentle_34",
    "combinedStrumPattern": "anchor_34",
    "tempoMults": [
      0.85,
      0.9,
      1.0
    ],
    "bpm": 76.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 17,
    "keySignature": "Am",
    "barChords": [
      "Am",
      "Am",
      "C",
      "G",
      "G",
      "F",
      "Am",
      "E7",
      "E7",
      "C",
      "C",
      "G",
      "G",
      "F",
      "E7",
      "Am",
      "Am"
    ],
    "chordEvents": [
      [
        0.0,
        2.3684,
        3.0,
        "Am",
        1,
        0.0
      ],
      [
        2.3684,
        2.3684,
        3.0,
        "Am",
        2,
        0.0
      ],
      [
        4.7368,
        2.3684,
        3.0,
        "C",
        3,
        0.0
      ],
      [
        7.1053,
        2.3684,
        3.0,
        "G",
        4,
        0.0
      ],
      [
        9.4737,
        2.3684,
        3.0,
        "G",
        5,
        0.0
      ],
      [
        11.8421,
        2.3684,
        3.0,
        "F",
        6,
        0.0
      ],
      [
        14.2105,
        2.3684,
        3.0,
        "Am",
        7,
        0.0
      ],
      [
        16.5789,
        2.3684,
        3.0,
        "E7",
        8,
        0.0
      ],
      [
        18.9474,
        2.3684,
        3.0,
        "E7",
        9,
        0.0
      ],
      [
        21.3158,
        2.3684,
        3.0,
        "C",
        10,
        0.0
      ],
      [
        23.6842,
        2.3684,
        3.0,
        "C",
        11,
        0.0
      ],
      [
        26.0526,
        2.3684,
        3.0,
        "G",
        12,
        0.0
      ],
      [
        28.4211,
        2.3684,
        3.0,
        "G",
        13,
        0.0
      ],
      [
        30.7895,
        2.3684,
        3.0,
        "F",
        14,
        0.0
      ],
      [
        33.1579,
        2.3684,
        3.0,
        "E7",
        15,
        0.0
      ],
      [
        35.5263,
        2.3684,
        3.0,
        "Am",
        16,
        0.0
      ],
      [
        37.8947,
        2.3684,
        3.0,
        "Am",
        17,
        0.0
      ]
    ],
    "melodyEvents": [
      [
        1.5789,
        0.7695,
        57,
        "Am",
        1,
        2.0
      ],
      [
        2.3684,
        1.5589,
        60,
        "Am",
        2,
        0.0
      ],
      [
        3.9474,
        0.7695,
        62,
        "Am",
        2,
        2.0
      ],
      [
        4.7368,
        1.1642,
        64,
        "C",
        3,
        0.0
      ],
      [
        5.9211,
        0.3747,
        65,
        "C",
        3,
        1.5
      ],
      [
        6.3158,
        0.7695,
        64,
        "C",
        3,
        2.0
      ],
      [
        7.1053,
        1.5589,
        62,
        "G",
        4,
        0.0
      ],
      [
        8.6842,
        0.7695,
        59,
        "G",
        4,
        2.0
      ],
      [
        9.4737,
        1.1642,
        55,
        "G",
        5,
        0.0
      ],
      [
        10.6579,
        0.3747,
        57,
        "G",
        5,
        1.5
      ],
      [
        11.0526,
        0.7695,
        59,
        "G",
        5,
        2.0
      ],
      [
        11.8421,
        1.5589,
        60,
        "F",
        6,
        0.0
      ],
      [
        13.4211,
        0.7695,
        57,
        "F",
        6,
        2.0
      ],
      [
        14.2105,
        1.1642,
        57,
        "Am",
        7,
        0.0
      ],
      [
        15.3947,
        0.3747,
        56,
        "Am",
        7,
        1.5
      ],
      [
        15.7895,
        0.7695,
        57,
        "Am",
        7,
        2.0
      ],
      [
        16.5789,
        1.5589,
        59,
        "E7",
        8,
        0.0
      ],
      [
        18.1579,
        0.7695,
        56,
        "E7",
        8,
        2.0
      ],
      [
        18.9474,
        2.3484,
        52,
        "E7",
        9,
        0.0
      ],
      [
        21.3158,
        2.3484,
        67,
        "C",
        10,
        0.0
      ],
      [
        23.6842,
        1.1642,
        67,
        "C",
        11,
        0.0
      ],
      [
        24.8684,
        0.3747,
        65,
        "C",
        11,
        1.5
      ],
      [
        25.2632,
        0.7695,
        64,
        "C",
        11,
        2.0
      ],
      [
        26.0526,
        1.5589,
        62,
        "G",
        12,
        0.0
      ],
      [
        27.6316,
        0.7695,
        59,
        "G",
        12,
        2.0
      ],
      [
        28.4211,
        1.1642,
        55,
        "G",
        13,
        0.0
      ],
      [
        29.6053,
        0.3747,
        57,
        "G",
        13,
        1.5
      ],
      [
        30.0,
        0.7695,
        59,
        "G",
        13,
        2.0
      ],
      [
        30.7895,
        1.1642,
        60,
        "F",
        14,
        0.0
      ],
      [
        31.9737,
        0.3747,
        59,
        "F",
        14,
        1.5
      ],
      [
        32.3684,
        0.7695,
        57,
        "F",
        14,
        2.0
      ],
      [
        33.1579,
        1.1642,
        56,
        "E7",
        15,
        0.0
      ],
      [
        34.3421,
        0.3747,
        54,
        "E7",
        15,
        1.5
      ],
      [
        34.7368,
        0.7695,
        56,
        "E7",
        15,
        2.0
      ],
      [
        35.5263,
        2.3484,
        57,
        "Am",
        16,
        0.0
      ],
      [
        37.8947,
        2.3484,
        57,
        "Am",
        17,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/greensleeves_gtr_band.m4a",
    "vocalStemUrl": null,
    "audioOffsetSec": 0.0,
    "octaveShift": 0,
    "composer": "Traditional 16th c. English (Public Domain)"
  }
];

function buildInstrumentLevels(instrument, level1Meta, level2Meta) {
    const l1Lessons = REAL_SONG_SPECS
        .filter((s) => s.instrument === instrument && s.level === 1)
        .sort((a, b) => a.order - b.order)
        .map((s) => (instrument === "piano" ? buildPianoLesson(s) : buildFrettedLesson(s)));
    const l2Lessons = REAL_SONG_SPECS
        .filter((s) => s.instrument === instrument && s.level === 2)
        .sort((a, b) => a.order - b.order)
        .map((s) => (instrument === "piano" ? buildPianoLesson(s) : buildFrettedLesson(s)));
    return [
        { ...level1Meta, lessons: l1Lessons },
        { ...level2Meta, lessons: l2Lessons }
    ];
}

export const PIANO_REAL_SONG_LEVELS_1_2 = buildInstrumentLevels(
    "piano",
    {
        level: 1,
        id: "level_1",
        title: "Famous Beginner Songs · Foundations",
        subtitle: "Play four iconic classics (Ode to Joy, Frère Jacques, Twinkle Star & Minuet in G) with warm organic backing and 0% piano bleed",
        focusTags: ["Real-Song Curriculum", "Middle C & G Position", "C · F · G · G7 Chords", "2 Lyrical · 2 Instrumental"]
    },
    {
        level: 2,
        id: "level_2",
        title: "Famous Beginner Songs · Two-Hand Harmony",
        subtitle: "Step into full two-hand ballads & grooves (Amazing Grace, La Bamba, Aura Lee & Für Elise) with synced lyrics and open-5th bass",
        focusTags: ["Real-Song Curriculum", "3/4 & 4/4 Two-Hand", "G · C · D · Am · E7", "3 Lyrical · 1 Instrumental"]
    }
);

export const UKULELE_REAL_SONG_LEVELS_1_2 = buildInstrumentLevels(
    "ukulele",
    {
        level: 1,
        id: "uku_level_1",
        instrument: "ukulele",
        title: "Famous Beginner Songs · First Chords & Tabs",
        subtitle: "Learn Ode to Joy, Frère Jacques, Oh! Susanna & Sakura Sakura in open position (frets 0–3) with C, F, G7 & Am chords",
        focusTags: ["Real-Song Curriculum", "Frets 0–3 Open Tab", "C · F · G7 · Am", "2 Lyrical · 2 Instrumental"]
    },
    {
        level: 2,
        id: "uku_level_2",
        instrument: "ukulele",
        title: "Famous Beginner Songs · Grooves & Classics",
        subtitle: "Master Amazing Grace, La Bamba, Aloha ʻOe & Canon in C with progressive Down-Up strumming and singing chord-melody",
        focusTags: ["Real-Song Curriculum", "D–DU & 3/4 Waltz", "G · C · D · Em · F", "3 Lyrical · 1 Instrumental"]
    }
);

export const GUITAR_REAL_SONG_LEVELS_1_2 = buildInstrumentLevels(
    "guitar",
    {
        level: 1,
        id: "gtr_level_1",
        instrument: "guitar",
        title: "Famous Beginner Songs · Open-Position Foundations",
        subtitle: "Play Ode to Joy, Frère Jacques, When the Saints & Brahms' Lullaby on frets 0–3 with easy open C, G, G7 & D7 chords",
        focusTags: ["Real-Song Curriculum", "Frets 0–3 Picking", "C · G · G7 · D7", "2 Lyrical · 2 Instrumental"]
    },
    {
        level: 2,
        id: "gtr_level_2",
        instrument: "guitar",
        title: "Famous Beginner Songs · Cowboy Chords & Ballads",
        subtitle: "Build cowboy-chord fluency & 3/4–4/4 grooves across Amazing Grace, La Bamba, Aura Lee & Greensleeves with strict muted-bass discipline",
        focusTags: ["Real-Song Curriculum", "Muted-Bass Discipline", "G · C · D · A7 · Am · E7", "3 Lyrical · 1 Instrumental"]
    }
);

export function getRealSongLevelsForInstrument(instrument) {
    if (instrument === "ukulele") return UKULELE_REAL_SONG_LEVELS_1_2;
    if (instrument === "guitar") return GUITAR_REAL_SONG_LEVELS_1_2;
    if (instrument === "piano") return PIANO_REAL_SONG_LEVELS_1_2;
    return [];
}
