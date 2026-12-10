/**
 * Calibrated Polyphonic Ukulele Note, Chord & Tuner Detection Engine
 * ==================================================================
 * Designed specifically for nylon/fluorocarbon acoustic ukuleles in Standard
 * Re-Entrant High-G (G4-C4-E4-A4, MIDI 60..84) and Low-G (G3-C4-E4-A4, MIDI 55..84).
 *
 * Seven-Stage Real-Time DSP Pipeline:
 * 1. Tuning-Adaptive HPF Bin Floor (180 Hz High-G / 135 Hz Low-G) + RMS Noise Gate.
 * 2. 4096-Sample 4-Term Blackman-Harris Window (-92 dB sidelobes) -> 8192-pt Radix-2 FFT
 *    (~5.86 Hz/bin @ 48 kHz) with zero per-frame typed-array allocations + Room Noise Subtraction.
 * 3. Pluck-Transient / Spectral Flatness (Wiener Entropy) & HNR Gate to reject percussive
 *    10-25 ms nail clicks, muted "chucks", and body taps.
 * 4. Local Spectral Peak Extraction with Asymmetric Pluck-Bend Windows (-30..+40 cents)
 *    and Physical Acoustic Harmonic Completeness Gate.
 * 5. Nylon-Calibrated Multiplicative KL-Divergence NMF + Unison-Resilient Reference Scaling
 *    (handles doubled A4+A4 / G4+G4 strings in F, Am, G, Dm, Em, D) + Template-Residual
 *    Overtone Excess Verifier (cleanly distinguishes C4+C5 in C Major from solo C4) + 4-String Cap.
 * 6. Adaptive Strum-Aggregation Window (~88 ms) unifying 20-85 ms staggered down/up/arpeggio
 *    strums into a single chord onset while keeping single-note melody picking ultra-responsive.
 * 7. Auxiliary Chromagram/PC-Set Chord Identifier + Sub-Cent Parabolic Chromatic/G-C-E-A Tuner.
 *
 * Headless-safe for macOS JavaScriptCore (`jsc -m`) and AudioWorklet/browser runtimes.
 */

import { CALIBRATED_UKULELE_PROFILE } from "./ukulele_profile.js";

const ABS_MIN_MIDI = 55; // G3 (Low-G floor)
const ABS_MAX_MIDI = 84; // C6 (upper concert/tenor reach)
const TOTAL_PITCHES = ABS_MAX_MIDI - ABS_MIN_MIDI + 1; // 30 pitches
const NUM_HARMONICS = 8;
const WIN_SIZE = 4096;
const FFT_SIZE = 8192;
const HALF_FFT = FFT_SIZE >> 1;
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// Standard ukulele chord pitch-class templates ordered by specificity & common usage
const CHORD_TEMPLATES = [
    // 4-note 7th chords (checked with slight preference when all 4 PCs present)
    { suffix: "7", intervals: [0, 4, 7, 10], priority: 1 },
    { suffix: "maj7", intervals: [0, 4, 7, 11], priority: 2 },
    { suffix: "m7", intervals: [0, 3, 7, 10], priority: 2 },
    { suffix: "dim7", intervals: [0, 3, 6, 9], priority: 3 },
    { suffix: "add9", intervals: [0, 2, 4, 7], priority: 3 },
    // 3-note triads (highest preference for exact 3-PC matches)
    { suffix: "", intervals: [0, 4, 7], priority: 0 },
    { suffix: "m", intervals: [0, 3, 7], priority: 0 },
    { suffix: "sus4", intervals: [0, 5, 7], priority: 2 },
    { suffix: "sus2", intervals: [0, 2, 7], priority: 3 },
    { suffix: "dim", intervals: [0, 3, 6], priority: 3 },
    { suffix: "aug", intervals: [0, 4, 8], priority: 3 }
];

const CHORD_ROOT_DISPLAY = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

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
 * Identify a standard ukulele chord symbol from a set of active MIDI pitches.
 * Returns null if fewer than 3 distinct pitch classes (or 2-note dyad without clear triad).
 */
export function identifyUkuleleChord(midis) {
    if (!Array.isArray(midis) || midis.length < 3) return null;
    const pcSet = new Set();
    for (let i = 0; i < midis.length; i++) {
        pcSet.add(((midis[i] % 12) + 12) % 12);
    }
    if (pcSet.size < 3) return null;

    let bestLabel = null;
    let bestScore = -1e9;

    for (let root = 0; root < 12; root++) {
        if (!pcSet.has(root)) continue;
        for (let t = 0; t < CHORD_TEMPLATES.length; t++) {
            const tmpl = CHORD_TEMPLATES[t];
            const tmplPcs = tmpl.intervals.map((iv) => (root + iv) % 12);

            let matched = 0;
            for (let i = 0; i < tmplPcs.length; i++) {
                if (pcSet.has(tmplPcs[i])) matched++;
            }
            const missing = tmplPcs.length - matched;
            let extra = 0;
            for (const pc of pcSet) {
                if (tmplPcs.indexOf(pc) === -1) extra++;
            }

            // Require exact or near-exact match (all template notes present and no more than 0 extra for triads/7ths)
            if (missing > 0 || extra > 0) continue;

            // Favor canonical ukulele shapes (e.g. C, Am, F, G, G7, Dm, Em, D) over rare enharmonic inversions
            let score = matched * 10 - tmpl.priority * 1.5;
            // Mild preference for lowest sounding note matching chord root or 5th
            const lowestPc = ((midis[0] % 12) + 12) % 12;
            if (lowestPc === root) score += 1.2;
            if (tmpl.suffix === "" || tmpl.suffix === "m" || tmpl.suffix === "7") score += 0.6;

            if (score > bestScore) {
                bestScore = score;
                bestLabel = `${CHORD_ROOT_DISPLAY[root]}${tmpl.suffix}`;
            }
        }
    }

    return bestLabel;
}

export class UkulelePolyphonicDetector {
    /**
     * Supports BOTH calling conventions:
     *   new UkulelePolyphonicDetector(48000, { tuning: 'high-g', profile })
     *   new UkulelePolyphonicDetector({ sampleRate: 48000, tuning: 'high-g', profile })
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

        this.profile = opts.profile || CALIBRATED_UKULELE_PROFILE;
        this.sampleRate = sr;
        this.tuning = opts.tuning === "low-g" ? "low-g" : "high-g";
        this.sensitivity = typeof opts.sensitivity === "number" ? opts.sensitivity : 0.75;

        const recGate = this.profile?.silenceProfile?.recommendedRmsGate || 0.0072;
        this.baseRmsGate = recGate;
        this.rmsGate = recGate;

        this.strumWindowMs = opts.strumWindowMs || this.profile?.dsp?.strumWindowMs || 122;
        this.pluckFlatnessGate = opts.pluckFlatnessGate || this.profile?.dsp?.pluckFlatnessGate || 0.44;
        this.maxVoices = 4; // Physical 4-string ukulele limit

        // Pre-allocate DSP typed arrays (zero per-frame heap allocations)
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

        // Temporal stability, sustain bridge, and per-pitch onset state (MIDI 55..84)
        this.streakFrames = new Uint8Array(TOTAL_PITCHES);
        this.activeHoldFrames = new Uint8Array(TOTAL_PITCHES);
        this.lastNoteTriggerMs = new Float64Array(TOTAL_PITCHES);
        this.lastNoteTriggerMs.fill(-1e9);
        this.prevKeyEnergy = new Float32Array(TOTAL_PITCHES);
        this.prev2KeyEnergy = new Float32Array(TOTAL_PITCHES);
        this.prevKeyH1 = new Float32Array(TOTAL_PITCHES);
        this.prev2KeyH1 = new Float32Array(TOTAL_PITCHES);
        this.currKeyH1 = new Float32Array(TOTAL_PITCHES);
        this.keyH1Jumped = new Uint8Array(TOTAL_PITCHES);
        this.prevRms = 0;
        this.prevWinRms = 0;
        this.prev2WinRms = 0;
        this.prevFlux = 0;
        this.lastRmsAttackMs = -1e9;

        // Adaptive Strum-Aggregation state (with per-voice persistence tracking to prune body-thump ghosts)
        this.strumBuffer = new Map(); // midi -> noteObj
        this.strumMeta = new Map();   // midi -> { firstMs, lastSeenMs, seenFrames, peakAct, lastAct, prevTriggerMs, entryH1JumpRatio }
        this.strumActiveSeen = new Map(); // midi -> { seenFrames, peakRel, noteObj } for held chord voices during re-strum
        this.strumStartMs = 0;
        this.strumActive = false;
        this.strumHadAttack = false;
        this.strumMinWinRms = Infinity;
        this.strumEntryWinRms = 0;
        this.strumPeakWinRms = 0;
        this.strumLastAddedMs = 0;

        // Smoothed tuner & same-pitch string-position EMA state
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
        if (this.tuning === "low-g") {
            this.minMidi = tCfg?.minMidi ?? 55; // G3
            this.maxMidi = tCfg?.maxMidi ?? 84; // C6
            this.hpfHz = tCfg?.hpfHz ?? 135.0;
            this.openStrings = [
                { tabIndex: 0, name: "A4", openMidi: 69 },
                { tabIndex: 1, name: "E4", openMidi: 64 },
                { tabIndex: 2, name: "C4", openMidi: 60 },
                { tabIndex: 3, name: "G3", openMidi: 55 }
            ];
        } else {
            this.minMidi = tCfg?.minMidi ?? 60; // C4
            this.maxMidi = tCfg?.maxMidi ?? 84; // C6
            this.hpfHz = tCfg?.hpfHz ?? 180.0;
            this.openStrings = [
                { tabIndex: 0, name: "A4", openMidi: 69 },
                { tabIndex: 1, name: "E4", openMidi: 64 },
                { tabIndex: 2, name: "C4", openMidi: 60 },
                { tabIndex: 3, name: "G4", openMidi: 67 }
            ];
        }
    }

    setTuning(tuning) {
        const normalized = tuning === "low-g" ? "low-g" : "high-g";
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
        this.baseRmsGate = newProfile.silenceProfile.recommendedRmsGate || 0.0072;
        this.strumWindowMs = newProfile.dsp?.strumWindowMs || this.strumWindowMs;
        this.pluckFlatnessGate = newProfile.dsp?.pluckFlatnessGate || this.pluckFlatnessGate;
        this._applyTuningBounds();
        this.setSensitivity(this.sensitivity);
        this.reset();
        this._buildBasisForSampleRate(this.sampleRate);
    }

    setSensitivity(level) {
        this.sensitivity = Math.max(0.05, Math.min(1.0, level));
        // At 0.75 -> calibrated baseRmsGate; at 1.0 -> 0.55x gate; at 0.1 -> 3.2x gate
        const scale = 3.2 - 2.8 * Math.pow(this.sensitivity, 0.75);
        this.rmsGate = Math.max(0.0028, this.baseRmsGate * Math.max(0.55, scale));
    }

    reset() {
        this.streakFrames.fill(0);
        this.activeHoldFrames.fill(0);
        this.lastNoteTriggerMs.fill(-1e9);
        this.prevCleanSpec.fill(0);
        this.prevKeyEnergy.fill(0);
        this.prev2KeyEnergy.fill(0);
        this.prevKeyH1.fill(0);
        this.prev2KeyH1.fill(0);
        this.currKeyH1.fill(0);
        this.keyH1Jumped.fill(0);
        this.prevRms = 0;
        this.prevWinRms = 0;
        this.prev2WinRms = 0;
        this.prevFlux = 0;
        this.lastRmsAttackMs = -1e9;
        this.strumBuffer.clear();
        this.strumMeta.clear();
        this.strumActiveSeen.clear();
        this.strumActive = false;
        this.strumHadAttack = false;
        this.strumMinWinRms = Infinity;
        this.strumEntryWinRms = 0;
        this.strumPeakWinRms = 0;
        this.strumStartMs = 0;
        this.strumLastAddedMs = 0;
        this._tunerSmoothFreq = 0;
        this.keyStringFeat.fill(null);
    }

    // Alias for CalibratedPolyphonicDetector compatibility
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
        this.maxBin = Math.min(HALF_FFT - 2, Math.floor(8500.0 / this.binHz));
        this.sfmMinBin = Math.max(this.minBin, Math.floor(220.0 / this.binHz));
        this.sfmMaxBin = Math.min(this.maxBin, Math.floor(4500.0 / this.binHz));

        // Map calibrated room noise bands to exact FFT bins
        const sil = this.profile.silenceProfile || {};
        const bandHz = sil.bandHz || 25.0;
        const bands = sil.noiseBands || [];
        this.noisePerBin = new Float32Array(HALF_FFT + 1);
        for (let k = 0; k <= HALF_FFT; k++) {
            const hz = k * this.binHz;
            const bIdx = bands.length > 0 ? Math.min(bands.length - 1, Math.floor(hz / bandHz)) : -1;
            this.noisePerBin[k] = bIdx >= 0 ? bands[bIdx] : 0.02;
        }

        // Build sparse L1-normalized KL-NMF basis and asymmetric pluck-bend search windows
        this.keyBasisBins = new Array(TOTAL_PITCHES);
        this.keyBasisWeights = new Array(TOTAL_PITCHES);
        this.keyHarmWindows = new Array(TOTAL_PITCHES);
        this.keyTemplates = new Array(TOTAL_PITCHES);

        for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
            const midi = ABS_MIN_MIDI + ki;
            const f0 = _midiToFreq(midi);
            const weights = this.profile.templates[String(midi)] || [0.85, 0.42, 0.22, 0.12, 0.06, 0.03, 0.015, 0.008];
            const B = this.profile.inharmonicity?.[String(midi)] ?? 0.00014;
            this.keyTemplates[ki] = weights;

            const binMap = new Map();
            const hWins = [];

            for (let h = 1; h <= NUM_HARMONICS; h++) {
                const wh = weights[h - 1] || 0;
                if (wh < 0.008) continue;
                const fh = h * f0 * Math.sqrt(1.0 + B * h * h);
                if (fh >= 8200.0 || fh >= sr * 0.45) continue;

                const kCenter = fh / this.binHz;
                // Asymmetric pluck-bend window: -30 cents flat .. +40 cents sharp (absorbs hard nylon tension bend)
                const kLo = Math.max(this.minBin, Math.floor((fh * Math.pow(2, -30 / 1200)) / this.binHz));
                const kHi = Math.min(this.maxBin - 1, Math.ceil((fh * Math.pow(2, 40 / 1200)) / this.binHz));
                hWins.push({
                    hIdx: h - 1,
                    wh,
                    kLo,
                    kHi: Math.max(kLo, kHi),
                    kCenter,
                    f0,
                    fh
                });

                // Gaussian mainlobe width sigma=1.25 bins absorbs 2-8 cent unison beating smoothly
                const gLo = Math.max(this.minBin, Math.round(kCenter) - 2);
                const gHi = Math.min(this.maxBin - 1, Math.round(kCenter) + 2);
                let lobeSum = 0;
                const lobe = [];
                for (let k = gLo; k <= gHi; k++) {
                    const g = Math.exp(-0.5 * Math.pow((k - kCenter) / 1.25, 2));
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

    /**
     * Chromatic & G-C-E-A Open-String Tuner estimator (works even if a string is +/- 48 cents out of tune).
     */
    _estimateTuner(clean, isPeak, maxClean, activeNotes) {
        // When a single strong pitch is confirmed, refine its exact h1 frequency
        let bestFreq = 0;

        if (activeNotes.length === 1 && activeNotes[0].rawFreq > 0) {
            bestFreq = activeNotes[0].rawFreq;
        } else {
            // Find strongest fundamental spectral peak in the ukulele fundamental band (minBin .. ~1150 Hz)
            const fundMaxBin = Math.min(this.maxBin, Math.ceil(1150.0 / this.binHz));
            let bestScore = 0;
            let bestK = -1;
            for (let k = this.minBin; k <= fundMaxBin; k++) {
                if (!isPeak[k] || clean[k] < maxClean * 0.18) continue;
                // Mildly reinforce fundamentals supported by their 2nd harmonic
                const k2 = Math.min(this.maxBin, k * 2);
                const h2Support = Math.max(clean[k2 - 1] || 0, clean[k2] || 0, clean[k2 + 1] || 0);
                const score = clean[k] + 0.35 * h2Support;
                if (score > bestScore) {
                    bestScore = score;
                    bestK = k;
                }
            }
            if (bestK > 1) {
                const s0 = clean[bestK - 1];
                const s1 = clean[bestK];
                const s2 = clean[bestK + 1];
                const denom = s0 - 2 * s1 + s2;
                const delta = Math.abs(denom) > 1e-9 ? (0.5 * (s0 - s2)) / denom : 0;
                const refinedK = bestK + Math.max(-0.5, Math.min(0.5, delta));
                bestFreq = refinedK * this.binHz;
            }
        }

        if (bestFreq < this.hpfHz || bestFreq > 1200.0) {
            this._tunerSmoothFreq = 0;
            return null;
        }

        // Gentle EMA smoothing if consecutive tuner readings are within 1 semitone
        if (this._tunerSmoothFreq > 0 && Math.abs(1200 * Math.log2(bestFreq / this._tunerSmoothFreq)) < 65) {
            bestFreq = this._tunerSmoothFreq * 0.35 + bestFreq * 0.65;
        }
        this._tunerSmoothFreq = bestFreq;

        const exactMidi = 69.0 + 12.0 * Math.log2(bestFreq / 440.0);
        const nearestMidi = Math.round(exactMidi);
        const targetFreq = _midiToFreq(nearestMidi);
        const centsOff = Math.round(1200.0 * Math.log2(bestFreq / targetFreq) * 10) / 10;
        const info = _midiToInfo(nearestMidi);

        // Find nearest open string (G-C-E-A) for quick ukulele tuning UI
        let nearestOpen = null;
        let minAbsCents = Infinity;
        for (let i = 0; i < this.openStrings.length; i++) {
            const os = this.openStrings[i];
            const cFromOpen = 1200.0 * Math.log2(bestFreq / _midiToFreq(os.openMidi));
            if (Math.abs(cFromOpen) < minAbsCents) {
                minAbsCents = Math.abs(cFromOpen);
                nearestOpen = {
                    tabIndex: os.tabIndex,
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
     * Classifies which physical ukulele (string, fret) produced a same-pitch MIDI note
     * (e.g., High-G Open G4 [string 3, fret 0] vs E-string Fret 3 [string 1, fret 3])
     * using log-harmonic ratios (especially pluck-hardness-invariant h3/h2 & h3/h1) and live inharmonicity B.
     */
    _classifyStringPosition(midi, ki, st, clean, isPeak) {
        if (this.tuning !== "high-g" || !this.stringProfiles) return null;
        const profEntry = this.stringProfiles[String(midi)];
        if (!profEntry || !Array.isArray(profEntry.positions) || profEntry.positions.length < 2) {
            return null;
        }
        const f1 = st && st.rawFreq > 0 ? st.rawFreq : 0;
        const p1 = st && st.hPeaks && st.hPeaks[1] > 0 ? st.hPeaks[1] : 0;
        if (f1 <= 0 || p1 < 3.0) return null;

        const f0Nom = _midiToFreq(midi);
        const loFactor = Math.pow(2.0, -42.0 / 1200.0);
        const hiFactor = Math.pow(2.0, 55.0 / 1200.0);
        const clampLoFactor = Math.pow(2.0, -55.0 / 1200.0);
        const clampHiFactor = Math.pow(2.0, 70.0 / 1200.0);
        const hPks = [0, p1, 0, 0, 0, 0, 0];
        let bNum = 0;
        let bDen = 0;

        for (let h = 2; h <= 6; h++) {
            const fhIdeal = h * f0Nom;
            if (fhIdeal >= 8200.0 || fhIdeal >= this.sampleRate * 0.45) continue;
            // Anchor search across BOTH h*f1 and h*f0Nom (clamped safely away from adjacent semitones):
            // during Attack Frame 1, the ~349 Hz Helmholtz soundbox thump pulls E4 f1 sharp (+26..+30c)
            // and G4 f1 flat (-35..-48c) while harmonics h>=2 stay near h*f0Nom.
            const fhLo = Math.max(fhIdeal * clampLoFactor, Math.min(h * f1, fhIdeal) * loFactor);
            const fhHi = Math.min(fhIdeal * clampHiFactor, Math.max(h * f1, fhIdeal) * hiFactor);
            const kLo = Math.max(this.minBin, Math.floor(fhLo / this.binHz));
            const kHi = Math.min(this.maxBin - 1, Math.ceil(fhHi / this.binHz));
            let bk = -1;
            let bp = 0;
            for (let k = kLo; k <= kHi; k++) {
                if (isPeak[k] && clean[k] > bp) {
                    bp = clean[k];
                    bk = k;
                }
            }
            hPks[h] = bp;
            if (h <= 4 && bk > 1 && bp > p1 * 0.025) {
                const s0 = clean[bk - 1];
                const s1 = clean[bk];
                const s2 = clean[bk + 1];
                const denom = s0 - 2 * s1 + s2;
                const delta = Math.abs(denom) > 1e-9 ? (0.5 * (s0 - s2)) / denom : 0;
                const fhMeas = (bk + Math.max(-0.5, Math.min(0.5, delta))) * this.binHz;
                const ratio = fhMeas / (h * f1);
                const bh = Math.max(0.0, Math.min(0.0012, (ratio * ratio - 1.0) / (h * h - 1.0)));
                const wb = bp * (h * h - 1.0);
                bNum += wb * bh;
                bDen += wb;
            }
        }

        const r2Now = hPks[2] / p1;
        const r3Now = hPks[3] / p1;
        const r4Now = hPks[4] / p1;
        const r5Now = hPks[5] / p1;
        const r6Now = hPks[6] / p1;
        const hasBNow = bDen > 0;
        const bNow = hasBNow ? Math.max(0.00005, Math.min(0.00090, bNum / bDen)) : 0.00020;

        let feat = this.keyStringFeat[ki];
        if (!feat || this.streakFrames[ki] <= 1) {
            // Do NOT accumulate live B on attack frame 1: the ~350-372 Hz wooden soundbox
            // body-thump pulls f1 flat by -35..-47 cents during the initial ~25-45 ms attack,
            // creating a spurious high B spike while spectral ratios (h2..h6) are already clean.
            feat = { r2: r2Now, r3: r3Now, r4: r4Now, r5: r5Now, r6: r6Now, b: 0, hasB: false, lastF1: f1, peakP1: p1, count: 1 };
            this.keyStringFeat[ki] = feat;
        } else {
            if (p1 > feat.peakP1) feat.peakP1 = p1;
            // Freeze EMA during the deep decay tail (p1 < 28% of peak after >= 6 frames),
            // where h1 radiates away faster than h2/h3 and would artificially inflate r2/r3.
            const inDecayTail = feat.count >= 6 && p1 < feat.peakP1 * 0.28;
            if (!inDecayTail) {
                const alpha = feat.count < 3 ? 0.48 : 0.30;
                const centsDrift = feat.lastF1 > 0
                    ? Math.abs(1200.0 * Math.log2(f1 / feat.lastF1))
                    : 99.0;
                feat.r2 = feat.r2 * (1 - alpha) + r2Now * alpha;
                feat.r3 = feat.r3 * (1 - alpha) + r3Now * alpha;
                feat.r4 = feat.r4 * (1 - alpha) + r4Now * alpha;
                feat.r5 = feat.r5 * (1 - alpha) + r5Now * alpha;
                feat.r6 = feat.r6 * (1 - alpha) + r6Now * alpha;
                feat.count++;
                // Accumulate steady-state inharmonicity B only after attack body-thump settles
                if (hasBNow && feat.count >= 3 && centsDrift < 12.0) {
                    feat.b = feat.hasB ? (feat.b * (1 - alpha) + bNow * alpha) : bNow;
                    feat.hasB = true;
                }
                feat.lastF1 = f1;
            }
        }

        const logR2 = Math.log(feat.r2 + 0.015);
        const logR3 = Math.log(feat.r3 + 0.015);
        const logR4 = Math.log(feat.r4 + 0.015);
        const h3ToH2Log = Math.log((feat.r3 + 0.015) / (feat.r2 + 0.015));

        // Pluck-position-invariant total upper-harmonic brightness (Parseval across h=2..6):
        // Plucking an open string near the 1/3 node (12th-14th fret) creates a comb-filter notch in h3
        // while keeping total upper-harmonic energy (r2, r5, r6) high; thicker fingertip-damped fretted
        // strings (E-f3, G-f2, C-f4) low-pass damp ALL upper partials simultaneously.
        const measUb = Math.sqrt(
            feat.r2 * feat.r2 +
            feat.r3 * feat.r3 +
            feat.r4 * feat.r4 +
            feat.r5 * feat.r5 +
            feat.r6 * feat.r6
        );
        const hiOver = Math.sqrt(feat.r5 * feat.r5 + feat.r6 * feat.r6);
        const logMeasUb = Math.log(measUb + 0.015);

        // Asymmetric one-sided open-vs-fretted distance:
        // Fretted thicker strings (E-f3, G-f2, C-f4) are physically low-pass damped by string
        // gauge + fingertip termination (tight upper harmonic ceiling), whereas thinner open
        // strings (G-O, A-O, E-O) span from moderate soft thumb plucks up to bright nail plucks.
        // Capping openRef at fretPos + MAX_OPEN_SPAN keeps soft live thumb plucks cleanly on the
        // open side while bright plucks above openRef incur zero penalty.
        const positions = profEntry.positions;
        const openPos = positions.find((p) => p.fret === 0) || null;
        const fretPos = positions.find((p) => p.fret > 0) || null;
        const MAX_OPEN_SPAN = 0.85;

        const openUb = openPos ? Math.sqrt(openPos.r2 * openPos.r2 + openPos.r3 * openPos.r3 + openPos.r4 * openPos.r4) : 0;
        const fretUb = fretPos ? Math.sqrt(fretPos.r2 * fretPos.r2 + fretPos.r3 * fretPos.r3 + fretPos.r4 * fretPos.r4) : 0;
        const logOpenUb = Math.log(openUb + 0.015);
        const logFretUb = Math.log(fretUb + 0.015);
        const gapUb = openPos && fretPos ? (logOpenUb - logFretUb) : 0;
        const hasHighOvertones = hiOver >= 0.065;

        let w2 = 2.4;
        let w3 = 2.4;
        let w32 = 2.0;
        const w4 = feat.r4 > 0.008 ? 0.35 : 0.0;
        const wUb = gapUb >= 0.45 ? 3.0 : 0.6;
        if (openPos && fretPos) {
            const gap2 = Math.abs(openPos.logR2 - fretPos.logR2);
            const gap3 = Math.abs(openPos.logR3 - fretPos.logR3);
            const gap32 = Math.abs(openPos.h3ToH2Log - fretPos.h3ToH2Log);
            w2 = gap2 >= 0.45 ? 2.4 : 0.6;
            // When strong h5/h6 overtones prove an un-damped open string, relax h3 comb-filter notch penalty
            w3 = gap3 >= 0.45 ? (hasHighOvertones ? 0.35 : 2.4) : 0.6;
            w32 = gap32 >= 0.45 ? (hasHighOvertones ? 0.30 : 2.0) : (hasHighOvertones ? 0.25 : 0.8);
        }
        const useB = Boolean(
            feat.hasB &&
            openPos &&
            fretPos &&
            typeof openPos.inharmonicityB === "number" &&
            typeof fretPos.inharmonicityB === "number" &&
            Math.abs(openPos.inharmonicityB - fretPos.inharmonicityB) > 0.00015
        );

        let bestPos = null;
        let bestDist = Infinity;
        let secondDist = Infinity;

        for (let i = 0; i < positions.length; i++) {
            const pos = positions[i];
            let d2, d3, d4, dUb = 0, dHi = 0;
            if (openPos && fretPos && pos === openPos) {
                d2 = openPos.logR2 > fretPos.logR2 + 0.35
                    ? Math.min(0, logR2 - Math.min(openPos.logR2, fretPos.logR2 + MAX_OPEN_SPAN))
                    : (logR2 - pos.logR2);
                d3 = openPos.logR3 > fretPos.logR3 + 0.35
                    ? Math.min(0, logR3 - Math.min(openPos.logR3, fretPos.logR3 + MAX_OPEN_SPAN))
                    : (logR3 - pos.logR3);
                d4 = openPos.logR4 > fretPos.logR4 + 0.35
                    ? Math.min(0, logR4 - Math.min(openPos.logR4, fretPos.logR4 + MAX_OPEN_SPAN))
                    : (logR4 - pos.logR4);
                dUb = gapUb > 0.35
                    ? Math.min(0, logMeasUb - Math.min(logOpenUb, logFretUb + MAX_OPEN_SPAN))
                    : (logMeasUb - logOpenUb);
            } else if (openPos && fretPos && pos === fretPos) {
                d2 = openPos.logR2 > fretPos.logR2 + 0.35 ? Math.max(0, logR2 - pos.logR2) : (logR2 - pos.logR2);
                d3 = openPos.logR3 > fretPos.logR3 + 0.35 ? Math.max(0, logR3 - pos.logR3) : (logR3 - pos.logR3);
                d4 = openPos.logR4 > fretPos.logR4 + 0.35 ? Math.max(0, logR4 - pos.logR4) : (logR4 - pos.logR4);
                dUb = gapUb > 0.35 ? Math.max(0, logMeasUb - logFretUb) : (logMeasUb - logFretUb);
                // Fretted thicker strings low-pass damp h5/h6 (< 0.04); bright h5/h6 penalizes fretted hypothesis
                dHi = Math.max(0, Math.log(hiOver + 0.015) - Math.log(0.040 + 0.015));
            } else {
                d2 = logR2 - pos.logR2;
                d3 = logR3 - pos.logR3;
                d4 = logR4 - pos.logR4;
            }
            const d32 = h3ToH2Log - pos.h3ToH2Log;
            let dist = w2 * d2 * d2 + w3 * d3 * d3 + w32 * d32 * d32 + w4 * d4 * d4 + wUb * dUb * dUb + 2.6 * dHi * dHi;
            if (useB && typeof pos.inharmonicityB === "number") {
                const db = (feat.b - pos.inharmonicityB) / 0.00030;
                dist += Math.min(2.5, 0.9 * db * db);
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
        // Scale margin by goodness-of-fit to the winning centroid so out-of-distribution plucks
        // never emit overconfident (>0.78) false wrong-string rejections.
        const fitFactor = 1.0 / (1.0 + bestDist * 0.55);
        let confidence = 1.0 / (1.0 + Math.exp(-margin * fitFactor * 1.15));
        // Honest acoustic uncertainty calibration:
        // 1. On early attack frames (feat.count < 3, before inharmonicity B settles), right-hand pluck
        //    position (thumb pad near 12th-fret node vs nail near bridge) shifts r2/r3/r4 by 15-25 dB —
        //    overlapping open E·O/A·O with fretted C·f4/G·f2 and firm E·f3 with G·O. Keep the best
        //    string label for tuner/fretboard UI, but cap single/two-frame acoustic confidence below
        //    NoteEvaluator's 0.78 hard-rejection threshold.
        // 2. Even in steady state without strong inharmonicity B separation, dark thumb plucks on open
        //    strings (E·O, A·O, G·O) and moderately bright fretted plucks (E·f3) overlap spectrally.
        if (feat.count < 3) {
            confidence = Math.min(confidence, 0.70);
        } else if (openPos && fretPos) {
            const bConfirmsFret = Boolean(
                useB &&
                Math.abs(feat.b - fretPos.inharmonicityB) < Math.abs(feat.b - openPos.inharmonicityB) &&
                Math.abs(feat.b - openPos.inharmonicityB) > 0.00022
            );
            if (bestPos === fretPos && gapUb > 0.35 && !bConfirmsFret) {
                confidence = Math.min(confidence, 0.72);
            } else if (bestPos === openPos && gapUb > 0.35 && measUb < openUb * 0.72 && !hasHighOvertones) {
                confidence = Math.min(confidence, 0.72);
            }
        }
        confidence = Math.round(confidence * 1000) / 1000;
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
            detectedChord: identifyUkuleleChord(activeMidis),
            dominantFreq: opts.tunerNote ? opts.tunerNote.measuredFreq : (primary ? primary.frequency : null),
            dominantMidi: opts.tunerNote ? opts.tunerNote.midi : (primary ? primary.midi : null),
            centsOff: opts.tunerNote ? opts.tunerNote.centsOff : null,
            tunerNote: opts.tunerNote || null,
            strumPending: Boolean(opts.strumPending),
            debug: opts.debug || { tuning: this.tuning }
        };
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

    _flushStrumBuffer(now, frameMidiSet, expectedMidis, earlyExpected = false, isChordExpected = false) {
        let kept = [];
        // Suppress pure monotonic-decay non-attack buffers (finger-lift / ringing tail ripples)
        // unless an isolated strong new pluck jumped sharply inside the buffer.
        const monotonicDecayBuffer =
            !this.strumHadAttack &&
            this.strumEntryWinRms > 0 &&
            this.strumPeakWinRms <= this.strumEntryWinRms * 1.06;
        let hasIsolatedStrongPluck = false;
        if (monotonicDecayBuffer) {
            for (const [m, meta] of this.strumMeta.entries()) {
                if (
                    frameMidiSet.has(m) &&
                    meta.peakAct >= 24.0 &&
                    meta.seenFrames >= 3 &&
                    (meta.entryH1JumpRatio || 0) >= 3.0
                ) {
                    hasIsolatedStrongPluck = true;
                    break;
                }
            }
        }
        if (!monotonicDecayBuffer || hasIsolatedStrongPluck) {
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
                // Only fall back to an already-decayed buffered note if it persisted >= 3 frames (~64 ms);
                // never resurrect 1–2 frame wooden body-thump transients left alone in strumBuffer after a fast single-note hit!
                if (bestMidi !== null && bestFrames >= 3 && this.strumBuffer.has(bestMidi)) {
                    kept = [this.strumBuffer.get(bestMidi)];
                }
            }
        }
        // Strum-coincident held chord voice inclusion:
        // During repeated chord strums (e.g. D-D-D-D or D-D-U-U-D-U on C / F / G7), already-ringing
        // strings from the prior strum stay in activeHoldFrames and may rise <1.75x on a gentle re-strum.
        // When a genuine new strum attack occurred (`strumHadAttack`) and produced at least one fresh onset,
        // include any other score-expected chord voice that is actively detected in Stage 5 during this strum
        // window and has not triggered within this strum yet.
        if (isChordExpected && expectedMidis && expectedMidis.size >= 2 && this.strumHadAttack && kept.length > 0) {
            const keptSet = new Set(kept.map((n) => n.midi));
            for (const [m, seen] of this.strumActiveSeen.entries()) {
                if (keptSet.has(m) || !expectedMidis.has(m)) continue;
                const ki = m - ABS_MIN_MIDI;
                if (ki < 0 || ki >= TOTAL_PITCHES) continue;
                const timeSinceLast = now - this.lastNoteTriggerMs[ki];
                if (timeSinceLast < 170 || this.lastNoteTriggerMs[ki] >= this.strumStartMs - 90) continue;
                if (frameMidiSet.has(m) && ((seen.seenFrames >= 2 && seen.peakRel >= 0.05) || seen.peakRel >= 0.12) && seen.noteObj) {
                    const coNote = { ...seen.noteObj, isNewNoteOn: true };
                    kept.push(coNote);
                    keptSet.add(m);
                    this.lastNoteTriggerMs[ki] = now;
                }
            }
        }
        const rawDelayMs = (Number.isFinite(now) && Number.isFinite(this.strumStartMs))
            ? Math.round(now - this.strumStartMs)
            : 0;
        const flushDelayMs = Math.max(0, Math.min(160, rawDelayMs));
        // Enforce 4-string physical cap by priority (score-expected & strongest voices first),
        // NEVER by blindly slicing sorted MIDI (which would drop the highest A-string voice like C5=72!).
        if (kept.length > this.maxVoices) {
            kept.sort((a, b) => {
                const expA = expectedMidis && expectedMidis.has(a.midi) ? 1 : 0;
                const expB = expectedMidis && expectedMidis.has(b.midi) ? 1 : 0;
                if (expA !== expB) return expB - expA;
                const actA = (this.strumMeta.get(a.midi)?.peakAct) || a._act || 0;
                const actB = (this.strumMeta.get(b.midi)?.peakAct) || b._act || 0;
                return actB - actA;
            });
            kept.length = this.maxVoices;
        }
        // Restore lastNoteTriggerMs for any buffered note dropped un-emitted so a suppressed
        // pre-strum transient cannot cooldown-block the real strum arriving moments later.
        const emittedSet = new Set(kept.map((n) => n.midi));
        for (const [m, meta] of this.strumMeta.entries()) {
            if (!emittedSet.has(m)) {
                const ki = m - ABS_MIN_MIDI;
                if (ki >= 0 && ki < TOTAL_PITCHES && Number.isFinite(meta.prevTriggerMs)) {
                    this.lastNoteTriggerMs[ki] = meta.prevTriggerMs;
                }
            }
        }
        if (kept.length > 0) {
            this.lastRmsAttackMs = -1e9;
        }
        kept.sort((a, b) => a.midi - b.midi);
        for (let i = 0; i < kept.length; i++) {
            kept[i].onsetDelayMs = flushDelayMs;
        }
        this.strumBuffer.clear();
        this.strumMeta.clear();
        this.strumActiveSeen.clear();
        this.strumActive = false;
        this.strumHadAttack = false;
        this.strumMinWinRms = Infinity;
        this.strumEntryWinRms = 0;
        this.strumPeakWinRms = 0;
        return kept;
    }

    /**
     * Detect single notes, double-stops, staggered 4-string strums, and live tuner pitch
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
            this.prev2WinRms = this.prevWinRms * 0.5;
            this.prevWinRms = winRms * 0.5;
            this._tunerSmoothFreq = 0;
            for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
                this.streakFrames[ki] = 0;
                this.keyH1Jumped[ki] = 0;
                this.prev2KeyH1[ki] = this.prevKeyH1[ki] * 0.4;
                this.prevKeyH1[ki] *= 0.4;
                if (this.activeHoldFrames[ki] > 0) this.activeHoldFrames[ki]--;
                this.prev2KeyEnergy[ki] = this.prevKeyEnergy[ki] * 0.4;
                this.prevKeyEnergy[ki] *= 0.4;
            }
            // Flush any pending strum buffer immediately if audio drops to silence
            let flushedOnsets = [];
            if (this.strumActive && this.strumBuffer.size > 0) {
                flushedOnsets = this._flushStrumBuffer(now, new Set(), expectedMidis, false, isChordExpected);
            }
            return this._emptyResult(rms, {
                silence: flushedOnsets.length === 0,
                flushedOnsets,
                debug: { tuning: this.tuning, gatedByRms: true, winRms }
            });
        }

        // Stage 1b: Right-Edge Attack Transient Gate
        // When a fresh pluck/strum enters the outer ~20ms right skirt of the 85.3ms Blackman-Harris window,
        // winRms << rms and the FFT sees only a truncated wooden body-thump / smeared edge impulse.
        // Wait 1-2 hops (~21-42ms) for the energy to reach the center of the window while keeping held sustain alive.
        // During loud staggered chord sweeps (e.g. G4->C4->E4->C5 where louder strings continuously enter
        // the right skirt while G4 is already centered at >=5.5x rmsGate), relax the ratio gate to 0.52 so
        // the leading G4 string is not blinded across 3-4 consecutive hops.
        const edgeRatioGate =
            isChordExpected && (this.strumActive || winRms >= this.rmsGate * 5.5)
                ? 0.52
                : 0.70;
        if (winRms < rms * edgeRatioGate) {
            this.prevRms = rms;
            this.prev2WinRms = this.prevWinRms;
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
                const detectedChord = identifyUkuleleChord(activeMidis);
                return {
                    silence: false,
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

        // Stage 2: Windowed 8192-pt FFT + Noise Subtraction
        this._computeMagnitudeSpectrum(frame);
        const mag = this.magSpec;
        const clean = this.cleanSpec;
        const prevClean = this.prevCleanSpec;
        const noise = this.noisePerBin;
        const overSub = 1.75 * (this.rmsGate / (this.baseRmsGate || 0.0072));

        let maxClean = 0;
        let spectralFlux = 0;
        let totalCleanEnergy = 0;
        clean.fill(0, 0, this.minBin);

        for (let k = this.minBin; k <= this.maxBin + 1; k++) {
            const c = Math.max(0, mag[k] - overSub * noise[k]);
            clean[k] = c;
            if (c > maxClean) maxClean = c;
            totalCleanEnergy += c * c;
            const diff = c - prevClean[k];
            if (diff > 0) spectralFlux += diff;
            prevClean[k] = c;
        }

        const minCleanFloor = Math.max(0.18, this.rmsGate * 72.0);
        if (maxClean <= minCleanFloor) {
            this.prevRms = rms;
            this.prev2WinRms = this.prevWinRms;
            this.prevWinRms = winRms;
            return this._emptyResult(rms, {
                silence: true,
                strumPending: this.strumActive,
                debug: { tuning: this.tuning, maxClean, minCleanFloor }
            });
        }

        // Stage 3: Spectral Flatness (Wiener Entropy) & Local Peak Extraction for Pluck-Transient Gate
        let logSum = 0;
        let linSum = 0;
        const sfmCount = Math.max(1, this.sfmMaxBin - this.sfmMinBin + 1);
        for (let k = this.sfmMinBin; k <= this.sfmMaxBin; k++) {
            const val = clean[k] + 1e-6;
            logSum += Math.log(val);
            linSum += val;
        }
        const geoMean = Math.exp(logSum / sfmCount);
        const arithMean = linSum / sfmCount;
        const spectralFlatness = arithMean > 1e-6 ? geoMean / arithMean : 1.0;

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
        const hnrDb = 10.0 * Math.log10((peakEnergy + 1e-9) / Math.max(1e-9, totalCleanEnergy - peakEnergy + 1e-9));
        const isPluckTransient = spectralFlatness > this.pluckFlatnessGate && peakEnergyRatio < 0.24;

        if (isPluckTransient) {
            this.prevRms = rms;
            this.prev2WinRms = this.prevWinRms;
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
                    isPluckTransient: true
                }
            });
        }

        // Stage 4: Physical Acoustic Candidate Pitch Gating (MIDI minMidi..maxMidi)
        const candidates = [];
        const keyStats = new Array(TOTAL_PITCHES);
        const candMidiSet = new Set();
        const currKeyH1 = this.currKeyH1;
        currKeyH1.fill(0);

        const startKi = this.minMidi - ABS_MIN_MIDI;
        const endKi = this.maxMidi - ABS_MIN_MIDI;

        for (let ki = startKi; ki <= endKi; ki++) {
            const midi = ABS_MIN_MIDI + ki;
            const hWins = this.keyHarmWindows[ki];
            if (!hWins || hWins.length === 0) continue;

            let matchedWeight = 0;
            let totalSigWeight = 0;
            let hasH1Peak = false;
            let oddPeakCount = 0;
            let maxKeyPeak = 0;
            let centsEst = 0;
            let rawFreq = 0;
            const hPeaks = [0, 0, 0, 0, 0, 0, 0];

            for (let w = 0; w < hWins.length; w++) {
                const hw = hWins[w];
                const { hIdx, wh, kLo, kHi, f0 } = hw;
                if (wh >= 0.07) totalSigWeight += wh;

                let bestPk = 0;
                let bestK = -1;
                const allowSoftHarm = hIdx >= 1 && hasH1Peak;
                for (let k = kLo; k <= kHi; k++) {
                    const pkValid =
                        isPeak[k] ||
                        (allowSoftHarm && clean[k] > 0 && clean[k] >= clean[k - 1] && clean[k] >= clean[k + 1]);
                    if (pkValid && clean[k] > bestPk) {
                        bestPk = clean[k];
                        bestK = k;
                    }
                }

                if (hIdx < 6) hPeaks[hIdx + 1] = bestPk;

                const hThresh = allowSoftHarm
                    ? Math.min(maxClean * 0.022, Math.max(minCleanFloor * 0.85, hPeaks[1] * 0.055))
                    : maxClean * 0.022;
                if (bestPk > hThresh) {
                    if (wh >= 0.07) matchedWeight += wh;
                    if (bestPk > maxKeyPeak) maxKeyPeak = bestPk;
                    if (hIdx === 0) {
                        hasH1Peak = true;
                        const s0 = clean[bestK - 1];
                        const s1 = clean[bestK];
                        const s2 = clean[bestK + 1];
                        const denom = s0 - 2 * s1 + s2;
                        const delta = Math.abs(denom) > 1e-9 ? (0.5 * (s0 - s2)) / denom : 0;
                        const refinedK = bestK + Math.max(-0.5, Math.min(0.5, delta));
                        rawFreq = refinedK * this.binHz;
                        centsEst = 1200.0 * Math.log2(rawFreq / f0);
                    }
                    if ((hIdx & 1) === 0 && hIdx <= 6 && bestPk > maxClean * 0.028) {
                        oddPeakCount++;
                    }
                }
            }

            currKeyH1[ki] = hPeaks[1];
            const completeness = matchedWeight / (totalSigWeight || 1.0);

            if (midi >= 60) {
                // High-G & all C4..C6: sit at or above Helmholtz A0 -> fundamental h1 is ALWAYS physically present
                if (!hasH1Peak || hPeaks[1] < maxClean * 0.025) continue;
                const minComp = (midi >= 76 || (hPeaks[1] >= maxClean * 0.04 && hPeaks[1] >= 8.0)) ? 0.44 : 0.48;
                if (completeness < minComp) continue;
            } else {
                // Low-G G3..B3 (55..59) sits below Helmholtz A0 -> attenuated h1 allowed if >=2 odd harmonics + h2
                const lowGValid =
                    (hasH1Peak && completeness >= 0.44) ||
                    (oddPeakCount >= 2 && hPeaks[2] > maxClean * 0.04 && completeness >= 0.48);
                if (!lowGValid) continue;
            }

            candidates.push(ki);
            candMidiSet.add(midi);
            keyStats[ki] = {
                completeness,
                hasH1: hasH1Peak,
                oddPeaks: oddPeakCount,
                hPeaks,
                maxPk: maxKeyPeak,
                rawFreq,
                cents: Math.max(-50, Math.min(50, centsEst))
            };
        }

        // Low-G sub-octave major triad guard (suppresses phantom G3 under G4-B4-D5 when G3 has no h1)
        const filteredCandidates = [];
        for (let i = 0; i < candidates.length; i++) {
            const ki = candidates[i];
            const midi = ABS_MIN_MIDI + ki;
            const st = keyStats[ki];
            if (
                midi < 60 &&
                !st.hasH1 &&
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
                this.prev2KeyH1[ki] = this.prevKeyH1[ki];
                this.prevKeyH1[ki] = currKeyH1[ki];
            }
            this.prevRms = rms;
            this.prev2WinRms = this.prevWinRms;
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
                    rawCandidateMidis: []
                }
            });
        }

        // Stage 5: Nylon-Calibrated Multiplicative KL-Divergence NMF
        const numCands = filteredCandidates.length;
        const acts = new Float32Array(TOTAL_PITCHES);
        for (let i = 0; i < numCands; i++) {
            const ki = filteredCandidates[i];
            const midi = ABS_MIN_MIDI + ki;
            acts[ki] = expectedMidis && expectedMidis.has(midi) ? 1.55 : 1.0;
        }

        const vHat = this.vHat;
        const eps = 1e-9;

        for (let iter = 0; iter < 22; iter++) {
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
                const nextAct = ak * (gradPos / 1.032);
                acts[ki] = nextAct < maxClean * 0.01 ? 0 : nextAct;
            }
        }

        // Compute unison-resilient reference activation
        let maxAct = 0;
        let secondAct = 0;
        for (let i = 0; i < numCands; i++) {
            const a = acts[filteredCandidates[i]];
            if (a > maxAct) {
                secondAct = maxAct;
                maxAct = a;
            } else if (a > secondAct) {
                secondAct = a;
            }
        }

        if (maxAct <= 0) {
            for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
                this.prev2KeyH1[ki] = this.prevKeyH1[ki];
                this.prevKeyH1[ki] = currKeyH1[ki];
            }
            this.prevRms = rms;
            this.prev2WinRms = this.prevWinRms;
            this.prevWinRms = winRms;
            this.prevFlux = spectralFlux;
            return this._emptyResult(rms, { unpitched: true, debug: { tuning: this.tuning } });
        }

        // In ukulele chords with unison pairs (Am, F, G, Dm, Em, D), the doubled string can have ~1.8x energy.
        // Only apply unison-capped reference when a genuine 2nd voice is present (secondAct >= 0.24 * maxAct).
        const refAct =
            secondAct >= maxAct * 0.24
                ? Math.min(maxAct, secondAct * 1.45)
                : maxAct;

        // Count strong independent voices (enables soft 4th top-string chord voice detection like B4 in G7 up-strum)
        let strongPolyCount = 0;
        for (let i = 0; i < numCands; i++) {
            if (acts[filteredCandidates[i]] >= refAct * 0.45) strongPolyCount++;
        }

        // Post-NMF Symmetric Semitone Skirt Guard & Two-Ratio (h2/h1 + h4/h1) Overtone Verifier (low -> high pitch)
        const frameAccepted = [];
        const acceptedMidis = [];
        const acceptedActs = {};

        for (let i = 0; i < numCands; i++) {
            const ki = filteredCandidates[i];
            let act = acts[ki];
            const midi = ABS_MIN_MIDI + ki;
            const st = keyStats[ki];
            const isExpected = Boolean(expectedMidis && expectedMidis.has(midi));

            // Stage 5 Octave-Voice h4-Excess Rescue:
            // When a lower-octave string's calibrated template has a bright h2 (e.g. C4 h2/h1=0.712),
            // warm thumb strums of C Major (C4+C5) saturate vHat[523 Hz] with C4 and starve acts[C5]
            // even when C5's 2nd harmonic (1046.5 Hz = C4's h4, where C4's calibrated h4/h1 is only 0.006!)
            // proves an unmistakably vibrating C5 string.
            let octH4Rescued = false;
            // Guard against perfect-fifth 3rd-harmonic collision: (midi - 7).h3 === midi.h2
            // (e.g. F4.h3 = 1047.7 Hz sits in the exact same bin as C5.h2 = 1046.5 Hz during an F chord!).
            const fifthBlocksH4 = (midi - 7 >= this.minMidi) && (acceptedActs[midi - 7] > refAct * 0.16);
            if (isExpected && isChordExpected && !fifthBlocksH4 && midi - 12 >= this.minMidi && acceptedActs[midi - 12] > 0) {
                const lowMidi = midi - 12;
                const lowKi = lowMidi - ABS_MIN_MIDI;
                const lowStats = keyStats[lowKi];
                const lowTmpl = this.keyTemplates[lowKi];
                if (lowStats && lowTmpl) {
                    const lowH1 = lowStats.hPeaks[1] || 1e-6;
                    const highH1Pk = st.hPeaks[1] || 0;
                    const highH2Pk = st.hPeaks[2] || 0;
                    const expectedH4Ratio = Math.max(0.025, (lowTmpl[3] || 0.03) / Math.max(0.12, lowTmpl[0] || 0.75));
                    const h4Excess = (highH2Pk / lowH1) / expectedH4Ratio;
                    if (
                        highH2Pk >= maxClean * 0.018 &&
                        h4Excess >= 1.6 &&
                        highH1Pk >= highH2Pk * 0.35 &&
                        highH1Pk >= maxClean * 0.05
                    ) {
                        const tmplH2 = Math.max(0.20, this.keyTemplates[ki]?.[1] || 0.35);
                        const impliedAct = Math.min(refAct * 0.35, Math.max(refAct * 0.14, (highH2Pk / tmplH2) * 1.15));
                        if (impliedAct > act) {
                            act = impliedAct;
                            octH4Rescued = true;
                        }
                    }
                }
            }

            const expectedChordSoftVoice =
                isExpected &&
                isChordExpected &&
                st.hasH1 &&
                st.hPeaks[1] >= maxClean * 0.042 &&
                st.hPeaks[1] >= 7.5 &&
                st.completeness >= 0.44;
            const floorRel = expectedChordSoftVoice ? 0.042 : 0.11;
            if (act < refAct * floorRel) continue;

            const rel = act / refAct;

            // Symmetric adjacent semitone skirt guard (checks BOTH ki-1 and ki+1!)
            if (!isExpected) {
                const lowerAdj = ki > 0 ? acts[ki - 1] : 0;
                const upperAdj = ki + 1 < TOTAL_PITCHES ? acts[ki + 1] : 0;
                const adjMax = lowerAdj > upperAdj ? lowerAdj : upperAdj;
                if (adjMax > 0 && act < adjMax * 0.30) continue;
            }

            let isOvertoneArtifact = false;
            for (let mIdx = 0; mIdx < acceptedMidis.length; mIdx++) {
                const lowMidi = acceptedMidis[mIdx];
                const diff = midi - lowMidi;
                const lowKi = lowMidi - ABS_MIN_MIDI;
                const lowStats = keyStats[lowKi];
                const lowAct = acceptedActs[lowMidi];
                const lowTmpl = this.keyTemplates[lowKi];

                if (diff === 12) {
                    // Octave (+12, e.g. C4 + C5 in C Major [0,0,0,3] vs solo C4/E4/A4 overtone)
                    const lowH1 = lowStats.hPeaks[1] || 1e-6;
                    const lowH2 = lowStats.hPeaks[2] || 0;
                    const lowH3 = lowStats.hPeaks[3] || 0;
                    const highH2Pk = st.hPeaks[2] || 0; // = h4 of lowMidi
                    const expectedH2Ratio = Math.max(0.24, (lowTmpl[1] || 0.25) / Math.max(0.12, lowTmpl[0] || 0.75));
                    const actualH2Ratio = lowH2 / lowH1;
                    const octaveExcess = actualH2Ratio / expectedH2Ratio;
                    const expectedH4Ratio = Math.max(0.025, (lowTmpl[3] || 0.03) / Math.max(0.12, lowTmpl[0] || 0.75));
                    const h4Excess = (highH2Pk / lowH1) / expectedH4Ratio;

                    if (isExpected) {
                        const fifthPollutesH4 = (midi - 7 >= this.minMidi) && (acceptedActs[midi - 7] > refAct * 0.16);
                        if (!octH4Rescued && act < lowAct * 0.14 && octaveExcess < 1.15 && (fifthPollutesH4 || h4Excess < 1.8)) {
                            isOvertoneArtifact = true;
                            break;
                        }
                    } else {
                        const highH1Pk = st.hPeaks[1] || 0;
                        // A genuine upper-octave ukulele string (C5..A5) has a real fundamental h1, not an h4-only spike (h2 >> h1)
                        const highHasRealH1 = highH1Pk >= highH2Pk * 0.65;
                        // When lowMidi's odd harmonic h3 strongly dominates highH2 (e.g., A4 dual-polarization h1 dip where h2 & h3 remain booming),
                        // the octave peak is an overtone of lowMidi rather than an independent higher string.
                        const lowOddProvesParent = lowH3 > highH2Pk * 1.5 && lowH3 > lowH1 * 0.55;
                        const lowH5 = lowStats.hPeaks[5] || 0;
                        const lowOddHigh = lowH3 > lowH5 ? lowH3 : lowH5;
                        const strongIndependent =
                            !lowOddProvesParent &&
                            highHasRealH1 &&
                            act >= lowAct * 0.72 &&
                            (highH2Pk > lowH1 * 0.06 || octaveExcess >= 1.55);
                        const clearH2Excess =
                            !lowOddProvesParent &&
                            highHasRealH1 &&
                            act >= lowAct * 0.34 &&
                            octaveExcess >= 1.48 &&
                            highH2Pk > lowOddHigh * 1.15 &&
                            (highH2Pk > lowH3 * 0.90 || h4Excess >= 2.8);
                        const clearH4Proof =
                            highHasRealH1 &&
                            act >= lowAct * 0.16 &&
                            h4Excess >= 3.2 &&
                            highH2Pk > maxClean * 0.035 &&
                            highH2Pk > lowOddHigh * 1.15;
                        if (!strongIndependent && !clearH2Excess && !clearH4Proof) {
                            isOvertoneArtifact = true;
                            break;
                        }
                    }
                } else if (diff === 19 || diff === 24) {
                    // 3rd harmonic (+19, twelfth) or 4th harmonic (+24, double octave)
                    const minRatio = isExpected ? 0.18 : 0.55;
                    const singleBinDoubleOct =
                        !isExpected &&
                        diff === 24 &&
                        (st.hPeaks[2] || 0) < (st.hPeaks[1] || 0) * 0.06;
                    if (act < lowAct * minRatio || singleBinDoubleOct) {
                        isOvertoneArtifact = true;
                        break;
                    }
                }
            }

            if (isOvertoneArtifact) continue;

            let minThresh;
            if (expectedMidis) {
                minThresh = isExpected ? (expectedChordSoftVoice ? 0.048 : 0.12) : 0.36;
            } else if (strongPolyCount >= 3 && st.completeness >= 0.78) {
                minThresh = 0.12;
            } else {
                minThresh = st.completeness >= 0.70 ? 0.18 : 0.25;
            }

            if (rel >= minThresh) {
                acceptedMidis.push(midi);
                acceptedActs[midi] = act;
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

        // Physical 4-string polyphony cap
        if (frameAccepted.length > this.maxVoices) {
            frameAccepted.sort((a, b) => {
                const sa = a.act * (a.isExpected ? 1.5 : 1.0);
                const sb = b.act * (b.isExpected ? 1.5 : 1.0);
                return sb - sa;
            });
            frameAccepted.length = this.maxVoices;
            frameAccepted.sort((a, b) => a.midi - b.midi);
        }

        // Stage 6: Multi-Frame Hysteresis, Sustain Bridge, Unison-Beating Guard & Adaptive Strum-Aggregation
        const winRmsJump = winRms - this.prevWinRms;
        const minPrev2WinRms = Math.min(this.prevWinRms, this.prev2WinRms);
        const isRmsAttack =
            winRmsJump > Math.max(0.005, this.prevWinRms * 0.30) ||
            (
                minPrev2WinRms >= this.rmsGate * 1.1 &&
                winRms >= this.rmsGate * 1.8 &&
                winRms > this.prevWinRms * 1.03 &&
                (winRms - minPrev2WinRms) > Math.max(0.006, minPrev2WinRms * 0.26)
            );
        const normalizedFlux = spectralFlux / Math.max(0.01, winRms);
        const isBroadbandStrumBurst =
            winRms >= this.rmsGate * 2.5 &&
            spectralFlux >= 400.0 &&
            normalizedFlux >= 6500.0;
        if (isRmsAttack || isBroadbandStrumBurst) this.lastRmsAttackMs = now;
        const recentRmsAttack = (now - this.lastRmsAttackMs) <= 65;
        const isNonFallingWinRms = this.prevWinRms <= 1e-6 || winRms >= this.prevWinRms * 0.985;
        const isPluckAttack =
            isRmsAttack ||
            (isNonFallingWinRms && spectralFlux > Math.max(12.0, this.prevFlux * 1.55));
        const isStillRising = this.prevWinRms > 1e-6 && winRms > this.prevWinRms * 1.12;

        const frameKeySet = new Set(frameAccepted.map((n) => n.ki));
        const frameMidiSet = new Set(frameAccepted.map((n) => n.midi));
        const frameActMap = new Map(frameAccepted.map((n) => [n.midi, n.act]));
        const activeNotes = [];
        const rawOnsetNotes = [];

        // Sustain bridge for decaying/beating notes
        for (let ki = startKi; ki <= endKi; ki++) {
            if (!frameKeySet.has(ki)) {
                this.streakFrames[ki] = 0;
                this.keyH1Jumped[ki] = 0;
                if (this.activeHoldFrames[ki] > 0) {
                    // Keep sustain hold alive while a still-ringing string is temporarily outranked by the 4-voice cap
                    const stillVibrating =
                        currKeyH1[ki] >= 3.0 &&
                        this.prevKeyH1[ki] >= 3.0 &&
                        currKeyH1[ki] >= this.prevKeyH1[ki] * 0.72;
                    if (this.activeHoldFrames[ki] > 1 || !stillVibrating) {
                        this.activeHoldFrames[ki]--;
                    }
                    if (this.activeHoldFrames[ki] > 0 && winRms >= this.rmsGate * 1.45) {
                        const midi = ABS_MIN_MIDI + ki;
                        activeNotes.push(this._makeNoteObject(midi, 0.62, 0, 0, false));
                    } else if (this.activeHoldFrames[ki] === 0) {
                        this.keyStringFeat[ki] = null;
                    }
                } else {
                    this.keyStringFeat[ki] = null;
                }
                this.prev2KeyEnergy[ki] = this.prevKeyEnergy[ki];
                this.prevKeyEnergy[ki] *= 0.62;
            }
        }

        const bypassStrumBuffer = Boolean(
            (expectedMidis && expectedMidis.size === 1 && !isChordExpected) ||
            context.isChordExpected === false
        );

        const stage5ActiveNotes = [];

        for (let i = 0; i < frameAccepted.length; i++) {
            const item = frameAccepted[i];
            const { ki, midi, act, rel, cents, rawFreq } = item;

            const prevEnergy = this.prevKeyEnergy[ki];
            const prevMinEnergy = Math.min(prevEnergy, this.prev2KeyEnergy[ki]);
            const keyEnergyJump = act > Math.max(4.5, prevEnergy * 1.75);
            const h1Now = currKeyH1[ki];
            const h1Ref = Math.min(this.prevKeyH1[ki], this.prev2KeyH1[ki]);
            const h1MaxPrev = Math.max(this.prevKeyH1[ki], this.prev2KeyH1[ki]);
            const h1Jump = h1Now > Math.max(3.0, h1Ref * 1.28);
            this.prev2KeyEnergy[ki] = prevEnergy;
            this.prevKeyEnergy[ki] = act;

            if (this.streakFrames[ki] < 250) this.streakFrames[ki]++;
            if (this.streakFrames[ki] === 1) {
                this.keyH1Jumped[ki] = h1Jump ? 1 : 0;
            } else if (h1Now < this.prevKeyH1[ki] * 0.60 && !isRmsAttack) {
                // Fundamental collapsed >40% right after a 1-frame attack/body-thump spike (e.g., sympathetic C4 under C5)
                this.keyH1Jumped[ki] = 0;
            } else if (h1Jump) {
                this.keyH1Jumped[ki] = 1;
            }

            // Fast 1-frame confirmation ONLY for genuine score-expected target attacks (require global RMS
            // attack OR non-falling/strum-active per-pitch energy+h1 jump so decaying-tail ripples never fire early);
            // require 4 frames for unexpected body-thumps in single-note score-informed mode or near noise floor; 2 stable frames blind.
            let minFrames = 2;
            if (item.isExpected && (isRmsAttack || (keyEnergyJump && h1Jump && (this.strumActive || isNonFallingWinRms || recentRmsAttack)))) {
                minFrames = 1;
            } else if (bypassStrumBuffer && expectedMidis !== null && !item.isExpected) {
                minFrames = 4;
            } else if (!item.isExpected && winRms < this.rmsGate * 1.85 && !isRmsAttack) {
                minFrames = 4;
            }
            if (this.streakFrames[ki] < minFrames) continue;

            // Unison-beating, unmasked decaying overtone (+12 or +24), or re-emerging decaying-string guard:
            // A genuine new pluck injects fresh energy at that pitch's fundamental (h1 jump) or lifts winRms.
            // Also protects score-expected notes from firing phantom early onsets on monotonically decaying
            // residual ring-out when the playhead crosses into lookahead before a real strum (even if
            // quiet background spectralFlux flickers slightly while winRms is flat or falling).
            const lowKi = ki - 12;
            const lowKi24 = ki - 24;
            const lowRecentlyTriggered =
                (lowKi >= 0 && (now - this.lastNoteTriggerMs[lowKi] <= 450)) ||
                (lowKi24 >= 0 && (now - this.lastNoteTriggerMs[lowKi24] <= 450));
            const lowHeld =
                (lowKi >= 0 && this.activeHoldFrames[lowKi] > 0) ||
                (lowKi24 >= 0 && this.activeHoldFrames[lowKi24] > 0);
            const isBeatingOrDecayingOct =
                !item.isExpected &&
                (
                    (lowHeld && this.keyH1Jumped[ki] === 0 && winRms < this.prevWinRms * 0.98) ||
                    (lowKi24 >= 0 && this.activeHoldFrames[lowKi24] > 0 && !isRmsAttack) ||
                    (lowRecentlyTriggered && !isRmsAttack && !isStillRising && !this.strumActive && winRms <= this.prevWinRms * 1.02)
                );
            const isDecayingReentry =
                midi >= 60 &&
                this.keyH1Jumped[ki] === 0 &&
                !isRmsAttack &&
                !this.strumActive &&
                winRms <= this.prevWinRms * (item.isExpected ? 1.02 : 1.04);

            // Per-string re-attack detector for trailing strings in a staggered strum (or solo re-pluck
            // over ringing strings) where earlier strings already elevated global winRms so isPluckAttack is false.
            // Uses h1MaxPrev (not min) when blind/idle, and allows a 2-hop energy/h1 trough rise during an
            // active chord strum (`this.strumActive`) because the 4096-sample Blackman-Harris window ramps
            // a re-struck string over 2 hops (42 ms).
            const strongStringReattack =
                (
                    act > Math.max(12.0, prevEnergy * 2.4) &&
                    h1Now > Math.max(10.0, h1MaxPrev * 1.85) &&
                    (this.strumActive || isStillRising || recentRmsAttack || winRms >= this.prevWinRms * 0.96)
                ) ||
                (
                    (this.strumActive || recentRmsAttack) &&
                    item.isExpected &&
                    isChordExpected &&
                    (now - this.lastNoteTriggerMs[ki] >= 160) &&
                    act > Math.max(10.0, prevMinEnergy * 1.60) &&
                    h1Now > Math.max(8.0, h1Ref * 1.38)
                );

            const wasHeld = this.activeHoldFrames[ki] > 0;
            this.activeHoldFrames[ki] = 4; // ~85 ms sustain bridge across unison beating dips

            const cooldownMs = 90;
            let isNewNoteOn = false;
            const prevTriggerMs = this.lastNoteTriggerMs[ki];
            if (!isBeatingOrDecayingOct && !isDecayingReentry && now - prevTriggerMs > cooldownMs) {
                if (!wasHeld) {
                    isNewNoteOn = true;
                } else if (expectedMidis !== null && !item.isExpected) {
                    // A held non-expected ringing string (e.g. sympathetic open C4 vibrating while another string is plucked)
                    // must exhibit a strong independent per-string re-pluck rather than riding global isPluckAttack.
                    const strongNonExpectedReattack =
                        bypassStrumBuffer
                            ? (
                                h1Now > Math.max(18.0, h1MaxPrev * 2.8) &&
                                (keyStats[ki].hPeaks[2] || 0) >= h1Now * 0.12 &&
                                act > Math.max(14.0, prevEnergy * 2.4)
                            )
                            : (
                                strongStringReattack ||
                                (isPluckAttack && keyEnergyJump && h1Now > Math.max(10.0, h1MaxPrev * 2.5))
                            );
                    if (strongNonExpectedReattack) {
                        isNewNoteOn = true;
                    }
                } else if ((isPluckAttack && keyEnergyJump) || strongStringReattack) {
                    isNewNoteOn = true;
                }
                if (isNewNoteOn) {
                    this.lastNoteTriggerMs[ki] = now;
                }
            }

            // Classify same-pitch string/fret position on solo/duet notes (never force single-string on 3–4 string chords)
            const stringPos = frameAccepted.length <= 2
                ? this._classifyStringPosition(midi, ki, keyStats[ki], clean, isPeak)
                : null;

            const noteObj = this._makeNoteObject(midi, rel, cents, rawFreq, isNewNoteOn, stringPos);
            noteObj._act = act;
            noteObj._rel = rel;
            noteObj._prevTriggerMs = prevTriggerMs;
            noteObj._entryH1JumpRatio = h1Now / Math.max(1.0, h1MaxPrev);
            activeNotes.push(noteObj);
            stage5ActiveNotes.push(noteObj);
            if (isNewNoteOn) {
                rawOnsetNotes.push(noteObj);
            }
        }

        for (let ki = 0; ki < TOTAL_PITCHES; ki++) {
            this.prev2KeyH1[ki] = this.prevKeyH1[ki];
            this.prevKeyH1[ki] = currKeyH1[ki];
        }

        // Enforce 4-string physical cap on merged active notes too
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

        // Adaptive Strum-Aggregation State Machine (with transient body-thump pruning at flush)
        let emittedOnsets = [];
        if (bypassStrumBuffer) {
            // Single-note melody mode: 0 ms extra delay!
            if (this.strumActive && this.strumBuffer.size > 0) {
                emittedOnsets = this._flushStrumBuffer(now, frameMidiSet, expectedMidis, false, false);
            }
            if (rawOnsetNotes.length > 0) {
                this.lastRmsAttackMs = -1e9;
            }
            for (let i = 0; i < rawOnsetNotes.length; i++) {
                rawOnsetNotes[i].onsetDelayMs = 0;
                emittedOnsets.push(rawOnsetNotes[i]);
            }
        } else {
            // Add any newly triggered notes into the strum aggregation buffer
            if (rawOnsetNotes.length > 0) {
                if (!this.strumActive) {
                    this.strumActive = true;
                    this.strumHadAttack = Boolean(isRmsAttack || recentRmsAttack);
                    this.strumMinWinRms = winRms;
                    this.strumEntryWinRms = winRms;
                    this.strumPeakWinRms = winRms;
                    this.strumStartMs = now;
                    this.strumBuffer.clear();
                    this.strumMeta.clear();
                    this.strumActiveSeen.clear();
                } else {
                    if (winRms < this.strumMinWinRms) this.strumMinWinRms = winRms;
                    if (winRms > this.strumPeakWinRms) this.strumPeakWinRms = winRms;
                    // If a quiet pre-strum finger noise opened the buffer during decay (!strumHadAttack)
                    // and a genuine loud RMS strum attack now arrives, re-anchor strumStartMs so pre-strum
                    // noise cannot drag the real chord timestamp 140 ms early or leak stale chord voices.
                    if (
                        !this.strumHadAttack &&
                        isRmsAttack &&
                        now - this.strumStartMs >= 40 &&
                        winRms > Math.max(this.rmsGate * 3.0, this.strumMinWinRms * 1.8)
                    ) {
                        this.strumStartMs = now;
                        this.strumEntryWinRms = winRms;
                        this.strumPeakWinRms = winRms;
                        this.strumActiveSeen.clear();
                        for (const mOld of Array.from(this.strumBuffer.keys())) {
                            if (!frameMidiSet.has(mOld)) {
                                const oldMeta = this.strumMeta.get(mOld);
                                const oldKi = mOld - ABS_MIN_MIDI;
                                if (oldMeta && oldKi >= 0 && oldKi < TOTAL_PITCHES && Number.isFinite(oldMeta.prevTriggerMs)) {
                                    this.lastNoteTriggerMs[oldKi] = oldMeta.prevTriggerMs;
                                }
                                this.strumBuffer.delete(mOld);
                                this.strumMeta.delete(mOld);
                            }
                        }
                    }
                    if (
                        isRmsAttack ||
                        (winRms >= this.strumMinWinRms * 1.45 && winRms > this.prevWinRms * 1.08 && winRms >= this.rmsGate * 2.2)
                    ) {
                        this.strumHadAttack = true;
                    }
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
                            lastAct: n._act || 0,
                            prevTriggerMs: Number.isFinite(n._prevTriggerMs) ? n._prevTriggerMs : -1e9,
                            entryH1JumpRatio: n._entryH1JumpRatio || 0
                        });
                    } else {
                        const meta = this.strumMeta.get(n.midi);
                        meta.lastSeenMs = now;
                        meta.seenFrames++;
                        if ((n._entryH1JumpRatio || 0) > (meta.entryH1JumpRatio || 0)) {
                            meta.entryH1JumpRatio = n._entryH1JumpRatio || 0;
                        }
                    }
                }
                this.strumLastAddedMs = now;
            }

            if (this.strumActive) {
                if (winRms < this.strumMinWinRms) this.strumMinWinRms = winRms;
                if (winRms > this.strumPeakWinRms) this.strumPeakWinRms = winRms;
                const isGradualStrumRise =
                    winRms >= this.strumMinWinRms * 1.45 &&
                    winRms > this.prevWinRms * 1.08 &&
                    winRms >= this.rmsGate * 2.2;
                if (isRmsAttack || isGradualStrumRise) {
                    if (
                        !this.strumHadAttack &&
                        isRmsAttack &&
                        now - this.strumStartMs >= 40 &&
                        winRms > Math.max(this.rmsGate * 3.0, this.strumMinWinRms * 1.8)
                    ) {
                        this.strumStartMs = now;
                        this.strumEntryWinRms = winRms;
                        this.strumPeakWinRms = winRms;
                        this.strumActiveSeen.clear();
                        for (const mOld of Array.from(this.strumBuffer.keys())) {
                            if (!frameMidiSet.has(mOld)) {
                                const oldMeta = this.strumMeta.get(mOld);
                                const oldKi = mOld - ABS_MIN_MIDI;
                                if (oldMeta && oldKi >= 0 && oldKi < TOTAL_PITCHES && Number.isFinite(oldMeta.prevTriggerMs)) {
                                    this.lastNoteTriggerMs[oldKi] = oldMeta.prevTriggerMs;
                                }
                                this.strumBuffer.delete(mOld);
                                this.strumMeta.delete(mOld);
                            }
                        }
                    }
                    this.strumHadAttack = true;
                }
                // Record currently-active Stage-5 voices during this strum so already-held chord strings
                // struck gently in repeated-chord patterns (D-D-U-U-D-U) are not dropped at flush.
                for (let i = 0; i < stage5ActiveNotes.length; i++) {
                    const sn = stage5ActiveNotes[i];
                    const prevSeen = this.strumActiveSeen.get(sn.midi);
                    if (!prevSeen) {
                        this.strumActiveSeen.set(sn.midi, {
                            seenFrames: 1,
                            peakRel: sn._rel || 0,
                            noteObj: sn
                        });
                    } else {
                        prevSeen.seenFrames++;
                        if ((sn._rel || 0) > prevSeen.peakRel) {
                            prevSeen.peakRel = sn._rel || 0;
                            prevSeen.noteObj = sn;
                        }
                    }
                }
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
                const fullFourStringStrum =
                    aliveMidis.size >= 4 && !isStillRising && !hasAdjSemitone && elapsed >= 64;
                // In blind single-note play (1 alive note, settled envelope), flush early at ~42 ms
                const blindSingleSettled =
                    !expectedMidis &&
                    !isChordExpected &&
                    aliveMidis.size === 1 &&
                    frameAccepted.length === 1 &&
                    !isPluckAttack &&
                    !isStillRising &&
                    elapsed >= 42;
                const windowExpired = elapsed >= this.strumWindowMs;

                if (allExpectedCaptured || fullFourStringStrum || blindSingleSettled || windowExpired) {
                    emittedOnsets = this._flushStrumBuffer(now, frameMidiSet, expectedMidis, allExpectedCaptured, isChordExpected);
                }
            }
        }

        // Deduplicate & sort emittedOnsets
        if (emittedOnsets.length > 1) {
            const seen = new Map();
            for (let i = 0; i < emittedOnsets.length; i++) {
                seen.set(emittedOnsets[i].midi, emittedOnsets[i]);
            }
            emittedOnsets = Array.from(seen.values()).sort((a, b) => a.midi - b.midi);
        }

        this.prevRms = rms;
        this.prev2WinRms = this.prevWinRms;
        this.prevWinRms = winRms;
        this.prevFlux = spectralFlux;

        // Live chromatic / open-string tuner readout
        const tunerNote = this._estimateTuner(clean, isPeak, maxClean, activeNotes);

        const debugInfo = {
            tuning: this.tuning,
            spectralFlatness: Math.round(spectralFlatness * 1000) / 1000,
            hnrDb: Math.round(hnrDb * 10) / 10,
            peakEnergyRatio: Math.round(peakEnergyRatio * 1000) / 1000,
            spectralFlux: Math.round(spectralFlux * 10) / 10,
            isPluckTransient: false,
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
        const detectedChord = identifyUkuleleChord(activeMidis);

        const primary =
            emittedOnsets.length > 0
                ? emittedOnsets[emittedOnsets.length - 1]
                : effectiveActive.reduce((best, cur) => (cur.confidence > best.confidence ? cur : best), effectiveActive[0]);

        const onsetDelayMs = emittedOnsets.length > 0
            ? emittedOnsets.reduce((mx, n) => Math.max(mx, n.onsetDelayMs || 0), 0)
            : 0;

        return {
            silence: false,
            rms,
            // Piano-compatible fields (used by mic.js & app.js)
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
            // Ukulele-specific fields (polychord, strum aggregation & real-time G-C-E-A tuner)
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
