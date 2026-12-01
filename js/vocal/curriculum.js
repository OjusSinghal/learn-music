/**
 * Structured Hindustani Classical Vocal Conservatory Curriculum (Levels 1–9)
 *
 * Mirrors the exact conservatory schema & O(1) lookup API of `js/curriculum/index.js`
 * and `js/ukulele/curriculum.js`:
 *   - 9 Progressive Levels (`voc_level_1` .. `voc_level_9`)
 *   - 4 Structured Lessons per Level (`36` lessons: `voc_l1_lesson_1` .. `voc_l9_lesson_4`)
 *   - 3 Playable Parts per Lesson (`108` parts: `voc_l1_1_p1` .. `voc_l9_4_p3`):
 *       Part 1: partType "swara"   | focus "swara_aroha"   — Swara Sthapana & Aroha–Avaroha
 *       Part 2: partType "raga"    | focus "alankar_pakad" — Alankar / Palta & Raga Pakad
 *       Part 3: partType "bandish" | focus "bandish"       — Sargam Geet / Bandish / Tarana
 *
 * Covers all 10 Bhatkhande Thaats, all 7 Tanpura + Tabla backing styles, and all 3 Tanpura
 * tunings (`Pa`, `Ma`, `Ni`). All notes are tonic-relative (`swaraOffset`) anchored at default
 * Male `Sa = C#3 (MIDI 49)` and dynamically transposable to any Male/Female `Sa` & Just/12-TET.
 * All IDs are prefixed `voc_` so they NEVER collide with Piano or Ukulele curriculum IDs.
 */

import {
    TAAL_DEFINITIONS,
    VOCAL_BACKING_STYLES,
    swaraOffsetToInfo,
    parseSwaraToken,
    swaraToFreq,
    midiToNoteName,
    midiToKeySignature,
    midiToFreq12Tet,
    getRagaDroneNote,
    normalizeTanpuraTuningLabel,
    resolveVocalSongForTonic
} from "./swaras.js";

const ARTICULATION_GAP = 0.025;
const MIN_DUR = 0.14;
const DEFAULT_SA_MIDI = 49; // Male Kali 1 (C#3) — transposed dynamically on load

function round4(v) {
    return Math.round(v * 10000) / 10000;
}

/**
 * Parses a concise bar-separated Hindustani swara notation string into verified vocal notes.
 *
 * Token grammar: `<swara>[~][(lyric)][:beats][@ornament]` or `_[:beats]` for breath/rest.
 * Examples: `"S:2"`, `".N"`, `"M:0.5@taan"`, `"d~:1"`, `"m(Mo-):1"`, `"g@meend"`, `"_:1"`.
 */
function compileBarsToVocalNotes(patternStr, cfg) {
    const {
        bpm,
        backingStyle,
        vadi,
        samvadi,
        saMidi = DEFAULT_SA_MIDI,
        tuning = "just"
    } = cfg;

    const taalMeta = TAAL_DEFINITIONS[backingStyle] || TAAL_DEFINITIONS.tanpura_teentaal;
    const beatsPerMeasure = taalMeta.beatsPerMeasure;
    const beatSec = 60.0 / bpm;

    const rawBars = String(patternStr)
        .split("|")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

    const notes = [];
    let prevOffset = null;

    for (let barIdx = 0; barIdx < rawBars.length; barIdx++) {
        const tokens = rawBars[barIdx].split(/\s+/).filter(Boolean);
        let beatCursor = 0;

        for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
            let tok = tokens[tIdx];
            let ornament = null;
            let durBeats = 1;
            let lyric = null;

            const atMatch = tok.match(/@([a-zA-Z_]+)/);
            if (atMatch) {
                ornament = atMatch[1].trim() || null;
                tok = tok.replace(/@[a-zA-Z_]+/, "");
            }

            const colonIdx = tok.indexOf(":");
            if (colonIdx !== -1) {
                const parsedDur = Number(tok.slice(colonIdx + 1));
                if (Number.isFinite(parsedDur) && parsedDur > 0) {
                    durBeats = parsedDur;
                }
                tok = tok.slice(0, colonIdx);
            }

            const parenMatch = tok.match(/^([^(]+)\(([^)]+)\)$/);
            if (parenMatch) {
                tok = parenMatch[1];
                lyric = parenMatch[2];
            }

            if (tok.includes("~")) {
                if (!ornament) ornament = "andolan";
                tok = tok.replace(/~/g, "");
            }

            const globalBeat = barIdx * beatsPerMeasure + beatCursor;
            beatCursor += durBeats;

            if (!tok || tok === "_" || tok === "-") {
                continue;
            }

            const swaraOffset = parseSwaraToken(tok);
            const info = swaraOffsetToInfo(swaraOffset);
            const pitch = saMidi + swaraOffset;
            const targetFreqHz = swaraToFreq(swaraOffset, saMidi, tuning);
            const matra = (Math.floor(globalBeat + 1e-4) % taalMeta.taalBeats) + 1;
            const isMeend = ornament === "meend" && prevOffset !== null && prevOffset !== swaraOffset;
            const meendFromOffset = isMeend ? prevOffset : null;
            const meendFromFreqHz = isMeend ? swaraToFreq(prevOffset, saMidi, tuning) : null;

            notes.push({
                swaraOffset,
                pitch,
                targetFreqHz,
                freqHz: targetFreqHz,
                time: round4(globalBeat * beatSec),
                duration: round4(Math.max(MIN_DUR, durBeats * beatSec - ARTICULATION_GAP)),
                swaraIndex: info.swaraIndex,
                saptak: info.saptak,
                saptakNumber: info.saptakNumber,
                swaraCode: info.swaraCode,
                swaraName: info.swaraName,
                sargam: info.sargam,
                displayLabel: info.displayLabel,
                bhatkhandeDisplay: info.bhatkhandeDisplay,
                devanagari: info.devanagari,
                swaraDevanagari: info.swaraDevanagari,
                swaraRole: info.swaraRole,
                swaraColor: info.swaraColor,
                isVadi: Boolean(vadi && info.swaraCode === vadi),
                isSamvadi: Boolean(samvadi && info.swaraCode === samvadi),
                lyric: lyric || info.sargam,
                ornament,
                glideFromOffset: meendFromOffset,
                meendFromOffset,
                meendFromFreqHz,
                kanOffset: null,
                matra,
                isSam: matra === 1,
                isKhali: taalMeta.khaliBeats.includes(matra),
                lane: "vocal",
                hand: "right",
                clef: "treble",
                isChordNote: false
            });

            prevOffset = swaraOffset;
        }
    }

    return {
        notes,
        barCount: Math.max(1, rawBars.length),
        taalMeta
    };
}

/**
 * Builds one complete 3-Part Hindustani Vocal Lesson (`Part 1: swara`, `Part 2: raga`, `Part 3: bandish`).
 */
function createVocalLesson(cfg) {
    const {
        level,
        order,
        xpBase,
        title,
        description,
        modeFocus = "both",
        skills,
        raga,
        thaat,
        jati = "Sampurna-Sampurna",
        prahar = "Anytime",
        vadi,
        samvadi,
        aroha,
        avaroha,
        pakad,
        ragaSwaras,
        backingStyle,
        p1BackingStyle = backingStyle,
        p2BackingStyle = backingStyle,
        p3BackingStyle = backingStyle,
        bpm,
        p1Bpm = Math.max(56, bpm - 4),
        p2Bpm = bpm,
        p3Bpm = Math.min(136, bpm + 4),
        tanpuraTuning = "Pa",
        p1Title,
        p1Subtitle,
        p1Pattern,
        p2Title,
        p2Subtitle,
        p2Pattern,
        p3Title,
        p3Subtitle,
        p3Pattern
    } = cfg;

    for (const style of [p1BackingStyle, p2BackingStyle, p3BackingStyle]) {
        if (!VOCAL_BACKING_STYLES.has(style)) {
            throw new Error(`Invalid vocal backingStyle "${style}" in voc_l${level}_lesson_${order}`);
        }
    }

    const lessonId = `voc_l${level}_lesson_${order}`;
    const artist = `Hindustani Vocal Conservatory Level ${level} · Lesson ${order}`;
    const keySignature = midiToKeySignature(DEFAULT_SA_MIDI);
    const droneNote = getRagaDroneNote(tanpuraTuning || raga || "Pa");
    const tuningLabel = normalizeTanpuraTuningLabel(droneNote);

    const makeSong = (songId, songTitle, songBpm, songStyle, patternStr) => {
        const compiled = compileBarsToVocalNotes(patternStr, {
            bpm: songBpm,
            backingStyle: songStyle,
            vadi,
            samvadi,
            saMidi: DEFAULT_SA_MIDI,
            tuning: "just"
        });
        const { taalMeta, barCount, notes } = compiled;
        const derivedSwaras = Array.isArray(ragaSwaras) && ragaSwaras.length > 0
            ? [...ragaSwaras]
            : Array.from(new Set(notes.map((n) => n.swaraIndex))).sort((a, b) => a - b);

        return {
            id: songId,
            title: songTitle,
            artist,
            instrument: "vocal",
            tonicRelative: true,
            defaultSaMidi: DEFAULT_SA_MIDI,
            saMidi: DEFAULT_SA_MIDI,
            tonicSaMidi: DEFAULT_SA_MIDI,
            saNoteName: midiToNoteName(DEFAULT_SA_MIDI),
            saFreqHz: round4(midiToFreq12Tet(DEFAULT_SA_MIDI)),
            voiceType: "male",
            voiceProfile: "male",
            tuning: "just",
            tuningSystem: "just",
            intonation: "just",
            raga,
            thaat,
            jati,
            prahar,
            vadi,
            samvadi,
            aroha,
            avaroha,
            pakad,
            ragaSwaras: derivedSwaras,
            taal: taalMeta.taal,
            taalBeats: taalMeta.taalBeats,
            matras: taalMeta.matras,
            vibhags: [...taalMeta.vibhags],
            samBeat: taalMeta.samBeat,
            samMatra: taalMeta.samMatra,
            khaliBeats: [...taalMeta.khaliBeats],
            khaliMatra: taalMeta.khaliMatra,
            taaliBeats: [...taalMeta.taaliBeats],
            droneNote,
            tanpuraTuning: tuningLabel,
            bpm: songBpm,
            beatsPerMeasure: taalMeta.beatsPerMeasure,
            timeSignature: [...taalMeta.timeSignature],
            keySignature,
            backingStyle: songStyle,
            chords: Array.from({ length: barCount }, () => keySignature),
            notes
        };
    };

    const p1Id = `voc_l${level}_${order}_p1`;
    const p2Id = `voc_l${level}_${order}_p2`;
    const p3Id = `voc_l${level}_${order}_p3`;

    return {
        id: lessonId,
        level,
        order,
        instrument: "vocal",
        title,
        description,
        modeFocus,
        raga,
        thaat,
        taal: (TAAL_DEFINITIONS[backingStyle] || TAAL_DEFINITIONS.tanpura_teentaal).taal,
        vadi,
        samvadi,
        skills,
        parts: [
            {
                id: p1Id,
                lessonId,
                level,
                partNumber: 1,
                instrument: "vocal",
                title: p1Title,
                subtitle: p1Subtitle,
                focus: "swara_aroha",
                partType: "swara",
                partLabel: "Swara & Aroha",
                targetHands: { left: false, right: true },
                xpReward: Math.min(200, xpBase),
                song: makeSong(`voc_curr_l${level}_${order}_p1`, p1Title, p1Bpm, p1BackingStyle, p1Pattern)
            },
            {
                id: p2Id,
                lessonId,
                level,
                partNumber: 2,
                instrument: "vocal",
                title: p2Title,
                subtitle: p2Subtitle,
                focus: "alankar_pakad",
                partType: "raga",
                partLabel: "Alankar & Pakad",
                targetHands: { left: true, right: true },
                xpReward: Math.min(200, xpBase + 5),
                song: makeSong(`voc_curr_l${level}_${order}_p2`, p2Title, p2Bpm, p2BackingStyle, p2Pattern)
            },
            {
                id: p3Id,
                lessonId,
                level,
                partNumber: 3,
                instrument: "vocal",
                title: p3Title,
                subtitle: p3Subtitle,
                focus: "bandish",
                partType: "bandish",
                partLabel: "Bandish / Geet",
                targetHands: { left: true, right: true },
                xpReward: Math.min(200, xpBase + 15),
                song: makeSong(`voc_curr_l${level}_${order}_p3`, p3Title, p3Bpm, p3BackingStyle, p3Pattern)
            }
        ]
    };
}

// ============================================================================
// LEVELS 1–9 HINDUSTANI CLASSICAL VOCAL SYLLABUS (36 LESSONS · 108 PARTS)
// ============================================================================

const RAW_VOCAL_CURRICULUM = [
    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 1: Swara Sthapana & Bilawal Foundation
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 1,
        id: "voc_level_1",
        instrument: "vocal",
        title: "Swara Sthapana & Bilawal Foundation",
        subtitle: "Lock your voice onto the Tanpura drone, master all 7 Shuddha swaras of Bilawal, and sing your first Keherwa & Teentaal Sargam Geets",
        focusTags: ["Sa–Pa Drone", "Bilawal Shuddha", "3- & 4-Note Alankars", "Keherwa & Teentaal"],
        lessons: [
            createVocalLesson({
                level: 1, order: 1, xpBase: 50,
                title: "Achal Swara Foundation: Sa & Pa Drone Alignment",
                description: "Cultivate steady diaphragmatic breath and lock pure Just-Intonation pitch onto the immovable Tanpura anchors Sa, Pa, and Taar Sa.",
                modeFocus: "swara",
                skills: ["Tanpura Pitch Lock", "Breath Steadiness", "Achal Sa–Pa Anchors"],
                raga: "Bilawal (Achal)", thaat: "Bilawal", jati: "Achal Anchors", prahar: "Morning / Riyaz",
                vadi: "S", samvadi: "P", aroha: "S P Ṡ", avaroha: "Ṡ P S", pakad: "S — P — Ṡ — P — S",
                ragaSwaras: [0, 7], backingStyle: "tanpura_free", bpm: 60, p1Bpm: 58, p2Bpm: 60, p3Bpm: 62,
                p1Title: "Sa–Pa Meditative Sustains",
                p1Subtitle: "Long 4-beat vowel sustains locking cleanly to Sa, Pa, and Taar Sa",
                p1Pattern: "S:4 | P:4 | S:4 | P:4 | S':4 | P:4 | S:4 | S:4",
                p2Title: "Achal Fifth & Octave Anchors",
                p2Subtitle: "Alternating 2-beat intervals across Sa, Pa, and Taar Sa",
                p2Pattern: "S:2 P:2 | P:2 S:2 | S:2 P:2 | S':2 P:2 | S':2 P:2 | P:2 S:2 | S:2 P:2 | S:4",
                p3Title: "First Shruti Invocation (Alap)",
                p3Subtitle: "Balanced 8-bar meditative Tanpura drone study",
                p3Pattern: "S:3 P:1 | P:3 S:1 | S:2 P:2 | S':4 | S':2 P:2 | P:2 S:2 | S:2 P:2 | S:4"
            }),
            createVocalLesson({
                level: 1, order: 2, xpBase: 55,
                title: "Poorvang Swaras: Sa–Re–Ga–ma–Pa",
                description: "Tune the five lower-tetrachord Shuddha swaras stepwise with clean Ga–ma half-step clarity over gentle 8-beat Keherwa.",
                skills: ["Poorvang Intonation", "G–m Semitone Step", "3-Note Alankar", "Keherwa (8)"],
                raga: "Bilawal Poorvang", thaat: "Bilawal", jati: "Poorvang", prahar: "Morning",
                vadi: "G", samvadi: "P", aroha: "S R G m P", avaroha: "P m G R S", pakad: "S R G m P, m G R S",
                ragaSwaras: [0, 2, 4, 5, 7], backingStyle: "tanpura_keherwa", bpm: 68,
                p1Title: "Poorvang Aroha–Avaroha",
                p1Subtitle: "Gentle ascending & descending movement across Sa Re Ga ma Pa",
                p1Pattern: "S:2 R:2 | G:2 m:2 | P:4 | m:2 G:2 | R:2 S:2 | S R G m | P:2 m G | R:2 S:2",
                p2Title: "First 3-Note Alankars (S R G)",
                p2Subtitle: "Classic Palta #1 gliding cleanly through Poorvang triplets",
                p2Pattern: "S R G R | G m G m | P:2 P m | G m G R | S R G:2 | R G m:2 | G m P:2 | m G R S",
                p3Title: "Prabhat Poorvang Sargam Geet",
                p3Subtitle: "Lyrical 8-bar Keherwa vocal composition anchored on Sam",
                p3Pattern: "S R G G | m P m G | R G m P | m G R S | G m P P | m G R G | m P m G | R:2 S:2"
            }),
            createVocalLesson({
                level: 1, order: 3, xpBase: 60,
                title: "Uttarang & Complete Bilawal Saptak",
                description: "Connect Poorvang and Uttarang smoothly from Madhya Sa to Taar Sa with balanced Dha–Ni–Sa' leading-tone intonation.",
                skills: ["Full Shuddha Saptak", "4-Note Palta Ladder", "Register Continuity"],
                raga: "Shuddha Bilawal", thaat: "Bilawal", jati: "Sampurna-Sampurna", prahar: "Morning",
                vadi: "D", samvadi: "G", aroha: "S R G m P D N Ṡ", avaroha: "Ṡ N D P m G R S", pakad: "G R G P D N Ṡ, Ṡ N D P m G R S",
                ragaSwaras: [0, 2, 4, 5, 7, 9, 11], backingStyle: "tanpura_keherwa", bpm: 72,
                p1Title: "Full Bilawal Aroha–Avaroha",
                p1Subtitle: "Complete 8-swara ascent and descent from Sa to Taar Sa",
                p1Pattern: "S R G m | P D N S' | S' N D P | m G R S | S:2 G:2 | P:2 S':2 | S' N D P | m G R S",
                p2Title: "Bilawal 4-Note Alankar Ladder",
                p2Subtitle: "Classic 4-swara stepwise palta across the entire Madhya octave",
                p2Pattern: "S R G m | R G m P | G m P D | m P D N | P D N S' | S' N D P | N D P m | D P m G | P m G R | m G R S",
                p3Title: "Bilawal Saptak Sargam Geet",
                p3Subtitle: "Complete Sthayi & Antara Keherwa Sargam Geet spanning Sa to Taar Sa",
                p3Pattern: "S R G m | P:2 G:2 | m P D P | m G R S | P D N S' | S' N D P | D P m G | R:2 S:2"
            }),
            createVocalLesson({
                level: 1, order: 4, xpBase: 65,
                title: "First Teentaal Cycle & Bilawal Chalan",
                description: "Internalize the iconic 16-beat Teentaal (4+4+4+4, Sam on 1, Khali on 9) with Bilawal's characteristic phrases and third-skip alankars.",
                skills: ["Teentaal (16 Beats)", "Sam & Khali Pulse", "Third-Interval Alankars"],
                raga: "Bilawal", thaat: "Bilawal", jati: "Sampurna-Sampurna", prahar: "Morning (6 AM – 9 AM)",
                vadi: "D", samvadi: "G", aroha: "S R G m P D N Ṡ", avaroha: "Ṡ N D P m G R S", pakad: "G R G P D N Ṡ, D P m G m R S",
                ragaSwaras: [0, 2, 4, 5, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 76,
                p1Title: "Bilawal Chalan & Sam Landing",
                p1Subtitle: "Signature Bilawal melodic outlines resolving squarely on Matra 1 Sam",
                p1Pattern: "G R G P | D N S':2 | S' N D P | m G m R | S:2 G P | D:2 P m | G m R S | S:4",
                p2Title: "Teentaal Third-Skip Alankars",
                p2Subtitle: "Clean alternating thirds (Sa–Ga, Re–ma, Ga–Pa) locked to Teentaal",
                p2Pattern: "S G R m | G P m D | P N D S' | S' D N P | D m P G | m R G S | S G P S' | S' P G S",
                p3Title: "Level 1 Capstone: Bilawal Teentaal Geet",
                p3Subtitle: "Complete 2-Avartan Sthayi + Antara Teentaal Sargam Geet",
                p3Pattern: "G R G P | D:2 P m | G m R S | G P D P | P D N S' | S' N D P | D P m G | m R S:2"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 2: Mandra Saptak, Pentatonics & First Tivra
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 2,
        id: "voc_level_2",
        instrument: "vocal",
        title: "Mandra Saptak, Pentatonics & First Tivra",
        subtitle: "Open resonant Mandra Kharaj tones, sing pentatonic Bhupali & Durga in Teentaal and Dadra, and unlock Tivra Ma in Raga Yaman",
        focusTags: ["Mandra Kharaj", "Bhupali & Durga", "Dadra (6)", "Tivra Ma · Yaman"],
        lessons: [
            createVocalLesson({
                level: 2, order: 1, xpBase: 65,
                title: "Mandra Saptak Expansion & Kharaj Riyaz",
                description: "Relax the larynx to develop warm, grounded Mandra Saptak tones down to Mandra Pa (.P) with effortless breath support.",
                skills: ["Mandra Saptak (.P .D .N)", "Kharaj Resonance", "Lower-Octave Transitions"],
                raga: "Bilawal (Mandra)", thaat: "Bilawal", jati: "Mandra Riyaz", prahar: "Early Morning",
                vadi: "S", samvadi: "P", aroha: "P̣ Ḍ Ṇ S R G m P", avaroha: "P m G R S Ṇ Ḍ P̣", pakad: "S Ṇ Ḍ P̣, P̣ Ḍ Ṇ S",
                ragaSwaras: [0, 2, 4, 5, 7, 9, 11], backingStyle: "tanpura_free", bpm: 66,
                p1Title: "Mandra Descent Anchors",
                p1Subtitle: "Unhurried 2-beat descents below Sa to Mandra Ni, Dha, and Pa",
                p1Pattern: "S:2 .N:2 | .D:2 .P:2 | .P:2 .D:2 | .N:2 S:2 | S .N .D .P | .P .D .N S | S:2 R:2 | S:4",
                p2Title: "Mandra–Madhya Bridge Paltas",
                p2Subtitle: "4-swara alankars linking Mandra Pa smoothly into Madhya Pa",
                p2Pattern: ".P .D .N S | .D .N S R | .N S R G | S R G m | m G R S | G R S .N | R S .N .D | S .N .D .P",
                p3Title: "Morning Kharaj Alap",
                p3Subtitle: "Deep resonant invocation anchoring Mandra Pa, Madhya Sa, and Madhya Pa",
                p3Pattern: "S:2 .N .D | .P:2 .D .N | S:2 R G | P:2 m G | R S .N .D | .P .D .N S | R G R S | S:4"
            }),
            createVocalLesson({
                level: 2, order: 2, xpBase: 70,
                title: "Raga Bhupali: Pentatonic Clarity",
                description: "Master your first classical Audava-Audava raga — Bhupali (S R G P D S') — developing clean leaping accuracy on Vadi Ga and Samvadi Dha.",
                skills: ["Raga Bhupali", "Audava Leaps (G–P, D–S')", "Pentatonic Paltas"],
                raga: "Bhupali", thaat: "Kalyan", jati: "Audava-Audava", prahar: "Evening (6 PM – 9 PM)",
                vadi: "G", samvadi: "D", aroha: "S R G P D Ṡ", avaroha: "Ṡ D P G R S", pakad: "G R S Ḍ, S R G, P G, D P G, R S",
                ragaSwaras: [0, 2, 4, 7, 9], backingStyle: "tanpura_teentaal", bpm: 80,
                p1Title: "Bhupali Aroha–Avaroha",
                p1Subtitle: "Pure 5-note Kalyan pentatonic omitting ma and Ni cleanly",
                p1Pattern: "S R G P | D S':2 _ | S' D P G | R S .D S | S R G P | D S' R' S' | D P G R | S:4",
                p2Title: "Bhupali Pentatonic Palta & Pakad",
                p2Subtitle: "3-note Bhupali paltas paired with the iconic Pakad cadence",
                p2Pattern: "S R G R | G P G P | D P D S' | S' D P G | G R S .D | S R G P | G D P G | R S:3",
                p3Title: "Bhupali Sargam Geet (Teentaal)",
                p3Subtitle: "Serene 2-Avartan Bhupali composition reaching Taar Re",
                p3Pattern: "G R S .D | S R G P | G P D P | G R S:2 | G P D S' | R' S' D P | G P D P | G R S:2"
            }),
            createVocalLesson({
                level: 2, order: 3, xpBase: 70,
                title: "Raga Durga: Devotional Pentatonic in Dadra",
                description: "Explore the joyful 6-beat Dadra taal (3+3) through Raga Durga (S R m P D S'), highlighting Vadi ma and signature Dha–ma–Re skips.",
                skills: ["Raga Durga", "Dadra Taal (6 Beats)", "m–R & D–m Leaps"],
                raga: "Durga", thaat: "Bilawal", jati: "Audava-Audava", prahar: "Late Evening",
                vadi: "m", samvadi: "S", aroha: "S R m P D Ṡ", avaroha: "Ṡ D P m R S", pakad: "m P D, m R, Ḍ S",
                ragaSwaras: [0, 2, 5, 7, 9], backingStyle: "tanpura_dadra", bpm: 84,
                p1Title: "Durga Aroha–Avaroha",
                p1Subtitle: "Pure 5-note Bilawal pentatonic omitting Ga and Ni",
                p1Pattern: "S R m | P D S' | S' D P | m R S | .D S R | m P D | P m R | S:3",
                p2Title: "Durga Alankar & Pakad (Dadra)",
                p2Subtitle: "Characteristic Durga skips m–P–D, m–R–.D–S over 3+3 pulse",
                p2Pattern: "m P D | m R .D | S R m | P D P | m P D | S' D P | m R .D | S:3",
                p3Title: "Durga Devotional Sargam Geet",
                p3Subtitle: "Lilting 6-beat Dadra Sargam Geet anchored warmly on Vadi ma",
                p3Pattern: "S R m | P m R | .D S R | m:2 P | m P D | S' D P | D m R | S:3 | m P D | S' D P | m R .D | S:3"
            }),
            createVocalLesson({
                level: 2, order: 4, xpBase: 75,
                title: "Raga Yaman & Tivra Madhyam (Kalyan Thaat)",
                description: "Unlock your first Vikrit swara — luminous Tivra Madhyam (M) — inside the queen of evening ragas, Yaman, entering gracefully from Mandra Ni.",
                skills: ["Tivra Madhyam (M)", "Raga Yaman", "Mandra .N R G Entry", "Kalyan Thaat"],
                raga: "Yaman", thaat: "Kalyan", jati: "Sampurna-Sampurna", prahar: "Evening (6 PM – 9 PM)",
                vadi: "G", samvadi: "N", aroha: "Ṇ R G M D N Ṡ", avaroha: "Ṡ N D P M G R S", pakad: "Ṇ R G R S, Ṇ R G M D N, D P M G R S",
                ragaSwaras: [0, 2, 4, 6, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 82,
                p1Title: "Yaman Aroha–Avaroha",
                p1Subtitle: "Classic Kalyan ascent starting from Mandra Ni with pure Tivra Ma",
                p1Pattern: ".N R G M | D N S':2 | S' N D P | M G R S | .N R G M | P M G R | .N R G R | S:4",
                p2Title: "Yaman Kalyan Palta & Pakad",
                p2Subtitle: "Signature Yaman phrases balancing Vadi Ga, Samvadi Ni, and Tivra Ma",
                p2Pattern: ".N R G R | S:2 .N R | G M D N | D P M G | R G M P | M D N S' | N D P M | G R S:2",
                p3Title: "Level 2 Capstone: Yaman Evening Geet",
                p3Subtitle: "Complete 2-Avartan Teentaal Sthayi & Antara in Raga Yaman",
                p3Pattern: ".N R G M | P:2 M G | R G R S | .N R G:2 | M D N S' | R' S' N D | P M G R | G R S:2"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 3: Komal Swaras — Khamaj, Kafi, Bhairav & Bhairavi
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 3,
        id: "voc_level_3",
        instrument: "vocal",
        title: "Komal Swaras: Khamaj, Kafi & Bhairav",
        subtitle: "Master all four Komal (flat) swaras progressively across four iconic parent Thaats: Khamaj, Kafi, Bhairav, and Bhairavi",
        focusTags: ["Komal ni & ga", "Komal re & dha", "Dual Nishad", "4 Parent Thaats"],
        lessons: [
            createVocalLesson({
                level: 3, order: 1, xpBase: 80,
                title: "Raga Khamaj: Dual Nishad (Shuddha N & Komal n)",
                description: "Hear and sing the expressive interplay of Shuddha Ni rising to Taar Sa against soft Komal ni descending in romantic Raga Khamaj.",
                skills: ["Komal Nishad (n)", "Dual Ni (N Ascent / n Descent)", "Shadav-Sampurna"],
                raga: "Khamaj", thaat: "Khamaj", jati: "Shadav-Sampurna", prahar: "Late Evening",
                vadi: "G", samvadi: "N", aroha: "S G m P D N Ṡ", avaroha: "Ṡ n D P m G R S", pakad: "G m P D n D P, m G R S Ṇ S",
                ragaSwaras: [0, 2, 4, 5, 7, 9, 10, 11], backingStyle: "tanpura_dadra", bpm: 88,
                p1Title: "Khamaj Aroha–Avaroha",
                p1Subtitle: "Ascending with Shuddha Ni (omitting Re) and descending with Komal ni",
                p1Pattern: "S G m | P D N | S':3 | S' n D | P m G | R S .N | S G m | G R S",
                p2Title: "Dual-Ni Contrast & Pakad",
                p2Subtitle: "Direct contrast drills pairing P D N S' against S' n D P",
                p2Pattern: "P D N | S' n D | P m G | m P D | n D P | m G R | S .N S | G:3",
                p3Title: "Khamaj Playful Geet (Dadra)",
                p3Subtitle: "Romantic 6-beat Thumri-flavored Khamaj Sargam Geet",
                p3Pattern: "G m P | D n D | P m G | R S .N | S G m | P D N | S' n D | P m G | m P D | n D P | m G R | S:3"
            }),
            createVocalLesson({
                level: 3, order: 2, xpBase: 80,
                title: "Raga Kafi: Komal Ga & Komal Ni",
                description: "Sing the vibrant Dorian colors of Kafi Thaat — pairing pure 6:5 Komal ga with 9:5 Komal ni over an upbeat Keherwa groove.",
                skills: ["Komal Gandhar (g)", "Kafi Thaat", "Dorian Phrasing"],
                raga: "Kafi", thaat: "Kafi", jati: "Sampurna-Sampurna", prahar: "Night / Spring",
                vadi: "P", samvadi: "S", aroha: "S R g m P D n Ṡ", avaroha: "Ṡ n D P m g R S", pakad: "S R R g, m P, D n D P, m g R S",
                ragaSwaras: [0, 2, 3, 5, 7, 9, 10], backingStyle: "tanpura_keherwa", bpm: 90,
                p1Title: "Kafi Aroha–Avaroha",
                p1Subtitle: "Clean Komal ga and Komal ni intonation across the full octave",
                p1Pattern: "S R g m | P D n S' | S' n D P | m g R S | .n S R g | m P D n | D P m g | R:2 S:2",
                p2Title: "Kafi 4-Note Palta & Pakad",
                p2Subtitle: "Classic rhythmic Kafi motifs resting firmly on Vadi Pa",
                p2Pattern: "S R R g | m P:3 | D n D P | m g R S | R g m P | g m P D | m P D n | D P m g",
                p3Title: "Kafi Hori Sargam Geet (Keherwa)",
                p3Subtitle: "Festive 8-beat Kafi composition celebrating R–g–m–P bounce",
                p3Pattern: "S R g m | P:2 m P | D n D P | m g R S | m P D n | S' R' S' n | D P m g | R:2 S:2"
            }),
            createVocalLesson({
                level: 3, order: 3, xpBase: 85,
                title: "Raga Bhairav: Komal Re & Komal Dha",
                description: "Step into solemn dawn majesty with Bhairav Thaat's Komal re and Komal dha, navigating dramatic augmented seconds with gentle Andolan.",
                skills: ["Komal re (r) & dha (d)", "Augmented 2nd (r→G, d→N)", "Early Andolan"],
                raga: "Bhairav", thaat: "Bhairav", jati: "Sampurna-Sampurna", prahar: "Dawn (6 AM – 9 AM)",
                vadi: "d", samvadi: "r", aroha: "S r G m P d N Ṡ", avaroha: "Ṡ N d P m G r S", pakad: "G m P d — P, m G r — S",
                ragaSwaras: [0, 1, 4, 5, 7, 8, 11], backingStyle: "tanpura_teentaal", bpm: 74,
                p1Title: "Bhairav Aroha–Avaroha",
                p1Subtitle: "Stately dawn scale balancing Komal r/d with bright Shuddha G/N",
                p1Pattern: "S r G m | P d N S' | S' N d P | m G r S | .d .N S r | G m P d | P m G r | S:4",
                p2Title: "Bhairav Pakad & Dawn Cadences",
                p2Subtitle: "Warm oscillating Andolan emphasis on Vadi Komal dha and Samvadi re",
                p2Pattern: "G m P d~ | d~:2 P m | G m r~ S | .d .N S:2 | G m d~ P | m P G m | G r~ G r~ | S:4",
                p3Title: "Bhairav Dawn Bandish Study",
                p3Subtitle: "Majestic 2-Avartan Teentaal composition centered on G m d P and m G r S",
                p3Pattern: "r~ G m d~ | d~ P m:2 | m P d P | m G r~ S | m P d N | S' r' S' N | d P m G | r~:2 S:2"
            }),
            createVocalLesson({
                level: 3, order: 4, xpBase: 85,
                title: "Raga Bhairavi: All Four Komal Swaras",
                description: "Unite all four Komal swaras (re, ga, dha, ni) into one deeply devotional raga — Bhairavi, the timeless closing jewel of Hindustani recitals.",
                skills: ["All 4 Komal Swaras (r, g, d, n)", "Bhairavi Thaat", "Devotional Phrasing"],
                raga: "Bhairavi", thaat: "Bhairavi", jati: "Sampurna-Sampurna", prahar: "Morning / Concert Finale",
                vadi: "m", samvadi: "S", aroha: "S r g m P d n Ṡ", avaroha: "Ṡ n d P m g r S", pakad: "ḍ ṇ S g m d P, g m r S",
                ragaSwaras: [0, 1, 3, 5, 7, 8, 10], backingStyle: "tanpura_teentaal", bpm: 82,
                p1Title: "Bhairavi Aroha–Avaroha",
                p1Subtitle: "Seamless 4-komal Phrygian ascent and descent across Madhya octave",
                p1Pattern: "S r g m | P d n S' | S' n d P | m g r S | .P .d .n S | r g m P | m g r S | S:4",
                p2Title: "4-Komal Palta & Bhairavi Pakad",
                p2Subtitle: "Soulful 4-komal combinations resting cleanly on Vadi ma",
                p2Pattern: ".d .n S g | m:2 d P | m g m r | S:2 r g | m P d n | d P m g | m g r S | S:4",
                p3Title: "Level 3 Capstone: Bhairavi Devotional Geet",
                p3Subtitle: "Lyrical 2-Avartan Teentaal finale uniting Mandra .d .n S and Taar g'",
                p3Pattern: "S g m P | d P m g | m g r S | .d .n S:2 | g m d n | S' r' g' r' | S' n d P | m g r S"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 4: Asymmetric Taals (Jhaptaal & Rupak) & Vakra Ragas
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 4,
        id: "voc_level_4",
        instrument: "vocal",
        title: "Asymmetric Taals & Vakra Ragas",
        subtitle: "Conquer 10-beat Jhaptaal and Khali-starting 7-beat Rupak through Audava-Sampurna ragas Bhimpalasi, Desh, Asavari, and Dual-Ma Kedar",
        focusTags: ["Jhaptaal (10)", "Rupak (7 · Khali)", "Bhimpalasi & Desh", "Kedar Dual-Ma"],
        lessons: [
            createVocalLesson({
                level: 4, order: 1, xpBase: 90,
                title: "Raga Bhimpalasi & Jhaptaal (10 Beats)",
                description: "Feel the graceful 2+3+2+3 sway of 10-beat Jhaptaal while mastering Bhimpalasi's strict Audava ascent (omitting Re & Dha) and full Sampurna descent.",
                skills: ["Jhaptaal (2+3+2+3)", "Raga Bhimpalasi", "Audava-Sampurna Discipline"],
                raga: "Bhimpalasi", thaat: "Kafi", jati: "Audava-Sampurna", prahar: "Afternoon (12 PM – 3 PM)",
                vadi: "m", samvadi: "S", aroha: "ṇ S g m P n Ṡ", avaroha: "Ṡ n D P m g R S", pakad: "ṇ S g m, P m g, m g R S",
                ragaSwaras: [0, 2, 3, 5, 7, 9, 10], backingStyle: "tanpura_jhaptaal", bpm: 82,
                p1Title: "Bhimpalasi Aroha–Avaroha",
                p1Subtitle: "Omitting Re and Dha in ascent, restoring both warmly in descent",
                p1Pattern: ".n S g m P | n S' S' n D | P m g R S | .n S g m:2 | g m P n S' | n D P m g | m g R S:2 | S:5",
                p2Title: "Jhaptaal Pakad & Asymmetric Paltas",
                p2Subtitle: "Classic Bhimpalasi catch-phrases aligned to 2+3+2+3 Jhaptaal",
                p2Pattern: ".n S g m P | m g m g R | S:2 .n S g | m P n D P | m P n S' n | D P m g R | S .n S g m | g R S:3",
                p3Title: "Bhimpalasi Afternoon Bandish (Jhaptaal)",
                p3Subtitle: "Lyrical 4-Avartan 10-beat composition peaking on Taar ga",
                p3Pattern: "P n S' n D | P m g m:2 | .n S g m P | m g R S:2 | g m P n S' | g' R' S' n D | P m g m P | m g R S:2"
            }),
            createVocalLesson({
                level: 4, order: 2, xpBase: 95,
                title: "Raga Desh & Rupak Taal (7 Beats, Khali Start)",
                description: "Master India's only major taal starting on an unstressed Khali wave — 7-beat Rupak (3+2+2) — through festive monsoon Raga Desh.",
                skills: ["Rupak Taal (3+2+2 · Khali on 1)", "Raga Desh", "Dual Ni & Monsoon Phrasing"],
                raga: "Desh", thaat: "Khamaj", jati: "Audava-Sampurna", prahar: "Late Evening / Monsoon",
                vadi: "R", samvadi: "P", aroha: "Ṇ S R m P N Ṡ", avaroha: "Ṡ n D P m G R G Ṇ S", pakad: "R m P N Ṡ, n D P, m G R G Ṇ S",
                ragaSwaras: [0, 2, 4, 5, 7, 9, 10, 11], backingStyle: "tanpura_rupak", bpm: 88,
                p1Title: "Desh Aroha–Avaroha (Rupak)",
                p1Subtitle: "Ascending N. S R m P N S' and cascading S' n D P m G R S in 7 beats",
                p1Pattern: ".N S R m P N S' | S' n D P m G R | G .N S:2 R m P | N S' n D P m G | R G .N S:4",
                p2Title: "Desh Rupak Pakad & Monsoon Turns",
                p2Subtitle: "Joyful R–m–P leaps and n–D–P–m–G–R turns aligned to 3+2+2",
                p2Pattern: "R m P N S' n D | P m G R G .N S | .P .N S R m P m | G R G .N S:3 | R m P n D P m | G R .N S:4",
                p3Title: "Desh Monsoon Geet (Rupak)",
                p3Subtitle: "Festive 8-Avartan 7-beat composition showcasing Desh's sparkling Antara",
                p3Pattern: "R m P m G R S | .N S R m P:3 | R m P N S' n D | P m G R G .N S | m P N S' R' S' n | D P m G R m P | n D P m G R .N | S:7"
            }),
            createVocalLesson({
                level: 4, order: 3, xpBase: 95,
                title: "Raga Asavari: Aeolian Pathos",
                description: "Explore the poignant Asavari Thaat (Komal ga, dha, ni) in 10-beat Jhaptaal, omitting ga and ni in ascent before unveiling them in descent.",
                skills: ["Asavari Thaat (g, d, n)", "Raga Asavari", "Audava-Sampurna in Jhaptaal"],
                raga: "Asavari", thaat: "Asavari", jati: "Audava-Sampurna", prahar: "Late Morning (9 AM – 12 PM)",
                vadi: "d", samvadi: "g", aroha: "S R m P d Ṡ", avaroha: "Ṡ n d P m g R S", pakad: "R m P d P, m P g R S",
                ragaSwaras: [0, 2, 3, 5, 7, 8, 10], backingStyle: "tanpura_jhaptaal", bpm: 80,
                p1Title: "Asavari Aroha–Avaroha",
                p1Subtitle: "Clean Audava ascent S R m P d S' into sorrowful Sampurna descent",
                p1Pattern: "S R m P d | S':2 S' n d | P m g R S | .P .d .n S R | m P d S' n | d P m g R | S:5",
                p2Title: "Asavari Pakad & Komal-d Focus",
                p2Subtitle: "Expressive pauses on Vadi Komal dha and Samvadi Komal ga",
                p2Pattern: "R m P d P | m P g R S | S R m P d | n d P m P | d S' n d P | m g R S:2",
                p3Title: "Asavari Morning Bandish (Jhaptaal)",
                p3Subtitle: "Poignant 4-Avartan Jhaptaal composition bridging Mandra .d to Taar R'",
                p3Pattern: "R m P d P | m g R S:2 | S R m P d | P m g R S | m P d S' R' | S' n d P m | P d P m g | R S:4"
            }),
            createVocalLesson({
                level: 4, order: 4, xpBase: 100,
                title: "Raga Kedar: Dual Madhyam & Vakra Chalan",
                description: "Master your first Dual-Madhyam raga — blending grounded Shuddha ma (S–m leap!) with ornamental Tivra Ma inside Kedar's curved Vakra phrases.",
                skills: ["Dual Madhyam (m & M)", "Vakra (Curved) Phrasing", "S–m Fourth Leap"],
                raga: "Kedar", thaat: "Kalyan", jati: "Audava-Sampurna Vakra", prahar: "Evening (6 PM – 9 PM)",
                vadi: "m", samvadi: "S", aroha: "S m, m P, D P, N D Ṡ", avaroha: "Ṡ N D P, M P D P m, G m R S", pakad: "S m, m P, M P D P m, R S",
                ragaSwaras: [0, 2, 4, 5, 6, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 88,
                p1Title: "Kedar Vakra Aroha–Avaroha",
                p1Subtitle: "Direct S–m leap followed by curved M P D P m descent",
                p1Pattern: "S m m P | D P N D | S':2 S' N | D P M P | D P m:2 | G m R S | S m P m | R S:3",
                p2Title: "Kedar Dual-Ma Pakad & Phrases",
                p2Subtitle: "Juxtaposing Shuddha ma and ornamental Tivra Ma cleanly",
                p2Pattern: "S m:2 P | M P D P | m:2 R S | .P .D S m | m P D P | M P D P | m G m R | S:4",
                p3Title: "Level 4 Capstone: Kedar Evening Bandish",
                p3Subtitle: "Graceful 2-Avartan Teentaal Vakra Bandish",
                p3Pattern: "S m m P | M P D P | m:2 G m | R S .D S | m P D S' | R' S' N D | P M P D | P m R S"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 5: Ektaal (12 Beats), Ma-Tanpura, Meend & Dugun Agility
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 5,
        id: "voc_level_5",
        instrument: "vocal",
        title: "Ektaal, Ma-Tanpura & Dugun Agility",
        subtitle: "Sing over 12-beat Ektaal and Ma-tuned Tanpura in Bihag, Bageshri & Malkauns, introduce Kan & Meend, and accelerate into 2× Dugun paltas",
        focusTags: ["Ektaal (12)", "Ma-Tanpura", "Bihag · Bageshri · Malkauns", "Dugun 2×"],
        lessons: [
            createVocalLesson({
                level: 5, order: 1, xpBase: 105,
                title: "Raga Bihag: Night-Romance & Kan-Swara",
                description: "Glide through Bihag's soaring Shuddha ma ascent and jewel-like Tivra Ma descent (P M G m G R S) adorned with delicate Kan grace touches.",
                skills: ["Raga Bihag", "Dual-Ma Contrast", "Kan-Swara Grace"],
                raga: "Bihag", thaat: "Bilawal", jati: "Audava-Sampurna", prahar: "Night (9 PM – 12 AM)",
                vadi: "G", samvadi: "N", aroha: "Ṇ S G m P N Ṡ", avaroha: "Ṡ N D P M G m G R S", pakad: "Ṇ S G m P, G m P N Ṡ, N D P M G m G R S",
                ragaSwaras: [0, 2, 4, 5, 6, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 88,
                p1Title: "Bihag Aroha–Avaroha",
                p1Subtitle: "Omitting Re and Dha in ascent; unveiling ornamental Tivra Ma in descent",
                p1Pattern: ".N S G m | P N S':2 | S' N D P | M G m G | R S .N S | G m P N | D P M G | m G R S",
                p2Title: "Bihag Kan-Swara & Pakad",
                p2Subtitle: "Characteristic Bihag turns with subtle grace-note lifts",
                p2Pattern: ".N S G@kan m | P:2 G m | P N S':2 | N D P M@kan | G m G R | S .P .N S | G m P M | G m G R",
                p3Title: "Bihag Romantic Bandish (Teentaal)",
                p3Subtitle: "Expressive nocturnal Bandish climbing gracefully to Taar Ga",
                p3Pattern: ".N S G m | P:2 M G | m G R S | .N S G:2 | m P N S' | G' R' S' N | D P M G | m G R S"
            }),
            createVocalLesson({
                level: 5, order: 2, xpBase: 110,
                title: "Raga Bageshri: Ma-Tanpura, Meend & Ektaal",
                description: "Unlock 12-beat Ektaal and a Ma-tuned Tanpura drone as you practice Bageshri's deeply expressive D→m and m→g→S Meend glides.",
                skills: ["Ektaal (12 Beats)", "Ma-Tuned Tanpura", "Meend Pitch Glides", "Raga Bageshri"],
                raga: "Bageshri", thaat: "Kafi", jati: "Audava-Sampurna", prahar: "Midnight (9 PM – 12 AM)",
                vadi: "m", samvadi: "S", aroha: "ṇ S g m D n Ṡ", avaroha: "Ṡ n D m P D g m R S", pakad: "Ḍ ṇ S m, m D n D m, m P D g, m R S",
                ragaSwaras: [0, 2, 3, 5, 7, 9, 10], backingStyle: "tanpura_ektaal", bpm: 78, tanpuraTuning: "Ma",
                p1Title: "Bageshri Aroha–Avaroha (Ektaal)",
                p1Subtitle: "Ascending without Re & Pa; descending through Vakra m P D g m R S",
                p1Pattern: ".n S g m D n | S':2 S' n D m@meend | P D g m R S | .m .D .n S g m | D n S' n D m@meend | g@meend R S:4",
                p2Title: "Bageshri Meend & Pakad",
                p2Subtitle: "Liquid pitch glides linking Dha→ma and ma→ga→Sa over Ma-Tanpura",
                p2Pattern: ".D .n S m:2 g | m D n D m@meend:2 | m P D g@meend m R | S:2 .D .n S g | m D n S' n D | m@meend g@meend R S:3",
                p3Title: "Bageshri Nocturnal Bandish (Ektaal)",
                p3Subtitle: "Soulful 4-Avartan 12-beat Ektaal Khayal Bandish",
                p3Pattern: ".D .n S g m:2 | D n D m@meend:3 | m P D g@meend m g | R S .n S:3 | g m D n S' g' | R' S' n D m@meend:2 | P D g m@meend R S | S:6"
            }),
            createVocalLesson({
                level: 5, order: 3, xpBase: 110,
                title: "Raga Malkauns: Midnight Pentatonic Gravity",
                description: "Sing completely without Pancham (Pa) over a deep Ma-Tanpura drone in majestic midnight Raga Malkauns, mastering wide haunting Meends.",
                skills: ["Pa-less Intonation", "Raga Malkauns", "Deep Mandra–Taar Meends"],
                raga: "Malkauns", thaat: "Bhairavi", jati: "Audava-Audava", prahar: "Late Night (12 AM – 3 AM)",
                vadi: "m", samvadi: "S", aroha: "ḍ ṇ S g m d n Ṡ", avaroha: "Ṡ n d m g S", pakad: "g m d m, g m g S, ṃ ḍ ṇ S g m",
                ragaSwaras: [0, 3, 5, 8, 10], backingStyle: "tanpura_ektaal", bpm: 76, tanpuraTuning: "Ma",
                p1Title: "Malkauns Aroha–Avaroha",
                p1Subtitle: "5-note midnight pentatonic (S g m d n) omitting Re and Pa",
                p1Pattern: ".d .n S g m d | n S':2 S' n d | m g@meend S:4 | .m .d .n S g m | d n S' g' S' n | d m@meend g@meend S:3",
                p2Title: "Malkauns Pakad & Deep Glides",
                p2Subtitle: "Resonant Mandra .m .d .n S phrases and solemn m→g→S glides",
                p2Pattern: "g m d m:2 g | m g@meend S .n .d .n | S g m d n d | m@meend g m g@meend S:2 | .m .d .n S g m | d m@meend g@meend S:3",
                p3Title: "Malkauns Midnight Bandish (Ektaal)",
                p3Subtitle: "Majestic 4-Avartan 12-beat Bandish spanning Mandra .m to Taar g'",
                p3Pattern: "m g@meend S .d .n S | g m d m@meend g m | g:2 S .n .d .n | S g m:2 g S | g m d n S' S' | g' S' n d m@meend:2 | d n S' n d m | g m g@meend S:3"
            }),
            createVocalLesson({
                level: 5, order: 4, xpBase: 115,
                title: "Dugun Layakari & Speed Alankar Clinic",
                description: "Double your vocal velocity cleanly from Thah (1× quarter notes) to Dugun (2× eighth notes) through crisp 5-note Kalyan zigzag paltas.",
                skills: ["Thah → Dugun (2×) Layakari", "5-Note Zigzag Paltas", "Breath Economy"],
                raga: "Yaman / Bhupali", thaat: "Kalyan", jati: "Velocity Study", prahar: "Evening / Riyaz",
                vadi: "G", samvadi: "N", aroha: "Ṇ R G M P D N Ṡ", avaroha: "Ṡ N D P M G R S", pakad: "S R G M P, R G M P D, G M P D N, M P D N Ṡ",
                ragaSwaras: [0, 2, 4, 6, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 96,
                p1Title: "Thah-to-Dugun Scalar Bridge",
                p1Subtitle: "Quarter-note Bhupali & Yaman phrases doubled cleanly to crisp 8th notes",
                p1Pattern: "S R G P | D S' D P | S:0.5 R:0.5 G:0.5 P:0.5 D:0.5 S':0.5 D:0.5 P:0.5 | G:0.5 R:0.5 S:0.5 .D:0.5 S:2 | .N R G M | P D N S' | .N:0.5 R:0.5 G:0.5 M:0.5 P:0.5 D:0.5 N:0.5 S':0.5 | S':0.5 N:0.5 D:0.5 P:0.5 M:0.5 G:0.5 R:0.5 S:0.5",
                p2Title: "5-Note Zigzag Dugun Paltas",
                p2Subtitle: "Agile 8th-note scalar groups building Taan-ready vocal dexterity",
                p2Pattern: "S:0.5 R:0.5 G:0.5 M:0.5 P:0.5 R:0.5 G:0.5 M:0.5 | P:0.5 D:0.5 G:0.5 M:0.5 P:0.5 D:0.5 N:0.5 M:0.5 | P:0.5 D:0.5 N:0.5 S':0.5 R':0.5 S':0.5 N:0.5 D:0.5 | P:0.5 M:0.5 G:0.5 R:0.5 S:2 | S':0.5 N:0.5 D:0.5 P:0.5 M:0.5 N:0.5 D:0.5 P:0.5 | M:0.5 G:0.5 D:0.5 P:0.5 M:0.5 G:0.5 R:0.5 P:0.5 | M:0.5 G:0.5 R:0.5 S:0.5 .N:0.5 R:0.5 G:0.5 R:0.5 | S:4",
                p3Title: "Level 5 Capstone: Yaman Dugun Showcase",
                p3Subtitle: "Full-range .N..G' Yaman composition blending poised Sthayi with brisk Dugun runs",
                p3Pattern: ".N R G M | D N S':2 | S' N D P | M G R S | .N:0.5 R:0.5 G:0.5 M:0.5 P:0.5 D:0.5 N:0.5 S':0.5 | R':0.5 G':0.5 R':0.5 S':0.5 N:0.5 D:0.5 P:0.5 M:0.5 | G:0.5 M:0.5 P:0.5 D:0.5 N:0.5 D:0.5 P:0.5 M:0.5 | G:0.5 R:0.5 .N:0.5 R:0.5 S:2"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 6: Sandhiprakash Thaats (Poorvi, Marwa, Todi) & Murki
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 6,
        id: "voc_level_6",
        instrument: "vocal",
        title: "Sandhiprakash Thaats & Murki Ornament",
        subtitle: "Complete all 10 Bhatkhande Thaats through Hansadhwani Murkis and the poignant twilight Thaats Poorvi, Marwa (Ni-Tanpura), and Todi",
        focusTags: ["All 10 Thaats", "Murki Turns", "Ni-Tanpura", "Puriya Dhanashree · Todi"],
        lessons: [
            createVocalLesson({
                level: 6, order: 1, xpBase: 120,
                title: "Raga Hansadhwani: Sparkling Pentatonic & Murki",
                description: "Celebrate bright Carnatic-origin Hansadhwani (S R G P N S') with crisp wide intervals and delicate 3-swara Murki ornaments.",
                skills: ["Raga Hansadhwani", "Murki 3-Note Turns", "Brisk Pentatonic Agility"],
                raga: "Hansadhwani", thaat: "Bilawal", jati: "Audava-Audava", prahar: "Evening",
                vadi: "R", samvadi: "P", aroha: "S R G P N Ṡ", avaroha: "Ṡ N P G R S", pakad: "G R S Ṇ, S R G P, N P G R S",
                ragaSwaras: [0, 2, 4, 7, 11], backingStyle: "tanpura_teentaal", bpm: 104,
                p1Title: "Hansadhwani Aroha–Avaroha",
                p1Subtitle: "Radiant Bilawal pentatonic omitting ma and Dha cleanly",
                p1Pattern: ".N S R G | P N S':2 | S' N P G | R S .N S | .P .N S R | G P N S' | R' G' R' S' | N P G R",
                p2Title: "Hansadhwani Murki & Pakad",
                p2Subtitle: "Sparkling quick 3-note Murki ornaments (G P G, N S' N, R G R)",
                p2Pattern: "G R S .N | S R G P | G:0.5@murki P:0.5@murki G:0.5@murki R:0.5 S:2 | N:0.5@murki S':0.5@murki N:0.5@murki P:0.5 G:2 | P N S' R' | G' R' S' N | P G R:0.5@murki G:0.5@murki R:0.5@murki S:0.5 | S:4",
                p3Title: "Hansadhwani Drut Bandish (Teentaal)",
                p3Subtitle: "Joyful brisk Bandish ascending brightly to Taar Ga",
                p3Pattern: "G P N S' | N P G R | S .N S R | G P:2 G | P N S' R' | G' R' S' N | P:0.5@murki N:0.5@murki P:0.5@murki G:0.5 R:0.5 G:0.5 R:0.5 S:0.5 | .N S R:2"
            }),
            createVocalLesson({
                level: 6, order: 2, xpBase: 125,
                title: "Raga Puriya Dhanashree: Poorvi Thaat Dusk",
                description: "Enter the Sandhiprakash (twilight) realm of Poorvi Thaat — combining Komal re, Tivra Ma, and Komal dha with luminous Shuddha Ga.",
                skills: ["Poorvi Thaat (r, G, M, d)", "Raga Puriya Dhanashree", "M→r→G Twilight Turn"],
                raga: "Puriya Dhanashree", thaat: "Poorvi", jati: "Sampurna-Sampurna", prahar: "Sunset (4 PM – 7 PM)",
                vadi: "P", samvadi: "S", aroha: "Ṇ r G M P, M d N Ṡ", avaroha: "Ṡ N d P, M G, M r G, r S", pakad: "Ṇ r G M P, d P M G, M r G r S",
                ragaSwaras: [0, 1, 4, 6, 7, 8, 11], backingStyle: "tanpura_ektaal", bpm: 78,
                p1Title: "Puriya Dhanashree Aroha–Avaroha",
                p1Subtitle: "Poorvi Thaat twilight scale featuring Shuddha Ga with Komal r, d & Tivra M",
                p1Pattern: ".N r G M P d | N S':2 S' N d | P M G M r G | r S:5 | .P .d .N r G M | P d N S' r' S' | N d P M G r | S:6",
                p2Title: "Dusk Pakad & Twilight Turns",
                p2Subtitle: "Poignant Vakra descent M G, M r G, r S pivoting on Vadi Pa",
                p2Pattern: ".N r G M P:2 | M d P M G:2 | M r G r S:2 | .N r G M d P | M G M r G r | S:6",
                p3Title: "Puriya Dhanashree Sunset Bandish (Ektaal)",
                p3Subtitle: "Deeply emotional 12-beat sunset composition",
                p3Pattern: ".N r G M P:2 | d P M G M r | G r S .N r G | M:2 P:4 | M d N S' r' G' | r' S' N d P M | G M r G r S | S:6"
            }),
            createVocalLesson({
                level: 6, order: 3, xpBase: 125,
                title: "Raga Marwa: Pa-less Tension & Ni-Tanpura",
                description: "Experience Marwa Thaat's haunting Pa-less suspension over a Ni-tuned Tanpura, lingering expressively on Vadi Komal re and Samvadi Shuddha Dha.",
                skills: ["Marwa Thaat (r, M, D, no Pa)", "Ni-Tuned Tanpura", "Suspended Cadence"],
                raga: "Marwa", thaat: "Marwa", jati: "Shadav-Shadav", prahar: "Sunset (4 PM – 7 PM)",
                vadi: "r", samvadi: "D", aroha: "Ḍ Ṇ r G M D N Ṡ", avaroha: "Ṡ N D M G r, Ḍ Ṇ r S", pakad: "Ḍ Ṇ r G M D, M G r, Ṇ Ḍ S",
                ragaSwaras: [0, 1, 4, 6, 9, 11], backingStyle: "tanpura_jhaptaal", bpm: 74, tanpuraTuning: "Ni",
                p1Title: "Marwa Aroha–Avaroha (Jhaptaal)",
                p1Subtitle: "Omitting Pa completely while accentuating Komal re and Shuddha Dha",
                p1Pattern: ".D .N r G M | D N S':3 | S' N D M G | r:2 .N .D S | .D .N r G M | D M G r:2 | .D .N r S:2",
                p2Title: "Marwa r–D Axis & Pakad",
                p2Subtitle: "Building poised sunset tension between Vadi re and Samvadi Dha",
                p2Pattern: ".D .N r:3 | G M D:3 | M G r:2 .N | .D S:4 | G M D N D | M G r:2 S",
                p3Title: "Marwa Twilight Bandish (Jhaptaal)",
                p3Subtitle: "Meditative 10-beat Sandhiprakash study resolving gently to re and Sa",
                p3Pattern: ".D .N r G M | D:2 M G r | G M D N S' | r' S' N D M | G M D M G | r:2 .N .D r | .N .D S:3"
            }),
            createVocalLesson({
                level: 6, order: 4, xpBase: 130,
                title: "Raga Miyan Ki Todi: All 10 Thaats Complete",
                description: "Complete your command of all 10 Bhatkhande Thaats with sublime Miyan Ki Todi (r, g, M, d) in 7-beat Rupak taal.",
                skills: ["Todi Thaat (r, g, M, d)", "All 10 Thaats Mastered", "Weeping r→g→r→S Meend"],
                raga: "Miyan Ki Todi", thaat: "Todi", jati: "Sampurna-Sampurna", prahar: "Late Morning (9 AM – 12 PM)",
                vadi: "d", samvadi: "g", aroha: "S r g M d N Ṡ", avaroha: "Ṡ N d P M g r S", pakad: "ḍ Ṇ S r g, r g M d P, M g r g r S",
                ragaSwaras: [0, 1, 3, 6, 7, 8, 11], backingStyle: "tanpura_rupak", bpm: 78,
                p1Title: "Todi Aroha–Avaroha (Rupak)",
                p1Subtitle: "Skipping Pa in ascent; singing all four Todi Vikrit swaras cleanly",
                p1Pattern: "S r g M d N S' | S' N d P M g r | g@meend r S:5 | .d .N S r g M d | N S' N d P M g | r g@meend r S:4",
                p2Title: "Todi Pakad & Meend Study",
                p2Subtitle: "Signature intense intervals g→M→d and tender r→g→r→S glides",
                p2Pattern: ".d .N S r g:3 | r g M d P:3 | M g@meend r g r S:2 | r g M d N d P | M g@meend r g r S:2",
                p3Title: "Level 6 Capstone: Miyan Ki Todi Bandish",
                p3Subtitle: "Poignant 7-beat Rupak masterpiece celebrating all 10 Thaats",
                p3Pattern: ".d .N S r g M d | P M g@meend r g r S | S r g M d N S' | r' g' r' S' N d P | M d P M g@meend r g | r S:6"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 7: Darbari Andolan, Taar Saptak Command & Gamak
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 7,
        id: "voc_level_7",
        instrument: "vocal",
        title: "Darbari Andolan, Gamak & Taar Command",
        subtitle: "Expand your voice across the full 2+ octave span (.m..P'), command heavy Darbari Andolan, build Gamak drive, and glide through Miyan Malhar",
        focusTags: ["Darbari Andolan", "Taar Saptak Ṗ", "Gamak Impulse", "Miyan Malhar"],
        lessons: [
            createVocalLesson({
                level: 7, order: 1, xpBase: 135,
                title: "Raga Darbari Kanada: Heavy Andolan & Majesty",
                description: "Step into Miyan Tansen's royal midnight court raga — cultivating deep Mandra gravity and heavy slow Andolan oscillations on Komal ga and dha.",
                skills: ["Heavy Andolan (g~, d~)", "Kanada-Ang Descent (g~ m R S)", "Mandra Kharaj Depth"],
                raga: "Darbari Kanada", thaat: "Asavari", jati: "Sampurna-Vakra", prahar: "Midnight (12 AM – 3 AM)",
                vadi: "R", samvadi: "P", aroha: "Ṇ S R g m P d n Ṡ", avaroha: "Ṡ d n P, m P g, m R S", pakad: "m P d~ n P, m P g~ m R S",
                ragaSwaras: [0, 2, 3, 5, 7, 8, 10], backingStyle: "tanpura_ektaal", bpm: 66,
                p1Title: "Darbari Mandra–Madhya Chalan",
                p1Subtitle: "Regal Mandra descent (.P .d .n S) and Vakra Kanada-ang cadence",
                p1Pattern: ".P .d~ .n S R g~ | R S:5 | m P d~ n S':2 | S' d~ n P:3 | m P g~ m R S | S:6",
                p2Title: "Darbari Andolan & Kanada Pakad",
                p2Subtitle: "Sustained weighted oscillations on Ati-Komal ga and dha",
                p2Pattern: "R g~:2 m R S | .n S R g~:2 R | m P d~:2 n P | m P g~:2 m R | S .n .d~ .n S R | S:6",
                p3Title: "Darbari Midnight Court Bandish (Ektaal)",
                p3Subtitle: "Stately 12-beat court Khayal anchored on Vadi Re and Samvadi Pa",
                p3Pattern: "S R g~ m R S | .P .d~ .n S R:2 | m P d~ n P m | P g~ m R S:2 | m P d~ n S' R' | S' d~ n P m P | g~ m R S .n S | R:2 S:4"
            }),
            createVocalLesson({
                level: 7, order: 2, xpBase: 135,
                title: "Taar Saptak Extension (Ṡ to Ṗ) & High Breath",
                description: "Unlock fearless, strain-free upper-register singing climbing through Taar Re, Ga, Ma, and Pa (offset +19) with buoyant breath support.",
                skills: ["Taar Saptak (Ṡ..Ṗ)", "Head-Mix Resonance", "Antara Climax Control"],
                raga: "Yaman / Bhupali (Taar)", thaat: "Kalyan", jati: "Taar Extension", prahar: "Evening",
                vadi: "G", samvadi: "D", aroha: "S R G M P D N Ṡ Ṙ Ġ Ṁ Ṗ", avaroha: "Ṗ Ṁ Ġ Ṙ Ṡ N D P M G R S", pakad: "P D N Ṡ Ṙ Ġ Ṁ Ṗ, Ṗ Ṁ Ġ Ṙ Ṡ",
                ragaSwaras: [0, 2, 4, 6, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 92,
                p1Title: "Taar Saptak Stepwise Climbs",
                p1Subtitle: "Balanced ascent and descent reaching Taar Pa (+19) cleanly",
                p1Pattern: "P D N S' | R' G' M' P' | P' M' G' R' | S' N D P | G P D S' | R' G' P' G' | R' S' D P | G R S:2",
                p2Title: "Antara Peak Pentatonic Paltas",
                p2Subtitle: "Open-vowel Bhupali climbs reinforcing buoyant high-register resonance",
                p2Pattern: "P D S' R' | G' R' S' D | D S' R' G' | P' G' R' S' | S' R' G' P' | G' R' S' D | P G R S | S:4",
                p3Title: "Soaring Kalyan Antara Etude",
                p3Subtitle: "Full 2-Avartan Teentaal showcase cresting cleanly on Taar Ga & Pa",
                p3Pattern: "M D N S' | R':2 S' N | D N S' R' | G' M' P':2 | P' M' G' R' | S' N D P | M G R G | R S:3"
            }),
            createVocalLesson({
                level: 7, order: 3, xpBase: 140,
                title: "Gamak Technique & Diaphragmatic Drive",
                description: "Develop authentic Hindustani Gamak — forceful lower-neighbor pitch shakes propelled cleanly from the diaphragm across Raga Malkauns.",
                skills: ["Gamak Impulse", "Diaphragmatic Articulation", "Power Agility"],
                raga: "Malkauns (Gamak)", thaat: "Bhairavi", jati: "Audava-Audava", prahar: "Late Night",
                vadi: "m", samvadi: "S", aroha: "ṇ S g m d n Ṡ", avaroha: "Ṡ n d m g S", pakad: "ṇ S g m d n Ṡ (Gamak)",
                ragaSwaras: [0, 3, 5, 8, 10], backingStyle: "tanpura_teentaal", bpm: 96, tanpuraTuning: "Ma",
                p1Title: "Gamak Impulse Foundations",
                p1Subtitle: "Rhythmic lower-neighbor Gamak oscillations across Malkauns swaras",
                p1Pattern: ".n:0.5 S:0.5@gamak .n:0.5 S:0.5@gamak S:0.5 g:0.5@gamak S:0.5 g:0.5@gamak | g:0.5 m:0.5@gamak g:0.5 m:0.5@gamak m:0.5 d:0.5@gamak m:0.5 d:0.5@gamak | d:0.5 n:0.5@gamak d:0.5 n:0.5@gamak n:0.5 S':0.5@gamak n:0.5 S':0.5@gamak | S':2 n d | m:2 g:2 | S:4",
                p2Title: "Malkauns Gamak Alankars",
                p2Subtitle: "Connected driving Gamak sweeps across Mandra .m to Taar m'",
                p2Pattern: ".m:0.5 .d:0.5@gamak .n:0.5 S:0.5@gamak g:0.5 m:0.5@gamak d:0.5 n:0.5@gamak | S':0.5 g':0.5@gamak m':0.5 g':0.5@gamak S':0.5 n:0.5@gamak d:0.5 m:0.5@gamak | g:0.5 m:0.5@gamak d:0.5 m:0.5@gamak g:0.5 S:0.5@gamak .n:0.5 S:0.5@gamak | g:2 m:2 | d:0.5 n:0.5@gamak S':0.5 n:0.5@gamak d:0.5 m:0.5@gamak g:0.5 S:0.5@gamak | S:4",
                p3Title: "Malkauns Gamak-Ang Bandish (Teentaal)",
                p3Subtitle: "Vigorous Teentaal Bandish culminating in a Gamak Taan cadence onto Sam",
                p3Pattern: "g m d m | g m g S | .d .n S g | m:2 g S | g m d n | S' g' S' n | d:0.5@gamak n:0.5@gamak d:0.5@gamak m:0.5@gamak g:0.5@gamak m:0.5@gamak g:0.5@gamak S:0.5@gamak | S:4"
            }),
            createVocalLesson({
                level: 7, order: 4, xpBase: 145,
                title: "Raga Miyan Malhar: Monsoon Slides & Dual-Ni",
                description: "Summon the dramatic grandeur of the monsoon with Miyan Malhar's thunderbolt m–R–P leap, rolling g–m–R–S gamaks, and adjacent n–D–N–S' slide.",
                skills: ["Raga Miyan Malhar", "Adjacent Dual-Ni (n D N S')", "m–R–P Leap & Monsoon Gamak"],
                raga: "Miyan Malhar", thaat: "Kafi", jati: "Sampurna-Vakra", prahar: "Monsoon / Late Night",
                vadi: "m", samvadi: "S", aroha: "Ṇ S m R P, m P n D N Ṡ", avaroha: "Ṡ n P, m P g m R S", pakad: "m R P, m P g~ m R S, m P n D N Ṡ",
                ragaSwaras: [0, 2, 3, 5, 7, 9, 10, 11], backingStyle: "tanpura_ektaal", bpm: 82,
                p1Title: "Miyan Malhar Vakra Aroha–Avaroha",
                p1Subtitle: "Master the signature m R P sweep and adjacent Komal/Shuddha Nishads",
                p1Pattern: ".N S m R P:2 | m P n D N S' | S' n@meend P m P g~ | m R S:4 | .P .n .N S m R | P m P g~ m R | S:6",
                p2Title: "Malhar Pakad & Dual-Ni Slide",
                p2Subtitle: "Thunderous monsoon phrasing uniting Gamak on ga and liquid n–D–N–S' glides",
                p2Pattern: "m R P:2 m P | g~:2@gamak m R S:2 | m P n@meend D N S' | R' S' n@meend P m P | g~@gamak m R S .N S | S:6",
                p3Title: "Level 7 Capstone: Miyan Malhar Bandish",
                p3Subtitle: "Dramatic 12-beat Ektaal monsoon masterpiece reaching Taar ma",
                p3Pattern: ".N S m R P m | P g~@gamak m R S:2 | m P n D N S' | S' n P m P:2 | m P n D N S' | R' m' R' S' n P | m P g~@gamak m R S | S:6"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 8: Virtuoso Taans, Mathematical Tihais & Drut Tarana
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 8,
        id: "voc_level_8",
        instrument: "vocal",
        title: "Virtuoso Taans, Tihais & Drut Tarana",
        subtitle: "Unleash Sapat, Vakra & Chhoot Taans, calculate mathematical 3× Sam Tihais, articulate Drut Tarana bols, and paint Mishra Bhairavi Bol-Banao",
        focusTags: ["Sapat & Chhoot Taans", "Sam Tihai", "Drut Tarana", "Bol-Banao & Khatka"],
        lessons: [
            createVocalLesson({
                level: 8, order: 1, xpBase: 150,
                title: "Sapat & Vakra Taans (Full-Octave Velocity)",
                description: "Build crisp, unbroken Sapat (straight scalar) and Vakra (zigzag) Taans in Raga Yaman at brisk concert tempos.",
                skills: ["Sapat Taans", "Vakra & Koot Taans", "High-Velocity Clarity"],
                raga: "Yaman (Taans)", thaat: "Kalyan", jati: "Sampurna-Sampurna", prahar: "Evening",
                vadi: "G", samvadi: "N", aroha: "Ṇ R G M D N Ṡ", avaroha: "Ṡ N D P M G R S", pakad: "Ṇ R G M P D N Ṡ Ṙ Ġ Ṙ Ṡ N D P M G R S",
                ragaSwaras: [0, 2, 4, 6, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 112,
                p1Title: "Yaman Sapat Taan Escalator",
                p1Subtitle: "Unbroken straight scalar Taan sweeps across 1.5 octaves",
                p1Pattern: ".N:0.5@taan R:0.5@taan G:0.5@taan M:0.5@taan P:0.5@taan D:0.5@taan N:0.5@taan S':0.5@taan | R':0.5@taan G':0.5@taan R':0.5@taan S':0.5@taan N:0.5@taan D:0.5@taan P:0.5@taan M:0.5@taan | G:0.5@taan R:0.5@taan S:0.5@taan .N:0.5@taan .D:0.5@taan .N:0.5@taan R:0.5@taan G:0.5@taan | M:0.5@taan P:0.5@taan D:0.5@taan N:0.5@taan S':2 | S':0.5@taan N:0.5@taan D:0.5@taan P:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan S:0.5@taan | .N:0.5@taan R:0.5@taan G:0.5@taan M:0.5@taan P:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan | G:2 R:2 | S:4",
                p2Title: "Vakra & Koot Taan Permutations",
                p2Subtitle: "Interlocking zigzag melodic Taan cells resolving to Sam",
                p2Pattern: ".N:0.5@taan R:0.5@taan G:0.5@taan R:0.5@taan G:0.5@taan M:0.5@taan G:0.5@taan M:0.5@taan | P:0.5@taan M:0.5@taan P:0.5@taan D:0.5@taan P:0.5@taan D:0.5@taan N:0.5@taan S':0.5@taan | R':0.5@taan S':0.5@taan N:0.5@taan D:0.5@taan N:0.5@taan D:0.5@taan P:0.5@taan M:0.5@taan | D:0.5@taan P:0.5@taan M:0.5@taan G:0.5@taan P:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan | G:0.5@taan M:0.5@taan P:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan .N:0.5@taan R:0.5@taan | S:4",
                p3Title: "Yaman Drut Taan Showcase",
                p3Subtitle: "Mukhda theme alternating with progressive Sapat & Vakra concert Taans",
                p3Pattern: ".N R G M | P:2 M G | R G R S | .N R G:2 | .N:0.5@taan R:0.5@taan G:0.5@taan M:0.5@taan P:0.5@taan D:0.5@taan N:0.5@taan S':0.5@taan | R':0.5@taan G':0.5@taan M':0.5@taan G':0.5@taan R':0.5@taan S':0.5@taan N:0.5@taan D:0.5@taan | P:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan G:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan | S:4"
            }),
            createVocalLesson({
                level: 8, order: 2, xpBase: 150,
                title: "Chhoot Taans & Mathematical Sam Tihais",
                description: "Master wide-leap Chhoot Taans across Hansadhwani and calculate exact 3× Damdar & Bedam Tihais snapping squarely onto Matra 1 Sam.",
                skills: ["Chhoot Taan Leaps", "3× Mathematical Tihai", "Sam Precision"],
                raga: "Hansadhwani", thaat: "Bilawal", jati: "Audava-Audava", prahar: "Evening",
                vadi: "R", samvadi: "P", aroha: "S R G P N Ṡ", avaroha: "Ṡ N P G R S", pakad: "S P, R N, G Ṡ, P Ṙ, G P N Ṡ N P G R S × 3",
                ragaSwaras: [0, 2, 4, 7, 11], backingStyle: "tanpura_teentaal", bpm: 116,
                p1Title: "Chhoot Taan Wide Leaps",
                p1Subtitle: "Clean scoop-free fifth, sixth, and octave jumps across .P..P'",
                p1Pattern: "S P R N | G S' P R' | N G' S' P' | P' G' R' P | S' G N R | P S .P S | R G P N | S':4",
                p2Title: "Sam Tihai Mathematics",
                p2Subtitle: "Three identical rhythmic phrases landing mathematically on Beat 1 Sam",
                p2Pattern: "G:0.5 P:0.5 N:0.5 S':0.5 N:0.5 P:0.5 G:0.5 R:0.5 | S:1 G:0.5 P:0.5 N:0.5 S':0.5 N:0.5 P:0.5 | G:0.5 R:0.5 S:1 G:0.5 P:0.5 N:0.5 S':0.5 | N:0.5 P:0.5 G:0.5 R:0.5 S:2 | G:0.5 P:0.5 N:0.5 S':0.5 R':0.5 S':0.5 N:0.5 P:0.5 | G:0.5 R:0.5 S:3",
                p3Title: "Hansadhwani Chhoot & Tihai Etude",
                p3Subtitle: "Exhilarating Teentaal virtuoso study crowned by a triumphant 3× Tihai",
                p3Pattern: "S R G P | N S' R' G' | S:0.5@taan P:0.5@taan R:0.5@taan N:0.5@taan G:0.5@taan S':0.5@taan P:0.5@taan R':0.5@taan | G':0.5@taan P':0.5@taan G':0.5@taan R':0.5@taan S':0.5@taan N:0.5@taan P:0.5@taan G:0.5@taan | P:0.5 N:0.5 S':0.5 N:0.5 P:0.5 G:0.5 R:0.5 S:0.5 | P:0.5 N:0.5 S':0.5 N:0.5 P:0.5 G:0.5 R:0.5 S:0.5 | P:0.5 N:0.5 S':0.5 N:0.5 P:0.5 G:0.5 R:0.5 S:0.5 | S:4"
            }),
            createVocalLesson({
                level: 8, order: 3, xpBase: 155,
                title: "Drut Tarana Mastery (Rhythmic Bol Syllables)",
                description: "Deliver crisp, rhythmic Persian-Indian Tarana syllables (ta na de re na, o da ni, dir dir tom) at lively Drut Teentaal velocity.",
                skills: ["Tarana Syllables", "Drut Diction", "Fast Bol-Taans"],
                raga: "Yaman (Tarana)", thaat: "Kalyan", jati: "Sampurna-Sampurna", prahar: "Evening",
                vadi: "G", samvadi: "N", aroha: "Ṇ R G M D N Ṡ", avaroha: "Ṡ N D P M G R S", pakad: "Ta na de re na, o da ni, dir dir tom",
                ragaSwaras: [0, 2, 4, 6, 7, 9, 11], backingStyle: "tanpura_teentaal", bpm: 124,
                p1Title: "Tarana Bol Articulation",
                p1Subtitle: "Crisp syllable placement on Yaman swaras",
                p1Pattern: ".N(Ta):0.5 R(na):0.5 G(de):0.5 M(re):0.5 P(na):1 M(aa):1 | G(O):1 R(da):1 G(ni):1 R(—):1 | S(Dim):1 .N(ta):0.5 R(na):0.5 G(na):1 R(—):1 | S(Tom):2 G(ta):1 R(na):1",
                p2Title: "Tarana Antara & Dir-Dir Bol-Taans",
                p2Subtitle: "Upper-octave M D N S' phrases and sparkling dir-dir runs",
                p2Pattern: "M(Ya):1 D(la):1 N(li):1 S'(—):1 | S'(ya):0.5 R'(la):0.5 G'(li):1 R'(to-):1 S'(m):1 | N(Dir):0.5@taan D(dir):0.5@taan P(tom):0.5@taan M(ta):0.5@taan G(na):0.5@taan R(na):0.5@taan .N(ta):0.5@taan R(na):0.5@taan | S(Tom):4",
                p3Title: "Yaman Drut Tarana (Teentaal)",
                p3Subtitle: "Complete concert-ready Drut Tarana closing on a tight Sam Tihai",
                p3Pattern: ".N(Ta):0.5 R(na):0.5 G(de):0.5 M(re):0.5 P(na):1 G(O):1 | M(da):1 D(ni):1 P(dim):1 M(ta):1 | G(na):0.5 R(na):0.5 .N(de):0.5 R(re):0.5 S(na):2 | M(Ya):1 D(la):1 N(li):1 S'(—):1 | R'(Dir):0.5@taan G'(dir):0.5@taan R'(tom):0.5@taan S'(ta):0.5@taan N(na):0.5@taan D(na):0.5@taan P(de):0.5@taan M(re):0.5@taan | G(Ta):0.5 R(na):0.5 G(de):0.5 M(re):0.5 G(na):0.5 R(ta):0.5 S(da):1 | G(Ta):0.5 R(na):0.5 G(de):0.5 M(re):0.5 G(na):0.5 R(ta):0.5 S(da):1 | S(Tom):4"
            }),
            createVocalLesson({
                level: 8, order: 4, xpBase: 155,
                title: "Mishra Bhairavi: Thumri, Khatka & Bol-Banao",
                description: "Explore the emotional artistry of semi-classical Thumri in Mishra Bhairavi — ornamenting lyric phrases with nimble Khatkas, Murkis, and chromatic color.",
                skills: ["Bol-Banao Expression", "Khatka & Murki", "Mishra Bhairavi Chromatic Hues"],
                raga: "Mishra Bhairavi", thaat: "Bhairavi", jati: "Sampurna (Mishra)", prahar: "Concert Finale",
                vadi: "m", samvadi: "S", aroha: "S r g m P d n Ṡ", avaroha: "Ṡ n d P m g r S", pakad: "g m P d P m g r S (with R, M, N grace)",
                ragaSwaras: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], backingStyle: "tanpura_dadra", bpm: 92,
                p1Title: "Bhairavi Khatka & Murki Clinic",
                p1Subtitle: "Delicate grace clusters with tasteful Shuddha Re & Tivra Ma color",
                p1Pattern: "g m P | d:0.5@murki n:0.5@murki d:0.5@murki P:0.5 m:1 | M:0.5@kan P:0.5 m:0.5 g:0.5 r:0.5 S:0.5 | .d .n S | R:0.5@kan g:0.5 m:1 g:1 | r:2 S:1",
                p2Title: "Bol-Banao Three-Mood Study",
                p2Subtitle: "Three progressively ornamented interpretations of one Dadra line",
                p2Pattern: "S(Baa-) g(bu-) m(la) | P(mo-) d(ra) P(aa) | g(Baa-) m(bu-) P(la) | d(mo-) n(ra) d(aa) | P(Baa-):0.5 m:0.5 g(bu-):0.5 m:0.5 P(la):0.5 d(mo-):0.5 | n(ra):0.5 d:0.5 P:0.5 m:0.5 g:0.5 r:0.5 | S(na):3",
                p3Title: "Level 8 Capstone: Bhairavi Thumri Finale",
                p3Subtitle: "Expressive 12-bar semi-classical Dadra concert showpiece",
                p3Pattern: "g(Baa-) m(bu-) P(la) | d(mo-) P(ra) m(aa) | g(nai-) m(ha-) r(ra) | S(chhoo-) .n(to) S(jaa-) | g(ye):3 | m(Pi-) P(ya) d(mi-) | n(la-) S'(na) r'(ko) | g'(ma-) r'(na) S'(la-) | n(la-) d(chaa-) P(ye) | m:0.5@murki P:0.5@murki m:0.5@murki g:0.5 r:0.5 g:0.5 | r(aa):2 S(aa):1 | S:3"
            })
        ]
    },

    // ────────────────────────────────────────────────────────────────────────
    // LEVEL 9: Concert Khayal Architecture & Conservatory Capstones
    // ────────────────────────────────────────────────────────────────────────
    {
        level: 9,
        id: "voc_level_9",
        instrument: "vocal",
        title: "Concert Khayal & Ragamala Capstones",
        subtitle: "Command complex concert ragas Multani & Pa-less Rageshri, perform a complete Alap → Bandish → Taan Khayal arc, and celebrate with a 4-Raga Ragamala Finale",
        focusTags: ["Multani & Rageshri", "Full Khayal Arc", "ṃ..Ṗ Full Span", "Ragamala Capstone"],
        lessons: [
            createVocalLesson({
                level: 9, order: 1, xpBase: 165,
                title: "Raga Multani: Todi Thaat Afternoon Gem",
                description: "Contrast Multani's soaring Audava ascent (N. S g M P N S') against Todi, resolving through poignant M g r S descents in 12-beat Ektaal.",
                skills: ["Raga Multani", "Todi-Family Distinction", "Ektaal Concert Taans"],
                raga: "Multani", thaat: "Todi", jati: "Audava-Sampurna", prahar: "Late Afternoon (3 PM – 6 PM)",
                vadi: "P", samvadi: "S", aroha: "Ṇ S g M P N Ṡ", avaroha: "Ṡ N d P M g r S", pakad: "P̣ Ṇ S g M P, M g M g r S",
                ragaSwaras: [0, 1, 3, 6, 7, 8, 11], backingStyle: "tanpura_ektaal", bpm: 82,
                p1Title: "Multani Aroha–Avaroha & Badhat",
                p1Subtitle: "Omitting re and dha strictly in ascent; unveiling them in poignant descent",
                p1Pattern: ".P .N S g M P | N S':2 S' N d | P M g@meend r S:2 | .N S g M P:2 | M g M g r S | S:6",
                p2Title: "Multani Pakad & Ektaal Taans",
                p2Subtitle: "Characteristic Multani climbs paired with agile 12-beat Taans",
                p2Pattern: ".P .N S g M P | M g@meend M g r S | .N:0.5@taan S:0.5@taan g:0.5@taan M:0.5@taan P:0.5@taan N:0.5@taan S':0.5@taan N:0.5@taan d:0.5@taan P:0.5@taan M:0.5@taan g:0.5@taan | M:0.5@taan g:0.5@taan r:0.5@taan S:0.5@taan .N:0.5@taan S:0.5@taan g:0.5@taan M:0.5@taan P:2 | S:6",
                p3Title: "Multani Concert Bandish (Ektaal)",
                p3Subtitle: "Complete Sthayi + Antara + Taan concert study in Ektaal",
                p3Pattern: ".N S g M P:2 | M g@meend r S .N S | g M P N S':2 | S' N d P M g | g M P N S' g' | r' S' N d P M | g:0.5@taan M:0.5@taan P:0.5@taan N:0.5@taan S':0.5@taan N:0.5@taan d:0.5@taan P:0.5@taan M:0.5@taan g:0.5@taan r:0.5@taan S:0.5@taan | S:6"
            }),
            createVocalLesson({
                level: 9, order: 2, xpBase: 165,
                title: "Raga Rageshri: Pa-less Velvet Night Khayal",
                description: "Sing the velvety midnight raga Rageshri (S G m D n S', completely without Pa) over Ma-Tanpura and 10-beat Jhaptaal, illuminating Shuddha Ga's warmth.",
                skills: ["Raga Rageshri", "Pa-less Khamaj Family", "Shuddha G vs Bageshri g"],
                raga: "Rageshri", thaat: "Khamaj", jati: "Audava-Shadav", prahar: "Midnight (9 PM – 12 AM)",
                vadi: "G", samvadi: "n", aroha: "Ḍ ṇ S G m D n Ṡ", avaroha: "Ṡ n D m G R S", pakad: "Ḍ ṇ S, G m D, n D m, G m R S",
                ragaSwaras: [0, 2, 4, 5, 9, 10], backingStyle: "tanpura_jhaptaal", bpm: 84, tanpuraTuning: "Ma",
                p1Title: "Rageshri Aroha–Avaroha",
                p1Subtitle: "Velvet Pa-less ascent (S G m D n S') and liquid descent (S' n D m G R S)",
                p1Pattern: ".D .n S G m | D n S':3 | S' n D m@meend G | R S .n .D S | .m .D .n S G | m D n S' n | D m@meend G R S",
                p2Title: "Rageshri Pakad & Jhaptaal Alankars",
                p2Subtitle: "Warm Shuddha Ga emphasis over resonant Ma-Tanpura",
                p2Pattern: ".D .n S:2 G | m D n D m@meend | G m G R S | G m D n S' | R' G' R' S' n | D m@meend G m R | S:5",
                p3Title: "Rageshri Concert Bandish (Jhaptaal)",
                p3Subtitle: "Lush 10-beat midnight Khayal with flowing Meends and brisk Taan finish",
                p3Pattern: ".D .n S G m | D:2 n D m@meend | G m G R S | .D .n S G:2 | G m D n S' | G' m' G' R' S' | n:0.5@taan D:0.5@taan m:0.5@taan G:0.5@taan m:0.5@taan D:0.5@taan n:0.5@taan D:0.5@taan m:0.5@taan G:0.5@taan | R:1 S:4"
            }),
            createVocalLesson({
                level: 9, order: 3, xpBase: 175,
                title: "Complete Khayal Arc: Alap → Bandish → Taan",
                description: "Perform a complete Hindustani recital architecture in Raga Yaman — progressing from free-rhythm Alap through Madhya Khayal into virtuoso Drut Taans across .P..P'.",
                skills: ["Full Khayal Concert Arc", "Free Alap Badhat", "Full 2-Octave .P..P' Virtuosity"],
                raga: "Yaman (Concert Khayal)", thaat: "Kalyan", jati: "Sampurna-Sampurna", prahar: "Evening",
                vadi: "G", samvadi: "N", aroha: "Ṇ R G M D N Ṡ", avaroha: "Ṡ N D P M G R S", pakad: "P̣ Ḍ Ṇ R G M P D N Ṡ Ṙ Ġ Ṁ Ṗ",
                ragaSwaras: [0, 2, 4, 6, 7, 9, 11], backingStyle: "tanpura_teentaal",
                p1BackingStyle: "tanpura_free", p2BackingStyle: "tanpura_teentaal", p3BackingStyle: "tanpura_teentaal",
                bpm: 100, p1Bpm: 68, p2Bpm: 100, p3Bpm: 124,
                p1Title: "Yaman Concert Alap (Free Rhythm)",
                p1Subtitle: "Unhurried meditative raga unfolding from Mandra .P up to Taar G'",
                p1Pattern: "S:2 .N:2 | .D .P .D .N | R:2 G:2 | M@meend G R S | .N R G M | P:2 M D | N S' R' G' | R' S' N D | P M G R | S:4",
                p2Title: "Yaman Madhya Khayal & Sargam Taans",
                p2Subtitle: "Poised Sthayi & Antara woven with clean 8- and 16-beat Sargam Taans",
                p2Pattern: ".N R G M | P:2 M G | R G R S | .N R G:2 | M D N S' | R' G' R' S' | N D P M | G R S:2 | .N:0.5@taan R:0.5@taan G:0.5@taan M:0.5@taan P:0.5@taan D:0.5@taan N:0.5@taan S':0.5@taan | R':0.5@taan S':0.5@taan N:0.5@taan D:0.5@taan P:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan | S:4",
                p3Title: "Yaman Drut Taans & Grand Tihai",
                p3Subtitle: "Virtuoso .P..P' Sapat, Chhoot & Gamak Taans snapping onto final Sam",
                p3Pattern: ".P:0.5@taan .D:0.5@taan .N:0.5@taan R:0.5@taan G:0.5@taan M:0.5@taan P:0.5@taan D:0.5@taan | N:0.5@taan S':0.5@taan R':0.5@taan G':0.5@taan M':0.5@taan P':0.5@taan M':0.5@taan G':0.5@taan | R':0.5@taan S':0.5@taan N:0.5@taan D:0.5@taan P:0.5@taan M:0.5@taan G:0.5@taan R:0.5@taan | G:0.5@gamak M:0.5@gamak P:0.5@gamak D:0.5@gamak N:0.5@gamak D:0.5@gamak P:0.5@gamak M:0.5@gamak | P:0.5 M:0.5 G:0.5 R:0.5 G:0.5 R:0.5 S:1 | P:0.5 M:0.5 G:0.5 R:0.5 G:0.5 R:0.5 S:1 | P:0.5 M:0.5 G:0.5 R:0.5 G:0.5 R:0.5 S:1 | S:4"
            }),
            createVocalLesson({
                level: 9, order: 4, xpBase: 185,
                title: "Level 9 Grand Capstone: Ragamala Concert Finale",
                description: "Celebrate Hindustani Classical Vocal mastery with a radiant Ragamala (garland of ragas) modulating seamlessly across Yaman, Bhimpalasi, Malkauns, and Bhairavi on one immovable Sa!",
                skills: ["Live 4-Raga Ragamala Modulation", "All 12 Swaras Command", "Conservatory Stage Mastery"],
                raga: "Ragamala (Yaman · Bhimpalasi · Malkauns · Bhairavi)", thaat: "Multi-Thaat",
                jati: "Ragamala Suite", prahar: "Concert Grand Finale",
                vadi: "S", samvadi: "P", aroha: "Yaman → Bhimpalasi → Malkauns → Bhairavi", avaroha: "All 12 Swaras on Immovable Sa",
                pakad: "Ṇ R G M D N Ṡ → ṇ S g m P n Ṡ → ḍ ṇ S g m d n Ṡ → S r g m P d n Ṡ",
                ragaSwaras: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], backingStyle: "tanpura_teentaal",
                bpm: 112, p1Bpm: 96, p2Bpm: 112, p3Bpm: 126,
                p1Title: "Ragamala Swara Modulations",
                p1Subtitle: "Seamless tonic-locked pivots from Kalyan → Kafi → Malkauns → Bhairavi",
                p1Pattern: ".N R G M | D N S' N | D P M G | R S:3 | .n S g m | P n S' n | D P m g | R S:3 | .d .n S g | m d n S' | n d m g | S:4 | S r g m | P d n S' | n d P m | g r S:2",
                p2Title: "Four-Raga Pakad & Tarana Bridge",
                p2Subtitle: "Chaining the iconic Pakads of all four ragas inside Teentaal",
                p2Pattern: ".N R G M | D P M G | R S .n S | g m P m | g R S .d | .n S g m | d m g S | .d .n S r | g m d P | m g r S | S:0.5@taan r:0.5@taan g:0.5@taan m:0.5@taan P:0.5@taan d:0.5@taan n:0.5@taan S':0.5@taan | S':4",
                p3Title: "Level 9 Grand Finale: Ragamala Showcase",
                p3Subtitle: "Celebratory conservatory diploma piece uniting Alap poise, Bandish lyricism, Tarana sparkle & Sam Tihai",
                p3Pattern: ".N R G M | P D N S' | R' G' R' S' | N D P M | G R S .n | S g m P | n S' g' R' | S' n D P | m g R S | .m .d .n S | g m d n | S' g' S' n | d m g S | S:0.5@taan r:0.5@taan g:0.5@taan m:0.5@taan P:0.5@taan d:0.5@taan n:0.5@taan S':0.5@taan | r':0.5@taan g':0.5@taan m':0.5@taan P':0.5@taan m':0.5@taan g':0.5@taan r':0.5@taan S':0.5@taan | n:0.5 d:0.5 P:0.5 m:0.5 g:0.5 r:0.5 S:1 | n:0.5 d:0.5 P:0.5 m:0.5 g:0.5 r:0.5 S:1 | n:0.5 d:0.5 P:0.5 m:0.5 g:0.5 r:0.5 S:1 | S:4"
            })
        ]
    }
];

export const VOCAL_CURRICULUM = [...RAW_VOCAL_CURRICULUM].sort((a, b) => a.level - b.level);

// Pre-build O(1) lookup indices matching `js/curriculum/index.js` & `js/ukulele/curriculum.js`
const VOC_LEVEL_BY_NUMBER = new Map();
const VOC_LESSON_BY_ID = new Map();
const VOC_PART_ENTRY_BY_ID = new Map();
const VOC_SONG_ENTRY_BY_ID = new Map();
const VOC_PART_INDEX_BY_ID = new Map();
const ALL_VOC_CURRICULUM_PARTS = [];

for (const level of VOCAL_CURRICULUM) {
    VOC_LEVEL_BY_NUMBER.set(level.level, level);

    for (const lesson of level.lessons) {
        if (lesson && lesson.id) {
            VOC_LESSON_BY_ID.set(lesson.id, lesson);
        }

        for (const part of lesson.parts) {
            if (!part || !part.id) continue;
            const entry = { level, lesson, part };
            const flatIdx = ALL_VOC_CURRICULUM_PARTS.length;
            ALL_VOC_CURRICULUM_PARTS.push(entry);
            VOC_PART_ENTRY_BY_ID.set(part.id, entry);
            VOC_PART_INDEX_BY_ID.set(part.id, flatIdx);

            if (part.song && part.song.id) {
                const songEntry = { level, lesson, part, song: part.song };
                VOC_SONG_ENTRY_BY_ID.set(part.song.id, songEntry);
                if (!VOC_SONG_ENTRY_BY_ID.has(part.id)) {
                    VOC_SONG_ENTRY_BY_ID.set(part.id, songEntry);
                }
            }
        }
    }
}

/** Returns sorted array of all Hindustani Vocal curriculum levels (1..9). */
export function getVocalCurriculumLevels() {
    return VOCAL_CURRICULUM;
}

/** Returns a Vocal Level object by numeric level (1..9), or null. */
export function getVocalLevelByNumber(levelNum) {
    const num = Number(levelNum);
    if (!Number.isFinite(num)) return null;
    return VOC_LEVEL_BY_NUMBER.get(num) || null;
}

/** Returns a Vocal Lesson object by ID (e.g. `"voc_l1_lesson_1"`), or null. */
export function getVocalLessonById(lessonId) {
    if (!lessonId) return null;
    return VOC_LESSON_BY_ID.get(String(lessonId)) || null;
}

/** Returns `{ level, lesson, part }` for a Vocal part ID (e.g. `"voc_l1_1_p1"`), or null. */
export function getVocalPartById(partId) {
    if (!partId) return null;
    const key = String(partId);
    if (VOC_PART_ENTRY_BY_ID.has(key)) {
        return VOC_PART_ENTRY_BY_ID.get(key);
    }
    if (VOC_SONG_ENTRY_BY_ID.has(key)) {
        const found = VOC_SONG_ENTRY_BY_ID.get(key);
        return { level: found.level, lesson: found.lesson, part: found.part };
    }
    return null;
}

/** Returns `{ level, lesson, part }` for the chronological next Vocal part, or null at end. */
export function getNextVocalPart(partId) {
    if (!partId) return null;
    const key = String(partId);
    let idx = VOC_PART_INDEX_BY_ID.get(key);
    if (idx === undefined && VOC_SONG_ENTRY_BY_ID.has(key)) {
        idx = VOC_PART_INDEX_BY_ID.get(VOC_SONG_ENTRY_BY_ID.get(key).part.id);
    }
    if (idx === undefined || idx + 1 >= ALL_VOC_CURRICULUM_PARTS.length) {
        return null;
    }
    return ALL_VOC_CURRICULUM_PARTS[idx + 1];
}

/** Returns shallow copy of all 108 `{ level, lesson, part }` entries across Levels 1–9. */
export function getAllVocalCurriculumParts() {
    return [...ALL_VOC_CURRICULUM_PARTS];
}

/** Returns `{ level, lesson, part, song }` for a Vocal curriculum song ID (or part ID), or null. */
export function getVocalCurriculumSongById(songId) {
    if (!songId) return null;
    return VOC_SONG_ENTRY_BY_ID.get(String(songId)) || null;
}

/** Returns a freshly transposed copy of a Vocal curriculum part's song resolved to `{ saMidi, voiceType, tuning }`. */
export function getVocalPartSongResolved(partId, options = {}) {
    const entry = getVocalPartById(partId);
    if (!entry || !entry.part || !entry.part.song) return null;
    return resolveVocalSongForTonic(entry.part.song, options);
}
