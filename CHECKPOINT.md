# Investigation Lab Recovery Checkpoint

Updated: 2026-12-29

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **M0:** Continuity foundation — complete
- **M1:** First usable capture workflow — complete
- **M2:** HLS Lab workspace integration — complete
- **Active milestone:** M3 — finish synthetic parser validation on preserved raw evidence
- **Branch:** `feat/lab-investigation-workspace-v1`
- **Latest verified code commit:** `418087669f9e5f47ac3b4ca34a3a967707a36c1e`
- **Latest milestone evidence:** On 2026-12-29, user verified synthetic analysis reload persistence, unchanged raw-part SHA-256, and full workspace export/import in a fresh Incognito profile (19 records accepted).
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

## M3 feasibility checkpoint

- Existing parser: `preview/playlist-inspector.js` (`YozoraPlaylistInspector.parse`).
- Existing tests: `tests/playlist-inspector.test.js` covers master variants, media playlist metadata/segments, audio/subtitle renditions, and invalid input. Test source inspected; suite not executed in this session.
- Implemented: shared parser script loaded by Investigation Lab; IndexedDB version 2 adds `analyses` without replacing existing stores; digest-verified analysis records; synthetic master capture action; compact results list; workspace export/import includes analyses and accepts older exports.
- User verified synthetic analysis reload persistence and full workspace export/import in a fresh Incognito profile. Import accepted 19 records; the 222-byte `SYNTHETIC-master.m3u8` raw part and linked analysis record both restored with SHA-256 `e53a15a9bba151c1251f12b91254d1e773a9c90dd13516a8fa1d942a4526274d`.
- Raw evidence digest remained unchanged after analysis and after import.
- Remaining synthetic checks: confirm the displayed 720p/480p variant details and test invalid-text handling.
- Real Anixio playlist body is not available. Do not infer Anixio behavior from synthetic output.

## Exact next action

Open the imported synthetic capture's analysis result and verify the two extracted variants: 1280×720 at 2,800,000 bps and 854×480 at 1,200,000 bps. Then analyze a harmless non-HLS text part and confirm an explicit failed-analysis result while its raw digest remains unchanged. Record both outcomes in `M3_PLAN.md` and `PROJECT_STATUS.md`. Real Anixio playlist validation remains separate and pending.

Do not open/retarget PRs, merge, or deploy without explicit authorization.

## Scope and boundaries

- Investigation Lab is an internal module within HLS Lab, opened from the existing workspace.
- Keep this branch isolated from provider/playback runtime, Cloudflare Worker, Tsukiro, and production.
- Preserve raw evidence; never overwrite an existing part on duplicate input.
- Keep Anixio capture research separate; matched Episode 1 SUB/DUB capture remains its own investigation task.
- Larger-payload quota behavior remains unmeasured; do not represent it as tested.

## Fast workflow rule

Test the riskiest assumption first, use the smallest useful browser check, record the result, and move forward. Do not block the core workflow on UI polish.
