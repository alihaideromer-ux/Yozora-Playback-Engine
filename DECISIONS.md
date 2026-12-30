# Investigation Lab Decisions

This log records durable decisions and why they were made. New decisions are appended; do not silently rewrite history. If a decision changes, add a superseding entry and link the earlier one.

## D-001 — Extend the existing HLS Lab; do not replace it

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decision:** Build the Investigation Lab as an organizational/evidence layer around the existing HLS Lab. Keep Playback Studio, Provider Lab, Playlist Inspector, Embed Explorer, Source Registry, diagnostics, and other working modules intact.
- **Why:** The existing HLS Lab already contains valuable playback and provider tooling. Replacing it would duplicate working capability and introduce unnecessary regression risk.
- **Consequences:** First inspect and reuse the existing repository structure. New investigation screens/modules should integrate with the existing Lab rather than create a parallel standalone app.

## D-002 — Continuity is a first-class project requirement

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decision:** Every project and investigation must have a purpose, lifecycle state, evidence/decision links, and a recoverable next action. Every meaningful session ends with an updated checkpoint.
- **Why:** Work must remain reconstructable after interruptions, long breaks, context loss, or changes in collaborators.
- **Consequences:** Durable records live in the repository, not only in chat. Project lifecycle and purpose achievement are tracked separately.

## D-003 — Separate raw evidence from structured analysis

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decision:** Preserve original capture exports and metadata unchanged. Store parsed/indexed/normalized analysis separately and make it reproducible from raw evidence.
- **Why:** Parser improvements, new hypotheses, and re-analysis must not destroy the original source or force another capture.
- **Consequences:** The importer must retain original part order, totals, timestamps, payload, and integrity state. Structured analysis references its raw source.

## D-004 — Use a local-first, portable storage direction

- **Date:** 2026-12-28
- **Status:** Direction accepted; implementation pending feasibility test
- **Decision:** Start with browser-local persistence (IndexedDB for structured records and raw payload blobs) and portable JSON/ZIP exports with a manifest and integrity checks.
- **Why:** Investigations should work without a backend and remain portable across sessions and machines.
- **Consequences:** Before implementation, test browser quota behavior, payload size, export/import round trips, schema versioning, and interrupted import recovery. Do not assume quotas or performance.

## D-005 — Model relationships with stable IDs, not a rigid tree

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decision:** Use stable IDs and explicit links among projects, investigations, experiments, captures, evidence, findings, decisions, and checkpoints. The visible hierarchy is navigational; evidence and findings may cross-reference records.
- **Why:** A single capture can support multiple findings, and a finding may compare evidence from multiple experiments.
- **Consequences:** Renaming a record must not break relationships. Relationship integrity should be validated during import/export.

## D-006 — Anixio is the first investigation and Episode 1 is the matched comparison target

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decision:** Register Anixio as the first investigation. Compare Episode 1 SUB against Episode 1 DUB using the same server/settings.
- **Why:** The existing complete SUB capture is Episode 2 while the complete DUB capture is Episode 1; episode mismatch makes that pair unsuitable for attributing differences to track selection.
- **Consequences:** Preserve both existing captures. Acquire Episode 1 SUB next. Page-path-derived track labels remain LOW confidence until direct player evidence confirms them.

## D-007 — M0 is documentation and recovery only

- **Date:** 2026-12-28
- **Status:** Accepted
- **Decision:** Complete and validate the continuity foundation before adding application code or UI.
- **Why:** The project needs a reliable map and exact recovery route before the feature surface grows.
- **Consequences:** No new UI, database, parser, importer, provider code, Worker changes, deployment, or Tsukiro integration in M0.

## D-008 — Investigation Lab is an internal HLS Lab module

- **Date:** 2026-12-29
- **Status:** Accepted
- **Decision:** The Investigation Lab belongs inside the existing HLS Lab workspace and is opened from within it. Its implementation may use a separate page/module under `preview/`, but it is not a separate top-level application.
- **Why:** The goal is to extend the existing Lab with durable investigation and evidence management while preserving the established workspace and its playback/provider tools.
- **Consequences:** Keep its entry point in the HLS Lab navigation/tool grid. Describe and plan it as an integrated Lab module, not as a standalone product or parallel application.


## D-009 — Reuse the existing HLS playlist parser for structured analysis

- **Date:** 2026-12-29
- **Status:** Accepted
- **Decision:** The Investigation Lab will call the existing `preview/playlist-inspector.js` parser rather than implement a second HLS parser. Structured analysis will be stored separately from immutable raw evidence and linked to the exact source part and SHA-256 digest.
- **Why:** The HLS Lab already has a parser and regression tests for master playlists, media playlists, variants, renditions, segments, and related metadata. A second parser would duplicate behavior and risk inconsistent results.
- **Consequences:** Add a versioned analysis record layer and a narrow UI to analyze a selected raw part. Persist sanitized summaries only; never copy signed URLs, credentials, key URIs, or raw playlist text into analysis records. Validate against actual Anixio playlist bytes before claiming real-evidence support.
