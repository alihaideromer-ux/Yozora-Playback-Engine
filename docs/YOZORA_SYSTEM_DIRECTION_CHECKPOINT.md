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

## Provider Engineering Lab and reusable knowledge

The provider experience should evolve into a **guided Provider Engineering Lab**. Yozora should not merely store provider integrations; it should accumulate reusable knowledge about how streaming systems work and use that knowledge to guide future integrations.

### Provider blueprints

Every integrated provider should have an inspectable blueprint that explains its complete mechanism, not just its adapter interface or resolved URL. Opening an existing provider should reveal:

- **Discovery:** how titles, episodes, and available sources are found.
- **Extraction and resolution:** how the provider obtains a source, playlist, or embedded stream.
- **Authentication:** token, cookie, session, signature, and credential behavior.
- **Playlist and resources:** master/media playlist structure, variants, renditions, segments, keys, maps, subtitles, and dependencies.
- **Delivery:** required headers, referers, origins, proxy behavior, host restrictions, and resource access rules.
- **Playback:** supported playback paths and known working configurations.
- **Failure and recovery:** expiry, refresh, retries, fallback, and recovery behavior.
- **Evidence and confidence:** original captures, request traces, playlist samples, test results, known limitations, and which conclusions are confirmed, suspected, or unknown.

The blueprint should preserve how the mechanism was discovered and what evidence supports each conclusion. It must distinguish observed facts from assumptions and unresolved questions.

### Provider classification

Providers should be classified across independent dimensions. A provider can have multiple classifications at once; these are descriptive capabilities and behaviors, not mutually exclusive provider types.

- **Authentication:** tokened, cookie-based, session-based, public, or other.
- **Validity:** expirable, renewable, one-time, or persistent.
- **Authorization:** signed URL, signature parameters, session-bound, or other access controls.
- **Delivery:** direct, proxy-required, header-dependent, origin/referer-dependent, or other.
- **Playlist behavior:** static, dynamic, multi-variant, or otherwise specialized.
- **Resource behavior:** public or protected segments, key-dependent resources, and other dependencies.
- **Playback:** native HLS, hls.js, DASH, embedded player, or other supported paths.
- **Reliability and environment:** stable, intermittent, rate-limited, region-dependent, or other observed conditions.

Classification must be evidence-backed and allow unknown or unverified values. It should be possible to compare providers by shared characteristics and find all providers affected by a particular mechanism.

### Classification-to-strategy guidance

Classification should drive useful next steps rather than act as passive labels. The Lab should connect each identified behavior to relevant investigation procedures, implementation strategies, and regression tests. For example:

- **Tokened:** locate token origin, scope, propagation, and refresh behavior.
- **Expirable:** measure validity and determine what fails at expiry.
- **Renewable:** identify and test the renewal path.
- **Cookie/session-based:** identify required session state and verify continuity across requests.
- **Signed URLs:** investigate signature dependencies and validity boundaries.
- **Header-dependent:** identify required headers and verify they survive delivery and proxying.
- **Rate-limited:** characterize response behavior and test an appropriate retry/backoff policy.
- **Dynamic playlists:** observe playlist updates and changing resource references.
- **Encrypted:** identify the playlist's encryption requirements and validate supported, authorized playback paths.
- **Region-dependent:** record environment-specific access behavior and test within supported environments.

The Lab should explain why a strategy is recommended, show the evidence behind the classification, and record whether the strategy has been verified for that provider. It should not blindly apply a generic rule where provider-specific behavior differs.

### Three connected knowledge layers

Keep three related concepts distinct:

1. **Provider Blueprint:** provider-specific mechanism, configuration, capabilities, evidence, limitations, and test history.
2. **Mechanism Library:** reusable technical patterns such as token renewal, signed URLs, cookie sessions, header dependencies, playlist rewriting, and resource authorization.
3. **Strategy Library:** reusable procedures for discovering, investigating, implementing, diagnosing, and validating those patterns.

Provider blueprints reference the mechanisms they use and the strategies that have been tested against them. Mechanism and strategy knowledge can be reused across providers without duplicating provider-specific extraction logic.

### Guided provider onboarding

Adding a provider should become a guided sequence:

`Discover → Investigate → Classify → Select Strategies → Implement Adapter → Run Integrated Tests → Register Blueprint`

The Lab should reuse existing provider blueprints and the mechanism/strategy libraries to guide each stage. It should identify what is already understood, what can be reused, what evidence is missing, and what still needs testing.

A provider is not complete merely because extraction returns a URL. Its normalized source must pass the shared lifecycle: discovery, resolution, playlist/resource inspection, delivery, playback, diagnostics, failure handling, and regression validation.

### Continuous knowledge accumulation

Every completed investigation should improve the reusable knowledge base. Confirmed findings can update a provider blueprint, mechanism description, strategy guidance, capability declarations, compatibility rules, and regression tests. Failed or uncertain findings should remain traceable without being promoted to verified knowledge.

**Expected outcome:** the first provider teaches Yozora how to handle a mechanism; later providers that use the same mechanism can reuse that knowledge. Opening an existing provider teaches us how it works, while starting a new provider gives us a guided path through the entire engineering process.


## Product identity: STX Lab

The agreed name for the unified, playlist-centric streaming engineering environment is **STX Lab**, with **StreamX Lab** as its expanded name.

- **Primary product name:** STX Lab
- **Full name:** StreamX Lab
- **Short identity/mark:** STX
- **Descriptor:** Streaming Systems Engineering

STX Lab is the overarching engineering environment for playlist workspaces, provider blueprints, mechanism and strategy libraries, investigations, delivery, playback, diagnostics, and regression validation. It is not limited to HLS or to the former Investigation Lab.

This naming decision establishes the product identity only. It does not authorize repository renaming, package renaming, deployment changes, or changes to existing URLs and integrations; those should be considered separately during implementation planning.


## STX Lab architecture audit

The initial repository-level audit is recorded in [docs/STX_LAB_ARCHITECTURE_AUDIT.md](STX_LAB_ARCHITECTURE_AUDIT.md). It maps the current engine, Lab modules, persistence islands, Worker boundary, identified gaps, proposed shared domain concepts, and the recommended first end-to-end playlist vertical slice.

The audit is a planning artifact, not an implementation or deployment authorization. Existing module-specific checkpoints remain authoritative for their verified implementation and test status.

The shared domain model and cross-runtime contract proposal is recorded in [docs/STX_LAB_SHARED_DOMAIN_CONTRACTS.md](STX_LAB_SHARED_DOMAIN_CONTRACTS.md). It defines versioned record envelopes, stable identities, relationships, browser/Worker correlation events, data ownership and persistence classes, and first vertical-slice acceptance tests. This remains a design proposal; implementation is the next phase.
