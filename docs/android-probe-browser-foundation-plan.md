# Android Probe Browser — Foundation Plan

Date: 2026-12-30  
Repository: `alihaideromer-ux/Yozora-Playback-Engine`  
Current workstream: `feat/android-webview-response-probe`  
Current draft PR: [#36](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/36)

## 1. Product direction

Evolve the existing Android WebView response probe into a purpose-built browser for Yozora streaming investigation.

This is not a general-purpose browser with diagnostic controls permanently spread across the screen. It is a browser with a clean everyday browsing surface and a focused investigation workspace that appears when requested.

The browser and capture system are independent of STX connectivity. Capture starts locally when a browsing session starts; STX is an optional synchronization destination, not the switch that enables evidence collection.

## 2. UX principles

- **Browser first:** the default screen prioritizes web content and a compact address/navigation bar.
- **Minimal persistent controls:** keep only essential browser actions visible. Do not place filters, export actions, pairing forms, request logs, and diagnostic controls around the page.
- **Contextual investigation:** network, provider, HLS, playback, and evidence tools live in a dedicated inspection workspace. Relevant detail is shown in context rather than permanently occupying the browser.
- **Quiet capture:** capture runs automatically in the background while a browsing session is active.
- **Visible assurance, not clutter:** show a small capture/sync status indicator. Detailed queue counts and failures are available in the inspection workspace.
- **No surprise playback:** app launch opens a browser start surface; it must not automatically navigate to or autoplay a hard-coded episode.
- **Preserve working evidence:** retain the existing Anixio capture adapter, redaction, compact export, full HLS export, and verified playlist chunking while replacing the surrounding experience.

## 3. Target architecture

1. **Browser surface** — start page, address/search, back, forward, reload, page content, and a small overflow menu.
2. **Capture service** — observes supported browser navigation and provider activity without requiring the user to arm a probe manually.
3. **Durable local outbox** — writes each event to persistent storage before considering it safely captured for synchronization. Each event has a stable event ID, capture timestamp, and browsing-session ID.
4. **Delivery manager** — uploads bounded batches, retries failures, validates server acknowledgements, and retains unacknowledged events across process death and device restart.
5. **Investigation workspace** — contextual timeline and focused Network, Provider, HLS, Playback, and Evidence views.
6. **STX connector** — optional paired destination. Connecting later drains already-captured local evidence; disconnecting never stops capture.

Delivery must be idempotent across retries. Stable event/batch identifiers and receiver-side deduplication are required because a server may accept a batch while the client loses the response. A successful HTTP status alone is not proof that every event was accepted.

## 4. Existing baseline and risks

Verified from the current Android source and STX preview endpoint:

- App launch currently loads a hard-coded Anixio episode URL.
- Browser content shares the screen with probe, filter, export, pairing, sync, and event-log controls.
- Captured events are currently kept in memory; the pending queue is capped at 300 events.
- The visible event history is capped at 400 events.
- The client sends batches of six and removes the batch after any 2xx response without validating the returned accepted count.
- A process death can lose queued evidence.
- The STX preview receiver stores incoming batches under server-generated IDs. Its Lab-side inbox acknowledgement is a separate operation; the mobile sender currently has no stable idempotency key for retrying an accepted-but-unacknowledged upload.
- Existing compact and full-HLS export behavior has been device-tested and must remain covered by regression checks.

## 5. Bounded roadmap

### M1 — Clean browser foundation and capture integrity

**Goal:** make the app usable as a browser while ensuring evidence is captured and delivered reliably.

Scope:
- Replace automatic episode launch with a clean start page and minimal browser navigation.
- Keep the main browsing surface free of persistent diagnostic panels and controls.
- Start capture automatically for active browsing sessions using the existing proven adapter.
- Add a durable local event outbox with stable event and batch IDs.
- Make STX synchronization optional, retryable, restart-safe, and acknowledgement-aware.
- Add a compact status indicator; put queue detail and connection management inside the investigation workspace or overflow context.
- Preserve redaction and existing export behavior.

**Completion criteria:**
1. Launching the app does not autoplay or automatically load a specific episode.
2. A user can open and navigate to a URL using the clean browser surface.
3. Capture begins without an ARM action and continues while STX is disconnected.
4. Captured events survive app process termination and device restart.
5. Reconnecting STX delivers all queued events; retries do not create duplicate evidence.
6. The client removes only events confirmed accepted by the receiver and preserves failed/partial batches.
7. The user can see whether capture is active, how many events are pending, and whether STX is connected without opening a crowded control panel.
8. Existing compact and full-HLS export regression checks continue to pass.

**Validation sequence:**
- First run the existing Android build workflow on the unchanged baseline.
- Test local persistence and recovery with a small synthetic event set before wiring the full capture stream.
- Test disconnected capture → force-stop/relaunch → reconnect → STX import and verify event IDs/counts.
- Only then run a real episode capture on the Android device.

### M2 — Contextual investigation workspace

**Goal:** make detailed investigation powerful without cluttering browsing.

Scope:
- Dedicated inspection entry point from the browser.
- Network request/response timeline and filters.
- Provider and episode context.
- HLS master/media playlist inspection and segment/key request metadata.
- Playback state, errors, and source transitions.
- Evidence export and STX sync status.

**Completion criteria:** each view exposes the evidence needed for its task, can be opened and dismissed without disrupting playback, and does not add permanent controls to the browsing surface.

### M3 — Browser capabilities selected by actual workflow

**Goal:** add only the browser capabilities needed for repeated investigation sessions.

Candidate areas include tabs, history, bookmarks, downloads, and session restoration. Each must be justified by a concrete workflow and added in bounded increments; this is not a commitment to recreate every feature of a mainstream browser.

## 6. Boundaries

- Preserve the existing Yozora playback engine, provider order, provider implementations, and production behavior.
- Keep Android Probe Browser work isolated from production playback and production Worker changes.
- STX receiver changes required for idempotency must be coordinated with the separate STX workstream and remain preview-only until explicitly approved.
- Do not commit raw captures, pairing keys, live tokens, cookies, authorization headers, or unredacted signed URLs.
- Do not bypass authentication, DRM, paywalls, or access controls.
- Keep the existing Android POC draft PR unmerged until branch lineage, CI, and the new milestone are reviewed.

## 7. Current execution checkpoint

- Current Android branch head: `f7445ed48e29fa6aeb114b3432baa501a108502c`.
- PR #36 remains draft and targets `feat/android-webview-bridge-poc`.
- The branch and its PR base have diverged; the branch is 36 commits ahead and 2 commits behind its base. PR mergeability currently reports false. Do not merge or silently retarget it.
- Baseline CI verified on the unchanged Android source at f7445ed: Android Probe APK run 52598909937 passed; Android WebView Bridge POC run 52598910010 passed; Playback Engine Tests run 52598909993 passed. The combined status also reports a Vercel build-rate-limit failure, which is separate from the passing Android workflows.
- M1 planning is committed. The first implementation slice adds a SQLite-backed outbox, event/session IDs, stable batch IDs, accepted-count validation, and a receiver capability check.
- The STX preview branch adds idempotent batch receipt storage and a duplicate-upload smoke test.
- Baseline Android build and playback tests passed at `f7445ed`; new Android and STX CI runs are queued. Real-device restart/reconnect validation remains outstanding.
- Continue on the existing active branch while PR #36 stays draft. Resolve its base divergence before review or merge; do not silently retarget it.
