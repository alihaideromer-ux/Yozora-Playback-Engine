# Project Status

Last updated: 2026-12-30

## Project identity

Yozora Playback Engine is the reusable playback and provider integration foundation for Yozora/Tsukiro. The active Android workstream is evolving the existing WebView response probe into a purpose-built browser for streaming investigation.

## Active workstream

- Android branch: `feat/android-webview-response-probe`
- Android draft PR: [#36 — Probe Anixio resolve and HLS responses in Android WebView](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/36)
- PR state: open draft; base branch `feat/android-webview-bridge-poc`
- Latest branch head before this documentation update: `f7445ed48e29fa6aeb114b3432baa501a108502c`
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
- The sender uploads batches of six and removes a batch after any 2xx response without checking whether the receiver accepted the full batch.
- App process death can lose pending evidence.
- The current STX preview endpoint creates a server-side batch ID but the mobile sender does not provide a stable idempotency key for retries after a lost response.
- The Lab-side inbox acknowledgement is a separate operation from the mobile sender's upload response.

These are explicit M1 targets in the foundation plan.

## Branch and CI status

- PR #36 remains draft and must not be merged or silently retargeted.
- Its head branch is 36 commits ahead and 2 commits behind `feat/android-webview-bridge-poc`; GitHub currently reports the PR as not mergeable.
- The inspected head commit had no returned pull-request workflow runs. The combined status showed a Vercel build-rate-limit failure, which is not an Android build result.
- An Android Gradle build workflow exists at `.github/workflows/android-webview-bridge.yml`; a separate APK artifact workflow also exists.
- Resolve branch lineage and establish a clean Android build baseline before M1 implementation.

## Current milestone

**M1 — Clean browser foundation and capture integrity**

The plan is committed. Implementation has not started.

First validation steps:
1. Resolve the active branch/base divergence without merging or retargeting the existing draft PR blindly.
2. Run the existing Android build workflow on the unchanged baseline and record the actual result.
3. Test durable queue persistence/recovery with a small synthetic event set before wiring the full capture stream.
4. Proceed to the clean browser shell and reliable STX delivery only after the baseline and persistence approach are verified.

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
