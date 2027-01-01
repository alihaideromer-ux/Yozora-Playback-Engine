# Tsukiro shared player UI integration

Tsukiro's watch page owns the surrounding watch experience: title/episode metadata, season and episode selection, navigation, and page layout.

The Yozora Playback Engine owns the reusable player implementation. The Tsukiro adapter in `src/yozora-tsukiro-adapter.js` configures that shared player with Tsukiro's visual profile and interaction conventions (warm grey ArtPlayer theme, title overlay, clock, skip-intro affordance, mobile gestures, and progress callbacks).

## Load order

1. ArtPlayer 5.3.x
2. hls.js 1.5.x
3. `src/core/hls-engine.js`
4. `src/yozora-playback.js`
5. `src/yozora-tsukiro-adapter.js`

Tsukiro should pin all Yozora script and stylesheet URLs to the same Yozora commit SHA. Do not load a moving branch URL in the watch page.

## Ownership contract

- Player rendering, player controls, media lifecycle, HLS track/quality handling, recovery, and shared playback behavior belong to Yozora.
- Watch-page layout, season/episode selectors, page navigation, and title/episode metadata belong to Tsukiro.
- Tsukiro passes a resolved media URL and callbacks into the adapter. It must not instantiate a second ArtPlayer or Hls instance.
- The adapter is a compatibility layer, not a second playback engine.

## API

`new YozoraTsukiroPlayer({ title, autoplay, muted, onTime, onEvent, onState }).mount(container)`

`player.load(source, { progress, sessionId })`

`player.toggle()`

`player.destroy()`

Progress is a fraction from 0 to 1. The adapter converts it to a media-time seek after metadata becomes available.
