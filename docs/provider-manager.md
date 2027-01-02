# Provider Manager

## Purpose
The STX Lab Provider Manager controls runtime provider participation without editing the resolver source for routine ordering and enablement changes.

## Configuration
- `enabled`: provider is available to automatic runtime lookup.
- `streamLookup`: provider participates in the automatic stream-resolution chain.
- `priority`: relative position in the configured provider order.
- Settings are stored under `yozora_provider_runtime_config_v1` in browser localStorage for the preview origin.
- The player reloads the saved configuration when a new resolution starts. Settings do not alter provider adapter code or capability declarations.

## Default policy
MegaPlay, Xanime, AnimeDunya, and MegaVid participate in automatic lookup. AnimeGG remains enabled for direct testing but is excluded from automatic lookup by default. AniZone and AnimeParadise are disabled and excluded by default based on the latest user-reported provider reliability status. These are editable defaults, not permanent hardcoded policy.

## Scope and limitations
- Browser-local settings are shared by pages on the same preview origin and browser profile.
- Settings do not synchronize across devices, browsers, or other origins.
- Adding an entirely new provider adapter still requires engine integration; changing an existing provider's priority, enablement, or lookup participation does not.
- Direct provider tests remain a separate action and should not be conflated with automatic lookup participation.

## Isolated provider testing
- Each provider card has a direct **Test provider** action.
- The operator supplies an anime title, episode number, and SUB/DUB mode. The Lab performs title discovery, selects the first matched identity, then invokes only the chosen provider's direct resolver.
- The test uses an in-memory session/health store and captures source metadata without attaching a player, so it does not start playback or overwrite the normal playback session.
- Direct testing intentionally remains available even when a provider is disabled or excluded from automatic stream lookup. It does not modify saved provider settings or the automatic fallback order.
- A successful test means the provider returned one or more source candidates; it does not certify that the media URL plays successfully in the browser.
