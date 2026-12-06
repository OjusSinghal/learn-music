/**
 * Acoustic Guitar Music Theory, Standard E-A-D-G-B-E Tuning & Chord Voicing Library
 *
 * Standard Linear 6-String Steel-String Acoustic Guitar Tuning (frets 0..12, 3 full octaves E2..E5):
 *   - Tab string index 0 (top tab line, 1st string):    E4 (MIDI 64, 329.63 Hz, .012" plain steel)
 *   - Tab string index 1 (2nd tab line, 2nd string):    B3 (MIDI 59, 246.94 Hz, .016" plain steel)
 *   - Tab string index 2 (3rd tab line, 3rd string):    G3 (MIDI 55, 196.00 Hz, .024"w wound bronze)
 *   - Tab string index 3 (4th tab line, 4th string):    D3 (MIDI 50, 146.83 Hz, .032"w wound bronze)
 *   - Tab string index 4 (5th tab line, 5th string):    A2 (MIDI 45, 110.00 Hz, .042"w wound bronze)
 *   - Tab string index 5 (bottom tab line, 6th string): E2 (MIDI 40,  82.41 Hz, .053"w wound bronze)
 *
 * Chord Diagram Order Convention:
 *   - Traditional guitar chord shapes are written low-to-high `[E2, A2, D3, G3, B3, E4]`,
 *     where `-1` = muted (`X`), `0` = open (`O`), `1..12` = fretted position.
 *   - Explicit conversion helpers (`eadgbeToTabOrder`, `tabOrderToEadgbe`,
 *     `eadgbeIndexToTabString`, `tabStringToEadgbeIndex`) eliminate off-by-one or string-inversion bugs.
 *
 * Canonical 5-Finger Palette (100% harmonized with Piano & Ukulele, zero harsh red):
 *   -  0 (Open):   "O" -> #DCE3EC (Acoustic Pearl Ivory — distinct from play-along sage green)
 *   -  1 (Index):  "1" -> #F0C830 (Warm Gold)
 *   -  2 (Middle): "2" -> #6848F8 (Royal Indigo)
 *   -  3 (Ring):   "3" -> #4090F8 (Cerulean Azure)
 *   -  4 (Pinky):  "4" -> #E86078 (Muted Rose)
 *   - -1 (Muted):  "X" -> #64748B (Muted Slate)
 */

import { parseChordSymbol } from "../audio/backing_track.js";

export const GUITAR_MAX_FRET = 12;
export const GUITAR_MIN_MIDI = 40; // E2 (open 6th string)
export const GUITAR_MAX_MIDI = 76; // E5 (1st string E4 fret 12)

/**
 * Tab-order string metadata (index 0 = top tab line E4 .. index 5 = bottom tab line E2).
 */
export const GUITAR_STRINGS = [
    {
        index: 0,
        stringNumber: 1,
        name: "E4",
        shortName: "e",
        label: "E4",
        fullName: "E4",
        octave: 4,
        openMidi: 64,
        freq: 329.6276,
        wound: false,
        gauge: 1.2,
        wireGauge: '.012"',
        alpha: 0.30,
        eadgbeIndex: 5
    },
    {
        index: 1,
        stringNumber: 2,
        name: "B3",
        shortName: "B",
        label: "B3",
        fullName: "B3",
        octave: 3,
        openMidi: 59,
        freq: 246.9417,
        wound: false,
        gauge: 1.45,
        wireGauge: '.016"',
        alpha: 0.33,
        eadgbeIndex: 4
    },
    {
        index: 2,
        stringNumber: 3,
        name: "G3",
        shortName: "G",
        label: "G3",
        fullName: "G3",
        octave: 3,
        openMidi: 55,
        freq: 195.9977,
        wound: true,
        gauge: 1.75,
        wireGauge: '.024"w',
        alpha: 0.37,
        eadgbeIndex: 3
    },
    {
        index: 3,
        stringNumber: 4,
        name: "D3",
        shortName: "D",
        label: "D3",
        fullName: "D3",
        octave: 3,
        openMidi: 50,
        freq: 146.8324,
        wound: true,
        gauge: 2.05,
        wireGauge: '.032"w',
        alpha: 0.41,
        eadgbeIndex: 2
    },
    {
        index: 4,
        stringNumber: 5,
        name: "A2",
        shortName: "A",
        label: "A2",
        fullName: "A2",
        octave: 2,
        openMidi: 45,
        freq: 110.0,
        wound: true,
        gauge: 2.35,
        wireGauge: '.042"w',
        alpha: 0.45,
        eadgbeIndex: 1
    },
    {
        index: 5,
        stringNumber: 6,
        name: "E2",
        shortName: "E",
        label: "E2",
        fullName: "E2",
        octave: 2,
        openMidi: 40,
        freq: 82.4069,
        wound: true,
        gauge: 2.6,
        wireGauge: '.053"w',
        alpha: 0.50,
        eadgbeIndex: 0
    }
];

// Open MIDI pitches in E-A-D-G-B-E chord-diagram order: [E2=40, A2=45, D3=50, G3=55, B3=59, E4=64]
export const EADGBE_OPEN_MIDIS = [40, 45, 50, 55, 59, 64];
export const EADGBE_STRING_NAMES = ["E2", "A2", "D3", "G3", "B3", "E4"];

/**
 * Canonical 5-color fretting finger palette (fingers 1–4 aligned with Piano & Ukulele,
 * Open `0` in Acoustic Pearl Ivory `#DCE3EC` to contrast against sage play-along feedback,
 * plus muted slate `-1`).
 */
export const GUITAR_FINGER_PALETTE = {
    0: {
        finger: 0,
        label: "O",
        diagramLabel: "O",
        shortLabel: "O",
        name: "Open",
        primary: "#DCE3EC",
        light: "#F1F5F9",
        dark: "#A9B5C6",
        text: "#0F172A"
    },
    1: {
        finger: 1,
        label: "1",
        diagramLabel: "1",
        shortLabel: "1",
        name: "Index",
        primary: "#F0C830",
        light: "#F8E080",
        dark: "#C89D14",
        text: "#FFFFFF"
    },
    2: {
        finger: 2,
        label: "2",
        diagramLabel: "2",
        shortLabel: "2",
        name: "Middle",
        primary: "#6848F8",
        light: "#B0A0F8",
        dark: "#4C2FD9",
        text: "#FFFFFF"
    },
    3: {
        finger: 3,
        label: "3",
        diagramLabel: "3",
        shortLabel: "3",
        name: "Ring",
        primary: "#4090F8",
        light: "#98D8F8",
        dark: "#256EE0",
        text: "#FFFFFF"
    },
    4: {
        finger: 4,
        label: "4",
        diagramLabel: "4",
        shortLabel: "4",
        name: "Pinky",
        primary: "#E86078",
        light: "#F0A8B8",
        dark: "#C93B56",
        text: "#FFFFFF"
    },
    [-1]: {
        finger: -1,
        label: "X",
        diagramLabel: "X",
        shortLabel: "X",
        name: "Muted",
        primary: "#64748B",
        light: "#94A3B8",
        dark: "#475569",
        text: "#CBD5E1"
    }
};

export function getGuitarFingerStyle(finger) {
    const f = Number(finger);
    if (f === -1) {
        return GUITAR_FINGER_PALETTE[-1];
    }
    if (Number.isInteger(f) && f >= 0 && f <= 4) {
        return GUITAR_FINGER_PALETTE[f];
    }
    return GUITAR_FINGER_PALETTE[0];
}

export function getGuitarFingerColor(finger) {
    return getGuitarFingerStyle(finger).primary;
}

/**
 * Converts a 6-element `[E2, A2, D3, G3, B3, E4]` chord-diagram array into tab-coordinate order
 * `[E4, B3, G3, D3, A2, E2]` (`stringIndex 0=E4 .. 5=E2`).
 */
export function eadgbeToTabOrder(arr) {
    if (!Array.isArray(arr) || arr.length < 6) return [-1, -1, -1, -1, -1, -1];
    return [arr[5], arr[4], arr[3], arr[2], arr[1], arr[0]];
}

/**
 * Converts a 6-element tab-order array `[E4, B3, G3, D3, A2, E2]` into traditional
 * `[E2, A2, D3, G3, B3, E4]` chord-diagram order.
 */
export function tabOrderToEadgbe(arr) {
    if (!Array.isArray(arr) || arr.length < 6) return [-1, -1, -1, -1, -1, -1];
    return [arr[5], arr[4], arr[3], arr[2], arr[1], arr[0]];
}

/** Maps E-A-D-G-B-E index (`0=E2 .. 5=E4`) to tab string index (`5=E2 .. 0=E4`). */
export function eadgbeIndexToTabString(eadgbeIdx) {
    return 5 - eadgbeIdx;
}

/** Maps tab string index (`0=E4 .. 5=E2`) to E-A-D-G-B-E index (`5=E4 .. 0=E2`). */
export function tabStringToEadgbeIndex(tabString) {
    return 5 - tabString;
}

/** Returns exact MIDI pitch (`openMidi + fret`) for a tab string index (`0..5`) and fret (`0..12`). */
export function getMidiForStringFret(tabString, fret) {
    const s = GUITAR_STRINGS[tabString];
    if (!s || fret === null || fret === undefined || fret < 0) return null;
    return s.openMidi + fret;
}

/**
 * Returns all playable `{ string, stringName, fret, pitch }` locations on the 12-fret guitar
 * for a given MIDI pitch (`40..76`).
 */
export function getPlayablePositionsForPitch(midi, maxFret = GUITAR_MAX_FRET) {
    const p = Math.round(Number(midi));
    const positions = [];
    for (let s = 0; s < GUITAR_STRINGS.length; s++) {
        const fret = p - GUITAR_STRINGS[s].openMidi;
        if (fret >= 0 && fret <= maxFret) {
            positions.push({
                string: s,
                stringName: GUITAR_STRINGS[s].name,
                fret,
                pitch: p
            });
        }
    }
    return positions;
}

const PC_TO_CANONICAL_ROOT = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

/**
 * Helper to construct normalized barre metadata with both EADGBE and Tab string spans.
 */
function _normalizeBarre(barre) {
    if (!barre || typeof barre !== "object") return null;
    const fromString = Number.isInteger(barre.fromString) ? barre.fromString : 0;
    const toString = Number.isInteger(barre.toString) ? barre.toString : 5;
    return {
        fret: barre.fret,
        finger: barre.finger || 1,
        fromString,
        toString,
        fromTabString: eadgbeIndexToTabString(fromString),
        toTabString: eadgbeIndexToTabString(toString)
    };
}

/**
 * Curated ergonomic 6-string Steel-String Acoustic Guitar Chord Shapes in standard `[E2, A2, D3, G3, B3, E4]`
 * chord-diagram order (`-1` = muted `X`, `0` = open `O`, `1..12` = fret).
 * Spans all 12 chromatic roots across 16 chord qualities + idiomatic slash chords & 7sus4 voicings (220+ curated entries).
 */
const RAW_GUITAR_CHORD_SHAPES = {
    // ── C family (root pc 0) ──
    "C":      { frets: [-1, 3, 2, 0, 1, 0], fingers: [-1, 3, 2, 0, 1, 0], difficulty: 1 },
    "Cm":     { frets: [-1, 3, 5, 5, 4, 3], fingers: [-1, 1, 3, 4, 2, 1], barre: { fret: 3, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C7":     { frets: [-1, 3, 2, 3, 1, 0], fingers: [-1, 3, 2, 4, 1, 0], difficulty: 2 },
    "Cmaj7":  { frets: [-1, 3, 2, 0, 0, 0], fingers: [-1, 3, 2, 0, 0, 0], difficulty: 1 },
    "Cm7":    { frets: [-1, 3, 5, 3, 4, 3], fingers: [-1, 1, 3, 1, 2, 1], barre: { fret: 3, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Csus2":  { frets: [-1, 3, 0, 0, 1, 3], fingers: [-1, 2, 0, 0, 1, 3], difficulty: 2 },
    "Csus4":  { frets: [-1, 3, 3, 0, 1, 1], fingers: [-1, 3, 4, 0, 1, 1], barre: { fret: 1, finger: 1, fromString: 4, toString: 5 }, difficulty: 2 },
    "C7sus4": { frets: [-1, 3, 3, 3, 1, 1], fingers: [-1, 2, 3, 4, 1, 1], barre: { fret: 1, finger: 1, fromString: 4, toString: 5 }, difficulty: 3 },
    "Cadd9":  { frets: [-1, 3, 2, 0, 3, 3], fingers: [-1, 2, 1, 0, 3, 4], difficulty: 1 },
    "C5":     { frets: [-1, 3, 5, 5, -1, -1], fingers: [-1, 1, 3, 4, -1, -1], difficulty: 2 },
    "Cdim":   { frets: [-1, 3, 4, 5, 4, -1], fingers: [-1, 1, 2, 4, 3, -1], difficulty: 3 },
    "Cdim7":  { frets: [-1, 3, 4, 2, 4, -1], fingers: [-1, 2, 3, 1, 4, -1], difficulty: 3 },
    "Caug":   { frets: [-1, 3, 2, 1, 1, 0], fingers: [-1, 4, 3, 1, 2, 0], difficulty: 3 },
    "C6":     { frets: [-1, 3, 2, 2, 1, 0], fingers: [-1, 4, 2, 3, 1, 0], difficulty: 2 },
    "Cm6":    { frets: [-1, 3, 1, 2, 1, 3], fingers: [-1, 3, 1, 2, 1, 4], barre: { fret: 1, finger: 1, fromString: 2, toString: 4 }, difficulty: 3 },
    "C9":     { frets: [-1, 3, 2, 3, 3, 3], fingers: [-1, 2, 1, 3, 3, 3], barre: { fret: 3, finger: 3, fromString: 3, toString: 5 }, difficulty: 3 },
    "Cm7b5":  { frets: [-1, 3, 4, 3, 4, -1], fingers: [-1, 1, 3, 2, 4, -1], difficulty: 3 },

    // ── C# / Db family (root pc 1) ──
    "C#":     { frets: [-1, 4, 6, 6, 6, 4], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 4, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C#m":    { frets: [-1, 4, 6, 6, 5, 4], fingers: [-1, 1, 3, 4, 2, 1], barre: { fret: 4, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C#7":    { frets: [-1, 4, 6, 4, 6, 4], fingers: [-1, 1, 3, 1, 4, 1], barre: { fret: 4, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C#maj7": { frets: [-1, 4, 6, 5, 6, 4], fingers: [-1, 1, 3, 2, 4, 1], barre: { fret: 4, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C#m7":   { frets: [-1, 4, 6, 4, 5, 4], fingers: [-1, 1, 3, 1, 2, 1], barre: { fret: 4, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C#sus2": { frets: [-1, 4, 6, 6, 4, 4], fingers: [-1, 1, 3, 4, 1, 1], barre: { fret: 4, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C#sus4": { frets: [-1, 4, 6, 6, 7, 4], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 4, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "C#add9": { frets: [-1, 4, 3, 1, 4, -1], fingers: [-1, 3, 2, 1, 4, -1], difficulty: 3 },
    "C#5":    { frets: [-1, 4, 6, 6, -1, -1], fingers: [-1, 1, 3, 4, -1, -1], difficulty: 2 },
    "C#dim":  { frets: [-1, 4, 5, 6, 5, -1], fingers: [-1, 1, 2, 4, 3, -1], difficulty: 3 },
    "C#dim7": { frets: [-1, 4, 5, 3, 5, -1], fingers: [-1, 2, 3, 1, 4, -1], difficulty: 3 },
    "C#aug":  { frets: [-1, 4, 3, 2, 2, -1], fingers: [-1, 4, 3, 1, 2, -1], difficulty: 3 },
    "C#6":    { frets: [-1, 4, 6, 6, 6, 6], fingers: [-1, 1, 3, 3, 3, 3], barre: { fret: 6, finger: 3, fromString: 2, toString: 5 }, difficulty: 3 },
    "C#m6":   { frets: [-1, 4, 2, 3, 2, 4], fingers: [-1, 3, 1, 2, 1, 4], barre: { fret: 2, finger: 1, fromString: 2, toString: 4 }, difficulty: 3 },
    "C#9":    { frets: [-1, 4, 3, 4, 4, 4], fingers: [-1, 2, 1, 3, 3, 3], barre: { fret: 4, finger: 3, fromString: 3, toString: 5 }, difficulty: 3 },
    "C#m7b5": { frets: [-1, 4, 5, 4, 5, -1], fingers: [-1, 1, 3, 2, 4, -1], difficulty: 3 },

    // ── D family (root pc 2) ──
    "D":      { frets: [-1, -1, 0, 2, 3, 2], fingers: [-1, -1, 0, 1, 3, 2], difficulty: 1 },
    "Dm":     { frets: [-1, -1, 0, 2, 3, 1], fingers: [-1, -1, 0, 2, 3, 1], difficulty: 1 },
    "D7":     { frets: [-1, -1, 0, 2, 1, 2], fingers: [-1, -1, 0, 2, 1, 3], difficulty: 1 },
    "Dmaj7":  { frets: [-1, -1, 0, 2, 2, 2], fingers: [-1, -1, 0, 1, 1, 1], barre: { fret: 2, finger: 1, fromString: 3, toString: 5 }, difficulty: 1 },
    "Dm7":    { frets: [-1, -1, 0, 2, 1, 1], fingers: [-1, -1, 0, 2, 1, 1], barre: { fret: 1, finger: 1, fromString: 4, toString: 5 }, difficulty: 2 },
    "Dsus2":  { frets: [-1, -1, 0, 2, 3, 0], fingers: [-1, -1, 0, 1, 3, 0], difficulty: 1 },
    "Dsus4":  { frets: [-1, -1, 0, 2, 3, 3], fingers: [-1, -1, 0, 1, 3, 4], difficulty: 1 },
    "D7sus4": { frets: [-1, -1, 0, 2, 1, 3], fingers: [-1, -1, 0, 2, 1, 4], difficulty: 2 },
    "Dadd9":  { frets: [-1, 5, 4, 2, 3, 0], fingers: [-1, 4, 3, 1, 2, 0], difficulty: 2 },
    "D5":     { frets: [-1, -1, 0, 2, 3, -1], fingers: [-1, -1, 0, 1, 3, -1], difficulty: 1 },
    "Ddim":   { frets: [-1, -1, 0, 1, 3, 1], fingers: [-1, -1, 0, 1, 4, 2], difficulty: 2 },
    "Ddim7":  { frets: [-1, -1, 0, 1, 0, 1], fingers: [-1, -1, 0, 1, 0, 2], difficulty: 2 },
    "Daug":   { frets: [-1, -1, 0, 3, 3, 2], fingers: [-1, -1, 0, 2, 3, 1], difficulty: 2 },
    "D6":     { frets: [-1, -1, 0, 2, 0, 2], fingers: [-1, -1, 0, 1, 0, 2], difficulty: 1 },
    "Dm6":    { frets: [-1, -1, 0, 2, 0, 1], fingers: [-1, -1, 0, 2, 0, 1], difficulty: 1 },
    "D9":     { frets: [-1, 5, 4, 5, 5, 5], fingers: [-1, 2, 1, 3, 3, 3], barre: { fret: 5, finger: 3, fromString: 3, toString: 5 }, difficulty: 3 },
    "Dm7b5":  { frets: [-1, -1, 0, 1, 1, 1], fingers: [-1, -1, 0, 1, 1, 1], barre: { fret: 1, finger: 1, fromString: 3, toString: 5 }, difficulty: 2 },

    // ── Eb / D# family (root pc 3) ──
    "Eb":     { frets: [-1, 6, 8, 8, 8, 6], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 6, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Ebm":    { frets: [-1, 6, 8, 8, 7, 6], fingers: [-1, 1, 3, 4, 2, 1], barre: { fret: 6, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Eb7":    { frets: [-1, 6, 8, 6, 8, 6], fingers: [-1, 1, 3, 1, 4, 1], barre: { fret: 6, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Ebmaj7": { frets: [-1, 6, 8, 7, 8, 6], fingers: [-1, 1, 3, 2, 4, 1], barre: { fret: 6, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Ebm7":   { frets: [-1, 6, 8, 6, 7, 6], fingers: [-1, 1, 3, 1, 2, 1], barre: { fret: 6, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Ebsus2": { frets: [-1, 6, 8, 8, 6, 6], fingers: [-1, 1, 3, 4, 1, 1], barre: { fret: 6, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Ebsus4": { frets: [-1, 6, 8, 8, 9, 6], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 6, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Ebadd9": { frets: [-1, 6, 5, 3, 6, -1], fingers: [-1, 3, 2, 1, 4, -1], difficulty: 3 },
    "Eb5":    { frets: [-1, 6, 8, 8, -1, -1], fingers: [-1, 1, 3, 4, -1, -1], difficulty: 2 },
    "Ebdim":  { frets: [-1, -1, 1, 2, 4, 2], fingers: [-1, -1, 1, 2, 4, 3], difficulty: 3 },
    "Ebdim7": { frets: [-1, -1, 1, 2, 1, 2], fingers: [-1, -1, 1, 3, 2, 4], difficulty: 2 },
    "Ebaug":  { frets: [-1, -1, 1, 4, 4, 3], fingers: [-1, -1, 1, 3, 4, 2], difficulty: 3 },
    "Eb6":    { frets: [-1, -1, 1, 3, 1, 3], fingers: [-1, -1, 1, 3, 1, 4], barre: { fret: 1, finger: 1, fromString: 2, toString: 4 }, difficulty: 2 },
    "Ebm6":   { frets: [-1, -1, 1, 3, 1, 2], fingers: [-1, -1, 1, 3, 1, 2], barre: { fret: 1, finger: 1, fromString: 2, toString: 4 }, difficulty: 2 },
    "Eb9":    { frets: [-1, 6, 5, 6, 6, 6], fingers: [-1, 2, 1, 3, 3, 3], barre: { fret: 6, finger: 3, fromString: 3, toString: 5 }, difficulty: 3 },
    "Ebm7b5": { frets: [-1, -1, 1, 2, 2, 2], fingers: [-1, -1, 1, 2, 3, 4], difficulty: 2 },

    // ── E family (root pc 4) ──
    "E":      { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0], difficulty: 1 },
    "Em":     { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0], difficulty: 1 },
    "E7":     { frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0], difficulty: 1 },
    "Emaj7":  { frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0], difficulty: 2 },
    "Em7":    { frets: [0, 2, 0, 0, 0, 0], fingers: [0, 2, 0, 0, 0, 0], difficulty: 1 },
    "Esus2":  { frets: [0, 2, 4, 4, 0, 0], fingers: [0, 1, 3, 4, 0, 0], difficulty: 2 },
    "Esus4":  { frets: [0, 2, 2, 2, 0, 0], fingers: [0, 1, 2, 3, 0, 0], difficulty: 1 },
    "E7sus4": { frets: [0, 2, 0, 2, 0, 0], fingers: [0, 2, 0, 3, 0, 0], difficulty: 1 },
    "Eadd9":  { frets: [0, 2, 2, 1, 0, 2], fingers: [0, 2, 3, 1, 0, 4], difficulty: 2 },
    "E5":     { frets: [0, 2, 2, -1, -1, -1], fingers: [0, 1, 2, -1, -1, -1], difficulty: 1 },
    "Edim":   { frets: [0, 1, 2, 0, -1, -1], fingers: [0, 1, 2, 0, -1, -1], difficulty: 2 },
    "Edim7":  { frets: [-1, -1, 2, 3, 2, 3], fingers: [-1, -1, 1, 3, 2, 4], difficulty: 2 },
    "Eaug":   { frets: [-1, -1, 2, 1, 1, 0], fingers: [-1, -1, 3, 1, 2, 0], difficulty: 2 },
    "E6":     { frets: [0, 2, 2, 1, 2, 0], fingers: [0, 2, 3, 1, 4, 0], difficulty: 2 },
    "Em6":    { frets: [0, 2, 2, 0, 2, 0], fingers: [0, 1, 2, 0, 3, 0], difficulty: 2 },
    "E9":     { frets: [0, 2, 0, 1, 0, 2], fingers: [0, 2, 0, 1, 0, 3], difficulty: 2 },
    "Em7b5":  { frets: [0, 1, 2, 0, 3, 0], fingers: [0, 1, 2, 0, 4, 0], difficulty: 2 },

    // ── F family (root pc 5) ──
    "F":      { frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 1, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Fm":     { frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 1, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "F7":     { frets: [1, 3, 1, 2, 1, 1], fingers: [1, 3, 1, 2, 1, 1], barre: { fret: 1, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Fmaj7":  { frets: [-1, -1, 3, 2, 1, 0], fingers: [-1, -1, 3, 2, 1, 0], difficulty: 1 },
    "Fm7":    { frets: [1, 3, 1, 1, 1, 1], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 1, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Fsus2":  { frets: [-1, -1, 3, 0, 1, 1], fingers: [-1, -1, 3, 0, 1, 1], barre: { fret: 1, finger: 1, fromString: 4, toString: 5 }, difficulty: 2 },
    "Fsus4":  { frets: [1, 3, 3, 3, 1, 1], fingers: [1, 2, 3, 4, 1, 1], barre: { fret: 1, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Fadd9":  { frets: [-1, -1, 3, 2, 1, 3], fingers: [-1, -1, 3, 2, 1, 4], difficulty: 2 },
    "F5":     { frets: [1, 3, 3, -1, -1, -1], fingers: [1, 3, 4, -1, -1, -1], difficulty: 2 },
    "Fdim":   { frets: [1, 2, 3, 1, -1, -1], fingers: [1, 3, 4, 2, -1, -1], difficulty: 3 },
    "Fdim7":  { frets: [-1, -1, 3, 4, 3, 4], fingers: [-1, -1, 1, 3, 2, 4], difficulty: 2 },
    "Faug":   { frets: [-1, -1, 3, 2, 2, 1], fingers: [-1, -1, 4, 2, 3, 1], difficulty: 2 },
    "F6":     { frets: [-1, -1, 3, 2, 3, 1], fingers: [-1, -1, 3, 2, 4, 1], difficulty: 2 },
    "Fm6":    { frets: [-1, -1, 3, 1, 3, 1], fingers: [-1, -1, 3, 1, 4, 1], barre: { fret: 1, finger: 1, fromString: 3, toString: 5 }, difficulty: 2 },
    "F9":     { frets: [1, 3, 1, 2, 1, 3], fingers: [1, 3, 1, 2, 1, 4], barre: { fret: 1, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Fm7b5":  { frets: [-1, -1, 3, 4, 4, 4], fingers: [-1, -1, 1, 2, 3, 4], difficulty: 2 },

    // ── F# / Gb family (root pc 6) ──
    "F#":     { frets: [2, 4, 4, 3, 2, 2], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 2, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "F#m":    { frets: [2, 4, 4, 2, 2, 2], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 2, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "F#7":    { frets: [2, 4, 2, 3, 2, 2], fingers: [1, 3, 1, 2, 1, 1], barre: { fret: 2, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "F#maj7": { frets: [-1, -1, 4, 3, 2, 1], fingers: [-1, -1, 4, 3, 2, 1], difficulty: 2 },
    "F#m7":   { frets: [2, 4, 2, 2, 2, 2], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 2, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "F#sus2": { frets: [-1, -1, 4, 1, 2, 2], fingers: [-1, -1, 4, 1, 2, 3], difficulty: 3 },
    "F#sus4": { frets: [2, 4, 4, 4, 2, 2], fingers: [1, 2, 3, 4, 1, 1], barre: { fret: 2, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "F#add9": { frets: [-1, -1, 4, 3, 2, 4], fingers: [-1, -1, 3, 2, 1, 4], difficulty: 3 },
    "F#5":    { frets: [2, 4, 4, -1, -1, -1], fingers: [1, 3, 4, -1, -1, -1], difficulty: 2 },
    "F#dim":  { frets: [2, 3, 4, 2, -1, -1], fingers: [1, 3, 4, 2, -1, -1], difficulty: 3 },
    "F#dim7": { frets: [-1, -1, 4, 5, 4, 5], fingers: [-1, -1, 1, 3, 2, 4], difficulty: 3 },
    "F#aug":  { frets: [-1, -1, 4, 3, 3, 2], fingers: [-1, -1, 4, 2, 3, 1], difficulty: 3 },
    "F#6":    { frets: [-1, -1, 4, 3, 4, 2], fingers: [-1, -1, 3, 2, 4, 1], difficulty: 3 },
    "F#m6":   { frets: [-1, -1, 4, 2, 4, 2], fingers: [-1, -1, 3, 1, 4, 1], barre: { fret: 2, finger: 1, fromString: 3, toString: 5 }, difficulty: 3 },
    "F#9":    { frets: [2, 4, 2, 3, 2, 4], fingers: [1, 3, 1, 2, 1, 4], barre: { fret: 2, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "F#m7b5": { frets: [-1, -1, 4, 5, 5, 5], fingers: [-1, -1, 1, 2, 3, 4], difficulty: 3 },

    // ── G family (root pc 7) ──
    "G":      { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3], difficulty: 1 },
    "Gm":     { frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 3, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "G7":     { frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1], difficulty: 1 },
    "Gmaj7":  { frets: [3, 2, 0, 0, 0, 2], fingers: [3, 1, 0, 0, 0, 2], difficulty: 1 },
    "Gm7":    { frets: [3, 5, 3, 3, 3, 3], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 3, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Gsus2":  { frets: [3, 0, 0, 0, 3, 3], fingers: [2, 0, 0, 0, 3, 4], difficulty: 1 },
    "Gsus4":  { frets: [3, 3, 0, 0, 1, 3], fingers: [2, 3, 0, 0, 1, 4], difficulty: 2 },
    "G7sus4": { frets: [3, 3, 0, 0, 1, 1], fingers: [3, 4, 0, 0, 1, 1], barre: { fret: 1, finger: 1, fromString: 4, toString: 5 }, difficulty: 2 },
    "Gadd9":  { frets: [3, 0, 0, 2, 0, 3], fingers: [2, 0, 0, 1, 0, 3], difficulty: 1 },
    "G5":     { frets: [3, 5, 5, -1, -1, -1], fingers: [1, 3, 4, -1, -1, -1], difficulty: 2 },
    "Gdim":   { frets: [3, 4, 5, 3, -1, -1], fingers: [1, 3, 4, 2, -1, -1], difficulty: 3 },
    "Gdim7":  { frets: [-1, -1, 5, 6, 5, 6], fingers: [-1, -1, 1, 3, 2, 4], difficulty: 3 },
    "Gaug":   { frets: [3, 2, 1, 0, 0, 3], fingers: [3, 2, 1, 0, 0, 4], difficulty: 2 },
    "G6":     { frets: [3, 2, 0, 0, 0, 0], fingers: [2, 1, 0, 0, 0, 0], difficulty: 1 },
    "Gm6":    { frets: [3, 1, 0, 0, 3, 0], fingers: [2, 1, 0, 0, 3, 0], difficulty: 2 },
    "G9":     { frets: [3, 0, 0, 2, 0, 1], fingers: [3, 0, 0, 2, 0, 1], difficulty: 2 },
    "Gm7b5":  { frets: [-1, -1, 5, 6, 6, 6], fingers: [-1, -1, 1, 2, 3, 4], difficulty: 3 },

    // ── Ab / G# family (root pc 8) ──
    "Ab":     { frets: [4, 6, 6, 5, 4, 4], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 4, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Abm":    { frets: [4, 6, 6, 4, 4, 4], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 4, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Ab7":    { frets: [4, 6, 4, 5, 4, 4], fingers: [1, 3, 1, 2, 1, 1], barre: { fret: 4, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Abmaj7": { frets: [-1, -1, 6, 5, 4, 3], fingers: [-1, -1, 4, 3, 2, 1], difficulty: 3 },
    "Abm7":   { frets: [4, 6, 4, 4, 4, 4], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 4, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Absus2": { frets: [-1, -1, 6, 3, 4, 4], fingers: [-1, -1, 4, 1, 2, 3], difficulty: 3 },
    "Absus4": { frets: [4, 6, 6, 6, 4, 4], fingers: [1, 2, 3, 4, 1, 1], barre: { fret: 4, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Abadd9": { frets: [-1, -1, 6, 5, 4, 6], fingers: [-1, -1, 3, 2, 1, 4], difficulty: 3 },
    "Ab5":    { frets: [4, 6, 6, -1, -1, -1], fingers: [1, 3, 4, -1, -1, -1], difficulty: 2 },
    "Abdim":  { frets: [4, 5, 6, 4, -1, -1], fingers: [1, 3, 4, 2, -1, -1], difficulty: 3 },
    "Abdim7": { frets: [-1, -1, 6, 7, 6, 7], fingers: [-1, -1, 1, 3, 2, 4], difficulty: 3 },
    "Abaug":  { frets: [-1, -1, 6, 5, 5, 4], fingers: [-1, -1, 4, 2, 3, 1], difficulty: 3 },
    "Ab6":    { frets: [-1, -1, 6, 5, 6, 4], fingers: [-1, -1, 3, 2, 4, 1], difficulty: 3 },
    "Abm6":   { frets: [-1, -1, 6, 4, 6, 4], fingers: [-1, -1, 3, 1, 4, 1], barre: { fret: 4, finger: 1, fromString: 3, toString: 5 }, difficulty: 3 },
    "Ab9":    { frets: [4, 6, 4, 5, 4, 6], fingers: [1, 3, 1, 2, 1, 4], barre: { fret: 4, finger: 1, fromString: 0, toString: 5 }, difficulty: 3 },
    "Abm7b5": { frets: [-1, -1, 6, 7, 7, 7], fingers: [-1, -1, 1, 2, 3, 4], difficulty: 3 },

    // ── A family (root pc 9) ──
    "A":      { frets: [-1, 0, 2, 2, 2, 0], fingers: [-1, 0, 1, 2, 3, 0], difficulty: 1 },
    "Am":     { frets: [-1, 0, 2, 2, 1, 0], fingers: [-1, 0, 2, 3, 1, 0], difficulty: 1 },
    "A7":     { frets: [-1, 0, 2, 0, 2, 0], fingers: [-1, 0, 2, 0, 3, 0], difficulty: 1 },
    "Amaj7":  { frets: [-1, 0, 2, 1, 2, 0], fingers: [-1, 0, 2, 1, 3, 0], difficulty: 1 },
    "Am7":    { frets: [-1, 0, 2, 0, 1, 0], fingers: [-1, 0, 2, 0, 1, 0], difficulty: 1 },
    "Asus2":  { frets: [-1, 0, 2, 2, 0, 0], fingers: [-1, 0, 2, 3, 0, 0], difficulty: 1 },
    "Asus4":  { frets: [-1, 0, 2, 2, 3, 0], fingers: [-1, 0, 1, 2, 3, 0], difficulty: 1 },
    "A7sus4": { frets: [-1, 0, 2, 0, 3, 0], fingers: [-1, 0, 2, 0, 3, 0], difficulty: 1 },
    "Aadd9":  { frets: [-1, 0, 2, 4, 2, 0], fingers: [-1, 0, 1, 4, 2, 0], difficulty: 2 },
    "A5":     { frets: [-1, 0, 2, 2, -1, -1], fingers: [-1, 0, 1, 2, -1, -1], difficulty: 1 },
    "Adim":   { frets: [-1, 0, 1, 2, 1, -1], fingers: [-1, 0, 1, 3, 2, -1], difficulty: 2 },
    "Adim7":  { frets: [-1, 0, 1, 2, 1, 2], fingers: [-1, 0, 1, 3, 2, 4], difficulty: 2 },
    "Aaug":   { frets: [-1, 0, 3, 2, 2, 1], fingers: [-1, 0, 4, 2, 3, 1], difficulty: 2 },
    "A6":     { frets: [-1, 0, 2, 2, 2, 2], fingers: [-1, 0, 1, 1, 1, 1], barre: { fret: 2, finger: 1, fromString: 2, toString: 5 }, difficulty: 2 },
    "Am6":    { frets: [-1, 0, 2, 2, 1, 2], fingers: [-1, 0, 2, 3, 1, 4], difficulty: 2 },
    "A9":     { frets: [-1, 0, 2, 4, 2, 3], fingers: [-1, 0, 1, 4, 1, 2], barre: { fret: 2, finger: 1, fromString: 2, toString: 4 }, difficulty: 2 },
    "Am7b5":  { frets: [-1, 0, 1, 0, 1, -1], fingers: [-1, 0, 1, 0, 2, -1], difficulty: 1 },

    // ── Bb / A# family (root pc 10) ──
    "Bb":     { frets: [-1, 1, 3, 3, 3, 1], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 1, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bbm":    { frets: [-1, 1, 3, 3, 2, 1], fingers: [-1, 1, 3, 4, 2, 1], barre: { fret: 1, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bb7":    { frets: [-1, 1, 3, 1, 3, 1], fingers: [-1, 1, 3, 1, 4, 1], barre: { fret: 1, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bbmaj7": { frets: [-1, 1, 3, 2, 3, 1], fingers: [-1, 1, 3, 2, 4, 1], barre: { fret: 1, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bbm7":   { frets: [-1, 1, 3, 1, 2, 1], fingers: [-1, 1, 3, 1, 2, 1], barre: { fret: 1, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bbsus2": { frets: [-1, 1, 3, 3, 1, 1], fingers: [-1, 1, 3, 4, 1, 1], barre: { fret: 1, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bbsus4": { frets: [-1, 1, 3, 3, 4, 1], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 1, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bbadd9": { frets: [-1, -1, 8, 7, 6, 8], fingers: [-1, -1, 3, 2, 1, 4], difficulty: 3 },
    "Bb5":    { frets: [-1, 1, 3, 3, -1, -1], fingers: [-1, 1, 3, 4, -1, -1], difficulty: 2 },
    "Bbdim":  { frets: [-1, 1, 2, 3, 2, -1], fingers: [-1, 1, 2, 4, 3, -1], difficulty: 3 },
    "Bbdim7": { frets: [-1, 1, 2, 0, 2, 0], fingers: [-1, 1, 2, 0, 3, 0], difficulty: 2 },
    "Bbaug":  { frets: [-1, 1, 0, 3, 3, 2], fingers: [-1, 1, 0, 3, 4, 2], difficulty: 3 },
    "Bb6":    { frets: [-1, 1, 3, 3, 3, 3], fingers: [-1, 1, 3, 3, 3, 3], barre: { fret: 3, finger: 3, fromString: 2, toString: 5 }, difficulty: 3 },
    "Bbm6":   { frets: [-1, 1, 3, 0, 2, 1], fingers: [-1, 1, 4, 0, 2, 1], difficulty: 3 },
    "Bb9":    { frets: [6, 8, 6, 7, 6, 8], fingers: [1, 3, 1, 2, 1, 4], barre: { fret: 6, finger: 1, fromString: 0, toString: 5 }, difficulty: 4 },
    "Bbm7b5": { frets: [-1, 1, 2, 1, 2, -1], fingers: [-1, 1, 3, 2, 4, -1], difficulty: 2 },

    // ── B family (root pc 11) ──
    "B":      { frets: [-1, 2, 4, 4, 4, 2], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 2, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bm":     { frets: [-1, 2, 4, 4, 3, 2], fingers: [-1, 1, 3, 4, 2, 1], barre: { fret: 2, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "B7":     { frets: [-1, 2, 1, 2, 0, 2], fingers: [-1, 2, 1, 3, 0, 4], difficulty: 2 },
    "Bmaj7":  { frets: [-1, 2, 4, 3, 4, 2], fingers: [-1, 1, 3, 2, 4, 1], barre: { fret: 2, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bm7":    { frets: [-1, 2, 4, 2, 3, 2], fingers: [-1, 1, 3, 1, 2, 1], barre: { fret: 2, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bsus2":  { frets: [-1, 2, 4, 4, 2, 2], fingers: [-1, 1, 3, 4, 1, 1], barre: { fret: 2, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Bsus4":  { frets: [-1, 2, 4, 4, 5, 2], fingers: [-1, 1, 2, 3, 4, 1], barre: { fret: 2, finger: 1, fromString: 1, toString: 5 }, difficulty: 3 },
    "Badd9":  { frets: [-1, -1, 9, 8, 7, 9], fingers: [-1, -1, 3, 2, 1, 4], difficulty: 4 },
    "B5":     { frets: [-1, 2, 4, 4, -1, -1], fingers: [-1, 1, 3, 4, -1, -1], difficulty: 2 },
    "Bdim":   { frets: [-1, 2, 3, 4, 3, -1], fingers: [-1, 1, 2, 4, 3, -1], difficulty: 3 },
    "Bdim7":  { frets: [-1, 2, 3, 1, 3, -1], fingers: [-1, 2, 3, 1, 4, -1], difficulty: 2 },
    "Baug":   { frets: [-1, 2, 1, 0, 0, 3], fingers: [-1, 2, 1, 0, 0, 4], difficulty: 2 },
    "B6":     { frets: [-1, 2, 4, 4, 4, 4], fingers: [-1, 1, 3, 3, 3, 3], barre: { fret: 4, finger: 3, fromString: 2, toString: 5 }, difficulty: 3 },
    "Bm6":    { frets: [-1, 2, 0, 1, 0, 2], fingers: [-1, 2, 0, 1, 0, 3], difficulty: 2 },
    "B9":     { frets: [-1, 2, 1, 2, 2, 2], fingers: [-1, 2, 1, 3, 3, 3], barre: { fret: 2, finger: 3, fromString: 3, toString: 5 }, difficulty: 3 },
    "Bm7b5":  { frets: [-1, 2, 3, 2, 3, -1], fingers: [-1, 1, 3, 2, 4, -1], difficulty: 2 },

    // ── Idiomatic Acoustic Slash Chords (true voice-led bass on E2/A2/D3) ──
    "D/F#":   { frets: [2, 0, 0, 2, 3, 2], fingers: [1, 0, 0, 2, 4, 3], difficulty: 2 },
    "G/B":    { frets: [-1, 2, 0, 0, 3, 3], fingers: [-1, 1, 0, 0, 3, 4], difficulty: 2 },
    "C/G":    { frets: [3, 3, 2, 0, 1, 0], fingers: [3, 4, 2, 0, 1, 0], difficulty: 2 },
    "C/E":    { frets: [0, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], difficulty: 1 },
    "Am/G":   { frets: [3, 0, 2, 2, 1, 0], fingers: [4, 0, 2, 3, 1, 0], difficulty: 2 },
    "Am/E":   { frets: [0, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], difficulty: 1 },
    "Em/D":   { frets: [-1, -1, 0, 0, 0, 0], fingers: [-1, -1, 0, 0, 0, 0], difficulty: 1 },
    "Em/B":   { frets: [-1, 2, 2, 0, 0, 0], fingers: [-1, 2, 3, 0, 0, 0], difficulty: 1 },
    "Em/G":   { frets: [3, 2, 2, 0, 0, 0], fingers: [3, 1, 2, 0, 0, 0], difficulty: 2 },
    "G/D":    { frets: [-1, -1, 0, 0, 0, 3], fingers: [-1, -1, 0, 0, 0, 3], difficulty: 1 },
    "D/A":    { frets: [-1, 0, 0, 2, 3, 2], fingers: [-1, 0, 0, 1, 3, 2], difficulty: 1 },
    "D/C":    { frets: [-1, 3, 0, 2, 3, 2], fingers: [-1, 3, 0, 1, 4, 2], difficulty: 2 },
    "F/C":    { frets: [-1, 3, 3, 2, 1, 1], fingers: [-1, 3, 4, 2, 1, 1], barre: { fret: 1, finger: 1, fromString: 4, toString: 5 }, difficulty: 2 },
    "F/A":    { frets: [-1, 0, 3, 2, 1, 1], fingers: [-1, 0, 3, 2, 1, 1], barre: { fret: 1, finger: 1, fromString: 4, toString: 5 }, difficulty: 2 },
    "A/C#":   { frets: [-1, 4, 2, 2, 2, 0], fingers: [-1, 3, 1, 1, 1, 0], barre: { fret: 2, finger: 1, fromString: 2, toString: 4 }, difficulty: 2 },
    "A/E":    { frets: [0, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], difficulty: 1 },
    "E/G#":   { frets: [-1, -1, 6, 4, 5, 4], fingers: [-1, -1, 3, 1, 2, 1], barre: { fret: 4, finger: 1, fromString: 3, toString: 5 }, difficulty: 3 },
    "E/B":    { frets: [-1, 2, 2, 1, 0, 0], fingers: [-1, 2, 3, 1, 0, 0], difficulty: 1 },
    "B/D#":   { frets: [-1, 6, 4, 4, 4, -1], fingers: [-1, 3, 1, 1, 1, -1], barre: { fret: 4, finger: 1, fromString: 2, toString: 4 }, difficulty: 3 },
    "Dm/F":   { frets: [-1, -1, 3, 2, 3, 1], fingers: [-1, -1, 3, 2, 4, 1], difficulty: 2 },
    "Dm/C":   { frets: [-1, 3, 0, 2, 3, 1], fingers: [-1, 3, 0, 2, 4, 1], difficulty: 2 },
    "Dm/A":   { frets: [-1, 0, 0, 2, 3, 1], fingers: [-1, 0, 0, 2, 3, 1], difficulty: 1 },
    "F#m/E":  { frets: [0, 4, 4, 2, 2, 2], fingers: [0, 3, 4, 1, 1, 1], barre: { fret: 2, finger: 1, fromString: 3, toString: 5 }, difficulty: 3 },
    "Bb/D":   { frets: [-1, -1, 0, 3, 3, 1], fingers: [-1, -1, 0, 2, 3, 1], difficulty: 2 }
};

function _buildChordRecord(symbol, canonicalSymbol, raw, parsed) {
    const fretsEADGBE = raw.frets.slice(0, 6);
    const fingersEADGBE = raw.fingers.slice(0, 6);
    const fretsTab = eadgbeToTabOrder(fretsEADGBE);
    const fingersTab = eadgbeToTabOrder(fingersEADGBE);
    const pitchesEADGBE = fretsEADGBE.map((f, idx) => (f >= 0 ? EADGBE_OPEN_MIDIS[idx] + f : null));
    const pitchesTab = eadgbeToTabOrder(pitchesEADGBE);

    const mutedStrings = [];
    let bassStringIdx = -1;
    let soundingCount = 0;
    const posFrets = [];

    for (let i = 0; i < 6; i++) {
        const f = fretsEADGBE[i];
        if (f < 0) {
            mutedStrings.push(i);
        } else {
            soundingCount++;
            if (bassStringIdx === -1) bassStringIdx = i;
            if (f > 0) posFrets.push(f);
        }
    }

    const minPos = posFrets.length > 0 ? Math.min(...posFrets) : 0;
    const maxPos = posFrets.length > 0 ? Math.max(...posFrets) : 0;
    const baseFret = maxPos > 4 ? minPos : 1;

    return {
        symbol,
        canonicalSymbol,
        rootPc: parsed ? parsed.rootPc : 0,
        quality: parsed ? parsed.quality : "maj",
        frets: fretsEADGBE,
        fingers: fingersEADGBE,
        fretsEADGBE,
        fingersEADGBE,
        fretsTab,
        fingersTab,
        pitchesEADGBE,
        pitchesTab,
        mutedStrings,
        bassStringIdx,
        soundingCount,
        barre: _normalizeBarre(raw.barre),
        baseFret,
        difficulty: raw.difficulty || 2
    };
}

/**
 * Assigns ergonomic fretting fingers (`-1` muted, `0` open, `1..4` fretted) and detects
 * full or partial barres for any 6-string `[E2, A2, D3, G3, B3, E4]` fret array.
 */
export function assignChordFingers(fretsEADGBE) {
    const fingers = [-1, -1, -1, -1, -1, -1];
    const fretted = [];

    for (let i = 0; i < 6; i++) {
        const f = fretsEADGBE[i];
        if (f < 0 || f === null || f === undefined) {
            fingers[i] = -1;
        } else if (f === 0) {
            fingers[i] = 0;
        } else {
            fingers[i] = 1;
            fretted.push({ idx: i, fret: f });
        }
    }

    if (fretted.length === 0) {
        return { fingers, barre: null };
    }

    const minFret = Math.min(...fretted.map((x) => x.fret));
    const minItems = fretted.filter((x) => x.fret === minFret);
    const minCount = minItems.length;

    // Check whether an index barre across minItems is physically unobstructed (no open string inside span)
    let canBarreMin = false;
    let barreFrom = -1;
    let barreTo = -1;
    if (minCount >= 2) {
        barreFrom = minItems[0].idx;
        barreTo = minItems[minItems.length - 1].idx;
        let obstructedByOpen = false;
        for (let s = barreFrom; s <= barreTo; s++) {
            if (fretsEADGBE[s] === 0) {
                obstructedByOpen = true;
                break;
            }
        }
        if (!obstructedByOpen) {
            const adjacentPair = minCount === 2 && barreTo - barreFrom === 1 && barreFrom >= 3;
            canBarreMin = fretted.length > 4 || minCount >= 3 || (minCount >= 2 && fretted.length >= 4) || adjacentPair;
        }
    }

    if (canBarreMin) {
        const barre = _normalizeBarre({
            fret: minFret,
            finger: 1,
            fromString: barreFrom,
            toString: barreTo
        });
        const remaining = [];
        for (const item of fretted) {
            if (item.fret === minFret && item.idx >= barreFrom && item.idx <= barreTo) {
                fingers[item.idx] = 1;
            } else {
                remaining.push(item);
            }
        }
        remaining.sort((a, b) => (a.fret - b.fret) || (a.idx - b.idx));
        let nextFinger = 2;
        for (const item of remaining) {
            const rel = Math.min(4, Math.max(nextFinger, 1 + (item.fret - minFret)));
            fingers[item.idx] = rel;
            nextFinger = Math.min(4, rel + 1);
        }
        return { fingers, barre };
    }

    // Standard non-barre ergonomic finger assignment
    fretted.sort((a, b) => (a.fret - b.fret) || (a.idx - b.idx));
    const maxFret = fretted[fretted.length - 1].fret;
    const openPos = maxFret <= 4 && minFret <= 2;

    if (openPos && fretted.length <= 4) {
        const used = new Set();
        for (const item of fretted) {
            let f = Math.min(4, Math.max(1, item.fret));
            while (used.has(f) && f < 4) f++;
            while (used.has(f) && f > 1) f--;
            fingers[item.idx] = f;
            used.add(f);
        }
    } else {
        for (let k = 0; k < fretted.length; k++) {
            const item = fretted[k];
            const offset = item.fret - minFret;
            fingers[item.idx] = Math.min(4, Math.max(k + 1, 1 + offset));
        }
    }

    return { fingers, barre: null };
}

/**
 * Algorithmic Fallback Voicer: generates an ergonomic, musically verified 4/5/6-string
 * `[E2, A2, D3, G3, B3, E4]` voicing for ANY arbitrary chord symbol (e.g. `Ebmaj9`,
 * `G#m7b5`, `A7sus4`, `D/C`, `F#13`).
 */
export function voiceGuitarChord(symbol) {
    const parsed = parseChordSymbol(symbol, 0);
    const rootPc = parsed.rootPc;
    const bassPc = parsed.bassPc !== undefined ? parsed.bassPc : rootPc;
    const targetPcs = new Set(parsed.intervals.map((iv) => (rootPc + iv) % 12));
    targetPcs.add(bassPc);

    const requiredPcs = new Set([rootPc, bassPc]);
    for (const iv of parsed.intervals) {
        const m = iv % 12;
        if (m === 3 || m === 4 || m === 2 || m === 5 || m === 6 || m === 8 || m === 9 || m === 10 || m === 11) {
            requiredPcs.add((rootPc + m) % 12);
        }
    }

    // Precompute allowed fret -> pc on each string (0..12)
    const allowedByString = EADGBE_OPEN_MIDIS.map((openMidi) => {
        const frets = [];
        for (let f = 0; f <= GUITAR_MAX_FRET; f++) {
            const pc = (openMidi + f) % 12;
            if (targetPcs.has(pc)) {
                frets.push({ fret: f, pc });
            }
        }
        return frets;
    });

    let bestScore = Infinity;
    let bestFrets = [-1, 3, 2, 0, 1, 0];

    // Evaluate contiguous 6-string (bass=0), 5-string (bass=1), and 4-string (bass=2) voicings
    for (let bassStart = 0; bassStart <= 2; bassStart++) {
        const bassCandidates = allowedByString[bassStart].filter((c) => c.pc === bassPc && c.fret <= 10);
        const effectiveBass = bassCandidates.length > 0
            ? bassCandidates
            : allowedByString[bassStart].filter((c) => c.pc === rootPc && c.fret <= 10);

        for (const bCand of effectiveBass) {
            const fBass = bCand.fret;
            // Candidate fret-box starts (`winStart .. winStart + 3`)
            const winStarts = [];
            if (fBass === 0) {
                winStarts.push(1);
            } else {
                const lo = Math.max(1, fBass - 3);
                const hi = Math.min(GUITAR_MAX_FRET - 3, fBass);
                for (let ws = lo; ws <= hi; ws++) winStarts.push(ws);
                if (winStarts.length === 0) winStarts.push(Math.max(1, Math.min(GUITAR_MAX_FRET - 3, fBass)));
            }

            for (const ws of winStarts) {
                const we = Math.min(GUITAR_MAX_FRET, ws + 3);
                // Per-string choices for bassStart+1 .. 5
                const perStr = [];
                let validWindow = true;
                for (let s = bassStart + 1; s < 6; s++) {
                    const opts = allowedByString[s].filter(
                        (c) => (c.fret === 0 && ws <= 2) || (c.fret >= ws && c.fret <= we)
                    );
                    if (opts.length === 0) {
                        // Allow muting high E on 4/5-string voicings only if >= 4 strings remain
                        if (s === 5 && (5 - bassStart) >= 4) {
                            perStr.push([{ fret: -1, pc: -1 }]);
                        } else {
                            validWindow = false;
                            break;
                        }
                    } else {
                        perStr.push(opts);
                    }
                }
                if (!validWindow) continue;

                const cur = [-1, -1, -1, -1, -1, -1];
                cur[bassStart] = fBass;

                const search = (offset) => {
                    const s = bassStart + 1 + offset;
                    if (s === 6) {
                        let minPos = 99;
                        let maxPos = 0;
                        let frettedCount = 0;
                        let openCount = 0;
                        let soundingCount = 0;
                        const present = new Set();

                        for (let i = 0; i < 6; i++) {
                            const f = cur[i];
                            if (f >= 0) {
                                soundingCount++;
                                present.add((EADGBE_OPEN_MIDIS[i] + f) % 12);
                                if (f === 0) {
                                    openCount++;
                                } else {
                                    frettedCount++;
                                    if (f < minPos) minPos = f;
                                    if (f > maxPos) maxPos = f;
                                }
                            }
                        }

                        const span = frettedCount > 0 ? (maxPos - minPos) : 0;
                        if (span > 3) return;

                        let missingReq = 0;
                        for (const rpc of requiredPcs) {
                            if (!present.has(rpc)) missingReq++;
                        }
                        let missingTarget = 0;
                        for (const tpc of targetPcs) {
                            if (!present.has(tpc)) missingTarget++;
                        }

                        // Verify hand feasibility when > 4 fretted strings (requires clean unobstructed barre at minPos)
                        let infeasiblePenalty = 0;
                        if (frettedCount > 4) {
                            const minIndices = [];
                            for (let i = 0; i < 6; i++) {
                                if (cur[i] === minPos) minIndices.push(i);
                            }
                            const nonMinCount = frettedCount - minIndices.length;
                            let openInside = false;
                            if (minIndices.length >= 2) {
                                for (let i = minIndices[0]; i <= minIndices[minIndices.length - 1]; i++) {
                                    if (cur[i] === 0) {
                                        openInside = true;
                                        break;
                                    }
                                }
                            }
                            if (minIndices.length < 2 || openInside || nonMinCount > 3) {
                                infeasiblePenalty = 200;
                            }
                        }

                        let score = infeasiblePenalty + missingReq * 50 + missingTarget * 14;
                        score += frettedCount > 0 ? (minPos * 1.8 + maxPos * 0.7) : 0;
                        score += span * 2.4 + frettedCount * 0.45;
                        score -= openCount * 0.65;
                        score -= soundingCount * 0.45;
                        if (cur[5] === -1) score += 1.2; // Mild preference for ringing top E string when available

                        if (score < bestScore) {
                            bestScore = score;
                            bestFrets = cur.slice();
                        }
                        return;
                    }

                    const opts = perStr[offset];
                    for (let k = 0; k < opts.length; k++) {
                        cur[s] = opts[k].fret;
                        search(offset + 1);
                    }
                };

                search(0);
            }
        }
    }

    const { fingers, barre } = assignChordFingers(bestFrets);
    const maxF = Math.max(0, ...bestFrets.filter((f) => f > 0));
    const difficulty = maxF <= 2 && !barre ? 1 : (maxF <= 4 && !barre ? 2 : (maxF <= 7 ? 3 : 4));

    return _buildChordRecord(
        parsed.symbol || symbol,
        parsed.symbol || symbol,
        { frets: bestFrets, fingers, barre, difficulty },
        parsed
    );
}

// Build normalized chord dictionary with enharmonic aliases (Db->C#, Gb->F#, G#->Ab, D#->Eb, A#->Bb)
export const GUITAR_CHORD_SHAPES = {};

const ENHARMONIC_SYNONYMS = {
    "C#": ["Db"],
    "Eb": ["D#"],
    "F#": ["Gb"],
    "Ab": ["G#"],
    "Bb": ["A#"]
};

for (const [sym, raw] of Object.entries(RAW_GUITAR_CHORD_SHAPES)) {
    const parsed = parseChordSymbol(sym, 0);
    const rec = _buildChordRecord(sym, sym, raw, parsed);
    GUITAR_CHORD_SHAPES[sym] = rec;

    // Register enharmonic synonyms for root (and slash bass) so Db, Gb, G#m, D#m, A#7, D/Gb, etc. hit O(1) lookup
    const slashSplit = sym.split("/");
    const mainPart = slashSplit[0];
    const bassPart = slashSplit[1] || null;
    const m = mainPart.match(/^([A-G][#b]?)(.*)$/);
    const rootAlts = m ? [m[1], ...(ENHARMONIC_SYNONYMS[m[1]] || [])] : [];
    const bassAlts = bassPart ? [bassPart, ...(ENHARMONIC_SYNONYMS[bassPart] || [])] : [null];

    for (const rAlt of rootAlts) {
        for (const bAlt of bassAlts) {
            const altSym = bAlt ? `${rAlt}${m[2]}/${bAlt}` : `${rAlt}${m[2]}`;
            if (altSym !== sym && !GUITAR_CHORD_SHAPES[altSym]) {
                GUITAR_CHORD_SHAPES[altSym] = _buildChordRecord(
                    altSym,
                    sym,
                    raw,
                    parseChordSymbol(altSym, 0)
                );
            }
        }
    }
}

const FALLBACK_CACHE = new Map();

/**
 * Splits a measure chord string (e.g. `"G → D"`, `"Am -> G"`, `"Dm7 | G7"`) into timed segments
 * `[{ startFraction, endFraction, symbol, shape }]`.
 */
export function parseGuitarChordBar(entry) {
    if (!entry || typeof entry !== "string" || !entry.trim()) {
        return [];
    }
    const parts = entry
        .split(/\s*(?:→|->|\||(?:\s+-\s+))\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
    if (parts.length === 0) return [];
    const step = 1.0 / parts.length;
    return parts.map((sym, idx) => ({
        startFraction: idx * step,
        endFraction: (idx + 1) * step,
        symbol: sym,
        shape: lookupGuitarChord(sym)
    }));
}

/**
 * Looks up any chord symbol in `GUITAR_CHORD_SHAPES` (handling split-bar entries, enharmonics,
 * slash chords, and quality aliases), falling back to `voiceGuitarChord()` for exotic chords.
 */
export function lookupGuitarChord(symbol) {
    if (!symbol || typeof symbol !== "string" || !symbol.trim()) {
        return GUITAR_CHORD_SHAPES["C"];
    }
    let cleaned = symbol.trim().replace(/♯/g, "#").replace(/♭/g, "b");
    if (/(?:→|->|\|)/.test(cleaned)) {
        const first = cleaned.split(/\s*(?:→|->|\|)\s*/)[0].trim();
        if (first) cleaned = first;
    }

    if (GUITAR_CHORD_SHAPES[cleaned]) {
        return GUITAR_CHORD_SHAPES[cleaned];
    }

    // Normalize root & quality via parseChordSymbol
    const parsed = parseChordSymbol(cleaned, 0);
    const rootName = PC_TO_CANONICAL_ROOT[parsed.rootPc];
    const qualitySuffixMap = {
        "maj": "",
        "min": "m",
        "7": "7",
        "maj7": "maj7",
        "m7": "m7",
        "sus4": "sus4",
        "sus2": "sus2",
        "7sus4": "7sus4",
        "dim": "dim",
        "dim7": "dim7",
        "aug": "aug",
        "add9": "add9",
        "5": "5",
        "6": "6",
        "m6": "m6",
        "m7b5": "m7b5",
        "9": "9"
    };

    const suffix = qualitySuffixMap[parsed.quality];
    if (suffix !== undefined) {
        if (parsed.bassPc !== parsed.rootPc) {
            const slashKey = `${rootName}${suffix}/${PC_TO_CANONICAL_ROOT[parsed.bassPc]}`;
            if (GUITAR_CHORD_SHAPES[slashKey]) {
                return { ...GUITAR_CHORD_SHAPES[slashKey], symbol: cleaned };
            }
            // If slash chord isn't curated, voice it with exact requested bass note rather than ignoring slash bass
            if (FALLBACK_CACHE.has(cleaned)) {
                return FALLBACK_CACHE.get(cleaned);
            }
            const voicedSlash = voiceGuitarChord(cleaned);
            FALLBACK_CACHE.set(cleaned, voicedSlash);
            return voicedSlash;
        }
        const baseKey = `${rootName}${suffix}`;
        if (GUITAR_CHORD_SHAPES[baseKey]) {
            return { ...GUITAR_CHORD_SHAPES[baseKey], symbol: cleaned };
        }
    }

    if (FALLBACK_CACHE.has(cleaned)) {
        return FALLBACK_CACHE.get(cleaned);
    }
    const voiced = voiceGuitarChord(cleaned);
    FALLBACK_CACHE.set(cleaned, voiced);
    return voiced;
}

/**
 * Converts a chord symbol into playable 4-, 5-, or 6-string Guitar tab note objects at `(time, duration)`.
 *
 * Strictly skips muted (`-1`) strings so 4-string (`D`, `Dm`), 5-string (`Am`, `A`, `C`, `B7`),
 * and 6-string (`Em`, `E`, `G`, `F`) bass discipline is preserved.
 *
 * Returns notes ordered in physical strum sequence:
 *   - `"down"` strum: E2(5) -> A2(4) -> D3(3) -> G3(2) -> B3(1) -> E4(0)
 *   - `"up"`   strum: E4(0) -> B3(1) -> G3(2) -> D3(3) -> A2(4) -> E2(5)
 */
export function chordToTabNotes(symbol, time, duration, options = {}) {
    const shape = typeof symbol === "string" ? lookupGuitarChord(symbol) : symbol;
    if (!shape) return [];

    const strumDirection = (options.strumDirection || options.strumDir) === "up" ? "up" : "down";
    const strumDir = strumDirection;
    const playStyle = options.playStyle || "strum";
    const lane = options.lane || "chords";
    const hand = options.hand || (lane === "melody" ? "right" : "left");
    const clef = hand === "left" ? "bass" : "treble";
    const safeTime = Math.max(0, Number(time) || 0);
    const safeDur = Math.max(0.15, Number(duration) || 0.45);
    const chordSymbol = options.chordSymbol || shape.symbol || "C";
    const chordGroupId = options.chordGroupId || `strum_${Math.round(safeTime * 1000)}_${chordSymbol}`;

    // Down strum sweeps E2(5)->A2(4)->D3(3)->G3(2)->B3(1)->E4(0); Up strum reverses
    const stringOrder = strumDir === "down" ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5];
    const allowedStrings = Array.isArray(options.strings) ? new Set(options.strings) : null;
    const seenPitches = new Set();
    const seenPitchClasses = new Set();
    const notes = [];

    for (const sIdx of stringOrder) {
        if (allowedStrings && !allowedStrings.has(sIdx)) continue;
        const fret = shape.fretsTab[sIdx];
        if (fret === null || fret === undefined || fret < 0 || fret > GUITAR_MAX_FRET) continue;

        const strMeta = GUITAR_STRINGS[sIdx];
        const pitch = strMeta.openMidi + fret;
        const finger = fret === 0 ? 0 : Math.max(1, Math.min(4, shape.fingersTab[sIdx] || 1));
        const fStyle = getGuitarFingerStyle(finger);
        const isUnisonDouble = seenPitches.has(pitch);
        const pc = pitch % 12;
        const isOctaveDouble = !isUnisonDouble && seenPitchClasses.has(pc);
        seenPitches.add(pitch);
        seenPitchClasses.add(pc);

        notes.push({
            pitch,
            time: Math.round(safeTime * 10000) / 10000,
            duration: Math.round(safeDur * 10000) / 10000,
            string: sIdx,
            stringName: strMeta.name,
            fret,
            finger,
            fingerLabel: fStyle.diagramLabel,
            fingerColor: fStyle.primary,
            lane,
            hand,
            clef,
            chordSymbol,
            playStyle,
            strumDirection,
            strumDir,
            isChordNote: options.isChordNote !== undefined ? Boolean(options.isChordNote) : true,
            chordGroupId,
            isUnisonDouble,
            isOctaveDouble
        });
    }

    return notes;
}

const GUITAR_QUALITY_LABELS = {
    maj: "Major",
    min: "Minor",
    "7": "Dominant 7th",
    maj7: "Major 7th",
    m7: "Minor 7th",
    sus4: "Suspended 4th",
    sus2: "Suspended 2nd",
    "7sus4": "7th Suspended 4th",
    dim: "Diminished",
    dim7: "Diminished 7th",
    aug: "Augmented",
    add9: "Add 9",
    "5": "Power Chord (5)",
    "6": "Major 6th",
    m6: "Minor 6th",
    m7b5: "Half-Diminished (m7♭5)",
    "9": "Dominant 9th"
};

// Diagram order [0=E2(6th), 1=A2(5th), 2=D3(4th), 3=G3(3rd), 4=B3(2nd), 5=E4(1st)]
const GUITAR_DIAGRAM_SHORT_NAMES = ["E", "A", "D", "G", "B", "e"];
const GUITAR_DIAGRAM_SPOKEN_NAMES = ["low E", "A", "D", "G", "B", "high E"];
const GUITAR_DIAGRAM_NUMBERS = [6, 5, 4, 3, 2, 1];

function _ordinalGuitarFret(fret) {
    const n = Math.round(Number(fret) || 0);
    if (n === 1) return "1st";
    if (n === 2) return "2nd";
    if (n === 3) return "3rd";
    return `${n}th`;
}

function _formatGuitarDisplayName(symbol, quality) {
    const clean = String(symbol || "C").trim();
    const m = clean.match(/^([A-G][#b♯♭]?)(.*?)(?:\/([A-G][#b♯♭]?))?$/);
    const root = m ? m[1].replace("#", "♯").replace("b", "♭") : clean;
    const bass = m && m[3] ? m[3].replace("#", "♯").replace("b", "♭") : null;
    const qLabel = GUITAR_QUALITY_LABELS[quality] || "Chord";
    return bass ? `${root} ${qLabel} (${bass} bass)` : `${root} ${qLabel}`;
}

/**
 * Returns structured 6-string diagram, fingering, barre span, muted/open bass discipline,
 * plain-English placement steps, and down/up strum guidance for the paused Chord How-To Popover.
 *
 * Purely additive helper — never alters existing 305 chord voicings.
 */
export function getGuitarChordGuide(chordSymbol, strumDirection = "down", fallbackNotes = null) {
    const dir = strumDirection === "up" ? "up" : "down";
    const resolvedSymbol = (typeof chordSymbol === "string" && chordSymbol.trim())
        ? chordSymbol.trim()
        : (Array.isArray(fallbackNotes) && fallbackNotes.find((n) => n && n.chordSymbol)?.chordSymbol) || "C";

    const baseShape = lookupGuitarChord(resolvedSymbol);
    let fretsEADGBE = baseShape.fretsEADGBE.slice(0, 6);
    let fingersEADGBE = baseShape.fingersEADGBE.slice(0, 6);
    let barre = baseShape.barre ? { ...baseShape.barre } : null;
    let difficulty = baseShape.difficulty || 2;

    const validFallback = Array.isArray(fallbackNotes)
        ? fallbackNotes.filter((n) => n && Number.isInteger(n.string) && n.string >= 0 && n.string <= 5 && Number.isInteger(n.fret) && n.fret >= 0)
        : [];
    let strokeTabStrings = null;

    if (validFallback.length >= 2) {
        const byTab = new Map();
        for (let i = 0; i < validFallback.length; i++) {
            const n = validFallback[i];
            if (!byTab.has(n.string)) byTab.set(n.string, n);
        }
        strokeTabStrings = Array.from(byTab.keys()).sort((a, b) => a - b);

        // Detect if the score uses an alternate / movable voicing that differs in frets from the canonical lookup
        let differsFromCanonical = false;
        for (const [tabStr, n] of byTab.entries()) {
            const eIdx = tabStringToEadgbeIndex(tabStr);
            if (fretsEADGBE[eIdx] !== n.fret) {
                differsFromCanonical = true;
                break;
            }
        }
        if (differsFromCanonical) {
            const customFrets = [-1, -1, -1, -1, -1, -1];
            const customFingers = [-1, -1, -1, -1, -1, -1];
            let hasExplicitFingers = true;
            for (const [tabStr, n] of byTab.entries()) {
                const eIdx = tabStringToEadgbeIndex(tabStr);
                customFrets[eIdx] = n.fret;
                if (n.fret === 0) {
                    customFingers[eIdx] = 0;
                } else if (Number.isInteger(n.finger) && n.finger >= 1 && n.finger <= 4) {
                    customFingers[eIdx] = n.finger;
                } else {
                    hasExplicitFingers = false;
                }
            }
            fretsEADGBE = customFrets;
            const inferred = assignChordFingers(fretsEADGBE);
            fingersEADGBE = hasExplicitFingers ? customFingers : inferred.fingers;
            barre = inferred.barre;
        }
    }

    const fretsTab = eadgbeToTabOrder(fretsEADGBE);
    const fingersTab = eadgbeToTabOrder(fingersEADGBE);

    const posFrets = fretsEADGBE.filter((f) => f > 0);
    const minPos = posFrets.length > 0 ? Math.min(...posFrets) : 0;
    const maxPos = posFrets.length > 0 ? Math.max(...posFrets) : 0;
    const baseFret = maxPos > 4 ? minPos : 1;

    const mutedStrings = [];
    const openStrings = [];
    const shapeSoundingStrings = [];
    for (let i = 0; i < 6; i++) {
        if (fretsEADGBE[i] < 0) {
            mutedStrings.push(i);
        } else {
            if (fretsEADGBE[i] === 0) openStrings.push(i);
            shapeSoundingStrings.push(i);
        }
    }

    // Active strings for this specific stroke (respects partial treble strums like Boom-Chuck while keeping full chord shape)
    const activeStrings = (strokeTabStrings && strokeTabStrings.length >= 2)
        ? strokeTabStrings.map((ts) => tabStringToEadgbeIndex(ts)).sort((a, b) => a - b)
        : shapeSoundingStrings.slice();
    const activeTabStrings = activeStrings.map((ei) => eadgbeIndexToTabString(ei)).sort((a, b) => a - b);

    const fingerPlacements = [];
    const fingerSteps = [];
    const coveredByBarre = new Set();

    if (barre && Number.isInteger(barre.fret) && barre.fret > 0) {
        const bFinger = Number.isInteger(barre.finger) && barre.finger >= 1 ? barre.finger : 1;
        const bStyle = getGuitarFingerStyle(bFinger);
        const fromIdx = Math.max(0, Math.min(5, Number.isInteger(barre.fromString) ? barre.fromString : 0));
        const toIdx = Math.max(fromIdx, Math.min(5, Number.isInteger(barre.toString) ? barre.toString : 5));
        for (let i = fromIdx; i <= toIdx; i++) {
            if (fretsEADGBE[i] === barre.fret && fingersEADGBE[i] === bFinger) {
                coveredByBarre.add(i);
            }
        }
        const spanCount = toIdx - fromIdx + 1;
        const spanLabel = (fromIdx === 0 && toIdx === 5)
            ? "all 6 strings (E2 to E4)"
            : `${spanCount} strings (${EADGBE_STRING_NAMES[fromIdx]} to ${EADGBE_STRING_NAMES[toIdx]})`;
        const barreText = `Barre the ${_ordinalGuitarFret(barre.fret)} fret across ${spanLabel} with ${bStyle.name} (${bFinger}).`;
        fingerSteps.push(barreText);
        fingerPlacements.push({
            finger: bFinger,
            fingerName: bStyle.name,
            fingerColor: bStyle.primary,
            stringName: `${GUITAR_DIAGRAM_SHORT_NAMES[fromIdx]}–${GUITAR_DIAGRAM_SHORT_NAMES[toIdx]}`,
            stringNumber: null,
            fret: barre.fret,
            isBarre: true,
            text: barreText
        });
    }

    const individual = [];
    for (let i = 0; i < 6; i++) {
        if (fretsEADGBE[i] > 0 && !coveredByBarre.has(i)) {
            const f = Math.max(1, Math.min(4, fingersEADGBE[i] || 1));
            const fStyle = getGuitarFingerStyle(f);
            const strSpoken = GUITAR_DIAGRAM_SPOKEN_NAMES[i];
            const strNum = GUITAR_DIAGRAM_NUMBERS[i];
            const text = `${fStyle.name} (${f}): ${_ordinalGuitarFret(fretsEADGBE[i])} fret on the ${strSpoken} string (${_ordinalGuitarFret(strNum)} string).`;
            individual.push({
                finger: f,
                fingerName: fStyle.name,
                fingerColor: fStyle.primary,
                stringName: GUITAR_DIAGRAM_SHORT_NAMES[i],
                stringNumber: strNum,
                fret: fretsEADGBE[i],
                eadgbeIndex: i,
                isBarre: false,
                text
            });
        }
    }
    individual.sort((a, b) => a.finger - b.finger || a.fret - b.fret || a.eadgbeIndex - b.eadgbeIndex);
    for (let i = 0; i < individual.length; i++) {
        fingerPlacements.push(individual[i]);
        fingerSteps.push(individual[i].text);
    }

    if (fingerSteps.length === 0) {
        fingerSteps.push("No fretting fingers needed — strum the open sounding strings cleanly.");
    }

    const openNames = openStrings.map((i) => EADGBE_STRING_NAMES[i]);
    const openSummary = openNames.length > 0
        ? `Open strings: ${openNames.join(", ")} ring open.`
        : "Closed voicing — no open strings.";

    let muteSummary = "";
    if (mutedStrings.length === 0) {
        muteSummary = "All 6 strings sound cleanly.";
    } else if (mutedStrings.length === 1 && mutedStrings[0] === 0) {
        muteSummary = "Skip muted low E (6th string).";
    } else if (mutedStrings.length === 2 && mutedStrings[0] === 0 && mutedStrings[1] === 1) {
        muteSummary = "Skip muted low E (6th) and A (5th) strings.";
    } else {
        const mNames = mutedStrings.map((i) => `${GUITAR_DIAGRAM_SPOKEN_NAMES[i]} (${_ordinalGuitarFret(GUITAR_DIAGRAM_NUMBERS[i])})`);
        muteSummary = `Avoid muted strings: ${mNames.join(", ")}.`;
    }

    const firstActive = activeStrings.length > 0 ? activeStrings[0] : 0;
    const lastActive = activeStrings.length > 0 ? activeStrings[activeStrings.length - 1] : 5;
    const isPartialTrebleStroke = activeStrings.length < shapeSoundingStrings.length && firstActive > (shapeSoundingStrings[0] ?? 0);

    const strumLabel = dir === "up" ? "Up Strum" : "Down Strum";
    const strumArrow = dir === "up" ? "↑" : "↓";
    let strumSweepText;
    if (isPartialTrebleStroke) {
        strumSweepText = dir === "up"
            ? `↑ Brush upward across top strings (${EADGBE_STRING_NAMES[lastActive]} → ${EADGBE_STRING_NAMES[firstActive]}) while holding ${resolvedSymbol}.`
            : `↓ Brush downward across upper strings (${EADGBE_STRING_NAMES[firstActive]} → ${EADGBE_STRING_NAMES[lastActive]}) while holding ${resolvedSymbol}.`;
    } else if (mutedStrings.length > 0) {
        const skipTxt = mutedStrings.map((i) => GUITAR_DIAGRAM_SPOKEN_NAMES[i]).join(" & ");
        strumSweepText = dir === "up"
            ? `↑ Sweep treble → bass (${EADGBE_STRING_NAMES[lastActive]} → ${EADGBE_STRING_NAMES[firstActive]}), skip muted ${skipTxt}.`
            : `↓ Sweep bass → treble (${EADGBE_STRING_NAMES[firstActive]} → ${EADGBE_STRING_NAMES[lastActive]}), skip muted ${skipTxt}.`;
    } else {
        strumSweepText = dir === "up"
            ? `↑ Sweep treble → bass (${EADGBE_STRING_NAMES[lastActive]} → ${EADGBE_STRING_NAMES[firstActive]}) across all 6 strings.`
            : `↓ Sweep bass → treble (${EADGBE_STRING_NAMES[firstActive]} → ${EADGBE_STRING_NAMES[lastActive]}) across all 6 strings.`;
    }

    let tip;
    if (barre) {
        tip = `Roll your index finger slightly onto its bony outer edge just behind fret ${barre.fret} so every barred string rings clearly.`;
    } else if (mutedStrings.length > 0) {
        tip = `Aim your pick or thumb to begin on the ${EADGBE_STRING_NAMES[firstActive]} string so muted bass strings stay silent.`;
    } else if (dir === "up") {
        tip = "Angle the pick slightly downward on the upstroke and brush smoothly from the high E string back across the chord.";
    } else if (openNames.length > 0) {
        tip = "Curve your fretting fingertips cleanly behind the fret wires so neighboring open steel strings ring without muting.";
    } else {
        tip = "Place fingertips close to the fret wires with a relaxed wrist for balanced acoustic dreadnought resonance.";
    }

    const shapeForNotes = {
        ...baseShape,
        symbol: resolvedSymbol,
        frets: fretsEADGBE,
        fingers: fingersEADGBE,
        fretsEADGBE,
        fingersEADGBE,
        fretsTab,
        fingersTab
    };
    const notes = chordToTabNotes(shapeForNotes, 0, 0.95, {
        strumDirection: dir,
        playStyle: "strum",
        chordSymbol: resolvedSymbol,
        strings: activeTabStrings.length >= 2 ? activeTabStrings : undefined
    });

    const quality = baseShape.quality || "maj";
    return {
        instrument: "guitar",
        symbol: resolvedSymbol,
        displayName: _formatGuitarDisplayName(resolvedSymbol, quality),
        quality,
        qualityLabel: GUITAR_QUALITY_LABELS[quality] || "Chord",
        difficulty,
        baseFret,
        frets: fretsEADGBE,
        fingers: fingersEADGBE,
        fretsTab,
        fingersTab,
        stringNames: GUITAR_DIAGRAM_SHORT_NAMES.slice(),
        fullStringNames: EADGBE_STRING_NAMES.slice(),
        barre,
        mutedStrings,
        openStrings,
        activeStrings,
        activeTabStrings,
        strumDirection: dir,
        strumLabel,
        strumArrow,
        strumSweepText,
        fingerSteps,
        fingerPlacements,
        openSummary,
        muteSummary,
        tip,
        notes
    };
}

/**
 * Alias matching engine/popup naming convenience: `describeGuitarChordHowTo(chordSymbol, fallbackNotes, strumDirection)`.
 */
export function describeGuitarChordHowTo(chordSymbol, fallbackNotes = null, strumDirection = "down") {
    return getGuitarChordGuide(chordSymbol, strumDirection, fallbackNotes);
}
