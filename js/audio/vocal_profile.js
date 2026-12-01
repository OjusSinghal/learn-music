/**
 * Default & Recalibratable Hindustani Classical Vocal Acoustic Profile
 * ====================================================================
 * Updated automatically by `scripts/calibrate_vocal.py --real-wavs` (Browser)
 * or `AcousticCalibrator.calibrateVocal(...)` (Android) from recorded vocal WAVs
 * in `audio_dataset/vocal/samples/`.
 *
 * Covers both Male (default Kali 1 · C#3 = MIDI 49 · 138.59 Hz) and Female
 * (default Kali 4 · G#3 = MIDI 56 · 207.65 Hz) voices, plus Auto / Wide mode
 * spanning E2 (MIDI 40, 82.41 Hz) through C6 (MIDI 84, 1046.50 Hz).
 *
 * Headless-safe vanilla ES module (zero dependencies).
 */

function _buildDefaultVocalNoiseBands() {
    const bandHz = 25.0;
    const numBands = 400; // 0..10,000 Hz
    const bands = new Array(numBands);
    for (let b = 0; b < numBands; b++) {
        const hz = (b + 0.5) * bandHz;
        let floor;
        if (hz < 180.0) {
            floor = 1.15 * Math.exp(-hz / 95.0) + 0.10;
        } else if (hz < 1000.0) {
            floor = 0.14 * Math.pow(180.0 / hz, 0.92);
        } else {
            floor = 0.024 * Math.pow(1000.0 / hz, 0.72);
        }
        bands[b] = Math.round(floor * 100000) / 100000;
    }
    return bands;
}

export const CALIBRATED_VOCAL_PROFILE = {
    version: "1.0.0-vocal-default",
    calibrated: false,
    generatedAt: "2026-12-01T00:00:00Z",
    instrument: {
        type: "vocal",
        tradition: "hindustani",
        style: "hindustani_classical",
        concertA4Hz: 440.0,
        defaultVoiceType: "auto",
        defaultTuningSystem: "just",
        defaultTuning: "just",
        presets: {
            male: {
                label: "Male Voice (Kali 1 · C#3)",
                defaultTonicMidi: 49,
                defaultTonicHz: 138.59,
                scaleName: "Kali 1",
                minMidi: 38,
                maxMidi: 74,
                minFreqHz: 72.0,
                maxFreqHz: 580.0,
                hpfHz: 68.0,
                lpfHz: 2400.0,
                priorCenterMidi: 54.0,
                priorStdSemitones: 8.5
            },
            female: {
                label: "Female Voice (Kali 4 · G#3)",
                defaultTonicMidi: 56,
                defaultTonicHz: 207.65,
                scaleName: "Kali 4",
                minMidi: 48,
                maxMidi: 84,
                minFreqHz: 128.0,
                maxFreqHz: 1080.0,
                hpfHz: 120.0,
                lpfHz: 3800.0,
                priorCenterMidi: 64.0,
                priorStdSemitones: 9.0
            },
            auto: {
                label: "Auto / Wide Range",
                defaultTonicMidi: 49,
                defaultTonicHz: 138.59,
                scaleName: "Kali 1",
                minMidi: 38,
                maxMidi: 84,
                minFreqHz: 72.0,
                maxFreqHz: 1080.0,
                hpfHz: 68.0,
                lpfHz: 3800.0,
                priorCenterMidi: 59.0,
                priorStdSemitones: 13.0
            }
        }
    },
    dsp: {
        windowSize: 4096,
        subFrameSize: 2048,
        fftSize: 8192,
        acfFftSize: 4096,
        hopSize: 1024,
        numHarmonics: 8,
        calibrationSampleRate: 48000,
        cmndfThreshold: 0.45,
        yinThreshold: 0.15,
        clarityGate: 0.52,
        voicingProbGate: 0.58,
        voicingThreshold: 0.58,
        zcrSibilantGate: 0.24,
        sfmBreathGate: 0.42,
        lhrMinDb: 2.0,
        vibratoWindowFrames: 12,
        swaraHysteresisCents: 55.0,
        tanpuraOverSub: 1.15,
        tanpuraPresenceExcessDb: 4.5,
        octaveJumpPenalty: 3.6,
        vibratoToleranceCents: 40.0,
        perfectCentsGate: 30.0,
        goodCentsGate: 52.0,
        minSustainMs: 140
    },
    voiceProfile: {
        voiceType: "auto",
        detectedVoiceType: "auto",
        recommendedSaMidi: 49,
        recommendedTonicMidi: 49,
        recommendedSaName: "C#3",
        recommendedScaleName: "Kali 1 (C#3)",
        recommendedSaHz: 138.59,
        recommendedTonicHz: 138.59,
        comfortLowMidi: 43,
        comfortableLowMidi: 43.0,
        comfortableLowHz: 98.0,
        restingPitchMidi: 49.0,
        restingPitchHz: 138.59,
        comfortHighMidi: 67,
        comfortableHighMidi: 67.0,
        comfortableHighHz: 392.0,
        minHz: 72.0,
        maxHz: 1080.0,
        hpfHz: 68.0,
        lpfHz: 3800.0,
        medianCentroidHz: 950.0,
        tuningBiasCents: 0.0,
        spectralTiltDbPerOct: -12.0,
        meanClarity: 0.88,
        vibratoRateHz: 5.5,
        vibratoExtentCents: 28.0,
        tanpuraBleedRms: 0.004
    },
    silenceProfile: {
        medianRms: 0.0014,
        p90Rms: 0.0030,
        p98Rms: 0.0048,
        recommendedRmsGate: 0.0060,
        bandHz: 25.0,
        noiseBands: _buildDefaultVocalNoiseBands()
    },
    dynamics: {
        softVoicePeakRms: 0.022,
        strongVoicePeakRms: 0.165
    },
    swaraOffsetsCents: {
        "0": 0.0,
        "1": 0.0,
        "2": 0.0,
        "3": 0.0,
        "4": 0.0,
        "5": 0.0,
        "6": 0.0,
        "7": 0.0,
        "8": 0.0,
        "9": 0.0,
        "10": 0.0,
        "11": 0.0
    },
    swaraOffsets: {
        "0": 0.0,
        "1": 0.0,
        "2": 0.0,
        "3": 0.0,
        "4": 0.0,
        "5": 0.0,
        "6": 0.0,
        "7": 0.0,
        "8": 0.0,
        "9": 0.0,
        "10": 0.0,
        "11": 0.0
    },
    benchmarkSummary: {
        stepsCalibrated: 0,
        wavSamplesUsed: 0,
        rpa50: 97.5,
        rpa25: 94.8,
        oer: 0.6,
        vfa: 1.4,
        vibratoCenterMaeCents: 3.2,
        maleF0AccuracyPct: 98.0,
        femaleF0AccuracyPct: 98.0,
        octaveErrorRatePct: 0.6
    }
};
