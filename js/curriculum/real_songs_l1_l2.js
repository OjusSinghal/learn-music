/**
 * Real-Song Conservatory Curriculum — Levels 1 & 2 (Piano, Ukulele & Acoustic Guitar)
 *
 * 24 Verified Worldwide Public-Domain Beginner Real-Song Lessons · 74 Musical-Form Parts
 *   - Lesson-Type Balance in L1–L2 (per instrument): 3 Solo (37.5%) · 4 Chords (50.0%) · 1 Combined (12.5%)
 *     (0 Combined in Level 1; scales to exact 14 Solo [38.9%] · 15 Chords [41.7%] · 7 Combined [19.4%] across L1–L9!)
 *   - Strict <= 1 New Chord Per Lesson (0 on Solo & L2.4 Combined Capstones):
 *       Ukulele: Open Strings G–C–E–A (L1.1) -> C (L1.2, 2-part) -> Am (L1.4) -> F (L2.1) -> G7 (L2.3)
 *       Guitar:  Em (L1.2) -> D (L1.4) -> G (L2.1) -> C (L2.3)
 *       Piano:   C (L1.2) -> G (L1.4) -> F (L2.1) -> Am (L2.3) [100% white keys across L1–L2!]
 *   - Musical Form Chunking (2–3 non-repetitive parts; 4 parts on L2.4 Capstones)
 *     using zero-bloat StemTrackPlayer `[audioOffsetSec, clipEndSec]` section slicing (`t = 0.000s` re-zeroed).
 *   - Spiral Repertoire Tier 1: Ode to Joy at Level 2 Lesson 2 across all 3 instruments (returns in L5 & L8),
 *     with Ukulele `G4` pinned to E-string fret 3 (0 string skips!).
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
    waltz_whole_34: {
        id: "waltz_whole_34",
        name: "3/4 Beat-1 Ring",
        notation: "D - -",
        description: "One warm beat-1 down-strum per 3/4 measure for effortless beginner chord changes",
        beats: [
            { beat: 0, dur: 3.0, dir: "down" }
        ],
        splitBeats: [
            { beat: 0, dur: 3.0, dir: "down" }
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
    }
};

function clonePatternMeta(key) {
    if (!key) return null;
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
   Ergonomic 61-Key Piano Beginner Voicings (100% White Keys in L1–L2, >= C3 LIL)
   ============================================================================ */

const PIANO_VOICINGS = {
    C:  { root: [48], shell: [60, 67], rh: [60, 64, 67] },
    G:  { root: [43], shell: [55, 62], rh: [55, 59, 62] },
    F:  { root: [41], shell: [53, 60], rh: [53, 57, 60] },
    Am: { root: [45], shell: [57, 64], rh: [57, 60, 64] }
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
        // Skip tiny stray overlap at start of section B when a prior phrase ended slightly past boundary
        if (l.time < startSec - 0.35 && l.endTime - startSec < 1.2) continue;
        // Skip tiny stray trailing pickup at end of a clipped section (e.g. Bar-14 pickup at end of Oh! Susanna Part 2)
        if (endSec - l.time < 0.75 && l.endTime > endSec + 0.5) continue;
        const shiftedStart = r4(Math.max(0, l.time - startSec));
        const shiftedEnd = r4(Math.max(shiftedStart + 0.25, Math.min(endSec, l.endTime) - startSec));
        const sliced = {
            ...l,
            time: shiftedStart,
            endTime: shiftedEnd
        };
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
            if (shiftedWords.length > 0) {
                sliced.words = shiftedWords;
            } else {
                delete sliced.words;
            }
        }
        out.push(sliced);
    }
    return out;
}

/* ============================================================================
   Deterministic Beginner Fretted Tab Mapper (Frets 0..3, Zero String Skips)
   ============================================================================ */

const UKU_OPEN_MIDIS = [69, 64, 60, 67]; // tab string 0=A4, 1=E4, 2=C4, 3=G4
const UKU_STR_NAMES = ["A", "E", "C", "G"];
const UKU_BEGINNER_MAP = {
    60: { string: 2, fret: 0, finger: 0 }, // C4 on C-0
    62: { string: 2, fret: 2, finger: 2 }, // D4 on C-2
    64: { string: 1, fret: 0, finger: 0 }, // E4 on E-0
    65: { string: 1, fret: 1, finger: 1 }, // F4 on E-1
    67: { string: 1, fret: 3, finger: 3 }, // G4 pinned on E-3 (NEVER skips over C to G-0!)
    69: { string: 0, fret: 0, finger: 0 }, // A4 on A-0
    71: { string: 0, fret: 2, finger: 2 }, // B4 on A-2
    72: { string: 0, fret: 3, finger: 3 }  // C5 on A-3
};

const UKU_OPEN_STRING_MAP = {
    60: { string: 2, fret: 0, finger: 0 }, // C4 on open C-0
    64: { string: 1, fret: 0, finger: 0 }, // E4 on open E-0
    67: { string: 3, fret: 0, finger: 0 }, // G4 on open G-0 (Open High-G string for L1.1!)
    69: { string: 0, fret: 0, finger: 0 }  // A4 on open A-0
};

const GTR_OPEN_MIDIS = [64, 59, 55, 50, 45, 40]; // tab string 0=E4 .. 5=E2
const GTR_STR_NAMES = ["E4", "B3", "G3", "D3", "A2", "E2"];
const GTR_BEGINNER_MAP = {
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

function mapBeginnerFrettedMelody(instrument, rawEvents, shiftSec = 0.0, options = null) {
    const table = instrument === "guitar"
        ? GTR_BEGINNER_MAP
        : (options && options.openStringsOnly ? UKU_OPEN_STRING_MAP : UKU_BEGINNER_MAP);
    const openMidis = instrument === "guitar" ? GTR_OPEN_MIDIS : UKU_OPEN_MIDIS;
    const strNames = instrument === "guitar" ? GTR_STR_NAMES : UKU_STR_NAMES;
    const styleFn = instrument === "guitar" ? getGuitarFingerStyle : getUkuleleFingerStyle;

    const notes = [];
    for (let i = 0; i < rawEvents.length; i++) {
        const [rawT, rawDur, midi, sym] = rawEvents[i];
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
            chordSymbol: sym || null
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
    const def = L1_L2_STRUM_PATTERNS[patternKey] || L1_L2_STRUM_PATTERNS.half_44;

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
                    `l12_${instrument}_${spec.songId}_b${barNum}_cad_${sym}`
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
                    `l12_${instrument}_${spec.songId}_b${barNum}_p${p}_${sym}`
                )
            );
        }
    }

    return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
}

function buildPianoChordsForBarRange(spec, startBar, endBar, style, shiftSec) {
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;
    const startSec = (startBar - 1) * measureSec;
    const endSec = endBar * measureSec;

    const events = [];
    for (let i = 0; i < spec.chordEvents.length; i++) {
        const [rawT, cDur, cBeats, sym, barNum] = spec.chordEvents[i];
        if (barNum < startBar || barNum > endBar) continue;
        const t = r4(Math.max(0, rawT - shiftSec));
        const v = getPianoVoicing(sym);
        const isFinal = barNum === endBar && rawT + cDur >= endSec - 0.05;
        const holdDur = r4(Math.max(MIN_DUR, cDur - 0.08));

        if (style === "rh_shell_whole") {
            events.push([t, holdDur, "right", v.shell, sym]);
        } else if (style === "rh_triad_whole") {
            events.push([t, holdDur, "right", v.rh, sym]);
        } else if (style === "rh_triad_half") {
            if (isFinal || cBeats <= 2.1) {
                events.push([t, holdDur, "right", v.rh, sym]);
            } else {
                events.push([t, r4(Math.max(MIN_DUR, 2.0 * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
                events.push([r4(t + 2.0 * beatSec), r4(Math.max(MIN_DUR, (cBeats - 2.0) * beatSec - ARTICULATION_GAP)), "right", v.rh, sym]);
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

function buildPianoLesson(spec) {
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
            notes = buildPianoChordsForBarRange(spec, plan.startBar, plan.endBar, style, startSec);
            targetHands = { left: style === "two_hand_root_triad", right: true };
        } else {
            // Combined: true two-hand piano (RH melody + LH whole-note single bass roots)
            const melEvents = spec.melodyEvents
                .filter((ev) => ev[0] >= startSec - 1e-3 && ev[0] < endSec - 1e-3)
                .map(([t, dur, midi, sym]) => [r4(Math.max(0, t - startSec)), dur, "right", [midi], sym]);
            const lhEvents = spec.chordEvents
                .filter((ev) => ev[4] >= plan.startBar && ev[4] <= plan.endBar)
                .map(([t, cDur, , sym]) => {
                    const v = getPianoVoicing(sym);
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
        openStringsOnly: Boolean(spec.openStringsOnly),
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

function buildCombinedFrettedNotes(inst, spec, plan, startSec, endSec) {
    const beatSec = 60.0 / spec.bpm;
    const measureSec = spec.beatsPerMeasure * beatSec;

    if (spec.combinedMode === "uku_oh_susanna_verse_chorus") {
        // Bars 1..9: Verse strums (C, G7; Bar 9 whole-note C gives 3-beat breathing transition!)
        // Bars 10..13: Chorus single-note melody hook ("Oh! Susanna, oh don't you cry for me", ending cleanly on Bar 13 beat 1-3 D4 leaving beat 4 clear!)
        // Bars 14..17: Finale strums (C, G7, C)
        const notes = [];
        if (plan.startBar <= 9) {
            const vStart = Math.max(plan.startBar, 1);
            const vEnd = Math.min(plan.endBar, 9);
            // Bars 1..8 quarter_44, Bar 9 single ringing whole-note C for clean transition!
            if (vStart <= 8) {
                const sEnd = Math.min(vEnd, 8);
                notes.push(...buildFrettedStrumsForBarRange(inst, spec, vStart, sEnd, plan.strumPattern || "quarter_44", startSec));
            }
            if (vEnd >= 9 && vStart <= 9) {
                const b9Start = 8 * measureSec - startSec;
                notes.push(
                    ...emitSingleFrettedStrum(inst, "C", Math.max(0, b9Start), measureSec * 0.88 - ARTICULATION_GAP, "down", `l12_uku_oh_susanna_b9_ring_C`)
                );
            }
        }
        if (plan.endBar >= 10 && plan.startBar <= 13) {
            const mStartSec = Math.max(startSec, 9 * measureSec);
            // Stop before Bar 13 beat 3 pickup (34.5s) so beat 4 is clean breath into Bar 14 strums!
            const mEndSec = Math.min(endSec, 12 * measureSec + 2.5 * beatSec);
            const chorusMel = spec.melodyEvents.filter((ev) => ev[0] >= mStartSec - 1e-3 && ev[0] < mEndSec - 1e-3);
            notes.push(...mapBeginnerFrettedMelody(inst, chorusMel, startSec));
        }
        if (plan.endBar >= 14) {
            const fStart = Math.max(plan.startBar, 14);
            const fEnd = Math.min(plan.endBar, 17);
            notes.push(...buildFrettedStrumsForBarRange(inst, spec, fStart, fEnd, plan.strumPattern || "quarter_44", startSec));
        }
        return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
    }

    if (spec.combinedMode === "gtr_when_the_saints_call_response") {
        // Bars 1..8: Iconic 4-note melody call on G & B strings (0 skips!), answered by resonant G/D chord strums on beat 3 of Bars 2, 4, and 8!
        // Bars 9..16: Joyous acoustic Chorus strumming (G, C, D)
        const notes = [];
        if (plan.startBar <= 8) {
            const rEndSec = Math.min(endSec, 8 * measureSec);
            const rawCall = spec.melodyEvents.filter((ev) => ev[0] >= startSec - 1e-3 && ev[0] < rEndSec - 1e-3);
            // Trim held whole-notes on Bars 2, 4, 8 to clean half-notes (beats 1-2) so beat-3 answer strum rings with ZERO overlap!
            const trimmedCall = rawCall.map(([t, dur, midi, sym]) => {
                const barNum = Math.floor((t + 1e-4) / measureSec) + 1;
                if (barNum === 2 || barNum === 4 || barNum === 8) {
                    return [t, r4(2.0 * beatSec - ARTICULATION_GAP), midi, sym];
                }
                return [t, dur, midi, sym];
            });
            notes.push(...mapBeginnerFrettedMelody(inst, trimmedCall, startSec));

            // Add clean call-and-response chord strums on Beat 3 of Bars 2 (G), 4 (G), and 8 (D)
            const answers = [
                [2, "G"],
                [4, "G"],
                [8, "D"]
            ];
            for (let a = 0; a < answers.length; a++) {
                const [barNum, sym] = answers[a];
                if (barNum < plan.startBar || barNum > plan.endBar) continue;
                const ansTime = (barNum - 1) * measureSec + 2.0 * beatSec - startSec;
                notes.push(
                    ...emitSingleFrettedStrum(
                        inst,
                        sym,
                        Math.max(0, ansTime),
                        2.0 * beatSec - ARTICULATION_GAP,
                        "down",
                        `l12_gtr_saints_b${barNum}_ans_${sym}`
                    )
                );
            }
        }
        if (plan.endBar >= 9) {
            const cStart = Math.max(plan.startBar, 9);
            const cEnd = Math.min(plan.endBar, 16);
            notes.push(...buildFrettedStrumsForBarRange(inst, spec, cStart, cEnd, plan.strumPattern || "folk_du_44", startSec));
        }
        return notes.sort((a, b) => (a.time - b.time) || (a.string - b.string));
    }

    return [];
}

function buildFrettedLesson(spec) {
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
            notes = mapBeginnerFrettedMelody(inst, sliceMel, startSec, {
                openStringsOnly: Boolean(spec.openStringsOnly)
            });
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
            notes = buildCombinedFrettedNotes(inst, spec, plan, startSec, endSec);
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
        openStringsOnly: Boolean(spec.openStringsOnly),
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

const REAL_SONG_SPECS = [
  {
    "instrument": "piano",
    "level": 1,
    "order": 1,
    "songId": "mary_little_lamb",
    "isInstrumental": false,
    "title": "Mary Had a Little Lamb",
    "artist": "Traditional Folk",
    "composer": "Traditional (1830, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [],
    "spiralSeries": null,
    "chordSummary": "Melody Only · 4 White Keys (C–D–E–G)",
    "backingStyle": "acoustic_pop",
    "xpBase": 50,
    "description": "Your very first piano melody in stationary Middle-C position using just four white keys (C4–D4–E4–G4) and steady quarter and half notes.",
    "skills": [
      "Middle-C 5-Finger Position",
      "4 White Keys (C·D·E·G)",
      "Quarter & Half Notes"
    ],
    "bpm": 70.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "G7",
      "C",
      "C",
      "C",
      "G7",
      "C",
      "C",
      "C",
      "G7",
      "C",
      "C",
      "C",
      "G7",
      "C"
    ],
    "melodyEvents": [
      [
        0.0,
        0.8321,
        64,
        "C"
      ],
      [
        0.8571,
        0.8321,
        62,
        "C"
      ],
      [
        1.7143,
        0.8321,
        60,
        "C"
      ],
      [
        2.5714,
        0.8321,
        62,
        "C"
      ],
      [
        3.4286,
        0.8321,
        64,
        "C"
      ],
      [
        4.2857,
        0.8321,
        64,
        "C"
      ],
      [
        5.1429,
        1.6893,
        64,
        "C"
      ],
      [
        6.8571,
        0.8321,
        62,
        "G7"
      ],
      [
        7.7143,
        0.8321,
        62,
        "G7"
      ],
      [
        8.5714,
        1.6893,
        62,
        "G7"
      ],
      [
        10.2857,
        0.8321,
        64,
        "C"
      ],
      [
        11.1429,
        0.8321,
        67,
        "C"
      ],
      [
        12.0,
        1.6893,
        67,
        "C"
      ],
      [
        13.7143,
        0.8321,
        64,
        "C"
      ],
      [
        14.5714,
        0.8321,
        62,
        "C"
      ],
      [
        15.4286,
        0.8321,
        60,
        "C"
      ],
      [
        16.2857,
        0.8321,
        62,
        "C"
      ],
      [
        17.1429,
        0.8321,
        64,
        "C"
      ],
      [
        18.0,
        0.8321,
        64,
        "C"
      ],
      [
        18.8571,
        0.8321,
        64,
        "C"
      ],
      [
        19.7143,
        0.8321,
        64,
        "C"
      ],
      [
        20.5714,
        0.8321,
        62,
        "G7"
      ],
      [
        21.4286,
        0.8321,
        62,
        "G7"
      ],
      [
        22.2857,
        0.8321,
        64,
        "G7"
      ],
      [
        23.1429,
        0.8321,
        62,
        "G7"
      ],
      [
        24.0,
        3.4036,
        60,
        "C"
      ],
      [
        27.4286,
        0.8321,
        64,
        "C"
      ],
      [
        28.2857,
        0.8321,
        62,
        "C"
      ],
      [
        29.1429,
        0.8321,
        60,
        "C"
      ],
      [
        30.0,
        0.8321,
        62,
        "C"
      ],
      [
        30.8571,
        0.8321,
        64,
        "C"
      ],
      [
        31.7143,
        0.8321,
        64,
        "C"
      ],
      [
        32.5714,
        1.6893,
        64,
        "C"
      ],
      [
        34.2857,
        0.8321,
        62,
        "G7"
      ],
      [
        35.1429,
        0.8321,
        62,
        "G7"
      ],
      [
        36.0,
        1.6893,
        62,
        "G7"
      ],
      [
        37.7143,
        0.8321,
        64,
        "C"
      ],
      [
        38.5714,
        0.8321,
        67,
        "C"
      ],
      [
        39.4286,
        1.6893,
        67,
        "C"
      ],
      [
        41.1429,
        0.8321,
        64,
        "C"
      ],
      [
        42.0,
        0.8321,
        62,
        "C"
      ],
      [
        42.8571,
        0.8321,
        60,
        "C"
      ],
      [
        43.7143,
        0.8321,
        62,
        "C"
      ],
      [
        44.5714,
        0.8321,
        64,
        "C"
      ],
      [
        45.4286,
        0.8321,
        64,
        "C"
      ],
      [
        46.2857,
        0.8321,
        64,
        "C"
      ],
      [
        47.1429,
        0.8321,
        64,
        "C"
      ],
      [
        48.0,
        0.8321,
        62,
        "G7"
      ],
      [
        48.8571,
        0.8321,
        62,
        "G7"
      ],
      [
        49.7143,
        0.8321,
        64,
        "G7"
      ],
      [
        50.5714,
        0.8321,
        62,
        "G7"
      ],
      [
        51.4286,
        3.4036,
        60,
        "C"
      ]
    ],
    "chordEvents": [
      [
        0.0,
        3.4286,
        4,
        "C",
        1,
        0
      ],
      [
        3.4286,
        3.4286,
        4,
        "C",
        2,
        0
      ],
      [
        6.8571,
        3.4286,
        4,
        "G7",
        3,
        0
      ],
      [
        10.2857,
        3.4286,
        4,
        "C",
        4,
        0
      ],
      [
        13.7143,
        3.4286,
        4,
        "C",
        5,
        0
      ],
      [
        17.1429,
        3.4286,
        4,
        "C",
        6,
        0
      ],
      [
        20.5714,
        3.4286,
        4,
        "G7",
        7,
        0
      ],
      [
        24.0,
        3.4286,
        4,
        "C",
        8,
        0
      ],
      [
        27.4286,
        3.4286,
        4,
        "C",
        9,
        0
      ],
      [
        30.8571,
        3.4286,
        4,
        "C",
        10,
        0
      ],
      [
        34.2857,
        3.4286,
        4,
        "G7",
        11,
        0
      ],
      [
        37.7143,
        3.4286,
        4,
        "C",
        12,
        0
      ],
      [
        41.1429,
        3.4286,
        4,
        "C",
        13,
        0
      ],
      [
        44.5714,
        3.4286,
        4,
        "C",
        14,
        0
      ],
      [
        48.0,
        3.4286,
        4,
        "G7",
        15,
        0
      ],
      [
        51.4286,
        3.4286,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 0.02,
        "endTime": 3.35,
        "text": "Mary had a little lamb",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 6.83,
        "endTime": 10.89,
        "text": "Little lamb, little lamb",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.66,
        "endTime": 16.91,
        "text": "Mary had a little lamb",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 20.15,
        "endTime": 23.64,
        "text": "Its fleece was white as snow",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 27.42,
        "endTime": 30.76,
        "text": "Everywhere that Mary went",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 34.24,
        "endTime": 38.36,
        "text": "Mary went, Mary went",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 41.13,
        "endTime": 44.38,
        "text": "Everywhere that Mary went",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 47.58,
        "endTime": 51.99,
        "text": "The lamb was sure to go",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/mary_little_lamb_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/mary_little_lamb_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Verse 1 right-hand melody (Bars 1–8) at a gentle practice tempo",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "clipEndSecOverride": 27.5193
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Verse 2 right-hand melody (Bars 9–16) building steady flow",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar song together with the studio band & vocal",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 1,
    "order": 2,
    "songId": "row_your_boat",
    "isInstrumental": false,
    "title": "Row, Row, Row Your Boat",
    "artist": "Traditional Folk Round",
    "composer": "Traditional (1852, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "C",
    "cumulativeChords": [
      "C"
    ],
    "spiralSeries": null,
    "chordSummary": "1 Chord: C Major",
    "backingStyle": "acoustic_pop",
    "xpBase": 55,
    "description": "Unlock your very first piano chord — C Major (C4–E4–G4) — starting with an easy open-5th shell before blooming into a full 1–3–5 triad with zero chord switching.",
    "skills": [
      "C Major Triad (C–E–G)",
      "1–5 Shell to 1–3–5 Triad",
      "Steady Half-Note Pulse"
    ],
    "bpm": 72.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        3.3333,
        4,
        "C",
        1,
        0
      ],
      [
        3.3333,
        3.3333,
        4,
        "C",
        2,
        0
      ],
      [
        6.6667,
        3.3333,
        4,
        "C",
        3,
        0
      ],
      [
        10.0,
        3.3333,
        4,
        "C",
        4,
        0
      ],
      [
        13.3333,
        3.3333,
        4,
        "C",
        5,
        0
      ],
      [
        16.6667,
        3.3333,
        4,
        "C",
        6,
        0
      ],
      [
        20.0,
        3.3333,
        4,
        "C",
        7,
        0
      ],
      [
        23.3333,
        3.3333,
        4,
        "C",
        8,
        0
      ],
      [
        26.6667,
        3.3333,
        4,
        "C",
        9,
        0
      ],
      [
        30.0,
        3.3333,
        4,
        "C",
        10,
        0
      ],
      [
        33.3333,
        3.3333,
        4,
        "C",
        11,
        0
      ],
      [
        36.6667,
        3.3333,
        4,
        "C",
        12,
        0
      ],
      [
        40.0,
        3.3333,
        4,
        "C",
        13,
        0
      ],
      [
        43.3333,
        3.3333,
        4,
        "C",
        14,
        0
      ],
      [
        46.6667,
        3.3333,
        4,
        "C",
        15,
        0
      ],
      [
        50.0,
        3.3333,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 13.31,
        "endTime": 15.98,
        "text": "Row, row, row your boat",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 16.57,
        "endTime": 18.32,
        "text": "Gently down the stream",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 19.88,
        "endTime": 23.05,
        "text": "Merrily, merrily, merrily, merrily",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 23.08,
        "endTime": 25.19,
        "text": "Life is but a dream",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.24,
        "endTime": 35.62,
        "text": "Gently down the stream",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 39.85,
        "endTime": 43.32,
        "text": "Merrily, merrily, merrily, merrily",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 46.54,
        "endTime": 48.85,
        "text": "Life is but a dream",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/row_your_boat_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/row_your_boat_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Warm 2-note C+G open-5th shells once per bar (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "pianoChordStyle": "rh_shell_whole",
        "clipEndSecOverride": 26.8167
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Full C–E–G right-hand triad on beats 1 & 3 (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.95,
        "pianoChordStyle": "rh_triad_half"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar C Major chord performance at full tempo",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "pianoChordStyle": "rh_triad_half"
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 1,
    "order": 3,
    "songId": "twinkle_star",
    "isInstrumental": false,
    "title": "Twinkle, Twinkle, Little Star",
    "artist": "Traditional / Jane Taylor",
    "composer": "Traditional French (1761) / Jane Taylor (1806, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C"
    ],
    "spiralSeries": null,
    "chordSummary": "Melody Only · White Keys (C4–A4)",
    "backingStyle": "classical_strings",
    "xpBase": 60,
    "description": "Play all five Middle-C fingers plus a gentle pinky reach to A4 using pure quarter and half notes over a lush acoustic studio band.",
    "skills": [
      "Full 5-Finger Span (C4–G4)",
      "Pinky Reach to A4",
      "Smooth Stepwise Descent"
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
    "lyrics": [
      {
        "time": 6.6,
        "endTime": 10.17,
        "text": "Twinkle, twinkle, little star",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 11.78,
        "endTime": 15.64,
        "text": "How I wonder what you are",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 32.2,
        "endTime": 35.56,
        "text": "Twinkle, twinkle, little star",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 36.73,
        "endTime": 40.78,
        "text": "How I wonder what you are",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/twinkle_star_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/twinkle_star_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Section A",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "Section A",
        "subtitle": "Opening theme (Bars 1–6) introducing the C–G leap & A4 peak",
        "startBar": 1,
        "endBar": 6,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Section B",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Section B",
        "subtitle": "Middle phrase & return home (Bars 7–14)",
        "startBar": 7,
        "endBar": 14,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 14-bar melody together at concert tempo",
        "startBar": 1,
        "endBar": 14,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 1,
    "order": 4,
    "songId": "frere_jacques",
    "isInstrumental": false,
    "title": "Frère Jacques",
    "artist": "Traditional French Folk",
    "composer": "Traditional 18th c. French (Public Domain)",
    "language": "French (EN sub)",
    "languageCode": "FR",
    "lessonType": "chords",
    "newChordUnlocked": "G",
    "cumulativeChords": [
      "C",
      "G"
    ],
    "spiralSeries": null,
    "chordSummary": "2 Chords: C · G",
    "backingStyle": "acoustic_pop",
    "xpBase": 65,
    "description": "Unlock G Major (G3–B3–D4) using the exact same frozen 1–3–5 white-key arch as C Major and glide smoothly between your first two piano chords.",
    "skills": [
      "G Major Triad (G–B–D)",
      "Smooth C ↔ G Transitions",
      "Level 1 Chord Mastery"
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
    "melodyEvents": [],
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
    "bandStemUrl": "audio_backing/l1_l2/frere_jacques_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/frere_jacques_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Whole-note C & G chord holds (Bars 1–8, clean phrase split)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.8,
        "pianoChordStyle": "rh_triad_whole"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Steady C & G chord pulse through the bells chorus (Bars 9–14)",
        "startBar": 9,
        "endBar": 14,
        "tempoMult": 0.85,
        "pianoChordStyle": "rh_triad_half"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 14-bar French round with C & G harmony",
        "startBar": 1,
        "endBar": 14,
        "tempoMult": 0.95,
        "pianoChordStyle": "rh_triad_half"
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 1,
    "songId": "la_bamba",
    "isInstrumental": false,
    "title": "La Bamba",
    "artist": "Traditional Veracruz Folk",
    "composer": "Traditional Mexican Folk (Public Domain)",
    "language": "Spanish (EN sub)",
    "languageCode": "ES",
    "lessonType": "chords",
    "newChordUnlocked": "F",
    "cumulativeChords": [
      "C",
      "G",
      "F"
    ],
    "spiralSeries": null,
    "chordSummary": "3 Chords: C · F · G",
    "backingStyle": "acoustic_pop",
    "xpBase": 70,
    "description": "Unlock F Major (F3–A3–C4) to complete the three primary white-key chords (C–F–G) in an irresistible two-bar Latin-folk groove.",
    "skills": [
      "F Major Triad (F–A–C)",
      "Primary I–IV–V (C–F–G)",
      "Two-Hand Root + Triad Comp"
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
    "bandStemUrl": "audio_backing/l1_l2/la_bamba_pno_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/la_bamba_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "RH C → F | G chord loop at relaxed speed (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.8,
        "pianoChordStyle": "rh_triad_half"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Add steady LH bass roots beneath C–F–G (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9,
        "pianoChordStyle": "two_hand_root_triad"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Full 16-bar La Bamba chord groove at full tempo",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "pianoChordStyle": "two_hand_root_triad"
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 2,
    "songId": "ode_to_joy",
    "isInstrumental": true,
    "title": "Ode to Joy",
    "artist": "Ludwig van Beethoven",
    "composer": "Ludwig van Beethoven (1824, Public Domain)",
    "language": "Instrumental",
    "languageCode": null,
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C",
      "G",
      "F"
    ],
    "spiralSeries": {
      "id": "ode_to_joy",
      "title": "Ode to Joy",
      "tier": 1,
      "levels": [
        2,
        5,
        8
      ],
      "totalTiers": 3
    },
    "chordSummary": "Melody Only · Spiral Tier 1 (Lv 2 · 5 · 8)",
    "backingStyle": "classical_strings",
    "xpBase": 75,
    "description": "Beethoven's triumphant 5-finger melody in Middle-C position (C4–G4) with your first expressive dotted-quarter & eighth cadences over a lush chamber ensemble. Returns in Levels 5 & 8!",
    "skills": [
      "Expressive 5-Finger Legato",
      "Dotted-Quarter + 8th Cadence",
      "Spiral Milestone (Tier 1)"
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
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/ode_to_joy_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Iconic opening theme (Bars 1–8) at comfortable practice pace",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Bridge variation & grand return (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar Beethoven melody with chamber strings",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 3,
    "songId": "michael_row_boat",
    "isInstrumental": false,
    "title": "Michael, Row the Boat Ashore",
    "artist": "Traditional Spiritual",
    "composer": "Traditional Spiritual (1867, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "Am",
    "cumulativeChords": [
      "C",
      "G",
      "F",
      "Am"
    ],
    "spiralSeries": null,
    "chordSummary": "3 Chords: C · Am · F",
    "backingStyle": "acoustic_pop",
    "xpBase": 80,
    "description": "Unlock your first minor triad — A Minor (A3–C4–E4) — completing the all-white four-chord quartet (C·G·F·Am) in an uplifting gospel-folk spiritual.",
    "skills": [
      "A Minor Triad (A–C–E)",
      "Major vs. Minor Ear Training",
      "Plagal F → C Resolution"
    ],
    "bpm": 76.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "F",
      "C",
      "C",
      "Am",
      "F",
      "C",
      "C",
      "C",
      "F",
      "C",
      "C",
      "Am",
      "F",
      "C"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        3.1579,
        4,
        "C",
        1,
        0
      ],
      [
        3.1579,
        3.1579,
        4,
        "C",
        2,
        0
      ],
      [
        6.3158,
        3.1579,
        4,
        "F",
        3,
        0
      ],
      [
        9.4737,
        3.1579,
        4,
        "C",
        4,
        0
      ],
      [
        12.6316,
        3.1579,
        4,
        "C",
        5,
        0
      ],
      [
        15.7895,
        3.1579,
        4,
        "Am",
        6,
        0
      ],
      [
        18.9474,
        3.1579,
        4,
        "F",
        7,
        0
      ],
      [
        22.1053,
        3.1579,
        4,
        "C",
        8,
        0
      ],
      [
        25.2632,
        3.1579,
        4,
        "C",
        9,
        0
      ],
      [
        28.4211,
        3.1579,
        4,
        "C",
        10,
        0
      ],
      [
        31.5789,
        3.1579,
        4,
        "F",
        11,
        0
      ],
      [
        34.7368,
        3.1579,
        4,
        "C",
        12,
        0
      ],
      [
        37.8947,
        3.1579,
        4,
        "C",
        13,
        0
      ],
      [
        41.0526,
        3.1579,
        4,
        "Am",
        14,
        0
      ],
      [
        44.2105,
        3.1579,
        4,
        "F",
        15,
        0
      ],
      [
        47.3684,
        3.1579,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 6.32,
        "endTime": 8.3,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.6,
        "endTime": 17.14,
        "text": "Michael, row the boat ashore",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 18.18,
        "endTime": 19.85,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 27.82,
        "endTime": 29.51,
        "text": "Sister, help to trim the sail",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 31.47,
        "endTime": 33.46,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 40.16,
        "endTime": 42.47,
        "text": "Sister, help to trim the sail",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 44.1,
        "endTime": 45.42,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/michael_row_boat_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/michael_row_boat_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Warm RH triads introducing Am alongside C & F (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "pianoChordStyle": "rh_triad_half",
        "clipEndSecOverride": 25.3832
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Two-hand ballad comping with LH bass roots (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.95,
        "pianoChordStyle": "two_hand_root_triad"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar two-hand spiritual accompaniment",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "pianoChordStyle": "two_hand_root_triad"
      }
    ]
  },
  {
    "instrument": "piano",
    "level": 2,
    "order": 4,
    "songId": "auld_lang_syne",
    "isInstrumental": true,
    "title": "Auld Lang Syne",
    "artist": "Traditional Scottish / Robert Burns",
    "composer": "Traditional Scottish (1788, Public Domain)",
    "language": "Instrumental",
    "languageCode": null,
    "lessonType": "combined",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C",
      "G",
      "F",
      "Am"
    ],
    "spiralSeries": null,
    "chordSummary": "Two-Hand Combined · C · G · F · Am",
    "backingStyle": "classical_strings",
    "xpBase": 90,
    "description": "Your first true two-hand piano masterpiece: a singing all-white-key right-hand melody anchored by warm whole-note left-hand bass roots across all four chords you unlocked.",
    "skills": [
      "First Two-Hand Independence",
      "RH Melody + LH Whole-Note Bass",
      "Level 2 Capstone"
    ],
    "bpm": 72.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "G",
      "G",
      "Am",
      "F",
      "G",
      "C",
      "C",
      "C",
      "G",
      "G",
      "Am",
      "F",
      "G",
      "C"
    ],
    "melodyEvents": [
      [
        0.0,
        1.225,
        60,
        "C"
      ],
      [
        1.25,
        0.3917,
        60,
        "C"
      ],
      [
        1.6667,
        0.8083,
        60,
        "C"
      ],
      [
        2.5,
        0.8083,
        64,
        "C"
      ],
      [
        3.3333,
        0.8083,
        67,
        "C"
      ],
      [
        4.1667,
        0.8083,
        64,
        "C"
      ],
      [
        5.0,
        0.8083,
        60,
        "C"
      ],
      [
        5.8333,
        0.8083,
        64,
        "C"
      ],
      [
        6.6667,
        1.225,
        62,
        "G"
      ],
      [
        7.9167,
        0.3917,
        60,
        "G"
      ],
      [
        8.3333,
        0.8083,
        62,
        "G"
      ],
      [
        9.1667,
        0.8083,
        64,
        "G"
      ],
      [
        10.0,
        1.6417,
        62,
        "G"
      ],
      [
        11.6667,
        0.8083,
        59,
        "G"
      ],
      [
        12.5,
        0.8083,
        62,
        "G"
      ],
      [
        13.3333,
        1.225,
        60,
        "Am"
      ],
      [
        14.5833,
        0.3917,
        60,
        "Am"
      ],
      [
        15.0,
        0.8083,
        64,
        "Am"
      ],
      [
        15.8333,
        0.8083,
        69,
        "Am"
      ],
      [
        16.6667,
        1.225,
        69,
        "F"
      ],
      [
        17.9167,
        0.3917,
        67,
        "F"
      ],
      [
        18.3333,
        0.8083,
        65,
        "F"
      ],
      [
        19.1667,
        0.8083,
        69,
        "F"
      ],
      [
        20.0,
        1.225,
        67,
        "G"
      ],
      [
        21.25,
        0.3917,
        64,
        "G"
      ],
      [
        21.6667,
        0.8083,
        62,
        "G"
      ],
      [
        22.5,
        0.8083,
        59,
        "G"
      ],
      [
        23.3333,
        3.3083,
        60,
        "C"
      ],
      [
        26.6667,
        1.225,
        67,
        "C"
      ],
      [
        27.9167,
        0.3917,
        64,
        "C"
      ],
      [
        28.3333,
        0.8083,
        64,
        "C"
      ],
      [
        29.1667,
        0.8083,
        60,
        "C"
      ],
      [
        30.0,
        0.8083,
        64,
        "C"
      ],
      [
        30.8333,
        0.8083,
        67,
        "C"
      ],
      [
        31.6667,
        1.6417,
        67,
        "C"
      ],
      [
        33.3333,
        1.225,
        62,
        "G"
      ],
      [
        34.5833,
        0.3917,
        60,
        "G"
      ],
      [
        35.0,
        0.8083,
        62,
        "G"
      ],
      [
        35.8333,
        0.8083,
        67,
        "G"
      ],
      [
        36.6667,
        1.6417,
        67,
        "G"
      ],
      [
        38.3333,
        1.6417,
        62,
        "G"
      ],
      [
        40.0,
        1.225,
        69,
        "Am"
      ],
      [
        41.25,
        0.3917,
        67,
        "Am"
      ],
      [
        41.6667,
        0.8083,
        64,
        "Am"
      ],
      [
        42.5,
        0.8083,
        60,
        "Am"
      ],
      [
        43.3333,
        1.225,
        69,
        "F"
      ],
      [
        44.5833,
        0.3917,
        67,
        "F"
      ],
      [
        45.0,
        0.8083,
        65,
        "F"
      ],
      [
        45.8333,
        0.8083,
        69,
        "F"
      ],
      [
        46.6667,
        1.225,
        67,
        "G"
      ],
      [
        47.9167,
        0.3917,
        64,
        "G"
      ],
      [
        48.3333,
        0.8083,
        62,
        "G"
      ],
      [
        49.1667,
        0.8083,
        62,
        "G"
      ],
      [
        50.0,
        3.3083,
        60,
        "C"
      ]
    ],
    "chordEvents": [
      [
        0.0,
        3.3333,
        4,
        "C",
        1,
        0
      ],
      [
        3.3333,
        3.3333,
        4,
        "C",
        2,
        0
      ],
      [
        6.6667,
        3.3333,
        4,
        "G",
        3,
        0
      ],
      [
        10.0,
        3.3333,
        4,
        "G",
        4,
        0
      ],
      [
        13.3333,
        3.3333,
        4,
        "Am",
        5,
        0
      ],
      [
        16.6667,
        3.3333,
        4,
        "F",
        6,
        0
      ],
      [
        20.0,
        3.3333,
        4,
        "G",
        7,
        0
      ],
      [
        23.3333,
        3.3333,
        4,
        "C",
        8,
        0
      ],
      [
        26.6667,
        3.3333,
        4,
        "C",
        9,
        0
      ],
      [
        30.0,
        3.3333,
        4,
        "C",
        10,
        0
      ],
      [
        33.3333,
        3.3333,
        4,
        "G",
        11,
        0
      ],
      [
        36.6667,
        3.3333,
        4,
        "G",
        12,
        0
      ],
      [
        40.0,
        3.3333,
        4,
        "Am",
        13,
        0
      ],
      [
        43.3333,
        3.3333,
        4,
        "F",
        14,
        0
      ],
      [
        46.6667,
        3.3333,
        4,
        "G",
        15,
        0
      ],
      [
        50.0,
        3.3333,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/auld_lang_syne_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse",
        "sectionBadge": "Verse",
        "sectionType": "section_a",
        "titleSuffix": "Verse (Two-Hand)",
        "subtitle": "First half (Bars 1–8): singing RH melody + whole-note LH roots",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "pianoCombinedLh": "root"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Chorus",
        "sectionBadge": "Chorus",
        "sectionType": "section_b",
        "titleSuffix": "Chorus (Two-Hand)",
        "subtitle": "Second half (Bars 9–16): soaring chorus phrase + LH roots",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.85,
        "pianoCombinedLh": "root"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Steady",
        "sectionBadge": "Steady",
        "sectionType": "full",
        "titleSuffix": "Full Song (Steady)",
        "subtitle": "Complete 16-bar two-hand flow at a relaxed 90% practice tempo",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 0.9,
        "pianoCombinedLh": "root"
      },
      {
        "partNumber": 4,
        "shortLabel": "4. Concert",
        "sectionBadge": "Concert",
        "sectionType": "tempo_up",
        "titleSuffix": "Full Song (Concert)",
        "subtitle": "Full concert-tempo performance uniting both hands smoothly",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "pianoCombinedLh": "root"
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 1,
    "songId": "rain_rain_go_away",
    "openStringsOnly": true,
    "isInstrumental": false,
    "title": "Rain, Rain, Go Away",
    "artist": "Traditional Folk",
    "composer": "Traditional English Folk (17th c., Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [],
    "spiralSeries": null,
    "chordSummary": "Open Strings Only (G · C · E · A) · Fret 0",
    "backingStyle": "acoustic_pop",
    "xpBase": 50,
    "description": "Your very first ukulele song using 100% open strings (G, C, E, A — zero fretting!) so you can relax your left hand and lock into a warm folk groove right from note one.",
    "skills": [
      "100% Open Strings (Fret 0)",
      "Right-Hand Thumb Plucking",
      "Half & Quarter Note Pulse"
    ],
    "bpm": 70.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "Am",
      "F",
      "C",
      "C",
      "C",
      "Am",
      "C",
      "C",
      "Am",
      "F",
      "C",
      "C",
      "C",
      "Am",
      "C"
    ],
    "melodyEvents": [
      [
        0.0,
        1.6893,
        67,
        "C"
      ],
      [
        1.7143,
        1.6893,
        64,
        "C"
      ],
      [
        3.4286,
        1.6893,
        69,
        "Am"
      ],
      [
        5.1429,
        1.6893,
        64,
        "Am"
      ],
      [
        6.8571,
        1.6893,
        69,
        "F"
      ],
      [
        8.5714,
        1.6893,
        64,
        "F"
      ],
      [
        10.2857,
        1.6893,
        67,
        "C"
      ],
      [
        12.0,
        1.6893,
        64,
        "C"
      ],
      [
        13.7143,
        1.6893,
        64,
        "C"
      ],
      [
        15.4286,
        1.6893,
        67,
        "C"
      ],
      [
        17.1429,
        1.6893,
        67,
        "C"
      ],
      [
        18.8571,
        1.6893,
        64,
        "C"
      ],
      [
        20.5714,
        1.6893,
        69,
        "Am"
      ],
      [
        22.2857,
        1.6893,
        64,
        "Am"
      ],
      [
        24.0,
        1.6893,
        67,
        "C"
      ],
      [
        25.7143,
        1.6893,
        64,
        "C"
      ],
      [
        27.4286,
        1.6893,
        60,
        "C"
      ],
      [
        29.1429,
        1.6893,
        64,
        "C"
      ],
      [
        30.8571,
        0.8321,
        67,
        "Am"
      ],
      [
        31.7143,
        0.8321,
        69,
        "Am"
      ],
      [
        32.5714,
        1.6893,
        67,
        "Am"
      ],
      [
        34.2857,
        0.8321,
        69,
        "F"
      ],
      [
        35.1429,
        0.8321,
        67,
        "F"
      ],
      [
        36.0,
        0.8321,
        64,
        "F"
      ],
      [
        36.8571,
        0.8321,
        60,
        "F"
      ],
      [
        37.7143,
        0.8321,
        64,
        "C"
      ],
      [
        38.5714,
        0.8321,
        67,
        "C"
      ],
      [
        39.4286,
        1.6893,
        64,
        "C"
      ],
      [
        41.1429,
        0.8321,
        60,
        "C"
      ],
      [
        42.0,
        0.8321,
        64,
        "C"
      ],
      [
        42.8571,
        0.8321,
        67,
        "C"
      ],
      [
        43.7143,
        0.8321,
        69,
        "C"
      ],
      [
        44.5714,
        0.8321,
        67,
        "C"
      ],
      [
        45.4286,
        0.8321,
        64,
        "C"
      ],
      [
        46.2857,
        1.6893,
        60,
        "C"
      ],
      [
        48.0,
        1.6893,
        67,
        "Am"
      ],
      [
        49.7143,
        1.6893,
        64,
        "Am"
      ],
      [
        51.4286,
        0.8321,
        67,
        "C"
      ],
      [
        52.2857,
        0.8321,
        64,
        "C"
      ],
      [
        53.1429,
        1.6893,
        60,
        "C"
      ]
    ],
    "chordEvents": [
      [
        0.0,
        3.4286,
        4,
        "C",
        1,
        0
      ],
      [
        3.4286,
        3.4286,
        4,
        "Am",
        2,
        0
      ],
      [
        6.8571,
        3.4286,
        4,
        "F",
        3,
        0
      ],
      [
        10.2857,
        3.4286,
        4,
        "C",
        4,
        0
      ],
      [
        13.7143,
        3.4286,
        4,
        "C",
        5,
        0
      ],
      [
        17.1429,
        3.4286,
        4,
        "C",
        6,
        0
      ],
      [
        20.5714,
        3.4286,
        4,
        "Am",
        7,
        0
      ],
      [
        24.0,
        3.4286,
        4,
        "C",
        8,
        0
      ],
      [
        27.4286,
        3.4286,
        4,
        "C",
        9,
        0
      ],
      [
        30.8571,
        3.4286,
        4,
        "Am",
        10,
        0
      ],
      [
        34.2857,
        3.4286,
        4,
        "F",
        11,
        0
      ],
      [
        37.7143,
        3.4286,
        4,
        "C",
        12,
        0
      ],
      [
        41.1429,
        3.4286,
        4,
        "C",
        13,
        0
      ],
      [
        44.5714,
        3.4286,
        4,
        "C",
        14,
        0
      ],
      [
        48.0,
        3.4286,
        4,
        "Am",
        15,
        0
      ],
      [
        51.4286,
        3.4286,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 1.7,
        "endTime": 7.55,
        "text": "Rain, rain, go away",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 7.85,
        "endTime": 13.75,
        "text": "Come again some other day",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 14.48,
        "endTime": 20.3,
        "text": "All our friends would love to play",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 20.4,
        "endTime": 26.35,
        "text": "Rain, rain, go away",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 28.35,
        "endTime": 34.18,
        "text": "Sun, sun, come and stay",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 34.3,
        "endTime": 41.15,
        "text": "Shine upon our song today",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 41.8,
        "endTime": 46.25,
        "text": "Strum and sing the clouds away",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 47.18,
        "endTime": 53.85,
        "text": "Sun, sun, come and stay",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/rain_rain_go_away_uku_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/rain_rain_go_away_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. 3 Open Strings",
        "sectionBadge": "Half Notes",
        "sectionType": "section_a",
        "titleSuffix": "First Half (G · E · A)",
        "subtitle": "Relaxed half notes on open G, E & A strings only (zero fretting!) at 85% speed (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "clipEndSecOverride": 27.58
      },
      {
        "partNumber": 2,
        "shortLabel": "2. All 4 Strings",
        "sectionBadge": "Add Open C",
        "sectionType": "section_b",
        "titleSuffix": "Second Half (All 4 Open Strings)",
        "subtitle": "Unlock the open C string, quarter-note flow & a full C–E–G–A sweep (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar open-string folk song uniting all 4 strings at full tempo",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 2,
    "songId": "row_your_boat",
    "isInstrumental": false,
    "title": "Row, Row, Row Your Boat",
    "artist": "Traditional Folk Round",
    "composer": "Traditional (1852, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "C",
    "cumulativeChords": [
      "C"
    ],
    "spiralSeries": null,
    "chordSummary": "1 Chord: C (1 Finger!)",
    "backingStyle": "acoustic_pop",
    "xpBase": 55,
    "description": "Unlock your very first ukulele chord — 1-finger C Major (0003) — and strum a joyous full song from start to finish with zero chord switching!",
    "skills": [
      "1-Finger C Chord (0003)",
      "Relaxed Down-Strum",
      "Steady Pulse"
    ],
    "bpm": 72.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C",
      "C"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        3.3333,
        4,
        "C",
        1,
        0
      ],
      [
        3.3333,
        3.3333,
        4,
        "C",
        2,
        0
      ],
      [
        6.6667,
        3.3333,
        4,
        "C",
        3,
        0
      ],
      [
        10.0,
        3.3333,
        4,
        "C",
        4,
        0
      ],
      [
        13.3333,
        3.3333,
        4,
        "C",
        5,
        0
      ],
      [
        16.6667,
        3.3333,
        4,
        "C",
        6,
        0
      ],
      [
        20.0,
        3.3333,
        4,
        "C",
        7,
        0
      ],
      [
        23.3333,
        3.3333,
        4,
        "C",
        8,
        0
      ],
      [
        26.6667,
        3.3333,
        4,
        "C",
        9,
        0
      ],
      [
        30.0,
        3.3333,
        4,
        "C",
        10,
        0
      ],
      [
        33.3333,
        3.3333,
        4,
        "C",
        11,
        0
      ],
      [
        36.6667,
        3.3333,
        4,
        "C",
        12,
        0
      ],
      [
        40.0,
        3.3333,
        4,
        "C",
        13,
        0
      ],
      [
        43.3333,
        3.3333,
        4,
        "C",
        14,
        0
      ],
      [
        46.6667,
        3.3333,
        4,
        "C",
        15,
        0
      ],
      [
        50.0,
        3.3333,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 13.31,
        "endTime": 15.98,
        "text": "Row, row, row your boat",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 16.57,
        "endTime": 18.32,
        "text": "Gently down the stream",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 19.88,
        "endTime": 23.05,
        "text": "Merrily, merrily, merrily, merrily",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 23.08,
        "endTime": 25.19,
        "text": "Life is but a dream",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.24,
        "endTime": 35.62,
        "text": "Gently down the stream",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 39.85,
        "endTime": 43.32,
        "text": "Merrily, merrily, merrily, merrily",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 46.54,
        "endTime": 48.85,
        "text": "Life is but a dream",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/row_your_boat_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/row_your_boat_vocal.m4a",
    "strumPattern": "half_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Whole-Note",
        "sectionBadge": "Whole-Note",
        "sectionType": "section_a",
        "titleSuffix": "Whole-Note Pulse",
        "subtitle": "One relaxed whole-note C strum per bar (D - - -) at gentle 85% speed (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "whole_44",
        "clipEndSecOverride": 26.8167
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song (Half-Note)",
        "subtitle": "Double the groove to half-note C strums (D - D -) across the complete 16-bar song at full tempo",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "half_44"
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 3,
    "songId": "sakura_sakura",
    "isInstrumental": true,
    "title": "Sakura Sakura",
    "artist": "Traditional Japanese Folk",
    "composer": "Traditional Edo-Period Japan (Public Domain)",
    "language": "Instrumental",
    "languageCode": null,
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C"
    ],
    "spiralSeries": null,
    "chordSummary": "Tab Only · 3 Strings (C–E–A) · Frets 0–3",
    "backingStyle": "classical_strings",
    "xpBase": 60,
    "description": "A serene, meditative Edo-period cherry-blossom melody using just five pentatonic notes across adjacent strings (frets 0–3, zero skips) over delicate chamber strings.",
    "skills": [
      "Adjacent C–E–A Strings",
      "5-Note Pentatonic Ear",
      "Calm Expressive Plucking"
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
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/sakura_sakura_uku_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Opening cherry-blossom phrases (Bars 1–7) at 85% speed",
        "startBar": 1,
        "endBar": 7,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Second half & gentle descent home (Bars 8–14)",
        "startBar": 8,
        "endBar": 14,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 14-bar meditative solo with chamber ensemble",
        "startBar": 1,
        "endBar": 14,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 1,
    "order": 4,
    "songId": "wade_in_the_water_am",
    "isInstrumental": false,
    "title": "Wade in the Water",
    "artist": "Traditional Spiritual",
    "composer": "Traditional African-American Spiritual (Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "Am",
    "cumulativeChords": [
      "C",
      "Am"
    ],
    "spiralSeries": null,
    "chordSummary": "2 Chords: Am · C (Both 1 Finger!)",
    "backingStyle": "acoustic_pop",
    "xpBase": 65,
    "description": "Unlock 1-finger A Minor (2000) and practice your very first chord switch (Am ↔ C) inside a soulful, unhurried gospel spiritual groove.",
    "skills": [
      "1-Finger Am Chord (2000)",
      "First Chord Switch (Am ↔ C)",
      "Major vs. Minor Mood"
    ],
    "bpm": 72.0,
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
      "Am",
      "Am",
      "C",
      "C",
      "Am",
      "Am",
      "Am",
      "Am",
      "Am",
      "Am",
      "C",
      "C",
      "Am",
      "Am"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        3.3333,
        4,
        "Am",
        1,
        0
      ],
      [
        3.3333,
        3.3333,
        4,
        "Am",
        2,
        0
      ],
      [
        6.6667,
        3.3333,
        4,
        "Am",
        3,
        0
      ],
      [
        10.0,
        3.3333,
        4,
        "Am",
        4,
        0
      ],
      [
        13.3333,
        3.3333,
        4,
        "C",
        5,
        0
      ],
      [
        16.6667,
        3.3333,
        4,
        "C",
        6,
        0
      ],
      [
        20.0,
        3.3333,
        4,
        "Am",
        7,
        0
      ],
      [
        23.3333,
        3.3333,
        4,
        "Am",
        8,
        0
      ],
      [
        26.6667,
        3.3333,
        4,
        "Am",
        9,
        0
      ],
      [
        30.0,
        3.3333,
        4,
        "Am",
        10,
        0
      ],
      [
        33.3333,
        3.3333,
        4,
        "Am",
        11,
        0
      ],
      [
        36.6667,
        3.3333,
        4,
        "Am",
        12,
        0
      ],
      [
        40.0,
        3.3333,
        4,
        "C",
        13,
        0
      ],
      [
        43.3333,
        3.3333,
        4,
        "C",
        14,
        0
      ],
      [
        46.6667,
        3.3333,
        4,
        "Am",
        15,
        0
      ],
      [
        50.0,
        3.3333,
        4,
        "Am",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 7.01,
        "endTime": 10.03,
        "text": "Wade in the water, children",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.59,
        "endTime": 15.58,
        "text": "Wade in the water",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 20.34,
        "endTime": 23.34,
        "text": "God's gonna trouble the water",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.63,
        "endTime": 36.66,
        "text": "Wade in the water, children",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 46.62,
        "endTime": 49.98,
        "text": "God's gonna trouble the water",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/wade_in_the_water_am_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/wade_in_the_water_am_vocal.m4a",
    "strumPattern": "half_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Whole-Note",
        "sectionBadge": "Whole-Note",
        "sectionType": "section_a",
        "titleSuffix": "Whole-Note Switches",
        "subtitle": "Unhurried whole-note Am & C switches (D - - -) at 85% speed (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "whole_44",
        "clipEndSecOverride": 26.6684
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Half-Note",
        "sectionBadge": "Half-Note",
        "sectionType": "section_b",
        "titleSuffix": "Half-Note Groove",
        "subtitle": "Soulful half-note Am ↔ C groove (D - D -) stepping up to 95% speed (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.95,
        "strumPattern": "half_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar two-chord spiritual performance",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "half_44"
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 1,
    "songId": "michael_row_boat",
    "isInstrumental": false,
    "title": "Michael, Row the Boat Ashore",
    "artist": "Traditional Spiritual",
    "composer": "Traditional Spiritual (1867, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "F",
    "cumulativeChords": [
      "C",
      "Am",
      "F"
    ],
    "spiralSeries": null,
    "chordSummary": "3 Chords: C · Am · F",
    "backingStyle": "acoustic_pop",
    "xpBase": 70,
    "description": "Unlock 2-finger F Major (2010) by keeping your middle finger anchored from Am and adding just your index finger, driving a joyful quarter-note gospel strum.",
    "skills": [
      "2-Finger F Chord (2010)",
      "Am → F Anchor Finger",
      "Quarter-Note Drive (D D D D)"
    ],
    "bpm": 76.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "F",
      "C",
      "C",
      "Am",
      "F",
      "C",
      "C",
      "C",
      "F",
      "C",
      "C",
      "Am",
      "F",
      "C"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        3.1579,
        4,
        "C",
        1,
        0
      ],
      [
        3.1579,
        3.1579,
        4,
        "C",
        2,
        0
      ],
      [
        6.3158,
        3.1579,
        4,
        "F",
        3,
        0
      ],
      [
        9.4737,
        3.1579,
        4,
        "C",
        4,
        0
      ],
      [
        12.6316,
        3.1579,
        4,
        "C",
        5,
        0
      ],
      [
        15.7895,
        3.1579,
        4,
        "Am",
        6,
        0
      ],
      [
        18.9474,
        3.1579,
        4,
        "F",
        7,
        0
      ],
      [
        22.1053,
        3.1579,
        4,
        "C",
        8,
        0
      ],
      [
        25.2632,
        3.1579,
        4,
        "C",
        9,
        0
      ],
      [
        28.4211,
        3.1579,
        4,
        "C",
        10,
        0
      ],
      [
        31.5789,
        3.1579,
        4,
        "F",
        11,
        0
      ],
      [
        34.7368,
        3.1579,
        4,
        "C",
        12,
        0
      ],
      [
        37.8947,
        3.1579,
        4,
        "C",
        13,
        0
      ],
      [
        41.0526,
        3.1579,
        4,
        "Am",
        14,
        0
      ],
      [
        44.2105,
        3.1579,
        4,
        "F",
        15,
        0
      ],
      [
        47.3684,
        3.1579,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 6.32,
        "endTime": 8.3,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.6,
        "endTime": 17.14,
        "text": "Michael, row the boat ashore",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 18.18,
        "endTime": 19.85,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 27.82,
        "endTime": 29.51,
        "text": "Sister, help to trim the sail",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 31.47,
        "endTime": 33.46,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 40.16,
        "endTime": 42.47,
        "text": "Sister, help to trim the sail",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 44.1,
        "endTime": 45.42,
        "text": "Hallelujah",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/michael_row_boat_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/michael_row_boat_vocal.m4a",
    "strumPattern": "quarter_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Half-note C, F & Am switches anchoring finger 2 (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "half_44",
        "clipEndSecOverride": 25.3832
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Steady quarter-note drive D D D D (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.95,
        "strumPattern": "quarter_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Full 16-bar gospel strum uniting C, Am & F",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "quarter_44"
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 2,
    "songId": "ode_to_joy",
    "isInstrumental": true,
    "title": "Ode to Joy",
    "artist": "Ludwig van Beethoven",
    "composer": "Ludwig van Beethoven (1824, Public Domain)",
    "language": "Instrumental",
    "languageCode": null,
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C",
      "Am",
      "F"
    ],
    "spiralSeries": {
      "id": "ode_to_joy",
      "title": "Ode to Joy",
      "tier": 1,
      "levels": [
        2,
        5,
        8
      ],
      "totalTiers": 3
    },
    "chordSummary": "Tab Only · 2 Strings (C & E) · Spiral Tier 1",
    "backingStyle": "classical_strings",
    "xpBase": 75,
    "description": "Beethoven's beloved masterpiece arranged cleanly on just two adjacent strings (C & E, frets 0–3, zero skips!) and broken into two bite-sized halves. Returns in Levels 5 & 8!",
    "skills": [
      "Zero-Skip 2-String Tab",
      "1-Finger-Per-Fret (0–3)",
      "Spiral Milestone (Tier 1)"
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
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/ode_to_joy_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Main joyful theme (Bars 1–8) on C & E strings at 85% pace",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Bridge phrase & triumphant return (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar Beethoven solo with chamber ensemble",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 3,
    "songId": "aloha_oe",
    "isInstrumental": false,
    "title": "Aloha ʻOe",
    "artist": "Queen Liliʻuokalani",
    "composer": "Queen Liliʻuokalani (1878, Public Domain)",
    "language": "Hawaiian / EN",
    "languageCode": "HAW",
    "lessonType": "chords",
    "newChordUnlocked": "G7",
    "cumulativeChords": [
      "C",
      "Am",
      "F",
      "G7"
    ],
    "spiralSeries": {
      "id": "aloha_oe",
      "title": "Aloha ʻOe",
      "tier": 1,
      "levels": [
        2,
        8
      ],
      "totalTiers": 2
    },
    "chordSummary": "3 Chords: C · F · G7 · Folk Down-Up",
    "backingStyle": "acoustic_pop",
    "xpBase": 80,
    "description": "Unlock your first 3-finger chord — G7 (0212) — by pivoting right on F's index finger, and learn your first lifted Folk Down-Up strum on Hawaii's timeless farewell anthem.",
    "skills": [
      "G7 Pivot from F (0212)",
      "Folk Down-Up (D–D–D–DU)",
      "Spiral Milestone (Tier 1)"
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
    "melodyEvents": [],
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
    "lyrics": [
      {
        "time": 19.07,
        "endTime": 20.4,
        "text": "Aloha ʻoe",
        "lang": "haw",
        "translation": "Farewell to thee"
      },
      {
        "time": 21.1,
        "endTime": 23.55,
        "text": "Aloha ʻoe",
        "lang": "haw",
        "translation": "Farewell to thee"
      },
      {
        "time": 24.74,
        "endTime": 29.3,
        "text": "Until we meet again",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 40.14,
        "endTime": 42.15,
        "text": "We meet again",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/aloha_oe_uku_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/aloha_oe_vocal.m4a",
    "strumPattern": "folk_du_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "Verse",
        "subtitle": "Relaxed half-note C, F & G7 transitions (Bars 1–7)",
        "startBar": 1,
        "endBar": 7,
        "tempoMult": 0.9,
        "strumPattern": "half_44",
        "clipEndSecOverride": 23.6
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Chorus",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Chorus",
        "subtitle": "First Folk Down-Up strum D - D - D - D U (Bars 8–14)",
        "startBar": 8,
        "endBar": 14,
        "tempoMult": 0.95,
        "strumPattern": "folk_du_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 14-bar Hawaiian anthem with Folk Down-Up groove",
        "startBar": 1,
        "endBar": 14,
        "tempoMult": 1.0,
        "strumPattern": "folk_du_44"
      }
    ]
  },
  {
    "instrument": "ukulele",
    "level": 2,
    "order": 4,
    "songId": "oh_susanna",
    "isInstrumental": false,
    "title": "Oh! Susanna",
    "artist": "Stephen Foster",
    "composer": "Stephen Foster (1848, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "combined",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "C",
      "Am",
      "F",
      "G7"
    ],
    "spiralSeries": null,
    "chordSummary": "Combined · Verse Chords + Chorus Melody",
    "backingStyle": "acoustic_pop",
    "xpBase": 90,
    "description": "Your Level 2 Ukulele Capstone: strum upbeat C & G7 verses, switch smoothly into the iconic single-note chorus hook ('Oh! Susanna...'), and finish with celebratory chords!",
    "skills": [
      "Verse Strum ↔ Chorus Hook",
      "Zero-Skip C–E–A Melody",
      "Level 2 Capstone"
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
    "lyrics": [
      {
        "time": 2.35,
        "endTime": 7.31,
        "text": "I come from Alabama with my banjo on my knee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.27,
        "endTime": 18.21,
        "text": "I come from Alabama with my banjo on my knee",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 24.51,
        "endTime": 29.91,
        "text": "Oh! Susanna, oh don't you cry for me",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 35.08,
        "endTime": 40.06,
        "text": "For I come from Alabama with my banjo on my knee",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/oh_susanna_uku_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/oh_susanna_vocal.m4a",
    "strumPattern": "quarter_44",
    "combinedMode": "uku_oh_susanna_verse_chorus",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse",
        "sectionBadge": "Verse",
        "sectionType": "section_a",
        "titleSuffix": "Verse Chords",
        "subtitle": "Upbeat C & G7 verse strumming (Bars 1–9) ending on a ringing C",
        "startBar": 1,
        "endBar": 9,
        "tempoMult": 0.85,
        "strumPattern": "quarter_44"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Chorus Hook",
        "sectionBadge": "Hook",
        "sectionType": "section_b",
        "titleSuffix": "Chorus Melody Hook",
        "subtitle": "Iconic single-note chorus melody on C–E–A strings (Bars 10–13)",
        "startBar": 10,
        "endBar": 13,
        "tempoMult": 0.85,
        "strumPattern": null
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Hook+End",
        "sectionBadge": "Transition",
        "sectionType": "section_c",
        "titleSuffix": "Chorus to Finale",
        "subtitle": "Transition smoothly from Chorus melody back into finale strums (Bars 10–17)",
        "startBar": 10,
        "endBar": 17,
        "tempoMult": 0.9,
        "strumPattern": "quarter_44"
      },
      {
        "partNumber": 4,
        "shortLabel": "4. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 17-bar stage performance uniting chords & melody!",
        "startBar": 1,
        "endBar": 17,
        "tempoMult": 1.0,
        "strumPattern": "quarter_44"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 1,
    "songId": "mary_little_lamb",
    "isInstrumental": false,
    "title": "Mary Had a Little Lamb",
    "artist": "Traditional Folk",
    "composer": "Traditional (1830, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [],
    "spiralSeries": null,
    "chordSummary": "Tab Only · 2 Treble Strings (B & e) · Frets 0–3",
    "backingStyle": "acoustic_pop",
    "xpBase": 50,
    "description": "Your very first acoustic guitar melody on just the two lightest treble strings (B & High e, frets 0–3) with zero string skips and relaxed quarter & half notes.",
    "skills": [
      "Light B & High-e Strings",
      "Frets 0–3 Single Notes",
      "Zero String Skips"
    ],
    "bpm": 70.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "C",
    "barChords": [
      "C",
      "C",
      "G7",
      "C",
      "C",
      "C",
      "G7",
      "C",
      "C",
      "C",
      "G7",
      "C",
      "C",
      "C",
      "G7",
      "C"
    ],
    "melodyEvents": [
      [
        0.0,
        0.8321,
        64,
        "C"
      ],
      [
        0.8571,
        0.8321,
        62,
        "C"
      ],
      [
        1.7143,
        0.8321,
        60,
        "C"
      ],
      [
        2.5714,
        0.8321,
        62,
        "C"
      ],
      [
        3.4286,
        0.8321,
        64,
        "C"
      ],
      [
        4.2857,
        0.8321,
        64,
        "C"
      ],
      [
        5.1429,
        1.6893,
        64,
        "C"
      ],
      [
        6.8571,
        0.8321,
        62,
        "G7"
      ],
      [
        7.7143,
        0.8321,
        62,
        "G7"
      ],
      [
        8.5714,
        1.6893,
        62,
        "G7"
      ],
      [
        10.2857,
        0.8321,
        64,
        "C"
      ],
      [
        11.1429,
        0.8321,
        67,
        "C"
      ],
      [
        12.0,
        1.6893,
        67,
        "C"
      ],
      [
        13.7143,
        0.8321,
        64,
        "C"
      ],
      [
        14.5714,
        0.8321,
        62,
        "C"
      ],
      [
        15.4286,
        0.8321,
        60,
        "C"
      ],
      [
        16.2857,
        0.8321,
        62,
        "C"
      ],
      [
        17.1429,
        0.8321,
        64,
        "C"
      ],
      [
        18.0,
        0.8321,
        64,
        "C"
      ],
      [
        18.8571,
        0.8321,
        64,
        "C"
      ],
      [
        19.7143,
        0.8321,
        64,
        "C"
      ],
      [
        20.5714,
        0.8321,
        62,
        "G7"
      ],
      [
        21.4286,
        0.8321,
        62,
        "G7"
      ],
      [
        22.2857,
        0.8321,
        64,
        "G7"
      ],
      [
        23.1429,
        0.8321,
        62,
        "G7"
      ],
      [
        24.0,
        3.4036,
        60,
        "C"
      ],
      [
        27.4286,
        0.8321,
        64,
        "C"
      ],
      [
        28.2857,
        0.8321,
        62,
        "C"
      ],
      [
        29.1429,
        0.8321,
        60,
        "C"
      ],
      [
        30.0,
        0.8321,
        62,
        "C"
      ],
      [
        30.8571,
        0.8321,
        64,
        "C"
      ],
      [
        31.7143,
        0.8321,
        64,
        "C"
      ],
      [
        32.5714,
        1.6893,
        64,
        "C"
      ],
      [
        34.2857,
        0.8321,
        62,
        "G7"
      ],
      [
        35.1429,
        0.8321,
        62,
        "G7"
      ],
      [
        36.0,
        1.6893,
        62,
        "G7"
      ],
      [
        37.7143,
        0.8321,
        64,
        "C"
      ],
      [
        38.5714,
        0.8321,
        67,
        "C"
      ],
      [
        39.4286,
        1.6893,
        67,
        "C"
      ],
      [
        41.1429,
        0.8321,
        64,
        "C"
      ],
      [
        42.0,
        0.8321,
        62,
        "C"
      ],
      [
        42.8571,
        0.8321,
        60,
        "C"
      ],
      [
        43.7143,
        0.8321,
        62,
        "C"
      ],
      [
        44.5714,
        0.8321,
        64,
        "C"
      ],
      [
        45.4286,
        0.8321,
        64,
        "C"
      ],
      [
        46.2857,
        0.8321,
        64,
        "C"
      ],
      [
        47.1429,
        0.8321,
        64,
        "C"
      ],
      [
        48.0,
        0.8321,
        62,
        "G7"
      ],
      [
        48.8571,
        0.8321,
        62,
        "G7"
      ],
      [
        49.7143,
        0.8321,
        64,
        "G7"
      ],
      [
        50.5714,
        0.8321,
        62,
        "G7"
      ],
      [
        51.4286,
        3.4036,
        60,
        "C"
      ]
    ],
    "chordEvents": [
      [
        0.0,
        3.4286,
        4,
        "C",
        1,
        0
      ],
      [
        3.4286,
        3.4286,
        4,
        "C",
        2,
        0
      ],
      [
        6.8571,
        3.4286,
        4,
        "G7",
        3,
        0
      ],
      [
        10.2857,
        3.4286,
        4,
        "C",
        4,
        0
      ],
      [
        13.7143,
        3.4286,
        4,
        "C",
        5,
        0
      ],
      [
        17.1429,
        3.4286,
        4,
        "C",
        6,
        0
      ],
      [
        20.5714,
        3.4286,
        4,
        "G7",
        7,
        0
      ],
      [
        24.0,
        3.4286,
        4,
        "C",
        8,
        0
      ],
      [
        27.4286,
        3.4286,
        4,
        "C",
        9,
        0
      ],
      [
        30.8571,
        3.4286,
        4,
        "C",
        10,
        0
      ],
      [
        34.2857,
        3.4286,
        4,
        "G7",
        11,
        0
      ],
      [
        37.7143,
        3.4286,
        4,
        "C",
        12,
        0
      ],
      [
        41.1429,
        3.4286,
        4,
        "C",
        13,
        0
      ],
      [
        44.5714,
        3.4286,
        4,
        "C",
        14,
        0
      ],
      [
        48.0,
        3.4286,
        4,
        "G7",
        15,
        0
      ],
      [
        51.4286,
        3.4286,
        4,
        "C",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 0.02,
        "endTime": 3.35,
        "text": "Mary had a little lamb",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 6.83,
        "endTime": 10.89,
        "text": "Little lamb, little lamb",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.66,
        "endTime": 16.91,
        "text": "Mary had a little lamb",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 20.15,
        "endTime": 23.64,
        "text": "Its fleece was white as snow",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 27.42,
        "endTime": 30.76,
        "text": "Everywhere that Mary went",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 34.24,
        "endTime": 38.36,
        "text": "Mary went, Mary went",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 41.13,
        "endTime": 44.38,
        "text": "Everywhere that Mary went",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 47.58,
        "endTime": 51.99,
        "text": "The lamb was sure to go",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/mary_little_lamb_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/mary_little_lamb_vocal.m4a",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Verse 1 melody on B & High-e strings (Bars 1–8) at 85% speed",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "clipEndSecOverride": 27.5193
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Verse 2 melody (Bars 9–16) building crisp fret-wire tone",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar acoustic melody with studio band & vocal",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 2,
    "songId": "wade_in_the_water_em",
    "isInstrumental": false,
    "title": "Wade in the Water",
    "artist": "Traditional Spiritual",
    "composer": "Traditional African-American Spiritual (Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "Em",
    "cumulativeChords": [
      "Em"
    ],
    "spiralSeries": null,
    "chordSummary": "1 Chord: Em (2 Fingers · All 6 Strings!)",
    "backingStyle": "acoustic_pop",
    "xpBase": 55,
    "description": "Unlock the easiest, biggest-sounding chord on acoustic guitar — 2-finger E Minor (022000) — strumming all six strings with zero switching in a soulful roots groove.",
    "skills": [
      "2-Finger Em Chord (022000)",
      "Full 6-String Down-Strum",
      "Steady Pulse"
    ],
    "bpm": 72.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "Em",
    "barChords": [
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em",
      "Em"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        3.3333,
        4,
        "Em",
        1,
        0
      ],
      [
        3.3333,
        3.3333,
        4,
        "Em",
        2,
        0
      ],
      [
        6.6667,
        3.3333,
        4,
        "Em",
        3,
        0
      ],
      [
        10.0,
        3.3333,
        4,
        "Em",
        4,
        0
      ],
      [
        13.3333,
        3.3333,
        4,
        "Em",
        5,
        0
      ],
      [
        16.6667,
        3.3333,
        4,
        "Em",
        6,
        0
      ],
      [
        20.0,
        3.3333,
        4,
        "Em",
        7,
        0
      ],
      [
        23.3333,
        3.3333,
        4,
        "Em",
        8,
        0
      ],
      [
        26.6667,
        3.3333,
        4,
        "Em",
        9,
        0
      ],
      [
        30.0,
        3.3333,
        4,
        "Em",
        10,
        0
      ],
      [
        33.3333,
        3.3333,
        4,
        "Em",
        11,
        0
      ],
      [
        36.6667,
        3.3333,
        4,
        "Em",
        12,
        0
      ],
      [
        40.0,
        3.3333,
        4,
        "Em",
        13,
        0
      ],
      [
        43.3333,
        3.3333,
        4,
        "Em",
        14,
        0
      ],
      [
        46.6667,
        3.3333,
        4,
        "Em",
        15,
        0
      ],
      [
        50.0,
        3.3333,
        4,
        "Em",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 8.62,
        "endTime": 11.39,
        "text": "Wade in the water",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 20.03,
        "endTime": 23.47,
        "text": "Wade in the water, children",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 26.95,
        "endTime": 28.85,
        "text": "Wade in the water",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.32,
        "endTime": 36.56,
        "text": "God's gonna trouble the water",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 46.58,
        "endTime": 49.92,
        "text": "God's gonna trouble the water",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/wade_in_the_water_em_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/wade_in_the_water_em_vocal.m4a",
    "strumPattern": "half_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Whole-note Em strums letting all 6 strings ring (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "whole_44",
        "clipEndSecOverride": 26.9967
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Soulful half-note Em pulse D - D - (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.95,
        "strumPattern": "half_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar roots groove on Em at full tempo",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "half_44"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 3,
    "songId": "brahms_lullaby",
    "isInstrumental": true,
    "title": "Brahms' Lullaby",
    "artist": "Johannes Brahms",
    "composer": "Johannes Brahms (1868, Public Domain)",
    "language": "Instrumental",
    "languageCode": null,
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "Em"
    ],
    "spiralSeries": null,
    "chordSummary": "Tab Only · 3 Treble Strings (G–B–e) · 3/4",
    "backingStyle": "classical_strings",
    "xpBase": 60,
    "description": "A warm, singing 3/4 classical lullaby arranged across the three treble strings (G, B & High e, frets 0–3, zero string skips) over lush chamber strings.",
    "skills": [
      "Adjacent G–B–e Treble Strings",
      "Gentle 3/4 Waltz Timing",
      "Zero String Skips"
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
        59,
        "G"
      ],
      [
        22.0833,
        0.3967,
        62,
        "G"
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
        62,
        "D7"
      ],
      [
        32.0833,
        0.3967,
        62,
        "D7"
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
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/brahms_lullaby_gtr_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Gentle opening lullaby phrases (Bars 1–8) at 85% pace",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Soaring waltz refrain & peaceful close (Bars 9–17)",
        "startBar": 9,
        "endBar": 17,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 17-bar lullaby with chamber ensemble",
        "startBar": 1,
        "endBar": 17,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 1,
    "order": 4,
    "songId": "drunken_sailor",
    "isInstrumental": false,
    "title": "Drunken Sailor",
    "artist": "Traditional Sea Shanty",
    "composer": "Traditional 19th c. Sea Shanty (Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "D",
    "cumulativeChords": [
      "Em",
      "D"
    ],
    "spiralSeries": null,
    "chordSummary": "2 Chords: Em · D",
    "backingStyle": "acoustic_pop",
    "xpBase": 65,
    "description": "Unlock bright, compact D Major (xx0232, strumming 4 strings) and practice your first real acoustic chord switch (Em ↔ D) on a rousing traditional sea shanty!",
    "skills": [
      "D Major Triangle (xx0232)",
      "First 4-String Strum Aim",
      "Em ↔ D Sea Shanty Groove"
    ],
    "bpm": 78.0,
    "timeSignature": [
      4,
      4
    ],
    "beatsPerMeasure": 4,
    "totalBars": 16,
    "keySignature": "Em",
    "barChords": [
      "Em",
      "Em",
      "D",
      "D",
      "Em",
      "Em",
      "Em → D",
      "Em",
      "Em",
      "Em",
      "D",
      "D",
      "Em",
      "Em",
      "Em → D",
      "Em"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        3.0769,
        4,
        "Em",
        1,
        0
      ],
      [
        3.0769,
        3.0769,
        4,
        "Em",
        2,
        0
      ],
      [
        6.1538,
        3.0769,
        4,
        "D",
        3,
        0
      ],
      [
        9.2308,
        3.0769,
        4,
        "D",
        4,
        0
      ],
      [
        12.3077,
        3.0769,
        4,
        "Em",
        5,
        0
      ],
      [
        15.3846,
        3.0769,
        4,
        "Em",
        6,
        0
      ],
      [
        18.4615,
        1.5385,
        2.0,
        "Em",
        7,
        0
      ],
      [
        20.0,
        1.5385,
        2.0,
        "D",
        7,
        2.0
      ],
      [
        21.5385,
        3.0769,
        4,
        "Em",
        8,
        0
      ],
      [
        24.6154,
        3.0769,
        4,
        "Em",
        9,
        0
      ],
      [
        27.6923,
        3.0769,
        4,
        "Em",
        10,
        0
      ],
      [
        30.7692,
        3.0769,
        4,
        "D",
        11,
        0
      ],
      [
        33.8462,
        3.0769,
        4,
        "D",
        12,
        0
      ],
      [
        36.9231,
        3.0769,
        4,
        "Em",
        13,
        0
      ],
      [
        40.0,
        3.0769,
        4,
        "Em",
        14,
        0
      ],
      [
        43.0769,
        1.5385,
        2.0,
        "Em",
        15,
        0
      ],
      [
        44.6154,
        1.5385,
        2.0,
        "D",
        15,
        2.0
      ],
      [
        46.1538,
        3.0769,
        4,
        "Em",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 2.25,
        "endTime": 3.93,
        "text": "What shall we do with a drunken sailor?",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 6.15,
        "endTime": 9.15,
        "text": "What shall we do with a drunken sailor?",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 9.35,
        "endTime": 12.2,
        "text": "Early in the morning",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 27.34,
        "endTime": 29.59,
        "text": "What shall we do with a drunken sailor?",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 33.48,
        "endTime": 35.78,
        "text": "Way hay and up she rises",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 37.59,
        "endTime": 38.94,
        "text": "Way hay and up she rises",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 43.77,
        "endTime": 44.92,
        "text": "Early in the morning",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/drunken_sailor_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/drunken_sailor_vocal.m4a",
    "strumPattern": "half_44",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Verse",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "Verse",
        "subtitle": "Whole-note Em & D holds with generous 2-bar switches (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "whole_44",
        "clipEndSecOverride": 24.7654
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Chorus",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Chorus",
        "subtitle": "Rousing half-note shanty drive D - D - (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.92,
        "strumPattern": "half_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar Em & D sea shanty at full tempo",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "half_44"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 1,
    "songId": "down_in_the_valley",
    "isInstrumental": false,
    "title": "Down in the Valley",
    "artist": "Traditional American Folk",
    "composer": "Traditional American Folk (Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "G",
    "cumulativeChords": [
      "Em",
      "D",
      "G"
    ],
    "spiralSeries": null,
    "chordSummary": "2 Chords: G · D · 3/4 Waltz",
    "backingStyle": "acoustic_pop",
    "xpBase": 70,
    "description": "Unlock resonant 6-string G Major (320003) in the gentlest possible 3/4 folk waltz — four full measures on G before changing to D!",
    "skills": [
      "G Major Shape (320003)",
      "Unhurried G ↔ D Changes",
      "3/4 Gentle Waltz (D - U)"
    ],
    "bpm": 74.0,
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
      "G",
      "G",
      "D",
      "D",
      "D",
      "D",
      "D",
      "D",
      "D",
      "D",
      "G",
      "G",
      "G",
      "G"
    ],
    "melodyEvents": [],
    "chordEvents": [
      [
        0.0,
        2.4324,
        3,
        "G",
        1,
        0
      ],
      [
        2.4324,
        2.4324,
        3,
        "G",
        2,
        0
      ],
      [
        4.8649,
        2.4324,
        3,
        "G",
        3,
        0
      ],
      [
        7.2973,
        2.4324,
        3,
        "G",
        4,
        0
      ],
      [
        9.7297,
        2.4324,
        3,
        "D",
        5,
        0
      ],
      [
        12.1622,
        2.4324,
        3,
        "D",
        6,
        0
      ],
      [
        14.5946,
        2.4324,
        3,
        "D",
        7,
        0
      ],
      [
        17.027,
        2.4324,
        3,
        "D",
        8,
        0
      ],
      [
        19.4595,
        2.4324,
        3,
        "D",
        9,
        0
      ],
      [
        21.8919,
        2.4324,
        3,
        "D",
        10,
        0
      ],
      [
        24.3243,
        2.4324,
        3,
        "D",
        11,
        0
      ],
      [
        26.7568,
        2.4324,
        3,
        "D",
        12,
        0
      ],
      [
        29.1892,
        2.4324,
        3,
        "G",
        13,
        0
      ],
      [
        31.6216,
        2.4324,
        3,
        "G",
        14,
        0
      ],
      [
        34.0541,
        2.4324,
        3,
        "G",
        15,
        0
      ],
      [
        36.4865,
        2.4324,
        3,
        "G",
        16,
        0
      ]
    ],
    "lyrics": [
      {
        "time": 9.68,
        "endTime": 11.9,
        "text": "Down in the valley",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 14.64,
        "endTime": 16.61,
        "text": "Hear the wind blow",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 19.42,
        "endTime": 21.54,
        "text": "Hear the wind blow",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 24.24,
        "endTime": 26.33,
        "text": "Hear the wind blow",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 29.22,
        "endTime": 31.2,
        "text": "Hear the wind blow",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/down_in_the_valley_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/down_in_the_valley_vocal.m4a",
    "strumPattern": "waltz_gentle_34",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Spacious beat-1 down-strums on G & D (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.88,
        "strumPattern": "waltz_whole_34",
        "clipEndSecOverride": 19.5795
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Gentle 3/4 waltz sway D - U (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.95,
        "strumPattern": "waltz_gentle_34"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar 3/4 folk waltz uniting G & D",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "waltz_gentle_34"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 2,
    "songId": "ode_to_joy",
    "isInstrumental": true,
    "title": "Ode to Joy",
    "artist": "Ludwig van Beethoven",
    "composer": "Ludwig van Beethoven (1824, Public Domain)",
    "language": "Instrumental",
    "languageCode": null,
    "lessonType": "solo",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "Em",
      "D",
      "G"
    ],
    "spiralSeries": {
      "id": "ode_to_joy",
      "title": "Ode to Joy",
      "tier": 1,
      "levels": [
        2,
        5,
        8
      ],
      "totalTiers": 3
    },
    "chordSummary": "Tab Only · 2 Strings (B & e) · Spiral Tier 1",
    "backingStyle": "classical_strings",
    "xpBase": 75,
    "description": "Beethoven's triumphant anthem arranged strictly on two treble strings (B & High e, frets 0–3, zero skips!) and split into clear halves. Returns in Levels 5 & 8!",
    "skills": [
      "Zero-Skip B & High-e Tab",
      "Dotted-Quarter + 8th Cadence",
      "Spiral Milestone (Tier 1)"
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
    "lyrics": [],
    "bandStemUrl": "audio_backing/l1_l2/ode_to_joy_band.m4a",
    "vocalStemUrl": null,
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. First Half",
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "First Half",
        "subtitle": "Iconic opening theme on B & High-e strings (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Second Half",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Second Half",
        "subtitle": "Bridge variation & triumphant return (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 16-bar Beethoven solo with chamber strings",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 3,
    "songId": "amazing_grace",
    "isInstrumental": false,
    "title": "Amazing Grace",
    "artist": "Traditional / John Newton",
    "composer": "Traditional Melody (1835) / John Newton (1779, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "chords",
    "newChordUnlocked": "C",
    "cumulativeChords": [
      "Em",
      "D",
      "G",
      "C"
    ],
    "spiralSeries": {
      "id": "amazing_grace",
      "title": "Amazing Grace",
      "tier": 1,
      "levels": [
        2,
        5,
        9
      ],
      "totalTiers": 3
    },
    "chordSummary": "3 Chords: G · C · D · 3/4 Waltz",
    "backingStyle": "acoustic_pop",
    "xpBase": 80,
    "description": "Unlock the classic 5-string C Major chord (x32010) on an unhurried 68 BPM hymn waltz with just two C changes across 17 measures. Returns in Levels 5 & 9!",
    "skills": [
      "C Major Shape (x32010)",
      "5-String Muted Low-E Aim",
      "Waltz 3/4 (D D U)"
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
        "sectionBadge": "First Half",
        "sectionType": "section_a",
        "titleSuffix": "Verse 1",
        "subtitle": "Gentle D - U sway introducing your first C chord (Bars 1–9)",
        "startBar": 1,
        "endBar": 9,
        "tempoMult": 0.9,
        "strumPattern": "waltz_gentle_34"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Verse 2",
        "sectionBadge": "Second Half",
        "sectionType": "section_b",
        "titleSuffix": "Verse 2",
        "subtitle": "Flowing 3/4 Waltz D D U across G, C & D (Bars 10–17)",
        "startBar": 10,
        "endBar": 17,
        "tempoMult": 0.95,
        "strumPattern": "waltz_34"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Song",
        "sectionBadge": "Full Song",
        "sectionType": "full",
        "titleSuffix": "Full Song",
        "subtitle": "Complete 17-bar hymn waltz with studio vocal",
        "startBar": 1,
        "endBar": 17,
        "tempoMult": 1.0,
        "strumPattern": "waltz_34"
      }
    ]
  },
  {
    "instrument": "guitar",
    "level": 2,
    "order": 4,
    "songId": "when_the_saints",
    "isInstrumental": false,
    "title": "When the Saints Go Marching In",
    "artist": "Traditional American Gospel",
    "composer": "Traditional American Gospel (1896, Public Domain)",
    "language": "English",
    "languageCode": "EN",
    "lessonType": "combined",
    "newChordUnlocked": null,
    "cumulativeChords": [
      "Em",
      "D",
      "G",
      "C"
    ],
    "spiralSeries": null,
    "chordSummary": "Combined · Riff Call + Chorus Strums (G·C·D)",
    "backingStyle": "acoustic_pop",
    "xpBase": 90,
    "description": "Your Level 2 Acoustic Guitar Capstone: play the iconic 4-note gospel horn call on G & B strings answered by resonant G & D strums, then launch into full Chorus strumming!",
    "skills": [
      "Call-and-Response Riff + Strum",
      "Chorus Folk Down-Up",
      "Level 2 Capstone"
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
      "D",
      "G",
      "G",
      "G",
      "C",
      "C",
      "G",
      "G → D",
      "G"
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
        "D",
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
        "D",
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
    "lyrics": [
      {
        "time": 0.02,
        "endTime": 2.0,
        "text": "Oh, when the saints",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 3.08,
        "endTime": 7.37,
        "text": "Go marching in",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 11.27,
        "endTime": 12.93,
        "text": "Oh, when the saints",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 13.99,
        "endTime": 15.6,
        "text": "Go marching in",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 17.08,
        "endTime": 18.39,
        "text": "When the saints",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 28.15,
        "endTime": 29.5,
        "text": "Oh Lord, I...",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 30.36,
        "endTime": 31.9,
        "text": "...be in that number",
        "lang": "en",
        "translation": ""
      },
      {
        "time": 38.54,
        "endTime": 40.32,
        "text": "Oh...",
        "lang": "en",
        "translation": ""
      }
    ],
    "bandStemUrl": "audio_backing/l1_l2/when_the_saints_gtr_band.m4a",
    "vocalStemUrl": "audio_backing/l1_l2/when_the_saints_vocal.m4a",
    "strumPattern": "folk_du_44",
    "combinedMode": "gtr_when_the_saints_call_response",
    "partPlans": [
      {
        "partNumber": 1,
        "shortLabel": "1. Call Riff",
        "sectionBadge": "Call & Resp.",
        "sectionType": "section_a",
        "titleSuffix": "Call-and-Response Riff",
        "subtitle": "Iconic 4-note gospel melody answered by G & D strums (Bars 1–8)",
        "startBar": 1,
        "endBar": 8,
        "tempoMult": 0.85,
        "strumPattern": "whole_44"
      },
      {
        "partNumber": 2,
        "shortLabel": "2. Chorus",
        "sectionBadge": "Chorus",
        "sectionType": "section_b",
        "titleSuffix": "Chorus Strumming",
        "subtitle": "Driving G, C & D acoustic strums through the chorus (Bars 9–16)",
        "startBar": 9,
        "endBar": 16,
        "tempoMult": 0.9,
        "strumPattern": "folk_du_44"
      },
      {
        "partNumber": 3,
        "shortLabel": "3. Full Steady",
        "sectionBadge": "Steady",
        "sectionType": "full",
        "titleSuffix": "Full Song (Steady)",
        "subtitle": "Connect Riff + Chorus together at comfortable 90% speed",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 0.9,
        "strumPattern": "folk_du_44"
      },
      {
        "partNumber": 4,
        "shortLabel": "4. Concert",
        "sectionBadge": "Performance",
        "sectionType": "tempo_up",
        "titleSuffix": "Full Song (Performance)",
        "subtitle": "Full-tempo gospel stage performance uniting riff & strums!",
        "startBar": 1,
        "endBar": 16,
        "tempoMult": 1.0,
        "strumPattern": "folk_du_44"
      }
    ]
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
        { ...level1Meta, comingSoon: false, lessons: l1Lessons },
        { ...level2Meta, comingSoon: false, lessons: l2Lessons }
    ];
}

export const PIANO_REAL_SONG_LEVELS_1_2 = buildInstrumentLevels(
    "piano",
    {
        level: 1,
        id: "level_1",
        title: "First Touch · Middle-C Melodies & White-Key Chords",
        subtitle: "Start gently with 4-note melodies and 1-chord-at-a-time C & G triads (Mary Had a Little Lamb, Row Your Boat, Twinkle Star & Frère Jacques)",
        focusTags: ["100% White Keys", "Middle-C Position", "C & G Chords (<=1/Lesson)", "Section-by-Section"]
    },
    {
        level: 2,
        id: "level_2",
        title: "Early Beginner · Primary Chords, Ode to Joy & Two-Hand Debut",
        subtitle: "Add F & Am triads, play Ode to Joy (Spiral Tier 1), and unlock true two-hand piano on Auld Lang Syne",
        focusTags: ["C · G · F · Am Chords", "Ode to Joy (Tier 1)", "First Two-Hand Song", "100% White Keys"]
    }
);

export const UKULELE_REAL_SONG_LEVELS_1_2 = buildInstrumentLevels(
    "ukulele",
    {
        level: 1,
        id: "uku_level_1",
        instrument: "ukulele",
        title: "First Touch · Open Strings & One-Finger Chords",
        subtitle: "Start on 100% open strings and master 1-finger C & Am chords across Rain, Rain, Go Away, Row Your Boat, Sakura & Wade in the Water",
        focusTags: ["100% Open Strings L1.1", "1-Finger C & Am", "Frets 0–3 · Zero Skips", "0% Ukulele Bleed"]
    },
    {
        level: 2,
        id: "uku_level_2",
        instrument: "ukulele",
        title: "Early Beginner · F & G7 Pivots, Ode to Joy & First Combined",
        subtitle: "Anchor into F & G7, conquer zero-skip Ode to Joy (Spiral Tier 1), sway to Aloha ʻOe, and combine verse strums + chorus hook on Oh! Susanna",
        focusTags: ["C · Am · F · G7", "Ode to Joy (Tier 1)", "Folk Down-Up", "Verse + Hook Capstone"]
    }
);

export const GUITAR_REAL_SONG_LEVELS_1_2 = buildInstrumentLevels(
    "guitar",
    {
        level: 1,
        id: "gtr_level_1",
        instrument: "guitar",
        title: "First Touch · Treble Melodies & First Open Chords",
        subtitle: "Begin on light treble strings and 2-finger Em + compact D chords across Mary Had a Little Lamb, Wade in the Water, Brahms' Lullaby & Drunken Sailor",
        focusTags: ["Em & D Open Chords", "Frets 0–3 · Zero Skips", "Section-by-Section", "0% Guitar Bleed"]
    },
    {
        level: 2,
        id: "gtr_level_2",
        instrument: "guitar",
        title: "Early Beginner · Campfire G & C, Ode to Joy & Gospel Riff",
        subtitle: "Unlock G & C on serene 3/4 waltzes, master zero-skip Ode to Joy (Spiral Tier 1), and combine call-and-response riffs with chorus strums on When the Saints",
        focusTags: ["Em · D · G · C", "Ode to Joy (Tier 1)", "3/4 Waltz & Folk D/U", "Call & Response Capstone"]
    }
);

export function getRealSongLevelsForInstrument(instrument) {
    if (instrument === "ukulele") return UKULELE_REAL_SONG_LEVELS_1_2;
    if (instrument === "guitar") return GUITAR_REAL_SONG_LEVELS_1_2;
    if (instrument === "piano") return PIANO_REAL_SONG_LEVELS_1_2;
    return [];
}
