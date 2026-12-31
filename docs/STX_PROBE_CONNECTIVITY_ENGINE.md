# STX Probe Connectivity & Data Transfer Engine

Updated: 2026-12-31  
Status: C2 Lab adapter implementation in progress  
Work branch: `feat/stx-probe-connectivity-engine`  
Baseline commit: `7ce483863b13a151b3fe8da8efa98ed49270d354`

## 1. Purpose

Make pairing, connectivity, and reliable evidence transfer an independent, reusable, testable subsystem. STX Lab and Android Probe are application clients of this subsystem; neither application should own or reimplement transport reliability.

The engine must be testable without launching either application. A standalone test harness must be able to connect two simulated clients through the relay, transfer payloads, interrupt connectivity, recover pending work, and verify delivery/acknowledgement semantics.

This architecture is an evolution of the existing Probe-to-Lab pipeline. It preserves completed receiver optimization and adaptive-delivery work, and does not rewrite its history.

## 2. Architecture decision

**Decision:** Establish a language-neutral connectivity protocol and a separately testable connectivity engine, with thin platform adapters for the browser-based Lab and Android Probe. Keep the relay service as an explicit infrastructure component.

Initial implementation location: a clearly isolated module inside this repository (proposed `connectivity/`), with the Cloudflare Pages Function remaining a deployable relay adapter and the Android Kotlin implementation remaining a platform adapter. Do not create a separate repository or extract a published package until the protocol and standalone test harness are stable. Reassess extraction after the first verified end-to-end release.

### Responsibility boundaries

| Component | Owns | Must not own |
|---|---|---|
| Connectivity protocol/contracts | Versioned identities, message envelopes, state transitions, errors, acknowledgement semantics | UI, browser navigation, capture interpretation |
| Connectivity engine | Pairing client, authentication, transport, durable delivery coordination, retries, reconnect, idempotency, diagnostics | STX workspace UI or capture-specific analysis |
| Relay service (Cloudflare + D1) | Pairing registry, authenticated endpoint, durable pending inbox, deduplication receipts, relay acceptance, Lab acknowledgement | Android capture or Lab evidence interpretation |
| Android adapter | Translate captured events to engine messages; persist local outbox; expose connection state to the app | Relay protocol decisions or custom retry/idempotency logic |
| Lab adapter | Pair workspace, receive engine messages, import into the selected workspace, acknowledge only after successful durable import | Android sender internals or transport retry policy |
| Applications | Capture/investigation workflows and presentation | Reimplementing the connectivity engine |

The engine is independent as a subsystem, not a requirement for direct device-to-device networking. The existing Cloudflare relay remains the broker/transport infrastructure unless a later measured requirement changes it.

## 3. Current implementation baseline (observed)

### Relay / receiver

At baseline commit `7ce4838`, the active receiver implementation is `functions/api/stx-probe/[[path]].js` and uses the preview D1 binding.

Current HTTP surface:

| Operation | Direction | Current behavior |
|---|---|---|
| `POST /pair` | Lab → relay | Registers workspace ID and hash of a generated pairing key; returns pairing expiry |
| `GET /status` | Android → relay | Authenticates the Android client, marks device authenticated, returns workspace ID and `idempotencyVersion: 1` |
| `GET /receiver-status` | Lab → relay | Read-only pairing/workspace validation; reports the Android authentication timestamp without changing it |
| `POST /events` | Android → relay | Accepts 1–40 events; workspace-scoped batch ID and content fingerprint make retries idempotent; returns accepted count and duplicate status |
| `GET /inbox` | Lab → relay | Returns pending batches for the authenticated pairing/workspace |
| `POST /ack` | Lab → relay | Removes pending payload after import and retains a compact deduplication marker |

The receiver has a 24-hour sliding pairing lifetime, a 30-day pending-batch retention period, and D1-backed pairing/batch records. The Lab performs a pairing read-after-write check before presenting a key as ready. Its polling uses `GET /receiver-status`, which is read-only; Android authentication is recorded only by Android's `GET /status` request. Unknown and expired pairing keys have distinct error codes.

### Android client snapshot

The latest inspected Android Probe Browser source is PR #36 head `0cff8757eacab506d2cf0c41c1f1d877b52b0920`, branch `feat/android-webview-response-probe`. It is a separate draft branch and is not included in the receiver branch baseline.

Observed sender behavior:
- `ProbeEventStore.kt` persists events in SQLite with stable event IDs and stable batch IDs.
- Batches are assigned once, retained across retry/process restart, and are not split after assignment.
- `MainActivity.kt` currently requests batches of 6 events.
- The sender calls `GET /status`, requires `idempotencyVersion >= 1`, sends `POST /events`, and deletes the local batch after the relay confirms the full accepted count.
- A failed send retains the local batch and schedules retry.
- The Android source currently hardcodes the relay base to `https://feat-lab-investigation-works.yozora-engine-pr-preview.pages.dev/api/stx-probe/`.

### Lab client snapshot

The Lab connector is `preview/stx-probe-connector.js`. It creates a workspace pairing, validates it through the read-only `GET /receiver-status` operation, polls adaptively, imports each batch into the selected workspace, and acknowledges imported batch IDs. Only Android's `GET /status` operation may mark the device authenticated. Its polling pauses while the page is hidden and resumes on visibility/network recovery.

### Important compatibility observation

The inspected Android branch's hardcoded relay host differs from the receiver workstream's current preview deployment/branch host. The API path is the same, but endpoint identity is not established as matching. This is a concrete compatibility item to verify—not proof that it caused the latest failure. Record the exact APK commit, embedded relay URL, Lab deployment URL, and receiver commit for every integration test.

The Android branch and receiver branch have independent histories. Do not assume the latest APK includes the latest receiver-compatible endpoint or that a successful build proves runtime connectivity.

## 4. Delivery and acknowledgement semantics

Use **at-least-once transport with idempotent effects**. Do not promise exactly-once network delivery.

The system has two separate acknowledgements:

1. **Relay acceptance:** Android may remove a local outbox batch only after the relay confirms that the complete batch was durably accepted (or confirms an identical retry as already accepted).
2. **Lab import acknowledgement:** The relay retains the inbox payload until the Lab has successfully imported it into the intended workspace and then acknowledges that batch.

These acknowledgements must never be conflated. A successful HTTP upload does not mean the Lab has imported the evidence. A failed/partial Lab import must leave the relay batch pending for retry.

Required message identity:
- protocol version;
- workspace ID;
- sender/client ID and receiver identity;
- stable session ID;
- stable event IDs;
- stable batch ID;
- payload schema/version;
- creation/capture timestamp;
- payload fingerprint;
- correlation/trace ID where an operation crosses components.

The existing v1 endpoints and idempotency behavior are the compatibility baseline. Introduce explicit protocol versioning additively; do not silently break existing APKs or Lab deployments.

## 5. Required engine capabilities

- Pairing lifecycle: create, validate, expire, replace, and revoke/clear semantics.
- Endpoint identity: explicit relay origin and environment identity; no hidden hardcoded preview/prod endpoint.
- Authentication: scoped pairing credentials, safe storage/handling, expiry and renewal behavior.
- Transport: bounded payloads, request timeouts, normalized errors, and version/capability negotiation.
- Durable delivery: sender outbox, relay inbox, stable batch IDs, payload fingerprints, deduplication.
- Acknowledgements: explicit relay-accepted and consumer-imported states.
- Retry/recovery: bounded backoff, reconnect, process/page lifecycle recovery, and no silent loss.
- Ordering: preserve event order within a batch and deterministic ordering of pending batches.
- Diagnostics: safe correlation IDs, endpoint/build identity, state transitions, retry reason, HTTP status, and elapsed time; never log pairing secrets or unredacted evidence.
- Compatibility: explicit protocol and payload schema versions, with a documented migration policy.
- Security: redaction, origin policy, payload limits, scoped credentials, and no credential leakage in durable diagnostics.

## 6. Standalone verification harness

The engine is not considered independently implemented until it can be exercised without the Lab UI or Android app.

Build a deterministic harness with:
- Client A (sender) and Client B (receiver/importer) as headless test clients;
- a local/in-memory relay implementation matching the protocol contract;
- a contract test against the real Pages Function/D1 relay;
- controllable network faults and a fake clock.

Minimum scenarios:
1. Pair, authenticate, and verify both clients agree on workspace and endpoint identity.
2. Send one batch; verify relay acceptance and receiver visibility.
3. Retry the same batch; verify one logical batch and no duplicate effects.
4. Reuse a batch ID with changed content; verify conflict rejection.
5. Disconnect before upload; verify sender outbox survives and retries after reconnect.
6. Interrupt after relay acceptance but before sender receives the response; verify retry is deduplicated.
7. Keep receiver offline; verify relay inbox retains the batch.
8. Import fails; verify no Lab acknowledgement and batch remains available.
9. Import succeeds; acknowledge; verify payload is removed while dedupe receipt remains.
10. Restart either client; verify pending work recovers.
11. Expire/replace pairing; verify old/new credential behavior is explicit and safe.
12. Deliver multiple batches and repeat ACKs; verify ordering and idempotent acknowledgement.
13. Reject incompatible protocol/schema versions with actionable diagnostics.
14. Verify no secrets or sensitive query/body values appear in logs or stored diagnostic output.

For every scenario, assert both state and data integrity (event count, stable IDs, fingerprints, ordering, and no duplicate records).

## 7. Bounded implementation milestones

### C0 — Architecture and contract baseline
**Status: Complete (documentation baseline)**

- [x] Inspect current receiver, Lab connector, and latest Android source snapshot.
- [x] Record current HTTP surface and acknowledgement semantics.
- [x] Identify branch/endpoint compatibility uncertainty.
- [x] Finalize the V1 compatibility contract, versioning policy, and state-transition model in [STX_PROBE_CONNECTIVITY_PROTOCOL_V1.md](STX_PROBE_CONNECTIVITY_PROTOCOL_V1.md).
- [x] Map existing receiver, Android sender, Lab connector, and D1 persistence responsibilities.
- [x] Define standalone harness clients, relay simulator, real-relay contract tests, and required fault scenarios.

Exit: a versioned contract that JS and Kotlin implementations can follow without guessing. **C0 is complete at the documentation/source-audit level.** Runtime behavior remains unverified until C1.

### C1 — Independent connectivity engine and harness
**Status: Complete (2026-12-31).**

- [x] Implement isolated CommonJS protocol/core module in `connectivity/core.js`, with injected transport and outbox interfaces.
- [x] Implement deterministic in-memory relay in `connectivity/testing/in-memory-relay.js` and headless sender/receiver clients.
- [x] Cover pairing identity, delivery, deduplication, conflict rejection, offline recovery, lost response recovery, bounded exponential retry, receiver offline retention, import-before-ACK, restart recovery, pairing expiry, ordering, repeat ACK, capability rejection, workspace mismatch, and diagnostic redaction in `tests/stx-probe-connectivity-engine.test.js`.
- [x] Add the independent suite to `npm test` and a focused `npm run test:stx-connectivity` command.
- [x] Add a real-preview relay contract test in `tests/stx-probe-connectivity-relay-contract.test.js`, using the same engine core and an HTTP transport adapter.
- [x] Verify the full CI matrix: Node 13.14.0, Node 22, and Worker tests pass (run `52999636329`; documentation checkpoint `52999657993` also passed).
- [x] Verify the engine-to-preview HTTP contract against the deployed Pages/D1 relay (run `52999636329`, step `Verify independent connectivity engine against preview relay`).
- [x] Produce the V1 client compatibility report, including exact endpoint/environment identity: [STX Probe V1 Client Compatibility Report](STX_PROBE_CONNECTIVITY_V1_COMPATIBILITY.md).

Exit: **C1 complete.** The independent engine and 15-scenario harness pass without launching STX Lab or Android UI; the same engine client passes the real preview relay contract; current V1 source compatibility and endpoint mismatch are documented. This does not certify a physical APK or rendered Lab integration.

### C2 — Thin STX Lab adapter
**Status: In progress (2026-12-31).**

- [x] Expose the dependency-free connectivity core as a browser global while preserving its CommonJS export for Node tests.
- [x] Add `preview/stx-probe-connectivity-adapter.js` as the Lab transport/client boundary; endpoint path, authentication header, response parsing, workspace identity, and diagnostics are handled outside the Lab evidence domain.
- [x] Load the core and adapter before `preview/stx-probe-connector.js` in the Lab page.
- [x] Route Lab inbox receive and ACK through `ConnectivityEngine.receive()`; keep `importBatch`, workspace selection, evidence persistence, and evidence-intelligence processing in the Lab domain.
- [x] Preserve import-before-ACK semantics and add atomic Lab persistence: each Probe batch's workspace evidence records and corresponding workspace events now commit in one IndexedDB read/write transaction before the importer resolves.
- [x] Require the repository's atomic `saveBatch(records, events)` operation for Probe imports; fail closed rather than fall back to two independent writes.
- [x] Add repository transaction-abort tests proving a failed atomic write leaves neither evidence records nor workspace events, and a successful write persists both.
- [x] Extend the actual `importBatch()` integration test: inject an atomic transaction abort, verify no partial evidence/events remain, then retry the same batch and verify all records/events persist.
- [x] Add a focused browser-global/adapter contract test for workspace identity, import failure retention, successful import-before-ACK, and retry.
- [x] Verify Node 13.14.0 and Node 22 full test suites plus Worker tests on code commit `02edfca52fdc72b1a648b28f93f848593ed9809a` (GitHub Actions run `53000897540`; all jobs passed).
- [x] Deploy the C2 branch preview with the shared core asset included in the Pages output (deployment `eb0576dd-5c3d-40a1-829c-e269c73ec8bf`, URL `https://eb0576dd.yozora-engine-pr-preview.pages.dev`; build and deploy stages passed).
- [ ] Verify rendered Lab page script loading, hidden/reopened page, offline/reconnect, multiple batches, repeated ACK, and real workspace import failure in a browser. The connected-browser tool is not available in the current mobile-origin session, so this remains an explicit manual/browser-run acceptance gate.
- [x] Use `connectivity/core.js` as the canonical API-root definition for both pairing and receiver transport; emit endpoint/environment diagnostics through the engine's redaction path without exposing pairing credentials.
- [x] Update the Pages preview build to publish the shared core at `_site/connectivity/core.js`, matching the Lab page's script URL.
- [x] Preserve current Lab UX and workspace schema; atomicity is added at the repository transaction boundary without changing existing record/event shapes.
- [x] Separate Lab receiver validation (`GET /receiver-status`, read-only) from Android authentication (`GET /status`); add adapter and relay-contract regression coverage so Lab polling cannot authenticate itself.
- [x] Rename the Lab's local-only clear action to “Clear pairing key”; do not imply it revokes the server pairing or disconnects Android.

Exit: Lab is a thin receiver/import adapter and passes C1 contract tests plus browser lifecycle and real workspace persistence tests.

### C3 — Thin Android Probe adapter and full integration
**Status: Not started**

- [ ] Integrate the Kotlin adapter with the same protocol contract.
- [ ] Keep capture generation and SQLite evidence outbox in the Android application boundary.
- [ ] Remove hidden endpoint drift by making environment/relay identity explicit and verifiable.
- [ ] Build the APK from the exact recorded source commit.
- [ ] Verify real-device offline capture, force-stop/relaunch, reconnect, retry, relay acceptance, Lab import, and integrity.
- [ ] Record APK SHA/build run, Android source commit, Lab deployment/commit, receiver commit, and measured results.

Exit: both applications operate as clients of the independently verified engine; full pipeline is demonstrated with fresh real-device evidence.

## 8. Scope and safety boundaries

- Keep work on a dedicated feature branch; do not retarget or merge PR #36 or #37.
- Preserve the current receiver optimization branch and its completed M1–M3 evidence.
- No production deployment, production endpoint switch, or PR merge without explicit authorization.
- No Android source changes until C0 is finalized and C1 standalone tests pass. This preserves the existing M4 sender boundary while preventing app-specific changes from obscuring the engine test.
- Do not change capture interpretation, STX evidence schemas, provider analysis, or unrelated Lab UI.
- Do not discard existing SQLite outbox records or Lab evidence during adapter migration.
- Every adapter migration must retain v1 compatibility until the exact supported APK/Lab versions are documented.

## 9. Current next action

C1 is complete. C2 adapter and atomic workspace persistence are implemented on the dedicated connectivity branch. CI and preview deployment pass; rendered-browser lifecycle and real-device/browser acceptance remain before C2 closure. Keep Android source/APK, production configuration, PR merges, and production deployment untouched until separately authorized.
## C2 receiving-path regression — evidence intelligence vs durable import (2026-12-31)

A rendered-browser capture exposed a `ReferenceError: providerData is not defined` inside the inline `stxRenderEvidenceIntelligence()` provider-profile renderer. The renderer referenced a variable outside its scope; its linked-record panel also relied on undeclared presentation helpers. Because the connector awaited the renderer inside the engine receive callback, a presentation exception caused the engine to withhold the Lab ACK even though `importBatch()` had already committed the Probe evidence records and workspace events atomically.

The receive boundary is now explicit:

- Atomic `importBatch()` persistence remains the only condition for the Lab import callback to resolve and ACK the relay batch.
- Evidence-intelligence processing is post-import analysis. Its failure is captured and surfaced in Lab diagnostics/status; it does not invalidate already durable capture evidence or block ACK.
- Evidence-intelligence rendering is presentation-only. Rendering exceptions are separately captured and cannot block ACK.
- The provider-profile linked-evidence renderer obtains the workspace ID from `profile.record.data.workspaceId` and builds its linked-record sections inside its own DOM container; it does not depend on out-of-scope variables or unrelated page-renderer helpers.

Regression coverage verifies that analysis and rendering failures remain outside the durable import failure boundary. The existing adapter/repository tests continue to verify that an actual atomic import failure rejects the receive callback and leaves the relay batch unacknowledged for retry.

This fixes the observed analysis-stage receive interruption. It does not close the remaining C2 browser/device acceptance checks or certify a fresh physical Android capture.
