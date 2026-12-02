#!/usr/bin/env bash
set -euo pipefail

WITH_APK=0
for arg in "$@"; do
    case "$arg" in
        --with-apk) WITH_APK=1 ;;
        *)
            echo "Unknown option: $arg (supported: --with-apk)" >&2
            exit 2
            ;;
    esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -d "/Users/ojus/official/piano-app" && -f "/Users/ojus/official/piano-app/index.html" ]]; then
    APP_DIR="/Users/ojus/official/piano-app"
else
    APP_DIR="$(cd "$SCRIPT_DIR/../../.." && pwd)"
fi
SKILL_DIR="${HOME}/.gemini/config/skills/learn-music"
REPO_SKILL_DIR="$APP_DIR/agent-skills/learn-music"
JSC="/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

run_js_module() {
    local script_path="$1"
    if [[ -x "$JSC" ]]; then
        "$JSC" -m "$script_path"
    elif command -v node >/dev/null 2>&1; then
        node --experimental-default-type=module -e "globalThis.print = (...a) => console.log(...a); await import('file://' + process.argv[1]);" "$script_path"
    else
        echo "Error: Neither JavaScriptCore (jsc) nor node is available to validate ES modules." >&2
        exit 1
    fi
}

echo "=== [1/6] Compiling Python files & Auditing Static Aesthetic / DOM / Docs Invariants ==="
python3 -m py_compile "$APP_DIR/server.py" "$APP_DIR/scripts/calibrate_and_benchmark.py" "$APP_DIR/scripts/calibrate_ukulele.py" "$APP_DIR/scripts/calibrate_vocal.py" "$APP_DIR/scripts/analyze_session.py"
for sh in "$APP_DIR/scripts/macos/launch.sh" "$APP_DIR/scripts/macos/build_app.sh"; do
  [ -x "$sh" ] || { echo "FAIL: $sh missing or not executable" >&2; exit 1; }
  bash -n "$sh"
done
[ -f "$APP_DIR/scripts/macos/AppIcon.png" ] || { echo "FAIL: scripts/macos/AppIcon.png missing" >&2; exit 1; }
grep -q "UKULELE_PLAYER_VIEW_STRINGS.forEach" "$APP_DIR/js/trainer/trainer.js" || { echo "FAIL: Ukulele trainer diagram must render player's view (G top = chin side)" >&2; exit 1; }
grep -q "closest to your chin (top row of the diagram)" "$APP_DIR/js/trainer/ukulele_curriculum.js" || { echo "FAIL: Ukulele step 2 G4 instruction must reference the top (chin-side) row" >&2; exit 1; }

python3 - "$APP_DIR" << 'PYEOF'
import re
import sys
from pathlib import Path

app_dir = Path(sys.argv[1])

# 1. Verify Piano & Ukulele research/curriculum docs exist and are complete
research_doc = app_dir / "docs" / "CURRICULUM_RESEARCH.md"
if not research_doc.exists():
    raise RuntimeError("Missing /Users/ojus/official/piano-app/docs/CURRICULUM_RESEARCH.md")
research_text = research_doc.read_text(encoding="utf-8")
if len(research_text) < 4000 or "LEVEL 1" not in research_text.upper() or "LEVEL 9" not in research_text.upper():
    raise RuntimeError("docs/CURRICULUM_RESEARCH.md is incomplete or missing Level 1-9 syllabus")

uku_acoustic_doc = app_dir / "docs" / "UKULELE_ACOUSTIC_RESEARCH.md"
if not uku_acoustic_doc.exists() or len(uku_acoustic_doc.read_text(encoding="utf-8")) < 3000:
    raise RuntimeError("Missing or incomplete docs/UKULELE_ACOUSTIC_RESEARCH.md")

uku_curr_doc = app_dir / "docs" / "UKULELE_CURRICULUM.md"
if not uku_curr_doc.exists() or len(uku_curr_doc.read_text(encoding="utf-8")) < 1500:
    raise RuntimeError("Missing or incomplete docs/UKULELE_CURRICULUM.md")

vocal_acoustic_doc = app_dir / "docs" / "VOCAL_ACOUSTIC_RESEARCH.md"
if not vocal_acoustic_doc.exists() or len(vocal_acoustic_doc.read_text(encoding="utf-8")) < 4000:
    raise RuntimeError("Missing or incomplete docs/VOCAL_ACOUSTIC_RESEARCH.md")

vocal_curr_doc = app_dir / "docs" / "VOCAL_CURRICULUM.md"
if not vocal_curr_doc.exists() or len(vocal_curr_doc.read_text(encoding="utf-8")) < 4000:
    raise RuntimeError("Missing or incomplete docs/VOCAL_CURRICULUM.md")

vocal_arch_doc = app_dir / "docs" / "VOCAL_ARCHITECTURE_PLAN.md"
if not vocal_arch_doc.exists() or len(vocal_arch_doc.read_text(encoding="utf-8")) < 3000:
    raise RuntimeError("Missing or incomplete docs/VOCAL_ARCHITECTURE_PLAN.md")

# 2. Scan index.html, style.css, and js/**/*.js for harsh red hexes & blocking alert/confirm
forbidden_hex = re.compile(r"#(?:ef4444|f87171|b91c1c)\b", re.IGNORECASE)
forbidden_alert = re.compile(r"\bwindow\.alert\s*\(|\balert\s*\(|\bwindow\.confirm\s*\(|\bconfirm\s*\(")

scan_files = [
    app_dir / "index.html",
    app_dir / "style.css",
    *sorted((app_dir / "js").rglob("*.js")),
]

for fpath in scan_files:
    text = fpath.read_text(encoding="utf-8")
    m_hex = forbidden_hex.search(text)
    if m_hex:
        raise RuntimeError(f"Forbidden harsh red hex '{m_hex.group(0)}' found in {fpath.relative_to(app_dir)}")
    # Strip single-line and block comments before checking alert/confirm calls
    stripped = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    stripped = re.sub(r"//[^\n]*", "", stripped)
    m_alert = forbidden_alert.search(stripped)
    if m_alert:
        raise RuntimeError(f"Forbidden blocking dialog '{m_alert.group(0)}' found in {fpath.relative_to(app_dir)}")

# 3. Verify 100% DOM ID consistency & Global Header / Studio Sub-Bar / 2-Row Dock Layout Invariants
from html.parser import HTMLParser

html_text = (app_dir / "index.html").read_text(encoding="utf-8")
css_text = (app_dir / "style.css").read_text(encoding="utf-8")
app_js_text = (app_dir / "js" / "app.js").read_text(encoding="utf-8")
html_ids = set(re.findall(r'\bid="([^"]+)"', html_text))
app_ids = set(re.findall(r'getElementById\(\s*"([^"]+)"\s*\)', app_js_text))
missing_ids = sorted(app_ids - html_ids)
if missing_ids:
    raise RuntimeError(f"js/app.js references missing DOM IDs in index.html: {missing_ids}")
if len(app_ids) < 177:
    raise RuntimeError(f"Expected at least 177 getElementById bindings in js/app.js, found {len(app_ids)}")

VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr", "img",
    "input", "link", "meta", "param", "source", "track", "wbr",
}

class LayoutAuditParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack = []
        self.id_ancestors = {}
        self.class_ancestors = {}

    def _record(self, attr_map):
        el_id = attr_map.get("id")
        classes = set((attr_map.get("class") or "").split())
        anc_ids = {n[1] for n in self.stack if n[1]}
        anc_classes = set()
        for n in self.stack:
            anc_classes.update(n[2])
        if el_id:
            self.id_ancestors[el_id] = (anc_ids, anc_classes)
        for cls in classes:
            self.class_ancestors.setdefault(cls, []).append((anc_ids, anc_classes))
        return el_id, classes

    def handle_starttag(self, tag, attrs):
        el_id, classes = self._record(dict(attrs))
        if tag.lower() not in VOID_TAGS:
            self.stack.append((tag.lower(), el_id, classes))

    def handle_startendtag(self, tag, attrs):
        self._record(dict(attrs))

    def handle_endtag(self, tag):
        t = tag.lower()
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == t:
                del self.stack[i:]
                break

layout_parser = LayoutAuditParser()
layout_parser.feed(html_text)

# (a) Global .app-header must contain ONLY brand/nav + instrument switcher + gamification pill (never Studio controls)
for global_id in ("btnBrandHome", "navBtnHome", "navBtnLearn", "navBtnSongs", "navBtnStudio", "instrumentSwitcher", "btnInstrumentPiano", "btnInstrumentUkulele", "btnInstrumentVocal", "headerGamificationPill"):
    if "app-header" not in layout_parser.id_ancestors.get(global_id, (set(), set()))[1]:
        raise RuntimeError(f"Expected #{global_id} inside global .app-header")

for kb_host_id in ("pianoKeyboard", "ukuleleFretboard", "vocalSwaraBoard"):
    if "keyboard-section" not in layout_parser.id_ancestors.get(kb_host_id, (set(), set()))[1]:
        raise RuntimeError(f"Expected #{kb_host_id} inside #viewStudio .keyboard-section")

if "studio-toolbar" not in layout_parser.class_ancestors or not all(
    "viewStudio" in anc_ids and "app-header" not in anc_cls
    for anc_ids, anc_cls in layout_parser.class_ancestors["studio-toolbar"]
):
    raise RuntimeError("Expected .studio-toolbar inside #viewStudio and separated from .app-header")

for studio_bar_id in (
    "studioHeaderControls",
    "studioCurriculumBar",
    "btnStudioFreeMode",
    "studioSongSelectWrap",
    "btnOpenImport",
    "vocalControlWrap",
    "btnVoiceMale",
    "btnVoiceFemale",
    "vocalSaSelect",
    "btnVocalTuningToggle",
    "btnOpenUkuleleTuner",
    "studioTunerBadge",
    "btnOpenTrainer",
    "btnMicToggle",
    "tunerDisplay",
    "micSensSlider",
    "studioRightHints",
    "vocalLegendPill",
):
    anc_ids, anc_cls = layout_parser.id_ancestors.get(studio_bar_id, (set(), set()))
    if "app-header" in anc_cls:
        raise RuntimeError(f"Studio element #{studio_bar_id} must NOT sit inside global .app-header")
    if "viewStudio" not in anc_ids or "studio-toolbar" not in anc_cls:
        raise RuntimeError(f"Expected #{studio_bar_id} inside #viewStudio > .studio-toolbar")

# (b) 2-Row footer.control-dock (.dock-scrubber-row + .dock-main-row)
for dock_row_cls in ("dock-scrubber-row", "dock-main-row"):
    entries = layout_parser.class_ancestors.get(dock_row_cls, [])
    if not entries or not all("viewStudio" in a_ids and "control-dock" in a_cls for a_ids, a_cls in entries):
        raise RuntimeError(f"Expected .{dock_row_cls} inside #viewStudio footer.control-dock")

for scrub_id in ("timeCurrent", "timelineSlider", "timeTotal"):
    if "dock-scrubber-row" not in layout_parser.id_ancestors.get(scrub_id, (set(), set()))[1]:
        raise RuntimeError(f"Expected #{scrub_id} inside .dock-scrubber-row")

for main_dock_id in ("btnPlayPause", "btnModeFlow", "btnHandLeft", "tempoSlider", "btnPlayAlongToggle", "btnBackingToggle", "backingVolumeSlider", "volumeSlider"):
    if "dock-main-row" not in layout_parser.id_ancestors.get(main_dock_id, (set(), set()))[1]:
        raise RuntimeError(f"Expected #{main_dock_id} inside .dock-main-row")

# (c) Key CSS & JS layout invariants
for required_css in (".studio-toolbar", ".dock-scrubber-row", ".dock-main-row", "repeat(9, minmax(0, 1fr))", 'body[data-instrument="vocal"]', ".vocal-control-wrap", ".vocal-swara-board-host", ".uku-tuner-card", ".uku-headstock-stage"):
    if required_css not in css_text:
        raise RuntimeError(f"Missing required layout rule '{required_css}' in style.css")

for required_js in ("updateStudioCurriculumBar", "_handleStudioResize", "clearToasts", "openUkuleleTuner"):
    if required_js not in app_js_text:
        raise RuntimeError(f"Missing required UI lifecycle method '{required_js}' in js/app.js")

# (d) Threaded HTTP server concurrency invariants in server.py
server_py_text = (app_dir / "server.py").read_text(encoding="utf-8")
for required_srv in ("ThreadingTCPServer", "request_queue_size = 128", "daemon_threads = True"):
    if required_srv not in server_py_text:
        raise RuntimeError(f"Missing multi-socket concurrency setting '{required_srv}' in server.py")

print(
    f"Python syntax, ThreadingTCPServer(q=128), CURRICULUM_RESEARCH.md, zero-harsh-red/zero-alert invariants ({len(scan_files)} files), "
    f"DOM IDs ({len(app_ids)}/{len(app_ids)} matched), and .app-header/.studio-toolbar/2-row dock layout OK."
)
PYEOF

echo "=== [2/6] Loading & validating all ES modules in JavaScriptCore ==="
python3 - "$APP_DIR" "$TMP_DIR/module_list.json" << 'PYEOF'
import json
import sys
from pathlib import Path

app_dir = Path(sys.argv[1])
out_json = Path(sys.argv[2])

js_files = sorted(str(p) for p in (app_dir / "js").rglob("*.js"))
required = [
    str(app_dir / "js" / "curriculum" / "levels_1_to_4.js"),
    str(app_dir / "js" / "curriculum" / "levels_5_to_9.js"),
    str(app_dir / "js" / "curriculum" / "index.js"),
    str(app_dir / "js" / "audio" / "backing_track.js"),
    str(app_dir / "js" / "gamification" / "progress.js"),
    str(app_dir / "js" / "ukulele" / "chords.js"),
    str(app_dir / "js" / "ukulele" / "arranger.js"),
    str(app_dir / "js" / "ukulele" / "curriculum.js"),
    str(app_dir / "js" / "ukulele" / "renderer.js"),
    str(app_dir / "js" / "ukulele" / "fretboard.js"),
    str(app_dir / "js" / "ukulele" / "tuner_dsp.js"),
    str(app_dir / "js" / "ukulele" / "tuner.js"),
    str(app_dir / "js" / "audio" / "ukulele_synth.js"),
    str(app_dir / "js" / "audio" / "ukulele_detector.js"),
    str(app_dir / "js" / "audio" / "ukulele_profile.js"),
    str(app_dir / "js" / "audio" / "session_recorder.js"),
    str(app_dir / "js" / "trainer" / "ukulele_curriculum.js"),
    str(app_dir / "js" / "vocal" / "swaras.js"),
    str(app_dir / "js" / "vocal" / "arranger.js"),
    str(app_dir / "js" / "vocal" / "curriculum.js"),
    str(app_dir / "js" / "vocal" / "songs.js"),
    str(app_dir / "js" / "vocal" / "renderer.js"),
    str(app_dir / "js" / "vocal" / "swara_board.js"),
    str(app_dir / "js" / "audio" / "vocal_profile.js"),
    str(app_dir / "js" / "audio" / "vocal_detector.js"),
    str(app_dir / "js" / "audio" / "vocal_synth.js"),
    str(app_dir / "js" / "trainer" / "vocal_curriculum.js"),
]
for req in required:
    if req not in js_files:
        raise RuntimeError(f"Missing required ES module: {req}")
if len(js_files) < 49:
    raise RuntimeError(f"Expected at least 49 ES modules under js/, found {len(js_files)}")

out_json.write_text("export const ALL_JS_MODULES = " + json.dumps(js_files) + ";\n", encoding="utf-8")
PYEOF
mv "$TMP_DIR/module_list.json" "$TMP_DIR/module_list.mjs"

cat << 'EOF' > "$TMP_DIR/check_modules.mjs"
globalThis.window = {
    addEventListener: () => {},
    devicePixelRatio: 2,
    innerWidth: 1280,
    innerHeight: 800
};
if (typeof globalThis.navigator === "undefined") {
    globalThis.navigator = {};
}
globalThis.document = {
    body: { dataset: {}, appendChild: () => {} },
    getElementById: () => null,
    querySelectorAll: () => [],
    createElement: () => ({
        style: {},
        dataset: {},
        classList: { add() {}, remove() {}, toggle() { return true; }, contains() { return false; } },
        appendChild() {},
        addEventListener() {},
        setAttribute() {}
    })
};
const _memStore = new Map();
globalThis.localStorage = {
    getItem: (k) => (_memStore.has(k) ? _memStore.get(k) : null),
    setItem: (k, v) => { _memStore.set(k, String(v)); },
    removeItem: (k) => { _memStore.delete(k); }
};
globalThis.performance = { now: () => Date.now() };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.AudioWorkletProcessor = class { constructor() { this.port = {}; } };
globalThis.registerProcessor = () => {};
globalThis.sampleRate = 48000;

import { ALL_JS_MODULES } from "./module_list.mjs";

for (const m of ALL_JS_MODULES) {
    await import(m.startsWith("file://") ? m : "file://" + m);
}

const appModPath = ALL_JS_MODULES.find((p) => p.endsWith("/js/app.js"));
const { PianoApp } = await import(appModPath.startsWith("file://") ? appModPath : "file://" + appModPath);
const mockApp = {
    activeCurriculumPartId: "l9_4_p3",
    _resolvePartEntry: PianoApp.prototype._resolvePartEntry,
    dom: {
        studioCurriculumBar: { style: {} },
        studioSongSelectWrap: { style: {} },
        btnOpenImport: { style: {} },
        studioContextLabel: { textContent: "", title: "" },
        btnStudioNextPart: { disabled: false, title: "" }
    }
};
PianoApp.prototype.updateStudioCurriculumBar.call(mockApp);
if (
    mockApp.dom.studioCurriculumBar.style.display !== "inline-flex" ||
    mockApp.dom.studioSongSelectWrap.style.display !== "none" ||
    mockApp.dom.btnOpenImport.style.display !== "none" ||
    !mockApp.dom.studioContextLabel.textContent.startsWith("Lv 9 · Lesson 4 · Part 3/3") ||
    mockApp.dom.btnStudioNextPart.disabled !== true
) {
    throw new Error(`Curriculum Studio sub-bar mutual exclusion failed: ${JSON.stringify(mockApp.dom)}`);
}
mockApp.activeCurriculumPartId = null;
PianoApp.prototype.updateStudioCurriculumBar.call(mockApp);
if (
    mockApp.dom.studioCurriculumBar.style.display !== "none" ||
    mockApp.dom.studioSongSelectWrap.style.display !== "flex" ||
    mockApp.dom.btnOpenImport.style.display !== "inline-flex"
) {
    throw new Error(`Free/Song Studio sub-bar restore failed: ${JSON.stringify(mockApp.dom)}`);
}

// Verify Ukulele & Vocal curriculum sub-bar mutual exclusion + #vocalControlWrap visibility
const mockMultiApp = {
    activeInstrument: "ukulele",
    activeCurriculumPartId: "uku_l9_4_p3",
    _resolvePartEntry: PianoApp.prototype._resolvePartEntry,
    dom: {
        studioCurriculumBar: { style: {} },
        studioSongSelectWrap: { style: {} },
        btnOpenImport: { style: {} },
        vocalControlWrap: { style: {} },
        btnOpenUkuleleTuner: { style: {} },
        studioContextLabel: { textContent: "", title: "" },
        btnStudioNextPart: { disabled: false, title: "" }
    }
};
PianoApp.prototype.updateStudioCurriculumBar.call(mockMultiApp);
if (
    mockMultiApp.dom.studioCurriculumBar.style.display !== "inline-flex" ||
    mockMultiApp.dom.studioSongSelectWrap.style.display !== "none" ||
    mockMultiApp.dom.vocalControlWrap.style.display !== "none" ||
    mockMultiApp.dom.btnOpenUkuleleTuner.style.display !== "inline-flex" ||
    mockMultiApp.dom.btnStudioNextPart.disabled !== true
) {
    throw new Error(`Ukulele Studio sub-bar mutual exclusion failed: ${JSON.stringify(mockMultiApp.dom)}`);
}

mockMultiApp.activeInstrument = "vocal";
mockMultiApp.activeCurriculumPartId = "voc_l9_4_p3";
PianoApp.prototype.updateStudioCurriculumBar.call(mockMultiApp);
if (
    mockMultiApp.dom.studioCurriculumBar.style.display !== "inline-flex" ||
    mockMultiApp.dom.studioSongSelectWrap.style.display !== "none" ||
    mockMultiApp.dom.btnOpenImport.style.display !== "none" ||
    mockMultiApp.dom.vocalControlWrap.style.display !== "inline-flex" ||
    mockMultiApp.dom.btnOpenUkuleleTuner.style.display !== "none" ||
    !mockMultiApp.dom.studioContextLabel.textContent.startsWith("Lv 9 · Lesson 4 · Part 3/3") ||
    mockMultiApp.dom.btnStudioNextPart.disabled !== true
) {
    throw new Error(`Vocal Curriculum Studio sub-bar check failed: ${JSON.stringify(mockMultiApp.dom)}`);
}

mockMultiApp.activeCurriculumPartId = null;
PianoApp.prototype.updateStudioCurriculumBar.call(mockMultiApp);
if (
    mockMultiApp.dom.studioCurriculumBar.style.display !== "none" ||
    mockMultiApp.dom.studioSongSelectWrap.style.display !== "flex" ||
    mockMultiApp.dom.btnOpenImport.style.display !== "inline-flex" ||
    mockMultiApp.dom.vocalControlWrap.style.display !== "inline-flex"
) {
    throw new Error(`Vocal Free/Song Studio sub-bar restore failed: ${JSON.stringify(mockMultiApp.dom)}`);
}

print(`Loaded all ${ALL_JS_MODULES.length} ES modules & verified Piano/Ukulele/Vocal Studio sub-bar mutual exclusion cleanly.`);
EOF
if [[ -x "$JSC" ]]; then
    sed -i '' 's/"file:\/\/" + //g' "$TMP_DIR/check_modules.mjs" 2>/dev/null || sed -i 's/"file:\/\/" + //g' "$TMP_DIR/check_modules.mjs"
fi
run_js_module "$TMP_DIR/check_modules.mjs"

echo "=== [3/6] Running Polyphonic DSP, Evaluator, 8 Songs, Lv 1-9 Curriculum, Backing Split & Gamification Suite ==="
python3 - "$APP_DIR" "$TMP_DIR/test_data.mjs" << 'PYEOF'
import json, struct, sys, wave
from pathlib import Path

app_dir = Path(sys.argv[1])
out_file = Path(sys.argv[2])
samples_dir = app_dir / "audio_dataset" / "samples"

cases = [
    ("step_01_silence.wav", []),
    ("step_02_c2.wav", [36]),
    ("step_23_dyad_octave.wav", [48, 60]),
    ("step_25_chord_c_maj.wav", [60, 64, 67]),
    ("step_27_chord_a_min.wav", [57, 60, 64]),
    ("step_28_playalong_yousician.wav", [47, 71]),
]

fixtures = []
for fname, truth in cases:
    p = samples_dir / fname
    if not p.exists():
        continue
    with wave.open(str(p), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    pcm = [s[0] / 32768.0 for s in struct.iter_unpack("<h", raw)]
    best_i = max(range(0, len(pcm) - 4096, 1024), key=lambda i: sum(x * x for x in pcm[i : i + 4096]))
    start_i = max(0, best_i - 1024)
    frames = [[round(x, 6) for x in pcm[start_i + h * 1024 : start_i + h * 1024 + 4096]] for h in range(4)]
    fixtures.append({"fname": fname, "sr": sr, "truth": truth, "frames": frames})

uku_samples_dir = app_dir / "audio_dataset" / "ukulele" / "samples"
uku_cases = [
    ("uku_step_01_silence.wav", [], None),
    ("uku_step_02_open_g4.wav", [67], None),
    ("uku_step_04_open_e4.wav", [64], None),
    ("uku_step_05_open_a4.wav", [69], None),
    ("uku_step_08_fret_fs4.wav", [66], None),
    ("uku_step_12_fret_d5.wav", [74], None),
    ("uku_step_21_chord_c.wav", [60, 64, 67, 72], "C"),
    ("uku_step_23_chord_f.wav", [60, 65, 69], "F"),
    ("uku_step_25_chord_g7.wav", [62, 65, 67, 71], "G7"),
    ("uku_step_28_chord_d.wav", [62, 66, 69], "D"),
    ("uku_step_29_e_fret3_g4.wav", [67], None),
    ("uku_step_30_g_fret2_a4.wav", [69], None),
    ("uku_step_31_c_fret4_e4.wav", [64], None),
]
uku_fixtures = []
if uku_samples_dir.exists():
    for fname, truth, sym in uku_cases:
        p = uku_samples_dir / fname
        if not p.exists():
            continue
        with wave.open(str(p), "rb") as wf:
            sr = wf.getframerate()
            raw = wf.readframes(wf.getnframes())
        # Keep compact int16 slice (first 0.90s covers onset + full strum unification)
        ints = [s[0] for s in struct.iter_unpack("<h", raw)][: int(sr * 0.90)]
        uku_fixtures.append({"fname": fname, "sr": sr, "truth": truth, "chordSymbol": sym, "pcm16": ints})

uku_tuner_fixtures = []
if uku_samples_dir.exists():
    for fname, exp_str in [
        ("uku_step_01_silence.wav", None),
        ("uku_step_02_open_g4.wav", "G4"),
        ("uku_step_03_open_c4.wav", "C4"),
        ("uku_step_04_open_e4.wav", "E4"),
        ("uku_step_05_open_a4.wav", "A4"),
    ]:
        p = uku_samples_dir / fname
        if not p.exists():
            continue
        with wave.open(str(p), "rb") as wf:
            sr = wf.getframerate()
            raw = wf.readframes(wf.getnframes())
        ints = [s[0] for s in struct.iter_unpack("<h", raw)][: int(sr * 1.15)]
        uku_tuner_fixtures.append({"fname": fname, "sr": sr, "expectedString": exp_str, "pcm16": ints})

custom_songs = [
    json.loads((app_dir / "songs_data" / "amazing_grace.json").read_text(encoding="utf-8")),
    json.loads((app_dir / "songs_data" / "happy_birthday.json").read_text(encoding="utf-8")),
    json.loads((app_dir / "songs_data" / "minuet_in_g.json").read_text(encoding="utf-8")),
]
ag_midi_bytes = list((app_dir / "samples" / "amazing_grace.mid").read_bytes())

# Verify Python server.MidiParser round-trip on samples/amazing_grace.mid
sys.path.insert(0, str(app_dir))
_saved_argv = sys.argv[:]
sys.argv = [sys.argv[0]]
import server as py_server
sys.argv = _saved_argv
py_ag = py_server.MidiParser.parse(bytes(ag_midi_bytes))
if py_ag.get("notes") != custom_songs[0]["notes"]:
    raise RuntimeError("server.MidiParser output on samples/amazing_grace.mid differs from songs_data/amazing_grace.json")

out_file.write_text(
    f"export const FIXTURES = {json.dumps(fixtures)};\n"
    f"export const UKU_FIXTURES = {json.dumps(uku_fixtures)};\n"
    f"export const UKU_TUNER_FIXTURES = {json.dumps(uku_tuner_fixtures)};\n"
    f"export const CUSTOM_SONGS = {json.dumps(custom_songs)};\n"
    f"export const AG_MIDI_BYTES = {json.dumps(ag_midi_bytes)};\n",
    encoding="utf-8",
)
PYEOF

if [[ -x "$JSC" ]]; then
    IMPORT_PREFIX="$APP_DIR"
else
    IMPORT_PREFIX="file://$APP_DIR"
fi
cat << EOF > "$TMP_DIR/regression_suite.mjs"
import { FIXTURES, UKU_FIXTURES, UKU_TUNER_FIXTURES, CUSTOM_SONGS, AG_MIDI_BYTES } from "./test_data.mjs";
import { CalibratedPolyphonicDetector } from "${IMPORT_PREFIX}/js/audio/polyphonic_detector.js";
import { PianoMicrophone } from "${IMPORT_PREFIX}/js/audio/mic.js";
import { BackingTrackEngine, VALID_BACKING_STYLES } from "${IMPORT_PREFIX}/js/audio/backing_track.js";
import { PianoSynthesizer } from "${IMPORT_PREFIX}/js/audio/synth.js";
import { NoteEvaluator } from "${IMPORT_PREFIX}/js/engine/evaluator.js";
import { FINGER_PALETTE, PianoFingeringEngine } from "${IMPORT_PREFIX}/js/engine/fingering.js";
import { GameEngine } from "${IMPORT_PREFIX}/js/engine/game.js";
import { YousicianRenderer } from "${IMPORT_PREFIX}/js/engine/renderer.js";
import { SONG_LIBRARY } from "${IMPORT_PREFIX}/js/songs/library.js";
import { MidiFileParser } from "${IMPORT_PREFIX}/js/parser/midi.js";
import { SheetMusicScanner } from "${IMPORT_PREFIX}/js/parser/sheet.js";
import {
    PIANO_CURRICULUM,
    getCurriculumLevels,
    getLevelByNumber,
    getLessonById,
    getPartById,
    getNextPart,
    getAllCurriculumParts,
    getCurriculumSongById
} from "${IMPORT_PREFIX}/js/curriculum/index.js";
import {
    ProgressManager,
    PIANIST_RANKS,
    UKULELE_RANKS,
    UKULELE_ACHIEVEMENT_DEFINITIONS,
    VOCAL_STORAGE_KEY,
    VOCAL_RANKS,
    VOCAL_ACHIEVEMENT_DEFINITIONS
} from "${IMPORT_PREFIX}/js/gamification/progress.js";
import { UkuleleArranger, verifyUkuleleSong } from "${IMPORT_PREFIX}/js/ukulele/arranger.js";
import { UKULELE_STRINGS, chordToTabNotes } from "${IMPORT_PREFIX}/js/ukulele/chords.js";
import {
    UKULELE_CURRICULUM,
    getUkuleleCurriculumLevels,
    getUkuleleLevelByNumber,
    getUkuleleLessonById,
    getUkulelePartById,
    getNextUkulelePart,
    getAllUkuleleCurriculumParts,
    getUkuleleCurriculumSongById
} from "${IMPORT_PREFIX}/js/ukulele/curriculum.js";
import { UkuleleTabRenderer } from "${IMPORT_PREFIX}/js/ukulele/renderer.js";
import { UkuleleFretboard } from "${IMPORT_PREFIX}/js/ukulele/fretboard.js";
import { UkuleleTunerEngine, UKULELE_TUNING_PRESETS, tunerMidiToFreq } from "${IMPORT_PREFIX}/js/ukulele/tuner_dsp.js";
import { UkuleleTunerModal } from "${IMPORT_PREFIX}/js/ukulele/tuner.js";
import { UkuleleSynthesizer } from "${IMPORT_PREFIX}/js/audio/ukulele_synth.js";
import { UkulelePolyphonicDetector, identifyUkuleleChord } from "${IMPORT_PREFIX}/js/audio/ukulele_detector.js";
import { PracticeSessionRecorder, sanitizeSessionId } from "${IMPORT_PREFIX}/js/audio/session_recorder.js";
import { UKULELE_TRAINING_CURRICULUM } from "${IMPORT_PREFIX}/js/trainer/ukulele_curriculum.js";
import {
    SWARA_DEFS,
    JUST_RATIOS,
    SHRUTI_22,
    THAAT_DEFINITIONS,
    TAAL_DEFINITIONS,
    VOICE_PRESETS,
    swaraToFreq,
    freqToSwaraInfo,
    midiToSwaraLabel
} from "${IMPORT_PREFIX}/js/vocal/swaras.js";
import {
    VOCAL_CURRICULUM,
    getVocalCurriculumLevels,
    getVocalLevelByNumber,
    getVocalLessonById,
    getVocalPartById,
    getNextVocalPart,
    getAllVocalCurriculumParts,
    getVocalCurriculumSongById,
    getVocalPartSongResolved
} from "${IMPORT_PREFIX}/js/vocal/curriculum.js";
import { VOCAL_SONGS, VOCAL_SONG_LIBRARY, getVocalSongById } from "${IMPORT_PREFIX}/js/vocal/songs.js";
import { VocalArranger, transposeVocalSong, verifyVocalSong } from "${IMPORT_PREFIX}/js/vocal/arranger.js";
import { VocalPitchRenderer, VocalCanvasRenderer } from "${IMPORT_PREFIX}/js/vocal/renderer.js";
import { VocalSwaraBoard, VOCAL_BOARD_OFFSETS } from "${IMPORT_PREFIX}/js/vocal/swara_board.js";
import { VocalPitchDetector } from "${IMPORT_PREFIX}/js/audio/vocal_detector.js";
import { VocalSynthesizer } from "${IMPORT_PREFIX}/js/audio/vocal_synth.js";
import { VOCAL_TRAINING_CURRICULUM, getVocalTrainingSteps } from "${IMPORT_PREFIX}/js/trainer/vocal_curriculum.js";
EOF
cat << 'EOF' >> "$TMP_DIR/regression_suite.mjs"

// 1. Acoustic Polyphonic WAV Replay Smoke Test
const det = new CalibratedPolyphonicDetector({ sampleRate: 48000 });
for (const f of FIXTURES) {
    det.resetState();
    det.setSampleRate(f.sr);
    let active = [];
    for (const fr of f.frames) {
        const r = det.detect(new Float32Array(fr));
        if (r.activeNotes && r.activeNotes.length > 0) active = r.activeNotes.map((n) => n.midi);
    }
    if (JSON.stringify(active) !== JSON.stringify(f.truth)) {
        throw new Error(`Mismatch on ${f.fname}: expected ${JSON.stringify(f.truth)}, got ${JSON.stringify(active)}`);
    }
    print(`PASS WAV: ${f.fname} -> ${JSON.stringify(active)}`);
}

// 2. Multi-Note Wait Chord & Left/Right Hand Practice Toggles
const ev = new NoteEvaluator({ mode: "wait" });
ev.loadSong({ bpm: 100, notes: [{ pitch: 47, time: 0, duration: 0.5, clef: "bass" }, { pitch: 71, time: 0, duration: 0.5, clef: "treble" }] });
const res = ev.evaluatePlayedNotes([47, 71], 0);
if (!res.chordCompleted) throw new Error("Wait mode chord did not complete");
print("PASS NoteEvaluator multi-note chord verification.");

const evHandWait = new NoteEvaluator({ mode: "wait" });
evHandWait.loadSong({
    bpm: 100,
    notes: [
        { pitch: 47, time: 0.0, duration: 0.5, clef: "bass" },
        { pitch: 71, time: 0.0, duration: 0.5, clef: "treble" },
        { pitch: 74, time: 1.0, duration: 0.5, clef: "treble" },
        { pitch: 50, time: 2.0, duration: 0.5, clef: "bass" }
    ]
});
evHandWait.setActiveHands({ left: true, right: false });
if (JSON.stringify(evHandWait.getExpectedMidisAtTime(0)) !== "[47]") {
    throw new Error("Expected only Left Hand MIDI [47] when Right Hand is toggled OFF");
}
if (evHandWait.evaluatePlayedNotes([71], 0) !== null) {
    throw new Error("Disabled Right Hand reported accuracy in Wait mode");
}
const lhRes = evHandWait.evaluatePlayedNotes([47], 0);
if (!lhRes || !lhRes.chordCompleted || evHandWait.noteStats.perfect !== 1 || evHandWait.noteStats.wrong !== 0) {
    throw new Error("Left Hand Wait beat did not complete cleanly with Right Hand OFF");
}
if (evHandWait.shouldWaitAtTime(1.2)) {
    throw new Error("Wait mode paused on a disabled Right Hand note");
}
if (!evHandWait.shouldWaitAtTime(2.0) || evHandWait.currentWaitNote.pitch !== 50) {
    throw new Error("Wait mode did not advance to next Left Hand target at t=2.0s");
}

let missCallbacks = 0;
const evHandFlow = new NoteEvaluator({
    mode: "flow",
    leftHand: true,
    rightHand: false,
    onMiss: () => { missCallbacks++; }
});
evHandFlow.loadSong({
    bpm: 100,
    notes: [
        { pitch: 71, time: 0.0, duration: 0.5, clef: "treble" },
        { pitch: 47, time: 0.0, duration: 0.5, clef: "bass" },
        { pitch: 74, time: 1.0, duration: 0.5, clef: "treble" },
        { pitch: 76, time: 3.0, duration: 0.5, clef: "treble" }
    ]
});
if (evHandFlow.evaluatePlayedNotes([71], 0.0) !== null) {
    throw new Error("Disabled Right Hand reported accuracy in Flow mode");
}
const flowHit = evHandFlow.evaluatePlayedNotes([47], 0.02);
if (!flowHit || flowHit.hitMidis[0] !== 47) {
    throw new Error("Enabled Left Hand failed to score in Flow mode");
}
evHandFlow.checkMissedNotes(1.5);
if (evHandFlow.noteStats.missed !== 0 || missCallbacks !== 0) {
    throw new Error("Disabled Right Hand reported MISSED notes in Flow mode");
}
evHandFlow.setActiveHands({ left: true, right: true }, 2.0);
evHandFlow.checkMissedNotes(2.1);
if (evHandFlow.noteStats.missed !== 0) {
    throw new Error("Re-enabling Right Hand mid-song caused retroactive MISSED notes");
}
const futureRhHit = evHandFlow.evaluatePlayedNotes([76], 3.0);
if (!futureRhHit || futureRhHit.hitMidis[0] !== 76) {
    throw new Error("Re-enabled Right Hand did not evaluate upcoming treble note");
}
print("PASS Left/Right Hand Toggle (Wait + Flow + Mid-Song Re-Enable) verification.");

// 3. Ergonomic Piano Fingering & 5-Finger Color Scheme Compliance
const validColors = new Set(Object.values(FINGER_PALETTE).map((f) => f.primary));
const validLabels = new Set(["T", "1", "2", "3", "4"]);
const scaleTest = PianoFingeringEngine.assignSongFingering({
    title: "C Major Scale",
    notes: [
        ...[60, 62, 64, 65, 67, 69, 71, 72].map((p, i) => ({ pitch: p, time: i * 0.3, duration: 0.28, clef: "treble" })),
        ...[48, 50, 52, 53, 55, 57, 59, 60].map((p, i) => ({ pitch: p, time: i * 0.3, duration: 0.28, clef: "bass" }))
    ]
});
const rhScale = scaleTest.notes.filter((n) => n.hand === "right").map((n) => n.finger).join("-");
const lhScale = scaleTest.notes.filter((n) => n.hand === "left").map((n) => n.finger).join("-");
if (rhScale !== "1-2-3-1-2-3-4-5" || lhScale !== "5-4-3-2-1-3-2-1") {
    throw new Error(`Unexpected C Major scale fingering: RH=${rhScale}, LH=${lhScale}`);
}
const quickParsed = SheetMusicScanner.parseQuickNotation("Treble: C4:0.5, E4:0.5, G4:1\nBass: C3:1, G3:1", 100);
if (!quickParsed.notes.every((n) => validColors.has(n.fingerColor) && validLabels.has(n.fingerLabel))) {
    throw new Error("QuickComposer ingestion did not color-code notes by finger");
}
print("PASS Ergonomic Piano Fingering & 5-Finger Color Scheme verification.");

// 4. Independent Parabolic Ball Physics & Subtle Non-Punitive Feedback
const mockCtx = {
    setTransform() {}, save() {}, restore() {}, beginPath() {}, closePath() {}, rect() {}, clip() {},
    fillRect() {}, clearRect() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, stroke() {}, fill() {},
    arc() {}, ellipse() {}, roundRect() {}, fillText() {}, setLineDash() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: (s) => ({ width: String(s).length * 8 })
};
const mockCanvas = {
    width: 1200,
    height: 560,
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 560 }),
    getContext: () => mockCtx,
    addEventListener() {}
};
const renderer = new YousicianRenderer(mockCanvas);
const testNotes = [
    { pitch: 71, time: 0.0, duration: 0.35, clef: "treble", hand: "right" },
    { pitch: 74, time: 0.4, duration: 0.80, clef: "treble", hand: "right" },
    { pitch: 76, time: 2.0, duration: 0.50, clef: "treble", hand: "right" },
    { pitch: 48, time: 0.0, duration: 0.60, clef: "bass", hand: "left" },
    { pitch: 52, time: 0.8, duration: 0.60, clef: "bass", hand: "left" },
    { pitch: 55, time: 1.6, duration: 0.60, clef: "bass", hand: "left" }
];
const rhLayout = { playheadX: 312, bandY: 44, bandBottomY: 280, staffCenterY: 178, trebleCenterY: 178, bassCenterY: 416, staffSpacing: 16, startTime: -2.0 };
const lhLayout = { playheadX: 312, bandY: 292, bandBottomY: 560, staffCenterY: 416, trebleCenterY: 178, bassCenterY: 416, staffSpacing: 16, startTime: -2.0 };

const rhAt0 = renderer.computeBallPosition("right", testNotes, 0.0, rhLayout);
const rhMidShort = renderer.computeBallPosition("right", testNotes, 0.2, rhLayout);
const rhAt04 = renderer.computeBallPosition("right", testNotes, 0.4, rhLayout);
const rhMidLong = renderer.computeBallPosition("right", testNotes, 1.2, rhLayout);
const lhAt08 = renderer.computeBallPosition("left", testNotes, 0.8, lhLayout);
const rhAt08 = renderer.computeBallPosition("right", testNotes, 0.8, rhLayout);

if (rhAt0.x !== 312 || rhMidShort.x !== 312 || rhMidLong.x !== 312 || lhAt08.x !== 312) {
    throw new Error("Ball horizontal coordinate deviated from constant-speed playheadX");
}
if (!(rhMidLong.jumpDuration > rhMidShort.jumpDuration && rhMidLong.jumpDistancePx > rhMidShort.jumpDistancePx && rhMidLong.arcHeight > rhMidShort.arcHeight)) {
    throw new Error("Longer note gap did not produce longer/higher jump");
}
const lhBefore08 = renderer.computeBallPosition("left", testNotes, 0.7999, lhLayout);
const lhAfter08 = renderer.computeBallPosition("left", testNotes, 0.8001, lhLayout);
if (Math.abs(lhBefore08.y - lhAt08.y) > 0.5 || Math.abs(lhAfter08.y - lhAt08.y) > 0.5) {
    throw new Error("Left Hand ball trajectory is not C0 continuous across note head at t=0.8s");
}
if (!(rhAt08.y < rhAt04.y - 10 && rhAt08.inFlight)) {
    throw new Error("Right Hand ball did not independently stay in mid-flight at t=0.8s while Left Hand landed");
}
const yA = renderer.computeBallPosition("right", testNotes, 0.8, rhLayout).y;
const yB = renderer.computeBallPosition("right", testNotes, 1.0, rhLayout).y;
const yC = renderer.computeBallPosition("right", testNotes, 1.2, rhLayout).y;
const yD = renderer.computeBallPosition("right", testNotes, 1.4, rhLayout).y;
const d2_1 = yA - 2 * yB + yC;
const d2_2 = yB - 2 * yC + yD;
if (d2_1 <= 0 || Math.abs(d2_1 - d2_2) > 1e-6) {
    throw new Error(`Trajectory is not a uniform-gravity parabola: d2_1=${d2_1}, d2_2=${d2_2}`);
}

let lastMissColor = null;
const evSubtle = new NoteEvaluator({
    mode: "flow",
    onMiss: (_pitch, _status, color) => { lastMissColor = color; }
});
evSubtle.loadSong({
    bpm: 100,
    notes: [
        { pitch: 60, time: 0.0, duration: 0.5, clef: "treble" },
        { pitch: 64, time: 1.0, duration: 0.5, clef: "treble" }
    ]
});
const wrongRes = evSubtle.evaluatePlayedNotes([61], 0.0);
if (!wrongRes || wrongRes.results[0].color.toUpperCase() === "#EF4444" || lastMissColor === "#EF4444") {
    throw new Error(`Harsh red color leaked on WRONG NOTE: ${JSON.stringify(wrongRes)}`);
}
evSubtle.checkMissedNotes(0.5);
if (lastMissColor === "#EF4444") {
    throw new Error(`Harsh red color leaked on MISSED note: ${lastMissColor}`);
}

renderer.hitTexts = [];
renderer.particles = [];
renderer.ripples = [];
renderer.ghostMarks = [];
renderer.addHitFeedback("MISSED", "#64748B", true, { kind: "missed", pitch: 60 });
if (renderer.hitTexts.length !== 0 || renderer.particles.length !== 0 || renderer.ripples.length !== 0) {
    throw new Error("MISSED note spawned floating text or particle popups");
}
renderer.addHitFeedback("WRONG NOTE", "#94A3B8", true, { kind: "wrong", pitch: 72 });
if (renderer.hitTexts.length !== 0 || renderer.particles.length !== 0 || renderer.ghostMarks.length !== 1 || renderer.ghostMarks[0].pitch !== 72) {
    throw new Error("WRONG NOTE did not use calm ghostMarks without floating popups/particles");
}
renderer.addHitFeedback("PERFECT", "#6EE7B7", true, { kind: "perfect", pitch: 60, note: { pitch: 60, clef: "treble" } });
renderer.addHitFeedback("PERFECT", "#6EE7B7", true, { kind: "perfect", pitch: 64, note: { pitch: 64, clef: "treble" } });
if (renderer.ripples.length !== 2 || renderer.hitTexts.length !== 1 || renderer.hitTexts[0].text !== "Perfect") {
    throw new Error("Expected 2 ripples and 1 deduplicated 'Perfect' whisper label on chord hit");
}

// 5. Wise Men Say (299 notes, 92 measures, 6/8 grid, repeat finger consistency)
const wms = SONG_LIBRARY.find((s) => s.id === "wise_men_say");
if (!wms || wms.notes.length !== 299 || wms.chords.length !== 92 || Math.abs(wms.bpm - 63.3333) > 0.001) {
    throw new Error("Invalid wise_men_say metadata");
}
const wiseRightBelowC4 = wms.notes.filter((n) => n.hand === "right" && n.pitch < 60);
if (wiseRightBelowC4.length !== 10 || !wiseRightBelowC4.every((n) => n.clef === "treble")) {
    throw new Error(`Expected 10 right-hand treble pickup/melody notes below C4 in Wise Men Say, got ${wiseRightBelowC4.length}`);
}
const eighthSec = 60.0 / 190.0;
const gapSec = 0.025;
const validEighthDurs = new Set([1, 2, 3, 6, 9, 12]);
let lhCount = 0, rhCount = 0;
const slotFingerMap = new Map();
for (const n of wms.notes) {
    if (n.hand === "left") lhCount++;
    else if (n.hand === "right") rhCount++;
    const slot = Math.round(n.time / eighthSec);
    if (Math.abs(n.time - slot * eighthSec) > 0.0005) throw new Error(`Note time off 6/8 grid: ${n.time}`);
    const durE = Math.round((n.duration + gapSec) / eighthSec);
    if (!validEighthDurs.has(durE) || Math.abs(n.duration - (durE * eighthSec - gapSec)) > 0.0005) {
        throw new Error(`Note duration off 6/8 grid: ${n.duration}`);
    }
    const m1 = Math.floor(slot / 6) + 1;
    const sub = slot % 6;
    slotFingerMap.set(`${m1}_${sub}_${n.hand}_${n.pitch}`, n.finger);
}
if (lhCount !== 175 || rhCount !== 124) {
    throw new Error(`Expected 175 LH and 124 RH notes in wise_men_say, got LH=${lhCount}, RH=${rhCount}`);
}
for (const [key, f1] of slotFingerMap.entries()) {
    const [mStr, subStr, hand, pStr] = key.split("_");
    const m1 = Number(mStr);
    if (m1 >= 1 && m1 <= 16) {
        for (const offset of [16, 42, 68]) {
            const k2 = `${m1 + offset}_${subStr}_${hand}_${pStr}`;
            if (slotFingerMap.has(k2) && slotFingerMap.get(k2) !== f1) {
                throw new Error(`Verse repeat finger mismatch between ${key} and ${k2}`);
            }
        }
    }
    if (m1 >= 33 && m1 <= 42) {
        const k2 = `${m1 + 26}_${subStr}_${hand}_${pStr}`;
        if (slotFingerMap.get(k2) !== f1) {
            throw new Error(`Bridge repeat finger mismatch between ${key} and ${k2}`);
        }
    }
}
print("PASS Wise Men Say (299 notes, 92 measures, exact 63.3333 BPM, 100% repeat finger consistency).");

// Shared helper to audit any song/part piece across 61-key pitch, grid, finger colors, anatomical chords, and Flow/Wait playthroughs
function auditPiece(s, label, options = {}) {
    const beatSec = 60.0 / s.bpm;
    const measureSec = s.beatsPerMeasure * beatSec;
    const subSec = beatSec / (options.subDivisions || 24.0);
    const ts = s.timeSignature;
    if (!Array.isArray(ts) || ts.length !== 2 || !(ts[0] === s.beatsPerMeasure || (ts[1] === 8 && ts[0] === s.beatsPerMeasure * 3))) {
        throw new Error(`[${label}] Invalid timeSignature ${JSON.stringify(ts)} for beatsPerMeasure=${s.beatsPerMeasure}`);
    }
    const maxOnset = Math.max(...s.notes.map((n) => n.time));
    const expectedBars = Math.floor((maxOnset + 0.02) / measureSec) + 1;
    if (!Array.isArray(s.chords) || s.chords.length !== expectedBars) {
        throw new Error(`[${label}] Expected ${expectedBars} measure chords, got ${s.chords?.length}`);
    }
    for (const cSym of s.chords) {
        if (typeof cSym === "string" && cSym.trim().length > 0) {
            const parsedChord = BackingTrackEngine.parseChordSymbol(cSym.split(/\s*(?:→|->|\||(?:\s+-\s+))\s*/)[0]);
            if (!parsedChord || !Array.isArray(parsedChord.intervals) || parsedChord.intervals.length < 2) {
                throw new Error(`[${label}] Invalid chord symbol '${cSym}'`);
            }
        }
    }

    let prevTime = -1;
    for (const n of s.notes) {
        if (!Number.isInteger(n.pitch) || n.pitch < 36 || n.pitch > 96) {
            throw new Error(`[${label}] Out-of-range pitch [36..96]: ${JSON.stringify(n)}`);
        }
        if (n.time < -1e-6 || n.time < prevTime - 1e-6) {
            throw new Error(`[${label}] Non-chronological or negative timestamp: ${JSON.stringify(n)}`);
        }
        prevTime = n.time;
        if (typeof n.duration !== "number" || n.duration < 0.14) {
            throw new Error(`[${label}] Duration too short (<0.14s): ${JSON.stringify(n)}`);
        }
        if ((n.hand !== "left" && n.hand !== "right") || n.clef !== (n.hand === "left" ? "bass" : "treble")) {
            throw new Error(`[${label}] Hand/clef mismatch: ${JSON.stringify(n)}`);
        }
        const pal = FINGER_PALETTE[n.finger];
        if (!pal || n.fingerLabel !== pal.diagramLabel || n.fingerColor !== pal.primary) {
            throw new Error(`[${label}] Invalid finger/color metadata: ${JSON.stringify(n)}`);
        }
        const subIdx = Math.round(n.time / subSec);
        if (Math.abs(n.time - subIdx * subSec) > 0.001) {
            throw new Error(`[${label}] Off beat-subdivision grid: ${JSON.stringify(n)}`);
        }
    }

    // Anatomical intra-hand chord ordering & repeated-pitch articulation check
    let sameHandChordCount = 0;
    let soloOnsetCount = 0;
    for (const handName of ["left", "right"]) {
        const hNotes = s.notes.filter((n) => n.hand === handName).sort((a, b) => a.time - b.time || a.pitch - b.pitch);

        // Repeated-pitch gap >= 19ms
        const byPitch = new Map();
        for (const n of hNotes) {
            if (!byPitch.has(n.pitch)) byPitch.set(n.pitch, []);
            byPitch.get(n.pitch).push(n);
        }
        for (const [p, arr] of byPitch.entries()) {
            for (let i = 0; i < arr.length - 1; i++) {
                const gapBetween = arr[i + 1].time - (arr[i].time + arr[i].duration);
                if (gapBetween < 0.019) {
                    throw new Error(`[${label}] Overlapping/tight repeated pitch ${p} (${gapBetween.toFixed(4)}s) in ${handName}`);
                }
            }
        }

        // Group simultaneous intra-hand clusters (<= 55ms)
        const handClusters = [];
        for (const n of hNotes) {
            if (handClusters.length > 0 && Math.abs(n.time - handClusters[handClusters.length - 1][0].time) <= 0.055) {
                handClusters[handClusters.length - 1].push(n);
            } else {
                handClusters.push([n]);
            }
        }
        for (const cl of handClusters) {
            if (cl.length > 5) {
                throw new Error(`[${label}] More than 5 simultaneous notes in ${handName} hand at t=${cl[0].time}`);
            }
            if (cl.length >= 2) {
                sameHandChordCount++;
                cl.sort((a, b) => a.pitch - b.pitch);
                for (let i = 0; i < cl.length - 1; i++) {
                    if (cl[i].pitch === cl[i + 1].pitch) {
                        throw new Error(`[${label}] Duplicate unison pitch in ${handName} chord at t=${cl[0].time}`);
                    }
                    if (cl[i].finger === cl[i + 1].finger) {
                        throw new Error(`[${label}] Duplicate finger ${cl[i].finger} in ${handName} chord at t=${cl[0].time}`);
                    }
                    if (handName === "right" && !(cl[i].finger < cl[i + 1].finger)) {
                        throw new Error(`[${label}] Non-increasing RH chord fingers (${cl[i].finger} vs ${cl[i + 1].finger}) at t=${cl[0].time}`);
                    }
                    if (handName === "left" && !(cl[i].finger > cl[i + 1].finger)) {
                        throw new Error(`[${label}] Non-decreasing LH chord fingers (${cl[i].finger} vs ${cl[i + 1].finger}) at t=${cl[0].time}`);
                    }
                }
            }
        }
    }

    // Simulated 100%-accuracy playthroughs in Flow & Wait modes (honoring targetHands if provided)
    const activeHands = options.targetHands || { left: true, right: true };
    const activeNotes = s.notes.filter((n) => (n.hand === "left" ? activeHands.left : activeHands.right));
    if (activeNotes.length === 0) {
        throw new Error(`[${label}] Zero active notes under targetHands=${JSON.stringify(activeHands)}`);
    }

    const clusters = [];
    const sortedActive = [...activeNotes].sort((a, b) => a.time - b.time || a.pitch - b.pitch);
    for (const n of sortedActive) {
        if (clusters.length > 0 && Math.abs(n.time - clusters[clusters.length - 1].time) <= 0.050) {
            clusters[clusters.length - 1].midis.push(n.pitch);
        } else {
            clusters.push({ time: n.time, midis: [n.pitch] });
        }
    }
    for (const cl of clusters) {
        if (cl.midis.length === 1) soloOnsetCount++;
    }

    const evFlow = new NoteEvaluator({ mode: "flow", leftHand: activeHands.left, rightHand: activeHands.right });
    evFlow.loadSong(JSON.parse(JSON.stringify(s)));
    for (const cl of clusters) {
        evFlow.evaluatePlayedNotes(cl.midis, cl.time);
    }
    evFlow.checkMissedNotes(maxOnset + 10.0);
    if (evFlow.noteStats.perfect !== activeNotes.length || evFlow.noteStats.wrong !== 0 || evFlow.noteStats.missed !== 0) {
        throw new Error(`[${label}] Flow playthrough failed: ${JSON.stringify(evFlow.noteStats)} vs expected=${activeNotes.length}`);
    }

    const evWait = new NoteEvaluator({ mode: "wait", leftHand: activeHands.left, rightHand: activeHands.right });
    evWait.loadSong(JSON.parse(JSON.stringify(s)));
    for (const cl of clusters) {
        const wRes = evWait.evaluatePlayedNotes(cl.midis, cl.time);
        if (!wRes || !wRes.chordCompleted) {
            throw new Error(`[${label}] Wait playthrough stuck at t=${cl.time}`);
        }
    }
    if (evWait.noteStats.perfect !== activeNotes.length || evWait.noteStats.wrong !== 0) {
        throw new Error(`[${label}] Wait playthrough stats mismatch: ${JSON.stringify(evWait.noteStats)}`);
    }

    return {
        noteCount: s.notes.length,
        sameHandChordCount,
        multiNoteClusterCount: clusters.filter((c) => c.midis.length >= 2).length,
        soloOnsetCount
    };
}

// 6. Audit All 8 Repertoire & Persisted Songs (602 notes)
const allEightSongs = [...SONG_LIBRARY, ...CUSTOM_SONGS];
if (allEightSongs.length !== 8) {
    throw new Error(`Expected 8 total songs (5 library + 3 custom), got ${allEightSongs.length}`);
}
const jsAgParsed = MidiFileParser.parse(new Uint8Array(AG_MIDI_BYTES).buffer);
if (JSON.stringify(jsAgParsed.notes) !== JSON.stringify(CUSTOM_SONGS[0].notes)) {
    throw new Error("MidiFileParser output on samples/amazing_grace.mid differs from songs_data/amazing_grace.json");
}

let catalogNotesTotal = 0;
for (const s of allEightSongs) {
    const resSong = auditPiece(s, s.id, { subDivisions: 12.0 });
    catalogNotesTotal += resSong.noteCount;
}
if (catalogNotesTotal !== 602) {
    throw new Error(`Expected 602 verified notes across 8 songs, got ${catalogNotesTotal}`);
}
print(`PASS All 8 Repertoire Songs (${catalogNotesTotal} notes) Pitch, Grid, Fingering & Flow/Wait Playthrough verification.`);

// 7. Audit All 9 Curriculum Levels (Levels 1-9, Lessons, Multi-Part Solo + Chords + Combined)
if (PIANO_CURRICULUM.length !== 9 || getCurriculumLevels().length !== 9) {
    throw new Error(`Expected 9 curriculum levels (1..9), got ${PIANO_CURRICULUM.length}`);
}
const seenLessonIds = new Set();
const seenPartIds = new Set();
const seenSongIds = new Set();
let curriculumLessonsTotal = 0;
let curriculumPartsTotal = 0;
let curriculumNotesTotal = 0;
let curriculumChordsTotal = 0;

for (let expectedLv = 1; expectedLv <= 9; expectedLv++) {
    const lv = getLevelByNumber(expectedLv);
    if (!lv || lv.level !== expectedLv || !Array.isArray(lv.lessons) || lv.lessons.length < 3) {
        throw new Error(`Invalid or missing curriculum Level ${expectedLv}`);
    }

    let levelChordOnsets = 0;
    let levelSoloOnsets = 0;
    const levelPartTypes = new Set();

    for (const lesson of lv.lessons) {
        curriculumLessonsTotal++;
        if (!lesson.id || seenLessonIds.has(lesson.id) || getLessonById(lesson.id)?.id !== lesson.id) {
            throw new Error(`Duplicate or unindexed lesson ID: ${lesson.id}`);
        }
        seenLessonIds.add(lesson.id);

        if (!Array.isArray(lesson.parts) || lesson.parts.length < 3) {
            throw new Error(`Lesson ${lesson.id} must have at least 3 parts, got ${lesson.parts?.length}`);
        }

        for (const part of lesson.parts) {
            curriculumPartsTotal++;
            if (!part.id || seenPartIds.has(part.id) || getPartById(part.id)?.part?.id !== part.id) {
                throw new Error(`Duplicate or unindexed part ID: ${part.id}`);
            }
            seenPartIds.add(part.id);
            levelPartTypes.add(part.partType);

            if (!part.song || !Array.isArray(part.song.notes) || part.song.notes.length < 16) {
                throw new Error(`Curriculum part ${part.id} has fewer than 16 notes`);
            }
            if (seenSongIds.has(part.song.id) || getCurriculumSongById(part.song.id)?.part?.id !== part.id) {
                throw new Error(`Duplicate or unindexed curriculum song ID: ${part.song.id}`);
            }
            seenSongIds.add(part.song.id);

            if (!VALID_BACKING_STYLES.has(part.song.backingStyle)) {
                throw new Error(`Invalid backingStyle '${part.song.backingStyle}' on ${part.id}`);
            }

            const pStats = auditPiece(part.song, part.id, {
                subDivisions: 24.0,
                targetHands: part.targetHands || { left: true, right: true }
            });
            curriculumNotesTotal += pStats.noteCount;
            curriculumChordsTotal += pStats.sameHandChordCount;
            levelChordOnsets += pStats.multiNoteClusterCount;
            levelSoloOnsets += pStats.soloOnsetCount;
        }
    }

    if (!levelPartTypes.has("solo") || !levelPartTypes.has("chords") || !levelPartTypes.has("combined")) {
        throw new Error(`Level ${expectedLv} is missing solo, chords, or combined part types: ${JSON.stringify([...levelPartTypes])}`);
    }
    if (levelChordOnsets === 0 || levelSoloOnsets === 0) {
        throw new Error(`Level ${expectedLv} must contain BOTH multi-note chords (${levelChordOnsets}) and solo onsets (${levelSoloOnsets})`);
    }
}

// Verify flat getAllCurriculumParts() & getNextPart() chain traverses all parts end-to-end
const allFlatParts = getAllCurriculumParts();
if (allFlatParts.length !== curriculumPartsTotal) {
    throw new Error(`getAllCurriculumParts() length (${allFlatParts.length}) !== ${curriculumPartsTotal}`);
}
let chainCount = 0;
let cursor = allFlatParts[0];
while (cursor) {
    chainCount++;
    cursor = getNextPart(cursor.part.id);
}
if (chainCount !== curriculumPartsTotal) {
    throw new Error(`getNextPart() chain traversed ${chainCount} parts, expected ${curriculumPartsTotal}`);
}
print(
    `PASS All 9 Curriculum Levels (${curriculumLessonsTotal} lessons, ${curriculumPartsTotal} parts, ` +
    `${curriculumNotesTotal} notes, ${curriculumChordsTotal} same-hand chords) 100% Flow/Wait & Anatomical Fingering verification.`
);

// 8. Verify Headphone BackingTrackEngine + GameEngine Strict Audio Split & onSongComplete
function createMockAudioContext() {
    const makeParam = (initVal = 0) => ({
        value: initVal,
        setValueAtTime(v) { this.value = v; },
        linearRampToValueAtTime(v) { this.value = v; },
        exponentialRampToValueAtTime(v) { this.value = v; },
        cancelScheduledValues() {}
    });
    return {
        currentTime: 0,
        sampleRate: 48000,
        state: "running",
        destination: {},
        resume() {},
        createGain: () => ({ gain: makeParam(1), connect() {} }),
        createBiquadFilter: () => ({ type: "lowpass", frequency: makeParam(1200), Q: makeParam(0.7), connect() {} }),
        createStereoPanner: () => ({ pan: makeParam(0), connect() {} }),
        createOscillator: () => ({
            type: "sine",
            frequency: makeParam(440),
            detune: makeParam(0),
            connect() {},
            start() {},
            stop() {}
        }),
        createBuffer: (_ch, len) => {
            const arr = new Float32Array(len);
            return { getChannelData: () => arr };
        },
        createBufferSource: () => ({
            buffer: null,
            connect() {},
            start() {},
            stop() {}
        })
    };
}

const mockAudioCtx = createMockAudioContext();
const testSynth = new PianoSynthesizer({ ctx: mockAudioCtx });
let completedSummary = null;
const testGame = new GameEngine(null, null, testSynth, {
    onSongComplete: (summary) => { completedSummary = summary; }
});

const splitTestSong = {
    id: "backing_split_test",
    title: "Headphone Split Test",
    bpm: 120,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    keySignature: "C",
    backingStyle: "acoustic_pop",
    chords: ["C", "G/B"],
    notes: [
        { pitch: 60, time: 0.0, duration: 0.475, clef: "treble", hand: "right", finger: 1, fingerLabel: "T", fingerColor: "#48A870" },
        { pitch: 64, time: 0.5, duration: 0.475, clef: "treble", hand: "right", finger: 3, fingerLabel: "2", fingerColor: "#6848F8" },
        { pitch: 67, time: 1.0, duration: 0.475, clef: "treble", hand: "right", finger: 5, fingerLabel: "4", fingerColor: "#E86078" }
    ]
};

// (a) Play-Along ON (referenceAudioEnabled = true): BOTH piano guide notes AND backing music play
testGame.loadSong(splitTestSong);
testGame.seek(0.0);
testGame.setReferenceAudio(true);
testGame.setBackingAudio(true);
testGame.play();
const notesBeforeOn = testSynth.playNoteCount;
const backingBeforeOn = testGame.backingTrack.stats.totalScheduledNodes;
testGame.step(0.15);
testGame.step(0.45);
if (testSynth.playNoteCount <= notesBeforeOn) {
    throw new Error("Expected PianoSynthesizer guide notes to play when Play-Along is ON");
}
if (testGame.backingTrack.stats.totalScheduledNodes <= backingBeforeOn) {
    throw new Error("Expected BackingTrackEngine accompaniment to schedule when Play-Along is ON");
}

// (b) Play-Along OFF (referenceAudioEnabled = false): Piano guide notes MUST stay silent while Backing Music ALWAYS plays!
testGame.pause();
if (testGame.backingTrack.getActiveVoiceCount() !== 0) {
    throw new Error("BackingTrackEngine left active voices after pause()");
}
testGame.restart();
testGame.seek(0.0);
testGame.setReferenceAudio(false);
testGame.play();
const notesBeforeOff = testSynth.playNoteCount;
const backingBeforeOff = testGame.backingTrack.stats.totalScheduledNodes;
testGame.step(0.15);
testGame.step(0.45);
if (testSynth.playNoteCount !== notesBeforeOff) {
    throw new Error(`Play-Along OFF failed to mute piano guide notes (delta=${testSynth.playNoteCount - notesBeforeOff})`);
}
if (testGame.backingTrack.stats.totalScheduledNodes <= backingBeforeOff) {
    throw new Error("BackingTrackEngine stopped playing when Play-Along piano toggle was turned OFF!");
}

// (c) Wait-mode chord freeze cleanly stops backing oscillators; completing chord resumes & triggers onSongComplete
testGame.pause();
testGame.setMode("wait");
testGame.restart();
testGame.seek(0.0);
testGame.play();
testGame.step(0.05);
if (!testGame.isWaiting || testGame.backingTrack.getActiveVoiceCount() !== 0) {
    throw new Error("Wait-mode freeze did not cleanly release BackingTrackEngine voices");
}
testGame.handleUserInputNotes([60], true);
testGame.step(0.50);
testGame.handleUserInputNotes([64], true);
testGame.step(0.50);
testGame.handleUserInputNotes([67], true);
testGame.step(1.20);
if (!completedSummary || completedSummary.perfectCount !== 3 || completedSummary.accuracy !== 100) {
    throw new Error(`onSongComplete did not fire with 100% summary: ${JSON.stringify(completedSummary)}`);
}

// Verify inferChordsFromNotes automatic chord inference for chordless songs
const inferred = BackingTrackEngine.inferChordsFromNotes({
    bpm: 120,
    beatsPerMeasure: 4,
    keySignature: "C",
    notes: [
        { pitch: 48, time: 0.0, duration: 0.5 },
        { pitch: 64, time: 0.0, duration: 0.5 },
        { pitch: 67, time: 0.5, duration: 0.5 }
    ]
});
if (!Array.isArray(inferred) || inferred.length < 1 || !inferred[0]) {
    throw new Error("BackingTrackEngine.inferChordsFromNotes failed on chordless song");
}
print("PASS BackingTrackEngine + GameEngine Headphone Split (Always-On Backing vs Play-Along Piano Toggle) & onSongComplete.");

// 9. Verify ProgressManager Completion, Stars, XP, Ranks, Streaks & Persistence Round-Trip
const memMap = new Map();
const mockStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => { memMap.set(k, String(v)); },
    removeItem: (k) => { memMap.delete(k); }
};
const pm = new ProgressManager({ storage: mockStorage, curriculum: PIANO_CURRICULUM });
if (
    ProgressManager.computeStars(95, { mode: "flow" }) !== 3 ||
    ProgressManager.computeStars(80, { mode: "flow" }) !== 2 ||
    ProgressManager.computeStars(55, { mode: "flow" }) !== 1 ||
    ProgressManager.computeStars(30, { mode: "flow" }) !== 0 ||
    ProgressManager.computeStars(20, { mode: "wait", completedFull: true }) !== 1
) {
    throw new Error("ProgressManager.computeStars thresholds violated");
}

// Complete all 3 parts of Level 1 Lesson 1 across consecutive UTC days -> auto-completes Lesson 1 & increments streak
const lv1 = getLevelByNumber(1);
const lesson1 = lv1.lessons[0];
pm.recordPartCompletion(lesson1.parts[0].id, { accuracy: 96, score: 2400, mode: "flow", playedAt: "2026-11-10T10:00:00Z" });
pm.recordPartCompletion(lesson1.parts[1].id, { accuracy: 88, score: 2100, mode: "flow", playedAt: "2026-11-11T10:00:00Z" });
const r3 = pm.recordPartCompletion(lesson1.parts[2].id, { accuracy: 98, score: 3200, mode: "flow", playedAt: "2026-11-12T10:00:00Z" });

if (!pm.isLessonCompleted(lesson1.id) || !r3.newlyCompletedLesson || r3.streakDays !== 3) {
    throw new Error(`Lesson cascade or 3-day streak failed: lessonDone=${pm.isLessonCompleted(lesson1.id)}, streak=${r3.streakDays}`);
}
// Complete remaining lessons of Level 1 -> auto-completes Level 1
for (let li = 1; li < lv1.lessons.length; li++) {
    for (const p of lv1.lessons[li].parts) {
        pm.recordPartCompletion(p.id, { accuracy: 95, score: 2500, mode: "flow", playedAt: "2026-11-12T11:00:00Z" });
    }
}
if (!pm.isLevelCompleted(1)) {
    throw new Error("Completing all lessons in Level 1 did not auto-complete Level 1");
}
// Song completion + manual toggle + reload round-trip
pm.recordSongCompletion("wise_men_say", { accuracy: 94, score: 18000, mode: "flow", totalActiveNotes: 299, playedAt: "2026-11-12T12:00:00Z" });
const toggleRes = pm.toggleManualComplete("fur_elise", "song");
if (!toggleRes.completed || !pm.isSongCompleted("fur_elise")) {
    throw new Error("Manual song completion toggle ON failed");
}
const pmReloaded = new ProgressManager({ storage: mockStorage, curriculum: PIANO_CURRICULUM });
const summaryReloaded = pmReloaded.getSummary(SONG_LIBRARY);
if (
    !pmReloaded.isLevelCompleted(1) ||
    !pmReloaded.isSongCompleted("wise_men_say") ||
    !pmReloaded.isSongCompleted("fur_elise") ||
    summaryReloaded.totalXp <= 0 ||
    PIANIST_RANKS.length !== 6 ||
    summaryReloaded.continueLearning?.level?.level !== 2
) {
    throw new Error(`ProgressManager persistence round-trip mismatch: ${JSON.stringify(summaryReloaded)}`);
}
print("PASS ProgressManager (Stars, XP, Ranks, 3-Day Streak, Cascading Lesson/Level Completion & Persistence) verification.");

// 10. Full Canvas render() smoke check
renderer.render({
    currentTime: 0.8,
    startTime: -2.0,
    leadInBeats: 4,
    firstNoteTime: 0.0,
    isPlaying: true,
    currentBpm: 100,
    song: SONG_LIBRARY[0],
    score: 400,
    streak: 4,
    multiplier: 2,
    isWaiting: false,
    waitTargetNote: null,
    waitTargetChord: [],
    activeHands: { left: true, right: true }
});
print("PASS Full Retina Canvas render() & Subtle Studio Feedback verification.");

// 11. Permanent Ukulele Full-Stack Regression Suite (Arranger, 108 Curriculum Parts, DSP/Tuner/Strum, Engine Swap, Unison Chords, Headphone Split, Progress Isolation)
// 11a. Universal UkuleleArranger across all 8 built-in/server Piano songs
let ukuArrangedNotesTotal = 0;
for (const s of allEightSongs) {
    const ukuSong = UkuleleArranger.arrangeSongForUkulele(s);
    if (!ukuSong || ukuSong.instrument !== "ukulele") {
        throw new Error(`UkuleleArranger failed to tag instrument='ukulele' on ${s.id}`);
    }
    const vRes = verifyUkuleleSong(ukuSong);
    if (!vRes.valid) {
        throw new Error(`verifyUkuleleSong failed on ${s.id}: ${JSON.stringify(vRes.errors.slice(0, 5))}`);
    }
    const melCount = ukuSong.notes.filter((n) => n.lane === "melody").length;
    const chdCount = ukuSong.notes.filter((n) => n.lane === "chords").length;
    if (melCount === 0 || chdCount === 0) {
        throw new Error(`Ukulele arranged ${s.id} missing melody (${melCount}) or chords (${chdCount})`);
    }
    ukuArrangedNotesTotal += ukuSong.notes.length;
}
print(`PASS UkuleleArranger all 8 Repertoire Songs (${ukuArrangedNotesTotal} notes, 0 collisions, 100% pitch=openMidi+fret).`);

// 11b. All 9 Ukulele Curriculum Levels (36 lessons, 108 parts, 9,090 notes, Flow + Wait playthroughs)
if (UKULELE_CURRICULUM.length !== 9 || getUkuleleCurriculumLevels().length !== 9) {
    throw new Error(`Expected 9 Ukulele curriculum levels, got ${UKULELE_CURRICULUM.length}`);
}
let ukuLessonsTotal = 0;
let ukuPartsTotal = 0;
let ukuCurrNotesTotal = 0;
const ukuSeenPartIds = new Set();
for (let lvNum = 1; lvNum <= 9; lvNum++) {
    const lv = getUkuleleLevelByNumber(lvNum);
    if (!lv || lv.level !== lvNum || !Array.isArray(lv.lessons) || lv.lessons.length !== 4) {
        throw new Error(`Invalid Ukulele Level ${lvNum}`);
    }
    const types = new Set();
    for (const lesson of lv.lessons) {
        ukuLessonsTotal++;
        if (!lesson.id || getUkuleleLessonById(lesson.id)?.id !== lesson.id || seenLessonIds.has(lesson.id)) {
            throw new Error(`Invalid or colliding Ukulele lesson ID: ${lesson.id}`);
        }
        if (!Array.isArray(lesson.parts) || lesson.parts.length !== 3) {
            throw new Error(`Ukulele lesson ${lesson.id} must have 3 parts`);
        }
        for (const part of lesson.parts) {
            ukuPartsTotal++;
            types.add(part.partType);
            if (!part.id || ukuSeenPartIds.has(part.id) || seenPartIds.has(part.id) || getUkulelePartById(part.id)?.part?.id !== part.id) {
                throw new Error(`Invalid or colliding Ukulele part ID: ${part.id}`);
            }
            ukuSeenPartIds.add(part.id);
            if (!part.song || part.song.instrument !== "ukulele" || !VALID_BACKING_STYLES.has(part.song.backingStyle)) {
                throw new Error(`Invalid Ukulele curriculum song metadata on ${part.id}`);
            }
            if (getUkuleleCurriculumSongById(part.song.id)?.part?.id !== part.id) {
                throw new Error(`Unindexed Ukulele curriculum song ID: ${part.song.id}`);
            }
            const vRes = verifyUkuleleSong(part.song);
            if (!vRes.valid) {
                throw new Error(`Ukulele curriculum ${part.id} failed verifyUkuleleSong: ${JSON.stringify(vRes.errors.slice(0, 3))}`);
            }
            ukuCurrNotesTotal += part.song.notes.length;

            // Simulated 100% Flow & Wait playthrough (including High-G unison chords)
            const targetHands = part.targetHands || { left: true, right: true };
            const activeNotes = part.song.notes.filter((n) => (n.hand === "left" ? targetHands.left : targetHands.right));
            const sortedActive = [...activeNotes].sort((a, b) => a.time - b.time || a.pitch - b.pitch);
            const clusters = [];
            for (const n of sortedActive) {
                if (clusters.length > 0 && Math.abs(n.time - clusters[clusters.length - 1].time) <= 0.055) {
                    if (!clusters[clusters.length - 1].midis.includes(n.pitch)) {
                        clusters[clusters.length - 1].midis.push(n.pitch);
                    }
                } else {
                    clusters.push({ time: n.time, midis: [n.pitch] });
                }
            }
            const evUkuWait = new NoteEvaluator({ mode: "wait", leftHand: targetHands.left, rightHand: targetHands.right });
            evUkuWait.loadSong(JSON.parse(JSON.stringify(part.song)));
            for (const cl of clusters) {
                const wRes = evUkuWait.evaluatePlayedNotes(cl.midis, cl.time);
                if (!wRes || !wRes.chordCompleted) {
                    throw new Error(`Ukulele Wait playthrough stuck on ${part.id} at t=${cl.time}`);
                }
            }
            if (evUkuWait.noteStats.perfect !== activeNotes.length || evUkuWait.noteStats.wrong !== 0) {
                throw new Error(`Ukulele Wait stats mismatch on ${part.id}: ${JSON.stringify(evUkuWait.noteStats)} vs ${activeNotes.length}`);
            }
        }
    }
    if (!types.has("solo") || !types.has("chords") || !types.has("combined")) {
        throw new Error(`Ukulele Level ${lvNum} missing solo/chords/combined parts`);
    }
}
const allUkuFlat = getAllUkuleleCurriculumParts();
let ukuChain = 0;
let ukuCur = allUkuFlat[0];
while (ukuCur) {
    ukuChain++;
    ukuCur = getNextUkulelePart(ukuCur.part.id);
}
if (ukuChain !== 108 || ukuPartsTotal !== 108 || ukuLessonsTotal !== 36) {
    throw new Error(`Ukulele curriculum chain mismatch: chain=${ukuChain}, parts=${ukuPartsTotal}, lessons=${ukuLessonsTotal}`);
}
print(`PASS All 9 Ukulele Curriculum Levels (${ukuLessonsTotal} lessons, ${ukuPartsTotal} parts, ${ukuCurrNotesTotal} notes) 100% Schema & Wait Playthrough verification.`);

// 11c. UkulelePolyphonicDetector DSP Smoke Test (Silence, A4 +6.5c Tuner, Staggered C Strum)
const ukuDet = new UkulelePolyphonicDetector({ sampleRate: 48000, tuning: "high-g" });
const silRes = ukuDet.detect(new Float32Array(4096), { nowMs: 100 });
if (!silRes.silence || silRes.activeNotes.length !== 0) {
    throw new Error("UkulelePolyphonicDetector reported false positive on digital silence");
}
// Synthetic A4 sharp by +6.5 cents
const srUku = 48000;
const fA4Sharp = 440 * Math.pow(2, 6.5 / 1200);
const a4Frame = new Float32Array(4096);
for (let i = 0; i < 4096; i++) {
    const t = i / srUku;
    a4Frame[i] = 0.22 * Math.sin(2 * Math.PI * fA4Sharp * t)
        + 0.09 * Math.sin(2 * Math.PI * 2 * fA4Sharp * t)
        + 0.03 * Math.sin(2 * Math.PI * 3 * fA4Sharp * t);
}
ukuDet.resetState();
let a4Res = null;
for (let f = 0; f < 3; f++) {
    a4Res = ukuDet.detect(a4Frame, { nowMs: 500 + f * 22, isChordExpected: false });
}
if (!a4Res || !a4Res.activeMidis.includes(69) || Math.abs((a4Res.centsOff ?? 99) - 6.5) > 2.5) {
    throw new Error(`UkulelePolyphonicDetector A4+6.5c tuner check failed: ${JSON.stringify({ midis: a4Res?.activeMidis, cents: a4Res?.centsOff })}`);
}
// Staggered 45ms C Major strum (G4=67, C4=60, E4=64, C5=72) unified into 1 chord
ukuDet.resetState();
const strumFreqs = [
    { midi: 67, onsetSec: 0.000 },
    { midi: 60, onsetSec: 0.015 },
    { midi: 64, onsetSec: 0.030 },
    { midi: 72, onsetSec: 0.045 }
];
const totalSamp = Math.floor(srUku * 0.45);
const strumPcm = new Float32Array(totalSamp);
for (const st of strumFreqs) {
    const f0 = 440 * Math.pow(2, (st.midi - 69) / 12);
    const startIdx = Math.floor(st.onsetSec * srUku);
    for (let i = startIdx; i < totalSamp; i++) {
        const dt = (i - startIdx) / srUku;
        const env = Math.min(1, dt / 0.006) * Math.exp(-dt * 2.2);
        strumPcm[i] += env * (0.14 * Math.sin(2 * Math.PI * f0 * dt)
            + 0.06 * Math.sin(2 * Math.PI * 2 * f0 * dt)
            + 0.025 * Math.sin(2 * Math.PI * 3 * f0 * dt));
    }
}
let unifiedOnset = null;
let detectedCChord = null;
for (let pos = 0; pos + 4096 <= totalSamp; pos += 1024) {
    const nowMs = 1000 + (pos / srUku) * 1000;
    const r = ukuDet.detect(strumPcm.subarray(pos, pos + 4096), { nowMs, expectedMidis: [60, 64, 67, 72], isChordExpected: true });
    if (r.onsetMidis && r.onsetMidis.length >= 3 && !unifiedOnset) {
        unifiedOnset = [...r.onsetMidis].sort((a, b) => a - b);
    }
    if (r.detectedChord) detectedCChord = r.detectedChord;
}
if (!unifiedOnset || JSON.stringify(unifiedOnset) !== "[60,64,67,72]" || detectedCChord !== "C") {
    throw new Error(`UkulelePolyphonicDetector staggered C strum failed: onset=${JSON.stringify(unifiedOnset)}, chord=${detectedCChord}`);
}
if (UKU_FIXTURES.length > 0) {
    for (const ufx of UKU_FIXTURES) {
        ukuDet.resetState();
        const f32 = new Float32Array(ufx.pcm16.length);
        for (let i = 0; i < ufx.pcm16.length; i++) f32[i] = ufx.pcm16[i] / 32768.0;
        let firstOnset = null;
        let firstOnsetNotes = null;
        for (let pos = 0; pos + 4096 <= f32.length; pos += 1024) {
            const nowMs = ((pos + 4096) / ufx.sr) * 1000.0;
            const r = ukuDet.detect(f32.subarray(pos, pos + 4096), { nowMs });
            if (r.onsetMidis && r.onsetMidis.length > 0 && !firstOnset) {
                firstOnset = [...r.onsetMidis].sort((a, b) => a - b);
                firstOnsetNotes = r.onsetNotes || [];
            }
        }
        const got = firstOnset || [];
        if (JSON.stringify(got) !== JSON.stringify(ufx.truth)) {
            throw new Error(`Ukulele real-WAV fixture ${ufx.fname} failed: got=${JSON.stringify(got)}, expected=${JSON.stringify(ufx.truth)}`);
        }
        const expectedStringPosByWav = {
            "uku_step_02_open_g4.wav": { midi: 67, str: 3, fret: 0, label: "G·O" },
            "uku_step_29_e_fret3_g4.wav": { midi: 67, str: 1, fret: 3, label: "E·f3" },
            "uku_step_05_open_a4.wav": { midi: 69, str: 0, fret: 0, label: "A·O" },
            "uku_step_30_g_fret2_a4.wav": { midi: 69, str: 3, fret: 2, label: "G·f2" },
            "uku_step_04_open_e4.wav": { midi: 64, str: 1, fret: 0, label: "E·O" },
            "uku_step_31_c_fret4_e4.wav": { midi: 64, str: 2, fret: 4, label: "C·f4" }
        };
        if (expectedStringPosByWav[ufx.fname]) {
            const expPos = expectedStringPosByWav[ufx.fname];
            const spNote = (firstOnsetNotes || []).find((n) => n.midi === expPos.midi);
            if (!spNote || spNote.detectedString !== expPos.str || spNote.detectedFret !== expPos.fret || spNote.stringLabel !== expPos.label) {
                throw new Error(`Real WAV ${ufx.fname} misclassified string position on Frame 1: ${JSON.stringify(spNote)} vs ${JSON.stringify(expPos)}`);
            }
        }
        if (ufx.chordSymbol) {
            const sym = identifyUkuleleChord(got);
            if (sym !== ufx.chordSymbol) {
                throw new Error(`Ukulele real-WAV chord symbol ${ufx.fname} failed: got=${sym}, expected=${ufx.chordSymbol}`);
            }
        }
    }
}
// 11c-2. Same-Pitch String Disambiguation (E-string Fret 3 vs Open G4), Trainer Steps 29-31, Fretboard & Evaluator
if (UKULELE_TRAINING_CURRICULUM.length !== 31 || !UKULELE_TRAINING_CURRICULUM.some((s) => s.id === "uku_step_29_e_fret3_g4")) {
    throw new Error(`Expected 31 Ukulele Trainer steps including uku_step_29_e_fret3_g4, got ${UKULELE_TRAINING_CURRICULUM.length}`);
}
ukuDet.resetState();
const fG4 = 392.0;
const bEf3 = 0.00075;
const ef3Pcm = new Float32Array(Math.floor(srUku * 0.45));
for (let i = 0; i < ef3Pcm.length; i++) {
    const t = i / srUku;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 2.4);
    ef3Pcm[i] = env * (
        0.24 * Math.sin(2 * Math.PI * fG4 * t) +
        0.032 * Math.sin(2 * Math.PI * 2 * fG4 * Math.sqrt(1 + 4 * bEf3) * t) +
        0.004 * Math.sin(2 * Math.PI * 3 * fG4 * Math.sqrt(1 + 9 * bEf3) * t) +
        0.006 * Math.sin(2 * Math.PI * 4 * fG4 * Math.sqrt(1 + 16 * bEf3) * t)
    );
}
let ef3OnsetNote = null;
for (let pos = 0; pos + 4096 <= ef3Pcm.length; pos += 1024) {
    const r = ukuDet.detect(ef3Pcm.subarray(pos, pos + 4096), { nowMs: 2000 + ((pos + 4096) / srUku) * 1000, expectedMidis: [67], isChordExpected: false });
    if (r.onsetNotes && r.onsetNotes.length > 0 && !ef3OnsetNote) {
        ef3OnsetNote = r.onsetNotes.find((n) => n.midi === 67) || null;
    }
}
if (!ef3OnsetNote || ef3OnsetNote.detectedString !== 1 || ef3OnsetNote.detectedFret !== 3 || ef3OnsetNote.stringLabel !== "E·f3") {
    throw new Error(`Synthetic E-string fret 3 misclassified: ${JSON.stringify(ef3OnsetNote)}`);
}
const makeMockEl = () => {
    const classes = new Set();
    return {
        style: { setProperty() {}, removeProperty() {} },
        dataset: {},
        innerHTML: "",
        textContent: "",
        children: [],
        classList: {
            add: (...c) => c.forEach((x) => classes.add(x)),
            remove: (...c) => c.forEach((x) => classes.delete(x)),
            toggle: (c, f) => { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
            contains: (c) => classes.has(c)
        },
        setAttribute() {},
        appendChild(ch) { this.children.push(ch); return ch; },
        addEventListener() {}
    };
};
globalThis.document = {
    createElement: () => makeMockEl()
};
const testFretboard = new UkuleleFretboard(makeMockEl());
testFretboard.pressKey(67, null, "playing", { string: 1, fret: 3 });
if (!testFretboard.activeCells.has("1:3") || testFretboard.activeCells.has("3:0")) {
    throw new Error("UkuleleFretboard.pressKey(67, null, 'playing', {string:1, fret:3}) lit wrong string cell");
}
testFretboard.setTunerState({ active: true, midi: 67, cents: 0, detectedString: 1, detectedFret: 3, stringLabel: "E·f3" });
if (testFretboard.tunerDotElements[3]?.classList.contains("in-tune") || testFretboard.tunerDotElements[3]?.classList.contains("off-tune")) {
    throw new Error("UkuleleFretboard.setTunerState lit Open G4 nut dot on fretted E-string fret 3");
}
testFretboard.setTunerState({ active: true, midi: 67, cents: 0, detectedString: 3, detectedFret: 0, stringLabel: "G·O" });
if (!testFretboard.tunerDotElements[3]?.classList.contains("in-tune")) {
    throw new Error("UkuleleFretboard.setTunerState did not light Open G4 nut dot on Open G4");
}
const evStrPos = new NoteEvaluator({ mode: "flow" });
evStrPos.loadSong({
    id: "str_pos_test",
    instrument: "ukulele",
    bpm: 100,
    notes: [
        { pitch: 67, time: 0.0, duration: 0.7, string: 1, fret: 3, hand: "right", lane: "melody" },
        { pitch: 67, time: 1.0, duration: 0.7, string: 3, fret: 0, hand: "right", lane: "melody" }
    ]
});
const wrongOpenOnEf3 = evStrPos.evaluatePlayedNotes([67], 0.0, {
    67: { detectedString: 3, detectedFret: 0, stringConfidence: 0.96, stringCalibrated: true, explicitPosition: false }
});
if (!wrongOpenOnEf3 || wrongOpenOnEf3.results[0].status !== "WRONG NOTE") {
    throw new Error(`Calibrated Open G4 should not satisfy E-string fret 3 solo target: ${JSON.stringify(wrongOpenOnEf3)}`);
}
const rightEf3 = evStrPos.evaluatePlayedNotes([67], 0.02, {
    67: { detectedString: 1, detectedFret: 3, stringConfidence: 0.96, stringCalibrated: true, explicitPosition: false }
});
if (!rightEf3 || rightEf3.results[0].status !== "PERFECT") {
    throw new Error(`Calibrated E-string fret 3 did not satisfy E-string fret 3 solo target: ${JSON.stringify(rightEf3)}`);
}
const wrongClickEf3OnOpenG = evStrPos.evaluatePlayedNotes([67], 1.01, {
    67: { string: 1, fret: 3, explicitPosition: true }
});
if (!wrongClickEf3OnOpenG || wrongClickEf3OnOpenG.results[0].status !== "WRONG NOTE") {
    throw new Error(`Explicit E-string fret 3 click should not satisfy Open G4 target: ${JSON.stringify(wrongClickEf3OnOpenG)}`);
}
const rightOpenG = evStrPos.evaluatePlayedNotes([67], 1.03, {
    67: { string: 3, fret: 0, explicitPosition: true }
});
if (!rightOpenG || rightOpenG.results[0].status !== "PERFECT") {
    throw new Error(`Explicit Open G4 click did not satisfy Open G4 target: ${JSON.stringify(rightOpenG)}`);
}
print(`PASS UkulelePolyphonicDetector DSP (Silence=0 FP, A4+6.5c Tuner, Unified Staggered C Strum, E·f3 vs G·O String Classifier, Fretboard/Evaluator String Routing, ${UKU_FIXTURES.length}/${UKU_FIXTURES.length} Real Ukulele WAV Fixtures).`);

// 11d. GameEngine Piano <-> Ukulele Hot-Swap, Unison F Chord, Ukulele Headphone Split & UkuleleTabRenderer
const ukuSynth = new UkuleleSynthesizer(testSynth);
const ukuRenderer = new UkuleleTabRenderer(mockCanvas);
testGame.setInstrumentContext({ instrument: "ukulele", renderer: ukuRenderer, keyboard: null, synth: ukuSynth });
const fChordNotes = chordToTabNotes("F", 0.0, 0.8, { strumDir: "down", chordGroupId: "test_f_0" });
const ukuSplitSong = {
    id: "uku_split_unison_test",
    instrument: "ukulele",
    title: "Ukulele Unison F & Headphone Split",
    bpm: 100,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    keySignature: "F",
    backingStyle: "acoustic_pop",
    chords: ["F"],
    notes: fChordNotes
};
testGame.setMode("wait");
testGame.loadSong(ukuSplitSong);
testGame.seek(0.0);
testGame.setReferenceAudio(false);
testGame.setBackingAudio(true);
testGame.play();
testGame.step(0.05);
if (!testGame.isWaiting) throw new Error("Ukulele Wait mode did not pause on unison F chord");
// Single detection of [60, 65, 69] MUST complete ALL 4 strings (including dual A4=69 unison!)
testGame.handleUserInputNotes([60, 65, 69], true);
if (testGame.isWaiting || testGame.evaluator.noteStats.perfect !== 4) {
    throw new Error(`Ukulele unison F chord did not complete all 4 strings: waiting=${testGame.isWaiting}, stats=${JSON.stringify(testGame.evaluator.noteStats)}`);
}
// Flow headphone split check: Play-Along OFF silences UkuleleSynthesizer while BackingTrackEngine schedules!
testGame.pause();
testGame.setMode("flow");
testGame.loadSong(ukuSplitSong);
testGame.seek(0.0);
testGame.setReferenceAudio(false);
testGame.setBackingAudio(true);
const ukuStrumBeforeOff = ukuSynth.playStrumCount + ukuSynth.playNoteCount;
const ukuBackingBeforeOff = testGame.backingTrack.stats.totalScheduledNodes;
testGame.play();
testGame.step(0.15);
testGame.step(0.35);
if ((ukuSynth.playStrumCount + ukuSynth.playNoteCount) !== ukuStrumBeforeOff) {
    throw new Error("Ukulele Play-Along OFF failed to mute UkuleleSynthesizer guide strums");
}
if (testGame.backingTrack.stats.totalScheduledNodes <= ukuBackingBeforeOff) {
    throw new Error("BackingTrackEngine stopped in Ukulele mode when Play-Along was OFF");
}
// UkuleleTabRenderer render() + computeBallPosition() smoke check
const ukuBall = ukuRenderer.computeBallPosition(fChordNotes, 0.0, { playheadX: 312, boardTop: 120, boardHeight: 220 });
if (!ukuBall || !Number.isFinite(ukuBall.y)) {
    throw new Error("UkuleleTabRenderer.computeBallPosition failed");
}
ukuRenderer.render({
    currentTime: 0.25,
    startTime: -2.0,
    leadInBeats: 4,
    firstNoteTime: 0.0,
    isPlaying: true,
    currentBpm: 100,
    song: ukuSplitSong,
    score: 400,
    streak: 4,
    multiplier: 2,
    isWaiting: false,
    waitTargetNote: null,
    waitTargetChord: [],
    activeHands: { left: true, right: true }
});
testGame.pause();
testGame.setInstrumentContext({ instrument: "piano", renderer, keyboard: null, synth: testSynth });
print("PASS GameEngine Piano<->Ukulele Swap, Unison F Chord, Ukulele Headphone Split & UkuleleTabRenderer.");

// 11e. ProgressManager Piano vs Ukulele Isolation
const pmUku = new ProgressManager({
    storage: mockStorage,
    storageKey: "yousician_ukulele_progress_v1",
    curriculum: UKULELE_CURRICULUM,
    ranks: UKULELE_RANKS,
    achievements: UKULELE_ACHIEVEMENT_DEFINITIONS,
    instrument: "ukulele"
});
pmUku.recordPartCompletion("uku_l1_1_p1", { accuracy: 96, score: 1800, mode: "flow", playedAt: "2026-11-12T14:00:00Z" });
pmUku.recordSongCompletion("wise_men_say", { accuracy: 91, score: 9000, mode: "flow", playedAt: "2026-11-12T14:05:00Z" });
const pmPianoReload = new ProgressManager({ storage: mockStorage, curriculum: PIANO_CURRICULUM });
if (pmPianoReload.isPartCompleted("uku_l1_1_p1") || !pmUku.isPartCompleted("uku_l1_1_p1") || pmUku.getSummary().rank.title !== "Open-String Novice") {
    throw new Error("ProgressManager Piano/Ukulele isolation check failed");
}
if (pmUku.getSongProgress("wise_men_say").bestAccuracy !== 91 || pmPianoReload.getSongProgress("wise_men_say").bestAccuracy !== 94) {
    throw new Error("Piano and Ukulele song progress collided on wise_men_say");
}
print("PASS ProgressManager Piano vs Ukulele Isolation & Ukulele Ranks verification.");

// 11f. PracticeSessionRecorder gapless WAV encoding & telemetry verification
if (sanitizeSessionId("../bad/id?x=1") !== "bad_id_x_1") {
    throw new Error("PracticeSessionRecorder sanitizeSessionId failed path traversal check");
}
const sRec = new PracticeSessionRecorder();
sRec.beginSession({ instrument: "ukulele", sessionType: "lesson_part", sessionId: "uku_l1_1_p1", pieceTitle: "Four Strings Awake", bpm: 68 });
sRec.startOrResume(-2.0, { mode: "flow" });
sRec.pushAudioFrame(new Float32Array(4096).fill(0.15), { sampleRate: 48000, hopSize: 1024, usingWorklet: true, rms: 0.15 }, { currentTime: 0.02, isWaiting: false });
sRec.pushAudioFrame(new Float32Array(4096).fill(0.10), { sampleRate: 48000, hopSize: 1024, usingWorklet: true, rms: 0.10 }, { currentTime: 0.04, isWaiting: false });
sRec.recordEvaluatorEvent({ kind: "hit", status: "PERFECT", playedMidi: 67, noteIndex: 0, notePitch: 67, noteTime: 0.0, deltaMs: 20, songTimeSec: 0.02 });
sRec.pause(0.10);
const sBuilt = sRec.buildPayload({ accuracy: 100, perfectCount: 1, goodCount: 0, missedCount: 0, wrongCount: 0, totalActiveNotes: 1 });
if (!sBuilt || sBuilt.telemetry.audio.numSamples !== 5120 || sBuilt.wavBuffer.byteLength !== 44 + 5120 * 2) {
    throw new Error("PracticeSessionRecorder WAV payload mismatch");
}
print("PASS PracticeSessionRecorder gapless 16-bit PCM WAV & synchronized telemetry verification.");

// 11g. Dedicated Ukulele Tuner DSP (UkuleleTunerEngine), Real Open-String WAVs, Modal & Mic HPF Routing
if (UKULELE_TUNING_PRESETS.length !== 5 || Math.abs(tunerMidiToFreq(69, 432) - 432.0) > 1e-6) {
    throw new Error(`Expected 5 ukulele tuning presets & exact A4 calibration math, got ${UKULELE_TUNING_PRESETS.length}`);
}
const tunerEng = new UkuleleTunerEngine({ sampleRate: 48000, presetId: "high-g" });
const tSil = tunerEng.detect(new Float32Array(4096), { nowMs: 50 });
if (tSil.active || !tSil.silence) {
    throw new Error("UkuleleTunerEngine false positive on digital silence");
}
const runTunerSynth = (presetId, f0, harms, opts = {}) => {
    const eng = new UkuleleTunerEngine({ sampleRate: 48000, presetId, a4Hz: opts.a4Hz || 440 });
    if (opts.mode === "chromatic") eng.setMode("chromatic");
    else if (Number.isInteger(opts.manualIdx)) eng.setMode("manual", opts.manualIdx);
    const len = Math.floor(48000 * 0.72);
    const pcm = new Float32Array(len);
    for (let i = 0; i < len; i++) {
        const t = i / 48000;
        let v = 0;
        for (let h = 0; h < harms.length; h++) v += harms[h] * Math.sin(2 * Math.PI * (h + 1) * f0 * t);
        pcm[i] = 0.16 * v;
    }
    let last = null;
    for (let pos = 0; pos + 4096 <= len; pos += 1024) {
        last = eng.detect(pcm.subarray(pos, pos + 4096), { nowMs: 500 + (pos / 48000) * 1000 });
    }
    return last;
};
const tFlatC4 = runTunerSynth("high-g", 246.9417, [0.9, 0.5, 0.25, 0.1], { manualIdx: 1 });
const tSharpA4 = runTunerSynth("high-g", 440.0 * Math.pow(2, 35 / 1200), [1.0, 0.35, 0.15]);
const tLowG = runTunerSynth("low-g", 196.0, [0.22, 1.0, 0.30, 0.45, 0.12]);
const tBariD3 = runTunerSynth("baritone", 146.8324, [0.18, 1.0, 0.35, 0.50, 0.15]);
const tChrom432 = runTunerSynth("high-g", 432.0, [1.0, 0.4, 0.15], { mode: "chromatic", a4Hz: 432 });
if (
    !tFlatC4?.active || tFlatC4.targetString?.name !== "C4" || Math.abs(tFlatC4.centsFromTarget + 100) > 1.5 ||
    !tSharpA4?.active || tSharpA4.targetString?.name !== "A4" || Math.abs(tSharpA4.centsFromTarget - 35) > 1.0 ||
    !tLowG?.active || tLowG.targetString?.name !== "G3" || !tLowG.inTune || !tLowG.tunedStrings[0] ||
    !tBariD3?.active || tBariD3.targetString?.name !== "D3" || !tBariD3.inTune || !tBariD3.tunedStrings[0] ||
    !tChrom432?.active || tChrom432.nearestNote?.noteName !== "A4" || Math.abs(tChrom432.centsFromTarget) > 1.0
) {
    throw new Error(`UkuleleTunerEngine synthetic verification failed: ${JSON.stringify({ tFlatC4: tFlatC4?.centsFromTarget, tSharpA4: tSharpA4?.centsFromTarget, tLowG: tLowG?.measuredFreqHz, tBariD3: tBariD3?.measuredFreqHz, tChrom432: tChrom432?.centsFromTarget })}`);
}
// Verify all-4-string hold-to-lock completion flow
const lockEng = new UkuleleTunerEngine({ sampleRate: 48000, presetId: "high-g" });
const hiGFreqs = [392.0, 261.6256, 329.6276, 440.0];
let lockClock = 1000;
for (let si = 0; si < 4; si++) {
    const f0 = hiGFreqs[si];
    const pcm = new Float32Array(Math.floor(48000 * 0.72));
    for (let i = 0; i < pcm.length; i++) {
        const t = i / 48000;
        pcm[i] = 0.18 * (Math.sin(2 * Math.PI * f0 * t) + 0.4 * Math.sin(4 * Math.PI * f0 * t));
    }
    for (let pos = 0; pos + 4096 <= pcm.length; pos += 1024) {
        lockEng.detect(pcm.subarray(pos, pos + 4096), { nowMs: lockClock });
        lockClock += 21.333;
    }
    lockClock += 400;
}
if (!lockEng.tunedStrings.every(Boolean)) {
    throw new Error(`UkuleleTunerEngine failed 4-string hold-to-lock sequence: ${JSON.stringify(lockEng.tunedStrings)}`);
}
// Verify real user recorded ukulele WAVs (Silence=0 FP, 100% open-string G4/C4/E4/A4 tracking)
for (const tfx of UKU_TUNER_FIXTURES) {
    const rEng = new UkuleleTunerEngine({ sampleRate: tfx.sr, presetId: "high-g" });
    const f32 = new Float32Array(tfx.pcm16.length);
    for (let i = 0; i < tfx.pcm16.length; i++) f32[i] = tfx.pcm16[i] / 32768.0;
    let activeCount = 0;
    let matchCount = 0;
    for (let pos = 0; pos + 4096 <= f32.length; pos += 1024) {
        const res = rEng.detect(f32.subarray(pos, pos + 4096), { nowMs: (pos / tfx.sr) * 1000 });
        if (res.active) {
            activeCount++;
            if (res.targetString?.name === tfx.expectedString) matchCount++;
        }
    }
    if (tfx.expectedString === null) {
        if (activeCount !== 0) {
            throw new Error(`UkuleleTunerEngine false positive on real silence WAV ${tfx.fname}: active=${activeCount}`);
        }
    } else if (activeCount < 20 || matchCount !== activeCount) {
        throw new Error(`UkuleleTunerEngine misclassified real open-string WAV ${tfx.fname}: ${matchCount}/${activeCount} matched ${tfx.expectedString}`);
    }
}
// Verify PianoMicrophone tunerMode HPF switching (95 Hz in tuner mode -> 180 Hz restored) & UkuleleTunerModal headless smoke
const testMicTuner = new PianoMicrophone(null, { instrument: "ukulele", tuning: "high-g" });
if (testMicTuner._getTargetHpfHz() !== 180) {
    throw new Error(`Expected High-G default HPF 180 Hz, got ${testMicTuner._getTargetHpfHz()}`);
}
let routedFrames = 0;
testMicTuner.setTunerMode(true, () => { routedFrames++; });
if (testMicTuner._getTargetHpfHz() !== 95) {
    throw new Error(`Expected Tuner mode HPF 95 Hz, got ${testMicTuner._getTargetHpfHz()}`);
}
testMicTuner._processFrame(new Float32Array(4096));
testMicTuner.setTunerMode(false);
if (routedFrames !== 1 || testMicTuner._getTargetHpfHz() !== 180) {
    throw new Error(`PianoMicrophone tunerMode routing/restore failed: routed=${routedFrames}, hpf=${testMicTuner._getTargetHpfHz()}`);
}
const testTunerModal = new UkuleleTunerModal(ukuSynth, testMicTuner);
testTunerModal.setPreset("baritone");
testTunerModal.setA4Hz(442);
if (testTunerModal.getPreset().id !== "baritone" || testTunerModal.engine.a4Hz !== 442) {
    throw new Error("UkuleleTunerModal preset/A4 state update failed");
}
testTunerModal.setPreset("high-g");
testTunerModal.setA4Hz(440);
print(`PASS Ukulele Tuner DSP (5 presets, A4 432/440Hz, flat C4 -100c, weak-h1 Low-G/Baritone, 4/4 lock, ${UKU_TUNER_FIXTURES.length}/${UKU_TUNER_FIXTURES.length} Real WAVs 100%, Mic 95Hz HPF & Modal).`);

// 12. Permanent Hindustani Classical Vocal Full-Stack Regression Suite
// 12a. swaras.js Just Intonation, 12-TET, 22-Shruti, 10 Thaats, 7 Taals & Male/Female Presets
if (
    SWARA_DEFS.length !== 12 ||
    SHRUTI_22.length !== 22 ||
    Object.keys(THAAT_DEFINITIONS).length < 10 ||
    Object.keys(TAAL_DEFINITIONS).length < 7 ||
    VOICE_PRESETS.male.defaultSaMidi !== 49 ||
    VOICE_PRESETS.female.defaultSaMidi !== 56
) {
    throw new Error("swaras.js core Hindustani musicology constants mismatch");
}
const paCents = 1200 * Math.log2(JUST_RATIOS[7]);
const gaCents = 1200 * Math.log2(JUST_RATIOS[4]);
const maCents = 1200 * Math.log2(JUST_RATIOS[5]);
if (Math.abs(paCents - 701.955) > 0.01 || Math.abs(gaCents - 386.314) > 0.01 || Math.abs(maCents - 498.045) > 0.01) {
    throw new Error(`swaras.js 5-limit JI ratios mismatch: Pa=${paCents}, Ga=${gaCents}, Ma=${maCents}`);
}
for (const sa of [49, 56]) {
    for (const tun of ["just", "12tet"]) {
        for (let off = -5; off <= 19; off++) {
            const hz = swaraToFreq(off, sa, tun);
            const info = freqToSwaraInfo(hz, sa, tun);
            if (!info || info.swaraOffset !== off || Math.abs(info.centsOff ?? info.cents ?? 99) > 0.25) {
                throw new Error(`swaras.js round-trip failed for sa=${sa}, tun=${tun}, off=${off}: ${JSON.stringify(info)}`);
            }
        }
    }
}
if (!midiToSwaraLabel(49, 49).includes("S")) {
    throw new Error("midiToSwaraLabel failed for tonic Sa");
}
print("PASS swaras.js (12 Swaras, 5-Limit JI & 12-TET <=0.25c round-trips, 22 Shrutis, 10 Thaats, 7 Taals, Male C#3/Female G#3).");

// 12b. All 9 Vocal Curriculum Levels (36 lessons, 108 parts, 3,513 notes, Male & Female transposition)
if (VOCAL_CURRICULUM.length !== 9 || getVocalCurriculumLevels().length !== 9) {
    throw new Error(`Expected 9 Vocal curriculum levels, got ${VOCAL_CURRICULUM.length}`);
}
let vocLessonsTotal = 0;
let vocPartsTotal = 0;
let vocCurrNotesTotal = 0;
const vocSeenPartIds = new Set();
const vocSeenLessonIds = new Set();
const vocStylesSeen = new Set();
for (let lvNum = 1; lvNum <= 9; lvNum++) {
    const lv = getVocalLevelByNumber(lvNum);
    if (!lv || lv.level !== lvNum || !Array.isArray(lv.lessons) || lv.lessons.length !== 4) {
        throw new Error(`Invalid Vocal Level ${lvNum}`);
    }
    const types = new Set();
    for (const lesson of lv.lessons) {
        vocLessonsTotal++;
        if (
            !lesson.id ||
            vocSeenLessonIds.has(lesson.id) ||
            seenLessonIds.has(lesson.id) ||
            getVocalLessonById(lesson.id)?.id !== lesson.id
        ) {
            throw new Error(`Invalid or colliding Vocal lesson ID: ${lesson.id}`);
        }
        vocSeenLessonIds.add(lesson.id);
        if (!Array.isArray(lesson.parts) || lesson.parts.length !== 3) {
            throw new Error(`Vocal lesson ${lesson.id} must have 3 parts`);
        }
        for (const part of lesson.parts) {
            vocPartsTotal++;
            types.add(part.partType);
            if (
                !part.id ||
                vocSeenPartIds.has(part.id) ||
                seenPartIds.has(part.id) ||
                ukuSeenPartIds.has(part.id) ||
                getVocalPartById(part.id)?.part?.id !== part.id
            ) {
                throw new Error(`Invalid or colliding Vocal part ID: ${part.id}`);
            }
            vocSeenPartIds.add(part.id);
            if (!part.song || part.song.instrument !== "vocal" || !VALID_BACKING_STYLES.has(part.song.backingStyle)) {
                throw new Error(`Invalid Vocal curriculum song metadata on ${part.id}: style=${part.song?.backingStyle}`);
            }
            vocStylesSeen.add(part.song.backingStyle);
            if (getVocalCurriculumSongById(part.song.id)?.part?.id !== part.id) {
                throw new Error(`Unindexed Vocal curriculum song ID: ${part.song.id}`);
            }
            for (const cfg of [{ saMidi: 49, intonation: "just" }, { saMidi: 56, intonation: "12tet" }]) {
                const resolved = getVocalPartSongResolved(part.id, cfg);
                const vRes = verifyVocalSong(resolved);
                if (!vRes.valid) {
                    throw new Error(`Vocal curriculum ${part.id} failed verifyVocalSong(${JSON.stringify(cfg)}): ${JSON.stringify(vRes.errors.slice(0, 3))}`);
                }
            }
            vocCurrNotesTotal += part.song.notes.length;
        }
    }
    if (!types.has("swara") || !types.has("raga") || !types.has("bandish")) {
        throw new Error(`Vocal Level ${lvNum} missing swara/raga/bandish part types: ${JSON.stringify([...types])}`);
    }
}
const allVocFlat = getAllVocalCurriculumParts();
let vocChain = 0;
let vocCur = allVocFlat[0];
while (vocCur) {
    vocChain++;
    vocCur = getNextVocalPart(vocCur.part.id);
}
if (vocChain !== 108 || vocPartsTotal !== 108 || vocLessonsTotal !== 36 || vocCurrNotesTotal !== 3513) {
    throw new Error(`Vocal curriculum summary mismatch: chain=${vocChain}, parts=${vocPartsTotal}, lessons=${vocLessonsTotal}, notes=${vocCurrNotesTotal}`);
}
if (vocStylesSeen.size < 7) {
    throw new Error(`Expected all 7 tanpura_* styles across VOCAL_CURRICULUM, saw ${vocStylesSeen.size}: ${JSON.stringify([...vocStylesSeen])}`);
}
print(`PASS All 9 Vocal Curriculum Levels (${vocLessonsTotal} lessons, ${vocPartsTotal} parts, ${vocCurrNotesTotal} notes, ${vocStylesSeen.size} Tanpura/Taal styles) Male & Female schema verification.`);

// 12c. All 8 Native Hindustani VOCAL_SONGS + VocalArranger on all 8 Piano Repertoire Songs
if (VOCAL_SONGS.length !== 8 || VOCAL_SONG_LIBRARY !== VOCAL_SONGS) {
    throw new Error(`Expected 8 VOCAL_SONGS, got ${VOCAL_SONGS.length}`);
}
let vocSongNotesTotal = 0;
for (const vs of VOCAL_SONGS) {
    if (getVocalSongById(vs.id)?.id !== vs.id || !vs.raga || !vs.thaat || !vs.taal || !VALID_BACKING_STYLES.has(vs.backingStyle)) {
        throw new Error(`Invalid VOCAL_SONGS entry: ${vs.id}`);
    }
    for (const cfg of [{ saMidi: 49, intonation: "just" }, { saMidi: 56, intonation: "12tet" }]) {
        const tSong = transposeVocalSong(vs, cfg.saMidi, { intonation: cfg.intonation });
        const vRes = verifyVocalSong(tSong);
        if (!vRes.valid) {
            throw new Error(`VOCAL_SONGS ${vs.id} failed verifyVocalSong: ${JSON.stringify(vRes.errors.slice(0, 3))}`);
        }
    }
    vocSongNotesTotal += vs.notes.length;
}
let vocArrangedNotesTotal = 0;
for (const s of allEightSongs) {
    for (const cfg of [{ saMidi: 49, intonation: "just" }, { saMidi: 56, intonation: "12tet" }]) {
        const arrSong = VocalArranger.arrangeSongForVocal(s, cfg);
        const vRes = verifyVocalSong(arrSong);
        if (!vRes.valid || arrSong.instrument !== "vocal") {
            throw new Error(`VocalArranger failed on ${s.id} (${JSON.stringify(cfg)}): ${JSON.stringify(vRes.errors.slice(0, 3))}`);
        }
        if (cfg.saMidi === 49) vocArrangedNotesTotal += arrSong.notes.length;
    }
}
print(`PASS All 8 Hindustani VOCAL_SONGS (${vocSongNotesTotal} notes) & VocalArranger on all 8 Piano Songs (${vocArrangedNotesTotal} notes, 0 overlaps, Male/Female movable-Sa).`);

// 12d. VocalPitchDetector & 18-Step Vocal Calibration Curriculum DSP Suite
if (VOCAL_TRAINING_CURRICULUM.length !== 18) {
    throw new Error(`Expected 18 Vocal calibration trainer steps, got ${VOCAL_TRAINING_CURRICULUM.length}`);
}
const vocQuickCount = VOCAL_TRAINING_CURRICULUM.filter((s) => s.quickEssential).length;
if (vocQuickCount !== 8) {
    throw new Error(`Expected 8 Quick Essential Vocal trainer steps, got ${vocQuickCount}`);
}
const femaleTrainerSteps = getVocalTrainingSteps(56, "female", "just");
const femaleSaStep = femaleTrainerSteps.find((s) => s.id === "voc_step_05_swara_sa");
if (!femaleSaStep || femaleSaStep.expectedMidis?.[0] !== 56) {
    throw new Error(`getVocalTrainingSteps(56, 'female') did not transpose Sa step to MIDI 56: ${JSON.stringify(femaleSaStep)}`);
}

const srVoc = 48000;
const vocDet = new VocalPitchDetector({ sampleRate: srVoc, voiceType: "male", tonicSaMidi: 49, tuningSystem: "just" });
// (i) Digital silence -> 0 FP
const vocSil = vocDet.detect(new Float32Array(4096), { nowMs: 100 });
if (!vocSil.silence || vocSil.isVoiced || vocSil.activeNotes.length !== 0) {
    throw new Error(`VocalPitchDetector false positive on digital silence: ${JSON.stringify(vocSil)}`);
}
// (ii) Male weak-h1 formant trap (G2 = 98.0 Hz, h2=1.0, h4=0.70, h1=0.12, h3=0.15) -> 0 octave-up error
vocDet.resetState();
const maleWeakPcm = new Float32Array(Math.floor(srVoc * 0.35));
for (let i = 0; i < maleWeakPcm.length; i++) {
    const t = i / srVoc;
    const f0 = 98.0;
    maleWeakPcm[i] = 0.14 * (
        0.12 * Math.sin(2 * Math.PI * f0 * t) +
        1.00 * Math.sin(2 * Math.PI * 2 * f0 * t) +
        0.15 * Math.sin(2 * Math.PI * 3 * f0 * t) +
        0.70 * Math.sin(2 * Math.PI * 4 * f0 * t) +
        0.08 * Math.sin(2 * Math.PI * 5 * f0 * t) +
        0.25 * Math.sin(2 * Math.PI * 6 * f0 * t)
    );
}
let maleWeakRes = null;
for (let pos = 0; pos + 4096 <= maleWeakPcm.length; pos += 1024) {
    maleWeakRes = vocDet.detect(maleWeakPcm.subarray(pos, pos + 4096), { nowMs: 200 + (pos / srVoc) * 1000 });
}
const maleWeakCents = maleWeakRes?.centerFreq ? Math.abs(1200 * Math.log2(maleWeakRes.centerFreq / 98.0)) : 999;
if (!maleWeakRes || !maleWeakRes.isVoiced || maleWeakCents > 6.0) {
    throw new Error(`VocalPitchDetector Male weak-h1 G2 (98Hz) trap failed: freq=${maleWeakRes?.centerFreq}, cents=${maleWeakCents}`);
}
// (iii) Female soprano pure head-voice trap (F5 = 698.46 Hz, h1=1.0, h2=0.12, h3=0.03) -> 0 sub-octave error
vocDet.setVocalConfig({ voiceType: "female", saMidi: 56, tuningSystem: "just" });
vocDet.resetState();
const fF5 = 440.0 * Math.pow(2, (77 - 69) / 12);
const femPurePcm = new Float32Array(Math.floor(srVoc * 0.35));
for (let i = 0; i < femPurePcm.length; i++) {
    const t = i / srVoc;
    femPurePcm[i] = 0.22 * (
        1.00 * Math.sin(2 * Math.PI * fF5 * t) +
        0.12 * Math.sin(2 * Math.PI * 2 * fF5 * t) +
        0.03 * Math.sin(2 * Math.PI * 3 * fF5 * t)
    );
}
let femPureRes = null;
for (let pos = 0; pos + 4096 <= femPurePcm.length; pos += 1024) {
    femPureRes = vocDet.detect(femPurePcm.subarray(pos, pos + 4096), { nowMs: 600 + (pos / srVoc) * 1000 });
}
const femPureCents = femPureRes?.centerFreq ? Math.abs(1200 * Math.log2(femPureRes.centerFreq / fF5)) : 999;
if (!femPureRes || !femPureRes.isVoiced || femPureCents > 6.0) {
    throw new Error(`VocalPitchDetector Female soprano F5 (698.5Hz) sub-octave trap failed: freq=${femPureRes?.centerFreq}, cents=${femPureCents}`);
}
// (iv) Male vibrato Pa (+-30c @ 5.5 Hz over C#3 Sa = 138.5913 Hz -> Pa = 207.887 Hz)
vocDet.setVocalConfig({ voiceType: "male", saMidi: 49, tuningSystem: "just" });
vocDet.resetState();
const fSaMale = 440.0 * Math.pow(2, (49 - 69) / 12);
const fPaMale = fSaMale * 1.5;
const vibPcm = new Float32Array(Math.floor(srVoc * 0.65));
let vibPhase = 0;
for (let i = 0; i < vibPcm.length; i++) {
    const t = i / srVoc;
    const fInst = fPaMale * Math.pow(2, (30.0 * Math.sin(2 * Math.PI * 5.5 * t)) / 1200.0);
    vibPhase += (2 * Math.PI * fInst) / srVoc;
    vibPcm[i] = 0.18 * (
        0.55 * Math.sin(vibPhase) +
        0.85 * Math.sin(2 * vibPhase) +
        0.45 * Math.sin(3 * vibPhase) +
        0.20 * Math.sin(4 * vibPhase)
    );
}
let vibRes = null;
for (let pos = 0; pos + 4096 <= vibPcm.length; pos += 1024) {
    vibRes = vocDet.detect(vibPcm.subarray(pos, pos + 4096), { nowMs: 1200 + (pos / srVoc) * 1000 });
}
const vibCenterErr = vibRes?.centerFreq ? Math.abs(1200 * Math.log2(vibRes.centerFreq / fPaMale)) : 999;
if (!vibRes || !vibRes.isVoiced || vibRes.swaraSymbol !== "P" || vibCenterErr > 6.0) {
    throw new Error(`VocalPitchDetector Vibrato Pa center-pitch failed: swara=${vibRes?.swaraSymbol}, err=${vibCenterErr}c`);
}
// (v) Unvoiced sibilant / breath rejection (deterministic PRNG high-frequency noise)
vocDet.resetState();
const noisePcm = new Float32Array(4096);
let seed = 1337;
let prevN = 0;
for (let i = 0; i < 4096; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const w = (seed / 0x80000000) - 1.0;
    noisePcm[i] = 0.08 * (w - 0.92 * prevN); // high-pass sibilant /s/
    prevN = w;
}
const sibRes = vocDet.detect(noisePcm, { nowMs: 2500 });
if (sibRes.isVoiced) {
    throw new Error(`VocalPitchDetector failed to reject unvoiced sibilant/breath noise: ${JSON.stringify(sibRes)}`);
}
// (vi) Speaker-mode Tanpura bleed suppression (idle Tanpura -> 0 FP; sung Ga over Tanpura -> Ga)
vocDet.resetState();
vocDet.setTanpuraState({ active: true, saHz: fSaMale, fifthMode: "Pa", suppressionMode: "speaker" });
const synthTanpuraFrame = (len, startSample = 0) => {
    const out = new Float32Array(len);
    const roots = [fSaMale * 0.75, fSaMale, fSaMale * 1.0005, fSaMale * 0.5];
    for (let i = 0; i < len; i++) {
        const t = (startSample + i) / srVoc;
        let s = 0;
        for (const r of roots) {
            for (let h = 1; h <= 6; h++) {
                s += (0.015 / Math.pow(h, 0.8)) * Math.sin(2 * Math.PI * r * h * t);
            }
        }
        out[i] = s;
    }
    return out;
};
for (let k = 0; k < 4; k++) {
    vocDet.learnTanpuraFrame(synthTanpuraFrame(4096, k * 1024));
}
let idleTanFp = 0;
for (let k = 4; k < 8; k++) {
    const r = vocDet.detect(synthTanpuraFrame(4096, k * 1024), { nowMs: 3000 + k * 22, tanpuraActive: true, tanpuraSaHz: fSaMale });
    if (r.isVoiced) idleTanFp++;
}
if (idleTanFp > 0) {
    throw new Error(`VocalPitchDetector produced ${idleTanFp} false positives on idle Tanpura drone bleed`);
}
const fGaMale = fSaMale * (5 / 4);
const sungOverTanPcm = synthTanpuraFrame(Math.floor(srVoc * 0.35), 0);
for (let i = 0; i < sungOverTanPcm.length; i++) {
    const t = i / srVoc;
    sungOverTanPcm[i] += 0.16 * (
        0.65 * Math.sin(2 * Math.PI * fGaMale * t) +
        0.75 * Math.sin(2 * Math.PI * 2 * fGaMale * t) +
        0.35 * Math.sin(2 * Math.PI * 3 * fGaMale * t)
    );
}
let sungTanRes = null;
for (let pos = 0; pos + 4096 <= sungOverTanPcm.length; pos += 1024) {
    sungTanRes = vocDet.detect(sungOverTanPcm.subarray(pos, pos + 4096), { nowMs: 3600 + (pos / srVoc) * 1000, tanpuraActive: true, tanpuraSaHz: fSaMale });
}
if (!sungTanRes || !sungTanRes.isVoiced || sungTanRes.swaraSymbol !== "G") {
    throw new Error(`VocalPitchDetector failed to track sung Ga over Tanpura bleed: swara=${sungTanRes?.swaraSymbol}, voiced=${sungTanRes?.isVoiced}`);
}
print(`PASS VocalPitchDetector DSP (Silence=0 FP, Male weak-h1 G2=${maleWeakCents.toFixed(2)}c, Female F5=${femPureCents.toFixed(2)}c, Vibrato Pa=${vibCenterErr.toFixed(2)}c, Sibilant=0 FP, Tanpura Idle=0 FP + Sung Ga OK, 18 Trainer Steps).`);

// 12e. NoteEvaluator Vocal Flow Hold + Wait Lock + Tanpura/Tabla Toggle Immunity
const vocEvalSong = {
    id: "voc_eval_test",
    instrument: "vocal",
    saMidi: 49,
    tuning: "just",
    bpm: 80,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    backingStyle: "tanpura_teentaal",
    notes: [
        { pitch: 49, swaraOffset: 0, targetFreqHz: fSaMale, time: 0.0, duration: 1.0, lane: "vocal", hand: "right", clef: "treble", swaraCode: "S", swaraColor: "#48A870" },
        { pitch: 56, swaraOffset: 7, targetFreqHz: fPaMale, time: 1.2, duration: 1.0, lane: "vocal", hand: "right", clef: "treble", swaraCode: "P", swaraColor: "#48A870" }
    ]
};
const evVocFlow = new NoteEvaluator({ mode: "flow" });
evVocFlow.loadSong(JSON.parse(JSON.stringify(vocEvalSong)));
// Toggling BOTH Tanpura (left) and Tabla (right) OFF must NEVER disable vocal evaluation!
evVocFlow.setActiveHands({ left: false, right: false });
const hopSec = 1024 / 48000;
for (let t = 0.0; t <= 1.12; t += hopSec) {
    evVocFlow.evaluateVocalFrame({ isVoiced: true, centerFreq: fSaMale, instantFreq: fSaMale, rawMidi: 49, swaraSymbol: "S" }, t, hopSec);
}
// Unvoiced breath frames between notes must cause 0 wrong notes
for (let t = 1.13; t < 1.20; t += hopSec) {
    evVocFlow.evaluateVocalFrame({ isVoiced: false, unpitched: true, silence: false }, t, hopSec);
}
for (let t = 1.20; t <= 2.35; t += hopSec) {
    evVocFlow.evaluateVocalFrame({ isVoiced: true, centerFreq: fPaMale, instantFreq: fPaMale, rawMidi: 56, swaraSymbol: "P" }, t, hopSec);
}
if (evVocFlow.noteStats.perfect !== 2 || evVocFlow.noteStats.wrong !== 0 || evVocFlow.noteStats.missed !== 0) {
    throw new Error(`Vocal Flow evaluation / Tanpura+Tabla toggle immunity failed: ${JSON.stringify(evVocFlow.noteStats)}`);
}

const evVocWait = new NoteEvaluator({ mode: "wait" });
evVocWait.loadSong(JSON.parse(JSON.stringify(vocEvalSong)));
evVocWait.setActiveHands({ left: false, right: false });
evVocWait.shouldWaitAtTime(0.0);
// 2-frame pass-through must NOT prematurely complete sustained swara
let waitRes = null;
for (let k = 0; k < 2; k++) {
    waitRes = evVocWait.evaluateVocalFrame({ isVoiced: true, centerFreq: fSaMale, instantFreq: fSaMale, rawMidi: 49 }, 0.0, hopSec);
}
if (!waitRes || waitRes.chordCompleted || !(waitRes.waitLockProgress > 0 && waitRes.waitLockProgress < 1)) {
    throw new Error(`Vocal Wait prematurely unlocked on 2-frame pass-through: ${JSON.stringify(waitRes)}`);
}
// Holding steady pitch >= 180ms completes Wait target cleanly
for (let k = 0; k < 10 && !waitRes.chordCompleted; k++) {
    waitRes = evVocWait.evaluateVocalFrame({ isVoiced: true, centerFreq: fSaMale, instantFreq: fSaMale, rawMidi: 49 }, 0.0, hopSec);
}
if (!waitRes.chordCompleted || evVocWait.noteStats.perfect !== 1) {
    throw new Error(`Vocal Wait steady pitch-lock did not complete after >=180ms: ${JSON.stringify(waitRes)}, stats=${JSON.stringify(evVocWait.noteStats)}`);
}
print("PASS NoteEvaluator Vocal Continuous Flow Hold, Wait >=180ms Pitch-Lock, 0 Breath Spam & Tanpura/Tabla Toggle Immunity.");

// 12f. VocalPitchRenderer, VocalSwaraBoard & GameEngine 3-Way Swap + Vocal Headphone Split
if (VocalCanvasRenderer !== VocalPitchRenderer || VOCAL_BOARD_OFFSETS.length !== 25) {
    throw new Error("VocalPitchRenderer alias or 25-pad VOCAL_BOARD_OFFSETS mismatch");
}
const vocRenderer = new VocalPitchRenderer(mockCanvas);
vocRenderer.setVocalConfig({ voiceType: "male", saMidi: 49, tuning: "just", raga: "Yaman", thaat: "Kalyan", taal: "Teentaal", ragaSwaras: [0, 2, 4, 6, 7, 9, 11] });
vocRenderer.pushLivePitch({ isVoiced: true, f0Hz: fSaMale, rawMidi: 49, swara: "Sa", cents: 0 }, 0.15);
vocRenderer.setTunerState({ active: true, isVoiced: true, f0Hz: fSaMale, rawMidi: 49, swara: "Sa", swaraSymbol: "S", centsOff: 1, ornament: "steady" });
vocRenderer.addHitFeedback("MISSED", "#64748B", true, { kind: "missed", pitch: 49 });
if (vocRenderer.hitTexts.length !== 0 || vocRenderer.particles.length !== 0) {
    throw new Error("VocalPitchRenderer spawned popups/particles on MISSED note");
}
const vocYamanSong = getVocalSongById("voc_song_yaman_eri_aali");
const vocBall = vocRenderer.computeBallPosition(vocYamanSong.notes, 0.25, { playheadX: 312, laneTop: 64, laneBottom: 300, minOffset: -5, maxOffset: 19 });
if (!vocBall || !Number.isFinite(vocBall.y)) {
    throw new Error("VocalPitchRenderer.computeBallPosition failed");
}
vocRenderer.render({
    currentTime: 0.25,
    startTime: -2.0,
    leadInBeats: 4,
    firstNoteTime: 0.0,
    isPlaying: true,
    currentBpm: 96,
    song: vocYamanSong,
    score: 500,
    streak: 5,
    multiplier: 2,
    isWaiting: false,
    waitTargetNote: null,
    waitTargetChord: [],
    waitLockProgress: 0,
    activeHands: { left: true, right: true }
});

const vocBoard = new VocalSwaraBoard(makeMockEl(), { voiceType: "male", saMidi: 49 });
vocBoard.setVocalConfig({ voiceType: "female", saMidi: 56, tuning: "just", raga: "Yaman" });
vocBoard.pressKey(56, "#48A870", "playing");
if (!vocBoard.activeKeys.has(56)) {
    throw new Error("VocalSwaraBoard.pressKey(56) did not track active female tonic Sa");
}
vocBoard.setTunerState({ active: true, isVoiced: true, f0Hz: 207.65, midi: 56, rawMidi: 56, swara: "Sa", centsOff: 0 });
vocBoard.clearAll();
if (vocBoard.activeKeys.size !== 0) {
    throw new Error("VocalSwaraBoard.clearAll() did not clear active keys");
}

// GameEngine 3-way Piano -> Ukulele -> Vocal -> Piano swap + Vocal Headphone Split
const vocSynth = new VocalSynthesizer(testSynth);
testGame.setInstrumentContext({ instrument: "ukulele", renderer: ukuRenderer, keyboard: null, synth: ukuSynth });
testGame.setInstrumentContext({ instrument: "vocal", renderer: vocRenderer, keyboard: vocBoard, synth: vocSynth });
testGame.setVocalConfig({ voiceType: "male", saMidi: 49, tuning: "just" });
testGame.setMode("flow");
testGame.loadSong(JSON.parse(JSON.stringify(vocYamanSong)));
testGame.seek(0.0);
testGame.setReferenceAudio(false);
testGame.setBackingAudio(true);
const vocGuideBeforeOff = vocSynth.playNoteCount;
const vocBackingBeforeOff = testGame.backingTrack.stats.totalScheduledNodes;
testGame.play();
testGame.step(0.20);
testGame.step(0.45);
if (vocSynth.playNoteCount !== vocGuideBeforeOff) {
    throw new Error(`Vocal Play-Along OFF failed to mute VocalSynthesizer guide notes (delta=${vocSynth.playNoteCount - vocGuideBeforeOff})`);
}
if (testGame.backingTrack.stats.totalScheduledNodes <= vocBackingBeforeOff) {
    throw new Error("BackingTrackEngine (Tanpura+Tabla) stopped when Vocal Play-Along was OFF");
}
testGame.setReferenceAudio(true);
const vocGuideBeforeOn = vocSynth.playNoteCount;
testGame.step(0.75);
if (vocSynth.playNoteCount <= vocGuideBeforeOn) {
    throw new Error("Vocal Play-Along ON did not trigger VocalSynthesizer guide notes");
}
testGame.setVocalLayer("tabla", false);
if (testGame.getVocalLayers().tabla !== false || testGame.getVocalLayers().tanpura !== true) {
    throw new Error(`GameEngine.setVocalLayer('tabla', false) mismatch: ${JSON.stringify(testGame.getVocalLayers())}`);
}
testGame.setVocalLayer("tabla", true);
testGame.pause();
if (testGame.backingTrack.getActiveVoiceCount() !== 0) {
    throw new Error("Vocal pause() left active Tanpura/Tabla voices in BackingTrackEngine");
}
testGame.setInstrumentContext({ instrument: "piano", renderer, keyboard: null, synth: testSynth });
print("PASS VocalPitchRenderer, VocalSwaraBoard (25 pads), GameEngine 3-Way Swap & Vocal Headphone Split (Tanpura+Tabla vs Guide Voice).");

// 12g. 3-Way ProgressManager Isolation (Piano vs Ukulele vs Vocal) & PracticeSessionRecorder "vocal"
const pmVoc = new ProgressManager({
    storage: mockStorage,
    storageKey: VOCAL_STORAGE_KEY,
    curriculum: VOCAL_CURRICULUM,
    ranks: VOCAL_RANKS,
    achievements: VOCAL_ACHIEVEMENT_DEFINITIONS,
    instrument: "vocal"
});
pmVoc.recordPartCompletion("voc_l1_1_p1", { accuracy: 96, score: 2100, mode: "flow", playedAt: "2026-11-12T15:00:00Z" });
pmVoc.recordPartCompletion("voc_l1_1_p2", { accuracy: 95, score: 2200, mode: "flow", playedAt: "2026-11-12T15:05:00Z" });
pmVoc.recordPartCompletion("voc_l1_1_p3", { accuracy: 97, score: 2600, mode: "flow", playedAt: "2026-11-12T15:10:00Z" });
pmVoc.recordSongCompletion("wise_men_say", { accuracy: 97, score: 11000, mode: "flow", playedAt: "2026-11-12T15:15:00Z" });
const pmVocReload = new ProgressManager({
    storage: mockStorage,
    storageKey: VOCAL_STORAGE_KEY,
    curriculum: VOCAL_CURRICULUM,
    ranks: VOCAL_RANKS,
    achievements: VOCAL_ACHIEVEMENT_DEFINITIONS,
    instrument: "vocal"
});
const pmPianoCheck3 = new ProgressManager({ storage: mockStorage, curriculum: PIANO_CURRICULUM });
const pmUkuCheck3 = new ProgressManager({
    storage: mockStorage,
    storageKey: "yousician_ukulele_progress_v1",
    curriculum: UKULELE_CURRICULUM,
    ranks: UKULELE_RANKS,
    achievements: UKULELE_ACHIEVEMENT_DEFINITIONS,
    instrument: "ukulele"
});
if (
    VOCAL_RANKS.length !== 6 ||
    VOCAL_ACHIEVEMENT_DEFINITIONS.length !== 8 ||
    !pmVocReload.isLessonCompleted("voc_l1_lesson_1") ||
    pmPianoCheck3.isPartCompleted("voc_l1_1_p1") ||
    pmUkuCheck3.isPartCompleted("voc_l1_1_p1") ||
    pmPianoCheck3.getSongProgress("wise_men_say").bestAccuracy !== 94 ||
    pmUkuCheck3.getSongProgress("wise_men_say").bestAccuracy !== 91 ||
    pmVocReload.getSongProgress("wise_men_say").bestAccuracy !== 97
) {
    throw new Error("3-way ProgressManager isolation (Piano vs Ukulele vs Vocal) failed");
}

const sRecVoc = new PracticeSessionRecorder();
sRecVoc.beginSession({
    instrument: "vocal",
    sessionType: "lesson_part",
    sessionId: "voc_l2_4_p3",
    pieceTitle: "Yaman Evening Geet",
    bpm: 82,
    vocalConfig: { voiceType: "female", saMidi: 56, tuning: "just", raga: "Yaman", taal: "Teentaal" }
});
sRecVoc.startOrResume(-2.0, { mode: "flow" });
sRecVoc.pushAudioFrame(
    new Float32Array(4096).fill(0.12),
    {
        sampleRate: 48000,
        hopSize: 1024,
        usingWorklet: true,
        rms: 0.12,
        result: {
            rms: 0.12,
            f0Hz: 207.65,
            swara: "Sa",
            swaraSymbol: "S",
            centsFromTarget: 0.5,
            voicingProb: 0.96,
            onsetNotes: [{ midi: 56, noteName: "G#3", confidence: 96, cents: 0.5, swara: "Sa", swaraName: "Sa" }]
        }
    },
    { currentTime: 0.02, isWaiting: false }
);
sRecVoc.pause(0.08);
const vocBuilt = sRecVoc.buildPayload({ accuracy: 96, perfectCount: 1, goodCount: 0, missedCount: 0, wrongCount: 0, totalActiveNotes: 1 });
if (
    !vocBuilt ||
    vocBuilt.telemetry.instrument !== "vocal" ||
    vocBuilt.telemetry.playback?.vocalConfig?.saMidi !== 56 ||
    vocBuilt.telemetry.playback?.vocalConfig?.raga !== "Yaman" ||
    vocBuilt.telemetry.detectorOnsets?.length !== 1 ||
    vocBuilt.wavBuffer.byteLength !== 44 + 4096 * 2
) {
    throw new Error(`PracticeSessionRecorder vocal WAV/telemetry payload mismatch: ${JSON.stringify(vocBuilt?.telemetry)}`);
}
print("PASS 3-Way ProgressManager Isolation (Piano/Ukulele/Vocal) & PracticeSessionRecorder 'vocal' WAV/Telemetry verification.");
EOF
run_js_module "$TMP_DIR/regression_suite.mjs"

echo "=== [4/6] Checking Local HTTP Server & Concurrent ES-Module Fetch (if running on :8080) ==="
python3 - << 'PYEOF'
from concurrent.futures import ThreadPoolExecutor
import urllib.request

routes = [
    "/",
    "/style.css",
    "/api/dataset/summary",
    "/api/dataset/ukulele/summary",
    "/api/dataset/vocal/summary",
    "/api/sessions/recordings",
    "/api/songs",
    "/js/app.js",
    "/js/audio/session_recorder.js",
    "/js/curriculum/index.js",
    "/js/curriculum/levels_1_to_4.js",
    "/js/curriculum/levels_5_to_9.js",
    "/js/audio/backing_track.js",
    "/js/audio/synth.js",
    "/js/audio/ukulele_synth.js",
    "/js/audio/ukulele_detector.js",
    "/js/audio/ukulele_profile.js",
    "/js/ukulele/chords.js",
    "/js/ukulele/arranger.js",
    "/js/ukulele/curriculum.js",
    "/js/ukulele/renderer.js",
    "/js/ukulele/fretboard.js",
    "/js/ukulele/tuner_dsp.js",
    "/js/ukulele/tuner.js",
    "/js/trainer/ukulele_curriculum.js",
    "/js/audio/vocal_synth.js",
    "/js/audio/vocal_detector.js",
    "/js/audio/vocal_profile.js",
    "/js/vocal/swaras.js",
    "/js/vocal/arranger.js",
    "/js/vocal/curriculum.js",
    "/js/vocal/songs.js",
    "/js/vocal/renderer.js",
    "/js/vocal/swara_board.js",
    "/js/trainer/vocal_curriculum.js",
    "/js/engine/game.js",
    "/js/gamification/progress.js",
]

def fetch_route(route):
    url = f"http://127.0.0.1:8080{route}"
    with urllib.request.urlopen(url, timeout=3.0) as r:
        body = r.read()
        if r.status != 200 or len(body) == 0:
            raise RuntimeError(f"Unexpected HTTP {r.status} (len={len(body)}) on {url}")
    return route

try:
    # Probe root first to see if server is up
    fetch_route("/")
    with ThreadPoolExecutor(max_workers=12) as pool:
        list(pool.map(fetch_route, routes))
    print(f"HTTP 200 OK across all {len(routes)} concurrent endpoints on http://127.0.0.1:8080")
except urllib.error.URLError as e:
    print(f"Note: server.py is not currently running on :8080 ({e}). Start with: python3 server.py 8080")
PYEOF

echo "=== [5/6] Auditing Browser <-> Android Parity (API Routes, Assets/MIME, JS Bridge, DSP/MIDI & Tests) ==="
python3 - "$APP_DIR" << 'PYEOF'
import re
import sys
from pathlib import Path

app_dir = Path(sys.argv[1])
android_dir = app_dir / "android"
kt_main_dir = android_dir / "app" / "src" / "main" / "java" / "com" / "ojussinghal" / "learnmusic"
kt_test_dir = android_dir / "app" / "src" / "test" / "java" / "com" / "ojussinghal" / "learnmusic"

errors = []

# 1. Required Android architecture & unit test files
required_android_files = [
    android_dir / "app" / "build.gradle.kts",
    android_dir / "app" / "src" / "main" / "AndroidManifest.xml",
    kt_main_dir / "MainActivity.kt",
    kt_main_dir / "LocalAppServer.kt",
    kt_main_dir / "AppDataStore.kt",
    kt_main_dir / "AcousticCalibrator.kt",
    kt_main_dir / "MidiFileParser.kt",
    kt_main_dir / "AndroidMidiBridge.kt",
    kt_main_dir / "AndroidJsBridge.kt",
    kt_test_dir / "LocalAppServerTest.kt",
    kt_test_dir / "AcousticCalibratorTest.kt",
    kt_test_dir / "MidiFileParserTest.kt",
]
for req in required_android_files:
    if not req.exists():
        errors.append(f"Missing required Android parity file: {req.relative_to(app_dir)}")

if errors:
    for err in errors:
        print("ANDROID PARITY ERROR:", err)
    sys.exit(1)

server_py = (app_dir / "server.py").read_text(encoding="utf-8")
gradle_kts = (android_dir / "app" / "build.gradle.kts").read_text(encoding="utf-8")
local_srv_kt = (kt_main_dir / "LocalAppServer.kt").read_text(encoding="utf-8")
js_bridge_kt = (kt_main_dir / "AndroidJsBridge.kt").read_text(encoding="utf-8")
main_act_kt = (kt_main_dir / "MainActivity.kt").read_text(encoding="utf-8")
cal_kt = (kt_main_dir / "AcousticCalibrator.kt").read_text(encoding="utf-8")
midi_kt = (kt_main_dir / "MidiFileParser.kt").read_text(encoding="utf-8")
py_piano_cal = (app_dir / "scripts" / "calibrate_and_benchmark.py").read_text(encoding="utf-8")
py_uku_cal = (app_dir / "scripts" / "calibrate_ukulele.py").read_text(encoding="utf-8")
py_voc_cal = (app_dir / "scripts" / "calibrate_vocal.py").read_text(encoding="utf-8")
local_srv_test_kt = (kt_test_dir / "LocalAppServerTest.kt").read_text(encoding="utf-8")
cal_test_kt = (kt_test_dir / "AcousticCalibratorTest.kt").read_text(encoding="utf-8")
css_text = (app_dir / "style.css").read_text(encoding="utf-8")
kb_js = (app_dir / "js" / "engine" / "keyboard.js").read_text(encoding="utf-8")
fret_js = (app_dir / "js" / "ukulele" / "fretboard.js").read_text(encoding="utf-8")
swara_board_js = (app_dir / "js" / "vocal" / "swara_board.js").read_text(encoding="utf-8")
all_js_text = "\n".join(p.read_text(encoding="utf-8") for p in sorted((app_dir / "js").rglob("*.js")))

# 2. Bidirectional 1:1 GET & POST /api/* route parity (server.py <-> LocalAppServer.kt)
try:
    srv_get_block = server_py.split("def do_GET(self):")[1].split("def do_POST(self):")[0]
    srv_post_block = server_py.split("def do_POST(self):")[1].split("def run_server():")[0]
    kt_get_block = local_srv_kt.split("private fun handleGet(")[1].split("private fun handlePost(")[0]
    kt_post_block = local_srv_kt.split("private fun handlePost(")[1].split("private fun serveFileWithRange(")[0]
except IndexError as exc:
    raise RuntimeError(f"Could not parse GET/POST handlers for API parity audit: {exc}")

api_re = re.compile(r'["\'](/api/[a-zA-Z0-9_/-]+)["\']')
srv_get_apis = set(api_re.findall(srv_get_block))
kt_get_apis = set(api_re.findall(kt_get_block))
srv_post_apis = set(api_re.findall(srv_post_block))
kt_post_apis = set(api_re.findall(kt_post_block))

if len(srv_get_apis) < 12:
    errors.append(f"Expected at least 12 GET /api routes in server.py (Piano+Ukulele+Vocal+Sessions+Songs), found {len(srv_get_apis)}")
if len(srv_post_apis) < 13:
    errors.append(f"Expected at least 13 POST /api routes in server.py (Piano+Ukulele+Vocal+Sessions+Songs+MIDI), found {len(srv_post_apis)}")
if srv_get_apis - kt_get_apis:
    errors.append(f"GET /api routes in server.py missing in LocalAppServer.kt: {sorted(srv_get_apis - kt_get_apis)}")
if kt_get_apis - srv_get_apis:
    errors.append(f"GET /api routes in LocalAppServer.kt missing in server.py: {sorted(kt_get_apis - srv_get_apis)}")
if srv_post_apis - kt_post_apis:
    errors.append(f"POST /api routes in server.py missing in LocalAppServer.kt: {sorted(srv_post_apis - kt_post_apis)}")
if kt_post_apis - srv_post_apis:
    errors.append(f"POST /api routes in LocalAppServer.kt missing in server.py: {sorted(kt_post_apis - srv_post_apis)}")

for media_route in ("/audio_dataset/samples/", "/audio_dataset/ukulele/samples/", "/audio_dataset/vocal/samples/", "/session_recordings/"):
    if media_route not in kt_get_block:
        errors.append(f"Missing Range-capable media route '{media_route}' in LocalAppServer.kt")
if kt_get_block.find("/audio_dataset/vocal/samples/") > kt_get_block.find("/audio_dataset/samples/"):
    errors.append("LocalAppServer.kt must match /audio_dataset/vocal/samples/ BEFORE /audio_dataset/samples/")

# 3. syncWebAssets packaging & MIME coverage parity
for required_asset in ('include("index.html")', 'include("style.css")', 'into("js")', 'into("assets")', 'into("songs_data")', 'into("samples")', 'into("audio_dataset")', 'include("vocal/calibrated_profile.json")', 'dependsOn(syncWebAssets)'):
    if required_asset not in gradle_kts:
        errors.append(f"Missing '{required_asset}' in android/app/build.gradle.kts syncWebAssets")

kt_mimes = set(re.findall(r'endsWith\("(\.[a-z0-9]+)"\)', local_srv_kt))
asset_exts = set()
for asset_dir_name in ("js", "assets", "songs_data", "samples"):
    dpath = app_dir / asset_dir_name
    if dpath.exists():
        for fpath in dpath.rglob("*"):
            if fpath.is_file() and fpath.name != ".DS_Store" and fpath.suffix:
                asset_exts.add(fpath.suffix.lower())
uncovered_exts = sorted(asset_exts - kt_mimes)
if uncovered_exts:
    errors.append(f"Web asset extensions missing from LocalAppServer.kt guessMimeType: {uncovered_exts}")

# 4. Bidirectional JS <-> Android Native Bridge contract
js_bridge_calls = set(re.findall(r'LearnMusicAndroid\.([a-zA-Z0-9_]+)\s*\(', all_js_text))
kt_bridge_methods = set(re.findall(r'@JavascriptInterface\s+fun\s+([a-zA-Z0-9_]+)\s*\(', js_bridge_kt))
missing_kt_methods = sorted(js_bridge_calls - kt_bridge_methods)
if missing_kt_methods:
    errors.append(f"JS calls window.LearnMusicAndroid methods missing in AndroidJsBridge.kt: {missing_kt_methods}")
if '"vocal"' not in js_bridge_kt:
    errors.append("AndroidJsBridge.kt downloadDatasetZip missing 'vocal' instrument routing")
for main_voc_tok in ("/api/dataset/vocal/zip", "vocal_acoustic_dataset.zip"):
    if main_voc_tok not in main_act_kt:
        errors.append(f"MainActivity.kt missing vocal ZIP handling token '{main_voc_tok}'")

kt_js_hooks = set(re.findall(r'window\.(__learnMusic[a-zA-Z0-9_]+)', main_act_kt))
js_defined_hooks = set(re.findall(r'window\.(__learnMusic[a-zA-Z0-9_]+)\s*=', all_js_text))
missing_js_hooks = sorted(kt_js_hooks - js_defined_hooks)
if missing_js_hooks:
    errors.append(f"MainActivity.kt invokes JS window hooks missing in js/**: {missing_js_hooks}")

for midi_cb in ("onNoteOn", "onNoteOff", "onDevicesChanged"):
    if midi_cb not in main_act_kt or midi_cb not in all_js_text:
        errors.append(f"Android MIDI bridge callback '{midi_cb}' out of sync between MainActivity.kt and js/audio/midi.js")

# 5. Calibration & MIDI Parser constant/schema parity (Python <-> Kotlin)
for const_name, py_src, token in [
    ("FFT window 4096", py_piano_cal, "4096"),
    ("FFT size 8192", py_piano_cal, "8192"),
    ("FFT hop 1024", py_piano_cal, "1024"),
    ("Ukulele strumWindowMs 122", py_uku_cal, "122"),
    ("Ukulele pluckFlatnessGate 0.44", py_uku_cal, "0.44"),
    ("Ukulele windowEdgeRatioGate 0.70", py_uku_cal, "0.70"),
    ("Ukulele stringProfiles", py_uku_cal, "stringProfiles"),
    ("Ukulele step 29 E-f3 G4", py_uku_cal, "uku_step_29_e_fret3_g4"),
    ("Ukulele step 30 G-f2 A4", py_uku_cal, "uku_step_30_g_fret2_a4"),
    ("Ukulele step 31 C-f4 E4", py_uku_cal, "uku_step_31_c_fret4_e4"),
    ("Vocal calibrateVocal", py_voc_cal, "calibrateVocal"),
    ("Vocal voiceProfile", py_voc_cal, "voiceProfile"),
    ("Vocal recommendedTonicMidi", py_voc_cal, "recommendedTonicMidi"),
    ("Vocal recommendedSaMidi", py_voc_cal, "recommendedSaMidi"),
    ("Vocal swaraOffsetsCents", py_voc_cal, "swaraOffsetsCents"),
    ("Vocal cmndfThreshold", py_voc_cal, "cmndfThreshold"),
    ("Vocal voicingProbGate", py_voc_cal, "voicingProbGate"),
    ("Vocal zcrSibilantGate", py_voc_cal, "zcrSibilantGate"),
    ("Vocal sfmBreathGate", py_voc_cal, "sfmBreathGate"),
    ("Vocal tanpuraPresenceExcessDb", py_voc_cal, "tanpuraPresenceExcessDb"),
    ("Vocal Male/Female split 52.5", py_voc_cal, "52.5"),
    ("Vocal silence floor 0.0055", py_voc_cal, "0.0055"),
    ("Vocal sub-window 2048", py_voc_cal, "2048"),
    ("Vocal bandpass upper 3800", py_voc_cal, "3800"),
]:
    if (token in py_src) != (token in cal_kt):
        errors.append(f"Calibration parity mismatch on '{const_name}' ({token}) between Python and AcousticCalibrator.kt")

for midi_const in ("fun clamp61(", "36", "96"):
    if midi_const not in midi_kt:
        errors.append(f"Missing 61-key MIDI clamp invariant '{midi_const}' in MidiFileParser.kt")

# 6. Multi-touch, mobile/safe-area responsive parity & Android vocal unit tests
if 'addEventListener("pointerdown"' not in kb_js:
    errors.append("Missing multi-touch pointerdown handler in js/engine/keyboard.js")
if 'addEventListener("pointerdown"' not in fret_js:
    errors.append("Missing multi-touch pointerdown handler in js/ukulele/fretboard.js")
if 'addEventListener("pointerdown"' not in swara_board_js:
    errors.append("Missing multi-touch pointerdown handler in js/vocal/swara_board.js")
for css_rule in ("env(safe-area-inset-", "touch-action:", "@media (max-width: 900px)", "@media (max-height: 520px) and (orientation: landscape)"):
    if css_rule not in css_text:
        errors.append(f"Missing Android/mobile responsive CSS rule '{css_rule}' in style.css")
if "enforcesVocalDatasetAndSessionRecordingLifecycleAndIsolation" not in local_srv_test_kt:
    errors.append("Missing Vocal dataset/session isolation unit test in LocalAppServerTest.kt")
for cal_test_fn in ("calibratesMaleAndFemaleVocalProfilesFromSyntheticWavs", "vocalCalibrationFailsCleanlyWithZeroWavs"):
    if cal_test_fn not in cal_test_kt:
        errors.append(f"Missing Vocal calibration unit test '{cal_test_fn}' in AcousticCalibratorTest.kt")

if errors:
    for err in errors:
        print("ANDROID PARITY ERROR:", err)
    sys.exit(1)

print(
    f"PASS Browser <-> Android parity: {len(srv_get_apis)} GET + {len(srv_post_apis)} POST /api routes matched 1:1, "
    f"syncWebAssets + {len(asset_exts)} asset MIME exts covered, {len(js_bridge_calls)} JS->Android + {len(kt_js_hooks)} Android->JS hooks matched, "
    f"calibration/MIDI constants & multi-touch/responsive rules verified."
)
PYEOF

if java -version >/dev/null 2>&1 && [[ -x "$APP_DIR/android/gradlew" ]] && ([[ -n "${ANDROID_HOME:-}" ]] || [[ -n "${ANDROID_SDK_ROOT:-}" ]] || [[ -f "$APP_DIR/android/local.properties" ]] || [[ -d "$HOME/Library/Android/sdk" ]]); then
    if [[ "$WITH_APK" -eq 1 ]]; then
        echo "Running Android Gradle unit tests + debug APK build..."
        (cd "$APP_DIR/android" && ./gradlew testDebugUnitTest assembleDebug --no-daemon)
    else
        echo "Running Android Gradle unit tests (pass --with-apk to also run assembleDebug)..."
        (cd "$APP_DIR/android" && ./gradlew testDebugUnitTest --no-daemon)
    fi
else
    echo "Note: JDK 17 / Android SDK not detected on this host — static Browser <-> Android parity checks passed; run '(cd android && ./gradlew testDebugUnitTest assembleDebug)' on an Android-SDK host to execute Kotlin tests & build the APK."
fi

echo "=== [6/6] Verifying README.md, Global Skill & Repo agent-skills/ Mirror Synchronization ==="
python3 - "$APP_DIR" "$SKILL_DIR" "$REPO_SKILL_DIR" << 'PYEOF'
import os
import sys
from pathlib import Path

app_dir = Path(sys.argv[1])
skill_dir = Path(sys.argv[2])
repo_skill_dir = Path(sys.argv[3])

code_files = [
    app_dir / "index.html",
    app_dir / "style.css",
    app_dir / "server.py",
    app_dir / "android" / "app" / "build.gradle.kts",
    app_dir / "android" / "app" / "src" / "main" / "AndroidManifest.xml",
    *app_dir.glob("docs/*.md"),
    *app_dir.glob("js/**/*.js"),
    *app_dir.glob("scripts/*.py"),
    *app_dir.glob("android/app/src/main/java/**/*.kt"),
    *app_dir.glob("android/app/src/test/java/**/*.kt"),
]
code_files = [p for p in code_files if p.exists()]
newest_code = max(code_files, key=lambda p: p.stat().st_mtime)
newest_code_mtime = newest_code.stat().st_mtime

readme_path = app_dir / "README.md"
readme_mtime = readme_path.stat().st_mtime if readme_path.exists() else 0.0

has_global_skill = skill_dir.exists()
active_skill_dir = skill_dir if has_global_skill else repo_skill_dir
skill_docs = [active_skill_dir / "SKILL.md", *active_skill_dir.glob("references/*.md")]
skill_docs = [p for p in skill_docs if p.exists()]
newest_skill_mtime = max((p.stat().st_mtime for p in skill_docs), default=0.0)

errors = []
# Allow a 2-second filesystem granularity tolerance when updated in the same batch
if newest_code_mtime - readme_mtime > 2.0:
    errors.append(
        f"README.md is older than modified source file '{newest_code.relative_to(app_dir)}'. "
        f"Update README.md to reflect your changes."
    )
if newest_code_mtime - newest_skill_mtime > 2.0:
    errors.append(
        f"Skill docs ({active_skill_dir}) are older than "
        f"modified source file '{newest_code.relative_to(app_dir)}'. "
        f"Update SKILL.md and/or references/*.md to reflect your changes."
    )

# Verify byte-for-byte mirror between ~/.gemini/config/skills/learn-music and repo agent-skills/learn-music
IGNORED_NAMES = {".DS_Store", "__pycache__"}

def collect_tree(root: Path):
    out = {}
    if not root.exists():
        return out
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root)
        if any(part in IGNORED_NAMES for part in rel.parts):
            continue
        if p.is_file():
            out[str(rel)] = p
    return out

if not repo_skill_dir.exists():
    errors.append(f"Missing repo skill mirror directory: {repo_skill_dir}.")
else:
    for stray in sorted(repo_skill_dir.rglob("*")):
        if stray.name in IGNORED_NAMES:
            errors.append(f"Stray artifact inside repo skill mirror: {stray.relative_to(app_dir)}")

    repo_files = collect_tree(repo_skill_dir)
    if has_global_skill:
        global_files = collect_tree(skill_dir)
        global_keys = set(global_files.keys())
        repo_keys = set(repo_files.keys())

        missing_in_repo = sorted(global_keys - repo_keys)
        extra_in_repo = sorted(repo_keys - global_keys)
        if missing_in_repo:
            errors.append(f"Files missing in {repo_skill_dir}: {missing_in_repo}")
        if extra_in_repo:
            errors.append(f"Extra/out-of-sync files in {repo_skill_dir}: {extra_in_repo}")

        for rel in sorted(global_keys & repo_keys):
            if global_files[rel].read_bytes() != repo_files[rel].read_bytes():
                errors.append(
                    f"Skill mirror byte mismatch on '{rel}' between {skill_dir} and {repo_skill_dir}. "
                    f"Sync with: rsync -a --delete --exclude='.DS_Store' --exclude='__pycache__' {skill_dir}/ {repo_skill_dir}/"
                )

    repo_verify = repo_skill_dir / "scripts" / "verify_piano_app.sh"
    if repo_verify.exists() and not os.access(repo_verify, os.X_OK):
        errors.append(f"Repo mirror verification script is not executable (+x): {repo_verify}")

if errors:
    for err in errors:
        print("DOC SYNC ERROR:", err)
    sys.exit(1)

if has_global_skill:
    print(
        f"PASS: README.md, global skill (~/.gemini/config/skills/learn-music/), "
        f"and repo mirror (agent-skills/learn-music/, {len(repo_files)} files byte-identical) are in sync."
    )
else:
    print(
        f"PASS: README.md and repo skill (agent-skills/learn-music/, {len(repo_files)} files) are in sync "
        f"(global ~/.gemini/config/skills/learn-music not present in this environment)."
    )
PYEOF

echo "=== ALL LEARN MUSIC VERIFICATION CHECKS PASSED (6/6) ==="
