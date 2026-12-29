# STX Lab — Parsed Playlist Ingestion

Date: 2026-12-29
Status: First repository-level ingestion slice; browser UI integration is a later step.
Branch: `feat/lab-investigation-workspace-v1`

## Purpose

Connect the existing `YozoraPlaylistInspector` parser to the persistent STX Playlist Workspace without changing the current Inspector UI or playback path.

## Implemented

- `src/stx-playlist-ingestion.js` accepts a parsed HLS master or media playlist and a source observation.
- It verifies that the target playlist belongs to the requested workspace.
- It creates a source record, typed resource records (variants, renditions, segments, keys, maps), and a versioned analysis record.
- It updates the playlist's current source/resource/analysis references and workspace activity metadata.
- It emits `playlist.ingested` and `playlist.analyzed` events sharing a correlation ID; the second event identifies the first as its cause.
- `src/stx-workspace-repository.js` now exposes `saveRecords`, validating a batch and persisting it through the repository driver's single `putMany` operation.
- The parser's raw text and raw source URL are not copied into durable STX records. URL metadata uses `STXContracts.redactLocation`, retaining host and query-key names while omitting path and query values.
- The original input can be identified by SHA-256 and byte length supplied by the caller; this operation does not itself create or alter raw evidence.

## Validation

`tests/stx-playlist-ingestion.test.js` uses the deterministic synthetic HLS master fixture and a memory repository driver. It checks resource creation, playlist/workspace linkage, event correlation/causation, persistence after reopening, invalid playlist rejection, digest validation, and that a test token and raw path do not appear in saved records.

## Boundaries

- This is a repository/service layer, not yet wired into the live Playlist Inspector UI.
- The caller remains responsible for obtaining the playlist response and computing its SHA-256/byte length.
- Immutable raw evidence remains owned by the existing Investigation Lab evidence store until its browser bridge is separately validated.
- No provider order, playback behavior, Worker routes, production deployment, or existing Investigation Lab records are changed.
- The current batch write is atomic for records through the IndexedDB driver's `putMany`; event append occurs after the record batch as a separate operation.

## Next validation

1. Confirm the new ingestion test in GitHub Actions on the supported Node matrix.
2. Later, in one browser origin with initialized Investigation Lab storage, validate the external evidence reference bridge.
3. Add a deliberate UI entry point that calls the ingestion service from Playlist Inspector, then verify reopening the same workspace.
