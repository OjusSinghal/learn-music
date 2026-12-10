/**
 * Structured Piano Curriculum — Levels 1 to 4 (Foundations & Roadmap)
 *
 * Playable Levels 1–3 come directly from the verified Worldwide Public-Domain
 * real-song curricula (`./real_songs_l1_l2.js` & `./real_songs_l3.js`, 12 lessons ·
 * 38 musical-form parts, 100% white keys across L1–L3, <= 1 new chord per lesson:
 * C -> G -> F -> Am -> G7 -> Dm).
 *
 * Level 4 is a structured Coming Soon roadmap stub sourced from `./chord_theory.js`
 * (`comingSoon: true, lessons: []`) alongside Levels 5–9 (`./levels_5_to_9.js`).
 */

import { PianoFingeringEngine } from "../engine/fingering.js";
import { PIANO_REAL_SONG_LEVELS_1_2 } from "./real_songs_l1_l2.js";
import { PIANO_REAL_SONG_LEVEL_3 } from "./real_songs_l3.js";
import { LEVELS_3_TO_9_ROADMAP } from "./chord_theory.js";

const PIANO_L4_STUBS = (LEVELS_3_TO_9_ROADMAP.piano || [])
    .filter((lvl) => lvl.level === 4)
    .map((lvl) => ({
        ...lvl,
        instrument: "piano",
        comingSoon: true,
        lessons: []
    }));

const RAW_LEVELS_1_TO_4 = [
    ...PIANO_REAL_SONG_LEVELS_1_2,
    ...PIANO_REAL_SONG_LEVEL_3,
    ...PIANO_L4_STUBS
];

export const LEVELS_1_TO_4 = RAW_LEVELS_1_TO_4.map((levelObj) => ({
    ...levelObj,
    comingSoon: Boolean(levelObj.comingSoon),
    lessons: Array.isArray(levelObj.lessons)
        ? levelObj.lessons.map((lesson) => ({
            ...lesson,
            parts: Array.isArray(lesson.parts)
                ? lesson.parts.map((part) => ({
                    ...part,
                    song: part.song ? PianoFingeringEngine.ensureSongFingering(part.song) : null
                }))
                : []
        }))
        : []
}));
