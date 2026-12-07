/**
 * Soothing Stereo Acoustic Guide Sampler (`AcousticGuideSampler`)
 *
 * Plays realistic, warm, conservatory-grade Play-Along ON guide notes and strums
 * for Piano, Ukulele, and Acoustic Guitar inside the app's ONE shared `AudioContext`:
 * - Uses vendored Apache-2.0 `SpessaSynth` (`WorkletSynthesizer`) + strict-MIT stereo
 *   `assets/soundfonts/studio_band.sf3` (`MuseScore_General.sf3` v0.2):
 *     * Piano   -> Channel 0, Bank 0, Program 0  (Stereo Acoustic Grand Piano)
 *     * Ukulele -> Channel 1, Bank 0, Program 24 (Warm Acoustic Nylon Guitar — soothing concert uke tone)
 *     * Guitar  -> Channel 2, Bank 0, Program 25 (Warm Acoustic Steel-String Guitar)
 *     * Audition (`ignoreMute: true`) -> Channel 3 (dynamic program, bypasses muted synth bus)
 * - Routes each instrument through a soothing studio acoustic mastering chain:
 *     * Click-free 30 ms release gate (`GainNode`) + calibrated dynamic makeup gain
 *     * Warm acoustic body EQ (`+1.5..1.6 dB` peaking @ `205..240 Hz`)
 *     * Gentle anti-harshness upper-mid dip (`-1.6 dB` @ `3400 Hz`)
 *     * Velvet low-pass shelf (`5.3–6.0 kHz`, `Q = 0.6`, removing digital fizz)
 *     * Built-in procedural stereo conservatory wood-room `ConvolverNode` reverb
 *       (zero external IR file — asymmetric early reflections + frequency-damped velvet tail, ~19–21% wet send)
 *     * Gentle `DynamicsCompressorNode` soft-limiter so chords & 6-string strums never clip
 * - Connects per-instrument studio outputs directly into each synth's `masterGain` (via SpessaSynth
 *   dry channel outputs `connectChannel`) so `synth.setVolume()`, `synth.setMuted()`, and live
 *   `AnalyserNode` metering on `synth.masterGain` capture 100% of Play-Along audio!
 * - 100% headless `jsc -m` safe (cleanly reports `isReady() === false` without throwing when Web Audio/Worklet is absent).
 * - Exact 30 ms fade-out on `stopAll()` with `getActiveVoiceCount() === 0` synchronously on return.
 */

import {
    SPESSASYNTH_VENDOR_CONFIG,
    loadSpessaSynthModule,
    fetchSoundFontCached,
    ensureSpessaWorkletRegistered
} from "./sampled_band_engine.js";

export const GUIDE_INSTRUMENT_PRESETS = {
    piano: {
        channel: 0,
        bank: 0,
        program: 0,
        makeupGain: 4.80,
        bodyFreqHz: 220,
        bodyGainDb: 1.5,
        lowpassHz: 5800,
        wetSend: 0.21,
        defaultStaggerDownSec: 0.0,
        defaultStaggerUpSec: 0.0,
        minRingSec: 0.28,
        ringMultiplier: 1.15
    },
    ukulele: {
        channel: 1,
        bank: 0,
        program: 24,
        makeupGain: 4.40,
        bodyFreqHz: 240,
        bodyGainDb: 1.6,
        lowpassHz: 5300,
        wetSend: 0.19,
        defaultStaggerDownSec: 0.015,
        defaultStaggerUpSec: 0.012,
        minRingSec: 0.30,
        ringMultiplier: 1.25
    },
    guitar: {
        channel: 2,
        bank: 0,
        program: 25,
        makeupGain: 4.40,
        bodyFreqHz: 205,
        bodyGainDb: 1.6,
        lowpassHz: 6000,
        wetSend: 0.20,
        defaultStaggerDownSec: 0.014,
        defaultStaggerUpSec: 0.011,
        minRingSec: 0.36,
        ringMultiplier: 1.35
    },
    audition: {
        channel: 3,
        bank: 0,
        program: 24,
        makeupGain: 4.40,
        bodyFreqHz: 220,
        bodyGainDb: 1.5,
        lowpassHz: 5600,
        wetSend: 0.20,
        defaultStaggerDownSec: 0.014,
        defaultStaggerUpSec: 0.011,
        minRingSec: 0.35,
        ringMultiplier: 1.30
    }
};

// Open MIDI pitches in tab order for strum normalization
const UKULELE_TAB_OPEN_MIDIS = [69, 64, 60, 67];
const GUITAR_TAB_OPEN_MIDIS = [64, 59, 55, 50, 45, 40];

// Singleton cache per AudioContext so Piano, Ukulele & Guitar share ONE WorkletSynthesizer + ONE room IR
const _sharedSamplerByCtx = typeof WeakMap !== "undefined" ? new WeakMap() : new Map();
const _roomIRCacheByCtx = typeof WeakMap !== "undefined" ? new WeakMap() : new Map();

function _hasBrowserTimer() {
    return typeof setTimeout === "function" && typeof clearTimeout === "function";
}

function _normalizeInstrument(inst) {
    const s = String(inst || "piano").trim().toLowerCase();
    if (s === "ukulele" || s === "uke") return "ukulele";
    if (s === "guitar" || s === "acoustic_guitar") return "guitar";
    return "piano";
}

/**
 * Generates a warm, smooth procedural stereo acoustic conservatory room Impulse Response
 * (zero external file — early reflections + progressively low-pass damped diffuse tail).
 * Cached once per `AudioContext`.
 */
export function createStudioRoomImpulseResponse(ctx, options = {}) {
    if (!ctx || typeof ctx.createBuffer !== "function") return null;
    if (!options.forceRebuild && _roomIRCacheByCtx.has(ctx)) {
        return _roomIRCacheByCtx.get(ctx);
    }

    const sr = Number.isFinite(ctx.sampleRate) && ctx.sampleRate > 8000 ? ctx.sampleRate : 44100;
    const durationSec = Number.isFinite(options.durationSec) ? Math.max(0.4, Math.min(2.4, options.durationSec)) : 1.15;
    const length = Math.max(256, Math.floor(sr * durationSec));

    let irBuffer;
    try {
        irBuffer = ctx.createBuffer(2, length, sr);
    } catch (_) {
        return null;
    }

    const chL = irBuffer.getChannelData(0);
    const chR = irBuffer.getChannelData(1);

    // 1. Asymmetric studio wood-room early reflections (7 ms .. 48 ms)
    const earlyReflections = [
        { ms: 7.4,  gL: 0.42,  gR: 0.18 },
        { ms: 11.2, gL: 0.16,  gR: -0.39 },
        { ms: 15.8, gL: -0.34, gR: 0.24 },
        { ms: 20.5, gL: 0.22,  gR: 0.31 },
        { ms: 26.1, gL: -0.26, gR: -0.19 },
        { ms: 31.7, gL: 0.18,  gR: -0.25 },
        { ms: 37.9, gL: -0.21, gR: 0.17 },
        { ms: 43.6, gL: 0.14,  gR: 0.19 },
        { ms: 48.2, gL: -0.13, gR: -0.14 }
    ];

    // Spread each early reflection across a tiny 4-sample warm wood kernel (avoids metallic comb clicks)
    const kernel = [0.22, 0.48, 0.24, 0.06];
    for (let i = 0; i < earlyReflections.length; i++) {
        const er = earlyReflections[i];
        const baseIdx = Math.floor((er.ms / 1000) * sr);
        for (let k = 0; k < kernel.length; k++) {
            const idx = baseIdx + k;
            if (idx >= 0 && idx < length) {
                chL[idx] += er.gL * kernel[k];
                chR[idx] += er.gR * kernel[k];
            }
        }
    }

    // 2. Smooth frequency-damped diffuse stereo tail (20 ms .. end, RT60 ~ 0.92 s)
    let seedL = 0x2468ace1;
    let seedR = 0x9e3779b9;
    let lpL = 0;
    let lpR = 0;
    const preDelaySamples = Math.floor(sr * 0.018);
    const fadeInSamples = Math.max(1, Math.floor(sr * 0.022));
    const fadeOutSamples = Math.max(1, Math.floor(sr * 0.14));
    const decayTau = durationSec * 0.30; // smooth natural RT60 ~ 0.9s

    for (let i = preDelaySamples; i < length; i++) {
        seedL = (seedL * 1664525 + 1013904223) >>> 0;
        seedR = (seedR * 1664525 + 1013904223) >>> 0;
        const wL = (seedL / 0x80000000) - 1.0;
        const wR = (seedR / 0x80000000) - 1.0;

        const tSec = (i - preDelaySamples) / sr;
        const progress = tSec / Math.max(0.1, durationSec);
        // Progressively warmer low-pass damping as tail decays (simulates wood & air HF absorption)
        const alpha = Math.max(0.10, 0.36 * (1 - 0.65 * progress));
        lpL += alpha * (wL - lpL);
        lpR += alpha * (wR - lpR);

        let env = Math.exp(-tSec / decayTau);
        const relIdx = i - preDelaySamples;
        if (relIdx < fadeInSamples) {
            env *= relIdx / fadeInSamples;
        }
        if (i > length - fadeOutSamples) {
            env *= (length - i) / fadeOutSamples;
        }

        // Slight L/R cross-blend (12%) keeps room spacious without hollow stereo hole
        const tailL = (lpL * 0.88 + lpR * 0.12) * env * 0.34;
        const tailR = (lpR * 0.88 + lpL * 0.12) * env * 0.34;
        chL[i] += tailL;
        chR[i] += tailR;
    }

    // 3. RMS-normalize IR energy so wetSend = 0.20 yields exact ~20% pleasant room bloom
    let energy = 0;
    for (let i = 0; i < length; i++) {
        energy += chL[i] * chL[i] + chR[i] * chR[i];
    }
    const normFactor = energy > 1e-8 ? (0.42 / Math.sqrt(energy / 2)) : 1.0;
    for (let i = 0; i < length; i++) {
        chL[i] *= normFactor;
        chR[i] *= normFactor;
    }

    if (!options.forceRebuild) {
        _roomIRCacheByCtx.set(ctx, irBuffer);
    }
    return irBuffer;
}

/**
 * Returns the single shared `AcousticGuideSampler` instance bound to `ctx` so Piano,
 * Ukulele, and Guitar Play-Along guides reuse ONE `WorkletSynthesizer` + ONE SF3 bank.
 */
export function getSharedAcousticGuideSampler(ctx, options = {}) {
    if (!ctx) return null;
    let sampler = _sharedSamplerByCtx.get(ctx);
    if (!sampler) {
        sampler = new AcousticGuideSampler(options);
        sampler.attachContext(ctx);
        _sharedSamplerByCtx.set(ctx, sampler);
    }
    return sampler;
}

export class AcousticGuideSampler {
    constructor(options = {}) {
        this.ctx = null;
        this.outputNode = null;
        this.masterGain = null;
        this.soundfontUrl = options.soundfontUrl || SPESSASYNTH_VENDOR_CONFIG.defaultSoundfontUrl;

        // SpessaSynth WorkletSynthesizer state
        this._sf3Synth = null;
        this._sf3InitPromise = null;
        this.sf3Ready = false;
        this.sf3Loading = false;
        this.sf3Error = null;
        this._channelPrograms = new Map();

        // Per-instrument soothing studio audio chains (piano, ukulele, guitar, audition, standalone)
        this._chains = new Map(); // key -> { input, gateGain, makeupGain, bodyEQ, dipEQ, lowpass, dryGain, wetSend, convolver, wetLPF, limiter, destNode, mutedUntilRestart, deferredStopTimer }
        this._registeredTargets = new Map(); // instrument -> targetGainNode
        this._roomIR = null;

        // Active voice & timer tracking (for exact 30 ms release and getActiveVoiceCount() === 0)
        this._activeNotes = new Map(); // "ch:midi" -> { instrument, channel, midi, endAudioTime }
        this._pendingOnTimers = new Set();
        this._noteOffTimersByKey = new Map(); // "ch:midi" -> timeoutId
        this._globalDeferredStopTimer = null;

        this.stats = {
            notesPlayed: 0,
            strumsPlayed: 0,
            stopAllCalls: 0,
            sf3Loads: 0
        };
    }

    attachContext(ctx, outputNode = null) {
        if (!ctx || typeof ctx.createGain !== "function") return;
        const sameCtx = this.ctx === ctx;
        this.ctx = ctx;
        if (outputNode) {
            this.outputNode = outputNode;
        } else if (!this.outputNode && ctx.destination) {
            this.outputNode = ctx.destination;
        }

        if (!sameCtx) {
            this._sf3Synth = null;
            this._sf3InitPromise = null;
            this.sf3Ready = false;
            this.sf3Loading = false;
            this.sf3Error = null;
            this._channelPrograms.clear();
            this._chains.clear();
            this._roomIR = null;
            this.masterGain = this.ctx.createGain();
            this._setParam(this.masterGain.gain, 1.0, this.ctx.currentTime || 0);
            if (this.outputNode) {
                try { this.masterGain.connect(this.outputNode); } catch (_) {}
            }
        }
    }

    /**
     * Registers a target synth `masterGain` for `"piano"`, `"ukulele"`, or `"guitar"` so that
     * instrument's stereo SF3 + soothing room-reverb chain feeds directly into that synth's `masterGain`!
     */
    registerInstrumentOutput(instrument, targetNode) {
        const inst = _normalizeInstrument(instrument);
        if (!targetNode || !this.ctx) return null;
        this._registeredTargets.set(inst, targetNode);

        // Rebuild chain for this instrument targeting the synth's masterGain
        const chain = this._ensureStudioChain(inst, targetNode);

        // If WorkletSynthesizer is already live, wire its dedicated dry stereo channel right away
        if (this._sf3Synth && chain) {
            this._connectSynthChannels();
        }
        return chain;
    }

    _ensureStudioChain(key, targetNode) {
        if (!this.ctx || !targetNode) return null;
        const existing = this._chains.get(key);
        if (existing && existing.destNode === targetNode) {
            return existing;
        }
        if (existing) {
            try { existing.limiter.disconnect(); } catch (_) {}
            try { existing.input.disconnect(); } catch (_) {}
        }

        const preset = GUIDE_INSTRUMENT_PRESETS[key] || GUIDE_INSTRUMENT_PRESETS.piano;
        const now = this.ctx.currentTime || 0;

        // 1. Input & 30ms release gate
        const gateGain = this.ctx.createGain();
        this._setParam(gateGain.gain, 1.0, now);

        // 2. Calibrated makeup gain for natural dynamic range of MuseScore_General stereo samples
        const makeupGain = this.ctx.createGain();
        this._setParam(makeupGain.gain, preset.makeupGain || 2.4, now);
        gateGain.connect(makeupGain);

        // 3. Soothing studio acoustic EQ chain (warm body + smooth anti-harshness dip + velvet lowpass)
        let toneOut = makeupGain;
        let bodyEQ = null;
        let dipEQ = null;
        let lowpass = null;
        if (typeof this.ctx.createBiquadFilter === "function") {
            bodyEQ = this.ctx.createBiquadFilter();
            bodyEQ.type = "peaking";
            this._setParam(bodyEQ.frequency, preset.bodyFreqHz || 220, now);
            this._setParam(bodyEQ.Q, 0.85, now);
            this._setParam(bodyEQ.gain, preset.bodyGainDb || 1.5, now);

            dipEQ = this.ctx.createBiquadFilter();
            dipEQ.type = "peaking";
            this._setParam(dipEQ.frequency, 3400, now);
            this._setParam(dipEQ.Q, 1.1, now);
            this._setParam(dipEQ.gain, -1.6, now);

            lowpass = this.ctx.createBiquadFilter();
            lowpass.type = "lowpass";
            this._setParam(lowpass.frequency, preset.lowpassHz || 5600, now);
            this._setParam(lowpass.Q, 0.60, now);

            makeupGain.connect(bodyEQ);
            bodyEQ.connect(dipEQ);
            dipEQ.connect(lowpass);
            toneOut = lowpass;
        }

        // 4. Gentle soft-limiter (DynamicsCompressorNode) so polyphonic chords & strums never clip
        let limiter = null;
        let busOut = targetNode;
        if (typeof this.ctx.createDynamicsCompressor === "function") {
            try {
                limiter = this.ctx.createDynamicsCompressor();
                this._setParam(limiter.threshold, -8.0, now);
                this._setParam(limiter.knee, 14.0, now);
                this._setParam(limiter.ratio, 3.2, now);
                this._setParam(limiter.attack, 0.008, now);
                this._setParam(limiter.release, 0.14, now);
                limiter.connect(targetNode);
                busOut = limiter;
            } catch (_) {
                limiter = null;
                busOut = targetNode;
            }
        }

        // 5. Parallel Dry + Procedural Stereo Conservatory Room ConvolverNode Reverb (~19-21% wet send)
        const dryGain = this.ctx.createGain();
        this._setParam(dryGain.gain, 0.84, now);
        toneOut.connect(dryGain);
        dryGain.connect(busOut);

        let wetSend = null;
        let convolver = null;
        let wetLPF = null;
        if (typeof this.ctx.createConvolver === "function") {
            try {
                if (!this._roomIR) {
                    this._roomIR = createStudioRoomImpulseResponse(this.ctx);
                }
                if (this._roomIR) {
                    wetSend = this.ctx.createGain();
                    this._setParam(wetSend.gain, preset.wetSend || 0.20, now);

                    convolver = this.ctx.createConvolver();
                    convolver.normalize = false; // Already RMS-normalized in createStudioRoomImpulseResponse
                    convolver.buffer = this._roomIR;

                    toneOut.connect(wetSend);
                    wetSend.connect(convolver);

                    if (typeof this.ctx.createBiquadFilter === "function") {
                        wetLPF = this.ctx.createBiquadFilter();
                        wetLPF.type = "lowpass";
                        this._setParam(wetLPF.frequency, 3100, now);
                        this._setParam(wetLPF.Q, 0.60, now);
                        convolver.connect(wetLPF);
                        wetLPF.connect(busOut);
                    } else {
                        convolver.connect(busOut);
                    }
                }
            } catch (_) {
                wetSend = null;
                convolver = null;
                wetLPF = null;
            }
        }

        const chain = {
            key,
            input: gateGain,
            gateGain,
            makeupGain,
            bodyEQ,
            dipEQ,
            lowpass,
            dryGain,
            wetSend,
            convolver,
            wetLPF,
            limiter: limiter || dryGain,
            destNode: targetNode,
            mutedUntilRestart: false
        };
        this._chains.set(key, chain);
        return chain;
    }

    _canUseAudioWorklet() {
        return Boolean(
            typeof window !== "undefined" &&
            typeof fetch === "function" &&
            typeof AudioWorkletNode === "function" &&
            this.ctx &&
            this.ctx.audioWorklet &&
            typeof this.ctx.audioWorklet.addModule === "function"
        );
    }

    isReady() {
        return Boolean(this.sf3Ready && this._sf3Synth && this.ctx);
    }

    preload(soundfontUrl = this.soundfontUrl) {
        return this.load(soundfontUrl);
    }

    /**
     * Dynamically loads vendored SpessaSynth + stereo `studio_band.sf3` ONCE per AudioContext
     * (reusing the cached SF3 ArrayBuffer shared with `SampledBandEngine`).
     * Headless `jsc -m` safe (returns `{ ready: false, mode: "fallback" }` without throwing).
     */
    async load(soundfontUrl = this.soundfontUrl) {
        const targetUrl = soundfontUrl || SPESSASYNTH_VENDOR_CONFIG.defaultSoundfontUrl;
        this.soundfontUrl = targetUrl;

        if (!this._canUseAudioWorklet()) {
            this.sf3Ready = false;
            this.sf3Loading = false;
            return { ready: false, mode: "fallback" };
        }

        if (this.sf3Ready && this._sf3Synth) {
            return { ready: true, mode: "sf3" };
        }

        if (this._sf3InitPromise) {
            return this._sf3InitPromise;
        }

        this.sf3Loading = true;
        this.sf3Error = null;

        this._sf3InitPromise = (async () => {
            try {
                if (this.ctx && this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
                    try { await this.ctx.resume(); } catch (_) {}
                }

                const [mod, sfBuf] = await Promise.all([
                    loadSpessaSynthModule(),
                    fetchSoundFontCached(targetUrl)
                ]);

                if (!mod || !sfBuf || !this.ctx) {
                    this.sf3Ready = false;
                    this.sf3Loading = false;
                    return { ready: false, mode: "fallback" };
                }

                await ensureSpessaWorkletRegistered(this.ctx);

                let synthInstance = null;
                if (mod.WorkletSynthesizer) {
                    synthInstance = new mod.WorkletSynthesizer(this.ctx, {
                        convolverMode: false,
                        eventsEnabled: false
                    });
                    if (synthInstance.isReady && typeof synthInstance.isReady.then === "function") {
                        await synthInstance.isReady;
                    }
                    if (synthInstance.soundBankManager && typeof synthInstance.soundBankManager.addSoundBank === "function") {
                        await synthInstance.soundBankManager.addSoundBank(sfBuf.slice(0), "guide");
                    } else if (typeof synthInstance.loadSoundBank === "function") {
                        await synthInstance.loadSoundBank(sfBuf.slice(0), "guide");
                    }
                } else {
                    const WorkletSynthCtor = mod.Synthetizer || mod.default;
                    if (!WorkletSynthCtor) {
                        throw new Error("SpessaSynth constructor not found");
                    }
                    const fallbackChain = this._ensureStudioChain("standalone", this.masterGain || this.ctx.destination);
                    synthInstance = new WorkletSynthCtor(fallbackChain.input, sfBuf.slice(0));
                    if (synthInstance.isReady && typeof synthInstance.isReady.then === "function") {
                        await synthInstance.isReady;
                    }
                }

                this._sf3Synth = synthInstance;
                this._channelPrograms.clear();
                this._connectSynthChannels();
                this._configureDefaultChannels();

                this.sf3Ready = true;
                this.sf3Loading = false;
                this.sf3Error = null;
                this.stats.sf3Loads++;
                return { ready: true, mode: "sf3" };
            } catch (err) {
                this.sf3Ready = false;
                this.sf3Loading = false;
                this.sf3Error = err && err.message ? err.message : String(err);
                this._sf3InitPromise = null;
                return { ready: false, mode: "fallback", error: this.sf3Error };
            }
        })();

        return this._sf3InitPromise;
    }

    _connectSynthChannels() {
        if (!this._sf3Synth || !this.ctx) return;

        // Prefer per-channel dry routing (`connectChannel`) when available so each synth's `masterGain`
        // receives its own soothing EQ + stereo conservatory room ConvolverNode + soft-limiter output!
        const supportsPerChannel = typeof this._sf3Synth.connectChannel === "function";

        if (supportsPerChannel && this._registeredTargets.size > 0) {
            try { this._sf3Synth.disconnect(); } catch (_) {}
            for (const [inst, targetNode] of this._registeredTargets.entries()) {
                const preset = GUIDE_INSTRUMENT_PRESETS[inst];
                if (!preset) continue;
                const chain = this._ensureStudioChain(inst, targetNode);
                if (chain) {
                    try {
                        this._sf3Synth.connectChannel(chain.input, preset.channel);
                    } catch (_) {}
                }
            }
            // Dedicated audition channel (ch 3) for `ignoreMute: true` Chord How-To audition
            const auditionDest = this.outputNode || this.ctx.destination;
            if (auditionDest) {
                const audChain = this._ensureStudioChain("audition", auditionDest);
                if (audChain) {
                    try {
                        this._sf3Synth.connectChannel(audChain.input, GUIDE_INSTRUMENT_PRESETS.audition.channel);
                    } catch (_) {}
                }
            }
            return;
        }

        // Standalone fallback routing (all channels through one studio chain -> masterGain -> destination)
        const standaloneDest = this.masterGain || this.outputNode || this.ctx.destination;
        if (standaloneDest) {
            const chain = this._ensureStudioChain("standalone", standaloneDest);
            if (chain && typeof this._sf3Synth.connect === "function") {
                try { this._sf3Synth.disconnect(); } catch (_) {}
                try { this._sf3Synth.connect(chain.input); } catch (_) {}
            }
        }
    }

    _configureDefaultChannels() {
        if (!this._sf3Synth) return;
        const setups = [
            { ch: GUIDE_INSTRUMENT_PRESETS.piano.channel, bank: GUIDE_INSTRUMENT_PRESETS.piano.bank, prog: GUIDE_INSTRUMENT_PRESETS.piano.program },
            { ch: GUIDE_INSTRUMENT_PRESETS.ukulele.channel, bank: GUIDE_INSTRUMENT_PRESETS.ukulele.bank, prog: GUIDE_INSTRUMENT_PRESETS.ukulele.program },
            { ch: GUIDE_INSTRUMENT_PRESETS.guitar.channel, bank: GUIDE_INSTRUMENT_PRESETS.guitar.bank, prog: GUIDE_INSTRUMENT_PRESETS.guitar.program },
            { ch: GUIDE_INSTRUMENT_PRESETS.audition.channel, bank: GUIDE_INSTRUMENT_PRESETS.audition.bank, prog: GUIDE_INSTRUMENT_PRESETS.audition.program }
        ];
        for (let i = 0; i < setups.length; i++) {
            this._applyChannelSetup(setups[i].ch, setups[i].bank, setups[i].prog);
        }
    }

    _applyChannelSetup(channel, bank, program) {
        if (!this._sf3Synth) return;
        const key = `${bank}:${program}`;
        if (this._channelPrograms.get(channel) === key) return;
        this._channelPrograms.set(channel, key);
        try {
            if (typeof this._sf3Synth.controllerChange === "function") {
                this._sf3Synth.controllerChange(channel, 0, bank & 127); // Bank Select MSB
                this._sf3Synth.controllerChange(channel, 32, 0);          // Bank Select LSB
                this._sf3Synth.controllerChange(channel, 7, 120);         // Channel Volume
                this._sf3Synth.controllerChange(channel, 11, 127);        // Expression
                this._sf3Synth.controllerChange(channel, 91, 0);          // Dry (reverb handled by our warm ConvolverNode!)
                this._sf3Synth.controllerChange(channel, 93, 0);          // Clean dry stereo (no metallic chorus)
            }
            if (typeof this._sf3Synth.programChange === "function") {
                this._sf3Synth.programChange(channel, program & 127);
            }
        } catch (_) {}
    }

    _ensureChainUnmuted(chainKey) {
        if (this._globalDeferredStopTimer !== null) {
            if (_hasBrowserTimer()) clearTimeout(this._globalDeferredStopTimer);
            this._globalDeferredStopTimer = null;
            if (this._sf3Synth && typeof this._sf3Synth.stopAll === "function") {
                try { this._sf3Synth.stopAll(true); } catch (_) {}
                this._channelPrograms.clear();
            }
        }

        const chain = this._chains.get(chainKey) || this._chains.get("standalone");
        if (!chain || !chain.mutedUntilRestart || !this.ctx || !chain.gateGain) return;
        const now = this.ctx.currentTime || 0;
        this._cancelParam(chain.gateGain.gain, now);
        this._setParam(chain.gateGain.gain, 1.0, now);
        chain.mutedUntilRestart = false;
    }

    /**
     * Plays a single realistic soothing guide note via stereo SF3 + studio acoustic chain.
     * Returns `true` if played via SF3, or `false` if SF3 is still loading (caller uses warm Web Audio fallback).
     */
    playGuideNote(instrument, midi, duration = 0.65, velocity = 0.8, whenSec = null, options = {}) {
        if (!this.isReady()) return false;
        const inst = _normalizeInstrument(instrument);
        const preset = GUIDE_INSTRUMENT_PRESETS[inst] || GUIDE_INSTRUMENT_PRESETS.piano;
        const useAuditionCh = Boolean(options && options.useAuditionChannel && this._registeredTargets.size > 0);
        const ch = useAuditionCh ? GUIDE_INSTRUMENT_PRESETS.audition.channel : preset.channel;
        const chainKey = useAuditionCh ? "audition" : (this._chains.has(inst) ? inst : "standalone");

        const safeMidi = Math.max(21, Math.min(108, Math.round(Number(midi) || 60)));
        const safeVel = Math.max(0.05, Math.min(1.0, Number(velocity) || 0.8));
        const safeDur = Math.max(preset.minRingSec || 0.25, (Number(duration) || 0.65) * (preset.ringMultiplier || 1.15));

        // Soothing expressive velocity curve (avoids harsh fortissimo hammer/pick slap)
        const vel127 = Math.max(22, Math.min(108, Math.round(Math.pow(safeVel, 0.85) * 98)));

        const now = this.ctx.currentTime || 0;
        const t0 = (typeof whenSec === "number" && Number.isFinite(whenSec)) ? Math.max(now, whenSec) : now;
        const offsetSec = Math.max(0, t0 - now);
        const noteKey = `${ch}:${safeMidi}`;

        this._ensureChainUnmuted(chainKey);

        // If auditioning on ch 3 while another synth is muted, respect optional auditionVolume
        if (useAuditionCh && options && Number.isFinite(options.auditionVolume)) {
            const audChain = this._chains.get("audition");
            if (audChain && audChain.gateGain) {
                this._cancelParam(audChain.gateGain.gain, now);
                this._setParam(audChain.gateGain.gain, Math.max(0.25, Math.min(1.0, options.auditionVolume)), now);
            }
        }

        const fireOn = () => {
            if (!this._sf3Synth) return;
            this._applyChannelSetup(ch, preset.bank, preset.program);

            // Cancel any pending older noteOff for the same pitch on this channel so repeated notes never clip early!
            if (this._noteOffTimersByKey.has(noteKey)) {
                if (_hasBrowserTimer()) clearTimeout(this._noteOffTimersByKey.get(noteKey));
                this._noteOffTimersByKey.delete(noteKey);
            }
            if (this._activeNotes.has(noteKey)) {
                try {
                    if (typeof this._sf3Synth.noteOff === "function") {
                        this._sf3Synth.noteOff(ch, safeMidi);
                    }
                } catch (_) {}
            }

            try {
                if (typeof this._sf3Synth.noteOn === "function") {
                    this._sf3Synth.noteOn(ch, safeMidi, vel127);
                    const curNow = this.ctx ? (this.ctx.currentTime || 0) : t0;
                    this._activeNotes.set(noteKey, {
                        instrument: inst,
                        channel: ch,
                        midi: safeMidi,
                        endAudioTime: curNow + safeDur
                    });
                    this.stats.notesPlayed++;
                }
            } catch (_) {}
        };

        const fireOff = () => {
            this._noteOffTimersByKey.delete(noteKey);
            this._activeNotes.delete(noteKey);
            if (!this._sf3Synth) return;
            try {
                if (typeof this._sf3Synth.noteOff === "function") {
                    this._sf3Synth.noteOff(ch, safeMidi);
                }
            } catch (_) {}
        };

        const delayMs = Math.max(0, Math.round(offsetSec * 1000));
        if (delayMs <= 3 || !_hasBrowserTimer()) {
            fireOn();
        } else {
            const onId = setTimeout(() => {
                this._pendingOnTimers.delete(onId);
                fireOn();
            }, delayMs);
            this._pendingOnTimers.add(onId);
        }

        if (_hasBrowserTimer()) {
            const offDelayMs = Math.max(delayMs + 45, Math.round((offsetSec + safeDur) * 1000));
            const offId = setTimeout(fireOff, offDelayMs);
            if (this._noteOffTimersByKey.has(noteKey)) {
                clearTimeout(this._noteOffTimersByKey.get(noteKey));
            }
            this._noteOffTimersByKey.set(noteKey, offId);
        }

        return true;
    }

    /**
     * Plays a natural, warm arpeggiated strum (12–18 ms organic string stagger + gentle velocity taper)
     * across Ukulele (4 strings) or Guitar (4–6 strings).
     * Returns `true` if played via SF3, or `false` if SF3 is not ready yet.
     */
    playGuideStrum(instrument, notes, strumDirection = "down", whenSec = null, options = {}) {
        if (!this.isReady() || !Array.isArray(notes) || notes.length === 0) return false;
        const inst = _normalizeInstrument(instrument);
        const preset = GUIDE_INSTRUMENT_PRESETS[inst] || GUIDE_INSTRUMENT_PRESETS.guitar;
        const isUke = inst === "ukulele";
        const openMidis = isUke ? UKULELE_TAB_OPEN_MIDIS : GUITAR_TAB_OPEN_MIDIS;
        const maxStrIdx = isUke ? 3 : 5;

        const dir = (options.strumDirection || options.strumDir || strumDirection) === "up" ? "up" : "down";
        const defaultStagger = dir === "up" ? preset.defaultStaggerUpSec : preset.defaultStaggerDownSec;
        const staggerSec = (typeof options.staggerSec === "number" && Number.isFinite(options.staggerSec))
            ? Math.max(0, Math.min(0.035, options.staggerSec))
            : defaultStagger;
        const baseVel = (typeof options.velocity === "number" && Number.isFinite(options.velocity))
            ? Math.max(0.08, Math.min(1.0, options.velocity))
            : 0.74;
        const baseDur = (typeof options.duration === "number" && Number.isFinite(options.duration))
            ? Math.max(0.25, options.duration)
            : (isUke ? 0.78 : 0.96);

        const now = this.ctx.currentTime || 0;
        const baseTime = (typeof whenSec === "number" && Number.isFinite(whenSec))
            ? Math.max(now, whenSec)
            : (typeof options.startTime === "number" && Number.isFinite(options.startTime)
                ? Math.max(now, options.startTime)
                : now);

        const normalized = notes.map((item, idx) => {
            if (typeof item === "number") {
                return { pitch: item, string: idx <= maxStrIdx ? (maxStrIdx - idx) : null, duration: baseDur };
            }
            const sIdx = Number.isInteger(item.string) && item.string >= 0 && item.string <= maxStrIdx ? item.string : null;
            const pitch = typeof item.pitch === "number"
                ? item.pitch
                : (sIdx !== null && typeof item.fret === "number" ? openMidis[sIdx] + item.fret : 64);
            return {
                pitch,
                string: sIdx,
                fret: item.fret,
                duration: Number.isFinite(item.duration) ? item.duration : baseDur
            };
        });

        // Physical brush order: down = bass -> treble (higher string index -> 0); up = treble -> bass (0 -> higher)
        normalized.sort((a, b) => {
            const sa = a.string !== null ? a.string : (maxStrIdx * 0.5);
            const sb = b.string !== null ? b.string : (maxStrIdx * 0.5);
            return dir === "down" ? (sb - sa) : (sa - sb);
        });

        // Gentle polyphonic headroom & natural string-to-string velocity taper
        const polyScale = normalized.length >= 5 ? 0.76 : (normalized.length >= 3 ? 0.84 : 0.94);
        for (let i = 0; i < normalized.length; i++) {
            const n = normalized[i];
            const taper = dir === "down"
                ? Math.max(0.68, 1.0 - i * 0.045)
                : Math.max(0.62, 0.94 - i * 0.06);
            const noteVel = Math.max(0.15, Math.min(0.95, baseVel * polyScale * taper));
            this.playGuideNote(
                inst,
                n.pitch,
                Math.max(baseDur, n.duration || baseDur),
                noteVel,
                baseTime + i * staggerSec,
                options
            );
        }

        this.stats.strumsPlayed++;
        return true;
    }

    getActiveVoiceCount(instrument = null) {
        this._pruneFinishedNotes();
        if (!instrument) return this._activeNotes.size;
        const target = _normalizeInstrument(instrument);
        let count = 0;
        for (const rec of this._activeNotes.values()) {
            if (rec.instrument === target) count++;
        }
        return count;
    }

    _pruneFinishedNotes() {
        if (!this.ctx || this._activeNotes.size === 0) return;
        const now = this.ctx.currentTime || 0;
        for (const [key, rec] of this._activeNotes.entries()) {
            if (Number.isFinite(rec.endAudioTime) && now >= rec.endAudioTime + 0.08) {
                this._activeNotes.delete(key);
            }
        }
    }

    /**
     * Releases all active guide voices cleanly in 30 ms (`getActiveVoiceCount() === 0` immediately on return).
     * Optionally pass `instrument` ("piano" | "ukulele" | "guitar") to silence just that instrument's voices.
     */
    stopAll(instrument = null) {
        this.stats.stopAllCalls++;
        const filterInst = instrument ? _normalizeInstrument(instrument) : null;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;

        if (!filterInst) {
            if (this._globalDeferredStopTimer !== null) {
                if (_hasBrowserTimer()) clearTimeout(this._globalDeferredStopTimer);
                this._globalDeferredStopTimer = null;
            }
            if (_hasBrowserTimer()) {
                for (const id of this._pendingOnTimers) clearTimeout(id);
                for (const id of this._noteOffTimersByKey.values()) clearTimeout(id);
            }
            this._pendingOnTimers.clear();
            this._noteOffTimersByKey.clear();
        } else {
            const preset = GUIDE_INSTRUMENT_PRESETS[filterInst];
            const chPrefix = preset ? `${preset.channel}:` : null;
            if (_hasBrowserTimer()) {
                for (const id of this._pendingOnTimers) clearTimeout(id);
                this._pendingOnTimers.clear();
                if (chPrefix) {
                    for (const [k, id] of this._noteOffTimersByKey.entries()) {
                        if (k.startsWith(chPrefix)) {
                            clearTimeout(id);
                            this._noteOffTimersByKey.delete(k);
                        }
                    }
                }
            }
        }

        const notesToRelease = [];
        for (const [key, rec] of this._activeNotes.entries()) {
            if (!filterInst || rec.instrument === filterInst) {
                notesToRelease.push({ key, rec });
                this._activeNotes.delete(key);
            }
        }

        // Smooth 30 ms exponential fade on gateGain(s) so release is 100% click-free
        const hadActive = notesToRelease.length > 0;
        if (hadActive && this.ctx) {
            const chainKeys = filterInst
                ? [this._chains.has(filterInst) ? filterInst : "standalone"]
                : Array.from(this._chains.keys());
            for (let i = 0; i < chainKeys.length; i++) {
                const chain = this._chains.get(chainKeys[i]);
                if (!chain || !chain.gateGain || !chain.gateGain.gain) continue;
                try {
                    const cur = typeof chain.gateGain.gain.value === "number"
                        ? Math.max(0.0001, chain.gateGain.gain.value)
                        : 1.0;
                    this._cancelParam(chain.gateGain.gain, now);
                    this._setParam(chain.gateGain.gain, cur, now);
                    this._expRamp(chain.gateGain.gain, 0.0001, now + 0.03);
                    chain.mutedUntilRestart = true;
                } catch (_) {}
            }
        }

        if (this._sf3Synth) {
            for (let i = 0; i < notesToRelease.length; i++) {
                const { rec } = notesToRelease[i];
                try {
                    if (typeof this._sf3Synth.noteOff === "function") {
                        this._sf3Synth.noteOff(rec.channel, rec.midi);
                    }
                } catch (_) {}
            }
            if (!filterInst && typeof this._sf3Synth.stopAll === "function") {
                if (hadActive && _hasBrowserTimer()) {
                    const synthRef = this._sf3Synth;
                    this._globalDeferredStopTimer = setTimeout(() => {
                        this._globalDeferredStopTimer = null;
                        try { synthRef.stopAll(true); } catch (_) {}
                        this._channelPrograms.clear();
                    }, 32);
                } else {
                    try { this._sf3Synth.stopAll(true); } catch (_) {}
                    this._channelPrograms.clear();
                }
            }
        }
    }

    getState() {
        return {
            ready: this.isReady(),
            sf3Ready: this.sf3Ready,
            sf3Loading: this.sf3Loading,
            sf3Error: this.sf3Error,
            soundfontUrl: this.soundfontUrl,
            activeVoices: this.getActiveVoiceCount(),
            hasReverbConvolver: Array.from(this._chains.values()).some((c) => Boolean(c.convolver)),
            hasSoftLimiter: Array.from(this._chains.values()).some((c) => Boolean(c.limiter)),
            registeredInstruments: Array.from(this._registeredTargets.keys()),
            stats: { ...this.stats }
        };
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
}
