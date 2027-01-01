# Yozora Playback Engine

A reusable browser streaming engine for Yozora, Tsukiro, and future projects. It centralizes multi-provider title discovery, anime identity selection, episode resolution, provider fallback, ArtPlayer, HLS playback, and diagnostics.

## Ownership

- **Consumer apps** own catalogue browsing, app-specific watch UI, the selected catalogue item, episode/season identity, and continue-watching storage.
- **Yozora Stream Orchestrator** owns title discovery across Xanime, AnimeParadise, Kitsu identity mapping and AniList; title identity handoff; provider resolution in the order MegaPlay → Xanime → AnimeParadise; playback-triggered provider fallback; request sequencing; and normalized source output.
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

The orchestrator rejects blank and placeholder titles such as "Unknown anime". Title discovery is Unicode-aware and accepts English, Japanese native, romaji, and alternate/synonym titles. It queries Xanime, AnimeParadise, Kitsu identity mapping and AniList concurrently. The first useful result is returned immediately while remaining sources continue in the background and progressively refresh onResults; the default search() promise therefore may return partial:true and pending:true. Completed results are cached in memory for 10 minutes (empty results for up to 60 seconds), with a bounded cache. If initial provider matches are weak or empty, identity aliases are expanded into a small second-pass catalogue search. Matches are merged by AniList/MAL identity and title aliases. Auto-selection waits for the complete search and only selects a unique high-confidence match; use await stream.search(title, { waitForAll: true }) when a definitive result is required. Ambiguous matches remain available for manual selection. Playback resolution always tries MegaPlay first, then Xanime, then AnimeParadise. MegaPlay has a 35-second budget for its multi-step catalogue lookup, and AnimeParadise has a 35-second budget because its REST resolver requires three sequential API requests. If a provider returns a source but playback later fails (for example, a manifest HTTP 403), forward the SDK's `failover-exhausted` event to `stream.resolveNextProvider()`; the next provider is resolved and loaded automatically. New searches invalidate older in-flight results.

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

Version `0.6.0` focuses on playback reliability: provider resolver cleanup, media-network and watchdog failover, stale subtitle request protection, and expanded regression coverage. See [CHANGELOG.md](CHANGELOG.md).


## AniZip ID-mapping experiment

The isolated `feature/anizip-id-mapping-test-v1` branch adds an optional live contract probe for the public AniZip mapping endpoint. It checks the response shape and confirms that at least one cross-database ID is returned without changing the orchestrator or playback-provider flow.

Run with Node.js 13+:

```sh
npm run test:anizip
```

The default probe uses AniList ID `21`. Supply another AniList ID as an argument:

```sh
node tests/anizip-mapping.test.cjs 166240
```

This is an opt-in network test; it is deliberately excluded from `npm test` so offline regression tests remain deterministic. The experiment is a first step toward deciding whether AniZip should enrich Yozora's canonical identity with MAL, AniDB, Kitsu, TVDB/TMDB/IMDb IDs and episode metadata. No production lookup behavior is changed in this branch.


## AniZip identity resolver experiment

The isolated `src/identity/anizip-resolver.js` module resolves a known AniList ID through AniZip and returns a normalized identity object:

- `anilistId` and `malId` convenience fields;
- the complete cross-database ID map in `ids` (including AniDB, Kitsu, TVDB, TMDB, IMDb and other fields returned by AniZip);
- multilingual `titles` and episode metadata in `episodes`;
- the original response in `raw` so no upstream fields are discarded.

The adapter is now loaded before the Stream Orchestrator. When available, the orchestrator enriches a selected title with AniZip IDs, multilingual titles, and episode metadata immediately before provider resolution. AniZip enrichment is enabled by default on this experiment branch and can be disabled with `aniZip: false`, or replaced with an injected `identityResolver`. Enrichment errors are logged and playback continues using the existing identity. Provider order and provider-specific IDs remain unchanged. The default offline `npm test` suite includes mocked resolver and orchestrator integration tests; `npm run test:anizip` remains the separate live API probe.

Browser use: load `src/identity/anizip-resolver.js` before `src/yozora-stream.js`. The orchestrator detects the global resolver automatically. The endpoint can be overridden with the resolver's `endpoint` option when routing through a future Worker adapter. Tests and host applications can inject a resolver through the `identityResolver` option.
