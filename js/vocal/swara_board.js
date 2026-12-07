/**
 * Interactive 25-Pad 3-Saptak Hindustani Harmonium / Swara Reference Board (`VocalSwaraBoard`)
 * Crafted in the Studio Obsidian & Acoustic Ivory conservatory aesthetic to dock cleanly
 * inside Studio's `142px` `.keyboard-section` (`#vocalSwaraBoard`, `104px` short landscape).
 *
 * Compass: 25 chromatic swara pads across 3 Saptaks (`swaraOffset = -5 .. +19`):
 *   Mandra : P̣  ḍ  Ḍ  ṇ  Ṇ                          (-5 .. -1)
 *   Madhya : S  r  R  g  G  m  M  P  d  D  n  N     ( 0 .. +11)
 *   Taar   : Ṡ  ṙ  Ṙ  ġ  Ġ  ṁ  Ṁ  Ṗ                 (+12 .. +19)
 *
 * Full PianoKeyboard / UkuleleFretboard API parity:
 *   `activeKeys`, `pressKey`, `releaseKey`, `clearAll`, `setTargetNotes`,
 *   `clearTargetHighlights`, `setTunerState`, `setVocalConfig`, `getNoteInfo`, `destroy`
 * Multi-touch PointerEvent support (`pointerdown`, `pointerup`, `pointercancel`, `pointerleave`)
 * for identical Android touch and desktop click responsiveness. Zero harsh red hexes.
 */

import {
    SWARA_DEFS,
    SWARA_PALETTE,
    VOCAL_BOARD_MIN_OFFSET,
    VOCAL_MAX_OFFSET,
    swaraOffsetToInfo,
    swaraToFreq,
    freqToSwaraInfo,
    midiToNoteName,
    getSwaraStyle
} from "./swaras.js";

export const VOCAL_BOARD_OFFSETS = Object.freeze(
    Array.from(
        { length: VOCAL_MAX_OFFSET - VOCAL_BOARD_MIN_OFFSET + 1 },
        (_, i) => VOCAL_BOARD_MIN_OFFSET + i
    )
); // -5 .. +19 (25 pads)

const FALLBACK_STYLE_ID = "vocal-swara-board-default-styles";
const FALLBACK_CSS = `
.vocal-swara-board {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    background: linear-gradient(180deg, #10141E 0%, #0A0D14 100%);
    color: #EEF2F6;
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
    user-select: none;
    -webkit-user-select: none;
    overflow: hidden;
    touch-action: none;
}
.vocal-board-header {
    height: 22px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px;
    background: rgba(12, 15, 22, 0.94);
    border-bottom: 1px solid rgba(226, 201, 138, 0.16);
}
.vocal-tonic-badge {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 16px;
    padding: 0 8px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: #F2E2B8;
    background: rgba(226, 201, 138, 0.12);
    border: 1px solid rgba(226, 201, 138, 0.34);
    white-space: nowrap;
}
.vocal-pitch-rail {
    flex: 1;
    min-width: 80px;
    height: 12px;
    position: relative;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(255, 255, 255, 0.08);
    overflow: visible;
}
.vocal-pitch-tick {
    position: absolute;
    top: 1px;
    bottom: 1px;
    width: 1.5px;
    transform: translateX(-50%);
    background: rgba(226, 201, 138, 0.38);
    pointer-events: none;
}
.vocal-pitch-tick.is-pa {
    background: rgba(72, 168, 112, 0.36);
}
.vocal-pitch-orb {
    position: absolute;
    top: 50%;
    left: 20.83%;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    background: #94A3B8;
    border: 1.5px solid #FFFFFF;
    box-shadow: 0 0 8px rgba(226, 201, 138, 0.38);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease, background 0.12s ease;
}
.vocal-pitch-orb.visible {
    opacity: 1;
}
.vocal-pitch-orb.in-tune {
    background: #6EE7B7;
    box-shadow: 0 0 9px rgba(110, 231, 183, 0.58);
}
.vocal-pitch-orb.near-tune {
    background: #E2C98A;
    box-shadow: 0 0 8px rgba(226, 201, 138, 0.48);
}
.vocal-pitch-readout {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: #94A3B8;
    white-space: nowrap;
}
.vocal-readout-swara {
    color: #EEF2F6;
    min-width: 24px;
    text-align: right;
}
.vocal-cents-meter {
    position: relative;
    width: 44px;
    height: 6px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.18);
}
.vocal-cents-center {
    position: absolute;
    left: 50%;
    top: -1px;
    bottom: -1px;
    width: 1px;
    background: rgba(226, 232, 240, 0.45);
}
.vocal-cents-needle {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    background: #64748B;
    transition: left 0.06s linear, background 0.12s ease;
}
.vocal-cents-needle.in-tune { background: #6EE7B7; }
.vocal-cents-needle.near-tune { background: #E2C98A; }
.vocal-readout-cents {
    min-width: 30px;
    text-align: left;
    color: #CBD5E1;
}
.vocal-pads-row {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: stretch;
    gap: 2px;
    padding: 4px 5px 5px;
    overflow-x: auto;
    overflow-y: hidden;
}
.vocal-swara-pad {
    flex: 1 1 0;
    min-width: 30px;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 5px 2px 4px;
    border-radius: 6px;
    background: linear-gradient(180deg, #1A2030 0%, #131824 62%, #0F131D 100%);
    border: 1px solid rgba(255, 255, 255, 0.08);
    cursor: pointer;
    touch-action: none;
    transition: transform 0.08s ease, background 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
}
.vocal-swara-pad.is-vikrit {
    background: linear-gradient(180deg, #131624 0%, #0D101B 68%, #090C14 100%);
    border-color: rgba(148, 163, 184, 0.12);
    margin-bottom: 8px;
}
.vocal-swara-pad.is-achal {
    border-color: rgba(226, 201, 138, 0.28);
    background: linear-gradient(180deg, #1D232E 0%, #151B26 65%, #111620 100%);
}
.vocal-swara-pad.is-saptak-start {
    margin-left: 4px;
}
.vocal-swara-pad.is-in-raga::before {
    content: "";
    position: absolute;
    top: 0;
    left: 4px;
    right: 4px;
    height: 2.5px;
    border-radius: 0 0 3px 3px;
    background: var(--swara-accent, #48A870);
    opacity: 0.78;
}
.vocal-swara-pad:hover {
    border-color: rgba(226, 201, 138, 0.36);
    background: linear-gradient(180deg, #21283B 0%, #171D2C 100%);
}
.vocal-swara-pad.is-target {
    border-color: var(--swara-accent, #E2C98A);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18), 0 0 10px rgba(226, 201, 138, 0.22);
    background: linear-gradient(180deg, rgba(226, 201, 138, 0.16) 0%, rgba(20, 26, 38, 0.96) 100%);
}
.vocal-swara-pad.is-sung {
    border-color: rgba(110, 231, 183, 0.65);
    box-shadow: 0 0 10px rgba(110, 231, 183, 0.24);
}
.vocal-swara-pad.is-active {
    transform: translateY(1px);
    background: linear-gradient(180deg, var(--swara-light, #74C695) 0%, var(--swara-accent, #48A870) 58%, var(--swara-dark, #2F8554) 100%);
    border-color: rgba(255, 255, 255, 0.45);
    color: #FFFFFF;
}
.vocal-swara-pad.hit-correct,
.vocal-swara-pad.hit-perfect {
    background: linear-gradient(180deg, #76C99E 0%, #5EB88A 58%, #418E67 100%) !important;
    border-color: rgba(94, 184, 138, 0.65) !important;
    box-shadow: 0 0 10px rgba(94, 184, 138, 0.28) !important;
    color: #FFFFFF !important;
}
.vocal-swara-pad.hit-good {
    background: linear-gradient(180deg, #B7E3CA 0%, #9FD6B7 58%, #76B091 100%) !important;
    border-color: rgba(159, 214, 183, 0.65) !important;
    box-shadow: 0 0 10px rgba(159, 214, 183, 0.26) !important;
    color: #10231A !important;
}
.vocal-swara-pad.hit-early,
.vocal-swara-pad.hit-late {
    background: linear-gradient(180deg, #E6CC8C 0%, #D9B86C 58%, #AE8F49 100%) !important;
    border-color: rgba(217, 184, 108, 0.65) !important;
    box-shadow: 0 0 10px rgba(217, 184, 108, 0.26) !important;
    color: #1F190C !important;
}
.vocal-swara-pad.hit-missed {
    background: linear-gradient(180deg, #D8969A 0%, #C97A7E 58%, #9B575B 100%) !important;
    border-color: rgba(201, 122, 126, 0.62) !important;
    box-shadow: 0 0 10px rgba(201, 122, 126, 0.24) !important;
    color: #FDF2F3 !important;
}
.vocal-swara-pad.hit-wrong {
    background: linear-gradient(180deg, #A6B0BF 0%, #8B95A5 58%, #647082 100%) !important;
    border-color: rgba(203, 213, 225, 0.42) !important;
}
.vocal-pad-top {
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.05;
}
.vocal-pad-sargam {
    font-size: 11px;
    font-weight: 700;
    color: #EEF2F6;
    letter-spacing: -0.01em;
}
.vocal-swara-pad.is-vikrit .vocal-pad-sargam {
    font-size: 10px;
    color: #CBD5E1;
}
.vocal-swara-pad.is-komal .vocal-pad-sargam {
    text-decoration: underline;
    text-underline-offset: 2px;
}
.vocal-pad-deva {
    font-size: 9.5px;
    font-weight: 500;
    color: rgba(203, 213, 225, 0.70);
    margin-top: 2px;
}
.vocal-pad-western {
    font-size: 8.5px;
    font-weight: 500;
    color: rgba(148, 163, 184, 0.62);
    font-variant-numeric: tabular-nums;
}
.vocal-swara-pad.is-active .vocal-pad-sargam,
.vocal-swara-pad.is-active .vocal-pad-deva,
.vocal-swara-pad.is-active .vocal-pad-western {
    color: #FFFFFF;
}
@media (max-width: 900px) {
    .vocal-swara-board-host {
        overflow-x: auto;
        overflow-y: hidden;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-x;
    }
    .vocal-swara-board,
    .vocal-pads-row,
    .vocal-swara-pad {
        touch-action: pan-x;
    }
    .vocal-pads-row {
        -webkit-overflow-scrolling: touch;
        scrollbar-width: thin;
    }
}
`;

function _clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

export class VocalSwaraBoard {
    constructor(containerElement, options = {}) {
        this.container = containerElement || null;

        // Callbacks matching both PianoKeyboard & UkuleleFretboard conventions
        this.onNotePlay = options.onNotePlay || options.onKeyPress || null;
        this.onNoteRelease = options.onNoteRelease || options.onKeyRelease || null;
        this.onKeyPress = options.onKeyPress || null;
        this.onKeyRelease = options.onKeyRelease || null;
        this.getFingerStyleForMidi = options.getFingerStyleForMidi || null;

        this.vocalConfig = {
            voiceType: options.voiceType || "male",
            saMidi: Number.isFinite(options.saMidi) ? Math.round(options.saMidi) : 49,
            tuning: options.tuning === "12tet" ? "12tet" : "just",
            raga: options.raga || null,
            thaat: options.thaat || null,
            ragaSwaras: Array.isArray(options.ragaSwaras) ? [...options.ragaSwaras] : null
        };

        // Parity state maps
        this.activeKeys = new Map();      // midi -> { color, status, meta, offset }
        this.activePads = new Map();      // offset -> { midi, status, color, lightColor, darkColor }
        this.targetOffsets = new Map();   // offset -> { midi, offset, style }
        this.padElements = new Map();     // offset -> DOM element
        this.westernLabelEls = new Map(); // offset -> DOM span

        // Header elements
        this.tonicBadgeEl = null;
        this.pitchOrbEl = null;
        this.readoutSwaraEl = null;
        this.readoutCentsEl = null;
        this.centsNeedleEl = null;
        this._sungOffset = null;

        // Multi-touch pointer tracking
        this._activePointerMap = new Map(); // pointerId -> offset
        this._pointerPressedOffsets = new Set();
        this._flashTimers = new Map();      // offset -> timeoutId
        this._boundWindowPointerUp = (e) => this._handleGlobalPointerUp(e);
        this._isDestroyed = false;

        this._ensureDefaultStyles();
        if (this.container && options.autoRender !== false) {
            this.render();
        }
    }

    _ensureDefaultStyles() {
        if (typeof document === "undefined" || !document.head || typeof document.createElement !== "function") {
            return;
        }
        if (typeof document.getElementById === "function" && document.getElementById(FALLBACK_STYLE_ID)) {
            return;
        }
        const styleEl = document.createElement("style");
        styleEl.id = FALLBACK_STYLE_ID;
        styleEl.textContent = FALLBACK_CSS;
        if (typeof document.head.appendChild === "function") {
            document.head.appendChild(styleEl);
        }
    }

    /**
     * PianoKeyboard / UkuleleFretboard compatible note info helper (used by Data Trainer & UI).
     */
    getNoteInfo(midi) {
        const rounded = Math.round(Number(midi) || this.vocalConfig.saMidi);
        const offset = rounded - this.vocalConfig.saMidi;
        const info = swaraOffsetToInfo(offset);
        const style = getSwaraStyle(offset);
        const fullName = midiToNoteName(rounded);
        const noteMatch = fullName.match(/^([A-G]#?)(-?\d+)$/);
        const name = noteMatch ? noteMatch[1] : "C#";
        const octave = noteMatch ? Number(noteMatch[2]) : 3;
        const freqHz = swaraToFreq(offset, this.vocalConfig.saMidi, this.vocalConfig.tuning);
        return {
            name,
            octave,
            fullName,
            isBlack: info.isKomal || info.isTivra,
            swaraOffset: offset,
            swaraIndex: info.swaraIndex,
            swaraCode: info.swaraCode,
            swaraName: info.swaraName,
            sargam: info.sargam,
            baseSargam: info.baseSargam,
            devanagari: info.devanagari,
            saptak: info.saptak,
            freqHz,
            color: { bg: style.primary, light: style.light, dark: style.dark, text: style.text || "#FFFFFF" },
            style
        };
    }

    _midiToBoardOffset(midi) {
        const rounded = Math.round(Number(midi));
        if (!Number.isFinite(rounded)) return 0;
        let off = rounded - this.vocalConfig.saMidi;
        while (off < VOCAL_BOARD_MIN_OFFSET) off += 12;
        while (off > VOCAL_MAX_OFFSET) off -= 12;
        return _clamp(off, VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET);
    }

    _offsetToMidi(offset) {
        return this.vocalConfig.saMidi + Math.round(offset);
    }

    _resolveRagaSet() {
        if (Array.isArray(this.vocalConfig.ragaSwaras) && this.vocalConfig.ragaSwaras.length > 0) {
            return new Set(this.vocalConfig.ragaSwaras.map((idx) => ((Math.round(idx) % 12) + 12) % 12));
        }
        return new Set([0, 2, 4, 5, 7, 9, 11]); // Bilawal Shuddha default
    }

    render() {
        if (!this.container || typeof document === "undefined" || typeof document.createElement !== "function") {
            return;
        }

        this.clearAll();
        this.padElements.clear();
        this.westernLabelEls.clear();

        this.container.innerHTML = "";
        if (this.container.classList && typeof this.container.classList.add === "function") {
            this.container.classList.add("vocal-swara-board-host");
        } else {
            const existing = String(this.container.className || "").trim();
            if (!existing.split(/\s+/).includes("vocal-swara-board-host")) {
                this.container.className = existing ? `${existing} vocal-swara-board-host` : "vocal-swara-board-host";
            }
        }

        const boardEl = document.createElement("div");
        boardEl.className = "vocal-swara-board";

        // 1. Top 22px Header: Tonic Sa / Raga Badge + Continuous Live Sung-Pitch Rail + Swara/Cents Needle
        const headerEl = document.createElement("div");
        headerEl.className = "vocal-board-header";

        const tonicBadge = document.createElement("span");
        tonicBadge.className = "vocal-tonic-badge";
        this.tonicBadgeEl = tonicBadge;
        headerEl.appendChild(tonicBadge);

        const pitchRail = document.createElement("div");
        pitchRail.className = "vocal-pitch-rail";
        const span = VOCAL_MAX_OFFSET - VOCAL_BOARD_MIN_OFFSET; // 24

        // Add subtle reference tick notches for Mandra Pa, Madhya Sa, Madhya Pa, Taar Sa, Taar Pa
        for (const anchorOff of [-5, 0, 7, 12, 19]) {
            const tick = document.createElement("span");
            const pct = ((anchorOff - VOCAL_BOARD_MIN_OFFSET) / span) * 100;
            tick.className = `vocal-pitch-tick${((anchorOff % 12) + 12) % 12 === 7 ? " is-pa" : ""}`;
            tick.style.left = `${pct.toFixed(2)}%`;
            pitchRail.appendChild(tick);
        }

        const pitchOrb = document.createElement("span");
        pitchOrb.className = "vocal-pitch-orb";
        this.pitchOrbEl = pitchOrb;
        pitchRail.appendChild(pitchOrb);
        headerEl.appendChild(pitchRail);

        const readoutEl = document.createElement("div");
        readoutEl.className = "vocal-pitch-readout";

        const swaraReadout = document.createElement("span");
        swaraReadout.className = "vocal-readout-swara";
        swaraReadout.textContent = "--";
        this.readoutSwaraEl = swaraReadout;

        const centsMeter = document.createElement("span");
        centsMeter.className = "vocal-cents-meter";
        const centerTick = document.createElement("span");
        centerTick.className = "vocal-cents-center";
        const needle = document.createElement("span");
        needle.className = "vocal-cents-needle";
        this.centsNeedleEl = needle;
        centsMeter.appendChild(centerTick);
        centsMeter.appendChild(needle);

        const centsReadout = document.createElement("span");
        centsReadout.className = "vocal-readout-cents";
        centsReadout.textContent = "0¢";
        this.readoutCentsEl = centsReadout;

        readoutEl.appendChild(swaraReadout);
        readoutEl.appendChild(centsMeter);
        readoutEl.appendChild(centsReadout);
        headerEl.appendChild(readoutEl);

        boardEl.appendChild(headerEl);

        // 2. Main 25-Pad 3-Saptak Swara Row (`P̣..Ṇ | S..N | Ṡ..Ṗ`, offsets -5..+19)
        const padsRow = document.createElement("div");
        padsRow.className = "vocal-pads-row";

        const ragaSet = this._resolveRagaSet();
        for (let i = 0; i < VOCAL_BOARD_OFFSETS.length; i++) {
            const offset = VOCAL_BOARD_OFFSETS[i];
            const info = swaraOffsetToInfo(offset);
            const style = getSwaraStyle(offset);
            const midi = this._offsetToMidi(offset);
            const noteName = midiToNoteName(midi);
            const freqHz = swaraToFreq(offset, this.vocalConfig.saMidi, this.vocalConfig.tuning);

            const pad = document.createElement("div");
            const isVikrit = info.isKomal || info.isTivra;
            const classes = ["vocal-swara-pad"];
            if (isVikrit) classes.push("is-vikrit");
            if (info.isKomal) classes.push("is-komal");
            if (info.isTivra) classes.push("is-tivra");
            if (info.isAchal) classes.push("is-achal");
            if (offset === 0 || offset === 12) classes.push("is-saptak-start");
            if (ragaSet.has(info.swaraIndex)) classes.push("is-in-raga");
            pad.className = classes.join(" ");

            pad.dataset.offset = String(offset);
            pad.dataset.swara = info.swaraCode;
            pad.dataset.midi = String(midi);
            pad.dataset.saptak = info.saptak;
            pad.style.setProperty("--swara-accent", style.primary);
            pad.style.setProperty("--swara-light", style.light);
            pad.style.setProperty("--swara-dark", style.dark);
            pad.title = `${info.fullName} (${info.displayLabel}) · ${noteName} · ${freqHz.toFixed(1)} Hz`;

            const topWrap = document.createElement("span");
            topWrap.className = "vocal-pad-top";

            const sargamEl = document.createElement("span");
            sargamEl.className = "vocal-pad-sargam";
            const octaveMark = info.saptakNumber < 0 ? "̣" : (info.saptakNumber > 0 ? "̇" : "");
            const tivraMark = info.isTivra ? "′" : "";
            sargamEl.textContent = `${info.baseSargam}${octaveMark}${tivraMark}`;

            const devaEl = document.createElement("span");
            devaEl.className = "vocal-pad-deva";
            devaEl.textContent = info.devanagari;

            topWrap.appendChild(sargamEl);
            topWrap.appendChild(devaEl);

            const westEl = document.createElement("span");
            westEl.className = "vocal-pad-western";
            westEl.textContent = noteName;

            pad.appendChild(topWrap);
            pad.appendChild(westEl);

            this._bindPadInteraction(pad, offset);

            this.padElements.set(offset, pad);
            this.westernLabelEls.set(offset, westEl);
            padsRow.appendChild(pad);
        }

        boardEl.appendChild(padsRow);
        this.container.appendChild(boardEl);
        this._refreshTonicBadge();

        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.removeEventListener("pointerup", this._boundWindowPointerUp);
            window.removeEventListener("pointercancel", this._boundWindowPointerUp);
            window.addEventListener("pointerup", this._boundWindowPointerUp);
            window.addEventListener("pointercancel", this._boundWindowPointerUp);
        }
    }

    _bindPadInteraction(padEl, offset) {
        if (!padEl || typeof padEl.addEventListener !== "function") return;

        const handlePointerDown = (e) => {
            if (e && typeof e.preventDefault === "function") e.preventDefault();
            const pid = (e && e.pointerId !== undefined) ? e.pointerId : `mouse:${offset}`;
            if (this._activePointerMap.has(pid)) return;
            this._activePointerMap.set(pid, offset);
            this._pointerPressedOffsets.add(offset);

            const midi = this._offsetToMidi(offset);
            const info = swaraOffsetToInfo(offset);
            const style = getSwaraStyle(offset);
            const freqHz = swaraToFreq(offset, this.vocalConfig.saMidi, this.vocalConfig.tuning);
            const noteName = midiToNoteName(midi);

            this.setActiveNote(midi, true, {
                offset,
                color: style.primary,
                lightColor: style.light,
                darkColor: style.dark,
                status: "playing"
            });

            const payload = {
                swaraOffset: offset,
                swaraIndex: info.swaraIndex,
                swaraCode: info.swaraCode,
                swaraName: info.swaraName,
                sargam: info.sargam,
                saptak: info.saptak,
                freqHz,
                targetFreqHz: freqHz,
                noteName,
                explicitSwara: true
            };
            if (typeof this.onNotePlay === "function") {
                this.onNotePlay(midi, payload);
            }
            if (typeof this.onKeyPress === "function" && this.onKeyPress !== this.onNotePlay) {
                this.onKeyPress(midi, payload);
            }
        };

        const handlePointerRelease = (e) => {
            const pid = (e && e.pointerId !== undefined) ? e.pointerId : `mouse:${offset}`;
            if (!this._activePointerMap.has(pid)) return;
            const heldOffset = this._activePointerMap.get(pid);
            this._activePointerMap.delete(pid);
            this._releaseOffsetIfUnheld(heldOffset);
        };

        padEl.addEventListener("pointerdown", handlePointerDown);
        padEl.addEventListener("pointerup", handlePointerRelease);
        padEl.addEventListener("pointercancel", handlePointerRelease);
        padEl.addEventListener("pointerleave", (e) => {
            // Release cleanly if dragging off a pad without capture
            if (e && e.pointerId !== undefined && this._activePointerMap.get(e.pointerId) === offset) {
                handlePointerRelease(e);
            }
        });
    }

    _handleGlobalPointerUp(e) {
        if (e && e.pointerId !== undefined && this._activePointerMap.has(e.pointerId)) {
            const offset = this._activePointerMap.get(e.pointerId);
            this._activePointerMap.delete(e.pointerId);
            this._releaseOffsetIfUnheld(offset);
            return;
        }
        if (!e || e.pointerId === undefined) {
            const pressed = Array.from(this._pointerPressedOffsets);
            this._pointerPressedOffsets.clear();
            this._activePointerMap.clear();
            for (let i = 0; i < pressed.length; i++) {
                this._emitReleaseForOffset(pressed[i]);
            }
        }
    }

    _releaseOffsetIfUnheld(offset) {
        for (const held of this._activePointerMap.values()) {
            if (held === offset) return;
        }
        this._pointerPressedOffsets.delete(offset);
        this._emitReleaseForOffset(offset);
    }

    _emitReleaseForOffset(offset) {
        const midi = this._offsetToMidi(offset);
        this.setActiveNote(midi, false, { offset });
        const payload = { swaraOffset: offset };
        if (typeof this.onNoteRelease === "function") {
            this.onNoteRelease(midi, payload);
        }
        if (typeof this.onKeyRelease === "function" && this.onKeyRelease !== this.onNoteRelease) {
            this.onKeyRelease(midi, payload);
        }
    }

    _refreshTonicBadge() {
        if (!this.tonicBadgeEl) return;
        const saName = midiToNoteName(this.vocalConfig.saMidi);
        const tuningTag = this.vocalConfig.tuning === "12tet" ? "12-TET" : "JI";
        const parts = [`Sa ${saName}`];
        if (this.vocalConfig.raga) parts.push(this.vocalConfig.raga);
        parts.push(tuningTag);
        this.tonicBadgeEl.textContent = parts.join(" · ");
    }

    _applyPadVisual(offset) {
        const padEl = this.padElements.get(offset);
        if (!padEl || !padEl.classList) return;

        const active = this.activePads.get(offset) || null;
        const target = this.targetOffsets.get(offset) || null;
        const isSung = this._sungOffset === offset;

        padEl.classList.remove("is-active", "is-target", "is-sung", "hit-correct", "hit-perfect", "hit-good", "hit-early", "hit-late", "hit-missed", "hit-wrong");

        if (isSung) {
            padEl.classList.add("is-sung");
        }

        if (active) {
            if (active.status === "preview") {
                padEl.classList.add("is-target");
            } else {
                padEl.classList.add("is-active");
            }
            const st = String(active.status || "").toLowerCase();
            if (st === "correct" || st === "perfect") {
                padEl.classList.add("hit-correct", "hit-perfect");
            } else if (st === "good") {
                padEl.classList.add("hit-good");
            } else if (st === "early") {
                padEl.classList.add("hit-early");
            } else if (st === "late") {
                padEl.classList.add("hit-late");
            } else if (st === "missed") {
                padEl.classList.add("hit-missed");
            } else if (st === "wrong") {
                padEl.classList.add("hit-wrong");
            }
        } else if (target) {
            padEl.classList.add("is-target");
        }
    }

    /* ======================================================================
       Public VocalSwaraBoard API (PianoKeyboard & UkuleleFretboard Parity)
       ====================================================================== */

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
        if (config.raga !== undefined) this.vocalConfig.raga = config.raga || null;
        if (config.thaat !== undefined) this.vocalConfig.thaat = config.thaat || null;
        if (Array.isArray(config.ragaSwaras)) {
            this.vocalConfig.ragaSwaras = [...config.ragaSwaras];
        } else if (config.ragaSwaras === null) {
            this.vocalConfig.ragaSwaras = null;
        }

        // Refresh pad MIDIs, Western labels, tooltips, and raga highlight accents in-place
        const ragaSet = this._resolveRagaSet();
        for (let i = 0; i < VOCAL_BOARD_OFFSETS.length; i++) {
            const offset = VOCAL_BOARD_OFFSETS[i];
            const pad = this.padElements.get(offset);
            const westEl = this.westernLabelEls.get(offset);
            const info = swaraOffsetToInfo(offset);
            const midi = this._offsetToMidi(offset);
            const noteName = midiToNoteName(midi);
            const freqHz = swaraToFreq(offset, this.vocalConfig.saMidi, this.vocalConfig.tuning);
            if (pad) {
                pad.dataset.midi = String(midi);
                pad.title = `${info.fullName} (${info.displayLabel}) · ${noteName} · ${freqHz.toFixed(1)} Hz`;
                if (pad.classList) {
                    pad.classList.toggle("is-in-raga", ragaSet.has(info.swaraIndex));
                }
            }
            if (westEl) {
                westEl.textContent = noteName;
            }
        }
        this._refreshTonicBadge();
        return { ...this.vocalConfig };
    }

    setActiveNote(midi, isActive = true, meta = null) {
        const roundedMidi = Math.round(Number(midi));
        const offset = (meta && Number.isFinite(meta.offset))
            ? _clamp(Math.round(meta.offset), VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET)
            : (meta && Number.isFinite(meta.swaraOffset)
                ? _clamp(Math.round(meta.swaraOffset), VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET)
                : this._midiToBoardOffset(roundedMidi));

        if (!isActive) {
            this.activePads.delete(offset);
            this.activeKeys.delete(roundedMidi);
            this._applyPadVisual(offset);
            return;
        }

        const style = getSwaraStyle(offset);
        const status = (meta && meta.status) ? meta.status : "playing";
        const color = (meta && meta.color) || style.primary;

        this.activePads.set(offset, {
            midi: roundedMidi,
            offset,
            status,
            color,
            lightColor: (meta && meta.lightColor) || style.light,
            darkColor: (meta && meta.darkColor) || style.dark
        });
        this.activeKeys.set(roundedMidi, {
            color,
            status,
            meta,
            offset
        });
        this._applyPadVisual(offset);
    }

    pressKey(midi, customColor = null, status = "playing", meta = null) {
        const offset = (meta && Number.isFinite(meta.swaraOffset))
            ? _clamp(Math.round(meta.swaraOffset), VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET)
            : this._midiToBoardOffset(midi);
        const style = getSwaraStyle(offset);
        this.setActiveNote(midi, true, {
            ...(meta || {}),
            offset,
            color: customColor || style.primary,
            lightColor: (meta && meta.lightColor) || style.light,
            darkColor: (meta && meta.darkColor) || style.dark,
            status
        });
    }

    releaseKey(midi) {
        const roundedMidi = Math.round(Number(midi));
        const entry = this.activeKeys.get(roundedMidi);
        this.activeKeys.delete(roundedMidi);
        if (entry && Number.isFinite(entry.offset)) {
            this.activePads.delete(entry.offset);
            this._applyPadVisual(entry.offset);
            return;
        }
        const offset = this._midiToBoardOffset(roundedMidi);
        this.activePads.delete(offset);
        this._applyPadVisual(offset);
    }

    setTargetNotes(notes = []) {
        this.clearTargetHighlights();
        if (!Array.isArray(notes) || notes.length === 0) return;

        for (let i = 0; i < notes.length; i++) {
            const raw = notes[i];
            if (raw === null || raw === undefined) continue;
            const noteObj = typeof raw === "number" ? { pitch: raw } : raw;
            const offset = Number.isFinite(noteObj.swaraOffset)
                ? _clamp(Math.round(noteObj.swaraOffset), VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET)
                : this._midiToBoardOffset(noteObj.pitch);
            const midi = Number.isFinite(noteObj.pitch) ? Math.round(noteObj.pitch) : this._offsetToMidi(offset);
            const style = getSwaraStyle(offset);

            this.targetOffsets.set(offset, { midi, offset, style });
            this._applyPadVisual(offset);
        }
    }

    highlightExpected(notes = []) {
        this.setTargetNotes(notes);
    }

    clearTargetHighlights() {
        const prev = Array.from(this.targetOffsets.keys());
        this.targetOffsets.clear();
        for (let i = 0; i < prev.length; i++) {
            this._applyPadVisual(prev[i]);
        }
    }

    flashHit(midi, status = "perfect", meta = null) {
        const offset = (meta && Number.isFinite(meta.swaraOffset))
            ? _clamp(Math.round(meta.swaraOffset), VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET)
            : this._midiToBoardOffset(midi);
        const norm = String(status || "perfect").trim().toLowerCase();
        let quality = "good";
        let primary = "#9FD6B7";
        let lightColor = "#B7E3CA";
        let darkColor = "#76B091";
        if (norm === "perfect" || norm === "correct") {
            quality = "perfect";
            primary = "#5EB88A";
            lightColor = "#76C99E";
            darkColor = "#418E67";
        } else if (norm === "early" || norm === "late") {
            quality = norm;
            primary = "#D9B86C";
            lightColor = "#E6CC8C";
            darkColor = "#AE8F49";
        } else if (norm.includes("miss")) {
            quality = "missed";
            primary = "#C97A7E";
            lightColor = "#D8969A";
            darkColor = "#9B575B";
        }

        this._clearFlashTimer(offset);
        this.setActiveNote(midi, true, {
            ...(meta || {}),
            offset,
            status: quality,
            color: primary,
            lightColor,
            darkColor
        });

        if (typeof setTimeout === "function") {
            const tid = setTimeout(() => {
                this._flashTimers.delete(offset);
                if (!this._isDestroyed) {
                    this.setActiveNote(midi, false, { offset });
                }
            }, 240);
            this._flashTimers.set(offset, tid);
        }
    }

    /**
     * Calm muted-slate off-target flash (#8B95A5), ZERO harsh red!
     */
    flashWrong(midi, meta = null) {
        const offset = (meta && Number.isFinite(meta.swaraOffset))
            ? _clamp(Math.round(meta.swaraOffset), VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET)
            : this._midiToBoardOffset(midi);

        this._clearFlashTimer(offset);
        this.setActiveNote(midi, true, {
            ...(meta || {}),
            offset,
            status: "wrong",
            color: "#8B95A5"
        });

        if (typeof setTimeout === "function") {
            const tid = setTimeout(() => {
                this._flashTimers.delete(offset);
                if (!this._isDestroyed) {
                    this.setActiveNote(midi, false, { offset });
                }
            }, 200);
            this._flashTimers.set(offset, tid);
        }
    }

    /**
     * Updates top 22px continuous live sung-pitch rail, orb, swara label, cents needle,
     * and live glowing aura on the matching Swara pad.
     */
    setTunerState(tunerData) {
        const prevSung = this._sungOffset;
        this._sungOffset = null;

        const saMidi = (tunerData && Number.isFinite(tunerData.tonicSaMidi))
            ? Math.round(tunerData.tonicSaMidi)
            : this.vocalConfig.saMidi;
        const tuning = (tunerData && tunerData.tuningSystem) || this.vocalConfig.tuning || "just";

        const rawFreq = tunerData && (
            (Number.isFinite(tunerData.instantFreq) && tunerData.instantFreq > 20 ? tunerData.instantFreq : null) ??
            (Number.isFinite(tunerData.f0Hz) && tunerData.f0Hz > 20 ? tunerData.f0Hz : null) ??
            (Number.isFinite(tunerData.frequency) && tunerData.frequency > 20 ? tunerData.frequency : null)
        );
        const isVoiced = Boolean(
            tunerData &&
            tunerData.active !== false &&
            !tunerData.silence &&
            !tunerData.unpitched &&
            (tunerData.isVoiced !== undefined ? tunerData.isVoiced : (rawFreq !== null || Number.isFinite(tunerData.midi)))
        );

        if (!isVoiced) {
            if (prevSung !== null) this._applyPadVisual(prevSung);
            if (this.pitchOrbEl && this.pitchOrbEl.classList) {
                this.pitchOrbEl.classList.remove("visible", "in-tune", "near-tune");
            }
            if (this.readoutSwaraEl) this.readoutSwaraEl.textContent = "--";
            if (this.readoutCentsEl) this.readoutCentsEl.textContent = "0¢";
            if (this.centsNeedleEl) {
                this.centsNeedleEl.style.left = "50%";
                if (this.centsNeedleEl.classList) this.centsNeedleEl.classList.remove("in-tune", "near-tune");
            }
            return;
        }

        const swInfo = rawFreq !== null ? freqToSwaraInfo(rawFreq, saMidi, tuning) : null;
        const midiFloat = Number.isFinite(tunerData.rawMidi)
            ? tunerData.rawMidi
            : (Number.isFinite(tunerData.midiFloat)
                ? tunerData.midiFloat
                : (swInfo ? swInfo.midiFloat : (Number.isFinite(tunerData.midi) ? tunerData.midi : saMidi)));

        const offsetFloat = midiFloat - saMidi;
        const nearestOffset = Math.round(offsetFloat);
        const clampedBoardOffset = _clamp(nearestOffset, VOCAL_BOARD_MIN_OFFSET, VOCAL_MAX_OFFSET);
        const cents = Number.isFinite(tunerData.centsOff)
            ? Math.round(tunerData.centsOff)
            : (Number.isFinite(tunerData.cents) ? Math.round(tunerData.cents) : (swInfo ? swInfo.cents : 0));
        const clampedCents = _clamp(cents, -50, 50);
        const absCents = Math.abs(cents);
        const inTune = absCents <= 18;
        const nearTune = !inTune && absCents <= 42;

        this._sungOffset = clampedBoardOffset;
        if (prevSung !== null && prevSung !== clampedBoardOffset) {
            this._applyPadVisual(prevSung);
        }
        this._applyPadVisual(clampedBoardOffset);

        // Position continuous live pitch orb along the 25-pad pitch rail
        const span = VOCAL_MAX_OFFSET - VOCAL_BOARD_MIN_OFFSET;
        const railPct = _clamp(((offsetFloat - VOCAL_BOARD_MIN_OFFSET) / span) * 100, 0, 100);
        if (this.pitchOrbEl) {
            this.pitchOrbEl.style.left = `${railPct.toFixed(2)}%`;
            if (this.pitchOrbEl.classList) {
                this.pitchOrbEl.classList.add("visible");
                this.pitchOrbEl.classList.toggle("in-tune", inTune);
                this.pitchOrbEl.classList.toggle("near-tune", nearTune);
            }
        }

        const dispInfo = swaraOffsetToInfo(nearestOffset);
        if (this.readoutSwaraEl) {
            this.readoutSwaraEl.textContent = tunerData.swara || tunerData.swaraName || dispInfo.sargam;
        }
        if (this.readoutCentsEl) {
            this.readoutCentsEl.textContent = cents > 0 ? `+${cents}¢` : `${cents}¢`;
        }
        if (this.centsNeedleEl) {
            const needlePct = 50 + (clampedCents / 50) * 44;
            this.centsNeedleEl.style.left = `${needlePct.toFixed(1)}%`;
            if (this.centsNeedleEl.classList) {
                this.centsNeedleEl.classList.toggle("in-tune", inTune);
                this.centsNeedleEl.classList.toggle("near-tune", nearTune);
            }
        }
    }

    _clearFlashTimer(offset) {
        if (this._flashTimers.has(offset)) {
            if (typeof clearTimeout === "function") {
                clearTimeout(this._flashTimers.get(offset));
            }
            this._flashTimers.delete(offset);
        }
    }

    clearAll() {
        for (const tid of this._flashTimers.values()) {
            if (typeof clearTimeout === "function") clearTimeout(tid);
        }
        this._flashTimers.clear();
        this._pointerPressedOffsets.clear();
        this._activePointerMap.clear();

        const touched = new Set([
            ...this.activePads.keys(),
            ...this.targetOffsets.keys()
        ]);
        if (this._sungOffset !== null) touched.add(this._sungOffset);

        this.activePads.clear();
        this.targetOffsets.clear();
        this.activeKeys.clear();
        this._sungOffset = null;

        for (const offset of touched) {
            this._applyPadVisual(offset);
        }
        if (this.pitchOrbEl && this.pitchOrbEl.classList) {
            this.pitchOrbEl.classList.remove("visible", "in-tune", "near-tune");
        }
    }

    destroy() {
        this._isDestroyed = true;
        this.clearAll();
        if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
            window.removeEventListener("pointerup", this._boundWindowPointerUp);
            window.removeEventListener("pointercancel", this._boundWindowPointerUp);
        }
        this.padElements.clear();
        this.westernLabelEls.clear();
        this.tonicBadgeEl = null;
        this.pitchOrbEl = null;
        this.readoutSwaraEl = null;
        this.readoutCentsEl = null;
        this.centsNeedleEl = null;
        if (this.container) {
            this.container.innerHTML = "";
        }
    }
}
