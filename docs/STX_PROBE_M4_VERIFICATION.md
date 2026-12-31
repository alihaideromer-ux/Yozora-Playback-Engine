# STX Probe M4 — Complete Pipeline Verification

Updated: 2026-12-31

## Status

**In progress — automated preview relay and D1 accounting verified; rendered-browser and fresh Android-device verification remain pending.**

Branch: `feat/stx-probe-receiver-optimization`

Preview alias: https://feat-stx-probe-receiver-opti.yozora-engine-pr-preview.pages.dev

Latest preview deployment observed during this verification:
- Deployment: `1919dbc8-e727-4e84-af27-4568e4207079`
- Commit: `64d75959cd141c0dceca379849ad72bd73d9de40`
- Result: all deployment stages succeeded.
- Preview configuration contains `STX_PROBE_DB` bound to the preview D1 database. The legacy `STX_PROBE_KV` binding remains configured but is not called by the current receiver.

## Automated live-relay evidence

GitHub Actions run `52948537993` completed successfully:
- Node.js 13.14.0 full `npm test`.
- Node.js 22 full `npm test`.
- Worker test suite.
- Node 22 deployed STX relay smoke test.

The deployed relay smoke test exercised:
1. Create a pairing key against the preview endpoint.
2. Authenticate using the probe status endpoint.
3. Submit one event batch and retry the same batch.
4. Confirm the first submission is new and the retry is marked duplicate.
5. Re-pair the same workspace with a new key and retrieve the pending batch using that key.
6. Confirm captured event identity and redaction of a signed token in the response body.
7. ACK the batch and confirm it disappears from the inbox.
8. Retry the already acknowledged batch and confirm it remains deduplicated.
9. Reuse the same batch ID with changed content and confirm HTTP 409.
10. Retry the original batch using the previous pairing key and confirm the idempotent receipt remains accessible.

This is a real deployed Pages Function + D1 relay smoke test, not an Android APK capture and not an interactive browser-tab lifecycle test.

## D1 state and usage snapshot

Read-only inspection of the preview D1 database after the successful run found:
- 11 batch markers in total.
- All 11 were acknowledged and had `events_json` cleared.
- 0 pending payloads.
- 0 acknowledged payloads retained.
- 0 pending records missing their payload.
- 22 pairing records, all unexpired at inspection time. These are accumulated preview/CI test records, not 22 physical devices.
- Every batch marker retained a 64-character SHA-256 fingerprint.

Cloudflare D1 usage insight for the 24-hour window `2026-12-30T10:34:45.474Z` through `2026-12-31T10:34:45.474Z` reported:
- 354 rows read.
- 139 rows written.
- 320 queries.

These figures are account-side usage for this preview D1 database during that window, including CI smoke tests and other preview activity; they are not a per-device cost measurement or a steady-state production forecast.

The receiver source uses `STX_PROBE_DB`, and the D1 receiver regression test supplies a forbidden KV binding and asserts that the receiver never calls it. The legacy KV binding is still present in Pages configuration. No separate KV usage telemetry was obtained, so this report does not claim zero KV usage across the entire account.

## Verification matrix

| Scenario | Evidence | Status |
|---|---|---|
| Pairing and status authentication | Deployed relay smoke test | Passed |
| Single batch acceptance | Deployed relay smoke test | Passed |
| Duplicate batch retry | Deployed relay smoke test + D1 receiver regression test | Passed |
| Conflicting reuse of batch ID | Deployed relay smoke test + D1 receiver regression test | Passed |
| Pending inbox retrieval | Deployed relay smoke test | Passed |
| Redaction | Deployed relay smoke test + D1 receiver regression test | Passed |
| ACK removes pending delivery | Deployed relay smoke test + D1 receiver regression test | Passed |
| Retry after ACK remains deduplicated | Deployed relay smoke test + D1 receiver regression test | Passed |
| ACK request itself retried | Not covered by live smoke test | Pending |
| Multiple simultaneous pending batches | Not covered by live smoke test | Pending |
| Lab tab hidden, then reopened | No rendered-browser session available | Pending |
| Network offline, then reconnect | Source-level adaptive-delivery test only | Pending |
| Pairing diagnostics and rolling renewal | D1 receiver regression tests added; deployed elapsed-time test pending | Automated coverage added; live expiry pending |
| Fresh Android APK capture | Not performed | Pending |
| Real evidence import and UI integrity after capture | Requires fresh APK capture | Pending |

## M4 exit criteria still required

1. Open the preview Lab in a rendered browser, pair the APK, and capture a fresh real episode/provider session.
2. Verify the capture appears in the correct workspace and its event/evidence records remain intact after refresh.
3. While the Lab is closed or hidden, send additional capture batches; reopen the Lab and verify pending batches arrive and are ACKed.
4. Repeat with network interruption and recovery; confirm no acknowledged evidence is lost and no duplicate evidence is created.
5. Verify several pending batches and repeated ACK requests.
6. Verify pairing expiry and renewal behavior with a controlled elapsed-time test or a dedicated test fixture; do not wait an hour without a bounded plan.
7. Record before/after D1 usage insight snapshots with clearly stated time windows.

No Android source changes are authorized within M4. M5 remains the evidence-based decision gate for any sender refinements. No merge or production deployment is authorized.


## Pairing control state clarification (2026-12-31)

- The Lab no longer presents **Disconnect** immediately after generating a pairing key. Before APK authentication, the available action is **Clear pending key**; the action is hidden when no pairing exists.
- After the inbox reports `deviceAuthenticatedAt`, the action changes to **Disconnect**. The primary button continues to distinguish **Waiting for APK…** from **Probe Authenticated**.
- Clearing the pending key removes the key from this Lab browser session; the server-side pairing record remains valid until expiry or replacement. Disconnecting clears the Lab's local link and does not revoke the server-side pairing record.
- Added state regression assertions to `tests/stx-probe-connector-response.test.js`. Automated execution and rendered-browser verification are pending; this UI change does not modify the APK, receiver routes, or pairing protocol.


## Preview deployment and rendered-page check (2026-12-31)

- Cloudflare Pages preview deployment `77e7b110-f80d-4c3b-aa65-2a2518a7efe2` deployed branch commit `dda3390fa26de3a49bed194435b2149fd8fa531f`; all five stages succeeded. The build log confirms the Functions bundle compiled and assets were published.
- Headless rendered-page check returned HTTP 200, loaded the Yozora HLS Lab page and `stx-probe-connector.js`, showed **Connect Android Probe**, and confirmed the action button starts hidden with the **Clear pending key** label.
- A Playwright interaction against the preview used stubbed `/api/stx-probe/pair` and `/inbox` responses to simulate device authentication. Clicking Connect led to **Probe Authenticated**, showed **Disconnect**, and displayed “Probe authenticated · awaiting first capture.” This validates the client-side authenticated-state transition, not a real APK handshake.
- The browser console also reported four existing missing-script/MIME errors for `src/provider-health.js`, `src/provider-capabilities.js`, `src/source-health.js`, and `src/provider-delivery-diagnostics.js`. They are outside this pairing-control change and have not been modified here.
- A separate attempt to observe the intermediate unauthenticated state was rate-limited by Browser Rendering; it remains to be confirmed alongside the real APK flow. Automated Node regression execution and physical-device verification also remain pending.

- Follow-up rendered interaction with the inbox stubbed as unauthenticated confirmed the intermediate state: **Waiting for APK…**, **Clear pending key** visible, and the waiting-for-authentication status message. No page JavaScript errors occurred in this interaction.


## Lab-side pairing registration hardening (2026-12-31)

- The Lab now performs a read-after-write check: after `POST /pair`, it immediately calls `GET /inbox` with the newly issued key and verifies that the receiver returns the exact expected workspace and a valid inbox contract. The key is only presented as ready after this read-back succeeds.
- The waiting status identifies the exact receiver origin and API path used by the Lab, so a later APK-side endpoint mismatch can be investigated from concrete endpoint evidence rather than inferred from the key.
- Receiver errors now distinguish `pairing_not_found` from `pairing_expired`; the previous generic “expired or revoked” message obscured this distinction.
- Pairing lifetime is now 24 hours and renews on authenticated activity (`status`, `events`, and `ack`); inbox polling renews only after APK authentication, so an unattended pending key still expires. Expired pairing hashes are retained for up to 30 days for diagnostics, then pruned during a later pairing operation. Only SHA-256 hashes are stored; raw pairing keys are not persisted by the receiver.
- Regression coverage now includes pairing response metadata, active inbox renewal, unknown-key diagnostics, expired-key diagnostics, tombstone retention, and Lab read-back validation including workspace mismatch and incomplete responses.
- This is source/test evidence only until the updated branch passes CI and a new preview deployment is verified. It does not prove the Android APK is configured to use the same receiver URL, nor does it complete fresh-device capture verification.
- Android Probe source and sender behavior remain unchanged. No merge or production deployment is authorized.
