# STX Lab — Shared Domain Model and Contracts

Date: 2026-12-29
Status: Architecture proposal; no runtime implementation in this change.
Applies to: `feat/lab-investigation-workspace-v1`

## 1. Purpose and design rules

This document turns the STX Lab architecture audit into a concrete first contract proposal. It is intended to connect existing modules incrementally, not replace them.

Design rules:

1. **Playlist workspace is the shared context.** A playlist is the durable organizing context for related source, resource, evidence, analysis, playback, diagnosis, and test records.
2. **Stable identity is separate from mutable location.** IDs must not be derived from URLs, titles, provider display names, or expiring tokens.
3. **Ownership is explicit.** A record has one canonical owner; other modules reference it or publish derived observations.
4. **Evidence is immutable.** Original captured bytes and their digest/provenance are never silently rewritten. Re-analysis creates a new versioned analysis.
5. **Derived data is reproducible.** Parser output and classifications retain the exact inputs and implementation versions needed to understand or rebuild them.
6. **Unknown is a first-class result.** Suspected behavior is not silently promoted to confirmed capability.
7. **Secrets are not ordinary workspace data.** Credentials, cookies, bearer tokens, signed URLs, and equivalent access material remain ephemeral or in an explicitly secured boundary.
8. **Cross-runtime contracts are transport-neutral.** Browser and Worker exchange versioned JSON-compatible envelopes, not references to each other's storage.
9. **Compatibility before migration.** Existing localStorage, IndexedDB, engine, and Worker contracts remain in place until a narrow bridge is tested.
10. **HLS first, format-neutral core.** The core record describes a streaming manifest/playlist; HLS-specific details belong in typed format extensions.

## 2. Contract versioning

Every persisted domain record and cross-runtime event includes:

- `contract: "stx"`
- `contractVersion: 1`
- `kind`: stable record or event kind
- `id`: opaque stable identifier for records; event IDs are unique per emitted event
- `createdAt` / `occurredAt`: ISO-8601 UTC timestamps

Versioning policy:

- Additive optional fields may be added within version 1.
- A field's meaning, ID semantics, or required shape must not change silently.
- Breaking changes require a new major contract version and an explicit adapter/migration.
- Readers must ignore unknown optional fields and reject unsupported major versions with a visible, actionable error.
- Persisted records should include `schemaVersion` for the record shape and `revision` for optimistic update/concurrency control where mutable.
- Do not use a timestamp or array index as an identity.

## 3. Identity convention

Use opaque prefixed IDs, generated independently of user-visible values:

| Record | Prefix example | Notes |
|---|---|---|
| Workspace | `ws_` | One playlist-centered working context |
| Playlist | `pl_` | Stable logical manifest identity |
| Provider | `prv_` | Canonical provider registry identity |
| Source | `src_` | One resolved candidate/endpoint identity |
| Resource | `res_` | One playlist-referenced resource identity |
| Request | `req_` | One request observation/attempt |
| Playback session | `pbs_` | One player session |
| Capture | `cap_` | One capture operation |
| Evidence part | `evp_` | One immutable captured part |
| Analysis | `anl_` | One derived analysis run |
| Finding | `fnd_` | One evidence-backed conclusion |
| Mechanism | `mec_` | Reusable technical pattern |
| Strategy | `sty_` | Reusable procedure |
| Regression test | `tst_` | One reusable test definition |
| Event | `evt_` | One emitted event |
| Correlation | `cor_` | One connected operation/trace |

IDs are examples of namespace, not mandated generator implementation. A UUID/ULID or cryptographically strong random identifier may be used after checking existing runtime compatibility. IDs must be unique within the STX environment and preserved through export/import and sync.

Provider identity must be stable across adapter revisions. Adapter version belongs in provider implementation metadata, not in the provider ID. A changed URL can create a new source observation while retaining the logical playlist/workspace relationship.

## 4. Shared record envelope

All durable domain records use this common conceptual envelope:

```ts
type ISODateTime = string;

interface StxRecord<K extends string, T> {
  contract: "stx";
  contractVersion: 1;
  kind: K;
  id: string;
  schemaVersion: 1;
  revision: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  data: T;
}
```

The envelope is a design contract, not a requirement to wrap every existing module object immediately. An adapter can map existing records into it while retaining their original storage format.

## 5. Core domain records

The following are minimum conceptual shapes. Implementations may add fields, but should preserve the ownership and relationship semantics.

### 5.1 Workspace

```ts
interface WorkspaceData {
  title?: string;
  status: "active" | "archived";
  primaryPlaylistId: string;
  playlistIds: string[];
  providerIds: string[];
  sourceIds: string[];
  tags?: string[];
  lastActivityAt: ISODateTime;
}
type WorkspaceRecord = StxRecord<"workspace", WorkspaceData>;
```

The workspace is the user-facing container and entry point. It references records; it does not duplicate their full content.

### 5.2 Playlist

```ts
interface PlaylistData {
  workspaceId: string;
  format: "hls" | "dash" | "unknown";
  role: "master" | "media" | "manifest" | "embedded" | "unknown";
  providerId?: string;
  sourceId?: string;
  parentPlaylistId?: string;
  title?: string;
  episodeRef?: { catalogueId?: string; season?: string; episode?: string };
  canonicalFingerprint?: string;
  observedLocation?: RedactedLocation;
  lifecycle: "discovered" | "captured" | "analyzed" | "playable" | "stale" | "unknown";
  resourceIds: string[];
  latestAnalysisId?: string;
}
type PlaylistRecord = StxRecord<"playlist", PlaylistData>;
```

A playlist's identity is not its raw URL. `canonicalFingerprint` is a safe, non-secret identity hint; it must not be treated as proof of content equality without validation. Master/media and parent/child playlist relationships are explicit.

### 5.3 Provider

```ts
interface ProviderData {
  stableKey: string;
  displayName: string;
  adapter: { id: string; version: string };
  declaredCapabilities: string[];
  blueprintId?: string;
  status: "active" | "experimental" | "disabled" | "unknown";
}
type ProviderRecord = StxRecord<"provider", ProviderData>;
```

Provider records identify an integration. Provider blueprint/classification details can evolve separately and link to evidence and tests. Do not encode mutable classifications only in a hard-coded enum.

### 5.4 Source

```ts
interface SourceData {
  workspaceId: string;
  playlistId?: string;
  providerId?: string;
  providerSourceKey?: string;
  serverLabel?: string;
  mediaType: "hls" | "dash" | "progressive" | "embed" | "unknown";
  deliveryMode: "direct" | "proxy" | "embedded" | "unknown";
  location?: RedactedLocation;
  capabilityRefs?: string[];
  observedAt: ISODateTime;
  expiresAt?: ISODateTime;
  status: "candidate" | "resolved" | "playable" | "failed" | "expired" | "unknown";
}
type SourceRecord = StxRecord<"source", SourceData>;
```

A source is a resolved candidate/route observation, not a guarantee that the URL remains usable. Actual access URLs and secret-bearing query values are excluded from durable metadata.

### 5.5 Resource

```ts
interface ResourceData {
  playlistId: string;
  parentResourceId?: string;
  role: "variant" | "rendition" | "segment" | "key" | "map" | "subtitle" | "manifest" | "other";
  format?: string;
  sequence?: number;
  bandwidth?: number;
  codecs?: string[];
  location?: RedactedLocation;
  authorizationClass?: "public" | "signed" | "session-bound" | "header-dependent" | "unknown";
  status: "referenced" | "requested" | "delivered" | "failed" | "unknown";
}
type ResourceRecord = StxRecord<"resource", ResourceData>;
```

Resource records model the dependency graph. They do not store media bytes; captured bytes belong to evidence storage or a separate cache with its own retention policy.

### 5.6 Request observation

```ts
interface RequestData {
  workspaceId: string;
  playlistId?: string;
  sourceId?: string;
  resourceId?: string;
  providerId?: string;
  correlationId: string;
  attempt: number;
  method: string;
  redactedLocation?: RedactedLocation;
  requestClass: "discovery" | "manifest" | "segment" | "key" | "subtitle" | "embed" | "other";
  safeHeaders?: Record<string, string>;
  response?: { status?: number; contentType?: string; bytes?: number; durationMs?: number };
  outcome: "success" | "http-error" | "network-error" | "blocked" | "timeout" | "unknown";
}
type RequestRecord = StxRecord<"request", RequestData>;
```

Only allowlisted, redacted headers may be persisted. Never persist Authorization, Cookie, Set-Cookie, tokens, signature values, or arbitrary request bodies in ordinary request records.

### 5.7 Playback session

```ts
interface PlaybackSessionData {
  workspaceId: string;
  playlistId?: string;
  sourceId?: string;
  providerId?: string;
  correlationId: string;
  engine: { name: string; version?: string; mode: "native-hls" | "hls-js" | "dash" | "progressive" | "embed" | "unknown" };
  startedAt: ISODateTime;
  endedAt?: ISODateTime;
  outcome: "playing" | "ended" | "failed" | "abandoned" | "unknown";
  selectedVariant?: string;
  selectedAudio?: string;
  selectedSubtitle?: string;
  diagnosticEventIds: string[];
}
type PlaybackSessionRecord = StxRecord<"playback-session", PlaybackSessionData>;
```

Do not take ownership of consumer-app watch progress. This record is an engineering/runtime session for diagnosis and reproducibility.

### 5.8 Capture and evidence part

```ts
interface CaptureData {
  workspaceId: string;
  playlistId?: string;
  sourceId?: string;
  providerId?: string;
  correlationId: string;
  capturedAt: ISODateTime;
  purpose: string;
  evidencePartIds: string[];
  provenance: { origin: string; method: string; actor?: string };
}
interface EvidencePartData {
  captureId: string;
  partNumber: number;
  label: string;
  mediaType?: string;
  byteLength: number;
  sha256: string;
  immutable: true;
  storageRef: string;
  capturedAt: ISODateTime;
}
type CaptureRecord = StxRecord<"capture", CaptureData>;
type EvidencePartRecord = StxRecord<"evidence-part", EvidencePartData>;
```

The evidence store owns original bytes. The metadata record owns ordering, digest, provenance, and storage reference. Import/export must preserve bytes and verify digest before accepting a part. Existing Investigation Lab raw-part guarantees remain authoritative.

### 5.9 Analysis

```ts
interface AnalysisData {
  workspaceId: string;
  playlistId?: string;
  captureId?: string;
  evidencePartIds: string[];
  parser: { id: string; version: string };
  inputDigest: string;
  status: "complete" | "partial" | "failed";
  resultRef: string;
  warnings: string[];
  createdFromAnalysisId?: string;
}
type AnalysisRecord = StxRecord<"analysis", AnalysisData>;
```

Analysis is derived and rebuildable. A new parser version or changed evidence creates a new analysis record; it does not overwrite the original evidence or erase previous analysis history.

### 5.10 Finding

```ts
interface FindingData {
  workspaceId: string;
  subjectType: "provider" | "source" | "playlist" | "resource" | "mechanism" | "strategy";
  subjectId: string;
  statement: string;
  status: "confirmed" | "suspected" | "disproven" | "unknown";
  confidence: "low" | "medium" | "high";
  evidenceRefs: Array<{ kind: string; id: string }>;
  method: string;
  observedAt: ISODateTime;
  validUntil?: ISODateTime;
  nextAction?: string;
}
type FindingRecord = StxRecord<"finding", FindingData>;
```

A finding must be traceable to evidence or explicitly identify why evidence is unavailable. Confidence and status are separate: a high-confidence suspicion is still not confirmed.

### 5.11 Mechanism and strategy

```ts
interface MechanismData {
  stableKey: string;
  name: string;
  category: string;
  description: string;
  applicableTraits: string[];
  evidenceRefs: Array<{ kind: string; id: string }>;
}
interface StrategyData {
  stableKey: string;
  name: string;
  mechanismIds: string[];
  stage: "discover" | "investigate" | "implement" | "deliver" | "recover" | "validate";
  prerequisites: string[];
  steps: string[];
  expectedObservations: string[];
  safetyNotes: string[];
}
type MechanismRecord = StxRecord<"mechanism", MechanismData>;
type StrategyRecord = StxRecord<"strategy", StrategyData>;
```

Mechanisms describe reusable technical patterns. Strategies describe procedures for investigating, implementing, recovering, and validating those patterns. Provider-specific findings link a provider/source to mechanisms; they do not mutate a global mechanism definition automatically.

### 5.12 Regression test

```ts
interface RegressionTestData {
  stableKey: string;
  workspaceId?: string;
  providerId?: string;
  mechanismIds: string[];
  fixtureRefs: string[];
  assertions: Array<{ key: string; expected: unknown }>;
  environment: { runtime: string; constraints: string[] };
  lastResult?: { status: "passed" | "failed" | "skipped"; ranAt: ISODateTime; runRef: string };
}
type RegressionTestRecord = StxRecord<"regression-test", RegressionTestData>;
```

Test definitions are durable knowledge. Test runs are append-only result observations and should not overwrite the test definition.

## 6. Safe location and secret handling

```ts
interface RedactedLocation {
  scheme?: string;
  host?: string;
  pathFingerprint?: string;
  queryKeys?: string[];
  redaction: "full" | "partial";
}
```

Persist only what is needed to recognize and diagnose a route. Do not persist raw URL query values by default. Treat signed paths, fragments, embedded credentials, referer values, cookies, authorization headers, and token-bearing bodies as sensitive. A secret-bearing location can exist in an in-memory request context with explicit lifetime and must be removed from logs, exports, crash reports, and ordinary sync payloads.

## 7. Relationship graph

Minimum relationship directions:

- Workspace → primary Playlist; Workspace → Playlists, Providers, Sources, Captures, Analyses, Findings, and Regression Tests.
- Playlist → Provider and Source (when known); Playlist → parent/child Playlists; Playlist → Resources; Playlist → Captures, Analyses, Playback Sessions, and Findings.
- Source → Provider and Playlist; Source → Request observations and Playback Sessions.
- Resource → Playlist and optional parent Resource; Resource → Request observations.
- Request → correlation context and optional Provider, Source, Playlist, Resource, and Playback Session.
- Capture → Workspace and optional Playlist/Source/Provider; Evidence Part → Capture.
- Analysis → exact Evidence Parts and optional Capture/Playlist; Finding → subject plus evidence references.
- Provider Blueprint → Provider, Findings, Mechanisms, Strategies, and Regression Tests.
- Strategy → Mechanisms; Regression Test → Provider/Mechanisms/Fixtures.

Relationships should be stored as IDs, not nested copies of mutable records. Referential integrity can be checked by repository validation and repair tooling. Deleting a parent must not silently delete immutable evidence; archive/tombstone semantics are preferred.

## 8. Cross-runtime event and correlation envelope

Browser and Worker events use a common envelope:

```ts
interface StxEvent<T> {
  contract: "stx";
  contractVersion: 1;
  kind: string;
  eventId: string;
  occurredAt: ISODateTime;
  producer: { runtime: "browser" | "worker" | "lab"; module: string; version?: string };
  correlationId: string;
  causationId?: string;
  workspaceId?: string;
  playlistId?: string;
  providerId?: string;
  sourceId?: string;
  resourceId?: string;
  requestId?: string;
  playbackSessionId?: string;
  payload: T;
}
```

Rules:

- `eventId` uniquely identifies this event; `correlationId` joins events from one logical operation; `causationId` points to the event that directly caused it.
- Generate a correlation ID at the first STX-controlled entry point (e.g. source resolution or playlist ingest) and propagate it through adapter, Worker request, normalized source, playback, diagnostics, and capture when possible.
- Missing context is allowed. Do not fabricate a playlist or provider ID when it is not known.
- Worker receives only the minimum safe correlation fields it needs. It must not receive browser database handles or assume access to IndexedDB.
- Events are observations, not commands. Commands require their own explicit request/response contract and authorization.
- Event payloads must be bounded, serializable, redacted, and safe for logs.
- A consumer must tolerate duplicate delivery; event processing should be idempotent by `eventId`.

Initial event vocabulary:

| Event | Producer | Purpose |
|---|---|---|
| `workspace.created` | Lab | Workspace opened/created |
| `playlist.ingested` | Lab/engine | Manifest identity established |
| `playlist.captured` | Lab | Raw playlist body preserved |
| `playlist.analyzed` | Inspector | Parser result linked to evidence |
| `source.resolved` | Engine/Worker | Provider source candidate normalized |
| `request.started` | Engine/Worker | Safe request-stage observation |
| `request.completed` | Engine/Worker | Response/outcome observation |
| `playback.started` | Playback engine | Session begins |
| `playback.state-changed` | Playback engine | State transition |
| `playback.failed` | Playback engine | Failure with safe error classification |
| `diagnostic.recorded` | Engine/Worker/Lab | Diagnostic observation |
| `finding.created` | Investigation Lab | Evidence-backed finding |
| `regression.completed` | Test runner | Test result recorded |

Event names are versioned by the envelope and payload compatibility rules; avoid provider-specific event names when a shared event with provider metadata is sufficient.

## 9. Persistence and synchronization classes

| Class | Examples | Canonical owner | Persistence/sync rule |
|---|---|---|---|
| Durable workspace metadata | Workspace, Playlist, Provider links, Source metadata, Resource graph | STX workspace repository | IndexedDB local-first; export/import and later versioned sync |
| Immutable evidence | Raw playlist bodies, request/response captures, multipart evidence | Evidence repository | Preserve bytes and digest; explicit retention; never silently rewrite |
| Derived records | Analysis, parsed structure, comparison, findings | Analysis/Investigation repository | Versioned, traceable, rebuildable; preserve history |
| Shared knowledge | Provider blueprints, Mechanisms, Strategies, Regression Test definitions | Provider knowledge repository | Versioned and exportable; evidence-linked |
| Runtime observations | Active request context, live player state, temporary diagnostics | Engine/Worker runtime | Ephemeral or bounded; persist only sanitized summaries/events |
| Secrets | Cookies, bearer tokens, signed URL values, credentials | Existing provider/request security boundary | Never ordinary IndexedDB/export/Git sync; memory-only where possible and short-lived |
| Consumer-owned data | Catalogue selection, watch progress, user playback preferences | Consumer app | Remains consumer-owned; pass minimal context into STX |
| Media/cache bytes | Segment buffers, downloaded media | Player/cache subsystem | Existing lifecycle and cache policy; not part of workspace evidence by default |

IndexedDB is a suitable initial local-first repository for workspace metadata and evidence metadata/bytes, subject to size/retention constraints and existing Investigation Lab compatibility. This proposal does not prescribe a single database for every class.

## 10. Existing module ownership map

This is the proposed target responsibility map, not a claim that every module currently emits these records.

| Existing area | Owns / produces | Reads / consumes | Bridge approach |
|---|---|---|---|
| `preview/index.html` Lab shell | Workspace navigation and commands | Workspace summaries and capability status | Add workspace entry points after repository contract is proven |
| Playlist Inspector / parser | Analysis output and parser diagnostics | Playlist input or immutable evidence | Adapt parser output into Analysis; do not fork parser |
| Investigation Lab | Capture, Evidence Part, Analysis, Finding | Workspace/Playlist/Source context | Preserve current IndexedDB and raw-part integrity; add IDs/links incrementally |
| Source Registry | Source matching profiles/rules | Provider/source metadata | Keep registry behavior; map profiles to provider/source identity later |
| Provider Compatibility | Initial classification observations | Provider identity and findings | Migrate from passive labels to evidence-linked classifications gradually |
| Provider capabilities | Declared/observed capability state | Provider/source observations | Keep current storage until adapter and ownership tests pass |
| Provider health / source health | Health and ranking observations | Provider/source outcomes | Publish sanitized observations into shared context; remain authoritative for current runtime decisions initially |
| `src/yozora-stream.js` | Resolution results and normalized Source observations | Provider/source identity and correlation context | Add optional correlation context without changing resolution order |
| `src/yozora-playback.js`, `src/core/hls-engine.js` | Playback Session events and diagnostic observations | Normalized Source, Playlist and correlation context | Emit optional events; do not move player state into workspace repository |
| Delivery diagnostics | Request/delivery stage observations | Correlation and source/request context | Adapt bounded trace records into shared event shape |
| Worker adapters/helpers | Provider-specific extraction and safe delivery events | Correlation envelope and request context | Add optional envelope propagation; keep Worker storage/runtime separate |
| Consumer apps | Catalogue and watch-progress state | Normalized source/playback API | Remain owner; supply catalogue/episode context where available |

## 11. First vertical-slice acceptance tests

Use a deterministic synthetic HLS fixture first. These are behavior-level acceptance criteria, not implementation-specific test names.

### A. Workspace and identity
1. Creating a workspace creates stable workspace and playlist IDs.
2. Reopening the same saved workspace returns the same IDs.
3. Changing a playlist URL does not silently change the workspace or playlist ID.
4. Re-importing an exported workspace preserves IDs and relationships.
5. Duplicate import is detected or reconciled explicitly; it must not silently duplicate immutable evidence.

### B. Evidence integrity
1. Ingesting a playlist preserves the exact raw bytes as an immutable Evidence Part.
2. SHA-256 and byte length match the original input.
3. A failed parse does not mutate or discard raw evidence.
4. Re-analysis creates a new Analysis record and leaves earlier analysis/evidence intact.
5. Missing or corrupt parts are reported clearly and never represented as complete.

### C. Parser and resource graph
1. Existing parser is used; no parallel parser is introduced.
2. Master/media playlists and referenced variants/resources receive stable IDs within the workspace.
3. Resource relationships preserve parent playlist and role (variant, segment, key, map, subtitle, etc.).
4. Unsupported or unrecognized constructs remain visible as unknown/warnings rather than being silently dropped.

### D. Playback and diagnostics
1. Opening playback from a workspace passes the selected Source and correlation ID to the existing SDK.
2. Playback success/failure observations reference the same workspace/playlist/source/correlation context.
3. Missing optional context does not break playback.
4. Existing provider ordering, fallback, and playback behavior remain unchanged.
5. Runtime secrets and raw signed URL values do not appear in persisted diagnostics or exported workspace data.

### E. Reopen and continuity
1. Reopening the workspace shows its playlist, evidence, latest analysis, source, playback/diagnostic history, and next available action.
2. User does not need to manually paste the playlist URL or re-import evidence to continue.
3. A partial workflow is represented as partial; the UI does not imply later stages have succeeded.
4. Browser refresh/reopen does not corrupt evidence or sever stable relationships.

### F. Regression and compatibility
1. Existing engine tests pass unchanged.
2. Existing Worker tests pass unchanged.
3. Existing Investigation Lab import/export and digest verification tests pass unchanged.
4. The new bridge can be disabled/removed without changing provider resolution or playback.
5. One previously verified provider/source completes the same workflow after the synthetic fixture passes.

## 12. Proposed implementation sequence

1. **Contract module only:** introduce pure ID/type/validation helpers compatible with the current browser runtime; no UI or persistence changes.
2. **Repository adapter:** read/write one workspace and playlist record in a new versioned repository namespace; do not migrate existing stores.
3. **Evidence bridge:** link an existing Investigation Lab capture/evidence part to workspace/playlist IDs without moving or rewriting raw bytes.
4. **Parser bridge:** store one Analysis reference/result from the existing parser, with parser version and input digest.
5. **Playback correlation:** pass an optional correlation context into the existing playback path and capture safe diagnostic events.
6. **Reopen test:** verify workspace continuity after reload/export/import.
7. **Verified provider test:** repeat with one existing known-good source.
8. **Only after acceptance:** evaluate Worker envelope propagation and broader provider knowledge integration.

At each step, test the smallest risky assumption before continuing. Keep each change reversible and independently reviewable.

## 13. Explicitly out of scope

- No broad database consolidation or migration.
- No changes to provider order, extraction strategy, fallback, playback engine behavior, or Worker routes.
- No production deployment, PR merge, branch retargeting, or repository/package rename.
- No credential persistence or secret synchronization.
- No UI redesign before the first data path is proven.
- No mutation/deletion of existing raw evidence.

## 14. Open decisions to validate during implementation

1. ID generator choice after confirming browser/Node 13.14 compatibility and existing utilities.
2. Whether workspace and playlist IDs are generated in one repository service or through a shared utility.
3. Exact IndexedDB store layout and migration strategy, preserving current Investigation Lab database compatibility.
4. Retention and size limits for raw captures and runtime event summaries.
5. Which diagnostic event types are persisted versus kept only in bounded runtime history.
6. How to safely represent a source whose URL itself contains signed path material.
7. How workspace export/import handles schema upgrades, duplicate IDs, and partial evidence.
8. Whether provider blueprint records live in the same local workspace database or a separately versioned knowledge repository.

These decisions must be resolved with small compatibility tests, not assumed globally.

## 15. Completion definition for the contract phase

The contract phase is complete when:

- The record envelopes and relationship semantics are documented and reviewed.
- Browser/Worker event correlation fields are agreed.
- Ownership and persistence classes are explicit.
- Synthetic-fixture acceptance tests are executable or precisely mapped to existing test harnesses.
- Existing modules can be bridged incrementally without changing their current runtime behavior.

The next code change should be the smallest pure contract/validation module, followed by a synthetic-fixture test—not a broad workspace rewrite.

## 16. Initial implementation checkpoint

The first dependency-free contract utility now exists at `src/stx-contracts.js`. It provides:

- STX contract/version constants and the supported record-kind registry.
- Opaque prefixed ID generation with browser crypto when available.
- Shared record and event envelope factories.
- Basic envelope validators.
- Safe location metadata that retains host, query-key names, and path shape while excluding path/query values.

Focused tests live at `tests/stx-contracts.test.js` and run as an explicit step in the existing Node 13.14 / Node 22 CI matrix. The focused STX test passed on both Node versions in the 2026-12-29 workflow run.

The full pre-existing `npm test` command currently fails earlier in `tests/provider-delivery-diagnostics.test.js`: the test expects a configured history limit of 2, while `src/provider-delivery-diagnostics.js` enforces a minimum of 5. Both the implementation and assertion were already present at the audited baseline commit `46276e548eafe54019e301981141ba68c0d2ae2b`; this is a pre-existing baseline mismatch, not a failure in the STX contract test. Worker tests passed.

This initial utility is deliberately not yet a complete validator for every record's `data` shape and does not introduce persistence, workspace repositories, or module integration. Those remain subsequent, separately tested steps.

## 17. Local-first workspace repository checkpoint

The first repository adapter now exists at `src/stx-workspace-repository.js`.

- Uses a separate IndexedDB database, `stx_lab_workspace_v1`, version 1, with `records` and `events` stores.
- Does not open, migrate, or write to `yozora_investigation_lab_v1`.
- Creates a workspace and its primary playlist in one IndexedDB read/write transaction.
- Uses stable workspace and playlist IDs, with the playlist linked back to its workspace.
- Reopens a workspace by ID and returns its playlist and child records.
- Saves versioned records and increments their revision.
- Rejects updates to existing Evidence Part records.
- Stores correlated events separately from domain records.

Repository behavior is covered by `tests/stx-workspace-repository.test.js` using a deterministic in-memory driver. This validates repository logic and identity continuity across repository instances; it does not emulate browser IndexedDB.

For actual browser persistence, `preview/stx-workspace-smoke.html` is an isolated smoke page. Create one synthetic workspace, refresh the page, then reopen the saved workspace. It tests the real IndexedDB adapter without touching Investigation Lab evidence or playback state.

The initial CI attempt found an API consistency issue: invalid workspace titles threw synchronously instead of returning a rejected promise. This was corrected so the repository's asynchronous create operation has consistent promise behavior. In workflow run `52505676190` (commit `f8acf1ed3c9bd2e13f84321bc16c09b9a5ec0eec`), all three focused STX test files passed on both Node 13.14 and Node 22, and Worker tests passed. The full engine suite still fails on the pre-existing `provider-delivery-diagnostics.test.js` assertion that expects a history limit of 2 while the implementation retains 3 in that test.

The repository is an isolated persistence foundation only. It is not yet wired into the main Lab UI, Investigation Lab, parser, playback SDK, or Worker.


## 18. Investigation evidence reference bridge checkpoint

The workspace repository now exposes `linkInvestigationCapture()` for the first bridge to the existing Investigation Lab database.

- The caller supplies the existing Investigation Lab capture metadata, its existing investigation ID, and the existing parts metadata.
- STX creates a workspace-scoped Capture record and immutable Evidence Part reference records.
- Each Evidence Part stores the original Investigation Lab database/store and record IDs, part number, byte length, SHA-256 digest, MIME type, and receive time.
- Raw `payload` bytes are deliberately not copied into the STX database. The original `yozora_investigation_lab_v1` records remain the canonical evidence storage.
- Workspace and Playlist capture relationships are updated in the same STX repository write batch as the new reference records.
- Repeating an identical link operation is idempotent. A repeated operation whose part count, IDs, digest, or byte length no longer matches is rejected rather than silently replacing the link.
- Partial captures remain linkable as partial evidence; the bridge does not claim that all expected parts have arrived.

The repository test now exercises the reference-only bridge, idempotent relinking, playlist relationship, digest mismatch rejection, and absence of copied raw payload bytes. This is a repository-level test using the deterministic memory driver; the next validation step is a real-browser bridge test against an existing Investigation Lab capture, followed by wiring the bridge into the Investigation Lab UI. No existing evidence data or UI behavior has been changed by this checkpoint.


## 19. Browser evidence bridge smoke test

Added `preview/stx-evidence-bridge-smoke.html`, an isolated browser test that:

1. Reads the existing Investigation Lab IndexedDB stores without changing them.
2. Lets the user create or reopen a separate STX workspace.
3. Selects an existing Investigation Lab capture and its raw parts.
4. Recomputes each source part's SHA-256 in the browser before linking.
5. Calls the reference-only repository bridge and verifies the STX records after reopening.
6. Reports that raw bytes remain in the original database and are absent from STX reference records.

The page is a test surface only; the main Investigation Lab UI has not yet been changed. The browser test must be completed against a real existing capture before the bridge is wired into the main workflow.

Automated validation after the input-validation fix:
- Focused STX contract, fixture, and workspace repository tests passed on Node 13.14 and Node 22 in GitHub Actions run 52511572840.
- Worker tests passed in the same run.
- The full engine test step still fails on the pre-existing `provider-delivery-diagnostics.test.js` history-limit assertion documented above. The focused STX step completed successfully before that separate baseline failure.
