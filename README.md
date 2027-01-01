# Yozora Playback Engine

A reusable browser streaming engine for Yozora, Tsukiro, and future projects. It centralizes multi-provider title discovery, anime identity selection, episode resolution, provider fallback, ArtPlayer, HLS playback, and diagnostics.

## Ownership

- **Consumer apps** own catalogue browsing, app-specific watch UI, the selected catalogue item, episode/season identity, and continue-watching storage.
- **Yozora Stream Orchestrator** owns title discovery across Xanime, AnimeParadise, Kitsu identity mapping and AniList; title identity handoff; provider resolution in the order MegaPlay → Xanime → AnimeDunya → AnimeGG → AniZone → AnimeParadise; playback-triggered provider fallback; request sequencing; and normalized source output.
- **Yozora Playback SDK** owns ArtPlayer, the video element, hls.js/native HLS playback, quality/audio/subtitle controls, source failover, recovery, and playback diagnostics.
- **Yozora HLS Proxy Worker** owns upstream provider requests, provider extraction, playlist rewriting, host policy, and stream proxying.

Consumer apps should not reimplement provider search or fallback logic. They pass the user's search query and selected catalogue identity to the orchestrator, then load the normalized sources through the playback SDK.

## Script loading

Load scripts in this order:

```html
<link rel="stylesheet" href="src/yozora-playback.css">
<script src="https://cdn.jsdelivr.net/npm/artplayer@5.3.0/dist/artplayer.js"></script>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js"></script>
<script src="src/core/hls-engine.js"></script>
<script src="src/yozora-playback.js"></script>
<script src="src/provider-health.js"></script>
<script src="src/identity/anizip-resolver.js"></script>
<script src="src/yozora-stream.js"></script>
```

## Stream orchestration

```js
var stream = new YozoraStreamOrchestrator({
  workerBase: "https://YOUR-WORKER.example",
  episode: 1,
  mode: "sub",
  resumeAt: 0,
  onState: function(message, kind) { console.log(kind, message); },
  onLog: function(message) { console.log(message); },
  onResults: function(items, query) { /* render title matches */ },
  onSelected: function(item) { /* update selected-title UI */ },
  onSources: function(sources, detail) {
    playback.load(sources, { startTime: detail.resumeAt });
  },
  onError: function(error) { console.error(error); }
});

// Search the title index and choose the correct result. MegaPlay is first for playback.
await stream.search("Fullmetal Alchemist");

// The app lets the user choose the correct result.
stream.select({ id: 5114, malId: 5114, title: "Fullmetal Alchemist", path: "/..." });
await stream.resolve();

// Mode changes and retry use the same selected identity.
stream.setMode("dub");
await stream.resolve();
await stream.resolveAlternate();
```

The orchestrator rejects blank and placeholder titles such as "Unknown anime". Title discovery queries Xanime, AnimeParadise, Kitsu identity mapping and AniList concurrently, ranks and deduplicates matches, and auto-selects only a unique high-confidence match; ambiguous matches remain available for manual selection. Playback resolution follows MegaPlay → Xanime → AnimeDunya → AnimeGG → AniZone → AnimeParadise, while the provider-health circuit breaker temporarily skips providers that are repeatedly failing. MegaPlay has a 35-second budget for its multi-step catalogue lookup, and AnimeParadise has a 35-second budget because its REST resolver requires three sequential API requests. If a provider returns a source but playback later fails, report the failure and advance: `stream.reportPlaybackFailure(stream.getCurrentProvider(), error); await stream.resolveNextProvider('playback source candidates exhausted');`. On confirmed playback, call `stream.reportPlaybackSuccess(stream.getCurrentProvider())`. `stream.getProviderHealth()` returns each provider's status, consecutive failures, and cooldown. The registry persists in local storage when available, expires old records, and can be reset with `stream.providerHealth.reset()`. New searches invalidate older in-flight results.

## Canonical identity

Title discovery candidates now receive a provisional canonical identity as soon as their first source result is normalized. When catalogue and identity sources merge the same anime, their external IDs, aliases, and provider-specific IDs accumulate on that candidate; AniZip later enriches the same record after selection. Consumers can therefore read one identity shape before and after playback resolution, while provider adapters still decide which fields each provider receives.

The orchestrator exposes the normalized cross-database identity independently of any provider request:

- `stream.getCanonicalIdentity(item)` returns a candidate's canonical identity before selection when passed a discovery result; omit `item` after selection to read the active title.
- `stream.getProviderIdentity(provider, item)` projects either a discovery candidate or the active title through the provider's allow-listed adapter and reports missing required fields.
- The same candidate identity is carried through `onResults`, `select()`, and `onSelected`; catalogue and watch-page consumers do not need to reconstruct IDs during handoff.
- `stream.getIdentityCacheStats()` reports AniZip cache usage; `stream.clearIdentityCache()` clears all cached mappings, while `stream.clearIdentityCache(anilistId)` clears one mapping.
- Playback-session persistence stores the canonical identity, external IDs, aliases, provider IDs, and AniZip resolution state. Restore reuses that identity and resolves fresh stream URLs; expiring media URLs are never persisted.

AniZip enriches the Yozora identity registry. Consumers should read the canonical record or request a provider projection rather than calling AniZip or constructing provider-specific ID payloads themselves. The provider adapter allow-lists remain the contract boundary.

## Provider health and circuit breaker

The health registry distinguishes `healthy`, `degraded`, `open`, `blocked`, `rate-limited`, and `half-open`. Three consecutive ordinary failures open a circuit; cooldown grows exponentially up to 15 minutes. HTTP 401/403/410 responses receive a 5-minute blocked cooldown, and HTTP 429 receives a 2-minute rate-limit cooldown. Expired circuits become half-open and are retried. If every remaining provider is cooling down, orchestration returns a retryable error instead of hammering upstreams. Resolution success is recorded separately from playback success, so apps can feed actual player outcomes back into the registry.\n\nThe registry is instance-local with optional local-storage persistence. It does not change provider order or remove any provider; it only avoids repeatedly hitting unhealthy routes.

## Playback SDK

```js
var playback = new YozoraPlayback({
  container: document.getElementById("player"),
  proxyBase: "https://YOUR-WORKER.example/proxy/stream",
  artplayerOptions: { theme: "#e5e5e5", volume: 0.7, setting: true, playbackRate: true, pip: true },
  onEvent: function(type, detail) { console.log(type, detail); },
  onState: function(message, kind) { console.log(kind, message); }
});
playback.mount();
```

Public API:
- `new YozoraPlayback(options)`
- `mount(container?)`
- `load(sourceOrSources, { startTime? })`
- `setQuality(level)`, `setAudioTrack(index)`, `setSubtitleTrack(key)`
- `recover()`, `reload()`, `getVideo()`, `getPlayer()`, `destroy()`

ArtPlayer is the default UI. Use `ui: false` for a project-owned interface. When attaching progress listeners, call `getVideo()` only after `mount()`, and check that it returned a video element.

## Normalized source contract

Each source contains `url` and optional `provider`, `referer`, `proxyBase`, and `subtitles`. The orchestrator returns this shape for MegaPlay, Xanime, AnimeDunya, AnimeGG, AniZone, and AnimeParadise. The playback SDK handles HLS and proxy playback.

## HLS Lab and Worker development

The HLS Lab, provider adapters, identity mapping, provider health, playback orchestration, and proxy Worker are developed and validated in this repository. The Cloudflare Worker source lives in `workers/yozora-proxy`; it is not owned by a consumer app.

Use the lab to investigate a provider, capture its request/response behavior, implement an isolated adapter, test title/episode identity, validate source type and subtitles, then verify manifest and segment delivery through the Worker. Only after those checks pass should a provider be enabled in the shared fallback order. Consumer apps such as Tsukiro should consume the stable Yozora engine and Worker API, not host provider-specific extraction code.

Engine tests run on Node 13.14.0 and Node 22. Worker tests run separately on Node 22:

```sh
npm test
npm test --prefix workers/yozora-proxy
```

Staging deployments are manual and must preserve existing bindings and routes. Do not deploy to production as part of provider development.

## Version

Version `0.6.0` focuses on playback reliability: provider resolver cleanup, media-network and watchdog failover, stale subtitle request protection, and expanded regression coverage. See [CHANGELOG.md](CHANGELOG.md).


## Canonical anime identity and provider adapters

Yozora owns the canonical identity contract; AniZip is an upstream mapping source, not the schema consumed directly by every provider. The resolver exports `normalizeCanonicalIdentity()` and `projectProviderIdentity(provider, selected)`. The canonical record keeps typed cross-database IDs, multilingual titles and aliases, episode metadata, provider-specific IDs, provenance, and a stable key (`anilist:<id>` when AniList is available, otherwise `mal:<id>`).

Provider projections are deliberately allow-listed and report missing required fields without mutating the selected title:
- MegaPlay: title is required; AniList and MAL IDs are accepted when available, with title lookup as fallback.
- Xanime: title and AniList ID are required at the provider request; MAL ID and selected series path are optional enrichments.
- AnimeDunya: MAL ID is required; an AniList-only selection is first mapped to MAL.
- AnimeGG: title is required; its provider-specific series ID is an optional fast path.
- AniZone: title is required; AniList ID and its provider-specific series ID are optional lookup hints.
- AnimeParadise: title is required; its provider-specific series ID is an optional fast path.

Identity lookups are cached by AniList ID in a bounded cache (24-hour default TTL, 250-entry default limit), persisted through the configured storage when available, and concurrent requests for the same ID share one network request. The cache can be inspected with `stream.getIdentityCacheStats()` and cleared with `stream.clearIdentityCache()` or `stream.clearIdentityCache(anilistId)`. Pass `identityStorage`, `identityCacheTtlMs`, `identityCacheLimit`, or `identityCacheStorageKey` to configure it. The orchestrator enriches the complete cross-database identity even when a MAL ID is already present; existing selected IDs are preserved if AniZip omits them.

These projections describe the current orchestrator/Worker request contracts. They do not imply that every provider requires every field to be present; existing provider fallback behavior remains in charge. Unrecognized external IDs stay in the canonical record and are never sprayed into provider requests. Episode metadata is retained as identity context; the user's selected episode remains authoritative.

## AniZip identity enrichment experiment

The current provider-platform experiment loads `src/identity/anizip-resolver.js` before the Stream Orchestrator. When a selected title has an AniList ID, AniZip is queried before provider fallback to complete the cross-database identity even if a MAL ID is already known. Existing selected IDs are preserved when AniZip omits them. Provider adapters project only the identifiers accepted by their current contracts; AniZip's other IDs, multilingual titles, and episode metadata remain available in the canonical identity.

Current Worker contracts do not consume AniDB, Kitsu, TMDB, TVDB, or IMDb IDs directly. Those values are preserved, not sent to providers that do not accept them. AniZip episode metadata is informational in this experiment and never changes the user's selected episode number. Existing provider-specific IDs and the provider order remain unchanged. Set `aniZip: false` to disable enrichment, or inject an `identityResolver` for tests and host integrations.

The default offline suite covers the resolver and the current MegaPlay Worker query contract. The separate live AniZip mapping probe runs on Node 22 in CI and can also be invoked with `npm run test:anizip`.
