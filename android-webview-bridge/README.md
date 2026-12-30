# Yozora Probe Browser

A purpose-built Android browser foundation for Yozora streaming investigation.

## Browser experience

- Launches to a clean start surface; no episode is automatically opened.
- The main screen contains an address/search field, back, forward, reload, a small capture/sync indicator, and one **Inspect** entry point.
- Accepts ordinary HTTP and HTTPS URLs. Text that is not an address is sent to web search.
- The detailed capture timeline, filters, export actions, and STX pairing/sync controls are grouped in the contextual Investigation workspace.
- Capture starts automatically and remains independent of STX connectivity.

The investigation workspace is intentionally separate from the everyday browsing surface. Do not add diagnostic buttons, request logs, pairing inputs, or export controls permanently around the page.

## Capture and delivery

- The existing Anixio adapter continues to observe supported playback API responses and browser resource activity.
- Each event receives a stable event ID, capture timestamp, and browsing-session ID.
- Captured events are written to a local SQLite outbox before they are considered queued for delivery.
- Upload batches receive stable IDs and remain in the outbox until the receiver confirms the complete accepted count.
- The client requires STX receiver idempotency version 1 before enabling synchronization.
- The STX preview receiver stores workspace-scoped idempotency receipts separately from the Lab inbox. Pending inbox batches and their receipts are retained for 30 days. Pending receipts retain enough event payload to restore an inbox item if expiry races a delayed retry. Lab acknowledgement removes the payload and promotes the small receipt to a permanent deduplication marker, so a retry after import or pairing-key renewal cannot recreate the batch. Reusing a batch ID with different event content is rejected.
- STX remains optional. Evidence captured while disconnected stays on the device.
- Sensitive query values and credential-like body fields continue to be redacted before transmission.
- Compact filtered export and full HLS export remain available in the Investigation workspace.

The Android client and STX preview receiver must both support idempotent batch delivery before synchronization is considered complete. Real-device restart/reconnect verification remains part of M1 acceptance.

## Connect to STX Lab

1. Open the STX Lab preview and create or open a workspace.
2. In STX Lab, choose **Pair probe with this workspace**.
3. Copy the temporary pairing key.
4. Open **Inspect**, paste the key, and tap **Connect STX**.
5. Capture continues locally whether or not the connection is available. Once connected to a receiver advertising idempotency version 1, pending batches upload automatically.
6. Return to STX Lab to import and inspect the evidence.

Pairing keys expire after one hour. A new key can be issued for the same workspace; stable batch receipts are scoped to the workspace so retries remain deduplicated across re-pairing. Unacknowledged batches and pending receipts remain available for 30 days; acknowledged receipts remain as small deduplication markers. Session cookies and authorization headers are not uploaded. Query credentials and common signed-URL fields are redacted before transmission.

## Build

The GitHub Actions workflow **Android Probe APK** builds `app-debug.apk` and publishes it as the artifact `yozora-response-probe-debug-apk`.
