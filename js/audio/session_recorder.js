/**
 * Automatic Last-Session Audio & Telemetry Recorder
 * =================================================
 * Captures gapless mono 16-bit PCM WAV microphone audio plus synchronized
 * detector-onset and evaluator hit/wrong/missed telemetry during live Studio
 * playthroughs (Piano, Ukulele, Guitar & Vocal).
 *
 * Persistence policy:
 * - Only saves when a lesson part or song finishes completely (`onSongComplete`)
 *   and microphone audio was captured (`totalSamples > 0`).
 * - Overwrites only the previous recording for that exact `(instrument, sessionId)`
 *   so disk usage stays bounded to the last fully played session per lesson/song.
 * - Incomplete, restarted, or discarded attempts never overwrite saved sessions.
 *
 * Headless-safe for macOS JavaScriptCore (`jsc -m`) and browser runtimes.
 */

const MAX_RECORDING_SEC = 420; // 7-minute safety cap
const MAX_TELEMETRY_EVENTS = 4000;
const CLOCK_ANCHOR_INTERVAL_SEC = 1.0;

function _nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();
}

function _round4(v) {
    return Number.isFinite(v) ? Math.round(v * 10000) / 10000 : 0;
}

function _normalizeLatencyMeta(raw) {
    if (!raw || typeof raw !== "object") {
        return {
            enabled: false,
            presetId: "speakers_wired",
            audioVisualOffsetMs: 0,
            micRoundTripMs: 0,
            dspLatencyMs: 0,
            inputDeviceLabel: null,
            outputRouteKey: "default"
        };
    }
    const clampMs = (v, max) => {
        const n = Number(v);
        if (!Number.isFinite(n)) return 0;
        return Math.round(Math.max(0, Math.min(max, n)) * 10) / 10;
    };
    const rawRt = raw.micRoundTripMs !== undefined ? raw.micRoundTripMs : raw.roundTripHwMs;
    return {
        enabled: Boolean(raw.enabled),
        presetId: (typeof raw.presetId === "string" && raw.presetId.trim()) ? raw.presetId.trim() : "speakers_wired",
        audioVisualOffsetMs: clampMs(raw.audioVisualOffsetMs ?? 0, 450),
        micRoundTripMs: clampMs(rawRt ?? 0, 600),
        dspLatencyMs: clampMs(raw.dspLatencyMs ?? 0, 120),
        inputDeviceLabel: (typeof raw.inputDeviceLabel === "string" && raw.inputDeviceLabel.trim())
            ? raw.inputDeviceLabel.trim()
            : null,
        outputRouteKey: (typeof raw.outputRouteKey === "string" && raw.outputRouteKey.trim())
            ? raw.outputRouteKey.trim()
            : "default"
    };
}

export function sanitizeSessionId(rawId) {
    const cleaned = String(rawId || "session")
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 96);
    return cleaned || "session";
}

/**
 * Pure-JS 16-bit signed PCM Mono WAV encoder operating directly on Float32Array chunks.
 * Works identically in browser and headless `jsc` (no DOM/Blob dependency).
 */
export function encodeChunksToWav16Buffer(chunks, totalSamples, sampleRate) {
    const safeRate = Math.max(8000, Math.round(Number(sampleRate) || 48000));
    const safeSamples = Math.max(0, Math.floor(Number(totalSamples) || 0));
    const dataBytes = safeSamples * 2;
    const buffer = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buffer);

    const writeStr = (pos, str) => {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(pos + i, str.charCodeAt(i));
        }
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, "WAVE");

    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);           // PCM header size
    view.setUint16(20, 1, true);            // AudioFormat = 1 (PCM)
    view.setUint16(22, 1, true);            // NumChannels = 1 (Mono)
    view.setUint32(24, safeRate, true);     // SampleRate
    view.setUint32(28, safeRate * 2, true); // ByteRate
    view.setUint16(32, 2, true);            // BlockAlign
    view.setUint16(34, 16, true);           // BitsPerSample

    writeStr(36, "data");
    view.setUint32(40, dataBytes, true);

    let outOffset = 44;
    let written = 0;
    for (let c = 0; c < chunks.length && written < safeSamples; c++) {
        const chunk = chunks[c];
        if (!chunk || chunk.length === 0) continue;
        const limit = Math.min(chunk.length, safeSamples - written);
        for (let i = 0; i < limit; i++) {
            let s = chunk[i];
            if (s > 1) s = 1;
            else if (s < -1) s = -1;
            const int16 = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7FFF);
            view.setInt16(outOffset, int16, true);
            outOffset += 2;
        }
        written += limit;
    }

    return buffer;
}

export class PracticeSessionRecorder {
    constructor(options = {}) {
        this.enabled = options.enabled !== undefined ? Boolean(options.enabled) : true;
        this.maxDurationSec = typeof options.maxDurationSec === "number"
            ? Math.max(30, options.maxDurationSec)
            : MAX_RECORDING_SEC;
        this.apiBase = typeof options.apiBase === "string" ? options.apiBase : "";
        this.onSaved = options.onSaved || null;
        this.onError = options.onError || null;

        this.reset();
    }

    reset() {
        this.isRecording = false;
        this.sessionContext = null;
        this.sampleRate = 48000;
        this.usingWorklet = true;
        this.chunks = [];
        this.totalSamples = 0;
        this.peakAmp = 0;
        this.sumSq = 0;
        this.clippedSamples = 0;
        this.segmentFirstFrame = true;
        this.lastFrameWallMs = 0;
        this.startedWallMs = 0;
        this.startedAtIso = null;
        this.wasSeeked = false;
        this.truncatedByCap = false;

        this.clockAnchors = [];
        this.lastAnchorAudioSec = -999;
        this.detectorOnsets = [];
        this.evaluatorEvents = [];
    }

    /**
     * Binds a new piece/lesson session and clears any prior uncompleted capture buffer.
     */
    beginSession(context = {}) {
        this.reset();
        const instrument = context.instrument === "ukulele"
            ? "ukulele"
            : (context.instrument === "guitar"
                ? "guitar"
                : (context.instrument === "vocal" ? "vocal" : "piano"));
        const sessionType = context.sessionType === "lesson_part" ? "lesson_part" : "song";
        const rawId = context.sessionId || context.partId || context.songId || "unknown_piece";
        const sessionId = sanitizeSessionId(rawId);

        this.sessionContext = {
            instrument,
            sessionType,
            sessionId,
            rawSessionId: String(rawId),
            partId: context.partId || null,
            songId: context.songId || null,
            lessonTitle: context.lessonTitle || null,
            pieceTitle: context.pieceTitle || "Untitled Piece",
            artist: context.artist || null,
            level: context.level ?? null,
            partNumber: context.partNumber ?? null,
            bpm: context.bpm || 100,
            timeSignature: Array.isArray(context.timeSignature) ? [...context.timeSignature] : [4, 4],
            keySignature: context.keySignature || null,
            vocalConfig: context.vocalConfig ? { ...context.vocalConfig } : null,
            latency: context.latency ? _normalizeLatencyMeta(context.latency) : null
        };
    }

    /**
     * Starts or resumes audio & telemetry capture (e.g. when `GameEngine.play()` runs).
     */
    startOrResume(songTimeSec = 0, runtimeConfig = {}) {
        if (!this.enabled || !this.sessionContext) return;
        if (this.isRecording) return;

        const now = _nowMs();
        if (!this.startedWallMs) {
            this.startedWallMs = now;
            this.startedAtIso = new Date().toISOString();
        }
        this.isRecording = true;
        this.segmentFirstFrame = true;
        this.lastFrameWallMs = now;
        this.sessionContext.runtimeConfig = {
            ...(this.sessionContext.runtimeConfig || {}),
            ...runtimeConfig
        };
        this._appendClockAnchor(songTimeSec, "resume", Boolean(runtimeConfig.isWaiting));
    }

    /**
     * Pauses audio accumulation without discarding already-captured audio
     * (so `onSongComplete` can finalize right after `GameEngine.pause()`).
     */
    pause(songTimeSec = null) {
        if (!this.isRecording) return;
        this.isRecording = false;
        this.segmentFirstFrame = true;
        if (typeof songTimeSec === "number") {
            this._appendClockAnchor(songTimeSec, "pause", false);
        }
    }

    markSeek(songTimeSec) {
        if (!this.sessionContext) return;
        this.wasSeeked = true;
        this._appendClockAnchor(songTimeSec, "seek", false);
    }

    /**
     * Aborts an incomplete session (view switch, song change, instrument switch)
     * without touching saved recordings on disk.
     */
    discard() {
        this.reset();
    }

    getCurrentAudioSec() {
        return this.sampleRate > 0 ? this.totalSamples / this.sampleRate : 0;
    }

    _appendClockAnchor(songTimeSec, reason = "tick", isWaiting = false) {
        if (this.clockAnchors.length >= 2000) return;
        const audioSec = this.getCurrentAudioSec();
        this.clockAnchors.push({
            audioSec: _round4(audioSec),
            songTimeSec: _round4(songTimeSec),
            wallSec: this.startedWallMs ? _round4((_nowMs() - this.startedWallMs) / 1000) : 0,
            reason,
            isWaiting: Boolean(isWaiting)
        });
        this.lastAnchorAudioSec = audioSec;
    }

    /**
     * Ingests one live microphone frame from `PianoMicrophone._processFrame`.
     * Captures exact non-overlapping PCM hops so the saved WAV matches the live detector input 1:1.
     */
    pushAudioFrame(frame, info = {}, gameState = {}) {
        if (!this.enabled || !this.isRecording || !this.sessionContext || !frame || frame.length === 0) {
            return;
        }

        const sr = Number(info.sampleRate) > 0 ? Math.round(info.sampleRate) : this.sampleRate;
        if (this.totalSamples === 0) {
            this.sampleRate = sr;
            this.usingWorklet = info.usingWorklet !== false;
        }

        const maxSamples = Math.floor(this.maxDurationSec * this.sampleRate);
        if (this.totalSamples >= maxSamples) {
            this.truncatedByCap = true;
            return;
        }

        const now = _nowMs();
        const hopSize = Number(info.hopSize) > 0 ? Math.min(frame.length, Math.round(info.hopSize)) : 1024;
        let sliceStart = 0;

        if (this.usingWorklet) {
            if (this.segmentFirstFrame) {
                // Capture full initial window once per continuous segment; subsequent hops are exact non-overlapping tails
                sliceStart = this.totalSamples === 0 ? 0 : Math.max(0, frame.length - hopSize);
                this.segmentFirstFrame = false;
            } else {
                sliceStart = Math.max(0, frame.length - hopSize);
            }
        } else {
            // Fallback AnalyserNode rAF path: slice proportional to wall delta
            const dtSec = this.segmentFirstFrame ? (frame.length / this.sampleRate) : Math.max(0.005, (now - this.lastFrameWallMs) / 1000);
            const approxCount = Math.min(frame.length, Math.max(256, Math.round(dtSec * this.sampleRate)));
            sliceStart = Math.max(0, frame.length - approxCount);
            this.segmentFirstFrame = false;
        }
        this.lastFrameWallMs = now;

        const remaining = maxSamples - this.totalSamples;
        const copyLen = Math.min(frame.length - sliceStart, remaining);
        if (copyLen > 0) {
            const chunk = new Float32Array(copyLen);
            for (let i = 0; i < copyLen; i++) {
                const v = frame[sliceStart + i];
                chunk[i] = v;
                const a = v < 0 ? -v : v;
                if (a > this.peakAmp) this.peakAmp = a;
                if (a >= 0.999) this.clippedSamples++;
                this.sumSq += v * v;
            }
            this.chunks.push(chunk);
            this.totalSamples += copyLen;
        }

        const audioSec = this.getCurrentAudioSec();
        const songTimeSec = typeof gameState.currentTime === "number" ? gameState.currentTime : 0;

        if (audioSec - this.lastAnchorAudioSec >= CLOCK_ANCHOR_INTERVAL_SEC) {
            this._appendClockAnchor(songTimeSec, "tick", Boolean(gameState.isWaiting));
        }

        // Record every detector onset frame for offline timing & false-positive diagnosis
        const result = info.result;
        if (result && Array.isArray(result.onsetNotes) && result.onsetNotes.length > 0 && this.detectorOnsets.length < MAX_TELEMETRY_EVENTS) {
            const onsetRec = {
                audioSec: _round4(audioSec),
                songTimeSec: _round4(songTimeSec),
                rms: _round4(result.rms || info.rms || 0),
                onsetMidis: result.onsetNotes.map((n) => n.midi),
                onsetNotes: result.onsetNotes.map((n) => ({
                    midi: n.midi,
                    noteName: n.noteName || null,
                    confidence: Number.isFinite(n.confidence) ? Math.round(n.confidence * 100) / 100 : null,
                    cents: Number.isFinite(n.cents) ? Math.round(n.cents * 10) / 10 : null,
                    detectedString: Number.isInteger(n.detectedString) ? n.detectedString : null,
                    detectedFret: Number.isInteger(n.detectedFret) ? n.detectedFret : null,
                    stringLabel: n.stringLabel || null,
                    stringConfidence: typeof n.stringConfidence === "number" ? n.stringConfidence : null,
                    swara: n.swara || null,
                    swaraName: n.swaraName || null,
                    f0Hz: Number.isFinite(n.f0Hz ?? n.centerFreq) ? Math.round((n.f0Hz ?? n.centerFreq) * 10) / 10 : null,
                    ...(Number.isFinite(Number(n.onsetDelayMs)) ? { onsetDelayMs: Math.max(0, Math.min(160, Math.round(Number(n.onsetDelayMs)))) } : {})
                })),
                activeMidis: Array.isArray(result.activeMidis) ? [...result.activeMidis] : [],
                expectedMidis: Array.isArray(info.expectedMidis) ? [...info.expectedMidis] : null,
                detectedChord: result.detectedChord || null
            };
            if (this.sessionContext.instrument === "vocal") {
                onsetRec.f0Hz = Number.isFinite(result.centerFreq ?? result.f0Hz) ? Math.round((result.centerFreq ?? result.f0Hz) * 10) / 10 : null;
                onsetRec.swaraName = result.swara || result.swaraName || null;
                onsetRec.centsOff = Number.isFinite(result.centsFromTarget ?? result.centsOff) ? Math.round((result.centsFromTarget ?? result.centsOff) * 10) / 10 : null;
                onsetRec.voicingConfidence = Number.isFinite(result.voicingProb ?? result.voicingConfidence) ? _round4(result.voicingProb ?? result.voicingConfidence) : null;
                onsetRec.ornament = result.ornament || null;
            }
            this.detectorOnsets.push(onsetRec);
        }
    }

    /**
     * Records a NoteEvaluator judgment (`hit` | `wrong` | `missed`) aligned to the live audio clock.
     */
    recordEvaluatorEvent(evt = {}) {
        if (!this.enabled || !this.sessionContext) return;
        if (this.evaluatorEvents.length >= MAX_TELEMETRY_EVENTS) return;

        const audioSec = this.getCurrentAudioSec();
        this.evaluatorEvents.push({
            audioSec: _round4(audioSec),
            songTimeSec: _round4(evt.songTimeSec ?? 0),
            kind: evt.kind || "hit",
            status: evt.status || "",
            playedMidi: Number.isInteger(evt.playedMidi) ? evt.playedMidi : null,
            noteIndex: Number.isInteger(evt.noteIndex) ? evt.noteIndex : null,
            notePitch: Number.isInteger(evt.notePitch) ? evt.notePitch : null,
            noteTime: typeof evt.noteTime === "number" ? _round4(evt.noteTime) : null,
            deltaMs: typeof evt.deltaMs === "number" ? Math.round(evt.deltaMs) : null,
            string: Number.isInteger(evt.string) ? evt.string : null,
            fret: Number.isInteger(evt.fret) ? evt.fret : null
        });
    }

    /**
     * Builds the complete telemetry object and WAV buffer without network I/O (also unit-testable in `jsc`).
     */
    buildPayload(summary = {}, extra = {}) {
        if (!this.sessionContext) return null;

        const durationSec = this.sampleRate > 0 ? this.totalSamples / this.sampleRate : 0;
        const rms = this.totalSamples > 0 ? Math.sqrt(this.sumSq / this.totalSamples) : 0;
        const perfectCount = summary.perfectCount || 0;
        const goodCount = summary.goodCount || 0;
        const earlyCount = summary.earlyCount || 0;
        const lateCount = summary.lateCount || 0;
        const earlyLateCount = summary.earlyLateCount ?? (earlyCount + lateCount);
        const missedCount = summary.missedCount || 0;
        const wrongCount = summary.wrongCount || 0;
        const totalActiveNotes = summary.totalActiveNotes || 0;
        const weightedHits = Math.round((perfectCount + goodCount * 0.85 + earlyLateCount * 0.55) * 100) / 100;
        const denominator = Math.round((Math.max(totalActiveNotes, perfectCount + goodCount + earlyLateCount + missedCount) + wrongCount * 0.5) * 100) / 100;

        const scoreNotes = Array.isArray(extra.scoreNotes)
            ? extra.scoreNotes.map((n) => ({
                index: n.index,
                pitch: n.pitch,
                time: _round4(n.time),
                duration: _round4(n.duration),
                string: Number.isInteger(n.string) ? n.string : null,
                fret: Number.isInteger(n.fret) ? n.fret : null,
                hand: n.hand || null,
                lane: n.lane || null,
                chordSymbol: n.chordSymbol || null,
                state: n.state || "pending",
                hitTime: typeof n.hitTime === "number" ? _round4(n.hitTime) : null,
                hitQuality: n.hitQuality || null,
                deltaMs: typeof n.hitTime === "number" ? Math.round((n.hitTime - n.time) * 1000) : null
            }))
            : [];

        const wavBuffer = this.totalSamples > 0
            ? encodeChunksToWav16Buffer(this.chunks, this.totalSamples, this.sampleRate)
            : null;

        const telemetry = {
            schemaVersion: "1.0.0",
            instrument: this.sessionContext.instrument,
            sessionType: this.sessionContext.sessionType,
            sessionId: this.sessionContext.sessionId,
            rawSessionId: this.sessionContext.rawSessionId,
            partId: this.sessionContext.partId,
            songId: this.sessionContext.songId,
            pieceTitle: this.sessionContext.pieceTitle,
            lessonTitle: this.sessionContext.lessonTitle,
            artist: this.sessionContext.artist,
            level: this.sessionContext.level,
            partNumber: this.sessionContext.partNumber,
            startedAt: this.startedAtIso,
            completedAt: new Date().toISOString(),
            wasSeeked: this.wasSeeked,
            truncatedByCap: this.truncatedByCap,
            playback: {
                bpm: this.sessionContext.bpm,
                tempoMultiplier: extra.tempoMultiplier ?? 1.0,
                mode: summary.mode || extra.mode || "flow",
                activeHands: summary.activeHands || extra.activeHands || { left: true, right: true },
                referenceAudioEnabled: Boolean(extra.referenceAudioEnabled),
                backingAudioEnabled: Boolean(extra.backingAudioEnabled),
                metronomeEnabled: Boolean(extra.metronomeEnabled),
                micSensitivity: extra.micSensitivity ?? null,
                ukuleleTuning: extra.ukuleleTuning || null,
                guitarTuning: extra.guitarTuning || null,
                vocalConfig: extra.vocalConfig || this.sessionContext.vocalConfig || null,
                calibrationProfileVersion: extra.calibrationProfileVersion || null,
                latency: _normalizeLatencyMeta(
                    extra.latency ||
                    extra.latencyCalibration ||
                    this.sessionContext.runtimeConfig?.latency ||
                    this.sessionContext.latency ||
                    null
                )
            },
            audio: {
                sampleRate: this.sampleRate,
                numSamples: this.totalSamples,
                durationSec: Math.round(durationSec * 100) / 100,
                rms: _round4(rms),
                peakAmp: _round4(this.peakAmp),
                clippedSamples: this.clippedSamples,
                usingWorklet: this.usingWorklet,
                fileSizeBytes: wavBuffer ? wavBuffer.byteLength : 0
            },
            accuracyBreakdown: {
                formula: "(perfect + 0.85 * good + 0.55 * earlyLate) / (max(totalActiveNotes, perfect + good + earlyLate + missed) + 0.5 * wrong) * 100",
                accuracy: summary.accuracy ?? 0,
                score: summary.score ?? 0,
                maxStreak: summary.maxStreak ?? 0,
                perfectCount,
                goodCount,
                earlyCount,
                lateCount,
                earlyLateCount,
                missedCount,
                wrongCount,
                totalActiveNotes,
                weightedHits,
                denominator
            },
            clockAnchors: this.clockAnchors,
            detectorOnsets: this.detectorOnsets,
            evaluatorEvents: this.evaluatorEvents,
            scoreNotes
        };

        return { wavBuffer, telemetry };
    }

    /**
     * Finalizes a completed session and uploads its WAV + synchronized telemetry to the local server.
     * Never overwrites a previously saved audio recording if the mic was inactive (`totalSamples === 0`).
     */
    async finalizeAndSave(summary = {}, extra = {}) {
        this.isRecording = false;
        if (!this.enabled || !this.sessionContext) {
            return { saved: false, reason: "no_session" };
        }
        if (this.totalSamples <= 0) {
            const snap = this.sessionContext;
            this.reset();
            return {
                saved: false,
                reason: "no_mic_audio",
                instrument: snap.instrument,
                sessionId: snap.sessionId
            };
        }

        const built = this.buildPayload(summary, extra);
        // Free PCM chunk memory right after encoding WAV buffer
        this.chunks = [];
        this.totalSamples = 0;

        if (!built || !built.wavBuffer) {
            return { saved: false, reason: "empty_wav" };
        }

        const { wavBuffer, telemetry } = built;
        const { instrument, sessionId } = telemetry;

        if (typeof fetch !== "function") {
            return { saved: false, reason: "no_fetch", telemetry };
        }

        try {
            const qs = `instrument=${encodeURIComponent(instrument)}&sessionId=${encodeURIComponent(sessionId)}`;
            const audioRes = await fetch(`${this.apiBase}/api/sessions/recording/audio?${qs}`, {
                method: "POST",
                headers: { "Content-Type": "audio/wav" },
                body: wavBuffer
            });
            if (!audioRes.ok) {
                throw new Error(`Audio upload failed (HTTP ${audioRes.status})`);
            }
            const audioJson = await audioRes.json();
            telemetry.audio.filename = audioJson.filename || `${sessionId}.wav`;
            telemetry.audio.audioUrl = audioJson.audio_url || `/session_recordings/${instrument}/${sessionId}.wav`;
            telemetry.audio.fileSizeBytes = audioJson.file_size_bytes || wavBuffer.byteLength;

            const metaRes = await fetch(`${this.apiBase}/api/sessions/recording/meta`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(telemetry)
            });
            if (!metaRes.ok) {
                throw new Error(`Telemetry upload failed (HTTP ${metaRes.status})`);
            }
            const metaJson = await metaRes.json();

            const savedResult = {
                saved: true,
                instrument,
                sessionId,
                durationSec: telemetry.audio.durationSec,
                fileSizeBytes: telemetry.audio.fileSizeBytes,
                audioUrl: telemetry.audio.audioUrl,
                telemetryUrl: metaJson.telemetry_url || `/api/sessions/recordings/${instrument}/${sessionId}.json`,
                totalRecordings: metaJson.total_recordings || 1
            };
            if (typeof this.onSaved === "function") {
                this.onSaved(savedResult);
            }
            this.reset();
            return savedResult;
        } catch (err) {
            if (typeof this.onError === "function") {
                this.onError(err);
            } else {
                console.warn("Session recording upload skipped:", err);
            }
            this.reset();
            return { saved: false, reason: "upload_error", error: err.message };
        }
    }
}
