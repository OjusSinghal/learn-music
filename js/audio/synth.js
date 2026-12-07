/**
 * Web Audio Piano Synthesizer & Metronome
 *
 * Play-Along ON voice architecture:
 * - Primary: Routes through shared `AcousticGuideSampler` (vendored SpessaSynth + stereo MIT
 *   `assets/soundfonts/studio_band.sf3` GM 0 Stereo Acoustic Grand Piano + warm conservatory room
 *   `ConvolverNode` reverb + body EQ + soft-limiter) directly into `this.masterGain`.
 * - Fallback (first ~100 ms before SF3 loads or headless `jsc`): Soothing warm felt-piano additive
 *   voice (soft 12 ms hammer attack, gentle sine/triangle overtones, 2.9 kHz warm low-pass).
 * - Owns the app's single shared `AudioContext` and `BackingTrackEngine`.
 * - Strict headphone split: `setMuted(true)` silences ONLY piano guide notes, NEVER `BackingTrackEngine` or metronome.
 */

import { BackingTrackEngine } from "./backing_track.js";
import { getSharedAcousticGuideSampler } from "./acoustic_guide_sampler.js";

export class PianoSynthesizer {
    constructor(options = {}) {
        this.ctx = options.ctx || null;
        this.masterGain = null;
        this.bodyFilter = null;
        this._auditionFallbackFilter = null;
        this.guideSampler = null;
        this.muted = false;
        this.volume = 0.8;
        this.activeVoices = new Map();

        // Diagnostic counters for automated audio verification
        this.playNoteCount = 0;
        this.metronomeClickCount = 0;

        // Equal temperament note frequency table
        this.midiFreqTable = new Float32Array(128);
        for (let i = 0; i < 128; i++) {
            this.midiFreqTable[i] = 440 * Math.pow(2, (i - 69) / 12);
        }

        // Dedicated stereo headphone accompaniment bus (independent of Piano play-along mute)
        this.backingTrack = options.backingTrack || new BackingTrackEngine(this, {
            enabled: true,
            volume: 0.65
        });

        if (this.ctx) {
            this._setupPianoBus();
            this.backingTrack.attachContext(this.ctx);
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

    _setupPianoBus() {
        if (!this.ctx || this.masterGain) return;
        const now = this.ctx.currentTime || 0;

        // Final output bus (`masterGain -> destination`) receives BOTH stereo SF3 AcousticGuideSampler
        // AND warm Web Audio fallback voices so mute/volume & AnalyserNode metering capture 100% of audio!
        this.masterGain = this.ctx.createGain();
        this._setParam(this.masterGain.gain, this.muted ? 0 : this.volume, now);
        if (this.ctx.destination) {
            this.masterGain.connect(this.ctx.destination);
        }

        // Warm felt-piano lowpass filter specifically for the built-in Web Audio fallback voices
        if (typeof this.ctx.createBiquadFilter === "function") {
            this.bodyFilter = this.ctx.createBiquadFilter();
            this.bodyFilter.type = "lowpass";
            this._setParam(this.bodyFilter.frequency, 2900, now);
            this._setParam(this.bodyFilter.Q, 0.65, now);
            this.bodyFilter.connect(this.masterGain);

            // Dedicated unmuted audition bus so interactive chord/key previews stay audible
            // even when Play-Along guide audio (`masterGain`) is muted in Headphone Mode
            this._auditionFallbackFilter = this.ctx.createBiquadFilter();
            this._auditionFallbackFilter.type = "lowpass";
            this._setParam(this._auditionFallbackFilter.frequency, 2900, now);
            this._setParam(this._auditionFallbackFilter.Q, 0.65, now);
            if (this.ctx.destination) {
                this._auditionFallbackFilter.connect(this.ctx.destination);
            }
        } else {
            this.bodyFilter = null;
            this._auditionFallbackFilter = null;
        }

        // Bind shared stereo AcousticGuideSampler (GM 0 Grand Piano -> studio chain -> this.masterGain)
        this.guideSampler = getSharedAcousticGuideSampler(this.ctx);
        if (this.guideSampler) {
            this.guideSampler.registerInstrumentOutput("piano", this.masterGain);
        }
    }

    preloadGuideSampler() {
        if (!this.ctx) return Promise.resolve({ ready: false, mode: "fallback" });
        if (!this.masterGain) this._setupPianoBus();
        if (this.guideSampler && typeof this.guideSampler.load === "function") {
            return this.guideSampler.load().catch(() => ({ ready: false, mode: "fallback" }));
        }
        return Promise.resolve({ ready: false, mode: "fallback" });
    }

    /**
     * Initialize audio context on first user gesture (safe no-op in headless jsc if WebAudio is absent)
     */
    init() {
        if (!this.ctx) {
            const g = typeof window !== "undefined" ? window : globalThis;
            const AudioCtx = g.AudioContext || g.webkitAudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
        }

        this._setupPianoBus();
        if (this.backingTrack) {
            this.backingTrack.attachContext(this.ctx);
        }
        // Kick off non-blocking stereo SF3 load for soothing Play-Along sound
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
     * Mutes/unmutes ONLY the PianoSynthesizer voice bus (never mutes BackingTrackEngine).
     */
    setMuted(muted) {
        this.muted = Boolean(muted);
        if (this.masterGain && this.ctx) {
            this._setParam(this.masterGain.gain, this.muted ? 0 : this.volume, this.ctx.currentTime || 0);
        }
    }

    setVolume(vol) {
        this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.8));
        if (this.masterGain && this.ctx && !this.muted) {
            this._setParam(this.masterGain.gain, this.volume, this.ctx.currentTime || 0);
        }
    }

    getFrequency(midi) {
        if (midi >= 0 && midi < 128) {
            return this.midiFreqTable[midi];
        }
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    getActiveVoiceCount() {
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        this._pruneFinishedVoices(now);
        const sf3Voices = this.guideSampler ? this.guideSampler.getActiveVoiceCount("piano") : 0;
        return this.activeVoices.size + sf3Voices;
    }

    _pruneFinishedVoices(now) {
        if (this.activeVoices.size === 0) return;
        for (const [pitch, rec] of this.activeVoices.entries()) {
            if (now >= rec.endTime + 0.05) {
                this.activeVoices.delete(pitch);
            }
        }
    }

    /**
     * Clean 30ms fade-out release of all active piano notes (used on pause, seek, or Play-Along mute).
     * Guarantees `getActiveVoiceCount() === 0` immediately on return.
     */
    stopAllNotes() {
        if (this.guideSampler) {
            this.guideSampler.stopAll("piano");
        }
        if (this.activeVoices.size === 0) return;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;

        for (const voice of this.activeVoices.values()) {
            try {
                if (voice.gain && voice.gain.gain) {
                    if (typeof voice.gain.gain.cancelScheduledValues === "function") {
                        voice.gain.gain.cancelScheduledValues(now);
                    }
                    const cur = typeof voice.gain.gain.value === "number"
                        ? Math.max(0.0001, voice.gain.gain.value)
                        : 0.1;
                    this._setParam(voice.gain.gain, cur, now);
                    this._expRamp(voice.gain.gain, 0.0001, now + 0.03);
                }
                if (Array.isArray(voice.oscillators)) {
                    voice.oscillators.forEach((osc) => {
                        try { osc.stop(now + 0.035); } catch (_) {}
                    });
                }
            } catch (_) {}
        }
        this.activeVoices.clear();
    }

    stopAll() {
        this.stopAllNotes();
    }

    /**
     * Plays a soothing acoustic grand piano note (stereo SF3 via AcousticGuideSampler when ready,
     * with warm felt-piano Web Audio fallback during initial load or headless testing).
     *
     * @param {number} midi
     * @param {number} duration
     * @param {number} velocity
     * @param {number|{startTime?: number|null, ignoreMute?: boolean}|null} startTimeOrOpts
     */
    playNote(midi, duration = 0.5, velocity = 0.8, startTimeOrOpts = null) {
        let startTime = null;
        let ignoreMute = false;
        if (startTimeOrOpts && typeof startTimeOrOpts === "object") {
            startTime = startTimeOrOpts.startTime ?? null;
            ignoreMute = Boolean(startTimeOrOpts.ignoreMute);
        } else {
            startTime = startTimeOrOpts;
        }

        if (!this.ctx || (this.muted && !ignoreMute)) return false;
        if (this.ctx.state === "suspended") {
            Promise.resolve(this.resume()).catch(() => {});
        }
        if (!this.masterGain) this._setupPianoBus();

        const now = this.ctx.currentTime || 0;
        const t0 = (typeof startTime === "number" && Number.isFinite(startTime)) ? Math.max(now, startTime) : now;
        const dur = Math.max(0.16, Number(duration) || 0.5);
        const vel = Math.max(0.05, Math.min(1.0, Number(velocity) || 0.8));
        const useAuditionBypass = Boolean(ignoreMute && this.muted);

        // Primary path: Stereo MIT MuseScore_General Grand Piano + warm conservatory room reverb
        if (this.guideSampler && this.guideSampler.isReady()) {
            const sf3Opts = useAuditionBypass
                ? { useAuditionChannel: true, auditionVolume: Math.max(0.45, this.volume) }
                : undefined;
            if (this.guideSampler.playGuideNote("piano", midi, dur, vel, t0, sf3Opts)) {
                this.playNoteCount++;
                return true;
            }
        }

        // Soothing felt-piano Web Audio fallback (soft attack, gentle sine/triangle overtones, warm stereo width)
        this._pruneFinishedVoices(now);
        const freq = this.getFrequency(midi);

        if (this.activeVoices.has(midi)) {
            const oldVoice = this.activeVoices.get(midi);
            try {
                if (oldVoice.gain && oldVoice.gain.gain) {
                    if (typeof oldVoice.gain.gain.cancelScheduledValues === "function") {
                        oldVoice.gain.gain.cancelScheduledValues(t0);
                    }
                    const cur = typeof oldVoice.gain.gain.value === "number"
                        ? Math.max(0.0001, oldVoice.gain.gain.value)
                        : 0.1;
                    this._setParam(oldVoice.gain.gain, cur, t0);
                    this._expRamp(oldVoice.gain.gain, 0.0001, t0 + 0.035);
                }
                if (Array.isArray(oldVoice.oscillators)) {
                    oldVoice.oscillators.forEach((osc) => {
                        try { osc.stop(t0 + 0.04); } catch (_) {}
                    });
                }
            } catch (_) {}
            this.activeVoices.delete(midi);
        }

        const fallbackDest = useAuditionBypass
            ? (this._auditionFallbackFilter || this.ctx.destination || this.masterGain)
            : (this.bodyFilter || this.masterGain);
        const voiceGain = this.ctx.createGain();
        const voiceLevel = useAuditionBypass ? 0.58 * Math.max(0.45, this.volume) : 0.58;
        this._setParam(voiceGain.gain, voiceLevel, t0);

        // Subtle player-perspective stereo spread (bass slightly left, treble slightly right)
        const panVal = Math.max(-0.28, Math.min(0.28, ((midi - 60) / 36) * 0.24));
        if (Math.abs(panVal) > 0.01 && typeof this.ctx.createStereoPanner === "function") {
            try {
                const panner = this.ctx.createStereoPanner();
                this._setParam(panner.pan, panVal, t0);
                voiceGain.connect(panner);
                panner.connect(fallbackDest);
            } catch (_) {
                voiceGain.connect(fallbackDest);
            }
        } else {
            voiceGain.connect(fallbackDest);
        }

        // Warm felt-piano harmonic profile (mellow upper-partial rolloff, soft 12ms attack)
        const ring = Math.min(2.2, Math.max(0.42, dur * 1.25));
        const harmonics = [
            { mult: 1, type: "sine",     gain: 0.78 * vel, decay: ring * 1.15 },
            { mult: 2, type: "sine",     gain: 0.30 * vel, decay: ring * 0.75 },
            { mult: 3, type: "triangle", gain: 0.09 * vel, decay: ring * 0.45 }
        ];

        const oscillators = [];
        let maxEndTime = t0 + 0.35;

        harmonics.forEach((h) => {
            const osc = this.ctx.createOscillator();
            const hGain = this.ctx.createGain();

            const inharmonicity = 1 + (h.mult * h.mult * 0.0003);
            this._setParam(osc.frequency, freq * h.mult * inharmonicity, t0);
            osc.type = h.type;

            const decayEnd = t0 + Math.max(0.22, h.decay);
            const stopAt = decayEnd + 0.08;
            if (stopAt > maxEndTime) maxEndTime = stopAt;

            this._setParam(hGain.gain, 0.0001, t0);
            this._linRamp(hGain.gain, Math.max(0.0002, h.gain), t0 + 0.012); // Soft 12ms felt-hammer attack
            this._expRamp(hGain.gain, Math.max(0.0001, h.gain * 0.46), t0 + 0.10);
            this._expRamp(hGain.gain, 0.0001, decayEnd);

            osc.connect(hGain);
            hGain.connect(voiceGain);

            osc.start(t0);
            osc.stop(stopAt);
            oscillators.push(osc);
        });

        const voiceRecord = { gain: voiceGain, oscillators, endTime: maxEndTime };
        this.activeVoices.set(midi, voiceRecord);
        this.playNoteCount++;

        if (oscillators[0] && "onended" in oscillators[0]) {
            oscillators[0].onended = () => {
                if (this.activeVoices.get(midi) === voiceRecord) {
                    this.activeVoices.delete(midi);
                }
            };
        }
        return true;
    }

    /**
     * Auditions a piano chord with a natural subtle low-to-high roll (default 18 ms stagger).
     * Supports `{ ignoreMute: true }` so chord preview popups stay audible in Headphone Mode.
     *
     * @param {Array<number|{pitch?: number, midi?: number}>} midis
     * @param {number} duration
     * @param {{ ignoreMute?: boolean, staggerSec?: number, velocity?: number, startTime?: number|null }} options
     */
    playChord(midis, duration = 1.3, options = {}) {
        if (!this.ctx) this.init();
        const ignoreMute = Boolean(options && options.ignoreMute);
        if (!this.ctx || (this.muted && !ignoreMute)) {
            return { played: false, noteCount: 0 };
        }
        Promise.resolve(this.resume()).catch(() => {});
        if (!this.masterGain) this._setupPianoBus();

        const rawList = Array.isArray(midis) ? midis : [];
        const uniqueSet = new Set();
        for (let i = 0; i < rawList.length; i++) {
            const item = rawList[i];
            const val = typeof item === "number"
                ? item
                : (item && typeof item === "object" ? Number(item.pitch ?? item.midi) : NaN);
            const rounded = Math.round(val);
            if (Number.isFinite(rounded) && rounded >= 0 && rounded <= 127) {
                uniqueSet.add(rounded);
            }
        }
        const pitches = Array.from(uniqueSet).sort((a, b) => a - b);
        if (pitches.length === 0) {
            return { played: false, noteCount: 0 };
        }

        const dur = Math.max(0.25, Number(duration) || 1.3);
        const staggerSec = Number.isFinite(Number(options?.staggerSec))
            ? Math.max(0, Math.min(0.06, Number(options.staggerSec)))
            : 0.018;
        const baseVel = Number.isFinite(Number(options?.velocity))
            ? Math.max(0.1, Math.min(1.0, Number(options.velocity)))
            : 0.78;
        const noteVel = Math.max(0.42, baseVel * Math.min(1.0, 3.2 / Math.max(3, pitches.length)));

        const now = this.ctx.currentTime || 0;
        const startBase = (typeof options?.startTime === "number" && Number.isFinite(options.startTime))
            ? Math.max(now, options.startTime)
            : now;

        let playedCount = 0;
        for (let i = 0; i < pitches.length; i++) {
            if (this.playNote(pitches[i], dur, noteVel, { startTime: startBase + i * staggerSec, ignoreMute })) {
                playedCount++;
            }
        }
        return { played: playedCount > 0, noteCount: playedCount };
    }

    /**
     * Precision metronome wooden tick (independent of Play-Along piano note mute)
     * @param {boolean} isDownbeat - True for beat 1 of measure
     */
    playMetronomeClick(isDownbeat = false, time = null) {
        if (!this.ctx || this.volume <= 0.001) return;
        const t0 = time !== null ? time : (this.ctx.currentTime || 0);

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        // Downbeat is higher pitch wooden click
        this._setParam(osc.frequency, isDownbeat ? 1400 : 900, t0);
        this._expRamp(osc.frequency, 200, t0 + 0.03);
        osc.type = "sine";

        const level = (isDownbeat ? 0.55 : 0.32) * this.volume;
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
