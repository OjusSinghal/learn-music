/**
 * Web Audio Steel-String Acoustic Guitar Synthesizer & Metronome
 * ==============================================================
 * Synthesizes a rich, warm dreadnought / OM steel-string acoustic guitar voice:
 *   - 11 ms bandpassed crisp pick / nail attack transient (1.8–6.8 kHz)
 *   - Material-aware harmonic stack:
 *       * Wound phosphor-bronze bass strings (MIDI < 59, E2..G3): warm body fundamental
 *         with rich bronze 2nd–6th overtones and long acoustic sustain
 *       * Plain high-carbon steel treble strings (MIDI >= 59, B3..E5): singing fundamental
 *         with bright crystalline upper shimmer and subtle +5 cent 14 ms tension bloom
 *   - Coupled dreadnought soundbox EQ chain: Helmholtz A0 (~102 Hz), spruce top-plate
 *     monopole T(1,1) (~192 Hz), subtle acoustic presence (~2800 Hz), and 6800 Hz air roll-off
 *   - Subtle 6-string stereo placement & 11 ms arpeggiated brush stagger on `playStrum()`
 *   - Shares the parent AudioContext & BackingTrackEngine so Learn Music runs ONE AudioContext
 *   - Strict headphone split: `setMuted(true)` silences ONLY guide guitar notes,
 *     NEVER `BackingTrackEngine` or metronome clicks.
 */

import { BackingTrackEngine } from "./backing_track.js";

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
        this._pickNoiseBuffer = null;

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

        this.masterGain = this.ctx.createGain();
        this._setParam(this.masterGain.gain, this.muted ? 0 : this.volume, now);

        if (typeof this.ctx.createBiquadFilter === "function") {
            // Dreadnought Helmholtz soundhole resonance A0 (~102 Hz)
            this.bodyResonatorA = this.ctx.createBiquadFilter();
            this.bodyResonatorA.type = "peaking";
            this._setParam(this.bodyResonatorA.frequency, 102, now);
            this._setParam(this.bodyResonatorA.Q, 3.2, now);
            this._setParam(this.bodyResonatorA.gain, 3.6, now);

            // Spruce top-plate monopole T(1,1) resonance (~192 Hz)
            this.bodyResonatorB = this.ctx.createBiquadFilter();
            this.bodyResonatorB.type = "peaking";
            this._setParam(this.bodyResonatorB.frequency, 192, now);
            this._setParam(this.bodyResonatorB.Q, 2.8, now);
            this._setParam(this.bodyResonatorB.gain, 3.0, now);

            // Phosphor-bronze upper-mid acoustic presence (~2800 Hz)
            this.presenceShelf = this.ctx.createBiquadFilter();
            this.presenceShelf.type = "peaking";
            this._setParam(this.presenceShelf.frequency, 2800, now);
            this._setParam(this.presenceShelf.Q, 1.1, now);
            this._setParam(this.presenceShelf.gain, 2.2, now);

            // Natural acoustic room air low-pass (6800 Hz — brighter than nylon's 3800 Hz)
            this.steelLowpass = this.ctx.createBiquadFilter();
            this.steelLowpass.type = "lowpass";
            this._setParam(this.steelLowpass.frequency, 6800, now);
            this._setParam(this.steelLowpass.Q, 0.72, now);

            this.masterGain.connect(this.bodyResonatorA);
            this.bodyResonatorA.connect(this.bodyResonatorB);
            this.bodyResonatorB.connect(this.presenceShelf);
            this.presenceShelf.connect(this.steelLowpass);
            if (this.ctx.destination) {
                this.steelLowpass.connect(this.ctx.destination);
            }
        } else if (this.ctx.destination) {
            this.masterGain.connect(this.ctx.destination);
        }
    }

    _getPickNoiseBuffer() {
        if (this._pickNoiseBuffer) return this._pickNoiseBuffer;
        if (!this.ctx || typeof this.ctx.createBuffer !== "function") return null;
        try {
            const sr = this.ctx.sampleRate || 44100;
            const len = Math.max(64, Math.floor(sr * 0.022)); // 22 ms crisp pick impulse
            const buf = this.ctx.createBuffer(1, len, sr);
            const data = buf.getChannelData(0);
            let seed = 0x73b9d14f;
            let last = 0;
            for (let i = 0; i < len; i++) {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                const white = (seed / 0xffffffff) * 2 - 1;
                // Slightly crisper bronze pick transient than nylon
                const hp = white - 0.35 * last;
                last = white;
                const env = Math.exp(-i / (sr * 0.0036));
                data[i] = hp * env * 0.78;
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
        return this.ctx;
    }

    resume() {
        if (this.ctx && this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
            this.ctx.resume();
        }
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
        return this.activeVoices.size;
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
     */
    stopAllNotes() {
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
     * Synthesizes a single plucked steel-string acoustic guitar note.
     * Supports `playNote(midi, dur, vel, startTime)` and `playNote(midi, dur, vel, { startTime, string, fret, pan, freqHz, ignoreMute })`.
     */
    playNote(midi, durationSec = 0.85, velocity = 0.8, opts = null) {
        const options = (opts && typeof opts === "object")
            ? opts
            : { startTime: typeof opts === "number" ? opts : null };
        if (!this.ctx) return;
        if (this.muted && !options.ignoreMute) return;
        if (!this.masterGain) this._setupGuitarBus();

        const now = this.ctx.currentTime || 0;
        const t0 = typeof options.startTime === "number" && Number.isFinite(options.startTime)
            ? Math.max(now, options.startTime)
            : now;
        const dur = Math.max(0.20, Number(durationSec) || 0.85);
        const vel = Math.max(0.05, Math.min(1.0, Number(velocity) || 0.8));
        const stringIdx = Number.isInteger(options.string) && options.string >= 0 && options.string <= 5
            ? options.string
            : null;

        this._pruneFinishedVoices(now);

        const freq = (typeof options.freqHz === "number" && Number.isFinite(options.freqHz) && options.freqHz > 20)
            ? options.freqHz
            : this.getFrequency(midi);
        const voiceKey = stringIdx !== null ? `s${stringIdx}` : `m${Math.round(midi)}`;

        if (this.activeVoices.has(voiceKey)) {
            this._fadeOutVoice(this.activeVoices.get(voiceKey), t0, 0.025);
            this.activeVoices.delete(voiceKey);
        }

        const destNode = (this.muted && options.ignoreMute)
            ? (this.bodyResonatorA || this.ctx.destination)
            : this.masterGain;

        const voiceGain = this.ctx.createGain();
        this._setParam(voiceGain.gain, (this.muted && options.ignoreMute) ? Math.max(0.25, this.volume) : 1.0, t0);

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
            ? Math.max(0.7, Math.min(1.4, options.brightness))
            : 1.0;

        // 1. Crisp steel-string pick/nail transient (11 ms bandpassed burst)
        const noiseBuf = this._getPickNoiseBuffer();
        if (noiseBuf && typeof this.ctx.createBufferSource === "function") {
            try {
                const noiseSrc = this.ctx.createBufferSource();
                noiseSrc.buffer = noiseBuf;
                const nGain = this.ctx.createGain();
                const pluckLevel = (isWoundBass ? 0.24 : 0.20) * vel * brightness;
                this._setParam(nGain.gain, Math.max(0.0001, pluckLevel), t0);
                this._expRamp(nGain.gain, 0.0001, t0 + 0.011);

                if (typeof this.ctx.createBiquadFilter === "function") {
                    const bp = this.ctx.createBiquadFilter();
                    bp.type = "bandpass";
                    this._setParam(bp.frequency, Math.min(6000, Math.max(1800, freq * 6.5 * brightness)), t0);
                    this._setParam(bp.Q, 1.25, t0);
                    noiseSrc.connect(bp);
                    bp.connect(nGain);
                } else {
                    noiseSrc.connect(nGain);
                }
                nGain.connect(voiceGain);
                noiseSrc.start(t0);
                noiseSrc.stop(t0 + 0.020);
                sources.push(noiseSrc);
            } catch (_) {}
        }

        // 2. Material-aware steel / phosphor-bronze harmonics with authentic dreadnought sustain
        const ringScale = Math.min(2.6, Math.max(0.55, dur * (isWoundBass ? 1.85 : 1.45)));
        const hiScale = 0.88 + 0.12 * brightness;
        const harmonics = isWoundBass
            ? [
                { mult: 1, type: "sine",     gain: (midi <= 44 ? 0.42 : 0.56) * vel, decay: Math.max(0.65, ringScale * 1.35) },
                { mult: 2, type: "triangle", gain: 0.44 * vel, decay: Math.max(0.50, ringScale * 0.98) },
                { mult: 3, type: "sine",     gain: 0.28 * vel * hiScale, decay: Math.max(0.36, ringScale * 0.72) },
                { mult: 4, type: "sine",     gain: 0.17 * vel * brightness, decay: Math.max(0.24, ringScale * 0.50) },
                { mult: 5, type: "sine",     gain: 0.10 * vel * brightness, decay: Math.max(0.16, ringScale * 0.34) },
                { mult: 6, type: "sine",     gain: 0.06 * vel * brightness, decay: Math.max(0.12, ringScale * 0.24) }
            ]
            : [
                { mult: 1, type: "sine",     gain: 0.62 * vel, decay: Math.max(0.45, ringScale * 1.15) },
                { mult: 2, type: "triangle", gain: 0.36 * vel * hiScale, decay: Math.max(0.30, ringScale * 0.74) },
                { mult: 3, type: "sine",     gain: 0.22 * vel * brightness, decay: Math.max(0.20, ringScale * 0.48) },
                { mult: 4, type: "sine",     gain: 0.12 * vel * brightness, decay: Math.max(0.14, ringScale * 0.32) },
                { mult: 5, type: "sine",     gain: 0.06 * vel * brightness, decay: Math.max(0.10, ringScale * 0.22) }
            ];

        for (let i = 0; i < harmonics.length; i++) {
            const h = harmonics[i];
            const targetFreq = freq * h.mult;
            if (targetFreq > 12000) continue;

            const osc = this.ctx.createOscillator();
            const hGain = this.ctx.createGain();
            osc.type = h.type;

            // Subtle steel tension bloom (~+5 cents settling over 14 ms)
            this._setParam(osc.frequency, targetFreq * 1.0029, t0);
            this._expRamp(osc.frequency, targetFreq, t0 + 0.014);

            const decayEnd = t0 + h.decay;
            const stopAt = decayEnd + 0.06;
            if (stopAt > maxEndTime) maxEndTime = stopAt;

            this._setParam(hGain.gain, 0.0001, t0);
            this._linRamp(hGain.gain, Math.max(0.0002, h.gain), t0 + 0.004);
            this._expRamp(hGain.gain, Math.max(0.0001, h.gain * 0.56), t0 + 0.080);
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
     * with authentic directional brush stagger in `"down"` (E2->E4, warm 12ms sweep)
     * or `"up"` (E4->E2, crisp treble-led 9ms sweep) order.
     */
    playStrum(notesArray, durationSec = 0.95, strumDir = "down", options = {}) {
        if (!this.ctx || (this.muted && !options.ignoreMute) || !Array.isArray(notesArray) || notesArray.length === 0) return;

        const dir = (options.strumDirection || options.strumDir || strumDir) === "up" ? "up" : "down";
        const defaultStagger = dir === "up" ? 0.009 : 0.012;
        const staggerSec = typeof options.staggerSec === "number" ? Math.max(0, options.staggerSec) : defaultStagger;
        const baseVel = typeof options.velocity === "number" ? options.velocity : 0.74;
        const now = this.ctx.currentTime || 0;
        const baseTime = typeof options.startTime === "number" ? Math.max(now, options.startTime) : now;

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

        // Balanced multi-string gain scaling & directional pick attack nuance
        const perStringGainScale = normalized.length >= 5 ? 0.64 : (normalized.length >= 3 ? 0.76 : 0.90);
        const brightness = dir === "up" ? 1.15 : 0.96;
        for (let i = 0; i < normalized.length; i++) {
            const n = normalized[i];
            const sweepShade = dir === "down"
                ? (1.03 - i * 0.03)
                : (0.96 - i * 0.048);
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
