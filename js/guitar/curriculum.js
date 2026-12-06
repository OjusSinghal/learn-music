/**
 * Structured Acoustic Guitar Conservatory Curriculum (Levels 1–9)
 *
 * Mirrors the exact conservatory schema & O(1) lookup API of `js/curriculum/index.js`
 * and `js/ukulele/curriculum.js`:
 *   - 9 Progressive Levels (`gtr_level_1` .. `gtr_level_9`)
 *   - 4 Structured Lessons per Level (`36` lessons: `gtr_l1_lesson_1` .. `gtr_l9_lesson_4`)
 *   - 3 Playable Parts per Lesson (`108` parts: `gtr_l1_1_p1` .. `gtr_l9_4_p3`):
 *       Part 1: "solo"     — Single-note picking, open-string fingerstyle, Travis picking, scales & leads (`right` / Melody)
 *       Part 2: "chords"   — 4/5/6-string strumming grooves, muted-bass discipline, boom-chuck & barres (`left` / Chords)
 *       Part 3: "combined" — Zero-collision Chord-Melody & full acoustic groove capstones (`left + right`)
 *
 * Standard Linear 6-String Steel-String Acoustic Guitar Tuning (`E2-A2-D3-G3-B3-E4`, frets `0..12`, MIDI `40..76`).
 * All IDs are prefixed `gtr_` so they NEVER collide with Piano, Ukulele, or Vocal curriculum IDs.
 */

import { VALID_BACKING_STYLES } from "../audio/backing_track.js";
import {
    GUITAR_STRINGS,
    GUITAR_MAX_FRET,
    getGuitarFingerStyle,
    eadgbeIndexToTabString,
    parseGuitarChordBar,
    chordToTabNotes
} from "./chords.js";
import {
    arrangeMelodyNotes,
    resolveSimultaneousCollisions
} from "./arranger.js";

const ARTICULATION_GAP = 0.025;
const MIN_DUR = 0.15;
const GUITAR_STANDARD_TUNING = "E2-A2-D3-G3-B3-E4";

function round4(v) {
    return Math.round(v * 10000) / 10000;
}

/**
 * Curated progressive steel-string acoustic guitar strumming pattern registry (Levels 1–9).
 * Each entry exposes structured `{ id, name, notation, beats, description }` metadata
 * shared by curriculum parts, songs, Studio pattern badges, and the Chord How-To popover.
 */
const RAW_GUITAR_STRUM_PATTERNS = {
    whole_44: {
        id: "whole_44",
        name: "Whole-Note Down",
        notation: "D - - -",
        description: "One lush full-chord down-strum on beat 1 letting all active strings ring",
        beats: [
            { beat: 0, dur: 4, dir: "down" }
        ]
    },
    half_44: {
        id: "half_44",
        name: "Half-Note Pulse",
        notation: "D - D -",
        description: "Steady half-note down-strums on beats 1 and 3 for clean chord changes",
        beats: [
            { beat: 0, dur: 2, dir: "down" },
            { beat: 2, dur: 2, dir: "down" }
        ]
    },
    quarter_44: {
        id: "quarter_44",
        name: "Quarter-Note Drive",
        notation: "D D D D",
        description: "Even acoustic down-strums on every beat (1–2–3–4)",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 1, dir: "down" }
        ]
    },
    eighth_du_44: {
        id: "eighth_du_44",
        name: "Basic 8th Down-Up",
        notation: "D U D U D U D U",
        description: "Continuous pendulum strumming: down on beats 1–4, crisp up on every '&'",
        beats: [
            { beat: 0, dur: 0.5, dir: "down" },
            { beat: 0.5, dur: 0.5, dir: "up" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2, dur: 0.5, dir: "down" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    folk_du_44: {
        id: "folk_du_44",
        name: "Folk Down-Up",
        notation: "D - D - D - D U",
        description: "Steady acoustic down-strums with a crisp up-strum pickup on the '&' of beat 4",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    folk_pop_44: {
        id: "folk_pop_44",
        name: "Folk-Pop Groove",
        notation: "D - D U D - D U",
        description: "Driving unplugged acoustic bounce with up-strums on the '&' of beats 2 and 4",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    // Iconic Acoustic Campfire Strum: D - D U - U D U
    campfire_44: {
        id: "campfire_44",
        name: "Campfire Strum",
        notation: "D - D U - U D U",
        description: "Iconic syncopated acoustic campfire groove — keep your wrist moving on ghost beat 3",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 1, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    // Country / Folk Alternating-Bass Boom-Chuck: Bass - Strum - AltBass - Strum
    boom_chuck_44: {
        id: "boom_chuck_44",
        name: "Boom-Chuck Bass-Strum",
        notation: "B D B' D",
        description: "Alternating single bass plucks (beats 1 & 3) answered by crisp treble down-strums (beats 2 & 4)",
        beats: [
            { beat: 0, dur: 1, dir: "down", bassType: "root", style: "arpeggio" },
            { beat: 1, dur: 1, dir: "down", trebleStrum: true },
            { beat: 2, dur: 1, dir: "down", bassType: "alt", style: "arpeggio" },
            { beat: 3, dur: 1, dir: "down", trebleStrum: true }
        ]
    },
    boom_chuck_du_44: {
        id: "boom_chuck_du_44",
        name: "Boom-Chuck Down-Up",
        notation: "B D U B' D U",
        description: "Alternating root/5th bass plucks paired with lively down-up treble strums",
        beats: [
            { beat: 0, dur: 1, dir: "down", bassType: "root", style: "arpeggio" },
            { beat: 1, dur: 0.5, dir: "down", trebleStrum: true },
            { beat: 1.5, dur: 0.5, dir: "up", trebleStrum: true },
            { beat: 2, dur: 1, dir: "down", bassType: "alt", style: "arpeggio" },
            { beat: 3, dur: 0.5, dir: "down", trebleStrum: true },
            { beat: 3.5, dur: 0.5, dir: "up", trebleStrum: true }
        ]
    },
    reggae_skank_44: {
        id: "reggae_skank_44",
        name: "Reggae / Ska Up-Strum",
        notation: "- U - U - U - U",
        description: "Crisp syncopated off-beat up-strums on every '&' — mute cleanly between strokes",
        beats: [
            { beat: 0.5, dur: 0.5, dir: "up" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    driving_rock_44: {
        id: "driving_rock_44",
        name: "Driving 8th Groove",
        notation: "D U D - D U D U",
        description: "Energetic acoustic rock-folk 8th-note propulsion with lively down-up sweeps",
        beats: [
            { beat: 0, dur: 0.5, dir: "down" },
            { beat: 0.5, dur: 0.5, dir: "up" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 0.5, dir: "down" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    sixteenth_groove_44: {
        id: "sixteenth_groove_44",
        name: "16th-Note Acoustic Groove",
        notation: "D - - U D - U - D - - U D - U -",
        description: "Crisp dotted-8th + 16th up-strum propulsion anchored across beats 1–4",
        beats: [
            { beat: 0, dur: 0.75, dir: "down" },
            { beat: 0.75, dur: 0.25, dir: "up" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2, dur: 0.75, dir: "down" },
            { beat: 2.75, dur: 0.25, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    jazz_four_44: {
        id: "jazz_four_44",
        name: "Four-to-the-Bar Swing",
        notation: "D D D D",
        description: "Classic acoustic four-to-the-bar quarter-note jazz swing comping",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 1, dir: "down" }
        ]
    },
    jazz_swing_44: {
        id: "jazz_swing_44",
        name: "Jazz Swing Comp",
        notation: "D - D U D - D U",
        description: "Swung acoustic jazz comping with light triplet up-strums into beats 3 and 1",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.67, dir: "down" },
            { beat: 1.67, dur: 0.33, dir: "up" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.67, dir: "down" },
            { beat: 3.67, dur: 0.33, dir: "up" }
        ]
    },
    blues_shuffle_44: {
        id: "blues_shuffle_44",
        name: "Swung Blues Shuffle",
        notation: "D - D U D - D U",
        description: "Triplet-swung 12-bar acoustic blues shuffle with snappy up-strum skip beats",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.67, dir: "down" },
            { beat: 1.67, dur: 0.33, dir: "up" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.67, dir: "down" },
            { beat: 3.67, dur: 0.33, dir: "up" }
        ]
    },
    bossa_44: {
        id: "bossa_44",
        name: "Bossa Nova Clave",
        notation: "D - - U - U D -",
        description: "Syncopated Brazilian bossa nova clave with floating off-beat up-strums",
        beats: [
            { beat: 0, dur: 1.5, dir: "down" },
            { beat: 1.5, dur: 1, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 1, dir: "down" }
        ]
    },
    waltz_gentle_34: {
        id: "waltz_gentle_34",
        name: "Gentle Hymn Waltz",
        notation: "D - U",
        description: "Open 3/4 acoustic sway letting beats 1–2 ring before a light beat-3 up-strum",
        beats: [
            { beat: 0, dur: 2, dir: "down" },
            { beat: 2, dur: 1, dir: "up" }
        ]
    },
    waltz_34: {
        id: "waltz_34",
        name: "Waltz 3/4",
        notation: "D D U",
        description: "Graceful 3/4 acoustic waltz: strong beat 1 down, warm beat 2 down, lifted beat 3 up",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "up" }
        ]
    },
    waltz_boom_chuck_34: {
        id: "waltz_boom_chuck_34",
        name: "Waltz Boom-Chuck",
        notation: "B D U",
        description: "Country-folk 3/4 waltz: single root bass pluck on beat 1 answered by treble down-up strums",
        beats: [
            { beat: 0, dur: 1, dir: "down", bassType: "root", style: "arpeggio" },
            { beat: 1, dur: 1, dir: "down", trebleStrum: true },
            { beat: 2, dur: 1, dir: "up", trebleStrum: true }
        ]
    },
    duple_24: {
        id: "duple_24",
        name: "2/4 Folk Drive",
        notation: "D - D U",
        description: "Crisp 2/4 acoustic drive with a lifted up-strum on the '&' of beat 2",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" }
        ]
    },
    ballad_68: {
        id: "ballad_68",
        name: "6/8 Ballad Pulse",
        notation: "D - - D - -",
        description: "Broad compound 6/8 acoustic down-strums on dotted beats 1 and 4",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" }
        ]
    },
    ballad_68_lilt: {
        id: "ballad_68_lilt",
        name: "6/8 Ballad Sway",
        notation: "D - U D - U",
        description: "Compound 6/8 rolling acoustic lilt with light up-strums on subdivisions 3 and 6",
        beats: [
            { beat: 0, dur: 0.67, dir: "down" },
            { beat: 0.67, dur: 0.33, dir: "up" },
            { beat: 1, dur: 0.67, dir: "down" },
            { beat: 1.67, dur: 0.33, dir: "up" }
        ]
    }
};

// Backwards-compatible aliases
export const GUITAR_STRUM_PATTERNS = {
    ...RAW_GUITAR_STRUM_PATTERNS,
    pop_sync_44: RAW_GUITAR_STRUM_PATTERNS.folk_pop_44,
    island_44: RAW_GUITAR_STRUM_PATTERNS.campfire_44
};

/** Returns a fresh cloned `{ id, name, notation, beats, description }` pattern record. */
export function getGuitarStrumPatternMeta(patternName) {
    const def = GUITAR_STRUM_PATTERNS[patternName] || RAW_GUITAR_STRUM_PATTERNS.half_44;
    return {
        id: def.id,
        name: def.name,
        notation: def.notation,
        beats: def.beats.map((b) => ({ ...b })),
        description: def.description
    };
}

/**
 * Resolves a chord shape's root bass tab index and alternating bass tab index
 * while strictly respecting muted (`-1`) strings.
 */
function resolveChordBassTabIndices(shape) {
    const bassEadgbe = shape.bassStringIdx >= 0 ? shape.bassStringIdx : 2;
    const rootTab = eadgbeIndexToTabString(bassEadgbe);
    let altEadgbe = bassEadgbe + 1;
    if (altEadgbe > 3 || shape.fretsEADGBE[altEadgbe] < 0) {
        altEadgbe = bassEadgbe;
    }
    const altTab = eadgbeIndexToTabString(altEadgbe);
    return { rootTab, altTab };
}

/**
 * Picks a guaranteed sounding tab string from a chord shape, preferring `targetTab`
 * and falling back to the nearest sounding string if `targetTab` is muted.
 */
function resolveSoundingTabString(shape, targetTab) {
    if (targetTab >= 0 && targetTab <= 5 && shape.fretsTab[targetTab] >= 0) {
        return targetTab;
    }
    for (let d = 1; d <= 5; d++) {
        if (targetTab - d >= 0 && shape.fretsTab[targetTab - d] >= 0) return targetTab - d;
        if (targetTab + d <= 5 && shape.fretsTab[targetTab + d] >= 0) return targetTab + d;
    }
    return 0;
}

/**
 * Generates strumming chord notes (`lane: "chords"`, `hand: "left"`) for `chords[]`,
 * strictly respecting 4/5/6-string muted-bass discipline and boom-chuck bass/treble splits.
 * Multi-string strums emit `playStyle: "strum"` + `strumDirection` + `chordGroupId`;
 * single-string Boom-Chuck bass plucks emit `playStyle: "arpeggio"` (individual tab pill).
 */
function buildStrumNotes(chords, bpm, beatsPerMeasure, patternName, options = {}) {
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const patternDef = GUITAR_STRUM_PATTERNS[patternName] || RAW_GUITAR_STRUM_PATTERNS.half_44;
    const pulses = patternDef.beats;
    const notes = [];

    for (let m = 0; m < chords.length; m++) {
        const segs = parseGuitarChordBar(chords[m]);
        if (segs.length === 0) continue;
        const mStart = m * measureSec;
        const isFinalBar = m === chords.length - 1;

        if (isFinalBar && options.cadenceWholeLastBar) {
            const seg = segs[segs.length - 1];
            const dur = Math.max(MIN_DUR, measureSec - ARTICULATION_GAP);
            const strum = chordToTabNotes(seg.shape, mStart, dur, {
                strumDir: "down",
                strumDirection: "down",
                playStyle: "strum",
                lane: "chords",
                hand: "left",
                chordSymbol: seg.symbol,
                chordGroupId: `m${m}_cadence_${seg.symbol}`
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
            const t = mStart + pulse.beat * beatSec;
            const dur = Math.max(MIN_DUR, pulse.dur * beatSec - ARTICULATION_GAP);

            // Boom-Chuck single root/alternating bass hit -> distinct individual plucked tab pill (`playStyle: "arpeggio"`)
            if (pulse.bassType) {
                const { rootTab, altTab } = resolveChordBassTabIndices(seg.shape);
                const sIdx = resolveSoundingTabString(seg.shape, pulse.bassType === "alt" ? altTab : rootTab);
                const fret = seg.shape.fretsTab[sIdx];
                const finger = fret === 0 ? 0 : Math.max(1, Math.min(4, seg.shape.fingersTab[sIdx] || 1));
                const strMeta = GUITAR_STRINGS[sIdx];
                const fStyle = getGuitarFingerStyle(finger);
                notes.push({
                    pitch: strMeta.openMidi + fret,
                    time: round4(t),
                    duration: round4(dur),
                    string: sIdx,
                    stringName: strMeta.name,
                    fret,
                    finger,
                    fingerLabel: fStyle.diagramLabel,
                    fingerColor: fStyle.primary,
                    lane: "chords",
                    hand: "left",
                    clef: "bass",
                    chordSymbol: seg.symbol,
                    playStyle: "arpeggio",
                    isChordNote: false
                });
                continue;
            }

            const dir = pulse.dir === "up" ? "up" : "down";
            const strumOpts = {
                strumDir: dir,
                strumDirection: dir,
                playStyle: "strum",
                lane: "chords",
                hand: "left",
                chordSymbol: seg.symbol,
                chordGroupId: `m${m}_p${p}_${seg.symbol}`
            };
            if (pulse.trebleStrum) {
                strumOpts.strings = [0, 1, 2, 3];
            }
            const strum = chordToTabNotes(seg.shape, t, dur, strumOpts);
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

/**
 * Generates broken-chord fingerpicking arpeggio notes (`p-i-m-a`, `playStyle: "arpeggio"`) directly from
 * each bar's chord shape, where `"bass"` and `"altBass"` dynamically select the chord's true sounding bass strings.
 * Distinct per-string timestamps — NEVER collapsed into a strum brick.
 */
function buildGuitarArpeggioNotes(chords, bpm, beatsPerMeasure, stringSeq, stepBeats, lane = "melody") {
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const hand = lane === "chords" ? "left" : "right";
    const clef = hand === "left" ? "bass" : "treble";
    const notes = [];

    for (let m = 0; m < chords.length; m++) {
        const segs = parseGuitarChordBar(chords[m]);
        if (segs.length === 0) continue;
        const mStart = m * measureSec;
        const isLast = m === chords.length - 1;
        const count = isLast
            ? Math.min(stringSeq.length, Math.max(1, Math.floor(beatsPerMeasure / stepBeats) - 1))
            : stringSeq.length;

        for (let k = 0; k < count; k++) {
            const beatOffset = k * stepBeats;
            if (beatOffset >= beatsPerMeasure - 1e-4) break;
            const frac = beatOffset / beatsPerMeasure;
            let seg = segs[0];
            for (let s = 0; s < segs.length; s++) {
                if (frac >= segs[s].startFraction - 1e-4 && frac < segs[s].endFraction - 1e-4) {
                    seg = segs[s];
                    break;
                }
            }
            const { rootTab, altTab } = resolveChordBassTabIndices(seg.shape);
            const rawSlot = stringSeq[k];
            const desiredTab = rawSlot === "bass" ? rootTab : (rawSlot === "altBass" ? altTab : rawSlot);
            const sIdx = resolveSoundingTabString(seg.shape, desiredTab);
            const fret = seg.shape.fretsTab[sIdx];
            const finger = fret === 0 ? 0 : Math.max(1, Math.min(4, seg.shape.fingersTab[sIdx] || 1));
            const strMeta = GUITAR_STRINGS[sIdx];
            const fStyle = getGuitarFingerStyle(finger);
            const durBeats = (isLast && k === count - 1) ? (beatsPerMeasure - beatOffset) : stepBeats;

            notes.push({
                pitch: strMeta.openMidi + fret,
                time: round4(mStart + beatOffset * beatSec),
                duration: round4(Math.max(MIN_DUR, durBeats * beatSec - ARTICULATION_GAP)),
                string: sIdx,
                stringName: strMeta.name,
                fret,
                finger,
                fingerLabel: fStyle.diagramLabel,
                fingerColor: fStyle.primary,
                lane,
                hand,
                clef,
                chordSymbol: seg.symbol,
                playStyle: "arpeggio",
                isChordNote: false
            });
        }
    }
    return notes;
}

/**
 * Generates authentic alternating-bass Travis Picking notes (`playStyle: "arpeggio"`, `p` alternating thumb + `i/m`
 * syncopated treble with beat-1 thumb+treble pinch) directly from each bar's guitar chord voicings.
 * Rendered as individual plucked tab pills — NEVER collapsed into a strum brick.
 */
function buildTravisPickingNotes(chords, bpm, beatsPerMeasure, opts = {}) {
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const topTarget = opts.topString ?? 1; // B3 (1) or E4 (0)
    const notes = [];

    for (let m = 0; m < chords.length; m++) {
        const segs = parseGuitarChordBar(chords[m]);
        if (segs.length === 0) continue;
        const mStart = m * measureSec;
        const isLast = m === chords.length - 1;

        const pickNote = (beatOffset, durBeats, slot) => {
            const frac = beatOffset / beatsPerMeasure;
            let seg = segs[0];
            for (let s = 0; s < segs.length; s++) {
                if (frac >= segs[s].startFraction - 1e-4 && frac < segs[s].endFraction - 1e-4) {
                    seg = segs[s];
                    break;
                }
            }
            const { rootTab, altTab } = resolveChordBassTabIndices(seg.shape);
            const desiredTab = slot === "bass" ? rootTab : (slot === "altBass" ? altTab : slot);
            const sIdx = resolveSoundingTabString(seg.shape, desiredTab);
            const fret = seg.shape.fretsTab[sIdx];
            const finger = fret === 0 ? 0 : Math.max(1, Math.min(4, seg.shape.fingersTab[sIdx] || 1));
            const strMeta = GUITAR_STRINGS[sIdx];
            const fStyle = getGuitarFingerStyle(finger);

            notes.push({
                pitch: strMeta.openMidi + fret,
                time: round4(mStart + beatOffset * beatSec),
                duration: round4(Math.max(MIN_DUR, durBeats * beatSec - ARTICULATION_GAP)),
                string: sIdx,
                stringName: strMeta.name,
                fret,
                finger,
                fingerLabel: fStyle.diagramLabel,
                fingerColor: fStyle.primary,
                lane: "melody",
                hand: "right",
                clef: "treble",
                chordSymbol: seg.symbol,
                playStyle: "arpeggio",
                isChordNote: false
            });
        };

        if (isLast) {
            // Final cadence pinch + ring
            pickNote(0, beatsPerMeasure, "bass");
            pickNote(0, beatsPerMeasure, topTarget);
            continue;
        }

        // Classic 8-step Travis pattern in 4/4:
        // Beat 0: Thumb(bass) + Finger(top) pinch; 0.5: G3; 1: Thumb(altBass); 1.5: E4/B3;
        // Beat 2: Thumb(bass); 2.5: G3; 3: Thumb(altBass); 3.5: topTarget
        pickNote(0, 1.0, "bass");
        pickNote(0, 1.0, topTarget);
        pickNote(0.5, 0.5, 2);
        pickNote(1.0, 1.0, "altBass");
        pickNote(1.5, 0.5, topTarget === 1 ? 0 : 1);
        pickNote(2.0, 1.0, "bass");
        pickNote(2.5, 0.5, 2);
        pickNote(3.0, 1.0, "altBass");
        pickNote(3.5, 0.5, topTarget);
    }

    return notes.sort((a, b) => (a.time - b.time) || (b.string - a.string));
}

function resolveChordSymbolAtBarBeat(chords, bar, beat, beatsPerMeasure) {
    if (!Array.isArray(chords) || bar < 0 || bar >= chords.length) return null;
    const segs = parseGuitarChordBar(chords[bar]);
    if (segs.length === 0) return null;
    const frac = beat / beatsPerMeasure;
    for (let s = 0; s < segs.length; s++) {
        if (frac >= segs[s].startFraction - 1e-4 && frac < segs[s].endFraction - 1e-4) {
            return segs[s].symbol;
        }
    }
    return segs[0].symbol;
}

/**
 * Converts compact explicit tab events `[[bar, beat, durBeats, tabString, fret, finger?], ...]`
 * into verified 6-string guitar notes (`0=E4 .. 5=E2`, `playStyle: "melody" | "arpeggio"`).
 */
function buildExplicitTabNotes(events, bpm, beatsPerMeasure, lane = "melody", options = {}) {
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const hand = lane === "chords" ? "left" : "right";
    const clef = hand === "left" ? "bass" : "treble";
    const playStyle = options.playStyle === "arpeggio" ? "arpeggio" : "melody";
    const chords = options.chords || null;

    return events.map(([bar, beat, durBeats, sIdx, fret, explicitFinger]) => {
        const strMeta = GUITAR_STRINGS[sIdx];
        const clampedFret = Math.max(0, Math.min(GUITAR_MAX_FRET, fret));
        let finger;
        if (clampedFret === 0) {
            finger = 0;
        } else if (Number.isInteger(explicitFinger) && explicitFinger >= 1 && explicitFinger <= 4) {
            finger = explicitFinger;
        } else if (clampedFret <= 4) {
            finger = clampedFret;
        } else {
            finger = Math.min(4, Math.max(1, ((clampedFret - 5) % 4) + 1));
        }
        const fStyle = getGuitarFingerStyle(finger);
        const noteObj = {
            pitch: strMeta.openMidi + clampedFret,
            time: round4(bar * measureSec + beat * beatSec),
            duration: round4(Math.max(MIN_DUR, durBeats * beatSec - ARTICULATION_GAP)),
            string: sIdx,
            stringName: strMeta.name,
            fret: clampedFret,
            finger,
            fingerLabel: fStyle.diagramLabel,
            fingerColor: fStyle.primary,
            lane,
            hand,
            clef,
            playStyle,
            isChordNote: false
        };
        const sym = resolveChordSymbolAtBarBeat(chords, bar, beat, beatsPerMeasure);
        if (sym) noteObj.chordSymbol = sym;
        return noteObj;
    });
}

/**
 * Converts compact pitch events `[[bar, beat, durBeats, midi], ...]` into 6-string Viterbi-solved guitar notes.
 */
function buildPitchMelodyNotes(events, bpm, beatsPerMeasure, solverOpts = {}) {
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const playStyle = solverOpts.playStyle === "arpeggio" ? "arpeggio" : "melody";
    const chords = solverOpts.chords || null;
    const raw = events.map(([bar, beat, durBeats, pitch]) => {
        const item = {
            pitch,
            time: round4(bar * measureSec + beat * beatSec),
            duration: round4(Math.max(MIN_DUR, durBeats * beatSec - ARTICULATION_GAP)),
            playStyle
        };
        const sym = resolveChordSymbolAtBarBeat(chords, bar, beat, beatsPerMeasure);
        if (sym) item.chordSymbol = sym;
        return item;
    });
    return arrangeMelodyNotes(raw, {
        autoOctaveShift: false,
        lane: "melody",
        hand: "right",
        playStyle,
        ...solverOpts
    });
}

/**
 * Helper to lay a bar-by-bar array of `[beat, dur, ...]` motifs across consecutive measures.
 */
function barMap(perBarEvents) {
    const out = [];
    for (let bar = 0; bar < perBarEvents.length; bar++) {
        const list = perBarEvents[bar];
        for (let i = 0; i < list.length; i++) {
            out.push([bar, ...list[i]]);
        }
    }
    return out;
}

/**
 * Builds one complete 3-part Acoustic Guitar Lesson (`Part 1: solo`, `Part 2: chords`, `Part 3: combined`).
 */
function createGuitarLesson(cfg) {
    const {
        level,
        order,
        title,
        description,
        modeFocus = "both",
        skills,
        keySignature,
        bpm,
        beatsPerMeasure = 4,
        timeSignature = [4, 4],
        backingStyle,
        chords,
        p1Title,
        p1Subtitle,
        p2Title,
        p2Subtitle,
        p3Title,
        p3Subtitle,
        soloPlayStyle = "melody",
        strumPattern,
        combinedStrumPattern,
        buildSoloNotes,
        buildCombinedMelodyNotes,
        xpBase
    } = cfg;

    if (!VALID_BACKING_STYLES.has(backingStyle)) {
        throw new Error(`Invalid backingStyle "${backingStyle}" in gtr_l${level}_lesson_${order}`);
    }

    const lessonId = `gtr_l${level}_lesson_${order}`;
    const artist = `Guitar Conservatory Level ${level} · Lesson ${order}`;
    const p1Bpm = bpm;
    const p2Bpm = bpm;
    const p3Bpm = Math.min(124, bpm + 2);
    const p2PatternKey = strumPattern || "half_44";
    const p3PatternKey = combinedStrumPattern || p2PatternKey;
    const p2PatternMeta = getGuitarStrumPatternMeta(p2PatternKey);
    const p3PatternMeta = getGuitarStrumPatternMeta(p3PatternKey);

    const p1Notes = buildSoloNotes(p1Bpm, beatsPerMeasure, chords);
    const p2Notes = buildStrumNotes(chords, p2Bpm, beatsPerMeasure, p2PatternKey, { cadenceWholeLastBar: true });

    const p3Mel = (buildCombinedMelodyNotes || buildSoloNotes)(p3Bpm, beatsPerMeasure, chords);
    const p3Chd = buildStrumNotes(
        chords,
        p3Bpm,
        beatsPerMeasure,
        p3PatternKey,
        { cadenceWholeLastBar: true }
    );
    const p3Resolved = resolveSimultaneousCollisions(p3Mel, p3Chd, {
        omitMelodyOnStrumBeat: true,
        clampStrumDurations: true
    });

    const p1Id = `gtr_l${level}_${order}_p1`;
    const p2Id = `gtr_l${level}_${order}_p2`;
    const p3Id = `gtr_l${level}_${order}_p3`;

    const makeSong = (songId, songTitle, songBpm, notes, songPlayStyle, songStrumPattern) => ({
        id: songId,
        title: songTitle,
        artist,
        instrument: "guitar",
        tuning: GUITAR_STANDARD_TUNING,
        maxFret: GUITAR_MAX_FRET,
        bpm: songBpm,
        beatsPerMeasure,
        timeSignature: [...timeSignature],
        keySignature,
        backingStyle,
        playStyle: songPlayStyle,
        strumPattern: songStrumPattern,
        chords: [...chords],
        notes
    });

    return {
        id: lessonId,
        level,
        order,
        instrument: "guitar",
        title,
        description,
        modeFocus,
        skills,
        strumPattern: p2PatternMeta,
        parts: [
            {
                id: p1Id,
                lessonId,
                level,
                partNumber: 1,
                instrument: "guitar",
                title: p1Title,
                subtitle: p1Subtitle,
                partType: "solo",
                playStyle: soloPlayStyle,
                strumPattern: null,
                targetHands: { left: false, right: true },
                xpReward: Math.min(200, xpBase),
                song: makeSong(`gtr_curr_l${level}_${order}_p1`, p1Title, p1Bpm, p1Notes, soloPlayStyle, null)
            },
            {
                id: p2Id,
                lessonId,
                level,
                partNumber: 2,
                instrument: "guitar",
                title: p2Title,
                subtitle: p2Subtitle,
                partType: "chords",
                playStyle: "strum",
                strumPattern: p2PatternMeta,
                targetHands: { left: true, right: false },
                xpReward: Math.min(200, xpBase + 5),
                song: makeSong(`gtr_curr_l${level}_${order}_p2`, p2Title, p2Bpm, p2Notes, "strum", p2PatternMeta)
            },
            {
                id: p3Id,
                lessonId,
                level,
                partNumber: 3,
                instrument: "guitar",
                title: p3Title,
                subtitle: p3Subtitle,
                partType: "combined",
                playStyle: "combined",
                strumPattern: p3PatternMeta,
                targetHands: { left: true, right: true },
                xpReward: Math.min(200, xpBase + 15),
                song: makeSong(`gtr_curr_l${level}_${order}_p3`, p3Title, p3Bpm, p3Resolved.notes, "combined", p3PatternMeta)
            }
        ]
    };
}

// ============================================================================
// LEVELS 1–9 CONSERVATORY SYLLABUS (36 LESSONS · 108 PLAYABLE GUITAR PARTS)
// ============================================================================

const RAW_GUITAR_CURRICULUM = [
    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 1: Open Strings (E2–E4) & First 2-Finger Shapes (Em, Asus2, Em7, G6)
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 1,
        id: "gtr_level_1",
        instrument: "guitar",
        title: "Open Strings & First 2-Finger Shapes",
        subtitle: "Explore all six steel strings (E2–A2–D3–G3–B3–E4), steady 4/4 rhythm, and effortless 2-finger Em, Em7, Asus2, and G6 chords",
        focusTags: ["Open E2–E4", "2-Finger Em & Asus2", "Em7 · G6", "Whole & Half Strums"],
        lessons: [
            createGuitarLesson({
                level: 1, order: 1, xpBase: 50,
                title: "Meet the Six Steel Strings (E2–E4)",
                description: "Pluck each open steel string from warm wound E2 to bright plain E4 in steady rhythm and feel your first 6-string Em resonance.",
                modeFocus: "solo",
                skills: ["E2–A2–D3–G3–B3–E4 Geography", "Open-String Plucking", "Whole-Note Em & Em7 Strums"],
                keySignature: "Em", bpm: 62, backingStyle: "warm_pad",
                chords: ["Em", "Em", "Em7", "Em7", "Em", "Em", "Em7", "Em"],
                strumPattern: "whole_44", combinedStrumPattern: "whole_44",
                p1Title: "Open Bass-to-Treble Pulse", p1Subtitle: "Relaxed quarter & half plucks ascending from E2 (6th) to E4 (1st)",
                p2Title: "Whole-Note Em & Em7 Strums", p2Subtitle: "Lush 6-string down-strums transitioning effortlessly between Em and 1-finger Em7",
                p3Title: "First 6-String Acoustic Resonance", p3Subtitle: "Pair open-string resonance with whole-note Em and Em7 chords",
                buildSoloNotes: (bpm, bpmM) => buildExplicitTabNotes(barMap([
                    [[0, 1, 5, 0], [1, 1, 4, 0], [2, 1, 3, 0], [3, 1, 2, 0]],
                    [[0, 1, 1, 0], [1, 1, 0, 0], [2, 2, 2, 0]],
                    [[0, 1, 5, 0], [1, 1, 3, 0], [2, 1, 2, 0], [3, 1, 1, 0]],
                    [[0, 2, 0, 0], [2, 2, 3, 0]],
                    [[0, 1, 5, 0], [1, 1, 2, 0], [2, 1, 1, 0], [3, 1, 0, 0]],
                    [[0, 1, 1, 0], [1, 1, 2, 0], [2, 2, 3, 0]],
                    [[0, 1, 4, 0], [1, 1, 3, 0], [2, 1, 2, 0], [3, 1, 1, 0]],
                    [[0, 2, 0, 0], [2, 2, 5, 0]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 1, order: 2, xpBase: 55,
                title: "Open-String Fingerstyle Arpeggios",
                description: "Roll smoothly across open E2–G3–B3–E4 like an acoustic ballad intro while shifting your two middle fingers straight down from Em to Asus2!",
                modeFocus: "both",
                skills: ["Open E2–G3–B3–E4 Arpeggio", "Em ↔ Asus2 2-Finger Shift", "Half-Note Down Strums"],
                keySignature: "Em", bpm: 68, backingStyle: "classical_strings",
                chords: ["Em", "Em", "Asus2", "Asus2", "Em", "Asus2", "Em", "Em"],
                soloPlayStyle: "arpeggio",
                strumPattern: "half_44", combinedStrumPattern: "whole_44",
                p1Title: "Classic E2–G3–B3–E4 Open Arpeggio", p1Subtitle: "Let every open string ring smoothly in harp-like acoustic motion",
                p2Title: "Half-Note Em ↔ Asus2 Strums", p2Subtitle: "Move Middle & Ring together one string set for clean 6-string to 5-string changes",
                p3Title: "Quiet Dusk Fingerstyle", p3Subtitle: "Combine ringing open arpeggios with warm Em and Asus2 chord swells",
                buildSoloNotes: (bpm, bpmM, ch) => buildExplicitTabNotes(barMap([
                    [[0, 1, 5, 0], [1, 1, 2, 0], [2, 1, 1, 0], [3, 1, 0, 0]],
                    [[0, 1, 1, 0], [1, 1, 2, 0], [2, 2, 5, 0]],
                    [[0, 1, 4, 0], [1, 1, 3, 2, 2], [2, 1, 1, 0], [3, 1, 0, 0]],
                    [[0, 1, 1, 0], [1, 1, 2, 2, 3], [2, 2, 4, 0]],
                    [[0, 1, 5, 0], [1, 1, 2, 0], [2, 1, 1, 0], [3, 1, 0, 0]],
                    [[0, 1, 4, 0], [1, 1, 1, 0], [2, 1, 0, 0], [3, 1, 1, 0]],
                    [[0, 1, 5, 0], [1, 1, 3, 2, 3], [2, 1, 2, 0], [3, 1, 1, 0]],
                    [[0, 2, 0, 0], [2, 2, 5, 0]]
                ]), bpm, bpmM, "melody", { playStyle: "arpeggio", chords: ch })
            }),
            createGuitarLesson({
                level: 1, order: 3, xpBase: 60,
                title: "2-Finger Pivots: Em, Asus2 & G6",
                description: "Unlock bright 2-finger G6 (320000) alongside Em and Asus2, and pick a crisp treble-string melody across frets 0–3.",
                modeFocus: "chords",
                skills: ["2-Finger G6 (320000)", "Treble Frets 0–3 Picking", "Quarter-Note Down Strums"],
                keySignature: "G", bpm: 72, backingStyle: "acoustic_pop",
                chords: ["G6", "G6", "Em", "Em", "Asus2", "Asus2", "G6", "G6"],
                strumPattern: "quarter_44", combinedStrumPattern: "half_44",
                p1Title: "Treble String Walking Melody (G3–E4)", p1Subtitle: "Clean frets 0, 2, and 3 on the top three strings",
                p2Title: "Steady Quarter-Note Down-Strums", p2Subtitle: "Even 4-beat acoustic pulse across G6, Em, and Asus2",
                p3Title: "Campfire Morning Groove", p3Subtitle: "Unite singing treble lines with relaxed 2-finger chord changes",
                buildSoloNotes: (bpm, bpmM) => buildExplicitTabNotes(barMap([
                    [[0, 1, 2, 0], [1, 1, 2, 2, 2], [2, 1, 1, 0], [3, 1, 1, 3, 3]],
                    [[0, 2, 0, 0], [2, 2, 1, 0]],
                    [[0, 1, 0, 0], [1, 1, 1, 3, 3], [2, 1, 1, 0], [3, 1, 2, 0]],
                    [[0, 2, 2, 2, 2], [2, 2, 1, 0]],
                    [[0, 1, 2, 2, 2], [1, 1, 1, 0], [2, 1, 0, 0], [3, 1, 1, 0]],
                    [[0, 1, 2, 2, 2], [1, 1, 2, 0], [2, 2, 2, 2, 2]],
                    [[0, 1, 1, 0], [1, 1, 1, 3, 3], [2, 1, 0, 3, 3], [3, 1, 0, 0]],
                    [[0, 4, 2, 0]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 1, order: 4, xpBase: 65,
                title: "Level 1 Showcase: Six-String Sunrise",
                description: "Bring together all six strings, fret 0–3 melodic picking, and confident 2-finger Em, G6, and Asus2 strums.",
                modeFocus: "both",
                skills: ["Em · G6 · Asus2 Fluency", "Open + Fret 2–3 Melody", "Level 1 Acoustic Performance"],
                keySignature: "Em", bpm: 76, backingStyle: "acoustic_pop",
                chords: ["Em", "G6", "Asus2", "Em", "Em", "G6", "Asus2", "Em"],
                strumPattern: "quarter_44", combinedStrumPattern: "half_44",
                p1Title: "Open & 2nd-Fret Singing Line", p1Subtitle: "Warm E-minor acoustic melody using open strings and frets 2–3",
                p2Title: "Smooth 2-Finger Chord Changes", p2Subtitle: "Zero-pause transitions cycling Em → G6 → Asus2 → Em",
                p3Title: "Level 1 Acoustic Finale", p3Subtitle: "Complete Level 1 six-string chord-melody performance",
                buildSoloNotes: (bpm, bpmM) => buildExplicitTabNotes(barMap([
                    [[0, 1, 5, 0], [1, 1, 2, 0], [2, 1, 1, 0], [3, 1, 0, 0]],
                    [[0, 1, 0, 3, 3], [1, 1, 0, 2, 2], [2, 2, 0, 0]],
                    [[0, 1, 1, 0], [1, 1, 2, 2, 2], [2, 1, 1, 0], [3, 1, 0, 0]],
                    [[0, 2, 1, 0], [2, 2, 2, 0]],
                    [[0, 1, 3, 2, 2], [1, 1, 2, 0], [2, 1, 1, 0], [3, 1, 0, 3, 3]],
                    [[0, 1, 0, 2, 2], [1, 1, 0, 0], [2, 2, 1, 3, 3]],
                    [[0, 1, 1, 0], [1, 1, 2, 2, 2], [2, 1, 2, 0], [3, 1, 3, 2, 2]],
                    [[0, 4, 0, 0]]
                ]), bpm, bpmM)
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 2: Cowboy Chords & 4/5/6-String Muted-Bass Discipline
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 2,
        id: "gtr_level_2",
        instrument: "guitar",
        title: "Cowboy Chords & Muted-Bass Discipline",
        subtitle: "Master open E, Am, A, D, Dm, C, and G Major while locking in crisp 4-string, 5-string, and 6-string bass accuracy",
        focusTags: ["4/5/6-String Discipline", "E · Am · A · D · Dm", "C & G Major", "Folk D–D–DU Strum"],
        lessons: [
            createGuitarLesson({
                level: 2, order: 1, xpBase: 65,
                title: "6-String Power vs. 5-String Control (E, Am, A)",
                description: "Notice how E Major (022100) and A Minor (x02210) share the exact same finger shape shifted by one string—mute Low E on Am!",
                modeFocus: "both",
                skills: ["E ↔ Am Identical Shape Shift", "5-String Am (X Low E)", "1st-Position A Natural Minor"],
                keySignature: "Am", bpm: 74, backingStyle: "acoustic_pop",
                chords: ["Am", "Am", "E", "E", "Am", "E", "Am", "Am"],
                strumPattern: "half_44", combinedStrumPattern: "half_44",
                p1Title: "First-Position A Natural Minor Motif", p1Subtitle: "Stepwise A-minor melody spanning A2 to E4 across frets 0–3",
                p2Title: "5-String Am (X Low E) ↔ 6-String E", p2Subtitle: "Clean pick aim separating 5-string Am from full 6-string E Major",
                p3Title: "Midnight Ember Groove", p3Subtitle: "Pair soulful A-minor picking with resonant Am and E strums",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 57], [1, 1, 59], [2, 1, 60], [3, 1, 64]],
                    [[0, 1, 62], [1, 1, 60], [2, 2, 57]],
                    [[0, 1, 56], [1, 1, 59], [2, 1, 64], [3, 1, 59]],
                    [[0, 2, 56], [2, 2, 52]],
                    [[0, 1, 57], [1, 1, 60], [2, 1, 64], [3, 1, 60]],
                    [[0, 1, 59], [1, 1, 56], [2, 2, 52]],
                    [[0, 1, 57], [1, 1, 59], [2, 1, 60], [3, 1, 59]],
                    [[0, 4, 57]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 2, order: 2, xpBase: 70,
                title: "4-String Treble Discipline (D & Dm)",
                description: "Start your strum crisply on the 4th (D) string for crystal-clear D (xx0232) and Dm (xx0231), keeping E2 and A2 completely silent.",
                modeFocus: "both",
                skills: ["4-String D (xx0232)", "Muted E2 & A2 Aim", "D Major First-Position Scale"],
                keySignature: "D", bpm: 78, backingStyle: "warm_pad",
                chords: ["D", "D", "A", "A", "D", "G", "A", "D"],
                strumPattern: "quarter_44", combinedStrumPattern: "half_44",
                p1Title: "D Major First-Position Scale (D3–F#4)", p1Subtitle: "Bright D Major melodic steps with F# and C# clarity",
                p2Title: "4-String D ↔ 5-String A ↔ 6-String G", p2Subtitle: "Master exact strum start strings: D3 (4-str), A2 (5-str), E2 (6-str)",
                p3Title: "Golden Meadow Folk", p3Subtitle: "Combine bright D-major picking with disciplined 4/5/6-string strums",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 50], [1, 1, 52], [2, 1, 54], [3, 1, 57]],
                    [[0, 1, 59], [1, 1, 61], [2, 2, 62]],
                    [[0, 1, 64], [1, 1, 61], [2, 1, 57], [3, 1, 52]],
                    [[0, 2, 57], [2, 2, 61]],
                    [[0, 1, 62], [1, 1, 64], [2, 1, 66], [3, 1, 62]],
                    [[0, 1, 67], [1, 1, 62], [2, 2, 59]],
                    [[0, 1, 61], [1, 1, 64], [2, 1, 61], [3, 1, 57]],
                    [[0, 4, 62]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 2, order: 3, xpBase: 75,
                title: "Open C & G Major + Folk D–D–DU Strum",
                description: "Arch your fingers cleanly over open strings for 5-string C (x32010) and full 6-string G (320003) with a breezy D–D–D–DU groove.",
                modeFocus: "chords",
                skills: ["Open C (x32010) Arch", "6-String G (320003)", "Folk D–D–D–DU Up-Strum"],
                keySignature: "C", bpm: 82, backingStyle: "acoustic_pop",
                chords: ["C", "C", "G", "G", "Am", "Am", "G", "C"],
                strumPattern: "folk_du_44", combinedStrumPattern: "half_44",
                p1Title: "C Major Scale (C3–E4 Across 4 Strings)", p1Subtitle: "Open-position C Major melody bridging A2, D3, G3, B3, and E4",
                p2Title: "5-String C & 6-String G Folk Strum", p2Subtitle: "Relaxed wrist D–D–D–DU groove on C, G, and Am",
                p3Title: "Riverbend Road", p3Subtitle: "Sing the C-Major folk melody between steady half-note acoustic strums",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 48], [1, 1, 50], [2, 1, 52], [3, 1, 55]],
                    [[0, 1, 57], [1, 1, 59], [2, 2, 60]],
                    [[0, 1, 62], [1, 1, 59], [2, 1, 55], [3, 1, 59]],
                    [[0, 2, 62], [2, 2, 55]],
                    [[0, 1, 60], [1, 1, 64], [2, 1, 60], [3, 1, 57]],
                    [[0, 1, 60], [1, 1, 57], [2, 2, 52]],
                    [[0, 1, 55], [1, 1, 59], [2, 1, 62], [3, 1, 59]],
                    [[0, 4, 60]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 2, order: 4, xpBase: 80,
                title: "Level 2 Showcase: Full Cowboy Chord Medley",
                description: "Chain C (5-str), G (6-str), Am (5-str), and Dm (4-str) with zero hesitation and sing an expressive open-position acoustic lead.",
                modeFocus: "both",
                skills: ["4/5/6-String Muted-Bass Mastery", "Open Dm (xx0231)", "Split-Bar Am → G Change"],
                keySignature: "C", bpm: 88, backingStyle: "acoustic_pop",
                chords: ["C", "G", "Am", "Dm", "C", "G", "Am → G", "C"],
                strumPattern: "eighth_du_44", combinedStrumPattern: "half_44",
                p1Title: "Lyrical C-Major Acoustic Lead", p1Subtitle: "Memorable folk-pop melody weaving across C, G, Am, and Dm",
                p2Title: "4/5/6-String 8th Down-Up Discipline", p2Subtitle: "Continuous D–U–D–U–D–U–D–U bass-string accuracy across C, G, Am, and Dm",
                p3Title: "Level 2 Acoustic Capstone", p3Subtitle: "Full Level 2 chord-melody performance",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 52], [1, 1, 55], [2, 1, 60], [3, 1, 64]],
                    [[0, 1, 62], [1, 1, 59], [2, 2, 55]],
                    [[0, 1, 57], [1, 1, 60], [2, 1, 64], [3, 1, 60]],
                    [[0, 1, 62], [1, 1, 65], [2, 2, 62]],
                    [[0, 1, 64], [1, 1, 67], [2, 1, 64], [3, 1, 60]],
                    [[0, 1, 62], [1, 1, 59], [2, 2, 55]],
                    [[0, 1, 57], [1, 1, 60], [2, 1, 59], [3, 1, 62]],
                    [[0, 4, 60]]
                ]), bpm, bpmM)
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 3: Campfire Strumming Grooves, Anchor Pivots & 3/4 Waltz
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 3,
        id: "gtr_level_3",
        instrument: "guitar",
        title: "Campfire Strumming Grooves, Anchor Pivots & 3/4 Waltz",
        subtitle: "Lock in the iconic syncopated Campfire Strum (D–DU–UDU), ring-finger anchor pivots (G–Cadd9–D), 3/4 acoustic waltz, and easy Fmaj7",
        focusTags: ["Campfire Strum (D–DU–UDU)", "G ↔ Cadd9 Anchor", "3/4 Waltz & Dsus2/4", "4-String Fmaj7"],
        lessons: [
            createGuitarLesson({
                level: 3, order: 1, xpBase: 80,
                title: "The Campfire Strum (D–DU–UDU)",
                description: "Keep your strumming wrist moving like a steady 8th-note pendulum while ghosting beat 3's down-stroke for the classic acoustic groove!",
                modeFocus: "chords",
                skills: ["Syncopated D–DU–UDU Groove", "Pendulum Right Wrist", "G–D–Em–C Four-Chord Axis"],
                keySignature: "G", bpm: 84, backingStyle: "acoustic_pop",
                chords: ["G", "D", "Em", "C", "G", "D", "C", "G"],
                strumPattern: "campfire_44", combinedStrumPattern: "campfire_44",
                p1Title: "G Major Folk Melody (G3–G4)", p1Subtitle: "Beat-anchored folk-pop melody with lively 8th-note motion over G–D–Em–C",
                p2Title: "Syncopated Acoustic Campfire Groove", p2Subtitle: "Authentic D–DU–UDU acoustic strumming across G, D, Em, and C",
                p3Title: "Four-Chord Anthem", p3Subtitle: "Combine singing G-Major lines with full Campfire Strum momentum",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 55], [1, 0.5, 57], [1.5, 0.5, 59], [2, 1, 62], [3, 1, 67]],
                    [[0, 1, 66], [1, 0.5, 64], [1.5, 0.5, 62], [2, 2, 57]],
                    [[0, 1, 59], [1, 0.5, 62], [1.5, 0.5, 64], [2, 1, 62], [3, 1, 59]],
                    [[0, 1, 60], [1, 0.5, 62], [1.5, 0.5, 64], [2, 2, 60]],
                    [[0, 1, 55], [1, 1, 59], [2, 1, 62], [3, 1, 67]],
                    [[0, 1, 66], [1, 0.5, 67], [1.5, 0.5, 64], [2, 2, 62]],
                    [[0, 1, 64], [1, 1, 60], [2, 1, 59], [3, 1, 57]],
                    [[0, 4, 55]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 3, order: 2, xpBase: 85,
                title: "Anchor-Finger Pivots (G, Cadd9, Em7, D)",
                description: "Glue your Ring finger onto B-string fret 3 as a rock-solid anchor while Index & Middle hop effortlessly across G, Cadd9, Em7, and D!",
                modeFocus: "chords",
                skills: ["Ring-Finger B3 Fret-3 Anchor", "Cadd9 (x32033) Shimmer", "Unplugged Acoustic Pop"],
                keySignature: "G", bpm: 90, backingStyle: "acoustic_pop",
                chords: ["G", "Cadd9", "Em7", "D", "G", "Cadd9", "D", "G"],
                soloPlayStyle: "arpeggio",
                strumPattern: "folk_pop_44", combinedStrumPattern: "half_44",
                p1Title: "Ring-Finger Anchor Melodic Arpeggio", p1Subtitle: "Shimmering broken-chord arpeggio highlighting the common D4 pedal tone",
                p2Title: "Seamless G ↔ Cadd9 ↔ D Folk-Pop Strums", p2Subtitle: "Zero-lift anchor pivots with crisp D – D U D – D U acoustic-pop strumming",
                p3Title: "Modern Acoustic Unplugged", p3Subtitle: "Full unplugged chord-melody groove in G Major",
                buildSoloNotes: (bpm, bpmM, ch) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 59], [1, 1, 62], [2, 1, 67], [3, 1, 62]],
                    [[0, 1, 64], [1, 1, 62], [2, 1, 67], [3, 1, 62]],
                    [[0, 1, 59], [1, 1, 62], [2, 1, 64], [3, 1, 62]],
                    [[0, 1, 66], [1, 1, 62], [2, 2, 57]],
                    [[0, 1, 55], [1, 1, 59], [2, 1, 62], [3, 1, 67]],
                    [[0, 1, 64], [1, 1, 67], [2, 2, 62]],
                    [[0, 1, 66], [1, 1, 64], [2, 1, 62], [3, 1, 66]],
                    [[0, 4, 67]]
                ]), bpm, bpmM, { playStyle: "arpeggio", chords: ch })
            }),
            createGuitarLesson({
                level: 3, order: 3, xpBase: 90,
                title: "Acoustic 3/4 Waltz & Dsus2/Dsus4 Colors",
                description: "Sway in warm 3/4 time and decorate D Major simply by lifting Middle (Dsus2) or adding Pinky on E4 fret 3 (Dsus4)!",
                modeFocus: "both",
                skills: ["3/4 Acoustic Waltz Feel", "Dsus2 (xx0230) & Dsus4 (xx0233)", "Pinky Ornamentation"],
                keySignature: "D", bpm: 88, beatsPerMeasure: 3, timeSignature: [3, 4],
                backingStyle: "waltz_chamber",
                chords: ["D", "Dsus4", "G", "A", "D", "Dsus2", "A", "D"],
                strumPattern: "waltz_34", combinedStrumPattern: "waltz_gentle_34",
                p1Title: "Flowing 3/4 Treble Waltz Theme", p1Subtitle: "Cantabile 3/4 melody outlining D, Dsus4, Dsus2, and G",
                p2Title: "Suspended-Chord 3/4 Acoustic Strums", p2Subtitle: "Graceful D–D–U waltz pulse with shimmering sus ornaments",
                p3Title: "Highland Cedar Waltz", p3Subtitle: "Full 3/4 acoustic waltz chord-melody",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 62], [1, 1, 66], [2, 1, 62]],
                    [[0, 2, 67], [2, 1, 66]],
                    [[0, 1, 67], [1, 1, 62], [2, 1, 59]],
                    [[0, 2, 64], [2, 1, 61]],
                    [[0, 1, 62], [1, 1, 66], [2, 1, 69]],
                    [[0, 2, 64], [2, 1, 62]],
                    [[0, 1, 61], [1, 1, 64], [2, 1, 61]],
                    [[0, 3, 62]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 3, order: 4, xpBase: 95,
                title: "Level 3 Showcase: Easy Fmaj7 Bridge & Syncopation",
                description: "Unlock the lush 4-string open Fmaj7 (xx3210)—the acoustic bridge to full F barre—over an energetic syncopated Campfire groove!",
                modeFocus: "both",
                skills: ["4-String Fmaj7 (xx3210)", "Syncopated 8th-Note Lead", "Level 3 Campfire Fluency"],
                keySignature: "C", bpm: 96, backingStyle: "acoustic_pop",
                chords: ["C", "G", "Am", "Fmaj7", "C", "G", "Fmaj7 → G", "C"],
                strumPattern: "campfire_44", combinedStrumPattern: "campfire_44",
                p1Title: "Lively 8th-Note Acoustic Lead", p1Subtitle: "Beat-anchored 8th-note phrasing spanning C3 to G4",
                p2Title: "4-String Fmaj7 Campfire Groove", p2Subtitle: "Clean C → G → Am → Fmaj7 switches at brisk campfire tempo",
                p3Title: "Level 3 Campfire Finale", p3Subtitle: "Complete Level 3 acoustic chord-melody showcase",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 60], [1, 0.5, 62], [1.5, 0.5, 64], [2, 1, 67], [3, 0.5, 64], [3.5, 0.5, 60]],
                    [[0, 1, 62], [1, 0.5, 60], [1.5, 0.5, 59], [2, 2, 55]],
                    [[0, 1, 57], [1, 0.5, 60], [1.5, 0.5, 64], [2, 1, 62], [3, 1, 60]],
                    [[0, 1, 64], [1, 0.5, 62], [1.5, 0.5, 60], [2, 2, 57]],
                    [[0, 1, 60], [1, 0.5, 62], [1.5, 0.5, 64], [2, 1, 67], [3, 1, 64]],
                    [[0, 1, 62], [1, 1, 67], [2, 2, 62]],
                    [[0, 1, 64], [1, 1, 60], [2, 1, 59], [3, 1, 62]],
                    [[0, 4, 60]]
                ]), bpm, bpmM)
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 4: Alternating Bass Boom-Chuck, Dominant 7ths & Minor Keys
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 4,
        id: "gtr_level_4",
        instrument: "guitar",
        title: "Boom-Chuck Bass-Strum, Dominant 7ths & Minor Storytelling",
        subtitle: "Command country/folk alternating-bass boom-chuck, bluesy B7/E7/A7/D7 dominants, 6/8 arpeggiated ballads, and expressive minor storytelling",
        focusTags: ["Boom-Chuck Bass", "B7 · E7 · A7 · D7", "6/8 Acoustic Ballad", "Minor Storytelling"],
        lessons: [
            createGuitarLesson({
                level: 4, order: 1, xpBase: 95,
                title: "Alternating-Bass Boom-Chuck (G, C, D)",
                description: "Strike a punchy single wound bass note on beats 1 & 3 and answer with crisp treble strums on beats 2 & 4—the heartbeat of acoustic folk & country!",
                modeFocus: "chords",
                skills: ["Root–5th Bass Alternation", "Boom-Chuck Pick Aim", "Wound-String Bass Walks"],
                keySignature: "G", bpm: 92, backingStyle: "acoustic_pop",
                chords: ["G", "G", "C", "C", "D", "D", "G", "G"],
                strumPattern: "boom_chuck_44", combinedStrumPattern: "boom_chuck_44",
                p1Title: "Alternating Wound-Bass Walks (G2–D3, C3–G3)", p1Subtitle: "Resonant acoustic bass walks connecting G, C, and D chords",
                p2Title: "Country/Folk Bass-Strum Boom-Chuck", p2Subtitle: "Punchy single-bass + treble-chord boom-chuck across G, C, and D",
                p3Title: "Front-Porch Bluegrass", p3Subtitle: "Lock in bass walks and boom-chuck rhythm together",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 43], [1, 1, 50], [2, 1, 55], [3, 1, 59]],
                    [[0, 1, 62], [1, 1, 59], [2, 1, 55], [3, 1, 47]],
                    [[0, 1, 48], [1, 1, 52], [2, 1, 55], [3, 1, 60]],
                    [[0, 1, 64], [1, 1, 60], [2, 1, 55], [3, 1, 52]],
                    [[0, 1, 50], [1, 1, 54], [2, 1, 57], [3, 1, 62]],
                    [[0, 1, 66], [1, 1, 62], [2, 1, 57], [3, 1, 54]],
                    [[0, 1, 55], [1, 1, 59], [2, 1, 62], [3, 1, 67]],
                    [[0, 2, 62], [2, 2, 55]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 4, order: 2, xpBase: 100,
                title: "Dominant 7th Tension (E7, A7, D7, B7)",
                description: "Master the iconic 4-finger open B7 (x21202) alongside E7 and A7 to unlock classic acoustic blues, folk, and rock-and-roll turnarounds!",
                modeFocus: "chords",
                skills: ["Open B7 (x21202) Shape", "E7 & A7 Dominant Pull", "E Mixolydian Blues Riff"],
                keySignature: "E", bpm: 88, backingStyle: "jazz_brushes",
                chords: ["E", "A7", "E", "B7", "A7", "E", "B7", "E"],
                strumPattern: "blues_shuffle_44", combinedStrumPattern: "half_44",
                p1Title: "Blues-Inflected E Mixolydian Riff", p1Subtitle: "Gritty acoustic riff weaving open E2, G#3, D4, and B3",
                p2Title: "Crisp 5-String B7 & E7/A7 Comping", p2Subtitle: "Swinging acoustic shuffle mastering E ↔ A7 ↔ B7 transitions",
                p3Title: "Crossroads Acoustic Shuffle", p3Subtitle: "Combine bluesy E-Mixolydian phrasing with dominant 7th comping",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 52], [1, 0.5, 55], [1.5, 0.5, 56], [2, 1, 59], [3, 1, 64]],
                    [[0, 1, 61], [1, 1, 57], [2, 1, 55], [3, 1, 52]],
                    [[0, 1, 56], [1, 1, 59], [2, 1, 62], [3, 1, 64]],
                    [[0, 1, 66], [1, 1, 63], [2, 2, 59]],
                    [[0, 1, 64], [1, 1, 61], [2, 1, 57], [3, 1, 55]],
                    [[0, 1, 56], [1, 1, 59], [2, 2, 64]],
                    [[0, 1, 63], [1, 1, 59], [2, 1, 57], [3, 1, 54]],
                    [[0, 4, 52]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 4, order: 3, xpBase: 105,
                title: "6/8 Arpeggiated Acoustic Ballad",
                description: "Lean into the romantic 6/8 compound sway (1-2-3, 4-5-6) connecting Em, C, G, D, and B7 with sweeping cross-string acoustic lyricism.",
                modeFocus: "both",
                skills: ["6/8 Compound Ballad Sway", "Em–C–G–D–B7 Tension", "Cross-String Ballad Phrasing"],
                keySignature: "Em", bpm: 68, beatsPerMeasure: 2, timeSignature: [6, 8],
                backingStyle: "warm_pad",
                chords: ["Em", "C", "G", "D", "Em", "C", "B7", "Em"],
                soloPlayStyle: "arpeggio",
                strumPattern: "ballad_68_lilt", combinedStrumPattern: "ballad_68",
                p1Title: "Sweeping 6/8 Cross-String Ballad Arpeggio", p1Subtitle: "Cantabile E-minor arpeggiated ballad soaring across frets 0–5",
                p2Title: "Gentle 6/8 Sway Strums", p2Subtitle: "Warm compound down-up ballad strumming across Em, C, G, D, and B7",
                p3Title: "Rain on the Soundboard", p3Subtitle: "Full 6/8 acoustic ballad chord-melody",
                buildSoloNotes: (bpm, bpmM, ch) => buildPitchMelodyNotes(barMap([
                    [[0, 0.67, 52], [0.67, 0.33, 55], [1, 1, 59]],
                    [[0, 0.67, 60], [0.67, 0.33, 64], [1, 1, 60]],
                    [[0, 0.67, 62], [0.67, 0.33, 67], [1, 1, 62]],
                    [[0, 0.67, 66], [0.67, 0.33, 62], [1, 1, 57]],
                    [[0, 0.67, 59], [0.67, 0.33, 64], [1, 1, 67]],
                    [[0, 0.67, 64], [0.67, 0.33, 60], [1, 1, 55]],
                    [[0, 0.67, 59], [0.67, 0.33, 63], [1, 1, 66]],
                    [[0, 2, 64]]
                ]), bpm, bpmM, { playStyle: "arpeggio", chords: ch })
            }),
            createGuitarLesson({
                level: 4, order: 4, xpBase: 110,
                title: "Level 4 Showcase: Minor-Key Acoustic Balladeer",
                description: "Weave Spanish-tinged Andalusian descent (Am–G–Fmaj7–E7) with dramatic A harmonic-minor G# leading tones and brisk acoustic drive!",
                modeFocus: "both",
                skills: ["Andalusian Am–G–Fmaj7–E7", "A Harmonic Minor (G#)", "Level 4 Minor Groove"],
                keySignature: "Am", bpm: 102, backingStyle: "cinematic_pulse",
                chords: ["Am", "G", "Fmaj7", "E7", "Am", "Dm", "E7", "Am"],
                strumPattern: "folk_pop_44", combinedStrumPattern: "half_44",
                p1Title: "Expressive A Harmonic/Natural Minor Solo", p1Subtitle: "Dramatic minor storytelling melody up to A4 (fret 5)",
                p2Title: "Dynamic Minor Groove (E7 Turnaround)", p2Subtitle: "Driving acoustic comping linking Am, G, Fmaj7, Dm, and E7",
                p3Title: "Level 4 Storytelling Finale", p3Subtitle: "Complete Level 4 minor-key acoustic capstone",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 57], [1, 0.5, 60], [1.5, 0.5, 64], [2, 1, 62], [3, 1, 60]],
                    [[0, 1, 62], [1, 0.5, 60], [1.5, 0.5, 59], [2, 2, 55]],
                    [[0, 1, 57], [1, 0.5, 60], [1.5, 0.5, 64], [2, 1, 60], [3, 1, 57]],
                    [[0, 1, 59], [1, 0.5, 57], [1.5, 0.5, 56], [2, 2, 52]],
                    [[0, 1, 57], [1, 0.5, 60], [1.5, 0.5, 64], [2, 1, 69], [3, 1, 64]],
                    [[0, 1, 65], [1, 1, 62], [2, 2, 57]],
                    [[0, 1, 59], [1, 1, 64], [2, 1, 68], [3, 1, 64]],
                    [[0, 4, 69]]
                ]), bpm, bpmM)
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 5: Fingerpicking Foundations & Travis Picking
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 5,
        id: "gtr_level_5",
        instrument: "guitar",
        title: "Fingerpicking Foundations & Travis Picking",
        subtitle: "Develop independent right-hand p–i–m–a rolling arpeggios, authentic alternating-bass Travis picking, and articulated folk fingerstyle",
        focusTags: ["p–i–m–a Arpeggios", "Travis Picking", "Thumb Independence", "Fingerstyle Artistry"],
        lessons: [
            createGuitarLesson({
                level: 5, order: 1, xpBase: 110,
                title: "Classical & Folk p–i–m–a Rolling Patterns",
                description: "Assign Thumb (p) to the bass strings (E2/A2/D3) and i–m–a to G3–B3–E4 for silky rolling acoustic arpeggios!",
                modeFocus: "solo",
                skills: ["Right-Hand p–i–m–a Assignment", "Dynamic Chord-Root Bass Aim", "Let-Ring Arpeggio Control"],
                keySignature: "C", bpm: 76, backingStyle: "classical_strings",
                chords: ["C", "Am", "Fmaj7", "G", "C", "Am", "Dm", "G"],
                soloPlayStyle: "arpeggio",
                strumPattern: "half_44", combinedStrumPattern: "whole_44",
                p1Title: "Six-String p–i–m–a–m–i Arpeggio Etude", p1Subtitle: "Flowing 8th-note rolling arpeggios adapting bass root to every chord",
                p2Title: "Warm Half-Note Harmonic Cushion", p2Subtitle: "Sustained open acoustic strums framing the arpeggio harmony",
                p3Title: "Morning Nylon-to-Steel Prelude", p3Subtitle: "Rolling fingerpicking layered over warm whole-note acoustic swells",
                buildSoloNotes: (bpm, bpmM, ch) =>
                    buildGuitarArpeggioNotes(ch, bpm, bpmM, ["bass", 2, 1, 0, 1, 2, 1, 0], 0.5, "melody")
            }),
            createGuitarLesson({
                level: 5, order: 2, xpBase: 115,
                title: "Travis Picking I: Thumb Bass Independence",
                description: "Build rock-solid thumb alternation on beats 1–2–3–4 (`A2–D3`) while your Index & Middle fingers weave syncopated treble pinches above!",
                modeFocus: "solo",
                skills: ["Alternating Thumb Pulse", "Beat-1 Thumb + Finger Pinch", "Syncopated Treble Counterpoint"],
                keySignature: "C", bpm: 84, backingStyle: "acoustic_pop",
                chords: ["C", "C", "Am", "Am", "Fmaj7", "G", "C", "C"],
                soloPlayStyle: "arpeggio",
                strumPattern: "folk_du_44", combinedStrumPattern: "half_44",
                p1Title: "Steady Thumb A2–D3 + Syncopated Pinch", p1Subtitle: "Classic acoustic Travis picking pattern across C, Am, Fmaj7, and G",
                p2Title: "Folk Acoustic Strum Bed", p2Subtitle: "Relaxed folk strumming anchoring the Travis chord changes",
                p3Title: "Dust in the Sunbeam", p3Subtitle: "Full Travis fingerpicking paired with warm harmonic support",
                buildSoloNotes: (bpm, bpmM, ch) => buildTravisPickingNotes(ch, bpm, bpmM, { topString: 1 })
            }),
            createGuitarLesson({
                level: 5, order: 3, xpBase: 120,
                title: "Travis Picking II: Alternating G, Em, C, D",
                description: "Expand your alternating thumb across all three wound bass strings—6th-string G & Em, 5th-string C, and 4th-string D!",
                modeFocus: "solo",
                skills: ["6/5/4-String Travis Bass", "Split-Bar C → D Picking", "Appalachian Fingerstyle Groove"],
                keySignature: "G", bpm: 92, backingStyle: "acoustic_pop",
                chords: ["G", "Em", "C", "D", "G", "Em", "C → D", "G"],
                soloPlayStyle: "arpeggio",
                strumPattern: "campfire_44", combinedStrumPattern: "half_44",
                p1Title: "Full 6-String Alternating-Bass Travis Pattern", p1Subtitle: "Continuous Travis picking adapting automatically across G, Em, C, and D",
                p2Title: "Crisp Acoustic Driving Groove", p2Subtitle: "Energetic Campfire Strum across G, Em, C, and D",
                p3Title: "Appalachian Trail Fingerpicking", p3Subtitle: "Combine 6-string Travis picking with resonant chord foundations",
                buildSoloNotes: (bpm, bpmM, ch) => buildTravisPickingNotes(ch, bpm, bpmM, { topString: 0 })
            }),
            createGuitarLesson({
                level: 5, order: 4, xpBase: 125,
                title: "Level 5 Showcase: Acoustic Fingerstyle Artistry",
                description: "Crown Level 5 with an expressive 8th-note melodic fingerstyle piece blending lyrical acoustic phrasing with syncopated Am–C–G–Fmaj7–E7 harmony.",
                modeFocus: "both",
                skills: ["Articulated 8th-Note Fingerstyle", "Melodic Voice Separation", "Level 5 Fingerstyle Mastery"],
                keySignature: "Am", bpm: 98, backingStyle: "warm_pad",
                chords: ["Am", "C", "G", "Fmaj7", "Am", "C", "E7", "Am"],
                strumPattern: "reggae_skank_44", combinedStrumPattern: "half_44",
                p1Title: "Articulated 8th-Note Melodic Fingerpicking", p1Subtitle: "Expressive acoustic fingerstyle melody across frets 0–5",
                p2Title: "Reggae Off-Beat Up-Strum Skank", p2Subtitle: "Crisp syncopated off-beat up-strums (– U – U – U – U) across Am, C, G, Fmaj7, and E7",
                p3Title: "Level 5 Fingerstyle Capstone", p3Subtitle: "Complete Level 5 acoustic fingerstyle chord-melody performance",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 0.5, 57], [0.5, 0.5, 60], [1, 0.5, 64], [1.5, 0.5, 60], [2, 1, 69], [3, 1, 64]],
                    [[0, 0.5, 60], [0.5, 0.5, 64], [1, 0.5, 67], [1.5, 0.5, 64], [2, 2, 60]],
                    [[0, 0.5, 59], [0.5, 0.5, 62], [1, 0.5, 67], [1.5, 0.5, 62], [2, 1, 64], [3, 1, 62]],
                    [[0, 0.5, 57], [0.5, 0.5, 60], [1, 0.5, 64], [1.5, 0.5, 65], [2, 2, 64]],
                    [[0, 0.5, 57], [0.5, 0.5, 60], [1, 0.5, 64], [1.5, 0.5, 69], [2, 1, 67], [3, 1, 64]],
                    [[0, 0.5, 60], [0.5, 0.5, 64], [1, 0.5, 67], [1.5, 0.5, 64], [2, 2, 60]],
                    [[0, 0.5, 56], [0.5, 0.5, 59], [1, 0.5, 64], [1.5, 0.5, 62], [2, 1, 59], [3, 1, 56]],
                    [[0, 4, 57]]
                ]), bpm, bpmM)
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 6: Full & Partial Barre Chords (E-Shape & A-Shape CAGED)
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 6,
        id: "gtr_level_6",
        instrument: "guitar",
        title: "Full & Partial Barre Chords (E-Shape & A-Shape CAGED)",
        subtitle: "Conquer the milestone full 6-string F barre (133211), 5-string A-shape Bm & Bb barres, and movable F#m/Gm shapes across frets 1–7",
        focusTags: ["F Barre (133211)", "Bm (x24432) Barre", "F#m · Bb · Gm", "CAGED Movable Shapes"],
        lessons: [
            createGuitarLesson({
                level: 6, order: 1, xpBase: 125,
                title: "Conquering the Full 6-String F Barre (133211)",
                description: "Roll your Index finger slightly onto its bony thumb-side edge right behind fret wire 1 for crisp, buzz-free 6-string F Major!",
                modeFocus: "chords",
                skills: ["Full 6-String F Barre (133211)", "Bb A-Shape Barre (x13331)", "Key of F Closed Position"],
                keySignature: "F", bpm: 80, backingStyle: "acoustic_pop",
                chords: ["F", "C", "Dm", "Bb", "F", "C", "Bb", "F"],
                strumPattern: "folk_du_44", combinedStrumPattern: "half_44",
                p1Title: "F Major Closed-Position Scale (F2–F4)", p1Subtitle: "Clean closed-position F Major melody introducing Bb cleanly",
                p2Title: "Full F Barre Transitions & Treble Ring", p2Subtitle: "Confident switches across F barre, C, Dm, and Bb",
                p3Title: "First-Fret Triumph", p3Subtitle: "Combine F-Major closed lead lines with full F and Bb barres",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 53], [1, 1, 55], [2, 1, 57], [3, 1, 60]],
                    [[0, 1, 60], [1, 1, 58], [2, 2, 55]],
                    [[0, 1, 57], [1, 1, 60], [2, 1, 62], [3, 1, 65]],
                    [[0, 1, 62], [1, 1, 58], [2, 2, 62]],
                    [[0, 1, 65], [1, 1, 64], [2, 1, 60], [3, 1, 57]],
                    [[0, 1, 60], [1, 1, 64], [2, 2, 67]],
                    [[0, 1, 65], [1, 1, 62], [2, 1, 58], [3, 1, 60]],
                    [[0, 4, 65]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 6, order: 2, xpBase: 130,
                title: "5-String A-Shape Minor Barre (Bm [x24432])",
                description: "Touch the tip of your 2nd-fret Index barre gently against Low E to mute it cleanly while Ring, Pinky, and Middle form an Am shape!",
                modeFocus: "chords",
                skills: ["5-String Bm Barre (x24432)", "Muted Low-E Barre Tip", "D–A–Bm–G Anthem Loop"],
                keySignature: "D", bpm: 88, backingStyle: "acoustic_pop",
                chords: ["D", "A", "Bm", "G", "D", "A", "Bm → G", "D"],
                strumPattern: "campfire_44", combinedStrumPattern: "half_44",
                p1Title: "D Major 2nd-Position Lead (D3–A4)", p1Subtitle: "Singing 2nd-position lead spanning frets 2–5 in D Major",
                p2Title: "Crisp Bm Muted-Low-E Barre Comping", p2Subtitle: "Fluid Campfire Strum linking open D, A, G with 5-string Bm barre",
                p3Title: "Autumn Timber Groove", p3Subtitle: "Full D–A–Bm–G chord-melody performance",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 54], [1, 0.5, 57], [1.5, 0.5, 62], [2, 1, 66], [3, 1, 62]],
                    [[0, 1, 64], [1, 1, 61], [2, 2, 57]],
                    [[0, 1, 59], [1, 0.5, 62], [1.5, 0.5, 66], [2, 1, 69], [3, 1, 66]],
                    [[0, 1, 67], [1, 1, 62], [2, 2, 59]],
                    [[0, 1, 66], [1, 1, 69], [2, 1, 66], [3, 1, 62]],
                    [[0, 1, 64], [1, 1, 61], [2, 2, 64]],
                    [[0, 1, 66], [1, 1, 62], [2, 1, 67], [3, 1, 64]],
                    [[0, 4, 62]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 6, order: 3, xpBase: 135,
                title: "Movable E-Shape Minor & Major (F#m, Gm, Bb)",
                description: "Lift your Middle finger off the E-shape barre to unlock F#m (244222) and slide that exact 6-string grip anywhere along the neck!",
                modeFocus: "both",
                skills: ["6-String F#m Barre (244222)", "Agile A-Major 8th-Note Run", "Driving Acoustic Rock Groove"],
                keySignature: "A", bpm: 96, backingStyle: "cinematic_pulse",
                chords: ["A", "E", "F#m", "D", "A", "F#m", "D → E", "A"],
                strumPattern: "driving_rock_44", combinedStrumPattern: "half_44",
                p1Title: "Agile 8th-Note A-Major Neck Run", p1Subtitle: "Crisp 8th-note A Major lead gliding smoothly across frets 2–7",
                p2Title: "Movable 2nd-Fret F#m Driving Rhythm", p2Subtitle: "Energetic 8th-note rock-folk comping through A, E, F#m, and D",
                p3Title: "Steel-String Horizon", p3Subtitle: "High-energy chord-melody anthem in bright A Major",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 0.5, 57], [0.5, 0.5, 59], [1, 0.5, 61], [1.5, 0.5, 64], [2, 1, 69], [3, 1, 64]],
                    [[0, 0.5, 64], [0.5, 0.5, 63], [1, 0.5, 64], [1.5, 0.5, 68], [2, 2, 64]],
                    [[0, 0.5, 61], [0.5, 0.5, 64], [1, 0.5, 66], [1.5, 0.5, 69], [2, 1, 66], [3, 1, 61]],
                    [[0, 0.5, 62], [0.5, 0.5, 66], [1, 0.5, 69], [1.5, 0.5, 66], [2, 2, 62]],
                    [[0, 0.5, 61], [0.5, 0.5, 64], [1, 0.5, 68], [1.5, 0.5, 69], [2, 1, 71], [3, 1, 69]],
                    [[0, 0.5, 66], [0.5, 0.5, 64], [1, 0.5, 61], [1.5, 0.5, 64], [2, 2, 66]],
                    [[0, 1, 69], [1, 1, 66], [2, 1, 68], [3, 1, 71]],
                    [[0, 4, 69]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 6, order: 4, xpBase: 140,
                title: "Level 6 Showcase: Movable Barre Mastery",
                description: "Build left-hand barre stamina in spirited 2/4 time connecting Dm, Bb, F, C, Gm (355333), and A7 with zero buzz!",
                modeFocus: "both",
                skills: ["F · Bb · Gm Full Barre Stamina", "2/4 Spirited Acoustic Drive", "3rd-Position D Minor Lead"],
                keySignature: "Dm", bpm: 104, beatsPerMeasure: 2, timeSignature: [2, 4],
                backingStyle: "acoustic_pop",
                chords: ["Dm", "Bb", "F", "C", "Gm", "Dm", "A7", "Dm"],
                strumPattern: "duple_24", combinedStrumPattern: "duple_24",
                p1Title: "3rd-Position D Minor Melodic Run", p1Subtitle: "Brisk 2/4 D-minor solo dancing across frets 1–7",
                p2Title: "Full F, Bb, Gm Barre Endurance", p2Subtitle: "Tight 2/4 comping chaining three distinct CAGED barre shapes",
                p3Title: "Level 6 Barre Finale", p3Subtitle: "Complete Level 6 barre chord-melody capstone",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 0.5, 62], [0.5, 0.5, 65], [1, 0.5, 69], [1.5, 0.5, 65]],
                    [[0, 0.5, 62], [0.5, 0.5, 65], [1, 1, 70]],
                    [[0, 0.5, 69], [0.5, 0.5, 65], [1, 0.5, 60], [1.5, 0.5, 65]],
                    [[0, 0.5, 67], [0.5, 0.5, 64], [1, 1, 60]],
                    [[0, 0.5, 67], [0.5, 0.5, 70], [1, 0.5, 67], [1.5, 0.5, 62]],
                    [[0, 0.5, 65], [0.5, 0.5, 69], [1, 1, 62]],
                    [[0, 0.5, 64], [0.5, 0.5, 67], [1, 0.5, 64], [1.5, 0.5, 61]],
                    [[0, 2, 62]]
                ]), bpm, bpmM)
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 7: Pentatonic & Major Scales, Acoustic Blues & 7th/9th Jazz
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 7,
        id: "gtr_level_7",
        instrument: "guitar",
        title: "Pentatonic & Major Scales, Acoustic Blues & 7th/9th Jazz",
        subtitle: "Improvise with Box-1 minor & major pentatonics, groove through an authentic 12-Bar Acoustic Delta Blues, and swing ii7–V7–Imaj7 jazz",
        focusTags: ["Am/Em Pentatonic Box 1", "G Major Pentatonic", "12-Bar Acoustic Blues", "ii7–V7–Imaj7 Jazz"],
        lessons: [
            createGuitarLesson({
                level: 7, order: 1, xpBase: 140,
                title: "Em & Am Minor Pentatonic (Box 1 & 2)",
                description: "Anchor your Index on fret 5 for guitar's most legendary soloing map—A Minor Pentatonic Box 1 (frets 5–8)—over soulful Am7 & Dm7 comping!",
                modeFocus: "solo",
                skills: ["Am Pentatonic Box 1 (Frets 5–8)", "Soulful Am7 & Dm7 Voicings", "Expressive Pentatonic Phrasing"],
                keySignature: "Am", bpm: 92, backingStyle: "acoustic_pop",
                chords: ["Am7", "Dm7", "Am7", "E7", "Fmaj7", "E7", "Am7", "Am7"],
                strumPattern: "sixteenth_groove_44", combinedStrumPattern: "half_44",
                p1Title: "Box 1 (Frets 5–8) Am Pentatonic Phrases", p1Subtitle: "Classic Box-1 minor pentatonic lead lines anchored at the 5th fret",
                p2Title: "Soulful 16th-Note Am7/Dm7 Comping", p2Subtitle: "Crisp 16th-note acoustic groove across Am7, Dm7, Fmaj7, and E7",
                p3Title: "Velvet Unplugged", p3Subtitle: "Combine 5th-position pentatonic soloing with lush 7th-chord support",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 0.5, 57], [0.5, 0.5, 60], [1, 0.5, 62], [1.5, 0.5, 64], [2, 1, 67], [3, 1, 69]],
                    [[0, 0.5, 69], [0.5, 0.5, 67], [1, 0.5, 64], [1.5, 0.5, 62], [2, 2, 60]],
                    [[0, 0.5, 62], [0.5, 0.5, 64], [1, 0.5, 67], [1.5, 0.5, 69], [2, 1, 72], [3, 1, 69]],
                    [[0, 1, 67], [1, 1, 64], [2, 2, 64]],
                    [[0, 0.5, 69], [0.5, 0.5, 72], [1, 0.5, 69], [1.5, 0.5, 67], [2, 1, 64], [3, 1, 60]],
                    [[0, 0.5, 62], [0.5, 0.5, 64], [1, 1, 67], [2, 2, 64]],
                    [[0, 0.5, 69], [0.5, 0.5, 67], [1, 0.5, 64], [1.5, 0.5, 62], [2, 1, 60], [3, 1, 57]],
                    [[0, 4, 57]]
                ]), bpm, bpmM, { minFret: 5 })
            }),
            createGuitarLesson({
                level: 7, order: 2, xpBase: 145,
                title: "G & C Major Pentatonic Melodic Hooks",
                description: "Shift the exact same pentatonic geometry to unlock sunlit G Major Pentatonic country-folk hooks over G, Em7, Cadd9, Bm, and D!",
                modeFocus: "solo",
                skills: ["G Major Pentatonic Hooks", "Cross-String Country-Folk Licks", "Driving Acoustic Pop Comp"],
                keySignature: "G", bpm: 100, backingStyle: "acoustic_pop",
                chords: ["G", "Em7", "Cadd9", "D", "G", "Bm", "Cadd9 → D", "G"],
                strumPattern: "driving_rock_44", combinedStrumPattern: "campfire_44",
                p1Title: "Singing Major Pentatonic Cross-String Lines", p1Subtitle: "Bright G-Major pentatonic riffs spanning G3 to B4",
                p2Title: "Crisp Driving Acoustic Strums", p2Subtitle: "Energetic acoustic strums linking G, Em7, Cadd9, Bm, and D",
                p3Title: "Country-Folk Lead Guitar", p3Subtitle: "Full country-folk lead and acoustic rhythm interplay",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 0.5, 55], [0.5, 0.5, 57], [1, 0.5, 59], [1.5, 0.5, 62], [2, 1, 64], [3, 1, 67]],
                    [[0, 0.5, 67], [0.5, 0.5, 64], [1, 0.5, 62], [1.5, 0.5, 59], [2, 2, 64]],
                    [[0, 0.5, 64], [0.5, 0.5, 67], [1, 0.5, 69], [1.5, 0.5, 67], [2, 1, 64], [3, 1, 62]],
                    [[0, 1, 62], [1, 0.5, 64], [1.5, 0.5, 62], [2, 2, 57]],
                    [[0, 0.5, 59], [0.5, 0.5, 62], [1, 0.5, 64], [1.5, 0.5, 67], [2, 1, 71], [3, 1, 67]],
                    [[0, 0.5, 69], [0.5, 0.5, 67], [1, 0.5, 64], [1.5, 0.5, 62], [2, 2, 59]],
                    [[0, 0.5, 64], [0.5, 0.5, 67], [1, 0.5, 69], [1.5, 0.5, 67], [2, 1, 66], [3, 1, 62]],
                    [[0, 4, 67]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 7, order: 3, xpBase: 150,
                title: "12-Bar Acoustic Delta & Piedmont Blues",
                description: "Dig into a full 12-bar acoustic blues in E (E7–A7–B7) complete with blue-note b5 licks and the classic descending bass turnaround!",
                modeFocus: "both",
                skills: ["12-Bar Acoustic Blues Form", "E Blues Scale (b3, b5, b7)", "Descending Blues Turnaround"],
                keySignature: "E", bpm: 96, backingStyle: "jazz_brushes",
                chords: ["E7", "A7", "E7", "E7", "A7", "A7", "E7", "E7", "B7", "A7", "E7", "B7"],
                strumPattern: "blues_shuffle_44", combinedStrumPattern: "half_44",
                p1Title: "Iconic Blues Box Riff + Bass Turnaround", p1Subtitle: "Authentic 12-bar Delta & Piedmont blues solo with b5 blue notes",
                p2Title: "Swung Acoustic Shuffle E7–A7–B7", p2Subtitle: "Full 12-bar acoustic shuffle comping in E",
                p3Title: "Porchlight Blues", p3Subtitle: "Complete 12-bar acoustic blues solo & rhythm showcase",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    // Bars 1-4: E7 - A7 - E7 - E7
                    [[0, 1, 52], [1, 0.5, 55], [1.5, 0.5, 57], [2, 0.5, 58], [2.5, 0.5, 59], [3, 1, 64]],
                    [[0, 1, 61], [1, 0.5, 64], [1.5, 0.5, 61], [2, 1, 57], [3, 1, 55]],
                    [[0, 1, 56], [1, 0.5, 59], [1.5, 0.5, 62], [2, 1, 64], [3, 1, 59]],
                    [[0, 1, 64], [1, 0.5, 62], [1.5, 0.5, 59], [2, 2, 52]],
                    // Bars 5-8: A7 - A7 - E7 - E7
                    [[0, 1, 57], [1, 0.5, 60], [1.5, 0.5, 61], [2, 1, 64], [3, 1, 67]],
                    [[0, 1, 64], [1, 0.5, 61], [1.5, 0.5, 57], [2, 2, 55]],
                    [[0, 1, 59], [1, 0.5, 58], [1.5, 0.5, 57], [2, 1, 55], [3, 1, 52]],
                    [[0, 1, 56], [1, 1, 59], [2, 2, 64]],
                    // Bars 9-12: B7 - A7 - E7 - B7 (classic turnaround!)
                    [[0, 1, 66], [1, 0.5, 64], [1.5, 0.5, 63], [2, 1, 59], [3, 1, 57]],
                    [[0, 1, 64], [1, 0.5, 61], [1.5, 0.5, 57], [2, 2, 55]],
                    [[0, 1, 52], [1, 1, 50], [2, 1, 49], [3, 1, 48]],
                    [[0, 1, 47], [1, 1, 51], [2, 2, 59]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 7, order: 4, xpBase: 155,
                title: "Level 7 Showcase: Acoustic ii7–V7–Imaj7 Jazz",
                description: "Glide through jazz's golden chord progression (Cmaj7–Am7–Dm7–G7–Em7–A7) with four-to-the-bar acoustic swing comping and chromatic approach tones.",
                modeFocus: "both",
                skills: ["ii7–V7–Imaj7 Acoustic Jazz", "Chromatic Approach Tones", "Four-on-the-Floor Swing"],
                keySignature: "C", bpm: 108, backingStyle: "jazz_brushes",
                chords: ["Cmaj7", "Am7", "Dm7", "G7", "Em7", "A7", "Dm7 → G7", "Cmaj7"],
                strumPattern: "jazz_swing_44", combinedStrumPattern: "bossa_44",
                p1Title: "Chromatic Approach-Tone Jazz Solo", p1Subtitle: "Silky jazz guide-tone lines weaving across frets 0–8",
                p2Title: "Swung Acoustic Jazz Comping", p2Subtitle: "Crisp swung D – D U D – D U acoustic jazz comping across Cmaj7, Am7, Dm7, G7, Em7, and A7",
                p3Title: "Level 7 Jazz Acoustic Capstone", p3Subtitle: "Full acoustic jazz chord-melody lounge performance",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 64], [1, 0.5, 66], [1.5, 0.5, 67], [2, 1, 71], [3, 1, 67]],
                    [[0, 1, 64], [1, 0.5, 62], [1.5, 0.5, 60], [2, 2, 57]],
                    [[0, 1, 60], [1, 0.5, 62], [1.5, 0.5, 65], [2, 1, 69], [3, 1, 65]],
                    [[0, 1, 64], [1, 0.5, 62], [1.5, 0.5, 59], [2, 2, 65]],
                    [[0, 1, 64], [1, 1, 67], [2, 1, 71], [3, 1, 67]],
                    [[0, 1, 67], [1, 0.5, 66], [1.5, 0.5, 64], [2, 2, 61]],
                    [[0, 1, 62], [1, 1, 65], [2, 1, 64], [3, 1, 59]],
                    [[0, 4, 64]]
                ]), bpm, bpmM)
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 8: Up-the-Neck Soloing (Frets 5–12), Slash Basslines & Etudes
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 8,
        id: "gtr_level_8",
        instrument: "guitar",
        title: "Up-the-Neck Soloing (Frets 5–12), Slash Basslines & Etudes",
        subtitle: "Command frets 5–12 up to E5, craft descending slash-chord voice leading (D/F#, G/B, C/G, B/D#), harmonize double-stops, and ring open-string pedals",
        focusTags: ["Frets 5–12", "D/F# · G/B · C/G Slash", "3rd/6th Double-Stops", "Open Pedal Etude"],
        lessons: [
            createGuitarLesson({
                level: 8, order: 1, xpBase: 160,
                title: "5th–9th Position Fluency (A & C Shapes)",
                description: "Leave open position behind! Anchor your hand between frets 5 and 9 for warm, bell-like upper-neck C Major melodies over descending bass chords.",
                modeFocus: "solo",
                skills: ["5th–9th Position Anchor", "C–G/B–Am–C/G Walk-Down", "Upper-Register Tone Control"],
                keySignature: "C", bpm: 90, backingStyle: "classical_strings",
                chords: ["C", "G/B", "Am", "C/G", "F", "C/E", "Dm7 → G", "C"],
                strumPattern: "half_44", combinedStrumPattern: "whole_44",
                p1Title: "High-Neck Singing Melody (C4–C5, Frets 5–9)", p1Subtitle: "Cantabile C-Major melody strictly anchored in 5th–9th position",
                p2Title: "Smooth Acoustic Walk-Down Chords", p2Subtitle: "Classic stepwise bass descent C → G/B → Am → C/G → F → C/E",
                p3Title: "Upper-Register Etude", p3Subtitle: "High-register singing lines floating over descending slash harmony",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 60], [1, 1, 64], [2, 1, 67], [3, 1, 72]],
                    [[0, 1, 71], [1, 1, 67], [2, 2, 62]],
                    [[0, 1, 64], [1, 1, 69], [2, 1, 72], [3, 1, 69]],
                    [[0, 1, 67], [1, 1, 64], [2, 2, 67]],
                    [[0, 1, 65], [1, 1, 69], [2, 1, 72], [3, 1, 69]],
                    [[0, 1, 67], [1, 1, 64], [2, 2, 60]],
                    [[0, 1, 65], [1, 1, 62], [2, 1, 67], [3, 1, 71]],
                    [[0, 4, 72]]
                ]), bpm, bpmM, { minFret: 5 })
            }),
            createGuitarLesson({
                level: 8, order: 2, xpBase: 165,
                title: "Descending Slash-Chord Voice Leading",
                description: "Sculpt cathedral-like voice leading as your bass glides down step-by-step: G → D/F# → Em → Em/D → C → G/B → Am7 → D → G!",
                modeFocus: "both",
                skills: ["D/F# (200232) & G/B (x20033)", "Em/D Open Walk-Down", "Bass + Treble Counterpoint"],
                keySignature: "G", bpm: 86, backingStyle: "warm_pad",
                chords: ["G", "D/F#", "Em", "Em/D", "C", "G/B", "Am7 → D", "G"],
                strumPattern: "boom_chuck_du_44", combinedStrumPattern: "half_44",
                p1Title: "Counterpoint Bass + Treble Line (G2–F#2–E2–D3)", p1Subtitle: "Interlocking descending bass line and soaring acoustic top voice",
                p2Title: "Boom-Chuck Down-Up Slash Walk-Down", p2Subtitle: "Stepwise bass plucks paired with down-up treble strums across G, D/F#, Em, Em/D, C, and G/B",
                p3Title: "Cathedral Walk-Down", p3Subtitle: "Full voice-led slash-chord accompaniment and melody",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 43], [1, 1, 59], [2, 1, 62], [3, 1, 67]],
                    [[0, 1, 42], [1, 1, 57], [2, 1, 62], [3, 1, 66]],
                    [[0, 1, 40], [1, 1, 55], [2, 1, 59], [3, 1, 64]],
                    [[0, 1, 50], [1, 1, 55], [2, 1, 59], [3, 1, 64]],
                    [[0, 1, 48], [1, 1, 55], [2, 1, 60], [3, 1, 64]],
                    [[0, 1, 47], [1, 1, 55], [2, 1, 62], [3, 1, 67]],
                    [[0, 1, 45], [1, 1, 60], [2, 1, 50], [3, 1, 66]],
                    [[0, 2, 43], [2, 2, 67]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 8, order: 3, xpBase: 170,
                title: "Parallel 3rd & 6th Double-Stops (Frets 5–12)",
                description: "Pinch two treble strings together in radiant parallel 3rds and 6ths, climbing all the way to the 12th-fret harmonic octave E5!",
                modeFocus: "both",
                skills: ["B3 & E4 Parallel 3rds/6ths", "12th-Fret E5 Climax", "3/4 Acoustic Waltz Comping"],
                keySignature: "D", bpm: 92, beatsPerMeasure: 3, timeSignature: [3, 4],
                backingStyle: "waltz_chamber",
                chords: ["D", "A", "Bm", "G", "D", "G", "A", "D"],
                strumPattern: "waltz_boom_chuck_34", combinedStrumPattern: "waltz_gentle_34",
                p1Title: "Harmonized 3rd/6th Double-Stops (Frets 5–12)", p1Subtitle: "Luminous double-stops on B3 & E4 soaring up to fret 12 (E5)",
                p2Title: "Expressive 3/4 Acoustic Comping", p2Subtitle: "Warm boom-chuck 3/4 acoustic waltz across D, A, Bm, and G",
                p3Title: "Alpine Harp-Guitar Waltz", p3Subtitle: "Harmonized high-neck double-stops layered over waltz chords",
                buildSoloNotes: (bpm, bpmM) => buildExplicitTabNotes(barMap([
                    // B3(1) + E4(0) D-major parallel 3rds/6ths reaching fret 12 (E5 = 76)!
                    // Bar 0 (D): (B7=F#4, E5=A4) -> (B10=A4, E10=D5)
                    [[0, 1, 1, 7, 3], [0, 1, 0, 5, 1], [1, 2, 1, 10, 2], [1, 2, 0, 10, 3]],
                    // Bar 1 (A): (B10=A4, E9=C#5) -> (B12=B4, E12=E5) -> (B10=A4, E9=C#5)
                    [[0, 1, 1, 10, 2], [0, 1, 0, 9, 1], [1, 1, 1, 12, 3], [1, 1, 0, 12, 4], [2, 1, 1, 10, 2], [2, 1, 0, 9, 1]],
                    // Bar 2 (Bm): (B7=F#4, E7=B4) -> (B10=A4, E10=D5)
                    [[0, 1, 1, 7, 1], [0, 1, 0, 7, 2], [1, 2, 1, 10, 2], [1, 2, 0, 10, 3]],
                    // Bar 3 (G): (B8=G4, E7=B4) -> (B12=B4, E10=D5)
                    [[0, 1, 1, 8, 2], [0, 1, 0, 7, 1], [1, 2, 1, 12, 3], [1, 2, 0, 10, 1]],
                    // Bar 4 (D): (B10=A4, E10=D5) -> (B7=F#4, E5=A4)
                    [[0, 2, 1, 10, 2], [0, 2, 0, 10, 3], [2, 1, 1, 7, 3], [2, 1, 0, 5, 1]],
                    // Bar 5 (G): (B8=G4, E7=B4) -> (B8=G4, E10=D5)
                    [[0, 1, 1, 8, 2], [0, 1, 0, 7, 1], [1, 2, 1, 8, 1], [1, 2, 0, 10, 3]],
                    // Bar 6 (A): (B10=A4, E9=C#5) -> (B10=A4, E12=E5) -> (B10=A4, E9=C#5)
                    [[0, 1, 1, 10, 2], [0, 1, 0, 9, 1], [1, 1, 1, 10, 1], [1, 1, 0, 12, 3], [2, 1, 1, 10, 2], [2, 1, 0, 9, 1]],
                    // Bar 7 (D): (B7=F#4, E10=D5)
                    [[0, 3, 1, 7, 1], [0, 3, 0, 10, 4]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 8, order: 4, xpBase: 175,
                title: "Level 8 Showcase: Open-String Pedal-Point Etude",
                description: "Exploit steel-string guitar's cathedral superpower: let open E2, B3, and E4 drone like bells while a high melody glides up to fret 12!",
                modeFocus: "solo",
                skills: ["Open E2/B3/E4 Pedal Drones", "Frets 0–12 Neck Glide", "B/D# & C#m Movable Harmony"],
                keySignature: "E", bpm: 108, backingStyle: "cinematic_pulse",
                chords: ["E", "B/D#", "C#m", "A", "E", "C#m", "A → B", "E"],
                soloPlayStyle: "arpeggio",
                strumPattern: "folk_pop_44", combinedStrumPattern: "whole_44",
                p1Title: "High-Neck Melodies vs. Open E2/B3/E4", p1Subtitle: "Shimmering pedal-point arpeggio etude ringing open strings against frets 4–12",
                p2Title: "Lush Movable Drone Voicings", p2Subtitle: "Cinematic E – B/D# – C#m – A progression",
                p3Title: "Level 8 Virtuoso Etude", p3Subtitle: "Full open-string pedal-point acoustic showcase",
                buildSoloNotes: (bpm, bpmM, ch) => buildExplicitTabNotes(barMap([
                    // Open E2(5,0) & E4(0,0) / B3(1,0) pedal bells alternating with high melody on G3(2) & E4(0)
                    [[0, 0.5, 5, 0], [0.5, 0.5, 2, 9, 3], [1, 0.5, 1, 0], [1.5, 0.5, 0, 0], [2, 1, 0, 7, 1], [3, 1, 0, 9, 3]],
                    [[0, 0.5, 4, 6, 1], [0.5, 0.5, 2, 8, 3], [1, 0.5, 1, 0], [1.5, 0.5, 0, 0], [2, 1, 0, 11, 3], [3, 1, 0, 7, 1]],
                    [[0, 0.5, 4, 4, 1], [0.5, 0.5, 2, 6, 3], [1, 0.5, 1, 0], [1.5, 0.5, 0, 0], [2, 1, 0, 9, 3], [3, 1, 0, 12, 4]],
                    [[0, 0.5, 4, 0], [0.5, 0.5, 2, 6, 2], [1, 0.5, 1, 0], [1.5, 0.5, 0, 0], [2, 2, 0, 9, 4]],
                    [[0, 0.5, 5, 0], [0.5, 0.5, 0, 12, 4], [1, 0.5, 1, 0], [1.5, 0.5, 0, 11, 3], [2, 1, 0, 9, 1], [3, 1, 0, 7, 1]],
                    [[0, 0.5, 4, 4, 1], [0.5, 0.5, 0, 9, 4], [1, 0.5, 1, 0], [1.5, 0.5, 0, 7, 2], [2, 2, 0, 4, 1]],
                    [[0, 0.5, 4, 0], [0.5, 0.5, 0, 5, 2], [1, 0.5, 1, 0], [1.5, 0.5, 0, 4, 1], [2, 1, 0, 7, 3], [3, 1, 0, 11, 4]],
                    [[0, 1, 5, 0], [1, 1, 1, 0], [2, 2, 0, 12, 4]]
                ]), bpm, bpmM, "melody", { playStyle: "arpeggio", chords: ch })
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 9: Acoustic Chord-Melody, Bossa Nova & Concert Capstones
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 9,
        id: "gtr_level_9",
        instrument: "guitar",
        title: "Acoustic Chord-Melody, Bossa Nova & Concert Capstones",
        subtitle: "Arrange top-string jazz chord-melody, groove in Rio bossa nova clave in Bb, navigate dramatic secondary dominants, and perform a 3-octave finale",
        focusTags: ["Chord-Melody Arranging", "Bossa Nova in Bb", "Secondary Dominants", "3-Octave E2–E5 Finale"],
        lessons: [
            createGuitarLesson({
                level: 9, order: 1, xpBase: 175,
                title: "Chord-Melody Arranging: Melody on Top Strings",
                description: "Carry a lyrical jazz ballad theme on the high B3 & E4 strings while rich extended 7th chords bloom harmoniously beneath!",
                modeFocus: "both",
                skills: ["Top-String Jazz Chord-Melody", "Extended 7th Voice Leading", "Ballad Rubato Control"],
                keySignature: "C", bpm: 80, backingStyle: "warm_pad",
                chords: ["Cmaj7", "A7", "Dm7", "G7", "Em7", "Am7", "Dm7 → G7", "Cmaj7"],
                strumPattern: "sixteenth_groove_44", combinedStrumPattern: "half_44",
                p1Title: "Expressive Top-String Jazz Ballad Melody", p1Subtitle: "Cantabile jazz top voice soaring across frets 3–10",
                p2Title: "16th-Note Extended Ballad Groove", p2Subtitle: "Crisp dotted-8th + 16th acoustic strumming across Cmaj7, A7, Dm7, G7, Em7, and Am7",
                p3Title: "Solo Guitar Chord-Melody Study", p3Subtitle: "True solo-guitar jazz chord-melody arranging",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1, 64], [1, 1, 67], [2, 1, 71], [3, 1, 72]],
                    [[0, 1, 73], [1, 1, 71], [2, 2, 67]],
                    [[0, 1, 65], [1, 1, 69], [2, 1, 72], [3, 1, 74]],
                    [[0, 1, 71], [1, 1, 69], [2, 2, 65]],
                    [[0, 1, 67], [1, 1, 71], [2, 1, 74], [3, 1, 71]],
                    [[0, 1, 72], [1, 1, 69], [2, 2, 64]],
                    [[0, 1, 65], [1, 1, 69], [2, 1, 67], [3, 1, 71]],
                    [[0, 4, 72]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 9, order: 2, xpBase: 180,
                title: "Acoustic Bossa Nova Clave in Bb Major",
                description: "Lock into hypnotic Brazilian bossa nova syncopation over Bbmaj7, Gm7, Cm7, F7, and Dm7b5 across frets 1–10!",
                modeFocus: "both",
                skills: ["Bossa Nova Clave", "Bbmaj7 · Gm7 · Cm7 · Dm7b5", "Flat-Key Jazz Soloing"],
                keySignature: "Bb", bpm: 98, backingStyle: "jazz_brushes",
                chords: ["Bbmaj7", "Gm7", "Cm7", "F7", "Dm7b5", "G7", "Cm7 → F7", "Bbmaj7"],
                strumPattern: "bossa_44", combinedStrumPattern: "half_44",
                p1Title: "Syncopated Rio Acoustic Lead (F3–D5)", p1Subtitle: "Silky bossa nova melody dancing over flat-key jazz changes",
                p2Title: "Authentic Bossa Syncopated Comping", p2Subtitle: "Relaxed Brazilian bossa clave across extended barre & jazz grips",
                p3Title: "Copacabana Six-String", p3Subtitle: "Full acoustic bossa-nova chord-melody performance",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 1.5, 62], [1.5, 1, 65], [2.5, 0.5, 62], [3, 1, 58]],
                    [[0, 1.5, 58], [1.5, 1, 62], [2.5, 0.5, 60], [3, 1, 57]],
                    [[0, 1.5, 58], [1.5, 1, 63], [2.5, 0.5, 60], [3, 1, 58]],
                    [[0, 1.5, 57], [1.5, 1, 60], [2.5, 1.5, 63]],
                    [[0, 1.5, 62], [1.5, 1, 65], [2.5, 0.5, 63], [3, 1, 60]],
                    [[0, 1.5, 59], [1.5, 1, 62], [2.5, 0.5, 65], [3, 1, 62]],
                    [[0, 1, 63], [1, 1, 67], [2, 1, 69], [3, 1, 72]],
                    [[0, 4, 74]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 9, order: 3, xpBase: 185,
                title: "Secondary Dominants & Key-Change Storytelling",
                description: "Command dramatic harmonic twists—F#7 → Bm, D7 → G, and bitter-sweet minor iv Gm → D—in a sweeping 6/8 acoustic aria reaching E5!",
                modeFocus: "both",
                skills: ["F#7 → Bm & D7 → G Secondary Dominants", "Minor iv (Gm) Borrowed Color", "6/8 Expressive Aria (D3–E5)"],
                keySignature: "D", bpm: 78, beatsPerMeasure: 2, timeSignature: [6, 8],
                backingStyle: "cinematic_pulse",
                chords: ["D", "F#7", "Bm", "D7", "G", "Gm", "D → A7", "D"],
                strumPattern: "ballad_68_lilt", combinedStrumPattern: "ballad_68",
                p1Title: "Dramatic Modulating Fingerstyle Aria (D3–E5)", p1Subtitle: "Sweeping chromatic 6/8 melody peaking at high E5 (fret 12)",
                p2Title: "Flowing 6/8 Dynamic Swells", p2Subtitle: "Rich compound strums across D, F#7, Bm, D7, G, and Gm",
                p3Title: "Starlight Over the Fretboard", p3Subtitle: "Full modulating 6/8 concert aria",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 0.67, 50], [0.67, 0.33, 54], [1, 1, 57]],
                    [[0, 0.67, 58], [0.67, 0.33, 61], [1, 1, 66]],
                    [[0, 0.67, 62], [0.67, 0.33, 66], [1, 1, 71]],
                    [[0, 0.67, 69], [0.67, 0.33, 72], [1, 1, 74]],
                    [[0, 0.67, 71], [0.67, 0.33, 74], [1, 1, 76]],
                    [[0, 0.67, 74], [0.67, 0.33, 70], [1, 1, 67]],
                    [[0, 0.67, 66], [0.67, 0.33, 69], [1, 1, 73]],
                    [[0, 2, 74]]
                ]), bpm, bpmM)
            }),
            createGuitarLesson({
                level: 9, order: 4, xpBase: 190,
                title: "Level 9 Concert Capstone: Cathedral of Six Strings",
                description: "Celebrate complete acoustic guitar mastery with a thrilling 3-octave concert finale spanning open E2 bass to 12th-fret E5 treble!",
                modeFocus: "both",
                skills: ["Full 3-Octave E2–E5 Command", "Slash + Extended Concert Harmony", "Virtuoso Acoustic Finale"],
                keySignature: "G", bpm: 114, backingStyle: "cinematic_pulse",
                chords: ["Gmaj7", "D/F#", "Em7", "Cmaj7", "Bm", "Em7", "Am7 → D7", "G"],
                strumPattern: "driving_rock_44", combinedStrumPattern: "campfire_44",
                p1Title: "Full 3-Octave Concert Lead (E2 to E5 Fret 12)", p1Subtitle: "Virtuoso concert solo traversing the entire 0–12 steel-string fretboard",
                p2Title: "Symphonic Acoustic Groove Finale", p2Subtitle: "Dynamic concert strumming across Gmaj7, D/F#, Em7, Cmaj7, and Bm",
                p3Title: "Grand Conservatory Capstone", p3Subtitle: "Complete Level 9 acoustic guitar concert performance",
                buildSoloNotes: (bpm, bpmM) => buildPitchMelodyNotes(barMap([
                    [[0, 0.5, 43], [0.5, 0.5, 47], [1, 0.5, 50], [1.5, 0.5, 55], [2, 1, 59], [3, 1, 66]],
                    [[0, 0.5, 66], [0.5, 0.5, 62], [1, 0.5, 57], [1.5, 0.5, 54], [2, 1, 62], [3, 1, 66]],
                    [[0, 0.5, 40], [0.5, 0.5, 52], [1, 0.5, 59], [1.5, 0.5, 64], [2, 1, 67], [3, 1, 71]],
                    [[0, 0.5, 72], [0.5, 0.5, 71], [1, 0.5, 67], [1.5, 0.5, 64], [2, 2, 71]],
                    [[0, 0.5, 66], [0.5, 0.5, 71], [1, 0.5, 74], [1.5, 0.5, 71], [2, 1, 69], [3, 1, 66]],
                    [[0, 0.5, 67], [0.5, 0.5, 71], [1, 0.5, 74], [1.5, 0.5, 76], [2, 2, 71]],
                    [[0, 0.5, 69], [0.5, 0.5, 72], [1, 0.5, 76], [1.5, 0.5, 74], [2, 1, 72], [3, 1, 66]],
                    [[0, 4, 67]]
                ]), bpm, bpmM)
            })
        ]
    }
];

export const GUITAR_CURRICULUM = [...RAW_GUITAR_CURRICULUM].sort((a, b) => a.level - b.level);

// Pre-build O(1) lookup indices matching `js/curriculum/index.js` & `js/ukulele/curriculum.js`
const GTR_LEVEL_BY_NUMBER = new Map();
const GTR_LESSON_BY_ID = new Map();
const GTR_PART_ENTRY_BY_ID = new Map();
const GTR_SONG_ENTRY_BY_ID = new Map();
const GTR_PART_INDEX_BY_ID = new Map();
const ALL_GTR_CURRICULUM_PARTS = [];

for (const level of GUITAR_CURRICULUM) {
    GTR_LEVEL_BY_NUMBER.set(level.level, level);

    for (const lesson of level.lessons) {
        if (lesson && lesson.id) {
            GTR_LESSON_BY_ID.set(lesson.id, lesson);
        }

        for (const part of lesson.parts) {
            if (!part || !part.id) continue;
            const entry = { level, lesson, part };
            const flatIdx = ALL_GTR_CURRICULUM_PARTS.length;
            ALL_GTR_CURRICULUM_PARTS.push(entry);
            GTR_PART_ENTRY_BY_ID.set(part.id, entry);
            GTR_PART_INDEX_BY_ID.set(part.id, flatIdx);

            if (part.song && part.song.id) {
                const songEntry = { level, lesson, part, song: part.song };
                GTR_SONG_ENTRY_BY_ID.set(part.song.id, songEntry);
                if (!GTR_SONG_ENTRY_BY_ID.has(part.id)) {
                    GTR_SONG_ENTRY_BY_ID.set(part.id, songEntry);
                }
            }
        }
    }
}

/** Returns sorted array of all Guitar curriculum levels (1..9). */
export function getGuitarCurriculumLevels() {
    return GUITAR_CURRICULUM;
}

/** Returns a Guitar Level object by numeric level (1..9), or null. */
export function getGuitarLevelByNumber(levelNum) {
    const num = Number(levelNum);
    if (!Number.isFinite(num)) return null;
    return GTR_LEVEL_BY_NUMBER.get(num) || null;
}

/** Returns a Guitar Lesson object by ID (e.g. `"gtr_l1_lesson_1"`), or null. */
export function getGuitarLessonById(lessonId) {
    if (!lessonId) return null;
    return GTR_LESSON_BY_ID.get(String(lessonId)) || null;
}

/** Returns `{ level, lesson, part }` for a Guitar part ID (e.g. `"gtr_l1_1_p1"`), or null. */
export function getGuitarPartById(partId) {
    if (!partId) return null;
    const key = String(partId);
    if (GTR_PART_ENTRY_BY_ID.has(key)) {
        return GTR_PART_ENTRY_BY_ID.get(key);
    }
    if (GTR_SONG_ENTRY_BY_ID.has(key)) {
        const found = GTR_SONG_ENTRY_BY_ID.get(key);
        return { level: found.level, lesson: found.lesson, part: found.part };
    }
    return null;
}

/** Returns `{ level, lesson, part }` for the next chronological Guitar part, or null at end. */
export function getNextGuitarPart(partId) {
    if (!partId) return null;
    const key = String(partId);
    let idx = GTR_PART_INDEX_BY_ID.get(key);
    if (idx === undefined && GTR_SONG_ENTRY_BY_ID.has(key)) {
        idx = GTR_PART_INDEX_BY_ID.get(GTR_SONG_ENTRY_BY_ID.get(key).part.id);
    }
    if (idx === undefined || idx + 1 >= ALL_GTR_CURRICULUM_PARTS.length) {
        return null;
    }
    return ALL_GTR_CURRICULUM_PARTS[idx + 1];
}

/** Returns shallow copy of all 108 `{ level, lesson, part }` entries across Levels 1–9. */
export function getAllGuitarCurriculumParts() {
    return [...ALL_GTR_CURRICULUM_PARTS];
}

/** Returns `{ level, lesson, part, song }` for a Guitar curriculum song ID (or part ID), or null. */
export function getGuitarCurriculumSongById(songId) {
    if (!songId) return null;
    return GTR_SONG_ENTRY_BY_ID.get(String(songId)) || null;
}
