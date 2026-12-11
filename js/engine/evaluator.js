/**
 * Real-Time Music Learner Polyphonic Note, Chord & Continuous Vocal Evaluator
 * Evaluates single notes, intervals, two-hand strikes, full chords, and continuous Hindustani vocal pitch
 * against the active song score.
 * Supports:
 * - Piano, Ukulele & Acoustic Guitar Flow/Wait discrete onset evaluation (preserved 100%)
 * - Vocal Flow Mode: Continuous pitch hold-coverage scoring with attack/release grace, tiered cents windows,
 *   fast taan 2-frame dwell, meend/andolan/gamak ornament awareness, and zero unvoiced/breath spam
 * - Vocal Wait Mode: Steady pitch-lock dwell (180ms sustained / 85ms short) exposing waitLockProgress (0..1)
 */

const VOCAL_JUST_RATIOS = [
    1 / 1,
    16 / 15,
    9 / 8,
    6 / 5,
    5 / 4,
    4 / 3,
    45 / 32,
    3 / 2,
    8 / 5,
    5 / 3,
    9 / 5,
    15 / 8
];

const VOCAL_12TET_CUSHION_SWARAS = new Set([1, 3, 4, 8, 9, 11]); // r, g, G, d, D, N

/**
 * Canonical subtle 4-tier conservatory feedback colors (Studio Obsidian & Acoustic Ivory).
 * Zero harsh neon or saturated reds.
 */
export const FEEDBACK_COLORS = Object.freeze({
    perfect: Object.freeze({ primary: "#5EB88A", light: "#76C99E", dark: "#418E67" }),
    good:    Object.freeze({ primary: "#9FD6B7", light: "#B7E3CA", dark: "#76B091" }),
    early:   Object.freeze({ primary: "#D9B86C", light: "#E6CC8C", dark: "#AE8F49" }),
    late:    Object.freeze({ primary: "#D9B86C", light: "#E6CC8C", dark: "#AE8F49" }),
    missed:  Object.freeze({ primary: "#C97A7E", light: "#D8969A", dark: "#9B575B" }),
    wrong:   Object.freeze({ primary: "#94A3B8", light: "#A6B0BF", dark: "#647082" })
});

function _midiTo12TetHz(midi) {
    return 440.0 * Math.pow(2, (midi - 69) / 12);
}

function _medianNumeric(arr) {
    if (!Array.isArray(arr) || arr.length === 0) return Infinity;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return (sorted.length & 1) === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
}

export class NoteEvaluator {
    constructor(options = {}) {
        this.mode = options.mode || "flow"; // "flow" | "wait"
        this.perfectWindowSec = 0.14; // +/- 140ms (Perfect: muted sage-emerald #5EB88A)
        this.goodWindowSec = 0.28;    // +/- 280ms (Good: soft mist-mint #9FD6B7)
        this.offTimeWindowSec = 0.42; // +/- 420ms (Early/Late: warm ochre #D9B86C)
        // Multi-string strum arpeggio stagger tolerance (95ms Ukulele 4-string; 125ms Acoustic Guitar 6-string)
        this.strumStaggerToleranceSec = 0.095;
        this.guitarStrumStaggerToleranceSec = 0.125;

        // Independent Left Hand (lower / bass / ukulele chords) & Right Hand (upper / treble / ukulele melody) toggles
        this.activeHands = {
            left: options.leftHand !== undefined ? Boolean(options.leftHand) : true,
            right: options.rightHand !== undefined ? Boolean(options.rightHand) : true
        };
        this._maxLeftPitch = 59;
        this._minRightPitch = 60;

        this.song = null;
        this.notes = [];
        this.unhitNotes = [];
        this.currentWaitNote = null;
        this.currentWaitChord = [];

        // Vocal continuous evaluation configuration & live lock/drift telemetry
        this.vocalConfig = {
            voiceType: options.voiceType || "male",
            saMidi: Number.isFinite(options.saMidi) ? Math.round(options.saMidi) : 49,
            tuning: options.tuning === "12tet" ? "12tet" : "just",
            tier: options.vocalTier || null
        };
        this.waitLockProgress = 0; // 0..1 progress ring for VocalPitchRenderer Wait lock halo
        this.vocalDriftState = { active: false, direction: 0, centsError: 0, sustainMs: 0 };
        this._waitLockSec = 0;
        this._waitLockNoteIndex = null;
        this._waitDropFrames = 0;
        this._offTargetSustainSec = 0;
        this._lastVocalFrameTime = null;

        // Callbacks
        this.onHit = options.onHit || options.onNoteHit || null;
        this.onMiss = options.onMiss || null;
        this.onScoreUpdate = options.onScoreUpdate || null;
        this.onWaitTargetChange = options.onWaitTargetChange || null;

        // Scoring state
        this.score = 0;
        this.streak = 0;
        this.multiplier = 1;
        this.noteStats = { perfect: 0, good: 0, early: 0, late: 0, earlyLate: 0, wrong: 0, missed: 0 };
    }

    get perfectCount() {
        return this.noteStats.perfect || 0;
    }

    get goodCount() {
        return this.noteStats.good || 0;
    }

    get earlyCount() {
        return this.noteStats.early || 0;
    }

    get lateCount() {
        return this.noteStats.late || 0;
    }

    get earlyLateCount() {
        return this.noteStats.earlyLate || 0;
    }

    get missedCount() {
        return this.noteStats.missed || 0;
    }

    get wrongCount() {
        return this.noteStats.wrong || 0;
    }

    get hits() {
        return this.perfectCount + this.goodCount + this.earlyLateCount;
    }

    get misses() {
        return this.missedCount;
    }

    /**
     * Resolves which hand ("left" = lower/bass staff or ukulele chords, "right" = upper/treble staff or ukulele melody) owns a score note.
     */
    static getNoteHand(note) {
        if (!note) return "right";
        if (note.lane === "vocal") return "right";
        if (note.hand === "left" || note.hand === "right") return note.hand;
        if (note.lane === "chords") return "left";
        if (note.lane === "melody") return "right";
        if (note.clef === "bass") return "left";
        if (note.clef === "treble") return "right";
        return note.pitch >= 60 ? "right" : "left";
    }

    /**
     * Inspects a song's notes to determine which hands/lanes are actually present.
     * In Hindustani Vocal mode, left/right map to Tanpura/Tabla accompaniment layers and are always toggleable.
     */
    static getSongAvailableHands(song, instrument = "piano") {
        const explicitInst = (typeof instrument === "string" && instrument.trim())
            ? instrument.trim().toLowerCase()
            : "";
        const songInst = (song && typeof song.instrument === "string" && song.instrument.trim())
            ? song.instrument.trim().toLowerCase()
            : "";
        const resolvedInst = (explicitInst && explicitInst !== "piano")
            ? explicitInst
            : (songInst || explicitInst || "piano");

        if (resolvedInst === "vocal") {
            return {
                left: true,
                right: true,
                leftCount: 0,
                rightCount: 0,
                hasBoth: true,
                canToggle: true
            };
        }

        const notes = (song && Array.isArray(song.notes)) ? song.notes : [];
        let leftCount = 0;
        let rightCount = 0;
        for (let i = 0; i < notes.length; i++) {
            const n = notes[i];
            if (!n) continue;
            const hand = NoteEvaluator.getNoteHand(n);
            if (hand === "left") leftCount++;
            else if (hand === "right") rightCount++;
        }

        if (leftCount === 0 && rightCount === 0) {
            return {
                left: true,
                right: true,
                leftCount: 0,
                rightCount: 0,
                hasBoth: false,
                canToggle: false
            };
        }

        const left = leftCount > 0;
        const right = rightCount > 0;
        const hasBoth = left && right;
        return {
            left,
            right,
            leftCount,
            rightCount,
            hasBoth,
            canToggle: hasBoth
        };
    }

    /**
     * Returns true when the loaded piece is a Ukulele song/arrangement.
     */
    isUkuleleSong() {
        return Boolean(this.song && this.song.instrument === "ukulele");
    }

    /**
     * Returns true when the loaded piece is a 6-string Acoustic Guitar song/arrangement.
     */
    isGuitarSong() {
        return Boolean(this.song && this.song.instrument === "guitar");
    }

    /**
     * Returns true for fretted plucked-string instruments (Ukulele or Acoustic Guitar).
     */
    isPluckedStringSong() {
        return this.isUkuleleSong() || this.isGuitarSong();
    }

    /**
     * Active multi-string strum arpeggio stagger tolerance in seconds
     * (0.125s for 6-string Guitar strums; 0.095s for 4-string Ukulele strums).
     */
    _getStrumStaggerToleranceSec() {
        return this.isGuitarSong() ? this.guitarStrumStaggerToleranceSec : this.strumStaggerToleranceSec;
    }

    /**
     * Returns true when the loaded piece is a Hindustani Classical Vocal song/lesson.
     */
    isVocalSong() {
        return Boolean(this.song && this.song.instrument === "vocal");
    }

    /**
     * Updates Vocal tonic, voice preset, intonation system ("just" | "12tet"), or optional difficulty tier.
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
        if (config.tier === "beginner" || config.tier === "intermediate" || config.tier === "conservatory" || config.tier === null) {
            this.vocalConfig.tier = config.tier;
        }
        return { ...this.vocalConfig };
    }

    _resetVocalTracking() {
        this.waitLockProgress = 0;
        this.vocalDriftState = { active: false, direction: 0, centsError: 0, sustainMs: 0 };
        this._waitLockSec = 0;
        this._waitLockNoteIndex = null;
        this._waitDropFrames = 0;
        this._offTargetSustainSec = 0;
        this._lastVocalFrameTime = null;
    }

    /**
     * Resolves tiered vocal cents tolerances from VOCAL_ACOUSTIC_RESEARCH.md §6.1:
     *   Beginner (L1-L3 / default):  ±30¢ Perfect, ±55¢ Good, ±38¢ Wait lock
     *   Intermediate (L4-L6):        ±22¢ Perfect, ±55¢ Good (45¢ tighter band, 55¢ ceiling), ±30¢ Wait lock
     *   Conservatory (L7-L9):        ±15¢ Perfect, ±35¢ Good, ±22¢ Wait lock
     */
    _resolveVocalTolerances(note = null) {
        let tier = this.vocalConfig.tier;
        if (!tier && this.song) {
            let levelNum = Number.isFinite(this.song.level) ? this.song.level : null;
            if (levelNum === null && typeof this.song.id === "string") {
                const m = this.song.id.match(/voc_(?:curr_)?l(\d+)/i);
                if (m) levelNum = Number(m[1]);
            }
            if (levelNum !== null) {
                if (levelNum >= 7) tier = "conservatory";
                else if (levelNum >= 4) tier = "intermediate";
                else tier = "beginner";
            } else {
                tier = "beginner";
            }
        }
        if (!tier) tier = "beginner";

        let perfectCents = 30;
        let goodCents = 55;
        let waitLockCents = 38;

        if (tier === "intermediate") {
            perfectCents = 22;
            goodCents = 48;
            waitLockCents = 30;
        } else if (tier === "conservatory") {
            perfectCents = 15;
            goodCents = 38;
            waitLockCents = 22;
        }

        // 12-TET Cushion Rule (§6.1): widen perfectCents by +5¢ on pure-3rd/6th/7th swaras when in 12-TET
        const tuning = (this.song && (this.song.tuning || this.song.intonation)) || this.vocalConfig.tuning || "just";
        if (tuning === "12tet" && note) {
            const saMidi = Number.isFinite(this.song?.saMidi) ? this.song.saMidi : this.vocalConfig.saMidi;
            const swaraIdx = Number.isInteger(note.swaraIndex)
                ? ((note.swaraIndex % 12) + 12) % 12
                : (((Math.round(note.pitch - saMidi)) % 12) + 12) % 12;
            if (VOCAL_12TET_CUSHION_SWARAS.has(swaraIdx)) {
                perfectCents += 5;
            }
        }

        return { tier, perfectCents, goodCents, waitLockCents };
    }

    /**
     * Computes the exact target frequency (Hz) for a vocal score note in Just Intonation or 12-TET.
     */
    _resolveVocalNoteTargetFreq(note) {
        if (!note) return 440.0;
        if (Number.isFinite(note.targetFreqHz) && note.targetFreqHz > 20) {
            return note.targetFreqHz;
        }
        if (Number.isFinite(note.targetFreq) && note.targetFreq > 20) {
            return note.targetFreq;
        }
        const saMidi = Number.isFinite(this.song?.saMidi) ? this.song.saMidi : this.vocalConfig.saMidi;
        const tuning = (this.song && (this.song.tuning || this.song.intonation)) || this.vocalConfig.tuning || "just";
        const swaraOffset = Number.isFinite(note.swaraOffset)
            ? Math.round(note.swaraOffset)
            : (Number.isFinite(note.pitch) ? Math.round(note.pitch) - saMidi : 0);

        if (tuning === "just") {
            const saHz = _midiTo12TetHz(saMidi);
            const saptak = Math.floor(swaraOffset / 12);
            const swaraIdx = ((swaraOffset % 12) + 12) % 12;
            const ratio = Number.isFinite(note.shrutiRatio) && note.shrutiRatio > 0
                ? note.shrutiRatio
                : (VOCAL_JUST_RATIOS[swaraIdx] || 1.0);
            return saHz * Math.pow(2, saptak) * ratio;
        }
        const midi = Number.isFinite(note.pitch) ? note.pitch : (saMidi + swaraOffset);
        return _midiTo12TetHz(midi);
    }

    /**
     * Returns true if `note` belongs to a multi-string Ukulele or Acoustic Guitar chord strum.
     * Explicit `playStyle === "arpeggio"` or `"melody"` notes ALWAYS return false so arpeggios
     * and single-note melodies are scored strictly per individual pluck without strum-stagger grace.
     */
    _isStrumNote(note) {
        if (!this.isPluckedStringSong() || !note) return false;
        if (note.playStyle === "strum") return true;
        if (note.playStyle === "arpeggio" || note.playStyle === "melody") return false;
        if (note.chordGroupId || note.isChordNote) return true;
        for (let i = 0; i < this.notes.length; i++) {
            const other = this.notes[i];
            if (
                other !== note &&
                other.playStyle !== "arpeggio" &&
                other.playStyle !== "melody" &&
                Math.abs(other.time - note.time) <= 0.055
            ) {
                return true;
            }
        }
        return false;
    }

    _isUkuleleStrumNote(note) {
        return this._isStrumNote(note);
    }

    /**
     * Finds simultaneous pending enabled-hand sibling notes sharing the exact same pitch
     * (e.g., High-G ukulele unison chords like F [2,0,1,0], double-string unisons on guitar,
     * or Combined Part 3 where a melody/arpeggio note aligns onto the exact same pitch/beat
     * as a simultaneous chord strum note).
     * Never auto-credits between two non-strum (pure arpeggio / solo melody) notes.
     */
    _findUnisonSiblings(matchedNote) {
        if (!this.isPluckedStringSong() || !matchedNote) return [];
        const matchedIsStrum = this._isStrumNote(matchedNote);
        const matchedHand = NoteEvaluator.getNoteHand(matchedNote);
        const siblings = [];
        for (let i = 0; i < this.notes.length; i++) {
            const sib = this.notes[i];
            if (
                sib === matchedNote ||
                sib.state !== "pending" ||
                sib.pitch !== matchedNote.pitch ||
                !this.isNoteHandEnabled(sib)
            ) {
                continue;
            }
            const sibIsStrum = this._isStrumNote(sib);
            const crossLane = NoteEvaluator.getNoteHand(sib) !== matchedHand;
            if (!matchedIsStrum && !sibIsStrum && !crossLane) continue;
            const sameGroup = Boolean((matchedIsStrum || sibIsStrum) && matchedNote.chordGroupId && sib.chordGroupId === matchedNote.chordGroupId);
            const simultaneous = Math.abs(sib.time - matchedNote.time) <= 0.055;
            if (sameGroup || simultaneous) {
                siblings.push(sib);
            }
        }
        return siblings;
    }

    _findUkuleleUnisonSiblings(matchedNote) {
        return this._findUnisonSiblings(matchedNote);
    }

    /**
     * Returns the earliest hit timestamp of an already-hit sibling string in the same strum cluster.
     * Strictly scoped to strum notes so arpeggio/melody plucks never leak strum-stagger windows.
     */
    _getStrumAnchorHitTime(cand) {
        if (!this.isPluckedStringSong() || !cand || !this._isStrumNote(cand)) return null;
        const candHand = NoteEvaluator.getNoteHand(cand);
        let earliestHit = null;
        for (let i = 0; i < this.notes.length; i++) {
            const n = this.notes[i];
            if (n === cand || n.state !== "correct" || typeof n.hitTime !== "number") continue;
            if (!this._isStrumNote(n)) continue;
            const sameGroup = Boolean(cand.chordGroupId && n.chordGroupId === cand.chordGroupId);
            const simultaneousSameHand = Math.abs(n.time - cand.time) <= 0.055 && NoteEvaluator.getNoteHand(n) === candHand;
            if (sameGroup || simultaneousSameHand) {
                if (earliestHit === null || n.hitTime < earliestHit) {
                    earliestHit = n.hitTime;
                }
            }
        }
        return earliestHit;
    }

    /**
     * Returns true if the hand assigned to `note` is currently toggled ON.
     * In Vocal mode, `activeHands` controls accompaniment layers (Tanpura/Tabla) and NEVER disables vocal scoring!
     */
    isNoteHandEnabled(note) {
        if (this.isVocalSong() || (note && note.lane === "vocal")) {
            return true;
        }
        const hand = NoteEvaluator.getNoteHand(note);
        return hand === "left" ? Boolean(this.activeHands.left) : Boolean(this.activeHands.right);
    }

    /**
     * Updates active hand toggles ({ left, right }).
     * When `currentTime` is supplied mid-song, any already-elapsed pending notes on newly enabled
     * hands are marked "skipped" so they never trigger retroactive MISSED penalties or Wait rewinds.
     */
    setActiveHands(hands = {}, currentTime = null) {
        if (hands.left !== undefined) {
            this.activeHands.left = Boolean(hands.left);
        }
        if (hands.right !== undefined) {
            this.activeHands.right = Boolean(hands.right);
        }

        if (!this.isVocalSong() && typeof currentTime === "number" && Array.isArray(this.notes)) {
            const pastCutoff = this.mode === "wait" ? 0.055 : this.offTimeWindowSec;
            this.notes.forEach((n) => {
                if (n.state === "pending" && currentTime - n.time > pastCutoff) {
                    n.state = "skipped";
                    n.status = "skipped";
                }
            });
        }

        this._refreshWaitTargets();
        return { ...this.activeHands };
    }

    getActiveHands() {
        return { ...this.activeHands };
    }

    _computeHandPitchBounds() {
        let maxLeft = -Infinity;
        let minRight = Infinity;
        for (const n of this.notes) {
            const hand = NoteEvaluator.getNoteHand(n);
            if (hand === "left" && n.pitch > maxLeft) maxLeft = n.pitch;
            if (hand === "right" && n.pitch < minRight) minRight = n.pitch;
        }
        this._maxLeftPitch = Number.isFinite(maxLeft) ? maxLeft : 59;
        this._minRightPitch = Number.isFinite(minRight) ? minRight : 60;
    }

    setMode(mode) {
        this.mode = mode; // "flow" or "wait"
        this._resetVocalTracking();
        this._refreshWaitTargets();
    }

    loadSong(song) {
        this.song = song;
        if (song && song.instrument === "vocal") {
            if (Number.isFinite(song.saMidi)) this.vocalConfig.saMidi = Math.round(song.saMidi);
            if (song.voiceType) this.vocalConfig.voiceType = song.voiceType;
            const t = song.tuning || song.intonation;
            if (t === "just" || t === "12tet") this.vocalConfig.tuning = t;
        }
        this.notes = song.notes.map((n, idx) => ({
            ...n,
            index: idx,
            state: "pending", // "pending" | "correct" | "wrong" | "skipped"
            status: "pending", // "pending" | "hit" | "missed" | "skipped"
            hitTime: null,
            hitQuality: null, // "perfect" | "good" | "early" | "late" | "missed" | null
            timingDeltaSec: null
        }));
        this.unhitNotes = [...this.notes];
        this._computeHandPitchBounds();
        this.score = 0;
        this.streak = 0;
        this.multiplier = 1;
        this.noteStats = { perfect: 0, good: 0, early: 0, late: 0, earlyLate: 0, wrong: 0, missed: 0 };
        this._resetVocalTracking();

        this._refreshWaitTargets();
    }

    reset() {
        if (this.song) {
            this.loadSong(this.song);
        }
    }

    _refreshWaitTargets() {
        const nextPending = this.notes.find((n) => n.state === "pending" && this.isNoteHandEnabled(n)) || null;
        this.currentWaitNote = nextPending;
        if (nextPending) {
            this.currentWaitChord = this.notes.filter(
                (n) =>
                    n.state === "pending" &&
                    this.isNoteHandEnabled(n) &&
                    Math.abs(n.time - nextPending.time) <= 0.055
            );
        } else {
            this.currentWaitChord = [];
        }

        if (this.onWaitTargetChange && this.mode === "wait") {
            this.onWaitTargetChange(this.currentWaitNote, this.currentWaitChord);
        }
    }

    /**
     * Returns true if `currentTime` is still in the pre-song count-in lead-in
     * (before the timing window of the earliest enabled-hand note in the score).
     */
    isInLeadIn(currentTime) {
        if (!this.notes || this.notes.length === 0) return false;
        let firstTime = Infinity;
        for (let i = 0; i < this.notes.length; i++) {
            if (!this.isNoteHandEnabled(this.notes[i])) continue;
            if (this.notes[i].time < firstTime) firstTime = this.notes[i].time;
        }
        if (!Number.isFinite(firstTime)) return false;
        return currentTime < firstTime - this.offTimeWindowSec;
    }

    /**
     * Returns true once all enabled-hand score notes have already been evaluated
     * (zero pending notes remain while waiting out the final sustain tail).
     */
    isPostSongTail() {
        if (!this.notes || this.notes.length === 0) return false;
        let hasEnabled = false;
        for (let i = 0; i < this.notes.length; i++) {
            const n = this.notes[i];
            if (!this.isNoteHandEnabled(n)) continue;
            hasEnabled = true;
            if (n.state === "pending") return false;
        }
        return hasEnabled;
    }

    /**
     * Returns expected MIDI pitches near `currentTime` for Score-Informed Harmonic Verification
     * (restricted strictly to currently enabled hands; in Vocal mode covers full sustained swara span).
     */
    getExpectedMidisAtTime(currentTime) {
        if (!this.notes || this.notes.length === 0) return null;
        const isVocal = this.isVocalSong();
        if (!isVocal && !this.activeHands.left && !this.activeHands.right) return null;

        if (this.mode === "wait") {
            const nextPending = this.notes.find((n) => n.state === "pending" && this.isNoteHandEnabled(n));
            if (!nextPending) return null;
            if (currentTime < nextPending.time - 0.32) return null;
            const chord = this.notes.filter(
                (n) =>
                    n.state === "pending" &&
                    this.isNoteHandEnabled(n) &&
                    Math.abs(n.time - nextPending.time) <= 0.055
            );
            return Array.from(new Set(chord.map((n) => n.pitch)));
        }

        if (isVocal) {
            const active = this.notes.filter((n) => {
                if (n.state !== "pending") return false;
                const dur = Math.max(0.14, Number.isFinite(n.duration) ? n.duration : 0.45);
                return currentTime >= n.time - 0.36 && currentTime <= n.time + dur + 0.14;
            });
            if (active.length === 0) return null;
            return Array.from(new Set(active.map((n) => n.pitch)));
        }

        // Flow Mode: look within outer timing acceptance window of playhead on enabled hands,
        // clustered to the single nearest pending beat (<= 55ms simultaneous chord tolerance)
        // so consecutive beats spaced <= offTimeWindowSec never pollute each other's acoustic priors
        // or falsely turn solo eighth-note melodies into chord-detection mode.
        const lookahead = Math.max(0.32, this.offTimeWindowSec);
        const nearby = this.notes.filter(
            (n) =>
                n.state === "pending" &&
                this.isNoteHandEnabled(n) &&
                Math.abs(currentTime - n.time) <= lookahead
        );
        if (nearby.length === 0) return null;

        let nearest = nearby[0];
        let bestDist = Math.abs(currentTime - nearest.time);
        for (let i = 1; i < nearby.length; i++) {
            const d = Math.abs(currentTime - nearby[i].time);
            if (d < bestDist - 1e-6 || (Math.abs(d - bestDist) <= 1e-6 && nearby[i].time < nearest.time)) {
                bestDist = d;
                nearest = nearby[i];
            }
        }
        const cluster = nearby.filter((n) => Math.abs(n.time - nearest.time) <= 0.055);
        return Array.from(new Set(cluster.map((n) => n.pitch)));
    }

    /**
     * Returns exact frequency / swara target metadata near `currentTime` for VocalPitchDetector priors.
     */
    getExpectedVocalTargetsAtTime(currentTime) {
        if (!this.isVocalSong() || !this.notes || this.notes.length === 0) return null;
        let targets = [];
        if (this.mode === "wait") {
            const nextPending = this.notes.find((n) => n.state === "pending");
            if (nextPending && currentTime >= nextPending.time - 0.32) {
                targets = [nextPending];
            }
        } else {
            targets = this.notes.filter((n) => {
                if (n.state !== "pending") return false;
                const dur = Math.max(0.14, Number.isFinite(n.duration) ? n.duration : 0.45);
                return currentTime >= n.time - 0.32 && currentTime <= n.time + dur + 0.14;
            });
        }
        if (targets.length === 0) return null;
        const primary = targets[0];
        return {
            expectedMidis: Array.from(new Set(targets.map((n) => n.pitch))),
            expectedTargetFreqs: targets.map((n) => this._resolveVocalNoteTargetFreq(n)),
            expectedTargetHz: this._resolveVocalNoteTargetFreq(primary),
            expectedSwaraIndex: Number.isInteger(primary.swaraIndex) ? primary.swaraIndex : null
        };
    }

    /**
     * Check if playback should pause for Wait Mode
     * @param {number} currentTime - Current song time in seconds
     * @returns {boolean} - True if engine should pause/freeze at target note/chord
     */
    shouldWaitAtTime(currentTime) {
        if (this.mode !== "wait") return false;

        // Mark disabled-hand notes that have scrolled past as "skipped"
        for (let i = 0; i < this.notes.length; i++) {
            const n = this.notes[i];
            if (n.state === "pending" && !this.isNoteHandEnabled(n) && currentTime - n.time > 0.055) {
                n.state = "skipped";
                n.status = "skipped";
            }
        }

        const nextPending = this.notes.find((n) => n.state === "pending" && this.isNoteHandEnabled(n));
        if (!nextPending) {
            this.currentWaitNote = null;
            this.currentWaitChord = [];
            return false;
        }

        this.currentWaitNote = nextPending;
        this.currentWaitChord = this.notes.filter(
            (n) =>
                n.state === "pending" &&
                this.isNoteHandEnabled(n) &&
                Math.abs(n.time - nextPending.time) <= 0.055
        );

        if (this.onWaitTargetChange) {
            this.onWaitTargetChange(this.currentWaitNote, this.currentWaitChord);
        }

        return currentTime >= nextPending.time;
    }

    /**
     * Backward-compatible single-note evaluation entry point
     */
    evaluatePlayedNote(playedMidi, currentTime, inputMeta = null) {
        const metaMap = inputMeta ? new Map([[playedMidi, inputMeta]]) : null;
        const res = this.evaluatePlayedNotes([playedMidi], currentTime, metaMap);
        return res && res.results && res.results.length > 0 ? res.results[0] : null;
    }

    /**
     * Checks whether a solo Ukulele or Acoustic Guitar pluck clearly came from a different physical
     * string than the target tab note (e.g., Ukulele Open G4 vs E-string Fret 3, or Guitar E2·f5
     * vs Open A2 [45], A2·f5 vs Open D3 [50], D3·f5 vs Open G3 [55], G3·f4 vs Open B3 [59],
     * B3·f5 vs Open E4 [64]).
     * Never rejects multi-note chords or uncalibrated low-confidence estimates.
     */
    _resolveInputMeta(playedMidi, inputMetaByMidi) {
        if (!inputMetaByMidi) return null;
        if (inputMetaByMidi instanceof Map) return inputMetaByMidi.get(playedMidi) || null;
        return inputMetaByMidi[playedMidi] || null;
    }

    _isStringPositionMismatch(match, playedMidi, playedCount, inputMetaByMidi) {
        if (!this.isPluckedStringSong() || !match || playedCount !== 1) return false;
        if (!Number.isInteger(match.string) || this._isStrumNote(match)) return false;
        const meta = this._resolveInputMeta(playedMidi, inputMetaByMidi);
        if (!meta) return false;

        if (meta.explicitPosition && Number.isInteger(meta.string)) {
            return meta.string !== match.string;
        }
        if (
            meta.stringCalibrated === true &&
            Number.isInteger(meta.detectedString) &&
            typeof meta.stringConfidence === "number" &&
            meta.stringConfidence >= 0.78
        ) {
            return meta.detectedString !== match.string;
        }
        return false;
    }

    /**
     * Polyphonic Multi-Note Evaluation: Evaluates an array of simultaneously detected MIDI pitches
     * @param {number[]} playedMidis - Array of MIDI note numbers detected on this onset/frame
     * @param {number} currentTime - Song timestamp in seconds
     * @param {Map|Object|null} inputMetaByMidi - Optional per-MIDI string/fret metadata
     * @returns {Object|null} - { results, hitMidis, wrongMidis, chordCompleted }
     */
    evaluatePlayedNotes(playedMidis, currentTime, inputMetaByMidi = null) {
        if (!this.notes || this.notes.length === 0 || !Array.isArray(playedMidis) || playedMidis.length === 0) {
            return null;
        }
        // When both hands are toggled off in Piano/Ukulele mode, suppress all note accuracy reporting.
        // In Vocal mode, activeHands controls Tanpura/Tabla accompaniment layers — vocal input stays active!
        if (!this.isVocalSong() && !this.activeHands.left && !this.activeHands.right) {
            return null;
        }

        const uniqueMidis = Array.from(new Set(playedMidis));
        if (this.mode === "wait") {
            const res = this.evaluateWaitModeMulti(uniqueMidis, currentTime, inputMetaByMidi);
            if (res && res.chordCompleted && this.isVocalSong()) {
                this._resetVocalTracking();
            }
            return res;
        }
        return this.evaluateFlowModeMulti(uniqueMidis, currentTime, inputMetaByMidi);
    }

    /**
     * Check if a pitch belongs to an already-hit sustained note still ringing across the playhead.
     * Anchors the lower bound to `Math.min(n.time, n.hitTime)` so early hits (hitTime < n.time - 0.08)
     * never get penalized as WRONG NOTE when a trailing chord onset arrives before `n.time - 0.08`.
     */
    _isSustainedPreviousHit(midi, currentTime) {
        return this.notes.some((n) => {
            if (n.state !== "correct" || n.pitch !== midi) return false;
            const hitAnchor = typeof n.hitTime === "number" ? Math.min(n.time, n.hitTime) : n.time;
            return (
                currentTime >= hitAnchor - 0.08 &&
                currentTime <= n.time + (n.duration || 0.45) + 0.35
            );
        });
    }

    /**
     * Prevents a trailing/duplicate onset of an already-hit note/beat `k` from prematurely stealing
     * an upcoming fast-repeated pending note `k+1` (e.g. eighth-note strums spaced <= offTimeWindowSec)
     * as an `EARLY` hit and triggering a domino cascade across the measure.
     */
    _isTrailingDuplicateOfPreviousHit(midi, currentTime, pendingMatch) {
        if (!pendingMatch || currentTime >= pendingMatch.time - this.perfectWindowSec) {
            return false;
        }
        const distToPending = pendingMatch.time - currentTime;
        for (let i = 0; i < this.notes.length; i++) {
            const n = this.notes[i];
            if (n.state !== "correct" || n.pitch !== midi || n.time >= pendingMatch.time) continue;
            const hitT = typeof n.hitTime === "number" ? n.hitTime : n.time;
            const sinceHit = currentTime - hitT;
            const distToPrev = Math.min(Math.abs(currentTime - hitT), Math.abs(currentTime - n.time));
            if (sinceHit >= -0.04 && sinceHit <= 0.22 && distToPrev < distToPending) {
                return true;
            }
        }
        return false;
    }

    /**
     * Checks whether an unmatched pitch belongs to a toggled-off hand (either matching a score note
     * on the disabled staff near `currentTime` or played clearly inside the disabled hand's register)
     * so the toggled-off hand never reports hits or wrong-note accuracy events.
     */
    _shouldIgnoreDisabledHandInput(midi, currentTime) {
        if (this.isVocalSong()) {
            return false;
        }
        if (!this.activeHands.left && !this.activeHands.right) {
            return true;
        }

        // 1. Exact pitch match against any score note belonging to a disabled hand near currentTime
        const matchesDisabledScoreNote = this.notes.some(
            (n) =>
                !this.isNoteHandEnabled(n) &&
                n.pitch === midi &&
                currentTime >= n.time - (this.offTimeWindowSec + 0.12) &&
                currentTime <= n.time + (n.duration || 0.45) + 0.35
        );
        if (matchesDisabledScoreNote) {
            return true;
        }

        // 2. Register guard when practicing a single hand individually (Piano only — Ukulele & Guitar melody & chords share overlapping registers)
        if (!this.isPluckedStringSong()) {
            if (this.activeHands.left && !this.activeHands.right) {
                const rightRegisterStart = Math.max(62, (this._maxLeftPitch ?? 59) + 5);
                if (midi >= rightRegisterStart) return true;
            } else if (this.activeHands.right && !this.activeHands.left) {
                const leftRegisterEnd = Math.min(57, (this._minRightPitch ?? 60) - 5);
                if (midi <= leftRegisterEnd) return true;
            }
        }

        return false;
    }

    /**
     * Polyphonic Wait Mode Evaluation:
     * Matches each detected pitch in `playedMidis` against the frozen chord/beat cluster
     * of currently enabled hands. Unfreezes playback once all enabled-hand notes in the beat are hit!
     */
    evaluateWaitModeMulti(playedMidis, currentTime, inputMetaByMidi = null) {
        const target =
            (this.currentWaitNote && this.isNoteHandEnabled(this.currentWaitNote) ? this.currentWaitNote : null) ||
            this.notes.find((n) => n.state === "pending" && this.isNoteHandEnabled(n));
        if (!target) return null;

        const targetTime = target.time;
        const simultaneousNotes = this.notes.filter(
            (n) => this.isNoteHandEnabled(n) && Math.abs(n.time - targetTime) <= 0.055
        );
        const results = [];
        const hitMidis = [];
        const wrongMidis = [];

        for (const playedMidi of playedMidis) {
            const pendingAtBeat = simultaneousNotes.filter((n) => n.state === "pending");
            let matchedNote = pendingAtBeat.find((n) => n.pitch === playedMidi);
            const inMeta = this._resolveInputMeta(playedMidi, inputMetaByMidi);
            let hadStringMismatch = false;
            if (matchedNote && this._isStringPositionMismatch(matchedNote, playedMidi, playedMidis.length, inputMetaByMidi)) {
                hadStringMismatch = true;
                matchedNote = null;
            }

            if (matchedNote) {
                const toCredit = [matchedNote];
                if (this.isPluckedStringSong()) {
                    const unisonSiblings = this._findUnisonSiblings(matchedNote);
                    for (let s = 0; s < unisonSiblings.length; s++) {
                        toCredit.push(unisonSiblings[s]);
                    }
                }

                for (let k = 0; k < toCredit.length; k++) {
                    const hitNote = toCredit[k];
                    hitNote.state = "correct";
                    hitNote.status = "hit";
                    hitNote.hitTime = currentTime;
                    hitNote.hitQuality = "perfect";
                    hitNote.timingDeltaSec = 0;

                    this.streak++;
                    this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                    this.score += 100 * this.multiplier;
                    this.noteStats.perfect++;

                    const itemRes = {
                        status: "PERFECT",
                        quality: "perfect",
                        judgment: "perfect",
                        color: FEEDBACK_COLORS.perfect.primary,
                        note: hitNote,
                        playedMidi,
                        timingDeltaSec: 0,
                        isCorrect: true
                    };
                    results.push(itemRes);
                    if (k === 0) hitMidis.push(playedMidi);

                    if (this.onHit) this.onHit(hitNote, "PERFECT", FEEDBACK_COLORS.perfect.primary, 0, "perfect");
                }
            } else {
                // Ignore if already hit at this chord beat, ringing from previous hit, or belonging to a disabled hand
                const alreadyHitAtBeat = simultaneousNotes.some((n) => n.state === "correct" && n.pitch === playedMidi);
                if (
                    !hadStringMismatch && (
                        alreadyHitAtBeat ||
                        this._isSustainedPreviousHit(playedMidi, currentTime) ||
                        this._shouldIgnoreDisabledHandInput(playedMidi, currentTime)
                    )
                ) {
                    continue;
                }

                const wrongString = inMeta && Number.isInteger(inMeta.string)
                    ? inMeta.string
                    : (inMeta && Number.isInteger(inMeta.detectedString) ? inMeta.detectedString : null);
                const wrongFret = inMeta && Number.isInteger(inMeta.fret)
                    ? inMeta.fret
                    : (inMeta && Number.isInteger(inMeta.detectedFret) ? inMeta.detectedFret : null);

                this.streak = 0;
                this.multiplier = 1;
                this.noteStats.wrong++;

                const itemRes = {
                    status: "WRONG NOTE",
                    quality: "wrong",
                    judgment: "wrong",
                    color: FEEDBACK_COLORS.wrong.primary,
                    playedMidi,
                    playedString: wrongString,
                    playedFret: wrongFret,
                    targetMidi: target.pitch,
                    isCorrect: false
                };
                results.push(itemRes);
                wrongMidis.push(playedMidi);

                if (this.onMiss) this.onMiss(playedMidi, "WRONG NOTE", FEEDBACK_COLORS.wrong.primary, null, { string: wrongString, fret: wrongFret });
            }
        }

        const remainingAtBeat = simultaneousNotes.filter((n) => n.state === "pending");
        const chordCompleted = remainingAtBeat.length === 0;

        if (chordCompleted) {
            // Mark any simultaneous disabled-hand notes at this beat as "skipped"
            this.notes.forEach((n) => {
                if (n.state === "pending" && !this.isNoteHandEnabled(n) && Math.abs(n.time - targetTime) <= 0.055) {
                    n.state = "skipped";
                    n.status = "skipped";
                }
            });
        }

        if (hitMidis.length > 0 || wrongMidis.length > 0) {
            if (this.onScoreUpdate) {
                this.onScoreUpdate(this.score, this.streak, this.multiplier);
            }
        }

        this._refreshWaitTargets();

        if (results.length === 0) return null;
        return {
            results,
            hitMidis,
            wrongMidis,
            chordCompleted
        };
    }

    /**
     * Polyphonic Flow Mode Evaluation:
     * Simultaneously scores played pitches against enabled-hand pending notes inside the timing window.
     */
    evaluateFlowModeMulti(playedMidis, currentTime, inputMetaByMidi = null) {
        const results = [];
        const hitMidis = [];
        const wrongMidis = [];
        const isPlucked = this.isPluckedStringSong();
        const strumStaggerSec = this._getStrumStaggerToleranceSec();
        const isVocal = this.isVocalSong();

        for (const playedMidi of playedMidis) {
            const inMeta = this._resolveInputMeta(playedMidi, inputMetaByMidi);
            const candidateNotes = this.notes.filter((n) => {
                if (n.state !== "pending") return false;
                if (!this.isNoteHandEnabled(n)) return false;
                const absDiff = Math.abs(currentTime - n.time);
                if (absDiff <= this.offTimeWindowSec) return true;

                // Vocal mode Swara Board click: allow matching any sustained swara currently crossing the playhead
                if (isVocal) {
                    const dur = Math.max(0.14, Number.isFinite(n.duration) ? n.duration : 0.45);
                    if (currentTime >= n.time - this.offTimeWindowSec && currentTime <= n.time + dur + 0.08) {
                        return true;
                    }
                }

                // Plucked-string strum stagger tolerance (95ms Ukulele / 125ms Acoustic Guitar)
                if (isPlucked && this._isStrumNote(n)) {
                    const anchorHit = this._getStrumAnchorHitTime(n);
                    if (
                        anchorHit !== null &&
                        Math.abs(currentTime - anchorHit) <= strumStaggerSec &&
                        absDiff <= this.offTimeWindowSec + strumStaggerSec
                    ) {
                        return true;
                    }
                    // Allow slight late strum-aggregation margin on trailing arpeggio strings
                    if (
                        anchorHit === null &&
                        currentTime >= n.time - this.offTimeWindowSec &&
                        currentTime <= n.time + this.offTimeWindowSec + 0.045
                    ) {
                        return true;
                    }
                }
                return false;
            });

            // Match closest pending note of this exact pitch
            let match = null;
            let bestAbsDiff = Infinity;
            let hadStringMismatch = false;
            for (const cand of candidateNotes) {
                if (cand.pitch === playedMidi) {
                    if (this._isStringPositionMismatch(cand, playedMidi, playedMidis.length, inputMetaByMidi)) {
                        hadStringMismatch = true;
                        continue;
                    }
                    const d = Math.abs(currentTime - cand.time);
                    if (d < bestAbsDiff) {
                        bestAbsDiff = d;
                        match = cand;
                    }
                }
            }

            if (match) {
                if (this._isTrailingDuplicateOfPreviousHit(playedMidi, currentTime, match)) {
                    continue;
                }
                const timeDiff = currentTime - match.time;
                let absDiff = Math.abs(timeDiff);
                if (isPlucked && this._isStrumNote(match)) {
                    const anchorHit = this._getStrumAnchorHitTime(match);
                    if (anchorHit !== null && Math.abs(currentTime - anchorHit) <= strumStaggerSec) {
                        absDiff = Math.min(absDiff, Math.abs(anchorHit - match.time));
                    }
                }

                // 3-tier hit grading: Perfect (<=140ms) | Good (140..280ms) | Early/Late (280..420ms)
                let quality = "perfect";
                let hitStatus = "PERFECT";
                let hitColor = FEEDBACK_COLORS.perfect.primary;
                let points = 100;

                if (absDiff <= this.perfectWindowSec) {
                    quality = "perfect";
                    hitStatus = "PERFECT";
                    hitColor = FEEDBACK_COLORS.perfect.primary;
                    points = 100;
                } else if (absDiff <= this.goodWindowSec) {
                    quality = "good";
                    hitStatus = "GOOD";
                    hitColor = FEEDBACK_COLORS.good.primary;
                    points = 75;
                } else {
                    quality = timeDiff < 0 ? "early" : "late";
                    hitStatus = timeDiff < 0 ? "EARLY" : "LATE";
                    hitColor = FEEDBACK_COLORS[quality].primary;
                    points = 50;
                }

                const toCredit = [match];
                if (isPlucked) {
                    const unisonSiblings = this._findUnisonSiblings(match);
                    for (let s = 0; s < unisonSiblings.length; s++) {
                        toCredit.push(unisonSiblings[s]);
                    }
                }

                for (let k = 0; k < toCredit.length; k++) {
                    const hitNote = toCredit[k];
                    hitNote.state = "correct";
                    hitNote.status = "hit";
                    hitNote.hitTime = currentTime;
                    hitNote.hitQuality = quality;
                    hitNote.timingDeltaSec = timeDiff;

                    if (quality === "perfect") {
                        this.noteStats.perfect++;
                    } else if (quality === "good") {
                        this.noteStats.good++;
                    } else {
                        if (quality === "early") this.noteStats.early++;
                        else this.noteStats.late++;
                        this.noteStats.earlyLate++;
                    }

                    this.streak++;
                    this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                    this.score += points * this.multiplier;

                    const itemRes = {
                        status: hitStatus,
                        quality,
                        judgment: quality,
                        color: hitColor,
                        note: hitNote,
                        playedMidi,
                        deltaMs: Math.round(timeDiff * 1000),
                        timingDeltaSec: timeDiff,
                        isCorrect: true
                    };
                    results.push(itemRes);
                    if (k === 0) hitMidis.push(playedMidi);

                    if (this.onHit) this.onHit(hitNote, hitStatus, hitColor, timeDiff, quality);
                }
            } else {
                // Ignore sustained notes from earlier hits, duplicate chord detections, or disabled-hand notes
                if (
                    !hadStringMismatch && (
                        this._isSustainedPreviousHit(playedMidi, currentTime) ||
                        this._shouldIgnoreDisabledHandInput(playedMidi, currentTime)
                    )
                ) {
                    continue;
                }

                const wrongString = inMeta && Number.isInteger(inMeta.string)
                    ? inMeta.string
                    : (inMeta && Number.isInteger(inMeta.detectedString) ? inMeta.detectedString : null);
                const wrongFret = inMeta && Number.isInteger(inMeta.fret)
                    ? inMeta.fret
                    : (inMeta && Number.isInteger(inMeta.detectedFret) ? inMeta.detectedFret : null);

                this.streak = 0;
                this.multiplier = 1;
                this.noteStats.wrong++;

                const itemRes = {
                    status: "WRONG NOTE",
                    quality: "wrong",
                    judgment: "wrong",
                    color: FEEDBACK_COLORS.wrong.primary,
                    playedMidi,
                    playedString: wrongString,
                    playedFret: wrongFret,
                    isCorrect: false
                };
                results.push(itemRes);
                wrongMidis.push(playedMidi);

                if (this.onMiss) this.onMiss(playedMidi, "WRONG NOTE", FEEDBACK_COLORS.wrong.primary, null, { string: wrongString, fret: wrongFret });
            }
        }

        if (hitMidis.length > 0 || wrongMidis.length > 0) {
            if (this.onScoreUpdate) {
                this.onScoreUpdate(this.score, this.streak, this.multiplier);
            }
        }

        if (results.length === 0) return null;
        return {
            results,
            hitMidis,
            wrongMidis,
            chordCompleted: hitMidis.length > 0
        };
    }

    /**
     * Finalizes any pending Vocal notes whose evaluation window has completed in Flow Mode.
     * Sustained swaras (>= 0.45s) are scored by hold coverage (>= 65% Perfect / >= 35% Good);
     * rapid taan notes (< 0.45s) finalize cleanly if not already credited via 2-frame dwell.
     */
    _finalizeElapsedVocalNotes(currentTime) {
        if (!this.isVocalSong() || this.mode === "wait" || !Array.isArray(this.notes)) {
            return [];
        }
        const finalized = [];
        for (let i = 0; i < this.notes.length; i++) {
            const note = this.notes[i];
            if (note.state !== "pending") continue;
            const dur = Math.max(0.14, Number.isFinite(note.duration) ? note.duration : 0.45);
            const isSustained = dur >= 0.45;
            const endCutoff = isSustained
                ? (note.time + dur + 0.08)
                : (note.time + Math.max(0.42, dur + 0.14));

            if (currentTime < endCutoff) continue;

            const tol = this._resolveVocalTolerances(note);
            const isMeend = note.ornament === "meend";

            if (isSustained) {
                const attackGrace = Math.min(0.12, 0.25 * dur);
                const releaseGrace = Math.min(0.08, 0.20 * dur);
                const coreStart = isMeend ? (note.time + 0.55 * dur) : (note.time + attackGrace);
                const coreEnd = Math.max(coreStart + 0.05, note.time + dur - releaseGrace);
                const expectedCoreSec = Math.max(0.08, coreEnd - coreStart);

                const totalCoreSec = Number(note._totalCoreSec) || 0;
                const inTuneSec = Number(note._inTuneSec) || 0;
                const perfectSec = Number(note._perfectSec) || 0;
                const denomSec = Math.max(expectedCoreSec, totalCoreSec);

                const holdRatio = denomSec > 1e-4
                    ? Math.min(1, inTuneSec / denomSec)
                    : 0;
                const perfectRatio = denomSec > 1e-4
                    ? Math.min(1, perfectSec / denomSec)
                    : 0;
                const medianAbsCents = _medianNumeric(note._absCentsSamples);

                const perfectHoldMin = isMeend ? 0.50 : 0.65;
                const goodHoldMin = isMeend ? 0.30 : 0.38;
                const earlyLateHoldMin = isMeend ? 0.18 : 0.22;

                const voicedWeight = Number(note._voicedWeightSum) || 0;
                const noteMid = note.time + dur * 0.5;
                const meanVoicedTime = voicedWeight > 1e-4
                    ? (Number(note._voicedTimeSum) || 0) / voicedWeight
                    : noteMid;
                const timingDelta = meanVoicedTime - noteMid;
                const shiftedSignificantly = voicedWeight > 1e-4 && Math.abs(timingDelta) >= Math.max(0.22, dur * 0.32);

                const totalVoicedSec = inTuneSec + (Number(note._earlyVoicedSec) || 0) + (Number(note._lateVoicedSec) || 0);
                const extendedRatio = denomSec > 1e-4 ? Math.min(1, totalVoicedSec / denomSec) : 0;

                if (
                    holdRatio >= perfectHoldMin &&
                    !shiftedSignificantly &&
                    (perfectRatio >= 0.45 || medianAbsCents <= tol.perfectCents || isMeend)
                ) {
                    note.state = "correct";
                    note.status = "hit";
                    note.hitTime = note.time + dur;
                    note.hitQuality = "perfect";
                    note.timingDeltaSec = timingDelta;
                    note._vocalCoverage = holdRatio;
                    this.streak++;
                    this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                    this.score += 100 * this.multiplier;
                    this.noteStats.perfect++;

                    const res = {
                        status: "PERFECT",
                        quality: "perfect",
                        judgment: "perfect",
                        color: FEEDBACK_COLORS.perfect.primary,
                        note,
                        playedMidi: note.pitch,
                        holdRatio,
                        timingDeltaSec: timingDelta,
                        medianAbsCents: Number.isFinite(medianAbsCents) ? Math.round(medianAbsCents * 10) / 10 : null,
                        isCorrect: true
                    };
                    finalized.push(res);
                    if (this.onHit) this.onHit(note, "PERFECT", FEEDBACK_COLORS.perfect.primary, timingDelta, "perfect");
                    if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);
                } else if (holdRatio >= goodHoldMin && !shiftedSignificantly) {
                    note.state = "correct";
                    note.status = "hit";
                    note.hitTime = note.time + dur;
                    note.hitQuality = "good";
                    note.timingDeltaSec = timingDelta;
                    note._vocalCoverage = holdRatio;
                    this.streak++;
                    this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                    this.score += 75 * this.multiplier;
                    this.noteStats.good++;

                    const res = {
                        status: "GOOD",
                        quality: "good",
                        judgment: "good",
                        color: FEEDBACK_COLORS.good.primary,
                        note,
                        playedMidi: note.pitch,
                        holdRatio,
                        timingDeltaSec: timingDelta,
                        medianAbsCents: Number.isFinite(medianAbsCents) ? Math.round(medianAbsCents * 10) / 10 : null,
                        isCorrect: true
                    };
                    finalized.push(res);
                    if (this.onHit) this.onHit(note, "GOOD", FEEDBACK_COLORS.good.primary, timingDelta, "good");
                    if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);
                } else if (holdRatio >= earlyLateHoldMin || extendedRatio >= earlyLateHoldMin) {
                    const quality = timingDelta < 0 ? "early" : "late";
                    const hitStatus = quality === "early" ? "EARLY" : "LATE";
                    const hitColor = FEEDBACK_COLORS[quality].primary;
                    note.state = "correct";
                    note.status = "hit";
                    note.hitTime = note.time + dur;
                    note.hitQuality = quality;
                    note.timingDeltaSec = timingDelta;
                    note._vocalCoverage = Math.max(holdRatio, extendedRatio);
                    this.streak++;
                    this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                    this.score += 50 * this.multiplier;
                    if (quality === "early") this.noteStats.early++;
                    else this.noteStats.late++;
                    this.noteStats.earlyLate++;

                    const res = {
                        status: hitStatus,
                        quality,
                        judgment: quality,
                        color: hitColor,
                        note,
                        playedMidi: note.pitch,
                        holdRatio: Math.max(holdRatio, extendedRatio),
                        timingDeltaSec: timingDelta,
                        medianAbsCents: Number.isFinite(medianAbsCents) ? Math.round(medianAbsCents * 10) / 10 : null,
                        isCorrect: true
                    };
                    finalized.push(res);
                    if (this.onHit) this.onHit(note, hitStatus, hitColor, timingDelta, quality);
                    if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);
                } else {
                    note.state = "wrong";
                    note.status = "missed";
                    note.hitQuality = "missed";
                    note._vocalCoverage = holdRatio;
                    this.streak = 0;
                    this.multiplier = 1;
                    this.noteStats.missed++;

                    const res = {
                        status: "MISSED",
                        quality: "missed",
                        judgment: "missed",
                        color: FEEDBACK_COLORS.missed.primary,
                        note,
                        playedMidi: note.pitch,
                        holdRatio,
                        isCorrect: false
                    };
                    finalized.push(res);
                    if (this.onMiss) this.onMiss(note.pitch, "MISSED", FEEDBACK_COLORS.missed.primary, note);
                    if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);
                }
            } else {
                // Fast taan note (< 0.45s) that didn't hit 2-frame dwell
                if ((note._fastDwellFrames || 0) >= 1 && (note._fastBestAbsCents ?? Infinity) <= tol.goodCents) {
                    const lastDelta = Number.isFinite(note._fastLastDelta) ? note._fastLastDelta : 0;
                    const isOffTime = Math.abs(lastDelta) > this.goodWindowSec;
                    const quality = isOffTime ? (lastDelta < 0 ? "early" : "late") : "good";
                    const hitStatus = isOffTime ? (lastDelta < 0 ? "EARLY" : "LATE") : "GOOD";
                    const hitColor = FEEDBACK_COLORS[quality].primary;
                    note.state = "correct";
                    note.status = "hit";
                    note.hitTime = note.time + dur;
                    note.hitQuality = quality;
                    note.timingDeltaSec = lastDelta;
                    this.streak++;
                    this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                    this.score += (isOffTime ? 50 : 75) * this.multiplier;
                    if (isOffTime) {
                        if (quality === "early") this.noteStats.early++;
                        else this.noteStats.late++;
                        this.noteStats.earlyLate++;
                    } else {
                        this.noteStats.good++;
                    }

                    const res = {
                        status: hitStatus,
                        quality,
                        judgment: quality,
                        color: hitColor,
                        note,
                        playedMidi: note.pitch,
                        timingDeltaSec: lastDelta,
                        isCorrect: true
                    };
                    finalized.push(res);
                    if (this.onHit) this.onHit(note, hitStatus, hitColor, lastDelta, quality);
                    if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);
                } else {
                    note.state = "wrong";
                    note.status = "missed";
                    note.hitQuality = "missed";
                    this.streak = 0;
                    this.multiplier = 1;
                    this.noteStats.missed++;

                    const res = {
                        status: "MISSED",
                        quality: "missed",
                        judgment: "missed",
                        color: FEEDBACK_COLORS.missed.primary,
                        note,
                        playedMidi: note.pitch,
                        isCorrect: false
                    };
                    finalized.push(res);
                    if (this.onMiss) this.onMiss(note.pitch, "MISSED", FEEDBACK_COLORS.missed.primary, note);
                    if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);
                }
            }
        }
        return finalized;
    }

    /**
     * Continuous Monophonic Vocal Frame Evaluator (Flow hold-coverage + Wait steady pitch-lock).
     * Never penalizes unvoiced consonants, breaths, pauses, or transient pitch glides.
     *
     * @param {Object} frame - Output from VocalPitchDetector.detect() or compatible continuous pitch object
     * @param {number} songTimeSec - Current song playhead time in seconds
     * @param {number|null} deltaSec - Frame step duration in seconds (defaults to measured delta or 1024/48000s)
     * @returns {Object} Evaluation summary including { mode, isVoiced, waitLockProgress, chordCompleted, results, drift }
     */
    evaluateVocalFrame(frame, songTimeSec, deltaSec = null) {
        if (!this.isVocalSong() || !Array.isArray(this.notes) || this.notes.length === 0) {
            return null;
        }

        const nowSec = Number.isFinite(songTimeSec) ? songTimeSec : 0;
        let dt;
        if (typeof deltaSec === "number" && Number.isFinite(deltaSec) && deltaSec > 0) {
            dt = Math.max(0.004, Math.min(0.25, deltaSec));
        } else if (this._lastVocalFrameTime !== null && nowSec > this._lastVocalFrameTime) {
            const diff = nowSec - this._lastVocalFrameTime;
            dt = (diff > 0.001 && diff <= 0.25) ? diff : (1024 / 48000);
        } else {
            dt = 1024 / 48000; // 21.333ms standard AudioWorklet hop
        }
        this._lastVocalFrameTime = nowSec;

        const rawCenterFreq = frame && (
            (Number.isFinite(frame.centerFreq) && frame.centerFreq > 20 ? frame.centerFreq : null) ??
            (Number.isFinite(frame.dominantFreq) && frame.dominantFreq > 20 ? frame.dominantFreq : null) ??
            (Number.isFinite(frame.f0Hz) && frame.f0Hz > 20 ? frame.f0Hz : null) ??
            (Number.isFinite(frame.frequency) && frame.frequency > 20 ? frame.frequency : null) ??
            (Number.isFinite(frame.centerMidi) ? _midiTo12TetHz(frame.centerMidi) : null) ??
            (Number.isFinite(frame.midiFloat) ? _midiTo12TetHz(frame.midiFloat) : null) ??
            (Number.isFinite(frame.rawMidi) ? _midiTo12TetHz(frame.rawMidi) : null)
        );
        const rawInstantFreq = frame && (
            (Number.isFinite(frame.instantFreq) && frame.instantFreq > 20 ? frame.instantFreq : null) ??
            (Number.isFinite(frame.rawFreq) && frame.rawFreq > 20 ? frame.rawFreq : null) ??
            (Number.isFinite(frame.rawF0Hz) && frame.rawF0Hz > 20 ? frame.rawF0Hz : null) ??
            (Number.isFinite(frame.frequency) && frame.frequency > 20 ? frame.frequency : null) ??
            (Number.isFinite(frame.f0Hz) && frame.f0Hz > 20 ? frame.f0Hz : null) ??
            (Number.isFinite(frame.rawMidi) ? _midiTo12TetHz(frame.rawMidi) : null) ??
            rawCenterFreq
        );

        const explicitVoiced = frame && frame.isVoiced !== undefined ? Boolean(frame.isVoiced) : null;
        const isSilenced = !frame || Boolean(frame.silence) || Boolean(frame.unpitched);
        const hasValidFreq = Number.isFinite(rawCenterFreq) && rawCenterFreq > 20;
        const isVoiced = !isSilenced && hasValidFreq && (explicitVoiced !== null ? explicitVoiced : true);

        const rawMidiFloat = Number.isFinite(frame?.rawMidi)
            ? frame.rawMidi
            : (Number.isFinite(frame?.midiFloat)
                ? frame.midiFloat
                : (Number.isFinite(rawInstantFreq) && rawInstantFreq > 20
                    ? 69 + 12 * Math.log2(rawInstantFreq / 440.0)
                    : null));

        // ===================== WAIT MODE: Steady Pitch-Lock Dwell =====================
        if (this.mode === "wait") {
            const target = (this.currentWaitNote && this.currentWaitNote.state === "pending" ? this.currentWaitNote : null)
                || this.notes.find((n) => n.state === "pending")
                || null;

            if (!target || nowSec < target.time - 0.16) {
                this._waitLockSec = 0;
                this._waitDropFrames = 0;
                this.waitLockProgress = 0;
                this._offTargetSustainSec = 0;
                this.vocalDriftState = { active: false, direction: 0, centsError: 0, sustainMs: 0 };
                return {
                    mode: "wait",
                    isVoiced,
                    locked: false,
                    chordCompleted: false,
                    waitLockProgress: 0,
                    results: [],
                    drift: { ...this.vocalDriftState }
                };
            }

            if (this._waitLockNoteIndex !== target.index) {
                this._waitLockNoteIndex = target.index;
                this._waitLockSec = 0;
                this._waitDropFrames = 0;
                this.waitLockProgress = 0;
            }

            const dur = Math.max(0.14, Number.isFinite(target.duration) ? target.duration : 0.45);
            const requiredHoldSec = dur >= 0.45 ? 0.180 : 0.085;
            const tol = this._resolveVocalTolerances(target);
            const targetFreq = this._resolveVocalNoteTargetFreq(target);
            let lockCents = tol.waitLockCents;
            if (target.ornament === "andolan") lockCents += 18;
            else if (target.ornament === "gamak") lockCents += 32;

            if (!isVoiced) {
                // Zero wrong-note penalty on breaths/pauses; tolerate 1 dropped frame without resetting progress
                this._waitDropFrames++;
                this._offTargetSustainSec = 0;
                this.vocalDriftState = { active: false, direction: 0, centsError: 0, sustainMs: 0 };
                if (this._waitDropFrames > 1) {
                    this._waitLockSec = Math.max(0, this._waitLockSec - dt * 1.6);
                    this.waitLockProgress = Math.max(0, Math.min(1, this._waitLockSec / requiredHoldSec));
                    target._vocalProgress = this.waitLockProgress;
                }
                return {
                    mode: "wait",
                    isVoiced: false,
                    locked: false,
                    chordCompleted: false,
                    waitLockProgress: this.waitLockProgress,
                    results: [],
                    drift: { ...this.vocalDriftState }
                };
            }

            const evalFreq = dur < 0.45 ? (rawInstantFreq || rawCenterFreq) : rawCenterFreq;
            const centsError = 1200 * Math.log2(evalFreq / targetFreq);
            const absCents = Math.abs(centsError);

            if (absCents <= lockCents) {
                this._waitDropFrames = 0;
                this._offTargetSustainSec = 0;
                this.vocalDriftState = { active: false, direction: 0, centsError, sustainMs: 0 };
                this._waitLockSec += dt;
                this.waitLockProgress = Math.min(1, this._waitLockSec / requiredHoldSec);
                target._vocalProgress = this.waitLockProgress;

                if (this._waitLockSec >= requiredHoldSec - 1e-6) {
                    target.state = "correct";
                    target.status = "hit";
                    target.hitTime = nowSec;
                    target.hitQuality = "perfect";
                    target.timingDeltaSec = 0;
                    target._vocalCoverage = 1;
                    target._vocalProgress = 1;

                    this.streak++;
                    this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                    this.score += 100 * this.multiplier;
                    this.noteStats.perfect++;

                    const itemRes = {
                        status: "PERFECT",
                        quality: "perfect",
                        judgment: "perfect",
                        color: FEEDBACK_COLORS.perfect.primary,
                        note: target,
                        playedMidi: target.pitch,
                        centsError: Math.round(centsError * 10) / 10,
                        isCorrect: true
                    };

                    if (this.onHit) this.onHit(target, "PERFECT", FEEDBACK_COLORS.perfect.primary, 0, "perfect");
                    if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);

                    this._waitLockSec = 0;
                    this._waitDropFrames = 0;
                    this._waitLockNoteIndex = null;
                    this.waitLockProgress = 0;
                    this._refreshWaitTargets();

                    return {
                        mode: "wait",
                        isVoiced: true,
                        locked: true,
                        chordCompleted: true,
                        waitLockProgress: 1,
                        centsError: Math.round(centsError * 10) / 10,
                        hitMidis: [target.pitch],
                        wrongMidis: [],
                        results: [itemRes],
                        drift: { active: false, direction: 0, centsError: 0, sustainMs: 0 }
                    };
                }

                return {
                    mode: "wait",
                    isVoiced: true,
                    locked: false,
                    chordCompleted: false,
                    waitLockProgress: this.waitLockProgress,
                    centsError: Math.round(centsError * 10) / 10,
                    results: [],
                    drift: { ...this.vocalDriftState }
                };
            }

            // Voiced pitch searching/gliding away from target: NEVER emit WRONG NOTE, smoothly guide via calm drift
            this._waitDropFrames++;
            if (this._waitDropFrames > 1) {
                this._waitLockSec = Math.max(0, this._waitLockSec - dt * 1.4);
                this.waitLockProgress = Math.max(0, Math.min(1, this._waitLockSec / requiredHoldSec));
                target._vocalProgress = this.waitLockProgress;
            }
            this._offTargetSustainSec += dt;
            if (this._offTargetSustainSec >= 0.22) {
                this.vocalDriftState = {
                    active: true,
                    direction: centsError > 0 ? 1 : -1,
                    centsError: Math.round(centsError * 10) / 10,
                    sustainMs: Math.round(this._offTargetSustainSec * 1000)
                };
            }
            return {
                mode: "wait",
                isVoiced: true,
                locked: false,
                chordCompleted: false,
                waitLockProgress: this.waitLockProgress,
                centsError: Math.round(centsError * 10) / 10,
                results: [],
                drift: { ...this.vocalDriftState }
            };
        }

        // ===================== FLOW MODE: Hold-Coverage & Fast Taan Dwell =====================
        const results = [];
        const hitMidis = [];
        let activeNote = null;
        let activeCentsError = null;
        let matchedInTuneThisFrame = false;
        let insideCoreForOffTarget = false;

        for (let i = 0; i < this.notes.length; i++) {
            const note = this.notes[i];
            if (note.state !== "pending") continue;

            const dur = Math.max(0.14, Number.isFinite(note.duration) ? note.duration : 0.45);
            const isSustained = dur >= 0.45;
            const winStart = note.time - 0.32;
            const winEnd = isSustained
                ? (note.time + dur + 0.08)
                : (note.time + Math.max(0.42, dur + 0.14));

            if (nowSec < winStart || nowSec > winEnd) continue;

            const tol = this._resolveVocalTolerances(note);
            const targetFreq = this._resolveVocalNoteTargetFreq(note);
            const isMeend = note.ornament === "meend";
            const isAndolan = note.ornament === "andolan";
            const isGamak = note.ornament === "gamak";

            let effPerfectCents = tol.perfectCents;
            let effGoodCents = tol.goodCents;
            if (isAndolan) {
                effGoodCents += 35;
                effPerfectCents += 10;
            } else if (isGamak) {
                effGoodCents += 80;
                effPerfectCents += 10;
            }

            if (isSustained) {
                const attackGrace = Math.min(0.12, 0.25 * dur);
                const releaseGrace = Math.min(0.08, 0.20 * dur);
                const coreStart = isMeend ? (note.time + 0.55 * dur) : (note.time + attackGrace);
                const coreEnd = Math.max(coreStart + 0.05, note.time + dur - releaseGrace);
                const expectedCoreSec = Math.max(0.08, coreEnd - coreStart);

                if (note._totalCoreSec === undefined) {
                    note._totalCoreSec = 0;
                    note._inTuneSec = 0;
                    note._perfectSec = 0;
                    note._earlyVoicedSec = 0;
                    note._lateVoicedSec = 0;
                    note._voicedTimeSum = 0;
                    note._voicedWeightSum = 0;
                    note._totalCoreFrames = 0;
                    note._inTuneFrames = 0;
                    note._perfectFrames = 0;
                    note._absCentsSamples = [];
                    note._liveLit = false;
                    note._vocalCoverage = 0;
                }

                const insideCore = nowSec >= coreStart && nowSec <= coreEnd;
                const inEarlyEntry = nowSec >= winStart && nowSec < coreStart;
                const inLateTail = nowSec > coreEnd && nowSec <= winEnd;
                const inMeendGlideHalf = isMeend && nowSec >= note.time && nowSec < coreStart;

                if (insideCore) {
                    note._totalCoreSec += dt;
                    note._totalCoreFrames++;
                }

                if (isVoiced) {
                    const centsError = 1200 * Math.log2(rawCenterFreq / targetFreq);
                    const absCents = Math.abs(centsError);

                    // Check meend glide corridor during first 55% of a meend note
                    let inGlideCorridor = false;
                    if (inMeendGlideHalf && Number.isFinite(rawMidiFloat)) {
                        const prevNote = i > 0 ? this.notes[i - 1] : null;
                        const saMidi = Number.isFinite(this.song?.saMidi) ? this.song.saMidi : this.vocalConfig.saMidi;
                        const fromOff = Number.isFinite(note.glideFromOffset)
                            ? note.glideFromOffset
                            : (Number.isFinite(note.meendFromOffset) ? note.meendFromOffset : null);
                        const startMidi = fromOff !== null
                            ? (saMidi + fromOff)
                            : (prevNote && Number.isFinite(prevNote.pitch) ? prevNote.pitch : note.pitch);
                        const u = Math.max(0, Math.min(1, (nowSec - note.time) / Math.max(0.05, 0.55 * dur)));
                        const corridorMidi = startMidi + (note.pitch - startMidi) * u;
                        const minSpan = Math.min(startMidi, note.pitch) - 0.85;
                        const maxSpan = Math.max(startMidi, note.pitch) + 0.85;
                        if (Math.abs(rawMidiFloat - corridorMidi) <= 1.2 || (rawMidiFloat >= minSpan && rawMidiFloat <= maxSpan)) {
                            inGlideCorridor = true;
                        }
                    }

                    if (!activeNote || Math.abs(nowSec - (note.time + dur * 0.5)) < Math.abs(nowSec - (activeNote.time + (activeNote.duration || 0.45) * 0.5))) {
                        activeNote = note;
                        activeCentsError = centsError;
                    }

                    if (absCents <= effGoodCents) {
                        matchedInTuneThisFrame = true;
                        note._voicedTimeSum += nowSec * dt;
                        note._voicedWeightSum += dt;
                        if (insideCore) {
                            note._inTuneSec += dt;
                            note._inTuneFrames++;
                            if (absCents <= effPerfectCents) {
                                note._perfectSec += dt;
                                note._perfectFrames++;
                            }
                            if (note._absCentsSamples.length < 256) {
                                note._absCentsSamples.push(absCents);
                            }
                        } else if (inEarlyEntry && !isMeend) {
                            if (nowSec >= note.time - 0.16) {
                                // Gentle early-entry credit right before beat onset
                                const maxEarlyBonus = Math.min(0.06, attackGrace * 0.6);
                                note._earlyCreditSec = Math.min(maxEarlyBonus, (note._earlyCreditSec || 0) + dt * 0.5);
                                note._inTuneSec = Math.min(expectedCoreSec, note._inTuneSec + dt * 0.5);
                                if (absCents <= effPerfectCents) {
                                    note._perfectSec = Math.min(expectedCoreSec, note._perfectSec + dt * 0.5);
                                }
                            } else {
                                note._earlyVoicedSec += dt;
                            }
                        } else if (inLateTail) {
                            note._lateVoicedSec += dt;
                        }
                    } else if (inGlideCorridor) {
                        matchedInTuneThisFrame = true;
                    } else if (insideCore) {
                        insideCoreForOffTarget = true;
                    }
                }

                const denomSec = Math.max(expectedCoreSec, note._totalCoreSec);
                note._vocalCoverage = denomSec > 1e-4 ? Math.min(1, note._inTuneSec / denomSec) : 0;
                const expectedCoreFrames = Math.max(5, Math.ceil(0.55 * (expectedCoreSec / (1024 / 48000))));
                if (!note._liveLit && (note._inTuneSec >= 0.55 * expectedCoreSec || note._inTuneFrames >= expectedCoreFrames)) {
                    note._liveLit = true;
                }
            } else {
                // Fast taan note (< 0.45s): 2-frame dwell using low-lag instantaneous frequency
                if (isVoiced) {
                    const evalFreq = rawInstantFreq || rawCenterFreq;
                    const centsError = 1200 * Math.log2(evalFreq / targetFreq);
                    const absCents = Math.abs(centsError);

                    if (!activeNote) {
                        activeNote = note;
                        activeCentsError = centsError;
                    }

                    if (absCents <= effGoodCents) {
                        matchedInTuneThisFrame = true;
                        const timeDiff = nowSec - note.time;
                        note._fastDwellFrames = (note._fastDwellFrames || 0) + 1;
                        note._fastDwellSec = (note._fastDwellSec || 0) + dt;
                        note._fastBestAbsCents = Math.min(note._fastBestAbsCents ?? Infinity, absCents);
                        note._fastLastDelta = timeDiff;

                        if (note._fastDwellFrames >= 2 || note._fastDwellSec >= 0.038) {
                            const absTimeDiff = Math.abs(timeDiff);
                            let quality;
                            let hitStatus;
                            let pts;
                            if (absTimeDiff <= this.perfectWindowSec && note._fastBestAbsCents <= effPerfectCents) {
                                quality = "perfect";
                                hitStatus = "PERFECT";
                                pts = 100;
                            } else if (absTimeDiff <= this.goodWindowSec) {
                                quality = "good";
                                hitStatus = "GOOD";
                                pts = 75;
                            } else {
                                quality = timeDiff < 0 ? "early" : "late";
                                hitStatus = timeDiff < 0 ? "EARLY" : "LATE";
                                pts = 50;
                            }
                            const hitColor = FEEDBACK_COLORS[quality].primary;

                            note.state = "correct";
                            note.status = "hit";
                            note.hitTime = nowSec;
                            note.hitQuality = quality;
                            note.timingDeltaSec = timeDiff;
                            note._vocalCoverage = 1;
                            note._liveLit = true;

                            if (quality === "perfect") this.noteStats.perfect++;
                            else if (quality === "good") this.noteStats.good++;
                            else {
                                if (quality === "early") this.noteStats.early++;
                                else this.noteStats.late++;
                                this.noteStats.earlyLate++;
                            }

                            this.streak++;
                            this.multiplier = Math.min(4, Math.floor(this.streak / 4) + 1);
                            this.score += pts * this.multiplier;

                            const itemRes = {
                                status: hitStatus,
                                quality,
                                judgment: quality,
                                color: hitColor,
                                note,
                                playedMidi: note.pitch,
                                deltaMs: Math.round(timeDiff * 1000),
                                timingDeltaSec: timeDiff,
                                centsError: Math.round(centsError * 10) / 10,
                                isCorrect: true
                            };
                            results.push(itemRes);
                            hitMidis.push(note.pitch);

                            if (this.onHit) this.onHit(note, hitStatus, hitColor, timeDiff, quality);
                            if (this.onScoreUpdate) this.onScoreUpdate(this.score, this.streak, this.multiplier);
                        }
                    } else {
                        note._fastDwellFrames = 0;
                        note._fastDwellSec = 0;
                    }
                } else {
                    note._fastDwellFrames = 0;
                    note._fastDwellSec = 0;
                }
            }
        }

        // Calm non-punitive pitch-drift indicator (appears only after >= 220ms continuous off-target singing inside core)
        if (isVoiced && insideCoreForOffTarget && !matchedInTuneThisFrame && activeCentsError !== null) {
            this._offTargetSustainSec += dt;
            if (this._offTargetSustainSec >= 0.22) {
                this.vocalDriftState = {
                    active: true,
                    direction: activeCentsError > 0 ? 1 : -1,
                    centsError: Math.round(activeCentsError * 10) / 10,
                    sustainMs: Math.round(this._offTargetSustainSec * 1000)
                };
            }
        } else {
            this._offTargetSustainSec = 0;
            this.vocalDriftState = { active: false, direction: 0, centsError: 0, sustainMs: 0 };
        }

        const finalized = this._finalizeElapsedVocalNotes(nowSec);
        for (let i = 0; i < finalized.length; i++) {
            results.push(finalized[i]);
            if (finalized[i].isCorrect) {
                hitMidis.push(finalized[i].playedMidi);
            }
        }

        return {
            mode: "flow",
            isVoiced,
            locked: false,
            chordCompleted: false,
            waitLockProgress: 0,
            activeNote,
            centsError: activeCentsError !== null ? Math.round(activeCentsError * 10) / 10 : null,
            hitMidis,
            wrongMidis: [],
            results,
            drift: { ...this.vocalDriftState }
        };
    }

    /**
     * Check for notes that passed playhead without being hit (Flow Mode only).
     * Notes on a toggled-off hand silently transition to "skipped" without reporting accuracy.
     */
    checkMissedNotes(currentTime) {
        if (this.mode === "wait") return;

        // Vocal mode finalizes sustained & rapid notes cleanly at the end of their duration windows
        if (this.isVocalSong()) {
            this._finalizeElapsedVocalNotes(currentTime);
            return;
        }

        const isPlucked = this.isPluckedStringSong();
        const strumStaggerSec = this._getStrumStaggerToleranceSec();

        this.notes.forEach((note) => {
            if (note.state === "pending") {
                const missWindow = (isPlucked && this._isStrumNote(note))
                    ? (this.offTimeWindowSec + strumStaggerSec)
                    : this.offTimeWindowSec;
                if (currentTime - note.time > missWindow) {
                    if (!this.isNoteHandEnabled(note)) {
                        note.state = "skipped";
                        note.status = "skipped";
                        return;
                    }

                    note.state = "wrong";
                    note.status = "missed";
                    note.hitQuality = "missed";
                    this.streak = 0;
                    this.multiplier = 1;
                    this.noteStats.missed++;

                    if (this.onMiss) {
                        this.onMiss(note.pitch, "MISSED", FEEDBACK_COLORS.missed.primary, note);
                    }
                    if (this.onScoreUpdate) {
                        this.onScoreUpdate(this.score, this.streak, this.multiplier);
                    }
                }
            }
        });
    }
}
