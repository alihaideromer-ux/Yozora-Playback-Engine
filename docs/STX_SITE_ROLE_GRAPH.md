# STX Site-to-Player-to-Provider Evidence Map

## Purpose

The investigation report distinguishes the website where an episode was opened, an embedded player host, the service delivering playback resources, and supporting services. It must not treat every observed domain as a streaming provider or infer dependencies from host co-occurrence alone.

## Data flow

1. The Android probe submits page, frame, request, response, and error observations.
2. The Lab imports events into durable request/resource/finding records linked to a workspace and playlist.
3. Evidence Intelligence classifies traffic and endpoint patterns.
4. `STXSiteGraph` groups observed hosts and assigns evidence-backed roles.
5. Explicit page/frame metadata may establish a source-to-player relationship. Explicit initiator/document/frame metadata may establish a player-to-provider-request relationship.
6. The report renders the host map and relationship evidence; provider cards link to durable provider records.

## Roles

- `source-website`: observed top-level page/document navigation or explicit page/document context.
- `player`: explicit frame/iframe/player/embed URL, or a player-like path observed on a frame/document navigation.
- `player-runtime`: player-library/runtime assets, identified by known player runtime CDN hosts or player JavaScript asset paths. This does not imply that an iframe/player document was captured.
- `streaming-provider`: media, HLS/DASH playlist, subtitle, or encryption-key evidence.
- `provider-api`: resolver, authentication, API, or configuration endpoint evidence.
- `supporting-service`: advertising/tracking or page-infrastructure evidence.
- No role: host observed but not sufficiently classified; it remains visible as an unclassified host.

A host may have multiple roles. Confidence is attached to each role, not treated as a universal provider-identity score.

## Relationship rules

- `embeds-player` requires page/document and frame/player URLs captured together.
- `page-context-request` requires an HTTP `Referer` value identifying the referring page/document host. It is context evidence, not proof of a direct player-to-stream dependency.
- `initiated-provider-request` requires request metadata identifying a different initiator, document, page, or frame host for a provider-like request.
- Host co-occurrence or chronological adjacency alone never establishes a dependency.
- If the probe does not capture frame/initiator metadata, the report lists the observed hosts independently and says that the direct relationship is not known. A `Referer` can still link the source page context to a player-runtime asset or media request without asserting that the player directly initiated the stream.

## Provider profile discovery

Playback hosts remain provider candidates. Additional API, resolver, authentication, configuration, playlist, subtitle, media-segment, and encryption-key endpoint patterns can also create provider candidates even when the generic traffic classifier labels the request unknown. Generic unknown/analytics endpoints and advertising/page-asset traffic do not automatically become provider profiles.

## Evidence integrity

- Original probe records and response bodies remain unchanged.
- Analysis references include all captured request records, including non-playback traffic.
- The site graph is stored in the analysis observations as `siteGraph`.
- Existing workspaces and older analyses remain readable; reports without a stored graph render an empty graph state.
- No adapter is activated or installed by provider discovery.

## Validation

Automated coverage is provided by:
- `tests/stx-site-graph.test.js`: source, player, player-runtime, streaming, provider API, supporting-service roles; explicit frame relationships; Referer-based Anixio mapping; and a no-inference check when context metadata is absent.
- `tests/stx-evidence-intelligence.test.js`: provider API profile creation when the generic traffic classifier does not classify the request as playback; advertising remains excluded.

Real APK capture validation must still confirm which page/frame/initiator fields the Android probe actually supplies. Without those fields, the graph must not claim a complete source → player → streaming chain.
