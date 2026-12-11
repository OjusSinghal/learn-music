/**
 * Music Learner Game & Play-Along Controller
 * Manages song timeline, precision audio scheduling, stereo headphone backing accompaniment,
 * keyboard synchronization, tempo scaling, scoring, and end-of-piece completion lifecycle.
 *
 * Audio Architecture (Headphone Play-Along Split):
 * - `backingAudioEnabled` (default `true`): Controls `BackingTrackEngine` (warm stereo pads,
 *   strings, bass, and subtle groove). ALWAYS plays when `isPlaying && !isWaiting` by default!
 * - `referenceAudioEnabled` (default `true`, `#btnPlayAlongToggle`): Controls ONLY whether
 *   the piano score guide notes (`synth.playNote`) are played as they cross the playhead.
 */

import { NoteEvaluator, FEEDBACK_COLORS } from "./evaluator.js";
import { PianoFingeringEngine } from "./fingering.js";
import { TempoAssistMonitor } from "./tempo_assist_monitor.js";
import { BackingTrackEngine } from "../audio/backing_track.js";
import { TimingDriftMonitor } from "../audio/timing_drift_monitor.js";
import { getUkuleleChordGuide } from "../ukulele/chords.js";
import { getGuitarChordGuide } from "../guitar/chords.js";

function _normalizeHitQuality(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (s === "perfect" || s === "correct") return "perfect";
    if (s === "good") return "good";
    if (s === "early") return "early";
    if (s === "late") return "late";
    if (s.includes("miss")) return "missed";
    if (s.includes("wrong") || s === "off") return "wrong";
    return "good";
}

function _resolveQualityFeedback(raw) {
    const quality = _normalizeHitQuality(raw);
    const palette = FEEDBACK_COLORS[quality] || FEEDBACK_COLORS.good;
    const labelMap = {
        perfect: "Perfect",
        good: "Good",
        early: "Early",
        late: "Late",
        missed: "Missed",
        wrong: "Wrong"
    };
    const statusMap = {
        perfect: "PERFECT",
        good: "GOOD",
        early: "EARLY",
        late: "LATE",
        missed: "MISSED",
        wrong: "WRONG NOTE"
    };
    return {
        quality,
        status: statusMap[quality] || "GOOD",
        label: labelMap[quality] || "Good",
        primary: palette.primary,
        light: palette.light,
        dark: palette.dark
    };
}

const UKULELE_FINGER_STYLES = {
    0: { finger: 0, diagramLabel: "O", name: "Open",   primary: "#DCE3EC", light: "#F1F5F9", dark: "#A9B5C6", text: "#0F172A" },
    1: { finger: 1, diagramLabel: "1", name: "Index",  primary: "#F0C830", light: "#F8E080", dark: "#C89D14", text: "#FFFFFF" },
    2: { finger: 2, diagramLabel: "2", name: "Middle", primary: "#6848F8", light: "#B0A0F8", dark: "#4C2FD9", text: "#FFFFFF" },
    3: { finger: 3, diagramLabel: "3", name: "Ring",   primary: "#4090F8", light: "#98D8F8", dark: "#256EE0", text: "#FFFFFF" },
    4: { finger: 4, diagramLabel: "4", name: "Pinky",  primary: "#E86078", light: "#F0A8B8", dark: "#C93B56", text: "#FFFFFF" }
};

const VOCAL_SWARA_STYLE_DEFAULTS = {
    achal:            { primary: "#48A870", light: "#74C695", dark: "#2F8554", text: "#FFFFFF" },
    shuddha_poorvang: { primary: "#4090F8", light: "#98D8F8", dark: "#256EE0", text: "#FFFFFF" },
    shuddha_uttarang: { primary: "#F0C830", light: "#F8E080", dark: "#C89D14", text: "#0E131B" },
    komal:            { primary: "#6848F8", light: "#B0A0F8", dark: "#4C2FD9", text: "#FFFFFF" },
    tivra:            { primary: "#E86078", light: "#F0A8B8", dark: "#C93B56", text: "#FFFFFF" }
};

function _vocalRoleForSwaraIndex(swaraIdx) {
    const idx = ((Math.round(swaraIdx) % 12) + 12) % 12;
    if (idx === 0 || idx === 7) return "achal";
    if (idx === 1 || idx === 3 || idx === 8 || idx === 10) return "komal";
    if (idx === 6) return "tivra";
    if (idx === 9 || idx === 11) return "shuddha_uttarang";
    return "shuddha_poorvang";
}

function _clampNum(val, min, max, fallback = min) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function _defaultLatencyCalibration() {
    return {
        enabled: false,
        presetId: "speakers_wired",
        audioVisualOffsetMs: 0,
        micRoundTripMs: 0,
        dspLatencyMs: 0,
        measuredJitterMs: null,
        confidence: null,
        outputRouteKey: "default",
        inputDeviceLabel: null
    };
}

function _normalizeLatencyCalibration(config, base = null) {
    const prev = base ? { ...base } : _defaultLatencyCalibration();
    if (config === null) {
        return _defaultLatencyCalibration();
    }
    if (!config || typeof config !== "object") {
        return prev;
    }

    const next = { ...prev };
    if (typeof config.presetId === "string" && config.presetId.trim()) {
        next.presetId = config.presetId.trim();
    }

    const hasAv = config.audioVisualOffsetMs !== undefined;
    const hasRt = config.micRoundTripMs !== undefined || config.roundTripHwMs !== undefined;
    const hasDsp = config.dspLatencyMs !== undefined;

    if (hasAv) {
        next.audioVisualOffsetMs = _clampNum(config.audioVisualOffsetMs, 0, 450, 0);
    }
    if (hasRt) {
        const rawRt = config.micRoundTripMs !== undefined ? config.micRoundTripMs : config.roundTripHwMs;
        next.micRoundTripMs = _clampNum(rawRt, 0, 600, 0);
    }
    if (hasDsp) {
        next.dspLatencyMs = _clampNum(config.dspLatencyMs, 0, 120, 0);
    }

    if (config.enabled !== undefined) {
        next.enabled = Boolean(config.enabled);
    } else if (
        next.presetId === "speakers_wired" &&
        next.audioVisualOffsetMs === 0 &&
        next.micRoundTripMs === 0 &&
        next.dspLatencyMs === 0
    ) {
        next.enabled = false;
    }

    const rawJitter = config.measuredJitterMs !== undefined ? config.measuredJitterMs : config.jitterMs;
    if (rawJitter !== undefined) {
        if (rawJitter === null || rawJitter === "") {
            next.measuredJitterMs = null;
        } else {
            const j = Number(rawJitter);
            next.measuredJitterMs = Number.isFinite(j) ? Math.max(0, j) : null;
        }
    }

    if (config.confidence !== undefined) {
        if (config.confidence === null || config.confidence === "") {
            next.confidence = null;
        } else if (typeof config.confidence === "string") {
            const c = config.confidence.trim().toLowerCase();
            next.confidence = c || null;
        }
    }

    if (config.outputRouteKey !== undefined) {
        next.outputRouteKey = (typeof config.outputRouteKey === "string" && config.outputRouteKey.trim())
            ? config.outputRouteKey.trim()
            : "default";
    }

    if (config.inputDeviceLabel !== undefined) {
        next.inputDeviceLabel = (typeof config.inputDeviceLabel === "string" && config.inputDeviceLabel.trim())
            ? config.inputDeviceLabel.trim()
            : null;
    }

    return next;
}

function _normalizeOutputRouteType(raw) {
    if (!raw) return "unknown";
    if (typeof raw === "object") {
        if (typeof raw.outputType === "string" && raw.outputType.trim()) {
            const mapped = _normalizeOutputRouteType(raw.outputType);
            if (mapped !== "unknown") return mapped;
        }
        if (raw.isBluetoothOutput === true) return "bluetooth";
        if (typeof raw.outputRouteKey === "string" && raw.outputRouteKey.trim()) {
            const keyMapped = _normalizeOutputRouteType(raw.outputRouteKey);
            if (keyMapped !== "unknown") return keyMapped;
        }
        if (typeof raw.outputName === "string" && raw.outputName.trim()) {
            return _normalizeOutputRouteType(raw.outputName);
        }
        return "unknown";
    }
    const s = String(raw).trim().toLowerCase();
    if (!s || s === "default" || s === "unknown" || s === "speakers_wired") return "unknown";
    if (s === "speaker" || s === "speakers" || s === "builtin_speaker" || s === "internal_speaker" || s.includes("speaker")) {
        return "speaker";
    }
    if (s.startsWith("bt:") || s.includes("bluetooth") || s.includes("a2dp") || s.includes("sco")) {
        return "bluetooth";
    }
    if (s.includes("usb")) {
        return "usb";
    }
    if (s.includes("headphone") || s.includes("headset") || s.includes("wired") || s.includes("earbud") || s.includes("airpod")) {
        return "headphones";
    }
    return "unknown";
}

function _normalizeSongLyrics(rawLyrics) {
    if (!Array.isArray(rawLyrics) || rawLyrics.length === 0) return [];
    const out = [];
    for (let i = 0; i < rawLyrics.length; i++) {
        const item = rawLyrics[i];
        if (!item || typeof item !== "object") continue;
        const text = typeof item.text === "string" ? item.text.trim() : "";
        if (!text) continue;
        const time = Number.isFinite(Number(item.time))
            ? Number(item.time)
            : (Number.isFinite(Number(item.t)) ? Number(item.t) : 0);
        const endTime = Number.isFinite(Number(item.endTime))
            ? Number(item.endTime)
            : (Number.isFinite(Number(item.end)) ? Number(item.end) : time + 3.0);
        out.push({
            index: out.length,
            time,
            endTime: Math.max(time + 0.1, endTime),
            text,
            lang: typeof item.lang === "string" ? item.lang : null,
            translation: typeof item.translation === "string"
                ? item.translation
                : (typeof item.transliteration === "string" ? item.transliteration : null),
            transliteration: typeof item.transliteration === "string" ? item.transliteration : null,
            section: typeof item.section === "string" ? item.section : null,
            words: Array.isArray(item.words) ? item.words : null
        });
    }
    out.sort((a, b) => a.time - b.time);
    for (let i = 0; i < out.length; i++) out[i].index = i;
    return out;
}

function _nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();
}

function _requestFrame(cb) {
    if (typeof requestAnimationFrame === "function") {
        return requestAnimationFrame(cb);
    }
    return null;
}

function _cancelFrame(id) {
    if (id !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(id);
    }
}

export class GameEngine {
    constructor(renderer, keyboard, synth, options = {}) {
        this.instrument = options.instrument === "ukulele"
            ? "ukulele"
            : (options.instrument === "guitar"
                ? "guitar"
                : (options.instrument === "vocal" ? "vocal" : "piano"));
        this.renderer = renderer || null;
        this.keyboard = keyboard || null;
        this.synth = synth || null;

        if (this.keyboard) {
            this.keyboard.getFingerStyleForMidi = (midi) => this._resolveFingerStyleForMidi(midi);
        }

        // Hindustani Classical Vocal configuration & independent accompaniment layer toggles
        const initVocalCfg = (options.vocalConfig && typeof options.vocalConfig === "object") ? options.vocalConfig : {};
        this.vocalConfig = {
            voiceType: initVocalCfg.voiceType === "female" ? "female" : (initVocalCfg.voiceType === "auto" ? "auto" : "male"),
            saMidi: Number.isFinite(initVocalCfg.saMidi) ? Math.round(initVocalCfg.saMidi) : 49,
            tuning: (initVocalCfg.tuning || initVocalCfg.intonation) === "12tet" ? "12tet" : "just",
            tanpuraTuning: initVocalCfg.tanpuraTuning || initVocalCfg.droneNote || "Pa"
        };
        this.vocalLayers = {
            tanpura: options.activeHands && options.activeHands.left !== undefined ? Boolean(options.activeHands.left) : true,
            tabla: options.activeHands && options.activeHands.right !== undefined ? Boolean(options.activeHands.right) : true
        };

        this.song = null;
        this.songDuration = 10;
        this.isPlaying = false;
        this.currentTime = 0;
        this.startTime = 0;
        this.leadInBeats = 0;
        this.firstNoteTime = 0;
        this.baseBpm = 100;
        this.tempoMultiplier = 1.0; // 0.25 to 2.0
        this.metronomeEnabled = options.metronomeEnabled !== undefined ? Boolean(options.metronomeEnabled) : true;

        // Strict split: Play-Along piano score notes vs Always-On Song Backing Music
        this.referenceAudioEnabled = options.referenceAudioEnabled !== undefined
            ? Boolean(options.referenceAudioEnabled)
            : true;
        this.backingAudioEnabled = options.backingAudioEnabled !== undefined
            ? Boolean(options.backingAudioEnabled)
            : true;
        this.backingVolume = typeof options.backingVolume === "number"
            ? Math.max(0, Math.min(1, options.backingVolume))
            : 0.65;

        this.backingTrack = options.backingTrack
            || (this.synth && this.synth.backingTrack)
            || new BackingTrackEngine(this.synth, {
                enabled: this.backingAudioEnabled,
                volume: this.backingVolume
            });
        if (this.synth && !this.synth.backingTrack) {
            this.synth.backingTrack = this.backingTrack;
        }
        this.backingTrack.setEnabled(this.backingAudioEnabled);
        this.backingTrack.setVolume(this.backingVolume);
        this.backingTrack.onRealSongStateChange = () => this._emitBackingStateChange();

        // Real-song Speaker-Safe Mic Guardrail, independent vocal stem toggle, and Synced Lyrics state
        this.outputRouteType = _normalizeOutputRouteType(options.outputRouteType || null);
        this.vocalStemEnabled = options.vocalStemEnabled !== undefined ? Boolean(options.vocalStemEnabled) : true;
        this.vocalSpeakerSafeOverride = false;
        this._speakerSafeActive = false;
        this._vocalMutedBySpeakerSafe = false;
        this._normalizedLyrics = [];
        this._lastLyricKey = null;
        this._activeLyricState = {
            activeIndex: -1,
            displayIndex: -1,
            current: null,
            displayLine: null,
            next: null,
            hasLyrics: false,
            phase: "hidden",
            isSinging: false,
            progress: 0,
            songTime: 0
        };

        this.mode = options.mode || "flow"; // "flow" | "wait"
        this.isWaiting = false;
        this.activeHands = {
            left: options.activeHands && options.activeHands.left !== undefined ? Boolean(options.activeHands.left) : true,
            right: options.activeHands && options.activeHands.right !== undefined ? Boolean(options.activeHands.right) : true
        };
        this.availableHands = {
            left: true,
            right: true,
            leftCount: 0,
            rightCount: 0,
            hasBoth: true,
            canToggle: true
        };
        this._handsForcedBySingleLane = false;
        this.liveKeyboardHighlightsEnabled = options.liveKeyboardHighlightsEnabled !== undefined
            ? Boolean(options.liveKeyboardHighlightsEnabled)
            : true;
        if (this.renderer && typeof this.renderer.setAvailableHands === "function") {
            this.renderer.setAvailableHands(this.availableHands);
        }

        // End-of-song completion & streak tracking
        this._songCompletedFired = false;
        this.maxStreak = 0;

        // Note Evaluator for real-time polyphonic scoring
        this.evaluator = new NoteEvaluator({
            mode: this.mode,
            leftHand: this.activeHands.left,
            rightHand: this.activeHands.right,
            onHit: (note, status, color, delta, quality) => this.handleHit(note, status, color, delta, quality),
            onMiss: (pitch, status, color, note, extraMeta) => this.handleMiss(pitch, status, color, note, extraMeta),
            onScoreUpdate: (score, streak, mult) => this.handleScoreUpdate(score, streak, mult),
            onWaitTargetChange: (target, chord) => this.handleWaitTarget(target, chord)
        });

        // Scheduled reference notes & precision Web Audio metronome lookahead
        this.scheduledNoteIndices = new Set();
        this.lastBeatNumber = null;
        this._scheduledMetronomeBeats = new Set();
        this._lastAudioTickTime = null;
        this._lastAudioScheduleTime = null;

        // Dual-clock Audio/Visual & Microphone Latency Calibration (default 0ms / disabled for bit-identical Speakers/Wired behavior)
        this.latencyCalibration = _normalizeLatencyCalibration(options.latencyCalibration || null);
        this._micActive = options.micActive !== undefined ? Boolean(options.micActive) : null;

        // Loop animation frame handle
        this.animFrameId = null;
        this.lastFrameTime = _nowMs();
        this._chordPreviewNotes = null;

        // Playback readiness & loading lifecycle state
        this.isLoadingPlayback = false;
        this._playRequestToken = 0;
        this._pendingPlayPromise = null;

        // Callback hooks
        this.onTimeUpdate = options.onTimeUpdate || null;
        this.onScoreChange = options.onScoreChange || null;
        this.onWaitStatusChange = options.onWaitStatusChange || null;
        this.onHandChange = options.onHandChange || null;
        this.onSongComplete = options.onSongComplete || null;
        this.onPlayStateChange = options.onPlayStateChange || null;
        this.onLoadingStateChange = typeof options.onLoadingStateChange === "function" ? options.onLoadingStateChange : null;
        this.onEvaluatorEvent = options.onEvaluatorEvent || null;
        this.onSeek = options.onSeek || null;
        this.onLyricChange = options.onLyricChange || null;
        this.onBackingStateChange = options.onBackingStateChange || null;
        this.onTimingDrift = typeof options.onTimingDrift === "function" ? options.onTimingDrift : null;
        this.onTimingDriftClear = typeof options.onTimingDriftClear === "function" ? options.onTimingDriftClear : null;
        this.onTempoAssistAlert = typeof options.onTempoAssistAlert === "function" ? options.onTempoAssistAlert : null;
        this.onTempoAssistClear = typeof options.onTempoAssistClear === "function" ? options.onTempoAssistClear : null;

        // Flow-mode slow-down tempo assist monitor (never pauses playback)
        this.tempoAssistMonitor = new TempoAssistMonitor(
            options.tempoAssistOptions && typeof options.tempoAssistOptions === "object"
                ? options.tempoAssistOptions
                : {}
        );
        this.currentSongAssistKey = null;
        this._applyingTempoAssist = false;

        // Flow-mode systematic early/late drift monitor (never pauses playback)
        this.timingDriftMonitor = new TimingDriftMonitor({
            ...(options.timingDriftOptions && typeof options.timingDriftOptions === "object" ? options.timingDriftOptions : {}),
            onDriftDetected: (alert) => {
                if (typeof this.onTimingDrift === "function") {
                    try { this.onTimingDrift(alert); } catch (_) {}
                }
            },
            onRecover: (prevAlert) => {
                if (typeof this.onTimingDriftClear === "function") {
                    try { this.onTimingDriftClear("recovered", prevAlert); } catch (_) {}
                }
            },
            onReset: (reason, hadAlert) => {
                if (hadAlert && typeof this.onTimingDriftClear === "function") {
                    try { this.onTimingDriftClear(reason, null); } catch (_) {}
                }
            }
        });
    }

    _isUkuleleMode() {
        return this.instrument === "ukulele" || Boolean(this.song && this.song.instrument === "ukulele");
    }

    _isGuitarMode() {
        return this.instrument === "guitar" || Boolean(this.song && this.song.instrument === "guitar");
    }

    _isFrettedMode() {
        return this._isUkuleleMode() || this._isGuitarMode();
    }

    _isVocalMode() {
        return this.instrument === "vocal" || Boolean(this.song && this.song.instrument === "vocal");
    }

    _resolveNoteFingerStyle(note) {
        if (this._isVocalMode() || (note && note.lane === "vocal")) {
            const saMidi = Number.isFinite(this.song?.saMidi) ? this.song.saMidi : this.vocalConfig.saMidi;
            const swaraIdx = note && Number.isInteger(note.swaraIndex)
                ? ((note.swaraIndex % 12) + 12) % 12
                : (note && Number.isFinite(note.pitch) ? (((Math.round(note.pitch) - saMidi) % 12) + 12) % 12 : 0);
            const role = (note && note.swaraRole && VOCAL_SWARA_STYLE_DEFAULTS[note.swaraRole])
                ? note.swaraRole
                : _vocalRoleForSwaraIndex(swaraIdx);
            const base = VOCAL_SWARA_STYLE_DEFAULTS[role] || VOCAL_SWARA_STYLE_DEFAULTS.achal;
            const primary = (note && typeof note.swaraColor === "string" && note.swaraColor.startsWith("#"))
                ? note.swaraColor
                : base.primary;
            return {
                finger: 0,
                diagramLabel: (note && (note.displayLabel || note.sargam || note.swaraName || note.swaraCode)) || "S",
                name: (note && (note.swaraName || note.sargam || note.swaraCode)) || "Sa",
                primary,
                light: base.light,
                dark: base.dark,
                text: base.text
            };
        }
        if (!note) {
            return this._isFrettedMode()
                ? UKULELE_FINGER_STYLES[0]
                : PianoFingeringEngine.getFingerStyle(1);
        }
        if (this._isFrettedMode() || Number.isInteger(note.string)) {
            let f = 0;
            if (note.fret === 0 || note.finger === 0) {
                f = 0;
            } else if (Number.isInteger(note.finger) && note.finger >= 1 && note.finger <= 4) {
                f = note.finger;
            } else if (Number.isInteger(note.fret) && note.fret > 0) {
                f = ((note.fret - 1) % 4) + 1;
            }
            const base = UKULELE_FINGER_STYLES[f] || UKULELE_FINGER_STYLES[0];
            if (f !== 0 && typeof note.fingerColor === "string" && note.fingerColor.startsWith("#")) {
                return {
                    ...base,
                    primary: note.fingerColor,
                    diagramLabel: note.fingerLabel || base.diagramLabel
                };
            }
            return base;
        }
        return PianoFingeringEngine.getNoteFingerStyle(note);
    }

    /**
     * Updates Vocal tonic, voice preset, and tuning ("just" | "12tet") across evaluator, renderer,
     * Swara board, vocal synth, and Tanpura/Tabla backing track.
     */
    setVocalConfig(config = {}) {
        if (!config || typeof config !== "object") return { ...this.vocalConfig };
        if (config.voiceType === "male" || config.voiceType === "female" || config.voiceType === "auto") {
            this.vocalConfig.voiceType = config.voiceType;
        }
        const saVal = config.saMidi ?? config.tonicSaMidi;
        if (Number.isFinite(saVal)) {
            this.vocalConfig.saMidi = Math.round(saVal);
        }
        const tuningVal = config.tuning ?? config.intonation ?? config.tuningSystem;
        if (tuningVal === "just" || tuningVal === "12tet") {
            this.vocalConfig.tuning = tuningVal;
        }
        const droneVal = config.tanpuraTuning ?? config.droneNote;
        if (typeof droneVal === "string" && droneVal.trim()) {
            this.vocalConfig.tanpuraTuning = droneVal.trim();
        }

        if (this.evaluator && typeof this.evaluator.setVocalConfig === "function") {
            this.evaluator.setVocalConfig(this.vocalConfig);
        }
        if (this.renderer && typeof this.renderer.setVocalConfig === "function") {
            this.renderer.setVocalConfig(this.vocalConfig);
        }
        if (this.keyboard && typeof this.keyboard.setVocalConfig === "function") {
            this.keyboard.setVocalConfig(this.vocalConfig);
        }
        if (this.synth && typeof this.synth.setVocalConfig === "function") {
            this.synth.setVocalConfig(this.vocalConfig);
        }
        if (this.backingTrack && typeof this.backingTrack.setVocalTonic === "function") {
            this.backingTrack.setVocalTonic(
                this.vocalConfig.saMidi,
                this.vocalConfig.tuning,
                this.vocalConfig.tanpuraTuning || this.song?.tanpuraTuning || this.song?.droneNote || "Pa"
            );
        }

        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();
        return { ...this.vocalConfig };
    }

    getVocalConfig() {
        return { ...this.vocalConfig };
    }

    setVocalLayer(layer, enabled) {
        if (layer !== "tanpura" && layer !== "tabla") {
            return this.getVocalLayers();
        }
        this.vocalLayers[layer] = Boolean(enabled);
        const mappedHand = layer === "tanpura" ? "left" : "right";
        this.activeHands[mappedHand] = Boolean(enabled);

        if (this.backingTrack && typeof this.backingTrack.setVocalLayers === "function") {
            this.backingTrack.setVocalLayers({ ...this.vocalLayers });
        }
        if (this.evaluator) {
            this.evaluator.setActiveHands(this.activeHands, this.currentTime);
        }
        if (this.renderer && typeof this.renderer.setActiveHands === "function") {
            this.renderer.setActiveHands(this.activeHands);
        }
        this.renderCurrentFrame();
        if (this.onHandChange) {
            this.onHandChange(this.getActiveHands());
        }
        return this.getVocalLayers();
    }

    toggleVocalLayer(layer) {
        if (layer !== "tanpura" && layer !== "tabla") {
            return this.getVocalLayers();
        }
        return this.setVocalLayer(layer, !this.vocalLayers[layer]);
    }

    getVocalLayers() {
        return { ...this.vocalLayers };
    }

    /**
     * Hot-swaps the active instrument context (Piano <-> Ukulele <-> Guitar <-> Vocal) while preserving
     * the single shared BackingTrackEngine, headphone audio split, tempo, mode,
     * metronome, and `onSongComplete` lifecycle.
     */
    setInstrumentContext({ instrument, renderer, keyboard, synth } = {}) {
        this._cancelPendingPlay();
        if (this.isPlaying) {
            this.pause();
        } else {
            if (this.backingTrack) {
                this.backingTrack.stopAll();
            }
            if (this.synth && typeof this.synth.stopAllNotes === "function") {
                this.synth.stopAllNotes();
            }
        }
        // Release single-active-song decoded audio buffers when switching instruments
        if (this.backingTrack && typeof this.backingTrack.clearRealSongBuffers === "function") {
            this.backingTrack.clearRealSongBuffers();
        }
        this._normalizedLyrics = [];
        this._lastLyricKey = null;
        this.vocalSpeakerSafeOverride = false;

        if (this.keyboard) {
            if (typeof this.keyboard.clearAll === "function") this.keyboard.clearAll();
            if (typeof this.keyboard.clearTargetHighlights === "function") this.keyboard.clearTargetHighlights();
        }
        if (this.renderer && typeof this.renderer.resetEffects === "function") {
            this.renderer.resetEffects();
        }
        this._chordPreviewNotes = null;
        this.currentSongAssistKey = null;
        const prevInstrument = this.instrument;
        const wasForcedSingleLane = Boolean(this._handsForcedBySingleLane);
        this.availableHands = {
            left: true,
            right: true,
            leftCount: 0,
            rightCount: 0,
            hasBoth: true,
            canToggle: true
        };
        this._handsForcedBySingleLane = false;
        if (this.timingDriftMonitor) {
            this.timingDriftMonitor.reset({ reason: "instrument_switch", clearCooldown: true });
        }
        this.resetTempoAssistMonitor({ reason: "instrument_switch", clearCooldown: true });

        if (instrument === "piano" || instrument === "ukulele" || instrument === "guitar" || instrument === "vocal") {
            this.instrument = instrument;
        }
        if (renderer !== undefined) {
            this.renderer = renderer || null;
        }
        if (keyboard !== undefined) {
            this.keyboard = keyboard || null;
        }
        if (synth !== undefined) {
            this.synth = synth || null;
        }

        // Restore activeHands on instrument switch or after single-lane forcing so a muted absent lane
        // (or Vocal Tanpura/Tabla toggle) never leaks into the newly selected instrument's evaluator/renderer.
        let handsRestored = false;
        if (this.instrument === "vocal") {
            const nextLeft = Boolean(this.vocalLayers.tanpura);
            const nextRight = Boolean(this.vocalLayers.tabla);
            if (this.activeHands.left !== nextLeft || this.activeHands.right !== nextRight) {
                handsRestored = true;
            }
            this.activeHands.left = nextLeft;
            this.activeHands.right = nextRight;
        } else if (wasForcedSingleLane || this.instrument !== prevInstrument) {
            if (!this.activeHands.left || !this.activeHands.right) {
                handsRestored = true;
            }
            this.activeHands.left = true;
            this.activeHands.right = true;
        }
        if (this.evaluator && typeof this.evaluator.setActiveHands === "function") {
            this.evaluator.setActiveHands(this.activeHands);
        }

        if (this.keyboard) {
            this.keyboard.getFingerStyleForMidi = (midi) => this._resolveFingerStyleForMidi(midi);
            if (typeof this.keyboard.clearAll === "function") this.keyboard.clearAll();
            if (this.instrument === "vocal" && typeof this.keyboard.setVocalConfig === "function") {
                this.keyboard.setVocalConfig(this.vocalConfig);
            }
        }

        // Keep the single shared BackingTrackEngine bound to the active synth & AudioContext
        if (this.backingTrack) {
            this.backingTrack.synth = this.synth;
            if (this.synth) {
                if (this.synth.ctx) {
                    this.backingTrack.attachContext(this.synth.ctx);
                } else if (this.backingTrack.ctx && typeof this.synth.attachContext === "function") {
                    this.synth.attachContext(this.backingTrack.ctx);
                }
                this.synth.backingTrack = this.backingTrack;
            }
            this.backingTrack.setEnabled(this.backingAudioEnabled);
            this.backingTrack.setVolume(this.backingVolume);
            if (this.instrument === "vocal") {
                if (typeof this.backingTrack.setVocalLayers === "function") {
                    this.backingTrack.setVocalLayers({ ...this.vocalLayers });
                }
                if (typeof this.backingTrack.setVocalTonic === "function") {
                    this.backingTrack.setVocalTonic(
                        this.vocalConfig.saMidi,
                        this.vocalConfig.tuning,
                        this.vocalConfig.tanpuraTuning || "Pa"
                    );
                }
            }
        }

        if (this.renderer) {
            if (typeof this.renderer.setActiveHands === "function") {
                this.renderer.setActiveHands(this.activeHands);
            }
            if (typeof this.renderer.setAvailableHands === "function") {
                this.renderer.setAvailableHands(this.availableHands);
            }
            if (this.instrument === "vocal" && typeof this.renderer.setVocalConfig === "function") {
                this.renderer.setVocalConfig(this.vocalConfig);
            }
            if (typeof this.renderer.resetEffects === "function") {
                this.renderer.resetEffects();
            }
        }
        if (this.instrument === "vocal" && this.synth && typeof this.synth.setVocalConfig === "function") {
            this.synth.setVocalConfig(this.vocalConfig);
        }

        this.updateKeyboardTargetHighlights();
        this._syncSpeakerSafeGuardrail();
        this._updateActiveLyrics(true);
        this._emitBackingStateChange();
        this.renderCurrentFrame();

        if (handsRestored && this.onHandChange) {
            this.onHandChange(this.getActiveHands());
        }

        return {
            instrument: this.instrument,
            renderer: this.renderer,
            keyboard: this.keyboard,
            synth: this.synth
        };
    }

    /**
     * Attaches or replaces the active stage renderer while synchronizing hand & availability state.
     */
    setRenderer(renderer) {
        this.renderer = renderer || null;
        if (this.renderer) {
            if (typeof this.renderer.setActiveHands === "function") {
                this.renderer.setActiveHands(this.activeHands);
            }
            if (typeof this.renderer.setAvailableHands === "function") {
                this.renderer.setAvailableHands(this.availableHands);
            }
        }
        return this.renderer;
    }

    /**
     * Enables or disables live song-playback highlights on `this.keyboard` (e.g. disabled during
     * Ukulele/Guitar song play when the fretboard lives in a separate standalone Studio tool,
     * while preserving explicit on-demand `previewChordOnFretboard()` calls).
     */
    setLiveKeyboardHighlightsEnabled(enabled) {
        const next = Boolean(enabled);
        const changed = this.liveKeyboardHighlightsEnabled !== next;
        this.liveKeyboardHighlightsEnabled = next;
        if (!next && this.keyboard) {
            if (typeof this.keyboard.clearAll === "function") {
                this.keyboard.clearAll();
            }
            if (typeof this.keyboard.clearTargetHighlights === "function") {
                this.keyboard.clearTargetHighlights();
            } else if (typeof this.keyboard.setTargetNotes === "function") {
                this.keyboard.setTargetNotes([]);
            }
        } else if (next && changed) {
            this.updateKeyboardTargetHighlights();
        }
        return this.liveKeyboardHighlightsEnabled;
    }

    /**
     * Forwards live chromatic/string tuner readout to active renderer & fretboard view.
     */
    setTunerState(tunerData) {
        if (this.renderer && typeof this.renderer.setTunerState === "function") {
            this.renderer.setTunerState(tunerData);
        }
        if (this.keyboard && typeof this.keyboard.setTunerState === "function") {
            this.keyboard.setTunerState(tunerData);
        }
    }

    setMode(mode) {
        const wasWaiting = this.isWaiting;
        this.mode = mode;
        this.evaluator.setMode(mode);
        if (this.timingDriftMonitor) {
            this.timingDriftMonitor.reset({ reason: "mode_change", clearCooldown: false });
        }
        this.resetTempoAssistMonitor({ reason: "mode_change", clearCooldown: false });
        if (this.isWaiting && mode !== "wait") {
            this.isWaiting = false;
        }
        if (mode === "wait" && this.isWaiting && this.backingTrack) {
            const isRealSong = !this._isVocalMode()
                && typeof this.backingTrack.hasRealSongBacking === "function"
                && this.backingTrack.hasRealSongBacking();
            if (!isRealSong) {
                this.backingTrack.stopAll();
            }
        }
        if (wasWaiting !== this.isWaiting) {
            this._emitBackingStateChange();
        }
        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();
    }

    /**
     * Enables or disables Left Hand ("left" = lower/bass) or Right Hand ("right" = upper/treble).
     * Disabled hands blur on the canvas and suppress all note accuracy reporting.
     */
    setHandEnabled(hand, enabled) {
        if (hand !== "left" && hand !== "right") {
            return this.getActiveHands();
        }
        const nextVal = Boolean(enabled);
        if (!this._isVocalMode()) {
            if (!this.availableHands || !this.availableHands.hasBoth) {
                return this.getActiveHands();
            }
            const candidate = {
                ...this.activeHands,
                [hand]: nextVal
            };
            if (!candidate.left && !candidate.right) {
                return this.getActiveHands();
            }
        }
        return this.setActiveHands({
            ...this.activeHands,
            [hand]: nextVal
        });
    }

    toggleHand(hand) {
        if (hand !== "left" && hand !== "right") {
            return this.getActiveHands();
        }
        if (!this._isVocalMode() && (!this.availableHands || !this.availableHands.hasBoth)) {
            return this.getActiveHands();
        }
        return this.setHandEnabled(hand, !this.activeHands[hand]);
    }

    setActiveHands(hands = {}) {
        if (hands.left !== undefined) {
            this.activeHands.left = Boolean(hands.left);
        }
        if (hands.right !== undefined) {
            this.activeHands.right = Boolean(hands.right);
        }
        this._handsForcedBySingleLane = false;

        // In Vocal mode, left -> Tanpura drone layer & right -> Tabla theka layer (NEVER disables vocal scoring!)
        if (this._isVocalMode()) {
            if (hands.left !== undefined) {
                this.vocalLayers.tanpura = Boolean(hands.left);
            }
            if (hands.right !== undefined) {
                this.vocalLayers.tabla = Boolean(hands.right);
            }
            if (this.backingTrack && typeof this.backingTrack.setVocalLayers === "function") {
                this.backingTrack.setVocalLayers({ ...this.vocalLayers });
            }
        }

        this.evaluator.setActiveHands(this.activeHands, this.currentTime);
        if (this.renderer) {
            if (typeof this.renderer.setActiveHands === "function") {
                this.renderer.setActiveHands(this.activeHands);
            }
            if (typeof this.renderer.setAvailableHands === "function") {
                this.renderer.setAvailableHands(this.availableHands);
            }
        }
        this.resetTempoAssistMonitor({ reason: "hands_change", clearCooldown: false });

        // Unfreeze Wait Mode immediately if disabling a hand satisfied the current chord beat (Piano/Ukulele only)
        if (!this._isVocalMode() && this.mode === "wait" && this.isWaiting) {
            const stillWaiting = this.evaluator.shouldWaitAtTime(this.currentTime);
            if (!stillWaiting) {
                this.isWaiting = false;
            }
        }

        if (this.keyboard && !this._isVocalMode()) {
            this.keyboard.clearAll();
        }
        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();

        if (this.onHandChange) {
            this.onHandChange(this.getActiveHands());
        }
        return this.getActiveHands();
    }

    getActiveHands() {
        return { ...this.activeHands };
    }

    getAvailableHands() {
        return { ...this.availableHands };
    }

    _getActiveFirstNoteTime() {
        if (!this.evaluator || !Array.isArray(this.evaluator.notes) || this.evaluator.notes.length === 0) {
            return this.firstNoteTime || 0;
        }
        let earliest = Infinity;
        for (let i = 0; i < this.evaluator.notes.length; i++) {
            const n = this.evaluator.notes[i];
            if (this.evaluator.isNoteHandEnabled(n) && n.time < earliest) {
                earliest = n.time;
            }
        }
        return Number.isFinite(earliest) ? earliest : (this.firstNoteTime || 0);
    }

    _getLastActiveNoteEnd() {
        if (!this.evaluator || !Array.isArray(this.evaluator.notes) || this.evaluator.notes.length === 0) {
            return 0;
        }
        let maxActiveEnd = -Infinity;
        let maxAnyEnd = 0;
        for (let i = 0; i < this.evaluator.notes.length; i++) {
            const n = this.evaluator.notes[i];
            const end = n.time + (n.duration || 0.4);
            if (end > maxAnyEnd) maxAnyEnd = end;
            if (this.evaluator.isNoteHandEnabled(n) && end > maxActiveEnd) {
                maxActiveEnd = end;
            }
        }
        return Number.isFinite(maxActiveEnd) ? maxActiveEnd : maxAnyEnd;
    }

    /**
     * Computes empty count-in beats before the song's first note so the player
     * always has a comfortable lead-in (~2-3 seconds, aligned to measure beats)
     * when starting from the beginning.
     */
    computeLeadIn(song) {
        const bpm = (song && song.bpm) ? song.bpm : 100;
        const beatsPerMeasure = (song && song.beatsPerMeasure) ? song.beatsPerMeasure : 4;
        const secPerBeat = 60 / bpm;

        // 1 full count-in measure by default; double if a single measure is very short (< 1.6s)
        // For wide Hindustani vibhag meters (e.g. Rupak 7/4, Ektaal 6/4), cap count-in at 4 beats for crisp entry
        let beats = (song && song.instrument === "vocal" && beatsPerMeasure >= 6)
            ? 4
            : Math.max(2, beatsPerMeasure);
        if (beats * secPerBeat < 1.6) {
            beats *= 2;
        }
        const targetLeadInSec = beats * secPerBeat;

        let firstNoteTime = 0;
        if (song && Array.isArray(song.notes) && song.notes.length > 0) {
            firstNoteTime = Math.min(...song.notes.map((n) => n.time));
        }

        if (firstNoteTime >= targetLeadInSec) {
            return {
                leadInBeats: 0,
                startTime: 0,
                firstNoteTime
            };
        }

        const neededSec = targetLeadInSec - Math.max(0, firstNoteTime);
        const neededBeats = Math.ceil((neededSec - 1e-6) / secPerBeat);
        return {
            leadInBeats: neededBeats,
            startTime: -neededBeats * secPerBeat,
            firstNoteTime
        };
    }

    loadSong(song, options = {}) {
        this._cancelPendingPlay();
        if (this.backingTrack) {
            this.backingTrack.stopAll();
        }
        if (this.synth && typeof this.synth.stopAllNotes === "function") {
            this.synth.stopAllNotes();
        }
        if (this.renderer && typeof this.renderer.resetEffects === "function") {
            this.renderer.resetEffects();
        }
        this._chordPreviewNotes = null;

        if (options && (options.instrument === "piano" || options.instrument === "ukulele" || options.instrument === "guitar" || options.instrument === "vocal")) {
            this.instrument = options.instrument;
        }

        const handsUpdated = Boolean(options && options.activeHands);
        if (handsUpdated) {
            if (options.activeHands.left !== undefined) {
                this.activeHands.left = Boolean(options.activeHands.left);
            }
            if (options.activeHands.right !== undefined) {
                this.activeHands.right = Boolean(options.activeHands.right);
            }
        }

        const clonedSong = JSON.parse(JSON.stringify(song));
        if (clonedSong && (clonedSong.instrument === "ukulele" || clonedSong.instrument === "guitar" || clonedSong.instrument === "vocal")) {
            // Preserve exact ukulele/guitar tab/fret/chord or Hindustani vocal swara metadata without piano fingering rewrite
            this.song = clonedSong;
        } else {
            this.song = PianoFingeringEngine.ensureSongFingering(clonedSong);
        }

        // Sync Vocal config & accompaniment layer state when loading a vocal piece
        if (this.song && this.song.instrument === "vocal") {
            if (Number.isFinite(this.song.saMidi)) this.vocalConfig.saMidi = Math.round(this.song.saMidi);
            if (this.song.voiceType) this.vocalConfig.voiceType = this.song.voiceType;
            const songTuning = this.song.tuning || this.song.intonation;
            if (songTuning === "just" || songTuning === "12tet") this.vocalConfig.tuning = songTuning;
            const songDrone = this.song.tanpuraTuning || this.song.droneNote;
            if (typeof songDrone === "string" && songDrone.trim()) this.vocalConfig.tanpuraTuning = songDrone.trim();
            if (handsUpdated) {
                if (options.activeHands.left !== undefined) this.vocalLayers.tanpura = Boolean(options.activeHands.left);
                if (options.activeHands.right !== undefined) this.vocalLayers.tabla = Boolean(options.activeHands.right);
            }
        }

        // Compute available hands/lanes and guarantee single-lane songs always enable their present lane
        const effectiveInstrument = this._isVocalMode()
            ? "vocal"
            : ((this.song && this.song.instrument) || this.instrument || "piano");
        this.availableHands = NoteEvaluator.getSongAvailableHands(this.song, effectiveInstrument);
        let handsForced = false;
        if (!this._isVocalMode()) {
            if (!this.availableHands.hasBoth) {
                const hasNoNotes = this.availableHands.leftCount === 0 && this.availableHands.rightCount === 0;
                const nextLeft = hasNoNotes ? true : Boolean(this.availableHands.left);
                const nextRight = hasNoNotes ? true : Boolean(this.availableHands.right);
                if (this.activeHands.left !== nextLeft || this.activeHands.right !== nextRight) {
                    handsForced = true;
                }
                this.activeHands.left = nextLeft;
                this.activeHands.right = nextRight;
                this._handsForcedBySingleLane = true;
            } else {
                if (!handsUpdated && this._handsForcedBySingleLane) {
                    if (!this.activeHands.left || !this.activeHands.right) {
                        handsForced = true;
                    }
                    this.activeHands.left = true;
                    this.activeHands.right = true;
                }
                this._handsForcedBySingleLane = false;
            }
        } else {
            this._handsForcedBySingleLane = false;
        }

        this.currentSongAssistKey = (options && typeof options.songAssistKey === "string" && options.songAssistKey.trim())
            ? options.songAssistKey.trim()
            : null;
        this.baseBpm = this.song.bpm || 100;

        const leadIn = this.computeLeadIn(this.song);
        this.leadInBeats = leadIn.leadInBeats;
        this.startTime = leadIn.startTime;
        this.firstNoteTime = leadIn.firstNoteTime;
        this.currentTime = this.startTime;

        this.scheduledNoteIndices.clear();
        this.lastBeatNumber = null;
        this._scheduledMetronomeBeats.clear();
        this._lastAudioTickTime = null;
        this._lastAudioScheduleTime = null;
        this.isWaiting = false;
        this._songCompletedFired = false;
        this.maxStreak = 0;

        this.evaluator.loadSong(this.song);
        this.evaluator.setActiveHands(this.activeHands);
        if (this.timingDriftMonitor) {
            this.timingDriftMonitor.reset({ reason: "song_load", clearCooldown: true });
        }
        this.resetTempoAssistMonitor({ reason: "song_load", clearCooldown: true });
        if (this.song && this.song.instrument === "vocal") {
            if (typeof this.evaluator.setVocalConfig === "function") {
                this.evaluator.setVocalConfig(this.vocalConfig);
            }
            if (this.renderer && typeof this.renderer.setVocalConfig === "function") {
                this.renderer.setVocalConfig({
                    ...this.vocalConfig,
                    raga: this.song.raga || null,
                    thaat: this.song.thaat || null,
                    taal: this.song.taal || null,
                    ragaSwaras: Array.isArray(this.song.ragaSwaras) ? this.song.ragaSwaras : null
                });
            }
            if (this.keyboard && typeof this.keyboard.setVocalConfig === "function") {
                this.keyboard.setVocalConfig({
                    ...this.vocalConfig,
                    raga: this.song.raga || null,
                    thaat: this.song.thaat || null,
                    ragaSwaras: Array.isArray(this.song.ragaSwaras) ? this.song.ragaSwaras : null
                });
            }
            if (this.synth && typeof this.synth.setVocalConfig === "function") {
                this.synth.setVocalConfig(this.vocalConfig);
            }
        }
        if (this.renderer) {
            if (typeof this.renderer.setActiveHands === "function") {
                this.renderer.setActiveHands(this.activeHands);
            }
            if (typeof this.renderer.setAvailableHands === "function") {
                this.renderer.setAvailableHands(this.availableHands);
            }
        }

        if (this.backingTrack) {
            this.backingTrack.prepareSong(this.song);
            if (this.song && this.song.instrument === "vocal") {
                if (typeof this.backingTrack.setVocalLayers === "function") {
                    this.backingTrack.setVocalLayers({ ...this.vocalLayers });
                }
                if (typeof this.backingTrack.setVocalTonic === "function") {
                    this.backingTrack.setVocalTonic(
                        this.vocalConfig.saMidi,
                        this.vocalConfig.tuning,
                        this.vocalConfig.tanpuraTuning || "Pa"
                    );
                }
            }
        }

        if (this.keyboard) {
            if (typeof this.keyboard.clearAll === "function") this.keyboard.clearAll();
            if (typeof this.keyboard.clearTargetHighlights === "function") this.keyboard.clearTargetHighlights();
        }

        // Calculate total song duration
        let maxTime = 0;
        this.song.notes.forEach((n) => {
            const end = n.time + (n.duration || 0.4);
            if (end > maxTime) maxTime = end;
        });
        if (this.song.backingConfig && Array.isArray(this.song.backingConfig.bandEvents)) {
            for (let i = 0; i < this.song.backingConfig.bandEvents.length; i++) {
                const ev = this.song.backingConfig.bandEvents[i];
                if (ev && Number.isFinite(ev.time)) {
                    const evEnd = ev.time + (Number.isFinite(ev.duration) ? ev.duration : 0.4);
                    if (evEnd > maxTime) maxTime = evEnd;
                }
            }
        }
        this.songDuration = maxTime + 2.5;

        // Normalize synced lyrics (non-Vocal real songs) and sync Speaker-Safe guardrail
        this.vocalSpeakerSafeOverride = false;
        this._normalizedLyrics = (!this._isVocalMode() && this.song && Array.isArray(this.song.lyrics))
            ? _normalizeSongLyrics(this.song.lyrics)
            : [];
        this._lastLyricKey = null;
        this._syncSpeakerSafeGuardrail();

        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();

        this._updateActiveLyrics(true);
        this._emitBackingStateChange();

        if ((handsUpdated || handsForced) && this.onHandChange) {
            this.onHandChange(this.getActiveHands());
        }
        if (this.onTimeUpdate) {
            this.onTimeUpdate(this.currentTime, this.songDuration);
        }
    }

    getCurrentBpm() {
        return Math.round(this.baseBpm * this.tempoMultiplier);
    }

    setTempoMultiplier(mult) {
        const prevAudioTime = this.song ? this._getClampedAudioScheduleTime().audioScheduleTime : null;
        this.tempoMultiplier = Math.max(0.25, Math.min(2.0, mult));
        if (!this._applyingTempoAssist) {
            this.resetTempoAssistMonitor({ reason: "tempo_change", clearCooldown: false });
        }
        if (this.song && prevAudioTime !== null && this.getEffectiveAudioVisualOffsetSec() > 0) {
            this._resyncAudioSchedulingCursor(prevAudioTime, { releaseVoices: false });
        }
        // Immediately reschedule active real-song stem playback when tempo changes mid-song
        if (
            this.song &&
            this.isPlaying &&
            !this.isWaiting &&
            this.backingAudioEnabled &&
            this.backingTrack &&
            typeof this.backingTrack.hasRealSongBacking === "function" &&
            this.backingTrack.hasRealSongBacking()
        ) {
            const sched = this._getClampedAudioScheduleTime();
            this.backingTrack.onTick(sched.backingAudioTime, true, false, this.tempoMultiplier);
        }
    }

    /**
     * Updates dual-clock audio/visual & microphone latency calibration profile.
     * Pass `null` to reset to the default 0ms Speakers/Wired profile.
     */
    setLatencyCalibration(config = {}) {
        const prevAudioTime = this.song ? this._getClampedAudioScheduleTime().audioScheduleTime : null;
        this.latencyCalibration = _normalizeLatencyCalibration(config, this.latencyCalibration);
        if (this.timingDriftMonitor) {
            this.timingDriftMonitor.onCalibrationApplied(this.latencyCalibration);
        }
        if (this.song && prevAudioTime !== null) {
            this._resyncAudioSchedulingCursor(prevAudioTime, { releaseVoices: true });
        }
        return this.getLatencyCalibration();
    }

    dismissTimingDriftAlert(nowMs) {
        return this.timingDriftMonitor ? this.timingDriftMonitor.dismiss(nowMs) : false;
    }

    resetTimingDriftMonitor(options = {}) {
        return this.timingDriftMonitor ? this.timingDriftMonitor.reset(options) : false;
    }

    setCurrentSongAssistKey(key) {
        this.currentSongAssistKey = (typeof key === "string" && key.trim()) ? key.trim() : null;
        return this.getCurrentSongAssistKey();
    }

    getCurrentSongAssistKey() {
        return this.currentSongAssistKey || (this.song && (this.song.id || this.song.title)) || "default";
    }

    applyTempoAssistSlowDown() {
        const baseBpm = (this.song && this.song.bpm) ? this.song.bpm : (this.baseBpm || 100);
        const target = TempoAssistMonitor.computeSlowDownTarget(baseBpm, this.tempoMultiplier);
        this._applyingTempoAssist = true;
        try {
            this.setTempoMultiplier(target.nextMultiplier);
        } finally {
            this._applyingTempoAssist = false;
        }
        if (this.tempoAssistMonitor) {
            this.tempoAssistMonitor.acceptSlowDown();
        }
        if (typeof this.onTempoAssistClear === "function") {
            try { this.onTempoAssistClear({ reason: "applied" }); } catch (_) {}
        }
        return {
            currentBpm: target.currentBpm,
            nextBpm: target.nextBpm,
            nextMultiplier: this.tempoMultiplier
        };
    }

    keepTempoAssist() {
        const hadAlert = this.tempoAssistMonitor ? this.tempoAssistMonitor.keepTempo() : false;
        if (typeof this.onTempoAssistClear === "function") {
            try { this.onTempoAssistClear({ reason: "keep" }); } catch (_) {}
        }
        return hadAlert;
    }

    suppressTempoAssistForCurrentSong() {
        const key = this.getCurrentSongAssistKey();
        const saved = this.tempoAssistMonitor ? this.tempoAssistMonitor.suppressForSong(key) : false;
        if (typeof this.onTempoAssistClear === "function") {
            try { this.onTempoAssistClear({ reason: "suppressed" }); } catch (_) {}
        }
        return saved;
    }

    dismissTempoAssistAlert(reason = "dismiss") {
        const hadAlert = Boolean(this.tempoAssistMonitor && this.tempoAssistMonitor.activeAlert);
        if (hadAlert) {
            this.tempoAssistMonitor.keepTempo();
        }
        if (typeof this.onTempoAssistClear === "function") {
            try { this.onTempoAssistClear({ reason: reason || "dismiss" }); } catch (_) {}
        }
        return hadAlert;
    }

    resetTempoAssistMonitor(opts = {}) {
        const normalizedOpts = typeof opts === "string" ? { reason: opts } : (opts || {});
        const clearCooldown = normalizedOpts.clearCooldown === true;
        const reason = (typeof normalizedOpts.reason === "string" && normalizedOpts.reason.trim())
            ? normalizedOpts.reason.trim()
            : "reset";
        const hadAlert = this.tempoAssistMonitor
            ? this.tempoAssistMonitor.reset({ clearCooldown })
            : false;
        if (typeof this.onTempoAssistClear === "function") {
            try { this.onTempoAssistClear({ reason }); } catch (_) {}
        }
        return hadAlert;
    }

    /**
     * Returns a normalized copy of the active latency calibration profile.
     */
    getLatencyCalibration() {
        return { ...this.latencyCalibration };
    }

    /**
     * Hints whether the live microphone is actively listening so Flow-mode miss expiry
     * only extends by mic travel lag when mic input is active.
     */
    setMicActive(active) {
        if (active === null || active === undefined) {
            this._micActive = null;
        } else {
            this._micActive = Boolean(active);
        }
        this._syncSpeakerSafeGuardrail();
        this._emitBackingStateChange();
        return this._micActive;
    }

    /**
     * Updates active output route ("speaker" | "headphones" | "bluetooth" | "usb" | "unknown",
     * or raw route info object from AudioRouteMonitor / AudioLatencyStore) to drive
     * the Speaker-Safe Mic Guardrail on real-song lessons.
     */
    setOutputRouteType(routeType) {
        const normalized = _normalizeOutputRouteType(routeType);
        this.outputRouteType = normalized;
        if (normalized !== "speaker") {
            this.vocalSpeakerSafeOverride = false;
        }
        this._syncSpeakerSafeGuardrail();
        this._emitBackingStateChange();
        return this.outputRouteType;
    }

    /**
     * Toggles the real-song vocal stem ON or OFF independently of the band backing track.
     * Explicitly enabling vocals while Speaker-Safe had auto-ducked them grants a user override
     * for the current lesson.
     */
    setVocalStemEnabled(enabled) {
        const next = Boolean(enabled);
        this.vocalStemEnabled = next;
        if (next && this._speakerSafeActive) {
            this.vocalSpeakerSafeOverride = true;
        } else if (!next) {
            this.vocalSpeakerSafeOverride = false;
        }
        this._syncSpeakerSafeGuardrail();
        this._emitBackingStateChange();
        return this.getBackingAudioState();
    }

    _syncSpeakerSafeGuardrail() {
        const isRealSong = Boolean(
            this.song &&
            this.song.backingConfig &&
            !this._isVocalMode()
        );
        const hasVocalStem = Boolean(
            isRealSong &&
            typeof this.song.backingConfig.vocalStemUrl === "string" &&
            this.song.backingConfig.vocalStemUrl.trim().length > 0
        );
        const speakerSafeActive = Boolean(
            isRealSong &&
            hasVocalStem &&
            this.outputRouteType === "speaker" &&
            this._micActive === true
        );
        const vocalMutedBySpeakerSafe = Boolean(speakerSafeActive && !this.vocalSpeakerSafeOverride);

        this._speakerSafeActive = speakerSafeActive;
        this._vocalMutedBySpeakerSafe = vocalMutedBySpeakerSafe;

        if (this.backingTrack) {
            if (typeof this.backingTrack.setVocalEnabled === "function") {
                this.backingTrack.setVocalEnabled(this.vocalStemEnabled);
            }
            if (typeof this.backingTrack.setSpeakerSafeActive === "function") {
                this.backingTrack.setSpeakerSafeActive(vocalMutedBySpeakerSafe);
            }
        }
    }

    getBackingAudioState() {
        const btState = this.backingTrack ? this.backingTrack.getState() : null;
        const realState = (this.backingTrack && typeof this.backingTrack.getRealSongState === "function")
            ? this.backingTrack.getRealSongState()
            : null;
        const hasRealSongBacking = Boolean(realState && realState.hasRealSongBacking);
        const vocalMutedByWaitMode = Boolean(hasRealSongBacking && this.isPlaying && this.isWaiting);
        const vocalEffectivePlaying = Boolean(
            hasRealSongBacking &&
            realState.hasVocalStem &&
            this.backingAudioEnabled &&
            this.vocalStemEnabled &&
            !this._vocalMutedBySpeakerSafe &&
            !vocalMutedByWaitMode
        );
        const isSoloPart = Boolean(
            this.song && (
                this.song.role === "solo" ||
                this.song.partRole === "solo" ||
                String(this.song.id || "").endsWith("_p1")
            )
        );
        return {
            enabled: this.backingAudioEnabled,
            volume: this.backingVolume,
            style: btState ? btState.style : null,
            currentChord: btState ? btState.currentChord : null,
            inferredChords: btState ? btState.inferredChords : false,
            activeVoices: btState ? btState.activeVoices : 0,
            hasRealSongBacking,
            mode: realState ? realState.mode : (this._isVocalMode() ? "vocal" : "procedural"),
            excludeInstrument: realState ? realState.excludeInstrument : null,
            sf3Ready: realState ? realState.sf3Ready : false,
            sf3Loading: realState ? realState.sf3Loading : false,
            usingFallbackSynth: realState ? realState.usingFallbackSynth : false,
            hasVocalStem: realState ? realState.hasVocalStem : false,
            hasBandStem: realState ? realState.hasBandStem : false,
            stemsStatus: realState ? realState.stemsStatus : "idle",
            vocalReady: realState ? realState.vocalReady : false,
            bandReady: realState ? realState.bandReady : false,
            vocalStemEnabled: this.vocalStemEnabled,
            vocalEffectivePlaying,
            vocalMutedBySpeakerSafe: this._vocalMutedBySpeakerSafe,
            vocalMutedByWaitMode,
            vocalSpeakerSafeOverride: this.vocalSpeakerSafeOverride,
            speakerSafeActive: this._speakerSafeActive,
            outputRouteType: this.outputRouteType,
            micActive: this._micActive === true,
            isSoloPart,
            usingStretchPath: realState ? realState.usingStretchPath : false
        };
    }

    _emitBackingStateChange() {
        if (typeof this.onBackingStateChange === "function") {
            try {
                this.onBackingStateChange(this.getBackingAudioState());
            } catch (_) {}
        }
    }

    getActiveLyricState() {
        return { ...this._activeLyricState };
    }

    _updateActiveLyrics(forceEmit = false) {
        const lines = this._normalizedLyrics;
        const hasLyrics = !this._isVocalMode() && Array.isArray(lines) && lines.length > 0;
        const t = Number.isFinite(this.currentTime) ? this.currentTime : 0;

        let activeIndex = -1;
        let displayIndex = -1;
        let current = null;
        let displayLine = null;
        let next = null;
        let phase = "hidden";
        let isSinging = false;
        let progress = 0;

        if (hasLyrics) {
            let nextIndex = -1;
            let prevIndex = -1;

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const start = line.time;
                const end = Math.max(start + 0.1, line.endTime);
                if (t >= start && t <= end) {
                    activeIndex = i;
                    displayIndex = i;
                    current = line;
                    displayLine = line;
                    nextIndex = i + 1 < lines.length ? i + 1 : -1;
                    next = nextIndex >= 0 ? lines[nextIndex] : null;
                    phase = "singing";
                    isSinging = true;
                    progress = Math.max(0, Math.min(1, (t - start) / (end - start)));
                    break;
                }
                if (end < t) {
                    prevIndex = i;
                } else if (start > t && nextIndex === -1) {
                    nextIndex = i;
                }
            }

            if (activeIndex === -1) {
                let heldComplete = false;
                if (prevIndex >= 0) {
                    const prevLine = lines[prevIndex];
                    const prevEnd = Math.max(prevLine.time + 0.1, prevLine.endTime);
                    const upcoming = nextIndex >= 0 ? lines[nextIndex] : null;
                    const gapToNext = upcoming ? Math.max(0, upcoming.time - prevEnd) : 1.2;
                    const holdDur = upcoming ? Math.min(0.45, gapToNext * 0.5) : 0.60;
                    if (t - prevEnd <= holdDur) {
                        activeIndex = prevIndex;
                        displayIndex = prevIndex;
                        current = prevLine;
                        displayLine = prevLine;
                        next = upcoming;
                        phase = "complete";
                        isSinging = false;
                        progress = 1;
                        heldComplete = true;
                    }
                }

                if (!heldComplete) {
                    if (nextIndex >= 0) {
                        displayIndex = nextIndex;
                        displayLine = lines[nextIndex];
                        next = lines[nextIndex];
                        phase = "preview";
                        isSinging = false;
                        progress = 0;
                    } else {
                        phase = "outro";
                        isSinging = false;
                        progress = 0;
                    }
                }
            }
        }

        const nextIdx = next ? next.index : -1;
        const key = `${hasLyrics ? 1 : 0}:${phase}:${activeIndex}:${displayIndex}:${nextIdx}`;
        const state = {
            activeIndex,
            displayIndex,
            current,
            displayLine,
            next,
            hasLyrics,
            phase,
            isSinging,
            progress,
            songTime: t
        };
        this._activeLyricState = state;

        if (forceEmit || key !== this._lastLyricKey) {
            this._lastLyricKey = key;
            if (typeof this.onLyricChange === "function") {
                try {
                    this.onLyricChange({ ...state });
                } catch (_) {}
            }
        }
    }

    _isMicMissGuardActive() {
        return Boolean(this.latencyCalibration && this.latencyCalibration.enabled && this._micActive !== false);
    }

    /**
     * Effective real-time audio-ahead-of-visual offset in seconds (`0..0.45s`, `0` when disabled).
     */
    getEffectiveAudioVisualOffsetSec() {
        if (!this.latencyCalibration || !this.latencyCalibration.enabled) return 0;
        return _clampNum(this.latencyCalibration.audioVisualOffsetMs, 0, 450, 0) / 1000;
    }

    /**
     * Effective real-time microphone evaluation offset in seconds (`0` when disabled).
     * Negative when hardware round-trip + DSP + strum onset lag exceeds the A/V audio lead.
     */
    getEffectiveMicOffsetSec(onsetDelayMs = 0) {
        if (!this.latencyCalibration || !this.latencyCalibration.enabled) return 0;
        const avMs = _clampNum(this.latencyCalibration.audioVisualOffsetMs, 0, 450, 0);
        const rtMs = _clampNum(this.latencyCalibration.micRoundTripMs, 0, 600, 0);
        const dspMs = _clampNum(this.latencyCalibration.dspLatencyMs, 0, 120, 0);
        const onsetMs = _clampNum(onsetDelayMs, 0, 160, 0);
        return (avMs - rtMs - dspMs - onsetMs) / 1000;
    }

    /**
     * Unclamped score-time audio scheduling clock (`currentTime + Δ_AV * tempoMultiplier`).
     */
    getAudioScheduleTime(baseTime = this.currentTime) {
        const safeMult = Math.max(0.25, Math.min(2.5, this.tempoMultiplier || 1.0));
        return baseTime + this.getEffectiveAudioVisualOffsetSec() * safeMult;
    }

    /**
     * Input-source-separated evaluation clock in score-seconds:
     * Only `"mic"` applies mic round-trip + DSP + strum-onset compensation; `"midi"` and `"ui"` stay at `baseTime`.
     */
    getEvalTimeForSource(source = "ui", onsetDelayMs = 0, baseTime = this.currentTime) {
        if (source !== "mic") return baseTime;
        const safeMult = Math.max(0.25, Math.min(2.5, this.tempoMultiplier || 1.0));
        return baseTime + this.getEffectiveMicOffsetSec(onsetDelayMs) * safeMult;
    }

    /**
     * Computes Wait-barrier-clamped audio scheduling clocks for Metronome, BackingTrackEngine, and Guide Synths.
     */
    _getClampedAudioScheduleTime(baseTime = this.currentTime) {
        const safeMult = Math.max(0.25, Math.min(2.5, this.tempoMultiplier || 1.0));
        const lookaheadSec = 0.045;
        const lookaheadScore = lookaheadSec * safeMult;
        const audioOffsetScore = this.getEffectiveAudioVisualOffsetSec() * safeMult;
        const rawAudioScheduleTime = baseTime + audioOffsetScore;

        const waitBarrierTime = (this.mode === "wait" && this.evaluator && this.evaluator.currentWaitNote)
            ? this.evaluator.currentWaitNote.time
            : Infinity;

        let audioScheduleTime = rawAudioScheduleTime;
        let backingAudioTime = rawAudioScheduleTime;
        if (this.mode === "wait" && Number.isFinite(waitBarrierTime)) {
            audioScheduleTime = Math.min(rawAudioScheduleTime, Math.max(baseTime, waitBarrierTime - 1e-4));
            if (audioOffsetScore > 0) {
                backingAudioTime = Math.min(audioScheduleTime, waitBarrierTime - lookaheadScore - 1e-4);
            } else {
                backingAudioTime = baseTime;
            }
        }

        return {
            safeMult,
            lookaheadSec,
            lookaheadScore,
            audioOffsetScore,
            waitBarrierTime,
            rawAudioScheduleTime,
            audioScheduleTime,
            backingAudioTime
        };
    }

    /**
     * Resynchronizes audio scheduling cursors cleanly after live latency or tempo changes
     * so switching presets mid-session never causes a burst of re-fired notes or skipped silence.
     */
    _resyncAudioSchedulingCursor(prevAudioTime, { releaseVoices = false } = {}) {
        if (!this.song) return;
        const sched = this._getClampedAudioScheduleTime();
        const newAudioTime = sched.audioScheduleTime;
        const delta = newAudioTime - prevAudioTime;
        if (Math.abs(delta) <= 1e-5) return;

        const baseBpm = this.song.bpm || this.baseBpm || 100;
        const secondsPerBeat = 60 / baseBpm;
        const safeMult = sched.safeMult;

        // Clear any scheduled metronome beats strictly ahead of the new audio schedule cursor
        for (const beat of Array.from(this._scheduledMetronomeBeats)) {
            if (beat * secondsPerBeat > newAudioTime + 1e-4) {
                this._scheduledMetronomeBeats.delete(beat);
            }
        }

        // Sync guide note scheduled flags
        if (this.evaluator && Array.isArray(this.evaluator.notes)) {
            for (let idx = 0; idx < this.evaluator.notes.length; idx++) {
                const n = this.evaluator.notes[idx];
                if (!n) continue;
                if (n.time > newAudioTime + 1e-4) {
                    this.scheduledNoteIndices.delete(idx);
                } else if (this.isPlaying && delta > 0 && n.time < newAudioTime - 0.015 * safeMult) {
                    // Jumping forward mid-playback: mark passed notes scheduled so they don't burst-fire at once
                    this.scheduledNoteIndices.add(idx);
                }
            }
        }

        // Sync BackingTrackEngine subdivision/Tabla cursor & release stale voices when jumping backward or widely
        if (this.backingTrack) {
            this._pruneBackingScheduledSubs(sched.backingAudioTime);
            if (this.isPlaying) {
                if (releaseVoices && (delta < -0.015 || Math.abs(delta) > 0.04)) {
                    this.backingTrack.stopAll();
                }
                this.backingTrack._lastTickTime = sched.backingAudioTime;
            } else {
                this.backingTrack._lastTickTime = null;
            }
        }

        if (this.isPlaying) {
            if (releaseVoices && delta < -0.015 && this.synth && typeof this.synth.stopAllNotes === "function") {
                this.synth.stopAllNotes();
            }
            this._lastAudioTickTime = newAudioTime;
            this._lastAudioScheduleTime = newAudioTime;
            this.lastBeatNumber = Math.floor((newAudioTime / secondsPerBeat) + 1e-6);
        } else {
            this._lastAudioTickTime = null;
            this._lastAudioScheduleTime = null;
            this.lastBeatNumber = null;
        }
    }

    _pruneBackingScheduledSubs(cutoffTime) {
        if (!this.backingTrack || !this.backingTrack._scheduledSubs) return;
        const subScoreSec = (typeof this.backingTrack.subScoreSec === "number" && this.backingTrack.subScoreSec > 0)
            ? this.backingTrack.subScoreSec
            : null;
        const beatScoreSec = 60.0 / (this.backingTrack.bpm || this.song?.bpm || this.baseBpm || 100);
        for (const entry of Array.from(this.backingTrack._scheduledSubs)) {
            if (typeof entry === "number" && subScoreSec !== null) {
                if (entry * subScoreSec > cutoffTime + 1e-4) {
                    this.backingTrack._scheduledSubs.delete(entry);
                }
            } else if (typeof entry === "string" && entry.startsWith("t:")) {
                const gBeat = Number(entry.slice(2));
                if (Number.isFinite(gBeat) && gBeat * beatScoreSec > cutoffTime + 1e-4) {
                    this.backingTrack._scheduledSubs.delete(entry);
                }
            }
        }
    }

    setMetronome(enabled) {
        const next = Boolean(enabled);
        const wasDisabled = !this.metronomeEnabled;
        this.metronomeEnabled = next;
        if (!next) {
            this._scheduledMetronomeBeats.clear();
            this._lastAudioTickTime = null;
            this._lastAudioScheduleTime = null;
        } else if (wasDisabled && this.song) {
            const baseBpm = this.song.bpm || this.baseBpm || 100;
            const secondsPerBeat = 60 / baseBpm;
            const schedTime = this._getClampedAudioScheduleTime().audioScheduleTime;
            const curBeat = Math.floor((schedTime / secondsPerBeat) + 1e-6);
            this._scheduledMetronomeBeats.clear();
            this._scheduledMetronomeBeats.add(curBeat);
            this.lastBeatNumber = curBeat;
            this._lastAudioTickTime = schedTime;
            this._lastAudioScheduleTime = schedTime;
        }
    }

    /**
     * Toggles ONLY the Play-Along piano guide notes (`synth.playNote`) crossing the playhead.
     * Background song accompaniment (`BackingTrackEngine`) continues playing in headphones!
     */
    setReferenceAudio(enabled) {
        const next = Boolean(enabled);
        const wasDisabled = !this.referenceAudioEnabled;
        this.referenceAudioEnabled = next;
        if (!this.referenceAudioEnabled && this.synth && typeof this.synth.stopAllNotes === "function") {
            this.synth.stopAllNotes();
        } else if (next && wasDisabled && this.evaluator && Array.isArray(this.evaluator.notes)) {
            const schedTime = this._getClampedAudioScheduleTime().audioScheduleTime;
            // Avoid blasting already-passed notes if Play-Along is toggled ON mid-song
            this.evaluator.notes.forEach((n, idx) => {
                if (n && n.time < schedTime - 0.02) {
                    this.scheduledNoteIndices.add(idx);
                }
            });
        }
        return this.referenceAudioEnabled;
    }

    /**
     * Enables or disables the headphone background song accompaniment (`BackingTrackEngine`).
     */
    setBackingAudio(enabled) {
        this.backingAudioEnabled = Boolean(enabled);
        if (this.backingTrack) {
            this.backingTrack.setEnabled(this.backingAudioEnabled);
        }
        this._emitBackingStateChange();
        return this.backingAudioEnabled;
    }

    /**
     * Adjusts headphone background song accompaniment volume (`0..1`, default `0.65`).
     */
    setBackingVolume(vol) {
        const clamped = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.65));
        this.backingVolume = clamped;
        if (this.backingTrack) {
            this.backingTrack.setVolume(clamped);
        }
        this._emitBackingStateChange();
        return this.backingVolume;
    }

    /**
     * Returns current BackingTrackEngine configuration & live chord/style state for UI controls.
     */
    getBackingState() {
        const btState = this.backingTrack ? this.backingTrack.getState() : null;
        return {
            enabled: this.backingAudioEnabled,
            volume: this.backingVolume,
            style: btState ? btState.style : null,
            currentChord: btState ? btState.currentChord : null,
            inferredChords: btState ? btState.inferredChords : false,
            activeVoices: btState ? btState.activeVoices : 0
        };
    }

    /**
     * Builds the performance summary payload passed to `onSongComplete` (and queryable anytime).
     */
    getPerformanceSummary() {
        const stats = (this.evaluator && this.evaluator.noteStats)
            ? this.evaluator.noteStats
            : { perfect: 0, good: 0, missed: 0, wrong: 0 };

        const perfectCount = stats.perfect || 0;
        const goodCount = stats.good || 0;
        const earlyCount = stats.early || 0;
        const lateCount = stats.late || 0;
        const earlyLateCount = stats.earlyLate || (earlyCount + lateCount);
        const missedCount = stats.missed || 0;
        const wrongCount = stats.wrong || 0;

        const allNotes = (this.evaluator && Array.isArray(this.evaluator.notes)) ? this.evaluator.notes : [];
        const totalActiveNotes = allNotes.filter(
            (n) => this.evaluator.isNoteHandEnabled(n) && n.state !== "skipped"
        ).length;

        let accuracy = 0;
        if (totalActiveNotes > 0) {
            const weightedHits = perfectCount + (goodCount * 0.85) + (earlyLateCount * 0.55);
            const denom = Math.max(totalActiveNotes, perfectCount + goodCount + earlyLateCount + missedCount) + (wrongCount * 0.5);
            accuracy = denom > 0
                ? Math.round(Math.max(0, Math.min(100, (weightedHits / denom) * 100)) * 10) / 10
                : 0;
        }

        const maxStreak = Math.max(this.maxStreak || 0, (this.evaluator && this.evaluator.streak) || 0);

        return {
            song: this.song,
            score: this.evaluator ? this.evaluator.score : 0,
            accuracy,
            perfectCount,
            goodCount,
            earlyCount,
            lateCount,
            earlyLateCount,
            missedCount,
            wrongCount,
            maxStreak,
            totalActiveNotes,
            mode: this.mode,
            activeHands: this.getActiveHands()
        };
    }

    /**
     * Returns a lightweight snapshot of currently enabled score notes & their final hit states
     * for post-session diagnostic telemetry.
     */
    getEvaluatorNotesSnapshot() {
        if (!this.evaluator || !Array.isArray(this.evaluator.notes)) return [];
        return this.evaluator.notes
            .filter((n) => this.evaluator.isNoteHandEnabled(n) && n.state !== "skipped")
            .map((n) => ({
                index: n.index,
                pitch: n.pitch,
                time: n.time,
                duration: n.duration,
                string: n.string,
                fret: n.fret,
                hand: NoteEvaluator.getNoteHand(n),
                lane: n.lane || null,
                chordSymbol: n.chordSymbol || null,
                swaraOffset: Number.isFinite(n.swaraOffset) ? n.swaraOffset : undefined,
                swaraName: n.swaraName || n.sargam || n.swaraCode || undefined,
                targetFreqHz: Number.isFinite(n.targetFreqHz) ? n.targetFreqHz : undefined,
                ornament: n.ornament || undefined,
                state: n.state,
                hitTime: n.hitTime,
                hitQuality: n.hitQuality
            }));
    }

    /**
     * Supplies active score target MIDI notes to CalibratedPolyphonicDetector
     * for Score-Informed Harmonic Verification during Flow or Wait gameplay.
     */
    getExpectedMidisAtPlayhead() {
        if (!this.song || (!this.isPlaying && this.mode !== "wait")) {
            return null;
        }
        const priorTime = (this.mode === "wait" && (this.isWaiting || !this.isPlaying))
            ? this.currentTime
            : this.getEvalTimeForSource("mic", 0);
        return this.evaluator.getExpectedMidisAtTime(priorTime);
    }

    /**
     * Supplies active Vocal score targets (MIDIs, exact Just/12-TET frequencies, swara index)
     * to VocalPitchDetector / PianoMicrophone for score-informed pitch tracking.
     */
    getExpectedVocalTargetsAtPlayhead() {
        if (!this.song || !this._isVocalMode() || (!this.isPlaying && this.mode !== "wait")) {
            return null;
        }
        if (this.evaluator && typeof this.evaluator.getExpectedVocalTargetsAtTime === "function") {
            const priorTime = (this.mode === "wait" && (this.isWaiting || !this.isPlaying))
                ? this.currentTime
                : this.getEvalTimeForSource("mic", 0);
            return this.evaluator.getExpectedVocalTargetsAtTime(priorTime);
        }
        return null;
    }

    _setLoadingPlayback(isLoading, label = "") {
        const next = Boolean(isLoading);
        const changed = this.isLoadingPlayback !== next;
        this.isLoadingPlayback = next;
        if (changed && typeof this.onLoadingStateChange === "function") {
            try {
                this.onLoadingStateChange(next, next ? (label || "Loading audio...") : "");
            } catch (_) {}
        }
    }

    _cancelPendingPlay() {
        this._playRequestToken++;
        this._pendingPlayPromise = null;
        if (this.isLoadingPlayback) {
            this._setLoadingPlayback(false, "");
        }
    }

    _enterActiveTransport() {
        this.isPlaying = true;
        this.lastFrameTime = _nowMs();
        if (typeof this.onPlayStateChange === "function") {
            this.onPlayStateChange(true, this.currentTime);
        }
        this.gameLoop();
    }

    play(options = {}) {
        if (this.isPlaying) return Promise.resolve(true);
        if (this.isLoadingPlayback && this._pendingPlayPromise) {
            return this._pendingPlayPromise;
        }

        // If already parked at song completion, automatically restart from count-in on Play
        if (this.song && this._songCompletedFired && this.currentTime >= this._getLastActiveNoteEnd() + 0.45) {
            this.restart();
        }

        if (this.synth) {
            if (typeof this.synth.init === "function") this.synth.init();
            if (this.backingTrack && this.synth.ctx) {
                this.backingTrack.attachContext(this.synth.ctx);
            }
            // Non-blocking opportunistic warm-up of stereo SF3 Play-Along guide sampler
            if (typeof this.synth.preloadGuideSampler === "function") {
                try { this.synth.preloadGuideSampler(); } catch (_) {}
            }
        }
        this._syncSpeakerSafeGuardrail();

        // Clear any paused strum-brick hover/pin highlights & chord preview when playback starts
        this._chordPreviewNotes = null;
        if (this.renderer) {
            if (typeof this.renderer.setHoveredBrickId === "function") this.renderer.setHoveredBrickId(null);
            if (typeof this.renderer.setPinnedBrickId === "function") this.renderer.setPinnedBrickId(null);
        }

        const ctx = (this.synth && this.synth.ctx) || (this.backingTrack && this.backingTrack.ctx) || null;
        const needsCtxResume = Boolean(ctx && ctx.state === "suspended" && typeof ctx.resume === "function");
        const needsBackingWait = Boolean(
            this.backingAudioEnabled &&
            this.backingTrack &&
            typeof this.backingTrack.isReadyToPlay === "function" &&
            !this.backingTrack.isReadyToPlay(this.tempoMultiplier)
        );

        // Synchronous fast path (procedural songs, Vocal, already-decoded demos, headless jsc tests)
        if (!needsCtxResume && !needsBackingWait) {
            if (this.synth && typeof this.synth.resume === "function") {
                this.synth.resume();
            }
            this._enterActiveTransport();
            return Promise.resolve(true);
        }

        // Safe async loading path: await AudioContext.resume() + backingTrack.ensureReady() before entering transport
        const reqToken = ++this._playRequestToken;
        const timeoutMs = (options && Number.isFinite(Number(options.timeoutMs))) ? Number(options.timeoutMs) : 5000;
        this._setLoadingPlayback(true, "Loading audio...");

        const playPromise = (async () => {
            try {
                if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
                    const hasTimer = typeof setTimeout === "function" && typeof clearTimeout === "function";
                    if (hasTimer) {
                        await new Promise((resolve) => {
                            let done = false;
                            const t = setTimeout(() => { if (!done) { done = true; resolve(); } }, Math.min(1500, timeoutMs));
                            Promise.resolve(ctx.resume()).then(
                                () => { if (!done) { done = true; clearTimeout(t); resolve(); } },
                                () => { if (!done) { done = true; clearTimeout(t); resolve(); } }
                            );
                        });
                    } else {
                        await ctx.resume();
                    }
                }
                if (reqToken !== this._playRequestToken) return false;

                if (
                    this.backingAudioEnabled &&
                    this.backingTrack &&
                    typeof this.backingTrack.ensureReady === "function"
                ) {
                    await this.backingTrack.ensureReady(timeoutMs, { tempoMultiplier: this.tempoMultiplier });
                }
                if (reqToken !== this._playRequestToken) return false;

                this._pendingPlayPromise = null;
                this._setLoadingPlayback(false, "");
                this._enterActiveTransport();
                return true;
            } catch (_) {
                if (reqToken !== this._playRequestToken) return false;
                this._pendingPlayPromise = null;
                this._setLoadingPlayback(false, "");
                this._enterActiveTransport();
                return true;
            }
        })();

        this._pendingPlayPromise = playPromise;
        return playPromise;
    }

    pause() {
        const wasPlaying = this.isPlaying;
        this._cancelPendingPlay();
        this.isPlaying = false;
        if (this.animFrameId !== null) {
            _cancelFrame(this.animFrameId);
            this.animFrameId = null;
        }
        if (this.backingTrack) {
            this.backingTrack.stopAll();
        }
        if (this.synth && typeof this.synth.stopAllNotes === "function") {
            this.synth.stopAllNotes();
        }
        // Unschedule any future lookahead guide notes / beats canceled by pause so resume replays them
        this._lastAudioTickTime = null;
        this._lastAudioScheduleTime = null;
        if (this.song) {
            const sched = this._getClampedAudioScheduleTime();
            const pauseAudioCutoff = sched.audioScheduleTime;
            const baseBpm = this.song.bpm || this.baseBpm || 100;
            const secondsPerBeat = 60 / baseBpm;
            for (const beat of Array.from(this._scheduledMetronomeBeats)) {
                if (beat * secondsPerBeat > pauseAudioCutoff + 1e-4) {
                    this._scheduledMetronomeBeats.delete(beat);
                }
            }
            if (this.evaluator && Array.isArray(this.evaluator.notes)) {
                for (const idx of Array.from(this.scheduledNoteIndices)) {
                    const n = this.evaluator.notes[idx];
                    if (n && n.time > pauseAudioCutoff + 1e-4) {
                        this.scheduledNoteIndices.delete(idx);
                    }
                }
            }
            if (this.backingTrack) {
                this._pruneBackingScheduledSubs(sched.backingAudioTime);
                this.backingTrack._lastTickTime = null;
            }
        }
        if (this.keyboard) {
            this.keyboard.clearAll();
        }
        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();
        this._emitBackingStateChange();
        if (wasPlaying && typeof this.onPlayStateChange === "function") {
            this.onPlayStateChange(false, this.currentTime);
        }
    }

    seek(timeSec, options = {}) {
        const prevTime = this.currentTime;
        const minTime = this.startTime || 0;
        this.currentTime = Math.max(minTime, Math.min(this.songDuration || 10, timeSec));

        const completionThreshold = this._getLastActiveNoteEnd() + 0.45;
        if (this.currentTime < prevTime - 1e-4 || this.currentTime < completionThreshold) {
            this._songCompletedFired = false;
        }

        if (this.backingTrack) {
            if (typeof this.backingTrack.onSeek === "function") {
                this.backingTrack.onSeek(this.currentTime);
            } else {
                this.backingTrack.stopAll();
                this.backingTrack._scheduledSubs.clear();
                this.backingTrack._lastTickTime = null;
            }
        }
        if (this.synth && typeof this.synth.stopAllNotes === "function") {
            this.synth.stopAllNotes();
        }

        this.evaluator.reset();
        this.maxStreak = 0;

        // Fast-forward notes prior to seek time
        this.scheduledNoteIndices.clear();
        this.lastBeatNumber = null;
        this._scheduledMetronomeBeats.clear();
        this._lastAudioTickTime = null;
        this._lastAudioScheduleTime = null;
        this.evaluator.notes.forEach((n, idx) => {
            if (n.time < this.currentTime) {
                this.scheduledNoteIndices.add(idx);
                n.state = this.evaluator.isNoteHandEnabled(n) ? "correct" : "skipped";
            }
        });
        this.evaluator._refreshWaitTargets();

        this.isWaiting = false;
        this._chordPreviewNotes = null;
        const isRestart = Boolean(options && options.isRestart);
        if (this.timingDriftMonitor) {
            this.timingDriftMonitor.reset({
                reason: isRestart ? "restart" : "seek",
                clearCooldown: isRestart
            });
        }
        this.resetTempoAssistMonitor({
            reason: isRestart ? "restart" : "seek",
            clearCooldown: isRestart
        });
        if (this.renderer && typeof this.renderer.clearWrongHints === "function") {
            this.renderer.clearWrongHints();
        }
        if (this.keyboard) {
            this.keyboard.clearAll();
        }
        this.updateKeyboardTargetHighlights();
        this._updateActiveLyrics(false);
        this.renderCurrentFrame();
        if (this.onTimeUpdate) {
            this.onTimeUpdate(this.currentTime, this.songDuration);
        }
        if (typeof this.onSeek === "function") {
            this.onSeek(this.currentTime, { isRestart: Boolean(options && options.isRestart) });
        }
    }

    restart() {
        this._songCompletedFired = false;
        this.maxStreak = 0;
        this.scheduledNoteIndices.clear();
        if (this.renderer && typeof this.renderer.resetEffects === "function") {
            this.renderer.resetEffects();
        }
        this._chordPreviewNotes = null;
        this.seek(this.startTime || 0, { isRestart: true });
        this.evaluator.reset();
        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();
    }

    /**
     * Single-note input wrapper (mouse click / WebMIDI note-on / fretboard click / mic solo)
     */
    handleUserInputNote(midi, isOnset = true, inputMeta = null) {
        let options = null;
        if (inputMeta && typeof inputMeta === "object") {
            options = { noteDetails: [{ midi, ...inputMeta }] };
            if (typeof inputMeta.source === "string" && inputMeta.source) {
                options.source = inputMeta.source;
            }
            if (Number.isFinite(Number(inputMeta.onsetDelayMs))) {
                options.onsetDelayMs = Number(inputMeta.onsetDelayMs);
            }
        }
        return this.handleUserInputNotes([midi], isOnset, options);
    }

    _resolveInputSource(options, inputMetaByMidi) {
        if (options && typeof options.source === "string" && options.source) {
            return options.source;
        }
        if (options && options.inputMeta && typeof options.inputMeta.source === "string" && options.inputMeta.source) {
            return options.inputMeta.source;
        }
        if (inputMetaByMidi && inputMetaByMidi.size > 0) {
            for (const d of inputMetaByMidi.values()) {
                if (d && typeof d.source === "string" && d.source) {
                    return d.source;
                }
            }
        }
        return "ui";
    }

    _resolveInputOnsetDelayMs(options, inputMetaByMidi) {
        if (options && options.onsetDelayMs !== undefined && Number.isFinite(Number(options.onsetDelayMs))) {
            return _clampNum(options.onsetDelayMs, 0, 160, 0);
        }
        if (options && options.inputMeta && options.inputMeta.onsetDelayMs !== undefined && Number.isFinite(Number(options.inputMeta.onsetDelayMs))) {
            return _clampNum(options.inputMeta.onsetDelayMs, 0, 160, 0);
        }
        if (inputMetaByMidi && inputMetaByMidi.size > 0) {
            let sum = 0;
            let count = 0;
            for (const d of inputMetaByMidi.values()) {
                if (d && d.onsetDelayMs !== undefined && Number.isFinite(Number(d.onsetDelayMs))) {
                    sum += _clampNum(d.onsetDelayMs, 0, 160, 0);
                    count++;
                }
            }
            if (count > 0) return sum / count;
        }
        return 0;
    }

    _buildInputPosMeta(midi, inputMetaByMidi) {
        const meta = inputMetaByMidi ? inputMetaByMidi.get(midi) : null;
        if (!meta) return null;
        const string = Number.isInteger(meta.string)
            ? meta.string
            : (Number.isInteger(meta.detectedString) ? meta.detectedString : null);
        const fret = Number.isInteger(meta.fret)
            ? meta.fret
            : (Number.isInteger(meta.detectedFret) ? meta.detectedFret : null);
        if (string === null || fret === null) return null;
        return { string, fret };
    }

    /**
     * Polyphonic Input Handler: Evaluates 1..N simultaneously detected MIDI notes
     * @param {number[]} midis - Array of MIDI pitches detected on this strike
     * @param {boolean} isOnset - True if new hammer attack
     * @param {Object|null} options - Optional { source?: "mic"|"midi"|"ui", onsetDelayMs?: number, noteDetails?: [{ midi, detectedString, detectedFret, onsetDelayMs, ... }] }
     */
    handleUserInputNotes(midis, isOnset = true, options = null) {
        if (!Array.isArray(midis) || midis.length === 0) return;

        let inputMetaByMidi = null;
        if (options && Array.isArray(options.noteDetails) && options.noteDetails.length > 0) {
            inputMetaByMidi = new Map();
            for (let i = 0; i < options.noteDetails.length; i++) {
                const d = options.noteDetails[i];
                if (d && Number.isFinite(d.midi)) {
                    inputMetaByMidi.set(Math.round(d.midi), d);
                }
            }
        }

        const inputSource = this._resolveInputSource(options, inputMetaByMidi);
        const onsetDelayMs = inputSource === "mic" ? this._resolveInputOnsetDelayMs(options, inputMetaByMidi) : 0;
        const isFrozenWait = this.mode === "wait" && (this.isWaiting || !this.isPlaying);
        const evalTime = isFrozenWait
            ? this.currentTime
            : this.getEvalTimeForSource(inputSource, onsetDelayMs);

        // Free-play preview when paused (and not actively waiting at a note), during empty count-in beats,
        // or when both hands are toggled off (Piano/Ukulele only — in Vocal mode Tanpura/Tabla never mute scoring!)
        const bothHandsDisabled = !this._isVocalMode() && !this.activeHands.left && !this.activeHands.right;
        const inPreRoll = this.evaluator.isInLeadIn(evalTime);
        const inPostTail = typeof this.evaluator.isPostSongTail === "function" && this.evaluator.isPostSongTail();
        if (bothHandsDisabled || (!this.isPlaying && !(this.mode === "wait" && !inPreRoll)) || inPreRoll || inPostTail) {
            if (this.keyboard && this.liveKeyboardHighlightsEnabled) {
                midis.forEach((midi) => {
                    const posMeta = this._buildInputPosMeta(midi, inputMetaByMidi);
                    this.keyboard.pressKey(midi, null, "playing", posMeta);
                    setTimeout(() => {
                        if (this.keyboard) {
                            this.keyboard.releaseKey(midi);
                            this.updateKeyboardTargetHighlights();
                        }
                    }, 220);
                });
            }
            return;
        }

        if (!isOnset) return;

        const batchResult = this.evaluator.evaluatePlayedNotes(midis, evalTime, inputMetaByMidi);
        if (batchResult && batchResult.results.length > 0) {
            if (this.evaluator.streak > this.maxStreak) {
                this.maxStreak = this.evaluator.streak;
            }
            const evaluatedMidis = new Set();
            batchResult.results.forEach((res) => {
                const midi = res.playedMidi;
                evaluatedMidis.add(midi);
                if (!this.keyboard || !this.liveKeyboardHighlightsEnabled) return;

                if (res.isCorrect) {
                    const hitQuality = res.quality || (res.note && res.note.hitQuality) || _normalizeHitQuality(res.status);
                    const qStyle = _resolveQualityFeedback(hitQuality);
                    const fStyle = res.note ? this._resolveNoteFingerStyle(res.note) : null;
                    const isStrumChordNote = Boolean(
                        res.note && (
                            res.note.playStyle === "strum" ||
                            (res.note.playStyle !== "melody" && res.note.playStyle !== "arpeggio" && (res.note.isChordNote || res.note.lane === "chords"))
                        )
                    );
                    const noteMeta = res.note ? {
                        string: Number.isInteger(res.note.string) ? res.note.string : undefined,
                        fret: Number.isInteger(res.note.fret) ? res.note.fret : undefined,
                        finger: Number.isInteger(res.note.finger) ? res.note.finger : (fStyle ? fStyle.finger : undefined),
                        fingerColor: res.note.fingerColor || (fStyle ? fStyle.primary : undefined),
                        chordSymbol: isStrumChordNote ? (res.note.chordSymbol || undefined) : undefined,
                        playStyle: res.note.playStyle || undefined,
                        isChordNote: Boolean(res.note.isChordNote),
                        strumDir: res.note.strumDir || undefined,
                        lane: res.note.lane || undefined,
                        swaraOffset: Number.isFinite(res.note.swaraOffset) ? res.note.swaraOffset : undefined
                    } : {};
                    const flashMeta = {
                        ...noteMeta,
                        quality: qStyle.quality,
                        lightColor: qStyle.light,
                        darkColor: qStyle.dark,
                        ...(fStyle ? { fingerLabel: fStyle.diagramLabel, fingerName: fStyle.name } : {})
                    };

                    if (typeof this.keyboard.flashHit === "function") {
                        this.keyboard.flashHit(midi, qStyle.quality, flashMeta);
                    } else {
                        this.keyboard.pressKey(midi, qStyle.primary, qStyle.quality, flashMeta);
                        setTimeout(() => {
                            if (this.keyboard) {
                                this.keyboard.releaseKey(midi);
                                this.updateKeyboardTargetHighlights();
                            }
                        }, 240);
                    }
                } else {
                    const wrongPos = Number.isInteger(res.playedString) && Number.isInteger(res.playedFret)
                        ? { string: res.playedString, fret: res.playedFret }
                        : this._buildInputPosMeta(midi, inputMetaByMidi);
                    if (typeof this.keyboard.flashWrong === "function") {
                        this.keyboard.flashWrong(midi, wrongPos);
                    } else {
                        this.keyboard.pressKey(midi, "#8B95A5", "wrong", {
                            ...(wrongPos || {}),
                            lightColor: "#A6B0BF",
                            darkColor: "#647082"
                        });
                        setTimeout(() => {
                            if (this.keyboard) {
                                this.keyboard.releaseKey(midi);
                                this.updateKeyboardTargetHighlights();
                            }
                        }, 210);
                    }
                }
            });

            // Any ignored notes on a toggled-off hand show a neutral press without accuracy colors
            if (this.keyboard && this.liveKeyboardHighlightsEnabled) {
                midis.forEach((midi) => {
                    if (!evaluatedMidis.has(midi)) {
                        const posMeta = this._buildInputPosMeta(midi, inputMetaByMidi);
                        this.keyboard.pressKey(midi, null, "playing", posMeta);
                        setTimeout(() => {
                            if (this.keyboard) this.keyboard.releaseKey(midi);
                        }, 200);
                    }
                });
            }

            if (this.mode === "wait" && batchResult.chordCompleted) {
                const wasWaiting = this.isWaiting;
                this.isWaiting = false;
                if (wasWaiting) {
                    if (this.onWaitStatusChange) {
                        this.onWaitStatusChange(false, null);
                    }
                    this._emitBackingStateChange();
                }
            }
        } else if (this.keyboard && this.liveKeyboardHighlightsEnabled) {
            midis.forEach((midi) => {
                const posMeta = this._buildInputPosMeta(midi, inputMetaByMidi);
                this.keyboard.pressKey(midi, null, "playing", posMeta);
                setTimeout(() => {
                    if (this.keyboard) this.keyboard.releaseKey(midi);
                }, 200);
            });
        }

        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();
    }

    /**
     * Continuous Vocal Pitch Frame Router:
     * Feeds live continuous pitch frames from VocalPitchDetector / PianoMicrophone into
     * VocalPitchRenderer (live pitch trace + mini tuner), VocalSwaraBoard (pitch needle + swara glow),
     * and NoteEvaluator.evaluateVocalFrame (Flow hold-coverage + Wait steady pitch-lock).
     */
    handleVocalPitchFrame(frame, deltaSec = null, inputMeta = null) {
        if (!frame || typeof frame !== "object") return null;

        const inputSource = (inputMeta && typeof inputMeta.source === "string" && inputMeta.source)
            || (typeof frame.source === "string" && frame.source)
            || "mic";
        const onsetDelayMs = inputSource === "mic"
            ? _clampNum(
                (inputMeta && inputMeta.onsetDelayMs !== undefined) ? inputMeta.onsetDelayMs : (frame.onsetDelayMs ?? 0),
                0,
                160,
                0
            )
            : 0;
        const isFrozenWait = this.mode === "wait" && (this.isWaiting || !this.isPlaying);
        const evalTime = isFrozenWait
            ? this.currentTime
            : this.getEvalTimeForSource(inputSource, onsetDelayMs);

        // 1. Forward live continuous pitch sample to renderer pitch ribbon (aligned to compensated singing time)
        if (this.renderer && typeof this.renderer.pushLivePitch === "function") {
            this.renderer.pushLivePitch(frame, evalTime);
        }

        // 2. Forward live swara/cents/ornament tuner payload to renderer & Swara board
        const tunerPayload = {
            active: true,
            isVoiced: frame.isVoiced !== undefined ? Boolean(frame.isVoiced) : (!frame.silence && !frame.unpitched),
            silence: Boolean(frame.silence),
            unpitched: Boolean(frame.unpitched),
            midi: Number.isFinite(frame.midi) ? Math.round(frame.midi) : (Number.isFinite(frame.dominantMidi) ? Math.round(frame.dominantMidi) : null),
            rawMidi: Number.isFinite(frame.rawMidi) ? frame.rawMidi : (Number.isFinite(frame.midiFloat) ? frame.midiFloat : null),
            centerMidi: Number.isFinite(frame.centerMidi) ? frame.centerMidi : (Number.isFinite(frame.midiFloat) ? frame.midiFloat : null),
            f0Hz: Number.isFinite(frame.centerFreq) ? frame.centerFreq : (Number.isFinite(frame.f0Hz) ? frame.f0Hz : (Number.isFinite(frame.frequency) ? frame.frequency : null)),
            instantFreq: Number.isFinite(frame.instantFreq) ? frame.instantFreq : (Number.isFinite(frame.rawF0Hz) ? frame.rawF0Hz : (Number.isFinite(frame.frequency) ? frame.frequency : null)),
            swara: frame.swara || frame.swaraName || frame.tunerNote?.swara || frame.tunerNote?.swaraName || null,
            swaraName: frame.swaraName || frame.swara || frame.tunerNote?.swaraName || frame.tunerNote?.swara || null,
            swaraSymbol: frame.swaraSymbol || frame.tunerNote?.swaraSymbol || null,
            swaraIndex: Number.isInteger(frame.swaraIndex) ? frame.swaraIndex : (Number.isInteger(frame.tunerNote?.swaraIndex) ? frame.tunerNote.swaraIndex : null),
            saptak: frame.saptak || frame.tunerNote?.saptak || null,
            saptakOffset: Number.isInteger(frame.saptakOffset) ? frame.saptakOffset : (Number.isInteger(frame.tunerNote?.saptakOffset) ? frame.tunerNote.saptakOffset : null),
            cents: Number.isFinite(frame.centsFromTarget)
                ? Math.round(frame.centsFromTarget)
                : (Number.isFinite(frame.centsOff) ? Math.round(frame.centsOff) : (Number.isFinite(frame.cents) ? Math.round(frame.cents) : 0)),
            centsOff: Number.isFinite(frame.centsFromTarget)
                ? frame.centsFromTarget
                : (Number.isFinite(frame.centsOff) ? frame.centsOff : (Number.isFinite(frame.cents) ? frame.cents : 0)),
            confidence: Number.isFinite(frame.voicingProb)
                ? frame.voicingProb
                : (Number.isFinite(frame.voicingConfidence) ? frame.voicingConfidence : (Number.isFinite(frame.confidence) ? frame.confidence : 0)),
            ornament: frame.ornament || "steady",
            noteName: frame.noteName || frame.tunerNote?.westernName || frame.tunerNote?.name || "--",
            shrutiName: frame.shrutiName || frame.tunerNote?.shrutiName || null,
            tonicSaMidi: Number.isFinite(frame.tonicSaMidi) ? frame.tonicSaMidi : this.vocalConfig.saMidi,
            tuningSystem: frame.tuningSystem || this.vocalConfig.tuning
        };
        this.setTunerState(tunerPayload);

        if (!this.song || !this._isVocalMode()) {
            return null;
        }

        const inPreRoll = this.evaluator.isInLeadIn(evalTime);
        if ((!this.isPlaying && !(this.mode === "wait" && !inPreRoll)) || inPreRoll) {
            if (!this.isPlaying) {
                this.renderCurrentFrame();
            }
            return {
                mode: this.mode,
                isVoiced: tunerPayload.isVoiced,
                inPreRoll,
                locked: false,
                chordCompleted: false,
                waitLockProgress: 0,
                results: []
            };
        }

        // 3. Evaluate continuous singing against active score swaras (at compensated mic evalTime)
        if (tunerPayload.isVoiced && this.tempoAssistMonitor && this.mode === "flow") {
            this.tempoAssistMonitor.recordUserAttempt();
        }
        const evalRes = this.evaluator.evaluateVocalFrame(frame, evalTime, deltaSec);
        if (evalRes) {
            if (this.evaluator.streak > this.maxStreak) {
                this.maxStreak = this.evaluator.streak;
            }
            if (this.keyboard && this.liveKeyboardHighlightsEnabled && typeof this.keyboard.flashHit === "function" && Array.isArray(evalRes.results)) {
                for (let i = 0; i < evalRes.results.length; i++) {
                    const r = evalRes.results[i];
                    if (r && r.isCorrect && Number.isFinite(r.playedMidi)) {
                        const q = r.quality || (r.note && r.note.hitQuality) || _normalizeHitQuality(r.status);
                        this.keyboard.flashHit(r.playedMidi, q, {
                            swaraOffset: r.note && Number.isFinite(r.note.swaraOffset) ? r.note.swaraOffset : undefined
                        });
                    }
                }
            }
            if (this.mode === "wait" && evalRes.chordCompleted) {
                const wasWaiting = this.isWaiting;
                this.isWaiting = false;
                if (wasWaiting && this.onWaitStatusChange) {
                    this.onWaitStatusChange(false, null);
                }
            }
        }

        this.updateKeyboardTargetHighlights();
        if (this.isWaiting || !this.isPlaying) {
            this.renderCurrentFrame();
        }
        return evalRes;
    }

    _resolveFeedbackStaff(pitch, note = null) {
        if (this.activeHands.right && !this.activeHands.left) return true;
        if (this.activeHands.left && !this.activeHands.right) return false;
        if (note) {
            return NoteEvaluator.getNoteHand(note) === "right";
        }
        return pitch >= 60;
    }

    handleHit(note, status, color, delta, qualityArg = null) {
        if (this.evaluator && this.evaluator.streak > this.maxStreak) {
            this.maxStreak = this.evaluator.streak;
        }
        if (!this._isVocalMode() && !this.activeHands.left && !this.activeHands.right) return;
        const pitch = note ? note.pitch : 60;
        const resolvedQuality = _normalizeHitQuality(
            qualityArg || (note && note.hitQuality) || status
        );
        const qStyle = _resolveQualityFeedback(resolvedQuality);

        if (typeof this.onEvaluatorEvent === "function") {
            this.onEvaluatorEvent({
                kind: "hit",
                status: status || qStyle.status,
                quality: qStyle.quality,
                judgment: qStyle.quality,
                playedMidi: pitch,
                noteIndex: note && Number.isInteger(note.index) ? note.index : null,
                notePitch: note ? note.pitch : null,
                noteTime: note && typeof note.time === "number" ? note.time : null,
                deltaMs: typeof delta === "number" ? Math.round(delta * 1000) : 0,
                timingDeltaSec: typeof delta === "number" ? delta : 0,
                string: note && Number.isInteger(note.string) ? note.string : null,
                fret: note && Number.isInteger(note.fret) ? note.fret : null,
                swaraOffset: note && Number.isFinite(note.swaraOffset) ? note.swaraOffset : null,
                swaraName: note ? (note.swaraName || note.sargam || note.swaraCode || null) : null,
                songTimeSec: this.currentTime
            });
        }
        if (this.tempoAssistMonitor && this.mode === "flow") {
            this.tempoAssistMonitor.recordUserAttempt();
            this.tempoAssistMonitor.recordHit({
                songTime: note && typeof note.time === "number" ? note.time : this.currentTime,
                chordGroupId: note && note.chordGroupId ? String(note.chordGroupId) : null,
                baseBpm: (this.song && this.song.bpm) ? this.song.bpm : (this.baseBpm || 100),
                tempoMultiplier: this.tempoMultiplier,
                songKey: this.getCurrentSongAssistKey(),
                mode: this.mode
            });
        }
        if (this.timingDriftMonitor && this.mode === "flow" && typeof delta === "number" && Number.isFinite(delta)) {
            const isStrum = Boolean(
                note && (
                    note.playStyle === "strum" ||
                    note.chordGroupId ||
                    (note.playStyle !== "melody" && note.playStyle !== "arpeggio" && (note.isChordNote || note.lane === "chords"))
                )
            );
            this.timingDriftMonitor.recordHit({
                expectedTime: note && typeof note.time === "number" ? note.time : null,
                timingDeltaSec: delta,
                mode: this.mode,
                chordGroupId: note && note.chordGroupId ? String(note.chordGroupId) : null,
                isStrum,
                instrument: this.instrument,
                quality: qStyle.quality,
                tempoMultiplier: this.tempoMultiplier
            });
        }
        if (!this.renderer) return;
        const isTreble = this._resolveFeedbackStaff(pitch, note);
        const hand = note ? NoteEvaluator.getNoteHand(note) : (isTreble ? "right" : "left");

        if (note && typeof this.renderer.triggerHitEffect === "function") {
            this.renderer.triggerHitEffect(note, qStyle.quality, qStyle.label, {
                isTreble,
                hand,
                delta,
                color: color || qStyle.primary
            });
        } else if (typeof this.renderer.addHitFeedback === "function") {
            this.renderer.addHitFeedback(qStyle.label, color || qStyle.primary, isTreble, {
                kind: qStyle.quality,
                quality: qStyle.quality,
                note,
                pitch,
                string: note && Number.isInteger(note.string) ? note.string : null,
                swaraOffset: note && Number.isFinite(note.swaraOffset) ? note.swaraOffset : null,
                hand,
                delta
            });
        }
    }

    handleMiss(pitch, status, color, note = null, extraMeta = null) {
        if (!this._isVocalMode() && !this.activeHands.left && !this.activeHands.right) return;
        const isUnplayedPass = note !== null && (note.state === "wrong" || note.status === "missed");
        const resolvedQuality = isUnplayedPass ? "missed" : "wrong";
        const qStyle = _resolveQualityFeedback(resolvedQuality);
        const resolvedString = note && Number.isInteger(note.string)
            ? note.string
            : (extraMeta && Number.isInteger(extraMeta.string) ? extraMeta.string : null);
        const resolvedFret = note && Number.isInteger(note.fret)
            ? note.fret
            : (extraMeta && Number.isInteger(extraMeta.fret) ? extraMeta.fret : null);
        if (typeof this.onEvaluatorEvent === "function") {
            this.onEvaluatorEvent({
                kind: resolvedQuality,
                status: status || qStyle.status,
                quality: resolvedQuality,
                judgment: resolvedQuality,
                playedMidi: pitch,
                noteIndex: note && Number.isInteger(note.index) ? note.index : null,
                notePitch: note ? note.pitch : null,
                noteTime: note && typeof note.time === "number" ? note.time : null,
                deltaMs: null,
                string: resolvedString,
                fret: resolvedFret,
                swaraOffset: note && Number.isFinite(note.swaraOffset) ? note.swaraOffset : null,
                songTimeSec: this.currentTime
            });
        }
        if (this.tempoAssistMonitor && this.mode === "flow") {
            if (note === null) {
                this.tempoAssistMonitor.recordUserAttempt();
            } else if (isUnplayedPass) {
                const assistRes = this.tempoAssistMonitor.recordMiss({
                    songTime: typeof note.time === "number" ? note.time : this.currentTime,
                    chordGroupId: note.chordGroupId ? String(note.chordGroupId) : null,
                    baseBpm: (this.song && this.song.bpm) ? this.song.bpm : (this.baseBpm || 100),
                    tempoMultiplier: this.tempoMultiplier,
                    songKey: this.getCurrentSongAssistKey(),
                    mode: this.mode
                });
                if (assistRes && assistRes.triggered && assistRes.alert && typeof this.onTempoAssistAlert === "function") {
                    try {
                        this.onTempoAssistAlert(assistRes.alert);
                    } catch (_) {}
                }
            }
        }
        if (!this.renderer || typeof this.renderer.addHitFeedback !== "function") return;
        const isTreble = this._resolveFeedbackStaff(pitch, note);
        const hand = note ? NoteEvaluator.getNoteHand(note) : (isTreble ? "right" : "left");
        this.renderer.addHitFeedback(status || qStyle.status, color || qStyle.primary, isTreble, {
            kind: resolvedQuality,
            quality: resolvedQuality,
            note,
            pitch,
            string: resolvedString,
            swaraOffset: note && Number.isFinite(note.swaraOffset) ? note.swaraOffset : null,
            hand
        });
    }

    handleScoreUpdate(score, streak, mult) {
        if (streak > this.maxStreak) {
            this.maxStreak = streak;
        }
        if (this.onScoreChange) {
            this.onScoreChange(score, streak, mult);
        }
    }

    handleWaitTarget(target) {
        if (!target || !this.keyboard) return;
        if (this.mode === "wait") {
            this.updateKeyboardTargetHighlights();
        }
    }

    _resolveFingerStyleForMidi(midi) {
        if (!this.evaluator || !Array.isArray(this.evaluator.notes) || this.evaluator.notes.length === 0) {
            return null;
        }
        let bestNote = null;
        let bestDist = Infinity;
        for (const n of this.evaluator.notes) {
            if (n.pitch !== midi || !this.evaluator.isNoteHandEnabled(n)) continue;
            const d = Math.abs(n.time - this.currentTime);
            if (d < bestDist) {
                bestDist = d;
                bestNote = n;
            }
        }
        if (bestNote && bestDist <= 2.5) {
            return this._resolveNoteFingerStyle(bestNote);
        }
        return null;
    }

    _highlightTargetNoteOnKeyboard(note) {
        if (!this.keyboard || !this.liveKeyboardHighlightsEnabled || !note || this.keyboard.activeKeys.has(note.pitch)) return;
        const style = this._resolveNoteFingerStyle(note);
        const isStrumChordNote = Boolean(
            note.playStyle === "strum" ||
            (note.playStyle !== "melody" && note.playStyle !== "arpeggio" && (note.isChordNote || note.lane === "chords"))
        );
        this.keyboard.pressKey(note.pitch, style.primary, "preview", {
            lightColor: style.light,
            darkColor: style.dark,
            finger: style.finger,
            fingerLabel: style.diagramLabel,
            fingerName: style.name,
            fingerColor: note.fingerColor || style.primary,
            hand: NoteEvaluator.getNoteHand(note),
            string: Number.isInteger(note.string) ? note.string : undefined,
            fret: Number.isInteger(note.fret) ? note.fret : undefined,
            chordSymbol: isStrumChordNote ? (note.chordSymbol || undefined) : undefined,
            playStyle: note.playStyle || undefined,
            isChordNote: Boolean(note.isChordNote),
            strumDir: note.strumDir || undefined,
            lane: note.lane || undefined
        });
    }

    updateKeyboardTargetHighlights() {
        if (!this.keyboard || !this.evaluator || !this.evaluator.notes) return;

        const supportsTargetNotes = typeof this.keyboard.setTargetNotes === "function";

        // When paused with an active Chord How-To popover preview, keep that chord lit on the fretboard dock
        if (
            !this.isPlaying &&
            supportsTargetNotes &&
            Array.isArray(this._chordPreviewNotes) &&
            this._chordPreviewNotes.length > 0
        ) {
            this.keyboard.setTargetNotes(this._chordPreviewNotes);
            return;
        }

        if (!this.liveKeyboardHighlightsEnabled) {
            return;
        }

        for (const [midi, state] of this.keyboard.activeKeys.entries()) {
            if (state.status === "preview") {
                this.keyboard.releaseKey(midi);
            }
        }

        if (!this._isVocalMode() && !this.activeHands.left && !this.activeHands.right) {
            if (supportsTargetNotes) {
                this.keyboard.setTargetNotes([]);
            }
            return;
        }

        const targetNotes = [];

        // During empty count-in beats before the active hand's entrance, preview the opening active note/chord
        // in each note's exact Finger Color so the player can position their fingers.
        const activeFirstTime = this._getActiveFirstNoteTime();
        if (this.currentTime < activeFirstTime) {
            this.evaluator.notes.forEach((n) => {
                if (
                    n.state === "pending" &&
                    this.evaluator.isNoteHandEnabled(n) &&
                    Math.abs(n.time - activeFirstTime) <= 0.055
                ) {
                    targetNotes.push(n);
                }
            });
        } else if (this.mode === "wait" && this.evaluator.currentWaitChord && this.evaluator.currentWaitChord.length > 0) {
            this.evaluator.currentWaitChord.forEach((n) => {
                if (n.state === "pending" && this.evaluator.isNoteHandEnabled(n)) {
                    targetNotes.push(n);
                }
            });
        } else {
            this.evaluator.notes.forEach((n) => {
                if (
                    this.evaluator.isNoteHandEnabled(n) &&
                    this.currentTime >= n.time - 0.10 &&
                    this.currentTime <= n.time + (n.duration || 0.35)
                ) {
                    if (this.isPlaying || n.state === "pending") {
                        targetNotes.push(n);
                    }
                }
            });

            // For fretted instruments (Ukulele & Guitar) with both lanes active on Arranged Songs
            // (where chord sustain stays unclamped for Chords-Only), stop highlighting an older
            // strum chord once a newer active onset has arrived at the playhead.
            if (this._isFrettedMode() && targetNotes.length > 1) {
                let latestOnsetTime = -Infinity;
                for (let i = 0; i < targetNotes.length; i++) {
                    if (targetNotes[i].time > latestOnsetTime) {
                        latestOnsetTime = targetNotes[i].time;
                    }
                }
                const isStrumNote = (n) => (
                    n.playStyle === "strum" ||
                    (n.playStyle !== "arpeggio" && n.playStyle !== "melody" && Boolean(n.isChordNote || n.lane === "chords"))
                );
                let writeIdx = 0;
                for (let i = 0; i < targetNotes.length; i++) {
                    const n = targetNotes[i];
                    if (isStrumNote(n) && latestOnsetTime - n.time > 0.055) {
                        continue;
                    }
                    targetNotes[writeIdx++] = n;
                }
                targetNotes.length = writeIdx;
            }

            // For fretboard views, smoothly preview the next upcoming onset group when between notes/strums
            if (supportsTargetNotes && targetNotes.length === 0) {
                const nextPending = this.evaluator.notes.find(
                    (n) => n.state === "pending" && this.evaluator.isNoteHandEnabled(n) && n.time >= this.currentTime - 0.05
                );
                if (nextPending) {
                    this.evaluator.notes.forEach((n) => {
                        if (
                            n.state === "pending" &&
                            this.evaluator.isNoteHandEnabled(n) &&
                            Math.abs(n.time - nextPending.time) <= 0.055
                        ) {
                            targetNotes.push(n);
                        }
                    });
                }
            }
        }

        if (supportsTargetNotes) {
            this.keyboard.setTargetNotes(targetNotes);
        } else {
            for (let i = 0; i < targetNotes.length; i++) {
                this._highlightTargetNoteOnKeyboard(targetNotes[i]);
            }
        }
    }

    /**
     * Deterministic single-frame timeline advance (used by `gameLoop` and headless simulation tests).
     */
    step(deltaSec) {
        if (!this.isPlaying || !this.song) return;

        const safeDelta = Math.max(0, deltaSec);
        const prevWaiting = this.isWaiting;

        if (this.mode === "wait") {
            const shouldWait = this.evaluator.shouldWaitAtTime(this.currentTime);
            if (shouldWait) {
                this.isWaiting = true;
                if (this.evaluator.currentWaitNote) {
                    this.currentTime = this.evaluator.currentWaitNote.time;
                }
            } else {
                this.isWaiting = false;
                const nextTime = this.currentTime + safeDelta * this.tempoMultiplier;
                const willWait = this.evaluator.shouldWaitAtTime(nextTime);
                if (willWait && this.evaluator.currentWaitNote) {
                    this.isWaiting = true;
                    this.currentTime = this.evaluator.currentWaitNote.time;
                } else {
                    this.currentTime = nextTime;
                }
            }
        } else {
            this.isWaiting = false;
            const safeMult = Math.max(0.25, Math.min(2.0, this.tempoMultiplier || 1.0));
            let nextTime = this.currentTime + safeDelta * safeMult;

            // Audio-Master Flow Clock: gently phase-lock visual playhead to hardware AudioContext stem clock
            // ONLY when stemPlayer confirms an audio source is actively advancing (`isStemActivelyPlaying()`),
            // never pinning `currentTime` to 0 if a stem hasn't started yet or stalled!
            const stemActivelyPlaying = Boolean(
                this.backingTrack &&
                (typeof this.backingTrack.isStemActivelyPlaying !== "function" ||
                    this.backingTrack.isStemActivelyPlaying())
            );
            if (
                this.currentTime >= 0 &&
                this.backingAudioEnabled &&
                stemActivelyPlaying &&
                this.backingTrack &&
                typeof this.backingTrack.getAudioSongTimeSec === "function"
            ) {
                const audioSongTime = this.backingTrack.getAudioSongTimeSec();
                if (typeof audioSongTime === "number" && Number.isFinite(audioSongTime) && audioSongTime >= 0) {
                    const avOffsetScore = this.getEffectiveAudioVisualOffsetSec() * safeMult;
                    const targetVisualTime = Math.max(0, audioSongTime - avOffsetScore);
                    // Guard against pinning currentTime at 0 on the very first frame
                    if (targetVisualTime > 1e-4 || this.currentTime > 1e-4) {
                        const err = targetVisualTime - nextTime;
                        if (Math.abs(err) <= 0.05) {
                            nextTime = targetVisualTime;
                        } else if (Math.abs(err) <= 0.45) {
                            nextTime = nextTime + err * 0.35;
                        }
                        if (nextTime < this.currentTime) {
                            nextTime = this.currentTime;
                        }
                    }
                }
            }

            this.currentTime = nextTime;
            // Flow-mode miss clock guard: prevent premature "missed" expiry while mic audio is still in flight
            const evalTimeNoStrum = this.getEvalTimeForSource("mic", 0);
            const missEvalTime = this._isMicMissGuardActive()
                ? Math.min(this.currentTime, evalTimeNoStrum)
                : this.currentTime;
            this.evaluator.checkMissedNotes(missEvalTime);
        }

        if (this.isWaiting !== prevWaiting) {
            if (this.onWaitStatusChange) {
                this.onWaitStatusChange(this.isWaiting, this.evaluator.currentWaitChord || []);
            }
            this._emitBackingStateChange();
        }

        this._updateActiveLyrics(false);
        this.processAudioAndEvents();

        // Check end-of-song completion once playhead clears the final active note + 0.45s tail (+ mic flight lag)
        const evalTimeForEnd = this.getEvalTimeForSource("mic", 0);
        const missLagScore = (this.mode !== "wait" && this._isMicMissGuardActive())
            ? Math.max(0, this.currentTime - evalTimeForEnd)
            : 0;
        const completionTime = this._getLastActiveNoteEnd() + 0.45 + missLagScore;
        if (
            !this.isWaiting &&
            !this._songCompletedFired &&
            this.evaluator.notes.length > 0 &&
            this.currentTime >= completionTime
        ) {
            if (this.mode !== "wait") {
                this.evaluator.checkMissedNotes(this.currentTime);
            }
            this._songCompletedFired = true;
            this.currentTime = Math.min(this.currentTime, this.songDuration);
            this.pause();

            if (this.onTimeUpdate) {
                this.onTimeUpdate(this.currentTime, this.songDuration);
            }
            if (typeof this.onSongComplete === "function") {
                this.onSongComplete(this.getPerformanceSummary());
            }
            return;
        }

        if (this.currentTime >= this.songDuration) {
            this.pause();
            return;
        }

        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();

        if (this.onTimeUpdate) {
            this.onTimeUpdate(this.currentTime, this.songDuration);
        }
    }

    gameLoop() {
        if (!this.isPlaying) return;

        const now = _nowMs();
        const deltaSec = Math.min(0.12, Math.max(0, (now - this.lastFrameTime) / 1000.0));
        this.lastFrameTime = now;

        this.step(deltaSec);

        if (this.isPlaying) {
            this.animFrameId = _requestFrame(() => this.gameLoop());
        }
    }

    /**
     * Dispatches Play-Along guide notes for Piano, Ukulele, or Vocal.
     * In Vocal mode, invokes VocalSynthesizer.playNote with exact Just Intonation / 12-TET frequency.
     * In Ukulele mode, simultaneous chord notes (`chordGroupId` or onset within 15ms) are batched into
     * an authentic arpeggiated `synth.playStrum()` call; single notes pass `{ string, fret }`.
     */
    _playGuideNotesBatch(notesToPlay, isWaitPreview = false, startTimeByNote = null) {
        if (!Array.isArray(notesToPlay) || notesToPlay.length === 0 || !this.synth) return;

        const resolveStartTime = (note) => {
            if (!startTimeByNote || !note) return null;
            const t = startTimeByNote.get(note);
            return (typeof t === "number" && Number.isFinite(t)) ? t : null;
        };

        if (this._isVocalMode()) {
            if (typeof this.synth.playNote !== "function") return;
            for (let i = 0; i < notesToPlay.length; i++) {
                const note = notesToPlay[i];
                const freqHz = this.evaluator && typeof this.evaluator._resolveVocalNoteTargetFreq === "function"
                    ? this.evaluator._resolveVocalNoteTargetFreq(note)
                    : (Number.isFinite(note.targetFreqHz) ? note.targetFreqHz : 440 * Math.pow(2, (note.pitch - 69) / 12));
                let meendFromFreqHz = null;
                const fromOff = Number.isFinite(note.glideFromOffset)
                    ? note.glideFromOffset
                    : (Number.isFinite(note.meendFromOffset) ? note.meendFromOffset : null);
                if (note.ornament === "meend" && fromOff !== null && this.evaluator) {
                    meendFromFreqHz = this.evaluator._resolveVocalNoteTargetFreq({
                        swaraOffset: fromOff,
                        pitch: this.vocalConfig.saMidi + fromOff
                    });
                }
                const dur = isWaitPreview
                    ? Math.min(0.95, Math.max(0.55, Number.isFinite(note.duration) ? note.duration : 0.7))
                    : Math.max(0.14, Number.isFinite(note.duration) ? note.duration : 0.5);
                const startTime = resolveStartTime(note);
                const vocalOpts = {
                    freqHz,
                    targetFreqHz: freqHz,
                    swaraOffset: Number.isFinite(note.swaraOffset) ? note.swaraOffset : (note.pitch - this.vocalConfig.saMidi),
                    swaraIndex: Number.isInteger(note.swaraIndex) ? note.swaraIndex : undefined,
                    swaraName: note.swaraName || note.sargam || note.swaraCode || undefined,
                    ornament: note.ornament || null,
                    meendFromFreqHz,
                    isWaitPreview
                };
                if (startTime !== null) vocalOpts.startTime = startTime;
                this.synth.playNote(note.pitch, dur, 0.85, vocalOpts);
            }
            return;
        }

        if (!this._isFrettedMode()) {
            if (typeof this.synth.playNote !== "function") return;
            for (let i = 0; i < notesToPlay.length; i++) {
                const note = notesToPlay[i];
                const startTime = resolveStartTime(note);
                if (startTime !== null) {
                    this.synth.playNote(note.pitch, isWaitPreview ? 0.6 : note.duration, 0.85, startTime);
                } else {
                    this.synth.playNote(note.pitch, isWaitPreview ? 0.6 : note.duration, 0.85);
                }
            }
            return;
        }

        // Group simultaneous fretted-instrument chord strum notes (Ukulele & Guitar).
        // Explicit `playStyle === "arpeggio"` or `"melody"` notes (e.g. Travis-picking pinches or melody)
        // stay individual plucked notes via `playNote()` and are NEVER merged into a chord strum brush.
        const groups = [];
        const byGroupId = new Map();

        for (let i = 0; i < notesToPlay.length; i++) {
            const note = notesToPlay[i];
            const isExplicitNonStrum = note.playStyle === "arpeggio" || note.playStyle === "melody";
            if (isExplicitNonStrum) {
                groups.push({ isStrum: false, notes: [note] });
                continue;
            }
            if (note.chordGroupId) {
                let grp = byGroupId.get(note.chordGroupId);
                if (!grp) {
                    grp = { isStrum: true, notes: [] };
                    byGroupId.set(note.chordGroupId, grp);
                    groups.push(grp);
                }
                grp.notes.push(note);
            } else {
                const isStrumCand = note.playStyle === "strum" || Boolean(note.isChordNote || note.lane === "chords");
                const matchGrp = isStrumCand
                    ? groups.find(
                        (g) => g.isStrum && g.notes.length > 0 && !g.notes[0].chordGroupId && Math.abs(g.notes[0].time - note.time) <= 0.015
                    )
                    : null;
                if (matchGrp) {
                    matchGrp.notes.push(note);
                } else {
                    groups.push({ isStrum: isStrumCand, notes: [note] });
                }
            }
        }

        const hasStrum = typeof this.synth.playStrum === "function";
        const hasNote = typeof this.synth.playNote === "function";

        // Track multi-string strum pitches in this batch so simultaneous exact-pitch melody/arpeggio
        // notes (e.g. Arranged Repertoire Songs with both lanes ON) are not double-triggered.
        const multiStrumGroups = [];
        for (let g = 0; g < groups.length; g++) {
            const grpObj = groups[g];
            if (grpObj.isStrum && grpObj.notes.length > 1) {
                const pitches = new Set();
                let minT = Infinity;
                for (let j = 0; j < grpObj.notes.length; j++) {
                    pitches.add(grpObj.notes[j].pitch);
                    if (grpObj.notes[j].time < minT) minT = grpObj.notes[j].time;
                }
                multiStrumGroups.push({ time: minT, pitches });
            }
        }

        for (let g = 0; g < groups.length; g++) {
            const grpObj = groups[g];
            const grp = grpObj.notes;
            if (grpObj.isStrum && grp.length > 1 && hasStrum) {
                let maxDur = isWaitPreview ? 0.65 : 0.45;
                let strumDir = "down";
                let groupStartTime = null;
                for (let j = 0; j < grp.length; j++) {
                    if (!isWaitPreview && typeof grp[j].duration === "number" && grp[j].duration > maxDur) {
                        maxDur = grp[j].duration;
                    }
                    const noteDir = grp[j].strumDirection || grp[j].strumDir;
                    if (noteDir === "up" || noteDir === "down") {
                        strumDir = noteDir;
                    }
                    const st = resolveStartTime(grp[j]);
                    if (st !== null && (groupStartTime === null || st < groupStartTime)) {
                        groupStartTime = st;
                    }
                }
                const strumOpts = { velocity: 0.85, strumDirection: strumDir };
                if (groupStartTime !== null) strumOpts.startTime = groupStartTime;
                this.synth.playStrum(grp, maxDur, strumDir, strumOpts);
            } else if (hasNote) {
                for (let j = 0; j < grp.length; j++) {
                    const note = grp[j];
                    if (
                        !grpObj.isStrum &&
                        multiStrumGroups.length > 0 &&
                        multiStrumGroups.some(
                            (sg) => Math.abs(sg.time - note.time) <= 0.055 && sg.pitches.has(note.pitch)
                        )
                    ) {
                        continue;
                    }
                    const dur = isWaitPreview ? 0.6 : note.duration;
                    const startTime = resolveStartTime(note);
                    const noteOpts = {
                        string: Number.isInteger(note.string) ? note.string : undefined,
                        fret: Number.isInteger(note.fret) ? note.fret : undefined
                    };
                    if (startTime !== null) noteOpts.startTime = startTime;
                    this.synth.playNote(note.pitch, dur, 0.85, noteOpts);
                }
            }
        }
    }

    /* ======================================================================
       Paused Strum Brick Hit-Testing, Chord How-To Guide & Directional Audition
       ====================================================================== */

    hitTestStrumBrick(canvasX, canvasY) {
        if (!this.renderer || typeof this.renderer.hitTestStrumBrick !== "function") {
            return null;
        }
        return this.renderer.hitTestStrumBrick(canvasX, canvasY);
    }

    getVisibleStrumBricks() {
        if (!this.renderer || typeof this.renderer.getVisibleStrumBricks !== "function") {
            return [];
        }
        return this.renderer.getVisibleStrumBricks();
    }

    setHoveredBrickId(chordGroupId) {
        if (!this.renderer || typeof this.renderer.setHoveredBrickId !== "function") {
            return false;
        }
        const changed = this.renderer.setHoveredBrickId(chordGroupId);
        if (changed) {
            this.renderCurrentFrame();
        }
        return changed;
    }

    setPinnedBrickId(chordGroupId) {
        if (!this.renderer || typeof this.renderer.setPinnedBrickId !== "function") {
            return false;
        }
        const changed = this.renderer.setPinnedBrickId(chordGroupId);
        if (changed) {
            this.renderCurrentFrame();
        }
        return changed;
    }

    setHighlightedBrick(chordGroupId, options = null) {
        if (!this.renderer || typeof this.renderer.setHighlightedBrick !== "function") {
            return false;
        }
        const changed = this.renderer.setHighlightedBrick(chordGroupId, options);
        if (changed) {
            this.renderCurrentFrame();
        }
        return changed;
    }

    getChordGuideInfo(chordSymbol, notes = null, strumDirection = "down") {
        let dir = strumDirection;
        if (dir !== "up" && dir !== "down") {
            const fromNote = Array.isArray(notes)
                ? notes.find((n) => n && (n.strumDirection || n.strumDir))
                : null;
            dir = (fromNote && (fromNote.strumDirection || fromNote.strumDir) === "up") ? "up" : "down";
        }

        let guide = null;
        if (this._isUkuleleMode()) {
            guide = getUkuleleChordGuide(chordSymbol, dir, notes);
        } else if (this._isGuitarMode()) {
            guide = getGuitarChordGuide(chordSymbol, dir, notes);
        }
        if (!guide) return null;

        return {
            ...guide,
            strumPattern: (this.song && this.song.strumPattern) ? this.song.strumPattern : null
        };
    }

    previewChordOnFretboard(notesOrSymbol, strumDirection = "down") {
        let previewNotes = null;
        if (Array.isArray(notesOrSymbol) && notesOrSymbol.length > 0) {
            previewNotes = notesOrSymbol;
        } else if (notesOrSymbol && typeof notesOrSymbol === "object" && Array.isArray(notesOrSymbol.notes)) {
            previewNotes = notesOrSymbol.notes;
        } else if (typeof notesOrSymbol === "string" && notesOrSymbol.trim()) {
            const info = this.getChordGuideInfo(notesOrSymbol, null, strumDirection);
            previewNotes = info ? info.notes : null;
        }

        if (!previewNotes || previewNotes.length === 0) {
            this.clearChordPreviewOnFretboard();
            return false;
        }

        this._chordPreviewNotes = previewNotes;
        if (this.keyboard && typeof this.keyboard.setTargetNotes === "function") {
            this.keyboard.setTargetNotes(previewNotes);
        }
        return true;
    }

    clearChordPreviewOnFretboard() {
        this._chordPreviewNotes = null;
        if (!this.liveKeyboardHighlightsEnabled && this.keyboard) {
            if (typeof this.keyboard.clearTargetHighlights === "function") {
                this.keyboard.clearTargetHighlights();
            } else if (typeof this.keyboard.setTargetNotes === "function") {
                this.keyboard.setTargetNotes([]);
            }
            return;
        }
        this.updateKeyboardTargetHighlights();
    }

    /**
     * Auditions a chord strum in its exact down/up direction (used by the paused Chord How-To Popover).
     * Resumes Web Audio, remains audible even when Play-Along guide is muted (via `ignoreMute: true`),
     * and never modifies `referenceAudioEnabled` or `synth.muted`.
     */
    auditionChordStrum(notesOrSymbol, strumDirection = "down", options = {}) {
        if (!this.synth) return { played: false, reason: "no_synth" };

        let resolvedDir = strumDirection;
        let playableNotes = null;

        if (Array.isArray(notesOrSymbol) && notesOrSymbol.length > 0) {
            playableNotes = notesOrSymbol;
            if (resolvedDir !== "up" && resolvedDir !== "down") {
                const firstDir = playableNotes.find((n) => n && (n.strumDirection || n.strumDir));
                resolvedDir = firstDir ? (firstDir.strumDirection || firstDir.strumDir) : "down";
            }
        } else if (notesOrSymbol && typeof notesOrSymbol === "object") {
            if (resolvedDir !== "up" && resolvedDir !== "down") {
                resolvedDir = notesOrSymbol.strumDirection || notesOrSymbol.strumDir || "down";
            }
            if (Array.isArray(notesOrSymbol.notes) && notesOrSymbol.notes.length > 0) {
                playableNotes = notesOrSymbol.notes;
            } else if (typeof notesOrSymbol.chordSymbol === "string") {
                const info = this.getChordGuideInfo(notesOrSymbol.chordSymbol, null, resolvedDir);
                playableNotes = info ? info.notes : null;
            }
        } else if (typeof notesOrSymbol === "string" && notesOrSymbol.trim()) {
            const info = this.getChordGuideInfo(notesOrSymbol, null, resolvedDir === "up" ? "up" : "down");
            playableNotes = info ? info.notes : null;
        }

        const dir = resolvedDir === "up" ? "up" : "down";
        if (!Array.isArray(playableNotes) || playableNotes.length === 0) {
            return { played: false, reason: "no_notes" };
        }

        if (typeof this.synth.init === "function") this.synth.init();
        if (typeof this.synth.resume === "function") this.synth.resume();

        const dur = (typeof options.duration === "number" && Number.isFinite(options.duration))
            ? Math.max(0.25, options.duration)
            : (this._isGuitarMode() ? 1.05 : 0.85);
        const velocity = (typeof options.velocity === "number" && Number.isFinite(options.velocity))
            ? options.velocity
            : 0.84;

        if (typeof this.synth.playStrum === "function") {
            this.synth.playStrum(playableNotes, dur, dir, {
                velocity,
                strumDirection: dir,
                ignoreMute: true,
                staggerSec: typeof options.staggerSec === "number" ? options.staggerSec : undefined
            });
        } else if (typeof this.synth.playNote === "function") {
            const now = (this.synth.ctx && typeof this.synth.ctx.currentTime === "number")
                ? this.synth.ctx.currentTime
                : 0;
            const stagger = dir === "up" ? 0.011 : 0.015;
            for (let i = 0; i < playableNotes.length; i++) {
                const n = playableNotes[i];
                const pitch = typeof n === "number" ? n : n.pitch;
                this.synth.playNote(pitch, dur, velocity, {
                    startTime: now + i * stagger,
                    string: typeof n === "object" && Number.isInteger(n.string) ? n.string : undefined,
                    fret: typeof n === "object" && Number.isInteger(n.fret) ? n.fret : undefined,
                    ignoreMute: true
                });
            }
        }

        if (options.highlightFretboard !== false && !this.isPlaying) {
            this.previewChordOnFretboard(playableNotes, dir);
        }

        return {
            played: true,
            instrument: this.instrument,
            strumDirection: dir,
            noteCount: playableNotes.length
        };
    }

    processAudioAndEvents() {
        if (!this.song) return;

        // `currentTime` stays the visual/perceived song time; `audioScheduleTime` leads by
        // `getEffectiveAudioVisualOffsetSec() * tempoMultiplier` (clamped to `waitBarrierTime` in Wait mode)
        // so Metronome, BackingTrackEngine, and Play-Along Guide Synths stay 0ms phase-locked!
        const baseBpm = this.song.bpm || this.baseBpm || 100;
        const secondsPerBeat = 60 / baseBpm;
        const sched = this._getClampedAudioScheduleTime();
        const {
            safeMult,
            lookaheadScore,
            waitBarrierTime,
            audioScheduleTime,
            backingAudioTime
        } = sched;
        const currentBeat = Math.floor((audioScheduleTime / secondsPerBeat) + 1e-6);
        const minBeat = -(this.leadInBeats || 0);

        // 1. Headphone Song Background Accompaniment (ALWAYS plays when isPlaying && !isWaiting && backingAudioEnabled,
        //    completely independent of whether Play-Along guide notes are ON or OFF!)
        if (this.backingTrack) {
            if (this.isPlaying && !this.isWaiting && this.backingAudioEnabled) {
                if (!this.backingTrack.ctx && this.synth) {
                    if (!this.synth.ctx && typeof this.synth.init === "function") {
                        this.synth.init();
                    }
                    if (this.synth.ctx) {
                        this.backingTrack.attachContext(this.synth.ctx);
                    }
                }
                this.backingTrack.onTick(
                    backingAudioTime,
                    this.isPlaying,
                    this.isWaiting,
                    this.tempoMultiplier
                );
            } else if (
                this._isVocalMode() &&
                this.isPlaying &&
                this.isWaiting &&
                this.backingAudioEnabled &&
                this.vocalLayers.tanpura &&
                typeof this.backingTrack.stopRhythm === "function"
            ) {
                // In Vocal Wait mode, stop Tabla immediately while allowing gentle Tanpura tonic sustain
                this.backingTrack.stopRhythm();
                this.backingTrack.onTick(
                    this.currentTime,
                    this.isPlaying,
                    true,
                    this.tempoMultiplier
                );
            } else if (
                !this._isVocalMode() &&
                this.isPlaying &&
                this.isWaiting &&
                this.backingAudioEnabled &&
                typeof this.backingTrack.hasRealSongBacking === "function" &&
                this.backingTrack.hasRealSongBacking()
            ) {
                // Real-song Wait Mode Smart Split: fade vocal stem out in 30ms & hold warm SF3/pad chord
                this.backingTrack.onTick(
                    this.currentTime,
                    this.isPlaying,
                    true,
                    this.tempoMultiplier
                );
            } else {
                this.backingTrack.stopAll();
            }
        }

        const hasAudioClock = Boolean(
            this.synth &&
            this.synth.ctx &&
            typeof this.synth.ctx.currentTime === "number" &&
            Number.isFinite(this.synth.ctx.currentTime)
        );
        const nowAudio = hasAudioClock ? this.synth.ctx.currentTime : null;

        let prevAudioTick = this._lastAudioTickTime;
        if (
            prevAudioTick !== null &&
            (audioScheduleTime < prevAudioTick - 0.025 ||
                audioScheduleTime - prevAudioTick > secondsPerBeat * 2.0)
        ) {
            this._scheduledMetronomeBeats.clear();
            prevAudioTick = null;
        }
        if (this.isPlaying && !this.isWaiting) {
            this._lastAudioTickTime = audioScheduleTime;
            this._lastAudioScheduleTime = audioScheduleTime;
        }

        // 2. Metronome Click (sample-accurate 45ms Web Audio lookahead locked 1:1 with BackingTrackEngine)
        if (
            this.metronomeEnabled &&
            this.isPlaying &&
            !this.isWaiting &&
            this.synth &&
            typeof this.synth.playMetronomeClick === "function"
        ) {
            const beatsPerMeasure = this.song.beatsPerMeasure || 4;
            if (hasAudioClock) {
                const waitCutoff = (this.mode === "wait" && Number.isFinite(waitBarrierTime))
                    ? (waitBarrierTime - 1e-4)
                    : Infinity;
                const windowStart = prevAudioTick !== null
                    ? Math.max(audioScheduleTime - secondsPerBeat * 0.75, prevAudioTick - 0.005 * safeMult)
                    : (audioScheduleTime - 0.025 * safeMult);
                const windowEnd = Math.min(waitCutoff, audioScheduleTime + lookaheadScore);
                const firstBeat = Math.max(minBeat, Math.ceil((windowStart - 1e-6) / secondsPerBeat));
                const lastBeat = Math.floor((windowEnd + 1e-6) / secondsPerBeat);

                for (let b = firstBeat; b <= lastBeat; b++) {
                    if (this._scheduledMetronomeBeats.has(b)) continue;
                    const beatScoreTime = b * secondsPerBeat;
                    const offsetAudioSec = Math.max(0, (beatScoreTime - audioScheduleTime) / safeMult);
                    if (offsetAudioSec > 0.065) continue;
                    this._scheduledMetronomeBeats.add(b);
                    this.lastBeatNumber = b;
                    const isDownbeat = (((b % beatsPerMeasure) + beatsPerMeasure) % beatsPerMeasure) === 0;
                    this.synth.playMetronomeClick(isDownbeat, nowAudio + offsetAudioSec);
                }
            } else if (currentBeat !== this.lastBeatNumber && currentBeat >= minBeat) {
                const beatScoreTime = currentBeat * secondsPerBeat;
                if (!(this.mode === "wait" && Number.isFinite(waitBarrierTime) && beatScoreTime >= waitBarrierTime - 1e-4)) {
                    this.lastBeatNumber = currentBeat;
                    const isDownbeat = (((currentBeat % beatsPerMeasure) + beatsPerMeasure) % beatsPerMeasure) === 0;
                    this.synth.playMetronomeClick(isDownbeat);
                }
            }
        }

        // 3. Play-Along Guide Notes ONLY (`referenceAudioEnabled` / #btnPlayAlongToggle)
        if (this.referenceAudioEnabled && this.synth && (typeof this.synth.playNote === "function" || typeof this.synth.playStrum === "function")) {
            if (this.mode === "wait" && this.isWaiting) {
                // Preview pending enabled-hand notes in the frozen chord once
                const waitChord = this.evaluator.currentWaitChord || [];
                const previewBatch = [];
                waitChord.forEach((note) => {
                    if (!this.scheduledNoteIndices.has(note.index)) {
                        this.scheduledNoteIndices.add(note.index);
                        if (this.evaluator.isNoteHandEnabled(note)) {
                            previewBatch.push(note);
                        }
                    }
                });
                if (previewBatch.length > 0) {
                    this._playGuideNotesBatch(previewBatch, true);
                }
            } else if (this.isPlaying && !this.isWaiting) {
                const useLookahead = hasAudioClock && this.mode !== "wait";
                const rawNoteHorizon = useLookahead ? (audioScheduleTime + lookaheadScore) : audioScheduleTime;
                const noteHorizon = (this.mode === "wait" && Number.isFinite(waitBarrierTime))
                    ? Math.min(rawNoteHorizon, waitBarrierTime - 1e-4)
                    : rawNoteHorizon;
                const dueBatch = [];
                const startTimeByNote = useLookahead ? new Map() : null;
                this.evaluator.notes.forEach((note, index) => {
                    if (!this.scheduledNoteIndices.has(index)) {
                        if (note.time <= noteHorizon + 1e-6) {
                            this.scheduledNoteIndices.add(index);
                            if (this.evaluator.isNoteHandEnabled(note)) {
                                dueBatch.push(note);
                                if (startTimeByNote) {
                                    const offsetAudioSec = Math.max(0, (note.time - audioScheduleTime) / safeMult);
                                    startTimeByNote.set(note, nowAudio + offsetAudioSec);
                                }
                            }
                        }
                    }
                });
                if (dueBatch.length > 0) {
                    this._playGuideNotesBatch(dueBatch, false, startTimeByNote);
                }
            }
        }
    }

    renderCurrentFrame() {
        if (!this.renderer || typeof this.renderer.render !== "function") return;
        this.renderer.render({
            currentTime: this.currentTime,
            startTime: this.startTime || 0,
            leadInBeats: this.leadInBeats || 0,
            firstNoteTime: this.firstNoteTime || 0,
            isPlaying: this.isPlaying,
            currentBpm: this.getCurrentBpm(),
            song: this.song ? {
                ...this.song,
                notes: this.evaluator.notes
            } : null,
            score: this.evaluator.score,
            streak: this.evaluator.streak,
            multiplier: this.evaluator.multiplier,
            isWaiting: this.isWaiting,
            waitTargetNote: this.evaluator.currentWaitNote,
            waitTargetChord: this.evaluator.currentWaitChord || [],
            waitLockProgress: this.evaluator ? (this.evaluator.waitLockProgress || 0) : 0,
            vocalDriftState: this.evaluator ? this.evaluator.vocalDriftState : null,
            vocalConfig: { ...this.vocalConfig },
            vocalLayers: { ...this.vocalLayers },
            mode: this.mode,
            activeHands: { ...this.activeHands },
            availableHands: { ...this.availableHands }
        });
    }
}
