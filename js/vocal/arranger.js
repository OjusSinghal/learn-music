/**
 * Universal Vocal Song Arranger & Movable-Sa Transposer (`VocalArranger`)
 *
 * Converts ANY Piano, MIDI, MusicXML, Sheet Music Scan, or QuickComposer Song JSON
 * into a clean, monophonic, tonic-relative Hindustani Sargam Vocal Song (`instrument: "vocal"`):
 *   - Extracts the top singing melody voice with zero simultaneous collisions (`|dt| <= 55ms`)
 *   - Maps key-relative pitches to authentic movable-Sa `swaraOffset` values (`S, r, R, ..., N`)
 *   - Optimally octave-fits & folds melodies into the active Male/Female vocal compass (`-5..+19`)
 *   - Annotates every note with `pitch`, `targetFreqHz` (Just Intonation or 12-TET),
 *     Bhatkhande `swaraName`, `sargam`, `devanagari`, `saptak`, `swaraColor`, and `matra`
 *   - Infers closest Bhatkhande Thaat and maps meter to an authentic Tanpura + Tabla `backingStyle`
 *   - Re-transposes native Vocal curriculum parts & repertoire songs cleanly whenever
 *     `{ voiceType, saMidi, tuning }` changes without mutating canonical templates
 */

import { parseKeySignature } from "../audio/backing_track.js";
import {
    VOCAL_BOARD_MIN_OFFSET,
    VOCAL_MAX_OFFSET,
    VOCAL_EXTENDED_MIN_OFFSET,
    VOCAL_EXTENDED_MAX_OFFSET,
    VOICE_PRESETS,
    THAAT_DEFINITIONS,
    TAAL_DEFINITIONS,
    VOCAL_BACKING_STYLES,
    swaraOffsetToInfo,
    swaraToFreq,
    midiToNoteName,
    midiToKeySignature,
    midiToFreq12Tet,
    getRagaDroneNote,
    normalizeTanpuraTuningLabel,
    resolveVocalSongForTonic
} from "./swaras.js";

const CLUSTER_WINDOW_SEC = 0.055;
const MIN_VOCAL_ONSET_GAP_SEC = 0.065;
const ARTICULATION_GAP_SEC = 0.025;
const MIN_DURATION_SEC = 0.14;
const FORBIDDEN_HEX_RE = /^#(?:ef4444|f87171|b91c1c)$/i;

function round4(v) {
    return Math.round(v * 10000) / 10000;
}

/**
 * Extracts a clean, strictly monophonic singing melody line from any Piano/MIDI/imported note list.
 */
export function extractVocalMelody(sourceNotes) {
    if (!Array.isArray(sourceNotes) || sourceNotes.length === 0) return [];

    const vocalOrTreble = sourceNotes.filter(
        (n) => n && (
            n.lane === "vocal" ||
            n.hand === "right" ||
            n.clef === "treble" ||
            (!n.hand && !n.clef && (n.pitch ?? n.midi ?? 60) >= 55)
        )
    );
    const pool = vocalOrTreble.length > 0 ? vocalOrTreble : sourceNotes.filter(Boolean);

    const sorted = pool
        .map((n) => ({
            pitch: Math.round(Number(n.pitch !== undefined ? n.pitch : (n.midi !== undefined ? n.midi : 60))),
            time: Math.max(0, Number(n.time) || 0),
            duration: Math.max(MIN_DURATION_SEC, Number(n.duration) || 0.45),
            lyric: typeof n.lyric === "string" && n.lyric.trim() ? n.lyric.trim() : null,
            ornament: n.ornament || null
        }))
        .sort((a, b) => (a.time - b.time) || (b.pitch - a.pitch));

    // Collapse simultaneous clusters (`<= 55ms`) to the top singing voice
    const melody = [];
    for (let i = 0; i < sorted.length; i++) {
        const cur = sorted[i];
        const prev = melody[melody.length - 1];
        if (prev && Math.abs(cur.time - prev.time) <= MIN_VOCAL_ONSET_GAP_SEC) {
            if (cur.pitch > prev.pitch) {
                prev.pitch = cur.pitch;
                prev.duration = Math.max(prev.duration, cur.duration);
                if (cur.lyric) prev.lyric = cur.lyric;
            }
        } else {
            melody.push({ ...cur });
        }
    }

    // Ensure clean legato / articulation release without un-singable overlap
    for (let i = 0; i < melody.length - 1; i++) {
        const dt = melody[i + 1].time - melody[i].time;
        if (dt > MIN_DURATION_SEC + ARTICULATION_GAP_SEC && melody[i].duration > dt - ARTICULATION_GAP_SEC) {
            melody[i].duration = round4(Math.max(MIN_DURATION_SEC, dt - ARTICULATION_GAP_SEC));
        } else if (dt > MIN_DURATION_SEC && melody[i].duration > dt - 0.005) {
            melody[i].duration = round4(Math.max(MIN_DURATION_SEC, dt - 0.005));
        }
    }

    return melody;
}

/**
 * Determines the source song's tonic pitch class (`0..11`) from `keySignature` or cadence heuristic.
 */
function resolveSongKeyRootPc(song, melody) {
    if (song && typeof song.keySignature === "string" && song.keySignature.trim()) {
        const parsed = parseKeySignature(song.keySignature);
        if (parsed && Number.isInteger(parsed.rootPc)) {
            return parsed.rootPc;
        }
    }
    if (Array.isArray(melody) && melody.length > 0) {
        const lastPitch = melody[melody.length - 1].pitch;
        return ((Math.round(lastPitch) % 12) + 12) % 12;
    }
    return 0;
}

/**
 * Selects the optimal global octave shift and folds any wide instrumental outliers into
 * the singable Hindustani vocal compass (`minOffset = -5 [P̣]` .. `maxOffset = +19 [Ṗ]`),
 * preserving exact `swaraIndex` (`0..11`) on every note.
 */
export function fitMelodyToVocalRange(notesWithRawOffsets, options = {}) {
    if (!Array.isArray(notesWithRawOffsets) || notesWithRawOffsets.length === 0) {
        return { notes: [], octaveShift: 0 };
    }

    const minOffset = Number.isFinite(Number(options.minOffset)) ? Math.round(Number(options.minOffset)) : VOCAL_BOARD_MIN_OFFSET;
    const maxOffset = Number.isFinite(Number(options.maxOffset)) ? Math.round(Number(options.maxOffset)) : VOCAL_MAX_OFFSET;
    const sweetMin = Number.isFinite(Number(options.sweetMinOffset)) ? Math.round(Number(options.sweetMinOffset)) : -5; // Mandra P̣
    const sweetMax = Number.isFinite(Number(options.sweetMaxOffset)) ? Math.round(Number(options.sweetMaxOffset)) : 12; // Taar Ṡ

    const candidates = [-36, -24, -12, 0, 12, 24, 36];
    let bestShift = 0;
    let bestCost = Infinity;

    for (let c = 0; c < candidates.length; c++) {
        const shift = candidates[c];
        let cost = 0;
        for (let i = 0; i < notesWithRawOffsets.length; i++) {
            const off = notesWithRawOffsets[i].rawOffset + shift;
            if (off < minOffset) {
                cost += 90 + (minOffset - off) * 8;
            } else if (off > maxOffset) {
                cost += 90 + (off - maxOffset) * 8;
            } else if (off < sweetMin) {
                cost += (sweetMin - off) * 2.2;
            } else if (off > sweetMax) {
                cost += (off - sweetMax) * 2.0;
            } else {
                // Slight preference for centering around Madhya Ga–Pa (offset ~4..7)
                cost += Math.abs(off - 5.5) * 0.15;
            }
        }
        if (cost < bestCost) {
            bestCost = cost;
            bestShift = shift;
        }
    }

    const fitted = notesWithRawOffsets.map((n) => {
        let off = Math.round(n.rawOffset + bestShift);
        while (off < minOffset) off += 12;
        while (off > maxOffset) off -= 12;
        return {
            ...n,
            swaraOffset: off
        };
    });

    return { notes: fitted, octaveShift: bestShift };
}

/**
 * Classifies a melody's set of `swaraIndex` values (`0..11`) to the closest Bhatkhande Thaat.
 */
export function inferHindustaniThaat(swaraIndices, keyMode = "major") {
    const used = new Set(Array.isArray(swaraIndices) ? swaraIndices : []);
    if (used.size === 0) return keyMode === "minor" ? "Asavari" : "Bilawal";

    const orderedEntries = keyMode === "minor"
        ? [
            ["Asavari", THAAT_DEFINITIONS.Asavari],
            ["Kafi", THAAT_DEFINITIONS.Kafi],
            ["Bhairavi", THAAT_DEFINITIONS.Bhairavi],
            ...Object.entries(THAAT_DEFINITIONS).filter(([k]) => k !== "Asavari" && k !== "Kafi" && k !== "Bhairavi")
        ]
        : Object.entries(THAAT_DEFINITIONS);

    let bestThaat = orderedEntries[0][0];
    let bestOverlap = -1;
    let bestOutside = Infinity;

    for (const [name, def] of orderedEntries) {
        const thaatSet = new Set(def.swaras);
        let outside = 0;
        let overlap = 0;
        for (const s of used) {
            if (thaatSet.has(s)) overlap++;
            else outside++;
        }
        if (outside < bestOutside || (outside === bestOutside && overlap > bestOverlap)) {
            bestOutside = outside;
            bestOverlap = overlap;
            bestThaat = name;
        }
    }

    if (bestOutside >= 3) {
        return "Mishra";
    }
    return bestThaat;
}

/**
 * Chooses the most musical Hindustani Tanpura + Tabla backing style for an adapted Western meter.
 */
function inferVocalBackingStyle(song) {
    if (song && typeof song.backingStyle === "string" && VOCAL_BACKING_STYLES.has(song.backingStyle)) {
        return song.backingStyle;
    }
    const ts = Array.isArray(song?.timeSignature) && song.timeSignature.length === 2
        ? song.timeSignature
        : [song?.beatsPerMeasure || 4, 4];
    const [num, den] = ts;
    const bpm = Number(song?.bpm) || 90;

    if (num === 7) return "tanpura_rupak";
    if (num === 5 || num === 10) return "tanpura_jhaptaal";
    if (num === 12 && den === 4) return "tanpura_ektaal";
    if (num === 3 || num === 6) return "tanpura_dadra";
    if (num === 2 || bpm >= 104) return "tanpura_keherwa";
    return "tanpura_teentaal";
}

/**
 * Transposes any Vocal Song JSON to a target tonic/voice/tuning without mutating the source.
 */
export function transposeVocalSong(vocalSong, options = {}) {
    return resolveVocalSongForTonic(vocalSong, options);
}

/**
 * Validates all structural, monophonic, tonic-relative, and calm-palette invariants of a Vocal Song JSON.
 */
export function verifyVocalSong(vocalSong) {
    const errors = [];
    if (!vocalSong || typeof vocalSong !== "object") {
        return { valid: false, errors: ["Song is null or not an object"], stats: {} };
    }
    if (vocalSong.instrument !== "vocal") {
        errors.push(`Expected instrument === "vocal", got "${vocalSong.instrument}"`);
    }
    if (!VOCAL_BACKING_STYLES.has(vocalSong.backingStyle)) {
        errors.push(`Invalid vocal backingStyle: "${vocalSong.backingStyle}"`);
    }
    if (!Array.isArray(vocalSong.notes) || vocalSong.notes.length === 0) {
        errors.push("Vocal song has zero notes");
        return { valid: false, errors, stats: { totalNotes: 0, overlaps: 0 } };
    }

    const saMidi = Number.isFinite(Number(vocalSong.saMidi))
        ? Math.round(Number(vocalSong.saMidi))
        : (Number.isFinite(Number(vocalSong.defaultSaMidi)) ? Math.round(Number(vocalSong.defaultSaMidi)) : 49);

    let minOffset = Infinity;
    let maxOffset = -Infinity;
    const uniqueSwaras = new Set();

    for (let i = 0; i < vocalSong.notes.length; i++) {
        const n = vocalSong.notes[i];
        if (!Number.isInteger(n.swaraOffset) || n.swaraOffset < VOCAL_EXTENDED_MIN_OFFSET || n.swaraOffset > VOCAL_EXTENDED_MAX_OFFSET) {
            errors.push(`Note[${i}] invalid swaraOffset: ${n.swaraOffset}`);
        }
        if (!Number.isInteger(n.pitch) || n.pitch !== saMidi + n.swaraOffset) {
            errors.push(`Note[${i}] pitch (${n.pitch}) !== saMidi (${saMidi}) + swaraOffset (${n.swaraOffset})`);
        }
        if (typeof n.targetFreqHz !== "number" || !Number.isFinite(n.targetFreqHz) || n.targetFreqHz < 55 || n.targetFreqHz > 1600) {
            errors.push(`Note[${i}] invalid targetFreqHz: ${n.targetFreqHz}`);
        }
        if (typeof n.time !== "number" || !Number.isFinite(n.time) || n.time < -1e-4) {
            errors.push(`Note[${i}] invalid time: ${n.time}`);
        }
        if (typeof n.duration !== "number" || !Number.isFinite(n.duration) || n.duration < MIN_DURATION_SEC - 1e-4) {
            errors.push(`Note[${i}] invalid duration (< ${MIN_DURATION_SEC}s): ${n.duration}`);
        }
        if (n.lane !== "vocal" || n.hand !== "right") {
            errors.push(`Note[${i}] expected lane="vocal" & hand="right", got lane="${n.lane}", hand="${n.hand}"`);
        }
        if (typeof n.swaraColor !== "string" || !/^#[0-9a-f]{6}$/i.test(n.swaraColor) || FORBIDDEN_HEX_RE.test(n.swaraColor)) {
            errors.push(`Note[${i}] invalid or forbidden swaraColor: ${n.swaraColor}`);
        }
        if (n.swaraOffset < minOffset) minOffset = n.swaraOffset;
        if (n.swaraOffset > maxOffset) maxOffset = n.swaraOffset;
        uniqueSwaras.add(n.swaraIndex);
    }

    // Check strictly monophonic (zero simultaneous onset collisions <= 55ms)
    let overlaps = 0;
    const sorted = [...vocalSong.notes].sort((a, b) => a.time - b.time);
    for (let i = 0; i < sorted.length - 1; i++) {
        if (sorted[i + 1].time - sorted[i].time <= CLUSTER_WINDOW_SEC) {
            overlaps++;
            errors.push(`Simultaneous vocal collision at t=${sorted[i].time} (${sorted[i].displayLabel} vs ${sorted[i + 1].displayLabel})`);
        }
    }

    return {
        valid: errors.length === 0,
        errors,
        stats: {
            totalNotes: vocalSong.notes.length,
            overlaps,
            minOffset: Number.isFinite(minOffset) ? minOffset : 0,
            maxOffset: Number.isFinite(maxOffset) ? maxOffset : 0,
            uniqueSwaraCount: uniqueSwaras.size
        }
    };
}

/**
 * Converts ANY Song JSON (Piano library, `songs_data/*.json`, MIDI, MusicXML, Sheet Scan,
 * or native Vocal song) into a verified, movable-Sa Vocal Song JSON ready for Studio playback.
 */
export function arrangeSongForVocal(sourceSong, options = {}) {
    if (!sourceSong || typeof sourceSong !== "object") {
        return null;
    }

    // Idempotent passthrough + live tonic transposition for native vocal songs
    if (sourceSong.instrument === "vocal" && !options.forceRearrange) {
        return resolveVocalSongForTonic(sourceSong, options);
    }

    const voiceRaw = options.voiceType || options.voiceProfile || "male";
    const voiceType = String(voiceRaw).toLowerCase() === "female"
        ? "female"
        : (String(voiceRaw).toLowerCase() === "auto" ? "auto" : "male");
    const preset = VOICE_PRESETS[voiceType] || VOICE_PRESETS.male;

    const saMidi = Number.isFinite(Number(options.saMidi))
        ? Math.round(Number(options.saMidi))
        : (Number.isFinite(Number(options.tonicSaMidi)) ? Math.round(Number(options.tonicSaMidi)) : preset.defaultSaMidi);
    const tuningRaw = String(options.tuning || options.tuningSystem || options.intonation || "just").toLowerCase();
    const tuning = (tuningRaw === "12tet" || tuningRaw === "12-tet") ? "12tet" : "just";

    const bpm = Number(sourceSong.bpm) > 0 ? Number(sourceSong.bpm) : 96;
    const beatsPerMeasure = Number(sourceSong.beatsPerMeasure) > 0 ? Number(sourceSong.beatsPerMeasure) : 4;
    const timeSignature = Array.isArray(sourceSong.timeSignature) && sourceSong.timeSignature.length === 2
        ? [sourceSong.timeSignature[0], sourceSong.timeSignature[1]]
        : [beatsPerMeasure, 4];

    const backingStyle = inferVocalBackingStyle(sourceSong);
    const taalMeta = TAAL_DEFINITIONS[backingStyle] || TAAL_DEFINITIONS.tanpura_teentaal;

    // 1. Extract strictly monophonic singing melody
    const melody = extractVocalMelody(sourceSong.notes || []);

    // 2. Express pitches relative to song's key root (movable-Sa) or concert Sa
    const rootPc = resolveSongKeyRootPc(sourceSong, melody);
    const baseTonicMidi = options.preserveConcertKey
        ? saMidi
        : (Math.floor(saMidi / 12) * 12 + rootPc);

    const rawWithOffsets = melody.map((n) => ({
        ...n,
        rawOffset: n.pitch - baseTonicMidi
    }));

    // 3. Fit into singable Male/Female vocal compass (`-5..+19` around Sa)
    const { notes: fitted, octaveShift } = fitMelodyToVocalRange(rawWithOffsets, {
        minOffset: options.minOffset ?? VOCAL_BOARD_MIN_OFFSET,
        maxOffset: options.maxOffset ?? VOCAL_MAX_OFFSET,
        sweetMinOffset: options.sweetMinOffset ?? -5,
        sweetMaxOffset: options.sweetMaxOffset ?? 12
    });

    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const keySignature = midiToKeySignature(saMidi);
    const swaraSet = new Set();

    const vocalNotes = fitted.map((n) => {
        const info = swaraOffsetToInfo(n.swaraOffset);
        swaraSet.add(info.swaraIndex);
        const resolvedPitch = saMidi + n.swaraOffset;
        const targetFreqHz = swaraToFreq(n.swaraOffset, saMidi, tuning);
        const beatIndex = Math.max(0, Math.round(n.time / beatSec));
        const matra = (beatIndex % taalMeta.taalBeats) + 1;

        return {
            swaraOffset: n.swaraOffset,
            pitch: resolvedPitch,
            targetFreqHz,
            freqHz: targetFreqHz,
            time: round4(n.time),
            duration: round4(Math.max(MIN_DURATION_SEC, n.duration)),
            swaraIndex: info.swaraIndex,
            saptak: info.saptak,
            saptakNumber: info.saptakNumber,
            swaraCode: info.swaraCode,
            swaraName: info.swaraName,
            sargam: info.sargam,
            displayLabel: info.displayLabel,
            bhatkhandeDisplay: info.bhatkhandeDisplay,
            devanagari: info.devanagari,
            swaraDevanagari: info.swaraDevanagari,
            swaraRole: info.swaraRole,
            swaraColor: info.swaraColor,
            isVadi: info.swaraIndex === 0,
            isSamvadi: info.swaraIndex === 7,
            lyric: n.lyric || info.sargam,
            ornament: n.ornament || null,
            glideFromOffset: null,
            meendFromOffset: null,
            meendFromFreqHz: null,
            kanOffset: null,
            matra,
            isSam: matra === 1,
            isKhali: taalMeta.khaliBeats.includes(matra),
            lane: "vocal",
            hand: "right",
            clef: "treble",
            isChordNote: false
        };
    });

    const maxEndSec = vocalNotes.reduce((mx, n) => Math.max(mx, n.time + n.duration), 0);
    const expectedBars = Math.max(1, Math.ceil((maxEndSec - 0.02) / measureSec));
    const parsedKey = parseKeySignature(sourceSong.keySignature || "C");
    const inferredThaat = inferHindustaniThaat(Array.from(swaraSet), parsedKey?.mode || "major");
    const ragaSwaras = Array.from(swaraSet).sort((a, b) => a - b);
    const droneNote = getRagaDroneNote("pa");
    const tanpuraTuning = normalizeTanpuraTuningLabel(droneNote);

    return {
        id: sourceSong.id || "vocal_arranged_song",
        title: sourceSong.title || "Untitled Vocal Sargam",
        artist: sourceSong.artist || "Traditional",
        instrument: "vocal",
        originalInstrument: sourceSong.instrument || "piano",
        adaptedForVocal: true,
        tonicRelative: true,
        defaultSaMidi: 49,
        saMidi,
        tonicSaMidi: saMidi,
        saNoteName: midiToNoteName(saMidi),
        saFreqHz: round4(midiToFreq12Tet(saMidi)),
        voiceType,
        voiceProfile: voiceType,
        tuning,
        tuningSystem: tuning,
        intonation: tuning,
        raga: null,
        thaat: inferredThaat,
        jati: `${ragaSwaras.length}-Swara`,
        prahar: "Anytime (Sargam Arrangement)",
        vadi: "S",
        samvadi: "P",
        ragaSwaras,
        taal: taalMeta.taal,
        taalBeats: taalMeta.taalBeats,
        matras: taalMeta.matras,
        vibhags: [...taalMeta.vibhags],
        samBeat: taalMeta.samBeat,
        samMatra: taalMeta.samMatra,
        khaliBeats: [...taalMeta.khaliBeats],
        khaliMatra: taalMeta.khaliMatra,
        taaliBeats: [...taalMeta.taaliBeats],
        droneNote,
        tanpuraTuning,
        bpm,
        beatsPerMeasure,
        timeSignature,
        keySignature,
        backingStyle,
        chords: Array.from({ length: expectedBars }, () => keySignature),
        notes: vocalNotes,
        arrangerMeta: {
            sourceKeySignature: sourceSong.keySignature || "C",
            octaveShift,
            inferredThaat,
            noteCount: vocalNotes.length
        }
    };
}

export class VocalArranger {
    static arrangeSongForVocal(sourceSong, options = {}) {
        return arrangeSongForVocal(sourceSong, options);
    }

    static transposeVocalSong(vocalSong, options = {}) {
        return transposeVocalSong(vocalSong, options);
    }

    static resolveVocalSongForTonic(vocalSong, options = {}) {
        return resolveVocalSongForTonic(vocalSong, options);
    }

    static verifyVocalSong(vocalSong) {
        return verifyVocalSong(vocalSong);
    }

    static extractVocalMelody(notes) {
        return extractVocalMelody(notes);
    }

    static fitMelodyToVocalRange(notes, options = {}) {
        return fitMelodyToVocalRange(notes, options);
    }

    static inferHindustaniThaat(swaraIndices) {
        return inferHindustaniThaat(swaraIndices);
    }
}

export { resolveVocalSongForTonic };
