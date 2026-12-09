/**
 * Multi-Stem Vocal & Band Audio Player (`StemTrackPlayer`)
 *
 * Streams and synchronizes real-song audio stems (`vocalStemUrl` + optional `bandStemUrl`)
 * inside the app's ONE shared `AudioContext`, supporting:
 * - Single-active-song RAM discipline (releases previous decoded `AudioBuffer`s immediately on song/instrument switch,
 *   while instantaneously reusing already-decoded buffers when switching parts of the SAME song e.g. Solo -> Chords -> Combined)
 * - Dual-Path Pitch-Preserving Time-Stretching (0.5x-1.25x):
 *   * `|tempoMultiplier - 1.0| <= 0.002`: bit-perfect 1.0x native `AudioBufferSourceNode` bypass (0% extra CPU, 0 ms latency)
 *   * `|tempoMultiplier - 1.0| > 0.002`: vendored MIT Signalsmith Stretch WASM AudioWorklet (pitch-locked, serialized init,
 *     strict `playGeneration` guard, `numberOfInputs: 1` processor-crash immunity, and automatic `AudioBufferSourceNode` fallback)
 * - `ensureReady(timeoutMs, { tempoMultiplier })` so `GameEngine.play()` can await `ctx.resume()`, stem decode,
 *   and stretch-worklet pre-warm before entering active transport
 * - Mid-Song Catch-Up safety net in `onTick()` so late-decoding buffers, seeks, part switches, or fallback recovery NEVER drop silently
 * - Exact Bar 1 Downbeat Lock (`t = 0.000s`): pre-schedules inside the 45 ms lookahead window during count-in (`t < 0`)
 * - Independent Vocal Stem Gain Control (`setVocalDuck` / `setVocalEnabled` / `setWaitModeDuck` / `setSpeakerSafeActive`) with 30 ms click-free ramps
 * - Hardware `AudioContext.currentTime`-anchored `getAudioSongTimeSec()` gated by `isActivelyPlaying()` + clock-stall guard
 * - Exact 12 ms fade-in on start and 30 ms exponential fade-out on `stopAll()` (`getActiveVoiceCount() === 0`)
 */

export const SIGNALSMITH_VENDOR_CONFIG = {
    moduleCandidates: [
        "../vendor/signalsmith_stretch/SignalsmithStretch.mjs",
        "../vendor/signalsmith_stretch/signalsmith-stretch.mjs",
        "../vendor/signalsmith_stretch/index.mjs",
        "../vendor/signalsmith_stretch/SignalsmithStretch.js"
    ]
};

let _signalsmithModulePromise = null;

function _nowWallMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
        return performance.now();
    }
    return Date.now();
}

function _hasTimers() {
    return typeof setTimeout === "function" && typeof clearTimeout === "function";
}

function _withTimeout(promise, timeoutMs, onTimeoutValue = { timedOut: true }) {
    if (!promise || typeof promise.then !== "function") {
        return Promise.resolve(promise);
    }
    if (!_hasTimers() || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        return promise;
    }
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(onTimeoutValue);
            }
        }, Math.max(10, Math.round(timeoutMs)));
        promise.then(
            (val) => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    resolve(val);
                }
            },
            (err) => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(err);
                }
            }
        );
    });
}

function _withRejectTimeout(promise, timeoutMs, errMsg = "Operation timed out") {
    if (!promise || typeof promise.then !== "function") {
        return Promise.resolve(promise);
    }
    if (!_hasTimers() || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        return promise;
    }
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error(errMsg));
            }
        }, Math.max(10, Math.round(timeoutMs)));
        promise.then(
            (val) => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    resolve(val);
                }
            },
            (err) => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(err);
                }
            }
        );
    });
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

async function _loadSignalsmithFactory() {
    if (_signalsmithModulePromise) return _signalsmithModulePromise;
    _signalsmithModulePromise = (async () => {
        for (let i = 0; i < SIGNALSMITH_VENDOR_CONFIG.moduleCandidates.length; i++) {
            const candidate = SIGNALSMITH_VENDOR_CONFIG.moduleCandidates[i];
            try {
                const mod = await import(candidate);
                const factory = (mod && (mod.default || mod.SignalsmithStretch)) || null;
                if (typeof factory === "function") {
                    return factory;
                }
            } catch (_) {
                // Try next candidate
            }
        }
        return null;
    })();
    return _signalsmithModulePromise;
}

function _audioBufferToChannelArrays(audioBuffer) {
    if (!audioBuffer || typeof audioBuffer.getChannelData !== "function") return [];
    const numCh = Math.max(1, audioBuffer.numberOfChannels || 1);
    const arrays = [];
    for (let c = 0; c < numCh; c++) {
        // Clone channel slice so transferring or worklet postMessage never detaches AudioBuffer memory
        const chData = audioBuffer.getChannelData(c);
        arrays.push(chData && typeof chData.slice === "function" ? chData.slice(0) : chData);
    }
    return arrays;
}

export class StemTrackPlayer {
    constructor(options = {}) {
        this.ctx = null;
        this.outputNode = null;
        this.masterGain = null;
        this.vocalGainNode = null;
        this.bandGainNode = null;

        // Current song config & decoded AudioBuffers (single-active-song RAM budget!)
        this._loadToken = 0;
        this._playGeneration = 0;
        this.backingConfig = null;
        this._vocalBuffer = null;
        this._bandBuffer = null;
        this._vocalRawBuf = null;
        this._bandRawBuf = null;
        this._vocalUrl = null;
        this._bandUrl = null;
        this._audioOffsetSec = 0.0;
        this._clipEndSec = null;
        this._baseVocalGain = 0.90;
        this._baseBandGain = 0.80;
        this._decodePromise = null;
        this._decodePromiseToken = -1;
        this._prefetchPromise = null;
        this._prefetchToken = -1;

        // Independent vocal & band gain controls
        this._vocalUserEnabled = true;
        this._vocalWaitDuck = false;
        this._vocalSpeakerSafeDuck = false;
        this._vocalCustomDuckFactor = 1.0;
        this._bandDuckFactor = 1.0;

        // Playback & hardware clock anchor state
        this._activeSources = new Set(); // { kind, envGain, source, isStretch, stretchNode, stopAtAudioTime, started, cancelled, playGeneration, bufferDur }
        this._isActive = false;
        this._anchorAudioTime = null;
        this._anchorSongTime = 0;
        this._playingTempo = 1.0;
        this._usingStretchPath = false;
        this._lastObservedAudioCtxTime = null;
        this._lastObservedWallMs = null;
        this._audioClockEverAdvanced = false;
        this._audioClockStalled = false;

        // Stretch node cache & serialized creation promises per active song (Signalsmith Stretch WASM AudioWorklet)
        this._stretchFactory = null;
        this._stretchAvailable = false;
        this._stretchDisabled = false;
        this._stretchNodesByKind = new Map(); // "vocal" | "band" -> stretch instance (tagged with __loadToken & __failed)
        this._stretchInitPromises = new Map(); // "vocal" | "band" -> Promise<stretch>

        // Observable loading status
        this.status = "idle"; // "idle" | "loading" | "ready" | "error"
        this.lastError = null;
        this.onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : null;

        this.stats = {
            loadsStarted: 0,
            loadsCompleted: 0,
            buffersCleared: 0,
            nativeStarts: 0,
            stretchStarts: 0,
            stretchFallbacks: 0,
            catchUpStarts: 0,
            stopAllCalls: 0
        };
    }

    attachContext(ctx, outputNode = null) {
        if (!ctx || typeof ctx.createGain !== "function") return;
        const sameCtx = this.ctx === ctx;
        this.ctx = ctx;
        this.outputNode = outputNode || ctx.destination || null;

        if (!sameCtx || !this.masterGain) {
            this._disposeStretchNodes();
            this._stretchDisabled = false;
            this._lastObservedAudioCtxTime = null;
            this._lastObservedWallMs = null;
            this._audioClockEverAdvanced = false;
            this._audioClockStalled = false;
            this._setupBuses();
            // Trigger decode if loadSong() was called before AudioContext existed
            if (this.backingConfig && (this._vocalUrl || this._bandUrl) && !this._hasAllExpectedBuffers()) {
                this._ensureDecodeStarted(this._loadToken);
            }
        } else if (this.masterGain && this.outputNode) {
            try {
                this.masterGain.disconnect();
            } catch (_) {}
            try {
                this.masterGain.connect(this.outputNode);
            } catch (_) {}
            if (this.backingConfig && (this._vocalUrl || this._bandUrl) && !this._hasAllExpectedBuffers() && this.status !== "error") {
                this._ensureDecodeStarted(this._loadToken);
            }
        }
    }

    _setupBuses() {
        if (!this.ctx) return;
        const now = this.ctx.currentTime || 0;
        this.masterGain = this.ctx.createGain();
        this._setParam(this.masterGain.gain, 1.0, now);

        this.vocalGainNode = this.ctx.createGain();
        this._setParam(this.vocalGainNode.gain, this._computeTargetVocalGain(), now);
        this.vocalGainNode.connect(this.masterGain);

        this.bandGainNode = this.ctx.createGain();
        this._setParam(this.bandGainNode.gain, this._computeTargetBandGain(), now);
        this.bandGainNode.connect(this.masterGain);

        if (this.outputNode) {
            try {
                this.masterGain.connect(this.outputNode);
            } catch (_) {}
        }
    }

    _canFetchInEnvironment() {
        return typeof fetch === "function" && typeof window !== "undefined";
    }

    _canDecodeInEnvironment() {
        return Boolean(
            this.ctx &&
            typeof this.ctx.decodeAudioData === "function" &&
            typeof fetch === "function"
        );
    }

    _canUseStretchWorklet() {
        return Boolean(
            !this._stretchDisabled &&
            typeof window !== "undefined" &&
            typeof AudioWorkletNode === "function" &&
            this.ctx &&
            this.ctx.audioWorklet &&
            typeof this.ctx.audioWorklet.addModule === "function"
        );
    }

    _hasAllExpectedBuffers() {
        const needVocal = Boolean(this._vocalUrl);
        const needBand = Boolean(this._bandUrl);
        if (!needVocal && !needBand) return false;
        if (needVocal && !this._vocalBuffer) return false;
        if (needBand && !this._bandBuffer) return false;
        return true;
    }

    _areStretchNodesReady() {
        if (!this._canUseStretchWorklet()) return true;
        if (this._vocalBuffer) {
            const vn = this._stretchNodesByKind.get("vocal");
            if (!vn || vn.__failed || vn.__loadToken !== this._loadToken) return false;
        }
        if (this._bandBuffer) {
            const bn = this._stretchNodesByKind.get("band");
            if (!bn || bn.__failed || bn.__loadToken !== this._loadToken) return false;
        }
        return true;
    }

    async _resumeContextIfNeeded(timeoutMs = 1500) {
        if (!this.ctx || this.ctx.state !== "suspended" || typeof this.ctx.resume !== "function") {
            return;
        }
        try {
            await _withTimeout(this.ctx.resume(), timeoutMs, null);
        } catch (_) {}
    }

    /**
     * Immediately releases previous decoded AudioBuffers (single-active-song RAM discipline)
     * when switching to a different song, OR reuses already-decoded AudioBuffers instantaneously
     * when switching parts (Solo -> Chords -> Combined) of the exact same song.
     */
    loadSong(backingConfig) {
        this.stopAll();

        if (!backingConfig || typeof backingConfig !== "object") {
            this._loadToken++;
            this._releaseDecodedBuffers();
            this.backingConfig = null;
            this._vocalUrl = null;
            this._bandUrl = null;
            this._audioOffsetSec = 0.0;
            this._clipEndSec = null;
            this.status = "idle";
            this.lastError = null;
            this._emitStateChange();
            return Promise.resolve(this.getState());
        }

        const nextVocalUrl = (typeof backingConfig.vocalStemUrl === "string" && backingConfig.vocalStemUrl.trim())
            ? backingConfig.vocalStemUrl.trim()
            : null;
        const nextBandUrl = (typeof backingConfig.bandStemUrl === "string" && backingConfig.bandStemUrl.trim())
            ? backingConfig.bandStemUrl.trim()
            : null;
        const nextAudioOffset = Number.isFinite(Number(backingConfig.audioOffsetSec))
            ? Number(backingConfig.audioOffsetSec)
            : 0.0;
        const rawClipEnd = backingConfig.clipEndSec;
        const parsedClipEnd = (rawClipEnd !== null && rawClipEnd !== undefined && rawClipEnd !== "")
            ? Number(rawClipEnd)
            : NaN;
        const nextClipEndSec = (Number.isFinite(parsedClipEnd) && parsedClipEnd > 0)
            ? parsedClipEnd
            : null;
        const nextVocalGain = Number.isFinite(Number(backingConfig.vocalGain))
            ? Math.max(0, Math.min(1.5, Number(backingConfig.vocalGain)))
            : 0.90;
        const nextBandGain = Number.isFinite(Number(backingConfig.bandGain))
            ? Math.max(0, Math.min(1.5, Number(backingConfig.bandGain)))
            : 0.80;

        // Instant zero-latency reuse when switching parts of the exact same song (Part 1 <-> Part 2 <-> Part 3)!
        const sameStems = (
            nextVocalUrl === this._vocalUrl &&
            nextBandUrl === this._bandUrl &&
            Boolean(nextVocalUrl || nextBandUrl)
        );
        if (sameStems && (this._hasAllExpectedBuffers() || (this._decodePromise && this._decodePromiseToken === this._loadToken))) {
            this.backingConfig = backingConfig;
            this._audioOffsetSec = nextAudioOffset;
            this._clipEndSec = nextClipEndSec;
            this._baseVocalGain = nextVocalGain;
            this._baseBandGain = nextBandGain;
            this._applyVocalGain(0.02);
            this._applyBandGain(0.02);
            this._emitStateChange();
            if (this._hasAllExpectedBuffers()) {
                return Promise.resolve(this.getState());
            }
            return this._decodePromise || Promise.resolve(this.getState());
        }

        this._loadToken++;
        const token = this._loadToken;
        this._releaseDecodedBuffers();

        this.backingConfig = backingConfig;
        this._vocalUrl = nextVocalUrl;
        this._bandUrl = nextBandUrl;
        this._audioOffsetSec = nextAudioOffset;
        this._clipEndSec = nextClipEndSec;
        this._baseVocalGain = nextVocalGain;
        this._baseBandGain = nextBandGain;

        this._applyVocalGain(0.02);
        this._applyBandGain(0.02);

        if (!this._vocalUrl && !this._bandUrl) {
            this.status = "idle";
            this.lastError = null;
            this._emitStateChange();
            return Promise.resolve(this.getState());
        }

        this.stats.loadsStarted++;
        this.status = "loading";
        this.lastError = null;
        this._emitStateChange();

        if (!this._canDecodeInEnvironment()) {
            // Pre-fetch raw ArrayBuffers even before first user-gesture AudioContext creation
            // so clicking Play decodes immediately with zero network wait!
            if (this._canFetchInEnvironment()) {
                this._prefetchRawStems(token);
            }
            return Promise.resolve(this.getState());
        }

        return this._ensureDecodeStarted(token);
    }

    /**
     * Explicitly frees decoded AudioBuffers on song unload or instrument switch.
     */
    clearBuffers() {
        this._loadToken++;
        this.stopAll();
        this._releaseDecodedBuffers();
        this.backingConfig = null;
        this._vocalUrl = null;
        this._bandUrl = null;
        this._audioOffsetSec = 0.0;
        this._clipEndSec = null;
        this.status = "idle";
        this.lastError = null;
        this._emitStateChange();
    }

    _releaseDecodedBuffers() {
        if (this._vocalBuffer || this._bandBuffer) {
            this.stats.buffersCleared++;
        }
        this._vocalBuffer = null;
        this._bandBuffer = null;
        this._vocalRawBuf = null;
        this._bandRawBuf = null;
        this._decodePromise = null;
        this._decodePromiseToken = -1;
        this._prefetchPromise = null;
        this._prefetchToken = -1;
        this._disposeStretchNodes();
    }

    _disposeStretchNodes() {
        this._stretchInitPromises.clear();
        for (const node of this._stretchNodesByKind.values()) {
            try {
                node.__failed = true;
                if (typeof node.stop === "function") node.stop();
                if (typeof node.dropBuffers === "function") node.dropBuffers();
                if (typeof node.disconnect === "function") node.disconnect();
            } catch (_) {}
        }
        this._stretchNodesByKind.clear();
    }

    _prefetchRawStems(token) {
        if (this._prefetchPromise && this._prefetchToken === token) {
            return this._prefetchPromise;
        }
        this._prefetchToken = token;
        const vUrl = this._vocalUrl;
        const bUrl = this._bandUrl;
        this._prefetchPromise = (async () => {
            const tasks = [];
            if (vUrl) {
                tasks.push(
                    this._fetchArrayBuffer(vUrl)
                        .then((buf) => {
                            if (token === this._loadToken) this._vocalRawBuf = buf;
                        })
                        .catch(() => {})
                );
            }
            if (bUrl) {
                tasks.push(
                    this._fetchArrayBuffer(bUrl)
                        .then((buf) => {
                            if (token === this._loadToken) this._bandRawBuf = buf;
                        })
                        .catch(() => {})
                );
            }
            await Promise.all(tasks);
        })();
        return this._prefetchPromise;
    }

    _ensureDecodeStarted(token) {
        if (this._decodePromise && this._decodePromiseToken === token) {
            return this._decodePromise;
        }
        this._decodePromiseToken = token;
        this._decodePromise = this._decodeCurrentStems(token);
        return this._decodePromise;
    }

    async _decodeCurrentStems(token) {
        if (!this._canDecodeInEnvironment()) {
            return this.getState();
        }
        const ctxRef = this.ctx;
        const vUrl = this._vocalUrl;
        const bUrl = this._bandUrl;
        try {
            // If pre-fetch is in flight for this exact song, let it finish so we avoid duplicate HTTP requests
            if (this._prefetchPromise && this._prefetchToken === token) {
                await this._prefetchPromise;
            }
            if (token !== this._loadToken) return this.getState();

            const tasks = [];
            if (vUrl && !this._vocalBuffer) {
                tasks.push(
                    (async () => {
                        const raw = (token === this._loadToken && this._vocalRawBuf)
                            ? this._vocalRawBuf
                            : await this._fetchArrayBuffer(vUrl);
                        if (token !== this._loadToken) return;
                        const buf = await ctxRef.decodeAudioData(raw.slice(0));
                        if (token === this._loadToken) {
                            this._vocalBuffer = buf;
                            this._vocalRawBuf = null; // Free raw compressed bytes once decoded
                        }
                    })()
                );
            }
            if (bUrl && !this._bandBuffer) {
                tasks.push(
                    (async () => {
                        const raw = (token === this._loadToken && this._bandRawBuf)
                            ? this._bandRawBuf
                            : await this._fetchArrayBuffer(bUrl);
                        if (token !== this._loadToken) return;
                        const buf = await ctxRef.decodeAudioData(raw.slice(0));
                        if (token === this._loadToken) {
                            this._bandBuffer = buf;
                            this._bandRawBuf = null;
                        }
                    })()
                );
            }

            await Promise.all(tasks);
            if (token !== this._loadToken) return this.getState();

            this.status = "ready";
            this.lastError = null;
            this.stats.loadsCompleted++;
            this._emitStateChange();

            // Pre-warm Signalsmith factory lazily in background (non-blocking)
            if (this._canUseStretchWorklet() && !this._stretchFactory) {
                _loadSignalsmithFactory().then((factory) => {
                    if (factory) {
                        this._stretchFactory = factory;
                        this._stretchAvailable = true;
                    }
                }).catch(() => {});
            }

            return this.getState();
        } catch (err) {
            if (token !== this._loadToken) return this.getState();
            this.status = "error";
            this.lastError = err && err.message ? err.message : String(err);
            this._decodePromise = null;
            this._decodePromiseToken = -1;
            this._emitStateChange();
            return this.getState();
        }
    }

    async _fetchArrayBuffer(url) {
        const resolved = _resolveAssetUrl(url);
        const res = await fetch(resolved);
        if (!res || !res.ok) {
            throw new Error(`Failed to fetch stem (${res ? res.status : "no response"}): ${resolved}`);
        }
        const arrBuf = await res.arrayBuffer();
        if (!arrBuf || arrBuf.byteLength === 0) {
            throw new Error(`Empty audio stem payload: ${resolved}`);
        }
        return arrBuf;
    }

    /**
     * Synchronous readiness check used by `GameEngine.play()` to decide whether transport can start immediately
     * or should enter the brief async loading phase.
     */
    isReadyToPlay(tempoMultiplier = 1.0) {
        if (!this._vocalUrl && !this._bandUrl) return true;
        if (!this._canDecodeInEnvironment()) return true; // Headless jsc / pre-fetch mock
        if (this.status === "error") return true; // Never deadlock on broken asset
        if (!this._hasAllExpectedBuffers()) return false;
        const needStretch = Math.abs((tempoMultiplier || 1.0) - 1.0) > 0.002;
        if (needStretch && this._canUseStretchWorklet() && !this._areStretchNodesReady()) {
            return false;
        }
        return true;
    }

    /**
     * Awaits `ctx.resume()`, pending `.m4a` decode, AND (when `tempoMultiplier !== 1.0`) pre-warming
     * `SignalsmithStretch` AudioWorklet nodes so playback starts at exact Bar 1 Beat 1 with zero silent drops.
     * Never rejects — cleanly resolves with `{ ready, timedOut, status, stretchReady }`.
     */
    async ensureReady(timeoutMs = 5000, options = {}) {
        const startWall = _nowWallMs();
        const budgetMs = Number.isFinite(Number(timeoutMs)) ? Math.max(100, Number(timeoutMs)) : 5000;
        const tempoMultiplier = Number.isFinite(Number(options.tempoMultiplier)) ? Number(options.tempoMultiplier) : 1.0;

        if (!this._vocalUrl && !this._bandUrl) {
            return { ready: true, timedOut: false, status: this.status, stretchReady: true };
        }

        const token = this._loadToken;
        await this._resumeContextIfNeeded(Math.min(1500, budgetMs));

        if (!this._canDecodeInEnvironment()) {
            return {
                ready: this.hasAnyDecodedBuffer() || (!this._vocalUrl && !this._bandUrl),
                timedOut: false,
                status: this.status,
                stretchReady: true
            };
        }

        let timedOut = false;
        if (!this._hasAllExpectedBuffers() && this.status !== "error") {
            const remMs = Math.max(100, budgetMs - (_nowWallMs() - startWall));
            const sentinel = { __timedOut: true };
            try {
                const res = await _withTimeout(this._ensureDecodeStarted(token), remMs, sentinel);
                if (res === sentinel) {
                    timedOut = true;
                }
            } catch (_) {}
        }

        if (token !== this._loadToken) {
            return { ready: false, timedOut: false, status: this.status, stretchReady: false };
        }

        // Pre-warm SignalsmithStretch AudioWorklet nodes BEFORE entering transport when tempo !== 1.0
        const needStretch = Math.abs(tempoMultiplier - 1.0) > 0.002;
        if (
            needStretch &&
            !timedOut &&
            this.hasAnyDecodedBuffer() &&
            this._canUseStretchWorklet() &&
            this.ctx &&
            this.ctx.state !== "suspended"
        ) {
            const remMs = Math.max(250, budgetMs - (_nowWallMs() - startWall));
            const warmTasks = [];
            if (this._vocalBuffer) {
                warmTasks.push(this._ensureStretchNode("vocal", this._vocalBuffer, token).catch(() => null));
            }
            if (this._bandBuffer) {
                warmTasks.push(this._ensureStretchNode("band", this._bandBuffer, token).catch(() => null));
            }
            if (warmTasks.length > 0) {
                const sentinel = { __timedOut: true };
                try {
                    const res = await _withTimeout(Promise.all(warmTasks), Math.min(2500, remMs), sentinel);
                    if (res === sentinel) {
                        timedOut = true;
                    }
                } catch (_) {}
            }
        }

        return {
            ready: this.hasAnyDecodedBuffer(),
            timedOut,
            status: this.status,
            stretchReady: this._areStretchNodesReady()
        };
    }

    /**
     * Direct vocal ducking API (accepts boolean `true` = mute / `false` = full, OR numeric factor `0..1`).
     * Always applies a click-free 30 ms ramp on `vocalGainNode`.
     */
    setVocalDuck(mutedOrFactor) {
        if (typeof mutedOrFactor === "boolean") {
            this._vocalCustomDuckFactor = mutedOrFactor ? 0.0 : 1.0;
        } else if (Number.isFinite(Number(mutedOrFactor))) {
            this._vocalCustomDuckFactor = Math.max(0, Math.min(1, Number(mutedOrFactor)));
        }
        this._applyVocalGain(0.03);
        this._emitStateChange();
        return this._computeTargetVocalGain();
    }

    setVocalEnabled(enabled) {
        this._vocalUserEnabled = Boolean(enabled);
        this._applyVocalGain(0.03);
        this._emitStateChange();
        return this._vocalUserEnabled;
    }

    setWaitModeDuck(isWaiting) {
        const next = Boolean(isWaiting);
        if (this._vocalWaitDuck === next) return next;
        this._vocalWaitDuck = next;
        this._applyVocalGain(0.03);
        this._emitStateChange();
        return next;
    }

    setSpeakerSafeDuck(active) {
        const next = Boolean(active);
        if (this._vocalSpeakerSafeDuck === next) return next;
        this._vocalSpeakerSafeDuck = next;
        this._applyVocalGain(0.03);
        this._emitStateChange();
        return next;
    }

    setBandDuck(factorOrMuted) {
        const next = typeof factorOrMuted === "boolean"
            ? (factorOrMuted ? 0.0 : 1.0)
            : (Number.isFinite(Number(factorOrMuted)) ? Math.max(0, Math.min(1, Number(factorOrMuted))) : 1.0);
        this._bandDuckFactor = next;
        this._applyBandGain(0.03);
        return this._bandDuckFactor;
    }

    _computeTargetVocalGain() {
        if (!this._vocalUserEnabled || this._vocalWaitDuck || this._vocalSpeakerSafeDuck) {
            return 0.0;
        }
        return Math.max(0, this._baseVocalGain * this._vocalCustomDuckFactor);
    }

    _computeTargetBandGain() {
        return Math.max(0, this._baseBandGain * this._bandDuckFactor);
    }

    _applyVocalGain(rampSec = 0.03) {
        if (!this.ctx || !this.vocalGainNode || !this.vocalGainNode.gain) return;
        const now = this.ctx.currentTime || 0;
        const target = this._computeTargetVocalGain();
        this._cancelParam(this.vocalGainNode.gain, now);
        const cur = typeof this.vocalGainNode.gain.value === "number" ? this.vocalGainNode.gain.value : target;
        this._setParam(this.vocalGainNode.gain, cur, now);
        this._linRamp(this.vocalGainNode.gain, target, now + Math.max(0.005, rampSec));
    }

    _applyBandGain(rampSec = 0.03) {
        if (!this.ctx || !this.bandGainNode || !this.bandGainNode.gain) return;
        const now = this.ctx.currentTime || 0;
        const target = this._computeTargetBandGain();
        this._cancelParam(this.bandGainNode.gain, now);
        const cur = typeof this.bandGainNode.gain.value === "number" ? this.bandGainNode.gain.value : target;
        this._setParam(this.bandGainNode.gain, cur, now);
        this._linRamp(this.bandGainNode.gain, target, now + Math.max(0.005, rampSec));
    }

    /**
     * Tracks whether `ctx.currentTime` is genuinely advancing on a real hardware audio clock
     * (stays `false` on frozen headless `jsc` mock contexts and detects stalled/suspended clocks
     * so `GameEngine` never pins `currentTime` to 0!).
     */
    _observeAudioClock(nowAudio) {
        if (typeof nowAudio !== "number" || !Number.isFinite(nowAudio)) return;
        const wallMs = _nowWallMs();
        if (this._lastObservedAudioCtxTime !== null) {
            if (nowAudio > this._lastObservedAudioCtxTime + 1e-6) {
                this._audioClockEverAdvanced = true;
                this._audioClockStalled = false;
                this._lastObservedAudioCtxTime = nowAudio;
                this._lastObservedWallMs = wallMs;
                return;
            }
            if (this._lastObservedWallMs !== null && wallMs - this._lastObservedWallMs > 160) {
                this._audioClockStalled = true;
            }
            return;
        }
        this._lastObservedAudioCtxTime = nowAudio;
        this._lastObservedWallMs = wallMs;
    }

    /**
     * Returns `true` ONLY when at least one stem source is actively started & producing audio
     * on a running, non-stalled hardware `AudioContext` clock past the scheduled anchor time.
     */
    isActivelyPlaying() {
        if (!this._isActive || this._anchorAudioTime === null || !this.ctx) {
            return false;
        }
        if (this.ctx.state === "suspended" || this.ctx.state === "closed") {
            return false;
        }
        const nowAudio = this.ctx.currentTime;
        if (typeof nowAudio !== "number" || !Number.isFinite(nowAudio)) {
            return false;
        }
        this._observeAudioClock(nowAudio);
        if (!this._audioClockEverAdvanced || this._audioClockStalled) {
            return false;
        }
        if (nowAudio < this._anchorAudioTime) {
            return false;
        }
        this._pruneFinishedSources();
        for (const rec of this._activeSources) {
            if (!rec.cancelled && rec.started) {
                return true;
            }
        }
        return false;
    }

    /**
     * Returns exact hardware `AudioContext.currentTime`-anchored song time in score seconds
     * ONLY when `isActivelyPlaying()` confirms an audio source is actively advancing,
     * or `null` during count-in, Wait Mode, paused state, pending async init, or stalled/headless mocks.
     */
    getAudioSongTimeSec() {
        if (!this.isActivelyPlaying()) {
            return null;
        }
        const nowAudio = this.ctx.currentTime;
        const elapsedAudio = Math.max(0, nowAudio - this._anchorAudioTime);
        return this._anchorSongTime + elapsedAudio * this._playingTempo;
    }

    getActiveVoiceCount() {
        this._pruneFinishedSources();
        return this._activeSources.size;
    }

    hasAnyDecodedBuffer() {
        return Boolean(this._vocalBuffer || this._bandBuffer);
    }

    getMaxStemDurationSec() {
        const vDur = this._vocalBuffer ? (this._vocalBuffer.duration || 0) : 0;
        const bDur = this._bandBuffer ? (this._bandBuffer.duration || 0) : 0;
        return Math.max(vDur, bDur);
    }

    _getEffectiveEndSec(rawDur) {
        const dur = Math.max(0, Number(rawDur) || 0);
        if (this._clipEndSec === null) return dur;
        return Math.min(dur, Math.max(this._audioOffsetSec, this._clipEndSec));
    }

    _scheduleClipFadeOut(envGain, stopAt, minStartAt) {
        if (!envGain || !envGain.gain || !Number.isFinite(stopAt)) return;
        const fadeStart = Math.max((Number.isFinite(minStartAt) ? minStartAt : 0) + 0.014, stopAt - 0.03);
        if (stopAt <= fadeStart + 0.002) return;
        this._setParam(envGain.gain, 1.0, fadeStart);
        this._expRamp(envGain.gain, 0.0001, stopAt);
    }

    /**
     * Real-time tick invoked from `BackingTrackEngine` at 60 FPS with `backingAudioTime`
     * (already shifted by `audioVisualOffsetSec * tempoMultiplier` for Bluetooth dual-clock sync).
     */
    onTick(backingAudioTime, isPlaying, isWaiting, tempoMultiplier = 1.0) {
        if (!isPlaying || isWaiting) {
            if (this._isActive || this._activeSources.size > 0) {
                this.stopAll();
            }
            return;
        }

        if (!this.ctx || !this.masterGain || !this.hasAnyDecodedBuffer()) {
            return;
        }

        if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
            try { this.ctx.resume(); } catch (_) {}
        }

        const nowAudio = this.ctx.currentTime || 0;
        this._observeAudioClock(nowAudio);
        this._pruneFinishedSources();

        const safeMult = Math.max(0.5, Math.min(1.5, tempoMultiplier || 1.0));
        const effectiveEndSec = this._getEffectiveEndSec(this.getMaxStemDurationSec());

        // Past end of active audio slice (`clipEndSec` or full stem duration) -> cleanly done
        if (backingAudioTime + this._audioOffsetSec >= effectiveEndSec - 0.02) {
            if (this._isActive || this._activeSources.size > 0) {
                this.stopAll();
            }
            return;
        }

        // Exact Bar 1 Downbeat Lock (t = 0.000s):
        // During count-in (t < 0), stay silent until within the 45ms lookahead window of t = 0.000s,
        // then pre-schedule start(nowAudio + (0 - backingAudioTime) / safeMult, audioOffsetSec)!
        const lookaheadScore = 0.045 * safeMult;
        if (backingAudioTime < -lookaheadScore) {
            if (this._isActive || this._activeSources.size > 0) {
                this.stopAll();
            }
            return;
        }

        // CRITICAL SAFETY NET (Normal Bar 1 Entry + Mid-Song Catch-Up!):
        // If playback is active, buffers are ready, and there are ZERO active sources
        // (e.g. buffer finished decoding slightly late, rapid seek/part switch, or prior async init aborted),
        // immediately start playback at `offset = backingAudioTime + audioOffsetSec`!
        const hasActiveSources = this._activeSources.size > 0;
        if (!this._isActive || !hasActiveSources) {
            if (backingAudioTime < 0) {
                const startAudioAt = nowAudio + Math.max(0, (0 - backingAudioTime) / safeMult);
                this._startPlayback(startAudioAt, 0, safeMult);
            } else {
                if (this._isActive && !hasActiveSources) {
                    this.stats.catchUpStarts++;
                }
                this._startPlayback(nowAudio, backingAudioTime, safeMult);
            }
            return;
        }

        // Check for live tempo change while playing
        if (Math.abs(safeMult - this._playingTempo) > 0.002) {
            const curSongTime = this._estimatePlaybackSongTime(nowAudio, backingAudioTime);
            this._reanchorOrRestartForTempo(nowAudio, Math.max(0, curSongTime), safeMult);
            return;
        }

        // Check for seek / jump discontinuity (only when audio clock has moved or song jumped sharply)
        const expectedSongTime = this._estimatePlaybackSongTime(nowAudio, backingAudioTime);
        if (
            this._anchorAudioTime !== null &&
            nowAudio >= this._anchorAudioTime &&
            Math.abs(backingAudioTime - expectedSongTime) > 0.22
        ) {
            this.stopAll();
            if (backingAudioTime >= 0) {
                this._startPlayback(nowAudio, backingAudioTime, safeMult);
            }
        }
    }

    _estimatePlaybackSongTime(nowAudio, fallbackSongTime) {
        if (this._anchorAudioTime === null) return fallbackSongTime;
        if (nowAudio < this._anchorAudioTime) return fallbackSongTime;
        if (!this._audioClockEverAdvanced || this._audioClockStalled) return fallbackSongTime;
        return this._anchorSongTime + (nowAudio - this._anchorAudioTime) * this._playingTempo;
    }

    _reanchorOrRestartForTempo(nowAudio, curSongTime, newTempo) {
        const wantNative = Math.abs(newTempo - 1.0) <= 0.002;
        if (!wantNative && this._usingStretchPath && this._activeSources.size > 0) {
            // Only live-update in place if EVERY active source is an already-started, healthy SignalsmithStretch node
            let allReadyStretch = true;
            for (const rec of this._activeSources) {
                if (
                    rec.cancelled ||
                    !rec.isStretch ||
                    !rec.started ||
                    !rec.stretchNode ||
                    rec.stretchNode.__failed ||
                    typeof rec.stretchNode.schedule !== "function"
                ) {
                    allReadyStretch = false;
                    break;
                }
            }
            if (allReadyStretch) {
                let updatedAll = true;
                for (const rec of this._activeSources) {
                    try {
                        const effectiveEnd = Number.isFinite(rec.effectiveEndSec)
                            ? rec.effectiveEndSec
                            : this._getEffectiveEndSec(rec.bufferDur);
                        const curBufOff = Math.max(0, curSongTime + this._audioOffsetSec);
                        if (curBufOff >= effectiveEnd - 0.01) {
                            updatedAll = false;
                            break;
                        }
                        rec.stretchNode.schedule({
                            outputTime: nowAudio,
                            output: nowAudio,
                            active: true,
                            rate: newTempo,
                            semitones: 0
                        });
                        // Recompute stopAtAudioTime for the new playback rate so slowing down never prunes early
                        // and clipped sections re-queue their exact `{ active: false }` boundary + 30ms fade-out!
                        const remAudioDur = Math.max(0.05, (effectiveEnd - curBufOff) / newTempo);
                        const newStopAt = nowAudio + remAudioDur;
                        rec.stopAtAudioTime = newStopAt;
                        if (rec.isClipped) {
                            rec.stretchNode.schedule({
                                outputTime: newStopAt,
                                output: newStopAt,
                                active: false
                            });
                            if (rec.envGain && rec.envGain.gain) {
                                this._cancelParam(rec.envGain.gain, nowAudio);
                                const curGain = typeof rec.envGain.gain.value === "number"
                                    ? Math.max(0.0001, Math.min(1.0, rec.envGain.gain.value))
                                    : 1.0;
                                this._setParam(rec.envGain.gain, curGain, nowAudio);
                                if (curGain < 0.99) {
                                    this._linRamp(rec.envGain.gain, 1.0, nowAudio + 0.01);
                                }
                                this._scheduleClipFadeOut(rec.envGain, newStopAt, nowAudio);
                            }
                        }
                    } catch (_) {
                        updatedAll = false;
                    }
                }
                if (updatedAll) {
                    this._anchorAudioTime = nowAudio;
                    this._anchorSongTime = curSongTime;
                    this._playingTempo = newTempo;
                    return;
                }
            }
        }

        // Seamless 30ms release + 12ms fade-in restart on the appropriate path
        this.stopAll();
        this._startPlayback(nowAudio, curSongTime, newTempo);
    }

    _startPlayback(startAudioAt, songTimeSec, tempoMultiplier) {
        const playGen = ++this._playGeneration;
        const loadToken = this._loadToken;
        const useNativeBypass = Math.abs(tempoMultiplier - 1.0) <= 0.002;

        this._isActive = true;
        this._anchorAudioTime = startAudioAt;
        this._anchorSongTime = songTimeSec;
        this._playingTempo = tempoMultiplier;

        const bufferOffsetSec = Math.max(0, songTimeSec + this._audioOffsetSec);

        let startedCount = 0;
        if (useNativeBypass || !this._canUseStretchWorklet()) {
            this._usingStretchPath = false;
            startedCount = this._startNativeBypass(startAudioAt, bufferOffsetSec, tempoMultiplier, playGen);
        } else {
            this._usingStretchPath = true;
            startedCount = this._startStretchedPath(startAudioAt, bufferOffsetSec, tempoMultiplier, playGen, loadToken);
        }

        // Never leave `_isActive = true` with 0 active sources if every stem failed or was skipped!
        if (startedCount === 0 && this._activeSources.size === 0) {
            this._isActive = false;
            this._anchorAudioTime = null;
        }
    }

    _startNativeBypass(startAudioAt, bufferOffsetSec, fallbackRate = 1.0, playGen = this._playGeneration) {
        const stems = [
            { kind: "vocal", buffer: this._vocalBuffer, dest: this.vocalGainNode },
            { kind: "band", buffer: this._bandBuffer, dest: this.bandGainNode }
        ];
        let started = 0;
        for (let i = 0; i < stems.length; i++) {
            const { kind, buffer, dest } = stems[i];
            if (this._startNativeBypassForStem(kind, buffer, dest, startAudioAt, bufferOffsetSec, fallbackRate, playGen)) {
                started++;
            }
        }
        return started;
    }

    _startNativeBypassForStem(kind, buffer, dest, startAudioAt, bufferOffsetSec, fallbackRate = 1.0, playGen = this._playGeneration) {
        if (!this.ctx || !buffer || !dest) return false;
        const dur = buffer.duration || 0;
        const effectiveEnd = this._getEffectiveEndSec(dur);
        if (bufferOffsetSec >= effectiveEnd - 0.01) return false;
        if (typeof this.ctx.createBufferSource !== "function") return false;

        const isClipped = this._clipEndSec !== null && effectiveEnd < dur - 0.05;
        const safeRate = Math.max(0.25, fallbackRate);
        const sliceRawDur = Math.max(0.02, effectiveEnd - bufferOffsetSec);
        const audioSliceDur = sliceRawDur / safeRate;
        const remAudioDur = Math.max(0.05, audioSliceDur);
        const stopAt = startAudioAt + remAudioDur;

        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        if (src.playbackRate && fallbackRate !== 1.0) {
            this._setParam(src.playbackRate, fallbackRate, startAudioAt);
        }

        // Dedicated envelope GainNode with 12ms click-free fade-in (+ 30ms fade-out when section-clipped)
        const envGain = this.ctx.createGain();
        this._setParam(envGain.gain, 0.0001, startAudioAt);
        this._linRamp(envGain.gain, 1.0, startAudioAt + 0.012);
        if (isClipped) {
            this._scheduleClipFadeOut(envGain, stopAt, startAudioAt);
        }

        src.connect(envGain);
        envGain.connect(dest);

        try {
            if (isClipped) {
                if (Math.abs(safeRate - 1.0) <= 0.002) {
                    src.start(startAudioAt, bufferOffsetSec, sliceRawDur);
                } else {
                    src.start(startAudioAt, bufferOffsetSec);
                    if (typeof src.stop === "function") {
                        src.stop(stopAt);
                    }
                }
            } else {
                src.start(startAudioAt, bufferOffsetSec);
            }
        } catch (_) {
            try { envGain.disconnect(); } catch (__) {}
            return false;
        }

        const rec = {
            kind,
            envGain,
            source: src,
            isStretch: false,
            stretchNode: null,
            stopAtAudioTime: stopAt,
            bufferDur: dur,
            effectiveEndSec: effectiveEnd,
            isClipped,
            started: true,
            cancelled: false,
            playGeneration: playGen
        };
        this._activeSources.add(rec);
        this.stats.nativeStarts++;
        return true;
    }

    _startStretchedPath(startAudioAt, bufferOffsetSec, tempoMultiplier, playGen, loadToken) {
        const stems = [
            { kind: "vocal", buffer: this._vocalBuffer, dest: this.vocalGainNode },
            { kind: "band", buffer: this._bandBuffer, dest: this.bandGainNode }
        ];

        let launched = 0;
        for (let i = 0; i < stems.length; i++) {
            const { kind, buffer, dest } = stems[i];
            if (!buffer || !dest) continue;
            const dur = buffer.duration || 0;
            const effectiveEnd = this._getEffectiveEndSec(dur);
            if (bufferOffsetSec >= effectiveEnd - 0.01) continue;

            const isClipped = this._clipEndSec !== null && effectiveEnd < dur - 0.05;
            const envGain = this.ctx.createGain();
            this._setParam(envGain.gain, 0.0001, startAudioAt);
            this._linRamp(envGain.gain, 1.0, startAudioAt + 0.012);
            envGain.connect(dest);

            const remAudioDur = Math.max(0.05, (effectiveEnd - bufferOffsetSec) / tempoMultiplier);
            const rec = {
                kind,
                dest,
                buffer,
                envGain,
                source: null,
                isStretch: true,
                stretchNode: null,
                stopAtAudioTime: startAudioAt + remAudioDur,
                bufferDur: dur,
                effectiveEndSec: effectiveEnd,
                isClipped,
                started: false,
                cancelled: false,
                playGeneration: playGen
            };
            this._activeSources.add(rec);
            this.stats.stretchStarts++;
            launched++;

            this._initAndScheduleStretchNode(kind, buffer, rec, startAudioAt, bufferOffsetSec, tempoMultiplier, playGen, loadToken)
                .catch(() => {
                    this._fallbackStemToNative(rec, startAudioAt, bufferOffsetSec, tempoMultiplier, playGen, loadToken);
                });
        }
        return launched;
    }

    _fallbackStemToNative(rec, startAudioAt, bufferOffsetSec, tempoMultiplier, playGen, loadToken) {
        if (rec.cancelled || playGen !== this._playGeneration || loadToken !== this._loadToken) {
            return;
        }
        if (this._activeSources.has(rec)) {
            this._activeSources.delete(rec);
        }
        try {
            if (rec.envGain) rec.envGain.disconnect();
        } catch (_) {}

        this.stats.stretchFallbacks++;
        const now = this.ctx ? (this.ctx.currentTime || 0) : startAudioAt;
        const scheduleAt = Math.max(now, startAudioAt);
        const adjOffset = Math.max(0, bufferOffsetSec + Math.max(0, scheduleAt - startAudioAt) * tempoMultiplier);
        const ok = this._startNativeBypassForStem(rec.kind, rec.buffer, rec.dest, scheduleAt, adjOffset, tempoMultiplier, playGen);
        if (ok) {
            this._usingStretchPath = false;
            if (scheduleAt > startAudioAt + 0.004) {
                this._anchorAudioTime = scheduleAt;
                this._anchorSongTime = Math.max(0, adjOffset - this._audioOffsetSec);
            }
        } else if (this._activeSources.size === 0) {
            this._isActive = false;
            this._anchorAudioTime = null;
        }
    }

    /**
     * Deterministically serializes `SignalsmithStretch` AudioWorklet creation per `(loadToken, kind)`
     * so rapid Play->Pause->Play or part-switching NEVER spawns duplicate/stale nodes or caches a previous song's buffer.
     * Uses `numberOfInputs: 1` (unconnected) so `SignalsmithStretch.mjs`'s `!active` branch NEVER crashes on `inputs.length`!
     */
    async _ensureStretchNode(kind, buffer, loadToken) {
        if (!this.ctx || !buffer || loadToken !== this._loadToken) {
            throw new Error("Stale stretch node request");
        }
        if (this._stretchDisabled) {
            throw new Error("SignalsmithStretch disabled after processor error");
        }

        // Fast path: healthy cached node for this exact song loadToken
        const cached = this._stretchNodesByKind.get(kind);
        if (cached && !cached.__failed && cached.__loadToken === loadToken) {
            return cached;
        }

        // Serialize concurrent creation requests for the same (loadToken, kind)
        const existingPromise = this._stretchInitPromises.get(kind);
        if (existingPromise && existingPromise.__loadToken === loadToken) {
            return existingPromise;
        }

        const initPromise = (async () => {
            // Ensure AudioContext is running BEFORE instantiating the WASM AudioWorklet
            await this._resumeContextIfNeeded(1500);
            if (!this.ctx || loadToken !== this._loadToken) {
                throw new Error("Load token invalidated during resume");
            }
            if (!this._stretchFactory) {
                const factory = await _withRejectTimeout(
                    _loadSignalsmithFactory(),
                    2000,
                    "SignalsmithStretch module load timed out"
                );
                if (factory) {
                    this._stretchFactory = factory;
                    this._stretchAvailable = true;
                }
            }
            if (!this._stretchFactory || loadToken !== this._loadToken) {
                throw new Error("SignalsmithStretch AudioWorklet unavailable");
            }

            const outChannels = Math.max(1, Math.min(2, buffer.numberOfChannels || 1));
            // CRITICAL: Pass `numberOfInputs: 1` (with no input connected -> `inputList[0] === []`)
            // so SignalsmithStretch's `!currentMapSegment.active` branch never throws
            // `TypeError: Cannot read properties of undefined (reading 'length')` and kills the Worklet!
            const stretch = await _withRejectTimeout(
                this._stretchFactory(this.ctx, {
                    numberOfInputs: 1,
                    numberOfOutputs: 1,
                    outputChannelCount: [outChannels],
                    channelCount: outChannels,
                    channelCountMode: "explicit"
                }),
                2500,
                "SignalsmithStretch AudioWorklet init timed out"
            );

            if (loadToken !== this._loadToken) {
                try { if (typeof stretch.disconnect === "function") stretch.disconnect(); } catch (_) {}
                throw new Error("Load token changed during SignalsmithStretch instantiation");
            }

            stretch.__loadToken = loadToken;
            stretch.__failed = false;

            // Automatic recovery if the AudioWorklet processor ever throws at runtime
            stretch.onprocessorerror = () => {
                stretch.__failed = true;
                if (this._stretchNodesByKind.get(kind) === stretch) {
                    this._stretchNodesByKind.delete(kind);
                }
                try { stretch.disconnect(); } catch (_) {}
                this._stretchDisabled = true;
                for (const activeRec of Array.from(this._activeSources)) {
                    if (activeRec.isStretch && activeRec.stretchNode === stretch && !activeRec.cancelled) {
                        const nowA = this.ctx ? (this.ctx.currentTime || 0) : 0;
                        const curSong = this._estimatePlaybackSongTime(nowA, this._anchorSongTime);
                        const curOff = Math.max(0, curSong + this._audioOffsetSec);
                        this._fallbackStemToNative(
                            activeRec,
                            nowA,
                            curOff,
                            this._playingTempo,
                            activeRec.playGeneration,
                            this._loadToken
                        );
                    }
                }
            };

            if (typeof stretch.addBuffers === "function") {
                await _withRejectTimeout(
                    stretch.addBuffers(_audioBufferToChannelArrays(buffer)),
                    2500,
                    "SignalsmithStretch addBuffers timed out"
                );
            }

            if (loadToken !== this._loadToken) {
                try {
                    if (typeof stretch.dropBuffers === "function") stretch.dropBuffers();
                    if (typeof stretch.disconnect === "function") stretch.disconnect();
                } catch (_) {}
                throw new Error("Load token changed during SignalsmithStretch addBuffers");
            }

            this._stretchNodesByKind.set(kind, stretch);
            return stretch;
        })().finally(() => {
            if (this._stretchInitPromises.get(kind) === initPromise) {
                this._stretchInitPromises.delete(kind);
            }
        });

        initPromise.__loadToken = loadToken;
        this._stretchInitPromises.set(kind, initPromise);
        return initPromise;
    }

    async _initAndScheduleStretchNode(kind, buffer, rec, startAudioAt, bufferOffsetSec, tempoMultiplier, playGen, loadToken) {
        if (!this.ctx || rec.cancelled || playGen !== this._playGeneration || loadToken !== this._loadToken) return;

        // Synchronous fast path when stretch node was already pre-warmed by ensureReady()
        let stretch = this._stretchNodesByKind.get(kind);
        if (!stretch || stretch.__failed || stretch.__loadToken !== loadToken) {
            stretch = await this._ensureStretchNode(kind, buffer, loadToken);
        }

        if (!this.ctx || rec.cancelled || playGen !== this._playGeneration || loadToken !== this._loadToken) return;
        if (!stretch || stretch.__failed) {
            throw new Error("SignalsmithStretch node failed");
        }

        rec.stretchNode = stretch;

        try { stretch.disconnect(); } catch (_) {}
        if (typeof stretch.connect === "function") {
            stretch.connect(rec.envGain);
        }

        const now = this.ctx.currentTime || 0;
        // SignalsmithStretch internally compensates both inputLatencySeconds and outputLatencySeconds
        // inside process(), so scheduling directly at `startAudioAt` emerges at exact speaker time
        // `startAudioAt` (< 5 ms phase error vs SF3 band & playhead), while `actualOffset` compensates
        // any async worklet initialization delay.
        const scheduleAt = Math.max(now, startAudioAt);
        const actualOffset = Math.max(0, bufferOffsetSec + Math.max(0, scheduleAt - startAudioAt) * tempoMultiplier);
        const dur = buffer.duration || 0;
        const effectiveEnd = this._getEffectiveEndSec(dur);
        if (actualOffset >= effectiveEnd - 0.01) {
            rec.cancelled = true;
            this._activeSources.delete(rec);
            try { if (rec.envGain) rec.envGain.disconnect(); } catch (_) {}
            return;
        }
        const isClipped = this._clipEndSec !== null && effectiveEnd < dur - 0.05;
        const stopAt = scheduleAt + Math.max(0.05, (effectiveEnd - actualOffset) / tempoMultiplier);

        if (now > startAudioAt + 0.005 && rec.envGain && rec.envGain.gain) {
            this._cancelParam(rec.envGain.gain, now);
            this._setParam(rec.envGain.gain, 0.0001, now);
            this._linRamp(rec.envGain.gain, 1.0, now + 0.012);
        }
        if (isClipped) {
            this._scheduleClipFadeOut(rec.envGain, stopAt, scheduleAt);
        }

        if (typeof stretch.schedule === "function") {
            stretch.schedule({
                outputTime: scheduleAt,
                output: scheduleAt,
                active: true,
                input: actualOffset,
                rate: tempoMultiplier,
                semitones: 0
            });
            if (isClipped) {
                stretch.schedule({
                    outputTime: stopAt,
                    output: stopAt,
                    active: false
                });
            }
        } else if (typeof stretch.start === "function") {
            stretch.start(scheduleAt, actualOffset, undefined, tempoMultiplier, 0);
            if (isClipped && typeof stretch.stop === "function") {
                stretch.stop(stopAt);
            }
        }

        rec.started = true;
        rec.effectiveEndSec = effectiveEnd;
        rec.isClipped = isClipped;
        rec.stopAtAudioTime = stopAt;

        if (scheduleAt > startAudioAt + 0.004 && playGen === this._playGeneration) {
            this._anchorAudioTime = scheduleAt;
            this._anchorSongTime = Math.max(0, actualOffset - this._audioOffsetSec);
        }
    }

    /**
     * Exact 30 ms exponential fade-out of all active stem playback voices.
     * Guarantees `getActiveVoiceCount() === 0` immediately on return.
     */
    stopAll() {
        this.stats.stopAllCalls++;
        this._playGeneration++;
        this._isActive = false;
        this._anchorAudioTime = null;

        if (this._activeSources.size === 0) {
            return;
        }

        const now = this.ctx ? (this.ctx.currentTime || 0) : 0;
        for (const rec of this._activeSources) {
            rec.cancelled = true;
            rec.started = false;
            if (rec.envGain && rec.envGain.gain) {
                try {
                    const cur = typeof rec.envGain.gain.value === "number"
                        ? Math.max(0.0001, rec.envGain.gain.value)
                        : 1.0;
                    this._cancelParam(rec.envGain.gain, now);
                    this._setParam(rec.envGain.gain, cur, now);
                    this._expRamp(rec.envGain.gain, 0.0001, now + 0.03);
                } catch (_) {}
            }
            if (rec.source && typeof rec.source.stop === "function") {
                try {
                    rec.source.stop(now + 0.035);
                } catch (_) {}
            }
            if (rec.isStretch && rec.stretchNode && !rec.stretchNode.__failed) {
                try {
                    if (typeof rec.stretchNode.schedule === "function") {
                        rec.stretchNode.schedule({ outputTime: now + 0.035, output: now + 0.035, active: false });
                    } else if (typeof rec.stretchNode.stop === "function") {
                        rec.stretchNode.stop(now + 0.035);
                    }
                } catch (_) {}
            }
        }
        this._activeSources.clear();
    }

    _pruneFinishedSources() {
        if (!this.ctx || this._activeSources.size === 0) return;
        const now = this.ctx.currentTime || 0;
        for (const rec of this._activeSources) {
            if (Number.isFinite(rec.stopAtAudioTime) && now >= rec.stopAtAudioTime + 0.05) {
                this._activeSources.delete(rec);
            }
        }
    }

    getState() {
        return {
            status: this.status,
            error: this.lastError,
            hasVocalStem: Boolean(this._vocalUrl),
            hasBandStem: Boolean(this._bandUrl),
            vocalReady: Boolean(this._vocalBuffer),
            bandReady: Boolean(this._bandBuffer),
            vocalDurationSec: this._vocalBuffer ? (this._vocalBuffer.duration || 0) : 0,
            bandDurationSec: this._bandBuffer ? (this._bandBuffer.duration || 0) : 0,
            audioOffsetSec: this._audioOffsetSec,
            clipEndSec: this._clipEndSec,
            vocalUserEnabled: this._vocalUserEnabled,
            vocalWaitDuck: this._vocalWaitDuck,
            vocalSpeakerSafeDuck: this._vocalSpeakerSafeDuck,
            vocalEffectiveGain: this._computeTargetVocalGain(),
            isPlaying: this._isActive,
            isActivelyPlaying: this.isActivelyPlaying(),
            usingStretchPath: this._usingStretchPath,
            stretchReady: this._areStretchNodesReady(),
            activeVoices: this.getActiveVoiceCount()
        };
    }

    _emitStateChange() {
        if (typeof this.onStateChange === "function") {
            try {
                this.onStateChange(this.getState());
            } catch (_) {}
        }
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
}
