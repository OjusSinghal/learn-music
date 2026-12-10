#!/usr/bin/env python3
"""
Practice Session Recording Analyzer (Piano, Ukulele, Guitar & Vocal)
====================================================================
Inspects automatically saved last-completed-session recordings stored in
`session_recordings/<instrument>/<session_id>.{wav,json}`.

Usage:
  python3 scripts/analyze_session.py                         # List all recorded sessions
  python3 scripts/analyze_session.py --latest                # Analyze most recent session
  python3 scripts/analyze_session.py ukulele uku_l1_1_p1     # Analyze specific session
  python3 scripts/analyze_session.py guitar gtr_l1_1_p1      # Analyze guitar session
  python3 scripts/analyze_session.py vocal voc_l1_1_p1       # Analyze vocal session
"""

import json
import math
import os
import struct
import sys
import wave
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
REC_DIR = BASE_DIR / "session_recordings"
INDEX_PATH = REC_DIR / "index.json"
NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
SWARA_NAMES = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma#", "Pa", "dha", "Dha", "ni", "Ni"]
VALID_INSTRUMENTS = ("piano", "ukulele", "guitar", "vocal")
INSTRUMENT_LABELS = {
    "piano": "PIANO",
    "ukulele": "UKULELE",
    "guitar": "GUITAR",
    "vocal": "VOCAL",
}


def midi_name(m):
    if m is None:
        return "--"
    return f"{NOTE_NAMES[int(m) % 12]}{int(m) // 12 - 1}"


def swara_name(pitch, sa_midi=49):
    if pitch is None:
        return "--"
    offset = int(round(pitch)) - int(round(sa_midi))
    idx = offset % 12
    saptak = offset // 12
    base = SWARA_NAMES[idx]
    if saptak < 0:
        return f".{base}"
    if saptak > 0:
        return f"{base}'"
    return base


def load_index():
    if not INDEX_PATH.exists():
        return []
    try:
        data = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
        return data.get("recordings", []) if isinstance(data, dict) else []
    except Exception:
        return []


def inspect_wav(wav_path):
    if not wav_path.exists():
        return None
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)
    if sw != 2:
        return {"sr": sr, "channels": ch, "durationSec": nframes / max(1, sr)}
    samples = [s[0] / 32768.0 for s in struct.iter_unpack("<h", raw)]
    n = len(samples)
    peak = max((abs(x) for x in samples), default=0.0)
    rms = math.sqrt(sum(x * x for x in samples) / n) if n else 0.0
    clipped = sum(1 for x in samples if abs(x) >= 0.999)
    return {
        "sr": sr,
        "channels": ch,
        "numSamples": n,
        "durationSec": round(n / max(1, sr), 2),
        "rms": round(rms, 4),
        "peakAmp": round(peak, 4),
        "clippedSamples": clipped,
        "fileSizeBytes": wav_path.stat().st_size,
    }


def list_sessions():
    recs = load_index()
    if not recs:
        print(f"No completed practice sessions recorded yet under {REC_DIR}")
        print("Enable Mic in Studio and finish any lesson part or song to auto-save its last session.")
        return
    print(f"Recorded Last Sessions ({len(recs)} total) in {REC_DIR}:")
    print("-" * 104)
    print(f"{'Inst':<8} {'Session ID':<24} {'Acc':>6} {'Perf':>5} {'Good':>5} {'Miss':>5} {'Extra':>6} {'Dur':>6}  Title")
    print("-" * 104)
    for r in recs:
        print(
            f"{r.get('instrument', '?'):<8} "
            f"{r.get('sessionId', '?'):<24} "
            f"{r.get('accuracy', 0):>5.1f}% "
            f"{r.get('perfectCount', 0):>5} "
            f"{r.get('goodCount', 0):>5} "
            f"{r.get('missedCount', 0):>5} "
            f"{r.get('wrongCount', 0):>6} "
            f"{r.get('durationSec', 0):>5.1f}s  "
            f"{r.get('pieceTitle', '')}"
        )


def analyze_session(instrument, session_id):
    instrument = str(instrument or "").strip().lower()
    if instrument not in VALID_INSTRUMENTS:
        print(
            f"Error: Unsupported instrument '{instrument}'. Expected one of: {', '.join(VALID_INSTRUMENTS)}",
            file=sys.stderr,
        )
        sys.exit(2)

    meta_path = REC_DIR / instrument / f"{session_id}.json"
    wav_path = REC_DIR / instrument / f"{session_id}.wav"
    if not meta_path.exists():
        print(f"Error: Session telemetry not found at {meta_path}", file=sys.stderr)
        sys.exit(1)

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    wav_stats = inspect_wav(wav_path)
    acc = meta.get("accuracyBreakdown", {})
    pb = meta.get("playback", {})
    vocal_cfg = pb.get("vocalConfig") if isinstance(pb.get("vocalConfig"), dict) else {}
    sa_midi = vocal_cfg.get("saMidi") or vocal_cfg.get("tonicSaMidi") or meta.get("saMidi") or 49

    inst_label = INSTRUMENT_LABELS.get(instrument, instrument.upper())
    print("=" * 84)
    print(f"SESSION REPORT: [{inst_label}] {meta.get('pieceTitle', session_id)} ({session_id})")
    print("=" * 84)
    print(f"  Completed:   {meta.get('completedAt', '?')}  | Mode: {pb.get('mode', '?')} | Tempo: {pb.get('bpm')} BPM × {pb.get('tempoMultiplier', 1.0)}")
    print(f"  Audio Flags: Play-Along={pb.get('referenceAudioEnabled')} | Backing={pb.get('backingAudioEnabled')} | Metronome={pb.get('metronomeEnabled')} | MicSens={pb.get('micSensitivity')}")
    if instrument == "guitar":
        g_tuning = pb.get("tuning") or meta.get("tuning") or "standard"
        print(f"  Guitar Cfg:  Tuning={g_tuning} | 6-String Steel Acoustic (E2-A2-D3-G3-B3-E4)")
    if instrument == "vocal" or vocal_cfg:
        v_type = vocal_cfg.get("voiceType") or vocal_cfg.get("voiceProfile") or "auto"
        v_tuning = vocal_cfg.get("tuning") or vocal_cfg.get("tuningSystem") or "just"
        v_raga = meta.get("raga") or pb.get("raga") or "-"
        v_taal = meta.get("taal") or pb.get("taal") or "-"
        print(
            f"  Vocal Cfg:   Voice={v_type} | Sa={midi_name(sa_midi)} (MIDI {sa_midi}) | "
            f"Tuning={v_tuning} | Raga={v_raga} | Taal={v_taal}"
        )
    if wav_stats:
        print(
            f"  WAV File:    {wav_path.name} ({wav_stats['durationSec']}s @ {wav_stats['sr']} Hz, "
            f"{wav_stats['fileSizeBytes'] / 1024:.1f} KB, RMS={wav_stats['rms']}, Peak={wav_stats['peakAmp']}, Clipped={wav_stats['clippedSamples']})"
        )
    else:
        print("  WAV File:    (missing)")

    print("\n--- Accuracy Breakdown ---")
    print(f"  Accuracy:    {acc.get('accuracy', 0)}%  [Score: {acc.get('score', 0)}, Max Streak: {acc.get('maxStreak', 0)}]")
    print(
        f"  Counts:      Perfect={acc.get('perfectCount', 0)} | Early/Late={acc.get('goodCount', 0)} | "
        f"Missed={acc.get('missedCount', 0)} | Extra/Wrong={acc.get('wrongCount', 0)} | Total Active={acc.get('totalActiveNotes', 0)}"
    )
    print(f"  Formula:     {acc.get('weightedHits', 0)} / {acc.get('denominator', 0)} = {acc.get('accuracy', 0)}%")

    notes = meta.get("scoreNotes", [])
    deltas = [n["deltaMs"] for n in notes if isinstance(n.get("deltaMs"), (int, float))]
    if deltas:
        mean_dt = sum(deltas) / len(deltas)
        abs_dt = sum(abs(d) for d in deltas) / len(deltas)
        print(f"  Hit Timing:  Mean signed delta = {mean_dt:+.1f} ms | Mean |delta| = {abs_dt:.1f} ms | Range = [{min(deltas):+d}, {max(deltas):+d}] ms")

    non_perfect = [
        n for n in notes
        if str(n.get("hitQuality") or "").lower() != "perfect" or n.get("state") != "correct"
    ]
    if non_perfect:
        print(f"\n--- Non-Perfect Score Notes ({len(non_perfect)}) ---")
        for n in non_perfect:
            swara_tag = ""
            if instrument == "vocal":
                sw = n.get("displayLabel") or n.get("swaraName") or n.get("swara") or swara_name(n.get("pitch"), sa_midi)
                swara_tag = f" swara={sw:<5}"
            print(
                f"  Note #{n.get('index'):>3} @ t={n.get('time', 0):6.3f}s  "
                f"{midi_name(n.get('pitch')):<3} (MIDI {n.get('pitch')}){swara_tag}  "
                f"state={n.get('state'):<7} quality={str(n.get('hitQuality')):<7} delta={n.get('deltaMs')} ms"
            )
    else:
        print("\n--- Non-Perfect Score Notes: NONE (100% Perfect on all score notes) ---")

    wrong_evts = [e for e in meta.get("evaluatorEvents", []) if e.get("kind") == "wrong"]
    onsets = meta.get("detectorOnsets", [])
    if wrong_evts:
        print(f"\n--- Extra / Off-Target Detections ({len(wrong_evts)}) ---")
        for e in wrong_evts:
            # Find nearest detector onset within 40 ms
            near = min(onsets, key=lambda o: abs(o.get("audioSec", -99) - e.get("audioSec", 0)), default=None)
            extra_info = ""
            if near and abs(near.get("audioSec", -99) - e.get("audioSec", 0)) <= 0.05:
                extra_info = f" rms={near.get('rms')} active={near.get('activeMidis')} exp={near.get('expectedMidis')}"
                if instrument == "vocal":
                    f0 = near.get("f0Hz") or near.get("dominantFreq")
                    sw = near.get("swaraName") or near.get("swara")
                    cents = near.get("centsOff")
                    if f0 is not None or sw is not None or cents is not None:
                        extra_info += f" f0={f0}Hz swara={sw} cents={cents}"
            print(
                f"  wav={e.get('audioSec', 0):6.3f}s  song={e.get('songTimeSec', 0):6.3f}s  "
                f"pitch={midi_name(e.get('playedMidi')):<3} ({e.get('playedMidi')}){extra_info}"
            )
    else:
        print("\n--- Extra / Off-Target Detections: NONE (0 wrong events) ---")


def main():
    args = sys.argv[1:]
    if not args or args[0] in ("--list", "-l"):
        list_sessions()
        return
    if args[0] == "--latest":
        recs = load_index()
        if not recs:
            list_sessions()
            return
        latest = recs[0]
        analyze_session(latest["instrument"], latest["sessionId"])
        return
    if len(args) >= 2:
        analyze_session(args[0].lower(), args[1])
        return
    print("Usage: python3 scripts/analyze_session.py [--list | --latest | <piano|ukulele|guitar|vocal> <session_id>]")
    sys.exit(2)


if __name__ == "__main__":
    main()
