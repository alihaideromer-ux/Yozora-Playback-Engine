# Investigation Lab Recovery Checkpoint

Updated: 2026-12-29

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Project lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **Milestone:** M1 — First vertical slice implementation (storage feasibility conditionally passed)
- **M0:** Complete; clean-session recovery simulation passed.
- **Working branch:** `feat/lab-investigation-workspace-v1`
- **Base branch:** `lab-provider-platform-v1`
- **Verified base commit:** `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`
- **Latest previously verified branch head:** `7549110637e29cd78dfafe07cfadc24c6a45e545`; verify current branch head before editing.

## Start-of-session recovery procedure

1. Read [LAB_INDEX.md](LAB_INDEX.md) to recover the map and active investigation.
2. Read [PROJECT_STATUS.md](PROJECT_STATUS.md) for objective, boundaries, current milestone, and capture inventory.
3. Read this file for the exact next action.
4. Read [DECISIONS.md](DECISIONS.md) before changing architecture or scope.
5. Read [M1_PLAN.md](M1_PLAN.md) for the vertical slice and feasibility test.
6. Verify the actual Git branch head and compare it with the recorded commit.
7. Check open PRs and relevant CI status. Keep PR #33 (provider platform) and PR #36 (Android probe) separate.
8. Check the working tree/branch state before editing.

## Last session summary

- Verified the current branch head before work.
- Inspected the recursive repository tree and the main Lab workspace.
- Confirmed the workspace overview uses tool cards and links to separate pages; several existing modules are standalone pages.
- Confirmed the root package test script is Node-based and does not provide a real browser IndexedDB environment.
- Defined the separate-page integration direction: `preview/investigation-lab.html`, linked from the existing Engineering Tools overview only after feasibility passes.
- Added [M1_PLAN.md](M1_PLAN.md), defining the minimum records, multipart import behavior, storage probe, pass/fail criteria, and first vertical slice.
- The connected browser tool could not run because an originating browser context was unavailable. The real-browser IndexedDB test remains BLOCKED; no Node mock was substituted or called a pass.
- No application code, UI, storage implementation, provider code, Worker, or deployment changes were made.

## Probe artifact now available

- `research/lab-storage-probe/index.html` — isolated IndexedDB/Web Crypto probe with synthetic multipart data, persistence, validation, and clean-database round-trip checks.
- `research/lab-storage-probe/serve-probe.js` — Node.js local static server; no package installation required.
- From repository root: `node research/lab-storage-probe/serve-probe.js`, then open `http://127.0.0.1:8765/`.
- Run step 1, reload, run step 2, then steps 3 and 4. Return the complete on-page log, browser name/version, and any quota/error output.
- The page is committed but has not been executed in a real browser. Do not mark the feasibility gate passed until results are recorded.

## Exact next action

**Run the real-browser IndexedDB feasibility probe.**

1. Make the isolated probe page available in an actual browser context.
2. Use synthetic payloads with realistic size; do not use live tokens, cookies, or signed URLs.
3. Test shuffled multipart arrival, duplicate parts, missing parts, conflicting metadata, reload/resume, and export/import round-trip.
4. Compare byte lengths and cryptographic digests before and after persistence and export/import.
5. Record browser/version, payload sizes, timing, quota behavior, and pass/fail evidence.
6. If the probe passes, define the final capture envelope and implement only the M1 vertical slice. If it fails, choose a different storage strategy first.
7. Update this checkpoint with exact test evidence before expanding scope.

## Active investigation next action

For **INV-ANIXIO-001**, the next evidence task remains capturing Episode 1 SUB using the same selectable server/settings as the complete Episode 1 DUB capture. Keep the original export and all 42 DUB parts preserved. Do not infer track-specific behavior from the Episode 2 SUB / Episode 1 DUB mismatch.

## Unresolved questions

- Should merged PR #35 Anixo source-profile work be integrated into provider-platform before or after the M1 vertical slice? Inspect ancestry and changed files before deciding.
- What browser quota and export-size limits apply to raw capture payloads?
- What is the smallest useful capture envelope that preserves raw evidence while supporting searchable structured analysis?

## Stop conditions and boundaries

- Do not merge PR #33 or PR #36.
- Do not retarget, close, or merge unrelated PRs.
- Do not deploy a Worker or alter production routing.
- Do not change provider/playback runtime or Tsukiro.
- Do not paste signed tokens, cookies, or other secrets into durable documents.
- If the base branch has moved, inspect and compare before rebasing or recreating this branch. Never force-update it without explicit authorization.
