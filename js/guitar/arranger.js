/**
 * Acoustic Guitar Song Arranger & 2nd-Order Viterbi DP Fretboard Solver
 *
 * Converts ANY Piano Song JSON (from SONG_LIBRARY, songs_data/*.json, MIDI, MusicXML,
 * Sheet Music Scanner, or QuickComposer) into a complete, playable 6-string Acoustic Guitar Song:
 *
 *   - Melody Track (`lane: "melody"`, `hand: "right"`, `clef: "treble"`):
 *       Extracts the top singing melodic line, applies optimal 3-octave concert-pitch fitting into
 *       E2..E5 (MIDI 40..76, frets 0..12, sweet spot E3..C5 [52..72]), and solves ergonomic
 *       `(string, fret, finger)` via a 2nd-order Viterbi Dynamic Programming solver (<= 12 candidates/note)
 *       honoring 1-finger-per-fret, open-string reposition memory, and minimal fretboard travel.
 *
 *   - Chords Track (`lane: "chords"`, `hand: "left"`, `clef: "bass"`):
 *       Uses explicit `song.chords` (supporting split bars like `"G → D"` and intentional `""`
 *       pickup/solo bars) or infers measure harmony automatically via `inferChordsFromNotes(song)`,
 *       generating meter- and style-appropriate 4/5/6-string muted-bass-respecting strums via `chordToTabNotes()`.
 *
 *   - Zero Same-String Simultaneous Fret Collisions:
 *       Guarantees that when Melody (`right`) and Chords (`left`) are both active at the same beat,
 *       no two simultaneous notes (`|dt| <= 55ms`) ever demand different frets on the SAME string!
 */

import { BackingTrackEngine, inferChordsFromNotes } from "../audio/backing_track.js";
import {
    GUITAR_STRINGS,
    GUITAR_FINGER_PALETTE,
    GUITAR_MIN_MIDI,
    GUITAR_MAX_MIDI,
    GUITAR_MAX_FRET,
    getGuitarFingerStyle,
    eadgbeIndexToTabString,
    getPlayablePositionsForPitch,
    parseGuitarChordBar,
    chordToTabNotes
} from "./chords.js";

const CHORD_CLUSTER_SEC = 0.055;
const ARTICULATION_GAP_SEC = 0.025;
const MIN_DURATION_SEC = 0.15;
const GUITAR_STANDARD_TUNING = "E2-A2-D3-G3-B3-E4";

function round4(v) {
    return Math.round(v * 10000) / 10000;
}

/**
 * Extracts a clean singing melody line from a piano song's notes.
 * Prefers treble / right-hand notes; collapses simultaneous clusters (`<= 55ms`) to the top voice.
 */
function extractMelodyFromPianoNotes(pianoNotes) {
    if (!Array.isArray(pianoNotes) || pianoNotes.length === 0) return [];

    const rightOrTreble = pianoNotes.filter(
        (n) => n.hand === "right" || n.clef === "treble" || (!n.hand && !n.clef && (n.pitch ?? n.midi ?? 60) >= 60)
    );
    const source = rightOrTreble.length > 0 ? rightOrTreble : pianoNotes;

    const sorted = source
        .map((n) => ({
            pitch: Math.round(Number(n.pitch !== undefined ? n.pitch : (n.midi !== undefined ? n.midi : 60))),
            time: Math.max(0, Number(n.time) || 0),
            duration: Math.max(MIN_DURATION_SEC, Number(n.duration) || 0.4)
        }))
        .sort((a, b) => (a.time - b.time) || (b.pitch - a.pitch));

    // Group simultaneous onsets within 55ms and select top singing voice
    const melody = [];
    for (let i = 0; i < sorted.length; i++) {
        const n = sorted[i];
        const prev = melody[melody.length - 1];
        if (prev && Math.abs(n.time - prev.time) <= CHORD_CLUSTER_SEC) {
            if (n.pitch > prev.pitch) {
                prev.pitch = n.pitch;
                prev.duration = Math.max(prev.duration, n.duration);
            }
        } else {
            melody.push({ ...n });
        }
    }

    // Ensure clean release articulation between consecutive melody notes
    for (let i = 0; i < melody.length - 1; i++) {
        const dt = melody[i + 1].time - melody[i].time;
        if (dt > 0.04 && melody[i].duration > dt - ARTICULATION_GAP_SEC) {
            melody[i].duration = Math.max(MIN_DURATION_SEC, round4(dt - ARTICULATION_GAP_SEC));
        }
    }

    return melody;
}

/**
 * Chooses optimal global octave shift (`-24, -12, 0, +12`) and folds rare outliers
 * into the 3-octave 12-fret acoustic guitar range (`E2 = 40 .. E5 = 76`, sweet spot `E3 = 52 .. C5 = 72`).
 */
function fitMelodyToGuitarRange(notes, options = {}) {
    if (!Array.isArray(notes) || notes.length === 0) {
        return { notes: [], octaveShift: 0 };
    }

    const autoShift = options.autoOctaveShift !== false;
    const minMidi = options.minMidi ?? GUITAR_MIN_MIDI;
    const maxMidi = options.maxMidi ?? GUITAR_MAX_MIDI;
    const sweetLow = options.sweetLow ?? 52;  // E3 (D-string fret 2)
    const sweetHigh = options.sweetHigh ?? 72; // C5 (E4-string fret 8)

    let bestShift = 0;
    if (autoShift) {
        let bestCost = Infinity;
        const candidates = [-24, -12, 0, 12, 24];
        for (const shift of candidates) {
            let cost = Math.abs(shift) * 0.22; // Prefer true concert pitch (octaveShift === 0)
            for (let i = 0; i < notes.length; i++) {
                const p = notes[i].pitch + shift;
                if (p < minMidi) cost += 80 + (minMidi - p) * 6;
                else if (p > maxMidi) cost += 80 + (p - maxMidi) * 6;
                else if (p > sweetHigh) cost += (p - sweetHigh) * 1.4;
                else if (p < sweetLow) cost += (sweetLow - p) * 1.4;
            }
            if (cost < bestCost) {
                bestCost = cost;
                bestShift = shift;
            }
        }
    }

    const fitted = notes.map((n) => {
        let p = Math.round(n.pitch + bestShift);
        while (p < minMidi) p += 12;
        while (p > maxMidi) p -= 12;
        return { ...n, pitch: p };
    });

    return { notes: fitted, octaveShift: bestShift };
}

/**
 * Builds up to 12 ergonomic `(string, fret, finger, anchor)` candidate states for pitch `p`
 * across all 6 guitar strings (`0=E4 .. 5=E2`, frets `0..12`).
 */
function buildFretboardCandidates(pitch, options = {}) {
    const maxFret = options.maxFret ?? GUITAR_MAX_FRET;
    const minFretPref = options.minFret ?? 0;
    const positions = getPlayablePositionsForPitch(pitch, maxFret);

    if (positions.length === 0) {
        const clamped = Math.max(GUITAR_MIN_MIDI, Math.min(GUITAR_MAX_MIDI, pitch));
        return buildFretboardCandidates(clamped, options);
    }

    const lowestFret = Math.min(...positions.map((pos) => pos.fret));
    const candidates = [];

    for (const pos of positions) {
        const { string, fret } = pos;
        if (fret === 0) {
            candidates.push({
                string,
                fret: 0,
                finger: 0,
                anchor: null
            });
            continue;
        }

        // Prune high redundant frets (> 8) when an open/1st-position fret (<= 4) exists, unless upper-neck requested
        if (minFretPref === 0 && lowestFret <= 4 && fret > 8) {
            continue;
        }

        let allowedFingers;
        if (fret === 1) {
            allowedFingers = [1];
        } else if (fret === 2) {
            allowedFingers = [2, 1];
        } else if (fret === 3) {
            allowedFingers = [3, 2, 1];
        } else if (fret === 4) {
            allowedFingers = [4, 3, 2, 1];
        } else {
            allowedFingers = (fret <= lowestFret + 2 || (minFretPref >= 4 && fret >= minFretPref && fret <= minFretPref + 4))
                ? [1, 2, 3, 4]
                : [1, 3];
        }

        for (const finger of allowedFingers) {
            const anchor = fret - (finger - 1);
            if (anchor < 1) continue;
            candidates.push({
                string,
                fret,
                finger,
                anchor
            });
        }
    }

    // Keep state count compact (<= 12) for fast 2nd-order Viterbi DP across 6 strings
    if (candidates.length > 12) {
        candidates.sort((a, b) => {
            const da = Math.abs(a.fret - minFretPref) + (a.fret === 0 ? -1.2 : 0) + (a.string >= 4 && a.fret > 5 ? 1.5 : 0);
            const db = Math.abs(b.fret - minFretPref) + (b.fret === 0 ? -1.2 : 0) + (b.string >= 4 && b.fret > 5 ? 1.5 : 0);
            return da - db;
        });
        return candidates.slice(0, 12);
    }

    return candidates;
}

function unaryFretCost(cand, options = {}) {
    const minFretPref = options.minFret ?? 0;
    let cost = 0;

    if (cand.fret === 0) {
        if (minFretPref >= 4) {
            // Allow resonant open strings when pedal-point / drone mode is requested; otherwise encourage upper-neck fretting
            cost += options.pedalOpen ? -1.4 : 4.5;
        } else {
            // Strong ergonomic preference for clear resonant open strings
            cost -= 1.45;
        }
        return cost;
    }

    if (minFretPref >= 4) {
        // Upper-neck anchor framing around [minFretPref .. minFretPref + 4]
        if (cand.fret < minFretPref) {
            cost += (minFretPref - cand.fret) * 2.2;
        } else if (cand.fret > minFretPref + 4) {
            cost += (cand.fret - (minFretPref + 4)) * 1.1;
        } else {
            cost -= 0.8;
        }
        cost += Math.abs(cand.anchor - minFretPref) * 0.45;
    } else {
        // Standard low-position preference (frets 0..5)
        cost += cand.fret * 0.46;
        if (cand.fret > 5) cost += (cand.fret - 5) * 0.72;
        if (cand.fret > 8) cost += (cand.fret - 8) * 1.1;

        // Golden 1-finger-per-fret bonus in 1st position (fret 1->f1, 2->f2, 3->f3, 4->f4)
        if (cand.fret <= 4 && cand.finger === cand.fret) {
            cost -= 1.25;
        }
    }

    // Prefer clearer treble/middle singing strings over muddy high frets (> 5) on thick wound E2/A2
    if (cand.string >= 4 && cand.fret > 5) {
        cost += 0.35 + (cand.fret - 5) * 0.14;
    }

    // Mild finger agility weighting (index/middle strongest, pinky mild penalty)
    if (cand.finger === 4) cost += 0.28;
    else if (cand.finger === 3) cost += 0.08;

    return cost;
}

function transitionFretCost(prevNote, prevCand, curNote, curCand) {
    const dt = Math.max(0.01, curNote.time - prevNote.time);
    const restGap = curNote.time - (prevNote.time + prevNote.duration);

    let phraseWeight = 1.0;
    if (restGap >= 0.65 || dt >= 2.0) phraseWeight = 0.3;
    else if (restGap >= 0.3 || dt >= 1.2) phraseWeight = 0.6;
    else if (dt < 0.28) phraseWeight = 1.2;

    // Repeated exact pitch: strongly preserve exact same string, fret & finger
    if (prevNote.pitch === curNote.pitch) {
        if (prevCand.string === curCand.string && prevCand.fret === curCand.fret) {
            return prevCand.finger === curCand.finger ? -0.4 : 1.4;
        }
        return 4.6 * phraseWeight;
    }

    let cost = 0;

    // 6-string crossing cost (discourages wide 3-5 string jumps during rapid passages)
    const strDist = Math.abs(curCand.string - prevCand.string);
    if (strDist > 0) {
        cost += strDist * 0.45 * phraseWeight;
        if (strDist >= 3 && dt < 0.35) {
            cost += (strDist - 2) * 0.35 * phraseWeight;
        }
    }

    // Open-string transitions grant a natural free hand-reposition breath
    if (prevCand.fret === 0 || curCand.fret === 0) {
        return cost;
    }

    // Both fretted: evaluate anchor shift & finger reuse
    const anchorShift = Math.abs(curCand.anchor - prevCand.anchor);
    cost += anchorShift * 1.42 * phraseWeight;

    // Rapid same-finger hops to another fret or string
    if (prevCand.finger === curCand.finger && (prevCand.fret !== curCand.fret || prevCand.string !== curCand.string)) {
        const fretDist = Math.abs(curCand.fret - prevCand.fret);
        const hopBase = restGap >= 0.35 ? 1.5 : 4.2;
        cost += (hopBase + fretDist * 0.55) * phraseWeight;
    } else if (anchorShift === 0 && prevCand.finger !== curCand.finger) {
        // Smooth 1-finger-per-fret sequence inside same hand box
        cost -= 0.55;
    }

    // Same-string rapid articulation awareness
    if (prevCand.string === curCand.string && dt < 0.26) {
        cost += Math.abs(curCand.fret - prevCand.fret) * 0.22;
    }

    return cost;
}

function trigramFretCost(n0, c0, n1, c1, n2, c2) {
    const dt01 = n1.time - n0.time;
    const dt12 = n2.time - n1.time;
    if (dt01 > 1.5 || dt12 > 1.5) return 0;

    let cost = 0;

    // 1. Through-open-string anchor continuity: preserve hand box across open strings
    if (c1.fret === 0 && c0.fret > 0 && c2.fret > 0) {
        cost += Math.abs(c2.anchor - c0.anchor) * 0.95;
        if (c0.finger === c2.finger && (c0.fret !== c2.fret || c0.string !== c2.string)) {
            cost += 1.4;
        }
    }

    // 2. Unnecessary position-jitter penalty (jumping away on n1 and snapping back on n2)
    if (c0.fret > 0 && c1.fret > 0 && c2.fret > 0) {
        const s01 = Math.abs(c1.anchor - c0.anchor);
        const s12 = Math.abs(c2.anchor - c1.anchor);
        const s02 = Math.abs(c2.anchor - c0.anchor);
        if (s01 >= 2 && s12 >= 2 && s02 <= 1) {
            cost += 2.2;
        }
    }

    // 3. Rapid string zig-zag penalty
    if (dt01 < 0.35 && dt12 < 0.35 && c0.string === c2.string && c1.string !== c0.string) {
        cost += 0.65;
    }

    return cost;
}

/**
 * Runs a 6-string 2nd-Order Viterbi Dynamic Programming Fretboard Solver over melody notes.
 * Returns verified guitar note objects with `(string, fret, pitch, finger, fingerLabel, fingerColor, lane, hand)`.
 */
export function arrangeMelodyNotes(rawNotes, options = {}) {
    if (!Array.isArray(rawNotes) || rawNotes.length === 0) return [];

    const { notes: fitted } = fitMelodyToGuitarRange(rawNotes, options);
    const lane = options.lane || "melody";
    const hand = options.hand || (lane === "chords" ? "left" : "right");
    const clef = hand === "left" ? "bass" : "treble";

    const N = fitted.length;
    const candLists = fitted.map((n) => {
        // Respect explicit locked `(string, fret)` when supplied (e.g. pedal-point / double-stop studies)
        if (
            options.respectLocked !== false &&
            Number.isInteger(n.string) && n.string >= 0 && n.string <= 5 &&
            Number.isInteger(n.fret) && n.fret >= 0 && n.fret <= GUITAR_MAX_FRET &&
            GUITAR_STRINGS[n.string].openMidi + n.fret === n.pitch
        ) {
            const explicitFinger = Number.isInteger(n.finger) && n.finger >= 0 && n.finger <= 4
                ? (n.fret === 0 ? 0 : Math.max(1, n.finger))
                : (n.fret === 0 ? 0 : Math.min(4, Math.max(1, n.fret)));
            return [{
                string: n.string,
                fret: n.fret,
                finger: explicitFinger,
                anchor: n.fret === 0 ? null : Math.max(1, n.fret - (explicitFinger - 1))
            }];
        }
        return buildFretboardCandidates(n.pitch, options);
    });

    const chosen = new Array(N);

    if (N === 1) {
        let bestIdx = 0;
        let bestCost = Infinity;
        for (let k = 0; k < candLists[0].length; k++) {
            const c = unaryFretCost(candLists[0][k], options);
            if (c < bestCost) {
                bestCost = c;
                bestIdx = k;
            }
        }
        chosen[0] = candLists[0][bestIdx];
    } else {
        // 2nd-Order Viterbi DP over state pairs (prevStateIdx, curStateIdx)
        const K0 = candLists[0].length;
        const K1 = candLists[1].length;
        let prevDp = Array.from({ length: K0 }, () => new Float64Array(K1).fill(Infinity));
        const backptr = new Array(N);

        for (let j = 0; j < K0; j++) {
            const u0 = unaryFretCost(candLists[0][j], options);
            for (let k = 0; k < K1; k++) {
                prevDp[j][k] =
                    u0 +
                    unaryFretCost(candLists[1][k], options) +
                    transitionFretCost(fitted[0], candLists[0][j], fitted[1], candLists[1][k]);
            }
        }

        for (let i = 2; i < N; i++) {
            const Km2 = candLists[i - 2].length;
            const Km1 = candLists[i - 1].length;
            const Ki = candLists[i].length;
            const curDp = Array.from({ length: Km1 }, () => new Float64Array(Ki).fill(Infinity));
            const curBp = Array.from({ length: Km1 }, () => new Int16Array(Ki).fill(0));

            for (let k = 0; k < Ki; k++) {
                const uCur = unaryFretCost(candLists[i][k], options);
                for (let j = 0; j < Km1; j++) {
                    const t12 = transitionFretCost(fitted[i - 1], candLists[i - 1][j], fitted[i], candLists[i][k]);
                    let bestVal = Infinity;
                    let bestP = 0;
                    for (let p = 0; p < Km2; p++) {
                        const base = prevDp[p][j];
                        if (!Number.isFinite(base)) continue;
                        const tri = trigramFretCost(
                            fitted[i - 2], candLists[i - 2][p],
                            fitted[i - 1], candLists[i - 1][j],
                            fitted[i], candLists[i][k]
                        );
                        const total = base + uCur + t12 + tri;
                        if (total < bestVal) {
                            bestVal = total;
                            bestP = p;
                        }
                    }
                    curDp[j][k] = bestVal;
                    curBp[j][k] = bestP;
                }
            }
            prevDp = curDp;
            backptr[i] = curBp;
        }

        // Backtrack globally optimal fretboard path
        let bestLastPrev = 0;
        let bestLastCur = 0;
        let bestTotal = Infinity;
        for (let j = 0; j < prevDp.length; j++) {
            for (let k = 0; k < prevDp[j].length; k++) {
                if (prevDp[j][k] < bestTotal) {
                    bestTotal = prevDp[j][k];
                    bestLastPrev = j;
                    bestLastCur = k;
                }
            }
        }

        const stateIdx = new Int16Array(N);
        stateIdx[N - 1] = bestLastCur;
        stateIdx[N - 2] = bestLastPrev;
        for (let i = N - 1; i >= 2; i--) {
            stateIdx[i - 2] = backptr[i][stateIdx[i - 1]][stateIdx[i]];
        }
        for (let i = 0; i < N; i++) {
            chosen[i] = candLists[i][stateIdx[i]];
        }
    }

    // Build normalized guitar melody notes
    const defaultPlayStyle = options.playStyle === "arpeggio" ? "arpeggio" : "melody";
    const result = fitted.map((n, idx) => {
        const c = chosen[idx];
        const strMeta = GUITAR_STRINGS[c.string];
        const fStyle = getGuitarFingerStyle(c.finger);
        const noteObj = {
            pitch: strMeta.openMidi + c.fret,
            time: round4(n.time),
            duration: round4(Math.max(MIN_DURATION_SEC, n.duration)),
            string: c.string,
            stringName: strMeta.name,
            fret: c.fret,
            finger: c.finger,
            fingerLabel: fStyle.diagramLabel,
            fingerColor: fStyle.primary,
            lane,
            hand,
            clef,
            playStyle: n.playStyle || defaultPlayStyle,
            isChordNote: false
        };
        if (n.chordSymbol) {
            noteObj.chordSymbol = n.chordSymbol;
        }
        return noteObj;
    });

    // Guard against simultaneous intra-melody same-string different-fret collisions (e.g. double-stops / Travis pinches)
    for (let i = 0; i < result.length; i++) {
        for (let j = i + 1; j < result.length; j++) {
            if (Math.abs(result[j].time - result[i].time) > CHORD_CLUSTER_SEC) break;
            if (result[j].string === result[i].string && result[j].fret !== result[i].fret) {
                const usedStrings = new Set();
                for (let k = 0; k < result.length; k++) {
                    if (k !== j && Math.abs(result[k].time - result[j].time) <= CHORD_CLUSTER_SEC) {
                        usedStrings.add(result[k].string);
                    }
                }
                const alts = getPlayablePositionsForPitch(result[j].pitch, GUITAR_MAX_FRET)
                    .filter((pos) => !usedStrings.has(pos.string))
                    .sort((a, b) => Math.abs(a.fret - result[i].fret) - Math.abs(b.fret - result[i].fret));
                if (alts.length > 0) {
                    const pick = alts[0];
                    const finger = pick.fret === 0 ? 0 : Math.min(4, Math.max(1, pick.fret));
                    const fStyle = getGuitarFingerStyle(finger);
                    result[j].string = pick.string;
                    result[j].stringName = pick.stringName;
                    result[j].fret = pick.fret;
                    result[j].finger = finger;
                    result[j].fingerLabel = fStyle.diagramLabel;
                    result[j].fingerColor = fStyle.primary;
                }
            }
        }
    }

    return result;
}

/**
 * Selects an idiomatic, beat-anchored acoustic guitar strumming pulse schedule (beat offsets within 1 measure)
 * based on time signature, tempo, and `backingStyle`.
 * Returns full `strumPattern` metadata (`{ id, name, notation, beats, description, pulses }`).
 */
function selectStrumPatternForMeter(timeSignature, beatsPerMeasure, bpm, backingStyle) {
    const [tsNum, tsDen] = Array.isArray(timeSignature) && timeSignature.length === 2
        ? timeSignature
        : [beatsPerMeasure || 4, 4];

    const makePattern = (id, name, notation, description, beats) => ({
        id,
        name,
        notation,
        description,
        beats: beats.map((b) => ({ beat: b.beat, dur: b.dur, dir: b.dir })),
        pulses: beats.map((b) => ({ beat: b.beat, durBeats: b.dur, dir: b.dir }))
    });

    // 6/8 compound ballad (beatsPerMeasure = 2 dotted quarters)
    if (tsDen === 8 && tsNum === 6 && beatsPerMeasure === 2) {
        return makePattern(
            "ballad_68_lilt",
            "6/8 Ballad Sway",
            "D - U D - U",
            "Compound 6/8 rolling acoustic lilt with light up-strums on subdivisions 3 and 6",
            [
                { beat: 0, dur: 0.67, dir: "down" },
                { beat: 0.67, dur: 0.33, dir: "up" },
                { beat: 1, dur: 0.67, dir: "down" },
                { beat: 1.67, dur: 0.33, dir: "up" }
            ]
        );
    }

    // 3/8 classical compound bar (e.g. Für Elise)
    if (tsDen === 8 && tsNum === 3) {
        return makePattern(
            "waltz_38",
            "3/8 Classical Pulse",
            "D - U",
            "Graceful 3/8 acoustic down-strum on beat 1 lifted by a gentle beat-3 up-strum",
            [
                { beat: 0, dur: 2, dir: "down" },
                { beat: 2, dur: 1, dir: "up" }
            ]
        );
    }

    // 3/4 Waltz / Hymn (e.g. Amazing Grace, Happy Birthday, Minuet in G)
    if (beatsPerMeasure === 3) {
        if (backingStyle === "warm_pad") {
            return makePattern(
                "waltz_gentle_34",
                "Gentle Hymn Waltz",
                "D - U",
                "Open 3/4 acoustic sway letting beats 1–2 ring before a light beat-3 up-strum",
                [
                    { beat: 0, dur: 2, dir: "down" },
                    { beat: 2, dur: 1, dir: "up" }
                ]
            );
        }
        return makePattern(
            "waltz_34",
            "Waltz 3/4",
            "D D U",
            "Graceful 3/4 acoustic sway: strong beat 1 down, warm beat 2 down, lifted beat 3 up",
            [
                { beat: 0, dur: 1, dir: "down" },
                { beat: 1, dur: 1, dir: "down" },
                { beat: 2, dur: 1, dir: "up" }
            ]
        );
    }

    // 2/4 March / Canon
    if (beatsPerMeasure === 2) {
        if (backingStyle === "classical_strings" || backingStyle === "warm_pad") {
            return makePattern(
                "canon_24",
                "2/4 Classical Pulse",
                "D U",
                "Warm 2/4 down-strum on beat 1 answered by a gentle beat-2 up-strum",
                [
                    { beat: 0, dur: 1, dir: "down" },
                    { beat: 1, dur: 1, dir: "up" }
                ]
            );
        }
        return makePattern(
            "duple_24",
            "2/4 Folk Drive",
            "D - D U",
            "Crisp 2/4 acoustic march with a lifted up-strum on the '&' of beat 2",
            [
                { beat: 0, dur: 1, dir: "down" },
                { beat: 1, dur: 0.5, dir: "down" },
                { beat: 1.5, dur: 0.5, dir: "up" }
            ]
        );
    }

    // 4/4 Standard Time (all beat-anchored for Song Arranger invariant 15b)
    if (backingStyle === "warm_pad" || backingStyle === "classical_strings") {
        return makePattern(
            "ballad_du_44",
            "Ballad Down-Up",
            "D - D U",
            "Sustained half-note down-strum followed by a warm beat-3 down and beat-4 up-strum",
            [
                { beat: 0, dur: 2, dir: "down" },
                { beat: 2, dur: 1, dir: "down" },
                { beat: 3, dur: 1, dir: "up" }
            ]
        );
    }
    if (backingStyle === "jazz_brushes") {
        return makePattern(
            "jazz_swing_44",
            "Jazz Swing Comp",
            "D - D U D - D U",
            "Laid-back swung acoustic jazz comping with light triplet up-strums into beats 3 and 1",
            [
                { beat: 0, dur: 1, dir: "down" },
                { beat: 1, dur: 0.67, dir: "down" },
                { beat: 1.67, dur: 0.33, dir: "up" },
                { beat: 2, dur: 1, dir: "down" },
                { beat: 3, dur: 0.67, dir: "down" },
                { beat: 3.67, dur: 0.33, dir: "up" }
            ]
        );
    }
    if (bpm <= 112) {
        return makePattern(
            "folk_pop_44",
            "Folk-Pop Groove",
            "D - D U D - D U",
            "Driving acoustic folk-pop groove with up-strums on the '&' of beats 2 and 4",
            [
                { beat: 0, dur: 1, dir: "down" },
                { beat: 1, dur: 0.5, dir: "down" },
                { beat: 1.5, dur: 0.5, dir: "up" },
                { beat: 2, dur: 1, dir: "down" },
                { beat: 3, dur: 0.5, dir: "down" },
                { beat: 3.5, dur: 0.5, dir: "up" }
            ]
        );
    }
    return makePattern(
        "folk_du_44",
        "Folk Down-Up",
        "D - D - D - D U",
        "Steady acoustic down-strums with a crisp up-strum pickup on the '&' of beat 4",
        [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    );
}

function resolveSoundingTabStringForArp(shape, targetTab) {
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
 * Generates the 4/5/6-string muted-bass-respecting Guitar Chords accompaniment track
 * (`lane: "chords"`, `hand: "left"`) for any Piano Song, using explicit `song.chords`
 * or automatic harmonic inference via `inferChordsFromNotes(song)`.
 * Emits rich down/up strum events (`playStyle: "strum"`) by default, or distinct per-string
 * arpeggio figures (`playStyle: "arpeggio"`) when `options.chordPlayStyle === "arpeggio"`.
 */
export function generateChordTrack(pianoSong, melodyNotes = [], options = {}) {
    const bpm = pianoSong.bpm || 100;
    const beatsPerMeasure = pianoSong.beatsPerMeasure || 4;
    const timeSignature = Array.isArray(pianoSong.timeSignature) && pianoSong.timeSignature.length === 2
        ? [pianoSong.timeSignature[0], pianoSong.timeSignature[1]]
        : [beatsPerMeasure, 4];
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const backingStyle = options.backingStyle || BackingTrackEngine.resolveBackingStyle(pianoSong);

    let maxSongOnset = 0;
    let maxSongEnd = measureSec;
    const allSrcNotes = Array.isArray(pianoSong.notes) && pianoSong.notes.length > 0 ? pianoSong.notes : melodyNotes;
    for (let i = 0; i < allSrcNotes.length; i++) {
        const n = allSrcNotes[i];
        if (n.time > maxSongOnset) maxSongOnset = n.time;
        const e = n.time + (n.duration || 0.4);
        if (e > maxSongEnd) maxSongEnd = e;
    }

    const numMeasures = Math.max(
        1,
        Math.floor((maxSongOnset + 0.02) / measureSec) + 1,
        Array.isArray(pianoSong.chords) ? pianoSong.chords.length : 0
    );

    const hasExplicitChords = Array.isArray(pianoSong.chords) &&
        pianoSong.chords.some((c) => typeof c === "string" && c.trim().length > 0);
    const inferredChords = inferChordsFromNotes(pianoSong);

    const normalizedChords = [];
    let lastValidChord = pianoSong.keySignature || "C";
    for (let m = 0; m < numMeasures; m++) {
        if (hasExplicitChords && m < pianoSong.chords.length) {
            const raw = pianoSong.chords[m];
            normalizedChords.push(typeof raw === "string" ? raw : "");
            if (typeof raw === "string" && raw.trim()) {
                lastValidChord = raw.trim();
            }
        } else if (!hasExplicitChords) {
            const inf = inferredChords[m] || lastValidChord;
            normalizedChords.push(inf);
            lastValidChord = inf;
        } else {
            normalizedChords.push(lastValidChord);
        }
    }

    const isArpeggioMode = options.chordPlayStyle === "arpeggio" || options.arpeggio === true;
    const pattern = selectStrumPatternForMeter(timeSignature, beatsPerMeasure, bpm, backingStyle);
    const strumPatternMeta = isArpeggioMode
        ? null
        : {
            id: pattern.id,
            name: pattern.name,
            notation: pattern.notation,
            beats: pattern.beats.map((b) => ({ ...b })),
            description: pattern.description
        };
    const chordNotes = [];

    for (let m = 0; m < numMeasures; m++) {
        const barEntry = normalizedChords[m];
        // Honor intentional empty pickup/solo bars (`""`) when explicit chords exist
        if (hasExplicitChords && (!barEntry || !barEntry.trim())) {
            continue;
        }

        const segments = parseGuitarChordBar(barEntry || lastValidChord);
        if (segments.length === 0) continue;

        const mStart = m * measureSec;

        if (isArpeggioMode) {
            // Distinct per-string plucked PIMA arpeggio figures (`playStyle: "arpeggio"`, never collapsed into a brick)
            const stepBeats = 0.5;
            const stringSeq = beatsPerMeasure === 3
                ? ["bass", 2, 1, 0, 1, 2]
                : (beatsPerMeasure <= 2 ? ["bass", 2, 1, 0] : ["bass", 2, 1, 0, 1, 2, 1, 0]);
            for (let k = 0; k < stringSeq.length; k++) {
                const beatOffset = k * stepBeats;
                if (beatOffset >= beatsPerMeasure - 1e-4) break;
                const pluckTime = mStart + beatOffset * beatSec;
                if (m === numMeasures - 1 && pluckTime > maxSongEnd - 0.08 && k > 0) break;

                const frac = beatOffset / beatsPerMeasure;
                let seg = segments[0];
                for (let s = 0; s < segments.length; s++) {
                    if (frac >= segments[s].startFraction - 1e-4 && frac < segments[s].endFraction - 1e-4) {
                        seg = segments[s];
                        break;
                    }
                }
                const bassEadgbe = seg.shape.bassStringIdx >= 0 ? seg.shape.bassStringIdx : 2;
                const desiredTab = stringSeq[k] === "bass" ? eadgbeIndexToTabString(bassEadgbe) : stringSeq[k];
                const sIdx = resolveSoundingTabStringForArp(seg.shape, desiredTab);
                const fret = seg.shape.fretsTab[sIdx];
                if (fret === null || fret === undefined || fret < 0 || fret > GUITAR_MAX_FRET) continue;
                const strMeta = GUITAR_STRINGS[sIdx];
                const finger = fret === 0 ? 0 : Math.max(1, Math.min(4, seg.shape.fingersTab[sIdx] || 1));
                const fStyle = getGuitarFingerStyle(finger);
                const clippedDur = Math.max(MIN_DURATION_SEC, stepBeats * beatSec - ARTICULATION_GAP_SEC);

                chordNotes.push({
                    pitch: strMeta.openMidi + fret,
                    time: round4(pluckTime),
                    duration: round4(clippedDur),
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
            }
            continue;
        }

        const pulses = pattern.pulses;

        for (let pIdx = 0; pIdx < pulses.length; pIdx++) {
            const pulse = pulses[pIdx];
            const frac = pulse.beat / beatsPerMeasure;
            const strumTime = mStart + pulse.beat * beatSec;

            // Stop cleanly on final measure if past final note's release
            if (m === numMeasures - 1 && strumTime > maxSongEnd - 0.08 && pIdx > 0) {
                break;
            }

            // Pick active split-bar chord segment at this beat fraction
            let seg = segments[0];
            for (let s = 0; s < segments.length; s++) {
                if (frac >= segments[s].startFraction - 1e-4 && frac < segments[s].endFraction - 1e-4) {
                    seg = segments[s];
                    break;
                }
            }

            const rawDur = pulse.durBeats * beatSec;
            const clippedDur = Math.max(MIN_DURATION_SEC, rawDur - ARTICULATION_GAP_SEC);
            if (pulse.bassOnly && seg.shape && seg.shape.bassStringIdx >= 0) {
                const sIdx = resolveSoundingTabStringForArp(seg.shape, eadgbeIndexToTabString(seg.shape.bassStringIdx));
                const fret = seg.shape.fretsTab[sIdx];
                const strMeta = GUITAR_STRINGS[sIdx];
                const finger = fret === 0 ? 0 : Math.max(1, Math.min(4, seg.shape.fingersTab[sIdx] || 1));
                const fStyle = getGuitarFingerStyle(finger);
                chordNotes.push({
                    pitch: strMeta.openMidi + fret,
                    time: round4(strumTime),
                    duration: round4(clippedDur),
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

            const chordGroupId = `m${m}_p${pIdx}_${seg.symbol}`;
            const dir = pulse.dir === "up" ? "up" : "down";
            const strumOpts = {
                strumDir: dir,
                strumDirection: dir,
                playStyle: "strum",
                lane: "chords",
                hand: "left",
                chordSymbol: seg.symbol,
                chordGroupId
            };

            const strumNotes = chordToTabNotes(seg.shape, strumTime, clippedDur, strumOpts);
            for (let k = 0; k < strumNotes.length; k++) {
                const sn = strumNotes[k];
                sn.playStyle = "strum";
                sn.strumDirection = dir;
                sn.strumDir = dir;
                chordNotes.push(sn);
            }
        }
    }

    return {
        chordNotes,
        chords: normalizedChords,
        strumPattern: strumPatternMeta ? strumPatternMeta.id : "arpeggio",
        strumPatternMeta
    };
}

/**
 * Eliminates any simultaneous same-string different-fret collisions (`|dt| <= 55ms`)
 * between Melody (`right`) and Chords (`left`) tracks so full Chord-Melody play is 100% playable.
 *
 * Options:
 *   - `omitMelodyOnStrumBeat` (default `false`): when `true` (used by Curriculum Part 3 combined lessons),
 *     omits any melody/non-strum note simultaneous (`|dt| <= 55ms`) with a multi-string `playStyle === "strum"`
 *     group so strum beats display ONLY the intact chord strum brick without overlapping plucked pills or
 *     carved-out chord strings (single-string Boom-Chuck / arpeggio chord notes are never treated as strums).
 *   - `clampStrumDurations` (default `false`): when `true`, clamps each strum group's duration so it stops
 *     cleanly (`ARTICULATION_GAP_SEC`) before the next note played (leaving the final event untouched).
 */
export function resolveSimultaneousCollisions(melodyNotes, chordNotes, options = {}) {
    const omitMelodyOnStrumBeat = Boolean(options && options.omitMelodyOnStrumBeat);
    const clampStrumDurations = Boolean(options && options.clampStrumDurations);

    let mel = melodyNotes.map((n) => ({ ...n }));
    const chd = chordNotes.map((n) => ({ ...n }));
    const droppedChordIndices = new Set();

    if (omitMelodyOnStrumBeat) {
        // Collect timestamps of genuine multi-string strum groups (>= 2 notes with playStyle === "strum")
        const strumGroupsByKey = new Map();
        for (let j = 0; j < chd.length; j++) {
            const c = chd[j];
            if (c.playStyle !== "strum") continue;
            const key = c.chordGroupId ? String(c.chordGroupId) : `t_${Math.round(c.time * 1000)}`;
            let grp = strumGroupsByKey.get(key);
            if (!grp) {
                grp = { time: c.time, count: 0 };
                strumGroupsByKey.set(key, grp);
            }
            grp.count++;
        }
        const strumBeatTimes = [];
        for (const grp of strumGroupsByKey.values()) {
            if (grp.count >= 2) {
                strumBeatTimes.push(grp.time);
            }
        }
        if (strumBeatTimes.length > 0) {
            mel = mel.filter((m) => !strumBeatTimes.some((st) => Math.abs(m.time - st) <= CHORD_CLUSTER_SEC));
        }
    }

    for (let i = 0; i < mel.length; i++) {
        const m = mel[i];

        // Track strings occupied by OTHER simultaneous melody notes (e.g. double-stops / Travis pinches)
        const simOtherMel = [];
        for (let k = 0; k < mel.length; k++) {
            if (k !== i && Math.abs(mel[k].time - m.time) <= CHORD_CLUSTER_SEC) {
                simOtherMel.push(mel[k]);
            }
        }
        const conflictsWithOtherMel = (str, fret) =>
            simOtherMel.some((om) => om.string === str && om.fret !== fret);

        // Collect all non-dropped chord notes simultaneous with melody note `m`
        const simChordIndices = [];
        for (let j = 0; j < chd.length; j++) {
            if (droppedChordIndices.has(j)) continue;
            if (Math.abs(chd[j].time - m.time) <= CHORD_CLUSTER_SEC) {
                simChordIndices.push(j);
            }
        }
        if (simChordIndices.length === 0) continue;

        // 1. Exact-Pitch Alignment: lock melody onto the exact matching chord string & fret if available
        const exactPitchIdx = simChordIndices.find(
            (j) => chd[j].pitch === m.pitch && !conflictsWithOtherMel(chd[j].string, chd[j].fret)
        );
        if (exactPitchIdx !== undefined) {
            const match = chd[exactPitchIdx];
            m.string = match.string;
            m.stringName = match.stringName;
            m.fret = match.fret;
            m.finger = match.finger;
            m.fingerLabel = match.fingerLabel;
            m.fingerColor = match.fingerColor;
            continue;
        }

        // 2. Check if any simultaneous chord note occupies `m.string` at a DIFFERENT fret
        const conflicting = simChordIndices.filter(
            (j) => chd[j].string === m.string && chd[j].fret !== m.fret
        );
        if (conflicting.length === 0) continue;

        // Try relocating `m` to a conflict-free alternate playable `(string, fret)` preferring close frets & treble strings
        const alts = getPlayablePositionsForPitch(m.pitch, GUITAR_MAX_FRET).sort((a, b) => {
            const da = Math.abs(a.fret - m.fret) + (a.string > 2 ? 0.6 : 0);
            const db = Math.abs(b.fret - m.fret) + (b.string > 2 ? 0.6 : 0);
            return da - db;
        });

        let relocated = false;
        for (const pos of alts) {
            if (Math.abs(pos.fret - m.fret) > 4) continue; // Avoid awkward 5+ fret mid-chord jumps; prefer targeted chord trim
            if (conflictsWithOtherMel(pos.string, pos.fret)) continue;
            const hasConflict = simChordIndices.some(
                (j) => chd[j].string === pos.string && chd[j].fret !== pos.fret
            );
            if (!hasConflict) {
                const finger = pos.fret === 0 ? 0 : Math.min(4, Math.max(1, pos.fret));
                const fStyle = getGuitarFingerStyle(finger);
                m.string = pos.string;
                m.stringName = pos.stringName;
                m.fret = pos.fret;
                m.finger = finger;
                m.fingerLabel = fStyle.diagramLabel;
                m.fingerColor = fStyle.primary;
                relocated = true;
                break;
            }
        }

        // 3. Targeted Chord-String Trim: omit ONLY the colliding chord string(s), preserving remaining harmony
        if (!relocated) {
            for (const j of conflicting) {
                droppedChordIndices.add(j);
            }
        }
    }

    const filteredChords = chd.filter((_, idx) => !droppedChordIndices.has(idx));

    // Guarantee every surviving `playStyle === "strum"` group retains >= 2 strings
    const strumGroupCounts = new Map();
    for (let i = 0; i < filteredChords.length; i++) {
        const c = filteredChords[i];
        if (c.playStyle === "strum" && c.chordGroupId) {
            strumGroupCounts.set(c.chordGroupId, (strumGroupCounts.get(c.chordGroupId) || 0) + 1);
        }
    }
    for (let i = 0; i < filteredChords.length; i++) {
        const c = filteredChords[i];
        if (c.playStyle === "strum" && c.chordGroupId && (strumGroupCounts.get(c.chordGroupId) || 0) < 2) {
            c.playStyle = "arpeggio";
            c.isChordNote = false;
            delete c.chordGroupId;
            delete c.strumDirection;
            delete c.strumDir;
        }
    }

    // Recompute `isUnisonDouble` and `isOctaveDouble` per chordGroupId after any omitted strings
    const seenPitchesByGroup = new Map();
    const seenPcsByGroup = new Map();
    for (let i = 0; i < filteredChords.length; i++) {
        const c = filteredChords[i];
        if (c.playStyle === "arpeggio" && !c.chordGroupId) continue;
        const gid = c.chordGroupId || `t_${Math.round(c.time * 1000)}`;
        if (!seenPitchesByGroup.has(gid)) {
            seenPitchesByGroup.set(gid, new Set());
            seenPcsByGroup.set(gid, new Set());
        }
        const pitchSet = seenPitchesByGroup.get(gid);
        const pcSet = seenPcsByGroup.get(gid);
        c.isUnisonDouble = pitchSet.has(c.pitch);
        c.isOctaveDouble = !c.isUnisonDouble && pcSet.has(c.pitch % 12);
        pitchSet.add(c.pitch);
        pcSet.add(c.pitch % 12);
    }

    const combined = [...mel, ...filteredChords].sort((a, b) => {
        if (Math.abs(a.time - b.time) > 1e-4) return a.time - b.time;
        if (a.lane !== b.lane) return a.lane === "melody" ? -1 : 1;
        return b.string - a.string;
    });

    if (clampStrumDurations && combined.length > 1) {
        // Unique chronological onset times across ALL surviving notes (strums, melody, arpeggio, Boom-Chuck)
        const onsetTimes = [];
        for (let i = 0; i < combined.length; i++) {
            const t = combined[i].time;
            if (onsetTimes.length === 0 || t - onsetTimes[onsetTimes.length - 1] > 1e-4) {
                onsetTimes.push(t);
            }
        }

        const strumGroups = new Map();
        for (let i = 0; i < filteredChords.length; i++) {
            const c = filteredChords[i];
            if (c.playStyle !== "strum") continue;
            const gid = c.chordGroupId ? String(c.chordGroupId) : `t_${Math.round(c.time * 1000)}`;
            let list = strumGroups.get(gid);
            if (!list) {
                list = [];
                strumGroups.set(gid, list);
            }
            list.push(c);
        }

        for (const grpNotes of strumGroups.values()) {
            if (grpNotes.length < 2) continue;
            const grpTime = grpNotes[0].time;
            // Find earliest subsequent note strictly after this strum beat cluster
            let nextTime = null;
            for (let k = 0; k < onsetTimes.length; k++) {
                if (onsetTimes[k] > grpTime + CHORD_CLUSTER_SEC) {
                    nextTime = onsetTimes[k];
                    break;
                }
            }
            if (nextTime !== null) {
                const maxDur = Math.max(MIN_DURATION_SEC, round4(nextTime - grpTime - ARTICULATION_GAP_SEC));
                for (let j = 0; j < grpNotes.length; j++) {
                    if (grpNotes[j].duration > maxDur) {
                        grpNotes[j].duration = maxDur;
                    }
                }
            }
        }
    }

    return {
        melodyNotes: mel,
        chordNotes: filteredChords,
        notes: combined
    };
}

/**
 * Validates all structural, physical, and ergonomic invariants of an Acoustic Guitar Song JSON.
 */
export function verifyGuitarSong(guitarSong) {
    const errors = [];
    if (!guitarSong || typeof guitarSong !== "object") {
        return { valid: false, errors: ["Song object is missing"], stats: null };
    }
    if (guitarSong.instrument !== "guitar") {
        errors.push(`Expected instrument === "guitar", got "${guitarSong.instrument}"`);
    }
    if (guitarSong.tuning !== GUITAR_STANDARD_TUNING) {
        errors.push(`Expected tuning === "${GUITAR_STANDARD_TUNING}", got "${guitarSong.tuning}"`);
    }
    if (guitarSong.maxFret !== GUITAR_MAX_FRET) {
        errors.push(`Expected maxFret === ${GUITAR_MAX_FRET}, got ${guitarSong.maxFret}`);
    }
    if (!Array.isArray(guitarSong.notes) || guitarSong.notes.length === 0) {
        errors.push("Song has no notes");
        return { valid: false, errors, stats: null };
    }

    const ALLOWED_FINGER_COLORS = new Set(
        [0, 1, 2, 3, 4].map((f) => GUITAR_FINGER_PALETTE[f].primary.toUpperCase())
    );
    let melodyNotes = 0;
    let chordNotes = 0;
    let strumNotes = 0;
    let arpeggioNotes = 0;
    let melodyStyleNotes = 0;
    let minFret = Infinity;
    let maxFret = -Infinity;
    const uniqueChords = new Set();
    const strumGroupMeta = new Map();

    for (let i = 0; i < guitarSong.notes.length; i++) {
        const n = guitarSong.notes[i];
        if (!Number.isInteger(n.string) || n.string < 0 || n.string > 5) {
            errors.push(`Note[${i}] invalid string: ${n.string}`);
            continue;
        }
        if (!Number.isInteger(n.fret) || n.fret < 0 || n.fret > GUITAR_MAX_FRET) {
            errors.push(`Note[${i}] invalid fret: ${n.fret}`);
        }
        const expectedPitch = GUITAR_STRINGS[n.string].openMidi + n.fret;
        if (n.pitch !== expectedPitch) {
            errors.push(
                `Note[${i}] pitch mismatch: got ${n.pitch}, expected ${expectedPitch} (string ${n.string} fret ${n.fret})`
            );
        }
        if (!Number.isInteger(n.finger) || n.finger < 0 || n.finger > 4) {
            errors.push(`Note[${i}] invalid finger: ${n.finger}`);
        }
        if (n.fret === 0 && n.finger !== 0) {
            errors.push(`Note[${i}] open string fret 0 must use finger 0, got ${n.finger}`);
        }
        if (n.fret > 0 && n.finger === 0) {
            errors.push(`Note[${i}] fretted note fret ${n.fret} cannot use finger 0`);
        }
        if (typeof n.fingerColor !== "string" || !ALLOWED_FINGER_COLORS.has(n.fingerColor.toUpperCase())) {
            errors.push(`Note[${i}] invalid fingerColor: ${n.fingerColor}`);
        }
        if (n.lane !== "melody" && n.lane !== "chords") {
            errors.push(`Note[${i}] invalid lane: ${n.lane}`);
        }
        if (n.hand !== "right" && n.hand !== "left") {
            errors.push(`Note[${i}] invalid hand: ${n.hand}`);
        }
        if (typeof n.time !== "number" || n.time < -1e-4) {
            errors.push(`Note[${i}] invalid time: ${n.time}`);
        }
        if (typeof n.duration !== "number" || n.duration < 0.1) {
            errors.push(`Note[${i}] invalid duration: ${n.duration}`);
        }
        if (n.playStyle !== undefined) {
            if (n.playStyle !== "strum" && n.playStyle !== "arpeggio" && n.playStyle !== "melody") {
                errors.push(`Note[${i}] invalid playStyle: ${n.playStyle}`);
            } else if (n.playStyle === "strum") {
                strumNotes++;
                if (n.strumDirection !== "down" && n.strumDirection !== "up") {
                    errors.push(`Note[${i}] strum note missing valid strumDirection: ${n.strumDirection}`);
                }
                if (n.strumDir !== n.strumDirection) {
                    errors.push(`Note[${i}] strumDir (${n.strumDir}) does not mirror strumDirection (${n.strumDirection})`);
                }
                if (!n.chordGroupId || !n.chordSymbol) {
                    errors.push(`Note[${i}] strum note missing chordGroupId or chordSymbol`);
                } else {
                    const prev = strumGroupMeta.get(n.chordGroupId);
                    if (!prev) {
                        strumGroupMeta.set(n.chordGroupId, {
                            count: 1,
                            time: n.time,
                            dir: n.strumDirection,
                            symbol: n.chordSymbol
                        });
                    } else {
                        prev.count++;
                        if (Math.abs(prev.time - n.time) > 1e-4 || prev.dir !== n.strumDirection || prev.symbol !== n.chordSymbol) {
                            errors.push(`Note[${i}] inconsistent strum group ${n.chordGroupId}`);
                        }
                    }
                }
            } else if (n.playStyle === "arpeggio") {
                arpeggioNotes++;
            } else {
                melodyStyleNotes++;
            }
        }

        if (n.lane === "melody") melodyNotes++;
        if (n.lane === "chords") chordNotes++;
        if (n.fret < minFret) minFret = n.fret;
        if (n.fret > maxFret) maxFret = n.fret;
        if (n.chordSymbol) uniqueChords.add(n.chordSymbol);
    }

    let downStrums = 0;
    let upStrums = 0;
    for (const [gid, meta] of strumGroupMeta.entries()) {
        if (meta.count < 2) {
            errors.push(`Strum group ${gid} has only ${meta.count} string(s); expected >= 2`);
        }
        if (meta.dir === "up") upStrums++;
        else downStrums++;
    }

    // Check simultaneous same-string different-fret collisions across all notes
    let collisions = 0;
    const sorted = [...guitarSong.notes].sort((a, b) => a.time - b.time);
    for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
            if (sorted[j].time - sorted[i].time > CHORD_CLUSTER_SEC) break;
            if (sorted[i].string === sorted[j].string && sorted[i].fret !== sorted[j].fret) {
                collisions++;
                errors.push(
                    `Simultaneous string ${sorted[i].string} collision at t=${sorted[i].time}: ` +
                    `fret ${sorted[i].fret} (${sorted[i].lane}) vs fret ${sorted[j].fret} (${sorted[j].lane})`
                );
            }
        }
    }

    return {
        valid: errors.length === 0,
        errors,
        stats: {
            totalNotes: guitarSong.notes.length,
            melodyNotes,
            chordNotes,
            strumNotes,
            arpeggioNotes,
            melodyStyleNotes,
            strumGroups: strumGroupMeta.size,
            downStrums,
            upStrums,
            collisions,
            minFret: Number.isFinite(minFret) ? minFret : 0,
            maxFret: Number.isFinite(maxFret) ? maxFret : 0,
            uniqueChords: Array.from(uniqueChords)
        }
    };
}

/**
 * Converts ANY Piano Song JSON (built-in, `songs_data/*.json`, MIDI, MusicXML, Sheet scan)
 * into a complete, playable dual-track Acoustic Guitar Song JSON (`lane: "melody"` + `lane: "chords"`).
 */
export function arrangeSongForGuitar(pianoSong, options = {}) {
    if (!pianoSong || typeof pianoSong !== "object") {
        return null;
    }

    // Idempotent passthrough for already-arranged guitar songs unless forceRearrange is requested
    if (pianoSong.instrument === "guitar" && !options.forceRearrange) {
        const clone = JSON.parse(JSON.stringify(pianoSong));
        if (!clone.tuning) clone.tuning = GUITAR_STANDARD_TUNING;
        if (!clone.maxFret) clone.maxFret = GUITAR_MAX_FRET;
        if (Array.isArray(clone.notes)) {
            const legacyGroupSizes = new Map();
            for (const n of clone.notes) {
                if (!n.playStyle && (n.isChordNote || n.lane === "chords")) {
                    const key = n.chordGroupId || `t_${Math.round((Number(n.time) || 0) * 1000)}`;
                    legacyGroupSizes.set(key, (legacyGroupSizes.get(key) || 0) + 1);
                }
            }
            for (const n of clone.notes) {
                const fStyle = getGuitarFingerStyle(n.finger);
                n.fingerLabel = fStyle.diagramLabel;
                n.fingerColor = fStyle.primary;
                if (!n.stringName && Number.isInteger(n.string) && GUITAR_STRINGS[n.string]) {
                    n.stringName = GUITAR_STRINGS[n.string].name;
                }
                if (!n.playStyle) {
                    if (n.isChordNote || n.lane === "chords") {
                        const key = n.chordGroupId || `t_${Math.round((Number(n.time) || 0) * 1000)}`;
                        n.playStyle = (legacyGroupSizes.get(key) || 0) >= 2 ? "strum" : "arpeggio";
                    } else {
                        n.playStyle = "melody";
                    }
                }
                if (n.playStyle === "strum") {
                    const dir = n.strumDirection === "up" || n.strumDir === "up" ? "up" : "down";
                    n.strumDirection = dir;
                    n.strumDir = dir;
                }
            }
        }
        return clone;
    }

    const bpm = pianoSong.bpm || 100;
    const beatsPerMeasure = pianoSong.beatsPerMeasure || 4;
    const timeSignature = Array.isArray(pianoSong.timeSignature) && pianoSong.timeSignature.length === 2
        ? [pianoSong.timeSignature[0], pianoSong.timeSignature[1]]
        : [beatsPerMeasure, 4];
    const keySignature = pianoSong.keySignature || "C";
    const backingStyle = BackingTrackEngine.resolveBackingStyle(pianoSong);

    // 1. Melody Track (6-String 2nd-Order Viterbi DP Fretboard Solver)
    const rawMelody = extractMelodyFromPianoNotes(pianoSong.notes || []);
    const { notes: fittedMelody, octaveShift } = fitMelodyToGuitarRange(rawMelody, options);
    const melodyNotes = arrangeMelodyNotes(fittedMelody, {
        ...options,
        autoOctaveShift: false,
        lane: "melody",
        hand: "right"
    });

    // 2. Chords Track (Explicit chords or automatic harmonic inference)
    const { chordNotes, chords, strumPattern, strumPatternMeta } = generateChordTrack(pianoSong, melodyNotes, {
        ...options,
        backingStyle
    });

    // 3. Zero-collision Chord-Melody synthesis (preserves both lanes intact by default for L/R isolation)
    const resolved = resolveSimultaneousCollisions(melodyNotes, chordNotes, {
        omitMelodyOnStrumBeat: Boolean(options.omitMelodyOnStrumBeat),
        clampStrumDurations: Boolean(options.clampStrumDurations)
    });

    // Ensure chords array length matches exact measure count of arranged notes
    const measureSec = beatsPerMeasure * (60.0 / bpm);
    let maxOnset = 0;
    for (let i = 0; i < resolved.notes.length; i++) {
        if (resolved.notes[i].time > maxOnset) maxOnset = resolved.notes[i].time;
    }
    const expectedBars = Math.max(1, Math.floor((maxOnset + 0.02) / measureSec) + 1);
    const finalChords = chords.slice(0, Math.max(chords.length, expectedBars));
    const fallbackSym = finalChords.slice().reverse().find((c) => typeof c === "string" && c.trim()) || keySignature;
    while (finalChords.length < expectedBars) {
        finalChords.push(fallbackSym);
    }

    return {
        id: pianoSong.id || "guitar_song",
        title: pianoSong.title || "Untitled Guitar Song",
        artist: pianoSong.artist || "Traditional",
        instrument: "guitar",
        tuning: GUITAR_STANDARD_TUNING,
        maxFret: GUITAR_MAX_FRET,
        originalInstrument: pianoSong.instrument || "piano",
        bpm,
        beatsPerMeasure,
        timeSignature,
        keySignature,
        backingStyle,
        strumPattern: strumPatternMeta,
        chords: finalChords,
        notes: resolved.notes,
        arrangement: {
            strumPattern
        },
        arrangerMeta: {
            octaveShift,
            strumPattern,
            strumPatternMeta,
            melodyCount: resolved.melodyNotes.length,
            chordCount: resolved.chordNotes.length,
            uniqueChords: Array.from(new Set(resolved.chordNotes.map((n) => n.chordSymbol).filter(Boolean)))
        }
    };
}

export class GuitarArranger {
    static arrangeSongForGuitar(pianoSong, options = {}) {
        return arrangeSongForGuitar(pianoSong, options);
    }

    static arrangeMelodyNotes(notes, options = {}) {
        return arrangeMelodyNotes(notes, options);
    }

    static generateChordTrack(pianoSong, melodyNotes = [], options = {}) {
        return generateChordTrack(pianoSong, melodyNotes, options);
    }

    static resolveSimultaneousCollisions(melodyNotes, chordNotes, options = {}) {
        return resolveSimultaneousCollisions(melodyNotes, chordNotes, options);
    }

    static verifyGuitarSong(guitarSong) {
        return verifyGuitarSong(guitarSong);
    }
}
