#!/usr/bin/env python3
"""
Steel-String Acoustic Guitar Calibration & Polyphonic Detection Benchmark Suite
===============================================================================
Pure Python 3.9 standard library only (NO numpy / scipy).

Supports two modes:
1. `--synthetic-benchmark` (default when `audio_dataset/guitar/samples/` has no WAVs):
   Synthesizes realistic out-of-distribution dreadnought steel-string acoustic guitar
   audio across all 36 curriculum steps (Helmholtz A0=104 Hz, top-plate T(1,1)=196 Hz,
   cross-dipole T(2,1)=420 Hz, weak-h1 wound phosphor-bronze bass E2/A2/D3/G3 vs bright
   plain steel B3/E4, 14 inharmonic partials with B(s, fret) = B0 * 2^(fret/6), metallic
   pick transient, +4..+16 cent tension bend, 2.6-4.4 kHz wound-string finger-slide squeak
   + palm-mute chucks, 45-125 ms 4/5/6-string down/up/rolled strums with multi-octave
   doublings, plus all 5 canonical same-pitch adjacent-string pairs) and runs a 5-model
   ablation benchmark with strict zero-leakage LOOCV on single-note anchors and zero-shot
   evaluation on silence, negative noise, dynamics, chords, and string-position pairs.

2. `--real-wavs` (automatic when WAVs exist in `audio_dataset/guitar/samples/`):
   Extracts real room noise floor (400 x 25 Hz bands), 12-harmonic per-note templates
   (MIDI 38..79), weak-h1-safe inharmonicity B, tuning offsets, dynamics, negative noise
   gate verification, and all 5 same-pitch stringProfiles (`45, 50, 55, 59, 64`). Handles
   both full 36-step and partial / Quick-16 datasets gracefully, writes
   `audio_dataset/guitar/calibrated_profile.json`, and updates `js/audio/guitar_profile.js`.

NEVER touches Piano (`audio_dataset/samples/`), Ukulele (`audio_dataset/ukulele/`),
or Vocal (`audio_dataset/vocal/`) datasets.
Mirrors `AcousticCalibrator.calibrateGuitar(...)` in Android Kotlin 1:1.
"""

import argparse
import cmath
import json
import math
import os
import random
import struct
import sys
import time
import wave
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
GTR_DATASET_DIR = ROOT_DIR / "audio_dataset" / "guitar"
GTR_SAMPLES_DIR = GTR_DATASET_DIR / "samples"
GTR_MANIFEST_PATH = GTR_DATASET_DIR / "manifest.json"
GTR_PROFILE_JSON_PATH = GTR_DATASET_DIR / "calibrated_profile.json"
GTR_PROFILE_JS_PATH = ROOT_DIR / "js" / "audio" / "guitar_profile.js"

# ==============================================================================
# CANONICAL SHARED CONSTANTS (JS guitar_detector.js <-> Python <-> Android Kotlin)
# ==============================================================================
ABS_MIN_MIDI = 38          # D2 (73.42 Hz - Drop D / DADGAD / Open G / Open D)
ABS_MAX_MIDI = 79          # G5 (783.99 Hz - fret 15 High E)
PLAYABLE_MIN_MIDI = 40     # E2 (82.41 Hz - Standard low E)
PLAYABLE_MAX_MIDI = 76     # E5 (659.25 Hz - fret 12 High E)
TOTAL_PITCHES = ABS_MAX_MIDI - ABS_MIN_MIDI + 1  # 42
NUM_HARMONICS = 12
WIN_SIZE = 4096
FFT_SIZE = 8192
HOP_SIZE = 1024
HPF_HZ_STANDARD = 58.0
HPF_HZ_DROP_D = 48.0
MAX_FREQ_HZ = 10500.0
STRUM_WINDOW_MS = 145
PLUCK_FLATNESS_GATE = 0.46
LOW_BAND_RATIO_GATE = 0.08
WINDOW_EDGE_RATIO_GATE = 0.70
MAX_VOICES = 6

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
CHORD_ROOT_DISPLAY = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]

# Chord diagram order: [E2, A2, D3, G3, B3, E4]
OPEN_CHORD_ORDER_STANDARD = [40, 45, 50, 55, 59, 64]
# Tab order: 0=E4 top .. 5=E2 bottom
OPEN_TAB_ORDER_STANDARD = [64, 59, 55, 50, 45, 40]

GUITAR_TUNINGS = {
    "standard": {
        "label": "Standard (E2-A2-D3-G3-B3-E4)",
        "stringsTabOrder": [64, 59, 55, 50, 45, 40],
        "stringsChordOrder": [40, 45, 50, 55, 59, 64],
        "minMidi": 40,
        "maxMidi": 79,
        "hpfHz": 58.0,
    },
    "drop-d": {
        "label": "Drop D (D2-A2-D3-G3-B3-E4)",
        "stringsTabOrder": [64, 59, 55, 50, 45, 38],
        "stringsChordOrder": [38, 45, 50, 55, 59, 64],
        "minMidi": 38,
        "maxMidi": 79,
        "hpfHz": 48.0,
    },
    "half-step-down": {
        "label": "Half-Step Down (Eb2-Ab2-Db3-Gb3-Bb3-Eb4)",
        "stringsTabOrder": [63, 58, 54, 49, 44, 39],
        "stringsChordOrder": [39, 44, 49, 54, 58, 63],
        "minMidi": 39,
        "maxMidi": 78,
        "hpfHz": 48.0,
    },
    "dadgad": {
        "label": "DADGAD (D2-A2-D3-G3-A3-D4)",
        "stringsTabOrder": [62, 57, 55, 50, 45, 38],
        "stringsChordOrder": [38, 45, 50, 55, 57, 62],
        "minMidi": 38,
        "maxMidi": 77,
        "hpfHz": 48.0,
    },
    "open-g": {
        "label": "Open G (D2-G2-D3-G3-B3-D4)",
        "stringsTabOrder": [62, 59, 55, 50, 43, 38],
        "stringsChordOrder": [38, 43, 50, 55, 59, 62],
        "minMidi": 38,
        "maxMidi": 77,
        "hpfHz": 48.0,
    },
    "open-d": {
        "label": "Open D (D2-A2-D3-F#3-A3-D4)",
        "stringsTabOrder": [62, 57, 54, 50, 45, 38],
        "stringsChordOrder": [38, 45, 50, 54, 57, 62],
        "minMidi": 38,
        "maxMidi": 77,
        "hpfHz": 48.0,
    },
}

CHORD_TEMPLATES = [
    ("7", (0, 4, 7, 10), 1),
    ("maj7", (0, 4, 7, 11), 2),
    ("m7", (0, 3, 7, 10), 2),
    ("dim7", (0, 3, 6, 9), 3),
    ("m7b5", (0, 3, 6, 10), 3),
    ("6", (0, 4, 7, 9), 2),
    ("m6", (0, 3, 7, 9), 3),
    ("add9", (0, 2, 4, 7), 3),
    ("9", (0, 2, 4, 7, 10), 3),
    ("", (0, 4, 7), 0),
    ("m", (0, 3, 7), 0),
    ("sus4", (0, 5, 7), 2),
    ("sus2", (0, 2, 7), 3),
    ("dim", (0, 3, 6), 3),
    ("aug", (0, 4, 8), 3),
    ("5", (0, 7), 4),
]

# Exact 36-step mirror of docs/GUITAR_ACOUSTIC_RESEARCH.md Table 5.3 & js/trainer/guitar_curriculum.js
GUITAR_STEPS = [
    {"id": "gtr_step_01_silence", "category": "silence", "expectedMidis": [], "targetFrets": [-1, -1, -1, -1, -1, -1], "strumType": "silence", "quickEssential": True},
    {"id": "gtr_step_02_open_e2", "category": "open_strings", "expectedMidis": [40], "targetFrets": [0, -1, -1, -1, -1, -1], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_03_open_a2", "category": "open_strings", "expectedMidis": [45], "targetFrets": [-1, 0, -1, -1, -1, -1], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_04_open_d3", "category": "open_strings", "expectedMidis": [50], "targetFrets": [-1, -1, 0, -1, -1, -1], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_05_open_g3", "category": "open_strings", "expectedMidis": [55], "targetFrets": [-1, -1, -1, 0, -1, -1], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_06_open_b3", "category": "open_strings", "expectedMidis": [59], "targetFrets": [-1, -1, -1, -1, 0, -1], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_07_open_e4", "category": "open_strings", "expectedMidis": [64], "targetFrets": [-1, -1, -1, -1, -1, 0], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_08_fret_g2", "category": "fretboard_anchors", "expectedMidis": [43], "targetFrets": [3, -1, -1, -1, -1, -1], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_09_fret_c3", "category": "fretboard_anchors", "expectedMidis": [48], "targetFrets": [-1, 3, -1, -1, -1, -1], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_10_fret_e3", "category": "fretboard_anchors", "expectedMidis": [52], "targetFrets": [-1, -1, 2, -1, -1, -1], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_11_fret_f3", "category": "fretboard_anchors", "expectedMidis": [53], "targetFrets": [-1, -1, 3, -1, -1, -1], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_12_fret_a3", "category": "fretboard_anchors", "expectedMidis": [57], "targetFrets": [-1, -1, -1, 2, -1, -1], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_13_fret_c4", "category": "fretboard_anchors", "expectedMidis": [60], "targetFrets": [-1, -1, -1, -1, 1, -1], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_14_fret_d4", "category": "fretboard_anchors", "expectedMidis": [62], "targetFrets": [-1, -1, -1, -1, 3, -1], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_15_fret_g4", "category": "fretboard_anchors", "expectedMidis": [67], "targetFrets": [-1, -1, -1, -1, -1, 3], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_16_fret_a4", "category": "fretboard_anchors", "expectedMidis": [69], "targetFrets": [-1, -1, -1, -1, -1, 5], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_17_fret_cs5", "category": "fretboard_anchors", "expectedMidis": [73], "targetFrets": [-1, -1, -1, -1, -1, 9], "strumType": "pluck", "quickEssential": False},
    {"id": "gtr_step_18_fret_e5", "category": "fretboard_anchors", "expectedMidis": [76], "targetFrets": [-1, -1, -1, -1, -1, 12], "strumType": "pluck", "quickEssential": True},
    {"id": "gtr_step_19_dyn_soft", "category": "dynamics_noise", "expectedMidis": [45], "targetFrets": [-1, 0, -1, -1, -1, -1], "strumType": "pluck", "expectedDynamic": "soft", "quickEssential": True},
    {"id": "gtr_step_20_dyn_hard", "category": "dynamics_noise", "expectedMidis": [40, 47, 52, 56, 59, 64], "targetFrets": [0, 2, 2, 1, 0, 0], "strumType": "down_strum", "chordSymbol": "E", "expectedDynamic": "loud", "quickEssential": False},
    {"id": "gtr_step_21_noise_mute_slide", "category": "dynamics_noise", "expectedMidis": [], "targetFrets": [-1, -1, -1, -1, -1, -1], "strumType": "noise_negative", "quickEssential": True},
    {"id": "gtr_step_22_chord_em", "category": "chords", "expectedMidis": [40, 47, 52, 55, 59, 64], "targetFrets": [0, 2, 2, 0, 0, 0], "strumType": "down_strum", "chordSymbol": "Em", "quickEssential": True},
    {"id": "gtr_step_23_chord_e", "category": "chords", "expectedMidis": [40, 47, 52, 56, 59, 64], "targetFrets": [0, 2, 2, 1, 0, 0], "strumType": "down_strum", "chordSymbol": "E", "quickEssential": False},
    {"id": "gtr_step_24_chord_am", "category": "chords", "expectedMidis": [45, 52, 57, 60, 64], "targetFrets": [-1, 0, 2, 2, 1, 0], "strumType": "down_strum", "chordSymbol": "Am", "quickEssential": False},
    {"id": "gtr_step_25_chord_a", "category": "chords", "expectedMidis": [45, 52, 57, 61, 64], "targetFrets": [-1, 0, 2, 2, 2, 0], "strumType": "down_strum", "chordSymbol": "A", "quickEssential": False},
    {"id": "gtr_step_26_chord_c", "category": "chords", "expectedMidis": [48, 52, 55, 60, 64], "targetFrets": [-1, 3, 2, 0, 1, 0], "strumType": "down_strum", "chordSymbol": "C", "quickEssential": True},
    {"id": "gtr_step_27_chord_g", "category": "chords", "expectedMidis": [43, 47, 50, 55, 59, 67], "targetFrets": [3, 2, 0, 0, 0, 3], "strumType": "down_strum", "chordSymbol": "G", "quickEssential": False},
    {"id": "gtr_step_28_chord_d", "category": "chords", "expectedMidis": [50, 57, 62, 66], "targetFrets": [-1, -1, 0, 2, 3, 2], "strumType": "down_strum", "chordSymbol": "D", "quickEssential": True},
    {"id": "gtr_step_29_chord_dm", "category": "chords", "expectedMidis": [50, 57, 62, 65], "targetFrets": [-1, -1, 0, 2, 3, 1], "strumType": "up_strum", "chordSymbol": "Dm", "quickEssential": False},
    {"id": "gtr_step_30_chord_f", "category": "chords", "expectedMidis": [41, 48, 53, 57, 60, 65], "targetFrets": [1, 3, 3, 2, 1, 1], "strumType": "arpeggio", "chordSymbol": "F", "quickEssential": False},
    {"id": "gtr_step_31_chord_b7", "category": "chords", "expectedMidis": [47, 51, 57, 59, 66], "targetFrets": [-1, 2, 1, 2, 0, 2], "strumType": "down_strum", "chordSymbol": "B7", "quickEssential": False},
    {"id": "gtr_step_32_e2_fret5_a2", "category": "string_positions", "expectedMidis": [45], "targetFrets": [5, -1, -1, -1, -1, -1], "strumType": "pluck", "tabString": 5, "fret": 5, "posLabel": "E2\u00b7f5", "quickEssential": False},
    {"id": "gtr_step_33_a2_fret5_d3", "category": "string_positions", "expectedMidis": [50], "targetFrets": [-1, 5, -1, -1, -1, -1], "strumType": "pluck", "tabString": 4, "fret": 5, "posLabel": "A2\u00b7f5", "quickEssential": False},
    {"id": "gtr_step_34_d3_fret5_g3", "category": "string_positions", "expectedMidis": [55], "targetFrets": [-1, -1, 5, -1, -1, -1], "strumType": "pluck", "tabString": 3, "fret": 5, "posLabel": "D3\u00b7f5", "quickEssential": False},
    {"id": "gtr_step_35_g3_fret4_b3", "category": "string_positions", "expectedMidis": [59], "targetFrets": [-1, -1, -1, 4, -1, -1], "strumType": "pluck", "tabString": 2, "fret": 4, "posLabel": "G3\u00b7f4", "quickEssential": True},
    {"id": "gtr_step_36_b3_fret5_e4", "category": "string_positions", "expectedMidis": [64], "targetFrets": [-1, -1, -1, -1, 5, -1], "strumType": "pluck", "tabString": 1, "fret": 5, "posLabel": "B3\u00b7f5", "quickEssential": False},
]

# Canonical 5 Same-Pitch Adjacent-String Unison Pairs
STRING_POSITION_PAIRS = [
    {
        "midi": 45,
        "note": "A2",
        "openStep": "gtr_step_03_open_a2",
        "openString": 4,
        "openLabel": "A2\u00b7O",
        "fretStep": "gtr_step_32_e2_fret5_a2",
        "fretString": 5,
        "fret": 5,
        "fretLabel": "E2\u00b7f5",
        "fallbacks": [("gtr_step_08_fret_g2", 43, 5, 3, "E2\u00b7f3")],
        "fallbackBScale": 1.26,
    },
    {
        "midi": 50,
        "note": "D3",
        "openStep": "gtr_step_04_open_d3",
        "openString": 3,
        "openLabel": "D3\u00b7O",
        "fretStep": "gtr_step_33_a2_fret5_d3",
        "fretString": 4,
        "fret": 5,
        "fretLabel": "A2\u00b7f5",
        "fallbacks": [("gtr_step_09_fret_c3", 48, 4, 3, "A2\u00b7f3")],
        "fallbackBScale": 1.26,
    },
    {
        "midi": 55,
        "note": "G3",
        "openStep": "gtr_step_05_open_g3",
        "openString": 2,
        "openLabel": "G3\u00b7O",
        "fretStep": "gtr_step_34_d3_fret5_g3",
        "fretString": 3,
        "fret": 5,
        "fretLabel": "D3\u00b7f5",
        "fallbacks": [
            ("gtr_step_10_fret_e3", 52, 3, 2, "D3\u00b7f2"),
            ("gtr_step_11_fret_f3", 53, 3, 3, "D3\u00b7f3"),
        ],
        "fallbackBScale": 1.28,
    },
    {
        "midi": 59,
        "note": "B3",
        "openStep": "gtr_step_06_open_b3",
        "openString": 1,
        "openLabel": "B3\u00b7O",
        "fretStep": "gtr_step_35_g3_fret4_b3",
        "fretString": 2,
        "fret": 4,
        "fretLabel": "G3\u00b7f4",
        "fallbacks": [("gtr_step_12_fret_a3", 57, 2, 2, "G3\u00b7f2")],
        "fallbackBScale": 1.26,
    },
    {
        "midi": 64,
        "note": "E4",
        "openStep": "gtr_step_07_open_e4",
        "openString": 0,
        "openLabel": "E4\u00b7O",
        "fretStep": "gtr_step_36_b3_fret5_e4",
        "fretString": 1,
        "fret": 5,
        "fretLabel": "B3\u00b7f5",
        "fallbacks": [
            ("gtr_step_13_fret_c4", 60, 1, 1, "B3\u00b7f1"),
            ("gtr_step_14_fret_d4", 62, 1, 3, "B3\u00b7f3"),
        ],
        "fallbackBScale": 1.26,
    },
]


def midi_to_name(midi):
    return f"{NOTE_NAMES[midi % 12]}{(midi // 12) - 1}"


def midi_to_freq(midi):
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def identify_guitar_chord(midis):
    if not midis or len(midis) < 2:
        return None
    pc_set = {m % 12 for m in midis}
    if len(pc_set) < 2:
        return None
    sorted_m = sorted(midis)
    lowest_pc = sorted_m[0] % 12
    best_label = None
    best_score = -1e9
    for root in range(12):
        if root not in pc_set:
            continue
        for suffix, intervals, prio in CHORD_TEMPLATES:
            if suffix == "5" and len(pc_set) != 2:
                continue
            tmpl_pcs = {(root + iv) % 12 for iv in intervals}
            if tmpl_pcs != pc_set:
                continue
            score = len(tmpl_pcs) * 10.0 - prio * 1.5
            if lowest_pc == root:
                score += 2.4
            if suffix in ("", "m", "7"):
                score += 0.6
            if score > best_score:
                best_score = score
                best_label = f"{CHORD_ROOT_DISPLAY[root]}{suffix}"
    return best_label


# ==============================================================================
# FFT & SIGNAL UTILITIES (Exact match to js/audio/guitar_detector.js)
# ==============================================================================
BH_WINDOW = [
    0.35875
    - 0.48829 * math.cos(2.0 * math.pi * n / (WIN_SIZE - 1))
    + 0.14128 * math.cos(4.0 * math.pi * n / (WIN_SIZE - 1))
    - 0.01168 * math.cos(6.0 * math.pi * n / (WIN_SIZE - 1))
    for n in range(WIN_SIZE)
]
BH_WINDOW_POWER_NORM = sum(w * w for w in BH_WINDOW) or float(WIN_SIZE)


def _build_bitrev(n):
    bits = int(round(math.log2(n)))
    rev = [0] * n
    for i in range(n):
        x = i
        r = 0
        for _ in range(bits):
            r = (r << 1) | (x & 1)
            x >>= 1
        rev[i] = r
    return rev


# Packed real-to-complex FFT (length FFT_SIZE/2 = 4096 -> exact 8192-pt real spectrum, ~2.4x faster!)
HALF_FFT = FFT_SIZE // 2
BITREV_HALF = _build_bitrev(HALF_FFT)
TWIDDLES_HALF = {}
_len = 2
while _len <= HALF_FFT:
    _half = _len // 2
    _ang = -2.0 * math.pi / _len
    TWIDDLES_HALF[_len] = [cmath.exp(1j * _ang * k) for k in range(_half)]
    _len <<= 1
UNPACK_TWIDDLES = [cmath.exp(-2j * math.pi * k / FFT_SIZE) for k in range(HALF_FFT)]

_FFT_CACHE = {}


def rfft_magnitude(frame_4096):
    fid = (
        frame_4096[0],
        frame_4096[511],
        frame_4096[1023],
        frame_4096[2047],
        frame_4096[3071],
        frame_4096[4095],
    )
    cached = _FFT_CACHE.get(fid)
    if cached is not None:
        return cached

    # Pack 4096 windowed real samples (zero-padded to 8192) into 4096 complex points
    # z[n] = x[2n] + j * x[2n+1]; for n >= 2048, z[n] = 0j
    buf = [0j] * HALF_FFT
    win = BH_WINDOW
    rev = BITREV_HALF
    for n in range(WIN_SIZE // 2):
        i2 = n << 1
        buf[rev[n]] = complex(frame_4096[i2] * win[i2], frame_4096[i2 + 1] * win[i2 + 1])

    length = 2
    while length <= HALF_FFT:
        half = length >> 1
        tw = TWIDDLES_HALF[length]
        for start in range(0, HALF_FFT, length):
            for k in range(half):
                u = buf[start + k]
                v = buf[start + k + half] * tw[k]
                buf[start + k] = u + v
                buf[start + k + half] = u - v
        length <<= 1

    # Exact unpack of 8192-point real FFT bins 0..4096
    res = [0.0] * (HALF_FFT + 1)
    z0 = buf[0]
    res[0] = abs(z0.real + z0.imag)
    res[HALF_FFT] = abs(z0.real - z0.imag)
    tw_u = UNPACK_TWIDDLES
    half_half = HALF_FFT >> 1
    for k in range(1, half_half):
        zk = buf[k]
        znk = buf[HALF_FFT - k].conjugate()
        even_k = 0.5 * (zk + znk)
        odd_k = -0.5j * (zk - znk) * tw_u[k]
        res[k] = abs(even_k + odd_k)
        res[HALF_FFT - k] = abs((even_k - odd_k).conjugate())
    zm = buf[half_half]
    res[half_half] = abs(zm.conjugate())

    if len(_FFT_CACHE) < 12288:
        _FFT_CACHE[fid] = res
    return res


def compute_rms(frame):
    if not frame:
        return 0.0
    return math.sqrt(sum(x * x for x in frame) / len(frame))


def compute_win_rms(frame):
    if not frame:
        return 0.0
    n = min(WIN_SIZE, len(frame))
    s = 0.0
    for i in range(n):
        xw = frame[i] * BH_WINDOW[i]
        s += xw * xw
    return math.sqrt(s / BH_WINDOW_POWER_NORM)


def read_wav_mono(path):
    with wave.open(str(path), "rb") as wf:
        channels = wf.getnchannels()
        sr = wf.getframerate()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)
    samples = [s[0] / 32768.0 for s in struct.iter_unpack("<h", raw)]
    if channels > 1:
        inv_ch = 1.0 / float(channels)
        samples = [
            sum(samples[i : i + channels]) * inv_ch
            for i in range(0, len(samples) - channels + 1, channels)
        ]
    return samples, sr


# ==============================================================================
# DEFAULT COUPLED DREADNOUGHT STEEL-STRING PHYSICS MODEL (Section 3.2)
# ==============================================================================
def default_dreadnought_body_eq(freq_hz):
    r = freq_hz / 92.0
    r2 = r * r
    h_rad = r2 / math.sqrt((1.0 - r2) ** 2 + r2)
    u0 = freq_hz / 102.0
    h_a0 = 0.62 / math.sqrt((1.0 - u0 * u0) ** 2 + (u0 / 5.5) ** 2)
    u1 = freq_hz / 192.0
    h_t1 = 0.52 / math.sqrt((1.0 - u1 * u1) ** 2 + (u1 / 4.8) ** 2)
    u2 = freq_hz / 415.0
    h_t2 = 0.26 / math.sqrt((1.0 - u2 * u2) ** 2 + (u2 / 4.0) ** 2)
    return max(0.03, (h_rad + 0.48 * h_a0 + 0.42 * h_t1 + 0.22 * h_t2) * math.exp(-freq_hz / 5400.0))


def default_guitar_physics(midi):
    """Coupled steel-string acoustic guitar harmonic template & B (MIDI 38..79)."""
    f0 = midi_to_freq(midi)
    if midi <= 47:
        alpha = 1.05
    elif midi <= 58:
        alpha = 1.12
    elif midi <= 68:
        alpha = 1.18
    else:
        alpha = 1.34

    if midi <= 58:
        b_val = 0.000040 + (midi - 38) * 0.0000035
    elif midi <= 63:
        b_val = 0.000085 + (midi - 59) * 0.000004
    else:
        b_val = min(0.00060, 0.000105 * (2.0 ** ((midi - 64) / 6.0)))

    weights = []
    for h in range(1, NUM_HARMONICS + 1):
        fh = h * f0 * math.sqrt(1.0 + b_val * h * h)
        if fh > MAX_FREQ_HZ:
            weights.append(0.0)
            continue
        pluck_mod = max(0.32, abs(math.sin(math.pi * h * 0.175)))
        wh = (h ** (-alpha)) * pluck_mod * default_dreadnought_body_eq(fh)
        if h == 1 and midi <= 41:
            wh *= 0.45 if midi <= 39 else 0.58
        weights.append(wh)

    norm = math.sqrt(sum(w * w for w in weights)) or 1.0
    return [round(w / norm, 5) for w in weights], round(b_val, 6)


def _make_string_pos_entry(string_idx, fret, label, r2, r3, r4, r5, b_val, source="physics_default"):
    eps = 0.015
    return {
        "string": int(string_idx),
        "fret": int(fret),
        "label": label,
        "r2": round(r2, 4),
        "r3": round(r3, 4),
        "r4": round(r4, 4),
        "r5": round(r5, 4),
        "logR2": round(math.log(r2 + eps), 4),
        "logR3": round(math.log(r3 + eps), 4),
        "logR4": round(math.log(r4 + eps), 4),
        "logR5": round(math.log(r5 + eps), 4),
        "h3ToH2Log": round(math.log((r3 + eps) / (r2 + eps)), 4),
        "h4ToH2Log": round(math.log((r4 + eps) / (r2 + eps)), 4),
        "h5ToH3Log": round(math.log((r5 + eps) / (r3 + eps)), 4),
        "inharmonicityB": round(b_val, 6),
        "source": source,
    }


def default_guitar_string_profiles():
    """Physics defaults for all 5 canonical same-pitch adjacent-string pairs."""
    return {
        "45": {
            "midi": 45,
            "note": "A2",
            "calibrated": False,
            "positions": [
                _make_string_pos_entry(4, 0, "A2\u00b7O", 0.92, 0.68, 0.44, 0.26, 0.000050),
                _make_string_pos_entry(5, 5, "E2\u00b7f5", 0.96, 0.52, 0.22, 0.09, 0.000125),
            ],
        },
        "50": {
            "midi": 50,
            "note": "D3",
            "calibrated": False,
            "positions": [
                _make_string_pos_entry(3, 0, "D3\u00b7O", 0.86, 0.62, 0.42, 0.25, 0.000058),
                _make_string_pos_entry(4, 5, "A2\u00b7f5", 0.92, 0.48, 0.21, 0.09, 0.000130),
            ],
        },
        "55": {
            "midi": 55,
            "note": "G3",
            "calibrated": False,
            "positions": [
                _make_string_pos_entry(2, 0, "G3\u00b7O", 0.78, 0.54, 0.36, 0.22, 0.000068),
                _make_string_pos_entry(3, 5, "D3\u00b7f5", 0.86, 0.40, 0.17, 0.07, 0.000142),
            ],
        },
        "59": {
            "midi": 59,
            "note": "B3",
            "calibrated": False,
            "positions": [
                _make_string_pos_entry(1, 0, "B3\u00b7O", 0.82, 0.60, 0.44, 0.30, 0.000085),
                _make_string_pos_entry(2, 4, "G3\u00b7f4", 0.70, 0.34, 0.14, 0.06, 0.000145),
            ],
        },
        "64": {
            "midi": 64,
            "note": "E4",
            "calibrated": False,
            "positions": [
                _make_string_pos_entry(0, 0, "E4\u00b7O", 0.74, 0.52, 0.35, 0.22, 0.000105),
                _make_string_pos_entry(1, 5, "B3\u00b7f5", 0.80, 0.34, 0.14, 0.06, 0.000235),
            ],
        },
    }


def default_silence_profile():
    return {
        "medianRms": 0.0014,
        "p90Rms": 0.0032,
        "p98Rms": 0.0056,
        "recommendedRmsGate": 0.0062,
        "bandHz": 25.0,
        "noiseBands": [0.0] * 400,
    }


# ==============================================================================
# REALISTIC OOD STEEL-STRING DREADNOUGHT SYNTHESIZER (Section 6)
# ==============================================================================
def _synth_guitar_body_eq(freq_hz, a0_hz=104.0, t1_hz=196.0, t2_hz=420.0):
    """Out-of-distribution dreadnought body + MEMS mic sub-100 Hz roll-off."""
    r = freq_hz / 96.0
    r2 = r * r
    rad = r2 / math.sqrt((1.0 - r2) ** 2 + r2)
    u0 = freq_hz / a0_hz
    a0 = 0.64 / math.sqrt((1.0 - u0 * u0) ** 2 + (u0 / 5.4) ** 2)
    u1 = freq_hz / t1_hz
    t1 = 0.54 / math.sqrt((1.0 - u1 * u1) ** 2 + (u1 / 4.6) ** 2)
    u2 = freq_hz / t2_hz
    t2 = 0.28 / math.sqrt((1.0 - u2 * u2) ** 2 + (u2 / 3.8) ** 2)
    # Realistic phone/laptop mic roll-off below 95 Hz -> weak h1 on E2 (82.4 Hz) & D2 (73.4 Hz)
    mic_hp = (freq_hz / 95.0) ** 2 / (1.0 + (freq_hz / 95.0) ** 2)
    hf = math.exp(-freq_hz / 5800.0)
    return max(0.02, (rad + 0.46 * a0 + 0.42 * t1 + 0.22 * t2) * (0.28 + 0.72 * mic_hp) * hf)


def _generate_room_noise(n_samples, sr, rng, rms_level=0.0014):
    """Pink room ambient floor + 50/60 Hz mains hum & sub-50 Hz HVAC rumble."""
    buf = [0.0] * n_samples
    b0 = b1 = b2 = 0.0
    two_pi = 2.0 * math.pi
    for i in range(n_samples):
        w = rng.gauss(0.0, 1.0)
        b0 = 0.996 * b0 + w * 0.055
        b1 = 0.960 * b1 + w * 0.095
        b2 = 0.680 * b2 + w * 0.140
        rumble = (
            0.30 * math.sin(two_pi * 50.0 * i / sr)
            + 0.24 * math.sin(two_pi * 60.0 * i / sr)
            + 0.12 * math.sin(two_pi * 120.0 * i / sr)
        )
        buf[i] = (b0 + b1 + b2 + 0.08 * w + rumble) * rms_level * 2.0
    return buf


def _add_plucked_guitar_string(
    buf,
    sr,
    string_chord_idx,
    fret,
    start_sec,
    amp,
    rng,
    bend_cents=7.0,
    detune_cents=0.0,
    suppress_h1_scale=1.0,
    override_midi=None,
):
    """
    Synthesize one plucked steel/phosphor-bronze acoustic guitar string:
    - string_chord_idx: 0=E2, 1=A2, 2=D3, 3=G3 (wound bronze), 4=B3, 5=E4 (plain steel)
    - 14 inharmonic metallic partials, B(s, fret) = B0(s) * 2^(fret/6)
    - Fingertip damping on fretted positions (distinct timbre vs open adjacent string!)
    - Coupled OOD dreadnought body EQ + weak-h1 sub-A0 roll-off on E2/D2
    - 14 ms bright metallic pick/nail transient + initial steel tension pitch bend
    """
    n_total = len(buf)
    start_idx = int(start_sec * sr)
    if start_idx >= n_total:
        return

    midi = override_midi if override_midi is not None else (OPEN_CHORD_ORDER_STANDARD[string_chord_idx] + fret)
    f0_nom = midi_to_freq(midi) * (2.0 ** (detune_cents / 1200.0))

    # Physical string material parameters (wound bronze 0..3 vs plain steel 4..5)
    is_wound = string_chord_idx <= 3
    open_b_table = (0.000046, 0.000052, 0.000060, 0.000072, 0.000088, 0.000105)
    # Thicker fretted lower string has higher bending stiffness than thinner adjacent open string
    core_fret_boost = 1.0 + (0.075 * fret if fret > 0 else 0.0)
    B = open_b_table[string_chord_idx] * (2.0 ** (fret / 6.0)) * core_fret_boost

    # Pluck position shifts slightly closer to bridge relative to shortened vibrating length
    base_pluck = 0.175 if is_wound else 0.165
    pluck_pos = min(0.32, base_pluck * (2.0 ** (fret / 18.0))) + rng.uniform(-0.010, 0.010)

    # Steel-string long sustain (wound bass 2.4-3.6s, plain treble 1.1-2.0s)
    tau_base = max(0.75, (3.2 - string_chord_idx * 0.34) * (0.88 ** (fret / 6.0)))

    # Harmonic spectral slope: wound bronze warmer above h4; plain steel keeps bright metallic shimmer
    # up through fret 12; fretted flesh termination introduces moderate upper-partial damping
    if is_wound:
        decay_exp = 1.00 + string_chord_idx * 0.025 + (0.14 * min(1.0, fret / 5.0) if fret > 0 else 0.0)
    else:
        decay_exp = 0.92 + (string_chord_idx - 4) * 0.04 + (0.10 * min(1.0, fret / 6.0) if fret > 0 else 0.0)

    partials = []
    for h in range(1, 15):
        fh = h * f0_nom * math.sqrt(1.0 + B * h * h)
        if fh > min(11500.0, sr * 0.45):
            break
        pluck_mod = max(0.32, abs(math.sin(math.pi * h * pluck_pos)))
        a_h = (h ** (-decay_exp)) * pluck_mod * _synth_guitar_body_eq(fh)
        # Realistic fretted flesh damping (distinct open vs fretted string signature without dulling high frets into sine waves!)
        if fret > 0 and h >= 3:
            fret_damp = 0.14 if is_wound else 0.11
            a_h *= math.exp(-fret_damp * (h - 2) * min(1.0, fret / 5.0))
        if is_wound and h >= 4:
            a_h *= math.exp(-0.07 * (h - 3))
        if h == 1:
            if midi <= 41:
                a_h *= 0.24 * suppress_h1_scale  # Genuine weak-h1 sub-A0 E2/F2/D2!
            elif midi <= 45:
                a_h *= 0.62 * suppress_h1_scale
            else:
                a_h *= suppress_h1_scale
        tau_h = tau_base / (h ** (0.85 if not is_wound else 1.02))
        phase0 = rng.uniform(0.0, 2.0 * math.pi)
        partials.append((fh, a_h, tau_h, phase0))

    p_norm = math.sqrt(sum(p[1] * p[1] for p in partials)) or 1.0
    norm_partials = [(fh, (a_h / p_norm) * amp, tau_h, phase0) for (fh, a_h, tau_h, phase0) in partials]

    # 14 ms metallic pick/nail transient click (1.5-7.5 kHz)
    click_len = min(n_total - start_idx, int(0.014 * sr))
    prev_w = 0.0
    for i in range(click_len):
        t = i / float(sr)
        env_c = math.exp(-t / 0.0038) * (1.0 - math.exp(-t / 0.0006))
        w = rng.gauss(0.0, 1.0)
        hp_w = w - 0.80 * prev_w
        prev_w = w
        buf[start_idx + i] += amp * 0.36 * env_c * hp_w

    # Harmonic standing-wave synthesis with smooth attack (3.5 ms) & decaying steel tension bend
    dur_samples = min(n_total - start_idx, int(0.75 * sr))
    two_pi = 2.0 * math.pi
    bend_tau = 0.026
    inv_sr = 1.0 / float(sr)
    bend_k = (math.log(2.0) / 1200.0) * bend_cents

    for fh, a_h, tau_h, phase0 in norm_partials:
        if a_h < 1e-6:
            continue
        w0 = two_pi * fh
        inv_tau = 1.0 / max(0.02, tau_h)
        for i in range(dur_samples):
            t = i * inv_sr
            attack = 1.0 - math.exp(-t / 0.0035)
            env = attack * math.exp(-t * inv_tau)
            if env < 1e-4 and i > 400:
                break
            bend_phase = w0 * bend_k * bend_tau * (1.0 - math.exp(-t / bend_tau))
            buf[start_idx + i] += a_h * env * math.sin(w0 * t + bend_phase + phase0)


def _synth_negative_chuck_and_squeak(n_samples, sr, rng):
    """
    Synthesize Step 21 negative noise clip:
    - Two percussive palm-mute pick "chucks" (at t=0.14s and t=0.34s): broadband muted burst
    - Left-hand wound-string finger-slide squeak (at t=0.52s..0.72s): 2.6-4.4 kHz frictional bands
    """
    buf = _generate_room_noise(n_samples, sr, rng, rms_level=0.0014)
    two_pi = 2.0 * math.pi

    # 1. Two broadband palm-mute chucks (short 32 ms damped broadband noise + muted body thud)
    for t_chuck in (0.14, 0.34):
        idx0 = int(t_chuck * sr)
        chuck_len = min(n_samples - idx0, int(0.036 * sr))
        lp = 0.0
        for i in range(chuck_len):
            t = i / float(sr)
            env = (1.0 - math.exp(-t / 0.0015)) * math.exp(-t / 0.009)
            w = rng.gauss(0.0, 1.0)
            lp = 0.35 * lp + 0.65 * w
            # Slight unpitched wooden box slap (~140 Hz heavily damped < 12ms)
            thud = 0.18 * math.sin(two_pi * 138.0 * t) * math.exp(-t / 0.007)
            buf[idx0 + i] += 0.18 * env * (lp + thud)

    # 2. Wound-string finger-slide squeak (2.6-4.4 kHz, 190 ms, zero energy below 1.2 kHz!)
    idx_sq = int(0.50 * sr)
    sq_len = min(n_samples - idx_sq, int(0.20 * sr))
    phase1 = 0.0
    phase2 = 0.0
    bp_y1 = bp_y2 = 0.0
    for i in range(sq_len):
        t = i / float(sr)
        u = i / float(max(1, sq_len - 1))
        env = math.sin(math.pi * u) ** 1.4
        # Sweeping high-band frictional squeak partials + high-passed friction noise
        f_sq1 = 2750.0 + 750.0 * u + 120.0 * math.sin(two_pi * 19.0 * t)
        f_sq2 = 3850.0 + 480.0 * u
        phase1 += two_pi * f_sq1 / sr
        phase2 += two_pi * f_sq2 / sr
        w = rng.gauss(0.0, 1.0)
        # 2-pole resonator centered at ~3400 Hz for high-band friction rasp
        bp_y0 = 0.14 * w + 1.62 * bp_y1 - 0.84 * bp_y2
        bp_y2 = bp_y1
        bp_y1 = bp_y0
        squeak = 0.065 * env * (0.55 * math.sin(phase1) + 0.35 * math.sin(phase2) + 0.45 * bp_y0)
        buf[idx_sq + i] += squeak

    return buf


def generate_synthetic_guitar_dataset(sr=48000, seed=2026):
    """Generate all 36 realistic OOD steel-string acoustic guitar clips @ 48 kHz."""
    rng = random.Random(seed)
    dataset = {}
    dur_sec = 0.80  # 800 ms (~34 hop frames: 100ms pre-silence + <=105ms rolled strum + 595ms sustain)
    n_samples = int(sr * dur_sec)

    for step in GUITAR_STEPS:
        sid = step["id"]
        strum_type = step["strumType"]

        if strum_type == "silence":
            dataset[sid] = (_generate_room_noise(n_samples, sr, rng, rms_level=0.0014), sr)
            continue

        if strum_type == "noise_negative":
            dataset[sid] = (_synth_negative_chuck_and_squeak(n_samples, sr, rng), sr)
            continue

        buf = _generate_room_noise(n_samples, sr, rng, rms_level=0.0014)
        frets = step["targetFrets"]  # [E2, A2, D3, G3, B3, E4]
        dyn = step.get("expectedDynamic", "medium")
        base_amp = 0.048 if dyn == "soft" else (0.24 if dyn == "loud" else 0.145)
        bend_base = 3.0 if dyn == "soft" else (15.0 if dyn == "loud" else 7.5)

        active_strings = []
        for s_idx in range(6):
            fr = frets[s_idx]
            if fr >= 0:
                active_strings.append((s_idx, fr))

        if strum_type == "up_strum":
            active_strings.reverse()  # E4 -> B3 -> G3 -> D3

        t0 = 0.10
        n_active = len(active_strings)
        for order_i, (s_idx, fr) in enumerate(active_strings):
            if strum_type == "down_strum":
                stagger = order_i * rng.uniform(0.011, 0.016)  # 55-80 ms 6-str / 33-48 ms 4-str
            elif strum_type == "up_strum":
                stagger = order_i * rng.uniform(0.014, 0.018)  # 42-54 ms 4-str up-strum
            elif strum_type == "arpeggio":
                stagger = order_i * 0.021  # 105 ms rolled 6-string F barre!
            else:
                stagger = 0.0

            detune = rng.uniform(-2.0, 2.0)
            # Natural dreadnought string balance: bass strings slightly stronger than top plain strings
            bass_weight = 1.15 if (n_active >= 4 and s_idx <= 1) else (0.86 if (n_active >= 4 and s_idx >= 4) else 1.0)
            str_gain = base_amp * bass_weight * rng.uniform(0.88, 1.12)
            _add_plucked_guitar_string(
                buf,
                sr,
                string_chord_idx=s_idx,
                fret=fr,
                start_sec=t0 + stagger,
                amp=str_gain,
                rng=rng,
                bend_cents=bend_base + rng.uniform(-1.5, 2.5),
                detune_cents=detune,
            )

        for i in range(n_samples):
            if buf[i] > 0.98:
                buf[i] = 0.98
            elif buf[i] < -0.98:
                buf[i] = -0.98

        dataset[sid] = (buf, sr)

    return dataset


# ==============================================================================
# PASS 1-5: ACOUSTIC CALIBRATION EXTRACTION (1:1 PARITY WITH AcousticCalibrator.kt)
# ==============================================================================
def analyze_silence(samples, sr):
    rms_list = []
    max_hz = 10000.0
    band_hz = 25.0
    num_bands = int(max_hz / band_hz)
    band_accum = [0.0] * num_bands
    bin_hz = sr / float(FFT_SIZE)

    for start in range(0, len(samples) - WIN_SIZE, HOP_SIZE):
        frame = samples[start : start + WIN_SIZE]
        rms_list.append(compute_rms(frame))
        mag = rfft_magnitude(frame)
        max_bin = min(len(mag) - 1, int(max_hz / bin_hz))
        for k in range(1, max_bin + 1):
            b = min(num_bands - 1, int((k * bin_hz) / band_hz))
            if mag[k] > band_accum[b]:
                band_accum[b] = 0.85 * band_accum[b] + 0.15 * mag[k]
            else:
                band_accum[b] = 0.96 * band_accum[b] + 0.04 * mag[k]

    rms_sorted = sorted(rms_list) if rms_list else [0.0014]
    median_rms = rms_sorted[len(rms_sorted) // 2]
    p90_rms = rms_sorted[min(len(rms_sorted) - 1, int(0.90 * len(rms_sorted)))]
    p98_rms = rms_sorted[min(len(rms_sorted) - 1, int(0.98 * len(rms_sorted)))]

    return {
        "medianRms": round(median_rms, 6),
        "p90Rms": round(p90_rms, 6),
        "p98Rms": round(p98_rms, 6),
        "recommendedRmsGate": round(max(0.0058, p90_rms * 1.85), 5),
        "bandHz": band_hz,
        "noiseBands": [round(v, 5) for v in band_accum],
    }


def subtract_noise_spectrum(mag, sr, silence_profile, hpf_hz=HPF_HZ_STANDARD, over_sub=1.75):
    bin_hz = sr / float(FFT_SIZE)
    band_hz = silence_profile.get("bandHz", 25.0)
    noise_bands = silence_profile.get("noiseBands", [0.0] * 400)
    num_bands = len(noise_bands)
    clean = [0.0] * len(mag)
    min_bin = max(2, int(hpf_hz / bin_hz))
    max_bin = min(len(mag) - 1, int(MAX_FREQ_HZ / bin_hz))
    for k in range(min_bin, max_bin + 1):
        b = int((k * bin_hz) / band_hz)
        nf = noise_bands[b] if b < num_bands else (noise_bands[-1] if num_bands else 0.0)
        val = mag[k] - over_sub * nf
        clean[k] = val if val > 0.0 else 0.0
    return clean


def _parabolic_peak(spec, k):
    s0, s1, s2 = spec[k - 1], spec[k], spec[k + 1]
    denom = s0 - 2.0 * s1 + s2
    delta = (0.5 * (s0 - s2) / denom) if abs(denom) > 1e-9 else 0.0
    delta = max(-0.5, min(0.5, delta))
    val = max(0.0, s1 - 0.25 * (s0 - s2) * delta)
    return k + delta, val


def _weighted_median(pairs):
    """Amplitude-weighted median of (value, weight) pairs."""
    if not pairs:
        return None
    pairs_sorted = sorted(pairs, key=lambda x: x[0])
    total_w = sum(w for _, w in pairs_sorted)
    if total_w <= 0.0:
        return pairs_sorted[len(pairs_sorted) // 2][0]
    half = 0.5 * total_w
    acc = 0.0
    for val, w in pairs_sorted:
        acc += w
        if acc >= half:
            return val
    return pairs_sorted[-1][0]


def extract_anchor_template(samples, sr, midi, silence_profile):
    """
    Pass 2: Weak-h1-safe 12-harmonic anchor extraction (MIDI 38..79).
    - Skips right-edge transients (winRms < rawRms * 0.78) and initial 2 pick-click frames.
    - Uses harmonic-refined f0_anchor (weighted median of f1, f2/2, f3/3 for MIDI <= 51).
    - Grid-searches stiffness inharmonicity B in [0.00003, 0.00066] (22 steps) across h=2..12.
    """
    frames = []
    for start in range(0, len(samples) - WIN_SIZE, HOP_SIZE):
        frame = samples[start : start + WIN_SIZE]
        rr = compute_rms(frame)
        wr = compute_win_rms(frame)
        frames.append((wr, rr, start, frame))

    if not frames:
        return None

    valid_frames = [f for f in frames if f[0] >= f[1] * 0.78] or frames
    peak_rms = max(f[0] for f in valid_frames)
    if peak_rms < 1e-4:
        return None
    above = [f for f in valid_frames if f[0] >= peak_rms * 0.38]
    active_frames = above[2:12] if len(above) > 4 else (above[1:9] if len(above) > 2 else above[:6])
    if not active_frames:
        active_frames = sorted(valid_frames, key=lambda x: x[0], reverse=True)[:4]

    f0_ideal = midi_to_freq(midi)
    bin_hz = sr / float(FFT_SIZE)
    hpf_hz = HPF_HZ_DROP_D if midi < 40 else HPF_HZ_STANDARD

    clean_specs = [subtract_noise_spectrum(rfft_magnitude(f[3]), sr, silence_profile, hpf_hz=hpf_hz) for f in active_frames]
    spec_len = len(clean_specs[0])
    avg_spec = [sum(cs[k] for cs in clean_specs) / len(clean_specs) for k in range(spec_len)]
    max_avg = max(avg_spec) if avg_spec else 0.0
    if max_avg <= 1e-6:
        return None

    # Harmonic-refined steady f0 anchor (immune to weak/missing h1 on E2..D#3)
    if midi >= 52:
        k1_lo = max(2, int(math.floor(f0_ideal * (2.0 ** (-38.0 / 1200.0)) / bin_hz)))
        k1_hi = min(spec_len - 2, int(math.ceil(f0_ideal * (2.0 ** (42.0 / 1200.0)) / bin_hz)))
        best_k1 = -1
        best_v1 = 0.0
        for k in range(k1_lo, k1_hi + 1):
            if avg_spec[k] >= avg_spec[k - 1] and avg_spec[k] >= avg_spec[k + 1] and avg_spec[k] > best_v1:
                best_v1 = avg_spec[k]
                best_k1 = k
        if best_k1 > 0 and best_v1 > 0.05 * max_avg:
            ref_k, _ = _parabolic_peak(avg_spec, best_k1)
            f0_meas = ref_k * bin_hz
        else:
            f0_meas = f0_ideal
    else:
        f0_cands = []
        for h in (1, 2, 3):
            fh_nom = h * f0_ideal
            k_center = fh_nom / bin_hz
            if fh_nom < 140.0:
                k_lo = max(2, int(round(k_center)) - 1)
                k_hi = min(spec_len - 2, int(round(k_center)) + 1)
            else:
                k_lo = max(2, int(math.floor(fh_nom * (2.0 ** (-38.0 / 1200.0)) / bin_hz)))
                k_hi = min(spec_len - 2, int(math.ceil(fh_nom * (2.0 ** (42.0 / 1200.0)) / bin_hz)))
            bk = -1
            bv = 0.0
            for k in range(k_lo, k_hi + 1):
                if avg_spec[k] >= avg_spec[k - 1] and avg_spec[k] >= avg_spec[k + 1] and avg_spec[k] > bv:
                    bv = avg_spec[k]
                    bk = k
            if bk > 0 and bv > 0.08 * max_avg:
                ref_k, ref_v = _parabolic_peak(avg_spec, bk)
                f0_cands.append(((ref_k * bin_hz) / float(h), ref_v))
        f0_meas = _weighted_median(f0_cands) if f0_cands else f0_ideal

    # Grid search physical steel-string inharmonicity B in [0.00003, 0.00066] across h=2..12
    best_B = 0.00009
    best_score = -1.0
    for b_idx in range(1, 23):
        cand_B = b_idx * 0.00003
        score = 0.0
        for h in range(2, NUM_HARMONICS + 1):
            fh = h * f0_meas * math.sqrt(1.0 + cand_B * h * h)
            if fh > 10200.0 or fh > sr * 0.45:
                break
            k_center = fh / bin_hz
            k_lo = max(2, int(math.floor(fh * (2.0 ** (-20.0 / 1200.0)) / bin_hz)))
            k_hi = min(spec_len - 2, int(math.ceil(fh * (2.0 ** (22.0 / 1200.0)) / bin_hz)))
            best_pk = 0.0
            for k in range(k_lo, k_hi + 1):
                if avg_spec[k] >= avg_spec[k - 1] and avg_spec[k] >= avg_spec[k + 1]:
                    dist_pen = max(0.5, 1.0 - 0.14 * abs(k - k_center))
                    val = avg_spec[k] * dist_pen
                    if val > best_pk:
                        best_pk = val
            score += best_pk
        if score > best_score:
            best_score = score
            best_B = cand_B

    weights = [0.0] * NUM_HARMONICS
    measured_cents = []
    h2_cents = None
    for h in range(1, NUM_HARMONICS + 1):
        fh = h * f0_meas * math.sqrt(1.0 + best_B * h * h)
        if fh > 10200.0 or fh > sr * 0.45:
            continue
        k_center = fh / bin_hz
        if fh < 140.0:
            k_lo = max(2, int(round(k_center)) - 1)
            k_hi = min(spec_len - 2, int(round(k_center)) + 1)
        else:
            k_lo = max(2, int(math.floor(fh * (2.0 ** (-26.0 / 1200.0)) / bin_hz)))
            k_hi = min(spec_len - 2, int(math.ceil(fh * (2.0 ** (34.0 / 1200.0)) / bin_hz)))
        best_k = -1
        best_val = 0.0
        for k in range(k_lo, k_hi + 1):
            if avg_spec[k] >= avg_spec[k - 1] and avg_spec[k] >= avg_spec[k + 1]:
                if avg_spec[k] > best_val:
                    best_val = avg_spec[k]
                    best_k = k
        if best_k > 0:
            ref_k, ref_v = _parabolic_peak(avg_spec, best_k)
            refined_freq = ref_k * bin_hz
            weights[h - 1] = ref_v
            if h == 1 and ref_v > 0.10 * max_avg:
                measured_cents.append(1200.0 * math.log2(refined_freq / f0_ideal))
            elif h == 2 and ref_v > 0.08 * max_avg:
                h2_f0 = refined_freq / (2.0 * math.sqrt(1.0 + 4.0 * best_B))
                h2_cents = 1200.0 * math.log2(h2_f0 / f0_ideal)

    norm = math.sqrt(sum(w * w for w in weights))
    if norm < 1e-6:
        return None
    norm_weights = [round(w / norm, 5) for w in weights]

    if measured_cents:
        cents_offset = round(sum(measured_cents) / len(measured_cents), 2)
    elif h2_cents is not None:
        cents_offset = round(h2_cents, 2)
    else:
        cents_offset = round(1200.0 * math.log2(f0_meas / f0_ideal), 2)

    return {
        "midi": midi,
        "note": midi_to_name(midi),
        "peakRms": round(peak_rms, 5),
        "inharmonicityB": round(best_B, 6),
        "centsOffset": cents_offset,
        "weights": norm_weights,
    }


def build_guitar_dictionary(anchor_map, exclude_midi=None):
    """
    Pass 3: Piece-wise linear interpolation across MIDI 38..79 with strict LOOCV exclusion,
    wound-to-plain boundary preservation (MIDI <= 58 vs >= 59), and Drop-D extrapolation.
    """
    avail_all = sorted(m for m in anchor_map.keys() if m != exclude_midi)
    avail_wound = [m for m in avail_all if m <= 58]
    avail_plain = [m for m in avail_all if m >= 59]

    templates = {}
    inharmonicity = {}

    for midi in range(ABS_MIN_MIDI, ABS_MAX_MIDI + 1):
        if midi in anchor_map and midi != exclude_midi:
            w = list(anchor_map[midi]["weights"])
            b_val = anchor_map[midi]["inharmonicityB"]
        elif not avail_all:
            w, b_val = default_guitar_physics(midi)
        else:
            # Prefer anchors on the same string-material side of the wound->plain boundary
            if midi <= 58 and avail_wound:
                pool = avail_wound
            elif midi >= 59 and avail_plain:
                pool = avail_plain
            else:
                pool = avail_all

            lower = [m for m in pool if m < midi]
            upper = [m for m in pool if m > midi]
            if not lower:
                m_hi = upper[0]
                w = list(anchor_map[m_hi]["weights"])
                b_val = anchor_map[m_hi]["inharmonicityB"]
                # Drop-D / sub-E2 extrapolation (MIDI 38..39): attenuate h1 by 0.78x
                if midi < 40:
                    w[0] *= 0.78
            elif not upper:
                m_lo = lower[-1]
                w = list(anchor_map[m_lo]["weights"])
                b_val = anchor_map[m_lo]["inharmonicityB"]
                if midi > 64 and midi > m_lo:
                    b_val = min(0.00065, b_val * (2.0 ** ((midi - m_lo) / 6.0)))
            else:
                m_lo = lower[-1]
                m_hi = upper[0]
                alpha = (midi - m_lo) / float(m_hi - m_lo)
                w_lo = anchor_map[m_lo]["weights"]
                w_hi = anchor_map[m_hi]["weights"]
                w = [(1.0 - alpha) * w_lo[h] + alpha * w_hi[h] for h in range(NUM_HARMONICS)]
                b_val = (1.0 - alpha) * anchor_map[m_lo]["inharmonicityB"] + alpha * anchor_map[m_hi]["inharmonicityB"]

        norm = math.sqrt(sum(x * x for x in w)) or 1.0
        templates[midi] = [round(x / norm, 5) for x in w]
        inharmonicity[midi] = round(b_val, 6)

    return templates, inharmonicity


def build_naive_uncalibrated_dictionary():
    """Generic 1/h harmonic dictionary (for ablation Model 3)."""
    templates = {}
    inharmonicity = {}
    for midi in range(ABS_MIN_MIDI, ABS_MAX_MIDI + 1):
        w = [1.0 / float(h) for h in range(1, NUM_HARMONICS + 1)]
        norm = math.sqrt(sum(x * x for x in w))
        templates[midi] = [round(x / norm, 5) for x in w]
        inharmonicity[midi] = 0.00010
    return templates, inharmonicity


def extract_guitar_string_signature(samples, sr, midi, silence_profile, string_idx, fret, label, source="measured"):
    """
    Pass 5: Weak-h1-immune acoustic signature for a specific (tabString, fret) producing `midi`.
    Normalizes partials against pRef = max(p1, p2) and extracts r2..r5, log ratios,
    h3ToH2Log, h4ToH2Log, h5ToH3Log, and steady-state stiffness inharmonicity B.
    """
    frames = []
    for start in range(0, len(samples) - WIN_SIZE, HOP_SIZE):
        frame = samples[start : start + WIN_SIZE]
        rr = compute_rms(frame)
        wr = compute_win_rms(frame)
        if wr >= rr * 0.78:
            frames.append((wr, start, frame))
    if not frames:
        return None

    peak_wr = max(f[0] for f in frames)
    rms_floor = max(silence_profile.get("recommendedRmsGate", 0.0062) * 1.5, peak_wr * 0.28)
    above = [f for f in frames if f[0] >= rms_floor]
    steady = above[1:11] if len(above) > 3 else above[:8]
    if not steady:
        steady = sorted(frames, key=lambda x: x[0], reverse=True)[:6]

    bin_hz = sr / float(FFT_SIZE)
    f0_ideal = midi_to_freq(midi)

    r2_list, r3_list, r4_list, r5_list, b_list = [], [], [], [], []
    spec_max_bin = FFT_SIZE // 2 - 2

    for _, _, frame in steady:
        mag = rfft_magnitude(frame)
        clean = subtract_noise_spectrum(mag, sr, silence_profile, hpf_hz=HPF_HZ_STANDARD, over_sub=1.75)

        # Measure h1 & h2 with tight low-bass guard
        def _find_pk(f_nom, lo_c=-42.0, hi_c=48.0):
            if f_nom >= 10200.0 or f_nom >= sr * 0.45:
                return -1, 0.0, 0.0
            kc = f_nom / bin_hz
            if f_nom < 140.0:
                k_lo = max(2, int(round(kc)) - 1)
                k_hi = min(spec_max_bin, int(round(kc)) + 1)
            else:
                k_lo = max(2, int(math.floor(f_nom * (2.0 ** (lo_c / 1200.0)) / bin_hz)))
                k_hi = min(spec_max_bin, int(math.ceil(f_nom * (2.0 ** (hi_c / 1200.0)) / bin_hz)))
            bk = -1
            bp = 0.0
            for k in range(k_lo, k_hi + 1):
                if clean[k] > bp and clean[k] >= clean[k - 1] and clean[k] >= clean[k + 1]:
                    bp = clean[k]
                    bk = k
            if bk <= 1:
                return -1, 0.0, 0.0
            rk, rv = _parabolic_peak(clean, bk)
            return bk, rv, rk * bin_hz

        _, p1, f1_meas = _find_pk(f0_ideal)
        _, p2, f2_meas = _find_pk(2.0 * f0_ideal)
        p_ref = max(p1, p2)
        if p_ref < 3.0:
            continue

        use_f1_ref = p1 >= p2 * 0.35 and f1_meas > 0.0
        f1_base = f1_meas if use_f1_ref else (f2_meas * 0.5 if f2_meas > 0.0 else f0_ideal)

        h_peaks = {1: p1, 2: p2}
        h_freqs = {1: f1_meas, 2: f2_meas}
        for h in (3, 4, 5, 6):
            _, hp, hf = _find_pk(h * f1_base, lo_c=-30.0, hi_c=55.0)
            h_peaks[h] = hp
            h_freqs[h] = hf

        b_num = 0.0
        b_den = 0.0
        if use_f1_ref:
            for h in (2, 3, 4, 5, 6):
                hp, hf = h_peaks[h], h_freqs[h]
                if hf > 0.0 and hp > p_ref * 0.025:
                    ratio = hf / (h * f1_meas)
                    bh = max(0.0, min(0.0010, (ratio * ratio - 1.0) / float(h * h - 1)))
                    wb = hp * float(h * h - 1)
                    b_num += wb * bh
                    b_den += wb
        elif f2_meas > 0.0:
            # Weak-h1 algebraically exact relative dispersion: f_h / ((h/2)*f_2) = sqrt((1 + B h^2)/(1 + 4 B))
            for h in (3, 4, 5, 6):
                hp, hf = h_peaks[h], h_freqs[h]
                if hf > 0.0 and hp > p_ref * 0.025:
                    ratio = hf / ((h * 0.5) * f2_meas)
                    r2_val = ratio * ratio
                    denom_b = float(h * h) - 4.0 * r2_val
                    if denom_b > 1.0:
                        bh = max(0.0, min(0.0010, (r2_val - 1.0) / denom_b))
                        wb = hp * float(h * h - 4)
                        b_num += wb * bh
                        b_den += wb

        r2_list.append(h_peaks[2] / p_ref)
        r3_list.append(h_peaks[3] / p_ref)
        r4_list.append(h_peaks[4] / p_ref)
        r5_list.append(h_peaks[5] / p_ref)
        if b_den > 0.0:
            b_list.append(max(0.000025, min(0.00080, b_num / b_den)))

    if not r2_list:
        return None

    def _med(vals, default=0.0):
        if not vals:
            return default
        s = sorted(vals)
        return s[len(s) // 2]

    return _make_string_pos_entry(
        string_idx=string_idx,
        fret=fret,
        label=label,
        r2=_med(r2_list, 0.75),
        r3=_med(r3_list, 0.45),
        r4=_med(r4_list, 0.25),
        r5=_med(r5_list, 0.12),
        b_val=_med(b_list, 0.00009),
        source=source,
    )


def _extrapolate_guitar_fretted_sig(neighbor_sigs, string_idx, fret, label, b_scale=1.26):
    valid = [s for s in neighbor_sigs if s is not None]
    if not valid:
        return None
    n = float(len(valid))
    r2 = sum(s["r2"] for s in valid) / n
    r3 = sum(s["r3"] for s in valid) / n
    r4 = sum(s["r4"] for s in valid) / n
    r5 = sum(s["r5"] for s in valid) / n
    b_val = min(0.00075, max(0.00005, (sum(s["inharmonicityB"] for s in valid) / n) * b_scale))
    return _make_string_pos_entry(string_idx, fret, label, r2, r3, r4, r5, b_val, source="physics_extrapolated")


def build_guitar_string_profiles(wav_cache, silence_profile):
    """
    Pass 5: Build all 5 same-pitch stringProfiles (`45, 50, 55, 59, 64`).
    Always outputs all 5 valid pairs even for partial / Quick-16 datasets.
    """
    defaults = default_guitar_string_profiles()

    def _sig_from(step_id, midi, s_idx, fr, lbl):
        if step_id not in wav_cache:
            return None
        pcm, sr = wav_cache[step_id]
        return extract_guitar_string_signature(pcm, sr, midi, silence_profile, s_idx, fr, lbl, source="measured")

    profiles = {}
    for pair in STRING_POSITION_PAIRS:
        midi = pair["midi"]
        key = str(midi)
        def_pair = defaults[key]

        open_sig = _sig_from(pair["openStep"], midi, pair["openString"], 0, pair["openLabel"])
        fret_sig = _sig_from(pair["fretStep"], midi, pair["fretString"], pair["fret"], pair["fretLabel"])
        both_measured = (open_sig is not None) and (fret_sig is not None)

        if fret_sig is None:
            fb_sigs = [
                _sig_from(fb_step, fb_midi, fb_str, fb_fr, fb_lbl)
                for (fb_step, fb_midi, fb_str, fb_fr, fb_lbl) in pair["fallbacks"]
            ]
            fret_sig = _extrapolate_guitar_fretted_sig(
                fb_sigs, pair["fretString"], pair["fret"], pair["fretLabel"], b_scale=pair["fallbackBScale"]
            )

        if open_sig is None:
            open_sig = dict(def_pair["positions"][0])
        if fret_sig is None:
            fret_sig = dict(def_pair["positions"][1])

        profiles[key] = {
            "midi": midi,
            "note": pair["note"],
            "calibrated": bool(both_measured),
            "positions": [open_sig, fret_sig],
        }

    return profiles


def analyze_negative_noise_clip(samples, sr, silence_profile):
    """Measure Step 21 palm-mute chuck SFM & wound-string finger squeak low-band ratio."""
    bin_hz = sr / float(FFT_SIZE)
    min_bin = max(2, int(math.floor(HPF_HZ_STANDARD / bin_hz)))
    max_bin = min(FFT_SIZE // 2 - 2, int(math.floor(MAX_FREQ_HZ / bin_hz)))
    sfm_min = max(min_bin, int(math.floor(120.0 / bin_hz)))
    sfm_max = min(max_bin, int(math.floor(5500.0 / bin_hz)))
    low_band_max = min(max_bin, int(math.floor(1200.0 / bin_hz)))
    rms_gate = silence_profile.get("recommendedRmsGate", 0.0062)

    max_sfm = 0.0
    min_low_ratio = 1.0
    for start in range(0, len(samples) - WIN_SIZE, HOP_SIZE):
        frame = samples[start : start + WIN_SIZE]
        if compute_win_rms(frame) < rms_gate * 1.2:
            continue
        mag = rfft_magnitude(frame)
        clean = subtract_noise_spectrum(mag, sr, silence_profile, hpf_hz=HPF_HZ_STANDARD, over_sub=1.75)
        tot_e = sum(clean[k] * clean[k] for k in range(min_bin, max_bin + 1))
        if tot_e < 1e-3:
            continue
        low_e = sum(clean[k] * clean[k] for k in range(min_bin, low_band_max + 1))
        low_r = low_e / (tot_e + 1e-9)
        if low_r < min_low_ratio:
            min_low_ratio = low_r

        cnt = max(1, sfm_max - sfm_min + 1)
        log_sum = 0.0
        lin_sum = 0.0
        for k in range(sfm_min, sfm_max + 1):
            v = clean[k] + 1e-6
            log_sum += math.log(v)
            lin_sum += v
        sfm = math.exp(log_sum / cnt) / (lin_sum / cnt) if lin_sum > 1e-6 else 1.0
        if sfm > max_sfm:
            max_sfm = sfm

    return round(max_sfm, 4), round(min_low_ratio, 4)


# ==============================================================================
# BASELINE MODELS FOR ABLATION (1: YIN, 2: RAW FFT)
# ==============================================================================
def detect_yin_frame_guitar(frame, sr, noise_gate=0.008, min_midi=40, max_midi=79):
    if compute_rms(frame) < noise_gate:
        return None
    half = len(frame) // 2
    min_tau = max(2, int(sr / 850.0))
    max_tau = min(half - 2, int(sr / 70.0) + 4)
    yin = [1.0] * (max_tau + 2)
    running_sum = 0.0
    step_i = 8  # subsampled sum for fast pure-Python YIN baseline
    for tau in range(1, max_tau + 1):
        diff = 0.0
        for i in range(0, half, step_i):
            d = frame[i] - frame[i + tau]
            diff += d * d
        diff *= float(step_i)
        running_sum += diff
        yin[tau] = (diff * tau) / running_sum if running_sum > 1e-12 else 1.0

    best_tau = -1
    for tau in range(min_tau, max_tau):
        if yin[tau] < 0.15:
            t = tau
            while t + 1 <= max_tau and yin[t + 1] < yin[t]:
                t += 1
            best_tau = t
            break
    if best_tau == -1:
        best_val = 100.0
        for tau in range(min_tau, max_tau):
            if yin[tau] < best_val:
                best_val = yin[tau]
                best_tau = tau
        if best_val > 0.50:
            return None
    freq = sr / float(best_tau)
    if freq < 70.0 or freq > 850.0:
        return None
    midi = int(round(69.0 + 12.0 * math.log2(freq / 440.0)))
    return midi if min_midi <= midi <= max_midi else None


def evaluate_model1_yin(samples, sr, silence_profile):
    gate = max(0.008, silence_profile["recommendedRmsGate"])
    votes = {}
    for start in range(0, len(samples) - WIN_SIZE, HOP_SIZE):
        frame = samples[start : start + WIN_SIZE]
        if compute_rms(frame) < gate:
            continue
        m = detect_yin_frame_guitar(frame, sr, noise_gate=gate)
        if m is not None:
            votes[m] = votes.get(m, 0) + 1
    if not votes:
        return set()
    return {max(votes.items(), key=lambda kv: kv[1])[0]}


def evaluate_model2_raw_fft(samples, sr, silence_profile):
    """Raw FFT peak picking without harmonic deconvolution, squeak gate, or overtone suppression."""
    gate = silence_profile["recommendedRmsGate"]
    bin_hz = sr / float(FFT_SIZE)
    min_bin = max(2, int(75.0 / bin_hz))
    max_bin = int(850.0 / bin_hz)
    votes = {}
    active_frames = 0
    for start in range(0, len(samples) - WIN_SIZE, HOP_SIZE):
        frame = samples[start : start + WIN_SIZE]
        if compute_rms(frame) < gate:
            continue
        mag = rfft_magnitude(frame)
        clean = subtract_noise_spectrum(mag, sr, silence_profile, hpf_hz=HPF_HZ_STANDARD, over_sub=1.5)
        max_c = max(clean[min_bin : max_bin + 1]) if max_bin > min_bin else 0.0
        if max_c < 0.05:
            continue
        active_frames += 1
        seen = set()
        for k in range(min_bin + 1, max_bin):
            if clean[k] > max_c * 0.16 and clean[k] >= clean[k - 1] and clean[k] >= clean[k + 1]:
                freq = k * bin_hz
                m = int(round(69.0 + 12.0 * math.log2(freq / 440.0)))
                if PLAYABLE_MIN_MIDI <= m <= ABS_MAX_MIDI:
                    seen.add(m)
        for m in seen:
            votes[m] = votes.get(m, 0) + 1
    if active_frames == 0:
        return set()
    min_v = max(2, int(math.ceil(active_frames * 0.25)))
    return {m for m, c in votes.items() if c >= min_v}


# ==============================================================================
# PROPOSED 7-STAGE GUITAR POLYPHONIC DETECTOR (Exact mirror of guitar_detector.js)
# ==============================================================================
class GuitarDetectorPy:
    def __init__(
        self,
        sr,
        silence_profile,
        templates,
        inharmonicity,
        string_profiles=None,
        tuning="standard",
        use_artifact_gates=True,
        use_overtone_verifier=True,
        use_poly_scaling=True,
        use_strum_aggregation=True,
        use_window_edge_gate=True,
        strum_window_ms=float(STRUM_WINDOW_MS),
    ):
        self.sr = sr
        self.silence_profile = silence_profile
        self.templates = templates
        self.inharmonicity = inharmonicity
        self.string_profiles = string_profiles or default_guitar_string_profiles()
        self.tuning = tuning
        t_cfg = GUITAR_TUNINGS.get(tuning, GUITAR_TUNINGS["standard"])
        self.min_midi = t_cfg["minMidi"]
        self.max_midi = t_cfg["maxMidi"]
        self.hpf_hz = t_cfg["hpfHz"]

        self.use_artifact_gates = use_artifact_gates
        self.use_overtone_verifier = use_overtone_verifier
        self.use_poly_scaling = use_poly_scaling
        self.use_strum_aggregation = use_strum_aggregation
        self.use_window_edge_gate = use_window_edge_gate
        self.strum_window_ms = strum_window_ms
        self.max_voices = MAX_VOICES

        self.bin_hz = sr / float(FFT_SIZE)
        self.min_bin = max(2, int(math.floor(self.hpf_hz / self.bin_hz)))
        self.max_bin = min(FFT_SIZE // 2 - 2, int(math.floor(MAX_FREQ_HZ / self.bin_hz)))
        self.sfm_min_bin = max(self.min_bin, int(math.floor(120.0 / self.bin_hz)))
        self.sfm_max_bin = min(self.max_bin, int(math.floor(5500.0 / self.bin_hz)))
        self.low_band_max_bin = min(self.max_bin, int(math.floor(1200.0 / self.bin_hz)))

        self._build_basis()
        self.reset()

    def reset(self):
        self.streak_frames = [0] * TOTAL_PITCHES
        self.active_hold_frames = [0] * TOTAL_PITCHES
        self.last_trigger_ms = [-1e9] * TOTAL_PITCHES
        self.prev_clean = [0.0] * (FFT_SIZE // 2 + 1)
        self.prev_key_energy = [0.0] * TOTAL_PITCHES
        self.prev_key_dom = [0.0] * TOTAL_PITCHES
        self.prev2_key_dom = [0.0] * TOTAL_PITCHES
        self.key_dom_jumped = [False] * TOTAL_PITCHES
        self.key_string_feat = {}
        self.prev_rms = 0.0
        self.prev_win_rms = 0.0
        self.prev_flux = 0.0
        self.strum_buffer = {}
        self.strum_meta = {}
        self.strum_active = False
        self.strum_start_ms = 0.0
        self.strum_last_added_ms = 0.0

    def _build_basis(self):
        self.W_bins = {}
        self.H_windows = {}
        for midi in range(ABS_MIN_MIDI, ABS_MAX_MIDI + 1):
            f0 = midi_to_freq(midi)
            B = self.inharmonicity[midi]
            weights = self.templates[midi]
            bin_map = {}
            h_wins = []
            for h in range(1, NUM_HARMONICS + 1):
                wh = weights[h - 1]
                if wh < 0.008:
                    continue
                fh = h * f0 * math.sqrt(1.0 + B * h * h)
                if fh >= 10200.0 or fh >= self.sr * 0.45:
                    continue
                k_center = fh / self.bin_hz
                if fh < 140.0:
                    k_lo = max(self.min_bin, int(round(k_center)) - 1)
                    k_hi = min(self.max_bin - 1, int(round(k_center)) + 1)
                else:
                    k_lo = max(self.min_bin, int(math.floor(fh * (2.0 ** (-26.0 / 1200.0)) / self.bin_hz)))
                    k_hi = min(self.max_bin - 1, int(math.ceil(fh * (2.0 ** (34.0 / 1200.0)) / self.bin_hz)))
                if k_hi < k_lo:
                    k_hi = k_lo
                h_wins.append((h - 1, wh, k_lo, k_hi, k_center, f0, fh))

                sigma = 1.15 if fh < 350.0 else 1.25
                g_lo = max(self.min_bin, int(round(k_center)) - 2)
                g_hi = min(self.max_bin - 1, int(round(k_center)) + 2)
                lobe = []
                for k in range(g_lo, g_hi + 1):
                    g = math.exp(-0.5 * (((k - k_center) / sigma) ** 2))
                    lobe.append((k, g))
                lobe_sum = sum(g for _, g in lobe) or 1.0
                for k, g in lobe:
                    bin_map[k] = bin_map.get(k, 0.0) + wh * (g / lobe_sum)

            col_sum = sum(bin_map.values()) or 1.0
            for k in list(bin_map.keys()):
                bin_map[k] /= col_sum
            self.W_bins[midi] = bin_map
            self.H_windows[midi] = h_wins

    def _local_prominence(self, clean, k_pk):
        """Peak-to-local-floor ratio across offsets +/-4..+/-9 bins."""
        val = clean[k_pk]
        if val <= 0.0:
            return 0.0
        n_sum = 0.0
        n_cnt = 0
        for off in range(4, 10):
            kl = k_pk - off
            kr = k_pk + off
            if kl >= self.min_bin:
                n_sum += clean[kl]
                n_cnt += 1
            if kr <= self.max_bin:
                n_sum += clean[kr]
                n_cnt += 1
        floor_avg = (n_sum / n_cnt) if n_cnt > 0 else 0.0
        return val / max(floor_avg, 1e-6)

    def _predicted_lower_energy(self, accepted_midis, accepted_acts, target_freq):
        k_c = int(round(target_freq / self.bin_hz))
        pred = 0.0
        for low_m in accepted_midis:
            w_map = self.W_bins[low_m]
            w_pk = max(w_map.get(k_c - 1, 0.0), w_map.get(k_c, 0.0), w_map.get(k_c + 1, 0.0))
            if w_pk > 0.0:
                pred += accepted_acts[low_m] * w_pk
        return pred

    def _classify_string_position(self, midi, clean, is_peak, ki):
        """Stage 7: Weak-h1-immune 5-pair same-pitch adjacent-string classifier."""
        if self.tuning != "standard":
            return None
        prof_entry = self.string_profiles.get(str(midi))
        if not prof_entry or len(prof_entry.get("positions", [])) < 2:
            return None

        f0_ideal = midi_to_freq(midi)

        def _find_pk(f_nom, lo_c=-42.0, hi_c=48.0):
            if f_nom >= 10200.0 or f_nom >= self.sr * 0.45:
                return 0.0, 0.0
            kc = f_nom / self.bin_hz
            if f_nom < 140.0:
                k_lo = max(self.min_bin, int(round(kc)) - 1)
                k_hi = min(self.max_bin - 1, int(round(kc)) + 1)
            else:
                k_lo = max(self.min_bin, int(math.floor(f_nom * (2.0 ** (lo_c / 1200.0)) / self.bin_hz)))
                k_hi = min(self.max_bin - 1, int(math.ceil(f_nom * (2.0 ** (hi_c / 1200.0)) / self.bin_hz)))
            bk = -1
            bp = 0.0
            for k in range(k_lo, k_hi + 1):
                if is_peak[k] and clean[k] > bp:
                    bp = clean[k]
                    bk = k
            if bk <= 1:
                return 0.0, 0.0
            rk, rv = _parabolic_peak(clean, bk)
            return rv, rk * self.bin_hz

        p1, f1_meas = _find_pk(f0_ideal)
        p2, f2_meas = _find_pk(2.0 * f0_ideal)
        p_ref = max(p1, p2)
        if p_ref < 3.0:
            return None

        use_f1_ref = p1 >= p2 * 0.35 and f1_meas > 0.0
        f1_base = f1_meas if use_f1_ref else (f2_meas * 0.5 if f2_meas > 0.0 else f0_ideal)

        h_peaks = {1: p1, 2: p2}
        h_freqs = {1: f1_meas, 2: f2_meas}
        for h in (3, 4, 5, 6):
            hp, hf = _find_pk(h * f1_base, lo_c=-30.0, hi_c=55.0)
            h_peaks[h] = hp
            h_freqs[h] = hf

        b_num = 0.0
        b_den = 0.0
        if use_f1_ref:
            for h in (2, 3, 4, 5, 6):
                hp, hf = h_peaks[h], h_freqs[h]
                if hf > 0.0 and hp > p_ref * 0.025:
                    ratio = hf / (h * f1_meas)
                    bh = max(0.0, min(0.0010, (ratio * ratio - 1.0) / float(h * h - 1)))
                    wb = hp * float(h * h - 1)
                    b_num += wb * bh
                    b_den += wb
        elif f2_meas > 0.0:
            for h in (3, 4, 5, 6):
                hp, hf = h_peaks[h], h_freqs[h]
                if hf > 0.0 and hp > p_ref * 0.025:
                    ratio = hf / ((h * 0.5) * f2_meas)
                    r2_v = ratio * ratio
                    den_b = float(h * h) - 4.0 * r2_v
                    if den_b > 1.0:
                        bh = max(0.0, min(0.0010, (r2_v - 1.0) / den_b))
                        wb = hp * float(h * h - 4)
                        b_num += wb * bh
                        b_den += wb

        r2_now = h_peaks[2] / p_ref
        r3_now = h_peaks[3] / p_ref
        r4_now = h_peaks[4] / p_ref
        r5_now = h_peaks[5] / p_ref
        has_b_now = b_den > 0.0
        b_now = max(0.000025, min(0.00080, b_num / b_den)) if has_b_now else 0.00009

        feat = self.key_string_feat.get(ki)
        if feat is None or self.streak_frames[ki] <= 1:
            feat = {
                "r2": r2_now,
                "r3": r3_now,
                "r4": r4_now,
                "r5": r5_now,
                "b": 0.0,
                "hasB": False,
                "lastF1": f1_base,
                "peakPRef": p_ref,
                "count": 1,
            }
            self.key_string_feat[ki] = feat
        else:
            if p_ref > feat["peakPRef"]:
                feat["peakPRef"] = p_ref
            in_decay_tail = feat["count"] >= 6 and p_ref < feat["peakPRef"] * 0.28
            if not in_decay_tail:
                alpha = 0.48 if feat["count"] < 3 else 0.30
                cents_drift = abs(1200.0 * math.log2(f1_base / feat["lastF1"])) if feat["lastF1"] > 0.0 else 99.0
                feat["r2"] = feat["r2"] * (1.0 - alpha) + r2_now * alpha
                feat["r3"] = feat["r3"] * (1.0 - alpha) + r3_now * alpha
                feat["r4"] = feat["r4"] * (1.0 - alpha) + r4_now * alpha
                feat["r5"] = feat["r5"] * (1.0 - alpha) + r5_now * alpha
                feat["count"] += 1
                if has_b_now and feat["count"] >= 3 and cents_drift < 10.0:
                    feat["b"] = (feat["b"] * (1.0 - alpha) + b_now * alpha) if feat["hasB"] else b_now
                    feat["hasB"] = True
                feat["lastF1"] = f1_base

        eps = 0.015
        log_r2 = math.log(feat["r2"] + eps)
        log_r3 = math.log(feat["r3"] + eps)
        log_r4 = math.log(feat["r4"] + eps)
        log_r5 = math.log(feat["r5"] + eps)
        h32 = math.log((feat["r3"] + eps) / (feat["r2"] + eps))
        h42 = math.log((feat["r4"] + eps) / (feat["r2"] + eps))
        h53 = math.log((feat["r5"] + eps) / (feat["r3"] + eps))

        positions = prof_entry["positions"]
        open_pos = next((p for p in positions if p["fret"] == 0), None)
        fret_pos = next((p for p in positions if p["fret"] > 0), None)
        max_open_span = 0.85

        w2 = w3 = 1.6
        w4 = 2.0
        w5 = 1.6
        w32 = 1.8
        w42 = 2.2
        w53 = 1.6
        if open_pos and fret_pos:
            w2 = 2.0 if abs(open_pos["logR2"] - fret_pos["logR2"]) >= 0.35 else 0.5
            w3 = 2.2 if abs(open_pos["logR3"] - fret_pos["logR3"]) >= 0.35 else 0.7
            w4 = 2.4 if abs(open_pos["logR4"] - fret_pos["logR4"]) >= 0.35 else 0.8
            w5 = 2.0 if abs(open_pos["logR5"] - fret_pos["logR5"]) >= 0.35 else 0.6
            w32 = 2.0 if abs(open_pos["h3ToH2Log"] - fret_pos["h3ToH2Log"]) >= 0.30 else 0.7
            w42 = 2.4 if abs(open_pos["h4ToH2Log"] - fret_pos["h4ToH2Log"]) >= 0.35 else 0.8
            w53 = 2.0 if abs(open_pos["h5ToH3Log"] - fret_pos["h5ToH3Log"]) >= 0.35 else 0.6

        use_b = bool(
            feat["hasB"]
            and open_pos
            and fret_pos
            and abs(open_pos["inharmonicityB"] - fret_pos["inharmonicityB"]) > 0.000045
        )

        best_pos = None
        best_dist = 1e18
        second_dist = 1e18
        for pos in positions:
            if open_pos and fret_pos and pos is open_pos:
                d2 = min(0.0, log_r2 - min(open_pos["logR2"], fret_pos["logR2"] + max_open_span)) if open_pos["logR2"] > fret_pos["logR2"] + 0.35 else (log_r2 - pos["logR2"])
                d3 = min(0.0, log_r3 - min(open_pos["logR3"], fret_pos["logR3"] + max_open_span)) if open_pos["logR3"] > fret_pos["logR3"] + 0.35 else (log_r3 - pos["logR3"])
                d4 = min(0.0, log_r4 - min(open_pos["logR4"], fret_pos["logR4"] + max_open_span)) if open_pos["logR4"] > fret_pos["logR4"] + 0.35 else (log_r4 - pos["logR4"])
                d5 = min(0.0, log_r5 - min(open_pos["logR5"], fret_pos["logR5"] + max_open_span)) if open_pos["logR5"] > fret_pos["logR5"] + 0.35 else (log_r5 - pos["logR5"])
            elif open_pos and fret_pos and pos is fret_pos:
                d2 = max(0.0, log_r2 - pos["logR2"]) if open_pos["logR2"] > fret_pos["logR2"] + 0.35 else (log_r2 - pos["logR2"])
                d3 = max(0.0, log_r3 - pos["logR3"]) if open_pos["logR3"] > fret_pos["logR3"] + 0.35 else (log_r3 - pos["logR3"])
                d4 = max(0.0, log_r4 - pos["logR4"]) if open_pos["logR4"] > fret_pos["logR4"] + 0.35 else (log_r4 - pos["logR4"])
                d5 = max(0.0, log_r5 - pos["logR5"]) if open_pos["logR5"] > fret_pos["logR5"] + 0.35 else (log_r5 - pos["logR5"])
            else:
                d2 = log_r2 - pos["logR2"]
                d3 = log_r3 - pos["logR3"]
                d4 = log_r4 - pos["logR4"]
                d5 = log_r5 - pos["logR5"]

            d32 = h32 - pos["h3ToH2Log"]
            d42 = h42 - pos["h4ToH2Log"]
            d53 = h53 - pos["h5ToH3Log"]
            dist = (
                w2 * d2 * d2
                + w3 * d3 * d3
                + w4 * d4 * d4
                + w5 * d5 * d5
                + w32 * d32 * d32
                + w42 * d42 * d42
                + w53 * d53 * d53
            )
            if use_b:
                b_scale = max(0.00006, abs(open_pos["inharmonicityB"] - fret_pos["inharmonicityB"]))
                db = (feat["b"] - pos["inharmonicityB"]) / b_scale
                dist += min(3.0, 1.4 * db * db)

            if dist < best_dist:
                second_dist = best_dist
                best_dist = dist
                best_pos = pos
            elif dist < second_dist:
                second_dist = dist

        if best_pos is None:
            return None
        margin = max(0.0, second_dist - best_dist)
        conf = round(1.0 / (1.0 + math.exp(-margin * 1.15)), 3)
        return {
            "detectedString": best_pos["string"],
            "detectedFret": best_pos["fret"],
            "stringLabel": best_pos["label"],
            "stringConfidence": conf,
            "stringCalibrated": bool(prof_entry.get("calibrated", False)),
        }

    def _flush_strum(self, now_ms, frame_midi_set, exp_set, early_expected=False):
        kept = []
        for m, n in self.strum_buffer.items():
            meta = self.strum_meta.get(m, {"lastSeenMs": now_ms, "seenFrames": 1, "peakAct": 0.0})
            is_exp = bool(exp_set and m in exp_set)
            still_alive = m in frame_midi_set
            sustained = meta["seenFrames"] >= 4
            if early_expected:
                if is_exp or (still_alive and meta["seenFrames"] >= 3):
                    kept.append(n)
            elif is_exp or still_alive or sustained:
                kept.append(n)
        if not kept and self.strum_buffer:
            best_m = max(self.strum_meta.items(), key=lambda kv: (kv[1]["seenFrames"], kv[1]["peakAct"]))[0]
            if self.strum_meta.get(best_m, {}).get("seenFrames", 0) >= 3 and best_m in self.strum_buffer:
                kept = [self.strum_buffer[best_m]]
        kept = sorted(kept, key=lambda x: x["midi"])[: self.max_voices]
        self.strum_buffer.clear()
        self.strum_meta.clear()
        self.strum_active = False
        return kept

    def detect_frame(self, frame, now_ms=0.0, expected_midis=None, is_chord_expected=None):
        rms = compute_rms(frame)
        win_rms = compute_win_rms(frame) if self.use_window_edge_gate else rms
        rms_gate = self.silence_profile["recommendedRmsGate"]
        exp_set = set(expected_midis) if expected_midis else None
        chord_exp = is_chord_expected if is_chord_expected is not None else bool(exp_set and len(exp_set) >= 2)

        # Stage 1a: Dual Silence / Window-Centered RMS Gate
        if rms < rms_gate or (self.use_window_edge_gate and win_rms < rms_gate * 0.90):
            self.prev_rms = rms * 0.5
            self.prev_win_rms = win_rms * 0.5
            for ki in range(TOTAL_PITCHES):
                self.streak_frames[ki] = 0
                self.key_dom_jumped[ki] = False
                self.prev2_key_dom[ki] = self.prev_key_dom[ki] * 0.4
                self.prev_key_dom[ki] *= 0.4
                if self.active_hold_frames[ki] > 0:
                    self.active_hold_frames[ki] -= 1
                self.prev_key_energy[ki] *= 0.4
            flushed = []
            if self.strum_active and self.strum_buffer:
                flushed = self._flush_strum(now_ms, set(), exp_set, early_expected=False)
            return {
                "silence": len(flushed) == 0,
                "unpitched": False,
                "activeMidis": [n["midi"] for n in flushed],
                "onsetMidis": [n["midi"] for n in flushed],
                "activeNotes": flushed,
                "centsOff": None,
                "strumPending": False,
            }

        # Stage 1b: Right-Edge Attack Transient Gate (windowEdgeRatioGate = 0.70)
        if self.use_window_edge_gate and win_rms < rms * WINDOW_EDGE_RATIO_GATE:
            self.prev_rms = rms
            self.prev_win_rms = win_rms
            held = []
            for midi in range(self.min_midi, self.max_midi + 1):
                ki = midi - ABS_MIN_MIDI
                if self.active_hold_frames[ki] > 0:
                    held.append({"midi": midi, "rel": 0.62, "cents": 0.0, "stringPos": None})
            return {
                "silence": False,
                "unpitched": False,
                "activeMidis": [n["midi"] for n in held],
                "onsetMidis": [],
                "activeNotes": held,
                "centsOff": None,
                "strumPending": self.strum_active,
            }

        # Stage 2: 8192-Point Blackman-Harris FFT & Room Noise Subtraction
        mag = rfft_magnitude(frame)
        clean = subtract_noise_spectrum(mag, self.sr, self.silence_profile, hpf_hz=self.hpf_hz, over_sub=1.75)

        max_clean = 0.0
        spectral_flux = 0.0
        total_energy = 0.0
        low_band_energy = 0.0
        for k in range(self.min_bin, self.max_bin + 1):
            c = clean[k]
            if c > max_clean:
                max_clean = c
            c2 = c * c
            total_energy += c2
            if k <= self.low_band_max_bin:
                low_band_energy += c2
            diff = c - self.prev_clean[k]
            if diff > 0.0:
                spectral_flux += diff
            self.prev_clean[k] = c

        min_clean_floor = max(0.18, rms_gate * 72.0) if self.use_window_edge_gate else 1e-4
        if max_clean <= min_clean_floor:
            self.prev_rms = rms
            self.prev_win_rms = win_rms
            return {
                "silence": True,
                "unpitched": False,
                "activeMidis": [],
                "onsetMidis": [],
                "activeNotes": [],
                "centsOff": None,
                "strumPending": self.strum_active,
            }

        # Stage 3: Local Peaks + Dual Pick-Click/Chuck & 2-5 kHz Finger-Squeak Gate
        peak_only = [0.0] * (self.max_bin + 2)
        is_peak = [False] * (self.max_bin + 2)
        min_pk = max_clean * 0.014
        for k in range(self.min_bin, self.max_bin):
            ck = clean[k]
            if ck > min_pk and ck >= clean[k - 1] and ck >= clean[k + 1]:
                is_peak[k] = True
                if ck > peak_only[k]:
                    peak_only[k] = ck
                if clean[k - 1] > peak_only[k - 1]:
                    peak_only[k - 1] = clean[k - 1]
                if clean[k + 1] > peak_only[k + 1]:
                    peak_only[k + 1] = clean[k + 1]

        if self.use_artifact_gates:
            low_band_ratio = low_band_energy / (total_energy + 1e-9)
            if low_band_ratio < LOW_BAND_RATIO_GATE:
                self.prev_rms = rms
                self.prev_win_rms = win_rms
                self.prev_flux = spectral_flux
                return {
                    "silence": False,
                    "unpitched": True,
                    "activeMidis": [],
                    "onsetMidis": [],
                    "activeNotes": [],
                    "centsOff": None,
                    "strumPending": self.strum_active,
                }

            log_sum = 0.0
            lin_sum = 0.0
            cnt = max(1, self.sfm_max_bin - self.sfm_min_bin + 1)
            for k in range(self.sfm_min_bin, self.sfm_max_bin + 1):
                v = clean[k] + 1e-6
                log_sum += math.log(v)
                lin_sum += v
            sfm = math.exp(log_sum / cnt) / (lin_sum / cnt) if lin_sum > 1e-6 else 1.0
            pk_energy = sum(peak_only[k] * peak_only[k] for k in range(self.min_bin, self.max_bin + 1))
            pk_ratio = pk_energy / (total_energy + 1e-9)
            if sfm > PLUCK_FLATNESS_GATE and (pk_ratio < 0.22 or sfm > 0.50):
                self.prev_rms = rms
                self.prev_win_rms = win_rms
                self.prev_flux = spectral_flux
                return {
                    "silence": False,
                    "unpitched": True,
                    "activeMidis": [],
                    "onsetMidis": [],
                    "activeNotes": [],
                    "centsOff": None,
                    "strumPending": self.strum_active,
                }

        # Stage 4: Asymmetric Steel-Bend Peak Extraction & Weak-h1 Bass Odd-Harmonic Gate
        raw_candidates = []
        key_stats = {}
        curr_dom = [0.0] * TOTAL_PITCHES

        for midi in range(self.min_midi, self.max_midi + 1):
            ki = midi - ABS_MIN_MIDI
            h_wins = self.H_windows[midi]
            if not h_wins:
                continue
            matched_w = 0.0
            total_sig_w = 0.0
            has_h1 = False
            has_h7 = False
            odd_prom_cnt = 0
            cents_est = 0.0
            cents_from_h2 = None
            h_peaks = [0.0] * (NUM_HARMONICS + 1)
            h_peak_bins = [-1] * (NUM_HARMONICS + 1)

            for h_idx, wh, k_lo, k_hi, k_center, f0, fh in h_wins:
                if wh >= 0.06:
                    total_sig_w += wh
                best_pk = 0.0
                best_k = -1
                for k in range(k_lo, k_hi + 1):
                    if is_peak[k] and clean[k] > best_pk:
                        best_pk = clean[k]
                        best_k = k
                h_num = h_idx + 1
                h_peaks[h_num] = best_pk
                h_peak_bins[h_num] = best_k
                if best_pk > max_clean * 0.020:
                    if wh >= 0.06:
                        matched_w += wh
                    if h_num == 1:
                        has_h1 = True
                        rk, _ = _parabolic_peak(clean, best_k)
                        cents_est = 1200.0 * math.log2((rk * self.bin_hz) / f0)
                    elif h_num == 2 and best_pk > max_clean * 0.035:
                        rk, _ = _parabolic_peak(clean, best_k)
                        f0_h2 = (rk * self.bin_hz) / (2.0 * math.sqrt(1.0 + 4.0 * self.inharmonicity[midi]))
                        cents_from_h2 = 1200.0 * math.log2(f0_h2 / f0)
                    if h_num in (1, 3, 5, 7) and best_pk > max_clean * 0.025:
                        if self._local_prominence(clean, best_k) >= 2.6:
                            odd_prom_cnt += 1
                            if h_num == 7:
                                has_h7 = True

            curr_dom[ki] = max(h_peaks[1], h_peaks[2]) if midi <= 51 else h_peaks[1]
            comp = matched_w / (total_sig_w or 1.0)

            if midi >= 52:
                if not has_h1 or h_peaks[1] < max_clean * 0.022:
                    continue
                min_comp = 0.42 if midi >= 72 else 0.46
                if comp < min_comp:
                    continue
            else:
                pass_bass = (
                    (has_h1 and comp >= 0.44)
                    or (odd_prom_cnt >= 2 and h_peaks[2] > max_clean * 0.035 and comp >= 0.46)
                    or (odd_prom_cnt >= 1 and has_h7 and h_peaks[2] > max_clean * 0.045 and h_peaks[4] > max_clean * 0.030 and comp >= 0.50)
                )
                if not pass_bass:
                    continue

            final_cents = cents_est if (has_h1 or cents_from_h2 is None) else cents_from_h2
            raw_candidates.append(midi)
            key_stats[midi] = {
                "completeness": comp,
                "has_h1": has_h1,
                "has_h7": has_h7,
                "odd_prom": odd_prom_cnt,
                "h_peaks": h_peaks,
                "h_peak_bins": h_peak_bins,
                "cents": max(-50.0, min(50.0, final_cents)),
            }

        # Sub-Octave Major-Triad Ghost Guard (MIDI 38..51)
        cand_set = set(raw_candidates)
        candidates = []
        for m in raw_candidates:
            st = key_stats[m]
            is_exp = bool(exp_set and m in exp_set)
            if (
                self.use_overtone_verifier
                and m <= 51
                and not st["has_h1"]
                and not st["has_h7"]
                and not is_exp
                and (m + 12) in cand_set
                and (m + 16) in cand_set
                and (m + 19) in cand_set
            ):
                continue
            candidates.append(m)

        if not candidates:
            for ki in range(TOTAL_PITCHES):
                self.prev2_key_dom[ki] = self.prev_key_dom[ki]
                self.prev_key_dom[ki] = curr_dom[ki]
            self.prev_rms = rms
            self.prev_win_rms = win_rms
            self.prev_flux = spectral_flux
            return {
                "silence": False,
                "unpitched": False,
                "activeMidis": [],
                "onsetMidis": [],
                "activeNotes": [],
                "centsOff": None,
                "strumPending": self.strum_active,
            }

        # Stage 5: 12-Harmonic Steel KL-NMF (24 Iterations)
        acts = {m: (1.55 if (exp_set and m in exp_set) else 1.0) for m in candidates}
        eps = 1e-9
        for _ in range(24):
            v_hat = {}
            for m in candidates:
                ak = acts[m]
                if ak < 1e-6:
                    continue
                for k, wk in self.W_bins[m].items():
                    v_hat[k] = v_hat.get(k, 0.0) + wk * ak
            for m in candidates:
                ak = acts[m]
                if ak < 1e-6:
                    continue
                grad_pos = 0.0
                for k, wk in self.W_bins[m].items():
                    vk = peak_only[k]
                    if vk > 0.0:
                        grad_pos += wk * (vk / (v_hat.get(k, 0.0) + eps))
                nxt = ak * (grad_pos / 1.030)
                acts[m] = 0.0 if nxt < max_clean * 0.008 else nxt

        sorted_acts = sorted(acts.values(), reverse=True)
        a1 = sorted_acts[0] if sorted_acts else 0.0
        a2 = sorted_acts[1] if len(sorted_acts) > 1 else 0.0
        a3 = sorted_acts[2] if len(sorted_acts) > 2 else 0.0
        if a1 <= 0.0:
            for ki in range(TOTAL_PITCHES):
                self.prev2_key_dom[ki] = self.prev_key_dom[ki]
                self.prev_key_dom[ki] = curr_dom[ki]
            self.prev_rms = rms
            self.prev_win_rms = win_rms
            return {
                "silence": False,
                "unpitched": False,
                "activeMidis": [],
                "onsetMidis": [],
                "activeNotes": [],
                "centsOff": None,
                "strumPending": self.strum_active,
            }

        # Polyphony-Resilient Reference Activation
        if self.use_poly_scaling and a3 >= 0.20 * a1:
            ref_act = min(a1, a3 * 1.85)
        elif self.use_poly_scaling and a2 >= 0.24 * a1:
            ref_act = min(a1, a2 * 1.45)
        else:
            ref_act = a1

        strong_poly_count = sum(1 for m in candidates if acts[m] >= ref_act * 0.42)

        # Detect polyphonic chord context: count root + distinct non-octave/fifth pitch classes
        strong_cands = [m for m in candidates if acts[m] >= ref_act * 0.24]
        lowest_strong = min(strong_cands) if strong_cands else candidates[0]
        seen_non_harm_pc = {((m % 12) - (lowest_strong % 12)) % 12 for m in strong_cands if ((m - lowest_strong) % 12) not in (0, 7)}
        non_harmonic_strong_voices = 1 + len(seen_non_harm_pc) if strong_cands else 0
        in_poly_chord_context = (non_harmonic_strong_voices >= 2) or chord_exp

        # Cumulative lower-voice template prediction buffer (exact match to guitar_detector.js lowerVHat!)
        lower_v_hat = [0.0] * (self.max_bin + 3)

        frame_accepted = []
        accepted_midis = []
        accepted_midi_set = set()
        accepted_acts = {}

        for m in candidates:
            act = acts[m]
            if act < ref_act * 0.10:
                continue
            rel = act / ref_act
            st = key_stats[m]
            is_exp = bool(exp_set and m in exp_set)

            # Symmetric Adjacent-Semitone Skirt Guard (0.28)
            if self.use_overtone_verifier and not is_exp:
                adj_max = max(acts.get(m - 1, 0.0), acts.get(m + 1, 0.0))
                if adj_max > 0.0 and act < adj_max * 0.28:
                    continue

            # Polyphonic-Context-Aware Multi-Octave & Overtone Verifier (incremental lowerVHat at hPeakBins!)
            is_overtone = False
            if self.use_overtone_verifier and accepted_midis:
                k1_bin = st["h_peak_bins"][1]
                k2_bin = st["h_peak_bins"][2]
                pred_h1 = (
                    max(lower_v_hat[k1_bin - 1], lower_v_hat[k1_bin], lower_v_hat[k1_bin + 1])
                    if (1 < k1_bin < self.max_bin)
                    else 0.0
                )
                pred_h2 = (
                    max(lower_v_hat[k2_bin - 1], lower_v_hat[k2_bin], lower_v_hat[k2_bin + 1])
                    if (1 < k2_bin < self.max_bin)
                    else 0.0
                )
                rho1 = (st["h_peaks"][1] / pred_h1) if pred_h1 > 1e-4 else 99.0
                rho2 = (st["h_peaks"][2] / pred_h2) if pred_h2 > 1e-4 else 99.0

                for low_m in accepted_midis:
                    diff = m - low_m
                    low_st = key_stats[low_m]
                    low_act = accepted_acts[low_m]
                    low_tmpl = self.templates[low_m]

                    if diff == 12:
                        if in_poly_chord_context:
                            if is_exp:
                                ok = (act >= low_act * 0.09) or (rho1 >= 1.15) or (rho2 >= 1.35)
                            else:
                                # Also check candidate's independent h3 residual so unplayed upper octaves
                                # (e.g. C5/F5/A4/B4 above C4/F4/A3/B3) whose h1 & h2 beat constructively
                                # don't pass as phantom notes when their own h3 is weak or explained!
                                has_residual_proof = (rho1 >= 1.45) or (rho2 >= 1.65)
                                has_strong_act = (act >= ref_act * 0.16) and (st["completeness"] >= 0.58)
                                # If m is a 3rd+ octave above an already-accepted octave pair (low_m - 12 also accepted,
                                # e.g. A2+A3 -> A4, C3+C4 -> C5, F3+F4 -> F5, B2+B3 -> B4), require stronger proof!
                                is_third_octave_up = (low_m - 12) in accepted_midi_set and (m >= 68)
                                if is_third_octave_up:
                                    k3_bin = st["h_peak_bins"][3]
                                    pred_h3 = (
                                        max(lower_v_hat[k3_bin - 1], lower_v_hat[k3_bin], lower_v_hat[k3_bin + 1])
                                        if (1 < k3_bin < self.max_bin)
                                        else 0.0
                                    )
                                    rho3 = (st["h_peaks"][3] / pred_h3) if pred_h3 > 1e-4 else 99.0
                                    ok = (act >= ref_act * 0.35 and rho1 >= 2.2 and rho3 >= 2.2 and st["h_peaks"][3] > max_clean * 0.04)
                                else:
                                    ok = has_residual_proof or has_strong_act
                            if not ok:
                                is_overtone = True
                                break
                        else:
                            # Solo context: strictly reject solo string octave overtones
                            if low_m <= 51:
                                low_h2 = low_st["h_peaks"][2]
                                low_h3 = max(low_st["h_peaks"][3], 1e-6)
                                exp_eo = max(0.65, (low_tmpl[1] or 0.55) / max(0.08, low_tmpl[2] or 0.35))
                                eo_excess = (low_h2 / low_h3) / exp_eo
                                if is_exp:
                                    ok = (act >= low_act * 0.16) or (eo_excess >= 1.35) or (rho2 >= 1.60)
                                else:
                                    ok = (
                                        (eo_excess >= 1.75 and rho2 >= 1.85 and act >= low_act * 0.30)
                                        or (act >= low_act * 0.72 and rho2 >= 1.55)
                                    )
                                if not ok:
                                    is_overtone = True
                                    break
                            else:
                                low_h1 = low_st["h_peaks"][1] or 1e-6
                                low_h2 = low_st["h_peaks"][2]
                                low_h3 = low_st["h_peaks"][3]
                                high_h2 = st["h_peaks"][2]
                                exp_h2 = max(0.24, (low_tmpl[1] or 0.35) / max(0.12, low_tmpl[0] or 0.75))
                                oct_excess = (low_h2 / low_h1) / exp_h2
                                exp_h4 = max(0.03, (low_tmpl[3] or 0.10) / max(0.12, low_tmpl[0] or 0.75))
                                h4_excess = (high_h2 / low_h1) / exp_h4
                                if is_exp:
                                    if act < low_act * 0.14 and oct_excess < 1.15 and h4_excess < 2.2:
                                        is_overtone = True
                                        break
                                else:
                                    strong_indep = act >= low_act * 0.72 and (high_h2 > low_h1 * 0.08 or oct_excess >= 1.55)
                                    clear_h2_excess = act >= low_act * 0.34 and oct_excess >= 1.48 and (high_h2 > low_h3 * 0.90 or h4_excess >= 2.6)
                                    clear_h4_proof = act >= low_act * 0.18 and h4_excess >= 3.2 and high_h2 > max_clean * 0.035 and high_h2 > low_h3 * 0.90
                                    if not (strong_indep or clear_h2_excess or clear_h4_proof):
                                        is_overtone = True
                                        break

                    elif diff in (19, 24):
                        # Chain-consistent rule: if diff==24 and intermediate octave low_m+12 is already accepted,
                        # let low_m+12's +12 check + cumulative lowerVHat residual decide m!
                        if diff == 24 and (low_m + 12) in accepted_midi_set:
                            continue
                        if in_poly_chord_context:
                            if is_exp:
                                ok = (act >= ref_act * 0.10) or (rho1 >= 1.15) or (rho2 >= 1.35)
                            else:
                                ok = (
                                    (rho1 >= 1.48)
                                    or (rho2 >= 1.70)
                                    or (act >= ref_act * 0.20 and st["completeness"] >= 0.62)
                                )
                            if not ok:
                                is_overtone = True
                                break
                        else:
                            min_r = 0.18 if is_exp else 0.62
                            if act < low_act * min_r:
                                is_overtone = True
                                break

                    elif diff in (28, 31, 36) and not in_poly_chord_context:
                        min_r = 0.20 if is_exp else 0.68
                        if act < low_act * min_r:
                            is_overtone = True
                            break

            if is_overtone:
                continue

            if exp_set is not None:
                min_th = 0.11 if is_exp else 0.36
            elif self.use_poly_scaling and strong_poly_count >= 3 and st["completeness"] >= 0.72:
                min_th = 0.12
            else:
                min_th = 0.18 if st["completeness"] >= 0.68 else 0.25

            if rel >= min_th:
                accepted_midis.append(m)
                accepted_midi_set.add(m)
                accepted_acts[m] = act
                for k, wk in self.W_bins[m].items():
                    lower_v_hat[k] += wk * act
                frame_accepted.append(
                    {
                        "midi": m,
                        "ki": m - ABS_MIN_MIDI,
                        "act": act,
                        "rel": min(1.0, rel),
                        "cents": st["cents"],
                        "is_exp": is_exp,
                    }
                )

        if len(frame_accepted) > self.max_voices:
            frame_accepted.sort(key=lambda x: x["act"] * (1.5 if x["is_exp"] else 1.0), reverse=True)
            frame_accepted = sorted(frame_accepted[: self.max_voices], key=lambda x: x["midi"])

        # Stage 6: Multi-Frame Confirmation, Sympathetic-Ring Guard & Adaptive 145ms Strum Aggregation
        win_rms_jump = win_rms - self.prev_win_rms
        is_rms_attack = win_rms_jump > max(0.005, self.prev_win_rms * 0.30)
        is_non_falling_win_rms = self.prev_win_rms <= 1e-6 or win_rms >= self.prev_win_rms * 0.985
        is_attack = is_rms_attack or (is_non_falling_win_rms and spectral_flux > max(12.0, self.prev_flux * 1.55))
        is_still_rising = self.prev_win_rms > 1e-6 and win_rms > self.prev_win_rms * 1.12
        frame_ki_set = {x["ki"] for x in frame_accepted}
        frame_midi_set = {x["midi"] for x in frame_accepted}
        frame_act_map = {x["midi"]: x["act"] for x in frame_accepted}

        active_notes = []
        raw_onsets = []

        for midi in range(self.min_midi, self.max_midi + 1):
            ki = midi - ABS_MIN_MIDI
            if ki not in frame_ki_set:
                self.streak_frames[ki] = 0
                self.key_dom_jumped[ki] = False
                if self.active_hold_frames[ki] > 0:
                    self.active_hold_frames[ki] -= 1
                    if self.active_hold_frames[ki] > 0 and win_rms >= rms_gate * 1.40:
                        active_notes.append({"midi": midi, "rel": 0.62, "cents": 0.0, "stringPos": None})
                self.prev_key_energy[ki] *= 0.62

        bypass_strum = (not self.use_strum_aggregation) or bool(exp_set and len(exp_set) == 1 and not chord_exp) or (is_chord_expected is False)
        allow_string_id = len(frame_accepted) <= 2

        for item in frame_accepted:
            ki = item["ki"]
            m = item["midi"]
            act = item["act"]
            prev_e = self.prev_key_energy[ki]
            key_jump = act > max(4.5, prev_e * 1.75)
            dom_now = curr_dom[ki]
            dom_ref = min(self.prev_key_dom[ki], self.prev2_key_dom[ki])
            dom_jump = dom_now > max(3.0, dom_ref * 1.28)
            self.prev_key_energy[ki] = act
            self.streak_frames[ki] = min(250, self.streak_frames[ki] + 1)
            if self.streak_frames[ki] == 1:
                self.key_dom_jumped[ki] = dom_jump
            elif dom_jump:
                self.key_dom_jumped[ki] = True

            # Stage 7 string-position feature update (runs even on Frame 1!)
            str_pos = self._classify_string_position(m, clean, is_peak, ki) if allow_string_id else None

            if item["is_exp"] and (is_attack or key_jump):
                min_f = 1
            elif bypass_strum and exp_set is not None and not item["is_exp"]:
                min_f = 4
            else:
                min_f = 2
            if self.streak_frames[ki] < min_f:
                continue

            low_ki = ki - 12
            is_beating_or_decaying_oct = (
                self.use_overtone_verifier
                and not item["is_exp"]
                and low_ki >= 0
                and self.active_hold_frames[low_ki] > 0
                and not self.key_dom_jumped[ki]
                and win_rms < self.prev_win_rms * 0.98
            )
            is_sympathetic_or_decay = (
                not item["is_exp"]
                and not self.strum_active
                and not self.key_dom_jumped[ki]
                and not is_attack
                and win_rms <= self.prev_win_rms * 1.04
            )

            was_held = self.active_hold_frames[ki] > 0
            self.active_hold_frames[ki] = 5

            is_new = False
            if (not is_beating_or_decaying_oct) and (not is_sympathetic_or_decay) and (now_ms - self.last_trigger_ms[ki] > 95.0):
                if (not was_held) or (is_attack and key_jump):
                    is_new = True
                    self.last_trigger_ms[ki] = now_ms

            n_obj = {"midi": m, "rel": item["rel"], "cents": item["cents"], "act": act, "stringPos": str_pos}
            active_notes.append(n_obj)
            if is_new:
                raw_onsets.append(n_obj)

        for ki in range(TOTAL_PITCHES):
            self.prev2_key_dom[ki] = self.prev_key_dom[ki]
            self.prev_key_dom[ki] = curr_dom[ki]

        active_notes.sort(key=lambda x: x["midi"])
        if len(active_notes) > self.max_voices:
            active_notes = sorted(
                sorted(active_notes, key=lambda x: x["rel"], reverse=True)[: self.max_voices],
                key=lambda x: x["midi"],
            )

        if self.strum_active:
            for m_buf, meta in self.strum_meta.items():
                if m_buf in frame_midi_set:
                    meta["lastSeenMs"] = now_ms
                    meta["seenFrames"] += 1
                    cur_a = frame_act_map[m_buf]
                    if cur_a > meta["peakAct"]:
                        meta["peakAct"] = cur_a
                    meta["lastAct"] = cur_a

        emitted_onsets = []
        if bypass_strum:
            if self.strum_active and self.strum_buffer:
                emitted_onsets = self._flush_strum(now_ms, frame_midi_set, exp_set, early_expected=False)
            emitted_onsets.extend(raw_onsets)
        else:
            if raw_onsets:
                if not self.strum_active:
                    self.strum_active = True
                    self.strum_start_ms = now_ms
                    self.strum_last_added_ms = now_ms
                    self.strum_buffer.clear()
                    self.strum_meta.clear()
                for n in raw_onsets:
                    m = n["midi"]
                    is_new_to_buf = m not in self.strum_buffer
                    self.strum_buffer[m] = n
                    if is_new_to_buf:
                        self.strum_last_added_ms = now_ms
                    if m not in self.strum_meta:
                        self.strum_meta[m] = {
                            "firstMs": now_ms,
                            "lastSeenMs": now_ms,
                            "seenFrames": 1,
                            "peakAct": n["act"],
                            "lastAct": n["act"],
                        }
                    else:
                        self.strum_meta[m]["lastSeenMs"] = now_ms
                        self.strum_meta[m]["seenFrames"] += 1

            if self.strum_active:
                elapsed = now_ms - self.strum_start_ms
                alive_midis = {
                    m_buf for m_buf, meta in self.strum_meta.items()
                    if (m_buf in frame_midi_set) or meta["seenFrames"] >= 4
                }
                all_exp = bool(exp_set and len(exp_set) >= 2 and all(m in alive_midis for m in exp_set))
                has_adj_semitone = any((m + 1) in alive_midis for m in alive_midis)
                full_6 = (len(alive_midis) >= 6) and (not is_still_rising) and (not has_adj_semitone) and (elapsed >= 85.0)
                settled_4_5 = (
                    len(alive_midis) >= 4
                    and (not is_still_rising)
                    and (not has_adj_semitone)
                    and elapsed >= 85.0
                    and (now_ms - self.strum_last_added_ms) >= 48.0
                )
                blind_single = (
                    exp_set is None
                    and not chord_exp
                    and len(alive_midis) == 1
                    and len(frame_accepted) == 1
                    and (not is_attack)
                    and (not is_still_rising)
                    and elapsed >= 45.0
                )
                if all_exp or full_6 or settled_4_5 or blind_single or elapsed >= self.strum_window_ms:
                    emitted_onsets = self._flush_strum(now_ms, frame_midi_set, exp_set, early_expected=all_exp)

        self.prev_rms = rms
        self.prev_win_rms = win_rms
        self.prev_flux = spectral_flux

        cents_out = active_notes[0]["cents"] if len(active_notes) == 1 else None
        return {
            "silence": False,
            "unpitched": False,
            "activeMidis": [n["midi"] for n in active_notes],
            "onsetMidis": [n["midi"] for n in emitted_onsets],
            "activeNotes": active_notes,
            "centsOff": cents_out,
            "strumPending": self.strum_active,
        }


def evaluate_streaming_clip(samples, sr, detector, expected_midis=None, is_chord_expected=None):
    """Simulate real-time AudioWorklet frame streaming (4096-pt window, 1024-pt hop)."""
    detector.reset()
    onset_events = []
    cents_samples = []
    active_votes = {}
    active_frame_count = 0
    first_str_pos = None
    steady_str_positions = []

    peak_rms = 0.0
    frame_rms_list = []
    for start in range(0, len(samples) - WIN_SIZE, HOP_SIZE):
        fr = samples[start : start + WIN_SIZE]
        rr = compute_rms(fr)
        if rr > peak_rms:
            peak_rms = rr
        frame_rms_list.append((start, rr, fr))

    rms_gate = detector.silence_profile["recommendedRmsGate"]
    onset_thresh = max(rms_gate, peak_rms * 0.25)
    true_onset_ms = 100.0
    for start, rr, _ in frame_rms_list:
        if rr >= onset_thresh:
            true_onset_ms = ((start + WIN_SIZE) / float(sr)) * 1000.0
            break

    for start, _, frame in frame_rms_list:
        now_ms = ((start + WIN_SIZE) / float(sr)) * 1000.0
        res = detector.detect_frame(
            frame,
            now_ms=now_ms,
            expected_midis=expected_midis,
            is_chord_expected=is_chord_expected,
        )
        if res["onsetMidis"]:
            onset_events.append((now_ms, set(res["onsetMidis"])))
        if res["activeMidis"]:
            active_frame_count += 1
            for m in res["activeMidis"]:
                active_votes[m] = active_votes.get(m, 0) + 1
            if len(res["activeNotes"]) == 1 and res["activeNotes"][0].get("stringPos"):
                sp = res["activeNotes"][0]["stringPos"]
                if first_str_pos is None:
                    first_str_pos = sp
                steady_str_positions.append(sp)
        if res["centsOff"] is not None:
            cents_samples.append(res["centsOff"])

    if detector.strum_active and detector.strum_buffer:
        flushed = set(
            n["midi"]
            for n in detector._flush_strum(
                len(samples) / float(sr) * 1000.0,
                set(),
                set(expected_midis) if expected_midis else None,
            )
        )
        if flushed:
            onset_events.append((len(samples) / float(sr) * 1000.0, flushed))

    if onset_events:
        first_ms, pred = onset_events[0]
        latency_ms = max(0.0, first_ms - true_onset_ms)
    elif active_frame_count >= 3:
        min_v = max(3, int(math.ceil(active_frame_count * 0.30)))
        pred = {m for m, c in active_votes.items() if c >= min_v}
        latency_ms = 0.0
    else:
        pred = set()
        latency_ms = 0.0

    steady_cents = cents_samples[2:8] if len(cents_samples) > 3 else cents_samples
    med_cents = sorted(steady_cents)[len(steady_cents) // 2] if steady_cents else None
    steady_sp = steady_str_positions[min(len(steady_str_positions) - 1, 5)] if steady_str_positions else first_str_pos
    return pred, round(latency_ms, 1), med_cents, len(onset_events), first_str_pos, steady_sp


def compute_metrics(results):
    tp = fp = fn = exact = oct_err = 0
    total = len(results)
    if total == 0:
        return {
            "tp": 0,
            "fp": 0,
            "fn": 0,
            "precision": 0.0,
            "recall": 0.0,
            "f1": 0.0,
            "exactCount": 0,
            "totalSteps": 0,
            "exactMatchPct": 0.0,
            "octaveErrors": 0,
        }
    for r in results:
        gt = r["truth"]
        pred = r["pred"]
        tp += len(gt & pred)
        fp += len(pred - gt)
        fn += len(gt - pred)
        if gt == pred:
            exact += 1
        for p in (pred - gt):
            if any(abs(p - g) == 12 for g in gt):
                oct_err += 1
    prec = tp / (tp + fp) if (tp + fp) > 0 else 1.0
    rec = tp / (tp + fn) if (tp + fn) > 0 else 1.0
    f1 = 2.0 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "precision": round(prec * 100.0, 2),
        "recall": round(rec * 100.0, 2),
        "f1": round(f1 * 100.0, 2),
        "exactCount": exact,
        "totalSteps": total,
        "exactMatchPct": round(exact * 100.0 / total, 2) if total > 0 else 0.0,
        "octaveErrors": oct_err,
    }


def write_profile_files(profile_payload, profile_json_path, profile_js_path=None):
    profile_json_path = Path(profile_json_path)
    profile_json_path.parent.mkdir(parents=True, exist_ok=True)
    with open(profile_json_path, "w", encoding="utf-8") as f:
        json.dump(profile_payload, f, indent=2)

    if profile_js_path is not None:
        profile_js_path = Path(profile_js_path)
        js_content = (
            "/**\n"
            " * Auto-Generated Calibrated Steel-String Acoustic Guitar Profile\n"
            " * Generated by scripts/calibrate_guitar.py from user WAV recordings in\n"
            " * audio_dataset/guitar/samples/.\n"
            " * Covers MIDI 38 (D2 Drop-D) through MIDI 79 (G5), 12 harmonics.\n"
            " */\n\n"
            f"export const CALIBRATED_GUITAR_PROFILE = {json.dumps(profile_payload, indent=2)};\n"
        )
        profile_js_path.parent.mkdir(parents=True, exist_ok=True)
        with open(profile_js_path, "w", encoding="utf-8") as f:
            f.write(js_content)


def run_benchmark(
    use_real_wavs=False,
    dataset_dir=None,
    profile_json_out=None,
    profile_js_out=None,
    write_js=True,
):
    t0 = time.time()
    ds_dir = Path(dataset_dir) if dataset_dir else GTR_DATASET_DIR
    samples_dir = ds_dir / "samples"
    manifest_path = ds_dir / "manifest.json"
    out_json = Path(profile_json_out) if profile_json_out else (ds_dir / "calibrated_profile.json")
    out_js = (Path(profile_js_out) if profile_js_out else GTR_PROFILE_JS_PATH) if write_js else None

    sr_global = 48000
    wav_cache = {}
    steps_to_run = []
    manifest_by_id = {}

    if use_real_wavs:
        if manifest_path.exists():
            with open(manifest_path, "r", encoding="utf-8") as f:
                manifest = json.load(f)
            manifest_by_id = {s.get("id"): s for s in manifest.get("samples", []) if isinstance(s, dict) and s.get("id")}
        known_step_ids = {s["id"] for s in GUITAR_STEPS}
        for step in GUITAR_STEPS:
            m_item = manifest_by_id.get(step["id"])
            cand_path = (samples_dir / m_item["filename"]) if (m_item and m_item.get("filename")) else (samples_dir / f"{step['id']}.wav")
            if cand_path.exists():
                pcm, sr = read_wav_mono(cand_path)
                wav_cache[step["id"]] = (pcm, sr)
                sr_global = sr
                steps_to_run.append(step)
        # Also support any custom manifest entry with expectedMidis not in canonical IDs
        for sid, m_item in manifest_by_id.items():
            if sid in known_step_ids or sid in wav_cache:
                continue
            fname = m_item.get("filename")
            if not fname:
                continue
            cand_path = samples_dir / fname
            if cand_path.exists():
                pcm, sr = read_wav_mono(cand_path)
                wav_cache[sid] = (pcm, sr)
                sr_global = sr
                steps_to_run.append({
                    "id": sid,
                    "category": m_item.get("category", "fretboard_anchors"),
                    "expectedMidis": m_item.get("expectedMidis", []),
                    "targetFrets": m_item.get("targetFrets", [-1, -1, -1, -1, -1, -1]),
                    "strumType": m_item.get("strumType", "pluck"),
                    "chordSymbol": m_item.get("chordSymbol"),
                })
        if not wav_cache:
            raise RuntimeError(f"No recorded guitar WAV samples found in {samples_dir}")
        print(f"[REAL WAV MODE] Loaded {len(wav_cache)} recorded guitar WAVs from {samples_dir}")
    else:
        wav_cache = generate_synthetic_guitar_dataset(sr=48000, seed=2026)
        steps_to_run = list(GUITAR_STEPS)
        print(f"[SYNTHETIC BENCHMARK MODE] Generated {len(steps_to_run)} realistic steel-string dreadnought guitar clips @ 48 kHz")

    # Pass 1: Calibrate Room Silence Floor (with graceful default fallback for partial datasets)
    if "gtr_step_01_silence" in wav_cache:
        sil_pcm, sil_sr = wav_cache["gtr_step_01_silence"]
        silence_profile = analyze_silence(sil_pcm, sil_sr)
    else:
        silence_profile = default_silence_profile()
    print(
        f"Silence Floor: medianRMS={silence_profile['medianRms']} | "
        f"p90RMS={silence_profile['p90Rms']} | gate={silence_profile['recommendedRmsGate']}"
    )

    # Pass 2: Extract Single-Note Anchor Templates (EXPLICITLY skipping string_positions, dynamics_noise, chords!)
    anchor_map = {}
    for step in steps_to_run:
        if step["category"] in ("open_strings", "fretboard_anchors") and len(step.get("expectedMidis", [])) == 1:
            m = int(step["expectedMidis"][0])
            pcm, sr = wav_cache[step["id"]]
            anchor = extract_anchor_template(pcm, sr, m, silence_profile)
            if anchor is not None:
                anchor_map[m] = anchor

    # Pass 4a: Dynamics RMS bounds (soft pluck / hard strum)
    soft_peak = 0.032
    hard_peak = 0.240
    if "gtr_step_19_dyn_soft" in wav_cache:
        soft_pcm, _ = wav_cache["gtr_step_19_dyn_soft"]
        soft_peak = round(
            max((compute_win_rms(soft_pcm[i : i + WIN_SIZE]) for i in range(0, len(soft_pcm) - WIN_SIZE, HOP_SIZE)), default=0.032),
            5,
        )
        # Ensure recommendedRmsGate stays below 35% of soft pluck while above 1.55x p90 room noise
        p90_floor = max(0.0045, silence_profile["p90Rms"] * 1.55)
        if soft_peak > p90_floor * 2.0:
            silence_profile["recommendedRmsGate"] = round(
                max(p90_floor, min(silence_profile["recommendedRmsGate"], soft_peak * 0.35)),
                5,
            )
    if "gtr_step_20_dyn_hard" in wav_cache:
        hard_pcm, _ = wav_cache["gtr_step_20_dyn_hard"]
        hard_peak = round(
            max((compute_win_rms(hard_pcm[i : i + WIN_SIZE]) for i in range(0, len(hard_pcm) - WIN_SIZE, HOP_SIZE)), default=0.240),
            5,
        )

    # Pass 3: Interpolate 12-harmonic dictionary across MIDI 38..79
    full_templates, full_inharm = build_guitar_dictionary(anchor_map, exclude_midi=None)
    naive_templates, naive_inharm = build_naive_uncalibrated_dictionary()

    # Pass 5: Build all 5 same-pitch stringProfiles (45, 50, 55, 59, 64)
    string_profiles = build_guitar_string_profiles(wav_cache, silence_profile)

    # Pass 4b: Negative noise measurement (Step 21 chuck + wound-string slide squeak)
    chuck_sfm_meas = 0.56
    squeak_low_ratio_meas = 0.035
    if "gtr_step_21_noise_mute_slide" in wav_cache:
        neg_pcm, neg_sr = wav_cache["gtr_step_21_noise_mute_slide"]
        chuck_sfm_meas, squeak_low_ratio_meas = analyze_negative_noise_clip(neg_pcm, neg_sr, silence_profile)

    # Pass 6: 5-Model Ablation Benchmark (Strict LOOCV on single-note anchors; zero-shot on chords/noise/dynamics)
    det_naive = GuitarDetectorPy(
        sr_global,
        silence_profile,
        naive_templates,
        naive_inharm,
        string_profiles=string_profiles,
        use_artifact_gates=False,
        use_overtone_verifier=False,
        use_poly_scaling=False,
        use_strum_aggregation=False,
        use_window_edge_gate=False,
    )
    det_full = GuitarDetectorPy(sr_global, silence_profile, full_templates, full_inharm, string_profiles=string_profiles)

    res_yin = []
    res_raw_fft = []
    res_naive = []
    res_proposed = []
    res_hybrid = []

    chord_symbol_hits = 0
    chord_symbol_total = 0
    tuner_abs_cents = []
    single_latencies = []
    chord_latencies = []
    strum_event_counts = []
    neg_fp_prop = 0
    neg_fp_hyb = 0
    sil_fp_prop = 0
    sil_fp_hyb = 0

    eval_steps = [s for s in steps_to_run if s["category"] != "string_positions"]

    print("\nStep-by-step Guitar Ablation Benchmark (Strict LOOCV on Single Notes, Zero-Shot on Chords/Noise/Dynamics):")
    print(
        f"{'Step ID':<28} | {'Truth':<20} | {'YIN':<8} | {'RawFFT':<18} | "
        f"{'Naive NMF':<18} | {'Gtr KL-NMF+Strum':<20} | {'Hybrid':<20} | {'Chord'}"
    )
    print("-" * 154)

    def fmt_set(s):
        return ",".join(midi_to_name(m) for m in sorted(s)) if s else "Silence"

    for step in eval_steps:
        sid = step["id"]
        cat = step["category"]
        pcm, sr = wav_cache[sid]
        truth = set(step.get("expectedMidis", []))
        is_chord_step = (cat == "chords") or (len(truth) >= 2)

        p_yin = evaluate_model1_yin(pcm, sr, silence_profile)
        p_raw = evaluate_model2_raw_fft(pcm, sr, silence_profile)
        p_naive, _, _, _, _, _ = evaluate_streaming_clip(pcm, sr, det_naive, expected_midis=None, is_chord_expected=False)

        if cat in ("open_strings", "fretboard_anchors") and len(truth) == 1:
            held_out = next(iter(truth))
            loo_t, loo_b = build_guitar_dictionary(anchor_map, exclude_midi=held_out)
            det_eval = GuitarDetectorPy(sr, silence_profile, loo_t, loo_b, string_profiles=string_profiles)
        else:
            det_eval = det_full

        p_prop, lat_ms, med_c, n_ev, _, _ = evaluate_streaming_clip(
            pcm, sr, det_eval, expected_midis=None, is_chord_expected=None
        )
        p_hyb, lat_hyb, _, _, _, _ = evaluate_streaming_clip(
            pcm, sr, det_eval, expected_midis=truth if truth else None, is_chord_expected=is_chord_step
        )

        if sid == "gtr_step_01_silence":
            sil_fp_prop = len(p_prop)
            sil_fp_hyb = len(p_hyb)
        elif sid == "gtr_step_21_noise_mute_slide":
            neg_fp_prop = len(p_prop)
            neg_fp_hyb = len(p_hyb)

        if cat in ("open_strings", "fretboard_anchors") and med_c is not None:
            tuner_abs_cents.append(abs(med_c))
            single_latencies.append(lat_hyb)

        if cat == "chords":
            chord_latencies.append(lat_ms)
            strum_event_counts.append(n_ev)
            expected_sym = step.get("chordSymbol")
            det_sym = identify_guitar_chord(sorted(p_prop))
            chord_symbol_total += 1
            if det_sym == expected_sym:
                chord_symbol_hits += 1
        else:
            det_sym = "-"

        res_yin.append({"id": sid, "category": cat, "truth": truth, "pred": p_yin})
        res_raw_fft.append({"id": sid, "category": cat, "truth": truth, "pred": p_raw})
        res_naive.append({"id": sid, "category": cat, "truth": truth, "pred": p_naive})
        res_proposed.append({"id": sid, "category": cat, "truth": truth, "pred": p_prop})
        res_hybrid.append({"id": sid, "category": cat, "truth": truth, "pred": p_hyb})

        print(
            f"{sid:<28} | {fmt_set(truth):<20} | {fmt_set(p_yin):<8} | {fmt_set(p_raw):<18} | "
            f"{fmt_set(p_naive):<18} | {fmt_set(p_prop):<20} | {fmt_set(p_hyb):<20} | {det_sym or '-'}"
        )

    # Same-Pitch String-Position Benchmark across all 5 pairs (10 clips: Open Steps 3-7 vs Fretted Steps 32-36)
    sp_frame1_hits = 0
    sp_steady_hits = 0
    sp_total = 0
    sp_details = []
    for pair in STRING_POSITION_PAIRS:
        midi = pair["midi"]
        for step_id, exp_str, exp_fret, exp_lbl in (
            (pair["openStep"], pair["openString"], 0, pair["openLabel"]),
            (pair["fretStep"], pair["fretString"], pair["fret"], pair["fretLabel"]),
        ):
            if step_id not in wav_cache:
                continue
            pcm, sr = wav_cache[step_id]
            pred_m, _, _, _, sp_f1, sp_st = evaluate_streaming_clip(
                pcm, sr, det_full, expected_midis={midi}, is_chord_expected=False
            )
            f1_ok = bool(sp_f1 and sp_f1["detectedString"] == exp_str and sp_f1["detectedFret"] == exp_fret)
            st_ok = bool(sp_st and sp_st["detectedString"] == exp_str and sp_st["detectedFret"] == exp_fret)
            sp_total += 1
            if f1_ok:
                sp_frame1_hits += 1
            if st_ok:
                sp_steady_hits += 1
            sp_details.append((
                step_id,
                exp_lbl,
                sp_f1["stringLabel"] if sp_f1 else "None",
                sp_st["stringLabel"] if sp_st else "None",
                sp_st["stringConfidence"] if sp_st else 0.0,
                midi in pred_m,
                f1_ok,
                st_ok,
            ))

    # Extra Stress Tests in Synthetic Mode: Missing-Fundamental (h1=0%) E2 & Drop-D D2
    weak_h1_stress_passed = None
    if not use_real_wavs:
        rng_s = random.Random(9001)
        stress_ok = 0
        stress_tot = 0
        for label_s, s_midi, tuning_s, h1_scale in (
            ("E2_h1_zero", 40, "standard", 0.0),
            ("A2_h1_weak", 45, "standard", 0.15),
            ("DropD_D2_h1_zero", 38, "drop-d", 0.0),
        ):
            buf_s = _generate_room_noise(int(sr_global * 0.85), sr_global, rng_s, rms_level=0.0014)
            _add_plucked_guitar_string(
                buf_s, sr_global, string_chord_idx=0 if s_midi <= 40 else 1, fret=0,
                start_sec=0.10, amp=0.14, rng=rng_s, bend_cents=6.0,
                suppress_h1_scale=h1_scale, override_midi=s_midi,
            )
            det_s = GuitarDetectorPy(sr_global, silence_profile, full_templates, full_inharm, string_profiles=string_profiles, tuning=tuning_s)
            pred_s, _, _, _, _, _ = evaluate_streaming_clip(buf_s, sr_global, det_s, expected_midis=None, is_chord_expected=False)
            ok_s = (pred_s == {s_midi})
            stress_tot += 1
            if ok_s:
                stress_ok += 1
            print(f"[Weak-h1 Stress] {label_s:<18} -> Truth={midi_to_name(s_midi)} | Pred={fmt_set(pred_s)} | {'PASS' if ok_s else 'FAIL'}")
        weak_h1_stress_passed = (stress_ok, stress_tot)

    models = [
        ("1. Single-Frame Monophonic YIN", res_yin),
        ("2. Raw FFT Peak Picking", res_raw_fft),
        ("3. Naive Uncalibrated NMF (No Strum Agg)", res_naive),
        ("4. Guitar KL-NMF + Strum-Agg (LOOCV)", res_proposed),
        ("5. Score-Informed Hybrid Guitar Engine", res_hybrid),
    ]

    overall_summary = {}
    single_summary = {}
    chord_summary = {}
    single_cats = {"open_strings", "fretboard_anchors"}
    chord_cats = {"chords"}

    print(f"\n=== OVERALL BENCHMARK ({len(eval_steps)} GUITAR STEPS) ===")
    for label, res in models:
        m = compute_metrics(res)
        overall_summary[label] = m
        print(
            f"{label:<42}: F1={m['f1']:>6.2f}% | Prec={m['precision']:>6.2f}% | "
            f"Rec={m['recall']:>6.2f}% | Exact={m['exactCount']:>2}/{m['totalSteps']} ({m['exactMatchPct']:>5.1f}%) | "
            f"OctErr={m['octaveErrors']}"
        )

    print("\n=== SINGLE-NOTE ANCHORS ONLY (STRICT LOOCV) ===")
    for label, res in models:
        m = compute_metrics([r for r in res if r["category"] in single_cats])
        single_summary[label] = m
        print(
            f"{label:<42}: F1={m['f1']:>6.2f}% | Prec={m['precision']:>6.2f}% | "
            f"Rec={m['recall']:>6.2f}% | Exact={m['exactCount']:>2}/{m['totalSteps']} ({m['exactMatchPct']:>5.1f}%) | "
            f"OctErr={m['octaveErrors']}"
        )

    print("\n=== 4/5/6-STRING STRUMMED CHORDS (ZERO-SHOT) ===")
    for label, res in models:
        m = compute_metrics([r for r in res if r["category"] in chord_cats])
        chord_summary[label] = m
        print(
            f"{label:<42}: F1={m['f1']:>6.2f}% | Prec={m['precision']:>6.2f}% | "
            f"Rec={m['recall']:>6.2f}% | Exact={m['exactCount']:>2}/{m['totalSteps']} ({m['exactMatchPct']:>5.1f}%) | "
            f"OctErr={m['octaveErrors']}"
        )

    if sp_details:
        print("\n=== 5-PAIR SAME-PITCH STRING-POSITION CLASSIFICATION ===")
        for sid, exp_lbl, f1_lbl, st_lbl, conf, pitch_ok, f1_ok, st_ok in sp_details:
            print(
                f"  {sid:<26} | Truth={exp_lbl:<6} | Frame1={f1_lbl:<6} ({'OK' if f1_ok else 'MISS'}) | "
                f"Steady={st_lbl:<6} (conf={conf:.3f}, {'OK' if st_ok else 'MISS'}) | Pitch={'OK' if pitch_ok else 'FAIL'}"
            )

    avg_single_lat = round(sum(single_latencies) / len(single_latencies), 1) if single_latencies else 0.0
    avg_chord_lat = round(sum(chord_latencies) / len(chord_latencies), 1) if chord_latencies else 0.0
    tuner_mae = round(sum(tuner_abs_cents) / len(tuner_abs_cents), 2) if tuner_abs_cents else 0.0
    chord_sym_pct = round(100.0 * chord_symbol_hits / chord_symbol_total, 1) if chord_symbol_total else 0.0
    unified_strums = sum(1 for c in strum_event_counts if c == 1)

    print("\n=== GUITAR-SPECIFIC TELEMETRY ===")
    print(f"Silence False Positives          : Proposed={sil_fp_prop}, Hybrid={sil_fp_hyb} (Target: 0)")
    print(f"Chuck/Squeak Noise FP (Step 21)  : Proposed={neg_fp_prop}, Hybrid={neg_fp_hyb} (Target: 0)")
    print(f"Step 21 Chuck SFM / Squeak LowR  : SFM={chuck_sfm_meas} (>0.46) | LowBandRatio={squeak_low_ratio_meas} (<0.08)")
    print(f"Chord Symbol Accuracy            : {chord_symbol_hits}/{chord_symbol_total} ({chord_sym_pct}%)")
    print(f"Unified Single-Event Strums      : {unified_strums}/{len(strum_event_counts)} chords emitted in 1 unified burst")
    if sp_total:
        print(f"Same-Pitch String Position Acc   : Frame-1={sp_frame1_hits}/{sp_total} | Steady={sp_steady_hits}/{sp_total}")
    print(f"Tuner Cents MAE (anchors)        : {tuner_mae:.2f} cents")
    print(f"Mean Onset Latency               : Single-Note={avg_single_lat} ms | Strummed Chord={avg_chord_lat} ms")
    print(f"Total Benchmark Runtime          : {time.time() - t0:.2f}s")

    # Estimate empirical Helmholtz & Top-Plate body resonances from measured bass/mid anchors
    bass_anchors = [a for m, a in anchor_map.items() if 40 <= m <= 48]
    mid_anchors = [a for m, a in anchor_map.items() if 52 <= m <= 58]
    emp_a0 = round(midi_to_freq(max(bass_anchors, key=lambda a: a["peakRms"])["midi"]), 1) if bass_anchors else 102.0
    emp_t1 = round(midi_to_freq(max(mid_anchors, key=lambda a: a["peakRms"])["midi"]), 1) if mid_anchors else 192.0

    is_calibrated = bool(use_real_wavs and len(anchor_map) > 0)
    benchmark_summary = {
        "mode": "real_wav" if use_real_wavs else "synthetic_ood_benchmark",
        "anchorsCalibrated": len(anchor_map) if use_real_wavs else 0,
        "anchorsExtracted": len(anchor_map) if use_real_wavs else 0,
        "wavSamplesUsed": len(wav_cache) if use_real_wavs else 0,
        "overall": {
            "yin": overall_summary["1. Single-Frame Monophonic YIN"],
            "rawFft": overall_summary["2. Raw FFT Peak Picking"],
            "naiveNmf": overall_summary["3. Naive Uncalibrated NMF (No Strum Agg)"],
            "guitarKlNmfLoocv": overall_summary["4. Guitar KL-NMF + Strum-Agg (LOOCV)"],
            "hybridScoreInformed": overall_summary["5. Score-Informed Hybrid Guitar Engine"],
        },
        "singleNoteLoocv": single_summary["4. Guitar KL-NMF + Strum-Agg (LOOCV)"],
        "strummedChordsZeroShot": chord_summary["4. Guitar KL-NMF + Strum-Agg (LOOCV)"],
        "strummedChordsHybrid": chord_summary["5. Score-Informed Hybrid Guitar Engine"],
        "silenceFalsePositives": sil_fp_prop,
        "negativeNoiseFalsePositives": neg_fp_prop,
        "chordSymbolAccuracyPct": chord_sym_pct,
        "stringPositionFrame1Acc": f"{sp_frame1_hits}/{sp_total}",
        "stringPositionSteadyAcc": f"{sp_steady_hits}/{sp_total}",
        "tunerCentsMae": tuner_mae,
        "meanSingleLatencyMs": avg_single_lat,
        "meanChordLatencyMs": avg_chord_lat,
        "weakH1Stress": f"{weak_h1_stress_passed[0]}/{weak_h1_stress_passed[1]}" if weak_h1_stress_passed else None,
    }

    profile_payload = {
        "version": "1.0.0-guitar-calibrated" if is_calibrated else "1.0.0-guitar-default",
        "calibrated": is_calibrated,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "instrument": {
            "type": "guitar",
            "stringMaterial": "steel-phosphor-bronze",
            "defaultTuning": "standard",
            "minMidi": ABS_MIN_MIDI,
            "maxMidi": ABS_MAX_MIDI,
            "playableMinMidi": PLAYABLE_MIN_MIDI,
            "playableMaxMidi": PLAYABLE_MAX_MIDI,
            "numPitches": TOTAL_PITCHES,
            "numStrings": 6,
            "maxFret": 12,
            "concertA4Hz": 440.0,
            "tunings": GUITAR_TUNINGS,
        },
        "dsp": {
            "windowSize": WIN_SIZE,
            "fftSize": FFT_SIZE,
            "hopSize": HOP_SIZE,
            "numHarmonics": NUM_HARMONICS,
            "calibrationSampleRate": sr_global,
            "hpfHzStandard": HPF_HZ_STANDARD,
            "hpfHzDropD": HPF_HZ_DROP_D,
            "maxFreqHz": MAX_FREQ_HZ,
            "strumWindowMs": STRUM_WINDOW_MS,
            "pluckFlatnessGate": PLUCK_FLATNESS_GATE,
            "squeakLowBandRatioMin": LOW_BAND_RATIO_GATE,
            "lowBandRatioGate": LOW_BAND_RATIO_GATE,
            "windowEdgeRatioGate": WINDOW_EDGE_RATIO_GATE,
            "maxVoices": MAX_VOICES,
        },
        "acoustics": {
            "helmholtzHz": emp_a0 if is_calibrated else 102.0,
            "helmholtzQ": 5.5,
            "topPlateHz": emp_t1 if is_calibrated else 192.0,
            "topPlateQ": 4.8,
            "crossDipoleHz": 415.0,
            "pluckBendCentsMax": 16.0,
        },
        "silenceProfile": silence_profile,
        "dynamics": {
            "softPluckPeakRms": soft_peak,
            "hardStrumPeakRms": hard_peak,
        },
        "noiseRejection": {
            "chuckFlatnessMeasured": chuck_sfm_meas,
            "squeakLowBandRatioMeasured": squeak_low_ratio_meas,
            "negativeStepFalsePositives": neg_fp_prop,
        },
        "anchors": {str(k): v for k, v in sorted(anchor_map.items())} if use_real_wavs else {},
        "templates": {str(k): v for k, v in sorted(full_templates.items())},
        "inharmonicity": {str(k): v for k, v in sorted(full_inharm.items())},
        "stringProfiles": string_profiles,
        "benchmarkSummary": benchmark_summary,
    }
    if use_real_wavs and not is_calibrated:
        warn_msg = "No single-note guitar anchor templates could be extracted. Record at least one open-string or fretboard anchor step."
        profile_payload["warning"] = warn_msg
        benchmark_summary["warning"] = warn_msg

    if use_real_wavs:
        write_profile_files(profile_payload, out_json, out_js)
        written_msg = f"{out_json} and {out_js}" if out_js is not None else str(out_json)
        print(f"\nWrote real calibrated guitar profile to {written_msg}.")
    else:
        print("\n[Note] Synthetic mode never overwrites real calibration; run --real-wavs after recording WAVs.")

    return profile_payload


def main():
    parser = argparse.ArgumentParser(description="Steel-String Acoustic Guitar Calibration & Polyphonic Detection Benchmark")
    parser.add_argument(
        "--synthetic-benchmark",
        action="store_true",
        help="Run realistic synthetic dreadnought steel-string ablation benchmark (default if no real WAVs exist)",
    )
    parser.add_argument(
        "--real-wavs",
        action="store_true",
        help="Force real WAV calibration from audio_dataset/guitar/samples/",
    )
    parser.add_argument(
        "--dataset-dir",
        type=str,
        default=None,
        help="Optional override dataset directory (for isolated temp-dir testing)",
    )
    parser.add_argument(
        "--profile-json-out",
        type=str,
        default=None,
        help="Optional override path for calibrated_profile.json output",
    )
    parser.add_argument(
        "--profile-js-out",
        type=str,
        default=None,
        help="Optional override path for guitar_profile.js output",
    )
    parser.add_argument(
        "--no-write-js",
        action="store_true",
        help="Skip writing JS profile file (useful for isolated dry-run tests)",
    )
    args = parser.parse_args()

    ds_dir = Path(args.dataset_dir) if args.dataset_dir else GTR_DATASET_DIR
    s_dir = ds_dir / "samples"
    m_path = ds_dir / "manifest.json"
    has_real_wavs = (
        (m_path.exists() or s_dir.exists())
        and s_dir.exists()
        and any(s_dir.glob("*.wav"))
    )
    use_real = bool(args.real_wavs or (has_real_wavs and not args.synthetic_benchmark))
    run_benchmark(
        use_real_wavs=use_real,
        dataset_dir=args.dataset_dir,
        profile_json_out=args.profile_json_out,
        profile_js_out=args.profile_js_out,
        write_js=not args.no_write_js,
    )


if __name__ == "__main__":
    main()
