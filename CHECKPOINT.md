# Investigation Lab Recovery Checkpoint

Updated: 2026-12-29

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **Milestone:** M1 — First usable capture workflow
- **Branch:** `feat/lab-investigation-workspace-v1`
- **Latest verified commit before current page change:** `50a11b08a020a13475583a245a526bfa9f9cb1c8`
- **Latest page change:** `820d52291179e7761ff284b64f786ed5fd1e91a7`
- **Base:** `lab-provider-platform-v1` at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`

## Completed

- M0 continuity foundation and recovery documents.
- IndexedDB feasibility: 4 × 512 KiB synthetic parts (2 MiB) survived reload; lengths and SHA-256 matched.
- Investigation Lab page created with project, investigation, capture, multipart raw evidence, digest, export/import.
- Browser checks: reload recovery, duplicate rejection, missing-part detection, capture JSON download.
- Workspace JSON imported in Incognito; importer accepted 10 records.
- Added a visible capture list with explicit open/select behavior and automatic initial project/investigation selection.

## Remaining M1 verification

Open the updated Investigation Lab page in Incognito (refresh the Live Server page to load the latest code):

1. Select the imported project from the visible Project list.
2. Select its investigation from the visible Investigation list.
3. In **Capture and multipart evidence**, select the imported capture from the new capture list.
4. Confirm received parts, missing parts, raw byte count, and SHA-256 values are present.

If the imported capture has no parts, record that import accepted the records but raw payload restoration failed; do not claim M1 complete. If parts and hashes appear, M1's core storage/recovery slice is complete.

## Scope and boundaries

- Keep this branch isolated from provider/playback runtime, Cloudflare Worker, Tsukiro, and production.
- Do not merge, open/retarget PRs, or deploy without explicit authorization.
- Do not add HLS parsing yet. Finish this one verification, then move to the next milestone.
- Preserve raw evidence; never overwrite an existing part on duplicate input.
- Keep Anixio capture research separate; matched Episode 1 SUB/DUB capture remains its own investigation task.

## Fast workflow rule

Test the riskiest assumption first, use the smallest useful browser check, record the result, and move forward. Do not block the core workflow on UI polish.
