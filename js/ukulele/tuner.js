/**
 * Interactive Ukulele Tuner Modal & 60 FPS Retina Canvas Dial (`UkuleleTunerModal`)
 * =================================================================================
 * Conservatory-grade Ukulele Tuner crafted in Learn Music's Studio Obsidian &
 * Acoustic Ivory aesthetic (zero neon glow, zero harsh red hexes, zero alert/confirm).
 *
 * Features:
 *   - 5 Ukulele Tuning Presets (Standard High-G, Low-G, D-Tuning, Baritone, Open C)
 *     plus full Chromatic mode (G2..D6) and A4 calibration (430–450 Hz).
 *   - Physically accurate 2+2 Ukulele Headstock SVG (G lower-left, C upper-left,
 *     E upper-right, A lower-right) with interactive tap-to-lock + reference pluck pegs,
 *     live vibrating string highlight, and sage tuned checkmarks.
 *   - 60 FPS High-DPI Canvas precision needle dial (-50¢ .. 0 .. +50¢), ±4¢ sage
 *     sweet-spot arc, circular 550 ms hold-to-lock confirmation halo, subtle completion
 *     ripples, and scrolling 3.5-second live pitch trace ribbon.
 *   - Self-hearing suppression while playing synthetic reference tones or in-tune chimes.
 *   - Seamless Browser & Android WebView lifecycle (hardware Back, onPause, WakeLock).
 */

import {
    UkuleleTunerEngine,
    UKULELE_TUNING_PRESETS,
    tunerMidiToFreq
} from "./tuner_dsp.js";

const TUNER_SETTINGS_STORAGE_KEY = "music_learner_ukulele_tuner_settings_v1";

// Calm Studio Obsidian & Acoustic Ivory status palette (zero harsh red hexes)
const STATUS_COLORS = {
    idle:           { primary: "#94A3B8", glow: "rgba(148, 163, 184, 0.22)", soft: "#CBD5E1" },
    in_tune:        { primary: "#6EE7B7", glow: "rgba(110, 231, 183, 0.42)", soft: "#A7F3D0" },
    slightly_flat:  { primary: "#E9D5A1", glow: "rgba(233, 213, 161, 0.34)", soft: "#F5E7C1" },
    slightly_sharp: { primary: "#E9D5A1", glow: "rgba(233, 213, 161, 0.34)", soft: "#F5E7C1" },
    too_low:        { primary: "#93C5FD", glow: "rgba(147, 197, 253, 0.34)", soft: "#BFDBFE" },
    too_high:       { primary: "#DDA7A7", glow: "rgba(221, 167, 167, 0.34)", soft: "#F0C4C4" }
};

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

export class UkuleleTunerModal {
    constructor(synth, mic, options = {}) {
        this.synth = synth || null;
        this.mic = mic || null;
        this.onOpenChange = typeof options.onOpenChange === "function" ? options.onOpenChange : null;
        this.onSensitivityChange = typeof options.onSensitivityChange === "function" ? options.onSensitivityChange : null;

        const saved = this._loadSettings();
        this.chimeEnabled = saved.chimeEnabled !== undefined ? Boolean(saved.chimeEnabled) : true;
        this.engine = new UkuleleTunerEngine({
            sampleRate: this.mic?.ctx?.sampleRate || options.sampleRate || 48000,
            presetId: saved.presetId || "high-g",
            a4Hz: saved.a4Hz || 440,
            mode: saved.mode === "chromatic" ? "chromatic" : "auto",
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

        const overlay = document.createElement("div");
        overlay.id = "ukuleleTunerModal";
        overlay.className = "modal-overlay uku-tuner-overlay";
        overlay.style.display = "none";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "ukuTunerTitle");

        const presetOptionsHtml = UKULELE_TUNING_PRESETS.map((p) => (
            `<option value="${_escapeHtml(p.id)}">${_escapeHtml(p.name)} (${_escapeHtml(p.shortLabel)})</option>`
        )).join("");

        overlay.innerHTML = `
            <div class="uku-tuner-card">
                <div class="uku-tuner-header">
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
                                <h2 id="ukuTunerTitle" class="uku-tuner-title">Ukulele Tuner</h2>
                                <span id="ukuTunerPresetBadge" class="uku-tuner-badge">G·C·E·A</span>
                            </div>
                            <span id="ukuTunerPresetSub" class="uku-tuner-subtitle">Re-entrant Soprano / Concert / Tenor</span>
                        </div>
                    </div>

                    <div class="uku-tuner-header-controls">
                        <select id="ukuTunerPresetSelect" class="uku-tuner-select" aria-label="Ukulele Tuning Preset">
                            ${presetOptionsHtml}
                        </select>

                        <div class="uku-tuner-mode-group" role="group" aria-label="Tuner Mode">
                            <button id="btnUkuTunerAuto" type="button" class="uku-tuner-mode-btn active" aria-pressed="true" title="Automatically detect which open string you pluck (Shortcut: A)">Auto</button>
                            <button id="btnUkuTunerChromatic" type="button" class="uku-tuner-mode-btn" aria-pressed="false" title="Chromatic tuner across G2–D6 for any note or 12th-fret intonation (Shortcut: C)">Chromatic</button>
                        </div>

                        <div class="uku-tuner-a4-stepper" title="Reference Pitch A4 Calibration (430–450 Hz · Click Hz to reset to 440)">
                            <button id="btnUkuTunerA4Down" type="button" class="uku-a4-btn" aria-label="Lower A4 Reference Pitch">−</button>
                            <button id="btnUkuTunerA4Val" type="button" class="uku-a4-val" title="Reset A4 to 440 Hz">440 Hz</button>
                            <button id="btnUkuTunerA4Up" type="button" class="uku-a4-btn" aria-label="Raise A4 Reference Pitch">+</button>
                        </div>

                        <button id="btnUkuTunerClose" type="button" class="btn-close-modal" title="Close Ukulele Tuner (Esc)" aria-label="Close Ukulele Tuner">✕</button>
                    </div>
                </div>

                <div class="uku-tuner-body">
                    <!-- Left Column: Physically Accurate 2+2 Ukulele Headstock & Peg Controls -->
                    <div class="uku-tuner-headstock-panel">
                        <div class="uku-headstock-stage">
                            <!-- Left Pegs: C (Upper-Left, String 3) & G (Lower-Left, String 4) -->
                            <div class="uku-pegs-col pegs-left">
                                <button type="button" class="uku-peg-btn" data-tuner-string="1" id="ukuPegBtn1" title="String 3 · Click to lock &amp; hear reference tone (Shortcut: 2)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">3</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="ukuPegNote1">C4</span>
                                    <span class="uku-peg-hz" id="ukuPegHz1">261.6 Hz</span>
                                </button>
                                <button type="button" class="uku-peg-btn" data-tuner-string="0" id="ukuPegBtn0" title="String 4 · Click to lock &amp; hear reference tone (Shortcut: 1)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">4</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="ukuPegNote0">G4</span>
                                    <span class="uku-peg-hz" id="ukuPegHz0">392.0 Hz</span>
                                </button>
                            </div>

                            <!-- Center Inline SVG Classic 2+2 Ukulele Headstock -->
                            <div class="uku-headstock-svg-wrap" aria-hidden="true">
                                <svg class="uku-headstock-svg" viewBox="0 0 160 236" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <defs>
                                        <linearGradient id="ukuWoodGrad" x1="0" y1="0" x2="1" y2="1">
                                            <stop offset="0%" stop-color="#211D27"/>
                                            <stop offset="55%" stop-color="#17141D"/>
                                            <stop offset="100%" stop-color="#110E16"/>
                                        </linearGradient>
                                        <linearGradient id="ukuNutGrad" x1="0" y1="0" x2="1" y2="0">
                                            <stop offset="0%" stop-color="#B9AC93"/>
                                            <stop offset="50%" stop-color="#EFE7D6"/>
                                            <stop offset="100%" stop-color="#B9AC93"/>
                                        </linearGradient>
                                    </defs>

                                    <!-- Tuning Peg Shafts connecting side buttons to posts -->
                                    <rect x="6" y="64" width="28" height="6" rx="3" fill="#2A3142" stroke="rgba(226,201,138,0.22)" stroke-width="0.9"/>
                                    <rect x="6" y="130" width="28" height="6" rx="3" fill="#2A3142" stroke="rgba(226,201,138,0.22)" stroke-width="0.9"/>
                                    <rect x="126" y="64" width="28" height="6" rx="3" fill="#2A3142" stroke="rgba(226,201,138,0.22)" stroke-width="0.9"/>
                                    <rect x="126" y="130" width="28" height="6" rx="3" fill="#2A3142" stroke="rgba(226,201,138,0.22)" stroke-width="0.9"/>

                                    <!-- Classic Slotted/Crown Ukulele Headstock Silhouette -->
                                    <path d="M40 24 C56 15, 104 15, 120 24 L128 42 C131 74, 126 122, 118 158 C113 175, 110 184, 110 198 L110 234 L50 234 L50 198 C50 184, 47 175, 42 158 C34 122, 29 74, 32 42 Z"
                                          fill="url(#ukuWoodGrad)" stroke="rgba(233, 213, 161, 0.28)" stroke-width="1.4"/>

                                    <!-- Subtle Center Crown Inlay -->
                                    <path d="M80 30 L84 37 L80 44 L76 37 Z" fill="rgba(233, 213, 161, 0.40)"/>

                                    <!-- Fretboard Neck Base & Ivory Nut -->
                                    <rect x="51" y="198" width="58" height="36" fill="#121018"/>
                                    <rect x="50" y="192" width="60" height="7" rx="2" fill="url(#ukuNutGrad)"/>
                                    <line x1="51" y1="220" x2="109" y2="220" stroke="rgba(226, 201, 138, 0.22)" stroke-width="1.3"/>

                                    <!-- 4 Tuning Capstans / Posts (G lower-left, C upper-left, E upper-right, A lower-right) -->
                                    <circle id="ukuPost1" class="uku-svg-post" cx="56" cy="67" r="8.5" fill="#0F141F" stroke="rgba(226, 201, 138, 0.42)" stroke-width="1.5"/>
                                    <circle cx="56" cy="67" r="3" fill="#CBD5E1" opacity="0.6"/>

                                    <circle id="ukuPost0" class="uku-svg-post" cx="52" cy="133" r="8.5" fill="#0F141F" stroke="rgba(226, 201, 138, 0.42)" stroke-width="1.5"/>
                                    <circle cx="52" cy="133" r="3" fill="#CBD5E1" opacity="0.6"/>

                                    <circle id="ukuPost2" class="uku-svg-post" cx="104" cy="67" r="8.5" fill="#0F141F" stroke="rgba(226, 201, 138, 0.42)" stroke-width="1.5"/>
                                    <circle cx="104" cy="67" r="3" fill="#CBD5E1" opacity="0.6"/>

                                    <circle id="ukuPost3" class="uku-svg-post" cx="108" cy="133" r="8.5" fill="#0F141F" stroke="rgba(226, 201, 138, 0.42)" stroke-width="1.5"/>
                                    <circle cx="108" cy="133" r="3" fill="#CBD5E1" opacity="0.6"/>

                                    <!-- 4 Physical Strings tracing from Neck through Nut up into Exact Posts -->
                                    <path id="ukuSvgString0" class="uku-svg-string" d="M60 234 L60 195 L52 133" stroke="rgba(228, 224, 214, 0.46)" stroke-width="1.75" stroke-linecap="round"/>
                                    <path id="ukuSvgString1" class="uku-svg-string" d="M73 234 L73 195 L56 67"  stroke="rgba(228, 224, 214, 0.56)" stroke-width="2.3"  stroke-linecap="round"/>
                                    <path id="ukuSvgString2" class="uku-svg-string" d="M87 234 L87 195 L104 67" stroke="rgba(228, 224, 214, 0.48)" stroke-width="1.85" stroke-linecap="round"/>
                                    <path id="ukuSvgString3" class="uku-svg-string" d="M100 234 L100 195 L108 133" stroke="rgba(228, 224, 214, 0.42)" stroke-width="1.45" stroke-linecap="round"/>

                                    <!-- Nut String Order Labels (4 3 2 1) -->
                                    <text x="60"  y="214" text-anchor="middle" fill="#94A3B8" font-size="8.5" font-weight="600" id="ukuNutLbl0">G</text>
                                    <text x="73"  y="214" text-anchor="middle" fill="#94A3B8" font-size="8.5" font-weight="600" id="ukuNutLbl1">C</text>
                                    <text x="87"  y="214" text-anchor="middle" fill="#94A3B8" font-size="8.5" font-weight="600" id="ukuNutLbl2">E</text>
                                    <text x="100" y="214" text-anchor="middle" fill="#94A3B8" font-size="8.5" font-weight="600" id="ukuNutLbl3">A</text>
                                </svg>
                            </div>

                            <!-- Right Pegs: E (Upper-Right, String 2) & A (Lower-Right, String 1) -->
                            <div class="uku-pegs-col pegs-right">
                                <button type="button" class="uku-peg-btn" data-tuner-string="2" id="ukuPegBtn2" title="String 2 · Click to lock &amp; hear reference tone (Shortcut: 3)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">2</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="ukuPegNote2">E4</span>
                                    <span class="uku-peg-hz" id="ukuPegHz2">329.6 Hz</span>
                                </button>
                                <button type="button" class="uku-peg-btn" data-tuner-string="3" id="ukuPegBtn3" title="String 1 · Click to lock &amp; hear reference tone (Shortcut: 4)">
                                    <span class="uku-peg-top">
                                        <span class="uku-peg-num">1</span>
                                        <span class="uku-peg-check" aria-hidden="true">✓</span>
                                    </span>
                                    <span class="uku-peg-note" id="ukuPegNote3">A4</span>
                                    <span class="uku-peg-hz" id="ukuPegHz3">440.0 Hz</span>
                                </button>
                            </div>
                        </div>

                        <div class="uku-headstock-actions">
                            <button id="btnUkuTunerPluck" type="button" class="uku-tuner-action-btn" title="Pluck reference tone for active string (Shortcut: P)">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                                    <path d="M15.5 8.5a5 5 0 0 1 0 7"></path>
                                </svg>
                                <span>Pluck Tone</span>
                            </button>
                            <button id="btnUkuTunerPlayAll" type="button" class="uku-tuner-action-btn" title="Hear all 4 open strings in sequence (4 → 3 → 2 → 1)">
                                <span>Play All</span>
                            </button>
                            <button id="btnUkuTunerReset" type="button" class="uku-tuner-action-btn subtle" title="Reset tuned string checkmarks">
                                <span>Reset ✓</span>
                            </button>
                        </div>

                        <div id="ukuTunerLockHint" class="uku-headstock-hint">
                            Tap any peg to lock that string &amp; hear its reference tone
                        </div>
                    </div>

                    <!-- Right Column: 60 FPS Precision Meter, Readout & Guidance -->
                    <div class="uku-tuner-meter-panel">
                        <div class="uku-tuner-canvas-wrap">
                            <canvas id="ukuleleTunerCanvas" class="uku-tuner-canvas"></canvas>
                        </div>

                        <div id="ukuTunerGuidance" class="uku-tuner-guidance is-idle" aria-live="polite">
                            <span id="ukuTunerGuidanceDot" class="uku-guidance-dot"></span>
                            <span id="ukuTunerGuidanceText" class="uku-guidance-text">Pluck any open string (G · C · E · A)</span>
                        </div>

                        <div id="ukuTunerAllBanner" class="uku-tuner-all-banner" style="display: none;">
                            <span class="uku-all-tuned-text">✓ All 4 Strings In Tune — Ready to Play</span>
                            <button id="btnUkuTunerDone" type="button" class="uku-all-tuned-btn">Start Playing →</button>
                        </div>

                        <div class="uku-tuner-footer-bar">
                            <button id="btnUkuTunerMic" type="button" class="btn-mic uku-tuner-mic-btn" title="Toggle Microphone Listening">
                                <span class="mic-dot"></span>
                                <span id="ukuTunerMicLabel">Enable Mic</span>
                            </button>

                            <div class="uku-tuner-vu-group" title="Live Microphone Input Level &amp; Noise Gate">
                                <div class="uku-tuner-vu-track">
                                    <div id="ukuTunerVuBar" class="uku-tuner-vu-fill"></div>
                                </div>
                                <span class="sens-label">Gate</span>
                                <input id="ukuTunerGateSlider" type="range" min="1" max="100" value="75" class="sens-slider" aria-label="Tuner Microphone Noise Gate">
                            </div>

                            <button id="btnUkuTunerChime" type="button" class="uku-tuner-chime-btn active" aria-pressed="true" title="Play a soft conservatory chime when a string locks in tune">
                                <span>Chime ON</span>
                            </button>
                        </div>

                        <div class="uku-tuner-shortcuts-bar">
                            <span><kbd>1</kbd>–<kbd>4</kbd> String Tone</span>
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
            presetBadge: overlay.querySelector("#ukuTunerPresetBadge"),
            presetSub: overlay.querySelector("#ukuTunerPresetSub"),
            presetSelect: overlay.querySelector("#ukuTunerPresetSelect"),
            btnAuto: overlay.querySelector("#btnUkuTunerAuto"),
            btnChromatic: overlay.querySelector("#btnUkuTunerChromatic"),
            btnA4Down: overlay.querySelector("#btnUkuTunerA4Down"),
            btnA4Val: overlay.querySelector("#btnUkuTunerA4Val"),
            btnA4Up: overlay.querySelector("#btnUkuTunerA4Up"),
            btnClose: overlay.querySelector("#btnUkuTunerClose"),
            pegBtns: [0, 1, 2, 3].map((i) => overlay.querySelector(`#ukuPegBtn${i}`)),
            pegNotes: [0, 1, 2, 3].map((i) => overlay.querySelector(`#ukuPegNote${i}`)),
            pegHzs: [0, 1, 2, 3].map((i) => overlay.querySelector(`#ukuPegHz${i}`)),
            svgStrings: [0, 1, 2, 3].map((i) => overlay.querySelector(`#ukuSvgString${i}`)),
            svgPosts: [0, 1, 2, 3].map((i) => overlay.querySelector(`#ukuPost${i}`)),
            nutLabels: [0, 1, 2, 3].map((i) => overlay.querySelector(`#ukuNutLbl${i}`)),
            btnPluck: overlay.querySelector("#btnUkuTunerPluck"),
            btnPlayAll: overlay.querySelector("#btnUkuTunerPlayAll"),
            btnReset: overlay.querySelector("#btnUkuTunerReset"),
            lockHint: overlay.querySelector("#ukuTunerLockHint"),
            canvas: overlay.querySelector("#ukuleleTunerCanvas"),
            guidanceWrap: overlay.querySelector("#ukuTunerGuidance"),
            guidanceDot: overlay.querySelector("#ukuTunerGuidanceDot"),
            guidanceText: overlay.querySelector("#ukuTunerGuidanceText"),
            allBanner: overlay.querySelector("#ukuTunerAllBanner"),
            btnDone: overlay.querySelector("#btnUkuTunerDone"),
            btnMic: overlay.querySelector("#btnUkuTunerMic"),
            micLabel: overlay.querySelector("#ukuTunerMicLabel"),
            vuBar: overlay.querySelector("#ukuTunerVuBar"),
            gateSlider: overlay.querySelector("#ukuTunerGateSlider"),
            btnChime: overlay.querySelector("#btnUkuTunerChime")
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
        const idx = _clamp(Math.round(Number(stringIndex) || 0), 0, 3);
        this.setMode("manual", idx);
        this.playStringReference(idx);
    }

    playStringReference(stringIndex, suppressMs = 950) {
        const idx = _clamp(Math.round(Number(stringIndex) || 0), 0, 3);
        const strings = this.engine.getPresetStringsWithFreqs();
        const spec = strings[idx];
        if (!spec) return;

        if (this.synth) {
            if (typeof this.synth.init === "function") this.synth.init();
            if (typeof this.synth.resume === "function") this.synth.resume();
            if (typeof this.synth.playNote === "function") {
                this.synth.playNote(spec.midi, 1.35, 0.88, {
                    string: spec.tabIndex,
                    fret: 0,
                    freqHz: spec.targetFreqHz,
                    ignoreMute: true
                });
            }
        }

        // Suppress speaker self-hearing for ~950 ms so the needle doesn't chase our own reference pluck
        this._suppressMicUntilMs = Math.max(this._suppressMicUntilMs, _nowMs() + suppressMs);
        this._suppressBannerText = `Playing reference ${spec.name} (${spec.targetFreqHz.toFixed(1)} Hz)…`;
        this._syncHeadstockVisuals(idx, "in_tune");
        this._syncGuidanceUI(this.latestReading);
    }

    playAllStrings() {
        this._clearPlayAllTimers();
        const spacingMs = 680;
        for (let i = 0; i < 4; i++) {
            const tid = setTimeout(() => {
                if (!this.isOpen) return;
                this.playStringReference(i, i === 3 ? 950 : 720);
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
            const freqs = allDone
                ? [523.25, 659.25, 783.99, 1046.5] // Calm warm C6/major arpeggio whisper
                : [Math.min(1400, Math.max(440, (targetFreqHz || 440) * 2.0)), Math.min(2100, Math.max(660, (targetFreqHz || 440) * 3.0))];

            freqs.forEach((f, idx) => {
                const t0 = now + (allDone ? idx * 0.085 : 0);
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(f, t0);
                const amp = allDone ? 0.075 : (idx === 0 ? 0.085 : 0.035);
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
            this._playInTuneChime(lockedSpec ? lockedSpec.targetFreqHz : 440, reading.allTuned);
            this._syncPegStates();
            this._syncAllTunedBanner();
        }

        this._syncHeadstockVisuals(
            reading.active || reading.isHoldingLast ? reading.targetStringIndex : (this.engine.mode === "manual" ? this.engine.manualStringIndex : null),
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
        if (d.presetBadge) d.presetBadge.textContent = preset.shortLabel;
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
        for (let i = 0; i < 4; i++) {
            const spec = strings[i];
            if (d.pegNotes[i]) d.pegNotes[i].textContent = spec.name.replace("#", "♯");
            if (d.pegHzs[i]) d.pegHzs[i].textContent = `${spec.targetFreqHz.toFixed(1)} Hz`;
            if (d.nutLabels[i]) d.nutLabels[i].textContent = spec.letter.replace("#", "♯");
        }

        if (d.lockHint) {
            if (this.engine.mode === "manual" && this.engine.manualStringIndex !== null) {
                const locked = strings[this.engine.manualStringIndex];
                d.lockHint.textContent = `Locked on String ${locked.stringNumber} (${locked.name}) · Click Auto to auto-detect`;
            } else if (isChromatic) {
                d.lockHint.textContent = "Chromatic Mode · Pluck any string or fret to check exact pitch";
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

        for (let i = 0; i < 4; i++) {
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

        for (let i = 0; i < 4; i++) {
            const strEl = d.svgStrings[i];
            const postEl = d.svgPosts[i];
            const isActive = !isChromatic && activeIndex === i;
            const isTuned = Boolean(this.engine.tunedStrings[i]);

            if (strEl) {
                const strokeColor = isActive
                    ? palette.primary
                    : (isTuned ? "rgba(110, 231, 183, 0.52)" : "rgba(228, 224, 214, 0.44)");
                strEl.setAttribute("stroke", strokeColor);
                if (strEl.classList) {
                    strEl.classList.toggle("is-vibrating", Boolean(isActive && status !== "idle"));
                }
            }
            if (postEl) {
                const postStroke = isActive
                    ? palette.primary
                    : (isTuned ? "rgba(110, 231, 183, 0.65)" : "rgba(226, 201, 138, 0.42)");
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
        d.guidanceText.textContent = reading?.guidance || "Pluck any open string (G · C · E · A)";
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
        const startAng = Math.PI * 1.12; // -50 cents (left-bottom)
        const endAng = Math.PI * 1.88;   // +50 cents (right-bottom)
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

        // Hold-to-lock progress ring arc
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
                primaryNoteText = activeStr.name.replace("#", "♯");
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
                subFreqText = `${this.engine.preset.shortLabel} · A4 = ${this.engine.a4Hz} Hz`;
            }
        }

        ctx.fillStyle = hasSignal ? "#F8FAFC" : "#94A3B8";
        ctx.font = `700 ${Math.round(badgeR * 0.64)}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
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

        // 8. Bottom Scrolling 3.5-Second Live Pitch History Ribbon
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

        // Plot pitch trace points across the last 3.5 seconds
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
