/**
 * Hindustani Classical Vocal Pitch-Lane & Swara Canvas Visualizer (`VocalPitchRenderer`)
 * 60 FPS High-DPI Retina Canvas renderer crafted in the Studio Obsidian & Acoustic Ivory
 * conservatory aesthetic (zero neon green, zero harsh reds, zero punitive banners).
 *
 * Features:
 * - Dynamic 3-Saptak Swara Pitch-Lane (`Mandra ṃ/P̣..Ṇ` -> `Madhya S..N` -> `Taar Ṡ..Ṗ`)
 * - Prominent Achal `Sa`/`Pa` anchors, solid Shuddha & dashed Komal/Tivra guide tracks
 * - Left Bhatkhande Swara Rail with Latin Sargam + Devanagari + geometric octave/komal/tivra diacritics
 * - Taal cycle barlines & `Sam (✕)`, `Khali (○)`, `Taali (2, 3...)` badges + Tabla bol whispers
 * - Raga / Thaat / Taal / Tonic `Sa` header chip in top conservatory HUD bar
 * - Sustained colored Swara ribbons with lyric/sargam typography, progressive live in-tune fill,
 *   Meend glide connector curves, and Wait-mode breathing pitch-lock halo (`waitLockProgress`)
 * - Bouncing 3D acoustic-ivory guide orb + exact uniform-gravity parabolic trajectory (`computeBallPosition`)
 * - Real-time continuous sung pitch curve ribbon behind playhead (calm sage / warm champagne / acoustic ivory)
 * - Compact top-right live Swara + Cents + Ornament mini tuner capsule
 */

import {
    SWARA_DEFS,
    SWARA_PALETTE,
    TAAL_DEFINITIONS,
    VOCAL_BOARD_MIN_OFFSET,
    VOCAL_MAX_OFFSET,
    swaraOffsetToInfo,
    swaraToFreq,
    freqToSwaraInfo,
    midiToNoteName,
    getSwaraStyle
} from "./swaras.js";

const CHORD_WINDOW_SEC = 0.055;
const MAX_PITCH_HISTORY = 480;

/**
 * Canonical subtle 4-tier conservatory feedback colors (Studio Obsidian & Acoustic Ivory).
 */
const VOCAL_FEEDBACK_PALETTE = {
    perfect: {
        primary: "#5EB88A",
        light: "#76C99E",
        dark: "#418E67",
        stroke: "rgba(94, 184, 138, 0.56)",
        ripple: "#76C99E",
        glowRgb: "94, 184, 138",
        text: "#FFFFFF",
        label: "Perfect",
        rank: 0
    },
    good: {
        primary: "#9FD6B7",
        light: "#B7E3CA",
        dark: "#76B091",
        stroke: "rgba(159, 214, 183, 0.56)",
        ripple: "#B7E3CA",
        glowRgb: "159, 214, 183",
        text: "#10231A",
        label: "Good",
        rank: 1
    },
    early: {
        primary: "#D9B86C",
        light: "#E6CC8C",
        dark: "#AE8F49",
        stroke: "rgba(217, 184, 108, 0.58)",
        ripple: "#E6CC8C",
        glowRgb: "217, 184, 108",
        text: "#1F190C",
        label: "Early",
        rank: 2
    },
    late: {
        primary: "#D9B86C",
        light: "#E6CC8C",
        dark: "#AE8F49",
        stroke: "rgba(217, 184, 108, 0.58)",
        ripple: "#E6CC8C",
        glowRgb: "217, 184, 108",
        text: "#1F190C",
        label: "Late",
        rank: 2
    },
    missed: {
        primary: "#C97A7E",
        light: "#D8969A",
        dark: "#9B575B",
        gradTop: "rgba(216, 150, 154, 0.44)",
        gradMid: "rgba(201, 122, 126, 0.36)",
        gradBot: "rgba(155, 87, 91, 0.44)",
        stroke: "rgba(201, 122, 126, 0.48)",
        glowRgb: "201, 122, 126",
        text: "rgba(241, 218, 220, 0.80)",
        label: "Missed",
        rank: 3
    }
};

function _formatFeedbackLabel(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function _normalizeVocalFeedbackKind(text, meta = null) {
    const raw = (meta && (meta.quality || meta.kind)) || text || "";
    const s = String(raw).trim().toLowerCase();
    if (s.includes("miss")) return "missed";
    if (s.includes("wrong") || s === "off") return "wrong";
    if (s === "early") return "early";
    if (s === "late") return "late";
    if (s === "good") return "good";
    if (s === "perfect" || s === "correct") return "perfect";
    return "good";
}

function _nowMs() {
    return (typeof performance !== "undefined" && typeof performance.now === "function")
        ? performance.now()
        : Date.now();
}

function _clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function _hexToRgba(hex, alpha) {
    if (typeof hex !== "string" || !hex.startsWith("#")) {
        return `rgba(148, 163, 184, ${alpha})`;
    }
    const clean = hex.slice(1);
    const full = clean.length === 3
        ? clean.split("").map((c) => c + c).join("")
        : clean;
    if (full.length !== 6) {
        return `rgba(148, 163, 184, ${alpha})`;
    }
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) {
        return `rgba(148, 163, 184, ${alpha})`;
    }
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export class VocalPitchRenderer {
    constructor(canvas, options = {}) {
        this.canvas = canvas || null;
        this.ctx = (canvas && typeof canvas.getContext === "function") ? canvas.getContext("2d") : null;
        this.pixelsPerSecond = options.pixelsPerSecond || 170;
        this.playheadRatio = Number.isFinite(options.playheadRatio) ? options.playheadRatio : 0.28;

        // Accompaniment layer toggles (left = Tanpura, right = Tabla); NEVER mute vocal visual lane
        this.activeHands = { left: true, right: true };
        this.vocalLayers = { tanpura: true, tabla: true };
        this.onToggleHand = options.onToggleHand || null;
        this._disabledBadgeRects = [];

        // Active Hindustani vocal configuration
        this.vocalConfig = {
            voiceType: options.voiceType || "male",
            saMidi: Number.isFinite(options.saMidi) ? Math.round(options.saMidi) : 49,
            tuning: options.tuning === "12tet" ? "12tet" : "just",
            raga: options.raga || null,
            thaat: options.thaat || null,
            taal: options.taal || null,
            ragaSwaras: Array.isArray(options.ragaSwaras) ? [...options.ragaSwaras] : null,
            tanpuraTuning: options.tanpuraTuning || "Pa"
        };

        // Live continuous pitch ribbon history ring & current tuner readout
        this.pitchHistory = [];
        this._lastPitchSampleTime = null;
        this.tunerState = null;

        // Non-punitive visual feedback buffers
        this.ripples = [];
        this.particles = [];
        this.hitTexts = [];
        this.ghostMarks = [];
        this._swaraGlowUntil = new Map(); // swaraOffset -> timestampMs
        this._lastLayout = null;
        this._lastSongTime = null;

        // Cached chronological onset events for O(log N) parabolic ball physics
        this._eventsCache = new WeakMap();

        this.width = 0;
        this.height = 0;

        this._boundResize = () => this.resize();
        this.resize();
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("resize", this._boundResize);
        }
    }

    destroy() {
        if (typeof window !== "undefined" && typeof window.removeEventListener === "function" && this._boundResize) {
            window.removeEventListener("resize", this._boundResize);
        }
        this.reset();
    }

    resize() {
        const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? window.devicePixelRatio : 1;
        const rect = (this.canvas && typeof this.canvas.getBoundingClientRect === "function")
            ? this.canvas.getBoundingClientRect()
            : { width: 960, height: 380 };
        const fallbackW = (typeof window !== "undefined" && window.innerWidth) ? window.innerWidth : 960;
        const w = rect.width || this.canvas?.parentElement?.clientWidth || fallbackW;
        const h = rect.height || this.canvas?.parentElement?.clientHeight || 380;
        if (w === 0 || h === 0) return;
        this.width = w;
        this.height = h;
        if (this.canvas) {
            this.canvas.width = Math.floor(w * dpr);
            this.canvas.height = Math.floor(h * dpr);
        }
        if (this.ctx && typeof this.ctx.setTransform === "function") {
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
    }

    getPlayheadX() {
        const w = this.width || 960;
        const railWidth = _clamp(w * 0.095, 76, 98);
        return Math.max(railWidth + 56, w * this.playheadRatio);
    }

    setActiveHands(hands = {}) {
        if (hands.left !== undefined) {
            this.activeHands.left = Boolean(hands.left);
            this.vocalLayers.tanpura = Boolean(hands.left);
        }
        if (hands.right !== undefined) {
            this.activeHands.right = Boolean(hands.right);
            this.vocalLayers.tabla = Boolean(hands.right);
        }
    }

    setVocalConfig(config = {}) {
        if (!config || typeof config !== "object") return;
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
        if (config.raga !== undefined) this.vocalConfig.raga = config.raga || null;
        if (config.thaat !== undefined) this.vocalConfig.thaat = config.thaat || null;
        if (config.taal !== undefined) this.vocalConfig.taal = config.taal || null;
        if (Array.isArray(config.ragaSwaras)) {
            this.vocalConfig.ragaSwaras = [...config.ragaSwaras];
        } else if (config.ragaSwaras === null) {
            this.vocalConfig.ragaSwaras = null;
        }
        const droneVal = config.tanpuraTuning ?? config.droneNote;
        if (typeof droneVal === "string" && droneVal.trim()) {
            this.vocalConfig.tanpuraTuning = droneVal.trim();
        }
    }

    setTunerState(tunerData) {
        if (!tunerData) {
            this.tunerState = null;
            return;
        }
        const saMidi = Number.isFinite(tunerData.tonicSaMidi)
            ? Math.round(tunerData.tonicSaMidi)
            : this.vocalConfig.saMidi;
        const tuning = tunerData.tuningSystem || this.vocalConfig.tuning || "just";

        const rawFreq = Number.isFinite(tunerData.instantFreq) && tunerData.instantFreq > 20
            ? tunerData.instantFreq
            : (Number.isFinite(tunerData.f0Hz) && tunerData.f0Hz > 20
                ? tunerData.f0Hz
                : (Number.isFinite(tunerData.frequency) && tunerData.frequency > 20 ? tunerData.frequency : null));

        const isVoiced = tunerData.isVoiced !== undefined
            ? Boolean(tunerData.isVoiced)
            : (!tunerData.silence && !tunerData.unpitched && (rawFreq !== null || Number.isFinite(tunerData.midi)));

        let swaraInfo = null;
        if (isVoiced && rawFreq !== null) {
            swaraInfo = freqToSwaraInfo(rawFreq, saMidi, tuning);
        }

        const midiFloat = Number.isFinite(tunerData.rawMidi)
            ? tunerData.rawMidi
            : (Number.isFinite(tunerData.midiFloat)
                ? tunerData.midiFloat
                : (swaraInfo ? swaraInfo.midiFloat : (Number.isFinite(tunerData.midi) ? tunerData.midi : null)));

        const swaraOffset = swaraInfo
            ? swaraInfo.swaraOffset
            : (Number.isFinite(tunerData.swaraOffset)
                ? Math.round(tunerData.swaraOffset)
                : (Number.isFinite(tunerData.midi) ? Math.round(tunerData.midi) - saMidi : null));

        const offsetInfo = swaraOffset !== null ? swaraOffsetToInfo(swaraOffset) : null;

        this.tunerState = {
            active: tunerData.active !== false,
            isVoiced,
            f0Hz: rawFreq,
            midi: Number.isFinite(tunerData.midi) ? Math.round(tunerData.midi) : (swaraInfo ? swaraInfo.midi : null),
            midiFloat,
            swaraOffset,
            swaraOffsetFloat: midiFloat !== null ? (midiFloat - saMidi) : swaraOffset,
            swaraName: tunerData.swara || tunerData.swaraName || (offsetInfo ? offsetInfo.baseSargam : "--"),
            swaraCode: tunerData.swaraSymbol || (offsetInfo ? offsetInfo.swaraCode : null),
            saptak: tunerData.saptak || (offsetInfo ? offsetInfo.saptak : "madhya"),
            saptakNumber: offsetInfo ? offsetInfo.saptakNumber : 0,
            cents: Number.isFinite(tunerData.centsOff)
                ? Math.round(tunerData.centsOff)
                : (Number.isFinite(tunerData.cents)
                    ? Math.round(tunerData.cents)
                    : (swaraInfo ? swaraInfo.cents : 0)),
            confidence: Number.isFinite(tunerData.confidence) ? tunerData.confidence : 0,
            ornament: tunerData.ornament || "steady",
            noteName: tunerData.noteName || (swaraInfo ? swaraInfo.noteName : "--"),
            shrutiName: tunerData.shrutiName || (swaraInfo ? swaraInfo.shrutiName : null),
            updatedAt: _nowMs()
        };

        if (isVoiced && swaraOffset !== null) {
            this._swaraGlowUntil.set(swaraOffset, _nowMs() + 260);
        }
    }

    /**
     * Pushes a continuous sung pitch sample into the scrolling pitch ribbon ring buffer.
     */
    pushLivePitch(frame, songTimeSec = null) {
        if (!frame || typeof frame !== "object") return;
        const saMidi = Number.isFinite(frame.tonicSaMidi) ? Math.round(frame.tonicSaMidi) : this.vocalConfig.saMidi;
        const tuning = frame.tuningSystem || this.vocalConfig.tuning || "just";
        const t = Number.isFinite(songTimeSec)
            ? songTimeSec
            : (this._lastSongTime !== null ? this._lastSongTime : 0);

        // Clear trail cleanly if playhead jumped backward
        if (this._lastPitchSampleTime !== null && t < this._lastPitchSampleTime - 0.20) {
            this.pitchHistory = [];
        }
        this._lastPitchSampleTime = t;

        const freq = (Number.isFinite(frame.instantFreq) && frame.instantFreq > 20 ? frame.instantFreq : null)
            ?? (Number.isFinite(frame.rawFreq) && frame.rawFreq > 20 ? frame.rawFreq : null)
            ?? (Number.isFinite(frame.rawF0Hz) && frame.rawF0Hz > 20 ? frame.rawF0Hz : null)
            ?? (Number.isFinite(frame.frequency) && frame.frequency > 20 ? frame.frequency : null)
            ?? (Number.isFinite(frame.centerFreq) && frame.centerFreq > 20 ? frame.centerFreq : null)
            ?? (Number.isFinite(frame.f0Hz) && frame.f0Hz > 20 ? frame.f0Hz : null);

        const isVoiced = !frame.silence && !frame.unpitched && (
            frame.isVoiced !== undefined ? Boolean(frame.isVoiced) : (freq !== null || Number.isFinite(frame.rawMidi) || Number.isFinite(frame.midiFloat))
        );

        let midiFloat = null;
        let centsOff = 0;
        if (isVoiced) {
            if (Number.isFinite(frame.rawMidi)) {
                midiFloat = frame.rawMidi;
            } else if (Number.isFinite(frame.midiFloat)) {
                midiFloat = frame.midiFloat;
            } else if (freq !== null) {
                midiFloat = 69 + 12 * Math.log2(freq / 440.0);
            } else if (Number.isFinite(frame.midi)) {
                midiFloat = frame.midi;
            }

            if (Number.isFinite(frame.centsFromTarget)) {
                centsOff = frame.centsFromTarget;
            } else if (Number.isFinite(frame.centsOff)) {
                centsOff = frame.centsOff;
            } else if (freq !== null) {
                const info = freqToSwaraInfo(freq, saMidi, tuning);
                centsOff = info ? info.centsOff : 0;
            }
        }

        const swaraOffsetFloat = (isVoiced && midiFloat !== null) ? (midiFloat - saMidi) : null;

        this.pitchHistory.push({
            time: t,
            isVoiced: Boolean(isVoiced && swaraOffsetFloat !== null),
            midiFloat,
            swaraOffsetFloat,
            f0Hz: freq,
            centsOff,
            ornament: frame.ornament || "steady",
            createdAt: _nowMs()
        });

        if (this.pitchHistory.length > MAX_PITCH_HISTORY) {
            this.pitchHistory.splice(0, this.pitchHistory.length - MAX_PITCH_HISTORY);
        }
    }

    reset() {
        this.resetEffects();
        this.pitchHistory = [];
        this._lastPitchSampleTime = null;
        this._lastSongTime = null;
    }

    resetEffects() {
        this.ripples = [];
        this.particles = [];
        this.hitTexts = [];
        this.ghostMarks = [];
        this._swaraGlowUntil.clear();
        this.pitchHistory = [];
        this._lastPitchSampleTime = null;
    }

    clearWrongHints() {
        this.ghostMarks = [];
    }

    triggerHitEffect(note, status = "perfect", label = null, extraMeta = null) {
        const kind = _normalizeVocalFeedbackKind(status, extraMeta);
        const pal = VOCAL_FEEDBACK_PALETTE[kind] || VOCAL_FEEDBACK_PALETTE.good;
        this.addHitFeedback(label || pal.label, (extraMeta && extraMeta.color) || pal.primary, true, {
            kind,
            quality: kind,
            note,
            pitch: note && Number.isFinite(note.pitch) ? note.pitch : null,
            swaraOffset: note && Number.isFinite(note.swaraOffset) ? note.swaraOffset : null,
            hand: "right"
        });
    }

    triggerWrongNote(midi) {
        this.addHitFeedback("OFF", "#94A3B8", true, {
            kind: "wrong",
            pitch: Number.isFinite(midi) ? Math.round(midi) : this.vocalConfig.saMidi
        });
    }

    addHitFeedback(text, color, isTreble = true, meta = null) {
        const now = _nowMs();
        const kind = _normalizeVocalFeedbackKind(text, meta);

        // Missed notes quietly settle into muted dusty-rose #C97A7E capsules — zero punitive popups!
        if (kind === "missed") {
            return;
        }

        const layout = this._lastLayout || this._computeLayout(this.width || 960, this.height || 380, null);
        const saMidi = this.vocalConfig.saMidi;

        let swaraOffset = 0;
        if (meta && Number.isFinite(meta.swaraOffset)) {
            swaraOffset = Math.round(meta.swaraOffset);
        } else if (meta && meta.note && Number.isFinite(meta.note.swaraOffset)) {
            swaraOffset = Math.round(meta.note.swaraOffset);
        } else if (meta && meta.note && Number.isFinite(meta.note.pitch)) {
            swaraOffset = Math.round(meta.note.pitch) - saMidi;
        } else if (meta && Number.isFinite(meta.pitch)) {
            swaraOffset = Math.round(meta.pitch) - saMidi;
        }

        const y = this._swaraOffsetToY(swaraOffset, layout);

        // Off-target click: calm muted-slate hollow ghost ring (360ms), ZERO harsh red!
        if (kind === "wrong") {
            this.ghostMarks.push({
                swaraOffset,
                y,
                createdAt: now,
                duration: 360
            });
            if (this.ghostMarks.length > 10) {
                this.ghostMarks.shift();
            }
            return;
        }

        const pal = VOCAL_FEEDBACK_PALETTE[kind] || VOCAL_FEEDBACK_PALETTE.good;
        const subtleColor = pal.ripple;
        this._swaraGlowUntil.set(swaraOffset, now + 320);

        this.ripples.push({
            x: layout.playheadX,
            y,
            swaraOffset,
            color: subtleColor,
            createdAt: now,
            duration: 480
        });
        if (this.ripples.length > 16) {
            this.ripples.shift();
        }

        // At most 3 gentle drifting acoustic dust motes
        for (let i = 0; i < 3; i++) {
            const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.1;
            const speed = 0.28 + Math.random() * 0.5;
            this.particles.push({
                x: layout.playheadX + (Math.random() - 0.5) * 6,
                y: y + (Math.random() - 0.5) * 4,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 0.12,
                color: subtleColor,
                size: 1.0 + Math.random() * 0.85,
                alpha: 0.42,
                decay: 0.02 + Math.random() * 0.012
            });
        }

        const formattedLabel = _formatFeedbackLabel(pal.label);

        const recentPopup = this.hitTexts.find((ht) => (now - ht.createdAt) < 120);
        if (recentPopup) {
            const prevRank = Number.isFinite(recentPopup.rank) ? recentPopup.rank : 0;
            if (pal.rank > prevRank) {
                recentPopup.text = formattedLabel;
                recentPopup.color = subtleColor;
                recentPopup.tier = kind;
                recentPopup.glowRgb = pal.glowRgb;
                recentPopup.rank = pal.rank;
            }
            return;
        }
        if (this.hitTexts.length > 0) {
            this.hitTexts.length = 0;
        }
        const labelY = Math.max(
            layout.topBarHeight + (layout.isCompactH ? 16 : 19),
            layout.deckTop - (layout.isCompactH ? 12 : 16)
        );
        this.hitTexts.push({
            text: formattedLabel,
            color: subtleColor,
            tier: kind,
            glowRgb: pal.glowRgb,
            rank: pal.rank,
            x: layout.playheadX,
            y: labelY,
            createdAt: now,
            duration: 820
        });
    }

    /* ======================================================================
       Dynamic Vocal Pitch Compass & Layout Geometry
       ====================================================================== */

    _resolveNoteSwaraOffset(note, saMidi = this.vocalConfig.saMidi) {
        if (!note) return 0;
        if (Number.isFinite(note.swaraOffset)) return Math.round(note.swaraOffset);
        if (Number.isFinite(note.pitch)) return Math.round(note.pitch) - saMidi;
        return 0;
    }

    _resolveCompass(song) {
        const saMidi = Number.isFinite(song?.saMidi) ? Math.round(song.saMidi) : this.vocalConfig.saMidi;
        let minOff = -2;
        let maxOff = 14;

        if (song && Array.isArray(song.notes) && song.notes.length > 0) {
            let sMin = Infinity;
            let sMax = -Infinity;
            for (let i = 0; i < song.notes.length; i++) {
                const off = this._resolveNoteSwaraOffset(song.notes[i], saMidi);
                if (off < sMin) sMin = off;
                if (off > sMax) sMax = off;
            }
            if (Number.isFinite(sMin) && Number.isFinite(sMax)) {
                minOff = Math.min(0, sMin - 2);
                maxOff = Math.max(12, sMax + 2);
            }
        }

        // Ensure minimum 14-semitone readable span and cap cleanly inside Mandra ṃ (-7) .. Taar Ṗ (+20)
        if (maxOff - minOff < 14) {
            const center = Math.round((minOff + maxOff) / 2);
            minOff = center - 7;
            maxOff = center + 7;
        }
        minOff = Math.max(-8, Math.min(minOff, VOCAL_BOARD_MIN_OFFSET));
        maxOff = Math.min(VOCAL_MAX_OFFSET + 2, Math.max(maxOff, 13));
        return { minOff, maxOff, span: Math.max(12, maxOff - minOff), saMidi };
    }

    _computeLayout(w, h, song = null) {
        const safeW = Math.max(320, w || 960);
        const safeH = Math.max(120, h || 380);
        const isCompactH = safeH < 220;
        const topBarHeight = isCompactH ? 30 : 40;
        const taalRailHeight = isCompactH ? 20 : 28;
        const bottomMargin = isCompactH ? 6 : 20;

        const deckTop = topBarHeight + taalRailHeight;
        const deckBottom = Math.max(deckTop + 64, safeH - bottomMargin);
        const deckHeight = deckBottom - deckTop;
        const deckCenterY = (deckTop + deckBottom) * 0.5;

        const compass = this._resolveCompass(song);
        const innerPadY = isCompactH
            ? _clamp(deckHeight * 0.08, 7, 12)
            : _clamp(deckHeight * 0.08, 14, 24);
        const usableHeight = Math.max(48, deckHeight - innerPadY * 2);
        const semitonePx = usableHeight / compass.span;

        const railWidth = _clamp(safeW * 0.095, isCompactH ? 68 : 76, 98);
        const playheadX = Math.max(railWidth + (isCompactH ? 42 : 56), safeW * this.playheadRatio);
        const pillHalfH = _clamp(semitonePx * (isCompactH ? 0.62 : 0.58), isCompactH ? 6.2 : 8.5, 14.5);
        const ballRadius = _clamp(pillHalfH * 0.62, isCompactH ? 5.6 : 7.2, 10.2);

        return {
            w: safeW,
            h: safeH,
            isCompactH,
            topBarHeight,
            taalRailHeight,
            deckTop,
            deckBottom,
            deckHeight,
            deckCenterY,
            innerPadY,
            usableHeight,
            semitonePx,
            minOff: compass.minOff,
            maxOff: compass.maxOff,
            span: compass.span,
            saMidi: compass.saMidi,
            railWidth,
            playheadX,
            pillHalfH,
            ballRadius,
            minApexY: topBarHeight + ballRadius + 5,
            minContactY: topBarHeight + ballRadius + 8,
            maxContactY: deckBottom - ballRadius - 3
        };
    }

    _swaraOffsetToY(offsetFloat, layout) {
        const lay = layout || this._lastLayout || this._computeLayout(this.width || 960, this.height || 380, null);
        const clamped = _clamp(offsetFloat, lay.minOff - 1.5, lay.maxOff + 1.5);
        const fracFromBottom = (clamped - lay.minOff) / lay.span;
        return (lay.deckBottom - lay.innerPadY) - fracFromBottom * lay.usableHeight;
    }

    /* ======================================================================
       Exact Uniform-Gravity Parabolic Ball Physics (PianoStage/Ukulele Parity)
       ====================================================================== */

    _normalizeOnsetEvents(inputList) {
        if (!Array.isArray(inputList) || inputList.length === 0) return [];
        const firstItem = inputList[0];
        if (firstItem && Array.isArray(firstItem.notes) && Number.isFinite(firstItem.time)) {
            return inputList;
        }

        const lastRef = inputList[inputList.length - 1];
        const cached = this._eventsCache.get(inputList);
        if (cached && cached._len === inputList.length && cached._first === firstItem && cached._last === lastRef) {
            return cached.events;
        }

        const sorted = inputList
            .filter((n) => n && Number.isFinite(n.time))
            .sort((a, b) => a.time - b.time);

        const events = [];
        for (let i = 0; i < sorted.length; i++) {
            const n = sorted[i];
            const dur = Math.max(0.14, Number.isFinite(n.duration) ? n.duration : 0.45);
            const prev = events.length > 0 ? events[events.length - 1] : null;
            if (prev && (n.time - prev.time) <= CHORD_WINDOW_SEC) {
                prev.notes.push(n);
                if (n.time + dur > prev.endTime) prev.endTime = n.time + dur;
            } else {
                events.push({ time: n.time, endTime: n.time + dur, notes: [n] });
            }
        }

        this._eventsCache.set(inputList, { _len: inputList.length, _first: firstItem, _last: lastRef, events });
        return events;
    }

    _resolveEventContactY(event, layout) {
        let bestY = Infinity;
        for (let i = 0; i < event.notes.length; i++) {
            const off = this._resolveNoteSwaraOffset(event.notes[i], layout.saMidi);
            const ny = this._swaraOffsetToY(off, layout);
            if (ny < bestY) bestY = ny;
        }
        if (!Number.isFinite(bestY)) {
            bestY = this._swaraOffsetToY(0, layout);
        }
        const rawContactY = bestY - layout.pillHalfH - layout.ballRadius + 0.5;
        return _clamp(rawContactY, layout.minContactY, layout.maxContactY);
    }

    _parabolicArcY(y0, y1, u, distancePx, minApexY) {
        const clampedU = _clamp(u, 0, 1);
        const d = Math.abs(y1 - y0);
        const yHigh = Math.min(y0, y1);
        const cRaw = 8 + 70 * (1 - Math.exp(-Math.max(0, distancePx) / 300));
        const maxHeadroom = Math.max(4, yHigh - minApexY);
        const c = Math.min(cRaw, maxHeadroom);
        const arcH = 0.25 * d + 0.5 * (c + Math.sqrt(c * (d + c)));
        const linearY = (1 - clampedU) * y0 + clampedU * y1;
        const arcLift = 4 * arcH * clampedU * (1 - clampedU);
        return {
            y: linearY - arcLift,
            arcHeight: arcH,
            apexClearance: c,
            u: clampedU
        };
    }

    computeBallPosition(arg0, arg1, arg2, arg3) {
        let eventsInput;
        let currentTime;
        let layoutArg;

        if (Array.isArray(arg0)) {
            eventsInput = arg0;
            currentTime = Number(arg1) || 0;
            layoutArg = arg2 || {};
        } else {
            eventsInput = Array.isArray(arg1) ? arg1 : [];
            currentTime = Number(arg2) || 0;
            layoutArg = arg3 || {};
        }

        const baseLayout = this._lastLayout || this._computeLayout(this.width || 960, this.height || 380, null);
        const layout = {
            ...baseLayout,
            ...layoutArg,
            playheadX: Number.isFinite(layoutArg.playheadX) ? layoutArg.playheadX : baseLayout.playheadX,
            pillHalfH: Number.isFinite(layoutArg.pillHalfH) ? layoutArg.pillHalfH : baseLayout.pillHalfH,
            ballRadius: Number.isFinite(layoutArg.ballRadius) ? layoutArg.ballRadius : baseLayout.ballRadius,
            minApexY: Number.isFinite(layoutArg.minApexY) ? layoutArg.minApexY : baseLayout.minApexY,
            minContactY: Number.isFinite(layoutArg.minContactY) ? layoutArg.minContactY : baseLayout.minContactY,
            maxContactY: Number.isFinite(layoutArg.maxContactY) ? layoutArg.maxContactY : baseLayout.maxContactY
        };

        const events = this._normalizeOnsetEvents(eventsInput);
        const { playheadX, ballRadius, minApexY } = layout;

        if (events.length === 0) {
            const idleY = _clamp(
                this._swaraOffsetToY(0, layout) - layout.pillHalfH - ballRadius - 4,
                layout.minContactY,
                layout.maxContactY
            );
            return {
                x: playheadX,
                y: idleY,
                radius: ballRadius,
                inFlight: false,
                jumpDuration: 0,
                jumpDistancePx: 0,
                arcHeight: 0,
                contactProximity: 0
            };
        }

        // Pre-roll arc onto first swara
        const firstEvent = events[0];
        if (currentTime <= firstEvent.time) {
            const firstY = this._resolveEventContactY(firstEvent, layout);
            const launchTime = Math.min(
                firstEvent.time,
                Number.isFinite(layoutArg.startTime) ? layoutArg.startTime : Math.min(0, firstEvent.time - 2.0)
            );
            const dt = firstEvent.time - launchTime;
            if (dt <= 1e-4 || currentTime <= launchTime) {
                return {
                    x: playheadX,
                    y: firstY,
                    radius: ballRadius,
                    inFlight: false,
                    jumpDuration: 0,
                    jumpDistancePx: 0,
                    arcHeight: 0,
                    contactProximity: Math.abs(currentTime - firstEvent.time) <= 0.03 ? 1 : 0
                };
            }
            const u = (currentTime - launchTime) / dt;
            const distPx = dt * this.pixelsPerSecond;
            const arc = this._parabolicArcY(firstY, firstY, u, distPx, minApexY);
            return {
                x: playheadX,
                y: arc.y,
                radius: ballRadius,
                inFlight: u > 0 && u < 1,
                jumpDuration: dt,
                jumpDistancePx: distPx,
                arcHeight: arc.arcHeight,
                contactProximity: Math.max(0, 1 - (firstEvent.time - currentTime) / 0.08)
            };
        }

        // Post-final-note settle
        const lastEvent = events[events.length - 1];
        if (currentTime >= lastEvent.time) {
            const lastY = this._resolveEventContactY(lastEvent, layout);
            const settleEnd = Math.max(lastEvent.time + 0.25, lastEvent.endTime);
            const dtSettle = settleEnd - lastEvent.time;
            if (currentTime < settleEnd && dtSettle > 1e-4) {
                const u = (currentTime - lastEvent.time) / dtSettle;
                const cSettle = Math.min(9, Math.max(2, lastY - minApexY));
                return {
                    x: playheadX,
                    y: lastY - 4 * cSettle * u * (1 - u),
                    radius: ballRadius,
                    inFlight: true,
                    jumpDuration: dtSettle,
                    jumpDistancePx: dtSettle * this.pixelsPerSecond,
                    arcHeight: cSettle,
                    contactProximity: Math.max(0, 1 - (currentTime - lastEvent.time) / 0.08)
                };
            }
            return {
                x: playheadX,
                y: lastY,
                radius: ballRadius,
                inFlight: false,
                jumpDuration: 0,
                jumpDistancePx: 0,
                arcHeight: 0,
                contactProximity: 0
            };
        }

        // O(log N) binary search between consecutive swara onsets
        let lo = 0;
        let hi = events.length - 2;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (events[mid + 1].time < currentTime) lo = mid + 1;
            else if (events[mid].time > currentTime) hi = mid - 1;
            else { lo = mid; break; }
        }
        const idx = _clamp(lo, 0, events.length - 2);
        const e0 = events[idx];
        const e1 = events[idx + 1];
        const y0 = this._resolveEventContactY(e0, layout);
        const y1 = this._resolveEventContactY(e1, layout);
        const dt = Math.max(1e-4, e1.time - e0.time);
        const u = (currentTime - e0.time) / dt;
        const distPx = dt * this.pixelsPerSecond;
        const arc = this._parabolicArcY(y0, y1, u, distPx, minApexY);
        const nearestHeadSec = Math.min(currentTime - e0.time, e1.time - currentTime);

        return {
            x: playheadX,
            y: arc.y,
            radius: ballRadius,
            inFlight: u > 0 && u < 1,
            jumpDuration: dt,
            jumpDistancePx: distPx,
            arcHeight: arc.arcHeight,
            contactProximity: Math.max(0, 1 - nearestHeadSec / 0.08)
        };
    }

    /* ======================================================================
       Main 60 FPS Render Entry Point
       ====================================================================== */

    render(arg0, isPlayingArg, songArg, modeArg, evaluatorArg, activeHandsArg, optsArg) {
        if (!this.width || this.width === 0) {
            this.resize();
        }

        let gameState;
        if (arg0 && typeof arg0 === "object") {
            gameState = arg0;
        } else {
            const evalObj = evaluatorArg || {};
            const opts = optsArg || {};
            const mergedSong = songArg
                ? {
                    ...songArg,
                    notes: Array.isArray(evalObj.notes) && evalObj.notes.length > 0 ? evalObj.notes : (songArg.notes || [])
                }
                : null;
            gameState = {
                currentTime: Number(arg0) || 0,
                startTime: Number.isFinite(opts.startTime) ? opts.startTime : 0,
                leadInBeats: Number.isFinite(opts.leadInBeats) ? opts.leadInBeats : 0,
                firstNoteTime: Number.isFinite(opts.firstNoteTime) ? opts.firstNoteTime : 0,
                isPlaying: Boolean(isPlayingArg),
                currentBpm: opts.currentBpm || (mergedSong && mergedSong.bpm) || 80,
                song: mergedSong,
                score: Number.isFinite(evalObj.score) ? evalObj.score : (opts.score || 0),
                streak: Number.isFinite(evalObj.streak) ? evalObj.streak : (opts.streak || 0),
                multiplier: Number.isFinite(evalObj.multiplier) ? evalObj.multiplier : (opts.multiplier || 1),
                isWaiting: Boolean(opts.isWaiting),
                waitTargetNote: opts.waitTargetNote || evalObj.currentWaitNote || null,
                waitTargetChord: opts.waitTargetChord || evalObj.currentWaitChord || [],
                waitLockProgress: Number.isFinite(evalObj.waitLockProgress) ? evalObj.waitLockProgress : (opts.waitLockProgress || 0),
                vocalDriftState: evalObj.vocalDriftState || opts.vocalDriftState || null,
                mode: modeArg || opts.mode || "flow",
                activeHands: activeHandsArg || opts.activeHands || this.activeHands
            };
        }

        const {
            currentTime = 0,
            startTime = 0,
            leadInBeats = 0,
            firstNoteTime = 0,
            isPlaying = false,
            currentBpm,
            song = null,
            score = 0,
            streak = 0,
            multiplier = 1,
            isWaiting = false,
            waitTargetNote = null,
            waitLockProgress = 0,
            vocalDriftState = null,
            vocalConfig = null,
            vocalLayers = null,
            activeHands
        } = gameState;

        if (activeHands) {
            this.activeHands = { left: activeHands.left !== false, right: activeHands.right !== false };
            this.vocalLayers = {
                tanpura: vocalLayers ? vocalLayers.tanpura !== false : this.activeHands.left,
                tabla: vocalLayers ? vocalLayers.tabla !== false : this.activeHands.right
            };
        } else if (vocalLayers) {
            this.vocalLayers = { tanpura: vocalLayers.tanpura !== false, tabla: vocalLayers.tabla !== false };
        }
        if (vocalConfig) {
            this.setVocalConfig(vocalConfig);
        }
        if (song) {
            if (Number.isFinite(song.saMidi)) this.vocalConfig.saMidi = Math.round(song.saMidi);
            if (song.raga) this.vocalConfig.raga = song.raga;
            if (song.thaat) this.vocalConfig.thaat = song.thaat;
            if (song.taal) this.vocalConfig.taal = song.taal;
            if (Array.isArray(song.ragaSwaras)) this.vocalConfig.ragaSwaras = song.ragaSwaras;
        }

        // Reset stale pitch history on backward jump
        if (this._lastSongTime !== null && currentTime < this._lastSongTime - 0.25) {
            this.pitchHistory = [];
        }
        this._lastSongTime = currentTime;

        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        if (!w || !h || !ctx) return;

        const layout = this._computeLayout(w, h, song);
        this._lastLayout = layout;

        const baseBpm = (song && song.bpm) ? song.bpm : (currentBpm || 80);
        const secondsPerBeat = 60 / baseBpm;
        const taalDef = (song && song.backingStyle && TAAL_DEFINITIONS[song.backingStyle])
            ? TAAL_DEFINITIONS[song.backingStyle]
            : TAAL_DEFINITIONS.tanpura_teentaal;
        const beatsPerMeasure = (song && song.beatsPerMeasure) ? song.beatsPerMeasure : taalDef.beatsPerMeasure;
        const allNotes = (song && Array.isArray(song.notes)) ? song.notes : [];

        // Active raga swara set (highlighted cleanly on tracks & left rail)
        const ragaSwaraSet = this._resolveRagaSwaraSet(song, allNotes, layout.saMidi);

        // 1. Studio Obsidian Backdrop + Warm Ambient Glow
        this._drawStageBackground(ctx, layout);

        // 2. Pitch-Lane Deck: Horizontal Swara Tracks + Taal Cycle Barlines (`Sam ✕`, `Khali ○`, `Taali 2, 3`)
        this._drawPitchLaneAndTaalGrid(ctx, layout, {
            song,
            taalDef,
            ragaSwaraSet,
            currentTime,
            leadInBeats,
            secondsPerBeat,
            beatsPerMeasure
        });

        // 3. Dotted Parabolic Trajectory Trail
        const activeEvents = this._normalizeOnsetEvents(allNotes);
        this._drawParabolicTrail(ctx, layout, activeEvents, currentTime, startTime);

        // 4. Scrolling Swara Ribbons, Meend Connector Curves & Wait Lock Halo
        this._drawSwaraNotesAndMeends(ctx, layout, allNotes, {
            currentTime,
            isWaiting,
            waitTargetNote,
            waitLockProgress
        });

        // 5. Real-Time Continuous Sung Pitch Curve Ribbon (behind playhead)
        this._drawLivePitchRibbon(ctx, layout, allNotes, currentTime);

        // 6. Left Bhatkhande Swara Rail (Latin Sargam + Devanagari + Geometric Diacritics)
        this._drawLeftSwaraRail(ctx, layout, ragaSwaraSet, allNotes, currentTime);

        // 7. Playhead Beam, Live Pitch Orb & Bouncing 3D Acoustic-Ivory Guide Sphere
        this._drawPlayheadAndOrbs(ctx, layout, activeEvents, currentTime, startTime);

        // 8. Top Conservatory HUD Bar (Multiplier, Raga/Thaat/Taal Chip, Wait/Count-In, Mini Tuner, Score)
        this._drawTopBar(ctx, layout, {
            song,
            score,
            streak,
            multiplier,
            isWaiting,
            waitTargetNote,
            waitLockProgress,
            vocalDriftState,
            currentTime,
            startTime,
            firstNoteTime,
            secondsPerBeat,
            isPlaying
        });

        // 9. Calm Non-Punitive Hit Ripples, Dust Motes, Whisper Labels & Ghost Rings
        this._renderEffects(ctx, layout);
    }

    _resolveRagaSwaraSet(song, allNotes, saMidi) {
        const set = new Set([0, 7]); // Sa & Pa always recognizable
        if (song && Array.isArray(song.ragaSwaras) && song.ragaSwaras.length > 0) {
            song.ragaSwaras.forEach((idx) => set.add(((Math.round(idx) % 12) + 12) % 12));
            return set;
        }
        if (Array.isArray(this.vocalConfig.ragaSwaras) && this.vocalConfig.ragaSwaras.length > 0) {
            this.vocalConfig.ragaSwaras.forEach((idx) => set.add(((Math.round(idx) % 12) + 12) % 12));
            return set;
        }
        if (Array.isArray(allNotes) && allNotes.length > 0) {
            for (let i = 0; i < allNotes.length; i++) {
                const off = this._resolveNoteSwaraOffset(allNotes[i], saMidi);
                set.add(((off % 12) + 12) % 12);
            }
            return set;
        }
        // Default Bilawal Shuddha saptak
        [0, 2, 4, 5, 7, 9, 11].forEach((s) => set.add(s));
        return set;
    }

    /* ======================================================================
       Stage Backdrop, Horizontal Swara Guide Tracks & Taal Cycle Barlines
       ====================================================================== */

    _drawStageBackground(ctx, layout) {
        const { w, h, playheadX, deckCenterY } = layout;

        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, "#0C0E14");
        bgGrad.addColorStop(0.52, "#10131C");
        bgGrad.addColorStop(1, "#0A0D12");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        const ambientGrad = ctx.createRadialGradient(
            playheadX, deckCenterY, 18,
            playheadX, deckCenterY, Math.max(w * 0.45, 300)
        );
        ambientGrad.addColorStop(0, "rgba(226, 201, 138, 0.042)");
        ambientGrad.addColorStop(0.55, "rgba(72, 168, 112, 0.016)");
        ambientGrad.addColorStop(1, "rgba(12, 14, 20, 0)");
        ctx.fillStyle = ambientGrad;
        ctx.fillRect(0, 0, w, h);
    }

    _drawPitchLaneAndTaalGrid(ctx, layout, state) {
        const { w, deckTop, deckBottom, deckHeight, minOff, maxOff, railWidth, playheadX, topBarHeight } = layout;
        const { song, taalDef, ragaSwaraSet, currentTime, leadInBeats, secondsPerBeat, beatsPerMeasure } = state;
        const now = _nowMs();

        ctx.save();

        // Recessed obsidian vocal pitch deck
        const deckGrad = ctx.createLinearGradient(0, deckTop, 0, deckBottom);
        deckGrad.addColorStop(0, "#121622");
        deckGrad.addColorStop(0.5, "#0F131D");
        deckGrad.addColorStop(1, "#121622");
        ctx.fillStyle = deckGrad;
        ctx.fillRect(0, deckTop, w, deckHeight);

        // Horizontal Swara Guide Tracks
        for (let off = minOff; off <= maxOff; off++) {
            const y = this._swaraOffsetToY(off, layout);
            const swaraIdx = ((off % 12) + 12) % 12;
            const def = SWARA_DEFS[swaraIdx];
            const inRaga = ragaSwaraSet.has(swaraIdx);
            const isSa = swaraIdx === 0;
            const isPa = swaraIdx === 7;
            const isVikrit = def.isKomal || def.isTivra;
            const glowUntil = this._swaraGlowUntil.get(off) || 0;
            const glowFrac = Math.max(0, (glowUntil - now) / 300);

            // Subtle warm band highlight on Madhya/Taar Sa & Pa anchors
            if (isSa) {
                ctx.fillStyle = off === 0
                    ? "rgba(226, 201, 138, 0.052)"
                    : "rgba(226, 201, 138, 0.028)";
                ctx.fillRect(railWidth, y - layout.semitonePx * 0.45, w - railWidth, layout.semitonePx * 0.90);
            } else if (isPa && inRaga) {
                ctx.fillStyle = "rgba(72, 168, 112, 0.024)";
                ctx.fillRect(railWidth, y - layout.semitonePx * 0.42, w - railWidth, layout.semitonePx * 0.84);
            }

            if (glowFrac > 0.02) {
                ctx.fillStyle = `rgba(110, 231, 183, ${(0.075 * glowFrac).toFixed(3)})`;
                ctx.fillRect(railWidth, y - layout.semitonePx * 0.42, w - railWidth, layout.semitonePx * 0.84);
            }

            ctx.save();
            if (isVikrit) {
                ctx.setLineDash([4, 5]);
                ctx.strokeStyle = inRaga
                    ? (def.isTivra ? "rgba(232, 96, 120, 0.20)" : "rgba(104, 72, 248, 0.22)")
                    : "rgba(148, 163, 184, 0.055)";
                ctx.lineWidth = inRaga ? 1.0 : 0.7;
            } else if (isSa) {
                ctx.strokeStyle = off === 0
                    ? "rgba(226, 201, 138, 0.42)"
                    : "rgba(226, 201, 138, 0.26)";
                ctx.lineWidth = off === 0 ? 1.4 : 1.1;
            } else if (isPa) {
                ctx.strokeStyle = inRaga
                    ? "rgba(72, 168, 112, 0.34)"
                    : "rgba(148, 163, 184, 0.09)";
                ctx.lineWidth = inRaga ? 1.2 : 0.8;
            } else {
                // Shuddha solid track
                ctx.strokeStyle = inRaga
                    ? "rgba(226, 232, 240, 0.14)"
                    : "rgba(148, 163, 184, 0.045)";
                ctx.lineWidth = inRaga ? 0.95 : 0.65;
            }

            ctx.beginPath();
            ctx.moveTo(railWidth, y);
            ctx.lineTo(w, y);
            ctx.stroke();
            ctx.restore();
        }

        // Taal Cycle Vertical Barlines & Matra/Vibhag Rail (`Sam ✕`, `Khali ○`, `Taali 2, 3...`)
        const taalBeats = (song && Number.isFinite(song.taalBeats) && song.taalBeats > 0)
            ? song.taalBeats
            : ((song && Number.isFinite(song.matras) && song.matras > 0) ? song.matras : taalDef.taalBeats);
        const vibhags = (song && Array.isArray(song.vibhags) && song.vibhags.length > 0)
            ? song.vibhags
            : taalDef.vibhags;
        const khaliSet = new Set(
            (song && Array.isArray(song.khaliBeats) && song.khaliBeats.length > 0)
                ? song.khaliBeats
                : (song && Number.isFinite(song.khaliMatra) ? [song.khaliMatra] : taalDef.khaliBeats)
        );
        const samBeat = (song && Number.isFinite(song.samBeat)) ? song.samBeat : (taalDef.samBeat || 1);
        const bols = Array.isArray(taalDef.bols) ? taalDef.bols : [];

        // Build vibhag start matras (1-indexed) and assign Taali numbering
        const vibhagMarkers = new Map();
        let matraCursor = 1;
        let taaliNum = 1;
        for (let v = 0; v < vibhags.length; v++) {
            const mNum = matraCursor;
            if (mNum === samBeat && khaliSet.has(mNum)) {
                // Rupak opens on Khali/Sam (0/✕)
                vibhagMarkers.set(mNum, { type: "khali_sam", label: "○", sub: "Sam" });
            } else if (mNum === samBeat) {
                vibhagMarkers.set(mNum, { type: "sam", label: "✕" });
                taaliNum = 2;
            } else if (khaliSet.has(mNum)) {
                vibhagMarkers.set(mNum, { type: "khali", label: "○" });
            } else {
                vibhagMarkers.set(mNum, { type: "taali", label: String(taaliNum) });
                taaliNum++;
            }
            matraCursor += vibhags[v];
        }

        const isFreeAlap = (song && song.backingStyle === "tanpura_free") || taalDef.backingStyle === "tanpura_free";
        const minVisBeat = Math.floor((currentTime - ((playheadX - railWidth) / this.pixelsPerSecond)) / secondsPerBeat);
        const maxVisBeat = Math.ceil((currentTime + ((w - playheadX) / this.pixelsPerSecond)) / secondsPerBeat);
        const taalRailY = topBarHeight + layout.taalRailHeight * 0.5;

        // Clip vertical lines inside deck
        ctx.save();
        ctx.beginPath();
        ctx.rect(railWidth, deckTop, w - railWidth, deckHeight);
        ctx.clip();

        for (let b = Math.max(0, minVisBeat); b <= maxVisBeat; b++) {
            const beatTime = b * secondsPerBeat;
            const bx = playheadX + (beatTime - currentTime) * this.pixelsPerSecond;
            if (bx < railWidth - 2 || bx > w + 2) continue;

            const matra = (b % taalBeats) + 1;
            const marker = !isFreeAlap ? vibhagMarkers.get(matra) : (matra === 1 ? { type: "sam", label: "✕" } : null);

            if (marker) {
                ctx.save();
                if (marker.type === "sam") {
                    ctx.strokeStyle = "rgba(226, 201, 138, 0.36)";
                    ctx.lineWidth = 1.45;
                } else if (marker.type === "khali" || marker.type === "khali_sam") {
                    ctx.setLineDash([4, 4]);
                    ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
                    ctx.lineWidth = 1.15;
                } else {
                    ctx.strokeStyle = "rgba(226, 201, 138, 0.16)";
                    ctx.lineWidth = 1.0;
                }
                ctx.beginPath();
                ctx.moveTo(bx, deckTop);
                ctx.lineTo(bx, deckBottom);
                ctx.stroke();
                ctx.restore();
            } else {
                // Inner matra tick
                ctx.strokeStyle = "rgba(228, 224, 214, 0.045)";
                ctx.lineWidth = 0.85;
                ctx.beginPath();
                ctx.moveTo(bx, deckTop + 2);
                ctx.lineTo(bx, deckBottom - 2);
                ctx.stroke();
            }
        }

        // Pre-roll count-in vertical dashed beats (t < 0)
        if (leadInBeats > 0) {
            ctx.save();
            ctx.setLineDash([3, 5]);
            for (let b = 0; b < leadInBeats; b++) {
                const beatTime = (b - leadInBeats) * secondsPerBeat;
                const bx = playheadX + (beatTime - currentTime) * this.pixelsPerSecond;
                if (bx < railWidth || bx > w) continue;
                const isDown = (b % beatsPerMeasure) === 0;
                ctx.strokeStyle = isDown ? "rgba(110, 231, 183, 0.28)" : "rgba(226, 232, 240, 0.09)";
                ctx.lineWidth = 1.0;
                ctx.beginPath();
                ctx.moveTo(bx, deckTop);
                ctx.lineTo(bx, deckBottom);
                ctx.stroke();
            }
            ctx.restore();
        }
        ctx.restore();

        // Draw Taal badges (`✕ Sam`, `○ Khali`, `2`, `3`) & count-in numbers cleanly in Taal rail above deck
        ctx.save();
        if (leadInBeats > 0) {
            for (let b = 0; b < leadInBeats; b++) {
                const beatTime = (b - leadInBeats) * secondsPerBeat;
                const bx = playheadX + (beatTime - currentTime) * this.pixelsPerSecond;
                if (bx < railWidth + 4 || bx > w - 16) continue;
                const isDown = (b % beatsPerMeasure) === 0;
                const beatNum = (b % beatsPerMeasure) + 1;
                ctx.fillStyle = isDown ? "rgba(110, 231, 183, 0.82)" : "rgba(148, 163, 184, 0.56)";
                ctx.font = "500 10.5px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
                ctx.textAlign = "left";
                ctx.textBaseline = "middle";
                ctx.fillText(b === 0 ? `Count-in ${beatNum}` : String(beatNum), bx + 5, taalRailY);
            }
        }

        const beatSpacingPx = secondsPerBeat * this.pixelsPerSecond;
        for (let b = Math.max(0, minVisBeat); b <= maxVisBeat; b++) {
            const beatTime = b * secondsPerBeat;
            const bx = playheadX + (beatTime - currentTime) * this.pixelsPerSecond;
            if (bx < railWidth + 4 || bx > w - 18) continue;

            const matra = (b % taalBeats) + 1;
            const marker = !isFreeAlap ? vibhagMarkers.get(matra) : (matra === 1 ? { type: "sam", label: "✕" } : null);

            if (marker) {
                const isSam = marker.type === "sam";
                const isKhali = marker.type === "khali" || marker.type === "khali_sam";
                const pillW = isSam ? 42 : (isKhali ? 24 : 20);
                const pillH = 18;
                const pillX = bx - 4;
                const pillY = taalRailY - pillH / 2;

                ctx.fillStyle = isSam
                    ? "rgba(226, 201, 138, 0.16)"
                    : (isKhali ? "rgba(148, 163, 184, 0.12)" : "rgba(255, 255, 255, 0.05)");
                ctx.beginPath();
                this.drawPill(ctx, pillX, pillY, pillW, pillH, 9);
                ctx.fill();

                ctx.strokeStyle = isSam
                    ? "rgba(226, 201, 138, 0.45)"
                    : (isKhali ? "rgba(148, 163, 184, 0.34)" : "rgba(255, 255, 255, 0.12)");
                ctx.lineWidth = 0.9;
                ctx.stroke();

                ctx.fillStyle = isSam ? "#F2E2B8" : (isKhali ? "#CBD5E1" : "rgba(226, 232, 240, 0.78)");
                ctx.font = "600 10px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(isSam ? "✕ Sam" : marker.label, pillX + pillW / 2, taalRailY + 0.5);

                // Subtle Tabla bol whisper right beside vibhag badge if spacious
                if (!isFreeAlap && beatSpacingPx >= 64 && bols[matra - 1] && bols[matra - 1] !== "—") {
                    ctx.fillStyle = "rgba(148, 163, 184, 0.48)";
                    ctx.font = "500 9px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
                    ctx.textAlign = "left";
                    ctx.fillText(bols[matra - 1], pillX + pillW + 5, taalRailY + 0.5);
                }
            } else if (!isFreeAlap && beatSpacingPx >= 44) {
                // Subtle matra number for non-vibhag beats
                ctx.fillStyle = "rgba(148, 163, 184, 0.36)";
                ctx.font = "500 9px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(String(matra), bx + 2, taalRailY + 0.5);
            }
        }
        ctx.restore();

        // Top & bottom champagne hairline borders of the pitch deck
        ctx.fillStyle = "rgba(226, 201, 138, 0.14)";
        ctx.fillRect(0, deckTop, w, 1);
        ctx.fillRect(0, deckBottom - 1, w, 1);

        ctx.restore();
    }

    /* ======================================================================
       Dotted Parabolic Trajectory Trail
       ====================================================================== */

    _drawParabolicTrail(ctx, layout, events, currentTime, startTime) {
        if (!Array.isArray(events) || events.length === 0) return;
        const { playheadX, railWidth, w } = layout;
        const stepPx = 10;
        const stepSec = stepPx / this.pixelsPerSecond;
        const pastSpanPx = Math.min(200, Math.max(50, playheadX - railWidth - 8));
        const futureSpanPx = Math.min(240, Math.max(70, w - playheadX - 36));
        const layoutWithStart = { ...layout, startTime };

        ctx.save();
        const pastSteps = Math.floor(pastSpanPx / stepPx);
        for (let i = 1; i <= pastSteps; i++) {
            const sampleTime = currentTime - i * stepSec;
            if (sampleTime < startTime - 0.05) break;
            const sx = playheadX - i * stepPx;
            if (sx <= railWidth + 4) break;
            const pt = this.computeBallPosition(events, sampleTime, layoutWithStart);
            const frac = 1 - (i / pastSteps);
            const alpha = 0.38 * frac * frac;
            if (alpha < 0.02) continue;
            ctx.fillStyle = `rgba(238, 242, 246, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, pt.y, 1.0 + 1.1 * frac, 0, Math.PI * 2);
            ctx.fill();
        }

        const futureSteps = Math.floor(futureSpanPx / stepPx);
        const lastEventEnd = events[events.length - 1].time + 0.25;
        for (let i = 1; i <= futureSteps; i++) {
            const sampleTime = currentTime + i * stepSec;
            if (sampleTime > lastEventEnd) break;
            const sx = playheadX + i * stepPx;
            if (sx >= w - 12) break;
            const pt = this.computeBallPosition(events, sampleTime, layoutWithStart);
            const frac = 1 - (i / futureSteps);
            const alpha = 0.28 * Math.pow(frac, 1.35);
            if (alpha < 0.02) continue;
            ctx.fillStyle = `rgba(226, 201, 138, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, pt.y, 1.0 + 0.8 * frac, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    /* ======================================================================
       Swara Ribbons, Meend Glide Connectors & Wait-Mode Breathing Lock Halo
       ====================================================================== */

    _drawSwaraNotesAndMeends(ctx, layout, allNotes, state) {
        if (!Array.isArray(allNotes) || allNotes.length === 0) return;

        const { w, railWidth, playheadX, pillHalfH, saMidi } = layout;
        const { currentTime, isWaiting, waitTargetNote, waitLockProgress } = state;
        const now = _nowMs();

        const visibleItems = [];
        for (let i = 0; i < allNotes.length; i++) {
            const note = allNotes[i];
            if (!note || !Number.isFinite(note.time)) continue;
            const dur = Math.max(0.14, Number.isFinite(note.duration) ? note.duration : 0.45);
            const x = playheadX + (note.time - currentTime) * this.pixelsPerSecond;
            const ribbonW = Math.max(pillHalfH * 2.2, dur * this.pixelsPerSecond);

            if (x + ribbonW < railWidth - 48 || x - pillHalfH > w + 48) continue;

            const offset = this._resolveNoteSwaraOffset(note, saMidi);
            const y = this._swaraOffsetToY(offset, layout);
            const info = swaraOffsetToInfo(offset);
            const style = getSwaraStyle(offset);
            const prevNote = i > 0 ? allNotes[i - 1] : null;
            visibleItems.push({ index: i, note, prevNote, x, y, ribbonW, dur, offset, info, style });
        }

        // Clip note ribbons cleanly right of left rail
        ctx.save();
        ctx.beginPath();
        ctx.rect(railWidth - 4, layout.deckTop - 6, w - railWidth + 8, layout.deckHeight + 12);
        ctx.clip();

        // Pass 1: Smooth Meend glide connector curves (using quadraticCurveTo for 100% mockCtx safety)
        for (let i = 0; i < visibleItems.length; i++) {
            const item = visibleItems[i];
            const note = item.note;
            const fromOff = Number.isFinite(note.meendFromOffset)
                ? note.meendFromOffset
                : (Number.isFinite(note.glideFromOffset) ? note.glideFromOffset : null);

            if (note.ornament === "meend" && (fromOff !== null || item.prevNote)) {
                const startOff = fromOff !== null
                    ? fromOff
                    : this._resolveNoteSwaraOffset(item.prevNote, saMidi);
                const startY = this._swaraOffsetToY(startOff, layout);
                const startX = item.prevNote
                    ? Math.min(item.x - 2, playheadX + ((item.prevNote.time + Math.max(0.14, item.prevNote.duration || 0.35)) - currentTime) * this.pixelsPerSecond)
                    : (item.x - Math.min(48, item.ribbonW * 0.45));
                const endX = item.x + Math.min(item.ribbonW * 0.35, 36);
                const midX = (startX + endX) * 0.5;
                const midY = (startY + item.y) * 0.5;

                ctx.save();
                const meendQ = String(note.hitQuality || "").toLowerCase();
                ctx.strokeStyle = (note.state === "correct" || note.status === "hit")
                    ? (meendQ === "early" || meendQ === "late"
                        ? "rgba(217, 184, 108, 0.58)"
                        : (meendQ === "good" ? "rgba(159, 214, 183, 0.58)" : "rgba(94, 184, 138, 0.58)"))
                    : ((note.state === "wrong" || note.status === "missed")
                        ? "rgba(201, 122, 126, 0.46)"
                        : "rgba(233, 213, 161, 0.52)");
                ctx.lineWidth = Math.max(2.6, pillHalfH * 0.32);
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(startX, startY);
                ctx.quadraticCurveTo(startX + (midX - startX) * 0.85, startY, midX, midY);
                ctx.quadraticCurveTo(endX - (endX - midX) * 0.85, item.y, endX, item.y);
                ctx.stroke();

                // Soft glow under-ribbon
                ctx.strokeStyle = _hexToRgba(item.style.primary, 0.22);
                ctx.lineWidth = Math.max(6, pillHalfH * 0.72);
                ctx.stroke();
                ctx.restore();
            }

            // Optional Kan grace-note dot perched right ahead of the note head
            if (Number.isFinite(note.kanOffset)) {
                const kanY = this._swaraOffsetToY(note.kanOffset, layout);
                const kanX = item.x - 10;
                ctx.save();
                ctx.strokeStyle = "rgba(233, 213, 161, 0.48)";
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(kanX, kanY);
                ctx.quadraticCurveTo(kanX + 5, (kanY + item.y) * 0.5, item.x, item.y);
                ctx.stroke();
                ctx.fillStyle = "#E9D5A1";
                ctx.beginPath();
                ctx.arc(kanX, kanY, 3.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // Pass 2: Sustained Swara Pills / Ribbons
        for (let i = 0; i < visibleItems.length; i++) {
            const item = visibleItems[i];
            const isWaitTarget = Boolean(
                isWaiting &&
                item.note.state === "pending" &&
                waitTargetNote &&
                (waitTargetNote.index === item.note.index || Math.abs(waitTargetNote.time - item.note.time) <= CHORD_WINDOW_SEC)
            );
            this._drawSingleSwaraRibbon(ctx, item, layout, isWaitTarget, waitLockProgress, now);
        }

        ctx.restore();
    }

    _drawSingleSwaraRibbon(ctx, item, layout, isWaitTarget, waitLockProgress, now) {
        const { note, x, y, ribbonW, info, style } = item;
        const { pillHalfH } = layout;
        const pillH = pillHalfH * 2;
        const topY = y - pillHalfH;

        const qNorm = String(note.hitQuality || "").toLowerCase();
        const isCorrect = note.state === "correct" || note.status === "hit";
        const isMissed = note.state === "wrong" || note.status === "missed" || qNorm === "missed";
        const isLiveLit = Boolean(note._liveLit && note.state === "pending");
        const coverage = Number.isFinite(note._vocalCoverage) ? _clamp(note._vocalCoverage, 0, 1) : 0;

        let gradTop = style.light;
        let gradMid = style.primary;
        let gradBot = style.dark;
        let strokeColor = note.isVadi ? "rgba(233, 213, 161, 0.65)" : "rgba(255, 255, 255, 0.28)";
        let textColor = style.text || "#FFFFFF";
        let alpha = 0.94;

        if (isCorrect) {
            const tierKey = (qNorm === "early" || qNorm === "late" || qNorm === "good") ? qNorm : "perfect";
            const pal = VOCAL_FEEDBACK_PALETTE[tierKey];
            gradTop = pal.light;
            gradMid = pal.primary;
            gradBot = pal.dark;
            strokeColor = pal.stroke;
            textColor = pal.text;
        } else if (isMissed) {
            // Pleasant muted dusty-rose / terracotta red (#C97A7E) — calm & non-punitive
            const missPal = VOCAL_FEEDBACK_PALETTE.missed;
            gradTop = missPal.gradTop;
            gradMid = missPal.gradMid;
            gradBot = missPal.gradBot;
            strokeColor = missPal.stroke;
            textColor = missPal.text;
            alpha = 0.80;
        }

        // Wait-mode serene breathing target halo + radial pitch-lock progress ring!
        if (isWaitTarget) {
            const pulse = 0.5 + 0.5 * Math.sin(now * 0.0046);
            const haloR = pillHalfH + 4.5 + pulse * 3.8;
            const headCx = x + pillHalfH;

            ctx.save();
            ctx.globalAlpha = 0.32 + pulse * 0.28;
            ctx.strokeStyle = "#E9D5A1";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(headCx, y, haloR, 0, Math.PI * 2);
            ctx.stroke();

            // Smooth progressive pitch-lock arc (0..1)
            const prog = _clamp(Number(waitLockProgress) || Number(note._vocalProgress) || 0, 0, 1);
            if (prog > 0.01) {
                ctx.globalAlpha = 0.92;
                ctx.strokeStyle = prog >= 0.72 ? "#6EE7B7" : "#E2C98A";
                ctx.lineWidth = 2.8;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.arc(headCx, y, haloR + 3.2, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }

        // Main sustained capsule ribbon
        ctx.save();
        ctx.globalAlpha = alpha;

        if (!isMissed) {
            ctx.shadowColor = "rgba(5, 9, 16, 0.42)";
            ctx.shadowBlur = 7;
            ctx.shadowOffsetY = 2;
        }

        const pillGrad = ctx.createLinearGradient(0, topY, 0, topY + pillH);
        pillGrad.addColorStop(0, gradTop);
        pillGrad.addColorStop(0.55, gradMid);
        pillGrad.addColorStop(1, gradBot);

        ctx.fillStyle = pillGrad;
        ctx.beginPath();
        this.drawPill(ctx, x, topY, ribbonW, pillH, pillHalfH);
        ctx.fill();

        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        // Progressive live in-tune fill overlay while sustaining in Flow mode
        if (!isCorrect && !isMissed && (coverage > 0.04 || isLiveLit)) {
            const fillW = Math.max(pillH, ribbonW * Math.max(coverage, isLiveLit ? 0.65 : 0));
            ctx.save();
            ctx.beginPath();
            this.drawPill(ctx, x, topY, ribbonW, pillH, pillHalfH);
            ctx.clip();

            const liveGrad = ctx.createLinearGradient(x, topY, x + fillW, topY);
            if (coverage >= 0.65 || isLiveLit) {
                liveGrad.addColorStop(0, "rgba(94, 184, 138, 0.86)");
                liveGrad.addColorStop(0.82, "rgba(118, 201, 158, 0.70)");
                liveGrad.addColorStop(1, "rgba(118, 201, 158, 0.22)");
            } else {
                liveGrad.addColorStop(0, "rgba(159, 214, 183, 0.80)");
                liveGrad.addColorStop(0.82, "rgba(183, 227, 202, 0.62)");
                liveGrad.addColorStop(1, "rgba(183, 227, 202, 0.20)");
            }
            ctx.fillStyle = liveGrad;
            ctx.fillRect(x, topY, fillW, pillH);
            ctx.restore();
        }

        // Crisp hairline rim (gold accent on Vadi swara)
        ctx.strokeStyle = isLiveLit ? "rgba(94, 184, 138, 0.72)" : strokeColor;
        ctx.lineWidth = note.isVadi ? 1.5 : 1.05;
        ctx.beginPath();
        this.drawPill(ctx, x, topY, ribbonW, pillH, pillHalfH);
        ctx.stroke();

        // Gentle sine shimmer motif inside Andolan / Gamak ribbons
        if (!isMissed && (note.ornament === "andolan" || note.ornament === "gamak") && ribbonW >= 46) {
            const amp = note.ornament === "gamak" ? Math.min(3.8, pillHalfH * 0.34) : Math.min(2.4, pillHalfH * 0.22);
            const cycles = note.ornament === "gamak" ? Math.max(3, Math.floor(ribbonW / 14)) : Math.max(2, Math.floor(ribbonW / 24));
            const startWx = x + pillHalfH * 2.1;
            const endWx = x + ribbonW - 8;
            if (endWx > startWx + 12) {
                ctx.save();
                ctx.strokeStyle = "rgba(255, 255, 255, 0.36)";
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                const steps = Math.max(12, Math.floor((endWx - startWx) / 4));
                for (let s = 0; s <= steps; s++) {
                    const frac = s / steps;
                    const wx = startWx + frac * (endWx - startWx);
                    const wy = y + Math.sin(frac * Math.PI * 2 * cycles) * amp;
                    if (s === 0) ctx.moveTo(wx, wy);
                    else ctx.lineTo(wx, wy);
                }
                ctx.stroke();
                ctx.restore();
            }
        }

        // Swara label + geometric Bhatkhande diacritics on pill head
        const headCenterX = x + Math.min(ribbonW * 0.5, pillHalfH + 6);
        const fontSize = _clamp(pillHalfH * 0.86, 9.5, 12.2);
        const baseSwara = info.baseSargam || info.swaraCode;
        ctx.fillStyle = textColor;
        ctx.font = `700 ${fontSize.toFixed(1)}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ribbonW >= 34 ? baseSwara : info.swaraCode, headCenterX, y + 0.5);

        this._drawGeometricBhatkhandeMarks(ctx, headCenterX, y, fontSize, info, textColor);

        // Bandish lyric syllable inside spacious tail (if distinct from sargam)
        const lyric = (typeof note.lyric === "string" && note.lyric.trim()) ? note.lyric.trim() : "";
        const showLyric = lyric && lyric.toLowerCase() !== baseSwara.toLowerCase() && lyric.toLowerCase() !== info.sargam.toLowerCase();
        if (showLyric && ribbonW >= 54) {
            const darkInk = textColor === "#0E131B" || textColor === "#10231A" || textColor === "#1F190C";
            ctx.fillStyle = isMissed ? "rgba(241, 218, 220, 0.65)" : (darkInk ? "rgba(14, 19, 27, 0.78)" : "rgba(248, 250, 252, 0.86)");
            ctx.font = "500 10px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(lyric, headCenterX + 14, y + 0.5);
        } else if (showLyric && ribbonW < 54 && !isMissed) {
            // Tuck compact lyric syllable subtly below short pills
            ctx.fillStyle = "rgba(226, 232, 240, 0.62)";
            ctx.font = "500 9px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText(lyric, x + ribbonW * 0.5, topY + pillH + 2);
        }

        ctx.restore();
    }

    /**
     * Paints crisp geometric Bhatkhande diacritics (Komal underline, Tivra top tick, Mandra/Taar octave dots)
     * so notation renders identically across macOS & Android fonts.
     */
    _drawGeometricBhatkhandeMarks(ctx, cx, cy, fontSize, info, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        const halfGlyph = fontSize * 0.46;

        if (info.isKomal) {
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(cx - halfGlyph, cy + fontSize * 0.50);
            ctx.lineTo(cx + halfGlyph, cy + fontSize * 0.50);
            ctx.stroke();
        } else if (info.isTivra) {
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(cx, cy - fontSize * 0.56);
            ctx.lineTo(cx, cy - fontSize * 0.86);
            ctx.stroke();
        }

        if (info.saptakNumber < 0) {
            ctx.beginPath();
            ctx.arc(cx, cy + fontSize * (info.isKomal ? 0.72 : 0.62), 1.65, 0, Math.PI * 2);
            ctx.fill();
        } else if (info.saptakNumber > 0) {
            ctx.beginPath();
            ctx.arc(cx, cy - fontSize * (info.isTivra ? 0.96 : 0.64), 1.65, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    /* ======================================================================
       Real-Time Continuous Sung Pitch Curve Ribbon (Behind Playhead)
       ====================================================================== */

    _drawLivePitchRibbon(ctx, layout, allNotes, currentTime) {
        if (!this.pitchHistory || this.pitchHistory.length < 2) return;
        const { railWidth, playheadX, deckTop, deckBottom, saMidi } = layout;

        ctx.save();
        ctx.beginPath();
        ctx.rect(railWidth, deckTop, Math.max(0, playheadX - railWidth + 4), deckBottom - deckTop);
        ctx.clip();

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (let i = 1; i < this.pitchHistory.length; i++) {
            const p0 = this.pitchHistory[i - 1];
            const p1 = this.pitchHistory[i];
            if (!p0.isVoiced || !p1.isVoiced) continue;
            if ((p1.time - p0.time) > 0.16 || p1.time < p0.time) continue;
            if (Math.abs(p1.swaraOffsetFloat - p0.swaraOffsetFloat) > 7.5) continue;

            const x0 = playheadX + (p0.time - currentTime) * this.pixelsPerSecond;
            const x1 = playheadX + (p1.time - currentTime) * this.pixelsPerSecond;
            if (x1 < railWidth || x0 > playheadX + 3) continue;

            const y0 = this._swaraOffsetToY(p0.swaraOffsetFloat, layout);
            const y1 = this._swaraOffsetToY(p1.swaraOffsetFloat, layout);

            // Evaluate intonation color against active score swara at p1.time (or nearest scale swara)
            let centsErr = Math.abs(p1.centsOff || 0);
            if (Array.isArray(allNotes) && allNotes.length > 0 && Number.isFinite(p1.f0Hz)) {
                for (let nIdx = 0; nIdx < allNotes.length; nIdx++) {
                    const n = allNotes[nIdx];
                    const dur = Math.max(0.14, n.duration || 0.45);
                    if (p1.time >= n.time - 0.14 && p1.time <= n.time + dur + 0.08) {
                        const targetHz = Number.isFinite(n.targetFreqHz)
                            ? n.targetFreqHz
                            : swaraToFreq(this._resolveNoteSwaraOffset(n, saMidi), saMidi, this.vocalConfig.tuning);
                        centsErr = Math.abs(1200 * Math.log2(p1.f0Hz / targetHz));
                        break;
                    }
                }
            }

            let strokeHex = "#CBD5E1"; // Gliding / neutral acoustic ivory
            if (p1.ornament !== "meend") {
                if (centsErr <= 24) strokeHex = "#5EB88A";      // Subtle sage-emerald (perfect in-tune)
                else if (centsErr <= 42) strokeHex = "#9FD6B7"; // Lighter soft mist-mint (good)
                else if (centsErr <= 65) strokeHex = "#D9B86C"; // Subtle warm ochre (near/drifting)
            }

            const distFade = _clamp((x1 - railWidth) / Math.max(40, playheadX - railWidth), 0.12, 1.0);

            // Soft aura ribbon behind core pitch trace
            ctx.strokeStyle = _hexToRgba(strokeHex, 0.24 * distFade);
            ctx.lineWidth = 7.5;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();

            // Crisp core continuous pitch line
            ctx.strokeStyle = _hexToRgba(strokeHex, 0.92 * distFade);
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
        }

        ctx.restore();
    }

    /* ======================================================================
       Left Bhatkhande Swara Rail (Latin Sargam + Devanagari + Octave Dots)
       ====================================================================== */

    _drawLeftSwaraRail(ctx, layout, ragaSwaraSet, allNotes, currentTime) {
        const { deckTop, deckBottom, deckHeight, minOff, maxOff, railWidth, semitonePx, saMidi } = layout;
        const now = _nowMs();

        // Determine currently active score swara offset at playhead for subtle emphasis
        let targetOff = null;
        if (Array.isArray(allNotes)) {
            for (let i = 0; i < allNotes.length; i++) {
                const n = allNotes[i];
                const dur = Math.max(0.14, n.duration || 0.45);
                if (currentTime >= n.time - 0.10 && currentTime <= n.time + dur) {
                    targetOff = this._resolveNoteSwaraOffset(n, saMidi);
                    break;
                }
            }
        }

        ctx.save();

        // Solid obsidian backing behind left swara rail
        const railGrad = ctx.createLinearGradient(0, 0, railWidth, 0);
        railGrad.addColorStop(0, "#0B0E15");
        railGrad.addColorStop(0.86, "#101420");
        railGrad.addColorStop(1, "#141927");
        ctx.fillStyle = railGrad;
        ctx.fillRect(0, deckTop - 2, railWidth, deckHeight + 4);

        // Soft dissolve fade right of rail
        const fadeGrad = ctx.createLinearGradient(railWidth, 0, railWidth + 22, 0);
        fadeGrad.addColorStop(0, "rgba(16, 20, 32, 0.88)");
        fadeGrad.addColorStop(1, "rgba(16, 20, 32, 0)");
        ctx.fillStyle = fadeGrad;
        ctx.fillRect(railWidth, deckTop + 1, 22, deckHeight - 2);

        // Acoustic-ivory rail divider
        const dividerGrad = ctx.createLinearGradient(railWidth - 2.5, deckTop, railWidth, deckBottom);
        dividerGrad.addColorStop(0, "rgba(226, 201, 138, 0.36)");
        dividerGrad.addColorStop(0.5, "rgba(214, 204, 184, 0.50)");
        dividerGrad.addColorStop(1, "rgba(226, 201, 138, 0.30)");
        ctx.fillStyle = dividerGrad;
        ctx.fillRect(railWidth - 2, deckTop, 2, deckHeight);

        const compactPlot = deckHeight < 220;
        const compactSemitones = semitonePx < 15.5;
        const latinFontSize = compactPlot ? 9.0 : 10.5;
        const devaFontSize = compactPlot ? 8.5 : 10.0;
        const minClearancePx = latinFontSize + 3.5;
        const liveOff = (this.tunerState && this.tunerState.isVoiced && (now - this.tunerState.updatedAt) < 400)
            ? this.tunerState.swaraOffset
            : null;

        // Build candidate list with priority: Sa/Pa anchors & active/sung swaras first, then in-raga swaras, then chromatic
        const candidates = [];
        for (let off = minOff; off <= maxOff; off++) {
            const swaraIdx = ((off % 12) + 12) % 12;
            const info = swaraOffsetToInfo(off);
            const inRaga = ragaSwaraSet.has(swaraIdx);
            const isSung = liveOff === off;
            const isTarget = targetOff === off;

            if ((compactSemitones || compactPlot) && !inRaga && !info.isAchal && !isSung && !isTarget) {
                continue;
            }

            const y = this._swaraOffsetToY(off, layout);
            // Skip candidates too close to top/bottom rail edges
            if (y < deckTop + latinFontSize * 0.55 || y > deckBottom - latinFontSize * 0.55) {
                continue;
            }

            let priority;
            if (off === 0) priority = 0;                          // Madhya Sa primary anchor
            else if (swaraIdx === 0) priority = 1;                // Taar / Mandra Sa anchors
            else if (swaraIdx === 7 && inRaga) priority = 2;      // Achal Pa anchors
            else if (isSung) priority = 3;                        // Currently sung swara
            else if (isTarget) priority = 4;                      // Active score target swara
            else if (swaraIdx === 7) priority = 5;                // Pa reference even in Pa-less ragas
            else if (inRaga && !info.isKomal && !info.isTivra) priority = 6; // In-raga Shuddha
            else if (inRaga) priority = 7;                        // In-raga Komal / Tivra
            else priority = 8;                                    // Non-raga chromatic

            candidates.push({ off, swaraIdx, info, inRaga, isSung, isTarget, y, priority });
        }

        // Priority-ordered collision filtering enforcing strict >= (fontSize + 3.5px) vertical spacing
        candidates.sort((a, b) => (a.priority - b.priority) || (Math.abs(a.off) - Math.abs(b.off)) || (a.off - b.off));
        const accepted = [];
        for (let i = 0; i < candidates.length; i++) {
            const cand = candidates[i];
            let collides = false;
            for (let j = 0; j < accepted.length; j++) {
                if (Math.abs(cand.y - accepted[j].y) < minClearancePx) {
                    collides = true;
                    break;
                }
            }
            if (!collides) {
                accepted.push(cand);
            }
        }
        accepted.sort((a, b) => a.off - b.off);
        this._lastRenderedRailLabels = accepted.map((c) => ({ off: c.off, y: c.y, label: c.info.baseSargam }));

        for (let i = 0; i < accepted.length; i++) {
            const { off, info, inRaga, isSung, isTarget, y } = accepted[i];
            const style = getSwaraStyle(off);
            const glowFrac = Math.max(0, ((this._swaraGlowUntil.get(off) || 0) - now) / 300);

            if (isSung || isTarget || info.isAchal || glowFrac > 0.05) {
                const maxBadgeH = Math.max(10.5, minClearancePx - 1.2);
                const badgeH = compactPlot
                    ? Math.min(13.0, maxBadgeH)
                    : Math.min(18, Math.max(13, semitonePx * 0.92));
                const badgeW = railWidth - 10;
                const badgeX = 4;
                const badgeY = y - badgeH * 0.5;

                ctx.fillStyle = isSung
                    ? "rgba(110, 231, 183, 0.16)"
                    : (isTarget
                        ? _hexToRgba(style.primary, 0.18)
                        : (info.swaraIndex === 0 ? "rgba(226, 201, 138, 0.11)" : "rgba(255, 255, 255, 0.035)"));
                ctx.beginPath();
                this.drawPill(ctx, badgeX, badgeY, badgeW, badgeH, compactPlot ? 5 : 6);
                ctx.fill();

                if (isSung || isTarget || info.swaraIndex === 0) {
                    ctx.strokeStyle = isSung
                        ? "rgba(110, 231, 183, 0.48)"
                        : (isTarget ? _hexToRgba(style.primary, 0.45) : "rgba(226, 201, 138, 0.28)");
                    ctx.lineWidth = 0.85;
                    ctx.stroke();
                }
            }

            // Tiny semantic swara color dot on far left
            const dotX = compactPlot ? 9.5 : 11;
            ctx.beginPath();
            ctx.arc(dotX, y, info.isAchal ? (compactPlot ? 2.0 : 2.5) : (inRaga ? 1.8 : 1.2), 0, Math.PI * 2);
            ctx.fillStyle = isSung
                ? "#6EE7B7"
                : (inRaga ? style.primary : "rgba(148, 163, 184, 0.28)");
            ctx.fill();

            // Latin Sargam label
            const labelColor = isSung
                ? "#F8FAFC"
                : (info.swaraIndex === 0
                    ? "#F2E2B8"
                    : (inRaga ? "#E2E8F0" : "rgba(148, 163, 184, 0.45)"));
            ctx.fillStyle = labelColor;
            ctx.font = `${info.isAchal || isSung ? "700" : "600"} ${latinFontSize.toFixed(1)}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            const latinX = compactPlot ? 15.5 : 18;
            ctx.fillText(info.baseSargam, latinX, y + 0.3);

            // Geometric Mandra/Taar dot & Komal/Tivra marker beside Latin glyph
            this._drawGeometricBhatkhandeMarks(ctx, latinX + (compactPlot ? 6.0 : 7.0), y, latinFontSize * 0.88, info, labelColor);

            // Devanagari script on right side of rail (`सा`, `रे`, `ग`...)
            if (railWidth >= 68) {
                ctx.fillStyle = isSung
                    ? "rgba(167, 243, 208, 0.92)"
                    : (inRaga ? "rgba(203, 213, 225, 0.66)" : "rgba(148, 163, 184, 0.26)");
                ctx.font = `500 ${devaFontSize.toFixed(1)}px Inter, 'Kohinoor Devanagari', 'Noto Sans Devanagari', sans-serif`;
                ctx.textAlign = "right";
                ctx.textBaseline = "middle";
                ctx.fillText(info.devanagari, railWidth - (compactPlot ? 7 : 9), y + 0.3);
            }
        }

        ctx.restore();
    }

    /* ======================================================================
       Playhead Beam, Live Sung Pitch Cursor & 3D Acoustic-Ivory Guide Sphere
       ====================================================================== */

    _drawPlayheadAndOrbs(ctx, layout, activeEvents, currentTime, startTime) {
        const { playheadX, deckTop, deckBottom } = layout;
        const now = _nowMs();

        ctx.save();

        // 1. Soft pearl playhead veil
        const glowW = 22;
        const veilGrad = ctx.createLinearGradient(playheadX - glowW, 0, playheadX + glowW, 0);
        veilGrad.addColorStop(0, "rgba(238, 242, 246, 0)");
        veilGrad.addColorStop(0.5, "rgba(238, 242, 246, 0.048)");
        veilGrad.addColorStop(1, "rgba(238, 242, 246, 0)");
        ctx.fillStyle = veilGrad;
        ctx.fillRect(playheadX - glowW, deckTop - 6, glowW * 2, (deckBottom - deckTop) + 12);

        // 2. Slender Alabaster Vertical Playhead Line
        const beamGrad = ctx.createLinearGradient(0, deckTop - 6, 0, deckBottom + 6);
        beamGrad.addColorStop(0, "rgba(241, 245, 249, 0.12)");
        beamGrad.addColorStop(0.16, "rgba(241, 245, 249, 0.56)");
        beamGrad.addColorStop(0.84, "rgba(241, 245, 249, 0.56)");
        beamGrad.addColorStop(1, "rgba(241, 245, 249, 0.12)");
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(playheadX, deckTop - 6);
        ctx.lineTo(playheadX, deckBottom + 6);
        ctx.stroke();

        // Champagne diamond playhead anchors
        ctx.fillStyle = "rgba(226, 201, 138, 0.68)";
        for (const cy of [deckTop, deckBottom]) {
            ctx.beginPath();
            ctx.moveTo(playheadX, cy - 3.5);
            ctx.lineTo(playheadX + 3.2, cy);
            ctx.lineTo(playheadX, cy + 3.5);
            ctx.lineTo(playheadX - 3.2, cy);
            ctx.closePath();
            ctx.fill();
        }

        // 3. Real-time continuous sung pitch cursor dot on the playhead
        if (
            this.tunerState &&
            this.tunerState.isVoiced &&
            Number.isFinite(this.tunerState.swaraOffsetFloat) &&
            (now - this.tunerState.updatedAt) < 420
        ) {
            const liveY = this._swaraOffsetToY(this.tunerState.swaraOffsetFloat, layout);
            const absCents = Math.abs(this.tunerState.cents || 0);
            const orbHex = absCents <= 22 ? "#6EE7B7" : (absCents <= 48 ? "#E2C98A" : "#CBD5E1");

            const glowGrad = ctx.createRadialGradient(playheadX, liveY, 2, playheadX, liveY, 15);
            glowGrad.addColorStop(0, _hexToRgba(orbHex, 0.55));
            glowGrad.addColorStop(1, _hexToRgba(orbHex, 0));
            ctx.fillStyle = glowGrad;
            ctx.beginPath();
            ctx.arc(playheadX, liveY, 15, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = orbHex;
            ctx.beginPath();
            ctx.arc(playheadX, liveY, 5.2, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = "#FFFFFF";
            ctx.lineWidth = 1.4;
            ctx.stroke();
        }

        // 4. Bouncing 3D Luminous Acoustic-Ivory Guide Sphere
        const ball = this.computeBallPosition(activeEvents, currentTime, { ...layout, startTime });
        this.draw3DSphere(ctx, ball.x, ball.y, ball.radius, ball.contactProximity);

        ctx.restore();
    }

    draw3DSphere(ctx, x, y, radius, contactProximity = 0) {
        ctx.save();
        if (contactProximity > 0.01) {
            const haloR = radius + 2.5 + contactProximity * 4.0;
            const haloGrad = ctx.createRadialGradient(x, y, radius * 0.4, x, y, haloR);
            haloGrad.addColorStop(0, `rgba(186, 230, 211, ${(0.30 * contactProximity).toFixed(3)})`);
            haloGrad.addColorStop(1, "rgba(186, 230, 211, 0)");
            ctx.fillStyle = haloGrad;
            ctx.beginPath();
            ctx.arc(x, y, haloR, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.shadowColor = "rgba(5, 10, 18, 0.52)";
        ctx.shadowBlur = 7;
        ctx.shadowOffsetY = 2;

        const sphereGrad = ctx.createRadialGradient(
            x - radius * 0.32, y - radius * 0.32, radius * 0.08,
            x, y, radius
        );
        sphereGrad.addColorStop(0, "#FFFFFF");
        sphereGrad.addColorStop(0.52, "#F3F1EA");
        sphereGrad.addColorStop(0.88, "#D4D2C9");
        sphereGrad.addColorStop(1, "#9BA3B0");

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = sphereGrad;
        ctx.fill();

        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        ctx.strokeStyle = contactProximity > 0.25
            ? `rgba(209, 250, 229, ${(0.65 + 0.28 * contactProximity).toFixed(3)})`
            : "rgba(255, 255, 255, 0.80)";
        ctx.lineWidth = 1.0;
        ctx.stroke();
        ctx.restore();
    }

    /* ======================================================================
       Top Conservatory HUD Bar (Multiplier, Raga/Thaat/Taal Chip, Wait, Tuner, Score)
       ====================================================================== */

    _drawTopBar(ctx, layout, state) {
        const { w, topBarHeight: h, saMidi } = layout;
        const {
            song,
            score,
            streak,
            multiplier,
            isWaiting,
            waitTargetNote,
            waitLockProgress,
            vocalDriftState,
            currentTime,
            startTime,
            firstNoteTime,
            secondsPerBeat,
            isPlaying
        } = state;

        ctx.save();

        // Translucent conservatory HUD bar
        ctx.fillStyle = "rgba(10, 13, 20, 0.84)";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
        ctx.fillRect(0, h - 1, w, 1);

        const compactTop = h < 36;

        // 1. Left Multiplier Capsule
        const badgeX = 16;
        const badgeH = compactTop ? 22 : 26;
        const badgeY = (h - badgeH) / 2;
        const badgeW = 66;

        ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
        ctx.beginPath();
        this.drawPill(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
        ctx.lineWidth = 1.0;
        ctx.stroke();

        ctx.fillStyle = "#E2E8F0";
        ctx.font = `600 ${compactTop ? "11" : "12"}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(`${multiplier}×`, badgeX + 10, badgeY + badgeH / 2 + 0.5);

        const maxDots = 4;
        const filledDots = streak > 0 ? ((streak - 1) % maxDots) + 1 : 0;
        for (let i = 0; i < maxDots; i++) {
            ctx.beginPath();
            ctx.arc(badgeX + 35 + i * 6.4, badgeY + badgeH / 2, 1.8, 0, Math.PI * 2);
            ctx.fillStyle = i < filledDots ? "#6EE7B7" : "rgba(255, 255, 255, 0.16)";
            ctx.fill();
        }

        // 2. Raga / Thaat / Taal Header Chip (right of multiplier; stays strictly clear of center banner)
        const hasCenterBanner = Boolean(
            (isWaiting && waitTargetNote) ||
            (secondsPerBeat > 0 && currentTime < firstNoteTime - 0.02) ||
            (vocalDriftState && vocalDriftState.active && w >= 660)
        );
        const raga = (song && song.raga) || this.vocalConfig.raga || "Vocal";
        const thaat = (song && song.thaat) || this.vocalConfig.thaat || null;
        const taal = (song && song.taal) || this.vocalConfig.taal || null;
        const saLabel = midiToNoteName(saMidi);
        const chipParts = [raga];
        if (thaat && w >= 860) chipParts.push(thaat);
        if (taal && (!hasCenterBanner || w >= 720)) chipParts.push(taal);
        chipParts.push(`Sa ${saLabel}`);
        const chipText = chipParts.join(" · ");

        ctx.font = `500 ${compactTop ? "10" : "11"}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
        const chipTextW = ctx.measureText ? ctx.measureText(chipText).width : chipText.length * 6.2;
        const chipX = badgeX + badgeW + 10;
        const maxChipRight = hasCenterBanner ? (w * 0.5 - 102) : (w - 110);
        const maxChipW = Math.max(0, maxChipRight - chipX);
        const chipW = Math.min(maxChipW, w * 0.34, Math.max(88, chipTextW + 18));
        const chipH = compactTop ? 20 : 24;
        const chipY = (h - chipH) / 2;

        if (w >= 460 && chipW >= 78) {
            ctx.fillStyle = "rgba(226, 201, 138, 0.08)";
            ctx.beginPath();
            this.drawPill(ctx, chipX, chipY, chipW, chipH, chipH / 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(226, 201, 138, 0.26)";
            ctx.lineWidth = 0.95;
            ctx.stroke();

            ctx.fillStyle = "#F2E2B8";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(chipText, chipX + chipW / 2, chipY + chipH / 2 + 0.3);
        }

        // 3. Center Pill: Wait Target OR Count-In OR Subtle Drift Hint
        const bannerH = compactTop ? 22 : 26;
        if (isWaiting && waitTargetNote) {
            const off = this._resolveNoteSwaraOffset(waitTargetNote, saMidi);
            const info = swaraOffsetToInfo(off);
            const lockPct = Math.round(_clamp(waitLockProgress || 0, 0, 1) * 100);
            const waitLabel = lockPct > 5
                ? `Hold ${info.sargam} · ${lockPct}%`
                : `Wait · Sing ${info.sargam}`;
            const bannerW = Math.max(146, waitLabel.length * 7.0 + 24);
            const bannerX = (w - bannerW) / 2;
            const bannerY = (h - bannerH) / 2;

            ctx.fillStyle = "rgba(15, 20, 30, 0.88)";
            ctx.beginPath();
            this.drawPill(ctx, bannerX, bannerY, bannerW, bannerH, bannerH / 2);
            ctx.fill();
            ctx.strokeStyle = lockPct > 5 ? "rgba(110, 231, 183, 0.44)" : "rgba(226, 201, 138, 0.30)";
            ctx.lineWidth = 1.0;
            ctx.stroke();

            ctx.fillStyle = lockPct > 5 ? "#A7F3D0" : "#F2E2B8";
            ctx.font = `600 ${compactTop ? "10.5" : "11.5"}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(waitLabel, bannerX + bannerW / 2, bannerY + bannerH / 2 + 0.3);
        } else if (secondsPerBeat > 0 && currentTime < firstNoteTime - 0.02) {
            const totalLeadInSec = Math.max(0, firstNoteTime - startTime);
            const totalBeats = Math.max(1, Math.round(totalLeadInSec / secondsPerBeat));
            const beatsRemaining = _clamp(Math.ceil((firstNoteTime - currentTime) / secondsPerBeat), 1, totalBeats);
            const bannerW = isPlaying ? 140 : 178;
            const bannerX = (w - bannerW) / 2;
            const bannerY = (h - bannerH) / 2;

            ctx.fillStyle = "rgba(15, 20, 30, 0.82)";
            ctx.beginPath();
            this.drawPill(ctx, bannerX, bannerY, bannerW, bannerH, bannerH / 2);
            ctx.fill();
            ctx.strokeStyle = isPlaying
                ? (beatsRemaining === 1 ? "rgba(226, 201, 138, 0.36)" : "rgba(110, 231, 183, 0.28)")
                : "rgba(255, 255, 255, 0.12)";
            ctx.lineWidth = 1.0;
            ctx.stroke();

            ctx.fillStyle = isPlaying ? (beatsRemaining === 1 ? "#E9D5A1" : "#A7F3D0") : "#CBD5E1";
            ctx.font = `500 ${compactTop ? "10.5" : "11.5"}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(
                isPlaying ? `Count-in · ${beatsRemaining}` : `Ready · ${totalBeats}-beat lead-in`,
                bannerX + bannerW / 2,
                bannerY + bannerH / 2 + 0.3
            );
        } else if (vocalDriftState && vocalDriftState.active && w >= 660) {
            // Non-punitive calm slate pitch-guidance whisper (ZERO harsh red!)
            const dirTxt = vocalDriftState.direction > 0 ? "↓ Relax pitch slightly" : "↑ Lift pitch slightly";
            const bannerW = 156;
            const driftH = compactTop ? 20 : 22;
            const bannerX = (w - bannerW) / 2;
            const bannerY = (h - driftH) / 2;

            ctx.fillStyle = "rgba(15, 20, 30, 0.72)";
            ctx.beginPath();
            this.drawPill(ctx, bannerX, bannerY, bannerW, driftH, driftH / 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
            ctx.lineWidth = 0.9;
            ctx.stroke();

            ctx.fillStyle = "#94A3B8";
            ctx.font = "500 10.5px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(dirTxt, bannerX + bannerW / 2, bannerY + driftH / 2 + 0.3);
        }

        // 4. Compact Top-Right Live Swara + Cents + Ornament Mini Tuner Capsule
        if (this.tunerState && this.tunerState.active && w >= 560) {
            this._drawMiniVocalTunerCapsule(ctx, w - 102, h);
        }

        // 5. Poised Tabular Ivory Score & Streak on Far Right
        ctx.textAlign = "right";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#E2E8F0";
        ctx.font = `600 ${compactTop ? "13" : "15"}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
        ctx.fillText((score || 0).toLocaleString("en-US"), w - 18, compactTop ? 13.5 : 18);

        ctx.fillStyle = "rgba(148, 163, 184, 0.74)";
        ctx.font = `500 ${compactTop ? "9.5" : "10.5"}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
        ctx.fillText(`Streak ${streak || 0}`, w - 18, compactTop ? 25.5 : 32);

        ctx.restore();
    }

    _drawMiniVocalTunerCapsule(ctx, rightEdgeX, barH) {
        const t = this.tunerState;
        const hasOrnament = t.isVoiced && t.ornament && t.ornament !== "steady";
        const capW = hasOrnament ? 168 : 138;
        const capH = barH < 36 ? 20 : 24;
        const capX = rightEdgeX - capW;
        const capY = (barH - capH) / 2;

        const voiced = Boolean(t.isVoiced && t.swaraOffset !== null);
        const cents = _clamp(t.cents || 0, -50, 50);
        const inTune = voiced && Math.abs(cents) <= 18;

        ctx.save();
        ctx.fillStyle = "rgba(15, 21, 31, 0.82)";
        ctx.beginPath();
        this.drawPill(ctx, capX, capY, capW, capH, 12);
        ctx.fill();
        ctx.strokeStyle = inTune
            ? "rgba(110, 231, 183, 0.38)"
            : (voiced ? "rgba(226, 201, 138, 0.28)" : "rgba(255, 255, 255, 0.10)");
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // Live pulse dot
        ctx.beginPath();
        ctx.arc(capX + 10, capY + capH / 2, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = inTune ? "#6EE7B7" : (voiced ? "#E2C98A" : "#64748B");
        ctx.fill();

        // Detected Swara label
        const swaraDisp = voiced ? (t.swaraName || "--") : "--";
        ctx.fillStyle = voiced ? "#EEF2F6" : "#64748B";
        ctx.font = "600 10.5px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(swaraDisp, capX + 18, capY + capH / 2 + 0.3);

        // Mini cents track (-50¢ .. 0 .. +50¢)
        const trackX = capX + 48;
        const trackW = 46;
        const trackY = capY + capH / 2;
        ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(trackX, trackY);
        ctx.lineTo(trackX + trackW, trackY);
        ctx.stroke();

        const centerTickX = trackX + trackW / 2;
        ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(centerTickX, trackY - 4);
        ctx.lineTo(centerTickX, trackY + 4);
        ctx.stroke();

        if (voiced) {
            const pipX = centerTickX + (cents / 50) * (trackW * 0.46);
            ctx.beginPath();
            ctx.arc(pipX, trackY, 3.0, 0, Math.PI * 2);
            ctx.fillStyle = inTune ? "#6EE7B7" : "#E2C98A";
            ctx.fill();

            // Signed numeric cents readout
            const signStr = cents > 0 ? `+${cents}¢` : `${cents}¢`;
            ctx.fillStyle = inTune ? "#A7F3D0" : "#E9D5A1";
            ctx.font = "500 9.5px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(signStr, trackX + trackW + 5, trackY + 0.3);

            if (hasOrnament) {
                const ornShort = t.ornament === "vibrato" ? "vib" : (t.ornament === "andolan" ? "and" : t.ornament.slice(0, 5));
                ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
                ctx.font = "600 8.5px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
                ctx.textAlign = "right";
                ctx.fillText(ornShort, capX + capW - 8, trackY + 0.3);
            }
        } else {
            ctx.fillStyle = "rgba(148, 163, 184, 0.50)";
            ctx.font = "500 9.5px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
            ctx.textAlign = "left";
            ctx.fillText("0¢", trackX + trackW + 6, trackY + 0.3);
        }

        ctx.restore();
    }

    /* ======================================================================
       Non-Punitive Feedback Layer (Calm Ripples, Dust Motes, Whisper Labels, Ghost Rings)
       ====================================================================== */

    _renderEffects(ctx, layout) {
        const now = _nowMs();
        const { playheadX, pillHalfH } = layout;

        // 1. Calm muted-slate hollow ghost rings on off-target Swara pad taps (zero harsh red!)
        for (let i = this.ghostMarks.length - 1; i >= 0; i--) {
            const gm = this.ghostMarks[i];
            const elapsed = now - gm.createdAt;
            const dur = gm.duration || 360;
            if (elapsed > dur) {
                this.ghostMarks.splice(i, 1);
                continue;
            }
            const t = elapsed / dur;
            const alpha = 0.44 * (1 - t) * (1 - t);
            const gy = this._swaraOffsetToY(gm.swaraOffset || 0, layout);
            const ringR = pillHalfH * (0.85 + 0.2 * t);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = "#94A3B8";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(playheadX, gy, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 2. Calm concentric hit ripples
        for (let i = this.ripples.length - 1; i >= 0; i--) {
            const rp = this.ripples[i];
            const elapsed = now - rp.createdAt;
            const dur = rp.duration || 480;
            if (elapsed > dur) {
                this.ripples.splice(i, 1);
                continue;
            }
            const t = elapsed / dur;
            const easeOut = 1 - Math.pow(1 - t, 2.3);
            const r1 = pillHalfH + 3 + easeOut * 18;
            const r2 = pillHalfH + easeOut * 10;
            const alpha = 0.42 * (1 - t);

            ctx.save();
            ctx.strokeStyle = rp.color;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, r1, 0, Math.PI * 2);
            ctx.stroke();

            ctx.globalAlpha = alpha * 0.52;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, r2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 3. Delicate ascending dust motes
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.alpha -= p.decay;
            if (p.alpha <= 0) {
                this.particles.splice(i, 1);
                continue;
            }
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 4. Deduplicated Frosted-Obsidian Sentence-Case Feedback Pill Popups (positive only)
        const isCompactStage = Boolean(layout.isCompactH) || (layout.h || 380) < 220;
        const popupFontPx = isCompactStage ? 13.5 : 15.5;
        const popupPillH = isCompactStage ? 24 : 28;
        const popupPadX = isCompactStage ? 10 : 13;
        const popupMinW = isCompactStage ? 56 : 68;
        const minPopupCenterY = (layout.topBarHeight || 40) + popupPillH * 0.5 + 4;

        for (let i = this.hitTexts.length - 1; i >= 0; i--) {
            const hit = this.hitTexts[i];
            const elapsed = now - hit.createdAt;
            const dur = hit.duration || 820;
            if (elapsed > dur) {
                this.hitTexts.splice(i, 1);
                continue;
            }
            const t = _clamp(elapsed / dur, 0, 1);
            const fadeIn = Math.min(1, t / 0.12);
            const fadeOut = t <= 0.58 ? 1 : (1 - Math.pow((t - 0.58) / 0.42, 1.5));
            const alpha = 0.96 * fadeIn * fadeOut;
            const scale = t < 0.16 ? (0.90 + 0.12 * Math.sin((t / 0.16) * Math.PI * 0.68)) : 1.0;
            const liftOffset = (1 - Math.pow(1 - t, 2)) * 14;
            const liftY = Math.max(minPopupCenterY, hit.y - liftOffset);
            const displayLabel = _formatFeedbackLabel(hit.text);
            const pal = VOCAL_FEEDBACK_PALETTE[hit.tier] || VOCAL_FEEDBACK_PALETTE.good;
            const glowRgb = hit.glowRgb || pal.glowRgb;

            ctx.save();
            ctx.globalAlpha = alpha;
            const curFontPx = Number((popupFontPx * scale).toFixed(1));
            const curPillH = popupPillH * scale;

            ctx.font = `700 ${curFontPx}px Inter, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif`;
            const textW = ctx.measureText ? ctx.measureText(displayLabel).width : displayLabel.length * (curFontPx * 0.58);
            const pillW = Math.max(popupMinW * scale, textW + popupPadX * 2 * scale);
            const pillX = hit.x - pillW * 0.5;
            const pillY = liftY - curPillH * 0.5;

            ctx.shadowColor = "rgba(4, 7, 14, 0.58)";
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 3;
            ctx.fillStyle = "rgba(11, 16, 26, 0.90)";
            ctx.beginPath();
            this.drawPill(ctx, pillX, pillY, pillW, curPillH, curPillH * 0.5);
            ctx.fill();

            ctx.shadowColor = "transparent";
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;
            ctx.strokeStyle = `rgba(${glowRgb}, 0.68)`;
            ctx.lineWidth = 1.25;
            ctx.stroke();

            ctx.fillStyle = hit.color || pal.ripple;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(displayLabel, hit.x, liftY + 0.5);
            ctx.restore();
        }
    }

    drawPill(ctx, x, y, width, height, radius) {
        const r = Math.min(radius, width / 2, height / 2);
        if (ctx.roundRect) {
            ctx.roundRect(x, y, width, height, r);
        } else {
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + width - r, y);
            ctx.quadraticCurveTo(x + width, y, x + width, y + r);
            ctx.lineTo(x + width, y + height - r);
            ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
            ctx.lineTo(x + r, y + height);
            ctx.quadraticCurveTo(x, y + height, x, y + height - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
        }
    }
}

// Alias matching docs/VOCAL_ARCHITECTURE_PLAN.md §1.1 while keeping VocalPitchRenderer primary
export const VocalCanvasRenderer = VocalPitchRenderer;
