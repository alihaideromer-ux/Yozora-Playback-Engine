# Investigation Lab Project Status

Updated: 2026-12-29

## Project identity

- **Project ID:** LAB-001
- **Name:** Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **Active workstream:** M3 — integrate the existing HLS playlist parser with preserved raw evidence
- **Base branch:** `lab-provider-platform-v1`
- **Base commit:** `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`
- **Working branch:** `feat/lab-investigation-workspace-v1`
- **Scope:** Durable organization and recovery for streaming research. The Investigation Lab is an internal module of the existing HLS Lab, not a separate top-level application. M1/M2 do not change playback runtime, provider adapters, Worker behavior, Tsukiro, or production routing.

## Objective

Extend the existing HLS Lab into an Investigation Lab without replacing the working HLS Lab. The Lab should preserve original evidence, structure it for analysis, and make investigations recoverable across sessions and branches.

A fresh session should be able to answer:
1. What is this project and why does it exist?
2. What investigations and experiments are open?
3. What evidence has been collected, and is it complete?
4. What is established, uncertain, or disproven?
5. What is the exact next action?

## Milestones

### M0 — Continuity foundation

<badge>Complete</badge>

- [x] Verify repository, target branch, base commit, and PR boundary.
- [x] Create an isolated feature branch from the verified provider-platform head.
- [x] Establish four continuity documents.
- [x] Record Lab purpose, scope, Anixio investigation, capture inventory and comparison gaps.
- [x] Cross-check documents and perform clean-session recovery simulation.

### M1 — First vertical slice feasibility

<badge color="success">Complete</badge>

- [x] Verify browser-local IndexedDB persistence in Chrome 109.
- [x] Implement project/investigation/capture creation, raw multipart storage, SHA-256, workspace export/import, and recovery page.
- [x] Verify reload recovery, duplicate rejection, and missing-part detection.
- [x] Import the actual downloaded workspace JSON in Incognito.
- [x] Recover the original capture with 2/2 parts, 13,685 bytes, no missing parts, and complete integrity status.

**M1 result:** the first usable local capture workflow is complete. Capture `capture-my7rkayo-af42e8c` recovered both raw parts from the downloaded workspace file in Incognito. Both byte lengths and SHA-256 digests matched. The separate synthetic 2 MiB IndexedDB probe also passed reload persistence and digest checks in Chrome 109. Quota and larger-payload behavior remain unmeasured and are non-blocking capacity questions.

### M2 — HLS Lab workspace integration

<badge color="success">Complete</badge>

- [x] Add Investigation Lab entry to the existing HLS Lab navigation and Engineering tools grid.
- [x] Verify that it opens from inside the HLS Lab workspace.
- [x] Confirm the page is an internal Lab module, not a separate top-level application.

**M2 result:** the Investigation Lab is accessed from within the existing HLS Lab. Its page is a separate module/page in the same Lab workspace; it does not replace or fork the HLS Lab.

### M3 — First structured-analysis slice

<badge color="success">Synthetic validation complete · real Anixio evidence pending</badge>

- [x] Inspect the existing HLS Lab Playlist Inspector parser and its regression-test coverage.
- [x] Define a minimal analysis record linked to the exact raw capture part and source digest.
- [x] Add shared-parser integration and an isolated synthetic master-playlist test capture.
- [x] Add version-2 IndexedDB `analyses` store while preserving existing stores.
- [x] Add digest-verified, evidence-linked analysis records and compact results UI.
- [x] Include analyses in workspace export/import; preserve compatibility with older exports.
- [x] Verify synthetic master-playlist analysis is saved and survives reload with the same source digest.
- [x] Verify full workspace export/import in a fresh Incognito profile; 19 records accepted.
- [x] Verify the synthetic raw part and its linked analysis record both restore with the same SHA-256.
- [x] Verify displayed variant details against the synthetic fixture.
- [x] Verify invalid-text handling in Chrome 109; saved `playlist-parse-failed` and confirmed raw evidence unchanged (SHA-256 `0cdbb205e6229c5d79b91ea9d35fbf17ac5f6ba623073fe58aee96d5c5fef6c0`).
- [ ] Validate against an actual Anixio playlist body when available.

**M3 implementation and browser result:** the Investigation Lab loads the shared `preview/playlist-inspector.js`, stores sanitized analysis records separately, and links each record to the exact raw part and SHA-256. The user verified synthetic master-playlist analysis survives reload with the same digest. Full workspace export/import was tested in a fresh Incognito profile: 19 records were accepted, and both the 222-byte `SYNTHETIC-master.m3u8` raw part and its linked analysis record were restored with matching SHA-256 `e53a15a9bba151c1251f12b91254d1e773a9c90dd13516a8fa1d942a4526274d`. The synthetic fixture displayed both expected variants (1280×720 / 2,800,000 bps and 854×480 / 1,200,000 bps). A harmless non-HLS text part produced a saved `playlist-parse-failed` result, and the UI confirmed raw evidence unchanged; its digest was `0cdbb205e6229c5d79b91ea9d35fbf17ac5f6ba623073fe58aee96d5c5fef6c0`. Thus the synthetic M3 browser checks are complete. No actual Anixio playlist body has been validated, so no Anixio behavior is claimed. See [M3_PLAN.md](M3_PLAN.md) for the next validation gate.

## Repository baseline and branch boundary

Repository: [Yozora-Playback-Engine](https://github.com/alihaideromer-ux/Yozora-Playback-Engine)

- Base branch `lab-provider-platform-v1` was verified at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`.
- Working branch: `feat/lab-investigation-workspace-v1`.
- PR #33 is open and unmerged, based on `main`; this Investigation Lab branch does not merge or retarget it.
- PR #34 (Lab UI redesign) is merged into the provider-platform workstream.
- PR #35 (Anixo source profile) is merged, but its recorded target was `test/anixo-playlist-host`, not `lab-provider-platform-v1`. Do not assume its code is present in this branch. Inspect and reconcile it deliberately if needed.
- PR #36 is a separate open Android WebView probe. Do not mix it into this workstream.
- Existing provider workflow and provider checkpoint docs remain the provider-specific technical source of truth.

## Existing Lab capabilities and integration point

The provider-platform baseline contains the existing HLS Lab in `preview/index.html`, including Playback Studio, Provider Lab, Playlist Inspector, Embed Explorer, Source Registry, Proxy Compatibility, Provider Compatibility, Embed Adapter, Customization Studio, and Diagnostics.

The Investigation Lab is integrated into this workspace through its navigation and Engineering tools card. Its implementation page is `preview/investigation-lab.html`, opened from inside the HLS Lab. Other Lab modules also use separate pages/scripts; this is an internal module pattern, not a separate application.

Keep investigation persistence independent from playback/provider scripts.

## Data and architecture direction

The proposed hierarchy is navigational, not a rigid database tree:

`Lab → Project → Investigation → Experiment/Capture → Evidence → Finding`

Records may reference one another across experiments and investigations. Each record should have a stable ID, purpose, lifecycle state, and history.

Two data layers:
1. **Raw evidence:** original export, part order and totals, metadata/timestamps, reassembled body, integrity/completeness information. Preserve it unchanged.
2. **Structured analysis:** parsed event timeline, request/response relationships, HLS master/media details, variants, segments, track/server context, errors, and observations. It must be rebuildable from raw evidence.

Initial storage direction: local-first; IndexedDB for records and raw payload blobs; portable JSON/ZIP export with manifest, schema version, relationships, and integrity checks. Browser testing supports the implemented workflow for the tested captures and a synthetic 2 MiB workload. Larger quota limits remain unmeasured.

## Active investigation: Anixio

- **ID:** INV-ANIXIO-001
- **Question:** How does Anixio resolve and deliver SUB/DUB playback?
- **Lifecycle:** Active
- **Purpose achievement:** Partially achieved

### Capture inventory

1. **ANX-E02-SUB-001** — Episode 2 SUB, complete. Earlier controlled capture. Master body 850 bytes, three variants; media body 46,306 bytes, 355 segments, duration about 1,419.96 seconds, host `media2.anix.re`. Track metadata is inferred from page path and is LOW confidence.
2. **ANX-E01-DUB-001** — Episode 1 DUB, complete, 42/42 parts. Master body 850 bytes, three variants (1080p/720p/480p); media body 46,306 bytes, 355 segments, duration about 1,420.00 seconds, host `media2.anix.re`. Track label is from page-path context and is LOW confidence.
3. **ANX-E01-SUB-001** — Episode 1 SUB, not yet captured. This is the next required matched capture.

Do not use the Episode 2 SUB and Episode 1 DUB pair to infer track-specific differences. The next comparison must match episode, server, and settings: Episode 1 SUB versus Episode 1 DUB.

## Risks and open questions

- Larger-payload browser quota behavior remains unmeasured.
- Confirm whether merged PR #35 Anixo source-profile work should be integrated into provider-platform baseline; inspect ancestry and changed files before deciding.
- Real-evidence structured HLS analysis remains pending until an actual Anixio playlist body is imported into the Investigation Lab. Synthetic parsing, variant display, invalid-input failure recording, raw-evidence immutability, reload persistence, and workspace export/import are verified. See [M3_PLAN.md](M3_PLAN.md).
- Anixio matched Episode 1 SUB/DUB capture remains a separate investigation task.

## Scope boundaries

- No HLS playlist parsing was required for M1/M2.
- No provider resolution or playback changes.
- No live Anixio capture ingestion.
- No cloud sync, backend APIs, or multi-user collaboration.
- No merge, deployment, Worker change, or Tsukiro integration without explicit authorization.

## Related records

- [Lab index](LAB_INDEX.md)
- [Decision log](DECISIONS.md)
- [Recovery checkpoint](CHECKPOINT.md)
- [M1 plan](M1_PLAN.md)
- [M3 plan](M3_PLAN.md)
- [Existing provider workflow](docs/provider-lab-workflow.md)
- [Existing provider checkpoint](docs/provider-platform-checkpoint.md)

## STX Probe partial-batch import fix — 2027-01-01

- Dedicated preview-only branch: `fix/stx-probe-partial-batch-import`, based on PR #37 head `2aff0f91170ed6d911f4cbcc5d9dab0111c6b91b`. Draft PR #41 targets `feat/lab-investigation-workspace-v1`; no merge or production deployment.
- Reproduced the exact user-reported failure in source: `window.stxRenderEvidenceIntelligence` referenced `providerData.workspaceId`, but `providerData` was never declared. The connector therefore threw during the analysis/render stage after the raw batch had already been imported, withheld its receiver ACK, and left the inbox batch pending for retry.
- Evidence-intelligence reports now include `workspaceId`; provider detail and provider-learning rendering use `report.workspaceId`.
- Refactored connector batch handling: successful durable workspace import is now separated from optional analysis and UI rendering. Import/persistence failure still leaves a batch unacknowledged. Analysis/render failure is surfaced as an analysis-pending status but does not strand already-persisted raw evidence in the receiver inbox.
- Poll status now counts successful and failed batches independently. When some succeed and others fail, the Lab displays `PARTIAL SYNC`, the number still pending retry, and the failing stage/message; later successes cannot overwrite that partial status.
- Regression coverage added for report workspace identity, analysis failure after durable import, renderer failure after durable import, and persistence failure remaining non-ACK-eligible. Inline syntax test asserts the undefined `providerData` reference is absent.
- Plan: `docs/STX_PROBE_PARTIAL_BATCH_IMPORT_PLAN.md`.
- Implementation/test commits: `e797a80` plan; `d8c9f64` report workspace identity; `c1460e6` provider renderer; `63c26c0` batch-stage separation/partial status; `13db047` report identity test; `e5becd2` renderer scope test; `76c2809` import/analysis regression tests; `a37dc85` Node 13 assertion compatibility.
- Validation: GitHub Actions and preview deployment pending. Existing pending inbox batches are not deleted or reset; after preview update and refresh, the Lab should retry them and acknowledge only after durable import.
