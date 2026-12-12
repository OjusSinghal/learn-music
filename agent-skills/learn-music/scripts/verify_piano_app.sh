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
        local out_log="$TMP_DIR/jsc_out.log"
        local rc=0
        "$JSC" -m "$script_path" >"$out_log" 2>&1 || rc=$?
        cat "$out_log"
        if [[ "$rc" -ne 0 ]] || grep -q "^Exception:" "$out_log"; then
            return 1
        fi
        return 0
    elif command -v node >/dev/null 2>&1; then
        node --experimental-default-type=module -e "globalThis.print = (...a) => console.log(...a); await import('file://' + process.argv[1]);" "$script_path"
    else
        echo "Error: Neither JavaScriptCore (jsc) nor node is available to validate ES modules." >&2
        exit 1
    fi
}

echo "=== [1/6] Compiling Python files & Auditing Static Aesthetic / DOM / Docs Invariants ==="
python3 -m py_compile "$APP_DIR/server.py" "$APP_DIR/scripts/calibrate_and_benchmark.py" "$APP_DIR/scripts/calibrate_ukulele.py" "$APP_DIR/scripts/calibrate_guitar.py" "$APP_DIR/scripts/calibrate_vocal.py" "$APP_DIR/scripts/analyze_session.py" "$APP_DIR/tools/import_byo_song.py"
for sh in "$APP_DIR/scripts/macos/launch.sh" "$APP_DIR/scripts/macos/build_app.sh"; do
  [ -x "$sh" ] || { echo "FAIL: $sh missing or not executable" >&2; exit 1; }
  bash -n "$sh"
done
[ -f "$APP_DIR/scripts/macos/AppIcon.png" ] || { echo "FAIL: scripts/macos/AppIcon.png missing" >&2; exit 1; }
grep -q "UKULELE_PLAYER_VIEW_STRINGS.forEach" "$APP_DIR/js/trainer/trainer.js" || { echo "FAIL: Ukulele trainer diagram must render player's view (G top = chin side)" >&2; exit 1; }
grep -q "closest to your chin (top row of the diagram)" "$APP_DIR/js/trainer/ukulele_curriculum.js" || { echo "FAIL: Ukulele step 2 G4 instruction must reference the top (chin-side) row" >&2; exit 1; }
grep -q "renderMiniGuitarDiagram" "$APP_DIR/js/trainer/trainer.js" || { echo "FAIL: Guitar trainer diagram helper renderMiniGuitarDiagram missing in js/trainer/trainer.js" >&2; exit 1; }
grep -q "GUITAR_PLAYER_VIEW_STRINGS" "$APP_DIR/js/trainer/trainer.js" || { echo "FAIL: Guitar trainer diagram must render player's view (Low E2 top = chin side)" >&2; exit 1; }
grep -q "top row / chin side" "$APP_DIR/js/trainer/guitar_curriculum.js" || { echo "FAIL: Guitar step 2 E2 instruction must reference the top (chin-side) row" >&2; exit 1; }

python3 - "$APP_DIR" "$SKILL_DIR" << 'PYEOF'
import json
import re
import sys
from pathlib import Path

app_dir = Path(sys.argv[1])
skill_dir = Path(sys.argv[2])

# 0. Permanent 0-legacy-brand global regression check across repo + global skill (filenames AND contents)
forbidden_brand = "yousi" + "cian"
TEXT_EXTS = {
    ".html", ".css", ".js", ".mjs", ".json", ".py", ".sh", ".kt", ".kts",
    ".xml", ".md", ".txt", ".properties", ".gradle", ".plist", ".yaml", ".yml",
}
SKIP_PARTS = {".git", "build", ".gradle", ".DS_Store", "__pycache__", "node_modules"}
brand_violations = []
scan_roots = [app_dir]
if skill_dir.exists():
    scan_roots.append(skill_dir)
for root in scan_roots:
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root)
        if any(part in SKIP_PARTS for part in rel.parts):
            continue
        if forbidden_brand in p.name.lower():
            brand_violations.append(f"FILENAME: {root.name}/{rel}")
        if p.is_file() and p.suffix.lower() in TEXT_EXTS:
            txt = p.read_text(encoding="utf-8", errors="ignore")
            if forbidden_brand in txt.lower():
                brand_violations.append(f"CONTENT: {root.name}/{rel}")
if brand_violations:
    raise RuntimeError(f"Forbidden legacy brand substring found in {len(brand_violations)} path(s): {brand_violations[:10]}")

# 1. Verify Nested Documentation Tree (docs/**), Skill Tree & Zero-Broken-Relative-Links Invariant
required_docs = [
    ("README.md", 3000),
    ("docs/README.md", 1000),
    ("docs/architecture/README.md", 600),
    ("docs/architecture/vocal/README.md", 2000),
    ("docs/instruments/README.md", 500),
    ("docs/pedagogy/README.md", 2500),
    ("docs/pedagogy/roadmap/README.md", 4000),
    ("docs/pedagogy/piano/syllabus-l1-l9.md", 4000),
    ("docs/pedagogy/piano/fingering-research.md", 4000),
    ("docs/pedagogy/ukulele/curriculum-and-arranger.md", 4000),
    ("docs/pedagogy/guitar/README.md", 1000),
    ("docs/pedagogy/vocal/README.md", 2500),
    ("docs/dsp/README.md", 3000),
    ("docs/dsp/piano/calibration-benchmark.md", 4000),
    ("docs/dsp/ukulele/README.md", 600),
    ("docs/dsp/guitar/README.md", 1000),
    ("docs/dsp/vocal/README.md", 2000),
    ("docs/android/README.md", 800),
    ("docs/android/parity-and-qa.md", 3000),
]
for doc_rel, min_bytes in required_docs:
    doc_p = app_dir / doc_rel
    if not doc_p.exists() or len(doc_p.read_text(encoding="utf-8")) < min_bytes:
        raise RuntimeError(f"Missing or incomplete nested doc: {doc_rel} (min {min_bytes} chars)")

piano_syl_text = (app_dir / "docs" / "pedagogy" / "piano" / "syllabus-l1-l9.md").read_text(encoding="utf-8")
if "LEVEL 1" not in piano_syl_text.upper() or "LEVEL 9" not in piano_syl_text.upper():
    raise RuntimeError("docs/pedagogy/piano/syllabus-l1-l9.md is incomplete or missing Level 1-9 syllabus")

# 1a. Validate zero broken relative markdown links, zero file:// URLs, zero >25KB monoliths & reachability across repo + skill
from collections import deque
MD_LINK_RE = re.compile(r'!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)')
def _audit_md_tree(tree_root: Path, entry_rel: str, label: str):
    md_files = [
        p for p in sorted(tree_root.rglob("*.md"))
        if not any(part in SKIP_PARTS for part in p.relative_to(tree_root).parts)
    ]
    adj = {p.resolve(): set() for p in md_files}
    md_errs = []
    for p in md_files:
        rel_s = str(p.relative_to(tree_root))
        raw = p.read_text(encoding="utf-8")
        if len(raw.encode("utf-8")) > 25600:
            md_errs.append(f"Oversized markdown monolith (>25KB) in {label}: {rel_s} ({len(raw.encode('utf-8'))} B)")
        stripped_code = re.sub(r'```.*?```', '', raw, flags=re.DOTALL)
        for m in MD_LINK_RE.finditer(stripped_code):
            url = m.group(2).strip()
            if url.startswith(("http://", "https://", "mailto:", "#")):
                continue
            if url.startswith("file://"):
                md_errs.append(f"Hardcoded file:// URL in {label}/{rel_s}: {url}")
                continue
            path_part = url.split("#", 1)[0].split("?", 1)[0]
            if not path_part:
                continue
            tgt = (p.parent / path_part).resolve()
            if not tgt.exists():
                md_errs.append(f"Broken relative markdown link in {label}/{rel_s}: {url}")
            else:
                if tgt.is_dir() and (tgt / "README.md").exists():
                    tgt = (tgt / "README.md").resolve()
                if tgt in adj:
                    adj[p.resolve()].add(tgt)
    entry_p = (tree_root / entry_rel).resolve()
    seen = {entry_p} if entry_p in adj else set()
    q = deque(seen)
    while q:
        cur = q.popleft()
        for nxt in adj.get(cur, ()):
            if nxt not in seen:
                seen.add(nxt)
                q.append(nxt)
    orphans = sorted(str(p.relative_to(tree_root)) for p in md_files if p.resolve() not in seen)
    if orphans:
        md_errs.append(f"Unreachable orphan .md files in {label}: {orphans[:5]}")
    if md_errs:
        raise RuntimeError(f"Markdown structure/link check failed ({len(md_errs)}): {md_errs[:5]}")

_audit_md_tree(app_dir, "README.md", "repo")
if skill_dir.exists():
    _audit_md_tree(skill_dir, "SKILL.md", "global-skill")

# 1b. Verify L1-L3 Real-Song stems (34 l1_l2 <= 12 MiB + 16 l3_l4 <= 6 MiB), chord_theory.js, TimingDriftMonitor, stereo MIT SF3 SoundFont, AcousticGuideSampler, Feedback archive & store docs, vendored licenses & ATTRIBUTIONS.md
for req_asset in (
    "ATTRIBUTIONS.md",
    "learning_feedback/README.md",
    "feedback_data/README.md",
    "feedback_data/round_1_ukulele_l1_l2_2026-12-09.json",
    "tools/import_byo_song.py",
    "js/curriculum/chord_theory.js",
    "js/curriculum/real_songs_l1_l2.js",
    "js/curriculum/real_songs_l3.js",
    "js/audio/timing_drift_monitor.js",
    "js/engine/tempo_assist_monitor.js",
    "js/gamification/feedback.js",
    "js/vendor/LICENSES.md",
    "js/vendor/signalsmith_stretch/SignalsmithStretch.mjs",
    "js/audio/acoustic_guide_sampler.js",
    "assets/soundfonts/studio_band.sf3",
    "assets/soundfonts/manifest.json",
):
    p_req = app_dir / req_asset
    if not p_req.exists() or p_req.stat().st_size == 0:
        raise RuntimeError(f"Missing or empty required asset: {req_asset}")

r1_archive = json.loads((app_dir / "feedback_data" / "round_1_ukulele_l1_l2_2026-12-09.json").read_text(encoding="utf-8"))
if r1_archive.get("round") != 1 or not isinstance(r1_archive.get("entries"), list) or len(r1_archive["entries"]) != 20:
    raise RuntimeError(f"Invalid Round 1 feedback archive: round={r1_archive.get('round')}, entries={len(r1_archive.get('entries') or [])}")

expected_l1_l2_stems = [
    "aloha_oe_uku_band.m4a",
    "aloha_oe_vocal.m4a",
    "amazing_grace_uku_gtr_band.m4a",
    "amazing_grace_vocal.m4a",
    "auld_lang_syne_band.m4a",
    "brahms_lullaby_gtr_band.m4a",
    "down_in_the_valley_gtr_band.m4a",
    "down_in_the_valley_vocal.m4a",
    "drunken_sailor_gtr_band.m4a",
    "drunken_sailor_vocal.m4a",
    "frere_jacques_pno_band.m4a",
    "frere_jacques_vocal.m4a",
    "la_bamba_pno_band.m4a",
    "la_bamba_vocal.m4a",
    "mary_little_lamb_band.m4a",
    "mary_little_lamb_vocal.m4a",
    "michael_row_boat_band.m4a",
    "michael_row_boat_vocal.m4a",
    "ode_to_joy_band.m4a",
    "oh_susanna_uku_band.m4a",
    "oh_susanna_vocal.m4a",
    "rain_rain_go_away_uku_band.m4a",
    "rain_rain_go_away_vocal.m4a",
    "row_your_boat_band.m4a",
    "row_your_boat_vocal.m4a",
    "sakura_sakura_uku_band.m4a",
    "twinkle_star_pno_band.m4a",
    "twinkle_star_vocal.m4a",
    "wade_in_the_water_am_band.m4a",
    "wade_in_the_water_am_vocal.m4a",
    "wade_in_the_water_em_band.m4a",
    "wade_in_the_water_em_vocal.m4a",
    "when_the_saints_gtr_band.m4a",
    "when_the_saints_vocal.m4a",
]
l1_l2_dir = app_dir / "audio_backing" / "l1_l2"
actual_l1_l2_stems = sorted(p.name for p in l1_l2_dir.glob("*.m4a")) if l1_l2_dir.exists() else []
if actual_l1_l2_stems != expected_l1_l2_stems:
    raise RuntimeError(f"audio_backing/l1_l2 stem mismatch: expected {len(expected_l1_l2_stems)} stems, got {len(actual_l1_l2_stems)}: {actual_l1_l2_stems}")
l1_l2_total_bytes = sum((l1_l2_dir / fname).stat().st_size for fname in expected_l1_l2_stems)
if l1_l2_total_bytes == 0 or l1_l2_total_bytes > 12 * 1024 * 1024:
    raise RuntimeError(f"audio_backing/l1_l2 total size out of budget (<= 12 MiB): {l1_l2_total_bytes} bytes")
for fname in expected_l1_l2_stems:
    if (l1_l2_dir / fname).stat().st_size == 0:
        raise RuntimeError(f"Empty L1-L2 backing stem: audio_backing/l1_l2/{fname}")

expected_l3_l4_stems = [
    "brahms_lullaby_pno_band.m4a",
    "canon_in_c_band.m4a",
    "frere_jacques_gtr_am_band.m4a",
    "frere_jacques_uku_gtr_band.m4a",
    "la_bamba_uku_gtr_band.m4a",
    "red_river_valley_gtr_band.m4a",
    "red_river_valley_vocal.m4a",
    "scarborough_fair_am_band.m4a",
    "scarborough_fair_am_vocal.m4a",
    "scarborough_fair_em_gtr_band.m4a",
    "sloop_john_b_uku_band.m4a",
    "sloop_john_b_vocal.m4a",
    "tom_dooley_gtr_band.m4a",
    "tom_dooley_vocal.m4a",
    "wayfaring_stranger_band.m4a",
    "wayfaring_stranger_vocal.m4a",
]
l3_l4_dir = app_dir / "audio_backing" / "l3_l4"
actual_l3_l4_stems = sorted(p.name for p in l3_l4_dir.glob("*.m4a")) if l3_l4_dir.exists() else []
if actual_l3_l4_stems != expected_l3_l4_stems:
    raise RuntimeError(f"audio_backing/l3_l4 stem mismatch: expected {len(expected_l3_l4_stems)} stems, got {len(actual_l3_l4_stems)}: {actual_l3_l4_stems}")
l3_l4_total_bytes = sum((l3_l4_dir / fname).stat().st_size for fname in expected_l3_l4_stems)
if l3_l4_total_bytes == 0 or l3_l4_total_bytes > 6 * 1024 * 1024:
    raise RuntimeError(f"audio_backing/l3_l4 total size out of budget (<= 6 MiB): {l3_l4_total_bytes} bytes")
for fname in expected_l3_l4_stems:
    if (l3_l4_dir / fname).stat().st_size == 0:
        raise RuntimeError(f"Empty L3-L4 backing stem: audio_backing/l3_l4/{fname}")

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
if len(app_ids) < 300:
    raise RuntimeError(f"Expected at least 300 getElementById bindings in js/app.js, found {len(app_ids)}")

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
for global_id in ("btnBrandHome", "navBtnHome", "navBtnLearn", "navBtnSongs", "navBtnStudio", "instrumentSwitcher", "btnInstrumentPiano", "btnInstrumentUkulele", "btnInstrumentGuitar", "btnInstrumentVocal", "headerGamificationPill"):
    if "app-header" not in layout_parser.id_ancestors.get(global_id, (set(), set()))[1]:
        raise RuntimeError(f"Expected #{global_id} inside global .app-header")

for kb_host_id in (
    "pianoKeyboard",
    "ukuleleFretboard",
    "guitarFretboard",
    "vocalSwaraBoard",
    "fretboardLabHeader",
    "fretboardLabTitle",
    "fretboardLabTuningBadge",
    "fretboardLabChordChips",
    "btnFretboardLabStrum",
    "btnCloseFretboardLab",
):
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
    "studioDemoPartSwitcher",
    "btnStudioChordGuide",
    "studioStrumPatternPill",
    "studioStrumPatternName",
    "studioStrumPatternNotation",
    "studioSongSelectWrap",
    "studioVocalSaPill",
    "studioVocalSaPillText",
    "studioMidiBadge",
    "btnMicToggle",
    "tunerDisplay",
    "btnOpenStudioSettings",
    "studioSettingsWarnDot",
    "studioSettingsSyncBadge",
):
    anc_ids, anc_cls = layout_parser.id_ancestors.get(studio_bar_id, (set(), set()))
    if "app-header" in anc_cls:
        raise RuntimeError(f"Studio element #{studio_bar_id} must NOT sit inside global .app-header")
    if "viewStudio" not in anc_ids or "studio-toolbar" not in anc_cls:
        raise RuntimeError(f"Expected #{studio_bar_id} inside #viewStudio > .studio-toolbar")

# Secondary Studio tools (esp. Data Trainer) must NOT clutter live .studio-toolbar or .app-header
for excluded_toolbar_id in (
    "btnOpenTrainer",
    "btnOpenImport",
    "btnStudioFreeMode",
    "vocalControlWrap",
    "btnOpenUkuleleTuner",
    "btnOpenGuitarTuner",
    "micSensSlider",
    "studioRightHints",
    "fingerLegendPill",
    "vocalLegendPill",
):
    anc_ids_ex, anc_cls_ex = layout_parser.id_ancestors.get(excluded_toolbar_id, (set(), set()))
    if "app-header" in anc_cls_ex or "studio-toolbar" in anc_cls_ex:
        raise RuntimeError(f"Secondary Studio tool #{excluded_toolbar_id} must NOT sit inside .app-header or .studio-toolbar")

# Pause-on-open #studioSettingsModal must sit strictly outside .app-header and .studio-toolbar
if "studioSettingsModal" not in html_ids:
    raise RuntimeError("Missing required #studioSettingsModal in index.html")
settings_root_anc_ids, settings_root_anc_cls = layout_parser.id_ancestors.get("studioSettingsModal", (set(), set()))
if "app-header" in settings_root_anc_cls or "studio-toolbar" in settings_root_anc_cls:
    raise RuntimeError("#studioSettingsModal must NOT sit inside .app-header or .studio-toolbar")

for settings_child_id in (
    "studioSettingsTitle",
    "studioSettingsPausedPill",
    "btnCloseStudioSettings",
    "btnStudioSettingsDone",
    "studioSettingsFooterHint",
    "settingsVocalStemRow",
    "btnSettingsVocalToggle",
    "btnOpenTrainer",
    "btnOpenAudioSync",
    "btnOpenFeedback",
    "btnOpenFretboardLab",
    "btnOpenUkuleleTuner",
    "btnOpenGuitarTuner",
    "btnOpenImport",
    "btnStudioFreeMode",
    "vocalControlWrap",
    "btnVoiceMale",
    "btnVoiceFemale",
    "vocalSaSelect",
    "btnVocalTuningToggle",
    "micSensSlider",
    "backingVolumeSlider",
    "volumeSlider",
    "btnBackingToggle",
    "btnMetronome",
    "studioRightHints",
    "fingerLegendPill",
    "fingerChip0",
    "vocalLegendPill",
):
    if settings_child_id not in html_ids:
        raise RuntimeError(f"Missing required Studio Settings element #{settings_child_id} in index.html")
    anc_ids_s, anc_cls_s = layout_parser.id_ancestors.get(settings_child_id, (set(), set()))
    if "studioSettingsModal" not in anc_ids_s or "app-header" in anc_cls_s or "studio-toolbar" in anc_cls_s:
        raise RuntimeError(f"Expected #{settings_child_id} inside #studioSettingsModal and outside .app-header/.studio-toolbar")

for popover_id in (
    "chordHelpPopover",
    "chordHelpSymbol",
    "chordHelpStrumPill",
    "chordHelpDiagramWrap",
    "chordHelpFingerSteps",
    "btnAuditionChordStrum",
    "btnCloseChordHelp",
    "fingerLegendPopover",
    "fingerLegendTitle",
    "fingerLegendSubtitle",
    "btnCloseFingerLegend",
    "fingerLegendList",
    "fingerLegendFooterNote",
):
    if popover_id not in html_ids:
        raise RuntimeError(f"Missing required Popover element #{popover_id} in index.html")
    anc_ids, anc_cls = layout_parser.id_ancestors.get(popover_id, (set(), set()))
    if "app-header" in anc_cls or "studio-toolbar" in anc_cls:
        raise RuntimeError(f"Popover element #{popover_id} must NOT sit inside .app-header or .studio-toolbar")

# (b) 2-Row footer.control-dock (.dock-scrubber-row + .dock-main-row)
for dock_row_cls in ("dock-scrubber-row", "dock-main-row"):
    entries = layout_parser.class_ancestors.get(dock_row_cls, [])
    if not entries or not all("viewStudio" in a_ids and "control-dock" in a_cls for a_ids, a_cls in entries):
        raise RuntimeError(f"Expected .{dock_row_cls} inside #viewStudio footer.control-dock")

for scrub_id in ("timeCurrent", "timelineSlider", "timeTotal"):
    if "dock-scrubber-row" not in layout_parser.id_ancestors.get(scrub_id, (set(), set()))[1]:
        raise RuntimeError(f"Expected #{scrub_id} inside .dock-scrubber-row")

for main_dock_id in (
    "btnPlayPause",
    "btnRestart",
    "btnModeFlow",
    "btnModeWait",
    "handSwitchGroup",
    "btnHandLeft",
    "btnHandRight",
    "btnTempoDown",
    "tempoReadout",
    "btnTempoUp",
    "tempoSlider",
    "btnPlayAlongToggle",
):
    anc_ids_dock, anc_cls_dock = layout_parser.id_ancestors.get(main_dock_id, (set(), set()))
    if "dock-main-row" not in anc_cls_dock or "app-header" in anc_cls_dock or "studio-toolbar" in anc_cls_dock:
        raise RuntimeError(f"Expected #{main_dock_id} inside .dock-main-row and outside .app-header/.studio-toolbar")
if not re.search(r'<span\s+class="play-along-label">\s*Play-Along\s*</span>', html_text):
    raise RuntimeError("Expected #btnPlayAlongToggle visible label to be 'Play-Along' inside .play-along-label")

for sync_modal_id in (
    "audioSyncModal",
    "audioSyncOutputBadge",
    "audioSyncMicSelect",
    "audioSyncScoWarning",
    "btnSyncPresetSpeakers",
    "btnSyncPresetBluetooth",
    "btnSyncPresetCalibrated",
    "btnAudioSyncMeasure",
    "btnAudioSyncTapPad",
    "btnAudioSyncTestBeat",
    "audioSyncPreviewCanvas",
    "audioSyncAvSlider",
    "audioSyncRtSlider",
):
    if sync_modal_id not in html_ids:
        raise RuntimeError(f"Missing required Audio Sync Modal element #{sync_modal_id} in index.html")
    anc_ids, anc_cls = layout_parser.id_ancestors.get(sync_modal_id, (set(), set()))
    if "app-header" in anc_cls or "studio-toolbar" in anc_cls:
        raise RuntimeError(f"Audio Sync element #{sync_modal_id} must NOT sit inside .app-header or .studio-toolbar")

for feedback_ui_id in (
    "resultsFeedbackCard",
    "resultsFeedbackStatus",
    "resultsFeedbackStars",
    "resultsFeedbackTags",
    "resultsFeedbackComment",
    "btnSaveResultsFeedback",
    "sessionFeedbackModal",
    "sessionFeedbackTitle",
    "btnCloseSessionFeedback",
    "feedbackModalContext",
    "modalFeedbackStars",
    "modalFeedbackTags",
    "modalFeedbackComment",
    "modalFeedbackStatus",
    "btnSaveModalFeedback",
    "feedbackRecentSummary",
    "btnExportFeedbackJson",
    "feedbackRecentList",
):
    if feedback_ui_id not in html_ids:
        raise RuntimeError(f"Missing required Session Feedback element #{feedback_ui_id} in index.html")
    anc_ids, anc_cls = layout_parser.id_ancestors.get(feedback_ui_id, (set(), set()))
    if "app-header" in anc_cls or "studio-toolbar" in anc_cls:
        raise RuntimeError(f"Session Feedback element #{feedback_ui_id} must NOT sit inside .app-header or .studio-toolbar")
if "completionModal" not in layout_parser.id_ancestors.get("resultsFeedbackCard", (set(), set()))[0]:
    raise RuntimeError("Expected #resultsFeedbackCard inside #completionModal")
if "learnDemosSection" in html_ids or "learnDemosGrid" in html_ids:
    raise RuntimeError("Retired #learnDemosSection / #learnDemosGrid must not remain in index.html")

for stage_overlay_id in (
    "stageCanvas",
    "studioLyricsBar",
    "studioSpeakerSafePill",
    "btnStudioVocalToggle",
    "timingDriftToast",
    "timingDriftTitle",
    "timingDriftOffsetBadge",
    "timingDriftDetail",
    "btnTimingDriftSync",
    "btnTimingDriftDismiss",
    "tempoAssistToast",
    "tempoAssistTitle",
    "tempoAssistBpmBadge",
    "tempoAssistDetail",
    "btnTempoAssistDecrease",
    "btnTempoAssistKeep",
    "btnTempoAssistSuppress",
):
    anc_ids, anc_cls = layout_parser.id_ancestors.get(stage_overlay_id, (set(), set()))
    if "viewStudio" not in anc_ids or "main-stage" not in anc_cls or "app-header" in anc_cls or "studio-toolbar" in anc_cls:
        raise RuntimeError(f"Expected #{stage_overlay_id} inside #viewStudio .main-stage and outside .app-header/.studio-toolbar")

for chord_unlock_id in (
    "chordUnlockModal",
    "chordUnlockTitle",
    "chordUnlockSymbol",
    "chordUnlockDisplayName",
    "chordUnlockLevelBadge",
    "chordUnlockDifficultyBadge",
    "chordUnlockDiagramWrap",
    "chordUnlockDiagramHint",
    "btnChordUnlockHear",
    "chordUnlockHearLabel",
    "chordUnlockFingerSteps",
    "chordUnlockAnchorTip",
    "chordUnlockTheoryHeadline",
    "chordUnlockFormulaStrip",
    "chordUnlockNotesRow",
    "chordUnlockTheoryBody",
    "chordUnlockFooterNote",
    "btnChordUnlockContinue",
    "btnCloseChordUnlock",
):
    if chord_unlock_id not in html_ids:
        raise RuntimeError(f"Missing required Chord Unlock Modal element #{chord_unlock_id} in index.html")
    anc_ids, anc_cls = layout_parser.id_ancestors.get(chord_unlock_id, (set(), set()))
    if "app-header" in anc_cls or "studio-toolbar" in anc_cls:
        raise RuntimeError(f"Chord Unlock Modal element #{chord_unlock_id} must NOT sit inside .app-header or .studio-toolbar")

# (c) Key CSS & JS layout invariants
for required_css in (
    ".studio-toolbar",
    ".dock-scrubber-row",
    ".dock-main-row",
    "repeat(9, minmax(0, 1fr))",
    'body[data-instrument="guitar"]',
    ".guitar-fretboard-host",
    ".gtr-fretboard",
    ".gtr-trainer-diagram",
    ".gtr-tuner-",
    'body[data-instrument="vocal"]',
    ".vocal-control-wrap",
    ".vocal-swara-board-host",
    ".uku-tuner-card",
    ".uku-headstock-stage",
    "--feedback-perfect:",
    "--feedback-good:",
    "--feedback-timing:",
    "--feedback-missed:",
    ".hit-perfect",
    ".hit-good",
    ".hit-early",
    ".hit-late",
    ".hit-missed",
    ".studio-strum-pattern-pill",
    ".chord-help-popover",
    ".finger-legend-popover",
    ".finger-chip.chip-open",
    ".strum-brick-hover",
    ".meta-strum-pill",
    ".meta-arpeggio-pill",
    ".btn-audio-sync",
    ".audio-sync-card",
    ".audio-sync-sco-warning",
    ".btn-feedback-dock",
    ".results-feedback-card",
    ".feedback-star-btn",
    ".lesson-rating-pill",
    ".studio-demo-part-switcher",
    ".is-four-parts",
    "#stageCanvas",
    ".level-tab-btn.coming-soon",
    ".coming-soon-roadmap-card",
    ".chord-unlock-card",
    ".studio-lyrics-bar",
    ".studio-speaker-safe-pill",
    ".timing-drift-toast",
    "--stage-bottom-bar-h",
    ".btn-studio-settings",
    ".tempo-assist-toast",
    ".is-fretboard-lab",
    ".has-speaker-pill",
):
    if required_css not in css_text:
        raise RuntimeError(f"Missing required layout rule '{required_css}' in style.css")

for required_js in ("updateStudioCurriculumBar", "updateStudioStrumPatternIndicator", "bindChordHelpEvents", "closeChordHelpPopover", "bindChordUnlockEvents", "openChordUnlockModal", "closeChordUnlockModal", "_renderPianoChordSvg", "bindFingerLegendEvents", "openFingerLegendPopover", "closeFingerLegendPopover", "_handleStudioResize", "clearToasts", "openUkuleleTuner", "openGuitarTuner", "openActiveInstrumentTuner", "openAudioSyncModal", "handleAudioRouteChange", "bindSessionFeedbackEvents", "openSessionFeedbackModal", "closeSessionFeedbackModal", "showTimingDriftToast", "hideTimingDriftToast", "dismissTimingDriftToast", "openStudioSettingsModal", "closeStudioSettingsModal", "openFretboardLab", "closeFretboardLab", "showTempoAssistToast", "hideTempoAssistToast", "dismissTempoAssistToast"):
    if required_js not in app_js_text:
        raise RuntimeError(f"Missing required UI lifecycle method '{required_js}' in js/app.js")

# (c2) Ukulele Stage 1b/4/5/6 octave/re-attack/soft-voice/monotonic-decay DSP JS <-> Python parity & session_recorder earlyLateCount parity
uku_det_js = (app_dir / "js" / "audio" / "ukulele_detector.js").read_text(encoding="utf-8")
uku_cal_py = (app_dir / "scripts" / "calibrate_ukulele.py").read_text(encoding="utf-8")
sess_rec_js = (app_dir / "js" / "audio" / "session_recorder.js").read_text(encoding="utf-8")
for js_tok, py_tok in (
    ("highHasRealH1", "high_has_real_h1"),
    ("lowOddProvesParent", "low_odd_proves_parent"),
    ("octH4Rescued", "oct_h4_rescued"),
    ("fifthBlocksH4", "fifth_blocks_h4"),
    ("expectedChordSoftVoice", "expected_chord_soft_voice"),
    ("prev2KeyEnergy", "prev2_key_energy"),
    ("strumActiveSeen", "strum_active_seen"),
    ("recentRmsAttack", "recent_rms_attack"),
    ("strumPeakWinRms", "strum_peak_win_rms"),
    ("lowRecentlyTriggered", "low_recently_triggered"),
    ("prev2WinRms", "prev2_win_rms"),
    ("lastRmsAttackMs", "last_rms_attack_ms"),
):
    if js_tok not in uku_det_js:
        raise RuntimeError(f"Missing Ukulele Stage 1b/5/6 DSP guard '{js_tok}' in js/audio/ukulele_detector.js")
    if py_tok not in uku_cal_py:
        raise RuntimeError(f"Missing Ukulele Stage 1b/5/6 DSP guard mirror '{py_tok}' in scripts/calibrate_ukulele.py")
if "earlyLateCount" not in sess_rec_js or "earlyLateCount * 0.55" not in sess_rec_js:
    raise RuntimeError("Missing earlyLateCount * 0.55 accuracyBreakdown parity in js/audio/session_recorder.js")

# (d) Threaded HTTP server concurrency invariants in server.py
server_py_text = (app_dir / "server.py").read_text(encoding="utf-8")
for required_srv in ("ThreadingTCPServer", "request_queue_size = 128", "daemon_threads = True"):
    if required_srv not in server_py_text:
        raise RuntimeError(f"Missing multi-socket concurrency setting '{required_srv}' in server.py")

print(
    f"Python syntax, ThreadingTCPServer(q=128), nested docs & zero-broken-links, 50 L1-L3 stems, zero-harsh-red/zero-alert invariants ({len(scan_files)} files), "
    f"DOM IDs ({len(app_ids)}/{len(app_ids)} matched), and .app-header/.studio-toolbar/#studioSettingsModal/#tempoAssistToast/#timingDriftToast/2-row dock layout OK."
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
    str(app_dir / "js" / "curriculum" / "chord_theory.js"),
    str(app_dir / "js" / "curriculum" / "real_songs_l1_l2.js"),
    str(app_dir / "js" / "curriculum" / "real_songs_l3.js"),
    str(app_dir / "js" / "curriculum" / "demo_songs.js"),
    str(app_dir / "js" / "gamification" / "feedback.js"),
    str(app_dir / "js" / "audio" / "backing_track.js"),
    str(app_dir / "js" / "audio" / "acoustic_guide_sampler.js"),
    str(app_dir / "js" / "audio" / "sampled_band_engine.js"),
    str(app_dir / "js" / "audio" / "stem_track_player.js"),
    str(app_dir / "js" / "audio" / "timing_drift_monitor.js"),
    str(app_dir / "js" / "engine" / "tempo_assist_monitor.js"),
    str(app_dir / "js" / "vendor" / "spessasynth" / "spessasynth_lib.js"),
    str(app_dir / "js" / "vendor" / "spessasynth" / "spessasynth_core.js"),
    str(app_dir / "js" / "vendor" / "spessasynth" / "spessasynth_processor.min.js"),
    str(app_dir / "js" / "vendor" / "spessasynth" / "stb_vorbis.js"),
    str(app_dir / "js" / "vendor" / "spessasynth" / "fflate.js"),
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
    str(app_dir / "js" / "audio" / "latency_calibrator.js"),
    str(app_dir / "js" / "audio" / "latency_modal.js"),
    str(app_dir / "js" / "trainer" / "ukulele_curriculum.js"),
    str(app_dir / "js" / "guitar" / "chords.js"),
    str(app_dir / "js" / "guitar" / "arranger.js"),
    str(app_dir / "js" / "guitar" / "curriculum.js"),
    str(app_dir / "js" / "guitar" / "renderer.js"),
    str(app_dir / "js" / "guitar" / "fretboard.js"),
    str(app_dir / "js" / "guitar" / "tuner_dsp.js"),
    str(app_dir / "js" / "guitar" / "tuner.js"),
    str(app_dir / "js" / "audio" / "guitar_profile.js"),
    str(app_dir / "js" / "audio" / "guitar_detector.js"),
    str(app_dir / "js" / "audio" / "guitar_synth.js"),
    str(app_dir / "js" / "trainer" / "guitar_curriculum.js"),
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
if len(js_files) < 77:
    raise RuntimeError(f"Expected at least 77 ES modules under js/, found {len(js_files)}")
signalsmith_mjs = app_dir / "js" / "vendor" / "signalsmith_stretch" / "SignalsmithStretch.mjs"
if not signalsmith_mjs.exists():
    raise RuntimeError(f"Missing required vendored worklet: {signalsmith_mjs}")

out_json.write_text(
    "export const ALL_JS_MODULES = " + json.dumps(js_files) + ";\n"
    + "export const EXTRA_MJS_MODULES = " + json.dumps([str(signalsmith_mjs)]) + ";\n",
    encoding="utf-8",
)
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

import { ALL_JS_MODULES, EXTRA_MJS_MODULES } from "./module_list.mjs";

for (const m of [...ALL_JS_MODULES, ...EXTRA_MJS_MODULES]) {
    await import(m.startsWith("file://") ? m : "file://" + m);
}

const appModPath = ALL_JS_MODULES.find((p) => p.endsWith("/js/app.js"));
const { PianoApp } = await import(appModPath.startsWith("file://") ? appModPath : "file://" + appModPath);
const mockApp = {
    activeCurriculumPartId: "l3_4_p4",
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
    !mockApp.dom.studioContextLabel.textContent.startsWith("Lv 3 · Lesson 4 · Part 4/4") ||
    mockApp.dom.btnStudioNextPart.disabled !== true
) {
    throw new Error(`Curriculum Studio sub-bar mutual exclusion failed: ${JSON.stringify(mockApp.dom)}`);
}
mockApp.activeCurriculumPartId = "l2_4_p4";
PianoApp.prototype.updateStudioCurriculumBar.call(mockApp);
if (mockApp.dom.btnStudioNextPart.disabled !== false) {
    throw new Error("Piano l2_4_p4 must advance to l3_1_p1 (btnStudioNextPart.disabled !== false)");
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

// Verify Ukulele, Guitar & Vocal curriculum sub-bar mutual exclusion + #vocalControlWrap / tuner button visibility
const mockMultiApp = {
    activeInstrument: "ukulele",
    activeCurriculumPartId: "uku_l3_4_p4",
    _resolvePartEntry: PianoApp.prototype._resolvePartEntry,
    dom: {
        studioCurriculumBar: { style: {} },
        studioSongSelectWrap: { style: {} },
        btnOpenImport: { style: {} },
        vocalControlWrap: { style: {} },
        btnOpenUkuleleTuner: { style: {} },
        btnOpenGuitarTuner: { style: {} },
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
    mockMultiApp.dom.btnOpenGuitarTuner.style.display !== "none" ||
    !mockMultiApp.dom.studioContextLabel.textContent.startsWith("Lv 3 · Lesson 4 · Part 4/4") ||
    mockMultiApp.dom.btnStudioNextPart.disabled !== true
) {
    throw new Error(`Ukulele Studio sub-bar mutual exclusion failed: ${JSON.stringify(mockMultiApp.dom)}`);
}

mockMultiApp.activeInstrument = "guitar";
mockMultiApp.activeCurriculumPartId = "gtr_l3_4_p4";
PianoApp.prototype.updateStudioCurriculumBar.call(mockMultiApp);
if (
    mockMultiApp.dom.studioCurriculumBar.style.display !== "inline-flex" ||
    mockMultiApp.dom.studioSongSelectWrap.style.display !== "none" ||
    mockMultiApp.dom.btnOpenImport.style.display !== "none" ||
    mockMultiApp.dom.vocalControlWrap.style.display !== "none" ||
    mockMultiApp.dom.btnOpenUkuleleTuner.style.display !== "none" ||
    mockMultiApp.dom.btnOpenGuitarTuner.style.display !== "inline-flex" ||
    !mockMultiApp.dom.studioContextLabel.textContent.startsWith("Lv 3 · Lesson 4 · Part 4/4") ||
    mockMultiApp.dom.btnStudioNextPart.disabled !== true
) {
    throw new Error(`Guitar Curriculum Studio sub-bar mutual exclusion failed: ${JSON.stringify(mockMultiApp.dom)}`);
}

mockMultiApp.activeCurriculumPartId = null;
PianoApp.prototype.updateStudioCurriculumBar.call(mockMultiApp);
if (
    mockMultiApp.dom.studioCurriculumBar.style.display !== "none" ||
    mockMultiApp.dom.studioSongSelectWrap.style.display !== "flex" ||
    mockMultiApp.dom.btnOpenImport.style.display !== "inline-flex" ||
    mockMultiApp.dom.vocalControlWrap.style.display !== "none" ||
    mockMultiApp.dom.btnOpenUkuleleTuner.style.display !== "none" ||
    mockMultiApp.dom.btnOpenGuitarTuner.style.display !== "inline-flex"
) {
    throw new Error(`Guitar Free/Song Studio sub-bar restore failed: ${JSON.stringify(mockMultiApp.dom)}`);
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
    mockMultiApp.dom.btnOpenGuitarTuner.style.display !== "none" ||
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
    mockMultiApp.dom.vocalControlWrap.style.display !== "inline-flex" ||
    mockMultiApp.dom.btnOpenGuitarTuner.style.display !== "none"
) {
    throw new Error(`Vocal Free/Song Studio sub-bar restore failed: ${JSON.stringify(mockMultiApp.dom)}`);
}

print(`Loaded all ${ALL_JS_MODULES.length} ES modules & verified Piano/Ukulele/Guitar/Vocal Studio sub-bar mutual exclusion cleanly.`);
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
    ("step_28_playalong_groove.wav", [47, 71]),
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
import { NoteEvaluator, FEEDBACK_COLORS } from "${IMPORT_PREFIX}/js/engine/evaluator.js";
import { FINGER_PALETTE, PianoFingeringEngine } from "${IMPORT_PREFIX}/js/engine/fingering.js";
import { GameEngine } from "${IMPORT_PREFIX}/js/engine/game.js";
import { PianoKeyboard } from "${IMPORT_PREFIX}/js/engine/keyboard.js";
import { PianoStageRenderer } from "${IMPORT_PREFIX}/js/engine/renderer.js";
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
    CHORD_THEORY_CATALOG,
    CHORD_COLOR_PALETTE,
    getChordColorStyle,
    getChordUnlockInfo,
    getPianoChordGuide,
    LEVELS_3_TO_9_ROADMAP,
    LEVELS_4_TO_9_ROADMAP,
    getComingSoonLevelsForInstrument
} from "${IMPORT_PREFIX}/js/curriculum/chord_theory.js";
import {
    TimingDriftMonitor,
    TIMING_DRIFT_DEFAULTS
} from "${IMPORT_PREFIX}/js/audio/timing_drift_monitor.js";
import {
    TempoAssistMonitor,
    TEMPO_ASSIST_DEFAULTS,
    TEMPO_ASSIST_STORAGE_KEY
} from "${IMPORT_PREFIX}/js/engine/tempo_assist_monitor.js";
import {
    ProgressManager,
    CURRENT_CURRICULUM_VERSION,
    VOCAL_CURRICULUM_VERSION,
    PIANIST_RANKS,
    UKULELE_STORAGE_KEY,
    UKULELE_RANKS,
    UKULELE_ACHIEVEMENT_DEFINITIONS,
    GUITAR_STORAGE_KEY,
    GUITAR_RANKS,
    GUITAR_ACHIEVEMENT_DEFINITIONS,
    VOCAL_STORAGE_KEY,
    VOCAL_RANKS,
    VOCAL_ACHIEVEMENT_DEFINITIONS
} from "${IMPORT_PREFIX}/js/gamification/progress.js";
import {
    SessionFeedbackManager,
    FEEDBACK_STORAGE_KEY,
    FEEDBACK_QUICK_TAGS,
    computeFeedbackSummary
} from "${IMPORT_PREFIX}/js/gamification/feedback.js";
import {
    PIANO_REAL_SONG_LEVELS_1_2,
    UKULELE_REAL_SONG_LEVELS_1_2,
    GUITAR_REAL_SONG_LEVELS_1_2,
    getRealSongLevelsForInstrument
} from "${IMPORT_PREFIX}/js/curriculum/real_songs_l1_l2.js";
import {
    PIANO_REAL_SONG_LEVEL_3,
    UKULELE_REAL_SONG_LEVEL_3,
    GUITAR_REAL_SONG_LEVEL_3,
    getRealSongLevel3ForInstrument
} from "${IMPORT_PREFIX}/js/curriculum/real_songs_l3.js";
import { UkuleleArranger, verifyUkuleleSong } from "${IMPORT_PREFIX}/js/ukulele/arranger.js";
import { UKULELE_STRINGS, UKULELE_FINGER_PALETTE, chordToTabNotes, getUkuleleChordGuide, describeUkuleleChordHowTo } from "${IMPORT_PREFIX}/js/ukulele/chords.js";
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
import { UkuleleTabRenderer, FEEDBACK_TIER_PALETTE as UKU_FEEDBACK_PALETTE } from "${IMPORT_PREFIX}/js/ukulele/renderer.js";
import { UkuleleFretboard } from "${IMPORT_PREFIX}/js/ukulele/fretboard.js";
import { UkuleleTunerEngine, UKULELE_TUNING_PRESETS, tunerMidiToFreq } from "${IMPORT_PREFIX}/js/ukulele/tuner_dsp.js";
import { UkuleleTunerModal } from "${IMPORT_PREFIX}/js/ukulele/tuner.js";
import { UkuleleSynthesizer } from "${IMPORT_PREFIX}/js/audio/ukulele_synth.js";
import { UkulelePolyphonicDetector, identifyUkuleleChord } from "${IMPORT_PREFIX}/js/audio/ukulele_detector.js";
import { PracticeSessionRecorder, sanitizeSessionId } from "${IMPORT_PREFIX}/js/audio/session_recorder.js";
import { PianoCaptureWorkletProcessor } from "${IMPORT_PREFIX}/js/audio/piano_worklet.js";
import {
    LATENCY_STORAGE_KEY,
    DEFAULT_PLATFORM_BASELINES,
    LATENCY_PRESETS,
    computeLatencySplit,
    generateCalibrationChirp,
    correlatePulseLagMs,
    analyzeLoopbackResults,
    AudioLatencyStore,
    AcousticLoopbackCalibrator,
    TapBeatCalibrator
} from "${IMPORT_PREFIX}/js/audio/latency_calibrator.js";
import { AudioSyncModal } from "${IMPORT_PREFIX}/js/audio/latency_modal.js";
import { UKULELE_TRAINING_CURRICULUM } from "${IMPORT_PREFIX}/js/trainer/ukulele_curriculum.js";
import {
    GUITAR_MAX_FRET,
    GUITAR_MIN_MIDI,
    GUITAR_MAX_MIDI,
    GUITAR_STRINGS,
    EADGBE_OPEN_MIDIS,
    GUITAR_CHORD_SHAPES,
    eadgbeToTabOrder,
    tabOrderToEadgbe,
    eadgbeIndexToTabString,
    tabStringToEadgbeIndex,
    getMidiForStringFret as getGuitarMidiForStringFret,
    assignChordFingers as assignGuitarChordFingers,
    voiceGuitarChord,
    lookupGuitarChord,
    chordToTabNotes as guitarChordToTabNotes,
    getGuitarChordGuide,
    describeGuitarChordHowTo
} from "${IMPORT_PREFIX}/js/guitar/chords.js";
import { GuitarArranger, verifyGuitarSong } from "${IMPORT_PREFIX}/js/guitar/arranger.js";
import {
    GUITAR_CURRICULUM,
    getGuitarCurriculumLevels,
    getGuitarLevelByNumber,
    getGuitarLessonById,
    getGuitarPartById,
    getNextGuitarPart,
    getAllGuitarCurriculumParts,
    getGuitarCurriculumSongById
} from "${IMPORT_PREFIX}/js/guitar/curriculum.js";
import { GuitarTabRenderer, mapPitchToGuitarTab, GUITAR_FINGER_PALETTE, FEEDBACK_TIER_PALETTE as GTR_FEEDBACK_PALETTE } from "${IMPORT_PREFIX}/js/guitar/renderer.js";
import { GuitarFretboard } from "${IMPORT_PREFIX}/js/guitar/fretboard.js";
import {
    GuitarTunerEngine,
    GUITAR_TUNING_PRESETS,
    tunerMidiToFreq as guitarTunerMidiToFreq
} from "${IMPORT_PREFIX}/js/guitar/tuner_dsp.js";
import { GuitarTunerModal } from "${IMPORT_PREFIX}/js/guitar/tuner.js";
import { CALIBRATED_GUITAR_PROFILE } from "${IMPORT_PREFIX}/js/audio/guitar_profile.js";
import { GuitarPolyphonicDetector, identifyGuitarChord } from "${IMPORT_PREFIX}/js/audio/guitar_detector.js";
import { GuitarSynthesizer } from "${IMPORT_PREFIX}/js/audio/guitar_synth.js";
import {
    GUITAR_SPEC,
    GUITAR_PLAYER_VIEW_STRINGS,
    GUITAR_TRAINING_CURRICULUM
} from "${IMPORT_PREFIX}/js/trainer/guitar_curriculum.js";
import { DatasetStorage } from "${IMPORT_PREFIX}/js/trainer/storage.js";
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
import {
    DEMO_SONGS_CATALOG,
    DEMO_SONGS_BY_INSTRUMENT,
    getDemoSongsForInstrument,
    getDemoLessonById,
    getDemoPartById,
    getNextDemoPart,
    isDemoPartId
} from "${IMPORT_PREFIX}/js/curriculum/demo_songs.js";
import { SampledBandEngine, filterBandEvents } from "${IMPORT_PREFIX}/js/audio/sampled_band_engine.js";
import { StemTrackPlayer } from "${IMPORT_PREFIX}/js/audio/stem_track_player.js";
import {
    AcousticGuideSampler,
    getSharedAcousticGuideSampler,
    createStudioRoomImpulseResponse,
    GUIDE_INSTRUMENT_PRESETS
} from "${IMPORT_PREFIX}/js/audio/acoustic_guide_sampler.js";
const SIGNALSMITH_MODULE_URL = "${IMPORT_PREFIX}/js/vendor/signalsmith_stretch/SignalsmithStretch.mjs";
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
const renderer = new PianoStageRenderer(mockCanvas);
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
    const isRealBacking = Boolean(s.backingConfig && s.backingConfig.mode === "two_stem_audio");
    if (
        !Array.isArray(s.chords) ||
        (isRealBacking
            ? (s.chords.length < expectedBars || s.chords.length > expectedBars + 2)
            : s.chords.length !== expectedBars)
    ) {
        throw new Error(`[${label}] Expected ${isRealBacking ? `${expectedBars}..${expectedBars + 2}` : expectedBars} measure chords, got ${s.chords?.length}`);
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

// 7. Audit Piano Curriculum (Active L1-L2 Pedagogical Real-Song Suite + Coming Soon L3-L9 Roadmap Stubs)
if (PIANO_CURRICULUM.length !== 9 || getCurriculumLevels().length !== 9) {
    throw new Error(`Expected 9 Piano curriculum level entries (L1-L2 active + L3-L9 Coming Soon), got ${PIANO_CURRICULUM.length}`);
}
const BLACK_KEY_PCS = new Set([1, 3, 6, 8, 10]);
const seenLessonIds = new Set();
const seenPartIds = new Set();
const seenSongIds = new Set();
let curriculumLessonsTotal = 0;
let curriculumPartsTotal = 0;
let curriculumNotesTotal = 0;
let curriculumChordsTotal = 0;
let pianoActiveLevels = 0;
let pianoSoonLevels = 0;
const pianoTypeCounts = { solo: 0, chords: 0, combined: 0 };
const pianoUnlockedChords = [];

for (let expectedLv = 1; expectedLv <= 9; expectedLv++) {
    const lv = getLevelByNumber(expectedLv);
    if (!lv || lv.level !== expectedLv) {
        throw new Error(`Invalid or missing Piano curriculum Level ${expectedLv}`);
    }
    if (expectedLv >= 4) {
        pianoSoonLevels++;
        if (
            lv.comingSoon !== true ||
            !Array.isArray(lv.lessons) || lv.lessons.length !== 0 ||
            !Array.isArray(lv.focusTags) || lv.focusTags.length === 0 ||
            !Array.isArray(lv.plannedChords) ||
            !Array.isArray(lv.plannedTechniques) || lv.plannedTechniques.length === 0 ||
            !Array.isArray(lv.plannedSongs) || lv.plannedSongs.length !== 4
        ) {
            throw new Error(`Invalid Piano Coming Soon Level ${expectedLv} stub: ${JSON.stringify(lv)}`);
        }
        continue;
    }

    pianoActiveLevels++;
    if (lv.comingSoon === true || !Array.isArray(lv.lessons) || lv.lessons.length !== 4) {
        throw new Error(`Active Piano Level ${expectedLv} must have 4 lessons`);
    }

    const levelLessonTypes = new Set();
    for (let li = 0; li < lv.lessons.length; li++) {
        const lesson = lv.lessons[li];
        curriculumLessonsTotal++;
        if (!lesson.id || seenLessonIds.has(lesson.id) || getLessonById(lesson.id)?.id !== lesson.id) {
            throw new Error(`Duplicate or unindexed Piano lesson ID: ${lesson.id}`);
        }
        seenLessonIds.add(lesson.id);
        levelLessonTypes.add(lesson.lessonType);
        pianoTypeCounts[lesson.lessonType] = (pianoTypeCounts[lesson.lessonType] || 0) + 1;

        if (expectedLv === 1 && lesson.lessonType === "combined") {
            throw new Error(`Piano Level 1 must contain 0 combined lessons (found ${lesson.id})`);
        }
        if ((lesson.lessonType === "solo" || (expectedLv === 2 && li === 3) || (expectedLv === 3 && li === 3)) && lesson.newChordUnlocked) {
            throw new Error(`Piano Solo / capstone lesson ${lesson.id} must unlock 0 new chords, got ${lesson.newChordUnlocked}`);
        }
        if (lesson.newChordUnlocked) {
            pianoUnlockedChords.push(lesson.newChordUnlocked);
        }

        const expectedPartCount = ((expectedLv === 2 || expectedLv === 3) && li === 3) ? 4 : 3;
        if (!Array.isArray(lesson.parts) || lesson.parts.length !== expectedPartCount) {
            throw new Error(`Piano lesson ${lesson.id} expected ${expectedPartCount} parts, got ${lesson.parts?.length}`);
        }

        for (const part of lesson.parts) {
            curriculumPartsTotal++;
            if (!part.id || seenPartIds.has(part.id) || getPartById(part.id)?.part?.id !== part.id) {
                throw new Error(`Duplicate or unindexed Piano part ID: ${part.id}`);
            }
            seenPartIds.add(part.id);

            if (!part.song || !Array.isArray(part.song.notes) || part.song.notes.length < 10) {
                throw new Error(`Piano curriculum part ${part.id} has fewer than 10 notes`);
            }
            if (seenSongIds.has(part.song.id) || getCurriculumSongById(part.song.id)?.part?.id !== part.id) {
                throw new Error(`Duplicate or unindexed Piano curriculum song ID: ${part.song.id}`);
            }
            seenSongIds.add(part.song.id);

            if (!VALID_BACKING_STYLES.has(part.song.backingStyle)) {
                throw new Error(`Invalid backingStyle '${part.song.backingStyle}' on ${part.id}`);
            }
            for (const n of part.song.notes) {
                if (BLACK_KEY_PCS.has(n.pitch % 12)) {
                    throw new Error(`Piano L1-L3 part ${part.id} must be 100% white keys; found black-key MIDI ${n.pitch}`);
                }
            }

            const pStats = auditPiece(part.song, part.id, {
                subDivisions: 24.0,
                targetHands: part.targetHands || { left: true, right: true }
            });
            curriculumNotesTotal += pStats.noteCount;
            curriculumChordsTotal += pStats.sameHandChordCount;
        }
    }

    if (expectedLv === 1 && (!levelLessonTypes.has("solo") || !levelLessonTypes.has("chords") || levelLessonTypes.has("combined"))) {
        throw new Error(`Piano Level 1 must contain solo + chords and 0 combined: ${JSON.stringify([...levelLessonTypes])}`);
    }
    if ((expectedLv === 2 || expectedLv === 3) && (!levelLessonTypes.has("solo") || !levelLessonTypes.has("chords") || !levelLessonTypes.has("combined"))) {
        throw new Error(`Piano Level ${expectedLv} must contain solo + chords + combined: ${JSON.stringify([...levelLessonTypes])}`);
    }
}

// Verify flat getAllCurriculumParts() & getNextPart() chain traverses all active L1-L3 parts end-to-end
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
if (
    pianoActiveLevels !== 3 || pianoSoonLevels !== 6 ||
    pianoTypeCounts.solo !== 4 || pianoTypeCounts.chords !== 6 || pianoTypeCounts.combined !== 2 ||
    JSON.stringify(pianoUnlockedChords) !== '["C","G","F","Am","G7","Dm"]' ||
    chainCount !== 38 || curriculumLessonsTotal !== 12 || curriculumPartsTotal !== 38 || curriculumNotesTotal !== 1902
) {
    throw new Error(`Piano L1-L3 curriculum mismatch: active=${pianoActiveLevels}/${pianoSoonLevels}, types=${JSON.stringify(pianoTypeCounts)}, chords=${JSON.stringify(pianoUnlockedChords)}, chain=${chainCount}, lessons=${curriculumLessonsTotal}, parts=${curriculumPartsTotal}, notes=${curriculumNotesTotal}`);
}
print(
    `PASS Piano Curriculum (${pianoActiveLevels} active L1-L3 levels + ${pianoSoonLevels} Coming Soon L4-L9 stubs, ` +
    `${curriculumLessonsTotal} lessons [4S/6C/2Comb], ${curriculumPartsTotal} musical-form parts, ` +
    `${curriculumNotesTotal} 100%-white-key notes, ${curriculumChordsTotal} same-hand chords) Flow/Wait & Fingering verification.`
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
    summaryReloaded.curriculum.totalLevels !== 3 ||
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

// 11b. Ukulele Curriculum (Active L1-L2 Pedagogical Real-Song Suite + Coming Soon L3-L9 Roadmap Stubs)
if (UKULELE_CURRICULUM.length !== 9 || getUkuleleCurriculumLevels().length !== 9) {
    throw new Error(`Expected 9 Ukulele curriculum level entries, got ${UKULELE_CURRICULUM.length}`);
}
let ukuLessonsTotal = 0;
let ukuPartsTotal = 0;
let ukuCurrNotesTotal = 0;
let ukuActiveLevels = 0;
let ukuSoonLevels = 0;
let ukuOdeE3Count = 0;
const ukuSeenPartIds = new Set();
const ukuTypeCounts = { solo: 0, chords: 0, combined: 0 };
const ukuUnlockedChords = [];
for (let lvNum = 1; lvNum <= 9; lvNum++) {
    const lv = getUkuleleLevelByNumber(lvNum);
    if (!lv || lv.level !== lvNum) {
        throw new Error(`Invalid Ukulele Level ${lvNum}`);
    }
    if (lvNum >= 4) {
        ukuSoonLevels++;
        if (
            lv.comingSoon !== true ||
            !Array.isArray(lv.lessons) || lv.lessons.length !== 0 ||
            !Array.isArray(lv.focusTags) || lv.focusTags.length === 0 ||
            !Array.isArray(lv.plannedChords) ||
            !Array.isArray(lv.plannedTechniques) || lv.plannedTechniques.length === 0 ||
            !Array.isArray(lv.plannedSongs) || lv.plannedSongs.length !== 4
        ) {
            throw new Error(`Invalid Ukulele Coming Soon Level ${lvNum} stub`);
        }
        continue;
    }
    ukuActiveLevels++;
    if (lv.comingSoon === true || !Array.isArray(lv.lessons) || lv.lessons.length !== 4) {
        throw new Error(`Invalid active Ukulele Level ${lvNum}`);
    }
    const types = new Set();
    for (let li = 0; li < lv.lessons.length; li++) {
        const lesson = lv.lessons[li];
        ukuLessonsTotal++;
        if (!lesson.id || getUkuleleLessonById(lesson.id)?.id !== lesson.id || seenLessonIds.has(lesson.id)) {
            throw new Error(`Invalid or colliding Ukulele lesson ID: ${lesson.id}`);
        }
        types.add(lesson.lessonType);
        ukuTypeCounts[lesson.lessonType] = (ukuTypeCounts[lesson.lessonType] || 0) + 1;
        if (lvNum === 1 && lesson.lessonType === "combined") {
            throw new Error(`Ukulele Level 1 must contain 0 combined lessons (${lesson.id})`);
        }
        if ((lesson.lessonType === "solo" || (lvNum === 2 && li === 3)) && lesson.newChordUnlocked) {
            throw new Error(`Ukulele Solo / L2.4 capstone ${lesson.id} must unlock 0 new chords`);
        }
        if (lesson.newChordUnlocked) ukuUnlockedChords.push(lesson.newChordUnlocked);

        const expParts = ((lvNum === 2 || lvNum === 3) && li === 3) ? 4 : (lesson.id === "uku_l1_lesson_2" ? 2 : 3);
        if (!Array.isArray(lesson.parts) || lesson.parts.length !== expParts) {
            throw new Error(`Ukulele lesson ${lesson.id} expected ${expParts} parts, got ${lesson.parts?.length}`);
        }
        const openLessonStringsCovered = new Set();
        if (lesson.id === "uku_l1_lesson_1") {
            if (lesson.openStringsOnly !== true || lesson.songSlug !== "rain_rain_go_away") {
                throw new Error(`Ukulele L1.1 must be openStringsOnly Rain, Rain, Go Away, got slug=${lesson.songSlug}, openStringsOnly=${lesson.openStringsOnly}`);
            }
            if (!lv.subtitle.includes("Rain, Rain, Go Away") || lv.subtitle.includes("Mary Had a Little Lamb")) {
                throw new Error(`Ukulele Level 1 banner subtitle stale: ${lv.subtitle}`);
            }
        }
        const ukuMaxFret = lvNum <= 2 ? 3 : 5;
        for (const part of lesson.parts) {
            ukuPartsTotal++;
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
            for (const n of part.song.notes) {
                if (n.fret > ukuMaxFret) {
                    throw new Error(`Ukulele L${lvNum} ${part.id} exceeded max fret ${ukuMaxFret}: fret=${n.fret}`);
                }
                if (lesson.openStringsOnly === true) {
                    if (n.fret !== 0 || n.finger !== 0) {
                        throw new Error(`Ukulele open-strings-only ${part.id} contains fretted note: pitch=${n.pitch}, string=${n.string}, fret=${n.fret}, finger=${n.finger}`);
                    }
                    openLessonStringsCovered.add(n.string);
                }
                if (lesson.songSlug === "ode_to_joy" && n.pitch === 67) {
                    if (n.string !== 1 || n.fret !== 3) {
                        throw new Error(`Ukulele Ode to Joy G4 (67) must be pinned to E-3 (string 1, fret 3), got string=${n.string} fret=${n.fret} on ${part.id}`);
                    }
                    ukuOdeE3Count++;
                }
            }
            if (lvNum <= 2 && lesson.lessonType === "solo" && lesson.openStringsOnly !== true) {
                const mel = part.song.notes.filter((n) => n.playStyle !== "strum").sort((a, b) => a.time - b.time);
                for (let k = 1; k < mel.length; k++) {
                    if (Math.abs(mel[k].string - mel[k - 1].string) > 1) {
                        throw new Error(`Ukulele L1-L2 solo ${part.id} has string skip from ${mel[k - 1].string} to ${mel[k].string}`);
                    }
                }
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
        if (lesson.openStringsOnly === true && openLessonStringsCovered.size !== 4) {
            throw new Error(`Ukulele open-strings-only ${lesson.id} must cover all 4 open strings (G/C/E/A), got ${JSON.stringify([...openLessonStringsCovered])}`);
        }
    }
    if (lvNum === 1 && (!types.has("solo") || !types.has("chords") || types.has("combined"))) {
        throw new Error(`Ukulele Level 1 must contain solo + chords and 0 combined`);
    }
    if ((lvNum === 2 || lvNum === 3) && (!types.has("solo") || !types.has("chords") || !types.has("combined"))) {
        throw new Error(`Ukulele Level ${lvNum} missing solo/chords/combined`);
    }
}
const allUkuFlat = getAllUkuleleCurriculumParts();
let ukuChain = 0;
let ukuCur = allUkuFlat[0];
while (ukuCur) {
    ukuChain++;
    ukuCur = getNextUkulelePart(ukuCur.part.id);
}
if (
    ukuActiveLevels !== 3 || ukuSoonLevels !== 6 ||
    ukuTypeCounts.solo !== 4 || ukuTypeCounts.chords !== 6 || ukuTypeCounts.combined !== 2 ||
    JSON.stringify(ukuUnlockedChords) !== '["C","Am","F","G7","G","D","Em"]' ||
    ukuOdeE3Count < 12 ||
    ukuChain !== 37 || ukuPartsTotal !== 37 || ukuLessonsTotal !== 12 || ukuCurrNotesTotal !== 3677
) {
    throw new Error(`Ukulele L1-L3 curriculum mismatch: active=${ukuActiveLevels}/${ukuSoonLevels}, types=${JSON.stringify(ukuTypeCounts)}, chords=${JSON.stringify(ukuUnlockedChords)}, odeE3=${ukuOdeE3Count}, chain=${ukuChain}, parts=${ukuPartsTotal}, lessons=${ukuLessonsTotal}, notes=${ukuCurrNotesTotal}`);
}
print(`PASS Ukulele Curriculum (${ukuActiveLevels} active L1-L3 + ${ukuSoonLevels} Coming Soon stubs, ${ukuLessonsTotal} lessons [4S/6C/2Comb], ${ukuPartsTotal} parts, ${ukuCurrNotesTotal} notes, L1.1 100% open-strings, L1.2 2-part non-repetitive, frets 0-3/0-5, 0 fretted solo skips, Ode E-3 pinned ${ukuOdeE3Count}x).`);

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
// 11c-2b. Ukulele Live-Session Robustness Regressions (1.1.3 Chord-Melody Fixes):
// (a) Staggered 4-string re-attack over already-ringing open strings (G4->C4->E4->A4)
ukuDet.resetState();
const reattackPcm = new Float32Array(Math.floor(srUku * 0.85));
const ringFreqs = [392.0, 261.6256, 329.6276, 440.0];
const reStagger = [0.35, 0.375, 0.402, 0.428];
for (let i = 0; i < reattackPcm.length; i++) {
    const t = i / srUku;
    let s = 0;
    for (let k = 0; k < 4; k++) {
        const f = ringFreqs[k];
        // Initial soft chord ring from t=0.04s that is still softly active at t=0.35s
        if (t >= 0.04) {
            const dt0 = t - 0.04;
            const e0 = Math.min(1, dt0 / 0.005) * Math.exp(-dt0 * 3.8) * 0.075;
            s += e0 * (Math.sin(2 * Math.PI * f * dt0) + 0.35 * Math.sin(2 * Math.PI * 2 * f * dt0) + 0.14 * Math.sin(2 * Math.PI * 3 * f * dt0));
        }
        // Staggered louder re-strum starting at t=0.35s..0.428s
        if (t >= reStagger[k]) {
            const dt1 = t - reStagger[k];
            const e1 = Math.min(1, dt1 / 0.004) * Math.exp(-dt1 * 3.0) * 0.24;
            s += e1 * (Math.sin(2 * Math.PI * f * dt1) + 0.38 * Math.sin(2 * Math.PI * 2 * f * dt1) + 0.16 * Math.sin(2 * Math.PI * 3 * f * dt1));
        }
    }
    reattackPcm[i] = s;
}
let reattackBurst = null;
for (let pos = 0; pos + 4096 <= reattackPcm.length; pos += 1024) {
    const tSec = (pos + 4096) / srUku;
    const isSecondBar = tSec >= 0.32;
    const r = ukuDet.detect(reattackPcm.subarray(pos, pos + 4096), {
        nowMs: 4000 + tSec * 1000,
        expectedMidis: isSecondBar ? [60, 64, 67, 69] : null,
        isChordExpected: isSecondBar
    });
    if (isSecondBar && r.onsetMidis && r.onsetMidis.length > 0 && !reattackBurst) {
        reattackBurst = [...r.onsetMidis].sort((a, b) => a - b);
    }
}
if (!reattackBurst || JSON.stringify(reattackBurst) !== "[60,64,67,69]") {
    throw new Error(`Staggered 4-string re-attack over ringing strings failed: got=${JSON.stringify(reattackBurst)}`);
}
// (b) Frame-1 Helmholtz body-thump sharp fundamental pull on Open E4 (+28c f1, nominal h2..h4)
ukuDet.resetState();
const fE4Nom = 329.6276;
const e4ThumpPcm = new Float32Array(Math.floor(srUku * 0.40));
for (let i = 0; i < e4ThumpPcm.length; i++) {
    const t = i / srUku;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 2.5);
    const f1Pulled = t < 0.09 ? fE4Nom * Math.pow(2, 28 / 1200) : fE4Nom;
    e4ThumpPcm[i] = env * (
        0.22 * Math.sin(2 * Math.PI * f1Pulled * t) +
        0.040 * Math.sin(2 * Math.PI * (2 * fE4Nom * Math.pow(2, -18 / 1200)) * t) +
        0.015 * Math.sin(2 * Math.PI * 3 * fE4Nom * t) +
        0.008 * Math.sin(2 * Math.PI * 4 * fE4Nom * t)
    );
}
let e4ThumpOnset = null;
for (let pos = 0; pos + 4096 <= e4ThumpPcm.length; pos += 1024) {
    const r = ukuDet.detect(e4ThumpPcm.subarray(pos, pos + 4096), { nowMs: 6000 + ((pos + 4096) / srUku) * 1000, expectedMidis: [64], isChordExpected: false });
    if (r.onsetNotes && r.onsetNotes.length > 0 && !e4ThumpOnset) {
        e4ThumpOnset = r.onsetNotes.find((n) => n.midi === 64) || null;
    }
}
if (!e4ThumpOnset || e4ThumpOnset.detectedString !== 1 || e4ThumpOnset.detectedFret !== 0 || e4ThumpOnset.stringLabel !== "E·O") {
    throw new Error(`Open E4 Frame-1 body-thump misclassified: ${JSON.stringify(e4ThumpOnset)}`);
}
// (c) Open G4 plucked near 1/3 string node (r3 comb-filter null with bright h5/h6 overtones)
ukuDet.resetState();
const bGo = 0.00028;
const g4NullPcm = new Float32Array(Math.floor(srUku * 0.40));
for (let i = 0; i < g4NullPcm.length; i++) {
    const t = i / srUku;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 2.4);
    g4NullPcm[i] = env * (
        0.24 * Math.sin(2 * Math.PI * fG4 * t) +
        0.026 * Math.sin(2 * Math.PI * 2 * fG4 * Math.sqrt(1 + 4 * bGo) * t) +
        0.0036 * Math.sin(2 * Math.PI * 3 * fG4 * Math.sqrt(1 + 9 * bGo) * t) +
        0.010 * Math.sin(2 * Math.PI * 4 * fG4 * Math.sqrt(1 + 16 * bGo) * t) +
        0.044 * Math.sin(2 * Math.PI * 5 * fG4 * Math.sqrt(1 + 25 * bGo) * t) +
        0.015 * Math.sin(2 * Math.PI * 6 * fG4 * Math.sqrt(1 + 36 * bGo) * t)
    );
}
let g4NullOnset = null;
for (let pos = 0; pos + 4096 <= g4NullPcm.length; pos += 1024) {
    const r = ukuDet.detect(g4NullPcm.subarray(pos, pos + 4096), { nowMs: 8000 + ((pos + 4096) / srUku) * 1000, expectedMidis: [67], isChordExpected: false });
    if (r.onsetNotes && r.onsetNotes.length > 0 && !g4NullOnset) {
        g4NullOnset = r.onsetNotes.find((n) => n.midi === 67) || null;
    }
}
if (!g4NullOnset || g4NullOnset.detectedString !== 3 || g4NullOnset.detectedFret !== 0 || g4NullOnset.stringLabel !== "G·O") {
    throw new Error(`Comb-filter r3-nulled Open G4 misclassified: ${JSON.stringify(g4NullOnset)}`);
}
// (d) Decaying-tail score-lookahead phantom early-onset immunity
ukuDet.resetState();
const decayPcm = new Float32Array(Math.floor(srUku * 0.90));
for (let i = 0; i < decayPcm.length; i++) {
    const t = i / srUku;
    const eA4 = Math.min(1, t / 0.005) * Math.exp(-t * 2.2) * 0.14;
    const eRest = Math.min(1, t / 0.005) * Math.exp(-t * 3.8) * 0.055;
    decayPcm[i] =
        eA4 * (Math.sin(2 * Math.PI * 440.0 * t) + 0.30 * Math.sin(2 * Math.PI * 880.0 * t)) +
        eRest * (Math.sin(2 * Math.PI * 261.6256 * t) + 0.30 * Math.sin(2 * Math.PI * 523.25 * t)) +
        eRest * (Math.sin(2 * Math.PI * 329.6276 * t) + 0.30 * Math.sin(2 * Math.PI * 659.26 * t)) +
        eRest * (Math.sin(2 * Math.PI * 392.0 * t) + 0.30 * Math.sin(2 * Math.PI * 784.0 * t));
}
let phantomDecayOnsets = 0;
for (let pos = 0; pos + 4096 <= decayPcm.length; pos += 1024) {
    const tSec = (pos + 4096) / srUku;
    const inLookahead = tSec >= 0.45;
    const r = ukuDet.detect(decayPcm.subarray(pos, pos + 4096), {
        nowMs: 10000 + tSec * 1000,
        expectedMidis: inLookahead ? [60, 64, 67, 69] : null,
        isChordExpected: inLookahead
    });
    if (inLookahead && r.onsetMidis && r.onsetMidis.length > 0) {
        phantomDecayOnsets++;
    }
}
if (phantomDecayOnsets > 0) {
    throw new Error(`Decaying-tail lookahead emitted ${phantomDecayOnsets} phantom early onset(s)`);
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
    storageKey: UKULELE_STORAGE_KEY,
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
    storageKey: UKULELE_STORAGE_KEY,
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

// 13. Permanent Steel-String Acoustic Guitar Full-Stack Regression Suite
// 13a. js/guitar/chords.js (305 entries, coordinate helpers, barre & muted strings)
if (
    GUITAR_MAX_FRET !== 12 ||
    GUITAR_MIN_MIDI !== 40 ||
    GUITAR_MAX_MIDI !== 76 ||
    GUITAR_STRINGS.length !== 6 ||
    JSON.stringify(EADGBE_OPEN_MIDIS) !== "[40,45,50,55,59,64]"
) {
    throw new Error("js/guitar/chords.js core 6-string guitar constants mismatch");
}
const gtrChordKeys = Object.keys(GUITAR_CHORD_SHAPES);
if (gtrChordKeys.length !== 305) {
    throw new Error(`Expected 305 entries in GUITAR_CHORD_SHAPES, got ${gtrChordKeys.length}`);
}
if (
    JSON.stringify(eadgbeToTabOrder([40, 45, 50, 55, 59, 64])) !== "[64,59,55,50,45,40]" ||
    JSON.stringify(tabOrderToEadgbe([64, 59, 55, 50, 45, 40])) !== "[40,45,50,55,59,64]" ||
    eadgbeIndexToTabString(0) !== 5 ||
    eadgbeIndexToTabString(5) !== 0 ||
    tabStringToEadgbeIndex(5) !== 0 ||
    tabStringToEadgbeIndex(0) !== 5 ||
    getGuitarMidiForStringFret(5, 0) !== 40 ||
    getGuitarMidiForStringFret(0, 0) !== 64 ||
    getGuitarMidiForStringFret(2, 4) !== 59
) {
    throw new Error("js/guitar/chords.js coordinate conversion helper mismatch");
}
let barreCount = 0;
let mutedChordCount = 0;
for (const sym of gtrChordKeys) {
    const entry = GUITAR_CHORD_SHAPES[sym];
    if (!entry || !Array.isArray(entry.frets) || entry.frets.length !== 6) {
        throw new Error(`Invalid GUITAR_CHORD_SHAPES entry for ${sym}`);
    }
    const fInfo = assignGuitarChordFingers(entry.frets);
    if (!fInfo || !Array.isArray(fInfo.fingers) || fInfo.fingers.length !== 6) {
        throw new Error(`assignGuitarChordFingers failed for ${sym}`);
    }
    if (fInfo.barre || entry.barre) barreCount++;
    if (entry.frets.some((f) => f === -1)) mutedChordCount++;
    const notes = guitarChordToTabNotes(sym, 0.0, 0.5, { chordGroupId: `gtr_chk_${sym}` });
    const soundingCount = entry.frets.filter((f) => f >= 0).length;
    if (notes.length !== soundingCount) {
        throw new Error(`guitarChordToTabNotes muted-string count mismatch on ${sym}: ${notes.length} vs ${soundingCount}`);
    }
    for (const n of notes) {
        const expectedPitch = GUITAR_STRINGS[n.string].openMidi + n.fret;
        if (n.pitch !== expectedPitch) {
            throw new Error(`guitarChordToTabNotes pitch mismatch on ${sym}: ${n.pitch} vs ${expectedPitch}`);
        }
    }
}
const gtrDChordNotes = guitarChordToTabNotes("D", 0.0, 0.6, { strumDir: "down", chordGroupId: "test_gtr_d" });
const gtrFChordNotes = guitarChordToTabNotes("F", 0.0, 0.6, { strumDir: "down", chordGroupId: "test_gtr_f" });
const gtrEmChordNotes = guitarChordToTabNotes("Em", 0.0, 0.6, { strumDir: "down", chordGroupId: "test_gtr_em" });
const gtrVoicedExotic = voiceGuitarChord("F#m7b5");
if (
    gtrDChordNotes.length !== 4 ||
    gtrDChordNotes.some((n) => n.string === 5 || n.string === 4) ||
    gtrFChordNotes.length !== 6 ||
    !lookupGuitarChord("F")?.barre ||
    !gtrVoicedExotic || !Array.isArray(gtrVoicedExotic.frets) || gtrVoicedExotic.frets.length !== 6 ||
    barreCount < 60 || mutedChordCount < 100
) {
    throw new Error(`Guitar chord muted/barre/voicing invariant check failed (barreCount=${barreCount}, muted=${mutedChordCount})`);
}
print(`PASS js/guitar/chords.js (${gtrChordKeys.length} entries, ${barreCount} barre, ${mutedChordCount} muted-bass shapes, coordinate helpers & voiceGuitarChord).`);

// 13b. Universal GuitarArranger across all 8 built-in/server Piano songs
let gtrArrangedNotesTotal = 0;
for (const s of allEightSongs) {
    const gtrSong = GuitarArranger.arrangeSongForGuitar(s);
    if (!gtrSong || gtrSong.instrument !== "guitar") {
        throw new Error(`GuitarArranger failed to tag instrument='guitar' on ${s.id}`);
    }
    const vRes = verifyGuitarSong(gtrSong);
    if (!vRes.valid) {
        throw new Error(`verifyGuitarSong failed on ${s.id}: ${JSON.stringify(vRes.errors.slice(0, 5))}`);
    }
    const melCount = gtrSong.notes.filter((n) => n.lane === "melody").length;
    const chdCount = gtrSong.notes.filter((n) => n.lane === "chords").length;
    if (melCount === 0 || chdCount === 0) {
        throw new Error(`Guitar arranged ${s.id} missing melody (${melCount}) or chords (${chdCount})`);
    }
    for (const n of gtrSong.notes) {
        if (n.pitch !== GUITAR_STRINGS[n.string].openMidi + n.fret) {
            throw new Error(`GuitarArranger pitch !== openMidi + fret on ${s.id}: ${JSON.stringify(n)}`);
        }
    }
    // Idempotent passthrough check
    const gtrIdem = GuitarArranger.arrangeSongForGuitar(gtrSong);
    if (gtrIdem.notes.length !== gtrSong.notes.length || !verifyGuitarSong(gtrIdem).valid) {
        throw new Error(`GuitarArranger idempotent passthrough failed on ${s.id}`);
    }
    gtrArrangedNotesTotal += gtrSong.notes.length;
}
print(`PASS GuitarArranger all 8 Repertoire Songs (${gtrArrangedNotesTotal} notes, 0 collisions, 100% pitch=openMidi+fret).`);

// 13c. Guitar Curriculum (Active L1-L2 Pedagogical Real-Song Suite + Coming Soon L3-L9 Roadmap Stubs)
if (GUITAR_CURRICULUM.length !== 9 || getGuitarCurriculumLevels().length !== 9) {
    throw new Error(`Expected 9 Guitar curriculum level entries, got ${GUITAR_CURRICULUM.length}`);
}
let gtrLessonsTotal = 0;
let gtrPartsTotal = 0;
let gtrCurrNotesTotal = 0;
let gtrActiveLevels = 0;
let gtrSoonLevels = 0;
const gtrSeenLessonIds = new Set();
const gtrSeenPartIds = new Set();
const gtrTypeCounts = { solo: 0, chords: 0, combined: 0 };
const gtrUnlockedChords = [];
for (let lvNum = 1; lvNum <= 9; lvNum++) {
    const lv = getGuitarLevelByNumber(lvNum);
    if (!lv || lv.level !== lvNum) {
        throw new Error(`Invalid Guitar Level ${lvNum}`);
    }
    if (lvNum >= 4) {
        gtrSoonLevels++;
        if (
            lv.comingSoon !== true ||
            !Array.isArray(lv.lessons) || lv.lessons.length !== 0 ||
            !Array.isArray(lv.focusTags) || lv.focusTags.length === 0 ||
            !Array.isArray(lv.plannedChords) ||
            !Array.isArray(lv.plannedTechniques) || lv.plannedTechniques.length === 0 ||
            !Array.isArray(lv.plannedSongs) || lv.plannedSongs.length !== 4
        ) {
            throw new Error(`Invalid Guitar Coming Soon Level ${lvNum} stub`);
        }
        continue;
    }
    gtrActiveLevels++;
    if (lv.comingSoon === true || !Array.isArray(lv.lessons) || lv.lessons.length !== 4) {
        throw new Error(`Invalid active Guitar Level ${lvNum}`);
    }
    const types = new Set();
    for (let li = 0; li < lv.lessons.length; li++) {
        const lesson = lv.lessons[li];
        gtrLessonsTotal++;
        if (
            !lesson.id ||
            gtrSeenLessonIds.has(lesson.id) ||
            seenLessonIds.has(lesson.id) ||
            vocSeenLessonIds.has(lesson.id) ||
            getGuitarLessonById(lesson.id)?.id !== lesson.id
        ) {
            throw new Error(`Invalid or colliding Guitar lesson ID: ${lesson.id}`);
        }
        gtrSeenLessonIds.add(lesson.id);
        types.add(lesson.lessonType);
        gtrTypeCounts[lesson.lessonType] = (gtrTypeCounts[lesson.lessonType] || 0) + 1;
        if (lvNum === 1 && lesson.lessonType === "combined") {
            throw new Error(`Guitar Level 1 must contain 0 combined lessons (${lesson.id})`);
        }
        if ((lesson.lessonType === "solo" || (lvNum === 2 && li === 3)) && lesson.newChordUnlocked) {
            throw new Error(`Guitar Solo / L2.4 capstone ${lesson.id} must unlock 0 new chords`);
        }
        if (lesson.newChordUnlocked) gtrUnlockedChords.push(lesson.newChordUnlocked);

        const expParts = ((lvNum === 2 || lvNum === 3) && li === 3) ? 4 : 3;
        if (!Array.isArray(lesson.parts) || lesson.parts.length !== expParts) {
            throw new Error(`Guitar lesson ${lesson.id} expected ${expParts} parts, got ${lesson.parts?.length}`);
        }
        const gtrMaxFret = lvNum <= 2 ? 3 : 4;
        for (const part of lesson.parts) {
            gtrPartsTotal++;
            if (
                !part.id ||
                gtrSeenPartIds.has(part.id) ||
                seenPartIds.has(part.id) ||
                ukuSeenPartIds.has(part.id) ||
                vocSeenPartIds.has(part.id) ||
                getGuitarPartById(part.id)?.part?.id !== part.id
            ) {
                throw new Error(`Invalid or colliding Guitar part ID: ${part.id}`);
            }
            gtrSeenPartIds.add(part.id);
            if (!part.song || part.song.instrument !== "guitar" || !VALID_BACKING_STYLES.has(part.song.backingStyle)) {
                throw new Error(`Invalid Guitar curriculum song metadata on ${part.id}`);
            }
            if (getGuitarCurriculumSongById(part.song.id)?.part?.id !== part.id) {
                throw new Error(`Unindexed Guitar curriculum song ID: ${part.song.id}`);
            }
            const vRes = verifyGuitarSong(part.song);
            if (!vRes.valid) {
                throw new Error(`Guitar curriculum ${part.id} failed verifyGuitarSong: ${JSON.stringify(vRes.errors.slice(0, 3))}`);
            }
            for (const n of part.song.notes) {
                if (n.fret > gtrMaxFret) {
                    throw new Error(`Guitar L${lvNum} ${part.id} exceeded max fret ${gtrMaxFret}: fret=${n.fret}`);
                }
            }
            if (lvNum <= 2 && lesson.lessonType === "solo") {
                const mel = part.song.notes.filter((n) => n.playStyle !== "strum").sort((a, b) => a.time - b.time);
                for (let k = 1; k < mel.length; k++) {
                    if (Math.abs(mel[k].string - mel[k - 1].string) > 1) {
                        throw new Error(`Guitar L1-L2 solo ${part.id} has string skip from ${mel[k - 1].string} to ${mel[k].string}`);
                    }
                }
            }
            gtrCurrNotesTotal += part.song.notes.length;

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
            const evGtrWait = new NoteEvaluator({ mode: "wait", leftHand: targetHands.left, rightHand: targetHands.right });
            evGtrWait.loadSong(JSON.parse(JSON.stringify(part.song)));
            for (const cl of clusters) {
                const wRes = evGtrWait.evaluatePlayedNotes(cl.midis, cl.time);
                if (!wRes || !wRes.chordCompleted) {
                    throw new Error(`Guitar Wait playthrough stuck on ${part.id} at t=${cl.time}`);
                }
            }
            if (evGtrWait.noteStats.perfect !== activeNotes.length || evGtrWait.noteStats.wrong !== 0) {
                throw new Error(`Guitar Wait stats mismatch on ${part.id}: ${JSON.stringify(evGtrWait.noteStats)} vs ${activeNotes.length}`);
            }
        }
    }
    if (lvNum === 1 && (!types.has("solo") || !types.has("chords") || types.has("combined"))) {
        throw new Error(`Guitar Level 1 must contain solo + chords and 0 combined`);
    }
    if ((lvNum === 2 || lvNum === 3) && (!types.has("solo") || !types.has("chords") || !types.has("combined"))) {
        throw new Error(`Guitar Level ${lvNum} missing solo/chords/combined`);
    }
}
const allGtrFlat = getAllGuitarCurriculumParts();
let gtrChain = 0;
let gtrCur = allGtrFlat[0];
while (gtrCur) {
    gtrChain++;
    gtrCur = getNextGuitarPart(gtrCur.part.id);
}
if (
    gtrActiveLevels !== 3 || gtrSoonLevels !== 6 ||
    gtrTypeCounts.solo !== 4 || gtrTypeCounts.chords !== 6 || gtrTypeCounts.combined !== 2 ||
    JSON.stringify(gtrUnlockedChords) !== '["Em","D","G","C","A","E","Am"]' ||
    gtrChain !== 38 || gtrPartsTotal !== 38 || gtrLessonsTotal !== 12 || gtrCurrNotesTotal !== 4710
) {
    throw new Error(`Guitar L1-L3 curriculum mismatch: active=${gtrActiveLevels}/${gtrSoonLevels}, types=${JSON.stringify(gtrTypeCounts)}, chords=${JSON.stringify(gtrUnlockedChords)}, chain=${gtrChain}, parts=${gtrPartsTotal}, lessons=${gtrLessonsTotal}, notes=${gtrCurrNotesTotal}`);
}
print(`PASS Guitar Curriculum (${gtrActiveLevels} active L1-L3 + ${gtrSoonLevels} Coming Soon stubs, ${gtrLessonsTotal} lessons [4S/6C/2Comb], ${gtrPartsTotal} parts, ${gtrCurrNotesTotal} notes, frets 0-3/0-4, 0 solo skips).`);

// 13d. GuitarPolyphonicDetector & CALIBRATED_GUITAR_PROFILE DSP Suite
const gtrTemplates = CALIBRATED_GUITAR_PROFILE.templates || {};
if (
    CALIBRATED_GUITAR_PROFILE.instrument?.type !== "guitar" ||
    Object.keys(gtrTemplates).length !== 42 ||
    Object.keys(CALIBRATED_GUITAR_PROFILE.instrument?.tunings || {}).length !== 6 ||
    CALIBRATED_GUITAR_PROFILE.silenceProfile?.noiseBands?.length !== 400 ||
    Object.keys(CALIBRATED_GUITAR_PROFILE.stringProfiles || {}).length !== 5 ||
    CALIBRATED_GUITAR_PROFILE.dsp?.strumWindowMs !== 145 ||
    CALIBRATED_GUITAR_PROFILE.dsp?.pluckFlatnessGate !== 0.46 ||
    CALIBRATED_GUITAR_PROFILE.dsp?.lowBandRatioGate !== 0.08
) {
    throw new Error("CALIBRATED_GUITAR_PROFILE schema/constants mismatch");
}
const srGtr = 48000;
const gtrDet = new GuitarPolyphonicDetector({ sampleRate: srGtr, tuning: "standard" });
// (i) Digital silence -> 0 FP
const gtrSil = gtrDet.detect(new Float32Array(4096), { nowMs: 100 });
if (!gtrSil.silence || gtrSil.activeNotes.length !== 0) {
    throw new Error("GuitarPolyphonicDetector reported false positive on digital silence");
}
// (ii) Wound-string finger slide squeak (2.4–4.4 kHz high-band burst) -> 0 FP
gtrDet.resetState();
const squeakPcm = new Float32Array(Math.floor(srGtr * 0.25));
for (let i = 0; i < squeakPcm.length; i++) {
    const t = i / srGtr;
    const env = Math.sin(Math.PI * Math.min(1, t / 0.25));
    squeakPcm[i] = 0.09 * env * (
        0.55 * Math.sin(2 * Math.PI * (2650 + 500 * t) * t) +
        0.45 * Math.sin(2 * Math.PI * (3480 + 700 * t) * t) +
        0.30 * Math.sin(2 * Math.PI * 4120 * t)
    );
}
let squeakFp = 0;
for (let pos = 0; pos + 4096 <= squeakPcm.length; pos += 1024) {
    const r = gtrDet.detect(squeakPcm.subarray(pos, pos + 4096), { nowMs: 250 + (pos / srGtr) * 1000 });
    if (r.onsetMidis && r.onsetMidis.length > 0) squeakFp++;
}
if (squeakFp > 0) {
    throw new Error(`GuitarPolyphonicDetector reported ${squeakFp} false positives on wound-string slide squeak`);
}
// (iii) Weak-h1 / missing-fundamental (h1 = 0%) Low E2 [40] & Drop-D D2 [38] -> 0 octave errors
const synthGuitarTone = (midi, durSec, harms, bCoeff = 0.00008, amp = 0.16) => {
    const f0 = 440.0 * Math.pow(2, (midi - 69) / 12);
    const len = Math.floor(srGtr * durSec);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
        const t = i / srGtr;
        const env = Math.min(1, t / 0.006) * Math.exp(-t * 1.8);
        let s = 0;
        for (let h = 0; h < harms.length; h++) {
            const k = h + 1;
            const fk = k * f0 * Math.sqrt(1 + bCoeff * k * k);
            s += harms[h] * Math.sin(2 * Math.PI * fk * t);
        }
        out[i] = amp * env * s;
    }
    return out;
};
const runGtrDetClip = (detInst, pcm, opts = {}) => {
    detInst.resetState();
    let onsetMidis = null;
    let onsetNotes = null;
    let detectedChord = null;
    let lastActive = [];
    for (let pos = 0; pos + 4096 <= pcm.length; pos += 1024) {
        const r = detInst.detect(pcm.subarray(pos, pos + 4096), {
            nowMs: (opts.t0Ms || 1000) + ((pos + 4096) / srGtr) * 1000,
            expectedMidis: opts.expectedMidis || [],
            isChordExpected: Boolean(opts.isChordExpected)
        });
        if (r.onsetMidis && r.onsetMidis.length > 0 && !onsetMidis) {
            onsetMidis = [...r.onsetMidis].sort((a, b) => a - b);
            onsetNotes = r.onsetNotes || [];
        }
        if (r.detectedChord) detectedChord = r.detectedChord;
        if (r.activeMidis && r.activeMidis.length > 0) lastActive = [...r.activeMidis].sort((a, b) => a - b);
    }
    return { onsetMidis, onsetNotes, detectedChord, lastActive };
};
const e2WeakRes = runGtrDetClip(gtrDet, synthGuitarTone(40, 0.45, [0.0, 1.0, 0.82, 0.54, 0.34, 0.22, 0.14]), { isChordExpected: false });
if (JSON.stringify(e2WeakRes.onsetMidis) !== "[40]") {
    throw new Error(`GuitarPolyphonicDetector missing-h1 E2 failed: ${JSON.stringify(e2WeakRes.onsetMidis)}`);
}
gtrDet.setTuning("drop-d");
const d2WeakRes = runGtrDetClip(gtrDet, synthGuitarTone(38, 0.45, [0.0, 1.0, 0.85, 0.56, 0.36, 0.24, 0.15]), { isChordExpected: false });
if (JSON.stringify(d2WeakRes.onsetMidis) !== "[38]") {
    throw new Error(`GuitarPolyphonicDetector missing-h1 Drop-D D2 failed: ${JSON.stringify(d2WeakRes.onsetMidis)}`);
}
gtrDet.setTuning("standard");
// (iv) Staggered 4/5/6-string chords (D, C, Em) + power chord E5 symbol check
const synthGuitarChord = (midis, staggerSec = 0.014) => {
    const durSec = 0.55;
    const out = new Float32Array(Math.floor(srGtr * durSec));
    for (let idx = 0; idx < midis.length; idx++) {
        const m = midis[idx];
        const f0 = 440.0 * Math.pow(2, (m - 69) / 12);
        const start = Math.floor(idx * staggerSec * srGtr);
        const tmpl = CALIBRATED_GUITAR_PROFILE.templates[String(m)] || [0.6, 0.5, 0.35, 0.22, 0.14, 0.08];
        const bCoeff = CALIBRATED_GUITAR_PROFILE.inharmonicity?.[String(m)] || 0.0001;
        for (let i = start; i < out.length; i++) {
            const dt = (i - start) / srGtr;
            const env = Math.min(1, dt / 0.006) * Math.exp(-dt * 1.9);
            let s = 0;
            for (let h = 0; h < Math.min(8, tmpl.length); h++) {
                const k = h + 1;
                const fk = k * f0 * Math.sqrt(1 + bCoeff * k * k);
                s += tmpl[h] * Math.sin(2 * Math.PI * fk * dt);
            }
            out[i] += 0.12 * env * s;
        }
    }
    return out;
};
for (const [sym, truthMidis] of [
    ["D", [50, 57, 62, 66]],
    ["C", [48, 52, 55, 60, 64]],
    ["Em", [40, 47, 52, 55, 59, 64]]
]) {
    const cRes = runGtrDetClip(gtrDet, synthGuitarChord(truthMidis, 0.014), { expectedMidis: truthMidis, isChordExpected: true });
    if (JSON.stringify(cRes.onsetMidis) !== JSON.stringify(truthMidis) || identifyGuitarChord(cRes.onsetMidis) !== sym) {
        throw new Error(`GuitarPolyphonicDetector staggered ${sym} chord failed: onset=${JSON.stringify(cRes.onsetMidis)}, chord=${identifyGuitarChord(cRes.onsetMidis || [])}`);
    }
}
if (identifyGuitarChord([40, 47, 52]) !== "E5") {
    throw new Error(`identifyGuitarChord([40, 47, 52]) expected 'E5', got '${identifyGuitarChord([40, 47, 52])}'`);
}
// (v) All 5 same-pitch string-position pairs (45, 50, 55, 59, 64) classified cleanly
for (const midiKey of ["45", "50", "55", "59", "64"]) {
    const spEntry = CALIBRATED_GUITAR_PROFILE.stringProfiles[midiKey];
    for (const pos of spEntry.positions) {
        const midiNum = Number(midiKey);
        const h1 = midiNum <= 45 ? 0.55 : 1.0;
        const pRef = Math.max(h1, pos.r2);
        const amps = [h1, pos.r2 * pRef, pos.r3 * pRef, pos.r4 * pRef, pos.r5 * pRef, pos.r5 * pRef * 0.45];
        const spRes = runGtrDetClip(gtrDet, synthGuitarTone(midiNum, 0.40, amps, pos.inharmonicityB, 0.16), { expectedMidis: [midiNum], isChordExpected: false });
        const matched = (spRes.onsetNotes || []).find((n) => n.midi === midiNum);
        if (!matched || matched.detectedString !== pos.string || matched.detectedFret !== pos.fret || matched.stringLabel !== pos.label) {
            throw new Error(`Guitar 5-pair string classifier mismatch on ${pos.label}: got ${JSON.stringify(matched)}`);
        }
    }
}
print("PASS GuitarPolyphonicDetector & CALIBRATED_GUITAR_PROFILE (Silence=0 FP, Squeak=0 FP, 0%-h1 E2/D2 0 OctErr, 4/5/6-String Chords D/C/Em + E5, 5/5 Pairs=10/10 String Classifier).");

// 13e. GuitarTunerEngine, GuitarTunerModal & Mic Guitar (48 Hz) vs Ukulele (95 Hz) Tuner HPF
if (GUITAR_TUNING_PRESETS.length !== 6 || Math.abs(guitarTunerMidiToFreq(69, 432) - 432.0) > 1e-6) {
    throw new Error(`Expected 6 Guitar tuning presets & exact A4 calibration math, got ${GUITAR_TUNING_PRESETS.length}`);
}
const gtrTunerSil = new GuitarTunerEngine({ sampleRate: 48000, presetId: "standard" }).detect(new Float32Array(4096), { nowMs: 50 });
if (gtrTunerSil.active || !gtrTunerSil.silence) {
    throw new Error("GuitarTunerEngine false positive on digital silence");
}
const runGtrTunerSynth = (presetId, f0, harms, opts = {}) => {
    const sr = opts.sampleRate || 48000;
    const eng = new GuitarTunerEngine({ sampleRate: sr, presetId, a4Hz: opts.a4Hz || 440 });
    if (opts.mode === "chromatic") eng.setMode("chromatic");
    else if (Number.isInteger(opts.manualIdx)) eng.setMode("manual", opts.manualIdx);
    const len = Math.floor(sr * 0.72);
    const pcm = new Float32Array(len);
    for (let i = 0; i < len; i++) {
        const t = i / sr;
        let v = 0;
        for (let h = 0; h < harms.length; h++) v += harms[h] * Math.sin(2 * Math.PI * (h + 1) * f0 * t);
        pcm[i] = 0.16 * v;
    }
    let last = null;
    for (let pos = 0; pos + 4096 <= len; pos += 1024) {
        last = eng.detect(pcm.subarray(pos, pos + 4096), { nowMs: 500 + (pos / sr) * 1000 });
    }
    return last;
};
const gtE2ZeroH1 = runGtrTunerSynth("standard", 82.4069, [0.0, 1.0, 0.82, 0.54, 0.35, 0.22, 0.14]);
const gtD2ZeroH1 = runGtrTunerSynth("drop-d", 73.4162, [0.0, 1.0, 0.85, 0.56, 0.36, 0.24, 0.15]);
const gtD2At96k = runGtrTunerSynth("drop-d", 73.4162, [0.0, 1.0, 0.85, 0.56, 0.36, 0.24, 0.15], { sampleRate: 96000 });
const gtFlatG3 = runGtrTunerSynth("standard", 196.0 * Math.pow(2, -85 / 1200), [0.85, 0.70, 0.35, 0.18], { manualIdx: 3 });
const gtChrom432 = runGtrTunerSynth("standard", 432.0, [1.0, 0.4, 0.15], { mode: "chromatic", a4Hz: 432 });
if (
    !gtE2ZeroH1?.active || gtE2ZeroH1.targetString?.name !== "E2" || Math.abs(gtE2ZeroH1.centsFromTarget) > 0.5 ||
    !gtD2ZeroH1?.active || gtD2ZeroH1.targetString?.name !== "D2" || Math.abs(gtD2ZeroH1.centsFromTarget) > 0.5 ||
    !gtD2At96k?.active || gtD2At96k.targetString?.name !== "D2" || Math.abs(gtD2At96k.centsFromTarget) > 0.5 ||
    !gtFlatG3?.active || gtFlatG3.targetString?.name !== "G3" || Math.abs(gtFlatG3.centsFromTarget + 85) > 1.5 ||
    !gtChrom432?.active || gtChrom432.nearestNote?.noteName !== "A4" || Math.abs(gtChrom432.centsFromTarget) > 0.5
) {
    throw new Error(`GuitarTunerEngine synthetic verification failed: ${JSON.stringify({
        e2: gtE2ZeroH1?.centsFromTarget,
        d2: gtD2ZeroH1?.centsFromTarget,
        d2_96k: gtD2At96k?.centsFromTarget,
        flatG3: gtFlatG3?.centsFromTarget,
        chrom432: gtChrom432?.centsFromTarget
    })}`);
}
// 6/6 Standard hold-to-lock sequence
const gtrLockEng = new GuitarTunerEngine({ sampleRate: 48000, presetId: "standard" });
const stdGtrFreqs = [82.4069, 110.0, 146.8324, 196.0, 246.9417, 329.6276];
let gtrLockClock = 1000;
for (let si = 0; si < 6; si++) {
    const f0 = stdGtrFreqs[si];
    const pcm = new Float32Array(Math.floor(48000 * 0.72));
    for (let i = 0; i < pcm.length; i++) {
        const t = i / 48000;
        const h1 = si === 0 ? 0.15 : 0.75;
        pcm[i] = 0.16 * (h1 * Math.sin(2 * Math.PI * f0 * t) + 0.9 * Math.sin(4 * Math.PI * f0 * t) + 0.55 * Math.sin(6 * Math.PI * f0 * t));
    }
    for (let pos = 0; pos + 4096 <= pcm.length; pos += 1024) {
        gtrLockEng.detect(pcm.subarray(pos, pos + 4096), { nowMs: gtrLockClock });
        gtrLockClock += 21.333;
    }
    gtrLockClock += 400;
}
if (!gtrLockEng.tunedStrings.every(Boolean)) {
    throw new Error(`GuitarTunerEngine failed 6/6 string hold-to-lock sequence: ${JSON.stringify(gtrLockEng.tunedStrings)}`);
}
// Verify PianoMicrophone Guitar HPF (58 Hz std, 48 Hz drop-d, 48 Hz tuner mode vs Ukulele 95 Hz)
const testMicGtr = new PianoMicrophone(null, { instrument: "guitar", guitarTuning: "standard" });
if (testMicGtr._getTargetHpfHz() !== 58) {
    throw new Error(`Expected Guitar Standard default HPF 58 Hz, got ${testMicGtr._getTargetHpfHz()}`);
}
testMicGtr.setGuitarTuning("drop-d");
if (testMicGtr._getTargetHpfHz() !== 48) {
    throw new Error(`Expected Guitar Drop-D default HPF 48 Hz, got ${testMicGtr._getTargetHpfHz()}`);
}
testMicGtr.setGuitarTuning("standard");
let gtrTunerFrames = 0;
testMicGtr.setTunerMode(true, () => { gtrTunerFrames++; });
if (testMicGtr._getTargetHpfHz() !== 48) {
    throw new Error(`Expected Guitar Tuner mode HPF 48 Hz, got ${testMicGtr._getTargetHpfHz()}`);
}
testMicGtr._processFrame(new Float32Array(4096));
testMicGtr.setTunerMode(false);
if (gtrTunerFrames !== 1 || testMicGtr._getTargetHpfHz() !== 58) {
    throw new Error(`PianoMicrophone Guitar tunerMode routing/restore failed: routed=${gtrTunerFrames}, hpf=${testMicGtr._getTargetHpfHz()}`);
}
const gtrSynth = new GuitarSynthesizer(testSynth);
const testGtrTunerModal = new GuitarTunerModal(gtrSynth, testMicGtr);
testGtrTunerModal.setPreset("dadgad");
testGtrTunerModal.setA4Hz(442);
if (testGtrTunerModal.getPreset().id !== "dadgad" || testGtrTunerModal.engine.a4Hz !== 442) {
    throw new Error("GuitarTunerModal preset/A4 state update failed");
}
testGtrTunerModal.setPreset("standard");
testGtrTunerModal.setA4Hz(440);
print("PASS Guitar Tuner DSP & Modal (6 presets, A4 432/440/442Hz, 0%-h1 E2/D2 <0.5c @48k/96k, 6/6 lock, Mic Guitar 48Hz vs Ukulele 95Hz HPF).");

// 13f. GuitarTabRenderer, GuitarFretboard, GuitarSynthesizer, 36-Step Trainer Curriculum & DatasetStorage('guitar')
const gtrRenderer = new GuitarTabRenderer(mockCanvas);
if (mapPitchToGuitarTab(40).string !== 5 || mapPitchToGuitarTab(40).fret !== 0 || mapPitchToGuitarTab(64).string !== 0 || mapPitchToGuitarTab(64).fret !== 0) {
    throw new Error("mapPitchToGuitarTab open-string mapping failed");
}
gtrRenderer.addHitFeedback("MISSED", "#64748B", true, { kind: "missed", pitch: 40 });
if (gtrRenderer.hitTexts.length !== 0 || gtrRenderer.particles.length !== 0) {
    throw new Error("GuitarTabRenderer spawned popups/particles on MISSED note");
}
const gtrBall = gtrRenderer.computeBallPosition(gtrEmChordNotes, 0.0, { playheadX: 312, boardTop: 90, boardHeight: 260 });
if (!gtrBall || !Number.isFinite(gtrBall.y)) {
    throw new Error("GuitarTabRenderer.computeBallPosition failed");
}
gtrRenderer.render({
    currentTime: 0.2,
    startTime: -2.0,
    leadInBeats: 4,
    firstNoteTime: 0.0,
    isPlaying: true,
    currentBpm: 96,
    song: { id: "gtr_render_smoke", instrument: "guitar", bpm: 96, beatsPerMeasure: 4, timeSignature: [4, 4], chords: ["D", "F"], notes: [...gtrDChordNotes, ...gtrFChordNotes.map((n) => ({ ...n, time: 1.0 }))] },
    score: 600,
    streak: 6,
    multiplier: 2,
    isWaiting: false,
    waitTargetNote: null,
    waitTargetChord: [],
    activeHands: { left: true, right: true }
});

const gtrFretboard = new GuitarFretboard(makeMockEl());
gtrFretboard.pressKey(59, null, "playing", { string: 2, fret: 4 });
if (!gtrFretboard.activeCells.has("2:4") || gtrFretboard.activeCells.has("1:0")) {
    throw new Error("GuitarFretboard.pressKey(59, ..., {string:2, fret:4}) lit wrong cell");
}
gtrFretboard.setTunerState({ active: true, midi: 59, cents: 0, detectedString: 2, detectedFret: 4, stringLabel: "G3·f4" });
if (gtrFretboard.tunerDotElements[1]?.classList.contains("in-tune") || gtrFretboard.tunerDotElements[1]?.classList.contains("off-tune")) {
    throw new Error("GuitarFretboard.setTunerState lit Open B3 nut dot on fretted G3·f4");
}
gtrFretboard.setTunerState({ active: true, midi: 59, cents: 0, detectedString: 1, detectedFret: 0, stringLabel: "B3·O" });
if (!gtrFretboard.tunerDotElements[1]?.classList.contains("in-tune")) {
    throw new Error("GuitarFretboard.setTunerState did not light Open B3 nut dot on Open B3");
}
gtrFretboard.setTargetNotes(gtrDChordNotes);
if (!gtrFretboard.mutedTabStrings.has(5) || !gtrFretboard.mutedTabStrings.has(4)) {
    throw new Error(`GuitarFretboard.setTargetNotes(D) did not mark E2/A2 muted: ${JSON.stringify([...gtrFretboard.mutedTabStrings])}`);
}
gtrFretboard.setTargetNotes(gtrFChordNotes);
if (!gtrFretboard.activeBarre || gtrFretboard.activeBarre.fret !== 1) {
    throw new Error(`GuitarFretboard.setTargetNotes(F) did not compute fret-1 barre: ${JSON.stringify(gtrFretboard.activeBarre)}`);
}
gtrFretboard.clearAll();

if (
    GUITAR_SPEC.numStrings !== 6 ||
    GUITAR_TRAINING_CURRICULUM.length !== 36 ||
    GUITAR_TRAINING_CURRICULUM.filter((s) => s.quickEssential).length !== 16 ||
    GUITAR_PLAYER_VIEW_STRINGS[0].openMidi !== 40 ||
    GUITAR_PLAYER_VIEW_STRINGS[5].openMidi !== 64 ||
    !GUITAR_TRAINING_CURRICULUM.some((s) => s.id === "gtr_step_32_e2_fret5_a2") ||
    !GUITAR_TRAINING_CURRICULUM.some((s) => s.id === "gtr_step_36_b3_fret5_e4")
) {
    throw new Error("js/trainer/guitar_curriculum.js 36-step / Quick-16 / Player's-View invariants failed");
}
const gtrStorage = new DatasetStorage("guitar");
if (
    gtrStorage.getInstrument() !== "guitar" ||
    gtrStorage.storageKey !== "music_learner_guitar_dataset_manifest_v1" ||
    gtrStorage.apiBase !== "/api/dataset/guitar" ||
    gtrStorage.samplesUrlPrefix !== "/audio_dataset/guitar/samples" ||
    gtrStorage.zipFilename !== "guitar_acoustic_dataset.zip"
) {
    throw new Error(`DatasetStorage('guitar') config mismatch: ${JSON.stringify(gtrStorage)}`);
}
print("PASS GuitarTabRenderer, GuitarFretboard (78 cells/muted X/barre), GuitarSynthesizer, 36-Step (Quick 16) Trainer & DatasetStorage('guitar').");

// 13g. NoteEvaluator (Guitar 0.125s Strum Stagger & 5 Unison Pairs) + GameEngine (4-Way Swap, Fingering Skip, Headphone Split)
const evGtrStagger = new NoteEvaluator({ mode: "flow" });
evGtrStagger.loadSong({
    id: "gtr_stagger_test",
    instrument: "guitar",
    bpm: 100,
    notes: gtrEmChordNotes
});
// Anchor Low E2 at t=0.00s, remaining 5 strings staggered up to +0.118s (> 0.095s Ukulele limit, within 0.125s Guitar tolerance!)
evGtrStagger.evaluatePlayedNotes([40], 0.00);
evGtrStagger.evaluatePlayedNotes([47, 52], 0.055);
evGtrStagger.evaluatePlayedNotes([55, 59, 64], 0.118);
evGtrStagger.checkMissedNotes(2.0);
if (evGtrStagger.noteStats.perfect + evGtrStagger.noteStats.good !== 6 || evGtrStagger.noteStats.missed !== 0 || evGtrStagger.noteStats.wrong !== 0) {
    throw new Error(`NoteEvaluator Guitar 0.125s strum stagger failed: ${JSON.stringify(evGtrStagger.noteStats)}`);
}
// All 5 calibrated unison string pairs enforced in solo mode
const gtrPairs = [
    [45, 5, 5, 4, 0], // E2·f5 vs A2·O
    [50, 4, 5, 3, 0], // A2·f5 vs D3·O
    [55, 3, 5, 2, 0], // D3·f5 vs G3·O
    [59, 2, 4, 1, 0], // G3·f4 vs B3·O
    [64, 1, 5, 0, 0]  // B3·f5 vs E4·O
];
for (const [midi, frettedStr, frettedFret, openStr, openFret] of gtrPairs) {
    const evPair = new NoteEvaluator({ mode: "flow" });
    evPair.loadSong({
        id: `gtr_pair_${midi}`,
        instrument: "guitar",
        bpm: 100,
        notes: [{ pitch: midi, time: 0.0, duration: 0.7, string: frettedStr, fret: frettedFret, hand: "right", lane: "melody" }]
    });
    const wrongOpen = evPair.evaluatePlayedNotes([midi], 0.0, {
        [midi]: { detectedString: openStr, detectedFret: openFret, stringConfidence: 0.96, stringCalibrated: true, explicitPosition: false }
    });
    const rightFretted = evPair.evaluatePlayedNotes([midi], 0.02, {
        [midi]: { detectedString: frettedStr, detectedFret: frettedFret, stringConfidence: 0.96, stringCalibrated: true, explicitPosition: false }
    });
    if (!wrongOpen || wrongOpen.results[0].status !== "WRONG NOTE" || !rightFretted || rightFretted.results[0].status !== "PERFECT") {
        throw new Error(`Guitar unison pair MIDI ${midi} evaluator check failed`);
    }
}
// GameEngine 4-way swap (Piano -> Ukulele -> Guitar -> Vocal -> Piano), fingering skip & Guitar Headphone Split
const gtrSplitSong = {
    id: "gtr_split_test",
    instrument: "guitar",
    title: "Guitar Headphone Split & Fingering Skip Test",
    bpm: 100,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    keySignature: "Em",
    backingStyle: "acoustic_pop",
    chords: ["Em"],
    notes: gtrEmChordNotes
};
testGame.setInstrumentContext({ instrument: "ukulele", renderer: ukuRenderer, keyboard: null, synth: ukuSynth });
testGame.setInstrumentContext({ instrument: "guitar", renderer: gtrRenderer, keyboard: gtrFretboard, synth: gtrSynth });
testGame.setMode("flow");
testGame.loadSong(JSON.parse(JSON.stringify(gtrSplitSong)));
// Verify PianoFingeringEngine did NOT overwrite Guitar string/fret/finger metadata
if (testGame.song.notes[0].string !== gtrEmChordNotes[0].string || testGame.song.notes[0].fret !== gtrEmChordNotes[0].fret || testGame.song.notes[0].finger !== gtrEmChordNotes[0].finger) {
    throw new Error("GameEngine.loadSong overwrote Guitar string/fret/finger metadata with PianoFingeringEngine");
}
testGame.seek(0.0);
testGame.setReferenceAudio(false);
testGame.setBackingAudio(true);
const gtrStrumBeforeOff = gtrSynth.playStrumCount + gtrSynth.playNoteCount;
const gtrBackingBeforeOff = testGame.backingTrack.stats.totalScheduledNodes;
testGame.play();
testGame.step(0.15);
testGame.step(0.35);
if ((gtrSynth.playStrumCount + gtrSynth.playNoteCount) !== gtrStrumBeforeOff) {
    throw new Error("Guitar Play-Along OFF failed to mute GuitarSynthesizer guide notes/strums");
}
if (testGame.backingTrack.stats.totalScheduledNodes <= gtrBackingBeforeOff) {
    throw new Error("BackingTrackEngine stopped in Guitar mode when Play-Along was OFF");
}
testGame.pause();
testGame.restart();
testGame.seek(0.0);
testGame.setReferenceAudio(true);
const gtrStrumBeforeOn = gtrSynth.playStrumCount + gtrSynth.playNoteCount;
testGame.play();
testGame.step(0.15);
testGame.step(0.35);
if ((gtrSynth.playStrumCount + gtrSynth.playNoteCount) <= gtrStrumBeforeOn) {
    throw new Error("Guitar Play-Along ON did not trigger GuitarSynthesizer guide strum");
}
testGame.pause();
if (testGame.backingTrack.getActiveVoiceCount() !== 0) {
    throw new Error("Guitar pause() left active voices in BackingTrackEngine");
}
testGame.setInstrumentContext({ instrument: "vocal", renderer: vocRenderer, keyboard: vocBoard, synth: vocSynth });
testGame.setInstrumentContext({ instrument: "piano", renderer, keyboard: null, synth: testSynth });
print("PASS NoteEvaluator (Guitar 0.125s Strum Stagger, 5/5 Unison Pairs) & GameEngine (4-Way Swap, Fingering Skip, Headphone Split).");

// 13h. 4-Way ProgressManager Isolation (Piano vs Ukulele vs Guitar vs Vocal) & PracticeSessionRecorder('guitar')
const pmGtr = new ProgressManager({
    storage: mockStorage,
    storageKey: GUITAR_STORAGE_KEY,
    curriculum: GUITAR_CURRICULUM,
    ranks: GUITAR_RANKS,
    achievements: GUITAR_ACHIEVEMENT_DEFINITIONS,
    instrument: "guitar"
});
pmGtr.recordPartCompletion("gtr_l1_1_p1", { accuracy: 96, score: 2100, mode: "flow", playedAt: "2026-11-12T16:00:00Z" });
pmGtr.recordPartCompletion("gtr_l1_1_p2", { accuracy: 94, score: 2200, mode: "flow", playedAt: "2026-11-12T16:05:00Z" });
pmGtr.recordPartCompletion("gtr_l1_1_p3", { accuracy: 98, score: 2600, mode: "flow", playedAt: "2026-11-12T16:10:00Z" });
pmGtr.recordSongCompletion("wise_men_say", { accuracy: 89, score: 12000, mode: "flow", playedAt: "2026-11-12T16:15:00Z" });
const pmGtrReload = new ProgressManager({
    storage: mockStorage,
    storageKey: GUITAR_STORAGE_KEY,
    curriculum: GUITAR_CURRICULUM,
    ranks: GUITAR_RANKS,
    achievements: GUITAR_ACHIEVEMENT_DEFINITIONS,
    instrument: "guitar"
});
const pmPianoCheck4 = new ProgressManager({ storage: mockStorage, curriculum: PIANO_CURRICULUM });
const pmUkuCheck4 = new ProgressManager({
    storage: mockStorage,
    storageKey: UKULELE_STORAGE_KEY,
    curriculum: UKULELE_CURRICULUM,
    ranks: UKULELE_RANKS,
    achievements: UKULELE_ACHIEVEMENT_DEFINITIONS,
    instrument: "ukulele"
});
const pmVocCheck4 = new ProgressManager({
    storage: mockStorage,
    storageKey: VOCAL_STORAGE_KEY,
    curriculum: VOCAL_CURRICULUM,
    ranks: VOCAL_RANKS,
    achievements: VOCAL_ACHIEVEMENT_DEFINITIONS,
    instrument: "vocal"
});
if (
    GUITAR_STORAGE_KEY !== "music_learner_guitar_progress_v1" ||
    UKULELE_STORAGE_KEY !== "music_learner_ukulele_progress_v1" ||
    VOCAL_STORAGE_KEY !== "music_learner_vocal_progress_v1" ||
    ProgressManager.STORAGE_KEY !== "music_learner_piano_progress_v1" ||
    GUITAR_RANKS.length !== 6 ||
    GUITAR_ACHIEVEMENT_DEFINITIONS.length !== 8 ||
    !pmGtrReload.isLessonCompleted("gtr_l1_lesson_1") ||
    pmPianoCheck4.isPartCompleted("gtr_l1_1_p1") ||
    pmUkuCheck4.isPartCompleted("gtr_l1_1_p1") ||
    pmVocCheck4.isPartCompleted("gtr_l1_1_p1") ||
    pmGtrReload.isPartCompleted("l1_1_p1") ||
    pmGtrReload.isPartCompleted("uku_l1_1_p1") ||
    pmGtrReload.isPartCompleted("voc_l1_1_p1") ||
    pmPianoCheck4.getSongProgress("wise_men_say").bestAccuracy !== 94 ||
    pmUkuCheck4.getSongProgress("wise_men_say").bestAccuracy !== 91 ||
    pmGtrReload.getSongProgress("wise_men_say").bestAccuracy !== 89 ||
    pmVocCheck4.getSongProgress("wise_men_say").bestAccuracy !== 97
) {
    throw new Error("4-way ProgressManager isolation (Piano vs Ukulele vs Guitar vs Vocal) failed");
}
const sRecGtr = new PracticeSessionRecorder();
sRecGtr.beginSession({
    instrument: "guitar",
    sessionType: "lesson_part",
    sessionId: "gtr_l1_1_p1",
    pieceTitle: "Six Steel Strings",
    bpm: 72,
    guitarTuning: "standard"
});
sRecGtr.startOrResume(-2.0, { mode: "flow" });
sRecGtr.pushAudioFrame(new Float32Array(4096).fill(0.11), { sampleRate: 48000, hopSize: 1024, usingWorklet: true, rms: 0.11 }, { currentTime: 0.02, isWaiting: false });
sRecGtr.pause(0.08);
const gtrBuilt = sRecGtr.buildPayload(
    { accuracy: 96, perfectCount: 1, goodCount: 0, missedCount: 0, wrongCount: 0, totalActiveNotes: 1 },
    { guitarTuning: "standard" }
);
if (
    !gtrBuilt ||
    gtrBuilt.telemetry.instrument !== "guitar" ||
    gtrBuilt.telemetry.playback?.guitarTuning !== "standard" ||
    gtrBuilt.wavBuffer.byteLength !== 44 + 4096 * 2
) {
    throw new Error(`PracticeSessionRecorder guitar WAV/telemetry payload mismatch: ${JSON.stringify(gtrBuilt?.telemetry)}`);
}
print("PASS 4-Way ProgressManager Isolation (Piano/Ukulele/Guitar/Vocal) & PracticeSessionRecorder 'guitar' WAV/Telemetry verification.");

// 14. Subtle 4-Tier Conservatory Feedback Palette & Decoupled Open-String Finger-0 Palette Across All 4 Instruments
if (
    UKULELE_FINGER_PALETTE[0]?.primary?.toUpperCase() !== "#DCE3EC" ||
    UKULELE_FINGER_PALETTE[0]?.text?.toUpperCase() !== "#0F172A" ||
    GUITAR_FINGER_PALETTE[0]?.primary?.toUpperCase() !== "#DCE3EC" ||
    GUITAR_FINGER_PALETTE[0]?.text?.toUpperCase() !== "#0F172A" ||
    FINGER_PALETTE[1]?.primary?.toUpperCase() !== "#48A870"
) {
    throw new Error(
        `Decoupled Open-String vs Piano-Thumb palette mismatch: uku0=${JSON.stringify(UKULELE_FINGER_PALETTE[0])}, gtr0=${JSON.stringify(GUITAR_FINGER_PALETTE[0])}, piano1=${JSON.stringify(FINGER_PALETTE[1])}`
    );
}
for (const [label, pal] of [
    ["FEEDBACK_COLORS", FEEDBACK_COLORS],
    ["Ukulele FEEDBACK_TIER_PALETTE", UKU_FEEDBACK_PALETTE],
    ["Guitar FEEDBACK_TIER_PALETTE", GTR_FEEDBACK_PALETTE]
]) {
    if (
        pal.perfect?.primary?.toUpperCase() !== "#5EB88A" ||
        pal.good?.primary?.toUpperCase() !== "#9FD6B7" ||
        pal.early?.primary?.toUpperCase() !== "#D9B86C" ||
        pal.late?.primary?.toUpperCase() !== "#D9B86C" ||
        pal.missed?.primary?.toUpperCase() !== "#C97A7E"
    ) {
        throw new Error(`${label} canonical 4-tier hex palette mismatch: ${JSON.stringify(pal)}`);
    }
}

// 14a. NoteEvaluator Flow 4-tier timing grades (perfect, good, early, late, missed) across Piano, Ukulele & Guitar
for (const instName of ["piano", "ukulele", "guitar"]) {
    const missLog = [];
    const evTier = new NoteEvaluator({
        mode: "flow",
        onMiss: (_pitch, status, color) => { missLog.push({ status, color }); }
    });
    const basePitch = instName === "guitar" ? 50 : 60;
    const tierSong = {
        id: `tier_test_${instName}`,
        instrument: instName,
        bpm: 100,
        notes: [
            { pitch: basePitch,     time: 1.0, duration: 0.4, clef: "treble", hand: "right", lane: instName === "piano" ? undefined : "melody" },
            { pitch: basePitch + 2, time: 2.0, duration: 0.4, clef: "treble", hand: "right", lane: instName === "piano" ? undefined : "melody" },
            { pitch: basePitch + 4, time: 3.0, duration: 0.4, clef: "treble", hand: "right", lane: instName === "piano" ? undefined : "melody" },
            { pitch: basePitch + 5, time: 4.0, duration: 0.4, clef: "treble", hand: "right", lane: instName === "piano" ? undefined : "melody" },
            { pitch: basePitch + 7, time: 5.0, duration: 0.4, clef: "treble", hand: "right", lane: instName === "piano" ? undefined : "melody" }
        ]
    };
    evTier.loadSong(tierSong);
    const rPerf  = evTier.evaluatePlayedNotes([basePitch],     1.05);  // +0.05s <= 0.14s -> perfect
    const rGood  = evTier.evaluatePlayedNotes([basePitch + 2], 2.20);  // +0.20s in (0.14, 0.28] -> good
    const rEarly = evTier.evaluatePlayedNotes([basePitch + 4], 2.65);  // -0.35s in [-0.42, -0.28) -> early
    const rLate  = evTier.evaluatePlayedNotes([basePitch + 5], 4.35);  // +0.35s in (0.28, 0.42] -> late
    evTier.checkMissedNotes(5.35); // +0.35s <= 0.42s offTimeWindowSec -> MUST NOT miss yet!
    if (evTier.noteStats.missed !== 0) {
        throw new Error(`[${instName}] Note missed prematurely at +0.35s (before 0.42s offTimeWindowSec)`);
    }
    evTier.checkMissedNotes(5.65); // past offTimeWindowSec + strum stagger -> MUST miss with #C97A7E
    if (
        rPerf?.results[0]?.quality !== "perfect" || rPerf.results[0].color.toUpperCase() !== "#5EB88A" ||
        rGood?.results[0]?.quality !== "good" || rGood.results[0].color.toUpperCase() !== "#9FD6B7" ||
        rEarly?.results[0]?.quality !== "early" || rEarly.results[0].color.toUpperCase() !== "#D9B86C" ||
        rLate?.results[0]?.quality !== "late" || rLate.results[0].color.toUpperCase() !== "#D9B86C" ||
        evTier.noteStats.perfect !== 1 ||
        evTier.noteStats.good !== 1 ||
        evTier.noteStats.early !== 1 ||
        evTier.noteStats.late !== 1 ||
        evTier.noteStats.earlyLate !== 2 ||
        evTier.noteStats.missed !== 1 ||
        evTier.notes[4].hitQuality !== "missed" ||
        missLog.length !== 1 ||
        missLog[0].color.toUpperCase() !== "#C97A7E"
    ) {
        throw new Error(`[${instName}] 4-tier evaluator grading mismatch: stats=${JSON.stringify(evTier.noteStats)}, missLog=${JSON.stringify(missLog)}`);
    }
}

// 14b. NoteEvaluator Vocal Flow 4-tier grading (perfect, good, early/late partial, missed #C97A7E)
const vocTierMissColors = [];
const evVocTier = new NoteEvaluator({
    mode: "flow",
    onMiss: (_pitch, _status, color) => { vocTierMissColors.push(color); }
});
evVocTier.loadSong({
    id: "voc_tier_test",
    instrument: "vocal",
    saMidi: 49,
    tuning: "just",
    bpm: 80,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    backingStyle: "tanpura_teentaal",
    notes: [
        { pitch: 49, swaraOffset: 0, targetFreqHz: fSaMale, time: 0.0, duration: 1.0, lane: "vocal", hand: "right", clef: "treble", swaraCode: "S", swaraColor: "#48A870" },
        { pitch: 49, swaraOffset: 0, targetFreqHz: fSaMale, time: 1.4, duration: 1.0, lane: "vocal", hand: "right", clef: "treble", swaraCode: "S", swaraColor: "#48A870" },
        { pitch: 49, swaraOffset: 0, targetFreqHz: fSaMale, time: 2.8, duration: 1.0, lane: "vocal", hand: "right", clef: "treble", swaraCode: "S", swaraColor: "#48A870" },
        { pitch: 49, swaraOffset: 0, targetFreqHz: fSaMale, time: 4.2, duration: 1.0, lane: "vocal", hand: "right", clef: "treble", swaraCode: "S", swaraColor: "#48A870" }
    ]
});
// Note 0: ~80% hold -> perfect
for (let t = 0.05; t <= 0.90; t += hopSec) {
    evVocTier.evaluateVocalFrame({ isVoiced: true, centerFreq: fSaMale, instantFreq: fSaMale, rawMidi: 49, swaraSymbol: "S" }, t, hopSec);
}
// Note 1: ~50% hold -> good
for (let t = 1.65; t <= 2.15; t += hopSec) {
    evVocTier.evaluateVocalFrame({ isVoiced: true, centerFreq: fSaMale, instantFreq: fSaMale, rawMidi: 49, swaraSymbol: "S" }, t, hopSec);
}
// Note 2: ~30% late-shifted hold -> late
for (let t = 3.48; t <= 3.78; t += hopSec) {
    evVocTier.evaluateVocalFrame({ isVoiced: true, centerFreq: fSaMale, instantFreq: fSaMale, rawMidi: 49, swaraSymbol: "S" }, t, hopSec);
}
// Note 3: silence -> missed (#C97A7E)
evVocTier.evaluateVocalFrame({ isVoiced: false, silence: true }, 5.80, hopSec);
if (
    evVocTier.notes[0].hitQuality !== "perfect" ||
    evVocTier.notes[1].hitQuality !== "good" ||
    evVocTier.notes[2].hitQuality !== "late" ||
    evVocTier.notes[3].hitQuality !== "missed" ||
    vocTierMissColors.length !== 1 ||
    vocTierMissColors[0].toUpperCase() !== "#C97A7E"
) {
    throw new Error(`Vocal Flow 4-tier grading mismatch: qualities=${JSON.stringify(evVocTier.notes.map((n) => n.hitQuality))}, missColors=${JSON.stringify(vocTierMissColors)}`);
}

// 14c. All 4 Renderers (subtle whisper/ripple on early/late, 0 banners on missed) & All 4 Docks (.hit-* flash classes)
for (const [rName, rInst] of [
    ["Piano", renderer],
    ["Ukulele", ukuRenderer],
    ["Guitar", gtrRenderer],
    ["Vocal", vocRenderer]
]) {
    if (typeof rInst.setActiveHands === "function") {
        rInst.setActiveHands({ left: true, right: true });
    }
    rInst.hitTexts = [];
    rInst.particles = [];
    rInst.ripples = [];
    rInst.addHitFeedback("MISSED", "#C97A7E", true, { kind: "missed", pitch: 60 });
    if (rInst.hitTexts.length !== 0 || rInst.particles.length !== 0 || rInst.ripples.length !== 0) {
        throw new Error(`${rName} renderer spawned popups/particles/ripples on MISSED note`);
    }
    rInst.addHitFeedback("EARLY", "#D9B86C", true, { kind: "early", pitch: 60, note: { pitch: 60, clef: "treble", string: 0, fret: 0, swaraOffset: 0 } });
    if (rInst.hitTexts.length !== 1 || rInst.hitTexts[0].text !== "Early") {
        throw new Error(`${rName} renderer did not emit subtle 'Early' whisper: ${JSON.stringify(rInst.hitTexts)}`);
    }
}
const mockKbContainer = makeMockEl();
const testPianoKb = new PianoKeyboard(mockKbContainer);
for (const [q, cls] of [["perfect", "hit-perfect"], ["good", "hit-good"], ["early", "hit-early"], ["late", "hit-late"], ["missed", "hit-missed"]]) {
    testPianoKb.flashHit(60, q);
    if (!testPianoKb.keyElements.get(60)?.classList.contains(cls)) {
        throw new Error(`PianoKeyboard.flashHit(60, '${q}') missing class '${cls}'`);
    }
    testFretboard.flashHit(69, q, { string: 0, fret: 0 });
    if (!testFretboard.cellElements.get("0:0")?.classList.contains(cls)) {
        throw new Error(`UkuleleFretboard.flashHit(69, '${q}') missing class '${cls}'`);
    }
    gtrFretboard.flashHit(64, q, { string: 0, fret: 0 });
    if (!gtrFretboard.cellElements.get("0:0")?.classList.contains(cls)) {
        throw new Error(`GuitarFretboard.flashHit(64, '${q}') missing class '${cls}'`);
    }
    vocBoard.flashHit(56, q, { swaraOffset: 0 });
    if (!vocBoard.padElements.get(0)?.classList.contains(cls)) {
        throw new Error(`VocalSwaraBoard.flashHit(56, '${q}') missing class '${cls}'`);
    }
}
print("PASS Subtle 4-Tier Conservatory Feedback Palette & Grading (Perfect #5EB88A, Good #9FD6B7, Early/Late #D9B86C, Missed #C97A7E) across all 4 Instruments, Renderers & Docks.");

// 15. Beat-Phase & On-Beat Alignment Verification (Ukulele & Guitar L1-L2 Curricula, Arranged Songs, BackingTrackEngine & GameEngine Lookahead)
// 15a. Beginner L1-L2 chord strums must have 0 unanchored off-beat strums
for (const [instLabel, currArr] of [["Ukulele", UKULELE_CURRICULUM], ["Guitar", GUITAR_CURRICULUM]]) {
    for (const lv of currArr) {
        if (lv.comingSoon || !Array.isArray(lv.lessons) || lv.lessons.length === 0) continue;
        for (const les of lv.lessons) {
            for (const p of les.parts) {
                const beatSec = 60.0 / p.song.bpm;
                const onBeats = new Set();
                for (const n of p.song.notes) {
                    const b = n.time / beatSec;
                    if (Math.abs(b - Math.round(b)) < 0.05) onBeats.add(Math.round(b));
                }
                for (const n of p.song.notes) {
                    const b = n.time / beatSec;
                    if (Math.abs(b - Math.round(b)) >= 0.05) {
                        const floorB = Math.floor(b + 1e-6);
                        if (lv.level <= 2 && p.partType === "chords" && !onBeats.has(floorB)) {
                            throw new Error(`${instLabel} Level ${lv.level} chords part ${p.id} has unanchored off-beat strum at beat ${b.toFixed(3)}`);
                        }
                    }
                }
            }
        }
    }
}
// 15b. Arranged Ukulele & Guitar Repertoire Song chord tracks anchor every chord bar cleanly on integer beats
for (const s of allEightSongs) {
    for (const [instLabel, arrFn] of [
        ["Ukulele", (song) => UkuleleArranger.arrangeSongForUkulele(song)],
        ["Guitar", (song) => GuitarArranger.arrangeSongForGuitar(song)]
    ]) {
        const arr = arrFn(s);
        const beatSec = 60.0 / arr.bpm;
        const chdNotes = arr.notes.filter((n) => n.lane === "chords");
        const chdOnBeats = new Set();
        for (const n of chdNotes) {
            const b = n.time / beatSec;
            if (Math.abs(b - Math.round(b)) < 0.05) chdOnBeats.add(Math.round(b));
        }
        for (const n of chdNotes) {
            const b = n.time / beatSec;
            if (Math.abs(b - Math.round(b)) >= 0.05 && !chdOnBeats.has(Math.floor(b + 1e-6))) {
                throw new Error(`${instLabel} arranged song ${s.id} chord track has unanchored off-beat strum at beat ${b.toFixed(3)}`);
            }
        }
    }
}
// 15c. BackingTrackEngine on-beat arps & lead-in count-in alignment (acoustic_pop 4/4 & 2/4, warm_pad, waltz_chamber)
for (const cfg of [
    { style: "acoustic_pop", bpm: 100, beatsPerMeasure: 4, timeSignature: [4, 4] },
    { style: "acoustic_pop", bpm: 100, beatsPerMeasure: 2, timeSignature: [2, 4] },
    { style: "warm_pad",     bpm: 84,  beatsPerMeasure: 4, timeSignature: [4, 4] },
    { style: "waltz_chamber", bpm: 96, beatsPerMeasure: 3, timeSignature: [3, 4] }
]) {
    const btCtx = createMockAudioContext();
    const bt = new BackingTrackEngine(btCtx);
    bt.setEnabled(true);
    const beatSec = 60.0 / cfg.bpm;
    const arpBeats = [];
    const leadInBrushBeats = [];
    const origArp = bt._triggerArpPluck.bind(bt);
    const origBrush = bt._triggerBrush.bind(bt);
    let inLeadInPhase = true;
    bt._triggerArpPluck = (midi, t0, dur, gain, pan) => {
        arpBeats.push((t0 - 1.0) / beatSec);
        return origArp(midi, t0, dur, gain, pan);
    };
    bt._triggerBrush = (t0, dur, gain, pan) => {
        if (inLeadInPhase) leadInBrushBeats.push((t0 - 1.0) / beatSec);
        return origBrush(t0, dur, gain, pan);
    };
    const btSong = {
        id: `bt_phase_${cfg.style}_${cfg.beatsPerMeasure}`,
        bpm: cfg.bpm,
        beatsPerMeasure: cfg.beatsPerMeasure,
        timeSignature: cfg.timeSignature,
        keySignature: "C",
        backingStyle: cfg.style,
        chords: ["C", "G"],
        notes: [{ pitch: 60, time: 0.0, duration: 0.5, hand: "right", clef: "treble" }]
    };
    bt.prepareSong(btSong);
    // Advance from lead-in (-beatsPerMeasure beats) through bar 0
    const startScoreSec = -cfg.beatsPerMeasure * beatSec;
    btCtx.currentTime = 1.0 + startScoreSec;
    for (let sSec = startScoreSec; sSec <= cfg.beatsPerMeasure * beatSec; sSec += 0.02) {
        inLeadInPhase = sSec < -0.005;
        btCtx.currentTime = 1.0 + sSec;
        bt.onTick(sSec, true, false, 1.0);
    }
    for (const lb of leadInBrushBeats) {
        if (Math.abs(lb - Math.round(lb)) > 0.05) {
            throw new Error(`BackingTrackEngine lead-in brush fired off-beat (${lb.toFixed(3)}) in ${cfg.style} ${cfg.timeSignature.join("/")}`);
        }
    }
    if (cfg.style === "acoustic_pop" || cfg.style === "warm_pad") {
        if (arpBeats.length === 0) {
            throw new Error(`BackingTrackEngine ${cfg.style} fired 0 harmonic arps`);
        }
        for (const ab of arpBeats) {
            if (Math.abs(ab - Math.round(ab)) > 0.05) {
                throw new Error(`BackingTrackEngine ${cfg.style} (${cfg.timeSignature.join("/")}) fired off-beat harmonic arp at beat ${ab.toFixed(3)}`);
            }
        }
    }
    bt.stopAll();
    if (bt.getActiveVoiceCount() !== 0) {
        throw new Error(`BackingTrackEngine ${cfg.style} leaked ${bt.getActiveVoiceCount()} active voices after stopAll()`);
    }
}
// 15d. GameEngine 45ms hardware Web Audio lookahead 0ms drift between Metronome, BackingTrackEngine kicks & Play-Along notes
for (const mult of [0.75, 1.0]) {
    const syncCtx = createMockAudioContext();
    syncCtx.currentTime = 10.0;
    const syncBaseSynth = new PianoSynthesizer({ ctx: syncCtx });
    const syncGtrSynth = new GuitarSynthesizer(syncBaseSynth);
    const metroAudioTimes = [];
    const guideAudioTimes = [];
    const kickAudioTimes = [];
    const origMetro = syncGtrSynth.playMetronomeClick.bind(syncGtrSynth);
    const origNote = syncGtrSynth.playNote.bind(syncGtrSynth);
    syncGtrSynth.playMetronomeClick = (isDown, startTime) => {
        if (typeof startTime === "number") metroAudioTimes.push(startTime);
        return origMetro(isDown, startTime);
    };
    syncGtrSynth.playNote = (midi, dur, vel, opts) => {
        if (opts && typeof opts.startTime === "number") guideAudioTimes.push(opts.startTime);
        return origNote(midi, dur, vel, opts);
    };
    const syncGame = new GameEngine(null, null, syncBaseSynth);
    syncGame.setInstrumentContext({ instrument: "guitar", renderer: null, keyboard: null, synth: syncGtrSynth });
    const origKick = syncGame.backingTrack._triggerFeltKick.bind(syncGame.backingTrack);
    syncGame.backingTrack._triggerFeltKick = (t0, gain) => {
        kickAudioTimes.push(t0);
        return origKick(t0, gain);
    };
    syncGame.setMode("flow");
    syncGame.setMetronome(true);
    syncGame.setReferenceAudio(true);
    syncGame.setBackingAudio(true);
    syncGame.setTempoMultiplier(mult);
    const bpmSync = 100;
    const beatSec = 60.0 / bpmSync;
    syncGame.loadSong({
        id: `sync_phase_${mult}`,
        instrument: "guitar",
        bpm: bpmSync,
        beatsPerMeasure: 4,
        timeSignature: [4, 4],
        keySignature: "E",
        backingStyle: "acoustic_pop",
        chords: ["Em"],
        notes: [0, 1, 2, 3].map((b) => ({
            pitch: 40, string: 5, fret: 0, finger: 0, fingerLabel: "O", fingerColor: "#DCE3EC",
            time: b * beatSec, duration: 0.45, lane: "melody", hand: "right", clef: "treble"
        }))
    });
    syncGame.seek(0.0);
    syncGame.play();
    const dtWall = 0.016;
    for (let step = 0; step < 210; step++) {
        syncCtx.currentTime += dtWall;
        syncGame.step(dtWall);
    }
    syncGame.pause();
    if (metroAudioTimes.length < 4 || guideAudioTimes.length !== 4 || kickAudioTimes.length < 2) {
        throw new Error(`Beat-phase sync (${mult}x) missing events: metro=${metroAudioTimes.length}, guide=${guideAudioTimes.length}, kick=${kickAudioTimes.length}`);
    }
    for (const gt of guideAudioTimes) {
        const minMetroDiffMs = Math.min(...metroAudioTimes.map((mt) => Math.abs(mt - gt) * 1000));
        if (minMetroDiffMs > 0.5) {
            throw new Error(`Beat-phase drift (${mult}x) between guide note and metronome: ${minMetroDiffMs.toFixed(3)} ms`);
        }
    }
    const minKickDiffMs = Math.min(...kickAudioTimes.map((kt) => Math.abs(kt - guideAudioTimes[0]) * 1000));
    if (minKickDiffMs > 0.5) {
        throw new Error(`Beat-phase drift (${mult}x) between guide note Beat 0 and BackingTrackEngine kick: ${minKickDiffMs.toFixed(3)} ms`);
    }
}
print("PASS Beat-Phase & On-Beat Alignment (0 unanchored L1-2/L1-4 Ukulele & Guitar beats, 16 arranged songs, BackingTrackEngine on-beat arps/lead-in, GameEngine 45ms lookahead <0.5ms drift @0.75x/1.0x).")

// 16. Continuous Chord Strum Bricks, Progressive Down/Up Strumming Patterns, Arpeggio Distinction, Paused Hit-Test & Chord Guides
// 16a. Active L1-L3 Ukulele & Guitar Curriculum Strumming Pattern Variety, Down/Up Brick Metadata & Arpeggio Distinction
const ukuP2Patterns = new Set();
const ukuBrickGroups = new Map();
let ukuStrumNoteCount = 0;
for (const entry of allUkuFlat) {
    const p = entry.part;
    if ((p.partType === "chords" || p.partType === "combined") && p.strumPattern?.id) {
        ukuP2Patterns.add(p.strumPattern.id);
        if (!p.strumPattern.name || !p.strumPattern.notation || !Array.isArray(p.strumPattern.beats) || p.strumPattern.beats.length === 0) {
            throw new Error(`Invalid Ukulele strumPattern metadata on ${p.id}: ${JSON.stringify(p.strumPattern)}`);
        }
        if (p.song.strumPattern?.id !== p.strumPattern.id) {
            throw new Error(`Ukulele song.strumPattern mismatch on ${p.id}`);
        }
    }
    for (const n of p.song.notes) {
        if (n.playStyle === "strum") {
            ukuStrumNoteCount++;
            if ((n.strumDirection !== "down" && n.strumDirection !== "up") || n.strumDir !== n.strumDirection) {
                throw new Error(`Ukulele strum note missing mirrored strumDirection/strumDir on ${p.id}: ${JSON.stringify(n)}`);
            }
            if (!n.chordGroupId || !n.chordSymbol) {
                throw new Error(`Ukulele strum note missing chordGroupId/chordSymbol on ${p.id}`);
            }
            ukuBrickGroups.set(`${p.id}::${n.chordGroupId}`, n.strumDirection);
        }
    }
}
const ukuDownBricks = [...ukuBrickGroups.values()].filter((d) => d === "down").length;
const ukuUpBricks = [...ukuBrickGroups.values()].filter((d) => d === "up").length;
if (ukuP2Patterns.size < 6 || ukuBrickGroups.size !== 798 || ukuDownBricks !== 637 || ukuUpBricks !== 161 || ukuStrumNoteCount !== 3192) {
    throw new Error(`Ukulele L1-L3 strumming distribution mismatch: patterns=${ukuP2Patterns.size}, bricks=${ukuBrickGroups.size} (${ukuDownBricks}D/${ukuUpBricks}U), strumNotes=${ukuStrumNoteCount}`);
}

const gtrP2Patterns = new Set();
const gtrBrickGroups = new Map();
let gtrStrumNoteCount = 0;
for (const entry of allGtrFlat) {
    const p = entry.part;
    if ((p.partType === "chords" || p.partType === "combined") && p.strumPattern?.id) {
        gtrP2Patterns.add(p.strumPattern.id);
        if (!p.strumPattern.name || !p.strumPattern.notation || !Array.isArray(p.strumPattern.beats) || p.strumPattern.beats.length === 0) {
            throw new Error(`Invalid Guitar strumPattern metadata on ${p.id}: ${JSON.stringify(p.strumPattern)}`);
        }
        if (p.song.strumPattern?.id !== p.strumPattern.id) {
            throw new Error(`Guitar song.strumPattern mismatch on ${p.id}`);
        }
    }
    for (const n of p.song.notes) {
        if (n.playStyle === "strum") {
            gtrStrumNoteCount++;
            if ((n.strumDirection !== "down" && n.strumDirection !== "up") || n.strumDir !== n.strumDirection) {
                throw new Error(`Guitar strum note missing mirrored strumDirection/strumDir on ${p.id}: ${JSON.stringify(n)}`);
            }
            if (!n.chordGroupId || !n.chordSymbol) {
                throw new Error(`Guitar strum note missing chordGroupId/chordSymbol on ${p.id}`);
            }
            gtrBrickGroups.set(`${p.id}::${n.chordGroupId}`, n.strumDirection);
        }
    }
}
const gtrDownBricks = [...gtrBrickGroups.values()].filter((d) => d === "down").length;
const gtrUpBricks = [...gtrBrickGroups.values()].filter((d) => d === "up").length;
if (gtrP2Patterns.size < 6 || gtrBrickGroups.size !== 812 || gtrDownBricks !== 572 || gtrUpBricks !== 240 || gtrStrumNoteCount !== 4216) {
    throw new Error(`Guitar L1-L3 strumming distribution mismatch: patterns=${gtrP2Patterns.size}, bricks=${gtrBrickGroups.size} (${gtrDownBricks}D/${gtrUpBricks}U), strumNotes=${gtrStrumNoteCount}`);
}

// Verify Arrangers emit both Down & Up strum bricks + chordPlayStyle:"arpeggio" renders 0 strum bricks in both renderers
for (const s of allEightSongs) {
    const uArr = UkuleleArranger.arrangeSongForUkulele(s);
    const gArr = GuitarArranger.arrangeSongForGuitar(s);
    for (const [tag, arr] of [["Ukulele", uArr], ["Guitar", gArr]]) {
        const strums = arr.notes.filter((n) => n.playStyle === "strum");
        const hasD = strums.some((n) => n.strumDirection === "down");
        const hasU = strums.some((n) => n.strumDirection === "up");
        if (!hasD || !hasU || !arr.strumPattern?.id || !arr.strumPattern?.notation) {
            throw new Error(`${tag}Arranger ${s.id} missing Down/Up strums or structured strumPattern`);
        }
    }
    const uArpArr = UkuleleArranger.arrangeSongForUkulele(s, { chordPlayStyle: "arpeggio" });
    const gArpArr = GuitarArranger.arrangeSongForGuitar(s, { chordPlayStyle: "arpeggio" });
    if (uArpArr.notes.some((n) => n.playStyle === "strum") || !uArpArr.notes.some((n) => n.playStyle === "arpeggio")) {
        throw new Error(`UkuleleArranger arpeggio mode failed on ${s.id}`);
    }
    if (gArpArr.notes.some((n) => n.playStyle === "strum") || !gArpArr.notes.some((n) => n.playStyle === "arpeggio")) {
        throw new Error(`GuitarArranger arpeggio mode failed on ${s.id}`);
    }
    if (s.id === allEightSongs[0].id) {
        ukuRenderer.render({
            currentTime: 0.5, startTime: -2.0, leadInBeats: 4, firstNoteTime: 0.0,
            isPlaying: false, currentBpm: uArpArr.bpm, song: uArpArr,
            score: 0, streak: 0, multiplier: 1, isWaiting: false, waitTargetNote: null, waitTargetChord: [],
            activeHands: { left: true, right: true }
        });
        if (ukuRenderer.getVisibleStrumBricks().length !== 0) {
            throw new Error(`Ukulele arpeggio arranged song rendered ${ukuRenderer.getVisibleStrumBricks().length} strum bricks (expected 0)`);
        }
        gtrRenderer.render({
            currentTime: 0.5, startTime: -2.0, leadInBeats: 4, firstNoteTime: 0.0,
            isPlaying: false, currentBpm: gArpArr.bpm, song: gArpArr,
            score: 0, streak: 0, multiplier: 1, isWaiting: false, waitTargetNote: null, waitTargetChord: [],
            activeHands: { left: true, right: true }
        });
        if (gtrRenderer.getVisibleStrumBricks().length !== 0) {
            throw new Error(`Guitar arpeggio arranged song rendered ${gtrRenderer.getVisibleStrumBricks().length} strum bricks (expected 0)`);
        }
    }
}

// 16b. Continuous Strum Brick Geometry, Hit-Testing, Hover/Pin, Guitar Muted Strings & Synthetic Boom-Chuck Mix
const ukuDownUpSong = getUkulelePartById("uku_l2_3_p2").part.song;
ukuRenderer.render({
    currentTime: 0.4, startTime: -2.0, leadInBeats: 4, firstNoteTime: 0.0,
    isPlaying: false, currentBpm: ukuDownUpSong.bpm, song: ukuDownUpSong,
    score: 0, streak: 0, multiplier: 1, isWaiting: false, waitTargetNote: null, waitTargetChord: [],
    activeHands: { left: true, right: false }
});
const ukuVisBricks = ukuRenderer.getVisibleStrumBricks();
if (ukuVisBricks.length < 6 || !ukuVisBricks.some((b) => b.strumDirection === "down") || !ukuVisBricks.some((b) => b.strumDirection === "up")) {
    throw new Error(`UkuleleTabRenderer L2.3 Down/Up strum missing bricks: count=${ukuVisBricks.length}`);
}
for (let i = 0; i < ukuVisBricks.length - 1; i++) {
    if (ukuVisBricks[i + 1].x < ukuVisBricks[i].x + ukuVisBricks[i].w + 2) {
        throw new Error(`UkuleleTabRenderer adjacent strum bricks overlapped or lacked gap: ${JSON.stringify([ukuVisBricks[i], ukuVisBricks[i + 1]])}`);
    }
}
const ukuBrick0 = ukuVisBricks[1];
const ukuHit = ukuRenderer.hitTestStrumBrick(ukuBrick0.x + ukuBrick0.w * 0.5, ukuBrick0.y + ukuBrick0.h * 0.5);
if (!ukuHit || ukuHit.chordGroupId !== ukuBrick0.chordGroupId || ukuRenderer.hitTestStrumBrick(2, 2) !== null) {
    throw new Error(`UkuleleTabRenderer.hitTestStrumBrick failed: got=${JSON.stringify(ukuHit)}`);
}
if (!ukuRenderer.setHoveredBrickId(ukuBrick0.chordGroupId) || !ukuRenderer.setPinnedBrickId(ukuBrick0.chordGroupId)) {
    throw new Error("UkuleleTabRenderer hover/pin state setters did not report change");
}
ukuRenderer.setHoveredBrickId(null);
ukuRenderer.setPinnedBrickId(null);

const gtrDownUpSong = getGuitarPartById("gtr_l2_1_p2").part.song;
gtrRenderer.render({
    currentTime: 6.0, startTime: -2.0, leadInBeats: 4, firstNoteTime: 0.0,
    isPlaying: false, currentBpm: gtrDownUpSong.bpm, song: gtrDownUpSong,
    score: 0, streak: 0, multiplier: 1, isWaiting: false, waitTargetNote: null, waitTargetChord: [],
    activeHands: { left: true, right: false }
});
const gtrVisBricks = gtrRenderer.getVisibleStrumBricks();
const gtrGBrick = gtrVisBricks.find((b) => b.chordSymbol === "G");
const gtrDBrick = gtrVisBricks.find((b) => b.chordSymbol === "D");
if (
    gtrVisBricks.length < 6 ||
    !gtrVisBricks.some((b) => b.strumDirection === "down") ||
    !gtrVisBricks.some((b) => b.strumDirection === "up") ||
    !gtrGBrick || !gtrDBrick ||
    gtrGBrick.mutedStrings.length !== 0 ||
    !gtrDBrick.mutedStrings.includes(4) || !gtrDBrick.mutedStrings.includes(5) ||
    !(gtrDBrick.h < gtrGBrick.h - 20)
) {
    throw new Error(`GuitarTabRenderer active-span/muted-bass brick verification failed: G=${JSON.stringify(gtrGBrick && {h:gtrGBrick.h,m:gtrGBrick.mutedStrings})}, D=${JSON.stringify(gtrDBrick && {h:gtrDBrick.h,m:gtrDBrick.mutedStrings})}`);
}
const gtrHit = gtrRenderer.hitTestStrumBrick(gtrDBrick.x + gtrDBrick.w * 0.5, gtrDBrick.y + gtrDBrick.h * 0.5);
if (!gtrHit || gtrHit.chordGroupId !== gtrDBrick.chordGroupId || gtrRenderer.hitTestStrumBrick(2, 2) !== null) {
    throw new Error(`GuitarTabRenderer.hitTestStrumBrick failed: got=${JSON.stringify(gtrHit)}`);
}
// Synthetic Boom-Chuck mixed fixture: bass pluck stays an individual arpeggio pill while treble chuck renders as a brick
const synthBoomChuckSong = {
    id: "synth_boom_chuck_verify",
    instrument: "guitar",
    bpm: 100,
    beatsPerMeasure: 4,
    timeSignature: [4, 4],
    chords: ["G"],
    notes: [
        { pitch: 43, time: 0.0, duration: 0.55, string: 5, fret: 3, finger: 2, fingerLabel: "2", fingerColor: "#6848F8", lane: "chords", hand: "left", clef: "bass", playStyle: "arpeggio", chordSymbol: "G" },
        ...guitarChordToTabNotes("G", 0.6, 0.55, { strumDir: "down", chordGroupId: "boom_chuck_g_1" }).filter((n) => n.string <= 2)
    ]
};
const boomLay = gtrRenderer._computeLayout(gtrRenderer.width || 960, gtrRenderer.height || 360);
const boomBuilt = gtrRenderer._buildStrumBricksAndPills(synthBoomChuckSong.notes, boomLay, 0.2);
if (boomBuilt.activeBricks.length !== 1 || boomBuilt.visibleActive.length !== 1 || boomBuilt.visibleActive[0].note.playStyle !== "arpeggio") {
    throw new Error(`Synthetic Guitar Boom-Chuck fixture failed mixed bass-pill + treble-brick rendering: bricks=${boomBuilt.activeBricks.length}, pills=${boomBuilt.visibleActive.length}`);
}

// 16c. Chord Guide Helpers (Ukulele, Guitar Muted-Bass D & Full Barre F, GameEngine.getChordGuideInfo)
const ukuGuideC = getUkuleleChordGuide("C", "up");
const gtrGuideD = getGuitarChordGuide("D", "down");
const gtrGuideF = getGuitarChordGuide("F", "down");
if (
    describeUkuleleChordHowTo !== getUkuleleChordGuide && typeof describeUkuleleChordHowTo !== "function" ||
    describeGuitarChordHowTo !== getGuitarChordGuide && typeof describeGuitarChordHowTo !== "function" ||
    JSON.stringify(ukuGuideC.frets) !== "[0,0,0,3]" || ukuGuideC.strumDirection !== "up" || ukuGuideC.strumArrow !== "↑" || ukuGuideC.fingerSteps.length === 0 ||
    JSON.stringify(gtrGuideD.frets) !== "[-1,-1,0,2,3,2]" || !gtrGuideD.mutedStrings.includes(0) || !gtrGuideD.mutedStrings.includes(1) || gtrGuideD.strumArrow !== "↓" || !gtrGuideD.muteSummary ||
    !gtrGuideF.barre || gtrGuideF.barre.fret !== 1 || !gtrGuideF.fingerSteps.some((s) => /barre/i.test(s))
) {
    throw new Error(`Chord guide helper verification failed: ukuC=${JSON.stringify(ukuGuideC.frets)}, gtrD=${JSON.stringify(gtrGuideD.mutedStrings)}, gtrFBarre=${JSON.stringify(gtrGuideF.barre)}`);
}

// 16d. Mute-Safe Directional Strum Audition & Strict Evaluator Strum-vs-Arpeggio Scoring
for (const [instName, instSynth, instRenderer, chordNotes] of [
    ["ukulele", ukuSynth, ukuRenderer, fChordNotes],
    ["guitar", gtrSynth, gtrRenderer, gtrDChordNotes]
]) {
    testGame.setInstrumentContext({ instrument: instName, renderer: instRenderer, keyboard: null, synth: instSynth });
    instSynth.setMuted(true);
    const beforeAud = instSynth.playStrumCount;
    const okAud = testGame.auditionChordStrum(chordNotes, "up", { duration: 0.9, highlightFretboard: false });
    if (!okAud || instSynth.playStrumCount !== beforeAud + 1 || instSynth.muted !== true) {
        throw new Error(`${instName} mute-safe auditionChordStrum failed: ok=${okAud}, delta=${instSynth.playStrumCount - beforeAud}, muted=${instSynth.muted}`);
    }
    instSynth.setMuted(false);
}
testGame.setInstrumentContext({ instrument: "piano", renderer, keyboard: null, synth: testSynth });

// Evaluator: arpeggio notes must NOT get strum-stagger grace and must enforce calibrated string position
const evArpStrict = new NoteEvaluator({ mode: "flow" });
evArpStrict.loadSong({
    id: "arp_strict_test",
    instrument: "guitar",
    bpm: 100,
    notes: [
        { pitch: 45, time: 0.0, duration: 0.5, string: 5, fret: 5, lane: "melody", hand: "right", playStyle: "arpeggio" }
    ]
});
const arpWrongOpen = evArpStrict.evaluatePlayedNotes([45], 0.0, {
    45: { detectedString: 4, detectedFret: 0, stringConfidence: 0.96, stringCalibrated: true, explicitPosition: false }
});
if (!arpWrongOpen || arpWrongOpen.results[0].status !== "WRONG NOTE") {
    throw new Error(`Guitar arpeggio note failed strict string-position enforcement: ${JSON.stringify(arpWrongOpen)}`);
}
// 16e. Zero Strum+Pluck Overlaps, Intact Combined Chords, Brick Clamping Before Next Plucked Note, Arranged-Song L/R Toggles & GameEngine Guide/Fretboard Handoff
// (i) All active L1-L3 Ukulele + Guitar Combined parts: 0 simultaneous strum+pluck overlaps, intact chord strums, & clamped strum durations
for (const [tag, flatList, isGuitar] of [
    ["Ukulele", allUkuFlat, false],
    ["Guitar", allGtrFlat, true]
]) {
    let combinedFullChecked = 0;
    for (const entry of flatList) {
        const p = entry.part;
        if (p.partType !== "combined") continue;
        const notes = p.song.notes;
        const strums = notes.filter((n) => n.playStyle === "strum");
        const nonStrums = notes.filter((n) => n.playStyle !== "strum");
        if (p.id.endsWith("_p4")) {
            combinedFullChecked++;
            if (strums.length === 0 || nonStrums.length < 3) {
                throw new Error(`${tag} Combined full song ${p.id} missing strums (${strums.length}) or melody plucks (${nonStrums.length})`);
            }
        }
        for (const m of nonStrums) {
            if (strums.some((s) => Math.abs(s.time - m.time) <= 0.055)) {
                throw new Error(`${tag} Combined ${p.id} still has simultaneous strum+pluck overlap at t=${m.time}`);
            }
        }
        const byGid = new Map();
        for (const s of strums) {
            if (!byGid.has(s.chordGroupId)) byGid.set(s.chordGroupId, []);
            byGid.get(s.chordGroupId).push(s);
        }
        for (const [gid, arr] of byGid.entries()) {
            const expectedCount = isGuitar
                ? lookupGuitarChord(arr[0].chordSymbol).frets.filter((f) => f >= 0).length
                : 4;
            if (arr.length !== expectedCount) {
                throw new Error(`${tag} Combined ${p.id} carved chord ${gid} (${arr[0].chordSymbol}): got ${arr.length} strings, expected ${expectedCount}`);
            }
        }
        const sorted = [...notes].sort((a, b) => a.time - b.time);
        for (let i = 0; i < sorted.length; i++) {
            const n = sorted[i];
            if (n.playStyle !== "strum") continue;
            const next = sorted.find((x) => x.time > n.time + 0.055);
            if (next) {
                const maxAllowed = Math.max(0.15, Math.round((next.time - n.time - 0.025) * 10000) / 10000);
                if (n.duration > maxAllowed + 1e-4) {
                    throw new Error(`${tag} Combined ${p.id} strum at t=${n.time} not clamped before next note at ${next.time}: dur=${n.duration} > ${maxAllowed}`);
                }
            }
        }
    }
    if (combinedFullChecked !== 2) {
        throw new Error(`${tag} expected 2 L2.4/L3.4 full-song combined capstones checked, got ${combinedFullChecked}`);
    }
}

const ukuLay = ukuRenderer._computeLayout(ukuRenderer.width || 960, ukuRenderer.height || 360);
const gtrLay = gtrRenderer._computeLayout(gtrRenderer.width || 960, gtrRenderer.height || 360);

// (iii) Arranged-Song L/R toggle clamping + GameEngine guide no-double-trigger & fretboard handoff (Ukulele & Guitar)
const odeBaseSong = SONG_LIBRARY.find((s) => s.id === "ode_to_joy");
for (const [instName, arrSong, instRenderer, instSynth, instFretboard, lay] of [
    ["ukulele", UkuleleArranger.arrangeSongForUkulele(odeBaseSong), ukuRenderer, ukuSynth, testFretboard, ukuLay],
    ["guitar", GuitarArranger.arrangeSongForGuitar(odeBaseSong), gtrRenderer, gtrSynth, gtrFretboard, gtrLay]
]) {
    instRenderer.setActiveHands({ left: true, right: true });
    const builtBoth = instRenderer._buildStrumBricksAndPills(arrSong.notes, lay, 0.2);
    const b0Both = builtBoth.activeBricks.find((b) => Math.abs(b.time) <= 0.055);
    const dup0Both = builtBoth.visibleActive.find((p) => Math.abs(p.note.time) <= 0.055 && b0Both?.notes.some((bn) => bn.pitch === p.tab.pitch));
    instRenderer.setActiveHands({ left: false, right: true });
    const builtMelOnly = instRenderer._buildStrumBricksAndPills(arrSong.notes, lay, 0.2);
    const mel0Restored = builtMelOnly.visibleActive.find((p) => Math.abs(p.note.time) <= 0.055);
    instRenderer.setActiveHands({ left: true, right: false });
    const builtChdOnly = instRenderer._buildStrumBricksAndPills(arrSong.notes, lay, 0.2);
    const b0ChdOnly = builtChdOnly.activeBricks.find((b) => Math.abs(b.time) <= 0.055);
    instRenderer.setActiveHands({ left: true, right: true });
    if (!b0Both || dup0Both || !mel0Restored || builtMelOnly.activeBricks.length !== 0 || !b0ChdOnly || !(b0ChdOnly.w > b0Both.w + 30)) {
        throw new Error(`${instName} Arranged-Song L/R toggle clamping/suppression failed: b0Both=${b0Both?.w}, dup0=${!!dup0Both}, mel0=${!!mel0Restored}, b0ChdOnly=${b0ChdOnly?.w}`);
    }

    // GameEngine._playGuideNotesBatch must NOT double-trigger exact-pitch duplicate melody note on beat 0
    // AND updateKeyboardTargetHighlights must hand off from beat-0 strum to beat-1 melody pill when both lanes are ON
    testGame.setInstrumentContext({ instrument: instName, renderer: instRenderer, keyboard: instFretboard, synth: instSynth });
    testGame.setMode("flow");
    testGame.setReferenceAudio(true);
    testGame.loadSong(JSON.parse(JSON.stringify(arrSong)), { activeHands: { left: true, right: true } });
    const beat0Notes = testGame.evaluator.notes.filter((n) => Math.abs(n.time) <= 0.055);
    const beat0StrumCount = beat0Notes.filter((n) => n.playStyle === "strum").length;
    const beforeStrum = instSynth.playStrumCount;
    const beforeNote = instSynth.playNoteCount;
    testGame._playGuideNotesBatch(beat0Notes, false);
    if (beat0Notes.length <= beat0StrumCount || instSynth.playStrumCount !== beforeStrum + 1 || instSynth.playNoteCount !== beforeNote + beat0StrumCount) {
        throw new Error(`${instName} _playGuideNotesBatch double-triggered exact-pitch duplicate on Ode to Joy beat 0: total=${beat0Notes.length}, strumNotes=${beat0StrumCount}, strumDelta=${instSynth.playStrumCount - beforeStrum}, noteDelta=${instSynth.playNoteCount - beforeNote}`);
    }
    const odeBeat1Time = 60 / arrSong.bpm;
    let capturedTargets = null;
    const origSetTargets = instFretboard.setTargetNotes.bind(instFretboard);
    instFretboard.setTargetNotes = (list) => {
        capturedTargets = list;
        return origSetTargets(list);
    };
    testGame.currentTime = odeBeat1Time;
    testGame.isPlaying = true;
    testGame.updateKeyboardTargetHighlights();
    testGame.isPlaying = false;
    instFretboard.setTargetNotes = origSetTargets;
    if (!Array.isArray(capturedTargets) || capturedTargets.length !== 1 || capturedTargets[0].lane !== "melody" || Math.abs(capturedTargets[0].time - odeBeat1Time) > 0.055) {
        throw new Error(`${instName} updateKeyboardTargetHighlights did not hand off from older strum to beat-1 melody pill: ${JSON.stringify(capturedTargets?.map((n) => ({ t: n.time, lane: n.lane, ps: n.playStyle })))}`);
    }
}
testGame.setInstrumentContext({ instrument: "piano", renderer, keyboard: null, synth: testSynth });

print(`PASS Continuous Strum Bricks, Progressive Patterns (Ukulele ${ukuP2Patterns.size} patterns / ${ukuBrickGroups.size} bricks, Guitar ${gtrP2Patterns.size} patterns / ${gtrBrickGroups.size} bricks), Arpeggio 0-Brick Distinction, 0 P3 Strum+Pluck Overlaps, Next-Note Brick Clamping, Arranged-Song L/R Toggles, Guide Dedup, Hit-Testing, Chord Guides & Mute-Safe Directional Audition.`);

// 17. Audio Sync, Acoustic Loopback Calibrator, Worklet/Mic Guard, Dual-Clock GameEngine & Session Latency Provenance
// (a) Chirp matched-filter cross-correlation (< 1 ms error at 0/45/185/310 ms + noise, 0 FP on silence/noise), split, store & tap fallback
const calSr = 48000;
const calChirp = generateCalibrationChirp(calSr, 0.025, 900, 4500);
if (!(calChirp instanceof Float32Array) || calChirp.length !== Math.round(calSr * 0.025)) {
    throw new Error(`Unexpected calibration chirp length: ${calChirp?.length}`);
}
let prngSeed = 133791;
const nextRand = () => {
    prngSeed = (prngSeed * 1664525 + 1013904223) >>> 0;
    return (prngSeed / 4294967296) * 2 - 1;
};
for (const trueLagMs of [0, 45, 185, 310]) {
    const recStartFrame = 10000;
    const emitFrame = 12000;
    const lagSamples = Math.round((trueLagMs / 1000) * calSr);
    const totalLen = Math.round(calSr * 0.52);
    const rec = new Float32Array(totalLen);
    for (let i = 0; i < totalLen; i++) rec[i] = nextRand() * 0.025;
    const injectIdx = (emitFrame - recStartFrame) + lagSamples;
    for (let i = 0; i < calChirp.length && injectIdx + i < totalLen; i++) {
        rec[injectIdx + i] += calChirp[i] * 0.45;
    }
    const corr = correlatePulseLagMs(rec, recStartFrame, calChirp, emitFrame, calSr, { searchMinMs: 0, searchMaxMs: 460 });
    const errMs = Math.abs((corr?.lagMs ?? 999) - trueLagMs);
    if (!corr || !corr.ok || errMs >= 1.0) {
        throw new Error(`correlatePulseLagMs failed at ${trueLagMs} ms: ${JSON.stringify(corr)}`);
    }
}
// 0 FP on pure silence and white noise
const silCorr = correlatePulseLagMs(new Float32Array(24000), 0, calChirp, 2000, calSr);
const noiseBuf = new Float32Array(24000);
for (let i = 0; i < noiseBuf.length; i++) noiseBuf[i] = nextRand() * 0.25;
const noiseCorr = correlatePulseLagMs(noiseBuf, 0, calChirp, 2000, calSr);
if (silCorr.ok || noiseCorr.ok) {
    throw new Error(`Expected 0 FP on silence/noise: silence=${silCorr.ok}, noise=${noiseCorr.ok}`);
}
// analyzeLoopbackResults + computeLatencySplit
const lbSummary = analyzeLoopbackResults([
    { ok: true, lagMs: 214.1, snr: 18 },
    { ok: true, lagMs: 214.8, snr: 17 },
    { ok: true, lagMs: 214.4, snr: 19 },
    { ok: true, lagMs: 215.0, snr: 16 },
    { ok: true, lagMs: 390.0, snr: 8 }, // outlier rejected
    { ok: true, lagMs: 214.5, snr: 18 }
]);
const deskSplit = computeLatencySplit(lbSummary.roundTripHwMs, { isAndroid: false });
const andrSplit = computeLatencySplit(lbSummary.roundTripHwMs, { isAndroid: true });
if (
    !lbSummary.ok || Math.abs(lbSummary.roundTripHwMs - 214.5) > 1.0 || lbSummary.confidence !== "high" ||
    Math.abs(deskSplit.audioVisualOffsetMs - Math.round(214.5 - DEFAULT_PLATFORM_BASELINES.desktopInputPlusDisplayMs)) > 1 ||
    Math.abs(andrSplit.audioVisualOffsetMs - Math.round(214.5 - DEFAULT_PLATFORM_BASELINES.androidInputPlusDisplayMs)) > 1
) {
    throw new Error(`Loopback analysis/split mismatch: summary=${JSON.stringify(lbSummary)}, desk=${JSON.stringify(deskSplit)}, andr=${JSON.stringify(andrSplit)}`);
}
// AudioLatencyStore route persistence + BT disconnect auto-revert & reconnect restore
const syncMem = new Map();
const syncStorage = {
    getItem: (k) => (syncMem.has(k) ? syncMem.get(k) : null),
    setItem: (k, v) => { syncMem.set(k, String(v)); },
    removeItem: (k) => { syncMem.delete(k); }
};
const latStore = new AudioLatencyStore({ storage: syncStorage });
const btPre = latStore.applyPreset("bluetooth_earbuds", "bt:airpods_pro");
if (btPre.measuredJitterMs !== null || btPre.audioVisualOffsetMs !== 160) {
    throw new Error(`Expected bluetooth_earbuds preset measuredJitterMs===null, got ${JSON.stringify(btPre)}`);
}
latStore.applyPreset("speakers_wired", "speakers_wired");
const customAfterSpk = latStore.saveProfile({ presetId: "custom", audioVisualOffsetMs: 120, micRoundTripMs: 160 }, "bt:custom_test");
if (!customAfterSpk.enabled || customAfterSpk.audioVisualOffsetMs !== 120 || customAfterSpk.micRoundTripMs !== 160 || customAfterSpk.dspLatencyMs !== 42 || customAfterSpk.measuredJitterMs !== null) {
    throw new Error(`AudioLatencyStore.saveProfile stale-state regression: ${JSON.stringify(customAfterSpk)}`);
}
latStore.saveProfile({
    enabled: true,
    presetId: "calibrated",
    audioVisualOffsetMs: 176,
    micRoundTripMs: 214,
    dspLatencyMs: 42,
    measuredJitterMs: 1.4,
    confidence: "high"
}, "bt:airpods_pro");
const revSpk = latStore.handleRouteChange({ outputType: "speaker", outputName: "Speaker", isBluetoothOutput: false });
const resBt = latStore.handleRouteChange({ outputType: "bluetooth_a2dp", outputName: "AirPods Pro", isBluetoothOutput: true });
if (
    !revSpk.changed || revSpk.profile.enabled !== false || revSpk.profile.audioVisualOffsetMs !== 0 ||
    !resBt.changed || !resBt.isBluetooth || resBt.profile.audioVisualOffsetMs !== 176 || resBt.profile.micRoundTripMs !== 214
) {
    throw new Error(`AudioLatencyStore route switch failed: spk=${JSON.stringify(revSpk)}, bt=${JSON.stringify(resBt)}`);
}
// TapBeatCalibrator 8-beat test (2 warm-up discarded + 6 measured at +172 ms)
const tapCal = new TapBeatCalibrator({ bpm: 66, totalTaps: 8, warmupTaps: 2, beatOriginMs: 1000, currentOffsetMs: 0 });
const tapPeriodMs = 60000 / 66;
let tapProg = null;
for (let i = 0; i < 8; i++) {
    const jitter = i < 2 ? 95 : ((i % 2 === 0) ? 2 : -2);
    tapProg = tapCal.recordTap(1000 + i * tapPeriodMs + 172 + jitter);
}
if (!tapProg.complete || !tapProg.result.ok || Math.abs(tapProg.result.audioVisualOffsetMs - 172) > 3) {
    throw new Error(`TapBeatCalibrator failed: ${JSON.stringify(tapProg)}`);
}

// (b) PianoCaptureWorkletProcessor setCalibrationMode + PianoMicrophone HPF invariants, BT SCO warning & onsetDelayMs forwarding
const workletPosted = [];
const prevCurFrame = globalThis.currentFrame;
globalThis.currentFrame = 4096;
const wProc = new PianoCaptureWorkletProcessor();
wProc.port.postMessage = (msg) => { workletPosted.push(msg); };
wProc.port.onmessage({ data: { type: "setCalibrationMode", enabled: true } });
wProc.process([[new Float32Array(128).fill(0.1)]]);
globalThis.currentFrame = 4224;
wProc.process([[new Float32Array(128).fill(0.2)]]);
if (workletPosted.length !== 2 || workletPosted[0].type !== "calChunk" || workletPosted[0].frame !== 4096 || workletPosted[1].frame !== 4224) {
    throw new Error(`Worklet setCalibrationMode(true) failed: ${JSON.stringify(workletPosted.map((m) => ({ t: m.type, f: m.frame })))}`);
}
wProc.port.onmessage({ data: { type: "setCalibrationMode", enabled: false } });
workletPosted.length = 0;
for (let q = 0; q < 32; q++) wProc.process([[new Float32Array(128).fill(0.05)]]);
if (!workletPosted.some((m) => m.type === "audio_frame") || workletPosted.some((m) => m.type === "calChunk")) {
    throw new Error("Worklet failed to restore normal 4096-window audio_frame emission after setCalibrationMode(false)");
}
globalThis.currentFrame = prevCurFrame;

const syncMic = new PianoMicrophone({ sampleRate: 48000 }, {});
syncMic.setInstrument("piano");
const hpfPiano = syncMic._getTargetHpfHz();
syncMic.setInstrument("ukulele", { tuning: "high-g" });
const hpfUkuHigh = syncMic._getTargetHpfHz();
syncMic.setInstrument("ukulele", { tuning: "low-g" });
const hpfUkuLow = syncMic._getTargetHpfHz();
syncMic.setTunerMode(true, () => {});
const hpfUkuTuner = syncMic._getTargetHpfHz();
syncMic.setTunerMode(false);
syncMic.setInstrument("guitar", { tuning: "standard" });
const hpfGtrStd = syncMic._getTargetHpfHz();
syncMic.setInstrument("guitar", { tuning: "drop-d" });
const hpfGtrDrop = syncMic._getTargetHpfHz();
syncMic.setTunerMode(true, () => {});
const hpfGtrTuner = syncMic._getTargetHpfHz();
syncMic.setTunerMode(false);
if (
    hpfPiano !== 52 || hpfUkuHigh !== 180 || hpfUkuLow !== 135 || hpfUkuTuner !== 95 ||
    hpfGtrStd !== 58 || hpfGtrDrop !== 48 || hpfGtrTuner !== 48
) {
    throw new Error(`PianoMicrophone HPF invariant regression: piano=${hpfPiano} uku=${hpfUkuHigh}/${hpfUkuLow}/${hpfUkuTuner} gtr=${hpfGtrStd}/${hpfGtrDrop}/${hpfGtrTuner}`);
}
// BT SCO <= 16 kHz warning check
syncMic.stream = { getAudioTracks: () => [{ label: "AirPods Pro Hands-Free", getSettings: () => ({ deviceId: "bt_sco_1", sampleRate: 16000 }) }] };
const scoInfo = await syncMic._refreshActiveInputInfo([]);
if (!scoInfo.isLikelyBluetoothSco || !scoInfo.warning) {
    throw new Error(`Expected Bluetooth SCO <=16kHz warning, got ${JSON.stringify(scoInfo)}`);
}
// Verify Ukulele & Guitar detectors attach clamped onsetDelayMs on flushed strum chords
const ukuDelayOnset = ukuDet.detect(new Float32Array(4096), { nowMs: 100000 });
if (ukuDelayOnset && ukuDelayOnset.onsetDelayMs !== undefined && (ukuDelayOnset.onsetDelayMs < 0 || ukuDelayOnset.onsetDelayMs > 160)) {
    throw new Error(`Out-of-range ukulele onsetDelayMs: ${ukuDelayOnset.onsetDelayMs}`);
}
let forwardedOnsetDelay = null;
syncMic.onNotesDetected = (_notes, meta) => { forwardedOnsetDelay = meta?.onsetDelayMs; };
syncMic.onPitch = () => {};
syncMic.setInstrument("piano");
syncMic.polyDetector = { detect: () => ({ silence: false, midi: 60, onsetDelayMs: 54, onsetNotes: [{ midi: 60, onsetDelayMs: 54 }], activeNotes: [{ midi: 60 }] }) };
syncMic._processFrame(new Float32Array(4096), 0.1);
if (forwardedOnsetDelay !== 54) {
    throw new Error(`PianoMicrophone failed to forward onsetDelayMs (got ${forwardedOnsetDelay})`);
}

// (c) GameEngine dual-clock compensation: 0ms identity, 180ms BT lead, tempo scaling (0.5x/1.0x/1.25x), Wait cutoff clamp, mic vs midi/ui evalTime, Flow miss-clock guard & PracticeSessionRecorder provenance
let fakeAudioClock = 5.0;
const schedLog = { clicks: [], notes: [] };
const dualAudioCtx = {
    sampleRate: 48000,
    state: "running",
    get currentTime() { return fakeAudioClock; },
    createOscillator: () => ({ type: "sine", frequency: { value: 440, setValueAtTime(){}, exponentialRampToValueAtTime(){} }, connect(){}, start(){}, stop(){} }),
    createGain: () => ({ gain: { value: 1, setValueAtTime(){}, linearRampToValueAtTime(){}, exponentialRampToValueAtTime(){} }, connect(){} }),
    createBiquadFilter: () => ({ type: "lowpass", frequency: { setValueAtTime(){} }, Q: { setValueAtTime(){} }, connect(){} }),
    createStereoPanner: () => ({ pan: { setValueAtTime(){} }, connect(){} }),
    destination: {}
};
const dualSynth = {
    ctx: dualAudioCtx,
    init() {},
    stopAllNotes() {},
    playNote(midi, dur, vel, timeSec) { schedLog.notes.push({ midi, timeSec }); },
    playMetronomeClick(isDown, timeSec) { schedLog.clicks.push({ isDown, timeSec }); }
};
const dualGame = new GameEngine(renderer, null, dualSynth, {});
dualGame.setBackingAudio(false);
dualGame.setReferenceAudio(true);
dualGame.setMetronome(true);
const dualSong = {
    id: "dual_clock_song",
    title: "Dual Clock Test",
    bpm: 120,
    timeSignature: [4, 4],
    notes: [
        { pitch: 60, time: 0.0, duration: 0.4, clef: "treble", hand: "right" },
        { pitch: 64, time: 0.5, duration: 0.4, clef: "treble", hand: "right" },
        { pitch: 67, time: 1.0, duration: 0.4, clef: "treble", hand: "right" }
    ]
};
// 0 ms default identity
const defCal = dualGame.getLatencyCalibration();
if (defCal.enabled !== false || dualGame.getEffectiveAudioVisualOffsetSec() !== 0 || dualGame.getEffectiveMicOffsetSec(40) !== 0) {
    throw new Error(`Expected 0ms uncalibrated identity: ${JSON.stringify(defCal)}`);
}
// 180 ms BT calibration + tempo scaling (0.5x / 1.0x / 1.25x)
dualGame.setLatencyCalibration({ enabled: true, presetId: "calibrated", audioVisualOffsetMs: 180, micRoundTripMs: 220, dspLatencyMs: 42, outputRouteKey: "bt:airpods_pro", inputDeviceLabel: "Built-In Mic" });
for (const mult of [0.5, 1.0, 1.25]) {
    dualGame.setTempoMultiplier(mult);
    dualGame.currentTime = 1.0;
    const expectedSched = 1.0 + 0.180 * mult;
    const expectedMicEval = 1.0 + ((180 - 220 - 42 - 30) / 1000) * mult;
    if (
        Math.abs(dualGame.getAudioScheduleTime() - expectedSched) > 1e-6 ||
        Math.abs(dualGame.getEvalTimeForSource("mic", 30) - expectedMicEval) > 1e-6 ||
        Math.abs(dualGame.getEvalTimeForSource("midi", 30) - 1.0) > 1e-6 ||
        Math.abs(dualGame.getEvalTimeForSource("ui", 30) - 1.0) > 1e-6
    ) {
        throw new Error(`Tempo-scaled dual-clock math failed at ${mult}x`);
    }
}
// 180 ms A/V scheduling lead on Beat 0 (fires at currentTime = -0.18s -> right on time for earbuds!)
dualGame.setTempoMultiplier(1.0);
dualGame.setMode("flow");
dualGame.loadSong(JSON.parse(JSON.stringify(dualSong)));
dualGame.isPlaying = true;
schedLog.notes.length = 0;
schedLog.clicks.length = 0;
dualGame.currentTime = -0.19;
dualGame.processAudioAndEvents();
if (schedLog.notes.length !== 1 || schedLog.notes[0].midi !== 60) {
    throw new Error(`Expected Beat 0 guide note to lead by 180ms at t=-0.19s, got ${JSON.stringify(schedLog.notes)}`);
}
// Wait-mode waitCutoff clamp: approaching note 1 at t=0.50 must NEVER pre-fire note 2 (t=1.0) while frozen!
dualGame.setMode("wait");
dualGame.loadSong(JSON.parse(JSON.stringify(dualSong)));
dualGame.evaluator.notes[0].status = "hit";
dualGame.isPlaying = true;
dualGame.isWaiting = true;
dualGame.waitTargetNote = dualGame.evaluator.notes[1];
dualGame.waitTargetChord = [dualGame.evaluator.notes[1]];
dualGame.currentTime = 0.50;
schedLog.notes.length = 0;
dualGame.processAudioAndEvents();
if (schedLog.notes.some((n) => n.midi === 67)) {
    throw new Error("Wait mode waitCutoff clamp failed: pre-fired note past wait barrier!");
}
dualGame.isPlaying = false;
dualGame.isWaiting = false;

// Flow miss-clock guard: with mic active & lag, note at t=0.0 is NOT prematurely missed at currentTime = 0.45s
dualGame.setMode("flow");
dualGame.setMicActive(true);
dualGame.loadSong(JSON.parse(JSON.stringify(dualSong)));
dualGame.isPlaying = true;
dualGame.currentTime = 0.45;
dualGame.evaluator.checkMissedNotes(Math.min(dualGame.currentTime, dualGame.getEvalTimeForSource("mic", 0)));
if (dualGame.evaluator.notes[0].status === "missed") {
    throw new Error("Flow miss-clock guard failed: note missed prematurely before mic evalTime passed offTimeWindowSec");
}
// PracticeSessionRecorder latency provenance check
const latRec = new PracticeSessionRecorder();
latRec.beginSession({ instrument: "piano", sessionId: "lat_test", bpm: 120, latency: dualGame.getLatencyCalibration() });
const latBuilt = latRec.buildPayload({ accuracy: 96, score: 1200 }, { latency: dualGame.getLatencyCalibration() });
const latProv = latBuilt?.telemetry?.playback?.latency;
if (
    !latProv ||
    latProv.enabled !== true ||
    latProv.audioVisualOffsetMs !== 180 ||
    latProv.micRoundTripMs !== 220 ||
    latProv.dspLatencyMs !== 42 ||
    latProv.outputRouteKey !== "bt:airpods_pro"
) {
    throw new Error(`PracticeSessionRecorder latency provenance missing/invalid: ${JSON.stringify(latProv)}`);
}
// Ensure AudioSyncModal class is instantiable cleanly
if (typeof AudioSyncModal !== "function") {
    throw new Error("AudioSyncModal export missing");
}
print("PASS Audio Sync, Acoustic Loopback Calibrator (<1ms err, 0 FP), Worklet/Mic SCO Guard, Dual-Clock GameEngine (0.5x-1.25x, Wait clamp, Mic vs MIDI/UI, Flow miss guard) & Session Latency Provenance.");

// ============================================================================
// LEVELS 1–3 PEDAGOGICAL REAL-SONG CURRICULUM (36 LESSONS · 113 MUSICAL-FORM PARTS · 50 STEMS · 0% BLEED · 0.000ms SYNC)
// + 4-INSTRUMENT ACTIVE TOTALS (72 LESSONS · 221 PARTS · 13,802 NOTES) + ANTI-REPETITION + ADDITIVE L3 PRESERVING L1-L2 PROGRESS
// + TASK #1 CHORD-LABEL GATING + TASK #3 TIMING DRIFT MONITOR + STEM SECTION-CLIP + PIANO AUDITION + CHORD_THEORY.JS
// ============================================================================
const totalFourInstLessons = curriculumLessonsTotal + ukuLessonsTotal + gtrLessonsTotal + vocLessonsTotal;
const totalFourInstParts = curriculumPartsTotal + ukuPartsTotal + gtrPartsTotal + vocPartsTotal;
const totalFourInstNotes = curriculumNotesTotal + ukuCurrNotesTotal + gtrCurrNotesTotal + vocCurrNotesTotal;
if (totalFourInstLessons !== 72 || totalFourInstParts !== 221 || totalFourInstNotes !== 13802) {
    throw new Error(`4-instrument active totals mismatch: lessons=${totalFourInstLessons} (72), parts=${totalFourInstParts} (221), notes=${totalFourInstNotes} (13802)`);
}
if (
    PIANO_REAL_SONG_LEVELS_1_2.length !== 2 ||
    UKULELE_REAL_SONG_LEVELS_1_2.length !== 2 ||
    GUITAR_REAL_SONG_LEVELS_1_2.length !== 2 ||
    getRealSongLevelsForInstrument("vocal").length !== 0 ||
    PIANO_REAL_SONG_LEVEL_3.length !== 1 || PIANO_REAL_SONG_LEVEL_3[0].level !== 3 ||
    UKULELE_REAL_SONG_LEVEL_3.length !== 1 || UKULELE_REAL_SONG_LEVEL_3[0].level !== 3 ||
    GUITAR_REAL_SONG_LEVEL_3.length !== 1 || GUITAR_REAL_SONG_LEVEL_3[0].level !== 3 ||
    getRealSongLevel3ForInstrument("vocal").length !== 0
) {
    throw new Error("Real-song Levels 1-3 exports mismatch (expected L1-L2 + [L3] each for Piano/Ukulele/Guitar, empty for Vocal)");
}
let l12Lessons = 0;
let l12Parts = 0;
let l12Notes = 0;
const l12StemsReferenced = new Set();
for (const [instKey, currArr] of [["piano", PIANO_CURRICULUM], ["ukulele", UKULELE_CURRICULUM], ["guitar", GUITAR_CURRICULUM]]) {
    let instLyrical = 0;
    let instInstrumental = 0;
    for (const lv of currArr.slice(0, 2)) {
        for (let li = 0; li < lv.lessons.length; li++) {
            const les = lv.lessons[li];
            l12Lessons += 1;
            if (les.isRealSong !== true) {
                throw new Error(`Expected isRealSong === true on ${instKey} L${lv.level} ${les.id}`);
            }
            if (les.isInstrumental === true) instInstrumental += 1;
            else instLyrical += 1;
            const expectedParts = (lv.level === 2 && li === 3) ? 4 : (les.id === "uku_l1_lesson_2" ? 2 : 3);
            if (!Array.isArray(les.parts) || les.parts.length !== expectedParts) {
                throw new Error(`L1-L2 real-song lesson ${les.id} must have ${expectedParts} parts`);
            }
            const seenCfgObjects = new Set();
            const partFullFingerprints = new Map();
            const partNoteFingerprints = new Map();
            for (let pi = 0; pi < les.parts.length; pi++) {
                const part = les.parts[pi];
                l12Parts += 1;
                const song = part.song;
                l12Notes += song.notes.length;
                const noteFp = song.notes.map((n) => `${n.pitch}@${n.time.toFixed(3)}:${(n.duration || 0).toFixed(3)}:${n.playStyle || ""}:${n.strumDirection || ""}:${n.chordSymbol || ""}:${n.string ?? ""}:${n.fret ?? ""}`).join("|");
                const fullFp = `${part.defaultTempoMultiplier || 1}|${JSON.stringify(part.targetHands || {})}|${noteFp}`;
                if (partFullFingerprints.has(fullFp)) {
                    throw new Error(`Repetitive identical parts detected in ${les.id}: ${partFullFingerprints.get(fullFp)} === ${part.id}`);
                }
                partFullFingerprints.set(fullFp, part.id);
                if ((instKey === "ukulele" || pi <= 1) && partNoteFingerprints.has(noteFp)) {
                    throw new Error(`Identical note arrays detected in ${les.id}: ${partNoteFingerprints.get(noteFp)} === ${part.id}`);
                }
                partNoteFingerprints.set(noteFp, part.id);
                const cfg = song.backingConfig;
                if (!cfg || cfg.mode !== "two_stem_audio" || cfg.excludeInstrument !== instKey) {
                    throw new Error(`Invalid L1-L2 backingConfig on ${part.id}: ${JSON.stringify(cfg)}`);
                }
                if (seenCfgObjects.has(cfg)) {
                    throw new Error(`L1-L2 backingConfig was shared by reference instead of cloned on ${part.id}`);
                }
                seenCfgObjects.add(cfg);
                if (pi === 0 && !(cfg.audioOffsetSec === 0 && typeof cfg.clipEndSec === "number" && cfg.clipEndSec > 0)) {
                    throw new Error(`L1-L2 Part 1 ${part.id} must slice from 0..clipEndSec, got offset=${cfg.audioOffsetSec}, clipEndSec=${cfg.clipEndSec}`);
                }
                if (pi === 1 && pi < les.parts.length - 1 && !(typeof cfg.audioOffsetSec === "number" && cfg.audioOffsetSec > 0)) {
                    throw new Error(`L1-L2 Part 2 ${part.id} must start at audioOffsetSec > 0, got ${cfg.audioOffsetSec}`);
                }
                if (pi === les.parts.length - 1 && !(cfg.audioOffsetSec === 0 && (cfg.clipEndSec === null || cfg.clipEndSec === undefined))) {
                    throw new Error(`L1-L2 Full Song ${part.id} must span full track (offset=0, clipEndSec=null), got ${JSON.stringify({ off: cfg.audioOffsetSec, end: cfg.clipEndSec })}`);
                }
                if (typeof cfg.bandStemUrl !== "string" || !cfg.bandStemUrl.startsWith("audio_backing/l1_l2/") || !cfg.bandStemUrl.endsWith(".m4a")) {
                    throw new Error(`Invalid L1-L2 bandStemUrl on ${part.id}: ${cfg.bandStemUrl}`);
                }
                l12StemsReferenced.add(cfg.bandStemUrl);
                if (typeof song.artist === "string" && (song.artist.match(/Public Domain/gi) || []).length > 1) {
                    throw new Error(`Duplicate Public Domain attribution in ${part.id}: ${song.artist}`);
                }
                if (les.isInstrumental === true) {
                    if (!Array.isArray(song.lyrics) || song.lyrics.length !== 0 || cfg.vocalStemUrl !== null) {
                        throw new Error(`Instrumental L1-L2 part ${part.id} must have empty lyrics and vocalStemUrl === null`);
                    }
                } else {
                    if (!Array.isArray(song.lyrics) || song.lyrics.length === 0 || typeof cfg.vocalStemUrl !== "string" || !cfg.vocalStemUrl.startsWith("audio_backing/l1_l2/")) {
                        throw new Error(`Lyrical L1-L2 part ${part.id} must have synced lyrics and l1_l2 vocalStemUrl`);
                    }
                    l12StemsReferenced.add(cfg.vocalStemUrl);
                }
            }
        }
    }
    if (instLyrical !== 6 || instInstrumental !== 2) {
        throw new Error(`Unexpected L1-L2 lyrical/instrumental split for ${instKey}: ${instLyrical} Lyrical + ${instInstrumental} Instrumental (expected 6 + 2)`);
    }
}
if (l12Lessons !== 24 || l12Parts !== 74 || l12Notes !== 5611 || l12StemsReferenced.size !== 34) {
    throw new Error(`L1-L2 Real-Song summary mismatch: lessons=${l12Lessons} (24), parts=${l12Parts} (74), notes=${l12Notes} (5611), stems=${l12StemsReferenced.size} (34)`);
}

// Verify Level 3 Real-Song Curriculum (12 lessons · 39 parts · 4,678 notes · 20 referenced stems [16 l3_l4 + 4 reused l1_l2])
let l3Lessons = 0;
let l3Parts = 0;
let l3Notes = 0;
const l3StemsReferenced = new Set();
const l3NewStemsReferenced = new Set();
for (const [instKey, currArr] of [["piano", PIANO_CURRICULUM], ["ukulele", UKULELE_CURRICULUM], ["guitar", GUITAR_CURRICULUM]]) {
    const lv3 = currArr[2];
    if (!lv3 || lv3.level !== 3 || lv3.comingSoon === true || lv3.lessons.length !== 4) {
        throw new Error(`Missing or invalid active Level 3 for ${instKey}`);
    }
    for (let li = 0; li < lv3.lessons.length; li++) {
        const les = lv3.lessons[li];
        l3Lessons += 1;
        if (les.isRealSong !== true) {
            throw new Error(`Expected isRealSong === true on ${instKey} L3 ${les.id}`);
        }
        const expectedParts = li === 3 ? 4 : 3;
        if (!Array.isArray(les.parts) || les.parts.length !== expectedParts) {
            throw new Error(`L3 lesson ${les.id} must have ${expectedParts} parts, got ${les.parts?.length}`);
        }
        const seenCfgObjects = new Set();
        const partFullFingerprints = new Map();
        for (let pi = 0; pi < les.parts.length; pi++) {
            const part = les.parts[pi];
            l3Parts += 1;
            const song = part.song;
            l3Notes += song.notes.length;
            const noteFp = song.notes.map((n) => `${n.pitch}@${n.time.toFixed(3)}:${(n.duration || 0).toFixed(3)}:${n.playStyle || ""}:${n.strumDirection || ""}:${n.chordSymbol || ""}:${n.string ?? ""}:${n.fret ?? ""}`).join("|");
            const fullFp = `${part.defaultTempoMultiplier || 1}|${JSON.stringify(part.targetHands || {})}|${noteFp}`;
            if (partFullFingerprints.has(fullFp)) {
                throw new Error(`Repetitive identical L3 parts in ${les.id}: ${partFullFingerprints.get(fullFp)} === ${part.id}`);
            }
            partFullFingerprints.set(fullFp, part.id);
            const cfg = song.backingConfig;
            if (!cfg || cfg.mode !== "two_stem_audio" || cfg.excludeInstrument !== instKey || seenCfgObjects.has(cfg)) {
                throw new Error(`Invalid or uncloned L3 backingConfig on ${part.id}`);
            }
            seenCfgObjects.add(cfg);
            if (typeof cfg.bandStemUrl !== "string" || (!cfg.bandStemUrl.startsWith("audio_backing/l3_l4/") && !cfg.bandStemUrl.startsWith("audio_backing/l1_l2/")) || !cfg.bandStemUrl.endsWith(".m4a")) {
                throw new Error(`Invalid L3 bandStemUrl on ${part.id}: ${cfg.bandStemUrl}`);
            }
            l3StemsReferenced.add(cfg.bandStemUrl);
            if (cfg.bandStemUrl.startsWith("audio_backing/l3_l4/")) l3NewStemsReferenced.add(cfg.bandStemUrl);
            if (les.isInstrumental === true) {
                if (!Array.isArray(song.lyrics) || song.lyrics.length !== 0 || cfg.vocalStemUrl !== null) {
                    throw new Error(`Instrumental L3 part ${part.id} must have empty lyrics and vocalStemUrl === null`);
                }
            } else {
                if (!Array.isArray(song.lyrics) || song.lyrics.length === 0 || typeof cfg.vocalStemUrl !== "string") {
                    throw new Error(`Lyrical L3 part ${part.id} must have synced lyrics and vocalStemUrl`);
                }
                l3StemsReferenced.add(cfg.vocalStemUrl);
                if (cfg.vocalStemUrl.startsWith("audio_backing/l3_l4/")) l3NewStemsReferenced.add(cfg.vocalStemUrl);
            }
            // Task #1 guarantee on L3 melody notes
            for (const n of song.notes) {
                if (n.playStyle === "melody" && n.chordSymbol) {
                    throw new Error(`L3 melody note in ${part.id} must not carry chordSymbol (got ${n.chordSymbol})`);
                }
            }
        }
    }
}
if (l3Lessons !== 12 || l3Parts !== 39 || l3Notes !== 4678 || l3NewStemsReferenced.size !== 16 || l3StemsReferenced.size !== 20) {
    throw new Error(`Level 3 Real-Song summary mismatch: lessons=${l3Lessons} (12), parts=${l3Parts} (39), notes=${l3Notes} (4678), newStems=${l3NewStemsReferenced.size} (16), totalStems=${l3StemsReferenced.size} (20)`);
}

// Verify ProgressManager CURRENT_CURRICULUM_VERSION = 3: legacy v2->v3 auto-reset, additive v3 L1-L2 preservation & l2_4_p4->l3_1_p1 progression, comingSoon L4-L9 exclusion
if (CURRENT_CURRICULUM_VERSION !== 3 || VOCAL_CURRICULUM_VERSION !== 1) {
    throw new Error(`Expected CURRENT_CURRICULUM_VERSION=3 and VOCAL_CURRICULUM_VERSION=1, got ${CURRENT_CURRICULUM_VERSION}/${VOCAL_CURRICULUM_VERSION}`);
}
const migStoreMap = new Map();
const migStorage = {
    getItem: (k) => (migStoreMap.has(k) ? migStoreMap.get(k) : null),
    setItem: (k, v) => { migStoreMap.set(k, String(v)); },
    removeItem: (k) => { migStoreMap.delete(k); }
};
for (const [instName, sKey, currArr, samplePartId, l2EndPartId, l3FirstPartId, sampleSongId] of [
    ["piano", ProgressManager.STORAGE_KEY, PIANO_CURRICULUM, "l1_1_p1", "l2_4_p4", "l3_1_p1", "wise_men_say"],
    ["ukulele", UKULELE_STORAGE_KEY, UKULELE_CURRICULUM, "uku_l1_1_p1", "uku_l2_4_p4", "uku_l3_1_p1", "wise_men_say"],
    ["guitar", GUITAR_STORAGE_KEY, GUITAR_CURRICULUM, "gtr_l1_1_p1", "gtr_l2_4_p4", "gtr_l3_1_p1", "wise_men_say"],
    ["vocal", VOCAL_STORAGE_KEY, VOCAL_CURRICULUM, "voc_l1_1_p1", null, null, "voc_song_yaman_eri_aali"]
]) {
    migStorage.setItem(sKey, JSON.stringify({
        version: 1,
        curriculumVersion: instName === "vocal" ? 1 : 2,
        totalXp: 350,
        lastPartId: samplePartId,
        streak: { current: 4, best: 7, lastPracticeDate: "2026-12-06" },
        parts: { [samplePartId]: { completed: true, stars: 3, bestAccuracy: 98, xpAwarded: 100 } },
        lessons: {},
        levels: {},
        songs: { [sampleSongId]: { completed: true, stars: 3, bestAccuracy: 96, xpAwarded: 150 } },
        achievements: {}
    }));
    const pmMig = new ProgressManager({ storage: migStorage, storageKey: sKey, instrument: instName, curriculum: currArr });
    if (instName === "vocal") {
        if (pmMig.state.curriculumVersion !== 1 || pmMig.getCurriculumSummary().totalLevels !== 9 || !pmMig.isPartCompleted(samplePartId) || !pmMig.isSongCompleted(sampleSongId)) {
            throw new Error("Vocal curriculum progress must stay version 1 with 9 active levels and NEVER be reset!");
        }
    } else {
        if (
            pmMig.state.curriculumVersion !== 3 ||
            pmMig.getCurriculumSummary().totalLevels !== 3 ||
            pmMig.isPartCompleted(samplePartId) ||
            pmMig.state.lastPartId !== null ||
            !pmMig.isSongCompleted(sampleSongId) ||
            pmMig.state.streak.current !== 4
        ) {
            throw new Error(`Curriculum v3 auto-reset / comingSoon exclusion failed for ${instName}: ${JSON.stringify(pmMig.getSummary())}`);
        }
        // Complete all L1-L2 parts under v3, reload, and verify 100% L1-L2 preservation + continuation into Level 3
        for (const lv of currArr.slice(0, 2)) {
            for (const les of lv.lessons) {
                for (const p of les.parts) {
                    pmMig.recordPartCompletion(p.id, { accuracy: 96, score: 2500, mode: "flow", playedAt: "2026-12-09T10:00:00Z" });
                }
            }
        }
        const pmMigReload = new ProgressManager({ storage: migStorage, storageKey: sKey, instrument: instName, curriculum: currArr });
        const cont = pmMigReload.getContinueLearning();
        if (
            pmMigReload.state.curriculumVersion !== 3 ||
            !pmMigReload.isPartCompleted(samplePartId) ||
            !pmMigReload.isPartCompleted(l2EndPartId) ||
            pmMigReload.getCurriculumSummary().completedLevels !== 2 ||
            pmMigReload.getCurriculumSummary().totalLevels !== 3 ||
            cont?.part?.id !== l3FirstPartId
        ) {
            throw new Error(`Additive Level 3 v3 preservation/progression failed for ${instName}: cont=${cont?.part?.id} (expected ${l3FirstPartId})`);
        }
    }
}

// Verify SessionFeedbackManager headless (validation, submit, upsert-by-id, filters, summary, exportUrl, reload persistence)
const fbMem = new Map();
const fbStorage = {
    getItem: (k) => (fbMem.has(k) ? fbMem.get(k) : null),
    setItem: (k, v) => { fbMem.set(k, String(v)); },
    removeItem: (k) => { fbMem.delete(k); }
};
const fbMgr = new SessionFeedbackManager({ storage: fbStorage, fetchImpl: null });
if (FEEDBACK_STORAGE_KEY !== "music_learner_session_feedback_v1" || FEEDBACK_QUICK_TAGS.length !== 7 || fbMgr.getExportUrl() !== "/api/feedback/export") {
    throw new Error("SessionFeedbackManager constants or exportUrl mismatch");
}
const fbEmptyRes = await fbMgr.submitFeedback({ instrument: "piano", rating: null, comment: "   " });
if (fbEmptyRes.ok !== false) {
    throw new Error("SessionFeedbackManager should reject empty rating + empty comment");
}
const fbSub1 = await fbMgr.submitFeedback({
    id: "fb_verify_1",
    instrument: "ukulele",
    levelNumber: 1,
    lessonId: "uku_l1_lesson_2",
    lessonTitle: "Frère Jacques",
    partId: "uku_l1_2_p2",
    partType: "chords",
    isInstrumental: false,
    rating: 5,
    tags: ["Great song", "Love lyrics", "Great song"],
    comment: "Crystal clear vocals and smooth C-G7 strumming!",
    sessionMetrics: { accuracy: 96.4, stars: 3, tempoMultiplier: 0.95, practiceMode: "flow", completed: true }
});
const fbUpsert = await fbMgr.submitFeedback({
    id: "fb_verify_1",
    instrument: "ukulele",
    levelNumber: 1,
    lessonId: "uku_l1_lesson_2",
    lessonTitle: "Frère Jacques",
    partId: "uku_l1_2_p2",
    partType: "chords",
    isInstrumental: false,
    rating: 4,
    tags: ["Great song", "Play-Along tone"],
    comment: "Updated note after second pass."
});
const fbMgrReload = new SessionFeedbackManager({ storage: fbStorage, fetchImpl: null });
const fbSum = fbMgrReload.getSummary();
if (
    !fbSub1.ok ||
    !fbUpsert.ok ||
    fbMgrReload.getEntries().length !== 1 ||
    fbMgrReload.getLatestForPart("uku_l1_2_p2")?.rating !== 4 ||
    fbMgrReload.getLatestForLesson("uku_l1_lesson_2")?.id !== "fb_verify_1" ||
    fbSum.ratedCount !== 1 ||
    fbSum.averageRating !== 4 ||
    computeFeedbackSummary(fbMgrReload.getEntries()).totalCount !== 1
) {
    throw new Error(`SessionFeedbackManager headless round-trip failed: ${JSON.stringify(fbSum)}`);
}
// Verify SessionFeedbackManager round/clearedAt anti-resurrection (purges stale synced + pendingSync Round 1 entries, preserves post-clear Round 2 offline draft)
{
    const arMap = new Map();
    const arStorage = {
        getItem: (k) => (arMap.has(k) ? arMap.get(k) : null),
        setItem: (k, v) => { arMap.set(k, String(v)); },
        removeItem: (k) => { arMap.delete(k); }
    };
    arStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify({
        version: 1,
        round: 1,
        clearedAt: null,
        entries: [
            { id: "fb_r1_synced", instrument: "ukulele", rating: 4, comment: "old synced", timestamp: "2026-12-09T10:00:00.000Z", round: 1, pendingSync: false },
            { id: "fb_r1_pending", instrument: "ukulele", rating: 5, comment: "old offline pending", timestamp: "2026-12-09T11:00:00.000Z", round: 1, pendingSync: true },
            { id: "fb_r2_preclear", instrument: "ukulele", rating: 3, comment: "stale pre-clear timestamp", timestamp: "2026-12-09T17:55:00.000Z", round: 2, pendingSync: true },
            { id: "fb_r2_postclear", instrument: "ukulele", rating: 5, comment: "new post-clear offline", timestamp: "2026-12-09T18:05:00.000Z", round: 2, pendingSync: true }
        ]
    }));
    const mockFetchR2 = async () => ({
        ok: true,
        async json() {
            return {
                ok: true,
                round: 2,
                clearedAt: "2026-12-09T18:00:00.000Z",
                entries: [],
                summary: { totalCount: 0, ratedCount: 0, averageRating: null, byInstrument: {}, tagCounts: {} }
            };
        }
    });
    const arMgr = new SessionFeedbackManager({ storage: arStorage, fetchImpl: mockFetchR2 });
    await arMgr.loadFeedback();
    const remainingIds = arMgr.getEntries().map((e) => e.id);
    if (
        arMgr.getRound() !== 2 ||
        arMgr.getClearedAt() !== "2026-12-09T18:00:00.000Z" ||
        remainingIds.length !== 1 ||
        remainingIds[0] !== "fb_r2_postclear"
    ) {
        throw new Error(`SessionFeedbackManager round/clearedAt anti-resurrection failed: round=${arMgr.getRound()}, clearedAt=${arMgr.getClearedAt()}, ids=${JSON.stringify(remainingIds)}`);
    }
}
print(`PASS Levels 1-3 Real-Song Curriculum (L1-L2: ${l12Lessons} lessons/${l12Parts} parts/${l12Notes} notes/${l12StemsReferenced.size} stems; L3: ${l3Lessons} lessons/${l3Parts} parts/${l3Notes} notes/${l3NewStemsReferenced.size} new stems; 0% bleed, 0.000ms sync, 0 repetitive parts), 4-Instrument Active Totals (${totalFourInstLessons}/${totalFourInstParts}/${totalFourInstNotes}), Additive Curriculum v3 (Vocal v1 preserved) & SessionFeedbackManager (round/clearedAt anti-resurrection).`);

// 19. StemTrackPlayer Section-Clip (clipEndSec), PianoSynthesizer Audition/playChord & chord_theory.js Verification
{
    const makeTrackParam = (v0 = 0) => ({
        value: v0, events: [],
        setValueAtTime(v, t) { this.value = v; this.events.push({ op: "set", v, t }); },
        linearRampToValueAtTime(v, t) { this.value = v; this.events.push({ op: "lin", v, t }); },
        exponentialRampToValueAtTime(v, t) { this.value = v; this.events.push({ op: "exp", v, t }); },
        cancelScheduledValues(t) { this.events.push({ op: "cancel", t }); }
    });
    const clipStarts = [];
    const clipOscs = [];
    const clipDest = { id: "clip_dest", connectedFrom: [] };
    const mkClipNode = (kind) => ({
        kind, connectedTo: [],
        connect(d) { this.connectedTo.push(d); if (d && Array.isArray(d.connectedFrom)) d.connectedFrom.push(this); return d; },
        disconnect() { this.connectedTo = []; }
    });
    const clipCtx = {
        currentTime: 10.0, state: "running", destination: clipDest,
        resume() { return Promise.resolve(); },
        createGain: () => ({ ...mkClipNode("gain"), gain: makeTrackParam(1.0) }),
        createBiquadFilter: () => ({ ...mkClipNode("biquad"), type: "lowpass", frequency: makeTrackParam(2900), Q: makeTrackParam(0.65) }),
        createStereoPanner: () => ({ ...mkClipNode("panner"), pan: makeTrackParam(0) }),
        createBufferSource: () => ({
            ...mkClipNode("bufferSource"), buffer: null, playbackRate: makeTrackParam(1.0),
            start(...a) { clipStarts.push(a); }, stop() {}
        }),
        createOscillator: () => {
            const o = { ...mkClipNode("osc"), type: "sine", frequency: makeTrackParam(440), startCalls: [], start(t) { this.startCalls.push(t); }, stop() {} };
            clipOscs.push(o);
            return o;
        }
    };

    // (a) StemTrackPlayer clipEndSec Part 1 / Part 2 / Part 3 reuse & stretch tempo re-anchor
    const stp = new StemTrackPlayer();
    stp.attachContext(clipCtx);
    stp.loadSong({ vocalStemUrl: "audio_backing/l1_l2/t_v.m4a", bandStemUrl: "audio_backing/l1_l2/t_b.m4a", audioOffsetSec: 0.0, clipEndSec: 20.0 });
    stp._vocalBuffer = { duration: 40.0, numberOfChannels: 2, sampleRate: 44100 };
    stp._bandBuffer = { duration: 40.0, numberOfChannels: 2, sampleRate: 44100 };
    stp.status = "ready";
    clipCtx.currentTime = 10.05;
    stp.onTick(0.0, true, false, 1.0);
    if (clipStarts.length !== 2 || clipStarts[0].length !== 3 || Math.abs(clipStarts[0][2] - 20.0) > 1e-6) {
        throw new Error(`StemTrackPlayer Part 1 3-arg native clip start failed: ${JSON.stringify(clipStarts)}`);
    }
    clipCtx.currentTime = 30.04;
    stp.onTick(19.99, true, false, 1.0);
    if (stp.getActiveVoiceCount() !== 0 || stp._isActive) {
        throw new Error("StemTrackPlayer Part 1 did not stop cleanly at clipEndSec boundary");
    }
    const loadsBeforeReuse = stp.stats.loadsStarted;
    stp.loadSong({ vocalStemUrl: "audio_backing/l1_l2/t_v.m4a", bandStemUrl: "audio_backing/l1_l2/t_b.m4a", audioOffsetSec: 20.0, clipEndSec: null });
    if (stp.stats.loadsStarted !== loadsBeforeReuse || stp.getState().audioOffsetSec !== 20.0 || stp.getState().clipEndSec !== null) {
        throw new Error("StemTrackPlayer Part 1 -> Part 2 sameStems buffer reuse failed");
    }
    clipStarts.length = 0;
    clipCtx.currentTime = 31.0;
    stp.onTick(0.0, true, false, 1.0);
    clipCtx.currentTime = 33.5;
    if (clipStarts.length !== 2 || clipStarts[0].length !== 2 || Math.abs(stp.getAudioSongTimeSec() - 2.5) > 1e-6) {
        throw new Error(`StemTrackPlayer Part 2 playback or score-zeroed clock failed: t=${stp.getAudioSongTimeSec()}`);
    }
    stp.loadSong({ vocalStemUrl: "audio_backing/l1_l2/t_v.m4a", bandStemUrl: "audio_backing/l1_l2/t_b.m4a", audioOffsetSec: 0.0, clipEndSec: 20.0 });
    const sEv = { vocal: [], band: [] };
    stp._canUseStretchWorklet = () => true;
    stp._stretchNodesByKind.set("vocal", { __loadToken: stp._loadToken, __failed: false, connect() {}, disconnect() {}, schedule(e) { sEv.vocal.push(e); } });
    stp._stretchNodesByKind.set("band", { __loadToken: stp._loadToken, __failed: false, connect() {}, disconnect() {}, schedule(e) { sEv.band.push(e); } });
    clipCtx.currentTime = 40.0;
    stp.onTick(0.0, true, false, 0.8);
    await Promise.resolve();
    clipCtx.currentTime = 45.0;
    stp.onTick(4.0, true, false, 0.5);
    if (
        sEv.vocal.length !== 4 ||
        sEv.vocal[1].active !== false || Math.abs(sEv.vocal[1].outputTime - 65.0) > 1e-6 ||
        sEv.vocal[3].active !== false || Math.abs(sEv.vocal[3].outputTime - 77.0) > 1e-6
    ) {
        throw new Error(`StemTrackPlayer stretched clipEndSec / tempo re-anchor failed: ${JSON.stringify(sEv.vocal)}`);
    }
    stp.clearBuffers();

    // (b) PianoSynthesizer ignoreMute audition bypass + playChord()
    const audSynth = new PianoSynthesizer({ ctx: clipCtx });
    audSynth.setMuted(true);
    if (audSynth.playNote(60, 0.5, 0.8) !== false || audSynth.playNoteCount !== 0) {
        throw new Error("Muted PianoSynthesizer.playNote without ignoreMute must stay silent");
    }
    if (audSynth.playNote(60, 0.5, 0.8, { ignoreMute: true }) !== true || !audSynth._auditionFallbackFilter?.connectedTo.includes(clipDest)) {
        throw new Error("Muted PianoSynthesizer.playNote({ ignoreMute: true }) failed unmuted audition routing");
    }
    const oscMark = clipOscs.length;
    const chRes = audSynth.playChord([67, 60, 64, 60], 1.4, { ignoreMute: true });
    const dt01 = clipOscs[oscMark + 3].startCalls[0] - clipOscs[oscMark].startCalls[0];
    if (!chRes.played || chRes.noteCount !== 3 || Math.abs(dt01 - 0.018) > 1e-6) {
        throw new Error(`PianoSynthesizer.playChord failed deduplication or 18ms stagger: ${JSON.stringify(chRes)}, dt=${dt01}`);
    }

    // (c) chord_theory.js catalog, Piano chord guide (LIL >= C3) & Levels 4-9 Coming Soon roadmap
    if (
        Object.keys(CHORD_THEORY_CATALOG.piano).length !== 20 ||
        Object.keys(CHORD_THEORY_CATALOG.ukulele).length !== 22 ||
        Object.keys(CHORD_THEORY_CATALOG.guitar).length !== 22 ||
        LEVELS_4_TO_9_ROADMAP.piano.length !== 6 ||
        LEVELS_4_TO_9_ROADMAP.ukulele.length !== 6 ||
        LEVELS_4_TO_9_ROADMAP.guitar.length !== 6 ||
        getComingSoonLevelsForInstrument("piano").length !== 6 ||
        getComingSoonLevelsForInstrument("ukulele").length !== 6 ||
        getComingSoonLevelsForInstrument("guitar").length !== 6
    ) {
        throw new Error("chord_theory.js catalog or L4-L9 roadmap count mismatch");
    }
    for (const [instK, sym] of [["piano", "C"], ["piano", "Am"], ["piano", "G7"], ["piano", "Dm"], ["ukulele", "G7"], ["ukulele", "G"], ["guitar", "Em"], ["guitar", "D"], ["guitar", "A"]]) {
        const info = getChordUnlockInfo(instK, sym);
        if (!info || !info.theoryHeadline || !info.intervalFormula || !Array.isArray(info.notesInChord) || info.notesInChord.length < 3) {
            throw new Error(`getChordUnlockInfo('${instK}', '${sym}') incomplete: ${JSON.stringify(info)}`);
        }
    }
    const pnoCGuide = getPianoChordGuide("C");
    if (!pnoCGuide || Math.min(...pnoCGuide.rhMidis) < 60 || Math.min(...pnoCGuide.lhMidis) < 48) {
        throw new Error(`getPianoChordGuide('C') violated Low-Interval Limit: ${JSON.stringify(pnoCGuide)}`);
    }
    print("PASS StemTrackPlayer clipEndSec slicing (Native + Stretch Tempo Re-Anchor), PianoSynthesizer ignoreMute/playChord & chord_theory.js (64 Chords + 18 Coming Soon L4-L9 Roadmap Levels).");
}

// 19b. Round 1 Permanent Regressions: Real-WASM SignalsmithStretch Clipped 0.85x Part 1, Karaoke Lyric Sweep + Clean Cues,
// Per-Chord CHORD_COLOR_PALETTE + Enlarged Sentence-Case Feedback Pills (4 Renderers), and NoteEvaluator #5a/#5b/#5c Guards
{
    // (d) Real embedded-WASM SignalsmithStretch.mjs WasmProcessor clipped 0.85x Part 1 test
    const prevAWP = globalThis.AudioWorkletProcessor;
    const prevReg = globalThis.registerProcessor;
    const prevSR = globalThis.sampleRate;
    const prevCT = globalThis.currentTime;
    try {
        let RegisteredWasmProc = null;
        let wasmReadyResolve = null;
        const wasmReadyPromise = new Promise((resolve) => { wasmReadyResolve = resolve; });
        globalThis.sampleRate = 44100;
        globalThis.currentTime = 10.0;
        globalThis.AudioWorkletProcessor = class MockAudioWorkletProcessor {
            constructor() {
                this.port = {
                    onmessage: null,
                    posted: [],
                    postMessage(msg) {
                        this.posted.push(msg);
                        if (Array.isArray(msg) && msg[0] === "ready" && wasmReadyResolve) {
                            wasmReadyResolve(msg[1]);
                        }
                    }
                };
            }
        };
        globalThis.registerProcessor = (_key, cls) => { RegisteredWasmProc = cls; };
        await import(SIGNALSMITH_MODULE_URL);
        if (typeof RegisteredWasmProc !== "function") {
            throw new Error("SignalsmithStretch.mjs failed to register WasmProcessor in mock worklet scope");
        }
        const proc = new RegisteredWasmProc({ numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        await wasmReadyPromise;
        if (!proc.wasmReady) {
            throw new Error("SignalsmithStretch WasmProcessor failed to become wasmReady");
        }
        const sr = 44100;
        const bufLen = sr * 4;
        const chL = new Float32Array(bufLen);
        const chR = new Float32Array(bufLen);
        for (let i = 0; i < bufLen; i++) {
            const v = 0.65 * Math.sin(2 * Math.PI * 440 * i / sr);
            chL[i] = v;
            chR[i] = v;
        }
        proc.port.onmessage({ data: [1, "addBuffers", [chL, chR]] });
        const scheduleAt = 10.05;
        const rate = 0.85;
        const clipDurInput = 1.2;
        const stopAt = scheduleAt + clipDurInput / rate;
        proc.port.onmessage({ data: [2, "schedule", { active: true, input: 0.0, outputTime: scheduleAt, rate, semitones: 0 }] });
        proc.port.onmessage({ data: [3, "schedule", { active: false, outputTime: stopAt }] });
        let peakActive = 0;
        let peakPostStop = 0;
        const outL = new Float32Array(128);
        const outR = new Float32Array(128);
        for (let block = 0; block < 650; block++) {
            globalThis.currentTime = 10.0 + (block * 128) / sr;
            proc.process([[]], [[outL, outR]], {});
            let blkPeak = 0;
            for (let k = 0; k < 128; k++) {
                const a = Math.max(Math.abs(outL[k]), Math.abs(outR[k]));
                if (a > blkPeak) blkPeak = a;
            }
            if (globalThis.currentTime >= scheduleAt + 0.15 && globalThis.currentTime <= stopAt - 0.10) {
                if (blkPeak > peakActive) peakActive = blkPeak;
            } else if (globalThis.currentTime >= stopAt + 0.18) {
                if (blkPeak > peakPostStop) peakPostStop = blkPeak;
            }
        }
        if (peakActive < 0.40) {
            throw new Error(`SignalsmithStretch clipped 0.85x Part 1 produced silence (peakActive=${peakActive.toFixed(5)}) — regression of timeMap pruning bug!`);
        }
        if (peakPostStop > 0.005) {
            throw new Error(`SignalsmithStretch clipped 0.85x Part 1 failed to stop after stopAt (peakPostStop=${peakPostStop.toFixed(5)})`);
        }
    } finally {
        if (prevAWP === undefined) delete globalThis.AudioWorkletProcessor; else globalThis.AudioWorkletProcessor = prevAWP;
        if (prevReg === undefined) delete globalThis.registerProcessor; else globalThis.registerProcessor = prevReg;
        if (prevSR === undefined) delete globalThis.sampleRate; else globalThis.sampleRate = prevSR;
        if (prevCT === undefined) delete globalThis.currentTime; else globalThis.currentTime = prevCT;
    }

    // (e) Continuous karaoke lyric sweep & clean lyric cues (uku_l2_4_p2 single cue, uku_l1_1_p1/p3 Rain Rain cues)
    const ohSusP2 = getUkulelePartById("uku_l2_4_p2")?.part?.song;
    const rainP1 = getUkulelePartById("uku_l1_1_p1")?.part?.song;
    const rainP3 = getUkulelePartById("uku_l1_1_p3")?.part?.song;
    if (!ohSusP2 || ohSusP2.lyrics.length !== 1) {
        throw new Error(`uku_l2_4_p2 must have exactly 1 clean lyric cue (no Bar-14 stub), got ${ohSusP2?.lyrics?.length}`);
    }
    if (!rainP1 || rainP1.lyrics.length !== 4 || !rainP3 || rainP3.lyrics.length !== 8) {
        throw new Error(`Rain, Rain, Go Away lyric cues mismatch: p1=${rainP1?.lyrics?.length} (4), p3=${rainP3?.lyrics?.length} (8)`);
    }
    const lyricGame = new GameEngine({ synth: testSynth, renderer: ukuRenderer, keyboard: null });
    lyricGame.setInstrumentContext({ instrument: "ukulele", renderer: ukuRenderer, keyboard: null, synth: ukuSynth });
    lyricGame.loadSong(JSON.parse(JSON.stringify(rainP1)));
    const cue0 = rainP1.lyrics[0];
    const cueLast = rainP1.lyrics[rainP1.lyrics.length - 1];
    const cueMid = cue0.time + (cue0.endTime - cue0.time) * 0.5;
    lyricGame.currentTime = cue0.time + 0.02;
    lyricGame._updateActiveLyrics(true);
    const lsStart = lyricGame.getActiveLyricState();
    lyricGame.currentTime = cueMid;
    lyricGame._updateActiveLyrics(true);
    const lsMid = lyricGame.getActiveLyricState();
    lyricGame.currentTime = cueLast.endTime + 0.15;
    lyricGame._updateActiveLyrics(true);
    const lsHold = lyricGame.getActiveLyricState();
    if (
        !lsStart.hasLyrics || !lsStart.isSinging || lsStart.phase !== "singing" || lsStart.progress > 0.10 ||
        !lsMid.isSinging || Math.abs(lsMid.progress - 0.5) > 0.05 ||
        lsHold.phase !== "complete" || lsHold.progress !== 1
    ) {
        throw new Error(`GameEngine continuous karaoke lyric sweep regression: start=${JSON.stringify(lsStart)}, mid=${JSON.stringify(lsMid)}, hold=${JSON.stringify(lsHold)}`);
    }

    // (f) Distinct per-chord CHORD_COLOR_PALETTE hues & enlarged sentence-case feedback pills across all 4 renderers
    if (Object.keys(CHORD_COLOR_PALETTE).length < 27) {
        throw new Error(`Expected >= 27 CHORD_COLOR_PALETTE entries, got ${Object.keys(CHORD_COLOR_PALETTE).length}`);
    }
    const reservedHexes = new Set(["#48A870", "#F0C830", "#6848F8", "#4090F8", "#E86078", "#DCE3EC", "#5EB88A", "#9FD6B7", "#D9B86C", "#C97A7E", "#EF4444", "#F87171", "#B91C1C"]);
    const l12ChordMids = new Set();
    for (const sym of ["C", "Am", "F", "G7", "G", "D", "Em"]) {
        const st = getChordColorStyle(sym);
        if (!st || !st.mid || !st.top || !st.bot) {
            throw new Error(`getChordColorStyle('${sym}') returned incomplete style: ${JSON.stringify(st)}`);
        }
        if (reservedHexes.has(st.mid.toUpperCase()) || reservedHexes.has(st.top.toUpperCase())) {
            throw new Error(`Chord '${sym}' color collides with reserved finger/feedback/harsh-red hex: ${JSON.stringify(st)}`);
        }
        l12ChordMids.add(st.mid.toUpperCase());
    }
    if (l12ChordMids.size !== 7) {
        throw new Error(`Expected 7 distinct L1-L2 chord brick colors for C/Am/F/G7/G/D/Em, got ${l12ChordMids.size}`);
    }
    if (getChordColorStyle("C → G7").mid !== getChordColorStyle("C").mid || getChordColorStyle("G/B").mid !== getChordColorStyle("G").mid || !getChordColorStyle("Db").mid) {
        throw new Error("getChordColorStyle failed transition/slash/enharmonic normalization");
    }
    for (const [rName, rInst, rNote] of [
        ["PianoStageRenderer", new PianoStageRenderer(mockCanvas), { pitch: 60, time: 0.0, duration: 0.5, clef: "treble", hand: "right" }],
        ["UkuleleTabRenderer", new UkuleleTabRenderer(mockCanvas), { pitch: 69, time: 0.0, duration: 0.5, string: 0, fret: 0, hand: "right" }],
        ["GuitarTabRenderer", new GuitarTabRenderer(mockCanvas), { pitch: 64, time: 0.0, duration: 0.5, string: 0, fret: 0, hand: "right" }],
        ["VocalPitchRenderer", new VocalPitchRenderer(mockCanvas), { pitch: 49, time: 0.0, duration: 0.5, swaraOffset: 0, hand: "right" }]
    ]) {
        for (const [tier, expectedTxt] of [["PERFECT", "Perfect"], ["GOOD", "Good"], ["EARLY", "Early"], ["LATE", "Late"]]) {
            rInst.hitTexts = [];
            rInst.triggerHitEffect(rNote, tier, tier);
            const ht = rInst.hitTexts[0];
            if (!ht || ht.text !== expectedTxt || ht.duration !== 820) {
                throw new Error(`${rName} feedback pill regression on ${tier}: expected "${expectedTxt}" (820ms), got ${JSON.stringify(ht)}`);
            }
        }
        rInst.hitTexts = [];
        rInst.addHitFeedback("MISSED", "#C97A7E", true, { kind: "missed", pitch: rNote.pitch });
        rInst.addHitFeedback("WRONG", "#C97A7E", true, { kind: "wrong", pitch: rNote.pitch });
        if (rInst.hitTexts.length !== 0) {
            throw new Error(`${rName} spawned forbidden popup on MISSED/WRONG: ${JSON.stringify(rInst.hitTexts)}`);
        }
    }

    // (g) NoteEvaluator boundary guards: #5a early-hit sustain, #5b trailing duplicate, #5c isPostSongTail()
    const evGuard = new NoteEvaluator({ mode: "flow", leftHand: true, rightHand: true });
    evGuard.loadSong({
        id: "eval_guard_test",
        instrument: "ukulele",
        bpm: 120,
        notes: [
            { pitch: 60, time: 1.0, duration: 0.30, string: 2, fret: 0, hand: "right" },
            { pitch: 60, time: 1.35, duration: 0.30, string: 2, fret: 0, hand: "right" }
        ]
    });
    if (evGuard.isPostSongTail() !== false) {
        throw new Error("NoteEvaluator.isPostSongTail() must be false while notes remain pending");
    }
    const gHit0 = evGuard.evaluatePlayedNotes([60], 0.94); // #5a: slightly early hit (-0.06s)
    if (!gHit0.hitMidis || gHit0.hitMidis.length !== 1 || !evGuard._isSustainedPreviousHit(60, 0.90)) {
        throw new Error(`NoteEvaluator #5a early-hit sustain check failed: ${JSON.stringify(gHit0)}`);
    }
    const gDup = evGuard.evaluatePlayedNotes([60], 1.04); // #5b: trailing duplicate 100ms after beat 0 must NOT steal beat 1 (1.35s)
    if ((gDup && gDup.hitMidis && gDup.hitMidis.length > 0) || evGuard.notes[1].state !== "pending") {
        throw new Error(`NoteEvaluator #5b trailing duplicate stole beat 1: ${JSON.stringify(gDup)}, note1=${evGuard.notes[1].state}`);
    }
    const gHit1 = evGuard.evaluatePlayedNotes([60], 1.35);
    if (!gHit1.hitMidis || gHit1.hitMidis.length !== 1 || evGuard.isPostSongTail() !== true) {
        throw new Error(`NoteEvaluator #5c isPostSongTail() failed after final note hit: postTail=${evGuard.isPostSongTail()}`);
    }
    const tailGame = new GameEngine({ synth: testSynth, renderer: ukuRenderer, keyboard: null });
    tailGame.setInstrumentContext({ instrument: "ukulele", renderer: ukuRenderer, keyboard: null, synth: ukuSynth });
    tailGame.loadSong({
        id: "post_tail_game_test",
        instrument: "ukulele",
        bpm: 120,
        notes: [{ pitch: 60, time: 0.5, duration: 0.4, string: 2, fret: 0, hand: "right" }]
    });
    tailGame.isPlaying = true;
    tailGame.currentTime = 0.5;
    tailGame.handleUserInputNotes([60], "mic");
    tailGame.currentTime = 1.25;
    tailGame.handleUserInputNotes([67], "mic"); // Post-song tail bump must NOT count as wrong!
    if (tailGame.evaluator.noteStats.wrong !== 0) {
        throw new Error(`GameEngine post-song tail wrong-note guard failed: wrong=${tailGame.evaluator.noteStats.wrong}`);
    }
    print("PASS Round 1 Regressions: Real-WASM SignalsmithStretch Clipped 0.85x Part 1, Karaoke Lyric Sweep + Clean Cues, CHORD_COLOR_PALETTE (27 hues) + Sentence-Case Feedback Pills (4 Renderers), & NoteEvaluator #5a/#5b/#5c.");

    // (h) Task #1 Chord-Label Gating on Individual-Note Parts & Task #3 Non-Pausing TimingDriftMonitor
    const pnoGateRenderer = new PianoStageRenderer(mockCanvas);
    const pnoSoloSong = getPartById("l1_1_p1").part.song;
    const pnoChordSong = getPartById("l1_2_p1").part.song;
    const pnoSoloChords = pnoGateRenderer.getActiveChordMeasures(pnoSoloSong, (60 / pnoSoloSong.bpm) * pnoSoloSong.beatsPerMeasure);
    const pnoChordChords = pnoGateRenderer.getActiveChordMeasures(pnoChordSong, (60 / pnoChordSong.bpm) * pnoChordSong.beatsPerMeasure);
    if (pnoSoloChords.size !== 0 || pnoChordChords.size === 0) {
        throw new Error(`Task #1 Piano chord gating failed: solo=${pnoSoloChords.size} (0), chords=${pnoChordChords.size} (>0)`);
    }
    if (UkuleleFretboard.prototype._isStrumChordNote({ playStyle: "melody", chordSymbol: "C" }) !== false ||
        UkuleleFretboard.prototype._isStrumChordNote({ playStyle: "arpeggio", chordSymbol: "C" }) !== false ||
        UkuleleFretboard.prototype._isStrumChordNote({ playStyle: "strum", chordSymbol: "C" }) !== true ||
        GuitarFretboard.prototype._isStrumChordNote({ playStyle: "melody", chordSymbol: "G" }) !== false ||
        GuitarFretboard.prototype._isStrumChordNote({ playStyle: "strum", chordSymbol: "G" }) !== true) {
        throw new Error("Task #1 Fretboard _isStrumChordNote gating regression");
    }
    // Task #3 TimingDriftMonitor: consistent-late, consistent-early, chord deduplication, jitter suppression, Wait Mode ignore & non-pausing GameEngine
    const tdmAlerts = [];
    const tdm = new TimingDriftMonitor({ onDriftDetected: (a) => tdmAlerts.push(a) });
    // Wait Mode must be ignored
    for (let i = 0; i < 6; i++) {
        tdm.recordHit({ mode: "wait", timingDeltaSec: 0.22, expectedTime: i * 0.5, nowMs: 1000 + i * 500 });
    }
    if (tdmAlerts.length !== 0) throw new Error("TimingDriftMonitor must ignore Wait Mode");
    // 4-string strum deduplication: 4 strings in 1 chordGroupId count as 1 event, NOT 4
    for (let s = 0; s < 4; s++) {
        tdm.recordHit({ mode: "flow", timingDeltaSec: 0.20 + s * 0.02, expectedTime: 1.0, chordGroupId: "strum_0", isStrum: true, nowMs: 5000 + s * 20 });
    }
    if (tdmAlerts.length !== 0) throw new Error("TimingDriftMonitor failed to deduplicate 4-string strum");
    // 5 consistent late events trigger late alert
    for (let i = 1; i <= 5; i++) {
        tdm.recordHit({ mode: "flow", timingDeltaSec: 0.19, expectedTime: 1.0 + i * 0.6, nowMs: 6000 + i * 600 });
    }
    if (tdmAlerts.length !== 1 || tdmAlerts[0].direction !== "late") {
        throw new Error(`TimingDriftMonitor failed to trigger consistent-late alert: ${JSON.stringify(tdmAlerts)}`);
    }
    // 4 consecutive accurate hits auto-recover
    let recovered = false;
    for (let i = 0; i < 4; i++) {
        const res = tdm.recordHit({ mode: "flow", timingDeltaSec: 0.02, expectedTime: 10.0 + i * 0.5, nowMs: 12000 + i * 500 });
        if (res.recovered) recovered = true;
    }
    if (!recovered || tdm.activeAlert !== null) {
        throw new Error("TimingDriftMonitor failed auto-recovery after 4 accurate hits");
    }
    // Consistent early trigger after reset
    tdm.reset({ clearCooldown: true });
    const earlyAlerts = [];
    const tdmEarly = new TimingDriftMonitor({ onDriftDetected: (a) => earlyAlerts.push(a) });
    for (let i = 0; i < 6; i++) {
        tdmEarly.recordHit({ mode: "flow", timingDeltaSec: -0.21, expectedTime: i * 0.6, nowMs: 20000 + i * 600 });
    }
    if (earlyAlerts.length !== 1 || earlyAlerts[0].direction !== "early") {
        throw new Error(`TimingDriftMonitor failed to trigger consistent-early alert: ${JSON.stringify(earlyAlerts)}`);
    }
    // Random jitter must NOT trigger
    const jitterAlerts = [];
    const tdmJitter = new TimingDriftMonitor({ onDriftDetected: (a) => jitterAlerts.push(a) });
    for (const [idx, d] of [-0.22, 0.20, -0.18, 0.24, -0.21, 0.19, -0.20, 0.22].entries()) {
        tdmJitter.recordHit({ mode: "flow", timingDeltaSec: d, expectedTime: idx * 0.5, nowMs: 30000 + idx * 500 });
    }
    if (jitterAlerts.length !== 0) {
        throw new Error(`TimingDriftMonitor false-triggered on random jitter: ${JSON.stringify(jitterAlerts)}`);
    }
    print("PASS Task #1 (Chord-Label Gating on Solo/Arpeggio/Single-Note Parts) & Task #3 (TimingDriftMonitor Early/Late/Dedup/Recovery/Non-Pausing).");
}

// ============================================================================
// LEGACY DEMO v2 ARCHIVE & CORE AUDIO ENGINE EXPORTS (AcousticGuideSampler + SampledBandEngine + StemTrackPlayer)
// ============================================================================
if (DEMO_SONGS_CATALOG.length !== 6) {
    throw new Error(`Expected exactly 6 Demo v2 lessons, found ${DEMO_SONGS_CATALOG.length}`);
}
if (
    getDemoSongsForInstrument("piano").length !== 2 ||
    getDemoSongsForInstrument("ukulele").length !== 2 ||
    getDemoSongsForInstrument("guitar").length !== 2 ||
    getDemoSongsForInstrument("vocal").length !== 0
) {
    throw new Error("Unexpected per-instrument demo lesson counts (expected piano:2, ukulele:2, guitar:2, vocal:0)");
}
let totalDemoParts = 0;
let totalDemoNotes = 0;
let lyricalDemoCount = 0;
let instrumentalDemoCount = 0;
const expectedDemoIds = new Set([
    "demo_pno_amazing_grace",
    "demo_pno_canon_in_d",
    "demo_uku_la_bamba",
    "demo_uku_ode_to_joy",
    "demo_gtr_rising_sun",
    "demo_gtr_spanish_romance"
]);
for (const lesson of DEMO_SONGS_CATALOG) {
    if (!expectedDemoIds.has(lesson.id) || getDemoLessonById(lesson.id)?.id !== lesson.id) {
        throw new Error(`Unexpected or unindexed demo lesson ID: ${lesson.id}`);
    }
    if (lesson.isInstrumental === true) {
        instrumentalDemoCount += 1;
    } else {
        lyricalDemoCount += 1;
    }
    if (!Array.isArray(lesson.parts) || lesson.parts.length !== 3) {
        throw new Error(`Demo lesson ${lesson.id} must have exactly 3 parts (Solo/Chords/Combined)`);
    }
    for (let pi = 0; pi < lesson.parts.length; pi++) {
        const part = lesson.parts[pi];
        totalDemoParts += 1;
        if (!isDemoPartId(part.id) || getDemoPartById(part.id)?.part?.id !== part.id) {
            throw new Error(`Demo part lookup failed for ${part.id}`);
        }
        const nextEntry = getNextDemoPart(part.id);
        if (pi < 2 && nextEntry?.part?.id !== lesson.parts[pi + 1].id) {
            throw new Error(`getNextDemoPart mismatch on ${part.id}`);
        }
        if (pi === 2 && nextEntry !== null) {
            throw new Error(`Expected null next demo part after ${part.id}`);
        }
        const song = part.song;
        if (!song || !Array.isArray(song.notes) || song.notes.length === 0) {
            throw new Error(`Demo part ${part.id} missing notes`);
        }
        totalDemoNotes += song.notes.length;
        const cfg = song.backingConfig;
        if (!cfg || (cfg.mode !== "sf3_plus_vocal" && cfg.mode !== "two_stem_audio")) {
            throw new Error(`Demo part ${part.id} has invalid backingConfig: ${JSON.stringify(cfg)}`);
        }
        if (cfg.mode === "two_stem_audio" && (!cfg.bandStemUrl || cfg.audioOffsetSec !== 0)) {
            throw new Error(`Demo part ${part.id} must specify bandStemUrl with audioOffsetSec === 0: ${JSON.stringify(cfg)}`);
        }
        if (cfg.mode === "sf3_plus_vocal") {
            const evs = Array.isArray(cfg.bandEvents) ? cfg.bandEvents : [];
            const filtered = filterBandEvents(evs, cfg.excludeInstrument || lesson.instrument);
            if (evs.length === 0 || filtered.excludedCount !== 0 || filtered.included.length !== evs.length) {
                throw new Error(`Demo part ${part.id} has excluded-instrument bleed in bandEvents (${evs.length} -> included=${filtered.included.length}, excluded=${filtered.excludedCount})`);
            }
        }
        if (!Array.isArray(song.lyrics)) {
            throw new Error(`Demo part ${part.id} missing lyrics array`);
        }
        if (lesson.isInstrumental === true) {
            if (song.lyrics.length !== 0 || cfg.vocalStemUrl !== null) {
                throw new Error(`Instrumental demo ${part.id} must have empty lyrics and vocalStemUrl === null`);
            }
        } else {
            if (song.lyrics.length === 0 || !cfg.vocalStemUrl) {
                throw new Error(`Lyrical demo ${part.id} must have synced karaoke lyrics and vocalStemUrl`);
            }
        }
        if (lesson.instrument === "piano") {
            for (const n of song.notes) {
                if (n.pitch < 36 || n.pitch > 96) {
                    throw new Error(`Piano demo ${part.id} pitch out of 61-key range [36..96]: ${n.pitch}`);
                }
            }
        } else if (lesson.instrument === "ukulele") {
            const chk = verifyUkuleleSong(song);
            if (!chk.valid) {
                throw new Error(`Ukulele demo ${part.id} failed verifyUkuleleSong: ${JSON.stringify(chk.errors?.slice(0, 3))}`);
            }
        } else if (lesson.instrument === "guitar") {
            const chk = verifyGuitarSong(song);
            if (!chk.valid) {
                throw new Error(`Guitar demo ${part.id} failed verifyGuitarSong: ${JSON.stringify(chk.errors?.slice(0, 3))}`);
            }
        }
    }
}
if (lyricalDemoCount !== 3 || instrumentalDemoCount !== 3) {
    throw new Error(`Unexpected Demo v2 lyrical/instrumental split: lyrical=${lyricalDemoCount}, instrumental=${instrumentalDemoCount} (expected 3 + 3)`);
}
if (totalDemoParts !== 18 || totalDemoNotes !== 2078) {
    throw new Error(`Unexpected Demo v2 totals: parts=${totalDemoParts} (expected 18), notes=${totalDemoNotes} (expected 2078)`);
}
if (
    typeof SampledBandEngine !== "function" ||
    typeof StemTrackPlayer !== "function" ||
    typeof AcousticGuideSampler !== "function" ||
    typeof getSharedAcousticGuideSampler !== "function" ||
    typeof createStudioRoomImpulseResponse !== "function" ||
    GUIDE_INSTRUMENT_PRESETS?.piano?.program !== 0 ||
    GUIDE_INSTRUMENT_PRESETS?.ukulele?.program !== 24 ||
    GUIDE_INSTRUMENT_PRESETS?.guitar?.program !== 25
) {
    throw new Error("Missing SampledBandEngine, StemTrackPlayer, or AcousticGuideSampler exports/presets");
}
print(`PASS Demo v2 Famous Beginner Demos: ${DEMO_SONGS_CATALOG.length} lessons (${lyricalDemoCount} Lyrical + ${instrumentalDemoCount} Instrumental), ${totalDemoParts} parts, ${totalDemoNotes} notes (0% bleed, 0 ms sync, Vocal isolated, SF3 + Stem + AcousticGuideSampler verified).`);

// === Single-Lane Hand Gating, TempoAssistMonitor & Live Fretboard Highlight Suppression Suite ===
{
    // (a) NoteEvaluator.getSongAvailableHands & GameEngine single-lane hand gating
    const pnoRhsOnly = {
        id: "test_pno_rh",
        title: "Piano RH Only",
        bpm: 100,
        notes: [
            { pitch: 60, time: 0.5, duration: 0.5, hand: "right" },
            { pitch: 64, time: 1.0, duration: 0.5, hand: "right" }
        ]
    };
    const ukuChordsOnly = {
        id: "test_uku_chords",
        title: "Ukulele Chords Only",
        bpm: 96,
        notes: [
            { pitch: 60, time: 0.5, duration: 0.5, hand: "left", lane: "chords", string: 2, fret: 0, playStyle: "strum", chordSymbol: "C", chordGroupId: "cg_1" },
            { pitch: 64, time: 0.5, duration: 0.5, hand: "left", lane: "chords", string: 1, fret: 0, playStyle: "strum", chordSymbol: "C", chordGroupId: "cg_1" }
        ]
    };
    const gtrCombined = {
        id: "test_gtr_combined",
        title: "Guitar Combined",
        bpm: 92,
        notes: [
            { pitch: 40, time: 0.5, duration: 0.5, hand: "left", lane: "chords", string: 5, fret: 0, playStyle: "strum", chordSymbol: "Em", chordGroupId: "g_1" },
            { pitch: 64, time: 1.5, duration: 0.5, hand: "right", lane: "melody", string: 0, fret: 0, playStyle: "melody" }
        ]
    };
    const vocSong = {
        id: "test_voc_song",
        title: "Vocal Bandish",
        bpm: 80,
        notes: [
            { pitch: 61, time: 0.5, duration: 1.0, hand: "right" }
        ]
    };

    const availPno = NoteEvaluator.getSongAvailableHands(pnoRhsOnly, "piano");
    const availUku = NoteEvaluator.getSongAvailableHands(ukuChordsOnly, "ukulele");
    const availGtr = NoteEvaluator.getSongAvailableHands(gtrCombined, "guitar");
    const availVoc = NoteEvaluator.getSongAvailableHands(vocSong, "vocal");
    if (
        availPno.left !== false || availPno.right !== true || availPno.hasBoth !== false || availPno.canToggle !== false ||
        availUku.left !== true || availUku.right !== false || availUku.hasBoth !== false || availUku.canToggle !== false ||
        availGtr.left !== true || availGtr.right !== true || availGtr.hasBoth !== true || availGtr.canToggle !== true ||
        availVoc.left !== true || availVoc.right !== true || availVoc.hasBoth !== true || availVoc.canToggle !== true
    ) {
        throw new Error(`NoteEvaluator.getSongAvailableHands contract mismatch: ${JSON.stringify({ availPno, availUku, availGtr, availVoc })}`);
    }

    const mockKeyboard = {
        activeKeys: new Map(),
        targetCalls: [],
        clearCount: 0,
        setTargetNotes(notes) { this.targetCalls.push(Array.isArray(notes) ? notes.slice() : []); },
        clearTargetHighlights() { this.clearCount += 1; },
        clearAll() { this.clearCount += 1; },
        setActiveKey() {},
        setHitFeedback() {}
    };
    const mockRenderer = {
        lastAvailableHands: null,
        setAvailableHands(a) { this.lastAvailableHands = { ...a }; },
        setActiveHands() {},
        render() {}
    };
    const mockSynth = {
        playNote() {},
        playChord() {},
        stopAll() {},
        releaseAll() {},
        ensureAudioContext() { return null; }
    };
    const ge = new GameEngine(mockRenderer, mockKeyboard, mockSynth);

    // Piano RH-only: forces right=true/left=false, refuses toggling absent left or muting sole right
    ge.setInstrumentContext({ instrument: "piano", renderer: mockRenderer, keyboard: mockKeyboard, synth: mockSynth });
    ge.loadSong(pnoRhsOnly);
    if (ge.activeHands.left !== false || ge.activeHands.right !== true) {
        throw new Error(`Expected Piano RH-only to force {left:false,right:true}, got ${JSON.stringify(ge.activeHands)}`);
    }
    ge.toggleHand("left");
    ge.toggleHand("right");
    ge.setHandEnabled("right", false);
    if (ge.activeHands.left !== false || ge.activeHands.right !== true) {
        throw new Error(`Single-lane Piano toggle must refuse absent/sole-lane mutations: ${JSON.stringify(ge.activeHands)}`);
    }

    // Ukulele Chords-only: forces left=true/right=false, refuses toggling absent right or muting sole left
    ge.setInstrumentContext({ instrument: "ukulele", renderer: mockRenderer, keyboard: mockKeyboard, synth: mockSynth });
    ge.loadSong(ukuChordsOnly);
    if (ge.activeHands.left !== true || ge.activeHands.right !== false) {
        throw new Error(`Expected Ukulele Chords-only to force {left:true,right:false}, got ${JSON.stringify(ge.activeHands)}`);
    }
    ge.toggleHand("right");
    ge.setHandEnabled("left", false);
    if (ge.activeHands.left !== true || ge.activeHands.right !== false) {
        throw new Error(`Single-lane Ukulele toggle must refuse absent/sole-lane mutations: ${JSON.stringify(ge.activeHands)}`);
    }

    // Guitar Combined (2-lane): restores both ON after forced single-lane, allows toggling either, refuses both-OFF
    ge.setInstrumentContext({ instrument: "guitar", renderer: mockRenderer, keyboard: mockKeyboard, synth: mockSynth });
    ge.loadSong(gtrCombined);
    if (ge.activeHands.left !== true || ge.activeHands.right !== true) {
        throw new Error(`Expected 2-lane Guitar song to restore both hands ON, got ${JSON.stringify(ge.activeHands)}`);
    }
    ge.setHandEnabled("right", false);
    if (ge.activeHands.left !== true || ge.activeHands.right !== false) {
        throw new Error(`Expected 2-lane Guitar to allow disabling right lane, got ${JSON.stringify(ge.activeHands)}`);
    }
    ge.setHandEnabled("left", false);
    if (ge.activeHands.left !== true || ge.activeHands.right !== false) {
        throw new Error(`Expected 2-lane Guitar to refuse turning BOTH lanes OFF, got ${JSON.stringify(ge.activeHands)}`);
    }

    // Vocal Tanpura/Tabla: stays freely toggleable (including both OFF) even though vocal notes are R-only
    ge.setInstrumentContext({ instrument: "vocal", renderer: mockRenderer, keyboard: mockKeyboard, synth: mockSynth });
    ge.loadSong(vocSong);
    ge.setHandEnabled("left", false);
    ge.setHandEnabled("right", false);
    if (ge.activeHands.left !== false || ge.activeHands.right !== false) {
        throw new Error(`Vocal Tanpura/Tabla toggles must stay freely toggleable, got ${JSON.stringify(ge.activeHands)}`);
    }

    // (b) GameEngine.setLiveKeyboardHighlightsEnabled(false) suppresses live playback highlights while preserving previewChordOnFretboard
    ge.setInstrumentContext({ instrument: "guitar", renderer: mockRenderer, keyboard: mockKeyboard, synth: mockSynth });
    ge.loadSong(gtrCombined);
    mockKeyboard.targetCalls.length = 0;
    const clearsBefore = mockKeyboard.clearCount;
    ge.setLiveKeyboardHighlightsEnabled(false);
    if (ge.liveKeyboardHighlightsEnabled !== false || mockKeyboard.clearCount <= clearsBefore) {
        throw new Error("setLiveKeyboardHighlightsEnabled(false) must disable live highlights and clear fretboard");
    }
    mockKeyboard.targetCalls.length = 0;
    ge.updateKeyboardTargetHighlights();
    if (mockKeyboard.targetCalls.length !== 0) {
        throw new Error(`Live playback highlight updates must be suppressed when disabled, got ${mockKeyboard.targetCalls.length} calls`);
    }
    const previewOk = ge.previewChordOnFretboard(gtrCombined.notes.slice(0, 1));
    if (!previewOk || mockKeyboard.targetCalls.length !== 1 || mockKeyboard.targetCalls[0].length !== 1) {
        throw new Error(`previewChordOnFretboard must still highlight target notes while live highlights are disabled`);
    }
    ge.setLiveKeyboardHighlightsEnabled(true);

    // (c) TempoAssistMonitor: passive guard, chord/strum dedup, >50% majority trigger, -25% + floor guard, keep cooldown & per-song suppression
    const memMap = new Map();
    const mockStorage = {
        getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
        setItem: (k, v) => { memMap.set(k, String(v)); }
    };
    const alerts = [];
    const mon = new TempoAssistMonitor({
        storage: mockStorage,
        onAlert: (p) => alerts.push(p)
    });

    // Wait mode is ignored
    const waitRes = mon.recordMiss({ mode: "wait", songTime: 0.5, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 1000 });
    if (!waitRes.ignored || waitRes.reason !== "non_flow_mode") {
        throw new Error(`TempoAssistMonitor must ignore Wait mode: ${JSON.stringify(waitRes)}`);
    }

    // Passive listening guard: misses without prior user attempt never accumulate or trigger
    for (let i = 0; i < 8; i++) {
        const passiveRes = mon.recordMiss({ mode: "flow", songTime: 1.0 + i, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 2000 + i * 500 });
        if (!passiveRes.ignored || passiveRes.reason !== "passive_listening") {
            throw new Error(`Passive-listening guard failed on miss ${i}: ${JSON.stringify(passiveRes)}`);
        }
    }
    if (mon.getState(6000).eventCount !== 0 || alerts.length !== 0) {
        throw new Error("Passive listening must not accumulate events or emit alerts");
    }

    // Active attempt + 6-string strum deduplication (6 misses sharing chordGroupId count as ONE event)
    mon.recordUserAttempt();
    for (let s = 0; s < 6; s++) {
        mon.recordMiss({ mode: "flow", songTime: 10.0 + s * 0.008, chordGroupId: "strum_bar_1", baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 10000 });
    }
    if (mon.getState(10000).eventCount !== 1) {
        throw new Error(`6-string strum must deduplicate to 1 event, got ${mon.getState(10000).eventCount}`);
    }

    // Build 6 evaluated events: 2 hits + 4 misses (> 50% wrong) -> triggers −25% (100 -> 75 BPM)
    mon.recordHit({ mode: "flow", songTime: 11.0, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 11000 });
    mon.recordHit({ mode: "flow", songTime: 12.0, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 12000 });
    mon.recordMiss({ mode: "flow", songTime: 13.0, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 13000 });
    mon.recordMiss({ mode: "flow", songTime: 14.0, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 14000 });
    const trigRes = mon.recordMiss({ mode: "flow", songTime: 15.0, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 15000 });
    if (
        !trigRes.triggered ||
        trigRes.payload.currentBpm !== 100 ||
        trigRes.payload.nextBpm !== 75 ||
        Math.abs(trigRes.payload.nextMultiplier - 0.75) > 0.001 ||
        trigRes.payload.wrongCount !== 4 ||
        trigRes.payload.totalCount !== 6 ||
        alerts.length !== 1
    ) {
        throw new Error(`TempoAssistMonitor majority-wrong −25% trigger mismatch: ${JSON.stringify(trigRes)}`);
    }

    // Floor guard: baseBpm=40, tempoMultiplier=0.63 (minMult=25/40=0.625, within floorMargin 0.02) must NOT slow down
    const floorTarget = TempoAssistMonitor.computeSlowDownTarget(40, 0.63);
    if (floorTarget.canSlowDown !== false) {
        throw new Error(`TempoAssistMonitor floor guard failed: ${JSON.stringify(floorTarget)}`);
    }

    // keepTempo cooldown blocks immediate re-trigger
    mon.keepTempo(15500);
    if (!mon.isInCooldown(20000)) {
        throw new Error("keepTempo() must enter cooldown");
    }
    for (let i = 0; i < 6; i++) {
        const cdRes = mon.recordMiss({ mode: "flow", songTime: 20.0 + i, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 20000 + i * 500 });
        if (cdRes.triggered) {
            throw new Error("TempoAssistMonitor must NOT trigger while in keepTempo cooldown");
        }
    }

    // suppressForSong persists to localStorage and blocks future alerts for that song only
    mon.suppressForSong("song_a");
    if (!mon.isSongSuppressed("song_a") || !memMap.has(TEMPO_ASSIST_STORAGE_KEY)) {
        throw new Error("suppressForSong must persist songKey to storage");
    }
    const monReloaded = new TempoAssistMonitor({ storage: mockStorage });
    if (!monReloaded.isSongSuppressed("song_a") || monReloaded.isSongSuppressed("song_b")) {
        throw new Error("Reloaded TempoAssistMonitor failed to restore per-song suppression");
    }
    monReloaded.recordUserAttempt();
    for (let i = 0; i < 7; i++) {
        const supRes = monReloaded.recordMiss({ mode: "flow", songTime: 1.0 + i, baseBpm: 100, tempoMultiplier: 1.0, songKey: "song_a", nowMs: 1000 + i * 500 });
        if (supRes.triggered) {
            throw new Error("Suppressed song must never trigger TempoAssistMonitor");
        }
    }
    print("PASS Single-Lane Hand Gating, TempoAssistMonitor (−25% majority-wrong, passive guard, strum dedup, floor/cooldown/suppression) & Live Fretboard Highlight Suppression.");
}
EOF
run_js_module "$TMP_DIR/regression_suite.mjs"

echo "=== [4/6] Checking Local HTTP Server & Concurrent ES-Module Fetch (if running on :8080) ==="
python3 - << 'PYEOF'
from concurrent.futures import ThreadPoolExecutor
import http.client

routes = [
    "/",
    "/style.css",
    "/api/dataset/summary",
    "/api/dataset/ukulele/summary",
    "/api/dataset/guitar/summary",
    "/api/dataset/vocal/summary",
    "/api/sessions/recordings",
    "/api/songs",
    "/api/backing/packs",
    "/api/feedback",
    "/api/feedback/export",
    "/assets/soundfonts/manifest.json",
    "/audio_backing/l1_l2/ode_to_joy_band.m4a",
    "/audio_backing/l1_l2/frere_jacques_vocal.m4a",
    "/audio_backing/l1_l2/auld_lang_syne_band.m4a",
    "/audio_backing/l1_l2/rain_rain_go_away_uku_band.m4a",
    "/audio_backing/l1_l2/rain_rain_go_away_vocal.m4a",
    "/audio_backing/l3_l4/canon_in_c_band.m4a",
    "/audio_backing/l3_l4/sloop_john_b_uku_band.m4a",
    "/audio_backing/l3_l4/tom_dooley_gtr_band.m4a",
    "/audio_backing/l3_l4/scarborough_fair_am_vocal.m4a",
    "/js/app.js",
    "/js/audio/acoustic_guide_sampler.js",
    "/js/audio/sampled_band_engine.js",
    "/js/audio/stem_track_player.js",
    "/js/audio/timing_drift_monitor.js",
    "/js/audio/session_recorder.js",
    "/js/audio/latency_calibrator.js",
    "/js/audio/latency_modal.js",
    "/js/curriculum/index.js",
    "/js/curriculum/chord_theory.js",
    "/js/curriculum/levels_1_to_4.js",
    "/js/curriculum/levels_5_to_9.js",
    "/js/curriculum/real_songs_l1_l2.js",
    "/js/curriculum/real_songs_l3.js",
    "/js/curriculum/demo_songs.js",
    "/js/gamification/feedback.js",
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
    "/js/audio/guitar_synth.js",
    "/js/audio/guitar_detector.js",
    "/js/audio/guitar_profile.js",
    "/js/guitar/chords.js",
    "/js/guitar/arranger.js",
    "/js/guitar/curriculum.js",
    "/js/guitar/renderer.js",
    "/js/guitar/fretboard.js",
    "/js/guitar/tuner_dsp.js",
    "/js/guitar/tuner.js",
    "/js/trainer/guitar_curriculum.js",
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
    "/js/engine/tempo_assist_monitor.js",
    "/js/gamification/progress.js",
]

def fetch_route(route):
    conn = http.client.HTTPConnection("127.0.0.1", 8080, timeout=3.0)
    try:
        conn.request("GET", route)
        r = conn.getresponse()
        body = r.read()
        if r.status != 200 or len(body) == 0:
            raise RuntimeError(f"Unexpected HTTP {r.status} (len={len(body)}) on http://127.0.0.1:8080{route}")
    finally:
        conn.close()
    return route

# Probe root first to see if server is running
try:
    fetch_route("/")
except (ConnectionRefusedError, OSError) as e:
    print(f"Note: server.py is not currently running on :8080 ({e}). Start with: python3 server.py 8080")
else:
    with ThreadPoolExecutor(max_workers=12) as pool:
        list(pool.map(fetch_route, routes))
    print(f"HTTP 200 OK across all {len(routes)} concurrent endpoints on http://127.0.0.1:8080")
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
    kt_main_dir / "AudioRouteMonitor.kt",
    kt_test_dir / "LocalAppServerTest.kt",
    kt_test_dir / "LocalAppServerRangeAndMediaTest.kt",
    kt_test_dir / "FeedbackApiAndStoreTest.kt",
    kt_test_dir / "AcousticCalibratorTest.kt",
    kt_test_dir / "MidiFileParserTest.kt",
    kt_test_dir / "AudioRouteMonitorTest.kt",
    kt_test_dir / "AndroidJsBridgeTest.kt",
    kt_test_dir / "AndroidMidiBridgeTest.kt",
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
py_gtr_cal = (app_dir / "scripts" / "calibrate_guitar.py").read_text(encoding="utf-8")
py_voc_cal = (app_dir / "scripts" / "calibrate_vocal.py").read_text(encoding="utf-8")
local_srv_test_kt = (kt_test_dir / "LocalAppServerTest.kt").read_text(encoding="utf-8")
local_srv_media_test_kt = (kt_test_dir / "LocalAppServerRangeAndMediaTest.kt").read_text(encoding="utf-8")
feedback_test_kt = (kt_test_dir / "FeedbackApiAndStoreTest.kt").read_text(encoding="utf-8")
gitignore_text = (app_dir / ".gitignore").read_text(encoding="utf-8")
app_data_store_kt = (kt_main_dir / "AppDataStore.kt").read_text(encoding="utf-8")
cal_test_kt = (kt_test_dir / "AcousticCalibratorTest.kt").read_text(encoding="utf-8")
css_text = (app_dir / "style.css").read_text(encoding="utf-8")
kb_js = (app_dir / "js" / "engine" / "keyboard.js").read_text(encoding="utf-8")
fret_js = (app_dir / "js" / "ukulele" / "fretboard.js").read_text(encoding="utf-8")
gtr_fret_js = (app_dir / "js" / "guitar" / "fretboard.js").read_text(encoding="utf-8")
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

if len(srv_get_apis) != 18:
    errors.append(f"Expected exactly 18 GET /api routes in server.py (Piano+Ukulele+Guitar+Vocal+Sessions+Songs+BackingPacks+Feedback), found {len(srv_get_apis)}: {sorted(srv_get_apis)}")
if len(srv_post_apis) != 17:
    errors.append(f"Expected exactly 17 POST /api routes in server.py (Piano+Ukulele+Guitar+Vocal+Sessions+Songs+MIDI+Feedback), found {len(srv_post_apis)}: {sorted(srv_post_apis)}")
for req_get_api in ("/api/backing/packs", "/api/feedback", "/api/feedback/export"):
    if req_get_api not in srv_get_apis or req_get_api not in kt_get_apis:
        errors.append(f"Missing required GET {req_get_api} route in server.py or LocalAppServer.kt")
if "/api/feedback" not in srv_post_apis or "/api/feedback" not in kt_post_apis:
    errors.append("Missing required POST /api/feedback route in server.py or LocalAppServer.kt")
if srv_get_apis - kt_get_apis:
    errors.append(f"GET /api routes in server.py missing in LocalAppServer.kt: {sorted(srv_get_apis - kt_get_apis)}")
if kt_get_apis - srv_get_apis:
    errors.append(f"GET /api routes in LocalAppServer.kt missing in server.py: {sorted(kt_get_apis - srv_get_apis)}")
if srv_post_apis - kt_post_apis:
    errors.append(f"POST /api routes in server.py missing in LocalAppServer.kt: {sorted(srv_post_apis - kt_post_apis)}")
if kt_post_apis - srv_post_apis:
    errors.append(f"POST /api routes in LocalAppServer.kt missing in server.py: {sorted(kt_post_apis - srv_post_apis)}")

for media_route in ("/audio_dataset/samples/", "/audio_dataset/ukulele/samples/", "/audio_dataset/guitar/samples/", "/audio_dataset/vocal/samples/", "/session_recordings/", "/audio_packs/"):
    if media_route not in kt_get_block:
        errors.append(f"Missing Range-capable media route '{media_route}' in LocalAppServer.kt")
if kt_get_block.find("/audio_dataset/guitar/samples/") > kt_get_block.find("/audio_dataset/samples/"):
    errors.append("LocalAppServer.kt must match /audio_dataset/guitar/samples/ BEFORE /audio_dataset/samples/")
if kt_get_block.find("/audio_dataset/vocal/samples/") > kt_get_block.find("/audio_dataset/samples/"):
    errors.append("LocalAppServer.kt must match /audio_dataset/vocal/samples/ BEFORE /audio_dataset/samples/")
for ds_tok in ("backing_cache", "listBackingPacks", "l3_l4", "total_l3_l4"):
    if ds_tok not in app_data_store_kt:
        errors.append(f"Missing isolated backing cache / L3-L4 parity token '{ds_tok}' in AppDataStore.kt")
if "total_l3_l4" not in server_py:
    errors.append("Missing total_l3_l4 backing pack inventory key in server.py")

# 3. syncWebAssets packaging, noCompress & MIME coverage parity
for required_asset in (
    'include("index.html")',
    'include("style.css")',
    'into("js")',
    'into("assets")',
    'into("audio_backing")',
    'exclude("demos/**")',
    'into("songs_data")',
    'into("samples")',
    'noCompress',
    'dependsOn(syncWebAssets)',
):
    if required_asset not in gradle_kts:
        errors.append(f"Missing '{required_asset}' in android/app/build.gradle.kts syncWebAssets/noCompress")
for nc_ext in ('"m4a"', '"opus"', '"webm"', '"sf3"', '"wasm"'):
    if nc_ext not in gradle_kts:
        errors.append(f"Missing {nc_ext} in android/app/build.gradle.kts androidResources.noCompress")
for gi_entry in ("audio_packs/", "learning_feedback/feedback_log.json", "learning_feedback/*.tmp"):
    if gi_entry not in gitignore_text:
        errors.append(f"Missing required exclusion '{gi_entry}' in .gitignore")
if 'exclude("**/*.tmp")' not in gradle_kts:
    errors.append('Missing exclude("**/*.tmp") in android/app/build.gradle.kts syncWebAssets')
sync_block = gradle_kts.split("val syncWebAssets")[1].split("android {")[0] if "val syncWebAssets" in gradle_kts else ""
if 'into("audio_packs")' in sync_block or 'into("learning_feedback")' in sync_block or 'into("audio_dataset")' in sync_block or 'into("feedback_data")' in sync_block:
    errors.append("syncWebAssets in android/app/build.gradle.kts must NEVER bundle audio_packs/, learning_feedback/, unused audio_dataset/, or feedback_data/ into APK")
for srv_fb_tok in ("_sanitize_feedback_round", "_sanitize_feedback_cleared_at", "clearedAt"):
    if srv_fb_tok not in server_py:
        errors.append(f"Missing feedback round/clearedAt parity token '{srv_fb_tok}' in server.py")
for kt_fb_tok in ("FeedbackLogState", "readFeedbackLogState", "clearedAt"):
    if kt_fb_tok not in app_data_store_kt:
        errors.append(f"Missing feedback round/clearedAt parity token '{kt_fb_tok}' in AppDataStore.kt")

kt_mimes = set(re.findall(r'endsWith\("(\.[a-z0-9]+)"\)', local_srv_kt))
for req_mime_ext in (".m4a", ".opus", ".webm", ".sf3", ".wasm", ".mjs"):
    if req_mime_ext not in kt_mimes:
        errors.append(f"Missing required Plan D MIME extension '{req_mime_ext}' in LocalAppServer.kt guessMimeType")
    if f'"{req_mime_ext}"' not in server_py and f"'{req_mime_ext}'" not in server_py:
        errors.append(f"Missing required Plan D MIME extension '{req_mime_ext}' in server.py")
asset_exts = set()
for asset_dir_name in ("js", "assets", "audio_backing", "songs_data", "samples"):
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
if '"guitar"' not in js_bridge_kt:
    errors.append("AndroidJsBridge.kt downloadDatasetZip missing 'guitar' instrument routing")
if '"vocal"' not in js_bridge_kt:
    errors.append("AndroidJsBridge.kt downloadDatasetZip missing 'vocal' instrument routing")
for audio_bridge_fn in ("getAudioRoutingInfo", "ensureA2dpMediaMode"):
    if audio_bridge_fn not in kt_bridge_methods:
        errors.append(f"AndroidJsBridge.kt missing required @JavascriptInterface method '{audio_bridge_fn}'")
if "AudioRouteMonitor" not in main_act_kt:
    errors.append("MainActivity.kt must instantiate and manage AudioRouteMonitor")
if "__learnMusicOnAudioRouteChange" not in main_act_kt:
    errors.append("MainActivity.kt must dispatch route changes via window.__learnMusicOnAudioRouteChange")
for main_zip_tok in ("/api/dataset/guitar/zip", "guitar_acoustic_dataset.zip", "/api/dataset/vocal/zip", "vocal_acoustic_dataset.zip"):
    if main_zip_tok not in main_act_kt:
        errors.append(f"MainActivity.kt missing ZIP handling token '{main_zip_tok}'")
dl_block = main_act_kt.split("setDownloadListener")[1] if "setDownloadListener" in main_act_kt else main_act_kt
if dl_block.find("/api/dataset/guitar/zip") > dl_block.find("/api/dataset/zip"):
    errors.append("MainActivity.kt DownloadListener must match /api/dataset/guitar/zip BEFORE /api/dataset/zip")
if dl_block.find("/api/dataset/vocal/zip") > dl_block.find("/api/dataset/zip"):
    errors.append("MainActivity.kt DownloadListener must match /api/dataset/vocal/zip BEFORE /api/dataset/zip")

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
    ("Guitar calibrateGuitar", py_gtr_cal, "calibrateGuitar"),
    ("Guitar strumWindowMs 145", py_gtr_cal, "145"),
    ("Guitar pluckFlatnessGate 0.46", py_gtr_cal, "0.46"),
    ("Guitar lowBandRatioGate 0.08", py_gtr_cal, "0.08"),
    ("Guitar squeakLowBandRatioMin", py_gtr_cal, "squeakLowBandRatioMin"),
    ("Guitar windowEdgeRatioGate 0.70", py_gtr_cal, "0.70"),
    ("Guitar hpfHzStandard 58.0", py_gtr_cal, "58.0"),
    ("Guitar hpfHzDropD 48.0", py_gtr_cal, "48.0"),
    ("Guitar maxFreqHz 10500", py_gtr_cal, "10500"),
    ("Guitar stringProfiles", py_gtr_cal, "stringProfiles"),
    ("Guitar step 1 silence", py_gtr_cal, "gtr_step_01_silence"),
    ("Guitar step 19 dyn soft", py_gtr_cal, "gtr_step_19_dyn_soft"),
    ("Guitar step 20 dyn hard", py_gtr_cal, "gtr_step_20_dyn_hard"),
    ("Guitar step 21 chuck/squeak", py_gtr_cal, "gtr_step_21_noise_mute_slide"),
    ("Guitar step 32 E2-f5 A2", py_gtr_cal, "gtr_step_32_e2_fret5_a2"),
    ("Guitar step 33 A2-f5 D3", py_gtr_cal, "gtr_step_33_a2_fret5_d3"),
    ("Guitar step 34 D3-f5 G3", py_gtr_cal, "gtr_step_34_d3_fret5_g3"),
    ("Guitar step 35 G3-f4 B3", py_gtr_cal, "gtr_step_35_g3_fret4_b3"),
    ("Guitar step 36 B3-f5 E4", py_gtr_cal, "gtr_step_36_b3_fret5_e4"),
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

# 6. Multi-touch on all 4 docks, mobile/safe-area responsive parity & Android Guitar/Vocal unit tests
if 'addEventListener("pointerdown"' not in kb_js:
    errors.append("Missing multi-touch pointerdown handler in js/engine/keyboard.js")
if 'addEventListener("pointerdown"' not in fret_js:
    errors.append("Missing multi-touch pointerdown handler in js/ukulele/fretboard.js")
if 'addEventListener("pointerdown"' not in gtr_fret_js:
    errors.append("Missing multi-touch pointerdown handler in js/guitar/fretboard.js")
if 'addEventListener("pointerdown"' not in swara_board_js:
    errors.append("Missing multi-touch pointerdown handler in js/vocal/swara_board.js")
latency_modal_js = (app_dir / "js" / "audio" / "latency_modal.js").read_text(encoding="utf-8")
if 'addEventListener("pointerdown"' not in latency_modal_js:
    errors.append("Missing multi-touch pointerdown handler for tap pad in js/audio/latency_modal.js")
index_html_src = (app_dir / "index.html").read_text(encoding="utf-8")
if 'id="btnOpenAudioSync"' not in index_html_src or 'id="audioSyncModal"' not in index_html_src:
    errors.append("Missing #btnOpenAudioSync or #audioSyncModal in index.html")
header_slice = index_html_src.split("<header")[1].split("</header>")[0] if "<header" in index_html_src else ""
if 'id="btnOpenAudioSync"' in header_slice or 'id="audioSyncModal"' in header_slice:
    errors.append("#btnOpenAudioSync and #audioSyncModal must sit outside global .app-header")
app_js_src = (app_dir / "js" / "app.js").read_text(encoding="utf-8")
if "bindChordHelpEvents" not in app_js_src or 'addEventListener("pointermove"' not in app_js_src:
    errors.append("Missing PointerEvent chord-help popover wiring in js/app.js")
if "    handleNativeBack() {" not in app_js_src or "closeChordHelpPopover" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss #chordHelpPopover")
if "    handleNativeBack() {" not in app_js_src or "closeChordUnlockModal" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss #chordUnlockModal")
if "    handleNativeBack() {" not in app_js_src or "closeFingerLegendPopover" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss #fingerLegendPopover")
if "    handleNativeBack() {" not in app_js_src or "closeSessionFeedbackModal" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss #sessionFeedbackModal")
if "    handleNativeBack() {" not in app_js_src or "dismissTimingDriftToast" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss #timingDriftToast")
if "    handleNativeBack() {" not in app_js_src or "dismissTempoAssistToast" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss #tempoAssistToast")
if "    handleNativeBack() {" not in app_js_src or "closeStudioSettingsModal" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss #studioSettingsModal")
if "    handleNativeBack() {" not in app_js_src or "closeFretboardLab" not in app_js_src.split("    handleNativeBack() {")[1][:2600]:
    errors.append("Android handleNativeBack() in js/app.js must dismiss Interactive Fretboard Lab")
if "/js/engine/tempo_assist_monitor.js" not in local_srv_test_kt or "/js/audio/timing_drift_monitor.js" not in local_srv_test_kt:
    errors.append("LocalAppServerTest.kt must test serving /js/engine/tempo_assist_monitor.js and /js/audio/timing_drift_monitor.js")
if 'id="chordUnlockModal"' not in index_html_src or 'id="chordUnlockModal"' in header_slice:
    errors.append("#chordUnlockModal must exist in index.html outside global .app-header")
if "bindChordUnlockEvents" not in app_js_src or "closeChordUnlockModal" not in app_js_src:
    errors.append("Missing #chordUnlockModal event/dismissal wiring in js/app.js")
strings_xml = (android_dir / "app" / "src" / "main" / "res" / "values" / "strings.xml").read_text(encoding="utf-8")
if ">Music Learner<" not in strings_xml:
    errors.append("android/app/src/main/res/values/strings.xml must define app_name as 'Music Learner'")
for stub_mod in ("js/curriculum/levels_1_to_4.js", "js/curriculum/levels_5_to_9.js"):
    p_stub = app_dir / stub_mod
    if not p_stub.exists() or p_stub.stat().st_size == 0:
        errors.append(f"Missing required compatibility stub '{stub_mod}' expected by LocalAppServerTest.kt")
forbidden_android_brand = "yousi" + "cian"
for ap in sorted(android_dir.rglob("*")):
    rel_a = ap.relative_to(android_dir)
    if any(part in {"build", ".gradle", ".DS_Store"} for part in rel_a.parts):
        continue
    if forbidden_android_brand in ap.name.lower():
        errors.append(f"Forbidden legacy brand in Android filename: {rel_a}")
    if ap.is_file() and ap.suffix.lower() in {".kt", ".kts", ".xml", ".properties", ".gradle", ".md", ".txt"}:
        if forbidden_android_brand in ap.read_text(encoding="utf-8", errors="ignore").lower():
            errors.append(f"Forbidden legacy brand in Android file: {rel_a}")
if 'id="fingerLegendPopover"' not in index_html_src or 'id="fingerLegendPopover"' in header_slice:
    errors.append("#fingerLegendPopover must exist in index.html outside global .app-header")
if "bindFingerLegendEvents" not in app_js_src or "closeFingerLegendPopover" not in app_js_src:
    errors.append("Missing #fingerLegendPopover event/dismissal wiring in js/app.js")
for css_rule in ("env(safe-area-inset-", "touch-action:", "@media (max-width: 900px)", "@media (max-height: 520px) and (orientation: landscape)"):
    if css_rule not in css_text:
        errors.append(f"Missing Android/mobile responsive CSS rule '{css_rule}' in style.css")
if "enforcesGuitarDatasetAndSessionRecordingLifecycleAndIsolation" not in local_srv_test_kt:
    errors.append("Missing Guitar dataset/session isolation unit test in LocalAppServerTest.kt")
if "enforcesVocalDatasetAndSessionRecordingLifecycleAndIsolation" not in local_srv_test_kt:
    errors.append("Missing Vocal dataset/session isolation unit test in LocalAppServerTest.kt")
for media_test_fn in (
    "guessesAllCompressedAudioSoundfontAndWasmMimeTypes",
    "streamsRange206AndRejectsInvalidRange416AcrossStaticAndCachedAssets",
    "servesBackingPacksInventoryParityAndIsolatesFromDatasetResets",
    "rejectsPathTraversalAcrossStaticAndBackingPackRoutes",
):
    if media_test_fn not in local_srv_media_test_kt:
        errors.append(f"Missing Range/Media unit test '{media_test_fn}' in LocalAppServerRangeAndMediaTest.kt")
for fb_test_fn in (
    "createsUpsertsAndValidatesSessionFeedback",
    "filtersFeedbackComputesSummaryMathAndExportsJson",
    "preservesFeedbackRoundAndClearedAtAcrossQueriesAndSaves",
    "persistsAtomicallyAndStaysIsolatedFromAllFourAcousticDatasets",
    "inventoriesL1L2BackingTracksAndStreamsRange206",
):
    if fb_test_fn not in feedback_test_kt:
        errors.append(f"Missing Feedback/L1-L2 unit test '{fb_test_fn}' in FeedbackApiAndStoreTest.kt")
for cal_test_fn in (
    "calibratesSteelStringGuitarFromRecordedWavs",
    "guitarCalibrationFailsCleanlyWithZeroWavs",
    "calibratesMaleAndFemaleVocalProfilesFromSyntheticWavs",
    "vocalCalibrationFailsCleanlyWithZeroWavs",
):
    if cal_test_fn not in cal_test_kt:
        errors.append(f"Missing calibration unit test '{cal_test_fn}' in AcousticCalibratorTest.kt")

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

if [[ -z "${JAVA_HOME:-}" ]] && [[ -d "$HOME/Library/Java/JavaVirtualMachines/temurin-17.jdk/Contents/Home" ]]; then
    export JAVA_HOME="$HOME/Library/Java/JavaVirtualMachines/temurin-17.jdk/Contents/Home"
    export PATH="$JAVA_HOME/bin:$PATH"
fi
if [[ -z "${ANDROID_HOME:-}" ]] && [[ -d "$HOME/Library/Android/sdk" ]]; then
    export ANDROID_HOME="$HOME/Library/Android/sdk"
fi
if java -version >/dev/null 2>&1 && [[ -x "$APP_DIR/android/gradlew" ]] && ([[ -n "${ANDROID_HOME:-}" ]] || [[ -n "${ANDROID_SDK_ROOT:-}" ]] || [[ -f "$APP_DIR/android/local.properties" ]] || [[ -d "$HOME/Library/Android/sdk" ]] || [[ -d "$HOME/Android/Sdk" ]] || [[ -d "/opt/android-sdk" ]]); then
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
    *(app_dir / "docs").rglob("*.md"),
    *app_dir.glob("js/**/*.js"),
    *app_dir.glob("scripts/*.py"),
    *app_dir.glob("tools/*.py"),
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
skill_docs = sorted(active_skill_dir.rglob("*.md"))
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
        f"Update SKILL.md and/or nested references/**/*.md to reflect your changes."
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
