/**
 * Web Audio Steel-String Acoustic Guitar Synthesizer & Metronome
 * ==============================================================
 * Play-Along ON voice architecture:
 * - Primary: Routes through shared `AcousticGuideSampler` (vendored SpessaSynth + stereo MIT
 *   `assets/soundfonts/studio_band.sf3` GM 25 Warm Steel-String Acoustic Guitar + conservatory room
 *   `ConvolverNode` reverb + dreadnought body EQ + soft-limiter) directly into `this.masterGain`.
 *   Custom microtonal `options.freqHz` calls (e.g. `GuitarTunerModal` A4=432/442 Hz reference tones)
 *   use the exact-frequency warm acoustic fallback so sub-cent tuner accuracy is preserved.
 * - Fallback (first ~100 ms before SF3 loads or headless `jsc`): Soothing warm dreadnought synthesis
 *   (gentle 8 ms finger/pick attack, smoothed 3.4 kHz low-pass, warm wooden Helmholtz body resonance).
 * - Shares the parent AudioContext & BackingTrackEngine so Learn Music runs ONE AudioContext.
 * - Strict headphone split: `setMuted(true)` silences ONLY guide guitar notes,
 *   NEVER `BackingTrackEngine` or metronome clicks.
 */

import { BackingTrackEngine } from "./backing_track.js";
import { getSharedAcousticGuideSampler } from "./acoustic_guide_sampler.js";

// Open MIDI pitches in tab string order: 0=E4, 1=B3, 2=G3, 3=D3, 4=A2, 5=E2
const GUITAR_TAB_OPEN_MIDIS = [64, 59, 55, 50, 45, 40];

// Subtle stereo panning per tab string index (0=E4 slightly right .. 5=E2 slightly left)
const STRING_PAN_MAP = [0.16, 0.10, 0.03, -0.03, -0.10, -0.16];

export class GuitarSynthesizer {
    /**
     * Supports:
     *   - `new GuitarSynthesizer()`
     *   - `new GuitarSynthesizer(existingAudioContext)`
     *   - `new GuitarSynthesizer(pianoSynthInstance)` (shares ctx + backingTrack)
     *   - `new GuitarSynthesizer({ ctx, backingTrack, volume })`
     */
    constructor(ctxOrOptions = {}) {
        let ctx = null;
        let backingTrack = null;
        let volume = 0.85;

        if (ctxOrOptions && typeof ctxOrOptions.createOscillator === "function") {
            ctx = ctxOrOptions;
        } else if (ctxOrOptions && typeof ctxOrOptions === "object") {
            if (ctxOrOptions.ctx && typeof ctxOrOptions.ctx.createOscillator === "function") {
                ctx = ctxOrOptions.ctx;
            }
            if (ctxOrOptions.backingTrack) {
                backingTrack = ctxOrOptions.backingTrack;
            }
            if (typeof ctxOrOptions.volume === "number" && Number.isFinite(ctxOrOptions.volume)) {
                volume = Math.max(0, Math.min(1, ctxOrOptions.volume));
            }
            if (typeof ctxOrOptions.init === "function" && "playNoteCount" in ctxOrOptions) {
                this._parentSynth = ctxOrOptions;
            }
        }

        this.ctx = ctx;
        this.masterGain = null;
        this.bodyResonatorA = null;
        this.bodyResonatorB = null;
        this.presenceShelf = null;
        this.steelLowpass = null;
        this._auditionFallbackFilter = null;
        this._pickNoiseBuffer = null;
        this.guideSampler = null;

        this.muted = false;
        this.volume = volume;
        this.activeVoices = new Map();

        // Diagnostic counters matching PianoSynthesizer & UkuleleSynthesizer
        this.playNoteCount = 0;
        this.playStrumCount = 0;
        this.metronomeClickCount = 0;

        // Equal temperament frequency lookup table (MIDI 0..127)
        this.midiFreqTable = new Float32Array(128);
        for (let i = 0; i < 128; i++) {
            this.midiFreqTable[i] = 440 * Math.pow(2, (i - 69) / 12);
        }

        // Reuse shared BackingTrackEngine or instantiate one independently
        this.backingTrack = backingTrack || new BackingTrackEngine(this, {
            enabled: true,
            volume: 0.65
        });

        if (this.ctx) {
            this._setupGuitarBus();
            if (this.backingTrack) {
                this.backingTrack.attachContext(this.ctx);
            }
        }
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

    _setupGuitarBus() {
        if (!this.ctx || this.masterGain) return;
        const now = this.ctx.currentTime || 0;

        // Final output bus (`masterGain -> destination`) receives BOTH stereo SF3 AcousticGuideSampler
        // AND soothing warm Web Audio fallback voices so volume/mute & AnalyserNode metering capture 100%!
        this.masterGain = this.ctx.createGain();
        this._setParam(this.masterGain.gain, this.muted ? 0 : this.volume, now);
        if (this.ctx.destination) {
            this.masterGain.connect(this.ctx.destination);
        }

        // Warm dreadnought body EQ chain for Web Audio fallback voices (feeds into masterGain)
        if (typeof this.ctx.createBiquadFilter === "function") {
            this.bodyResonatorA = this.ctx.createBiquadFilter();
            this.bodyResonatorA.type = "peaking";
            this._setParam(this.bodyResonatorA.frequency, 110, now);
            this._setParam(this.bodyResonatorA.Q, 2.2, now);
            this._setParam(this.bodyResonatorA.gain, 2.4, now);

            this.bodyResonatorB = this.ctx.createBiquadFilter();
            this.bodyResonatorB.type = "peaking";
            this._setParam(this.bodyResonatorB.frequency, 210, now);
            this._setParam(this.bodyResonatorB.Q, 2.0, now);
            this._setParam(this.bodyResonatorB.gain, 2.0, now);

            // Gentle upper-mid smoothing (prevents harsh digital metallic bite)
            this.presenceShelf = this.ctx.createBiquadFilter();
            this.presenceShelf.type = "peaking";
            this._setParam(this.presenceShelf.frequency, 2800, now);
            this._setParam(this.presenceShelf.Q, 1.1, now);
            this._setParam(this.presenceShelf.gain, -1.2, now);

            // Smooth warm acoustic low-pass roll-off
            this.steelLowpass = this.ctx.createBiquadFilter();
            this.steelLowpass.type = "lowpass";
            this._setParam(this.steelLowpass.frequency, 3400, now);
            this._setParam(this.steelLowpass.Q, 0.65, now);

            this.bodyResonatorA.connect(this.bodyResonatorB);
            this.bodyResonatorB.connect(this.presenceShelf);
            this.presenceShelf.connect(this.steelLowpass);
            this.steelLowpass.connect(this.masterGain);

            // Separate warm lowpass directly to destination for `ignoreMute: true` paused Chord How-To audition
            this._auditionFallbackFilter = this.ctx.createBiquadFilter();
            this._auditionFallbackFilter.type = "lowpass";
            this._setParam(this._auditionFallbackFilter.frequency, 3400, now);
            this._setParam(this._auditionFallbackFilter.Q, 0.65, now);
            if (this.ctx.destination) {
                this._auditionFallbackFilter.connect(this.ctx.destination);
            }
        } else {
            this.bodyResonatorA = null;
            this.bodyResonatorB = null;
            this.presenceShelf = null;
            this.steelLowpass = null;
            this._auditionFallbackFilter = null;
        }

        // Bind shared stereo AcousticGuideSampler (GM 25 Warm Steel Guitar -> studio chain -> this.masterGain)
        this.guideSampler = getSharedAcousticGuideSampler(this.ctx);
        if (this.guideSampler) {
            this.guideSampler.registerInstrumentOutput("guitar", this.masterGain);
        }
    }

    preloadGuideSampler() {
        if (!this.ctx) return Promise.resolve({ ready: false, mode: "fallback" });
        if (!this.masterGain) this._setupGuitarBus();
        if (this.guideSampler && typeof this.guideSampler.load === "function") {
            return this.guideSampler.load().catch(() => ({ ready: false, mode: "fallback" }));
        }
        return Promise.resolve({ ready: false, mode: "fallback" });
    }

    _getPickNoiseBuffer() {
        if (this._pickNoiseBuffer) return this._pickNoiseBuffer;
        if (!this.ctx || typeof this.ctx.createBuffer !== "function") return null;
        try {
            const sr = this.ctx.sampleRate || 44100;
            const len = Math.max(64, Math.floor(sr * 0.020));
            const buf = this.ctx.createBuffer(1, len, sr);
            const data = buf.getChannelData(0);
            let seed = 0x73b9d14f;
            let last = 0;
            for (let i = 0; i < len; i++) {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                const white = (seed / 0xffffffff) * 2 - 1;
                // Warm low-passed finger/pick transient (no sharp high-frequency hiss)
                last = 0.72 * last + 0.28 * white;
                const env = Math.exp(-i / (sr * 0.0036));
                data[i] = last * env * 0.58;
            }
            this._pickNoiseBuffer = buf;
            return buf;
        } catch (_) {
            return null;
        }
    }

    attachContext(ctx) {
        if (!ctx || typeof ctx.createOscillator !== "function") return;
        if (this.ctx === ctx && this.masterGain) return;
        this.ctx = ctx;
        this.masterGain = null;
        this._pickNoiseBuffer = null;
        this._setupGuitarBus();
        if (this.backingTrack) {
            this.backingTrack.attachContext(this.ctx);
        }
        this.preloadGuideSampler();
    }

    init() {
        if (!this.ctx && this._parentSynth) {
            if (!this._parentSynth.ctx && typeof this._parentSynth.init === "function") {
                this._parentSynth.init();
            }
            if (this._parentSynth.ctx) {
                this.attachContext(this._parentSynth.ctx);
                return this.ctx;
            }
        }

        if (!this.ctx) {
            const g = typeof window !== "undefined" ? window : globalThis;
            const AudioCtx = g.AudioContext || g.webkitAudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
        }

        this._setupGuitarBus();
        if (this.backingTrack) {
            this.backingTrack.attachContext(this.ctx);
        }
        this.preloadGuideSampler();
        return this.ctx;
    }

    resume() {
        if (this.ctx && this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
            return this.ctx.resume();
        }
        return Promise.resolve();
    }

    /**
     * Mutes/unmutes ONLY the Guitar guide voice bus (never mutes BackingTrackEngine or metronome).
     */
    setMuted(muted) {
        this.muted = Boolean(muted);
        if (this.masterGain && this.ctx) {
            this._setParam(this.masterGain.gain, this.muted ? 0 : this.volume, this.ctx.currentTime || 0);
        }
    }

    setVolume(vol) {
        this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.85));
        if (this.masterGain && this.ctx && !this.muted) {
            this._setParam(this.masterGain.gain, this.volume, this.ctx.currentTime || 0);
        }
    }

    getFrequency(midi) {
        const m = Math.round(Number(midi));
        if (m >= 0 && m < 128) {
            return this.midiFreqTable[m];
        }
        return 440 * Math.pow(2, ((Number(midi) || 69) - 69) / 12);
    }

    getActiveVoiceCount() {
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        this._pruneFinishedVoices(now);
        const sf3Voices = this.guideSampler ? this.guideSampler.getActiveVoiceCount("guitar") : 0;
        return this.activeVoices.size + sf3Voices;
    }

    _pruneFinishedVoices(now) {
        if (this.activeVoices.size === 0) return;
        for (const [key, rec] of this.activeVoices.entries()) {
            if (now >= rec.endTime + 0.06) {
                this.activeVoices.delete(key);
            }
        }
    }

    _fadeOutVoice(voice, t0, fadeSec = 0.03) {
        try {
            if (voice.gain && voice.gain.gain) {
                this._cancelParam(voice.gain.gain, t0);
                const cur = typeof voice.gain.gain.value === "number"
                    ? Math.max(0.0001, voice.gain.gain.value)
                    : 0.1;
                this._setParam(voice.gain.gain, cur, t0);
                this._expRamp(voice.gain.gain, 0.0001, t0 + fadeSec);
            }
            if (Array.isArray(voice.sources)) {
                for (let i = 0; i < voice.sources.length; i++) {
                    try { voice.sources[i].stop(t0 + fadeSec + 0.01); } catch (_) {}
                }
            }
        } catch (_) {}
    }

    /**
     * Clean 30 ms release of all ringing guitar voices (pause, seek, Wait-freeze, or Play-Along mute).
     * Guarantees `getActiveVoiceCount() === 0` immediately on return.
     */
    stopAllNotes() {
        if (this.guideSampler) {
            this.guideSampler.stopAll("guitar");
        }
        if (this.activeVoices.size === 0) return;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        for (const voice of this.activeVoices.values()) {
            this._fadeOutVoice(voice, now, 0.03);
        }
        this.activeVoices.clear();
    }

    stopAll() {
        this.stopAllNotes();
    }

    /**
     * Plays a single plucked steel-string acoustic guitar note.
     * Routes through stereo SF3 `AcousticGuideSampler` (GM 25 Warm Steel Guitar + studio room reverb) when ready
     * (preserving exact-Hz warm fallback when `options.freqHz` is explicitly passed by the Tuner).
     */
    playNote(midi, durationSec = 0.85, velocity = 0.8, opts = null) {
        const options = (opts && typeof opts === "object")
            ? opts
            : { startTime: typeof opts === "number" ? opts : null };
        if (!this.ctx) return;
        if (this.muted && !options.ignoreMute) return;
        if (this.ctx.state === "suspended") {
            Promise.resolve(this.resume()).catch(() => {});
        }
        if (!this.masterGain) this._setupGuitarBus();

        const now = this.ctx.currentTime || 0;
        const t0 = typeof options.startTime === "number" && Number.isFinite(options.startTime)
            ? Math.max(now, options.startTime)
            : now;
        const dur = Math.max(0.20, Number(durationSec) || 0.85);
        const vel = Math.max(0.05, Math.min(1.0, Number(velocity) || 0.8));
        const hasCustomFreq = typeof options.freqHz === "number" && Number.isFinite(options.freqHz) && options.freqHz > 20;

        // Primary path: Stereo MIT SoundFont Steel-String Guitar + studio conservatory room reverb
        if (!hasCustomFreq && this.guideSampler && this.guideSampler.isReady()) {
            const dispatched = this.guideSampler.playGuideNote("guitar", midi, dur, vel, t0, {
                useAuditionChannel: Boolean(this.muted && options.ignoreMute),
                auditionVolume: Math.max(0.35, this.volume)
            });
            if (dispatched) {
                this.playNoteCount++;
                return;
            }
        }

        // Soothing warm dreadnought Web Audio fallback
        const stringIdx = Number.isInteger(options.string) && options.string >= 0 && options.string <= 5
            ? options.string
            : null;

        this._pruneFinishedVoices(now);

        const freq = hasCustomFreq ? options.freqHz : this.getFrequency(midi);
        const voiceKey = stringIdx !== null ? `s${stringIdx}` : `m${Math.round(midi)}`;

        if (this.activeVoices.has(voiceKey)) {
            this._fadeOutVoice(this.activeVoices.get(voiceKey), t0, 0.025);
            this.activeVoices.delete(voiceKey);
        }

        const destNode = (this.muted && options.ignoreMute)
            ? (this._auditionFallbackFilter || this.ctx.destination)
            : (this.bodyResonatorA || this.masterGain);

        const voiceGain = this.ctx.createGain();
        this._setParam(voiceGain.gain, (this.muted && options.ignoreMute) ? Math.max(0.28, this.volume * 0.85) : 0.80, t0);

        const panVal = typeof options.pan === "number"
            ? options.pan
            : (stringIdx !== null ? STRING_PAN_MAP[stringIdx] : 0);
        if (Math.abs(panVal) > 0.005 && typeof this.ctx.createStereoPanner === "function") {
            try {
                const panner = this.ctx.createStereoPanner();
                this._setParam(panner.pan, Math.max(-1, Math.min(1, panVal)), t0);
                voiceGain.connect(panner);
                if (destNode) panner.connect(destNode);
            } catch (_) {
                if (destNode) voiceGain.connect(destNode);
            }
        } else if (destNode) {
            voiceGain.connect(destNode);
        }

        const sources = [];
        let maxEndTime = t0 + 0.45;
        const isWoundBass = (stringIdx !== null ? stringIdx >= 2 : midi < 59);
        const brightness = (typeof options.brightness === "number" && Number.isFinite(options.brightness))
            ? Math.max(0.7, Math.min(1.25, options.brightness))
            : 1.0;

        // 1. Subtle warm acoustic pick transient (tamed to avoid harsh high-frequency click)
        const noiseBuf = this._getPickNoiseBuffer();
        if (noiseBuf && typeof this.ctx.createBufferSource === "function") {
            try {
                const noiseSrc = this.ctx.createBufferSource();
                noiseSrc.buffer = noiseBuf;
                const nGain = this.ctx.createGain();
                const pluckLevel = (isWoundBass ? 0.095 : 0.080) * vel * brightness;
                this._setParam(nGain.gain, Math.max(0.0001, pluckLevel), t0);
                this._expRamp(nGain.gain, 0.0001, t0 + 0.011);

                if (typeof this.ctx.createBiquadFilter === "function") {
                    const bp = this.ctx.createBiquadFilter();
                    bp.type = "bandpass";
                    this._setParam(bp.frequency, Math.min(2600, Math.max(1100, freq * 3.8 * brightness)), t0);
                    this._setParam(bp.Q, 1.15, t0);
                    noiseSrc.connect(bp);
                    bp.connect(nGain);
                } else {
                    noiseSrc.connect(nGain);
                }
                nGain.connect(voiceGain);
                noiseSrc.start(t0);
                noiseSrc.stop(t0 + 0.019);
                sources.push(noiseSrc);
            } catch (_) {}
        }

        // 2. Warm acoustic steel / phosphor-bronze harmonics with smooth 8ms attack
        const ringScale = Math.min(2.4, Math.max(0.55, dur * (isWoundBass ? 1.75 : 1.40)));
        const hiScale = 0.88 + 0.12 * brightness;
        const harmonics = isWoundBass
            ? [
                { mult: 1, type: "sine",     gain: (midi <= 44 ? 0.50 : 0.62) * vel, decay: Math.max(0.65, ringScale * 1.30) },
                { mult: 2, type: "sine",     gain: 0.36 * vel, decay: Math.max(0.48, ringScale * 0.90) },
                { mult: 3, type: "triangle", gain: 0.18 * vel * hiScale, decay: Math.max(0.32, ringScale * 0.60) },
                { mult: 4, type: "sine",     gain: 0.08 * vel * brightness, decay: Math.max(0.20, ringScale * 0.38) }
            ]
            : [
                { mult: 1, type: "sine",     gain: 0.66 * vel, decay: Math.max(0.45, ringScale * 1.12) },
                { mult: 2, type: "sine",     gain: 0.28 * vel * hiScale, decay: Math.max(0.28, ringScale * 0.68) },
                { mult: 3, type: "triangle", gain: 0.12 * vel * brightness, decay: Math.max(0.18, ringScale * 0.42) },
                { mult: 4, type: "sine",     gain: 0.05 * vel * brightness, decay: Math.max(0.12, ringScale * 0.26) }
            ];

        for (let i = 0; i < harmonics.length; i++) {
            const h = harmonics[i];
            const targetFreq = freq * h.mult;
            if (targetFreq > 8500) continue;

            const osc = this.ctx.createOscillator();
            const hGain = this.ctx.createGain();
            osc.type = h.type;

            this._setParam(osc.frequency, targetFreq * 1.0020, t0);
            this._expRamp(osc.frequency, targetFreq, t0 + 0.014);

            const decayEnd = t0 + h.decay;
            const stopAt = decayEnd + 0.06;
            if (stopAt > maxEndTime) maxEndTime = stopAt;

            this._setParam(hGain.gain, 0.0001, t0);
            this._linRamp(hGain.gain, Math.max(0.0002, h.gain), t0 + 0.008);
            this._expRamp(hGain.gain, Math.max(0.0001, h.gain * 0.56), t0 + 0.085);
            this._expRamp(hGain.gain, 0.0001, decayEnd);

            osc.connect(hGain);
            hGain.connect(voiceGain);
            osc.start(t0);
            osc.stop(stopAt);
            sources.push(osc);
        }

        const voiceRecord = { gain: voiceGain, sources, endTime: maxEndTime };
        this.activeVoices.set(voiceKey, voiceRecord);
        this.playNoteCount++;

        const leadOsc = sources[sources.length - 1];
        if (leadOsc && "onended" in leadOsc) {
            leadOsc.onended = () => {
                if (this.activeVoices.get(voiceKey) === voiceRecord) {
                    this.activeVoices.delete(voiceKey);
                }
            };
        }
    }

    /**
     * Strums an array of 4, 5, or 6 guitar notes (`[{ pitch, string, fret }]` or `[midi, ...]`)
     * with authentic directional brush stagger in `"down"` (E2->E4, warm 14ms sweep)
     * or `"up"` (E4->E2, gentle 11ms sweep) order.
     */
    playStrum(notesArray, durationSec = 0.95, strumDir = "down", options = {}) {
        if (!this.ctx || (this.muted && !options.ignoreMute) || !Array.isArray(notesArray) || notesArray.length === 0) return;
        if (this.ctx.state === "suspended") {
            Promise.resolve(this.resume()).catch(() => {});
        }
        if (!this.masterGain) this._setupGuitarBus();

        const dir = (options.strumDirection || options.strumDir || strumDir) === "up" ? "up" : "down";
        const defaultStagger = dir === "up" ? 0.011 : 0.014;
        const staggerSec = typeof options.staggerSec === "number" ? Math.max(0, options.staggerSec) : defaultStagger;
        const baseVel = typeof options.velocity === "number" ? options.velocity : 0.74;
        const now = this.ctx.currentTime || 0;
        const baseTime = typeof options.startTime === "number" ? Math.max(now, options.startTime) : now;

        // Primary path: Stereo MIT SoundFont strum via AcousticGuideSampler
        if (this.guideSampler && this.guideSampler.isReady()) {
            const dispatched = this.guideSampler.playGuideStrum("guitar", notesArray, dir, baseTime, {
                duration: durationSec,
                velocity: baseVel,
                staggerSec,
                useAuditionChannel: Boolean(this.muted && options.ignoreMute),
                auditionVolume: Math.max(0.35, this.volume)
            });
            if (dispatched) {
                this.playNoteCount += notesArray.length;
                this.playStrumCount++;
                return;
            }
        }

        const normalized = notesArray.map((item, idx) => {
            if (typeof item === "number") {
                return { pitch: item, string: idx < 6 ? (5 - idx) : null };
            }
            const sIdx = Number.isInteger(item.string) && item.string >= 0 && item.string <= 5 ? item.string : null;
            const pitch = typeof item.pitch === "number"
                ? item.pitch
                : (sIdx !== null && typeof item.fret === "number" ? GUITAR_TAB_OPEN_MIDIS[sIdx] + item.fret : 64);
            return {
                pitch,
                string: sIdx,
                fret: item.fret,
                duration: item.duration || durationSec
            };
        });

        // Physical strum brush order: down = E2(5)->A2(4)->D3(3)->G3(2)->B3(1)->E4(0); up = reverse
        normalized.sort((a, b) => {
            const sa = a.string !== null ? a.string : 2.5;
            const sb = b.string !== null ? b.string : 2.5;
            return dir === "down" ? (sb - sa) : (sa - sb);
        });

        const perStringGainScale = normalized.length >= 5 ? 0.62 : (normalized.length >= 3 ? 0.74 : 0.88);
        const brightness = dir === "up" ? 1.06 : 0.95;
        for (let i = 0; i < normalized.length; i++) {
            const n = normalized[i];
            const sweepShade = dir === "down"
                ? (1.02 - i * 0.035)
                : (0.95 - i * 0.05);
            const velShade = baseVel * perStringGainScale * Math.max(0.52, sweepShade);
            this.playNote(n.pitch, n.duration || durationSec, Math.min(1.0, velShade), {
                startTime: baseTime + i * staggerSec,
                string: n.string,
                fret: n.fret,
                brightness,
                ignoreMute: Boolean(options.ignoreMute)
            });
        }
        this.playStrumCount++;
    }

    playChord(notesArray, durationSec = 0.95, velocity = 0.74, options = {}) {
        const dir = options.strumDirection || options.strumDir || "down";
        this.playStrum(notesArray, durationSec, dir, { ...options, velocity });
    }

    /**
     * Warm wooden metronome click (independent of Play-Along guitar mute).
     */
    playMetronomeClick(isAccent = false, time = null) {
        if (!this.ctx || this.volume <= 0.001) return;
        const t0 = time !== null ? time : (this.ctx.currentTime || 0);

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        this._setParam(osc.frequency, isAccent ? 1400 : 900, t0);
        this._expRamp(osc.frequency, 220, t0 + 0.03);
        osc.type = "sine";

        const level = (isAccent ? 0.55 : 0.32) * this.volume;
        this._setParam(gain.gain, Math.max(0.0001, level), t0);
        this._expRamp(gain.gain, 0.0001, t0 + 0.04);

        osc.connect(gain);
        if (this.ctx.destination) {
            gain.connect(this.ctx.destination);
        }

        osc.start(t0);
        osc.stop(t0 + 0.05);
        this.metronomeClickCount++;
    }
}
