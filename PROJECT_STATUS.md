# Project Status

Last updated: 2026-12-28

## Project identity

Yozora Playback Engine is the reusable playback and provider integration foundation for Yozora/Tsukiro. The current active workstream is the isolated Android WebView proof of concept for observing Anixio's normal browser playback request chain.

## Current active work

- Branch: `feat/android-webview-response-probe`
- PR: [#36 — Probe Anixio resolve and HLS responses in Android WebView](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/36)
- PR state: open draft; base branch `feat/android-webview-bridge-poc`
- Latest known branch head at status update: `c34fcebf7d58829414d2309995ec53d7f4bf6e9a`
- Latest checkpoint: [Anixio WebView POC checkpoint](docs/anixio-webview-poc-checkpoint.md)

## Active goal

Use a lightweight Android WebView to observe and document the normal Anixio episode-to-playback request chain, then use that evidence to determine a compliant integration approach. The POC is an inspection tool, not yet the production playback implementation.

## Verified state

- Android WebView probe installed and tested on Android 11 / Vivo 1901.
- Episode lifecycle and resource events are captured.
- Filters available: ALL, KEY, HLS, EPISODE.
- Compact filtered export omits response bodies while retaining metadata.
- Full HLS export preserves playlist bodies and splits long bodies into chunks.
- Inspected final chunk ends with `#EXT-X-ENDLIST`.
- Detailed test observations and reproduction steps are in [docs/anixio-webview-poc-checkpoint.md](docs/anixio-webview-poc-checkpoint.md).

## Not yet verified

- Complete Episode 2 request chain.
- Whether and how `/api/stream/resolve` participates in the current path.
- Correlation between selected master variant and media playlist requests.
- Actual segment/key request outcomes during normal playback.
- Why multiple media playlist fingerprints appeared in captures.

## Next milestone

Capture a clean Episode 2 session with the current APK and no code changes. Collect compact EPISODE metadata first; then collect targeted HLS/resolve details only where necessary. Update the checkpoint with observed evidence before implementation.

## Working constraints

- Keep the Android WebView POC isolated from production engine changes until its behavior is understood.
- Test the riskiest assumption early with a small, time-boxed experiment.
- Preserve known-good behavior with regression tests.
- Do not commit raw logs containing live tokens, credentials, or sensitive query/body values.
- Do not bypass authentication, DRM, paywalls, or access controls.
- Do not merge PR #36 until the POC milestone is reviewed and the intended merge target is confirmed.

## Session handoff

At the start of each new work session:
1. Read this file.
2. Read the latest relevant checkpoint in `docs/`.
3. Inspect PR #36 and its current head/base.
4. Inspect recent commits and CI status; do not assume this snapshot is still current.
5. Confirm the active branch and goal before editing.
6. Update this file and the relevant checkpoint when a milestone changes.
