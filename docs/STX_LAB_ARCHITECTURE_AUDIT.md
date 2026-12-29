# STX Lab — Architecture Audit

Date: 2026-12-29  
Repository: `alihaideromer-ux/Yozora-Playback-Engine`  
Audited branch: `feat/lab-investigation-workspace-v1`  
Audited head: `46276e548eafe54019e301981141ba68c0d2ae2b`  
Status: Initial repository-level audit; implementation and runtime verification are separate follow-up work.

## 1. Purpose

This document records the current architecture observed in the repository and compares it with the agreed STX Lab direction:

- STX Lab is a playlist-centric streaming engineering environment.
- A playlist is a persistent working context connecting discovery, source resolution, playlist/resource inspection, delivery, playback, diagnostics, investigation, evidence, findings, and regression tests.
- Provider integrations contribute provider-specific behavior while reusing shared platform capabilities.
- Provider blueprints, a reusable mechanism library, and a strategy library accumulate verified streaming knowledge.

This is an audit and planning checkpoint. It does not authorize merging, branch retargeting, deployment, production routing changes, Worker changes, or consumer-app changes.

## 2. Repository and change boundaries

- Current working branch: `feat/lab-investigation-workspace-v1`.
- Audited head at the time of review: `46276e548eafe54019e301981141ba68c0d2ae2b`.
- PR #33 remains open, unmerged, and draft. It targets `main`, with head branch `lab-provider-platform-v1`; do not assume the active Investigation Lab branch and PR #33 are interchangeable.
- Existing Investigation Lab status documents identify `lab-provider-platform-v1` at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806` as their base.
- PR #35's Anixo source-profile work was previously recorded as merged into a different test branch; its presence in this branch must not be assumed without ancestry/code inspection.
- Engine/browser tests target Node 13.14 compatibility; Worker tests run separately on Node 22.
- The Worker is a separate Cloudflare runtime. Its checked-in Wrangler configuration targets staging; deployment remains separately approved.

## 3. Current system map

### Consumer boundary

Consumer apps own catalogue browsing, app-specific watch UI, selected catalogue identity, episode/season identity, and continue-watching storage. They pass identity and user intent into the engine and consume normalized sources and playback interfaces.

### Browser engine

- `src/yozora-stream.js`: title discovery/identity handoff, provider resolution and fallback, normalized source output, provider health/capability/source-health access, and a separate playback-session save/restore facility.
- `src/yozora-playback.js` and `src/core/hls-engine.js`: player lifecycle, HLS/native playback, progressive playback support, tracks, recovery, failover, and player events.
- `src/provider-health.js`: provider resolution/health state.
- `src/provider-capabilities.js`: declared capability and observed source/subtitle information.
- `src/source-health.js`: source-level playback health and ranking.
- `src/provider-delivery-diagnostics.js`: in-memory delivery trace history and stage events.

### Lab experience

The current entry point is `preview/index.html`, titled Yozora HLS Lab. It contains or links to:

- Playback Studio
- Provider Lab
- Diagnostics
- Playlist Inspector
- Embed Explorer
- Source Registry
- Proxy Compatibility
- Provider Compatibility
- Investigation Lab

Several capabilities are separate pages/scripts. This is a valid current modular implementation, but the modules do not yet operate as one persistent playlist workspace.

### Investigation and evidence

`preview/investigation-lab.html` owns a local IndexedDB database named `yozora_investigation_lab_v1`, currently version 2, with `projects`, `investigations`, `captures`, `parts`, and `analyses` stores.

The Lab supports raw multipart evidence, integrity metadata, structured playlist analysis through the shared `preview/playlist-inspector.js` parser, JSON workspace export/import, and GitHub file synchronization through `investigations/shared-workspace.json`.

The raw-evidence preservation and digest-verification work is a valuable foundation and must remain intact. The Investigation Lab is currently a separate persistence island, not yet the shared persistence layer for playback, provider, and playlist records.

### Worker

`workers/yozora-proxy/src` contains provider-specific extraction adapters and shared Worker helpers for identity, source normalization, diagnostics, request/proxy policy, playlist rewriting, and media delivery. The Worker has its own Node 22 test suite and deployment lifecycle.

The Worker boundary should remain explicit. STX Lab should correlate its outputs and requests with browser-side playlist/source/session records; it should not collapse the Worker into browser storage or duplicate provider extraction in the UI.

## 4. Current persistence and state ownership

| Area | Current state/persistence | Audit observation |
|---|---|---|
| Provider health | Local storage key `yozora_provider_health_v1` | Separate store/module |
| Provider capabilities | Local storage key `yozora_provider_capabilities_v1` | Separate store/module; declared and observed data coexist in this registry |
| Source health | Local storage key `yozora_source_health_v1` | Separate store/module |
| Playback session | Orchestrator session key defaults to `yozora_playback_session_v1`; preview supplies its own key | Separate session restore mechanism |
| Delivery diagnostics | In-memory bounded history | Not a durable workspace record |
| Source Registry custom profiles | Browser local storage key `yozora-source-registry-v1`; built-ins are code-defined | Separate from provider blueprints and Investigation Lab |
| Provider Compatibility | Code-defined provider/classification data and helper functions | Useful seed data, not yet a shared evidence-backed classification record system |
| Investigation workspace | IndexedDB v2 plus JSON export/import and GitHub JSON sync | Durable local evidence workspace, isolated from other modules |
| Consumer watch progress | Owned by consumer apps | Correct ownership boundary; STX should receive context when needed, not take over consumer progress storage |
| Worker runtime | Separate Cloudflare runtime and request lifecycle | Needs correlation contracts across the runtime boundary |

These stores should not be blindly merged into one database. The next design task is to establish canonical record ownership, shared identifiers, repository interfaces, and sync rules, then migrate or bridge one slice at a time.

## 5. Existing capabilities that STX Lab should reuse

- Working provider orchestration and normalized source contract.
- Provider-specific Worker adapters and shared extraction/normalization/diagnostic helpers.
- Existing provider health, capability, and source-health logic.
- HLS playlist parser and its regression tests.
- Playlist Inspector, Proxy Compatibility, Provider Compatibility, Source Registry, and Embed Explorer.
- Playback SDK and its event/recovery behavior.
- Investigation Lab's IndexedDB evidence model, immutable raw parts, integrity checks, and portable workspace sync.
- Existing engine and Worker test suites.

STX Lab should connect and evolve these capabilities rather than replace them wholesale.

## 6. Main gaps against the agreed direction

### G1 — No canonical Playlist Workspace record

The current Playlist Inspector accepts a URL, retrieves and parses a playlist, and displays results. The Investigation Lab can analyze a saved raw part. There is not yet one persistent playlist record that both paths update and that other modules can open as shared context.

### G2 — No shared cross-module identity/correlation contract

Provider, source, request, session, capture, evidence, analysis, finding, and test concepts exist in different modules, but there is no demonstrated common ID and relationship model carried from provider resolution through Worker delivery and playback into investigation and regression.

### G3 — Separate state islands

Provider health, capabilities, source health, playback session, source registry, delivery diagnostics, and Investigation Lab each have their own persistence/lifecycle. Some separation is appropriate, but ownership, relationships, and sync expectations are not yet defined system-wide.

### G4 — Provider intelligence is fragmented

Provider Compatibility has a small fixed classification model; Source Registry has code-defined URL patterns and local custom profiles; provider capabilities track playback/media observations; Worker adapters contain extraction/request behavior. These are not yet joined into a provider blueprint that explains the full mechanism with evidence, confidence, expiry/authentication/delivery traits, and known recovery strategies.

### G5 — Classification is not yet a strategy workflow

Existing labels do not yet consistently guide an investigation, select a reusable mechanism/strategy, generate tests, or track whether a recommended handling method was verified.

### G6 — Diagnostics are not yet a shared timeline

Browser delivery diagnostics and Worker/provider diagnostics capture useful stages, but the audit has not found a single correlated timeline joining provider resolution, upstream requests, playlist/resource delivery, player events, evidence captures, and findings.

### G7 — End-to-end workflow is split across tools

The current workflow asks the user to navigate between tools and manually carry URLs, context, captures, and results. The target is to open a playlist workspace and find the relevant capabilities and history there.

## 7. Target STX Lab domain model — design proposal

These are proposed shared domain concepts, not claims about existing implementation.

### Core records

- **Playlist:** stable identity and lifecycle for a playlist/manifest in its streaming context.
- **Provider:** provider identity, adapter identity/version, declared capabilities, and blueprint.
- **Source:** resolved candidate and its provider/server/media identity; sensitive or expiring URL material must be handled separately from durable metadata.
- **Resource:** playlist/resource relationship for variants, renditions, segments, keys, maps, subtitles, and other dependencies.
- **Request:** safe request metadata and correlation, with secrets and sensitive query values redacted or held in ephemeral secure context.
- **Playback Session:** player/runtime observations linked to playlist and source.
- **Capture / Evidence Part:** immutable original data with ordering, byte lengths, digest, provenance, and capture context.
- **Analysis:** versioned, rebuildable interpretation linked to exact evidence and parser version.
- **Finding:** evidence-backed conclusion with confidence and status such as confirmed, suspected, disproven, or unknown.
- **Mechanism:** reusable technical behavior such as token expiry, refresh, signed URLs, cookie/session dependency, header dependency, dynamic playlists, and resource authorization.
- **Strategy:** reusable investigation, implementation, delivery, recovery, and validation procedure for a mechanism.
- **Regression Test:** repeatable assertion linked to provider, mechanism, source/playlist fixture, and expected behavior.

### Identity and relationship principle

Each record should have a stable ID and explicit links to its parent/context and relevant neighboring records. IDs should be opaque and stable, not derived from mutable URLs or titles. Cross-runtime events should carry a correlation ID and relevant playlist/source/provider/session IDs where known.

Do not persist raw credentials, cookies, bearer tokens, or signed URLs as ordinary durable metadata. Keep secret material in the appropriate ephemeral/request boundary; store safe fingerprints, expiry observations, redacted request descriptions, and provenance instead.

### Confidence and provenance

A classification or finding should record:
- value/conclusion;
- status/confidence;
- evidence references;
- method/source of observation;
- observed time and validity window where relevant;
- parser/adapter/strategy version;
- verification state and next validation action.

Unknown is a valid state. Suspected behavior must not silently become a declared capability.

## 8. Proposed ownership and storage boundaries

1. **Shared domain contracts:** canonical record schemas, IDs, relationships, event names, versioning, and validation.
2. **Playlist workspace repository:** owns playlist-centered durable records and relationships.
3. **Evidence repository:** preserves immutable raw captures and digest metadata; analysis remains derived and rebuildable.
4. **Provider knowledge repository:** owns provider blueprints, classifications, mechanism links, strategies, confidence, and test history.
5. **Runtime state:** player state, active request material, transient tokens/cookies, and temporary diagnostics remain ephemeral or appropriately scoped.
6. **Consumer app state:** catalogue selection and continue-watching remain consumer-owned.
7. **Worker boundary:** Worker owns extraction and upstream delivery behavior; it emits safe, correlated results/events rather than relying on browser-local storage.

The initial implementation can use IndexedDB for local-first browser workspace records and evidence, with portable export/import and an explicitly versioned sync adapter. The exact split between IndexedDB stores and other storage is a design decision to validate, not a requirement to force all bytes into one store.

## 9. First vertical slice recommendation

Build one narrow end-to-end path before broad migration:

**Create/open Playlist Workspace → ingest one known playlist → preserve its raw body as immutable evidence → analyze using the existing parser → link provider/source/resource identities → open playback using the existing SDK → correlate delivery/player diagnostics → save a finding and regression case.**

Suggested validation sequence:
1. Start with a deterministic synthetic HLS fixture to test identity, evidence immutability, parser linkage, and workspace recovery.
2. Exercise the same contracts with one already verified provider/source in the Lab, without changing provider order or production behavior.
3. Confirm that a user can reopen the playlist workspace and see its evidence, analysis, playback/diagnostic history, and next action without manually reconstructing context.
4. Only then extend the contracts to other providers and the Worker event path.

This slice tests the most important assumption: whether playlist identity can genuinely connect the existing capabilities without rewriting them.

## 10. Immediate next tasks

1. Turn the proposed domain model into versioned shared contracts and a relationship diagram.
2. Map each existing module to the records it owns, reads, and produces.
3. Define the event/correlation envelope across browser engine and Worker.
4. Define persistence/sync classes: durable workspace, immutable evidence, derived analysis, ephemeral runtime, and secrets.
5. Specify the first vertical-slice acceptance tests.
6. Implement the smallest contract/repository bridge behind the existing UI, then validate before redesigning navigation.

## 11. Non-goals for this phase

- No repository rename or package rename as a consequence of the STX Lab product name.
- No rewrite of the playback SDK, orchestrator, or Worker.
- No bulk migration of every existing local-storage key before shared contracts are tested.
- No production deployment, Worker route change, provider promotion, PR merge, or PR retargeting.
- No deletion or mutation of existing raw evidence.
- No visual redesign before the playlist workspace and its data lifecycle are defined.

## 12. Audit conclusion

The repository already contains most of the technical capabilities STX Lab needs. The central missing piece is not another inspector or provider tool: it is the shared playlist-centered domain context and correlation layer that connects them.

The recommended path is to define shared contracts, prove them with one end-to-end playlist slice, and progressively connect existing modules while preserving their verified behavior.
