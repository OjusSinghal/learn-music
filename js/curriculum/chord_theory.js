/**
 * Music Learner — Chord Theory Catalog, Piano Chord Guide & Levels 3–9 Roadmap
 *
 * Headless-safe ES module (zero DOM globals) powering:
 *   1. `CHORD_THEORY_CATALOG`: Complete chord placement coaching, anchor/pivot finger
 *      mechanics, and engaging "Why is it called ___?" music theory for Ukulele
 *      (High-G GCEA), Acoustic Guitar (EADGBE), and 61-Key Piano (C2–C7, LIL >= C3).
 *   2. `getChordUnlockInfo(instrument, chordSymbol)`: Lookup + algorithmic safe fallback
 *      for the "New Chord Unlocked" popup modal.
 *   3. `getPianoChordGuide(chordSymbol)`: Structured keyboard voicing, finger numbers,
 *      canonical 5-finger colors, and audition notes for Piano's mini-keyboard SVG.
 *   4. `LEVELS_3_TO_9_ROADMAP`: Coming-Soon conservatory roadmap metadata for Levels 3–9
 *      across Piano, Ukulele, and Acoustic Guitar (~40% Solo / ~40% Chords / ~20% Combined,
 *      strictly <= 1 new chord per lesson, 4-icon Spiral Repertoire).
 */

const NOTE_NAMES_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const NOTE_NAMES_FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

const ROOT_TO_PC = {
    "C": 0, "B#": 0,
    "C#": 1, "Db": 1,
    "D": 2,
    "D#": 3, "Eb": 3,
    "E": 4, "Fb": 4,
    "F": 5, "E#": 5,
    "F#": 6, "Gb": 6,
    "G": 7,
    "G#": 8, "Ab": 8,
    "A": 9,
    "A#": 10, "Bb": 10,
    "B": 11, "Cb": 11
};

const PIANO_FINGER_STYLES = {
    1: { label: "T", name: "Thumb", color: "#48A870" },
    2: { label: "1", name: "Index", color: "#F0C830" },
    3: { label: "2", name: "Middle", color: "#6848F8" },
    4: { label: "3", name: "Ring", color: "#4090F8" },
    5: { label: "4", name: "Pinky", color: "#E86078" }
};

function normalizeInstrument(instrument) {
    const raw = String(instrument || "piano").trim().toLowerCase();
    if (raw === "ukulele" || raw === "uku") return "ukulele";
    if (raw === "guitar" || raw === "gtr" || raw === "acoustic_guitar") return "guitar";
    return "piano";
}

function normalizeChordKey(symbol) {
    if (typeof symbol !== "string") return "";
    let s = symbol.trim();
    if (!s) return "";
    s = s.replace(/♭/g, "b").replace(/♯/g, "#").replace(/Δ/g, "maj");
    // Normalize common suffixes without breaking root case
    s = s.replace(/^([A-Ga-g][#b]?)/, (_, root) => root[0].toUpperCase() + root.slice(1));
    s = s.replace(/min7b5/i, "m7b5")
        .replace(/min7/i, "m7")
        .replace(/min9/i, "m9")
        .replace(/min$/i, "m")
        .replace(/M7$/, "maj7")
        .replace(/M9$/, "maj9");
    return s;
}

const ENHARMONIC_SYNONYMS = {
    "Db": "C#", "D#": "Eb", "Gb": "F#", "G#": "Ab", "A#": "Bb",
    "C#": "Db", "Eb": "D#", "F#": "Gb", "Ab": "G#", "Bb": "A#"
};

function lookupInMap(map, symbol) {
    if (!map || !symbol) return null;
    const norm = normalizeChordKey(symbol);
    if (map[norm]) return map[norm];
    const m = norm.match(/^([A-G][#b]?)(.*)$/);
    if (m && ENHARMONIC_SYNONYMS[m[1]]) {
        const alt = ENHARMONIC_SYNONYMS[m[1]] + m[2];
        if (map[alt]) return map[alt];
    }
    // Strip slash bass only if exact slash chord isn't in catalog
    if (norm.includes("/")) {
        const base = norm.split("/")[0];
        if (map[base]) return map[base];
    }
    return null;
}

function midiToNoteName(midi, preferFlat = false) {
    const m = Math.round(Number(midi));
    const names = preferFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
    const octave = Math.floor(m / 12) - 1;
    return `${names[((m % 12) + 12) % 12]}${octave}`;
}

function parseChordSymbolBasic(symbol) {
    const norm = normalizeChordKey(symbol) || "C";
    const [mainPart, bassPart] = norm.split("/");
    const match = mainPart.match(/^([A-G][#b]?)(.*)$/);
    const root = match ? match[1] : "C";
    const suffix = match ? match[2] : "";
    const rootPc = ROOT_TO_PC[root] ?? 0;
    const preferFlat = root.includes("b") || root === "F";
    return {
        symbol: norm,
        root,
        rootPc,
        suffix,
        bass: bassPart || null,
        preferFlat
    };
}

function inferQualityMeta(suffix) {
    const s = suffix || "";
    if (s === "" || s === "maj") {
        return {
            name: "Major",
            qualityLabel: "Major Triad",
            intervals: [0, 4, 7],
            degreeNames: ["Root (1)", "Major 3rd (+4 semitones)", "Perfect 5th (+7 semitones)"],
            mood: "bright, open, and resolved"
        };
    }
    if (s === "m") {
        return {
            name: "Minor",
            qualityLabel: "Minor Triad",
            intervals: [0, 3, 7],
            degreeNames: ["Root (1)", "Minor 3rd (+3 semitones)", "Perfect 5th (+7 semitones)"],
            mood: "warm, reflective, and expressive"
        };
    }
    if (s === "7") {
        return {
            name: "Dominant 7th",
            qualityLabel: "Dominant 7th",
            intervals: [0, 4, 7, 10],
            degreeNames: ["Root (1)", "Major 3rd (+4)", "Perfect 5th (+7)", "Flat 7th (+10)"],
            mood: "bluesy and full of forward tension pulling back home"
        };
    }
    if (s === "maj7") {
        return {
            name: "Major 7th",
            qualityLabel: "Major 7th",
            intervals: [0, 4, 7, 11],
            degreeNames: ["Root (1)", "Major 3rd (+4)", "Perfect 5th (+7)", "Major 7th (+11)"],
            mood: "dreamy, lush, and jazz-inflected"
        };
    }
    if (s === "m7") {
        return {
            name: "Minor 7th",
            qualityLabel: "Minor 7th",
            intervals: [0, 3, 7, 10],
            degreeNames: ["Root (1)", "Minor 3rd (+3)", "Perfect 5th (+7)", "Flat 7th (+10)"],
            mood: "mellow, velvety, and soulful"
        };
    }
    if (s === "sus2") {
        return {
            name: "Suspended 2nd",
            qualityLabel: "Suspended 2nd",
            intervals: [0, 2, 7],
            degreeNames: ["Root (1)", "Major 2nd (+2)", "Perfect 5th (+7)"],
            mood: "floating, airy, and neither major nor minor"
        };
    }
    if (s === "sus4") {
        return {
            name: "Suspended 4th",
            qualityLabel: "Suspended 4th",
            intervals: [0, 5, 7],
            degreeNames: ["Root (1)", "Perfect 4th (+5)", "Perfect 5th (+7)"],
            mood: "lifted and eager to resolve back to the 3rd"
        };
    }
    if (s === "add9") {
        return {
            name: "Add 9",
            qualityLabel: "Added 9th",
            intervals: [0, 4, 7, 14],
            degreeNames: ["Root (1)", "Major 3rd (+4)", "Perfect 5th (+7)", "Major 9th (+14)"],
            mood: "sparkling, shimmering, and modern acoustic"
        };
    }
    if (s === "m9") {
        return {
            name: "Minor 9th",
            qualityLabel: "Minor 9th",
            intervals: [0, 3, 7, 10, 14],
            degreeNames: ["Root (1)", "Minor 3rd (+3)", "Perfect 5th (+7)", "Flat 7th (+10)", "Major 9th (+14)"],
            mood: "rich, contemporary neo-soul and jazz warmth"
        };
    }
    if (s === "maj9") {
        return {
            name: "Major 9th",
            qualityLabel: "Major 9th",
            intervals: [0, 4, 7, 11, 14],
            degreeNames: ["Root (1)", "Major 3rd (+4)", "Perfect 5th (+7)", "Major 7th (+11)", "Major 9th (+14)"],
            mood: "radiant, cinematic jazz harmony"
        };
    }
    if (s === "dim7") {
        return {
            name: "Diminished 7th",
            qualityLabel: "Diminished 7th",
            intervals: [0, 3, 6, 9],
            degreeNames: ["Root (1)", "Minor 3rd (+3)", "Diminished 5th (+6)", "Diminished 7th (+9)"],
            mood: "dramatic, symmetrical, and suspenseful"
        };
    }
    if (s === "6") {
        return {
            name: "Major 6th",
            qualityLabel: "Major 6th",
            intervals: [0, 4, 7, 9],
            degreeNames: ["Root (1)", "Major 3rd (+4)", "Perfect 5th (+7)", "Major 6th (+9)"],
            mood: "sunny, vintage, and open"
        };
    }
    return {
        name: s || "Major",
        qualityLabel: "Chord Voicing",
        intervals: [0, 4, 7],
        degreeNames: ["Root (1)", "3rd", "5th"],
        mood: "balanced and harmonic"
    };
}

/* ============================================================================
   1. CHORD_THEORY_CATALOG — Ukulele (High-G GCEA), Guitar (EADGBE), Piano (C2–C7)
   ============================================================================ */

export const CHORD_THEORY_CATALOG = {
    /* ------------------------------------------------------------------------
       HIGH-G UKULELE ([G4=67, C4=60, E4=64, A4=69])
       Progression L1–L2: C -> Am -> F -> G7 | L3–L9: G, D, Em, Dm, E7, A, Bm, Bb, C7, Dm7, Cmaj7, Gm, E, Bbmaj7, Fm
       ------------------------------------------------------------------------ */
    ukulele: {
        "C": {
            symbol: "C",
            displayName: "C Major",
            qualityLabel: "Major Triad",
            instrument: "ukulele",
            unlockedAtLevel: 1,
            unlockedAtLesson: 2,
            difficultyBadge: "1 Finger · First Chord",
            frets: [0, 0, 0, 3],
            fingers: [0, 0, 0, 3],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Let the G, C, and E strings ring completely open.",
                "Curve finger 3 (ring) and press on the A string, 3rd fret — just behind the metal fret wire.",
                "Strum smoothly downward across all four nylon strings."
            ],
            anchorTip: "Always use your ring finger (3), not your index finger! That parks fingers 1 and 2 right above frets 1 and 2 for Am, F, and G7.",
            theoryHeadline: "Why is it called C Major?",
            intervalFormula: "Root (C) + Major 3rd (+4 semitones = E) + Perfect 5th (+7 semitones = G)",
            notesInChord: ["C", "E", "G"],
            theoryBody: "Every major chord stacks a Root, a bright Major 3rd (+4 half-steps), and a steady Perfect 5th (+7 half-steps). Your open G, C, and E strings already give you three of the notes — fretting the A string at fret 3 turns A into high C, completing a sparkling C–E–G triad!"
        },
        "Am": {
            symbol: "Am",
            displayName: "A Minor",
            qualityLabel: "Minor Triad",
            instrument: "ukulele",
            unlockedAtLevel: 1,
            unlockedAtLesson: 4,
            difficultyBadge: "1 Finger · Minor Mood",
            frets: [2, 0, 0, 0],
            fingers: [2, 0, 0, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 2 (middle) on the G string (closest to your chin), 2nd fret.",
                "Arch your middle finger tall at the knuckle so it never brushes the open C string underneath.",
                "Leave C, E, and A completely open and strum all four strings."
            ],
            anchorTip: "Use finger 2 (middle) here! Switching C ↔ Am is an effortless 1-finger swap (ring on A3 ↔ middle on G2), and finger 2 stays glued down for F Major next!",
            theoryHeadline: "Why is it called A Minor?",
            intervalFormula: "Root (A) + Minor 3rd (+3 semitones = C) + Perfect 5th (+7 semitones = E)",
            notesInChord: ["A", "C", "E"],
            theoryBody: "A minor chord shrinks the 3rd by just 1 semitone compared to major (+3 half-steps instead of +4). Starting on A gives A–C–E: that single half-step lower 3rd creates minor's warm, soulful mood — and because Am shares C and E with C Major, they sound like instant musical cousins!"
        },
        "F": {
            symbol: "F",
            displayName: "F Major",
            qualityLabel: "Major Triad",
            instrument: "ukulele",
            unlockedAtLevel: 2,
            unlockedAtLesson: 1,
            difficultyBadge: "2 Fingers · Anchor Chord",
            frets: [2, 0, 1, 0],
            fingers: [2, 0, 1, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Start from Am: place finger 2 (middle) on the G string, 2nd fret.",
                "Without lifting finger 2, add finger 1 (index) on the E string, 1st fret.",
                "Curve both fingertips upright so the open C and A strings ring clearly between them."
            ],
            anchorTip: "Golden Anchor (Am ↔ F): Your middle finger (2) NEVER leaves G-string fret 2 when moving between Am and F!",
            theoryHeadline: "Why is it called F Major?",
            intervalFormula: "Root (F) + Major 3rd (+4 semitones = A) + Perfect 5th (+7 semitones = C)",
            notesInChord: ["F", "A", "C"],
            theoryBody: "Count up the Major formula from Root F (E-string fret 1): +4 semitones lands on A (doubled on G fret 2 and open A!), and +7 semitones lands on open C. Just two fingers unlock the warm F–A–C triad used in thousands of folk and pop songs."
        },
        "G7": {
            symbol: "G7",
            displayName: "G Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "ukulele",
            unlockedAtLevel: 2,
            unlockedAtLesson: 3,
            difficultyBadge: "3 Fingers · Pivot Triangle",
            frets: [0, 2, 1, 2],
            fingers: [0, 2, 1, 3],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Leave the top G string open.",
                "Keep finger 1 (index) on the E string, 1st fret (same spot as F!).",
                "Place finger 2 (middle) on the C string, 2nd fret.",
                "Place finger 3 (ring) on the A string, 2nd fret to form a tight triangle."
            ],
            anchorTip: "Golden Pivot (F ↔ G7): Leave index finger 1 pinned on E1, swivel your wrist slightly toward the tuning pegs, and drop fingers 2 & 3! To return to C, just slide ring finger 3 up 1 fret (A2 → A3).",
            theoryHeadline: "Why is it called G7 (G Dominant 7th)?",
            intervalFormula: "Root (G) + Major 3rd (+4 = B) + Perfect 5th (+7 = D) + Flat 7th (+10 = F)",
            notesInChord: ["G", "B", "D", "F"],
            theoryBody: "A '7' chord adds a fourth note — the flat 7th (+10 semitones above the root) — to a major triad. Adding F to G–B–D creates a sparkling 6-semitone tension (tritone) between B and F that pulls magnetically back home to C Major!"
        },
        "G": {
            symbol: "G",
            displayName: "G Major",
            qualityLabel: "Major Triad",
            instrument: "ukulele",
            unlockedAtLevel: 3,
            unlockedAtLesson: 1,
            difficultyBadge: "3 Fingers · Tripod Shape",
            frets: [0, 2, 3, 2],
            fingers: [0, 1, 3, 2],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Leave the top G string open.",
                "Place finger 1 (index) on the C string, 2nd fret.",
                "Place finger 2 (middle) on the A string, 2nd fret.",
                "Tuck finger 3 (ring) onto the E string, 3rd fret between them."
            ],
            anchorTip: "Coming from C (ring finger on A3), hop ring finger 3 over one string to E3 while fingers 1 and 2 drop onto fret 2.",
            theoryHeadline: "Why is it called G Major?",
            intervalFormula: "Root (G) + Major 3rd (+4 semitones = B) + Perfect 5th (+7 semitones = D)",
            notesInChord: ["G", "B", "D"],
            theoryBody: "G Major stacks G (Root), B (+4 semitones), and D (+7 semitones). Moving the E string from fret 1 (F in G7) up to fret 3 (G) removes the bluesy 7th tension and leaves a pure, radiant G–B–D major chord."
        },
        "D": {
            symbol: "D",
            displayName: "D Major",
            qualityLabel: "Major Triad",
            instrument: "ukulele",
            unlockedAtLevel: 3,
            unlockedAtLesson: 2,
            difficultyBadge: "3 Fingers · Compact Stack",
            frets: [2, 2, 2, 0],
            fingers: [1, 2, 3, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Angle your wrist slightly so three fingers fit neatly on fret 2: finger 1 (index) on G2, finger 2 (middle) on C2, finger 3 (ring) on E2.",
                "Curve finger 3 cleanly so the bottom A string rings completely open.",
                "Strum all four strings evenly."
            ],
            anchorTip: "Tilt your knuckles slightly diagonal toward the headstock so all three fingers share fret 2 without crowding.",
            theoryHeadline: "Why is it called D Major?",
            intervalFormula: "Root (D) + Major 3rd (+4 semitones = F#) + Perfect 5th (+7 semitones = A)",
            notesInChord: ["D", "F#", "A"],
            theoryBody: "Counting +4 semitones up from D lands on the sharp note F#, and +7 semitones lands on A (doubled on G2 and open A!). That bright F# is what gives D Major its sunny folk energy alongside G and C."
        },
        "Em": {
            symbol: "Em",
            displayName: "E Minor",
            qualityLabel: "Minor Triad",
            instrument: "ukulele",
            unlockedAtLevel: 3,
            unlockedAtLesson: 4,
            difficultyBadge: "3 Fingers · Diagonal Staircase",
            frets: [0, 4, 3, 2],
            fingers: [0, 3, 2, 1],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Leave the top G string open.",
                "Place finger 1 (index) on the A string, 2nd fret.",
                "Place finger 2 (middle) on the E string, 3rd fret.",
                "Place finger 3 (ring) on the C string, 4th fret — a clean diagonal staircase."
            ],
            anchorTip: "Switching G ↔ Em? Keep ring finger 3 on E3 (swapping middle 2 in) or slide smoothly from A2 as your hand pivots along the fret ladder.",
            theoryHeadline: "Why is it called E Minor?",
            intervalFormula: "Root (E) + Minor 3rd (+3 semitones = G) + Perfect 5th (+7 semitones = B)",
            notesInChord: ["E", "G", "B"],
            theoryBody: "Starting on E (C-string fret 4), count +3 semitones to G (open G and E-string fret 3) and +7 semitones to B (A-string fret 2). E Minor is the soulful relative minor of G Major."
        },
        "Dm": {
            symbol: "Dm",
            displayName: "D Minor",
            qualityLabel: "Minor Triad",
            instrument: "ukulele",
            unlockedAtLevel: 4,
            unlockedAtLesson: 1,
            difficultyBadge: "3 Fingers · Double Anchor",
            frets: [2, 2, 1, 0],
            fingers: [2, 3, 1, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Form F Major first: finger 2 (middle) on G2 and finger 1 (index) on E1.",
                "Keep BOTH fingers pinned down, and tuck finger 3 (ring) onto the C string, 2nd fret right behind finger 2.",
                "Let the bottom A string ring open."
            ],
            anchorTip: "Double Anchor (F ↔ Dm): Never lift fingers 1 or 2! Simply drop or lift ring finger 3 on C2 to switch seamlessly between F and Dm.",
            theoryHeadline: "Why is it called D Minor?",
            intervalFormula: "Root (D) + Minor 3rd (+3 semitones = F) + Perfect 5th (+7 semitones = A)",
            notesInChord: ["D", "F", "A"],
            theoryBody: "Compare D Major (D–F#–A) with D Minor (D–F–A): lowering E-string fret 2 down just one fret to fret 1 changes F# to F, turning the 3rd from major (+4) to minor (+3) and giving Dm its rich, poignant storytelling mood."
        },
        "E7": {
            symbol: "E7",
            displayName: "E Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "ukulele",
            unlockedAtLevel: 4,
            unlockedAtLesson: 3,
            difficultyBadge: "3 Fingers · Minor Leading Chord",
            frets: [1, 2, 0, 2],
            fingers: [1, 2, 0, 3],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 1 (index) on the G string, 1st fret.",
                "Place finger 2 (middle) on the C string, 2nd fret.",
                "Leave the E string open between your fingers, and place finger 3 (ring) on the A string, 2nd fret."
            ],
            anchorTip: "Notice E7 has the exact same triangle geometry as G7 shifted one string toward your chin! Slide finger 2 smoothly from G2 (Am) to C2.",
            theoryHeadline: "Why is it called E7 (E Dominant 7th)?",
            intervalFormula: "Root (E) + Major 3rd (+4 = G#) + Perfect 5th (+7 = B) + Flat 7th (+10 = D)",
            notesInChord: ["E", "G#", "B", "D"],
            theoryBody: "E7 stacks E–G#–B with the flat 7th D (+10 semitones). That bright G# on G-string fret 1 sits just one half-step below A, creating an irresistible magnetic resolution into A Minor!"
        },
        "A": {
            symbol: "A",
            displayName: "A Major",
            qualityLabel: "Major Triad",
            instrument: "ukulele",
            unlockedAtLevel: 5,
            unlockedAtLesson: 1,
            difficultyBadge: "2 Fingers · Anchor Chord",
            frets: [2, 1, 0, 0],
            fingers: [2, 1, 0, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 2 (middle) on the G string, 2nd fret (exact same spot as Am!).",
                "Add finger 1 (index) on the C string, 1st fret.",
                "Leave the E and A strings completely open."
            ],
            anchorTip: "Anchor (Am ↔ A): Keep finger 2 glued on G2 and simply add or lift finger 1 on C1!",
            theoryHeadline: "Why is it called A Major?",
            intervalFormula: "Root (A) + Major 3rd (+4 semitones = C#) + Perfect 5th (+7 semitones = E)",
            notesInChord: ["A", "C#", "E"],
            theoryBody: "Adding finger 1 on C-string fret 1 raises Am's open C up one half-step to C# — turning the Minor 3rd (+3) into a bright Major 3rd (+4). That single fret transforms moody A Minor into radiant A Major!"
        },
        "Bm": {
            symbol: "Bm",
            displayName: "B Minor",
            qualityLabel: "Minor Triad",
            instrument: "ukulele",
            unlockedAtLevel: 5,
            unlockedAtLesson: 3,
            difficultyBadge: "Barre · Fret 2 Index Barre",
            frets: [4, 2, 2, 2],
            fingers: [3, 1, 1, 1],
            barre: { fret: 2, finger: 1 },
            mutedStrings: [],
            fingerSteps: [
                "Drop your thumb to the center-back of the neck behind fret 2 for solid opposing leverage.",
                "Lay finger 1 (index) flat across C, E, and A strings at the 2nd fret, rolling slightly onto its firm outer edge.",
                "Reach finger 3 (ring) onto the G string, 4th fret."
            ],
            anchorTip: "Think of Bm as Am [2,0,0,0] slid up 2 frets behind a fret-2 barre! Pull back gently with arm weight rather than pinching hard with your thumb.",
            theoryHeadline: "Why is it called B Minor?",
            intervalFormula: "Root (B) + Minor 3rd (+3 semitones = D) + Perfect 5th (+7 semitones = F#)",
            notesInChord: ["B", "D", "F#"],
            theoryBody: "Sliding every note of Am (A–C–E) up two frets raises each pitch by 2 semitones: A becomes B, C becomes D, and E becomes F#. You now have a movable minor barre shape that unlocks every minor key on the fretboard!"
        },
        "Bb": {
            symbol: "Bb",
            displayName: "B-Flat Major",
            qualityLabel: "Major Triad",
            instrument: "ukulele",
            unlockedAtLevel: 6,
            unlockedAtLesson: 1,
            difficultyBadge: "Partial Barre · 2-String Index",
            frets: [3, 2, 1, 1],
            fingers: [3, 2, 1, 1],
            barre: { fret: 1, finger: 1 },
            mutedStrings: [],
            fingerSteps: [
                "Flatten the tip of finger 1 (index) across BOTH the E and A strings at the 1st fret (partial 2-string barre).",
                "Place finger 2 (middle) on the C string, 2nd fret.",
                "Place finger 3 (ring) on the G string, 3rd fret."
            ],
            anchorTip: "Keep your thumb centered behind fret 1–2 so index finger 1 presses cleanly across E1 and A1 with zero buzz.",
            theoryHeadline: "Why is it called Bb (B-Flat) Major?",
            intervalFormula: "Root (Bb) + Major 3rd (+4 semitones = D) + Perfect 5th (+7 semitones = F)",
            notesInChord: ["Bb", "D", "F"],
            theoryBody: "Bb Major takes the shape of A Major [2,1,0,0] and moves every string up 1 fret (+1 semitone): A→Bb, C#→D, E→F. It is the essential subdominant (IV) chord in the warm key of F Major!"
        },
        "C7": {
            symbol: "C7",
            displayName: "C Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "ukulele",
            unlockedAtLevel: 6,
            unlockedAtLesson: 3,
            difficultyBadge: "1 Finger · Blues Turnaround",
            frets: [0, 0, 0, 1],
            fingers: [0, 0, 0, 1],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Let the G, C, and E strings ring open.",
                "Place finger 1 (index) on the A string, 1st fret.",
                "Strum all four strings cleanly."
            ],
            anchorTip: "Smooth turnaround: C (ring on A3) → C7 (index on A1) → F (keep index pivoting straight across to E1!).",
            theoryHeadline: "Why is it called C7 (C Dominant 7th)?",
            intervalFormula: "Root (C) + Major 3rd (+4 = E) + Perfect 5th (+7 = G) + Flat 7th (+10 = Bb)",
            notesInChord: ["C", "E", "G", "Bb"],
            theoryBody: "Lowering C's high C (A3) down two frets to Bb (A1) adds the flat 7th (+10 semitones). That bluesy Bb leans straight down into the note A inside F Major!"
        },
        "Dm7": {
            symbol: "Dm7",
            displayName: "D Minor 7th",
            qualityLabel: "Minor 7th",
            instrument: "ukulele",
            unlockedAtLevel: 7,
            unlockedAtLesson: 1,
            difficultyBadge: "4 Fingers · Jazz Warmth",
            frets: [2, 2, 1, 3],
            fingers: [2, 3, 1, 4],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Form Dm first: finger 2 (middle) on G2, finger 3 (ring) on C2, finger 1 (index) on E1.",
                "Keep all three fingers steady and add finger 4 (pinky) onto the A string, 3rd fret.",
                "Strum smoothly to hear the lush jazz 7th bloom."
            ],
            anchorTip: "Triple Anchor from Dm! Adding pinky 4 on A3 introduces the high C that links Dm7 → G7 → Cmaj7.",
            theoryHeadline: "Why is it called Dm7 (D Minor 7th)?",
            intervalFormula: "Root (D) + Minor 3rd (+3 = F) + Perfect 5th (+7 = A) + Flat 7th (+10 = C)",
            notesInChord: ["D", "F", "A", "C"],
            theoryBody: "Dm7 blends a D Minor triad (D–F–A) with the flat 7th C (+10 semitones, A-string fret 3). Notice it literally contains an F Major triad (F–A–C) floating over D — the signature velvety ii7 chord of jazz and soul!"
        },
        "Cmaj7": {
            symbol: "Cmaj7",
            displayName: "C Major 7th",
            qualityLabel: "Major 7th",
            instrument: "ukulele",
            unlockedAtLevel: 7,
            unlockedAtLesson: 4,
            difficultyBadge: "1 Finger · Dreamy Jazz",
            frets: [0, 0, 0, 2],
            fingers: [0, 0, 0, 2],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Let the G, C, and E strings ring open.",
                "Place finger 2 (middle) on the A string, 2nd fret.",
                "Strum gently and let the shimmering harmony hang in the air."
            ],
            anchorTip: "Walk down the A string for instant song magic: C (fret 3) → Cmaj7 (fret 2) → C7 (fret 1)!",
            theoryHeadline: "Why is it called Cmaj7 (C Major 7th)?",
            intervalFormula: "Root (C) + Major 3rd (+4 = E) + Perfect 5th (+7 = G) + Major 7th (+11 = B)",
            notesInChord: ["C", "E", "G", "B"],
            theoryBody: "Unlike C7's bluesy flat-7th (Bb, +10), Cmaj7 adds the Major 7th (B, +11 semitones) — just 1 half-step below C. That close shimmer creates a dreamy, cinematic lounge glow."
        },
        "Gm": {
            symbol: "Gm",
            displayName: "G Minor",
            qualityLabel: "Minor Triad",
            instrument: "ukulele",
            unlockedAtLevel: 8,
            unlockedAtLesson: 2,
            difficultyBadge: "3 Fingers · Flat-Key Minor",
            frets: [0, 2, 3, 1],
            fingers: [0, 2, 3, 1],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Leave the top G string open.",
                "Place finger 1 (index) on the A string, 1st fret.",
                "Place finger 2 (middle) on the C string, 2nd fret.",
                "Place finger 3 (ring) on the E string, 3rd fret."
            ],
            anchorTip: "Compare G [0,2,3,2] vs Gm [0,2,3,1]: lowering the A string by 1 fret turns B into Bb!",
            theoryHeadline: "Why is it called G Minor?",
            intervalFormula: "Root (G) + Minor 3rd (+3 semitones = Bb) + Perfect 5th (+7 semitones = D)",
            notesInChord: ["G", "Bb", "D"],
            theoryBody: "Replacing G Major's B (+4) with Bb (+3, A-string fret 1) switches the 3rd from major to minor, unlocking expressive flat-key ballads in F, Bb, and D Minor."
        },
        "E": {
            symbol: "E",
            displayName: "E Major",
            qualityLabel: "Major Triad",
            instrument: "ukulele",
            unlockedAtLevel: 9,
            unlockedAtLesson: 1,
            difficultyBadge: "Advanced · 4th-Fret Stack",
            frets: [4, 4, 4, 2],
            fingers: [2, 3, 4, 1],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Drop your thumb low behind the neck so your fingers reach comfortably up to fret 4.",
                "Place finger 1 (index) on the A string, 2nd fret.",
                "Stack fingers 2, 3, and 4 tightly onto the G, C, and E strings at the 4th fret."
            ],
            anchorTip: "Think of E Major as your D Major [2,2,2,0] shape moved up 2 frets with finger 1 holding the new nut on A2!",
            theoryHeadline: "Why is it called E Major?",
            intervalFormula: "Root (E) + Major 3rd (+4 semitones = G#) + Perfect 5th (+7 semitones = B)",
            notesInChord: ["E", "G#", "B"],
            theoryBody: "Shifting every note of D Major (D–F#–A) up 2 semitones gives E–G#–B. Conquering open E Major unlocks full-key pop and jazz standards in A Major and E Major!"
        },
        "Bbmaj7": {
            symbol: "Bbmaj7",
            displayName: "B-Flat Major 7th",
            qualityLabel: "Major 7th",
            instrument: "ukulele",
            unlockedAtLevel: 9,
            unlockedAtLesson: 2,
            difficultyBadge: "3 Fingers · Bossa Nova Color",
            frets: [3, 2, 1, 0],
            fingers: [3, 2, 1, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 1 (index) on the E string, 1st fret.",
                "Place finger 2 (middle) on the C string, 2nd fret.",
                "Place finger 3 (ring) on the G string, 3rd fret — and let the A string ring open!"
            ],
            anchorTip: "An effortless upgrade from Bb [3,2,1,1]: simply lift the bottom half of your barre so open A rings out!",
            theoryHeadline: "Why is it called Bbmaj7?",
            intervalFormula: "Root (Bb) + Major 3rd (+4 = D) + Perfect 5th (+7 = F) + Major 7th (+11 = A)",
            notesInChord: ["Bb", "D", "F", "A"],
            theoryBody: "Releasing the A string adds the pitch A (+11 semitones above Bb) — the sparkling Major 7th that gives Bossa Nova and jazz ballads their velvety glow."
        },
        "Fm": {
            symbol: "Fm",
            displayName: "F Minor",
            qualityLabel: "Minor Triad",
            instrument: "ukulele",
            unlockedAtLevel: 9,
            unlockedAtLesson: 4,
            difficultyBadge: "3 Fingers · Modal Borrow Cadence",
            frets: [1, 0, 1, 3],
            fingers: [1, 0, 2, 4],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 1 (index) on the G string, 1st fret.",
                "Leave the C string open.",
                "Place finger 2 (middle) on the E string, 1st fret.",
                "Reach finger 4 (pinky) onto the A string, 3rd fret."
            ],
            anchorTip: "Keep pinky 4 anchored on A3 when resolving Fm → C [0,0,0,3] for the classic heart-tugging concert cadence!",
            theoryHeadline: "Why is it called F Minor?",
            intervalFormula: "Root (F) + Minor 3rd (+3 semitones = Ab) + Perfect 5th (+7 semitones = C)",
            notesInChord: ["F", "Ab", "C"],
            theoryBody: "Lowering F Major's A down 1 semitone to Ab (G-string fret 1) turns sunny F into nostalgic F Minor. Playing F → Fm → C borrows Fm from C Minor for an unforgettable emotional finale!"
        },
        // Supplemental Ukulele Chords
        "A7": {
            symbol: "A7",
            displayName: "A Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "ukulele",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "1 Finger · Blues Dominant",
            frets: [0, 1, 0, 0],
            fingers: [0, 1, 0, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 1 (index) on the C string, 1st fret.",
                "Leave G, E, and A strings completely open and strum all four strings."
            ],
            anchorTip: "One-finger dominant! Pairs smoothly into D Major or Dm.",
            theoryHeadline: "Why is it called A7?",
            intervalFormula: "Root (A) + Major 3rd (+4 = C#) + Perfect 5th (+7 = E) + Flat 7th (+10 = G)",
            notesInChord: ["A", "C#", "E", "G"],
            theoryBody: "Open G supplies the flat 7th (+10 semitones above A) while C-string fret 1 provides the bright Major 3rd C#, pulling warmly toward D Major."
        },
        "D7": {
            symbol: "D7",
            displayName: "D Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "ukulele",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "Barre · Fret 2 Movable 7th",
            frets: [2, 2, 2, 3],
            fingers: [1, 1, 1, 2],
            barre: { fret: 2, finger: 1 },
            mutedStrings: [],
            fingerSteps: [
                "Lay finger 1 (index) flat across all four strings at the 2nd fret.",
                "Place finger 2 (middle) on the A string, 3rd fret."
            ],
            anchorTip: "Movable C7 [0,0,0,1] shifted up 2 frets! Pulls cleanly into G Major.",
            theoryHeadline: "Why is it called D7?",
            intervalFormula: "Root (D) + Major 3rd (+4 = F#) + Perfect 5th (+7 = A) + Flat 7th (+10 = C)",
            notesInChord: ["D", "F#", "A", "C"],
            theoryBody: "Adding C (+10 semitones above D) to D–F#–A creates a bright dominant tension that resolves effortlessly home to G Major."
        },
        "Cm": {
            symbol: "Cm",
            displayName: "C Minor",
            qualityLabel: "Minor Triad",
            instrument: "ukulele",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "3 Fingers · Fret 3 Stack",
            frets: [0, 3, 3, 3],
            fingers: [0, 1, 2, 3],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Leave the G string open.",
                "Place fingers 1, 2, and 3 on the C, E, and A strings at the 3rd fret (or lay finger 3 flat across C3–E3–A3)."
            ],
            anchorTip: "Leave G ringing clear so the open 5th anchors the dark minor color.",
            theoryHeadline: "Why is it called C Minor?",
            intervalFormula: "Root (C) + Minor 3rd (+3 semitones = Eb) + Perfect 5th (+7 semitones = G)",
            notesInChord: ["C", "Eb", "G"],
            theoryBody: "Lowering C Major's E down 1 semitone to Eb (C-string fret 3) flips sunny C into dramatic C Minor."
        }
    },

    /* ------------------------------------------------------------------------
       STEEL-STRING ACOUSTIC GUITAR ([E2=40, A2=45, D3=50, G3=55, B3=59, E4=64])
       Reconciled Option A L1–L2: Em -> D -> G -> C | L3–L9: A, E, Am, D7, Fmaj7, Cadd9, F, Bm, B7, A7, D/F#, Cmaj7, Dm7, Gmaj7
       ------------------------------------------------------------------------ */
    guitar: {
        "Em": {
            symbol: "Em",
            displayName: "E Minor",
            qualityLabel: "Minor Triad",
            instrument: "guitar",
            unlockedAtLevel: 1,
            unlockedAtLesson: 2,
            difficultyBadge: "2 Fingers · All 6 Strings",
            frets: [0, 2, 2, 0, 0, 0],
            fingers: [0, 2, 3, 0, 0, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 2 (middle) on the 5th (A) string, 2nd fret, close to the metal fret wire.",
                "Tuck finger 3 (ring) directly beneath it on the 4th (D) string, 2nd fret.",
                "Curve both fingertips upright so the open G, B, and High E strings ring freely, and strum ALL 6 strings!"
            ],
            anchorTip: "Use fingers 2 & 3 (not 1 & 2) so finger 1 stays free to drop right onto E Major and Am later!",
            theoryHeadline: "Why is it called E Minor?",
            intervalFormula: "Root (E) + Minor 3rd (+3 semitones = G) + Perfect 5th (+7 semitones = B)",
            notesInChord: ["E", "G", "B"],
            theoryBody: "Minor chords stack Root (1) + Minor 3rd (+3 semitones) + Perfect 5th (+7 semitones). Starting on Low E gives E–G–B across three octaves — letting all six acoustic strings roar with rich, moody depth using just two fingers!"
        },
        "D": {
            symbol: "D",
            displayName: "D Major",
            qualityLabel: "Major Triad",
            instrument: "guitar",
            unlockedAtLevel: 1,
            unlockedAtLesson: 4,
            difficultyBadge: "3 Fingers · 4-String Triangle",
            frets: [-1, -1, 0, 2, 3, 2],
            fingers: [-1, -1, 0, 1, 3, 2],
            barre: null,
            mutedStrings: [0, 1],
            fingerSteps: [
                "Skip the two thickest bass strings (Low E and A — marked × ×) and start your strum on the open 4th (D) string.",
                "Place finger 1 (index) on the 3rd (G) string, 2nd fret.",
                "Place finger 2 (middle) on the 1st (High E) string, 2nd fret.",
                "Place finger 3 (ring) on the 2nd (B) string, 3rd fret to complete the neat triangle."
            ],
            anchorTip: "Arch finger 3 tall so it doesn't mute High E! Keep finger 3 glued on B3 when pivoting into G or Cadd9 later.",
            theoryHeadline: "Why is it called D Major?",
            intervalFormula: "Root (D) + Major 3rd (+4 semitones = F#) + Perfect 5th (+7 semitones = A)",
            notesInChord: ["D", "F#", "A"],
            theoryBody: "Every major triad counts +4 semitones (Major 3rd) then +3 more (+7 total, Perfect 5th) from its root. From open D, +4 lands on F# (High E fret 2) and +7 lands on A (G fret 2). Skipping Low E and A keeps D cleanly as your lowest bass note!"
        },
        "G": {
            symbol: "G",
            displayName: "G Major",
            qualityLabel: "Major Triad",
            instrument: "guitar",
            unlockedAtLevel: 2,
            unlockedAtLesson: 1,
            difficultyBadge: "3 Fingers · All 6 Strings",
            frets: [3, 2, 0, 0, 0, 3],
            fingers: [2, 1, 0, 0, 0, 3],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 2 (middle) on the 6th (Low E) string, 3rd fret.",
                "Place finger 1 (index) on the 5th (A) string, 2nd fret.",
                "Let the three middle strings (D, G, B) ring completely open.",
                "Place finger 3 (ring) on the 1st (High E) string, 3rd fret and strum all 6 strings!"
            ],
            anchorTip: "Tuck your fretting elbow slightly toward your ribs so finger 3 reaches High E fret 3 cleanly while open D, G, and B shimmer.",
            theoryHeadline: "Why is it called G Major?",
            intervalFormula: "Root (G) + Major 3rd (+4 semitones = B) + Perfect 5th (+7 semitones = D)",
            notesInChord: ["G", "B", "D"],
            theoryBody: "Starting from G (Low E fret 3), +4 semitones gives B (A fret 2 & open B) and +7 semitones gives D (open D). Those three ringing open middle strings make open G one of the brightest, fullest chords on acoustic guitar!"
        },
        "C": {
            symbol: "C",
            displayName: "C Major",
            qualityLabel: "Major Triad",
            instrument: "guitar",
            unlockedAtLevel: 2,
            unlockedAtLesson: 3,
            difficultyBadge: "3 Fingers · 5-String Staircase",
            frets: [-1, 3, 2, 0, 1, 0],
            fingers: [-1, 3, 2, 0, 1, 0],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Skip the thickest 6th (Low E) string (marked ×) and strum 5 strings starting on the A string.",
                "Place finger 3 (ring) on the 5th (A) string, 3rd fret.",
                "Place finger 2 (middle) on the 4th (D) string, 2nd fret.",
                "Place finger 1 (index) on the 2nd (B) string, 1st fret, arching it tall so open G and High E ring clearly."
            ],
            anchorTip: "Lead with ring finger 3 landing on A3 first when moving G → C, and keep fingers 1 & 2 anchored whenever switching between C and Am!",
            theoryHeadline: "Why is it called C Major?",
            intervalFormula: "Root (C) + Major 3rd (+4 semitones = E) + Perfect 5th (+7 semitones = G)",
            notesInChord: ["C", "E", "G"],
            theoryBody: "A-string fret 3 produces the warm bass root C3, D-string fret 2 gives the Major 3rd E (+4 semitones), and the open G string rings the Perfect 5th (+7 semitones). Muting Low E lets C sit proudly as the bottom note of your C–E–G triad!"
        },
        "A": {
            symbol: "A",
            displayName: "A Major",
            qualityLabel: "Major Triad",
            instrument: "guitar",
            unlockedAtLevel: 3,
            unlockedAtLesson: 1,
            difficultyBadge: "3 Fingers · 5-String Stack",
            frets: [-1, 0, 2, 2, 2, 0],
            fingers: [-1, 0, 1, 2, 3, 0],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Skip Low E (×) and let the 5th (A) string ring open as your bass root.",
                "Tuck fingers 1 (index), 2 (middle), and 3 (ring) neatly onto fret 2 across the D, G, and B strings.",
                "Arch finger 3 so the 1st (High E) string rings open."
            ],
            anchorTip: "Pro Pivot (A ↔ D): Keep your index finger lightly gliding along the G string at fret 2 as an anchor rail between A and D!",
            theoryHeadline: "Why is it called A Major?",
            intervalFormula: "Root (A) + Major 3rd (+4 semitones = C#) + Perfect 5th (+7 semitones = E)",
            notesInChord: ["A", "C#", "E"],
            theoryBody: "Fretting the B string at fret 2 sounds C# (+4 semitones above open A), turning open A–E into a bright A–C#–E major chord that drives classic campfire progressions with D and E!"
        },
        "E": {
            symbol: "E",
            displayName: "E Major",
            qualityLabel: "Major Triad",
            instrument: "guitar",
            unlockedAtLevel: 3,
            unlockedAtLesson: 3,
            difficultyBadge: "3 Fingers · All 6 Strings",
            frets: [0, 2, 2, 1, 0, 0],
            fingers: [0, 2, 3, 1, 0, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Form Em first: finger 2 (middle) on A2 and finger 3 (ring) on D2.",
                "Drop finger 1 (index) onto the 3rd (G) string, 1st fret.",
                "Strum all 6 strings with full confidence!"
            ],
            anchorTip: "Exact 1-finger upgrade from Em — and identical hand shape to Am shifted one string toward your chin!",
            theoryHeadline: "Why is it called E Major?",
            intervalFormula: "Root (E) + Major 3rd (+4 semitones = G#) + Perfect 5th (+7 semitones = B)",
            notesInChord: ["E", "G#", "B"],
            theoryBody: "Adding finger 1 on G-string fret 1 lifts Em's open G (+3 semitones) up one half-step to G# (+4 semitones). That single fret flips minor melancholy into bold, triumphant E Major!"
        },
        "Am": {
            symbol: "Am",
            displayName: "A Minor",
            qualityLabel: "Minor Triad",
            instrument: "guitar",
            unlockedAtLevel: 3,
            unlockedAtLesson: 4,
            difficultyBadge: "3 Fingers · 5-String Minor",
            frets: [-1, 0, 2, 2, 1, 0],
            fingers: [-1, 0, 2, 3, 1, 0],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Skip Low E (×) and start on the open 5th (A) string.",
                "Place finger 2 (middle) on D2, finger 3 (ring) on G2, and finger 1 (index) on B1.",
                "Arch finger 1 so open High E rings clearly."
            ],
            anchorTip: "Double Anchor (Am ↔ C): Fingers 1 (B1) and 2 (D2) stay completely frozen while ONLY finger 3 hops between G2 and A3!",
            theoryHeadline: "Why is it called A Minor?",
            intervalFormula: "Root (A) + Minor 3rd (+3 semitones = C) + Perfect 5th (+7 semitones = E)",
            notesInChord: ["A", "C", "E"],
            theoryBody: "Lowering A Major's B-string fret 2 (C#) down 1 fret to B1 (C) shrinks the 3rd from +4 to +3 semitones, creating A Minor's classic folk and ballad warmth."
        },
        "D7": {
            symbol: "D7",
            displayName: "D Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "guitar",
            unlockedAtLevel: 4,
            unlockedAtLesson: 1,
            difficultyBadge: "3 Fingers · 4-String Triangle",
            frets: [-1, -1, 0, 2, 1, 2],
            fingers: [-1, -1, 0, 2, 1, 3],
            barre: null,
            mutedStrings: [0, 1],
            fingerSteps: [
                "Skip Low E & A (× ×); start on open D.",
                "Place finger 1 (index) on the 2nd (B) string, 1st fret.",
                "Place finger 2 (middle) on G2 and finger 3 (ring) on High E2 (an inverted D triangle)."
            ],
            anchorTip: "Moving C → D7? Keep index finger 1 glued on B1 as a rock-solid anchor while fingers 2 & 3 swing onto G2 and e2!",
            theoryHeadline: "Why is it called D7 (D Dominant 7th)?",
            intervalFormula: "Root (D) + Major 3rd (+4 = F#) + Perfect 5th (+7 = A) + Flat 7th (+10 = C)",
            notesInChord: ["D", "F#", "A", "C"],
            theoryBody: "Lowering D's B-string fret 3 (D) down two frets to B1 (C) injects the flat 7th (+10 semitones). That sparkling tension pulls straight home to G Major!"
        },
        "Fmaj7": {
            symbol: "Fmaj7",
            displayName: "F Major 7th",
            qualityLabel: "Major 7th",
            instrument: "guitar",
            unlockedAtLevel: 4,
            unlockedAtLesson: 3,
            difficultyBadge: "3 Fingers · Zero-Barre F Bridge",
            frets: [-1, -1, 3, 2, 1, 0],
            fingers: [-1, -1, 3, 2, 1, 0],
            barre: null,
            mutedStrings: [0, 1],
            fingerSteps: [
                "Skip Low E & A (× ×) and strum the top 4 strings.",
                "Place finger 3 (ring) on D3, finger 2 (middle) on G2, and finger 1 (index) on B1.",
                "Arch finger 1 cleanly so the 1st (High E) string rings completely open!"
            ],
            anchorTip: "Take your C Major staircase and drop fingers 3 & 2 down one string toward the floor — zero barre required!",
            theoryHeadline: "Why is it called Fmaj7 (F Major 7th)?",
            intervalFormula: "Root (F) + Major 3rd (+4 = A) + Perfect 5th (+7 = C) + Major 7th (+11 = E)",
            notesInChord: ["F", "A", "C", "E"],
            theoryBody: "Fmaj7 stacks an F Major triad (F–A–C) with the open High E string (+11 semitones above F). That Major 7th adds shimmering acoustic beauty and bridges your hand gently toward the full F barre in Level 6!"
        },
        "Cadd9": {
            symbol: "Cadd9",
            displayName: "C Add 9",
            qualityLabel: "Added 9th",
            instrument: "guitar",
            unlockedAtLevel: 5,
            unlockedAtLesson: 1,
            difficultyBadge: "4 Fingers · Anchor Pop Chord",
            frets: [-1, 3, 2, 0, 3, 3],
            fingers: [-1, 2, 1, 0, 3, 4],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Skip Low E (×) and strum 5 strings.",
                "Anchor finger 3 (ring) on B3 and finger 4 (pinky) on High E3.",
                "Place finger 2 (middle) on A3 and finger 1 (index) on D2 — open G rings between them."
            ],
            anchorTip: "Pop Magic (G ↔ Cadd9): Keep fingers 3 & 4 glued on B3/e3 and simply drop fingers 1 & 2 down one string set!",
            theoryHeadline: "Why is it called Cadd9?",
            intervalFormula: "Root (C) + Major 3rd (+4 = E) + Perfect 5th (+7 = G) + Major 9th (+14 = D)",
            notesInChord: ["C", "E", "G", "D"],
            theoryBody: "'add9' adds the 9th scale degree (the 2nd note, D, one octave up on B-string fret 3) directly onto a C Major triad without adding a 7th — giving acoustic ballads their signature ringing sparkle!"
        },
        "F": {
            symbol: "F",
            displayName: "F Major (Full Barre)",
            qualityLabel: "Major Triad",
            instrument: "guitar",
            unlockedAtLevel: 6,
            unlockedAtLesson: 1,
            difficultyBadge: "Full 6-String E-Shape Barre",
            frets: [1, 3, 3, 2, 1, 1],
            fingers: [1, 3, 4, 2, 1, 1],
            barre: { fret: 1, finger: 1, fromString: 0, toString: 5 },
            mutedStrings: [],
            fingerSteps: [
                "Lay finger 1 (index) across all 6 strings just behind fret 1, rolling slightly onto its firmer bony outer edge (facing the nut).",
                "Drop your thumb centered behind fret 1–2 and pull back gently with your arm weight instead of crushing with thumb grip.",
                "Form the E Major shape ahead of your barre: finger 3 on A3, finger 4 (pinky) on D3, finger 2 on G2."
            ],
            anchorTip: "Warm up with the 4-string mini-barre [×,×,3,2,1,1] first, then extend index finger 1 across Low E1!",
            theoryHeadline: "Why is it called F Major?",
            intervalFormula: "Root (F) + Major 3rd (+4 semitones = A) + Perfect 5th (+7 semitones = C)",
            notesInChord: ["F", "A", "C"],
            theoryBody: "Because F is just 1 semitone above E, barring fret 1 turns your index finger into a movable nut — sliding open E Major [0,2,2,1,0,0] up 1 fret to F–A–C! Slide this exact grip to any fret to unlock all 12 major chords."
        },
        "Bm": {
            symbol: "Bm",
            displayName: "B Minor (A-Shape Barre)",
            qualityLabel: "Minor Triad",
            instrument: "guitar",
            unlockedAtLevel: 6,
            unlockedAtLesson: 3,
            difficultyBadge: "5-String A-Shape Barre",
            frets: [-1, 2, 4, 4, 3, 2],
            fingers: [-1, 1, 3, 4, 2, 1],
            barre: { fret: 2, finger: 1, fromString: 1, toString: 5 },
            mutedStrings: [0],
            fingerSteps: [
                "Lightly touch the tip of finger 1 (index) against Low E (×) to mute it while barring strings 5 down to 1 at fret 2.",
                "Form your familiar Am shape ahead of the barre: finger 3 on D4, finger 4 on G4, finger 2 on B3.",
                "Strum 5 strings cleanly from the A string down."
            ],
            anchorTip: "Bm is literally open Am slid up 2 frets behind your index barre! Unlocks full keys of D Major and G Major.",
            theoryHeadline: "Why is it called B Minor?",
            intervalFormula: "Root (B) + Minor 3rd (+3 semitones = D) + Perfect 5th (+7 semitones = F#)",
            notesInChord: ["B", "D", "F#"],
            theoryBody: "Shifting every note of Am (A–C–E) up 2 semitones produces B–D–F# — the heartfelt relative minor (vi) of D Major!"
        },
        "B7": {
            symbol: "B7",
            displayName: "B Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "guitar",
            unlockedAtLevel: 7,
            unlockedAtLesson: 1,
            difficultyBadge: "4 Fingers · 5-String Blues V7",
            frets: [-1, 2, 1, 2, 0, 2],
            fingers: [-1, 2, 1, 3, 0, 4],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Skip Low E (×) and strum 5 strings.",
                "Place finger 2 (middle) on A2, finger 1 (index) on D1, finger 3 (ring) on G2.",
                "Leave the B string open, and place finger 4 (pinky) on High E2."
            ],
            anchorTip: "Anchor finger 2 on A2 when moving between Em/E and B7 — your hand pivots effortlessly around it!",
            theoryHeadline: "Why is it called B7 (B Dominant 7th)?",
            intervalFormula: "Root (B) + Major 3rd (+4 = D#) + Perfect 5th (+7 = F#) + Flat 7th (+10 = A)",
            notesInChord: ["B", "D#", "F#", "A"],
            theoryBody: "B7 adds the bluesy flat 7th A (G-string fret 2) to B–D#–F#, forming the signature turnaround chord of 12-bar acoustic blues in E!"
        },
        "A7": {
            symbol: "A7",
            displayName: "A Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "guitar",
            unlockedAtLevel: 7,
            unlockedAtLesson: 4,
            difficultyBadge: "2 Fingers · 5-String Blues IV7",
            frets: [-1, 0, 2, 0, 2, 0],
            fingers: [-1, 0, 2, 0, 3, 0],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Skip Low E (×) and let the open A string ring.",
                "Place finger 2 (middle) on D2 and finger 3 (ring) on B2.",
                "Keep the open G string ringing cleanly between your two fingers!"
            ],
            anchorTip: "Literally A Major with the middle finger lifted off the G string — instant blues grit!",
            theoryHeadline: "Why is it called A7 (A Dominant 7th)?",
            intervalFormula: "Root (A) + Major 3rd (+4 = C#) + Perfect 5th (+7 = E) + Flat 7th (+10 = G)",
            notesInChord: ["A", "C#", "E", "G"],
            theoryBody: "Exposing the open G string adds the flat 7th (+10 semitones above A) to A–C#–E, giving acoustic blues and rock-folk its unmistakable swagger."
        },
        "D/F#": {
            symbol: "D/F#",
            displayName: "D Major over F# Bass",
            qualityLabel: "Slash Triad (1st Inversion)",
            instrument: "guitar",
            unlockedAtLevel: 8,
            unlockedAtLesson: 2,
            difficultyBadge: "Slash Bass · All 6 Strings",
            frets: [2, 0, 0, 2, 3, 2],
            fingers: [1, 0, 0, 2, 4, 3],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 1 (index) on the 6th (Low E) string, 2nd fret (F#2 bass).",
                "Let the A and D strings ring open.",
                "Form the D triad on the treble strings with finger 2 on G2, finger 4 (pinky) on B3, and finger 3 on High E2."
            ],
            anchorTip: "Listen to your bass line walk smoothly downward step-by-step: G (E3) → D/F# (E2) → Em (E0)!",
            theoryHeadline: "Why is it called D/F# ('D slash F-sharp')?",
            intervalFormula: "D Major Triad (D–F#–A) with Major 3rd (F#) in the lowest bass voice",
            notesInChord: ["F#", "D", "A"],
            theoryBody: "In a slash chord, the letter before the slash is the chord (D Major) and the letter after the slash is the lowest bass note (F#). Putting the 3rd in the bass creates a 1st-inversion chord with silky, classical voice leading!"
        },
        "Cmaj7": {
            symbol: "Cmaj7",
            displayName: "C Major 7th",
            qualityLabel: "Major 7th",
            instrument: "guitar",
            unlockedAtLevel: 9,
            unlockedAtLesson: 1,
            difficultyBadge: "2 Fingers · 5-String Jazz",
            frets: [-1, 3, 2, 0, 0, 0],
            fingers: [-1, 3, 2, 0, 0, 0],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Form C Major, then simply lift finger 1 completely off the B string!",
                "Keep finger 3 (ring) on A3 and finger 2 (middle) on D2; let G, B, and High E ring open.",
                "Skip Low E (×) and strum 5 strings gently."
            ],
            anchorTip: "2-finger relief from C Major — letting open B ring turns standard pop C into lush jazz!",
            theoryHeadline: "Why is it called Cmaj7?",
            intervalFormula: "Root (C) + Major 3rd (+4 = E) + Perfect 5th (+7 = G) + Major 7th (+11 = B)",
            notesInChord: ["C", "E", "G", "B"],
            theoryBody: "Lifting finger 1 lowers C4 down 1 semitone to open B3 (+11 semitones above Root C), transforming C Major into a dreamy, shimmering Major 7th chord."
        },
        "Dm7": {
            symbol: "Dm7",
            displayName: "D Minor 7th",
            qualityLabel: "Minor 7th",
            instrument: "guitar",
            unlockedAtLevel: 9,
            unlockedAtLesson: 2,
            difficultyBadge: "Partial Barre · 4-String Jazz",
            frets: [-1, -1, 0, 2, 1, 1],
            fingers: [-1, -1, 0, 2, 1, 1],
            barre: { fret: 1, finger: 1, fromString: 4, toString: 5 },
            mutedStrings: [0, 1],
            fingerSteps: [
                "Skip Low E & A (× ×) and start on open D.",
                "Lay finger 1 (index) flat across BOTH the B and High E strings at fret 1.",
                "Place finger 2 (middle) on the G string, 2nd fret."
            ],
            anchorTip: "Mini 2-string index barre! Flows right into G7 and Cmaj7 for authentic acoustic jazz ii7–V7–Imaj7.",
            theoryHeadline: "Why is it called Dm7?",
            intervalFormula: "Root (D) + Minor 3rd (+3 = F) + Perfect 5th (+7 = A) + Flat 7th (+10 = C)",
            notesInChord: ["D", "F", "A", "C"],
            theoryBody: "Barring B1 (C) and High E1 (F) adds the velvety flat 7th C (+10 semitones) on top of D Minor (D–F–A), giving jazz and bossa nova progressions their mellow warmth."
        },
        "Gmaj7": {
            symbol: "Gmaj7",
            displayName: "G Major 7th",
            qualityLabel: "Major 7th",
            instrument: "guitar",
            unlockedAtLevel: 9,
            unlockedAtLesson: 4,
            difficultyBadge: "3 Fingers · Concert Acoustic",
            frets: [3, 2, 0, 0, 0, 2],
            fingers: [3, 1, 0, 0, 0, 2],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 3 (ring) on Low E3 and finger 1 (index) on A2.",
                "Let the three middle strings (D, G, B) ring open.",
                "Place finger 2 (middle) on High E, 2nd fret — lowering G's top note by 1 fret!"
            ],
            anchorTip: "Keep all 6 strings ringing for a radiant concert chord-melody glow.",
            theoryHeadline: "Why is it called Gmaj7?",
            intervalFormula: "Root (G) + Major 3rd (+4 = B) + Perfect 5th (+7 = D) + Major 7th (+11 = F#)",
            notesInChord: ["G", "B", "D", "F#"],
            theoryBody: "Moving High E from fret 3 (G) down 1 semitone to fret 2 (F#, +11 semitones above G) crowns G Major with a luminous, serene Major 7th!"
        },
        // Supplemental Guitar Chords
        "Asus2": {
            symbol: "Asus2",
            displayName: "A Suspended 2nd",
            qualityLabel: "Suspended 2nd",
            instrument: "guitar",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "2 Fingers · 5-String Open",
            frets: [-1, 0, 2, 2, 0, 0],
            fingers: [-1, 0, 2, 3, 0, 0],
            barre: null,
            mutedStrings: [0],
            fingerSteps: [
                "Move your Em finger pair (2 & 3) one string toward the floor: finger 2 on D2, finger 3 on G2.",
                "Skip Low E (×) and strum 5 strings letting A, B, and High E ring open."
            ],
            anchorTip: "Zero new finger shape from Em, and just add finger 1 on B1 to morph straight into Am!",
            theoryHeadline: "Why is it called Asus2?",
            intervalFormula: "Root (A) + Major 2nd (+2 semitones = B) + Perfect 5th (+7 semitones = E)",
            notesInChord: ["A", "B", "E"],
            theoryBody: "'sus2' replaces the 3rd with the Major 2nd (open B string, +2 semitones above A), creating a floating, open acoustic sound that is neither happy nor sad."
        },
        "Dm": {
            symbol: "Dm",
            displayName: "D Minor",
            qualityLabel: "Minor Triad",
            instrument: "guitar",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "3 Fingers · 4-String Minor",
            frets: [-1, -1, 0, 2, 3, 1],
            fingers: [-1, -1, 0, 2, 3, 1],
            barre: null,
            mutedStrings: [0, 1],
            fingerSteps: [
                "Skip Low E & A (× ×) and start on open D.",
                "Place finger 1 on High E1, finger 2 on G2, and finger 3 on B3."
            ],
            anchorTip: "Anchor finger 3 on B3 when switching between D Major and D Minor!",
            theoryHeadline: "Why is it called D Minor?",
            intervalFormula: "Root (D) + Minor 3rd (+3 semitones = F) + Perfect 5th (+7 semitones = A)",
            notesInChord: ["D", "F", "A"],
            theoryBody: "Lowering D Major's F# (e2) down 1 fret to F (e1) narrows the 3rd to 3 semitones for rich minor emotion."
        },
        "E7": {
            symbol: "E7",
            displayName: "E Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "guitar",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "2 Fingers · All 6 Strings",
            frets: [0, 2, 0, 1, 0, 0],
            fingers: [0, 2, 0, 1, 0, 0],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Form E Major, then lift finger 3 off the D string so open D rings out!",
                "Strum all 6 strings cleanly."
            ],
            anchorTip: "Only 2 fingers (2 on A2, 1 on G1) — resolves magnetically into Am and A!",
            theoryHeadline: "Why is it called E7?",
            intervalFormula: "Root (E) + Major 3rd (+4 = G#) + Perfect 5th (+7 = B) + Flat 7th (+10 = D)",
            notesInChord: ["E", "G#", "B", "D"],
            theoryBody: "Releasing the open D string adds the flat 7th (+10 semitones above E) to E–G#–B for instant blues and folk pull."
        },
        "G7": {
            symbol: "G7",
            displayName: "G Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "guitar",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "3 Fingers · All 6 Strings",
            frets: [3, 2, 0, 0, 0, 1],
            fingers: [3, 2, 0, 0, 0, 1],
            barre: null,
            mutedStrings: [],
            fingerSteps: [
                "Place finger 3 (ring) on Low E3, finger 2 (middle) on A2, and finger 1 (index) on High E1.",
                "Let D, G, and B ring open and strum all 6 strings."
            ],
            anchorTip: "Think of G7 as an expanded C Major: fingers 3 & 2 hop out 1 string toward your chin while finger 1 drops 1 string to e1!",
            theoryHeadline: "Why is it called G7?",
            intervalFormula: "Root (G) + Major 3rd (+4 = B) + Perfect 5th (+7 = D) + Flat 7th (+10 = F)",
            notesInChord: ["G", "B", "D", "F"],
            theoryBody: "Fretting High E1 sounds F (+10 semitones above G), creating bright dominant tension pulling home to C Major."
        }
    },

    /* ------------------------------------------------------------------------
       61-KEY PIANO (C2–C7, MIDI 36–96, Acoustic Low-Interval Limit >= C3 [48])
       Progression L1–L2: C -> G -> F -> Am | L3–L9: G7, Dm, D, Em, A, Bm, E7, Bb, Cmaj7, Dm7, Eb, Dm9, Cmaj9, G#dim7
       ------------------------------------------------------------------------ */
    piano: {
        "C": {
            symbol: "C",
            displayName: "C Major",
            qualityLabel: "Major Triad",
            instrument: "piano",
            unlockedAtLevel: 1,
            unlockedAtLesson: 2,
            difficultyBadge: "All White Keys · 1–3–5",
            rhMidis: [60, 64, 67],
            rhKeys: ["C4", "E4", "G4"],
            rhFingers: [1, 3, 5],
            lhMidis: [48, 55],
            lhKeys: ["C3", "G3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Find the group of two black keys near the middle of your keyboard — Middle C (C4) is the white key just to their left.",
                "Place Right-Hand finger 1 (thumb) on C4, skip D, place finger 3 (middle) on E4, skip F, and place finger 5 (pinky) on G4.",
                "Keep a gentle curved arch ('holding a soft bubble') and press all three keys evenly together."
            ],
            anchorTip: "Remember the tactile pattern: 'Play one, skip one, play one, skip one, play one.' That exact 1–3–5 arch glides right into G, F, and Am!",
            theoryHeadline: "Why is it called C Major?",
            intervalFormula: "Root (C) + Major 3rd (+4 semitones = E) + Perfect 5th (+7 semitones = G)",
            notesInChord: ["C", "E", "G"],
            theoryBody: "Count every key (white AND black) starting on C: +4 half-steps lands on E (Major 3rd), and +3 more (+7 total) lands on G (Perfect 5th). That exact 4 + 3 semitone stack gives C Major its bright, sunny, home-base clarity!"
        },
        "G": {
            symbol: "G",
            displayName: "G Major",
            qualityLabel: "Major Triad",
            instrument: "piano",
            unlockedAtLevel: 1,
            unlockedAtLesson: 4,
            difficultyBadge: "All White Keys · 1–3–5",
            rhMidis: [55, 59, 62],
            rhKeys: ["G3", "B3", "D4"],
            rhFingers: [1, 3, 5],
            lhMidis: [43, 50],
            lhKeys: ["G2", "D3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Find the group of three black keys just below Middle C — G3 sits in the pocket between the first and second black keys.",
                "Keep your exact 1–3–5 white-key arch from C Major: thumb (1) on G3, middle (3) on B3, pinky (5) on D4.",
                "When using the Left Hand later, play the clean open 5th G2 + D3 (fingers 5 & 1) to keep bass resonance crisp."
            ],
            anchorTip: "Your hand keeps the exact same spacing as C Major — simply glide your arm smoothly down four white keys to G!",
            theoryHeadline: "Why is it called G Major?",
            intervalFormula: "Root (G) + Major 3rd (+4 semitones = B) + Perfect 5th (+7 semitones = D)",
            notesInChord: ["G", "B", "D"],
            theoryBody: "Apply the Major formula (+4 then +3 semitones) starting on G: G → B → D. G Major is the energetic 5th (Dominant) chord of C Major, creating upward momentum that longs to resolve back home to C!"
        },
        "F": {
            symbol: "F",
            displayName: "F Major",
            qualityLabel: "Major Triad",
            instrument: "piano",
            unlockedAtLevel: 2,
            unlockedAtLesson: 1,
            difficultyBadge: "All White Keys · 1–3–5",
            rhMidis: [53, 57, 60],
            rhKeys: ["F3", "A3", "C4"],
            rhFingers: [1, 3, 5],
            lhMidis: [41, 48],
            lhKeys: ["F2", "C3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Find the group of three black keys — F3 is the white key immediately to their left ('Front door of the three black keys').",
                "Land your frozen 1–3–5 arch with thumb (1) on F3, middle (3) on A3, and pinky (5) on Middle C (C4).",
                "Notice how F sits just ONE white key below G!"
            ],
            anchorTip: "Moving F ↔ G shifts your frozen 1–3–5 hand shape just one single white key left or right!",
            theoryHeadline: "Why is it called F Major?",
            intervalFormula: "Root (F) + Major 3rd (+4 semitones = A) + Perfect 5th (+7 semitones = C)",
            notesInChord: ["F", "A", "C"],
            theoryBody: "Counting +4 semitones from F lands on A, and +7 lands on C. F Major is the warm 4th (Subdominant) chord in C Major — completing the classic three-chord I–IV–V engine (C, F, G) of folk, rock, and pop!"
        },
        "Am": {
            symbol: "Am",
            displayName: "A Minor",
            qualityLabel: "Minor Triad",
            instrument: "piano",
            unlockedAtLevel: 2,
            unlockedAtLesson: 3,
            difficultyBadge: "All White Keys · Minor Mood",
            rhMidis: [57, 60, 64],
            rhKeys: ["A3", "C4", "E4"],
            rhFingers: [1, 3, 5],
            lhMidis: [45, 52],
            lhKeys: ["A2", "E3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Find the group of three black keys — A3 sits between the second and third black keys.",
                "Place thumb (1) on A3, middle (3) on Middle C (C4), and pinky (5) on E4 — still 100% white keys!",
                "Notice there is only ONE black key between A and C (3 semitones) compared to two black keys between C and E (4 semitones)."
            ],
            anchorTip: "C Major (C–E–G) and Am (A–C–E) share TWO identical keys (C and E) — keep your eye locked on C4 and E4 as your hand shifts two keys left!",
            theoryHeadline: "Why is it called A Minor?",
            intervalFormula: "Root (A) + Minor 3rd (+3 semitones = C) + Perfect 5th (+7 semitones = E)",
            notesInChord: ["A", "C", "E"],
            theoryBody: "Even though Am uses the same skip-a-white-key shape, the piano's black-key layout gives A → C only 3 semitones (Minor 3rd) and C → E 4 semitones (7 total, Perfect 5th). That flipped 3 + 4 formula creates minor's soulful, reflective twilight color!"
        },
        "G7": {
            symbol: "G7",
            displayName: "G Dominant 7th",
            qualityLabel: "Dominant 7th (Close Shell)",
            instrument: "piano",
            unlockedAtLevel: 3,
            unlockedAtLesson: 1,
            difficultyBadge: "Zero-Jump C-Pos · 1–4–5",
            rhMidis: [59, 65, 67],
            rhKeys: ["B3", "F4", "G4"],
            rhFingers: [1, 4, 5],
            lhMidis: [43, 50],
            lhKeys: ["G2", "D3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Start right in Middle-C position (C4–G4): reach thumb (1) just ONE white key left to B3.",
                "Press finger 4 (ring) on F4 and finger 5 (pinky) on G4 together with thumb on B3.",
                "Zero arm jump! (Full root voicing is G3–B3–D4–F4 with 1–2–3–5; dropping D keeps the chord crystal clear.)"
            ],
            anchorTip: "Keep pinky 5 glued on G4 when toggling between C (C4–E4–G4) and G7 (B3–F4–G4) — effortless classical & pop accompaniment!",
            theoryHeadline: "Why is it called G7 (G Dominant 7th)?",
            intervalFormula: "Root (G) + Major 3rd (+4 = B) + Flat 7th (+10 = F) [optional 5th D]",
            notesInChord: ["G", "B", "D", "F"],
            theoryBody: "G7 adds the flat 7th F (+10 semitones above G) to G Major. Notice how B3 sits 1 half-step below C4 and F4 sits 1 half-step above E4 — squeezing inward straight into C Major!"
        },
        "Dm": {
            symbol: "Dm",
            displayName: "D Minor",
            qualityLabel: "Minor Triad",
            instrument: "piano",
            unlockedAtLevel: 3,
            unlockedAtLesson: 3,
            difficultyBadge: "All White Keys · 1–3–5",
            rhMidis: [62, 65, 69],
            rhKeys: ["D4", "F4", "A4"],
            rhFingers: [1, 3, 5],
            lhMidis: [50, 57],
            lhKeys: ["D3", "A3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Find D4 right between the two black keys above Middle C.",
                "Place thumb (1) on D4, middle (3) on F4, and pinky (5) on A4 — all white keys.",
                "Practice both block strikes and rolling 1–3–5 broken waves."
            ],
            anchorTip: "Dm sits just one white key above C Major! Slide your 1–3–5 hand shape smoothly right by one key.",
            theoryHeadline: "Why is it called D Minor?",
            intervalFormula: "Root (D) + Minor 3rd (+3 semitones = F) + Perfect 5th (+7 semitones = A)",
            notesInChord: ["D", "F", "A"],
            theoryBody: "From D to F is 3 semitones (Minor 3rd) and D to A is 7 semitones (Perfect 5th). D Minor is the expressive ii chord that flows naturally into G7 → C!"
        },
        "D": {
            symbol: "D",
            displayName: "D Major",
            qualityLabel: "Major Triad",
            instrument: "piano",
            unlockedAtLevel: 4,
            unlockedAtLesson: 1,
            difficultyBadge: "1st Black Key · White–Black–White",
            rhMidis: [62, 66, 69],
            rhKeys: ["D4", "F#4", "A4"],
            rhFingers: [1, 3, 5],
            lhMidis: [50, 57],
            lhKeys: ["D3", "A3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Place thumb (1) on white key D4 and pinky (5) on white key A4.",
                "Slide your taller middle finger (3) forward onto the first black key of the three-black-key group: F#4!",
                "Keep your wrist straight and relaxed — let the natural length of finger 3 reach the black key."
            ],
            anchorTip: "Feel the ergonomic 'White–Black–White' pyramid — your long middle finger naturally loves resting on the raised black key F#!",
            theoryHeadline: "Why is it called D Major?",
            intervalFormula: "Root (D) + Major 3rd (+4 semitones = F#) + Perfect 5th (+7 semitones = A)",
            notesInChord: ["D", "F#", "A"],
            theoryBody: "Raising Dm's F up just 1 semitone onto the black key F# stretches the 3rd from 3 half-steps to 4 half-steps (Major 3rd), instantly transforming melancholy into bright G-Major sunshine!"
        },
        "Em": {
            symbol: "Em",
            displayName: "E Minor",
            qualityLabel: "Minor Triad",
            instrument: "piano",
            unlockedAtLevel: 4,
            unlockedAtLesson: 3,
            difficultyBadge: "All White Keys · 1–3–5",
            rhMidis: [64, 67, 71],
            rhKeys: ["E4", "G4", "B4"],
            rhFingers: [1, 3, 5],
            lhMidis: [40, 47],
            lhKeys: ["E2", "B2"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Find E4 immediately to the right of the two black keys.",
                "Place thumb (1) on E4, middle (3) on G4, and pinky (5) on B4 — all white keys!"
            ],
            anchorTip: "Shares G and B with G Major — making G ↔ Em effortless and luminous!",
            theoryHeadline: "Why is it called E Minor?",
            intervalFormula: "Root (E) + Minor 3rd (+3 semitones = G) + Perfect 5th (+7 semitones = B)",
            notesInChord: ["E", "G", "B"],
            theoryBody: "E → G spans 3 semitones (Minor 3rd) and E → B spans 7 semitones (Perfect 5th). E Minor is the expressive relative minor (vi) of G Major!"
        },
        "A": {
            symbol: "A",
            displayName: "A Major",
            qualityLabel: "Major Triad",
            instrument: "piano",
            unlockedAtLevel: 5,
            unlockedAtLesson: 1,
            difficultyBadge: "White–Black–White · Inversions",
            rhMidis: [57, 61, 64],
            rhKeys: ["A3", "C#4", "E4"],
            rhFingers: [1, 3, 5],
            lhMidis: [45, 52],
            lhKeys: ["A2", "E3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Place thumb (1) on A3 and pinky (5) on E4.",
                "Rest taller middle finger (3) forward on black key C#4 (leftmost of the two black keys).",
                "Also explore 1st inversion (C#4–E4–A4 with 1–2–5) for zero-jump voice leading to D Major!"
            ],
            anchorTip: "Exact same 'White–Black–White' pyramid feel as D Major!",
            theoryHeadline: "Why is it called A Major?",
            intervalFormula: "Root (A) + Major 3rd (+4 semitones = C#) + Perfect 5th (+7 semitones = E)",
            notesInChord: ["A", "C#", "E"],
            theoryBody: "Raising Am's C up 1 half-step to C# creates a 4-semitone Major 3rd — completing the radiant dominant (V) chord of D Major!"
        },
        "Bm": {
            symbol: "Bm",
            displayName: "B Minor",
            qualityLabel: "Minor Triad",
            instrument: "piano",
            unlockedAtLevel: 5,
            unlockedAtLesson: 3,
            difficultyBadge: "White–White–Black · 1–3–5",
            rhMidis: [59, 62, 66],
            rhKeys: ["B3", "D4", "F#4"],
            rhFingers: [1, 3, 5],
            lhMidis: [47, 54],
            lhKeys: ["B2", "F#3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Move your hand slightly deeper into the keyboard so pinky (5) reaches black key F#4 comfortably.",
                "Place thumb (1) on B3, middle (3) on D4, and pinky (5) on F#4."
            ],
            anchorTip: "Notice D Major (D–F#–A) and Bm (B–D–F#) share TWO notes (D and F#), unlocking silky Canon & ballad voice leading!",
            theoryHeadline: "Why is it called B Minor?",
            intervalFormula: "Root (B) + Minor 3rd (+3 semitones = D) + Perfect 5th (+7 semitones = F#)",
            notesInChord: ["B", "D", "F#"],
            theoryBody: "From B to white key F is only 6 semitones (diminished), so B Minor raises F up to black key F# to achieve a true 7-semitone Perfect 5th above B!"
        },
        "E7": {
            symbol: "E7",
            displayName: "E Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "piano",
            unlockedAtLevel: 6,
            unlockedAtLesson: 1,
            difficultyBadge: "4-Note Dominant · Harmonic Minor",
            rhMidis: [52, 56, 59, 62],
            rhKeys: ["E3", "G#3", "B3", "D4"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [40, 47],
            lhKeys: ["E2", "B2"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Place thumb (1) on E3, index (2) forward on black key G#3, middle (3) on B3, and pinky (5) on D4.",
                "For classical Alberti bass or zero-jump resolution to Am, try the inverted shell G#3–B3–D4–E4!"
            ],
            anchorTip: "G#3 sits just 1 half-step below A3 — feel how strongly E7 pulls straight into A Minor!",
            theoryHeadline: "Why is it called E7 (E Dominant 7th)?",
            intervalFormula: "Root (E) + Major 3rd (+4 = G#) + Perfect 5th (+7 = B) + Flat 7th (+10 = D)",
            notesInChord: ["E", "G#", "B", "D"],
            theoryBody: "E7 combines E Major (E–G#–B) with the flat 7th D (+10 semitones). That raised G# is the signature leading tone of A Harmonic Minor!"
        },
        "Bb": {
            symbol: "Bb",
            displayName: "B-Flat Major",
            qualityLabel: "Major Triad",
            instrument: "piano",
            unlockedAtLevel: 6,
            unlockedAtLesson: 3,
            difficultyBadge: "Black–White–White · Flat Key",
            rhMidis: [58, 62, 65],
            rhKeys: ["Bb3", "D4", "F4"],
            rhFingers: [1, 3, 5],
            lhMidis: [46, 53],
            lhKeys: ["Bb2", "F3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Slide slightly deeper toward the black keys so thumb (1) rests comfortably on Bb3 (rightmost of the three black keys).",
                "Place middle (3) on D4 and pinky (5) on F4 (or use 2–3–5 if coming straight from a scale)."
            ],
            anchorTip: "Shares F4 with F Major! Pivoting F (C–F–A) ↔ Bb (D–F–Bb) keeps your middle area anchored smoothly.",
            theoryHeadline: "Why is it called Bb (B-Flat) Major?",
            intervalFormula: "Root (Bb) + Major 3rd (+4 semitones = D) + Perfect 5th (+7 semitones = F)",
            notesInChord: ["Bb", "D", "F"],
            theoryBody: "Starting on black key Bb, +4 semitones lands on white key D and +7 lands on white key F — unlocking warm flat-key ballads in F Major and D Minor!"
        },
        "Cmaj7": {
            symbol: "Cmaj7",
            displayName: "C Major 7th",
            qualityLabel: "Major 7th",
            instrument: "piano",
            unlockedAtLevel: 7,
            unlockedAtLesson: 1,
            difficultyBadge: "All White Keys · 4-Note Jazz",
            rhMidis: [60, 64, 67, 71],
            rhKeys: ["C4", "E4", "G4", "B4"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [48, 55],
            lhKeys: ["C3", "G3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Spread your Right Hand gently over all white keys: thumb (1) on C4, index (2) on E4, middle (3) on G4, and pinky (5) on B4.",
                "Listen to the smooth, glassy ring of B4 sitting just one key below C5!"
            ],
            anchorTip: "Guide-Tone Shell shortcut: Play just E4 + B4 (3rd + 7th) in RH over LH C3 for pure Berklee jazz elegance!",
            theoryHeadline: "Why is it called Cmaj7?",
            intervalFormula: "Root (C) + Major 3rd (+4 = E) + Perfect 5th (+7 = G) + Major 7th (+11 = B)",
            notesInChord: ["C", "E", "G", "B"],
            theoryBody: "Stacking one more white-key 3rd above G adds B (+11 semitones above C). That Major 7th transforms simple C Major into timeless jazz lounge harmony!"
        },
        "Dm7": {
            symbol: "Dm7",
            displayName: "D Minor 7th",
            qualityLabel: "Minor 7th",
            instrument: "piano",
            unlockedAtLevel: 7,
            unlockedAtLesson: 4,
            difficultyBadge: "All White Keys · ii7–V7–Imaj7",
            rhMidis: [62, 65, 69, 72],
            rhKeys: ["D4", "F4", "A4", "C5"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [50, 57],
            lhKeys: ["D3", "A3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "All white keys! Place thumb (1) on D4, index (2) on F4, middle (3) on A4, and pinky (5) on C5.",
                "Notice the magic voice leading: Dm7 (F+C) → G7 (F+B) → Cmaj7 (E+B) moves ONLY ONE key at a time!"
            ],
            anchorTip: "Dm7 is an F Major triad (F–A–C) floating over a D bass — super easy to spot on the keys!",
            theoryHeadline: "Why is it called Dm7?",
            intervalFormula: "Root (D) + Minor 3rd (+3 = F) + Perfect 5th (+7 = A) + Flat 7th (+10 = C)",
            notesInChord: ["D", "F", "A", "C"],
            theoryBody: "Adding C (+10 semitones above D) onto D Minor creates the velvety ii7 chord that launches the legendary jazz ii7–V7–Imaj7 progression!"
        },
        "Eb": {
            symbol: "Eb",
            displayName: "E-Flat Major",
            qualityLabel: "Major Triad",
            instrument: "piano",
            unlockedAtLevel: 8,
            unlockedAtLesson: 2,
            difficultyBadge: "Black–White–Black Vault",
            rhMidis: [63, 67, 70],
            rhKeys: ["Eb4", "G4", "Bb4"],
            rhFingers: [1, 3, 5],
            lhMidis: [39, 46],
            lhKeys: ["Eb2", "Bb2"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Position your hand slightly deeper into the keys so thumb (1) rests on Eb4 and pinky (5) rests on Bb4.",
                "Dip middle finger (3) smoothly onto white key G4 in the center."
            ],
            anchorTip: "Feel the mirror symmetry of 'Black–White–Black' — beloved by Chopin and Beethoven for warm Romantic ballads!",
            theoryHeadline: "Why is it called Eb (E-Flat) Major?",
            intervalFormula: "Root (Eb) + Major 3rd (+4 semitones = G) + Perfect 5th (+7 semitones = Bb)",
            notesInChord: ["Eb", "G", "Bb"],
            theoryBody: "Starting on Eb, +4 semitones lands on bright white key G and +7 lands on Bb — giving Eb Major its heroic, velvet acoustic warmth."
        },
        "Dm9": {
            symbol: "Dm9",
            displayName: "D Minor 9th (Rootless RH)",
            qualityLabel: "Minor 9th",
            instrument: "piano",
            unlockedAtLevel: 9,
            unlockedAtLesson: 1,
            difficultyBadge: "Rootless Neo-Soul · 3–5–7–9",
            rhMidis: [65, 69, 72, 76],
            rhKeys: ["F4", "A4", "C5", "E5"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [50],
            lhKeys: ["D3"],
            lhFingers: [5],
            fingerSteps: [
                "Play bass root D3 (or D2) smoothly with your Left Hand.",
                "In your Right Hand, play an all-white Fmaj7 chord (F4–A4–C5–E5 with fingers 1–2–3–5)!",
                "Zero awkward stretch — pure modern jazz & neo-soul sophistication."
            ],
            anchorTip: "Berklee Secret: Right-hand Fmaj7 over Left-hand D = instant Dm9!",
            theoryHeadline: "Why is it called Dm9?",
            intervalFormula: "LH Root (D) + RH Minor 3rd (F) + 5th (A) + Flat 7th (C) + Major 9th (+14 = E)",
            notesInChord: ["D", "F", "A", "C", "E"],
            theoryBody: "Extending Dm7 by stacking one more 3rd above C adds E — the Major 9th (the 2nd scale degree an octave higher). Letting the Left Hand hold D frees your Right Hand for lush, open jazz color!"
        },
        "Cmaj9": {
            symbol: "Cmaj9",
            displayName: "C Major 9th (Rootless RH)",
            qualityLabel: "Major 9th",
            instrument: "piano",
            unlockedAtLevel: 9,
            unlockedAtLesson: 2,
            difficultyBadge: "Rootless Concert Jazz",
            rhMidis: [64, 67, 71, 74],
            rhKeys: ["E4", "G4", "B4", "D5"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [48],
            lhKeys: ["C3"],
            lhFingers: [5],
            fingerSteps: [
                "Anchor warm bass root C3 (or C2) with your Left Hand.",
                "In your Right Hand, play all-white E4–G4–B4–D5 (an Em7 chord!) with fingers 1–2–3–5."
            ],
            anchorTip: "Smooth jazz resolution: Dm9 [F–A–C–E] → G13 [F–A–B–E] → Cmaj9 [E–G–B–D] glides effortlessly down the white keys!",
            theoryHeadline: "Why is it called Cmaj9?",
            intervalFormula: "LH Root (C) + RH Major 3rd (E) + 5th (G) + Major 7th (B) + Major 9th (+14 = D)",
            notesInChord: ["C", "E", "G", "B", "D"],
            theoryBody: "Adding the Major 9th D (+14 semitones) on top of Cmaj7 bathes the tonic chord in radiant film-score and contemporary jazz shimmer."
        },
        "G#dim7": {
            symbol: "G#dim7",
            displayName: "G-Sharp Diminished 7th",
            qualityLabel: "Diminished 7th",
            instrument: "piano",
            unlockedAtLevel: 9,
            unlockedAtLesson: 4,
            difficultyBadge: "Symmetrical Concert Tension",
            rhMidis: [56, 59, 62, 65],
            rhKeys: ["G#3", "B3", "D4", "F4"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [44, 50],
            lhKeys: ["G#2", "D3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Slide gently into the keys: thumb (1) on black key G#3, index (2) on B3, middle (3) on D4, pinky (5) on F4.",
                "Feel the perfectly equal spacing: every single adjacent note is exactly 3 semitones apart!"
            ],
            anchorTip: "Resolves with huge concert drama straight inward to A Minor (A–C–E)!",
            theoryHeadline: "Why is it called G#dim7?",
            intervalFormula: "Root (G#) + Minor 3rd (+3 = B) + Dim 5th (+6 = D) + Dim 7th (+9 = F)",
            notesInChord: ["G#", "B", "D", "F"],
            theoryBody: "A Diminished 7th stacks four symmetrical minor 3rds (+3, +3, +3 semitones), creating TWO overlapping tritones (G#–D and B–F) for maximum dramatic suspense before a concert resolution!"
        },
        // Supplemental Piano Chords
        "A7": {
            symbol: "A7",
            displayName: "A Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "piano",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "4-Note Dominant · 1–2–3–5",
            rhMidis: [57, 61, 64, 67],
            rhKeys: ["A3", "C#4", "E4", "G4"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [45, 52],
            lhKeys: ["A2", "E3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Place thumb (1) on A3, index (2) on black key C#4, middle (3) on E4, and pinky (5) on G4."
            ],
            anchorTip: "Drives classical & pop cadences home to D Major!",
            theoryHeadline: "Why is it called A7?",
            intervalFormula: "Root (A) + Major 3rd (+4 = C#) + Perfect 5th (+7 = E) + Flat 7th (+10 = G)",
            notesInChord: ["A", "C#", "E", "G"],
            theoryBody: "Adding G (+10 semitones above A) to A–C#–E creates upward dominant tension that resolves straight into D Major."
        },
        "D7": {
            symbol: "D7",
            displayName: "D Dominant 7th",
            qualityLabel: "Dominant 7th",
            instrument: "piano",
            unlockedAtLevel: null,
            unlockedAtLesson: null,
            difficultyBadge: "4-Note Dominant · 1–2–3–5",
            rhMidis: [62, 66, 69, 72],
            rhKeys: ["D4", "F#4", "A4", "C5"],
            rhFingers: [1, 2, 3, 5],
            lhMidis: [50, 57],
            lhKeys: ["D3", "A3"],
            lhFingers: [5, 1],
            fingerSteps: [
                "Place thumb (1) on D4, index (2) on black key F#4, middle (3) on A4, and pinky (5) on C5."
            ],
            anchorTip: "F# pulls up to G while C pulls down to B — resolving right into G Major!",
            theoryHeadline: "Why is it called D7?",
            intervalFormula: "Root (D) + Major 3rd (+4 = F#) + Perfect 5th (+7 = A) + Flat 7th (+10 = C)",
            notesInChord: ["D", "F#", "A", "C"],
            theoryBody: "Adding the flat 7th C (+10 semitones) to D–F#–A creates crisp dominant energy pulling home to G Major."
        }
    }
};

/* ============================================================================
   2. Public Helpers: getPianoChordGuide() & getChordUnlockInfo()
   ============================================================================ */

function buildPianoNotesList(rhMidis, rhKeys, rhFingers, lhMidis = [], lhKeys = [], lhFingers = []) {
    const notes = [];
    for (let i = 0; i < rhMidis.length; i++) {
        const finger = rhFingers[i] || 1;
        const style = PIANO_FINGER_STYLES[finger] || PIANO_FINGER_STYLES[1];
        notes.push({
            pitch: rhMidis[i],
            midi: rhMidis[i],
            key: rhKeys[i] || midiToNoteName(rhMidis[i]),
            finger,
            fingerLabel: style.label,
            fingerColor: style.color,
            hand: "right"
        });
    }
    for (let i = 0; i < lhMidis.length; i++) {
        const finger = lhFingers[i] || 5;
        const style = PIANO_FINGER_STYLES[finger] || PIANO_FINGER_STYLES[5];
        notes.push({
            pitch: lhMidis[i],
            midi: lhMidis[i],
            key: lhKeys[i] || midiToNoteName(lhMidis[i]),
            finger,
            fingerLabel: style.label,
            fingerColor: style.color,
            hand: "left"
        });
    }
    return notes;
}

function buildFallbackPianoVoicing(chordSymbol) {
    const parsed = parseChordSymbolBasic(chordSymbol);
    const q = inferQualityMeta(parsed.suffix);
    // Keep RH voicing comfortably centered inside C3..E5 (MIDI 53..76, respecting LIL >= C3)
    const rootMidi = 60 + parsed.rootPc > 66 ? 48 + parsed.rootPc : 60 + parsed.rootPc;
    const rhMidis = q.intervals.slice(0, 4).map((semi) => rootMidi + semi);
    const rhKeys = rhMidis.map((m) => midiToNoteName(m, parsed.preferFlat));
    const rhFingers = rhMidis.length === 4 ? [1, 2, 3, 5] : (rhMidis.length === 2 ? [1, 5] : [1, 3, 5]);
    const bassPc = parsed.bass && ROOT_TO_PC[parsed.bass] !== undefined ? ROOT_TO_PC[parsed.bass] : parsed.rootPc;
    const bassMidi = (36 + bassPc) < 40 ? 48 + bassPc : 36 + bassPc;
    const lhMidis = [bassMidi, bassMidi + 7];
    const lhKeys = lhMidis.map((m) => midiToNoteName(m, parsed.preferFlat));
    const lhFingers = [5, 1];
    const notesInChord = rhKeys.map((k) => k.replace(/[0-9-]+$/, ""));
    const displayName = `${parsed.root} ${q.name}`;
    return {
        symbol: parsed.symbol,
        displayName,
        qualityLabel: q.qualityLabel,
        instrument: "piano",
        unlockedAtLevel: null,
        unlockedAtLesson: null,
        difficultyBadge: rhMidis.length === 4 ? "4-Note Voicing" : "Root Triad · 1–3–5",
        rhMidis,
        rhKeys,
        rhFingers,
        lhMidis,
        lhKeys,
        lhFingers,
        fingerSteps: [
            `Place Right-Hand fingers ${rhFingers.join("–")} on ${rhKeys.join(" – ")}.`,
            `Optional Left-Hand bass support: press ${lhKeys.join(" + ")} with fingers ${lhFingers.join(" & ")}.`
        ],
        anchorTip: "Keep your wrist relaxed and fingertips gently curved so all keys speak together.",
        theoryHeadline: `Why is it called ${displayName}?`,
        intervalFormula: q.degreeNames.join(" + "),
        notesInChord,
        theoryBody: `${displayName} combines ${notesInChord.join("–")} using the ${q.qualityLabel.toLowerCase()} formula, giving it a ${q.mood} sound.`
    };
}

/**
 * Returns structured piano keyboard chord guide data for the mini-keyboard SVG
 * and mute-safe `Hear Chord` audition button.
 */
export function getPianoChordGuide(chordSymbol) {
    const entry = lookupInMap(CHORD_THEORY_CATALOG.piano, chordSymbol) || buildFallbackPianoVoicing(chordSymbol);
    const rhMidis = entry.rhMidis.slice();
    const rhKeys = entry.rhKeys.slice();
    const rhFingers = entry.rhFingers.slice();
    const lhMidis = Array.isArray(entry.lhMidis) ? entry.lhMidis.slice() : [];
    const lhKeys = Array.isArray(entry.lhKeys) ? entry.lhKeys.slice() : [];
    const lhFingers = Array.isArray(entry.lhFingers) ? entry.lhFingers.slice() : [];
    return {
        instrument: "piano",
        symbol: entry.symbol,
        displayName: entry.displayName,
        qualityLabel: entry.qualityLabel,
        rhMidis,
        rhKeys,
        rhFingers,
        lhMidis,
        lhKeys,
        lhFingers,
        fingerSteps: entry.fingerSteps.slice(),
        anchorTip: entry.anchorTip,
        notes: buildPianoNotesList(rhMidis, rhKeys, rhFingers, lhMidis, lhKeys, lhFingers),
        notesInChord: entry.notesInChord.slice(),
        theoryHeadline: entry.theoryHeadline,
        intervalFormula: entry.intervalFormula,
        theoryBody: entry.theoryBody
    };
}

/**
 * Returns full "New Chord Unlocked" metadata for any instrument (`piano` | `ukulele` | `guitar`)
 * and chord symbol, with a clean algorithmic fallback if an uncatalogued chord is queried.
 */
export function getChordUnlockInfo(instrument, chordSymbol) {
    const inst = normalizeInstrument(instrument);
    const catalog = CHORD_THEORY_CATALOG[inst] || CHORD_THEORY_CATALOG.piano;
    const found = lookupInMap(catalog, chordSymbol);
    if (found) {
        return {
            ...found,
            fingerSteps: found.fingerSteps.slice(),
            notesInChord: found.notesInChord.slice(),
            ...(Array.isArray(found.frets) ? { frets: found.frets.slice() } : {}),
            ...(Array.isArray(found.fingers) ? { fingers: found.fingers.slice() } : {}),
            ...(Array.isArray(found.mutedStrings) ? { mutedStrings: found.mutedStrings.slice() } : {}),
            ...(found.barre ? { barre: { ...found.barre } } : { barre: found.barre ?? null }),
            ...(Array.isArray(found.rhMidis) ? {
                rhMidis: found.rhMidis.slice(),
                rhKeys: found.rhKeys.slice(),
                rhFingers: found.rhFingers.slice(),
                lhMidis: (found.lhMidis || []).slice(),
                lhKeys: (found.lhKeys || []).slice(),
                lhFingers: (found.lhFingers || []).slice()
            } : {})
        };
    }

    if (inst === "piano") {
        return buildFallbackPianoVoicing(chordSymbol);
    }

    const parsed = parseChordSymbolBasic(chordSymbol);
    const q = inferQualityMeta(parsed.suffix);
    const notesInChord = q.intervals.map((semi) => {
        const names = parsed.preferFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
        return names[(parsed.rootPc + semi) % 12];
    });
    const displayName = `${parsed.root} ${q.name}`;
    return {
        symbol: parsed.symbol,
        displayName,
        qualityLabel: q.qualityLabel,
        instrument: inst,
        unlockedAtLevel: null,
        unlockedAtLesson: null,
        difficultyBadge: "Repertoire Chord",
        frets: inst === "ukulele" ? [0, 0, 0, 0] : [0, 0, 0, 0, 0, 0],
        fingers: inst === "ukulele" ? [0, 0, 0, 0] : [0, 0, 0, 0, 0, 0],
        barre: null,
        mutedStrings: [],
        fingerSteps: [
            `Check the ${inst === "ukulele" ? "G–C–E–A" : "E–A–D–G–B–e"} chord diagram above for exact fret placement.`,
            "Place each fingertip upright just behind the metal fret wire so neighboring open strings ring clearly."
        ],
        anchorTip: "Look for any finger shared with the previous chord and keep it lightly anchored during transitions.",
        theoryHeadline: `Why is it called ${displayName}?`,
        intervalFormula: q.degreeNames.join(" + "),
        notesInChord,
        theoryBody: `${displayName} stacks the notes ${notesInChord.join("–")} using the ${q.qualityLabel.toLowerCase()} formula, producing a ${q.mood} color.`
    };
}

/* ============================================================================
   2b. Per-Chord Distinct Conservatory Color Palette (Shared Ukulele & Guitar)
   Strictly distinct from:
     - 5 Fretting Finger Colors (Open #DCE3EC, Index #F0C830, Middle #6848F8,
       Ring #4090F8, Pinky #E86078, Piano Thumb #48A870)
     - 4 Feedback Tier Colors (Perfect #5EB88A, Good #9FD6B7,
       Early/Late #D9B86C, Missed #C97A7E)
   Zero neon green, zero harsh red; all mid stops pass WCAG AA (>= 4.79:1) for #FFFFFF text.
   ============================================================================ */

export const CHORD_COLOR_PALETTE = {
    "C":      { name: "Lagoon Teal",          top: "#1BA1B0", mid: "#167E8A", bot: "#0F5A63", accent: "#68D8E5", stroke: "rgba(104, 216, 229, 0.48)", glowRgb: "22, 126, 138" },
    "C7":     { name: "Deep Petrol",          top: "#2A8BA8", mid: "#226E84", bot: "#185060", accent: "#79C5DA", stroke: "rgba(121, 197, 218, 0.48)", glowRgb: "34, 110, 132" },
    "Cmaj7":  { name: "Sea-Glass Teal",       top: "#239FA7", mid: "#1C7C82", bot: "#13585D", accent: "#6ED7DE", stroke: "rgba(110, 215, 222, 0.48)", glowRgb: "28, 124, 130" },
    "Cadd9":  { name: "Caspian Teal",         top: "#2592B1", mid: "#1E748C", bot: "#155567", accent: "#77C9E0", stroke: "rgba(119, 201, 224, 0.48)", glowRgb: "30, 116, 140" },
    "Cm":     { name: "Midnight Fjord",       top: "#3E759A", mid: "#325D7A", bot: "#24445A", accent: "#8CB3CE", stroke: "rgba(140, 179, 206, 0.48)", glowRgb: "50, 93, 122" },
    "Am":     { name: "Velvet Mulberry",      top: "#A74AB6", mid: "#8A3E96", bot: "#6D3076", accent: "#D3A8D9", stroke: "rgba(211, 168, 217, 0.48)", glowRgb: "138, 62, 150" },
    "A":      { name: "Spiced Bronze",        top: "#BA742B", mid: "#965E24", bot: "#72471A", accent: "#E0B487", stroke: "rgba(224, 180, 135, 0.48)", glowRgb: "150, 94, 36" },
    "A7":     { name: "Cinnamon Bronze",      top: "#B07037", mid: "#8E5B2E", bot: "#6C4522", accent: "#D9B290", stroke: "rgba(217, 178, 144, 0.48)", glowRgb: "142, 91, 46" },
    "F":      { name: "Burnt Terracotta",     top: "#D2683D", mid: "#B8542C", bot: "#944322", accent: "#E9BBA8", stroke: "rgba(233, 187, 168, 0.48)", glowRgb: "184, 84, 44" },
    "Fmaj7":  { name: "Warm Clay",            top: "#C9613B", mid: "#A85030", bot: "#853F25", accent: "#E3B4A2", stroke: "rgba(227, 180, 162, 0.48)", glowRgb: "168, 80, 48" },
    "Fm":     { name: "Deep Sienna",          top: "#C15F34", mid: "#9E4F2C", bot: "#7B3D21", accent: "#E0AE97", stroke: "rgba(224, 174, 151, 0.48)", glowRgb: "158, 79, 44" },
    "G":      { name: "Antique Olive-Brass",  top: "#8C8E3C", mid: "#6D6F30", bot: "#4E5022", accent: "#C5C885", stroke: "rgba(197, 200, 133, 0.48)", glowRgb: "109, 111, 48" },
    "G7":     { name: "Burnished Moss-Brass", top: "#819043", mid: "#667236", bot: "#4A5327", accent: "#BCC78E", stroke: "rgba(188, 199, 142, 0.48)", glowRgb: "102, 114, 54" },
    "Gm":     { name: "Smoked Juniper-Brass", top: "#788846", mid: "#5E6B38", bot: "#444D28", accent: "#B5C28F", stroke: "rgba(181, 194, 143, 0.48)", glowRgb: "94, 107, 56" },
    "Gmaj7":  { name: "Vintage Brass",        top: "#93893E", mid: "#746C32", bot: "#554F24", accent: "#CAC289", stroke: "rgba(202, 194, 137, 0.48)", glowRgb: "116, 108, 50" },
    "D":      { name: "Deep Orchid-Wine",     top: "#BF488F", mid: "#A23A78", bot: "#812D5F", accent: "#DFAACA", stroke: "rgba(223, 170, 202, 0.48)", glowRgb: "162, 58, 120" },
    "D7":     { name: "Smoked Orchid",        top: "#AF4986", mid: "#8F3D6E", bot: "#702E55", accent: "#D6A3C2", stroke: "rgba(214, 163, 194, 0.48)", glowRgb: "143, 61, 110" },
    "Dm":     { name: "Roasted Sienna",       top: "#A5603D", mid: "#844E32", bot: "#633A25", accent: "#D3A790", stroke: "rgba(211, 167, 144, 0.48)", glowRgb: "132, 78, 50" },
    "Dm7":    { name: "Warm Walnut",          top: "#A0663D", mid: "#805232", bot: "#603D24", accent: "#D1AA8F", stroke: "rgba(209, 170, 143, 0.48)", glowRgb: "128, 82, 50" },
    "Em":     { name: "Dusk Marine Slate",    top: "#566EA1", mid: "#485B84", bot: "#374667", accent: "#ABB6CF", stroke: "rgba(171, 182, 207, 0.48)", glowRgb: "72, 91, 132" },
    "E":      { name: "Harbor Steel",         top: "#497C9D", mid: "#3C647E", bot: "#2C4B60", accent: "#9AB9CD", stroke: "rgba(154, 185, 205, 0.48)", glowRgb: "60, 100, 126" },
    "E7":     { name: "Storm Slate",          top: "#5B7898", mid: "#4C637C", bot: "#3A4C60", accent: "#ACBACA", stroke: "rgba(172, 186, 202, 0.48)", glowRgb: "76, 99, 124" },
    "Bm":     { name: "Deep Amethyst",        top: "#8355A4", mid: "#6C4786", bot: "#543669", accent: "#C1AAD0", stroke: "rgba(193, 170, 208, 0.48)", glowRgb: "108, 71, 134" },
    "B7":     { name: "Velvet Fig",           top: "#A2548B", mid: "#844672", bot: "#673558", accent: "#CFA8C4", stroke: "rgba(207, 168, 196, 0.48)", glowRgb: "132, 70, 114" },
    "Bb":     { name: "Granite Slate",        top: "#6E7D97", mid: "#5C687E", bot: "#485264", accent: "#BCC1CC", stroke: "rgba(188, 193, 204, 0.48)", glowRgb: "92, 104, 126" },
    "Bbmaj7": { name: "Twilight Slate",       top: "#767A9A", mid: "#626682", bot: "#4D5169", accent: "#C2C4CF", stroke: "rgba(194, 196, 207, 0.48)", glowRgb: "98, 102, 130" },
    "F#m":    { name: "Heather Aubergine",    top: "#835DA4", mid: "#6D4E88", bot: "#563C6C", accent: "#C3B2D1", stroke: "rgba(195, 178, 209, 0.48)", glowRgb: "109, 78, 136" }
};

const CHORD_COLOR_FALLBACK_WHEEL = [
    CHORD_COLOR_PALETTE.C,
    CHORD_COLOR_PALETTE.Am,
    CHORD_COLOR_PALETTE.F,
    CHORD_COLOR_PALETTE.G7,
    CHORD_COLOR_PALETTE.D,
    CHORD_COLOR_PALETTE.Em,
    CHORD_COLOR_PALETTE.A,
    CHORD_COLOR_PALETTE.Bm
];

function _enrichChordColorEntry(key, entry) {
    const e = entry || CHORD_COLOR_PALETTE.C;
    return {
        key,
        name: e.name,
        top: e.top,
        mid: e.mid,
        primary: e.mid,
        bot: e.bot,
        accent: e.accent,
        stroke: e.stroke,
        glowRgb: e.glowRgb,
        text: "#FFFFFF",
        badgeBg: `rgba(${e.glowRgb}, 0.24)`,
        badgeBorder: `rgba(${e.glowRgb}, 0.62)`,
        badgeText: e.accent
    };
}

/**
 * Resolves a deterministic, conservatory-safe visual color style for any chord symbol.
 * Shared across Ukulele & Guitar strum bricks, top chord rail badges, bottom fretboard
 * chord badges, and the paused Chord How-To popover.
 */
export function getChordColorStyle(chordSymbol) {
    const raw = typeof chordSymbol === "string" ? chordSymbol.trim() : "";
    if (!raw) {
        return _enrichChordColorEntry("C", CHORD_COLOR_PALETTE.C);
    }
    // Handle transition labels like "C → G7" or "G -> D" by coloring from the primary chord token
    const headToken = raw.split(/\s*(?:→|->)\s*/)[0].trim();
    const norm = normalizeChordKey(headToken) || "C";

    // 1. Exact curated lookup (including enharmonic root alias & slash-chord base fallback)
    const direct = lookupInMap(CHORD_COLOR_PALETTE, norm);
    if (direct) {
        return _enrichChordColorEntry(norm, direct);
    }

    // 2. Deterministic fallback wheel using (root pitch class * 3 + quality bucket) % 8
    const parsed = parseChordSymbolBasic(norm);
    const s = (parsed.suffix || "").toLowerCase();
    let qualityBucket = 0;
    if (s.startsWith("m") && !s.startsWith("maj")) qualityBucket = 1;
    else if (s === "7" || s === "9" || s === "7sus4") qualityBucket = 2;
    else if (s.startsWith("maj")) qualityBucket = 3;
    else if (s.length > 0) qualityBucket = 4;

    const slot = ((parsed.rootPc * 3) + qualityBucket) % CHORD_COLOR_FALLBACK_WHEEL.length;
    return _enrichChordColorEntry(norm, CHORD_COLOR_FALLBACK_WHEEL[slot]);
}

/* ============================================================================
   3. LEVELS_3_TO_9_ROADMAP — Coming Soon Conservatory Blueprint (Piano, Uku, Gtr)
   Aligned 100% with repertoire_design.md §4.2 & 40/40/20 + <=1 Chord/Lesson Rules
   ============================================================================ */

export const LEVELS_3_TO_9_ROADMAP = {
    piano: [
        {
            level: 3,
            id: "level_3",
            title: "Primary Chords, Dominant 7th & Broken Waves",
            subtitle: "Zero-jump G7 shell, D Minor, legato vs. staccato contrast, and flowing broken-chord accompaniment",
            comingSoon: false,
            focusTags: ["G7 Close Shell", "D Minor", "Broken Triads", "Legato & Staccato"],
            plannedChords: [
                { symbol: "G7", displayName: "G Dominant 7th", lessonSlot: "Lesson 1" },
                { symbol: "Dm", displayName: "D Minor", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "Zero-jump C-position G7 shell (B3–F4–G4)",
                "Legato vs. crisp staccato wrist-bounce articulation",
                "Rolling broken-triad accompaniment patterns",
                "3/4 waltz lilt & melodic leaps spanning C4–C5"
            ],
            plannedSongs: [
                { title: "Scarborough Fair", lessonType: "chords", newChord: "G7", spiralTier: null },
                { title: "Brahms' Lullaby", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Wayfaring Stranger", lessonType: "chords", newChord: "Dm", spiralTier: null },
                { title: "Canon in C", lessonType: "combined", newChord: null, spiralTier: null }
            ],
            lessons: []
        },
        {
            level: 4,
            id: "level_4",
            title: "New Keys (G Major), First Black Key & Thumb-Under Scales",
            subtitle: "Unlock F# inside D Major, smooth 1–2–3–1 thumb-under octave crossings, and straight 8th-note phrasing",
            comingSoon: true,
            focusTags: ["Key of G (F#)", "Thumb-Under Scales", "Straight 8th Notes", "Spiral Classics"],
            plannedChords: [
                { symbol: "D", displayName: "D Major", lessonSlot: "Lesson 1" },
                { symbol: "Em", displayName: "E Minor", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "First black key inside a triad (F# in D Major)",
                "RH 1–2–3–1–2–3–4–5 & LH 5–4–3–2–1–3–2–1 scale crossings",
                "Even 8th-note classical phrasing & dotted-quarter + 8th rhythms",
                "First chromatic turns preparing classical repertoire"
            ],
            plannedSongs: [
                { title: "Amazing Grace", lessonType: "chords", newChord: "D", spiralTier: "Tier 1 of 3" },
                { title: "Minuet in G", lessonType: "solo", newChord: null, spiralTier: "Tier 1 of 2" },
                { title: "Aura Lee", lessonType: "chords", newChord: "Em", spiralTier: null },
                { title: "Für Elise", lessonType: "solo", newChord: null, spiralTier: "Tier 1 of 2" }
            ],
            lessons: []
        },
        {
            level: 5,
            id: "level_5",
            title: "Chord Inversions, Slash Bass & First Sustain Pedal",
            subtitle: "Eliminate hand jumps with 1st & 2nd inversions, enter Key of D Major, and master connected pedaling",
            comingSoon: true,
            focusTags: ["Triad Inversions", "Sustain Pedal", "Slash Basslines", "Ode to Joy · Tier 2"],
            plannedChords: [
                { symbol: "A", displayName: "A Major", lessonSlot: "Lesson 1" },
                { symbol: "Bm", displayName: "B Minor", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "1st & 2nd triad inversions for silky common-tone voice leading",
                "Direct and connected legato sustain (damper) pedaling",
                "Descending slash-chord basslines (D – D/C# – Bm – Bm/A – G)",
                "Harmonized two-hand ballad phrasing with inner 3rds & 6ths"
            ],
            plannedSongs: [
                { title: "Gymnopédie No. 1", lessonType: "chords", newChord: "A", spiralTier: null },
                { title: "Amazing Grace", lessonType: "solo", newChord: null, spiralTier: "Tier 2 of 3" },
                { title: "Danny Boy", lessonType: "chords", newChord: "Bm", spiralTier: null },
                { title: "Ode to Joy", lessonType: "combined", newChord: null, spiralTier: "Tier 2 of 3" }
            ],
            lessons: []
        },
        {
            level: 6,
            id: "level_6",
            title: "Classical Alberti Bass, 16th-Note Agility & Flat Keys",
            subtitle: "Harmonic minor leading tone (E7), Key of F/Dm (Bb), flowing Alberti bass, and two-voice Baroque counterpoint",
            comingSoon: true,
            focusTags: ["Alberti Bass", "16th-Note Agility", "Key of F (Bb)", "Two-Voice Counterpoint"],
            plannedChords: [
                { symbol: "E7", displayName: "E Dominant 7th", lessonSlot: "Lesson 1" },
                { symbol: "Bb", displayName: "B-Flat Major", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "Continuous LH Alberti bass (5–1–3–1) under singing RH melody",
                "A Harmonic Minor raised leading tone (G#) & crisp 16th bursts",
                "Flat-key Bb fingering (1–2–3–4–1–2) & 3/4 chamber waltz",
                "Independent two-voice Baroque hand conversation"
            ],
            plannedSongs: [
                { title: "Prelude in C (Bach)", lessonType: "chords", newChord: "E7", spiralTier: null },
                { title: "Swan Lake Theme", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Greensleeves", lessonType: "chords", newChord: "Bb", spiralTier: null },
                { title: "Minuet in G", lessonType: "solo", newChord: null, spiralTier: "Tier 2 of 2" }
            ],
            lessons: []
        },
        {
            level: 7,
            id: "level_7",
            title: "Jazz 7th Chords, Blues Swing & Ragtime Syncopation",
            subtitle: "Velvety ii7–V7–Imaj7 guide-tone shells, swung blues riffs, ragtime stride syncopation, and complete Für Elise",
            comingSoon: true,
            focusTags: ["Cmaj7 & Dm7", "ii7–V7–Imaj7 Shells", "Blues & Ragtime", "Für Elise · Tier 2"],
            plannedChords: [
                { symbol: "Cmaj7", displayName: "C Major 7th", lessonSlot: "Lesson 1" },
                { symbol: "Dm7", displayName: "D Minor 7th", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "4-note 7th chords (1–2–3–5) & guide-tone 3rd+7th shells",
                "Swung blues triplets, blue-note phrasing & Charleston syncopation",
                "Ragtime syncopated melody over steady LH stride bass",
                "Two-octave sweeping arpeggios & chromatic passagework"
            ],
            plannedSongs: [
                { title: "On the Sunny Side of the Street", lessonType: "chords", newChord: "Cmaj7", spiralTier: null },
                { title: "St. Louis Blues", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "The Entertainer", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Für Elise", lessonType: "combined", newChord: "Dm7", spiralTier: "Tier 2 of 2" }
            ],
            lessons: []
        },
        {
            level: 8,
            id: "level_8",
            title: "Romantic Polyphony, Flat Keys & Symphonic Arpeggios",
            subtitle: "Warm Eb Major topography, wide 1–5–8 & 1–5–10 bass waves, pivot modulations, and Concert Ode to Joy",
            comingSoon: true,
            focusTags: ["Eb Major", "Wide Octave Bass", "Romantic Voicing", "Ode to Joy · Tier 3"],
            plannedChords: [
                { symbol: "Eb", displayName: "E-Flat Major", lessonSlot: "Lesson 2" }
            ],
            plannedTechniques: [
                "Sweeping LH 1–5–8 & 1–5–10 broken-octave arpeggios",
                "Two-voice RH cantabile voicing (melody + inner harmony)",
                "Rapid classical 16th-note runs & dynamic shading (pp → ff)",
                "Key modulation (C → D) & symphonic octave climaxes"
            ],
            plannedSongs: [
                { title: "Moonlight Sonata (1st Mvt)", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Georgia on My Mind", lessonType: "chords", newChord: "Eb", spiralTier: null },
                { title: "Turkish March", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Ode to Joy", lessonType: "combined", newChord: null, spiralTier: "Tier 3 of 3" }
            ],
            lessons: []
        },
        {
            level: 9,
            id: "level_9",
            title: "Conservatory Mastery: Jazz Extensions & Concert Capstones",
            subtitle: "Rootless 9th/13th neo-soul voicings, diminished-7th drama, and 5-octave (C2–C7) concert independence",
            comingSoon: true,
            focusTags: ["Rootless 9ths", "Dim7 Drama", "Full 61-Key Span", "Amazing Grace · Tier 3"],
            plannedChords: [
                { symbol: "Dm9", displayName: "D Minor 9th", lessonSlot: "Lesson 1" },
                { symbol: "Cmaj9", displayName: "C Major 9th", lessonSlot: "Lesson 2" },
                { symbol: "G#dim7", displayName: "G# Diminished 7th", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "Rootless jazz/neo-soul RH 3–5–7–9 voicings (Dm9 → G13 → Cmaj9)",
                "Impressionistic rubato arpeggio cascades across C2–C7",
                "Symmetrical diminished-7th tension & gospel-jazz reharmonization",
                "Full concert bimanual polyphony & expressive pedal artistry"
            ],
            plannedSongs: [
                { title: "Body and Soul", lessonType: "chords", newChord: "Dm9", spiralTier: null },
                { title: "Rhapsody in Blue (Theme)", lessonType: "combined", newChord: "Cmaj9", spiralTier: null },
                { title: "Clair de Lune", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Amazing Grace", lessonType: "combined", newChord: "G#dim7", spiralTier: "Tier 3 of 3" }
            ],
            lessons: []
        }
    ],

    ukulele: [
        {
            level: 3,
            id: "uku_level_3",
            title: "Key of G Major, Island Strum & Folk Melodies",
            subtitle: "Unlock G, D, and Em, master the iconic syncopated Island Strum, and read 1st-position G Major melodies",
            comingSoon: false,
            focusTags: ["G · D · Em", "Island Strum", "3/4 Waltz Sway", "Amazing Grace · Tier 1"],
            plannedChords: [
                { symbol: "G", displayName: "G Major", lessonSlot: "Lesson 1" },
                { symbol: "D", displayName: "D Major", lessonSlot: "Lesson 2" },
                { symbol: "Em", displayName: "E Minor", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "The Island Strum (D – D U – U D U) with ghosted beat-3 air-strum",
                "Folk-Pop Groove (D – D U D – D U) & 3/4 Waltz sway (D D U)",
                "Straight 8th-note single-string & cross-string picking (frets 0–5)",
                "Clean tripod (G), compact stack (D), and staircase (Em) transitions"
            ],
            plannedSongs: [
                { title: "La Bamba", lessonType: "chords", newChord: "G", spiralTier: null },
                { title: "Amazing Grace", lessonType: "chords", newChord: "D", spiralTier: "Tier 1 of 3" },
                { title: "Frère Jacques", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Sloop John B", lessonType: "combined", newChord: "Em", spiralTier: null }
            ],
            lessons: []
        },
        {
            level: 4,
            id: "uku_level_4",
            title: "Minor Storytelling, T–I–M–A Fingerpicking & 8th-Note Picking",
            subtitle: "Double-anchor Dm, dramatic E7 turnarounds, and your first 4-finger rolling arpeggio patterns",
            comingSoon: true,
            focusTags: ["Dm & E7", "T–I–M–A Picking", "Minor Keys", "Canon in C · Tier 1"],
            plannedChords: [
                { symbol: "Dm", displayName: "D Minor", lessonSlot: "Lesson 1" },
                { symbol: "E7", displayName: "E Dominant 7th", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "F → Dm double-anchor chord switching",
                "4-finger T–I–M–A (thumb-index-middle-ring) rolling arpeggios",
                "Expressive minor progressions (Am – Dm – E7 – Am)",
                "Brisk 8th-note folk melody picking across all 4 strings"
            ],
            plannedSongs: [
                { title: "Wayfaring Stranger", lessonType: "chords", newChord: "Dm", spiralTier: null },
                { title: "Scarborough Fair", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Canon in C", lessonType: "chords", newChord: "E7", spiralTier: "Tier 1 of 2" },
                { title: "Drunken Sailor", lessonType: "solo", newChord: null, spiralTier: null }
            ],
            lessons: []
        },
        {
            level: 5,
            id: "uku_level_5",
            title: "Key of D Major, First Barre (Bm), Slides & Fingerstyle",
            subtitle: "Conquer your first fret-2 barre (Bm), add hammer-ons & slides, and play Fingerstyle Ode to Joy",
            comingSoon: true,
            focusTags: ["A & Bm Barre", "Hammer-On & Slide", "Fingerstyle", "Ode to Joy · Tier 2"],
            plannedChords: [
                { symbol: "A", displayName: "A Major", lessonSlot: "Lesson 1" },
                { symbol: "Bm", displayName: "B Minor", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "First fret-2 index barre (Bm) using bony-edge leverage",
                "Left-hand legato ornaments: hammer-ons, pull-offs & slides",
                "6/8 ballad lilt & driving D–G–A–Bm acoustic strumming",
                "Fingerstyle alternating thumb-harmony + top-string melody"
            ],
            plannedSongs: [
                { title: "Danny Boy", lessonType: "chords", newChord: "A", spiralTier: null },
                { title: "Amazing Grace", lessonType: "solo", newChord: null, spiralTier: "Tier 2 of 3" },
                { title: "Auld Lang Syne", lessonType: "chords", newChord: "Bm", spiralTier: null },
                { title: "Ode to Joy", lessonType: "combined", newChord: null, spiralTier: "Tier 2 of 3" }
            ],
            lessons: []
        },
        {
            level: 6,
            id: "uku_level_6",
            title: "Partial Barre (Bb), Percussive Chuck & Mid-Neck Leads",
            subtitle: "Master the 2-string Bb partial barre, rhythmic chuck/percussive muting, and agile frets 3–7 soloing",
            comingSoon: true,
            focusTags: ["Bb Partial Barre", "Chuck Mute", "Frets 3–7 Leads", "16th Bursts"],
            plannedChords: [
                { symbol: "Bb", displayName: "B-Flat Major", lessonSlot: "Lesson 1" },
                { symbol: "C7", displayName: "C Dominant 7th", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "Partial 2-string index barre on fret 1 (Bb Major in Key of F)",
                "Percussive chuck/chunk mute on beats 2 & 4 for backbeat groove",
                "Mid-neck melodic shifts (frets 3–7) & clean position slides",
                "Crisp 16th-note melodic bursts & reggae off-beat skank feel"
            ],
            plannedSongs: [
                { title: "Home on the Range", lessonType: "chords", newChord: "Bb", spiralTier: null },
                { title: "Korobeiniki", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Red River Valley", lessonType: "chords", newChord: "C7", spiralTier: null },
                { title: "Simple Gifts", lessonType: "solo", newChord: null, spiralTier: null }
            ],
            lessons: []
        },
        {
            level: 7,
            id: "uku_level_7",
            title: "Jazz 7th Chords, 12-Bar Blues & Swing Comping",
            subtitle: "Unlock lush Dm7–G7–Cmaj7 jazz changes, swung triplet blues scales, and Jazz-Baroque Canon in C",
            comingSoon: true,
            focusTags: ["Dm7 & Cmaj7", "12-Bar Blues", "Jazz Swing", "Canon in C · Tier 2"],
            plannedChords: [
                { symbol: "Dm7", displayName: "D Minor 7th", lessonSlot: "Lesson 1" },
                { symbol: "Cmaj7", displayName: "C Major 7th", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "4-finger jazz voicing (Dm7) & dreamy 1-finger Cmaj7",
                "Swung 8th-note jazz comping & 12-bar ukulele blues shuffle",
                "Blues pentatonic soloing with slides and micro-bends",
                "Syncopated jazz chord-melody phrasing"
            ],
            plannedSongs: [
                { title: "House of the Rising Sun", lessonType: "chords", newChord: "Dm7", spiralTier: null },
                { title: "Careless Love", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Midnight Special", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Canon in C", lessonType: "combined", newChord: "Cmaj7", spiralTier: "Tier 2 of 2" }
            ],
            lessons: []
        },
        {
            level: 8,
            id: "uku_level_8",
            title: "Campanella Harp Picking, Double-Stops & Frets 5–12",
            subtitle: "Make High-G ring like a harp with campanella scales, Hawaiian 3rds/6ths, and Concert Ode to Joy",
            comingSoon: true,
            focusTags: ["Campanella", "Double-Stops", "Frets 5–12", "Ode to Joy · Tier 3"],
            plannedChords: [
                { symbol: "Gm", displayName: "G Minor", lessonSlot: "Lesson 2" }
            ],
            plannedTechniques: [
                "Campanella baroque picking letting consecutive notes overlap like bells",
                "Parallel 3rd & 6th Hawaiian double-stops across frets 5–12",
                "16th-note acoustic groove strumming & flat-key Gm harmony",
                "Upper-neck solo chord-melody arrangements"
            ],
            plannedSongs: [
                { title: "Greensleeves", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "On the Sunny Side of the Street", lessonType: "chords", newChord: "Gm", spiralTier: null },
                { title: "Aloha ʻOe", lessonType: "solo", newChord: null, spiralTier: "Tier 2 of 2" },
                { title: "Ode to Joy", lessonType: "combined", newChord: null, spiralTier: "Tier 3 of 3" }
            ],
            lessons: []
        },
        {
            level: 9,
            id: "uku_level_9",
            title: "Concert Chord-Melody, Open E Major & Bossa Nova",
            subtitle: "Conquer open E Major, glide through Bossa Nova clave, and perform concert chord-melody capstones",
            comingSoon: true,
            focusTags: ["E Major", "Bbmaj7 & Fm", "Bossa Clave", "Amazing Grace · Tier 3"],
            plannedChords: [
                { symbol: "E", displayName: "E Major", lessonSlot: "Lesson 1" },
                { symbol: "Bbmaj7", displayName: "B-Flat Major 7th", lessonSlot: "Lesson 2" },
                { symbol: "Fm", displayName: "F Minor", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "Conquering open E Major [4,4,4,2] cleanly with low-thumb technique",
                "Bossa Nova syncopated clave & ragtime solo chord-melody",
                "Full 0–12 fretboard concert cascades, roll strokes & harmonics",
                "Emotional modal interchange (F → Fm → C) concert finale"
            ],
            plannedSongs: [
                { title: "Georgia on My Mind", lessonType: "chords", newChord: "E", spiralTier: null },
                { title: "The Entertainer", lessonType: "combined", newChord: "Bbmaj7", spiralTier: null },
                { title: "Turkish March", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Amazing Grace", lessonType: "combined", newChord: "Fm", spiralTier: "Tier 3 of 3" }
            ],
            lessons: []
        }
    ],

    guitar: [
        {
            level: 3,
            id: "gtr_level_3",
            title: "Full Cowboy Chords (A, E, Am) & Campfire Strumming",
            subtitle: "Complete your open cowboy chord toolkit, lock in the Campfire Strum, and start alternate picking",
            comingSoon: false,
            focusTags: ["A · E · Am", "Campfire Strum", "Alternate Picking", "4/5/6-Str Aim"],
            plannedChords: [
                { symbol: "A", displayName: "A Major", lessonSlot: "Lesson 1" },
                { symbol: "E", displayName: "E Major", lessonSlot: "Lesson 3" },
                { symbol: "Am", displayName: "A Minor", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "The Campfire Strum (D – D U – U D U) with steady pendulum wrist",
                "A ↔ D index anchor rail & Am ↔ C double-anchor switching",
                "Strict alternate picking (↓ ↑) across treble strings G3–B3–E4",
                "Seamless 4-string, 5-string, and 6-string muted-bass discipline"
            ],
            plannedSongs: [
                { title: "Tom Dooley", lessonType: "chords", newChord: "A", spiralTier: null },
                { title: "Scarborough Fair", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Red River Valley", lessonType: "chords", newChord: "E", spiralTier: null },
                { title: "Frère Jacques", lessonType: "combined", newChord: "Am", spiralTier: null }
            ],
            lessons: []
        },
        {
            level: 4,
            id: "gtr_level_4",
            title: "Boom-Chuck Bass, Dominant 7th, Easy Fmaj7 & 6/8 Arpeggios",
            subtitle: "Country/folk Boom-Chuck bass-strum, zero-barre Fmaj7 bridge, flatpicking melodies, and 6/8 minor ballads",
            comingSoon: true,
            focusTags: ["D7 & Fmaj7", "Boom-Chuck", "6/8 Arpeggios", "Greensleeves · Tier 1"],
            plannedChords: [
                { symbol: "D7", displayName: "D Dominant 7th", lessonSlot: "Lesson 1" },
                { symbol: "Fmaj7", displayName: "F Major 7th", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "Alternating-bass Boom-Chuck (root pluck + treble chord strum)",
                "Zero-barre Fmaj7 bridge preparing hand angle for barre chords",
                "Acoustic flatpicking bass-walk melody (Wildwood Flower style)",
                "6/8 rolling acoustic ballad arpeggios & minor phrasing"
            ],
            plannedSongs: [
                { title: "Aura Lee", lessonType: "chords", newChord: "D7", spiralTier: null },
                { title: "Wildwood Flower", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "House of the Rising Sun", lessonType: "chords", newChord: "Fmaj7", spiralTier: "Tier 1 of 2" },
                { title: "Greensleeves", lessonType: "solo", newChord: null, spiralTier: "Tier 1 of 2" }
            ],
            lessons: []
        },
        {
            level: 5,
            id: "gtr_level_5",
            title: "Fingerpicking (p–i–m–a), Travis Picking & Anchor Cadd9",
            subtitle: "Unlock right-hand fingerstyle independence, alternating-thumb Travis picking, and Fingerstyle Ode to Joy",
            comingSoon: true,
            focusTags: ["Cadd9 Anchor", "p–i–m–a Picking", "Travis Picking", "Ode to Joy · Tier 2"],
            plannedChords: [
                { symbol: "Cadd9", displayName: "C Add 9", lessonSlot: "Lesson 1" }
            ],
            plannedTechniques: [
                "Ring+pinky anchor pivots (G ↔ Cadd9 ↔ D) for modern acoustic pop",
                "Classical & folk p–i–m–a arpeggio rolling patterns",
                "Alternating-bass Travis picking (steady thumb + syncopated treble)",
                "Thumb-bass + treble-melody fingerstyle synthesis"
            ],
            plannedSongs: [
                { title: "Danny Boy", lessonType: "chords", newChord: "Cadd9", spiralTier: null },
                { title: "Amazing Grace", lessonType: "solo", newChord: null, spiralTier: "Tier 2 of 3" },
                { title: "Spanish Romance (Section A)", lessonType: "chords", newChord: null, spiralTier: null },
                { title: "Ode to Joy", lessonType: "combined", newChord: null, spiralTier: "Tier 2 of 3" }
            ],
            lessons: []
        },
        {
            level: 6,
            id: "gtr_level_6",
            title: "Full Barre Chords (F & Bm), Legato & Palm Muting",
            subtitle: "Conquer E-shape (F) and A-shape (Bm) barres with biomechanical leverage, hammer-ons/pull-offs, and palm muting",
            comingSoon: true,
            focusTags: ["Full F Barre", "Bm A-Shape Barre", "Hammer-On / Pull-Off", "Palm Muting"],
            plannedChords: [
                { symbol: "F", displayName: "F Major (Full Barre)", lessonSlot: "Lesson 1" },
                { symbol: "Bm", displayName: "B Minor (A-Shape Barre)", lessonSlot: "Lesson 3" }
            ],
            plannedTechniques: [
                "Full 6-string F barre (mini-barre → bony index edge → arm weight)",
                "5-string A-shape Bm barre with tip-muted Low E",
                "Left-hand legato articulation: hammer-ons, pull-offs & slides",
                "Right-hand bridge palm muting (PM) for crisp rhythmic riffs"
            ],
            plannedSongs: [
                { title: "La Bamba", lessonType: "chords", newChord: "F", spiralTier: null },
                { title: "Minuet in G", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Canon in D", lessonType: "chords", newChord: "Bm", spiralTier: null },
                { title: "Simple Gifts", lessonType: "solo", newChord: null, spiralTier: null }
            ],
            lessons: []
        },
        {
            level: 7,
            id: "gtr_level_7",
            title: "12-Bar Acoustic Blues, Pentatonic Bends & Alternate Picking",
            subtitle: "Swung blues shuffle (E–A7–B7), Minor Pentatonic Box 1 soloing, expressive string bends, and blues fills",
            comingSoon: true,
            focusTags: ["B7 & A7 Blues", "Pentatonic Box 1", "String Bending", "Rising Sun · Tier 2"],
            plannedChords: [
                { symbol: "B7", displayName: "B Dominant 7th", lessonSlot: "Lesson 1" },
                { symbol: "A7", displayName: "A Dominant 7th", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "Swung triplet 12-bar acoustic blues shuffle & turnarounds",
                "Em/Am Minor Pentatonic Box 1 (frets 0–8) melodic phrasing",
                "Half-step & whole-step string bending with controlled vibrato",
                "High-precision alternate picking & chord-to-lick transitions"
            ],
            plannedSongs: [
                { title: "Careless Love", lessonType: "chords", newChord: "B7", spiralTier: null },
                { title: "St. Louis Blues", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Midnight Special", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "House of the Rising Sun", lessonType: "combined", newChord: "A7", spiralTier: "Tier 2 of 2" }
            ],
            lessons: []
        },
        {
            level: 8,
            id: "gtr_level_8",
            title: "Up-the-Neck Soloing (Frets 5–12), Slash Bass & Double-Stops",
            subtitle: "Stepwise D/F# walk-downs, upper-neck CAGED positions, classical fingerstyle, and Concert Ode to Joy",
            comingSoon: true,
            focusTags: ["D/F# Slash Bass", "Frets 5–12", "3rd/6th Double-Stops", "Ode to Joy · Tier 3"],
            plannedChords: [
                { symbol: "D/F#", displayName: "D Major over F# Bass", lessonSlot: "Lesson 2" }
            ],
            plannedTechniques: [
                "Descending acoustic slash basslines (G → D/F# → Em → C → G/B)",
                "5th–12th fret melody fluency & parallel 3rd/6th double-stops",
                "Classical fingerstyle lyrical voicing & open-string pedal points",
                "3-octave polyphonic fingerstyle chord-melody architecture"
            ],
            plannedSongs: [
                { title: "Greensleeves", lessonType: "solo", newChord: null, spiralTier: "Tier 2 of 2" },
                { title: "On the Sunny Side of the Street", lessonType: "chords", newChord: "D/F#", spiralTier: null },
                { title: "Lágrima (Tárrega)", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Ode to Joy", lessonType: "combined", newChord: null, spiralTier: "Tier 3 of 3" }
            ],
            lessons: []
        },
        {
            level: 9,
            id: "gtr_level_9",
            title: "Acoustic Chord-Melody, Jazz 7ths & Concert Capstones",
            subtitle: "Lush jazz 7ths (Cmaj7, Dm7, Gmaj7), Baroque counterpoint, Bossa Nova clave, and full-neck concert mastery",
            comingSoon: true,
            focusTags: ["Cmaj7 · Dm7 · Gmaj7", "Chord-Melody", "Full 0–12 Neck", "Amazing Grace · Tier 3"],
            plannedChords: [
                { symbol: "Cmaj7", displayName: "C Major 7th", lessonSlot: "Lesson 1" },
                { symbol: "Dm7", displayName: "D Minor 7th", lessonSlot: "Lesson 2" },
                { symbol: "Gmaj7", displayName: "G Major 7th", lessonSlot: "Lesson 4" }
            ],
            plannedTechniques: [
                "Acoustic jazz ii7–V7–Imaj7 & Bossa Nova syncopated clave",
                "Baroque two-voice contrapuntal bass + treble independence",
                "Complete 3-octave (E2–E5) concert fingerstyle & harmonics",
                "Top-string melody harmonization with lush jazz voicings"
            ],
            plannedSongs: [
                { title: "Georgia on My Mind", lessonType: "chords", newChord: "Cmaj7", spiralTier: null },
                { title: "Spanish Romance (Complete)", lessonType: "combined", newChord: "Dm7", spiralTier: null },
                { title: "Bourrée in E Minor (Bach)", lessonType: "solo", newChord: null, spiralTier: null },
                { title: "Amazing Grace", lessonType: "combined", newChord: "Gmaj7", spiralTier: "Tier 3 of 3" }
            ],
            lessons: []
        }
    ]
};

export const LEVELS_4_TO_9_ROADMAP = {
    piano: LEVELS_3_TO_9_ROADMAP.piano.filter((lv) => lv.level >= 4),
    ukulele: LEVELS_3_TO_9_ROADMAP.ukulele.filter((lv) => lv.level >= 4),
    guitar: LEVELS_3_TO_9_ROADMAP.guitar.filter((lv) => lv.level >= 4)
};

/**
 * Returns a fresh deep-cloned array of Coming Soon roadmap level metadata objects (Levels 4–9)
 * for `"piano"`, `"ukulele"`, or `"guitar"`.
 */
export function getComingSoonLevelsForInstrument(instrument) {
    const inst = normalizeInstrument(instrument);
    const list = (LEVELS_3_TO_9_ROADMAP[inst] || []).filter((lv) => lv.comingSoon !== false);
    return list.map((lv) => ({
        ...lv,
        focusTags: lv.focusTags.slice(),
        plannedChords: lv.plannedChords.map((c) => ({ ...c })),
        plannedTechniques: lv.plannedTechniques.slice(),
        plannedSongs: lv.plannedSongs.map((s) => ({ ...s })),
        lessons: []
    }));
}
