# Changelog

## 0.3.1 - 2026-12-25

- Bind the browser's native fetch function to its Window receiver so title search and provider requests do not fail with an illegal invocation.
- Add a regression test for native browser fetch receiver binding.


## 0.3.0 - 2026-12-25

- Add shared title search, identity selection, episode resolution and provider fallback orchestration.
- Centralize Xanime, AnimeParadise and MegaPlay source normalization.
- Prevent placeholder titles and empty search results from triggering provider lookups or fallback.
- Add tests for selected identity handoff and normalized source contracts.
