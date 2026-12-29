# Yozora Response Probe

Android WebView capture bridge for provider playback investigation.

## Connect to STX Lab

1. Open the stable Yozora preview and create or open an STX workspace.
2. In STX Lab, choose **Pair probe with this workspace**.
3. Copy the temporary pairing key.
4. Paste it into this app and tap **CONNECT STX**.
5. Load an Anixio episode and allow the player to run. Captured events are uploaded in small batches automatically.
6. Return to STX Lab; incoming requests, API responses, HLS playlists and HTTP failures are imported into the selected workspace.

Pairing keys expire after one hour. The probe queues events locally in memory while disconnected and retries uploads when the network returns. Session cookies and authorization headers are not uploaded. Query credentials and common signed-URL fields are redacted before transmission.

The current capture adapter is scoped to Anixio's stream resolve and M3U8 API endpoints. Other provider adapters can be added after this first end-to-end capture is verified.

## Build

The GitHub Actions workflow **Android Probe APK** builds app-debug.apk and publishes it as the artifact yozora-response-probe-debug-apk.
