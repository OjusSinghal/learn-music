/**
 * Multi-Sampled SF3 Band Engine (Plan D / Plan A Real-Song Band Synthesizer)
 *
 * Plays click-locked, target-instrument-excluded multi-instrument studio band arrangements
 * (`backingConfig.bandEvents`) using vendored Apache-2.0 SpessaSynth + strict-MIT
 * `assets/soundfonts/studio_band.sf3` inside the app's single shared `AudioContext`.
 *
 * Key Invariants:
 * - Attaches to the ONE shared `AudioContext` via `attachContext(ctx, outputNode)`
 * - Dynamically loads SpessaSynth + `.sf3` ONCE and caches across songs (100% headless `jsc -m` safe)
 * - Built-in multi-role Web Audio warm-synth fallback if `.sf3` or `AudioWorklet` is unavailable
 * - Automatic Target-Instrument Exclusion (`piano` skips piano/rhodes, `guitar` skips guitar, `ukulele` skips ukulele)
 * - Exact 45 ms Web Audio lookahead scheduler across 0.25x-2.0x tempo multipliers with 0% time-stretch artifacts
 * - `holdWaitChord(chordNotes)` gentle harmonic sustain during Wait Mode freeze
 * - Exact 30 ms click-free release ramp on `stopAll()` with `getActiveVoiceCount() === 0`
 */

const EXCLUDED_ROLES_BY_INSTRUMENT = {
    piano: new Set([
        "piano",
        "rhodes",
        "electric_piano",
        "ep",
        "keys",
        "keyboard",
        "acoustic_piano",
        "grand_piano"
    ]),
    guitar: new Set([
        "guitar",
        "acoustic_guitar",
        "electric_guitar",
        "nylon_guitar",
        "steel_guitar",
        "clean_guitar",
        "rhythm_guitar",
        "lead_guitar"
    ]),
    ukulele: new Set([
        "ukulele",
        "uke"
    ])
};

const ROLE_DEFAULT_CHANNEL = {
    drums: 9,
    percussion: 9,
    bass: 1,
    upright_bass: 1,
    piano: 0,
    rhodes: 2,
    organ: 3,
    guitar: 4,
    nylon_guitar: 4,
    strings: 5,
    strings_slow: 5,
    cello: 10,
    harp: 11,
    flute: 6,
    brass: 7,
    pad: 8,
    warm_pad: 8
};

const ROLE_DEFAULT_PROGRAM = {
    piano: 0,
    bright_piano: 1,
    rhodes: 4,
    organ: 16,
    nylon_guitar: 24,
    guitar: 25,
    upright_bass: 32,
    bass: 33,
    cello: 42,
    harp: 46,
    strings: 48,
    strings_slow: 49,
    brass: 61,
    flute: 73,
    pad: 89,
    warm_pad: 89
};

const ROLE_PAN = {
    drums: 0.0,
    percussion: 0.14,
    bass: 0.0,
    upright_bass: 0.0,
    piano: -0.22,
    rhodes: 0.22,
    organ: -0.18,
    guitar: 0.26,
    nylon_guitar: 0.22,
    strings: -0.14,
    strings_slow: -0.18,
    cello: -0.16,
    harp: 0.20,
    flute: 0.16,
    brass: -0.20,
    pad: 0.0,
    warm_pad: 0.0
};

// Vendored SpessaSynth paths (verified against js/vendor/spessasynth/)
export const SPESSASYNTH_VENDOR_CONFIG = {
    moduleCandidates: [
        "../vendor/spessasynth/spessasynth_lib.js",
        "../vendor/spessasynth/spessasynth_lib.mjs",
        "../vendor/spessasynth/index.js"
    ],
    workletUrl: "js/vendor/spessasynth/spessasynth_processor.min.js",
    defaultSoundfontUrl: "assets/soundfonts/studio_band.sf3"
};

// Module-level cross-song caches so the SF3 soundfont and worklet load only ONCE per session
const _sf3BufferCache = new Map();
const _workletRegisteredByCtx = typeof WeakMap !== "undefined" ? new WeakMap() : new Map();
let _spessaModulePromise = null;

function _hasBrowserTimer() {
    return typeof setTimeout === "function" && typeof clearTimeout === "function";
}

function _normalizeInstrument(inst) {
    if (!inst || typeof inst !== "string") return null;
    const s = inst.trim().toLowerCase();
    if (s === "piano" || s === "ukulele" || s === "guitar") return s;
    return null;
}

function _normalizeRole(role, channel, program) {
    if (channel === 9) return "drums";
    if (typeof role === "string" && role.trim()) {
        return role.trim().toLowerCase();
    }
    const p = Number.isFinite(program) ? Math.round(program) : -1;
    if (p >= 0 && p <= 3) return "piano";
    if (p >= 4 && p <= 7) return "rhodes";
    if (p >= 16 && p <= 23) return "organ";
    if (p >= 24 && p <= 31) return "guitar";
    if (p >= 32 && p <= 39) return "bass";
    if (p >= 40 && p <= 55) return "strings";
    if (p >= 56 && p <= 71) return "brass";
    if (p >= 72 && p <= 79) return "flute";
    return "pad";
}

/**
 * Determines whether a band event belongs to the excluded target instrument.
 * GM percussion (channel 9 / role "drums") is never excluded.
 */
export function isBandEventExcluded(ev, excludeInstrument) {
    const target = _normalizeInstrument(excludeInstrument);
    if (!target || !ev) return false;
    if (ev.channel === 9) return false;

    const roleStr = typeof ev.role === "string" ? ev.role.trim().toLowerCase() : "";
    if (roleStr === "drums" || roleStr === "percussion") return false;

    const excludedRoles = EXCLUDED_ROLES_BY_INSTRUMENT[target];
    if (roleStr && excludedRoles && excludedRoles.has(roleStr)) {
        return true;
    }

    // Fallback check by GM program number if role wasn't explicitly specified
    if (!roleStr && Number.isFinite(ev.program)) {
        const prog = Math.round(ev.program);
        if (target === "piano" && prog >= 0 && prog <= 7) return true;
        if (target === "guitar" && prog >= 24 && prog <= 31) return true;
    }
    return false;
}

/**
 * Returns a clean sorted copy of `bandEvents` with every event matching `excludeInstrument` removed.
 */
export function filterBandEvents(events, excludeInstrument) {
    if (!Array.isArray(events) || events.length === 0) {
        return { included: [], excludedCount: 0 };
    }
    const included = [];
    let excludedCount = 0;

    for (let i = 0; i < events.length; i++) {
        const raw = events[i];
        if (!raw || typeof raw !== "object") continue;
        if (isBandEventExcluded(raw, excludeInstrument)) {
            excludedCount++;
            continue;
        }
        const time = Number(raw.time);
        const midi = Number(raw.midi);
        if (!Number.isFinite(time) || !Number.isFinite(midi)) continue;

        const role = _normalizeRole(raw.role, raw.channel, raw.program);
        const channel = Number.isInteger(raw.channel)
            ? Math.max(0, Math.min(15, raw.channel))
            : (ROLE_DEFAULT_CHANNEL[role] ?? 0);
        const program = Number.isInteger(raw.program)
            ? Math.max(0, Math.min(127, raw.program))
            : (ROLE_DEFAULT_PROGRAM[role] ?? 0);
        const duration = Number.isFinite(Number(raw.duration))
            ? Math.max(0.04, Number(raw.duration))
            : (channel === 9 ? 0.18 : 0.45);
        const velocity = Number.isFinite(Number(raw.velocity))
            ? Math.max(0.05, Math.min(1.0, Number(raw.velocity)))
            : 0.72;

        included.push({
            index: i,
            time,
            duration,
            midi: Math.max(0, Math.min(127, Math.round(midi))),
            velocity,
            channel,
            program,
            role
        });
    }

    included.sort((a, b) => a.time - b.time || a.channel - b.channel || a.midi - b.midi);
    return { included, excludedCount };
}

function _resolveAssetUrl(relativePath) {
    if (!relativePath || typeof relativePath !== "string") return relativePath;
    if (/^(?:https?:|blob:|data:|file:)/i.test(relativePath)) return relativePath;
    if (typeof window !== "undefined" && window.location && window.location.href && typeof URL === "function") {
        try {
            return new URL(relativePath, window.location.href).href;
        } catch (_) {}
    }
    return relativePath;
}

export async function loadSpessaSynthModule() {
    if (_spessaModulePromise) return _spessaModulePromise;
    _spessaModulePromise = (async () => {
        for (let i = 0; i < SPESSASYNTH_VENDOR_CONFIG.moduleCandidates.length; i++) {
            const candidate = SPESSASYNTH_VENDOR_CONFIG.moduleCandidates[i];
            try {
                const mod = await import(candidate);
                if (mod && (mod.WorkletSynthesizer || mod.Synthetizer || mod.default)) {
                    return mod;
                }
            } catch (_) {
                // Try next candidate path
            }
        }
        return null;
    })();
    return _spessaModulePromise;
}

export async function fetchSoundFontCached(url) {
    const resolved = _resolveAssetUrl(url || SPESSASYNTH_VENDOR_CONFIG.defaultSoundfontUrl);
    if (_sf3BufferCache.has(resolved)) {
        return _sf3BufferCache.get(resolved);
    }
    if (typeof fetch !== "function") {
        return null;
    }
    const promise = (async () => {
        const res = await fetch(resolved);
        if (!res || !res.ok) {
            throw new Error(`Failed to fetch SoundFont (${res ? res.status : "no response"}): ${resolved}`);
        }
        const buf = await res.arrayBuffer();
        if (!buf || buf.byteLength < 64) {
            throw new Error(`Invalid SoundFont payload (${buf ? buf.byteLength : 0} bytes)`);
        }
        return buf;
    })().catch((err) => {
        _sf3BufferCache.delete(resolved);
        throw err;
    });
    _sf3BufferCache.set(resolved, promise);
    return promise;
}

export async function ensureSpessaWorkletRegistered(ctx) {
    if (!ctx || !ctx.audioWorklet || typeof ctx.audioWorklet.addModule !== "function") {
        throw new Error("AudioWorklet unavailable on context");
    }
    let regPromise = _workletRegisteredByCtx.get(ctx);
    if (!regPromise) {
        const workletHref = _resolveAssetUrl(SPESSASYNTH_VENDOR_CONFIG.workletUrl);
        regPromise = ctx.audioWorklet.addModule(workletHref).catch((err) => {
            _workletRegisteredByCtx.delete(ctx);
            throw err;
        });
        _workletRegisteredByCtx.set(ctx, regPromise);
    }
    return regPromise;
}

function _withTimeout(promise, timeoutMs, fallbackVal) {
    if (!promise || typeof promise.then !== "function") return Promise.resolve(promise);
    if (!_hasBrowserTimer() || !Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise;
    return new Promise((resolve) => {
        let settled = false;
        const t = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(fallbackVal);
            }
        }, Math.max(10, Math.round(timeoutMs)));
        promise.then(
            (v) => {
                if (!settled) {
                    settled = true;
                    clearTimeout(t);
                    resolve(v);
                }
            },
            () => {
                if (!settled) {
                    settled = true;
                    clearTimeout(t);
                    resolve(fallbackVal);
                }
            }
        );
    });
}

export class SampledBandEngine {
    constructor(options = {}) {
        this.ctx = null;
        this.outputNode = null;
        this.masterGain = null;
        this._sf3Gain = null;
        this._fallbackGain = null;
        this._noiseBuffer = null;

        this.bandGain = typeof options.bandGain === "number" ? Math.max(0, Math.min(1.5, options.bandGain)) : 0.80;
        this._duckFactor = 1.0;

        // SF3 / SpessaSynth state
        this._sf3Synth = null;
        this._sf3SoundfontUrl = null;
        this.sf3Ready = false;
        this.sf3Loading = false;
        this.sf3Error = null;
        this._channelPrograms = new Map();
        this._sf3InitPromise = null;
        this._sf3MutedUntilRestart = false;
        this._sf3DeferredStopTimer = null;

        // Song & event scheduling state
        this.song = null;
        this.backingConfig = null;
        this.excludeInstrument = null;
        this.events = [];
        this._scheduledEventIndices = new Set();
        this._lastTickTime = null;
        this._songEndScoreTime = 0;

        // Active voices & scheduled timers (for exact 30ms release & getActiveVoiceCount() === 0)
        this._activeVoices = new Set();
        this._heldWaitVoices = new Set();
        this._activeSf3Notes = new Set(); // key: "ch:midi"
        this._heldWaitSf3Notes = new Set();
        this._pendingTimers = new Set();
        this._heldWaitChordKey = null;

        this.onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : null;

        this.stats = {
            scheduledEvents: 0,
            sf3NoteOns: 0,
            fallbackNoteOns: 0,
            excludedEvents: 0,
            waitChordHolds: 0,
            stopAllCalls: 0
        };
    }

    attachContext(ctx, outputNode = null) {
        if (!ctx || typeof ctx.createGain !== "function") return;
        const sameCtx = this.ctx === ctx;
        this.ctx = ctx;
        this.outputNode = outputNode || ctx.destination || null;

        if (!sameCtx || !this.masterGain) {
            this._noiseBuffer = null;
            this._sf3Synth = null;
            this.sf3Ready = false;
            this._sf3InitPromise = null;
            this._setupBuses();
        } else if (this.masterGain && this.outputNode) {
            try {
                this.masterGain.disconnect();
            } catch (_) {}
            try {
                this.masterGain.connect(this.outputNode);
            } catch (_) {}
        }

        // If a real song with SF3 was already prepared before context attachment, kick off lazy load now
        if (this.backingConfig && this.backingConfig.soundfontUrl && !this.sf3Ready && !this.sf3Loading) {
            this.loadSoundFont(this.backingConfig.soundfontUrl).catch(() => {});
        }
    }

    _setupBuses() {
        if (!this.ctx) return;
        const now = this.ctx.currentTime || 0;
        this.masterGain = this.ctx.createGain();
        this._setParam(this.masterGain.gain, this.bandGain * this._duckFactor, now);

        this._sf3Gain = this.ctx.createGain();
        this._setParam(this._sf3Gain.gain, 1.0, now);
        this._sf3Gain.connect(this.masterGain);

        this._fallbackGain = this.ctx.createGain();
        this._setParam(this._fallbackGain.gain, 0.92, now);
        this._fallbackGain.connect(this.masterGain);

        if (this.outputNode) {
            try {
                this.masterGain.connect(this.outputNode);
            } catch (_) {}
        }
    }

    setBandGain(gainVal) {
        this.bandGain = Math.max(0, Math.min(1.5, Number.isFinite(gainVal) ? gainVal : 0.80));
        this._applyMasterGain(0.025);
        return this.bandGain;
    }

    setBandDuck(factorOrMuted) {
        const factor = typeof factorOrMuted === "boolean"
            ? (factorOrMuted ? 0 : 1)
            : (Number.isFinite(Number(factorOrMuted)) ? Math.max(0, Math.min(1, Number(factorOrMuted))) : 1);
        this._duckFactor = factor;
        this._applyMasterGain(0.03);
        return this._duckFactor;
    }

    _applyMasterGain(rampSec = 0.03) {
        if (!this.ctx || !this.masterGain || !this.masterGain.gain) return;
        const now = this.ctx.currentTime || 0;
        const target = Math.max(0, this.bandGain * this._duckFactor);
        this._cancelParam(this.masterGain.gain, now);
        const cur = typeof this.masterGain.gain.value === "number" ? this.masterGain.gain.value : target;
        this._setParam(this.masterGain.gain, cur, now);
        this._linRamp(this.masterGain.gain, target, now + Math.max(0.005, rampSec));
    }

    _canUseAudioWorklet() {
        return Boolean(
            typeof window !== "undefined" &&
            typeof fetch === "function" &&
            typeof AudioWorkletNode === "function" &&
            this.ctx &&
            this.ctx.audioWorklet &&
            typeof this.ctx.audioWorklet.addModule === "function"
        );
    }

    /**
     * Dynamically loads vendored SpessaSynth + `.sf3` ONCE and caches across songs.
     * Safe to call in headless `jsc -m` (returns `{ ready: false, mode: "fallback" }` without throwing).
     */
    async loadSoundFont(soundfontUrl = SPESSASYNTH_VENDOR_CONFIG.defaultSoundfontUrl) {
        const targetUrl = soundfontUrl || SPESSASYNTH_VENDOR_CONFIG.defaultSoundfontUrl;
        this._sf3SoundfontUrl = targetUrl;

        if (!this._canUseAudioWorklet()) {
            this.sf3Ready = false;
            this.sf3Loading = false;
            this._emitStateChange();
            return { ready: false, mode: "fallback" };
        }

        if (this.sf3Ready && this._sf3Synth && this._sf3SoundfontUrl === targetUrl) {
            return { ready: true, mode: "sf3" };
        }

        if (this._sf3InitPromise) {
            return this._sf3InitPromise;
        }

        this.sf3Loading = true;
        this.sf3Error = null;
        this._emitStateChange();

        this._sf3InitPromise = (async () => {
            try {
                if (this.ctx && this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
                    await _withTimeout(this.ctx.resume(), 1200, null);
                }

                const [mod, sfBuf] = await Promise.all([
                    loadSpessaSynthModule(),
                    fetchSoundFontCached(targetUrl)
                ]);

                if (!mod || !sfBuf || !this.ctx || !this._sf3Gain) {
                    this.sf3Ready = false;
                    this.sf3Loading = false;
                    this._emitStateChange();
                    return { ready: false, mode: "fallback" };
                }

                // Register AudioWorklet module once per AudioContext (retries cleanly if prior attempt failed)
                await ensureSpessaWorkletRegistered(this.ctx);

                let synthInstance = null;
                const WorkletSynthCtor = mod.WorkletSynthesizer || mod.Synthetizer || mod.default;

                if (mod.WorkletSynthesizer) {
                    // SpessaSynth v4 API: connect -> await isReady (sf3Decoder) -> soundBankManager.addSoundBank
                    synthInstance = new mod.WorkletSynthesizer(this.ctx);
                    if (typeof synthInstance.connect === "function") {
                        synthInstance.connect(this._sf3Gain);
                    }
                    if (synthInstance.isReady && typeof synthInstance.isReady.then === "function") {
                        await synthInstance.isReady;
                    }
                    if (synthInstance.soundBankManager && typeof synthInstance.soundBankManager.addSoundBank === "function") {
                        await synthInstance.soundBankManager.addSoundBank(sfBuf.slice(0), "main");
                    } else if (typeof synthInstance.loadSoundBank === "function") {
                        await synthInstance.loadSoundBank(sfBuf.slice(0), "main");
                    }
                } else if (WorkletSynthCtor) {
                    // SpessaSynth v3 API: new Synthetizer(targetNode, soundFontBuffer)
                    synthInstance = new WorkletSynthCtor(this._sf3Gain, sfBuf.slice(0));
                    if (synthInstance.isReady && typeof synthInstance.isReady.then === "function") {
                        await synthInstance.isReady;
                    }
                }

                if (!synthInstance) {
                    throw new Error("SpessaSynth constructor not found in vendored module");
                }

                this._sf3Synth = synthInstance;
                this._channelPrograms.clear();
                this.sf3Ready = true;
                this.sf3Loading = false;
                this.sf3Error = null;
                this._emitStateChange();
                return { ready: true, mode: "sf3" };
            } catch (err) {
                this.sf3Ready = false;
                this.sf3Loading = false;
                this.sf3Error = err && err.message ? err.message : String(err);
                this._sf3InitPromise = null;
                this._emitStateChange();
                return { ready: false, mode: "fallback", error: this.sf3Error };
            }
        })();

        return this._sf3InitPromise;
    }

    isReadyToPlay() {
        if (!this.backingConfig || this.backingConfig.mode !== "sf3_plus_vocal") return true;
        if (!this._canUseAudioWorklet()) return true;
        if (this.sf3Ready || this.sf3Error) return true;
        return false;
    }

    async ensureReady(timeoutMs = 5000) {
        if (!this.backingConfig || this.backingConfig.mode !== "sf3_plus_vocal") {
            return { ready: true, sf3Ready: this.sf3Ready, timedOut: false };
        }
        if (!this._canUseAudioWorklet()) {
            return { ready: true, sf3Ready: false, timedOut: false };
        }
        if (this.sf3Ready) {
            return { ready: true, sf3Ready: true, timedOut: false };
        }
        const sfUrl = this.backingConfig.soundfontUrl || SPESSASYNTH_VENDOR_CONFIG.defaultSoundfontUrl;
        const sentinel = { __timedOut: true };
        const res = await _withTimeout(this.loadSoundFont(sfUrl), timeoutMs, sentinel);
        const timedOut = res === sentinel;
        return {
            ready: this.sf3Ready || !timedOut,
            sf3Ready: this.sf3Ready,
            timedOut
        };
    }

    prepareSong(song, backingConfig = null) {
        this.stopAll();
        this._scheduledEventIndices.clear();
        this._lastTickTime = null;
        this._channelPrograms.clear();

        this.song = song || null;
        this.backingConfig = (backingConfig && typeof backingConfig === "object") ? backingConfig : null;

        if (!this.song || !this.backingConfig) {
            this.excludeInstrument = null;
            this.events = [];
            this._songEndScoreTime = 0;
            this._emitStateChange();
            return;
        }

        this.excludeInstrument = _normalizeInstrument(
            this.backingConfig.excludeInstrument || this.song.instrument || null
        );
        if (typeof this.backingConfig.bandGain === "number" && Number.isFinite(this.backingConfig.bandGain)) {
            this.setBandGain(this.backingConfig.bandGain);
        }

        const filtered = filterBandEvents(this.backingConfig.bandEvents, this.excludeInstrument);
        this.events = filtered.included;
        this.stats.excludedEvents += filtered.excludedCount;

        let maxEnd = 0;
        for (let i = 0; i < this.events.length; i++) {
            const eEnd = this.events[i].time + this.events[i].duration;
            if (eEnd > maxEnd) maxEnd = eEnd;
        }
        this._songEndScoreTime = maxEnd + 0.5;

        // Kick off non-blocking SF3 load in browser environments (never blocks headless jsc!)
        const sfUrl = this.backingConfig.soundfontUrl || SPESSASYNTH_VENDOR_CONFIG.defaultSoundfontUrl;
        if (this.backingConfig.mode === "sf3_plus_vocal" && this._canUseAudioWorklet()) {
            this.loadSoundFont(sfUrl).catch(() => {});
        }
        this._emitStateChange();
    }

    clear() {
        this.prepareSong(null, null);
    }

    getState() {
        return {
            sf3Ready: this.sf3Ready,
            sf3Loading: this.sf3Loading,
            sf3Error: this.sf3Error,
            usingFallbackSynth: !this.sf3Ready,
            excludeInstrument: this.excludeInstrument,
            eventCount: this.events.length,
            bandGain: this.bandGain,
            activeVoices: this.getActiveVoiceCount()
        };
    }

    getActiveVoiceCount() {
        this._pruneFinishedVoices();
        return this._activeVoices.size + this._heldWaitVoices.size + this._activeSf3Notes.size + this._heldWaitSf3Notes.size;
    }

    /**
     * Exact 45 ms Web Audio lookahead scheduler across 0.25x-2.0x tempo multipliers.
     */
    onTick(scoreTime, isPlaying, isWaiting, tempoMultiplier = 1.0) {
        if (!isPlaying || !this.song || !this.backingConfig) {
            if (this.getActiveVoiceCount() > 0 || this._pendingTimers.size > 0) {
                this.stopAll();
            }
            this._lastTickTime = scoreTime;
            return;
        }

        if (isWaiting) {
            this._lastTickTime = scoreTime;
            return;
        }

        if (this._heldWaitChordKey !== null) {
            this.releaseWaitChord();
        }

        if (!this.ctx || !this.masterGain) return;
        if (this.events.length === 0) {
            this._lastTickTime = scoreTime;
            return;
        }

        this._pruneFinishedVoices();

        const safeMult = Math.max(0.25, Math.min(2.0, tempoMultiplier || 1.0));
        let prevTick = this._lastTickTime;
        if (prevTick !== null && (scoreTime < prevTick - 0.025 || scoreTime - prevTick > 2.2)) {
            this.stopAll();
            this._pruneScheduledEventsAfter(scoreTime);
            prevTick = null;
        }
        this._lastTickTime = scoreTime;

        const nowAudio = this.ctx.currentTime || 0;
        const lookaheadScore = 0.045 * safeMult;
        const windowStart = prevTick !== null
            ? Math.max(scoreTime - 0.5 * safeMult, prevTick - 0.005 * safeMult)
            : (scoreTime - 0.025 * safeMult);
        const windowEnd = scoreTime + lookaheadScore;

        // Binary search to first event >= windowStart - 1e-5
        let lo = 0;
        let hi = this.events.length;
        const searchStart = windowStart - 1e-5;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (this.events[mid].time < searchStart) lo = mid + 1;
            else hi = mid;
        }

        for (let i = lo; i < this.events.length; i++) {
            const ev = this.events[i];
            if (ev.time > windowEnd + 1e-5) break;
            if (this._scheduledEventIndices.has(i)) continue;
            if (ev.time < windowStart - 1e-5) continue;

            const offsetAudioSec = Math.max(0, (ev.time - scoreTime) / safeMult);
            if (offsetAudioSec > 0.065) continue;

            this._scheduledEventIndices.add(i);
            const t0 = nowAudio + offsetAudioSec;
            const durAudio = Math.max(0.05, ev.duration / safeMult);

            this._scheduleBandEvent(ev, t0, offsetAudioSec, durAudio);
        }
    }

    _pruneScheduledEventsAfter(cutoffScoreTime) {
        this._scheduledEventIndices.clear();
        for (let i = 0; i < this.events.length; i++) {
            if (this.events[i].time < cutoffScoreTime - 0.015) {
                this._scheduledEventIndices.add(i);
            }
        }
    }

    onSeek(scoreTime) {
        this.stopAll();
        this._lastTickTime = null;
        this._pruneScheduledEventsAfter(scoreTime);
    }

    _scheduleBandEvent(ev, t0, offsetAudioSec, durAudio) {
        this.stats.scheduledEvents++;
        if (this.sf3Ready && this._sf3Synth) {
            this._triggerSf3Event(ev, offsetAudioSec, durAudio);
        } else {
            this._triggerFallbackEvent(ev, t0, durAudio);
        }
    }

    _ensureSf3Unmuted() {
        // Cancel any pending 32 ms deferred stopAll(true) timer from a recent stopAll()/onSeek()
        // and synchronously flush old voices BEFORE unmuting & triggering new SF3 notes (Wait chord / seek resume).
        if (this._sf3DeferredStopTimer !== null) {
            if (_hasBrowserTimer()) {
                clearTimeout(this._sf3DeferredStopTimer);
            }
            this._sf3DeferredStopTimer = null;
            if (this._sf3Synth && typeof this._sf3Synth.stopAll === "function") {
                try {
                    this._sf3Synth.stopAll(true);
                } catch (_) {}
            }
            this._channelPrograms.clear();
        }
        if (!this._sf3MutedUntilRestart || !this.ctx || !this._sf3Gain) return;
        const now = this.ctx.currentTime || 0;
        this._cancelParam(this._sf3Gain.gain, now);
        this._setParam(this._sf3Gain.gain, 1.0, now);
        this._sf3MutedUntilRestart = false;
    }

    _triggerSf3Event(ev, offsetAudioSec, durAudio, isWaitHold = false) {
        if (!this._sf3Synth) return;
        this._ensureSf3Unmuted();

        const ch = ev.channel;
        const midi = ev.midi;
        const vel127 = Math.max(1, Math.min(127, Math.round(ev.velocity * 118)));
        const noteKey = `${ch}:${midi}`;
        const noteSet = isWaitHold ? this._heldWaitSf3Notes : this._activeSf3Notes;

        const fireOn = () => {
            if (!this._sf3Synth) return;
            if (ch !== 9 && this._channelPrograms.get(ch) !== ev.program) {
                this._channelPrograms.set(ch, ev.program);
                try {
                    if (typeof this._sf3Synth.programChange === "function") {
                        this._sf3Synth.programChange(ch, ev.program);
                    }
                } catch (_) {}
            }
            try {
                if (typeof this._sf3Synth.noteOn === "function") {
                    this._sf3Synth.noteOn(ch, midi, vel127);
                    noteSet.add(noteKey);
                    this.stats.sf3NoteOns++;
                }
            } catch (_) {}
        };

        const fireOff = () => {
            noteSet.delete(noteKey);
            if (!this._sf3Synth) return;
            try {
                if (typeof this._sf3Synth.noteOff === "function") {
                    this._sf3Synth.noteOff(ch, midi);
                }
            } catch (_) {}
        };

        const delayMs = Math.max(0, Math.round(offsetAudioSec * 1000));
        if (delayMs <= 2 || !_hasBrowserTimer()) {
            fireOn();
        } else {
            const onId = setTimeout(() => {
                this._pendingTimers.delete(onId);
                fireOn();
            }, delayMs);
            this._pendingTimers.add(onId);
        }

        if (!isWaitHold && _hasBrowserTimer()) {
            const offDelayMs = Math.max(delayMs + 30, Math.round((offsetAudioSec + durAudio) * 1000));
            const offId = setTimeout(() => {
                this._pendingTimers.delete(offId);
                fireOff();
            }, offDelayMs);
            this._pendingTimers.add(offId);
        }
    }

    /**
     * Gently sustains a warm harmonic pad/SF3 chord while Wait Mode freezes playback,
     * keeping the musical context alive while vocals are cleanly muted.
     */
    holdWaitChord(chordNotesOrObj) {
        if (!this.ctx || !this.masterGain) return;
        const midis = this._normalizeWaitChordMidis(chordNotesOrObj);
        if (midis.length === 0) return;

        const chordKey = midis.join(",");
        if (this._heldWaitChordKey === chordKey && (this._heldWaitVoices.size > 0 || this._heldWaitSf3Notes.size > 0)) {
            return;
        }

        this.releaseWaitChord();
        this._heldWaitChordKey = chordKey;
        this.stats.waitChordHolds++;

        if (this.sf3Ready && this._sf3Synth) {
            // Use warm SF3 Warm Pad (ch 8, program 89 in studio_band.sf3) softly
            for (let i = 0; i < midis.length; i++) {
                this._triggerSf3Event(
                    { channel: 8, program: 89, midi: midis[i], velocity: 0.34, role: "pad" },
                    0,
                    6.0,
                    true
                );
            }
            return;
        }

        // Warm stereo Web Audio pad sustain fallback
        const dest = this._fallbackGain || this.masterGain;
        const now = this.ctx.currentTime || 0;
        const voiceGain = this.ctx.createGain();
        this._setParam(voiceGain.gain, 0.0001, now);
        this._linRamp(voiceGain.gain, 0.14, now + 0.14);

        let target = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            this._setParam(lpf.frequency, 1150, now);
            this._setParam(lpf.Q, 0.7, now);
            lpf.connect(dest);
            target = lpf;
        }
        voiceGain.connect(target);

        const sources = [];
        for (let i = 0; i < midis.length; i++) {
            const freq = this._midiToFreq(midis[i]);
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = i === 0 ? "sine" : "triangle";
            this._setParam(osc.frequency, freq, now);
            this._setParam(g.gain, 0.45 / Math.sqrt(midis.length), now);
            osc.connect(g);
            this._connectWithPan(g, voiceGain, (i % 2 === 0 ? -0.25 : 0.25));
            osc.start(now);
            sources.push(osc);
        }

        this._heldWaitVoices.add({
            gain: voiceGain,
            sources,
            endTime: Infinity
        });
    }

    releaseWaitChord() {
        this._heldWaitChordKey = null;
        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;

        if (this._heldWaitVoices.size > 0) {
            for (const rec of this._heldWaitVoices) {
                this._releaseVoiceRecord(rec, now);
            }
            this._heldWaitVoices.clear();
        }

        if (this._heldWaitSf3Notes.size > 0 && this._sf3Synth) {
            for (const key of this._heldWaitSf3Notes) {
                const [chStr, midiStr] = key.split(":");
                try {
                    if (typeof this._sf3Synth.noteOff === "function") {
                        this._sf3Synth.noteOff(Number(chStr), Number(midiStr));
                    }
                } catch (_) {}
            }
            this._heldWaitSf3Notes.clear();
        }
    }

    _normalizeWaitChordMidis(input) {
        if (!input) return [];
        const raw = [];
        if (Array.isArray(input)) {
            for (let i = 0; i < input.length; i++) {
                const item = input[i];
                if (typeof item === "number" && Number.isFinite(item)) {
                    raw.push(Math.round(item));
                } else if (item && typeof item === "object" && Number.isFinite(item.pitch)) {
                    raw.push(Math.round(item.pitch));
                } else if (item && typeof item === "object" && Number.isFinite(item.midi)) {
                    raw.push(Math.round(item.midi));
                }
            }
        } else if (typeof input === "object" && Number.isFinite(input.rootPc) && Array.isArray(input.intervals)) {
            const root = 48 + (((input.rootPc % 12) + 12) % 12);
            for (let i = 0; i < Math.min(4, input.intervals.length); i++) {
                raw.push(root + input.intervals[i]);
            }
        }

        const unique = Array.from(new Set(raw)).sort((a, b) => a - b);
        // Keep chord comfortably centered in warm mid register (C3..A4)
        return unique.slice(0, 4).map((m) => {
            let v = m;
            while (v < 48) v += 12;
            while (v > 72) v -= 12;
            return v;
        });
    }

    /**
     * Exact 30 ms click-free release of all SF3, fallback, and held Wait-Mode voices.
     * Guarantees `getActiveVoiceCount() === 0` immediately on return.
     */
    stopAll() {
        this.stats.stopAllCalls++;
        this._heldWaitChordKey = null;

        if (this._sf3DeferredStopTimer !== null) {
            if (_hasBrowserTimer()) {
                clearTimeout(this._sf3DeferredStopTimer);
            }
            this._sf3DeferredStopTimer = null;
        }
        if (_hasBrowserTimer() && this._pendingTimers.size > 0) {
            for (const id of this._pendingTimers) {
                clearTimeout(id);
            }
        }
        this._pendingTimers.clear();

        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;

        if (this._activeVoices.size > 0) {
            for (const rec of this._activeVoices) {
                this._releaseVoiceRecord(rec, now);
            }
            this._activeVoices.clear();
        }

        if (this._heldWaitVoices.size > 0) {
            for (const rec of this._heldWaitVoices) {
                this._releaseVoiceRecord(rec, now);
            }
            this._heldWaitVoices.clear();
        }

        if (this._sf3Synth) {
            const hadActiveSf3 = this._activeSf3Notes.size > 0 || this._heldWaitSf3Notes.size > 0;
            if (this._sf3Gain && this._sf3Gain.gain && this.ctx && hadActiveSf3) {
                try {
                    const cur = typeof this._sf3Gain.gain.value === "number" ? Math.max(0.0001, this._sf3Gain.gain.value) : 1.0;
                    this._cancelParam(this._sf3Gain.gain, now);
                    this._setParam(this._sf3Gain.gain, cur, now);
                    this._expRamp(this._sf3Gain.gain, 0.0001, now + 0.03);
                    this._sf3MutedUntilRestart = true;
                } catch (_) {}
            }
            for (const key of this._activeSf3Notes) {
                const [chStr, midiStr] = key.split(":");
                try {
                    if (typeof this._sf3Synth.noteOff === "function") {
                        this._sf3Synth.noteOff(Number(chStr), Number(midiStr));
                    }
                } catch (_) {}
            }
            for (const key of this._heldWaitSf3Notes) {
                const [chStr, midiStr] = key.split(":");
                try {
                    if (typeof this._sf3Synth.noteOff === "function") {
                        this._sf3Synth.noteOff(Number(chStr), Number(midiStr));
                    }
                } catch (_) {}
            }
            if (typeof this._sf3Synth.stopAll === "function") {
                if (hadActiveSf3 && _hasBrowserTimer()) {
                    const synthRef = this._sf3Synth;
                    this._sf3DeferredStopTimer = setTimeout(() => {
                        this._sf3DeferredStopTimer = null;
                        try { synthRef.stopAll(true); } catch (_) {}
                    }, 32);
                } else {
                    try { this._sf3Synth.stopAll(true); } catch (_) {}
                }
            }
        }
        this._activeSf3Notes.clear();
        this._heldWaitSf3Notes.clear();
    }

    // =========================================================================
    // BUILT-IN MULTI-ROLE WEB AUDIO WARM-SYNTH FALLBACK (Zero Crashes / Zero Silence)
    // =========================================================================

    _triggerFallbackEvent(ev, t0, durAudio) {
        const dest = this._fallbackGain || this.masterGain;
        if (!this.ctx || !dest) return;
        this.stats.fallbackNoteOns++;

        if (ev.channel === 9 || ev.role === "drums" || ev.role === "percussion") {
            this._triggerFallbackDrum(ev.midi, t0, ev.velocity, dest);
            return;
        }

        const role = ev.role || "pad";
        const pan = ROLE_PAN[role] ?? 0;

        if (role === "bass") {
            this._triggerFallbackBass(ev.midi, t0, durAudio, ev.velocity, dest);
        } else if (role === "piano" || role === "rhodes" || role === "organ") {
            this._triggerFallbackKeys(ev.midi, t0, durAudio, ev.velocity, role, pan, dest);
        } else if (role === "guitar") {
            this._triggerFallbackGuitar(ev.midi, t0, durAudio, ev.velocity, pan, dest);
        } else {
            this._triggerFallbackEnsemble(ev.midi, t0, durAudio, ev.velocity, role, pan, dest);
        }
    }

    _triggerFallbackBass(midi, t0, durAudio, vel, dest) {
        const freq = this._midiToFreq(midi);
        const safeDur = Math.max(0.10, durAudio);
        const endTime = t0 + safeDur + 0.06;
        const level = 0.28 * vel;

        const gain = this.ctx.createGain();
        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, level, t0 + 0.009);
        this._expRamp(gain.gain, Math.max(0.0001, level * 0.60), t0 + Math.min(0.14, safeDur * 0.45));
        this._expRamp(gain.gain, 0.0001, t0 + safeDur + 0.04);

        let target = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            this._setParam(lpf.frequency, 520, t0);
            this._expRamp(lpf.frequency, 240, t0 + Math.min(0.25, safeDur));
            this._setParam(lpf.Q, 0.9, t0);
            lpf.connect(dest);
            target = lpf;
        }
        gain.connect(target);

        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc1.type = "sine";
        osc2.type = "triangle";
        this._setParam(osc1.frequency, freq, t0);
        this._setParam(osc2.frequency, freq * 2, t0);
        this._setParam(g2.gain, 0.36, t0);

        osc1.connect(gain);
        osc2.connect(g2);
        g2.connect(gain);
        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(endTime);
        osc2.stop(endTime);

        this._activeVoices.add({ gain, sources: [osc1, osc2], endTime });
    }

    _triggerFallbackKeys(midi, t0, durAudio, vel, role, pan, dest) {
        const freq = this._midiToFreq(midi);
        const safeDur = Math.max(0.08, durAudio);
        const release = role === "organ" ? 0.06 : 0.14;
        const endTime = t0 + safeDur + release + 0.03;
        const level = (role === "rhodes" ? 0.14 : 0.16) * vel;

        const gain = this.ctx.createGain();
        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, level, t0 + 0.008);
        if (role === "organ") {
            this._linRamp(gain.gain, level * 0.88, t0 + safeDur);
        } else {
            this._expRamp(gain.gain, Math.max(0.0001, level * 0.42), t0 + Math.min(0.35, safeDur * 0.7));
        }
        this._expRamp(gain.gain, 0.0001, t0 + safeDur + release);

        let target = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            const startCut = role === "rhodes" ? 1850 : 2600;
            this._setParam(lpf.frequency, startCut, t0);
            this._expRamp(lpf.frequency, Math.max(650, startCut * 0.48), t0 + safeDur);
            this._setParam(lpf.Q, 0.7, t0);
            this._connectWithPan(lpf, dest, pan);
            target = lpf;
        } else {
            this._connectWithPan(gain, dest, pan);
            target = null;
        }
        if (target) gain.connect(target);

        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc1.type = role === "rhodes" ? "sine" : "triangle";
        osc2.type = role === "organ" ? "sine" : "triangle";
        this._setParam(osc1.frequency, freq, t0);
        this._setParam(osc2.frequency, freq * (role === "rhodes" ? 3.0 : 2.0), t0);
        this._setParam(g2.gain, role === "rhodes" ? 0.16 : 0.28, t0);

        osc1.connect(gain);
        osc2.connect(g2);
        g2.connect(gain);
        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(endTime);
        osc2.stop(endTime);

        this._activeVoices.add({ gain, sources: [osc1, osc2], endTime });
    }

    _triggerFallbackGuitar(midi, t0, durAudio, vel, pan, dest) {
        const freq = this._midiToFreq(midi);
        const safeDur = Math.max(0.08, durAudio);
        const endTime = t0 + safeDur + 0.12;
        const level = 0.15 * vel;

        const gain = this.ctx.createGain();
        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, level, t0 + 0.005);
        this._expRamp(gain.gain, Math.max(0.0001, level * 0.35), t0 + Math.min(0.22, safeDur * 0.55));
        this._expRamp(gain.gain, 0.0001, t0 + safeDur + 0.10);

        let target = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            this._setParam(lpf.frequency, 2800, t0);
            this._expRamp(lpf.frequency, 950, t0 + Math.min(0.4, safeDur));
            this._setParam(lpf.Q, 0.85, t0);
            this._connectWithPan(lpf, dest, pan);
            target = lpf;
        } else {
            this._connectWithPan(gain, dest, pan);
            target = null;
        }
        if (target) gain.connect(target);

        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc.type = "triangle";
        osc2.type = "sine";
        this._setParam(osc.frequency, freq, t0);
        this._setParam(osc2.frequency, freq * 2, t0);
        this._setParam(g2.gain, 0.24, t0);
        osc.connect(gain);
        osc2.connect(g2);
        g2.connect(gain);
        osc.start(t0);
        osc2.start(t0);
        osc.stop(endTime);
        osc2.stop(endTime);

        this._activeVoices.add({ gain, sources: [osc, osc2], endTime });
    }

    _triggerFallbackEnsemble(midi, t0, durAudio, vel, role, pan, dest) {
        const freq = this._midiToFreq(midi);
        const safeDur = Math.max(0.12, durAudio);
        const attack = role === "flute" ? 0.035 : (role === "brass" ? 0.025 : 0.09);
        const release = role === "strings" ? 0.18 : 0.10;
        const endTime = t0 + safeDur + release + 0.03;
        const level = (role === "strings" ? 0.11 : 0.14) * vel;

        const gain = this.ctx.createGain();
        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, level, t0 + Math.min(attack, safeDur * 0.4));
        this._linRamp(gain.gain, level * 0.82, t0 + safeDur);
        this._expRamp(gain.gain, 0.0001, t0 + safeDur + release);

        let target = dest;
        if (typeof this.ctx.createBiquadFilter === "function") {
            const lpf = this.ctx.createBiquadFilter();
            lpf.type = "lowpass";
            this._setParam(lpf.frequency, role === "flute" ? 2100 : (role === "brass" ? 1900 : 1450), t0);
            this._setParam(lpf.Q, 0.7, t0);
            this._connectWithPan(lpf, dest, pan);
            target = lpf;
        } else {
            this._connectWithPan(gain, dest, pan);
            target = null;
        }
        if (target) gain.connect(target);

        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        osc1.type = role === "flute" ? "sine" : "triangle";
        osc2.type = "triangle";
        this._setParam(osc1.frequency, freq * 0.9985, t0);
        this._setParam(osc2.frequency, freq * 1.0015, t0);

        const g2 = this.ctx.createGain();
        this._setParam(g2.gain, role === "flute" ? 0.18 : 0.28, t0);
        osc1.connect(gain);
        osc2.connect(g2);
        g2.connect(gain);
        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(endTime);
        osc2.stop(endTime);

        this._activeVoices.add({ gain, sources: [osc1, osc2], endTime });
    }

    _triggerFallbackDrum(midi, t0, vel, dest) {
        if (midi === 35 || midi === 36) {
            // Kick drum
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const endTime = t0 + 0.19;
            osc.type = "sine";
            this._setParam(osc.frequency, 132, t0);
            this._expRamp(osc.frequency, 44, t0 + 0.085);
            this._setParam(gain.gain, 0.0001, t0);
            this._linRamp(gain.gain, 0.30 * vel, t0 + 0.004);
            this._expRamp(gain.gain, 0.0001, t0 + 0.17);
            osc.connect(gain);
            gain.connect(dest);
            osc.start(t0);
            osc.stop(endTime);
            this._activeVoices.add({ gain, sources: [osc], endTime });
            return;
        }

        if (midi === 38 || midi === 39 || midi === 40) {
            // Snare / Clap: body tone + bandpassed noise burst
            const body = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const endTime = t0 + 0.16;
            body.type = "triangle";
            this._setParam(body.frequency, midi === 39 ? 240 : 190, t0);
            this._expRamp(body.frequency, 110, t0 + 0.06);
            this._setParam(gain.gain, 0.0001, t0);
            this._linRamp(gain.gain, 0.19 * vel, t0 + 0.003);
            this._expRamp(gain.gain, 0.0001, t0 + 0.13);
            body.connect(gain);
            gain.connect(dest);
            body.start(t0);
            body.stop(endTime);
            const sources = [body];

            const noiseBuf = this._getNoiseBuffer();
            if (noiseBuf && typeof this.ctx.createBufferSource === "function") {
                const nSrc = this.ctx.createBufferSource();
                nSrc.buffer = noiseBuf;
                if (typeof this.ctx.createBiquadFilter === "function") {
                    const bpf = this.ctx.createBiquadFilter();
                    bpf.type = "bandpass";
                    this._setParam(bpf.frequency, 2200, t0);
                    this._setParam(bpf.Q, 0.75, t0);
                    nSrc.connect(bpf);
                    bpf.connect(gain);
                } else {
                    nSrc.connect(gain);
                }
                nSrc.start(t0);
                nSrc.stop(endTime);
                sources.push(nSrc);
            }
            this._activeVoices.add({ gain, sources, endTime });
            return;
        }

        if (midi === 37 || (midi >= 60 && midi <= 69)) {
            // Rim / Conga / Bongo / Latin percussion
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const isRim = midi === 37;
            const startF = isRim ? 680 : (midi <= 62 ? 320 : 210);
            const endF = isRim ? 310 : startF * 0.68;
            const dur = isRim ? 0.055 : 0.13;
            const endTime = t0 + dur + 0.02;
            osc.type = isRim ? "triangle" : "sine";
            this._setParam(osc.frequency, startF, t0);
            this._expRamp(osc.frequency, endF, t0 + dur * 0.75);
            this._setParam(gain.gain, 0.0001, t0);
            this._linRamp(gain.gain, 0.16 * vel, t0 + 0.003);
            this._expRamp(gain.gain, 0.0001, t0 + dur);
            osc.connect(gain);
            this._connectWithPan(gain, dest, isRim ? -0.12 : 0.16);
            osc.start(t0);
            osc.stop(endTime);
            this._activeVoices.add({ gain, sources: [osc], endTime });
            return;
        }

        // Hi-hat / Shaker / Cymbal / Ride
        const isOpen = midi === 46 || midi === 49 || midi === 51 || midi === 52 || midi === 55 || midi === 57;
        const dur = isOpen ? 0.24 : 0.055;
        const endTime = t0 + dur + 0.025;
        const gain = this.ctx.createGain();
        this._setParam(gain.gain, 0.0001, t0);
        this._linRamp(gain.gain, (isOpen ? 0.08 : 0.095) * vel, t0 + 0.003);
        this._expRamp(gain.gain, 0.0001, t0 + dur);
        this._connectWithPan(gain, dest, 0.18);

        const noiseBuf = this._getNoiseBuffer();
        if (noiseBuf && typeof this.ctx.createBufferSource === "function") {
            const src = this.ctx.createBufferSource();
            src.buffer = noiseBuf;
            if (typeof this.ctx.createBiquadFilter === "function") {
                const hpf = this.ctx.createBiquadFilter();
                hpf.type = "highpass";
                this._setParam(hpf.frequency, midi === 70 || midi === 82 ? 4200 : 5400, t0);
                src.connect(hpf);
                hpf.connect(gain);
            } else {
                src.connect(gain);
            }
            src.start(t0);
            src.stop(endTime);
            this._activeVoices.add({ gain, sources: [src], endTime });
        } else {
            const osc = this.ctx.createOscillator();
            osc.type = "triangle";
            this._setParam(osc.frequency, 4800, t0);
            this._expRamp(osc.frequency, 1800, t0 + dur);
            osc.connect(gain);
            osc.start(t0);
            osc.stop(endTime);
            this._activeVoices.add({ gain, sources: [osc], endTime });
        }
    }

    _getNoiseBuffer() {
        if (this._noiseBuffer) return this._noiseBuffer;
        if (!this.ctx || typeof this.ctx.createBuffer !== "function") return null;
        try {
            const sr = this.ctx.sampleRate || 48000;
            const len = Math.floor(sr * 0.28);
            const buf = this.ctx.createBuffer(1, len, sr);
            const data = buf.getChannelData(0);
            let seed = 0x1a2b3c4d;
            for (let i = 0; i < len; i++) {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                data[i] = ((seed / 0x80000000) - 1.0) * 0.45;
            }
            this._noiseBuffer = buf;
            return buf;
        } catch (_) {
            return null;
        }
    }

    _releaseVoiceRecord(rec, now) {
        if (rec.gain && rec.gain.gain) {
            try {
                const curVal = typeof rec.gain.gain.value === "number"
                    ? Math.max(0.0001, rec.gain.gain.value)
                    : 0.05;
                this._cancelParam(rec.gain.gain, now);
                this._setParam(rec.gain.gain, curVal, now);
                this._expRamp(rec.gain.gain, 0.0001, now + 0.03);
            } catch (_) {}
        }
        if (Array.isArray(rec.sources)) {
            for (let i = 0; i < rec.sources.length; i++) {
                try {
                    rec.sources[i].stop(now + 0.035);
                } catch (_) {}
            }
        }
    }

    _pruneFinishedVoices() {
        if (!this.ctx || this._activeVoices.size === 0) return;
        const now = this.ctx.currentTime || 0;
        for (const rec of this._activeVoices) {
            if (Number.isFinite(rec.endTime) && now >= rec.endTime + 0.05) {
                this._activeVoices.delete(rec);
            }
        }
    }

    _emitStateChange() {
        if (typeof this.onStateChange === "function") {
            try {
                this.onStateChange(this.getState());
            } catch (_) {}
        }
    }

    _midiToFreq(midi) {
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    _setParam(param, val, t) {
        if (!param) return;
        if (typeof param.setValueAtTime === "function") {
            param.setValueAtTime(val, t);
        } else {
            param.value = val;
        }
    }

    _linRamp(param, val, t) {
        if (!param) return;
        if (typeof param.linearRampToValueAtTime === "function") {
            param.linearRampToValueAtTime(val, t);
        } else {
            this._setParam(param, val, t);
        }
    }

    _expRamp(param, val, t) {
        if (!param) return;
        const safeVal = Math.max(0.0001, val);
        if (typeof param.exponentialRampToValueAtTime === "function") {
            param.exponentialRampToValueAtTime(safeVal, t);
        } else {
            this._linRamp(param, safeVal, t);
        }
    }

    _cancelParam(param, t) {
        if (param && typeof param.cancelScheduledValues === "function") {
            try {
                param.cancelScheduledValues(t);
            } catch (_) {}
        }
    }

    _connectWithPan(node, dest, pan = 0) {
        if (!this.ctx || !dest) return;
        if (Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === "function") {
            try {
                const panner = this.ctx.createStereoPanner();
                this._setParam(panner.pan, Math.max(-1, Math.min(1, pan)), this.ctx.currentTime || 0);
                node.connect(panner);
                panner.connect(dest);
                return;
            } catch (_) {}
        }
        node.connect(dest);
    }
}
