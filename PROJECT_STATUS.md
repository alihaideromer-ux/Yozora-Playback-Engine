# Investigation Lab Project Status

Updated: 2026-12-28

## Project identity

- **Project ID:** LAB-001
- **Name:** Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **Active workstream:** M0 — Continuity foundation
- **Base branch:** `lab-provider-platform-v1`
- **Base commit:** `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`
- **Working branch:** `feat/lab-investigation-workspace-v1`
- **Last verified documentation commit before final checkpoint refresh:** `5fdea29401facb8ceb67d6e9af0235634d578b10`
- **Scope:** Durable organization and recovery for streaming research. No changes to playback runtime, provider adapters, Worker behavior, Tsukiro, or production routing in M0.

## Objective

Extend the existing HLS Lab into an Investigation Lab without replacing the working HLS Lab. The Lab should preserve original evidence, structure it for analysis, and make investigations recoverable across sessions and branches.

A fresh session should be able to answer:
1. What is this project and why does it exist?
2. What investigations and experiments are open?
3. What evidence has been collected, and is it complete?
4. What is established, uncertain, or disproven?
5. What is the exact next action?

## M0 acceptance criteria

- [x] Verify repository, target branch, base commit, and PR boundary.
- [x] Create an isolated feature branch from the verified provider-platform head.
- [x] Establish the four continuity documents.
- [x] Record Lab purpose and scope boundaries.
- [x] Register Anixio as the first investigation.
- [x] Record known capture inventory and comparison gaps.
- [x] Fetch and cross-check all four documents and their links/record IDs.
- [x] Simulate a clean-session recovery using only the four documents; project purpose, active investigation, capture inventory, evidence limitations, and next action were recoverable.
- [x] Verify the feature branch is exactly four commits ahead of the selected base, with only the four intended documentation files added.

**M0 status: Complete.** The first implementation milestone is now eligible for scoping; no application code has been started.

## Repository baseline and branch boundary

Repository: [Yozora-Playback-Engine](https://github.com/alihaideromer-ux/Yozora-Playback-Engine)

- Base branch `lab-provider-platform-v1` was verified at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`.
- The feature branch `feat/lab-investigation-workspace-v1` was created from that exact commit.
- The branch comparison confirmed four commits ahead, zero behind, and exactly four added documentation files.
- PR #33 is open and unmerged, based on `main`; this Investigation Lab branch does not merge or retarget it.
- PR #34 (Lab UI redesign) is merged into the provider-platform workstream.
- PR #35 (Anixo source profile) is merged, but its recorded target was `test/anixo-playlist-host`, not `lab-provider-platform-v1`. Do not assume its code is present in this branch. Inspect and reconcile it deliberately if needed.
- PR #36 is a separate open Android WebView probe. Do not mix it into this workstream.
- Existing provider workflow and provider checkpoint docs remain the provider-specific technical source of truth.

## Existing Lab capabilities

The provider-platform baseline already contains a substantial HLS Lab in `preview/index.html`, including Playback Studio, Provider Lab, Playlist Inspector, Embed Explorer, Source Registry, Proxy Compatibility, Provider Compatibility, Embed Adapter, Customization Studio, and Diagnostics.

M0 adds no UI or runtime code. The existing Lab remains the engine for playback/provider experiments; the Investigation Lab adds durable structure around it.

## Data and architecture direction

The proposed hierarchy is navigational, not a rigid database tree:

`Lab → Project → Investigation → Experiment/Capture → Evidence → Finding`

Records may reference one another across experiments and investigations. Each record should have a stable ID, purpose, lifecycle state, and history.

Two data layers:
1. **Raw evidence:** original export, part order and totals, metadata/timestamps, reassembled body, integrity/completeness information. Preserve it unchanged.
2. **Structured analysis:** parsed event timeline, request/response relationships, HLS master/media details, variants, segments, track/server context, errors, and observations. It must be rebuildable from raw evidence.

Initial storage direction: local-first; IndexedDB for records and raw payload blobs; portable JSON/ZIP export with manifest, schema version, relationships, and integrity checks. Confirm browser/storage constraints with a small feasibility test before implementing persistence.

## First vertical slice after M0

Create investigation → import capture → validate parts/integrity → save raw and structured data → close/reopen → recover the same investigation and evidence.

Import must support incomplete/resumable multi-part captures, duplicate/missing-part detection, and explicit validation status. Do not require users to paste large capture bodies into chat.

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

- Confirm whether the Anixo source-profile changes from PR #35 should be integrated into the provider-platform baseline, without mixing that integration into the completed M0.
- Validate whether browser IndexedDB quotas and export sizes support the expected capture payloads.
- Define a safe, portable capture format and integrity strategy before implementing import.

## Non-goals for M0

- No new Lab UI screens.
- No parser, database, or importer implementation.
- No provider resolver or playback changes.
- No live provider experiments.
- No merge, deployment, Worker change, or Tsukiro integration.
- No merging or retargeting unrelated PRs.

## Related records

- [Lab index](LAB_INDEX.md)
- [Decision log](DECISIONS.md)
- [Recovery checkpoint](CHECKPOINT.md)
- [Existing provider workflow](docs/provider-lab-workflow.md)
- [Existing provider checkpoint](docs/provider-platform-checkpoint.md)
