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
- AnimeSalt: https://animesalt.at/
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

## H0 research results — 2027-01-02

### Rish Anime

- Current public catalogue page: https://rishanime.com/language/hindi-org/
- The site separates Hindi ORG and Hindi FanDub catalogue categories.
- The Re:ZERO Season 4 page displays a selected season/episode, separate audio choices (English Dubbed, English Subbed, Hindi FanDub, Hindi ORG), and server choices.
- This is evidence that the site exposes language-labelled catalogue/player UI. It is **not independent proof** that the audio track is licensed, nor a verified Yozora-resolvable source.
- The site describes ORG as licence-holder-produced and FanDub as community-made. These remain site claims, not independently audited rights evidence.
- No adapter, media extraction, or playback test was performed.

Evidence: [Hindi ORG catalogue](https://rishanime.com/language/hindi-org/), [Re:ZERO Season 4 page](https://rishanime.com/series/rezero-starting-life-in-another-world/), [site explanation of ORG/FanDub](https://rishanime.com/about/).

### AnimeSalt

- Search results currently surface several domains/variants, including `animesalt.at`, `animesalt.me`, and `animesalt.su`; the older `animesalt.cam` address recorded in the first Lab page is not the best current reference.
- The `.at` Re:ZERO page exposes season/episode ranges and lists Hindi among its languages. The `.me` Re:ZERO page exposes a different episode count for Season 4. This inconsistency means domain identity and catalogue parity are not established.
- The site pages are evidence of catalogue claims only. No specific Hindi audio track, rights status, stable source, or Yozora-compatible playback route has been independently verified.
- No adapter, media extraction, or playback test was performed.

Evidence: [AnimeSalt Re:ZERO catalogue (.at)](https://animesalt.at/series/re-zero-starting-life-in-another-world/), [AnimeSalt Re:ZERO catalogue (.me)](https://animesalt.me/tv/rezero-starting-life-in-another-world-season-4/).

### H0 disposition

**Rish Anime and AnimeSalt are not eligible for automatic Yozora provider integration on the evidence currently available.** Their catalogue metadata may inform manual discovery research, but no automated media extraction or playback integration should be implemented unless an authorized integration path is established. Preserve them as unverified research candidates.

### Official-source direction

A verified official distribution route is available through the Muse India YouTube channel, which identifies itself as providing copyrighted/legal anime content. The official channel has published Hindi-dubbed series compilations, including SPY×FAMILY Season 1. Ani-One India is also a verified official channel. Muse Hindi Dub has a dedicated channel identity and public Hindi-dub releases.

These services use YouTube playback, not the current Yozora HLS/MP4 source contract. The first isolated step is now available at `preview/official-hindi-player.html`: it embeds a verified Muse India Hindi-dub compilation using YouTube's privacy-enhanced iframe host. It deliberately does not extract media URLs or pass YouTube content through the HLS source normalizer. This is a browser handoff/embedding prototype, not yet a unified Yozora provider adapter.

Evidence: [Muse India verified channel](https://www.youtube.com/@MuseIndiaChannel), [SPY×FAMILY Hindi Dub complete series](https://www.youtube.com/watch?v=1AQtGDYVs7k), [Ani-One India verified channel](https://www.youtube.com/@AniOneIN), [Muse Hindi Dub channel](https://www.youtube.com/@Muse_HindiDub).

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

Deploy the feature branch to a disposable Lab preview and validate the YouTube IFrame API lifecycle in a real browser: startup, selected-episode chapter seeking, play/pause, playlist load, error handling, and mobile layout. Then extend the official catalogue only with title/episode mappings whose identity and Hindi-language evidence are established. Rish Anime and AnimeSalt remain research-only until an authorized integration path is established. No automatic Hindi fallback or Tsukiro integration is authorized by this work.

## Change history

- 2027-01-02: Added the Hindi Dub Sources research page to the HLS Lab. The page is discovery-only; runtime resolution, provider order, Worker behavior, Tsukiro and production remain unchanged.
- 2027-01-02: Recorded the source inventory, evidence standards, architecture boundaries, and H0–H4 integration gates in this document.


## Unified player contract — v1

The shared descriptor and validator are implemented in `src/unified-player-contract.js`, with regression coverage in `tests/unified-player-contract.test.js`. This is an additive boundary; provider resolution and the existing HLS/MP4 playback runtime are unchanged.

Every descriptor carries canonical title/season/episode identity, explicit audio mode and language, evidence state, availability state, and player type. Supported player types are `hls`, `progressive`, and `youtube-embed`.

- HLS uses `source.type: hls` and a credential-free HTTP(S) media URL.
- Progressive playback uses `source.type: mp4` and a credential-free HTTP(S) media URL.
- Official YouTube playback uses `external.platform: youtube` and an 11-character `external.videoId`. It must not include `source`, so it cannot enter the HLS/MP4 normalizer.
- Hindi is represented explicitly as `audio.mode: hi` with Hindi language metadata. A generic Dub flag is not sufficient.
- `catalogue-declared`, `track-observed`, and `playback-verified` remain separate evidence states. Playback-verified records require a timestamp.

The contract is a validated handoff model, not a YouTube resolver or complete external iframe lifecycle adapter. Automatic episode resolution, region verification, and Hindi playback verification remain future integration work.


## External YouTube player adapter — v1

The isolated browser adapter is implemented at `src/external/youtube-embed-adapter.js`. The official-player test page now uses this adapter and the shared descriptor validator instead of constructing a raw iframe URL itself.

- Loads the official YouTube IFrame Player API and mounts a YouTube player independently of the HLS/MP4 runtime.
- Exposes player lifecycle events (loading, mounted, ready, state changes, errors, destroyed) and controls (play, pause, seek, volume, mute, current time, duration, state).
- Accepts either a YouTube video ID or playlist ID. The shared identity model supports series-, season-, and episode-scoped references; a season compilation is not mislabelled as an episode.
- Custom video/playlist IDs remain language-unknown and identity-unmapped until metadata is supplied. The Muse India sample is catalogue-declared Hindi at season scope; this does not claim per-episode mapping or playback-verified Hindi audio.
- No media URL extraction, HLS proxying, DRM handling, or automatic provider resolution is performed.

The browser page still requires a deployed preview and an actual browser playback check. Provider-side automatic discovery and episode-to-video mapping remain future work.

- 2027-01-02: Added the unified external YouTube adapter, video/playlist support, player lifecycle controls/events, and season-level identity support. Browser playback still requires preview validation.


## Official YouTube episode catalogue — Muse India SPY×FAMILY S1

A first verified chapter map is now stored in `src/catalog/official-youtube-catalogue.js`, with regression tests in `tests/official-youtube-catalogue.test.js`.

- Publisher: Muse India (verified YouTube channel).
- Source video: [SPY×FAMILY Season 1 Hindi Dub complete compilation](https://www.youtube.com/watch?v=1AQtGDYVs7k).
- The official video description lists 25 chapter entries, each with an episode label and chapter start timestamp.
- The catalogue preserves the compilation as one YouTube video and resolves each episode to the same video plus its chapter start offset. It does not fabricate 25 separate video IDs.
- Episodes 1–12 map to AniList entry `140960`; episodes 13–25 map to the separate Cour 2 entry `142838`. The source's season-wide numbering is retained in `chapter.episode`; the canonical episode number is stored separately in `identity.episode`.
- The player test page now exposes an episode selector and seeks to the selected chapter after the YouTube player is ready.
- Audio remains `catalogue-declared`, not track-observed or playback-verified. Availability remains `unknown`; this mapping does not assert regional playback access.

Evidence: [Muse India official video and chapter list](https://www.youtube.com/watch?v=1AQtGDYVs7k), [AniList SPY×FAMILY (Cour 1)](https://anilist.co/anime/140960/), [AniList SPY×FAMILY Cour 2](https://anilist.co/anime/142838/).

This is a source-specific catalogue fixture, not a general-purpose YouTube resolver. Other titles still require their own verified source and identity mappings.
