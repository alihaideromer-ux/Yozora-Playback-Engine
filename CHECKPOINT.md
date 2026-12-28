# Investigation Lab Recovery Checkpoint

Updated: 2026-12-28

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Project lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **Milestone:** M0 — Continuity foundation
- **Working branch:** `feat/lab-investigation-workspace-v1`
- **Base branch:** `lab-provider-platform-v1`
- **Verified base commit:** `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`
- **Latest known work commit:** `a0e071e8bff13ffaacb31334b6b848c403932056` (DECISIONS.md creation; verify branch head before editing)

## Start-of-session recovery procedure

1. Read [LAB_INDEX.md](LAB_INDEX.md) to recover the map and active investigation.
2. Read [PROJECT_STATUS.md](PROJECT_STATUS.md) for objective, boundaries, current milestone, and capture inventory.
3. Read this file for the exact next action.
4. Read [DECISIONS.md](DECISIONS.md) before changing architecture or scope.
5. Verify the actual Git branch head and compare it with the recorded commit. Do not assume this checkpoint's SHA is still the branch head.
6. Check open PRs and relevant CI status. Keep PR #33 (provider platform) and PR #36 (Android probe) separate.
7. Check the working tree/branch state before editing. Confirm the intended branch and file versions.

## Last session summary

- Inspected repository `alihaideromer-ux/Yozora-Playback-Engine`.
- Confirmed PR #33 is open/unmerged and targets `main`; its head branch is `lab-provider-platform-v1`.
- Confirmed PR #34 merged the Lab UI redesign into the provider-platform workstream.
- Confirmed PR #35 merged Anixo source-profile work, but its recorded base was `test/anixo-playlist-host`; do not assume those changes are in the provider-platform branch.
- Confirmed PR #36 remains a separate open/draft Android WebView response probe.
- Created `feat/lab-investigation-workspace-v1` from the verified provider-platform commit `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`.
- Added the four continuity documents: `LAB_INDEX.md`, `PROJECT_STATUS.md`, `DECISIONS.md`, and `CHECKPOINT.md`.
- No application code, UI, provider code, Worker, or deployment changes were made.

## Exact next action

**Finish M0 by validating this continuity system and recording the final M0 checkpoint.**

1. Fetch all four documents from `feat/lab-investigation-workspace-v1` and verify their links, IDs, statuses, and next-action references agree.
2. Verify the branch head SHA and confirm the four documentation commits are on the branch.
3. Confirm no existing root continuity documents were overwritten (they were absent on the selected base).
4. Perform a clean-session recovery test using only the four documents: identify the project, active investigation, capture inventory, known evidence limitations, and next action.
5. Update this checkpoint and project status with the verified final head and recovery-test result.
6. Stop. Do not begin importer/UI implementation until M0 is complete and the next vertical slice is explicitly scoped.

## Active investigation next action

For **INV-ANIXIO-001**, the next evidence task is to capture Episode 1 SUB using the same selectable server/settings as the complete Episode 1 DUB capture. Keep the original export and all 42 DUB parts preserved. Do not infer track-specific behavior from the Episode 2 SUB / Episode 1 DUB mismatch.

## Unresolved questions

- Should the merged PR #35 Anixo source-profile work be integrated into the provider-platform branch before or after the continuity milestone? Inspect the branch ancestry and changed files before deciding.
- What browser quota and export-size limits apply to the raw capture payloads?
- What is the smallest useful capture schema that preserves raw evidence while supporting searchable structured analysis?

## Stop conditions and boundaries

- Do not merge PR #33 or PR #36.
- Do not retarget, close, or merge unrelated PRs.
- Do not deploy a Worker or alter production routing.
- Do not change provider/playback runtime or Tsukiro.
- Do not paste signed tokens, cookies, or other secrets into durable documents.
- If the base branch has moved, inspect and compare before rebasing or recreating this branch. Never force-update it without explicit authorization.
