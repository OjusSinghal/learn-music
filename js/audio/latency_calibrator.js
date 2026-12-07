/**
 * Acoustic Loopback & Tap-to-Beat Latency Calibration Engine
 * ==========================================================
 * Zero-dependency, headless-safe ES module providing:
 * 1. Platform latency baselines, presets, and Hardware Round-Trip -> A/V + Mic split math.
 * 2. Hann-tapered log sine-sweep chirp synthesis (900 -> 4500 Hz) and pure-JS Radix-2 FFT
 *    analytic (Hilbert-envelope) normalized cross-correlation with parabolic sub-sample
 *    interpolation and out-of-band noise-floor SNR validation.
 * 3. Multi-pulse median + MAD outlier rejection and confidence classification.
 * 4. `AudioLatencyStore`: per-output-route localStorage persistence with automatic
 *    Bluetooth connect/disconnect switching (Browser & Android route parity).
 * 5. `AcousticLoopbackCalibrator`: sample-accurate calibration on `mic.getAudioContext()`
 *    sharing the exact hardware clock as `AudioWorkletGlobalScope.currentFrame`, with a
 *    400 ms -36 dBFS A2DP wake-up carrier followed by 7 chirps spaced 520 ms apart.
 * 6. `TapBeatCalibrator`: pure 8-beat tap-to-beat timing analyzer (mic-free fallback).
 */

import { isLikelyBluetoothDeviceLabel } from "./mic.js";

export const LATENCY_STORAGE_KEY = "music_learner_audio_latency_v1";

export const DEFAULT_PLATFORM_BASELINES = Object.freeze({
    desktopInputPlusDisplayMs: 38,
    androidInputPlusDisplayMs: 60,
    defaultDspLatencyMs: 42
});

export const LATENCY_PRESETS = Object.freeze({
    speakers_wired: Object.freeze({
        id: "speakers_wired",
        label: "Speakers / Wired (0 ms)",
        shortLabel: "Speakers / Wired",
        description: "Laptop speakers or wired headphones (0 ms offset)",
        enabled: false,
        audioVisualOffsetMs: 0,
        micRoundTripMs: 0,
        dspLatencyMs: 0
    }),
    bluetooth_earbuds: Object.freeze({
        id: "bluetooth_earbuds",
        label: "Bluetooth Earbuds (~160 ms)",
        shortLabel: "Bluetooth",
        description: "Typical Bluetooth A2DP earbuds (160 ms visual lead, 200 ms round-trip)",
        enabled: true,
        audioVisualOffsetMs: 160,
        micRoundTripMs: 200,
        dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs
    }),
    calibrated: Object.freeze({
        id: "calibrated",
        label: "Calibrated",
        shortLabel: "Calibrated",
        description: "Measured acoustic loopback or tap-to-beat latency profile",
        enabled: true,
        audioVisualOffsetMs: 0,
        micRoundTripMs: 0,
        dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs
    }),
    custom: Object.freeze({
        id: "custom",
        label: "Custom",
        shortLabel: "Custom",
        description: "Manually fine-tuned audio/visual and microphone offset",
        enabled: true,
        audioVisualOffsetMs: 0,
        micRoundTripMs: 0,
        dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs
    })
});

function _clamp(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
}

function _round1(val) {
    return Math.round(val * 10) / 10;
}

function _toFiniteNum(val) {
    if (val === null || val === undefined || val === "" || typeof val === "boolean") {
        return NaN;
    }
    const n = Number(val);
    return Number.isFinite(n) ? n : NaN;
}

function _median(values) {
    if (!Array.isArray(values) || values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    if ((sorted.length & 1) === 1) return sorted[mid];
    return 0.5 * (sorted[mid - 1] + sorted[mid]);
}

function _stdDev(values) {
    if (!Array.isArray(values) || values.length <= 1) return 0;
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[i];
    const mean = sum / values.length;
    let varSum = 0;
    for (let i = 0; i < values.length; i++) {
        const d = values[i] - mean;
        varSum += d * d;
    }
    return Math.sqrt(varSum / values.length);
}

function _detectIsAndroid(opts = {}) {
    if (typeof opts.isAndroid === "boolean") return opts.isAndroid;
    if (typeof opts.platform === "string") {
        const p = opts.platform.toLowerCase();
        if (p === "android") return true;
        if (p === "desktop" || p === "macos" || p === "windows" || p === "linux" || p === "web") return false;
    }
    if (typeof window !== "undefined" && window && window.LearnMusicAndroid) {
        return true;
    }
    if (typeof navigator !== "undefined" && navigator && typeof navigator.userAgent === "string") {
        return /android/i.test(navigator.userAgent);
    }
    return false;
}

function _slugifyRouteName(name) {
    const slug = String(name || "")
        .toLowerCase()
        .replace(/^default\s*[-:]\s*/i, "")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return slug.slice(0, 48);
}

function _nextPowerOfTwo(n) {
    let p = 1;
    while (p < n) p <<= 1;
    return p;
}

// Cached bit-reversal and twiddle tables per FFT size for fast, exact Float64 Radix-2 FFTs
const _fftCache = new Map();

function _getFftPlan(size) {
    let plan = _fftCache.get(size);
    if (plan) return plan;

    const bits = Math.round(Math.log2(size));
    const bitRev = new Int32Array(size);
    for (let i = 0; i < size; i++) {
        let x = i;
        let r = 0;
        for (let b = 0; b < bits; b++) {
            r = (r << 1) | (x & 1);
            x >>= 1;
        }
        bitRev[i] = r;
    }

    const fwdCos = new Map();
    const fwdSin = new Map();
    for (let len = 2; len <= size; len <<= 1) {
        const half = len >> 1;
        const cosArr = new Float64Array(half);
        const sinArr = new Float64Array(half);
        const ang = (-2 * Math.PI) / len;
        for (let k = 0; k < half; k++) {
            cosArr[k] = Math.cos(ang * k);
            sinArr[k] = Math.sin(ang * k);
        }
        fwdCos.set(len, cosArr);
        fwdSin.set(len, sinArr);
    }

    plan = { size, bitRev, fwdCos, fwdSin };
    // Keep cache bounded so varied sample rates never bloat memory
    if (_fftCache.size >= 8) {
        const oldestKey = _fftCache.keys().next().value;
        _fftCache.delete(oldestKey);
    }
    _fftCache.set(size, plan);
    return plan;
}

function _fftInPlace(re, im, inverse = false) {
    const n = re.length;
    const plan = _getFftPlan(n);
    const rev = plan.bitRev;

    for (let i = 0; i < n; i++) {
        const j = rev[i];
        if (i < j) {
            const tr = re[i];
            const ti = im[i];
            re[i] = re[j];
            im[i] = im[j];
            re[j] = tr;
            im[j] = ti;
        }
    }

    const sign = inverse ? -1 : 1;
    for (let len = 2; len <= n; len <<= 1) {
        const half = len >> 1;
        const cosArr = plan.fwdCos.get(len);
        const sinArr = plan.fwdSin.get(len);

        for (let start = 0; start < n; start += len) {
            for (let k = 0; k < half; k++) {
                const idxA = start + k;
                const idxB = idxA + half;
                const br = re[idxB];
                const bi = im[idxB];
                const wr = cosArr[k];
                const wi = sign * sinArr[k];

                const tr = br * wr - bi * wi;
                const ti = br * wi + bi * wr;

                re[idxB] = re[idxA] - tr;
                im[idxB] = im[idxA] - ti;
                re[idxA] += tr;
                im[idxA] += ti;
            }
        }
    }

    if (inverse) {
        const invN = 1 / n;
        for (let i = 0; i < n; i++) {
            re[i] *= invN;
            im[i] *= invN;
        }
    }
}

/**
 * Splits a measured hardware round-trip loopback latency (`L_RT,hw = L_out + L_in,hw`)
 * into visual A/V scheduling lead (`Δ_AV = L_out - L_disp`) and microphone scoring
 * round-trip parameters.
 */
export function computeLatencySplit(roundTripHwMs, opts = {}) {
    const isAndroid = _detectIsAndroid(opts);
    const defaultInDisp = isAndroid
        ? DEFAULT_PLATFORM_BASELINES.androidInputPlusDisplayMs
        : DEFAULT_PLATFORM_BASELINES.desktopInputPlusDisplayMs;

    const estimatedInputPlusDisplayMs = Number.isFinite(opts.estimatedInputPlusDisplayMs)
        ? Math.round(_clamp(opts.estimatedInputPlusDisplayMs, 0, 180))
        : defaultInDisp;

    const dspLatencyMs = Number.isFinite(opts.dspLatencyMs)
        ? Math.round(_clamp(opts.dspLatencyMs, 0, 120))
        : DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs;

    const rtClamped = _round1(_clamp(Number(roundTripHwMs) || 0, 0, 600));
    const audioVisualOffsetMs = Math.round(_clamp(rtClamped - estimatedInputPlusDisplayMs, 0, 450));
    const micRoundTripMs = Math.round(_clamp(rtClamped, 0, 600));

    return {
        roundTripHwMs: rtClamped,
        audioVisualOffsetMs,
        micRoundTripMs,
        dspLatencyMs,
        estimatedInputPlusDisplayMs
    };
}

/**
 * Generates a Hann-tapered logarithmic sine-sweep chirp (`f0 -> f1`) suitable for
 * high-SNR matched-filter acoustic loopback measurement above instrument HPFs.
 */
export function generateCalibrationChirp(sampleRate = 48000, durationSec = 0.025, f0 = 900, f1 = 4500) {
    const sr = Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 48000;
    const dur = _clamp(durationSec, 0.005, 0.25);
    const len = Math.max(16, Math.round(sr * dur));
    const out = new Float32Array(len);

    const safeF0 = Math.max(100, Math.min(f0, sr * 0.4));
    const safeF1 = Math.max(safeF0 * 1.1, Math.min(f1, sr * 0.45));
    const logRatio = Math.log(safeF1 / safeF0);
    const phaseScale = (2 * Math.PI * safeF0 * dur) / logRatio;
    const denom = Math.max(1, len - 1);
    const amplitude = 0.72;

    for (let i = 0; i < len; i++) {
        const t = i / sr;
        const frac = i / denom;
        const hann = 0.5 * (1 - Math.cos(2 * Math.PI * frac));
        const phase = phaseScale * (Math.exp((t / dur) * logRatio) - 1);
        out[i] = amplitude * hann * Math.sin(phase);
    }

    return out;
}

/**
 * Computes exact sub-sample lag in milliseconds between a transmitted chirp (`emitFrame`)
 * and a recorded microphone capture (`recordedSamples` starting at `recordStartFrame`)
 * using a pure-JS Radix-2 FFT analytic (Hilbert-envelope) normalized cross-correlation.
 *
 * Analytic-envelope matched filtering is immune to acoustic polarity inversions and
 * arbitrary speaker/earbud phase shifts while achieving sub-millisecond accuracy.
 */
export function correlatePulseLagMs(
    recordedSamples,
    recordStartFrame,
    chirpSamples,
    emitFrame,
    sampleRate = 48000,
    opts = {}
) {
    const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000;
    const searchMinMs = Number.isFinite(opts.searchMinMs) ? opts.searchMinMs : 0;
    const searchMaxMs = Number.isFinite(opts.searchMaxMs) ? opts.searchMaxMs : 460;
    const minSnr = Number.isFinite(opts.minSnr) ? opts.minSnr : 4.5;
    const minScore = Number.isFinite(opts.minScore) ? opts.minScore : 0.12;
    const minRms = Number.isFinite(opts.minRms) ? opts.minRms : 1e-4;

    if (!recordedSamples || !chirpSamples || recordedSamples.length === 0 || chirpSamples.length === 0) {
        return {
            ok: false,
            lagMs: null,
            lagSamples: null,
            peakScore: 0,
            noiseFloor: 0,
            snr: 0,
            snrDb: -Infinity,
            peakIndex: -1,
            signalRms: 0
        };
    }

    const N = recordedSamples.length;
    const M = chirpSamples.length;
    if (N < M) {
        return {
            ok: false,
            lagMs: null,
            lagSamples: null,
            peakScore: 0,
            noiseFloor: 0,
            snr: 0,
            snrDb: -Infinity,
            peakIndex: -1,
            signalRms: 0
        };
    }

    const emitOffset = emitFrame - recordStartFrame;
    const minLagSamples = Math.floor((searchMinMs / 1000) * sr);
    const maxLagSamples = Math.ceil((searchMaxMs / 1000) * sr);
    const kMin = Math.max(0, Math.floor(emitOffset + minLagSamples));
    const kMax = Math.min(N - M, Math.ceil(emitOffset + maxLagSamples));

    if (kMax < kMin) {
        return {
            ok: false,
            lagMs: null,
            lagSamples: null,
            peakScore: 0,
            noiseFloor: 0,
            snr: 0,
            snrDb: -Infinity,
            peakIndex: -1,
            signalRms: 0
        };
    }

    // Chirp energy
    let chirpEnergy = 0;
    for (let i = 0; i < M; i++) {
        chirpEnergy += chirpSamples[i] * chirpSamples[i];
    }
    if (chirpEnergy <= 1e-12) {
        return {
            ok: false,
            lagMs: null,
            lagSamples: null,
            peakScore: 0,
            noiseFloor: 0,
            snr: 0,
            snrDb: -Infinity,
            peakIndex: -1,
            signalRms: 0
        };
    }

    // Prefix sum of squared recording samples for O(1) sliding window energy
    const prefixSq = new Float64Array(N + 1);
    for (let i = 0; i < N; i++) {
        const s = recordedSamples[i];
        prefixSq[i + 1] = prefixSq[i] + s * s;
    }

    // Zero-padded linear FFT cross-correlation: L >= N + M avoids circular wrap-around
    const fftLen = _nextPowerOfTwo(N + M);
    const xRe = new Float64Array(fftLen);
    const xIm = new Float64Array(fftLen);
    const cRe = new Float64Array(fftLen);
    const cIm = new Float64Array(fftLen);

    for (let i = 0; i < N; i++) xRe[i] = recordedSamples[i];
    for (let i = 0; i < M; i++) cRe[i] = chirpSamples[i];

    _fftInPlace(xRe, xIm, false);
    _fftInPlace(cRe, cIm, false);

    // Analytic cross-correlation spectrum: Y_a[u] = H[u] * (X[u] * conj(C[u]))
    const half = fftLen >> 1;
    for (let u = 0; u < fftLen; u++) {
        if (u > half) {
            xRe[u] = 0;
            xIm[u] = 0;
            continue;
        }
        const xr = xRe[u];
        const xi = xIm[u];
        const cr = cRe[u];
        const ci = cIm[u];
        const scale = (u === 0 || u === half) ? 1 : 2;
        xRe[u] = scale * (xr * cr + xi * ci);
        xIm[u] = scale * (xi * cr - xr * ci);
    }

    _fftInPlace(xRe, xIm, true);

    // Compute mean local energy across search range for noise-floor regularization
    let sumWinEnergy = 0;
    const searchCount = kMax - kMin + 1;
    for (let k = kMin; k <= kMax; k++) {
        sumWinEnergy += Math.max(0, prefixSq[k + M] - prefixSq[k]);
    }
    const meanWinEnergy = sumWinEnergy / Math.max(1, searchCount);
    const epsEnergy = Math.max(1e-10, meanWinEnergy * 0.02);

    // Normalized analytic matched-filter envelope score across [kMin..kMax]
    const scores = new Float64Array(searchCount);
    let bestScore = -1;
    let bestOffset = 0;

    for (let k = kMin; k <= kMax; k++) {
        const env = Math.hypot(xRe[k], xIm[k]);
        const winEnergy = Math.max(0, prefixSq[k + M] - prefixSq[k]);
        const norm = Math.sqrt(chirpEnergy * (winEnergy + epsEnergy));
        const sc = norm > 1e-12 ? (env / norm) : 0;
        const idx = k - kMin;
        scores[idx] = sc;
        if (sc > bestScore) {
            bestScore = sc;
            bestOffset = idx;
        }
    }

    const bestK = kMin + bestOffset;
    const bestWinEnergy = Math.max(0, prefixSq[bestK + M] - prefixSq[bestK]);
    const signalRms = Math.sqrt(bestWinEnergy / M);

    // Sub-sample parabolic peak interpolation on normalized analytic envelope
    let delta = 0;
    if (bestOffset > 0 && bestOffset < searchCount - 1) {
        const y0 = scores[bestOffset - 1];
        const y1 = scores[bestOffset];
        const y2 = scores[bestOffset + 1];
        const denom = y0 - 2 * y1 + y2;
        if (Math.abs(denom) > 1e-12) {
            delta = _clamp((0.5 * (y0 - y2)) / denom, -0.5, 0.5);
        }
    }

    const refinedK = bestK + delta;
    const lagSamples = refinedK - emitOffset;
    const lagMs = (lagSamples / sr) * 1000;

    // Out-of-band noise floor excluding a guard region around the detected chirp peak
    const guardSamples = Math.max(M, Math.round(0.02 * sr));
    let noiseSqSum = 0;
    let noiseCount = 0;
    for (let idx = 0; idx < searchCount; idx++) {
        if (Math.abs(idx - bestOffset) <= guardSamples) continue;
        const sc = scores[idx];
        noiseSqSum += sc * sc;
        noiseCount++;
    }
    const noiseFloor = noiseCount > 0
        ? Math.sqrt(noiseSqSum / noiseCount)
        : Math.max(1e-4, bestScore * 0.25);

    const snr = bestScore / Math.max(noiseFloor, 1e-6);
    const snrDb = 20 * Math.log10(Math.max(snr, 1e-6));
    const ok = Boolean(
        signalRms >= minRms &&
        snr >= minSnr &&
        bestScore >= minScore &&
        lagMs >= searchMinMs - 1.5 &&
        lagMs <= searchMaxMs + 1.5
    );

    return {
        ok,
        lagMs: Math.round(lagMs * 100) / 100,
        lagSamples: Math.round(lagSamples * 100) / 100,
        peakScore: Math.round(bestScore * 10000) / 10000,
        noiseFloor: Math.round(noiseFloor * 10000) / 10000,
        snr: Math.round(snr * 100) / 100,
        snrDb: _round1(snrDb),
        peakIndex: bestK,
        signalRms: Math.round(signalRms * 100000) / 100000
    };
}

/**
 * Aggregates multi-pulse loopback correlations: filters low-SNR detections,
 * applies MAD outlier rejection, and reports median round-trip latency, jitter,
 * and confidence tier (`high` | `medium` | `low`).
 */
export function analyzeLoopbackResults(pulseResults, opts = {}) {
    const list = Array.isArray(pulseResults) ? pulseResults : [];
    const totalPulses = list.length;
    const minSnr = Number.isFinite(opts.minSnr) ? opts.minSnr : 4.5;
    const minValidPulses = Number.isFinite(opts.minValidPulses) ? opts.minValidPulses : 3;

    const candidates = list.filter((p) => {
        if (!p || p.ok === false) return false;
        if (!Number.isFinite(p.lagMs)) return false;
        if (p.snr !== undefined && p.snr !== null && (!Number.isFinite(p.snr) || p.snr < minSnr)) {
            return false;
        }
        return true;
    });

    if (candidates.length === 0) {
        return {
            ok: false,
            roundTripHwMs: null,
            jitterMs: null,
            madMs: null,
            stdMs: null,
            meanSnr: 0,
            confidence: "low",
            validPulses: 0,
            totalPulses,
            inliers: [],
            rejectedCount: totalPulses,
            error: "No calibration chirps were detected clearly. Hold one earbud 1–3 cm from the microphone and increase volume slightly."
        };
    }

    // MAD outlier rejection when enough pulses exist to estimate robust spread
    let inliers = candidates;
    if (candidates.length >= 4) {
        const rawLags = candidates.map((p) => p.lagMs);
        const initMed = _median(rawLags);
        const absDevs = rawLags.map((v) => Math.abs(v - initMed));
        const initMad = _median(absDevs);
        const threshold = Math.max(18, 3.5 * 1.4826 * initMad);
        const filtered = candidates.filter((p) => Math.abs(p.lagMs - initMed) <= threshold);
        if (filtered.length >= Math.min(minValidPulses, candidates.length)) {
            inliers = filtered;
        }
    }

    const lags = inliers.map((p) => p.lagMs);
    const medianMs = _median(lags);
    const madRaw = _median(lags.map((v) => Math.abs(v - medianMs)));
    const madMs = 1.4826 * madRaw;
    const stdMs = _stdDev(lags);
    const jitterMs = _round1(stdMs);
    const validPulses = inliers.length;

    let snrSum = 0;
    let snrCnt = 0;
    for (let i = 0; i < inliers.length; i++) {
        if (Number.isFinite(inliers[i].snr)) {
            snrSum += inliers[i].snr;
            snrCnt++;
        }
    }
    const meanSnr = snrCnt > 0 ? _round1(snrSum / snrCnt) : 0;

    let confidence = "low";
    if (validPulses >= 4 && jitterMs <= 8 && (snrCnt === 0 || meanSnr >= 7)) {
        confidence = "high";
    } else if (validPulses >= 3 && jitterMs <= 20 && (snrCnt === 0 || meanSnr >= minSnr)) {
        confidence = "medium";
    }

    const ok = validPulses >= minValidPulses;
    return {
        ok,
        roundTripHwMs: _round1(medianMs),
        jitterMs,
        madMs: _round1(madMs),
        stdMs: _round1(stdMs),
        meanSnr,
        confidence,
        validPulses,
        totalPulses,
        inliers,
        rejectedCount: totalPulses - validPulses,
        error: ok
            ? null
            : `Only ${validPulses}/${totalPulses} chirps were detected cleanly (need at least ${minValidPulses}). Move the earbud closer to the microphone and retry.`
    };
}

function _normalizeLatencyProfile(raw = {}, fallbackRouteKey = "speakers_wired") {
    const presetId = (raw && typeof raw.presetId === "string" && LATENCY_PRESETS[raw.presetId])
        ? raw.presetId
        : (raw && raw.enabled ? "custom" : "speakers_wired");
    const preset = LATENCY_PRESETS[presetId] || LATENCY_PRESETS.speakers_wired;

    const rawAv = _toFiniteNum(raw?.audioVisualOffsetMs);
    const avMs = Number.isFinite(rawAv)
        ? Math.round(_clamp(rawAv, 0, 450))
        : preset.audioVisualOffsetMs;
    const rawRt = _toFiniteNum(raw?.micRoundTripMs);
    const rtMs = Number.isFinite(rawRt)
        ? Math.round(_clamp(rawRt, 0, 600))
        : preset.micRoundTripMs;
    const rawDsp = _toFiniteNum(raw?.dspLatencyMs);
    const dspMs = Number.isFinite(rawDsp)
        ? Math.round(_clamp(rawDsp, 0, 120))
        : preset.dspLatencyMs;

    const enabled = typeof raw?.enabled === "boolean"
        ? raw.enabled
        : (presetId !== "speakers_wired" || avMs > 0 || rtMs > 0);

    const routeKey = (raw && typeof raw.outputRouteKey === "string" && raw.outputRouteKey.trim())
        ? raw.outputRouteKey.trim()
        : fallbackRouteKey;

    const rawJitter = _toFiniteNum(raw?.measuredJitterMs);
    const jitter = Number.isFinite(rawJitter)
        ? _round1(Math.max(0, rawJitter))
        : null;

    const conf = (raw?.confidence === "high" || raw?.confidence === "medium" || raw?.confidence === "low")
        ? raw.confidence
        : null;

    const rawUpdatedAt = _toFiniteNum(raw?.updatedAt);

    return {
        enabled: Boolean(enabled),
        presetId,
        audioVisualOffsetMs: enabled ? avMs : 0,
        micRoundTripMs: enabled ? rtMs : 0,
        dspLatencyMs: enabled ? dspMs : 0,
        measuredJitterMs: jitter,
        confidence: conf,
        outputRouteKey: routeKey,
        inputDeviceId: raw?.inputDeviceId ? String(raw.inputDeviceId) : null,
        inputDeviceLabel: raw?.inputDeviceLabel ? String(raw.inputDeviceLabel) : "",
        updatedAt: Number.isFinite(rawUpdatedAt) ? rawUpdatedAt : Date.now()
    };
}

/**
 * Persists active latency calibration and per-output-route profiles in `localStorage`,
 * resolving route keys across both Browser `enumerateDevices()` and Android
 * `AudioRouteMonitor` JSON payloads, and auto-switching on Bluetooth connect/disconnect.
 */
export class AudioLatencyStore {
    constructor(options = {}) {
        this.storageKey = options.storageKey || LATENCY_STORAGE_KEY;
        this._memoryBacking = new Map();
        this._storage = options.storage || this._resolveStorage();
        this.state = this._loadState();
    }

    _resolveStorage() {
        try {
            if (
                typeof localStorage !== "undefined" &&
                localStorage &&
                typeof localStorage.getItem === "function" &&
                typeof localStorage.setItem === "function"
            ) {
                return localStorage;
            }
        } catch (_err) {}
        return {
            getItem: (k) => (this._memoryBacking.has(k) ? this._memoryBacking.get(k) : null),
            setItem: (k, v) => { this._memoryBacking.set(k, String(v)); },
            removeItem: (k) => { this._memoryBacking.delete(k); }
        };
    }

    _defaultState() {
        const defaultProfile = _normalizeLatencyProfile(LATENCY_PRESETS.speakers_wired, "speakers_wired");
        return {
            version: 1,
            activeRouteKey: "speakers_wired",
            activeProfile: defaultProfile,
            routeProfiles: {
                speakers_wired: { ...defaultProfile }
            },
            preferredInputDeviceId: null
        };
    }

    _loadState() {
        const fallback = this._defaultState();
        try {
            const rawText = this._storage.getItem(this.storageKey);
            if (!rawText) return fallback;
            const parsed = JSON.parse(rawText);
            if (!parsed || typeof parsed !== "object") return fallback;

            const activeRouteKey = typeof parsed.activeRouteKey === "string" && parsed.activeRouteKey.trim()
                ? parsed.activeRouteKey.trim()
                : "speakers_wired";

            const routeProfiles = {};
            if (parsed.routeProfiles && typeof parsed.routeProfiles === "object") {
                for (const [k, v] of Object.entries(parsed.routeProfiles)) {
                    if (k && v && typeof v === "object") {
                        routeProfiles[k] = _normalizeLatencyProfile(v, k);
                    }
                }
            }

            const activeProfile = _normalizeLatencyProfile(
                parsed.activeProfile || routeProfiles[activeRouteKey] || LATENCY_PRESETS.speakers_wired,
                activeRouteKey
            );
            if (!routeProfiles[activeRouteKey]) {
                routeProfiles[activeRouteKey] = { ...activeProfile };
            }

            const prefDev = parsed.preferredInputDeviceId && parsed.preferredInputDeviceId !== "auto"
                ? String(parsed.preferredInputDeviceId)
                : null;

            return {
                version: 1,
                activeRouteKey,
                activeProfile,
                routeProfiles,
                preferredInputDeviceId: prefDev
            };
        } catch (_err) {
            return fallback;
        }
    }

    _persist() {
        try {
            this._storage.setItem(this.storageKey, JSON.stringify(this.state));
        } catch (_err) {}
    }

    static isBluetoothRouteKey(routeKey) {
        const k = String(routeKey || "").toLowerCase();
        return k.startsWith("bt:") || k.includes("bluetooth");
    }

    static resolveRouteKey(routeInfo = null) {
        if (!routeInfo) return "speakers_wired";

        // Allow passing raw JSON string straight from AndroidJsBridge.getAudioRoutingInfo()
        if (typeof routeInfo === "string") {
            const trimmed = routeInfo.trim();
            if (!trimmed) return "speakers_wired";
            if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                try {
                    return AudioLatencyStore.resolveRouteKey(JSON.parse(trimmed));
                } catch (_err) {}
            }
            if (trimmed === "speakers_wired" || trimmed.startsWith("bt:") || trimmed === "bluetooth_default") {
                return trimmed;
            }
            if (isLikelyBluetoothDeviceLabel(trimmed)) {
                const slug = _slugifyRouteName(trimmed);
                return slug ? `bt:${slug}` : "bluetooth_default";
            }
            return "speakers_wired";
        }

        // Browser enumerateDevices() / listOutputDevices() array
        if (Array.isArray(routeInfo)) {
            const outputs = routeInfo.filter((d) => !d.kind || d.kind === "audiooutput");
            if (outputs.length === 0) return "speakers_wired";

            const defaultDev = outputs.find((d) => d.deviceId === "default");
            if (defaultDev && (defaultDev.label || defaultDev.rawLabel)) {
                const lbl = defaultDev.rawLabel || defaultDev.label;
                if (defaultDev.isLikelyBluetooth || isLikelyBluetoothDeviceLabel(lbl)) {
                    const slug = _slugifyRouteName(lbl);
                    return slug ? `bt:${slug}` : "bluetooth_default";
                }
                return "speakers_wired";
            }

            const activeDev = outputs.find((d) => d.isSelected || d.isActive);
            if (activeDev) {
                const lbl = activeDev.rawLabel || activeDev.label || "";
                if (activeDev.isLikelyBluetooth || isLikelyBluetoothDeviceLabel(lbl)) {
                    const slug = _slugifyRouteName(lbl);
                    return slug ? `bt:${slug}` : "bluetooth_default";
                }
                return "speakers_wired";
            }

            return "speakers_wired";
        }

        // Structured Android AudioRouteMonitor or Browser route object
        if (typeof routeInfo === "object") {
            if (typeof routeInfo.outputRouteKey === "string" && routeInfo.outputRouteKey.trim()) {
                return routeInfo.outputRouteKey.trim();
            }
            const outType = String(routeInfo.outputType || "").toLowerCase();
            const outName = String(routeInfo.outputName || routeInfo.label || "").trim();
            const hasAuthoritativeBtFlag = typeof routeInfo.isBluetoothOutput === "boolean";
            const isBt = hasAuthoritativeBtFlag
                ? routeInfo.isBluetoothOutput
                : Boolean(
                    outType === "bluetooth_a2dp" ||
                    outType === "bluetooth_le" ||
                    outType === "bluetooth_sco" ||
                    isLikelyBluetoothDeviceLabel(outName)
                );
            if (isBt) {
                const slug = _slugifyRouteName(outName);
                return slug ? `bt:${slug}` : "bluetooth_default";
            }
            return "speakers_wired";
        }

        return "speakers_wired";
    }

    resolveRouteKey(routeInfo = null) {
        return AudioLatencyStore.resolveRouteKey(routeInfo);
    }

    getActiveRouteKey() {
        return this.state.activeRouteKey;
    }

    getActiveProfile() {
        return { ...this.state.activeProfile };
    }

    getProfileForRoute(routeKey) {
        const key = String(routeKey || "").trim();
        if (!key || !this.state.routeProfiles[key]) return null;
        return { ...this.state.routeProfiles[key] };
    }

    saveProfile(profile = {}, routeKey = null) {
        const patch = profile && typeof profile === "object" ? profile : {};
        const prev = this.state.activeProfile || {};
        const key = (typeof routeKey === "string" && routeKey.trim())
            ? routeKey.trim()
            : (patch.outputRouteKey || this.state.activeRouteKey || "speakers_wired");

        const merged = {
            ...prev,
            ...patch,
            outputRouteKey: key,
            updatedAt: Date.now()
        };

        // Do not let stale enabled:false from speakers_wired zero out a non-zero / non-speakers patch
        if (patch.enabled === undefined) {
            const patchAv = _toFiniteNum(patch.audioVisualOffsetMs);
            const patchRt = _toFiniteNum(patch.micRoundTripMs);
            const patchHasTiming =
                (Number.isFinite(patchAv) && patchAv > 0) ||
                (Number.isFinite(patchRt) && patchRt > 0) ||
                (typeof patch.presetId === "string" && patch.presetId !== "speakers_wired");
            if (patchHasTiming) {
                delete merged.enabled;
            }
        }

        // Restore default DSP latency when enabling from an uncalibrated 0 ms state unless explicitly overridden
        const nextAv = _toFiniteNum(merged.audioVisualOffsetMs);
        const nextRt = _toFiniteNum(merged.micRoundTripMs);
        const willBeEnabled = typeof merged.enabled === "boolean"
            ? merged.enabled
            : (
                merged.presetId !== "speakers_wired" ||
                (Number.isFinite(nextAv) && nextAv > 0) ||
                (Number.isFinite(nextRt) && nextRt > 0)
            );
        if (willBeEnabled && patch.dspLatencyMs === undefined && !(_toFiniteNum(prev.dspLatencyMs) > 0)) {
            const presetDsp = LATENCY_PRESETS[merged.presetId]?.dspLatencyMs;
            merged.dspLatencyMs = Number.isFinite(presetDsp) && presetDsp > 0
                ? presetDsp
                : DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs;
        }

        // Clear stale measurement metadata when switching to a non-calibrated preset without explicit metrics
        if (
            typeof patch.presetId === "string" &&
            patch.presetId !== "calibrated" &&
            patch.measuredJitterMs === undefined &&
            patch.confidence === undefined
        ) {
            merged.measuredJitterMs = null;
            merged.confidence = null;
        }

        const normalized = _normalizeLatencyProfile(merged, key);

        this.state.activeRouteKey = key;
        this.state.activeProfile = normalized;
        this.state.routeProfiles[key] = { ...normalized };
        this._persist();
        return { ...normalized };
    }

    applyPreset(presetId, routeKey = null) {
        const preset = LATENCY_PRESETS[presetId] || LATENCY_PRESETS.speakers_wired;
        const key = (typeof routeKey === "string" && routeKey.trim())
            ? routeKey.trim()
            : this.state.activeRouteKey;
        return this.saveProfile(
            {
                enabled: preset.enabled,
                presetId: preset.id,
                audioVisualOffsetMs: preset.audioVisualOffsetMs,
                micRoundTripMs: preset.micRoundTripMs,
                dspLatencyMs: preset.dspLatencyMs,
                measuredJitterMs: null,
                confidence: null,
                outputRouteKey: key
            },
            key
        );
    }

    handleRouteChange(routeInfo) {
        const nextRouteKey = this.resolveRouteKey(routeInfo);
        const prevRouteKey = this.state.activeRouteKey;
        const isBluetooth = AudioLatencyStore.isBluetoothRouteKey(nextRouteKey);

        if (nextRouteKey === prevRouteKey) {
            return {
                changed: false,
                routeKey: nextRouteKey,
                prevRouteKey,
                isBluetooth,
                profile: this.getActiveProfile(),
                reason: "unchanged"
            };
        }

        let nextProfile;
        let reason;

        if (!isBluetooth) {
            const saved = this.getProfileForRoute(nextRouteKey);
            if (saved && saved.presetId !== "bluetooth_earbuds") {
                nextProfile = saved;
            } else {
                nextProfile = _normalizeLatencyProfile(LATENCY_PRESETS.speakers_wired, nextRouteKey);
            }
            reason = "reverted_to_speakers_wired";
        } else {
            const exactSaved = this.getProfileForRoute(nextRouteKey);
            if (exactSaved) {
                nextProfile = exactSaved;
                reason = "restored_bluetooth_profile";
            } else {
                // Fall back to most recently calibrated BT route if any, else Bluetooth preset
                let latestBt = null;
                for (const [k, prof] of Object.entries(this.state.routeProfiles)) {
                    if (AudioLatencyStore.isBluetoothRouteKey(k) && prof && prof.enabled) {
                        if (!latestBt || (prof.updatedAt || 0) > (latestBt.updatedAt || 0)) {
                            latestBt = prof;
                        }
                    }
                }
                if (latestBt) {
                    nextProfile = _normalizeLatencyProfile({ ...latestBt, outputRouteKey: nextRouteKey }, nextRouteKey);
                    reason = "restored_bluetooth_profile";
                } else {
                    nextProfile = _normalizeLatencyProfile(LATENCY_PRESETS.bluetooth_earbuds, nextRouteKey);
                    reason = "applied_bluetooth_preset";
                }
            }
        }

        this.state.activeRouteKey = nextRouteKey;
        this.state.activeProfile = nextProfile;
        this.state.routeProfiles[nextRouteKey] = { ...nextProfile };
        this._persist();

        return {
            changed: true,
            routeKey: nextRouteKey,
            prevRouteKey,
            isBluetooth,
            profile: this.getActiveProfile(),
            reason
        };
    }

    getPreferredInputDeviceId() {
        return this.state.preferredInputDeviceId || null;
    }

    setPreferredInputDeviceId(deviceId) {
        const nextId = (!deviceId || deviceId === "auto") ? null : String(deviceId);
        this.state.preferredInputDeviceId = nextId;
        if (this.state.activeProfile) {
            this.state.activeProfile.inputDeviceId = nextId;
        }
        this._persist();
        return nextId;
    }

    reset() {
        this.state = this._defaultState();
        this._persist();
        return this.getActiveProfile();
    }
}

/**
 * Sample-accurate acoustic loopback latency calibrator running strictly on
 * `mic.getAudioContext()` so chirp scheduling (`emitFrame / sampleRate`) and
 * `AudioWorkletGlobalScope.currentFrame` share the exact same hardware clock.
 */
export class AcousticLoopbackCalibrator {
    constructor(options = {}) {
        this.mic = options.mic || null;
        this.pulseCount = Math.max(3, Math.min(12, Math.round(options.pulseCount || 7)));
        this.pulseIntervalMs = _clamp(options.pulseIntervalMs ?? 520, 300, 1200);
        this.wakeupDurationMs = _clamp(options.wakeupDurationMs ?? 400, 100, 1200);
        this.wakeupGain = _clamp(options.wakeupGain ?? 0.01585, 0.001, 0.2); // -36 dBFS
        this.chirpDurationSec = _clamp(options.chirpDurationSec ?? 0.025, 0.01, 0.08);
        this.chirpF0 = options.chirpF0 || 900;
        this.chirpF1 = options.chirpF1 || 4500;
        this.chirpGain = _clamp(options.chirpGain ?? 0.85, 0.1, 1.0);
        this.searchMinMs = Number.isFinite(options.searchMinMs) ? options.searchMinMs : 0;
        this.searchMaxMs = Number.isFinite(options.searchMaxMs) ? options.searchMaxMs : 460;
        this.platform = options.platform || null;
        this.isAndroid = typeof options.isAndroid === "boolean" ? options.isAndroid : undefined;
        this.estimatedInputPlusDisplayMs = options.estimatedInputPlusDisplayMs;
        this.dspLatencyMs = options.dspLatencyMs;
        this.onProgress = typeof options.onProgress === "function" ? options.onProgress : null;
        this.keepMicOpen = Boolean(options.keepMicOpen);

        this._running = false;
        this._cancelled = false;
        this._runSeq = 0;
        this._activeNodes = [];
        this._safetyTimer = null;
        this._firstChunkTimer = null;
        this._resolveRun = null;
        this._startedMic = false;
        this._activeMic = null;
        this._pulseResults = [];
    }

    get isRunning() {
        return this._running;
    }

    _emitProgress(progressCb, payload) {
        if (typeof progressCb === "function") {
            try {
                progressCb(payload);
            } catch (_err) {}
        }
    }

    _cleanupAudio(stopMicIfStarted = true) {
        if (this._safetyTimer !== null && typeof clearTimeout === "function") {
            clearTimeout(this._safetyTimer);
            this._safetyTimer = null;
        }
        if (this._firstChunkTimer !== null && typeof clearTimeout === "function") {
            clearTimeout(this._firstChunkTimer);
            this._firstChunkTimer = null;
        }

        for (let i = 0; i < this._activeNodes.length; i++) {
            const node = this._activeNodes[i];
            if (!node) continue;
            try {
                if (typeof node.stop === "function") node.stop();
            } catch (_err) {}
            try {
                if (typeof node.disconnect === "function") node.disconnect();
            } catch (_err) {}
        }
        this._activeNodes = [];

        if (this._activeMic) {
            try {
                this._activeMic.setCalibrationTap(null);
            } catch (_err) {}
            if (stopMicIfStarted && this._startedMic && !this.keepMicOpen) {
                try {
                    this._activeMic.stop();
                } catch (_err) {}
            }
        }
        this._startedMic = false;
        this._activeMic = null;
        this._running = false;
    }

    cancel() {
        if (!this._running && !this._resolveRun) return;
        this._cancelled = true;
        const resolveFn = this._resolveRun;
        const capturedPulses = [...this._pulseResults];
        this._resolveRun = null;
        this._cleanupAudio(true);

        if (typeof resolveFn === "function") {
            resolveFn({
                ok: false,
                cancelled: true,
                roundTripHwMs: null,
                audioVisualOffsetMs: null,
                micRoundTripMs: null,
                dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs,
                estimatedInputPlusDisplayMs: null,
                jitterMs: null,
                confidence: "low",
                validPulses: capturedPulses.filter((p) => p && p.ok).length,
                totalPulses: this.pulseCount,
                pulseResults: capturedPulses,
                error: "Calibration cancelled."
            });
        }
    }

    async run(overrideOpts = {}) {
        if (this._running) {
            this.cancel();
        }

        const mic = overrideOpts.mic || this.mic;
        const progressCb = typeof overrideOpts.onProgress === "function" ? overrideOpts.onProgress : this.onProgress;
        const pulseCount = Math.max(3, Math.min(12, Math.round(overrideOpts.pulseCount || this.pulseCount)));
        const pulseIntervalMs = _clamp(overrideOpts.pulseIntervalMs ?? this.pulseIntervalMs, 300, 1200);
        const wakeupDurationMs = _clamp(overrideOpts.wakeupDurationMs ?? this.wakeupDurationMs, 100, 1200);
        const keepMicOpen = overrideOpts.keepMicOpen !== undefined ? Boolean(overrideOpts.keepMicOpen) : this.keepMicOpen;
        this.keepMicOpen = keepMicOpen;

        const splitOpts = {
            platform: overrideOpts.platform ?? this.platform,
            isAndroid: overrideOpts.isAndroid ?? this.isAndroid,
            estimatedInputPlusDisplayMs: overrideOpts.estimatedInputPlusDisplayMs ?? this.estimatedInputPlusDisplayMs,
            dspLatencyMs: overrideOpts.dspLatencyMs ?? this.dspLatencyMs
        };

        if (!mic) {
            return {
                ok: false,
                roundTripHwMs: null,
                audioVisualOffsetMs: null,
                micRoundTripMs: null,
                dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs,
                estimatedInputPlusDisplayMs: null,
                jitterMs: null,
                confidence: "low",
                validPulses: 0,
                totalPulses: pulseCount,
                pulseResults: [],
                error: "Microphone controller is required for acoustic loopback calibration."
            };
        }

        const runId = ++this._runSeq;
        this._running = true;
        this._cancelled = false;
        this._activeMic = mic;
        this._pulseResults = [];
        this._startedMic = false;
        let startedMicInThisRun = false;

        this._emitProgress(progressCb, {
            phase: "starting",
            step: 0,
            total: pulseCount,
            levelDb: -60,
            pulseMs: null,
            snr: null
        });

        // Start microphone if not already active
        if (!mic.isRunning && !mic.isListening) {
            const started = await mic.start();
            const aborted = this._cancelled || !this._running || this._runSeq !== runId;
            if (!started || aborted) {
                if (started && aborted && !keepMicOpen) {
                    try {
                        mic.stop();
                    } catch (_err) {}
                }
                if (this._runSeq === runId) {
                    this._cleanupAudio(false);
                }
                return {
                    ok: false,
                    cancelled: aborted,
                    roundTripHwMs: null,
                    audioVisualOffsetMs: null,
                    micRoundTripMs: null,
                    dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs,
                    estimatedInputPlusDisplayMs: null,
                    jitterMs: null,
                    confidence: "low",
                    validPulses: 0,
                    totalPulses: pulseCount,
                    pulseResults: [],
                    error: aborted ? "Calibration cancelled." : "Microphone permission is required to measure acoustic latency."
                };
            }
            startedMicInThisRun = true;
            this._startedMic = true;
        }

        // CRITICAL: Always use mic's own AudioContext so emitFrame and worklet currentFrame
        // share the EXACT same hardware audio clock with zero cross-context drift.
        const ctx = typeof mic.getAudioContext === "function" ? mic.getAudioContext() : mic.ctx;
        if (!ctx || typeof ctx.createBuffer !== "function" || typeof ctx.createBufferSource !== "function") {
            if (startedMicInThisRun && !keepMicOpen) {
                try {
                    mic.stop();
                } catch (_err) {}
            }
            if (this._runSeq === runId) {
                this._cleanupAudio(false);
            }
            return {
                ok: false,
                roundTripHwMs: null,
                audioVisualOffsetMs: null,
                micRoundTripMs: null,
                dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs,
                estimatedInputPlusDisplayMs: null,
                jitterMs: null,
                confidence: "low",
                validPulses: 0,
                totalPulses: pulseCount,
                pulseResults: [],
                error: "Web Audio context unavailable on microphone pipeline."
            };
        }

        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
            try {
                await ctx.resume();
            } catch (_err) {}
        }

        if (this._cancelled || !this._running || this._runSeq !== runId) {
            if (startedMicInThisRun && !keepMicOpen) {
                try {
                    mic.stop();
                } catch (_err) {}
            }
            if (this._runSeq === runId) {
                this._cleanupAudio(false);
            }
            return {
                ok: false,
                cancelled: true,
                roundTripHwMs: null,
                audioVisualOffsetMs: null,
                micRoundTripMs: null,
                dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs,
                estimatedInputPlusDisplayMs: null,
                jitterMs: null,
                confidence: "low",
                validPulses: 0,
                totalPulses: pulseCount,
                pulseResults: [],
                error: "Calibration cancelled."
            };
        }

        return new Promise((resolve) => {
            this._resolveRun = resolve;

            let initialized = false;
            let sr = ctx.sampleRate || 48000;
            let chirpSamples = null;
            let emitFrames = [];
            let pulseEndFrames = [];
            let prePadFrames = 0;
            let recStartFrame = 0;
            let recEndFrame = 0;
            let recBuffer = null;
            let nextPulseIdx = 0;
            let lastLevelProgressMs = 0;

            const finalizeRun = (customError = null) => {
                if (!this._running && !this._resolveRun) return;
                const resolveFn = this._resolveRun;
                this._resolveRun = null;

                const resultsCopy = [...this._pulseResults];
                this._cleanupAudio(true);

                if (customError) {
                    if (typeof resolveFn === "function") {
                        resolveFn({
                            ok: false,
                            roundTripHwMs: null,
                            audioVisualOffsetMs: null,
                            micRoundTripMs: null,
                            dspLatencyMs: DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs,
                            estimatedInputPlusDisplayMs: null,
                            jitterMs: null,
                            confidence: "low",
                            validPulses: resultsCopy.filter((p) => p && p.ok).length,
                            totalPulses: pulseCount,
                            pulseResults: resultsCopy,
                            error: customError
                        });
                    }
                    return;
                }

                const analysis = analyzeLoopbackResults(resultsCopy);
                const split = analysis.roundTripHwMs !== null
                    ? computeLatencySplit(analysis.roundTripHwMs, splitOpts)
                    : null;

                const finalPayload = {
                    ok: analysis.ok,
                    roundTripHwMs: split ? split.roundTripHwMs : null,
                    audioVisualOffsetMs: split ? split.audioVisualOffsetMs : null,
                    micRoundTripMs: split ? split.micRoundTripMs : null,
                    dspLatencyMs: split ? split.dspLatencyMs : DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs,
                    estimatedInputPlusDisplayMs: split ? split.estimatedInputPlusDisplayMs : null,
                    jitterMs: analysis.jitterMs,
                    confidence: analysis.confidence,
                    validPulses: analysis.validPulses,
                    totalPulses: pulseCount,
                    pulseResults: resultsCopy,
                    error: analysis.error
                };

                this._emitProgress(progressCb, {
                    phase: finalPayload.ok ? "complete" : "error",
                    step: pulseCount,
                    total: pulseCount,
                    levelDb: -60,
                    pulseMs: finalPayload.roundTripHwMs,
                    snr: analysis.meanSnr
                });

                if (typeof resolveFn === "function") {
                    resolveFn(finalPayload);
                }
            };

            const scheduleOnFirstChunk = (firstChunk) => {
                initialized = true;
                if (this._firstChunkTimer !== null && typeof clearTimeout === "function") {
                    clearTimeout(this._firstChunkTimer);
                    this._firstChunkTimer = null;
                }

                sr = firstChunk.sampleRate || ctx.sampleRate || 48000;
                chirpSamples = generateCalibrationChirp(sr, this.chirpDurationSec, this.chirpF0, this.chirpF1);

                // Anchor all pulse timestamps strictly on the worklet's own AudioContext clock
                const chunkFrame = Number.isFinite(firstChunk.frame) ? firstChunk.frame : 0;
                const ctxFrame = Math.ceil((Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0) * sr);
                const liveFrame = Math.max(chunkFrame, ctxFrame);

                const leadFrames = Math.round(0.10 * sr); // 100 ms ahead for sample-exact scheduling
                const wakeupStartFrame = liveFrame + leadFrames;
                const wakeupFrames = Math.max(128, Math.round((wakeupDurationMs / 1000) * sr));
                const postWakeupGapFrames = Math.round(0.08 * sr);
                const intervalFrames = Math.round((pulseIntervalMs / 1000) * sr);
                const maxLagFrames = Math.ceil((this.searchMaxMs / 1000) * sr);
                prePadFrames = Math.round(0.015 * sr);
                const postPadFrames = Math.round(0.015 * sr);

                emitFrames = [];
                pulseEndFrames = [];
                for (let p = 0; p < pulseCount; p++) {
                    const ef = wakeupStartFrame + wakeupFrames + postWakeupGapFrames + p * intervalFrames;
                    emitFrames.push(ef);
                    pulseEndFrames.push(ef + maxLagFrames + chirpSamples.length + postPadFrames);
                }

                recStartFrame = emitFrames[0] - prePadFrames;
                recEndFrame = pulseEndFrames[pulseCount - 1];
                recBuffer = new Float32Array(Math.max(1, recEndFrame - recStartFrame));

                // Build -36 dBFS A2DP wake-up carrier buffer (soft 220 Hz sine with 20 ms fade)
                const wakeupAudioBuf = ctx.createBuffer(1, wakeupFrames, sr);
                const wakeupCh = wakeupAudioBuf.getChannelData(0);
                const fadeLen = Math.min(Math.round(0.02 * sr), Math.floor(wakeupFrames / 4));
                for (let i = 0; i < wakeupFrames; i++) {
                    let env = 1;
                    if (fadeLen > 0 && i < fadeLen) env = i / fadeLen;
                    else if (fadeLen > 0 && i >= wakeupFrames - fadeLen) env = (wakeupFrames - 1 - i) / fadeLen;
                    wakeupCh[i] = this.wakeupGain * env * Math.sin((2 * Math.PI * 220 * i) / sr);
                }

                // Build reusable chirp AudioBuffer
                const chirpAudioBuf = ctx.createBuffer(1, chirpSamples.length, sr);
                chirpAudioBuf.getChannelData(0).set(chirpSamples);

                // Dedicated calibration output gain node -> ctx.destination
                const calGain = ctx.createGain();
                if (calGain.gain && typeof calGain.gain.setValueAtTime === "function") {
                    calGain.gain.setValueAtTime(1.0, ctx.currentTime || 0);
                } else if (calGain.gain) {
                    calGain.gain.value = 1.0;
                }
                calGain.connect(ctx.destination);
                this._activeNodes.push(calGain);

                // Schedule A2DP wake-up carrier
                const wakeSrc = ctx.createBufferSource();
                wakeSrc.buffer = wakeupAudioBuf;
                wakeSrc.connect(calGain);
                wakeSrc.start(wakeupStartFrame / sr);
                this._activeNodes.push(wakeSrc);

                // Schedule all calibration chirps sample-accurately on mic's AudioContext
                const chirpGainNode = ctx.createGain();
                if (chirpGainNode.gain && typeof chirpGainNode.gain.setValueAtTime === "function") {
                    chirpGainNode.gain.setValueAtTime(this.chirpGain, ctx.currentTime || 0);
                } else if (chirpGainNode.gain) {
                    chirpGainNode.gain.value = this.chirpGain;
                }
                chirpGainNode.connect(calGain);
                this._activeNodes.push(chirpGainNode);

                for (let p = 0; p < pulseCount; p++) {
                    const src = ctx.createBufferSource();
                    src.buffer = chirpAudioBuf;
                    src.connect(chirpGainNode);
                    src.start(emitFrames[p] / sr);
                    this._activeNodes.push(src);
                }

                this._emitProgress(progressCb, {
                    phase: "wakeup",
                    step: 0,
                    total: pulseCount,
                    levelDb: -60,
                    pulseMs: null,
                    snr: null
                });

                // Safety timeout in case OS suspends audio rendering mid-measurement
                if (typeof setTimeout === "function") {
                    const expectedTotalMs = ((recEndFrame - liveFrame) / sr) * 1000;
                    this._safetyTimer = setTimeout(() => {
                        if (!this._running || this._cancelled) return;
                        if (this._pulseResults.length > 0) {
                            finalizeRun(null);
                        } else {
                            finalizeRun("Calibration timed out before completing all pulses. Keep the app in foreground and try again.");
                        }
                    }, Math.round(expectedTotalMs + 2800));
                }
            };

            const onCalChunk = (chunk) => {
                if (!this._running || this._cancelled) return;
                if (!chunk || !chunk.samples || chunk.samples.length === 0) return;

                // Instantaneous level meter in dBFS
                const samples = chunk.samples;
                let sumSq = 0;
                for (let i = 0; i < samples.length; i++) {
                    sumSq += samples[i] * samples[i];
                }
                const rms = Math.sqrt(sumSq / samples.length);
                const levelDb = _round1(Math.max(-72, 20 * Math.log10(Math.max(rms, 1e-6))));

                if (!initialized) {
                    scheduleOnFirstChunk(chunk);
                }

                // Write overlapping portion into contiguous recording buffer at exact frame offset
                const chunkStart = chunk.frame;
                const chunkEnd = chunkStart + samples.length;
                if (recBuffer && chunkEnd > recStartFrame && chunkStart < recEndFrame) {
                    const copyStartFrame = Math.max(chunkStart, recStartFrame);
                    const copyEndFrame = Math.min(chunkEnd, recEndFrame);
                    const srcOffset = copyStartFrame - chunkStart;
                    const dstOffset = copyStartFrame - recStartFrame;
                    const copyLen = copyEndFrame - copyStartFrame;
                    for (let i = 0; i < copyLen; i++) {
                        recBuffer[dstOffset + i] = samples[srcOffset + i];
                    }
                }

                // Throttled live level update during wake-up / between pulses
                const nowMs = (typeof performance !== "undefined" && typeof performance.now === "function")
                    ? performance.now()
                    : Date.now();
                if (nowMs - lastLevelProgressMs >= 75) {
                    lastLevelProgressMs = nowMs;
                    this._emitProgress(progressCb, {
                        phase: chunkStart < emitFrames[0] ? "wakeup" : "measuring",
                        step: nextPulseIdx,
                        total: pulseCount,
                        levelDb,
                        pulseMs: null,
                        snr: null
                    });
                }

                // Correlate each completed pulse window immediately as its end frame passes
                while (nextPulseIdx < pulseCount && chunkEnd >= pulseEndFrames[nextPulseIdx]) {
                    const pIdx = nextPulseIdx;
                    const sliceStartFrame = emitFrames[pIdx] - prePadFrames;
                    const sliceStartIdx = sliceStartFrame - recStartFrame;
                    const sliceEndIdx = pulseEndFrames[pIdx] - recStartFrame;
                    const pulseSlice = recBuffer.subarray(sliceStartIdx, sliceEndIdx);

                    const corr = correlatePulseLagMs(
                        pulseSlice,
                        sliceStartFrame,
                        chirpSamples,
                        emitFrames[pIdx],
                        sr,
                        {
                            searchMinMs: this.searchMinMs,
                            searchMaxMs: this.searchMaxMs
                        }
                    );
                    const pulseRecord = {
                        pulseIndex: pIdx,
                        emitFrame: emitFrames[pIdx],
                        ...corr
                    };
                    this._pulseResults.push(pulseRecord);
                    nextPulseIdx++;

                    this._emitProgress(progressCb, {
                        phase: "measuring",
                        step: nextPulseIdx,
                        total: pulseCount,
                        levelDb,
                        pulseMs: corr.ok ? corr.lagMs : null,
                        snr: corr.snr
                    });
                }

                if (nextPulseIdx >= pulseCount) {
                    finalizeRun(null);
                }
            };

            // Guard against silent/stalled mic stream never delivering its first chunk
            if (typeof setTimeout === "function") {
                this._firstChunkTimer = setTimeout(() => {
                    if (!initialized && this._running && !this._cancelled) {
                        finalizeRun("No audio chunks received from microphone. Check microphone permissions and selected input device.");
                    }
                }, 1800);
            }

            mic.setCalibrationTap(onCalChunk);
        });
    }
}

/**
 * Pure timing analyzer for 8-beat tap-to-beat latency calibration (mic-free fallback).
 * Discards the first 2 warm-up taps, maps each tap to its signed nearest-beat offset
 * in milliseconds, and computes median offset, jitter, and confidence.
 */
export class TapBeatCalibrator {
    constructor(options = {}) {
        this.reset(options);
    }

    reset(options = {}) {
        this.bpm = _clamp(options.bpm ?? this.bpm ?? 80, 40, 160);
        this.beatIntervalMs = 60000 / this.bpm;
        this.totalTaps = Math.max(4, Math.min(16, Math.round(options.totalTaps ?? this.totalTaps ?? 8)));
        this.warmupTaps = Math.max(0, Math.min(this.totalTaps - 3, Math.round(options.warmupTaps ?? this.warmupTaps ?? 2)));
        this.beatOriginMs = Number.isFinite(options.beatOriginMs) ? options.beatOriginMs : null;
        this.currentOffsetMs = _clamp(options.currentOffsetMs ?? 0, 0, 450);
        this.isAndroid = typeof options.isAndroid === "boolean" ? options.isAndroid : _detectIsAndroid(options);
        this.estimatedInputPlusDisplayMs = Number.isFinite(options.estimatedInputPlusDisplayMs)
            ? Math.round(_clamp(options.estimatedInputPlusDisplayMs, 0, 180))
            : (this.isAndroid
                ? DEFAULT_PLATFORM_BASELINES.androidInputPlusDisplayMs
                : DEFAULT_PLATFORM_BASELINES.desktopInputPlusDisplayMs);
        this.taps = [];
    }

    setBeatOrigin(originMs) {
        if (Number.isFinite(originMs)) {
            this.beatOriginMs = originMs;
        }
    }

    recordTap(tapTimeMs, explicitBeatTimeMs = null) {
        if (!Number.isFinite(tapTimeMs)) {
            return this.getProgress();
        }
        if (this.taps.length >= this.totalTaps) {
            return this.getProgress();
        }

        let signedOffsetMs = 0;
        let nearestBeatMs = explicitBeatTimeMs;

        if (Number.isFinite(explicitBeatTimeMs)) {
            signedOffsetMs = tapTimeMs - explicitBeatTimeMs;
        } else {
            if (!Number.isFinite(this.beatOriginMs)) {
                this.beatOriginMs = tapTimeMs;
            }
            const rel = tapTimeMs - this.beatOriginMs;
            const nearestBeatIndex = Math.round(rel / this.beatIntervalMs);
            nearestBeatMs = this.beatOriginMs + nearestBeatIndex * this.beatIntervalMs;
            signedOffsetMs = tapTimeMs - nearestBeatMs;
        }

        const index = this.taps.length;
        const isWarmup = index < this.warmupTaps;
        this.taps.push({
            index,
            tapTimeMs,
            nearestBeatMs,
            signedOffsetMs: _round1(signedOffsetMs),
            isWarmup
        });

        return this.getProgress();
    }

    static analyzeOffsets(offsetsMs, opts = {}) {
        const list = Array.isArray(offsetsMs)
            ? offsetsMs.filter((v) => Number.isFinite(v))
            : [];
        const currentOffsetMs = _clamp(opts.currentOffsetMs ?? 0, 0, 450);
        const isAndroid = typeof opts.isAndroid === "boolean" ? opts.isAndroid : _detectIsAndroid(opts);
        const estInDisp = Number.isFinite(opts.estimatedInputPlusDisplayMs)
            ? Math.round(_clamp(opts.estimatedInputPlusDisplayMs, 0, 180))
            : (isAndroid
                ? DEFAULT_PLATFORM_BASELINES.androidInputPlusDisplayMs
                : DEFAULT_PLATFORM_BASELINES.desktopInputPlusDisplayMs);

        if (list.length === 0) {
            return {
                ok: false,
                medianOffsetMs: 0,
                audioVisualOffsetMs: Math.round(currentOffsetMs),
                micRoundTripMs: Math.round(currentOffsetMs > 0 ? currentOffsetMs + estInDisp : 0),
                dspLatencyMs: currentOffsetMs > 0 ? DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs : 0,
                jitterMs: null,
                madMs: null,
                confidence: "low",
                validTaps: 0,
                offsetsMs: []
            };
        }

        // Trim single extreme accidental mis-tap when >= 4 measured taps are present
        let inliers = list;
        if (list.length >= 4) {
            const initMed = _median(list);
            const initMad = _median(list.map((v) => Math.abs(v - initMed)));
            const thresh = Math.max(60, 3.0 * 1.4826 * initMad);
            const kept = list.filter((v) => Math.abs(v - initMed) <= thresh);
            if (kept.length >= 3) inliers = kept;
        }

        const medianOffsetMs = _round1(_median(inliers));
        const madMs = _round1(1.4826 * _median(inliers.map((v) => Math.abs(v - medianOffsetMs))));
        const stdMs = _round1(_stdDev(inliers));
        const jitterMs = stdMs;

        const audioVisualOffsetMs = Math.round(_clamp(currentOffsetMs + medianOffsetMs, 0, 450));
        const micRoundTripMs = audioVisualOffsetMs > 0
            ? Math.round(_clamp(audioVisualOffsetMs + estInDisp, 0, 600))
            : 0;
        const dspLatencyMs = audioVisualOffsetMs > 0
            ? DEFAULT_PLATFORM_BASELINES.defaultDspLatencyMs
            : 0;

        let confidence = "low";
        if (inliers.length >= 5 && jitterMs <= 22) {
            confidence = "high";
        } else if (inliers.length >= 4 && jitterMs <= 45) {
            confidence = "medium";
        }

        return {
            ok: inliers.length >= 3,
            medianOffsetMs,
            audioVisualOffsetMs,
            micRoundTripMs,
            dspLatencyMs,
            jitterMs,
            madMs,
            confidence,
            validTaps: inliers.length,
            offsetsMs: inliers.map((v) => _round1(v))
        };
    }

    analyze() {
        const measuredOffsets = this.taps
            .filter((t) => !t.isWarmup)
            .map((t) => t.signedOffsetMs);
        const analysis = TapBeatCalibrator.analyzeOffsets(measuredOffsets, {
            currentOffsetMs: this.currentOffsetMs,
            isAndroid: this.isAndroid,
            estimatedInputPlusDisplayMs: this.estimatedInputPlusDisplayMs
        });
        return {
            ...analysis,
            totalTaps: this.taps.length,
            warmupTaps: this.warmupTaps
        };
    }

    getResult() {
        return this.analyze();
    }

    getProgress() {
        const tapCount = this.taps.length;
        const measuredCount = Math.max(0, tapCount - this.warmupTaps);
        const lastTap = tapCount > 0 ? this.taps[tapCount - 1] : null;
        const complete = tapCount >= this.totalTaps;
        return {
            tapCount,
            totalTaps: this.totalTaps,
            warmupTaps: this.warmupTaps,
            measuredCount,
            remainingTaps: Math.max(0, this.totalTaps - tapCount),
            isWarmup: lastTap ? lastTap.isWarmup : (tapCount < this.warmupTaps),
            lastOffsetMs: lastTap ? lastTap.signedOffsetMs : null,
            complete,
            result: complete ? this.analyze() : null
        };
    }
}
