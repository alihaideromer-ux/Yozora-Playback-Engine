# Yozora Playback Engine

A reusable browser streaming engine for Yozora, Tsukiro, and future projects. It centralizes multi-provider title discovery, anime identity selection, episode resolution, provider fallback, ArtPlayer, HLS playback, and diagnostics.

## Ownership

- **Consumer apps** own catalogue browsing, app-specific watch UI, the selected catalogue item, episode/season identity, and continue-watching storage.
- **Yozora Stream Orchestrator** owns title discovery across Xanime, AnimeParadise, Kitsu identity mapping and AniList; title identity handoff; provider resolution in the order MegaPlay → Xanime → AnimeParadise; playback-triggered provider fallback; request sequencing; and normalized source output.
- **Yozora Playback SDK** owns ArtPlayer, the video element, hls.js/native HLS playback, quality/audio/subtitle controls, source failover, recovery, playback diagnostics, and provider-independent playback-position persistence. The consumer supplies a stable series/season/episode `sessionId`; the SDK stores timestamps separately from expiring provider URLs.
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
    playback.load(sources, { startTime: detail.resumeAt, sessionId: detail.sessionId });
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

The orchestrator rejects blank and placeholder titles such as "Unknown anime". Title discovery queries Xanime, AnimeParadise, Kitsu identity mapping and AniList concurrently, ranks and deduplicates matches, and auto-selects only a unique high-confidence match; ambiguous matches remain available for manual selection. Playback resolution follows MegaPlay → Xanime → AnimeParadise, while the provider-health circuit breaker temporarily skips providers that are repeatedly failing. MegaPlay has a 35-second budget for its multi-step catalogue lookup, and AnimeParadise has a 35-second budget because its REST resolver requires three sequential API requests. If a provider returns a source but playback later fails, report the failure and advance: `stream.reportPlaybackFailure(stream.getCurrentProvider(), error); await stream.resolveNextProvider('playback source candidates exhausted');`. On confirmed playback, call `stream.reportPlaybackSuccess(stream.getCurrentProvider())`. `stream.getProviderHealth()` returns each provider's status, consecutive failures, and cooldown. The registry persists in local storage when available, expires old records, and can be reset with `stream.providerHealth.reset()`. New searches invalidate older in-flight results.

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

Playback position sessions:
- Pass the orchestrator's stable `detail.sessionId` to `playback.load(sources, { sessionId: detail.sessionId })`.
- The SDK stores periodic timestamps in browser storage under a media-and-episode-scoped key, independent of provider/source URL.
- On a new provider load or page re-entry, the SDK uses the saved position unless an explicit positive `startTime` is supplied, then applies the seek when media metadata is ready and the target is seekable.
- Sessions expire after 30 days by default and are cleared at 92% completion. Override `sessionTtlMs` or `sessionKey` in player options if needed.

Public API:
- `new YozoraPlayback(options)`
- `setSessionId(sessionId)`, `readPlaybackSession()`, `savePlaybackSession(force?)`, `clearPlaybackSession()`
- `mount(container?)`
- `load(sourceOrSources, { startTime? })`
- `setQuality(level)`, `setAudioTrack(index)`, `setSubtitleTrack(key)`
- `recover()`, `reload()`, `getVideo()`, `getPlayer()`, `destroy()`

ArtPlayer is the default UI. Use `ui: false` for a project-owned interface. When attaching progress listeners, call `getVideo()` only after `mount()`, and check that it returned a video element.

## Normalized source contract

Each source contains `url` and optional `provider`, `referer`, `proxyBase`, and `subtitles`. The orchestrator returns this shape for Xanime, AnimeParadise, and MegaPlay. The playback SDK handles HLS and proxy playback.

## Development

The browser scripts require no bundler. The test runner uses Node.js built-ins and supports Node 13+.

```sh
npm test
```

## Version

Version `0.6.0` focuses on playback reliability: provider resolver cleanup, media-network and watchdog failover, stale subtitle request protection, and expanded regression coverage. See [CHANGELOG.md](CHANGELOG.md).
