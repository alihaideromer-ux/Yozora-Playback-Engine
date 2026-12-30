# Yozora Probe Browser

A purpose-built Android browser foundation for Yozora streaming investigation.

## Product direction

The default experience is a clean browser surface. Detailed Network, Provider, HLS, Playback, and Evidence tools belong in a contextual investigation workspace rather than permanently surrounding the web page.

Capture is local-first and independent of STX connectivity. The app opens to a browser start surface; it must not autoplay a hard-coded episode.

See [Android Probe Browser Foundation Plan](../docs/android-probe-browser-foundation-plan.md) for the bounded roadmap and acceptance criteria.

## Current capture behavior

- The existing Anixio capture adapter continues to observe the supported playback endpoints and browser resource activity.
- Events are assigned stable event IDs, capture timestamps, and a browsing-session ID.
- Captured events are written to a local SQLite outbox before they are considered queued.
- Upload batches receive a persistent batch ID. A batch remains in the outbox until the receiver confirms the full accepted count.
- The sender requires STX receiver idempotency version 1 before enabling synchronization. Retries reuse the same batch ID.
- STX remains optional. Events captured while disconnected remain locally queued.
- Sensitive query values and credential-like body fields continue to be redacted before transmission.
- Compact filtered export and full HLS export remain available during the transition.

The Android client and STX preview receiver must both support idempotent batch delivery before synchronization is considered complete. The receiver-side implementation is tracked in the separate STX investigation workstream.

## Connect to STX Lab

1. Open the STX Lab preview and create or open a workspace.
2. In STX Lab, choose **Pair probe with this workspace**.
3. Copy the temporary pairing key.
4. Paste it into the app and tap **CONNECT STX**.
5. Capture continues locally whether or not the connection is available. Once connected to a receiver advertising idempotency version 1, pending batches upload automatically.
6. Return to STX Lab to import and inspect the evidence.

Pairing keys expire after one hour. Session cookies and authorization headers are not uploaded. Query credentials and common signed-URL fields are redacted before transmission.

## Build

The GitHub Actions workflow **Android Probe APK** builds `app-debug.apk` and publishes it as the artifact `yozora-response-probe-debug-apk`.
