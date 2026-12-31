# WR-1 Implementation Plan — Yozora Watch Runtime Facade

**Status:** Approved execution plan  
**Date:** 2027-01-01  
**Branch:** `feat/yozora-watch-runtime-contract-v1`  
**Baseline:** `82472872b0950c4d0346d88039a39b1d41128768`

## Objective

Implement the first unified `YozoraWatchRuntime` facade over the existing `YozoraStreamOrchestrator` and `YozoraPlayback` without rewriting provider adapters, stream resolution, HLS playback, or changing Tsukiro.

WR-1 establishes a stable programmatic lifecycle and event boundary. It does not yet move the watch UI out of Tsukiro; that is WR-2.

## Scope

1. Add `src/yozora-watch-runtime.js` as a classic browser script exposing `window.YozoraWatchRuntime`.
2. Provide asynchronous `mount(options)`, `updateContext(context)`, `destroy()`, and `getRuntimeInfo()`.
3. Compose the existing Stream Orchestrator and Playback SDK; keep provider discovery/resolution and media mechanics in those existing components.
4. Accept only host-owned media identity and playback resume context. Provider order, provider URLs, proxy routes, and provider-specific extraction settings remain Yozora-owned configuration.
5. Emit versioned, normalized, privacy-safe host events with stable runtime session ID and host series/episode IDs.
6. Forward playback progress no more frequently than every five seconds, with pause/ended checkpoints; do not persist host watch history.
7. Ensure context changes cancel stale discovery/resolution, reset old episode playback, and prevent old-session callbacks from being attributed to the new episode.
8. Ensure destroy is idempotent and releases video listeners, player, stream operations, and mounted DOM.
9. Add deterministic Node/VM tests for script parsing, dependencies, contract validation, lifecycle, event envelope, progress throttling, stale context isolation, source URL redaction, and destroy behavior.
10. Add the new test to `npm test`, update integration documentation and the Runtime contract with actual implementation status and limitations.

## Explicit non-goals

- No Runtime-owned watch UI or provider/source controls (WR-2).
- No manifest loader, CDN publication, SRI pipeline, or independent release channels (WR-3).
- No Tsukiro Watch Page changes or vendored SDK removal (WR-4).
- No provider adapter, Worker, Lab, Android, or production changes.
- No merge to `main`, deployment, or PR merge as part of WR-1.

## Compatibility constraints

- Preserve Node 13.14 compatibility.
- Keep existing SDK APIs and existing tests unchanged.
- Runtime must be loadable as a classic browser script after existing dependencies.
- No arbitrary script loading, eval, or Lab storage dependency.
- Never emit signed source URLs, query values, cookies, authorization headers, or raw response bodies in host events.

## Acceptance criteria

- A host can mount the Runtime once and receive a runtime instance with the documented lifecycle.
- Runtime delegates discovery/resolution to the existing Orchestrator and source playback to the existing Playback SDK.
- Host receives only normalized versioned events and cannot receive raw source URLs through the event channel.
- Progress events are throttled and checkpointed.
- Changing episode context cancels old operations and prevents cross-episode event leakage.
- Repeated mount/destroy is safe and leaves no duplicate player/listeners.
- New tests pass under Node 13.14 and Node 22; complete existing project and Worker test suites pass.
- Documentation accurately distinguishes implemented facade from deferred Runtime UI and release delivery.

## Verification

Run the focused WR-1 test, existing SDK tests, full `npm test`, and Worker test suite. CI must pass on the repository's Node 13.14/22 matrix and Worker job. Record exact run and commit evidence before closing WR-1.

## Stop boundary

Stop after WR-1 acceptance and documentation reconciliation. Do not begin WR-2 until the user reviews the facade milestone.
