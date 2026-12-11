/**
 * TempoAssistMonitor — Real-Time Flow-Mode Slow-Down Tempo Suggestion Monitor
 *
 * Monitors evaluated Flow-mode musical events across Piano, Ukulele, Guitar, and Vocal
 * to detect when an actively playing student is missing more than half (> 50%) of recent
 * events, calmly suggesting a −25% tempo step so their hands/voice can lock in comfortably.
 *
 * Key design guarantees:
 *  - Pure headless-safe ES module (guards localStorage, window, performance).
 *  - Never pauses or interrupts playback; emits a calm suggestion payload.
 *  - Flow Mode only (Wait Mode is strictly ignored).
 *  - Deduplicates simultaneous chord / multi-string strum notes (same chordGroupId or
 *    within 55 ms) into ONE musical event so missing a 6-string Guitar strum counts as 1 event.
 *  - Passive-listening guard: never triggers while `hasUserAttempt === false` (requires at least
 *    one hit, unmatched wrong-pitch strike, or voiced vocal frame since play/seek/load).
 *  - Respects minimum tempo floor (`max(0.25, 25 / baseBpm)`) and per-song suppression persisted
 *    in localStorage under `music_learner_tempo_assist_suppressed_v1`.
 */

export const TEMPO_ASSIST_STORAGE_KEY = "music_learner_tempo_assist_suppressed_v1";

export const TEMPO_ASSIST_DEFAULTS = Object.freeze({
    windowSize: 10,
    minEvaluatedEvents: 6,
    wrongRatioThreshold: 0.50,
    chordMergeWindowSec: 0.055,
    slowDownFactor: 0.75,
    minMultiplier: 0.25,
    minBpm: 25,
    minFloorMargin: 0.02,
    acceptCooldownMs: 25000,
    acceptCooldownEvents: 6,
    keepCooldownMs: 90000,
    keepCooldownEvents: 10
});

function _nowMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
        return performance.now();
    }
    return Date.now();
}

function _clamp(val, min, max) {
    if (!Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
}

function _normalizeSongKey(songKey) {
    if (songKey === null || songKey === undefined) return "";
    const s = String(songKey).trim();
    return s;
}

function _getSafeStorage(customStorage = null) {
    if (customStorage && typeof customStorage.getItem === "function" && typeof customStorage.setItem === "function") {
        return customStorage;
    }
    try {
        if (typeof localStorage !== "undefined" && localStorage !== null) {
            return localStorage;
        }
        if (typeof window !== "undefined" && window && window.localStorage) {
            return window.localStorage;
        }
    } catch (_) {
        // Ignore restricted storage contexts
    }
    return null;
}

export class TempoAssistMonitor {
    constructor(options = {}) {
        const cfg = { ...TEMPO_ASSIST_DEFAULTS, ...(options || {}) };

        this.windowSize = Math.max(3, Math.round(Number(cfg.windowSize) || TEMPO_ASSIST_DEFAULTS.windowSize));
        this.minEvaluatedEvents = Math.max(
            2,
            Math.min(this.windowSize, Math.round(Number(cfg.minEvaluatedEvents) || TEMPO_ASSIST_DEFAULTS.minEvaluatedEvents))
        );
        this.wrongRatioThreshold = _clamp(
            Number.isFinite(Number(cfg.wrongRatioThreshold)) ? Number(cfg.wrongRatioThreshold) : TEMPO_ASSIST_DEFAULTS.wrongRatioThreshold,
            0.25,
            0.95
        );
        this.chordMergeWindowSec = Math.max(0.01, Number(cfg.chordMergeWindowSec) || TEMPO_ASSIST_DEFAULTS.chordMergeWindowSec);
        this.slowDownFactor = _clamp(Number(cfg.slowDownFactor) || TEMPO_ASSIST_DEFAULTS.slowDownFactor, 0.5, 0.95);
        this.minMultiplier = _clamp(Number(cfg.minMultiplier) || TEMPO_ASSIST_DEFAULTS.minMultiplier, 0.15, 0.75);
        this.minBpm = Math.max(15, Math.round(Number(cfg.minBpm) || TEMPO_ASSIST_DEFAULTS.minBpm));
        this.minFloorMargin = Math.max(0, Number.isFinite(Number(cfg.minFloorMargin)) ? Number(cfg.minFloorMargin) : TEMPO_ASSIST_DEFAULTS.minFloorMargin);
        this.acceptCooldownMs = Math.max(0, Number(cfg.acceptCooldownMs) || 0);
        this.acceptCooldownEvents = Math.max(0, Math.round(Number(cfg.acceptCooldownEvents) || 0));
        this.keepCooldownMs = Math.max(0, Number(cfg.keepCooldownMs) || 0);
        this.keepCooldownEvents = Math.max(0, Math.round(Number(cfg.keepCooldownEvents) || 0));

        this.storageKey = (typeof options.storageKey === "string" && options.storageKey.trim())
            ? options.storageKey.trim()
            : TEMPO_ASSIST_STORAGE_KEY;
        this._customStorage = options.storage !== undefined ? options.storage : null;

        this.onAlert = typeof options.onAlert === "function"
            ? options.onAlert
            : (typeof options.onSuggest === "function" ? options.onSuggest : null);
        this.onClear = typeof options.onClear === "function" ? options.onClear : null;

        this._events = [];
        this._eventSeq = 0;
        this.hasUserAttempt = false;
        this.activeAlert = null;
        this._cooldownUntilMs = 0;
        this._cooldownEventsRemaining = 0;
        this._suppressedSongs = new Set();

        this._loadSuppressedSongs();
    }

    /**
     * Computes the −25% slow-down target BPM & multiplier respecting the floor
     * (`max(0.25, 25 / max(25, baseBpm))`).
     */
    static computeSlowDownTarget(baseBpm, tempoMultiplier, opts = null) {
        const minMultFloor = (opts && Number.isFinite(opts.minMultiplier)) ? opts.minMultiplier : TEMPO_ASSIST_DEFAULTS.minMultiplier;
        const minBpmFloor = (opts && Number.isFinite(opts.minBpm)) ? opts.minBpm : TEMPO_ASSIST_DEFAULTS.minBpm;
        const factor = (opts && Number.isFinite(opts.slowDownFactor)) ? opts.slowDownFactor : TEMPO_ASSIST_DEFAULTS.slowDownFactor;
        const floorMargin = (opts && Number.isFinite(opts.minFloorMargin)) ? opts.minFloorMargin : TEMPO_ASSIST_DEFAULTS.minFloorMargin;

        const safeBaseBpm = Math.max(
            minBpmFloor,
            Number.isFinite(Number(baseBpm)) && Number(baseBpm) > 0 ? Number(baseBpm) : 100
        );
        const safeMult = _clamp(
            Number.isFinite(Number(tempoMultiplier)) ? Number(tempoMultiplier) : 1.0,
            minMultFloor,
            2.0
        );
        const minMult = Math.max(minMultFloor, minBpmFloor / Math.max(minBpmFloor, safeBaseBpm));
        const nextMultiplier = Math.max(minMult, Number((safeMult * factor).toFixed(4)));
        const currentBpm = Math.round(safeBaseBpm * safeMult);
        const nextBpm = Math.max(minBpmFloor, Math.round(safeBaseBpm * nextMultiplier));
        const canSlowDown = (safeMult > minMult + floorMargin) && (nextBpm < currentBpm);

        return {
            baseBpm: safeBaseBpm,
            minMult,
            currentMultiplier: Number(safeMult.toFixed(4)),
            nextMultiplier,
            currentBpm,
            nextBpm,
            canSlowDown
        };
    }

    _loadSuppressedSongs() {
        const storage = _getSafeStorage(this._customStorage);
        if (!storage) return;
        try {
            const raw = storage.getItem(this.storageKey);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                for (let i = 0; i < parsed.length; i++) {
                    const key = _normalizeSongKey(parsed[i]);
                    if (key) this._suppressedSongs.add(key);
                }
            }
        } catch (_) {
            // Ignore malformed storage entries
        }
    }

    _saveSuppressedSongs() {
        const storage = _getSafeStorage(this._customStorage);
        if (!storage) return;
        try {
            storage.setItem(this.storageKey, JSON.stringify(Array.from(this._suppressedSongs)));
        } catch (_) {
            // Ignore storage quota / privacy errors
        }
    }

    /**
     * Marks that the player is actively attempting notes (hit, wrong-pitch strike,
     * or voiced vocal frame) so passive listening never triggers slow-down suggestions.
     */
    recordUserAttempt() {
        this.hasUserAttempt = true;
        return true;
    }

    isInCooldown(nowMs = _nowMs()) {
        const safeNow = (typeof nowMs === "number" && Number.isFinite(nowMs)) ? nowMs : _nowMs();
        return safeNow < this._cooldownUntilMs || this._cooldownEventsRemaining > 0;
    }

    isSongSuppressed(songKey) {
        const key = _normalizeSongKey(songKey);
        return Boolean(key && this._suppressedSongs.has(key));
    }

    suppressForSong(songKey) {
        const key = _normalizeSongKey(songKey);
        const hadAlert = Boolean(this.activeAlert);
        if (key) {
            this._suppressedSongs.add(key);
            this._saveSuppressedSongs();
        }
        this._events = [];
        this.activeAlert = null;
        if (hadAlert && this.onClear) {
            try { this.onClear({ reason: "suppressed", songKey: key || null }); } catch (_) {}
        }
        return Boolean(key);
    }

    clearActiveAlert() {
        const hadAlert = Boolean(this.activeAlert);
        this.activeAlert = null;
        return hadAlert;
    }

    acceptSlowDown(nowMs = _nowMs()) {
        const hadAlert = Boolean(this.activeAlert);
        const safeNow = (typeof nowMs === "number" && Number.isFinite(nowMs)) ? nowMs : _nowMs();
        this._events = [];
        this.activeAlert = null;
        this._cooldownUntilMs = safeNow + this.acceptCooldownMs;
        this._cooldownEventsRemaining = this.acceptCooldownEvents;
        if (hadAlert && this.onClear) {
            try { this.onClear({ reason: "applied" }); } catch (_) {}
        }
        return hadAlert;
    }

    keepTempo(nowMs = _nowMs()) {
        const hadAlert = Boolean(this.activeAlert);
        const safeNow = (typeof nowMs === "number" && Number.isFinite(nowMs)) ? nowMs : _nowMs();
        this._events = [];
        this.activeAlert = null;
        this._cooldownUntilMs = safeNow + this.keepCooldownMs;
        this._cooldownEventsRemaining = this.keepCooldownEvents;
        if (hadAlert && this.onClear) {
            try { this.onClear({ reason: "keep" }); } catch (_) {}
        }
        return hadAlert;
    }

    reset({ clearCooldown = false } = {}) {
        const hadAlert = Boolean(this.activeAlert);
        this._events = [];
        this.hasUserAttempt = false;
        this.activeAlert = null;
        if (clearCooldown) {
            this._cooldownUntilMs = 0;
            this._cooldownEventsRemaining = 0;
        }
        return hadAlert;
    }

    _upsertEvent({ songTime, chordGroupId, nowMs, outcome }) {
        const t = (typeof songTime === "number" && Number.isFinite(songTime)) ? songTime : null;
        const groupId = (typeof chordGroupId === "string" && chordGroupId.trim()) ? chordGroupId.trim() : null;

        let matched = null;
        for (let i = this._events.length - 1; i >= 0; i--) {
            const ev = this._events[i];
            if (groupId && ev.chordGroupId && ev.chordGroupId === groupId) {
                matched = ev;
                break;
            }
            if (t !== null && ev.time !== null && Math.abs(t - ev.time) <= this.chordMergeWindowSec) {
                matched = ev;
                break;
            }
        }

        let isNewEvent = false;
        if (matched) {
            if (outcome === "hit") matched.hitCount++;
            else matched.missCount++;
            if (groupId && !matched.chordGroupId) matched.chordGroupId = groupId;
            if (t !== null && matched.time === null) matched.time = t;
            matched.updatedAtMs = nowMs;
        } else {
            isNewEvent = true;
            matched = {
                id: ++this._eventSeq,
                time: t,
                chordGroupId: groupId,
                hitCount: outcome === "hit" ? 1 : 0,
                missCount: outcome === "miss" ? 1 : 0,
                createdAtMs: nowMs,
                updatedAtMs: nowMs
            };
            this._events.push(matched);
            if (this._events.length > this.windowSize) {
                this._events.splice(0, this._events.length - this.windowSize);
            }
            if (this._cooldownEventsRemaining > 0) {
                this._cooldownEventsRemaining--;
            }
        }

        return { event: matched, isNewEvent };
    }

    _computeWindowStats() {
        const totalCount = this._events.length;
        let wrongCount = 0;
        for (let i = 0; i < totalCount; i++) {
            const ev = this._events[i];
            if (ev.missCount > ev.hitCount || ev.hitCount === 0) {
                wrongCount++;
            }
        }
        const wrongRatio = totalCount > 0 ? wrongCount / totalCount : 0;
        return {
            wrongCount,
            totalCount,
            wrongRatio: Number(wrongRatio.toFixed(4)),
            isMajorityWrong: totalCount >= this.minEvaluatedEvents && wrongRatio > this.wrongRatioThreshold
        };
    }

    recordHit(sample = {}) {
        if (!sample || typeof sample !== "object") {
            return { triggered: false, ignored: true, reason: "invalid_sample", alert: this.activeAlert };
        }
        const mode = typeof sample.mode === "string" ? sample.mode.trim().toLowerCase() : "flow";
        if (mode !== "flow") {
            return { triggered: false, ignored: true, reason: "non_flow_mode", alert: this.activeAlert };
        }

        this.hasUserAttempt = true;
        const nowMs = (typeof sample.nowMs === "number" && Number.isFinite(sample.nowMs)) ? sample.nowMs : _nowMs();
        const songTime = Number.isFinite(sample.songTime)
            ? sample.songTime
            : (Number.isFinite(sample.expectedTime) ? sample.expectedTime : (Number.isFinite(sample.time) ? sample.time : null));
        const chordGroupId = sample.chordGroupId || null;

        const { event } = this._upsertEvent({ songTime, chordGroupId, nowMs, outcome: "hit" });
        const stats = this._computeWindowStats();
        return { triggered: false, ignored: false, event, alert: this.activeAlert, stats };
    }

    recordMiss(sample = {}) {
        if (!sample || typeof sample !== "object") {
            return { triggered: false, ignored: true, reason: "invalid_sample", alert: this.activeAlert };
        }
        const mode = typeof sample.mode === "string" ? sample.mode.trim().toLowerCase() : "flow";
        if (mode !== "flow") {
            return { triggered: false, ignored: true, reason: "non_flow_mode", alert: this.activeAlert };
        }

        // Passive-listening guard: do not accumulate or trigger until player makes an active attempt
        if (!this.hasUserAttempt) {
            return {
                triggered: false,
                ignored: true,
                reason: "passive_listening",
                alert: this.activeAlert,
                stats: this._computeWindowStats()
            };
        }

        const nowMs = (typeof sample.nowMs === "number" && Number.isFinite(sample.nowMs)) ? sample.nowMs : _nowMs();
        const songTime = Number.isFinite(sample.songTime)
            ? sample.songTime
            : (Number.isFinite(sample.expectedTime) ? sample.expectedTime : (Number.isFinite(sample.time) ? sample.time : null));
        const chordGroupId = sample.chordGroupId || null;
        const songKey = _normalizeSongKey(sample.songKey) || "default";

        const { event } = this._upsertEvent({ songTime, chordGroupId, nowMs, outcome: "miss" });
        const stats = this._computeWindowStats();

        if (this.activeAlert) {
            return { triggered: false, ignored: false, reason: "already_active", event, alert: this.activeAlert, stats };
        }

        if (this.isSongSuppressed(songKey)) {
            return { triggered: false, ignored: false, reason: "song_suppressed", event, alert: null, stats };
        }

        if (this.isInCooldown(nowMs)) {
            return { triggered: false, ignored: false, reason: "in_cooldown", event, alert: null, stats };
        }

        if (!stats.isMajorityWrong) {
            return { triggered: false, ignored: false, reason: "below_threshold", event, alert: null, stats };
        }

        const target = TempoAssistMonitor.computeSlowDownTarget(
            sample.baseBpm,
            sample.tempoMultiplier,
            {
                minMultiplier: this.minMultiplier,
                minBpm: this.minBpm,
                slowDownFactor: this.slowDownFactor,
                minFloorMargin: this.minFloorMargin
            }
        );

        if (!target.canSlowDown) {
            return { triggered: false, ignored: false, reason: "at_tempo_floor", event, alert: null, stats };
        }

        const payload = {
            songKey,
            currentBpm: target.currentBpm,
            nextBpm: target.nextBpm,
            currentMultiplier: target.currentMultiplier,
            nextMultiplier: target.nextMultiplier,
            wrongCount: stats.wrongCount,
            totalCount: stats.totalCount,
            wrongRatio: stats.wrongRatio
        };
        this.activeAlert = payload;

        if (this.onAlert) {
            try { this.onAlert({ ...payload }); } catch (_) {}
        }

        return { triggered: true, ignored: false, event, alert: { ...payload }, payload: { ...payload }, stats };
    }

    getState(nowMs = _nowMs()) {
        return {
            hasUserAttempt: this.hasUserAttempt,
            activeAlert: this.activeAlert ? { ...this.activeAlert } : null,
            eventCount: this._events.length,
            events: this._events.map((e) => ({
                id: e.id,
                time: e.time,
                chordGroupId: e.chordGroupId,
                hitCount: e.hitCount,
                missCount: e.missCount,
                isWrong: e.missCount > e.hitCount || e.hitCount === 0
            })),
            inCooldown: this.isInCooldown(nowMs),
            cooldownUntilMs: this._cooldownUntilMs,
            cooldownEventsRemaining: this._cooldownEventsRemaining,
            suppressedSongs: Array.from(this._suppressedSongs),
            stats: this._computeWindowStats()
        };
    }
}
