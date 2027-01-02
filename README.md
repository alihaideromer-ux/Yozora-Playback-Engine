# Yozora Playback Engine

A reusable browser streaming engine for Yozora, Tsukiro, and future projects. It centralizes multi-provider title discovery, anime identity selection, episode resolution, provider fallback, ArtPlayer, HLS playback, and diagnostics.

## Ownership

- **Consumer apps** own catalogue browsing, app-specific watch UI, the selected catalogue item, episode/season identity, and continue-watching storage.
- **Yozora Stream Orchestrator** owns title discovery through the retained Xanime catalogue adapter plus Kitsu identity mapping; title identity handoff; automatic provider resolution in the order MegaPlay → Xanime → AnimeDunya → MegaVid; playback-triggered provider fallback; request sequencing; and normalized source output. AnimeGG, AniZone, and AnimeParadise remain available for direct Lab investigation but are parked from automatic discovery and fallback while unreliable.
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

The orchestrator rejects blank and placeholder titles such as "Unknown anime". Automatic title discovery queries the Xanime catalogue and Kitsu identity mapping concurrently, ranks and deduplicates matches, and auto-selects only a unique high-confidence match; ambiguous matches remain available for manual selection. High-confidence canonical identities are persisted in a bounded browser-local cache for 24 hours; repeat automatic playback can reuse the verified identity without repeating catalogue and identity discovery requests. This cache stores title/ID/provider identity metadata only and never stores signed playback URLs. Homepage diagnostics number each actual upstream HTTP attempt separately from internal pipeline status events. AniList is temporarily excluded from automatic discovery while its Worker endpoint returns HTTP 502/manual-block responses; it can be restored after the endpoint is healthy and verified. Automatic playback resolution follows MegaPlay → Xanime → AnimeDunya → MegaVid. AnimeGG, AniZone, and AnimeParadise are excluded from automatic discovery and fallback until their adapters are repaired and live playback is verified; they remain directly selectable for isolated Lab testing. The provider-health circuit breaker continues to manage failures among active automatic providers. MegaPlay has a 35-second budget for its multi-step catalogue lookup; parked provider-specific timeouts remain in their adapters for manual investigation. If a provider returns a source but playback later fails, report the failure and advance: `stream.reportPlaybackFailure(stream.getCurrentProvider(), error); await stream.resolveNextProvider('playback source candidates exhausted');`. On confirmed playback, call `stream.reportPlaybackSuccess(stream.getCurrentProvider())`. `stream.getProviderHealth()` returns each provider's status, consecutive failures, and cooldown. The registry persists in local storage when available, expires old records, and can be reset with `stream.providerHealth.reset()`. New searches invalidate older in-flight results.

## Provider health and circuit breaker

The health registry distinguishes `healthy`, `degraded`, `open`, `blocked`, `rate-limited`, and `half-open`. Three consecutive ordinary failures open a circuit; cooldown grows exponentially up to 15 minutes. HTTP 401/403/410 responses receive a 5-minute blocked cooldown, and HTTP 429 receives a 2-minute rate-limit cooldown. Expired circuits become half-open and are retried. If every remaining provider is cooling down, orchestration returns a retryable error instead of hammering upstreams. Resolution success is recorded separately from playback success, so apps can feed actual player outcomes back into the registry.\n\nThe registry is instance-local with optional local-storage persistence. It does not promote unreliable providers into automatic fallback. AnimeGG, AniZone, and AnimeParadise are currently parked from automatic routing while remaining available for direct adapter testing.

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
- `getSkipInterval("intro" | "outro")` to inspect the active source's skip interval
- `recover()`, `reload()`, `getVideo()`, `getPlayer()`, `destroy()`

Provider sources may include `intro` and `outro` intervals as `[startSeconds, endSeconds]` or `{ start, end }`. The Worker source normalizer also recognizes these fields inside `skip_data`, `skipData`, `skip`, and `skipTimes`, including clock strings such as `00:01:30`. When playback enters a valid interval, the SDK displays an accessible Skip Intro or Skip Outro control and seeks to the interval end when selected. Missing or invalid metadata leaves the control hidden. The SDK emits `skip-applied` and `skip-error` events. The Stream Orchestrator accepts both `sources: []` and legacy single-source envelopes such as `{ source, tracks, skip_data }` or nested `{ result: { url, intro, outro } }` responses.\n\nArtPlayer is the default UI. Use `ui: false` for a project-owned interface. When attaching progress listeners, call `getVideo()` only after `mount()`, and check that it returned a video element.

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
