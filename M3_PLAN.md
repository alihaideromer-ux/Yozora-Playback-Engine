# M3 — First Structured-Analysis Slice

Updated: 2026-12-29

## Goal

Turn one preserved raw HLS playlist part into a reproducible, versioned analysis record that links back to its exact source capture and part. Raw evidence remains immutable; analysis can be deleted and rebuilt.

## Feasibility findings

- The HLS Lab already ships a reusable parser at `preview/playlist-inspector.js`, exposed as `YozoraPlaylistInspector.parse(text, baseUrl)` in the browser and CommonJS in Node.
- The parser distinguishes master and media playlists and extracts variants, renditions, media sequence, target duration, segments, keys, maps, discontinuities, and end-list state.
- Existing regression tests are in `tests/playlist-inspector.test.js`. They cover master variants, relative URI resolution, media sequence/duration/end-list, audio/subtitle renditions, and invalid input.
- The Investigation Lab currently stores raw parts and their SHA-256 digests, but has no analysis record store or UI to invoke the parser.
- The current verified imported test capture contains README.txt and styles.css, not an Anixio HLS playlist. The Anixio playlist sizes/hosts recorded in project notes are not a substitute for the actual raw playlist bytes.

**Feasibility status:** parser reuse is supported by the existing implementation and regression-test source. End-to-end analysis against real Anixio evidence remains pending until an actual captured master or media playlist is available as a raw part in the Investigation Lab. The existing tests have been inspected but were not executed in this session.

## First vertical slice

1. Select a capture and one raw part in Investigation Lab.
2. Read the selected part as UTF-8 without modifying its stored ArrayBuffer.
3. Run `YozoraPlaylistInspector.parse` using an optional base URL supplied by the user only when relative URI resolution is needed.
4. Produce a compact summary:
   - playlist kind and parser/schema version;
   - master: variant count, resolution, bandwidth, codec, audio/subtitle rendition metadata;
   - media: target duration, media sequence, segment count, summed segment duration, discontinuity count, end-list state;
   - encryption/map presence and key methods, without persisting key URIs.
5. Save a versioned analysis record linked to `captureId`, `partId`, `partNumber`, and the source part SHA-256 digest.
6. Show source identity and digest alongside the result. Re-analysis creates a new analysis version/record; it never overwrites raw evidence.

## Data and privacy rules

- Raw `parts` remain the source of truth and are never rewritten by analysis.
- Analysis records must include stable IDs, schema version, parser identifier/version, source capture/part IDs, source digest, generated timestamp, playlist kind, and sanitized summary.
- Do not persist signed query strings, credentials, cookies, full segment URLs, key URIs, or raw playlist text in the analysis record.
- For URI-derived summaries, retain only safe host-level information where useful; omit query strings and fragments.
- Failed parsing produces an explicit failed analysis result with the source reference and error category, not a partial success.
- Analysis can be rebuilt from the raw part at any time.

## Time-boxed validation

### Gate A — parser check (15 minutes)

- Use a real Anixio master or media playlist captured from the same controlled test context.
- Confirm it begins with `#EXTM3U`.
- Run the existing parser and compare counts/metadata with the HLS Lab Playlist Inspector for the same body.
- Record the source capture/part ID and SHA-256. Do not use a different episode/track as a controlled comparison.

### Gate B — browser slice (30 minutes)

- Add an `analyses` IndexedDB store using a database version upgrade that preserves existing stores and records.
- Add an Analyze action for the selected raw part and a compact results panel.
- Save/reload the analysis record and verify its source part ID and digest still match.
- Test one invalid text part and confirm it creates a failed result without changing the raw evidence.
- Keep all changes inside the Investigation Lab module; do not change playback/provider runtime, Worker, Tsukiro, or production.

## Block/park criteria

- If no real playlist body is available, do not fabricate an Anixio result. Finish the parser integration against a clearly labelled synthetic fixture only if useful, and leave the real-evidence gate open.
- If parser behavior disagrees with the existing Playlist Inspector, stop and fix/test the shared parser before building a second parser.
- If a database version upgrade risks existing data, stop and validate the upgrade on a disposable browser profile first.

## Exact next action

Import one actual Anixio master or media playlist body into the existing Anixio investigation as a raw evidence part, preserving its original bytes and recording its source capture context. Then run Gate A before implementing the browser analysis UI.
