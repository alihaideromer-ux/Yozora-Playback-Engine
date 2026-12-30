# Anixio Android WebView Probe — Consolidation Checkpoint

Date: 2026-12-28; direction update: 2026-12-30  
Repository: `alihaideromer-ux/Yozora-Playback-Engine`  
Working branch: `feat/android-webview-response-probe`  
Relevant export fix: `f4709a0a75aae98a6827b61571dc885f3add76e9` — `Keep compact filtered exports free of response bodies`

## Purpose

This document records the current verified state of the lightweight Android WebView proof of concept used to inspect Anixio's episode and playback request flow. It is a checkpoint for future work: preserve what works, separate observations from hypotheses, and avoid repeating completed tests.

## Current verified capabilities

- The Android WebView bridge loads Anixio episode pages and records navigation and resource activity.
- The probe captures request/response metadata for the observed stream endpoints, including `/api/stream/m3u8`.
- Events can be filtered by `ALL`, `KEY`, `HLS`, and `EPISODE`.
- `COPY FILTER` exports events matching the active filter.
- With `COMPACT: ON`, filtered export removes `details.body` while retaining useful response metadata such as status, classification, body length, segment count, duration, hosts, and playlist fingerprint.
- With `COMPACT: OFF`, `COPY HLS` preserves playlist bodies and splits long bodies into numbered chunks.
- Sensitive stream query values were redacted in the supplied captures. Do not commit raw unredacted capture logs or live stream tokens.

## Verified device test — compact filtered export

Tested on the user's Android 11 Vivo 1901 device with Anixio Episode 1.

Settings:
- `FILTER: EPISODE`
- `COMPACT: ON`
- Action: `COPY FILTER`

Observed:
- Export contained 22 source records across 2 clipboard parts (17 records in part 1 and 5 in part 2).
- Episode-specific events included `EPISODE_LOAD`, `DOCUMENT_REQUEST`, `PAGE_START`, `PLAYER_NAVIGATION`, page/resource requests, and HLS API responses.
- HLS master response metadata was retained (HTTP 200, `HLS_MASTER`, 835-byte body length in that capture, 3 playlist URLs).
- HLS media response metadata was retained (HTTP 200, `HLS_MEDIA`, 178 segments, approximately 1,420 seconds, 42,952-byte body length in that capture).
- The large HLS response body was absent from the compact export.
- No playlist-body chunk explosion occurred in compact mode.

Result: PASS for episode filtering and compact body suppression.

## Verified device test — full HLS export

Tested with:
- `COMPACT: OFF`
- `FILTER: HLS`
- Action: `COPY HLS`

Observed in one capture:
- Master playlist body length: 850 characters.
- Master playlist exposed 1080p, 720p, and 360p variants.
- A media playlist response had 178 segments and approximately 1,420 seconds of duration.
- Full media playlist body length was approximately 23.5 KB.
- Long body was split into 11 sequential body chunks.
- The export used 20 clipboard parts overall because other records and body chunks also occupy clipboard parts.
- Chunks 9, 10, and 11 were inspected. Chunk 11 contained segments 167–178 and ended with `#EXT-X-ENDLIST`.
- A second media response was observed with a different playlist fingerprint. The available excerpts do not establish why it was requested; do not assume it represents a distinct quality or episode without further evidence.

Result: PASS for retaining full HLS bodies, chunk numbering/continuity in the inspected excerpts, and final playlist termination marker.

## Current understanding of the observed playback data

- The tested episode page was `/e/180136/1/sub`.
- The observed master playlist advertised three quality variants: 1080p, 720p, and 360p.
- The inspected media playlists reported 178 segments and a duration of about 1,420 seconds.
- In the full-HLS capture, the segment host reported by the probe was `media2.anix.re`.
- In the compact capture, another media response reported `anixo.buzz` as its segment host. Treat these as separate observations from separate captures, not a contradiction to silently normalize.
- These logs establish playlist discovery and response capture. They do not, by themselves, establish that the app can independently fetch and play every referenced segment.

## Known gaps / next validation targets

1. Capture a clean Episode 2 session and confirm episode identity remains correct throughout navigation and subsequent requests.
2. Capture the complete `/api/stream/resolve` request/response pair, if that endpoint is part of the current playback path.
3. Correlate master-playlist selection with the media-playlist response actually used by the player.
4. Record actual segment/key request status and relevant response metadata during normal playback. Do not attempt to bypass authentication, DRM, or access controls.
5. Verify whether the different media playlist fingerprints correspond to retries, reloads, alternate rendition selection, or another cause; use timestamps and request correlation rather than guessing.
6. Preserve redaction of tokens and other sensitive query/body values in all exports and shared logs.

## Reproducible regression checklist

### Compact filtered export
1. Load a known Anixio episode.
2. Set `FILTER: EPISODE` and `COMPACT: ON`.
3. Tap `COPY FILTER`.
4. Confirm events belong to the selected episode.
5. Confirm large `details.body` fields are omitted while metadata remains.
6. Confirm a large playlist does not inflate the export into body chunks.

### Full HLS export
1. Load the same episode and allow HLS responses to arrive.
2. Set `FILTER: HLS` and `COMPACT: OFF`.
3. Tap `COPY HLS`.
4. Confirm master and media playlist bodies are present.
5. For a long media body, verify body-part indices run sequentially from 1 through the reported total.
6. Reassemble the body in order and confirm it ends with `#EXT-X-ENDLIST` when the playlist is a completed VOD playlist.

## Direction update — 2026-12-30

The product direction has expanded from a narrow response-inspection POC into a purpose-built Android browser for Yozora streaming investigation.

- Keep the main browsing screen minimal and content-first.
- Put detailed diagnostics, filters, export, pairing, and evidence tools in a dedicated contextual investigation workspace rather than permanently around the WebView.
- App launch must show a browser start surface, not autoplay a hard-coded episode.
- Capture must run locally and automatically during active browsing; STX connection must not control capture.
- Replace the in-memory pending queue with durable, acknowledgement-aware, idempotent delivery.
- Preserve the verified capture adapter, redaction, and export behavior.

The full bounded roadmap and acceptance criteria are in [Android Probe Browser Foundation Plan](android-probe-browser-foundation-plan.md).

## M1 implementation update — 2026-12-30

The first capture-integrity slice is now implemented in source:

- Added a SQLite-backed local outbox in `ProbeEventStore.kt`.
- Each captured event carries a stable event ID, capture timestamp, and session ID.
- Pending upload batches are assigned persistent batch IDs and remain queued until the receiver confirms the full accepted count.
- The Android sender now requires STX receiver idempotency version 1 before enabling synchronization.
- The STX preview receiver branch now stores batches under the supplied stable batch ID, returns the original receipt on retry, and preserves event/session metadata.
- The STX smoke test now sends the same batch twice and checks that only one inbox batch is stored, metadata survives, redaction remains active, and Lab acknowledgement removes the batch.

Validation:
- The unchanged Android baseline passed before implementation.
- New Android APK/build and playback-engine CI runs are queued.
- The STX receiver regression workflow is queued.
- Real-device process-restart/reconnect behavior has not yet been tested.

## Updated working rule

The earlier "no new probe features before a clean Episode 2 capture" rule remains in force for expanding provider/endpoint capture scope. It does not block the browser-foundation work now approved.

Next:
1. Verify the new Android and STX CI runs.
2. On the Android device, capture a small synthetic event set while disconnected, force-stop/relaunch the app, reconnect to an idempotency-capable STX preview, and verify all event IDs arrive once.
3. Preserve the existing compact and full-HLS export regression checks.
4. After capture integrity is verified, replace the crowded screen with the minimal browser surface and contextual investigation workspace.

Do not broaden provider adapters or claim new request-chain behavior until a clean Episode 2 capture verifies it.
