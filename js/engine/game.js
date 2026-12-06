/**
 * Yousician Game & Play-Along Controller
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
import { BackingTrackEngine } from "../audio/backing_track.js";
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

        this.mode = options.mode || "flow"; // "flow" | "wait"
        this.isWaiting = false;
        this.activeHands = {
            left: options.activeHands && options.activeHands.left !== undefined ? Boolean(options.activeHands.left) : true,
            right: options.activeHands && options.activeHands.right !== undefined ? Boolean(options.activeHands.right) : true
        };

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

        // Callback hooks
        this.onTimeUpdate = options.onTimeUpdate || null;
        this.onScoreChange = options.onScoreChange || null;
        this.onWaitStatusChange = options.onWaitStatusChange || null;
        this.onHandChange = options.onHandChange || null;
        this.onSongComplete = options.onSongComplete || null;
        this.onPlayStateChange = options.onPlayStateChange || null;
        this.onEvaluatorEvent = options.onEvaluatorEvent || null;
        this.onSeek = options.onSeek || null;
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

        if (this.keyboard) {
            if (typeof this.keyboard.clearAll === "function") this.keyboard.clearAll();
            if (typeof this.keyboard.clearTargetHighlights === "function") this.keyboard.clearTargetHighlights();
        }
        if (this.renderer && typeof this.renderer.resetEffects === "function") {
            this.renderer.resetEffects();
        }
        this._chordPreviewNotes = null;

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
        this.renderCurrentFrame();

        return {
            instrument: this.instrument,
            renderer: this.renderer,
            keyboard: this.keyboard,
            synth: this.synth
        };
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
        this.mode = mode;
        this.evaluator.setMode(mode);
        if (this.isWaiting && mode !== "wait") {
            this.isWaiting = false;
        }
        if (mode === "wait" && this.isWaiting && this.backingTrack) {
            this.backingTrack.stopAll();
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
        return this.setActiveHands({
            ...this.activeHands,
            [hand]: Boolean(enabled)
        });
    }

    toggleHand(hand) {
        if (hand !== "left" && hand !== "right") {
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
        if (this.renderer && typeof this.renderer.setActiveHands === "function") {
            this.renderer.setActiveHands(this.activeHands);
        }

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
        if (this.renderer && typeof this.renderer.setActiveHands === "function") {
            this.renderer.setActiveHands(this.activeHands);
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
        this.songDuration = maxTime + 2.5;

        this.updateKeyboardTargetHighlights();
        this.renderCurrentFrame();

        if (handsUpdated && this.onHandChange) {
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
        if (this.song && prevAudioTime !== null && this.getEffectiveAudioVisualOffsetSec() > 0) {
            this._resyncAudioSchedulingCursor(prevAudioTime, { releaseVoices: false });
        }
    }

    /**
     * Updates dual-clock audio/visual & microphone latency calibration profile.
     * Pass `null` to reset to the default 0ms Speakers/Wired profile.
     */
    setLatencyCalibration(config = {}) {
        const prevAudioTime = this.song ? this._getClampedAudioScheduleTime().audioScheduleTime : null;
        this.latencyCalibration = _normalizeLatencyCalibration(config, this.latencyCalibration);
        if (this.song && prevAudioTime !== null) {
            this._resyncAudioSchedulingCursor(prevAudioTime, { releaseVoices: true });
        }
        return this.getLatencyCalibration();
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
        return this._micActive;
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

    play() {
        if (this.isPlaying) return;

        // If already parked at song completion, automatically restart from count-in on Play
        if (this.song && this._songCompletedFired && this.currentTime >= this._getLastActiveNoteEnd() + 0.45) {
            this.restart();
        }

        if (this.synth) {
            if (typeof this.synth.init === "function") this.synth.init();
            if (typeof this.synth.resume === "function") this.synth.resume();
            if (this.backingTrack && this.synth.ctx) {
                this.backingTrack.attachContext(this.synth.ctx);
            }
        }

        // Clear any paused strum-brick hover/pin highlights & chord preview when playback starts
        this._chordPreviewNotes = null;
        if (this.renderer) {
            if (typeof this.renderer.setHoveredBrickId === "function") this.renderer.setHoveredBrickId(null);
            if (typeof this.renderer.setPinnedBrickId === "function") this.renderer.setPinnedBrickId(null);
        }

        this.isPlaying = true;
        this.lastFrameTime = _nowMs();
        if (typeof this.onPlayStateChange === "function") {
            this.onPlayStateChange(true, this.currentTime);
        }
        this.gameLoop();
    }

    pause() {
        const wasPlaying = this.isPlaying;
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
            this.backingTrack.stopAll();
            this.backingTrack._scheduledSubs.clear();
            this.backingTrack._lastTickTime = null;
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
        if (this.renderer && typeof this.renderer.clearWrongHints === "function") {
            this.renderer.clearWrongHints();
        }
        if (this.keyboard) {
            this.keyboard.clearAll();
        }
        this.updateKeyboardTargetHighlights();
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
        if (bothHandsDisabled || (!this.isPlaying && !(this.mode === "wait" && !inPreRoll)) || inPreRoll) {
            if (this.keyboard) {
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
                if (!this.keyboard) return;

                if (res.isCorrect) {
                    const hitQuality = res.quality || (res.note && res.note.hitQuality) || _normalizeHitQuality(res.status);
                    const qStyle = _resolveQualityFeedback(hitQuality);
                    const fStyle = res.note ? this._resolveNoteFingerStyle(res.note) : null;
                    const noteMeta = res.note ? {
                        string: Number.isInteger(res.note.string) ? res.note.string : undefined,
                        fret: Number.isInteger(res.note.fret) ? res.note.fret : undefined,
                        finger: Number.isInteger(res.note.finger) ? res.note.finger : (fStyle ? fStyle.finger : undefined),
                        fingerColor: res.note.fingerColor || (fStyle ? fStyle.primary : undefined),
                        chordSymbol: res.note.chordSymbol || undefined,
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
            if (this.keyboard) {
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
                if (wasWaiting && this.onWaitStatusChange) {
                    this.onWaitStatusChange(false, null);
                }
            }
        } else if (this.keyboard) {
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
        const evalRes = this.evaluator.evaluateVocalFrame(frame, evalTime, deltaSec);
        if (evalRes) {
            if (this.evaluator.streak > this.maxStreak) {
                this.maxStreak = this.evaluator.streak;
            }
            if (this.keyboard && typeof this.keyboard.flashHit === "function" && Array.isArray(evalRes.results)) {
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
        if (!this.keyboard || !note || this.keyboard.activeKeys.has(note.pitch)) return;
        const style = this._resolveNoteFingerStyle(note);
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
            chordSymbol: note.chordSymbol || undefined,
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
            this.currentTime += safeDelta * this.tempoMultiplier;
            // Flow-mode miss clock guard: prevent premature "missed" expiry while mic audio is still in flight
            const evalTimeNoStrum = this.getEvalTimeForSource("mic", 0);
            const missEvalTime = this._isMicMissGuardActive()
                ? Math.min(this.currentTime, evalTimeNoStrum)
                : this.currentTime;
            this.evaluator.checkMissedNotes(missEvalTime);
        }

        if (this.isWaiting !== prevWaiting && this.onWaitStatusChange) {
            this.onWaitStatusChange(this.isWaiting, this.evaluator.currentWaitChord || []);
        }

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
            activeHands: { ...this.activeHands }
        });
    }
}
