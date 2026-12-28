# Investigation Lab Recovery Checkpoint

Updated: 2026-12-29

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **M0:** Continuity foundation — complete
- **M1:** First usable capture workflow — complete
- **M2:** HLS Lab workspace integration — complete
- **Active milestone:** M3 — define and validate the first structured-analysis slice
- **Branch:** `feat/lab-investigation-workspace-v1`
- **Latest verified code commit:** `4224228125fc14f3f851797bd05a0e13aeeee8fa`
- **Latest milestone evidence:** User confirmed on 2026-12-29 that Investigation Lab opens from inside HLS Lab; final M1 import/recovery also passed.
- **Base:** `lab-provider-platform-v1` at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`

## Completed

- M0 continuity foundation and recovery documents.
- IndexedDB feasibility: 4 × 512 KiB synthetic parts (2 MiB) survived reload; lengths and SHA-256 matched in Chrome 109.
- Investigation Lab page created with project, investigation, capture, multipart raw evidence, digest, export/import.
- Browser checks: reload recovery, duplicate rejection without overwrite, missing-part detection, capture JSON download.
- Workspace JSON downloaded and imported in Incognito; importer accepted 10 records.
- Imported capture `capture-my7rkayo-af42e8c` recovered as 2/2 parts, 13,685 raw bytes, no missing parts, and `INTEGRITY: COMPLETE`.
- Part 1 (`README.txt`, 820 bytes) SHA-256: `85472dda4e177029ee2cc4177a443337e6363f836b42b210f6881f0b81f446ab`.
- Part 2 (`styles.css`, 12,865 bytes) SHA-256: `69765c62e985c40cc3e59a170f0d149a75c357ac2fc07292cac8216b625d9144`.
- Investigation Lab entry is available inside the HLS Lab navigation and Engineering tools grid. User confirmed it opens from inside the HLS Lab.

## Next action — define M3 narrowly

The local-first capture foundation and internal HLS Lab entry are verified. Before coding, choose one small structured-analysis outcome that can be generated from existing raw evidence and checked against a known capture. Keep raw evidence immutable and analysis rebuildable.

Suggested first validation: parse one captured Anixio HLS master/media playlist into a small, versioned analysis record, preserving a link to the exact source capture/part. Time-box the parser feasibility test before expanding it.

Do not open/retarget PRs, merge, or deploy without explicit authorization.

## Scope and boundaries

- Investigation Lab is an internal module within HLS Lab, opened from the existing workspace.
- Keep this branch isolated from provider/playback runtime, Cloudflare Worker, Tsukiro, and production.
- Preserve raw evidence; never overwrite an existing part on duplicate input.
- Keep Anixio capture research separate; matched Episode 1 SUB/DUB capture remains its own investigation task.
- Larger-payload quota behavior remains unmeasured; do not represent it as tested.

## Fast workflow rule

Test the riskiest assumption first, use the smallest useful browser check, record the result, and move forward. Do not block the core workflow on UI polish.
