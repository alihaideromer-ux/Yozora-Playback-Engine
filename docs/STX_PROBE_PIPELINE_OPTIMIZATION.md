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

Completion evidence (2026-12-31): the preview D1 database and binding exist, the migration is applied, and the receiver uses D1 without touching KV. GitHub Actions run `52947896948` passed Node 13.14.0, Node 22, the Worker suite, and the deployed relay smoke test. The preview deployment `07712c01-01b2-4727-ba0d-f715b0d33609` completed all five stages successfully. The smoke test verified pairing, APK status authentication, first and duplicate batch delivery, re-pairing, inbox retrieval, redaction, ACK, post-ACK deduplication, conflicting batch ID rejection, and retry under the previous pairing key. D1 inspection found two test batch markers, zero pending batches, and both payloads cleared after ACK. `EXPLAIN QUERY PLAN` confirms the pending inbox index is used; an empty inbox query recorded 0 rows read. This is automated relay verification, not a fresh physical Android APK capture.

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

**Status: Not started.**

Verify the receiver and delivery method together with realistic batch sizes and interruption scenarios.

Required checks:

- Empty/idle Lab session.
- Single and multiple batches.
- Duplicate delivery and ACK retry.
- Lab closed while Probe sends; Lab reopening later.
- Network interruption and recovery.
- Pairing expiry and re-pairing.
- Payload redaction and evidence integrity.
- D1 rows-read/rows-written metrics and remaining KV usage.

No physical-device result may be claimed without a fresh APK capture.

## M5 — Android sender decision

**Status: Not started.**

Only after M4, inspect measured failures and costs. Change the Android sender only if evidence shows a necessary improvement to batching, durable outbox, retry behavior, or acceptance confirmation.

## Boundaries

- Preview environment only until explicitly authorized.
- No merge or production deployment without explicit user authorization.
- Do not modify the Android Probe app during M1–M4.
- Do not change the delivery method during M2.
- Do not add unrelated features or broaden the investigation scope.
