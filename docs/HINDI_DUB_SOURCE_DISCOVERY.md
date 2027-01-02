# Hindi Dub Source Discovery

Updated: 2027-01-02

## Status

**Research catalogue added to the HLS Lab. Provider integration has not started.**

- Work branch: `feat/hindi-dub-source-research-v1`
- Review: [PR #58](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/58)
- Lab page: `preview/hindi-dub-sources.html`
- Navigation: `preview/index.html`
- Runtime/provider adapters changed: **No**
- Automatic provider order changed: **No**
- Tsukiro or production changed: **No**
- Hindi episode resolution/playback verified: **No**

This page is a research inventory only. A listed website or channel is not an enabled provider, and a catalogue label is not proof that a particular episode has Hindi audio.

## Purpose

Introduce Hindi as an explicit audio-language discovery target in Yozora while preserving the existing Sub and English Dub resolution paths. Hindi discovery must eventually identify the right title, season and episode, establish the audio language, resolve a supported source, and pass the existing playback verification gates.

Hindi must be tracked at **season/episode level**, not inferred from a series-level label. A title may have Sub, English Dub and Hindi Dub concurrently, and Hindi coverage may be incomplete across seasons or episodes.

## Current research inventory

The following entries are candidates shown in the Lab page. Their status describes research confidence, not playback capability.

| Candidate | Category | Current status | Next evidence required |
|---|---|---|---|
| Muse India | Official-distribution research | Channel URL listed; individual Hindi releases not audited | Identify a specific title/episode, confirm Hindi audio and permitted playback/access method |
| Muse Hindi Dub | Official-distribution research | Channel URL listed; current channel identity and catalogue not audited | Confirm channel identity, title/episode coverage, regional availability and supported playback route |
| Ani-One India | Official-distribution research | Channel URL listed; individual Hindi releases not audited | Identify a specific Hindi release and verify its audio and access conditions |
| Rish Anime | Catalogue candidate | Hindi ORG/FanDub labels reported; resolver untested | Verify current domain, catalogue record, season/episode mapping, language claim and source behavior |
| AnimeSalt | Catalogue candidate | Hindi/multi-language labels reported; resolver untested | Verify current domain, catalogue record, season/episode mapping, language claim and source behavior |
| DesiDubAnime | Research candidate | Current domain and live catalogue unverified | Re-establish current site identity and inspect evidence before adapter planning |
| DeadToons (reported AnimeWorld India successor) | Research candidate | Successor relationship and live catalogue unverified | Verify site identity, continuity, current catalogue and Hindi episode coverage |

URLs currently displayed by the Lab page:

- Muse India: https://www.youtube.com/@MuseIndiaChannel
- Muse Hindi Dub: https://www.youtube.com/@Muse_HindiDub
- Ani-One India: https://www.youtube.com/@AniOneIN
- Rish Anime: https://rishanime.com/
- AnimeSalt: https://animesalt.cam/
- DesiDubAnime: https://www.desidubanime.me/
- DeadToons: https://deadtoons.org/

**URL note:** These are discovery links recorded for investigation. They are not guarantees that a domain/channel is current, accessible in every region, authoritative, or authorized for automated playback. Recheck them during provider research. Do not silently substitute a similarly named domain.

## Architecture and integration boundaries

The existing provider workflow remains authoritative: [Provider Lab Workflow](provider-lab-workflow.md).

1. **Identity mapping:** resolve the canonical anime identity and aliases through the shared Yozora identity service. Provider adapters must not invent their own competing identity layer.
2. **Title/season/episode discovery:** establish a provider-specific mapping for the requested canonical title and exact episode. Preserve season/part distinctions and specials where the source exposes them.
3. **Audio-language evidence:** represent declared catalogue language separately from verified playable audio tracks. A Hindi title label, Hindi subtitle, or fan-dub tag alone is not sufficient evidence of Hindi audio.
4. **Source resolution:** keep extraction site-specific and isolated in its own adapter/Worker module. Use the shared source normalizer and existing source contract.
5. **Transport verification:** verify the permitted upstream access path, manifest/media retrieval, playlist rewriting where applicable, segments, range behavior, and subtitle delivery if relevant.
6. **Playback verification:** use the HLS Lab player to confirm actual startup and inspect the audio track. A resolver returning a media URL is not proof of Hindi playback.
7. **Promotion:** only after evidence and regression tests pass may a provider be considered for automatic fallback. Experimental sources remain opt-in/parked until approved.
8. **Consumer integration:** Tsukiro consumes stable Yozora interfaces only; provider extraction and Hindi discovery logic remain owned by Yozora.

Do not bypass access controls, paid memberships, geographic restrictions, DRM, or platform protections. Official distribution should be integrated only through an authorized and technically supported playback mechanism.

## Required capability model

The eventual capability record should distinguish at least:

- `audioMode`: `sub`, `en`, `hi`, or another explicitly supported language code.
- `scope`: series, season, episode, or individual source.
- `evidenceState`: unknown, catalogue-declared, track-observed, or playback-verified.
- `mediaType`: HLS, progressive, or other supported normalized type.
- `availability`: available, unavailable, region-restricted, access-required, or unknown.
- `source/provider identity`: stable provider key and source/server identity.
- `evidence reference`: safe capture/fixture reference and timestamp; never store credentials, cookies, signed URLs, or raw tokens.

Do not collapse declared capability, runtime observation, provider health, and source playback health into one boolean. Existing capability/health separation in the provider workflow must be preserved.

## Integration sequence and acceptance gates

### H0 — Source validation (next)

Start with **Rish Anime and AnimeSalt**, as agreed for the first investigation pass.

For each candidate:

- Confirm the current site identity and accessible pages.
- Search a small set of known anime titles with known Hindi releases.
- Record canonical identity, provider title, season/episode identifiers and mapping confidence.
- Inspect the page/player to determine whether Hindi is actual audio, subtitles, or only a catalogue label.
- Determine whether the source offers an authorized, technically supported playback path.
- Preserve safe fixtures and sanitized observations; exclude cookies, tokens, signed query strings and full media URLs.
- Record negative results and unavailable episodes rather than inferring coverage.

**Exit:** a source-specific evidence note and a reproducible fixture set exist, or the candidate is explicitly rejected/parked with a reason. Do not write an adapter before this gate.

### H1 — Isolated adapter

- Implement only after H0 establishes a stable and permitted extraction path.
- Keep provider-specific page discovery and parsing inside the adapter.
- Reuse shared identity mapping, diagnostics, extraction helpers and source normalization.
- Add positive, negative, malformed-data, episode-miss and timeout fixtures.
- Do not add the provider to automatic fallback.

### H2 — Resolver and language validation

- Verify exact episode mapping.
- Verify Hindi audio evidence separately from subtitles.
- Return normalized source metadata and an explicit language observation.
- Ensure unsupported audio modes are skipped as capability misses, not provider outages.
- Ensure unavailable episode responses do not damage provider health.

### H3 — Transport and playback

- Verify the full authorized media delivery path through the Worker.
- Play a known Hindi episode in the HLS Lab.
- Confirm the selected audio track is Hindi and remains correct after seeking/reload where applicable.
- Test failure/fallback behavior and diagnostics.

### H4 — Promotion review

Only after H0–H3 pass:
- Add regression coverage to the relevant test suites.
- Review capability declaration and observed language evidence.
- Explicitly approve any automatic fallback change.
- Integrate stable Yozora behavior into Tsukiro separately.

## Current next action

Begin H0 with Rish Anime and AnimeSalt. No provider adapter, automatic Hindi resolver, fallback-order change, or Tsukiro integration is authorized by the current research-page work.

## Change history

- 2027-01-02: Added the Hindi Dub Sources research page to the HLS Lab. The page is discovery-only; runtime resolution, provider order, Worker behavior, Tsukiro and production remain unchanged.
- 2027-01-02: Recorded the source inventory, evidence standards, architecture boundaries, and H0–H4 integration gates in this document.
