/**
 * Learn Music — Optional Per-Session Feedback Manager
 *
 * Persists optional user ratings (1–5 stars), quick tags, written comments, and
 * structured lesson/part/session metadata via `POST /api/feedback` with an
 * automatic `localStorage["music_learner_session_feedback_v1"]` fallback (and an
 * in-memory fallback for headless JavaScriptCore `jsc` verification).
 */

export const FEEDBACK_STORAGE_KEY = "music_learner_session_feedback_v1";

export const FEEDBACK_QUICK_TAGS = [
    "Great song",
    "Sync off",
    "Too easy",
    "Too hard",
    "Too synthetic",
    "Love lyrics",
    "Play-Along tone"
];

const IN_MEMORY_FEEDBACK_STORE = new Map();
const VALID_INSTRUMENTS = new Set(["piano", "ukulele", "guitar", "vocal"]);

function resolveStorageBackend(customStorage = null) {
    if (customStorage && typeof customStorage.getItem === "function" && typeof customStorage.setItem === "function") {
        return customStorage;
    }
    try {
        if (
            typeof localStorage !== "undefined" &&
            localStorage &&
            typeof localStorage.getItem === "function" &&
            typeof localStorage.setItem === "function"
        ) {
            const probeKey = "__music_learner_feedback_probe__";
            localStorage.setItem(probeKey, "1");
            const ok = localStorage.getItem(probeKey) === "1";
            if (typeof localStorage.removeItem === "function") {
                localStorage.removeItem(probeKey);
            }
            if (ok) return localStorage;
        }
    } catch (_err) {
        // Headless jsc or restricted storage — use in-memory fallback
    }
    return {
        getItem: (k) => (IN_MEMORY_FEEDBACK_STORE.has(k) ? IN_MEMORY_FEEDBACK_STORE.get(k) : null),
        setItem: (k, v) => { IN_MEMORY_FEEDBACK_STORE.set(k, String(v)); },
        removeItem: (k) => { IN_MEMORY_FEEDBACK_STORE.delete(k); }
    };
}

function generateFeedbackId() {
    const ts = Date.now().toString(36);
    const rand = Math.random().toString(36).slice(2, 8);
    return `fb_${ts}_${rand}`;
}

function sanitizeRating(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    const rounded = Math.round(n);
    if (rounded < 1 || rounded > 5) return null;
    return rounded;
}

function sanitizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of tags) {
        const clean = String(raw ?? "").trim().slice(0, 48);
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
        if (out.length >= 12) break;
    }
    return out;
}

function sanitizeComment(comment) {
    if (comment === null || comment === undefined) return "";
    return String(comment).trim().slice(0, 4000);
}

function sanitizeSessionMetrics(raw) {
    if (!raw || typeof raw !== "object") return {};
    const out = {};
    if (typeof raw.accuracy === "number" && Number.isFinite(raw.accuracy)) {
        out.accuracy = Math.max(0, Math.min(100, Math.round(raw.accuracy * 10) / 10));
    }
    if (typeof raw.stars === "number" && Number.isFinite(raw.stars)) {
        out.stars = Math.max(0, Math.min(3, Math.floor(raw.stars)));
    }
    if (typeof raw.tempoMultiplier === "number" && Number.isFinite(raw.tempoMultiplier)) {
        out.tempoMultiplier = Math.round(raw.tempoMultiplier * 100) / 100;
    }
    if (typeof raw.practiceMode === "string" && raw.practiceMode.trim()) {
        out.practiceMode = raw.practiceMode.trim().slice(0, 24);
    }
    if (typeof raw.playAlongEnabled === "boolean") {
        out.playAlongEnabled = raw.playAlongEnabled;
    }
    if (typeof raw.backingEnabled === "boolean") {
        out.backingEnabled = raw.backingEnabled;
    }
    if (typeof raw.vocalEnabled === "boolean") {
        out.vocalEnabled = raw.vocalEnabled;
    }
    if (typeof raw.completed === "boolean") {
        out.completed = raw.completed;
    }
    return out;
}

function sanitizeRound(raw) {
    if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") return 1;
    const n = Math.floor(Number(raw));
    return Number.isFinite(n) && n >= 1 ? n : 1;
}

function sanitizeClearedAt(raw) {
    if (typeof raw !== "string") return null;
    const cleaned = raw.trim().slice(0, 64);
    return cleaned || null;
}

function normalizeEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const instrument = VALID_INSTRUMENTS.has(raw.instrument) ? raw.instrument : "piano";
    const levelRaw = raw.levelNumber ?? raw.level;
    const levelNum = (levelRaw !== null && levelRaw !== undefined && Number.isFinite(Number(levelRaw)))
        ? Math.max(1, Math.min(9, Math.floor(Number(levelRaw))))
        : null;
    const rating = sanitizeRating(raw.rating);
    const comment = sanitizeComment(raw.comment);
    const tags = sanitizeTags(raw.tags);
    const ts = typeof raw.timestamp === "string" && raw.timestamp.trim()
        ? raw.timestamp.trim()
        : new Date().toISOString();
    const roundNum = (raw.round !== undefined && raw.round !== null) ? sanitizeRound(raw.round) : null;

    const entry = {
        id: (typeof raw.id === "string" && raw.id.trim()) ? raw.id.trim().slice(0, 80) : generateFeedbackId(),
        timestamp: ts,
        instrument,
        levelNumber: levelNum,
        lessonId: typeof raw.lessonId === "string" && raw.lessonId.trim() ? raw.lessonId.trim().slice(0, 80) : null,
        lessonTitle: typeof raw.lessonTitle === "string" ? raw.lessonTitle.trim().slice(0, 160) : "",
        partId: typeof raw.partId === "string" && raw.partId.trim() ? raw.partId.trim().slice(0, 80) : null,
        partTitle: typeof raw.partTitle === "string" ? raw.partTitle.trim().slice(0, 160) : "",
        partType: typeof raw.partType === "string" && raw.partType.trim() ? raw.partType.trim().slice(0, 32) : "",
        songId: typeof raw.songId === "string" && raw.songId.trim() ? raw.songId.trim().slice(0, 80) : null,
        source: typeof raw.source === "string" && raw.source.trim() ? raw.source.trim().slice(0, 32) : "studio",
        isInstrumental: Boolean(raw.isInstrumental),
        rating,
        tags,
        comment,
        sessionMetrics: sanitizeSessionMetrics(raw.sessionMetrics),
        pendingSync: Boolean(raw.pendingSync)
    };
    if (roundNum !== null) {
        entry.round = roundNum;
    }
    return entry;
}

function sortEntriesNewestFirst(entries) {
    return [...entries].sort((a, b) => {
        const ta = Date.parse(a?.timestamp || "") || 0;
        const tb = Date.parse(b?.timestamp || "") || 0;
        if (tb !== ta) return tb - ta;
        return String(b?.id || "").localeCompare(String(a?.id || ""));
    });
}

function matchesFilters(entry, filters = {}) {
    if (!entry) return false;
    if (filters.instrument && entry.instrument !== filters.instrument) return false;
    const filterLevel = filters.level ?? filters.levelNumber;
    if (filterLevel !== undefined && filterLevel !== null && filterLevel !== "") {
        if (Number(entry.levelNumber) !== Number(filterLevel)) return false;
    }
    if (filters.lessonId && entry.lessonId !== filters.lessonId) return false;
    if (filters.partId && entry.partId !== filters.partId) return false;
    return true;
}

export function computeFeedbackSummary(entries = []) {
    const list = Array.isArray(entries) ? entries : [];
    const byInstrument = {};
    const byLevel = {};
    const topTags = {};
    let ratingSum = 0;
    let ratedCount = 0;

    for (const e of list) {
        if (!e || typeof e !== "object") continue;
        const inst = e.instrument || "piano";
        if (!byInstrument[inst]) {
            byInstrument[inst] = { count: 0, ratedCount: 0, ratingSum: 0, avgRating: null };
        }
        byInstrument[inst].count += 1;

        const hasRating = typeof e.rating === "number" && e.rating >= 1 && e.rating <= 5;
        if (hasRating) {
            ratingSum += e.rating;
            ratedCount += 1;
            byInstrument[inst].ratedCount += 1;
            byInstrument[inst].ratingSum += e.rating;
        }

        if (e.levelNumber !== null && e.levelNumber !== undefined) {
            const lvKey = String(e.levelNumber);
            if (!byLevel[lvKey]) {
                byLevel[lvKey] = { count: 0, ratedCount: 0, ratingSum: 0, avgRating: null };
            }
            byLevel[lvKey].count += 1;
            if (hasRating) {
                byLevel[lvKey].ratedCount += 1;
                byLevel[lvKey].ratingSum += e.rating;
            }
        }

        if (Array.isArray(e.tags)) {
            for (const tag of e.tags) {
                if (!tag) continue;
                topTags[tag] = (topTags[tag] || 0) + 1;
            }
        }
    }

    for (const key of Object.keys(byInstrument)) {
        const b = byInstrument[key];
        b.avgRating = b.ratedCount > 0 ? Math.round((b.ratingSum / b.ratedCount) * 100) / 100 : null;
        delete b.ratingSum;
    }
    for (const key of Object.keys(byLevel)) {
        const b = byLevel[key];
        b.avgRating = b.ratedCount > 0 ? Math.round((b.ratingSum / b.ratedCount) * 100) / 100 : null;
        delete b.ratingSum;
    }

    return {
        totalCount: list.length,
        ratedCount,
        averageRating: ratedCount > 0 ? Math.round((ratingSum / ratedCount) * 100) / 100 : null,
        byInstrument,
        byLevel,
        topTags
    };
}

export class SessionFeedbackManager {
    static STORAGE_KEY = FEEDBACK_STORAGE_KEY;
    static QUICK_TAGS = FEEDBACK_QUICK_TAGS;

    constructor(options = {}) {
        this.storageKey = options.storageKey || FEEDBACK_STORAGE_KEY;
        this.apiBase = typeof options.apiBase === "string" ? options.apiBase.replace(/\/+$/, "") : "";
        this.storage = resolveStorageBackend(options.storage || null);
        this.fetchImpl = typeof options.fetchImpl === "function"
            ? options.fetchImpl
            : (typeof fetch === "function" ? fetch.bind(globalThis) : null);
        this.onChange = typeof options.onChange === "function" ? options.onChange : null;

        const initialState = this._readLocalState();
        this._round = initialState.round;
        this._clearedAt = initialState.clearedAt;
        this._entries = initialState.entries;
    }

    _readLocalState() {
        try {
            const raw = this.storage.getItem(this.storageKey);
            if (!raw) return { round: 1, clearedAt: null, entries: [] };
            const parsed = JSON.parse(raw);
            const list = Array.isArray(parsed)
                ? parsed
                : (Array.isArray(parsed?.entries) ? parsed.entries : []);
            const round = Array.isArray(parsed) ? 1 : sanitizeRound(parsed?.round);
            const clearedAt = Array.isArray(parsed) ? null : sanitizeClearedAt(parsed?.clearedAt);
            return {
                round,
                clearedAt,
                entries: sortEntriesNewestFirst(list.map(normalizeEntry).filter(Boolean))
            };
        } catch (_err) {
            return { round: 1, clearedAt: null, entries: [] };
        }
    }

    _readLocalEntries() {
        return this._readLocalState().entries;
    }

    _writeLocalEntries(entries) {
        this._entries = sortEntriesNewestFirst(entries);
        try {
            this.storage.setItem(this.storageKey, JSON.stringify({
                version: 1,
                round: this._round,
                clearedAt: this._clearedAt,
                updatedAt: new Date().toISOString(),
                entries: this._entries
            }));
        } catch (_err) {
            // Safe ignore if storage quota exceeded
        }
    }

    getRound() {
        return this._round;
    }

    getClearedAt() {
        return this._clearedAt;
    }

    _upsertLocal(entry) {
        const norm = normalizeEntry(entry);
        if (!norm) return null;
        const next = this._entries.filter((e) => e.id !== norm.id);
        next.push(norm);
        this._writeLocalEntries(next);
        return norm;
    }

    _notifyChange() {
        if (this.onChange) {
            try {
                this.onChange(this.getSummary(), this._entries);
            } catch (_err) {}
        }
    }

    getExportUrl() {
        return `${this.apiBase}/api/feedback/export`;
    }

    getEntries(filters = {}) {
        let list = this._entries.filter((e) => matchesFilters(e, filters));
        if (typeof filters.limit === "number" && filters.limit > 0) {
            list = list.slice(0, filters.limit);
        }
        return list;
    }

    getSummary(filters = null) {
        const subset = filters ? this.getEntries(filters) : this._entries;
        return computeFeedbackSummary(subset);
    }

    getLatestForPart(partId) {
        if (!partId) return null;
        const target = String(partId);
        return this._entries.find((e) => e && e.partId === target) || null;
    }

    getLatestForLesson(lessonId, partIds = null) {
        if (!lessonId && (!Array.isArray(partIds) || partIds.length === 0)) return null;
        const targetLesson = lessonId ? String(lessonId) : null;
        const partSet = Array.isArray(partIds) && partIds.length > 0
            ? new Set(partIds.map((p) => String(p)))
            : null;
        return this._entries.find((e) => {
            if (!e) return false;
            if (targetLesson && e.lessonId === targetLesson) return true;
            if (partSet && e.partId && partSet.has(e.partId)) return true;
            return false;
        }) || null;
    }

    /**
     * Submits optional session feedback to `POST /api/feedback` and persists to localStorage fallback.
     * Requires either an integer rating in `1..5` OR a non-empty trimmed comment.
     */
    async submitFeedback(payload = {}) {
        const rating = sanitizeRating(payload.rating);
        const comment = sanitizeComment(payload.comment);
        if (rating === null && !comment) {
            return {
                ok: false,
                error: "Please select a star rating (1–5) or write a short note."
            };
        }

        const entry = normalizeEntry({
            ...payload,
            id: payload.id || generateFeedbackId(),
            rating,
            comment,
            tags: sanitizeTags(payload.tags),
            timestamp: payload.timestamp || new Date().toISOString(),
            round: this._round,
            pendingSync: true
        });

        // Save locally first so feedback is never lost offline or on page reload
        this._upsertLocal(entry);

        const requestBody = {
            id: entry.id,
            instrument: entry.instrument,
            levelNumber: entry.levelNumber,
            lessonId: entry.lessonId,
            lessonTitle: entry.lessonTitle,
            partId: entry.partId,
            partTitle: entry.partTitle,
            partType: entry.partType,
            songId: entry.songId,
            source: entry.source,
            isInstrumental: entry.isInstrumental,
            rating: entry.rating,
            tags: entry.tags,
            comment: entry.comment,
            sessionMetrics: entry.sessionMetrics
        };

        let savedRemote = false;
        let finalEntry = entry;
        let totalCount = this._entries.length;

        if (this.fetchImpl) {
            try {
                const resp = await this.fetchImpl(`${this.apiBase}/api/feedback`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody)
                });
                if (resp && resp.ok) {
                    const data = await resp.json();
                    if (data && data.ok && data.entry) {
                        savedRemote = true;
                        if (data.round !== undefined && data.round !== null) {
                            this._round = sanitizeRound(data.round);
                        }
                        if ("clearedAt" in data) {
                            this._clearedAt = sanitizeClearedAt(data.clearedAt);
                        }
                        finalEntry = this._upsertLocal({
                            ...entry,
                            ...data.entry,
                            round: this._round,
                            pendingSync: false
                        }) || entry;
                        if (typeof data.totalCount === "number") {
                            totalCount = Math.max(data.totalCount, this._entries.length);
                        }
                    }
                }
            } catch (_err) {
                // Offline or headless — keep localStorage fallback safely
            }
        }

        this._notifyChange();
        return {
            ok: true,
            savedRemote,
            entry: finalEntry,
            totalCount
        };
    }

    /**
     * Fetches feedback entries from `GET /api/feedback` and merges with local fallback entries.
     */
    async loadFeedback(filters = {}) {
        const params = [];
        if (filters && filters.instrument) {
            params.push(`instrument=${encodeURIComponent(String(filters.instrument))}`);
        }
        const lv = filters?.level ?? filters?.levelNumber;
        if (lv !== undefined && lv !== null && lv !== "") {
            params.push(`level=${encodeURIComponent(String(lv))}`);
        }
        if (filters && filters.lessonId) {
            params.push(`lessonId=${encodeURIComponent(String(filters.lessonId))}`);
        }
        if (filters && filters.partId) {
            params.push(`partId=${encodeURIComponent(String(filters.partId))}`);
        }
        const query = params.length > 0 ? `?${params.join("&")}` : "";
        const isUnfiltered = params.length === 0;

        let fromServer = false;
        let serverEntries = null;
        let serverRound = null;
        let serverClearedAt = undefined;

        if (this.fetchImpl) {
            try {
                const resp = await this.fetchImpl(`${this.apiBase}/api/feedback${query}`, {
                    method: "GET",
                    headers: { Accept: "application/json" }
                });
                if (resp && resp.ok) {
                    const data = await resp.json();
                    if (data && data.ok && Array.isArray(data.entries)) {
                        fromServer = true;
                        if (data.round !== undefined && data.round !== null) {
                            serverRound = sanitizeRound(data.round);
                        }
                        if ("clearedAt" in data) {
                            serverClearedAt = sanitizeClearedAt(data.clearedAt);
                        }
                        const effectiveRound = serverRound ?? this._round;
                        serverEntries = data.entries
                            .map((e) => normalizeEntry({ ...e, round: effectiveRound, pendingSync: false }))
                            .filter(Boolean);
                    }
                }
            } catch (_err) {
                // Offline or headless — serve local cache
            }
        }

        if (fromServer && Array.isArray(serverEntries)) {
            if (isUnfiltered) {
                const prevRound = this._round;
                const nextRound = serverRound !== null ? serverRound : prevRound;
                const nextClearedAt = serverClearedAt !== undefined ? serverClearedAt : this._clearedAt;
                const clearedAtMs = nextClearedAt ? Date.parse(nextClearedAt) : NaN;
                const hasClearedBoundary = Number.isFinite(clearedAtMs);

                const byId = new Map();
                // Keep only genuinely post-clear / current-round unsynced local entries;
                // purge all stale entries from prior rounds (even pendingSync) so cleared rounds never resurrect!
                for (const loc of this._entries) {
                    if (!loc || !loc.pendingSync) continue;
                    const locRound = loc.round !== undefined && loc.round !== null
                        ? sanitizeRound(loc.round)
                        : prevRound;
                    if (nextRound > locRound) continue;
                    if (hasClearedBoundary) {
                        const locTs = Date.parse(loc.timestamp || "");
                        if (!Number.isFinite(locTs) || locTs <= clearedAtMs) continue;
                    }
                    byId.set(loc.id, loc);
                }
                for (const srv of serverEntries) {
                    byId.set(srv.id, srv);
                }
                this._round = nextRound;
                this._clearedAt = nextClearedAt;
                this._writeLocalEntries(Array.from(byId.values()));
                this._notifyChange();
                return {
                    ok: true,
                    fromServer: true,
                    round: this._round,
                    clearedAt: this._clearedAt,
                    entries: [...this._entries],
                    count: this._entries.length,
                    totalCount: this._entries.length,
                    summary: this.getSummary()
                };
            }

            // Filtered query: merge matching local entries with server entries
            const merged = new Map();
            for (const loc of this.getEntries(filters)) {
                merged.set(loc.id, loc);
            }
            for (const srv of serverEntries) {
                merged.set(srv.id, srv);
                this._upsertLocal(srv);
            }
            const sorted = sortEntriesNewestFirst(Array.from(merged.values()));
            return {
                ok: true,
                fromServer: true,
                entries: sorted,
                count: sorted.length,
                totalCount: Math.max(this._entries.length, sorted.length),
                summary: computeFeedbackSummary(sorted)
            };
        }

        const localFiltered = this.getEntries(filters);
        return {
            ok: true,
            fromServer: false,
            entries: localFiltered,
            count: localFiltered.length,
            totalCount: this._entries.length,
            summary: computeFeedbackSummary(localFiltered)
        };
    }

    clearLocalCache(options = {}) {
        this._entries = [];
        if (options && options.round !== undefined && options.round !== null) {
            this._round = sanitizeRound(options.round);
        }
        if (options && "clearedAt" in options) {
            this._clearedAt = sanitizeClearedAt(options.clearedAt);
        }
        try {
            if (options && (options.round !== undefined || "clearedAt" in options)) {
                this.storage.setItem(this.storageKey, JSON.stringify({
                    version: 1,
                    round: this._round,
                    clearedAt: this._clearedAt,
                    updatedAt: new Date().toISOString(),
                    entries: []
                }));
            } else if (typeof this.storage.removeItem === "function") {
                this.storage.removeItem(this.storageKey);
            } else {
                this.storage.setItem(this.storageKey, JSON.stringify({
                    version: 1,
                    round: this._round,
                    clearedAt: this._clearedAt,
                    entries: []
                }));
            }
        } catch (_err) {}
        this._notifyChange();
    }
}
