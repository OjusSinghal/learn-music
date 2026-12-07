/**
 * Headphone-Optimized Web Audio Accompaniment & Backing Band Engine
 * Synthesizes warm stereo harmonic pads, voice-led strings, acoustic/sub bass,
 * and subtle studio rhythmic grooves synchronized to song tempo, meter, key, and chords.
 *
 * Designed specifically for headphone piano play-along:
 * - Sits smoothly behind the acoustic/synthesized piano (warm low-pass contoured spectrum, wide stereo field)
 * - Plays independently of the Play-Along piano guide-note toggle (`referenceAudioEnabled`)
 * - Instant 30ms click-free release on pause, Wait-mode freeze, seek, restart, or song switch
 */

import { SampledBandEngine } from "./sampled_band_engine.js";
import { StemTrackPlayer } from "./stem_track_player.js";

const NOTE_TO_PC = {
    C: 0, "B#": 0,
    "C#": 1, Db: 1,
    D: 2,
    "D#": 3, Eb: 3,
    E: 4, Fb: 4,
    F: 5, "E#": 5,
    "F#": 6, Gb: 6,
    G: 7,
    "G#": 8, Ab: 8,
    A: 9,
    "A#": 10, Bb: 10,
    B: 11, Cb: 11
};

const PC_NAMES_SHARP = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const PC_NAMES_FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const FLAT_KEY_ROOTS = new Set([5, 10, 3, 8, 1, 6]); // F, Bb, Eb, Ab, Db, Gb

export const VALID_BACKING_STYLES = new Set([
    "warm_pad",
    "acoustic_pop",
    "classical_strings",
    "waltz_chamber",
    "jazz_brushes",
    "cinematic_pulse",
    // Hindustani Classical Vocal Tanpura + Tabla backing styles (canonical + aliases)
    "tanpura_free",
    "tanpura_alap",
    "tanpura_teentaal",
    "tanpura_keherwa",
    "tanpura_dadra",
    "tanpura_rupak",
    "tanpura_jhaptaal",
    "tanpura_jhaptal",
    "tanpura_ektaal"
]);

const HINDUSTANI_TAAL_THEKAS = {
    tanpura_free: { beats: 4, sam: 1, khali: [], bols: [] },
    tanpura_teentaal: {
        beats: 16,
        sam: 1,
        khali: [9],
        bols: [
            "Dha", "Dhin", "Dhin", "Dha",
            "Dha", "Dhin", "Dhin", "Dha",
            "Na",  "Tin",  "Tin",  "Ta",
            "Ta",  "Dhin", "Dhin", "Dha"
        ]
    },
    tanpura_keherwa: {
        beats: 8,
        sam: 1,
        khali: [5],
        bols: ["Dha", "Ge", "Na", "Ti", "Na", "Ka", "Dhin", "Na"]
    },
    tanpura_dadra: {
        beats: 6,
        sam: 1,
        khali: [4],
        bols: ["Dha", "Dhin", "Na", "Na", "Tin", "Na"]
    },
    tanpura_rupak: {
        beats: 7,
        sam: 1,
        khali: [1],
        bols: ["Tin", "Tin", "Na", "Dhin", "Na", "Dhin", "Na"]
    },
    tanpura_jhaptaal: {
        beats: 10,
        sam: 1,
        khali: [6],
        bols: ["Dhi", "Na", "Dhi", "Dhi", "Na", "Ti", "Na", "Dhi", "Dhi", "Na"]
    },
    tanpura_ektaal: {
        beats: 12,
        sam: 1,
        khali: [3, 7],
        bols: ["Dhin", "Dhin", "DhaGe", "TiRaKiTa", "Tu", "Na", "Kat", "Ta", "DhaGe", "TiRaKiTa", "Dhi", "Na"]
    }
};

function _normalizeHindustaniStyle(style) {
    if (style === "tanpura_alap") return "tanpura_free";
    if (style === "tanpura_jhaptal") return "tanpura_jhaptaal";
    return style;
}

/**
 * Parses a key signature string (e.g. "D", "Am", "Bb", "F#m", "Eb") into { rootPc, mode, preferFlats }.
 */
export function parseKeySignature(keySig = "C") {
    const raw = typeof keySig === "string" ? keySig.trim() : "C";
    const m = raw.match(/^([A-Ga-g])([#b♯♭]?)(m|min|minor)?$/);
    if (!m) {
        return { rootPc: 0, mode: "major", preferFlats: false, symbol: "C" };
    }
    const letter = m[1].toUpperCase();
    const acc = m[2] === "♯" ? "#" : (m[2] === "♭" ? "b" : m[2]);
    const noteName = `${letter}${acc}`;
    const rootPc = NOTE_TO_PC[noteName] !== undefined ? NOTE_TO_PC[noteName] : 0;
    const mode = m[3] ? "minor" : "major";
    const relativeMajorPc = mode === "minor" ? (rootPc + 3) % 12 : rootPc;
    const preferFlats = acc === "b" || FLAT_KEY_ROOTS.has(relativeMajorPc);
    return {
        rootPc,
        mode,
        preferFlats,
        symbol: `${noteName}${mode === "minor" ? "m" : ""}`
    };
}

/**
 * Parses any musical chord symbol (e.g. "C", "Am", "F#m", "Bb", "G7", "Cmaj7",
 * "Dm7", "Bdim", "Gsus4", "G/B", "D/F#", "Em/G", "Cadd9") into pitch-class & interval metadata.
 */
export function parseChordSymbol(symbol, fallbackRootPc = 0) {
    if (!symbol || typeof symbol !== "string" || !symbol.trim()) {
        return {
            symbol: PC_NAMES_SHARP[((fallbackRootPc % 12) + 12) % 12],
            rootPc: ((fallbackRootPc % 12) + 12) % 12,
            bassPc: ((fallbackRootPc % 12) + 12) % 12,
            fifthPc: (((fallbackRootPc % 12) + 12) % 12 + 7) % 12,
            intervals: [0, 4, 7],
            quality: "maj",
            isEmpty: true
        };
    }

    const cleaned = symbol.trim().replace(/♯/g, "#").replace(/♭/g, "b");
    const slashParts = cleaned.split("/");
    const mainPart = slashParts[0].trim();
    const bassPart = slashParts.length > 1 ? slashParts[1].trim() : null;

    const rootMatch = mainPart.match(/^([A-Ga-g])([#b]?)(.*)$/);
    if (!rootMatch) {
        const rpc = ((fallbackRootPc % 12) + 12) % 12;
        return {
            symbol: cleaned,
            rootPc: rpc,
            bassPc: rpc,
            fifthPc: (rpc + 7) % 12,
            intervals: [0, 4, 7],
            quality: "maj",
            isEmpty: false
        };
    }

    const rootName = `${rootMatch[1].toUpperCase()}${rootMatch[2] || ""}`;
    const rootPc = NOTE_TO_PC[rootName] !== undefined ? NOTE_TO_PC[rootName] : ((fallbackRootPc % 12) + 12) % 12;
    const qualRaw = (rootMatch[3] || "").trim();

    let intervals = [0, 4, 7];
    let quality = "maj";
    let fifthOffset = 7;

    if (/^(m7b5|min7b5|ø7?)$/i.test(qualRaw)) {
        intervals = [0, 3, 6, 10];
        quality = "m7b5";
        fifthOffset = 6;
    } else if (/^(dim7|o7|°7)$/i.test(qualRaw)) {
        intervals = [0, 3, 6, 9];
        quality = "dim7";
        fifthOffset = 6;
    } else if (/^(dim|o|°)$/i.test(qualRaw)) {
        intervals = [0, 3, 6];
        quality = "dim";
        fifthOffset = 6;
    } else if (/^(aug|\+)$/i.test(qualRaw)) {
        intervals = [0, 4, 8];
        quality = "aug";
        fifthOffset = 8;
    } else if (/^(maj9|M9|Δ9)$/.test(qualRaw) || /^maj9$/i.test(qualRaw)) {
        intervals = [0, 4, 7, 11, 14];
        quality = "maj9";
    } else if (/^(maj7|M7|Δ7?)$/.test(qualRaw) || /^maj7$/i.test(qualRaw)) {
        intervals = [0, 4, 7, 11];
        quality = "maj7";
    } else if (/^(m9|min9|-9)$/i.test(qualRaw) && !/^maj/i.test(qualRaw)) {
        intervals = [0, 3, 7, 10, 14];
        quality = "m9";
    } else if (/^(m7|min7|-7)$/i.test(qualRaw) && !/^maj/i.test(qualRaw)) {
        intervals = [0, 3, 7, 10];
        quality = "m7";
    } else if (/^(m6|min6)$/i.test(qualRaw) && !/^maj/i.test(qualRaw)) {
        intervals = [0, 3, 7, 9];
        quality = "m6";
    } else if (/^(madd9|minadd9)$/i.test(qualRaw)) {
        intervals = [0, 3, 7, 14];
        quality = "madd9";
    } else if ((/^(m|min|-)$/i.test(qualRaw) || (/^m/i.test(qualRaw) && !/^maj/i.test(qualRaw)))) {
        intervals = [0, 3, 7];
        quality = "min";
    } else if (/^7sus4$/i.test(qualRaw) || /^7sus$/i.test(qualRaw)) {
        intervals = [0, 5, 7, 10];
        quality = "7sus4";
    } else if (/^sus2$/i.test(qualRaw)) {
        intervals = [0, 2, 7];
        quality = "sus2";
    } else if (/^sus4?$/i.test(qualRaw)) {
        intervals = [0, 5, 7];
        quality = "sus4";
    } else if (/^9$/i.test(qualRaw)) {
        intervals = [0, 4, 7, 10, 14];
        quality = "9";
    } else if (/^add9$/i.test(qualRaw) || /^2$/i.test(qualRaw)) {
        intervals = [0, 4, 7, 14];
        quality = "add9";
    } else if (/^6$/i.test(qualRaw)) {
        intervals = [0, 4, 7, 9];
        quality = "6";
    } else if (/^5$/i.test(qualRaw)) {
        intervals = [0, 7];
        quality = "5";
    } else if (/^7/.test(qualRaw)) {
        intervals = [0, 4, 7, 10];
        quality = "7";
    }

    let bassPc = rootPc;
    if (bassPart) {
        const bassMatch = bassPart.match(/^([A-Ga-g])([#b]?)/);
        if (bassMatch) {
            const bName = `${bassMatch[1].toUpperCase()}${bassMatch[2] || ""}`;
            if (NOTE_TO_PC[bName] !== undefined) {
                bassPc = NOTE_TO_PC[bName];
            }
        }
    }

    return {
        symbol: cleaned,
        rootPc,
        bassPc,
        fifthPc: (rootPc + fifthOffset) % 12,
        intervals,
        quality,
        isEmpty: false
    };
}

/**
 * Splits a measure chord entry such as "G → C", "G -> D", or "Dm7 | G7" into timed sub-segments.
 */
function parseMeasureChordSegments(entry, fallbackRootPc = 0) {
    if (!entry || typeof entry !== "string" || !entry.trim()) {
        return null;
    }
    const parts = entry
        .split(/\s*(?:→|->|\||(?:\s+-\s+))\s*/)
        .map((s) => s.trim())
        .filter(Boolean);

    if (parts.length === 0) return null;
    const step = 1.0 / parts.length;
    return parts.map((sym, idx) => ({
        startFraction: idx * step,
        endFraction: (idx + 1) * step,
        chord: parseChordSymbol(sym, fallbackRootPc)
    }));
}

/**
 * Automatic Measure-by-Measure Harmonic Analyzer:
 * Infers musically accurate chord symbols from score notes & key signature whenever
 * a song or imported MIDI/MusicXML/QuickComposer piece lacks explicit chord symbols.
 */
export function inferChordsFromNotes(song) {
    if (!song || !Array.isArray(song.notes) || song.notes.length === 0) {
        const keyInfo = parseKeySignature(song && song.keySignature ? song.keySignature : "C");
        return [keyInfo.symbol];
    }

    const bpm = song.bpm || 100;
    const beatsPerMeasure = song.beatsPerMeasure || 4;
    const beatSec = 60.0 / bpm;
    const measureSec = beatsPerMeasure * beatSec;
    const keyInfo = parseKeySignature(song.keySignature || "C");
    const pcNames = keyInfo.preferFlats ? PC_NAMES_FLAT : PC_NAMES_SHARP;

    // Diatonic chord templates in the song's key receive a natural musical prior bonus
    const diatonicPriors = new Map();
    if (keyInfo.mode === "major") {
        const degs = [
            { off: 0, q: "maj", bonus: 1.35 },
            { off: 2, q: "min", bonus: 1.15 },
            { off: 4, q: "min", bonus: 1.10 },
            { off: 5, q: "maj", bonus: 1.28 },
            { off: 7, q: "maj", bonus: 1.32 },
            { off: 7, q: "7", bonus: 1.24 },
            { off: 9, q: "min", bonus: 1.22 },
            { off: 11, q: "dim", bonus: 0.95 }
        ];
        for (const d of degs) {
            diatonicPriors.set(`${(keyInfo.rootPc + d.off) % 12}:${d.q}`, d.bonus);
        }
    } else {
        const degs = [
            { off: 0, q: "min", bonus: 1.38 },
            { off: 2, q: "dim", bonus: 0.98 },
            { off: 3, q: "maj", bonus: 1.22 },
            { off: 5, q: "min", bonus: 1.24 },
            { off: 7, q: "maj", bonus: 1.30 }, // Harmonic minor V
            { off: 7, q: "7", bonus: 1.28 },   // Harmonic minor V7
            { off: 7, q: "min", bonus: 1.12 },
            { off: 8, q: "maj", bonus: 1.20 },
            { off: 10, q: "maj", bonus: 1.18 }
        ];
        for (const d of degs) {
            diatonicPriors.set(`${(keyInfo.rootPc + d.off) % 12}:${d.q}`, d.bonus);
        }
    }

    const templates = [
        { q: "maj", suffix: "", intervals: [0, 4, 7], weights: [1.30, 1.10, 0.95], complexityPenalty: 0.0 },
        { q: "min", suffix: "m", intervals: [0, 3, 7], weights: [1.30, 1.10, 0.95], complexityPenalty: 0.0 },
        { q: "7", suffix: "7", intervals: [0, 4, 7, 10], weights: [1.22, 1.05, 0.85, 0.95], complexityPenalty: 0.35 },
        { q: "m7", suffix: "m7", intervals: [0, 3, 7, 10], weights: [1.22, 1.05, 0.85, 0.92], complexityPenalty: 0.42 },
        { q: "maj7", suffix: "maj7", intervals: [0, 4, 7, 11], weights: [1.22, 1.05, 0.85, 0.90], complexityPenalty: 0.45 },
        { q: "dim", suffix: "dim", intervals: [0, 3, 6], weights: [1.15, 1.0, 1.0], complexityPenalty: 0.40 }
    ];

    let maxOnset = 0;
    for (let i = 0; i < song.notes.length; i++) {
        if (song.notes[i].time > maxOnset) maxOnset = song.notes[i].time;
    }
    const numMeasures = Math.max(1, Math.floor((maxOnset + 0.02) / measureSec) + 1);
    const inferred = [];
    let prevSymbol = keyInfo.symbol;

    for (let m = 0; m < numMeasures; m++) {
        const mStart = m * measureSec;
        const mEnd = (m + 1) * measureSec;
        const pcWeights = new Float64Array(12);
        let totalWeight = 0;
        let lowestBassPitch = Infinity;
        let lowestBassPc = null;

        for (let i = 0; i < song.notes.length; i++) {
            const n = song.notes[i];
            const nStart = n.time;
            const nEnd = n.time + (n.duration || 0.35);
            const overlapStart = Math.max(mStart, nStart);
            const overlapEnd = Math.min(mEnd, nEnd);
            const overlap = overlapEnd - overlapStart;
            if (overlap <= 0.005) continue;

            const pc = ((n.pitch % 12) + 12) % 12;
            const isDownbeat = Math.abs(nStart - mStart) <= 0.075;
            const isMidStrong = Math.abs(nStart - (mStart + measureSec * 0.5)) <= 0.075;
            const isBass = n.hand === "left" || n.clef === "bass" || n.pitch < 58;

            let w = Math.max(0.12, overlap);
            if (isDownbeat) w *= 1.65;
            else if (isMidStrong) w *= 1.25;
            if (isBass) w *= 1.55;

            pcWeights[pc] += w;
            totalWeight += w;

            if (isBass && (isDownbeat || n.pitch < lowestBassPitch - 3) && n.pitch < lowestBassPitch) {
                lowestBassPitch = n.pitch;
                lowestBassPc = pc;
            }
        }

        if (totalWeight <= 1e-6) {
            inferred.push(prevSymbol);
            continue;
        }

        let bestScore = -Infinity;
        let bestRoot = keyInfo.rootPc;
        let bestTemplate = templates[keyInfo.mode === "minor" ? 1 : 0];

        for (let root = 0; root < 12; root++) {
            for (let tIdx = 0; tIdx < templates.length; tIdx++) {
                const tpl = templates[tIdx];
                let chordToneSum = 0;
                const chordSet = new Set();
                let presentTones = 0;

                for (let k = 0; k < tpl.intervals.length; k++) {
                    const cpc = (root + tpl.intervals[k]) % 12;
                    chordSet.add(cpc);
                    if (pcWeights[cpc] > 0.02 * totalWeight) {
                        presentTones++;
                    }
                    chordToneSum += pcWeights[cpc] * tpl.weights[k];
                }

                let nonChordPenalty = 0;
                for (let pc = 0; pc < 12; pc++) {
                    if (!chordSet.has(pc) && pcWeights[pc] > 0) {
                        nonChordPenalty += pcWeights[pc] * 0.55;
                    }
                }

                // Require at least 3 distinct chord tones before choosing 4-note 7th chords
                if (tpl.intervals.length >= 4 && presentTones < 3) {
                    nonChordPenalty += totalWeight * 0.65;
                }

                const prior = diatonicPriors.get(`${root}:${tpl.q}`) || 0.86;
                let score = (chordToneSum - nonChordPenalty - tpl.complexityPenalty * 0.25 * totalWeight) * prior;

                if (lowestBassPc !== null) {
                    if (lowestBassPc === root) {
                        score += totalWeight * 0.28;
                    } else if (chordSet.has(lowestBassPc)) {
                        score += totalWeight * 0.10;
                    }
                }

                // Tonic resolution preference on final measure
                if (m === numMeasures - 1 && root === keyInfo.rootPc && tpl.q === (keyInfo.mode === "minor" ? "min" : "maj")) {
                    score += totalWeight * 0.20;
                }

                if (score > bestScore) {
                    bestScore = score;
                    bestRoot = root;
                    bestTemplate = tpl;
                }
            }
        }

        let symbol = `${pcNames[bestRoot]}${bestTemplate.suffix}`;
        if (
            lowestBassPc !== null &&
            lowestBassPc !== bestRoot &&
            bestTemplate.intervals.some((iv) => (bestRoot + iv) % 12 === lowestBassPc) &&
            pcWeights[lowestBassPc] >= 0.28 * totalWeight
        ) {
            symbol = `${symbol}/${pcNames[lowestBassPc]}`;
        }

        inferred.push(symbol);
        prevSymbol = symbol;
    }

    return inferred;
}

export class BackingTrackEngine {
    constructor(synthOrCtx = null, options = {}) {
        this.synth = null;
        this.ctx = null;

        if (synthOrCtx && typeof synthOrCtx.createOscillator === "function") {
            this.ctx = synthOrCtx;
        } else if (synthOrCtx && typeof synthOrCtx === "object") {
            this.synth = synthOrCtx;
            if (synthOrCtx.ctx && typeof synthOrCtx.ctx.createOscillator === "function") {
                this.ctx = synthOrCtx.ctx;
            }
        }

        this.enabled = options.enabled !== undefined ? Boolean(options.enabled) : true;
        this.volume = typeof options.volume === "number"
            ? Math.max(0, Math.min(1, options.volume))
            : 0.65;

        this.masterGain = null;
        this.warmthFilter = null;
        this._noiseBuffer = null;

        // Prepared song state
        this.song = null;
        this.style = "warm_pad";
        this.bpm = 100;
        this.beatsPerMeasure = 4;
        this.timeSignature = [4, 4];
        this.keyInfo = parseKeySignature("C");
        this.measureScoreSec = 2.4;
        this.subCount = 8;
        this.subScoreSec = 0.3;
        this.isCompoundEighth = false;
        this.measureSegments = []; // Array per measure of [{ startFraction, endFraction, chord, isWhisper }]
        this.openingChord = parseChordSymbol("C");
        this.inferredChordsUsed = false;
        this.songEndScoreTime = 0;

        // Active playback & voice-leading state
        this._activeNodes = new Set();
        this._tanpuraNodes = new Set();
        this._rhythmNodes = new Set();
        this._scheduledSubs = new Set();
        this._activePadKey = null;
        this._lastVoicedMidis = null;
        this._lastTickTime = null;
        this._currentChordSymbol = "C";

        // Hindustani Classical Vocal Tanpura & Tabla accompaniment state
        this.vocalLayers = { tanpura: true, tabla: true };
        this.tonicSaMidi = 49; // Male Kali 1 C#3 default
        this.tonicSaHz = this._midiToFreq(49);
        this.vocalTuningSystem = "just";
        this.tanpuraTuning = "Pa"; // "Pa" | "Ma" | "Ni"
        this._lastTanpuraAudioTime = -1e9;
        this._tanpuraStringStep = 0;

        // Real-song Plan D Hybrid backing engines (unused when song.backingConfig is absent or Vocal mode)
        this._backingConfig = null;
        this._wasRealSongWaiting = false;
        this._speakerSafeActive = false;
        this._vocalUserEnabled = true;
        this.onRealSongStateChange = typeof options.onRealSongStateChange === "function"
            ? options.onRealSongStateChange
            : null;
        this.sampledBand = new SampledBandEngine({
            onStateChange: () => this._notifyRealSongStateChange()
        });
        this.stemPlayer = new StemTrackPlayer({
            onStateChange: () => this._notifyRealSongStateChange()
        });

        // Observable telemetry for diagnostics & automated tests
        this.stats = {
            padTriggers: 0,
            bassTriggers: 0,
            rhythmTriggers: 0,
            arpTriggers: 0,
            tanpuraTriggers: 0,
            tablaTriggers: 0,
            totalScheduledNodes: 0,
            stopAllCalls: 0
        };

        if (this.ctx) {
            this._setupOutputBus();
        }
    }

    static isVocalStyle(style) {
        return typeof style === "string" && style.startsWith("tanpura_");
    }

    isVocalStyle(style = this.style) {
        return BackingTrackEngine.isVocalStyle(style);
    }

    setVocalLayers({ tanpura, tabla } = {}) {
        if (tanpura !== undefined) {
            this.vocalLayers.tanpura = Boolean(tanpura);
            if (!this.vocalLayers.tanpura) {
                this._stopTanpuraOnly();
            }
        }
        if (tabla !== undefined) {
            this.vocalLayers.tabla = Boolean(tabla);
            if (!this.vocalLayers.tabla) {
                this.stopRhythm();
            }
        }
        return { ...this.vocalLayers };
    }

    setTonicSa(saMidi, tuningSystem = null) {
        if (typeof saMidi === "number" && Number.isFinite(saMidi)) {
            this.tonicSaMidi = Math.max(36, Math.min(72, Math.round(saMidi)));
            this.tonicSaHz = this._midiToFreq(this.tonicSaMidi);
            if (this._tanpuraNodes.size > 0) {
                this._stopTanpuraOnly();
            }
        }
        if (tuningSystem === "just" || tuningSystem === "12tet" || tuningSystem === "equal") {
            this.vocalTuningSystem = tuningSystem === "just" ? "just" : "12tet";
        }
        return { tonicSaMidi: this.tonicSaMidi, tonicSaHz: this.tonicSaHz, tuningSystem: this.vocalTuningSystem };
    }

    setTanpuraTuning(mode = "Pa") {
        const s = String(mode || "Pa").toLowerCase().trim();
        this.tanpuraTuning = s === "ma" ? "Ma" : (s === "ni" ? "Ni" : "Pa");
        if (this._tanpuraNodes.size > 0) {
            this._stopTanpuraOnly();
        }
        return this.tanpuraTuning;
    }

    setVocalTonic(saMidi, tuningSystem = null, droneNote = null) {
        this.setTonicSa(saMidi, tuningSystem);
        if (droneNote) {
            this.setTanpuraTuning(droneNote);
        }
        return {
            tonicSaMidi: this.tonicSaMidi,
            tonicSaHz: this.tonicSaHz,
            tuningSystem: this.vocalTuningSystem,
            tanpuraTuning: this.tanpuraTuning
        };
    }

    static parseChordSymbol(symbol, fallbackRootPc = 0) {
        return parseChordSymbol(symbol, fallbackRootPc);
    }

    static inferChordsFromNotes(song) {
        return inferChordsFromNotes(song);
    }

    parseChordSymbol(symbol, fallbackRootPc = 0) {
        return parseChordSymbol(symbol, fallbackRootPc);
    }

    inferChordsFromNotes(song) {
        return inferChordsFromNotes(song);
    }

    /**
     * Chooses the best headphone backing style for a song when `song.backingStyle` is omitted.
     */
    static resolveBackingStyle(song) {
        if (!song) return "warm_pad";
        if (song.backingStyle && VALID_BACKING_STYLES.has(song.backingStyle)) {
            return _normalizeHindustaniStyle(song.backingStyle);
        }

        if (song.instrument === "vocal") {
            const taal = String(song.taal || "").toLowerCase();
            if (taal.includes("teen")) return "tanpura_teentaal";
            if (taal.includes("keherwa") || taal.includes("kaharwa")) return "tanpura_keherwa";
            if (taal.includes("dadra")) return "tanpura_dadra";
            if (taal.includes("rupak")) return "tanpura_rupak";
            if (taal.includes("jhap")) return "tanpura_jhaptaal";
            if (taal.includes("ek")) return "tanpura_ektaal";
            return "tanpura_free";
        }

        const id = String(song.id || "").toLowerCase();
        const title = String(song.title || "").toLowerCase();
        const artist = String(song.artist || "").toLowerCase();
        const ts = Array.isArray(song.timeSignature) ? song.timeSignature : [song.beatsPerMeasure || 4, 4];
        const bpm = song.bpm || 100;

        if (id.includes("wise_men") || (ts[0] === 6 && ts[1] === 8)) {
            return "acoustic_pop";
        }
        if (id.includes("fur_elise") || title.includes("minuet") || (ts[0] === 3 && ts[1] === 8)) {
            return "waltz_chamber";
        }
        if (ts[0] === 3 && ts[1] === 4) {
            if (title.includes("amazing grace") || title.includes("hymn")) {
                return "warm_pad";
            }
            return "waltz_chamber";
        }
        if (
            id.includes("canon") ||
            id.includes("ode_to_joy") ||
            artist.includes("beethoven") ||
            artist.includes("bach") ||
            artist.includes("mozart") ||
            artist.includes("pachelbel") ||
            artist.includes("chopin")
        ) {
            return "classical_strings";
        }
        if (title.includes("jazz") || title.includes("blues") || title.includes("swing")) {
            return "jazz_brushes";
        }
        if (title.includes("cinematic") || title.includes("epic")) {
            return "cinematic_pulse";
        }
        if (bpm < 74 && !id.includes("groove")) {
            return "warm_pad";
        }
        return "acoustic_pop";
    }

    attachContext(ctx) {
        if (!ctx || typeof ctx.createOscillator !== "function") return;
        if (this.ctx === ctx && this.masterGain) return;
        this.ctx = ctx;
        this._noiseBuffer = null;
        this._setupOutputBus();
    }

    _ensureContext() {
        if (this.ctx && typeof this.ctx.createOscillator === "function") {
            if (!this.masterGain) this._setupOutputBus();
            return this.ctx;
        }
        if (this.synth) {
            if (!this.synth.ctx && typeof this.synth.init === "function") {
                this.synth.init();
            }
            if (this.synth.ctx && typeof this.synth.ctx.createOscillator === "function") {
                this.attachContext(this.synth.ctx);
                return this.ctx;
            }
        }
        const g = typeof window !== "undefined" ? window : globalThis;
        const AudioCtx = g.AudioContext || g.webkitAudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
        if (AudioCtx) {
            this.attachContext(new AudioCtx());
            return this.ctx;
        }
        return null;
    }

    _setupOutputBus() {
        if (!this.ctx) return;
        const now = this.ctx.currentTime || 0;
        this.masterGain = this.ctx.createGain();
        this._setParam(this.masterGain.gain, this.enabled ? this.volume : 0, now);

        if (typeof this.ctx.createBiquadFilter === "function") {
            this.warmthFilter = this.ctx.createBiquadFilter();
            this.warmthFilter.type = "lowpass";
            this._setParam(this.warmthFilter.frequency, 2800, now);
            this._setParam(this.warmthFilter.Q, 0.65, now);
            this.warmthFilter.connect(this.masterGain);
        } else {
            this.warmthFilter = null;
        }

        if (this.ctx.destination) {
            this.masterGain.connect(this.ctx.destination);
        }

        // Route real-song SF3 band & audio stems directly to full-bandwidth masterGain
        // (bypassing the 2800Hz procedural oscillator warmthFilter while honoring enabled & volume!)
        if (this.sampledBand) {
            this.sampledBand.attachContext(this.ctx, this.masterGain);
        }
        if (this.stemPlayer) {
            this.stemPlayer.attachContext(this.ctx, this.masterGain);
        }
    }

    _getBusDestination() {
        return this.warmthFilter || this.masterGain;
    }

    _midiToFreq(midi) {
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    _setParam(param, val, t) {
        if (!param) return;
        if (typeof param.setValueAtTime === "function") {
            param.setValueAtTime(val, t);
        } else {
            param.value = val;
        }
    }

    _linRamp(param, val, t) {
        if (!param) return;
        if (typeof param.linearRampToValueAtTime === "function") {
            param.linearRampToValueAtTime(val, t);
        } else {
            this._setParam(param, val, t);
        }
    }

    _expRamp(param, val, t) {
        if (!param) return;
        const safeVal = Math.max(0.0001, val);
        if (typeof param.exponentialRampToValueAtTime === "function") {
            param.exponentialRampToValueAtTime(safeVal, t);
        } else {
            this._linRamp(param, safeVal, t);
        }
    }

    _cancelParam(param, t) {
        if (param && typeof param.cancelScheduledValues === "function") {
            try {
                param.cancelScheduledValues(t);
            } catch (_) {}
        }
    }

    _connectWithPan(node, dest, pan = 0) {
        if (!this.ctx || !dest) return;
        if (Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === "function") {
            try {
                const panner = this.ctx.createStereoPanner();
                this._setParam(panner.pan, Math.max(-1, Math.min(1, pan)), this.ctx.currentTime || 0);
                node.connect(panner);
                panner.connect(dest);
                return;
            } catch (_) {}
        }
        node.connect(dest);
    }

    setEnabled(enabled) {
        this.enabled = Boolean(enabled);
        if (!this.enabled) {
            this.stopAll();
        }
        if (this.masterGain && this.ctx) {
            const now = this.ctx.currentTime || 0;
            this._cancelParam(this.masterGain.gain, now);
            this._setParam(this.masterGain.gain, this.enabled ? this.volume : 0, now);
        }
        return this.enabled;
    }

    setVolume(vol) {
        this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.65));
        if (this.masterGain && this.ctx && this.enabled) {
            const now = this.ctx.currentTime || 0;
            this._cancelParam(this.masterGain.gain, now);
            this._setParam(this.masterGain.gain, this.volume, now);
        }
        return this.volume;
    }

    hasRealSongBacking() {
        return Boolean(
            this._backingConfig &&
            this.song &&
            this.song.instrument !== "vocal" &&
            !this.isVocalStyle(this.style)
        );
    }

    isStemActivelyPlaying() {
        return Boolean(
            this.hasRealSongBacking() &&
            this.stemPlayer &&
            typeof this.stemPlayer.isActivelyPlaying === "function" &&
            this.stemPlayer.isActivelyPlaying()
        );
    }

    isReadyToPlay(tempoMultiplier = 1.0) {
        if (!this.enabled || !this.hasRealSongBacking()) return true;
        const stemReady = !this.stemPlayer ||
            typeof this.stemPlayer.isReadyToPlay !== "function" ||
            this.stemPlayer.isReadyToPlay(tempoMultiplier);
        const mode = this._backingConfig ? (this._backingConfig.mode || "sf3_plus_vocal") : "procedural";
        const bandReady = mode !== "sf3_plus_vocal" ||
            !this.sampledBand ||
            typeof this.sampledBand.isReadyToPlay !== "function" ||
            this.sampledBand.isReadyToPlay();
        return Boolean(stemReady && bandReady);
    }

    /**
     * Resolves once active real-song `.m4a` stems, `SignalsmithStretch` worklet (when `tempoMultiplier !== 1.0`),
     * and `SampledBandEngine` SF3 are loaded/warmed OR cleanly timed out. Never rejects.
     */
    async ensureReady(timeoutMs = 5000, options = {}) {
        const budgetMs = Number.isFinite(Number(timeoutMs)) ? Math.max(100, Number(timeoutMs)) : 5000;
        const ctx = this._ensureContext();
        if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
            const hasTimer = typeof setTimeout === "function" && typeof clearTimeout === "function";
            try {
                if (hasTimer) {
                    await new Promise((resolve) => {
                        let done = false;
                        const t = setTimeout(() => { if (!done) { done = true; resolve(); } }, Math.min(1500, budgetMs));
                        Promise.resolve(ctx.resume()).then(
                            () => { if (!done) { done = true; clearTimeout(t); resolve(); } },
                            () => { if (!done) { done = true; clearTimeout(t); resolve(); } }
                        );
                    });
                } else {
                    await ctx.resume();
                }
            } catch (_) {}
        }

        if (!this.enabled || !this.hasRealSongBacking()) {
            return { ready: true, timedOut: false, stemsReady: true, sf3Ready: true, stretchReady: true };
        }

        if (this.ctx && this.masterGain) {
            if (this.sampledBand) this.sampledBand.attachContext(this.ctx, this.masterGain);
            if (this.stemPlayer) this.stemPlayer.attachContext(this.ctx, this.masterGain);
        }

        const mode = this._backingConfig ? (this._backingConfig.mode || "sf3_plus_vocal") : "procedural";
        const stemPromise = (this.stemPlayer && typeof this.stemPlayer.ensureReady === "function")
            ? this.stemPlayer.ensureReady(budgetMs, options)
            : Promise.resolve({ ready: true, timedOut: false, stretchReady: true });
        const bandPromise = (mode === "sf3_plus_vocal" && this.sampledBand && typeof this.sampledBand.ensureReady === "function")
            ? this.sampledBand.ensureReady(budgetMs)
            : Promise.resolve({ ready: true, sf3Ready: Boolean(this.sampledBand && this.sampledBand.sf3Ready), timedOut: false });

        const [stemRes, bandRes] = await Promise.all([stemPromise, bandPromise]);
        return {
            ready: Boolean(stemRes.ready && bandRes.ready),
            timedOut: Boolean(stemRes.timedOut || bandRes.timedOut),
            stemsReady: Boolean(stemRes.ready),
            sf3Ready: Boolean(bandRes.sf3Ready),
            stretchReady: Boolean(stemRes.stretchReady)
        };
    }

    getAudioSongTimeSec() {
        if (!this.isStemActivelyPlaying()) return null;
        return this.stemPlayer.getAudioSongTimeSec();
    }

    setVocalDuck(mutedOrFactor) {
        if (!this.stemPlayer) return 0;
        return this.stemPlayer.setVocalDuck(mutedOrFactor);
    }

    setVocalEnabled(enabled) {
        this._vocalUserEnabled = Boolean(enabled);
        if (this.stemPlayer) {
            this.stemPlayer.setVocalEnabled(this._vocalUserEnabled);
        }
        this._notifyRealSongStateChange();
        return this._vocalUserEnabled;
    }

    setSpeakerSafeActive(active) {
        const next = Boolean(active);
        this._speakerSafeActive = next;
        if (this.stemPlayer) {
            this.stemPlayer.setSpeakerSafeDuck(next);
            this.stemPlayer.setBandDuck(next ? 0.55 : 1.0);
        }
        if (this.sampledBand) {
            this.sampledBand.setBandDuck(next ? 0.55 : 1.0);
        }
        this._notifyRealSongStateChange();
        return this._speakerSafeActive;
    }

    clearRealSongBuffers() {
        this._backingConfig = null;
        this._wasRealSongWaiting = false;
        if (this.stemPlayer) {
            this.stemPlayer.clearBuffers();
        }
        if (this.sampledBand) {
            this.sampledBand.clear();
        }
        this._notifyRealSongStateChange();
    }

    onSeek(scoreTime) {
        this.stopAll();
        this._scheduledSubs.clear();
        this._lastTickTime = null;
        if (this.sampledBand && typeof this.sampledBand.onSeek === "function") {
            this.sampledBand.onSeek(scoreTime);
        }
    }

    getRealSongState() {
        const bandState = this.sampledBand ? this.sampledBand.getState() : null;
        const stemState = this.stemPlayer ? this.stemPlayer.getState() : null;
        const mode = this.hasRealSongBacking()
            ? (this._backingConfig.mode || "sf3_plus_vocal")
            : (this.isVocalStyle(this.style) ? "vocal" : "procedural");
        return {
            hasRealSongBacking: this.hasRealSongBacking(),
            mode,
            excludeInstrument: this._backingConfig ? (this._backingConfig.excludeInstrument || null) : null,
            sf3Ready: bandState ? bandState.sf3Ready : false,
            sf3Loading: bandState ? bandState.sf3Loading : false,
            usingFallbackSynth: bandState ? bandState.usingFallbackSynth : false,
            hasVocalStem: stemState ? stemState.hasVocalStem : false,
            hasBandStem: stemState ? stemState.hasBandStem : false,
            stemsStatus: stemState ? stemState.status : "idle",
            vocalReady: stemState ? stemState.vocalReady : false,
            bandReady: stemState ? stemState.bandReady : false,
            vocalUserEnabled: this._vocalUserEnabled,
            vocalWaitDuck: stemState ? stemState.vocalWaitDuck : false,
            vocalSpeakerSafeDuck: stemState ? stemState.vocalSpeakerSafeDuck : false,
            vocalEffectiveGain: stemState ? stemState.vocalEffectiveGain : 0,
            speakerSafeActive: this._speakerSafeActive,
            usingStretchPath: stemState ? stemState.usingStretchPath : false,
            stemActivelyPlaying: this.isStemActivelyPlaying(),
            isReady: this.isReadyToPlay(1.0)
        };
    }

    _notifyRealSongStateChange() {
        if (typeof this.onRealSongStateChange === "function") {
            try {
                this.onRealSongStateChange(this.getRealSongState());
            } catch (_) {}
        }
    }

    getActiveVoiceCount() {
        this._pruneFinishedNodes();
        const realVoices = (this.sampledBand ? this.sampledBand.getActiveVoiceCount() : 0)
            + (this.stemPlayer ? this.stemPlayer.getActiveVoiceCount() : 0);
        return this._activeNodes.size + realVoices;
    }

    getState() {
        return {
            enabled: this.enabled,
            volume: this.volume,
            style: this.style,
            currentChord: this._currentChordSymbol,
            inferredChords: this.inferredChordsUsed,
            activeVoices: this.getActiveVoiceCount(),
            vocalLayers: { ...this.vocalLayers },
            tonicSaMidi: this.tonicSaMidi,
            tanpuraTuning: this.tanpuraTuning,
            hasRealSongBacking: this.hasRealSongBacking(),
            realSong: this.hasRealSongBacking() ? this.getRealSongState() : null
        };
    }

    /**
     * Prepares harmonic timeline, time-signature subdivisions, and backing style for `song`.
     */
    prepareSong(song) {
        this.stopAll();
        this._scheduledSubs.clear();
        this._lastVoicedMidis = null;
        this._lastTickTime = null;

        if (!song) {
            this.song = null;
            this.clearRealSongBuffers();
            return;
        }

        this.song = song;
        this.bpm = song.bpm || 100;
        this.beatsPerMeasure = song.beatsPerMeasure || 4;
        this.timeSignature = Array.isArray(song.timeSignature) && song.timeSignature.length === 2
            ? [song.timeSignature[0], song.timeSignature[1]]
            : [this.beatsPerMeasure, 4];
        this.keyInfo = parseKeySignature(song.keySignature || "C");
        this.style = BackingTrackEngine.resolveBackingStyle(song);

        if (song.instrument === "vocal" || this.isVocalStyle(this.style)) {
            const sa = song.saMidi ?? song.defaultSaMidi;
            if (typeof sa === "number" && Number.isFinite(sa)) {
                this.tonicSaMidi = Math.max(36, Math.min(72, Math.round(sa)));
                this.tonicSaHz = this._midiToFreq(this.tonicSaMidi);
            }
            const tun = song.tuning || song.intonation || song.tuningSystem;
            if (tun === "just" || tun === "12tet" || tun === "equal") {
                this.vocalTuningSystem = tun === "just" ? "just" : "12tet";
            }
            const drone = song.tanpuraTuning || song.droneNote;
            if (drone) {
                const ds = String(drone).toLowerCase().trim();
                this.tanpuraTuning = ds === "ma" ? "Ma" : (ds === "ni" ? "Ni" : "Pa");
            }
        }

        const beatSec = 60.0 / this.bpm;
        this.measureScoreSec = this.beatsPerMeasure * beatSec;

        const [tsNum, tsDen] = this.timeSignature;
        this.isCompoundEighth = (
            tsDen === 8 &&
            tsNum >= 6 &&
            tsNum % 3 === 0 &&
            this.beatsPerMeasure === tsNum / 3
        );

        if (this.isCompoundEighth) {
            this.subCount = tsNum; // e.g. 6 eighth subdivisions per bar in 6/8
        } else if (tsDen === 8 && tsNum === this.beatsPerMeasure) {
            this.subCount = tsNum; // e.g. 3 eighth beats per bar in 3/8
        } else {
            this.subCount = Math.max(2, this.beatsPerMeasure * 2); // eighth-note grid in 2/4, 3/4, 4/4
        }
        this.subScoreSec = this.measureScoreSec / this.subCount;

        const notes = Array.isArray(song.notes) ? song.notes : [];
        let maxNoteEnd = this.measureScoreSec;
        let maxOnset = 0;
        for (let i = 0; i < notes.length; i++) {
            const end = notes[i].time + (notes[i].duration || 0.4);
            if (end > maxNoteEnd) maxNoteEnd = end;
            if (notes[i].time > maxOnset) maxOnset = notes[i].time;
        }
        this.songEndScoreTime = maxNoteEnd + 0.35;

        const numMeasures = Math.max(
            1,
            Math.floor((maxOnset + 0.02) / this.measureScoreSec) + 1,
            Array.isArray(song.chords) ? song.chords.length : 0
        );

        const inferred = inferChordsFromNotes(song);
        const hasExplicitChords = Array.isArray(song.chords) && song.chords.some((c) => typeof c === "string" && c.trim().length > 0);
        this.inferredChordsUsed = !hasExplicitChords;

        // Determine first non-empty chord for count-in & pickup preparation
        let firstExplicit = null;
        if (hasExplicitChords) {
            firstExplicit = song.chords.find((c) => typeof c === "string" && c.trim().length > 0) || null;
        }
        const defaultTonicSymbol = this.keyInfo.symbol;
        const firstSymbol = firstExplicit || inferred[0] || defaultTonicSymbol;
        this.openingChord = parseChordSymbol(firstSymbol, this.keyInfo.rootPc);
        this._currentChordSymbol = this.openingChord.symbol;

        this.measureSegments = [];
        for (let m = 0; m < numMeasures; m++) {
            const rawExplicit = hasExplicitChords && m < song.chords.length ? song.chords[m] : null;
            const parsedSegs = parseMeasureChordSegments(rawExplicit, this.keyInfo.rootPc);
            if (parsedSegs && parsedSegs.length > 0) {
                this.measureSegments.push(
                    parsedSegs.map((seg) => ({ ...seg, isWhisper: false }))
                );
            } else {
                // Empty "" measure (pickup or solo cadenza) or inferred measure
                const fallbackSym = inferred[m] || (m === 0 ? firstSymbol : defaultTonicSymbol);
                const parsedFallback = parseChordSymbol(fallbackSym, this.keyInfo.rootPc);
                this.measureSegments.push([
                    {
                        startFraction: 0,
                        endFraction: 1.0,
                        chord: parsedFallback,
                        isWhisper: hasExplicitChords // subtle dynamics on intentional "" pickup/solo bars
                    }
                ]);
            }
        }

        // Delegate real-song hybrid backingConfig (Piano/Ukulele/Guitar only; Vocal stays 100% isolated!)
        const isVocalSong = this.song.instrument === "vocal" || this.isVocalStyle(this.style);
        if (!isVocalSong && this.song.backingConfig && typeof this.song.backingConfig === "object") {
            this._backingConfig = this.song.backingConfig;
            this._wasRealSongWaiting = false;
            if (Array.isArray(this._backingConfig.bandEvents)) {
                for (let i = 0; i < this._backingConfig.bandEvents.length; i++) {
                    const ev = this._backingConfig.bandEvents[i];
                    if (ev && Number.isFinite(ev.time)) {
                        const evEnd = ev.time + (Number.isFinite(ev.duration) ? ev.duration : 0.4) + 0.35;
                        if (evEnd > this.songEndScoreTime) this.songEndScoreTime = evEnd;
                    }
                }
            }
            if (this.sampledBand) {
                if (this.ctx && this.masterGain) {
                    this.sampledBand.attachContext(this.ctx, this.masterGain);
                }
                this.sampledBand.prepareSong(this.song, this._backingConfig);
                this.sampledBand.setBandDuck(this._speakerSafeActive ? 0.55 : 1.0);
            }
            if (this.stemPlayer) {
                if (this.ctx && this.masterGain) {
                    this.stemPlayer.attachContext(this.ctx, this.masterGain);
                }
                this.stemPlayer.setVocalEnabled(this._vocalUserEnabled);
                this.stemPlayer.setSpeakerSafeDuck(this._speakerSafeActive);
                this.stemPlayer.setBandDuck(this._speakerSafeActive ? 0.55 : 1.0);
                this.stemPlayer.loadSong(this._backingConfig);
            }
            this._notifyRealSongStateChange();
        } else {
            this.clearRealSongBuffers();
        }
    }

    _releaseNodeRecord(record, now) {
        if (record.gain && record.gain.gain) {
            try {
                const curVal = typeof record.gain.gain.value === "number"
                    ? Math.max(0.0001, record.gain.gain.value)
                    : 0.05;
                this._cancelParam(record.gain.gain, now);
                this._setParam(record.gain.gain, curVal, now);
                this._expRamp(record.gain.gain, 0.0001, now + 0.03);
            } catch (_) {}
        }
        if (Array.isArray(record.sources)) {
            for (let i = 0; i < record.sources.length; i++) {
                try {
                    record.sources[i].stop(now + 0.035);
                } catch (_) {}
            }
        }
    }

    _stopTanpuraOnly() {
        this._lastTanpuraAudioTime = -1e9;
        if (this._tanpuraNodes.size === 0) return;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        for (const record of this._tanpuraNodes) {
            this._releaseNodeRecord(record, now);
            this._activeNodes.delete(record);
        }
        this._tanpuraNodes.clear();
    }

    /**
     * Releases ONLY active Tabla/percussion rhythm voices in 30 ms (preserving Tanpura drone in Vocal Wait mode).
     */
    stopRhythm() {
        if (this._rhythmNodes.size === 0) return;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        for (const record of this._rhythmNodes) {
            this._releaseNodeRecord(record, now);
            this._activeNodes.delete(record);
        }
        this._rhythmNodes.clear();
    }

    /**
     * Instant 30ms click-free release of all active oscillators, noise sources, and envelopes.
     * Guarantees zero hanging voices on pause, Wait-mode freeze, seek, restart, or song switch.
     */
    stopAll() {
        this._activePadKey = null;
        this._lastTanpuraAudioTime = -1e9;
        this._wasRealSongWaiting = false;

        const hadRealVoices = (this.sampledBand ? this.sampledBand.getActiveVoiceCount() : 0) > 0
            || (this.stemPlayer ? this.stemPlayer.getActiveVoiceCount() : 0) > 0;
        if (this.sampledBand) {
            this.sampledBand.stopAll();
        }
        if (this.stemPlayer) {
            this.stemPlayer.stopAll();
        }

        if (this._activeNodes.size === 0) {
            this._tanpuraNodes.clear();
            this._rhythmNodes.clear();
            if (hadRealVoices) {
                this.stats.stopAllCalls++;
            }
            return;
        }

        this.stats.stopAllCalls++;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;

        for (const record of this._activeNodes) {
            this._releaseNodeRecord(record, now);
        }
        this._activeNodes.clear();
        this._tanpuraNodes.clear();
        this._rhythmNodes.clear();
    }

    _registerActiveRecord(gainNode, sources, endTime, layer = null) {
        const record = { gain: gainNode, sources, endTime, layer };
        this._activeNodes.add(record);
        if (layer === "tanpura") this._tanpuraNodes.add(record);
        else if (layer === "rhythm") this._rhythmNodes.add(record);
        this.stats.totalScheduledNodes += sources.length;
        return record;
    }

    _pruneFinishedNodes() {
        if (!this.ctx || this._activeNodes.size === 0) return;
        const now = this.ctx.currentTime || 0;
        for (const record of this._activeNodes) {
            if (now >= record.endTime + 0.05) {
                this._activeNodes.delete(record);
                this._tanpuraNodes.delete(record);
                this._rhythmNodes.delete(record);
            }
        }
    }

    /**
     * Smoothly voice-leads chord tones into warm mid-register (`MIDI 55..69`, G3..A4)
     * minimizing pitch jumps between consecutive measures.
     */
    _voiceChordMidis(chord) {
        const targetCenter = 61; // C#4 — warm keyboard center below treble melody brilliance
        const rawMidis = chord.intervals.slice(0, 4).map((iv) => {
            const pc = (chord.rootPc + iv) % 12;
            let midi = 60 + pc;
            while (midi - targetCenter > 6) midi -= 12;
            while (targetCenter - midi > 6) midi += 12;
            return midi;
        });
        rawMidis.sort((a, b) => a - b);

        // Spread overly tight low intervals for clarity in headphones
        if (rawMidis.length >= 3 && rawMidis[1] - rawMidis[0] <= 2) {
            rawMidis[1] += 12;
            rawMidis.sort((a, b) => a - b);
        }

        if (this._lastVoicedMidis && this._lastVoicedMidis.length > 0) {
            const prevAvg = this._lastVoicedMidis.reduce((s, x) => s + x, 0) / this._lastVoicedMidis.length;
            const curAvg = rawMidis.reduce((s, x) => s + x, 0) / rawMidis.length;
            if (curAvg - prevAvg > 5.5 && rawMidis[0] - 12 >= 50) {
                rawMidis[rawMidis.length - 1] -= 12;
                rawMidis.sort((a, b) => a - b);
            } else if (prevAvg - curAvg > 5.5 && rawMidis[rawMidis.length - 1] + 12 <= 73) {
                rawMidis[0] += 12;
                rawMidis.sort((a, b) => a - b);
            }
        }

        this._lastVoicedMidis = rawMidis;
        return rawMidis;
    }

    _resolveBassMidi(pc, preferUpper = false) {
        // Place bass warmly inside 61-key low register [38..49] (D2..C#3)
        let midi = 36 + (((pc % 12) + 12) % 12);
        if (midi < 38) midi += 12;
        if (preferUpper && midi + 7 <= 53) {
            return midi;
        }
        if (midi > 49) midi -= 12;
        return Math.max(36, midi);
    }

    _resolveSegmentAtMeasure(measureIdx, fracInMeasure) {
        if (measureIdx < 0) {
            return {
                key: `lead:${measureIdx}`,
                chord: this.openingChord,
                startScore: measureIdx * this.measureScoreSec,
                endScore: (measureIdx + 1) * this.measureScoreSec,
                gainScale: 0.52,
                isLeadIn: true
            };
        }
        if (this.measureSegments.length === 0) {
            return {
                key: `m:${measureIdx}:0`,
                chord: this.openingChord,
                startScore: measureIdx * this.measureScoreSec,
                endScore: (measureIdx + 1) * this.measureScoreSec,
                gainScale: 1.0,
                isLeadIn: false
            };
        }

        const clampedIdx = Math.min(measureIdx, this.measureSegments.length - 1);
        const segs = this.measureSegments[clampedIdx];
        let chosenIdx = 0;
        for (let i = 0; i < segs.length; i++) {
            if (fracInMeasure >= segs[i].startFraction - 1e-6 && fracInMeasure < segs[i].endFraction + 1e-6) {
                chosenIdx = i;
                break;
            }
        }
        const seg = segs[chosenIdx];
        const mStart = measureIdx * this.measureScoreSec;
        return {
            key: `m:${measureIdx}:${chosenIdx}`,
            chord: seg.chord,
            startScore: mStart + seg.startFraction * this.measureScoreSec,
            endScore: mStart + seg.endFraction * this.measureScoreSec,
            gainScale: seg.isWhisper ? 0.44 : 1.0,
            isLeadIn: false
        };
    }

    /**
     * Main real-time scheduler hook called from `GameEngine.processAudioAndEvents()`.
     */
    onTick(currentTime, isPlaying, isWaiting, tempoMultiplier = 1.0) {
        if (this.song && this.isVocalStyle(this.style)) {
            this._onTickHindustani(currentTime, isPlaying, isWaiting, tempoMultiplier);
            return;
        }

        if (this._backingConfig && this.song && this.song.instrument !== "vocal") {
            this._onTickRealSong(currentTime, isPlaying, isWaiting, tempoMultiplier);
            return;
        }

        if (!this.enabled || !isPlaying || isWaiting || !this.song) {
            if (this._activeNodes.size > 0) {
                this.stopAll();
            }
            this._lastTickTime = currentTime;
            return;
        }

        if (currentTime > this.songEndScoreTime) {
            this._lastTickTime = currentTime;
            return;
        }

        const ctx = this._ensureContext();
        if (!ctx) return;

        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
            try { ctx.resume(); } catch (_) {}
        }

        this._pruneFinishedNodes();

        const safeMult = Math.max(0.25, Math.min(2.5, tempoMultiplier || 1.0));

        // Detect backward seek or large forward scrub -> cleanly reset active voices
        let prevTick = this._lastTickTime;
        if (
            prevTick !== null &&
            (currentTime < prevTick - 0.025 ||
                currentTime - prevTick > this.measureScoreSec * 0.9)
        ) {
            this.stopAll();
            this._scheduledSubs.clear();
            prevTick = null;
        }
        this._lastTickTime = currentTime;

        const nowAudio = ctx.currentTime || 0;
        const measureIdx = Math.floor((currentTime + 1e-5) / this.measureScoreSec);
        const mStart = measureIdx * this.measureScoreSec;
        const fracInMeasure = Math.max(0, Math.min(0.9999, (currentTime - mStart) / this.measureScoreSec));
        const seg = this._resolveSegmentAtMeasure(measureIdx, fracInMeasure);
        this._currentChordSymbol = seg.chord.symbol;

        // 1. Ensure continuous stereo harmonic pad for the active chord segment
        // (Starts on barline/chord change AND smoothly re-engages after pause, seek, or Wait-mode unfreeze)
        const remScoreSec = seg.endScore - currentTime;
        const remAudioSec = remScoreSec / safeMult;
        if (this._activePadKey !== seg.key && remAudioSec >= 0.16) {
            this._activePadKey = seg.key;
            this._triggerPadChord(seg.chord, nowAudio, remAudioSec, seg.gainScale);
        }

        // 2. Schedule bass, studio percussion & harmonic arpeggios across subdivisions
        //    Covers all subdivisions crossed since `prevTick` plus a tight 45ms lookahead (zero dropped beats!)
        const lookaheadScore = 0.045 * safeMult;
        const windowStart = prevTick !== null
            ? Math.max(currentTime - this.measureScoreSec * 0.5, prevTick - 0.005 * safeMult)
            : (currentTime - 0.025 * safeMult);
        const windowEnd = Math.min(this.songEndScoreTime, currentTime + lookaheadScore);

        const firstGlobalSub = Math.ceil((windowStart - 1e-6) / this.subScoreSec);
        const lastGlobalSub = Math.floor((windowEnd + 1e-6) / this.subScoreSec);

        for (let gSub = firstGlobalSub; gSub <= lastGlobalSub; gSub++) {
            if (this._scheduledSubs.has(gSub)) continue;
            const subScoreTime = gSub * this.subScoreSec;
            if (subScoreTime < windowStart - 1e-5 || subScoreTime > windowEnd + 1e-5) continue;

            const offsetAudioSec = Math.max(0, (subScoreTime - currentTime) / safeMult);
            if (offsetAudioSec > 0.065) continue;

            this._scheduledSubs.add(gSub);
            const t0 = nowAudio + offsetAudioSec;
            const subDurAudio = this.subScoreSec / safeMult;

            const barIdx = Math.floor((subScoreTime + 1e-5) / this.measureScoreSec);
            const subInBar = ((gSub % this.subCount) + this.subCount) % this.subCount;
            const barFrac = subInBar / this.subCount;
            const subSeg = this._resolveSegmentAtMeasure(barIdx, barFrac);

            this._scheduleSubdivisionGroove(subSeg, subInBar, t0, subDurAudio);
        }
    }

    _stopProceduralOnly() {
        this._activePadKey = null;
        if (this._activeNodes.size === 0) return;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        for (const record of this._activeNodes) {
            this._releaseNodeRecord(record, now);
        }
        this._activeNodes.clear();
        this._tanpuraNodes.clear();
        this._rhythmNodes.clear();
    }

    /**
     * Real-song Plan D Hybrid scheduler (`sf3_plus_vocal` & `two_stem_audio`).
     * Preserves crisp procedural lead-in count-in during `t < 0`, locks Bar 1 downbeat (`t = 0.000s`)
     * within the 45 ms lookahead window, and applies Wait Mode Smart Split (30 ms vocal fade + warm chord hold).
     */
    _onTickRealSong(currentTime, isPlaying, isWaiting, tempoMultiplier = 1.0) {
        if (!this.enabled || !isPlaying || !this.song || !this._backingConfig) {
            if (this.getActiveVoiceCount() > 0) {
                this.stopAll();
            }
            this._lastTickTime = currentTime;
            return;
        }

        const ctx = this._ensureContext();
        if (!ctx) return;

        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
            try { ctx.resume(); } catch (_) {}
        }

        this._pruneFinishedNodes();
        const safeMult = Math.max(0.25, Math.min(2.0, tempoMultiplier || 1.0));
        const nowAudio = ctx.currentTime || 0;

        const measureIdx = Math.floor((currentTime + 1e-5) / this.measureScoreSec);
        const mStart = measureIdx * this.measureScoreSec;
        const fracInMeasure = Math.max(0, Math.min(0.9999, (currentTime - mStart) / this.measureScoreSec));
        const seg = this._resolveSegmentAtMeasure(measureIdx, fracInMeasure);
        this._currentChordSymbol = seg.chord.symbol;

        // Wait Mode Smart Split: fade vocal stem out in 30ms, stop active stems, gently sustain warm chord
        if (isWaiting) {
            if (!this._wasRealSongWaiting) {
                this._wasRealSongWaiting = true;
                this._stopProceduralOnly();
                if (this.stemPlayer) {
                    this.stemPlayer.setWaitModeDuck(true);
                    this.stemPlayer.stopAll();
                }
                if (this.sampledBand) {
                    this.sampledBand.stopAll();
                }
            }
            if (this.sampledBand && seg && seg.chord) {
                this.sampledBand.holdWaitChord(seg.chord);
            }
            this._lastTickTime = currentTime;
            return;
        }

        // Unfreezing from Wait Mode -> release held Wait chord & unduck vocal cleanly
        if (this._wasRealSongWaiting) {
            this._wasRealSongWaiting = false;
            if (this.sampledBand) {
                this.sampledBand.releaseWaitChord();
            }
            if (this.stemPlayer) {
                this.stemPlayer.setWaitModeDuck(false);
            }
        }

        if (currentTime > this.songEndScoreTime) {
            this._lastTickTime = currentTime;
            return;
        }

        // Detect backward seek or large scrub jump
        let prevTick = this._lastTickTime;
        if (
            prevTick !== null &&
            (currentTime < prevTick - 0.025 ||
                currentTime - prevTick > this.measureScoreSec * 0.9)
        ) {
            this.stopAll();
            this._scheduledSubs.clear();
            if (this.sampledBand && typeof this.sampledBand.onSeek === "function") {
                this.sampledBand.onSeek(currentTime);
            }
            prevTick = null;
        }
        this._lastTickTime = currentTime;

        // 1. Crisp procedural lead-in count-in pulses strictly during pre-roll (t < 0)
        if (currentTime < 0) {
            const lookaheadScore = 0.045 * safeMult;
            const windowStart = prevTick !== null
                ? Math.max(currentTime - this.measureScoreSec * 0.5, prevTick - 0.005 * safeMult)
                : (currentTime - 0.025 * safeMult);
            const windowEnd = Math.min(-1e-4, currentTime + lookaheadScore);

            if (windowEnd >= windowStart - 1e-6) {
                const firstGlobalSub = Math.ceil((windowStart - 1e-6) / this.subScoreSec);
                const lastGlobalSub = Math.floor((windowEnd + 1e-6) / this.subScoreSec);

                for (let gSub = firstGlobalSub; gSub <= lastGlobalSub; gSub++) {
                    if (gSub >= 0 || this._scheduledSubs.has(gSub)) continue;
                    const subScoreTime = gSub * this.subScoreSec;
                    if (subScoreTime >= -1e-4) continue;
                    if (subScoreTime < windowStart - 1e-5 || subScoreTime > windowEnd + 1e-5) continue;

                    const offsetAudioSec = Math.max(0, (subScoreTime - currentTime) / safeMult);
                    if (offsetAudioSec > 0.065) continue;

                    this._scheduledSubs.add(gSub);
                    const t0 = nowAudio + offsetAudioSec;
                    const subDurAudio = this.subScoreSec / safeMult;
                    const barIdx = Math.floor((subScoreTime + 1e-5) / this.measureScoreSec);
                    const subInBar = ((gSub % this.subCount) + this.subCount) % this.subCount;
                    const subSeg = this._resolveSegmentAtMeasure(barIdx, subInBar / this.subCount);

                    this._scheduleSubdivisionGroove(subSeg, subInBar, t0, subDurAudio);
                }
            }
        }

        // 2. Delegate Bar 1 lookahead & active playback to SampledBandEngine (if sf3_plus_vocal) + StemTrackPlayer
        const mode = this._backingConfig.mode || "sf3_plus_vocal";
        if (mode === "sf3_plus_vocal" && this.sampledBand) {
            this.sampledBand.onTick(currentTime, true, false, safeMult);
        }
        if (this.stemPlayer) {
            this.stemPlayer.onTick(currentTime, true, false, safeMult);
        }
    }

    _triggerPadChord(chord, t0, durAudio, gainScale = 1.0) {
        const dest = this._getBusDestination();
        if (!this.ctx || !dest) return;

        const midis = this._voiceChordMidis(chord);
        const styleCfg = this._getPadStyleConfig();
        const padGainVal = styleCfg.level * gainScale;
        if (padGainVal <= 0.002) return;

        const voiceGain = this.ctx.createGain();
        const attack = Math.min(styleCfg.attack, durAudio * 0.35);
        const release = styleCfg.release;

        this._setParam(voiceGain.gain, 0.0001, t0);
        this._linRamp(voiceGain.gain, padGainVal, t0 + Math.max(0.015, attack));
        this._linRamp(voiceGain.gain, padGainVal * styleCfg.sustainRatio, t0 + Math.max(attack + 0.02, durAudio * 0.85));
        this._expRamp(voiceGain.gain, 0.0001, t0 + durAudio + release);

        let targetNode = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            this._setParam(lpf.frequency, styleCfg.cutoffHz, t0);
            this._setParam(lpf.Q, 0.7, t0);
            lpf.connect(dest);

            // High-pass pad above 160 Hz so center bass (55–190 Hz) stays crystal-clear in headphones
            const hpf = this.ctx.createBiquadFilter();
            hpf.type = "highpass";
            this._setParam(hpf.frequency, 160, t0);
            this._setParam(hpf.Q, 0.65, t0);
            hpf.connect(lpf);
            targetNode = hpf;
        }
        voiceGain.connect(targetNode);

        const sources = [];
        const endTime = t0 + durAudio + release + 0.04;

        for (let i = 0; i < midis.length; i++) {
            const baseFreq = this._midiToFreq(midis[i]);
            // Stereo detuned pair (-L / +R) keeps center wide open for piano clarity in headphones
            const pair = [
                { detuneCents: -styleCfg.detuneCents, pan: -styleCfg.stereoSpread, wave: styleCfg.waveL },
                { detuneCents: styleCfg.detuneCents, pan: styleCfg.stereoSpread, wave: styleCfg.waveR }
            ];

            for (let p = 0; p < pair.length; p++) {
                const osc = this.ctx.createOscillator();
                const oscGain = this.ctx.createGain();
                const freq = baseFreq * Math.pow(2, pair[p].detuneCents / 1200);

                osc.type = pair[p].wave;
                this._setParam(osc.frequency, freq, t0);
                this._setParam(oscGain.gain, 0.5 / Math.sqrt(midis.length), t0);

                osc.connect(oscGain);
                this._connectWithPan(oscGain, voiceGain, pair[p].pan);

                osc.start(t0);
                osc.stop(endTime);
                sources.push(osc);
            }
        }

        this.stats.padTriggers++;
        this._registerActiveRecord(voiceGain, sources, endTime);
    }

    _getPadStyleConfig() {
        switch (this.style) {
            case "classical_strings":
                return {
                    level: 0.24,
                    attack: 0.13,
                    release: 0.16,
                    sustainRatio: 0.88,
                    cutoffHz: 1180,
                    detuneCents: 5.5,
                    stereoSpread: 0.54,
                    waveL: "triangle",
                    waveR: "sawtooth"
                };
            case "waltz_chamber":
                return {
                    level: 0.17,
                    attack: 0.09,
                    release: 0.12,
                    sustainRatio: 0.78,
                    cutoffHz: 1060,
                    detuneCents: 4.0,
                    stereoSpread: 0.48,
                    waveL: "triangle",
                    waveR: "sine"
                };
            case "jazz_brushes":
                return {
                    level: 0.21,
                    attack: 0.03,
                    release: 0.14,
                    sustainRatio: 0.65,
                    cutoffHz: 1320,
                    detuneCents: 3.5,
                    stereoSpread: 0.46,
                    waveL: "sine",
                    waveR: "triangle"
                };
            case "cinematic_pulse":
                return {
                    level: 0.25,
                    attack: 0.12,
                    release: 0.18,
                    sustainRatio: 0.90,
                    cutoffHz: 1280,
                    detuneCents: 6.0,
                    stereoSpread: 0.60,
                    waveL: "triangle",
                    waveR: "sawtooth"
                };
            case "acoustic_pop":
                return {
                    level: 0.22,
                    attack: 0.075,
                    release: 0.14,
                    sustainRatio: 0.84,
                    cutoffHz: 1140,
                    detuneCents: 4.5,
                    stereoSpread: 0.50,
                    waveL: "triangle",
                    waveR: "sine"
                };
            case "warm_pad":
            default:
                return {
                    level: 0.23,
                    attack: 0.10,
                    release: 0.16,
                    sustainRatio: 0.86,
                    cutoffHz: 960,
                    detuneCents: 4.5,
                    stereoSpread: 0.48,
                    waveL: "sine",
                    waveR: "triangle"
                };
        }
    }

    _scheduleSubdivisionGroove(seg, sub, t0, subDurAudio) {
        const chord = seg.chord;
        const scale = seg.gainScale;
        const sc = this.subCount;

        if (seg.isLeadIn) {
            // Supportive preparatory count-in pulse & bass tonic strictly on primary beats (works for 2/4, 3/4, 4/4, 6/8, 3/8)
            const subsPerBeat = Math.max(1, Math.round(sc / Math.max(1, this.beatsPerMeasure)));
            const isBeat = (sub % subsPerBeat) === 0;
            if (sub === 0) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * Math.min(sc, 3), 0.24 * scale);
                this._triggerFeltKick(t0, 0.15);
            }
            if (isBeat) {
                this._triggerBrush(t0, 0.045, sub === 0 ? 0.068 : 0.044, 0.15);
            }
            return;
        }

        // Style-specific bass, percussion & harmonic motion
        if (this.style === "waltz_chamber") {
            // 3/8 (sc=3) or 3/4 (sc=6): graceful "ONE - two - three" conservatory chamber pulse grounded on Beat 1
            const beatStep = sc === 6 ? 2 : 1;
            if (sub === 0) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * beatStep * 1.35, 0.30 * scale);
                this._triggerFeltKick(t0, 0.13 * scale);
                this._triggerBrush(t0, 0.042, 0.044 * scale, 0.0);
            } else if (sub === beatStep || sub === beatStep * 2) {
                const voiced = this._voiceChordMidis(chord);
                const upperMidi = voiced[sub === beatStep ? Math.min(1, voiced.length - 1) : voiced.length - 1] + 12;
                this._triggerArpPluck(Math.min(79, upperMidi), t0, subDurAudio * beatStep * 0.75, 0.072 * scale, sub === beatStep ? -0.24 : 0.24);
                this._triggerBrush(t0, 0.035, 0.028 * scale, 0.2);
            }
            return;
        }

        if (this.style === "classical_strings") {
            const halfSub = Math.floor(sc / 2);
            if (sub === 0) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * Math.max(2, halfSub), 0.29 * scale);
            } else if (halfSub >= 2 && sub === halfSub) {
                this._triggerBassNote(this._resolveBassMidi(chord.fifthPc), t0, subDurAudio * Math.max(2, sc - halfSub), 0.22 * scale);
            }
            // Gentle inner-voice harp/pizzicato motion on even subdivisions
            if (sc >= 4 && sub % 2 === 0) {
                const voiced = this._voiceChordMidis(chord);
                const pick = voiced[(sub / 2) % voiced.length];
                this._triggerArpPluck(pick + 12, t0, subDurAudio * 1.6, 0.065 * scale, ((sub / 2) % 2 === 0) ? -0.22 : 0.22);
            }
            return;
        }

        if (this.style === "jazz_brushes") {
            // Walking / two-feel upright bass + swung brush kit
            const isQuarter = sc >= 4 ? (sub % 2 === 0) : true;
            if (isQuarter) {
                const beatIdx = sc >= 4 ? Math.floor(sub / 2) : sub;
                const walkPcs = [
                    chord.bassPc,
                    (chord.rootPc + (chord.intervals[1] || 4)) % 12,
                    chord.fifthPc,
                    (chord.rootPc + (chord.intervals[3] || 7)) % 12
                ];
                const bPc = walkPcs[beatIdx % walkPcs.length];
                this._triggerBassNote(this._resolveBassMidi(bPc), t0, subDurAudio * 1.75, (beatIdx === 0 ? 0.30 : 0.23) * scale);
                this._triggerBrush(t0, 0.065, (beatIdx % 2 === 1 ? 0.065 : 0.045) * scale, 0.22);
                if (beatIdx === 0) {
                    this._triggerFeltKick(t0, 0.14 * scale);
                }
            } else {
                // Subtle swung ride/brush pickup on "&" of 2 and 4
                const swingDelay = Math.min(0.035, subDurAudio * 0.22);
                if (sub === 3 || sub === 7) {
                    this._triggerBrush(t0 + swingDelay, 0.04, 0.042 * scale, 0.26);
                }
                if (sub === 3) {
                    const voiced = this._voiceChordMidis(chord);
                    this._triggerArpPluck(voiced[voiced.length - 1] + 12, t0 + swingDelay, subDurAudio * 1.2, 0.075 * scale, -0.2);
                }
            }
            return;
        }

        if (this.style === "cinematic_pulse") {
            const halfSub = Math.floor(sc / 2);
            const isBeat = sc >= 4 ? (sub % 2 === 0) : true;
            if (sub === 0) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * Math.max(2, halfSub), 0.32 * scale);
                this._triggerFeltKick(t0, 0.21 * scale);
            } else if (halfSub >= 2 && sub === halfSub) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * Math.max(2, sc - halfSub), 0.25 * scale);
                this._triggerFeltKick(t0, 0.15 * scale);
            }
            if (isBeat) {
                this._triggerBrush(t0, 0.04, (sub === 0 ? 0.050 : 0.036) * scale, 0.12);
            }
            // Beat-anchored muted felt-mallet harmonic ostinato (strong on beats, subtle on off-beat subdivisions)
            const voiced = this._voiceChordMidis(chord);
            const ostinatoMidi = voiced[sub % voiced.length] + (isBeat ? 0 : 12);
            this._triggerArpPluck(Math.min(78, ostinatoMidi), t0, subDurAudio * 0.9, (isBeat ? 0.092 : 0.040) * scale, isBeat ? -0.24 : 0.24);
            return;
        }

        if (this.style === "warm_pad") {
            const halfSub = Math.floor(sc / 2);
            const isBeat = sc >= 4 ? (sub % 2 === 0) : true;
            if (sub === 0) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * Math.max(2, halfSub), 0.29 * scale);
                this._triggerFeltKick(t0, 0.16 * scale);
                const voiced = this._voiceChordMidis(chord);
                this._triggerArpPluck(Math.min(79, voiced[voiced.length - 1] + 12), t0, subDurAudio * 2.2, 0.068 * scale, -0.20);
            } else if (sc >= 6 && sub === halfSub) {
                this._triggerBassNote(this._resolveBassMidi(chord.fifthPc), t0, subDurAudio * Math.max(2, sc - halfSub), 0.21 * scale);
                this._triggerFeltKick(t0, 0.10 * scale);
                const voiced = this._voiceChordMidis(chord);
                this._triggerArpPluck(Math.min(79, voiced[Math.min(1, voiced.length - 1)] + 12), t0, subDurAudio * 1.8, 0.048 * scale, 0.20);
            }
            if (isBeat) {
                this._triggerBrush(t0, 0.042, (sub === 0 ? 0.056 : 0.036) * scale, 0.15);
            }
            return;
        }

        // Default / "acoustic_pop" (handles both 6/8 lush ballad & 4/4 / 2/4 studio pop groove!)
        if (this.isCompoundEighth || (sc === 6 && this.timeSignature[1] === 8)) {
            // 6/8 Lush Headphone Ballad (e.g. Wise Men Say: 1 - 2 - 3 - 4 - 5 - 6)
            if (sub === 0) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * 2.85, 0.31 * scale);
                this._triggerFeltKick(t0, 0.18 * scale);
            } else if (sub === 3) {
                this._triggerBassNote(this._resolveBassMidi(chord.fifthPc), t0, subDurAudio * 2.75, 0.22 * scale);
                this._triggerBrush(t0, 0.075, 0.062 * scale, -0.12); // soft warm cross-stick / brush backbeat
            }
            this._triggerBrush(t0, 0.038, (sub === 0 ? 0.054 : (sub === 3 ? 0.046 : 0.024)) * scale, 0.22);

            // Tender 6/8 rolling stereo arpeggio cradle (0 -> 1 -> 2 -> 3 -> 2 -> 1)
            const voiced = this._voiceChordMidis(chord);
            const arpLadder = [
                voiced[0],
                voiced[Math.min(1, voiced.length - 1)],
                voiced[voiced.length - 1],
                Math.min(79, voiced[0] + 12),
                voiced[voiced.length - 1],
                voiced[Math.min(1, voiced.length - 1)]
            ];
            const arpMidi = arpLadder[sub % arpLadder.length];
            const pan = (sub % 2 === 0) ? -0.25 : 0.25;
            const arpGain = (sub === 0 || sub === 3) ? 0.082 : 0.054;
            this._triggerArpPluck(arpMidi, t0, subDurAudio * 1.35, arpGain * scale, pan);
        } else {
            // 4/4 & 2/4 Studio Pop Groove — squarely beat-anchored on 1, 2, 3, 4 (zero off-beat perceptual inversion!)
            const halfSub = Math.floor(sc / 2);
            const isBeat = sc >= 4 ? (sub % 2 === 0) : true;
            if (sub === 0) {
                this._triggerBassNote(this._resolveBassMidi(chord.bassPc), t0, subDurAudio * 2.6, 0.31 * scale);
                this._triggerFeltKick(t0, 0.22 * scale);
            } else if (sc >= 4 && sub === halfSub) {
                this._triggerBassNote(this._resolveBassMidi(chord.fifthPc), t0, subDurAudio * 1.9, 0.25 * scale);
                this._triggerFeltKick(t0, 0.18 * scale);
            } else if (sc >= 8 && sub === 6) {
                this._triggerBassNote(this._resolveBassMidi(chord.rootPc), t0, subDurAudio * 1.6, 0.20 * scale);
            }

            // Balanced on-beat percussion: grounded downbeat/mid-bar brush on 1 & 3, warm snare/rim on 2 & 4, whisper subdivision on "&"
            if (sub === 0 || (sc >= 8 && sub === halfSub)) {
                this._triggerBrush(t0, 0.048, (sub === 0 ? 0.058 : 0.050) * scale, 0.08);
            } else if ((sc >= 8 && (sub === 2 || sub === 6)) || (sc === 4 && sub === 2)) {
                this._triggerBrush(t0, 0.068, 0.058 * scale, -0.10);
            } else {
                this._triggerBrush(t0, 0.028, 0.018 * scale, 0.22);
            }

            // On-beat stereo acoustic harmonic shimmer (beats 1, 2, 3, 4 — NEVER stronger on off-beats than beats!)
            if (isBeat) {
                const voiced = this._voiceChordMidis(chord);
                const beatIdx = sc >= 4 ? Math.floor(sub / 2) : sub;
                const pick = voiced[beatIdx % voiced.length] + (beatIdx >= 2 ? 12 : 0);
                const arpGain = (sub === 0 ? 0.078 : (sub === halfSub ? 0.068 : 0.052)) * scale;
                this._triggerArpPluck(Math.min(79, pick), t0, subDurAudio * 1.35, arpGain, (beatIdx % 2 === 0) ? -0.24 : 0.24);
            }
        }
    }

    _triggerBassNote(midi, t0, durAudio, gainLevel = 0.28) {
        const dest = this._getBusDestination();
        if (!this.ctx || !dest || gainLevel <= 0.002) return;

        const freq = this._midiToFreq(midi);
        const safeDur = Math.max(0.14, durAudio);
        const endTime = t0 + safeDur + 0.06;

        const bassGain = this.ctx.createGain();
        this._setParam(bassGain.gain, 0.0001, t0);
        this._linRamp(bassGain.gain, gainLevel, t0 + 0.016);
        this._expRamp(bassGain.gain, gainLevel * 0.55, t0 + Math.min(0.14, safeDur * 0.4));
        this._expRamp(bassGain.gain, 0.0001, t0 + safeDur + 0.04);

        let targetNode = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            this._setParam(lpf.frequency, 310, t0);
            this._setParam(lpf.Q, 0.8, t0);
            lpf.connect(dest);
            targetNode = lpf;
        }
        bassGain.connect(targetNode);

        // Fundamental sine + warm 2nd harmonic triangle for clear bass pitch definition on all headphones
        const oscSub = this.ctx.createOscillator();
        oscSub.type = "sine";
        this._setParam(oscSub.frequency, freq, t0);

        const oscWarm = this.ctx.createOscillator();
        const warmGain = this.ctx.createGain();
        oscWarm.type = "triangle";
        this._setParam(oscWarm.frequency, freq * 2, t0);
        this._setParam(warmGain.gain, 0.32, t0);

        oscSub.connect(bassGain);
        oscWarm.connect(warmGain);
        warmGain.connect(bassGain);

        oscSub.start(t0);
        oscSub.stop(endTime);
        oscWarm.start(t0);
        oscWarm.stop(endTime);

        this.stats.bassTriggers++;
        this._registerActiveRecord(bassGain, [oscSub, oscWarm], endTime);
    }

    _triggerFeltKick(t0, gainLevel = 0.18) {
        const dest = this._getBusDestination();
        if (!this.ctx || !dest || gainLevel <= 0.002) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const endTime = t0 + 0.16;

        osc.type = "sine";
        this._setParam(osc.frequency, 120, t0);
        this._expRamp(osc.frequency, 45, t0 + 0.075);

        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, gainLevel, t0 + 0.004);
        this._expRamp(gain.gain, 0.0001, t0 + 0.14);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(t0);
        osc.stop(endTime);

        // Warm felt beater body click (235 -> 92 Hz) so Beats 1 & 3 remain clearly audible on small laptop/phone speakers too
        const beaterOsc = this.ctx.createOscillator();
        const beaterGain = this.ctx.createGain();
        beaterOsc.type = "triangle";
        this._setParam(beaterOsc.frequency, 235, t0);
        this._expRamp(beaterOsc.frequency, 92, t0 + 0.028);
        this._setParam(beaterGain.gain, 0.0001, t0);
        this._linRamp(beaterGain.gain, gainLevel * 0.36, t0 + 0.003);
        this._expRamp(beaterGain.gain, 0.0001, t0 + 0.042);

        beaterOsc.connect(beaterGain);
        beaterGain.connect(dest);
        beaterOsc.start(t0);
        beaterOsc.stop(t0 + 0.055);

        this.stats.rhythmTriggers++;
        this._registerActiveRecord(gain, [osc, beaterOsc], endTime);
    }

    _getNoiseBuffer() {
        if (this._noiseBuffer) return this._noiseBuffer;
        if (!this.ctx || typeof this.ctx.createBuffer !== "function") return null;

        try {
            const sr = this.ctx.sampleRate || 48000;
            const len = Math.floor(sr * 0.25);
            const buf = this.ctx.createBuffer(1, len, sr);
            const data = buf.getChannelData(0);
            // Deterministic warm pink-tinted noise (repeatable & velvety smooth)
            let seed = 0x5f3759df;
            let b0 = 0, b1 = 0, b2 = 0;
            for (let i = 0; i < len; i++) {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                const white = (seed / 0x80000000) - 1.0;
                b0 = 0.99765 * b0 + white * 0.0990460;
                b1 = 0.96300 * b1 + white * 0.2965164;
                b2 = 0.57000 * b2 + white * 1.0526913;
                data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.22;
            }
            this._noiseBuffer = buf;
            return buf;
        } catch (_) {
            return null;
        }
    }

    _triggerBrush(t0, dur = 0.05, gainLevel = 0.05, pan = 0.2) {
        const dest = this._getBusDestination();
        if (!this.ctx || !dest || gainLevel <= 0.001) return;

        const safeDur = Math.max(0.025, dur);
        const endTime = t0 + safeDur + 0.02;
        const gain = this.ctx.createGain();

        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, gainLevel, t0 + 0.004);
        this._expRamp(gain.gain, 0.0001, t0 + safeDur);
        this._connectWithPan(gain, dest, pan);

        const noiseBuf = this._getNoiseBuffer();
        if (noiseBuf && typeof this.ctx.createBufferSource === "function") {
            const src = this.ctx.createBufferSource();
            src.buffer = noiseBuf;

            if (typeof this.ctx.createBiquadFilter === "function") {
                const bpf = this.ctx.createBiquadFilter();
                bpf.type = "bandpass";
                this._setParam(bpf.frequency, safeDur > 0.06 ? 1850 : 3200, t0);
                this._setParam(bpf.Q, 0.9, t0);
                src.connect(bpf);
                bpf.connect(gain);
            } else {
                src.connect(gain);
            }

            src.start(t0);
            src.stop(endTime);
            this.stats.rhythmTriggers++;
            this._registerActiveRecord(gain, [src], endTime);
        } else {
            // Fallback for headless mock AudioContexts without AudioBufferSourceNode
            const osc = this.ctx.createOscillator();
            osc.type = "triangle";
            this._setParam(osc.frequency, 2600, t0);
            this._expRamp(osc.frequency, 900, t0 + safeDur);
            osc.connect(gain);
            osc.start(t0);
            osc.stop(endTime);
            this.stats.rhythmTriggers++;
            this._registerActiveRecord(gain, [osc], endTime);
        }
    }

    _triggerArpPluck(midi, t0, durAudio, gainLevel = 0.075, pan = 0) {
        const dest = this._getBusDestination();
        if (!this.ctx || !dest || gainLevel <= 0.002) return;

        const freq = this._midiToFreq(midi);
        const safeDur = Math.max(0.12, durAudio);
        const endTime = t0 + safeDur + 0.04;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = "sine";
        this._setParam(osc.frequency, freq, t0);

        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, gainLevel, t0 + 0.012);
        this._expRamp(gain.gain, 0.0001, t0 + safeDur);

        osc.connect(gain);
        this._connectWithPan(gain, dest, pan);

        osc.start(t0);
        osc.stop(endTime);

        this.stats.arpTriggers++;
        this._registerActiveRecord(gain, [osc], endTime);
    }

    // =========================================================================
    // HINDUSTANI CLASSICAL VOCAL ACCOMPANIMENT (TANPURA DRONE + TABLA THEKA)
    // =========================================================================

    _onTickHindustani(currentTime, isPlaying, isWaiting, tempoMultiplier = 1.0) {
        if (!this.enabled || !isPlaying || !this.song) {
            if (this._activeNodes.size > 0) {
                this.stopAll();
            }
            this._lastTickTime = currentTime;
            return;
        }

        const ctx = this._ensureContext();
        if (!ctx) return;
        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
            try { ctx.resume(); } catch (_) {}
        }

        this._pruneFinishedNodes();
        const nowAudio = ctx.currentTime || 0;
        const safeMult = Math.max(0.25, Math.min(2.5, tempoMultiplier || 1.0));

        // 1. Continuous 4-String Plucked Jawari Tanpura Drone (stays warm even during Vocal Wait Mode!)
        if (this.vocalLayers.tanpura) {
            const pluckIntervalSec = 1.05;
            if (nowAudio - this._lastTanpuraAudioTime >= pluckIntervalSec || this._tanpuraNodes.size === 0) {
                this._lastTanpuraAudioTime = nowAudio;
                const sIdx = this._tanpuraStringStep % 4;
                this._tanpuraStringStep = (this._tanpuraStringStep + 1) % 4;
                this._triggerTanpuraPluck(sIdx, nowAudio, 3.25);
            }
        } else if (this._tanpuraNodes.size > 0) {
            this._stopTanpuraOnly();
        }

        // In Vocal Wait Mode, halt Tabla percussion immediately while preserving Tanpura tonic lock
        if (isWaiting) {
            this.stopRhythm();
            this._lastTickTime = currentTime;
            return;
        }

        if (currentTime > this.songEndScoreTime) {
            this._lastTickTime = currentTime;
            return;
        }

        let prevTick = this._lastTickTime;
        if (
            prevTick !== null &&
            (currentTime < prevTick - 0.025 || currentTime - prevTick > this.measureScoreSec * 0.9)
        ) {
            this.stopRhythm();
            this._scheduledSubs.clear();
            prevTick = null;
        }
        this._lastTickTime = currentTime;

        // 2. Authentic Taal Tabla Theka aligned to matra beat grid
        const normStyle = _normalizeHindustaniStyle(this.style);
        const taalDef = HINDUSTANI_TAAL_THEKAS[normStyle] || HINDUSTANI_TAAL_THEKAS.tanpura_free;
        if (!this.vocalLayers.tabla || taalDef.bols.length === 0) {
            return;
        }

        const beatScoreSec = 60.0 / (this.bpm || 80);
        const lookaheadScore = 0.045 * safeMult;
        const windowStart = prevTick !== null
            ? Math.max(currentTime - beatScoreSec * 2.0, prevTick - 0.005 * safeMult)
            : (currentTime - 0.025 * safeMult);
        const windowEnd = Math.min(this.songEndScoreTime, currentTime + lookaheadScore);

        const firstBeat = Math.ceil((windowStart - 1e-6) / beatScoreSec);
        const lastBeat = Math.floor((windowEnd + 1e-6) / beatScoreSec);
        const taalBeats = taalDef.beats;

        for (let gBeat = firstBeat; gBeat <= lastBeat; gBeat++) {
            const key = `t:${gBeat}`;
            if (this._scheduledSubs.has(key)) continue;
            const beatScoreTime = gBeat * beatScoreSec;
            if (beatScoreTime < windowStart - 1e-5 || beatScoreTime > windowEnd + 1e-5) continue;

            const offsetAudio = Math.max(0, (beatScoreTime - currentTime) / safeMult);
            if (offsetAudio > 0.065) continue;

            this._scheduledSubs.add(key);
            const t0 = nowAudio + offsetAudio;
            const beatAudioSec = beatScoreSec / safeMult;

            if (gBeat < 0) {
                // Gentle lead-in Tabla soft pulse before Matra 1 Sam
                this._triggerTablaBol("Tin", t0, beatAudioSec, 0.45, false);
                continue;
            }

            const matraIdx = ((gBeat % taalBeats) + taalBeats) % taalBeats; // 0-based
            const matra1 = matraIdx + 1;
            const bol = taalDef.bols[matraIdx % taalDef.bols.length];
            const isSam = matra1 === taalDef.sam;
            const isKhali = taalDef.khali.includes(matra1);
            const dyn = isSam ? 1.0 : (isKhali ? 0.72 : 0.84);
            this._triggerTablaBol(bol, t0, beatAudioSec, dyn, isSam);
        }
    }

    /**
     * Synthesizes one shimmering plucked Jawari Tanpura string:
     *   0 = Kharaj Pa (0.75 * Sa) / Ma (2/3 * Sa) / Ni (15/16 * Sa)
     *   1 = Jodi Madhya Sa (+1.5c)
     *   2 = Jodi Madhya Sa (-1.5c)
     *   3 = Kharaj Mandra Sa (0.5 * Sa)
     */
    _triggerTanpuraPluck(stringIdx, t0, durSec = 3.25) {
        const dest = this._getBusDestination();
        if (!this.ctx || !dest) return;

        const saHz = this.tonicSaHz || 138.5913;
        let baseFreq;
        let pan;
        let strGain;
        if (stringIdx === 0) {
            const mult = this.tanpuraTuning === "Ma"
                ? (2.0 / 3.0)
                : (this.tanpuraTuning === "Ni" ? (15.0 / 16.0) : 0.75);
            baseFreq = saHz * mult;
            pan = -0.32;
            strGain = 0.145;
        } else if (stringIdx === 1) {
            baseFreq = saHz * Math.pow(2.0, 1.5 / 1200.0);
            pan = -0.10;
            strGain = 0.16;
        } else if (stringIdx === 2) {
            baseFreq = saHz * Math.pow(2.0, -1.5 / 1200.0);
            pan = 0.10;
            strGain = 0.16;
        } else {
            baseFreq = saHz * 0.5;
            pan = 0.32;
            strGain = 0.15;
        }

        const voiceGain = this.ctx.createGain();
        const endTime = t0 + durSec + 0.08;
        this._setParam(voiceGain.gain, 0.0001, t0);
        this._linRamp(voiceGain.gain, strGain, t0 + 0.34); // gentle Jawari bloom
        this._expRamp(voiceGain.gain, strGain * 0.45, t0 + durSec * 0.55);
        this._expRamp(voiceGain.gain, 0.0001, t0 + durSec);

        let targetDest = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            this._setParam(lpf.frequency, 1750, t0);
            this._setParam(lpf.Q, 0.9, t0);
            this._connectWithPan(lpf, dest, pan);
            targetDest = lpf;
        } else {
            this._connectWithPan(voiceGain, dest, pan);
            targetDest = null;
        }
        if (targetDest) {
            voiceGain.connect(targetDest);
        }

        const partials = [
            { mult: 1.0, type: "sine",     g: 0.65, peakDelay: 0.15 },
            { mult: 2.0, type: "triangle", g: 0.34, peakDelay: 0.32 },
            { mult: 3.0, type: "sawtooth", g: 0.14, peakDelay: 0.48 } // shimmering jawari overtone swell
        ];

        const sources = [];
        for (let i = 0; i < partials.length; i++) {
            const p = partials[i];
            const osc = this.ctx.createOscillator();
            const pGain = this.ctx.createGain();
            osc.type = p.type;
            this._setParam(osc.frequency, baseFreq * p.mult, t0);
            this._setParam(pGain.gain, 0.0001, t0);
            this._linRamp(pGain.gain, p.g, t0 + p.peakDelay);
            this._expRamp(pGain.gain, Math.max(0.0001, p.g * 0.18), t0 + durSec);
            osc.connect(pGain);
            pGain.connect(voiceGain);
            osc.start(t0);
            osc.stop(endTime);
            sources.push(osc);
        }

        this.stats.tanpuraTriggers++;
        this.stats.padTriggers++;
        this._registerActiveRecord(voiceGain, sources, endTime, "tanpura");
    }

    /**
     * Synthesizes authentic Dayan (treble, tuned to Sa) & Bayan (bass) Tabla strokes.
     */
    _triggerTablaBol(bol, t0, beatAudioSec = 0.65, dyn = 0.85, isSam = false) {
        const dest = this._getBusDestination();
        if (!this.ctx || !dest) return;

        // Handle compound Ektaal bols recursively
        if (bol === "DhaGe") {
            this._triggerTablaBol("Dha", t0, beatAudioSec * 0.5, dyn, isSam);
            this._triggerTablaBol("Ge", t0 + beatAudioSec * 0.5, beatAudioSec * 0.5, dyn * 0.72, false);
            return;
        }
        if (bol === "TiRaKiTa") {
            const sub = beatAudioSec * 0.25;
            const steps = ["Ti", "Ra", "Ki", "Ta"];
            for (let i = 0; i < 4; i++) {
                this._triggerTablaBol(steps[i], t0 + i * sub, sub, dyn * (i === 0 ? 0.72 : 0.56), false);
            }
            return;
        }

        // Fold Dayan pitch comfortably into classic tabla resonant band [210..420 Hz]
        let dayanHz = this.tonicSaHz || 138.5913;
        while (dayanHz < 210.0) dayanHz *= 2.0;
        while (dayanHz > 420.0) dayanHz *= 0.5;

        const hasBayan = bol === "Dha" || bol === "Dhin" || bol === "Dhi" || bol === "Ge" || bol === "Ghe";
        const hasOpenDayan = bol === "Dha" || bol === "Na" || bol === "Ta";
        const hasTinDayan = bol === "Dhin" || bol === "Dhi" || bol === "Tin" || bol === "Tu";
        const hasMutedTap = bol === "Ti" || bol === "Te" || bol === "Ra" || bol === "Ki" || bol === "Ka" || bol === "Kat";

        // 1. Bayan (left bass drum: warm curved pitch drop 118 -> 80 Hz)
        if (hasBayan) {
            const bOsc = this.ctx.createOscillator();
            const bGain = this.ctx.createGain();
            const bEnd = t0 + 0.24;
            bOsc.type = "sine";
            this._setParam(bOsc.frequency, isSam ? 124 : 114, t0);
            this._expRamp(bOsc.frequency, 78, t0 + 0.16);

            const lvl = (isSam ? 0.24 : 0.18) * dyn;
            this._setParam(bGain.gain, 0.0001, t0);
            this._linRamp(bGain.gain, lvl, t0 + 0.007);
            this._expRamp(bGain.gain, 0.0001, t0 + 0.21);

            bOsc.connect(bGain);
            this._connectWithPan(bGain, dest, -0.16);
            bOsc.start(t0);
            bOsc.stop(bEnd);
            this._registerActiveRecord(bGain, [bOsc], bEnd, "rhythm");
        }

        // 2. Dayan (right treble drum tuned to Sa)
        if (hasOpenDayan || hasTinDayan) {
            const dGain = this.ctx.createGain();
            const decay = hasOpenDayan ? 0.16 : 0.20;
            const dEnd = t0 + decay + 0.04;
            const lvl = (hasOpenDayan ? 0.15 : 0.13) * dyn;

            this._setParam(dGain.gain, 0.0001, t0);
            this._linRamp(dGain.gain, lvl, t0 + 0.004);
            this._expRamp(dGain.gain, 0.0001, t0 + decay);
            this._connectWithPan(dGain, dest, 0.16);

            const osc1 = this.ctx.createOscillator();
            const osc2 = this.ctx.createOscillator();
            const g2 = this.ctx.createGain();
            osc1.type = "sine";
            osc2.type = "triangle";
            const f1 = hasTinDayan ? dayanHz * 0.992 : dayanHz;
            this._setParam(osc1.frequency, f1, t0);
            this._setParam(osc2.frequency, f1 * 2.0, t0);
            this._setParam(g2.gain, hasOpenDayan ? 0.42 : 0.22, t0);

            osc1.connect(dGain);
            osc2.connect(g2);
            g2.connect(dGain);
            osc1.start(t0);
            osc2.start(t0);
            osc1.stop(dEnd);
            osc2.stop(dEnd);
            this._registerActiveRecord(dGain, [osc1, osc2], dEnd, "rhythm");
        }

        // 3. Crisp Damped Syahi / Palm Tap (Ti, Te, Ra, Ki, Ka, Kat)
        if (hasMutedTap) {
            const mOsc = this.ctx.createOscillator();
            const mGain = this.ctx.createGain();
            const mEnd = t0 + 0.075;
            mOsc.type = "triangle";
            const fTap = (bol === "Ka" || bol === "Kat") ? 260 : 720;
            this._setParam(mOsc.frequency, fTap, t0);
            this._expRamp(mOsc.frequency, fTap * 0.48, t0 + 0.045);

            const lvl = 0.11 * dyn;
            this._setParam(mGain.gain, 0.0001, t0);
            this._linRamp(mGain.gain, lvl, t0 + 0.003);
            this._expRamp(mGain.gain, 0.0001, t0 + 0.055);

            mOsc.connect(mGain);
            this._connectWithPan(mGain, dest, (bol === "Ka" || bol === "Kat") ? -0.14 : 0.14);
            mOsc.start(t0);
            mOsc.stop(mEnd);
            this._registerActiveRecord(mGain, [mOsc], mEnd, "rhythm");
        }

        this.stats.tablaTriggers++;
        this.stats.rhythmTriggers++;
    }
}
