# MegaVid Provider Integration — Lessons and Lab Improvements

**Date:** 2027-01-02  
**Status:** Integrated in the MegaVid feature branch; playback confirmed by the user.  
**Implementation reference:** [PR #53](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/53)

## 1. Why this integration matters

MegaVid exposed a provider shape that does not fit the usual title-catalogue-first workflow. It can resolve an episode when Yozora already knows the title's canonical AniList identity. That makes it an **identity-based resolver**, not necessarily a provider that needs its own independent title catalogue.

The important architectural lesson is that a provider's discovery method can differ while its resolved source still enters the same shared source-normalization, diagnostics, fallback, and playback pipeline.

## 2. What we learned

### 2.1 Separate title discovery from source resolution

- The Lab can search/select a title through its existing identity sources (AniList/Kitsu).
- MegaVid resolution uses the canonical AniList ID plus episode number and track type.
- Do not require every provider to implement its own title search/catalogue.
- Model provider capabilities explicitly: catalogue search, identity lookup, episode resolution, track support, media types, subtitles, and fallback eligibility are separate capabilities.

Observed MegaVid resolver shape:

`GET /ani/{anilistId}/{episode}/{sub-or-dub}/source?refresh=1`

Treat this as an observed integration contract, not a guarantee that the upstream API will never change.

### 2.2 A different upstream API does not justify a separate player

MegaVid returns an MP4 source with optional subtitle tracks and chapter metadata. It can still use the shared Yozora playback flow:

1. Resolve the provider response.
2. Normalize the result into the common source shape.
3. Publish it through the shared source pipeline.
4. Let the existing player/runtime handle playback.
5. Keep provider-specific behavior in the resolver/adapter, not in a parallel player panel.

**Rule for future work:** build a provider adapter, not a provider-specific playback island, unless there is a documented technical requirement the shared runtime cannot support.

### 2.3 Preserve existing fallback order

MegaVid was added at the end of the automatic fallback chain:

`MegaPlay → Xanime → AnimeDunya → AnimeGG → AniZone → AnimeParadise → MegaVid`

This let us add another recovery option without silently changing the established priority of providers. Any future reordering should be a deliberate decision backed by comparative reliability evidence and tests.

### 2.4 Normalize provider-specific metadata

MegaVid's chapter metadata needed mapping into the common `intro` and `outro` fields. This is a reusable pattern: preserve useful provider metadata while translating it into the shared contract consumed by the player and UI.

Subtitle tracks should likewise be normalized into the common track representation. Missing optional metadata should remain absent rather than being fabricated.

### 2.5 Treat signed media URLs as short-lived secrets

- The resolved media URL is needed in memory for playback.
- Do not persist it in durable investigation records, logs, screenshots, exported diagnostics, or error reports.
- Redact signed URLs from diagnostic snapshots while keeping the live in-memory source available to the player.
- Never place real signed URL examples in documentation or tests.

This is a general rule for every provider that returns expiring or tokenized media URLs.

### 2.6 Preview CORS is part of the integration

A provider may be correctly implemented in the Worker and still fail from a Pages preview if the preview origin is not allowed by the Worker CORS configuration.

For each new preview branch:
- Confirm the exact Pages preview origin.
- Add it to the staging Worker's allowed origins when required.
- Verify the browser request from that preview, not only a direct API call.
- Keep staging and production origin lists separate and intentional.

### 2.7 Distinguish resolution from playback acceptance

A successful API response proves only that resolution returned data. It does not prove that the browser can play the media through the Worker and shared player.

Use separate acceptance states:
- **Discovery verified:** the title/identity can be selected.
- **Resolution verified:** the provider returns a source.
- **Normalization verified:** the source enters the common source contract.
- **Playback verified:** the actual preview player plays it.
- **Recovery verified:** fallback and retry behavior work.
- **Track verified:** Sub and Dub have each been tested independently.
- **Metadata verified:** subtitles and chapter/skip metadata behave correctly.

For this integration, the user has confirmed that MegaVid is working in the Lab. The Dub-specific route and the complete fallback/recovery matrix remain separate test items until explicitly exercised.

## 3. What changed in the MegaVid integration

The implementation in PR #53 established these patterns:

- MegaVid is represented as a provider option in the shared provider selector.
- Its capabilities are registered in the shared provider capability registry.
- Its resolver uses the selected title's canonical AniList ID, episode, and track type.
- The result passes through shared normalization and publication.
- MegaVid is appended after existing providers in automatic fallback.
- Provider chapter metadata is mapped to common intro/outro fields.
- Signed media URLs are redacted from diagnostic snapshots.
- The branch preview origin is allowed by the staging Worker CORS configuration.

See the code and tests in the PR for the authoritative implementation details.

## 4. Improvements to make in the Lab

These are follow-up opportunities, not claims that the UI already implements them.

### P1 — Provider integration profile

Give each provider a declarative profile with independent fields for:
- Discovery mode: catalogue, external identity, direct ID, or manual URL.
- Required identity: AniList ID, Kitsu ID, provider slug, or other stable key.
- Track support: Sub, Dub, both, or unknown.
- Media types: HLS, MP4, embed, or other.
- Subtitle and chapter support.
- Resolver route and required parameters.
- Fallback eligibility and priority.
- Required request headers/origin constraints.

This prevents the Lab from assuming every provider follows the same search flow.

### P1 — Resolution pipeline visibility

Show the stages separately in diagnostics:

`Identity → Provider Resolver → Raw Response → Normalization → Source Validation → Playback`

At each stage, record a safe status, duration, provider, episode, track, and sanitized error. This makes it easier to identify whether a failure is discovery, upstream resolution, normalization, proxying, or playback.

### P1 — Safe diagnostic capture

Create a shared redaction layer for:
- Signed query parameters and tokens.
- Cookies and authorization headers.
- Temporary media URLs.
- Provider response fields known to contain credentials.

Add tests proving that diagnostic exports are sanitized while the player still receives the original live URL.

### P2 — Provider capability-driven UI

Generate provider selector options, Sub/Dub controls, media labels, and support indicators from the capability registry. Avoid duplicating provider facts across separate UI conditionals.

### P2 — Metadata normalization tests

Add fixtures for provider-specific subtitles, intro/outro chapters, missing metadata, malformed timestamps, and alternate field names. Validate the normalized result independently from actual playback.

### P2 — Repeatable provider acceptance matrix

For each provider, track discovery, resolution, normalization, playback, refresh/re-entry, episode switching, Sub/Dub, subtitles, chapters, retry, and fallback separately. Keep untested states visibly unverified.

### P3 — Origin and deployment diagnostics

Add a small staging preflight that checks the active preview origin against Worker CORS configuration and identifies which Worker environment is being used. This should prevent confusion between a successful Pages deployment and a Worker that has not yet been deployed from the same branch.

## 5. Reusable checklist for the next provider

- [ ] Identify whether the provider is catalogue-based or identity-based.
- [ ] Capture one real response and document its schema without storing signed URLs.
- [ ] Identify required IDs, episode numbering, track values, headers, and origin requirements.
- [ ] Register capabilities in the shared registry.
- [ ] Implement a focused resolver/adapter.
- [ ] Normalize into the existing shared source contract.
- [ ] Preserve useful metadata through common fields.
- [ ] Add the provider to fallback only with an explicit priority decision.
- [ ] Redact secrets from diagnostics and exports.
- [ ] Add resolver, normalization, capability, and fallback tests.
- [ ] Confirm preview CORS and deploy the matching staging Worker branch.
- [ ] Test actual browser playback, then test recovery and optional features independently.
- [ ] Record what is verified, what failed, and what remains untested.

## 6. Evidence and limits

- MegaVid's observed resolver is AniList-ID based and returns an MP4 source with optional tracks and chapter metadata.
- The integration was refactored into the shared provider orchestration in PR #53.
- Automated playback-engine tests passed on commit `8595c925a5bba3f3f2a9b8ba670367b1670bd58d`.
- The user confirmed MegaVid is working in the Lab.
- This document does not claim that every title, Dub playback, every subtitle, chapter skipping, or the full fallback matrix has been verified.
- Upstream endpoints, hostnames, response fields, and CORS requirements can change; re-check them when the provider fails.

## 7. Core takeaway

**Provider diversity belongs at the discovery and resolver boundary; playback should remain shared.** The Lab should make those differences visible and configurable, while preserving one normalized source pipeline, one diagnostic model, and one playback runtime.
