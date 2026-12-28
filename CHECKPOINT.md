# Investigation Lab Recovery Checkpoint

Updated: 2026-12-29

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **Milestone:** M1 — First usable capture workflow — complete
- **Active milestone:** M2 — Investigation Lab workspace integration
- **Branch:** `feat/lab-investigation-workspace-v1`
- **Latest verified code commit:** `4224228125fc14f3f851797bd05a0e13aeeee8fa`
- **Latest verified milestone evidence:** M1 browser recovery confirmed by user on 2026-12-29
- **Base:** `lab-provider-platform-v1` at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`

## Completed

- M0 continuity foundation and recovery documents.
- IndexedDB feasibility: 4 × 512 KiB synthetic parts (2 MiB) survived reload; lengths and SHA-256 matched in Chrome 109.
- Investigation Lab page created with project, investigation, capture, multipart raw evidence, digest, export/import.
- Browser checks: reload recovery, duplicate rejection without overwrite, missing-part detection, capture JSON download.
- Workspace JSON downloaded and imported in Incognito; importer accepted 10 records.
- Capture list and explicit selection added; project/investigation selection initializes automatically.
- **Final M1 verification:** selected imported capture `capture-my7rkayo-af42e8c` in Incognito. It recovered 2/2 parts, 13,685 raw bytes, no missing parts, and `INTEGRITY: COMPLETE`. Part 1 (`README.txt`, 820 bytes) and Part 2 (`styles.css`, 12,865 bytes) both displayed SHA-256 digests.

M1 is complete. The actual downloaded workspace JSON import and raw payload recovery have been verified. Larger-payload quota behavior remains unmeasured; it is not a blocker for moving to M2.

## Next action — verify M2 navigation

The Investigation Lab entry has been added to both the main workspace navigation and Engineering tools card grid in `preview/index.html` (commit `4224228125fc14f3f851797bd05a0e13aeeee8fa`).

1. Pull the latest branch in VS Code.
2. Refresh the main HLS Lab page opened through Live Server.
3. Click **Investigation Lab** from either the navigation or Engineering tools card.
4. Confirm `preview/investigation-lab.html` opens.

M2 remains in progress until this browser smoke test is confirmed. Do not open/retarget PRs, merge, or deploy without explicit authorization.

## Scope and boundaries

- Keep this branch isolated from provider/playback runtime, Cloudflare Worker, Tsukiro, and production.
- Do not merge, open/retarget PRs, or deploy without explicit authorization.
- M1 is complete. M2 navigation code is committed; browser smoke test is pending. Defer HLS parsing and provider integration.
- Preserve raw evidence; never overwrite an existing part on duplicate input.
- Keep Anixio capture research separate; matched Episode 1 SUB/DUB capture remains its own investigation task.

## Fast workflow rule

Test the riskiest assumption first, use the smallest useful browser check, record the result, and move forward. Do not block the core workflow on UI polish.
