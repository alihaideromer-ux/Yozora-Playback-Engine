# Changelog

## 0.7.0 - Unreleased

- Add an isolated AniZip identity adapter that normalizes cross-database IDs while preserving multilingual titles, episode metadata, and the raw upstream response; keep it out of the live provider flow pending validation.
- Add offline mocked tests for successful mapping, invalid IDs, malformed/empty responses, and HTTP failures.
- Integrate AniZip identity enrichment into the Stream Orchestrator before provider resolution, preserving the MegaPlay → Xanime → AnimeParadise order and provider-specific IDs.
- Preserve cross-database IDs, multilingual titles, episode metadata, and raw AniZip data on the selected identity; continue playback when enrichment fails.
- Add orchestrator integration tests for successful enrichment, graceful API failure, and explicit opt-out.

- Return the first useful title-discovery result without waiting for the slowest provider; continue remaining searches in the background and progressively refresh results.
- Add a bounded in-memory discovery cache, shorter title-search budgets for fast indexes, and conditional alias expansion when initial catalogue matches are weak or empty.
- Preserve canonical AniList/MAL identity, alternate title aliases, and provider-specific paths while merging discovery results.
- Add regression coverage for early discovery return, background result enrichment, and cache hits.

## 0.6.0 - Unreleased

- Make title normalization Unicode-aware so Japanese native titles remain searchable.
- Preserve English, romaji, Japanese, and synonym aliases from Kitsu and AniList; expand those variants into Xanime and AnimeParadise searches and merge results by shared anime identity.
- Add the missing AnimeParadise title-search Worker route and return alternate title metadata from all identity/catalogue endpoints.
- Add regression coverage for Japanese-to-English/romaji title discovery and Kitsu native-title matching.

- Remove duplicate provider resolver definitions and restore AnimeParadise's 35-second resolution timeout.
- Advance to the next source and notify provider-level fallback after fatal HLS media-network failures or playback watchdog timeouts; reset candidate state on direct single-source loads to prevent stale retries, while preserving the candidate chain through reload and recovery.
- Ignore external subtitle fetch completions and errors from superseded playback sessions.
- Add regression coverage for unique resolver definitions, fragment failures, watchdog recovery, stale subtitles, and source-candidate lifecycle.
- Align integration documentation around the shared Stream Orchestrator and Playback SDK ownership boundaries.


## 0.5.7 - 2026-12-25

- Recover saved playback sessions through the remaining providers before repeating title discovery.
- Report the actual provider that restored playback, distinguish alternate-provider recovery in diagnostics, and reset restore state after success.
- Add regression coverage for saved-provider failure, provider-chain recovery, and subsequent non-restore retries.

## 0.5.6 - 2026-12-25

- Add engine-owned playback session persistence with episode-scoped keys and an expiry window.
- Restore the last successful provider and title identity directly without repeating parallel title discovery.
- Resolve fresh stream URLs on restore, then continue provider fallback and fresh discovery if the saved route fails.
- Never persist expiring stream URLs; add regression tests for direct restore and episode isolation, and normalize the WebVTT parser fixture to valid millisecond timestamps.


## 0.5.5 - 2026-12-25

- Load external WebVTT subtitles with fetch, parse cue timing, and register cues through the video TextTrack API instead of native track elements.
- Report subtitle HTTP, parsing, and browser API failures separately; add WebVTT parser and external selection regression tests.


## 0.5.4 - 2026-12-25

- Fix HLS subtitle selection by explicitly toggling subtitle display with the selected track.
- Keep external subtitle tracks mutually exclusive with HLS subtitles and emit selection diagnostics.


## 0.5.3 - 2026-12-25

- Run Xanime, AnimeParadise, Kitsu and AniList title discovery concurrently to reduce serial lookup delays.
- Auto-select a unique, high-confidence alternate-title match while preserving manual choice for ambiguous results.
- Add regression coverage for English-to-romaji title alias selection.

## 0.5.2 - 2026-12-25

- Give MegaPlay's expanded AniList/MAL/Anikoto catalogue resolver a 35-second client timeout so the multi-step Anikoto lookup can complete.

## 0.5.1 - 2026-12-25

- Give AnimeParadise title discovery and stream resolution longer provider-specific timeout budgets.
- Keep the 15-second default for other providers while allowing AnimeParadise resolution up to 35 seconds.

## 0.5.0 - 2026-12-25

- Make MegaPlay the primary resolver, Xanime second, and AnimeParadise third.
- Add provider-level failover after a source resolves but its manifest or media playback fails.
- Keep the provider chain in the shared orchestrator; consumer apps forward playback exhaustion events.
- Add provider-priority and playback-failover regression tests.

## 0.4.0 - 2026-12-25

- Add sequential title discovery across Xanime, AnimeParadise, Kitsu identity mapping, and AniList.
- Continue title discovery when an upstream provider errors or returns no matches.
- Preserve provider identity on selected title matches and route AnimeParadise/Kitsu/AniList selections to compatible stream resolution.
- Add tests for title discovery fallback and provider-aware resolution.

## 0.3.1 - 2026-12-25

- Bind the browser's native fetch function to its Window receiver so title search and provider requests do not fail with an illegal invocation.
- Add a regression test for native browser fetch receiver binding.

## 0.3.0 - 2026-12-25

- Add shared title search, identity selection, episode resolution and provider fallback orchestration.
- Centralize Xanime, AnimeParadise and MegaPlay source normalization.
- Prevent placeholder titles and empty search results from triggering provider lookups or fallback.
- Add tests for selected identity handoff and normalized source contracts.
