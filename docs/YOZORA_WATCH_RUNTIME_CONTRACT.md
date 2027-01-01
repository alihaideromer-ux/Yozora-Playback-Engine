# Yozora Watch Runtime — Public Integration Contract

**Status:** WR-1 facade and WR-2 Runtime UI implemented on this branch; WR-2 browser acceptance pending; WR-3 release pipeline implemented on its dependent draft PR  
**Date:** 2027-01-01  
**Branch:** `feat/yozora-watch-runtime-contract-v1`  
**Consumer:** Tsukiro (first host), future consumer applications

## 1. Purpose

Yozora currently exposes separate Stream Orchestrator and Playback SDK APIs. That separation is useful internally, but a consumer's Watch Page still has to compose provider search, provider selection, mode controls, playback, track controls, diagnostics and lifecycle.

This contract introduces a single Yozora-owned **Watch Runtime** boundary so consumer applications do not need Watch Page changes for each new provider or watch-related feature.

The Runtime is a consumer-facing composition layer. It wraps existing Engine capabilities; it does not replace or duplicate provider adapters, stream orchestration, HLS playback, or the HLS Proxy Worker.

## 2. Current implementation baseline

At the Yozora integration baseline inspected on 2027-01-01:
- `src/yozora-stream.js` exposes `YozoraStreamOrchestrator` for title discovery, selection, provider resolution, fallback and provider health/capability access.
- `src/yozora-playback.js` exposes `YozoraPlayback` for player mounting, source loading, quality/audio/subtitle controls, recovery, reload, video/player access and lifecycle.
- `src/core/hls-engine.js` implements the lower-level HLS/native playback behavior.
- `workers/yozora-proxy` contains provider extraction and proxy delivery.
- The HLS Lab contains provider investigation and evidence/intelligence workflows.

The current public integration guide still asks consumers to instantiate and coordinate the Orchestrator and Playback SDK and build their own title-match/source/control UI. There is no single public Watch Runtime API or runtime release manifest yet.

## 3. Ownership

- **Watch Runtime:** consumer-facing watch UI, composition, lifecycle, normalized host events, capability presentation and compatibility negotiation.
- **Stream Orchestrator:** title discovery, identity handoff, provider resolution, provider-level fallback, provider health and source normalization.
- **Playback SDK / HLS core:** player lifecycle, HLS/native playback, quality/audio/subtitle tracks, source failover and recovery.
- **Proxy Worker:** upstream provider requests/extraction, proxy policy, playlist rewriting and media delivery.
- **Lab:** captured evidence, provider investigation, intelligence and validation. Lab is not a runtime dependency for ordinary playback.
- **Consumer host:** catalogue identity, episode navigation, durable watch progress, application shell and account-level concerns.

The Runtime may consume promoted, versioned provider capabilities from Engine/registry interfaces. It must not read Lab IndexedDB or depend on Lab UI modules.

## 4. Proposed public API

Proposed browser-global API for the current plain HTML/CSS/JavaScript consumers:

```js
var runtime = await window.YozoraWatchRuntime.mount({
  target: document.getElementById('yozora-watch-root'),
  context: {
    contractVersion: 1,
    media: {
      title: 'Example title',
      seriesId: 'host-series-id',
      episodeId: 'host-episode-id',
      season: 1,
      episode: 1,
      episodeTitle: 'Episode 1',
      poster: '',
      identities: { anilistId: null, malId: null, tmdbId: null }
    },
    playback: { resumeAt: 0 }
  },
  onEvent: function (event) {}
});

runtime.updateContext(nextContext);
runtime.destroy();
```

This API is implemented by the Yozora Watch Runtime. The consumer host must use the versioned release loader and follow the host/runtime ownership boundary below.

### Required lifecycle
- `mount(options)` validates host contract and target, negotiates compatibility, initializes UI and returns a Promise for a runtime instance. The release loader supplies Yozora-owned Worker/proxy configuration from the channel pointer; hosts do not supply provider or proxy routing.
- `updateContext(context)` changes episode/media context without leaking state from the previous episode.
- `destroy()` aborts in-flight work, tears down player/listeners/timers and releases DOM resources.
- `getRuntimeInfo()` returns runtime version, host contract version and Engine compatibility information.
- Mounting twice into the same target must not create duplicate players or listeners.

### Host context
The host provides only catalogue/application-owned information:
- Stable series and episode IDs.
- Display title, episode title, season/episode numbers and poster.
- Optional AniList/MAL/TMDB identity values.
- Resume position and explicitly supported preferences.
- Contract version.

The host does not provide provider order, provider names, provider URLs, resolver paths, proxy URLs, signed stream URLs or provider-specific switches. Worker/proxy endpoints are resolved from the Yozora-controlled channel configuration by the release loader; consumer hosts must not supply them.

### Host events
Initial normalized event vocabulary:
- `runtime.ready`
- `runtime.error`
- `playback.started`
- `playback.progress`
- `playback.resume-applied` (signals that the host-provided resume position was successfully restored)
- `playback.ended`
- `episode.navigation-requested`
- `diagnostic.summary`

Events include `eventVersion`, `sessionId`, `media.seriesId`, `media.episodeId`, `occurredAt` and event-specific safe data.

Progress events must be throttled/coalesced (initial target: no more frequently than every five seconds, plus pause/ended/pagehide checkpoints). Runtime must not write the host's durable Continue Watching store itself.

Raw source URLs, query values, signed tokens, cookies, authorization headers and raw upstream response bodies are prohibited in host events. Diagnostic summaries must be sanitized and consent-aware.

## 5. Runtime release manifest

The Runtime is released independently from consumer apps. A stable host bootstrap resolves a release manifest similar to:

```json
{
  "manifestVersion": 1,
  "channel": "stable",
  "runtime": {
    "version": "1.0.0",
    "entry": "https://runtime.yozora.example/releases/1.0.0/watch-runtime.js",
    "style": "https://runtime.yozora.example/releases/1.0.0/watch-runtime.css",
    "integrity": {
      "entry": "sha384-...",
      "style": "sha384-..."
    }
  },
  "hostContract": { "min": 1, "max": 1 },
  "engineCompatibility": { "min": "0.6.0", "maxExclusive": "1.0.0" },
  "fallbackVersion": "0.9.4"
}
```

Illustrative schema only. Actual hostnames, integrity values and versions must be generated by release tooling, never copied from this example.

Requirements:
- Immutable, content-addressed or versioned release assets.
- Manifest points only to Yozora-controlled, allowlisted origins.
- SRI or equivalent integrity verification for script and stylesheet.
- Explicit host contract and Engine compatibility ranges.
- Stable and staging channels.
- Last-known-good fallback version.
- Manifest rollback without changing consumer app code.
- No eval or execution of downloaded text.
- CORS, CSP, cache headers and failure behavior documented.
- If manifest/network/compatibility checks fail, use the pinned fallback or show a controlled unavailable state; do not partially initialize.

The manifest must not be used to deliver arbitrary third-party scripts. ArtPlayer/hls.js dependencies must be bundled or separately pinned and integrity-checked.

## 6. Provider and feature extensibility

### New provider
A provider is implemented and validated in Lab/Engine/Worker. The Runtime discovers it through a normalized provider/capability interface. Provider-specific extraction and URLs never enter consumer repositories.

A provider addition should not require a host contract change. Runtime may update presentation only when new generic capabilities need UI representation.

### New watch feature
A new watch-related capability is implemented in Runtime and, where necessary, Engine. It is delivered as a new Runtime release through the manifest. If the existing host context/events are sufficient, consumer apps remain unchanged.

A host contract version change is reserved for genuinely new host-owned context or host actions. Prefer additive optional fields/events and explicit negotiation.

## 7. Internal composition

The first Runtime implementation should compose, not rewrite:
1. Existing `YozoraStreamOrchestrator`.
2. Existing `YozoraPlayback`.
3. Existing provider health/capability and source-health interfaces.
4. Existing normalized source and Worker contracts.

The Runtime takes ownership of the watch UI currently assembled by Tsukiro: title matching where needed, Sub/Dub, source selection, retry/next provider, player and tracks, playback status and diagnostics. Tsukiro retains route parsing, catalogue identity, episode navigation policy and durable progress storage.

The Runtime should expose generic extension points for capability-driven controls rather than hardcoding one UI branch per provider. Unknown optional capabilities must be safely ignored while preserving core playback.

## 8. Compatibility and testing

Required tests:
- Contract schema validation for valid, missing, malformed and future optional context fields.
- Runtime mount/update/destroy lifecycle and repeated mount protection.
- Host event schema and progress throttling.
- Provider registry additions do not require consumer changes.
- Runtime compatibility checks against supported Engine versions.
- Manifest schema, origin allowlist, integrity validation and fallback behavior.
- Two or more Runtime releases against the same unchanged Tsukiro host fixture.
- End-to-end staging tests for title identity, provider resolution, Sub/Dub, source fallback, HLS playback, quality/audio/subtitles, resume/progress, episode navigation and diagnostics.
- Rollback from a deliberately failing staging Runtime release.

Node 13.14 compatibility must be retained for the existing Engine test baseline unless the project explicitly changes its supported runtime policy.

## 9. Implementation milestones

- **WR-0 — Contract:** formalize API, context/event schemas, manifest, compatibility and security rules. (This document.)
- **WR-1 — Facade:** implemented on this branch in `src/yozora-watch-runtime.js`; 10 focused facade cases cover mount, contract validation, event privacy, progress throttling, context replacement and destroy. Full CI passed on Node 13.14.0 and Node 22, including the Worker suite (run 53046445302).
- **WR-2 — Runtime UI:** implemented on this branch in `src/yozora-watch-ui.js`; Runtime owns title/episode display, embedded player region, Sub/Dub, provider selection, title discovery/match selection, retry/alternate provider, status/error states and episode-navigation requests. Host retains route changes and durable progress storage. UI tests are included in `npm test`; stale asynchronous results are invalidated across episode changes, and controls are locked during active operations. Browser fixture verification remains a required acceptance step.
- **WR-3 — Release system:** implemented in dependent draft PR #44: immutable runtime assets, manifest channels, SRI integrity metadata, staging/stable distribution Worker and controlled promotion/rollback tooling. No release or deployment has been performed.
- **WR-4 — Tsukiro adapter:** add a minimal bootstrap and context/event adapter; remove duplicated provider/player orchestration from Tsukiro only after staging acceptance.
- **WR-5 — Compatibility gate:** CI verifies the unchanged Tsukiro host against supported Runtime releases.

WR-1 and WR-2 do not authorize a production release or consumer migration. Tsukiro remains unchanged.

## 10. Acceptance criteria

- New providers can be enabled through Engine/registry release without editing consumer Watch Pages.
- New watch UI features can be released through Runtime without editing consumer Watch Pages.
- A consumer only needs a mount point, versioned context and normalized event handler.
- Runtime upgrades and rollbacks are independent of consumer deployment.
- Existing Orchestrator and Playback SDK behavior is reused and regression-tested.
- No Lab IndexedDB/UI dependency exists in ordinary playback.
- No secrets or signed media URLs cross the host event boundary.

## Related Tsukiro host architecture

Tsukiro's corresponding host ownership, migration sequence and acceptance criteria live in its repository:
`docs/YOZORA-WATCH-RUNTIME-ARCHITECTURE.md`.

## WR-1 implementation notes

- Script is a classic browser global and must load after `YozoraStreamOrchestrator`, `YozoraPlayback`, and their HLS/player dependencies.
- `mount` requires `target`, `workerBase`, and host `context`. `workerBase` is Yozora-owned deployment configuration, not host-provided provider data.
- Host media context requires `title`, `seriesId`, and `episodeId`; optional season/episode labels and AniList/MAL/TMDB identities are normalized.
- The host event channel emits safe envelopes and does not forward raw source URLs, query values, cookies, authorization headers, or upstream response bodies.
- Discovery results returned by the facade are summaries; internal provider identifiers are retained inside the runtime for selection/resolution.
- Progress emits at most once per five seconds during playback, with pause/ended/pagehide checkpoints. Tsukiro remains responsible for durable progress persistence.
- Repeated mount into the same target reuses the existing runtime. Context changes cancel old orchestration, tear down the old player, and ignore callbacks from the previous generation.
- Current facade API includes `search`, `selectResult`, `resolve`, `resolveNextProvider`, `resolveProvider`, `setMode`, quality/audio/subtitle controls, recovery, and reload. These are orchestration controls for the forthcoming Runtime-owned UI, not a requirement for Tsukiro to recreate those controls.
- WR-1 did not include a visual watch UI or independent release distribution. WR-2 adds the Runtime-owned UI; WR-3 adds immutable versioned assets, manifests, SRI, stable/staging channel pointers and fallback. Tsukiro bootstrap migration remains WR-4.

## WR-2 concurrency hardening (2027-01-01)

- Pending UI operations are invalidated when the episode/media context changes; late discovery and resolution completions cannot overwrite the new episode's UI state.
- Runtime UI action controls are disabled during an active operation to prevent overlapping search/provider/mode/navigation actions.
- Regression coverage added for stale discovery responses and busy-state control locking.
- GitHub Actions run [53051175988](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53051175988) passed on commit `4bb02ebbbe9e5341e543ee4cb72c1ebdb55faa21`.
- Live browser acceptance remains pending; this source-level CI result does not substitute for playback verification in the host fixture.

## WR-3 release distribution

The independent release loader, immutable versioned assets, SHA-384 integrity manifest, stable/staging channel pointers and last-known-good fallback are implemented in the dependent WR-3 draft PR. The loader validates HTTPS same-origin asset paths, host contract compatibility and Engine compatibility before mounting the Runtime. The dedicated distribution Worker is separate from the HLS Proxy Worker. No Cloudflare deployment, channel promotion, Tsukiro migration or production release is performed by this implementation.
