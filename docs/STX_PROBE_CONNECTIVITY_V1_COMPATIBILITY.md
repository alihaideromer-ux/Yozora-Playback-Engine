# STX Probe V1 Client Compatibility Report

Updated: 2026-12-31  
Status: Source-level compatibility assessed; physical APK and rendered Lab compatibility not yet verified  
Engine branch: `feat/stx-probe-connectivity-engine`

## 1. Scope

Compare the existing Android Probe sender, STX Lab receiver, and Cloudflare relay against the V1 compatibility contract before either application is migrated to the independent engine.

This report distinguishes source-level compatibility from runtime proof. A matching endpoint shape does not prove that a particular APK was built from that source or points to the intended deployment.

## 2. Source identities inspected

| Component | Source identity | What is established |
|---|---|---|
| Cloudflare receiver | Yozora Playback Engine commit `7ce483863b13a151b3fe8da8efa98ed49270d354` | D1-backed V1 API implementation and pairing/read-back behavior |
| STX Lab connector | `preview/stx-probe-connector.js` at receiver baseline | Pairing, inbox polling, import, ACK, adaptive lifecycle behavior |
| Android Probe sender | Draft PR #36 head `0cff8757eacab506d2cf0c41c1f1d877b52b0920` on `feat/android-webview-response-probe` | Kotlin source implementation of status authentication, event batching, SQLite outbox and retry |
| Independent engine | `feat/stx-probe-connectivity-engine` | Headless core, in-memory relay and preview HTTP contract test |

The Android source snapshot is not itself an APK identity. The exact source commit and SHA-256 of the APK used in any device test remain to be recorded.

## 3. Contract compatibility matrix

| Contract area | Android source | Lab source | V1 relay | Assessment |
|---|---|---|---|---|
| Pairing key header | Sends `X-STX-Probe-Key` | Uses the same header for inbox/ACK | Requires the same header | Source-compatible |
| Status authentication | `GET /status`; requires `idempotencyVersion >= 1` | Not a sender responsibility | Returns `idempotencyVersion: 1` | Source-compatible |
| Event upload | `POST /events` with stable `batchId` and `events` | Not a sender responsibility | Accepts 1–40 events | Source-compatible |
| Batch size | Requests 6 events per batch | N/A | Accepts up to 40 | Compatible |
| Sender durability | SQLite outbox, stable batch IDs, retry retains batch | N/A | Workspace/batch dedupe and conflict detection | Design-compatible |
| Sender deletion rule | Removes batch after accepted count equals batch event count | N/A | Returns accepted count and duplicate flag | Compatible |
| Inbox | N/A | `GET /inbox`, validates workspace and imports | Returns pending batches by workspace | Source-compatible |
| Consumer ACK | N/A | `POST /ack` after import | Clears payload, retains fingerprint marker | Source-compatible |
| Pairing lifetime | Re-authenticates through status; no client-side TTL contract required | Pair creation plus authenticated read-back | 24-hour sliding expiry after authenticated activity | Compatible at API level |
| Protocol negotiation | Checks `idempotencyVersion` only | No explicit general protocol negotiation | V1 capability marker only | Limited; retain V1 semantics |

## 4. Endpoint/environment mismatch

The inspected Android PR #36 source hardcodes:

`https://feat-lab-investigation-works.yozora-engine-pr-preview.pages.dev/api/stx-probe/`

The receiver optimization branch preview was:

`https://feat-stx-probe-receiver-opti.yozora-engine-pr-preview.pages.dev`

The independent engine branch preview is:

`https://feat-stx-probe-connectivity.yozora-engine-pr-preview.pages.dev`

These are distinct preview origins. The source-level API contract is compatible, but an APK configured for one origin is not automatically connected to another deployment. This is a verified configuration discrepancy and a required integration test input; it is not proof that it caused the user's latest observed failure.

For each real-device run, record:
- APK SHA-256 and build/run identifier;
- Android source commit;
- configured relay origin extracted from that exact APK/source;
- Lab deployment URL and source commit;
- relay deployment ID and source commit;
- workspace ID (non-secret);
- pairing creation/authentication outcome;
- batch ID, event count, relay acceptance, Lab import and ACK result;
- retry/reconnect outcome and integrity checks.

Never include the raw pairing key in the report.

## 5. Existing V1 protocol invariants to preserve

- Keep `X-STX-Probe-Key` and the current V1 endpoint paths until an explicitly versioned migration is approved.
- Do not reinterpret `idempotencyVersion: 1` as a general protocol version.
- Preserve stable sender batch IDs and event IDs across retries.
- Sender outbox removal occurs only after complete relay acceptance.
- Relay payload remains pending until Lab durable import and explicit ACK.
- Identical batch retries remain deduplicated, including after Lab ACK.
- Same workspace/batch ID with different normalized content remains a conflict.
- Keep Lab workspace import semantics outside the transport engine.

## 6. Verification evidence and remaining gaps

### Completed automated evidence

- The standalone in-memory harness verifies sender/receiver behavior without either application UI.
- The CI preview smoke test exercises the deployed relay's pairing, status, batch upload, duplicate retry, inbox, redaction, ACK, post-ACK deduplication and conflict behavior.
- The independent engine preview contract test creates a unique pairing, authenticates both headless clients, sends through the engine, receives through the engine, verifies event identity and redaction, ACKs the imported batch, retries, and verifies deduplication.

### Not yet established

- Which exact APK binary the user most recently installed or tested.
- Whether that APK was built from PR #36 head or a later Android source commit.
- Whether the installed APK embeds the old `feat-lab-investigation-works` endpoint.
- Rendered STX Lab behavior in a real browser during offline/reconnect and workspace import.
- A fresh physical-device capture imported and integrity-checked in the current Lab deployment.

## 7. C1 compatibility conclusion

The inspected V1 request/response shapes and acknowledgement semantics are compatible at source level. The main identified integration uncertainty is environment/endpoint identity, followed by the absence of an exact APK artifact identity.

The independent engine has now been tested against the real preview relay using headless clients. This proves the engine's V1 HTTP adapter can communicate with the deployed receiver; it does not prove that the existing Android APK or rendered Lab adapter is correctly configured. Those remain C2/C3 integration work.
