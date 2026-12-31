# Android Probe CPU Load Reduction Plan

Date: 2027-01-01
Branch: `fix/android-probe-cpu-load`
Dependency base: PR #39 head `34ae2f5167c6ff8aa19cabb54b4ceb63f88d89ab` (STX relay endpoint hotfix; retained as an upstream dependency, not modified here).

## Problem statement

Source inspection found that each WebView resource request is converted into a durable event. The current `record()` path then performs SQLite insertion on the UI thread, rebuilds the Network log, and rebuilds Provider/HLS/Playback summaries even while Inspect is closed. Streaming pages can generate a high volume of resource requests, multiplying this work. WebView activity also has no Activity pause/resume lifecycle handling.

These are credible CPU/UI-thread pressure sources. No on-device CPU profile or temperature measurement is available yet; this change is a source-level performance correction, not a claim of measured thermal improvement.

## Bounded implementation

1. Keep capture coverage and event payload semantics unchanged. Do not silently discard resource, segment, HLS, error, or provider evidence.
2. Move ordered event creation and SQLite outbox insertion to a dedicated single-thread capture executor. Preserve event ordering, stable event IDs, durable persistence, pending-count accounting, and the rule that STX sync is scheduled only after persistence has completed.
3. Coalesce Inspect UI refreshes. While Inspect is hidden, incoming events must not rebuild the Network log or Provider/HLS/Playback summaries. While visible, refresh at a bounded cadence rather than once per event. Opening Inspect and switching views must still show current evidence.
4. Pause/resume WebView activity and timers with Activity lifecycle callbacks so background pages do not continue unnecessary work. Resume without forcing a reload or changing navigation state.
5. Keep STX relay configuration, pairing, batching, acknowledgement, redaction, HLS parsing/export, and provider/playback behavior unchanged.

## Acceptance criteria

- Debug APK and Android instrumentation sources compile successfully.
- Existing durable-outbox recreation/acknowledgement test remains passing.
- A new regression test verifies the outbox writer path can persist a burst in order without losing events.
- Source review confirms SQLite enqueue no longer runs on the main/UI thread.
- Source review confirms hidden Inspect does not trigger log or summary rebuilds and visible updates are coalesced.
- Lifecycle callbacks pause/resume the existing WebView without reload or state reset.
- STX sync remains sequenced after successful durable persistence; failed persistence is not uploaded as if stored.
- No provider, player, capture-policy, HLS, STX protocol, or production playback changes.

## Validation and device check

CI APK build and targeted Android tests are required before handoff. On-device verification should compare the same streaming workload with Inspect closed, then open Inspect to confirm evidence remains available; verify playback resumes after app foregrounding and confirm STX pairing/delivery still works. Device temperature/CPU improvement must be reported only if actually measured.

## Out of scope

Resource-event sampling or dropping, changes to HLS response capture/parsing, provider changes, playback-engine changes, STX receiver/protocol changes, tab architecture, production deployment, and merging.
