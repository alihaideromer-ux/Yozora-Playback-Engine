# Yozora System Direction Checkpoint

Updated: 2026-12-29

## Decision

Yozora will be designed and developed as a **playlist-centric streaming engineering system**. The playlist is the central working object and the organizing context for the streaming domain—not merely an input file handled by one inspector.

The goal is one coherent system and one continuous workflow, rather than a collection of individually polished but disconnected modules.

## Core principle

**Every capability must participate in the same playlist lifecycle and share its context.**

A module is not considered complete simply because it works in isolation. It must also exchange the right state, evidence, results, and actions with the rest of Yozora.

## Target lifecycle

`Discover → Capture → Understand → Analyze → Test → Play → Diagnose → Improve → Validate → Reuse`

This is a connected loop. Findings and improvements should feed back into provider behavior, playback, diagnostics, regression validation, and future investigations without manually reconstructing context.

## Playlist workspace

A playlist entering Yozora should become a persistent, identifiable workspace/context from which the relevant capabilities are available.

The workspace should bring together:

- **Identity and context:** title/episode where known, provider, source, playlist identity, relationships, provenance, and lifecycle.
- **Playlist structure:** master/media playlists, variants, renditions, segments, keys, maps, subtitles, and referenced resources.
- **Delivery:** request details, headers, origin behavior, proxying, extraction, CORS, and delivery compatibility.
- **Playback:** playback sessions, quality/audio/subtitle selection, recovery, source switching, and failover.
- **Analysis:** parsing, inspection, comparison, validation, and structured interpretation.
- **Investigation:** raw captures, preserved evidence, experiments, findings, confidence, and reproducibility.
- **Diagnostics and improvement:** correlated errors, provider health/capabilities, regression cases, reusable rules, and implementation feedback.

The architecture should support HLS first while allowing other streaming formats and delivery types—such as DASH manifests and embedded streams—to participate in the same overall workspace model.

## Shared continuity requirements

1. **Stable identities:** playlists, resources, providers, sources, requests, sessions, captures, evidence parts, analyses, findings, and tests need stable IDs and explicit relationships.
2. **Shared context:** modules must be able to follow relationships across ingestion, delivery, playback, diagnostics, and investigation.
3. **Connected data lifecycle:** a result created in one capability should be discoverable and usable by the others without repeated manual export/import.
4. **Explicit data ownership:** shared contracts and storage interfaces should replace accidental duplication and unrelated module-specific state where appropriate.
5. **Preserved evidence:** original raw evidence remains immutable; analysis is derived, traceable, and rebuildable.
6. **Appropriate persistence and sync:** durable workspace records and settings should have a defined sync policy; ephemeral device state and secrets must be handled separately.
7. **End-to-end validation:** test complete workflows across module boundaries, not only isolated screens or unit-level features.

Playlist-centric does **not** mean forcing every byte into one database. It means the playlist workspace is the shared domain context, while storage, runtime, and deployment boundaries remain explicit.

## Product/workflow direction

The playlist workspace is the primary working experience. Global libraries, lists, and navigation can help locate playlists and workspaces, but they are views and entry points—not the underlying architecture.

Users should not have to repeatedly choose a tool, re-enter the same context, or manually carry results between disconnected pages. The system should guide work through the lifecycle and expose the relevant capabilities when they are needed.

## Development rule

Do not optimize one module while the rest of the system becomes increasingly out of sync.

For each substantial change:
- identify which stage of the playlist lifecycle it serves;
- identify which shared records and contracts it reads or produces;
- connect its output to the next relevant stage;
- validate the cross-module path;
- record what is verified, pending, or unsupported.

Prefer a small, high-leverage end-to-end slice over broad isolated feature work. Test risky assumptions early and preserve existing working playback, provider, Worker, and evidence behavior.

## Next engineering phase

1. Audit the complete engine against the target lifecycle: user journey, modules, data ownership, persistence, synchronization, dependencies, and current gaps.
2. Map existing modules into the playlist workspace and identify duplicated or disconnected state.
3. Define shared identities, event/correlation model, storage boundaries, and sync policy.
4. Select one high-leverage vertical slice and connect it end to end before migrating the rest.
5. Track progress by lifecycle coverage and cross-module coherence—not by isolated module feature counts.

## Repository and change boundaries

This checkpoint records product and architecture direction; it does not authorize merging branches, retargeting existing pull requests, changing production routing, or deploying.

Continue to preserve the current isolated workstreams and their verified behavior. Reconcile branch ancestry and existing changes deliberately before broad integration.

## Source of truth

This document records the system-wide direction agreed on 2026-12-29. Existing module-specific checkpoints remain authoritative for their detailed implementation status and test evidence until they are deliberately reconciled with the system-wide audit.

## Provider integration principle

Provider onboarding should be an adapter/integration task within the shared playlist lifecycle—not a separate implementation of the streaming system.

A provider should contribute its provider-specific capabilities and behavior through a defined contract. Yozora's shared systems should then handle the common stages:

1. **Discover:** identify provider support and available content.
2. **Resolve:** obtain the source, playlist, or embedded stream.
3. **Normalize:** translate provider-specific output into the shared source and playlist model.
4. **Inspect:** parse the playlist and identify variants, renditions, segments, and dependencies.
5. **Deliver:** apply the appropriate request, header, proxy, origin, and resource policies.
6. **Play:** hand the normalized source to the existing playback engine.
7. **Diagnose:** correlate provider requests, delivery outcomes, playback sessions, and failures.
8. **Improve:** turn findings into provider capability updates, compatibility rules, and regression tests.

Provider-specific adapters remain responsible for genuinely provider-specific extraction, identity, request, and delivery behavior. Common playlist parsing, playback, diagnostics, investigation, evidence handling, and regression infrastructure should be reused wherever applicable.

Each provider integration should declare or expose its supported capabilities and requirements, and its outputs should carry stable provider/source/playlist identities and correlation context through the lifecycle.

**Expected outcome:** adding a provider becomes simpler and more predictable because it plugs into an established sequence. A new provider automatically benefits from the shared features and modules, while its results and failures become visible to the rest of Yozora. Provider integration is complete only when the end-to-end path works—not merely when extraction returns a URL.

