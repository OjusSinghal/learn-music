/**
 * Real-Song Conservatory Curriculum — Level 3 (Piano, Ukulele & Acoustic Guitar)
 *
 * 12 Verified Worldwide 2026 Public-Domain Confident-Beginner Lessons · 39 Musical-Form Parts
 *   - Lesson-Type Balance in Level 3 (per instrument): 1 Solo · 2 Chords · 1 Combined
 *     (Cumulative L1–L3: 4 Solo · 6 Chords · 2 Combined across 12 lessons per instrument!)
 *   - Strict <= 1 New Chord Per Lesson (0 on Solo & Piano Capstone):
 *       Piano:   G7 (L3.1) -> Dm (L3.3) [100% white keys across L1–L3; F# arrives in L4!]
 *       Ukulele: G (L3.1) -> D (L3.2, Amazing Grace Tier 1) -> Em (L3.4) [frets 0–5, Island Strum]
 *       Guitar:  A (L3.1) -> E (L3.3) -> Am (L3.4) [frets 0–4, Campfire Strum, full cowboy chords]
 *   - Musical Form Chunking (3 non-repetitive parts on L3.1–L3.3; 4-part Extended Capstones on L3.4)
 *     using zero-bloat StemTrackPlayer `[audioOffsetSec, clipEndSec]` section slicing (`t = 0.000s` re-zeroed).
 */

import { PianoFingeringEngine } from "../engine/fingering.js";
import {
    getUkuleleFingerStyle,
    parseUkuleleChordBar,
    chordToTabNotes as ukuChordToTabNotes
} from "../ukulele/chords.js";
import {
    getGuitarFingerStyle,
    parseGuitarChordBar,
    chordToTabNotes as gtrChordToTabNotes
} from "../guitar/chords.js";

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
   Beat-Anchored Level 3 Strumming Patterns (Ukulele & Guitar)
   Includes Island Strum (Ukulele) & Campfire Strum (Guitar) with beat-3-safe splitBeats.
   ============================================================================ */

const L3_STRUM_PATTERNS = {
    whole_44: {
        id: "whole_44",
        name: "Whole-Note Down",
        notation: "D - - -",
        description: "One resonant down-strum on beat 1 letting every chord ring clearly across the bar",
        beats: [{ beat: 0, dur: 4.0, dir: "down" }],
        splitBeats: [
            { beat: 0, dur: 2.0, dir: "down" },
            { beat: 2.0, dur: 2.0, dir: "down" }
        ]
    },
    half_44: {
        id: "half_44",
        name: "Half-Note Pulse",
        notation: "D - D -",
        description: "Relaxed down-strums on beats 1 and 3 for crisp string-aim chord changes",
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
    folk_pop_44: {
        id: "folk_pop_44",
        name: "Folk-Pop Groove",
        notation: "D - D U D - D U",
        description: "Driving acoustic folk-pop bounce with crisp up-strums on the '&' of beats 2 and 4",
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
    island_44: {
        id: "island_44",
        name: "Island Strum",
        notation: "D - D U - U D U",
        description: "Syncopated Hawaiian groove — keep your wrist swinging past ghost beat 3",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 1.0, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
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
    campfire_44: {
        id: "campfire_44",
        name: "Campfire Strum",
        notation: "D - D U - U D U",
        description: "Iconic syncopated acoustic campfire groove — keep your wrist gliding past ghost beat 3",
        beats: [
            { beat: 0, dur: 1.0, dir: "down" },
            { beat: 1.0, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 1.0, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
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
    waltz_whole_34: {
        id: "waltz_whole_34",
        name: "3/4 Beat-1 Ring",
        notation: "D - -",
        description: "One warm beat-1 down-strum per 3/4 measure for effortless beginner chord changes",
        beats: [{ beat: 0, dur: 3.0, dir: "down" }],
        splitBeats: [{ beat: 0, dur: 3.0, dir: "down" }]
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
    }
};

function clonePatternMeta(key) {
    if (!key) return null;
    const def = L3_STRUM_PATTERNS[key] || L3_STRUM_PATTERNS.half_44;
    return {
        id: def.id,
        name: def.name,
        notation: def.notation,
        description: def.description,
        beats: def.beats.map((b) => ({ ...b }))
    };
}

/* ============================================================================
   Ergonomic 61-Key Piano Level 3 Voicings (100% White Keys, >= C3 LIL)
   ============================================================================ */

const PIANO_L3_VOICINGS = {
    C:  { root: [48], shell: [60, 67], rh: [60, 64, 67] },
    G:  { root: [43], shell: [55, 62], rh: [55, 59, 62] },
    F:  { root: [41], shell: [53, 60], rh: [53, 57, 60] },
    Am: { root: [45], shell: [57, 64], rh: [57, 60, 64] },
    G7: { root: [43], shell: [59, 65], rh: [59, 65, 67] },
    Dm: { root: [50], shell: [62, 69], rh: [62, 65, 69] },
    Em: { root: [40], shell: [64, 71], rh: [64, 67, 71] }
};

function getPianoL3Voicing(symbol) {
    return PIANO_L3_VOICINGS[symbol] || PIANO_L3_VOICINGS.C;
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

function sliceLyricsForRange(lyrics, startSec, endSec, isFullSong) {
    if (!Array.isArray(lyrics) || lyrics.length === 0) return [];
    if (isFullSong) {
        return lyrics.map((l) => ({
            ...l,
            ...(Array.isArray(l.words) ? { words: l.words.map((w) => ({ ...w })) } : {})
        }));
    }
    const out = [];
    for (let i = 0; i < lyrics.length; i++) {
        const l = lyrics[i];
        if (l.endTime <= startSec + 0.08) continue;
        if (l.time >= endSec - 0.08) continue;
        if (l.time < startSec - 0.35 && l.endTime - startSec < 1.2) continue;
        if (endSec - l.time < 0.75 && l.endTime > endSec + 0.5) continue;
        const shiftedStart = r4(Math.max(0, l.time - startSec));
        const shiftedEnd = r4(Math.max(shiftedStart + 0.25, Math.min(endSec, l.endTime) - startSec));
        const sliced = { ...l, time: shiftedStart, endTime: shiftedEnd };
        if (Array.isArray(l.words) && l.words.length > 0) {
            const shiftedWords = [];
            for (let wi = 0; wi < l.words.length; wi++) {
                const w = l.words[wi];
                if (!w || typeof w !== "object") continue;
                const wTime = Number(w.time ?? w.start ?? 0);
                const wEnd = Number(w.endTime ?? w.end ?? (wTime + 0.1));
                if (wEnd <= startSec + 0.02 || wTime >= endSec - 0.02) continue;
                const ws = r4(Math.max(0, wTime - startSec));
                const we = r4(Math.max(ws + 0.02, Math.min(endSec, wEnd) - startSec));
                shiftedWords.push({ ...w, time: ws, endTime: we });
            }
            if (shiftedWords.length > 0) sliced.words = shiftedWords;
            else delete sliced.words;
        }
        out.push(sliced);
    }
    return out;
}

/* ============================================================================
   Deterministic Level 3 Fretted Tab Mappers
   - Ukulele: Frets 0–5 (G4 pinned to E-3, zero skips!)
   - Guitar:  Frets 0–4 (D/G/B/e strings, zero skips!)
   ============================================================================ */

const UKU_OPEN_MIDIS = [69, 64, 60, 67];
const UKU_STR_NAMES = ["A", "E", "C", "G"];
const UKU_L3_MAP = {
    60: { string: 2, fret: 0, finger: 0 }, // C4 on C-0
    62: { string: 2, fret: 2, finger: 2 }, // D4 on C-2
    64: { string: 1, fret: 0, finger: 0 }, // E4 on E-0
    65: { string: 1, fret: 1, finger: 1 }, // F4 on E-1
    66: { string: 1, fret: 2, finger: 2 }, // F#4 on E-2
    67: { string: 1, fret: 3, finger: 3 }, // G4 pinned on E-3 (0 skips!)
    69: { string: 0, fret: 0, finger: 0 }, // A4 on A-0
    71: { string: 0, fret: 2, finger: 2 }, // B4 on A-2
    72: { string: 0, fret: 3, finger: 3 }, // C5 on A-3
    74: { string: 0, fret: 5, finger: 4 }  // D5 on A-5 (pinky extension!)
};

const GTR_OPEN_MIDIS = [64, 59, 55, 50, 45, 40];
const GTR_STR_NAMES = ["E4", "B3", "G3", "D3", "A2", "E2"];
const GTR_L3_MAP = {
    50: { string: 3, fret: 0, finger: 0 }, // D3 on D-0
    52: { string: 3, fret: 2, finger: 2 }, // E3 on D-2
    54: { string: 3, fret: 4, finger: 4 }, // F#3 on D-4
    55: { string: 2, fret: 0, finger: 0 }, // G3 on G-0
    57: { string: 2, fret: 2, finger: 2 }, // A3 on G-2
    59: { string: 1, fret: 0, finger: 0 }, // B3 on B-0
    60: { string: 1, fret: 1, finger: 1 }, // C4 on B-1
    62: { string: 1, fret: 3, finger: 3 }, // D4 on B-3
    64: { string: 0, fret: 0, finger: 0 }, // E4 on e-0
    65: { string: 0, fret: 1, finger: 1 }, // F4 on e-1
    66: { string: 0, fret: 2, finger: 2 }, // F#4 on e-2
    67: { string: 0, fret: 3, finger: 3 }  // G4 on e-3
};

function mapL3FrettedMelody(instrument, rawEvents, shiftSec = 0.0) {
    const table = instrument === "guitar" ? GTR_L3_MAP : UKU_L3_MAP;
    const openMidis = instrument === "guitar" ? GTR_OPEN_MIDIS : UKU_OPEN_MIDIS;
    const strNames = instrument === "guitar" ? GTR_STR_NAMES : UKU_STR_NAMES;
    const styleFn = instrument === "guitar" ? getGuitarFingerStyle : getUkuleleFingerStyle;

    const notes = [];
    for (let i = 0; i < rawEvents.length; i++) {
        const [rawT, rawDur, midi] = rawEvents[i];
        const pos = table[midi];
        if (!pos) continue;
        const fStyle = styleFn(pos.finger);
        const pitch = openMidis[pos.string] + pos.fret;
        notes.push({
            pitch,
            time: r4(Math.max(0, rawT - shiftSec)),
            duration: r4(Math.max(MIN_DUR, rawDur)),
            string: pos.string,
            stringName: strNames[pos.string],
            fret: pos.fret,
            finger: pos.finger,
            fingerLabel: fStyle.label,
            fingerColor: fStyle.primary,
            lane: "melody",
            hand: "right",
            clef: "treble",
            playStyle: "melody",
            isChordNote: false,
            chordSymbol: null
        });
    }
    return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
}

function emitSingleFrettedStrum(instrument, symbol, timeSec, durSec, dir, groupId) {
    const parseBar = instrument === "guitar" ? parseGuitarChordBar : parseUkuleleChordBar;
    const toTab = instrument === "guitar" ? gtrChordToTabNotes : ukuChordToTabNotes;
    const parsed = parseBar(symbol)[0];
    if (!parsed) return [];
    const strum = toTab(parsed.shape, r4(timeSec), r4(Math.max(MIN_DUR, durSec)), {
        strumDir: dir,
        strumDirection: dir,
        playStyle: "strum",
        lane: "chords",
        hand: "left",
        chordSymbol: parsed.symbol,
        chordGroupId: groupId
    });
    for (let i = 0; i < strum.length; i++) {
        strum[i].playStyle = "strum";
        strum[i].strumDirection = dir;
        strum[i].strumDir = dir;
        strum[i].isChordNote = true;
    }
    return strum;
}

function buildFrettedStrumsForBarRange(instrument, spec, startBar, endBar, patternKey, shiftSec) {
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;
    const def = L3_STRUM_PATTERNS[patternKey] || L3_STRUM_PATTERNS.half_44;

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
            if (beatOffset >= list[k][5] - 1e-3) picked = list[k];
        }
        return picked[3];
    };

    const notes = [];
    for (let barNum = startBar; barNum <= endBar; barNum++) {
        const m = barNum - 1;
        const barEvs = byBar.get(barNum) || [];
        const isSplit = barEvs.length > 1;
        const isFinalBar = barNum === endBar;
        const mStart = m * measureSec;

        if (isFinalBar && !isSplit) {
            const sym = resolveSymbolAtBarBeat(barNum, 0);
            const dur = r4(Math.max(MIN_DUR, measureSec * 0.90 - ARTICULATION_GAP));
            notes.push(
                ...emitSingleFrettedStrum(
                    instrument,
                    sym,
                    Math.max(0, mStart - shiftSec),
                    dur,
                    "down",
                    `l3_${instrument}_${spec.songId}_b${barNum}_cad_${sym}`
                )
            );
            continue;
        }

        const pulses = (isSplit && Array.isArray(def.splitBeats)) ? def.splitBeats : def.beats;
        for (let p = 0; p < pulses.length; p++) {
            const pulse = pulses[p];
            if (pulse.beat >= spec.beatsPerMeasure - 1e-4) continue;
            const sym = resolveSymbolAtBarBeat(barNum, pulse.beat);
            const t = Math.max(0, mStart + pulse.beat * beatSec - shiftSec);
            const dur = r4(Math.max(MIN_DUR, pulse.dur * beatSec - ARTICULATION_GAP));
            const dir = pulse.dir === "up" ? "up" : "down";
            notes.push(
                ...emitSingleFrettedStrum(
                    instrument,
                    sym,
                    t,
                    dur,
                    dir,
                    `l3_${instrument}_${spec.songId}_b${barNum}_p${p}_${sym}`
                )
            );
        }
    }

    return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
}

function buildPianoL3ChordsForBarRange(spec, startBar, endBar, style, shiftSec) {
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;
    const endSec = endBar * measureSec;

    const events = [];
    for (let i = 0; i < spec.chordEvents.length; i++) {
        const [rawT, cDur, cBeats, sym, barNum] = spec.chordEvents[i];
        if (barNum < startBar || barNum > endBar) continue;
        const t = r4(Math.max(0, rawT - shiftSec));
        const v = getPianoL3Voicing(sym);
        const isFinal = barNum === endBar && rawT + cDur >= endSec - 0.05;
        const holdDur = r4(Math.max(MIN_DUR, cDur - 0.08));

        if (style === "rh_triad_whole") {
            events.push([t, holdDur, "right", v.rh, sym]);
        } else if (style === "rh_triad_half") {
            if (isFinal || cBeats <= 2.1) {
                events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                events.push([t, r4(Math.max(MIN_DUR, 2.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                events.push([r4(t + 2.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 2.0) * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
            }
        } else if (style === "rh_broken_waltz") {
            if (isFinal) {
                events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                const noteDur = r4(Math.max(MIN_DUR, beatSec - ARTICULATION_GAP));
                events.push([t, noteDur, "right", [v.rh[0]], sym]);
                events.push([r4(t + beatSec), noteDur, "right", [v.rh[1]], sym]);
                events.push([r4(t + 2.0 * beatSec), noteDur, "right", [v.rh[2]], sym]);
            }
        } else if (style === "rh_broken_wave") {
            if (isFinal) {
                events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                const noteDur = r4(Math.max(MIN_DUR, beatSec - ARTICULATION_GAP));
                const seq = [v.rh[0], v.rh[1], v.rh[2], v.rh[1]];
                const nSteps = Math.min(seq.length, Math.max(1, Math.round(cBeats)));
                for (let s = 0; s < nSteps; s++) {
                    events.push([r4(t + s * beatSec), noteDur, "right", [seq[s]], sym]);
                }
            }
        } else if (style === "two_hand_waltz") {
            events.push([t, holdDur, "left", v.root, sym]);
            if (isFinal) {
                events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                const noteDur = r4(Math.max(MIN_DUR, beatSec - ARTICULATION_GAP));
                events.push([r4(t + beatSec), noteDur, "right", v.rh, sym]);
                events.push([r4(t + 2.0 * beatSec), noteDur, "right", v.rh, sym]);
            }
        } else {
            // two_hand_root_triad
            events.push([t, holdDur, "left", v.root, sym]);
            if (isFinal || cBeats <= 2.1) {
                events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                events.push([t, r4(Math.max(MIN_DUR, 2.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                events.push([r4(t + 2.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 2.0) * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
            }
        }
    }
    return buildPianoNotesFromEvents(events);
}

function buildPianoL3Lesson(spec) {
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;
    const lessonId = `l${spec.level}_lesson_${spec.order}`;
    const baseBacking = {
        mode: "two_stem_audio",
        excludeInstrument: "piano",
        soundfontUrl: null,
        bandStemUrl: spec.bandStemUrl,
        vocalStemUrl: spec.isInstrumental ? null : spec.vocalStemUrl,
        bandGain: spec.isInstrumental ? 0.88 : 0.85,
        vocalGain: spec.isInstrumental ? 0.0 : 0.90,
        bandEvents: []
    };

    const parts = spec.partPlans.map((plan, idx) => {
        const partId = `l${spec.level}_${spec.order}_p${plan.partNumber}`;
        const isFull = plan.startBar === 1 && plan.endBar === spec.totalBars;
        const startSec = r4((plan.startBar - 1) * measureSec);
        const endSec = r4(plan.endBar * measureSec);
        const clipEndSec = plan.endBar >= spec.totalBars
            ? null
            : r4(plan.clipEndSecOverride ? plan.clipEndSecOverride : endSec + 0.15);
        const numBars = plan.endBar - plan.startBar + 1;

        let notes = [];
        let targetHands = { left: false, right: true };

        if (spec.lessonType === "solo") {
            const melEvents = spec.melodyEvents
                .filter((ev) => ev[0] >= startSec - 1e-3 && ev[0] < endSec - 1e-3)
                .map(([t, dur, midi, sym]) => [r4(Math.max(0, t - startSec)), dur, "right", [midi], sym]);
            notes = buildPianoNotesFromEvents(melEvents);
            targetHands = { left: false, right: true };
        } else if (spec.lessonType === "chords") {
            const style = plan.pianoChordStyle || "rh_triad_half";
            notes = buildPianoL3ChordsForBarRange(spec, plan.startBar, plan.endBar, style, startSec);
            targetHands = { left: style === "two_hand_root_triad" || style === "two_hand_waltz", right: true };
        } else {
            // Combined: true two-hand piano (RH melody + LH ground bass roots)
            const melEvents = spec.melodyEvents
                .filter((ev) => ev[0] >= startSec - 1e-3 && ev[0] < endSec - 1e-3)
                .map(([t, dur, midi, sym]) => [r4(Math.max(0, t - startSec)), dur, "right", [midi], sym]);
            const lhEvents = spec.chordEvents
                .filter((ev) => ev[4] >= plan.startBar && ev[4] <= plan.endBar)
                .map(([t, cDur, , sym]) => {
                    const v = getPianoL3Voicing(sym);
                    return [r4(Math.max(0, t - startSec)), r4(Math.max(MIN_DUR, cDur - 0.08)), "left", v.root, sym];
                });
            notes = buildPianoNotesFromEvents([...melEvents, ...lhEvents]);
            targetHands = { left: true, right: true };
        }

        const song = PianoFingeringEngine.ensureSongFingering({
            id: `curr_l${spec.level}_${spec.order}_p${plan.partNumber}`,
            title: `${spec.title} (${plan.titleSuffix})`,
            artist: /public domain/i.test(spec.composer) ? spec.composer : `${spec.composer} (Public Domain)`,
            bpm: spec.bpm,
            beatsPerMeasure: spec.beatsPerMeasure,
            timeSignature: [...spec.timeSignature],
            keySignature: spec.keySignature,
            backingStyle: spec.backingStyle,
            chords: spec.barChords.slice(plan.startBar - 1, plan.endBar),
            beatGrid: buildBeatGrid(numBars, spec.bpm, spec.beatsPerMeasure, 0.0),
            lyrics: spec.isInstrumental ? [] : sliceLyricsForRange(spec.lyrics, startSec, endSec, isFull),
            defaultTempoMultiplier: plan.tempoMult,
            backingConfig: {
                ...baseBacking,
                audioOffsetSec: startSec,
                clipEndSec
            },
            notes
        });

        return {
            id: partId,
            lessonId,
            level: spec.level,
            partNumber: plan.partNumber,
            instrument: "piano",
            title: `${spec.title} — ${plan.titleSuffix}`,
            shortLabel: plan.shortLabel,
            sectionBadge: plan.sectionBadge,
            sectionType: plan.sectionType,
            subtitle: plan.subtitle,
            partType: spec.lessonType,
            startBar: plan.startBar,
            endBar: plan.endBar,
            defaultTempoMultiplier: plan.tempoMult,
            targetHands,
            xpReward: spec.xpBase + idx * 10,
            song
        };
    });

    return {
        id: lessonId,
        level: spec.level,
        order: spec.order,
        instrument: "piano",
        isRealSong: true,
        openStringsOnly: false,
        songSlug: spec.songId,
        isInstrumental: Boolean(spec.isInstrumental),
        title: spec.title,
        artist: spec.artist,
        language: spec.language,
        languageCode: spec.languageCode,
        lessonType: spec.lessonType,
        modeFocus: spec.lessonType,
        newChordUnlocked: spec.newChordUnlocked || null,
        cumulativeChords: [...spec.cumulativeChords],
        spiralSeries: spec.spiralSeries ? { ...spec.spiralSeries } : null,
        chordSummary: spec.chordSummary,
        bleedBadge: "0% Piano Bleed",
        licenseNote: "Public Domain",
        description: spec.description,
        skills: [...spec.skills],
        strumPattern: null,
        parts
    };
}

function buildCombinedL3FrettedNotes(inst, spec, plan, startSec, endSec) {
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;

    if (spec.combinedMode === "uku_sloop_john_b_verse_chorus") {
        // Bars 1..8: Verse Island Strums (G, Em, C, D; Bar 8 whole-note ringing G for clean transition!)
        // Bars 9..12: Chorus single-note melody hook (frets 0–5, ending cleanly before Bar 12 beat 4!)
        // Bars 13..16: Finale Island Strums (G, Em, C -> D, G)
        const notes = [];
        if (plan.startBar <= 8) {
            const vStart = Math.max(plan.startBar, 1);
            const vEnd = Math.min(plan.endBar, 8);
            if (vStart <= 7) {
                const sEnd = Math.min(vEnd, 7);
                notes.push(...buildFrettedStrumsForBarRange(inst, spec, vStart, sEnd, plan.strumPattern || "island_44", startSec));
            }
            if (vEnd >= 8 && vStart <= 8) {
                const b8Start = 7 * measureSec - startSec;
                notes.push(
                    ...emitSingleFrettedStrum(
                        inst,
                        "G",
                        Math.max(0, b8Start),
                        measureSec * 0.88 - ARTICULATION_GAP,
                        "down",
                        "l3_uku_sloop_john_b_b8_ring_G"
                    )
                );
            }
        }
        if (plan.endBar >= 9 && plan.startBar <= 12) {
            const mStartSec = Math.max(startSec, 8 * measureSec);
            const mEndSec = Math.min(endSec, 11 * measureSec + 3.5 * beatSec);
            const chorusMel = spec.melodyEvents.filter((ev) => ev[0] >= mStartSec - 1e-3 && ev[0] < mEndSec - 1e-3);
            notes.push(...mapL3FrettedMelody(inst, chorusMel, startSec));
        }
        if (plan.endBar >= 13) {
            const fStart = Math.max(plan.startBar, 13);
            const fEnd = Math.min(plan.endBar, 16);
            notes.push(...buildFrettedStrumsForBarRange(inst, spec, fStart, fEnd, plan.strumPattern || "island_44", startSec));
        }
        return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
    }

    if (spec.combinedMode === "gtr_frere_jacques_hook_chords") {
        // Bars 1..6: Clean single-note treble melody hook on B & e strings (frets 0–3, 0 skips!)
        // Bars 7..14: Warm C <-> Am <-> G double-anchor strumming (0 overlaps!)
        const notes = [];
        if (plan.startBar <= 6) {
            const mStartSec = Math.max(startSec, 0.0);
            const mEndSec = Math.min(endSec, 6 * measureSec);
            const hookMel = spec.melodyEvents.filter((ev) => ev[0] >= mStartSec - 1e-3 && ev[0] < mEndSec - 1e-3);
            notes.push(...mapL3FrettedMelody(inst, hookMel, startSec));
        }
        if (plan.endBar >= 7) {
            const cStart = Math.max(plan.startBar, 7);
            const cEnd = Math.min(plan.endBar, 14);
            notes.push(...buildFrettedStrumsForBarRange(inst, spec, cStart, cEnd, plan.strumPattern || "folk_pop_44", startSec));
        }
        return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
    }

    return [];
}

function buildFrettedL3Lesson(spec) {
    const inst = spec.instrument;
    const prefix = inst === "guitar" ? "gtr" : "uku";
    const tuning = inst === "guitar" ? "E2-A2-D3-G3-B3-E4" : "G4-C4-E4-A4";
    const bleedBadge = inst === "guitar" ? "0% Guitar Bleed" : "0% Ukulele Bleed";
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;
    const lessonId = `${prefix}_l${spec.level}_lesson_${spec.order}`;

    const baseBacking = {
        mode: "two_stem_audio",
        excludeInstrument: inst,
        soundfontUrl: null,
        bandStemUrl: spec.bandStemUrl,
        vocalStemUrl: spec.isInstrumental ? null : spec.vocalStemUrl,
        bandGain: spec.isInstrumental ? 0.88 : 0.85,
        vocalGain: spec.isInstrumental ? 0.0 : 0.90,
        bandEvents: []
    };

    const lessonPattern = spec.strumPattern ? clonePatternMeta(spec.strumPattern) : null;

    const parts = spec.partPlans.map((plan, idx) => {
        const partId = `${prefix}_l${spec.level}_${spec.order}_p${plan.partNumber}`;
        const isFull = plan.startBar === 1 && plan.endBar === spec.totalBars;
        const startSec = r4((plan.startBar - 1) * measureSec);
        const endSec = r4(plan.endBar * measureSec);
        const clipEndSec = plan.endBar >= spec.totalBars
            ? null
            : r4(plan.clipEndSecOverride ? plan.clipEndSecOverride : endSec + 0.15);
        const numBars = plan.endBar - plan.startBar + 1;

        let notes = [];
        let playStyle = "melody";
        let partPattern = null;
        let targetHands = { left: false, right: true };

        if (spec.lessonType === "solo") {
            const sliceMel = spec.melodyEvents.filter((ev) => ev[0] >= startSec - 1e-3 && ev[0] < endSec - 1e-3);
            notes = mapL3FrettedMelody(inst, sliceMel, startSec);
            playStyle = "melody";
            partPattern = null;
            targetHands = { left: false, right: true };
        } else if (spec.lessonType === "chords") {
            const pKey = plan.strumPattern || spec.strumPattern || "half_44";
            partPattern = clonePatternMeta(pKey);
            notes = buildFrettedStrumsForBarRange(inst, spec, plan.startBar, plan.endBar, pKey, startSec);
            playStyle = "strum";
            targetHands = { left: true, right: false };
        } else {
            notes = buildCombinedL3FrettedNotes(inst, spec, plan, startSec, endSec);
            const hasStrum = notes.some((n) => n.playStyle === "strum");
            const hasMel = notes.some((n) => n.playStyle === "melody");
            playStyle = (hasStrum && hasMel) ? "combined" : (hasStrum ? "strum" : "melody");
            partPattern = hasStrum ? clonePatternMeta(plan.strumPattern || spec.strumPattern) : null;
            targetHands = { left: hasStrum, right: hasMel };
        }

        const song = {
            id: `${prefix}_curr_l${spec.level}_${spec.order}_p${plan.partNumber}`,
            title: `${spec.title} (${plan.titleSuffix})`,
            artist: /public domain/i.test(spec.composer) ? spec.composer : `${spec.composer} (Public Domain)`,
            instrument: inst,
            tuning,
            maxFret: 12,
            bpm: spec.bpm,
            beatsPerMeasure: spec.beatsPerMeasure,
            timeSignature: [...spec.timeSignature],
            keySignature: spec.keySignature,
            backingStyle: spec.backingStyle,
            chords: spec.barChords.slice(plan.startBar - 1, plan.endBar),
            beatGrid: buildBeatGrid(numBars, spec.bpm, spec.beatsPerMeasure, 0.0),
            lyrics: spec.isInstrumental ? [] : sliceLyricsForRange(spec.lyrics, startSec, endSec, isFull),
            defaultTempoMultiplier: plan.tempoMult,
            playStyle,
            strumPattern: partPattern,
            backingConfig: {
                ...baseBacking,
                audioOffsetSec: startSec,
                clipEndSec
            },
            notes
        };

        return {
            id: partId,
            lessonId,
            level: spec.level,
            partNumber: plan.partNumber,
            instrument: inst,
            title: `${spec.title} — ${plan.titleSuffix}`,
            shortLabel: plan.shortLabel,
            sectionBadge: plan.sectionBadge,
            sectionType: plan.sectionType,
            subtitle: plan.subtitle,
            partType: spec.lessonType,
            startBar: plan.startBar,
            endBar: plan.endBar,
            playStyle,
            strumPattern: partPattern,
            defaultTempoMultiplier: plan.tempoMult,
            targetHands,
            xpReward: spec.xpBase + idx * 10,
            song
        };
    });

    return {
        id: lessonId,
        level: spec.level,
        order: spec.order,
        instrument: inst,
        isRealSong: true,
        openStringsOnly: false,
        songSlug: spec.songId,
        isInstrumental: Boolean(spec.isInstrumental),
        title: spec.title,
        artist: spec.artist,
        language: spec.language,
        languageCode: spec.languageCode,
        lessonType: spec.lessonType,
        modeFocus: spec.lessonType,
        newChordUnlocked: spec.newChordUnlocked || null,
        cumulativeChords: [...spec.cumulativeChords],
        spiralSeries: spec.spiralSeries ? { ...spec.spiralSeries } : null,
        chordSummary: spec.chordSummary,
        bleedBadge,
        licenseNote: "Public Domain",
        description: spec.description,
        skills: [...spec.skills],
        strumPattern: lessonPattern,
        parts
    };
}

const REAL_SONG_L3_SPECS = [
  {
    "instrument": "piano",
    "level": 3,
    "order": 1,
    "songId": "scarborough_fair_am",
    "isInstrumental": false,
    "title": "Scarborough Fair",
    "artist": "Traditional English Ballad",
    "composer": "Traditional (17th Century, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "G7",
    "cumulativeChords": [
      "C",
      "G",
      "F",
      "Am",
      "G7"
    ],
    "spiralSeries": null,
    "chordSummary": "5 Chords: Am · C · G · F · +G7",
    "backingStyle": "waltz_chamber",
    "xpBase": 85,
    "description": "Unlock the effortless zero-jump G7 shell (B3–F4–G4) on this timeless 3/4 English ballad, progressing from block triads into flowing broken-waltz waves and two-hand oom-pah-pah.",
    "skills": [
      "Zero-Jump G7 Shell (1–4–5)",
      "3/4 Broken-Triad Waltz Waves",
      "Two-Hand Waltz Accompaniment"
    ],
    "bpm": 80.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 16,
    "keySignature": "Am",
    "barChords": [
      "Am",
      "Am",
      "G",
      "Am",
      "C",
      "G7",
      "C",
      "G7",
      "Am",
      "C",
      "F",
      "G7",
      "Am",
      "F",
      "G7",
      "Am"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        2.25,
        3.0,
        "Am",
        1,
        0.0
      ],
      [
        2.25,
        2.25,
        3.0,
        "Am",
        2,
        0.0
      ],
      [
        4.5,
        2.25,
        3.0,
        "G",
        3,
        0.0
      ],
      [
        6.75,
        2.25,
        3.0,
        "Am",
        4,
        0.0
      ],
      [
        9.0,
        2.25,
        3.0,
        "C",
        5,
        0.0
      ],
      [
        11.25,
        2.25,
        3.0,
        "G7",
        6,
        0.0
      ],
      [
        13.5,
        2.25,
        3.0,
        "C",
        7,
        0.0
      ],
      [
        15.75,
        2.25,
        3.0,
        "G7",
        8,
        0.0
      ],
      [
        18.0,
        2.25,
        3.0,
        "Am",
        9,
        0.0
      ],
      [
        20.25,
        2.25,
        3.0,
        "C",
        10,
        0.0
      ],
      [
        22.5,
        2.25,
        3.0,
        "F",
        11,
        0.0
      ],
      [
        24.75,
        2.25,
        3.0,
        "G7",
        12,
        0.0
      ],
      [
        27.0,
        2.25,
        3.0,
        "Am",
        13,
        0.0
      ],
      [
        29.25,
        2.25,
        3.0,
        "F",
        14,
        0.0
      ],
      [
        31.5,
        2.25,
        3.0,
        "G7",
        15,
        0.0
      ],
      [
        33.75,
        2.25,
        3.0,
        "Am",
        16,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 9.08,
        "endTime": 17.74,
        "text": "Parsley, sage, rosemary and thyme",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 18.02,
        "endTime": 21.62,
        "text": "Remember me to one who lives there",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/scarborough_fair_am_band.m4a",
    "vocalStemUrl": "audio_backing/l3_l4/scarborough_fair_am_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "Block Triads",
        "sectionType": "section_a",
        "titleSuffix": "First Half (Block Triads)",
        "subtitle": "Lock in Am, C, G & the new G7 shell with warm 1-per-bar chords (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "pianoChordStyle": "rh_triad_whole"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Broken Waves",
        "sectionBadge": "Broken 3/4",
        "sectionType": "section_b",
        "titleSuffix": "Second Half (Broken Waltz)",
        "subtitle": "Roll each 3/4 chord upward as a gentle broken-triad wave (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9,
        "pianoChordStyle": "rh_broken_waltz"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Waltz",
        "sectionBadge": "Two-Hand",
        "sectionType": "full",
        "titleSuffix": "Full Song (Two-Hand Waltz)",
        "subtitle": "Combine Left-Hand bass roots on beat 1 with Right-Hand waltz triads (Bars 1–16)",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "pianoChordStyle": "two_hand_waltz"
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 3,
    "order": 2,
    "songId": "brahms_lullaby_pno",
    "isInstrumental": true,
    "title": "Brahms' Lullaby",
    "artist": "Johannes Brahms",
    "composer": "Johannes Brahms (Op. 49 No. 4, 1868, Public Domain)",
    "language": "Instrumental",
    "languageCode": "INST",
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C",
      "G",
      "F",
      "Am",
      "G7"
    ],
    "spiralSeries": null,
    "chordSummary": "Melody Only · Full C4–C5 White-Key Octave",
    "backingStyle": "waltz_chamber",
    "xpBase": 90,
    "description": "Sing Johannes Brahms' tender 3/4 lullaby across the full white-key C4–C5 octave, mastering gentle pickup eighths, octave leaps, and connected legato phrasing.",
    "skills": [
      "Full C4–C5 Octave Span",
      "3/4 Pickup 8th Notes",
      "Expressive Legato Phrasing"
    ],
    "bpm": 78.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 17,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "C",
      "C",
      "G7",
      "G7",
      "G7",
      "G7",
      "C",
      "F",
      "C",
      "F",
      "G7",
      "F",
      "C",
      "G7",
      "C"
    ],
    "melodyEvents": [
      [
        1.5385,
        0.3596,
        64,
        "C"
      ],
      [
        1.9231,
        0.3596,
        64,
        "C"
      ],
      [
        2.3077,
        1.5135,
        67,
        "C"
      ],
      [
        3.8462,
        0.3596,
        64,
        "C"
      ],
      [
        4.2308,
        0.3596,
        64,
        "C"
      ],
      [
        4.6154,
        1.5135,
        67,
        "C"
      ],
      [
        6.1538,
        0.3596,
        64,
        "C"
      ],
      [
        6.5385,
        0.3596,
        67,
        "C"
      ],
      [
        6.9231,
        0.7442,
        72,
        "C"
      ],
      [
        7.6923,
        1.1288,
        71,
        "C"
      ],
      [
        8.8462,
        0.3596,
        69,
        "C"
      ],
      [
        9.2308,
        0.7442,
        69,
        "G7"
      ],
      [
        10.0,
        0.7442,
        67,
        "G7"
      ],
      [
        10.7692,
        0.3596,
        62,
        "G7"
      ],
      [
        11.1538,
        0.3596,
        64,
        "G7"
      ],
      [
        11.5385,
        0.7442,
        65,
        "G7"
      ],
      [
        12.3077,
        0.7442,
        62,
        "G7"
      ],
      [
        13.0769,
        0.3596,
        62,
        "G7"
      ],
      [
        13.4615,
        0.3596,
        64,
        "G7"
      ],
      [
        13.8462,
        1.5135,
        65,
        "G7"
      ],
      [
        15.3846,
        0.3596,
        62,
        "G7"
      ],
      [
        15.7692,
        0.3596,
        65,
        "G7"
      ],
      [
        16.1538,
        0.3596,
        71,
        "G7"
      ],
      [
        16.5385,
        0.3596,
        69,
        "G7"
      ],
      [
        16.9231,
        0.7442,
        67,
        "G7"
      ],
      [
        17.6923,
        0.7442,
        71,
        "G7"
      ],
      [
        18.4615,
        1.5135,
        72,
        "C"
      ],
      [
        20.0,
        0.3596,
        60,
        "C"
      ],
      [
        20.3846,
        0.3596,
        60,
        "C"
      ],
      [
        20.7692,
        1.5135,
        72,
        "F"
      ],
      [
        22.3077,
        0.3596,
        69,
        "F"
      ],
      [
        22.6923,
        0.3596,
        65,
        "F"
      ],
      [
        23.0769,
        1.5135,
        67,
        "C"
      ],
      [
        24.6154,
        0.3596,
        64,
        "C"
      ],
      [
        25.0,
        0.3596,
        60,
        "C"
      ],
      [
        25.3846,
        0.7442,
        65,
        "F"
      ],
      [
        26.1538,
        0.7442,
        67,
        "F"
      ],
      [
        26.9231,
        0.7442,
        69,
        "F"
      ],
      [
        27.6923,
        1.5135,
        67,
        "G7"
      ],
      [
        29.2308,
        0.3596,
        60,
        "G7"
      ],
      [
        29.6154,
        0.3596,
        60,
        "G7"
      ],
      [
        30.0,
        1.5135,
        72,
        "F"
      ],
      [
        31.5385,
        0.3596,
        69,
        "F"
      ],
      [
        31.9231,
        0.3596,
        65,
        "F"
      ],
      [
        32.3077,
        1.5135,
        67,
        "C"
      ],
      [
        33.8462,
        0.3596,
        64,
        "C"
      ],
      [
        34.2308,
        0.3596,
        60,
        "C"
      ],
      [
        34.6154,
        0.7442,
        65,
        "G7"
      ],
      [
        35.3846,
        0.7442,
        64,
        "G7"
      ],
      [
        36.1538,
        0.7442,
        62,
        "G7"
      ],
      [
        36.9231,
        2.2827,
        60,
        "C"
      ]
    ],
    "chordEvents": [
      [
        0.0,
        2.3077,
        3.0,
        "C",
        1,
        0.0
      ],
      [
        2.3077,
        2.3077,
        3.0,
        "C",
        2,
        0.0
      ],
      [
        4.6154,
        2.3077,
        3.0,
        "C",
        3,
        0.0
      ],
      [
        6.9231,
        2.3077,
        3.0,
        "C",
        4,
        0.0
      ],
      [
        9.2308,
        2.3077,
        3.0,
        "G7",
        5,
        0.0
      ],
      [
        11.5385,
        2.3077,
        3.0,
        "G7",
        6,
        0.0
      ],
      [
        13.8462,
        2.3077,
        3.0,
        "G7",
        7,
        0.0
      ],
      [
        16.1538,
        2.3077,
        3.0,
        "G7",
        8,
        0.0
      ],
      [
        18.4615,
        2.3077,
        3.0,
        "C",
        9,
        0.0
      ],
      [
        20.7692,
        2.3077,
        3.0,
        "F",
        10,
        0.0
      ],
      [
        23.0769,
        2.3077,
        3.0,
        "C",
        11,
        0.0
      ],
      [
        25.3846,
        2.3077,
        3.0,
        "F",
        12,
        0.0
      ],
      [
        27.6923,
        2.3077,
        3.0,
        "G7",
        13,
        0.0
      ],
      [
        30.0,
        2.3077,
        3.0,
        "F",
        14,
        0.0
      ],
      [
        32.3077,
        2.3077,
        3.0,
        "C",
        15,
        0.0
      ],
      [
        34.6154,
        2.3077,
        3.0,
        "G7",
        16,
        0.0
      ],
      [
        36.9231,
        2.3077,
        3.0,
        "C",
        17,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l3_l4/brahms_lullaby_pno_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Theme A",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "Theme A (Gentle Pickup)",
        "subtitle": "Opening 3/4 melody with graceful 8th-note pickups up to C5 (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Theme B",
        "sectionBadge": "Octave Leap",
        "sectionType": "section_b",
        "titleSuffix": "Theme B (C4–C5 Leaps)",
        "subtitle": "Flowing octave arches and tender closing cadence (Bars 9–17)",
        "startBar": 9,
        "endBar": 17,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Lullaby",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song (Concert Lullaby)",
        "subtitle": "Complete 17-bar chamber lullaby at full flowing waltz tempo",
        "startBar": 1,
        "endBar": 17,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 3,
    "order": 3,
    "songId": "wayfaring_stranger",
    "isInstrumental": false,
    "title": "Wayfaring Stranger",
    "artist": "Traditional American Spiritual",
    "composer": "Traditional (c. 1858, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "Dm",
    "cumulativeChords": [
      "C",
      "G",
      "F",
      "Am",
      "G7",
      "Dm"
    ],
    "spiralSeries": null,
    "chordSummary": "6 Chords: Am · +Dm · F · G7 · C",
    "backingStyle": "classical_strings",
    "xpBase": 95,
    "description": "Unlock soulful D Minor (D4–F4–A4) — still 100% white keys — and weave rolling 4/4 broken-triad accompaniment waves beneath this poignant American folk spiritual.",
    "skills": [
      "D Minor Triad (D–F–A)",
      "Rolling 4/4 Broken Waves",
      "Minor-Key Cadence Control"
    ],
    "bpm": 82.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "Am",
    "barChords": [
      "Am",
      "Am",
      "Dm",
      "Am",
      "Am",
      "F",
      "G7",
      "Am",
      "F",
      "C",
      "F",
      "G7",
      "Am",
      "Dm",
      "G7",
      "Am"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        2.9268,
        4.0,
        "Am",
        1,
        0.0
      ],
      [
        2.9268,
        2.9268,
        4.0,
        "Am",
        2,
        0.0
      ],
      [
        5.8537,
        2.9268,
        4.0,
        "Dm",
        3,
        0.0
      ],
      [
        8.7805,
        2.9268,
        4.0,
        "Am",
        4,
        0.0
      ],
      [
        11.7073,
        2.9268,
        4.0,
        "Am",
        5,
        0.0
      ],
      [
        14.6341,
        2.9268,
        4.0,
        "F",
        6,
        0.0
      ],
      [
        17.561,
        2.9268,
        4.0,
        "G7",
        7,
        0.0
      ],
      [
        20.4878,
        2.9268,
        4.0,
        "Am",
        8,
        0.0
      ],
      [
        23.4146,
        2.9268,
        4.0,
        "F",
        9,
        0.0
      ],
      [
        26.3415,
        2.9268,
        4.0,
        "C",
        10,
        0.0
      ],
      [
        29.2683,
        2.9268,
        4.0,
        "F",
        11,
        0.0
      ],
      [
        32.1951,
        2.9268,
        4.0,
        "G7",
        12,
        0.0
      ],
      [
        35.122,
        2.9268,
        4.0,
        "Am",
        13,
        0.0
      ],
      [
        38.0488,
        2.9268,
        4.0,
        "Dm",
        14,
        0.0
      ],
      [
        40.9756,
        2.9268,
        4.0,
        "G7",
        15,
        0.0
      ],
      [
        43.9024,
        2.9268,
        4.0,
        "Am",
        16,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 0.16,
        "endTime": 3.6,
        "text": "I am a poor wayfaring stranger",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 8.22,
        "endTime": 11.8,
        "text": "Traveling through this world of woe",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.6,
        "endTime": 16.5,
        "text": "In that bright land to which I go",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 24.9,
        "endTime": 29.92,
        "text": "I'm going there to see my father",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 31.11,
        "endTime": 35.89,
        "text": "I'm going there no more to roam",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 36.94,
        "endTime": 40.4,
        "text": "I'm only going over Jordan",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 40.9,
        "endTime": 43.5,
        "text": "I'm only going over home",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/wayfaring_stranger_band.m4a",
    "vocalStemUrl": "audio_backing/l3_l4/wayfaring_stranger_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse 1",
        "sectionBadge": "Half-Note Chords",
        "sectionType": "section_a",
        "titleSuffix": "Verse 1 (Steady Triads)",
        "subtitle": "Anchor Am ↔ Dm and F → G7 with warm half-note triads (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "pianoChordStyle": "rh_triad_half"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Broken Waves",
        "sectionBadge": "Broken 4/4",
        "sectionType": "section_b",
        "titleSuffix": "Verse 2 (Rolling Waves)",
        "subtitle": "Flow through F, C, Am, Dm & G7 with rolling 1–3–5–3 broken waves (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9,
        "pianoChordStyle": "rh_broken_wave"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Two-Hand",
        "sectionType": "full",
        "titleSuffix": "Full Song (Two-Hand)",
        "subtitle": "Unite deep Left-Hand bass roots with Right-Hand chord pulses across all 16 bars",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "pianoChordStyle": "two_hand_root_triad"
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 3,
    "order": 4,
    "songId": "canon_in_c",
    "isInstrumental": true,
    "title": "Canon in C",
    "artist": "Johann Pachelbel",
    "composer": "Johann Pachelbel (c. 1680, Public Domain)",
    "language": "Instrumental",
    "languageCode": "INST",
    "lessonType": "combined",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C",
      "G",
      "F",
      "Am",
      "G7",
      "Dm"
    ],
    "spiralSeries": null,
    "chordSummary": "Two-Hand Capstone · 100% White Keys",
    "backingStyle": "classical_strings",
    "xpBase": 110,
    "description": "Your Level 3 Concert Capstone! Pair Pachelbel's immortal descending white-key melody in the Right Hand with the iconic Baroque ground bass in the Left Hand.",
    "skills": [
      "Two-Hand Baroque Independence",
      "Singing Legato Melody + Ground Bass",
      "Flowing 8th-Note Variations"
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
    "melodyEvents": [
      [
        0.0,
        1.6467,
        76,
        "C"
      ],
      [
        1.6667,
        1.6467,
        74,
        "G"
      ],
      [
        3.3333,
        1.6467,
        72,
        "Am"
      ],
      [
        5.0,
        1.6467,
        71,
        "Em"
      ],
      [
        6.6667,
        1.6467,
        69,
        "F"
      ],
      [
        8.3333,
        1.6467,
        67,
        "C"
      ],
      [
        10.0,
        1.6467,
        69,
        "F"
      ],
      [
        11.6667,
        1.6467,
        71,
        "G"
      ],
      [
        13.3333,
        1.6467,
        72,
        "C"
      ],
      [
        15.0,
        1.6467,
        71,
        "G"
      ],
      [
        16.6667,
        1.6467,
        69,
        "Am"
      ],
      [
        18.3333,
        1.6467,
        67,
        "Em"
      ],
      [
        20.0,
        1.6467,
        65,
        "F"
      ],
      [
        21.6667,
        1.6467,
        64,
        "C"
      ],
      [
        23.3333,
        1.6467,
        65,
        "F"
      ],
      [
        25.0,
        1.6467,
        67,
        "G"
      ],
      [
        26.6667,
        0.8133,
        72,
        "C"
      ],
      [
        27.5,
        0.3967,
        76,
        "C"
      ],
      [
        27.9167,
        0.3967,
        74,
        "C"
      ],
      [
        28.3333,
        0.8133,
        71,
        "G"
      ],
      [
        29.1667,
        0.3967,
        74,
        "G"
      ],
      [
        29.5833,
        0.3967,
        72,
        "G"
      ],
      [
        30.0,
        0.8133,
        69,
        "Am"
      ],
      [
        30.8333,
        0.3967,
        72,
        "Am"
      ],
      [
        31.25,
        0.3967,
        71,
        "Am"
      ],
      [
        31.6667,
        0.8133,
        67,
        "Em"
      ],
      [
        32.5,
        0.3967,
        71,
        "Em"
      ],
      [
        32.9167,
        0.3967,
        69,
        "Em"
      ],
      [
        33.3333,
        0.8133,
        65,
        "F"
      ],
      [
        34.1667,
        0.3967,
        69,
        "F"
      ],
      [
        34.5833,
        0.3967,
        67,
        "F"
      ],
      [
        35.0,
        0.8133,
        64,
        "C"
      ],
      [
        35.8333,
        0.3967,
        67,
        "C"
      ],
      [
        36.25,
        0.3967,
        72,
        "C"
      ],
      [
        36.6667,
        0.8133,
        69,
        "F"
      ],
      [
        37.5,
        0.3967,
        72,
        "F"
      ],
      [
        37.9167,
        0.3967,
        69,
        "F"
      ],
      [
        38.3333,
        0.8133,
        71,
        "G"
      ],
      [
        39.1667,
        0.3967,
        74,
        "G"
      ],
      [
        39.5833,
        0.3967,
        71,
        "G"
      ],
      [
        40.0,
        3.3133,
        72,
        "C"
      ]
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
    "lyrics": [],
    "bandStemUrl": "audio_backing/l3_l4/canon_in_c_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Theme A",
        "sectionBadge": "Opening Canon",
        "sectionType": "section_a",
        "titleSuffix": "Opening Theme (Hands Together)",
        "subtitle": "Iconic descending half-note theme over the Baroque bassline (Bars 1–4)",
        "startBar": 1,
        "endBar": 4,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Variations",
        "sectionBadge": "Flowing Motion",
        "sectionType": "section_b",
        "titleSuffix": "Flowing Variations",
        "subtitle": "Quarter and 8th-note melodic embroidery over steady bass roots (Bars 5–13)",
        "startBar": 5,
        "endBar": 13,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Steady",
        "sectionBadge": "Steady",
        "sectionType": "full",
        "titleSuffix": "Full Song (Steady)",
        "subtitle": "Connect all 13 bars hands-together at comfortable 90% tempo",
        "startBar": 1,
        "endBar": 13,
        "tempoMult": 0.9
      },
      {
        "partNumber": 4,
        "shortLabel": "4. Concert",
        "sectionBadge": "Performance",
        "sectionType": "tempo_up",
        "titleSuffix": "Full Song (Performance)",
        "subtitle": "Full-tempo chamber performance of Pachelbel's Canon in C!",
        "startBar": 1,
        "endBar": 13,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 3,
    "order": 1,
    "songId": "la_bamba",
    "isInstrumental": false,
    "title": "La Bamba",
    "artist": "Traditional Son Jarocho",
    "composer": "Traditional Mexican Folk (Public Domain)",
    "language": "Spanish (EN Subtitles)",
    "languageCode": "ES",
    "lessonType": "chords",
    "newChordUnlocked": "G",
    "cumulativeChords": [
      "C",
      "Am",
      "F",
      "G7",
      "G"
    ],
    "spiralSeries": null,
    "chordSummary": "3 Chords: C · F · +G (Island Strum!)",
    "backingStyle": "acoustic_pop",
    "xpBase": 85,
    "description": "Unlock the joyful G Major tripod [0,2,3,2] and graduate into the iconic Island Strum (D – D U – U D U) across this infectious Veracruz fiesta classic!",
    "skills": [
      "G Major Tripod [0,2,3,2]",
      "Folk-Pop & Island Strum",
      "Rapid C → F → G Changes"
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
    "melodyEvents": [],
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
    "lyrics": [
      {
        "time": 12.46,
        "endTime": 16.1,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 17.91,
        "endTime": 21.6,
        "text": "Para bailar la bamba",
        "lang": "es",
        "translation": "To dance La Bamba"
      },
      {
        "time": 22.56,
        "endTime": 26.93,
        "text": "Se necesita una poca de gracia",
        "lang": "es",
        "translation": "You need a little bit of grace"
      },
      {
        "time": 28.96,
        "endTime": 32.17,
        "text": "¡Ay, arriba y arriba!",
        "lang": "es",
        "translation": "Oh, up and up we go!"
      },
      {
        "time": 34.08,
        "endTime": 38.01,
        "text": "¡Bamba, bamba! ¡Bamba, bamba!",
        "lang": "es",
        "translation": "Bamba, bamba! Bamba, bamba!"
      },
      {
        "time": 38.52,
        "endTime": 39.83,
        "text": "¡Arriba, arriba!",
        "lang": "es",
        "translation": "Up and up!"
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/la_bamba_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/la_bamba_vocal.m4a",
    "strumPattern": "island_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "Steady Drive",
        "sectionType": "section_a",
        "titleSuffix": "First Half (Quarter Drive)",
        "subtitle": "Lock in C → F → G transitions with steady D D D D strokes (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "quarter_44"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Folk-Pop",
        "sectionBadge": "Down-Up Groove",
        "sectionType": "section_b",
        "titleSuffix": "Second Half (Folk-Pop)",
        "subtitle": "Add syncopated up-strums with D – D U D – D U (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9,
        "strumPattern": "folk_pop_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Island Full",
        "sectionBadge": "Island Strum",
        "sectionType": "full",
        "titleSuffix": "Full Song (Island Strum)",
        "subtitle": "Groove through all 16 bars with the iconic Island Strum D – D U – U D U!",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "island_44"
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 3,
    "order": 2,
    "songId": "amazing_grace",
    "isInstrumental": false,
    "title": "Amazing Grace",
    "artist": "Traditional Hymn",
    "composer": "Traditional / John Newton (1779, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "D",
    "cumulativeChords": [
      "C",
      "Am",
      "F",
      "G7",
      "G",
      "D"
    ],
    "spiralSeries": {
      "id": "amazing_grace",
      "title": "Amazing Grace",
      "tier": 1,
      "totalTiers": 3,
      "returnsAtLevels": [
        5,
        9
      ]
    },
    "chordSummary": "3 Chords: G · C · +D (3/4 Waltz)",
    "backingStyle": "waltz_chamber",
    "xpBase": 90,
    "description": "Enter the Key of G Major and unlock compact D Major [2,2,2,0] in Tier 1 of your Amazing Grace Spiral Journey, swaying through graceful 3/4 waltz strumming.",
    "skills": [
      "D Major Stack [2,2,2,0]",
      "Key of G (G · C · D)",
      "3/4 Waltz Strumming (D D U)"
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
    "melodyEvents": [],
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
    "lyrics": [
      {
        "time": 1.66,
        "endTime": 5.3,
        "text": "Amazing grace",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 6.7,
        "endTime": 9.98,
        "text": "How sweet the sound",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.02,
        "endTime": 16.54,
        "text": "That saved",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 22.64,
        "endTime": 25.55,
        "text": "I once was lost",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 28.23,
        "endTime": 30.99,
        "text": "But now am found",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.64,
        "endTime": 36.53,
        "text": "Was blind",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 38.17,
        "endTime": 41.93,
        "text": "But now I see",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/amazing_grace_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/amazing_grace_vocal.m4a",
    "strumPattern": "waltz_34",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse 1",
        "sectionBadge": "3/4 Ring",
        "sectionType": "section_a",
        "titleSuffix": "Verse 1 (Beat-1 Ring)",
        "subtitle": "Calm 1-strum-per-bar G, C & D changes to master the fret-2 stack (Bars 1–9)",
        "startBar": 1,
        "endBar": 9,
        "tempoMult": 0.85,
        "strumPattern": "waltz_whole_34"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Verse 2",
        "sectionBadge": "Gentle Sway",
        "sectionType": "section_b",
        "titleSuffix": "Verse 2 (Gentle Waltz)",
        "subtitle": "Lift beat 3 with the serene D – U waltz sway (Bars 10–17)",
        "startBar": 10,
        "endBar": 17,
        "tempoMult": 0.9,
        "strumPattern": "waltz_gentle_34"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Waltz",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song (Waltz 3/4)",
        "subtitle": "Complete 17-bar hymn with graceful D D U waltz strumming!",
        "startBar": 1,
        "endBar": 17,
        "tempoMult": 1.0,
        "strumPattern": "waltz_34"
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 3,
    "order": 3,
    "songId": "frere_jacques",
    "isInstrumental": false,
    "title": "Frère Jacques",
    "artist": "Traditional French Round",
    "composer": "Traditional (18th Century, Public Domain)",
    "language": "French (EN Subtitles)",
    "languageCode": "FR",
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C",
      "Am",
      "F",
      "G7",
      "G",
      "D"
    ],
    "spiralSeries": null,
    "chordSummary": "Melody Only · Straight 8th-Note Picking (Frets 0–3)",
    "backingStyle": "acoustic_pop",
    "xpBase": 95,
    "description": "Level up your single-string agility with crisp straight 8th-note runs on 'Sonnez les matines!' across C, E & A strings (frets 0–3, zero string skips).",
    "skills": [
      "Straight 8th-Note Picking",
      "Zero-Skip E-3 G4 Discipline",
      "Crisp Cross-String Agility"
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
      "G",
      "C",
      "C",
      "C → G",
      "C → G",
      "G → C",
      "G → C",
      "C",
      "C",
      "G → C",
      "G → C",
      "C",
      "C"
    ],
    "melodyEvents": [
      [
        5.7143,
        0.6943,
        60,
        "C"
      ],
      [
        6.4286,
        0.6943,
        62,
        "C"
      ],
      [
        7.1429,
        0.6943,
        64,
        "C"
      ],
      [
        7.8571,
        0.6943,
        60,
        "C"
      ],
      [
        8.5714,
        0.6943,
        60,
        "C"
      ],
      [
        9.2857,
        0.6943,
        62,
        "C"
      ],
      [
        10.0,
        0.6943,
        64,
        "C"
      ],
      [
        10.7143,
        0.6943,
        60,
        "C"
      ],
      [
        11.4286,
        0.6943,
        64,
        "C"
      ],
      [
        12.1429,
        0.6943,
        65,
        "C"
      ],
      [
        12.8571,
        1.4086,
        67,
        "G7"
      ],
      [
        14.2857,
        0.6943,
        64,
        "C"
      ],
      [
        15.0,
        0.6943,
        65,
        "C"
      ],
      [
        15.7143,
        1.4086,
        67,
        "G7"
      ],
      [
        17.1429,
        0.3371,
        67,
        "G7"
      ],
      [
        17.5,
        0.3371,
        69,
        "G7"
      ],
      [
        17.8571,
        0.3371,
        67,
        "G7"
      ],
      [
        18.2143,
        0.3371,
        65,
        "G7"
      ],
      [
        18.5714,
        0.6943,
        64,
        "C"
      ],
      [
        19.2857,
        0.6943,
        60,
        "C"
      ],
      [
        20.0,
        0.3371,
        67,
        "G7"
      ],
      [
        20.3571,
        0.3371,
        69,
        "G7"
      ],
      [
        20.7143,
        0.3371,
        67,
        "G7"
      ],
      [
        21.0714,
        0.3371,
        65,
        "G7"
      ],
      [
        21.4286,
        0.6943,
        64,
        "C"
      ],
      [
        22.1429,
        0.6943,
        60,
        "C"
      ],
      [
        22.8571,
        0.6943,
        60,
        "C"
      ],
      [
        23.5714,
        0.6943,
        67,
        "C"
      ],
      [
        24.2857,
        1.4086,
        60,
        "C"
      ],
      [
        25.7143,
        0.6943,
        60,
        "C"
      ],
      [
        26.4286,
        0.6943,
        67,
        "C"
      ],
      [
        27.1429,
        1.4086,
        60,
        "C"
      ],
      [
        28.5714,
        0.3371,
        67,
        "G7"
      ],
      [
        28.9286,
        0.3371,
        69,
        "G7"
      ],
      [
        29.2857,
        0.3371,
        67,
        "G7"
      ],
      [
        29.6429,
        0.3371,
        65,
        "G7"
      ],
      [
        30.0,
        0.6943,
        64,
        "C"
      ],
      [
        30.7143,
        0.6943,
        60,
        "C"
      ],
      [
        31.4286,
        0.3371,
        67,
        "G7"
      ],
      [
        31.7857,
        0.3371,
        69,
        "G7"
      ],
      [
        32.1429,
        0.3371,
        67,
        "G7"
      ],
      [
        32.5,
        0.3371,
        65,
        "G7"
      ],
      [
        32.8571,
        0.6943,
        64,
        "C"
      ],
      [
        33.5714,
        0.6943,
        60,
        "C"
      ],
      [
        34.2857,
        0.6943,
        60,
        "C"
      ],
      [
        35.0,
        0.6943,
        67,
        "C"
      ],
      [
        35.7143,
        1.4086,
        60,
        "C"
      ],
      [
        37.1429,
        0.6943,
        60,
        "C"
      ],
      [
        37.8571,
        0.6943,
        67,
        "C"
      ],
      [
        38.5714,
        1.4086,
        60,
        "C"
      ]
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
        "G",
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
        "G",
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
        "G",
        6,
        2.0
      ],
      [
        17.1429,
        1.4286,
        2.0,
        "G",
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
        "G",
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
        "G",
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
        "G",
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
    "lyrics": [
      {
        "time": 11.38,
        "endTime": 13.78,
        "text": "Frère Jacques",
        "lang": "fr",
        "translation": "Brother John"
      },
      {
        "time": 14.32,
        "endTime": 16.4,
        "text": "Dormez-vous?",
        "lang": "fr",
        "translation": "Are you sleeping?"
      },
      {
        "time": 16.99,
        "endTime": 18.91,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 19.52,
        "endTime": 21.79,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 22.78,
        "endTime": 25.88,
        "text": "Din, dan, don! Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong! Ding, dang, dong!"
      },
      {
        "time": 28.39,
        "endTime": 30.61,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 30.82,
        "endTime": 33.6,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 33.65,
        "endTime": 35.91,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/frere_jacques_uku_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/frere_jacques_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Opening",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half (Quarter Phrases)",
        "subtitle": "Clean 'Frère Jacques' & 'Dormez-vous?' picking on C & E strings (Bars 1–6)",
        "startBar": 1,
        "endBar": 6,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. 8th-Note Run",
        "sectionBadge": "8th Notes",
        "sectionType": "section_b",
        "titleSuffix": "Second Half (8th-Note Bells)",
        "subtitle": "Crisp 8th-note 'Sonnez les matines!' runs and 'Din, dan, don!' finale (Bars 7–14)",
        "startBar": 7,
        "endBar": 14,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Round",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song (Concert Tempo)",
        "subtitle": "Play the entire 14-bar French folk round smoothly at 84 BPM!",
        "startBar": 1,
        "endBar": 14,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 3,
    "order": 4,
    "songId": "sloop_john_b",
    "isInstrumental": false,
    "title": "Sloop John B",
    "artist": "Traditional Bahamian Folk",
    "composer": "Traditional Bahamian (1916 / 1927, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "combined",
    "newChordUnlocked": "Em",
    "cumulativeChords": [
      "C",
      "Am",
      "F",
      "G7",
      "G",
      "D",
      "Em"
    ],
    "spiralSeries": null,
    "chordSummary": "Combined Capstone · G · +Em · C · D + Fret-5 Hook",
    "backingStyle": "acoustic_pop",
    "xpBase": 110,
    "description": "Your Level 3 Island Capstone! Unlock the diagonal E Minor staircase [0,4,3,2], drive the verses with Island Strumming, and soar up to fret 5 (D5) on the chorus melody hook.",
    "skills": [
      "E Minor Staircase [0,4,3,2]",
      "Island Strum + Melody Switch",
      "Fret-5 High-D5 Extension"
    ],
    "bpm": 92.0,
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
      "Em",
      "D",
      "G",
      "C",
      "D",
      "G",
      "G",
      "Em",
      "C",
      "D",
      "G",
      "Em",
      "C → D",
      "G"
    ],
    "melodyEvents": [
      [
        0.0,
        0.3011,
        62,
        "G"
      ],
      [
        0.3261,
        0.3011,
        67,
        "G"
      ],
      [
        0.6522,
        0.6272,
        67,
        "G"
      ],
      [
        1.3043,
        0.6272,
        71,
        "G"
      ],
      [
        1.9565,
        0.6272,
        74,
        "G"
      ],
      [
        2.6087,
        0.6272,
        74,
        "G"
      ],
      [
        3.2609,
        0.6272,
        71,
        "G"
      ],
      [
        3.913,
        1.2793,
        67,
        "G"
      ],
      [
        5.2174,
        0.3011,
        64,
        "Em"
      ],
      [
        5.5435,
        0.3011,
        67,
        "Em"
      ],
      [
        5.8696,
        0.6272,
        71,
        "Em"
      ],
      [
        6.5217,
        0.6272,
        71,
        "Em"
      ],
      [
        7.1739,
        0.6272,
        67,
        "Em"
      ],
      [
        7.8261,
        0.9533,
        69,
        "D"
      ],
      [
        8.8043,
        0.3011,
        66,
        "D"
      ],
      [
        9.1304,
        1.2793,
        69,
        "D"
      ],
      [
        10.4348,
        0.6272,
        67,
        "G"
      ],
      [
        11.087,
        0.6272,
        71,
        "G"
      ],
      [
        11.7391,
        0.6272,
        74,
        "G"
      ],
      [
        12.3913,
        0.6272,
        71,
        "G"
      ],
      [
        13.0435,
        0.6272,
        72,
        "C"
      ],
      [
        13.6957,
        0.6272,
        72,
        "C"
      ],
      [
        14.3478,
        0.6272,
        69,
        "C"
      ],
      [
        15.0,
        0.6272,
        67,
        "C"
      ],
      [
        15.6522,
        0.6272,
        69,
        "D"
      ],
      [
        16.3043,
        0.6272,
        69,
        "D"
      ],
      [
        16.9565,
        0.6272,
        66,
        "D"
      ],
      [
        17.6087,
        0.6272,
        62,
        "D"
      ],
      [
        18.2609,
        2.2576,
        67,
        "G"
      ],
      [
        20.8696,
        0.3011,
        67,
        "G"
      ],
      [
        21.1957,
        0.3011,
        71,
        "G"
      ],
      [
        21.5217,
        0.6272,
        74,
        "G"
      ],
      [
        22.1739,
        0.6272,
        74,
        "G"
      ],
      [
        22.8261,
        0.6272,
        71,
        "G"
      ],
      [
        23.4783,
        0.6272,
        71,
        "Em"
      ],
      [
        24.1304,
        0.3011,
        69,
        "Em"
      ],
      [
        24.4565,
        0.3011,
        67,
        "Em"
      ],
      [
        24.7826,
        0.6272,
        64,
        "Em"
      ],
      [
        25.4348,
        0.6272,
        67,
        "Em"
      ],
      [
        26.087,
        0.6272,
        69,
        "C"
      ],
      [
        26.7391,
        0.6272,
        67,
        "C"
      ],
      [
        27.3913,
        0.6272,
        64,
        "C"
      ],
      [
        28.0435,
        0.6272,
        67,
        "C"
      ],
      [
        28.6957,
        0.6272,
        69,
        "D"
      ],
      [
        29.3478,
        0.6272,
        69,
        "D"
      ],
      [
        30.0,
        0.7902,
        66,
        "D"
      ],
      [
        31.3043,
        0.6272,
        67,
        "G"
      ],
      [
        31.9565,
        0.6272,
        71,
        "G"
      ],
      [
        32.6087,
        0.6272,
        74,
        "G"
      ],
      [
        33.2609,
        0.6272,
        71,
        "G"
      ],
      [
        33.913,
        0.6272,
        71,
        "Em"
      ],
      [
        34.5652,
        0.6272,
        67,
        "Em"
      ],
      [
        35.2174,
        0.6272,
        64,
        "Em"
      ],
      [
        35.8696,
        0.6272,
        67,
        "Em"
      ],
      [
        36.5217,
        0.6272,
        72,
        "C"
      ],
      [
        37.1739,
        0.6272,
        69,
        "C"
      ],
      [
        37.8261,
        0.6272,
        69,
        "D"
      ],
      [
        38.4783,
        0.6272,
        66,
        "D"
      ],
      [
        39.1304,
        2.5837,
        67,
        "G"
      ]
    ],
    "chordEvents": [
      [
        0.0,
        2.6087,
        4.0,
        "G",
        1,
        0.0
      ],
      [
        2.6087,
        2.6087,
        4.0,
        "G",
        2,
        0.0
      ],
      [
        5.2174,
        2.6087,
        4.0,
        "Em",
        3,
        0.0
      ],
      [
        7.8261,
        2.6087,
        4.0,
        "D",
        4,
        0.0
      ],
      [
        10.4348,
        2.6087,
        4.0,
        "G",
        5,
        0.0
      ],
      [
        13.0435,
        2.6087,
        4.0,
        "C",
        6,
        0.0
      ],
      [
        15.6522,
        2.6087,
        4.0,
        "D",
        7,
        0.0
      ],
      [
        18.2609,
        2.6087,
        4.0,
        "G",
        8,
        0.0
      ],
      [
        20.8696,
        2.6087,
        4.0,
        "G",
        9,
        0.0
      ],
      [
        23.4783,
        2.6087,
        4.0,
        "Em",
        10,
        0.0
      ],
      [
        26.087,
        2.6087,
        4.0,
        "C",
        11,
        0.0
      ],
      [
        28.6957,
        2.6087,
        4.0,
        "D",
        12,
        0.0
      ],
      [
        31.3043,
        2.6087,
        4.0,
        "G",
        13,
        0.0
      ],
      [
        33.913,
        2.6087,
        4.0,
        "Em",
        14,
        0.0
      ],
      [
        36.5217,
        1.3043,
        2.0,
        "C",
        15,
        0.0
      ],
      [
        37.8261,
        1.3043,
        2.0,
        "D",
        15,
        2.0
      ],
      [
        39.1304,
        2.6087,
        4.0,
        "G",
        16,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 0.0,
        "endTime": 4.8,
        "text": "We come on the sloop John B, my grandfather and me",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 5.22,
        "endTime": 7.9,
        "text": "Around Nassau town we did roam",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 7.92,
        "endTime": 12.64,
        "text": "We had a lively time, right by the harbor line",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 12.85,
        "endTime": 16.93,
        "text": "I feel so broke up, I wanna go home",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 17.46,
        "endTime": 19.94,
        "text": "So hoist up the John B's sail",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 20.88,
        "endTime": 22.54,
        "text": "See how the mainsail sets",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 26.08,
        "endTime": 30.5,
        "text": "Let me go home, let me go home",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 31.32,
        "endTime": 33.2,
        "text": "Let me go home",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 36.18,
        "endTime": 39.64,
        "text": "I feel so broke up, I wanna go home",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/sloop_john_b_uku_band.m4a",
    "vocalStemUrl": "audio_backing/l3_l4/sloop_john_b_vocal.m4a",
    "strumPattern": "island_44",
    "combinedMode": "uku_sloop_john_b_verse_chorus",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse Strums",
        "sectionBadge": "Verse Chords",
        "sectionType": "section_a",
        "titleSuffix": "Verse Island Strums",
        "subtitle": "Groove through G, Em, C & D across the opening verse (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "folk_pop_44"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Chorus Hook",
        "sectionBadge": "Frets 0–5 Solo",
        "sectionType": "section_b",
        "titleSuffix": "Chorus Melody Hook",
        "subtitle": "Clean single-note chorus hook reaching A-string fret 5 (Bars 9–12)",
        "startBar": 9,
        "endBar": 12,
        "tempoMult": 0.85
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Steady",
        "sectionBadge": "Steady",
        "sectionType": "full",
        "titleSuffix": "Full Song (Steady)",
        "subtitle": "Connect Verse Strums + Chorus Melody Hook + Finale at 90% speed",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 0.9,
        "strumPattern": "island_44"
      },
      {
        "partNumber": 4,
        "shortLabel": "4. Concert",
        "sectionBadge": "Performance",
        "sectionType": "tempo_up",
        "titleSuffix": "Full Song (Performance)",
        "subtitle": "Full-tempo 92 BPM island stage performance with G–Em–C–D!",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "island_44"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 3,
    "order": 1,
    "songId": "tom_dooley",
    "isInstrumental": false,
    "title": "Tom Dooley",
    "artist": "Traditional Appalachian Folk",
    "composer": "Traditional American (1868, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "A",
    "cumulativeChords": [
      "Em",
      "D",
      "G",
      "C",
      "A"
    ],
    "spiralSeries": null,
    "chordSummary": "2 Chords: D · +A (Campfire Strum!)",
    "backingStyle": "acoustic_pop",
    "xpBase": 85,
    "description": "Unlock 5-string A Major [×,0,2,2,2,0] with the classic A ↔ D index anchor rail and lock in the iconic syncopated Campfire Strum (D – D U – U D U)!",
    "skills": [
      "A Major 5-String Stack",
      "A ↔ D Index Anchor Rail",
      "Campfire Strum (D – D U – U D U)"
    ],
    "bpm": 88.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "D",
    "barChords": [
      "D",
      "D",
      "D",
      "A",
      "A",
      "A",
      "A",
      "D",
      "D",
      "D",
      "D",
      "A",
      "A",
      "A",
      "A",
      "D"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        2.7273,
        4.0,
        "D",
        1,
        0.0
      ],
      [
        2.7273,
        2.7273,
        4.0,
        "D",
        2,
        0.0
      ],
      [
        5.4545,
        2.7273,
        4.0,
        "D",
        3,
        0.0
      ],
      [
        8.1818,
        2.7273,
        4.0,
        "A",
        4,
        0.0
      ],
      [
        10.9091,
        2.7273,
        4.0,
        "A",
        5,
        0.0
      ],
      [
        13.6364,
        2.7273,
        4.0,
        "A",
        6,
        0.0
      ],
      [
        16.3636,
        2.7273,
        4.0,
        "A",
        7,
        0.0
      ],
      [
        19.0909,
        2.7273,
        4.0,
        "D",
        8,
        0.0
      ],
      [
        21.8182,
        2.7273,
        4.0,
        "D",
        9,
        0.0
      ],
      [
        24.5455,
        2.7273,
        4.0,
        "D",
        10,
        0.0
      ],
      [
        27.2727,
        2.7273,
        4.0,
        "D",
        11,
        0.0
      ],
      [
        30.0,
        2.7273,
        4.0,
        "A",
        12,
        0.0
      ],
      [
        32.7273,
        2.7273,
        4.0,
        "A",
        13,
        0.0
      ],
      [
        35.4545,
        2.7273,
        4.0,
        "A",
        14,
        0.0
      ],
      [
        38.1818,
        2.7273,
        4.0,
        "A",
        15,
        0.0
      ],
      [
        40.9091,
        2.7273,
        4.0,
        "D",
        16,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 0.0,
        "endTime": 2.02,
        "text": "Hang down your head, Tom Dooley",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 5.41,
        "endTime": 7.59,
        "text": "Hang down your head and cry",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 16.7,
        "endTime": 20.82,
        "text": "This time tomorrow, reckon where I'll be",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 21.84,
        "endTime": 23.88,
        "text": "Down in some lonesome valley",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 38.54,
        "endTime": 40.34,
        "text": "Poor boy, you're bound to die",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/tom_dooley_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l3_l4/tom_dooley_vocal.m4a",
    "strumPattern": "campfire_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Chorus Drive",
        "sectionBadge": "Steady D ↔ A",
        "sectionType": "section_a",
        "titleSuffix": "Chorus (Quarter Drive)",
        "subtitle": "Master 4-string D ↔ 5-string A switching with steady D D D D strokes (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "quarter_44"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Folk-Pop",
        "sectionBadge": "Down-Up Groove",
        "sectionType": "section_b",
        "titleSuffix": "Verse (Folk-Pop Groove)",
        "subtitle": "Add crisp pendulum up-strums with D – D U D – D U (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9,
        "strumPattern": "folk_pop_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Campfire Full",
        "sectionBadge": "Campfire Strum",
        "sectionType": "full",
        "titleSuffix": "Full Song (Campfire Strum)",
        "subtitle": "Drive all 16 bars with the quintessential acoustic Campfire Strum!",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "campfire_44"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 3,
    "order": 2,
    "songId": "scarborough_fair_em",
    "isInstrumental": true,
    "title": "Scarborough Fair",
    "artist": "Traditional English Ballad",
    "composer": "Traditional (17th Century, Public Domain)",
    "language": "Instrumental",
    "languageCode": "INST",
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "Em",
      "D",
      "G",
      "C",
      "A"
    ],
    "spiralSeries": null,
    "chordSummary": "Melody Only · E Minor (Frets 0–4, D/G/B/e)",
    "backingStyle": "waltz_chamber",
    "xpBase": 90,
    "description": "Develop expressive alternate picking (↓ ↑) across strings D, G, B & High e (strictly frets 0–4, zero skips) on this haunting 3/4 E-Minor folk melody.",
    "skills": [
      "Alternate Picking (↓ ↑)",
      "Frets 0–4 (4th Finger on D-4)",
      "4-String Treble Navigation"
    ],
    "bpm": 80.0,
    "timeSignature": [
      3,
      4
    ],
    "beatsPerMeasure": 3,
    "totalBars": 16,
    "keySignature": "Em",
    "barChords": [
      "Em",
      "Em",
      "D",
      "Em",
      "G",
      "D",
      "Em",
      "D",
      "Em",
      "G",
      "C",
      "D",
      "Em",
      "C",
      "D",
      "Em"
    ],
    "melodyEvents": [
      [
        0.0,
        1.475,
        52,
        "Em"
      ],
      [
        1.5,
        0.725,
        52,
        "Em"
      ],
      [
        2.25,
        1.475,
        59,
        "Em"
      ],
      [
        3.75,
        0.725,
        59,
        "Em"
      ],
      [
        4.5,
        1.1,
        54,
        "D"
      ],
      [
        5.625,
        0.35,
        55,
        "D"
      ],
      [
        6.0,
        0.725,
        54,
        "D"
      ],
      [
        6.75,
        2.225,
        52,
        "Em"
      ],
      [
        9.0,
        0.725,
        59,
        "G"
      ],
      [
        9.75,
        0.725,
        62,
        "G"
      ],
      [
        10.5,
        0.725,
        64,
        "G"
      ],
      [
        11.25,
        1.1,
        62,
        "D"
      ],
      [
        12.375,
        0.35,
        59,
        "D"
      ],
      [
        12.75,
        0.35,
        60,
        "D"
      ],
      [
        13.125,
        0.35,
        57,
        "D"
      ],
      [
        13.5,
        1.475,
        59,
        "Em"
      ],
      [
        15.0,
        0.725,
        59,
        "Em"
      ],
      [
        15.75,
        2.225,
        57,
        "D"
      ],
      [
        18.0,
        1.475,
        64,
        "Em"
      ],
      [
        19.5,
        0.725,
        64,
        "Em"
      ],
      [
        20.25,
        0.725,
        64,
        "G"
      ],
      [
        21.0,
        0.725,
        62,
        "G"
      ],
      [
        21.75,
        0.725,
        59,
        "G"
      ],
      [
        22.5,
        0.725,
        60,
        "C"
      ],
      [
        23.25,
        0.725,
        59,
        "C"
      ],
      [
        24.0,
        0.725,
        57,
        "C"
      ],
      [
        24.75,
        1.475,
        55,
        "D"
      ],
      [
        26.25,
        0.725,
        50,
        "D"
      ],
      [
        27.0,
        0.725,
        52,
        "Em"
      ],
      [
        27.75,
        0.725,
        59,
        "Em"
      ],
      [
        28.5,
        0.725,
        57,
        "Em"
      ],
      [
        29.25,
        1.1,
        55,
        "C"
      ],
      [
        30.375,
        0.35,
        54,
        "C"
      ],
      [
        30.75,
        0.725,
        52,
        "C"
      ],
      [
        31.5,
        1.475,
        50,
        "D"
      ],
      [
        33.0,
        0.725,
        54,
        "D"
      ],
      [
        33.75,
        2.225,
        52,
        "Em"
      ]
    ],
    "chordEvents": [
      [
        0.0,
        2.25,
        3.0,
        "Em",
        1,
        0.0
      ],
      [
        2.25,
        2.25,
        3.0,
        "Em",
        2,
        0.0
      ],
      [
        4.5,
        2.25,
        3.0,
        "D",
        3,
        0.0
      ],
      [
        6.75,
        2.25,
        3.0,
        "Em",
        4,
        0.0
      ],
      [
        9.0,
        2.25,
        3.0,
        "G",
        5,
        0.0
      ],
      [
        11.25,
        2.25,
        3.0,
        "D",
        6,
        0.0
      ],
      [
        13.5,
        2.25,
        3.0,
        "Em",
        7,
        0.0
      ],
      [
        15.75,
        2.25,
        3.0,
        "D",
        8,
        0.0
      ],
      [
        18.0,
        2.25,
        3.0,
        "Em",
        9,
        0.0
      ],
      [
        20.25,
        2.25,
        3.0,
        "G",
        10,
        0.0
      ],
      [
        22.5,
        2.25,
        3.0,
        "C",
        11,
        0.0
      ],
      [
        24.75,
        2.25,
        3.0,
        "D",
        12,
        0.0
      ],
      [
        27.0,
        2.25,
        3.0,
        "Em",
        13,
        0.0
      ],
      [
        29.25,
        2.25,
        3.0,
        "C",
        14,
        0.0
      ],
      [
        31.5,
        2.25,
        3.0,
        "D",
        15,
        0.0
      ],
      [
        33.75,
        2.25,
        3.0,
        "Em",
        16,
        0.0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l3_l4/scarborough_fair_em_gtr_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "Phrases 1–2",
        "sectionType": "section_a",
        "titleSuffix": "First Half (Opening Phrases)",
        "subtitle": "Expressive E-Minor melody introducing F#3 on D-string fret 4 (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Phrases 3–4",
        "sectionType": "section_b",
        "titleSuffix": "Second Half (High E Arch)",
        "subtitle": "Soar to open High E4 and descend smoothly back to E3 (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Ballad",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song (Chamber Solo)",
        "subtitle": "Complete 16-bar acoustic ballad with cello, harp & strings",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 3,
    "order": 3,
    "songId": "red_river_valley",
    "isInstrumental": false,
    "title": "Red River Valley",
    "artist": "Traditional Cowboy Ballad",
    "composer": "Traditional North American (1879, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "E",
    "cumulativeChords": [
      "Em",
      "D",
      "G",
      "C",
      "A",
      "E"
    ],
    "spiralSeries": null,
    "chordSummary": "3 Chords: A · D · +E (4/5/6-Str Aim)",
    "backingStyle": "acoustic_pop",
    "xpBase": 95,
    "description": "Unlock triumphant 6-string E Major [0,2,2,1,0,0] and command seamless 4-string (D), 5-string (A) & 6-string (E) strumming discipline across this Western classic!",
    "skills": [
      "E Major 6-String Chord",
      "4 / 5 / 6-String Strum Aim",
      "Key of A Campfire Groove"
    ],
    "bpm": 84.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "A",
    "barChords": [
      "A",
      "A",
      "A",
      "E",
      "A",
      "D",
      "E",
      "A",
      "A",
      "A",
      "A",
      "E",
      "A",
      "D",
      "E",
      "A"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        2.8571,
        4.0,
        "A",
        1,
        0.0
      ],
      [
        2.8571,
        2.8571,
        4.0,
        "A",
        2,
        0.0
      ],
      [
        5.7143,
        2.8571,
        4.0,
        "A",
        3,
        0.0
      ],
      [
        8.5714,
        2.8571,
        4.0,
        "E",
        4,
        0.0
      ],
      [
        11.4286,
        2.8571,
        4.0,
        "A",
        5,
        0.0
      ],
      [
        14.2857,
        2.8571,
        4.0,
        "D",
        6,
        0.0
      ],
      [
        17.1429,
        2.8571,
        4.0,
        "E",
        7,
        0.0
      ],
      [
        20.0,
        2.8571,
        4.0,
        "A",
        8,
        0.0
      ],
      [
        22.8571,
        2.8571,
        4.0,
        "A",
        9,
        0.0
      ],
      [
        25.7143,
        2.8571,
        4.0,
        "A",
        10,
        0.0
      ],
      [
        28.5714,
        2.8571,
        4.0,
        "A",
        11,
        0.0
      ],
      [
        31.4286,
        2.8571,
        4.0,
        "E",
        12,
        0.0
      ],
      [
        34.2857,
        2.8571,
        4.0,
        "A",
        13,
        0.0
      ],
      [
        37.1429,
        2.8571,
        4.0,
        "D",
        14,
        0.0
      ],
      [
        40.0,
        2.8571,
        4.0,
        "E",
        15,
        0.0
      ],
      [
        42.8571,
        2.8571,
        4.0,
        "A",
        16,
        0.0
      ]
    ],
    "lyrics": [
      {
        "time": 0.0,
        "endTime": 5.84,
        "text": "From this valley they say you are going",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 16.75,
        "endTime": 21.01,
        "text": "That has brightened our pathway a while",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 22.88,
        "endTime": 28.6,
        "text": "Come and sit by my side if you love me",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 39.62,
        "endTime": 43.06,
        "text": "And the cowboy who loved you so true",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/red_river_valley_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l3_l4/red_river_valley_vocal.m4a",
    "strumPattern": "campfire_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse 1",
        "sectionBadge": "Half-Note Aim",
        "sectionType": "section_a",
        "titleSuffix": "Verse 1 (Half-Note Pulse)",
        "subtitle": "Nail 6-str E, 5-str A & 4-str D muted-bass aim at relaxed speed (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "half_44"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Verse 2",
        "sectionBadge": "Folk-Pop",
        "sectionType": "section_b",
        "titleSuffix": "Verse 2 (Folk-Pop Bounce)",
        "subtitle": "Keep your right hand gliding smoothly with D – D U D – D U (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9,
        "strumPattern": "folk_pop_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Ballad",
        "sectionBadge": "Campfire Strum",
        "sectionType": "full",
        "titleSuffix": "Full Song (Campfire Strum)",
        "subtitle": "Complete 16-bar cowboy classic with the full Campfire Strum!",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "campfire_44"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 3,
    "order": 4,
    "songId": "frere_jacques_gtr_am",
    "isInstrumental": false,
    "title": "Frère Jacques",
    "artist": "Traditional French Round",
    "composer": "Traditional (18th Century, Public Domain)",
    "language": "French (EN Subtitles)",
    "languageCode": "FR",
    "lessonType": "combined",
    "newChordUnlocked": "Am",
    "cumulativeChords": [
      "Em",
      "D",
      "G",
      "C",
      "A",
      "E",
      "Am"
    ],
    "spiralSeries": null,
    "chordSummary": "Combined Capstone · C · +Am · G + Treble Hook",
    "backingStyle": "acoustic_pop",
    "xpBase": 110,
    "description": "Complete your full cowboy chord toolkit! Unlock 5-string A Minor [×,0,2,2,1,0] with the Am ↔ C double-anchor, uniting a clean treble melody hook with warm Chorus strums.",
    "skills": [
      "A Minor [×,0,2,2,1,0]",
      "Am ↔ C Double-Anchor Pivot",
      "Melody Hook → Strum Transition"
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
      "G",
      "C",
      "C",
      "C → G",
      "C → G",
      "Am",
      "G → C",
      "C",
      "Am",
      "Am → G",
      "C → Am",
      "G → C",
      "C"
    ],
    "melodyEvents": [
      [
        5.7143,
        0.6943,
        60,
        "C"
      ],
      [
        6.4286,
        0.6943,
        62,
        "C"
      ],
      [
        7.1429,
        0.6943,
        64,
        "C"
      ],
      [
        7.8571,
        0.6943,
        60,
        "C"
      ],
      [
        8.5714,
        0.6943,
        60,
        "C"
      ],
      [
        9.2857,
        0.6943,
        62,
        "C"
      ],
      [
        10.0,
        0.6943,
        64,
        "C"
      ],
      [
        10.7143,
        0.6943,
        60,
        "C"
      ],
      [
        11.4286,
        0.6943,
        64,
        "C"
      ],
      [
        12.1429,
        0.6943,
        65,
        "C"
      ],
      [
        12.8571,
        1.4086,
        67,
        "G7"
      ],
      [
        14.2857,
        0.6943,
        64,
        "C"
      ],
      [
        15.0,
        0.6943,
        65,
        "C"
      ],
      [
        15.7143,
        1.4086,
        67,
        "G7"
      ],
      [
        17.1429,
        0.3371,
        67,
        "G7"
      ],
      [
        17.5,
        0.3371,
        69,
        "G7"
      ],
      [
        17.8571,
        0.3371,
        67,
        "G7"
      ],
      [
        18.2143,
        0.3371,
        65,
        "G7"
      ],
      [
        18.5714,
        0.6943,
        64,
        "C"
      ],
      [
        19.2857,
        0.6943,
        60,
        "C"
      ],
      [
        20.0,
        0.3371,
        67,
        "G7"
      ],
      [
        20.3571,
        0.3371,
        69,
        "G7"
      ],
      [
        20.7143,
        0.3371,
        67,
        "G7"
      ],
      [
        21.0714,
        0.3371,
        65,
        "G7"
      ],
      [
        21.4286,
        0.6943,
        64,
        "C"
      ],
      [
        22.1429,
        0.6943,
        60,
        "C"
      ],
      [
        22.8571,
        0.6943,
        60,
        "C"
      ],
      [
        23.5714,
        0.6943,
        67,
        "C"
      ],
      [
        24.2857,
        1.4086,
        60,
        "C"
      ],
      [
        25.7143,
        0.6943,
        60,
        "C"
      ],
      [
        26.4286,
        0.6943,
        67,
        "C"
      ],
      [
        27.1429,
        1.4086,
        60,
        "C"
      ],
      [
        28.5714,
        0.3371,
        67,
        "G7"
      ],
      [
        28.9286,
        0.3371,
        69,
        "G7"
      ],
      [
        29.2857,
        0.3371,
        67,
        "G7"
      ],
      [
        29.6429,
        0.3371,
        65,
        "G7"
      ],
      [
        30.0,
        0.6943,
        64,
        "C"
      ],
      [
        30.7143,
        0.6943,
        60,
        "C"
      ],
      [
        31.4286,
        0.3371,
        67,
        "G7"
      ],
      [
        31.7857,
        0.3371,
        69,
        "G7"
      ],
      [
        32.1429,
        0.3371,
        67,
        "G7"
      ],
      [
        32.5,
        0.3371,
        65,
        "G7"
      ],
      [
        32.8571,
        0.6943,
        64,
        "C"
      ],
      [
        33.5714,
        0.6943,
        60,
        "C"
      ],
      [
        34.2857,
        0.6943,
        60,
        "C"
      ],
      [
        35.0,
        0.6943,
        67,
        "C"
      ],
      [
        35.7143,
        1.4086,
        60,
        "C"
      ],
      [
        37.1429,
        0.6943,
        60,
        "C"
      ],
      [
        37.8571,
        0.6943,
        67,
        "C"
      ],
      [
        38.5714,
        1.4086,
        60,
        "C"
      ]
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
        "G",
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
        "G",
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
        "G",
        6,
        2.0
      ],
      [
        17.1429,
        2.8571,
        4.0,
        "Am",
        7,
        0.0
      ],
      [
        20.0,
        1.4286,
        2.0,
        "G",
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
        "Am",
        10,
        0.0
      ],
      [
        28.5714,
        1.4286,
        2.0,
        "Am",
        11,
        0.0
      ],
      [
        30.0,
        1.4286,
        2.0,
        "G",
        11,
        2.0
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
        "Am",
        12,
        2.0
      ],
      [
        34.2857,
        1.4286,
        2.0,
        "G",
        13,
        0.0
      ],
      [
        35.7143,
        1.4286,
        2.0,
        "C",
        13,
        2.0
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
    "lyrics": [
      {
        "time": 11.38,
        "endTime": 13.78,
        "text": "Frère Jacques",
        "lang": "fr",
        "translation": "Brother John"
      },
      {
        "time": 14.32,
        "endTime": 16.4,
        "text": "Dormez-vous?",
        "lang": "fr",
        "translation": "Are you sleeping?"
      },
      {
        "time": 16.99,
        "endTime": 18.91,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 19.52,
        "endTime": 21.79,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 22.78,
        "endTime": 25.88,
        "text": "Din, dan, don! Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong! Ding, dang, dong!"
      },
      {
        "time": 28.39,
        "endTime": 30.61,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 30.82,
        "endTime": 33.6,
        "text": "Sonnez les matines!",
        "lang": "fr",
        "translation": "Ring the morning bells!"
      },
      {
        "time": 33.65,
        "endTime": 35.91,
        "text": "Din, dan, don!",
        "lang": "fr",
        "translation": "Ding, dang, dong!"
      }
    ],
    "bandStemUrl": "audio_backing/l3_l4/frere_jacques_gtr_am_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/frere_jacques_vocal.m4a",
    "strumPattern": "folk_pop_44",
    "combinedMode": "gtr_frere_jacques_hook_chords",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Melody Hook",
        "sectionBadge": "Treble Picking",
        "sectionType": "section_a",
        "titleSuffix": "Opening Melody Hook",
        "subtitle": "Crisp 'Frère Jacques' & 'Dormez-vous?' treble picking on B & e strings (Bars 1–6)",
        "startBar": 1,
        "endBar": 6,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Am ↔ C Strums",
        "sectionBadge": "Chorus Chords",
        "sectionType": "section_b",
        "titleSuffix": "Chorus Strums (C · Am · G)",
        "subtitle": "Anchor fingers 1 & 2 for silky C ↔ Am ↔ G strumming (Bars 7–14)",
        "startBar": 7,
        "endBar": 14,
        "tempoMult": 0.9,
        "strumPattern": "folk_pop_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Steady",
        "sectionBadge": "Steady",
        "sectionType": "full",
        "titleSuffix": "Full Song (Steady)",
        "subtitle": "Connect Melody Hook + C/Am/G Chorus strums smoothly at 90% speed",
        "startBar": 1,
        "endBar": 14,
        "tempoMult": 0.9,
        "strumPattern": "folk_pop_44"
      },
      {
        "partNumber": 4,
        "shortLabel": "4. Concert",
        "sectionBadge": "Performance",
        "sectionType": "tempo_up",
        "titleSuffix": "Full Song (Performance)",
        "subtitle": "Full-tempo 84 BPM stage performance uniting picking & cowboy chords!",
        "startBar": 1,
        "endBar": 14,
        "tempoMult": 1.0,
        "strumPattern": "campfire_44"
      }
    ]
  }
];

function buildInstrumentLevel3(instrument, level3Meta) {
    const l3Lessons = REAL_SONG_L3_SPECS
        .filter((s) => s.instrument === instrument && s.level === 3)
        .sort((a, b) => a.order - b.order)
        .map((s) => (instrument === "piano" ? buildPianoL3Lesson(s) : buildFrettedL3Lesson(s)));
    return [{ ...level3Meta, comingSoon: false, lessons: l3Lessons }];
}

export const PIANO_REAL_SONG_LEVEL_3 = buildInstrumentLevel3("piano", {
    level: 3,
    id: "level_3",
    title: "Primary Chords, Dominant 7th & Broken Waves",
    subtitle: "Master the zero-jump G7 shell & D Minor, sing Brahms' Lullaby across C4–C5, and perform two-hand Canon in C",
    focusTags: ["G7 Close Shell", "D Minor", "Broken Triads", "Canon in C Capstone"]
});

export const UKULELE_REAL_SONG_LEVEL_3 = buildInstrumentLevel3("ukulele", {
    level: 3,
    id: "uku_level_3",
    instrument: "ukulele",
    title: "Key of G Major, Island Strum & Folk Melodies",
    subtitle: "Unlock G, D & Em, master the syncopated Island Strum on La Bamba & Sloop John B, and begin Amazing Grace (Tier 1)",
    focusTags: ["G · D · Em", "Island Strum", "3/4 Waltz Sway", "Amazing Grace · Tier 1"]
});

export const GUITAR_REAL_SONG_LEVEL_3 = buildInstrumentLevel3("guitar", {
    level: 3,
    id: "gtr_level_3",
    instrument: "guitar",
    title: "Full Cowboy Chords (A, E, Am) & Campfire Strumming",
    subtitle: "Complete your open cowboy chords on Tom Dooley & Red River Valley, lock in Campfire Strumming, and pick Scarborough Fair",
    focusTags: ["A · E · Am", "Campfire Strum", "Alternate Picking", "4/5/6-Str Aim"]
});

export function getRealSongLevel3ForInstrument(instrument) {
    if (instrument === "ukulele") return UKULELE_REAL_SONG_LEVEL_3;
    if (instrument === "guitar") return GUITAR_REAL_SONG_LEVEL_3;
    if (instrument === "piano") return PIANO_REAL_SONG_LEVEL_3;
    return [];
}
