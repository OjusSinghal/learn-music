/**
 * Structured Acoustic Guitar Conservatory Curriculum (Levels 1–9)
 *
 * Mirrors the exact conservatory schema & O(1) lookup API of `js/curriculum/index.js`
 * and `js/ukulele/curriculum.js`:
 *   - Playable Levels 1–3 (`gtr_level_1`, `gtr_level_2`, `gtr_level_3`): 12 verified
 *     Worldwide-PD real-song lessons · 38 musical-form parts (4 Solo · 6 Chords · 2 Combined;
 *     frets 0–3 in L1–L2 & 0–4 in L3, Campfire Strum, 0 skips; <= 1 new chord/lesson:
 *     Em -> D -> G -> C -> A -> E -> Am) from `../curriculum/real_songs_l1_l2.js` and
 *     `../curriculum/real_songs_l3.js`.
 *   - Levels 4–9 (`gtr_level_4` .. `gtr_level_9`): Structured Coming Soon roadmap stubs
 *     (`comingSoon: true, lessons: []`) sourced from `../curriculum/chord_theory.js`.
 *
 * Standard Linear 6-String Steel-String Acoustic Guitar Tuning (`E2-A2-D3-G3-B3-E4`, frets `0..12`, MIDI `40..76`).
 * All IDs are prefixed `gtr_` so they NEVER collide with Piano, Ukulele, or Vocal IDs.
 */

import { GUITAR_REAL_SONG_LEVELS_1_2 } from "../curriculum/real_songs_l1_l2.js";
import { GUITAR_REAL_SONG_LEVEL_3 } from "../curriculum/real_songs_l3.js";
import { LEVELS_3_TO_9_ROADMAP } from "../curriculum/chord_theory.js";

/**
 * Curated progressive steel-string acoustic guitar strumming pattern registry (Levels 1–9).
 * Each entry exposes structured `{ id, name, notation, beats, description }` metadata
 * shared by curriculum parts, songs, Studio pattern badges, and the Chord How-To popover.
 */
const RAW_GUITAR_STRUM_PATTERNS = {
    whole_44: {
        id: "whole_44",
        name: "Whole-Note Down",
        notation: "D - - -",
        description: "One lush full-chord down-strum on beat 1 letting all active strings ring",
        beats: [
            { beat: 0, dur: 4, dir: "down" }
        ]
    },
    half_44: {
        id: "half_44",
        name: "Half-Note Pulse",
        notation: "D - D -",
        description: "Steady half-note down-strums on beats 1 and 3 for clean chord changes",
        beats: [
            { beat: 0, dur: 2, dir: "down" },
            { beat: 2, dur: 2, dir: "down" }
        ]
    },
    quarter_44: {
        id: "quarter_44",
        name: "Quarter-Note Drive",
        notation: "D D D D",
        description: "Even acoustic down-strums on every beat (1–2–3–4)",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 1, dir: "down" }
        ]
    },
    eighth_du_44: {
        id: "eighth_du_44",
        name: "Basic 8th Down-Up",
        notation: "D U D U D U D U",
        description: "Continuous pendulum strumming: down on beats 1–4, crisp up on every '&'",
        beats: [
            { beat: 0, dur: 0.5, dir: "down" },
            { beat: 0.5, dur: 0.5, dir: "up" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2, dur: 0.5, dir: "down" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    folk_du_44: {
        id: "folk_du_44",
        name: "Folk Down-Up",
        notation: "D - D - D - D U",
        description: "Steady acoustic down-strums with a crisp up-strum pickup on the '&' of beat 4",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    folk_pop_44: {
        id: "folk_pop_44",
        name: "Folk-Pop Groove",
        notation: "D - D U D - D U",
        description: "Driving unplugged acoustic bounce with up-strums on the '&' of beats 2 and 4",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    campfire_44: {
        id: "campfire_44",
        name: "Campfire Strum",
        notation: "D - D U - U D U",
        description: "Iconic syncopated acoustic campfire groove — keep your wrist moving on ghost beat 3",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 1, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    boom_chuck_44: {
        id: "boom_chuck_44",
        name: "Boom-Chuck Bass-Strum",
        notation: "B D B' D",
        description: "Alternating single bass plucks (beats 1 & 3) answered by crisp treble down-strums (beats 2 & 4)",
        beats: [
            { beat: 0, dur: 1, dir: "down", bassType: "root", style: "arpeggio" },
            { beat: 1, dur: 1, dir: "down", trebleStrum: true },
            { beat: 2, dur: 1, dir: "down", bassType: "alt", style: "arpeggio" },
            { beat: 3, dur: 1, dir: "down", trebleStrum: true }
        ]
    },
    boom_chuck_du_44: {
        id: "boom_chuck_du_44",
        name: "Boom-Chuck Down-Up",
        notation: "B D U B' D U",
        description: "Alternating root/5th bass plucks paired with lively down-up treble strums",
        beats: [
            { beat: 0, dur: 1, dir: "down", bassType: "root", style: "arpeggio" },
            { beat: 1, dur: 0.5, dir: "down", trebleStrum: true },
            { beat: 1.5, dur: 0.5, dir: "up", trebleStrum: true },
            { beat: 2, dur: 1, dir: "down", bassType: "alt", style: "arpeggio" },
            { beat: 3, dur: 0.5, dir: "down", trebleStrum: true },
            { beat: 3.5, dur: 0.5, dir: "up", trebleStrum: true }
        ]
    },
    reggae_skank_44: {
        id: "reggae_skank_44",
        name: "Reggae / Ska Up-Strum",
        notation: "- U - U - U - U",
        description: "Crisp syncopated off-beat up-strums on every '&' — mute cleanly between strokes",
        beats: [
            { beat: 0.5, dur: 0.5, dir: "up" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    driving_rock_44: {
        id: "driving_rock_44",
        name: "Driving 8th Groove",
        notation: "D U D - D U D U",
        description: "Energetic acoustic rock-folk 8th-note propulsion with lively down-up sweeps",
        beats: [
            { beat: 0, dur: 0.5, dir: "down" },
            { beat: 0.5, dur: 0.5, dir: "up" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 0.5, dir: "down" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    sixteenth_groove_44: {
        id: "sixteenth_groove_44",
        name: "16th-Note Acoustic Groove",
        notation: "D - - U D - U - D - - U D - U -",
        description: "Crisp dotted-8th + 16th up-strum propulsion anchored across beats 1–4",
        beats: [
            { beat: 0, dur: 0.75, dir: "down" },
            { beat: 0.75, dur: 0.25, dir: "up" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" },
            { beat: 2, dur: 0.75, dir: "down" },
            { beat: 2.75, dur: 0.25, dir: "up" },
            { beat: 3, dur: 0.5, dir: "down" },
            { beat: 3.5, dur: 0.5, dir: "up" }
        ]
    },
    jazz_four_44: {
        id: "jazz_four_44",
        name: "Four-to-the-Bar Swing",
        notation: "D D D D",
        description: "Classic acoustic four-to-the-bar quarter-note jazz swing comping",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 1, dir: "down" }
        ]
    },
    jazz_swing_44: {
        id: "jazz_swing_44",
        name: "Jazz Swing Comp",
        notation: "D - D U D - D U",
        description: "Swung acoustic jazz comping with light triplet up-strums into beats 3 and 1",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.67, dir: "down" },
            { beat: 1.67, dur: 0.33, dir: "up" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.67, dir: "down" },
            { beat: 3.67, dur: 0.33, dir: "up" }
        ]
    },
    blues_shuffle_44: {
        id: "blues_shuffle_44",
        name: "Swung Blues Shuffle",
        notation: "D - D U D - D U",
        description: "Triplet-swung 12-bar acoustic blues shuffle with snappy up-strum skip beats",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.67, dir: "down" },
            { beat: 1.67, dur: 0.33, dir: "up" },
            { beat: 2, dur: 1, dir: "down" },
            { beat: 3, dur: 0.67, dir: "down" },
            { beat: 3.67, dur: 0.33, dir: "up" }
        ]
    },
    bossa_44: {
        id: "bossa_44",
        name: "Bossa Nova Clave",
        notation: "D - - U - U D -",
        description: "Syncopated Brazilian bossa nova clave with floating off-beat up-strums",
        beats: [
            { beat: 0, dur: 1.5, dir: "down" },
            { beat: 1.5, dur: 1, dir: "up" },
            { beat: 2.5, dur: 0.5, dir: "up" },
            { beat: 3, dur: 1, dir: "down" }
        ]
    },
    waltz_whole_34: {
        id: "waltz_whole_34",
        name: "3/4 Beat-1 Ring",
        notation: "D - -",
        description: "One warm beat-1 down-strum per 3/4 measure for effortless beginner chord changes",
        beats: [
            { beat: 0, dur: 3, dir: "down" }
        ]
    },
    waltz_gentle_34: {
        id: "waltz_gentle_34",
        name: "Gentle Hymn Waltz",
        notation: "D - U",
        description: "Open 3/4 acoustic sway letting beats 1–2 ring before a light beat-3 up-strum",
        beats: [
            { beat: 0, dur: 2, dir: "down" },
            { beat: 2, dur: 1, dir: "up" }
        ]
    },
    waltz_34: {
        id: "waltz_34",
        name: "Waltz 3/4",
        notation: "D D U",
        description: "Graceful 3/4 acoustic waltz: strong beat 1 down, warm beat 2 down, lifted beat 3 up",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" },
            { beat: 2, dur: 1, dir: "up" }
        ]
    },
    waltz_boom_chuck_34: {
        id: "waltz_boom_chuck_34",
        name: "Waltz Boom-Chuck",
        notation: "B D U",
        description: "Country-folk 3/4 waltz: single root bass pluck on beat 1 answered by treble down-up strums",
        beats: [
            { beat: 0, dur: 1, dir: "down", bassType: "root", style: "arpeggio" },
            { beat: 1, dur: 1, dir: "down", trebleStrum: true },
            { beat: 2, dur: 1, dir: "up", trebleStrum: true }
        ]
    },
    duple_24: {
        id: "duple_24",
        name: "2/4 Folk Drive",
        notation: "D - D U",
        description: "Crisp 2/4 acoustic drive with a lifted up-strum on the '&' of beat 2",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 0.5, dir: "down" },
            { beat: 1.5, dur: 0.5, dir: "up" }
        ]
    },
    ballad_68: {
        id: "ballad_68",
        name: "6/8 Ballad Pulse",
        notation: "D - - D - -",
        description: "Broad compound 6/8 acoustic down-strums on dotted beats 1 and 4",
        beats: [
            { beat: 0, dur: 1, dir: "down" },
            { beat: 1, dur: 1, dir: "down" }
        ]
    },
    ballad_68_lilt: {
        id: "ballad_68_lilt",
        name: "6/8 Ballad Sway",
        notation: "D - U D - U",
        description: "Compound 6/8 rolling acoustic lilt with light up-strums on subdivisions 3 and 6",
        beats: [
            { beat: 0, dur: 0.67, dir: "down" },
            { beat: 0.67, dur: 0.33, dir: "up" },
            { beat: 1, dur: 0.67, dir: "down" },
            { beat: 1.67, dur: 0.33, dir: "up" }
        ]
    }
};

export const GUITAR_STRUM_PATTERNS = {
    ...RAW_GUITAR_STRUM_PATTERNS,
    pop_sync_44: RAW_GUITAR_STRUM_PATTERNS.folk_pop_44,
    island_44: RAW_GUITAR_STRUM_PATTERNS.campfire_44
};

/** Returns a fresh cloned `{ id, name, notation, beats, description }` pattern record. */
export function getGuitarStrumPatternMeta(patternName) {
    const def = GUITAR_STRUM_PATTERNS[patternName] || RAW_GUITAR_STRUM_PATTERNS.half_44;
    return {
        id: def.id,
        name: def.name,
        notation: def.notation,
        beats: def.beats.map((b) => ({ ...b })),
        description: def.description
    };
}

const GUITAR_L4_L9_STUBS = (LEVELS_3_TO_9_ROADMAP.guitar || [])
    .filter((lvl) => lvl.level >= 4)
    .map((lvl) => ({
        ...lvl,
        instrument: "guitar",
        comingSoon: true,
        lessons: []
    }));

const RAW_GUITAR_CURRICULUM = [
    ...GUITAR_REAL_SONG_LEVELS_1_2,
    ...GUITAR_REAL_SONG_LEVEL_3,
    ...GUITAR_L4_L9_STUBS
];

export const GUITAR_CURRICULUM = [...RAW_GUITAR_CURRICULUM].sort((a, b) => a.level - b.level);

// Pre-build O(1) lookup indices matching `js/curriculum/index.js` & `js/ukulele/curriculum.js`
const GTR_LEVEL_BY_NUMBER = new Map();
const GTR_LESSON_BY_ID = new Map();
const GTR_PART_ENTRY_BY_ID = new Map();
const GTR_SONG_ENTRY_BY_ID = new Map();
const GTR_PART_INDEX_BY_ID = new Map();
const ALL_GTR_CURRICULUM_PARTS = [];

for (const level of GUITAR_CURRICULUM) {
    GTR_LEVEL_BY_NUMBER.set(level.level, level);
    if (level.comingSoon || !Array.isArray(level.lessons) || level.lessons.length === 0) {
        continue;
    }

    for (const lesson of level.lessons) {
        if (lesson && lesson.id) {
            GTR_LESSON_BY_ID.set(lesson.id, lesson);
        }
        for (const part of lesson.parts) {
            if (!part || !part.id) continue;
            const entry = { level, lesson, part };
            const flatIdx = ALL_GTR_CURRICULUM_PARTS.length;
            ALL_GTR_CURRICULUM_PARTS.push(entry);
            GTR_PART_ENTRY_BY_ID.set(part.id, entry);
            GTR_PART_INDEX_BY_ID.set(part.id, flatIdx);

            if (part.song && part.song.id) {
                const songEntry = { level, lesson, part, song: part.song };
                GTR_SONG_ENTRY_BY_ID.set(part.song.id, songEntry);
                if (!GTR_SONG_ENTRY_BY_ID.has(part.id)) {
                    GTR_SONG_ENTRY_BY_ID.set(part.id, songEntry);
                }
            }
        }
    }
}

/** Returns sorted array of all 9 Acoustic Guitar curriculum levels (Levels 1–3 playable, 4–9 Coming Soon). */
export function getGuitarCurriculumLevels() {
    return GUITAR_CURRICULUM;
}

/** Returns a Guitar Level object by number (1..9), or null. */
export function getGuitarLevelByNumber(levelNum) {
    const num = Number(levelNum);
    if (!Number.isFinite(num)) return null;
    return GTR_LEVEL_BY_NUMBER.get(num) || null;
}

/** Returns a Guitar Lesson object by ID (e.g. "gtr_l1_lesson_1"), or null. */
export function getGuitarLessonById(lessonId) {
    if (!lessonId) return null;
    return GTR_LESSON_BY_ID.get(String(lessonId)) || null;
}

/** Returns `{ level, lesson, part }` for a Guitar part ID (e.g. "gtr_l1_1_p1"), or null. */
export function getGuitarPartById(partId) {
    if (!partId) return null;
    const key = String(partId);
    if (GTR_PART_ENTRY_BY_ID.has(key)) {
        return GTR_PART_ENTRY_BY_ID.get(key);
    }
    if (GTR_SONG_ENTRY_BY_ID.has(key)) {
        const found = GTR_SONG_ENTRY_BY_ID.get(key);
        return { level: found.level, lesson: found.lesson, part: found.part };
    }
    return null;
}

/** Returns `{ level, lesson, part }` for the next chronological playable Guitar part, or null at end. */
export function getNextGuitarPart(partId) {
    if (!partId) return null;
    const key = String(partId);
    let idx = GTR_PART_INDEX_BY_ID.get(key);
    if (idx === undefined && GTR_SONG_ENTRY_BY_ID.has(key)) {
        idx = GTR_PART_INDEX_BY_ID.get(GTR_SONG_ENTRY_BY_ID.get(key).part.id);
    }
    if (idx === undefined || idx + 1 >= ALL_GTR_CURRICULUM_PARTS.length) {
        return null;
    }
    return ALL_GTR_CURRICULUM_PARTS[idx + 1];
}

/** Returns shallow copy of all playable `{ level, lesson, part }` entries. */
export function getAllGuitarCurriculumParts() {
    return [...ALL_GTR_CURRICULUM_PARTS];
}

/** Returns `{ level, lesson, part, song }` for a Guitar curriculum song ID (or part ID), or null. */
export function getGuitarCurriculumSongById(songId) {
    if (!songId) return null;
    return GTR_SONG_ENTRY_BY_ID.get(String(songId)) || null;
}
