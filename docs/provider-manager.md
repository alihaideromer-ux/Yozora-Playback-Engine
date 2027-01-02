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
