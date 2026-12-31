# Integration guide

The playback SDK is deliberately separate from catalogue browsing and provider extraction. Consumer apps own their design, catalogue UI, episode/season presentation, and continue-watching model. The shared Stream Orchestrator owns title discovery, identity handoff, provider resolution, and provider-level fallback. The HLS Proxy Worker owns upstream extraction and media delivery.

## 1. Load the scripts

For a plain HTML/CSS/JS project, include ArtPlayer first, followed by hls.js, the HLS core, and the SDK:

```html
<link rel="stylesheet" href="path/to/src/yozora-playback.css">
<script src="https://cdn.jsdelivr.net/npm/artplayer@5.3.0/dist/artplayer.js"></script>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js"></script>
<script src="path/to/src/core/hls-engine.js"></script>
<script src="path/to/src/yozora-playback.js"></script>
```

## 2. Mount the player

```js
var playback = new YozoraPlayback({
  container: document.getElementById("player"),
  proxyBase: "https://YOUR-WORKER.example/proxy/stream",
  artplayerOptions: {
    theme: "#e5e5e5",
    volume: 0.7,
    setting: true,
    playbackRate: true,
    pip: true,
    fullscreen: true,
    fullscreenWeb: true
  },
  onEvent: function (name, detail) {
    console.log("[playback]", name, detail);
  },
  onState: function (message, kind) {
    console.log("[playback state]", kind, message);
  },
  onLevels: function (levels) {
    // Update a project-owned quality menu if ui:false.
  },
  onTracks: function (tracks) {
    // Update project-owned audio/subtitle menus if ui:false.
  }
});
playback.mount();
```

ArtPlayer is the default UI. Use `artplayerOptions` for per-project controls, theme, settings, and other supported ArtPlayer configuration. The SDK adds Quality, Audio, and Subtitles selectors to ArtPlayer and fills them from the HLS engine callbacks. Use `playback.getPlayer()` to access the ArtPlayer instance.

Set `ui: false` to use a fully project-owned interface. The SDK exposes its video element through `getVideo()` and retains the same playback API. When supplying your own video element with the `video` option, set `ui: false`.

## 3. Normalize provider output

Provider resolvers return provider-specific data. Convert it to this common shape before passing it to the engine:

```js
var sources = providerResponse.sources.map(function (source) {
  return {
    url: source.url,
    provider: "MyProvider",
    referer: source.referer || "https://provider.example/",
    proxyBase: "https://YOUR-WORKER.example/proxy/stream",
    subtitles: source.subtitles || []
  };
});
playback.load(sources, { startTime: savedPosition || 0 });
```

A source can be a URL string or an object. Object properties: `url` (required), `provider`, `referer`, `proxyBase`, and `subtitles`. Each subtitle may be a URL string or an object containing `url`, `lang`, `label`, and `srclang`.

## 4. Use the public controls

```js
playback.setQuality(-1);       // automatic
playback.setAudioTrack(0);
playback.setSubtitleTrack("hls:0");
playback.recover();
playback.reload();
var video = playback.getVideo();
var art = playback.getPlayer(); // ArtPlayer instance, or null in headless mode
playback.destroy();
```

Quality and audio indices are supplied by the engine callbacks. Subtitle keys are `hls:N` for HLS subtitles and `external:N` for external VTT tracks.

## 5. Integration boundaries

- The SDK does not search AniList, Kitsu, Xanime, AnimeParadise, MegaPlay, or any catalogue.
- The SDK does not own continue-watching storage.
- The SDK does not decide which provider is legal, available, or preferred.
- The SDK accepts resolved media URLs and playback metadata from the host app.
- The configured Worker must support the proxy URL format used by the SDK, including any required host allowlist, referer forwarding, manifest rewriting, and segment delivery.

This separation lets a project change its UI or provider resolver without rewriting playback.

## 6. Unified Yozora Watch Runtime (WR-1 / WR-2)

The facade is implemented in `src/yozora-watch-runtime.js` on the `feat/yozora-watch-runtime-contract-v1` branch. Load it after the existing stream orchestrator and playback SDK. It composes those components; it does not replace them.

Required script order: ArtPlayer, hls.js, `src/core/hls-engine.js`, provider capability/health helpers, `src/yozora-stream.js`, `src/yozora-playback.js`, `src/yozora-watch-ui.js`, then `src/yozora-watch-runtime.js`.

Call `YozoraWatchRuntime.mount({ target, workerBase, context, onEvent })`. The required host context has `contractVersion: 1` and `media` fields `title`, `seriesId`, and `episodeId`; optional season/episode labels and AniList/MAL/TMDB identities are normalized. `playback.resumeAt` and `playback.mode` are optional.

The host supplies stable media identity and resume context only. Worker configuration is Yozora-owned. Do not pass provider order, provider URLs, resolver paths, signed stream URLs, or provider-specific extraction options from Tsukiro.

The Runtime owns the watch interface in `src/yozora-watch-ui.js`: title and episode heading, episode navigation requests, embedded player mount, Sub/Dub mode, provider selection, alternate-provider retry, title discovery and match selection, status and error presentation. The initial host title is searched automatically unless `autoSearch:false` is passed. Provider/source URLs and extraction details remain inside Yozora. The facade also exposes `search(query)`, `selectResult(index)`, `resolve()`, `resolveNextProvider()`, `resolveProvider(name)`, `setMode(mode)`, player track/quality controls, `recover()`, `reload()`, `requestEpisodeNavigation(direction)`, `updateContext(context)`, `getRuntimeInfo()`, and `destroy()`. Discovery summaries do not expose provider-internal IDs. Source URLs and sensitive query values are not forwarded in host events.

WR-2 adds the Yozora-owned watch UI while preserving the host contract. The Runtime emits `episode.navigation-requested`; the host remains responsible for route changes and durable watch-progress storage. Independently versioned release assets and a manifest loader are WR-3; Tsukiro's minimal bootstrap migration is WR-4. Do not migrate Tsukiro before WR-2 and WR-3 acceptance.