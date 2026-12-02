/**
 * Microphone Audio Stream & Multi-Instrument Listener (Piano, Ukulele & Vocal)
 * ============================================================================
 * Manages Web Audio MediaStream, instrument-adaptive high-pass rumble filter
 * (52 Hz Piano / 180 Hz High-G Ukulele / 135 Hz Low-G Ukulele / 65 Hz Male
 * Vocal / 118 Hz Female Vocal), off-main-thread AudioWorklet frame capture
 * (with seamless AnalyserNode fallback), and dispatches detections from
 * CalibratedPolyphonicDetector, UkulelePolyphonicDetector, or VocalPitchDetector.
 */

import { CalibratedPolyphonicDetector } from "./polyphonic_detector.js";
import { UkulelePolyphonicDetector } from "./ukulele_detector.js";
import { VocalPitchDetector } from "./vocal_detector.js";

function _normalizeMicInstrument(raw) {
    if (raw === "ukulele") return "ukulele";
    if (raw === "vocal") return "vocal";
    return "piano";
}

export class PianoMicrophone {
    constructor(audioContext = null, options = {}) {
        this.ctx = audioContext;
        this.stream = null;
        this.source = null;
        this.filter = null;
        this.workletNode = null;
        this.silentGain = null;
        this.analyser = null;

        this.bufferSize = 4096;
        this.hopSize = 1024;
        this.timeDomainBuffer = new Float32Array(this.bufferSize);

        this.isListening = false;
        this.usingWorklet = false;
        this.workletModuleLoaded = false;
        this.animationId = null;

        const sr = this.ctx ? this.ctx.sampleRate : (options.sampleRate || 48000);
        this.instrument = _normalizeMicInstrument(options.instrument);
        this.ukuleleTuning = options.tuning === "low-g" ? "low-g" : "high-g";
        this._sensitivity = typeof options.sensitivity === "number" ? options.sensitivity : 0.75;

        // Multi-instrument detectors (shared audio pipeline, instant hot-swap)
        this.pianoDetector = new CalibratedPolyphonicDetector({ sampleRate: sr });
        this.ukuleleDetector = new UkulelePolyphonicDetector({
            sampleRate: sr,
            tuning: this.ukuleleTuning
        });
        this.vocalDetector = new VocalPitchDetector({
            sampleRate: sr,
            voiceType: options.voiceType || options.voiceProfile || "auto",
            tonicSaMidi: options.tonicSaMidi ?? options.saMidi ?? 49,
            tuningSystem: options.tuningSystem || options.vocalTuning || "just"
        });
        this.pianoDetector.setSensitivity(this._sensitivity);
        this.ukuleleDetector.setSensitivity(this._sensitivity);
        this.vocalDetector.setSensitivity(this._sensitivity);

        this.polyDetector = this._detectorFor(this.instrument);

        // Callbacks (supports onPitch, onPitchUpdate & continuous onVocalFrame)
        this.onPitch = options.onPitch || options.onPitchUpdate || null;
        this.onPitchUpdate = options.onPitchUpdate || null;
        this.onVocalFrame = options.onVocalFrame || null;
        this.onVolume = options.onVolume || null;
        this.onStatusChange = options.onStatusChange || null;
        this.onError = options.onError || null;
        this.getExpectedMidis = options.getExpectedMidis || null;
        this.getExpectedTargetFreq = options.getExpectedTargetFreq || null;
        this.onAudioFrame = options.onAudioFrame || null;

        // Dedicated acoustic tuner capture mode (lowers HPF to 95 Hz and routes raw frames directly)
        this.tunerMode = false;
        this.onTunerFrame = null;
    }

    _detectorFor(instrument) {
        if (instrument === "ukulele") return this.ukuleleDetector;
        if (instrument === "vocal") return this.vocalDetector;
        return this.pianoDetector;
    }

    _getTargetHpfHz() {
        if (this.tunerMode) {
            return 95;
        }
        if (this.instrument === "ukulele") {
            return this.ukuleleTuning === "low-g" ? 135 : 180;
        }
        if (this.instrument === "vocal") {
            return this.vocalDetector && this.vocalDetector.voiceType === "female" ? 118 : 65;
        }
        return 52;
    }

    setTunerMode(enabled, onTunerFrame = null) {
        this.tunerMode = Boolean(enabled);
        this.onTunerFrame = this.tunerMode && typeof onTunerFrame === "function" ? onTunerFrame : null;
        if (!this.tunerMode && this.polyDetector && typeof this.polyDetector.resetState === "function") {
            this.polyDetector.resetState();
        }
        this._applyLiveHpf();
        return this.tunerMode;
    }

    _applyLiveHpf() {
        if (this.filter && this.ctx) {
            try {
                this.filter.frequency.setValueAtTime(this._getTargetHpfHz(), this.ctx.currentTime);
            } catch (e) {}
        }
    }

    getInstrument() {
        return this.instrument;
    }

    setInstrument(instrument, { tuning, voiceType, voiceProfile, tonicSaMidi, saMidi, tuningSystem } = {}) {
        const nextInst = _normalizeMicInstrument(instrument);
        if (tuning === "low-g" || tuning === "high-g") {
            this.ukuleleTuning = tuning;
            this.ukuleleDetector.setTuning(tuning);
        }
        if (voiceType || voiceProfile || Number.isFinite(tonicSaMidi ?? saMidi) || tuningSystem) {
            this.vocalDetector.setVocalConfig({
                voiceType: voiceType || voiceProfile,
                tonicSaMidi: tonicSaMidi ?? saMidi,
                tuningSystem
            });
        }
        this.instrument = nextInst;
        this.polyDetector = this._detectorFor(nextInst);
        if (this.ctx && this.ctx.sampleRate) {
            this.polyDetector.setSampleRate(this.ctx.sampleRate);
        }
        this.polyDetector.setSensitivity(this._sensitivity);
        this.polyDetector.resetState();
        this._applyLiveHpf();
        return this.instrument;
    }

    setUkuleleTuning(tuning) {
        const nextTuning = tuning === "low-g" ? "low-g" : "high-g";
        this.ukuleleTuning = this.ukuleleDetector.setTuning(nextTuning);
        if (this.instrument === "ukulele") {
            this._applyLiveHpf();
        }
        return this.ukuleleTuning;
    }

    setVocalConfig(config = {}) {
        const updated = this.vocalDetector.setVocalConfig(config);
        if (this.instrument === "vocal") {
            this._applyLiveHpf();
        }
        return updated;
    }

    setTanpuraState(state = {}) {
        return this.vocalDetector.setTanpuraState(state);
    }

    setAudioContext(ctx) {
        if (this.ctx !== ctx) {
            this.ctx = ctx;
            this.workletModuleLoaded = false;
        }
        if (ctx && ctx.sampleRate) {
            if (this.pianoDetector) this.pianoDetector.setSampleRate(ctx.sampleRate);
            if (this.ukuleleDetector) this.ukuleleDetector.setSampleRate(ctx.sampleRate);
            if (this.vocalDetector) this.vocalDetector.setSampleRate(ctx.sampleRate);
        }
    }

    setSensitivity(level) {
        // level: 0 to 1 (default 0.75)
        this._sensitivity = level;
        if (this.pianoDetector) this.pianoDetector.setSensitivity(level);
        if (this.ukuleleDetector) this.ukuleleDetector.setSensitivity(level);
        if (this.vocalDetector) this.vocalDetector.setSensitivity(level);
    }

    reloadCalibrationProfile(newProfile, instrument = this.instrument) {
        // Supports BOTH reloadCalibrationProfile(profile, "vocal") and reloadCalibrationProfile("vocal", profile)
        let profileObj = newProfile;
        let inst = instrument;
        if (typeof newProfile === "string" && instrument && typeof instrument === "object") {
            inst = newProfile;
            profileObj = instrument;
        }
        const target = this._detectorFor(_normalizeMicInstrument(inst));
        if (target && typeof target.reloadProfile === "function") {
            target.reloadProfile(profileObj);
            if (_normalizeMicInstrument(inst) === "vocal" && this.instrument === "vocal") {
                this._applyLiveHpf();
            }
        }
    }

    _emitPitchResult(payload) {
        if (this.onPitch) {
            this.onPitch(payload);
        }
        if (this.onPitchUpdate && this.onPitchUpdate !== this.onPitch) {
            this.onPitchUpdate(payload);
        }
    }

    async start() {
        if (this.isListening) return true;

        try {
            if (!this.ctx) {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                this.ctx = new AudioContext();
            }

            if (this.ctx.state === "suspended") {
                await this.ctx.resume();
            }

            this.pianoDetector.setSampleRate(this.ctx.sampleRate);
            this.ukuleleDetector.setSampleRate(this.ctx.sampleRate);
            this.vocalDetector.setSampleRate(this.ctx.sampleRate);
            this.polyDetector.resetState();

            // Request raw acoustic audio without voice DSP (no echo cancellation, no speech gating, no AGC)
            this.stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                    latency: 0
                }
            });

            this.source = this.ctx.createMediaStreamSource(this.stream);

            // Instrument-adaptive highpass filter (52 Hz Piano / 180 Hz High-G Ukulele / 135 Hz Low-G Ukulele)
            this.filter = this.ctx.createBiquadFilter();
            this.filter.type = "highpass";
            this.filter.frequency.setValueAtTime(this._getTargetHpfHz(), this.ctx.currentTime);
            this.filter.Q.setValueAtTime(0.7, this.ctx.currentTime);

            this.source.connect(this.filter);

            // Attempt off-main-thread AudioWorklet pipeline first
            let workletReady = false;
            if (this.ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
                try {
                    if (!this.workletModuleLoaded) {
                        const workletUrl = new URL("./piano_worklet.js", import.meta.url);
                        await this.ctx.audioWorklet.addModule(workletUrl.href);
                        this.workletModuleLoaded = true;
                    }

                    this.workletNode = new AudioWorkletNode(this.ctx, "piano-capture-worklet", {
                        numberOfInputs: 1,
                        numberOfOutputs: 1,
                        outputChannelCount: [1],
                        processorOptions: {
                            windowSize: this.bufferSize,
                            hopSize: this.hopSize
                        }
                    });

                    // Connect through a zero-gain sink so Web Audio pulls quanta reliably across Safari/Chrome
                    this.silentGain = this.ctx.createGain();
                    this.silentGain.gain.setValueAtTime(0, this.ctx.currentTime);

                    this.workletNode.port.onmessage = (event) => {
                        if (!this.isListening) return;
                        const msg = event.data;
                        if (msg && msg.type === "audio_frame") {
                            if (msg.sampleRate) {
                                this.polyDetector.setSampleRate(msg.sampleRate);
                            }
                            this._processFrame(msg.frame, msg.rms);
                        }
                    };

                    this.filter.connect(this.workletNode);
                    this.workletNode.connect(this.silentGain);
                    this.silentGain.connect(this.ctx.destination);

                    this.usingWorklet = true;
                    workletReady = true;
                } catch (workletErr) {
                    console.warn("AudioWorklet unavailable, falling back to AnalyserNode loop:", workletErr);
                    workletReady = false;
                }
            }

            // Fallback: AnalyserNode + requestAnimationFrame loop
            if (!workletReady) {
                this.usingWorklet = false;
                this.analyser = this.ctx.createAnalyser();
                this.analyser.fftSize = this.bufferSize;
                this.analyser.smoothingTimeConstant = 0.05;
                this.filter.connect(this.analyser);
                this.startFallbackLoop();
            }

            this.isListening = true;
            if (this.onStatusChange) this.onStatusChange("listening");
            return true;
        } catch (err) {
            console.error("Microphone access error:", err);
            this.isListening = false;
            if (this.onError) this.onError(err);
            if (this.onStatusChange) this.onStatusChange("error");
            return false;
        }
    }

    _processFrame(frame, precomputedRms = undefined) {
        if (this.tunerMode && this.onTunerFrame) {
            let rms = precomputedRms;
            if (typeof rms !== "number") {
                let sum = 0;
                for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
                rms = frame.length > 0 ? Math.sqrt(sum / frame.length) : 0;
            }
            const volumePercent = Math.min(100, Math.round(rms * 450));
            if (this.onVolume) {
                this.onVolume(volumePercent);
            }
            this.onTunerFrame(frame, {
                sampleRate: this.ctx ? this.ctx.sampleRate : (this.polyDetector?.sampleRate || 48000),
                rms,
                volumePercent
            });
            return;
        }

        const expectedMidis = this.getExpectedMidis ? this.getExpectedMidis() : null;
        const detectContext = {
            rms: precomputedRms,
            expectedMidis
        };
        // Only override strum-buffer mode when score targets are actually active at the playhead;
        // when expectedMidis is null (between notes, post-hit decay, or free play), keep the
        // persistence-verified strum buffer active so free chords unify and 2-frame body thumps are pruned.
        if (this.instrument === "ukulele" && Array.isArray(expectedMidis) && expectedMidis.length > 0) {
            detectContext.isChordExpected = expectedMidis.length > 1;
        }
        if (this.instrument === "vocal" && typeof this.getExpectedTargetFreq === "function") {
            const targetHz = this.getExpectedTargetFreq();
            if (typeof targetHz === "number" && Number.isFinite(targetHz) && targetHz > 40) {
                detectContext.expectedTargetHz = targetHz;
            }
        }

        const result = this.polyDetector.detect(frame, detectContext);

        const rms = result.rms || 0;
        if (this.onAudioFrame) {
            this.onAudioFrame(frame, {
                sampleRate: this.ctx ? this.ctx.sampleRate : (this.polyDetector?.sampleRate || 48000),
                hopSize: this.hopSize,
                usingWorklet: this.usingWorklet,
                rms,
                expectedMidis,
                result
            });
        }
        const volumePercent = Math.min(100, Math.round(rms * 450));
        if (this.onVolume) {
            this.onVolume(volumePercent);
        }

        if (this.instrument === "vocal") {
            const vocalPayload = {
                ...result,
                instrument: "vocal",
                volumePercent
            };
            if (this.onVocalFrame) {
                this.onVocalFrame(vocalPayload);
            }
            this._emitPitchResult(vocalPayload);
            return;
        }

        if (!result.silence && result.activeNotes && result.activeNotes.length > 0) {
            this._emitPitchResult({
                ...result,
                instrument: this.instrument,
                volumePercent
            });
        } else {
            this._emitPitchResult({
                silence: true,
                instrument: this.instrument,
                rms,
                volumePercent,
                activeNotes: [],
                onsetNotes: [],
                activeMidis: [],
                onsetMidis: [],
                detectedChord: result.detectedChord || null,
                dominantFreq: result.dominantFreq || null,
                dominantMidi: result.dominantMidi ?? null,
                centsOff: result.centsOff ?? null,
                tunerNote: result.tunerNote || null,
                strumPending: Boolean(result.strumPending)
            });
        }
    }

    stop() {
        this.isListening = false;
        if (this.animationId && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }

        if (this.workletNode) {
            try {
                this.workletNode.port.postMessage({ type: "stop" });
                this.workletNode.disconnect();
            } catch (e) {}
            this.workletNode = null;
        }

        if (this.silentGain) {
            try { this.silentGain.disconnect(); } catch (e) {}
            this.silentGain = null;
        }

        if (this.analyser) {
            try { this.analyser.disconnect(); } catch (e) {}
            this.analyser = null;
        }

        if (this.filter) {
            try { this.filter.disconnect(); } catch (e) {}
            this.filter = null;
        }

        if (this.stream) {
            this.stream.getTracks().forEach((track) => track.stop());
            this.stream = null;
        }

        if (this.source) {
            try { this.source.disconnect(); } catch (e) {}
            this.source = null;
        }

        if (this.onStatusChange) this.onStatusChange("stopped");
    }

    startFallbackLoop() {
        if (typeof requestAnimationFrame !== "function") return;
        let lastRunMs = 0;
        const analyze = (now) => {
            if (!this.isListening || !this.analyser) return;

            // Throttle fallback loop to ~21ms hop interval matching AudioWorklet
            if (now - lastRunMs >= 20) {
                lastRunMs = now;
                this.analyser.getFloatTimeDomainData(this.timeDomainBuffer);
                this._processFrame(this.timeDomainBuffer);
            }

            this.animationId = requestAnimationFrame(analyze);
        };

        this.animationId = requestAnimationFrame(analyze);
    }
}
