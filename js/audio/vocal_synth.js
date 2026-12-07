/**
 * Web Audio Hindustani Harmonium & Vocal-Formant Guide Synthesizer
 * ================================================================
 * Synthesizes a warm, calm Harmonium / soft vowel-formant reference guide voice
 * for Hindustani Classical Vocal play-along:
 *   - Shares PianoSynthesizer's single AudioContext & BackingTrackEngine
 *   - Supports both 5-Limit Just Intonation (relative to active Tonic Sa) and 12-TET
 *   - Smooth 25 ms breath/bellows attack + gentle dual-formant vocal tract warmth
 *   - Supports smooth Meend pitch glides (`playGlide` or `opts.meendFromFreqHz`)
 *   - Strict headphone split: `setMuted(true)` silences ONLY the guide voice bus,
 *     NEVER BackingTrackEngine (Tanpura/Tabla) or metronome clicks
 *   - Clean 30 ms click-free release on `stopAllNotes()`
 *
 * Headless-safe for macOS JavaScriptCore (`jsc -m`) and browser/WebView runtimes.
 */

import { BackingTrackEngine } from "./backing_track.js";

const JUST_12_RATIOS = [
    1 / 1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3,
    45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8
];

export class VocalSynthesizer {
    /**
     * Supports:
     *   - `new VocalSynthesizer()`
     *   - `new VocalSynthesizer(existingAudioContext)`
     *   - `new VocalSynthesizer(pianoSynthInstance)` (shares ctx + backingTrack)
     *   - `new VocalSynthesizer({ ctx, backingTrack, volume, saMidi, tuningSystem })`
     */
    constructor(ctxOrOptions = {}) {
        let ctx = null;
        let backingTrack = null;
        let volume = 0.80;
        let saMidi = 49;
        let tuningSystem = "just";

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
            if (Number.isFinite(ctxOrOptions.saMidi ?? ctxOrOptions.tonicSaMidi)) {
                saMidi = Math.round(ctxOrOptions.saMidi ?? ctxOrOptions.tonicSaMidi);
            }
            const rawTun = ctxOrOptions.tuningSystem || ctxOrOptions.tuning || ctxOrOptions.intonation;
            if (rawTun === "12tet" || rawTun === "equal") tuningSystem = "12tet";
            if (typeof ctxOrOptions.init === "function" && "playNoteCount" in ctxOrOptions) {
                this._parentSynth = ctxOrOptions;
            }
        }

        this.ctx = ctx;
        this.masterGain = null;
        this.formantA = null;
        this.formantB = null;
        this.warmLowpass = null;

        this.muted = false;
        this.volume = volume;
        this.saMidi = saMidi;
        this.tuningSystem = tuningSystem;
        this.voiceType = saMidi >= 54 ? "female" : "male";
        this.activeVoices = new Map();

        // Diagnostic counters matching PianoSynthesizer & UkuleleSynthesizer
        this.playNoteCount = 0;
        this.metronomeClickCount = 0;

        this.midiFreqTable = new Float32Array(128);
        for (let i = 0; i < 128; i++) {
            this.midiFreqTable[i] = 440.0 * Math.pow(2.0, (i - 69.0) / 12.0);
        }

        this.backingTrack = backingTrack || new BackingTrackEngine(this, {
            enabled: true,
            volume: 0.65
        });

        if (this.ctx) {
            this._setupVocalBus();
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

    _setupVocalBus() {
        if (!this.ctx || this.masterGain) return;
        const now = this.ctx.currentTime || 0;

        this.masterGain = this.ctx.createGain();
        this._setParam(this.masterGain.gain, this.muted ? 0 : this.volume, now);

        if (typeof this.ctx.createBiquadFilter === "function") {
            // Warm Harmonium / Vocal Aakar F1 resonance (~700 Hz)
            this.formantA = this.ctx.createBiquadFilter();
            this.formantA.type = "peaking";
            this._setParam(this.formantA.frequency, 720, now);
            this._setParam(this.formantA.Q, 1.8, now);
            this._setParam(this.formantA.gain, 3.2, now);

            // Gentle upper vocal presence (~1280 Hz)
            this.formantB = this.ctx.createBiquadFilter();
            this.formantB.type = "peaking";
            this._setParam(this.formantB.frequency, 1280, now);
            this._setParam(this.formantB.Q, 2.0, now);
            this._setParam(this.formantB.gain, 2.0, now);

            // Smooth treble contour so guide voice sits politely beside Tanpura & live singing
            this.warmLowpass = this.ctx.createBiquadFilter();
            this.warmLowpass.type = "lowpass";
            this._setParam(this.warmLowpass.frequency, 2600, now);
            this._setParam(this.warmLowpass.Q, 0.7, now);

            this.masterGain.connect(this.formantA);
            this.formantA.connect(this.formantB);
            this.formantB.connect(this.warmLowpass);
            if (this.ctx.destination) {
                this.warmLowpass.connect(this.ctx.destination);
            }
        } else if (this.ctx.destination) {
            this.masterGain.connect(this.ctx.destination);
        }
    }

    attachContext(ctx) {
        if (!ctx || typeof ctx.createOscillator !== "function") return;
        if (this.ctx === ctx && this.masterGain) return;
        this.ctx = ctx;
        this.masterGain = null;
        this._setupVocalBus();
        if (this.backingTrack) {
            this.backingTrack.attachContext(this.ctx);
        }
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
        this._setupVocalBus();
        if (this.backingTrack) {
            this.backingTrack.attachContext(this.ctx);
        }
        return this.ctx;
    }

    resume() {
        if (this.ctx && this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
            return this.ctx.resume();
        }
        return Promise.resolve();
    }

    /**
     * Mutes/unmutes ONLY the Vocal guide voice bus (NEVER BackingTrackEngine or metronome).
     */
    setMuted(muted) {
        this.muted = Boolean(muted);
        if (this.masterGain && this.ctx) {
            this._setParam(this.masterGain.gain, this.muted ? 0 : this.volume, this.ctx.currentTime || 0);
        }
    }

    setVolume(vol) {
        this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.80));
        if (this.masterGain && this.ctx && !this.muted) {
            this._setParam(this.masterGain.gain, this.volume, this.ctx.currentTime || 0);
        }
    }

    setVocalConfig(cfg = {}) {
        if (!cfg || typeof cfg !== "object") return;
        const sa = cfg.saMidi ?? cfg.tonicSaMidi;
        if (Number.isFinite(sa)) {
            this.saMidi = Math.round(sa);
        }
        const tun = cfg.tuningSystem || cfg.tuning || cfg.intonation;
        if (tun === "just" || tun === "12tet" || tun === "equal") {
            this.tuningSystem = tun === "just" ? "just" : "12tet";
        }
        const vt = cfg.voiceType || cfg.voiceProfile;
        if (vt === "male" || vt === "female" || vt === "auto") {
            this.voiceType = vt;
        }
    }

    /**
     * Resolves exact frequency in Hz using active Just Intonation (relative to Sa) or 12-TET.
     */
    getFrequency(midi, opts = null) {
        if (opts && typeof opts === "object") {
            const explicit = opts.freqHz ?? opts.targetFreqHz ?? opts.freqOverride;
            if (typeof explicit === "number" && Number.isFinite(explicit) && explicit > 40) {
                return explicit;
            }
        }
        const m = Number(midi);
        if (!Number.isFinite(m)) return 261.63;
        if (this.tuningSystem === "just") {
            const offset = Math.round(m) - this.saMidi;
            const saptak = Math.floor(offset / 12);
            const swIdx = ((offset % 12) + 12) % 12;
            const saHz = 440.0 * Math.pow(2.0, (this.saMidi - 69.0) / 12.0);
            return saHz * Math.pow(2.0, saptak) * JUST_12_RATIOS[swIdx];
        }
        const idx = Math.round(m);
        if (idx >= 0 && idx < 128) return this.midiFreqTable[idx];
        return 440.0 * Math.pow(2.0, (m - 69.0) / 12.0);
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
     * Clean 30 ms fade-out release of all active Harmonium/Vocal guide voices.
     */
    stopAllNotes() {
        if (this.activeVoices.size === 0) return;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        for (const voice of this.activeVoices.values()) {
            this._fadeOutVoice(voice, now, 0.03);
        }
        this.activeVoices.clear();
    }

    /**
     * Plays a warm Harmonium / Vocal-Formant guide swara.
     * Supports:
     *   - `playNote(midi, duration, velocity, freqOverride)` (when 4th numeric arg matches freqHz)
     *   - `playNote(midi, duration, velocity, startTime)` (standard PianoSynthesizer signature)
     *   - `playNote(midi, duration, velocity, { freqHz, targetFreqHz, startTime, meendFromFreqHz, ornament })`
     */
    playNote(midi, durationSec = 0.75, velocity = 0.8, freqOrOpts = null) {
        if (!this.ctx || this.muted) return;
        if (this.ctx.state === "suspended") {
            Promise.resolve(this.resume()).catch(() => {});
        }
        if (!this.masterGain) this._setupVocalBus();

        const now = this.ctx.currentTime || 0;
        const defaultFreq = this.getFrequency(midi);
        let options = {};
        if (freqOrOpts && typeof freqOrOpts === "object") {
            options = freqOrOpts;
        } else if (typeof freqOrOpts === "number" && Number.isFinite(freqOrOpts)) {
            if (freqOrOpts >= 55 && freqOrOpts >= defaultFreq * 0.78 && freqOrOpts <= defaultFreq * 1.28) {
                options = { freqOverride: freqOrOpts };
            } else {
                options = { startTime: freqOrOpts };
            }
        }

        const t0 = typeof options.startTime === "number" && Number.isFinite(options.startTime)
            ? Math.max(now, options.startTime)
            : now;
        const dur = Math.max(0.16, Number(durationSec) || 0.75);
        const vel = Math.max(0.05, Math.min(1.0, Number(velocity) || 0.8));
        const targetFreq = this.getFrequency(midi, options);
        const glideFrom = options.meendFromFreqHz ?? options.glideFromFreqHz ?? null;

        this._pruneFinishedVoices(now);

        // Monophonic vocal guide: smoothly crossfade any previous ringing guide swara
        const voiceKey = "vocal_lead";
        if (this.activeVoices.has(voiceKey)) {
            this._fadeOutVoice(this.activeVoices.get(voiceKey), t0, 0.028);
            this.activeVoices.delete(voiceKey);
        }

        const voiceGain = this.ctx.createGain();
        const attackSec = Math.min(0.032, dur * 0.22);
        const releaseSec = 0.055;
        const peakGain = 0.44 * vel;
        const sustainGain = peakGain * 0.88;
        const endTime = t0 + dur + releaseSec + 0.03;

        this._setParam(voiceGain.gain, 0.0001, t0);
        this._linRamp(voiceGain.gain, peakGain, t0 + attackSec);
        this._linRamp(voiceGain.gain, sustainGain, t0 + Math.max(attackSec + 0.02, dur * 0.85));
        this._expRamp(voiceGain.gain, 0.0001, t0 + dur + releaseSec);
        voiceGain.connect(this.masterGain);

        const sources = [];
        const hasGlide = typeof glideFrom === "number" && Number.isFinite(glideFrom) && glideFrom > 55 && Math.abs(glideFrom - targetFreq) > 1.0;
        const glideDur = Math.min(0.28, dur * 0.45);

        // Warm Harmonium reed + soft vocal harmonics (fundamental + gentle reed octave + airy 3rd)
        const layers = [
            { mult: 1.0, detune: 0.0,   type: "triangle", gain: 0.62 },
            { mult: 1.0, detune: 2.2,   type: "sawtooth", gain: 0.16 }, // subtle dual-reed chorus
            { mult: 2.0, detune: -1.2,  type: "sine",     gain: 0.24 },
            { mult: 3.0, detune: 0.0,   type: "sine",     gain: 0.09 }
        ];

        for (let i = 0; i < layers.length; i++) {
            const ly = layers[i];
            const osc = this.ctx.createOscillator();
            const lGain = this.ctx.createGain();
            osc.type = ly.type;
            const detScale = Math.pow(2.0, ly.detune / 1200.0);
            const fEnd = targetFreq * ly.mult * detScale;

            if (hasGlide) {
                const fStart = glideFrom * ly.mult * detScale;
                this._setParam(osc.frequency, fStart, t0);
                this._expRamp(osc.frequency, fEnd, t0 + glideDur);
            } else {
                this._setParam(osc.frequency, fEnd, t0);
            }

            this._setParam(lGain.gain, ly.gain, t0);
            osc.connect(lGain);
            lGain.connect(voiceGain);
            osc.start(t0);
            osc.stop(endTime);
            sources.push(osc);
        }

        const rec = { gain: voiceGain, sources, endTime };
        this.activeVoices.set(voiceKey, rec);
        this.playNoteCount++;

        const leadOsc = sources[0];
        if (leadOsc && "onended" in leadOsc) {
            leadOsc.onended = () => {
                if (this.activeVoices.get(voiceKey) === rec) {
                    this.activeVoices.delete(voiceKey);
                }
            };
        }
    }

    /**
     * Explicit smooth Meend glide helper between two frequencies in Hz.
     */
    playGlide(fromFreq, toFreq, durationSec = 0.65, velocity = 0.78, opts = {}) {
        if (!Number.isFinite(fromFreq) || !Number.isFinite(toFreq) || fromFreq < 55 || toFreq < 55) return;
        if (this.ctx && this.ctx.state === "suspended") {
            Promise.resolve(this.resume()).catch(() => {});
        }
        const approxMidi = Math.round(69 + 12 * Math.log2(toFreq / 440.0));
        this.playNote(approxMidi, durationSec, velocity, {
            ...(opts || {}),
            freqHz: toFreq,
            meendFromFreqHz: fromFreq
        });
    }

    /**
     * Soft Manjira / wooden Sam metronome pulse (independent of Play-Along guide mute).
     */
    playMetronomeClick(isAccent = false, time = null) {
        if (!this.ctx || this.volume <= 0.001) return;
        const t0 = time !== null ? time : (this.ctx.currentTime || 0);

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";

        // Soft metallic Sam ping on beat 1, warm wood tap on inner matras
        this._setParam(osc.frequency, isAccent ? 1680 : 880, t0);
        this._expRamp(osc.frequency, isAccent ? 1240 : 280, t0 + 0.035);

        const level = (isAccent ? 0.36 : 0.24) * this.volume;
        this._setParam(gain.gain, Math.max(0.0001, level), t0);
        this._expRamp(gain.gain, 0.0001, t0 + (isAccent ? 0.065 : 0.038));

        osc.connect(gain);
        if (this.ctx.destination) {
            gain.connect(this.ctx.destination);
        }

        osc.start(t0);
        osc.stop(t0 + 0.075);
        this.metronomeClickCount++;
    }
}
