/**
 * Music Learner — Main Application Controller (Piano, Ukulele, Acoustic Guitar & Hindustani Vocal)
 * Coordinates Minimal Conservatory Home, Structured Curriculum (Levels 1–9),
 * Repertoire Song Play-Alongs, 60 FPS Studio Canvases, Stereo Headphone Backing Band,
 * Gamified Mastery Progress, and Sheet/MIDI/MusicXML Ingestion.
 */

import { SONG_LIBRARY } from "./songs/library.js";
import { PianoSynthesizer } from "./audio/synth.js";
import { UkuleleSynthesizer } from "./audio/ukulele_synth.js";
import { GuitarSynthesizer } from "./audio/guitar_synth.js";
import { VocalSynthesizer } from "./audio/vocal_synth.js";
import { PianoMicrophone } from "./audio/mic.js";
import { AudioLatencyStore } from "./audio/latency_calibrator.js";
import { AudioSyncModal } from "./audio/latency_modal.js";
import { PracticeSessionRecorder } from "./audio/session_recorder.js";
import { MidiInputManager } from "./audio/midi.js";
import { PianoStageRenderer } from "./engine/renderer.js";
import { UkuleleTabRenderer, UKULELE_FINGER_PALETTE } from "./ukulele/renderer.js";
import { GuitarTabRenderer, GUITAR_FINGER_PALETTE } from "./guitar/renderer.js";
import { getUkuleleChordGuide } from "./ukulele/chords.js";
import { getGuitarChordGuide } from "./guitar/chords.js";
import { VocalPitchRenderer } from "./vocal/renderer.js";
import { PianoKeyboard } from "./engine/keyboard.js";
import { UkuleleFretboard } from "./ukulele/fretboard.js";
import { UkuleleTunerModal } from "./ukulele/tuner.js";
import { GuitarFretboard } from "./guitar/fretboard.js";
import { GuitarTunerModal } from "./guitar/tuner.js";
import { VocalSwaraBoard } from "./vocal/swara_board.js";
import { UkuleleArranger } from "./ukulele/arranger.js";
import { GuitarArranger } from "./guitar/arranger.js";
import { VocalArranger } from "./vocal/arranger.js";
import { VOCAL_SONGS } from "./vocal/songs.js";
import {
    VOICE_PRESETS,
    TONIC_SA_OPTIONS,
    resolveVocalSongForTonic,
    swaraToFreq,
    midiToNoteName,
    freqToSwaraInfo
} from "./vocal/swaras.js";
import { GameEngine } from "./engine/game.js";
import { FINGER_PALETTE, PianoFingeringEngine } from "./engine/fingering.js";
import { MidiFileParser } from "./parser/midi.js";
import { MusicXmlParser } from "./parser/musicxml.js";
import { SheetMusicScanner } from "./parser/sheet.js";
import { SongStorage } from "./songs/storage.js";
import { SoundCollectionTrainer } from "./trainer/trainer.js";
import { DatasetStorage } from "./trainer/storage.js";
import {
    ProgressManager,
    UKULELE_RANKS,
    UKULELE_ACHIEVEMENT_DEFINITIONS,
    UKULELE_STORAGE_KEY,
    GUITAR_RANKS,
    GUITAR_ACHIEVEMENT_DEFINITIONS,
    GUITAR_STORAGE_KEY,
    VOCAL_RANKS,
    VOCAL_ACHIEVEMENT_DEFINITIONS,
    VOCAL_STORAGE_KEY
} from "./gamification/progress.js";
import { SessionFeedbackManager } from "./gamification/feedback.js";
import {
    PIANO_CURRICULUM,
    getPartById,
    getNextPart,
    getAllCurriculumParts
} from "./curriculum/index.js";
import {
    UKULELE_CURRICULUM,
    getUkuleleLevelByNumber,
    getUkuleleLessonById,
    getUkulelePartById,
    getNextUkulelePart,
    getAllUkuleleCurriculumParts
} from "./ukulele/curriculum.js";
import {
    GUITAR_CURRICULUM,
    getGuitarCurriculumLevels,
    getGuitarLevelByNumber,
    getGuitarLessonById,
    getGuitarPartById,
    getNextGuitarPart,
    getAllGuitarCurriculumParts,
    getGuitarCurriculumSongById
} from "./guitar/curriculum.js";
import {
    VOCAL_CURRICULUM,
    getVocalLevelByNumber,
    getVocalLessonById,
    getVocalPartById,
    getNextVocalPart,
    getAllVocalCurriculumParts
} from "./vocal/curriculum.js";
import {
    getDemoSongsForInstrument,
    getDemoLessonById,
    getDemoPartById,
    getNextDemoPart,
    isDemoPartId
} from "./curriculum/demo_songs.js";
import {
    CHORD_THEORY_CATALOG,
    getChordColorStyle,
    getChordUnlockInfo,
    getPianoChordGuide,
    LEVELS_3_TO_9_ROADMAP
} from "./curriculum/chord_theory.js";

const ACTIVE_INSTRUMENT_STORAGE_KEY = "music_learner_active_instrument";
const VOCAL_SETTINGS_STORAGE_KEY = "music_learner_vocal_settings_v1";
const GEMINI_API_KEY_STORAGE_KEY = "music_learner_gemini_key";
const SEEN_CHORDS_STORAGE_KEY = "music_learner_seen_chords_v1";

// Safe computer-keyboard-to-swara mapping in Studio Vocal mode (offsets relative to active Tonic Sa)
// (intentionally leaves Space, ArrowLeft/Right, KeyL, KeyR, KeyM free for transport & Tanpura/Tabla shortcuts)
const VOCAL_KEY_MAP = {
    Digit1: -5, // Mandra Pa (P̣)
    Digit2: -3, // Mandra Dha (Ḍ)
    Digit3: -1, // Mandra Ni (Ṇ)
    KeyA: 0,    // Madhya Sa (S)
    KeyW: 1,    // Komal re (r)
    KeyS: 2,    // Shuddha Re (R)
    KeyE: 3,    // Komal ga (g)
    KeyD: 4,    // Shuddha Ga (G)
    KeyF: 5,    // Shuddha Ma (m)
    KeyT: 6,    // Tivra Ma (M)
    KeyG: 7,    // Pancham Pa (P)
    KeyY: 8,    // Komal dha (d)
    KeyH: 9,    // Shuddha Dha (D)
    KeyU: 10,   // Komal ni (n)
    KeyJ: 11,   // Shuddha Ni (N)
    KeyK: 12,   // Taar Sa (Ṡ)
    KeyO: 14,   // Taar Re (Ṙ)
    KeyP: 16    // Taar Ga (Ġ)
};

// Safe computer-keyboard-to-ukulele mapping in Studio Ukulele mode
// (intentionally leaves Space, ArrowLeft/Right, KeyL, KeyR, KeyM free for transport & lane shortcuts)
const UKULELE_KEY_MAP = {
    Digit1: { midi: 67, string: 3, fret: 0 }, // Open G4
    Digit2: { midi: 60, string: 2, fret: 0 }, // Open C4
    Digit3: { midi: 64, string: 1, fret: 0 }, // Open E4
    Digit4: { midi: 69, string: 0, fret: 0 }, // Open A4
    KeyZ: { midi: 60, string: 2, fret: 0 },   // C4
    KeyX: { midi: 62, string: 2, fret: 2 },   // D4
    KeyC: { midi: 64, string: 1, fret: 0 },   // E4
    KeyV: { midi: 65, string: 1, fret: 1 },   // F4
    KeyB: { midi: 67, string: 1, fret: 3 },   // G4
    KeyN: { midi: 69, string: 0, fret: 0 },   // A4
    KeyA: { midi: 60, string: 2, fret: 0 },   // C4
    KeyS: { midi: 62, string: 2, fret: 2 },   // D4
    KeyD: { midi: 64, string: 1, fret: 0 },   // E4
    KeyF: { midi: 65, string: 1, fret: 1 },   // F4
    KeyG: { midi: 67, string: 1, fret: 3 },   // G4
    KeyH: { midi: 69, string: 0, fret: 0 },   // A4
    KeyJ: { midi: 71, string: 0, fret: 2 },   // B4
    KeyK: { midi: 72, string: 0, fret: 3 },   // C5
    KeyQ: { midi: 61, string: 2, fret: 1 },   // C#4
    KeyW: { midi: 63, string: 2, fret: 3 },   // D#4
    KeyE: { midi: 66, string: 1, fret: 2 },   // F#4
    KeyT: { midi: 68, string: 1, fret: 4 },   // G#4
    KeyY: { midi: 70, string: 0, fret: 1 },   // A#4
    KeyU: { midi: 74, string: 0, fret: 5 },   // D5
    KeyI: { midi: 76, string: 0, fret: 7 },   // E5
    KeyO: { midi: 77, string: 0, fret: 8 },   // F5
    KeyP: { midi: 79, string: 0, fret: 10 }   // G5
};

// Safe computer-keyboard-to-guitar mapping in Studio Guitar mode (tab order 0=E4..5=E2)
// (intentionally leaves Space, ArrowLeft/Right, KeyL, KeyR, KeyM free for transport & lane shortcuts)
const GUITAR_KEY_MAP = {
    Digit1: { midi: 40, string: 5, fret: 0 }, // Open E2 (String 6)
    Digit2: { midi: 45, string: 4, fret: 0 }, // Open A2 (String 5)
    Digit3: { midi: 50, string: 3, fret: 0 }, // Open D3 (String 4)
    Digit4: { midi: 55, string: 2, fret: 0 }, // Open G3 (String 3)
    Digit5: { midi: 59, string: 1, fret: 0 }, // Open B3 (String 2)
    Digit6: { midi: 64, string: 0, fret: 0 }, // Open E4 (String 1)
    KeyZ: { midi: 48, string: 4, fret: 3 },   // C3
    KeyX: { midi: 50, string: 3, fret: 0 },   // D3
    KeyC: { midi: 52, string: 3, fret: 2 },   // E3
    KeyV: { midi: 53, string: 3, fret: 3 },   // F3
    KeyB: { midi: 55, string: 2, fret: 0 },   // G3
    KeyN: { midi: 57, string: 2, fret: 2 },   // A3
    KeyA: { midi: 60, string: 1, fret: 1 },   // C4
    KeyS: { midi: 62, string: 1, fret: 3 },   // D4
    KeyD: { midi: 64, string: 0, fret: 0 },   // E4
    KeyF: { midi: 65, string: 0, fret: 1 },   // F4
    KeyG: { midi: 67, string: 0, fret: 3 },   // G4
    KeyH: { midi: 69, string: 0, fret: 5 },   // A4
    KeyJ: { midi: 71, string: 0, fret: 7 },   // B4
    KeyK: { midi: 72, string: 0, fret: 8 },   // C5
    KeyQ: { midi: 43, string: 5, fret: 3 },   // G2
    KeyW: { midi: 47, string: 4, fret: 2 },   // B2
    KeyE: { midi: 54, string: 3, fret: 4 },   // F#3
    KeyT: { midi: 56, string: 2, fret: 1 },   // G#3
    KeyY: { midi: 58, string: 2, fret: 3 },   // A#3
    KeyU: { midi: 66, string: 0, fret: 2 },   // F#4
    KeyI: { midi: 74, string: 0, fret: 10 },  // D5
    KeyO: { midi: 76, string: 0, fret: 12 },  // E5
    KeyP: { midi: 59, string: 1, fret: 0 }    // B3
};

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function renderStarsInlineHtml(earnedStars = 0) {
    const safeStars = Math.max(0, Math.min(3, Math.floor(Number(earnedStars) || 0)));
    let html = `<span class="stars-inline" aria-label="${safeStars} of 3 stars">`;
    for (let i = 1; i <= 3; i++) {
        html += `<span class="star-glyph${i <= safeStars ? " earned" : ""}">★</span>`;
    }
    html += `</span>`;
    return html;
}

function renderCompletionStarsSvgHtml(earnedStars = 0) {
    const safeStars = Math.max(0, Math.min(3, Math.floor(Number(earnedStars) || 0)));
    let html = "";
    for (let i = 1; i <= 3; i++) {
        const earned = i <= safeStars;
        html += `
            <svg class="comp-star-svg${earned ? " earned" : ""}" viewBox="0 0 24 24" fill="${earned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polygon points="12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.52 12 18.27 5.82 21.52 7 14.64 2 9.77 8.91 8.76 12 2.5"></polygon>
            </svg>
        `;
    }
    return html;
}

export class PianoApp {
    constructor() {
        // Restore persisted instrument preference ("piano" | "ukulele" | "guitar" | "vocal"), headless-safe
        let savedInstrument = "piano";
        let savedVocalConfig = {
            voiceType: "male",
            saMidi: VOICE_PRESETS.male?.defaultSaMidi || 49,
            tuningSystem: "just"
        };
        try {
            if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") {
                const stored = localStorage.getItem(ACTIVE_INSTRUMENT_STORAGE_KEY);
                if (stored === "ukulele" || stored === "guitar" || stored === "piano" || stored === "vocal") {
                    savedInstrument = stored;
                }
                const rawVocal = localStorage.getItem(VOCAL_SETTINGS_STORAGE_KEY);
                if (rawVocal) {
                    const parsed = JSON.parse(rawVocal);
                    if (parsed && typeof parsed === "object") {
                        const vt = parsed.voiceType === "female" ? "female" : "male";
                        const saVal = Number(parsed.saMidi ?? parsed.tonicSaMidi);
                        const tun = (parsed.tuningSystem === "12tet" || parsed.tuning === "12tet") ? "12tet" : "just";
                        savedVocalConfig = {
                            voiceType: vt,
                            saMidi: Number.isFinite(saVal) ? Math.max(43, Math.min(64, Math.round(saVal))) : (vt === "female" ? 56 : 49),
                            tuningSystem: tun
                        };
                    }
                }
            }
        } catch (_err) {}
        this.activeInstrument = savedInstrument;
        this.vocalConfig = savedVocalConfig;

        // Shared AudioContext & 4-Instrument Synthesizers (Piano + Ukulele + Steel-String Guitar + Vocal Guide)
        this.pianoSynth = new PianoSynthesizer();
        this.ukuleleSynth = new UkuleleSynthesizer(this.pianoSynth);
        this.guitarSynth = new GuitarSynthesizer(this.pianoSynth);
        this.vocalSynth = new VocalSynthesizer(this.pianoSynth);
        this.vocalSynth.setVocalConfig({
            voiceType: this.vocalConfig.voiceType,
            saMidi: this.vocalConfig.saMidi,
            tuningSystem: this.vocalConfig.tuningSystem
        });
        this.synth = this.pianoSynth;

        // 4-Instrument 60 FPS Canvas Visualizers sharing #stageCanvas
        this.canvas = document.getElementById("stageCanvas");
        this.pianoRenderer = new PianoStageRenderer(this.canvas, {
            onToggleHand: (hand) => this.toggleHandPractice(hand)
        });
        this.ukuleleRenderer = new UkuleleTabRenderer(this.canvas, {
            pixelsPerSecond: 180,
            onToggleHand: (hand) => this.toggleHandPractice(hand)
        });
        this.guitarRenderer = new GuitarTabRenderer(this.canvas, {
            pixelsPerSecond: 180,
            onToggleHand: (hand) => this.toggleHandPractice(hand)
        });
        this.vocalRenderer = new VocalPitchRenderer(this.canvas, {
            pixelsPerSecond: 170,
            voiceType: this.vocalConfig.voiceType,
            saMidi: this.vocalConfig.saMidi,
            tuning: this.vocalConfig.tuningSystem,
            onToggleHand: (hand) => this.toggleHandPractice(hand)
        });
        this.renderer = this.pianoRenderer;

        // Deduplicated canonical repertoire & custom song list + native Vocal songs + arranged caches
        this.songs = this._mergeUniqueSongs(SONG_LIBRARY, SongStorage.getLocalSongs());
        this.vocalSongs = Array.isArray(VOCAL_SONGS) ? [...VOCAL_SONGS] : [];
        this._ukuleleSongCache = new Map();
        this._guitarSongCache = new Map();
        this._vocalSongCache = new Map();
        this.currentRawSongId = null;

        // Multi-view & curriculum state
        this.currentView = "home"; // "home" | "learn" | "songs" | "studio"
        this.selectedLevelNumber = 1;
        this.selectedLevelByInstrument = { piano: 1, ukulele: 1, guitar: 1, vocal: 1 };
        this.activeCurriculumPartId = null;
        this.collapsedLessonIds = new Set();
        this._userToggledLessonIds = new Map();
        this._studioSettingsOpen = false;
        this._resumeAfterSettings = false;
        this._isFretboardLabOpen = false;
        this._fretboardLabActiveChord = null;
        this._tempoAssistVisible = false;
        this._activeTempoAssistAlert = null;
        this.songsFilter = "all"; // "all" | "completed" | "in_progress"
        this.songsSearchQuery = "";

        // Real-Song Demo audio route, vocal toggle, loading indicator & karaoke lyrics state
        this._activeOutputRouteType = "speaker";
        this._userVocalStemEnabled = true;
        this._lastLyricKey = null;
        this._lastLyricProgressStr = null;
        this._isAudioLoading = false;

        // Isolated per-instrument Gamification & Progress Managers
        this.pianoProgress = new ProgressManager({
            curriculum: PIANO_CURRICULUM
        });
        this.ukuleleProgress = new ProgressManager({
            storageKey: UKULELE_STORAGE_KEY,
            curriculum: UKULELE_CURRICULUM,
            ranks: UKULELE_RANKS,
            achievements: UKULELE_ACHIEVEMENT_DEFINITIONS,
            instrument: "ukulele"
        });
        this.guitarProgress = new ProgressManager({
            storageKey: GUITAR_STORAGE_KEY,
            curriculum: GUITAR_CURRICULUM,
            ranks: GUITAR_RANKS,
            achievements: GUITAR_ACHIEVEMENT_DEFINITIONS,
            instrument: "guitar"
        });
        this.vocalProgress = new ProgressManager({
            storageKey: VOCAL_STORAGE_KEY,
            curriculum: VOCAL_CURRICULUM,
            ranks: VOCAL_RANKS,
            achievements: VOCAL_ACHIEVEMENT_DEFINITIONS,
            instrument: "vocal"
        });
        this.progress = this.pianoProgress;

        // Optional Per-Session Feedback Manager (POST /api/feedback + localStorage fallback)
        this._sessionFeedbackModalOpen = false;
        this._lastCompletedSummary = null;
        this._resultsFeedbackState = { rating: null, tags: new Set(), entryId: null };
        this._modalFeedbackState = { rating: null, tags: new Set(), entryId: null };
        this.feedbackManager = new SessionFeedbackManager({
            onChange: () => {
                if (this.currentView === "learn") {
                    this.renderLearnView();
                }
                if (this._sessionFeedbackModalOpen) {
                    this._renderRecentFeedbackList();
                }
                this._updateFeedbackDockButtonUI();
            }
        });

        // Initialize selected levels per instrument from Continue Learning
        for (const [instKey, progMgr] of [
            ["piano", this.pianoProgress],
            ["ukulele", this.ukuleleProgress],
            ["guitar", this.guitarProgress],
            ["vocal", this.vocalProgress]
        ]) {
            const cont = progMgr.getContinueLearning();
            if (cont && cont.level) {
                const lvNum = typeof cont.level === "object"
                    ? cont.level.level
                    : Number(cont.level);
                if (lvNum >= 1 && lvNum <= 9) {
                    this.selectedLevelByInstrument[instKey] = lvNum;
                }
            }
        }
        this.selectedLevelNumber = this.selectedLevelByInstrument[this.activeInstrument] || 1;

        // Setup bottom interactive instruments: 61-Key Piano, 4-String Ukulele, 6-String Guitar & 25-Pad Vocal Swara Board
        this.keyboardContainer = document.getElementById("pianoKeyboard");
        this.pianoKeyboard = new PianoKeyboard(this.keyboardContainer, {
            startMidi: 36,
            endMidi: 96,
            onKeyPress: (midi) => {
                this.pianoSynth.init();
                Promise.resolve(this.pianoSynth.resume()).catch(() => {});
                this.pianoSynth.playNote(midi, 0.5);
                this.game.handleUserInputNote(midi, true, { source: "ui" });
            }
        });
        this.ukuleleFretboardEl = document.getElementById("ukuleleFretboard");
        this.ukuleleFretboard = new UkuleleFretboard(this.ukuleleFretboardEl, {
            onNotePlay: (midi, info) => {
                this.ukuleleSynth.init();
                Promise.resolve(this.ukuleleSynth.resume()).catch(() => {});
                this.ukuleleSynth.playNote(midi, 0.55, 0.85, info);
                // In Interactive Fretboard Lab, audition via synth ONLY — never pollute song scoring!
                if (this._isFretboardLabOpen) return;
                this.game.handleUserInputNote(midi, true, info ? {
                    string: info.string,
                    fret: info.fret,
                    explicitPosition: true,
                    source: "ui"
                } : { source: "ui" });
            }
        });
        this.guitarFretboardEl = document.getElementById("guitarFretboard");
        this.guitarFretboard = new GuitarFretboard(this.guitarFretboardEl, {
            onNotePlay: (midi, info) => {
                this.guitarSynth.init();
                Promise.resolve(this.guitarSynth.resume()).catch(() => {});
                this.guitarSynth.playNote(midi, 0.72, 0.85, info);
                // In Interactive Fretboard Lab, audition via synth ONLY — never pollute song scoring!
                if (this._isFretboardLabOpen) return;
                this.game.handleUserInputNote(midi, true, info ? {
                    string: info.string,
                    fret: info.fret,
                    explicitPosition: true,
                    source: "ui"
                } : { source: "ui" });
            }
        });
        this.vocalSwaraBoardEl = document.getElementById("vocalSwaraBoard");
        this.vocalSwaraBoard = new VocalSwaraBoard(this.vocalSwaraBoardEl, {
            voiceType: this.vocalConfig.voiceType,
            saMidi: this.vocalConfig.saMidi,
            tuning: this.vocalConfig.tuningSystem,
            onNotePlay: (midi, info) => {
                this.vocalSynth.init();
                Promise.resolve(this.vocalSynth.resume()).catch(() => {});
                this.vocalSynth.playNote(midi, 0.72, 0.85, info || null);
                this.game.handleUserInputNote(midi, true, info ? { ...info, source: "ui" } : { source: "ui" });
            }
        });
        this.keyboard = this.pianoKeyboard;

        // Automatic last-completed-session audio & telemetry recorder (per lesson/song)
        this.sessionRecorder = new PracticeSessionRecorder();

        // Setup Game Engine (with stereo headphone backing + end-of-piece completion callback)
        this.game = new GameEngine(this.renderer, this.keyboard, this.synth, {
            vocalConfig: {
                voiceType: this.vocalConfig.voiceType,
                saMidi: this.vocalConfig.saMidi,
                tuning: this.vocalConfig.tuningSystem
            },
            onTimeUpdate: (current, total) => this.updateTimelineUI(current, total),
            onHandChange: (hands) => this.updateHandToggleUI(hands),
            onSongComplete: (summary) => this.handleSongComplete(summary),
            onPlayStateChange: (isPlaying, currentTime) => this._handleSessionPlayState(isPlaying, currentTime),
            onLoadingStateChange: (isLoading, label) => this.updatePlayLoadingUI(isLoading, label),
            onEvaluatorEvent: (evt) => this.sessionRecorder.recordEvaluatorEvent(evt),
            onLyricChange: (lyricState) => this.updateStudioLyricsUI(lyricState),
            onBackingStateChange: (backingState) => this.updateSpeakerSafePillUI(backingState),
            onTimingDrift: (alert) => this.showTimingDriftToast(alert),
            onTimingDriftClear: (reason) => this.hideTimingDriftToast({ reason, fromMonitor: true }),
            onTempoAssistAlert: (payload) => this.showTempoAssistToast(payload),
            onTempoAssistClear: (opts) => this.hideTempoAssistToast({
                reason: typeof opts === "string" ? opts : (opts?.reason || "monitor_clear"),
                fromMonitor: true
            }),
            onSeek: (timeSec, opts) => {
                if (typeof this.closeChordHelpPopover === "function") {
                    this.closeChordHelpPopover();
                }
                this._lastLyricKey = null;
                this._lastLyricProgressStr = null;
                this._syncLyricsForTime(timeSec);
                if (opts && opts.isRestart) {
                    this._prepareSessionRecorder();
                } else {
                    this.sessionRecorder.markSeek(timeSec);
                }
            }
        });
        if (this.game) {
            this.game.onTempoAssistAlert = (payload) => this.showTempoAssistToast(payload);
            this.game.onTempoAssistClear = (opts) => this.hideTempoAssistToast({
                reason: typeof opts === "string" ? opts : (opts?.reason || "monitor_clear"),
                fromMonitor: true
            });
        }

        // Setup Microphone Listener (Calibrated 61-Key Piano, G-C-E-A Ukulele & Hindustani Vocal Detectors)
        this.mic = new PianoMicrophone(this.pianoSynth.ctx, {
            voiceType: this.vocalConfig.voiceType,
            tonicSaMidi: this.vocalConfig.saMidi,
            tuningSystem: this.vocalConfig.tuningSystem,
            onVolume: (vol) => this.updateVuMeter(vol),
            onPitch: (pitchResult) => this.handleDetectedPitch(pitchResult),
            onAudioFrame: (frame, info) => {
                if (this.sessionRecorder && this.sessionRecorder.isRecording) {
                    this.sessionRecorder.pushAudioFrame(frame, info, {
                        currentTime: this.game ? this.game.currentTime : 0,
                        isWaiting: Boolean(this.game && this.game.isWaiting)
                    });
                }
            },
            onStatusChange: (status) => this.updateMicStatusUI(status),
            onAudioDevicesChanged: (info) => this.handleAudioRouteChange(info),
            onError: (err) => this.showToast("Microphone access error: " + err.message, "error"),
            getExpectedMidis: () => this.game.getExpectedMidisAtPlayhead(),
            getExpectedTargetFreq: () => {
                if (!this.game || typeof this.game.getExpectedVocalTargetsAtPlayhead !== "function") return null;
                const targets = this.game.getExpectedVocalTargetsAtPlayhead();
                return targets && Number.isFinite(targets.expectedTargetHz) ? targets.expectedTargetHz : null;
            }
        });

        // Setup Acoustic Sound Collection & Calibration Trainer (Piano, Ukulele & Vocal datasets)
        this.trainer = new SoundCollectionTrainer(this.synth, this.keyboard, this.mic, {
            vocalConfig: { ...this.vocalConfig },
            onOpenChange: (isOpen) => {
                this._syncNativeKeepScreenOn(isOpen || this._shouldKeepScreenOn());
            },
            onProgressUpdate: (done, total) => {
                const text = `${done}/${total}`;
                const badge = document.getElementById("trainerProgressBadge");
                if (badge) badge.textContent = text;
                const homeBadge = document.getElementById("homeTrainerBadge");
                if (homeBadge) homeBadge.textContent = text;
            },
            onProfileUpdated: (profile, inst) => {
                const targetInst = inst || this.activeInstrument;
                if (this.mic && typeof this.mic.reloadCalibrationProfile === "function") {
                    this.mic.reloadCalibrationProfile(profile, targetInst);
                }
                if (targetInst === "guitar" && this.guitarTuner?.engine && typeof this.guitarTuner.engine.reloadProfile === "function") {
                    this.guitarTuner.engine.reloadProfile(profile);
                }
                if (targetInst === "vocal" && profile && profile.voiceProfile) {
                    const vp = profile.voiceProfile;
                    const recVoice = vp.detectedVoiceType || vp.voiceType;
                    const recSa = Number(vp.recommendedTonicMidi ?? vp.recommendedSaMidi);
                    const patch = {};
                    if (recVoice === "male" || recVoice === "female") patch.voiceType = recVoice;
                    if (Number.isFinite(recSa) && recSa >= 43 && recSa <= 64) patch.saMidi = Math.round(recSa);
                    if (Object.keys(patch).length > 0) {
                        this.setVocalConfig(patch, { skipToast: true });
                    }
                }
            }
        });

        // Setup Interactive Ukulele Tuner Modal (High-G, Low-G, D-Tuning, Baritone, Open C & Chromatic)
        this.ukuleleTuner = new UkuleleTunerModal(this.ukuleleSynth, this.mic, {
            onOpenChange: (isOpen) => {
                this._syncNativeKeepScreenOn(isOpen || this._shouldKeepScreenOn());
                if (!isOpen) {
                    this._syncUkuleleTunerBadges();
                }
            },
            onSensitivityChange: (level) => {
                if (this.dom && this.dom.micSensSlider) {
                    this.dom.micSensSlider.value = String(Math.round(level * 100));
                }
            }
        });

        // Setup Interactive Acoustic Guitar Tuner Modal (Standard, Drop D, Eb, DADGAD, Open G, Open D & Chromatic)
        this.guitarTuner = new GuitarTunerModal(this.guitarSynth, this.mic, {
            onOpenChange: (isOpen) => {
                this._syncNativeKeepScreenOn(isOpen || this._shouldKeepScreenOn());
                if (!isOpen) {
                    this._syncGuitarTunerBadges();
                }
            },
            onSensitivityChange: (level) => {
                if (this.dom && this.dom.micSensSlider) {
                    this.dom.micSensSlider.value = String(Math.round(level * 100));
                }
            }
        });

        // Setup Audio & Bluetooth Latency Store + Interactive Sync Modal
        this.latencyStore = new AudioLatencyStore();
        const savedLatencyProfile = this.latencyStore.getActiveProfile();
        if (this.game && typeof this.game.setLatencyCalibration === "function") {
            this.game.setLatencyCalibration(savedLatencyProfile);
        }
        if (this.mic) {
            this.mic.onAudioDevicesChanged = (info) => this.handleAudioRouteChange(info);
        }
        this.audioSyncModal = new AudioSyncModal({
            store: this.latencyStore,
            mic: this.mic,
            game: this.game,
            synth: this.pianoSynth,
            onProfileApplied: (profile, diag) => {
                this._updateAudioSyncDockUI(profile, diag);
                this.hideTimingDriftToast({ reason: "calibration" });
            },
            onOpenChange: (isOpen) => {
                this._syncNativeKeepScreenOn(isOpen || this._shouldKeepScreenOn());
                if (!isOpen) {
                    this._updateAudioSyncDockUI();
                }
            },
            onToast: (msg, tone) => this.showToast(msg, tone)
        });

        // Setup MIDI Manager
        this._connectedMidiDevices = [];
        this.midi = new MidiInputManager({
            onNoteOn: (midi, vel) => {
                this.updateTunerUI(midi, 0, Math.round(vel * 100));
                this.game.handleUserInputNote(midi, true, { source: "midi" });
            },
            onNoteOff: (midi) => {
                const inPreRoll = Boolean(
                    this.game?.evaluator &&
                    typeof this.game.evaluator.isInLeadIn === "function" &&
                    this.game.evaluator.isInLeadIn(this.game.currentTime)
                );
                if (this.game && this.game.isPlaying && !inPreRoll && typeof this.game.handleUserInputNote === "function") {
                    this.game.handleUserInputNote(midi, false, { source: "midi" });
                }
                if (this.keyboard && typeof this.keyboard.releaseKey === "function") {
                    this.keyboard.releaseKey(midi);
                }
                if (this.pianoKeyboard && this.pianoKeyboard !== this.keyboard && typeof this.pianoKeyboard.releaseKey === "function") {
                    this.pianoKeyboard.releaseKey(midi);
                }
            },
            onDeviceChange: (devices) => {
                this.updateMidiDeviceUI(devices);
            }
        });
        this.midi.init();

        // Staged parsed files waiting for import
        this.stagedMidiSong = null;
        this.stagedMxmlSong = null;
        this.stagedSheetDataUrl = null;

        // Paused Interactive Chord How-To Popover state (Ukulele & Acoustic Guitar strum bricks)
        this._chordHelpState = {
            visible: false,
            pinned: false,
            brick: null,
            guide: null,
            hoverTimer: null,
            hideTimer: null,
            auditionTimer: null,
            pointerOverPopover: false,
            lastHoveredBrickId: null,
            lastPointerType: "mouse"
        };

        // Interactive Finger Color Guide Popover state (Piano / Ukulele / Acoustic Guitar)
        this._fingerLegendOpen = false;

        // New Chord Unlocked Modal state (Piano / Ukulele / Acoustic Guitar)
        this._chordUnlockState = {
            open: false,
            instrument: "piano",
            chordSymbol: null,
            levelNum: null,
            lessonOrder: null,
            autoTriggered: false,
            info: null,
            guide: null,
            auditionTimer: null
        };

        // UI DOM references (100% consistent with index.html across Piano, Ukulele, Guitar & Vocal)
        this.dom = {
            // Top Navigation, Instrument Switcher & Views
            btnBrandHome: document.getElementById("btnBrandHome"),
            brandInstrumentLabel: document.getElementById("brandInstrumentLabel"),
            brandStageBadge: document.getElementById("brandStageBadge"),
            instrumentSwitcher: document.getElementById("instrumentSwitcher"),
            btnInstrumentPiano: document.getElementById("btnInstrumentPiano"),
            btnInstrumentUkulele: document.getElementById("btnInstrumentUkulele"),
            btnInstrumentGuitar: document.getElementById("btnInstrumentGuitar"),
            btnInstrumentVocal: document.getElementById("btnInstrumentVocal"),
            navBtnHome: document.getElementById("navBtnHome"),
            navBtnLearn: document.getElementById("navBtnLearn"),
            navBtnSongs: document.getElementById("navBtnSongs"),
            navBtnStudio: document.getElementById("navBtnStudio"),
            viewHome: document.getElementById("viewHome"),
            viewLearn: document.getElementById("viewLearn"),
            viewSongs: document.getElementById("viewSongs"),
            viewStudio: document.getElementById("viewStudio"),
            studioHeaderControls: document.getElementById("studioHeaderControls"),
            studioVocalSaPill: document.getElementById("studioVocalSaPill"),
            studioVocalSaPillText: document.getElementById("studioVocalSaPillText"),
            btnOpenStudioSettings: document.getElementById("btnOpenStudioSettings"),
            studioSettingsWarnDot: document.getElementById("studioSettingsWarnDot"),
            studioSettingsSyncBadge: document.getElementById("studioSettingsSyncBadge"),
            studioSettingsModal: document.getElementById("studioSettingsModal"),
            studioSettingsPausedPill: document.getElementById("studioSettingsPausedPill"),
            btnCloseStudioSettings: document.getElementById("btnCloseStudioSettings"),
            btnStudioSettingsDone: document.getElementById("btnStudioSettingsDone"),
            studioSettingsFooterHint: document.getElementById("studioSettingsFooterHint"),
            settingsVocalStemRow: document.getElementById("settingsVocalStemRow"),
            settingsVocalRouteText: document.getElementById("settingsVocalRouteText"),
            btnSettingsVocalToggle: document.getElementById("btnSettingsVocalToggle"),
            settingsVocalToggleBadge: document.getElementById("settingsVocalToggleBadge"),
            btnOpenFretboardLab: document.getElementById("btnOpenFretboardLab"),
            handSwitchGroup: document.getElementById("handSwitchGroup"),
            shortcutHandItem: document.getElementById("shortcutHandItem"),
            vocalControlWrap: document.getElementById("vocalControlWrap"),
            btnVoiceMale: document.getElementById("btnVoiceMale"),
            btnVoiceFemale: document.getElementById("btnVoiceFemale"),
            vocalSaSelect: document.getElementById("vocalSaSelect"),
            btnVocalTuningToggle: document.getElementById("btnVocalTuningToggle"),
            studioRightHints: document.getElementById("studioRightHints"),
            fingerLegendPill: document.getElementById("fingerLegendPill"),
            vocalLegendPill: document.getElementById("vocalLegendPill"),
            fingerChip0: document.getElementById("fingerChip0"),
            shortcutsHandsLabel: document.getElementById("shortcutsHandsLabel"),
            guitarFretboard: this.guitarFretboardEl,
            vocalSwaraBoard: this.vocalSwaraBoardEl,

            // Studio Curriculum Breadcrumb & Mutually Exclusive Piece Controls
            studioCurriculumBar: document.getElementById("studioCurriculumBar"),
            btnBackToLearn: document.getElementById("btnBackToLearn"),
            studioContextLabel: document.getElementById("studioContextLabel"),
            studioDemoPartSwitcher: document.getElementById("studioDemoPartSwitcher"),
            btnStudioChordGuide: document.getElementById("btnStudioChordGuide"),
            studioChordGuideLabel: document.getElementById("studioChordGuideLabel"),
            btnStudioNextPart: document.getElementById("btnStudioNextPart"),
            btnStudioFreeMode: document.getElementById("btnStudioFreeMode"),
            studioSongSelectWrap: document.getElementById("studioSongSelectWrap"),
            studioStrumPatternPill: document.getElementById("studioStrumPatternPill"),
            studioStrumPatternName: document.getElementById("studioStrumPatternName"),
            studioStrumPatternNotation: document.getElementById("studioStrumPatternNotation"),
            studioMidiBadge: document.getElementById("studioMidiBadge"),
            studioMidiDeviceName: document.getElementById("studioMidiDeviceName"),
            studioSpeakerSafePill: document.getElementById("studioSpeakerSafePill"),
            studioSpeakerSafeText: document.getElementById("studioSpeakerSafeText"),
            btnStudioVocalToggle: document.getElementById("btnStudioVocalToggle"),
            studioVocalToggleBadge: document.getElementById("studioVocalToggleBadge"),
            studioLyricsBar: document.getElementById("studioLyricsBar"),
            studioLyricsCurrent: document.getElementById("studioLyricsCurrent"),
            studioLyricsTranslation: document.getElementById("studioLyricsTranslation"),
            studioLyricsNext: document.getElementById("studioLyricsNext"),

            // Non-Pausing Earbud / Audio Latency Drift Corner Suggestion Popup
            timingDriftToast: document.getElementById("timingDriftToast"),
            timingDriftTitle: document.getElementById("timingDriftTitle"),
            timingDriftOffsetBadge: document.getElementById("timingDriftOffsetBadge"),
            timingDriftDetail: document.getElementById("timingDriftDetail"),
            btnTimingDriftSync: document.getElementById("btnTimingDriftSync"),
            btnTimingDriftDismiss: document.getElementById("btnTimingDriftDismiss"),

            // Calm Conservatory Slow-Down Tempo Suggestion Corner Popup (Flow Mode)
            tempoAssistToast: document.getElementById("tempoAssistToast"),
            tempoAssistTitle: document.getElementById("tempoAssistTitle"),
            tempoAssistBpmBadge: document.getElementById("tempoAssistBpmBadge"),
            tempoAssistDetail: document.getElementById("tempoAssistDetail"),
            btnTempoAssistDecrease: document.getElementById("btnTempoAssistDecrease"),
            btnTempoAssistKeep: document.getElementById("btnTempoAssistKeep"),
            btnTempoAssistSuppress: document.getElementById("btnTempoAssistSuppress"),

            // Dedicated Interactive Fretboard Lab Header Controls
            fretboardLabHeader: document.getElementById("fretboardLabHeader"),
            fretboardLabTitle: document.getElementById("fretboardLabTitle"),
            fretboardLabTuningBadge: document.getElementById("fretboardLabTuningBadge"),
            fretboardLabChordChips: document.getElementById("fretboardLabChordChips"),
            btnFretboardLabStrum: document.getElementById("btnFretboardLabStrum"),
            btnCloseFretboardLab: document.getElementById("btnCloseFretboardLab"),

            // Header Gamification Pill
            headerGamificationPill: document.getElementById("headerGamificationPill"),
            headerStreakCount: document.getElementById("headerStreakCount"),
            headerRankBadge: document.getElementById("headerRankBadge"),
            headerXpCount: document.getElementById("headerXpCount"),
            headerXpFill: document.getElementById("headerXpFill"),

            // Home View Elements
            homeConservatoryEyebrow: document.getElementById("homeConservatoryEyebrow"),
            homeRankTitle: document.getElementById("homeRankTitle"),
            homeXpLabel: document.getElementById("homeXpLabel"),
            homeXpBarFill: document.getElementById("homeXpBarFill"),
            homeStreakValue: document.getElementById("homeStreakValue"),
            homeCurriculumPct: document.getElementById("homeCurriculumPct"),
            homeCurriculumSub: document.getElementById("homeCurriculumSub"),
            homeTotalStars: document.getElementById("homeTotalStars"),
            btnContinueLesson: document.getElementById("btnContinueLesson"),
            continueLessonMeta: document.getElementById("continueLessonMeta"),
            heroCardLearn: document.getElementById("heroCardLearn"),
            homeLearnDesc: document.getElementById("homeLearnDesc"),
            homeLearnBarFill: document.getElementById("homeLearnBarFill"),
            homeLearnStats: document.getElementById("homeLearnStats"),
            heroCardSongs: document.getElementById("heroCardSongs"),
            homeSongsDesc: document.getElementById("homeSongsDesc"),
            homeSongsBarFill: document.getElementById("homeSongsBarFill"),
            homeSongsStats: document.getElementById("homeSongsStats"),
            btnHomeOpenStudio: document.getElementById("btnHomeOpenStudio"),
            btnHomeOpenImport: document.getElementById("btnHomeOpenImport"),
            btnHomeOpenTuner: document.getElementById("btnHomeOpenTuner"),
            homeTunerLabel: document.getElementById("homeTunerLabel"),
            homeTunerBadge: document.getElementById("homeTunerBadge"),
            btnHomeOpenFretboard: document.getElementById("btnHomeOpenFretboard"),
            btnHomeOpenTrainer: document.getElementById("btnHomeOpenTrainer"),
            homeTrainerLabel: document.getElementById("homeTrainerLabel"),
            homeTrainerBadge: document.getElementById("homeTrainerBadge"),
            homeAchievementsRow: document.getElementById("homeAchievementsRow"),

            // Learn View Elements
            learnEyebrow: document.getElementById("learnEyebrow"),
            learnTitle: document.getElementById("learnTitle"),
            learnSubtitle: document.getElementById("learnSubtitle"),
            learnOverallSummary: document.getElementById("learnOverallSummary"),
            btnLearnOpenTuner: document.getElementById("btnLearnOpenTuner"),
            btnLearnContinue: document.getElementById("btnLearnContinue"),
            levelTabsRail: document.getElementById("levelTabsRail"),
            selectedLevelNumberBadge: document.getElementById("selectedLevelNumberBadge"),
            selectedLevelTitle: document.getElementById("selectedLevelTitle"),
            selectedLevelSubtitle: document.getElementById("selectedLevelSubtitle"),
            selectedLevelTags: document.getElementById("selectedLevelTags"),
            selectedLevelStats: document.getElementById("selectedLevelStats"),
            selectedLevelProgressFill: document.getElementById("selectedLevelProgressFill"),
            lessonsListContainer: document.getElementById("lessonsListContainer"),

            // Songs View Elements
            songsEyebrow: document.getElementById("songsEyebrow"),
            songsSubtitle: document.getElementById("songsSubtitle"),
            songsOverallSummary: document.getElementById("songsOverallSummary"),
            btnSongsImport: document.getElementById("btnSongsImport"),
            songsFilterAll: document.getElementById("songsFilterAll"),
            songsFilterCompleted: document.getElementById("songsFilterCompleted"),
            songsFilterInProgress: document.getElementById("songsFilterInProgress"),
            songsSearchInput: document.getElementById("songsSearchInput"),
            songsGridContainer: document.getElementById("songsGridContainer"),

            // Studio Controls
            songSelect: document.getElementById("songSelect"),
            btnPlayPause: document.getElementById("btnPlayPause"),
            playIcon: document.getElementById("playIcon"),
            btnRestart: document.getElementById("btnRestart"),
            btnModeFlow: document.getElementById("btnModeFlow"),
            btnModeWait: document.getElementById("btnModeWait"),
            btnHandLeft: document.getElementById("btnHandLeft"),
            btnHandRight: document.getElementById("btnHandRight"),
            handLeftLabel: document.getElementById("handLeftLabel"),
            handRightLabel: document.getElementById("handRightLabel"),
            handLeftBadge: document.getElementById("handLeftBadge"),
            handRightBadge: document.getElementById("handRightBadge"),
            timelineSlider: document.getElementById("timelineSlider"),
            timeCurrent: document.getElementById("timeCurrent"),
            timeTotal: document.getElementById("timeTotal"),
            tempoSlider: document.getElementById("tempoSlider"),
            tempoReadout: document.getElementById("tempoReadout"),
            btnTempoDown: document.getElementById("btnTempoDown"),
            btnTempoUp: document.getElementById("btnTempoUp"),
            presetPills: document.querySelectorAll(".preset-pills .btn-pill"),
            btnMetronome: document.getElementById("btnMetronome"),
            btnOpenAudioSync: document.getElementById("btnOpenAudioSync"),
            audioSyncDot: document.getElementById("audioSyncDot"),
            audioSyncBadge: document.getElementById("audioSyncBadge"),
            audioSyncModal: document.getElementById("audioSyncModal"),
            btnOpenFeedback: document.getElementById("btnOpenFeedback"),
            btnPlayAlongToggle: document.getElementById("btnPlayAlongToggle"),
            playAlongBadge: document.getElementById("playAlongBadge"),
            btnBackingToggle: document.getElementById("btnBackingToggle"),
            backingBadge: document.getElementById("backingBadge"),
            backingVolumeSlider: document.getElementById("backingVolumeSlider"),
            volumeSlider: document.getElementById("volumeSlider"),
            btnMicToggle: document.getElementById("btnMicToggle"),
            micStatusText: document.getElementById("micStatusText"),
            tunerDisplay: document.getElementById("tunerDisplay"),
            tunerNote: document.getElementById("tunerNote"),
            vuBar: document.getElementById("vuBar"),
            tunerCents: document.getElementById("tunerCents"),
            micSensSlider: document.getElementById("micSensSlider"),

            // Completion Modal Elements
            completionModal: document.getElementById("completionModal"),
            btnCloseCompletion: document.getElementById("btnCloseCompletion"),
            compEyebrow: document.getElementById("compEyebrow"),
            compPieceTitle: document.getElementById("compPieceTitle"),
            compStarsRow: document.getElementById("compStarsRow"),
            compUnlockBanner: document.getElementById("compUnlockBanner"),
            compAccuracyVal: document.getElementById("compAccuracyVal"),
            compXpVal: document.getElementById("compXpVal"),
            compTimingVal: document.getElementById("compTimingVal"),
            compScoreVal: document.getElementById("compScoreVal"),
            compRankLabel: document.getElementById("compRankLabel"),
            compRankXpText: document.getElementById("compRankXpText"),
            compRankBarFill: document.getElementById("compRankBarFill"),
            compRecordingNote: document.getElementById("compRecordingNote"),
            resultsFeedbackCard: document.getElementById("resultsFeedbackCard"),
            resultsFeedbackStatus: document.getElementById("resultsFeedbackStatus"),
            resultsFeedbackStars: document.getElementById("resultsFeedbackStars"),
            resultsFeedbackTags: document.getElementById("resultsFeedbackTags"),
            resultsFeedbackComment: document.getElementById("resultsFeedbackComment"),
            btnSaveResultsFeedback: document.getElementById("btnSaveResultsFeedback"),
            btnCompBack: document.getElementById("btnCompBack"),
            btnCompReplay: document.getElementById("btnCompReplay"),
            btnCompNextPart: document.getElementById("btnCompNextPart"),

            // Anytime Mid-Session Feedback Modal Elements
            sessionFeedbackModal: document.getElementById("sessionFeedbackModal"),
            btnCloseSessionFeedback: document.getElementById("btnCloseSessionFeedback"),
            feedbackModalContext: document.getElementById("feedbackModalContext"),
            modalFeedbackStars: document.getElementById("modalFeedbackStars"),
            modalFeedbackTags: document.getElementById("modalFeedbackTags"),
            modalFeedbackComment: document.getElementById("modalFeedbackComment"),
            modalFeedbackStatus: document.getElementById("modalFeedbackStatus"),
            btnSaveModalFeedback: document.getElementById("btnSaveModalFeedback"),
            feedbackRecentSummary: document.getElementById("feedbackRecentSummary"),
            feedbackRecentList: document.getElementById("feedbackRecentList"),
            btnExportFeedbackJson: document.getElementById("btnExportFeedbackJson"),

            // Import Modal & Tuner Elements
            btnOpenImport: document.getElementById("btnOpenImport"),
            btnOpenUkuleleTuner: document.getElementById("btnOpenUkuleleTuner"),
            studioTunerBadge: document.getElementById("studioTunerBadge"),
            btnOpenGuitarTuner: document.getElementById("btnOpenGuitarTuner"),
            studioGuitarTunerBadge: document.getElementById("studioGuitarTunerBadge"),
            btnOpenTrainer: document.getElementById("btnOpenTrainer"),
            importModal: document.getElementById("importModal"),
            btnCloseModal: document.getElementById("btnCloseModal"),
            tabBtns: document.querySelectorAll(".tab-btn"),
            tabPanes: document.querySelectorAll(".tab-pane"),
            modalStatus: document.getElementById("modalStatus"),
            modalStatusText: document.getElementById("modalStatusText"),

            // Sheet Tab
            sheetDropzone: document.getElementById("sheetDropzone"),
            sheetFileInput: document.getElementById("sheetFileInput"),
            sheetPreviewContainer: document.getElementById("sheetPreviewContainer"),
            sheetImagePreview: document.getElementById("sheetImagePreview"),
            sheetFileInfo: document.getElementById("sheetFileInfo"),
            btnRemoveSheet: document.getElementById("btnRemoveSheet"),
            geminiApiKeyInput: document.getElementById("geminiApiKeyInput"),
            btnSaveApiKey: document.getElementById("btnSaveApiKey"),
            btnTranscribeSheet: document.getElementById("btnTranscribeSheet"),

            // MIDI Tab
            midiDropzone: document.getElementById("midiDropzone"),
            midiFileInput: document.getElementById("midiFileInput"),
            midiInfoBox: document.getElementById("midiInfoBox"),
            midiSongTitle: document.getElementById("midiSongTitle"),
            midiNoteCount: document.getElementById("midiNoteCount"),
            midiBpm: document.getElementById("midiBpm"),
            btnImportMidi: document.getElementById("btnImportMidi"),

            // MusicXML Tab
            mxmlDropzone: document.getElementById("mxmlDropzone"),
            mxmlFileInput: document.getElementById("mxmlFileInput"),
            mxmlInfoBox: document.getElementById("mxmlInfoBox"),
            mxmlSongTitle: document.getElementById("mxmlSongTitle"),
            mxmlNoteCount: document.getElementById("mxmlNoteCount"),
            mxmlBpm: document.getElementById("mxmlBpm"),
            btnImportMxml: document.getElementById("btnImportMxml"),

            // Composer Tab
            compTitle: document.getElementById("compTitle"),
            compBpm: document.getElementById("compBpm"),
            compTextarea: document.getElementById("compTextarea"),
            btnBuildFromComposer: document.getElementById("btnBuildFromComposer"),

            // Paused Chord How-To Popover Elements
            chordHelpPopover: document.getElementById("chordHelpPopover"),
            chordHelpSymbol: document.getElementById("chordHelpSymbol"),
            chordHelpQuality: document.getElementById("chordHelpQuality"),
            chordHelpStrumPill: document.getElementById("chordHelpStrumPill"),
            chordHelpPinBadge: document.getElementById("chordHelpPinBadge"),
            btnCloseChordHelp: document.getElementById("btnCloseChordHelp"),
            chordHelpPatternRow: document.getElementById("chordHelpPatternRow"),
            chordHelpPatternName: document.getElementById("chordHelpPatternName"),
            chordHelpPatternNotation: document.getElementById("chordHelpPatternNotation"),
            chordHelpDiagramWrap: document.getElementById("chordHelpDiagramWrap"),
            chordHelpSweepText: document.getElementById("chordHelpSweepText"),
            chordHelpFingerSteps: document.getElementById("chordHelpFingerSteps"),
            chordHelpStringsSummary: document.getElementById("chordHelpStringsSummary"),
            chordHelpTip: document.getElementById("chordHelpTip"),
            btnAuditionChordStrum: document.getElementById("btnAuditionChordStrum"),
            chordHelpAuditionLabel: document.getElementById("chordHelpAuditionLabel"),
            btnChordHelpExploreFretboard: document.getElementById("btnChordHelpExploreFretboard"),
            chordHelpFooterHint: document.getElementById("chordHelpFooterHint"),

            // Interactive Finger Color Guide Popover Elements
            fingerLegendPopover: document.getElementById("fingerLegendPopover"),
            fingerLegendTitle: document.getElementById("fingerLegendTitle"),
            fingerLegendSubtitle: document.getElementById("fingerLegendSubtitle"),
            btnCloseFingerLegend: document.getElementById("btnCloseFingerLegend"),
            fingerLegendList: document.getElementById("fingerLegendList"),
            fingerLegendFooterNote: document.getElementById("fingerLegendFooterNote"),

            // New Chord Unlocked Modal Elements (Piano / Ukulele / Guitar)
            chordUnlockModal: document.getElementById("chordUnlockModal"),
            chordUnlockLevelBadge: document.getElementById("chordUnlockLevelBadge"),
            chordUnlockDifficultyBadge: document.getElementById("chordUnlockDifficultyBadge"),
            chordUnlockTitle: document.getElementById("chordUnlockTitle"),
            chordUnlockSymbol: document.getElementById("chordUnlockSymbol"),
            chordUnlockDisplayName: document.getElementById("chordUnlockDisplayName"),
            btnCloseChordUnlock: document.getElementById("btnCloseChordUnlock"),
            chordUnlockDiagramWrap: document.getElementById("chordUnlockDiagramWrap"),
            chordUnlockDiagramHint: document.getElementById("chordUnlockDiagramHint"),
            btnChordUnlockHear: document.getElementById("btnChordUnlockHear"),
            chordUnlockHearLabel: document.getElementById("chordUnlockHearLabel"),
            chordUnlockFingerSteps: document.getElementById("chordUnlockFingerSteps"),
            chordUnlockAnchorTip: document.getElementById("chordUnlockAnchorTip"),
            chordUnlockTheoryHeadline: document.getElementById("chordUnlockTheoryHeadline"),
            chordUnlockFormulaStrip: document.getElementById("chordUnlockFormulaStrip"),
            chordUnlockNotesRow: document.getElementById("chordUnlockNotesRow"),
            chordUnlockTheoryBody: document.getElementById("chordUnlockTheoryBody"),
            chordUnlockFooterNote: document.getElementById("chordUnlockFooterNote"),
            btnChordUnlockContinue: document.getElementById("btnChordUnlockContinue"),
            toastContainer: document.getElementById("appToastContainer")
        };

        if (typeof window !== "undefined") {
            window.showAppToast = (msg, tone) => this.showToast(msg, tone);
            window.__learnMusicHandleBack = () => this.handleNativeBack();
            window.__learnMusicOnAppPause = () => this.handleAppPause();
            window.__learnMusicOnAppResume = () => this.handleAppResume();
            window.__learnMusicOnAudioRouteChange = (routeInfo) => this.handleAudioRouteChange(routeInfo);
        }

        this.init();
    }

    _mergeUniqueSongs(...lists) {
        const byId = new Map();
        for (const list of lists) {
            if (!Array.isArray(list)) continue;
            for (const song of list) {
                if (!song || !song.id) continue;
                byId.set(song.id, song);
            }
        }
        return Array.from(byId.values());
    }

    async init() {
        this._populateVocalSaSelect();
        this._syncVocalControlsUI();
        this.updateMidiDeviceUI(this._connectedMidiDevices);
        this.populateSongSelector();
        this.bindEvents();
        this.bindChordHelpEvents();
        this.bindChordUnlockEvents();
        this.bindFingerLegendEvents();
        this.bindNavigationAndCatalogEvents();
        this.bindSessionFeedbackEvents();
        this.bindKeyboardShortcuts();
        this.bindImportModalEvents();

        // Restore saved Gemini API key if present
        try {
            const savedApiKey = typeof localStorage !== "undefined"
                ? localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY)
                : null;
            if (savedApiKey && this.dom.geminiApiKeyInput) {
                this.dom.geminiApiKeyInput.value = savedApiKey;
            }
        } catch (_err) {}

        // Apply initial instrument context ("piano" | "ukulele" | "vocal") before rendering views
        this.setInstrument(this.activeInstrument, { initial: true, skipToast: true });

        // Initial render of Minimal Home, Learn, Songs, and Header Gamification Pill
        this.switchView("home");
        this.refreshAllGamificationUI();
        this._updateAudioSyncDockUI();
        this._updateFeedbackDockButtonUI();
        this._checkInitialAudioRoute();

        // Hydrate server-persisted session feedback asynchronously (non-blocking)
        this.feedbackManager?.loadFeedback().catch(() => {});

        // Fetch server-persisted songs from songs_data/ and deduplicate cleanly
        await this.loadServerSongs();

        // Hydrate any device/server recalibrated acoustic profiles (Piano, Ukulele & Vocal)
        this._hydrateCustomCalibrationProfiles();

        // Preload first song into Studio so Free Studio is immediately ready
        const initialSongs = this.getActiveSongs();
        if (initialSongs.length > 0) {
            this.loadSongById(initialSongs[0].id);
        }
    }

    async _hydrateCustomCalibrationProfiles() {
        try {
            for (const inst of ["piano", "ukulele", "guitar", "vocal"]) {
                const store = new DatasetStorage(inst);
                const summary = await store.fetchServerSummary();
                if (!summary || ((summary.wav_file_count || 0) === 0 && (summary.total_samples || 0) === 0)) {
                    continue;
                }
                const profile = await store.fetchCustomProfile();
                if (profile && this.mic && typeof this.mic.reloadCalibrationProfile === "function") {
                    this.mic.reloadCalibrationProfile(profile, inst);
                }
                if (inst === "guitar" && profile && this.guitarTuner?.engine && typeof this.guitarTuner.engine.reloadProfile === "function") {
                    this.guitarTuner.engine.reloadProfile(profile);
                }
            }
        } catch (_err) {}
    }

    _shouldKeepScreenOn() {
        return Boolean(
            this.currentView === "studio" ||
            this.ukuleleTuner?.isOpen ||
            this.guitarTuner?.isOpen ||
            this.audioSyncModal?.isOpen ||
            this.trainer?.isOpen
        );
    }

    _syncNativeKeepScreenOn(active) {
        try {
            if (
                typeof window !== "undefined" &&
                window.LearnMusicAndroid &&
                typeof window.LearnMusicAndroid.setKeepScreenOn === "function"
            ) {
                window.LearnMusicAndroid.setKeepScreenOn(Boolean(active));
            }
        } catch (_err) {}
    }

    _syncUkuleleTunerBadges() {
        const label = this.ukuleleTuner && typeof this.ukuleleTuner.getPreset === "function"
            ? (this.ukuleleTuner.getPreset()?.shortLabel || "G·C·E·A")
            : "G·C·E·A";
        if (this.dom && this.dom.studioTunerBadge) {
            this.dom.studioTunerBadge.textContent = label;
        }
        if (this.isUkuleleMode() && this.dom && this.dom.homeTunerBadge) {
            this.dom.homeTunerBadge.textContent = label;
        }
    }

    _syncGuitarTunerBadges() {
        const label = this.guitarTuner && typeof this.guitarTuner.getPreset === "function"
            ? (this.guitarTuner.getPreset()?.shortLabel || "E·A·D·G·B·E")
            : "E·A·D·G·B·E";
        if (this.dom && this.dom.studioGuitarTunerBadge) {
            this.dom.studioGuitarTunerBadge.textContent = label;
        }
        if (this.isGuitarMode() && this.dom && this.dom.homeTunerBadge) {
            this.dom.homeTunerBadge.textContent = label;
        }
    }

    openUkuleleTuner() {
        if (!this.ukuleleTuner) return;
        this.pianoSynth.init();
        if (this.ukuleleSynth && this.pianoSynth.ctx && typeof this.ukuleleSynth.attachContext === "function") {
            this.ukuleleSynth.attachContext(this.pianoSynth.ctx);
        }
        if (this.mic && this.pianoSynth.ctx && typeof this.mic.setAudioContext === "function") {
            this.mic.setAudioContext(this.pianoSynth.ctx);
        }
        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.guitarTuner && this.guitarTuner.isOpen) {
            this.guitarTuner.close();
        }
        if (this.audioSyncModal && this.audioSyncModal.isOpen) {
            this.audioSyncModal.close();
        }
        if (this.trainer && this.trainer.isOpen) {
            this.trainer.close();
        }
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeFingerLegendPopover();
        this.hideTimingDriftToast({ reason: "modal_open" });
        this.hideTempoAssistToast({ reason: "modal_open" });
        this.closeSessionFeedbackModal();
        this.closeCompletionModal();
        this.closeModal();
        this.clearToasts();
        this.ukuleleTuner.open();
    }

    openGuitarTuner() {
        if (!this.guitarTuner) return;
        this.pianoSynth.init();
        if (this.guitarSynth && this.pianoSynth.ctx && typeof this.guitarSynth.attachContext === "function") {
            this.guitarSynth.attachContext(this.pianoSynth.ctx);
        }
        if (this.mic && this.pianoSynth.ctx && typeof this.mic.setAudioContext === "function") {
            this.mic.setAudioContext(this.pianoSynth.ctx);
        }
        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.ukuleleTuner && this.ukuleleTuner.isOpen) {
            this.ukuleleTuner.close();
        }
        if (this.audioSyncModal && this.audioSyncModal.isOpen) {
            this.audioSyncModal.close();
        }
        if (this.trainer && this.trainer.isOpen) {
            this.trainer.close();
        }
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeFingerLegendPopover();
        this.hideTimingDriftToast({ reason: "modal_open" });
        this.hideTempoAssistToast({ reason: "modal_open" });
        this.closeSessionFeedbackModal();
        this.closeCompletionModal();
        this.closeModal();
        this.clearToasts();
        this.guitarTuner.open();
    }

    openAudioSyncModal() {
        if (!this.audioSyncModal) return;
        this.pianoSynth.init();
        if (this.mic && this.pianoSynth.ctx && typeof this.mic.setAudioContext === "function") {
            this.mic.setAudioContext(this.pianoSynth.ctx);
        }
        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.ukuleleTuner && this.ukuleleTuner.isOpen) {
            this.ukuleleTuner.close();
        }
        if (this.guitarTuner && this.guitarTuner.isOpen) {
            this.guitarTuner.close();
        }
        if (this.trainer && this.trainer.isOpen) {
            this.trainer.close();
        }
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeFingerLegendPopover();
        this.hideTimingDriftToast({ reason: "sync_open" });
        this.hideTempoAssistToast({ reason: "modal_open" });
        this.closeSessionFeedbackModal();
        this.closeCompletionModal();
        this.closeModal();
        this.clearToasts();
        this.audioSyncModal.open();
    }

    _ensureAndroidA2dpMode() {
        try {
            if (
                typeof window !== "undefined" &&
                window.LearnMusicAndroid &&
                typeof window.LearnMusicAndroid.ensureA2dpMediaMode === "function"
            ) {
                return window.LearnMusicAndroid.ensureA2dpMediaMode();
            }
        } catch (_err) {}
        return null;
    }

    _readAndroidAudioRoutingInfo() {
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

    _updateAudioSyncDockUI(profileOverride = null, diag = null) {
        const profile = profileOverride
            || (this.latencyStore && typeof this.latencyStore.getActiveProfile === "function"
                ? this.latencyStore.getActiveProfile()
                : null)
            || { enabled: false, presetId: "speakers_wired", audioVisualOffsetMs: 0 };

        const enabled = Boolean(profile.enabled);
        const avMs = enabled ? Math.max(0, Math.round(Number(profile.audioVisualOffsetMs) || 0)) : 0;
        const isActive = enabled && avMs > 0;
        const activeMicInfo = this.mic && typeof this.mic.getActiveInputInfo === "function"
            ? this.mic.getActiveInputInfo()
            : null;
        const hasWarn = Boolean(
            diag?.hasScoWarning ||
            this.audioSyncModal?.hasScoWarning ||
            activeMicInfo?.isLikelyBluetoothSco
        );

        if (this.dom?.audioSyncBadge) {
            this.dom.audioSyncBadge.textContent = `${avMs}ms`;
        }
        if (this.dom?.btnOpenAudioSync) {
            this.dom.btnOpenAudioSync.classList.toggle("is-active", isActive && !hasWarn);
            this.dom.btnOpenAudioSync.classList.toggle("has-warning", hasWarn);
            const presetLabel = profile.presetId === "calibrated"
                ? "Calibrated"
                : (profile.presetId === "bluetooth_earbuds"
                    ? "Bluetooth Earbuds"
                    : (profile.presetId === "custom" ? "Custom" : "Speakers / Wired"));
            this.dom.btnOpenAudioSync.title = hasWarn
                ? `Audio Sync (${avMs} ms) — Bluetooth headset mic warning. Click to switch to Built-In Mic.`
                : `Audio Sync: ${avMs} ms (${presetLabel}) · Click to calibrate or adjust Bluetooth latency`;
        }
        if (this.dom?.btnOpenStudioSettings) {
            this.dom.btnOpenStudioSettings.classList?.toggle("has-warning", hasWarn);
        }
        if (this.dom?.studioSettingsWarnDot) {
            this.dom.studioSettingsWarnDot.style.display = hasWarn ? "inline-block" : "none";
        }
        if (this.dom?.studioSettingsSyncBadge) {
            this.dom.studioSettingsSyncBadge.style.display = (isActive && !hasWarn) ? "inline-flex" : "none";
            this.dom.studioSettingsSyncBadge.textContent = `${avMs}ms`;
        }
    }

    async _checkInitialAudioRoute() {
        try {
            // Apply saved preferred input device ID without opening the mic stream early
            if (this.latencyStore && typeof this.latencyStore.getPreferredInputDeviceId === "function") {
                const prefId = this.latencyStore.getPreferredInputDeviceId();
                if (prefId && this.mic && typeof this.mic.setInputDeviceId === "function" && !this.mic.isListening) {
                    await this.mic.setInputDeviceId(prefId);
                }
            }
            const androidRoute = this._readAndroidAudioRoutingInfo();
            if (androidRoute) {
                await this.handleAudioRouteChange(androidRoute, { silent: true });
                return;
            }
            if (this.mic && typeof this.mic.listOutputDevices === "function") {
                const outputs = await this.mic.listOutputDevices();
                if (Array.isArray(outputs) && outputs.length > 0) {
                    await this.handleAudioRouteChange(outputs, { silent: true });
                }
            }
        } catch (_err) {}
    }

    async handleAudioRouteChange(routeInfo = null, { silent = false } = {}) {
        if (!this.latencyStore || typeof this.latencyStore.handleRouteChange !== "function") return null;

        let parsedRoute = routeInfo;
        if (typeof parsedRoute === "string") {
            try {
                parsedRoute = JSON.parse(parsedRoute);
            } catch (_err) {
                parsedRoute = null;
            }
        }

        let androidRoute = null;
        let routeInputForStore = null;
        let activeMicFromEvent = null;

        if (Array.isArray(parsedRoute)) {
            routeInputForStore = parsedRoute;
        } else if (parsedRoute && typeof parsedRoute === "object") {
            if ("outputType" in parsedRoute || "isBluetoothOutput" in parsedRoute || "outputRouteKey" in parsedRoute) {
                androidRoute = "outputType" in parsedRoute ? parsedRoute : null;
                routeInputForStore = parsedRoute;
            } else if (Array.isArray(parsedRoute.outputDevices) || Array.isArray(parsedRoute.outputs)) {
                routeInputForStore = parsedRoute.outputDevices || parsedRoute.outputs;
                activeMicFromEvent = parsedRoute.activeInput || null;
            }
        }

        if (!routeInputForStore) {
            androidRoute = this._readAndroidAudioRoutingInfo();
            if (androidRoute) {
                routeInputForStore = androidRoute;
            } else if (this.mic && typeof this.mic.listOutputDevices === "function") {
                try {
                    const outputs = await this.mic.listOutputDevices();
                    if (Array.isArray(outputs)) {
                        routeInputForStore = outputs;
                    }
                } catch (_err) {
                    routeInputForStore = null;
                }
            }
        }

        if (!routeInputForStore) return null;

        const change = this.latencyStore.handleRouteChange(routeInputForStore);
        const activeProfile = change?.profile || this.latencyStore.getActiveProfile();

        // Derive normalized output route type ("bluetooth" | "headphones" | "speaker") for Speaker-Safe vocal ducking
        let normalizedRouteType = "speaker";
        const androidOutType = String(androidRoute?.outputType || "").toLowerCase();
        if (change?.isBluetooth || androidRoute?.isBluetoothOutput || androidOutType.includes("bluetooth")) {
            normalizedRouteType = "bluetooth";
        } else if (
            androidOutType.includes("wired") ||
            androidOutType.includes("headphone") ||
            androidOutType.includes("headset") ||
            androidOutType.includes("usb")
        ) {
            normalizedRouteType = "headphones";
        } else if (Array.isArray(routeInputForStore)) {
            const hasHeadphoneOutput = routeInputForStore.some((d) => {
                const lbl = String(d?.label || "").toLowerCase();
                return /headphone|headset|earbud|airpod|buds|earphone|usb audio/.test(lbl);
            });
            if (hasHeadphoneOutput) {
                normalizedRouteType = "headphones";
            }
        }
        this._activeOutputRouteType = normalizedRouteType;
        if (this.game && typeof this.game.setOutputRouteType === "function") {
            this.game.setOutputRouteType(normalizedRouteType);
        }
        if (typeof this.updateSpeakerSafePillUI === "function") {
            this.updateSpeakerSafePillUI();
        }

        if (this.game && typeof this.game.setLatencyCalibration === "function" && activeProfile) {
            this.game.setLatencyCalibration(activeProfile);
        }

        let diag = null;
        if (this.audioSyncModal) {
            if (typeof this.audioSyncModal._syncUIFromProfile === "function" && activeProfile) {
                this.audioSyncModal._syncUIFromProfile(activeProfile);
            }
            if (this.audioSyncModal.isOpen && typeof this.audioSyncModal.refreshDevicesAndRoute === "function") {
                diag = await this.audioSyncModal.refreshDevicesAndRoute(androidRoute);
            }
        }

        const hasScoWarn = Boolean(
            diag?.hasScoWarning ||
            androidRoute?.isBluetoothScoInput ||
            activeMicFromEvent?.isLikelyBluetoothSco ||
            this.mic?.getActiveInputInfo?.()?.isLikelyBluetoothSco
        );
        this._updateAudioSyncDockUI(activeProfile, { hasScoWarning: hasScoWarn });

        if (!silent && change && change.changed && activeProfile) {
            const avMs = activeProfile.enabled ? Math.round(activeProfile.audioVisualOffsetMs || 0) : 0;
            if (!change.isBluetooth) {
                this.showToast("Audio output switched to Speakers / Wired (0 ms sync).", "info");
            } else if (avMs > 0) {
                this.showToast(`Bluetooth audio detected — restored ${avMs} ms sync.`, "info");
            }
        }
        return change;
    }

    openActiveInstrumentTuner() {
        if (this.isGuitarMode()) {
            this.openGuitarTuner();
        } else if (this.isUkuleleMode()) {
            this.openUkuleleTuner();
        }
    }

    handleNativeBack() {
        if (this._fingerLegendOpen) { this.closeFingerLegendPopover(); return true; }
        if (this._chordHelpState?.visible) { this.closeChordHelpPopover(); return true; }
        if (this._timingDriftVisible) { this.dismissTimingDriftToast(); return true; }
        if (this._tempoAssistVisible) { this.dismissTempoAssistToast(); return true; }
        if (this._chordUnlockState?.open) { this.closeChordUnlockModal(); return true; }
        if (this.ukuleleTuner?.isOpen) { this.ukuleleTuner.close(); return true; }
        if (this.guitarTuner?.isOpen) { this.guitarTuner.close(); return true; }
        if (this.audioSyncModal?.isOpen) { this.audioSyncModal.close(); return true; }
        if (this.trainer?.isOpen) { this.trainer.close(); return true; }
        if (this._sessionFeedbackModalOpen) { this.closeSessionFeedbackModal(); return true; }
        if (this._studioSettingsOpen) { this.closeStudioSettingsModal({ resumeIfWasPlaying: false }); return true; }
        if (this._isFretboardLabOpen) { this.closeFretboardLab(); return true; }
        if (this.dom.completionModal && this.dom.completionModal.style.display !== "none") {
            this.closeCompletionModal();
            return true;
        }
        if (this.dom.importModal && this.dom.importModal.style.display !== "none") {
            this.closeModal();
            return true;
        }
        if (this.currentView && this.currentView !== "home") {
            this.switchView("home");
            return true;
        }
        return false;
    }

    handleAppPause() {
        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.hideTimingDriftToast({ reason: "app_pause" });
        this.hideTempoAssistToast({ reason: "app_pause" });
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeChordUnlockModal();
        this.closeSessionFeedbackModal();
        if (this.ukuleleTuner && this.ukuleleTuner.isOpen) {
            this.ukuleleTuner.close();
        }
        if (this.guitarTuner && this.guitarTuner.isOpen) {
            this.guitarTuner.close();
        }
        if (this.audioSyncModal && typeof this.audioSyncModal.handleAppPause === "function") {
            this.audioSyncModal.handleAppPause();
        }
        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.mic && (this.mic.isListening || this.mic.stream || this.mic._isStarting)) {
            try {
                if (typeof this.mic.stop === "function") {
                    this.mic.stop();
                }
            } catch (_err) {}
            if (typeof this.updateMicStatusUI === "function") {
                this.updateMicStatusUI("stopped");
            }
            if (typeof this._updateAudioSyncDockUI === "function") {
                this._updateAudioSyncDockUI();
            }
        }
        if (this.trainer) {
            if (typeof this.trainer.releaseMicrophone === "function") {
                this.trainer.releaseMicrophone();
            } else if (this.trainer.isRecording || this.trainer.isCountingDown) {
                this.trainer.abortRecording();
            }
        }
        // Silence any sustaining voices or Tanpura drones across all 4 synths & backing engine
        try { this.pianoSynth?.stopAllNotes?.(); } catch (_err) {}
        try { this.ukuleleSynth?.stopAllNotes?.(); } catch (_err) {}
        try { this.guitarSynth?.stopAllNotes?.(); } catch (_err) {}
        try { this.vocalSynth?.stopAllNotes?.(); } catch (_err) {}
        try { this.pianoSynth?.backingTrack?.stopAll?.(); } catch (_err) {}
        const sharedCtx = this.pianoSynth?.ctx || this.synth?.ctx || null;
        if (sharedCtx && sharedCtx.state === "running" && typeof sharedCtx.suspend === "function") {
            try {
                const suspendPromise = sharedCtx.suspend();
                if (suspendPromise && typeof suspendPromise.catch === "function") {
                    suspendPromise.catch(() => {});
                }
            } catch (_err) {}
        }
    }

    handleAppResume() {
        // Re-sync native Android audio routing & connected MIDI devices on foreground return
        if (typeof window !== "undefined" && window.LearnMusicAndroid) {
            const androidRoute = typeof this._readAndroidAudioRoutingInfo === "function"
                ? this._readAndroidAudioRoutingInfo()
                : null;
            if (androidRoute && typeof this.handleAudioRouteChange === "function") {
                Promise.resolve(this.handleAudioRouteChange(androidRoute, { silent: true })).catch(() => {});
            }
            if (this.midi && typeof this.midi.refreshAndroidDevices === "function") {
                this.midi.refreshAndroidDevices();
            }
        } else if (this.midi && typeof this.midi.connectAllInputs === "function") {
            this.midi.connectAllInputs();
        }
        if (typeof this._syncNativeKeepScreenOn === "function" && typeof this._shouldKeepScreenOn === "function") {
            this._syncNativeKeepScreenOn(this._shouldKeepScreenOn());
        }
    }

    updateMidiDeviceUI(devices = []) {
        const clean = Array.isArray(devices)
            ? devices
                .map((name) => (typeof name === "string" ? name.trim() : ""))
                .filter((name) => name.length > 0)
            : [];
        this._connectedMidiDevices = clean;

        const badge = this.dom?.studioMidiBadge;
        const nameEl = this.dom?.studioMidiDeviceName;
        if (!badge) return;

        if (clean.length === 0) {
            badge.style.display = "none";
            if (nameEl) nameEl.textContent = "MIDI";
            badge.title = "Connected MIDI keyboard";
            return;
        }

        badge.style.display = "inline-flex";
        if (nameEl) {
            nameEl.textContent = clean.length === 1
                ? clean[0]
                : `${clean[0]} +${clean.length - 1}`;
        }
        badge.title = clean.length === 1
            ? `Connected MIDI keyboard: ${clean[0]}`
            : `Connected MIDI devices: ${clean.join(", ")}`;
    }

    /* ======================================================================
       Active Instrument Helpers & Seamless Piano ↔ Ukulele ↔ Guitar ↔ Vocal Switching
       ====================================================================== */

    isUkuleleMode() {
        return this.activeInstrument === "ukulele";
    }

    isGuitarMode() {
        return this.activeInstrument === "guitar";
    }

    isFrettedMode() {
        return this.activeInstrument === "ukulele" || this.activeInstrument === "guitar";
    }

    isVocalMode() {
        return this.activeInstrument === "vocal";
    }

    getActiveProgress() {
        if (this.activeInstrument === "ukulele") return this.ukuleleProgress;
        if (this.activeInstrument === "guitar") return this.guitarProgress;
        if (this.activeInstrument === "vocal") return this.vocalProgress;
        return this.pianoProgress;
    }

    getActiveCurriculum() {
        if (this.activeInstrument === "ukulele") return UKULELE_CURRICULUM;
        if (this.activeInstrument === "guitar") return GUITAR_CURRICULUM;
        if (this.activeInstrument === "vocal") return VOCAL_CURRICULUM;
        return PIANO_CURRICULUM;
    }

    getActiveSongs() {
        if (this.activeInstrument === "vocal") {
            return this._mergeUniqueSongs(this.vocalSongs, this.songs);
        }
        return this.songs;
    }

    getActiveLevelByNumber(levelNum) {
        if (this.activeInstrument === "ukulele") {
            return getUkuleleLevelByNumber(levelNum);
        }
        if (this.activeInstrument === "guitar") {
            return getGuitarLevelByNumber(levelNum);
        }
        if (this.activeInstrument === "vocal") {
            return getVocalLevelByNumber(levelNum);
        }
        return PIANO_CURRICULUM.find((l) => l.level === Number(levelNum)) || null;
    }

    getActivePartById(partId) {
        const idStr = String(partId || "");
        if (isDemoPartId(idStr)) {
            return getDemoPartById(idStr);
        }
        if (idStr.startsWith("voc_") || (!idStr.startsWith("uku_") && !idStr.startsWith("gtr_") && this.activeInstrument === "vocal")) {
            return getVocalPartById(partId);
        }
        if (idStr.startsWith("gtr_") || (!idStr.startsWith("uku_") && this.activeInstrument === "guitar")) {
            return getGuitarPartById(partId);
        }
        if (idStr.startsWith("uku_") || this.activeInstrument === "ukulele") {
            return getUkulelePartById(partId);
        }
        return getPartById(partId);
    }

    getActiveNextPart(partId) {
        const idStr = String(partId || "");
        if (isDemoPartId(idStr)) {
            return getNextDemoPart(idStr);
        }
        if (idStr.startsWith("voc_") || (!idStr.startsWith("uku_") && !idStr.startsWith("gtr_") && this.activeInstrument === "vocal")) {
            return getNextVocalPart(partId);
        }
        if (idStr.startsWith("gtr_") || (!idStr.startsWith("uku_") && this.activeInstrument === "guitar")) {
            return getNextGuitarPart(partId);
        }
        if (idStr.startsWith("uku_") || this.activeInstrument === "ukulele") {
            return getNextUkulelePart(partId);
        }
        return getNextPart(partId);
    }

    getActiveAllCurriculumParts() {
        if (this.activeInstrument === "ukulele") return getAllUkuleleCurriculumParts();
        if (this.activeInstrument === "guitar") return getAllGuitarCurriculumParts();
        if (this.activeInstrument === "vocal") return getAllVocalCurriculumParts();
        return getAllCurriculumParts();
    }

    _getVocalSaNoteName(saMidi = this.vocalConfig?.saMidi) {
        const safeSa = Number.isFinite(Number(saMidi)) ? Math.round(Number(saMidi)) : 49;
        return midiToNoteName(safeSa);
    }

    _saveVocalSettings() {
        try {
            if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.setItem === "function") {
                localStorage.setItem(VOCAL_SETTINGS_STORAGE_KEY, JSON.stringify({
                    voiceType: this.vocalConfig.voiceType,
                    saMidi: this.vocalConfig.saMidi,
                    tuningSystem: this.vocalConfig.tuningSystem
                }));
            }
        } catch (_err) {}
    }

    _populateVocalSaSelect() {
        if (!this.dom.vocalSaSelect || typeof document === "undefined") return;
        this.dom.vocalSaSelect.innerHTML = "";
        const options = Array.isArray(TONIC_SA_OPTIONS) ? TONIC_SA_OPTIONS : [];
        options.forEach((opt) => {
            const el = document.createElement("option");
            el.value = String(opt.midi);
            el.textContent = `Sa: ${opt.noteName} · ${opt.harmoniumName}`;
            this.dom.vocalSaSelect.appendChild(el);
        });
        this.dom.vocalSaSelect.value = String(this.vocalConfig.saMidi);
    }

    _syncVocalControlsUI() {
        const isFemale = this.vocalConfig.voiceType === "female";
        const is12Tet = this.vocalConfig.tuningSystem === "12tet";
        if (this.dom.btnVoiceMale) {
            this.dom.btnVoiceMale.classList.toggle("active", !isFemale);
            this.dom.btnVoiceMale.setAttribute("aria-pressed", !isFemale ? "true" : "false");
        }
        if (this.dom.btnVoiceFemale) {
            this.dom.btnVoiceFemale.classList.toggle("active", isFemale);
            this.dom.btnVoiceFemale.setAttribute("aria-pressed", isFemale ? "true" : "false");
        }
        if (this.dom.vocalSaSelect) {
            const valStr = String(this.vocalConfig.saMidi);
            if (!Array.from(this.dom.vocalSaSelect.options || []).some((o) => o.value === valStr)) {
                const extra = document.createElement("option");
                extra.value = valStr;
                extra.textContent = `Sa: ${this._getVocalSaNoteName(this.vocalConfig.saMidi)}`;
                this.dom.vocalSaSelect.appendChild(extra);
            }
            this.dom.vocalSaSelect.value = valStr;
        }
        if (this.dom.btnVocalTuningToggle) {
            this.dom.btnVocalTuningToggle.textContent = is12Tet ? "12-TET" : "Just";
            this.dom.btnVocalTuningToggle.classList.toggle("active", !is12Tet);
            this.dom.btnVocalTuningToggle.setAttribute("aria-pressed", !is12Tet ? "true" : "false");
            this.dom.btnVocalTuningToggle.title = is12Tet
                ? "Equal Temperament (12-TET) — Click for Pure 5-Limit Just Intonation"
                : "Pure 5-Limit Just Intonation (Natural Tanpura Harmonics) — Click for 12-TET";
        }
        if (this.dom.studioVocalSaPillText) {
            const saName = this._getVocalSaNoteName(this.vocalConfig.saMidi);
            this.dom.studioVocalSaPillText.textContent = `Sa · ${saName} · ${is12Tet ? "12-TET" : "Just"}`;
        }
    }

    /**
     * Updates active Vocal preset (`voiceType`), Tonic `Sa` (`saMidi`), and intonation (`tuningSystem`),
     * persists to localStorage, syncs DSP/Synth/Renderer/SwaraBoard/Trainer, and live-transposes
     * any loaded vocal piece without disrupting playback!
     */
    setVocalConfig(partial = {}, { skipToast = false, preservePlayback = true } = {}) {
        if (!partial || typeof partial !== "object") return { ...this.vocalConfig };

        const next = { ...this.vocalConfig };
        if (partial.voiceType === "male" || partial.voiceType === "female") {
            next.voiceType = partial.voiceType;
        }
        const rawSa = partial.saMidi ?? partial.tonicSaMidi;
        if (Number.isFinite(Number(rawSa))) {
            next.saMidi = Math.max(43, Math.min(64, Math.round(Number(rawSa))));
        }
        const rawTun = partial.tuningSystem ?? partial.tuning ?? partial.intonation;
        if (rawTun === "just" || rawTun === "12tet") {
            next.tuningSystem = rawTun;
        }

        const changed = (
            next.voiceType !== this.vocalConfig.voiceType ||
            next.saMidi !== this.vocalConfig.saMidi ||
            next.tuningSystem !== this.vocalConfig.tuningSystem
        );
        this.vocalConfig = next;
        this._saveVocalSettings();
        this._syncVocalControlsUI();

        const gameVocalPayload = {
            voiceType: this.vocalConfig.voiceType,
            saMidi: this.vocalConfig.saMidi,
            tuning: this.vocalConfig.tuningSystem,
            tuningSystem: this.vocalConfig.tuningSystem
        };

        if (this.vocalSynth && typeof this.vocalSynth.setVocalConfig === "function") {
            this.vocalSynth.setVocalConfig(gameVocalPayload);
        }
        if (this.vocalRenderer && typeof this.vocalRenderer.setVocalConfig === "function") {
            this.vocalRenderer.setVocalConfig(gameVocalPayload);
        }
        if (this.vocalSwaraBoard && typeof this.vocalSwaraBoard.setVocalConfig === "function") {
            this.vocalSwaraBoard.setVocalConfig(gameVocalPayload);
        }
        if (this.mic && typeof this.mic.setVocalConfig === "function") {
            this.mic.setVocalConfig({
                voiceType: this.vocalConfig.voiceType,
                tonicSaMidi: this.vocalConfig.saMidi,
                tuningSystem: this.vocalConfig.tuningSystem
            });
        }
        if (this.trainer && typeof this.trainer.setVocalConfig === "function") {
            this.trainer.setVocalConfig(this.vocalConfig);
        }
        if (this.game && typeof this.game.setVocalConfig === "function") {
            this.game.setVocalConfig(gameVocalPayload);
        }

        this.updateInstrumentCopyUI();

        // Live-transpose the currently loaded vocal piece seamlessly without breaking playback
        if (changed && this.isVocalMode() && this.game && this.game.song) {
            const wasPlaying = Boolean(preservePlayback && this.game.isPlaying);
            const savedTime = this.game.currentTime;
            const savedTempoMult = this.game.tempoMultiplier || 1.0;
            const savedMode = this.game.mode || "flow";
            const savedHands = this.game.getActiveHands();

            let retransposed = null;
            if (this.activeCurriculumPartId && String(this.activeCurriculumPartId).startsWith("voc_")) {
                const entry = this._resolvePartEntry(this.activeCurriculumPartId);
                if (entry?.part?.song) {
                    retransposed = resolveVocalSongForTonic(entry.part.song, {
                        saMidi: this.vocalConfig.saMidi,
                        voiceType: this.vocalConfig.voiceType,
                        tuning: this.vocalConfig.tuningSystem
                    });
                }
            } else if (this.currentRawSongId) {
                const rawSong = this.getActiveSongs().find((s) => s.id === this.currentRawSongId);
                if (rawSong) {
                    retransposed = this.getPlayableSongForInstrument(rawSong, "vocal");
                }
            } else if (this.game.song.instrument === "vocal") {
                retransposed = resolveVocalSongForTonic(this.game.song, {
                    saMidi: this.vocalConfig.saMidi,
                    voiceType: this.vocalConfig.voiceType,
                    tuning: this.vocalConfig.tuningSystem
                });
            }

            if (retransposed) {
                if (wasPlaying) this.game.pause();
                this.game.loadSong(retransposed, { activeHands: savedHands });
                this.game.setMode(savedMode);
                this.game.setTempoMultiplier(savedTempoMult);
                if (Number.isFinite(savedTime) && savedTime > (this.game.startTime || 0) + 0.05) {
                    this.game.seek(savedTime);
                }
                this.updateHandToggleUI(this.game.getActiveHands());
                this.updateTempoUI();
                if (wasPlaying) {
                    this.game.play();
                    if (this.dom.playIcon) this.dom.playIcon.textContent = "⏸";
                }
            }
        }

        if (this.currentView === "songs" && this.isVocalMode()) {
            this.renderSongsView();
        } else if (this.currentView === "learn" && this.isVocalMode()) {
            this.renderLearnView();
        }

        if (!skipToast && changed && this.isVocalMode()) {
            const saName = this._getVocalSaNoteName(this.vocalConfig.saMidi);
            const vLabel = this.vocalConfig.voiceType === "female" ? "Female" : "Male";
            const tLabel = this.vocalConfig.tuningSystem === "12tet" ? "12-TET" : "Just Intonation";
            this.showToast(`Vocal Tonic updated: ${vLabel} · Sa = ${saName} (${tLabel})`, "info");
        }
        return { ...this.vocalConfig };
    }

    getPlayableSongForInstrument(rawSong, instrument = this.activeInstrument) {
        if (!rawSong) return null;
        if (instrument === "vocal") {
            const saMidi = this.vocalConfig?.saMidi || 49;
            const voiceType = this.vocalConfig?.voiceType || "male";
            const tuning = this.vocalConfig?.tuningSystem || "just";
            const cacheKey = `${rawSong.id || rawSong.title || "song"}:${rawSong.notes?.length || 0}:${rawSong.bpm || 0}:${saMidi}:${voiceType}:${tuning}`;
            if (this._vocalSongCache.has(cacheKey)) {
                return this._vocalSongCache.get(cacheKey);
            }
            const arranged = rawSong.instrument === "vocal"
                ? resolveVocalSongForTonic(rawSong, { saMidi, voiceType, tuning })
                : VocalArranger.arrangeSongForVocal(rawSong, { saMidi, voiceType, tuning });
            this._vocalSongCache.set(cacheKey, arranged);
            return arranged;
        }
        if (instrument === "ukulele") {
            if (rawSong.instrument === "ukulele") {
                return rawSong;
            }
            const cacheKey = `${rawSong.id || rawSong.title || "song"}:${rawSong.notes?.length || 0}:${rawSong.bpm || 0}`;
            if (this._ukuleleSongCache.has(cacheKey)) {
                return this._ukuleleSongCache.get(cacheKey);
            }
            const arranged = UkuleleArranger.arrangeSongForUkulele(rawSong);
            this._ukuleleSongCache.set(cacheKey, arranged);
            return arranged;
        }
        if (instrument === "guitar") {
            if (rawSong.instrument === "guitar") {
                return rawSong;
            }
            const cacheKey = `${rawSong.id || rawSong.title || "song"}:${rawSong.notes?.length || 0}:${rawSong.bpm || 0}`;
            if (this._guitarSongCache.has(cacheKey)) {
                return this._guitarSongCache.get(cacheKey);
            }
            const arranged = GuitarArranger.arrangeSongForGuitar(rawSong);
            this._guitarSongCache.set(cacheKey, arranged);
            return arranged;
        }
        PianoFingeringEngine.ensureSongFingering(rawSong);
        return rawSong;
    }

    updateInstrumentCopyUI() {
        const isUku = this.isUkuleleMode();
        const isGuitar = this.isGuitarMode();
        const isFretted = isUku || isGuitar;
        const isVocal = this.isVocalMode();
        const saName = this._getVocalSaNoteName(this.vocalConfig?.saMidi);
        const tuningShort = this.vocalConfig?.tuningSystem === "12tet" ? "12-TET" : "Just";

        if (this.dom.brandInstrumentLabel) {
            this.dom.brandInstrumentLabel.textContent = isVocal
                ? "Vocal"
                : (isGuitar ? "Guitar" : (isUku ? "Ukulele" : "Piano"));
        }
        if (this.dom.brandStageBadge) {
            this.dom.brandStageBadge.textContent = isVocal
                ? `Sa · ${saName}`
                : (isGuitar ? "E-A-D-G-B-E" : (isUku ? "G-C-E-A" : "61-Key"));
            this.dom.brandStageBadge.title = isVocal
                ? `Hindustani Classical Vocal · Active Tonic Sa = ${saName} (${tuningShort}) · Continuous Pitch & Swara Detection`
                : (isGuitar
                    ? "6-String Steel-String Acoustic Guitar (E2–A2–D3–G3–B3–E4, Frets 0–12) with 12-Harmonic KL-NMF Polyphonic Chord Detection"
                    : (isUku
                        ? "Standard Re-Entrant High-G Ukulele (G4–C4–E4–A4, Frets 0–12) with KL-NMF Acoustic Chord Detection"
                        : "Calibrated from your 28 WAV samples for 61-key polyphonic chord & single-note detection (Key #1 C2 to Key #61 C7)"));
        }

        // Home View Copy
        if (this.dom.homeConservatoryEyebrow) {
            this.dom.homeConservatoryEyebrow.textContent = isVocal
                ? "Hindustani Classical Vocal · Movable Sa"
                : (isGuitar
                    ? "Steel-String Guitar Conservatory · E2–A2–D3–G3–B3–E4"
                    : (isUku
                        ? "High-G Ukulele Conservatory · G4–C4–E4–A4"
                        : "61-Key Personal Conservatory · C2–C7"));
        }
        if (this.dom.homeLearnDesc) {
            this.dom.homeLearnDesc.textContent = isVocal
                ? "Swara, Raga Alankar, and Bandish progression with Tanpura & Tabla."
                : (isGuitar
                    ? "Guided acoustic guitar lessons from open notes and chords to full songs."
                    : (isUku
                        ? "Guided ukulele lessons from melody and chords to island strumming."
                        : "Guided real-song lessons from first notes to full two-hand performance."));
        }
        if (this.dom.homeSongsDesc) {
            this.dom.homeSongsDesc.textContent = isVocal
                ? "Sing authentic Raga Bandishes and Sargam play-alongs with live backing."
                : (isGuitar
                    ? "Play 6-string guitar tabs and chords with stereo headphone backing."
                    : (isUku
                        ? "Play 4-string ukulele tabs and chords with stereo headphone backing."
                        : "Play full repertoire and imported scores with stereo headphone backing."));
        }
        if (this.dom.homeTrainerLabel) {
            this.dom.homeTrainerLabel.textContent = isVocal
                ? "Vocal Voice & Tonic Calibration"
                : (isGuitar
                    ? "Guitar Acoustic Data Trainer"
                    : (isUku
                        ? "Ukulele Acoustic Data Trainer"
                        : "61-Key Acoustic Data Trainer"));
        }
        if (this.dom.homeTunerLabel) {
            this.dom.homeTunerLabel.textContent = isGuitar ? "Guitar Tuner" : "Ukulele Tuner";
        }

        // Learn View Copy
        if (this.dom.learnEyebrow) {
            this.dom.learnEyebrow.textContent = isVocal
                ? `Structured Hindustani Vocal Syllabus · Levels 1–9 (Movable Sa · ${saName})`
                : (isGuitar
                    ? "Structured Acoustic Guitar Syllabus · Standard Steel-String (E-A-D-G-B-E · Frets 0–12)"
                    : (isUku
                        ? "Structured Ukulele Syllabus · High-G (G-C-E-A · Frets 0–12)"
                        : "Structured Piano Syllabus · 61 Keys (C2–C7)"));
        }
        if (this.dom.learnTitle) {
            this.dom.learnTitle.textContent = isVocal
                ? "Learn Vocal · Levels 1–9"
                : (isGuitar
                    ? "Learn Guitar · Levels 1–9"
                    : (isUku ? "Learn Ukulele · Levels 1–9" : "Learn Piano · Levels 1–9"));
        }
        if (this.dom.learnSubtitle) {
            this.dom.learnSubtitle.textContent = isVocal
                ? "Swara intonation, Alankars, and complete Bandishes with Tanpura & Tabla."
                : (isGuitar
                    ? "Progressive Solo, Chord, and Combined guitar songs with headphone backing."
                    : (isUku
                        ? "Progressive Solo, Chord, and Combined ukulele songs with headphone backing."
                        : "Progressive real-song Solo, Chord, and Combined lessons with stereo backing."));
        }

        // Songs View Copy
        if (this.dom.songsEyebrow) {
            this.dom.songsEyebrow.textContent = isVocal
                ? "Raga Bandish, Sargam Geet & Movable-Sa Play-Alongs"
                : (isGuitar
                    ? "6-String Acoustic Guitar Arrangements & Headphone Accompaniment"
                    : (isUku
                        ? "4-String Ukulele Arrangements & Headphone Accompaniment"
                        : "Repertoire Library & Headphone Accompaniment"));
        }
        if (this.dom.songsSubtitle) {
            this.dom.songsSubtitle.textContent = isVocal
                ? `Authentic Ragas and Sargam melodies in Sa ${saName} (${tuningShort}).`
                : "Full arrangements with stereo headphone backing.";
        }

        // Studio Toolbar & Settings Labels
        if (this.dom.vocalControlWrap) {
            this.dom.vocalControlWrap.style.display = isVocal ? "inline-flex" : "none";
        }
        if (this.dom.studioVocalSaPill) {
            this.dom.studioVocalSaPill.style.display = isVocal ? "inline-flex" : "none";
        }
        if (this.dom.studioVocalSaPillText) {
            this.dom.studioVocalSaPillText.textContent = `Sa · ${saName} · ${tuningShort}`;
        }
        if (this.dom.btnHomeOpenTuner) {
            this.dom.btnHomeOpenTuner.style.display = isFretted ? "inline-flex" : "none";
            this.dom.btnHomeOpenTuner.title = isGuitar
                ? "Open Interactive Acoustic Guitar Tuner (Standard, Drop D, Eb, DADGAD, Open G, Open D & Chromatic)"
                : "Open Interactive Ukulele Tuner (G·C·E·A, Low-G, D-Tuning, Baritone & Chromatic)";
        }
        if (this.dom.btnHomeOpenFretboard) {
            this.dom.btnHomeOpenFretboard.style.display = isFretted ? "inline-flex" : "none";
            this.dom.btnHomeOpenFretboard.title = isGuitar
                ? "Open full-width Interactive Guitar Fretboard & Chord Explorer"
                : "Open full-width Interactive Ukulele Fretboard & Chord Explorer";
        }
        if (this.dom.btnOpenFretboardLab) {
            this.dom.btnOpenFretboardLab.style.display = isFretted ? "inline-flex" : "none";
        }
        if (this.dom.btnLearnOpenTuner) {
            this.dom.btnLearnOpenTuner.style.display = isFretted ? "inline-flex" : "none";
            this.dom.btnLearnOpenTuner.title = isGuitar
                ? "Tune your Acoustic Guitar before starting a lesson"
                : "Tune your Ukulele before starting a lesson";
        }
        if (this.dom.btnOpenUkuleleTuner) {
            this.dom.btnOpenUkuleleTuner.style.display = isUku ? "inline-flex" : "none";
        }
        if (this.dom.btnOpenGuitarTuner) {
            this.dom.btnOpenGuitarTuner.style.display = isGuitar ? "inline-flex" : "none";
        }
        this._syncUkuleleTunerBadges();
        this._syncGuitarTunerBadges();
        if (this.dom.tunerDisplay) {
            this.dom.tunerDisplay.classList.toggle("is-clickable", isFretted);
            this.dom.tunerDisplay.title = isGuitar
                ? "Click to open Interactive Acoustic Guitar Tuner (Standard, Drop D, Eb, DADGAD, Open G, Open D & Chromatic · Shift+T)"
                : (isUku
                    ? "Click to open Interactive Ukulele Tuner (G·C·E·A, Low-G, Baritone & Chromatic · Shift+T)"
                    : (isVocal
                        ? "Live Hindustani Swara, Cents & Vibrato Pitch Detector"
                        : "Live calibrated polyphonic note & chord detector (AudioWorklet + 61-Key KL-NMF)"));
        }
        if (this.dom.fingerLegendPill) {
            this.dom.fingerLegendPill.style.display = isVocal ? "none" : "";
        }
        if (this.dom.vocalLegendPill) {
            this.dom.vocalLegendPill.style.display = isVocal ? "inline-flex" : "none";
        }
        if (this.dom.handLeftLabel) {
            this.dom.handLeftLabel.textContent = isVocal ? "Tanpura" : (isFretted ? "Chords" : "Left");
        }
        if (this.dom.handRightLabel) {
            this.dom.handRightLabel.textContent = isVocal ? "Tabla" : (isFretted ? "Melody" : "Right");
        }
        if (this.dom.btnHandLeft) {
            this.dom.btnHandLeft.title = isVocal
                ? "Toggle Stereo Tanpura Drone Accompaniment On or Off (Shortcut: L — Vocal pitch evaluation stays active)"
                : (isGuitar
                    ? "Toggle Guitar Chords / Strumming Track On or Off (Shortcut: L)"
                    : (isUku
                        ? "Toggle Ukulele Chords / Strumming Track On or Off (Shortcut: L)"
                        : "Toggle Left Hand / Lower Bass Staff On or Off (Shortcut: L)"));
        }
        if (this.dom.btnHandRight) {
            this.dom.btnHandRight.title = isVocal
                ? "Toggle Tabla Theka Accompaniment On or Off (Shortcut: R — Vocal pitch evaluation stays active)"
                : (isGuitar
                    ? "Toggle Guitar Melody / Picking Track On or Off (Shortcut: R)"
                    : (isUku
                        ? "Toggle Ukulele Melody / Picking Track On or Off (Shortcut: R)"
                        : "Toggle Right Hand / Upper Treble Staff On or Off (Shortcut: R)"));
        }
        if (this.dom.shortcutsHandsLabel) {
            this.dom.shortcutsHandsLabel.textContent = isVocal ? "Accomp" : (isFretted ? "Tracks" : "Hands");
        }
        if (this.dom.fingerChip0) {
            this.dom.fingerChip0.textContent = isFretted ? "0" : "T";
            this.dom.fingerChip0.title = isFretted ? "0 = Open String (unfretted)" : "T = Thumb";
            if (this.dom.fingerChip0.classList) {
                this.dom.fingerChip0.classList.toggle("chip-open", isFretted);
                this.dom.fingerChip0.classList.toggle("chip-thumb", !isFretted);
            }
        }
        if (this.dom.fingerLegendPill) {
            this.dom.fingerLegendPill.title = isGuitar
                ? "Click for Guitar Finger Guide — 0 / O = Open String (Pearl Ivory) · 1 = Index (Gold) · 2 = Middle (Indigo) · 3 = Ring (Azure) · 4 = Pinky (Rose) · × = Muted"
                : (isUku
                    ? "Click for Ukulele Finger Guide — 0 / O = Open String (Pearl Ivory) · 1 = Index (Gold) · 2 = Middle (Indigo) · 3 = Ring (Azure) · 4 = Pinky (Rose)"
                    : "Click for Piano Finger Guide — T = Thumb (Sage) · 1 = Index (Gold) · 2 = Middle (Indigo) · 3 = Ring (Azure) · 4 = Pinky (Rose)");
            this.dom.fingerLegendPill.setAttribute(
                "aria-label",
                isGuitar
                    ? "Acoustic Guitar finger color guide"
                    : (isUku ? "Ukulele finger color guide" : "Piano finger color guide")
            );
        }
        if (this.dom.btnPlayAlongToggle) {
            this.dom.btnPlayAlongToggle.title = isVocal
                ? "Play-Along Guide Voice (ON/OFF): Plays or mutes Harmonium/Vocal guide swaras while Tanpura & Tabla backing continues in your headphones"
                : (isGuitar
                    ? "Play-Along Guitar Notes (ON/OFF): Plays or mutes guide acoustic guitar tab notes at the playhead while Song Backing Music continues in your headphones"
                    : (isUku
                        ? "Play-Along Ukulele Notes (ON/OFF): Plays or mutes guide ukulele tab notes at the playhead while Song Backing Music continues in your headphones"
                        : "Play-Along Piano Notes (ON/OFF): Plays or mutes guide piano notes at the playhead while Song Backing Music continues playing in your headphones"));
        }
        if (this.dom.btnMicToggle) {
            this.dom.btnMicToggle.title = isVocal
                ? "Turn On Hindustani Vocal Microphone Listening (Continuous Pitch, Vibrato & Swara Detector)"
                : (isGuitar
                    ? "Turn On Acoustic Guitar Microphone Listening (E-A-D-G-B-E 12-Harmonic KL-NMF + Chord Detector)"
                    : (isUku
                        ? "Turn On Acoustic Ukulele Microphone Listening (G-C-E-A Polyphonic + Chord Detector)"
                        : "Turn On Acoustic Piano Microphone Listening"));
        }
        if (this.dom.btnOpenTrainer) {
            this.dom.btnOpenTrainer.title = isVocal
                ? "Open 18-Step (Quick 8) Vocal Voice & Tonic Sa Calibration Trainer"
                : (isGuitar
                    ? "Open 36-Step (Quick 16) Acoustic Guitar Data Collection & Calibration Trainer (E-A-D-G-B-E + 5 Same-Pitch Pairs)"
                    : (isUku
                        ? "Open 31-Step Ukulele Acoustic Data Collection & Calibration Trainer (G-C-E-A + Same-Pitch Positions)"
                        : "Open 61-Key Sound & Data Collection Trainer (Keys #1 C2 to #61 C7)"));
        }
        if (this.dom.tunerNote && this.dom.tunerNote.textContent === "--" && this.dom.tunerCents) {
            this.dom.tunerCents.textContent = isVocal
                ? `Sa=${saName} · ${this.vocalConfig?.tuningSystem === "12tet" ? "12T" : "JI"}`
                : (isGuitar ? "E·A·D·G·B·E" : (isUku ? "G·C·E·A" : "Calibrated"));
        }
    }

    setInstrument(instrument, { initial = false, skipToast = false } = {}) {
        const next = instrument === "ukulele"
            ? "ukulele"
            : (instrument === "guitar"
                ? "guitar"
                : (instrument === "vocal" ? "vocal" : "piano"));
        if (!initial && next === this.activeInstrument) {
            return;
        }

        // Persist current level selection for previous instrument
        if (this.activeInstrument && this.selectedLevelByInstrument) {
            this.selectedLevelByInstrument[this.activeInstrument] = this.selectedLevelNumber || 1;
        }

        // Pause playback & clear transient overlays cleanly
        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeFretboardLab();
        this.hideTempoAssistToast({ reason: "instrument_switch" });
        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.sessionRecorder) {
            this.sessionRecorder.discard();
        }
        if (next !== "ukulele" && this.ukuleleTuner && this.ukuleleTuner.isOpen) {
            this.ukuleleTuner.close();
        }
        if (next !== "guitar" && this.guitarTuner && this.guitarTuner.isOpen) {
            this.guitarTuner.close();
        }
        this.closeCompletionModal();
        this.closeSessionFeedbackModal();
        if (!initial) {
            this.clearToasts();
        }

        this.activeInstrument = next;
        try {
            if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.setItem === "function") {
                localStorage.setItem(ACTIVE_INSTRUMENT_STORAGE_KEY, next);
            }
        } catch (_err) {}

        if (typeof document !== "undefined" && document.body) {
            document.body.dataset.instrument = next;
        }

        // Update active 4-way switcher pill states
        if (this.dom.btnInstrumentPiano) {
            const isPiano = next === "piano";
            this.dom.btnInstrumentPiano.classList.toggle("active", isPiano);
            this.dom.btnInstrumentPiano.setAttribute("aria-pressed", isPiano ? "true" : "false");
        }
        if (this.dom.btnInstrumentUkulele) {
            const isUku = next === "ukulele";
            this.dom.btnInstrumentUkulele.classList.toggle("active", isUku);
            this.dom.btnInstrumentUkulele.setAttribute("aria-pressed", isUku ? "true" : "false");
        }
        if (this.dom.btnInstrumentGuitar) {
            const isGtr = next === "guitar";
            this.dom.btnInstrumentGuitar.classList.toggle("active", isGtr);
            this.dom.btnInstrumentGuitar.setAttribute("aria-pressed", isGtr ? "true" : "false");
        }
        if (this.dom.btnInstrumentVocal) {
            const isVoc = next === "vocal";
            this.dom.btnInstrumentVocal.classList.toggle("active", isVoc);
            this.dom.btnInstrumentVocal.setAttribute("aria-pressed", isVoc ? "true" : "false");
        }

        // Swap active runtime references
        this.progress = next === "ukulele"
            ? this.ukuleleProgress
            : (next === "guitar"
                ? this.guitarProgress
                : (next === "vocal" ? this.vocalProgress : this.pianoProgress));
        this.synth = next === "ukulele"
            ? this.ukuleleSynth
            : (next === "guitar"
                ? this.guitarSynth
                : (next === "vocal" ? this.vocalSynth : this.pianoSynth));
        this.renderer = next === "ukulele"
            ? this.ukuleleRenderer
            : (next === "guitar"
                ? this.guitarRenderer
                : (next === "vocal" ? this.vocalRenderer : this.pianoRenderer));
        this.keyboard = next === "ukulele"
            ? this.ukuleleFretboard
            : (next === "guitar"
                ? this.guitarFretboard
                : (next === "vocal" ? this.vocalSwaraBoard : this.pianoKeyboard));

        // Apply current master volume slider to active synth
        if (this.dom.volumeSlider && typeof this.synth?.setVolume === "function") {
            const vol = parseInt(this.dom.volumeSlider.value, 10) / 100;
            if (Number.isFinite(vol)) this.synth.setVolume(vol);
        }

        // Swap bottom interactive instrument dock (#pianoKeyboard vs #ukuleleFretboard vs #guitarFretboard vs #vocalSwaraBoard)
        if (this.keyboardContainer) {
            this.keyboardContainer.style.display = next === "piano" ? "" : "none";
        }
        if (this.ukuleleFretboardEl) {
            this.ukuleleFretboardEl.style.display = next === "ukulele" ? "block" : "none";
        }
        if (this.guitarFretboardEl) {
            this.guitarFretboardEl.style.display = next === "guitar" ? "block" : "none";
        }
        if (this.vocalSwaraBoardEl) {
            this.vocalSwaraBoardEl.style.display = next === "vocal" ? "block" : "none";
        }

        // Hot-swap GameEngine, Microphone Detector, and Acoustic Data Trainer
        if (this.game && typeof this.game.setInstrumentContext === "function") {
            this.game.setInstrumentContext({
                instrument: next,
                renderer: this.renderer,
                keyboard: this.keyboard,
                synth: this.synth
            });
            if (typeof this.game.setLiveKeyboardHighlightsEnabled === "function") {
                this.game.setLiveKeyboardHighlightsEnabled(next === "piano" || next === "vocal");
            }
            if (next === "vocal" && typeof this.game.setVocalConfig === "function") {
                this.game.setVocalConfig({
                    voiceType: this.vocalConfig.voiceType,
                    saMidi: this.vocalConfig.saMidi,
                    tuning: this.vocalConfig.tuningSystem
                });
            }
        } else if (this.game) {
            this.game.renderer = this.renderer;
            this.game.keyboard = this.keyboard;
            this.game.synth = this.synth;
            this.game.instrument = next;
        }

        if (this.mic && typeof this.mic.setInstrument === "function") {
            this.mic.setInstrument(next, next === "vocal" ? {
                voiceType: this.vocalConfig.voiceType,
                tonicSaMidi: this.vocalConfig.saMidi,
                tuningSystem: this.vocalConfig.tuningSystem
            } : {});
        }
        if (this.trainer && typeof this.trainer.setInstrument === "function") {
            this.trainer.setInstrument(next, {
                synth: this.synth,
                keyboard: this.keyboard,
                vocalConfig: this.vocalConfig
            });
        }

        // Restore selected level for target instrument
        const cont = this.progress.getContinueLearning();
        const fallbackLv = cont && cont.level
            ? (typeof cont.level === "object" ? cont.level.level : Number(cont.level))
            : 1;
        this.selectedLevelNumber = this.selectedLevelByInstrument[next] || fallbackLv || 1;

        this.populateSongSelector();
        this._syncVocalControlsUI();
        this.updateInstrumentCopyUI();
        this.updateHandToggleUI(this.game?.getActiveHands?.());

        // Reload active Studio content seamlessly when switching instruments
        if (!initial) {
            const activeSongs = this.getActiveSongs();
            if (this.activeCurriculumPartId) {
                const targetParts = this.getActiveAllCurriculumParts();
                const targetContinue = this.progress.getContinueLearning();
                const nextPartId = targetContinue?.part?.id || targetParts[0]?.part?.id || null;
                if (this.currentView === "studio" && nextPartId) {
                    this.startCurriculumPart(nextPartId);
                } else {
                    this.activeCurriculumPartId = null;
                    const preferredId = next === "vocal"
                        ? (activeSongs.some((s) => s.id === this.currentRawSongId) ? this.currentRawSongId : activeSongs[0]?.id)
                        : (this.songs.some((s) => s.id === this.currentRawSongId) ? this.currentRawSongId : this.songs[0]?.id);
                    if (preferredId) {
                        if (this.dom.songSelect) this.dom.songSelect.value = preferredId;
                        this.loadSongById(preferredId, { activeHands: { left: true, right: true } });
                    }
                }
            } else {
                const preferredId = next === "vocal"
                    ? (this.vocalSongs.some((s) => s.id === this.currentRawSongId) ? this.currentRawSongId : (activeSongs[0]?.id))
                    : (this.songs.some((s) => s.id === this.currentRawSongId) ? this.currentRawSongId : this.songs[0]?.id);
                if (preferredId) {
                    if (this.dom.songSelect) this.dom.songSelect.value = preferredId;
                    this.loadSongById(preferredId, { activeHands: { left: true, right: true } });
                }
            }

            this.refreshAllGamificationUI();
            this._updateFeedbackDockButtonUI();
            if (typeof this.updateStudioLyricsUI === "function") {
                this._lastLyricKey = null;
                this._lastLyricProgressStr = null;
                this._syncLyricsForTime(this.game?.currentTime || 0);
            }
            if (typeof this.updateSpeakerSafePillUI === "function") {
                this.updateSpeakerSafePillUI();
            }
            if (this.currentView === "studio") {
                this.updateStudioCurriculumBar();
                this._handleStudioResize();
                this.game.renderCurrentFrame();
            }

            if (!skipToast) {
                const saName = this._getVocalSaNoteName(this.vocalConfig.saMidi);
                this.showToast(
                    next === "vocal"
                        ? `Switched to Hindustani Vocal Studio (Sa = ${saName}).`
                        : (next === "guitar"
                            ? "Switched to Acoustic Guitar Studio (E-A-D-G-B-E)."
                            : (next === "ukulele"
                                ? "Switched to Ukulele Studio (G-C-E-A)."
                                : "Switched to 61-Key Piano Studio (C2–C7).")),
                    "info"
                );
            }
        }
    }

    async loadServerSongs() {
        try {
            const serverSongs = await SongStorage.fetchServerSongs();
            if (serverSongs && serverSongs.length > 0) {
                this.songs = this._mergeUniqueSongs(this.songs, serverSongs);
                this.populateSongSelector();
                this.refreshAllGamificationUI();
            }
        } catch (e) {
            console.warn("Could not load server songs:", e);
        }
    }

    populateSongSelector() {
        if (!this.dom.songSelect) return;
        const prevVal = this.dom.songSelect.value;
        const songList = this.getActiveSongs();
        this.dom.songSelect.innerHTML = "";
        songList.forEach((song) => {
            const opt = document.createElement("option");
            opt.value = song.id;
            if (this.isVocalMode() && song.instrument === "vocal" && song.raga) {
                opt.textContent = `${song.title} — Raga ${song.raga}${song.taal ? " · " + song.taal : ""}`;
            } else if (this.isVocalMode()) {
                opt.textContent = `${song.title} (Sargam Arranged)`;
            } else {
                opt.textContent = `${song.title}${song.artist ? " — " + song.artist : ""}`;
            }
            this.dom.songSelect.appendChild(opt);
        });
        if (prevVal && songList.some((s) => s.id === prevVal)) {
            this.dom.songSelect.value = prevVal;
        }
    }

    /* ======================================================================
       Multi-View Routing & Curriculum / Repertoire Launchers
       ====================================================================== */

    switchView(viewName) {
        const target = ["home", "learn", "songs", "studio"].includes(viewName) ? viewName : "home";

        if (this.currentView !== target) {
            this.clearToasts();
        }

        if (this.currentView === "studio" && target !== "studio") {
            this.closeFingerLegendPopover();
            this.closeChordHelpPopover();
            this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
            this.closeFretboardLab();
            this.hideTimingDriftToast({ reason: "view_switch" });
            this.hideTempoAssistToast({ reason: "view_switch" });
            if (this.game && this.game.isPlaying) {
                this.game.pause();
                if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
            }
            if (this.sessionRecorder && !this.game?._songCompletedFired) {
                this.sessionRecorder.discard();
            }
        }

        this.currentView = target;
        if (typeof document !== "undefined" && document.body) {
            document.body.dataset.activeView = target;
        }

        // Toggle view containers (#viewHome and #viewStudio use flex layout)
        if (this.dom.viewHome) this.dom.viewHome.style.display = target === "home" ? "flex" : "none";
        if (this.dom.viewLearn) this.dom.viewLearn.style.display = target === "learn" ? "block" : "none";
        if (this.dom.viewSongs) this.dom.viewSongs.style.display = target === "songs" ? "block" : "none";
        if (this.dom.viewStudio) this.dom.viewStudio.style.display = target === "studio" ? "flex" : "none";

        // Toggle nav pill active states
        const navMap = {
            home: this.dom.navBtnHome,
            learn: this.dom.navBtnLearn,
            songs: this.dom.navBtnSongs,
            studio: this.dom.navBtnStudio
        };
        for (const [k, btn] of Object.entries(navMap)) {
            if (btn) btn.classList.toggle("active", k === target);
        }

        // Show Studio-specific header tools only inside Studio view
        const inStudio = target === "studio";
        if (this.dom.studioHeaderControls) {
            this.dom.studioHeaderControls.style.display = inStudio ? "flex" : "none";
        }
        if (this.dom.studioRightHints) {
            this.dom.studioRightHints.style.display = inStudio ? "inline-flex" : "none";
        }

        this._syncNativeKeepScreenOn(this._shouldKeepScreenOn());

        if (target === "home") {
            if (this.dom.viewHome) this.dom.viewHome.scrollTop = 0;
            this.refreshHomeView();
        } else if (target === "learn") {
            if (this.dom.viewLearn) this.dom.viewLearn.scrollTop = 0;
            this.renderLearnView();
        } else if (target === "songs") {
            if (this.dom.viewSongs) this.dom.viewSongs.scrollTop = 0;
            this.renderSongsView();
        } else if (target === "studio") {
            this.updateStudioCurriculumBar();
            this.renderer.resize();
            this.game.renderCurrentFrame();
            if (typeof requestAnimationFrame === "function") {
                requestAnimationFrame(() => {
                    this.renderer.resize();
                    this.game.renderCurrentFrame();
                    if (!this.isUkuleleMode() && !this.isGuitarMode() && !this.isVocalMode() && this.pianoKeyboard && typeof this.pianoKeyboard.scrollToMiddleC === "function") {
                        this.pianoKeyboard.scrollToMiddleC();
                    }
                });
            }
        }
    }

    _resolvePartEntry(partId) {
        if (!partId) return null;
        const idStr = String(partId);
        if (isDemoPartId(idStr)) {
            const demoFound = getDemoPartById(idStr);
            if (!demoFound || !demoFound.part) return null;
            return {
                isDemo: true,
                levelObj: demoFound.level,
                levelNum: demoFound.lesson?.level || demoFound.part.level || 1,
                lesson: demoFound.lesson,
                part: demoFound.part
            };
        }
        const isVocal = idStr.startsWith("voc_") || (!idStr.startsWith("uku_") && !idStr.startsWith("gtr_") && this.activeInstrument === "vocal");
        const isGuitar = !isVocal && (idStr.startsWith("gtr_") || (!idStr.startsWith("uku_") && this.activeInstrument === "guitar"));
        const isUku = !isVocal && !isGuitar && (idStr.startsWith("uku_") || this.activeInstrument === "ukulele");
        const found = isVocal
            ? getVocalPartById(partId)
            : (isGuitar
                ? getGuitarPartById(partId)
                : (isUku ? getUkulelePartById(partId) : getPartById(partId)));
        if (!found || !found.part) return null;

        const curriculum = isVocal
            ? VOCAL_CURRICULUM
            : (isGuitar
                ? GUITAR_CURRICULUM
                : (isUku ? UKULELE_CURRICULUM : PIANO_CURRICULUM));
        let levelObj = null;
        let levelNum = 1;
        if (typeof found.level === "object" && found.level !== null) {
            levelObj = found.level;
            levelNum = found.level.level || 1;
        } else {
            levelNum = Number(found.level) || found.part.level || 1;
            levelObj = curriculum.find((l) => l.level === levelNum) || { level: levelNum, title: `Level ${levelNum}` };
        }
        return {
            levelObj,
            levelNum,
            lesson: found.lesson,
            part: found.part
        };
    }

    startCurriculumPart(partId) {
        const idStr = String(partId || "");
        const demoEntry = isDemoPartId(idStr) ? getDemoPartById(idStr) : null;
        if (demoEntry && demoEntry.instrument) {
            if (this.activeInstrument !== demoEntry.instrument) {
                this.setInstrument(demoEntry.instrument, { skipToast: true });
            }
        } else {
            const isVocalPart = idStr.startsWith("voc_");
            const isGuitarPart = idStr.startsWith("gtr_");
            const isUkuPart = idStr.startsWith("uku_");
            if (isVocalPart && this.activeInstrument !== "vocal") {
                this.setInstrument("vocal", { skipToast: true });
            } else if (isGuitarPart && this.activeInstrument !== "guitar") {
                this.setInstrument("guitar", { skipToast: true });
            } else if (isUkuPart && this.activeInstrument !== "ukulele") {
                this.setInstrument("ukulele", { skipToast: true });
            } else if (!isVocalPart && !isGuitarPart && !isUkuPart && this.activeInstrument !== "piano") {
                this.setInstrument("piano", { skipToast: true });
            }
        }

        const entry = this._resolvePartEntry(partId);
        if (!entry || !entry.part || !entry.part.song) {
            this.showToast("Curriculum part could not be found.", "error");
            return;
        }

        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeFretboardLab();
        this.hideTempoAssistToast({ reason: "song_change" });
        this.closeSessionFeedbackModal();
        this.closeCompletionModal();
        if (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
        }

        this.activeCurriculumPartId = entry.part.id;
        if (!entry.isDemo) {
            this.selectedLevelNumber = entry.levelNum;
            this.selectedLevelByInstrument[this.activeInstrument] = entry.levelNum;
            this.getActiveProgress().setLastPlayedPart(entry.part.id);
        }

        let partSong = entry.part.song;
        if (partSong.instrument === "vocal") {
            partSong = resolveVocalSongForTonic(partSong, {
                saMidi: this.vocalConfig.saMidi,
                voiceType: this.vocalConfig.voiceType,
                tuning: this.vocalConfig.tuningSystem
            });
        } else if (partSong.instrument !== "ukulele" && partSong.instrument !== "guitar") {
            PianoFingeringEngine.ensureSongFingering(partSong);
        }

        const targetHands = entry.part.targetHands || { left: true, right: true };
        const rawDefaultMult = Number(entry.part.defaultTempoMultiplier ?? partSong.defaultTempoMultiplier ?? 1.0);
        const defaultMult = Number.isFinite(rawDefaultMult) && rawDefaultMult > 0
            ? Math.max(0.5, Math.min(1.5, rawDefaultMult))
            : 1.0;

        this.game.setTempoMultiplier(defaultMult);
        this.game.loadSong(partSong, { activeHands: targetHands });
        if (this.game && typeof this.game.setCurrentSongAssistKey === "function") {
            this.game.setCurrentSongAssistKey(this.activeCurriculumPartId || partSong?.id || partSong?.title || "default");
        }
        if (this.game && typeof this.game.setOutputRouteType === "function") {
            this.game.setOutputRouteType(this._activeOutputRouteType || "speaker");
        }
        this._prepareSessionRecorder();
        this.updateHandToggleUI(this.game.getActiveHands());

        if (this.dom.tempoSlider) {
            this.dom.tempoSlider.value = Math.round(this.game.getCurrentBpm() || (partSong.bpm || 100));
        }
        if (this.dom.presetPills) {
            this.dom.presetPills.forEach((p) => {
                const pMult = parseFloat(p.dataset.mult);
                p.classList.toggle("active", Math.abs(pMult - defaultMult) < 0.01);
            });
        }
        this.updateTempoUI();
        this._lastLyricKey = null;
        this._lastLyricProgressStr = null;
        this._syncLyricsForTime(this.game.currentTime);
        this.updateSpeakerSafePillUI();
        this._updateFeedbackDockButtonUI();
        this.updatePlayLoadingUI(false);
        if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";

        this.refreshHeaderGamification();
        this.clearToasts();
        this.switchView("studio");

        // Auto-trigger "New Chord Unlocked" modal once per (instrument, chordSymbol) while holding playback paused
        const unlockedChord = (!this.isVocalMode() && entry.lesson && typeof entry.lesson.newChordUnlocked === "string")
            ? entry.lesson.newChordUnlocked.trim()
            : "";
        if (unlockedChord && !this._hasSeenChord(this.activeInstrument, unlockedChord)) {
            if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
                this.game.pause();
                this.updatePlayLoadingUI(false);
                if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
            }
            this.openChordUnlockModal(this.activeInstrument, unlockedChord, {
                levelNum: entry.levelNum,
                lessonOrder: entry.lesson?.order || 1,
                autoTriggered: true
            });
        }
    }

    startSongPlayAlong(songId) {
        this.clearToasts();
        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeFretboardLab();
        this.hideTempoAssistToast({ reason: "song_change" });
        this.closeSessionFeedbackModal();
        this.closeCompletionModal();
        if (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
        }

        this.activeCurriculumPartId = null;
        if (this.dom.songSelect) {
            this.dom.songSelect.value = songId;
        }
        this.loadSongById(songId, { activeHands: { left: true, right: true } });
        this.switchView("studio");
    }

    updateStudioCurriculumBar() {
        const entry = this.activeCurriculumPartId
            ? this._resolvePartEntry(this.activeCurriculumPartId)
            : null;
        const inCurriculumMode = Boolean(entry);

        if (this.dom.studioCurriculumBar) {
            this.dom.studioCurriculumBar.style.display = inCurriculumMode ? "inline-flex" : "none";
        }
        if (this.dom.studioSongSelectWrap) {
            this.dom.studioSongSelectWrap.style.display = inCurriculumMode ? "none" : "flex";
        }
        if (this.dom.btnOpenImport) {
            this.dom.btnOpenImport.style.display = inCurriculumMode ? "none" : "inline-flex";
        }
        if (this.dom.vocalControlWrap) {
            this.dom.vocalControlWrap.style.display = this.activeInstrument === "vocal" ? "inline-flex" : "none";
        }
        if (this.dom.btnOpenUkuleleTuner) {
            this.dom.btnOpenUkuleleTuner.style.display = this.activeInstrument === "ukulele" ? "inline-flex" : "none";
        }
        if (this.dom.btnOpenGuitarTuner) {
            this.dom.btnOpenGuitarTuner.style.display = this.activeInstrument === "guitar" ? "inline-flex" : "none";
        }
        if (this.dom.btnStudioFreeMode) {
            this.dom.btnStudioFreeMode.style.display = inCurriculumMode ? "inline-flex" : "none";
        }
        if (this.dom.btnOpenFretboardLab) {
            const isFretted = this.activeInstrument === "ukulele" || this.activeInstrument === "guitar";
            this.dom.btnOpenFretboardLab.style.display = isFretted ? "inline-flex" : "none";
        }
        if (this.dom.studioVocalSaPill) {
            this.dom.studioVocalSaPill.style.display = this.activeInstrument === "vocal" ? "inline-flex" : "none";
        }

        if (!inCurriculumMode) {
            if (this.dom.studioDemoPartSwitcher) {
                this.dom.studioDemoPartSwitcher.style.display = "none";
                this.dom.studioDemoPartSwitcher.classList?.remove("is-four-parts");
            }
            if (this.dom.btnStudioChordGuide) {
                this.dom.btnStudioChordGuide.style.display = "none";
            }
            if (typeof this.updateStudioStrumPatternIndicator === "function") {
                this.updateStudioStrumPatternIndicator();
            }
            return;
        }

        if (entry.isDemo) {
            if (this.dom.btnStudioChordGuide) {
                this.dom.btnStudioChordGuide.style.display = "none";
            }
            const lessonTitle = entry.lesson?.title || "Demo";
            const isInstrumental = Boolean(
                entry.lesson?.isInstrumental
                || (!entry.part?.song?.backingConfig?.vocalStemUrl
                    && (!Array.isArray(entry.part?.song?.lyrics) || entry.part.song.lyrics.length === 0))
            );
            const demoTypeTag = isInstrumental ? "Instrumental" : "Lyrical";
            if (this.dom.studioContextLabel) {
                this.dom.studioContextLabel.textContent = `Demo · ${lessonTitle} · Lv ${entry.levelNum}`;
                this.dom.studioContextLabel.title = `${lessonTitle} (${demoTypeTag} · ${entry.lesson?.sourceBadge || "Famous Song Demo"}) — ${entry.part.title}`;
            }
            if (this.dom.studioDemoPartSwitcher) {
                const demoParts = Array.isArray(entry.lesson?.parts) ? entry.lesson.parts : [];
                this.dom.studioDemoPartSwitcher.classList?.toggle("is-four-parts", demoParts.length >= 4);
                this.dom.studioDemoPartSwitcher.innerHTML = demoParts.map((p) => {
                    const isActive = p.id === entry.part.id;
                    const shortTxt = p.shortLabel || `${p.partNumber}. ${this._formatPartSectionLabel(p, false).label}`;
                    return `<button type="button" class="btn-studio-demo-part${isActive ? " active" : ""}" data-practice-demo-part="${escapeHtml(p.id)}" aria-pressed="${isActive ? "true" : "false"}" title="${escapeHtml(p.title)}">${escapeHtml(shortTxt)}</button>`;
                }).join("");
                this.dom.studioDemoPartSwitcher.style.display = "inline-flex";
            }
            const nextDemoEntry = getNextDemoPart(entry.part.id);
            if (this.dom.btnStudioNextPart) {
                this.dom.btnStudioNextPart.disabled = !nextDemoEntry;
                this.dom.btnStudioNextPart.title = nextDemoEntry
                    ? `Next: ${nextDemoEntry.part.title}`
                    : "Final part of this Demo Song reached";
            }
            if (typeof this.updateStudioStrumPatternIndicator === "function") {
                this.updateStudioStrumPatternIndicator();
            }
            return;
        }

        const isRealSongLesson = Boolean(entry.lesson?.isRealSong);
        const totalPartsInLesson = entry.lesson?.parts?.length || 3;
        const lessonOrder = entry.lesson?.order || 1;
        const cleanPartTitle = String(entry.part.title || "")
            .replace(/\s*\(Level\s+\d+[^)]*\)\s*$/i, "")
            .trim();

        const partIdStr = String(entry.part.id || "");
        const isVocal = partIdStr.startsWith("voc_") || (!partIdStr.startsWith("uku_") && !partIdStr.startsWith("gtr_") && this.activeInstrument === "vocal");
        const isGuitar = !isVocal && (partIdStr.startsWith("gtr_") || (!partIdStr.startsWith("uku_") && this.activeInstrument === "guitar"));
        const isUku = !isVocal && !isGuitar && (partIdStr.startsWith("uku_") || this.activeInstrument === "ukulele");

        if (isRealSongLesson && this.dom.studioDemoPartSwitcher) {
            const lessonParts = Array.isArray(entry.lesson?.parts) ? entry.lesson.parts : [];
            if (this.dom.studioContextLabel) {
                const songTitle = entry.lesson?.title || cleanPartTitle || `Lesson ${lessonOrder}`;
                this.dom.studioContextLabel.textContent = `Lv ${entry.levelNum}.${lessonOrder} · ${songTitle}`;
                this.dom.studioContextLabel.title = `Level ${entry.levelNum} · ${songTitle} — ${entry.part.title}`;
            }
            this.dom.studioDemoPartSwitcher.classList?.toggle("is-four-parts", lessonParts.length >= 4);
            this.dom.studioDemoPartSwitcher.innerHTML = lessonParts.map((p) => {
                const isActive = p.id === entry.part.id;
                const shortTxt = p.shortLabel || `${p.partNumber}. ${this._formatPartSectionLabel(p, isVocal).label}`;
                return `<button type="button" class="btn-studio-demo-part${isActive ? " active" : ""}" data-practice-demo-part="${escapeHtml(p.id)}" aria-pressed="${isActive ? "true" : "false"}" title="${escapeHtml(p.title)}">${escapeHtml(shortTxt)}</button>`;
            }).join("");
            this.dom.studioDemoPartSwitcher.style.display = "inline-flex";
        } else {
            if (this.dom.studioDemoPartSwitcher) {
                this.dom.studioDemoPartSwitcher.style.display = "none";
                this.dom.studioDemoPartSwitcher.classList?.remove("is-four-parts");
            }
            if (this.dom.studioContextLabel) {
                this.dom.studioContextLabel.textContent = cleanPartTitle
                    ? `Lv ${entry.levelNum} · Lesson ${lessonOrder} · Part ${entry.part.partNumber}/${totalPartsInLesson} — ${cleanPartTitle}`
                    : `Lv ${entry.levelNum} · Lesson ${lessonOrder} · Part ${entry.part.partNumber}/${totalPartsInLesson}`;
                this.dom.studioContextLabel.title = `${entry.lesson?.title || ""} — ${entry.part.title}`;
            }
        }

        // Clickable Studio toolbar "Chord: <sym>" pill when the active lesson introduces a new chord
        const unlockedChord = (!isVocal && entry.lesson && typeof entry.lesson.newChordUnlocked === "string")
            ? entry.lesson.newChordUnlocked.trim()
            : "";
        if (this.dom.btnStudioChordGuide) {
            this.dom.btnStudioChordGuide.style.display = unlockedChord ? "inline-flex" : "none";
            if (unlockedChord) {
                this.dom.btnStudioChordGuide.dataset.chordSymbol = unlockedChord;
                this.dom.btnStudioChordGuide.dataset.chordLevel = String(entry.levelNum || "");
                this.dom.btnStudioChordGuide.dataset.chordLesson = String(lessonOrder || "");
                this.dom.btnStudioChordGuide.title = `Open ${unlockedChord} Chord Guide, Fingering & Audio Preview`;
                if (this.dom.studioChordGuideLabel) {
                    this.dom.studioChordGuideLabel.textContent = `Chord: ${unlockedChord}`;
                }
            }
        }

        const nextEntry = isVocal
            ? getNextVocalPart(entry.part.id)
            : (isGuitar
                ? getNextGuitarPart(entry.part.id)
                : (isUku ? getNextUkulelePart(entry.part.id) : getNextPart(entry.part.id)));
        if (this.dom.btnStudioNextPart) {
            this.dom.btnStudioNextPart.disabled = !nextEntry;
            this.dom.btnStudioNextPart.title = nextEntry
                ? `Next: ${nextEntry.part.title}`
                : "Final available curriculum part reached";
        }
        if (typeof this.updateStudioStrumPatternIndicator === "function") {
            this.updateStudioStrumPatternIndicator();
        }
    }

    /* ======================================================================
       Gamification Views Rendering (Header, Home, Learn, Songs, Completion)
       ====================================================================== */

    refreshAllGamificationUI() {
        this.refreshHeaderGamification();
        this.refreshHomeView();
        if (this.currentView === "learn") {
            this.renderLearnView();
        } else if (this.currentView === "songs") {
            this.renderSongsView();
        }
        this.updateStudioCurriculumBar();
    }

    refreshHeaderGamification() {
        const summary = this.progress.getSummary(this.getActiveSongs());
        const streakDays = summary.streak.streakDays;

        if (this.dom.headerStreakCount) {
            this.dom.headerStreakCount.textContent = `${streakDays}d`;
        }
        if (this.dom.headerRankBadge) {
            this.dom.headerRankBadge.textContent = summary.rank.title;
        }
        if (this.dom.headerXpCount) {
            this.dom.headerXpCount.textContent = `${summary.totalXp.toLocaleString()} XP`;
        }
        if (this.dom.headerXpFill) {
            this.dom.headerXpFill.style.width = `${summary.rank.progressPercent}%`;
        }
    }

    refreshHomeView() {
        const summary = this.progress.getSummary(this.getActiveSongs());
        const { rank, streak, curriculum, songs, continueLearning, achievements } = summary;

        if (this.dom.homeRankTitle) {
            this.dom.homeRankTitle.textContent = rank.title;
        }
        if (this.dom.homeXpLabel) {
            this.dom.homeXpLabel.textContent = rank.isMaxRank
                ? `${summary.totalXp.toLocaleString()} XP · Max Conservatory Rank`
                : `${summary.totalXp.toLocaleString()} / ${rank.nextXp.toLocaleString()} XP to ${rank.nextTitle}`;
        }
        if (this.dom.homeXpBarFill) {
            this.dom.homeXpBarFill.style.width = `${rank.progressPercent}%`;
        }

        const sDays = streak.streakDays;
        if (this.dom.homeStreakValue) {
            this.dom.homeStreakValue.textContent = sDays === 1 ? "1 day" : `${sDays} days`;
        }
        if (this.dom.homeCurriculumPct) {
            this.dom.homeCurriculumPct.textContent = `${curriculum.completionPercent}%`;
        }
        if (this.dom.homeCurriculumSub) {
            this.dom.homeCurriculumSub.textContent = `${curriculum.completedParts}/${curriculum.totalParts} parts`;
        }
        if (this.dom.homeTotalStars) {
            this.dom.homeTotalStars.textContent = `${summary.totalStars} ★`;
        }

        if (this.dom.continueLessonMeta) {
            if (continueLearning && continueLearning.part) {
                const lvNum = continueLearning.level?.level || continueLearning.part.level || 1;
                const lOrd = continueLearning.lesson?.order || 1;
                this.dom.continueLessonMeta.textContent =
                    `Lv ${lvNum} · Lesson ${lOrd} · ${continueLearning.part.title}`;
            } else {
                this.dom.continueLessonMeta.textContent = "Start Level 1 Foundations";
            }
        }

        if (this.dom.homeLearnBarFill) {
            this.dom.homeLearnBarFill.style.width = `${curriculum.completionPercent}%`;
        }
        if (this.dom.homeLearnStats) {
            this.dom.homeLearnStats.textContent =
                `Level ${curriculum.activeLevel} Active · ${curriculum.completedParts} / ${curriculum.totalParts} Parts Completed`;
        }

        if (this.dom.homeSongsBarFill) {
            this.dom.homeSongsBarFill.style.width = `${songs.completionPercent}%`;
        }
        if (this.dom.homeSongsStats) {
            this.dom.homeSongsStats.textContent =
                `${songs.completedSongs} / ${songs.totalSongs} Songs Mastered · ${songs.earnedStars} ★ Earned`;
        }

        if (this.dom.homeAchievementsRow) {
            const totalAch = Array.isArray(achievements) ? achievements.length : 0;
            const unlockedList = Array.isArray(achievements) ? achievements.filter((a) => a && a.unlocked) : [];
            const chips = unlockedList.slice(0, 4).map((ach) => `
                <span class="achievement-chip unlocked" title="${escapeHtml(ach.title)} — ${escapeHtml(ach.description)}">
                    <span class="achievement-dot" aria-hidden="true"></span>
                    <span>${escapeHtml(ach.title)}</span>
                </span>
            `).join("");
            const summaryChip = totalAch > 0
                ? `<span class="achievement-summary-chip" title="${unlockedList.length} of ${totalAch} conservatory milestones unlocked">Milestones (${unlockedList.length}/${totalAch})</span>`
                : "";
            this.dom.homeAchievementsRow.innerHTML = `${chips}${summaryChip}`;
        }
    }

    _formatLessonTypeBadge(lesson, isVocal = false) {
        if (isVocal) {
            const ragaTag = lesson?.raga ? `Raga ${lesson.raga}` : "Vocal Riyaz";
            const thaatTag = lesson?.thaat ? ` · ${lesson.thaat}` : "";
            const taalTag = lesson?.taal ? ` · ${lesson.taal}` : "";
            return {
                label: `${ragaTag}${thaatTag}${taalTag}`,
                cls: "type-combined"
            };
        }
        const raw = String(lesson?.lessonType || lesson?.modeFocus || "combined").toLowerCase();
        if (raw === "solo") return { label: "Solo", cls: "type-solo" };
        if (raw === "chords" || raw === "chord") return { label: "Chords", cls: "type-chords" };
        return { label: "Combined", cls: "type-combined" };
    }

    _formatPartSectionLabel(part, isVocal = false) {
        if (isVocal) {
            if (part?.partType === "swara" || part?.focus === "swara_aroha" || part?.partNumber === 1) {
                return { label: "Swara", cls: "type-solo" };
            }
            if (part?.partType === "raga" || part?.partType === "alankar" || part?.focus === "alankar_pakad" || part?.partNumber === 2) {
                return { label: "Alankar", cls: "type-chords" };
            }
            return { label: "Bandish", cls: "type-combined" };
        }
        const sec = String(part?.sectionType || "").toLowerCase();
        const isFullSec = sec === "full" || sec === "full_song" || sec === "tempo_up" || sec === "concert" || sec === "performance";

        if (part?.shortLabel) {
            const cleaned = String(part.shortLabel).replace(/^\s*\d+\.\s*/, "").trim();
            if (cleaned) {
                const isFull = isFullSec || /full|concert|performance|encore/i.test(cleaned);
                return { label: cleaned, cls: isFull ? "type-full" : "type-section" };
            }
        }
        if (sec === "section_a" || sec === "first_half") return { label: "First Half", cls: "type-section" };
        if (sec === "section_b" || sec === "second_half") return { label: "Second Half", cls: "type-section" };
        if (sec === "section_c") return { label: "Section C", cls: "type-section" };
        if (sec === "verse" || sec === "verse_chords") return { label: "Verse", cls: "type-chords" };
        if (sec === "chorus_hook" || sec === "hook") return { label: "Chorus Hook", cls: "type-solo" };
        if (sec === "chorus" || sec === "chorus_finale") return { label: "Chorus", cls: "type-section" };
        if (sec === "riff" || sec === "call_response") return { label: "Riff", cls: "type-solo" };
        if (sec === "full" || sec === "full_song") return { label: "Full Song", cls: "type-full" };
        if (sec === "tempo_up" || sec === "concert" || sec === "performance") return { label: "Performance", cls: "type-full" };

        const pt = String(part?.partType || "").toLowerCase();
        if (pt === "solo") return { label: "Solo", cls: "type-solo" };
        if (pt === "chords") return { label: "Chords", cls: "type-chords" };
        return { label: "Combined", cls: "type-combined" };
    }

    _formatSpiralSeriesBadge(spiralSeries, currentLevelNum = 1) {
        if (!spiralSeries || typeof spiralSeries !== "object") return "";
        const tier = Number(spiralSeries.tier) || 1;
        const levels = Array.isArray(spiralSeries.levels)
            ? spiralSeries.levels.map((n) => Number(n)).filter((n) => Number.isFinite(n))
            : [];
        const totalTiers = Number(spiralSeries.totalTiers) || levels.length || 3;
        const futureLevels = levels.filter((n) => n > Number(currentLevelNum || 0));
        const returnsText = futureLevels.length > 0 ? ` · Returns Lv ${futureLevels.join(" & ")}` : "";
        const titleHint = spiralSeries.title
            ? `${spiralSeries.title} — Spiral Repertoire across Levels ${levels.join(", ")}`
            : `Spiral Repertoire — Tier ${tier} of ${totalTiers}`;
        return `<span class="lesson-spiral-badge" title="${escapeHtml(titleHint)}">★ Tier ${tier} of ${totalTiers}${escapeHtml(returnsText)}</span>`;
    }

    _getRoadmapLevelMetadata(levelObj) {
        const lvNum = Number(levelObj?.level) || 3;
        const inst = this.activeInstrument;
        const catalogList = LEVELS_3_TO_9_ROADMAP && Array.isArray(LEVELS_3_TO_9_ROADMAP[inst])
            ? LEVELS_3_TO_9_ROADMAP[inst]
            : [];
        const fallback = catalogList.find((item) => Number(item?.level) === lvNum) || {};
        return {
            ...fallback,
            ...levelObj,
            focusTags: (Array.isArray(levelObj?.focusTags) && levelObj.focusTags.length > 0)
                ? levelObj.focusTags
                : (Array.isArray(fallback.focusTags) ? fallback.focusTags : []),
            plannedChords: (Array.isArray(levelObj?.plannedChords) && levelObj.plannedChords.length > 0)
                ? levelObj.plannedChords
                : (Array.isArray(fallback.plannedChords) ? fallback.plannedChords : []),
            plannedTechniques: (Array.isArray(levelObj?.plannedTechniques) && levelObj.plannedTechniques.length > 0)
                ? levelObj.plannedTechniques
                : (Array.isArray(fallback.plannedTechniques) ? fallback.plannedTechniques : []),
            plannedSongs: (Array.isArray(levelObj?.plannedSongs) && levelObj.plannedSongs.length > 0)
                ? levelObj.plannedSongs
                : (Array.isArray(fallback.plannedSongs) ? fallback.plannedSongs : [])
        };
    }

    _renderComingSoonRoadmapHtml(levelObj) {
        const meta = this._getRoadmapLevelMetadata(levelObj);
        const lvNum = Number(meta.level) || 3;
        const focusTagsHtml = (meta.focusTags || [])
            .map((t) => `<span class="focus-tag-chip">${escapeHtml(t)}</span>`)
            .join("");

        const chordsHtml = (meta.plannedChords || []).length > 0
            ? meta.plannedChords.map((c) => {
                const sym = typeof c === "string" ? c : (c?.symbol || "");
                const dName = typeof c === "object" && c?.displayName ? c.displayName : "";
                const slot = typeof c === "object" && c?.lessonSlot ? c.lessonSlot : "";
                return `
                    <button
                        type="button"
                        class="roadmap-chord-pill"
                        data-open-chord-guide="${escapeHtml(sym)}"
                        data-chord-level="${lvNum}"
                        title="Preview ${escapeHtml(sym)}${dName ? ` (${escapeHtml(dName)})` : ""} diagram, theory &amp; sound">
                        <span class="roadmap-chord-sym">${escapeHtml(sym)}</span>
                        ${dName ? `<span class="roadmap-chord-name">${escapeHtml(dName)}</span>` : ""}
                        ${slot ? `<span class="roadmap-chord-slot">${escapeHtml(slot)}</span>` : ""}
                    </button>
                `;
            }).join("")
            : `<span class="roadmap-empty-note">Reinforces previously mastered chord shapes with deeper musical phrasing.</span>`;

        const techniquesHtml = (meta.plannedTechniques || []).length > 0
            ? `<ul class="roadmap-techniques-list">${meta.plannedTechniques.map((tech) => `<li class="roadmap-technique-item">${escapeHtml(tech)}</li>`).join("")}</ul>`
            : `<span class="roadmap-empty-note">Progressive conservatory techniques tailored for Level ${lvNum}.</span>`;

        const songsHtml = (meta.plannedSongs || []).length > 0
            ? `<div class="roadmap-songs-list">${meta.plannedSongs.map((s, i) => {
                const rawType = String(s?.lessonType || "solo").toLowerCase();
                const typeLabel = rawType === "solo" ? "Solo" : (rawType === "chords" || rawType === "chord" ? "Chords" : "Combined");
                const typeCls = rawType === "solo" ? "type-solo" : (rawType === "chords" || rawType === "chord" ? "type-chords" : "type-combined");
                const newChordHtml = s?.newChord
                    ? `<button type="button" class="roadmap-song-chord-tag" data-open-chord-guide="${escapeHtml(s.newChord)}" data-chord-level="${lvNum}" data-chord-lesson="${i + 1}" title="Preview ${escapeHtml(s.newChord)} chord guide">+ ${escapeHtml(s.newChord)}</button>`
                    : "";
                let spiralHtml = "";
                if (s?.spiralTier) {
                    const st = s.spiralTier;
                    let spiralLabel = "";
                    if (typeof st === "number") {
                        spiralLabel = `${s.title} · Tier ${st}`;
                    } else if (typeof st === "string") {
                        spiralLabel = /tier/i.test(st) ? `${s.title} · ${st}` : `${s.title} · Tier ${st}`;
                    } else if (typeof st === "object") {
                        const tNum = st.tier || 2;
                        spiralLabel = `${st.title || s.title} · Tier ${tNum}`;
                    }
                    if (spiralLabel) {
                        spiralHtml = `<span class="roadmap-spiral-badge">★ ${escapeHtml(spiralLabel)}</span>`;
                    }
                }
                return `
                    <div class="roadmap-song-row">
                        <div class="roadmap-song-left">
                            <span class="roadmap-song-slot">L${lvNum}.${i + 1}</span>
                            <span class="roadmap-song-title">${escapeHtml(s?.title || `Lesson ${i + 1}`)}</span>
                        </div>
                        <div class="roadmap-song-badges">
                            <span class="part-type-pill ${typeCls}">${typeLabel}</span>
                            ${newChordHtml}
                            ${spiralHtml}
                        </div>
                    </div>
                `;
            }).join("")}</div>`
            : `<span class="roadmap-empty-note">Curated public-domain songs arriving in the next conservatory release.</span>`;

        return `
            <article class="coming-soon-roadmap-card" aria-label="Level ${lvNum} Coming Soon Roadmap">
                <div class="roadmap-card-header">
                    <div class="roadmap-header-top">
                        <span class="roadmap-eyebrow">Level ${lvNum} Roadmap · Coming Soon</span>
                        <span class="roadmap-batch-pill">2-Level Real-Song Releases</span>
                    </div>
                    <h3 class="roadmap-card-title">${escapeHtml(meta.title || `Level ${lvNum}`)}</h3>
                    ${meta.subtitle ? `<p class="roadmap-card-subtitle">${escapeHtml(meta.subtitle)}</p>` : ""}
                    ${focusTagsHtml ? `<div class="roadmap-focus-tags">${focusTagsHtml}</div>` : ""}
                </div>

                <div class="roadmap-sections-grid">
                    <div class="roadmap-left-stack">
                        <div class="roadmap-panel">
                            <h4 class="roadmap-panel-title">
                                <span>Chords Planned for This Level</span>
                                <span class="roadmap-panel-hint">≤ 1 per lesson · tap to preview</span>
                            </h4>
                            <div class="roadmap-chords-wrap">${chordsHtml}</div>
                        </div>

                        <div class="roadmap-panel">
                            <h4 class="roadmap-panel-title">
                                <span>Techniques Introduced</span>
                            </h4>
                            ${techniquesHtml}
                        </div>
                    </div>

                    <div class="roadmap-panel">
                        <h4 class="roadmap-panel-title">
                            <span>Planned Repertoire</span>
                            <span class="roadmap-panel-hint">Solo · Chords · Combined</span>
                        </h4>
                        ${songsHtml}
                    </div>
                </div>

                <div class="roadmap-footer">
                    <span class="roadmap-footer-copy">
                        ${(() => {
                            const curr = this.getActiveCurriculum();
                            const activeLevels = Array.isArray(curr)
                                ? curr.filter((lv) => lv && !lv.comingSoon && Array.isArray(lv.lessons) && lv.lessons.length > 0)
                                : [];
                            const maxActive = activeLevels.length > 0 ? activeLevels[activeLevels.length - 1].level : 2;
                            const nextStart = Math.min(9, maxActive + 1);
                            const activeLbl = maxActive > 1 ? `Levels 1–${maxActive}` : "Level 1";
                            const comingLbl = nextStart < 9 ? `Levels ${nextStart}–9` : "Level 9";
                            return `${activeLbl} are ready to play now with full studio backing tracks. ${comingLbl} are handcrafted in Real-Song batches shaped by your feedback.`;
                        })()}
                    </span>
                    <div class="roadmap-footer-actions">
                        <button type="button" class="btn-roadmap-primary" data-jump-active-levels="true">${(() => {
                            const curr = this.getActiveCurriculum();
                            const activeLevels = Array.isArray(curr)
                                ? curr.filter((lv) => lv && !lv.comingSoon && Array.isArray(lv.lessons) && lv.lessons.length > 0)
                                : [];
                            const maxActive = activeLevels.length > 0 ? activeLevels[activeLevels.length - 1].level : 2;
                            return maxActive > 1 ? `Practice Levels 1–${maxActive}` : "Practice Level 1";
                        })()}</button>
                        <button type="button" class="btn-roadmap-secondary" data-open-feedback-modal="true">Share Song Feedback</button>
                    </div>
                </div>
            </article>
        `;
    }

    renderLearnView() {
        if (!this.dom.levelTabsRail || !this.dom.lessonsListContainer) return;

        const isUku = this.isUkuleleMode();
        const isGuitar = this.isGuitarMode();
        const isFretted = isUku || isGuitar;
        const isVocal = this.isVocalMode();
        const activeCurriculum = this.getActiveCurriculum();
        const activeProgress = this.getActiveProgress();
        const currSummary = activeProgress.getCurriculumSummary();
        if (this.dom.learnOverallSummary) {
            this.dom.learnOverallSummary.textContent =
                `${currSummary.completedLevels}/${currSummary.totalLevels} Levels · ${currSummary.completedParts}/${currSummary.totalParts} Parts · ${currSummary.earnedStars} ★`;
        }

        // 1. Render Level 1–9 Tabs Rail (preserves 9-column grid; Coming Soon on stubbed Levels 3–9)
        this.dom.levelTabsRail.innerHTML = activeCurriculum.map((lv) => {
            const isComingSoon = Boolean(lv.comingSoon || (!isVocal && (!Array.isArray(lv.lessons) || lv.lessons.length === 0)));
            const lvProg = activeProgress.getLevelProgress(lv.level);
            const isSelected = lv.level === this.selectedLevelNumber;
            const shortTabTitle = String(lv.title || "")
                .replace(/\s*\([^)]*\)/g, "")
                .split(/\s*(?:&|,|:|—|–)\s*/)[0]
                .trim() || lv.title;

            if (isComingSoon) {
                return `
                    <button
                        type="button"
                        role="tab"
                        aria-selected="${isSelected ? "true" : "false"}"
                        title="Level ${lv.level}: ${escapeHtml(lv.title)} (Coming Soon)"
                        class="level-tab-btn coming-soon${isSelected ? " active" : ""}"
                        data-level-num="${lv.level}">
                        <span class="level-tab-top">
                            <span class="level-tab-num">Lv ${lv.level}</span>
                            <span class="level-tab-ring coming-soon-ring">Soon</span>
                        </span>
                        <span class="level-tab-name">${escapeHtml(shortTabTitle)}</span>
                        <span class="level-tab-count">Coming soon</span>
                    </button>
                `;
            }

            const ringLabel = lvProg.completed ? "✓" : `${lvProg.progressPercent}%`;
            return `
                <button
                    type="button"
                    role="tab"
                    aria-selected="${isSelected ? "true" : "false"}"
                    title="Level ${lv.level}: ${escapeHtml(lv.title)}"
                    class="level-tab-btn${isSelected ? " active" : ""}${lvProg.completed ? " completed" : ""}"
                    data-level-num="${lv.level}">
                    <span class="level-tab-top">
                        <span class="level-tab-num">Lv ${lv.level}</span>
                        <span class="level-tab-ring">${ringLabel}</span>
                    </span>
                    <span class="level-tab-name">${escapeHtml(shortTabTitle)}</span>
                    <span class="level-tab-count">${lvProg.completedParts}/${lvProg.totalParts} parts</span>
                </button>
            `;
        }).join("");

        // 2. Render Selected Level Banner
        const activeLevelObj = activeCurriculum.find((l) => l.level === this.selectedLevelNumber) || activeCurriculum[0];
        if (!activeLevelObj) return;

        const isActiveComingSoon = Boolean(
            activeLevelObj.comingSoon || (!isVocal && (!Array.isArray(activeLevelObj.lessons) || activeLevelObj.lessons.length === 0))
        );

        if (isActiveComingSoon) {
            const roadmapMeta = this._getRoadmapLevelMetadata(activeLevelObj);
            if (this.dom.selectedLevelNumberBadge) {
                this.dom.selectedLevelNumberBadge.textContent = `Level ${activeLevelObj.level} · Coming Soon`;
                this.dom.selectedLevelNumberBadge.classList?.add("coming-soon");
            }
            if (this.dom.selectedLevelTitle) {
                this.dom.selectedLevelTitle.textContent = roadmapMeta.title || `Level ${activeLevelObj.level}`;
            }
            if (this.dom.selectedLevelSubtitle) {
                this.dom.selectedLevelSubtitle.textContent =
                    roadmapMeta.subtitle || "Planned conservatory level arriving in upcoming 2-level Real-Song batches.";
            }
            if (this.dom.selectedLevelTags) {
                const tags = Array.isArray(roadmapMeta.focusTags) ? roadmapMeta.focusTags : [];
                this.dom.selectedLevelTags.innerHTML = tags
                    .map((t) => `<span class="focus-tag-chip">${escapeHtml(t)}</span>`)
                    .join("");
            }
            if (this.dom.selectedLevelStats) {
                this.dom.selectedLevelStats.textContent = "Coming Soon";
            }
            if (this.dom.selectedLevelProgressFill) {
                this.dom.selectedLevelProgressFill.style.width = "0%";
            }
            this.dom.lessonsListContainer.innerHTML = this._renderComingSoonRoadmapHtml(activeLevelObj);
            return;
        }

        const lvProg = activeProgress.getLevelProgress(activeLevelObj.level);
        if (this.dom.selectedLevelNumberBadge) {
            this.dom.selectedLevelNumberBadge.classList?.remove("coming-soon");
            const isRealSongLevel = !isVocal && Array.isArray(activeLevelObj.lessons) && activeLevelObj.lessons.some((l) => Boolean(l && l.isRealSong));
            const lvSuffix = lvProg.completed
                ? " · Complete ✓"
                : (isRealSongLevel ? " · Real-Song Curriculum" : "");
            this.dom.selectedLevelNumberBadge.textContent = `Level ${activeLevelObj.level}${lvSuffix}`;
        }
        if (this.dom.selectedLevelTitle) {
            this.dom.selectedLevelTitle.textContent = activeLevelObj.title || `Level ${activeLevelObj.level}`;
        }
        if (this.dom.selectedLevelSubtitle) {
            this.dom.selectedLevelSubtitle.textContent = activeLevelObj.subtitle || "";
        }
        if (this.dom.selectedLevelTags) {
            const tags = Array.isArray(activeLevelObj.focusTags) ? activeLevelObj.focusTags : [];
            this.dom.selectedLevelTags.innerHTML = tags
                .map((t) => `<span class="focus-tag-chip">${escapeHtml(t)}</span>`)
                .join("");
        }
        if (this.dom.selectedLevelStats) {
            this.dom.selectedLevelStats.textContent =
                `${lvProg.completedLessons} / ${lvProg.totalLessons} Lessons · ${lvProg.stars} / ${lvProg.maxStars} ★`;
        }
        if (this.dom.selectedLevelProgressFill) {
            this.dom.selectedLevelProgressFill.style.width = `${lvProg.progressPercent}%`;
        }

        // 3. Render Active Lessons & Multi-Part Rows (expand ONLY active in-progress lesson by default)
        const lessons = Array.isArray(activeLevelObj.lessons) ? activeLevelObj.lessons : [];
        const firstIncompleteLesson = lessons.find((l) => !activeProgress.getLessonProgress(l.id).completed);
        const defaultExpandedLessonId = (firstIncompleteLesson || lessons[0])?.id || null;
        this.dom.lessonsListContainer.innerHTML = lessons.map((lesson, idx) => {
            const lProg = activeProgress.getLessonProgress(lesson.id);
            const defaultCollapsed = lesson.id !== defaultExpandedLessonId;
            const isCollapsed = this._userToggledLessonIds && this._userToggledLessonIds.has(lesson.id)
                ? Boolean(this._userToggledLessonIds.get(lesson.id))
                : (this.collapsedLessonIds.has(lesson.id) || defaultCollapsed);
            const lessonOrder = lesson.order || idx + 1;
            const orderStr = String(lessonOrder).padStart(2, "0");

            const typeBadge = this._formatLessonTypeBadge(lesson, isVocal);
            const newChordSym = (!isVocal && typeof lesson.newChordUnlocked === "string")
                ? lesson.newChordUnlocked.trim()
                : "";
            const newChordPillHtml = newChordSym
                ? `<button type="button" class="btn-lesson-chord-unlock" data-open-chord-guide="${escapeHtml(newChordSym)}" data-chord-level="${activeLevelObj.level}" data-chord-lesson="${lessonOrder}" title="Open ${escapeHtml(newChordSym)} fingering diagram, music theory &amp; audio preview"><span class="chord-unlock-spark" aria-hidden="true"></span><span>New Chord: ${escapeHtml(newChordSym)}</span></button>`
                : "";

            const statusText = lProg.completed
                ? `✓ Complete · ★ ${lProg.stars}/${lProg.maxStars}`
                : `${lProg.completedParts}/${lProg.totalParts} Parts · ★ ${lProg.stars}/${lProg.maxStars}`;

            const partsHtml = (lesson.parts || []).map((part) => {
                const pProg = activeProgress.getPartProgress(part.id);
                const secBadge = this._formatPartSectionLabel(part, isVocal);
                const pTypeLabel = secBadge.label;
                const pTypeClass = secBadge.cls;

                const accDisplay = pProg.bestAccuracy > 0
                    ? `${Math.round(pProg.bestAccuracy)}%`
                    : (pProg.completed ? "Done" : "—");
                const displayPartTitle = part.title || part.shortLabel || `Part ${part.partNumber}`;

                return `
                    <div class="part-row" data-part-id="${escapeHtml(part.id)}">
                        <div class="part-row-left">
                            <button
                                type="button"
                                class="btn-complete-check${pProg.completed ? " checked" : ""}"
                                data-toggle-part="${escapeHtml(part.id)}"
                                aria-label="Mark ${escapeHtml(displayPartTitle)} complete"
                                title="${pProg.completed ? "Completed (Click to unmark)" : "Mark part as completed"}">✓</button>
                            <div class="part-text-group">
                                <div class="part-title-row">
                                    <span class="part-title-text">${escapeHtml(displayPartTitle)}</span>
                                    <span class="part-type-pill ${pTypeClass}">${escapeHtml(pTypeLabel)}</span>
                                </div>
                            </div>
                        </div>
                        <div class="part-row-right">
                            ${renderStarsInlineHtml(pProg.stars)}
                            <span class="accuracy-tag${pProg.bestAccuracy >= 90 ? " high" : ""}">${accDisplay}</span>
                            <button
                                type="button"
                                class="btn-practice-part"
                                data-practice-part="${escapeHtml(part.id)}">${pProg.completed ? "Replay" : "Play"}</button>
                        </div>
                    </div>
                `;
            }).join("");

            return `
                <article class="lesson-card${lProg.completed ? " lesson-complete" : ""}${isCollapsed ? " collapsed" : ""}" data-lesson-card="${escapeHtml(lesson.id)}">
                    <div class="lesson-card-header" data-toggle-lesson-collapse="${escapeHtml(lesson.id)}" data-is-collapsed="${isCollapsed ? "1" : "0"}">
                        <div class="lesson-header-left">
                            <span class="lesson-order-badge">${lProg.completed ? "✓" : orderStr}</span>
                            <div class="lesson-title-wrap">
                                <div class="lesson-title-line">
                                    <h3 class="lesson-title">${escapeHtml(lesson.title)}</h3>
                                    <span class="part-type-pill ${typeBadge.cls}">${escapeHtml(typeBadge.label)}</span>
                                    ${newChordPillHtml}
                                </div>
                                ${lesson.description ? `<p class="lesson-desc">${escapeHtml(lesson.description)}</p>` : ""}
                            </div>
                        </div>
                        <div class="lesson-header-right">
                            <span class="lesson-status-pill${lProg.completed ? " complete" : ""}">${statusText}</span>
                            <span class="lesson-chevron" aria-hidden="true">▾</span>
                        </div>
                    </div>
                    <div class="lesson-parts-list">
                        ${partsHtml}
                    </div>
                </article>
            `;
        }).join("");
    }

    _describeSongTexture(song) {
        const notes = Array.isArray(song?.notes) ? song.notes : [];
        let hasLeft = false;
        let hasRight = false;
        let hasSimultaneousChord = false;

        const sorted = [...notes].sort((a, b) => a.time - b.time);
        for (let i = 0; i < sorted.length; i++) {
            const n = sorted[i];
            if (n.hand === "left" || n.clef === "bass") hasLeft = true;
            else hasRight = true;
            if (i > 0 && Math.abs(sorted[i].time - sorted[i - 1].time) <= 0.055) {
                hasSimultaneousChord = true;
            }
        }

        if (hasLeft && hasRight && hasSimultaneousChord) return "Two-Hand & Chords";
        if (hasLeft && hasRight) return "Two-Hand";
        if (hasSimultaneousChord) return "Chords";
        return "Solo Melody";
    }

    renderSongsView() {
        if (!this.dom.songsGridContainer) return;

        const activeSongs = this.getActiveSongs();
        const songsSummary = this.progress.getSongsSummary(activeSongs);
        if (this.dom.songsOverallSummary) {
            this.dom.songsOverallSummary.textContent =
                `${activeSongs.length} Pieces · ${songsSummary.completedSongs} Completed · ${songsSummary.earnedStars} ★`;
        }

        const q = this.songsSearchQuery.trim().toLowerCase();
        const filtered = activeSongs.filter((song) => {
            const prog = this.progress.getSongProgress(song.id);
            if (this.songsFilter === "completed" && !prog.completed) return false;
            if (this.songsFilter === "in_progress" && (prog.completed || prog.attempts === 0)) return false;

            if (q) {
                const hay = `${song.title || ""} ${song.artist || ""} ${song.keySignature || ""} ${song.raga || ""} ${song.thaat || ""} ${song.taal || ""} ${song.form || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (filtered.length === 0) {
            this.dom.songsGridContainer.innerHTML = `
                <div class="songs-empty-state">
                    No pieces match this filter yet. Try switching filters or importing a new score.
                </div>
            `;
            return;
        }

        const isUku = this.isUkuleleMode();
        const isGuitar = this.isGuitarMode();
        const isVocal = this.isVocalMode();
        const activeSaName = this._getVocalSaNoteName(this.vocalConfig?.saMidi);

        this.dom.songsGridContainer.innerHTML = filtered.map((song) => {
            const prog = this.progress.getSongProgress(song.id);
            const ts = Array.isArray(song.timeSignature) && song.timeSignature.length === 2
                ? `${song.timeSignature[0]}/${song.timeSignature[1]}`
                : `${song.beatsPerMeasure || 4}/4`;
            const keySig = song.keySignature || "C";
            const bpm = Math.round(song.bpm || 100);
            const noteCount = Array.isArray(song.notes) ? song.notes.length : 0;

            const metaLine = isVocal
                ? (song.instrument === "vocal"
                    ? [song.raga ? `Raga ${song.raga}` : null, song.taal || null, `Sa ${activeSaName}`, `${bpm} BPM`].filter(Boolean).join(" · ")
                    : `Sargam · Sa ${activeSaName} · ${bpm} BPM · ${ts}`)
                : `Key ${keySig} · ${bpm} BPM · ${ts}`;

            const bestText = prog.bestAccuracy > 0
                ? `Best: <strong>${Math.round(prog.bestAccuracy)}%</strong>`
                : (prog.completed ? `<strong>Completed</strong>` : "Ready");

            return `
                <article class="song-card${prog.completed ? " song-completed" : ""}" data-song-card="${escapeHtml(song.id)}">
                    <div class="song-card-top">
                        <div class="song-card-heading">
                            <button
                                type="button"
                                class="btn-complete-check${prog.completed ? " checked" : ""}"
                                data-toggle-song="${escapeHtml(song.id)}"
                                aria-label="Mark ${escapeHtml(song.title)} complete"
                                title="${prog.completed ? "Completed (Click to unmark)" : "Mark song as completed"}">✓</button>
                            <div class="song-card-titles">
                                <h3 class="song-card-title">${escapeHtml(song.title)}</h3>
                                <span class="song-card-artist">${escapeHtml(song.artist || "Conservatory Arrangement")}</span>
                            </div>
                        </div>
                        ${renderStarsInlineHtml(prog.stars)}
                    </div>

                    <div class="song-card-meta-line">${escapeHtml(metaLine)}</div>

                    <div class="song-card-footer">
                        <span class="song-best-label">${bestText}</span>
                        <button
                            type="button"
                            class="btn-practice-part"
                            data-play-song="${escapeHtml(song.id)}">${isVocal ? "Sing Along" : "Play Along"}</button>
                    </div>
                </article>
            `;
        }).join("");
    }

    _prepareSessionRecorder() {
        if (!this.sessionRecorder || !this.game || !this.game.song) return;
        const song = this.game.song;
        const isCurriculum = Boolean(this.activeCurriculumPartId);
        const entry = isCurriculum ? this._resolvePartEntry(this.activeCurriculumPartId) : null;
        const sessionId = isCurriculum
            ? this.activeCurriculumPartId
            : (this.currentRawSongId || song.id || "custom_piece");

        this.sessionRecorder.beginSession({
            instrument: this.activeInstrument,
            sessionType: isCurriculum ? "lesson_part" : "song",
            sessionId,
            partId: isCurriculum ? this.activeCurriculumPartId : null,
            songId: isCurriculum ? (song.id || null) : sessionId,
            pieceTitle: entry?.part?.title || song.title || "Untitled Piece",
            lessonTitle: entry?.lesson?.title || null,
            artist: song.artist || null,
            level: entry?.levelNum ?? null,
            partNumber: entry?.part?.partNumber ?? null,
            bpm: song.bpm || 100,
            timeSignature: song.timeSignature || [4, 4],
            keySignature: song.keySignature || null,
            raga: song.raga || null,
            taal: song.taal || null,
            vocalConfig: this.isVocalMode() ? { ...this.vocalConfig } : null,
            latency: this.game && typeof this.game.getLatencyCalibration === "function"
                ? this.game.getLatencyCalibration()
                : null
        });
    }

    _handleSessionPlayState(isPlaying, currentTime) {
        if (isPlaying) {
            if (this._isAudioLoading) {
                this.updatePlayLoadingUI(false);
            }
            if (this.dom?.playIcon) this.dom.playIcon.textContent = "⏸";
            if (typeof this.closeChordHelpPopover === "function") {
                this.closeChordHelpPopover();
            }
            if (typeof this.closeFingerLegendPopover === "function") {
                this.closeFingerLegendPopover();
            }
        } else if (!this._isAudioLoading) {
            if (this.dom?.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (!this.sessionRecorder) return;
        if (isPlaying) {
            if (!this.sessionRecorder.sessionContext && this.game && this.game.song) {
                this._prepareSessionRecorder();
            }
            this.sessionRecorder.startOrResume(currentTime, {
                mode: this.game?.mode || "flow",
                tempoMultiplier: this.game?.tempoMultiplier ?? 1.0,
                isWaiting: Boolean(this.game && this.game.isWaiting)
            });
        } else {
            this.sessionRecorder.pause(currentTime);
        }
    }

    async _saveCompletedSessionRecording(summary) {
        if (!this.sessionRecorder) return;
        const noteEl = this.dom?.compRecordingNote;
        const hasAudio = this.sessionRecorder.totalSamples > 0;

        if (noteEl) {
            noteEl.classList.remove("is-saved");
            if (hasAudio) {
                noteEl.textContent = "Saving last-session audio & timing telemetry for analysis...";
                noteEl.style.display = "block";
            } else {
                noteEl.textContent = "Tip: Enable Mic while playing to auto-save your last completed session audio for analysis.";
                noteEl.style.display = "block";
            }
        }

        const activeDetector = this.mic?.polyDetector;
        const profileVer = activeDetector?.profile?.version || null;
        const saveRes = await this.sessionRecorder.finalizeAndSave(summary, {
            tempoMultiplier: this.game?.tempoMultiplier ?? 1.0,
            mode: this.game?.mode || "flow",
            activeHands: this.game ? this.game.getActiveHands() : { left: true, right: true },
            referenceAudioEnabled: Boolean(this.game?.referenceAudioEnabled),
            backingAudioEnabled: Boolean(this.game?.backingAudioEnabled),
            metronomeEnabled: Boolean(this.game?.metronomeEnabled),
            micSensitivity: this.mic?._sensitivity ?? null,
            ukuleleTuning: this.isUkuleleMode() ? (this.mic?.ukuleleTuning || "high-g") : null,
            guitarTuning: this.isGuitarMode() ? (this.mic?.guitarTuning || "standard") : null,
            vocalConfig: this.isVocalMode() ? {
                ...this.vocalConfig,
                raga: this.game?.song?.raga || null,
                taal: this.game?.song?.taal || null
            } : null,
            calibrationProfileVersion: profileVer,
            latency: this.game && typeof this.game.getLatencyCalibration === "function"
                ? this.game.getLatencyCalibration()
                : null,
            scoreNotes: this.game ? this.game.getEvaluatorNotesSnapshot() : []
        });

        if (noteEl) {
            if (saveRes && saveRes.saved) {
                noteEl.classList.add("is-saved");
                noteEl.textContent = `Last-session audio saved for analysis (${saveRes.durationSec}s · ${saveRes.sessionId}.wav)`;
                noteEl.style.display = "block";
            } else if (saveRes && saveRes.reason === "upload_error") {
                noteEl.classList.remove("is-saved");
                noteEl.textContent = "Could not reach local server to save session audio.";
                noteEl.style.display = "block";
            }
        }
    }

    handleSongComplete(summary) {
        if (!summary) return;
        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.hideTimingDriftToast({ reason: "song_complete" });
        this.hideTempoAssistToast({ reason: "song_complete" });
        if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";

        // Persist last completed session's mic WAV + synchronized telemetry asynchronously
        this._saveCompletedSessionRecording(summary);

        const isCurriculum = Boolean(this.activeCurriculumPartId);
        let result = null;
        let eyebrowText = "Song Play-Along Complete";
        let titleText = summary.song?.title || "Piece Complete";
        let nextPartEntry = null;

        if (isCurriculum) {
            const entry = this._resolvePartEntry(this.activeCurriculumPartId);
            result = this.progress.recordPartCompletion(this.activeCurriculumPartId, summary);
            if (entry) {
                if (entry.isDemo) {
                    eyebrowText = `Real-Song Demo · ${entry.lesson?.title || ""} · Part ${entry.part.partNumber}/3 Complete`;
                    titleText = entry.part.title;
                    nextPartEntry = getNextDemoPart(entry.part.id);
                } else {
                    const lessonOrd = entry.lesson?.order || 1;
                    eyebrowText = `Level ${entry.levelNum} · Lesson ${lessonOrd} · Part ${entry.part.partNumber} Complete`;
                    titleText = entry.part.title;
                    nextPartEntry = this.getActiveNextPart(entry.part.id);
                }
            }
        } else {
            const songId = this.currentRawSongId || summary.song?.id || "custom_piece";
            result = this.progress.recordSongCompletion(songId, summary);
        }

        this.refreshAllGamificationUI();
        if (!result || !this.dom.completionModal) return;

        if (this.dom.compEyebrow) this.dom.compEyebrow.textContent = eyebrowText;
        if (this.dom.compPieceTitle) this.dom.compPieceTitle.textContent = titleText;
        if (this.dom.compStarsRow) {
            this.dom.compStarsRow.innerHTML = renderCompletionStarsSvgHtml(result.earnedStars);
        }

        // Celebration unlock banner
        const unlockMessages = [];
        if (result.newlyCompletedLevel) {
            unlockMessages.push(`Level ${result.newlyCompletedLevel.level} Mastered — All Lessons Complete`);
        } else if (result.newlyCompletedLesson) {
            unlockMessages.push(`Lesson Complete: ${result.newlyCompletedLesson.lesson.title}`);
        }
        if (result.rankUp) {
            unlockMessages.push(`Rank Achieved: ${result.rankUp.currentRank.title}`);
        }
        if (Array.isArray(result.newAchievements) && result.newAchievements.length > 0) {
            unlockMessages.push(`Milestone: ${result.newAchievements[0].title}`);
        }

        if (this.dom.compUnlockBanner) {
            if (unlockMessages.length > 0) {
                this.dom.compUnlockBanner.textContent = unlockMessages.join(" · ");
                this.dom.compUnlockBanner.style.display = "block";
            } else {
                this.dom.compUnlockBanner.style.display = "none";
            }
        }

        if (this.dom.compAccuracyVal) {
            this.dom.compAccuracyVal.textContent = `${Math.round(summary.accuracy || 0)}%`;
            this.dom.compAccuracyVal.title =
                "Accuracy = (Perfect + 0.85 × Early/Late) ÷ (Total Notes + 0.5 × Extra Detections). " +
                "Perfect = within ±140 ms; Early/Late = ±140–280 ms; Missed = 0%; Extra/off-target detections add +0.5 to denominator.";
        }
        if (this.dom.compXpVal) {
            this.dom.compXpVal.textContent = `+${result.xpEarned} XP`;
        }
        if (this.dom.compTimingVal) {
            const parts = [
                `${summary.perfectCount || 0} Perfect`,
                `${summary.goodCount || 0} Early/Late`
            ];
            if ((summary.missedCount || 0) > 0) {
                parts.push(`${summary.missedCount} Missed`);
            }
            if ((summary.wrongCount || 0) > 0) {
                parts.push(`${summary.wrongCount} Extra`);
            }
            this.dom.compTimingVal.textContent = parts.join(" · ");
            this.dom.compTimingVal.title =
                `Perfect (±140ms): ${summary.perfectCount || 0} · ` +
                `Early/Late (±140–280ms): ${summary.goodCount || 0} · ` +
                `Missed: ${summary.missedCount || 0} · ` +
                `Extra/Off-target: ${summary.wrongCount || 0}`;
        }
        if (this.dom.compScoreVal) {
            this.dom.compScoreVal.textContent = (summary.score || 0).toLocaleString();
        }

        const rk = result.rankInfo;
        if (this.dom.compRankLabel) {
            this.dom.compRankLabel.textContent = rk.title;
        }
        if (this.dom.compRankXpText) {
            this.dom.compRankXpText.textContent = rk.isMaxRank
                ? `${result.totalXp.toLocaleString()} XP · Max Rank`
                : `${result.totalXp.toLocaleString()} / ${rk.nextXp.toLocaleString()} XP`;
        }
        if (this.dom.compRankBarFill) {
            this.dom.compRankBarFill.style.width = `${rk.progressPercent}%`;
        }

        if (this.dom.btnCompBack) {
            this.dom.btnCompBack.textContent = isCurriculum ? "Back to Learn" : "Back to Songs";
        }
        if (this.dom.btnCompNextPart) {
            if (isCurriculum && nextPartEntry && nextPartEntry.part) {
                this.dom.btnCompNextPart.style.display = "inline-flex";
                this.dom.btnCompNextPart.dataset.nextPartId = nextPartEntry.part.id;
            } else {
                this.dom.btnCompNextPart.style.display = "none";
                this.dom.btnCompNextPart.dataset.nextPartId = "";
            }
        }

        this._lastCompletedSummary = {
            summary,
            result,
            context: this._buildFeedbackContext(summary, result, true)
        };
        this._resetResultsFeedbackForm();

        this.clearToasts();
        this.dom.completionModal.style.display = "flex";
    }

    closeCompletionModal() {
        if (this.dom && this.dom.completionModal) {
            this.dom.completionModal.style.display = "none";
        }
    }

    /* ======================================================================
       Optional Per-Session Feedback UI (Results Card + Mid-Session Modal)
       ====================================================================== */

    _buildFeedbackContext(completedSummary = null, completionResult = null, isCompleted = false) {
        const instrument = this.activeInstrument || "piano";
        const song = completedSummary?.song || this.game?.song || null;
        const entry = this.activeCurriculumPartId
            ? this._resolvePartEntry(this.activeCurriculumPartId)
            : null;

        const backingState = (this.game && typeof this.game.getBackingAudioState === "function")
            ? this.game.getBackingAudioState()
            : null;
        const hasVocalStem = Boolean(song?.backingConfig?.vocalStemUrl);
        const hasLyrics = Array.isArray(song?.lyrics) && song.lyrics.length > 0;
        const isInstrumental = entry?.lesson?.isInstrumental !== undefined
            ? Boolean(entry.lesson.isInstrumental)
            : (!hasVocalStem && !hasLyrics);

        const sessionMetrics = {
            tempoMultiplier: Math.round((this.game?.tempoMultiplier ?? 1.0) * 100) / 100,
            practiceMode: this.game?.mode || "flow",
            playAlongEnabled: Boolean(this.game?.referenceAudioEnabled),
            backingEnabled: Boolean(this.game?.backingAudioEnabled),
            vocalEnabled: Boolean(backingState?.vocalStemEnabled ?? this._userVocalStemEnabled),
            completed: Boolean(isCompleted)
        };
        if (completedSummary && typeof completedSummary.accuracy === "number") {
            sessionMetrics.accuracy = Math.round(completedSummary.accuracy * 10) / 10;
        }
        if (completionResult && typeof completionResult.earnedStars === "number") {
            sessionMetrics.stars = completionResult.earnedStars;
        }

        if (entry && entry.part) {
            return {
                instrument,
                levelNumber: entry.levelNum || entry.part.level || null,
                lessonId: entry.lesson?.id || entry.part.lessonId || null,
                lessonTitle: entry.lesson?.title || song?.title || "",
                partId: entry.part.id,
                partTitle: entry.part.title || "",
                partType: entry.part.partType || "",
                songId: song?.id || entry.part.song?.id || null,
                isInstrumental,
                sessionMetrics
            };
        }

        return {
            instrument,
            levelNumber: null,
            lessonId: null,
            lessonTitle: song?.title || "Free Studio Practice",
            partId: null,
            partTitle: song?.title || "",
            partType: "song",
            songId: this.currentRawSongId || song?.id || null,
            isInstrumental,
            sessionMetrics
        };
    }

    _formatFeedbackContextLabel(ctx) {
        if (!ctx) return "Studio Practice";
        const instLabel = ctx.instrument === "ukulele"
            ? "Ukulele"
            : (ctx.instrument === "guitar"
                ? "Acoustic Guitar"
                : (ctx.instrument === "vocal" ? "Hindustani Vocal" : "Piano"));
        const bits = [instLabel];
        if (ctx.levelNumber) bits.push(`Level ${ctx.levelNumber}`);
        if (ctx.lessonTitle) bits.push(ctx.lessonTitle);
        if (ctx.partTitle && ctx.partTitle !== ctx.lessonTitle) {
            bits.push(ctx.partTitle);
        } else if (ctx.partType && ctx.partType !== "song") {
            bits.push(ctx.partType.charAt(0).toUpperCase() + ctx.partType.slice(1));
        }
        return bits.join(" · ");
    }

    _renderStarGroup(containerEl, selectedRating) {
        if (!containerEl) return;
        const val = Number(selectedRating) || 0;
        const buttons = containerEl.querySelectorAll("[data-feedback-star]");
        buttons.forEach((btn) => {
            const starNum = Number(btn.dataset.feedbackStar) || 0;
            const active = starNum > 0 && starNum <= val;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-checked", starNum === val ? "true" : "false");
        });
    }

    _renderTagGroup(containerEl, selectedTagsSet) {
        if (!containerEl) return;
        const buttons = containerEl.querySelectorAll("[data-feedback-tag]");
        buttons.forEach((btn) => {
            const tag = btn.dataset.feedbackTag || "";
            const selected = Boolean(selectedTagsSet && selectedTagsSet.has(tag));
            btn.classList.toggle("is-selected", selected);
            btn.setAttribute("aria-pressed", selected ? "true" : "false");
        });
    }

    _resetResultsFeedbackForm() {
        this._resultsFeedbackState = { rating: null, tags: new Set(), entryId: null };
        this._renderStarGroup(this.dom?.resultsFeedbackStars, null);
        this._renderTagGroup(this.dom?.resultsFeedbackTags, this._resultsFeedbackState.tags);
        if (this.dom?.resultsFeedbackComment) {
            this.dom.resultsFeedbackComment.value = "";
        }
        if (this.dom?.resultsFeedbackStatus) {
            this.dom.resultsFeedbackStatus.textContent = "";
            this.dom.resultsFeedbackStatus.classList.remove("is-saved", "is-hint");
        }
        if (this.dom?.btnSaveResultsFeedback) {
            this.dom.btnSaveResultsFeedback.textContent = "Save Feedback";
            this.dom.btnSaveResultsFeedback.classList.remove("is-saved");
            this.dom.btnSaveResultsFeedback.disabled = false;
        }
    }

    _markFeedbackDirty(surface) {
        const isResults = surface === "results";
        const state = isResults ? this._resultsFeedbackState : this._modalFeedbackState;
        const statusEl = isResults ? this.dom?.resultsFeedbackStatus : this.dom?.modalFeedbackStatus;
        const btnEl = isResults ? this.dom?.btnSaveResultsFeedback : this.dom?.btnSaveModalFeedback;
        if (statusEl) {
            statusEl.textContent = "";
            statusEl.classList.remove("is-saved", "is-hint");
        }
        if (btnEl) {
            btnEl.classList.remove("is-saved");
            btnEl.textContent = state?.entryId ? "Update Feedback" : "Save Feedback";
        }
    }

    async _submitFeedbackSurface(surface) {
        if (!this.feedbackManager) return;
        const isResults = surface === "results";
        const state = isResults ? this._resultsFeedbackState : this._modalFeedbackState;
        const commentEl = isResults ? this.dom?.resultsFeedbackComment : this.dom?.modalFeedbackComment;
        const statusEl = isResults ? this.dom?.resultsFeedbackStatus : this.dom?.modalFeedbackStatus;
        const btnEl = isResults ? this.dom?.btnSaveResultsFeedback : this.dom?.btnSaveModalFeedback;

        const comment = (commentEl?.value || "").trim();
        const rating = state?.rating || null;
        if (!rating && !comment) {
            if (statusEl) {
                statusEl.textContent = "Pick a star (1–5) or write a note";
                statusEl.classList.remove("is-saved");
                statusEl.classList.add("is-hint");
            }
            return;
        }

        const baseCtx = (isResults && this._lastCompletedSummary?.context)
            ? this._lastCompletedSummary.context
            : this._buildFeedbackContext(null, null, false);

        if (btnEl) {
            btnEl.disabled = true;
            btnEl.textContent = "Saving...";
        }

        const res = await this.feedbackManager.submitFeedback({
            ...baseCtx,
            id: state.entryId || undefined,
            source: isResults ? "completion_modal" : "mid_session_modal",
            rating,
            tags: Array.from(state.tags || []),
            comment
        });

        if (btnEl) {
            btnEl.disabled = false;
        }

        if (!res || !res.ok) {
            if (statusEl) {
                statusEl.textContent = res?.error || "Could not save feedback";
                statusEl.classList.remove("is-saved");
                statusEl.classList.add("is-hint");
            }
            if (btnEl) btnEl.textContent = "Save Feedback";
            return;
        }

        state.entryId = res.entry?.id || state.entryId;
        if (statusEl) {
            statusEl.textContent = res.savedRemote ? "Saved ✓" : "Saved locally ✓";
            statusEl.classList.remove("is-hint");
            statusEl.classList.add("is-saved");
        }
        if (btnEl) {
            btnEl.textContent = "Saved ✓";
            btnEl.classList.add("is-saved");
        }
        if (this._sessionFeedbackModalOpen) {
            this._renderRecentFeedbackList();
        }
        this._updateFeedbackDockButtonUI();
    }

    _updateFeedbackDockButtonUI() {
        const btn = this.dom?.btnOpenFeedback;
        if (!btn || !this.feedbackManager) return;
        const latest = this.activeCurriculumPartId
            ? this.feedbackManager.getLatestForPart(this.activeCurriculumPartId)
            : null;
        btn.classList.toggle("has-rated", Boolean(latest && latest.rating));
        btn.title = (latest && latest.rating)
            ? `Saved rating: ${latest.rating}/5 — click to add or update session feedback`
            : "Rate this lesson or share optional session feedback";
    }

    openSessionFeedbackModal() {
        if (!this.dom?.sessionFeedbackModal) return;
        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.ukuleleTuner && this.ukuleleTuner.isOpen) this.ukuleleTuner.close();
        if (this.guitarTuner && this.guitarTuner.isOpen) this.guitarTuner.close();
        if (this.audioSyncModal && this.audioSyncModal.isOpen) this.audioSyncModal.close();
        if (this.trainer && this.trainer.isOpen) this.trainer.close();
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeFingerLegendPopover();
        this.hideTempoAssistToast({ reason: "modal_open" });
        this.closeModal();

        const ctx = this._buildFeedbackContext(null, null, false);
        this._modalFeedbackState = { rating: null, tags: new Set(), entryId: null };
        this._renderStarGroup(this.dom.modalFeedbackStars, null);
        this._renderTagGroup(this.dom.modalFeedbackTags, this._modalFeedbackState.tags);
        if (this.dom.modalFeedbackComment) {
            this.dom.modalFeedbackComment.value = "";
        }
        if (this.dom.modalFeedbackStatus) {
            this.dom.modalFeedbackStatus.textContent = "";
            this.dom.modalFeedbackStatus.classList.remove("is-saved", "is-hint");
        }
        if (this.dom.btnSaveModalFeedback) {
            this.dom.btnSaveModalFeedback.textContent = "Save Feedback";
            this.dom.btnSaveModalFeedback.classList.remove("is-saved");
            this.dom.btnSaveModalFeedback.disabled = false;
        }
        if (this.dom.feedbackModalContext) {
            this.dom.feedbackModalContext.textContent = this._formatFeedbackContextLabel(ctx);
        }
        if (this.dom.btnExportFeedbackJson && this.feedbackManager) {
            this.dom.btnExportFeedbackJson.href = this.feedbackManager.getExportUrl();
        }

        this._sessionFeedbackModalOpen = true;
        this.dom.sessionFeedbackModal.style.display = "flex";
        this._renderRecentFeedbackList();
        this.feedbackManager?.loadFeedback().then(() => {
            if (this._sessionFeedbackModalOpen) {
                this._renderRecentFeedbackList();
            }
        }).catch(() => {});
    }

    closeSessionFeedbackModal() {
        this._sessionFeedbackModalOpen = false;
        if (this.dom && this.dom.sessionFeedbackModal) {
            this.dom.sessionFeedbackModal.style.display = "none";
        }
    }

    _renderRecentFeedbackList() {
        const listEl = this.dom?.feedbackRecentList;
        const summaryEl = this.dom?.feedbackRecentSummary;
        if (!listEl || !this.feedbackManager) return;

        const entries = this.feedbackManager.getEntries({ limit: 8 });
        const summary = this.feedbackManager.getSummary();

        if (summaryEl) {
            if (summary.totalCount === 0) {
                summaryEl.textContent = "No entries yet";
            } else {
                const avgText = summary.averageRating !== null
                    ? ` · Avg ★ ${summary.averageRating}/5`
                    : "";
                summaryEl.textContent = `${summary.totalCount} ${summary.totalCount === 1 ? "entry" : "entries"}${avgText}`;
            }
        }

        if (entries.length === 0) {
            listEl.innerHTML = `<div class="feedback-recent-empty">Your saved ratings and notes appear here and export cleanly as JSON.</div>`;
            return;
        }

        listEl.innerHTML = entries.map((item) => {
            const title = item.lessonTitle || item.partTitle || "Practice Session";
            const inst = item.instrument ? item.instrument.charAt(0).toUpperCase() + item.instrument.slice(1) : "Piano";
            const lvTag = item.levelNumber ? `Lv ${item.levelNumber}` : "Studio";
            const partTag = item.partType ? ` · ${item.partType}` : "";
            const starsHtml = item.rating
                ? `<span class="feedback-recent-item-stars" aria-label="${item.rating} of 5 stars">${"★".repeat(item.rating)} ${item.rating}/5</span>`
                : `<span class="feedback-recent-item-stars">Note</span>`;
            const tagsHtml = Array.isArray(item.tags) && item.tags.length > 0
                ? item.tags.map((t) => `<span class="feedback-recent-tag">${escapeHtml(t)}</span>`).join("")
                : "";
            const commentHtml = item.comment
                ? `<p class="feedback-recent-item-comment">${escapeHtml(item.comment)}</p>`
                : "";
            const dateStr = item.timestamp ? String(item.timestamp).slice(0, 10) : "";
            return `
                <div class="feedback-recent-item">
                    <div class="feedback-recent-item-top">
                        <span class="feedback-recent-item-title">${escapeHtml(title)}</span>
                        ${starsHtml}
                    </div>
                    <div class="feedback-recent-item-meta">
                        <span>${escapeHtml(inst)} · ${escapeHtml(lvTag)}${escapeHtml(partTag)}</span>
                        ${dateStr ? `<span>· ${escapeHtml(dateStr)}</span>` : ""}
                        ${tagsHtml}
                    </div>
                    ${commentHtml}
                </div>
            `;
        }).join("");
    }

    bindSessionFeedbackEvents() {
        const wireStarGroup = (containerEl, surface) => {
            if (!containerEl) return;
            const getState = () => (surface === "results" ? this._resultsFeedbackState : this._modalFeedbackState);
            const setStar = (starNum) => {
                const st = getState();
                st.rating = Math.max(1, Math.min(5, starNum));
                this._renderStarGroup(containerEl, st.rating);
                this._markFeedbackDirty(surface);
            };
            containerEl.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-feedback-star]");
                if (!btn) return;
                setStar(Number(btn.dataset.feedbackStar) || 1);
            });
            containerEl.addEventListener("keydown", (e) => {
                const st = getState();
                const cur = st.rating || 0;
                if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                    e.preventDefault();
                    const next = Math.min(5, cur + 1);
                    setStar(next);
                    containerEl.querySelector(`[data-feedback-star="${next}"]`)?.focus();
                } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                    e.preventDefault();
                    const prev = Math.max(1, cur > 1 ? cur - 1 : 1);
                    setStar(prev);
                    containerEl.querySelector(`[data-feedback-star="${prev}"]`)?.focus();
                } else if (/^[1-5]$/.test(e.key)) {
                    e.preventDefault();
                    const n = Number(e.key);
                    setStar(n);
                    containerEl.querySelector(`[data-feedback-star="${n}"]`)?.focus();
                }
            });
        };

        const wireTagGroup = (containerEl, surface) => {
            if (!containerEl) return;
            containerEl.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-feedback-tag]");
                if (!btn) return;
                const tag = btn.dataset.feedbackTag;
                if (!tag) return;
                const st = surface === "results" ? this._resultsFeedbackState : this._modalFeedbackState;
                if (st.tags.has(tag)) {
                    st.tags.delete(tag);
                } else {
                    st.tags.add(tag);
                }
                this._renderTagGroup(containerEl, st.tags);
                this._markFeedbackDirty(surface);
            });
        };

        // Surface A: Inline Results / Completion Modal Feedback
        wireStarGroup(this.dom.resultsFeedbackStars, "results");
        wireTagGroup(this.dom.resultsFeedbackTags, "results");
        this.dom.resultsFeedbackComment?.addEventListener("input", () => this._markFeedbackDirty("results"));
        this.dom.btnSaveResultsFeedback?.addEventListener("click", () => this._submitFeedbackSurface("results"));

        // Surface B: Anytime Mid-Session Feedback Button & Modal
        this.dom.btnOpenFeedback?.addEventListener("click", () => this.openSessionFeedbackModal());
        this.dom.btnCloseSessionFeedback?.addEventListener("click", () => this.closeSessionFeedbackModal());
        this.dom.sessionFeedbackModal?.addEventListener("click", (e) => {
            if (e.target === this.dom.sessionFeedbackModal) {
                this.closeSessionFeedbackModal();
            }
        });
        wireStarGroup(this.dom.modalFeedbackStars, "modal");
        wireTagGroup(this.dom.modalFeedbackTags, "modal");
        this.dom.modalFeedbackComment?.addEventListener("input", () => this._markFeedbackDirty("modal"));
        this.dom.btnSaveModalFeedback?.addEventListener("click", () => this._submitFeedbackSurface("modal"));
    }

    bindNavigationAndCatalogEvents() {
        // Header Brand, 4-Way Instrument Switcher & Primary View Switcher
        this.dom.btnBrandHome?.addEventListener("click", () => this.switchView("home"));
        this.dom.btnInstrumentPiano?.addEventListener("click", () => this.setInstrument("piano"));
        this.dom.btnInstrumentUkulele?.addEventListener("click", () => this.setInstrument("ukulele"));
        this.dom.btnInstrumentGuitar?.addEventListener("click", () => this.setInstrument("guitar"));
        this.dom.btnInstrumentVocal?.addEventListener("click", () => this.setInstrument("vocal"));
        this.dom.navBtnHome?.addEventListener("click", () => this.switchView("home"));
        this.dom.navBtnLearn?.addEventListener("click", () => this.switchView("learn"));
        this.dom.navBtnSongs?.addEventListener("click", () => this.switchView("songs"));
        this.dom.navBtnStudio?.addEventListener("click", () => this.switchView("studio"));
        this.dom.headerGamificationPill?.addEventListener("click", () => {
            this.switchView(this.currentView === "home" ? "learn" : "home");
        });

        // Vocal Studio Voice Preset, Tonic Sa & Tuning Controls
        this.dom.btnVoiceMale?.addEventListener("click", () => {
            const maleSa = VOICE_PRESETS.male?.defaultSaMidi || 49;
            this.setVocalConfig({ voiceType: "male", saMidi: maleSa });
        });
        this.dom.btnVoiceFemale?.addEventListener("click", () => {
            const femaleSa = VOICE_PRESETS.female?.defaultSaMidi || 56;
            this.setVocalConfig({ voiceType: "female", saMidi: femaleSa });
        });
        this.dom.vocalSaSelect?.addEventListener("change", (e) => {
            const nextSa = parseInt(e.target.value, 10);
            if (Number.isFinite(nextSa)) {
                this.setVocalConfig({ saMidi: nextSa });
            }
        });
        this.dom.btnVocalTuningToggle?.addEventListener("click", () => {
            const nextTuning = this.vocalConfig.tuningSystem === "12tet" ? "just" : "12tet";
            this.setVocalConfig({ tuningSystem: nextTuning });
        });

        // Studio Curriculum Breadcrumb Controls
        this.dom.btnBackToLearn?.addEventListener("click", () => this.switchView("learn"));
        this.dom.btnStudioNextPart?.addEventListener("click", () => {
            if (!this.activeCurriculumPartId) return;
            const next = this.getActiveNextPart(this.activeCurriculumPartId);
            if (next && next.part) {
                this.startCurriculumPart(next.part.id);
            }
        });
        this.dom.btnStudioFreeMode?.addEventListener("click", () => {
            this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
            if (this.game.isPlaying) {
                this.game.pause();
                if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
            }
            this.activeCurriculumPartId = null;
            const fallbackSongId = this.dom.songSelect?.value || this.getActiveSongs()[0]?.id;
            if (fallbackSongId) {
                this.loadSongById(fallbackSongId, { activeHands: { left: true, right: true } });
            }
            this.updateStudioCurriculumBar();
            this.renderer.resize();
            this.game.renderCurrentFrame();
        });

        // Pause-on-Open Studio Settings & Tools Overlay Triggers
        this.dom.btnOpenStudioSettings?.addEventListener("click", () => this.openStudioSettingsModal());
        this.dom.studioVocalSaPill?.addEventListener("click", () => this.openStudioSettingsModal());
        this.dom.btnCloseStudioSettings?.addEventListener("click", () => {
            this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        });
        this.dom.btnStudioSettingsDone?.addEventListener("click", () => {
            this.closeStudioSettingsModal({ resumeIfWasPlaying: true });
        });
        this.dom.studioSettingsModal?.addEventListener("click", (e) => {
            if (e.target === this.dom.studioSettingsModal) {
                this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
            }
        });
        this.dom.btnSettingsVocalToggle?.addEventListener("click", () => {
            this.toggleDemoVocalStem();
        });

        // Dedicated Interactive Fretboard Lab Triggers (Guitar & Ukulele)
        this.dom.btnOpenFretboardLab?.addEventListener("click", () => {
            this.openFretboardLab(null);
        });
        this.dom.btnHomeOpenFretboard?.addEventListener("click", () => {
            this.openFretboardLab(null);
        });
        this.dom.btnCloseFretboardLab?.addEventListener("click", () => {
            this.closeFretboardLab();
        });
        this.dom.btnFretboardLabStrum?.addEventListener("click", () => {
            this._auditionFretboardLabChord();
        });
        this.dom.fretboardLabChordChips?.addEventListener("click", (e) => {
            const chip = e.target?.closest ? e.target.closest("[data-lab-chord]") : null;
            if (!chip) return;
            const sym = chip.dataset.labChord || "";
            this._selectFretboardLabChord(sym || null);
        });

        // Calm Conservatory Slow-Down Tempo Assist Toast Actions
        this.dom.btnTempoAssistDecrease?.addEventListener("click", () => {
            this.applyTempoAssistSlowDown();
        });
        this.dom.btnTempoAssistKeep?.addEventListener("click", () => {
            this.keepTempoAssist();
        });
        this.dom.btnTempoAssistSuppress?.addEventListener("click", () => {
            this.suppressTempoAssistForCurrentSong();
        });

        // Home View Hero & Quick-Utility Actions
        const launchContinueLesson = () => {
            const target = this.getActiveProgress().getContinueLearning();
            if (target && target.part) {
                this.startCurriculumPart(target.part.id);
            } else {
                const allParts = this.getActiveAllCurriculumParts();
                if (allParts.length > 0) {
                    this.startCurriculumPart(allParts[0].part.id);
                } else {
                    this.switchView("learn");
                }
            }
        };

        this.dom.btnContinueLesson?.addEventListener("click", launchContinueLesson);
        this.dom.btnLearnContinue?.addEventListener("click", launchContinueLesson);
        this.dom.heroCardLearn?.addEventListener("click", () => this.switchView("learn"));
        this.dom.heroCardSongs?.addEventListener("click", () => this.switchView("songs"));
        this.dom.btnHomeOpenStudio?.addEventListener("click", () => {
            if (this.activeCurriculumPartId) {
                this.activeCurriculumPartId = null;
                const songId = this.dom.songSelect?.value || this.getActiveSongs()[0]?.id;
                if (songId) {
                    this.loadSongById(songId, { activeHands: { left: true, right: true } });
                }
            }
            this.switchView("studio");
        });
        this.dom.btnHomeOpenImport?.addEventListener("click", () => this.openModal());
        this.dom.btnHomeOpenTuner?.addEventListener("click", () => this.openActiveInstrumentTuner());
        this.dom.btnLearnOpenTuner?.addEventListener("click", () => this.openActiveInstrumentTuner());
        this.dom.btnHomeOpenTrainer?.addEventListener("click", () => {
            if (this.game.isPlaying) {
                this.game.pause();
                if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
            }
            this.clearToasts();
            this.trainer.open();
        });

        // Studio Real-Song Part Switcher, Chord Guide Pill & Vocal Toggle
        this.dom.studioDemoPartSwitcher?.addEventListener("click", (e) => {
            const demoBtn = e.target.closest("[data-practice-demo-part]");
            if (!demoBtn) return;
            const partId = demoBtn.dataset.practiceDemoPart;
            if (partId && partId !== this.activeCurriculumPartId) {
                this.startCurriculumPart(partId);
            }
        });

        this.dom.btnStudioChordGuide?.addEventListener("click", () => {
            const sym = this.dom.btnStudioChordGuide?.dataset?.chordSymbol;
            if (!sym || this.isVocalMode()) return;
            const lv = Number(this.dom.btnStudioChordGuide?.dataset?.chordLevel) || null;
            const lo = Number(this.dom.btnStudioChordGuide?.dataset?.chordLesson) || null;
            this.openChordUnlockModal(this.activeInstrument, sym, {
                levelNum: lv,
                lessonOrder: lo,
                autoTriggered: false
            });
        });

        this.dom.btnStudioVocalToggle?.addEventListener("click", () => {
            this.toggleDemoVocalStem();
        });

        this.dom.btnTimingDriftSync?.addEventListener("click", () => {
            this.openAudioSyncModal();
        });

        this.dom.btnTimingDriftDismiss?.addEventListener("click", () => {
            this.dismissTimingDriftToast();
        });

        this.dom.levelTabsRail?.addEventListener("click", (e) => {
            const tabBtn = e.target.closest("[data-level-num]");
            if (!tabBtn) return;
            this.selectedLevelNumber = Number(tabBtn.dataset.levelNum) || 1;
            this.selectedLevelByInstrument[this.activeInstrument] = this.selectedLevelNumber;
            this.renderLearnView();
        });

        this.dom.lessonsListContainer?.addEventListener("click", (e) => {
            const chordGuideBtn = e.target.closest("[data-open-chord-guide]");
            if (chordGuideBtn) {
                e.stopPropagation();
                const sym = chordGuideBtn.dataset.openChordGuide;
                if (sym && !this.isVocalMode()) {
                    const lv = Number(chordGuideBtn.dataset.chordLevel) || null;
                    const lo = Number(chordGuideBtn.dataset.chordLesson) || null;
                    this.openChordUnlockModal(this.activeInstrument, sym, {
                        levelNum: lv,
                        lessonOrder: lo,
                        autoTriggered: false
                    });
                }
                return;
            }

            const jumpActiveBtn = e.target.closest("[data-jump-active-levels]");
            if (jumpActiveBtn) {
                e.stopPropagation();
                const activeProgress = this.getActiveProgress();
                const curr = this.getActiveCurriculum();
                const activeLevels = Array.isArray(curr)
                    ? curr.filter((lv) => lv && !lv.comingSoon && Array.isArray(lv.lessons) && lv.lessons.length > 0)
                    : [];
                let targetLv = 1;
                if (activeLevels.length > 0) {
                    const firstIncomplete = activeLevels.find((lv) => {
                        const prog = activeProgress?.getLevelProgress ? activeProgress.getLevelProgress(lv.level) : null;
                        return !prog || !prog.completed;
                    });
                    targetLv = firstIncomplete
                        ? firstIncomplete.level
                        : activeLevels[activeLevels.length - 1].level;
                }
                this.selectedLevelNumber = targetLv;
                this.selectedLevelByInstrument[this.activeInstrument] = targetLv;
                this.renderLearnView();
                if (this.dom.viewLearn) this.dom.viewLearn.scrollTop = 0;
                return;
            }

            const openFeedbackBtn = e.target.closest("[data-open-feedback-modal]");
            if (openFeedbackBtn) {
                e.stopPropagation();
                this.openSessionFeedbackModal();
                return;
            }

            const togglePartBtn = e.target.closest("[data-toggle-part]");
            if (togglePartBtn) {
                e.stopPropagation();
                const partId = togglePartBtn.dataset.togglePart;
                const res = this.progress.toggleManualComplete(partId, "part");
                this.refreshAllGamificationUI();
                if (res) {
                    this.showToast(
                        res.completed ? "Marked lesson part complete." : "Unmarked lesson part.",
                        "success"
                    );
                }
                return;
            }

            const practiceBtn = e.target.closest("[data-practice-part]");
            if (practiceBtn) {
                e.stopPropagation();
                this.startCurriculumPart(practiceBtn.dataset.practicePart);
                return;
            }

            const collapseHeader = e.target.closest("[data-toggle-lesson-collapse]");
            if (collapseHeader) {
                const lessonId = collapseHeader.dataset.toggleLessonCollapse;
                const currentlyCollapsed = collapseHeader.dataset.isCollapsed === "1";
                const nextCollapsed = !currentlyCollapsed;
                if (this._userToggledLessonIds) {
                    this._userToggledLessonIds.set(lessonId, nextCollapsed);
                }
                if (nextCollapsed) {
                    this.collapsedLessonIds.add(lessonId);
                } else {
                    this.collapsedLessonIds.delete(lessonId);
                }
                this.renderLearnView();
            }
        });

        // Songs View Filter, Search, Import & Card Delegation
        const filterButtons = [
            this.dom.songsFilterAll,
            this.dom.songsFilterCompleted,
            this.dom.songsFilterInProgress
        ].filter(Boolean);

        filterButtons.forEach((btn) => {
            btn.addEventListener("click", () => {
                this.songsFilter = btn.dataset.filter || "all";
                filterButtons.forEach((b) => b.classList.toggle("active", b === btn));
                this.renderSongsView();
            });
        });

        this.dom.songsSearchInput?.addEventListener("input", (e) => {
            this.songsSearchQuery = e.target.value || "";
            this.renderSongsView();
        });

        this.dom.btnSongsImport?.addEventListener("click", () => this.openModal());

        this.dom.songsGridContainer?.addEventListener("click", (e) => {
            const toggleSongBtn = e.target.closest("[data-toggle-song]");
            if (toggleSongBtn) {
                e.stopPropagation();
                const songId = toggleSongBtn.dataset.toggleSong;
                const res = this.progress.toggleManualComplete(songId, "song");
                this.refreshAllGamificationUI();
                if (res) {
                    this.showToast(
                        res.completed ? "Marked piece complete." : "Unmarked piece.",
                        "success"
                    );
                }
                return;
            }

            const playSongBtn = e.target.closest("[data-play-song]");
            if (playSongBtn) {
                this.startSongPlayAlong(playSongBtn.dataset.playSong);
            }
        });

        // Completion Modal Actions
        this.dom.btnCloseCompletion?.addEventListener("click", () => this.closeCompletionModal());
        this.dom.completionModal?.addEventListener("click", (e) => {
            if (e.target === this.dom.completionModal) this.closeCompletionModal();
        });
        this.dom.btnCompBack?.addEventListener("click", () => {
            const dest = this.activeCurriculumPartId ? "learn" : "songs";
            this.closeCompletionModal();
            this.switchView(dest);
        });
        this.dom.btnCompReplay?.addEventListener("click", () => {
            this.closeCompletionModal();
            this.game.restart();
            this.updateTimelineUI(this.game.currentTime, this.game.songDuration);
            this.synth.init();
            this.game.play();
            if (!this._isAudioLoading && !this.game.isLoadingPlayback && this.dom.playIcon) {
                this.dom.playIcon.textContent = this.game.isPlaying ? "⏸" : "▶";
            }
        });
        this.dom.btnCompNextPart?.addEventListener("click", () => {
            const nextId = this.dom.btnCompNextPart?.dataset.nextPartId;
            if (nextId) {
                this.startCurriculumPart(nextId);
            }
        });
    }

    /* ======================================================================
       Studio Playback, Audio Split & Score Loading
       ====================================================================== */

    loadSongById(songId, options = {}) {
        const pool = this.getActiveSongs();
        const rawSong = pool.find((s) => s.id === songId)
            || this.songs.find((s) => s.id === songId)
            || pool[0];
        if (!rawSong) return;

        this.currentRawSongId = rawSong.id;
        const playableSong = this.getPlayableSongForInstrument(rawSong, this.activeInstrument);
        if (!playableSong) return;

        if (this.dom.songSelect) {
            this.dom.songSelect.title = rawSong.artist ? `${rawSong.title} — ${rawSong.artist}` : rawSong.title;
        }
        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.hideTempoAssistToast({ reason: "song_change" });
        this.game.setTempoMultiplier(1.0);
        this.game.loadSong(playableSong, options);
        if (this.game && typeof this.game.setCurrentSongAssistKey === "function") {
            this.game.setCurrentSongAssistKey(this.activeCurriculumPartId || playableSong?.id || playableSong?.title || "default");
        }
        this._prepareSessionRecorder();
        this.updateHandToggleUI(this.game.getActiveHands());
        this.updateStudioStrumPatternIndicator();

        if (this.dom.tempoSlider) {
            this.dom.tempoSlider.value = Math.round(playableSong.bpm || 100);
        }
        if (this.dom.presetPills) {
            this.dom.presetPills.forEach((p) => {
                p.classList.toggle("active", p.dataset.mult === "1.0");
            });
        }
        this.updateTempoUI();
        this._lastLyricKey = null;
        this._lastLyricProgressStr = null;
        this._syncLyricsForTime(this.game.currentTime);
        this.updateSpeakerSafePillUI();
        this._updateFeedbackDockButtonUI();
        this.updatePlayLoadingUI(false);
        if (this.dom.playIcon) {
            this.dom.playIcon.textContent = "▶";
        }
    }

    _computeLyricStateAtTime(lyrics, timeSec) {
        if (!Array.isArray(lyrics) || lyrics.length === 0) {
            return {
                activeIndex: -1,
                displayIndex: -1,
                current: null,
                displayLine: null,
                next: null,
                hasLyrics: false,
                phase: "hidden",
                isSinging: false,
                progress: 0
            };
        }

        const t = Number.isFinite(Number(timeSec)) ? Number(timeSec) : 0;
        let activeIndex = -1;
        let nextIndex = -1;
        let prevIndex = -1;

        for (let i = 0; i < lyrics.length; i++) {
            const line = lyrics[i];
            const start = Number(line.time ?? line.t ?? 0);
            const rawEnd = Number(line.endTime ?? line.end ?? (start + 3.0));
            const end = Math.max(start + 0.1, rawEnd);
            if (t >= start && t <= end) {
                activeIndex = i;
                nextIndex = i + 1 < lyrics.length ? i + 1 : -1;
                break;
            }
            if (end < t) {
                prevIndex = i;
            } else if (start > t && nextIndex === -1) {
                nextIndex = i;
            }
        }

        if (activeIndex >= 0) {
            const line = lyrics[activeIndex];
            const start = Number(line.time ?? line.t ?? 0);
            const end = Math.max(start + 0.1, Number(line.endTime ?? line.end ?? (start + 3.0)));
            const progress = Math.max(0, Math.min(1, (t - start) / (end - start)));
            return {
                activeIndex,
                displayIndex: activeIndex,
                current: line,
                displayLine: line,
                next: nextIndex >= 0 ? lyrics[nextIndex] : null,
                hasLyrics: true,
                phase: "singing",
                isSinging: true,
                progress
            };
        }

        // Graceful completion hold right after a line finishes singing so the final syllable stays lit
        if (prevIndex >= 0) {
            const prevLine = lyrics[prevIndex];
            const prevEnd = Math.max(
                Number(prevLine.time ?? prevLine.t ?? 0) + 0.1,
                Number(prevLine.endTime ?? prevLine.end ?? 0)
            );
            const nextLine = nextIndex >= 0 ? lyrics[nextIndex] : null;
            const nextStart = nextLine ? Number(nextLine.time ?? nextLine.t ?? Infinity) : Infinity;
            const gapToNext = Number.isFinite(nextStart) ? Math.max(0, nextStart - prevEnd) : 1.2;
            const holdDur = nextLine ? Math.min(0.45, gapToNext * 0.5) : 0.60;
            if (t - prevEnd <= holdDur) {
                return {
                    activeIndex: prevIndex,
                    displayIndex: prevIndex,
                    current: prevLine,
                    displayLine: prevLine,
                    next: nextLine,
                    hasLyrics: true,
                    phase: "complete",
                    isSinging: false,
                    progress: 1
                };
            }
        }

        if (nextIndex >= 0) {
            return {
                activeIndex: -1,
                displayIndex: nextIndex,
                current: null,
                displayLine: lyrics[nextIndex],
                next: null,
                hasLyrics: true,
                phase: "preview",
                isSinging: false,
                progress: 0
            };
        }

        return {
            activeIndex: -1,
            displayIndex: -1,
            current: null,
            displayLine: null,
            next: null,
            hasLyrics: true,
            phase: "outro",
            isSinging: false,
            progress: 0
        };
    }

    _syncLyricsForTime(timeSec) {
        const song = this.game?.song;
        const lyrics = Array.isArray(song?.lyrics) ? song.lyrics : [];
        if (this.isVocalMode() || lyrics.length === 0) {
            this.updateStudioLyricsUI({
                activeIndex: -1,
                displayIndex: -1,
                current: null,
                displayLine: null,
                next: null,
                hasLyrics: false,
                phase: "hidden",
                isSinging: false,
                progress: 0
            });
            return;
        }
        const gameState = (this.game && typeof this.game.getActiveLyricState === "function")
            ? this.game.getActiveLyricState()
            : null;
        if (
            gameState &&
            gameState.hasLyrics &&
            typeof gameState.phase === "string" &&
            Number.isFinite(gameState.progress) &&
            (timeSec === undefined || !Number.isFinite(Number(timeSec)) || Math.abs(Number(timeSec) - (this.game?.currentTime ?? 0)) <= 0.02)
        ) {
            this.updateStudioLyricsUI(gameState);
            return;
        }
        this.updateStudioLyricsUI(this._computeLyricStateAtTime(lyrics, timeSec));
    }

    updateStudioLyricsUI(lyricState) {
        const bar = this.dom?.studioLyricsBar;
        if (!bar) return;
        const wasVisible = bar.style.display !== "none";

        if (this.isVocalMode() || !lyricState || !lyricState.hasLyrics) {
            if (this._lastLyricKey !== "HIDDEN") {
                bar.style.display = "none";
                bar.parentElement?.classList?.remove("has-lyrics");
                bar.classList?.remove("is-singing", "is-karaoke-sweep", "is-preview", "is-line-complete", "is-outro");
                if (this.dom.studioLyricsCurrent) {
                    this.dom.studioLyricsCurrent.textContent = "";
                    this.dom.studioLyricsCurrent.style?.setProperty?.("--lyric-progress", "0%");
                }
                if (this.dom.studioLyricsTranslation) {
                    this.dom.studioLyricsTranslation.textContent = "";
                    this.dom.studioLyricsTranslation.style.display = "none";
                }
                if (this.dom.studioLyricsNext) {
                    this.dom.studioLyricsNext.textContent = "";
                    this.dom.studioLyricsNext.style.display = "none";
                }
                this._lastLyricKey = "HIDDEN";
                this._lastLyricProgressStr = null;
                this._syncStageBottomBarOffset();
                if (wasVisible && typeof this._handleStudioResize === "function") {
                    this._handleStudioResize();
                }
            }
            return;
        }

        const cur = lyricState.current || null;
        const nxt = lyricState.next || null;
        const displayLine = lyricState.displayLine !== undefined ? lyricState.displayLine : (cur || nxt || null);
        const phase = typeof lyricState.phase === "string"
            ? lyricState.phase
            : (cur ? "singing" : (nxt ? "preview" : "outro"));
        const isSinging = phase === "singing";
        const isComplete = phase === "complete";
        const isPreview = phase === "preview";
        const isOutro = phase === "outro";
        let progress = 0;
        if (Number.isFinite(Number(lyricState.progress))) {
            progress = Math.max(0, Math.min(1, Number(lyricState.progress)));
        } else if (isComplete) {
            progress = 1;
        } else if (isSinging && cur) {
            const tNow = Number.isFinite(Number(this.game?.currentTime)) ? Number(this.game.currentTime) : 0;
            const s = Number(cur.time ?? cur.t ?? 0);
            const e = Math.max(s + 0.1, Number(cur.endTime ?? cur.end ?? (s + 3.0)));
            progress = Math.max(0, Math.min(1, (tNow - s) / (e - s)));
        }

        const primaryText = displayLine ? (displayLine.text || "") : (isOutro ? "Instrumental Outro" : "");
        const translationText = displayLine && displayLine.translation ? String(displayLine.translation).trim() : "";
        const nextText = (isSinging || isComplete) && nxt?.text ? `Next: ${nxt.text}` : "";

        const key = `${phase}|${lyricState.displayIndex ?? lyricState.activeIndex}|${primaryText}|${translationText}|${nextText}`;
        const keyChanged = this._lastLyricKey !== key;
        if (keyChanged) {
            this._lastLyricKey = key;

            bar.style.display = "flex";
            bar.parentElement?.classList?.add("has-lyrics");
            bar.classList?.add("is-karaoke-sweep");
            bar.classList?.toggle("is-singing", isSinging);
            bar.classList?.toggle("is-line-complete", isComplete);
            bar.classList?.toggle("is-preview", isPreview);
            bar.classList?.toggle("is-outro", isOutro);

            if (this.dom.studioLyricsCurrent && this.dom.studioLyricsCurrent.textContent !== primaryText) {
                this.dom.studioLyricsCurrent.textContent = primaryText;
            }
            if (this.dom.studioLyricsTranslation) {
                this.dom.studioLyricsTranslation.textContent = translationText;
                this.dom.studioLyricsTranslation.style.display = translationText ? "" : "none";
            }
            if (this.dom.studioLyricsNext) {
                this.dom.studioLyricsNext.textContent = nextText;
                this.dom.studioLyricsNext.style.display = nextText ? "" : "none";
            }
        }

        // Smooth 60 FPS constant-speed karaoke sweep via single CSS custom property (zero layout thrash)
        const pctStr = `${(progress * 100).toFixed(2)}%`;
        if (this.dom.studioLyricsCurrent && this._lastLyricProgressStr !== pctStr) {
            this._lastLyricProgressStr = pctStr;
            this.dom.studioLyricsCurrent.style?.setProperty?.("--lyric-progress", pctStr);
        }

        if (!wasVisible && typeof this._handleStudioResize === "function") {
            this._handleStudioResize();
        } else if (keyChanged) {
            this._syncStageBottomBarOffset();
        }
    }

    updateSpeakerSafePillUI(backingState = null) {
        const pill = this.dom?.studioSpeakerSafePill;
        if (!pill) return;
        const wasVisible = pill.style.display !== "none";
        const bottomBar = pill.parentElement || null;

        const song = this.game?.song;
        const hasVocalStem = Boolean(song?.backingConfig?.vocalStemUrl);
        if (this.isVocalMode() || !hasVocalStem) {
            pill.style.display = "none";
            pill.classList?.remove("is-speaker-safe", "is-vocal-muted");
            bottomBar?.classList?.remove("has-speaker-pill");
            if (this.dom?.settingsVocalStemRow) {
                this.dom.settingsVocalStemRow.style.display = "none";
            }
            this._syncStageBottomBarOffset();
            if (wasVisible && typeof this._handleStudioResize === "function") {
                this._handleStudioResize();
            }
            return;
        }

        const state = backingState
            || (this.game && typeof this.game.getBackingAudioState === "function"
                ? this.game.getBackingAudioState()
                : null);

        const routeType = state?.outputRouteType || this._activeOutputRouteType || "speaker";
        const micListening = Boolean(state?.micActive ?? this.mic?.isListening);
        const vocalEnabled = state?.vocalStemEnabled !== undefined
            ? Boolean(state.vocalStemEnabled)
            : Boolean(this._userVocalStemEnabled);
        const speakerSafeActive = state?.vocalMutedBySpeakerSafe !== undefined
            ? Boolean(state.vocalMutedBySpeakerSafe)
            : (routeType === "speaker" && micListening && !state?.vocalUserOverride);
        const vocalAudible = vocalEnabled && !speakerSafeActive;

        let routeDetailText;
        if (speakerSafeActive) {
            routeDetailText = "Speaker-Safe · Vocals auto-muted for mic (use headphones)";
        } else if (routeType === "bluetooth") {
            routeDetailText = vocalAudible
                ? "Bluetooth Headphones · Studio Vocals"
                : "Bluetooth Headphones · Band Only";
        } else if (routeType === "headphones") {
            routeDetailText = vocalAudible
                ? "Wired Headphones · Studio Vocals"
                : "Wired Headphones · Band Only";
        } else {
            routeDetailText = vocalAudible
                ? "Studio Backing + Vocals · Headphones recommended"
                : "Studio Band Only · Vocals muted";
        }

        pill.style.display = "inline-flex";
        pill.classList?.toggle("is-speaker-safe", speakerSafeActive);
        pill.classList?.toggle("is-vocal-muted", !vocalAudible);
        pill.title = routeDetailText;
        bottomBar?.classList?.add("has-speaker-pill");

        if (this.dom.studioSpeakerSafeText) {
            this.dom.studioSpeakerSafeText.textContent = speakerSafeActive ? "Speaker-Safe" : "";
        }

        const toggleTitle = speakerSafeActive
            ? "Vocals auto-muted in Speaker Mic mode — click to force vocals ON"
            : (vocalAudible
                ? "Mute singing vocal stem (keep band & synced lyrics running)"
                : "Unmute singing vocal stem");

        if (this.dom.btnStudioVocalToggle) {
            this.dom.btnStudioVocalToggle.classList?.toggle("active", vocalAudible);
            this.dom.btnStudioVocalToggle.setAttribute("aria-pressed", vocalAudible ? "true" : "false");
            this.dom.btnStudioVocalToggle.title = toggleTitle;
        }
        if (this.dom.studioVocalToggleBadge) {
            this.dom.studioVocalToggleBadge.textContent = vocalAudible ? "ON" : "OFF";
        }

        // Mirror vocal stem route status & toggle inside Studio Settings -> Audio & Mix
        if (this.dom?.settingsVocalStemRow) {
            this.dom.settingsVocalStemRow.style.display = "flex";
        }
        if (this.dom?.settingsVocalRouteText) {
            this.dom.settingsVocalRouteText.textContent = routeDetailText;
        }
        if (this.dom?.btnSettingsVocalToggle) {
            this.dom.btnSettingsVocalToggle.classList?.toggle("active", vocalAudible);
            this.dom.btnSettingsVocalToggle.setAttribute("aria-pressed", vocalAudible ? "true" : "false");
            this.dom.btnSettingsVocalToggle.title = toggleTitle;
        }
        if (this.dom?.settingsVocalToggleBadge) {
            this.dom.settingsVocalToggleBadge.textContent = vocalAudible ? "ON" : "OFF";
        }

        this._syncStageBottomBarOffset();
        if (!wasVisible && typeof this._handleStudioResize === "function") {
            this._handleStudioResize();
        }
    }

    toggleDemoVocalStem() {
        const state = this.game && typeof this.game.getBackingAudioState === "function"
            ? this.game.getBackingAudioState()
            : null;
        const currentlyAudible = state
            ? (Boolean(state.vocalStemEnabled) && !Boolean(state.vocalMutedBySpeakerSafe))
            : Boolean(this._userVocalStemEnabled);
        const nextEnabled = !currentlyAudible;

        this._userVocalStemEnabled = nextEnabled;
        if (this.game && typeof this.game.setVocalStemEnabled === "function") {
            this.game.setVocalStemEnabled(nextEnabled);
        }
        this.updateSpeakerSafePillUI();
        this.showToast(
            nextEnabled
                ? "Studio vocals ON."
                : "Studio vocals OFF — band & synced lyrics remain active.",
            "info"
        );
    }

    formatTime(seconds) {
        if (seconds < -0.02) {
            const absSec = Math.ceil(Math.abs(seconds));
            const m = Math.floor(absSec / 60);
            const s = absSec % 60;
            return `-${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
        }
        const safeSec = Math.max(0, seconds);
        const m = Math.floor(safeSec / 60);
        const s = Math.floor(safeSec % 60);
        return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    }

    updateTimelineUI(current, total) {
        if (this.dom.timeCurrent) this.dom.timeCurrent.textContent = this.formatTime(current);
        if (this.dom.timeTotal) this.dom.timeTotal.textContent = this.formatTime(total);
        const startTime = (this.game && typeof this.game.startTime === "number") ? this.game.startTime : 0;
        const span = total - startTime;
        if (span > 0 && this.dom.timelineSlider) {
            const progress = Math.max(0, Math.min(1, (current - startTime) / span));
            this.dom.timelineSlider.value = progress * 100;
        }
        if (this.game?.song?.lyrics?.length > 0) {
            this._syncLyricsForTime(current);
        }
    }

    updateTempoUI() {
        const bpm = this.game.getCurrentBpm();
        if (this.dom.tempoReadout) {
            this.dom.tempoReadout.textContent = `${bpm} BPM`;
        }
    }

    updateVuMeter(volumePercent) {
        if (this.dom.vuBar) {
            this.dom.vuBar.style.width = `${volumePercent}%`;
        }
    }

    updateTunerUI(midi, cents = 0, conf = 0, activeNotes = null, extra = null) {
        if (!this.dom.tunerNote || !this.dom.tunerCents) return;
        const isUku = this.isUkuleleMode();
        const isGuitar = this.isGuitarMode();
        const isVocal = this.isVocalMode();

        if (isVocal) {
            const saName = this._getVocalSaNoteName(this.vocalConfig?.saMidi);
            const tunShort = this.vocalConfig?.tuningSystem === "12tet" ? "12T" : "JI";
            if (!midi && (!extra || !extra.swaraLabel)) {
                this.dom.tunerNote.textContent = "--";
                this.dom.tunerCents.textContent = `Sa=${saName} · ${tunShort}`;
                return;
            }
            const swaraLabel = extra?.swaraLabel
                || (midi ? freqToSwaraInfo(440 * Math.pow(2, (midi - 69) / 12), this.vocalConfig.saMidi, this.vocalConfig.tuningSystem)?.displayLabel : null)
                || "--";
            const westernName = extra?.noteName || (midi ? midiToNoteName(midi) : "");
            const roundedCents = Math.round(Number.isFinite(cents) ? cents : 0);
            const sign = roundedCents >= 0 ? "+" : "";
            const orn = extra?.ornament;
            const ornTag = orn === "vibrato" || orn === "andolan"
                ? " · Vib"
                : (orn === "meend" ? " · Glide" : ` · ${tunShort}`);

            this.dom.tunerNote.textContent = westernName ? `${swaraLabel} · ${westernName}` : swaraLabel;
            this.dom.tunerCents.textContent = `${sign}${roundedCents}¢${ornTag}`;
            return;
        }

        if (isUku || isGuitar) {
            const detectedChord = extra && extra.detectedChord ? String(extra.detectedChord) : null;
            if (!midi && (!Array.isArray(activeNotes) || activeNotes.length === 0)) {
                this.dom.tunerNote.textContent = "--";
                this.dom.tunerCents.textContent = isGuitar ? "E·A·D·G·B·E" : "G·C·E·A";
                return;
            }
            const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
            const primaryMidi = midi || activeNotes[0]?.midi || (isGuitar ? 64 : 69);
            const name = noteNames[((primaryMidi % 12) + 12) % 12];
            const oct = Math.floor(primaryMidi / 12) - 1;
            const sign = cents >= 0 ? "+" : "";

            if (detectedChord) {
                this.dom.tunerNote.textContent = detectedChord;
                this.dom.tunerCents.textContent = `${name}${oct} ${sign}${Math.round(cents)}¢`;
            } else if (Array.isArray(activeNotes) && activeNotes.length > 1) {
                const maxShow = isGuitar ? 4 : 4;
                const label = activeNotes.slice(0, maxShow).map((n) => n.noteName).join("+");
                this.dom.tunerNote.textContent = activeNotes.length > maxShow ? `${label}…` : label;
                this.dom.tunerCents.textContent = `${activeNotes.length} notes`;
            } else {
                const posLabel = extra && extra.stringLabel ? `${extra.stringLabel} ` : "";
                this.dom.tunerNote.textContent = `${name}${oct}`;
                this.dom.tunerCents.textContent = `${posLabel}${sign}${Math.round(cents)}¢`;
            }
            return;
        }

        if (Array.isArray(activeNotes) && activeNotes.length > 1) {
            const label = activeNotes.slice(0, 4).map((n) => n.noteName).join("+");
            this.dom.tunerNote.textContent = activeNotes.length > 4 ? `${label}…` : label;
            const keyList = activeNotes.slice(0, 3).map((n) => `#${n.key61Number}`).join(",");
            this.dom.tunerCents.textContent = `K${keyList}`;
            return;
        }
        if (!midi) {
            this.dom.tunerNote.textContent = "--";
            this.dom.tunerCents.textContent = "Calibrated";
            return;
        }
        const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
        const name = noteNames[((midi % 12) + 12) % 12];
        const oct = Math.floor(midi / 12) - 1;
        const key61 = midi - 35;
        this.dom.tunerNote.textContent = `${name}${oct}`;
        const sign = cents >= 0 ? "+" : "";
        this.dom.tunerCents.textContent = `K#${key61} ${sign}${cents}¢`;
    }

    handleDetectedPitch(result) {
        if (this.isVocalMode()) {
            // Forward EVERY vocal frame (voiced or silent/unvoiced) into GameEngine's continuous vocal pipeline
            if (this.game && typeof this.game.handleVocalPitchFrame === "function") {
                this.game.handleVocalPitchFrame(result, null, { source: "mic" });
            }
            const voiced = result && !result.silence && !result.unpitched && result.isVoiced !== false && (result.midi || result.f0Hz || result.centerFreq);
            if (!voiced) {
                if (this.dom.tunerNote && this.dom.tunerNote.textContent !== "--") {
                    this.updateTunerUI(null);
                }
                return;
            }
            const centsVal = Number.isFinite(result.centsFromTarget)
                ? result.centsFromTarget
                : (Number.isFinite(result.centsOff) ? result.centsOff : (result.cents || 0));
            const swaraLabel = result.swaraSymbol || result.swaraName || result.swara || result.tunerNote?.swaraSymbol || result.tunerNote?.swara || null;
            const noteName = result.noteName || result.tunerNote?.westernName || result.tunerNote?.name || (result.midi ? midiToNoteName(result.midi) : "");
            this.updateTunerUI(result.midi, centsVal, result.confidence || result.voicingProb || 0, result.activeNotes || [], {
                swaraLabel,
                noteName,
                ornament: result.ornament || "steady"
            });
            return;
        }

        const activeNotes = result.activeNotes || [];
        const detectedChord = result.detectedChord || result.chordLabel || null;

        if (result.silence || (!result.midi && activeNotes.length === 0)) {
            if (this.dom.tunerNote && this.dom.tunerNote.textContent !== "--") {
                this.updateTunerUI(null);
            }
            if (this.game && typeof this.game.setTunerState === "function") {
                this.game.setTunerState(this.mic?.isListening ? { active: true, midi: null, cents: 0 } : null);
            }
            return;
        }

        const centsVal = Number.isFinite(result.centsOff) ? result.centsOff : (result.cents || 0);
        const soloActive = activeNotes.length === 1 ? activeNotes[0] : null;
        const detectedString = Number.isInteger(result.tunerNote?.detectedString)
            ? result.tunerNote.detectedString
            : (soloActive && Number.isInteger(soloActive.detectedString) ? soloActive.detectedString : null);
        const detectedFret = Number.isInteger(result.tunerNote?.detectedFret)
            ? result.tunerNote.detectedFret
            : (soloActive && Number.isInteger(soloActive.detectedFret) ? soloActive.detectedFret : null);
        const stringLabel = result.tunerNote?.stringLabel || soloActive?.stringLabel || null;

        this.updateTunerUI(result.midi, centsVal, result.confidence, activeNotes, {
            detectedChord,
            detectedString,
            detectedFret,
            stringLabel
        });

        if (this.game && typeof this.game.setTunerState === "function") {
            this.game.setTunerState({
                active: true,
                midi: result.midi || activeNotes[0]?.midi || null,
                noteName: result.tunerNote?.name || result.noteName || null,
                cents: centsVal,
                confidence: result.confidence || 0,
                detectedChord,
                detectedString,
                detectedFret,
                stringLabel,
                activeNotes
            });
        }

        // While Interactive Fretboard Lab is open, reflect live mic notes visually without scoring the paused song
        if (this._isFretboardLabOpen && this.isFrettedMode()) {
            if (this.keyboard && typeof this.keyboard.highlightUserNote === "function") {
                if (Array.isArray(result.onsetNotes) && result.onsetNotes.length > 0) {
                    result.onsetNotes.forEach((n) => {
                        if (n && Number.isFinite(n.midi)) {
                            this.keyboard.highlightUserNote(n.midi, "good", {
                                string: n.detectedString ?? n.string,
                                fret: n.detectedFret ?? n.fret
                            });
                        }
                    });
                } else if (result.isNewNoteOn && result.midi) {
                    this.keyboard.highlightUserNote(result.midi, "good", {
                        string: detectedString,
                        fret: detectedFret
                    });
                }
            }
            return;
        }

        const onsetDelayMs = Number.isFinite(result.onsetDelayMs)
            ? result.onsetDelayMs
            : (Array.isArray(result.onsetNotes) && Number.isFinite(result.onsetNotes[0]?.onsetDelayMs)
                ? result.onsetNotes[0].onsetDelayMs
                : (Number.isFinite(soloActive?.onsetDelayMs) ? soloActive.onsetDelayMs : 0));

        if (Array.isArray(result.onsetNotes) && result.onsetNotes.length > 0) {
            const onsetMidis = result.onsetNotes.map((n) => n.midi);
            this.game.handleUserInputNotes(onsetMidis, true, {
                noteDetails: result.onsetNotes,
                source: "mic",
                onsetDelayMs
            });
        } else if (result.isNewNoteOn && result.midi) {
            this.game.handleUserInputNote(result.midi, true, soloActive
                ? { ...soloActive, source: "mic", onsetDelayMs }
                : { source: "mic", onsetDelayMs });
        }
    }

    updateMicStatusUI(status) {
        const isListening = status === "listening";
        if (this.game && typeof this.game.setMicActive === "function") {
            this.game.setMicActive(isListening);
        }
        if (typeof this.updateSpeakerSafePillUI === "function") {
            this.updateSpeakerSafePillUI();
        }
        if (!this.dom.btnMicToggle || !this.dom.micStatusText) return;
        if (isListening) {
            this.dom.btnMicToggle.classList.add("listening");
            this.dom.micStatusText.textContent = "Listening";
            if (this.game && typeof this.game.setTunerState === "function") {
                this.game.setTunerState({ active: true, midi: null, cents: 0 });
            }
        } else {
            this.dom.btnMicToggle.classList.remove("listening");
            this.dom.micStatusText.textContent = "Enable Mic";
            this.updateVuMeter(0);
            this.updateTunerUI(null);
            if (this.game && typeof this.game.setTunerState === "function") {
                this.game.setTunerState(null);
            }
        }
    }

    clearToasts() {
        const container = (this.dom && this.dom.toastContainer)
            || (typeof document !== "undefined" ? document.getElementById("appToastContainer") : null);
        if (!container || !container.children) return;
        while (container.children.length > 0 && container.firstChild) {
            container.removeChild(container.firstChild);
        }
    }

    showToast(message, tone = "info") {
        const container = (this.dom && this.dom.toastContainer)
            || (typeof document !== "undefined" ? document.getElementById("appToastContainer") : null);
        if (!container || typeof document === "undefined") {
            if (tone === "error") console.warn(message);
            else console.info(message);
            return;
        }

        // Replace prior routine info toasts so switching pieces never stacks stale banners
        if (tone === "info" && container.children && container.children.length > 0) {
            for (let i = container.children.length - 1; i >= 0; i--) {
                const existing = container.children[i];
                const isInfo = (existing?.classList && existing.classList.contains("toast-info"))
                    || String(existing?.className || "").includes("toast-info");
                if (isInfo) {
                    container.removeChild(existing);
                }
            }
        }

        while (container.children && container.children.length >= 2) {
            container.removeChild(container.firstChild);
        }

        const toast = document.createElement("div");
        toast.className = "app-toast"
            + (tone === "success" ? " toast-success" : (tone === "error" ? " toast-error" : " toast-info"));
        toast.textContent = message;
        container.appendChild(toast);

        setTimeout(() => {
            if (toast.classList) toast.classList.add("toast-leaving");
            setTimeout(() => {
                if (toast.parentNode) toast.parentNode.removeChild(toast);
            }, 240);
        }, 2800);
    }

    async toggleMicrophone() {
        this.pianoSynth.init();
        if (this.ukuleleSynth && this.pianoSynth.ctx && typeof this.ukuleleSynth.attachContext === "function") {
            this.ukuleleSynth.attachContext(this.pianoSynth.ctx);
        }
        if (this.guitarSynth && this.pianoSynth.ctx && typeof this.guitarSynth.attachContext === "function") {
            this.guitarSynth.attachContext(this.pianoSynth.ctx);
        }
        if (this.vocalSynth && this.pianoSynth.ctx && typeof this.vocalSynth.attachContext === "function") {
            this.vocalSynth.attachContext(this.pianoSynth.ctx);
        }
        this.mic.setAudioContext(this.pianoSynth.ctx);

        if (this.mic.isListening) {
            this.mic.stop();
            this._updateAudioSyncDockUI();
        } else {
            // Keep Android Bluetooth earbuds in 48 kHz A2DP stereo mode before opening mic
            this._ensureAndroidA2dpMode();
            const prefId = this.latencyStore && typeof this.latencyStore.getPreferredInputDeviceId === "function"
                ? this.latencyStore.getPreferredInputDeviceId()
                : null;
            if (prefId && typeof this.mic.setInputDeviceId === "function") {
                try {
                    await this.mic.setInputDeviceId(prefId);
                } catch (_err) {}
            }
            const started = await this.mic.start();
            if (!started) {
                this._updateAudioSyncDockUI();
                return;
            }
            const info = typeof this.mic.getActiveInputInfo === "function" ? this.mic.getActiveInputInfo() : null;
            this._updateAudioSyncDockUI(null, { hasScoWarning: Boolean(info?.isLikelyBluetoothSco) });
            if (info && info.isLikelyBluetoothSco) {
                this.showToast("Bluetooth headset mic detected — open Sync to select Built-In Mic for full audio quality.", "info");
            }
        }
    }

    async addAndSelectSong(newSong) {
        PianoFingeringEngine.ensureSongFingering(newSong);
        await SongStorage.saveSong(newSong);

        const existingIdx = this.songs.findIndex((s) => s.id === newSong.id);
        if (existingIdx >= 0) {
            this.songs[existingIdx] = newSong;
        } else {
            this.songs.unshift(newSong);
        }
        // Invalidate any cached ukulele, guitar, or vocal arrangements for this song ID
        for (const k of Array.from(this._ukuleleSongCache.keys())) {
            if (k.startsWith(`${newSong.id}:`)) {
                this._ukuleleSongCache.delete(k);
            }
        }
        for (const k of Array.from(this._guitarSongCache.keys())) {
            if (k.startsWith(`${newSong.id}:`)) {
                this._guitarSongCache.delete(k);
            }
        }
        for (const k of Array.from(this._vocalSongCache.keys())) {
            if (k.startsWith(`${newSong.id}:`)) {
                this._vocalSongCache.delete(k);
            }
        }

        this.activeCurriculumPartId = null;
        this.populateSongSelector();
        if (this.dom.songSelect) {
            this.dom.songSelect.value = newSong.id;
        }
        this.loadSongById(newSong.id, { activeHands: { left: true, right: true } });
        this.closeModal();
        this.refreshAllGamificationUI();
        this.switchView("studio");
    }

    closeModal() {
        if (this.dom.importModal) this.dom.importModal.style.display = "none";
        if (this.dom.modalStatus) this.dom.modalStatus.style.display = "none";
        if (this.dom.sheetFileInput) this.dom.sheetFileInput.value = "";
        if (this.dom.midiFileInput) this.dom.midiFileInput.value = "";
        if (this.dom.mxmlFileInput) this.dom.mxmlFileInput.value = "";
    }

    openModal() {
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.hideTempoAssistToast({ reason: "modal_open" });
        this.clearToasts();
        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.mic && (this.mic.isListening || this.mic.stream || this.mic._isStarting)) {
            try {
                if (typeof this.mic.stop === "function") {
                    this.mic.stop();
                }
            } catch (_err) {}
            if (typeof this.updateMicStatusUI === "function") {
                this.updateMicStatusUI("stopped");
            }
            if (typeof this._updateAudioSyncDockUI === "function") {
                this._updateAudioSyncDockUI();
            }
        }
        if (this.dom.importModal) this.dom.importModal.style.display = "flex";
    }

    _syncStageBottomBarOffset() {
        const toast = this.dom?.timingDriftToast || this.dom?.tempoAssistToast;
        const stage = (toast && toast.parentElement)
            || (this.dom?.studioLyricsBar?.parentElement?.parentElement)
            || null;
        if (!stage || !stage.style || typeof stage.style.setProperty !== "function") return;
        const bottomBar = typeof stage.querySelector === "function"
            ? stage.querySelector(".stage-bottom-bar")
            : null;
        const h = bottomBar && Number.isFinite(bottomBar.offsetHeight) ? Math.max(0, Math.round(bottomBar.offsetHeight)) : 0;
        stage.style.setProperty("--stage-bottom-bar-h", `${h}px`);
    }

    showTimingDriftToast(alert) {
        if (!alert || typeof alert !== "object") return false;
        const el = this.dom?.timingDriftToast;
        const suppress = () => {
            if (this.game && typeof this.game.resetTimingDriftMonitor === "function") {
                this.game.resetTimingDriftMonitor({ reason: "ui_suppressed", clearCooldown: false });
            }
            return false;
        };
        if (!el) return suppress();
        // Only surface in Studio view and never interrupt active modals or Fretboard Lab
        if (this.currentView && this.currentView !== "studio") return suppress();
        if (
            this._studioSettingsOpen ||
            this._isFretboardLabOpen ||
            this.audioSyncModal?.isOpen ||
            this.ukuleleTuner?.isOpen ||
            this.guitarTuner?.isOpen ||
            this.trainer?.isOpen ||
            this._chordUnlockState?.open ||
            this._sessionFeedbackModalOpen
        ) {
            return suppress();
        }

        // Strict mutual exclusion: hardware Bluetooth sync drift takes precedence over Tempo Assist
        if (this._tempoAssistVisible) {
            this.hideTempoAssistToast({ reason: "timing_drift" });
        }

        const direction = alert.direction === "early" ? "early" : "late";
        const absMs = Math.max(1, Math.round(Number(alert.absMedianMs) || Math.abs(Number(alert.medianDeltaMs) || 0) || 180));
        const signedLabel = `${direction === "late" ? "+" : "-"}${absMs} ms`;
        const title = (typeof alert.headline === "string" && alert.headline.trim())
            ? alert.headline.trim()
            : (direction === "late" ? "Notes landing consistently late" : "Notes landing consistently early");
        const detail = (typeof alert.detail === "string" && alert.detail.trim())
            ? alert.detail.trim()
            : (direction === "late"
                ? `Averaging ~${absMs} ms late. Using Bluetooth earbuds? Sync audio latency for tighter timing.`
                : `Averaging ~${absMs} ms early. Check Audio Sync if your earbuds or latency offset changed.`);

        if (this.dom.timingDriftTitle) this.dom.timingDriftTitle.textContent = title;
        if (this.dom.timingDriftOffsetBadge) this.dom.timingDriftOffsetBadge.textContent = signedLabel;
        if (this.dom.timingDriftDetail) this.dom.timingDriftDetail.textContent = detail;

        el.dataset.direction = direction;
        this._syncStageBottomBarOffset();
        el.style.display = "flex";
        this._timingDriftVisible = true;
        this._activeTimingDriftAlert = alert;
        return true;
    }

    hideTimingDriftToast(opts = null) {
        const el = this.dom?.timingDriftToast;
        if (el) {
            el.style.display = "none";
        }
        this._timingDriftVisible = false;
        this._activeTimingDriftAlert = null;

        const fromMonitor = Boolean(opts && opts.fromMonitor);
        const reason = (opts && typeof opts.reason === "string") ? opts.reason : "";
        if (!fromMonitor && this.game) {
            if (reason === "sync_open") {
                if (typeof this.game.dismissTimingDriftAlert === "function") {
                    this.game.dismissTimingDriftAlert();
                }
            } else if (
                reason !== "dismissed" &&
                reason !== "calibration" &&
                typeof this.game.resetTimingDriftMonitor === "function"
            ) {
                this.game.resetTimingDriftMonitor({
                    reason: reason || "ui_hidden",
                    clearCooldown: false
                });
            }
        }
    }

    dismissTimingDriftToast() {
        this.hideTimingDriftToast({ reason: "dismissed" });
        if (this.game && typeof this.game.dismissTimingDriftAlert === "function") {
            this.game.dismissTimingDriftAlert();
        }
    }

    /* ======================================================================
       Pause-on-Open Studio Settings & Tools Overlay
       ====================================================================== */

    openStudioSettingsModal() {
        const modal = this.dom?.studioSettingsModal;
        if (!modal) return;
        const wasPlaying = Boolean(
            this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)
        );
        this._resumeAfterSettings = wasPlaying;

        if (wasPlaying && this.game) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }

        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.hideTimingDriftToast({ reason: "modal_open" });
        this.hideTempoAssistToast({ reason: "modal_open" });

        if (this.dom.studioSettingsPausedPill) {
            this.dom.studioSettingsPausedPill.style.display = wasPlaying ? "inline-flex" : "none";
        }
        if (this.dom.btnStudioSettingsDone) {
            this.dom.btnStudioSettingsDone.textContent = wasPlaying ? "Resume Playing" : "Done";
            this.dom.btnStudioSettingsDone.classList?.toggle("is-resume", wasPlaying);
        }
        if (this.dom.studioSettingsFooterHint) {
            this.dom.studioSettingsFooterHint.textContent = wasPlaying
                ? "Paused while adjusting settings."
                : "Changes apply immediately.";
        }

        this.updateStudioCurriculumBar();
        this.updateSpeakerSafePillUI();
        this._updateAudioSyncDockUI();

        this._studioSettingsOpen = true;
        modal.style.display = "flex";
    }

    closeStudioSettingsModal({ resumeIfWasPlaying = false } = {}) {
        const shouldResume = Boolean(resumeIfWasPlaying && this._resumeAfterSettings);
        this._studioSettingsOpen = false;
        this._resumeAfterSettings = false;
        this.closeFingerLegendPopover();

        const modal = this.dom?.studioSettingsModal;
        if (modal) {
            modal.style.display = "none";
        }
        if (this.dom?.studioSettingsPausedPill) {
            this.dom.studioSettingsPausedPill.style.display = "none";
        }
        if (this.dom?.btnStudioSettingsDone) {
            this.dom.btnStudioSettingsDone.textContent = "Done";
            this.dom.btnStudioSettingsDone.classList?.remove("is-resume");
        }

        if (shouldResume && this.currentView === "studio" && !this._isFretboardLabOpen && this.game) {
            this.synth?.init?.();
            const playResult = this.game.play();
            if (!this._isAudioLoading && !this.game.isLoadingPlayback && this.dom?.playIcon) {
                this.dom.playIcon.textContent = this.game.isPlaying ? "⏸" : "▶";
            }
            if (playResult && typeof playResult.then === "function") {
                playResult.catch(() => {
                    this.updatePlayLoadingUI(false);
                    if (this.dom?.playIcon) {
                        this.dom.playIcon.textContent = this.game?.isPlaying ? "⏸" : "▶";
                    }
                });
            }
        }
    }

    /* ======================================================================
       Calm Conservatory Slow-Down Tempo Suggestion Corner Popup (#tempoAssistToast)
       ====================================================================== */

    showTempoAssistToast(payload) {
        if (!payload || typeof payload !== "object") return false;
        const el = this.dom?.tempoAssistToast;
        if (!el) return false;

        // Only surface in live Studio play; never collide with #timingDriftToast or open modals/Fretboard Lab
        if (this.currentView && this.currentView !== "studio") return false;
        if (
            this._timingDriftVisible ||
            this._studioSettingsOpen ||
            this._isFretboardLabOpen ||
            this.audioSyncModal?.isOpen ||
            this.ukuleleTuner?.isOpen ||
            this.guitarTuner?.isOpen ||
            this.trainer?.isOpen ||
            this._chordUnlockState?.open ||
            this._sessionFeedbackModalOpen ||
            (this.dom?.importModal && this.dom.importModal.style.display !== "none") ||
            (this.dom?.completionModal && this.dom.completionModal.style.display !== "none")
        ) {
            return false;
        }

        const curBpm = Math.max(25, Math.round(Number(payload.currentBpm) || this.game?.getCurrentBpm?.() || 100));
        const nxtBpm = Math.max(25, Math.round(Number(payload.nextBpm) || Math.round(curBpm * 0.75)));
        if (this.dom.tempoAssistTitle) {
            this.dom.tempoAssistTitle.textContent = "Try a steadier pace?";
        }
        if (this.dom.tempoAssistBpmBadge) {
            this.dom.tempoAssistBpmBadge.textContent = `${curBpm} → ${nxtBpm} BPM`;
        }
        if (this.dom.tempoAssistDetail) {
            this.dom.tempoAssistDetail.textContent = "Slowing down by 25% gives your hands extra time to lock in each note.";
        }

        this._syncStageBottomBarOffset();
        el.style.display = "flex";
        this._tempoAssistVisible = true;
        this._activeTempoAssistAlert = payload;
        return true;
    }

    hideTempoAssistToast(opts = null) {
        const el = this.dom?.tempoAssistToast;
        if (el) {
            el.style.display = "none";
        }
        const wasVisible = Boolean(this._tempoAssistVisible);
        this._tempoAssistVisible = false;
        this._activeTempoAssistAlert = null;

        const fromMonitor = Boolean(opts && opts.fromMonitor);
        const reason = (opts && typeof opts.reason === "string") ? opts.reason : "ui_hidden";
        if (!fromMonitor && wasVisible && this.game && typeof this.game.dismissTempoAssistAlert === "function") {
            this.game.dismissTempoAssistAlert(reason);
        }
    }

    applyTempoAssistSlowDown() {
        const res = this.game && typeof this.game.applyTempoAssistSlowDown === "function"
            ? this.game.applyTempoAssistSlowDown()
            : null;
        this.hideTempoAssistToast({ reason: "applied", fromMonitor: true });

        const nextBpm = Math.max(25, Math.round(Number(res?.nextBpm) || this.game?.getCurrentBpm?.() || 75));
        const nextMult = Number(res?.nextMultiplier ?? this.game?.tempoMultiplier ?? 0.75);
        if (this.dom?.tempoSlider) {
            this.dom.tempoSlider.value = String(nextBpm);
        }
        if (this.dom?.presetPills) {
            this.dom.presetPills.forEach((p) => {
                const pMult = parseFloat(p.dataset.mult);
                p.classList.toggle("active", Number.isFinite(pMult) && Math.abs(pMult - nextMult) < 0.015);
            });
        }
        this.updateTempoUI();
        this.showToast(`Tempo slowed to ${nextBpm} BPM (−25%).`, "info");
    }

    keepTempoAssist() {
        if (this.game && typeof this.game.keepTempoAssist === "function") {
            this.game.keepTempoAssist();
        }
        this.hideTempoAssistToast({ reason: "keep", fromMonitor: true });
    }

    suppressTempoAssistForCurrentSong() {
        if (this.game && typeof this.game.suppressTempoAssistForCurrentSong === "function") {
            this.game.suppressTempoAssistForCurrentSong();
        }
        this.hideTempoAssistToast({ reason: "suppressed", fromMonitor: true });
        this.showToast("Slow-down suggestions muted for this song.", "info");
    }

    dismissTempoAssistToast() {
        this.keepTempoAssist();
    }

    /* ======================================================================
       Dedicated Interactive Fretboard Lab (Guitar & Ukulele Studio Tool)
       ====================================================================== */

    _collectFretboardLabChords() {
        const seen = new Set();
        const ordered = [];
        const pushSym = (raw) => {
            if (typeof raw !== "string") return;
            const clean = raw.trim();
            if (!clean || clean === "N.C." || seen.has(clean)) return;
            seen.add(clean);
            ordered.push(clean);
        };

        // Prioritize active song/lesson chords first
        const song = this.game?.song;
        if (Array.isArray(song?.chords)) {
            for (const c of song.chords) {
                pushSym(typeof c === "string" ? c : (c?.symbol || c?.chord || c?.name));
            }
        }
        if (Array.isArray(song?.notes)) {
            for (const n of song.notes) {
                if (n && n.chordSymbol) pushSym(n.chordSymbol);
            }
        }

        // Essential open chords always available
        for (const essential of ["C", "G", "Am", "F", "D", "Em", "G7"]) {
            pushSym(essential);
        }
        return ordered.slice(0, 12);
    }

    _renderFretboardLabChords(activeChord = null) {
        const wrap = this.dom?.fretboardLabChordChips;
        if (!wrap) return;
        const chords = this._collectFretboardLabChords();
        const clearBtn = `<button type="button" class="btn-lab-chord-chip is-clear${!activeChord ? " active" : ""}" data-lab-chord="">Clear</button>`;
        const chordBtns = chords.map((sym) => {
            const isAct = activeChord && sym === activeChord;
            return `<button type="button" class="btn-lab-chord-chip${isAct ? " active" : ""}" data-lab-chord="${escapeHtml(sym)}">${escapeHtml(sym)}</button>`;
        }).join("");
        wrap.innerHTML = `${clearBtn}${chordBtns}`;
    }

    _selectFretboardLabChord(chordSymbol = null) {
        const clean = (typeof chordSymbol === "string" && chordSymbol.trim()) ? chordSymbol.trim() : null;
        this._fretboardLabActiveChord = clean;

        if (this.dom?.fretboardLabChordChips) {
            const chips = this.dom.fretboardLabChordChips.querySelectorAll("[data-lab-chord]");
            chips.forEach((chip) => {
                const val = chip.dataset.labChord || "";
                chip.classList.toggle("active", clean ? val === clean : val === "");
            });
        }
        if (this.dom?.btnFretboardLabStrum) {
            this.dom.btnFretboardLabStrum.disabled = !clean;
        }

        if (!clean) {
            this.keyboard?.clearTargetHighlights?.();
            return;
        }

        const guide = this.isGuitarMode()
            ? getGuitarChordGuide(clean, "down")
            : getUkuleleChordGuide(clean, "down");
        if (guide && Array.isArray(guide.notes) && guide.notes.length > 0 && this.keyboard?.setTargetNotes) {
            this.keyboard.setTargetNotes(guide.notes);
        } else {
            this.keyboard?.clearTargetHighlights?.();
        }
    }

    _auditionFretboardLabChord() {
        if (!this._isFretboardLabOpen || !this._fretboardLabActiveChord || !this.isFrettedMode()) return;
        const guide = this.isGuitarMode()
            ? getGuitarChordGuide(this._fretboardLabActiveChord, "down")
            : getUkuleleChordGuide(this._fretboardLabActiveChord, "down");
        const notes = Array.isArray(guide?.notes) ? guide.notes : null;
        if (!notes || notes.length === 0) return;

        this.pianoSynth?.init?.();
        this.synth?.init?.();
        Promise.resolve(this.synth?.resume?.()).catch(() => {});
        if (this.synth && typeof this.synth.playStrum === "function") {
            this.synth.playStrum(notes, "down", {
                duration: 1.15,
                velocity: 0.86,
                ignoreMute: true
            });
        }
    }

    openFretboardLab(initialChord = null) {
        if (!this.isFrettedMode()) return;

        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }

        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeFingerLegendPopover();
        this.closeChordHelpPopover();
        this.closeChordUnlockModal();
        this.closeSessionFeedbackModal();
        this.closeCompletionModal();
        this.closeModal();
        this.hideTimingDriftToast({ reason: "fretboard_lab" });
        this.hideTempoAssistToast({ reason: "fretboard_lab" });

        if (this.currentView !== "studio") {
            this.switchView("studio");
        }

        this._isFretboardLabOpen = true;
        this.dom?.viewStudio?.classList?.add("is-fretboard-lab");

        const isGtr = this.isGuitarMode();
        if (this.dom?.fretboardLabTitle) {
            this.dom.fretboardLabTitle.textContent = isGtr
                ? "Interactive Guitar Fretboard"
                : "Interactive Ukulele Fretboard";
        }
        if (this.dom?.fretboardLabTuningBadge) {
            this.dom.fretboardLabTuningBadge.textContent = isGtr ? "E-A-D-G-B-E" : "G-C-E-A";
        }

        const cleanInitial = (typeof initialChord === "string" && initialChord.trim()) ? initialChord.trim() : null;
        this._renderFretboardLabChords(cleanInitial);
        this._selectFretboardLabChord(cleanInitial);
    }

    closeFretboardLab() {
        if (!this._isFretboardLabOpen) return;
        this._isFretboardLabOpen = false;
        this._fretboardLabActiveChord = null;
        this.dom?.viewStudio?.classList?.remove("is-fretboard-lab");
        this.ukuleleFretboard?.clearTargetHighlights?.();
        this.guitarFretboard?.clearTargetHighlights?.();

        if (this.currentView === "studio") {
            this._handleStudioResize();
            this.game?.renderCurrentFrame?.();
        }
    }

    _handleStudioResize() {
        if (this.currentView !== "studio" || !this.renderer) return;
        this.renderer.resize();
        this._syncStageBottomBarOffset();
        if (this._fingerLegendOpen) {
            this._positionFingerLegendPopover();
        }
        if (this.game && !this.game.isPlaying) {
            this.game.renderCurrentFrame();
            this._repositionOpenChordHelpAfterResize();
        }
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(() => {
                if (this.currentView !== "studio" || !this.renderer) return;
                this.renderer.resize();
                this._syncStageBottomBarOffset();
                if (this._fingerLegendOpen) {
                    this._positionFingerLegendPopover();
                }
                if (this.game && !this.game.isPlaying) {
                    this.game.renderCurrentFrame();
                    this._repositionOpenChordHelpAfterResize();
                }
            });
        }
    }

    /* ======================================================================
       Strumming Pattern Indicator & Paused Interactive Chord How-To Popover
       (Ukulele & Acoustic Guitar — Desktop Hover/Click & Android Touch)
       ====================================================================== */

    _getActiveStrumPattern() {
        const songPattern = this.game?.song?.strumPattern;
        if (songPattern && typeof songPattern === "object" && (songPattern.name || songPattern.notation)) {
            return songPattern;
        }
        if (this.activeCurriculumPartId && typeof this._resolvePartEntry === "function") {
            const entry = this._resolvePartEntry(this.activeCurriculumPartId);
            const partPattern = entry?.part?.strumPattern || entry?.part?.song?.strumPattern;
            if (partPattern && typeof partPattern === "object" && (partPattern.name || partPattern.notation)) {
                return partPattern;
            }
        }
        return null;
    }

    _isActivePieceArpeggioOnly() {
        if (this.activeCurriculumPartId && typeof this._resolvePartEntry === "function") {
            const entry = this._resolvePartEntry(this.activeCurriculumPartId);
            if (entry?.part?.playStyle === "arpeggio" || entry?.part?.song?.playStyle === "arpeggio") {
                return true;
            }
        }
        const song = this.game?.song;
        if (!song) return false;
        if (song.playStyle === "arpeggio") return true;
        if (Array.isArray(song.notes) && song.notes.length > 0) {
            let hasArp = false;
            let hasStrum = false;
            for (let i = 0; i < song.notes.length; i++) {
                const ps = song.notes[i]?.playStyle;
                if (ps === "arpeggio") hasArp = true;
                else if (ps === "strum") hasStrum = true;
            }
            return hasArp && !hasStrum;
        }
        return false;
    }

    updateStudioStrumPatternIndicator() {
        const pill = this.dom?.studioStrumPatternPill;
        if (!pill) return;
        const isFretted = typeof this.isFrettedMode === "function" ? this.isFrettedMode() : false;
        if (!isFretted) {
            pill.style.display = "none";
            if (pill.classList) pill.classList.remove("is-arpeggio");
            return;
        }

        const pattern = this._getActiveStrumPattern();
        const nameEl = this.dom?.studioStrumPatternName;
        const notationEl = this.dom?.studioStrumPatternNotation;
        const sepEl = pill.querySelector ? pill.querySelector(".strum-pattern-sep") : null;

        if (pattern) {
            pill.style.display = "inline-flex";
            if (pill.classList) pill.classList.remove("is-arpeggio");
            if (nameEl) nameEl.textContent = pattern.name || "Strum Pattern";
            if (notationEl) {
                notationEl.textContent = pattern.notation || "";
                notationEl.style.display = pattern.notation ? "" : "none";
            }
            if (sepEl) sepEl.style.display = (pattern.name && pattern.notation) ? "" : "none";
            const descPart = pattern.description ? `${pattern.description} · ` : "";
            pill.title = `${descPart}Pause and hover or tap any chord strum brick for fingering help`;
            return;
        }

        if (this._isActivePieceArpeggioOnly()) {
            pill.style.display = "inline-flex";
            if (pill.classList) pill.classList.add("is-arpeggio");
            if (nameEl) nameEl.textContent = "Arpeggio";
            if (notationEl) {
                notationEl.textContent = "Plucked Strings";
                notationEl.style.display = "";
            }
            if (sepEl) sepEl.style.display = "";
            pill.title = "Arpeggio — pluck individual strings cleanly (shown as individual tab pills)";
            return;
        }

        pill.style.display = "none";
        if (pill.classList) pill.classList.remove("is-arpeggio");
    }

    _canInspectStrumBricks() {
        if (this.currentView !== "studio") return false;
        if (typeof this.isFrettedMode !== "function" || !this.isFrettedMode()) return false;
        if (!this.game || this.game.isPlaying) return false;
        const canHit = (typeof this.game.hitTestStrumBrick === "function")
            || (this.renderer && typeof this.renderer.hitTestStrumBrick === "function");
        return Boolean(canHit);
    }

    _hitTestActiveStrumBrick(canvasX, canvasY) {
        if (!this._canInspectStrumBricks()) return null;
        if (typeof this.game.hitTestStrumBrick === "function") {
            return this.game.hitTestStrumBrick(canvasX, canvasY);
        }
        if (this.renderer && typeof this.renderer.hitTestStrumBrick === "function") {
            return this.renderer.hitTestStrumBrick(canvasX, canvasY);
        }
        return null;
    }

    _getBrickId(brick) {
        if (!brick) return null;
        return brick.id ?? brick.chordGroupId ?? `${brick.chordSymbol || "chord"}_${Math.round((brick.time || 0) * 1000)}`;
    }

    _setRendererHoveredBrick(brickId) {
        if (this.game && typeof this.game.setHoveredBrickId === "function") {
            this.game.setHoveredBrickId(brickId || null);
            return;
        }
        if (this.renderer && typeof this.renderer.setHoveredBrickId === "function") {
            const changed = this.renderer.setHoveredBrickId(brickId || null);
            if (changed && this.game && !this.game.isPlaying) {
                this.game.renderCurrentFrame();
            }
        }
    }

    _setRendererPinnedBrick(brickId) {
        if (this.game && typeof this.game.setPinnedBrickId === "function") {
            this.game.setPinnedBrickId(brickId || null);
            return;
        }
        if (this.renderer && typeof this.renderer.setPinnedBrickId === "function") {
            const changed = this.renderer.setPinnedBrickId(brickId || null);
            if (changed && this.game && !this.game.isPlaying) {
                this.game.renderCurrentFrame();
            }
        } else if (this.renderer && typeof this.renderer.setHighlightedBrick === "function") {
            this.renderer.setHighlightedBrick(brickId || null);
            if (this.game && !this.game.isPlaying) {
                this.game.renderCurrentFrame();
            }
        }
    }

    _clearChordHelpTimers() {
        const st = this._chordHelpState;
        if (!st) return;
        if (st.hoverTimer) {
            clearTimeout(st.hoverTimer);
            st.hoverTimer = null;
        }
        if (st.hideTimer) {
            clearTimeout(st.hideTimer);
            st.hideTimer = null;
        }
    }

    _getCanvasCoordsFromEvent(e) {
        if (!this.canvas || typeof this.canvas.getBoundingClientRect !== "function") return null;
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            rect
        };
    }

    _buildFallbackChordGuide(brick, direction = "down") {
        const isGuitar = this.isGuitarMode();
        const numStrings = isGuitar ? 6 : 4;
        const frets = new Array(numStrings).fill(-1);
        const fingers = new Array(numStrings).fill(0);
        const notes = Array.isArray(brick?.notes) ? brick.notes : [];
        notes.forEach((n) => {
            if (Number.isInteger(n.string) && n.string >= 0 && n.string < numStrings) {
                const diagIdx = (numStrings - 1) - n.string;
                frets[diagIdx] = Number.isInteger(n.fret) ? n.fret : 0;
                fingers[diagIdx] = Number.isInteger(n.finger) ? n.finger : (frets[diagIdx] > 0 ? 1 : 0);
            }
        });
        const stringNames = isGuitar ? ["E", "A", "D", "G", "B", "e"] : ["G", "C", "E", "A"];
        const fullStringNames = isGuitar
            ? ["Low E (6th)", "A (5th)", "D (4th)", "G (3rd)", "B (2nd)", "High E (1st)"]
            : ["G (4th)", "C (3rd)", "E (2nd)", "A (1st)"];
        const fingerNames = { 0: "Open", 1: "Index", 2: "Middle", 3: "Ring", 4: "Pinky" };
        const fingerColors = {
            0: GUITAR_FINGER_PALETTE[0].primary,
            1: GUITAR_FINGER_PALETTE[1].primary,
            2: GUITAR_FINGER_PALETTE[2].primary,
            3: GUITAR_FINGER_PALETTE[3].primary,
            4: GUITAR_FINGER_PALETTE[4].primary
        };
        const placements = [];
        const openStrings = [];
        const mutedStrings = [];
        for (let i = 0; i < numStrings; i++) {
            if (frets[i] > 0) {
                const f = Math.max(1, Math.min(4, fingers[i] || 1));
                placements.push({
                    finger: f,
                    fingerName: fingerNames[f] || "Index",
                    fingerColor: fingerColors[f] || "#F0C830",
                    stringName: stringNames[i],
                    stringNumber: numStrings - i,
                    fret: frets[i],
                    text: `${fingerNames[f]} (${f}) on ${fullStringNames[i]} string, Fret ${frets[i]}`
                });
            } else if (frets[i] === 0) {
                openStrings.push(stringNames[i]);
            } else {
                mutedStrings.push(stringNames[i]);
            }
        }
        placements.sort((a, b) => a.finger - b.finger || a.fret - b.fret);
        const posFrets = frets.filter((f) => f > 0);
        const minPos = posFrets.length ? Math.min(...posFrets) : 1;
        const maxPos = posFrets.length ? Math.max(...posFrets) : 4;
        const isUp = direction === "up";
        const activeIndices = frets.map((f, idx) => (f >= 0 ? idx : -1)).filter((idx) => idx >= 0);
        const firstStr = activeIndices.length ? stringNames[activeIndices[0]] : stringNames[0];
        const lastStr = activeIndices.length ? stringNames[activeIndices[activeIndices.length - 1]] : stringNames[numStrings - 1];
        const muteNote = mutedStrings.length > 0 ? ` — skip muted ${mutedStrings.join(", ")}` : "";
        return {
            instrument: isGuitar ? "guitar" : "ukulele",
            symbol: brick?.chordSymbol || "Chord",
            displayName: brick?.chordSymbol || "Chord",
            qualityLabel: "",
            baseFret: maxPos > 4 ? minPos : 1,
            frets,
            fingers,
            stringNames,
            fullStringNames,
            barre: null,
            mutedStrings,
            openStrings,
            strumDirection: isUp ? "up" : "down",
            strumArrow: isUp ? "↑" : "↓",
            strumLabel: isUp ? "Up Strum" : "Down Strum",
            strumSweepText: isUp
                ? `↑ Sweep treble → bass (${lastStr} → ${firstStr})${muteNote}`
                : `↓ Sweep bass → treble (${firstStr} → ${lastStr})${muteNote}`,
            fingerPlacements: placements,
            fingerSteps: placements.map((p) => p.text),
            openSummary: openStrings.length > 0 ? `Open strings: ${openStrings.join(", ")}` : "",
            muteSummary: mutedStrings.length > 0 ? `Muted (do not strum): ${mutedStrings.join(", ")}` : "",
            tip: "",
            notes,
            strumPattern: this._getActiveStrumPattern()
        };
    }

    _resolveChordGuideForBrick(brick) {
        const direction = String(brick?.strumDirection || brick?.strumDir || "down").toLowerCase() === "up"
            ? "up"
            : "down";
        let guide = null;
        if (this.game && typeof this.game.getChordGuideInfo === "function") {
            try {
                guide = this.game.getChordGuideInfo(brick?.chordSymbol || null, brick?.notes || null, direction);
            } catch (_err) {
                guide = null;
            }
        }
        if (!guide || !Array.isArray(guide.frets) || guide.frets.length < 4) {
            guide = this._buildFallbackChordGuide(brick, direction);
        }
        return {
            ...guide,
            strumDirection: direction,
            strumPattern: guide.strumPattern || this._getActiveStrumPattern()
        };
    }

    _renderChordHelpSvg(guide) {
        const isGuitar = guide.instrument === "guitar" || (Array.isArray(guide.frets) && guide.frets.length === 6);
        const numStrings = isGuitar ? 6 : 4;
        const frets = Array.isArray(guide.frets) && guide.frets.length === numStrings
            ? guide.frets
            : new Array(numStrings).fill(0);
        const fingers = Array.isArray(guide.fingers) && guide.fingers.length === numStrings
            ? guide.fingers
            : frets.map((f) => (f > 0 ? 1 : 0));
        const stringNames = Array.isArray(guide.stringNames) && guide.stringNames.length === numStrings
            ? guide.stringNames
            : (isGuitar ? ["E", "A", "D", "G", "B", "e"] : ["G", "C", "E", "A"]);
        const openMidis = isGuitar ? [40, 45, 50, 55, 59, 64] : [67, 60, 64, 69];
        const fingerPalette = {
            0: { fill: GUITAR_FINGER_PALETTE[0].primary, text: GUITAR_FINGER_PALETTE[0].text || "#0F172A" },
            1: { fill: GUITAR_FINGER_PALETTE[1].primary, text: "#1A1506" },
            2: { fill: GUITAR_FINGER_PALETTE[2].primary, text: "#FFFFFF" },
            3: { fill: GUITAR_FINGER_PALETTE[3].primary, text: "#FFFFFF" },
            4: { fill: GUITAR_FINGER_PALETTE[4].primary, text: "#FFFFFF" }
        };

        const positiveFrets = frets.filter((f) => f > 0);
        const minPos = positiveFrets.length > 0 ? Math.min(...positiveFrets) : 1;
        const maxPos = positiveFrets.length > 0 ? Math.max(...positiveFrets) : 4;
        const baseFret = Number.isInteger(guide.baseFret) && guide.baseFret >= 1
            ? guide.baseFret
            : (maxPos > 4 ? minPos : 1);
        const spanNeeded = maxPos > 0 ? (maxPos - baseFret + 1) : 4;
        const numFrets = Math.max(4, Math.min(5, spanNeeded));

        const gridLeft = 28;
        const gridRight = 132;
        const gridW = gridRight - gridLeft;
        const stringStep = gridW / (numStrings - 1);
        const gridTop = 26;
        const fretH = 25;
        const gridBottom = gridTop + numFrets * fretH;
        const viewH = gridBottom + 42;
        const dotR = isGuitar ? 8.1 : 9.4;

        const sx = (i) => gridLeft + i * stringStep;
        const fy = (row) => gridTop + (row + 0.5) * fretH;

        const parts = [];
        parts.push(`<svg class="chord-help-svg" viewBox="0 0 148 ${viewH}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(guide.symbol || "Chord")} diagram">`);

        // Subtle fretboard background plate
        parts.push(`<rect x="${gridLeft - 2}" y="${gridTop}" width="${gridW + 4}" height="${numFrets * fretH}" rx="3" fill="rgba(22, 19, 28, 0.85)" />`);

        // Horizontal fret wires
        for (let r = 0; r <= numFrets; r++) {
            const y = gridTop + r * fretH;
            if (r === 0 && baseFret <= 1) {
                parts.push(`<rect x="${gridLeft - 2.5}" y="${gridTop - 3}" width="${gridW + 5}" height="4.5" rx="2" fill="#E5DAC3" />`);
            } else {
                parts.push(`<line x1="${gridLeft}" y1="${y}" x2="${gridRight}" y2="${y}" stroke="rgba(226, 232, 240, 0.22)" stroke-width="${r === 0 ? 1.5 : 1.1}" />`);
            }
        }

        // Shifted position fret label (e.g. "3fr")
        if (baseFret > 1) {
            parts.push(`<text x="${gridLeft - 6}" y="${fy(0) + 3.5}" text-anchor="end" fill="#E2C98A" font-size="10.5" font-weight="700" font-family="Inter, -apple-system, sans-serif">${baseFret}fr</text>`);
        }

        // Vertical strings (wound bronze tint on Guitar bass strings, muted strings dimmed)
        for (let i = 0; i < numStrings; i++) {
            const x = sx(i);
            const isMuted = frets[i] < 0;
            const isWound = isGuitar && i <= 3;
            const gauge = isGuitar
                ? (2.25 - i * 0.22)
                : ([1.3, 1.85, 1.45, 1.15][i] || 1.4);
            const stroke = isMuted
                ? "rgba(100, 116, 139, 0.30)"
                : (isWound ? "rgba(232, 190, 132, 0.68)" : "rgba(226, 232, 240, 0.54)");
            parts.push(`<line x1="${x.toFixed(1)}" y1="${gridTop}" x2="${x.toFixed(1)}" y2="${gridBottom}" stroke="${stroke}" stroke-width="${gauge.toFixed(2)}" />`);
        }

        // Optional Barre bar overlay
        if (guide.barre && Number.isInteger(guide.barre.fret)) {
            const bRow = guide.barre.fret - baseFret;
            if (bRow >= 0 && bRow < numFrets) {
                const rawFrom = Number.isInteger(guide.barre.fromString)
                    ? guide.barre.fromString
                    : (Number.isInteger(guide.barre.fromTabString) ? (numStrings - 1) - guide.barre.fromTabString : 0);
                const rawTo = Number.isInteger(guide.barre.toString)
                    ? guide.barre.toString
                    : (Number.isInteger(guide.barre.toTabString) ? (numStrings - 1) - guide.barre.toTabString : numStrings - 1);
                const minIdx = Math.max(0, Math.min(numStrings - 1, Math.min(rawFrom, rawTo)));
                const maxIdx = Math.max(0, Math.min(numStrings - 1, Math.max(rawFrom, rawTo)));
                if (maxIdx > minIdx) {
                    const bx1 = sx(minIdx) - dotR + 1;
                    const bx2 = sx(maxIdx) + dotR - 1;
                    const by = fy(bRow) - (dotR - 1.5);
                    const bh = (dotR - 1.5) * 2;
                    const bFinger = Number.isInteger(guide.barre.finger) ? guide.barre.finger : 1;
                    const bStyle = fingerPalette[bFinger] || fingerPalette[1];
                    parts.push(`<rect x="${bx1.toFixed(1)}" y="${by.toFixed(1)}" width="${(bx2 - bx1).toFixed(1)}" height="${bh.toFixed(1)}" rx="${(bh / 2).toFixed(1)}" fill="${bStyle.fill}" fill-opacity="0.38" stroke="${bStyle.fill}" stroke-width="1.4" />`);
                }
            }
        }

        // Open (O), Muted (×), and Finger-Colored Fret Dots
        for (let i = 0; i < numStrings; i++) {
            const x = sx(i);
            const fretVal = frets[i];
            const tabString = (numStrings - 1) - i;
            if (fretVal < 0) {
                const y = gridTop - 12;
                const d = 3.8;
                parts.push(`<g aria-label="Muted ${escapeHtml(stringNames[i])} string"><line x1="${(x - d).toFixed(1)}" y1="${(y - d).toFixed(1)}" x2="${(x + d).toFixed(1)}" y2="${(y + d).toFixed(1)}" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/><line x1="${(x + d).toFixed(1)}" y1="${(y - d).toFixed(1)}" x2="${(x - d).toFixed(1)}" y2="${(y + d).toFixed(1)}" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/></g>`);
            } else if (fretVal === 0) {
                const y = gridTop - 12;
                const midi = openMidis[i];
                parts.push(`<g class="chord-svg-interactive" data-audition-midi="${midi}" data-audition-tab-string="${tabString}" data-audition-fret="0"><title>Tap to hear open ${escapeHtml(stringNames[i])}</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.2" fill="rgba(220, 227, 236, 0.20)" stroke="#DCE3EC" stroke-width="2" /></g>`);
            } else {
                const row = fretVal - baseFret;
                if (row >= 0 && row < numFrets) {
                    const cy = fy(row);
                    const fNum = Math.max(1, Math.min(4, Number.isInteger(fingers[i]) && fingers[i] > 0 ? fingers[i] : 1));
                    const fStyle = fingerPalette[fNum] || fingerPalette[1];
                    const midi = openMidis[i] + fretVal;
                    parts.push(
                        `<g class="chord-svg-interactive" data-audition-midi="${midi}" data-audition-tab-string="${tabString}" data-audition-fret="${fretVal}">` +
                        `<title>${escapeHtml(stringNames[i])} string · Fret ${fretVal} · Finger ${fNum} (tap to hear)</title>` +
                        `<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${dotR.toFixed(1)}" fill="${fStyle.fill}" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" />` +
                        `<text x="${x.toFixed(1)}" y="${(cy + 3.4).toFixed(1)}" text-anchor="middle" fill="${fStyle.text}" font-size="${isGuitar ? "9.5" : "10.5"}" font-weight="800" font-family="Inter, -apple-system, sans-serif">${fNum}</text>` +
                        `</g>`
                    );
                }
            }

            // String name label underneath fretboard
            const lblColor = fretVal < 0 ? "#64748B" : "#CBD5E1";
            parts.push(`<text x="${x.toFixed(1)}" y="${(gridBottom + 15).toFixed(1)}" text-anchor="middle" fill="${lblColor}" font-size="10.5" font-weight="${fretVal < 0 ? "500" : "700"}" font-family="Inter, -apple-system, sans-serif">${escapeHtml(stringNames[i])}</text>`);
        }

        // Directional strum sweep arrow across ONLY active strummed strings
        const activeIdxs = [];
        for (let i = 0; i < numStrings; i++) {
            if (frets[i] >= 0) activeIdxs.push(i);
        }
        if (activeIdxs.length >= 2) {
            const minA = activeIdxs[0];
            const maxA = activeIdxs[activeIdxs.length - 1];
            const arrowY = gridBottom + 30;
            const x1 = sx(minA) - 4;
            const x2 = sx(maxA) + 4;
            const isUp = guide.strumDirection === "up";
            const arrowColor = isUp ? "#A8E2F4" : "#93C5FD";
            if (isUp) {
                // Up-strum sweeps treble (right) -> bass (left)
                parts.push(`<line x1="${x2.toFixed(1)}" y1="${arrowY}" x2="${(x1 + 5).toFixed(1)}" y2="${arrowY}" stroke="${arrowColor}" stroke-width="2" stroke-linecap="round" />`);
                parts.push(`<polyline points="${(x1 + 8.5).toFixed(1)},${arrowY - 4} ${x1.toFixed(1)},${arrowY} ${(x1 + 8.5).toFixed(1)},${arrowY + 4}" fill="none" stroke="${arrowColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`);
            } else {
                // Down-strum sweeps bass (left) -> treble (right)
                parts.push(`<line x1="${x1.toFixed(1)}" y1="${arrowY}" x2="${(x2 - 5).toFixed(1)}" y2="${arrowY}" stroke="${arrowColor}" stroke-width="2" stroke-linecap="round" />`);
                parts.push(`<polyline points="${(x2 - 8.5).toFixed(1)},${arrowY - 4} ${x2.toFixed(1)},${arrowY} ${(x2 - 8.5).toFixed(1)},${arrowY + 4}" fill="none" stroke="${arrowColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`);
            }
        }

        parts.push("</svg>");
        return parts.join("");
    }

    _positionChordHelpPopover(brick) {
        const pop = this.dom?.chordHelpPopover;
        if (!pop || !this.canvas || typeof this.canvas.getBoundingClientRect !== "function") return;
        const vw = typeof window !== "undefined" ? (window.innerWidth || 1280) : 1280;
        const vh = typeof window !== "undefined" ? (window.innerHeight || 800) : 800;
        const margin = 12;
        const gap = 10;

        const canvasRect = this.canvas.getBoundingClientRect();
        const bx = canvasRect.left + (Number(brick?.x) || 0);
        const by = canvasRect.top + (Number(brick?.y) || 0);
        const bw = Math.max(24, Number(brick?.w) || 48);
        const bh = Math.max(24, Number(brick?.h) || 72);
        const bRight = bx + bw;
        const bBottom = by + bh;
        const bCenterX = bx + bw / 2;
        const bCenterY = by + bh / 2;

        const popRect = typeof pop.getBoundingClientRect === "function"
            ? pop.getBoundingClientRect()
            : { width: 368, height: 300 };
        const popW = Math.min(vw - margin * 2, Math.max(260, popRect.width || 368));
        const popH = Math.min(vh - margin * 2, Math.max(180, popRect.height || 296));

        const clampX = (x) => Math.max(margin, Math.min(vw - popW - margin, x));
        const clampY = (y) => Math.max(margin, Math.min(vh - popH - margin, y));

        let left;
        let top;
        if (by - gap - popH >= margin) {
            // Prefer above brick
            left = clampX(bCenterX - popW / 2);
            top = by - gap - popH;
        } else if (bRight + gap + popW <= vw - margin) {
            // Next prefer right of brick
            left = bRight + gap;
            top = clampY(bCenterY - popH / 2);
        } else if (bx - gap - popW >= margin) {
            // Next prefer left of brick
            left = bx - gap - popW;
            top = clampY(bCenterY - popH / 2);
        } else if (bBottom + gap + popH <= vh - margin) {
            // Next prefer below brick
            left = clampX(bCenterX - popW / 2);
            top = bBottom + gap;
        } else {
            // Compact viewport fallback: opposite horizontal side from brick, strictly clamped
            left = bCenterX < vw / 2
                ? clampX(bRight + gap)
                : clampX(bx - gap - popW);
            top = clampY(bCenterY - popH / 2);
        }

        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
    }

    _repositionOpenChordHelpAfterResize() {
        const st = this._chordHelpState;
        if (!st || !st.visible || !st.brick) return;
        const targetId = this._getBrickId(st.brick);
        let updatedBrick = st.brick;
        const visibleList = this.renderer && typeof this.renderer.getVisibleStrumBricks === "function"
            ? this.renderer.getVisibleStrumBricks()
            : null;
        if (Array.isArray(visibleList)) {
            const found = visibleList.find((b) => this._getBrickId(b) === targetId);
            if (!found) {
                this.closeChordHelpPopover();
                return;
            }
            updatedBrick = found;
            st.brick = found;
        }
        this._positionChordHelpPopover(updatedBrick);
    }

    _previewChordHelpOnFretboard(brick, guide) {
        const rawNotes = (Array.isArray(brick?.notes) && brick.notes.length > 0)
            ? brick.notes
            : (Array.isArray(guide?.notes) ? guide.notes : []);
        if (rawNotes.length === 0) return;
        const enriched = rawNotes.map((n) => ({
            ...n,
            chordSymbol: n.chordSymbol || guide?.symbol || brick?.chordSymbol || null,
            playStyle: n.playStyle || "strum",
            isChordNote: true,
            lane: "chords"
        }));
        if (this.game && typeof this.game.previewChordOnFretboard === "function") {
            this.game.previewChordOnFretboard(enriched);
        } else if (this.keyboard && typeof this.keyboard.setTargetNotes === "function") {
            this.keyboard.setTargetNotes(enriched);
        }
    }

    _showChordHelpForBrick(brick, { pinned = false } = {}) {
        const pop = this.dom?.chordHelpPopover;
        if (!pop || !brick || !this._canInspectStrumBricks()) return;
        this.closeFingerLegendPopover();

        const st = this._chordHelpState;
        const guide = this._resolveChordGuideForBrick(brick);
        const isUp = guide.strumDirection === "up";
        const brickId = this._getBrickId(brick);

        st.visible = true;
        st.pinned = Boolean(pinned);
        st.brick = brick;
        st.guide = guide;

        if (this.dom.chordHelpSymbol) {
            const sym = guide.symbol || brick.chordSymbol || "Chord";
            const cStyle = getChordColorStyle(sym);
            this.dom.chordHelpSymbol.innerHTML = `<span class="chord-help-color-dot" style="background:${escapeHtml(cStyle.mid)};border-color:${escapeHtml(cStyle.accent)}" aria-hidden="true"></span>${escapeHtml(sym)}`;
        }
        if (this.dom.chordHelpQuality) {
            const qText = guide.qualityLabel || (guide.displayName && guide.displayName !== guide.symbol ? guide.displayName : "");
            this.dom.chordHelpQuality.textContent = qText;
            this.dom.chordHelpQuality.style.display = qText ? "" : "none";
        }
        if (this.dom.chordHelpStrumPill) {
            this.dom.chordHelpStrumPill.textContent = isUp
                ? `${guide.strumArrow || "↑"} ${guide.strumLabel || "Up Strum"}`
                : `${guide.strumArrow || "↓"} ${guide.strumLabel || "Down Strum"}`;
            this.dom.chordHelpStrumPill.classList.toggle("is-up", isUp);
            this.dom.chordHelpStrumPill.classList.toggle("is-down", !isUp);
        }
        if (this.dom.chordHelpPinBadge) {
            this.dom.chordHelpPinBadge.style.display = st.pinned ? "inline-flex" : "none";
        }
        if (this.dom.chordHelpPatternRow) {
            const sp = guide.strumPattern;
            if (sp && (sp.name || sp.notation)) {
                this.dom.chordHelpPatternRow.style.display = "flex";
                if (this.dom.chordHelpPatternName) {
                    this.dom.chordHelpPatternName.textContent = sp.name || "Strum Pattern";
                }
                if (this.dom.chordHelpPatternNotation) {
                    this.dom.chordHelpPatternNotation.textContent = sp.notation || "";
                }
            } else {
                this.dom.chordHelpPatternRow.style.display = "none";
            }
        }
        if (this.dom.chordHelpDiagramWrap) {
            this.dom.chordHelpDiagramWrap.innerHTML = this._renderChordHelpSvg(guide);
        }
        if (this.dom.chordHelpSweepText) {
            this.dom.chordHelpSweepText.textContent = guide.strumSweepText || (
                isUp ? "↑ Sweep treble → bass" : "↓ Sweep bass → treble"
            );
            this.dom.chordHelpSweepText.classList.toggle("is-up", isUp);
        }

        // Plain-English finger placement steps
        if (this.dom.chordHelpFingerSteps) {
            const placements = Array.isArray(guide.fingerPlacements) ? guide.fingerPlacements : [];
            const rawSteps = Array.isArray(guide.fingerSteps) ? guide.fingerSteps : [];
            if (placements.length > 0) {
                const openHex = GUITAR_FINGER_PALETTE[0].primary;
                const fallbackColors = {
                    0: openHex,
                    1: GUITAR_FINGER_PALETTE[1].primary,
                    2: GUITAR_FINGER_PALETTE[2].primary,
                    3: GUITAR_FINGER_PALETTE[3].primary,
                    4: GUITAR_FINGER_PALETTE[4].primary
                };
                this.dom.chordHelpFingerSteps.innerHTML = placements.map((p) => {
                    const fNum = Number.isInteger(p.finger) ? p.finger : 1;
                    const bg = p.fingerColor || fallbackColors[fNum] || GUITAR_FINGER_PALETTE[1].primary;
                    const isLight = fNum === 0 || fNum === 1;
                    const badgeLabel = fNum === 0 ? "O" : String(fNum);
                    return `
                        <li class="chord-help-step-item">
                            <span class="chord-help-finger-dot${isLight ? " is-light-dot" : ""}" style="background:${escapeHtml(bg)}">${badgeLabel}</span>
                            <span>${escapeHtml(p.text || "")}</span>
                        </li>
                    `;
                }).join("");
            } else if (rawSteps.length > 0) {
                const openHex = GUITAR_FINGER_PALETTE[0].primary;
                this.dom.chordHelpFingerSteps.innerHTML = rawSteps.map((stepText) => `
                    <li class="chord-help-step-item">
                        <span class="chord-help-finger-dot is-light-dot" style="background:${openHex}">O</span>
                        <span>${escapeHtml(stepText)}</span>
                    </li>
                `).join("");
            } else {
                const openHex = GUITAR_FINGER_PALETTE[0].primary;
                this.dom.chordHelpFingerSteps.innerHTML = `
                    <li class="chord-help-step-item">
                        <span class="chord-help-finger-dot is-light-dot" style="background:${openHex}">O</span>
                        <span>All active strings ring open — no fretting fingers needed.</span>
                    </li>
                `;
            }
        }

        // Open / muted string summary
        if (this.dom.chordHelpStringsSummary) {
            const summaryBits = [];
            if (guide.openSummary) {
                summaryBits.push(`<span>${escapeHtml(guide.openSummary)}</span>`);
            }
            if (guide.muteSummary) {
                summaryBits.push(`<span>${escapeHtml(guide.muteSummary)}</span>`);
            }
            if (summaryBits.length > 0) {
                this.dom.chordHelpStringsSummary.innerHTML = summaryBits.join(" · ");
                this.dom.chordHelpStringsSummary.style.display = "block";
            } else {
                this.dom.chordHelpStringsSummary.innerHTML = "";
                this.dom.chordHelpStringsSummary.style.display = "none";
            }
        }

        if (this.dom.chordHelpTip) {
            if (guide.tip) {
                this.dom.chordHelpTip.textContent = guide.tip;
                this.dom.chordHelpTip.style.display = "block";
            } else {
                this.dom.chordHelpTip.textContent = "";
                this.dom.chordHelpTip.style.display = "none";
            }
        }

        if (this.dom.chordHelpAuditionLabel) {
            this.dom.chordHelpAuditionLabel.textContent = isUp ? "Hear Up Strum" : "Hear Down Strum";
        }
        if (this.dom.chordHelpFooterHint) {
            this.dom.chordHelpFooterHint.textContent = st.pinned
                ? "Tap dots or Hear Strum · Esc"
                : "Click brick to pin · Esc";
        }

        // Highlight brick on canvas & shape on bottom fretboard dock
        if (st.pinned) {
            this._setRendererPinnedBrick(brickId);
        } else {
            this._setRendererHoveredBrick(brickId);
        }
        this._previewChordHelpOnFretboard(brick, guide);

        pop.style.display = "flex";
        pop.classList.toggle("is-pinned", st.pinned);
        this._positionChordHelpPopover(brick);
        pop.classList.add("is-open");
    }

    _auditionCurrentChordHelp() {
        const st = this._chordHelpState;
        if (!st || !st.visible || !st.guide) return;
        const direction = st.guide.strumDirection === "up" ? "up" : "down";
        const notes = (Array.isArray(st.brick?.notes) && st.brick.notes.length > 0)
            ? st.brick.notes
            : (Array.isArray(st.guide.notes) ? st.guide.notes : st.guide.symbol);
        const dur = Math.max(0.85, Math.min(1.6, Number(st.brick?.duration) || 1.0));

        if (this.pianoSynth && typeof this.pianoSynth.init === "function") {
            this.pianoSynth.init();
        }
        if (this.game && typeof this.game.auditionChordStrum === "function") {
            this.game.auditionChordStrum(notes, direction, {
                duration: dur,
                highlightFretboard: true
            });
        } else if (this.synth) {
            if (typeof this.synth.init === "function") this.synth.init();
            if (typeof this.synth.playStrum === "function" && Array.isArray(notes)) {
                this.synth.playStrum(notes, direction, {
                    duration: dur,
                    velocity: 0.86,
                    ignoreMute: true
                });
            }
        }

        const btn = this.dom?.btnAuditionChordStrum;
        if (btn && btn.classList) {
            btn.classList.add("is-auditioning");
            if (st.auditionTimer) clearTimeout(st.auditionTimer);
            st.auditionTimer = setTimeout(() => {
                btn.classList.remove("is-auditioning");
                st.auditionTimer = null;
            }, 340);
        }
    }

    closeChordHelpPopover({ preserveHover = false } = {}) {
        const st = this._chordHelpState;
        if (!st) return;
        this._clearChordHelpTimers();

        const wasVisible = st.visible;
        st.visible = false;
        st.pinned = false;
        st.brick = null;
        st.guide = null;
        st.pointerOverPopover = false;

        if (!preserveHover) {
            st.lastHoveredBrickId = null;
            if (this.canvas && this.canvas.classList) {
                this.canvas.classList.remove("strum-brick-hover");
            }
            this._setRendererHoveredBrick(null);
        }
        this._setRendererPinnedBrick(null);

        const pop = this.dom?.chordHelpPopover;
        if (pop) {
            if (pop.classList) {
                pop.classList.remove("is-open", "is-pinned");
            }
            pop.style.display = "none";
        }

        if (wasVisible) {
            if (this.game && typeof this.game.clearChordPreviewOnFretboard === "function") {
                this.game.clearChordPreviewOnFretboard();
            } else if (this.keyboard && typeof this.keyboard.clearTargetHighlights === "function") {
                this.keyboard.clearTargetHighlights();
                if (this.game && !this.game.isPlaying && typeof this.game.renderCurrentFrame === "function") {
                    this.game.renderCurrentFrame();
                }
            }
        }
    }

    bindChordHelpEvents() {
        const pop = this.dom?.chordHelpPopover;
        if (this.canvas && typeof this.canvas.addEventListener === "function") {
            this.canvas.addEventListener("pointerdown", (e) => {
                if (this._chordHelpState) {
                    this._chordHelpState.lastPointerType = e.pointerType || "mouse";
                }
            });

            this.canvas.addEventListener("pointermove", (e) => {
                if (e.pointerType === "touch") return;
                const st = this._chordHelpState;
                if (!st) return;

                if (!this._canInspectStrumBricks()) {
                    if (st.lastHoveredBrickId !== null) {
                        st.lastHoveredBrickId = null;
                        this.canvas.classList?.remove("strum-brick-hover");
                        this._setRendererHoveredBrick(null);
                    }
                    if (st.visible) this.closeChordHelpPopover();
                    return;
                }

                const pt = this._getCanvasCoordsFromEvent(e);
                if (!pt) return;
                const hit = this._hitTestActiveStrumBrick(pt.x, pt.y);
                const hitId = this._getBrickId(hit);
                this.canvas.classList?.toggle("strum-brick-hover", Boolean(hit));

                if (hitId !== st.lastHoveredBrickId) {
                    st.lastHoveredBrickId = hitId;
                    this._setRendererHoveredBrick(hitId);
                }

                // While pinned, keep the pinned chord card open (hover outlines other bricks; click switches!)
                if (st.pinned) return;

                if (hit) {
                    if (st.hideTimer) {
                        clearTimeout(st.hideTimer);
                        st.hideTimer = null;
                    }
                    const currentId = this._getBrickId(st.brick);
                    if (st.visible && currentId === hitId) {
                        return;
                    }
                    if (st.visible) {
                        this._showChordHelpForBrick(hit, { pinned: false });
                    } else {
                        if (st.hoverTimer) clearTimeout(st.hoverTimer);
                        st.hoverTimer = setTimeout(() => {
                            st.hoverTimer = null;
                            if (!this._canInspectStrumBricks() || st.pinned) return;
                            if (st.lastHoveredBrickId === hitId) {
                                this._showChordHelpForBrick(hit, { pinned: false });
                            }
                        }, 80);
                    }
                } else {
                    if (st.hoverTimer) {
                        clearTimeout(st.hoverTimer);
                        st.hoverTimer = null;
                    }
                    if (st.visible && !st.pointerOverPopover && !st.hideTimer) {
                        st.hideTimer = setTimeout(() => {
                            st.hideTimer = null;
                            if (!st.pinned && !st.pointerOverPopover) {
                                this.closeChordHelpPopover();
                            }
                        }, 180);
                    }
                }
            });

            this.canvas.addEventListener("pointerleave", () => {
                const st = this._chordHelpState;
                if (!st) return;
                if (st.hoverTimer) {
                    clearTimeout(st.hoverTimer);
                    st.hoverTimer = null;
                }
                this.canvas.classList?.remove("strum-brick-hover");
                if (!st.visible || st.pinned) {
                    st.lastHoveredBrickId = null;
                    this._setRendererHoveredBrick(null);
                }
                if (st.visible && !st.pinned && !st.hideTimer) {
                    st.hideTimer = setTimeout(() => {
                        st.hideTimer = null;
                        if (!st.pinned && !st.pointerOverPopover) {
                            this.closeChordHelpPopover();
                        }
                    }, 180);
                }
            });

            this.canvas.addEventListener("click", (e) => {
                const st = this._chordHelpState;
                if (!st) return;
                if (!this._canInspectStrumBricks()) {
                    if (st.visible) this.closeChordHelpPopover();
                    return;
                }
                const pt = this._getCanvasCoordsFromEvent(e);
                if (!pt) return;
                const hit = this._hitTestActiveStrumBrick(pt.x, pt.y);
                if (hit) {
                    this._clearChordHelpTimers();
                    this._showChordHelpForBrick(hit, { pinned: true });
                } else if (st.visible) {
                    this.closeChordHelpPopover();
                }
            });
        }

        if (pop && typeof pop.addEventListener === "function") {
            pop.addEventListener("pointerenter", () => {
                const st = this._chordHelpState;
                if (!st) return;
                st.pointerOverPopover = true;
                if (st.hideTimer) {
                    clearTimeout(st.hideTimer);
                    st.hideTimer = null;
                }
            });

            pop.addEventListener("pointerleave", () => {
                const st = this._chordHelpState;
                if (!st) return;
                st.pointerOverPopover = false;
                if (st.visible && !st.pinned && !st.hideTimer) {
                    st.hideTimer = setTimeout(() => {
                        st.hideTimer = null;
                        if (!st.pinned && !st.pointerOverPopover) {
                            this.closeChordHelpPopover();
                        }
                    }, 180);
                }
            });
        }

        this.dom.btnCloseChordHelp?.addEventListener("click", () => {
            this.closeChordHelpPopover();
        });

        this.dom.btnAuditionChordStrum?.addEventListener("click", () => {
            this._auditionCurrentChordHelp();
        });

        this.dom.btnChordHelpExploreFretboard?.addEventListener("click", () => {
            const sym = this._chordHelpState?.guide?.symbol || this._chordHelpState?.brick?.chordSymbol || null;
            this.closeChordHelpPopover();
            this.openFretboardLab(sym);
        });

        // Allow tapping individual finger dots / open strings in the chord SVG to audition that string
        this.dom.chordHelpDiagramWrap?.addEventListener("click", (e) => {
            const target = e.target?.closest ? e.target.closest("[data-audition-midi]") : null;
            if (!target) return;
            const midi = Number(target.dataset.auditionMidi);
            const tabString = Number(target.dataset.auditionTabString);
            const fret = Number(target.dataset.auditionFret);
            if (!Number.isFinite(midi)) return;
            if (this.pianoSynth && typeof this.pianoSynth.init === "function") {
                this.pianoSynth.init();
            }
            if (this.synth) {
                if (typeof this.synth.init === "function") this.synth.init();
                if (typeof this.synth.playNote === "function") {
                    this.synth.playNote(midi, 0.85, 0.86, {
                        string: Number.isInteger(tabString) ? tabString : 0,
                        fret: Number.isInteger(fret) ? fret : 0,
                        ignoreMute: true
                    });
                }
            }
        });

        // Dismiss pinned popover on outside click/tap (preserving interactive bottom fretboard taps)
        if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
            document.addEventListener("pointerdown", (e) => {
                const st = this._chordHelpState;
                if (!st || !st.visible || !st.pinned) return;
                const t = e.target;
                if (!t) return;
                if (pop && pop.contains && pop.contains(t)) return;
                if (this.canvas && (t === this.canvas || (this.canvas.contains && this.canvas.contains(t)))) return;
                if (this.ukuleleFretboardEl && this.ukuleleFretboardEl.contains && this.ukuleleFretboardEl.contains(t)) return;
                if (this.guitarFretboardEl && this.guitarFretboardEl.contains && this.guitarFretboardEl.contains(t)) return;
                this.closeChordHelpPopover();
            });
        }
    }

    /* ======================================================================
       New Chord Unlocked Conservatory Modal (Piano, Ukulele & Acoustic Guitar)
       ====================================================================== */

    _loadSeenChords() {
        const empty = { piano: [], ukulele: [], guitar: [] };
        try {
            if (typeof localStorage === "undefined" || !localStorage || typeof localStorage.getItem !== "function") {
                return empty;
            }
            const raw = localStorage.getItem(SEEN_CHORDS_STORAGE_KEY);
            if (!raw) return empty;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object") return empty;
            return {
                piano: Array.isArray(parsed.piano) ? parsed.piano.map(String) : [],
                ukulele: Array.isArray(parsed.ukulele) ? parsed.ukulele.map(String) : [],
                guitar: Array.isArray(parsed.guitar) ? parsed.guitar.map(String) : []
            };
        } catch (_err) {
            return empty;
        }
    }

    _hasSeenChord(instrument, chordSymbol) {
        const inst = (instrument === "ukulele" || instrument === "guitar") ? instrument : "piano";
        const sym = String(chordSymbol || "").trim();
        if (!sym) return true;
        const store = this._loadSeenChords();
        return store[inst].includes(sym);
    }

    _markChordSeen(instrument, chordSymbol) {
        const inst = (instrument === "ukulele" || instrument === "guitar") ? instrument : "piano";
        const sym = String(chordSymbol || "").trim();
        if (!sym) return;
        try {
            if (typeof localStorage === "undefined" || !localStorage || typeof localStorage.setItem !== "function") {
                return;
            }
            const store = this._loadSeenChords();
            if (!store[inst].includes(sym)) {
                store[inst].push(sym);
                localStorage.setItem(SEEN_CHORDS_STORAGE_KEY, JSON.stringify(store));
            }
        } catch (_err) {}
    }

    _renderPianoChordSvg(pianoGuide) {
        const rhMidis = Array.isArray(pianoGuide?.rhMidis)
            ? pianoGuide.rhMidis.map(Number).filter(Number.isFinite)
            : [60, 64, 67];
        const rhFingers = Array.isArray(pianoGuide?.rhFingers)
            ? pianoGuide.rhFingers.map(Number)
            : [1, 3, 5];
        const rhKeys = Array.isArray(pianoGuide?.rhKeys) ? pianoGuide.rhKeys : [];
        const lhMidis = Array.isArray(pianoGuide?.lhMidis)
            ? pianoGuide.lhMidis.map(Number).filter(Number.isFinite)
            : [];
        const lhFingers = Array.isArray(pianoGuide?.lhFingers)
            ? pianoGuide.lhFingers.map(Number)
            : [];
        const lhKeys = Array.isArray(pianoGuide?.lhKeys) ? pianoGuide.lhKeys : [];

        // Choose a clean 15-white-key (2 full octaves + top tonic) window that keeps all RH keys comfortably centered
        const minRh = rhMidis.length ? Math.min(...rhMidis) : 60;
        const maxRh = rhMidis.length ? Math.max(...rhMidis) : 67;
        let startMidi = 48; // C3..C5 (MIDI 48..72)
        let endMidi = 72;
        if (maxRh > 72 && maxRh <= 77 && minRh >= 53) {
            startMidi = 53; // F3..F5
            endMidi = 77;
        } else if (maxRh > 72) {
            startMidi = 60; // C4..C6
            endMidi = 84;
        } else if (minRh < 48) {
            startMidi = 36; // C2..C4
            endMidi = 60;
        }

        // Canonical 5-finger palette (1=T #48A870, 2=1 #F0C830, 3=2 #6848F8, 4=3 #4090F8, 5=4 #E86078)
        const getFingerStyle = (fNum) => {
            const clamped = Math.max(1, Math.min(5, Number.isInteger(fNum) ? fNum : 1));
            const entry = FINGER_PALETTE[clamped] || FINGER_PALETTE[1];
            return {
                label: entry.diagramLabel || (clamped === 1 ? "T" : String(clamped - 1)),
                fill: entry.primary,
                text: clamped === 2 ? "#1A1506" : "#FFFFFF"
            };
        };

        const rhMap = new Map();
        rhMidis.forEach((m, idx) => {
            const fNum = Number.isFinite(rhFingers[idx]) ? rhFingers[idx] : ([1, 3, 5, 2, 4][idx] || 1);
            const keyName = rhKeys[idx] || midiToNoteName(m);
            rhMap.set(m, { hand: "RH", finger: fNum, style: getFingerStyle(fNum), keyName });
        });

        const lhMap = new Map();
        lhMidis.forEach((m, idx) => {
            if (rhMap.has(m)) return;
            const fNum = Number.isFinite(lhFingers[idx]) ? lhFingers[idx] : (idx === 0 ? 5 : 1);
            const keyName = lhKeys[idx] || midiToNoteName(m);
            lhMap.set(m, { hand: "LH", finger: fNum, style: getFingerStyle(fNum), keyName });
        });

        const isBlackPc = (pc) => pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
        const blackOffsetMap = { 1: -0.9, 3: 0.9, 6: -1.1, 8: 0, 10: 1.1 };

        const padX = 7.5;
        const whiteW = 21;
        const whiteH = 92;
        const blackW = 13.4;
        const blackH = 56;
        const keyTop = 14;

        const whiteKeyRects = [];
        const blackKeyRects = [];
        let whiteIdx = 0;
        for (let m = startMidi; m <= endMidi; m++) {
            const pc = ((m % 12) + 12) % 12;
            if (!isBlackPc(pc)) {
                whiteKeyRects.push({ midi: m, x: padX + whiteIdx * whiteW });
                whiteIdx++;
            } else {
                const prevWhiteX = padX + Math.max(0, whiteIdx - 1) * whiteW;
                const bx = prevWhiteX + whiteW - (blackW / 2) + (blackOffsetMap[pc] || 0);
                blackKeyRects.push({ midi: m, x: bx });
            }
        }

        const totalW = padX * 2 + whiteKeyRects.length * whiteW;
        const viewH = 130;
        const parts = [];

        parts.push(`<svg class="piano-chord-svg" viewBox="0 0 ${totalW.toFixed(1)} ${viewH}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(pianoGuide?.symbol || "Piano")} chord keyboard diagram">`);
        parts.push(
            `<defs>` +
            `<linearGradient id="mlIvoryKey" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FAF7F0"/><stop offset="100%" stop-color="#E5DFD3"/></linearGradient>` +
            `<linearGradient id="mlEbonyKey" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#273041"/><stop offset="100%" stop-color="#0E121B"/></linearGradient>` +
            `</defs>`
        );

        // Obsidian piano case bezel & subtle burgundy felt rail
        parts.push(`<rect x="2" y="6" width="${(totalW - 4).toFixed(1)}" height="${(whiteH + 13).toFixed(1)}" rx="7" fill="#0B0F17" stroke="rgba(255,255,255,0.12)" stroke-width="1" />`);
        parts.push(`<rect x="${padX.toFixed(1)}" y="${(keyTop - 3).toFixed(1)}" width="${(whiteKeyRects.length * whiteW).toFixed(1)}" height="3" fill="#6D2839" />`);

        // Render White Keys
        for (const wk of whiteKeyRects) {
            const rh = rhMap.get(wk.midi);
            const lh = lhMap.get(wk.midi);
            const active = rh || lh;
            const cx = wk.x + whiteW / 2;
            const noteLbl = active ? active.keyName : midiToNoteName(wk.midi);
            const isMiddleC = wk.midi === 60;

            parts.push(`<g class="chord-svg-interactive" data-audition-midi="${wk.midi}">`);
            parts.push(`<title>${escapeHtml(noteLbl)}${active ? ` (${active.hand} · Finger ${active.style.label})` : ""} — tap to hear</title>`);
            parts.push(`<rect x="${(wk.x + 0.6).toFixed(1)}" y="${keyTop}" width="${(whiteW - 1.2).toFixed(1)}" height="${whiteH}" rx="2.5" fill="url(#mlIvoryKey)" stroke="rgba(15, 23, 42, 0.32)" stroke-width="0.9" />`);

            if (rh) {
                parts.push(`<rect x="${(wk.x + 1.2).toFixed(1)}" y="${keyTop}" width="${(whiteW - 2.4).toFixed(1)}" height="${whiteH - 0.8}" rx="2.2" fill="${rh.style.fill}" fill-opacity="0.28" />`);
                parts.push(`<circle cx="${cx.toFixed(1)}" cy="${(keyTop + whiteH - 17).toFixed(1)}" r="7.8" fill="${rh.style.fill}" stroke="rgba(255,255,255,0.68)" stroke-width="1.2" />`);
                parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop + whiteH - 13.6).toFixed(1)}" text-anchor="middle" fill="${rh.style.text}" font-size="9.2" font-weight="800" font-family="Inter, -apple-system, sans-serif">${escapeHtml(rh.style.label)}</text>`);
                parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop + whiteH + 17).toFixed(1)}" text-anchor="middle" fill="#EEF2F6" font-size="9.5" font-weight="700" font-family="Inter, -apple-system, sans-serif">${escapeHtml(rh.keyName)}</text>`);
            } else if (lh) {
                parts.push(`<rect x="${(wk.x + 1.2).toFixed(1)}" y="${keyTop}" width="${(whiteW - 2.4).toFixed(1)}" height="${whiteH - 0.8}" rx="2.2" fill="${lh.style.fill}" fill-opacity="0.16" />`);
                parts.push(`<circle cx="${cx.toFixed(1)}" cy="${(keyTop + whiteH - 17).toFixed(1)}" r="7.2" fill="rgba(15, 23, 42, 0.85)" stroke="${lh.style.fill}" stroke-width="1.8" />`);
                parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop + whiteH - 13.8).toFixed(1)}" text-anchor="middle" fill="${lh.style.fill}" font-size="8.6" font-weight="800" font-family="Inter, -apple-system, sans-serif">${escapeHtml(lh.style.label)}</text>`);
                parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop + whiteH + 17).toFixed(1)}" text-anchor="middle" fill="#94A3B8" font-size="9" font-weight="600" font-family="Inter, -apple-system, sans-serif">${escapeHtml(lh.keyName)}</text>`);
            }

            if (isMiddleC) {
                if (!active) {
                    parts.push(`<circle cx="${cx.toFixed(1)}" cy="${(keyTop + whiteH - 9).toFixed(1)}" r="2.6" fill="#C9A85C" />`);
                    parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop + whiteH + 17).toFixed(1)}" text-anchor="middle" fill="#E2C98A" font-size="9" font-weight="700" font-family="Inter, -apple-system, sans-serif">C4</text>`);
                } else {
                    parts.push(`<circle cx="${cx.toFixed(1)}" cy="${(keyTop + whiteH - 31).toFixed(1)}" r="2.3" fill="#E2C98A" />`);
                }
            }
            parts.push("</g>");
        }

        // Render Black Keys on top
        for (const bk of blackKeyRects) {
            const rh = rhMap.get(bk.midi);
            const lh = lhMap.get(bk.midi);
            const active = rh || lh;
            const cx = bk.x + blackW / 2;
            const noteLbl = active ? active.keyName : midiToNoteName(bk.midi);

            parts.push(`<g class="chord-svg-interactive" data-audition-midi="${bk.midi}">`);
            parts.push(`<title>${escapeHtml(noteLbl)}${active ? ` (${active.hand} · Finger ${active.style.label})` : ""} — tap to hear</title>`);
            parts.push(`<rect x="${bk.x.toFixed(1)}" y="${keyTop}" width="${blackW.toFixed(1)}" height="${blackH}" rx="2.2" fill="url(#mlEbonyKey)" stroke="rgba(255,255,255,0.12)" stroke-width="0.7" />`);

            if (rh) {
                parts.push(`<rect x="${(bk.x + 0.8).toFixed(1)}" y="${keyTop}" width="${(blackW - 1.6).toFixed(1)}" height="${blackH - 1}" rx="1.8" fill="${rh.style.fill}" fill-opacity="0.45" />`);
                parts.push(`<circle cx="${cx.toFixed(1)}" cy="${(keyTop + blackH - 11.5).toFixed(1)}" r="6.2" fill="${rh.style.fill}" stroke="rgba(255,255,255,0.75)" stroke-width="1.1" />`);
                parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop + blackH - 8.4).toFixed(1)}" text-anchor="middle" fill="${rh.style.text}" font-size="8.2" font-weight="800" font-family="Inter, -apple-system, sans-serif">${escapeHtml(rh.style.label)}</text>`);
                parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop - 5).toFixed(1)}" text-anchor="middle" fill="#EEF2F6" font-size="8.4" font-weight="700" font-family="Inter, -apple-system, sans-serif">${escapeHtml(rh.keyName)}</text>`);
            } else if (lh) {
                parts.push(`<rect x="${(bk.x + 0.8).toFixed(1)}" y="${keyTop}" width="${(blackW - 1.6).toFixed(1)}" height="${blackH - 1}" rx="1.8" fill="${lh.style.fill}" fill-opacity="0.24" />`);
                parts.push(`<circle cx="${cx.toFixed(1)}" cy="${(keyTop + blackH - 11.5).toFixed(1)}" r="5.8" fill="rgba(15,23,42,0.88)" stroke="${lh.style.fill}" stroke-width="1.5" />`);
                parts.push(`<text x="${cx.toFixed(1)}" y="${(keyTop + blackH - 8.5).toFixed(1)}" text-anchor="middle" fill="${lh.style.fill}" font-size="7.8" font-weight="800" font-family="Inter, -apple-system, sans-serif">${escapeHtml(lh.style.label)}</text>`);
            }
            parts.push("</g>");
        }

        parts.push("</svg>");

        const fingerShortNames = { 1: "Thumb", 2: "Index", 3: "Middle", 4: "Ring", 5: "Pinky" };
        const rhLabelList = rhMidis.map((m, i) => {
            const kName = rhKeys[i] || midiToNoteName(m);
            const fNum = Number.isFinite(rhFingers[i]) ? rhFingers[i] : ([1, 3, 5, 2, 4][i] || 1);
            const fStyle = getFingerStyle(fNum);
            const fWord = fingerShortNames[fNum] || `F${fNum}`;
            return `${kName} (${fWord} · ${fStyle.label})`;
        }).join(" · ");
        const lhLabelList = lhMidis.map((m, i) => lhKeys[i] || midiToNoteName(m)).join(" + ");
        const caption = lhLabelList
            ? `Right Hand: ${rhLabelList}  |  LH Bass: ${lhLabelList}`
            : `Right Hand: ${rhLabelList}`;
        return (
            `${parts.join("")}` +
            `<div class="piano-chord-caption">${escapeHtml(caption)}</div>` +
            `<div class="piano-chord-legend-note">Studio key badges: T = Thumb (1) · 1 = Index (2) · 2 = Middle (3) · 3 = Ring (4) · 4 = Pinky (5)</div>`
        );
    }

    openChordUnlockModal(instrument, chordSymbol, { levelNum = null, lessonOrder = null, autoTriggered = false } = {}) {
        const modal = this.dom?.chordUnlockModal;
        const inst = (instrument === "ukulele" || instrument === "guitar") ? instrument : "piano";
        const sym = String(chordSymbol || "").trim();
        if (!modal || !sym || this.isVocalMode()) return;

        if (this.game && (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading)) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
        this.closeChordHelpPopover();
        this.closeFingerLegendPopover();
        this.hideTimingDriftToast({ reason: "modal_open" });
        this.hideTempoAssistToast({ reason: "modal_open" });

        const info = typeof getChordUnlockInfo === "function"
            ? getChordUnlockInfo(inst, sym)
            : null;
        let guide = null;
        let diagramHtml = "";

        const cardEl = modal.querySelector ? modal.querySelector(".chord-unlock-card") : null;
        if (inst === "piano") {
            const pGuide = (typeof getPianoChordGuide === "function" ? getPianoChordGuide(sym) : null) || info || {
                instrument: "piano",
                symbol: sym,
                displayName: sym,
                rhMidis: [60, 64, 67],
                rhKeys: ["C4", "E4", "G4"],
                rhFingers: [1, 3, 5],
                lhMidis: [48],
                lhKeys: ["C3"],
                lhFingers: [5]
            };
            guide = pGuide;
            diagramHtml = this._renderPianoChordSvg(pGuide);
            cardEl?.classList?.add("is-piano-chord");
            if (this.dom.chordUnlockDiagramHint) {
                this.dom.chordUnlockDiagramHint.textContent = "Tap any key on the keyboard or press Hear Chord";
            }
        } else {
            const rawFretGuide = inst === "guitar"
                ? getGuitarChordGuide(sym, "down")
                : getUkuleleChordGuide(sym, "down");
            const fallbackFrets = Array.isArray(info?.frets)
                ? info.frets
                : (inst === "guitar" ? [0, 0, 0, 0, 0, 0] : [0, 0, 0, 0]);
            const fallbackFingers = Array.isArray(info?.fingers)
                ? info.fingers
                : fallbackFrets.map((f) => (f > 0 ? 1 : 0));
            guide = {
                instrument: inst,
                symbol: info?.symbol || rawFretGuide?.symbol || sym,
                displayName: info?.displayName || rawFretGuide?.displayName || sym,
                strumDirection: "down",
                ...(rawFretGuide || {}),
                frets: Array.isArray(rawFretGuide?.frets) ? rawFretGuide.frets : fallbackFrets,
                fingers: Array.isArray(rawFretGuide?.fingers) ? rawFretGuide.fingers : fallbackFingers,
                barre: rawFretGuide?.barre || info?.barre || null
            };
            diagramHtml = this._renderChordHelpSvg(guide);
            cardEl?.classList?.remove("is-piano-chord");
            if (this.dom.chordUnlockDiagramHint) {
                this.dom.chordUnlockDiagramHint.textContent = "Tap any finger dot or open string, or press Hear Chord";
            }
        }

        const resolvedLevel = Number(levelNum) || Number(info?.unlockedAtLevel) || null;
        const resolvedLesson = Number(lessonOrder) || Number(info?.unlockedAtLesson) || null;
        const displaySymbol = info?.symbol || guide?.symbol || sym;
        const displayName = info?.displayName || guide?.displayName || displaySymbol;

        if (this.dom.chordUnlockLevelBadge) {
            if (resolvedLevel && resolvedLesson) {
                this.dom.chordUnlockLevelBadge.textContent = `New Chord Unlocked · Level ${resolvedLevel} Lesson ${resolvedLesson}`;
            } else if (resolvedLevel) {
                this.dom.chordUnlockLevelBadge.textContent = `Chord Guide · Level ${resolvedLevel}`;
            } else {
                this.dom.chordUnlockLevelBadge.textContent = "Chord Guide";
            }
        }
        if (this.dom.chordUnlockDifficultyBadge) {
            const diffText = info?.difficultyBadge || "";
            this.dom.chordUnlockDifficultyBadge.textContent = diffText;
            this.dom.chordUnlockDifficultyBadge.style.display = diffText ? "inline-flex" : "none";
        }
        if (this.dom.chordUnlockSymbol) {
            this.dom.chordUnlockSymbol.textContent = displaySymbol;
        }
        if (this.dom.chordUnlockDisplayName) {
            this.dom.chordUnlockDisplayName.textContent = displayName;
        }
        if (this.dom.chordUnlockDiagramWrap) {
            this.dom.chordUnlockDiagramWrap.innerHTML = diagramHtml;
        }
        if (this.dom.chordUnlockHearLabel) {
            this.dom.chordUnlockHearLabel.textContent = "Hear Chord";
        }

        // Numbered finger steps
        const steps = (Array.isArray(info?.fingerSteps) && info.fingerSteps.length > 0)
            ? info.fingerSteps
            : (Array.isArray(guide?.fingerSteps) && guide.fingerSteps.length > 0
                ? guide.fingerSteps
                : ["Place your fingers gently behind the fret wires (or keys) and let every note ring clearly."]);
        if (this.dom.chordUnlockFingerSteps) {
            this.dom.chordUnlockFingerSteps.innerHTML = steps.map((stepText, idx) => `
                <li class="chord-unlock-step-row">
                    <span class="chord-unlock-step-num">${idx + 1}</span>
                    <span>${escapeHtml(stepText)}</span>
                </li>
            `).join("");
        }

        // Highlighted Anchor / Transition Tip
        const anchorTip = info?.anchorTip || guide?.anchorTip || guide?.tip || "";
        if (this.dom.chordUnlockAnchorTip) {
            if (anchorTip) {
                this.dom.chordUnlockAnchorTip.textContent = anchorTip;
                this.dom.chordUnlockAnchorTip.style.display = "block";
            } else {
                this.dom.chordUnlockAnchorTip.textContent = "";
                this.dom.chordUnlockAnchorTip.style.display = "none";
            }
        }

        // Music Theory Box
        if (this.dom.chordUnlockTheoryHeadline) {
            this.dom.chordUnlockTheoryHeadline.textContent =
                info?.theoryHeadline || `Why is it called ${displayName}?`;
        }
        if (this.dom.chordUnlockFormulaStrip) {
            const formula = info?.intervalFormula || "";
            this.dom.chordUnlockFormulaStrip.textContent = formula;
            this.dom.chordUnlockFormulaStrip.style.display = formula ? "block" : "none";
        }
        if (this.dom.chordUnlockNotesRow) {
            const notesList = Array.isArray(info?.notesInChord) && info.notesInChord.length > 0
                ? info.notesInChord
                : [];
            this.dom.chordUnlockNotesRow.innerHTML = notesList
                .map((n) => `<span class="chord-unlock-note-pill">${escapeHtml(n)}</span>`)
                .join("");
            this.dom.chordUnlockNotesRow.style.display = notesList.length > 0 ? "flex" : "none";
        }
        if (this.dom.chordUnlockTheoryBody) {
            this.dom.chordUnlockTheoryBody.textContent = info?.theoryBody || "";
        }
        if (this.dom.chordUnlockFooterNote) {
            this.dom.chordUnlockFooterNote.textContent = autoTriggered
                ? "Take a moment to hear and try the shape — press Play whenever you're ready."
                : "Re-open anytime from the Studio toolbar or Learn view.";
        }

        if (this._chordUnlockState?.auditionTimer) {
            clearTimeout(this._chordUnlockState.auditionTimer);
        }
        this._chordUnlockState = {
            open: true,
            instrument: inst,
            chordSymbol: displaySymbol,
            levelNum: resolvedLevel,
            lessonOrder: resolvedLesson,
            autoTriggered: Boolean(autoTriggered),
            info,
            guide,
            auditionTimer: null
        };

        modal.classList?.remove("hidden");
        modal.setAttribute?.("aria-hidden", "false");
        modal.style.display = "flex";
    }

    _auditionChordUnlockModal() {
        const st = this._chordUnlockState;
        if (!st || !st.open) return;

        if (this.pianoSynth && typeof this.pianoSynth.init === "function") {
            this.pianoSynth.init();
            if (typeof this.pianoSynth.resume === "function") this.pianoSynth.resume();
        }
        if (this.pianoSynth?.ctx) {
            if (this.ukuleleSynth && typeof this.ukuleleSynth.attachContext === "function") {
                this.ukuleleSynth.attachContext(this.pianoSynth.ctx);
            }
            if (this.guitarSynth && typeof this.guitarSynth.attachContext === "function") {
                this.guitarSynth.attachContext(this.pianoSynth.ctx);
            }
        }

        if (st.instrument === "piano") {
            const rhMidis = Array.isArray(st.guide?.rhMidis) && st.guide.rhMidis.length > 0
                ? st.guide.rhMidis
                : (Array.isArray(st.info?.rhMidis) && st.info.rhMidis.length > 0 ? st.info.rhMidis : [60, 64, 67]);
            const lhMidis = Array.isArray(st.guide?.lhMidis)
                ? st.guide.lhMidis
                : (Array.isArray(st.info?.lhMidis) ? st.info.lhMidis : []);
            const now = (this.pianoSynth?.ctx && typeof this.pianoSynth.ctx.currentTime === "number")
                ? this.pianoSynth.ctx.currentTime
                : 0;

            if (lhMidis.length > 0 && Number.isFinite(Number(lhMidis[0])) && typeof this.pianoSynth?.playNote === "function") {
                this.pianoSynth.playNote(Number(lhMidis[0]), 1.45, 0.56, { startTime: now, ignoreMute: true });
            }
            if (typeof this.pianoSynth?.playChord === "function") {
                this.pianoSynth.playChord(rhMidis, 1.4, {
                    startTime: now + (lhMidis.length > 0 ? 0.02 : 0),
                    velocity: 0.84,
                    ignoreMute: true
                });
            } else if (typeof this.pianoSynth?.playNote === "function") {
                rhMidis.forEach((m, idx) => {
                    this.pianoSynth.playNote(Number(m), 1.4, 0.84, {
                        startTime: now + 0.02 + idx * 0.018,
                        ignoreMute: true
                    });
                });
            }
        } else {
            const isGuitar = st.instrument === "guitar";
            const dur = isGuitar ? 1.25 : 1.05;
            const targetSynth = isGuitar ? this.guitarSynth : this.ukuleleSynth;
            let notes = Array.isArray(st.guide?.notes) && st.guide.notes.length > 0
                ? st.guide.notes
                : null;
            if (!notes && Array.isArray(st.guide?.frets)) {
                const openMidis = isGuitar ? [40, 45, 50, 55, 59, 64] : [67, 60, 64, 69];
                const nStr = openMidis.length;
                notes = [];
                st.guide.frets.forEach((f, idx) => {
                    if (f >= 0) {
                        notes.push({
                            pitch: openMidis[idx] + f,
                            string: (nStr - 1) - idx,
                            fret: f,
                            chordSymbol: st.chordSymbol,
                            strumDirection: "down"
                        });
                    }
                });
            }

            if (st.instrument === this.activeInstrument && this.game && typeof this.game.auditionChordStrum === "function") {
                this.game.auditionChordStrum(notes || st.chordSymbol, "down", {
                    duration: dur,
                    highlightFretboard: this.currentView === "studio"
                });
            } else if (targetSynth) {
                if (typeof targetSynth.init === "function") targetSynth.init();
                if (typeof targetSynth.resume === "function") targetSynth.resume();
                if (typeof targetSynth.playStrum === "function" && Array.isArray(notes) && notes.length > 0) {
                    targetSynth.playStrum(notes, dur, "down", { velocity: 0.86, ignoreMute: true });
                } else if (typeof targetSynth.playNote === "function" && Array.isArray(notes)) {
                    const now = (targetSynth.ctx && typeof targetSynth.ctx.currentTime === "number")
                        ? targetSynth.ctx.currentTime
                        : 0;
                    notes.forEach((n, idx) => {
                        targetSynth.playNote(n.pitch, dur, 0.84, {
                            startTime: now + idx * 0.016,
                            string: n.string,
                            fret: n.fret,
                            ignoreMute: true
                        });
                    });
                }
            }
        }

        const btn = this.dom?.btnChordUnlockHear;
        if (btn && btn.classList) {
            btn.classList.add("is-auditioning");
            if (st.auditionTimer) clearTimeout(st.auditionTimer);
            st.auditionTimer = setTimeout(() => {
                btn.classList.remove("is-auditioning");
                if (this._chordUnlockState) this._chordUnlockState.auditionTimer = null;
            }, 340);
        }
    }

    closeChordUnlockModal({ markSeen = false } = {}) {
        const st = this._chordUnlockState;
        if (!st) return;
        if (st.open && (markSeen || st.autoTriggered) && st.chordSymbol) {
            this._markChordSeen(st.instrument, st.chordSymbol);
        }
        if (st.auditionTimer) {
            clearTimeout(st.auditionTimer);
            st.auditionTimer = null;
        }
        st.open = false;
        st.autoTriggered = false;
        const modal = this.dom?.chordUnlockModal;
        if (modal) {
            modal.classList?.add("hidden");
            modal.setAttribute?.("aria-hidden", "true");
            modal.style.display = "none";
        }
        this.dom?.btnChordUnlockHear?.classList?.remove("is-auditioning");
    }

    bindChordUnlockEvents() {
        this.dom.btnCloseChordUnlock?.addEventListener("click", () => {
            this.closeChordUnlockModal();
        });

        this.dom.btnChordUnlockContinue?.addEventListener("click", () => {
            this.closeChordUnlockModal({ markSeen: true });
        });

        this.dom.chordUnlockModal?.addEventListener("click", (e) => {
            if (e.target === this.dom.chordUnlockModal) {
                this.closeChordUnlockModal();
            }
        });

        this.dom.btnChordUnlockHear?.addEventListener("click", () => {
            this._auditionChordUnlockModal();
        });

        // Allow tapping individual keys (Piano) or finger dots / open strings (Ukulele & Guitar) inside the modal diagram
        this.dom.chordUnlockDiagramWrap?.addEventListener("click", (e) => {
            const target = e.target?.closest ? e.target.closest("[data-audition-midi]") : null;
            if (!target) return;
            const midi = Number(target.dataset.auditionMidi);
            if (!Number.isFinite(midi)) return;

            const st = this._chordUnlockState;
            const inst = st?.instrument || this.activeInstrument || "piano";
            if (this.pianoSynth && typeof this.pianoSynth.init === "function") {
                this.pianoSynth.init();
                if (typeof this.pianoSynth.resume === "function") this.pianoSynth.resume();
            }
            if (inst === "piano") {
                this.pianoSynth?.playNote?.(midi, 0.9, 0.86, { ignoreMute: true });
            } else {
                const targetSynth = inst === "guitar" ? this.guitarSynth : this.ukuleleSynth;
                if (this.pianoSynth?.ctx && typeof targetSynth?.attachContext === "function") {
                    targetSynth.attachContext(this.pianoSynth.ctx);
                }
                const tabString = Number(target.dataset.auditionTabString);
                const fret = Number(target.dataset.auditionFret);
                targetSynth?.init?.();
                targetSynth?.playNote?.(midi, 0.9, 0.86, {
                    string: Number.isInteger(tabString) ? tabString : 0,
                    fret: Number.isInteger(fret) ? fret : 0,
                    ignoreMute: true
                });
            }
        });
    }

    /* ======================================================================
       Interactive Finger Color Guide Popover (Piano / Ukulele / Guitar)
       ====================================================================== */

    _getFingerLegendSpec(instrument = this.activeInstrument) {
        if (instrument === "guitar") {
            const p = GUITAR_FINGER_PALETTE;
            return {
                title: "Guitar Fretting Finger Guide",
                subtitle: "Left-hand finger numbers & open-string colors",
                items: [
                    {
                        chip: "0",
                        name: "Open String",
                        tag: "0 on tabs · O on diagrams",
                        desc: "Play the string unfretted — no left-hand finger pressing any fret. Rings open off the nut.",
                        gradient: `linear-gradient(180deg, ${p[0].light} 0%, ${p[0].primary} 56%, ${p[0].dark} 100%)`,
                        isLight: true,
                        isOpenRing: true,
                        featured: true
                    },
                    {
                        chip: "1",
                        name: "Index Finger",
                        tag: "Finger 1",
                        desc: "1st fretting finger — also lays flat across strings for barre chords.",
                        gradient: `linear-gradient(180deg, ${p[1].light} 0%, ${p[1].primary} 56%, ${p[1].dark} 100%)`,
                        isLight: true
                    },
                    {
                        chip: "2",
                        name: "Middle Finger",
                        tag: "Finger 2",
                        desc: "2nd fretting finger.",
                        gradient: `linear-gradient(180deg, ${p[2].light} 0%, ${p[2].primary} 56%, ${p[2].dark} 100%)`
                    },
                    {
                        chip: "3",
                        name: "Ring Finger",
                        tag: "Finger 3",
                        desc: "3rd fretting finger.",
                        gradient: `linear-gradient(180deg, ${p[3].light} 0%, ${p[3].primary} 56%, ${p[3].dark} 100%)`
                    },
                    {
                        chip: "4",
                        name: "Pinky Finger",
                        tag: "Finger 4",
                        desc: "4th fretting finger.",
                        gradient: `linear-gradient(180deg, ${p[4].light} 0%, ${p[4].primary} 56%, ${p[4].dark} 100%)`
                    },
                    {
                        chip: "×",
                        name: "Muted String",
                        tag: "Skip / X",
                        desc: "Do not strum or pluck this string (common on low bass strings in guitar chords).",
                        isMuted: true
                    }
                ],
                handOrder: "",
                playAlongHint: "Chord strum bricks use a unique color per chord so changes stand out at a glance, while fretboard dots and plucked tab notes use the finger colors above. Accurate play-along hits turn sage green."
            };
        }

        if (instrument === "ukulele") {
            const p = UKULELE_FINGER_PALETTE;
            return {
                title: "Ukulele Fretting Finger Guide",
                subtitle: "Left-hand finger numbers & open-string colors",
                items: [
                    {
                        chip: "0",
                        name: "Open String",
                        tag: "0 on tabs · O on diagrams",
                        desc: "Play the string unfretted — no left-hand finger pressing any fret. Rings open off the nut.",
                        gradient: `linear-gradient(180deg, ${p[0].light} 0%, ${p[0].primary} 56%, ${p[0].dark} 100%)`,
                        isLight: true,
                        isOpenRing: true,
                        featured: true
                    },
                    {
                        chip: "1",
                        name: "Index Finger",
                        tag: "Finger 1",
                        desc: "1st fretting finger — also lays flat across strings for barre chords.",
                        gradient: `linear-gradient(180deg, ${p[1].light} 0%, ${p[1].primary} 56%, ${p[1].dark} 100%)`,
                        isLight: true
                    },
                    {
                        chip: "2",
                        name: "Middle Finger",
                        tag: "Finger 2",
                        desc: "2nd fretting finger.",
                        gradient: `linear-gradient(180deg, ${p[2].light} 0%, ${p[2].primary} 56%, ${p[2].dark} 100%)`
                    },
                    {
                        chip: "3",
                        name: "Ring Finger",
                        tag: "Finger 3",
                        desc: "3rd fretting finger.",
                        gradient: `linear-gradient(180deg, ${p[3].light} 0%, ${p[3].primary} 56%, ${p[3].dark} 100%)`
                    },
                    {
                        chip: "4",
                        name: "Pinky Finger",
                        tag: "Finger 4",
                        desc: "4th fretting finger.",
                        gradient: `linear-gradient(180deg, ${p[4].light} 0%, ${p[4].primary} 56%, ${p[4].dark} 100%)`
                    }
                ],
                handOrder: "",
                playAlongHint: "Chord strum bricks use a unique color per chord so changes stand out at a glance, while fretboard dots and plucked tab notes use the finger colors above. Accurate play-along hits turn sage green."
            };
        }

        // Piano (1..5 Thumb through Pinky)
        const p = FINGER_PALETTE;
        return {
            title: "Piano Finger Color Guide",
            subtitle: "Standard 1–5 fingering across Left & Right hands",
            items: [
                {
                    chip: "T",
                    name: "Thumb",
                    tag: "Finger 1",
                    desc: "Right hand: leftmost finger · Left hand: rightmost finger.",
                    gradient: `linear-gradient(180deg, ${p[1].light} 0%, ${p[1].primary} 56%, ${p[1].dark} 100%)`
                },
                {
                    chip: "1",
                    name: "Index Finger",
                    tag: "Finger 2",
                    desc: "Pointer finger on both hands.",
                    gradient: `linear-gradient(180deg, ${p[2].light} 0%, ${p[2].primary} 56%, ${p[2].dark} 100%)`,
                    isLight: true
                },
                {
                    chip: "2",
                    name: "Middle Finger",
                    tag: "Finger 3",
                    desc: "Center finger on both hands.",
                    gradient: `linear-gradient(180deg, ${p[3].light} 0%, ${p[3].primary} 56%, ${p[3].dark} 100%)`
                },
                {
                    chip: "3",
                    name: "Ring Finger",
                    tag: "Finger 4",
                    desc: "Fourth finger on both hands.",
                    gradient: `linear-gradient(180deg, ${p[4].light} 0%, ${p[4].primary} 56%, ${p[4].dark} 100%)`
                },
                {
                    chip: "4",
                    name: "Pinky Finger",
                    tag: "Finger 5",
                    desc: "Outer little finger on both hands.",
                    gradient: `linear-gradient(180deg, ${p[5].light} 0%, ${p[5].primary} 56%, ${p[5].dark} 100%)`
                }
            ],
            handOrder: "Left Hand (L→R): 4 · 3 · 2 · 1 · T  |  Right Hand (L→R): T · 1 · 2 · 3 · 4",
            playAlongHint: "Play-along feedback colors:"
        };
    }

    _renderFingerLegendPopover() {
        const spec = this._getFingerLegendSpec(this.activeInstrument);
        if (this.dom.fingerLegendTitle) {
            this.dom.fingerLegendTitle.textContent = spec.title;
        }
        if (this.dom.fingerLegendSubtitle) {
            this.dom.fingerLegendSubtitle.textContent = spec.subtitle;
        }
        if (this.dom.fingerLegendList) {
            this.dom.fingerLegendList.innerHTML = spec.items.map((item) => {
                const swatchClasses = [
                    "finger-legend-swatch",
                    item.isLight ? "is-light-swatch" : "",
                    item.isOpenRing ? "is-open-ring" : "",
                    item.isMuted ? "is-muted-swatch" : ""
                ].filter(Boolean).join(" ");
                const swatchStyle = item.gradient ? ` style="background:${escapeHtml(item.gradient)}"` : "";
                return `
                    <li class="finger-legend-item${item.featured ? " is-featured" : ""}">
                        <span class="${swatchClasses}"${swatchStyle} aria-hidden="true">${escapeHtml(item.chip)}</span>
                        <div class="finger-legend-meta">
                            <div class="finger-legend-name-row">
                                <span class="finger-legend-name">${escapeHtml(item.name)}</span>
                                <span class="finger-legend-tag">${escapeHtml(item.tag)}</span>
                            </div>
                            <span class="finger-legend-desc">${escapeHtml(item.desc)}</span>
                        </div>
                    </li>
                `;
            }).join("");
        }
        if (this.dom.fingerLegendFooterNote) {
            const handOrderHtml = spec.handOrder
                ? `<div class="finger-legend-hand-order">${escapeHtml(spec.handOrder)}</div>`
                : "";
            this.dom.fingerLegendFooterNote.innerHTML = `
                ${handOrderHtml}
                <div>${escapeHtml(spec.playAlongHint)}</div>
                <div class="legend-fb-row" aria-label="Play-along hit colors">
                    <span class="legend-fb-chip"><span class="legend-fb-dot is-perfect"></span>Perfect</span>
                    <span class="legend-fb-chip"><span class="legend-fb-dot is-good"></span>Good</span>
                    <span class="legend-fb-chip"><span class="legend-fb-dot is-timing"></span>Early / Late</span>
                    <span class="legend-fb-chip"><span class="legend-fb-dot is-missed"></span>Missed</span>
                </div>
            `;
        }
    }

    _positionFingerLegendPopover() {
        const pop = this.dom?.fingerLegendPopover;
        const anchor = this.dom?.fingerLegendPill;
        if (!pop || !anchor || typeof anchor.getBoundingClientRect !== "function") return;
        const vw = typeof window !== "undefined" ? (window.innerWidth || 1280) : 1280;
        const vh = typeof window !== "undefined" ? (window.innerHeight || 800) : 800;
        const margin = 12;
        const gap = 8;

        const aRect = anchor.getBoundingClientRect();
        const popRect = typeof pop.getBoundingClientRect === "function"
            ? pop.getBoundingClientRect()
            : { width: 344, height: 340 };
        const rawW = (Number.isFinite(pop.offsetWidth) && pop.offsetWidth > 0) ? pop.offsetWidth : (popRect.width || 344);
        const rawH = (Number.isFinite(pop.offsetHeight) && pop.offsetHeight > 0) ? pop.offsetHeight : (popRect.height || 340);
        const popW = Math.min(vw - margin * 2, Math.max(240, rawW));
        const popH = Math.min(vh - margin * 2, Math.max(160, rawH));

        // Align right edge with the Fingers pill, strictly clamped inside the viewport
        let left = aRect.right - popW;
        left = Math.max(margin, Math.min(vw - popW - margin, left));

        // Prefer directly below the toolbar pill; flip above only if space below is insufficient
        let top = aRect.bottom + gap;
        if (top + popH > vh - margin && aRect.top - gap - popH >= margin) {
            top = aRect.top - gap - popH;
        }
        top = Math.max(margin, Math.min(vh - popH - margin, top));

        pop.style.right = "auto";
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
    }

    openFingerLegendPopover() {
        const pop = this.dom?.fingerLegendPopover;
        const pill = this.dom?.fingerLegendPill;
        if (!pop || !pill || this.isVocalMode()) return;

        this.closeChordHelpPopover();
        if (typeof this.clearToasts === "function") {
            this.clearToasts();
        }
        this._renderFingerLegendPopover();

        this._fingerLegendOpen = true;
        pop.style.display = "flex";
        pop.setAttribute("aria-hidden", "false");
        pill.setAttribute("aria-expanded", "true");
        pill.classList?.add("is-open");

        this._positionFingerLegendPopover();
        pop.classList?.add("is-open");
    }

    closeFingerLegendPopover({ restoreFocus = false } = {}) {
        const wasOpen = Boolean(this._fingerLegendOpen);
        this._fingerLegendOpen = false;

        const pop = this.dom?.fingerLegendPopover;
        const pill = this.dom?.fingerLegendPill;
        if (pop) {
            pop.classList?.remove("is-open");
            pop.setAttribute("aria-hidden", "true");
            pop.style.display = "none";
        }
        if (pill) {
            pill.setAttribute("aria-expanded", "false");
            pill.classList?.remove("is-open");
            if (restoreFocus && wasOpen && typeof pill.focus === "function") {
                pill.focus();
            }
        }
    }

    toggleFingerLegendPopover() {
        if (this._fingerLegendOpen) {
            this.closeFingerLegendPopover();
        } else {
            this.openFingerLegendPopover();
        }
    }

    bindFingerLegendEvents() {
        const pill = this.dom?.fingerLegendPill;
        const pop = this.dom?.fingerLegendPopover;
        const closeBtn = this.dom?.btnCloseFingerLegend;

        if (pill && typeof pill.addEventListener === "function") {
            pill.addEventListener("click", (e) => {
                e.stopPropagation();
                this.toggleFingerLegendPopover();
            });
            pill.addEventListener("keydown", (e) => {
                if (e.code === "Enter" || e.code === "Space" || e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!e.repeat) {
                        this.toggleFingerLegendPopover();
                    }
                }
            });
        }

        if (closeBtn && typeof closeBtn.addEventListener === "function") {
            closeBtn.addEventListener("click", () => {
                this.closeFingerLegendPopover({ restoreFocus: true });
            });
            closeBtn.addEventListener("keydown", (e) => {
                if (e.code === "Enter" || e.code === "Space" || e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!e.repeat) {
                        this.closeFingerLegendPopover({ restoreFocus: true });
                    }
                }
            });
        }

        if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
            document.addEventListener("pointerdown", (e) => {
                if (!this._fingerLegendOpen) return;
                const t = e.target;
                if (!t) return;
                if (pop && pop.contains && pop.contains(t)) return;
                if (pill && (t === pill || (pill.contains && pill.contains(t)))) return;
                this.closeFingerLegendPopover();
            });
        }
    }

    bindEvents() {
        // Song dropdown (switching piece exits curriculum part mode into repertoire Studio)
        this.dom.songSelect?.addEventListener("change", (e) => {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
            this.activeCurriculumPartId = null;
            this.updateStudioCurriculumBar();
            this.loadSongById(e.target.value, { activeHands: { left: true, right: true } });
            this.renderer.resize();
            this.game.renderCurrentFrame();
        });

        // Play / Pause
        this.dom.btnPlayPause?.addEventListener("click", () => {
            this.togglePlayPause();
        });

        // Restart
        this.dom.btnRestart?.addEventListener("click", () => {
            this.closeCompletionModal();
            this.game.restart();
            this.updateTimelineUI(this.game.currentTime, this.game.songDuration);
        });

        // Mode Switcher
        this.dom.btnModeFlow?.addEventListener("click", () => {
            this.dom.btnModeFlow.classList.add("active");
            this.dom.btnModeWait?.classList.remove("active");
            this.game.setMode("flow");
        });

        this.dom.btnModeWait?.addEventListener("click", () => {
            this.dom.btnModeWait.classList.add("active");
            this.dom.btnModeFlow?.classList.remove("active");
            this.game.setMode("wait");
        });

        // Left / Right Hand Practice Toggles
        this.dom.btnHandLeft?.addEventListener("click", () => {
            this.toggleHandPractice("left");
        });

        this.dom.btnHandRight?.addEventListener("click", () => {
            this.toggleHandPractice("right");
        });

        // Microphone Toggle & Noise Gate
        this.dom.btnMicToggle?.addEventListener("click", () => {
            this.toggleMicrophone();
        });

        this.dom.micSensSlider?.addEventListener("input", (e) => {
            const val = parseInt(e.target.value, 10) / 100;
            this.mic.setSensitivity(val);
            if (this.ukuleleTuner && typeof this.ukuleleTuner.setSensitivity === "function") {
                this.ukuleleTuner.setSensitivity(val);
            }
            if (this.guitarTuner && typeof this.guitarTuner.setSensitivity === "function") {
                this.guitarTuner.setSensitivity(val);
            }
        });

        // Interactive Ukulele & Guitar Tuner triggers from Studio toolbar & compact tuner capsule
        this.dom.btnOpenUkuleleTuner?.addEventListener("click", () => {
            this.openUkuleleTuner();
        });
        this.dom.btnOpenGuitarTuner?.addEventListener("click", () => {
            this.openGuitarTuner();
        });
        this.dom.tunerDisplay?.addEventListener("click", () => {
            if (this.isFrettedMode()) {
                this.openActiveInstrumentTuner();
            }
        });

        // Timeline scrubber
        this.dom.timelineSlider?.addEventListener("input", (e) => {
            const percent = parseFloat(e.target.value) / 100;
            const startTime = this.game.startTime || 0;
            const totalSpan = (this.game.songDuration || 10) - startTime;
            const targetSec = startTime + percent * totalSpan;
            this.game.seek(targetSec);
        });

        // Tempo controls
        this.dom.tempoSlider?.addEventListener("input", (e) => {
            const targetBpm = parseInt(e.target.value, 10);
            const mult = targetBpm / (this.game.song?.bpm || 100);
            this.game.setTempoMultiplier(mult);
            this.updateTempoUI();
            this.dom.presetPills.forEach((p) => p.classList.remove("active"));
        });

        this.dom.btnTempoDown?.addEventListener("click", () => {
            const newBpm = Math.max(25, this.game.getCurrentBpm() - 5);
            if (this.dom.tempoSlider) this.dom.tempoSlider.value = newBpm;
            const mult = newBpm / (this.game.song?.bpm || 100);
            this.game.setTempoMultiplier(mult);
            this.updateTempoUI();
            this.dom.presetPills.forEach((p) => p.classList.remove("active"));
        });

        this.dom.btnTempoUp?.addEventListener("click", () => {
            const newBpm = Math.min(220, this.game.getCurrentBpm() + 5);
            if (this.dom.tempoSlider) this.dom.tempoSlider.value = newBpm;
            const mult = newBpm / (this.game.song?.bpm || 100);
            this.game.setTempoMultiplier(mult);
            this.updateTempoUI();
            this.dom.presetPills.forEach((p) => p.classList.remove("active"));
        });

        this.dom.presetPills.forEach((pill) => {
            pill.addEventListener("click", () => {
                this.dom.presetPills.forEach((p) => p.classList.remove("active"));
                pill.classList.add("active");
                const mult = parseFloat(pill.dataset.mult);
                this.game.setTempoMultiplier(mult);
                if (this.dom.tempoSlider) this.dom.tempoSlider.value = this.game.getCurrentBpm();
                this.updateTempoUI();
            });
        });

        // Metronome Toggle
        this.dom.btnMetronome?.addEventListener("click", () => {
            const active = this.dom.btnMetronome.classList.toggle("active");
            this.game.setMetronome(active);
        });

        // Audio & Bluetooth Latency Sync Modal
        this.dom.btnOpenAudioSync?.addEventListener("click", () => {
            this.openAudioSyncModal();
        });

        // Play-Along Guide Notes Toggle (Song Backing Music / Tanpura & Tabla continues playing in headphones!)
        this.dom.btnPlayAlongToggle?.addEventListener("click", () => {
            this.synth.init();
            const isActive = this.dom.btnPlayAlongToggle.classList.toggle("active");
            this.game.setReferenceAudio(isActive);
            if (this.dom.playAlongBadge) {
                this.dom.playAlongBadge.textContent = isActive ? "ON" : "OFF";
            }
            if (this.isVocalMode()) {
                this.showToast(
                    isActive
                        ? "Play-Along vocal guide ON."
                        : "Play-Along vocal guide OFF — Tanpura & Tabla backing stays active.",
                    "info"
                );
            } else {
                const instWord = this.isGuitarMode()
                    ? "guitar"
                    : (this.isUkuleleMode() ? "ukulele" : "piano");
                this.showToast(
                    isActive
                        ? `Play-Along ${instWord} notes ON.`
                        : `Play-Along ${instWord} notes OFF — headphone backing music stays active.`,
                    "info"
                );
            }
        });

        // Headphone Song Backing Accompaniment Toggle & Volume Slider
        this.dom.btnBackingToggle?.addEventListener("click", () => {
            this.synth.init();
            const isActive = this.dom.btnBackingToggle.classList.toggle("active");
            this.dom.btnBackingToggle.setAttribute("aria-pressed", isActive ? "true" : "false");
            this.game.setBackingAudio(isActive);
            if (this.dom.backingBadge) {
                this.dom.backingBadge.textContent = isActive ? "ON" : "OFF";
            }
        });

        this.dom.backingVolumeSlider?.addEventListener("input", (e) => {
            const vol = parseInt(e.target.value, 10) / 100;
            this.game.setBackingVolume(vol);
            if (vol > 0 && !this.game.backingAudioEnabled) {
                this.game.setBackingAudio(true);
                this.dom.btnBackingToggle?.classList.add("active");
                this.dom.btnBackingToggle?.setAttribute("aria-pressed", "true");
                if (this.dom.backingBadge) this.dom.backingBadge.textContent = "ON";
            }
        });

        // Instrument Synth Volume slider (kept synchronized across Piano, Ukulele, Guitar & Vocal guide synths)
        this.dom.volumeSlider?.addEventListener("input", (e) => {
            const vol = parseInt(e.target.value, 10) / 100;
            this.pianoSynth.setVolume(vol);
            if (this.ukuleleSynth && typeof this.ukuleleSynth.setVolume === "function") {
                this.ukuleleSynth.setVolume(vol);
            }
            if (this.guitarSynth && typeof this.guitarSynth.setVolume === "function") {
                this.guitarSynth.setVolume(vol);
            }
            if (this.vocalSynth && typeof this.vocalSynth.setVolume === "function") {
                this.vocalSynth.setVolume(vol);
            }
        });

        // Acoustic Sound & Data Collection Trainer
        this.dom.btnOpenTrainer?.addEventListener("click", () => {
            this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
            this.closeFingerLegendPopover();
            this.closeChordHelpPopover();
            this.closeChordUnlockModal();
            this.closeSessionFeedbackModal();
            this.hideTempoAssistToast({ reason: "modal_open" });
            if (this.audioSyncModal && this.audioSyncModal.isOpen) {
                this.audioSyncModal.close();
            }
            if (this.game.isPlaying) {
                this.game.pause();
                if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
            }
            this.clearToasts();
            this.trainer.open();
        });

        // Keep paused Studio score canvas crisp across window & flex-stage resizes
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("resize", () => this._handleStudioResize());
        }
        if (typeof ResizeObserver === "function" && this.dom.canvas?.parentElement) {
            this._stageResizeObserver = new ResizeObserver(() => this._handleStudioResize());
            this._stageResizeObserver.observe(this.dom.canvas.parentElement);
        }
    }

    bindImportModalEvents() {
        this.dom.btnOpenImport?.addEventListener("click", () => this.openModal());
        this.dom.btnCloseModal?.addEventListener("click", () => this.closeModal());
        this.dom.importModal?.addEventListener("click", (e) => {
            if (e.target === this.dom.importModal) this.closeModal();
        });

        this.dom.tabBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
                this.dom.tabBtns.forEach((b) => b.classList.remove("active"));
                this.dom.tabPanes.forEach((p) => p.classList.remove("active"));
                btn.classList.add("active");
                const targetId = btn.dataset.tab;
                document.getElementById(targetId)?.classList.add("active");
            });
        });

        // 1. Sheet Music Tab
        if (this.dom.sheetDropzone) {
            this.dom.sheetDropzone.addEventListener("click", (e) => {
                if (e.target === this.dom.sheetFileInput) return;
                this.dom.sheetFileInput?.click();
            });
            this.setupDropzone(this.dom.sheetDropzone, (file) => this.handleSheetFile(file));
        }
        this.dom.sheetFileInput?.addEventListener("change", (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) this.handleSheetFile(file);
        });
        this.dom.btnRemoveSheet?.addEventListener("click", () => {
            this.stagedSheetDataUrl = null;
            if (this.dom.sheetFileInput) this.dom.sheetFileInput.value = "";
            if (this.dom.sheetPreviewContainer) this.dom.sheetPreviewContainer.style.display = "none";
            if (this.dom.sheetDropzone) this.dom.sheetDropzone.style.display = "flex";
            if (this.dom.btnTranscribeSheet) this.dom.btnTranscribeSheet.disabled = true;
        });
        this.dom.btnSaveApiKey?.addEventListener("click", () => {
            const key = this.dom.geminiApiKeyInput?.value.trim() || "";
            try {
                localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, key);
            } catch (_err) {}
            this.showToast("API key saved locally.", "success");
        });
        this.dom.btnTranscribeSheet?.addEventListener("click", async () => {
            if (!this.stagedSheetDataUrl) return;
            let savedKey = null;
            try {
                savedKey = localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY);
            } catch (_err) {}
            const key = this.dom.geminiApiKeyInput?.value.trim() || savedKey;
            if (!key) {
                this.showToast("Enter a Gemini API key to transcribe sheet music images.", "error");
                return;
            }

            this.showModalStatus("Transcribing sheet music via Gemini Vision AI... Analyzing staves, notes, and measures...");
            try {
                const song = await SheetMusicScanner.transcribeWithGemini(key, this.stagedSheetDataUrl);
                song.id = "sheet_" + Date.now().toString(36);
                await this.addAndSelectSong(song);
                this.showToast(`Loaded "${song.title}"`, "success");
            } catch (err) {
                this.showToast("Sheet transcription error: " + err.message, "error");
                if (this.dom.modalStatus) this.dom.modalStatus.style.display = "none";
            }
        });

        // 2. MIDI Tab
        if (this.dom.midiDropzone) {
            this.dom.midiDropzone.addEventListener("click", (e) => {
                if (e.target === this.dom.midiFileInput) return;
                this.dom.midiFileInput?.click();
            });
            this.setupDropzone(this.dom.midiDropzone, (file) => this.handleMidiFile(file));
        }
        this.dom.midiFileInput?.addEventListener("change", (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) this.handleMidiFile(file);
        });
        this.dom.btnImportMidi?.addEventListener("click", async () => {
            if (this.stagedMidiSong) {
                await this.addAndSelectSong(this.stagedMidiSong);
            }
        });

        // 3. MusicXML Tab
        if (this.dom.mxmlDropzone) {
            this.dom.mxmlDropzone.addEventListener("click", (e) => {
                if (e.target === this.dom.mxmlFileInput) return;
                this.dom.mxmlFileInput?.click();
            });
            this.setupDropzone(this.dom.mxmlDropzone, (file) => this.handleMxmlFile(file));
        }
        this.dom.mxmlFileInput?.addEventListener("change", (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) this.handleMxmlFile(file);
        });
        this.dom.btnImportMxml?.addEventListener("click", async () => {
            if (this.stagedMxmlSong) {
                await this.addAndSelectSong(this.stagedMxmlSong);
            }
        });

        // 4. Composer Tab
        this.dom.btnBuildFromComposer?.addEventListener("click", async () => {
            const title = this.dom.compTitle?.value.trim() || "Custom Practice Drill";
            const bpm = parseInt(this.dom.compBpm?.value || "100", 10) || 100;
            const text = this.dom.compTextarea?.value || "";
            try {
                const song = SheetMusicScanner.parseQuickNotation(text, bpm);
                song.title = title;
                song.id = "comp_" + Date.now().toString(36);
                await this.addAndSelectSong(song);
                this.showToast(`Loaded "${song.title}"`, "success");
            } catch (err) {
                this.showToast("Composer parsing error: " + err.message, "error");
            }
        });
    }

    setupDropzone(element, onFile) {
        element.addEventListener("dragover", (e) => {
            e.preventDefault();
            element.classList.add("dragover");
        });
        element.addEventListener("dragleave", () => {
            element.classList.remove("dragover");
        });
        element.addEventListener("drop", (e) => {
            e.preventDefault();
            element.classList.remove("dragover");
            if (e.dataTransfer.files?.[0]) {
                onFile(e.dataTransfer.files[0]);
            }
        });
    }

    async handleSheetFile(file) {
        try {
            const dataUrl = await SheetMusicScanner.readFileAsDataURL(file);
            this.stagedSheetDataUrl = dataUrl;
            if (this.dom.sheetImagePreview) this.dom.sheetImagePreview.src = dataUrl;
            if (this.dom.sheetFileInfo) this.dom.sheetFileInfo.textContent = file.name;
            if (this.dom.sheetPreviewContainer) this.dom.sheetPreviewContainer.style.display = "flex";
            if (this.dom.sheetDropzone) this.dom.sheetDropzone.style.display = "none";
            if (this.dom.btnTranscribeSheet) this.dom.btnTranscribeSheet.disabled = false;
        } catch (e) {
            this.showToast("Error reading sheet music image: " + e.message, "error");
        }
    }

    async handleMidiFile(file) {
        try {
            const buffer = await file.arrayBuffer();
            const song = MidiFileParser.parse(buffer);
            song.id = "midi_" + Date.now().toString(36);
            song.title = file.name.replace(/\.[^/.]+$/, "");
            this.stagedMidiSong = song;

            if (this.dom.midiSongTitle) this.dom.midiSongTitle.textContent = `Song: ${song.title}`;
            if (this.dom.midiNoteCount) this.dom.midiNoteCount.textContent = `Notes: ${song.notes.length}`;
            if (this.dom.midiBpm) this.dom.midiBpm.textContent = `BPM: ${song.bpm}`;
            if (this.dom.midiInfoBox) this.dom.midiInfoBox.style.display = "flex";
            if (this.dom.btnImportMidi) this.dom.btnImportMidi.disabled = false;
        } catch (e) {
            this.showToast("MIDI parsing error: " + e.message, "error");
        }
    }

    async handleMxmlFile(file) {
        try {
            const text = await file.text();
            const song = MusicXmlParser.parse(text);
            song.id = "mxml_" + Date.now().toString(36);
            if (!song.title || song.title === "Imported MusicXML Song") {
                song.title = file.name.replace(/\.[^/.]+$/, "");
            }
            this.stagedMxmlSong = song;

            if (this.dom.mxmlSongTitle) this.dom.mxmlSongTitle.textContent = `Song: ${song.title}`;
            if (this.dom.mxmlNoteCount) this.dom.mxmlNoteCount.textContent = `Notes: ${song.notes.length}`;
            if (this.dom.mxmlBpm) this.dom.mxmlBpm.textContent = `BPM: ${song.bpm}`;
            if (this.dom.mxmlInfoBox) this.dom.mxmlInfoBox.style.display = "flex";
            if (this.dom.btnImportMxml) this.dom.btnImportMxml.disabled = false;
        } catch (e) {
            this.showToast("MusicXML parsing error: " + e.message, "error");
        }
    }

    showModalStatus(text) {
        if (this.dom.modalStatus) this.dom.modalStatus.style.display = "flex";
        if (this.dom.modalStatusText) this.dom.modalStatusText.textContent = text;
    }

    _getEffectiveAvailableHands() {
        if (this.isVocalMode()) {
            return { left: true, right: true, hasBoth: true, canToggle: true };
        }
        const avail = this.game && typeof this.game.getAvailableHands === "function"
            ? this.game.getAvailableHands()
            : null;
        if (avail && typeof avail === "object") {
            const hasBoth = Boolean(avail.hasBoth ?? (avail.left && avail.right));
            return {
                left: Boolean(avail.left),
                right: Boolean(avail.right),
                hasBoth,
                canToggle: Boolean(avail.canToggle ?? hasBoth)
            };
        }
        return { left: true, right: true, hasBoth: true, canToggle: true };
    }

    toggleHandPractice(hand) {
        if (!this.game) return;
        const avail = this._getEffectiveAvailableHands();
        if (!this.isVocalMode() && !avail.canToggle) {
            return;
        }
        const updatedHands = this.game.toggleHand(hand);
        this.updateHandToggleUI(updatedHands);
    }

    updateHandToggleUI(hands) {
        const avail = this._getEffectiveAvailableHands();
        const showToggles = this.isVocalMode() || avail.canToggle;
        if (this.dom?.handSwitchGroup) {
            this.dom.handSwitchGroup.style.display = showToggles ? "flex" : "none";
        }
        if (this.dom?.shortcutHandItem) {
            this.dom.shortcutHandItem.style.display = showToggles ? "" : "none";
        }
        if (!hands) return;
        if (this.dom && this.dom.btnHandLeft) {
            this.dom.btnHandLeft.classList.toggle("active", Boolean(hands.left));
            this.dom.btnHandLeft.setAttribute("aria-pressed", hands.left ? "true" : "false");
            if (this.dom.handLeftBadge) {
                this.dom.handLeftBadge.textContent = hands.left ? "ON" : "OFF";
            }
        }
        if (this.dom && this.dom.btnHandRight) {
            this.dom.btnHandRight.classList.toggle("active", Boolean(hands.right));
            this.dom.btnHandRight.setAttribute("aria-pressed", hands.right ? "true" : "false");
            if (this.dom.handRightBadge) {
                this.dom.handRightBadge.textContent = hands.right ? "ON" : "OFF";
            }
        }
    }

    updatePlayLoadingUI(isLoading, label = "") {
        const loading = Boolean(isLoading);
        this._isAudioLoading = loading;
        const btn = this.dom?.btnPlayPause;
        if (btn) {
            btn.classList?.toggle("is-loading", loading);
            btn.setAttribute("aria-busy", loading ? "true" : "false");
            btn.title = loading
                ? (label || "Preparing studio audio...")
                : "Play / Pause (Space)";
        }
        if (this.dom?.playIcon) {
            if (loading) {
                this.dom.playIcon.textContent = "⋯";
            } else {
                this.dom.playIcon.textContent = this.game?.isPlaying ? "⏸" : "▶";
            }
        }
    }

    togglePlayPause() {
        this.closeCompletionModal();
        this.synth.init();
        if (this.game.isPlaying || this.game.isLoadingPlayback || this._isAudioLoading) {
            this.game.pause();
            this.updatePlayLoadingUI(false);
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        } else {
            this.closeFingerLegendPopover();
            this.closeChordHelpPopover();
            this.closeChordUnlockModal();
            const playResult = this.game.play();
            if (!this._isAudioLoading && !this.game.isLoadingPlayback && this.dom.playIcon) {
                this.dom.playIcon.textContent = this.game.isPlaying ? "⏸" : "▶";
            }
            if (playResult && typeof playResult.then === "function") {
                playResult.catch(() => {
                    this.updatePlayLoadingUI(false);
                    if (this.dom.playIcon) {
                        this.dom.playIcon.textContent = this.game?.isPlaying ? "⏸" : "▶";
                    }
                });
            }
        }
    }

    bindKeyboardShortcuts() {
        window.addEventListener("keydown", (e) => {
            if (e.code === "Escape") {
                if (this._fingerLegendOpen) {
                    this.closeFingerLegendPopover({ restoreFocus: true });
                    return;
                }
                if (this._chordHelpState && this._chordHelpState.visible) {
                    this.closeChordHelpPopover();
                    return;
                }
                if (this._timingDriftVisible) {
                    this.dismissTimingDriftToast();
                    return;
                }
                if (this._tempoAssistVisible) {
                    this.dismissTempoAssistToast();
                    return;
                }
                if (this._chordUnlockState && this._chordUnlockState.open) {
                    this.closeChordUnlockModal();
                    return;
                }
                if (this._sessionFeedbackModalOpen) {
                    this.closeSessionFeedbackModal();
                    return;
                }
                if (this._studioSettingsOpen) {
                    this.closeStudioSettingsModal({ resumeIfWasPlaying: false });
                    return;
                }
                if (this._isFretboardLabOpen) {
                    this.closeFretboardLab();
                    return;
                }
                if (this.dom.completionModal && this.dom.completionModal.style.display !== "none") {
                    this.closeCompletionModal();
                    return;
                }
                if (this.dom.importModal && this.dom.importModal.style.display !== "none") {
                    this.closeModal();
                    return;
                }
            }

            const tag = e.target && e.target.tagName ? e.target.tagName : "";
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
            if (e.metaKey || e.ctrlKey || e.altKey) return;

            if (this.ukuleleTuner && this.ukuleleTuner.isOpen) return;
            if (this.guitarTuner && this.guitarTuner.isOpen) return;
            if (this.audioSyncModal && this.audioSyncModal.isOpen) return;
            if (this._chordUnlockState && this._chordUnlockState.open) return;
            if (this._sessionFeedbackModalOpen) return;
            if (this._studioSettingsOpen) return;
            if (this.trainer && this.trainer.isOpen) return;
            if (this.dom.importModal && this.dom.importModal.style.display !== "none") return;
            if (this.dom.completionModal && this.dom.completionModal.style.display !== "none") return;

            if (this.isFrettedMode() && e.shiftKey && e.code === "KeyT") {
                e.preventDefault();
                this.openActiveInstrumentTuner();
                return;
            }

            if (this.currentView !== "studio") return;

            if (e.code === "Space") {
                if (this._isFretboardLabOpen) return;
                e.preventDefault();
                this.togglePlayPause();
            } else if (e.code === "ArrowLeft") {
                if (this._isFretboardLabOpen) return;
                e.preventDefault();
                this.game.seek(this.game.currentTime - 3);
            } else if (e.code === "ArrowRight") {
                if (this._isFretboardLabOpen) return;
                e.preventDefault();
                this.game.seek(this.game.currentTime + 3);
            } else if (e.code === "KeyL") {
                if (this._isFretboardLabOpen) return;
                if (!this.isVocalMode() && !this._getEffectiveAvailableHands().canToggle) return;
                e.preventDefault();
                this.toggleHandPractice("left");
            } else if (e.code === "KeyR") {
                if (this._isFretboardLabOpen) return;
                if (!this.isVocalMode() && !this._getEffectiveAvailableHands().canToggle) return;
                e.preventDefault();
                this.toggleHandPractice("right");
            } else if (e.code === "KeyM") {
                if (this._isFretboardLabOpen) return;
                e.preventDefault();
                if (this.dom.btnMetronome) {
                    const active = this.dom.btnMetronome.classList.toggle("active");
                    this.game.setMetronome(active);
                }
            } else if (this.isUkuleleMode() && !e.repeat && UKULELE_KEY_MAP[e.code]) {
                e.preventDefault();
                const mapped = UKULELE_KEY_MAP[e.code];
                this.ukuleleSynth.init();
                this.ukuleleSynth.playNote(mapped.midi, 0.55, 0.85, mapped);
                if (this._isFretboardLabOpen) return;
                this.game.handleUserInputNote(mapped.midi, true, {
                    string: mapped.string,
                    fret: mapped.fret,
                    explicitPosition: true,
                    source: "ui"
                });
            } else if (this.isGuitarMode() && !e.repeat && GUITAR_KEY_MAP[e.code]) {
                e.preventDefault();
                const mapped = GUITAR_KEY_MAP[e.code];
                this.guitarSynth.init();
                this.guitarSynth.playNote(mapped.midi, 0.72, 0.85, mapped);
                if (this._isFretboardLabOpen) return;
                this.game.handleUserInputNote(mapped.midi, true, {
                    string: mapped.string,
                    fret: mapped.fret,
                    explicitPosition: true,
                    source: "ui"
                });
            } else if (this.isVocalMode() && !e.repeat && VOCAL_KEY_MAP[e.code] !== undefined) {
                e.preventDefault();
                const swaraOffset = VOCAL_KEY_MAP[e.code];
                const saMidi = this.vocalConfig?.saMidi || 49;
                const tuning = this.vocalConfig?.tuningSystem || "just";
                const midi = saMidi + swaraOffset;
                const freqHz = swaraToFreq(swaraOffset, saMidi, tuning);
                this.vocalSynth.init();
                this.vocalSynth.playNote(midi, 0.72, 0.85, {
                    freqHz,
                    targetFreqHz: freqHz,
                    swaraOffset
                });
                this.game.handleUserInputNote(midi, true, {
                    swaraOffset,
                    freqHz,
                    targetFreqHz: freqHz,
                    explicitSwara: true,
                    source: "ui"
                });
            }
        });
    }
}

// Bootstrap once DOM is ready
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("DOMContentLoaded", () => {
        window.pianoApp = new PianoApp();
    });
}
