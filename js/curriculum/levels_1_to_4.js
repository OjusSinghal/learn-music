/**
 * Structured Piano Curriculum — Levels 1 to 4 (Foundations & Roadmap)
 *
 * Playable Levels 1–2 come directly from the verified Worldwide Public-Domain
 * real-song curriculum (`./real_songs_l1_l2.js`, 8 lessons · 25 musical-form parts,
 * 100% white keys, <= 1 new chord per lesson: C -> G -> F -> Am).
 *
 * Levels 3–4 are structured Coming Soon roadmap stubs sourced from `./chord_theory.js`
 * (`comingSoon: true, lessons: []`) while Levels 1 & 2 are tuned with learner feedback.
 */

import { PianoFingeringEngine } from "../engine/fingering.js";
import { PIANO_REAL_SONG_LEVELS_1_2 } from "./real_songs_l1_l2.js";
import { LEVELS_3_TO_9_ROADMAP } from "./chord_theory.js";

const PIANO_L3_L4_STUBS = (LEVELS_3_TO_9_ROADMAP.piano || [])
    .filter((lvl) => lvl.level === 3 || lvl.level === 4)
    .map((lvl) => ({
        ...lvl,
        instrument: "piano",
        comingSoon: true,
        lessons: []
    }));

const RAW_LEVELS_1_TO_4 = [
    ...PIANO_REAL_SONG_LEVELS_1_2,
    ...PIANO_L3_L4_STUBS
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
