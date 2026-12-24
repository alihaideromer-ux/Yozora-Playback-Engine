# Yozora Playback Engine

A standalone browser playback engine extracted from the working Yozora HLS implementation and shaped into a reusable SDK for Yozora, Tsukiro, and future projects.

## What it provides

- hls.js playback with native HLS fallback.
- Ordered source candidates and automatic failover.
- Quality, audio-track, and subtitle-track controls.
- External subtitle track support.
- Recovery, reload, watchdog, and structured diagnostic events.
- Optional default player UI, or bring your own UI.
- Project-independent source contract.

## Quick start

Load hls.js, then the engine and SDK scripts:

```html
<link rel="stylesheet" href="src/yozora-playback.css">
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js"></script>
<script src="src/core/hls-engine.js"></script>
<script src="src/yozora-playback.js"></script>
<div id="player"></div>
<script>
  var playback = new YozoraPlayback({
    container: document.getElementById("player"),
    proxyBase: "https://YOUR-WORKER.example/proxy/stream",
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

Options include `container`, `video`, `proxyBase`, `ui` (default enabled), `injectStyles` (default enabled), `onEvent`, `onState`, `onLevels`, and `onTracks`.

## Source contract

A source is an object with `url` and optional `provider`, `referer`, `proxyBase`, and `subtitles`. A source's `proxyBase` overrides the instance-level proxy base. If a proxy is configured, the engine appends the encoded upstream URL and optional referer as query parameters.

## Project integration

1. Resolve catalogue identity and episode sources in the host project.
2. Convert provider results into the source contract.
3. Mount the SDK in the host project's player container.
4. Pass source candidates to `load`.
5. Subscribe to events to update the host UI or diagnostics.

See [examples/basic-player](examples/basic-player) and [adapters](adapters).

## Development

The browser SDK itself has no build step and works as classic scripts. The included test runner uses Node.js built-ins and is compatible with Node 13+.

```sh
npm test
```

## Current status

Initial extraction / SDK foundation: `0.1.0`. The engine is based on the proven Yozora implementation; cross-browser and provider-specific behavior should continue to be tested by each consuming project.
