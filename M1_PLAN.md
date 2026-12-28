# M1 — First Vertical Slice Plan

Updated: 2026-12-29

## Goal

Prove that one investigation and one multi-part capture can be created, imported, validated, stored locally, closed, and recovered without relying on chat history or a backend.

**M1 acceptance outcome:** one durable investigation record and one capture record survive a browser reload, preserve the original raw capture parts, and expose a clear integrity/completeness state.

## Current repository findings

- The main Lab workspace is `preview/index.html`, a large existing page with a workspace overview and tool cards.
- The workspace overview currently links to Playback Studio, Provider Lab, Diagnostics, Playlist Inspector, Embed Explorer, Source Registry, Proxy Compatibility, and Provider Compatibility.
- Several tools already use separate pages and scripts, including `preview/source-registry.html`, `preview/proxy-compatibility.html`, `preview/provider-compatibility.html`, and `preview/embed-adapter.html`.
- The root `package.json` test script is Node-based. It does not currently provide a real browser IndexedDB environment.
- The branch has a Pages preview workflow, but a branch preview is not yet available for this new workstream. Do not claim browser feasibility from Node-only tests.

## Integration direction

Create the Investigation Lab as an internal module in the existing `preview/` workspace. Its implementation is a separate page (`preview/investigation-lab.html`) opened from the HLS Lab navigation/tool-card; it is not a separate top-level application.

Proposed page: `preview/investigation-lab.html`

Keep the first implementation isolated from playback/provider scripts. Reuse the existing visual system where practical, but avoid coupling persistence to the HLS engine.

Do not add the new card or page until the storage feasibility probe passes.

## Minimum vertical slice

1. Create a project record.
2. Create an investigation linked to the project.
3. Create an import session for a multipart capture.
4. Add capture parts in any order.
5. Detect duplicates, missing parts, conflicting totals, and inconsistent metadata.
6. Reassemble in part-number order only when the required parts are present.
7. Preserve the original parts and metadata as raw evidence.
8. Save a structured capture record that links to the raw evidence.
9. Reload the page and recover the project, investigation, import state, and capture.
10. Show incomplete imports as resumable, not failed or discarded.

No HLS parsing is required in the first vertical slice. Parsing can be a later, rebuildable analysis layer.

## Minimum record model

All records use stable IDs and schema versions. Names and labels are editable without changing identity.

### Project
- id
- schemaVersion
- name
- objective
- lifecycle
- purposeAchievement
- createdAt
- updatedAt

### Investigation
- id
- schemaVersion
- projectId
- title
- question
- lifecycle
- purposeAchievement
- createdAt
- updatedAt

### Import session
- id
- schemaVersion
- investigationId
- captureId
- expectedPartCount
- receivedPartNumbers
- missingPartNumbers
- duplicatePartNumbers
- state: receiving / incomplete / ready / invalid / committed
- metadata
- createdAt
- updatedAt

### Capture
- id
- schemaVersion
- investigationId
- episode
- track
- server
- capturedAt
- importSessionId
- rawEvidenceIds
- integrityState
- analysisState

### Raw evidence part
- id
- captureId
- partNumber
- totalParts
- originalPayload
- originalMetadata
- payloadByteLength
- digest
- receivedAt

### Finding (minimum placeholder)
- id
- investigationId
- statement
- confidence
- evidenceIds
- createdAt

Do not persist derived arrays such as reassembled event lists as the only source. Raw parts remain the source of truth.

## Storage feasibility probe

### Riskiest assumption

A browser-local IndexedDB store can reliably persist a realistic multipart capture payload, resume an incomplete import, and export/import it without corruption or losing original part boundaries.

### Probe requirements

Run in a real supported browser, not only Node:

1. Open an isolated probe page and create a versioned IndexedDB database.
2. Write synthetic payloads with realistic sizes and metadata into separate records.
3. Close/reopen the page and verify every record and byte length.
4. Import parts in shuffled order and confirm correct reconstruction.
5. Repeat a part and confirm it is marked duplicate without overwriting the original.
6. Omit a part and confirm the session remains resumable with the exact missing number.
7. Add a part with a conflicting total or metadata and confirm the session is marked invalid for review.
8. Export a manifest plus raw parts, then import into a clean database.
9. Compare payload lengths and cryptographic digests before and after round-trip.
10. Record measured storage, time, browser/version, and any quota errors.

Use synthetic data first. Do not use live signed URLs, cookies, tokens, or personal capture secrets in the probe.

### Pass criteria

- All test parts survive reload byte-for-byte.
- Part order is reconstructable regardless of arrival order.
- Duplicate and missing parts are detected accurately.
- Incomplete import resumes after reload.
- Export/import round-trip preserves all raw parts and metadata.
- Digest checks match.
- Quota errors are explicit and do not silently discard data.

### Fail/park criteria

If the target browser cannot meet persistence or quota requirements, stop and evaluate an alternative storage strategy before building the importer. Do not mask storage failure with in-memory state.

## Timebox

- First probe: 30–45 minutes.
- One focused fix/retest: up to 30 minutes.
- If the browser environment is unavailable, record the test as blocked. Do not substitute a Node-only mock and call the assumption proven.

## Probe artifact

The isolated probe is now available at `research/lab-storage-probe/index.html`. A dependency-free Node.js server compatible with the repository's Node 13-era environment is provided at `research/lab-storage-probe/serve-probe.js`.

From the repository root, run `node research/lab-storage-probe/serve-probe.js`, then open `http://127.0.0.1:8765/`. Run step 1, reload, run step 2, then steps 3 and 4. The page uses synthetic 4 × 512 KiB payloads and reports browser capability, persistence, digest, duplicate, missing, conflict, and round-trip results.

The real-browser probe was executed by the user in Chrome 109. Do not infer an OS version from the browser user-agent. IndexedDB was available. Four synthetic 512 KiB parts (2,097,152 payload bytes total) were written in shuffled order. Immediate reads, byte lengths, reconstruction, duplicate detection in the validation model, missing-part detection, conflicting metadata detection, and all four SHA-256 checks passed. After page reload, all four raw parts and the import session were recovered; all byte lengths and SHA-256 digests matched, and numeric reconstruction passed. A JSON export downloaded successfully (2,797,805 bytes). The clean-database round-trip restored all four parts and every byte-length and SHA-256 check passed.

**Interpretation:** IndexedDB is supported for this tested 2 MiB workload and survived reload. The probe's step 4 constructs the export envelope again from the persisted IndexedDB records and imports that generated object into a separate database; it does not read the downloaded JSON file from disk. Therefore, downloaded-file re-import remains untested. Browser quota limits and larger payload behavior also remain unmeasured. Duplicate/missing/conflicting cases were exercised in the probe's validation model; this does not yet prove production importer transaction semantics.

## First-slice browser results

The user tested `preview/investigation-lab.html` in Chrome 109 via VS Code Live Server. Confirmed: project/investigation/capture creation; two raw parts persisted across reload and were manually recovered; duplicate part 1 was rejected without overwriting the original; an incomplete 1-of-2 capture reported part 2 missing; capture JSON downloaded; workspace JSON downloaded and imported in Incognito.

**Final M1 recovery verification passed:** the actual imported capture `capture-my7rkayo-af42e8c` was selected in Incognito and recovered as 2/2 parts, 13,685 raw bytes, no missing parts, and `INTEGRITY: COMPLETE`. Both raw part records were present with their byte lengths and SHA-256 digests:
- Part 1, `README.txt`: 820 bytes; SHA-256 `85472dda4e177029ee2cc4177a443337e6363f836b42b210f6881f0b81f446ab`.
- Part 2, `styles.css`: 12,865 bytes; SHA-256 `69765c62e985c40cc3e59a170f0d149a75c357ac2fc07292cac8216b625d9144`.

This closes the actual downloaded-workspace-file import gap for the tested capture. The separate synthetic storage probe independently passed 2 MiB reload and digest checks. Browser quota and larger-payload limits remain unmeasured and are tracked as future capacity risks, not blockers to this first slice.

## Non-goals

- HLS playlist parsing.
- Provider resolution or playback changes.
- Live Anixio capture ingestion.
- Cloud sync or backend APIs.
- Multi-user collaboration.
- Search across all raw payload content.
- Full relationship graph visualization.
- Importing arbitrary external file formats beyond the first defined multipart envelope.

## Exit criteria

<badge color="success">Complete</badge>

M1 is complete. The browser workflow created the project, investigation, and capture; stored multipart raw evidence; rejected duplicate input; reported missing parts; exported a workspace JSON file; imported that actual downloaded file in Incognito; and recovered the selected capture with 2/2 parts, 13,685 bytes, no missing parts, and complete integrity status with both SHA-256 digests displayed.

**M2 integration is complete.** The Investigation Lab entry is available inside the existing HLS Lab workspace, and the user confirmed that it opens from there. The module remains a separate page within the same Lab, not a separate top-level application. The next milestone is to define a small, testable structured-analysis slice; see `CHECKPOINT.md`.
