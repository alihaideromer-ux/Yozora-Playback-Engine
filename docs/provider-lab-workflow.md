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

- Use `workers/yozora-proxy/src/extraction.mjs` for named JSON objects or arrays embedded in HTML, including escaped serialized payloads. Keep site-specific discovery (which page, key, or framework payload to inspect) inside the provider adapter.
- Add fixtures for both ordinary and escaped representations. Include malformed and missing-data cases so parser changes cannot silently regress a working provider.
- Use `workers/yozora-proxy/src/provider-diagnostics.mjs` to wrap meaningful provider stages with `createProviderDiagnostics(provider).run(stage, operation)`. Stage names should describe observable work such as `series_page_fetch`, `episode_data_extraction`, `watch_page_fetch`, and `stream_object_extraction`.
- Return the diagnostic snapshot on successful resolution and attach it to thrown errors. Do not put full upstream URLs, credentials, cookies, or large response bodies into routine diagnostic records.
- Current adapters using the shared source normalizer: AnimeDunya, MegaPlay, Xanime, AnimeGG, AnimeParadise, AniNeko, and AniZone. Keep provider-specific extraction and request policy inside each adapter; normalize only after extraction.
- Use `src/provider-capabilities.js` as the browser-side capability registry. It records declared audio modes, known media types, automatic-fallback eligibility, and runtime observations for source types and subtitle tracks. Treat subtitle support as provider-dependent until a successful resolution provides evidence.
- Treat a provider's normal `episode_unavailable` / no-mapping response as an availability miss, not an outage. Continue to the next provider without incrementing its circuit-breaker failures; reserve resolution-health failures for transport, extraction, parsing, validation, and upstream failures.
- Keep resolution health and playback health independent. Resolution failures drive provider circuit-breaker cooldowns; playback failures update playback metrics without clearing or opening the resolution circuit. A successful playback must not erase an active extraction cooldown, and a successful extraction must not claim that playback was verified.
- Persist recent source-type and subtitle observations separately from declared capabilities. Observations expire after seven days and must never be presented as guaranteed provider support.
- The orchestrator should skip providers that do not support the requested audio mode without counting that skip as a provider failure. Manual provider selection must report unsupported modes clearly.
- Keep provider health separate from capabilities: record resolution/playback success and failures, preserve upstream HTTP status and extraction stage when available, apply cooldowns for blocked/rate-limited/open providers, and expose both capability and health state in the HLS Lab.
- Keep source playback health separate from provider health. Fingerprint a source using provider, server label, host, a hash of its URL path, and media type; never persist signed query strings, full media URLs, or credentials. Mark a source failed only on an actual player candidate failure (fatal manifest/media request, direct-media error, or startup watchdog), and mark it healthy only after a real `playing` event. Sustained native stalls remain diagnostic signals rather than automatic source failures. Rank previously healthy sources ahead of unknown/degraded/cooling sources on the next resolution, while retaining same-provider candidate failover before provider fallback.
- Regression coverage should assert canonical media type, HLS flag, provider/server identity, referer where required, subtitle URL/language fields, and unsafe media URL rejection where the adapter can expose such candidates.
- Pass extracted media candidates through `workers/yozora-proxy/src/source-normalizer.mjs` before returning them from an adapter. Use the canonical `url`, `type`, `isM3U8`, `quality`, `server`, optional `referer`, and normalized `subtitles` fields.
- Reject unsafe/non-HTTP URLs, unknown media types, URL credentials, malformed subtitle URLs, and duplicate sources/tracks. This validates metadata only; actual stream availability must still be verified through Worker transport and Lab playback.

## Host extractor adapters

FlixCloud and Vidstream are embed-host extractors, not catalogue discovery providers. They are exposed through the Lab-only focused routes `/provider/flixcloud?embedUrl=...` and `/provider/vidstream?embedUrl=...`; they are intentionally excluded from the title-search and automatic fallback order.

- FlixCloud currently uses the upstream `enc-dec.app` token/stream decoder and returns normalized HLS, subtitle tracks, and optional intro/outro chapter timestamps. The decoder is an external dependency, not a self-hosted implementation. Actual playback still requires verifying the decoder's manifest and each returned segment host through the Worker.
- Vidstream currently supports the legacy Gogo-Stream/Vidstreaming `server.php` → `ajax.php` source payload, including primary and backup source arrays. The newer encrypted-player variant is explicitly reported as unsupported rather than guessed.
- Keep these routes opt-in until live Lab playback passes manifest, segment, subtitle, seek, and recovery checks. Do not add them to the automatic fallback order merely because extraction returns a URL.

## MegaVid checkpoint — 2027-01-02

### Reference-site evidence supplied by the user

- MegaVid's episode source endpoint is `GET /ani/{anilistId}/{episode}/{sub-or-dub}/source?refresh=1`.
- The endpoint returned JSON with `status: "ok"`, `type: "mp4"`, a signed `source` URL, provider flags, `tracks`, and `chapters`.
- The observed signed media host is `cdn.anihoshi.tv`, with `exp` and `sig` query parameters.
- The observed media response was HTTP 206 with `Content-Type: video/mp4`, byte-range support, and CORS headers exposing range metadata.
- The media request used `https://megavid.buzz/` as its Referer.
- The user confirmed the path uses AniList IDs directly. Sub source resolution and MP4 playback were observed. Dub route construction is supported by the adapter but still requires a live request check.

### Implemented on PR #52 feature branch

- Added isolated `workers/yozora-proxy/src/megavid.mjs` and `GET /provider/megavid`.
- Resolver accepts AniList ID, episode number, and Sub/Dub mode, calls the observed source endpoint with `refresh=1`, validates the returned signed MP4 URL against the observed CDN host/path/query shape, and normalizes it through the shared source normalizer.
- Preserves subtitle track metadata in normalized subtitle fields and returns provider track/chapter metadata.
- Added exact host-policy entries for `megavid.buzz` and `cdn.anihoshi.tv`; no wildcard host rule.
- Added Worker regression tests for endpoint construction, MP4 normalization, subtitle tracks, invalid identity, unsupported media URLs, API errors, and exact host policy.
- Added MegaVid controls to the HLS Lab Host Extractor panel. MegaVid remains opt-in and is not part of catalogue discovery or automatic provider fallback.

### Verification boundary

- GitHub Actions Playback Engine Tests passed on Node 22, Node 13.14.0, and Worker tests (run [53190589500](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53190589500)). Live staging Worker verification is pending.
- The observed Sub request and direct MP4 delivery are user-confirmed. The adapter's automatic Worker extraction and playback have not yet been verified against the live service.
- Do not deploy the staging or production Worker automatically. Use the existing manual staging workflow after CI and review.
- Do not promote MegaVid to automatic fallback or change Tsukiro/consumer integration in this checkpoint.

## FlixCloud / Vidstream checkpoint — 2027-01-01

This checkpoint records the current stopping point on PR #52. Further extractor changes are intentionally paused until reference-site analysis is resumed.

### Implemented and committed on the feature branch

- Isolated FlixCloud and Vidstream embed-to-source extractors and focused Worker routes.
- HLS Lab Host Extractor panel for submitting an embed URL, inspecting normalized candidates, loading a selected candidate through the playback SDK, and manually seeking past provider-supplied intro/outro chapters.
- Exact provider-host allowlist entries and Worker regression tests for the currently known extractor hosts.
- FlixCloud extraction depends on the external `enc-dec.app` decoder. Vidstream support is limited to the legacy Gogo-Stream/Vidstreaming AJAX format; the newer encrypted-player variant is not claimed as supported.
- These extractors remain Lab-only and are not part of catalogue discovery or automatic provider fallback.

### Reference iframe playback observation

The supplied FlixCloud embed was confirmed to mount and play inside the HLS Lab's external iframe player:

- Embed URL: `https://flixcloud.cc/e/0ln1z7ooqnc2?v=2&autoPlay=true&skI=false&skO=false&project_r_ts=1798827976542`
- Lab classification: `Type: EMBED`
- Reason shown by Lab: `External player page; source type is not exposed by the URL`
- Display mode: `external iframe player`
- Lab event: `External player mounted in iframe. Provider controls playback and advertising.`

This confirms that the embed page itself is playable in the iframe. It does **not** expose the underlying media source to Yozora, and it does not verify the extractor, Worker proxy, or Yozora's native HLS playback path. The provider controls playback and advertising while this external-player mode is active.

The captured embed query included `skI=false` and `skO=false`; provider-side intro/outro auto-skip was disabled for this embed session. This does not establish whether chapter metadata is available to the extractor or whether Yozora's own skip controls work.

### Network observations supplied for later reference-site analysis

The reference-site capture showed media requests on the `fetch8.flixcloud.cc` host, with this resource structure:

- Master playlist: `/_v8/<opaque-token>/master.m3u8`
- Separate video playlist: `/_v8/<opaque-token>/video.m3u8`
- Separate audio playlist: `/_v8/<opaque-token>/audio/audio.m3u8`
- Encryption key resource: `/_v8/<opaque-token>/key.bin`

The observed media requests included `Origin: https://flixcloud.cc` and the **full episode embed URL** as the `Referer`. Preserve this as a request-policy observation for the next analysis. The opaque token and query-bearing media URLs are intentionally not copied into this durable documentation.

The separate audio/video playlists and key resource mean that later validation must follow the complete HLS resource graph: master playlist, rendition playlists, key, initialization map if present, and media segments. A successful iframe session alone does not prove that these resources can be retrieved and rewritten through the Yozora Worker.

### Current observed blocker

A live Lab request returned:

```
Worker returned HTTP 400
{"error":"Upstream host is not in ALLOWED_HOSTS"}
```

The Worker rejected an upstream hostname because it was not present in its configured allowlist. The exact rejected hostname has **not yet been identified from this error alone**. The existing provider/decoder host entries do not prove that every manifest, redirect, or media-segment CDN hostname is allowed.

### Next session — reference-site analysis first

1. Inspect the relevant FlixCloud and Vidstream reference pages and their actual embed/source flow.
2. Resolve a real source and record the hostname chain for the embed, decoder response, manifest, redirects, nested playlists, segments, and subtitles. Record hostnames only; do not store signed query strings, cookies, tokens, or full private URLs in documentation.
3. Compare each observed hostname with the Worker `ALLOWED_HOSTS` policy and identify the precise rejected host.
4. Add only the verified required hostname(s), preserving strict host validation. Do not use wildcard or arbitrary-host allowlisting as a workaround.
5. Add a regression test for the newly observed host/redirect/playlist case.
6. Deploy the updated Proxy Worker to staging through the existing manual GitHub Actions workflow, then verify manifest and segment delivery and real Lab playback.

### Validation and deployment status at checkpoint

- PR #52: open, draft, and unmerged.
- Branch: `lab-flixcloud-vidstream-v1`.
- Implementation head before this documentation-only commit: `820621ade23873da4158e6f289afff3799eb4d75`.
- PR description records passing Worker tests, browser engine tests on Node 13.14.0 and Node 22, and HLS Lab inline-script syntax validation.
- No staging or production Proxy Worker deployment has been performed for this feature.
- Live FlixCloud/Vidstream playback is not yet verified.
- Do not merge, promote, or deploy to production as part of the paused research checkpoint.
