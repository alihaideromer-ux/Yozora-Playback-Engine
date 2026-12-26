# Yozora Playback Engine

A reusable browser streaming engine for Yozora, Tsukiro, and future projects. It centralizes multi-provider title discovery, anime identity selection, episode resolution, provider fallback, ArtPlayer, HLS playback, and diagnostics.

## Ownership

- **Consumer apps** own catalogue browsing, app-specific watch UI, the selected catalogue item, episode/season identity, and continue-watching storage.
- **Yozora Stream Orchestrator** owns title discovery across Xanime, AnimeParadise, Kitsu identity mapping and AniList; title identity handoff; provider resolution in the order MegaPlay → Xanime → AnimeParadise; playback-triggered provider fallback; request sequencing; and normalized source output.
- **Yozora Playback SDK** owns ArtPlayer, the video element, hls.js/native HLS playback, quality/audio/subtitle controls, source failover, recovery, and playback diagnostics.
- **Yozora Embed Adapter** classifies supplied HTTP(S) links and prepares either a normalized direct-media source or a provider-hosted iframe configuration. It does not fetch or rewrite third-party embed pages.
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
<script src="src/yozora-stream.js"></script>
<script src="src/core/embed-adapter.js"></script>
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
// Japanese and romaji title searches use the same identity-resolution flow.
await stream.search("鋼の錬金術師");
await stream.search("Hagane no Renkinjutsushi");

// The app lets the user choose the correct result.
stream.select({ id: 5114, malId: 5114, title: "Fullmetal Alchemist", path: "/..." });
await stream.resolve();

// Mode changes and retry use the same selected identity.
stream.setMode("dub");
await stream.resolve();
await stream.resolveAlternate();
```

The orchestrator rejects blank and placeholder titles such as "Unknown anime". Title discovery is Unicode-aware and accepts English, Japanese native, romaji, and alternate/synonym titles. It queries Kitsu identity mapping and AniList alongside Xanime and AnimeParadise, expands identity results into alternate search queries for the streaming catalogues, then merges matches by AniList identity and title aliases. It auto-selects only a unique high-confidence match; ambiguous matches remain available for manual selection. Playback resolution always tries MegaPlay first, then Xanime, then AnimeParadise. MegaPlay has a 35-second budget for its multi-step catalogue lookup, and AnimeParadise has a 35-second budget because its REST resolver requires three sequential API requests. If a provider returns a source but playback later fails (for example, a manifest HTTP 403), forward the SDK's `failover-exhausted` event to `stream.resolveNextProvider()`; the next provider is resolved and loaded automatically. New searches invalidate older in-flight results.

## Embed source adapter

The adapter is deliberately independent of the provider resolver until concrete embed URLs are available. It never guesses hidden media URLs from an iframe page.

```js
var prepared = YozoraEmbedAdapter.prepare(embedUrl, {
  provider: "Embed provider",
  referer: "https://provider.example/"
});

if (prepared.kind === "hls" || prepared.kind === "media") {
  playback.load(prepared.source, { startTime: 0 });
} else if (prepared.kind === "embed") {
  YozoraEmbedAdapter.mountFrame(document.getElementById("player"), prepared);
}
```

- `.m3u8` URLs are classified as HLS; common direct video extensions are classified as media.
- Other valid HTTP(S) URLs are treated as external player pages and mounted in an iframe with fullscreen, autoplay, encrypted-media and picture-in-picture permissions.
- The adapter does not strip advertisements, evade provider access controls, or promise that a provider permits iframe embedding. The provider may reject framing through its own security headers or require cookies/session state.
- Use the standalone [Embed Source Adapter Lab](preview/embed-adapter.html) to inspect sample URLs before adding a provider-specific integration.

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

Each source contains `url` and optional `provider`, `referer`, `proxyBase`, and `subtitles`. The orchestrator returns this shape for Xanime, AnimeParadise, and MegaPlay. The playback SDK handles HLS and proxy playback.

## Development

The browser scripts require no bundler. The test runner uses Node.js built-ins and supports Node 13+.

```sh
npm test
```

## Version

Version `0.6.0` focuses on playback reliability. The embed adapter is currently an isolated feature branch awaiting validation with real provider links. See [CHANGELOG.md](CHANGELOG.md).
