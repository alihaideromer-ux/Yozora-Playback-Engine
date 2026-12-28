# Investigation Lab Project Status

Updated: 2026-12-29

## Project identity

- **Project ID:** LAB-001
- **Name:** Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **Active workstream:** M2 — Investigation Lab workspace integration
- **Base branch:** `lab-provider-platform-v1`
- **Base commit:** `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`
- **Working branch:** `feat/lab-investigation-workspace-v1`
- **M1 plan:** [M1_PLAN.md](M1_PLAN.md)
- **Scope:** Durable organization and recovery for streaming research. M1 does not change playback runtime, provider adapters, Worker behavior, Tsukiro, or production routing.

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
- [x] Verify the feature branch was six commits ahead after final M0 updates, zero behind, with only the four intended continuity files at that milestone.

### M1 — First vertical slice feasibility

<badge color="success">Complete</badge>

- [x] Inspect existing Lab page and module structure.
- [x] Identify separate-page integration pattern.
- [x] Define minimum records and relationships.
- [x] Define browser IndexedDB multipart persistence and export/import probe.
- [x] Run real-browser storage feasibility probe in Chrome 109.
- [x] Record reload persistence, duplicate rejection, missing-part detection, and capture export results.
- [x] Implement project/investigation/capture creation, raw multipart storage, SHA-256, workspace export/import, and recovery page.
- [x] Add visible capture selection so imported captures can be opened directly.
- [x] Import the downloaded workspace JSON in Incognito and recover the original capture with 2/2 parts, 13,685 bytes, no missing parts, and complete integrity status.

**M1 result:** the first usable local capture workflow is complete. The actual downloaded workspace file was imported in Incognito; capture `capture-my7rkayo-af42e8c` recovered both raw parts and displayed their byte lengths and SHA-256 digests. The synthetic 2 MiB IndexedDB probe also passed reload persistence and digest checks in Chrome 109. Quota and larger-payload behavior remain unmeasured and are non-blocking capacity questions.

**M2 status:** the Investigation Lab link is now present in the main workspace navigation and Engineering tools card grid (commit `4224228125fc14f3f851797bd05a0e13aeeee8fa`). Pull the branch, refresh the main Lab page in Live Server, and verify the link opens the standalone page. Browser smoke test is pending.

## Repository baseline and branch boundary

Repository: [Yozora-Playback-Engine](https://github.com/alihaideromer-ux/Yozora-Playback-Engine)

- Base branch `lab-provider-platform-v1` was verified at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`.
- The feature branch `feat/lab-investigation-workspace-v1` was created from that exact commit.
- PR #33 is open and unmerged, based on `main`; this Investigation Lab branch does not merge or retarget it.
- PR #34 (Lab UI redesign) is merged into the provider-platform workstream.
- PR #35 (Anixo source profile) is merged, but its recorded target was `test/anixo-playlist-host`, not `lab-provider-platform-v1`. Do not assume its code is present in this branch. Inspect and reconcile it deliberately if needed.
- PR #36 is a separate open Android WebView probe. Do not mix it into this workstream.
- Existing provider workflow and provider checkpoint docs remain the provider-specific technical source of truth.

## Existing Lab capabilities and integration point

The provider-platform baseline contains a substantial HLS Lab in `preview/index.html`, including Playback Studio, Provider Lab, Playlist Inspector, Embed Explorer, Source Registry, Proxy Compatibility, Provider Compatibility, Embed Adapter, Customization Studio, and Diagnostics.

The workspace overview already uses tool cards and links to separate pages/scripts. Existing standalone modules include Source Registry, Proxy Compatibility, Provider Compatibility, and Embed Adapter.

**Integration direction:** build the Investigation Lab as a separate `preview/investigation-lab.html` page, then add one tool-card and navigation link to the existing workspace after the storage probe passes. Keep investigation persistence independent from playback/provider scripts.

## Data and architecture direction

The proposed hierarchy is navigational, not a rigid database tree:

`Lab → Project → Investigation → Experiment/Capture → Evidence → Finding`

Records may reference one another across experiments and investigations. Each record should have a stable ID, purpose, lifecycle state, and history.

Two data layers:
1. **Raw evidence:** original export, part order and totals, metadata/timestamps, reassembled body, integrity/completeness information. Preserve it unchanged.
2. **Structured analysis:** parsed event timeline, request/response relationships, HLS master/media details, variants, segments, track/server context, errors, and observations. It must be rebuildable from raw evidence.

Initial storage direction: local-first; IndexedDB for records and raw payload blobs; portable JSON/ZIP export with manifest, schema version, relationships, and integrity checks. The browser probe supports IndexedDB for the tested 2 MiB workload; downloaded-file re-import and quota limits remain open.

### Probe artifact availability

- [x] Added isolated browser probe: `research/lab-storage-probe/index.html`.
- [x] Added dependency-free Node local server: `research/lab-storage-probe/serve-probe.js`.
- [x] Run the probe in Chrome 109 and record actual results: 4 × 512 KiB parts, reload recovery, SHA-256 integrity, JSON download, and clean-database round-trip passed.\n- [x] Downloaded workspace JSON was imported in a clean Incognito profile; import accepted 10 records.
- [ ] Verify the imported capture's raw parts and SHA-256 digests using the new capture list.
- [ ] Larger-payload/quota behavior remains unmeasured.

## M1 first vertical slice

Create project → create investigation → import multipart capture → validate parts/integrity → save raw and structured data → close/reopen → recover the same investigation and evidence.

Import must support incomplete/resumable multi-part captures, duplicate/missing-part detection, and explicit validation status. No HLS parsing is required in this first slice.

See [M1_PLAN.md](M1_PLAN.md) for record fields, test matrix, timebox, pass/fail criteria and non-goals.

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

### Investigation checkpoints

1. Establish page and resolver behavior.
2. Establish how audio tracks are represented.
3. Establish HLS master and media playlist behavior.
4. Compare matched SUB/DUB captures.
5. Test live player track switching.
6. Record implementation requirements for Yozora.

Current evidence establishes that the page-path classifier labels the Episode 1 capture DUB at LOW confidence. It does not establish that the live player independently detected or switched the audio track.

## Risks and open questions

- Larger-payload quota behavior remains unmeasured; the tested 2 MiB workload and the downloaded workspace-file import/recovery passed.
- Confirm whether merged PR #35 Anixo source-profile work should be integrated into provider-platform baseline; inspect ancestry and changed files before deciding.
- Structured HLS analysis and Anixio matched SUB/DUB capture remain later work; do not mix them into the M2 navigation integration.

## Non-goals for M1

- No HLS playlist parsing.
- No provider resolver or playback changes.
- No live Anixio capture ingestion.
- No cloud sync, backend APIs, or multi-user collaboration.
- No full relationship graph visualization.
- No merge, deployment, Worker change, or Tsukiro integration.

## Related records

- [Lab index](LAB_INDEX.md)
- [Decision log](DECISIONS.md)
- [Recovery checkpoint](CHECKPOINT.md)
- [M1 plan](M1_PLAN.md)
- [Existing provider workflow](docs/provider-lab-workflow.md)
- [Existing provider checkpoint](docs/provider-platform-checkpoint.md)
