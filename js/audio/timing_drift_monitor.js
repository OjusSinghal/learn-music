/**
 * TimingDriftMonitor — Real-Time Flow-Mode Systematic Timing Drift Detector
 *
 * Monitors evaluated Flow-mode hit offsets (signed `dt = hitTime - expectedTime`)
 * across Piano, Ukulele, Guitar, and Vocal to detect when a player is landing
 * *consistently* late or *consistently* early — the hallmark of uncalibrated
 * Bluetooth earbuds or a stale audio-latency offset.
 *
 * Key design guarantees:
 *  - Pure headless-safe ES module (zero required browser globals).
 *  - Never pauses or interrupts playback; emits a calm recommendation payload.
 *  - Wait Mode is strictly ignored (timing is not clock-evaluated).
 *  - Deduplicates multi-note chords & 4/6-string strums into ONE musical event
 *    (using `chordGroupId` or 55 ms onset clustering, anchored on earliest
 *    string onset for strums so slow 95–125 ms strum sweeps never bias late).
 *  - Tempo-normalized to wall-clock milliseconds so Bluetooth earbud latency
 *    reads consistently across 0.5×–1.25× practice speeds.
 *  - Robust against sporadic mistakes, rhythmic micro-timing, and random jitter
 *    via directional consistency ratio, zero strong opposite outliers, and MAD.
 */

export const TIMING_DRIFT_DEFAULTS = Object.freeze({
    windowSize: 8,
    minEvents: 5,
    minEventAbsMs: 110,
    minMedianAbsMs: 145,
    minSameSignRatio: 0.8,
    maxMadMs: 120,
    chordMergeWindowSec: 0.055,
    dismissCooldownMs: 90000,
    dismissCooldownEvents: 8,
    recoveryMaxAbsMs: 90,
    recoveryMinEvents: 4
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

function _median(values) {
    if (!Array.isArray(values) || values.length === 0) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[mid];
    return (sorted[mid - 1] + sorted[mid]) * 0.5;
}

function _computeEffectiveDeltaMs(deltasMs, isStrum) {
    if (!Array.isArray(deltasMs) || deltasMs.length === 0) return 0;
    if (deltasMs.length === 1) return deltasMs[0];
    if (isStrum) {
        // Earliest struck string onset mirrors NoteEvaluator._getStrumAnchorHitTime
        // and prevents natural 95–125 ms strum sweep stagger from biasing late.
        let minVal = deltasMs[0];
        for (let i = 1; i < deltasMs.length; i++) {
            if (deltasMs[i] < minVal) minVal = deltasMs[i];
        }
        return minVal;
    }
    return _median(deltasMs);
}

export class TimingDriftMonitor {
    constructor(options = {}) {
        const cfg = { ...TIMING_DRIFT_DEFAULTS, ...(options || {}) };

        this.windowSize = Math.max(3, Math.round(cfg.windowSize));
        this.minEvents = Math.max(3, Math.min(this.windowSize, Math.round(cfg.minEvents)));
        this.minEventAbsMs = Math.max(40, Number(cfg.minEventAbsMs) || TIMING_DRIFT_DEFAULTS.minEventAbsMs);
        this.minMedianAbsMs = Math.max(this.minEventAbsMs, Number(cfg.minMedianAbsMs) || TIMING_DRIFT_DEFAULTS.minMedianAbsMs);
        this.minSameSignRatio = _clamp(Number(cfg.minSameSignRatio) || TIMING_DRIFT_DEFAULTS.minSameSignRatio, 0.55, 1.0);
        this.maxMadMs = Math.max(30, Number(cfg.maxMadMs) || TIMING_DRIFT_DEFAULTS.maxMadMs);
        this.chordMergeWindowSec = Math.max(0.01, Number(cfg.chordMergeWindowSec) || TIMING_DRIFT_DEFAULTS.chordMergeWindowSec);
        this.dismissCooldownMs = Math.max(0, Number(cfg.dismissCooldownMs) || 0);
        this.dismissCooldownEvents = Math.max(0, Math.round(Number(cfg.dismissCooldownEvents) || 0));
        this.recoveryMaxAbsMs = Math.max(20, Number(cfg.recoveryMaxAbsMs) || TIMING_DRIFT_DEFAULTS.recoveryMaxAbsMs);
        this.recoveryMinEvents = Math.max(2, Math.round(Number(cfg.recoveryMinEvents) || TIMING_DRIFT_DEFAULTS.recoveryMinEvents));

        this.onDriftDetected = typeof options.onDriftDetected === "function" ? options.onDriftDetected : null;
        this.onRecover = typeof options.onRecover === "function" ? options.onRecover : null;
        this.onDismiss = typeof options.onDismiss === "function" ? options.onDismiss : null;
        this.onReset = typeof options.onReset === "function" ? options.onReset : null;

        this._events = [];
        this._eventSeq = 0;
        this.activeAlert = null;
        this._eventsSinceAlert = 0;
        this._cooldownUntilMs = 0;
        this._cooldownEventsRemaining = 0;
        this._lastResetReason = null;
        this._lastCalibrationMs = 0;
    }

    /**
     * Records a single evaluated Flow-mode hit and returns drift evaluation status.
     *
     * @param {Object} sample
     * @param {number} [sample.expectedTime] - Expected score note time (seconds)
     * @param {number} [sample.timingDeltaSec] - Signed `hitTime - expectedTime` in song seconds (+ late, - early)
     * @param {number} [sample.deltaMs] - Optional fallback signed delta in ms if `timingDeltaSec` omitted
     * @param {string} [sample.mode="flow"] - Practice mode ("flow" | "wait"); Wait Mode is strictly ignored
     * @param {string|null} [sample.chordGroupId] - Shared ID across strings of one chord strum
     * @param {boolean} [sample.isStrum=false] - True for strummed chord notes
     * @param {string|null} [sample.instrument] - "piano" | "ukulele" | "guitar" | "vocal"
     * @param {string|null} [sample.quality] - "perfect" | "good" | "early" | "late"
     * @param {number} [sample.tempoMultiplier=1.0] - Active tempo speed (0.25..2.0)
     * @param {number} [sample.nowMs] - Optional monotonic clock timestamp in ms (for deterministic tests)
     */
    recordHit(sample) {
        if (!sample || typeof sample !== "object") {
            return { triggered: false, recovered: false, ignored: true, reason: "invalid_sample", alert: this.activeAlert };
        }

        const mode = typeof sample.mode === "string" ? sample.mode.trim().toLowerCase() : "flow";
        if (mode !== "flow") {
            return { triggered: false, recovered: false, ignored: true, reason: "non_flow_mode", alert: this.activeAlert };
        }

        let rawDeltaSec = null;
        if (typeof sample.timingDeltaSec === "number" && Number.isFinite(sample.timingDeltaSec)) {
            rawDeltaSec = sample.timingDeltaSec;
        } else if (typeof sample.deltaMs === "number" && Number.isFinite(sample.deltaMs)) {
            rawDeltaSec = sample.deltaMs / 1000;
        }
        if (rawDeltaSec === null) {
            return { triggered: false, recovered: false, ignored: true, reason: "missing_delta", alert: this.activeAlert };
        }

        const tempoMult = _clamp(
            typeof sample.tempoMultiplier === "number" && Number.isFinite(sample.tempoMultiplier)
                ? sample.tempoMultiplier
                : 1.0,
            0.25,
            2.0
        );
        const wallDeltaMs = _clamp((rawDeltaSec / tempoMult) * 1000, -1200, 1200);
        const nowMs = (typeof sample.nowMs === "number" && Number.isFinite(sample.nowMs)) ? sample.nowMs : _nowMs();
        const expectedTime = (typeof sample.expectedTime === "number" && Number.isFinite(sample.expectedTime))
            ? sample.expectedTime
            : null;
        const chordGroupId = (typeof sample.chordGroupId === "string" && sample.chordGroupId.trim())
            ? sample.chordGroupId.trim()
            : null;
        const isStrum = Boolean(sample.isStrum || chordGroupId);
        const instrument = typeof sample.instrument === "string" && sample.instrument.trim()
            ? sample.instrument.trim().toLowerCase()
            : null;

        // Deduplicate simultaneous notes belonging to the same strum/chord beat
        let matchedEvent = null;
        for (let i = this._events.length - 1; i >= 0; i--) {
            const ev = this._events[i];
            if (chordGroupId && ev.chordGroupId && ev.chordGroupId === chordGroupId) {
                matchedEvent = ev;
                break;
            }
            if (
                expectedTime !== null &&
                ev.expectedTime !== null &&
                Math.abs(expectedTime - ev.expectedTime) <= this.chordMergeWindowSec
            ) {
                matchedEvent = ev;
                break;
            }
        }

        let isNewEvent = false;
        if (matchedEvent) {
            matchedEvent.deltasMs.push(wallDeltaMs);
            if (isStrum) matchedEvent.isStrum = true;
            if (chordGroupId && !matchedEvent.chordGroupId) matchedEvent.chordGroupId = chordGroupId;
            if (instrument && !matchedEvent.instrument) matchedEvent.instrument = instrument;
            matchedEvent.effectiveDeltaMs = _computeEffectiveDeltaMs(matchedEvent.deltasMs, matchedEvent.isStrum);
            matchedEvent.hitCount = matchedEvent.deltasMs.length;
            matchedEvent.updatedAtMs = nowMs;
        } else {
            isNewEvent = true;
            matchedEvent = {
                id: ++this._eventSeq,
                chordGroupId,
                expectedTime,
                isStrum,
                instrument,
                deltasMs: [wallDeltaMs],
                effectiveDeltaMs: wallDeltaMs,
                hitCount: 1,
                timestampMs: nowMs,
                updatedAtMs: nowMs
            };
            this._events.push(matchedEvent);
            if (this._events.length > this.windowSize) {
                this._events.splice(0, this._events.length - this.windowSize);
            }
            if (this._cooldownEventsRemaining > 0) {
                this._cooldownEventsRemaining--;
            }
            if (this.activeAlert) {
                this._eventsSinceAlert++;
            }
        }

        const stats = this._computeWindowStats();

        // If an alert is already visible, check whether the player's timing recovered cleanly
        if (this.activeAlert) {
            if (isNewEvent && this._eventsSinceAlert >= this.recoveryMinEvents) {
                const recentSlice = this._events.slice(-this.recoveryMinEvents).map((e) => e.effectiveDeltaMs);
                const recentMedianAbs = Math.abs(_median(recentSlice));
                if (recentMedianAbs <= this.recoveryMaxAbsMs) {
                    const prev = this.activeAlert;
                    this.activeAlert = null;
                    this._eventsSinceAlert = 0;
                    if (this.onRecover) {
                        try { this.onRecover(prev, stats); } catch (_) {}
                    }
                    return { triggered: false, recovered: true, event: matchedEvent, alert: null, stats };
                }
            }
            return { triggered: false, recovered: false, event: matchedEvent, alert: this.activeAlert, stats };
        }

        // Respect dismissal cooldown
        if (this.isInCooldown(nowMs)) {
            return { triggered: false, recovered: false, inCooldown: true, event: matchedEvent, alert: null, stats };
        }

        // Evaluate whether the sliding window shows consistent systematic drift
        if (stats.isConsistentDrift) {
            const alert = this._buildAlertPayload(stats, instrument, nowMs);
            this.activeAlert = alert;
            this._eventsSinceAlert = 0;
            if (this.onDriftDetected) {
                try { this.onDriftDetected(alert); } catch (_) {}
            }
            return { triggered: true, recovered: false, event: matchedEvent, alert, stats };
        }

        return { triggered: false, recovered: false, event: matchedEvent, alert: null, stats };
    }

    isInCooldown(nowMs = _nowMs()) {
        return nowMs < this._cooldownUntilMs || this._cooldownEventsRemaining > 0;
    }

    dismiss(nowMs = _nowMs()) {
        const hadAlert = Boolean(this.activeAlert);
        const prev = this.activeAlert;
        this.activeAlert = null;
        this._events = [];
        this._eventsSinceAlert = 0;
        const safeNow = (typeof nowMs === "number" && Number.isFinite(nowMs)) ? nowMs : _nowMs();
        this._cooldownUntilMs = safeNow + this.dismissCooldownMs;
        this._cooldownEventsRemaining = this.dismissCooldownEvents;
        if (this.onDismiss) {
            try { this.onDismiss(prev, { hadAlert, cooldownUntilMs: this._cooldownUntilMs }); } catch (_) {}
        }
        return hadAlert;
    }

    reset(options = {}) {
        const opts = typeof options === "string" ? { reason: options } : (options || {});
        const reason = typeof opts.reason === "string" && opts.reason.trim() ? opts.reason.trim() : "manual";
        const clearCooldown = opts.clearCooldown !== undefined ? Boolean(opts.clearCooldown) : true;
        const hadAlert = Boolean(this.activeAlert);

        this._events = [];
        this._eventsSinceAlert = 0;
        this.activeAlert = null;
        this._lastResetReason = reason;

        if (clearCooldown) {
            this._cooldownUntilMs = 0;
            this._cooldownEventsRemaining = 0;
        }

        if (this.onReset) {
            try { this.onReset(reason, hadAlert); } catch (_) {}
        }
        return hadAlert;
    }

    onCalibrationApplied(profile = null, nowMs = _nowMs()) {
        this._lastCalibrationMs = (typeof nowMs === "number" && Number.isFinite(nowMs)) ? nowMs : _nowMs();
        return this.reset({ reason: "calibration", clearCooldown: true, profile });
    }

    _computeWindowStats() {
        const n = this._events.length;
        if (n === 0) {
            return {
                eventCount: 0,
                medianDeltaMs: 0,
                absMedianMs: 0,
                madMs: 0,
                direction: null,
                sameSignCount: 0,
                oppositeStrongCount: 0,
                consistencyRatio: 0,
                isConsistentDrift: false
            };
        }

        const deltas = this._events.map((e) => e.effectiveDeltaMs);
        const medianDeltaMs = _median(deltas);
        const absMedianMs = Math.abs(medianDeltaMs);
        const deviations = deltas.map((d) => Math.abs(d - medianDeltaMs));
        const madMs = _median(deviations);

        const direction = medianDeltaMs > 0 ? "late" : (medianDeltaMs < 0 ? "early" : null);
        let sameSignCount = 0;
        let oppositeStrongCount = 0;

        if (direction === "late") {
            for (let i = 0; i < deltas.length; i++) {
                if (deltas[i] >= this.minEventAbsMs) sameSignCount++;
                else if (deltas[i] <= -this.minEventAbsMs) oppositeStrongCount++;
            }
        } else if (direction === "early") {
            for (let i = 0; i < deltas.length; i++) {
                if (deltas[i] <= -this.minEventAbsMs) sameSignCount++;
                else if (deltas[i] >= this.minEventAbsMs) oppositeStrongCount++;
            }
        }

        const consistencyRatio = n > 0 ? sameSignCount / n : 0;
        const allowedMadMs = Math.max(this.maxMadMs, absMedianMs * 0.55);
        const isConsistentDrift = Boolean(
            direction &&
            n >= this.minEvents &&
            absMedianMs >= this.minMedianAbsMs &&
            consistencyRatio >= this.minSameSignRatio &&
            oppositeStrongCount === 0 &&
            madMs <= allowedMadMs
        );

        return {
            eventCount: n,
            medianDeltaMs: Math.round(medianDeltaMs),
            absMedianMs: Math.round(absMedianMs),
            madMs: Math.round(madMs),
            direction,
            sameSignCount,
            oppositeStrongCount,
            consistencyRatio,
            isConsistentDrift
        };
    }

    _buildAlertPayload(stats, instrument, nowMs) {
        const direction = stats.direction === "early" ? "early" : "late";
        const absMs = Math.max(1, Math.round(stats.absMedianMs));
        const signedMs = direction === "late" ? absMs : -absMs;
        const headline = direction === "late"
            ? "Notes landing consistently late"
            : "Notes landing consistently early";
        const detail = direction === "late"
            ? `Averaging ~${absMs} ms late. Using Bluetooth earbuds? Sync audio latency for tighter timing.`
            : `Averaging ~${absMs} ms early. Check Audio Sync if your earbuds or latency offset changed.`;

        return {
            direction,
            medianDeltaMs: signedMs,
            absMedianMs: absMs,
            eventCount: stats.eventCount,
            sameSignCount: stats.sameSignCount,
            consistencyRatio: Number(stats.consistencyRatio.toFixed(3)),
            madMs: stats.madMs,
            instrument: instrument || null,
            recommendedAction: "sync_earbuds",
            headline,
            detail,
            timestampMs: nowMs
        };
    }

    getState(nowMs = _nowMs()) {
        return {
            activeAlert: this.activeAlert ? { ...this.activeAlert } : null,
            eventCount: this._events.length,
            events: this._events.map((e) => ({
                id: e.id,
                chordGroupId: e.chordGroupId,
                expectedTime: e.expectedTime,
                isStrum: e.isStrum,
                hitCount: e.hitCount,
                effectiveDeltaMs: Math.round(e.effectiveDeltaMs)
            })),
            inCooldown: this.isInCooldown(nowMs),
            cooldownUntilMs: this._cooldownUntilMs,
            cooldownEventsRemaining: this._cooldownEventsRemaining,
            lastResetReason: this._lastResetReason,
            stats: this._computeWindowStats()
        };
    }
}
