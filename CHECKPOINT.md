# Investigation Lab Recovery Checkpoint

Updated: 2026-12-29

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **M0:** Continuity foundation — complete
- **M1:** First usable capture workflow — complete
- **M2:** HLS Lab workspace integration — complete
- **Active milestone:** M3 synthetic validation complete; real Anixio playlist validation pending
- **Branch:** `feat/lab-investigation-workspace-v1`
- **Latest verified code commit:** `227f36afab17dcdd38cb7a6dd01374c016165df9`
- **Latest milestone evidence:** On 2026-12-29, user verified synthetic analysis reload persistence, unchanged raw-part SHA-256, full workspace export/import in a fresh Incognito profile (19 records accepted), expected variant display, and invalid-text rejection with `playlist-parse-failed` while raw evidence remained unchanged.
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
- [x] Expected 720p and 480p variant details displayed correctly.
- [x] Invalid non-HLS text saved a failed analysis (`playlist-parse-failed`); raw evidence remained unchanged, SHA-256 `0cdbb205e6229c5d79b91ea9d35fbf17ac5f6ba623073fe58aee96d5c5fef6c0`.
- Real Anixio playlist body is not available. Do not infer Anixio behavior from synthetic output.

## Exact next action

Synthetic M3 validation is complete. The next validation gate is real Anixio evidence: capture/import an actual Anixio master or media playlist body as a raw part, analyze that exact part, and compare the result with the existing Playlist Inspector. Until the raw body is available, keep Anixio parser behavior marked pending and do not infer it from synthetic fixtures.

Do not open/retarget PRs, merge, or deploy without explicit authorization.

## Scope and boundaries

- Investigation Lab is an internal module within HLS Lab, opened from the existing workspace.
- Keep this branch isolated from provider/playback runtime, Cloudflare Worker, Tsukiro, and production.
- Preserve raw evidence; never overwrite an existing part on duplicate input.
- Keep Anixio capture research separate; matched Episode 1 SUB/DUB capture remains its own investigation task.
- Larger-payload quota behavior remains unmeasured; do not represent it as tested.

## Fast workflow rule

Test the riskiest assumption first, use the smallest useful browser check, record the result, and move forward. Do not block the core workflow on UI polish.


## STX probe pairing handshake correction (2026-12-31)

- Root cause confirmed in the Lab connector: creating the pairing record immediately set the UI to `Connected`, before the Android APK had used the key.
- The APK's existing `GET /status` request is the actual authentication handshake; the receiver now records its successful timestamp and exposes it through the Lab inbox response.
- The Lab now distinguishes **pairing key ready / waiting for APK authentication**, **probe authenticated / awaiting first capture**, and **capture received**. It no longer reports a connected device just because the Lab generated a key.
- Added an automated receiver handshake regression test. Playback Engine Tests run `52871208225` passed the Worker test plus the full Node 13.14.0 and Node 22 suites for commit `fd4807e87b3227fb0ea0a3f06cc9c7ba74eb481b`.
- Cloudflare Pages preview deployment `3945b4b3-5113-43f1-bd71-42d5294112b6` completed successfully (queued, initialize, clone, build, deploy all successful) from `cb3ad9b73a6da4b8415b8b5eb0b264e98ec1056d`: https://3945b4b3.yozora-engine-pr-preview.pages.dev
- Automated CI and preview deployment are verified. Interactive browser and real-device APK authentication/capture verification remain pending; no merge is authorized by this checkpoint.
