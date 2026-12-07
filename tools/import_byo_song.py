#!/usr/bin/env python3
"""
Learn Music — $0.00 Local BYO Song Importer (Apple M5 Factory CLI)

Pure-Python stdlib entrypoint that invokes the isolated Python 3.11 venv in
~/music-factory/audio-post/.venv (zero sudo, zero paid APIs, zero cloud uploads)
to transform a user-owned local audio file (MP3/FLAC/WAV/M4A/OGG) into a private,
.gitignored two-stem Learn Music backing pack under:
    <repo>/audio_packs/<song_id>/
        band.m4a           (stereo 64 kbps AAC-LC, minus target instrument & vocal)
        vocal.m4a          (mono 48 kbps AAC-LC, isolated lead vocal)
        beat_grid.json     (Beat This! beat/downbeat timestamps & median BPM)
        lyrics.json        (mlx-whisper karaoke line timestamps, optional)
        melody.mid         (Basic Pitch vocal melody draft, optional)
        pack_manifest.json (Learn Music backingConfig-compatible pack metadata)

LEGAL BOUNDARY:
- Only process audio files you legally own on your local machine.
- Output writes strictly to .gitignored `audio_packs/` (NEVER tracked in git).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Dict, List, Optional

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_FACTORY_HOME = Path.home() / "music-factory"
DEFAULT_OUTPUT_ROOT = REPO_ROOT / "audio_packs"
VALID_INSTRUMENTS = ("piano", "ukulele", "guitar")

# Default MIT stem separation models supported by python-audio-separator:
# - htdemucs_6s.yaml: 100% MIT 6-stem (vocals, drums, bass, guitar, piano, other)
# - model_mel_band_roformer_ep_3005_sdr_11.4360.ckpt: MIT vocal/instrumental isolator
DEFAULT_SEPARATOR_MODELS = {
    "guitar": "htdemucs_6s.yaml",
    "piano": "htdemucs_6s.yaml",
    "ukulele": "htdemucs_6s.yaml",
}


def sanitize_song_id(raw: str) -> str:
    cleaned = re.sub(r"[^a-z0-9_-]+", "_", raw.strip().lower()).strip("_")
    if not cleaned:
        raise ValueError("song_id must contain at least one alphanumeric character")
    return cleaned[:64]


def factory_env(factory_home: Path) -> Dict[str, str]:
    env = os.environ.copy()
    local_bin = str(Path.home() / ".local" / "bin")
    if local_bin not in env.get("PATH", ""):
        env["PATH"] = f"{local_bin}:{env.get('PATH', '')}"
    # 16 GB Apple M5 Unified Memory safety guards
    env.setdefault("AUDIO_SEPARATOR_MPS_BUFFER_BUDGET_GIB", "8")
    env.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
    env.setdefault("TOKENIZERS_PARALLELISM", "false")
    env["MUSIC_FACTORY_HOME"] = str(factory_home)
    return env


def get_audio_post_python(factory_home: Path) -> Path:
    return factory_home / "audio-post" / ".venv" / "bin" / "python"


def run_factory_check(factory_home: Path) -> int:
    py = get_audio_post_python(factory_home)
    ace_dir = factory_home / "ace-step-1.5"
    print(f"Factory Home      : {factory_home}")
    print(f"Audio-Post Python : {py} ({'OK' if py.exists() else 'MISSING'})")
    print(f"ACE-Step 1.5 Dir  : {ace_dir} ({'OK' if ace_dir.exists() else 'MISSING'})")
    print(f"macOS afconvert   : {'OK' if Path('/usr/bin/afconvert').exists() else 'MISSING'}")
    print(f"Output Root       : {DEFAULT_OUTPUT_ROOT} (gitignored)")

    if not py.exists():
        print("\nERROR: ~/music-factory/audio-post/.venv is missing.", file=sys.stderr)
        return 1

    check_code = r"""
import importlib, json, sys
mods = ["audio_separator", "beat_this", "mlx_whisper", "av", "soundfile", "numpy", "torch"]
optional_mods = ["basic_pitch"]
results = {}
for m in mods + optional_mods:
    try:
        mod = importlib.import_module(m)
        results[m] = getattr(mod, "__version__", "installed")
    except Exception as e:
        results[m] = f"MISSING ({type(e).__name__}: {e})"
try:
    import torch
    results["torch_mps_available"] = bool(torch.backends.mps.is_available())
except Exception:
    results["torch_mps_available"] = False
print(json.dumps(results, indent=2))
missing_req = [m for m in mods if str(results[m]).startswith("MISSING")]
sys.exit(1 if missing_req else 0)
"""
    proc = subprocess.run(
        [str(py), "-c", check_code],
        env=factory_env(factory_home),
        text=True,
        capture_output=True,
    )
    print("\nAudio-Post Environment Check:")
    print(proc.stdout.strip())
    if proc.stderr.strip():
        print(proc.stderr.strip(), file=sys.stderr)
    return proc.returncode


def run_stage_decode_trim(
    py: Path,
    env: Dict[str, str],
    input_path: Path,
    out_wav: Path,
    start_sec: float,
    duration_sec: Optional[float],
) -> None:
    """Stage 1: Decode any audio format to 44.1 kHz stereo PCM16 WAV via PyAV."""
    code = r"""
import sys, av, numpy as np, soundfile as sf

inp, outp, start_s, dur_s = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]
dur = None if dur_s == "NONE" else float(dur_s)
sr = 44100
resampler = av.AudioResampler(format="flt", layout="stereo", rate=sr)
chunks = []
with av.open(inp) as container:
    stream = next(s for s in container.streams if s.type == "audio")
    for frame in container.decode(stream):
        for rframe in resampler.resample(frame):
            arr = rframe.to_ndarray()
            # PyAV interleaved flt shape can be (1, 2*N) or planar (2, N)
            if arr.ndim == 2 and arr.shape[0] == 2:
                chunks.append(arr.T)
            else:
                chunks.append(arr.reshape(-1, 2))
if not chunks:
    raise RuntimeError("No audio frames decoded from input file")
audio = np.concatenate(chunks, axis=0).astype(np.float32)
s0 = max(0, int(round(start_s * sr)))
if dur is not None and dur > 0:
    n = int(round(dur * sr))
    audio = audio[s0:s0 + n]
else:
    audio = audio[s0:]
if audio.shape[0] < sr:
    raise RuntimeError(f"Trimmed clip too short ({audio.shape[0]/sr:.2f}s)")
sf.write(outp, audio, sr, subtype="PCM_16")
print(f"Decoded & trimmed: {audio.shape[0]/sr:.3f}s -> {outp}")
"""
    subprocess.run(
        [str(py), "-c", code, str(input_path), str(out_wav), str(start_sec), "NONE" if duration_sec is None else str(duration_sec)],
        env=env,
        check=True,
    )


def run_stage_separate_and_mix(
    py: Path,
    env: Dict[str, str],
    src_wav: Path,
    work_dir: Path,
    target_instrument: str,
    separator_model: str,
    band_wav: Path,
    vocal_wav: Path,
) -> None:
    """Stage 2 (isolated subprocess): Run audio-separator on MPS & mix clean minus-target band + vocal."""
    code = r"""
import os, sys, glob, numpy as np, soundfile as sf
from audio_separator.separator import Separator

src_wav, work_dir, target_inst, model_name, band_out, vocal_out = sys.argv[1:7]
stems_dir = os.path.join(work_dir, "stems")
os.makedirs(stems_dir, exist_ok=True)

sep = Separator(
    output_dir=stems_dir,
    output_format="WAV",
    normalization_threshold=0.95,
    demucs_params={"segment_size": "Default", "shifts": 1, "overlap": 0.25},
    mdx_params={"hop_length": 1024, "segment_size": 256, "overlap": 0.25, "batch_size": 1},
)
sep.load_model(model_filename=model_name)
outputs = sep.separate(src_wav)
stem_paths = [os.path.join(stems_dir, p) if not os.path.isabs(p) else p for p in outputs]
print("Separated stems:", [os.path.basename(p) for p in stem_paths])

def soft_limit(x, ceiling_db=-1.5):
    ceil = 10.0 ** (ceiling_db / 20.0)
    knee = ceil * 0.85
    ax = np.abs(x)
    over = ax > knee
    out = x.copy()
    if np.any(over):
        excess = (ax[over] - knee) / (ceil - knee)
        out[over] = np.sign(x[over]) * (knee + (ceil - knee) * np.tanh(excess))
    peak = float(np.max(np.abs(out)))
    if peak > ceil:
        out *= ceil / peak
    return out

def normalize_audio(x, target_rms_db, sr=44100):
    rms = float(np.sqrt(np.mean(x ** 2)))
    if rms > 1e-8:
        x = x * (10.0 ** (target_rms_db / 20.0) / rms)
    x = soft_limit(x, -1.5)
    n_fade = min(int(sr * 0.02), x.shape[0] // 4)
    if n_fade > 0:
        ramp = np.linspace(0.0, 1.0, n_fade, dtype=np.float32)[:, None]
        x[:n_fade] *= ramp
        x[-n_fade:] *= ramp[::-1]
    return x

def stem_label(path):
    low = os.path.basename(path).lower()
    for tag in ("vocals", "vocal", "instrumental", "drums", "bass", "guitar", "piano", "other"):
        if f"({tag})" in low or f"_{tag}." in low or tag in low:
            return tag
    return "other"

# Identify vocal stem and band stems (excluding vocal + target instrument)
exclude_tags = {"vocals", "vocal"}
if target_inst in ("guitar", "piano"):
    exclude_tags.add(target_inst)

vocal_arr = None
band_arr = None
sr_out = 44100
for p in stem_paths:
    data, sr = sf.read(p, dtype="float32", always_2d=True)
    sr_out = sr
    tag = stem_label(p)
    if tag in ("vocals", "vocal"):
        vocal_arr = data if vocal_arr is None else (vocal_arr[:len(data)] + data[:len(vocal_arr)])
    elif tag not in exclude_tags:
        if band_arr is None:
            band_arr = data.copy()
        else:
            m = min(len(band_arr), len(data))
            band_arr[:m] += data[:m]

if band_arr is None:
    band_arr, sr_out = sf.read(src_wav, dtype="float32", always_2d=True)
if vocal_arr is None:
    vocal_arr = np.zeros((band_arr.shape[0], 1), dtype=np.float32)

band_norm = normalize_audio(band_arr, -15.0, sr_out)
vocal_mono = vocal_arr.mean(axis=1, keepdims=True)
vocal_norm = normalize_audio(vocal_mono, -15.5, sr_out)

sf.write(band_out, band_norm, sr_out, subtype="PCM_16")
sf.write(vocal_out, vocal_norm, sr_out, subtype="PCM_16")
print(f"Wrote band ({band_norm.shape}) & vocal ({vocal_norm.shape}) cleanly.")
"""
    subprocess.run(
        [str(py), "-c", code, str(src_wav), str(work_dir), target_instrument, separator_model, str(band_wav), str(vocal_wav)],
        env=env,
        check=True,
    )


def run_stage_beat_grid(
    py: Path,
    env: Dict[str, str],
    band_wav: Path,
    out_json: Path,
) -> Dict[str, object]:
    """Stage 3 (isolated subprocess): Beat This! beat & downbeat tracker."""
    code = r"""
import json, sys, numpy as np
from beat_this.inference import File2Beats

wav_path, json_path = sys.argv[1], sys.argv[2]
tracker = File2Beats(checkpoint_path="final0", device="cpu", dbn=False)
beats, downbeats = tracker(wav_path)
beats = [float(b) for b in beats]
downbeats_set = set(round(float(d), 3) for d in downbeats)

bpm = 100.0
if len(beats) >= 2:
    diffs = np.diff(beats)
    diffs = diffs[(diffs > 0.25) & (diffs < 1.5)]
    if len(diffs) > 0:
        bpm = round(float(60.0 / np.median(diffs)), 2)

grid = []
bar = 0
beat_in_bar = 1
for b in beats:
    is_db = any(abs(b - d) < 0.04 for d in downbeats_set)
    if is_db or bar == 0:
        bar += 1
        beat_in_bar = 1
    else:
        beat_in_bar += 1
    grid.append({"bar": bar, "beat": beat_in_bar, "time": round(b, 4)})

payload = {"bpm": bpm, "beatCount": len(grid), "beatGrid": grid}
with open(json_path, "w", encoding="utf-8") as f:
    json.dump(payload, f, indent=2)
print(f"Beat This!: estimated {bpm} BPM ({len(grid)} beats)")
"""
    subprocess.run([str(py), "-c", code, str(band_wav), str(out_json)], env=env, check=True)
    return json.loads(out_json.read_text(encoding="utf-8"))


def run_stage_lyrics(
    py: Path,
    env: Dict[str, str],
    vocal_wav: Path,
    language: Optional[str],
    out_json: Path,
) -> List[Dict[str, object]]:
    """Stage 4a (isolated subprocess): mlx-whisper karaoke line alignment."""
    code = r"""
import json, sys, mlx_whisper

wav_path, lang, json_path = sys.argv[1], sys.argv[2], sys.argv[3]
kwargs = {
    "path_or_hf_repo": "mlx-community/whisper-large-v3-turbo",
    "word_timestamps": True,
}
if lang and lang != "auto":
    kwargs["language"] = lang

res = mlx_whisper.transcribe(wav_path, **kwargs)
lines = []
for seg in res.get("segments", []):
    txt = str(seg.get("text", "")).strip()
    if not txt:
        continue
    lines.append({
        "time": round(float(seg.get("start", 0.0)), 3),
        "endTime": round(float(seg.get("end", 0.0)), 3),
        "text": txt,
        "lang": res.get("language", lang or "en"),
        "translation": "",
    })
with open(json_path, "w", encoding="utf-8") as f:
    json.dump(lines, f, indent=2, ensure_ascii=False)
print(f"mlx-whisper: aligned {len(lines)} lyric lines (lang={res.get('language')})")
"""
    subprocess.run(
        [str(py), "-c", code, str(vocal_wav), language or "auto", str(out_json)],
        env=env,
        check=True,
    )
    return json.loads(out_json.read_text(encoding="utf-8"))


def run_stage_melody_midi(
    py: Path,
    env: Dict[str, str],
    vocal_wav: Path,
    out_mid: Path,
) -> bool:
    """Stage 4b (isolated subprocess, optional): Basic Pitch vocal melody MIDI draft."""
    code = r"""
import sys
try:
    from basic_pitch.inference import predict
except ImportError:
    print("Basic Pitch not installed in audio-post venv; skipping melody.mid draft.")
    sys.exit(0)
wav_path, mid_path = sys.argv[1], sys.argv[2]
_, midi_data, _ = predict(wav_path)
midi_data.write(mid_path)
print(f"Basic Pitch: wrote vocal melody MIDI -> {mid_path}")
"""
    subprocess.run([str(py), "-c", code, str(vocal_wav), str(out_mid)], env=env, check=True)
    return out_mid.exists()


def encode_m4a(src_wav: Path, dst_m4a: Path, channels: int, bitrate: int, py: Path, env: Dict[str, str]) -> None:
    """Stage 5: Encode universal AAC-LC .m4a via macOS afconvert (or PyAV fallback)."""
    afconvert = Path("/usr/bin/afconvert")
    if afconvert.exists():
        subprocess.run(
            [
                str(afconvert),
                "-f", "m4af",
                "-d", "aac@44100",
                "-c", str(channels),
                "-b", str(bitrate),
                str(src_wav),
                str(dst_m4a),
            ],
            check=True,
        )
        return

    code = r"""
import sys, av
inp, outp, ch, br = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
layout = "mono" if ch == 1 else "stereo"
with av.open(inp) as ic, av.open(outp, "w", format="ipod") as oc:
    ist = next(s for s in ic.streams if s.type == "audio")
    ost = oc.add_stream("aac", rate=44100)
    ost.layout = layout
    ost.bit_rate = br
    resampler = av.AudioResampler(format="fltp", layout=layout, rate=44100)
    for frame in ic.decode(ist):
        for rf in resampler.resample(frame):
            for pkt in ost.encode(rf):
                oc.mux(pkt)
    for pkt in ost.encode(None):
        oc.mux(pkt)
"""
    subprocess.run([str(py), "-c", code, str(src_wav), str(dst_m4a), str(channels), str(bitrate)], env=env, check=True)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="import_byo_song.py",
        description="Learn Music $0.00 Local BYO Song Importer targeting ~/music-factory/audio-post.",
    )
    p.add_argument("--check", action="store_true", help="Verify ~/music-factory Python 3.11 tools & MPS readiness, then exit.")
    p.add_argument("--input", type=Path, help="Path to local user-owned audio file (MP3, FLAC, WAV, M4A, OGG).")
    p.add_argument("--song-id", type=str, help="Short slug ID for output folder audio_packs/<song_id>/ (defaults to input filename).")
    p.add_argument("--target-instrument", choices=VALID_INSTRUMENTS, default="guitar", help="Instrument to remove from the band stem (default: guitar).")
    p.add_argument("--title", type=str, default="", help="Display song title for pack_manifest.json.")
    p.add_argument("--artist", type=str, default="Personal BYO Import", help="Artist label for pack_manifest.json.")
    p.add_argument("--language", type=str, default="auto", help="ISO language code for Whisper lyric alignment (en, es, hi, pt, fr, ja, or auto).")
    p.add_argument("--start-sec", type=float, default=0.0, help="Start offset in seconds (default: 0.0).")
    p.add_argument("--duration-sec", type=float, default=60.0, help="Excerpt length in seconds (default: 60.0; <=0 keeps full song; 60-90s recommended on 16 GB M5).")
    p.add_argument("--separator-model", type=str, default="", help="Override audio-separator model filename (default: htdemucs_6s.yaml).")
    p.add_argument("--skip-lyrics", action="store_true", help="Skip mlx-whisper lyric alignment stage.")
    p.add_argument("--skip-melody", action="store_true", help="Skip Basic Pitch melody MIDI draft stage.")
    p.add_argument("--factory-home", type=Path, default=DEFAULT_FACTORY_HOME, help="Path to local music-factory directory (default: ~/music-factory).")
    p.add_argument("--output-root", type=Path, default=DEFAULT_OUTPUT_ROOT, help="Output root directory (default: <repo>/audio_packs, strictly .gitignored).")
    p.add_argument("--dry-run", action="store_true", help="Validate paths and print pipeline plan without executing heavy stages.")
    return p


def main(argv: Optional[List[str]] = None) -> int:
    args = build_parser().parse_args(argv)

    if args.check:
        return run_factory_check(args.factory_home)

    if not args.input:
        print("ERROR: --input <audio_file> is required (or pass --check).", file=sys.stderr)
        return 2

    input_path = args.input.expanduser().resolve()
    if not input_path.is_file():
        print(f"ERROR: Input audio file not found: {input_path}", file=sys.stderr)
        return 2

    py = get_audio_post_python(args.factory_home)
    if not py.exists():
        print(f"ERROR: Missing factory venv Python at {py}. Run bootstrap in ~/music-factory first.", file=sys.stderr)
        return 1

    song_id = sanitize_song_id(args.song_id or input_path.stem)
    title = args.title.strip() or input_path.stem.replace("_", " ").replace("-", " ").title()
    sep_model = args.separator_model.strip() or DEFAULT_SEPARATOR_MODELS[args.target_instrument]
    dur = None if args.duration_sec <= 0 else args.duration_sec

    out_dir = args.output_root.expanduser().resolve() / song_id
    env = factory_env(args.factory_home)

    plan = {
        "songId": song_id,
        "title": title,
        "artist": args.artist,
        "targetInstrument": args.target_instrument,
        "inputFile": str(input_path),
        "outputDir": str(out_dir),
        "startSec": args.start_sec,
        "durationSec": dur,
        "separatorModel": sep_model,
        "mpsBudgetGiB": env["AUDIO_SEPARATOR_MPS_BUFFER_BUDGET_GIB"],
        "stages": [
            "1_decode_trim (PyAV)",
            f"2_separate_mix (audio-separator: {sep_model})",
            "3_beat_grid (Beat This!)",
            "4a_lyrics (mlx-whisper)" if not args.skip_lyrics else "4a_lyrics (skipped)",
            "4b_melody_midi (basic-pitch)" if not args.skip_melody else "4b_melody_midi (skipped)",
            "5_encode_m4a (afconvert/PyAV -> band.m4a 64k stereo + vocal.m4a 48k mono)",
        ],
    }
    if args.dry_run:
        print(json.dumps(plan, indent=2))
        return 0

    out_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f"learnmusic_byo_{song_id}_") as tmp:
        tmp_dir = Path(tmp)
        trimmed_wav = tmp_dir / "source_trimmed.wav"
        band_wav = tmp_dir / "band.wav"
        vocal_wav = tmp_dir / "vocal.wav"

        print(f"[1/5] Decoding & trimming {input_path.name} ...")
        run_stage_decode_trim(py, env, input_path, trimmed_wav, args.start_sec, dur)

        print(f"[2/5] Separating stems ({sep_model}, minus-{args.target_instrument}) ...")
        run_stage_separate_and_mix(
            py, env, trimmed_wav, tmp_dir, args.target_instrument, sep_model, band_wav, vocal_wav
        )

        print("[3/5] Detecting beats & downbeats (Beat This!) ...")
        beat_info = run_stage_beat_grid(py, env, band_wav, out_dir / "beat_grid.json")

        lyrics: List[Dict[str, object]] = []
        if not args.skip_lyrics:
            print("[4a/5] Aligning karaoke lyrics (mlx-whisper) ...")
            lyrics = run_stage_lyrics(py, env, vocal_wav, args.language, out_dir / "lyrics.json")

        has_melody_mid = False
        if not args.skip_melody:
            print("[4b/5] Drafting vocal melody MIDI (Basic Pitch, optional) ...")
            has_melody_mid = run_stage_melody_midi(py, env, vocal_wav, out_dir / "melody.mid")

        print("[5/5] Encoding universal .m4a AAC-LC stems ...")
        band_m4a = out_dir / "band.m4a"
        vocal_m4a = out_dir / "vocal.m4a"
        encode_m4a(band_wav, band_m4a, channels=2, bitrate=64000, py=py, env=env)
        encode_m4a(vocal_wav, vocal_m4a, channels=1, bitrate=48000, py=py, env=env)

        manifest = {
            "id": f"byo_{song_id}",
            "songId": song_id,
            "title": title,
            "artist": args.artist,
            "source": "local_byo",
            "instrument": args.target_instrument,
            "bpm": beat_info.get("bpm", 100.0),
            "backingConfig": {
                "mode": "two_stem_audio",
                "excludeInstrument": args.target_instrument,
                "bandStemUrl": f"audio_packs/{song_id}/band.m4a",
                "vocalStemUrl": f"audio_packs/{song_id}/vocal.m4a",
                "audioOffsetSec": 0.0,
                "bandGain": 0.80,
                "vocalGain": 0.90,
            },
            "files": {
                "band": "band.m4a",
                "vocal": "vocal.m4a",
                "beatGrid": "beat_grid.json",
                "lyrics": "lyrics.json" if not args.skip_lyrics else None,
                "melodyMidi": "melody.mid" if has_melody_mid else None,
            },
            "lyricLineCount": len(lyrics),
            "separatorModel": sep_model,
        }
        (out_dir / "pack_manifest.json").write_text(
            json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    print(f"\nDONE! Private BYO pack written to: {out_dir}")
    print(f"  Band  : {out_dir / 'band.m4a'}")
    print(f"  Vocal : {out_dir / 'vocal.m4a'}")
    print(f"  Meta  : {out_dir / 'pack_manifest.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
