/**
 * Interactive Acoustic Guitar Tuner Modal & 60 FPS Retina Canvas Dial (`GuitarTunerModal`)
 * =========================================================================================
 * Conservatory-grade 6-string Steel-String Acoustic Guitar Tuner crafted in Learn Music's
 * Studio Obsidian & Acoustic Ivory aesthetic (zero neon glow, zero harsh red hexes,
 * zero alert/confirm).
 *
 * Features:
 *   - 6 Guitar Tuning Presets (Standard EADGBE, Drop D, Half-Step Down Eb, DADGAD,
 *     Open G, Open D) plus full Chromatic mode (A1..D6, 55–1200 Hz) and A4 calibration
 *     (430–450 Hz).
 *   - Physically accurate 3+3 Dreadnought/OM Acoustic Guitar Headstock SVG
 *     (Left lower→upper: 6 E2, 5 A2, 4 D3; Right upper→lower: 3 G3, 2 B3, 1 E4)
 *     with warm phosphor-bronze wound bass vs bright plain steel treble strings,
 *     interactive tap-to-lock + reference pluck pegs, live vibrating string highlight,
 *     and sage tuned checkmarks.
 *   - 60 FPS High-DPI Canvas precision needle dial (-50¢ .. 0 .. +50¢), ±4¢ sage
 *     sweet-spot arc, circular 550 ms hold-to-lock confirmation halo, subtle completion
 *     ripples, and scrolling 3.5-second live pitch stability trace ribbon.
 *   - Self-hearing suppression while playing synthetic reference tones or in-tune chimes.
 *   - Seamless Browser & Android WebView lifecycle (hardware Back, onPause, WakeLock).
 */

import {
    GuitarTunerEngine,
    GUITAR_TUNING_PRESETS
} from "./tuner_dsp.js";

const TUNER_SETTINGS_STORAGE_KEY = "music_learner_guitar_tuner_settings_v1";
const EXTRA_STYLE_ID = "gtr-tuner-extra-styles";

// Calm Studio Obsidian & Acoustic Ivory status palette (zero harsh red hexes)
const STATUS_COLORS = {
    idle:           { primary: "#94A3B8", glow: "rgba(148, 163, 184, 0.22)", soft: "#CBD5E1" },
    in_tune:        { primary: "#6EE7B7", glow: "rgba(110, 231, 183, 0.42)", soft: "#A7F3D0" },
    slightly_flat:  { primary: "#E9D5A1", glow: "rgba(233, 213, 161, 0.34)", soft: "#F5E7C1" },
    slightly_sharp: { primary: "#E9D5A1", glow: "rgba(233, 213, 161, 0.34)", soft: "#F5E7C1" },
    too_low:        { primary: "#93C5FD", glow: "rgba(147, 197, 253, 0.34)", soft: "#BFDBFE" },
    too_high:       { primary: "#DDA7A7", glow: "rgba(221, 167, 167, 0.34)", soft: "#F0C4C4" }
};

// Wound phosphor-bronze bass (strings 6..3: idx 0..3) vs plain bright steel (strings 2..1: idx 4..5)
const REST_STRING_STROKES = [
    "rgba(217, 170, 112, 0.62)",
    "rgba(217, 170, 112, 0.56)",
    "rgba(214, 174, 122, 0.52)",
    "rgba(210, 178, 134, 0.48)",
    "rgba(226, 232, 240, 0.52)",
    "rgba(232, 238, 246, 0.48)"
];

const GTR_TUNER_EXTRA_CSS = `
.gtr-tuner-card {
    width: min(94vw, 856px);
}
.gtr-tuner-body {
    grid-template-columns: minmax(292px, 342px) 1fr;
}
.gtr-headstock-stage {
    grid-template-columns: 78px 1fr 78px;
    gap: 5px;
}
.gtr-pegs-col {
    gap: 9px;
    padding: 12px 0 34px;
}
.gtr-peg-btn {
    padding: 5.5px 4px;
    border-radius: 9px;
}
.gtr-peg-btn .uku-peg-note {
    font-size: 13.5px;
}
.gtr-peg-btn .uku-peg-hz {
    font-size: 9px;
}
.gtr-peg-btn.is-wound {
    border-left: 2px solid rgba(217, 170, 112, 0.45);
}
.gtr-peg-btn.is-plain {
    border-right: 2px solid rgba(226, 232, 240, 0.32);
}
.gtr-headstock-svg {
    max-width: 158px;
}
@media (max-width: 900px) {
    .gtr-tuner-body {
        grid-template-columns: 1fr;
    }
}
@media (max-height: 520px) and (orientation: landscape) {
    .gtr-tuner-body {
        grid-template-columns: minmax(236px, 282px) 1fr;
    }
    .gtr-headstock-stage {
        grid-template-columns: 64px 1fr 64px;
    }
    .gtr-pegs-col {
        gap: 5px;
        padding: 4px 0 16px;
    }
    .gtr-peg-btn {
        padding: 3px 3px;
    }
    .gtr-peg-btn .uku-peg-note {
        font-size: 11.5px;
    }
    .gtr-peg-btn .uku-peg-hz {
        font-size: 8.5px;
    }
    .gtr-headstock-svg {
        max-width: 112px;
    }
}
`;

function _nowMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
        return performance.now();
    }
    return Date.now();
}

function _clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function _escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function _formatMusicalSymbol(str) {
    return String(str ?? "")
        .replace(/#/g, "♯")
        .replace(/([A-G])b/g, "$1♭");
}

export class GuitarTunerModal {
    constructor(synth, mic, options = {}) {
        this.synth = synth || null;
        this.mic = mic || null;
        this.onOpenChange = typeof options.onOpenChange === "function" ? options.onOpenChange : null;
        this.onSensitivityChange = typeof options.onSensitivityChange === "function" ? options.onSensitivityChange : null;

        const saved = this._loadSettings();
        this.chimeEnabled = saved.chimeEnabled !== undefined ? Boolean(saved.chimeEnabled) : true;
        this.engine = new GuitarTunerEngine({
            sampleRate: this.mic?.ctx?.sampleRate || options.sampleRate || 48000,
            presetId: saved.presetId || "standard",
            a4Hz: saved.a4Hz || 440,
            mode: saved.mode === "chromatic" ? "chromatic" : "auto",
            profile: options.profile || null,
            sensitivity: typeof this.mic?._sensitivity === "number" ? this.mic._sensitivity : 0.75
        });

        this.isOpen = false;
        this.dom = {};
        this.canvas = null;
        this.ctx = null;
        this.canvasWidth = 420;
        this.canvasHeight = 250;

        // Animation & live state
        this.latestReading = this.engine._idleResult(0, _nowMs());
        this.displayCents = 0;
        this.displayLockProgress = 0;
        this.pitchHistory = []; // { timeMs, cents, status }
        this.lockRipples = [];  // { createdAt, duration }
        this.liveVolumePercent = 0;

        this._rafId = null;
        this._lastDrawMs = _nowMs();
        this._suppressMicUntilMs = 0;
        this._suppressBannerText = null;
        this._playAllTimers = [];
        this._micWasListeningOnOpen = false;
        this._boundKeyDown = (e) => this._handleKeyDown(e);
        this._boundResize = () => this._resizeCanvas();
    }

    _ensureExtraStyles() {
        if (typeof document === "undefined" || !document.head || typeof document.createElement !== "function") {
            return;
        }
        if (typeof document.getElementById === "function" && document.getElementById(EXTRA_STYLE_ID)) {
            return;
        }
        const styleEl = document.createElement("style");
        styleEl.id = EXTRA_STYLE_ID;
        styleEl.textContent = GTR_TUNER_EXTRA_CSS;
        if (typeof document.head.appendChild === "function") {
            document.head.appendChild(styleEl);
        }
    }

    _loadSettings() {
        try {
            if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") {
                const raw = localStorage.getItem(TUNER_SETTINGS_STORAGE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === "object") {
                        return parsed;
                    }
                }
            }
        } catch (_err) {}
        return {};
    }

    _saveSettings() {
        try {
            if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.setItem === "function") {
                localStorage.setItem(TUNER_SETTINGS_STORAGE_KEY, JSON.stringify({
                    presetId: this.engine.preset.id,
                    a4Hz: this.engine.a4Hz,
                    chimeEnabled: this.chimeEnabled,
                    mode: this.engine.mode === "chromatic" ? "chromatic" : "auto"
                }));
            }
        } catch (_err) {}
    }

    getPreset() {
        return this.engine.preset;
    }

    reloadProfile(profile) {
        this.engine.reloadProfile(profile);
    }

    setPreset(presetId) {
        const preset = this.engine.setPreset(presetId);
        this._clearPlayAllTimers();
        this.pitchHistory = [];
        this.displayCents = 0;
        this.displayLockProgress = 0;
        this.latestReading = this.engine._idleResult(0, _nowMs());
        this._saveSettings();
        this._syncAllUI();
        return preset;
    }

    setA4Hz(hz) {
        const val = this.engine.setA4Hz(hz);
        this.latestReading = this.engine._idleResult(0, _nowMs());
        this._saveSettings();
        this._syncAllUI();
        return val;
    }

    setMode(mode, stringIndex = null) {
        const res = this.engine.setMode(mode, stringIndex);
        this.latestReading = this.engine._idleResult(0, _nowMs());
        this._saveSettings();
        this._syncAllUI();
        return res;
    }

    setSensitivity(level) {
        const clamped = _clamp(Number(level) || 0.75, 0.05, 1.0);
        this.engine.setSensitivity(clamped);
        if (this.dom.gateSlider) {
            this.dom.gateSlider.value = String(Math.round(clamped * 100));
        }
    }

    _buildModalDom() {
        if (typeof document === "undefined" || !document.body || typeof document.createElement !== "function") {
            return;
        }
        if (this.dom.overlay) return;
        this._ensureExtraStyles();

        const overlay = document.createElement("div");
        overlay.id = "guitarTunerModal";
        overlay.className = "modal-overlay uku-tuner-overlay gtr-tuner-overlay";
        overlay.style.display = "none";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "gtrTunerTitle");

        const presetOptionsHtml = GUITAR_TUNING_PRESETS.map((p) => (
            `<option value="${_escapeHtml(p.id)}">${_escapeHtml(p.name)} (${_escapeHtml(p.shortLabel)})</option>`
        )).join("");

        overlay.innerHTML = `
            <div class="uku-tuner-card gtr-tuner-card">
                <div class="uku-tuner-header gtr-tuner-header">
                    <div class="uku-tuner-title-group">
                        <span class="uku-tuner-icon" aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M9 3v7a3 3 0 0 0 6 0V3"></path>
                                <line x1="12" y1="13" x2="12" y2="21"></line>
                                <circle cx="12" cy="21" r="1"></circle>
                            </svg>
                        </span>
                        <div class="uku-tuner-title-text">
                            <div class="uku-tuner-title-row">
                                <h2 id="gtrTunerTitle" class="uku-tuner-title">Guitar Tuner</h2>
                                <span id="gtrTunerPresetBadge" class="uku-tuner-badge">E·A·D·G·B·E</span>
                            </div>
                            <span id="gtrTunerPresetSub" class="uku-tuner-subtitle">Standard 6-String Acoustic (EADGBE)</span>
                        </div>
                    </div>

                    <div class="uku-tuner-header-controls">
                        <select id="gtrTunerPresetSelect" class="uku-tuner-select" aria-label="Guitar Tuning Preset">
                            ${presetOptionsHtml}
                        </select>

                        <div class="uku-tuner-mode-group" role="group" aria-label="Tuner Mode">
                            <button id="btnGtrTunerAuto" type="button" class="uku-tuner-mode-btn active" aria-pressed="true" title="Automatically detect which open string you pluck (Shortcut: A)">Auto</button>
                            <button id="btnGtrTunerChromatic" type="button" class="uku-tuner-mode-btn" aria-pressed="false" title="Chromatic tuner across A1–D6 for capos or 12th-fret intonation (Shortcut: C)">Chromatic</button>
                        </div>

                        <div class="uku-tuner-a4-stepper" title="Reference Pitch A4 Calibration (430–450 Hz · Click Hz to reset to 440)">
                            <button id="btnGtrTunerA4Down" type="button" class="uku-a4-btn" aria-label="Lower A4 Reference Pitch">−</button>
                            <button id="btnGtrTunerA4Val" type="button" class="uku-a4-val" title="Reset A4 to 440 Hz">440 Hz</button>
                            <button id="btnGtrTunerA4Up" type="button" class="uku-a4-btn" aria-label="Raise A4 Reference Pitch">+</button>
                        </div>

                        <button id="btnGtrTunerClose" type="button" class="btn-close-modal" title="Close Guitar Tuner (Esc)" aria-label="Close Guitar Tuner">✕</button>
                    </div>
                </div>

                <div class="uku-tuner-body gtr-tuner-body">
                    <!-- Left Column: Physically Accurate 3+3 Acoustic Guitar Headstock & Peg Controls -->
                    <div class="uku-tuner-headstock-panel gtr-tuner-headstock-panel">
                        <div class="uku-headstock-stage gtr-headstock-stage">
                            <!-- Left Pegs (Upper→Lower): 4 D3 (idx 2), 5 A2 (idx 1), 6 E2 (idx 0) -->
                            <div class="uku-pegs-col gtr-pegs-col pegs-left">
                                <button type="button" class="uku-peg-btn gtr-peg-btn is-wound" data-tuner-string="2" id="gtrPegBtn2" title="String 4 (Wound) · Click to lock &amp; hear reference tone (Shortcut: 3)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">4</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="gtrPegNote2">D3</span>
                                    <span class="uku-peg-hz" id="gtrPegHz2">146.8 Hz</span>
                                </button>
                                <button type="button" class="uku-peg-btn gtr-peg-btn is-wound" data-tuner-string="1" id="gtrPegBtn1" title="String 5 (Wound) · Click to lock &amp; hear reference tone (Shortcut: 2)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">5</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="gtrPegNote1">A2</span>
                                    <span class="uku-peg-hz" id="gtrPegHz1">110.0 Hz</span>
                                </button>
                                <button type="button" class="uku-peg-btn gtr-peg-btn is-wound" data-tuner-string="0" id="gtrPegBtn0" title="String 6 (Low E Wound) · Click to lock &amp; hear reference tone (Shortcut: 1)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">6</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="gtrPegNote0">E2</span>
                                    <span class="uku-peg-hz" id="gtrPegHz0">82.4 Hz</span>
                                </button>
                            </div>

                            <!-- Center Inline SVG Classic 3+3 Acoustic Guitar Headstock -->
                            <div class="uku-headstock-svg-wrap" aria-hidden="true">
                                <svg class="uku-headstock-svg gtr-headstock-svg" viewBox="0 0 168 256" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <defs>
                                        <linearGradient id="gtrWoodGrad" x1="0" y1="0" x2="1" y2="1">
                                            <stop offset="0%" stop-color="#241D24"/>
                                            <stop offset="52%" stop-color="#18131A"/>
                                            <stop offset="100%" stop-color="#100D14"/>
                                        </linearGradient>
                                        <linearGradient id="gtrNutGrad" x1="0" y1="0" x2="1" y2="0">
                                            <stop offset="0%" stop-color="#B9AC93"/>
                                            <stop offset="50%" stop-color="#F2EBD9"/>
                                            <stop offset="100%" stop-color="#B9AC93"/>
                                        </linearGradient>
                                    </defs>

                                    <!-- 3+3 Tuning Machine Shafts connecting buttons to capstan posts -->
                                    <rect x="6" y="54" width="32" height="5.5" rx="2.75" fill="#2A3142" stroke="rgba(226,201,138,0.24)" stroke-width="0.9"/>
                                    <rect x="6" y="102" width="32" height="5.5" rx="2.75" fill="#2A3142" stroke="rgba(226,201,138,0.24)" stroke-width="0.9"/>
                                    <rect x="6" y="150" width="32" height="5.5" rx="2.75" fill="#2A3142" stroke="rgba(226,201,138,0.24)" stroke-width="0.9"/>

                                    <rect x="130" y="54" width="32" height="5.5" rx="2.75" fill="#2A3142" stroke="rgba(226,201,138,0.24)" stroke-width="0.9"/>
                                    <rect x="130" y="102" width="32" height="5.5" rx="2.75" fill="#2A3142" stroke="rgba(226,201,138,0.24)" stroke-width="0.9"/>
                                    <rect x="130" y="150" width="32" height="5.5" rx="2.75" fill="#2A3142" stroke="rgba(226,201,138,0.24)" stroke-width="0.9"/>

                                    <!-- Classic Dreadnought/OM 3+3 Acoustic Guitar Headstock Silhouette -->
                                    <path d="M38 18 C58 13, 110 13, 130 18 L136 32 L134 166 C133 184, 124 196, 122 212 L122 254 L46 254 L46 212 C44 196, 35 184, 34 166 L32 32 Z"
                                          fill="url(#gtrWoodGrad)" stroke="rgba(233, 213, 161, 0.30)" stroke-width="1.4"/>

                                    <!-- Subtle Center Conservatory Diamond Rosette Inlay -->
                                    <path d="M84 26 L88.5 33.5 L84 41 L79.5 33.5 Z" fill="rgba(233, 213, 161, 0.44)"/>
                                    <circle cx="84" cy="48" r="1.5" fill="rgba(233, 213, 161, 0.30)"/>

                                    <!-- Rosewood Fretboard Neck Base & Bone Nut -->
                                    <rect x="47" y="216" width="74" height="38" fill="#131018"/>
                                    <rect x="46" y="210" width="76" height="7" rx="2" fill="url(#gtrNutGrad)"/>
                                    <line x1="47" y1="241" x2="121" y2="241" stroke="rgba(226, 201, 138, 0.22)" stroke-width="1.3"/>

                                    <!-- 6 Capstan Posts (Left lower→upper: 0=E2, 1=A2, 2=D3; Right upper→lower: 3=G3, 4=B3, 5=E4) -->
                                    <circle id="gtrPost2" class="uku-svg-post gtr-svg-post" cx="58" cy="57" r="7.5" fill="#0F141F" stroke="rgba(217, 170, 112, 0.48)" stroke-width="1.4"/>
                                    <circle cx="58" cy="57" r="2.6" fill="#CBD5E1" opacity="0.62"/>

                                    <circle id="gtrPost1" class="uku-svg-post gtr-svg-post" cx="55" cy="105" r="7.5" fill="#0F141F" stroke="rgba(217, 170, 112, 0.48)" stroke-width="1.4"/>
                                    <circle cx="55" cy="105" r="2.6" fill="#CBD5E1" opacity="0.62"/>

                                    <circle id="gtrPost0" class="uku-svg-post gtr-svg-post" cx="52" cy="153" r="7.5" fill="#0F141F" stroke="rgba(217, 170, 112, 0.48)" stroke-width="1.4"/>
                                    <circle cx="52" cy="153" r="2.6" fill="#CBD5E1" opacity="0.62"/>

                                    <circle id="gtrPost3" class="uku-svg-post gtr-svg-post" cx="110" cy="57" r="7.5" fill="#0F141F" stroke="rgba(217, 170, 112, 0.48)" stroke-width="1.4"/>
                                    <circle cx="110" cy="57" r="2.6" fill="#CBD5E1" opacity="0.62"/>

                                    <circle id="gtrPost4" class="uku-svg-post gtr-svg-post" cx="113" cy="105" r="7.5" fill="#0F141F" stroke="rgba(226, 232, 240, 0.44)" stroke-width="1.4"/>
                                    <circle cx="113" cy="105" r="2.6" fill="#CBD5E1" opacity="0.62"/>

                                    <circle id="gtrPost5" class="uku-svg-post gtr-svg-post" cx="116" cy="153" r="7.5" fill="#0F141F" stroke="rgba(226, 232, 240, 0.44)" stroke-width="1.4"/>
                                    <circle cx="116" cy="153" r="2.6" fill="#CBD5E1" opacity="0.62"/>

                                    <!-- 6 Physical Strings: 4 Wound Bronze Bass (0..3) + 2 Plain Steel Treble (4..5) -->
                                    <path id="gtrSvgString0" class="uku-svg-string gtr-svg-string is-wound" d="M54 254 L54 213 L52 153" stroke="rgba(217, 170, 112, 0.62)" stroke-width="2.65" stroke-linecap="round"/>
                                    <path id="gtrSvgString1" class="uku-svg-string gtr-svg-string is-wound" d="M66 254 L66 213 L55 105" stroke="rgba(217, 170, 112, 0.56)" stroke-width="2.30" stroke-linecap="round"/>
                                    <path id="gtrSvgString2" class="uku-svg-string gtr-svg-string is-wound" d="M78 254 L78 213 L58 57"  stroke="rgba(214, 174, 122, 0.52)" stroke-width="1.95" stroke-linecap="round"/>
                                    <path id="gtrSvgString3" class="uku-svg-string gtr-svg-string is-wound" d="M90 254 L90 213 L110 57" stroke="rgba(210, 178, 134, 0.48)" stroke-width="1.65" stroke-linecap="round"/>
                                    <path id="gtrSvgString4" class="uku-svg-string gtr-svg-string is-plain" d="M102 254 L102 213 L113 105" stroke="rgba(226, 232, 240, 0.52)" stroke-width="1.38" stroke-linecap="round"/>
                                    <path id="gtrSvgString5" class="uku-svg-string gtr-svg-string is-plain" d="M114 254 L114 213 L116 153" stroke="rgba(232, 238, 246, 0.48)" stroke-width="1.12" stroke-linecap="round"/>

                                    <!-- Nut String Order Labels (6 5 4 3 2 1 -> E A D G B E) -->
                                    <text x="54"  y="233" text-anchor="middle" fill="#D9AA70" font-size="8" font-weight="600" id="gtrNutLbl0">E</text>
                                    <text x="66"  y="233" text-anchor="middle" fill="#D9AA70" font-size="8" font-weight="600" id="gtrNutLbl1">A</text>
                                    <text x="78"  y="233" text-anchor="middle" fill="#D9AA70" font-size="8" font-weight="600" id="gtrNutLbl2">D</text>
                                    <text x="90"  y="233" text-anchor="middle" fill="#D9AA70" font-size="8" font-weight="600" id="gtrNutLbl3">G</text>
                                    <text x="102" y="233" text-anchor="middle" fill="#CBD5E1" font-size="8" font-weight="600" id="gtrNutLbl4">B</text>
                                    <text x="114" y="233" text-anchor="middle" fill="#CBD5E1" font-size="8" font-weight="600" id="gtrNutLbl5">E</text>
                                </svg>
                            </div>

                            <!-- Right Pegs (Upper→Lower): 3 G3 (idx 3), 2 B3 (idx 4), 1 E4 (idx 5) -->
                            <div class="uku-pegs-col gtr-pegs-col pegs-right">
                                <button type="button" class="uku-peg-btn gtr-peg-btn is-wound" data-tuner-string="3" id="gtrPegBtn3" title="String 3 (Wound) · Click to lock &amp; hear reference tone (Shortcut: 4)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">3</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="gtrPegNote3">G3</span>
                                    <span class="uku-peg-hz" id="gtrPegHz3">196.0 Hz</span>
                                </button>
                                <button type="button" class="uku-peg-btn gtr-peg-btn is-plain" data-tuner-string="4" id="gtrPegBtn4" title="String 2 (Plain Steel) · Click to lock &amp; hear reference tone (Shortcut: 5)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">2</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="gtrPegNote4">B3</span>
                                    <span class="uku-peg-hz" id="gtrPegHz4">246.9 Hz</span>
                                </button>
                                <button type="button" class="uku-peg-btn gtr-peg-btn is-plain" data-tuner-string="5" id="gtrPegBtn5" title="String 1 (High E Plain Steel) · Click to lock &amp; hear reference tone (Shortcut: 6)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">1</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="gtrPegNote5">E4</span>
                                    <span class="uku-peg-hz" id="gtrPegHz5">329.6 Hz</span>
                                </button>
                            </div>
                        </div>

                        <div class="uku-headstock-actions">
                            <button id="btnGtrTunerPluck" type="button" class="uku-tuner-action-btn" title="Pluck reference tone for active string (Shortcut: P)">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                                    <path d="M15.5 8.5a5 5 0 0 1 0 7"></path>
                                </svg>
                                <span>Pluck Tone</span>
                            </button>
                            <button id="btnGtrTunerPlayAll" type="button" class="uku-tuner-action-btn" title="Hear all 6 open strings in sequence (6 → 5 → 4 → 3 → 2 → 1)">
                                <span>Play All</span>
                            </button>
                            <button id="btnGtrTunerReset" type="button" class="uku-tuner-action-btn subtle" title="Reset tuned string checkmarks">
                                <span>Reset ✓</span>
                            </button>
                        </div>

                        <div id="gtrTunerLockHint" class="uku-headstock-hint">
                            Tap any peg to lock that string &amp; hear its reference tone
                        </div>
                    </div>

                    <!-- Right Column: 60 FPS Precision Meter, Readout & Guidance -->
                    <div class="uku-tuner-meter-panel">
                        <div class="uku-tuner-canvas-wrap">
                            <canvas id="guitarTunerCanvas" class="uku-tuner-canvas"></canvas>
                        </div>

                        <div id="gtrTunerGuidance" class="uku-tuner-guidance is-idle" aria-live="polite">
                            <span id="gtrTunerGuidanceDot" class="uku-guidance-dot"></span>
                            <span id="gtrTunerGuidanceText" class="uku-guidance-text">Pluck any open string (E·A·D·G·B·E)</span>
                        </div>

                        <div id="gtrTunerAllBanner" class="uku-tuner-all-banner" style="display: none;">
                            <span class="uku-all-tuned-text">✓ All 6 Strings In Tune — Ready to Play</span>
                            <button id="btnGtrTunerDone" type="button" class="uku-all-tuned-btn">Start Playing →</button>
                        </div>

                        <div class="uku-tuner-footer-bar">
                            <button id="btnGtrTunerMic" type="button" class="btn-mic uku-tuner-mic-btn" title="Toggle Microphone Listening">
                                <span class="mic-dot"></span>
                                <span id="gtrTunerMicLabel">Enable Mic</span>
                            </button>

                            <div class="uku-tuner-vu-group" title="Live Microphone Input Level &amp; Noise Gate">
                                <div class="uku-tuner-vu-track">
                                    <div id="gtrTunerVuBar" class="uku-tuner-vu-fill"></div>
                                </div>
                                <span class="sens-label">Gate</span>
                                <input id="gtrTunerGateSlider" type="range" min="1" max="100" value="75" class="sens-slider" aria-label="Tuner Microphone Noise Gate">
                            </div>

                            <button id="btnGtrTunerChime" type="button" class="uku-tuner-chime-btn active" aria-pressed="true" title="Play a soft conservatory chime when a string locks in tune">
                                <span>Chime ON</span>
                            </button>
                        </div>

                        <div class="uku-tuner-shortcuts-bar">
                            <span><kbd>1</kbd>–<kbd>6</kbd> String Tone</span>
                            <span class="hint-sep">·</span>
                            <span><kbd>P</kbd> Pluck</span>
                            <span class="hint-sep">·</span>
                            <span><kbd>A</kbd> Auto</span>
                            <span class="hint-sep">·</span>
                            <span><kbd>C</kbd> Chromatic</span>
                            <span class="hint-sep">·</span>
                            <span><kbd>Esc</kbd> Close</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
        this.dom = {
            overlay,
            presetBadge: overlay.querySelector("#gtrTunerPresetBadge"),
            presetSub: overlay.querySelector("#gtrTunerPresetSub"),
            presetSelect: overlay.querySelector("#gtrTunerPresetSelect"),
            btnAuto: overlay.querySelector("#btnGtrTunerAuto"),
            btnChromatic: overlay.querySelector("#btnGtrTunerChromatic"),
            btnA4Down: overlay.querySelector("#btnGtrTunerA4Down"),
            btnA4Val: overlay.querySelector("#btnGtrTunerA4Val"),
            btnA4Up: overlay.querySelector("#btnGtrTunerA4Up"),
            btnClose: overlay.querySelector("#btnGtrTunerClose"),
            pegBtns: [0, 1, 2, 3, 4, 5].map((i) => overlay.querySelector(`#gtrPegBtn${i}`)),
            pegNotes: [0, 1, 2, 3, 4, 5].map((i) => overlay.querySelector(`#gtrPegNote${i}`)),
            pegHzs: [0, 1, 2, 3, 4, 5].map((i) => overlay.querySelector(`#gtrPegHz${i}`)),
            svgStrings: [0, 1, 2, 3, 4, 5].map((i) => overlay.querySelector(`#gtrSvgString${i}`)),
            svgPosts: [0, 1, 2, 3, 4, 5].map((i) => overlay.querySelector(`#gtrPost${i}`)),
            nutLabels: [0, 1, 2, 3, 4, 5].map((i) => overlay.querySelector(`#gtrNutLbl${i}`)),
            btnPluck: overlay.querySelector("#btnGtrTunerPluck"),
            btnPlayAll: overlay.querySelector("#btnGtrTunerPlayAll"),
            btnReset: overlay.querySelector("#btnGtrTunerReset"),
            lockHint: overlay.querySelector("#gtrTunerLockHint"),
            canvas: overlay.querySelector("#guitarTunerCanvas"),
            guidanceWrap: overlay.querySelector("#gtrTunerGuidance"),
            guidanceDot: overlay.querySelector("#gtrTunerGuidanceDot"),
            guidanceText: overlay.querySelector("#gtrTunerGuidanceText"),
            allBanner: overlay.querySelector("#gtrTunerAllBanner"),
            btnDone: overlay.querySelector("#btnGtrTunerDone"),
            btnMic: overlay.querySelector("#btnGtrTunerMic"),
            micLabel: overlay.querySelector("#gtrTunerMicLabel"),
            vuBar: overlay.querySelector("#gtrTunerVuBar"),
            gateSlider: overlay.querySelector("#gtrTunerGateSlider"),
            btnChime: overlay.querySelector("#btnGtrTunerChime")
        };

        this.canvas = this.dom.canvas;
        this.ctx = this.canvas && typeof this.canvas.getContext === "function" ? this.canvas.getContext("2d") : null;
        this._bindEvents();
        this._syncAllUI();
    }

    _bindEvents() {
        const d = this.dom;
        if (!d.overlay) return;

        d.btnClose?.addEventListener("click", () => this.close());
        d.btnDone?.addEventListener("click", () => this.close());
        d.overlay.addEventListener("click", (e) => {
            if (e.target === d.overlay) this.close();
        });

        d.presetSelect?.addEventListener("change", (e) => {
            this.setPreset(e.target.value);
        });

        d.btnAuto?.addEventListener("click", () => {
            this.setMode("auto");
        });

        d.btnChromatic?.addEventListener("click", () => {
            this.setMode("chromatic");
        });

        d.btnA4Down?.addEventListener("click", () => {
            this.setA4Hz(this.engine.a4Hz - 1);
        });
        d.btnA4Up?.addEventListener("click", () => {
            this.setA4Hz(this.engine.a4Hz + 1);
        });
        d.btnA4Val?.addEventListener("click", () => {
            this.setA4Hz(440);
        });

        d.pegBtns.forEach((btn, idx) => {
            if (!btn) return;
            btn.addEventListener("click", () => {
                this.selectAndPlayString(idx);
            });
        });

        d.btnPluck?.addEventListener("click", () => {
            const idx = this.engine.mode === "manual" && this.engine.manualStringIndex !== null
                ? this.engine.manualStringIndex
                : (this.latestReading?.targetStringIndex ?? 0);
            this.playStringReference(idx);
        });

        d.btnPlayAll?.addEventListener("click", () => {
            this.playAllStrings();
        });

        d.btnReset?.addEventListener("click", () => {
            this.engine.resetTunedStrings();
            this.latestReading = this.engine._idleResult(0, _nowMs());
            this._syncAllUI();
        });

        d.btnMic?.addEventListener("click", async () => {
            await this.toggleMic();
        });

        d.gateSlider?.addEventListener("input", (e) => {
            const level = parseInt(e.target.value, 10) / 100;
            this.engine.setSensitivity(level);
            if (this.mic && typeof this.mic.setSensitivity === "function") {
                this.mic.setSensitivity(level);
            }
            if (this.onSensitivityChange) {
                this.onSensitivityChange(level);
            }
        });

        d.btnChime?.addEventListener("click", () => {
            this.chimeEnabled = !this.chimeEnabled;
            this._saveSettings();
            this._syncChimeUI();
        });
    }

    _handleKeyDown(e) {
        if (!this.isOpen) return;
        const tag = e.target && e.target.tagName ? e.target.tagName : "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
            if (e.code === "Escape") {
                e.preventDefault();
                this.close();
            }
            return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;

        if (e.code === "Escape") {
            e.preventDefault();
            this.close();
        } else if (e.code === "Digit1") {
            e.preventDefault();
            this.selectAndPlayString(0);
        } else if (e.code === "Digit2") {
            e.preventDefault();
            this.selectAndPlayString(1);
        } else if (e.code === "Digit3") {
            e.preventDefault();
            this.selectAndPlayString(2);
        } else if (e.code === "Digit4") {
            e.preventDefault();
            this.selectAndPlayString(3);
        } else if (e.code === "Digit5") {
            e.preventDefault();
            this.selectAndPlayString(4);
        } else if (e.code === "Digit6") {
            e.preventDefault();
            this.selectAndPlayString(5);
        } else if (e.key === "p" || e.key === "P") {
            e.preventDefault();
            const idx = this.engine.mode === "manual" && this.engine.manualStringIndex !== null
                ? this.engine.manualStringIndex
                : (this.latestReading?.targetStringIndex ?? 0);
            this.playStringReference(idx);
        } else if (e.key === "a" || e.key === "A") {
            e.preventDefault();
            this.setMode("auto");
        } else if (e.key === "c" || e.key === "C") {
            e.preventDefault();
            this.setMode("chromatic");
        }
    }

    selectAndPlayString(stringIndex) {
        const idx = _clamp(Math.round(Number(stringIndex) || 0), 0, 5);
        this.setMode("manual", idx);
        this.playStringReference(idx);
    }

    playStringReference(stringIndex, suppressMs = 950) {
        const idx = _clamp(Math.round(Number(stringIndex) || 0), 0, 5);
        const strings = this.engine.getPresetStringsWithFreqs();
        const spec = strings[idx];
        if (!spec) return;

        if (this.synth) {
            if (typeof this.synth.init === "function") this.synth.init();
            if (typeof this.synth.resume === "function") this.synth.resume();
            if (typeof this.synth.playNote === "function") {
                this.synth.playNote(spec.midi, 1.55, 0.88, {
                    string: spec.tabIndex,
                    fret: 0,
                    freqHz: spec.targetFreqHz,
                    ignoreMute: true
                });
            }
        }

        // Suppress speaker self-hearing so the needle never chases our own reference pluck
        this._suppressMicUntilMs = Math.max(this._suppressMicUntilMs, _nowMs() + suppressMs);
        this._suppressBannerText = `Playing reference ${_formatMusicalSymbol(spec.name)} (${spec.targetFreqHz.toFixed(1)} Hz)…`;
        this._syncHeadstockVisuals(idx, "in_tune");
        this._syncGuidanceUI(this.latestReading);
    }

    playAllStrings() {
        this._clearPlayAllTimers();
        const spacingMs = 680;
        for (let i = 0; i < 6; i++) {
            const tid = setTimeout(() => {
                if (!this.isOpen) return;
                this.playStringReference(i, i === 5 ? 950 : 720);
            }, i * spacingMs);
            this._playAllTimers.push(tid);
        }
    }

    _clearPlayAllTimers() {
        for (let i = 0; i < this._playAllTimers.length; i++) {
            clearTimeout(this._playAllTimers[i]);
        }
        this._playAllTimers = [];
    }

    _playInTuneChime(targetFreqHz, allDone = false) {
        if (!this.chimeEnabled || !this.synth) return;
        const ctx = this.synth.ctx || (typeof this.synth.init === "function" ? this.synth.init() : null);
        if (!ctx || typeof ctx.createOscillator !== "function" || typeof ctx.createGain !== "function") return;

        try {
            const now = ctx.currentTime || 0;
            const baseChime = Math.min(1320, Math.max(440, (targetFreqHz || 220) * (targetFreqHz < 160 ? 4.0 : 2.0)));
            const freqs = allDone
                ? [329.63, 440.0, 554.37, 659.25] // Warm open acoustic E/A conservatory arpeggio whisper
                : [baseChime, Math.min(2000, baseChime * 1.5)];

            freqs.forEach((f, idx) => {
                const t0 = now + (allDone ? idx * 0.085 : 0);
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(f, t0);
                const amp = allDone ? 0.075 : (idx === 0 ? 0.082 : 0.034);
                gain.gain.setValueAtTime(0.0001, t0);
                gain.gain.linearRampToValueAtTime(amp, t0 + 0.012);
                gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (allDone ? 0.42 : 0.34));
                osc.connect(gain);
                if (ctx.destination) gain.connect(ctx.destination);
                osc.start(t0);
                osc.stop(t0 + 0.46);
            });
            this._suppressMicUntilMs = Math.max(this._suppressMicUntilMs, _nowMs() + (allDone ? 550 : 300));
        } catch (_err) {}
    }

    async toggleMic() {
        if (!this.mic) return false;
        if (this.synth && typeof this.synth.init === "function") {
            this.synth.init();
            if (this.synth.ctx && typeof this.mic.setAudioContext === "function") {
                this.mic.setAudioContext(this.synth.ctx);
            }
        }
        if (this.mic.isListening) {
            this.mic.stop();
            this._syncMicStatusUI();
            return false;
        }
        const ok = await this.mic.start();
        if (!this.isOpen) {
            if (typeof this.mic.setTunerMode === "function") {
                this.mic.setTunerMode(false, null);
            }
            if (typeof this.mic.stop === "function") {
                this.mic.stop();
            }
            this._syncMicStatusUI();
            return false;
        }
        this._syncMicStatusUI();
        return ok;
    }

    async open() {
        this._buildModalDom();
        if (this.isOpen) return;
        this.isOpen = true;
        this.engine.resetTracking();
        this.pitchHistory = [];
        this.lockRipples = [];
        this.displayCents = 0;
        this.displayLockProgress = 0;
        this._suppressMicUntilMs = 0;
        this._suppressBannerText = null;
        this.latestReading = this.engine._idleResult(0, _nowMs());

        if (this.mic) {
            this._micWasListeningOnOpen = Boolean(this.mic.isListening);
            if (typeof this.mic._sensitivity === "number") {
                this.setSensitivity(this.mic._sensitivity);
            }
            if (typeof this.mic.setTunerMode === "function") {
                this.mic.setTunerMode(true, (frame, info) => {
                    this.processAudioFrame(frame, info);
                });
            }
        }

        if (this.dom.overlay) {
            this.dom.overlay.style.display = "flex";
        }
        this._syncAllUI();
        this._resizeCanvas();
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => {
                if (this.isOpen) this._resizeCanvas();
            });
        }

        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("keydown", this._boundKeyDown);
            window.addEventListener("resize", this._boundResize);
        }

        this._startAnimationLoop();
        if (this.onOpenChange) this.onOpenChange(true);

        // Auto-start mic listening immediately on the user's open click gesture
        if (this.mic && !this.mic.isListening) {
            if (this.synth && typeof this.synth.init === "function") {
                this.synth.init();
                if (this.synth.ctx && typeof this.mic.setAudioContext === "function") {
                    this.mic.setAudioContext(this.synth.ctx);
                }
            }
            try {
                await this.mic.start();
            } catch (_err) {}
            if (!this.isOpen) {
                if (typeof this.mic.setTunerMode === "function") {
                    this.mic.setTunerMode(false, null);
                }
                if (typeof this.mic.stop === "function") {
                    this.mic.stop();
                }
                this._syncMicStatusUI();
                return;
            }
        }
        this._syncMicStatusUI();
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this._clearPlayAllTimers();
        this._stopAnimationLoop();

        if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
            window.removeEventListener("keydown", this._boundKeyDown);
            window.removeEventListener("resize", this._boundResize);
        }

        if (this.synth && typeof this.synth.stopAllNotes === "function") {
            this.synth.stopAllNotes();
        }

        if (this.mic) {
            if (typeof this.mic.setTunerMode === "function") {
                this.mic.setTunerMode(false, null);
            }
            if (!this._micWasListeningOnOpen && this.mic.isListening) {
                this.mic.stop();
            }
        }

        if (this.dom.overlay) {
            this.dom.overlay.style.display = "none";
        }
        this.engine.resetTracking();
        if (this.onOpenChange) this.onOpenChange(false);
    }

    /**
     * Processes a live 4096-sample audio frame routed from `PianoMicrophone` in tuner mode
     * (or invoked directly in headless unit tests).
     */
    processAudioFrame(frame, info = {}) {
        const nowMs = typeof info.nowMs === "number" ? info.nowMs : _nowMs();
        const rms = typeof info.rms === "number" ? info.rms : 0;
        this.liveVolumePercent = Math.min(100, Math.round(rms * 450));
        if (this.dom.vuBar) {
            this.dom.vuBar.style.width = `${this.liveVolumePercent}%`;
        }

        if (nowMs < this._suppressMicUntilMs) {
            return this.latestReading;
        }
        if (this._suppressBannerText) {
            this._suppressBannerText = null;
        }

        const reading = this.engine.detect(frame, {
            nowMs,
            sampleRate: info.sampleRate || this.engine.sampleRate
        });
        this.latestReading = reading;

        if (reading.active) {
            this.pitchHistory.push({
                timeMs: nowMs,
                cents: reading.meterCents,
                status: reading.status
            });
            const cutoff = nowMs - 3600;
            while (this.pitchHistory.length > 0 && this.pitchHistory[0].timeMs < cutoff) {
                this.pitchHistory.shift();
            }
        }

        if (reading.justLockedString !== null) {
            this.lockRipples.push({ createdAt: nowMs, duration: 700 });
            const lockedSpec = this.engine.getPresetStringsWithFreqs()[reading.justLockedString];
            this._playInTuneChime(lockedSpec ? lockedSpec.targetFreqHz : 220, reading.allTuned);
            this._syncPegStates();
            this._syncAllTunedBanner();
        }

        this._syncHeadstockVisuals(
            reading.active || reading.isHoldingLast
                ? reading.targetStringIndex
                : (this.engine.mode === "manual" ? this.engine.manualStringIndex : null),
            reading.active || reading.isHoldingLast ? reading.status : "idle"
        );
        this._syncGuidanceUI(reading);
        return reading;
    }

    /* ======================================================================
       DOM Synchronization Helpers
       ====================================================================== */

    _syncAllUI() {
        const d = this.dom;
        if (!d.overlay) return;

        const preset = this.engine.preset;
        if (d.presetBadge) d.presetBadge.textContent = _formatMusicalSymbol(preset.shortLabel);
        if (d.presetSub) d.presetSub.textContent = preset.subtitle;
        if (d.presetSelect) d.presetSelect.value = preset.id;
        if (d.btnA4Val) d.btnA4Val.textContent = `${this.engine.a4Hz} Hz`;

        const isChromatic = this.engine.mode === "chromatic";
        const isAuto = this.engine.mode === "auto";
        if (d.btnAuto) {
            d.btnAuto.classList.toggle("active", isAuto);
            d.btnAuto.setAttribute("aria-pressed", isAuto ? "true" : "false");
        }
        if (d.btnChromatic) {
            d.btnChromatic.classList.toggle("active", isChromatic);
            d.btnChromatic.setAttribute("aria-pressed", isChromatic ? "true" : "false");
        }

        const strings = this.engine.getPresetStringsWithFreqs();
        for (let i = 0; i < 6; i++) {
            const spec = strings[i];
            if (!spec) continue;
            if (d.pegNotes[i]) d.pegNotes[i].textContent = _formatMusicalSymbol(spec.name);
            if (d.pegHzs[i]) d.pegHzs[i].textContent = `${spec.targetFreqHz.toFixed(1)} Hz`;
            if (d.nutLabels[i]) d.nutLabels[i].textContent = _formatMusicalSymbol(spec.letter);
        }

        if (d.lockHint) {
            if (this.engine.mode === "manual" && this.engine.manualStringIndex !== null) {
                const locked = strings[this.engine.manualStringIndex];
                d.lockHint.textContent = `Locked on String ${locked.stringNumber} (${_formatMusicalSymbol(locked.name)}) · Click Auto to auto-detect`;
            } else if (isChromatic) {
                d.lockHint.textContent = "Chromatic Mode (A1–D6) · Pluck any string or fret to check exact pitch";
            } else {
                d.lockHint.textContent = "Tap any peg to lock that string & hear its reference tone";
            }
        }

        this._syncPegStates();
        this._syncHeadstockVisuals(
            this.engine.mode === "manual" ? this.engine.manualStringIndex : this.latestReading?.targetStringIndex,
            this.latestReading?.active ? this.latestReading.status : "idle"
        );
        this._syncGuidanceUI(this.latestReading);
        this._syncAllTunedBanner();
        this._syncMicStatusUI();
        this._syncChimeUI();
    }

    _syncPegStates() {
        const d = this.dom;
        if (!d.pegBtns) return;
        const activeIdx = this.engine.mode === "manual"
            ? this.engine.manualStringIndex
            : (this.latestReading && (this.latestReading.active || this.latestReading.isHoldingLast)
                ? this.latestReading.targetStringIndex
                : null);

        for (let i = 0; i < 6; i++) {
            const btn = d.pegBtns[i];
            if (!btn || !btn.classList) continue;
            const isTuned = Boolean(this.engine.tunedStrings[i]);
            const isLocked = this.engine.mode === "manual" && this.engine.manualStringIndex === i;
            const isDetected = activeIdx === i && this.engine.mode !== "chromatic";
            btn.classList.toggle("is-tuned", isTuned);
            btn.classList.toggle("is-locked", isLocked);
            btn.classList.toggle("is-active", isDetected);
            btn.setAttribute("aria-pressed", isLocked ? "true" : "false");
        }
    }

    _syncHeadstockVisuals(activeIndex, status) {
        const d = this.dom;
        if (!d.svgStrings) return;
        const palette = STATUS_COLORS[status] || STATUS_COLORS.idle;
        const isChromatic = this.engine.mode === "chromatic";

        for (let i = 0; i < 6; i++) {
            const strEl = d.svgStrings[i];
            const postEl = d.svgPosts[i];
            const isActive = !isChromatic && activeIndex === i;
            const isTuned = Boolean(this.engine.tunedStrings[i]);
            const isWound = i < 4;

            if (strEl) {
                const strokeColor = isActive
                    ? palette.primary
                    : (isTuned ? "rgba(110, 231, 183, 0.56)" : REST_STRING_STROKES[i]);
                strEl.setAttribute("stroke", strokeColor);
                if (strEl.classList) {
                    strEl.classList.toggle("is-vibrating", Boolean(isActive && status !== "idle"));
                }
            }
            if (postEl) {
                const defaultPost = isWound ? "rgba(217, 170, 112, 0.48)" : "rgba(226, 232, 240, 0.44)";
                const postStroke = isActive
                    ? palette.primary
                    : (isTuned ? "rgba(110, 231, 183, 0.68)" : defaultPost);
                postEl.setAttribute("stroke", postStroke);
            }
        }
        this._syncPegStates();
    }

    _syncGuidanceUI(reading) {
        const d = this.dom;
        if (!d.guidanceWrap || !d.guidanceText) return;

        if (this._suppressBannerText && _nowMs() < this._suppressMicUntilMs) {
            d.guidanceWrap.className = "uku-tuner-guidance is-ref";
            d.guidanceText.textContent = this._suppressBannerText;
            return;
        }

        if (this.mic && !this.mic.isListening) {
            d.guidanceWrap.className = "uku-tuner-guidance is-idle";
            d.guidanceText.textContent = "Click Enable Mic below to tune acoustically, or tap a peg to tune by ear";
            return;
        }

        const st = reading?.status || "idle";
        d.guidanceWrap.className = `uku-tuner-guidance is-${st}`;
        d.guidanceText.textContent = reading?.guidance || `Pluck any open string (${this.engine.preset.shortLabel})`;
    }

    _syncAllTunedBanner() {
        if (!this.dom.allBanner) return;
        const show = this.engine.mode !== "chromatic" && this.engine.tunedStrings.every(Boolean);
        this.dom.allBanner.style.display = show ? "flex" : "none";
    }

    _syncMicStatusUI() {
        const d = this.dom;
        if (!d.btnMic || !d.micLabel) return;
        const listening = Boolean(this.mic && this.mic.isListening);
        d.btnMic.classList.toggle("listening", listening);
        d.micLabel.textContent = listening ? "Listening" : "Enable Mic";
        if (!listening && d.vuBar) {
            d.vuBar.style.width = "0%";
        }
        this._syncGuidanceUI(this.latestReading);
    }

    _syncChimeUI() {
        if (!this.dom.btnChime) return;
        this.dom.btnChime.classList.toggle("active", this.chimeEnabled);
        this.dom.btnChime.setAttribute("aria-pressed", this.chimeEnabled ? "true" : "false");
        this.dom.btnChime.innerHTML = `<span>${this.chimeEnabled ? "Chime ON" : "Chime OFF"}</span>`;
    }

    /* ======================================================================
       60 FPS High-DPI Canvas Precision Needle Dial & Scrolling Pitch Ribbon
       ====================================================================== */

    _resizeCanvas() {
        if (!this.canvas || !this.ctx) return;
        const rect = typeof this.canvas.getBoundingClientRect === "function"
            ? this.canvas.getBoundingClientRect()
            : { width: 420, height: 250 };
        const cssW = Math.max(240, Math.round(rect.width || 420));
        const cssH = Math.max(180, Math.round(rect.height || 250));
        const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? Math.min(2.5, window.devicePixelRatio) : 1;

        this.canvasWidth = cssW;
        this.canvasHeight = cssH;
        this.canvas.width = Math.round(cssW * dpr);
        this.canvas.height = Math.round(cssH * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _startAnimationLoop() {
        if (typeof requestAnimationFrame !== "function") return;
        this._stopAnimationLoop();
        this._lastDrawMs = _nowMs();
        const tick = () => {
            if (!this.isOpen) return;
            const now = _nowMs();
            const dtSec = Math.min(0.05, Math.max(0.001, (now - this._lastDrawMs) / 1000));
            this._lastDrawMs = now;
            this._renderCanvas(now, dtSec);
            this._rafId = requestAnimationFrame(tick);
        };
        this._rafId = requestAnimationFrame(tick);
    }

    _stopAnimationLoop() {
        if (this._rafId !== null && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(this._rafId);
        }
        this._rafId = null;
    }

    _renderCanvas(nowMs, dtSec) {
        const ctx = this.ctx;
        if (!ctx) return;
        if (this.canvas && typeof this.canvas.getBoundingClientRect === "function") {
            const rect = this.canvas.getBoundingClientRect();
            const rw = Math.round(rect.width || 0);
            const rh = Math.round(rect.height || 0);
            if (rw >= 120 && rh >= 120 && (Math.abs(rw - this.canvasWidth) > 2 || Math.abs(rh - this.canvasHeight) > 2)) {
                this._resizeCanvas();
            }
        }
        const w = this.canvasWidth;
        const h = this.canvasHeight;

        const r = this.latestReading || this.engine._idleResult(0, nowMs);
        const hasSignal = Boolean(r.active || r.isHoldingLast);
        const targetCents = hasSignal ? _clamp(r.meterCents || 0, -50, 50) : 0;
        const smoothK = 1 - Math.exp(-dtSec * (r.active ? 16.0 : 6.0));
        this.displayCents += (targetCents - this.displayCents) * smoothK;

        const targetLock = r.active ? (r.lockProgress || 0) : 0;
        this.displayLockProgress += (targetLock - this.displayLockProgress) * (1 - Math.exp(-dtSec * 14.0));

        const palette = STATUS_COLORS[hasSignal ? r.status : "idle"] || STATUS_COLORS.idle;

        ctx.clearRect(0, 0, w, h);

        // Background subtle stage glow
        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.58, 12, w * 0.5, h * 0.58, Math.max(w, h) * 0.65);
        bgGrad.addColorStop(0, hasSignal && r.inTune ? "rgba(110, 231, 183, 0.08)" : "rgba(233, 213, 161, 0.045)");
        bgGrad.addColorStop(1, "rgba(10, 14, 21, 0)");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Geometry for precision semicircular dial + bottom pitch-history ribbon
        const ribbonH = Math.max(30, Math.round(h * 0.16));
        const ribbonTop = h - ribbonH - 6;
        const dialCenterX = w * 0.5;
        const dialCenterY = ribbonTop - 18;
        const dialR = Math.min(w * 0.40, dialCenterY - 24);
        const startAng = Math.PI * 1.12; // -50 cents
        const endAng = Math.PI * 1.88;   // +50 cents
        const midAng = Math.PI * 1.50;   // 0 cents (straight up)
        const halfSpan = (endAng - startAng) * 0.5;

        const centsToAngle = (c) => midAng + (_clamp(c, -50, 50) / 50.0) * halfSpan;

        // 1. Outer Dial Arc Track
        ctx.save();
        ctx.beginPath();
        ctx.arc(dialCenterX, dialCenterY, dialR, startAng, endAng);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.stroke();

        // 2. Calm Sage In-Tune Sweet-Spot Zone (±4 cents)
        ctx.beginPath();
        ctx.arc(dialCenterX, dialCenterY, dialR, centsToAngle(-4), centsToAngle(4));
        ctx.strokeStyle = hasSignal && r.inTune ? "#6EE7B7" : "rgba(110, 231, 183, 0.42)";
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.stroke();

        // 3. Tick Marks (-50 .. +50 cents in 5-cent increments)
        for (let c = -50; c <= 50; c += 5) {
            const ang = centsToAngle(c);
            const isCenter = c === 0;
            const isMajor = c % 25 === 0 || c === -10 || c === 10;
            const innerR = dialR - (isCenter ? 14 : (isMajor ? 11 : 6.5));
            const outerR = dialR + (isCenter ? 5 : 2);
            const cosA = Math.cos(ang);
            const sinA = Math.sin(ang);

            ctx.beginPath();
            ctx.moveTo(dialCenterX + cosA * innerR, dialCenterY + sinA * innerR);
            ctx.lineTo(dialCenterX + cosA * outerR, dialCenterY + sinA * outerR);
            ctx.strokeStyle = isCenter
                ? "#6EE7B7"
                : (isMajor ? "rgba(226, 232, 240, 0.48)" : "rgba(148, 163, 184, 0.24)");
            ctx.lineWidth = isCenter ? 2.2 : (isMajor ? 1.4 : 1.0);
            ctx.stroke();

            if (c === -50 || c === -25 || c === 0 || c === 25 || c === 50) {
                const lblR = dialR + 15;
                ctx.fillStyle = isCenter ? "#A7F3D0" : "rgba(148, 163, 184, 0.65)";
                ctx.font = `${isCenter ? "600" : "500"} 9.5px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                const lbl = c === 0 ? "0¢" : (c > 0 ? `+${c}` : `${c}`);
                ctx.fillText(lbl, dialCenterX + cosA * lblR, dialCenterY + sinA * lblR);
            }
        }

        // Flat (♭) & Sharp (♯) flanking cues
        ctx.fillStyle = "rgba(147, 197, 253, 0.72)";
        ctx.font = "600 14px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("♭", dialCenterX - dialR - 18, dialCenterY - 12);
        ctx.fillStyle = "rgba(221, 167, 167, 0.78)";
        ctx.fillText("♯", dialCenterX + dialR + 18, dialCenterY - 12);

        // 4. Active Deviation Arc Sweep (from 0¢ to current needle)
        if (hasSignal && Math.abs(this.displayCents) > 0.6) {
            const needleAng = centsToAngle(this.displayCents);
            ctx.beginPath();
            ctx.arc(
                dialCenterX,
                dialCenterY,
                dialR,
                Math.min(midAng, needleAng),
                Math.max(midAng, needleAng)
            );
            ctx.strokeStyle = palette.primary;
            ctx.globalAlpha = r.isHoldingLast ? 0.35 : 0.78;
            ctx.lineWidth = 4.5;
            ctx.lineCap = "round";
            ctx.stroke();
            ctx.globalAlpha = 1.0;
        }

        // 5. Precision Animated Needle
        const needleAng = centsToAngle(this.displayCents);
        const needleLen = dialR - 8;
        const tipX = dialCenterX + Math.cos(needleAng) * needleLen;
        const tipY = dialCenterY + Math.sin(needleAng) * needleLen;

        ctx.save();
        ctx.globalAlpha = hasSignal ? (r.isHoldingLast ? 0.50 : 0.96) : 0.28;
        ctx.strokeStyle = hasSignal ? palette.primary : "#64748B";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(dialCenterX, dialCenterY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // Luminous needle tip pip
        ctx.beginPath();
        ctx.arc(tipX, tipY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = hasSignal ? palette.soft : "#64748B";
        ctx.fill();
        ctx.restore();

        // 6. Expanding Calm Sage Ripples on In-Tune Lock Confirmation
        for (let i = this.lockRipples.length - 1; i >= 0; i--) {
            const rp = this.lockRipples[i];
            const elapsed = nowMs - rp.createdAt;
            if (elapsed > rp.duration) {
                this.lockRipples.splice(i, 1);
                continue;
            }
            const t = elapsed / rp.duration;
            const ease = 1 - Math.pow(1 - t, 2.2);
            const rRad = 36 + ease * 44;
            ctx.beginPath();
            ctx.arc(dialCenterX, dialCenterY - 24, rRad, 0, Math.PI * 2);
            ctx.strokeStyle = "#6EE7B7";
            ctx.globalAlpha = 0.45 * (1 - t);
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.globalAlpha = 1.0;
        }

        // 7. Central Note Badge & Hold-to-Lock Progress Ring
        const badgeCenterY = dialCenterY - Math.max(24, dialR * 0.30);
        const badgeR = Math.max(30, Math.min(38, dialR * 0.34));

        ctx.beginPath();
        ctx.arc(dialCenterX, badgeCenterY, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = "#0F141E";
        ctx.fill();
        ctx.strokeStyle = hasSignal ? palette.primary : "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = hasSignal && r.inTune ? 2.2 : 1.3;
        ctx.stroke();

        // Circular 550 ms hold-to-lock halo
        if (this.displayLockProgress > 0.02 && this.engine.mode !== "chromatic") {
            ctx.beginPath();
            ctx.arc(
                dialCenterX,
                badgeCenterY,
                badgeR + 4.5,
                -Math.PI / 2,
                -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.displayLockProgress)
            );
            ctx.strokeStyle = "#6EE7B7";
            ctx.lineWidth = 2.6;
            ctx.lineCap = "round";
            ctx.stroke();
        }

        // Large Primary Note Label (Target String in Preset mode, or Chromatic Note)
        let primaryNoteText = "--";
        let subFreqText = "";
        let centsText = "0.0¢";

        if (this.engine.mode === "chromatic") {
            if (hasSignal && r.nearestNote) {
                primaryNoteText = r.nearestNote.displayName;
                const sign = r.centsFromTarget >= 0 ? "+" : "";
                centsText = `${sign}${r.centsFromTarget.toFixed(1)}¢`;
                subFreqText = `${r.measuredFreqHz.toFixed(1)} Hz · Target ${r.nearestNote.targetFreqHz.toFixed(1)} Hz`;
            } else {
                subFreqText = `Chromatic · A4 = ${this.engine.a4Hz} Hz`;
                centsText = "Ready";
            }
        } else {
            const activeStr = r.targetString || (this.engine.mode === "manual" && this.engine.manualStringIndex !== null
                ? this.engine.getPresetStringsWithFreqs()[this.engine.manualStringIndex]
                : null);
            if (activeStr) {
                primaryNoteText = _formatMusicalSymbol(activeStr.name);
            }
            if (hasSignal && activeStr) {
                const sign = r.centsFromTarget >= 0 ? "+" : "";
                centsText = `${sign}${r.centsFromTarget.toFixed(1)}¢`;
                const farFromTarget = Math.abs(r.centsFromTarget) > 55 && r.nearestNote;
                subFreqText = farFromTarget
                    ? `Heard ${r.nearestNote.displayName} (${r.measuredFreqHz.toFixed(1)} Hz) → Target ${activeStr.targetFreqHz.toFixed(1)} Hz`
                    : `${r.measuredFreqHz.toFixed(1)} Hz  /  ${activeStr.targetFreqHz.toFixed(1)} Hz`;
            } else if (activeStr) {
                centsText = "Locked";
                subFreqText = `Target String ${activeStr.stringNumber} · ${activeStr.targetFreqHz.toFixed(1)} Hz`;
            } else {
                centsText = "Ready";
                subFreqText = `${_formatMusicalSymbol(this.engine.preset.shortLabel)} · A4 = ${this.engine.a4Hz} Hz`;
            }
        }

        ctx.fillStyle = hasSignal ? "#F8FAFC" : "#94A3B8";
        ctx.font = `700 ${Math.round(badgeR * (primaryNoteText.length >= 3 ? 0.54 : 0.64))}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(primaryNoteText, dialCenterX, badgeCenterY - 2);

        ctx.fillStyle = hasSignal ? palette.soft : "#64748B";
        ctx.font = "600 10.5px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(centsText, dialCenterX, badgeCenterY + badgeR * 0.44);

        // Measured vs Target Frequency Subtitle
        ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
        ctx.font = "500 10.5px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(subFreqText, dialCenterX, dialCenterY + 2);

        // 8. Bottom Scrolling 3.5-Second Live Pitch Stability Trace Ribbon
        const ribPadX = 16;
        const ribW = w - ribPadX * 2;
        const ribMidY = ribbonTop + ribbonH * 0.5;

        ctx.fillStyle = "rgba(11, 15, 23, 0.72)";
        ctx.beginPath();
        if (ctx.roundRect) {
            ctx.roundRect(ribPadX, ribbonTop, ribW, ribbonH, 8);
        } else {
            ctx.rect(ribPadX, ribbonTop, ribW, ribbonH);
        }
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Center 0-cent target line inside ribbon
        ctx.strokeStyle = "rgba(110, 231, 183, 0.30)";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(ribPadX + 6, ribMidY);
        ctx.lineTo(ribPadX + ribW - 6, ribMidY);
        ctx.stroke();
        ctx.setLineDash([]);

        const windowMs = 3500;
        if (this.pitchHistory.length >= 2) {
            ctx.lineWidth = 2.0;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            let prev = null;
            for (let i = 0; i < this.pitchHistory.length; i++) {
                const pt = this.pitchHistory[i];
                const age = nowMs - pt.timeMs;
                if (age > windowMs) continue;
                const x = ribPadX + ribW - 8 - (age / windowMs) * (ribW - 16);
                const y = ribMidY - (_clamp(pt.cents, -50, 50) / 50.0) * (ribbonH * 0.38);
                if (prev && (pt.timeMs - prev.timeMs) < 180) {
                    const ptColor = (STATUS_COLORS[pt.status] || STATUS_COLORS.idle).primary;
                    ctx.strokeStyle = ptColor;
                    ctx.globalAlpha = Math.max(0.18, 1 - age / windowMs);
                    ctx.beginPath();
                    ctx.moveTo(prev.x, prev.y);
                    ctx.lineTo(x, y);
                    ctx.stroke();
                }
                prev = { x, y, timeMs: pt.timeMs };
            }
            ctx.globalAlpha = 1.0;
        } else {
            ctx.fillStyle = "rgba(100, 116, 139, 0.65)";
            ctx.font = "500 9.5px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("Live Pitch Stability Trace (0¢ Center)", dialCenterX, ribMidY);
        }

        ctx.restore();
    }

    destroy() {
        this.close();
        if (this.dom.overlay && this.dom.overlay.parentNode) {
            this.dom.overlay.parentNode.removeChild(this.dom.overlay);
        }
        this.dom = {};
        this.canvas = null;
        this.ctx = null;
    }
}
