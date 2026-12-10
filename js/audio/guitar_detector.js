/**
 * Calibrated Polyphonic Steel-String Acoustic Guitar Detection & Tuner Engine
 * ===========================================================================
 * Designed specifically for 6-string steel / phosphor-bronze acoustic guitars
 * in Standard linear tuning (E2-A2-D3-G3-B3-E4, MIDI 40..76 across frets 0..12)
 * with built-in DSP support for Drop D (D2=38), Half-Step Down (Eb2=39), DADGAD,
 * Open G, and Open D across MIDI 38..79 (42 pitches).
 *
 * Seven-Stage Zero-Allocation Real-Time DSP Pipeline:
 * 1. Tuning-Adaptive HPF (58 Hz Standard / 48 Hz Drop-D & alternate tunings) +
 *    Dual Window-Centered RMS Gate + Right-Edge Attack Transient Gate (0.70).
 * 2. 4096-Sample 4-Term Blackman-Harris Window (-92 dB sidelobes) -> 8192-pt Radix-2 FFT
 *    (~5.86 Hz/bin @ 48 kHz) with zero per-frame allocations + Calibrated Room Noise Subtraction.
 * 3. Dual Artifact Rejection Gate: Spectral Flatness / Peak Energy Ratio (pick clicks,
 *    palm-mute "chucks", body taps) + Low-Band Energy Ratio (< 0.08 below 1200 Hz)
 *    to strip 2-5 kHz wound phosphor-bronze left-hand finger-slide squeaks.
 * 4. Asymmetric Steel-Bend Local Peak Gate (-26..+34 cents) + Weak-h1 Bass Odd-Harmonic
 *    Prominence Gate ({h1, h3, h5, h7} for MIDI 38..51) + Sub-Octave Triad Ghost Guard.
 * 5. 12-Harmonic Steel KL-Divergence NMF (24 iterations) + Polyphony-Resilient Reference
 *    Scaling (bass boom immunity) + Polyphonic-Context-Aware Cumulative Template-Residual
 *    Multi-Octave Verifier (preserves E2+E3+E4 & B2+B3 chord doublings while suppressing
 *    spurious solo overtones) + Physical 6-String Cap.
 * 6. Adaptive 145 ms Strum-Aggregation Window (with settled 4/5/6-string early flush and
 *    0 ms single-note melody bypass) + 5-Frame Sustain Bridge + Sympathetic-Ring Guard.
 * 7. 5-Pair Same-Pitch Adjacent-String Unison Classifier (45, 50, 55, 59, 64) +
 *    Auxiliary Guitar Chord Symbol Identifier + Sub-Cent Open-String Tuner Readout.
 *
 * Headless-safe for macOS JavaScriptCore (`jsc -m`), browsers, and Android WebView.
 */

import { CALIBRATED_GUITAR_PROFILE } from "./guitar_profile.js";

const ABS_MIN_MIDI = 38; // D2 (Drop-D / DADGAD / Open G / Open D floor)
const ABS_MAX_MIDI = 79; // G5 (fret 15 upper treble reach)
const TOTAL_PITCHES = ABS_MAX_MIDI - ABS_MIN_MIDI + 1; // 42 pitches
const NUM_HARMONICS = 12;
const WIN_SIZE = 4096;
const FFT_SIZE = 8192;
const HALF_FFT = FFT_SIZE >> 1;
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const CHORD_ROOT_DISPLAY = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

const VALID_TUNINGS = new Set([
    "standard",
    "drop-d",
    "half-step-down",
    "dadgad",
    "open-g",
    "open-d"
]);

// Guitar-idiomatic chord pitch-class templates ordered by specificity & acoustic usage
const CHORD_TEMPLATES = [
    // 4-PC extended & 7th chords
    { suffix: "7",     intervals: [0, 4, 7, 10], priority: 1 },
    { suffix: "maj7",  intervals: [0, 4, 7, 11], priority: 2 },
    { suffix: "m7",    intervals: [0, 3, 7, 10], priority: 2 },
    { suffix: "m7b5",  intervals: [0, 3, 6, 10], priority: 3 },
    { suffix: "dim7",  intervals: [0, 3, 6, 9],  priority: 3 },
    { suffix: "add9",  intervals: [0, 2, 4, 7],  priority: 3 },
    { suffix: "6",     intervals: [0, 4, 7, 9],  priority: 3 },
    { suffix: "m6",    intervals: [0, 3, 7, 9],  priority: 3 },
    // 3-PC triads & suspended voicings
    { suffix: "",      intervals: [0, 4, 7],     priority: 0 },
    { suffix: "m",     intervals: [0, 3, 7],     priority: 0 },
    { suffix: "sus4",  intervals: [0, 5, 7],     priority: 2 },
    { suffix: "sus2",  intervals: [0, 2, 7],     priority: 2 },
    { suffix: "dim",   intervals: [0, 3, 6],     priority: 3 },
    { suffix: "aug",   intervals: [0, 4, 8],     priority: 3 },
    // 2-PC power chord (acoustic/rock 5th)
    { suffix: "5",     intervals: [0, 7],        priority: 4 }
];

function _nowMsFallback() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
        return performance.now();
    }
    return Date.now();
}

function _midiToFreq(midi) {
    return 440.0 * Math.pow(2.0, (midi - 69) / 12.0);
}

function _midiToInfo(midi) {
    const noteIndex = ((midi % 12) + 12) % 12;
    const octave = Math.floor(midi / 12) - 1;
    const pitchLetter = NOTE_NAMES[noteIndex];
    return {
        pitchLetter,
        octave,
        noteName: `${pitchLetter}${octave}`
    };
}

/**
 * Identify a standard acoustic guitar chord symbol from a set of active MIDI pitches.
 * Supports 4/5/6-string root-position voicings, multi-octave doublings, 7th/sus/add9
 * shapes, and 2-pitch-class power chords (`E5`, `A5`, `D5`, etc.).
 */
export function identifyGuitarChord(midis) {
    if (!Array.isArray(midis) || midis.length < 2) return null;
    const sorted = [...midis].sort((a, b) => a - b);
    const pcSet = new Set();
    for (let i = 0; i < sorted.length; i++) {
        pcSet.add(((sorted[i] % 12) + 12) % 12);
    }
    if (pcSet.size < 2) return null;

    const lowestPc = ((sorted[0] % 12) + 12) % 12;
    let bestLabel = null;
    let bestScore = -1e9;

    for (let root = 0; root < 12; root++) {
        if (!pcSet.has(root)) continue;
        for (let t = 0; t < CHORD_TEMPLATES.length; t++) {
            const tmpl = CHORD_TEMPLATES[t];
            if (tmpl.intervals.length !== pcSet.size) continue;
            // Require power chords ("5") to have the root as lowest sounding bass note
            if (tmpl.suffix === "5" && lowestPc !== root) continue;

            let matched = 0;
            for (let i = 0; i < tmpl.intervals.length; i++) {
                if (pcSet.has((root + tmpl.intervals[i]) % 12)) matched++;
            }
            if (matched !== tmpl.intervals.length) continue;

            let score = matched * 10 - tmpl.priority * 1.6;
            // Guitar chords strongly anchor their root in the lowest bass string (E2/A2/D3)
            if (lowestPc === root) score += 2.6;
            if (tmpl.suffix === "" || tmpl.suffix === "m" || tmpl.suffix === "7") score += 0.7;

            if (score > bestScore) {
                bestScore = score;
                bestLabel = `${CHORD_ROOT_DISPLAY[root]}${tmpl.suffix}`;
            }
        }
    }

    return bestLabel;
}

export class GuitarPolyphonicDetector {
    /**
     * Supports BOTH calling conventions:
     *   new GuitarPolyphonicDetector(48000, { tuning: 'standard', profile })
     *   new GuitarPolyphonicDetector({ sampleRate: 48000, tuning: 'standard', profile })
     */
    constructor(sampleRateOrOptions = 48000, options = {}) {
        let sr = 48000;
        let opts = options || {};
        if (typeof sampleRateOrOptions === "object" && sampleRateOrOptions !== null) {
            opts = sampleRateOrOptions;
            sr = opts.sampleRate || 48000;
        } else if (typeof sampleRateOrOptions === "number" && Number.isFinite(sampleRateOrOptions)) {
            sr = sampleRateOrOptions;
        }

        this.profile = opts.profile || CALIBRATED_GUITAR_PROFILE;
        this.sampleRate = sr;
        const reqTuning = String(opts.tuning || this.profile?.instrument?.defaultTuning || "standard").toLowerCase();
        this.tuning = VALID_TUNINGS.has(reqTuning) ? reqTuning : "standard";
        this.sensitivity = typeof opts.sensitivity === "number" ? opts.sensitivity : 0.75;

        const recGate = this.profile?.silenceProfile?.recommendedRmsGate || 0.0062;
        this.baseRmsGate = recGate;
        this.rmsGate = recGate;

        this.strumWindowMs = opts.strumWindowMs || this.profile?.dsp?.strumWindowMs || 145;
        this.pluckFlatnessGate = opts.pluckFlatnessGate || this.profile?.dsp?.pluckFlatnessGate || 0.46;
        this.lowBandRatioGate =
            opts.lowBandRatioGate ??
            this.profile?.dsp?.lowBandRatioGate ??
            this.profile?.dsp?.squeakLowBandRatioMin ??
            0.08;
        this.windowEdgeRatioGate = opts.windowEdgeRatioGate || this.profile?.dsp?.windowEdgeRatioGate || 0.70;
        this.maxVoices = 6; // Physical 6-string acoustic guitar limit

        // Pre-allocated DSP typed arrays (zero per-frame heap allocations)
        this.window = new Float32Array(WIN_SIZE);
        this.windowPowerNorm = 1.0;
        this.bitRev = new Int32Array(FFT_SIZE);
        this.fftReal = new Float32Array(FFT_SIZE);
        this.fftImag = new Float32Array(FFT_SIZE);
        this.magSpec = new Float32Array(HALF_FFT + 1);
        this.cleanSpec = new Float32Array(HALF_FFT + 1);
        this.prevCleanSpec = new Float32Array(HALF_FFT + 1);
        this.peakOnlySpec = new Float32Array(HALF_FFT + 1);
        this.isLocalPeak = new Uint8Array(HALF_FFT + 1);
        this.vHat = new Float32Array(HALF_FFT + 1);
        this.lowerVHat = new Float32Array(HALF_FFT + 1);

        // Temporal stability, sustain bridge, and per-pitch onset state (MIDI 38..79)
        this.streakFrames = new Uint8Array(TOTAL_PITCHES);
        this.activeHoldFrames = new Uint8Array(TOTAL_PITCHES);
        this.lastNoteTriggerMs = new Float64Array(TOTAL_PITCHES);
        this.lastNoteTriggerMs.fill(-1e9);
        this.prevKeyEnergy = new Float32Array(TOTAL_PITCHES);
        this.prevKeyDomHarm = new Float32Array(TOTAL_PITCHES);
        this.prev2KeyDomHarm = new Float32Array(TOTAL_PITCHES);
        this.currKeyDomHarm = new Float32Array(TOTAL_PITCHES);
        this.keyDomHarmJumped = new Uint8Array(TOTAL_PITCHES);
        this.prevRms = 0;
        this.prevWinRms = 0;
        this.prevFlux = 0;

        // Adaptive 145 ms Strum-Aggregation state (with per-voice persistence tracking)
        this.strumBuffer = new Map(); // midi -> noteObj
        this.strumMeta = new Map();   // midi -> { firstMs, lastSeenMs, seenFrames, peakAct, lastAct }
        this.strumStartMs = 0;
        this.strumActive = false;
        this.strumLastAddedMs = 0;

        // Smoothed tuner & 5-pair same-pitch string-position EMA state
        this._tunerSmoothFreq = 0;
        this.stringProfiles = (this.profile && this.profile.stringProfiles) ? this.profile.stringProfiles : {};
        this.keyStringFeat = new Array(TOTAL_PITCHES).fill(null);

        this._initFftTables();
        this._applyTuningBounds();
        this.setSensitivity(this.sensitivity);
        this._buildBasisForSampleRate(this.sampleRate);
    }

    _applyTuningBounds() {
        const tCfg = this.profile?.instrument?.tunings?.[this.tuning];
        const fallbackMap = {
            "standard":       { minMidi: 40, maxMidi: 79, hpfHz: 58.0, tabMidis: [64, 59, 55, 50, 45, 40] },
            "drop-d":         { minMidi: 38, maxMidi: 79, hpfHz: 48.0, tabMidis: [64, 59, 55, 50, 45, 38] },
            "half-step-down": { minMidi: 39, maxMidi: 78, hpfHz: 48.0, tabMidis: [63, 58, 54, 49, 44, 39] },
            "dadgad":         { minMidi: 38, maxMidi: 77, hpfHz: 48.0, tabMidis: [62, 57, 55, 50, 45, 38] },
            "open-g":         { minMidi: 38, maxMidi: 77, hpfHz: 48.0, tabMidis: [62, 59, 55, 50, 43, 38] },
            "open-d":         { minMidi: 38, maxMidi: 77, hpfHz: 48.0, tabMidis: [62, 57, 54, 50, 45, 38] }
        };
        const fb = fallbackMap[this.tuning] || fallbackMap.standard;
        this.minMidi = Math.max(ABS_MIN_MIDI, tCfg?.minMidi ?? fb.minMidi);
        this.maxMidi = Math.min(ABS_MAX_MIDI, tCfg?.maxMidi ?? fb.maxMidi);
        this.hpfHz = tCfg?.hpfHz ?? fb.hpfHz;
        const tabMidis = Array.isArray(tCfg?.stringsTabOrder) && tCfg.stringsTabOrder.length === 6
            ? tCfg.stringsTabOrder
            : fb.tabMidis;

        this.openStrings = tabMidis.map((m, idx) => ({
            tabIndex: idx,
            stringNumber: idx + 1,
            name: _midiToInfo(m).noteName,
            openMidi: m
        }));
    }

    setTuning(tuning) {
        const req = String(tuning || "standard").toLowerCase();
        const normalized = VALID_TUNINGS.has(req) ? req : "standard";
        if (normalized !== this.tuning) {
            this.tuning = normalized;
            this._applyTuningBounds();
            this.reset();
            this._buildBasisForSampleRate(this.sampleRate);
        }
        return this.tuning;
    }

    setSampleRate(sr) {
        if (sr && Math.abs(sr - this.sampleRate) > 1) {
            this.sampleRate = sr;
            this._buildBasisForSampleRate(sr);
        }
    }

    reloadProfile(newProfile) {
        if (!newProfile || !newProfile.templates || !newProfile.silenceProfile) return;
        this.profile = newProfile;
        this.stringProfiles = newProfile.stringProfiles || {};
        this.baseRmsGate = newProfile.silenceProfile.recommendedRmsGate || 0.0062;
        this.strumWindowMs = newProfile.dsp?.strumWindowMs || this.strumWindowMs;
        this.pluckFlatnessGate = newProfile.dsp?.pluckFlatnessGate || this.pluckFlatnessGate;
        this.lowBandRatioGate =
            newProfile.dsp?.lowBandRatioGate ??
            newProfile.dsp?.squeakLowBandRatioMin ??
            this.lowBandRatioGate;
        this.windowEdgeRatioGate = newProfile.dsp?.windowEdgeRatioGate || this.windowEdgeRatioGate;
        this._applyTuningBounds();
        this.setSensitivity(this.sensitivity);
        this.reset();
        this._buildBasisForSampleRate(this.sampleRate);
    }

    setSensitivity(level) {
        this.sensitivity = Math.max(0.05, Math.min(1.0, level));
        const scale = 3.2 - 2.8 * Math.pow(this.sensitivity, 0.75);
        this.rmsGate = Math.max(0.0028, this.baseRmsGate * Math.max(0.55, scale));
    }

    reset() {
        this.streakFrames.fill(0);
        this.activeHoldFrames.fill(0);
        this.lastNoteTriggerMs.fill(-1e9);
        this.prevCleanSpec.fill(0);
        this.prevKeyEnergy.fill(0);
        this.prevKeyDomHarm.fill(0);
        this.prev2KeyDomHarm.fill(0);
        this.currKeyDomHarm.fill(0);
        this.keyDomHarmJumped.fill(0);
        this.prevRms = 0;
        this.prevWinRms = 0;
        this.prevFlux = 0;
        this.strumBuffer.clear();
        this.strumMeta.clear();
        this.strumActive = false;
        this.strumStartMs = 0;
        this.strumLastAddedMs = 0;
        this._tunerSmoothFreq = 0;
        this.keyStringFeat.fill(null);
    }

    resetState() {
        this.reset();
    }

    _initFftTables() {
        const denom = WIN_SIZE - 1;
        let wPowSum = 0;
        for (let n = 0; n < WIN_SIZE; n++) {
            const phase = (2 * Math.PI * n) / denom;
            const wVal =
                0.35875 -
                0.48829 * Math.cos(phase) +
                0.14128 * Math.cos(2 * phase) -
                0.01168 * Math.cos(3 * phase);
            this.window[n] = wVal;
            wPowSum += wVal * wVal;
        }
        this.windowPowerNorm = wPowSum > 1e-9 ? wPowSum : WIN_SIZE;

        const bits = Math.round(Math.log2(FFT_SIZE));
        for (let i = 0; i < FFT_SIZE; i++) {
            let x = i;
            let r = 0;
            for (let b = 0; b < bits; b++) {
                r = (r << 1) | (x & 1);
                x >>= 1;
            }
            this.bitRev[i] = r;
        }

        this.twiddleCos = {};
        this.twiddleSin = {};
        for (let len = 2; len <= FFT_SIZE; len <<= 1) {
            const half = len >> 1;
            const cosArr = new Float32Array(half);
            const sinArr = new Float32Array(half);
            const ang = (-2 * Math.PI) / len;
            for (let k = 0; k < half; k++) {
                cosArr[k] = Math.cos(ang * k);
                sinArr[k] = Math.sin(ang * k);
            }
            this.twiddleCos[len] = cosArr;
            this.twiddleSin[len] = sinArr;
        }
    }

    _buildBasisForSampleRate(sr) {
        this.binHz = sr / FFT_SIZE;
        this.minBin = Math.max(2, Math.floor(this.hpfHz / this.binHz));
        const maxFreqHz = this.profile?.dsp?.maxFreqHz || 10500.0;
        this.maxBin = Math.min(HALF_FFT - 2, Math.floor(Math.min(maxFreqHz, sr * 0.46) / this.binHz));
        this.sfmMinBin = Math.max(this.minBin, Math.floor(120.0 / this.binHz));
        this.sfmMaxBin = Math.min(this.maxBin, Math.floor(5500.0 / this.binHz));
        this.lowBandMaxBin = Math.min(this.maxBin, Math.ceil(1200.0 / this.binHz));

        // Map calibrated 400 x 25 Hz room noise bands to exact FFT bins
        const sil = this.profile.silenceProfile || {};
        const bandHz = sil.bandHz || 25.0;
        const bands = sil.noiseBands || [];
        this.noisePerBin = new Float32Array(HALF_FFT + 1);
        for (let k = 0; k <= HALF_FFT; k++) {
            const hz = k * this.binHz;
            const bIdx = bands.length > 0 ? Math.min(bands.length - 1, Math.floor(hz / bandHz)) : -1;
            this.noisePerBin[k] = bIdx >= 0 ? bands[bIdx] : 0.02;
        }

        this.keyBasisBins = new Array(TOTAL_PITCHES);
        this.keyBasisWeights = new Array(TOTAL_PITCHES);
        this.keyHarmWindows = new Array(TOTAL_PITCHES);
        this.keyTemplates = new Array(TOTAL_PITCHES);
        this.keyInharmB = new Float32Array(TOTAL_PITCHES);

        const defaultWeights = [0.75, 0.48, 0.30, 0.18, 0.10, 0.06, 0.04, 0.03, 0.02, 0.015, 0.01, 0.008];

        for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
            const midi = ABS_MIN_MIDI + ki;
            const f0 = _midiToFreq(midi);
            const weights = this.profile.templates[String(midi)] || defaultWeights;
            const B = this.profile.inharmonicity?.[String(midi)] ?? 0.00008;
            this.keyTemplates[ki] = weights;
            this.keyInharmB[ki] = B;

            const binMap = new Map();
            const hWins = [];

            for (let h = 1; h <= NUM_HARMONICS; h++) {
                const wh = weights[h - 1] || 0;
                if (wh < 0.008 && h > 1) continue;
                const fh = h * f0 * Math.sqrt(1.0 + B * h * h);
                if (fh >= 10200.0 || fh >= sr * 0.45) continue;

                const kCenter = fh / this.binHz;
                let kLo;
                let kHi;
                if (fh < 140.0) {
                    // Tight ±1-bin cap in low bass prevents E2 (bin 14.06) and F2 (bin 14.90) h1 bleed
                    const kRound = Math.round(kCenter);
                    kLo = Math.max(this.minBin, kRound - 1);
                    kHi = Math.min(this.maxBin - 1, kRound + 1);
                } else {
                    // Asymmetric steel-string pluck-bend window: -26 cents .. +34 cents
                    kLo = Math.max(this.minBin, Math.floor((fh * Math.pow(2, -26 / 1200)) / this.binHz));
                    kHi = Math.min(this.maxBin - 1, Math.ceil((fh * Math.pow(2, 34 / 1200)) / this.binHz));
                }
                hWins.push({
                    hIdx: h - 1,
                    h,
                    wh,
                    kLo,
                    kHi: Math.max(kLo, kHi),
                    kCenter,
                    f0,
                    fh
                });

                if (wh < 0.008) continue;

                // Sharper lobe (sigma=1.15) below 350 Hz for bass semitone resolution; 1.25 above
                const sigma = fh < 350.0 ? 1.15 : 1.25;
                const gLo = Math.max(this.minBin, Math.round(kCenter) - 2);
                const gHi = Math.min(this.maxBin - 1, Math.round(kCenter) + 2);
                let lobeSum = 0;
                const lobe = [];
                for (let k = gLo; k <= gHi; k++) {
                    const g = Math.exp(-0.5 * Math.pow((k - kCenter) / sigma, 2));
                    lobe.push([k, g]);
                    lobeSum += g;
                }
                lobeSum = lobeSum || 1.0;
                for (const [k, g] of lobe) {
                    const val = wh * (g / lobeSum);
                    binMap.set(k, (binMap.get(k) || 0) + val);
                }
            }

            let colSum = 0;
            for (const v of binMap.values()) colSum += v;
            colSum = colSum || 1.0;

            const sortedEntries = Array.from(binMap.entries()).sort((a, b) => a[0] - b[0]);
            const bIdxArr = new Int32Array(sortedEntries.length);
            const bWgtArr = new Float32Array(sortedEntries.length);
            for (let i = 0; i < sortedEntries.length; i++) {
                bIdxArr[i] = sortedEntries[i][0];
                bWgtArr[i] = sortedEntries[i][1] / colSum;
            }

            this.keyBasisBins[ki] = bIdxArr;
            this.keyBasisWeights[ki] = bWgtArr;
            this.keyHarmWindows[ki] = hWins;
        }
    }

    _computeMagnitudeSpectrum(frame) {
        const real = this.fftReal;
        const imag = this.fftImag;
        const rev = this.bitRev;
        const win = this.window;

        real.fill(0);
        imag.fill(0);

        const nCopy = Math.min(WIN_SIZE, frame.length);
        for (let i = 0; i < nCopy; i++) {
            real[rev[i]] = frame[i] * win[i];
        }

        for (let len = 2; len <= FFT_SIZE; len <<= 1) {
            const half = len >> 1;
            const cosArr = this.twiddleCos[len];
            const sinArr = this.twiddleSin[len];

            for (let start = 0; start < FFT_SIZE; start += len) {
                for (let k = 0; k < half; k++) {
                    const idxA = start + k;
                    const idxB = idxA + half;
                    const br = real[idxB];
                    const bi = imag[idxB];
                    const wr = cosArr[k];
                    const wi = sinArr[k];

                    const tr = br * wr - bi * wi;
                    const ti = br * wi + bi * wr;

                    real[idxB] = real[idxA] - tr;
                    imag[idxB] = imag[idxA] - ti;
                    real[idxA] += tr;
                    imag[idxA] += ti;
                }
            }
        }

        const mag = this.magSpec;
        const maxB = this.maxBin + 2;
        for (let k = 0; k <= maxB; k++) {
            const r = real[k];
            const im = imag[k];
            mag[k] = Math.sqrt(r * r + im * im);
        }
    }

    _computeWindowedRms(frame) {
        const win = this.window;
        const nCopy = Math.min(WIN_SIZE, frame.length);
        let winSumSq = 0;
        for (let i = 0; i < nCopy; i++) {
            const xw = frame[i] * win[i];
            winSumSq += xw * xw;
        }
        return Math.sqrt(winSumSq / this.windowPowerNorm);
    }

    _localPeakProminence(clean, kPeak) {
        if (kPeak < this.minBin || kPeak > this.maxBin) return 0;
        let sum = 0;
        let cnt = 0;
        for (let off = 4; off <= 9; off++) {
            const kL = kPeak - off;
            const kR = kPeak + off;
            if (kL >= this.minBin) { sum += clean[kL]; cnt++; }
            if (kR <= this.maxBin) { sum += clean[kR]; cnt++; }
        }
        const floor = cnt > 0 ? (sum / cnt) : 1e-6;
        return clean[kPeak] / Math.max(floor, 1e-4);
    }

    _refinePeakFreq(clean, bestK) {
        if (bestK <= 1 || bestK >= this.maxBin) return bestK * this.binHz;
        const s0 = clean[bestK - 1];
        const s1 = clean[bestK];
        const s2 = clean[bestK + 1];
        const denom = s0 - 2 * s1 + s2;
        const delta = Math.abs(denom) > 1e-9 ? (0.5 * (s0 - s2)) / denom : 0;
        return (bestK + Math.max(-0.5, Math.min(0.5, delta))) * this.binHz;
    }

    /**
     * Inline Chromatic & 6-String Open-String Tuner estimator (supports weak-h1 E2/D2).
     */
    _estimateTuner(clean, isPeak, maxClean, activeNotes) {
        let bestFreq = 0;

        if (activeNotes.length === 1 && activeNotes[0].rawFreq > 0) {
            bestFreq = activeNotes[0].rawFreq;
        } else {
            const fundMaxBin = Math.min(this.maxBin, Math.ceil(900.0 / this.binHz));
            let bestScore = 0;
            let bestK = -1;
            for (let k = this.minBin; k <= fundMaxBin; k++) {
                if (!isPeak[k] || clean[k] < maxClean * 0.14) continue;
                const k2 = Math.min(this.maxBin, k * 2);
                const k3 = Math.min(this.maxBin, k * 3);
                const h2Support = Math.max(clean[k2 - 1] || 0, clean[k2] || 0, clean[k2 + 1] || 0);
                const h3Support = k3 <= this.maxBin
                    ? Math.max(clean[k3 - 1] || 0, clean[k3] || 0, clean[k3 + 1] || 0)
                    : 0;
                const score = clean[k] + 0.40 * h2Support + 0.25 * h3Support;
                if (score > bestScore) {
                    bestScore = score;
                    bestK = k;
                }
            }
            if (bestK > 1) {
                bestFreq = this._refinePeakFreq(clean, bestK);
            }
        }

        if (bestFreq < this.hpfHz || bestFreq > 1200.0) {
            this._tunerSmoothFreq = 0;
            return null;
        }

        if (this._tunerSmoothFreq > 0 && Math.abs(1200 * Math.log2(bestFreq / this._tunerSmoothFreq)) < 65) {
            bestFreq = this._tunerSmoothFreq * 0.35 + bestFreq * 0.65;
        }
        this._tunerSmoothFreq = bestFreq;

        const exactMidi = 69.0 + 12.0 * Math.log2(bestFreq / 440.0);
        const nearestMidi = Math.round(exactMidi);
        const targetFreq = _midiToFreq(nearestMidi);
        const centsOff = Math.round(1200.0 * Math.log2(bestFreq / targetFreq) * 10) / 10;
        const info = _midiToInfo(nearestMidi);

        let nearestOpen = null;
        let minAbsCents = Infinity;
        for (let i = 0; i < this.openStrings.length; i++) {
            const os = this.openStrings[i];
            const cFromOpen = 1200.0 * Math.log2(bestFreq / _midiToFreq(os.openMidi));
            if (Math.abs(cFromOpen) < minAbsCents) {
                minAbsCents = Math.abs(cFromOpen);
                nearestOpen = {
                    tabIndex: os.tabIndex,
                    stringNumber: os.stringNumber,
                    name: os.name,
                    openMidi: os.openMidi,
                    centsFromOpen: Math.round(cFromOpen * 10) / 10
                };
            }
        }

        const soloPos = activeNotes.length === 1 ? activeNotes[0] : null;
        return {
            name: info.noteName,
            pitchLetter: info.pitchLetter,
            octave: info.octave,
            midi: nearestMidi,
            targetFreq: Math.round(targetFreq * 100) / 100,
            measuredFreq: Math.round(bestFreq * 100) / 100,
            centsOff,
            inTune: Math.abs(centsOff) <= 6.0,
            nearestOpenString: nearestOpen,
            detectedString: soloPos && Number.isInteger(soloPos.detectedString) ? soloPos.detectedString : null,
            detectedFret: soloPos && Number.isInteger(soloPos.detectedFret) ? soloPos.detectedFret : null,
            stringLabel: soloPos && soloPos.stringLabel ? soloPos.stringLabel : null,
            stringConfidence: soloPos && typeof soloPos.stringConfidence === "number" ? soloPos.stringConfidence : null
        };
    }

    /**
     * Classifies which physical guitar (string, fret) produced a same-pitch MIDI note
     * across all 5 canonical adjacent-string unison pairs in Standard EADGBE tuning:
     *   - MIDI 45 (A2): A2·O (tab 4, f0) vs E2·f5 (tab 5, f5)
     *   - MIDI 50 (D3): D3·O (tab 3, f0) vs A2·f5 (tab 4, f5)
     *   - MIDI 55 (G3): G3·O (tab 2, f0) vs D3·f5 (tab 3, f5)
     *   - MIDI 59 (B3): B3·O (tab 1, f0) vs G3·f4 (tab 2, f4) [plain vs wound!]
     *   - MIDI 64 (E4): E4·O (tab 0, f0) vs B3·f5 (tab 1, f5)
     *
     * Uses weak-h1-immune normalization `pRef = max(p1, p2)` + log harmonic ratios
     * (`r2..r5`, `h3/h2`, `h4/h2`, `h5/h3`) + steady-state inharmonicity B.
     */
    _classifyStringPosition(midi, ki, st, clean, isPeak) {
        if (this.tuning !== "standard" || !this.stringProfiles) return null;
        const profEntry = this.stringProfiles[String(midi)];
        if (!profEntry || !Array.isArray(profEntry.positions) || profEntry.positions.length < 2) {
            return null;
        }
        const f0 = st && st.rawFreq > 0 ? st.rawFreq : _midiToFreq(midi);
        const p1 = st && st.hPeaks && st.hPeaks[1] > 0 ? st.hPeaks[1] : 0;
        const p2Init = st && st.hPeaks && st.hPeaks[2] > 0 ? st.hPeaks[2] : 0;
        const pRefInit = Math.max(p1, p2Init);
        if (f0 <= 0 || pRefInit < 3.0) return null;

        const loFactor = Math.pow(2.0, -28.0 / 1200.0);
        const hiFactor = Math.pow(2.0, 50.0 / 1200.0);
        const hPks = [0, p1, 0, 0, 0, 0];
        let bNum = 0;
        let bDen = 0;

        for (let h = 2; h <= 5; h++) {
            const fhNom = h * f0;
            if (fhNom >= 10200.0 || fhNom >= this.sampleRate * 0.45) continue;
            const kLo = Math.max(this.minBin, Math.floor((fhNom * loFactor) / this.binHz));
            const kHi = Math.min(this.maxBin - 1, Math.ceil((fhNom * hiFactor) / this.binHz));
            let bk = -1;
            let bp = 0;
            for (let k = kLo; k <= kHi; k++) {
                if (isPeak[k] && clean[k] > bp) {
                    bp = clean[k];
                    bk = k;
                }
            }
            hPks[h] = bp;
            if (bk > 1 && bp > pRefInit * 0.025) {
                const fhMeas = this._refinePeakFreq(clean, bk);
                const ratio = fhMeas / (h * f0);
                const bh = Math.max(0.0, Math.min(0.0012, (ratio * ratio - 1.0) / (h * h - 1.0)));
                const wb = bp * (h * h - 1.0);
                bNum += wb * bh;
                bDen += wb;
            }
        }

        const pRef = Math.max(hPks[1], hPks[2], 1e-6);
        const r2Now = hPks[2] / pRef;
        const r3Now = hPks[3] / pRef;
        const r4Now = hPks[4] / pRef;
        const r5Now = hPks[5] / pRef;
        const hasBNow = bDen > 0;
        const bNow = hasBNow ? Math.max(0.00003, Math.min(0.00090, bNum / bDen)) : 0.00012;

        let feat = this.keyStringFeat[ki];
        if (!feat || this.streakFrames[ki] <= 1) {
            feat = {
                r2: r2Now,
                r3: r3Now,
                r4: r4Now,
                r5: r5Now,
                b: 0,
                hasB: false,
                lastF0: f0,
                peakPRef: pRef,
                count: 1
            };
            this.keyStringFeat[ki] = feat;
        } else {
            if (pRef > feat.peakPRef) feat.peakPRef = pRef;
            // Freeze EMA after the steady calibration window (~12 frames / ~255 ms) or in deep decay tail,
            // so upper-partial decay over long 3-8 s steel sustain never drifts open strings toward fretted ones.
            const inDecayTail = feat.count >= 12 || (feat.count >= 6 && pRef < feat.peakPRef * 0.35);
            if (!inDecayTail) {
                const alpha = feat.count < 3 ? 0.48 : 0.30;
                const centsDrift = feat.lastF0 > 0
                    ? Math.abs(1200.0 * Math.log2(f0 / feat.lastF0))
                    : 99.0;
                feat.r2 = feat.r2 * (1 - alpha) + r2Now * alpha;
                feat.r3 = feat.r3 * (1 - alpha) + r3Now * alpha;
                feat.r4 = feat.r4 * (1 - alpha) + r4Now * alpha;
                feat.r5 = feat.r5 * (1 - alpha) + r5Now * alpha;
                feat.count++;
                if (hasBNow && feat.count >= 3 && centsDrift < 10.0) {
                    feat.b = feat.hasB ? (feat.b * (1 - alpha) + bNow * alpha) : bNow;
                    feat.hasB = true;
                }
                feat.lastF0 = f0;
            }
        }

        const eps = 0.015;
        const logR2 = Math.log(feat.r2 + eps);
        const logR3 = Math.log(feat.r3 + eps);
        const logR4 = Math.log(feat.r4 + eps);
        const logR5 = Math.log(feat.r5 + eps);
        const h3ToH2Log = Math.log((feat.r3 + eps) / (feat.r2 + eps));
        const h4ToH2Log = Math.log((feat.r4 + eps) / (feat.r2 + eps));
        const h5ToH3Log = Math.log((feat.r5 + eps) / (feat.r3 + eps));

        const positions = profEntry.positions;
        const openPos = positions.find((p) => p.fret === 0) || null;
        const fretPos = positions.find((p) => p.fret > 0) || null;
        const MAX_OPEN_SPAN = 0.85;

        let w2 = 1.6;
        let w3 = 2.4;
        let w4 = 2.2;
        let w5 = feat.r5 > 0.008 ? 1.4 : 0.3;
        let w32 = 2.0;
        let w42 = 1.8;
        let w53 = feat.r5 > 0.008 ? 1.0 : 0.2;

        if (openPos && fretPos) {
            const g2 = Math.abs((openPos.logR2 ?? 0) - (fretPos.logR2 ?? 0));
            const g3 = Math.abs((openPos.logR3 ?? 0) - (fretPos.logR3 ?? 0));
            const g4 = Math.abs((openPos.logR4 ?? 0) - (fretPos.logR4 ?? 0));
            const g32 = Math.abs((openPos.h3ToH2Log ?? 0) - (fretPos.h3ToH2Log ?? 0));
            const g42 = Math.abs((openPos.h4ToH2Log ?? 0) - (fretPos.h4ToH2Log ?? 0));
            w2 = g2 >= 0.35 ? 1.8 : 0.4;
            w3 = g3 >= 0.35 ? 2.4 : 0.6;
            w4 = g4 >= 0.35 ? 2.2 : 0.6;
            w32 = g32 >= 0.30 ? 2.0 : 0.7;
            w42 = g42 >= 0.35 ? 1.8 : 0.6;
        }

        const useB = Boolean(
            feat.hasB &&
            openPos &&
            fretPos &&
            typeof openPos.inharmonicityB === "number" &&
            typeof fretPos.inharmonicityB === "number" &&
            Math.abs(openPos.inharmonicityB - fretPos.inharmonicityB) > 0.00005
        );

        let bestPos = null;
        let bestDist = Infinity;
        let secondDist = Infinity;

        for (let i = 0; i < positions.length; i++) {
            const pos = positions[i];
            const posR2 = pos.logR2 ?? Math.log((pos.r2 ?? 0.5) + eps);
            const posR3 = pos.logR3 ?? Math.log((pos.r3 ?? 0.25) + eps);
            const posR4 = pos.logR4 ?? Math.log((pos.r4 ?? 0.12) + eps);
            const posR5 = pos.logR5 ?? Math.log((pos.r5 ?? 0.06) + eps);
            const pos32 = pos.h3ToH2Log ?? (posR3 - posR2);
            const pos42 = pos.h4ToH2Log ?? (posR4 - posR2);
            const pos53 = pos.h5ToH3Log ?? (posR5 - posR3);

            const asymDelta = (val, posVal, openVal, fretVal, isOpen, isFret) => {
                if (openPos && fretPos && openVal > fretVal + 0.30) {
                    if (isOpen) return Math.min(0, val - Math.min(openVal, fretVal + MAX_OPEN_SPAN));
                    if (isFret) return Math.max(0, val - fretVal);
                }
                return val - posVal;
            };

            const isOpen = pos === openPos;
            const isFret = pos === fretPos;
            const d2 = asymDelta(logR2, posR2, openPos?.logR2 ?? posR2, fretPos?.logR2 ?? posR2, isOpen, isFret);
            const d3 = asymDelta(logR3, posR3, openPos?.logR3 ?? posR3, fretPos?.logR3 ?? posR3, isOpen, isFret);
            const d4 = asymDelta(logR4, posR4, openPos?.logR4 ?? posR4, fretPos?.logR4 ?? posR4, isOpen, isFret);
            const d5 = asymDelta(logR5, posR5, openPos?.logR5 ?? posR5, fretPos?.logR5 ?? posR5, isOpen, isFret);
            const d32 = h3ToH2Log - pos32;
            const d42 = h4ToH2Log - pos42;
            const d53 = h5ToH3Log - pos53;

            let dist =
                w2 * d2 * d2 +
                w3 * d3 * d3 +
                w4 * d4 * d4 +
                w5 * d5 * d5 +
                w32 * d32 * d32 +
                w42 * d42 * d42 +
                w53 * d53 * d53;

            if (useB && typeof pos.inharmonicityB === "number") {
                const db = (feat.b - pos.inharmonicityB) / 0.00010;
                dist += Math.min(3.0, 1.1 * db * db);
            }

            if (dist < bestDist) {
                secondDist = bestDist;
                bestDist = dist;
                bestPos = pos;
            } else if (dist < secondDist) {
                secondDist = dist;
            }
        }

        if (!bestPos) return null;
        const margin = Math.max(0, secondDist - bestDist);
        const confidence = Math.round((1.0 / (1.0 + Math.exp(-margin * 1.15))) * 1000) / 1000;
        return {
            detectedString: bestPos.string,
            detectedFret: bestPos.fret,
            stringLabel: bestPos.label || null,
            stringConfidence: confidence,
            stringCalibrated: Boolean(profEntry.calibrated)
        };
    }

    _makeNoteObject(midi, rel, cents, rawFreq, isNewNoteOn, stringPos = null) {
        const info = _midiToInfo(midi);
        const freq = rawFreq > 0
            ? Math.round(rawFreq * 10) / 10
            : Math.round(_midiToFreq(midi + cents / 100) * 10) / 10;
        return {
            midi,
            noteName: info.noteName,
            pitchLetter: info.pitchLetter,
            octave: info.octave,
            frequency: freq,
            rawFreq: rawFreq || freq,
            cents: Math.round(cents * 10) / 10,
            confidence: Math.min(100, Math.round(rel * 100)),
            isNewNoteOn,
            detectedString: stringPos ? stringPos.detectedString : null,
            detectedFret: stringPos ? stringPos.detectedFret : null,
            stringLabel: stringPos ? stringPos.stringLabel : null,
            stringConfidence: stringPos ? stringPos.stringConfidence : null,
            stringCalibrated: stringPos ? Boolean(stringPos.stringCalibrated) : false,
            onsetDelayMs: 0
        };
    }

    _emptyResult(rms, opts = {}) {
        const flushedOnsets = opts.flushedOnsets || [];
        const onsetMidis = flushedOnsets.map((n) => n.midi);
        const activeNotes = flushedOnsets.length > 0 ? flushedOnsets : [];
        const activeMidis = activeNotes.map((n) => n.midi);
        const primary = activeNotes.length > 0 ? activeNotes[0] : null;
        const onsetDelayMs = flushedOnsets.length > 0
            ? flushedOnsets.reduce((mx, n) => Math.max(mx, n.onsetDelayMs || 0), 0)
            : 0;
        return {
            silence: activeNotes.length === 0 && Boolean(opts.silence),
            unpitched: Boolean(opts.unpitched),
            stabilizing: Boolean(opts.stabilizing),
            rms,
            midi: primary ? primary.midi : null,
            noteName: primary ? primary.noteName : null,
            pitchLetter: primary ? primary.pitchLetter : null,
            octave: primary ? primary.octave : null,
            frequency: primary ? primary.frequency : null,
            cents: primary ? primary.cents : 0,
            confidence: primary ? primary.confidence : 0,
            chordLabel: activeNotes.length > 0 ? activeNotes.map((n) => n.noteName).join("+") : null,
            isNewNoteOn: flushedOnsets.length > 0,
            onsetDelayMs,
            activeNotes,
            onsetNotes: flushedOnsets,
            activeMidis,
            onsetMidis,
            detectedChord: identifyGuitarChord(activeMidis),
            dominantFreq: opts.tunerNote ? opts.tunerNote.measuredFreq : (primary ? primary.frequency : null),
            dominantMidi: opts.tunerNote ? opts.tunerNote.midi : (primary ? primary.midi : null),
            centsOff: opts.tunerNote ? opts.tunerNote.centsOff : null,
            tunerNote: opts.tunerNote || null,
            strumPending: Boolean(opts.strumPending),
            debug: opts.debug || { tuning: this.tuning }
        };
    }

    _flushStrumBuffer(now, frameMidiSet, expectedMidis, earlyExpected = false) {
        let kept = [];
        for (const [m, noteObj] of this.strumBuffer.entries()) {
            const meta = this.strumMeta.get(m) || { lastSeenMs: now, seenFrames: 1, peakAct: 0 };
            const isExp = Boolean(expectedMidis && expectedMidis.has(m));
            const stillAlive = frameMidiSet.has(m);
            const sustained = meta.seenFrames >= 4;
            if (earlyExpected) {
                if (isExp || (stillAlive && meta.seenFrames >= 3)) {
                    kept.push(noteObj);
                }
            } else if (isExp || stillAlive || sustained) {
                kept.push(noteObj);
            }
        }
        if (kept.length === 0 && this.strumBuffer.size > 0) {
            let bestMidi = null;
            let bestFrames = -1;
            let bestAct = -1;
            for (const [m, meta] of this.strumMeta.entries()) {
                if (meta.seenFrames > bestFrames || (meta.seenFrames === bestFrames && meta.peakAct > bestAct)) {
                    bestFrames = meta.seenFrames;
                    bestAct = meta.peakAct;
                    bestMidi = m;
                }
            }
            if (bestMidi !== null && bestFrames >= 3 && this.strumBuffer.has(bestMidi)) {
                kept = [this.strumBuffer.get(bestMidi)];
            }
        }
        const rawDelayMs = (Number.isFinite(now) && Number.isFinite(this.strumStartMs))
            ? Math.round(now - this.strumStartMs)
            : 0;
        const flushDelayMs = Math.max(0, Math.min(160, rawDelayMs));
        kept = kept.sort((a, b) => a.midi - b.midi).slice(0, this.maxVoices);
        for (let i = 0; i < kept.length; i++) {
            kept[i].onsetDelayMs = flushDelayMs;
        }
        this.strumBuffer.clear();
        this.strumMeta.clear();
        this.strumActive = false;
        return kept;
    }

    /**
     * Detect single notes, double-stops, staggered 4/5/6-string strums, and live tuner pitch
     * from a 4096-sample audio frame.
     *
     * @param {Float32Array|number[]} frame - 4096 time-domain audio samples
     * @param {Object} context - Optional { rms, expectedMidis, isChordExpected, sensitivity, nowMs }
     */
    detect(frame, context = {}) {
        if (typeof context.sensitivity === "number" && Math.abs(context.sensitivity - this.sensitivity) > 0.005) {
            this.setSensitivity(context.sensitivity);
        }

        const now = typeof context.nowMs === "number" ? context.nowMs : _nowMsFallback();

        let rms = context.rms;
        if (typeof rms !== "number") {
            let sum = 0;
            for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
            rms = frame.length > 0 ? Math.sqrt(sum / frame.length) : 0;
        }
        const winRms = this._computeWindowedRms(frame);

        const expectedMidis =
            Array.isArray(context.expectedMidis) && context.expectedMidis.length > 0
                ? new Set(context.expectedMidis)
                : null;
        const isChordExpected =
            typeof context.isChordExpected === "boolean"
                ? context.isChordExpected
                : Boolean(expectedMidis && expectedMidis.size >= 2);

        // Stage 1a: Dual Silence / Window-Centered RMS Noise Gate
        if (rms < this.rmsGate || winRms < this.rmsGate * 0.90) {
            this.prevRms = rms * 0.5;
            this.prevWinRms = winRms * 0.5;
            this._tunerSmoothFreq = 0;
            for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
                this.streakFrames[ki] = 0;
                this.keyDomHarmJumped[ki] = 0;
                this.prev2KeyDomHarm[ki] = this.prevKeyDomHarm[ki] * 0.4;
                this.prevKeyDomHarm[ki] *= 0.4;
                if (this.activeHoldFrames[ki] > 0) this.activeHoldFrames[ki]--;
                this.prevKeyEnergy[ki] *= 0.4;
            }
            let flushedOnsets = [];
            if (this.strumActive && this.strumBuffer.size > 0) {
                flushedOnsets = this._flushStrumBuffer(now, new Set(), expectedMidis, false);
            }
            return this._emptyResult(rms, {
                silence: flushedOnsets.length === 0,
                flushedOnsets,
                debug: { tuning: this.tuning, gatedByRms: true, winRms }
            });
        }

        // Stage 1b: Right-Edge Attack Transient Gate (winRms / rawRMS >= 0.70)
        if (winRms < rms * this.windowEdgeRatioGate) {
            this.prevRms = rms;
            this.prevWinRms = winRms;
            const heldNotes = [];
            const startKiEdge = this.minMidi - ABS_MIN_MIDI;
            const endKiEdge = this.maxMidi - ABS_MIN_MIDI;
            for (let ki = startKiEdge; ki <= endKiEdge; ki++) {
                if (this.activeHoldFrames[ki] > 0) {
                    heldNotes.push(this._makeNoteObject(ABS_MIN_MIDI + ki, 0.62, 0, 0, false));
                }
            }
            if (heldNotes.length > 0) {
                const activeMidis = heldNotes.map((n) => n.midi);
                const primary = heldNotes[0];
                const detectedChord = identifyGuitarChord(activeMidis);
                return {
                    silence: false,
                    unpitched: false,
                    stabilizing: false,
                    rms,
                    frequency: primary.frequency,
                    midi: primary.midi,
                    noteName: primary.noteName,
                    chordLabel: detectedChord || heldNotes.map((n) => n.noteName).join("+"),
                    pitchLetter: primary.pitchLetter,
                    octave: primary.octave,
                    cents: primary.cents,
                    confidence: primary.confidence,
                    isNewNoteOn: false,
                    onsetDelayMs: 0,
                    activeNotes: heldNotes,
                    onsetNotes: [],
                    activeMidis,
                    onsetMidis: [],
                    detectedChord,
                    dominantFreq: primary.frequency,
                    dominantMidi: primary.midi,
                    centsOff: primary.cents,
                    tunerNote: null,
                    strumPending: this.strumActive,
                    debug: { tuning: this.tuning, gatedByRightEdge: true, winRms, rawRms: rms }
                };
            }
            return this._emptyResult(rms, {
                unpitched: true,
                stabilizing: true,
                strumPending: this.strumActive,
                debug: { tuning: this.tuning, gatedByRightEdge: true, winRms, rawRms: rms }
            });
        }

        // Stage 2: Windowed 8192-pt Blackman-Harris FFT + Room Noise Subtraction
        this._computeMagnitudeSpectrum(frame);
        const mag = this.magSpec;
        const clean = this.cleanSpec;
        const prevClean = this.prevCleanSpec;
        const noise = this.noisePerBin;
        const overSub = 1.75 * (this.rmsGate / (this.baseRmsGate || 0.0062));

        let maxClean = 0;
        let spectralFlux = 0;
        let totalCleanEnergy = 0;
        let lowBandEnergy = 0;
        clean.fill(0, 0, this.minBin);

        for (let k = this.minBin; k <= this.maxBin + 1; k++) {
            const c = Math.max(0, mag[k] - overSub * noise[k]);
            clean[k] = c;
            if (c > maxClean) maxClean = c;
            const c2 = c * c;
            totalCleanEnergy += c2;
            if (k <= this.lowBandMaxBin) lowBandEnergy += c2;
            const diff = c - prevClean[k];
            if (diff > 0) spectralFlux += diff;
            prevClean[k] = c;
        }

        const minCleanFloor = Math.max(0.18, this.rmsGate * 72.0);
        if (maxClean <= minCleanFloor) {
            this.prevRms = rms;
            this.prevWinRms = winRms;
            return this._emptyResult(rms, {
                silence: true,
                strumPending: this.strumActive,
                debug: { tuning: this.tuning, maxClean, minCleanFloor }
            });
        }

        // Stage 3: Dual Pick-Click / Chuck (SFM + HNR) & 2-5 kHz Finger-Squeak (Low-Band Ratio) Gate
        let logSum = 0;
        let linSum = 0;
        const sfmCount = Math.max(1, this.sfmMaxBin - this.sfmMinBin + 1);
        for (let k = this.sfmMinBin; k <= this.sfmMaxBin; k++) {
            const val = clean[k] + 1e-6;
            logSum += Math.log(val);
            linSum += val;
        }
        const spectralFlatness = linSum > 1e-6 ? Math.exp(logSum / sfmCount) / (linSum / sfmCount) : 1.0;

        const peakOnly = this.peakOnlySpec;
        const isPeak = this.isLocalPeak;
        peakOnly.fill(0, 0, this.maxBin + 2);
        isPeak.fill(0, 0, this.maxBin + 2);
        const minPeakMag = maxClean * 0.014;

        let peakEnergy = 0;
        for (let k = this.minBin; k <= this.maxBin; k++) {
            const ck = clean[k];
            if (ck > minPeakMag && ck >= clean[k - 1] && ck >= clean[k + 1]) {
                isPeak[k] = 1;
                if (ck > peakOnly[k]) peakOnly[k] = ck;
                if (clean[k - 1] > peakOnly[k - 1]) peakOnly[k - 1] = clean[k - 1];
                if (clean[k + 1] > peakOnly[k + 1]) peakOnly[k + 1] = clean[k + 1];
            }
        }
        for (let k = this.minBin; k <= this.maxBin; k++) {
            const pk = peakOnly[k];
            if (pk > 0) peakEnergy += pk * pk;
        }

        const peakEnergyRatio = peakEnergy / (totalCleanEnergy + 1e-9);
        const lowBandRatio = lowBandEnergy / (totalCleanEnergy + 1e-9);
        const hnrDb = 10.0 * Math.log10((peakEnergy + 1e-9) / Math.max(1e-9, totalCleanEnergy - peakEnergy + 1e-9));

        const isPluckTransient = spectralFlatness > this.pluckFlatnessGate && peakEnergyRatio < 0.22;
        const isFingerSqueak = lowBandRatio < this.lowBandRatioGate;

        if (isPluckTransient || isFingerSqueak) {
            this.prevRms = rms;
            this.prevWinRms = winRms;
            this.prevFlux = spectralFlux;
            return this._emptyResult(rms, {
                unpitched: true,
                strumPending: this.strumActive,
                debug: {
                    tuning: this.tuning,
                    spectralFlatness: Math.round(spectralFlatness * 1000) / 1000,
                    hnrDb: Math.round(hnrDb * 10) / 10,
                    peakEnergyRatio: Math.round(peakEnergyRatio * 1000) / 1000,
                    lowBandRatio: Math.round(lowBandRatio * 1000) / 1000,
                    isPluckTransient,
                    isFingerSqueak
                }
            });
        }

        // Stage 4: Physical Acoustic Candidate Pitch Gating (Weak-h1 Bass Odd-Harmonic Prominence + Treble h1)
        const candidates = [];
        const keyStats = new Array(TOTAL_PITCHES);
        const candMidiSet = new Set();
        const currKeyDomHarm = this.currKeyDomHarm;
        currKeyDomHarm.fill(0);

        const startKi = this.minMidi - ABS_MIN_MIDI;
        const endKi = this.maxMidi - ABS_MIN_MIDI;

        for (let ki = startKi; ki <= endKi; ki++) {
            const midi = ABS_MIN_MIDI + ki;
            const hWins = this.keyHarmWindows[ki];
            if (!hWins || hWins.length === 0) continue;

            const B = this.keyInharmB[ki];
            let matchedWeight = 0;
            let totalSigWeight = 0;
            let hasH1Peak = false;
            let hasH7Prominent = false;
            let oddProminentCount = 0;
            let maxKeyPeak = 0;
            let centsEst = 0;
            let rawFreq = 0;
            let bestK1 = -1;
            let bestK2 = -1;
            let bestK3 = -1;
            const hPeaks = new Float32Array(NUM_HARMONICS + 1);
            const hPeakBins = new Int32Array(NUM_HARMONICS + 1);
            hPeakBins.fill(-1);

            for (let w = 0; w < hWins.length; w++) {
                const hw = hWins[w];
                const { hIdx, h, wh, kLo, kHi } = hw;
                if (wh >= 0.06) totalSigWeight += wh;

                let bestPk = 0;
                let bestK = -1;
                for (let k = kLo; k <= kHi; k++) {
                    if (isPeak[k] && clean[k] > bestPk) {
                        bestPk = clean[k];
                        bestK = k;
                    }
                }

                hPeaks[h] = bestPk;
                hPeakBins[h] = bestK;

                if (bestPk > maxClean * 0.020) {
                    if (wh >= 0.06) matchedWeight += wh;
                    if (bestPk > maxKeyPeak) maxKeyPeak = bestPk;

                    if (h === 1) {
                        hasH1Peak = true;
                        bestK1 = bestK;
                    } else if (h === 2) {
                        bestK2 = bestK;
                    } else if (h === 3) {
                        bestK3 = bestK;
                    }

                    // Odd-harmonic prominence check for weak-h1 bass (h1, h3, h5, h7)
                    if (midi <= 51 && (h === 1 || h === 3 || h === 5 || h === 7) && bestPk > maxClean * 0.025) {
                        const prom = this._localPeakProminence(clean, bestK);
                        if (prom >= 2.6) {
                            oddProminentCount++;
                            if (h === 7) hasH7Prominent = true;
                        }
                    }
                }
            }

            // Dominant harmonic energy tracker for 2-frame onset jump detection (h1 for >=52, max(h1,h2) for weak-h1 bass)
            currKeyDomHarm[ki] = midi >= 52 ? hPeaks[1] : Math.max(hPeaks[1], hPeaks[2]);
            const completeness = matchedWeight / (totalSigWeight || 1.0);

            if (midi >= 52) {
                // E3..G5 sit near/above top-plate T(1,1): fundamental h1 is always physically present
                if (!hasH1Peak || hPeaks[1] < maxClean * 0.022) continue;
                const minComp = midi >= 72 ? 0.42 : 0.46;
                if (completeness < minComp) continue;
            } else {
                // Wound bass D2..D#3 (MIDI 38..51): weak/missing h1 permitted via odd-harmonic prominence
                const bassValid =
                    (hasH1Peak && completeness >= 0.44) ||
                    (oddProminentCount >= 2 && hPeaks[2] > maxClean * 0.035 && completeness >= 0.46) ||
                    (oddProminentCount >= 1 && hasH7Prominent && hPeaks[2] > maxClean * 0.045 && hPeaks[4] > maxClean * 0.030 && completeness >= 0.50);
                if (!bassValid) continue;
            }

            // Sub-cent fundamental frequency refinement (weak-h1 safe via h2/2 or h3/3 fallback on bass)
            const f0Ideal = _midiToFreq(midi);
            if (bestK1 > 1 && (midi >= 52 || hPeaks[1] >= hPeaks[2] * 0.35)) {
                rawFreq = this._refinePeakFreq(clean, bestK1);
            } else if (bestK2 > 1) {
                rawFreq = this._refinePeakFreq(clean, bestK2) / (2.0 * Math.sqrt(1.0 + 4.0 * B));
            } else if (bestK3 > 1) {
                rawFreq = this._refinePeakFreq(clean, bestK3) / (3.0 * Math.sqrt(1.0 + 9.0 * B));
            } else {
                rawFreq = f0Ideal;
            }
            centsEst = 1200.0 * Math.log2(Math.max(1e-3, rawFreq) / f0Ideal);

            candidates.push(ki);
            candMidiSet.add(midi);
            keyStats[ki] = {
                completeness,
                hasH1: hasH1Peak,
                hasH7: hasH7Prominent,
                oddPeaks: oddProminentCount,
                hPeaks,
                hPeakBins,
                maxPk: maxKeyPeak,
                rawFreq,
                cents: Math.max(-50, Math.min(50, centsEst))
            };
        }

        // Sub-octave major-triad ghost guard for weak-h1 bass (MIDI 38..51)
        const filteredCandidates = [];
        for (let i = 0; i < candidates.length; i++) {
            const ki = candidates[i];
            const midi = ABS_MIN_MIDI + ki;
            const st = keyStats[ki];
            if (
                midi <= 51 &&
                !st.hasH1 &&
                !st.hasH7 &&
                !(expectedMidis && expectedMidis.has(midi)) &&
                candMidiSet.has(midi + 12) &&
                candMidiSet.has(midi + 16) &&
                candMidiSet.has(midi + 19)
            ) {
                continue;
            }
            filteredCandidates.push(ki);
        }

        if (filteredCandidates.length === 0) {
            for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
                this.prev2KeyDomHarm[ki] = this.prevKeyDomHarm[ki];
                this.prevKeyDomHarm[ki] = currKeyDomHarm[ki];
            }
            this.prevRms = rms;
            this.prevWinRms = winRms;
            this.prevFlux = spectralFlux;
            const tunerNote = this._estimateTuner(clean, isPeak, maxClean, []);
            return this._emptyResult(rms, {
                unpitched: true,
                tunerNote,
                strumPending: this.strumActive,
                debug: {
                    tuning: this.tuning,
                    spectralFlatness: Math.round(spectralFlatness * 1000) / 1000,
                    hnrDb: Math.round(hnrDb * 10) / 10,
                    lowBandRatio: Math.round(lowBandRatio * 1000) / 1000,
                    rawCandidateMidis: []
                }
            });
        }

        // Stage 5: 12-Harmonic Steel KL-Divergence NMF (24 iterations)
        const numCands = filteredCandidates.length;
        const acts = new Float32Array(TOTAL_PITCHES);
        for (let i = 0; i < numCands; i++) {
            const ki = filteredCandidates[i];
            const midi = ABS_MIN_MIDI + ki;
            acts[ki] = expectedMidis && expectedMidis.has(midi) ? 1.55 : 1.0;
        }

        const vHat = this.vHat;
        const eps = 1e-9;

        for (let iter = 0; iter < 24; iter++) {
            vHat.fill(0, this.minBin, this.maxBin + 2);

            for (let i = 0; i < numCands; i++) {
                const ki = filteredCandidates[i];
                const ak = acts[ki];
                if (ak < 1e-6) continue;
                const bins = this.keyBasisBins[ki];
                const wgts = this.keyBasisWeights[ki];
                for (let j = 0; j < bins.length; j++) {
                    vHat[bins[j]] += wgts[j] * ak;
                }
            }

            for (let i = 0; i < numCands; i++) {
                const ki = filteredCandidates[i];
                const ak = acts[ki];
                if (ak < 1e-6) continue;
                const bins = this.keyBasisBins[ki];
                const wgts = this.keyBasisWeights[ki];
                let gradPos = 0;
                for (let j = 0; j < bins.length; j++) {
                    const k = bins[j];
                    const vk = peakOnly[k];
                    if (vk > 0) {
                        gradPos += wgts[j] * (vk / (vHat[k] + eps));
                    }
                }
                const nextAct = ak * (gradPos / 1.030);
                acts[ki] = nextAct < maxClean * 0.008 ? 0 : nextAct;
            }
        }

        // Polyphony-resilient reference scaling (prevents dreadnought A0/T(1,1) bass boom from masking B3/E4)
        let a1 = 0;
        let a2 = 0;
        let a3 = 0;
        for (let i = 0; i < numCands; i++) {
            const a = acts[filteredCandidates[i]];
            if (a > a1) {
                a3 = a2;
                a2 = a1;
                a1 = a;
            } else if (a > a2) {
                a3 = a2;
                a2 = a;
            } else if (a > a3) {
                a3 = a;
            }
        }

        if (a1 <= 0) {
            for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
                this.prev2KeyDomHarm[ki] = this.prevKeyDomHarm[ki];
                this.prevKeyDomHarm[ki] = currKeyDomHarm[ki];
            }
            this.prevRms = rms;
            this.prevWinRms = winRms;
            this.prevFlux = spectralFlux;
            return this._emptyResult(rms, { unpitched: true, debug: { tuning: this.tuning } });
        }

        let refAct = a1;
        if (a3 >= a1 * 0.20) {
            refAct = Math.min(a1, a3 * 1.85);
        } else if (a2 >= a1 * 0.24) {
            refAct = Math.min(a1, a2 * 1.45);
        }

        // Determine polyphonic chord context: independent non-harmonic voices above lowest strong bass
        let strongPolyCount = 0;
        let lowestStrongMidi = 999;
        for (let i = 0; i < numCands; i++) {
            const ki = filteredCandidates[i];
            const act = acts[ki];
            if (act >= refAct * 0.42) strongPolyCount++;
            if (act >= refAct * 0.24) {
                const m = ABS_MIN_MIDI + ki;
                if (m < lowestStrongMidi) lowestStrongMidi = m;
            }
        }

        let nonHarmonicStrongVoices = 0;
        if (lowestStrongMidi < 999) {
            const lowPc = lowestStrongMidi % 12;
            const seenNonHarmPc = new Set();
            for (let i = 0; i < numCands; i++) {
                const ki = filteredCandidates[i];
                if (acts[ki] < refAct * 0.24) continue;
                const m = ABS_MIN_MIDI + ki;
                const iv = ((m % 12) - lowPc + 12) % 12;
                if (iv !== 0 && iv !== 7) {
                    seenNonHarmPc.add(iv);
                }
            }
            // Count root + distinct non-octave/fifth pitch classes
            nonHarmonicStrongVoices = 1 + seenNonHarmPc.size;
        }
        const inPolyChordContext = nonHarmonicStrongVoices >= 2 || isChordExpected;

        // Post-NMF Symmetric Semitone Skirt Guard & Polyphonic-Context-Aware Multi-Octave Verifier
        const lowerVHat = this.lowerVHat;
        lowerVHat.fill(0, this.minBin, this.maxBin + 2);

        const frameAccepted = [];
        const acceptedMidis = [];
        const acceptedMidiSet = new Set();
        const acceptedActs = {};

        for (let i = 0; i < numCands; i++) {
            const ki = filteredCandidates[i];
            const act = acts[ki];
            if (act < refAct * 0.10) continue;

            const midi = ABS_MIN_MIDI + ki;
            const rel = act / refAct;
            const st = keyStats[ki];
            const isExpected = Boolean(expectedMidis && expectedMidis.has(midi));

            // Symmetric adjacent-semitone skirt guard (both ki-1 and ki+1)
            if (!isExpected) {
                const lowerAdj = ki > 0 ? acts[ki - 1] : 0;
                const upperAdj = ki + 1 < TOTAL_PITCHES ? acts[ki + 1] : 0;
                const adjMax = lowerAdj > upperAdj ? lowerAdj : upperAdj;
                if (adjMax > 0 && act < adjMax * 0.28) continue;
            }

            // Cumulative lower-voice template-residual excess at candidate's h1 & h2
            const k1Bin = st.hPeakBins[1];
            const k2Bin = st.hPeakBins[2];
            let predH1 = 0;
            if (k1Bin > 1 && k1Bin < this.maxBin) {
                predH1 = Math.max(lowerVHat[k1Bin - 1], lowerVHat[k1Bin], lowerVHat[k1Bin + 1]);
            }
            let predH2 = 0;
            if (k2Bin > 1 && k2Bin < this.maxBin) {
                predH2 = Math.max(lowerVHat[k2Bin - 1], lowerVHat[k2Bin], lowerVHat[k2Bin + 1]);
            }
            const rho1 = predH1 > 1e-4 ? (st.hPeaks[1] / predH1) : 99.0;
            const rho2 = predH2 > 1e-4 ? (st.hPeaks[2] / predH2) : 99.0;

            let isOvertoneArtifact = false;
            for (let mIdx = 0; mIdx < acceptedMidis.length; mIdx++) {
                const lowMidi = acceptedMidis[mIdx];
                const diff = midi - lowMidi;
                const lowKi = lowMidi - ABS_MIN_MIDI;
                const lowStats = keyStats[lowKi];
                const lowAct = acceptedActs[lowMidi];
                const lowTmpl = this.keyTemplates[lowKi];

                if (diff === 12) {
                    if (inPolyChordContext) {
                        // Polyphonic guitar chord: preserve real octave doubles (E2+E3+E4, B2+B3, G2+G3+G4, F2+F3+F4, D3+D4, A2+A3, C3+C4)
                        if (isExpected) {
                            if (act < lowAct * 0.09 && rho1 < 1.15 && rho2 < 1.35) {
                                isOvertoneArtifact = true;
                                break;
                            }
                        } else {
                            const hasResidualProof = rho1 >= 1.58 || rho2 >= 1.78;
                            const hasStrongAct = act >= refAct * 0.18 && st.completeness >= 0.58;
                            if (!hasResidualProof && !hasStrongAct) {
                                isOvertoneArtifact = true;
                                break;
                            }
                        }
                    } else {
                        // Solo / monophonic context: strict overtone rejection
                        const lowH1 = lowStats.hPeaks[1] || 1e-6;
                        const lowH2 = lowStats.hPeaks[2] || 0;
                        const lowH3 = lowStats.hPeaks[3] || 0;
                        const highH2Pk = st.hPeaks[2] || 0;
                        if (lowMidi <= 51) {
                            const expEo = Math.max(0.65, (lowTmpl[1] || 0.55) / Math.max(0.08, lowTmpl[2] || 0.35));
                            const eoExcess = (lowH2 / Math.max(lowH3, 1e-6)) / expEo;
                            if (isExpected) {
                                if (act < lowAct * 0.16 && eoExcess < 1.35 && rho2 < 1.60) {
                                    isOvertoneArtifact = true;
                                    break;
                                }
                            } else {
                                const passBassOct =
                                    (eoExcess >= 1.75 && rho2 >= 1.85 && act >= lowAct * 0.30) ||
                                    (act >= lowAct * 0.72 && rho2 >= 1.55);
                                if (!passBassOct) {
                                    isOvertoneArtifact = true;
                                    break;
                                }
                            }
                        } else {
                            const expH2 = Math.max(0.24, (lowTmpl[1] || 0.35) / Math.max(0.12, lowTmpl[0] || 0.75));
                            const octExcess = (lowH2 / lowH1) / expH2;
                            const expH4 = Math.max(0.03, (lowTmpl[3] || 0.10) / Math.max(0.12, lowTmpl[0] || 0.75));
                            const h4Excess = (highH2Pk / lowH1) / expH4;
                            if (isExpected) {
                                if (act < lowAct * 0.14 && octExcess < 1.15 && h4Excess < 2.2) {
                                    isOvertoneArtifact = true;
                                    break;
                                }
                            } else {
                                const strongIndep = act >= lowAct * 0.72 && (highH2Pk > lowH1 * 0.08 || octExcess >= 1.55);
                                const clearH2 = act >= lowAct * 0.34 && octExcess >= 1.48 && (highH2Pk > lowH3 * 0.90 || h4Excess >= 2.6);
                                const clearH4 = act >= lowAct * 0.18 && h4Excess >= 3.2 && highH2Pk > maxClean * 0.035 && highH2Pk > lowH3 * 0.90;
                                if (!strongIndep && !clearH2 && !clearH4) {
                                    isOvertoneArtifact = true;
                                    break;
                                }
                            }
                        }
                    }
                } else if (diff === 19 || diff === 24) {
                    // Chain-consistent rule: if diff === 24 (e.g. E2->E4) and intermediate octave (E3) is accepted,
                    // defer to the E3->E4 (+12) check & cumulative lowerVHat residual instead of killing E4 against E2!
                    if (diff === 24 && acceptedMidiSet.has(lowMidi + 12)) {
                        continue;
                    }
                    if (inPolyChordContext) {
                        if (isExpected) {
                            if (act < refAct * 0.10 && rho1 < 1.15 && rho2 < 1.35) {
                                isOvertoneArtifact = true;
                                break;
                            }
                        } else {
                            const passPolyHarm =
                                rho1 >= 1.48 ||
                                rho2 >= 1.70 ||
                                (act >= refAct * 0.20 && st.completeness >= 0.62);
                            if (!passPolyHarm) {
                                isOvertoneArtifact = true;
                                break;
                            }
                        }
                    } else {
                        const minRatio = isExpected ? 0.18 : 0.62;
                        if (act < lowAct * minRatio) {
                            isOvertoneArtifact = true;
                            break;
                        }
                    }
                } else if (!inPolyChordContext && (diff === 28 || diff === 31 || diff === 36)) {
                    const minRatio = isExpected ? 0.20 : 0.68;
                    if (act < lowAct * minRatio) {
                        isOvertoneArtifact = true;
                        break;
                    }
                }
            }

            if (isOvertoneArtifact) continue;

            let minThresh;
            if (expectedMidis) {
                minThresh = isExpected ? 0.11 : 0.36;
            } else if (strongPolyCount >= 3 && st.completeness >= 0.72) {
                minThresh = 0.12;
            } else {
                minThresh = st.completeness >= 0.68 ? 0.18 : 0.25;
            }

            if (rel >= minThresh) {
                acceptedMidis.push(midi);
                acceptedMidiSet.add(midi);
                acceptedActs[midi] = act;
                // Accumulate accepted voice's calibrated template into lowerVHat for higher candidates
                const bins = this.keyBasisBins[ki];
                const wgts = this.keyBasisWeights[ki];
                for (let j = 0; j < bins.length; j++) {
                    lowerVHat[bins[j]] += wgts[j] * act;
                }
                frameAccepted.push({
                    ki,
                    midi,
                    act,
                    rel: Math.min(1.0, rel),
                    cents: st.cents,
                    rawFreq: st.rawFreq,
                    completeness: st.completeness,
                    isExpected
                });
            }
        }

        // Physical 6-string polyphony cap
        if (frameAccepted.length > this.maxVoices) {
            frameAccepted.sort((a, b) => {
                const sa = a.act * (a.isExpected ? 1.5 : 1.0);
                const sb = b.act * (b.isExpected ? 1.5 : 1.0);
                return sb - sa;
            });
            frameAccepted.length = this.maxVoices;
            frameAccepted.sort((a, b) => a.midi - b.midi);
        }

        // Stage 6: Multi-Frame Hysteresis, 5-Frame Sustain Bridge, Sympathetic-Ring Guard & 145 ms Strum Aggregation
        const winRmsJump = winRms - this.prevWinRms;
        const isRmsAttack = winRmsJump > Math.max(0.0045, this.prevWinRms * 0.28);
        const isNonFallingWinRms = winRms >= this.prevWinRms * 0.985;
        const isPluckAttack =
            isRmsAttack ||
            (isNonFallingWinRms && spectralFlux > Math.max(12.0, this.prevFlux * 1.50));
        const isStillRising = this.prevWinRms > 1e-6 && winRms > this.prevWinRms * 1.12;

        const frameKeySet = new Set(frameAccepted.map((n) => n.ki));
        const frameMidiSet = new Set(frameAccepted.map((n) => n.midi));
        const frameActMap = new Map(frameAccepted.map((n) => [n.midi, n.act]));
        const activeNotes = [];
        const rawOnsetNotes = [];

        // Sustain bridge for decaying/beating steel strings
        for (let ki = startKi; ki <= endKi; ki++) {
            if (!frameKeySet.has(ki)) {
                this.streakFrames[ki] = 0;
                this.keyDomHarmJumped[ki] = 0;
                if (this.activeHoldFrames[ki] > 0) {
                    this.activeHoldFrames[ki]--;
                    if (this.activeHoldFrames[ki] > 0 && winRms >= this.rmsGate * 1.40) {
                        const midi = ABS_MIN_MIDI + ki;
                        activeNotes.push(this._makeNoteObject(midi, 0.62, 0, 0, false));
                    } else if (this.activeHoldFrames[ki] === 0) {
                        this.keyStringFeat[ki] = null;
                    }
                } else {
                    this.keyStringFeat[ki] = null;
                }
                this.prevKeyEnergy[ki] *= 0.62;
            }
        }

        const bypassStrumBuffer = Boolean(
            (expectedMidis && expectedMidis.size === 1 && !isChordExpected) ||
            context.isChordExpected === false
        );

        for (let i = 0; i < frameAccepted.length; i++) {
            const item = frameAccepted[i];
            const { ki, midi, act, rel, cents, rawFreq } = item;

            const prevEnergy = this.prevKeyEnergy[ki];
            const keyEnergyJump = act > Math.max(4.5, prevEnergy * 1.75);
            const domNow = currKeyDomHarm[ki];
            const domRef = Math.min(this.prevKeyDomHarm[ki], this.prev2KeyDomHarm[ki]);
            const domJump = domNow > Math.max(3.0, domRef * 1.28);
            this.prevKeyEnergy[ki] = act;

            if (this.streakFrames[ki] < 250) this.streakFrames[ki]++;
            if (this.streakFrames[ki] === 1) {
                this.keyDomHarmJumped[ki] = domJump ? 1 : 0;
            } else if (domJump) {
                this.keyDomHarmJumped[ki] = 1;
            }

            let minFrames = 2;
            if (item.isExpected && (isPluckAttack || keyEnergyJump)) {
                minFrames = 1;
            } else if (bypassStrumBuffer && expectedMidis !== null && !item.isExpected) {
                minFrames = 4;
            }
            if (this.streakFrames[ki] < minFrames) continue;

            // Sympathetic-ringing & decaying-reentry guard
            const lowKi = ki - 12;
            const isDecayingOctaveGhost =
                !item.isExpected &&
                lowKi >= 0 &&
                this.activeHoldFrames[lowKi] > 0 &&
                this.keyDomHarmJumped[ki] === 0 &&
                winRms < this.prevWinRms * 0.98;
            const isSympatheticOrDecayingReentry =
                !item.isExpected &&
                this.keyDomHarmJumped[ki] === 0 &&
                !isPluckAttack &&
                winRms <= this.prevWinRms * 1.04;

            const wasHeld = this.activeHoldFrames[ki] > 0;
            this.activeHoldFrames[ki] = 5; // ~106 ms sustain bridge

            const cooldownMs = 95;
            let isNewNoteOn = false;
            if (!isDecayingOctaveGhost && !isSympatheticOrDecayingReentry && now - this.lastNoteTriggerMs[ki] > cooldownMs) {
                if (!wasHeld || (isPluckAttack && keyEnergyJump)) {
                    isNewNoteOn = true;
                    this.lastNoteTriggerMs[ki] = now;
                }
            }

            // Classify same-pitch string/fret position on solo/duet notes (5 canonical pairs)
            const stringPos = frameAccepted.length <= 2
                ? this._classifyStringPosition(midi, ki, keyStats[ki], clean, isPeak)
                : null;

            const noteObj = this._makeNoteObject(midi, rel, cents, rawFreq, isNewNoteOn, stringPos);
            noteObj._act = act;
            activeNotes.push(noteObj);
            if (isNewNoteOn) {
                rawOnsetNotes.push(noteObj);
            }
        }

        for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
            this.prev2KeyDomHarm[ki] = this.prevKeyDomHarm[ki];
            this.prevKeyDomHarm[ki] = currKeyDomHarm[ki];
        }

        // Enforce 6-string physical cap on merged active notes
        activeNotes.sort((a, b) => a.midi - b.midi);
        if (activeNotes.length > this.maxVoices) {
            activeNotes.sort((a, b) => b.confidence - a.confidence);
            activeNotes.length = this.maxVoices;
            activeNotes.sort((a, b) => a.midi - b.midi);
        }

        // Update persistence metadata & refined multi-frame string classification for buffered notes
        if (this.strumActive) {
            const activeByMidi = new Map(activeNotes.map((n) => [n.midi, n]));
            for (const [mBuf, meta] of this.strumMeta.entries()) {
                if (frameMidiSet.has(mBuf)) {
                    meta.lastSeenMs = now;
                    meta.seenFrames++;
                    const curAct = frameActMap.get(mBuf) || 0;
                    if (curAct > meta.peakAct) meta.peakAct = curAct;
                    meta.lastAct = curAct;
                    const curNote = activeByMidi.get(mBuf);
                    const bufNote = this.strumBuffer.get(mBuf);
                    if (curNote && bufNote && Number.isInteger(curNote.detectedString)) {
                        bufNote.detectedString = curNote.detectedString;
                        bufNote.detectedFret = curNote.detectedFret;
                        bufNote.stringLabel = curNote.stringLabel;
                        bufNote.stringConfidence = curNote.stringConfidence;
                        bufNote.stringCalibrated = curNote.stringCalibrated;
                    }
                }
            }
        }

        // Adaptive 145 ms 6-String Strum-Aggregation State Machine
        let emittedOnsets = [];
        if (bypassStrumBuffer) {
            if (this.strumActive && this.strumBuffer.size > 0) {
                emittedOnsets = this._flushStrumBuffer(now, frameMidiSet, expectedMidis, false);
            }
            for (let i = 0; i < rawOnsetNotes.length; i++) {
                rawOnsetNotes[i].onsetDelayMs = 0;
                emittedOnsets.push(rawOnsetNotes[i]);
            }
        } else {
            if (rawOnsetNotes.length > 0) {
                if (!this.strumActive) {
                    this.strumActive = true;
                    this.strumStartMs = now;
                    this.strumBuffer.clear();
                    this.strumMeta.clear();
                }
                for (let i = 0; i < rawOnsetNotes.length; i++) {
                    const n = rawOnsetNotes[i];
                    this.strumBuffer.set(n.midi, n);
                    if (!this.strumMeta.has(n.midi)) {
                        this.strumMeta.set(n.midi, {
                            firstMs: now,
                            lastSeenMs: now,
                            seenFrames: 1,
                            peakAct: n._act || 0,
                            lastAct: n._act || 0
                        });
                    } else {
                        const meta = this.strumMeta.get(n.midi);
                        meta.lastSeenMs = now;
                        meta.seenFrames++;
                    }
                }
                this.strumLastAddedMs = now;
            }

            if (this.strumActive) {
                const elapsed = now - this.strumStartMs;
                const aliveMidis = new Set();
                for (const [mBuf, meta] of this.strumMeta.entries()) {
                    if (frameMidiSet.has(mBuf) || meta.seenFrames >= 4) {
                        aliveMidis.add(mBuf);
                    }
                }
                const allExpectedCaptured =
                    expectedMidis !== null &&
                    expectedMidis.size >= 2 &&
                    Array.from(expectedMidis).every((m) => aliveMidis.has(m));
                let hasAdjSemitone = false;
                for (const mAlive of aliveMidis) {
                    if (aliveMidis.has(mAlive + 1)) {
                        hasAdjSemitone = true;
                        break;
                    }
                }
                const fullSixStringStrum =
                    aliveMidis.size >= 6 && !isStillRising && !hasAdjSemitone && elapsed >= 85;
                const settledFourOrFiveStringStrum =
                    aliveMidis.size >= 4 &&
                    !isStillRising &&
                    !hasAdjSemitone &&
                    elapsed >= 85 &&
                    (now - this.strumLastAddedMs) >= 48;
                const blindSingleSettled =
                    !expectedMidis &&
                    !isChordExpected &&
                    aliveMidis.size === 1 &&
                    frameAccepted.length === 1 &&
                    !isPluckAttack &&
                    !isStillRising &&
                    elapsed >= 45;
                const windowExpired = elapsed >= this.strumWindowMs;

                if (
                    allExpectedCaptured ||
                    fullSixStringStrum ||
                    settledFourOrFiveStringStrum ||
                    blindSingleSettled ||
                    windowExpired
                ) {
                    emittedOnsets = this._flushStrumBuffer(now, frameMidiSet, expectedMidis, allExpectedCaptured);
                }
            }
        }

        if (emittedOnsets.length > 1) {
            const seen = new Map();
            for (let i = 0; i < emittedOnsets.length; i++) {
                seen.set(emittedOnsets[i].midi, emittedOnsets[i]);
            }
            emittedOnsets = Array.from(seen.values()).sort((a, b) => a.midi - b.midi);
        }

        this.prevRms = rms;
        this.prevWinRms = winRms;
        this.prevFlux = spectralFlux;

        // Stage 7: Live chromatic / open-string tuner readout & auxiliary chord ID
        const tunerNote = this._estimateTuner(clean, isPeak, maxClean, activeNotes);

        const debugInfo = {
            tuning: this.tuning,
            spectralFlatness: Math.round(spectralFlatness * 1000) / 1000,
            hnrDb: Math.round(hnrDb * 10) / 10,
            peakEnergyRatio: Math.round(peakEnergyRatio * 1000) / 1000,
            lowBandRatio: Math.round(lowBandRatio * 1000) / 1000,
            spectralFlux: Math.round(spectralFlux * 10) / 10,
            isPluckTransient: false,
            isFingerSqueak: false,
            inPolyChordContext,
            rawCandidateMidis: filteredCandidates.map((ki) => ABS_MIN_MIDI + ki),
            postNmfMidis: frameAccepted.map((n) => n.midi)
        };

        if (activeNotes.length === 0 && emittedOnsets.length === 0) {
            return this._emptyResult(rms, {
                stabilizing: true,
                tunerNote,
                strumPending: this.strumActive,
                debug: debugInfo
            });
        }

        const effectiveActive = activeNotes.length > 0 ? activeNotes : emittedOnsets;
        const activeMidis = effectiveActive.map((n) => n.midi);
        const onsetMidis = emittedOnsets.map((n) => n.midi);
        const detectedChord = identifyGuitarChord(activeMidis);

        const primary =
            emittedOnsets.length > 0
                ? emittedOnsets[emittedOnsets.length - 1]
                : effectiveActive.reduce((best, cur) => (cur.confidence > best.confidence ? cur : best), effectiveActive[0]);

        const onsetDelayMs = emittedOnsets.length > 0
            ? emittedOnsets.reduce((mx, n) => Math.max(mx, n.onsetDelayMs || 0), 0)
            : 0;

        return {
            silence: false,
            unpitched: false,
            stabilizing: false,
            rms,
            frequency: primary.frequency,
            midi: primary.midi,
            noteName: primary.noteName,
            chordLabel: detectedChord || effectiveActive.map((n) => n.noteName).join("+"),
            pitchLetter: primary.pitchLetter,
            octave: primary.octave,
            cents: primary.cents,
            confidence: primary.confidence,
            isNewNoteOn: emittedOnsets.length > 0,
            onsetDelayMs,
            activeNotes: effectiveActive,
            onsetNotes: emittedOnsets,
            activeMidis,
            onsetMidis,
            detectedChord,
            dominantFreq: tunerNote ? tunerNote.measuredFreq : primary.frequency,
            dominantMidi: tunerNote ? tunerNote.midi : primary.midi,
            centsOff: tunerNote ? tunerNote.centsOff : primary.cents,
            tunerNote,
            strumPending: this.strumActive,
            debug: debugInfo
        };
    }
}
