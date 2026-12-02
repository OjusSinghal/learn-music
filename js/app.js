/**
 * Yousician Learn Music — Main Application Controller (Piano, Ukulele & Hindustani Vocal)
 * Coordinates Minimal Conservatory Home, Structured Curriculum (Levels 1–9),
 * Repertoire Song Play-Alongs, 60 FPS Studio Canvases, Stereo Headphone Backing Band,
 * Gamified Mastery Progress, and Sheet/MIDI/MusicXML Ingestion.
 */

import { SONG_LIBRARY } from "./songs/library.js";
import { PianoSynthesizer } from "./audio/synth.js";
import { UkuleleSynthesizer } from "./audio/ukulele_synth.js";
import { VocalSynthesizer } from "./audio/vocal_synth.js";
import { PianoMicrophone } from "./audio/mic.js";
import { PracticeSessionRecorder } from "./audio/session_recorder.js";
import { MidiInputManager } from "./audio/midi.js";
import { YousicianRenderer } from "./engine/renderer.js";
import { UkuleleTabRenderer } from "./ukulele/renderer.js";
import { VocalPitchRenderer } from "./vocal/renderer.js";
import { PianoKeyboard } from "./engine/keyboard.js";
import { UkuleleFretboard } from "./ukulele/fretboard.js";
import { UkuleleTunerModal } from "./ukulele/tuner.js";
import { VocalSwaraBoard } from "./vocal/swara_board.js";
import { UkuleleArranger } from "./ukulele/arranger.js";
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
import { PianoFingeringEngine } from "./engine/fingering.js";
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
    VOCAL_RANKS,
    VOCAL_ACHIEVEMENT_DEFINITIONS,
    VOCAL_STORAGE_KEY
} from "./gamification/progress.js";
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
    VOCAL_CURRICULUM,
    getVocalLevelByNumber,
    getVocalLessonById,
    getVocalPartById,
    getNextVocalPart,
    getAllVocalCurriculumParts
} from "./vocal/curriculum.js";

const ACTIVE_INSTRUMENT_STORAGE_KEY = "yousician_active_instrument";
const VOCAL_SETTINGS_STORAGE_KEY = "yousician_vocal_settings_v1";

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
        // Restore persisted instrument preference ("piano" | "ukulele" | "vocal"), headless-safe
        let savedInstrument = "piano";
        let savedVocalConfig = {
            voiceType: "male",
            saMidi: VOICE_PRESETS.male?.defaultSaMidi || 49,
            tuningSystem: "just"
        };
        try {
            if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") {
                const stored = localStorage.getItem(ACTIVE_INSTRUMENT_STORAGE_KEY);
                if (stored === "ukulele" || stored === "piano" || stored === "vocal") {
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

        // Shared AudioContext & Tri-Instrument Synthesizers (Piano + Nylon Ukulele + Harmonium/Vocal Guide)
        this.pianoSynth = new PianoSynthesizer();
        this.ukuleleSynth = new UkuleleSynthesizer(this.pianoSynth);
        this.vocalSynth = new VocalSynthesizer(this.pianoSynth);
        this.vocalSynth.setVocalConfig({
            voiceType: this.vocalConfig.voiceType,
            saMidi: this.vocalConfig.saMidi,
            tuningSystem: this.vocalConfig.tuningSystem
        });
        this.synth = this.pianoSynth;

        // Tri-Instrument 60 FPS Canvas Visualizers sharing #yousicianCanvas
        this.canvas = document.getElementById("yousicianCanvas");
        this.pianoRenderer = new YousicianRenderer(this.canvas, {
            onToggleHand: (hand) => this.toggleHandPractice(hand)
        });
        this.ukuleleRenderer = new UkuleleTabRenderer(this.canvas, {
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
        this._vocalSongCache = new Map();
        this.currentRawSongId = null;

        // Multi-view & curriculum state
        this.currentView = "home"; // "home" | "learn" | "songs" | "studio"
        this.selectedLevelNumber = 1;
        this.selectedLevelByInstrument = { piano: 1, ukulele: 1, vocal: 1 };
        this.activeCurriculumPartId = null;
        this.collapsedLessonIds = new Set();
        this.songsFilter = "all"; // "all" | "completed" | "in_progress"
        this.songsSearchQuery = "";

        // Isolated per-instrument Gamification & Progress Managers
        this.pianoProgress = new ProgressManager({
            curriculum: PIANO_CURRICULUM
        });
        this.ukuleleProgress = new ProgressManager({
            storageKey: "yousician_ukulele_progress_v1",
            curriculum: UKULELE_CURRICULUM,
            ranks: UKULELE_RANKS,
            achievements: UKULELE_ACHIEVEMENT_DEFINITIONS,
            instrument: "ukulele"
        });
        this.vocalProgress = new ProgressManager({
            storageKey: VOCAL_STORAGE_KEY,
            curriculum: VOCAL_CURRICULUM,
            ranks: VOCAL_RANKS,
            achievements: VOCAL_ACHIEVEMENT_DEFINITIONS,
            instrument: "vocal"
        });
        this.progress = this.pianoProgress;

        // Initialize selected levels per instrument from Continue Learning
        for (const [instKey, progMgr] of [
            ["piano", this.pianoProgress],
            ["ukulele", this.ukuleleProgress],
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

        // Setup bottom interactive instruments: 61-Key Piano, 4-String Ukulele & 25-Pad Hindustani Swara Board
        this.keyboardContainer = document.getElementById("pianoKeyboard");
        this.pianoKeyboard = new PianoKeyboard(this.keyboardContainer, {
            startMidi: 36,
            endMidi: 96,
            onKeyPress: (midi) => {
                this.pianoSynth.init();
                this.pianoSynth.playNote(midi, 0.5);
                this.game.handleUserInputNote(midi, true);
            }
        });
        this.ukuleleFretboardEl = document.getElementById("ukuleleFretboard");
        this.ukuleleFretboard = new UkuleleFretboard(this.ukuleleFretboardEl, {
            onNotePlay: (midi, info) => {
                this.ukuleleSynth.init();
                this.ukuleleSynth.playNote(midi, 0.55, 0.85, info);
                this.game.handleUserInputNote(midi, true, info ? {
                    string: info.string,
                    fret: info.fret,
                    explicitPosition: true
                } : null);
            }
        });
        this.vocalSwaraBoardEl = document.getElementById("vocalSwaraBoard");
        this.vocalSwaraBoard = new VocalSwaraBoard(this.vocalSwaraBoardEl, {
            voiceType: this.vocalConfig.voiceType,
            saMidi: this.vocalConfig.saMidi,
            tuning: this.vocalConfig.tuningSystem,
            onNotePlay: (midi, info) => {
                this.vocalSynth.init();
                this.vocalSynth.playNote(midi, 0.72, 0.85, info || null);
                this.game.handleUserInputNote(midi, true, info || null);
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
            onEvaluatorEvent: (evt) => this.sessionRecorder.recordEvaluatorEvent(evt),
            onSeek: (timeSec, opts) => {
                if (opts && opts.isRestart) {
                    this._prepareSessionRecorder();
                } else {
                    this.sessionRecorder.markSeek(timeSec);
                }
            }
        });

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
                this._syncNativeKeepScreenOn(isOpen || this.currentView === "studio");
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

        // Setup MIDI Manager
        this.midi = new MidiInputManager({
            onNoteOn: (midi, vel) => {
                this.updateTunerUI(midi, 0, Math.round(vel * 100));
                this.game.handleUserInputNote(midi, true);
            }
        });
        this.midi.init();

        // Staged parsed files waiting for import
        this.stagedMidiSong = null;
        this.stagedMxmlSong = null;
        this.stagedSheetDataUrl = null;

        // UI DOM references (100% consistent with index.html — 172/172 matched across Piano, Ukulele & Vocal)
        this.dom = {
            // Top Navigation, Instrument Switcher & Views
            btnBrandHome: document.getElementById("btnBrandHome"),
            brandInstrumentLabel: document.getElementById("brandInstrumentLabel"),
            brandStageBadge: document.getElementById("brandStageBadge"),
            instrumentSwitcher: document.getElementById("instrumentSwitcher"),
            btnInstrumentPiano: document.getElementById("btnInstrumentPiano"),
            btnInstrumentUkulele: document.getElementById("btnInstrumentUkulele"),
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
            vocalSwaraBoard: this.vocalSwaraBoardEl,

            // Studio Curriculum Breadcrumb & Mutually Exclusive Piece Controls
            studioCurriculumBar: document.getElementById("studioCurriculumBar"),
            btnBackToLearn: document.getElementById("btnBackToLearn"),
            studioContextLabel: document.getElementById("studioContextLabel"),
            btnStudioNextPart: document.getElementById("btnStudioNextPart"),
            btnStudioFreeMode: document.getElementById("btnStudioFreeMode"),
            studioSongSelectWrap: document.getElementById("studioSongSelectWrap"),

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
            homeTunerBadge: document.getElementById("homeTunerBadge"),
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
            btnCompBack: document.getElementById("btnCompBack"),
            btnCompReplay: document.getElementById("btnCompReplay"),
            btnCompNextPart: document.getElementById("btnCompNextPart"),

            // Import Modal & Tuner Elements
            btnOpenImport: document.getElementById("btnOpenImport"),
            btnOpenUkuleleTuner: document.getElementById("btnOpenUkuleleTuner"),
            studioTunerBadge: document.getElementById("studioTunerBadge"),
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
            toastContainer: document.getElementById("appToastContainer")
        };

        if (typeof window !== "undefined") {
            window.showAppToast = (msg, tone) => this.showToast(msg, tone);
            window.__learnMusicHandleBack = () => this.handleNativeBack();
            window.__learnMusicOnAppPause = () => this.handleAppPause();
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
        this.populateSongSelector();
        this.bindEvents();
        this.bindNavigationAndCatalogEvents();
        this.bindKeyboardShortcuts();
        this.bindImportModalEvents();

        // Restore saved Gemini API key if present
        try {
            const savedApiKey = typeof localStorage !== "undefined"
                ? localStorage.getItem("yousician_gemini_key")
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
            for (const inst of ["piano", "ukulele", "vocal"]) {
                const store = new DatasetStorage(inst);
                const summary = await store.fetchServerSummary();
                if (!summary || ((summary.wav_file_count || 0) === 0 && (summary.total_samples || 0) === 0)) {
                    continue;
                }
                const profile = await store.fetchCustomProfile();
                if (profile && this.mic && typeof this.mic.reloadCalibrationProfile === "function") {
                    this.mic.reloadCalibrationProfile(profile, inst);
                }
            }
        } catch (_err) {}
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
        if (this.dom && this.dom.homeTunerBadge) {
            this.dom.homeTunerBadge.textContent = label;
        }
        if (this.dom && this.dom.studioTunerBadge) {
            this.dom.studioTunerBadge.textContent = label;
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
        if (this.game && this.game.isPlaying) {
            this.game.pause();
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.trainer && this.trainer.isOpen) {
            this.trainer.close();
        }
        this.closeCompletionModal();
        this.closeModal();
        this.clearToasts();
        this.ukuleleTuner.open();
    }

    handleNativeBack() {
        if (this.ukuleleTuner && this.ukuleleTuner.isOpen) {
            this.ukuleleTuner.close();
            return true;
        }
        if (this.trainer && this.trainer.isOpen) {
            this.trainer.close();
            return true;
        }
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
        if (this.ukuleleTuner && this.ukuleleTuner.isOpen) {
            this.ukuleleTuner.close();
        }
        if (this.game && this.game.isPlaying) {
            this.game.pause();
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.trainer && this.trainer.isRecording) {
            this.trainer.abortRecording();
        }
    }

    /* ======================================================================
       Active Instrument Helpers & Seamless Piano ↔ Ukulele ↔ Vocal Switching
       ====================================================================== */

    isUkuleleMode() {
        return this.activeInstrument === "ukulele";
    }

    isVocalMode() {
        return this.activeInstrument === "vocal";
    }

    getActiveProgress() {
        if (this.activeInstrument === "ukulele") return this.ukuleleProgress;
        if (this.activeInstrument === "vocal") return this.vocalProgress;
        return this.pianoProgress;
    }

    getActiveCurriculum() {
        if (this.activeInstrument === "ukulele") return UKULELE_CURRICULUM;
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
        if (this.activeInstrument === "vocal") {
            return getVocalLevelByNumber(levelNum);
        }
        return PIANO_CURRICULUM.find((l) => l.level === Number(levelNum)) || null;
    }

    getActivePartById(partId) {
        const idStr = String(partId || "");
        if (idStr.startsWith("voc_") || (!idStr.startsWith("uku_") && this.activeInstrument === "vocal")) {
            return getVocalPartById(partId);
        }
        if (idStr.startsWith("uku_") || this.activeInstrument === "ukulele") {
            return getUkulelePartById(partId);
        }
        return getPartById(partId);
    }

    getActiveNextPart(partId) {
        const idStr = String(partId || "");
        if (idStr.startsWith("voc_") || (!idStr.startsWith("uku_") && this.activeInstrument === "vocal")) {
            return getNextVocalPart(partId);
        }
        if (idStr.startsWith("uku_") || this.activeInstrument === "ukulele") {
            return getNextUkulelePart(partId);
        }
        return getNextPart(partId);
    }

    getActiveAllCurriculumParts() {
        if (this.activeInstrument === "ukulele") return getAllUkuleleCurriculumParts();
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
        PianoFingeringEngine.ensureSongFingering(rawSong);
        return rawSong;
    }

    updateInstrumentCopyUI() {
        const isUku = this.isUkuleleMode();
        const isVocal = this.isVocalMode();
        const saName = this._getVocalSaNoteName(this.vocalConfig?.saMidi);
        const tuningShort = this.vocalConfig?.tuningSystem === "12tet" ? "12-TET" : "Just";

        if (this.dom.brandInstrumentLabel) {
            this.dom.brandInstrumentLabel.textContent = isVocal ? "Vocal" : (isUku ? "Ukulele" : "Piano");
        }
        if (this.dom.brandStageBadge) {
            this.dom.brandStageBadge.textContent = isVocal ? `Sa · ${saName}` : (isUku ? "G-C-E-A" : "61-Key");
            this.dom.brandStageBadge.title = isVocal
                ? `Hindustani Classical Vocal · Active Tonic Sa = ${saName} (${tuningShort}) · Continuous Pitch & Swara Detection`
                : (isUku
                    ? "Standard Re-Entrant High-G Ukulele (G4–C4–E4–A4, Frets 0–12) with KL-NMF Acoustic Chord Detection"
                    : "Calibrated from your 28 WAV samples for 61-key polyphonic chord & single-note detection (Key #1 C2 to Key #61 C7)");
        }

        // Home View Copy
        if (this.dom.homeConservatoryEyebrow) {
            this.dom.homeConservatoryEyebrow.textContent = isVocal
                ? "Hindustani Classical Vocal · Movable Sa"
                : (isUku
                    ? "High-G Ukulele Conservatory · G4–C4–E4–A4"
                    : "61-Key Personal Conservatory · C2–C7");
        }
        if (this.dom.homeLearnDesc) {
            this.dom.homeLearnDesc.textContent = isVocal
                ? "Step-by-step Hindustani Classical vocal syllabus from Swara Sthapana & Bilawal foundations to all 10 Thaats, Raga Alankars, Meend, Taans, and Bandishes with Tanpura & Tabla accompaniment."
                : (isUku
                    ? "Step-by-step ukulele syllabus from open strings & first chords to island strumming, barre shapes, fingerpicking, and chord-melody mastery — pairing Solo & Chords in every lesson."
                    : "Step-by-step conservatory progression from Middle C foundations to chord inversions, Alberti bass, 7th grooves, and two-hand mastery — pairing Solo & Chords in every lesson.");
        }
        if (this.dom.homeSongsDesc) {
            this.dom.homeSongsDesc.textContent = isVocal
                ? "Sing 8 authentic Raga Bandishes, Sargam Geets, and Taranas — plus automatic movable-Sa Sargam arrangements of every library or imported song with live Tanpura & Tabla backing."
                : (isUku
                    ? "Every built-in, saved, and imported song automatically arranged for 4-string ukulele tab & chords with stereo headphone accompaniment — toggle guide ukulele notes anytime."
                    : "Full 61-key repertoire and imported arrangements backed by warm stereo headphone accompaniment — toggle Play-Along piano notes ON or OFF while the song band plays on.");
        }
        if (this.dom.homeTrainerLabel) {
            this.dom.homeTrainerLabel.textContent = isVocal
                ? "Vocal Voice & Tonic Calibration"
                : (isUku
                    ? "Ukulele Acoustic Data Trainer"
                    : "61-Key Acoustic Data Trainer");
        }

        // Learn View Copy
        if (this.dom.learnEyebrow) {
            this.dom.learnEyebrow.textContent = isVocal
                ? `Structured Hindustani Vocal Syllabus · Levels 1–9 (Movable Sa · ${saName})`
                : (isUku
                    ? "Structured Ukulele Syllabus · High-G (G-C-E-A · Frets 0–12)"
                    : "Structured Piano Syllabus · 61 Keys (C2–C7)");
        }
        if (this.dom.learnTitle) {
            this.dom.learnTitle.textContent = isVocal
                ? "Learn Vocal · Levels 1–9"
                : (isUku ? "Learn Ukulele · Levels 1–9" : "Learn Piano · Levels 1–9");
        }
        if (this.dom.learnSubtitle) {
            this.dom.learnSubtitle.textContent = isVocal
                ? "Every lesson develops pure Swara intonation, Alankar & Raga Pakad fluency, and complete Bandish performance with Tanpura & Tabla headphone accompaniment."
                : (isUku
                    ? "Every lesson develops Single-Note Picking, Authentic Strumming Chords, and Chord-Melody Groove with stereo headphone backing tracks."
                    : "Every lesson builds Solo melody fluency, Harmonic Chords, and Bimanual Performance with headphone backing tracks.");
        }

        // Songs View Copy
        if (this.dom.songsEyebrow) {
            this.dom.songsEyebrow.textContent = isVocal
                ? "Raga Bandish, Sargam Geet & Movable-Sa Play-Alongs"
                : (isUku
                    ? "4-String Ukulele Arrangements & Headphone Accompaniment"
                    : "Repertoire Library & Headphone Accompaniment");
        }
        if (this.dom.songsSubtitle) {
            this.dom.songsSubtitle.textContent = isVocal
                ? `Sing authentic Raga compositions or auto-arranged Sargam melodies transposed to your active Tonic Sa (${saName} · ${tuningShort}) with live Tanpura & Tabla.`
                : (isUku
                    ? "Play any built-in or imported song arranged automatically for 4-string ukulele tab & chords with stereo headphone backing music."
                    : "Play full 61-key arrangements with stereo backing music in your headphones. Toggle guide piano notes anytime in Studio.");
        }

        // Studio Toolbar & Dock Labels
        if (this.dom.vocalControlWrap) {
            this.dom.vocalControlWrap.style.display = isVocal ? "inline-flex" : "none";
        }
        if (this.dom.btnHomeOpenTuner) {
            this.dom.btnHomeOpenTuner.style.display = isUku ? "inline-flex" : "none";
        }
        if (this.dom.btnLearnOpenTuner) {
            this.dom.btnLearnOpenTuner.style.display = isUku ? "inline-flex" : "none";
        }
        if (this.dom.btnOpenUkuleleTuner) {
            this.dom.btnOpenUkuleleTuner.style.display = isUku ? "inline-flex" : "none";
        }
        this._syncUkuleleTunerBadges();
        if (this.dom.tunerDisplay) {
            this.dom.tunerDisplay.classList.toggle("is-clickable", isUku);
            this.dom.tunerDisplay.title = isUku
                ? "Click to open Interactive Ukulele Tuner (G·C·E·A, Low-G, Baritone & Chromatic · Shift+T)"
                : (isVocal
                    ? "Live Hindustani Swara, Cents & Vibrato Pitch Detector"
                    : "Live calibrated polyphonic note & chord detector (AudioWorklet + 61-Key KL-NMF)");
        }
        if (this.dom.fingerLegendPill) {
            this.dom.fingerLegendPill.style.display = isVocal ? "none" : "";
        }
        if (this.dom.vocalLegendPill) {
            this.dom.vocalLegendPill.style.display = isVocal ? "inline-flex" : "none";
        }
        if (this.dom.handLeftLabel) {
            this.dom.handLeftLabel.textContent = isVocal ? "Tanpura" : (isUku ? "Chords" : "Left");
        }
        if (this.dom.handRightLabel) {
            this.dom.handRightLabel.textContent = isVocal ? "Tabla" : (isUku ? "Melody" : "Right");
        }
        if (this.dom.btnHandLeft) {
            this.dom.btnHandLeft.title = isVocal
                ? "Toggle Stereo Tanpura Drone Accompaniment On or Off (Shortcut: L — Vocal pitch evaluation stays active)"
                : (isUku
                    ? "Toggle Ukulele Chords / Strumming Track On or Off (Shortcut: L)"
                    : "Toggle Left Hand / Lower Bass Staff On or Off (Shortcut: L)");
        }
        if (this.dom.btnHandRight) {
            this.dom.btnHandRight.title = isVocal
                ? "Toggle Tabla Theka Accompaniment On or Off (Shortcut: R — Vocal pitch evaluation stays active)"
                : (isUku
                    ? "Toggle Ukulele Melody / Picking Track On or Off (Shortcut: R)"
                    : "Toggle Right Hand / Upper Treble Staff On or Off (Shortcut: R)");
        }
        if (this.dom.shortcutsHandsLabel) {
            this.dom.shortcutsHandsLabel.textContent = isVocal ? "Accomp" : (isUku ? "Tracks" : "Hands");
        }
        if (this.dom.fingerChip0) {
            this.dom.fingerChip0.textContent = isUku ? "0" : "T";
        }
        if (this.dom.fingerLegendPill) {
            this.dom.fingerLegendPill.title = isUku
                ? "Ukulele Fretting Finger Palette — 0 = Open String (Sage) • 1 = Index (Gold) • 2 = Middle (Indigo) • 3 = Ring (Azure) • 4 = Pinky (Rose)"
                : "Finger Color Scheme — Left Hand (L→R): 4 3 2 1 T • Right Hand (L→R): T 1 2 3 4\nT = Thumb (Green) • 1 = Index (Yellow) • 2 = Middle (Purple) • 3 = Ring (Blue) • 4 = Pinky (Coral)";
        }
        if (this.dom.btnPlayAlongToggle) {
            this.dom.btnPlayAlongToggle.title = isVocal
                ? "Play-Along Guide Voice (ON/OFF): Plays or mutes Harmonium/Vocal guide swaras while Tanpura & Tabla backing continues in your headphones"
                : (isUku
                    ? "Play-Along Ukulele Notes (ON/OFF): Plays or mutes guide ukulele tab notes at the playhead while Song Backing Music continues in your headphones"
                    : "Play-Along Piano Notes (ON/OFF): Plays or mutes guide piano notes at the playhead while Song Backing Music continues playing in your headphones");
        }
        if (this.dom.btnMicToggle) {
            this.dom.btnMicToggle.title = isVocal
                ? "Turn On Hindustani Vocal Microphone Listening (Continuous Pitch, Vibrato & Swara Detector)"
                : (isUku
                    ? "Turn On Acoustic Ukulele Microphone Listening (G-C-E-A Polyphonic + Chord Detector)"
                    : "Turn On Acoustic Piano Microphone Listening");
        }
        if (this.dom.btnOpenTrainer) {
            this.dom.btnOpenTrainer.title = isVocal
                ? "Open 18-Step (Quick 8) Vocal Voice & Tonic Sa Calibration Trainer"
                : (isUku
                    ? "Open 31-Step Ukulele Acoustic Data Collection & Calibration Trainer (G-C-E-A + Same-Pitch Positions)"
                    : "Open 61-Key Sound & Data Collection Trainer (Keys #1 C2 to #61 C7)");
        }
        if (this.dom.tunerNote && this.dom.tunerNote.textContent === "--" && this.dom.tunerCents) {
            this.dom.tunerCents.textContent = isVocal
                ? `Sa=${saName} · ${this.vocalConfig?.tuningSystem === "12tet" ? "12T" : "JI"}`
                : (isUku ? "G·C·E·A" : "Calibrated");
        }
    }

    setInstrument(instrument, { initial = false, skipToast = false } = {}) {
        const next = instrument === "ukulele"
            ? "ukulele"
            : (instrument === "vocal" ? "vocal" : "piano");
        if (!initial && next === this.activeInstrument) {
            return;
        }

        // Persist current level selection for previous instrument
        if (this.activeInstrument && this.selectedLevelByInstrument) {
            this.selectedLevelByInstrument[this.activeInstrument] = this.selectedLevelNumber || 1;
        }

        // Pause playback & clear transient overlays cleanly
        if (this.game && this.game.isPlaying) {
            this.game.pause();
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        }
        if (this.sessionRecorder) {
            this.sessionRecorder.discard();
        }
        if (next !== "ukulele" && this.ukuleleTuner && this.ukuleleTuner.isOpen) {
            this.ukuleleTuner.close();
        }
        this.closeCompletionModal();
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

        // Update active 3-way switcher pill states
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
        if (this.dom.btnInstrumentVocal) {
            const isVoc = next === "vocal";
            this.dom.btnInstrumentVocal.classList.toggle("active", isVoc);
            this.dom.btnInstrumentVocal.setAttribute("aria-pressed", isVoc ? "true" : "false");
        }

        // Swap active runtime references
        this.progress = next === "ukulele"
            ? this.ukuleleProgress
            : (next === "vocal" ? this.vocalProgress : this.pianoProgress);
        this.synth = next === "ukulele"
            ? this.ukuleleSynth
            : (next === "vocal" ? this.vocalSynth : this.pianoSynth);
        this.renderer = next === "ukulele"
            ? this.ukuleleRenderer
            : (next === "vocal" ? this.vocalRenderer : this.pianoRenderer);
        this.keyboard = next === "ukulele"
            ? this.ukuleleFretboard
            : (next === "vocal" ? this.vocalSwaraBoard : this.pianoKeyboard);

        // Apply current master volume slider to active synth
        if (this.dom.volumeSlider && typeof this.synth?.setVolume === "function") {
            const vol = parseInt(this.dom.volumeSlider.value, 10) / 100;
            if (Number.isFinite(vol)) this.synth.setVolume(vol);
        }

        // Swap bottom interactive instrument dock (#pianoKeyboard vs #ukuleleFretboard vs #vocalSwaraBoard)
        if (this.keyboardContainer) {
            this.keyboardContainer.style.display = next === "piano" ? "" : "none";
        }
        if (this.ukuleleFretboardEl) {
            this.ukuleleFretboardEl.style.display = next === "ukulele" ? "block" : "none";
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
                        : (next === "ukulele"
                            ? "Switched to Ukulele Studio (G-C-E-A)."
                            : "Switched to 61-Key Piano Studio (C2–C7)."),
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

        this._syncNativeKeepScreenOn(inStudio);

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
                    if (!this.isUkuleleMode() && !this.isVocalMode() && this.pianoKeyboard && typeof this.pianoKeyboard.scrollToMiddleC === "function") {
                        this.pianoKeyboard.scrollToMiddleC();
                    }
                });
            }
        }
    }

    _resolvePartEntry(partId) {
        if (!partId) return null;
        const idStr = String(partId);
        const isVocal = idStr.startsWith("voc_") || (!idStr.startsWith("uku_") && this.activeInstrument === "vocal");
        const isUku = !isVocal && (idStr.startsWith("uku_") || this.activeInstrument === "ukulele");
        const found = isVocal
            ? getVocalPartById(partId)
            : (isUku ? getUkulelePartById(partId) : getPartById(partId));
        if (!found || !found.part) return null;

        const curriculum = isVocal ? VOCAL_CURRICULUM : (isUku ? UKULELE_CURRICULUM : PIANO_CURRICULUM);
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
        const isVocalPart = idStr.startsWith("voc_");
        const isUkuPart = idStr.startsWith("uku_");
        if (isVocalPart && this.activeInstrument !== "vocal") {
            this.setInstrument("vocal", { skipToast: true });
        } else if (isUkuPart && this.activeInstrument !== "ukulele") {
            this.setInstrument("ukulele", { skipToast: true });
        } else if (!isVocalPart && !isUkuPart && this.activeInstrument !== "piano") {
            this.setInstrument("piano", { skipToast: true });
        }

        const entry = this._resolvePartEntry(partId);
        if (!entry || !entry.part || !entry.part.song) {
            this.showToast("Curriculum part could not be found.", "error");
            return;
        }

        this.closeCompletionModal();
        if (this.game.isPlaying) {
            this.game.pause();
        }

        this.activeCurriculumPartId = entry.part.id;
        this.selectedLevelNumber = entry.levelNum;
        this.selectedLevelByInstrument[this.activeInstrument] = entry.levelNum;
        this.getActiveProgress().setLastPlayedPart(entry.part.id);

        let partSong = entry.part.song;
        if (partSong.instrument === "vocal") {
            partSong = resolveVocalSongForTonic(partSong, {
                saMidi: this.vocalConfig.saMidi,
                voiceType: this.vocalConfig.voiceType,
                tuning: this.vocalConfig.tuningSystem
            });
        } else if (partSong.instrument !== "ukulele") {
            PianoFingeringEngine.ensureSongFingering(partSong);
        }

        const targetHands = entry.part.targetHands || { left: true, right: true };
        this.game.setTempoMultiplier(1.0);
        this.game.loadSong(partSong, { activeHands: targetHands });
        this._prepareSessionRecorder();
        this.updateHandToggleUI(this.game.getActiveHands());

        if (this.dom.tempoSlider) {
            this.dom.tempoSlider.value = Math.round(partSong.bpm || 100);
        }
        if (this.dom.presetPills) {
            this.dom.presetPills.forEach((p) => {
                p.classList.toggle("active", p.dataset.mult === "1.0");
            });
        }
        this.updateTempoUI();
        if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";

        this.refreshHeaderGamification();
        this.clearToasts();
        this.switchView("studio");
    }

    startSongPlayAlong(songId) {
        this.clearToasts();
        this.closeCompletionModal();
        if (this.game.isPlaying) {
            this.game.pause();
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

        if (!inCurriculumMode) {
            return;
        }

        const totalPartsInLesson = entry.lesson?.parts?.length || 3;
        const lessonOrder = entry.lesson?.order || 1;
        const cleanPartTitle = String(entry.part.title || "")
            .replace(/\s*\(Level\s+\d+[^)]*\)\s*$/i, "")
            .trim();
        if (this.dom.studioContextLabel) {
            this.dom.studioContextLabel.textContent = cleanPartTitle
                ? `Lv ${entry.levelNum} · Lesson ${lessonOrder} · Part ${entry.part.partNumber}/${totalPartsInLesson} — ${cleanPartTitle}`
                : `Lv ${entry.levelNum} · Lesson ${lessonOrder} · Part ${entry.part.partNumber}/${totalPartsInLesson}`;
            this.dom.studioContextLabel.title = `${entry.lesson?.title || ""} — ${entry.part.title}`;
        }

        const partIdStr = String(entry.part.id || "");
        const isVocal = partIdStr.startsWith("voc_") || (!partIdStr.startsWith("uku_") && this.activeInstrument === "vocal");
        const isUku = !isVocal && (partIdStr.startsWith("uku_") || this.activeInstrument === "ukulele");
        const nextEntry = isVocal
            ? getNextVocalPart(entry.part.id)
            : (isUku ? getNextUkulelePart(entry.part.id) : getNextPart(entry.part.id));
        if (this.dom.btnStudioNextPart) {
            this.dom.btnStudioNextPart.disabled = !nextEntry;
            this.dom.btnStudioNextPart.title = nextEntry
                ? `Next: ${nextEntry.part.title}`
                : "Final part of Level 9 reached";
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
            this.dom.homeAchievementsRow.innerHTML = achievements.map((ach) => `
                <span class="achievement-chip${ach.unlocked ? " unlocked" : ""}" title="${escapeHtml(ach.title)} — ${escapeHtml(ach.description)}">
                    <span class="achievement-dot" aria-hidden="true"></span>
                    <span>${escapeHtml(ach.title)}</span>
                </span>
            `).join("");
        }
    }

    renderLearnView() {
        if (!this.dom.levelTabsRail || !this.dom.lessonsListContainer) return;

        const isUku = this.isUkuleleMode();
        const isVocal = this.isVocalMode();
        const activeCurriculum = this.getActiveCurriculum();
        const activeProgress = this.getActiveProgress();
        const currSummary = activeProgress.getCurriculumSummary();
        if (this.dom.learnOverallSummary) {
            this.dom.learnOverallSummary.textContent =
                `${currSummary.completedLevels}/${currSummary.totalLevels} Levels · ${currSummary.completedParts}/${currSummary.totalParts} Parts · ${currSummary.earnedStars} ★`;
        }

        // 1. Render Level 1–9 Tabs Rail
        this.dom.levelTabsRail.innerHTML = activeCurriculum.map((lv) => {
            const lvProg = activeProgress.getLevelProgress(lv.level);
            const isSelected = lv.level === this.selectedLevelNumber;
            const ringLabel = lvProg.completed ? "✓" : `${lvProg.progressPercent}%`;
            const shortTabTitle = String(lv.title || "")
                .replace(/\s*\([^)]*\)/g, "")
                .split(/\s*(?:&|,|:|—|–)\s*/)[0]
                .trim() || lv.title;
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

        const lvProg = activeProgress.getLevelProgress(activeLevelObj.level);
        if (this.dom.selectedLevelNumberBadge) {
            this.dom.selectedLevelNumberBadge.textContent = lvProg.completed
                ? `Level ${activeLevelObj.level} · Complete ✓`
                : `Level ${activeLevelObj.level}`;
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

        // 3. Render Lessons & Multi-Part Rows
        const lessons = Array.isArray(activeLevelObj.lessons) ? activeLevelObj.lessons : [];
        const activeSaName = this._getVocalSaNoteName(this.vocalConfig?.saMidi);
        this.dom.lessonsListContainer.innerHTML = lessons.map((lesson, idx) => {
            const lProg = activeProgress.getLessonProgress(lesson.id);
            const isCollapsed = this.collapsedLessonIds.has(lesson.id);
            const orderStr = String(lesson.order || idx + 1).padStart(2, "0");

            let focusLabel;
            let focusClass;
            if (isVocal) {
                const ragaTag = lesson.raga ? `Raga ${lesson.raga}` : "Vocal Riyaz";
                const thaatTag = lesson.thaat ? ` · ${lesson.thaat}` : "";
                const taalTag = lesson.taal ? ` · ${lesson.taal}` : "";
                focusLabel = `${ragaTag}${thaatTag}${taalTag}`;
                focusClass = "type-combined";
            } else {
                focusLabel = lesson.modeFocus === "solo"
                    ? "Solo"
                    : (lesson.modeFocus === "chords" ? "Chords" : "Chords & Solo");
                focusClass = lesson.modeFocus === "solo"
                    ? "type-solo"
                    : (lesson.modeFocus === "chords" ? "type-chords" : "type-combined");
            }

            const statusText = lProg.completed
                ? `✓ Lesson Complete · ★ ${lProg.stars}/${lProg.maxStars}`
                : `${lProg.completedParts}/${lProg.totalParts} Parts · ★ ${lProg.stars}/${lProg.maxStars}`;

            const partsHtml = (lesson.parts || []).map((part) => {
                const pProg = activeProgress.getPartProgress(part.id);
                let pTypeLabel;
                let pTypeClass;
                if (isVocal) {
                    if (part.partType === "swara" || part.focus === "swara_aroha" || part.partNumber === 1) {
                        pTypeLabel = "Swara";
                        pTypeClass = "type-solo";
                    } else if (part.partType === "raga" || part.partType === "alankar" || part.focus === "alankar_pakad" || part.partNumber === 2) {
                        pTypeLabel = "Alankar";
                        pTypeClass = "type-chords";
                    } else {
                        pTypeLabel = "Bandish";
                        pTypeClass = "type-combined";
                    }
                } else {
                    pTypeLabel = part.partType === "solo"
                        ? "Solo"
                        : (part.partType === "chords" ? "Chords" : "Combined");
                    pTypeClass = part.partType === "solo"
                        ? "type-solo"
                        : (part.partType === "chords" ? "type-chords" : "type-combined");
                }

                const hands = part.targetHands || { left: true, right: true };
                const bpm = Math.round(part.song?.bpm || 90);
                let metaMicroText;
                if (isVocal) {
                    const partTaal = part.song?.taal || lesson.taal || "Teentaal";
                    const partDrone = part.song?.tanpuraTuning || "Pa";
                    metaMicroText = `Sa ${activeSaName} · ${partTaal} · ${partDrone}-Drone · ${bpm} BPM`;
                } else {
                    const handTag = isUku
                        ? (hands.left && hands.right ? "Chords+Melody" : (hands.left ? "Chords" : "Melody"))
                        : (hands.left && hands.right ? "LH+RH" : (hands.left ? "LH" : "RH"));
                    const keySig = part.song?.keySignature || "C";
                    metaMicroText = `${handTag} · Key ${keySig} · ${bpm} BPM`;
                }

                const accDisplay = pProg.bestAccuracy > 0
                    ? `${Math.round(pProg.bestAccuracy)}%`
                    : (pProg.completed ? "Done" : "—");

                return `
                    <div class="part-row" data-part-id="${escapeHtml(part.id)}">
                        <div class="part-row-left">
                            <button
                                type="button"
                                class="btn-complete-check${pProg.completed ? " checked" : ""}"
                                data-toggle-part="${escapeHtml(part.id)}"
                                aria-label="Mark ${escapeHtml(part.title)} complete"
                                title="${pProg.completed ? "Completed (Click to unmark)" : "Mark part as completed"}">✓</button>
                            <div class="part-text-group">
                                <div class="part-title-row">
                                    <span class="part-index-label">Part ${part.partNumber}</span>
                                    <span class="part-title-text">${escapeHtml(part.title)}</span>
                                    <span class="part-type-pill ${pTypeClass}">${pTypeLabel}</span>
                                    <span class="meta-micro-pill">${escapeHtml(metaMicroText)}</span>
                                </div>
                                ${part.subtitle ? `<span class="part-sub-text">${escapeHtml(part.subtitle)}</span>` : ""}
                            </div>
                        </div>
                        <div class="part-row-right">
                            ${renderStarsInlineHtml(pProg.stars)}
                            <span class="accuracy-tag${pProg.bestAccuracy >= 90 ? " high" : ""}">${accDisplay}</span>
                            <button
                                type="button"
                                class="btn-practice-part"
                                data-practice-part="${escapeHtml(part.id)}">${pProg.completed ? "Replay" : "Practice"}</button>
                        </div>
                    </div>
                `;
            }).join("");

            return `
                <article class="lesson-card${lProg.completed ? " lesson-complete" : ""}${isCollapsed ? " collapsed" : ""}" data-lesson-card="${escapeHtml(lesson.id)}">
                    <div class="lesson-card-header" data-toggle-lesson-collapse="${escapeHtml(lesson.id)}">
                        <div class="lesson-header-left">
                            <span class="lesson-order-badge">${lProg.completed ? "✓" : orderStr}</span>
                            <div class="lesson-title-wrap">
                                <div class="lesson-title-line">
                                    <h3 class="lesson-title">${escapeHtml(lesson.title)}</h3>
                                    <span class="part-type-pill ${focusClass}">${escapeHtml(focusLabel)}</span>
                                </div>
                                <p class="lesson-desc">${escapeHtml(lesson.description || "")}</p>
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

            let badgesHtml;
            if (isVocal) {
                if (song.instrument === "vocal") {
                    badgesHtml = `
                        ${song.raga ? `<span class="song-meta-chip chip-raga">Raga ${escapeHtml(song.raga)}</span>` : ""}
                        ${song.thaat ? `<span class="song-meta-chip">${escapeHtml(song.thaat)} Thaat</span>` : ""}
                        ${song.taal ? `<span class="song-meta-chip chip-taal">${escapeHtml(song.taal)}</span>` : ""}
                        <span class="song-meta-chip">Sa ${escapeHtml(activeSaName)}</span>
                        <span class="song-meta-chip">${bpm} BPM</span>
                        <span class="song-meta-chip chip-backing">Tanpura + Tabla</span>
                    `;
                } else {
                    badgesHtml = `
                        <span class="song-meta-chip chip-arranged">Sargam Arranged</span>
                        <span class="song-meta-chip">Sa ${escapeHtml(activeSaName)}</span>
                        <span class="song-meta-chip">${ts}</span>
                        <span class="song-meta-chip">${bpm} BPM</span>
                        <span class="song-meta-chip">${noteCount} notes</span>
                        <span class="song-meta-chip chip-backing">Tanpura + Tabla</span>
                    `;
                }
            } else {
                const texture = isUku ? "4-String Tab + Chords" : this._describeSongTexture(song);
                badgesHtml = `
                    <span class="song-meta-chip">Key ${escapeHtml(keySig)}</span>
                    <span class="song-meta-chip">${ts}</span>
                    <span class="song-meta-chip">${bpm} BPM</span>
                    <span class="song-meta-chip">${noteCount} notes</span>
                    <span class="song-meta-chip">${texture}</span>
                    <span class="song-meta-chip chip-backing">Headphone Band</span>
                `;
            }

            const bestText = prog.bestAccuracy > 0
                ? `Best Accuracy: <strong>${Math.round(prog.bestAccuracy)}%</strong>`
                : (prog.completed ? `Status: <strong>Completed</strong>` : "Ready for play-along");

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

                    <div class="song-card-badges">
                        ${badgesHtml}
                    </div>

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
            vocalConfig: this.isVocalMode() ? { ...this.vocalConfig } : null
        });
    }

    _handleSessionPlayState(isPlaying, currentTime) {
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
            vocalConfig: this.isVocalMode() ? {
                ...this.vocalConfig,
                raga: this.game?.song?.raga || null,
                taal: this.game?.song?.taal || null
            } : null,
            calibrationProfileVersion: profileVer,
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
                const lessonOrd = entry.lesson?.order || 1;
                eyebrowText = `Level ${entry.levelNum} · Lesson ${lessonOrd} · Part ${entry.part.partNumber} Complete`;
                titleText = entry.part.title;
                nextPartEntry = this.getActiveNextPart(entry.part.id);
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

        this.clearToasts();
        this.dom.completionModal.style.display = "flex";
    }

    closeCompletionModal() {
        if (this.dom && this.dom.completionModal) {
            this.dom.completionModal.style.display = "none";
        }
    }

    bindNavigationAndCatalogEvents() {
        // Header Brand, 3-Way Instrument Switcher & Primary View Switcher
        this.dom.btnBrandHome?.addEventListener("click", () => this.switchView("home"));
        this.dom.btnInstrumentPiano?.addEventListener("click", () => this.setInstrument("piano"));
        this.dom.btnInstrumentUkulele?.addEventListener("click", () => this.setInstrument("ukulele"));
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
        this.dom.btnHomeOpenTuner?.addEventListener("click", () => this.openUkuleleTuner());
        this.dom.btnLearnOpenTuner?.addEventListener("click", () => this.openUkuleleTuner());
        this.dom.btnHomeOpenTrainer?.addEventListener("click", () => {
            if (this.game.isPlaying) {
                this.game.pause();
                if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
            }
            this.clearToasts();
            this.trainer.open();
        });

        // Learn View Event Delegation (Level Tabs + Lesson Collapse + Part Checkmarks + Part Practice)
        this.dom.levelTabsRail?.addEventListener("click", (e) => {
            const tabBtn = e.target.closest("[data-level-num]");
            if (!tabBtn) return;
            this.selectedLevelNumber = Number(tabBtn.dataset.levelNum) || 1;
            this.selectedLevelByInstrument[this.activeInstrument] = this.selectedLevelNumber;
            this.renderLearnView();
        });

        this.dom.lessonsListContainer?.addEventListener("click", (e) => {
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
                if (this.collapsedLessonIds.has(lessonId)) {
                    this.collapsedLessonIds.delete(lessonId);
                } else {
                    this.collapsedLessonIds.add(lessonId);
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
            if (this.dom.playIcon) this.dom.playIcon.textContent = "⏸";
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
        this.game.setTempoMultiplier(1.0);
        this.game.loadSong(playableSong, options);
        this._prepareSessionRecorder();
        this.updateHandToggleUI(this.game.getActiveHands());

        if (this.dom.tempoSlider) {
            this.dom.tempoSlider.value = Math.round(playableSong.bpm || 100);
        }
        if (this.dom.presetPills) {
            this.dom.presetPills.forEach((p) => {
                p.classList.toggle("active", p.dataset.mult === "1.0");
            });
        }
        this.updateTempoUI();
        if (this.dom.playIcon) {
            this.dom.playIcon.textContent = "▶";
        }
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

        if (isUku) {
            const detectedChord = extra && extra.detectedChord ? String(extra.detectedChord) : null;
            if (!midi && (!Array.isArray(activeNotes) || activeNotes.length === 0)) {
                this.dom.tunerNote.textContent = "--";
                this.dom.tunerCents.textContent = "G·C·E·A";
                return;
            }
            const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
            const primaryMidi = midi || activeNotes[0]?.midi || 69;
            const name = noteNames[((primaryMidi % 12) + 12) % 12];
            const oct = Math.floor(primaryMidi / 12) - 1;
            const sign = cents >= 0 ? "+" : "";

            if (detectedChord) {
                this.dom.tunerNote.textContent = detectedChord;
                this.dom.tunerCents.textContent = `${name}${oct} ${sign}${Math.round(cents)}¢`;
            } else if (Array.isArray(activeNotes) && activeNotes.length > 1) {
                const label = activeNotes.slice(0, 4).map((n) => n.noteName).join("+");
                this.dom.tunerNote.textContent = activeNotes.length > 4 ? `${label}…` : label;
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
                this.game.handleVocalPitchFrame(result);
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

        if (Array.isArray(result.onsetNotes) && result.onsetNotes.length > 0) {
            const onsetMidis = result.onsetNotes.map((n) => n.midi);
            this.game.handleUserInputNotes(onsetMidis, true, { noteDetails: result.onsetNotes });
        } else if (result.isNewNoteOn && result.midi) {
            this.game.handleUserInputNote(result.midi, true, soloActive);
        }
    }

    updateMicStatusUI(status) {
        if (!this.dom.btnMicToggle || !this.dom.micStatusText) return;
        if (status === "listening") {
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
        if (this.vocalSynth && this.pianoSynth.ctx && typeof this.vocalSynth.attachContext === "function") {
            this.vocalSynth.attachContext(this.pianoSynth.ctx);
        }
        this.mic.setAudioContext(this.pianoSynth.ctx);

        if (this.mic.isListening) {
            this.mic.stop();
        } else {
            await this.mic.start();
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
        // Invalidate any cached ukulele or vocal arrangements for this song ID
        for (const k of Array.from(this._ukuleleSongCache.keys())) {
            if (k.startsWith(`${newSong.id}:`)) {
                this._ukuleleSongCache.delete(k);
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
    }

    openModal() {
        this.clearToasts();
        if (this.dom.importModal) this.dom.importModal.style.display = "flex";
    }

    _handleStudioResize() {
        if (this.currentView !== "studio" || !this.renderer) return;
        this.renderer.resize();
        if (this.game && !this.game.isPlaying) {
            this.game.renderCurrentFrame();
        }
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(() => {
                if (this.currentView !== "studio" || !this.renderer) return;
                this.renderer.resize();
                if (this.game && !this.game.isPlaying) {
                    this.game.renderCurrentFrame();
                }
            });
        }
    }

    bindEvents() {
        // Song dropdown (switching piece exits curriculum part mode into repertoire Studio)
        this.dom.songSelect?.addEventListener("change", (e) => {
            this.game.pause();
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
        });

        // Interactive Ukulele Tuner trigger from Studio toolbar & compact tuner capsule
        this.dom.btnOpenUkuleleTuner?.addEventListener("click", () => {
            this.openUkuleleTuner();
        });
        this.dom.tunerDisplay?.addEventListener("click", () => {
            if (this.isUkuleleMode()) {
                this.openUkuleleTuner();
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
                const instWord = this.isUkuleleMode() ? "ukulele" : "piano";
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

        // Instrument Synth Volume slider (kept synchronized across Piano, Ukulele & Vocal guide synths)
        this.dom.volumeSlider?.addEventListener("input", (e) => {
            const vol = parseInt(e.target.value, 10) / 100;
            this.pianoSynth.setVolume(vol);
            if (this.ukuleleSynth && typeof this.ukuleleSynth.setVolume === "function") {
                this.ukuleleSynth.setVolume(vol);
            }
            if (this.vocalSynth && typeof this.vocalSynth.setVolume === "function") {
                this.vocalSynth.setVolume(vol);
            }
        });

        // Acoustic Sound & Data Collection Trainer
        this.dom.btnOpenTrainer?.addEventListener("click", () => {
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
            this.dom.sheetDropzone.addEventListener("click", () => this.dom.sheetFileInput?.click());
            this.setupDropzone(this.dom.sheetDropzone, (file) => this.handleSheetFile(file));
        }
        this.dom.sheetFileInput?.addEventListener("change", (e) => {
            if (e.target.files?.[0]) this.handleSheetFile(e.target.files[0]);
        });
        this.dom.btnRemoveSheet?.addEventListener("click", () => {
            this.stagedSheetDataUrl = null;
            if (this.dom.sheetPreviewContainer) this.dom.sheetPreviewContainer.style.display = "none";
            if (this.dom.sheetDropzone) this.dom.sheetDropzone.style.display = "flex";
            if (this.dom.btnTranscribeSheet) this.dom.btnTranscribeSheet.disabled = true;
        });
        this.dom.btnSaveApiKey?.addEventListener("click", () => {
            const key = this.dom.geminiApiKeyInput?.value.trim() || "";
            try {
                localStorage.setItem("yousician_gemini_key", key);
            } catch (_err) {}
            this.showToast("API key saved locally.", "success");
        });
        this.dom.btnTranscribeSheet?.addEventListener("click", async () => {
            if (!this.stagedSheetDataUrl) return;
            let savedKey = null;
            try {
                savedKey = localStorage.getItem("yousician_gemini_key");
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
            this.dom.midiDropzone.addEventListener("click", () => this.dom.midiFileInput?.click());
            this.setupDropzone(this.dom.midiDropzone, (file) => this.handleMidiFile(file));
        }
        this.dom.midiFileInput?.addEventListener("change", (e) => {
            if (e.target.files?.[0]) this.handleMidiFile(e.target.files[0]);
        });
        this.dom.btnImportMidi?.addEventListener("click", async () => {
            if (this.stagedMidiSong) {
                await this.addAndSelectSong(this.stagedMidiSong);
            }
        });

        // 3. MusicXML Tab
        if (this.dom.mxmlDropzone) {
            this.dom.mxmlDropzone.addEventListener("click", () => this.dom.mxmlFileInput?.click());
            this.setupDropzone(this.dom.mxmlDropzone, (file) => this.handleMxmlFile(file));
        }
        this.dom.mxmlFileInput?.addEventListener("change", (e) => {
            if (e.target.files?.[0]) this.handleMxmlFile(e.target.files[0]);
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

    toggleHandPractice(hand) {
        if (!this.game) return;
        const updatedHands = this.game.toggleHand(hand);
        this.updateHandToggleUI(updatedHands);
    }

    updateHandToggleUI(hands) {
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

    togglePlayPause() {
        this.closeCompletionModal();
        this.synth.init();
        if (this.game.isPlaying) {
            this.game.pause();
            if (this.dom.playIcon) this.dom.playIcon.textContent = "▶";
        } else {
            this.game.play();
            if (this.dom.playIcon) this.dom.playIcon.textContent = "⏸";
        }
    }

    bindKeyboardShortcuts() {
        window.addEventListener("keydown", (e) => {
            if (e.code === "Escape") {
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
            if (this.trainer && this.trainer.isOpen) return;
            if (this.dom.importModal && this.dom.importModal.style.display !== "none") return;
            if (this.dom.completionModal && this.dom.completionModal.style.display !== "none") return;

            if (this.isUkuleleMode() && e.shiftKey && e.code === "KeyT") {
                e.preventDefault();
                this.openUkuleleTuner();
                return;
            }

            if (this.currentView !== "studio") return;

            if (e.code === "Space") {
                e.preventDefault();
                this.togglePlayPause();
            } else if (e.code === "ArrowLeft") {
                e.preventDefault();
                this.game.seek(this.game.currentTime - 3);
            } else if (e.code === "ArrowRight") {
                e.preventDefault();
                this.game.seek(this.game.currentTime + 3);
            } else if (e.code === "KeyL") {
                e.preventDefault();
                this.toggleHandPractice("left");
            } else if (e.code === "KeyR") {
                e.preventDefault();
                this.toggleHandPractice("right");
            } else if (e.code === "KeyM") {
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
                this.game.handleUserInputNote(mapped.midi, true, {
                    string: mapped.string,
                    fret: mapped.fret,
                    explicitPosition: true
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
                    explicitSwara: true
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
