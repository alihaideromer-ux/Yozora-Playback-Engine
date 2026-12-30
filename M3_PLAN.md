# M3 — First Structured-Analysis Slice

Updated: 2026-12-29

## Goal

Turn one preserved raw HLS playlist part into a reproducible, versioned analysis record that links back to its exact source capture and part. Raw evidence remains immutable; analysis can be deleted and rebuilt.

## Feasibility findings

- The HLS Lab already ships a reusable parser at `preview/playlist-inspector.js`, exposed as `YozoraPlaylistInspector.parse(text, baseUrl)` in the browser and CommonJS in Node.
- The parser distinguishes master and media playlists and extracts variants, renditions, media sequence, target duration, segments, keys, maps, discontinuities, and end-list state.
- Existing regression tests are in `tests/playlist-inspector.test.js`. They cover master variants, relative URI resolution, media sequence/duration/end-list, audio/subtitle renditions, and invalid input.
- The Investigation Lab now loads the shared parser and has an isolated synthetic master-playlist test capture action, a version-2 IndexedDB migration adding an `analyses` store, evidence-linked analysis records, and a compact results panel. Browser verification is pending.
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

### Gate A — synthetic parser check (15 minutes)

- Refresh the Investigation Lab page so the shared parser and latest module code load.
- Select the Anixio investigation and click **Create synthetic test capture**.
- Confirm a separately labelled `SYNTHETIC · HLS parser validation` capture is created with one raw `.m3u8` part.
- [x] Confirm the parser recognizes the fixture as a master playlist and saves an analysis record with the exact source digest.
- [x] Reload and confirm the analysis record remains available with the same source digest.
- [x] Confirm the raw part remains unchanged after analysis.
- [x] Confirm the displayed variant details: 1280×720 at 2,800,000 bps and 854×480 at 1,200,000 bps.
- Compare the summary with the existing Playlist Inspector using the same synthetic body.

### Gate A2 — real Anixio evidence (pending)

- When an actual Anixio master or media playlist body becomes available, store it as raw evidence and repeat the same parser comparison against that exact part.
- Do not label synthetic results as Anixio behavior.

### Gate B — browser verification (30 minutes)

- [x] Add an `analyses` IndexedDB store through a version-2 upgrade that preserves existing stores and records.
- [x] Add an Analyze action for a selected raw part and a compact results panel.
- [x] Verify the source digest before parsing; store a versioned summary linked to capture ID, part ID, part number, and source digest.
- [x] Include analysis records in workspace export/import; old schema-1 exports without an `analyses` array remain importable.
- [x] Verify invalid-text handling in Chrome 109: `playlist-parse-failed` was saved for the non-HLS text part; the raw evidence digest remained unchanged (`0cdbb205e6229c5d79b91ea9d35fbf17ac5f6ba623073fe58aee96d5c5fef6c0`).
- [x] Verify synthetic analysis record survives page reload with the same source digest.
- [x] Verify workspace JSON export/import in a fresh Incognito profile restores the synthetic raw part and its linked analysis record with matching SHA-256.
- [x] Confirm the raw part digest is unchanged after analysis and after export/import.
- [x] Verify the displayed variant details (720p / 2,800,000 bps and 480p / 1,200,000 bps) against the synthetic fixture.
- Keep all changes inside the Investigation Lab module; do not change playback/provider runtime, Worker, Tsukiro, or production.

## Block/park criteria

- If no real playlist body is available, do not fabricate an Anixio result. Finish the parser integration against a clearly labelled synthetic fixture only if useful, and leave the real-evidence gate open.
- If parser behavior disagrees with the existing Playlist Inspector, stop and fix/test the shared parser before building a second parser.
- If a database version upgrade risks existing data, stop and validate the upgrade on a disposable browser profile first.

## Validation result and next action

Synthetic M3 browser validation is complete in Chrome 109. The master fixture displayed both expected variants: 1280×720 at 2,800,000 bps and 854×480 at 1,200,000 bps. A harmless non-HLS text part produced a saved `playlist-parse-failed` analysis; the UI reported `Raw evidence unchanged`, with source SHA-256 `0cdbb205e6229c5d79b91ea9d35fbf17ac5f6ba623073fe58aee96d5c5fef6c0`. The synthetic parser slice is validated for success display, failure recording, reload persistence, and workspace export/import. The next meaningful validation is against an actual Anixio playlist body when available. Do not infer Anixio behavior from synthetic fixtures.
