# WR-1 Implementation Plan — Yozora Watch Runtime Facade

**Status:** WR-1 implemented and CI-verified  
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

**Verified:** GitHub Actions run [53046445302](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53046445302) passed the full `npm test` suite on Node 13.14.0 and Node 22, plus the Worker test job. The WR-1 test is included in `npm test`. The separate Vercel status reported a build-rate-limit failure; no Vercel deployment is required or claimed for this library facade milestone.

## Stop boundary

Stop after WR-1 acceptance and documentation reconciliation. Do not begin WR-2 until the user reviews the facade milestone.


## Completion record

- Implementation head: `ed6985add2ad00cb0356605d8ef9eab7530d8dbe`.
- Draft review PR: [#43](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/43), based on `feat/stx-probe-connectivity-engine` to isolate WR-1 from the existing Lab workstream.
- WR-1 acceptance tests: 10 focused facade cases; full existing test suite and Worker suite passed.
- No merge, production deployment, Tsukiro changes, Worker changes, provider adapter changes, Lab changes, or Android changes.
