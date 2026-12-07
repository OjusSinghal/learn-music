/**
 * Structured Piano Curriculum — Levels 5 to 9 (Coming Soon Roadmap)
 *
 * Levels 5–9 are structured Coming Soon roadmap stubs sourced from `./chord_theory.js`
 * (`comingSoon: true, lessons: []`), displaying planned chords, techniques, and
 * curated spiral milestones (including Ode to Joy Tiers 2 & 3 at Levels 5 & 8,
 * and Amazing Grace Tier 3 at Level 9) while playable Levels 1 & 2 are refined.
 */

import { LEVELS_3_TO_9_ROADMAP } from "./chord_theory.js";

const RAW_LEVELS_5_TO_9 = (LEVELS_3_TO_9_ROADMAP.piano || [])
    .filter((lvl) => lvl.level >= 5 && lvl.level <= 9)
    .map((lvl) => ({
        ...lvl,
        instrument: "piano",
        comingSoon: true,
        lessons: []
    }));

export const LEVELS_5_TO_9 = RAW_LEVELS_5_TO_9.map((levelObj) => ({
    ...levelObj,
    comingSoon: true,
    lessons: []
}));
