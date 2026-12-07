/**
 * Microphone Audio Stream & Multi-Instrument Listener (Piano, Ukulele, Guitar & Vocal)
 * ====================================================================================
 * Manages Web Audio MediaStream, instrument-adaptive high-pass rumble filter
 * (52 Hz Piano / 180 Hz High-G Ukulele / 135 Hz Low-G Ukulele / 58 Hz Standard
 * Guitar / 48 Hz Drop-D & Alt Guitar / 65 Hz Male Vocal / 118 Hz Female Vocal),
 * off-main-thread AudioWorklet frame capture (with seamless AnalyserNode fallback),
 * and dispatches detections from CalibratedPolyphonicDetector,
 * UkulelePolyphonicDetector, GuitarPolyphonicDetector, or VocalPitchDetector.
 */

import { CalibratedPolyphonicDetector } from "./polyphonic_detector.js";
import { UkulelePolyphonicDetector } from "./ukulele_detector.js";
import { GuitarPolyphonicDetector } from "./guitar_detector.js";
import { CALIBRATED_GUITAR_PROFILE } from "./guitar_profile.js";
import { VocalPitchDetector } from "./vocal_detector.js";

const VALID_GUITAR_TUNINGS = new Set([
    "standard",
    "drop-d",
    "half-step-down",
    "dadgad",
    "open-g",
    "open-d"
]);

const STRONG_BT_DEVICE_RE = /\b(bluetooth|hands[\s-]?free|hfp|sco|airpods|pixel\s+buds|galaxy\s+buds|oneplus\s+buds|nothing\s+ear|beats\s+fit|beats\s+studio|powerbeats|soundcore|wf-1000|wh-1000|quietcomfort|bose\s+qc|jabra\s+elite|earbuds|wireless\s+headset|wireless\s+earbuds|bt\s+headset|bt\s+audio)\b/i;
const SECONDARY_BT_DEVICE_RE = /\b(buds|beats|bose|jabra|shokz|aftershokz|sony\s+(?:wh|wf)|jbl\s+(?:live|tune|tour|reflect|endurance|vibe)|sennheiser\s+(?:momentum|cx|hd\s*\d+bt))\b/i;
const WIRED_OR_BUILTIN_EXCLUSION_RE = /\b(usb|wired|3\.5\s?mm|line[\s-]?in|built[\s-]?in|internal|macbook|imac|iphone|ipad)\b/i;
const BUILTIN_MIC_RE = /\b(built[\s-]?in|internal|macbook|imac|iphone|ipad|android|camcorder|microphone\s+array|speakerphone|bottom\s+mic|top\s+mic|realtek|coreaudio)\b/i;

export function isLikelyBluetoothDeviceLabel(label) {
    const text = String(label || "").trim();
    if (!text) return false;
    if (STRONG_BT_DEVICE_RE.test(text)) return true;
    if (WIRED_OR_BUILTIN_EXCLUSION_RE.test(text)) return false;
    return SECONDARY_BT_DEVICE_RE.test(text);
}

export function isBuiltInMicLabel(label) {
    const text = String(label || "").trim();
    if (!text) return false;
    if (isLikelyBluetoothDeviceLabel(text)) return false;
    return BUILTIN_MIC_RE.test(text);
}

function _buildActiveInputInfo({ deviceId = null, label = "", trackSampleRate = 0, ctxSampleRate = 0 } = {}) {
    const tSr = Number.isFinite(trackSampleRate) && trackSampleRate > 0 ? Math.round(trackSampleRate) : 0;
    const cSr = Number.isFinite(ctxSampleRate) && ctxSampleRate > 0 ? Math.round(ctxSampleRate) : 0;
    const lowRateSco = (tSr > 0 && tSr <= 16000) || (cSr > 0 && cSr <= 16000);
    const effectiveSampleRate = (tSr > 0 && tSr <= 16000)
        ? tSr
        : (cSr > 0 && cSr <= 16000 ? cSr : (tSr || cSr || 48000));
    const cleanLabel = String(label || "").trim();
    const btLabel = isLikelyBluetoothDeviceLabel(cleanLabel);
    const isLikelyBluetoothSco = Boolean(lowRateSco || btLabel);

    let warning = null;
    if (lowRateSco) {
        warning = `Bluetooth hands-free mic active (${effectiveSampleRate} Hz). Switch input to your Built-In Microphone for accurate chord/pitch detection and full-quality earbud sound.`;
    } else if (btLabel) {
        warning = `Bluetooth headset microphone detected (${cleanLabel}). Switch input to your Built-In Microphone so earbuds stay in stereo A2DP mode and chords detect accurately.`;
    }

    return {
        deviceId: deviceId ? String(deviceId) : null,
        label: cleanLabel,
        sampleRate: effectiveSampleRate,
        isLikelyBluetoothSco,
        warning
    };
}

function _extractOnsetDelayMs(result) {
    let maxDelay = Number.isFinite(result?.onsetDelayMs) ? result.onsetDelayMs : 0;
    if (Array.isArray(result?.onsetNotes)) {
        for (let i = 0; i < result.onsetNotes.length; i++) {
            const d = result.onsetNotes[i]?.onsetDelayMs;
            if (Number.isFinite(d) && d > maxDelay) maxDelay = d;
        }
    }
    return Math.max(0, Math.min(160, Math.round(maxDelay)));
}

function _normalizeMicInstrument(raw) {
    if (raw === "ukulele") return "ukulele";
    if (raw === "guitar") return "guitar";
    if (raw === "vocal") return "vocal";
    return "piano";
}

function _normalizeGuitarTuning(raw) {
    const key = String(raw || "standard").toLowerCase();
    return VALID_GUITAR_TUNINGS.has(key) ? key : "standard";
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
        this._isStarting = false;
        this._startSessionId = 0;
        this.usingWorklet = false;
        this.workletModuleLoaded = false;
        this.animationId = null;

        const sr = this.ctx ? this.ctx.sampleRate : (options.sampleRate || 48000);
        this.instrument = _normalizeMicInstrument(options.instrument);
        this.ukuleleTuning = options.tuning === "low-g" ? "low-g" : "high-g";
        this.guitarTuning = options.guitarTuning
            ? _normalizeGuitarTuning(options.guitarTuning)
            : (this.instrument === "guitar" && options.tuning ? _normalizeGuitarTuning(options.tuning) : "standard");
        this._sensitivity = typeof options.sensitivity === "number" ? options.sensitivity : 0.75;

        // Multi-instrument detectors (shared audio pipeline, instant hot-swap)
        this.pianoDetector = new CalibratedPolyphonicDetector({ sampleRate: sr });
        this.ukuleleDetector = new UkulelePolyphonicDetector({
            sampleRate: sr,
            tuning: this.ukuleleTuning
        });
        this.guitarDetector = new GuitarPolyphonicDetector({
            sampleRate: sr,
            tuning: this.guitarTuning,
            profile: options.guitarProfile || CALIBRATED_GUITAR_PROFILE
        });
        this.vocalDetector = new VocalPitchDetector({
            sampleRate: sr,
            voiceType: options.voiceType || options.voiceProfile || "auto",
            tonicSaMidi: options.tonicSaMidi ?? options.saMidi ?? 49,
            tuningSystem: options.tuningSystem || options.vocalTuning || "just"
        });
        this.pianoDetector.setSensitivity(this._sensitivity);
        this.ukuleleDetector.setSensitivity(this._sensitivity);
        this.guitarDetector.setSensitivity(this._sensitivity);
        this.vocalDetector.setSensitivity(this._sensitivity);

        this.polyDetector = this._detectorFor(this.instrument);

        // Callbacks (supports onPitch, onPitchUpdate, onNotesDetected & continuous onVocalFrame)
        this.onPitch = options.onPitch || options.onPitchUpdate || null;
        this.onPitchUpdate = options.onPitchUpdate || null;
        this.onNotesDetected = options.onNotesDetected || null;
        this.onVocalFrame = options.onVocalFrame || null;
        this.onVolume = options.onVolume || null;
        this.onStatusChange = options.onStatusChange || null;
        this.onError = options.onError || null;
        this.onAudioDevicesChanged = options.onAudioDevicesChanged || null;
        this.getExpectedMidis = options.getExpectedMidis || null;
        this.getExpectedTargetFreq = options.getExpectedTargetFreq || null;
        this.onAudioFrame = options.onAudioFrame || null;

        // Dedicated acoustic tuner capture mode (95 Hz Ukulele / 48 Hz Guitar)
        this.tunerMode = false;
        this.onTunerFrame = null;

        // Microphone device selection & Bluetooth HFP/SCO telemetry
        const rawDevId = options.deviceId || options.inputDeviceId || null;
        this.selectedDeviceId = (!rawDevId || rawDevId === "auto") ? null : String(rawDevId);
        this._activeInputInfo = _buildActiveInputInfo({
            deviceId: this.selectedDeviceId,
            label: "",
            ctxSampleRate: sr
        });

        // Raw 128-sample acoustic loopback calibration tap
        this._calibrationTap = null;
        this._calFallbackTimer = null;
        this._calFallbackFrame = 0;
        this._calFallbackBuf = new Float32Array(256);

        // Guarded devicechange listener for automatic audio route / mic list refresh
        this._deviceChangeListenerAttached = false;
        this._onDeviceChange = async () => {
            try {
                const inputDevices = await this.listInputDevices();
                const outputDevices = await this.listOutputDevices();
                if (this.isListening) {
                    await this._refreshActiveInputInfo(inputDevices);
                }
                if (typeof this.onAudioDevicesChanged === "function") {
                    this.onAudioDevicesChanged({
                        inputDevices,
                        outputDevices,
                        activeInput: this.getActiveInputInfo()
                    });
                }
            } catch (_err) {}
        };
        this._bindDeviceChangeListener();
    }

    get isRunning() {
        return Boolean(this.isListening);
    }

    getAudioContext() {
        return this.ctx;
    }

    _bindDeviceChangeListener() {
        if (this._deviceChangeListenerAttached) return;
        if (
            typeof navigator !== "undefined" &&
            navigator &&
            navigator.mediaDevices &&
            typeof navigator.mediaDevices.addEventListener === "function"
        ) {
            try {
                navigator.mediaDevices.addEventListener("devicechange", this._onDeviceChange);
                this._deviceChangeListenerAttached = true;
            } catch (_err) {}
        }
    }

    _unbindDeviceChangeListener() {
        if (!this._deviceChangeListenerAttached) return;
        if (
            typeof navigator !== "undefined" &&
            navigator &&
            navigator.mediaDevices &&
            typeof navigator.mediaDevices.removeEventListener === "function"
        ) {
            try {
                navigator.mediaDevices.removeEventListener("devicechange", this._onDeviceChange);
            } catch (_err) {}
        }
        this._deviceChangeListenerAttached = false;
    }

    async listInputDevices() {
        if (
            typeof navigator === "undefined" ||
            !navigator ||
            !navigator.mediaDevices ||
            typeof navigator.mediaDevices.enumerateDevices !== "function"
        ) {
            return [];
        }
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const inputs = [];
            let idx = 0;
            for (let i = 0; i < devices.length; i++) {
                const d = devices[i];
                if (!d || d.kind !== "audioinput") continue;
                idx++;
                const rawLabel = String(d.label || "").trim();
                const label = rawLabel || `Microphone ${idx}`;
                const devId = String(d.deviceId || "");
                const isSelected = Boolean(
                    (this.selectedDeviceId && devId === this.selectedDeviceId) ||
                    (!this.selectedDeviceId && this._activeInputInfo?.deviceId && devId === this._activeInputInfo.deviceId)
                );
                inputs.push({
                    deviceId: devId,
                    groupId: String(d.groupId || ""),
                    label,
                    rawLabel,
                    isLikelyBluetooth: isLikelyBluetoothDeviceLabel(rawLabel),
                    isBuiltIn: isBuiltInMicLabel(rawLabel),
                    isSelected
                });
            }
            return inputs;
        } catch (_err) {
            return [];
        }
    }

    async listOutputDevices() {
        if (
            typeof navigator === "undefined" ||
            !navigator ||
            !navigator.mediaDevices ||
            typeof navigator.mediaDevices.enumerateDevices !== "function"
        ) {
            return [];
        }
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const outputs = [];
            let idx = 0;
            for (let i = 0; i < devices.length; i++) {
                const d = devices[i];
                if (!d || d.kind !== "audiooutput") continue;
                idx++;
                const rawLabel = String(d.label || "").trim();
                const label = rawLabel || `Audio Output ${idx}`;
                outputs.push({
                    deviceId: String(d.deviceId || ""),
                    groupId: String(d.groupId || ""),
                    label,
                    rawLabel,
                    isLikelyBluetooth: isLikelyBluetoothDeviceLabel(rawLabel),
                    isBuiltIn: isBuiltInMicLabel(rawLabel)
                });
            }
            return outputs;
        } catch (_err) {
            return [];
        }
    }

    async _selectAutoPreferredDeviceId() {
        const inputs = await this.listInputDevices();
        if (!inputs || inputs.length === 0) return null;

        const labeled = inputs.filter((d) => d.rawLabel && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications");
        if (labeled.length === 0) return null;

        // 1. Strongly prefer a non-Bluetooth built-in microphone when labels are exposed
        const builtIn = labeled.find((d) => d.isBuiltIn && !d.isLikelyBluetooth);
        if (builtIn) return builtIn.deviceId;

        // 2. If any Bluetooth mic or Bluetooth-labeled default is present, pick the first non-Bluetooth mic
        const anyBt = inputs.some((d) => d.isLikelyBluetooth);
        if (anyBt) {
            const nonBt = labeled.find((d) => !d.isLikelyBluetooth);
            if (nonBt) return nonBt.deviceId;
        }
        return null;
    }

    async _refreshActiveInputInfo(prelistedInputs = null) {
        const track = this.stream && typeof this.stream.getAudioTracks === "function"
            ? this.stream.getAudioTracks()[0]
            : null;
        const settings = track && typeof track.getSettings === "function" ? (track.getSettings() || {}) : {};
        const deviceId = settings.deviceId || this.selectedDeviceId || null;
        let label = (track && track.label) ? String(track.label).trim() : "";

        if (!label && deviceId) {
            const list = Array.isArray(prelistedInputs) ? prelistedInputs : await this.listInputDevices();
            const match = list.find((d) => d.deviceId === deviceId);
            if (match && match.rawLabel) label = match.rawLabel;
        }

        this._activeInputInfo = _buildActiveInputInfo({
            deviceId,
            label,
            trackSampleRate: Number(settings.sampleRate) || 0,
            ctxSampleRate: this.ctx ? Number(this.ctx.sampleRate) || 0 : 0
        });
        return this.getActiveInputInfo();
    }

    getActiveInputInfo() {
        return {
            deviceId: this._activeInputInfo.deviceId,
            label: this._activeInputInfo.label,
            sampleRate: this._activeInputInfo.sampleRate,
            isLikelyBluetoothSco: this._activeInputInfo.isLikelyBluetoothSco,
            warning: this._activeInputInfo.warning
        };
    }

    async setInputDeviceId(deviceId) {
        const nextId = (!deviceId || deviceId === "auto") ? null : String(deviceId);
        this.selectedDeviceId = nextId;

        if (this.isListening) {
            const savedCalTap = this._calibrationTap;
            this._stopStreamInternal({ preserveCalibrationTap: true, emitStatus: false });
            await this.start();
            if (savedCalTap && this.isListening) {
                this.setCalibrationTap(savedCalTap);
            }
        } else {
            this._activeInputInfo = _buildActiveInputInfo({
                deviceId: nextId,
                label: "",
                ctxSampleRate: this.ctx ? Number(this.ctx.sampleRate) || 0 : 48000
            });
        }
        return this.getActiveInputInfo();
    }

    _startCalibrationFallbackLoop() {
        this._stopCalibrationFallbackLoop();
        if (!this._calibrationTap || !this.analyser || !this.isListening) return;
        const setInt = typeof setInterval === "function" ? setInterval : null;
        if (!setInt) return;
        const sr = this.ctx ? this.ctx.sampleRate : 48000;
        const chunkLen = 128;
        if (!this._calFallbackBuf || this._calFallbackBuf.length !== chunkLen) {
            this._calFallbackBuf = new Float32Array(chunkLen);
        }
        this._calFallbackFrame = Math.round((this.ctx ? this.ctx.currentTime : 0) * sr);
        this._calFallbackTimer = setInt(() => {
            if (!this.isListening || !this._calibrationTap || !this.analyser) {
                this._stopCalibrationFallbackLoop();
                return;
            }
            this.analyser.getFloatTimeDomainData(this.timeDomainBuffer);
            const samples = new Float32Array(chunkLen);
            samples.set(this.timeDomainBuffer.subarray(this.timeDomainBuffer.length - chunkLen));
            const frame = this.ctx && typeof this.ctx.currentTime === "number"
                ? Math.max(this._calFallbackFrame, Math.round(this.ctx.currentTime * sr) - chunkLen)
                : this._calFallbackFrame;
            this._calFallbackFrame = frame + chunkLen;
            this._calibrationTap({
                samples,
                frame,
                sampleRate: sr,
                audioCtxTime: this.ctx ? this.ctx.currentTime : 0
            });
        }, 4);
    }

    _stopCalibrationFallbackLoop() {
        if (this._calFallbackTimer !== null && typeof clearInterval === "function") {
            clearInterval(this._calFallbackTimer);
            this._calFallbackTimer = null;
        }
    }

    setCalibrationTap(callback) {
        const fn = typeof callback === "function" ? callback : null;
        this._calibrationTap = fn;

        if (this.usingWorklet && this.workletNode && this.workletNode.port) {
            try {
                this.workletNode.port.postMessage({
                    type: "setCalibrationMode",
                    enabled: Boolean(fn)
                });
            } catch (_err) {}
        } else if (fn && this.isListening && this.analyser) {
            this._startCalibrationFallbackLoop();
        }

        if (!fn) {
            this._stopCalibrationFallbackLoop();
            if (this.polyDetector && typeof this.polyDetector.resetState === "function") {
                this.polyDetector.resetState();
            }
        }
        return Boolean(this._calibrationTap);
    }

    _detectorFor(instrument) {
        if (instrument === "ukulele") return this.ukuleleDetector;
        if (instrument === "guitar") return this.guitarDetector;
        if (instrument === "vocal") return this.vocalDetector;
        return this.pianoDetector;
    }

    _getTargetHpfHz() {
        if (this.tunerMode) {
            return this.instrument === "guitar" ? 48 : 95;
        }
        if (this.instrument === "ukulele") {
            return this.ukuleleTuning === "low-g" ? 135 : 180;
        }
        if (this.instrument === "guitar") {
            return (this.guitarDetector && typeof this.guitarDetector.hpfHz === "number")
                ? this.guitarDetector.hpfHz
                : (this.guitarTuning === "standard" ? 58 : 48);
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

    setInstrument(instrument, { tuning, guitarTuning, voiceType, voiceProfile, tonicSaMidi, saMidi, tuningSystem } = {}) {
        const nextInst = _normalizeMicInstrument(instrument);
        if (tuning === "low-g" || tuning === "high-g") {
            this.ukuleleTuning = tuning;
            this.ukuleleDetector.setTuning(tuning);
        }
        const reqGuitarTuning = guitarTuning || (nextInst === "guitar" && tuning ? tuning : null);
        if (reqGuitarTuning && VALID_GUITAR_TUNINGS.has(String(reqGuitarTuning).toLowerCase())) {
            this.guitarTuning = this.guitarDetector.setTuning(_normalizeGuitarTuning(reqGuitarTuning));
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

    setGuitarTuning(tuning) {
        const nextTuning = _normalizeGuitarTuning(tuning);
        this.guitarTuning = this.guitarDetector.setTuning(nextTuning);
        if (this.instrument === "guitar") {
            this._applyLiveHpf();
        }
        return this.guitarTuning;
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
            if (this.guitarDetector) this.guitarDetector.setSampleRate(ctx.sampleRate);
            if (this.vocalDetector) this.vocalDetector.setSampleRate(ctx.sampleRate);
        }
    }

    setSensitivity(level) {
        // level: 0 to 1 (default 0.75)
        this._sensitivity = level;
        if (this.pianoDetector) this.pianoDetector.setSensitivity(level);
        if (this.ukuleleDetector) this.ukuleleDetector.setSensitivity(level);
        if (this.guitarDetector) this.guitarDetector.setSensitivity(level);
        if (this.vocalDetector) this.vocalDetector.setSensitivity(level);
    }

    reloadCalibrationProfile(newProfile, instrument = this.instrument) {
        // Supports BOTH reloadCalibrationProfile(profile, "guitar") and reloadCalibrationProfile("guitar", profile)
        let profileObj = newProfile;
        let inst = instrument;
        if (typeof newProfile === "string" && instrument && typeof instrument === "object") {
            inst = newProfile;
            profileObj = instrument;
        }
        const normalizedInst = _normalizeMicInstrument(inst);
        const target = this._detectorFor(normalizedInst);
        if (target && typeof target.reloadProfile === "function") {
            target.reloadProfile(profileObj);
            if (
                (normalizedInst === "vocal" && this.instrument === "vocal") ||
                (normalizedInst === "guitar" && this.instrument === "guitar")
            ) {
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
        const sessionId = ++this._startSessionId;
        this._isStarting = true;

        try {
            if (!this.ctx) {
                const g = typeof window !== "undefined" ? window : globalThis;
                const AudioCtx = g.AudioContext || g.webkitAudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
                if (!AudioCtx) {
                    throw new Error("Web Audio API AudioContext is unavailable");
                }
                this.ctx = new AudioCtx();
            }

            if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
                await this.ctx.resume();
            }
            if (sessionId !== this._startSessionId) return false;

            this.pianoDetector.setSampleRate(this.ctx.sampleRate);
            this.ukuleleDetector.setSampleRate(this.ctx.sampleRate);
            this.guitarDetector.setSampleRate(this.ctx.sampleRate);
            this.vocalDetector.setSampleRate(this.ctx.sampleRate);
            this.polyDetector.resetState();

            if (
                typeof navigator === "undefined" ||
                !navigator ||
                !navigator.mediaDevices ||
                typeof navigator.mediaDevices.getUserMedia !== "function"
            ) {
                throw new Error("Microphone getUserMedia API is unavailable");
            }

            // Request raw acoustic audio without voice DSP (no echo cancellation, no speech gating, no AGC)
            const baseAudioConstraints = {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                latency: 0
            };

            let targetConstraints = { ...baseAudioConstraints };
            let usedExplicitDevice = false;

            if (this.selectedDeviceId) {
                targetConstraints.deviceId = { exact: this.selectedDeviceId };
                usedExplicitDevice = true;
            } else {
                const autoDeviceId = await this._selectAutoPreferredDeviceId();
                if (sessionId !== this._startSessionId) return false;
                if (autoDeviceId) {
                    targetConstraints.deviceId = { ideal: autoDeviceId };
                }
            }

            // Keep Android Bluetooth earbuds in 48 kHz A2DP stereo mode on every mic open
            // (Chromium skips onPermissionRequest on repeat opens after the first grant)
            let preMicRouteSig = null;
            try {
                if (typeof window !== "undefined" && window.LearnMusicAndroid) {
                    const preRaw = typeof window.LearnMusicAndroid.ensureA2dpMediaMode === "function"
                        ? window.LearnMusicAndroid.ensureA2dpMediaMode()
                        : (typeof window.LearnMusicAndroid.getAudioRoutingInfo === "function"
                            ? window.LearnMusicAndroid.getAudioRoutingInfo()
                            : null);
                    if (preRaw) {
                        const preParsed = typeof preRaw === "string" ? JSON.parse(preRaw) : preRaw;
                        if (preParsed && typeof preParsed === "object") {
                            preMicRouteSig = JSON.stringify({
                                outputType: preParsed.outputType || "",
                                outputName: preParsed.outputName || "",
                                isBluetoothOutput: Boolean(preParsed.isBluetoothOutput),
                                isBluetoothScoInput: Boolean(preParsed.isBluetoothScoInput),
                                inputType: preParsed.inputType || "",
                                inputName: preParsed.inputName || ""
                            });
                        }
                    }
                }
            } catch (_err) {}

            let acquiredStream = null;
            try {
                acquiredStream = await navigator.mediaDevices.getUserMedia({
                    audio: targetConstraints
                });
            } catch (gumErr) {
                // Gracefully fall back if a previously saved device was unplugged
                if (usedExplicitDevice && (gumErr?.name === "OverconstrainedError" || gumErr?.name === "NotFoundError")) {
                    this.selectedDeviceId = null;
                    acquiredStream = await navigator.mediaDevices.getUserMedia({
                        audio: baseAudioConstraints
                    });
                } else {
                    throw gumErr;
                }
            }

            if (sessionId !== this._startSessionId) {
                if (acquiredStream && typeof acquiredStream.getTracks === "function") {
                    acquiredStream.getTracks().forEach((track) => {
                        try { track.stop(); } catch (_err) {}
                    });
                }
                return false;
            }
            this.stream = acquiredStream;

            await this._refreshActiveInputInfo();
            if (sessionId !== this._startSessionId) {
                this._stopStreamInternal({ preserveCalibrationTap: false, emitStatus: false });
                return false;
            }

            // Re-check Android audio routing after getUserMedia() opens the mic stream so any
            // Bluetooth HFP/SCO fallback triggered by AudioRecord is caught and surfaced immediately.
            try {
                if (typeof window !== "undefined" && window.LearnMusicAndroid) {
                    let postRaw = null;
                    if (typeof window.LearnMusicAndroid.ensureA2dpMediaMode === "function") {
                        postRaw = window.LearnMusicAndroid.ensureA2dpMediaMode();
                    }
                    if (!postRaw && typeof window.LearnMusicAndroid.getAudioRoutingInfo === "function") {
                        postRaw = window.LearnMusicAndroid.getAudioRoutingInfo();
                    }
                    if (postRaw) {
                        const postParsed = typeof postRaw === "string" ? JSON.parse(postRaw) : postRaw;
                        if (postParsed && typeof postParsed === "object") {
                            const postRouteSig = JSON.stringify({
                                outputType: postParsed.outputType || "",
                                outputName: postParsed.outputName || "",
                                isBluetoothOutput: Boolean(postParsed.isBluetoothOutput),
                                isBluetoothScoInput: Boolean(postParsed.isBluetoothScoInput),
                                inputType: postParsed.inputType || "",
                                inputName: postParsed.inputName || ""
                            });
                            const routeChanged = preMicRouteSig !== null
                                ? postRouteSig !== preMicRouteSig
                                : postRouteSig !== this._lastAndroidRouteSig;
                            this._lastAndroidRouteSig = postRouteSig;
                            if (
                                (routeChanged || Boolean(postParsed.isBluetoothScoInput)) &&
                                typeof window.__learnMusicOnAudioRouteChange === "function"
                            ) {
                                window.__learnMusicOnAudioRouteChange(postParsed);
                            }
                        }
                    }
                }
            } catch (_err) {}

            this.source = this.ctx.createMediaStreamSource(this.stream);

            // Instrument-adaptive highpass filter (52 Hz Piano / 180 Hz High-G Ukulele / 135 Hz Low-G Ukulele / 58-48 Hz Guitar / 65-118 Hz Vocal)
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
                        const workletHref = typeof URL === "function"
                            ? new URL("./piano_worklet.js", import.meta.url).href
                            : "./js/audio/piano_worklet.js";
                        await this.ctx.audioWorklet.addModule(workletHref);
                        this.workletModuleLoaded = true;
                        if (sessionId !== this._startSessionId) {
                            this._stopStreamInternal({ preserveCalibrationTap: false, emitStatus: false });
                            return false;
                        }
                    }

                    this.workletNode = new AudioWorkletNode(this.ctx, "piano-capture-worklet", {
                        numberOfInputs: 1,
                        numberOfOutputs: 1,
                        outputChannelCount: [1],
                        processorOptions: {
                            windowSize: this.bufferSize,
                            hopSize: this.hopSize,
                            calibrationMode: Boolean(this._calibrationTap)
                        }
                    });

                    // Connect through a zero-gain sink so Web Audio pulls quanta reliably across Safari/Chrome
                    this.silentGain = this.ctx.createGain();
                    this.silentGain.gain.setValueAtTime(0, this.ctx.currentTime);

                    this.workletNode.port.onmessage = (event) => {
                        if (!this.isListening) return;
                        const msg = event.data;
                        if (msg && msg.type === "calChunk") {
                            if (this._calibrationTap) {
                                this._calibrationTap({
                                    samples: msg.samples,
                                    frame: msg.frame,
                                    sampleRate: msg.sampleRate || (this.ctx ? this.ctx.sampleRate : 48000),
                                    audioCtxTime: this.ctx ? this.ctx.currentTime : 0
                                });
                            }
                            return;
                        }
                        if (msg && msg.type === "audio_frame") {
                            if (this._calibrationTap) return;
                            if (msg.sampleRate) {
                                this.polyDetector.setSampleRate(msg.sampleRate);
                            }
                            this._processFrame(msg.frame, msg.rms);
                        }
                    };

                    this.filter.connect(this.workletNode);
                    this.workletNode.connect(this.silentGain);
                    this.silentGain.connect(this.ctx.destination);

                    if (this._calibrationTap) {
                        this.workletNode.port.postMessage({
                            type: "setCalibrationMode",
                            enabled: true
                        });
                    }

                    this.usingWorklet = true;
                    workletReady = true;
                } catch (workletErr) {
                    if (typeof console !== "undefined" && typeof console.warn === "function") {
                        console.warn("AudioWorklet unavailable, falling back to AnalyserNode loop:", workletErr);
                    }
                    workletReady = false;
                }
            }

            if (sessionId !== this._startSessionId) {
                this._stopStreamInternal({ preserveCalibrationTap: false, emitStatus: false });
                return false;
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
            if (!workletReady && this._calibrationTap) {
                this._startCalibrationFallbackLoop();
            }
            if (this.onStatusChange) this.onStatusChange("listening");
            return true;
        } catch (err) {
            if (sessionId !== this._startSessionId) {
                return false;
            }
            if (typeof console !== "undefined" && typeof console.error === "function") {
                console.error("Microphone access error:", err);
            }
            this.isListening = false;
            if (this.onError) this.onError(err);
            if (this.onStatusChange) this.onStatusChange("error");
            return false;
        } finally {
            if (sessionId === this._startSessionId) {
                this._isStarting = false;
            }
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
        if ((this.instrument === "ukulele" || this.instrument === "guitar") && Array.isArray(expectedMidis) && expectedMidis.length > 0) {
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

        const onsetDelayMs = _extractOnsetDelayMs(result);

        if (!result.silence && result.activeNotes && result.activeNotes.length > 0) {
            const payload = {
                ...result,
                instrument: this.instrument,
                volumePercent,
                onsetDelayMs
            };
            this._emitPitchResult(payload);
            if (
                typeof this.onNotesDetected === "function" &&
                Array.isArray(result.onsetNotes) &&
                result.onsetNotes.length > 0
            ) {
                this.onNotesDetected(result.onsetNotes, {
                    instrument: this.instrument,
                    onsetDelayMs,
                    result: payload
                });
            }
        } else {
            this._emitPitchResult({
                silence: true,
                instrument: this.instrument,
                rms,
                volumePercent,
                onsetDelayMs: 0,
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

    _stopStreamInternal({ preserveCalibrationTap = false, emitStatus = true } = {}) {
        this._startSessionId += 1;
        this._isStarting = false;
        this.isListening = false;
        this._stopCalibrationFallbackLoop();
        if (!preserveCalibrationTap) {
            this._calibrationTap = null;
        }
        if (this.animationId && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }

        if (this.workletNode) {
            try {
                this.workletNode.port.postMessage({ type: "setCalibrationMode", enabled: false });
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

        if (emitStatus && this.onStatusChange) this.onStatusChange("stopped");
    }

    stop() {
        this._stopStreamInternal({ preserveCalibrationTap: false, emitStatus: true });
    }

    destroy() {
        this._unbindDeviceChangeListener();
        this.stop();
    }

    startFallbackLoop() {
        if (typeof requestAnimationFrame !== "function") return;
        let lastRunMs = 0;
        const analyze = (now) => {
            if (!this.isListening || !this.analyser) return;

            // Pause normal pitch detection loop while raw calibration tap is active
            if (!this._calibrationTap && now - lastRunMs >= 20) {
                lastRunMs = now;
                this.analyser.getFloatTimeDomainData(this.timeDomainBuffer);
                this._processFrame(this.timeDomainBuffer);
            }

            this.animationId = requestAnimationFrame(analyze);
        };

        this.animationId = requestAnimationFrame(analyze);
    }
}
