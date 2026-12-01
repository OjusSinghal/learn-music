/**
 * Hindustani Classical Vocal Repertoire Library (`VOCAL_SONGS` / `VOCAL_SONG_LIBRARY`)
 *
 * 8 authentic, tonic-relative Hindustani Classical vocal compositions across 8 signature Ragas:
 *   1. "Eri Aali Piya Bina"           — Raga Yaman (Kalyan · Teentaal · Chhota Khayal Bandish)
 *   2. "Prabhat Swara Malika"         — Raga Bhupali (Kalyan · Teentaal · Sargam Geet)
 *   3. "Jaago Mohan Pyare"            — Raga Bhairav (Bhairav · Teentaal · Dawn Bandish)
 *   4. "Jaa Jaa Re Apne Mandirwa"     — Raga Bhimpalasi (Kafi · Teentaal · Afternoon Bandish)
 *   5. "Pag Laagan De"                — Raga Malkauns (Bhairavi · Ektaal · Ma-Tanpura Bandish)
 *   6. "Koyaliya Gaan Sunaave"        — Raga Khamaj (Khamaj · Dadra · Thumri-Ang Bandish)
 *   7. "Kaun Gat Bhayi Mori"          — Raga Bageshri (Kafi · Jhaptaal · Ma-Tanpura Khayal)
 *   8. "Ta Na De Re Na"               — Raga Desh (Khamaj · Teentaal · Drut Tarana)
 *
 * Every song is stored tonic-relative (`swaraOffset`) anchored at default Male `Sa = C#3 (MIDI 49)`
 * and dynamically transposes to any Male/Female `Sa` & Just/12-TET tuning via `resolveVocalSongForTonic`.
 */

import {
    TAAL_DEFINITIONS,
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

function round4(v) {
    return Math.round(v * 10000) / 10000;
}

/**
 * Compiles bar-grouped Hindustani vocal phrases `[[[token, beats, lyric?, ornament?], ...], ...]`
 * into verified monophonic tonic-relative Vocal Song JSON.
 */
function buildVocalRepertoireSong(cfg) {
    const {
        id,
        title,
        artist,
        form,
        difficulty,
        raga,
        thaat,
        jati,
        prahar,
        vadi,
        samvadi,
        aroha,
        avaroha,
        pakad,
        ragaSwaras,
        backingStyle,
        bpm,
        tanpuraTuning,
        bars
    } = cfg;

    const taalMeta = TAAL_DEFINITIONS[backingStyle] || TAAL_DEFINITIONS.tanpura_teentaal;
    const saMidi = 49; // Canonical Male default Sa = C#3 (Kali 1); dynamically transposed on load
    const tuning = "just";
    const beatSec = 60.0 / bpm;
    const beatsPerMeasure = taalMeta.beatsPerMeasure;
    const keySignature = midiToKeySignature(saMidi);
    const droneNote = getRagaDroneNote(tanpuraTuning || raga || "Pa");
    const tuningLabel = normalizeTanpuraTuningLabel(droneNote);

    const notes = [];
    let prevOffset = null;

    for (let barIdx = 0; barIdx < bars.length; barIdx++) {
        const events = bars[barIdx];
        let beatCursor = 0;
        for (let eIdx = 0; eIdx < events.length; eIdx++) {
            const [token, durBeats, lyricRaw, ornament = null] = events[eIdx];
            const beats = Number(durBeats) || 1;
            const globalBeat = barIdx * beatsPerMeasure + beatCursor;
            beatCursor += beats;

            if (!token || token === "_" || token === "-") {
                continue; // Breath / rest
            }

            const swaraOffset = parseSwaraToken(token);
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
                duration: round4(Math.max(MIN_DUR, beats * beatSec - ARTICULATION_GAP)),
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
                isVadi: info.swaraCode === vadi,
                isSamvadi: info.swaraCode === samvadi,
                lyric: (typeof lyricRaw === "string" && lyricRaw.length > 0) ? lyricRaw : info.sargam,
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
        id,
        title,
        artist,
        form,
        difficulty,
        instrument: "vocal",
        isNativeVocalSong: true,
        tonicRelative: true,
        defaultSaMidi: saMidi,
        saMidi,
        tonicSaMidi: saMidi,
        saNoteName: midiToNoteName(saMidi),
        saFreqHz: round4(midiToFreq12Tet(saMidi)),
        voiceType: "male",
        voiceProfile: "male",
        tuning,
        tuningSystem: tuning,
        intonation: tuning,
        raga,
        thaat,
        jati,
        prahar,
        vadi,
        samvadi,
        aroha,
        avaroha,
        pakad,
        ragaSwaras: [...ragaSwaras],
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
        bpm,
        beatsPerMeasure,
        timeSignature: [...taalMeta.timeSignature],
        keySignature,
        backingStyle,
        chords: Array.from({ length: bars.length }, () => keySignature),
        notes
    };
}

export const VOCAL_SONGS = [
    // 1. Raga Yaman — Chhota Khayal Bandish ("Eri Aali Piya Bina")
    buildVocalRepertoireSong({
        id: "voc_song_yaman_eri_aali",
        title: "Eri Aali Piya Bina (Raga Yaman)",
        artist: "Traditional · Chhota Khayal Bandish",
        form: "Chhota Khayal Bandish",
        difficulty: "Level 2–3",
        raga: "Yaman",
        thaat: "Kalyan",
        jati: "Sampurna-Sampurna",
        prahar: "Evening (6 PM – 9 PM)",
        vadi: "G",
        samvadi: "N",
        aroha: "Ṇ R G M D N Ṡ",
        avaroha: "Ṡ N D P M G R S",
        pakad: "Ṇ R G R S, Ṇ R G M D N, D P M G R S",
        ragaSwaras: [0, 2, 4, 6, 7, 9, 11],
        backingStyle: "tanpura_teentaal",
        bpm: 96,
        tanpuraTuning: "Pa",
        bars: [
            // Sthayi (Bars 0–7 · 2 Teentaal Avartans)
            [["P", 1, "E-"], ["P", 1, "ri"], ["M", 1, "Aa-"], ["G", 1, "li"]],
            [["R", 1, "Pi-"], ["G", 1, "ya"], ["R", 1, "bi-"], ["S", 1, "na"]],
            [[".N", 1, "Sa-"], ["R", 1, "khi"], ["G", 1, "e-"], ["M", 1, "ri"]],
            [["D", 1, "Aa-"], ["N", 1, "li"], ["S'", 2, "pi-"]],
            [["S'", 1, "ya"], ["N", 1, "bi-"], ["D", 1, "na"], ["P", 1, "aa", "meend"]],
            [["M", 1, "Ka-"], ["D", 1, "la"], ["P", 1, "na"], ["M", 1, "pa-"]],
            [["G", 1, "ra-"], ["M", 1, "ta"], ["G", 1, "mo-"], ["R", 1, "he"]],
            [[".N", 1, "Gha-"], ["R", 1, "di"], ["G", 1, "pa-"], ["R", 1, "la"]],
            // Antara (Bars 8–15 · 2 Teentaal Avartans)
            [["M", 1, "Ja-"], ["D", 1, "ba"], ["N", 1, "se"], ["S'", 1, "pi-"]],
            [["S'", 1, "ya"], ["S'", 1, "pa-"], ["R'", 1, "ra-"], ["S'", 1, "de-"]],
            [["N", 1, "sa"], ["D", 1, "ga-"], ["N", 1, "ye"], ["S'", 1, "re"]],
            [["G'", 1, "Gha-"], ["R'", 1, "di"], ["S'", 1, "pa-"], ["N", 1, "la"]],
            [["D", 1, "chhi-"], ["P", 1, "na"], ["M", 1, "di-"], ["G", 1, "na"]],
            [["R", 1, "rai-"], ["G", 1, "na"], ["M", 1, "bi-"], ["P", 1, "na"]],
            [["M", 1, "E-"], ["D", 1, "ri"], ["P", 1, "Aa-"], ["M", 1, "li"]],
            [["G", 1, "Pi-"], ["R", 1, "ya"], ["S", 2, "bi-na", "meend"]]
        ]
    }),

    // 2. Raga Bhupali — Traditional Sargam Geet ("Prabhat Swara Malika")
    buildVocalRepertoireSong({
        id: "voc_song_bhupali_sargam",
        title: "Prabhat Swara Malika (Raga Bhupali)",
        artist: "Traditional · Pentatonic Sargam Geet",
        form: "Sargam Geet",
        difficulty: "Level 2",
        raga: "Bhupali",
        thaat: "Kalyan",
        jati: "Audava-Audava",
        prahar: "Evening (6 PM – 9 PM)",
        vadi: "G",
        samvadi: "D",
        aroha: "S R G P D Ṡ",
        avaroha: "Ṡ D P G R S",
        pakad: "G R S Ḍ, S R G, P G, D P G, R S",
        ragaSwaras: [0, 2, 4, 7, 9],
        backingStyle: "tanpura_teentaal",
        bpm: 92,
        tanpuraTuning: "Pa",
        bars: [
            // Sthayi (Bars 0–7)
            [["G", 1], ["R", 1], ["S", 1], [".D", 1]],
            [["S", 1], ["R", 1], ["G", 1], ["P", 1]],
            [["G", 1], ["P", 1], ["D", 1], ["P", 1]],
            [["G", 1], ["R", 1], ["S", 2]],
            [["S", 1], ["R", 1], ["G", 1], ["G", 1]],
            [["P", 1], ["G", 1], ["D", 1], ["P", 1]],
            [["G", 1], ["R", 1], ["G", 1], ["P", 1]],
            [["G", 1], ["R", 1], ["S", 2]],
            // Antara (Bars 8–15)
            [["G", 1], ["P", 1], ["D", 1], ["S'", 1]],
            [["S'", 1], ["S'", 1], ["D", 1], ["S'", 1]],
            [["R'", 1], ["G'", 1], ["R'", 1], ["S'", 1]],
            [["D", 1], ["P", 1], ["G", 2]],
            [["G", 1], ["P", 1], ["D", 1], ["S'", 1]],
            [["R'", 1], ["S'", 1], ["D", 1], ["P", 1]],
            [["G", 1], ["P", 1], ["D", 1], ["P", 1]],
            [["G", 1], ["R", 1], ["S", 2]]
        ]
    }),

    // 3. Raga Bhairav — Dawn Devotional Bandish ("Jaago Mohan Pyare")
    buildVocalRepertoireSong({
        id: "voc_song_bhairav_jaago",
        title: "Jaago Mohan Pyare (Raga Bhairav)",
        artist: "Traditional · Morning Dawn Bandish",
        form: "Chhota Khayal Bandish",
        difficulty: "Level 3–4",
        raga: "Bhairav",
        thaat: "Bhairav",
        jati: "Sampurna-Sampurna",
        prahar: "Dawn (6 AM – 9 AM)",
        vadi: "d",
        samvadi: "r",
        aroha: "S r G m P d N Ṡ",
        avaroha: "Ṡ N d P m G r S",
        pakad: "G m P d — P, m G r — S",
        ragaSwaras: [0, 1, 4, 5, 7, 8, 11],
        backingStyle: "tanpura_teentaal",
        bpm: 84,
        tanpuraTuning: "Pa",
        bars: [
            // Sthayi (Bars 0–7)
            [["r", 1, "Jaa-", "andolan"], ["G", 1, "go"], ["m", 1, "Mo-"], ["d", 1, "han", "andolan"]],
            [["d", 1, "Pyaa-", "andolan"], ["P", 1, "re"], ["m", 2, "aa"]],
            [["m", 1, "San-"], ["P", 1, "wa-"], ["d", 1, "ri"], ["P", 1, "soo-"]],
            [["m", 1, "rat"], ["G", 1, "mo-"], ["m", 1, "re"], ["G", 1, "man"]],
            [["r", 1, "bhaa-", "andolan"], ["G", 1, "ve"], ["m", 1, "Jaa-"], ["d", 1, "go"]],
            [["P", 1, "Mo-"], ["m", 1, "han"], ["G", 1, "Pyaa-"], ["r", 1, "re"]],
            [["S", 1, "Sun-"], ["m", 1, "dar"], ["m", 1, "Shya-"], ["P", 1, "ma"]],
            [["d", 1, "ha-"], ["P", 1, "maa-"], ["m", 1, "re"], ["S", 1, "aa"]],
            // Antara (Bars 8–15)
            [["m", 1, "Bho-"], ["P", 1, "ra"], ["d", 1, "bha-"], ["N", 1, "yi"]],
            [["S'", 1, "u-"], ["S'", 1, "tha"], ["S'", 1, "Nan-"], ["S'", 1, "da"]],
            [["r'", 1, "du-"], ["G'", 1, "laa-"], ["r'", 1, "re"], ["S'", 1, "aa"]],
            [["N", 1, "gaa-"], ["d", 1, "va-"], ["P", 1, "ta"], ["d", 1, "sa-"]],
            [["N", 1, "ba"], ["S'", 1, "na-"], ["N", 1, "ra"], ["d", 1, "naa-"]],
            [["P", 1, "ri"], ["m", 1, "dwaa-"], ["G", 1, "re"], ["m", 1, "aa"]],
            [["G", 1, "Jaa-"], ["m", 1, "go"], ["d", 1, "Mo-", "andolan"], ["P", 1, "han"]],
            [["m", 1, "Pyaa-"], ["G", 1, "re"], ["r", 1, "aa", "andolan"], ["S", 1, "aa"]]
        ]
    }),

    // 4. Raga Bhimpalasi — Afternoon Bandish ("Jaa Jaa Re Apne Mandirwa")
    buildVocalRepertoireSong({
        id: "voc_song_bhimpalasi_ja_ja_re",
        title: "Jaa Jaa Re Apne Mandirwa (Raga Bhimpalasi)",
        artist: "Traditional · Afternoon Bandish",
        form: "Chhota Khayal Bandish",
        difficulty: "Level 4",
        raga: "Bhimpalasi",
        thaat: "Kafi",
        jati: "Audava-Sampurna",
        prahar: "Afternoon (12 PM – 3 PM)",
        vadi: "m",
        samvadi: "S",
        aroha: "ṇ S g m P n Ṡ",
        avaroha: "Ṡ n D P m g R S",
        pakad: "ṇ S g m, P m g, m g R S",
        ragaSwaras: [0, 2, 3, 5, 7, 9, 10],
        backingStyle: "tanpura_teentaal",
        bpm: 94,
        tanpuraTuning: "Pa",
        bars: [
            // Sthayi (Bars 0–7)
            [["P", 1, "Jaa"], ["n", 1, "Jaa"], ["S'", 1, "Re"], ["n", 1, "A-"]],
            [["D", 1, "pne"], ["P", 1, "Man-"], ["m", 1, "di-"], ["g", 1, "ra-"]],
            [["m", 2, "wa"], ["g", 1, "Su-"], ["m", 1, "na"]],
            [["P", 1, "paa-"], ["n", 1, "ve-"], ["S'", 1, "gi"], ["n", 1, "mo-"]],
            [["D", 1, "ri"], ["P", 1, "Saa-"], ["m", 1, "sa"], ["g", 1, "na-"]],
            [["m", 1, "nan-"], ["g", 1, "di-"], ["R", 1, "ya"], ["S", 1, "aa", "meend"]],
            [[".n", 1, "Jaa"], ["S", 1, "Jaa"], ["g", 1, "Re"], ["m", 1, "A-"]],
            [["P", 1, "pne"], ["m", 1, "Man-"], ["g", 1, "di-"], ["R", 1, "ra"]],
            // Antara (Bars 8–15)
            [["g", 1, "Su-"], ["m", 1, "na"], ["P", 1, "paa-"], ["n", 1, "ve"]],
            [["S'", 1, "gi"], ["S'", 1, "mo-"], ["S'", 1, "ri"], ["S'", 1, "saa-"]],
            [["g'", 1, "sa"], ["R'", 1, "na-"], ["S'", 1, "nan-"], ["n", 1, "di-"]],
            [["D", 1, "ya"], ["P", 1, "ba-"], ["n", 1, "ri"], ["S'", 1, "re"]],
            [["S'", 1, "Jaa"], ["n", 1, "Jaa"], ["D", 1, "Re"], ["P", 1, "A-"]],
            [["m", 1, "pne"], ["g", 1, "Man-"], ["m", 1, "di-"], ["P", 1, "ra-"]],
            [["m", 1, "wa"], ["g", 1, "Su-"], ["R", 1, "na"], ["S", 1, "paa-"]],
            [[".n", 1, "ve-"], ["S", 1, "gi"], ["g", 1, "aa"], ["S", 1, "aa"]]
        ]
    }),

    // 5. Raga Malkauns — Midnight Ektaal Bandish ("Pag Laagan De")
    buildVocalRepertoireSong({
        id: "voc_song_malkauns_pag_laagan",
        title: "Pag Laagan De (Raga Malkauns)",
        artist: "Traditional · Midnight Ektaal Bandish",
        form: "Chhota Khayal Bandish",
        difficulty: "Level 5",
        raga: "Malkauns",
        thaat: "Bhairavi",
        jati: "Audava-Audava",
        prahar: "Late Night (12 AM – 3 AM)",
        vadi: "m",
        samvadi: "S",
        aroha: "ḍ ṇ S g m d n Ṡ",
        avaroha: "Ṡ n d m g S",
        pakad: "ḍ ṇ S g m, g m d m, g m g S",
        ragaSwaras: [0, 3, 5, 8, 10],
        backingStyle: "tanpura_ektaal",
        bpm: 78,
        tanpuraTuning: "Ma",
        bars: [
            // Sthayi (Bars 0–3 · 2 Ektaal Avartans × 6-beat half-bars)
            [["m", 1, "Pa-"], ["g", 1, "ga", "meend"], ["S", 1, "laa-"], [".d", 1, "ga-"], [".n", 1, "na"], ["S", 1, "de"]],
            [["g", 1, "Ma-"], ["m", 1, "ha-"], ["d", 1, "raa-"], ["m", 1, "ja", "meend"], ["g", 1, "Kun-"], ["m", 1, "wa-"]],
            [["g", 2, "ra"], ["S", 1, "Pa-"], [".n", 1, "ga"], [".d", 1, "laa-"], [".n", 1, "ga-"]],
            [["S", 1, "na"], ["g", 1, "de"], ["m", 2, "aa"], ["g", 1, "aa", "meend"], ["S", 1, "aa"]],
            // Antara (Bars 4–7 · 2 Ektaal Avartans)
            [["g", 1, "Tu-"], ["m", 1, "ma"], ["d", 1, "bi-"], ["n", 1, "na"], ["S'", 1, "ka-"], ["S'", 1, "u-"]],
            [["g'", 1, "na"], ["S'", 1, "ha-"], ["n", 1, "maa-"], ["d", 1, "ro"], ["m", 2, "aa", "meend"]],
            [["d", 1, "da-"], ["n", 1, "yaa"], ["S'", 1, "ka-"], ["n", 1, "ro"], ["d", 1, "Ma-"], ["m", 1, "ha-"]],
            [["g", 1, "raa-"], ["m", 1, "ja"], ["g", 1, "Pa-"], ["S", 3, "ga", "meend"]]
        ]
    }),

    // 6. Raga Khamaj — Thumri-Ang Dadra Bandish ("Koyaliya Gaan Sunaave")
    buildVocalRepertoireSong({
        id: "voc_song_khamaj_koyaliya",
        title: "Koyaliya Gaan Sunaave (Raga Khamaj)",
        artist: "Traditional · Thumri-Ang Dadra",
        form: "Thumri-Ang Bandish",
        difficulty: "Level 3",
        raga: "Khamaj",
        thaat: "Khamaj",
        jati: "Shadav-Sampurna",
        prahar: "Late Evening (9 PM – 12 AM)",
        vadi: "G",
        samvadi: "N",
        aroha: "S G m P D N Ṡ",
        avaroha: "Ṡ n D P m G R S",
        pakad: "G m P D n D P, m G R S Ṇ S",
        ragaSwaras: [0, 2, 4, 5, 7, 9, 10, 11],
        backingStyle: "tanpura_dadra",
        bpm: 92,
        tanpuraTuning: "Pa",
        bars: [
            // Sthayi (Bars 0–7 · 4 Dadra Avartans × 3-beat bars)
            [["G", 1, "Ko-"], ["m", 1, "ya-"], ["P", 1, "li-"]],
            [["D", 1, "ya"], ["n", 1, "gaa-"], ["D", 1, "na"]],
            [["P", 1, "su-"], ["m", 1, "naa-"], ["G", 1, "ve"]],
            [["R", 1, "aa"], ["S", 1, "aa"], [".N", 1, "aa"]],
            [["S", 1, "Ba-"], ["G", 1, "gi-"], ["m", 1, "yan"]],
            [["P", 1, "men"], ["D", 1, "ku-"], ["P", 1, "hu"]],
            [["m", 1, "ku-"], ["G", 1, "hu"], ["R", 1, "bo-"]],
            [["S", 3, "le"]],
            // Antara (Bars 8–15 · 4 Dadra Avartans)
            [["G", 1, "A-"], ["m", 1, "ma-"], ["P", 1, "ra-"]],
            [["D", 1, "yi"], ["N", 1, "da-"], ["S'", 1, "li"]],
            [["S'", 1, "pe"], ["R'", 1, "ba-"], ["G'", 1, "yi-"]],
            [["R'", 1, "thi"], ["S'", 1, "gaa-"], ["n", 1, "ve"]],
            [["D", 1, "Ko-"], ["P", 1, "ya-"], ["D", 1, "li-"]],
            [["n", 1, "ya"], ["D", 1, "gaa-"], ["P", 1, "na"]],
            [["m", 1, "su-"], ["G", 1, "naa-"], ["R", 1, "ve"]],
            [["S", 3, "aa"]]
        ]
    }),

    // 7. Raga Bageshri — Midnight Jhaptaal Khayal ("Kaun Gat Bhayi Mori")
    buildVocalRepertoireSong({
        id: "voc_song_bageshri_kaun_gat",
        title: "Kaun Gat Bhayi Mori (Raga Bageshri)",
        artist: "Traditional · Nocturnal Jhaptaal Bandish",
        form: "Chhota Khayal Bandish",
        difficulty: "Level 5–6",
        raga: "Bageshri",
        thaat: "Kafi",
        jati: "Audava-Sampurna",
        prahar: "Midnight (9 PM – 12 AM)",
        vadi: "m",
        samvadi: "S",
        aroha: "ṇ S g m D n Ṡ",
        avaroha: "Ṡ n D m P D g m R S",
        pakad: "Ḍ ṇ S m, m D n D m, m P D g, m R S",
        ragaSwaras: [0, 2, 3, 5, 7, 9, 10],
        backingStyle: "tanpura_jhaptaal",
        bpm: 82,
        tanpuraTuning: "Ma",
        bars: [
            // Sthayi (Bars 0–3 · 2 Jhaptaal Avartans × 5-beat half-bars)
            [[".D", 1, "Ka-"], [".n", 1, "u-"], ["S", 1, "na"], ["g", 1, "ga-"], ["m", 1, "ta"]],
            [["D", 1, "bha-"], ["n", 1, "yi"], ["D", 1, "mo-"], ["m", 2, "ri", "meend"]],
            [["m", 1, "pi-"], ["P", 1, "ya"], ["D", 1, "bi-"], ["g", 1, "na", "meend"], ["m", 1, "aa"]],
            [["g", 1, "ka-"], ["R", 1, "u-"], ["S", 1, "na"], [".n", 1, "ga-"], ["S", 1, "ta"]],
            // Antara (Bars 4–7 · 2 Jhaptaal Avartans)
            [["g", 1, "Ta-"], ["m", 1, "da-"], ["D", 1, "pa-"], ["n", 1, "ta"], ["S'", 1, "rai-"]],
            [["S'", 1, "na"], ["g'", 1, "bi-"], ["R'", 1, "ta-"], ["S'", 1, "yi"], ["n", 1, "aa"]],
            [["D", 1, "ni-"], ["n", 1, "sa"], ["D", 1, "di-"], ["m", 1, "na", "meend"], ["P", 1, "ta-"]],
            [["D", 1, "ka-"], ["g", 1, "ta"], ["m", 1, "ra-"], ["R", 1, "hi"], ["S", 1, "aa"]]
        ]
    }),

    // 8. Raga Desh — Festive Drut Tarana ("Ta Na De Re Na")
    buildVocalRepertoireSong({
        id: "voc_song_desh_tarana",
        title: "Ta Na De Re Na (Raga Desh Tarana)",
        artist: "Traditional · Monsoon Drut Tarana",
        form: "Drut Tarana",
        difficulty: "Level 6–8",
        raga: "Desh",
        thaat: "Khamaj",
        jati: "Audava-Sampurna",
        prahar: "Late Evening / Monsoon",
        vadi: "R",
        samvadi: "P",
        aroha: "Ṇ S R m P N Ṡ",
        avaroha: "Ṡ n D P m G R G Ṇ S",
        pakad: "R m P N Ṡ, n D P, m G R G Ṇ S",
        ragaSwaras: [0, 2, 4, 5, 7, 9, 10, 11],
        backingStyle: "tanpura_teentaal",
        bpm: 122,
        tanpuraTuning: "Pa",
        bars: [
            // Sthayi (Bars 0–7 · 2 Teentaal Avartans)
            [["R", 0.5, "Ta"], ["m", 0.5, "na"], ["P", 0.5, "de"], ["P", 0.5, "re"], ["N", 1, "na"], ["S'", 1, "aa"]],
            [["n", 1, "O"], ["D", 1, "da"], ["P", 1, "ni"], ["m", 1, "aa"]],
            [["G", 0.5, "Ta"], ["R", 0.5, "da"], ["G", 0.5, "re"], ["m", 0.5, "da"], ["P", 1, "ni"], ["m", 1, "aa"]],
            [["G", 1, "Dim"], ["R", 0.5, "ta"], ["G", 0.5, "na"], [".N", 1, "na"], ["S", 1, "aa"]],
            [[".P", 0.5, "Dir"], [".N", 0.5, "dir"], ["S", 1, "tom"], ["R", 0.5, "ta"], ["m", 0.5, "na"], ["P", 1, "na"]],
            [["m", 0.5, "Ta"], ["P", 0.5, "na"], ["N", 0.5, "de"], ["S'", 0.5, "re"], ["n", 1, "na"], ["D", 1, "aa"]],
            [["P", 1, "O"], ["m", 1, "da"], ["G", 1, "ni"], ["R", 1, "ta"]],
            [["G", 0.5, "na"], ["R", 0.5, "na"], [".N", 1, "de"], ["S", 2, "re"]],
            // Antara + Closing 3x Sam Tihai (Bars 8–15 · 2 Teentaal Avartans)
            [["m", 1, "Ya"], ["P", 1, "la"], ["N", 1, "li"], ["S'", 1, "aa"]],
            [["S'", 0.5, "ya"], ["R'", 0.5, "la"], ["G'", 1, "li"], ["R'", 1, "to-"], ["S'", 1, "m"]],
            [["n", 0.5, "Ta"], ["D", 0.5, "na"], ["P", 0.5, "de"], ["m", 0.5, "re"], ["G", 1, "na"], ["R", 1, "aa"]],
            [["R", 0.5, "Dir", "taan"], ["m", 0.5, "dir", "taan"], ["P", 0.5, "dir", "taan"], ["N", 0.5, "dir", "taan"], ["S'", 2, "tom"]],
            // 3x Tihai resolving squarely on final Bar 15 Sam
            [["n", 0.5, "Ta"], ["D", 0.5, "na"], ["P", 0.5, "de"], ["m", 0.5, "re"], ["G", 0.5, "na"], ["R", 0.5, "ta"], ["S", 1, "da"]],
            [["n", 0.5, "Ta"], ["D", 0.5, "na"], ["P", 0.5, "de"], ["m", 0.5, "re"], ["G", 0.5, "na"], ["R", 0.5, "ta"], ["S", 1, "da"]],
            [["n", 0.5, "Ta"], ["D", 0.5, "na"], ["P", 0.5, "de"], ["m", 0.5, "re"], ["G", 0.5, "na"], ["R", 0.5, "ta"], ["S", 1, "da"]],
            [["S", 4, "Tom"]]
        ]
    })
];

// Export alias matching `docs/VOCAL_ARCHITECTURE_PLAN.md`
export const VOCAL_SONG_LIBRARY = VOCAL_SONGS;

const VOCAL_SONG_BY_ID = new Map(VOCAL_SONGS.map((s) => [s.id, s]));

/** Returns a native Vocal repertoire song by ID (optionally transposed for `options`), or null. */
export function getVocalSongById(songId, options = null) {
    if (!songId) return null;
    const found = VOCAL_SONG_BY_ID.get(String(songId)) || null;
    if (!found) return null;
    return options ? resolveVocalSongForTonic(found, options) : found;
}

/** Returns all 8 native Vocal repertoire songs transposed to `{ saMidi, voiceType, tuning }`. */
export function getVocalSongsForTonic(options = {}) {
    return VOCAL_SONGS.map((s) => resolveVocalSongForTonic(s, options));
}
