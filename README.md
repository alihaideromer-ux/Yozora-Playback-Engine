# Yozora Playback Engine

A standalone browser playback engine extracted from the working Yozora HLS implementation and shaped into a reusable SDK for Yozora, Tsukiro, and future projects.

## What it provides

- hls.js playback with native HLS fallback.
- Ordered source candidates and automatic failover.
- Quality, audio-track, and subtitle-track controls.
- External subtitle track support.
- Recovery, reload, watchdog, and structured diagnostic events.
- ArtPlayer is the default player UI, with project-level skin and option overrides.
- Headless mode (`ui: false`) for projects that provide their own watch-page interface.
- Project-independent source contract.

## Quick start

Load ArtPlayer, hls.js, the playback core, and then the SDK in this order:

```html
<link rel="stylesheet" href="src/yozora-playback.css">
<script src="https://cdn.jsdelivr.net/npm/artplayer@5.3.0/dist/artplayer.js"></script>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js"></script>
<script src="src/core/hls-engine.js"></script>
<script src="src/yozora-playback.js"></script>
<div id="player"></div>
<script>
  var playback = new YozoraPlayback({
    container: document.getElementById("player"),
    proxyBase: "https://YOUR-WORKER.example/proxy/stream",
    artplayerOptions: { theme: "#e5e5e5", volume: 0.7, setting: true, playbackRate: true, pip: true },
    onEvent: function(type, detail) { console.log(type, detail); },
    onState: function(message, kind) { console.log(kind, message); }
  });
  playback.mount();
  playback.load([
    { url: "https://cdn.example/episode/master.m3u8", provider: "Provider A",
      referer: "https://provider.example/",
      proxyBase: "https://YOUR-WORKER.example/proxy/stream",
      subtitles: [] },
    { url: "https://backup.example/episode/master.m3u8", provider: "Provider B" }
  ], { startTime: 0 });
</script>
```

The SDK does not perform title search or provider scraping. The host project resolves an episode and passes one or more normalized stream sources to the player.

## Public API

- `new YozoraPlayback(options)`
- `mount(container?)`
- `load(sourceOrSources, { startTime? })`
- `setQuality(level)`
- `setAudioTrack(index)`
- `setSubtitleTrack(key)`
- `recover()`
- `reload()`
- `getVideo()`
- `destroy()`

Options include `container`, `proxyBase`, `ui` (ArtPlayer by default; `false` for headless mode), `artplayerOptions`, `injectStyles`, `onEvent`, `onState`, `onLevels`, and `onTracks`. Use `getPlayer()` to access the ArtPlayer instance. When supplying your own video element, set `ui: false`.

## Player customization

Pass supported ArtPlayer options through `artplayerOptions` and use project CSS to create a distinct watch-page skin. The SDK adds engine-backed Quality, Audio, and Subtitles selectors to the ArtPlayer control bar and populates them as stream levels and tracks become available. The host project can also set `ui: false` and build a completely custom interface around `getVideo()` while keeping the same playback core.

## Source contract

A source is an object with `url` and optional `provider`, `referer`, `proxyBase`, and `subtitles`. A source's `proxyBase` overrides the instance-level proxy base. If a proxy is configured, the engine appends the encoded upstream URL and optional referer as query parameters.

## Project integration

1. Resolve catalogue identity and episode sources in the host project.
2. Convert provider results into the source contract.
3. Mount the SDK in the host project's player container.
4. Customize ArtPlayer through `artplayerOptions` and project CSS, or use `ui: false` for a fully custom UI.
5. Pass source candidates to `load`.
5. Subscribe to events to update the host UI or diagnostics.

See [examples/basic-player](examples/basic-player) and [adapters](adapters).

## Player customization studio

Open [`examples/customization-studio`](examples/customization-studio) to preview the default ArtPlayer adapter and experiment with the accent color, corner radius, volume, settings, playback speed, PiP, fullscreen options, and a test HLS source. The studio is a browser-only demo and does not require a build step.

## Development

The browser SDK itself has no build step and works as classic scripts. The included test runner uses Node.js built-ins and is compatible with Node 13+.

```sh
npm test
```

## Current status

Version `0.2.0`: ArtPlayer is the default UI adapter. The playback core remains separate and continues to own HLS loading, proxy handling, failover, recovery, and diagnostics. The engine is based on the proven Yozora implementation; cross-browser and provider-specific behavior should continue to be tested by each consuming project.
