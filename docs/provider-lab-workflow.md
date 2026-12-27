# Yozora provider lab workflow

Yozora is the single development and ownership location for streaming providers and playback infrastructure. Consumer apps, including Tsukiro, integrate the stable Yozora interfaces.

## Ownership

- `src/yozora-stream.js`: title identity handoff, provider selection, source resolution, fallback, and provider health reporting.
- `src/core/hls-engine.js` and `src/yozora-playback.js`: HLS and progressive media playback, recovery, tracks, and diagnostics.
- `workers/yozora-proxy/src`: provider extraction, identity mapping, proxy routing, host policy, playlist rewriting, and media delivery.
- `preview`: HLS Lab and engine inspection tools.
- `tests` and `workers/yozora-proxy/tests`: engine and provider/Worker regression coverage.

## Provider workflow

1. **Research in the lab.** Inspect a reference site's title search, episode mapping, server selection, source payload, player behavior, subtitles, and media delivery. Record what is observed; do not infer undocumented endpoints.
2. **Build an isolated adapter.** Put provider extraction in its own Worker module and expose a narrow route. Keep shared identity mapping in the Kitsu identity service; provider resolvers should not call AniList GraphQL directly.
3. **Test identity and extraction.** Cover known IDs, title-only lookup, episode misses, Sub/Dub capabilities, direct MP4 versus HLS, subtitles, upstream errors, and timeouts.
4. **Test transport.** Verify manifest retrieval, rewritten playlist URLs, segment delivery, range requests where applicable, and subtitle delivery through the Worker.
5. **Test playback.** Use the HLS Lab to verify actual startup, seeking, quality selection, audio/subtitle selection, and recovery. A resolver returning a URL is not proof that playback works.
6. **Promote deliberately.** Add a provider to the shared fallback order only after the lab and Worker checks pass. Keep experimental providers opt-in or parked until then.
7. **Integrate consumers last.** Tsukiro receives only the stable Yozora engine/Worker version and app-facing controls. It must not own provider scrapers, provider identity logic, or proxy extraction.

## Commands

From the repository root:

```sh
npm test
npm test --prefix workers/yozora-proxy
```

The browser-side engine remains Node 13.14 compatible. Worker tests run separately on Node 22.

## Deployment boundary

Staging Worker changes require explicit approval and must preserve existing bindings and routes. Production Worker changes, production routing, and provider promotion require separate explicit approval. A successful mocked resolver test does not count as live provider or playback verification.
