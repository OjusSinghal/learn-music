# Learning Feedback Archive (`feedback_data/`)

Permanent historical snapshots of learner feedback rounds collected from `learning_feedback/feedback_log.json` before clearing live feedback for the next testing round.

> **APK Hygiene:** `feedback_data/` is tracked in git for longitudinal curriculum iteration history and is **never** bundled into the Android APK (`android/app/build.gradle.kts` `syncWebAssets` explicitly allowlists only runtime web assets).

## Naming Convention

```text
feedback_data/round_<N>_<instrument>_<scope>_<YYYY-MM-DD>.json
```

Each archive file preserves every raw entry verbatim alongside `round`, `scope`, `archivedAt`, `originalUpdatedAt`, `entryCount`, and aggregated `summary` statistics.

## Archived Rounds

| Round | Date | Scope | Entries | Avg Rating | Archive File | Key Actions Driven |
| :---: | :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | `2026-12-09` | Ukulele Levels 1–2 | `20` | `4.79 / 5` (`19` rated) | [`round_1_ukulele_l1_l2_2026-12-09.json`](./round_1_ukulele_l1_l2_2026-12-09.json) | Open-strings-only Ukulele L1.1 (*Rain, Rain, Go Away*), non-repetitive 2-part Ukulele L1.2 (*Row, Row, Row Your Boat*), per-chord strum brick colors, larger sentence-case feedback pills, Part 1 audio/lyric sync & smooth karaoke rollover, Ukulele DSP accuracy fixes |
