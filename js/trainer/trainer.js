/**
 * Acoustic Sound & Data Trainer Controller (61-Key Piano, G-C-E-A Ukulele, Steel-String Guitar & Hindustani Vocal)
 * =================================================================================================================
 * Guides the user step-by-step through acoustic WAV data collection with play-along
 * reference tones/strums/swaras, synchronized countdown metronome, instrument-aware mini
 * visualizer (61-key keyboard, 4-string ukulele diagram, 6-string guitar diagram, OR
 * Hindustani Swara guide), live audio level meter, instant playback review, and live server recalibration.
 */

import { DATASET_STEPS, CATEGORIES } from "./curriculum.js";
import { UKULELE_TRAINING_CURRICULUM, UKULELE_DATASET_CATEGORIES } from "./ukulele_curriculum.js";
import {
    GUITAR_TRAINING_CURRICULUM,
    GUITAR_DATASET_CATEGORIES,
    GUITAR_SPEC,
    GUITAR_PLAYER_VIEW_STRINGS
} from "./guitar_curriculum.js";
import {
    VOCAL_TRAINING_CURRICULUM,
    VOCAL_DATASET_CATEGORIES,
    getVocalTrainingSteps
} from "./vocal_curriculum.js";
import {
    swaraOffsetToInfo,
    swaraToFreq,
    midiToNoteName,
    freqToSwaraInfo,
    TONIC_SA_OPTIONS
} from "../vocal/swaras.js";
import { AudioDatasetRecorder } from "./recorder.js";
import { DatasetStorage } from "./storage.js";

const UKULELE_FINGER_COLORS = {
    0: "#DCE3EC", // Open — Acoustic Pearl Ivory (distinct from play-along sage green)
    1: "#F0C830", // Index — Warm Gold
    2: "#6848F8", // Middle — Indigo
    3: "#4090F8", // Ring — Azure
    4: "#E86078"  // Pinky — Muted Rose
};

// Canonical 5-finger fretted palette shared identically across Ukulele and Acoustic Guitar
const GUITAR_FINGER_COLORS = UKULELE_FINGER_COLORS;

const GUITAR_TAB_STRINGS = GUITAR_SPEC.strings;

const UKULELE_TAB_STRINGS = [
    { tabIndex: 0, chordIndex: 3, name: "A4", letter: "A", openMidi: 69 },
    { tabIndex: 1, chordIndex: 2, name: "E4", letter: "E", openMidi: 64 },
    { tabIndex: 2, chordIndex: 1, name: "C4", letter: "C", openMidi: 60 },
    { tabIndex: 3, chordIndex: 0, name: "G4", letter: "G", openMidi: 67 }
];

// Trainer chord diagram uses the PLAYER'S VIEW (as you hold the ukulele and look down):
// G (string 4, closest to your chin) on top → C → E → A (string 1, closest to the floor) at the bottom.
// This matches the physical "closest to your chin / floor" instructions and the G → A down-strum direction.
// (Studio tab canvas & fretboard keep standard tab notation with A on the top line.)
const UKULELE_PLAYER_VIEW_STRINGS = [...UKULELE_TAB_STRINGS].reverse();

function _injectUkuleleDiagramFallbackStyles() {
    if (typeof document === "undefined") return;
    if (document.getElementById("uku-trainer-diagram-styles")) return;
    const style = document.createElement("style");
    style.id = "uku-trainer-diagram-styles";
    style.textContent = `
        .uku-trainer-diagram {
            width: 100%;
            background: #0F131C;
            border: 1px solid rgba(226, 201, 138, 0.16);
            border-radius: 10px;
            padding: 10px 12px 12px;
            box-sizing: border-box;
            color: #F1F5F9;
        }
        .uku-trainer-diagram-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 8px;
            font-size: 11px;
            color: #94A3B8;
        }
        .uku-trainer-diagram-badge {
            font-weight: 600;
            color: #E2C98A;
            letter-spacing: 0.02em;
        }
        .uku-trainer-diagram-strum {
            font-size: 10.5px;
            padding: 2px 8px;
            border-radius: 999px;
            background: rgba(226, 201, 138, 0.10);
            border: 1px solid rgba(226, 201, 138, 0.22);
            color: #E9D5A1;
        }
        .uku-trainer-fret-header {
            display: grid;
            align-items: center;
            margin-bottom: 4px;
            padding-left: 34px;
            font-size: 10px;
            color: #64748B;
            text-align: center;
        }
        .uku-trainer-grid {
            display: flex;
            flex-direction: column;
            gap: 5px;
        }
        .uku-trainer-string-row {
            display: grid;
            align-items: center;
            position: relative;
            height: 22px;
        }
        .uku-trainer-string-label {
            font-size: 10.5px;
            font-weight: 600;
            color: #CBD5E1;
            width: 34px;
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }
        .uku-trainer-nut-status {
            font-size: 10px;
            width: 14px;
            text-align: center;
            color: #64748B;
        }
        .uku-trainer-nut-status.is-open {
            color: #DCE3EC;
            font-weight: 700;
        }
        .uku-trainer-cells {
            display: grid;
            flex: 1;
            position: relative;
            height: 22px;
            border-left: 3px solid rgba(226, 201, 138, 0.48);
            background: linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0.005));
            border-radius: 0 4px 4px 0;
        }
        .uku-trainer-string-wire {
            position: absolute;
            left: 0;
            right: 0;
            top: 50%;
            height: 1.5px;
            transform: translateY(-50%);
            background: rgba(228, 224, 214, 0.28);
            pointer-events: none;
        }
        .uku-trainer-cell {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            border-right: 1px solid rgba(228, 224, 214, 0.14);
            cursor: pointer;
            z-index: 1;
        }
        .uku-trainer-dot {
            width: 17px;
            height: 17px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            font-weight: 700;
            color: #0B0E14;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
        }
        .uku-trainer-silence-note {
            text-align: center;
            padding: 14px 8px;
            font-size: 12px;
            color: #94A3B8;
        }
    `;
    document.head.appendChild(style);
}

function _injectGuitarDiagramFallbackStyles() {
    if (typeof document === "undefined") return;
    if (document.getElementById("gtr-trainer-diagram-styles")) return;
    const style = document.createElement("style");
    style.id = "gtr-trainer-diagram-styles";
    style.textContent = `
        .gtr-trainer-diagram {
            width: 100%;
            background: #0F131C;
            border: 1px solid rgba(226, 201, 138, 0.18);
            border-radius: 10px;
            padding: 10px 12px 11px;
            box-sizing: border-box;
            color: #F1F5F9;
        }
        .gtr-trainer-diagram-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 6px;
            font-size: 11px;
            color: #94A3B8;
        }
        .gtr-trainer-diagram-badge {
            font-weight: 600;
            color: #E2C98A;
            letter-spacing: 0.02em;
        }
        .gtr-trainer-diagram-strum {
            font-size: 10.5px;
            padding: 2px 8px;
            border-radius: 999px;
            background: rgba(226, 201, 138, 0.10);
            border: 1px solid rgba(226, 201, 138, 0.22);
            color: #E9D5A1;
        }
        .gtr-trainer-side-caption {
            font-size: 9.5px;
            letter-spacing: 0.03em;
            color: #94A3B8;
            padding-left: 42px;
        }
        .gtr-trainer-side-caption.is-chin {
            margin-bottom: 3px;
            color: #D4B574;
        }
        .gtr-trainer-side-caption.is-floor {
            margin-top: 5px;
            color: #94A3B8;
        }
        .gtr-trainer-fret-header {
            display: grid;
            align-items: center;
            margin-bottom: 3px;
            padding-left: 42px;
            font-size: 10px;
            color: #64748B;
            text-align: center;
        }
        .gtr-trainer-grid {
            position: relative;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .gtr-trainer-barre-layer {
            position: absolute;
            top: 0;
            bottom: 0;
            left: 42px;
            right: 0;
            pointer-events: none;
            z-index: 2;
        }
        .gtr-trainer-barre {
            position: absolute;
            width: 16px;
            border-radius: 999px;
            opacity: 0.88;
            box-shadow: 0 1px 6px rgba(0, 0, 0, 0.48);
            border: 1px solid rgba(255, 255, 255, 0.24);
            box-sizing: border-box;
        }
        .gtr-trainer-string-row {
            display: grid;
            align-items: center;
            position: relative;
            height: 20px;
        }
        .gtr-trainer-string-label {
            font-size: 10px;
            font-weight: 600;
            color: #CBD5E1;
            width: 42px;
            display: inline-flex;
            align-items: center;
            justify-content: space-between;
            padding-right: 5px;
            box-sizing: border-box;
        }
        .gtr-trainer-nut-status {
            font-size: 10px;
            width: 14px;
            text-align: center;
            color: #64748B;
        }
        .gtr-trainer-nut-status.is-open {
            color: #DCE3EC;
            font-weight: 700;
        }
        .gtr-trainer-nut-status.is-muted {
            color: #94A3B8;
            font-weight: 700;
        }
        .gtr-trainer-cells {
            display: grid;
            flex: 1;
            position: relative;
            height: 20px;
            border-left: 3px solid rgba(226, 201, 138, 0.52);
            background: linear-gradient(180deg, rgba(255,255,255,0.022), rgba(255,255,255,0.005));
            border-radius: 0 4px 4px 0;
        }
        .gtr-trainer-string-wire {
            position: absolute;
            left: 0;
            right: 0;
            top: 50%;
            transform: translateY(-50%);
            pointer-events: none;
        }
        .gtr-trainer-string-wire.is-wound {
            height: 2px;
            background: linear-gradient(90deg, rgba(212, 168, 106, 0.46), rgba(186, 144, 88, 0.34));
        }
        .gtr-trainer-string-wire.is-plain {
            height: 1.2px;
            background: rgba(226, 232, 240, 0.38);
        }
        .gtr-trainer-cell {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            border-right: 1px solid rgba(228, 224, 214, 0.14);
            cursor: pointer;
            z-index: 1;
        }
        .gtr-trainer-dot {
            position: relative;
            z-index: 3;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 9.5px;
            font-weight: 700;
            color: #0B0E14;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.48);
        }
        .gtr-trainer-silence-note {
            text-align: center;
            padding: 14px 8px;
            font-size: 12px;
            color: #94A3B8;
        }
    `;
    document.head.appendChild(style);
}

export class SoundCollectionTrainer {
    constructor(synth, keyboard, mic, options = {}) {
        this.synth = synth;
        this.keyboard = keyboard;
        this.mic = mic;
        this.onProgressUpdate = options.onProgressUpdate || null;
        this.onProfileUpdated = options.onProfileUpdated || null;
        this.onOpenChange = options.onOpenChange || null;

        this.instrument = options.instrument === "ukulele"
            ? "ukulele"
            : (options.instrument === "guitar"
                ? "guitar"
                : (options.instrument === "vocal" ? "vocal" : "piano"));
        this.vocalConfig = {
            voiceType: options.vocalConfig?.voiceType === "female" ? "female" : "male",
            saMidi: Number.isFinite(Number(options.vocalConfig?.saMidi))
                ? Math.round(Number(options.vocalConfig.saMidi))
                : 49,
            tuningSystem: (options.vocalConfig?.tuningSystem === "12tet" || options.vocalConfig?.tuning === "12tet")
                ? "12tet"
                : "just"
        };

        this.storage = new DatasetStorage(this.instrument);
        this.recorder = new AudioDatasetRecorder(this.synth ? this.synth.ctx : null);

        // Instrument-specific curricula
        this.pianoSteps = [...DATASET_STEPS];
        this.pianoCategories = [...CATEGORIES];
        this.ukuleleSteps = [...UKULELE_TRAINING_CURRICULUM];
        this.ukuleleCategories = [...UKULELE_DATASET_CATEGORIES];
        this.guitarSteps = [...GUITAR_TRAINING_CURRICULUM];
        this.guitarCategories = [...GUITAR_DATASET_CATEGORIES];
        this.vocalStepsRaw = Array.isArray(VOCAL_TRAINING_CURRICULUM) ? [...VOCAL_TRAINING_CURRICULUM] : [];
        this.vocalCategories = Array.isArray(VOCAL_DATASET_CATEGORIES) ? [...VOCAL_DATASET_CATEGORIES] : [];
        this.vocalSteps = this._resolveVocalSteps(this.vocalStepsRaw, this.vocalConfig);

        // Active curriculum state
        this.steps = this.instrument === "ukulele"
            ? [...this.ukuleleSteps]
            : (this.instrument === "guitar"
                ? [...this.guitarSteps]
                : (this.instrument === "vocal" ? [...this.vocalSteps] : [...this.pianoSteps]));
        this.categories = this.instrument === "ukulele"
            ? [...this.ukuleleCategories]
            : (this.instrument === "guitar"
                ? [...this.guitarCategories]
                : (this.instrument === "vocal" ? [...this.vocalCategories] : [...this.pianoCategories]));
        this.activeCategory = "all";
        this.filteredSteps = [...this.steps];
        this.currentStepIdx = 0; // Index in filteredSteps

        // Workflow state
        this.isOpen = false;
        this.isCountingDown = false;
        this.isRecording = false;
        this.autoAdvance = true;
        this.playReferenceOnBeat = false;
        this.autoAdvanceTimeout = null;
        this.countdownInterval = null;
        this.recordingTimeout = null;
        this._resetConfirmPending = false;
        this._resetConfirmTimer = null;

        // UI references
        this.dom = {};

        this.init();
    }

    init() {
        this.bindRecorderEvents();
        this.updateTotalProgressBadge();
    }

    _resolveVocalSteps(_rawSteps, vocalConfig = this.vocalConfig) {
        const saMidi = Number.isFinite(Number(vocalConfig?.saMidi)) ? Math.round(Number(vocalConfig.saMidi)) : 49;
        const voiceType = vocalConfig?.voiceType === "female" ? "female" : "male";
        const tuning = (vocalConfig?.tuningSystem === "12tet" || vocalConfig?.tuning === "12tet") ? "12tet" : "just";
        const resolved = typeof getVocalTrainingSteps === "function"
            ? getVocalTrainingSteps(saMidi, voiceType, tuning)
            : (Array.isArray(_rawSteps) ? _rawSteps : []);

        return resolved.map((step) => {
            const enrichedNotes = (step.targetNotes || []).map((n) => {
                const off = Number.isFinite(Number(n.swaraOffset)) ? Math.round(Number(n.swaraOffset)) : (n.midi - saMidi);
                const info = swaraOffsetToInfo(off);
                const freq = Number.isFinite(Number(n.freq)) ? Number(n.freq) : swaraToFreq(off, saMidi, tuning);
                return {
                    ...n,
                    freq,
                    freqHz: freq,
                    name: n.name || midiToNoteName(n.midi),
                    swaraOffset: off,
                    swaraName: n.swaraSymbol || info.swaraCode,
                    sargam: info.sargam,
                    displayLabel: info.displayLabel,
                    devanagari: n.swaraDevanagari || info.devanagari,
                    swaraColor: info.swaraColor,
                    saptak: info.saptak
                };
            });
            return {
                ...step,
                quickEssential: Boolean(step.quickEssential || step.essential),
                rangeLabel: step.swaraLabel || null,
                targetNotes: enrichedNotes
            };
        });
    }

    setVocalConfig(vocalConfig = {}) {
        if (!vocalConfig || typeof vocalConfig !== "object") return { ...this.vocalConfig };
        if (vocalConfig.voiceType === "male" || vocalConfig.voiceType === "female") {
            this.vocalConfig.voiceType = vocalConfig.voiceType;
        }
        const saVal = vocalConfig.saMidi ?? vocalConfig.tonicSaMidi;
        if (Number.isFinite(Number(saVal))) {
            this.vocalConfig.saMidi = Math.round(Number(saVal));
        }
        const tuningVal = vocalConfig.tuningSystem ?? vocalConfig.tuning ?? vocalConfig.intonation;
        if (tuningVal === "just" || tuningVal === "12tet") {
            this.vocalConfig.tuningSystem = tuningVal;
        }

        this.vocalSteps = this._resolveVocalSteps(this.vocalStepsRaw, this.vocalConfig);
        if (this.instrument === "vocal") {
            this.steps = [...this.vocalSteps];
            if (this.activeCategory === "all") {
                this.filteredSteps = [...this.steps];
            } else if (this.activeCategory === "quick" || this.activeCategory === "essential") {
                this.filteredSteps = this.steps.filter((s) => s.quickEssential || s.essential);
            } else {
                this.filteredSteps = this.steps.filter((s) => s.category === this.activeCategory);
            }
            if (this.currentStepIdx >= this.filteredSteps.length) {
                this.currentStepIdx = Math.max(0, this.filteredSteps.length - 1);
            }
            if (this.dom.modal) {
                this._refreshModalInstrumentChrome();
                if (this.isOpen) {
                    this.renderActiveStep({ skipAutoRef: true });
                    this.renderStepGrid();
                }
            }
        }
        return { ...this.vocalConfig };
    }

    _clearResetConfirm() {
        this._resetConfirmPending = false;
        if (this._resetConfirmTimer) {
            clearTimeout(this._resetConfirmTimer);
            this._resetConfirmTimer = null;
        }
        if (this.dom.btnResetDataset) {
            this.dom.btnResetDataset.classList.remove("confirm-pending");
            this.dom.btnResetDataset.innerHTML = "<span>Reset</span>";
        }
    }

    /**
     * Hot-swap between `"piano"` (61-key 28 steps), `"ukulele"` (G-C-E-A 31 steps),
     * `"guitar"` (6-string E-A-D-G-B-e 36 steps / Quick 16 Essential), and `"vocal"`
     * (Hindustani 18-step / Quick 8 voice & tonic calibration).
     */
    setInstrument(instrument, { synth, keyboard, steps, categories, vocalConfig } = {}) {
        const nextMode = instrument === "ukulele"
            ? "ukulele"
            : (instrument === "guitar"
                ? "guitar"
                : (instrument === "vocal" ? "vocal" : "piano"));

        this.stopAutoAdvanceTimer();
        this.abortRecording();
        this.clearActiveHighlights();
        this._clearResetConfirm();

        if (vocalConfig && typeof vocalConfig === "object") {
            if (vocalConfig.voiceType === "male" || vocalConfig.voiceType === "female") {
                this.vocalConfig.voiceType = vocalConfig.voiceType;
            }
            const saVal = vocalConfig.saMidi ?? vocalConfig.tonicSaMidi;
            if (Number.isFinite(Number(saVal))) {
                this.vocalConfig.saMidi = Math.round(Number(saVal));
            }
            const tuningVal = vocalConfig.tuningSystem ?? vocalConfig.tuning ?? vocalConfig.intonation;
            if (tuningVal === "just" || tuningVal === "12tet") {
                this.vocalConfig.tuningSystem = tuningVal;
            }
            this.vocalSteps = this._resolveVocalSteps(this.vocalStepsRaw, this.vocalConfig);
        }

        this.instrument = nextMode;
        if (synth !== undefined) {
            this.synth = synth;
            if (synth && synth.ctx) {
                this.recorder.setAudioContext(synth.ctx);
            }
        }
        if (keyboard !== undefined) {
            this.keyboard = keyboard;
        }

        this.storage.setInstrument(nextMode);

        if (Array.isArray(steps) && steps.length > 0) {
            this.steps = [...steps];
        } else if (nextMode === "ukulele") {
            this.steps = [...this.ukuleleSteps];
        } else if (nextMode === "guitar") {
            this.steps = [...this.guitarSteps];
        } else if (nextMode === "vocal") {
            this.steps = [...this.vocalSteps];
        } else {
            this.steps = [...this.pianoSteps];
        }

        if (Array.isArray(categories) && categories.length > 0) {
            this.categories = [...categories];
        } else if (nextMode === "ukulele") {
            this.categories = [...this.ukuleleCategories];
        } else if (nextMode === "guitar") {
            this.categories = [...this.guitarCategories];
        } else if (nextMode === "vocal") {
            this.categories = [...this.vocalCategories];
        } else {
            this.categories = [...this.pianoCategories];
        }

        this.activeCategory = "all";
        this.filteredSteps = [...this.steps];
        this.currentStepIdx = 0;

        if (this.dom.modal) {
            this._refreshModalInstrumentChrome();
            if (this.isOpen) {
                this.renderActiveStep();
                this.renderStepGrid();
            }
        }

        this.updateTotalProgressBadge();
        this.syncWithServer();
        return this.instrument;
    }

    async syncWithServer() {
        const summary = await this.storage.fetchServerSummary();
        if (summary) {
            this.updateTotalProgressBadge();
            if (this.isOpen && this.dom.modal) {
                this.renderActiveStep();
                this.renderStepGrid();
            }
        }
        return summary;
    }

    _getInstrumentHeaderCopy() {
        if (this.instrument === "ukulele") {
            return {
                title: "Ukulele Acoustic Data Trainer (G-C-E-A)",
                subtitle: "Standard High-G 4-String Calibration (Open G4-C4-E4-A4 · Frets 0–12 · Chords & Unisons)",
                recalBtn: "Recalibrate Ukulele Detector",
                recalBusy: "Calibrating Ukulele…"
            };
        }
        if (this.instrument === "guitar") {
            return {
                title: "Acoustic Guitar Data Trainer (E-A-D-G-B-e)",
                subtitle: "6-String Steel-Bronze Calibration (Open E2–E4 · Frets 0–12 · Chords & 5 Unison Pairs · Quick 16 Essential)",
                recalBtn: "Recalibrate Guitar Detector",
                recalBusy: "Calibrating Guitar…"
            };
        }
        if (this.instrument === "vocal") {
            const saOpt = TONIC_SA_OPTIONS.find((o) => o.midi === this.vocalConfig.saMidi);
            const scaleLabel = saOpt
                ? `${saOpt.noteName} · ${saOpt.harmoniumName}`
                : midiToNoteName(this.vocalConfig.saMidi);
            const voiceLabel = this.vocalConfig.voiceType === "female" ? "Female" : "Male";
            const tuningLabel = this.vocalConfig.tuningSystem === "12tet" ? "12-TET" : "Just Intonation";
            return {
                title: "Vocal Voice & Tonic Calibration Trainer",
                subtitle: `Hindustani Classical (${voiceLabel} · Sa = ${scaleLabel} · ${tuningLabel} · Quick 8 Essential <45s)`,
                recalBtn: "Recalibrate Vocal Detector",
                recalBusy: "Calibrating Voice…"
            };
        }
        return {
            title: "61-Key Piano Sound & Data Trainer",
            subtitle: "Aligned for 61-key keyboard (5 octaves: Key #1 C2 to Key #61 C7 · Middle C = Key #25)",
            recalBtn: "Recalibrate Detector",
            recalBusy: "Calibrating 61 Keys…"
        };
    }

    _refreshModalInstrumentChrome() {
        const copy = this._getInstrumentHeaderCopy();
        if (this.dom.mainTitle) this.dom.mainTitle.textContent = copy.title;
        if (this.dom.mainSubtitle) this.dom.mainSubtitle.textContent = copy.subtitle;
        if (this.dom.btnRecalibrateDetector && !this.dom.btnRecalibrateDetector.disabled) {
            this.dom.btnRecalibrateDetector.innerHTML = `<span>${copy.recalBtn}</span>`;
        }
        if (this.dom.categoryBar) {
            this.dom.categoryBar.innerHTML = this.categories
                .map(
                    (c) => `
                <button class="cat-pill ${c.id === this.activeCategory ? "active" : ""}" data-cat="${c.id}">${c.label}</button>
            `
                )
                .join("");
        }
    }

    bindRecorderEvents() {
        this.recorder.onAudioLevel = (rms) => {
            if (this.dom.ringWave) {
                const scale = 1 + Math.min(0.6, rms * 3.5);
                this.dom.ringWave.style.transform = `scale(${scale})`;
                this.dom.ringWave.style.opacity = Math.min(1, 0.3 + rms * 3);
            }
            if (this.dom.liveLevelBar) {
                const pct = Math.min(100, Math.round(rms * 400));
                this.dom.liveLevelBar.style.width = `${pct}%`;
            }
        };

        this.recorder.onPlaybackEnd = () => {
            if (this.dom.btnPlayRecording) {
                this.dom.btnPlayRecording.innerHTML = "<span>▶ Listen to Recording</span>";
                this.dom.btnPlayRecording.classList.remove("playing");
            }
        };
    }

    /**
     * Build and inject the Trainer Modal DOM
     */
    mountModal() {
        if (typeof document === "undefined") return;
        if (document.getElementById("trainerModal")) return;

        const copy = this._getInstrumentHeaderCopy();
        const modalOverlay = document.createElement("div");
        modalOverlay.id = "trainerModal";
        modalOverlay.className = "trainer-modal-overlay";
        modalOverlay.style.display = "none";

        modalOverlay.innerHTML = `
            <div class="trainer-modal-card">
                <!-- Header -->
                <div class="trainer-header">
                    <div class="trainer-header-left">
                        <span class="trainer-badge-icon" aria-hidden="true">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M2 12h3l2.5-6 4 12 3.5-9 2.5 3H22"></path>
                            </svg>
                        </span>
                        <div>
                            <div class="trainer-title-row">
                                <h2 id="trainerMainTitle" class="trainer-main-title">${copy.title}</h2>
                                <span id="trainerStepPill" class="trainer-step-pill">Step 1 of ${this.steps.length}</span>
                            </div>
                            <p id="trainerMainSubtitle" class="trainer-subtitle">${copy.subtitle}</p>
                        </div>
                    </div>
                    <div class="trainer-header-right">
                        <div class="trainer-global-progress">
                            <span id="trainerProgressText" class="progress-label">0 / ${this.steps.length} (0%)</span>
                            <div class="progress-track">
                                <div id="trainerProgressBar" class="progress-fill" style="width: 0%;"></div>
                            </div>
                        </div>
                        <button id="btnTrainerClose" class="btn-trainer-close" title="Close Trainer (Esc)">✕</button>
                    </div>
                </div>

                <!-- Category Filters Bar -->
                <div class="trainer-cat-bar" id="trainerCategoryBar">
                    ${this.categories
                        .map(
                            (c) => `
                        <button class="cat-pill ${c.id === "all" ? "active" : ""}" data-cat="${c.id}">${c.label}</button>
                    `
                        )
                        .join("")}
                </div>

                <!-- Main Active Step Arena -->
                <div class="trainer-arena">
                    <!-- Left: Target Visualizer & Card -->
                    <div class="trainer-target-card">
                        <div class="target-card-header">
                            <span id="targetCatTag" class="target-cat-tag">Single Notes</span>
                            <span id="targetStatusBadge" class="target-status-badge pending">Not Recorded</span>
                        </div>

                        <div class="target-hero">
                            <div id="targetNotesContainer" class="target-notes-row">
                                <!-- Populated with note capsules -->
                            </div>
                            <h3 id="targetStepTitle" class="target-step-title">Middle C (C4)</h3>
                            <p id="targetStepSub" class="target-step-sub">MIDI 60 · 261.63 Hz</p>
                        </div>

                        <div class="target-instruction-box">
                            <span class="instruction-icon" aria-hidden="true">›</span>
                            <p id="targetInstruction" class="instruction-text">Play the target cleanly and let it ring.</p>
                        </div>

                        <div id="targetTipBox" class="target-tip-box">
                            <span class="tip-label">Acoustic Note:</span>
                            <span id="targetTipText" class="tip-text">Calibrates acoustic response and concert pitch reference.</span>
                        </div>

                        <!-- Mini Instrument Preview (61-Key Keyboard OR 4-String Ukulele Diagram) -->
                        <div class="mini-keys-preview" id="miniKeysPreview">
                            <!-- Rendered dynamically per instrument -->
                        </div>
                    </div>

                    <!-- Right: Interactive Play-Along Recording Console -->
                    <div class="trainer-console">
                        <!-- Playback & Audio Controls -->
                        <div class="console-action-zone">
                            <!-- Circular Visualizer & Countdown Ring -->
                            <div class="countdown-stage" id="countdownStage">
                                <div class="ring-wave" id="ringWave"></div>
                                <svg class="countdown-svg" viewBox="0 0 120 120">
                                    <circle class="ring-bg" cx="60" cy="60" r="52"></circle>
                                    <circle id="countdownRingCircle" class="ring-fg" cx="60" cy="60" r="52"></circle>
                                </svg>
                                <div class="countdown-center">
                                    <span id="countdownNumber" class="countdown-num">3</span>
                                    <span id="countdownStatus" class="countdown-label">READY</span>
                                </div>
                            </div>

                            <!-- Big Trigger Action Button -->
                            <div class="console-buttons-row">
                                <button id="btnPlayRefTone" class="btn-console-secondary" title="Play audible reference tone (P)">
                                    <span>Hear Reference</span>
                                </button>
                                <button id="btnStartPlayAlong" class="btn-console-primary" title="Start play-along countdown &amp; record (Space)">
                                    <span id="btnPlayAlongIcon">▶</span>
                                    <span id="btnPlayAlongText">Start Step (Play-Along)</span>
                                </button>
                            </div>

                            <!-- Live Audio Level Meter -->
                            <div class="live-level-wrap" id="liveLevelWrap" style="opacity: 0;">
                                <span class="level-label">Mic Input Level</span>
                                <div class="level-meter-track">
                                    <div id="liveLevelBar" class="level-meter-fill"></div>
                                </div>
                            </div>

                            <!-- Post-Recording Review Card -->
                            <div id="recordReviewCard" class="review-card" style="display: none;">
                                <div class="review-header">
                                    <span class="review-check" aria-hidden="true">✓</span>
                                    <div class="review-details">
                                        <h4 id="reviewTitle" class="review-title">Sample Captured</h4>
                                        <p id="reviewStats" class="review-stats">WAV 16-bit · 2.2s · RMS: 0.12</p>
                                    </div>
                                    <button id="btnReRecord" class="btn-small-re-record" title="Record this step again">
                                        <span>↻ Re-record</span>
                                    </button>
                                </div>

                                <div class="review-player-row">
                                    <button id="btnPlayRecording" class="btn-pill-play" title="Listen to your recording">
                                        <span>▶ Listen to Recording</span>
                                    </button>
                                </div>
                            </div>

                            <!-- Options Checkboxes -->
                            <div class="console-options-row">
                                <label class="checkbox-label" title="Automatically advance to the next step after a successful recording">
                                    <input type="checkbox" id="chkAutoAdvance" checked>
                                    <span>Auto-advance after recording</span>
                                </label>
                                <label class="checkbox-label" title="Play the synthetic reference tone simultaneously during recording (keep unchecked for clean acoustic recordings)">
                                    <input type="checkbox" id="chkPlayRefOnBeat">
                                    <span>Play reference with beat</span>
                                </label>
                            </div>
                        </div>

                        <!-- Step Navigation Bar -->
                        <div class="step-nav-bar">
                            <button id="btnPrevStep" class="btn-step-nav" title="Previous Step (←)">
                                <span>← Previous</span>
                            </button>
                            <span id="stepCounterText" class="step-counter-text">Step 1 / ${this.steps.length}</span>
                            <button id="btnNextStep" class="btn-step-nav" title="Next Step (→)">
                                <span>Next Step →</span>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Bottom Step Drawer / Grid -->
                <div class="trainer-drawer">
                    <div class="drawer-header">
                        <div class="drawer-header-left">
                            <span class="drawer-toggle-icon" aria-hidden="true">≡</span>
                            <span class="drawer-title">Step Navigator &amp; Dataset Checklist</span>
                            <span id="drawerRecordedCount" class="drawer-recorded-count">0 Recorded</span>
                        </div>
                        <div class="drawer-header-actions">
                            <button id="btnRecalibrateDetector" class="btn-drawer-action" title="Re-build calibrated acoustic profile from your recorded WAV samples">
                                <span>${copy.recalBtn}</span>
                            </button>
                            <button id="btnDownloadDataset" class="btn-drawer-action" title="Download all recorded WAV files as a ZIP package">
                                <span>Download Dataset (.zip)</span>
                            </button>
                            <button id="btnExportManifest" class="btn-drawer-action" title="Download metadata manifest JSON">
                                <span>Export Manifest</span>
                            </button>
                            <button id="btnResetDataset" class="btn-drawer-danger" title="Clear all recorded samples for the current instrument">
                                <span>Reset</span>
                            </button>
                        </div>
                    </div>

                    <!-- Step Grid Pills -->
                    <div class="step-grid" id="stepGrid">
                        <!-- Populated dynamically -->
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modalOverlay);
        this.cacheDomElements();
        this.bindEvents();
    }

    cacheDomElements() {
        this.dom = {
            modal: document.getElementById("trainerModal"),
            mainTitle: document.getElementById("trainerMainTitle"),
            mainSubtitle: document.getElementById("trainerMainSubtitle"),
            btnClose: document.getElementById("btnTrainerClose"),
            categoryBar: document.getElementById("trainerCategoryBar"),
            stepPill: document.getElementById("trainerStepPill"),
            progressText: document.getElementById("trainerProgressText"),
            progressBar: document.getElementById("trainerProgressBar"),
            targetCatTag: document.getElementById("targetCatTag"),
            targetStatusBadge: document.getElementById("targetStatusBadge"),
            targetNotesContainer: document.getElementById("targetNotesContainer"),
            targetStepTitle: document.getElementById("targetStepTitle"),
            targetStepSub: document.getElementById("targetStepSub"),
            targetInstruction: document.getElementById("targetInstruction"),
            targetTipBox: document.getElementById("targetTipBox"),
            targetTipText: document.getElementById("targetTipText"),
            miniKeysPreview: document.getElementById("miniKeysPreview"),
            countdownStage: document.getElementById("countdownStage"),
            ringWave: document.getElementById("ringWave"),
            countdownRingCircle: document.getElementById("countdownRingCircle"),
            countdownNumber: document.getElementById("countdownNumber"),
            countdownStatus: document.getElementById("countdownStatus"),
            btnPlayRefTone: document.getElementById("btnPlayRefTone"),
            btnStartPlayAlong: document.getElementById("btnStartPlayAlong"),
            btnPlayAlongIcon: document.getElementById("btnPlayAlongIcon"),
            btnPlayAlongText: document.getElementById("btnPlayAlongText"),
            liveLevelWrap: document.getElementById("liveLevelWrap"),
            liveLevelBar: document.getElementById("liveLevelBar"),
            recordReviewCard: document.getElementById("recordReviewCard"),
            reviewTitle: document.getElementById("reviewTitle"),
            reviewStats: document.getElementById("reviewStats"),
            btnReRecord: document.getElementById("btnReRecord"),
            btnPlayRecording: document.getElementById("btnPlayRecording"),
            chkAutoAdvance: document.getElementById("chkAutoAdvance"),
            chkPlayRefOnBeat: document.getElementById("chkPlayRefOnBeat"),
            btnPrevStep: document.getElementById("btnPrevStep"),
            btnNextStep: document.getElementById("btnNextStep"),
            stepCounterText: document.getElementById("stepCounterText"),
            drawerRecordedCount: document.getElementById("drawerRecordedCount"),
            btnRecalibrateDetector: document.getElementById("btnRecalibrateDetector"),
            btnDownloadDataset: document.getElementById("btnDownloadDataset"),
            btnExportManifest: document.getElementById("btnExportManifest"),
            btnResetDataset: document.getElementById("btnResetDataset"),
            stepGrid: document.getElementById("stepGrid")
        };
    }

    bindEvents() {
        this.dom.btnClose.addEventListener("click", () => this.close());
        this.dom.btnPrevStep.addEventListener("click", () => this.prevStep());
        this.dom.btnNextStep.addEventListener("click", () => this.nextStep());
        this.dom.btnPlayRefTone.addEventListener("click", () => this.playReferenceTone({ manual: true }));
        this.dom.btnStartPlayAlong.addEventListener("click", () => this.togglePlayAlong());
        this.dom.btnReRecord.addEventListener("click", () => this.startPlayAlong());

        this.dom.btnPlayRecording.addEventListener("click", () => {
            if (this.dom.btnPlayRecording.classList.contains("playing")) {
                this.recorder.stopAudioPreview();
                this.dom.btnPlayRecording.classList.remove("playing");
                this.dom.btnPlayRecording.innerHTML = "<span>▶ Listen to Recording</span>";
            } else {
                const started = this.recorder.playAudioPreview();
                if (started) {
                    this.dom.btnPlayRecording.classList.add("playing");
                    this.dom.btnPlayRecording.innerHTML = "<span>⏹ Stop Audio</span>";
                }
            }
        });

        this.dom.chkAutoAdvance.addEventListener("change", (e) => {
            this.autoAdvance = e.target.checked;
        });

        this.dom.chkPlayRefOnBeat.addEventListener("change", (e) => {
            this.playReferenceOnBeat = e.target.checked;
        });

        if (this.dom.btnRecalibrateDetector) {
            this.dom.btnRecalibrateDetector.addEventListener("click", async () => {
                const copy = this._getInstrumentHeaderCopy();
                const activeInst = this.instrument;
                this.dom.btnRecalibrateDetector.disabled = true;
                this.dom.btnRecalibrateDetector.innerHTML = `<span>${copy.recalBusy}</span>`;
                try {
                    const data = await this.storage.recalibrate();
                    const isCalibrated = data?.calibrated !== false && data?.profile?.calibrated !== false;
                    if (data?.profile) {
                        if (this.mic && typeof this.mic.reloadCalibrationProfile === "function") {
                            this.mic.reloadCalibrationProfile(data.profile, activeInst);
                        }
                        if (typeof this.onProfileUpdated === "function") {
                            this.onProfileUpdated(data.profile, activeInst);
                        }
                    }
                    if (!isCalibrated) {
                        const reason = data?.message
                            || data?.profile?.message
                            || data?.reason
                            || "Needs anchor samples — record a few reference notes before calibrating.";
                        this.dom.btnRecalibrateDetector.innerHTML = `<span>Needs anchor samples</span>`;
                        if (typeof window !== "undefined" && typeof window.showAppToast === "function") {
                            window.showAppToast(reason, "info");
                        }
                    } else if (activeInst === "vocal") {
                        const vp = data.profile?.voiceProfile || {};
                        const recVoice = (vp.detectedVoiceType || vp.voiceType || this.vocalConfig.voiceType) === "female"
                            ? "Female"
                            : "Male";
                        const recMidi = Number(vp.recommendedTonicMidi ?? vp.recommendedSaMidi);
                        const recScale = vp.recommendedScaleName
                            || (Number.isFinite(recMidi) ? midiToNoteName(Math.round(recMidi)) : midiToNoteName(this.vocalConfig.saMidi));
                        this.dom.btnRecalibrateDetector.innerHTML = `<span>✓ Calibrated (${recVoice} · Sa ${recScale})</span>`;
                        if (typeof window !== "undefined" && typeof window.showAppToast === "function") {
                            window.showAppToast(
                                `Vocal detector calibrated · ${recVoice} voice · Recommended Sa: ${recScale}`,
                                "success"
                            );
                        }
                    } else {
                        const isFretted = activeInst === "ukulele" || activeInst === "guitar";
                        const polyF1 = isFretted
                            ? (
                                data.profile?.benchmarkSummary?.strummedChordsZeroShot?.f1 ??
                                data.profile?.benchmarkSummary?.chordF1 ??
                                data.profile?.benchmarkSummary?.singleNoteAccuracy
                            )
                            : data.profile?.benchmarkSummary?.polyphonicSubset?.calibratedPolyZeroShot?.f1;
                        const metricLabel = isFretted ? "Chord F1" : "Poly F1";
                        const instDisplay = activeInst === "ukulele"
                            ? "Ukulele"
                            : (activeInst === "guitar" ? "Guitar" : "Piano");
                        const metricSuffix = Number.isFinite(Number(polyF1))
                            ? ` (${polyF1}% ${metricLabel})`
                            : "";
                        this.dom.btnRecalibrateDetector.innerHTML = `<span>✓ Calibrated${metricSuffix}</span>`;
                        if (typeof window !== "undefined" && typeof window.showAppToast === "function") {
                            window.showAppToast(
                                `${instDisplay} detector calibrated${metricSuffix}`,
                                "success"
                            );
                        }
                    }
                    setTimeout(() => {
                        const latestCopy = this._getInstrumentHeaderCopy();
                        this.dom.btnRecalibrateDetector.innerHTML = `<span>${latestCopy.recalBtn}</span>`;
                        this.dom.btnRecalibrateDetector.disabled = false;
                    }, 3400);
                } catch (err) {
                    if (typeof window !== "undefined" && typeof window.showAppToast === "function") {
                        window.showAppToast("Recalibration error: " + err.message, "error");
                    } else {
                        console.error("Recalibration error:", err);
                    }
                    const latestCopy = this._getInstrumentHeaderCopy();
                    this.dom.btnRecalibrateDetector.innerHTML = `<span>${latestCopy.recalBtn}</span>`;
                    this.dom.btnRecalibrateDetector.disabled = false;
                }
            });
        }

        this.dom.btnDownloadDataset.addEventListener("click", () => {
            this.storage.downloadDatasetZip();
        });

        this.dom.btnExportManifest.addEventListener("click", () => {
            this.storage.exportManifestJson();
        });

        this.dom.btnResetDataset.addEventListener("click", async () => {
            const label = this.instrument === "ukulele"
                ? "ukulele"
                : (this.instrument === "guitar"
                    ? "guitar"
                    : (this.instrument === "vocal" ? "vocal" : "piano"));
            if (!this._resetConfirmPending) {
                this._resetConfirmPending = true;
                this.dom.btnResetDataset.classList.add("confirm-pending");
                this.dom.btnResetDataset.innerHTML = "<span>Confirm Reset?</span>";
                if (typeof window !== "undefined" && typeof window.showAppToast === "function") {
                    window.showAppToast(
                        `Click "Confirm Reset?" again within 4s to clear all ${label} recordings.`,
                        "info"
                    );
                }
                if (this._resetConfirmTimer) clearTimeout(this._resetConfirmTimer);
                this._resetConfirmTimer = setTimeout(() => {
                    this._clearResetConfirm();
                }, 4000);
                return;
            }
            this._clearResetConfirm();
            await this.storage.resetDataset();
            this.renderActiveStep({ skipAutoRef: true });
            this.renderStepGrid();
            this.updateTotalProgressBadge();
            if (typeof window !== "undefined" && typeof window.showAppToast === "function") {
                window.showAppToast(`Cleared all ${label} calibration recordings.`, "success");
            }
        });

        // Category filter buttons
        this.dom.categoryBar.addEventListener("click", (e) => {
            const btn = e.target.closest(".cat-pill");
            if (!btn) return;
            const catId = btn.dataset.cat;
            this.setCategory(catId);
        });

        // Global hotkeys when modal is open
        if (typeof window !== "undefined") {
            window.addEventListener("keydown", (e) => {
                if (!this.isOpen) return;

                if (e.code === "Space") {
                    e.preventDefault();
                    this.togglePlayAlong();
                } else if (e.code === "ArrowRight") {
                    e.preventDefault();
                    this.nextStep();
                } else if (e.code === "ArrowLeft") {
                    e.preventDefault();
                    this.prevStep();
                } else if (e.key === "p" || e.key === "P") {
                    e.preventDefault();
                    this.playReferenceTone({ manual: true });
                } else if (e.key === "r" || e.key === "R") {
                    e.preventDefault();
                    this.startPlayAlong();
                } else if (e.code === "Escape") {
                    this.close();
                }
            });
        }
    }

    /**
     * Open the Trainer Modal
     */
    open(stepId = null) {
        this.mountModal();
        if (!this.dom.modal) return;
        this.isOpen = true;
        this.dom.modal.style.display = "flex";
        this._refreshModalInstrumentChrome();

        if (stepId) {
            const idx = this.filteredSteps.findIndex((s) => s.id === stepId);
            if (idx !== -1) this.currentStepIdx = idx;
        }

        // Initialize audio context
        if (this.synth) {
            if (typeof this.synth.init === "function") this.synth.init();
            if (typeof this.synth.resume === "function") this.synth.resume();
            if (this.synth.ctx) this.recorder.setAudioContext(this.synth.ctx);
        }

        // Attach existing mic stream if present
        if (this.mic && this.mic.stream) {
            Promise.resolve(this.recorder.ensureMicrophone(this.mic.stream)).catch(() => {});
        }

        this.renderActiveStep();
        this.renderStepGrid();
        this.updateTotalProgressBadge();
        this.syncWithServer();
        if (typeof this.onOpenChange === "function") {
            this.onOpenChange(true);
        }
    }

    /**
     * Stop any active countdown/recording and release microphone hardware tracks.
     */
    releaseMicrophone({ stopTracks = true } = {}) {
        this.stopAutoAdvanceTimer();
        this.abortRecording();
        if (this.recorder && typeof this.recorder.stopAudioPreview === "function") {
            this.recorder.stopAudioPreview();
        }
        if (this.recorder && typeof this.recorder.releaseMicrophone === "function") {
            this.recorder.releaseMicrophone({ stopTracks });
        }
    }

    /**
     * Close the Trainer Modal
     */
    close() {
        const wasOpen = Boolean(this.isOpen);
        this.isOpen = false;
        if (this.dom.modal) {
            this.dom.modal.style.display = "none";
        }
        this._clearResetConfirm();
        const sharedWithActiveMic = Boolean(
            this.mic &&
            this.mic.isListening &&
            this.mic.stream &&
            this.recorder &&
            this.recorder.stream === this.mic.stream
        );
        this.releaseMicrophone({ stopTracks: !sharedWithActiveMic });
        this.clearActiveHighlights();
        if (wasOpen && typeof this.onOpenChange === "function") {
            this.onOpenChange(false);
        }
    }

    /**
     * Set active category filter
     */
    setCategory(catId) {
        this.activeCategory = catId;

        if (this.dom.categoryBar) {
            const pills = this.dom.categoryBar.querySelectorAll(".cat-pill");
            pills.forEach((p) => {
                p.classList.toggle("active", p.dataset.cat === catId);
            });
        }

        if (catId === "all") {
            this.filteredSteps = [...this.steps];
        } else if (catId === "quick" || catId === "essential") {
            this.filteredSteps = this.steps.filter((s) => s.quickEssential || s.essential);
        } else {
            this.filteredSteps = this.steps.filter((s) => s.category === catId);
        }

        this.currentStepIdx = 0;
        this.renderActiveStep();
        this.renderStepGrid();
    }

    /**
     * Render the active training step
     */
    renderActiveStep({ skipAutoRef = false } = {}) {
        this.stopAutoAdvanceTimer();
        const step = this.filteredSteps[this.currentStepIdx];
        if (!step || !this.dom.stepPill) return;

        // Update titles and labels
        this.dom.stepPill.textContent = `Step ${this.currentStepIdx + 1} of ${this.filteredSteps.length}`;
        const quickBadge = this.instrument === "vocal" && (step.quickEssential || step.essential)
            ? " · Quick 8"
            : (this.instrument === "guitar" && (step.quickEssential || step.essential)
                ? " · Quick 16"
                : "");
        this.dom.targetCatTag.textContent = `${step.categoryLabel || step.category || "Step"}${quickBadge}`;
        this.dom.targetStepTitle.textContent = step.title;
        this.dom.targetStepSub.textContent = step.subtitle || "";
        this.dom.targetInstruction.textContent = step.instruction || step.instructions || "";
        this.dom.stepCounterText.textContent = `${this.currentStepIdx + 1} / ${this.filteredSteps.length}`;

        // Tip
        if (step.tip) {
            this.dom.targetTipBox.style.display = "flex";
            this.dom.targetTipText.textContent = step.tip;
        } else {
            this.dom.targetTipBox.style.display = "none";
        }

        // Render target note capsule pills
        this.dom.targetNotesContainer.innerHTML = "";
        if (!step.targetNotes || step.targetNotes.length === 0) {
            const capsule = document.createElement("div");
            if (this.instrument === "vocal" && step.category !== "silence") {
                capsule.className = "target-note-capsule";
                capsule.style.background = "#B89D58";
                capsule.innerHTML = `
                    <span class="capsule-clef">♪</span>
                    <span class="capsule-name">${step.rangeLabel || "NATURAL VOICE"}</span>
                    <span class="capsule-freq">Sing Comfortably · Auto-Detects Your Sa</span>
                `;
            } else if (this.instrument === "guitar" && step.strumType === "noise_negative") {
                capsule.className = "target-note-capsule silence";
                capsule.style.background = "#475569";
                capsule.innerHTML = `
                    <span class="capsule-clef">×</span>
                    <span class="capsule-name">MUTED CHUCK &amp; SQUEAK</span>
                    <span class="capsule-freq">Negative Gate · Zero Pitched Notes</span>
                `;
            } else {
                capsule.className = "target-note-capsule silence";
                capsule.innerHTML = `<span class="capsule-clef">𝄽</span><span class="capsule-name">ROOM SILENCE</span>`;
            }
            this.dom.targetNotesContainer.appendChild(capsule);
        } else if (this.instrument === "vocal") {
            step.targetNotes.forEach((n) => {
                const bg = n.swaraColor || "#48A870";
                const capsule = document.createElement("div");
                capsule.className = "target-note-capsule";
                capsule.style.background = bg;
                capsule.innerHTML = `
                    <span class="capsule-clef">${n.devanagari || n.sargam || "सा"}</span>
                    <span class="capsule-name">${n.displayLabel || n.sargam || n.name}</span>
                    <span class="capsule-freq">${n.name} · ${Math.round(n.freq)} Hz</span>
                `;
                this.dom.targetNotesContainer.appendChild(capsule);
            });
        } else if (this.instrument === "ukulele") {
            step.targetNotes.forEach((n) => {
                const finger = typeof n.finger === "number" ? n.finger : (n.fret === 0 ? 0 : Math.min(4, n.fret || 1));
                const bg = UKULELE_FINGER_COLORS[finger] || UKULELE_FINGER_COLORS[0];
                const strMeta = UKULELE_TAB_STRINGS[n.string] || { letter: "?" };
                const fretLabel = n.fret === 0 ? "Open" : `Fret ${n.fret}`;
                const capsule = document.createElement("div");
                capsule.className = `target-note-capsule${finger === 0 || finger === 1 ? " is-light-capsule" : ""}`;
                capsule.style.background = bg;
                capsule.innerHTML = `
                    <span class="capsule-clef">${strMeta.letter}</span>
                    <span class="capsule-name">${n.name}</span>
                    <span class="capsule-freq">${strMeta.letter}-Str · ${fretLabel} · ${Math.round(n.freq)} Hz</span>
                `;
                this.dom.targetNotesContainer.appendChild(capsule);
            });
        } else if (this.instrument === "guitar") {
            step.targetNotes.forEach((n) => {
                const finger = typeof n.finger === "number" ? n.finger : (n.fret === 0 ? 0 : Math.min(4, n.fret || 1));
                const bg = GUITAR_FINGER_COLORS[finger] || GUITAR_FINGER_COLORS[0];
                const strMeta = GUITAR_TAB_STRINGS[n.string] || { letter: "?", name: "?", number: "" };
                const fretLabel = n.fret === 0 ? "Open" : `Fret ${n.fret}`;
                const capsule = document.createElement("div");
                capsule.className = `target-note-capsule${finger === 0 || finger === 1 ? " is-light-capsule" : ""}`;
                capsule.style.background = bg;
                capsule.innerHTML = `
                    <span class="capsule-clef">${strMeta.name}</span>
                    <span class="capsule-name">${n.name}</span>
                    <span class="capsule-freq">Str ${strMeta.number} (${strMeta.name}) · ${fretLabel} · ${Math.round(n.freq)} Hz</span>
                `;
                this.dom.targetNotesContainer.appendChild(capsule);
            });
        } else {
            step.targetNotes.forEach((n) => {
                const noteInfo =
                    this.keyboard && typeof this.keyboard.getNoteInfo === "function"
                        ? this.keyboard.getNoteInfo(n.midi)
                        : { color: { bg: "#48A870" }, whiteKeyNumber: n.whiteKey };
                const key61 = n.key61 || n.midi - 35;
                const whiteNum = n.whiteKey || noteInfo.whiteKeyNumber;
                const whiteTag = whiteNum ? ` (White #${whiteNum})` : "";
                const capsule = document.createElement("div");
                capsule.className = "target-note-capsule";
                capsule.style.background = noteInfo.color ? noteInfo.color.bg : "#48A870";
                const clefIcon = n.clef === "bass" ? "𝄢" : "𝄞";
                capsule.innerHTML = `
                    <span class="capsule-clef">${clefIcon}</span>
                    <span class="capsule-name">${n.name}</span>
                    <span class="capsule-freq">Key #${key61}${whiteTag} · ${Math.round(n.freq)} Hz</span>
                `;
                this.dom.targetNotesContainer.appendChild(capsule);
            });
        }

        // Render mini visual preview (61-key piano, 4-string ukulele, 6-string guitar, OR Hindustani Swara guide)
        if (this.instrument === "vocal") {
            this.renderMiniVocalGuide(step);
        } else if (this.instrument === "ukulele") {
            this.renderMiniUkuleleDiagram(step);
        } else if (this.instrument === "guitar") {
            this.renderMiniGuitarDiagram(step);
        } else {
            this.renderMiniKeyboard(step);
        }

        // Update status badge & check if already recorded
        const isRecorded = this.storage.isStepRecorded(step.id);
        const record = this.storage.getStepRecord(step.id);

        if (isRecorded && record) {
            this.dom.targetStatusBadge.className = "target-status-badge recorded";
            this.dom.targetStatusBadge.textContent = "✓ Recorded";

            this.dom.recordReviewCard.style.display = "block";
            this.dom.reviewTitle.textContent = "Recorded Sample";
            const stats = record.stats || record;
            let detNote = "";
            if (this.instrument === "vocal" && stats.dominantFreq > 50) {
                const sw = freqToSwaraInfo(stats.dominantFreq, this.vocalConfig.saMidi, this.vocalConfig.tuningSystem);
                const swTag = sw ? `${sw.displayLabel} (${sw.devanagari}) · ` : "";
                detNote = ` · Detected: ${swTag}${stats.detectedNote || ""} (${Math.round(stats.dominantFreq)} Hz)`;
            } else if (stats.detectedNote) {
                detNote =
                    this.instrument === "ukulele" || this.instrument === "guitar"
                        ? ` · Detected: ${stats.detectedNote} (${stats.dominantFreq} Hz)`
                        : ` · Detected: ${stats.detectedNote} (Key #${stats.detectedKey61} · ${stats.dominantFreq} Hz)`;
            } else if (stats.dominantFreq) {
                detNote = ` · Peak: ${stats.dominantFreq} Hz`;
            }
            this.dom.reviewStats.textContent = `WAV · ${stats.durationSec || stats.duration || 2.2}s · RMS: ${stats.rms || "OK"}${detNote}`;
            this.dom.btnPlayRecording.style.display = record.filename ? "inline-flex" : "none";
            this.dom.btnPlayRecording.onclick = () => {
                const audioUrl = record.audio_url || this.storage.getSampleAudioUrl(record.filename);
                if (typeof Audio !== "undefined" && audioUrl) {
                    const audio = new Audio(audioUrl);
                    audio.play().catch((e) => console.warn(e));
                }
            };
        } else {
            this.dom.targetStatusBadge.className = "target-status-badge pending";
            this.dom.targetStatusBadge.textContent = "Not Recorded";
            this.dom.recordReviewCard.style.display = "none";
        }

        // Reset countdown UI
        this.resetCountdownStage("READY", "3");

        // Highlight keys/frets/swaras on main studio instrument
        this.highlightActiveKeys(step);

        // Auto-play reference tone on initial step entry
        if (!skipAutoRef) {
            this.playReferenceTone({ manual: false });
        }

        // Update step grid highlights
        this.updateStepGridActive();
    }

    /**
     * Render a calm Studio Obsidian Hindustani Swara reference & audition strip inside Trainer
     */
    renderMiniVocalGuide(step) {
        const container = this.dom.miniKeysPreview;
        if (!container) return;
        container.innerHTML = "";

        const saMidi = this.vocalConfig.saMidi || 49;
        const tuning = this.vocalConfig.tuningSystem || "just";
        const saOpt = TONIC_SA_OPTIONS.find((o) => o.midi === saMidi);
        const saFreq = swaraToFreq(0, saMidi, tuning);
        const saBadgeLabel = saOpt
            ? `Tonic Sa = ${saOpt.noteName} (${saOpt.harmoniumName}) · ${Math.round(saFreq)} Hz`
            : `Tonic Sa = ${midiToNoteName(saMidi)} · ${Math.round(saFreq)} Hz`;

        const root = document.createElement("div");
        root.className = "vocal-trainer-diagram";

        const head = document.createElement("div");
        head.className = "vocal-trainer-diagram-head";

        const badge = document.createElement("span");
        badge.className = "vocal-trainer-badge";
        badge.textContent = saBadgeLabel;

        const saBtn = document.createElement("button");
        saBtn.type = "button";
        saBtn.className = "vocal-trainer-meta";
        saBtn.style.cursor = "pointer";
        saBtn.title = "Play Tonic Sa Reference Tone";
        saBtn.textContent = step.quickEssential || step.essential ? "♪ Audition Sa · Quick 8" : "♪ Audition Sa";
        saBtn.addEventListener("click", () => {
            if (this.synth) {
                if (typeof this.synth.init === "function") this.synth.init();
                if (typeof this.synth.resume === "function") this.synth.resume();
                this.synth.playNote(saMidi, 1.3, 0.85, { freqHz: saFreq, targetFreqHz: saFreq, swaraOffset: 0 });
            }
        });

        head.appendChild(badge);
        head.appendChild(saBtn);
        root.appendChild(head);

        if (step.category === "silence") {
            const msg = document.createElement("div");
            msg.className = "uku-trainer-silence-note";
            msg.textContent = "Stay completely silent for 3 seconds while your ambient room floor is profiled.";
            root.appendChild(msg);
            container.appendChild(root);
            return;
        }

        // Build clickable Swara strip (Mandra Pa .. Taar Sa + any Vikrit swara targeted by this step)
        const baseOffsets = [-5, 0, 2, 4, 5, 7, 9, 11, 12];
        const targetOffsets = new Set((step.targetNotes || []).map((n) => n.swaraOffset));
        const allOffsets = Array.from(new Set([...baseOffsets, ...Array.from(targetOffsets)])).sort((a, b) => a - b);

        const strip = document.createElement("div");
        strip.className = "vocal-trainer-swara-strip";

        allOffsets.forEach((off) => {
            const info = swaraOffsetToInfo(off);
            const midi = saMidi + off;
            const freq = swaraToFreq(off, saMidi, tuning);
            const isTarget = targetOffsets.has(off);

            const pad = document.createElement("button");
            pad.type = "button";
            pad.className = `vocal-trainer-swara-pad${isTarget ? " is-target" : ""}`;
            pad.style.setProperty("--swara-accent", info.swaraColor || "#48A870");
            pad.title = `${info.displayLabel} (${info.devanagari}) · ${midiToNoteName(midi)} · ${Math.round(freq)} Hz — click to hear`;
            pad.innerHTML = `
                <span>${info.displayLabel}</span>
                <span class="pad-dev">${info.devanagari}</span>
            `;
            pad.addEventListener("click", () => {
                if (this.synth) {
                    if (typeof this.synth.init === "function") this.synth.init();
                    if (typeof this.synth.resume === "function") this.synth.resume();
                    this.synth.playNote(midi, 1.2, 0.85, { freqHz: freq, targetFreqHz: freq, swaraOffset: off });
                }
            });
            strip.appendChild(pad);
        });

        root.appendChild(strip);
        container.appendChild(root);
    }

    /**
     * Render a calm Obsidian & Acoustic Ivory mini 4-string Ukulele chord/tab diagram
     */
    renderMiniUkuleleDiagram(step) {
        _injectUkuleleDiagramFallbackStyles();
        const container = this.dom.miniKeysPreview;
        if (!container) return;
        container.innerHTML = "";

        const root = document.createElement("div");
        root.className = "uku-trainer-diagram";

        const strumLabels = {
            silence: "Silence Floor",
            pluck: "Single Pluck",
            double_stop: "Double-Stop Pinch",
            unison: "Unison Dual-String",
            down_strum: "↓ Down-Strum (G → A)",
            up_strum: "↑ Up-Strum (A → G)",
            arpeggio: "↓ Slow Roll (~70 ms)"
        };

        const fretsGcea = Array.isArray(step.targetFrets) ? step.targetFrets : [-1, -1, -1, -1];
        const shapeStr = fretsGcea.map((f) => (f < 0 ? "x" : String(f))).join("-");
        const headerBadge = step.chordSymbol
            ? `${step.chordSymbol} · Shape [${shapeStr}]`
            : step.category === "silence"
                ? "Ambient Calibration · 4-String Quiet"
                : `Tab Shape [${shapeStr}]`;

        const head = document.createElement("div");
        head.className = "uku-trainer-diagram-head";
        head.innerHTML = `
            <span class="uku-trainer-diagram-badge">${headerBadge}</span>
            <span class="uku-trainer-diagram-strum">${strumLabels[step.strumType] || "Pluck"}</span>
        `;
        root.appendChild(head);

        if (step.category === "silence" || (!step.targetNotes || step.targetNotes.length === 0)) {
            const msg = document.createElement("div");
            msg.className = "uku-trainer-silence-note";
            msg.textContent = "Keep all 4 strings (G · C · E · A) silent while the room floor is captured.";
            root.appendChild(msg);
            container.appendChild(root);
            return;
        }

        // Determine visible 5-fret window (1..5 for open/low position, sliding window for higher frets)
        const positiveFrets = fretsGcea.filter((f) => f > 0);
        const maxF = positiveFrets.length > 0 ? Math.max(...positiveFrets) : 4;
        const minF = positiveFrets.length > 0 ? Math.min(...positiveFrets) : 1;
        let startFret = 1;
        let endFret = 5;
        if (maxF > 5) {
            startFret = Math.max(1, minF - 1);
            endFret = Math.min(12, Math.max(maxF + 1, startFret + 4));
            startFret = Math.max(1, endFret - 4);
        }
        const numCols = endFret - startFret + 1;

        // Build lookup from tabString -> note metadata
        const noteByTabString = new Map();
        (step.targetNotes || []).forEach((n) => {
            if (typeof n.string === "number") {
                noteByTabString.set(n.string, n);
            }
        });

        // Fret number header
        const fretHead = document.createElement("div");
        fretHead.className = "uku-trainer-fret-header";
        fretHead.style.gridTemplateColumns = `repeat(${numCols}, 1fr)`;
        for (let f = startFret; f <= endFret; f++) {
            const span = document.createElement("span");
            span.textContent = `F${f}`;
            fretHead.appendChild(span);
        }
        root.appendChild(fretHead);

        const grid = document.createElement("div");
        grid.className = "uku-trainer-grid";

        const chinCaption = document.createElement("div");
        chinCaption.className = "uku-trainer-side-caption is-chin";
        chinCaption.textContent = "▲ Chin side · top string as you hold it";
        root.insertBefore(chinCaption, fretHead);

        UKULELE_PLAYER_VIEW_STRINGS.forEach((strInfo) => {
            const fretVal = fretsGcea[strInfo.chordIndex];
            const noteMeta = noteByTabString.get(strInfo.tabIndex) || null;

            const row = document.createElement("div");
            row.className = "uku-trainer-string-row";
            row.style.gridTemplateColumns = "34px 1fr";

            const label = document.createElement("div");
            label.className = "uku-trainer-string-label";
            const nutChar = fretVal === 0 ? "O" : fretVal < 0 ? "×" : "·";
            const nutClass = fretVal === 0 ? "is-open" : "";
            label.innerHTML = `<span>${strInfo.letter}</span><span class="uku-trainer-nut-status ${nutClass}">${nutChar}</span>`;
            if (fretVal === 0) {
                label.style.cursor = "pointer";
                label.title = `Hear open ${strInfo.name}`;
                label.addEventListener("click", () => {
                    if (this.synth) {
                        if (typeof this.synth.init === "function") this.synth.init();
                        this.synth.playNote(strInfo.openMidi, 0.9, 0.8, { string: strInfo.tabIndex, fret: 0 });
                    }
                });
            }
            row.appendChild(label);

            const cellsWrap = document.createElement("div");
            cellsWrap.className = "uku-trainer-cells";
            cellsWrap.style.gridTemplateColumns = `repeat(${numCols}, 1fr)`;

            const wire = document.createElement("div");
            wire.className = "uku-trainer-string-wire";
            cellsWrap.appendChild(wire);

            for (let f = startFret; f <= endFret; f++) {
                const cell = document.createElement("div");
                cell.className = "uku-trainer-cell";
                if (fretVal === f) {
                    const finger =
                        noteMeta && typeof noteMeta.finger === "number"
                            ? noteMeta.finger
                            : Math.min(4, Math.max(1, f - startFret + 1));
                    const dot = document.createElement("span");
                    dot.className = "uku-trainer-dot";
                    dot.style.background = UKULELE_FINGER_COLORS[finger] || "#F0C830";
                    dot.textContent = String(finger);
                    dot.title = `${strInfo.letter}-string Fret ${f} (${noteMeta ? noteMeta.name : ""})`;
                    cell.appendChild(dot);
                }
                cell.addEventListener("click", () => {
                    if (this.synth) {
                        if (typeof this.synth.init === "function") this.synth.init();
                        this.synth.playNote(strInfo.openMidi + f, 0.9, 0.8, { string: strInfo.tabIndex, fret: f });
                    }
                });
                cellsWrap.appendChild(cell);
            }

            row.appendChild(cellsWrap);
            grid.appendChild(row);
        });

        root.appendChild(grid);

        const floorCaption = document.createElement("div");
        floorCaption.className = "uku-trainer-side-caption is-floor";
        floorCaption.textContent = "▼ Floor side · bottom string as you hold it";
        root.appendChild(floorCaption);

        container.appendChild(root);
    }

    /**
     * Render a calm Studio Obsidian & Acoustic Ivory mini 6-string Guitar diagram in PLAYER'S VIEW
     * (thick wound Low E2 on top "▲ Chin / Bass side" -> thin plain High E4 on bottom "▼ Floor / Treble side").
     * Shows muted × nut badges, open O circles, finger-colored fret dots, barre span overlay,
     * and clickable cells that audition via `this.synth.playNote`.
     */
    renderMiniGuitarDiagram(step) {
        _injectGuitarDiagramFallbackStyles();
        const container = this.dom.miniKeysPreview;
        if (!container) return;
        container.innerHTML = "";

        const root = document.createElement("div");
        root.className = "gtr-trainer-diagram";

        const strumLabels = {
            silence: "Silence Floor",
            noise_negative: "Muted Chuck & Squeak",
            pluck: "Single Pluck",
            double_stop: "Double-Stop Pinch",
            unison: "Unison Dual-String",
            down_strum: "↓ Down-Strum (E2 → E4)",
            up_strum: "↑ Up-Strum (E4 → E2)",
            arpeggio: "↓ Slow Roll (~110 ms)"
        };

        const fretsEadgbe = Array.isArray(step.targetFrets) && step.targetFrets.length === 6
            ? step.targetFrets
            : [-1, -1, -1, -1, -1, -1];
        const shapeStr = fretsEadgbe.map((f) => (f < 0 ? "X" : String(f))).join("-");
        const headerBadge = step.chordSymbol
            ? `${step.chordSymbol} · Shape [${shapeStr}]`
            : step.category === "silence"
                ? "Ambient Calibration · 6-String Quiet"
                : step.strumType === "noise_negative"
                    ? "Negative Calibration · All 6 Strings Muted"
                    : `Tab Shape [${shapeStr}]`;

        const head = document.createElement("div");
        head.className = "gtr-trainer-diagram-head";
        head.innerHTML = `
            <span class="gtr-trainer-diagram-badge">${headerBadge}</span>
            <span class="gtr-trainer-diagram-strum">${strumLabels[step.strumType] || "Pluck"}</span>
        `;
        root.appendChild(head);

        if (step.category === "silence" || step.strumType === "noise_negative" || (!step.targetNotes || step.targetNotes.length === 0)) {
            const msg = document.createElement("div");
            msg.className = "gtr-trainer-silence-note";
            msg.textContent = step.strumType === "noise_negative"
                ? "Lightly rest your fretting palm across all 6 strings (× × × × × ×) — play 2 muted chucks & slide along wound E2/A2."
                : "Keep all 6 steel strings (E2 · A2 · D3 · G3 · B3 · E4) quiet while the room noise floor is captured.";
            root.appendChild(msg);
            container.appendChild(root);
            return;
        }

        // Determine visible 5-fret window (1..5 for open/low position, sliding window up to fret 12)
        const positiveFrets = fretsEadgbe.filter((f) => f > 0);
        const maxF = positiveFrets.length > 0 ? Math.max(...positiveFrets) : 4;
        const minF = positiveFrets.length > 0 ? Math.min(...positiveFrets) : 1;
        let startFret = 1;
        let endFret = 5;
        if (maxF > 5) {
            startFret = Math.max(1, minF - 1);
            endFret = Math.min(12, Math.max(maxF + 1, startFret + 4));
            startFret = Math.max(1, endFret - 4);
        }
        const numCols = endFret - startFret + 1;

        // Build lookup from tabString (0=E4 .. 5=E2) -> targetNote metadata
        const noteByTabString = new Map();
        (step.targetNotes || []).forEach((n) => {
            if (typeof n.string === "number") {
                noteByTabString.set(n.string, n);
            }
        });

        const chinCaption = document.createElement("div");
        chinCaption.className = "gtr-trainer-side-caption is-chin";
        chinCaption.textContent = "▲ Chin / Bass side · thickest Low E2 string (String 6)";
        root.appendChild(chinCaption);

        // Fret number header
        const fretHead = document.createElement("div");
        fretHead.className = "gtr-trainer-fret-header";
        fretHead.style.gridTemplateColumns = `repeat(${numCols}, 1fr)`;
        for (let f = startFret; f <= endFret; f++) {
            const span = document.createElement("span");
            span.textContent = `F${f}`;
            fretHead.appendChild(span);
        }
        root.appendChild(fretHead);

        const grid = document.createElement("div");
        grid.className = "gtr-trainer-grid";

        // Optional barre span bar overlay (aligned over the fret cells column area)
        if (
            step.barre &&
            typeof step.barre.fret === "number" &&
            step.barre.fret >= startFret &&
            step.barre.fret <= endFret
        ) {
            const colIdx = step.barre.fret - startFret;
            const fromRow = Number.isInteger(step.barre.fromString)
                ? step.barre.fromString
                : (Number.isInteger(step.barre.fromTabString) ? 5 - step.barre.fromTabString : 0);
            const toRow = Number.isInteger(step.barre.toString)
                ? step.barre.toString
                : (Number.isInteger(step.barre.toTabString) ? 5 - step.barre.toTabString : 5);
            const minRow = Math.max(0, Math.min(5, Math.min(fromRow, toRow)));
            const maxRow = Math.max(0, Math.min(5, Math.max(fromRow, toRow)));
            const barreFinger = Number.isInteger(step.barre.finger) ? step.barre.finger : 1;

            const barreLayer = document.createElement("div");
            barreLayer.className = "gtr-trainer-barre-layer";

            const barreBar = document.createElement("div");
            barreBar.className = "gtr-trainer-barre";
            const colCenterPct = ((colIdx + 0.5) / numCols) * 100;
            barreBar.style.left = `calc(${colCenterPct}% - 8px)`;
            barreBar.style.top = `${minRow * 24 + 2}px`;
            barreBar.style.height = `${(maxRow - minRow) * 24 + 16}px`;
            barreBar.style.background = GUITAR_FINGER_COLORS[barreFinger] || "#F0C830";
            barreBar.title = `Barre Fret ${step.barre.fret} (Finger ${barreFinger})`;

            barreLayer.appendChild(barreBar);
            grid.appendChild(barreLayer);
        }

        // Render 6 strings in PLAYER'S VIEW: E2 (top) -> A2 -> D3 -> G3 -> B3 -> E4 (bottom)
        GUITAR_PLAYER_VIEW_STRINGS.forEach((strInfo) => {
            const fretVal = fretsEadgbe[strInfo.chordIndex];
            const noteMeta = noteByTabString.get(strInfo.tabIndex) || null;

            const row = document.createElement("div");
            row.className = "gtr-trainer-string-row";
            row.dataset.string = String(strInfo.tabIndex);
            row.style.gridTemplateColumns = "42px 1fr";

            const label = document.createElement("div");
            label.className = "gtr-trainer-string-label";
            const nutChar = fretVal === 0 ? "O" : fretVal < 0 ? "×" : "·";
            const nutClass = fretVal === 0 ? "is-open" : (fretVal < 0 ? "is-muted" : "");
            label.innerHTML = `<span>${strInfo.name}</span><span class="gtr-trainer-nut-status ${nutClass}">${nutChar}</span>`;
            if (fretVal === 0) {
                label.style.cursor = "pointer";
                label.title = `Hear open ${strInfo.name} (String ${strInfo.number})`;
                label.addEventListener("click", () => {
                    if (this.synth) {
                        if (typeof this.synth.init === "function") this.synth.init();
                        if (typeof this.synth.resume === "function") this.synth.resume();
                        this.synth.playNote(strInfo.openMidi, 1.0, 0.8, { string: strInfo.tabIndex, fret: 0 });
                    }
                });
            }
            row.appendChild(label);

            const cellsWrap = document.createElement("div");
            cellsWrap.className = "gtr-trainer-cells";
            cellsWrap.style.gridTemplateColumns = `repeat(${numCols}, 1fr)`;

            const wire = document.createElement("div");
            wire.className = `gtr-trainer-string-wire ${strInfo.wound ? "is-wound" : "is-plain"}`;
            cellsWrap.appendChild(wire);

            for (let f = startFret; f <= endFret; f++) {
                const cell = document.createElement("div");
                cell.className = "gtr-trainer-cell";
                cell.dataset.string = String(strInfo.tabIndex);
                cell.dataset.fret = String(f);
                if (fretVal === f) {
                    const finger =
                        noteMeta && typeof noteMeta.finger === "number"
                            ? noteMeta.finger
                            : Math.min(4, Math.max(1, f - startFret + 1));
                    const dot = document.createElement("span");
                    dot.className = "gtr-trainer-dot";
                    dot.style.background = GUITAR_FINGER_COLORS[finger] || "#F0C830";
                    dot.textContent = String(finger);
                    dot.title = `${strInfo.name} (String ${strInfo.number}) Fret ${f}${noteMeta ? ` · ${noteMeta.name}` : ""}`;
                    cell.appendChild(dot);
                }
                cell.addEventListener("click", () => {
                    if (this.synth) {
                        if (typeof this.synth.init === "function") this.synth.init();
                        if (typeof this.synth.resume === "function") this.synth.resume();
                        this.synth.playNote(strInfo.openMidi + f, 1.0, 0.8, { string: strInfo.tabIndex, fret: f });
                    }
                });
                cellsWrap.appendChild(cell);
            }

            row.appendChild(cellsWrap);
            grid.appendChild(row);
        });

        root.appendChild(grid);

        const floorCaption = document.createElement("div");
        floorCaption.className = "gtr-trainer-side-caption is-floor";
        floorCaption.textContent = "▼ Floor / Treble side · thinnest High E4 string (String 1)";
        root.appendChild(floorCaption);

        container.appendChild(root);
    }

    /**
     * Render a full 61-key visual keyboard (C2 to C7, Keys #1 to #61) in the target card
     */
    renderMiniKeyboard(step) {
        const container = this.dom.miniKeysPreview;
        if (!container) return;
        container.innerHTML = "";

        const start = 36; // C2 (Key #1)
        const end = 96;   // C7 (Key #61)
        const targetMidis = new Set((step.targetNotes || []).map((n) => n.midi));

        const legendBar = document.createElement("div");
        legendBar.className = "mini-keys-legend";
        legendBar.innerHTML = `
            <span><strong>#1 C2</strong> (W#1)</span>
            <span><strong>#13 C3</strong> (W#8)</span>
            <span><strong>#22 A3</strong> (W#13)</span>
            <span><strong>#25 Middle C4★</strong> (W#15)</span>
            <span><strong>#34 A4</strong> (W#20)</span>
            <span><strong>#61 C7</strong> (W#36)</span>
        `;
        container.appendChild(legendBar);

        const keysWrap = document.createElement("div");
        keysWrap.className = "mini-keys-track";

        for (let m = start; m <= end; m++) {
            const info =
                this.keyboard && typeof this.keyboard.getNoteInfo === "function"
                    ? this.keyboard.getNoteInfo(m)
                    : { isBlack: false, fullName: `Key${m}`, name: "C", key61Number: m - 35, whiteKeyNumber: null };
            const isTarget = targetMidis.has(m);
            const isMiddleC = m === 60;
            const keyEl = document.createElement("div");
            keyEl.className = `mini-key ${info.isBlack ? "black" : "white"}${isMiddleC ? " middle-c" : ""}${isTarget ? " target-active" : ""}`;
            const wDesc = info.whiteKeyNumber ? ` (White Key #${info.whiteKeyNumber}/36)` : "";
            keyEl.title = `${info.fullName}${isMiddleC ? " (Middle C)" : ""} • Key #${info.key61Number}/61${wDesc} • MIDI ${m}`;
            if (isTarget) {
                keyEl.style.setProperty("--target-color", info.color ? info.color.bg : "#48A870");
            }
            if (isTarget || (!info.isBlack && info.name === "C")) {
                const cTag = document.createElement("span");
                cTag.className = "mini-c-label";
                cTag.textContent = isTarget ? `${info.fullName}#${info.key61Number}` : isMiddleC ? "C4★" : info.fullName;
                keyEl.appendChild(cTag);
            }
            keyEl.addEventListener("click", () => {
                if (this.synth) {
                    if (typeof this.synth.init === "function") this.synth.init();
                    this.synth.playNote(m, 0.7, 0.8);
                }
            });
            keysWrap.appendChild(keyEl);
        }

        container.appendChild(keysWrap);
    }

    /**
     * Highlight target keys/frets on the main bottom studio keyboard or fretboard
     */
    highlightActiveKeys(step) {
        this.clearActiveHighlights();
        if (!this.keyboard || !step || !step.targetNotes || step.targetNotes.length === 0) return;

        if (this.instrument === "vocal" && typeof this.keyboard.setTargetNotes === "function") {
            const targets = step.targetNotes.map((n) => ({
                pitch: n.midi,
                midi: n.midi,
                swaraOffset: n.swaraOffset,
                swaraName: n.swaraName,
                swaraColor: n.swaraColor || "#48A870"
            }));
            this.keyboard.setTargetNotes(targets);
            return;
        }

        if ((this.instrument === "ukulele" || this.instrument === "guitar") && typeof this.keyboard.setTargetNotes === "function") {
            const palette = this.instrument === "guitar" ? GUITAR_FINGER_COLORS : UKULELE_FINGER_COLORS;
            const targets = step.targetNotes.map((n) => ({
                pitch: n.midi,
                midi: n.midi,
                string: n.string,
                fret: n.fret,
                finger: typeof n.finger === "number" ? n.finger : (n.fret === 0 ? 0 : 1),
                fingerColor: palette[typeof n.finger === "number" ? n.finger : 0] || palette[0],
                chordSymbol: step.chordSymbol || null,
                barre: step.barre || null
            }));
            this.keyboard.setTargetNotes(targets);
            return;
        }

        step.targetNotes.forEach((n) => {
            const noteInfo =
                typeof this.keyboard.getNoteInfo === "function"
                    ? this.keyboard.getNoteInfo(n.midi)
                    : { color: { bg: "#48A870" } };
            if (typeof this.keyboard.pressKey === "function") {
                this.keyboard.pressKey(n.midi, noteInfo.color ? noteInfo.color.bg : "#48A870", "preview", {
                    string: n.string,
                    fret: n.fret,
                    finger: n.finger
                });
            }
        });
    }

    clearActiveHighlights() {
        if (!this.keyboard) return;
        if (typeof this.keyboard.clearTargetHighlights === "function") {
            this.keyboard.clearTargetHighlights();
        }
        if (typeof this.keyboard.clearAll === "function") {
            this.keyboard.clearAll();
        }
    }

    /**
     * Play synthesized reference note(s), ukulele strum, or vocal tonic/swara guide
     */
    playReferenceTone({ manual = false } = {}) {
        if (!this.synth) return;
        if (typeof this.synth.init === "function") this.synth.init();
        if (typeof this.synth.resume === "function") this.synth.resume();

        const step = this.filteredSteps[this.currentStepIdx];
        if (!step) return;

        if (!step.targetNotes || step.targetNotes.length === 0) {
            if (this.instrument === "vocal" && manual && step.category !== "silence") {
                const saMidi = this.vocalConfig.saMidi || 49;
                const saFreq = swaraToFreq(0, saMidi, this.vocalConfig.tuningSystem || "just");
                this.synth.playNote(saMidi, 1.3, 0.8, { freqHz: saFreq, targetFreqHz: saFreq, swaraOffset: 0 });
            }
            return;
        }

        const velocity = step.expectedDynamic === "soft" ? 0.45 : step.expectedDynamic === "loud" ? 1.0 : 0.8;

        if (this.instrument === "vocal") {
            if (step.targetNotes.length >= 2) {
                const [fromNote, toNote] = step.targetNotes;
                if (typeof this.synth.playGlide === "function") {
                    this.synth.playGlide(fromNote.freq, toNote.freq, 1.8, velocity);
                } else {
                    this.synth.playNote(fromNote.midi, 0.85, velocity, {
                        freqHz: fromNote.freq,
                        targetFreqHz: fromNote.freq,
                        swaraOffset: fromNote.swaraOffset
                    });
                    setTimeout(() => {
                        if (this.isOpen && this.instrument === "vocal" && this.synth) {
                            this.synth.playNote(toNote.midi, 1.1, velocity, {
                                freqHz: toNote.freq,
                                targetFreqHz: toNote.freq,
                                swaraOffset: toNote.swaraOffset
                            });
                        }
                    }, 760);
                }
            } else {
                const n = step.targetNotes[0];
                this.synth.playNote(n.midi, 1.5, velocity, {
                    freqHz: n.freq,
                    targetFreqHz: n.freq,
                    swaraOffset: n.swaraOffset
                });
            }
            return;
        }

        if (
            (this.instrument === "ukulele" || this.instrument === "guitar") &&
            step.targetNotes.length > 1 &&
            typeof this.synth.playStrum === "function"
        ) {
            const dir = step.strumType === "up_strum" ? "up" : "down";
            const strumNotes = step.targetNotes.map((n) => ({
                pitch: n.midi,
                midi: n.midi,
                string: n.string,
                fret: n.fret,
                velocity
            }));
            this.synth.playStrum(strumNotes, this.instrument === "guitar" ? 1.8 : 1.5, dir, { velocity });
            return;
        }

        step.targetNotes.forEach((n) => {
            if (this.instrument === "ukulele" || this.instrument === "guitar") {
                this.synth.playNote(n.midi, this.instrument === "guitar" ? 1.7 : 1.4, velocity, { string: n.string, fret: n.fret });
            } else {
                this.synth.playNote(n.midi, 1.4, velocity);
            }
        });
    }

    /**
     * Toggle Play-Along Action
     */
    togglePlayAlong() {
        if (this.isCountingDown || this.isRecording) {
            this.abortRecording();
        } else {
            this.startPlayAlong();
        }
    }

    /**
     * Execute step play-along with count-in, metronome, recording, and review
     */
    async startPlayAlong() {
        this.stopAutoAdvanceTimer();
        this.abortRecording();

        const step = this.filteredSteps[this.currentStepIdx];
        if (!step) return;

        let micReady = false;
        try {
            micReady = await this.recorder.ensureMicrophone();
        } catch (err) {
            if (this.recorder) this.recorder.lastError = err;
            micReady = false;
        }
        if (!micReady || !this.isOpen) {
            if (!this.isOpen) {
                const sharedWithActiveMic = Boolean(
                    this.mic &&
                    this.mic.isListening &&
                    this.mic.stream &&
                    this.recorder &&
                    this.recorder.stream === this.mic.stream
                );
                this.recorder.releaseMicrophone({ stopTracks: !sharedWithActiveMic });
            } else {
                const err = this.recorder?.lastError;
                const denied = err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
                const msg = denied
                    ? "Microphone access was denied. Enable mic permission in app settings to record training samples."
                    : (err?.message
                        ? `Unable to access microphone: ${err.message}`
                        : "Unable to access microphone for recording.");
                this.resetCountdownStage("MIC OFF", "!");
                if (typeof window !== "undefined" && typeof window.showAppToast === "function") {
                    window.showAppToast(msg, "error");
                }
            }
            return;
        }

        this.isCountingDown = true;
        this.dom.btnPlayAlongIcon.textContent = "⏹";
        this.dom.btnPlayAlongText.textContent = "Cancel";
        this.dom.btnStartPlayAlong.classList.add("cancel-mode");
        this.dom.recordReviewCard.style.display = "none";
        this.dom.liveLevelWrap.style.opacity = "1";

        let countdown = 3;
        this.dom.countdownNumber.textContent = countdown;
        this.dom.countdownStatus.textContent = "COUNT-IN";
        this.dom.countdownRingCircle.style.strokeDashoffset = "0";

        if (this.synth && typeof this.synth.playMetronomeClick === "function") {
            this.synth.playMetronomeClick(false);
        }

        this.countdownInterval = setInterval(() => {
            countdown--;
            if (countdown > 0) {
                this.dom.countdownNumber.textContent = countdown;
                if (this.synth && typeof this.synth.playMetronomeClick === "function") {
                    this.synth.playMetronomeClick(false);
                }
            } else {
                clearInterval(this.countdownInterval);
                this.countdownInterval = null;
                this.executeRecordingWindow(step);
            }
        }, 1000);
    }

    /**
     * The capture window: PLAY & HOLD NOW!
     */
    async executeRecordingWindow(step) {
        this.isCountingDown = false;
        this.isRecording = true;

        this.dom.countdownNumber.textContent = "●";
        this.dom.countdownStatus.textContent = step.category === "silence"
            ? "STAY SILENT"
            : step.strumType === "noise_negative"
                ? "MUTE & SLIDE"
                : this.instrument === "vocal"
                    ? "SING & HOLD"
                    : (this.instrument === "ukulele" || this.instrument === "guitar") && step.category === "chords"
                        ? "STRUM & LET RING"
                        : "PLAY & HOLD";
        this.dom.countdownStage.classList.add("recording");

        if (this.synth) {
            if (typeof this.synth.playMetronomeClick === "function") {
                this.synth.playMetronomeClick(true);
            }

            if (this.playReferenceOnBeat && step.targetNotes && step.targetNotes.length > 0) {
                const dur = (step.recordDurationSec || step.durationSec || 2.2) * 0.9;
                if (this.instrument === "vocal") {
                    const n = step.targetNotes[0];
                    this.synth.playNote(n.midi, dur, 0.72, {
                        freqHz: n.freq,
                        targetFreqHz: n.freq,
                        swaraOffset: n.swaraOffset
                    });
                } else if (
                    (this.instrument === "ukulele" || this.instrument === "guitar") &&
                    step.targetNotes.length > 1 &&
                    typeof this.synth.playStrum === "function"
                ) {
                    const dir = step.strumType === "up_strum" ? "up" : "down";
                    this.synth.playStrum(
                        step.targetNotes.map((n) => ({ pitch: n.midi, midi: n.midi, string: n.string, fret: n.fret })),
                        dur,
                        dir
                    );
                } else {
                    step.targetNotes.forEach((n) => {
                        if (this.instrument === "ukulele" || this.instrument === "guitar") {
                            this.synth.playNote(n.midi, dur, 0.75, { string: n.string, fret: n.fret });
                        } else {
                            this.synth.playNote(n.midi, dur, 0.75);
                        }
                    });
                }
            }
        }

        // Wait 45ms so the wooden metronome downbeat click does not bleed into the start of the WAV recording
        await new Promise((resolve) => setTimeout(resolve, 45));
        if (!this.isRecording || !this.isOpen) return;

        const started = await this.recorder.startRecording();
        if (!started || !this.isRecording || !this.isOpen) {
            if (!this.isOpen) {
                const sharedWithActiveMic = Boolean(
                    this.mic &&
                    this.mic.isListening &&
                    this.mic.stream &&
                    this.recorder &&
                    this.recorder.stream === this.mic.stream
                );
                this.recorder.releaseMicrophone({ stopTracks: !sharedWithActiveMic });
            } else if (!this.isRecording && this.recorder.isRecording) {
                this.recorder.stopRecording();
            }
            return;
        }

        const durationMs = (step.recordDurationSec || step.durationSec || 2.2) * 1000;
        const startTime = typeof performance !== "undefined" ? performance.now() : Date.now();
        const circumference = 2 * Math.PI * 52;

        const animateRing = () => {
            if (!this.isRecording) return;
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / durationMs);
            const offset = circumference * (1 - progress);
            this.dom.countdownRingCircle.style.strokeDashoffset = `${offset}`;

            if (progress < 1 && typeof requestAnimationFrame === "function") {
                requestAnimationFrame(animateRing);
            }
        };
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(animateRing);
        }

        this.recordingTimeout = setTimeout(async () => {
            await this.finishRecording(step);
        }, durationMs);
    }

    /**
     * Complete recording, analyze, save, and present review
     */
    async finishRecording(step) {
        this.isRecording = false;
        this.dom.countdownStage.classList.remove("recording");
        this.dom.btnPlayAlongIcon.textContent = "▶";
        this.dom.btnPlayAlongText.textContent = "Start Step (Play-Along)";
        this.dom.btnStartPlayAlong.classList.remove("cancel-mode");
        this.dom.liveLevelWrap.style.opacity = "0";

        const result = await this.recorder.stopRecording();
        const stats = result.stats;

        const minRmsGate = this.instrument === "vocal"
            ? 0.005
            : (this.instrument === "guitar"
                ? 0.0055
                : (this.instrument === "ukulele" ? 0.006 : 0.008));
        let isQuiet = stats.rms < minRmsGate;
        if (step.category === "silence" || step.strumType === "noise_negative") {
            isQuiet = false;
        }

        const metadata = {
            id: step.id,
            instrument: this.instrument,
            stepIndex: this.currentStepIdx,
            category: step.category,
            categoryLabel: step.categoryLabel,
            title: step.title,
            targetNotes: step.targetNotes,
            targetFrets: step.targetFrets || null,
            expectedMidis: step.expectedMidis || (step.targetNotes || []).map((n) => n.midi),
            chordSymbol: step.chordSymbol || null,
            barre: step.barre || null,
            strumType: step.strumType || null,
            expectedDynamic: step.expectedDynamic || "normal",
            tonicSaMidi: this.instrument === "vocal" ? this.vocalConfig.saMidi : null,
            voiceType: this.instrument === "vocal" ? this.vocalConfig.voiceType : null,
            tuningSystem: this.instrument === "vocal" ? this.vocalConfig.tuningSystem : null,
            swaraOffsets: this.instrument === "vocal"
                ? (step.targetNotes || []).map((n) => n.swaraOffset).filter((v) => Number.isFinite(v))
                : null,
            duration: stats.durationSec,
            sampleRate: stats.sampleRate,
            rms: stats.rms,
            dominantFreq: stats.dominantFreq,
            detectedMidi: stats.detectedMidi,
            detectedNote: stats.detectedNote,
            detectedKey61: stats.detectedKey61,
            filename: `${step.id}.wav`,
            timestamp: new Date().toISOString()
        };

        await this.storage.saveSample(metadata, result.base64);

        this.dom.recordReviewCard.style.display = "block";
        this.dom.reviewTitle.textContent = isQuiet ? "Recorded (Low Signal Level)" : "Sample Captured & Saved";
        let detSummary = `Peak: ${stats.dominantFreq} Hz`;
        if (this.instrument === "vocal" && stats.dominantFreq > 50) {
            const sw = freqToSwaraInfo(stats.dominantFreq, this.vocalConfig.saMidi, this.vocalConfig.tuningSystem);
            const swTag = sw ? `${sw.displayLabel} (${sw.devanagari}) · ` : "";
            detSummary = `Detected: ${swTag}${stats.detectedNote || ""} (${Math.round(stats.dominantFreq)} Hz)`;
        } else if (stats.detectedNote) {
            detSummary = (this.instrument === "ukulele" || this.instrument === "guitar")
                ? `Detected: ${stats.detectedNote} (${stats.dominantFreq} Hz)`
                : `Detected: ${stats.detectedNote} (Key #${stats.detectedKey61} · ${stats.dominantFreq} Hz)`;
        }
        this.dom.reviewStats.textContent = `WAV 16-bit · ${stats.durationSec}s · RMS: ${stats.rms} · ${detSummary}`;
        this.dom.targetStatusBadge.className = "target-status-badge recorded";
        this.dom.targetStatusBadge.textContent = "✓ Recorded";
        this.dom.btnPlayRecording.style.display = "inline-flex";

        this.resetCountdownStage("SAVED", "✓");
        this.updateTotalProgressBadge();
        this.renderStepGrid();

        if (this.autoAdvance && !isQuiet && this.currentStepIdx < this.filteredSteps.length - 1) {
            const delaySec = 1.6;
            this.dom.countdownStatus.textContent = `NEXT IN ${delaySec}s...`;
            this.autoAdvanceTimeout = setTimeout(() => {
                this.nextStep();
            }, delaySec * 1000);
        }
    }

    abortRecording() {
        if (this.countdownInterval) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
        }
        if (this.recordingTimeout) {
            clearTimeout(this.recordingTimeout);
            this.recordingTimeout = null;
        }
        if (this.isRecording) {
            this.recorder.stopRecording();
            this.isRecording = false;
        }
        this.isCountingDown = false;
        if (this.dom.countdownStage) {
            this.dom.countdownStage.classList.remove("recording");
        }
        if (this.dom.btnStartPlayAlong) {
            this.dom.btnPlayAlongIcon.textContent = "▶";
            this.dom.btnPlayAlongText.textContent = "Start Step (Play-Along)";
            this.dom.btnStartPlayAlong.classList.remove("cancel-mode");
        }
        if (this.dom.liveLevelWrap) {
            this.dom.liveLevelWrap.style.opacity = "0";
        }
    }

    stopAutoAdvanceTimer() {
        if (this.autoAdvanceTimeout) {
            clearTimeout(this.autoAdvanceTimeout);
            this.autoAdvanceTimeout = null;
        }
    }

    resetCountdownStage(statusText = "READY", numText = "3") {
        if (!this.dom.countdownNumber) return;
        this.dom.countdownNumber.textContent = numText;
        this.dom.countdownStatus.textContent = statusText;
        this.dom.countdownRingCircle.style.strokeDashoffset = "0";
    }

    nextStep() {
        this.abortRecording();
        if (this.currentStepIdx < this.filteredSteps.length - 1) {
            this.currentStepIdx++;
            this.renderActiveStep();
        }
    }

    prevStep() {
        this.abortRecording();
        if (this.currentStepIdx > 0) {
            this.currentStepIdx--;
            this.renderActiveStep();
        }
    }

    jumpToStep(stepId) {
        this.abortRecording();
        const idx = this.filteredSteps.findIndex((s) => s.id === stepId);
        if (idx !== -1) {
            this.currentStepIdx = idx;
            this.renderActiveStep();
        }
    }

    /**
     * Render the bottom drawer checklist grid
     */
    renderStepGrid() {
        const grid = this.dom.stepGrid;
        if (!grid) return;
        grid.innerHTML = "";

        this.filteredSteps.forEach((step, idx) => {
            const isRecorded = this.storage.isStepRecorded(step.id);
            const isActive = idx === this.currentStepIdx;

            const pill = document.createElement("button");
            pill.className = `grid-step-pill ${isRecorded ? "recorded" : ""} ${isActive ? "active" : ""}`;
            pill.dataset.stepId = step.id;

            const checkIcon = isRecorded ? "✓" : idx + 1;
            pill.innerHTML = `
                <span class="step-mini-num">${checkIcon}</span>
                <span class="step-mini-title">${step.title}</span>
            `;

            pill.addEventListener("click", () => {
                this.jumpToStep(step.id);
            });

            grid.appendChild(pill);
        });

        const recordedCount = this.getRecordedCount();
        this.dom.drawerRecordedCount.textContent = `${recordedCount} / ${this.steps.length} Samples Recorded`;
    }

    updateStepGridActive() {
        if (!this.dom.stepGrid) return;
        const pills = this.dom.stepGrid.querySelectorAll(".grid-step-pill");
        pills.forEach((p, idx) => {
            p.classList.toggle("active", idx === this.currentStepIdx);
        });
    }

    getRecordedCount() {
        let count = 0;
        this.steps.forEach((s) => {
            if (this.storage.isStepRecorded(s.id)) count++;
        });
        return count;
    }

    updateTotalProgressBadge() {
        const count = this.getRecordedCount();
        const total = this.steps.length || 1;
        const pct = Math.round((count / total) * 100);

        if (this.dom.progressText) {
            this.dom.progressText.textContent = `${count} / ${total} (${pct}%)`;
        }
        if (this.dom.progressBar) {
            this.dom.progressBar.style.width = `${pct}%`;
        }

        if (typeof document !== "undefined") {
            const badge = document.getElementById("trainerProgressBadge");
            if (badge) {
                badge.textContent = `${count}/${total}`;
                badge.classList.toggle("has-progress", count > 0);
                badge.classList.toggle("complete", count === total);
            }
            const homeBadge = document.getElementById("homeTrainerBadge");
            if (homeBadge) {
                homeBadge.textContent = `${count}/${total}`;
            }
        }

        if (typeof this.onProgressUpdate === "function") {
            this.onProgressUpdate(count, total);
        }
    }
}
