# Project Status

Last updated: 2026-12-30

## Project identity

Yozora Playback Engine is the reusable playback and provider integration foundation for Yozora/Tsukiro. The active Android workstream is evolving the existing WebView response probe into a purpose-built browser for streaming investigation.

## Active workstream

- Android branch: `feat/android-webview-response-probe`
- Android draft PR: [#36 — Probe Anixio resolve and HLS responses in Android WebView](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/36)
- PR state: open draft; base branch `feat/android-webview-bridge-poc`
- Latest implementation commit: `22aefd54f379a149d08ff239971832a945bdbb55` (durable outbox and acknowledgement-aware sender). Latest plan checkpoint commit: `9050a87a822784624667a192528eb861960a52c4`.
- Current plan: [Android Probe Browser Foundation Plan](docs/android-probe-browser-foundation-plan.md)
- Latest POC evidence: [Anixio WebView POC checkpoint](docs/anixio-webview-poc-checkpoint.md)
- Separate STX workstream: [PR #37](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/37), draft and unmerged.

## Product direction

Build a clean, purpose-built browser with a specialized investigation workspace.

- Default browsing screen is minimal and content-first.
- Keep only essential address/navigation actions visible.
- Put Network, Provider, HLS, Playback, and Evidence tools in a dedicated contextual workspace.
- Capture automatically and locally during active browsing sessions.
- STX is an optional sync destination; connection must never control whether capture happens.
- App launch opens a start surface, not a hard-coded autoplay episode.
- Preserve the existing working Anixio capture adapter, redaction, compact export, and full-HLS export behavior.

## Current verified state

- Android WebView probe installed and tested on Android 11 / Vivo 1901.
- Episode lifecycle and resource events are captured.
- Filters available: ALL, KEY, HLS, EPISODE.
- Compact filtered export omits response bodies while retaining metadata.
- Full HLS export preserves playlist bodies and splits long bodies into chunks.
- Inspected final chunk ends with `#EXT-X-ENDLIST`.
- Detailed device observations and reproduction steps are in the POC checkpoint.

## Known capture-integrity gaps

- Events and pending STX uploads are held in memory; the pending queue is capped at 300.
- The visible event history is capped at 400.
- The in-memory queue has been replaced in source with a SQLite-backed durable outbox.
- Events now carry stable event IDs, capture timestamps, and browsing-session IDs.
- The client assigns persistent batch IDs and retains a batch until the receiver confirms the full accepted count.
- The client requires receiver idempotency version 1 before enabling STX synchronization.
- The STX preview branch now accepts stable client batch IDs and returns the original receipt for retries; its smoke test checks duplicate upload behavior and redaction.
- These changes are committed but the new Android build, STX regression run, and real-device restart/reconnect test are still pending.

## Branch and CI status

- PR #36 remains draft and must not be merged or silently retargeted.
- Its head branch is 36 commits ahead and 2 commits behind `feat/android-webview-bridge-poc`; GitHub currently reports the PR as not mergeable.
- Baseline CI verified on the unchanged Android source at f7445ed: Android Probe APK run 52598909937 passed; Android WebView Bridge POC run 52598910010 passed; Playback Engine Tests run 52598909993 passed. The combined status also showed a Vercel build-rate-limit failure, which is separate from the passing Android workflows.
- An Android Gradle build workflow exists at `.github/workflows/android-webview-bridge.yml`; a separate APK artifact workflow also exists.
- Continue M1 on the existing active branch while keeping PR #36 draft and unmerged. Resolve its base divergence before review or merge; do not silently retarget it.

## Current milestone

**M1 — Clean browser foundation and capture integrity**

Planning is committed. The first durable-outbox implementation slice is now in source.

Current commits:
- Android outbox and sender: `22aefd54f379a149d08ff239971832a945bdbb55`
- Android documentation: `6e4ec33b039a14a2eab27e562c28b9f7d4d24313`
- STX receiver idempotency: `a7ac7e5a0a3d6b3a175ae9d3cdeafe93d34f4260`
- STX duplicate-upload smoke test: `e2ddc23876361a4d07bd159b7f840e7c38671288`

Validation status:
- Baseline Android APK build and playback tests passed at `f7445ed`.
- New Android APK build runs 52745698275 and 52745698332 are queued.
- New playback test run 52745698309 is queued.
- STX regression run 52745935003 is queued.
- No real-device process-restart/reconnect test has been performed for the new outbox.

Next actions:
1. Verify the queued CI runs.
2. Test a small synthetic event set across app force-stop/relaunch and STX reconnection.
3. Once capture integrity is verified, implement the clean browser start surface and move investigation controls into a dedicated workspace.

## Working constraints

- Keep Android Probe Browser work isolated from production playback engine changes.
- Preserve provider order, provider implementations, playback behavior, and production storage.
- Coordinate any STX receiver idempotency changes through the separate STX workstream and keep them preview-only until explicitly approved.
- Preserve redaction; never commit live tokens, credentials, cookies, authorization headers, or unredacted signed URLs.
- Do not bypass authentication, DRM, paywalls, or access controls.
- Keep milestones bounded and stop for review at completion boundaries.

## Session handoff

At the start of each session:
1. Read this file and the current foundation plan.
2. Read the latest relevant checkpoint.
3. Inspect the active PR, head/base SHAs, branch ancestry, recent commits, and CI.
4. Confirm the active goal and smallest risky test before implementation.
5. Update status, decisions, and evidence checkpoints as verified state changes.
