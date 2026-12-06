/**
 * Audio & Bluetooth Latency Sync Modal (`AudioSyncModal`)
 * =======================================================
 * Calm Studio Obsidian & Acoustic Ivory controller for:
 *   - Output route & Microphone selector + Bluetooth HFP/SCO ochre warning (#D9B86C)
 *   - Quick Presets: Speakers / Wired (0 ms), Bluetooth Earbuds (~160 ms), Calibrated / Custom
 *   - Acoustic Loopback Calibrator (via shared mic AudioContext & AudioWorklet currentFrame)
 *   - 8-Beat Tap-to-Beat Mic-Free Fallback (PointerEvent pointerdown + Space key)
 *   - Live 60 FPS Retina Canvas Ball-vs-Beat Preview + Manual Fine-Tune sliders
 *
 * Headless-safe: all browser globals (window, document, navigator, performance,
 * requestAnimationFrame, localStorage) are guarded for JavaScriptCore (`jsc -m`).
 */

import {
    DEFAULT_PLATFORM_BASELINES,
    LATENCY_PRESETS,
    computeLatencySplit,
    AudioLatencyStore,
    AcousticLoopbackCalibrator,
    TapBeatCalibrator
} from "./latency_calibrator.js";

const PREVIEW_BPM = 100;
const PREVIEW_BEAT_PERIOD_SEC = 60 / PREVIEW_BPM; // 0.600 s
const PREVIEW_LOOKAHEAD_SEC = 0.14;
const PREVIEW_PIXELS_PER_SEC = 180;

const TAP_BPM = 66;
const TAP_BEAT_PERIOD_SEC = 60 / TAP_BPM; // ~0.909 s (half-beat ~454 ms covers full 0..450 ms BT range without wrap)
const TAP_BEAT_PERIOD_MS = TAP_BEAT_PERIOD_SEC * 1000;
const TAP_TOTAL_BEATS = 8;
const TAP_WARMUP_BEATS = 2;

// Calm 4-tier conservatory palette (zero neon green, zero harsh red hexes)
const PALETTE = {
    bgTop: "#0B1018",
    bgBottom: "#080C13",
    gridLine: "rgba(255, 255, 255, 0.055)",
    playhead: "rgba(238, 242, 246, 0.50)",
    playheadGlow: "rgba(94, 184, 138, 0.42)",
    perfect: "#5EB88A",
    good: "#9FD6B7",
    timing: "#D9B86C",
    missed: "#C97A7E",
    ivory: "#EEF2F6",
    muted: "#64748B",
    secondary: "#94A3B8"
};

function _nowMs() {
    if (typeof performance !== "undefined" && performance && typeof performance.now === "function") {
        return performance.now();
    }
    return Date.now();
}

function _clamp(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
}

function _isAndroidBridgePresent() {
    return typeof window !== "undefined" && Boolean(window.LearnMusicAndroid);
}

function _readAndroidRouteInfo() {
    try {
        if (
            typeof window !== "undefined" &&
            window.LearnMusicAndroid &&
            typeof window.LearnMusicAndroid.getAudioRoutingInfo === "function"
        ) {
            const raw = window.LearnMusicAndroid.getAudioRoutingInfo();
            if (typeof raw === "string" && raw.trim()) {
                return JSON.parse(raw);
            }
            if (raw && typeof raw === "object") {
                return raw;
            }
        }
    } catch (_err) {}
    return null;
}

function _ensureAndroidA2dpMode() {
    try {
        if (
            typeof window !== "undefined" &&
            window.LearnMusicAndroid &&
            typeof window.LearnMusicAndroid.ensureA2dpMediaMode === "function"
        ) {
            const res = window.LearnMusicAndroid.ensureA2dpMediaMode();
            if (typeof res === "string" && res.trim().startsWith("{")) {
                return JSON.parse(res);
            }
            return res;
        }
    } catch (_err) {}
    return null;
}

function _platformBaselineMs(androidRoute = null) {
    if (androidRoute && Number.isFinite(Number(androidRoute.estimatedInputPlusDisplayMs))) {
        return Number(androidRoute.estimatedInputPlusDisplayMs);
    }
    if (_isAndroidBridgePresent()) {
        return DEFAULT_PLATFORM_BASELINES?.androidInputPlusDisplayMs ?? 60;
    }
    return DEFAULT_PLATFORM_BASELINES?.desktopInputPlusDisplayMs ?? 38;
}

function _formatPresetLabel(presetId) {
    if (presetId === "speakers_wired") return "Speakers / Wired";
    if (presetId === "bluetooth_earbuds") return "Bluetooth Earbuds";
    if (presetId === "calibrated") return "Calibrated";
    return "Custom";
}

function _confidenceClass(confidence) {
    const c = String(confidence || "").toLowerCase();
    if (c === "high") return "conf-high";
    if (c === "medium") return "conf-medium";
    return "conf-low";
}

export class AudioSyncModal {
    constructor(options = {}) {
        this.store = options.store || new AudioLatencyStore();
        this.mic = options.mic || null;
        this.game = options.game || null;
        this.synth = options.synth || null;
        this.onProfileApplied = typeof options.onProfileApplied === "function" ? options.onProfileApplied : null;
        this.onOpenChange = typeof options.onOpenChange === "function" ? options.onOpenChange : null;
        this.onToast = typeof options.onToast === "function" ? options.onToast : null;

        this.isOpen = false;
        this.activeTab = "loopback"; // "loopback" | "tap"
        this.dom = {};
        this._domBound = false;

        // Current route & input diagnostics
        this.androidRouteInfo = null;
        this.activeInputInfo = null;
        this.inputDevices = [];
        this.outputDevices = [];
        this.isBluetoothOutput = false;
        this.activeRouteKey = this.store && typeof this.store.getActiveRouteKey === "function"
            ? this.store.getActiveRouteKey()
            : "speakers_wired";
        this.outputDisplayLabel = "Speakers / Wired";
        this.hasScoWarning = false;

        // Loopback calibration state
        this._loopbackCalibrator = null;
        this._isMeasuringLoopback = false;
        this._micStartedForCalibration = false;
        this._pendingLoopbackResult = null;
        this._loopbackApplied = false;

        // 8-Beat Tap-to-Beat state
        this._tapCalibrator = null;
        this._isTapRunning = false;
        this._tapOriginAudioSec = 0;
        this._tapOriginPerfMs = 0;
        this._tapNextBeatIndex = 0;
        this._tapSchedulerTimer = null;
        this._tapPulseTimeout = null;
        this._pendingTapResult = null;
        this._tapApplied = false;

        // Live Ball-vs-Beat Preview state (60 FPS Retina Canvas)
        this.canvas = null;
        this.canvasCtx = null;
        this.canvasWidth = 360;
        this.canvasHeight = 146;
        this._rafId = null;
        this._testBeatActive = false;
        this._previewOriginAudioSec = 0;
        this._previewOriginPerfMs = _nowMs();
        this._previewNextBeatIndex = 0;
        this._previewSchedulerTimer = null;
        this._previewLastOffsetSec = 0;
        this._previewBeatFlash = 0;
        this._previewLastBeatNum = 0;

        // Bound window/document listeners
        this._boundKeyDown = (e) => this._handleKeyDown(e);
        this._boundResize = () => this._resizeCanvas();

        // Bind DOM eagerly if running inside a browser document
        this._bindDomIfAvailable();
    }

    _el(id) {
        if (typeof document === "undefined" || !document || typeof document.getElementById !== "function") {
            return null;
        }
        return document.getElementById(id);
    }

    _bindDomIfAvailable() {
        if (this._domBound) return true;
        const overlay = this._el("audioSyncModal");
        if (!overlay) return false;

        this.dom = {
            overlay,
            headerBadge: this._el("audioSyncHeaderBadge"),
            btnClose: this._el("btnCloseAudioSync"),
            outputBadge: this._el("audioSyncOutputBadge"),
            outputLabel: this._el("audioSyncOutputLabel"),
            micSelect: this._el("audioSyncMicSelect"),
            btnRefreshMics: this._el("btnAudioSyncRefreshMics"),
            scoWarning: this._el("audioSyncScoWarning"),
            scoWarningText: this._el("audioSyncScoWarningText"),

            btnPresetSpeakers: this._el("btnSyncPresetSpeakers"),
            btnPresetBluetooth: this._el("btnSyncPresetBluetooth"),
            btnPresetCalibrated: this._el("btnSyncPresetCalibrated"),
            calibratedMeta: this._el("audioSyncCalibratedMeta"),

            btnTabLoopback: this._el("btnSyncTabLoopback"),
            btnTabTap: this._el("btnSyncTabTap"),
            paneLoopback: this._el("syncPaneLoopback"),
            paneTap: this._el("syncPaneTap"),

            levelBar: this._el("audioSyncLevelBar"),
            levelDb: this._el("audioSyncLevelDb"),
            progressLabel: this._el("audioSyncProgressLabel"),
            progressPct: this._el("audioSyncProgressPct"),
            progressFill: this._el("audioSyncProgressFill"),
            calStatus: this._el("audioSyncCalStatus"),
            btnMeasure: this._el("btnAudioSyncMeasure"),
            btnStopMeasure: this._el("btnAudioSyncStopMeasure"),

            resultCard: this._el("audioSyncResultCard"),
            resRoundTrip: this._el("audioSyncResRoundTrip"),
            resAvOffset: this._el("audioSyncResAvOffset"),
            resJitter: this._el("audioSyncResJitter"),
            resConfidence: this._el("audioSyncResConfidence"),
            resPulses: this._el("audioSyncResPulses"),
            btnApplyResult: this._el("btnAudioSyncApplyResult"),

            btnTapPad: this._el("btnAudioSyncTapPad"),
            tapPadTitle: this._el("audioSyncTapPadTitle"),
            tapCount: this._el("audioSyncTapCount"),
            btnTapStart: this._el("btnAudioSyncTapStart"),
            btnTapStop: this._el("btnAudioSyncTapStop"),
            tapStatus: this._el("audioSyncTapStatus"),
            tapResult: this._el("audioSyncTapResult"),
            tapOffsetVal: this._el("audioSyncTapOffsetVal"),
            tapJitterVal: this._el("audioSyncTapJitterVal"),
            tapConfidence: this._el("audioSyncTapConfidence"),
            tapSamples: this._el("audioSyncTapSamples"),
            btnApplyTap: this._el("btnAudioSyncApplyTap"),

            btnTestBeat: this._el("btnAudioSyncTestBeat"),
            testBeatLabel: this._el("audioSyncTestBeatLabel"),
            previewCanvas: this._el("audioSyncPreviewCanvas"),

            avSlider: this._el("audioSyncAvSlider"),
            btnAvMinus: this._el("btnAudioSyncAvMinus"),
            avValue: this._el("audioSyncAvValue"),
            btnAvPlus: this._el("btnAudioSyncAvPlus"),

            advancedDetails: this._el("audioSyncAdvancedDetails"),
            rtSummaryVal: this._el("audioSyncRtSummaryVal"),
            rtSlider: this._el("audioSyncRtSlider"),
            rtValue: this._el("audioSyncRtValue"),
            dspInfo: this._el("audioSyncDspInfo"),
            btnReset: this._el("btnAudioSyncReset"),

            autoSwitchNote: this._el("audioSyncAutoSwitchNote"),
            btnDone: this._el("btnAudioSyncDone")
        };

        this.canvas = this.dom.previewCanvas || null;
        if (this.canvas && typeof this.canvas.getContext === "function") {
            this.canvasCtx = this.canvas.getContext("2d");
        }

        // Backdrop & close buttons
        this.dom.overlay.addEventListener("click", (e) => {
            if (e.target === this.dom.overlay) {
                this.close();
            }
        });
        this.dom.btnClose?.addEventListener("click", () => this.close());
        this.dom.btnDone?.addEventListener("click", () => this.close());

        // Mic picker & refresh
        this.dom.micSelect?.addEventListener("change", (e) => {
            this._handleMicDeviceSelected(e.target.value);
        });
        this.dom.btnRefreshMics?.addEventListener("click", () => {
            this.refreshDevicesAndRoute();
        });

        // Quick Presets
        this.dom.btnPresetSpeakers?.addEventListener("click", () => this._selectPreset("speakers_wired"));
        this.dom.btnPresetBluetooth?.addEventListener("click", () => this._selectPreset("bluetooth_earbuds"));
        this.dom.btnPresetCalibrated?.addEventListener("click", () => this._selectPreset("calibrated"));

        // Mode Tabs (Acoustic Loopback vs 8-Beat Tap Fallback)
        this.dom.btnTabLoopback?.addEventListener("click", () => this.setActiveTab("loopback"));
        this.dom.btnTabTap?.addEventListener("click", () => this.setActiveTab("tap"));

        // Acoustic Loopback actions
        this.dom.btnMeasure?.addEventListener("click", () => this.startLoopbackCalibration());
        this.dom.btnStopMeasure?.addEventListener("click", () => this.stopLoopbackCalibration());
        this.dom.btnApplyResult?.addEventListener("click", () => this._applyPendingLoopbackResult());

        // 8-Beat Tap Fallback actions (PointerEvent pointerdown for zero-delay mobile/Android WebView touch!)
        this.dom.btnTapStart?.addEventListener("click", () => this.startTapCalibration());
        this.dom.btnTapStop?.addEventListener("click", () => this.stopTapCalibration("Tap calibration stopped."));
        this.dom.btnTapPad?.addEventListener("pointerdown", (e) => {
            if (e && typeof e.preventDefault === "function") e.preventDefault();
            this._recordTapHit();
        });
        this.dom.btnApplyTap?.addEventListener("click", () => this._applyPendingTapResult());

        // Live Preview Test Beat toggle
        this.dom.btnTestBeat?.addEventListener("click", () => {
            if (this._testBeatActive) {
                this.stopTestBeat();
            } else {
                this.startTestBeat();
            }
        });

        // Primary Ball-vs-Beat Offset slider & ±5 ms nudge controls
        this.dom.avSlider?.addEventListener("input", (e) => {
            this._handleManualAvOffsetChange(parseInt(e.target.value, 10));
        });
        this.dom.btnAvMinus?.addEventListener("click", () => {
            const cur = this.getActiveProfile().audioVisualOffsetMs || 0;
            this._handleManualAvOffsetChange(_clamp(cur - 5, 0, 450));
        });
        this.dom.btnAvPlus?.addEventListener("click", () => {
            const cur = this.getActiveProfile().audioVisualOffsetMs || 0;
            this._handleManualAvOffsetChange(_clamp(cur + 5, 0, 450));
        });

        // Secondary Mic Scoring Round-Trip slider & Reset button
        this.dom.rtSlider?.addEventListener("input", (e) => {
            this._handleManualRoundTripChange(parseInt(e.target.value, 10));
        });
        this.dom.btnReset?.addEventListener("click", () => {
            this._selectPreset("speakers_wired");
        });

        this._domBound = true;
        return true;
    }

    getActiveProfile() {
        const stored = this.store && typeof this.store.getActiveProfile === "function"
            ? this.store.getActiveProfile()
            : null;
        if (stored && typeof stored === "object") {
            return { ...stored };
        }
        return {
            enabled: false,
            presetId: "speakers_wired",
            audioVisualOffsetMs: 0,
            micRoundTripMs: 0,
            dspLatencyMs: 0,
            measuredJitterMs: null,
            confidence: null,
            outputRouteKey: "speakers_wired",
            inputDeviceLabel: ""
        };
    }

    /**
     * Apply a profile to the store (optionally saving), GameEngine, modal UI, and external callback.
     */
    applyProfile(profile, { save = true, routeKey = null } = {}) {
        const current = this.getActiveProfile();
        const avMs = Math.round(_clamp(profile?.audioVisualOffsetMs ?? current.audioVisualOffsetMs ?? 0, 0, 450));
        const rtMs = Math.round(_clamp(profile?.micRoundTripMs ?? current.micRoundTripMs ?? 0, 0, 600));
        const enabled = profile?.enabled !== undefined ? Boolean(profile.enabled) : (avMs > 0 || rtMs > 0);
        const presetId = profile?.presetId || (enabled ? "custom" : "speakers_wired");
        const defaultDsp = DEFAULT_PLATFORM_BASELINES?.defaultDspLatencyMs ?? 42;
        const dspMs = enabled
            ? Math.round(_clamp(profile?.dspLatencyMs ?? (rtMs > 0 || avMs > 0 ? defaultDsp : 0), 0, 120))
            : 0;

        const rawJitter = profile?.measuredJitterMs;
        const measuredJitterMs = (
            rawJitter !== null &&
            rawJitter !== undefined &&
            rawJitter !== "" &&
            Number.isFinite(Number(rawJitter))
        ) ? Number(rawJitter) : null;

        const normalized = {
            enabled,
            presetId,
            audioVisualOffsetMs: enabled ? avMs : 0,
            micRoundTripMs: enabled ? rtMs : 0,
            dspLatencyMs: enabled ? dspMs : 0,
            measuredJitterMs,
            confidence: profile?.confidence || null,
            outputRouteKey: routeKey || this.activeRouteKey || profile?.outputRouteKey || current.outputRouteKey || "speakers_wired",
            inputDeviceLabel: profile?.inputDeviceLabel ?? this.activeInputInfo?.label ?? current.inputDeviceLabel ?? ""
        };

        let persisted = normalized;
        if (save && this.store && typeof this.store.saveProfile === "function") {
            persisted = this.store.saveProfile(normalized, normalized.outputRouteKey) || normalized;
        }

        if (this.game && typeof this.game.setLatencyCalibration === "function") {
            this.game.setLatencyCalibration(persisted);
        }

        this._syncUIFromProfile(persisted);

        if (this.onProfileApplied) {
            this.onProfileApplied(persisted, {
                hasScoWarning: this.hasScoWarning,
                isBluetoothOutput: this.isBluetoothOutput,
                outputLabel: this.outputDisplayLabel
            });
        }
        return persisted;
    }

    _ensureAudioContext() {
        let ctx = null;
        if (this.synth && typeof this.synth.init === "function") {
            this.synth.init();
            ctx = this.synth.ctx || null;
        }
        if (!ctx && this.mic && typeof this.mic.getAudioContext === "function") {
            ctx = this.mic.getAudioContext();
        }
        if (!ctx && typeof window !== "undefined") {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (typeof Ctx === "function") {
                ctx = new Ctx();
            }
        }
        if (ctx && this.mic && typeof this.mic.setAudioContext === "function") {
            this.mic.setAudioContext(ctx);
        }
        if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
            try {
                ctx.resume();
            } catch (_err) {}
        }
        return ctx;
    }

    async open() {
        this._bindDomIfAvailable();
        if (!this.dom.overlay) return;

        if (this.store && typeof this.store.getActiveRouteKey === "function") {
            const storeKey = this.store.getActiveRouteKey();
            if (storeKey) this.activeRouteKey = storeKey;
        }

        // Pause GameEngine cleanly if running while opening Audio Sync
        if (this.game && this.game.isPlaying && typeof this.game.pause === "function") {
            this.game.pause();
        }

        this.isOpen = true;
        this.dom.overlay.style.display = "flex";

        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("keydown", this._boundKeyDown);
            window.addEventListener("resize", this._boundResize);
        }

        this._syncUIFromProfile(this.getActiveProfile());
        this._resizeCanvas();
        this._startRenderLoop();

        await this.refreshDevicesAndRoute();

        if (this.onOpenChange) {
            this.onOpenChange(true);
        }
    }

    close() {
        const wasOpen = this.isOpen;
        this.isOpen = false;

        this.stopTestBeat();
        this.stopTapCalibration();
        this.stopLoopbackCalibration({ silent: true });
        this._stopRenderLoop();

        if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
            window.removeEventListener("keydown", this._boundKeyDown);
            window.removeEventListener("resize", this._boundResize);
        }

        if (this.dom.overlay) {
            this.dom.overlay.style.display = "none";
        }

        if (wasOpen && this.onOpenChange) {
            this.onOpenChange(false);
        }
    }

    handleAppPause() {
        this.stopTestBeat();
        this.stopTapCalibration();
        this.stopLoopbackCalibration({ silent: true });
    }

    destroy() {
        this.close();
        this.dom = {};
        this.canvas = null;
        this.canvasCtx = null;
        this._domBound = false;
    }

    setActiveTab(tab) {
        const target = tab === "tap" ? "tap" : "loopback";
        this.activeTab = target;

        if (target === "loopback" && this._isTapRunning) {
            this.stopTapCalibration();
        } else if (target === "tap" && this._isMeasuringLoopback) {
            this.stopLoopbackCalibration({ silent: true });
        }

        if (this.dom.btnTabLoopback) {
            const active = target === "loopback";
            this.dom.btnTabLoopback.classList.toggle("active", active);
            this.dom.btnTabLoopback.setAttribute("aria-selected", active ? "true" : "false");
        }
        if (this.dom.btnTabTap) {
            const active = target === "tap";
            this.dom.btnTabTap.classList.toggle("active", active);
            this.dom.btnTabTap.setAttribute("aria-selected", active ? "true" : "false");
        }
        if (this.dom.paneLoopback) {
            this.dom.paneLoopback.classList.toggle("active", target === "loopback");
        }
        if (this.dom.paneTap) {
            this.dom.paneTap.classList.toggle("active", target === "tap");
        }
    }

    _handleKeyDown(e) {
        if (!this.isOpen) return;
        if (e.code === "Escape") {
            e.preventDefault();
            this.close();
            return;
        }
        // Spacebar taps the beat when 8-Beat Tap Fallback is running
        if (e.code === "Space" && this.activeTab === "tap" && this._isTapRunning) {
            const tag = e.target && e.target.tagName ? e.target.tagName : "";
            if (tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
                e.preventDefault();
                if (!e.repeat) {
                    this._recordTapHit();
                }
            }
        }
    }

    /* ======================================================================
       Audio Route & Microphone Input Device Management + BT SCO Warning
       ====================================================================== */

    async refreshDevicesAndRoute(explicitAndroidRoute = null) {
        const androidRoute = explicitAndroidRoute || _readAndroidRouteInfo();
        this.androidRouteInfo = androidRoute;

        let inputs = [];
        let outputs = [];
        let activeInput = null;
        try {
            if (this.mic && typeof this.mic.listInputDevices === "function") {
                inputs = await this.mic.listInputDevices();
            }
            if (this.mic && typeof this.mic.listOutputDevices === "function") {
                outputs = await this.mic.listOutputDevices();
            }
            if (this.mic && typeof this.mic.getActiveInputInfo === "function") {
                activeInput = this.mic.getActiveInputInfo();
            }
        } catch (_err) {}

        this.inputDevices = Array.isArray(inputs) ? inputs : [];
        this.outputDevices = Array.isArray(outputs) ? outputs : [];
        this.activeInputInfo = activeInput;

        // Determine Bluetooth vs Speakers/Wired output state
        let isBtOutput = false;
        let outLabel = "Speakers / Wired";
        if (androidRoute && typeof androidRoute === "object") {
            isBtOutput = Boolean(androidRoute.isBluetoothOutput);
            const rawName = String(androidRoute.outputName || "").trim();
            if (isBtOutput) {
                outLabel = rawName ? `Bluetooth · ${rawName}` : "Bluetooth Audio";
            } else if (androidRoute.outputType === "wired" || androidRoute.outputType === "usb") {
                outLabel = rawName ? `Wired · ${rawName}` : "Wired Headphones";
            } else {
                outLabel = rawName || "Speakers / Wired";
            }
        } else {
            const routeKey = this.store && typeof this.store.resolveRouteKey === "function"
                ? this.store.resolveRouteKey(this.outputDevices)
                : "speakers_wired";
            const storeSaysBt = typeof AudioLatencyStore.isBluetoothRouteKey === "function"
                ? AudioLatencyStore.isBluetoothRouteKey(routeKey)
                : false;
            isBtOutput = Boolean(storeSaysBt);
            const activeOut = this.outputDevices.find((d) => d && d.deviceId === "default")
                || this.outputDevices.find((d) => d && (d.isSelected || d.isActive))
                || this.outputDevices[0]
                || null;
            const rawLbl = activeOut && typeof activeOut.rawLabel === "string"
                ? activeOut.rawLabel.trim()
                : "";
            const cleanName = rawLbl
                ? rawLbl.replace(/^Default\s*-\s*/i, "").replace(/\s*\([^)]*\)\s*$/, "").trim()
                : "";
            if (isBtOutput) {
                outLabel = cleanName ? `Bluetooth · ${cleanName}` : "Bluetooth Audio";
            } else {
                outLabel = cleanName || "Speakers / Wired";
            }
        }

        this.isBluetoothOutput = isBtOutput;
        this.outputDisplayLabel = outLabel;
        if (this.store && typeof this.store.resolveRouteKey === "function") {
            const detectedKey = this.store.resolveRouteKey(androidRoute || this.outputDevices);
            if (detectedKey) {
                this.activeRouteKey = detectedKey;
            }
        }

        // Detect Bluetooth HFP/SCO mic collapse (active mic <= 16 kHz or BT headset mic)
        const scoFlag = Boolean(
            (activeInput && activeInput.isLikelyBluetoothSco) ||
            (androidRoute && androidRoute.isBluetoothScoInput)
        );
        this.hasScoWarning = scoFlag;

        // Populate #audioSyncMicSelect cleanly
        if (this.dom.micSelect && typeof document !== "undefined") {
            const preferredId = this.store && typeof this.store.getPreferredInputDeviceId === "function"
                ? (this.store.getPreferredInputDeviceId() || "")
                : "";
            const currentSelected = preferredId || activeInput?.deviceId || "";

            this.dom.micSelect.innerHTML = "";
            const autoOpt = document.createElement("option");
            autoOpt.value = "";
            autoOpt.textContent = "Built-In / Auto Mic (Recommended)";
            this.dom.micSelect.appendChild(autoOpt);

            for (const dev of this.inputDevices) {
                if (!dev || !dev.deviceId) continue;
                const opt = document.createElement("option");
                opt.value = dev.deviceId;
                const baseLabel = dev.label || `Microphone (${dev.deviceId.slice(0, 6)})`;
                const suffix = dev.isLikelyBluetooth
                    ? " · Bluetooth (Low-BW)"
                    : (dev.isBuiltIn ? " · Built-In" : "");
                opt.textContent = `${baseLabel}${suffix}`;
                if (dev.deviceId === currentSelected || (dev.isSelected && !preferredId)) {
                    opt.selected = true;
                }
                this.dom.micSelect.appendChild(opt);
            }

            if (!preferredId) {
                this.dom.micSelect.value = "";
            }
        }

        // Update Output Badge
        if (this.dom.outputBadge) {
            this.dom.outputBadge.classList.toggle("is-bluetooth", isBtOutput);
        }
        if (this.dom.outputLabel) {
            this.dom.outputLabel.textContent = outLabel;
        }

        // Update Calm Ochre Bluetooth HFP/SCO Warning Pill (#D9B86C)
        if (this.dom.scoWarning) {
            this.dom.scoWarning.style.display = scoFlag ? "flex" : "none";
            if (scoFlag && this.dom.scoWarningText) {
                const warnMsg = activeInput?.warning ||
                    "Bluetooth headset microphone active (8–16 kHz HFP/SCO). Choose Built-In Microphone above to keep 48 kHz A2DP earbuds and accurate note detection.";
                this.dom.scoWarningText.textContent = warnMsg;
            }
        }

        return {
            isBluetoothOutput: isBtOutput,
            outputLabel: outLabel,
            hasScoWarning: scoFlag,
            androidRouteInfo: androidRoute,
            activeInputInfo: activeInput,
            inputs: this.inputDevices,
            outputs: this.outputDevices
        };
    }

    async _handleMicDeviceSelected(deviceId) {
        const cleanId = deviceId ? String(deviceId) : null;
        if (this.store && typeof this.store.setPreferredInputDeviceId === "function") {
            this.store.setPreferredInputDeviceId(cleanId);
        }
        _ensureAndroidA2dpMode();

        try {
            if (this.mic && typeof this.mic.setInputDeviceId === "function") {
                this.activeInputInfo = await this.mic.setInputDeviceId(cleanId);
            }
        } catch (err) {
            if (this.onToast) {
                this.onToast("Could not switch microphone: " + (err?.message || "device busy"), "error");
            }
        }
        await this.refreshDevicesAndRoute();
        if (this.onProfileApplied) {
            this.onProfileApplied(this.getActiveProfile(), {
                hasScoWarning: this.hasScoWarning,
                isBluetoothOutput: this.isBluetoothOutput,
                outputLabel: this.outputDisplayLabel
            });
        }
    }

    /* ======================================================================
       Presets & Manual Sliders (Live Audition)
       ====================================================================== */

    _selectPreset(presetId) {
        let profile = null;
        if (presetId === "speakers_wired" || presetId === "bluetooth_earbuds") {
            if (this.store && typeof this.store.applyPreset === "function") {
                profile = this.store.applyPreset(presetId, this.activeRouteKey);
            } else {
                const preset = LATENCY_PRESETS?.[presetId] || { audioVisualOffsetMs: 0, micRoundTripMs: 0, dspLatencyMs: 0 };
                profile = {
                    enabled: presetId !== "speakers_wired",
                    presetId,
                    audioVisualOffsetMs: preset.audioVisualOffsetMs || 0,
                    micRoundTripMs: preset.micRoundTripMs || 0,
                    dspLatencyMs: preset.dspLatencyMs || 0
                };
            }
        } else {
            // Calibrated / Custom: keep current non-zero values, or use pending calibration / baseline BT split
            const cur = this.getActiveProfile();
            if (cur.audioVisualOffsetMs > 0 || cur.micRoundTripMs > 0) {
                profile = { ...cur, enabled: true, presetId: cur.presetId === "calibrated" ? "calibrated" : "custom" };
            } else if (this._pendingLoopbackResult && this._pendingLoopbackResult.ok) {
                profile = {
                    enabled: true,
                    presetId: "calibrated",
                    audioVisualOffsetMs: this._pendingLoopbackResult.audioVisualOffsetMs,
                    micRoundTripMs: this._pendingLoopbackResult.micRoundTripMs,
                    dspLatencyMs: this._pendingLoopbackResult.dspLatencyMs,
                    measuredJitterMs: this._pendingLoopbackResult.jitterMs,
                    confidence: this._pendingLoopbackResult.confidence
                };
            } else {
                const bt = LATENCY_PRESETS?.bluetooth_earbuds || { audioVisualOffsetMs: 160, micRoundTripMs: 200, dspLatencyMs: 42 };
                profile = {
                    enabled: true,
                    presetId: "custom",
                    audioVisualOffsetMs: bt.audioVisualOffsetMs,
                    micRoundTripMs: bt.micRoundTripMs,
                    dspLatencyMs: bt.dspLatencyMs
                };
            }
        }
        this.applyProfile(profile, { save: true, routeKey: this.activeRouteKey });
    }

    _handleManualAvOffsetChange(avMs) {
        const clampedAv = Math.round(_clamp(avMs, 0, 450));
        const cur = this.getActiveProfile();
        const baseline = _platformBaselineMs(this.androidRouteInfo);
        const defaultDsp = DEFAULT_PLATFORM_BASELINES?.defaultDspLatencyMs ?? 42;

        if (clampedAv === 0 && (cur.micRoundTripMs || 0) === 0) {
            this.applyProfile({
                enabled: false,
                presetId: "speakers_wired",
                audioVisualOffsetMs: 0,
                micRoundTripMs: 0,
                dspLatencyMs: 0
            }, { save: true });
            return;
        }

        // Keep micRoundTripMs coherently coupled when adjusting visual offset manually
        const prevDiff = Number.isFinite(cur.micRoundTripMs) && cur.micRoundTripMs > 0
            ? (cur.micRoundTripMs - (cur.audioVisualOffsetMs || 0))
            : baseline;
        const estimatedRt = clampedAv > 0
            ? Math.round(_clamp(clampedAv + _clamp(prevDiff, 15, 140), clampedAv, 600))
            : 0;

        this.applyProfile({
            ...cur,
            enabled: clampedAv > 0 || estimatedRt > 0,
            presetId: clampedAv === 0 ? "speakers_wired" : "custom",
            audioVisualOffsetMs: clampedAv,
            micRoundTripMs: estimatedRt,
            dspLatencyMs: clampedAv > 0 ? (cur.dspLatencyMs || defaultDsp) : 0
        }, { save: true });
    }

    _handleManualRoundTripChange(rtMs) {
        const clampedRt = Math.round(_clamp(rtMs, 0, 600));
        const cur = this.getActiveProfile();
        const defaultDsp = DEFAULT_PLATFORM_BASELINES?.defaultDspLatencyMs ?? 42;
        const enabled = clampedRt > 0 || (cur.audioVisualOffsetMs || 0) > 0;

        this.applyProfile({
            ...cur,
            enabled,
            presetId: enabled ? "custom" : "speakers_wired",
            micRoundTripMs: clampedRt,
            dspLatencyMs: enabled ? (cur.dspLatencyMs || defaultDsp) : 0
        }, { save: true });
    }

    _syncUIFromProfile(profile) {
        const p = profile || this.getActiveProfile();
        const enabled = Boolean(p.enabled);
        const avMs = enabled ? Math.round(_clamp(p.audioVisualOffsetMs || 0, 0, 450)) : 0;
        const rtMs = enabled ? Math.round(_clamp(p.micRoundTripMs || 0, 0, 600)) : 0;
        const dspMs = enabled ? Math.round(_clamp(p.dspLatencyMs || 0, 0, 120)) : 0;
        const presetId = enabled ? (p.presetId || "custom") : "speakers_wired";

        if (this.dom.headerBadge) {
            this.dom.headerBadge.textContent = `${avMs} ms · ${_formatPresetLabel(presetId)}`;
            this.dom.headerBadge.classList.toggle("is-active", enabled && avMs > 0);
        }

        // Preset buttons
        const setPresetBtn = (btn, active) => {
            if (!btn) return;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        };
        setPresetBtn(this.dom.btnPresetSpeakers, presetId === "speakers_wired");
        setPresetBtn(this.dom.btnPresetBluetooth, presetId === "bluetooth_earbuds");
        setPresetBtn(this.dom.btnPresetCalibrated, presetId === "calibrated" || presetId === "custom");

        if (this.dom.calibratedMeta) {
            if (presetId === "calibrated" || presetId === "custom") {
                this.dom.calibratedMeta.textContent = `${avMs} ms`;
            } else {
                this.dom.calibratedMeta.textContent = "Custom";
            }
        }

        // Sliders & numeric readouts
        if (this.dom.avSlider && document?.activeElement !== this.dom.avSlider) {
            this.dom.avSlider.value = String(avMs);
        }
        if (this.dom.avValue) {
            this.dom.avValue.textContent = `${avMs} ms`;
        }
        if (this.dom.rtSlider && document?.activeElement !== this.dom.rtSlider) {
            this.dom.rtSlider.value = String(rtMs);
        }
        if (this.dom.rtValue) {
            this.dom.rtValue.textContent = `${rtMs} ms`;
        }
        if (this.dom.rtSummaryVal) {
            this.dom.rtSummaryVal.textContent = `${rtMs} ms`;
        }
        if (this.dom.dspInfo) {
            this.dom.dspInfo.textContent = enabled
                ? `DSP window offset: ${dspMs} ms (total mic back-date: ${rtMs + dspMs} ms)`
                : "DSP window offset: 0 ms (42 ms when calibrated)";
        }
    }

    /* ======================================================================
       Acoustic Loopback Calibrator (Chirp Train + Matched-Filter Correlation)
       ====================================================================== */

    _setCalStatus(text, tone = "") {
        if (!this.dom.calStatus) return;
        this.dom.calStatus.textContent = text;
        this.dom.calStatus.classList.remove("is-ok", "is-warn", "is-error");
        if (tone === "ok") this.dom.calStatus.classList.add("is-ok");
        else if (tone === "warn") this.dom.calStatus.classList.add("is-warn");
        else if (tone === "error") this.dom.calStatus.classList.add("is-error");
    }

    async startLoopbackCalibration() {
        if (this._isMeasuringLoopback) return;

        // Stop competing preview / tap sounds cleanly
        this.stopTestBeat();
        this.stopTapCalibration();

        const ctx = this._ensureAudioContext();
        if (!ctx || !this.mic) {
            this._setCalStatus("Audio or microphone interface unavailable in this environment.", "error");
            return;
        }

        // Guard Android Bluetooth earbuds into 48 kHz A2DP before opening the mic
        _ensureAndroidA2dpMode();

        this._isMeasuringLoopback = true;
        this._pendingLoopbackResult = null;
        this._loopbackApplied = false;
        this._micStartedForCalibration = false;

        if (this.dom.btnMeasure) this.dom.btnMeasure.disabled = true;
        if (this.dom.btnStopMeasure) this.dom.btnStopMeasure.style.display = "inline-flex";
        if (this.dom.resultCard) this.dom.resultCard.style.display = "none";
        if (this.dom.progressFill) this.dom.progressFill.style.width = "4%";
        if (this.dom.progressPct) this.dom.progressPct.textContent = "0%";
        if (this.dom.progressLabel) this.dom.progressLabel.textContent = "Starting microphone...";
        this._setCalStatus("Preparing Built-In Microphone and waking Bluetooth A2DP link...");

        try {
            // Apply preferred input device ID before AcousticLoopbackCalibrator starts mic
            const prefId = this.store && typeof this.store.getPreferredInputDeviceId === "function"
                ? this.store.getPreferredInputDeviceId()
                : null;
            if (prefId && typeof this.mic.setInputDeviceId === "function" && !this.mic.isListening) {
                await this.mic.setInputDeviceId(prefId);
            }

            const baselineMs = _platformBaselineMs(this.androidRouteInfo);
            this._loopbackCalibrator = new AcousticLoopbackCalibrator({
                mic: this.mic,
                isAndroid: _isAndroidBridgePresent(),
                estimatedInputPlusDisplayMs: baselineMs,
                onProgress: (prog) => this._handleLoopbackProgress(prog)
            });

            const result = await this._loopbackCalibrator.run();
            await this.refreshDevicesAndRoute();
            if (!this._isMeasuringLoopback || result?.cancelled) {
                return;
            }

            if (result && result.ok) {
                this._pendingLoopbackResult = result;
                this._renderLoopbackResult(result);
                if (this.dom.progressFill) this.dom.progressFill.style.width = "100%";
                if (this.dom.progressPct) this.dom.progressPct.textContent = "100%";
                if (this.dom.progressLabel) {
                    this.dom.progressLabel.textContent = `Measured · ${result.validPulses}/${result.totalPulses} pulses`;
                }
                this._setCalStatus(
                    `Measured ${Math.round(result.roundTripHwMs)} ms round-trip (${Math.round(result.audioVisualOffsetMs)} ms Ball-vs-Beat). Click Apply to save.`,
                    "ok"
                );
            } else {
                const errText = result?.error || "Could not hear clear calibration chirps. Hold one earbud 1–3 cm from the built-in mic, raise volume to ~70%, or try the 8-Beat Tap Fallback.";
                this._setCalStatus(errText, "warn");
                if (this.dom.progressLabel) this.dom.progressLabel.textContent = "Low signal — retry or use Tap Fallback";
            }
        } catch (err) {
            this._setCalStatus("Calibration error: " + (err?.message || "microphone unavailable"), "error");
        } finally {
            this._cleanupLoopbackState();
        }
    }

    _handleLoopbackProgress(prog = {}) {
        if (!prog) return;
        const levelDb = Number.isFinite(Number(prog.levelDb)) ? Number(prog.levelDb) : -60;
        const levelPct = _clamp(((levelDb + 60) / 56) * 100, 0, 100);
        if (this.dom.levelBar) {
            this.dom.levelBar.style.width = `${levelPct.toFixed(0)}%`;
        }
        if (this.dom.levelDb) {
            this.dom.levelDb.textContent = levelDb <= -59 ? "-- dB" : `${Math.round(levelDb)} dB`;
        }

        const step = Number(prog.step) || 0;
        const total = Number(prog.total) || 7;
        const phase = String(prog.phase || "");

        if (phase === "wakeup") {
            if (this.dom.progressLabel) this.dom.progressLabel.textContent = "Waking Bluetooth A2DP...";
            if (this.dom.progressFill) this.dom.progressFill.style.width = "10%";
            if (this.dom.progressPct) this.dom.progressPct.textContent = "10%";
        } else if (phase === "pulse" || phase === "chirp" || step > 0) {
            const pct = Math.round(_clamp(12 + (step / Math.max(1, total)) * 80, 12, 95));
            if (this.dom.progressLabel) {
                const lastStr = Number.isFinite(Number(prog.pulseMs))
                    ? ` · ${Math.round(Number(prog.pulseMs))} ms`
                    : "";
                this.dom.progressLabel.textContent = `Pulse ${step}/${total}${lastStr}`;
            }
            if (this.dom.progressFill) this.dom.progressFill.style.width = `${pct}%`;
            if (this.dom.progressPct) this.dom.progressPct.textContent = `${pct}%`;
        } else if (phase === "analyzing") {
            if (this.dom.progressLabel) this.dom.progressLabel.textContent = "Analyzing cross-correlation...";
            if (this.dom.progressFill) this.dom.progressFill.style.width = "96%";
            if (this.dom.progressPct) this.dom.progressPct.textContent = "96%";
        }
    }

    _renderLoopbackResult(res) {
        if (!this.dom.resultCard || !res) return;
        this.dom.resultCard.style.display = "flex";
        if (this.dom.resRoundTrip) {
            this.dom.resRoundTrip.textContent = `${Math.round(res.roundTripHwMs || 0)} ms`;
        }
        if (this.dom.resAvOffset) {
            this.dom.resAvOffset.textContent = `${Math.round(res.audioVisualOffsetMs || 0)} ms`;
        }
        if (this.dom.resJitter) {
            const jit = Number.isFinite(Number(res.jitterMs)) ? Number(res.jitterMs).toFixed(1) : "0.0";
            this.dom.resJitter.textContent = `±${jit} ms`;
        }
        if (this.dom.resConfidence) {
            const conf = String(res.confidence || "medium");
            this.dom.resConfidence.textContent = conf.charAt(0).toUpperCase() + conf.slice(1);
            this.dom.resConfidence.className = `sync-confidence-badge ${_confidenceClass(conf)}`;
        }
        if (this.dom.resPulses) {
            this.dom.resPulses.textContent = `${res.validPulses || 0}/${res.totalPulses || 7} pulses matched`;
        }
        if (this.dom.btnApplyResult) {
            this.dom.btnApplyResult.textContent = "Apply";
            this.dom.btnApplyResult.classList.remove("is-applied");
            this.dom.btnApplyResult.disabled = false;
        }
    }

    _applyPendingLoopbackResult() {
        const res = this._pendingLoopbackResult;
        if (!res || !res.ok) return;

        const applied = this.applyProfile({
            enabled: (res.audioVisualOffsetMs || 0) > 0 || (res.micRoundTripMs || 0) > 0,
            presetId: "calibrated",
            audioVisualOffsetMs: Math.round(res.audioVisualOffsetMs || 0),
            micRoundTripMs: Math.round(res.micRoundTripMs || res.roundTripHwMs || 0),
            dspLatencyMs: Math.round(res.dspLatencyMs ?? (DEFAULT_PLATFORM_BASELINES?.defaultDspLatencyMs ?? 42)),
            measuredJitterMs: res.jitterMs ?? null,
            confidence: res.confidence || "high"
        }, { save: true });

        this._loopbackApplied = true;
        if (this.dom.btnApplyResult) {
            this.dom.btnApplyResult.textContent = "Applied ✓";
            this.dom.btnApplyResult.classList.add("is-applied");
        }
        this._setCalStatus(
            `Applied calibrated sync: ${applied.audioVisualOffsetMs} ms Ball-vs-Beat · ${applied.micRoundTripMs} ms Mic Round-Trip.`,
            "ok"
        );
        if (this.onToast) {
            this.onToast(`Audio sync calibrated (${applied.audioVisualOffsetMs} ms).`, "success");
        }
    }

    stopLoopbackCalibration({ silent = false } = {}) {
        if (this._loopbackCalibrator && typeof this._loopbackCalibrator.cancel === "function") {
            try {
                this._loopbackCalibrator.cancel();
            } catch (_err) {}
        }
        const wasMeasuring = this._isMeasuringLoopback;
        this._cleanupLoopbackState();
        if (wasMeasuring && !silent) {
            this._setCalStatus("Measurement stopped.");
            if (this.dom.progressLabel) this.dom.progressLabel.textContent = "Stopped";
        }
    }

    _cleanupLoopbackState() {
        this._isMeasuringLoopback = false;
        this._loopbackCalibrator = null;
        if (this.mic && typeof this.mic.setCalibrationTap === "function") {
            try {
                this.mic.setCalibrationTap(null);
            } catch (_err) {}
        }
        if (this._micStartedForCalibration && this.mic && typeof this.mic.stop === "function") {
            try {
                this.mic.stop();
            } catch (_err) {}
        }
        this._micStartedForCalibration = false;

        if (this.dom.btnMeasure) this.dom.btnMeasure.disabled = false;
        if (this.dom.btnStopMeasure) this.dom.btnStopMeasure.style.display = "none";
        if (this.dom.levelBar) this.dom.levelBar.style.width = "0%";
        if (this.dom.levelDb) this.dom.levelDb.textContent = "-- dB";
    }

    /* ======================================================================
       8-Beat Tap-to-Beat Mic-Free Fallback
       ====================================================================== */

    startTapCalibration() {
        this.stopTestBeat();
        this.stopLoopbackCalibration({ silent: true });

        const ctx = this._ensureAudioContext();
        if (!ctx) return;

        const nowAudio = ctx.currentTime || 0;
        const nowPerf = _nowMs();
        const leadInSec = 0.25;

        this._tapOriginAudioSec = nowAudio + leadInSec;
        this._tapOriginPerfMs = nowPerf + leadInSec * 1000;
        this._tapNextBeatIndex = 0;
        this._pendingTapResult = null;
        this._tapApplied = false;
        this._isTapRunning = true;

        this._tapCalibrator = new TapBeatCalibrator({
            bpm: TAP_BPM,
            totalTaps: TAP_TOTAL_BEATS,
            warmupTaps: TAP_WARMUP_BEATS,
            beatOriginMs: this._tapOriginPerfMs,
            currentOffsetMs: 0,
            estimatedInputPlusDisplayMs: _platformBaselineMs(this.androidRouteInfo)
        });

        if (this.dom.btnTapPad) this.dom.btnTapPad.disabled = false;
        if (this.dom.tapPadTitle) this.dom.tapPadTitle.textContent = "Tap on the Beat";
        if (this.dom.tapCount) this.dom.tapCount.textContent = `0 / ${TAP_TOTAL_BEATS} beats (2 warm-up)`;
        if (this.dom.btnTapStart) this.dom.btnTapStart.textContent = "Restart";
        if (this.dom.btnTapStop) this.dom.btnTapStop.style.display = "inline-flex";
        if (this.dom.tapResult) this.dom.tapResult.style.display = "none";
        if (this.dom.tapStatus) {
            this.dom.tapStatus.textContent = "Listen to the steady pulse and tap right when you hear each click...";
            this.dom.tapStatus.className = "audio-sync-status-line";
        }

        this._scheduleTapBeats();
        if (this._tapSchedulerTimer && typeof clearInterval === "function") {
            clearInterval(this._tapSchedulerTimer);
        }
        this._tapSchedulerTimer = typeof setInterval === "function"
            ? setInterval(() => this._scheduleTapBeats(), 30)
            : null;
    }

    _scheduleTapBeats() {
        if (!this._isTapRunning) return;
        const ctx = this._ensureAudioContext();
        if (!ctx) return;
        const nowAudio = ctx.currentTime || 0;
        const horizon = nowAudio + PREVIEW_LOOKAHEAD_SEC;

        while (true) {
            const beatAudioTime = this._tapOriginAudioSec + this._tapNextBeatIndex * TAP_BEAT_PERIOD_SEC;
            if (beatAudioTime > horizon) break;
            if (beatAudioTime >= nowAudio - 0.02) {
                this._playGentleClick(ctx, Math.max(nowAudio + 0.002, beatAudioTime), this._tapNextBeatIndex % 4 === 0);
            }
            this._tapNextBeatIndex++;
            // Safety cap (~30s) so unattended clicks don't run forever
            if (this._tapNextBeatIndex > 40) {
                this.stopTapCalibration("Timed out — press Start to try again.");
                break;
            }
        }
    }

    _recordTapHit() {
        if (!this._isTapRunning || !this._tapCalibrator) return;

        // Pulse pad visually
        if (this.dom.btnTapPad) {
            this.dom.btnTapPad.classList.add("is-pulsing");
            if (this._tapPulseTimeout && typeof clearTimeout === "function") {
                clearTimeout(this._tapPulseTimeout);
            }
            this._tapPulseTimeout = typeof setTimeout === "function"
                ? setTimeout(() => {
                    this.dom.btnTapPad?.classList.remove("is-pulsing");
                }, 110)
                : null;
        }

        // Convert current AudioContext clock cleanly onto the exact beatOriginMs reference
        const ctx = this._ensureAudioContext();
        const tapTimeMs = ctx
            ? this._tapOriginPerfMs + ((ctx.currentTime || 0) - this._tapOriginAudioSec) * 1000
            : _nowMs();

        const step = this._tapCalibrator.recordTap(tapTimeMs);
        if (!step) return;

        if (this.dom.tapCount) {
            const label = step.isWarmup
                ? `Warm-up ${step.tapCount}/${step.warmupTaps} · Keep tapping`
                : `Beat ${step.tapCount} / ${step.totalTaps}`;
            this.dom.tapCount.textContent = label;
        }

        if (step.complete) {
            const res = step.result || (typeof this._tapCalibrator.getResult === "function" ? this._tapCalibrator.getResult() : null);
            this.stopTapCalibration();
            if (res && res.ok) {
                this._pendingTapResult = res;
                this._renderTapResult(res);
                if (this.dom.tapStatus) {
                    this.dom.tapStatus.textContent = `Measured ${Math.round(res.audioVisualOffsetMs)} ms visual offset. Click Apply to save.`;
                    this.dom.tapStatus.className = "audio-sync-status-line is-ok";
                }
            } else {
                if (this.dom.tapStatus) {
                    this.dom.tapStatus.textContent = "Taps were too uneven — try again with a steady pulse.";
                    this.dom.tapStatus.className = "audio-sync-status-line is-warn";
                }
            }
        }
    }

    _renderTapResult(res) {
        if (!this.dom.tapResult || !res) return;
        this.dom.tapResult.style.display = "flex";
        if (this.dom.tapOffsetVal) {
            this.dom.tapOffsetVal.textContent = `${Math.round(res.audioVisualOffsetMs || 0)} ms`;
        }
        if (this.dom.tapJitterVal) {
            const jit = Number.isFinite(Number(res.jitterMs)) ? Number(res.jitterMs).toFixed(1) : "0.0";
            this.dom.tapJitterVal.textContent = `±${jit} ms`;
        }
        if (this.dom.tapConfidence) {
            const conf = String(res.confidence || "medium");
            this.dom.tapConfidence.textContent = conf.charAt(0).toUpperCase() + conf.slice(1);
            this.dom.tapConfidence.className = `sync-confidence-badge ${_confidenceClass(conf)}`;
        }
        if (this.dom.tapSamples) {
            this.dom.tapSamples.textContent = `${res.validTaps || 6} beats measured`;
        }
        if (this.dom.btnApplyTap) {
            this.dom.btnApplyTap.textContent = "Apply";
            this.dom.btnApplyTap.classList.remove("is-applied");
        }
    }

    _applyPendingTapResult() {
        const res = this._pendingTapResult;
        if (!res || !res.ok) return;

        const avMs = Math.round(_clamp(res.audioVisualOffsetMs ?? res.medianOffsetMs ?? 0, 0, 450));
        const baseline = _platformBaselineMs(this.androidRouteInfo);
        const rtMs = Number.isFinite(Number(res.micRoundTripMs))
            ? Math.round(_clamp(res.micRoundTripMs, 0, 600))
            : (avMs > 0 ? Math.round(_clamp(avMs + baseline, 0, 600)) : 0);
        const defaultDsp = DEFAULT_PLATFORM_BASELINES?.defaultDspLatencyMs ?? 42;

        const applied = this.applyProfile({
            enabled: avMs > 0,
            presetId: avMs > 0 ? "calibrated" : "speakers_wired",
            audioVisualOffsetMs: avMs,
            micRoundTripMs: rtMs,
            dspLatencyMs: avMs > 0 ? (res.dspLatencyMs ?? defaultDsp) : 0,
            measuredJitterMs: res.jitterMs ?? null,
            confidence: res.confidence || "medium"
        }, { save: true });

        this._tapApplied = true;
        if (this.dom.btnApplyTap) {
            this.dom.btnApplyTap.textContent = "Applied ✓";
            this.dom.btnApplyTap.classList.add("is-applied");
        }
        if (this.dom.tapStatus) {
            this.dom.tapStatus.textContent = `Applied ${applied.audioVisualOffsetMs} ms Ball-vs-Beat offset.`;
            this.dom.tapStatus.className = "audio-sync-status-line is-ok";
        }
        if (this.onToast) {
            this.onToast(`Audio sync calibrated (${applied.audioVisualOffsetMs} ms).`, "success");
        }
    }

    stopTapCalibration(statusMessage = null) {
        this._isTapRunning = false;
        if (this._tapSchedulerTimer && typeof clearInterval === "function") {
            clearInterval(this._tapSchedulerTimer);
        }
        this._tapSchedulerTimer = null;
        if (this._tapPulseTimeout && typeof clearTimeout === "function") {
            clearTimeout(this._tapPulseTimeout);
        }
        this._tapPulseTimeout = null;
        if (this.dom.btnTapPad) {
            this.dom.btnTapPad.disabled = true;
            this.dom.btnTapPad.classList.remove("is-pulsing");
        }
        if (this.dom.btnTapStart) {
            this.dom.btnTapStart.textContent = "Start 8-Beat Test";
        }
        if (this.dom.btnTapStop) {
            this.dom.btnTapStop.style.display = "none";
        }
        if (statusMessage && this.dom.tapStatus) {
            this.dom.tapStatus.textContent = statusMessage;
            this.dom.tapStatus.className = "audio-sync-status-line";
        }
    }

    /* ======================================================================
       Live 60 FPS Ball-vs-Beat Retina Preview + Offset-Compensated Test Beat
       ====================================================================== */

    startTestBeat() {
        if (this._testBeatActive) return;
        this.stopTapCalibration();
        this.stopLoopbackCalibration({ silent: true });

        const ctx = this._ensureAudioContext();
        if (!ctx) return;

        const nowAudio = ctx.currentTime || 0;
        const avSec = this._getCurrentAvOffsetSec();
        // Start visual beat 0 far enough ahead so even a 450 ms audio lead schedules cleanly!
        const leadInSec = Math.max(0.50, avSec + 0.08);
        this._previewOriginAudioSec = nowAudio + leadInSec;
        this._previewOriginPerfMs = _nowMs() + leadInSec * 1000;
        this._previewNextBeatIndex = 0;
        this._previewLastOffsetSec = avSec;
        this._testBeatActive = true;

        if (this.dom.btnTestBeat) {
            this.dom.btnTestBeat.classList.add("active");
            this.dom.btnTestBeat.setAttribute("aria-pressed", "true");
        }
        if (this.dom.testBeatLabel) {
            this.dom.testBeatLabel.textContent = "Test Beat ON";
        }

        this._schedulePreviewClicks();
        if (this._previewSchedulerTimer && typeof clearInterval === "function") {
            clearInterval(this._previewSchedulerTimer);
        }
        this._previewSchedulerTimer = typeof setInterval === "function"
            ? setInterval(() => this._schedulePreviewClicks(), 25)
            : null;
    }

    stopTestBeat() {
        this._testBeatActive = false;
        if (this._previewSchedulerTimer && typeof clearInterval === "function") {
            clearInterval(this._previewSchedulerTimer);
        }
        this._previewSchedulerTimer = null;
        if (this.dom.btnTestBeat) {
            this.dom.btnTestBeat.classList.remove("active");
            this.dom.btnTestBeat.setAttribute("aria-pressed", "false");
        }
        if (this.dom.testBeatLabel) {
            this.dom.testBeatLabel.textContent = "Test Beat OFF";
        }
    }

    _getCurrentAvOffsetSec() {
        const p = this.getActiveProfile();
        if (!p.enabled) return 0;
        return _clamp(p.audioVisualOffsetMs || 0, 0, 450) / 1000;
    }

    _schedulePreviewClicks() {
        if (!this._testBeatActive) return;
        const ctx = this._ensureAudioContext();
        if (!ctx) return;

        const nowAudio = ctx.currentTime || 0;
        const avSec = this._getCurrentAvOffsetSec();
        const horizon = nowAudio + PREVIEW_LOOKAHEAD_SEC;

        // If user dragged the slider significantly while running, fast-forward past beats already in the past
        if (Math.abs(avSec - this._previewLastOffsetSec) > 0.001) {
            this._previewLastOffsetSec = avSec;
        }

        while (true) {
            const visualBeatAudioSec = this._previewOriginAudioSec + this._previewNextBeatIndex * PREVIEW_BEAT_PERIOD_SEC;
            // Emit audio click EARLY by audioVisualOffsetMs so Bluetooth earbuds deliver sound RIGHT at ball contact!
            const emitAudioSec = visualBeatAudioSec - avSec;
            if (emitAudioSec > horizon) break;
            if (emitAudioSec >= nowAudio - 0.015) {
                const isDownbeat = (this._previewNextBeatIndex % 4) === 0;
                this._playGentleClick(ctx, Math.max(nowAudio + 0.002, emitAudioSec), isDownbeat);
            }
            this._previewNextBeatIndex++;
        }
    }

    _playGentleClick(ctx, whenSec, isDownbeat = false) {
        if (!ctx || typeof ctx.createOscillator !== "function" || typeof ctx.createGain !== "function") return;
        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = Math.max(ctx.currentTime || 0, whenSec);

            osc.type = "sine";
            osc.frequency.setValueAtTime(isDownbeat ? 1280 : 880, t0);
            osc.frequency.exponentialRampToValueAtTime(220, t0 + 0.032);

            const level = isDownbeat ? 0.34 : 0.22;
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.linearRampToValueAtTime(level, t0 + 0.002);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);

            osc.connect(gain);
            if (ctx.destination) {
                gain.connect(ctx.destination);
            }
            osc.start(t0);
            osc.stop(t0 + 0.048);
        } catch (_err) {}
    }

    _resizeCanvas() {
        if (!this.canvas || typeof window === "undefined") return;
        const rect = typeof this.canvas.getBoundingClientRect === "function"
            ? this.canvas.getBoundingClientRect()
            : { width: 360, height: 146 };
        const w = Math.max(220, Math.round(rect.width || 360));
        const h = Math.max(96, Math.round(rect.height || 146));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        this.canvasWidth = w;
        this.canvasHeight = h;
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        if (this.canvasCtx && typeof this.canvasCtx.setTransform === "function") {
            this.canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        this._drawPreviewFrame();
    }

    _startRenderLoop() {
        if (this._rafId !== null) return;
        if (typeof requestAnimationFrame !== "function") {
            this._drawPreviewFrame();
            return;
        }
        const tick = () => {
            if (!this.isOpen) {
                this._rafId = null;
                return;
            }
            if (this._testBeatActive) {
                this._schedulePreviewClicks();
            }
            this._drawPreviewFrame();
            this._rafId = requestAnimationFrame(tick);
        };
        this._rafId = requestAnimationFrame(tick);
    }

    _stopRenderLoop() {
        if (this._rafId !== null && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(this._rafId);
        }
        this._rafId = null;
    }

    _drawPreviewFrame() {
        const ctx = this.canvasCtx;
        if (!ctx) return;

        const w = this.canvasWidth;
        const h = this.canvasHeight;
        const hitX = Math.round(w * 0.28);
        const trackY = Math.round(h * 0.72);
        const arcHeight = Math.max(30, Math.round(h * 0.42));

        // 1. Studio Obsidian backdrop
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, PALETTE.bgTop);
        bgGrad.addColorStop(1, PALETTE.bgBottom);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Compute current visual beat timeline
        let visualSec = 0;
        const active = this._testBeatActive;
        if (active) {
            const audioCtx = this.synth?.ctx || (this.mic && typeof this.mic.getAudioContext === "function" ? this.mic.getAudioContext() : null);
            if (audioCtx && Number.isFinite(audioCtx.currentTime)) {
                visualSec = audioCtx.currentTime - this._previewOriginAudioSec;
            } else {
                visualSec = (_nowMs() - this._previewOriginPerfMs) / 1000;
            }
        } else {
            // Calm ambient preview cycle when Test Beat is OFF
            visualSec = ((_nowMs() - this._previewOriginPerfMs) / 1000);
        }

        const beatFloat = visualSec / PREVIEW_BEAT_PERIOD_SEC;
        const beatFloor = Math.floor(beatFloat);
        const phase = beatFloat - beatFloor; // [0, 1)
        const beatInBar = ((beatFloor % 4) + 4) % 4; // 0..3

        // Impact flash intensity near phase 0 (ball landing on playhead bar)
        const contactGlow = phase < 0.22 ? Math.pow(1 - phase / 0.22, 2) : 0;

        // 2. Subtle horizontal track line
        ctx.strokeStyle = PALETTE.gridLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(12, trackY);
        ctx.lineTo(w - 12, trackY);
        ctx.stroke();

        // 3. Scrolling upcoming beat markers (moving right -> left onto hitX)
        const firstVisibleBeat = beatFloor - 1;
        const lastVisibleBeat = beatFloor + 4;
        for (let b = firstVisibleBeat; b <= lastVisibleBeat; b++) {
            const dt = (b - beatFloat) * PREVIEW_BEAT_PERIOD_SEC;
            const bx = hitX + dt * PREVIEW_PIXELS_PER_SEC;
            if (bx < -20 || bx > w + 20) continue;

            const isDownbeat = (((b % 4) + 4) % 4) === 0;
            const passed = b < beatFloor || (b === beatFloor && phase > 0.08);
            const alpha = active ? (passed ? 0.22 : 0.88) : (passed ? 0.14 : 0.40);

            // Vertical barline tick
            ctx.strokeStyle = isDownbeat
                ? `rgba(233, 213, 161, ${alpha * 0.45})`
                : `rgba(148, 163, 184, ${alpha * 0.28})`;
            ctx.lineWidth = isDownbeat ? 1.5 : 1;
            ctx.beginPath();
            ctx.moveTo(bx, trackY - 20);
            ctx.lineTo(bx, trackY + 14);
            ctx.stroke();

            // Beat target pill on track
            const pillR = isDownbeat ? 6.5 : 5;
            ctx.fillStyle = isDownbeat
                ? `rgba(94, 184, 138, ${alpha})`
                : `rgba(159, 214, 183, ${alpha * 0.78})`;
            ctx.beginPath();
            ctx.arc(bx, trackY, pillR, 0, Math.PI * 2);
            ctx.fill();
        }

        // 4. Glowing Target Playhead Bar at hitX
        ctx.save();
        if (active && contactGlow > 0.02) {
            ctx.strokeStyle = `rgba(94, 184, 138, ${0.25 + contactGlow * 0.65})`;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(hitX, 16);
            ctx.lineTo(hitX, h - 14);
            ctx.stroke();

            // Subtle expanding sage contact ring
            const ringR = 10 + (1 - contactGlow) * 18;
            ctx.strokeStyle = `rgba(94, 184, 138, ${contactGlow * 0.72})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(hitX, trackY, ringR, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.strokeStyle = active ? PALETTE.playhead : "rgba(148, 163, 184, 0.28)";
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(hitX, 16);
        ctx.lineTo(hitX, h - 14);
        ctx.stroke();
        ctx.restore();

        // 5. Parabolic Bouncing Ball landing on (hitX, trackY - ballR) at phase === 0
        const ballR = 8.5;
        const bounceNorm = Math.sin(Math.PI * phase);
        const ballY = (trackY - ballR - 1) - bounceNorm * arcHeight;

        // Soft drop shadow on track
        const shadowScale = 1 - bounceNorm * 0.45;
        ctx.fillStyle = `rgba(94, 184, 138, ${active ? 0.22 * shadowScale : 0.10 * shadowScale})`;
        ctx.beginPath();
        ctx.ellipse(hitX, trackY + 2, 11 * shadowScale, 3.2 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3D-shaded conservatory ivory/sage ball
        const ballGrad = ctx.createRadialGradient(hitX - 2.5, ballY - 2.5, 1.5, hitX, ballY, ballR);
        if (active) {
            ballGrad.addColorStop(0, "#FFFFFF");
            ballGrad.addColorStop(0.55, contactGlow > 0.2 ? PALETTE.good : PALETTE.ivory);
            ballGrad.addColorStop(1, PALETTE.perfect);
        } else {
            ballGrad.addColorStop(0, "rgba(238, 242, 246, 0.72)");
            ballGrad.addColorStop(1, "rgba(148, 163, 184, 0.45)");
        }
        ctx.fillStyle = ballGrad;
        ctx.beginPath();
        ctx.arc(hitX, ballY, ballR, 0, Math.PI * 2);
        ctx.fill();

        // 6. Calm HUD readout (top-left beat dots, top-right offset)
        const avMs = Math.round(this._getCurrentAvOffsetSec() * 1000);
        ctx.font = "600 10.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.textBaseline = "top";
        ctx.textAlign = "right";
        ctx.fillStyle = avMs > 0 ? PALETTE.good : PALETTE.secondary;
        ctx.fillText(avMs > 0 ? `Audio lead: ${avMs} ms` : "0 ms · Wired / Speakers", w - 12, 10);

        // 4 beat indicator dots (top-left)
        for (let i = 0; i < 4; i++) {
            const dx = 16 + i * 11;
            const isCur = active && i === beatInBar;
            ctx.fillStyle = isCur
                ? (i === 0 ? PALETTE.timing : PALETTE.perfect)
                : "rgba(148, 163, 184, 0.26)";
            ctx.beginPath();
            ctx.arc(dx, 15, isCur ? 3.5 : 2.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Bottom hint when silent
        if (!active) {
            ctx.font = "500 10px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
            ctx.textAlign = "right";
            ctx.textBaseline = "bottom";
            ctx.fillStyle = PALETTE.muted;
            ctx.fillText("Tap Test Beat ON to audition sync", w - 12, h - 8);
        }
    }
}
