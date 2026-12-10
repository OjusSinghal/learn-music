> [SKILL.md](../../SKILL.md) / [DSP Playbook](./README.md) / **Ukulele DSP**

# Nylon-String Ukulele Acoustic Profile, 7-Stage DSP & 2+2 Tuner (`js/audio/ukulele_detector.js`)

*(Full physics study & literature comparison in repo: `docs/dsp/ukulele/README.md`.)*

## 1. Acoustic Physics of Standard High-G Ukulele (`G4–C4–E4–A4`, MIDI `67, 60, 64, 69`, Frets `0..12`)
1. **Coupled Wooden Soundbox Resonances**: Helmholtz soundhole mode $A_0 \approx 260\text{–}310\text{ Hz}$ + Top-plate mode $T(1,1) \approx 450\text{–}550\text{ Hz}$ (plus empirical `~349–372 Hz` body-thump mode).
2. **Nylon/Fluorocarbon String Dynamics**: `10–25 ms` pluck click, steep viscoelastic harmonic damping, `+5..+22¢` sharp pluck tension bend, and fret-dependent inharmonicity $B \propto L_{\text{eff}}^{-2}$.
3. **Re-Entrant Tuning & Unison Beating**: `180 Hz` High-G HPF (`135 Hz` Low-G `G3=55`); 6 of 8 essential chords (`Am, F, G, Dm, Em, D`) double `A4` or `G4` across two strings.
4. **Staggered Strum Sweeps (`20–105 ms`)**: Aggregated via the persistence-verified `122 ms` Strum-Aggregation Window.

## 2. Ukulele v2.0.0 7-Stage Polyphonic Pipeline (`scripts/calibrate_ukulele.py`)
1. **Stage 1**: Tuning-adaptive HPF (`180/135 Hz`), dual `rawRMS` & Blackman-Harris window-centered `winRMS` right-edge attack transient gate (`winRMS/rawRMS >= 0.70`, lowered to `0.52` on active/loud chord sweeps in Stage 1b alongside an `expectedChordSoftVoice` floor `0.042`/`0.048` [`h1 >= 7.5`, `comp >= 0.44`] so soft High-G `G4`/`B4` voices inside strums are never blinded).
2. **Stage 2**: `8192`-pt Blackman-Harris FFT (`4096/1024`), `1.75×` noise subtraction (`<= 8.5 kHz`).
3. **Stage 3**: Spectral Flatness (`SFM > 0.44`) & HNR pluck-click gate.
4. **Stage 4**: Asymmetric `[-30¢, +40¢]` peak gate, `h1`-relative upper-harmonic completeness (`min(maxClean*0.022, max(minCleanFloor*0.85, h1*0.055))`, `minComp = 0.44` for strong `h1 >= max(8.0, maxClean*0.04)`) preventing harmonic starvation under booming sibling strings + parabolic sub-cent `G-C-E-A` chromatic tuner.
5. **Stage 5**: Nylon KL-NMF (22 iters), unison-resilient scaling (`min(maxAct, secondAct * 1.45)`), symmetric adjacent-semitone skirt guard, strengthened two-ratio (`h2/h1` + `h4/h1`) octave verifier requiring real upper fundamental (`highHasRealH1`), parent odd-harmonic guard (`lowOddProvesParent`), `octH4Rescued` (`highH1 >= 0.35 * highH2`) + `fifthBlocksH4` guard rescuing bright fretted `C5`, strengthened blind `clearH2Excess`/`clearH4Proof` (`highH2 > max(lowH3, lowH5) * 1.15`, rejecting `F4.h4/h5` spoofing `F5`), single-bin `+24` double-octave rejection (`h2 < 0.06 * h1`), plus 4-string voice cap.
6. **Stage 6**:
   - Non-falling `winRms >= prevWinRms * 0.985` guard on flux-driven `isPluckAttack` and 1-frame fast-track; 2-hop trough-aware `isRmsAttack` (`prev2WinRms`) + amplitude-normalized broadband flux burst (`spectralFlux >= 400 && spectralFlux / winRms >= 6500`) catching gentle damp-and-re-strum up-strokes.
   - `recentRmsAttack` (`lastRmsAttackMs <= 65 ms`, consumed on emission), monotonic-decay non-attack buffer suppression (`strumPeakWinRms <= strumEntryWinRms * 1.06`) with isolated strong-pluck escape hatch, and full `lastNoteTriggerMs` restoration whenever buffered notes are pruned/dropped un-emitted.
   - Held non-expected sympathetic ringing strings in score-informed mode require independent per-string fundamental re-attack rather than riding another string's global attack.
   - 4-voice cap hold-preservation, transient `h1`-collapse clearing, 2-hop `prev2KeyEnergy` re-attack, `strumActiveSeen` held-voice co-emission, `lowRecentlyTriggered <= 450 ms` non-attack decay suppression, symmetric `isDecayingReentry`, and persistence-verified `122 ms` Strum-Aggregation Window (`0 ms` single-note melody bypass at `28.9 ms` latency).
   - Paired with `NoteEvaluator` Flow `<= 55 ms` single-beat prior clustering + `#5a/#5b/#5c` guards (`isPostSongTail()`, see [Latency & Evaluator](./latency-and-evaluator.md)).
7. **Stage 7**: Empirically calibrated `stringProfiles` same-pitch classifier (`MIDI 67/69/64`, Steps 29–31: `E·f3`/`G·O`, `G·f2`/`A·O`, `C·f4`/`E·O`) with nominal+fundamental dual-anchored `h2..h6` search, `h5/h6` upper-harmonic brightness (`measUb`), and honest confidence calibration (`<= 0.70` early attack `feat.count < 3`, `<= 0.72` overlap zone without strong stiffness `B`, preserving `6/6` Frame-1 cal labels & `>= 0.78` high-confidence enforcement) + `identifyUkuleleChord()`.

### Verified Benchmarks
- **Real-WAV Benchmark (`31` WAVs in `audio_dataset/ukulele/samples/`, `version: "2.0.0-ukulele-calibrated"`, `calibrated: true`)**: Blind LOOCV & Hybrid **`97.96%` F1** across all 28 core steps (`27/28` exact; **`100.00%` / `27/27`** across all strummed steps), `0` OctErr, Silence FP `0`, `6/6` (`100%`) Frame-1 string separation, `31/31` exact JS calibration WAVs.
- **Real User Session WAV Replays**: Dec 10 final-part replays (`8` sessions, `1,102` notes) **`97.54% → 99.44%`** (**`5/8` at `100.0%`**, `0` false wrong notes); Dec 9 cohort (`15` sessions, `916` notes) **`95.3% → 97.31%`** (**`6/15` at `100.0%`**); genuine user mistakes stay honestly caught.
- **OOD Synthetic 5-Model Ablation**: Blind LOOCV & Hybrid **`100.00%` F1 (`28/28` exact, `8/8` unified chords, `0.94¢` tuner MAE, `0` OctErr)**.

## 3. Dedicated Precision Ukulele Tuner DSP (`js/ukulele/tuner_dsp.js` — `UkuleleTunerEngine`)
- Zero-allocation monophonic tracker (`mic.setTunerMode(true)` sets live HPF to **`95 Hz`** for Ukulele — **NEVER break this!**) across **`98–1150 Hz` (`G2..D6`)** covering **5 presets** (*Standard High-G*, *Low-G*, *D-Tuning*, *Baritone*, *Open C*) + **Chromatic** + **`A4 (430–450 Hz)`**.
- `90–2600 Hz` 2nd-order Butterworth bandpass + `8192`-pt Wiener–Khinchin NSDF/CMNDF + Blackman-Harris odd-harmonic prominence verifier (`>= 4.0×` local floor) + `550 ms` `±5¢` hold-to-lock.
- **Verified Accuracy**: **`100.0%` (`224/224` frames)** on real recorded open-string WAVs, `0` silence FP, `< 0.3¢` error.

---

[↑ DSP Playbook](./README.md) · [← Piano DSP](./piano-dsp.md) · [Guitar DSP →](./guitar-dsp.md)
