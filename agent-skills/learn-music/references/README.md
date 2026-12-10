> [← `SKILL.md` Master Hub](../SKILL.md)

# `learn-music` Skill Reference Tree

Nested 3-tier reference playbooks for progressive disclosure. Load only the domain hub and leaf sheet(s) relevant to your active task.

| Domain Playbook | Entry Hub | Leaf Reference Sheets |
| :--- | :--- | :--- |
| **Architecture** | [`architecture/README.md`](./architecture/README.md) | [`modules-core.md`](./architecture/modules-core.md) · [`modules-audio.md`](./architecture/modules-audio.md) · [`modules-instruments.md`](./architecture/modules-instruments.md) · [`schemas.md`](./architecture/schemas.md) · [`audio-and-sync.md`](./architecture/audio-and-sync.md) · [`ui-and-aesthetics.md`](./architecture/ui-and-aesthetics.md) · [`api-and-storage.md`](./architecture/api-and-storage.md) |
| **Instruments** | [`instruments/README.md`](./instruments/README.md) | [`piano.md`](./instruments/piano.md) · [`ukulele.md`](./instruments/ukulele.md) · [`guitar.md`](./instruments/guitar.md) · [`vocal.md`](./instruments/vocal.md) |
| **DSP & Calibration** | [`dsp/README.md`](./dsp/README.md) | [`piano-dsp.md`](./dsp/piano-dsp.md) · [`ukulele-dsp.md`](./dsp/ukulele-dsp.md) · [`guitar-dsp.md`](./dsp/guitar-dsp.md) · [`vocal-dsp.md`](./dsp/vocal-dsp.md) · [`latency-and-evaluator.md`](./dsp/latency-and-evaluator.md) |
| **Android & Parity** | [`android/README.md`](./android/README.md) | 6-surface parity contract, Kotlin modules, Gradle packaging, JUnit suites & local/remote testing |
| **Workflows** | [`workflows/README.md`](./workflows/README.md) | Verification script (`verify_piano_app.sh`), calibration CLIs, `:8080` server, macOS app, session forensics, feedback archival, BYO factory |

## Related Repository Deep-Research Docs (`/Users/ojus/official/piano-app/docs/`)
- Master Docs Hub: `docs/README.md`
- Architecture & Vocal Blueprint: `docs/architecture/README.md` & `docs/architecture/vocal/README.md`
- 9-Level Pedagogy & Syllabi: `docs/pedagogy/README.md` & `docs/pedagogy/roadmap/README.md`
- Acoustic Physics & DSP Papers: `docs/dsp/README.md`
- Native Android & QA Docs: `docs/android/README.md`
- Verification Script: [`scripts/verify_piano_app.sh`](../scripts/verify_piano_app.sh)
