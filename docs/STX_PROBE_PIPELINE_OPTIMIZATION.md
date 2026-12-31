# STX Probe Receiver and Delivery Optimization

Updated: 2026-12-31

## Purpose

Reduce the resource cost and improve the reliability of the Android Probe → Cloudflare → STX Lab pipeline without changing the Android sender before evidence demonstrates that a sender change is necessary.

## Execution order

1. Optimize the receiving end.
2. Improve the delivery method.
3. Test the complete pipeline.
4. Decide whether Android Probe sending refinements are necessary.

The order is intentional. Android Probe source and behavior are out of scope until step 4.

## M1 — Baseline and feasibility

**Status: Complete (source-level baseline).**

Current receiver: `functions/api/stx-probe/[[path]].js`.

Current Lab poller: `preview/stx-probe-connector.js`.

Source-level baseline:

- The Lab polls `GET /inbox` every 2.5 seconds.
- One continuously open Lab tab therefore issues 34,560 inbox polls per 24 hours.
- Each poll performs one KV authentication read, one KV list operation, and one KV get per listed batch.
- KV Free currently allows 1,000 list operations/day, so one idle tab alone exceeds that allowance by 34.56×.
- New batches are stored twice: once as an inbox payload and again as a receipt payload.
- ACK reads and rewrites each receipt, then deletes its inbox key.
- Pairing and APK status authentication also write KV records.

This is a code-derived operation count, not measured production telemetry. No real capture load or Cloudflare usage dashboard sample was available for this baseline.

Feasibility checks:

- No D1 database existed in the Cloudflare account before this initiative.
- A preview-only D1 database, `yozora-stx-probe-preview`, was created in APAC.
- The Pages preview environment now has a `STX_PROBE_DB` binding to that database. The production environment was not given this binding.
- Cloudflare documents D1 Free allowances as 5 million rows read/day, 100,000 rows written/day, and 5 GB total storage. D1 usage is counted by rows read/written, not by KV-style list requests.
- The current Cloudflare Pages project supports D1 bindings for Pages Functions.

## M2 — Optimize the receiving end

**Status: Complete (2026-12-31).**

Completion evidence (2026-12-31): the preview D1 database and binding exist, the migration is applied, and the receiver uses D1 without touching KV. GitHub Actions run `52947896948` passed Node 13.14.0, Node 22, the Worker suite, and the deployed relay smoke test. The preview deployment `07712c01-01b2-4727-ba0d-f715b0d33609` completed all five stages successfully. The smoke test verified pairing, APK status authentication, event batch acceptance, duplicate delivery, re-pairing, inbox retrieval, redaction, ACK, post-ACK deduplication, conflicting batch ID rejection, and retry under the previous pairing key. D1 inspection found two test batch markers, zero pending batches, and both payloads cleared after ACK. `EXPLAIN QUERY PLAN` confirms the pending inbox index is used; an empty inbox query recorded 0 rows read. This is automated relay verification, not a fresh physical Android APK capture.

Scope:

- Move pairing records, batch payloads, and deduplication receipts into the preview D1 database.
- Keep one canonical payload copy per batch.
- Use a composite workspace/batch key for idempotency.
- Preserve conflict detection when a batch ID is reused with different content.
- ACK by clearing the payload and retaining a compact deduplication marker.
- Keep pending payload expiry at 30 days and pairing expiry at one hour.
- Remove receiver dependence on KV; do not change the Lab polling interval or Android sender in this milestone.
- Keep production configuration and production deployment untouched.

Completion criteria:

- Migration is version-controlled and applied to the preview database.
- Automated receiver tests cover pairing, authentication, new batch, duplicate batch, conflicting batch ID, inbox retrieval, ACK, and retry after ACK.
- Tests prove the receiver does not call KV.
- The preview deployment binds the D1 database and returns JSON errors for storage failures.
- Existing event redaction, payload limits, CORS, endpoint paths, and response contracts remain compatible.

## M3 — Improve delivery method

**Status: Complete (2026-12-31; browser/device verification is part of M4).**

Keep the existing HTTP endpoints and sender protocol compatible while replacing constant polling with a lower-cost delivery strategy. The first feasibility choice is adaptive foreground polling: immediate check on start/reconnect, 1-second follow-up while batches are being drained, idle backoff through 2.5/5/10/15 seconds, and pause while the Lab tab is hidden. Resume immediately when the tab becomes visible or network connectivity returns. This avoids a new push service, Worker-held long requests, or Android sender changes.

Expected idle request reduction: from 34,560 requests/day per continuously active tab at 2.5 seconds to approximately 5,760/day at the 15-second cap (about 83.3% fewer). A new batch arriving while the Lab is foregrounded is discovered within at most 15 seconds plus request/import time. A hidden tab makes no inbox requests; D1 retains pending batches until Lab resumes and ACKs them.

Implementation: `preview/stx-probe-connector.js` now uses one-shot timers rather than `setInterval`, backs off when empty, checks quickly after receiving batches, pauses on `document.hidden`, and resumes on `visibilitychange` and browser `online`. Existing `/inbox` and `/ack` contracts are unchanged. `tests/stx-probe-adaptive-delivery.test.js` verifies the interval policy, idle cap, visibility/network hooks, and preserved API contract; it is included in `npm test`.

Completion evidence: GitHub Actions run `52948348256` passed all three jobs: Node 13.14.0 full suite, Node 22 full suite (including the adaptive-delivery test), and Worker tests. Cloudflare Pages preview deployment `cfbb0e67-766b-4afb-8b2c-698e1c03e0ac` for checkpoint commit `020ddff94018d95de2984141aaf922913e5aff01` completed all five stages successfully. This confirms CI and preview deployment, not rendered-browser or physical-device behavior; those are explicitly deferred to M4.

Completion criteria:

- No constant 2.5-second idle polling.
- New batches become visible within the agreed delivery latency target.
- Reconnect and missed-notification recovery are defined.
- Delivery remains independent of Android sender changes.

## M4 — Complete pipeline verification

**Status: In progress (automated preview relay and D1 accounting verified; rendered-browser and fresh Android-device verification pending).**

Latest automated evidence (2026-12-31):

- GitHub Actions run `52948537993` passed Node 13.14.0 full `npm test`, Node 22 full `npm test`, and the Worker suite.
- The Node 22 deployed relay smoke test verified pairing, status authentication, a real preview event batch, duplicate batch retry, re-pairing and inbox retrieval using the new key, event/body redaction, ACK removal from inbox, post-ACK deduplication, conflicting batch-ID rejection (HTTP 409), and retry under the previous pairing key.
- Latest observed preview deployment `1919dbc8-e727-4e84-af27-4568e4207079` from commit `64d75959cd141c0dceca379849ad72bd73d9de40` completed successfully and has the preview D1 binding.
- D1 inspection found 11 batch markers; all 11 were acknowledged with payload JSON cleared. There were zero pending payloads, zero retained ACKed payloads, and zero pending records missing payloads. The 22 pairing records were all unexpired at inspection time; they are accumulated CI/preview test records, not physical-device sessions.
- Cloudflare D1 usage insight for `2026-12-30T10:34:45.474Z` through `2026-12-31T10:34:45.474Z`: 354 rows read, 139 rows written, and 320 queries. This is aggregate preview database usage, including CI and preview activity, not per-device production telemetry.
- The receiver source and automated regression test confirm the receiver does not call the legacy KV binding. The binding remains configured in Pages; no separate account-wide KV usage telemetry was obtained.

Detailed evidence and scenario matrix: `docs/STX_PROBE_M4_VERIFICATION.md`.

Still required before M4 can close:

- Rendered-browser verification of hidden/reopened Lab behavior and offline/reconnect delivery.
- Multiple simultaneously pending batches and repeated ACK request behavior.
- Controlled pairing-expiry and status-renewal verification.
- Fresh Android APK capture, followed by workspace import, refresh/recovery, and evidence-integrity verification.

No physical-device result may be claimed without a fresh APK capture. Do not modify Android sender source during M4.

## M5 — Android sender decision

**Status: Not started.**

Only after M4, inspect measured failures and costs. Change the Android sender only if evidence shows a necessary improvement to batching, durable outbox, retry behavior, or acceptance confirmation.

## Boundaries

- Preview environment only until explicitly authorized.
- No merge or production deployment without explicit user authorization.
- Do not modify the Android Probe app during M1–M4.
- Do not change the delivery method during M2.
- Do not add unrelated features or broaden the investigation scope.


## Pairing reliability follow-up (2026-12-31)

The M4 Lab-side pairing hardening changes the pairing lifecycle without changing the Android sender protocol:

- Pair creation is followed by an authenticated inbox read-back in the Lab; the Lab only displays a ready key when the same receiver confirms the expected workspace.
- Unknown and expired keys have distinct machine-readable error codes.
- Pairings have a 24-hour lifetime and use sliding renewal on status, event submission, ACK requests, and inbox polling only after APK authentication. Lab polling cannot keep an unauthenticated pending key alive.
- Expired hash-only records remain available for up to 30 days so diagnostics can distinguish expired credentials from credentials absent on the receiver. They are pruned during a later pairing operation after that retention window.
- This follow-up supersedes the one-hour pairing lifetime noted in the M2 baseline. It does not alter the HTTP path, request headers, or Android sender protocol.

Validation remains pending until branch CI and preview deployment complete. Physical APK endpoint parity and a fresh device capture remain M4 gates.



## Architecture evolution — independent connectivity engine (2026-12-31)

**Decision:** The Probe-to-Lab connection and data-transfer capability will be developed as an independent, reusable subsystem. STX Lab and Android Probe will become thin application adapters around it. The relay remains an explicit infrastructure component; the engine does not imply direct device-to-device networking.

This decision evolves the original M1–M5 execution sequence without erasing completed work:

- M1 receiver baseline, M2 D1 receiver optimization, and M3 adaptive delivery remain complete with their original evidence.
- M4 remains open. Its outstanding real-browser and fresh-device checks are not retroactively marked complete.
- The architecture work is tracked separately as C0–C3 in [STX Probe Connectivity & Data Transfer Engine](STX_PROBE_CONNECTIVITY_ENGINE.md). C0 is complete. **C1 is now complete** on `feat/stx-probe-connectivity-engine`: `connectivity/core.js` provides the isolated engine, an in-memory relay supports the 15-scenario headless harness, and the same engine passes an HTTP contract test against the deployed preview relay. CI run `52999636329` passed Node 13.14.0, Node 22, Worker tests, the deployed relay smoke test, the engine-to-preview contract test, and the full npm test suite. The V1 compatibility report is recorded in [STX Probe V1 Client Compatibility Report](STX_PROBE_CONNECTIVITY_V1_COMPATIBILITY.md).
- C2 is next: integrate the Lab as a thin adapter, retaining workspace import ownership and ACK-after-durable-import semantics. C3 remains Android adapter and real-device verification. Neither application has been migrated by C1.
- C2 integrates the Lab adapter; C3 integrates the Android adapter and verifies the full real-device pipeline.
- Existing v1 HTTP endpoints and idempotency behavior are the compatibility baseline. Any protocol evolution must be explicit and versioned.

The architecture audit found a concrete compatibility item: the inspected Android PR #36 source snapshot hardcodes a preview relay host different from the receiver workstream's current preview deployment/branch host. This is not yet established as the cause of a user-visible failure. Every integration test must record the APK source commit/build artifact, embedded relay origin, Lab deployment URL, and receiver commit so endpoint identity is measurable.

**Acknowledgement rule:** Android's local outbox may clear a batch only after durable relay acceptance is confirmed. The relay inbox payload must remain until STX Lab has successfully imported it into the intended workspace and sends its separate ACK. Relay acceptance and Lab import are distinct states.

**Implementation boundary:** no Android source edits before C0 contract finalization and C1 standalone engine/harness success. No PR merge, production deployment, or production endpoint switch is authorized by this architecture decision.
