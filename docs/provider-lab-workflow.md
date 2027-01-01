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

## Shared extraction and diagnostics

- Use \`workers/yozora-proxy/src/extraction.mjs\` for named JSON objects or arrays embedded in HTML, including escaped serialized payloads. Keep site-specific discovery (which page, key, or framework payload to inspect) inside the provider adapter.
- Add fixtures for both ordinary and escaped representations. Include malformed and missing-data cases so parser changes cannot silently regress a working provider.
- Use \`workers/yozora-proxy/src/provider-diagnostics.mjs\` to wrap meaningful provider stages with \`createProviderDiagnostics(provider).run(stage, operation)\`. Stage names should describe observable work such as \`series_page_fetch\`, \`episode_data_extraction\`, \`watch_page_fetch\`, and \`stream_object_extraction\`.
- Return the diagnostic snapshot on successful resolution and attach it to thrown errors. Do not put full upstream URLs, credentials, cookies, or large response bodies into routine diagnostic records.
- Keep provider-specific extraction independent. Shared helpers normalize repeated mechanics; they must not assume every site uses Next.js, Qwik, or the same episode/player schema.

- Current adapters using the shared source normalizer: AnimeDunya, MegaPlay, Xanime, AnimeGG, AnimeParadise, AniNeko, and AniZone. Keep provider-specific extraction and request policy inside each adapter; normalize only after extraction.
- Use `src/provider-capabilities.js` as the browser-side capability registry. It records declared audio modes, known media types, automatic-fallback eligibility, and runtime observations for source types and subtitle tracks. Treat subtitle support as provider-dependent until a successful resolution provides evidence.
- Treat a provider's normal `episode_unavailable` / no-mapping response as an availability miss, not an outage. Continue to the next provider without incrementing its circuit-breaker failures; reserve resolution-health failures for transport, extraction, parsing, validation, and upstream failures.
- Keep resolution health and playback health independent. Resolution failures drive provider circuit-breaker cooldowns; playback failures update playback metrics without clearing or opening the resolution circuit. A successful playback must not erase an active extraction cooldown, and a successful extraction must not claim that playback was verified.
- Persist recent source-type and subtitle observations separately from declared capabilities. Observations expire after seven days and must never be presented as guaranteed provider support.
- The orchestrator should skip providers that do not support the requested audio mode without counting that skip as a provider failure. Manual provider selection must report unsupported modes clearly.
- Keep provider health separate from capabilities: record resolution/playback success and failures, preserve upstream HTTP status and extraction stage when available, apply cooldowns for blocked/rate-limited/open providers, and expose both capability and health state in the HLS Lab.
- Keep source playback health separate from provider health. Fingerprint a source using provider, server label, host, a hash of its URL path, and media type; never persist signed query strings, full media URLs, or credentials. Mark a source failed only on an actual player candidate failure (fatal manifest/media request, direct-media error, or startup watchdog), and mark it healthy only after a real `playing` event. Sustained native stalls remain diagnostic signals rather than automatic source failures. Rank previously healthy sources ahead of unknown/degraded/cooling sources on the next resolution, while retaining same-provider candidate failover before provider fallback.
- Regression coverage should assert canonical media type, HLS flag, provider/server identity, referer where required, subtitle URL/language fields, and unsafe media URL rejection where the adapter can expose such candidates.
- Pass extracted media candidates through \`workers/yozora-proxy/src/source-normalizer.mjs\` before returning them from an adapter. Use the canonical \`url\`, \`type\`, \`isM3U8\`, \`quality\`, \`server\`, optional \`referer\`, and normalized \`subtitles\` fields.
- Reject unsafe/non-HTTP URLs, unknown media types, URL credentials, malformed subtitle URLs, and duplicate sources/tracks. This validates metadata only; actual stream availability must still be verified through Worker transport and Lab playback.

## Host extractor adapters

FlixCloud and Vidstream are embed-host extractors, not catalogue discovery providers. They are exposed through the Lab-only focused routes `/provider/flixcloud?embedUrl=...` and `/provider/vidstream?embedUrl=...`; they are intentionally excluded from the title-search and automatic fallback order.

- FlixCloud currently uses the upstream `enc-dec.app` token/stream decoder and returns normalized HLS, subtitle tracks, and optional intro/outro chapter timestamps. The decoder is an external dependency, not a self-hosted implementation. Actual playback still requires verifying the decoder's manifest and each returned segment host through the Worker.
- Vidstream currently supports the legacy Gogo-Stream/Vidstreaming `server.php` → `ajax.php` source payload, including primary and backup source arrays. The newer encrypted-player variant is explicitly reported as unsupported rather than guessed.
- Keep these routes opt-in until live Lab playback passes manifest, segment, subtitle, seek, and recovery checks. Do not add them to the automatic fallback order merely because extraction returns a URL.
