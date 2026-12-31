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

**Validation sequence (deferred until after M2):**
- Run the Android emulator durable-outbox instrumentation and resolve any runner/infrastructure failure.
- Test disconnected capture → force-stop/relaunch → reconnect → STX import and reconcile event IDs/counts.
- Verify compact and full-HLS exports, general browsing/navigation, Inspect behavior, and no autoplay on launch.
- Record the combined regression evidence before final release/review. These checks are intentionally deferred so M2 implementation can proceed without interruption.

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

- Android branch: `feat/android-webview-response-probe`; latest inspected PR #36 head: `1889f45edd37680a3f56ca97b915c1ac7edce2ab`.
- PR #36 remains draft and unmerged, targeting `feat/android-webview-bridge-poc`. GitHub reports it as not mergeable because its branch lineage is divergent; do not merge or silently retarget it.
- Baseline Android build and playback tests passed on the unchanged POC source at `f7445ed`.
- Android source now contains a SQLite-backed local outbox, stable event/session/batch IDs, accepted-count validation, and a receiver capability check.
- The Android app now launches to a clean start surface, supports general HTTP/HTTPS navigation and search, and groups investigation controls in a separate Inspect workspace. Its compact bottom status shows capture state, pending count, and STX connection without adding another control panel. The hard-coded episode launch and always-visible probe controls have been removed.
- Browser navigation is limited to HTTP/HTTPS, file/content access is disabled, and the response bridge checks that the reported page and API host are both Anixio.
- Added an Android instrumentation test that creates synthetic events, closes and reopens the SQLite store, verifies the same batch ID and event IDs recover, and verifies only an acknowledged batch is deleted.
- Added an emulator-backed `connectedDebugAndroidTest` step to the Android WebView Bridge workflow.
- STX preview receiver changes are on `feat/lab-investigation-workspace-v1`, PR #37 head `9c4509258eab19d4f29413151e470867614e5878`, still draft and unmerged. Idempotency receipts are workspace-scoped, survive Lab inbox acknowledgement and pairing-key renewal, reject reuse of a batch ID with changed content, and retain pending inbox batches/receipts for 30 days. Pending receipts retain event payload to restore an inbox item if expiry races a delayed retry; Lab acknowledgement removes that payload and promotes the small receipt to a permanent deduplication marker.
- Android head `b4d41287e3c0841d6985bfdb1bd12f02485dc454`: Playback Engine Tests run `52843723312` passed; Android Probe APK run `52843723285` passed and uploaded `yozora-response-probe-debug-apk`; Android WebView Bridge POC run `52843723342` built the APK successfully and was still running the emulator durable-outbox instrumentation at the last inspection.
- STX head `84dbc3a8d5b58a60db3c2d0af13c11d1c5004602`: Playback Engine Tests run `52843796600` passed, including Node 22 deployed-relay smoke coverage and Node 13 regression tests. The smoke test now creates unique workspace and batch identifiers for each run.
- The old Actions backlog was cancelled; only targeted validation workflows were restarted.
- Real-device validation of disconnected capture, force-stop/relaunch, re-pairing, and event-ID/count reconciliation remains outstanding.

### M2 — Contextual investigation workspace

**Goal:** turn the existing flat Inspect panel into a focused investigation workspace with clear task-oriented views, using the evidence already captured by the current adapter.

**Implementation scope (bounded):**
1. **Workspace navigation:** add a compact, horizontally scrollable view selector for Network, Provider, HLS, Playback, and Evidence. Keep one view visible at a time; preserve the browser surface and its single Inspect entry point.
2. **Network:** show the existing request/response timeline with event and track filters, readable status/method/host/path summaries, and a clear empty state.
3. **Provider:** show current episode path, selected SUB/DUB classification and confidence/source, plus a chronological provider/episode event summary. Do not add provider resolvers or change provider behavior.
4. **HLS:** summarize captured master/media playlist responses using existing metadata (HTTP status, variant/segment count, duration, host, fingerprint); expose the captured playlist body only as a detail/expand action when present. Do not fetch playlists or segments independently.
5. **Playback:** show observed player audio tracks and track-change events, episode navigation, HTTP/load errors, and the latest observed playback-related state. Label observations as captured evidence; do not infer playback success when no event proves it.
6. **Evidence:** group capture pause/resume, compact mode, export actions/chunk progress, and STX pairing/sync status here. Preserve current export and delivery behavior.

**Acceptance criteria:**
- The five views are reachable inside Inspect and only one view is shown at a time.
- Opening/closing Inspect does not navigate, reload, pause, or otherwise disrupt the browser page.
- Network filters remain functional and do not mutate captured evidence.
- Provider and Playback views distinguish explicit signals from inferred/unknown track classification.
- HLS summaries use captured event metadata and never claim that a segment played merely because it appeared in a playlist.
- Full playlist bodies remain available in the HLS detail view and existing export paths remain unchanged.
- Evidence actions retain their current semantics; STX remains optional and capture remains local.
- No diagnostic controls are added to the persistent browser surface.
- No production playback engine, provider order, production Worker, or production storage changes.

**Execution sequence:**
- First, implement the view shell and move existing controls into their correct views without changing capture/sync/export logic.
- Build the APK immediately as the first feasibility gate.
- Then add data-backed summaries one view at a time, using only fields already present in captured events.
- Keep the milestone bounded; visual/device regression is part of the post-M2 validation pass agreed for M1/M2.

**Out of scope:** tabs/history/bookmarks/downloads; new provider adapters or network fetches; independent HLS segment probing; playback control; live player instrumentation beyond the existing capture adapter; STX protocol changes; redesign of the browser home/navigation surface.

### M1 implementation checkpoint

<escape>**Implementation status: COMPLETE — validation intentionally deferred until after M2.**</escape>

Implemented in source:
1. Durable SQLite outbox and stable event/session/batch identifiers.
2. Accepted-count validation and retry-safe client batch IDs.
3. Minimal browser start surface and ordinary HTTP/HTTPS navigation/search.
4. Contextual Inspect workspace for timeline, filters, exports, and STX connection.
5. Workspace-scoped STX idempotency receipts retained after inbox acknowledgement and pairing-key renewal.

Deferred validation backlog (to execute after M2):
1. Final result for Android emulator durable-outbox instrumentation; APK compilation and targeted APK workflow passed on `b4d4128`.
2. Record and reconcile the real-device disconnected → force-stop/relaunch → reconnect test with event IDs/counts.
3. Regression verification of compact and full-HLS export on the current browser build.
4. Record device verification of general browsing, navigation, Inspect workspace, and no autoplay on launch.

Already passed on current targeted commits:
- Android Probe APK build and artifact upload (`52843723285`, head `b4d4128`).
- Android Playback Engine Tests (`52843723312`, head `b4d4128`).
- STX deployed-relay smoke test and regression suite on Node 22/13 (`52843796600`, head `84dbc3a`).

Keep M1 implementation scope closed. Proceed to M2. Do not expand M1 scope; carry its deferred validation backlog into the post-M2 regression pass.


### M2 execution checkpoint

- Status: implementation in progress.
- Workspace shell and five views committed at `29d056c9bd00283d1a54ba6886773fb74f00a8fa`.
- Live evidence refresh and richer Network status/host summaries committed at `223a59431f8bb13325b8d6631b7f8e56ef1ff6ec`.
- Current event model provides request/resource events, API response classifications, HLS metadata/body, episode navigation, audio-track observations, and HTTP/load errors. The UI labels these as captured evidence and avoids asserting that playlist entries played.
- Playback Engine Tests run `52846855717` passed on the latest M2 source commit.
- Android Probe APK run `52846855867` passed on source commit `223a594`.
- Android WebView Bridge workflow `52846855714` built the APK successfully; durable-outbox instrumentation is still running.
- The newer HLS playlist-selection change (`1222db0`) is awaiting its own APK build.
- Next: resolve the APK build result, correct any compile issues, then continue reviewing view content and interaction boundaries before closing M2.


## Latest M2 execution update — 2026-12-31

This checkpoint supersedes earlier pending-build notes above.

- Latest Android branch head at this checkpoint: `3344e7ab6b29d2aa20b5913dac4d7ba222913a8b` (documentation/PR evidence update after the M2 UI implementation commits).
- Five-view Inspect workspace is implemented: Network, Provider, HLS, Playback, and Evidence.
- Live evidence refresh and richer Network host/status/body-size summaries are implemented.
- HLS view now supports selecting one of the captured playlists and expanding that playlist's captured body. This is inspection of stored evidence only; it does not independently fetch playlists or segments.
- Playback Engine Tests passed on the HLS implementation commit `1222db0f8291dee23c34c3eac4094144df1f8f03`, run `52848538694`.
- Latest Android Probe APK build passed on that same implementation commit, run `52848538579`. Artifact: [yozora-response-probe-debug-apk](https://api.github.com/repos/alihaideromer-ux/Yozora-Playback-Engine/actions/artifacts/18280214155/zip), artifact ID `18280214155`.
- Android WebView Bridge workflow `52848538690` built the APK successfully, but its emulator durable-outbox instrumentation step is still running. The artifact-upload step has not yet started. Do not mark emulator instrumentation passed.
- Combined M1 + M2 regression remains intentionally deferred until M2 implementation is complete, per the user's decision. The backlog remains: emulator durable-outbox result, real-device restart/reconnect reconciliation, compact/full-HLS export regression, and browser/navigation/Inspect/no-autoplay verification.
- M2 remains in implementation/verification; do not start M3. PR #36 remains draft and unmerged because GitHub reports base/head divergence.


## Emulator instrumentation failure and runner adjustment — 2026-12-31

- Android WebView Bridge workflow `52848538690` compiled the debug APK successfully, then failed before instrumentation could start because the hosted emulator never appeared as `emulator-5554`; the runner repeatedly returned `adb: device 'emulator-5554' not found` and ended with `Timeout waiting for emulator to boot`.
- This is an emulator startup/runner failure. The instrumentation test itself did not execute, so no application-level pass/fail conclusion can be drawn from this run.
- The workflow runner was pinned from `ubuntu-latest` (the failed job used Ubuntu 26.04) to `ubuntu-24.04` in commit `5de33c359443717460a4ff8b1647d4875944f1fb` to avoid moving runner-image changes.
- GitHub's contents-API commit did not trigger a new Actions run. A fresh run using the pinned workflow definition remains required; do not claim the runner adjustment is validated yet.
- The separate Android Probe APK workflow passed on HLS UI commit `1222db0` (run `52848538579`, artifact `18280214155`), and Playback Engine Tests passed (run `52848538694`).
- M2 and the combined M1/M2 regression pass remain open. Do not start M3.


## Pinned-runner verification update — 2026-12-31

Correction to the prior note: the pinned workflow did trigger. GitHub Actions run `52850683418` was created for commit `5de33c359443717460a4ff8b1647d4875944f1fb` on the pinned `ubuntu-24.04` runner.

- Runner setup, Android SDK setup, Gradle setup, and debug APK compilation all passed.
- The durable-outbox instrumentation step is currently running; upload is pending until it completes.
- This is the first run that actually exercises the pinned runner. Await its final result before deciding whether to change emulator setup further.
- Do not describe the runner adjustment as untriggered or instrumentation as passed until the run concludes.


## Emulator fallback diagnosis and correction — 2026-12-31

- Pinned-runner workflow run `52850683418` completed: APK compilation passed, but durable-outbox instrumentation did not start because the emulator process exited during launch.
- The emulator log identified the cause explicitly: `Software CPU emulation (-accel off) is not supported` unless `ANDROID_I_WANT_MY_TCG=yes` is set. The runner had selected software CPU emulation because Linux hardware acceleration was unavailable.
- Updated `.github/workflows/android-webview-bridge.yml` in commit `966b6bb6a0ecebfd7f6292c58b90cc3dfbd6d947` to pass `ANDROID_I_WANT_MY_TCG=yes` to the emulator-runner action. This enables the emulator's documented TCG software CPU fallback instead of failing immediately at launch.
- The workflow change should trigger a fresh run. Treat it as a targeted infrastructure fix, not as proof that instrumentation now passes. Verify the new run's emulator boot, instrumentation result, and artifact upload.
- If TCG startup exceeds the existing 600-second boot timeout or proves too slow, stop and reassess the runner strategy rather than repeatedly retrying unchanged settings.
- M2 remains open; M1+M2 combined regression remains deferred until implementation closes. Do not start M3.


## TCG fallback run started — 2026-12-31

- Workflow run `52853109863` was triggered by the TCG fallback workflow commit `966b6bb6a0ecebfd7f6292c58b90cc3dfbd6d947`.
- Runner setup, JDK 17, Android SDK, Gradle, and debug APK compilation have passed.
- The durable-outbox instrumentation step is currently in progress; artifact upload remains pending behind that step.
- This run is the direct validation of the `ANDROID_I_WANT_MY_TCG=yes` correction. Do not claim emulator or instrumentation success until the job completes.


## Instrumentation dependency fix and rerun — 2026-12-31

- TCG fallback run `52853109863` booted the emulator successfully (`sys.boot_completed=1`) and built the debug APK. Instrumentation then stopped during Gradle dependency resolution before tests executed: the declared coordinate `androidx.test:ext:junit:1.2.1` does not exist.
- Corrected the dependency coordinate to `androidx.test.ext:junit:1.2.1` in `android-webview-bridge/app/build.gradle.kts`, commit `b626f1265b5154e6b0028d465c181ee0a6d8ed6f`.
- Validation reruns triggered for the corrected commit: Android WebView Bridge `52856319007`, Android Probe APK `52856319029`, and Playback Engine Tests `52856319033`. At this checkpoint the Android 13.14 and Node 22 test jobs both passed; APK builds were still running, and the emulator instrumentation result was pending.
- The previous failure is a build-dependency configuration issue, not an emulator failure or a test assertion. Keep M2 open until the corrected instrumentation run completes and the remaining M1/M2 regression evidence is collected.


## Real-device durable-outbox lifecycle verified — 2026-12-31

- User-confirmed on a physical Android device: streamed content while STX was disconnected, closed the stream, and observed a non-zero pending count.
- Force-stopped Android Probe Browser and relaunched it; the pending count remained, confirming queued events survived process termination and app recreation.
- Reconnected STX; the queued events began sending and synchronization completed.
- User confirmed the pending count returned to zero after synchronization.
- Record this as a passed real-device disconnected-capture → process-restart persistence → reconnect delivery → acknowledgement/queue-clear lifecycle check.
- This is manual real-device evidence, not a substitute for the separate automated emulator instrumentation job. The latest emulator workflow run 52856319007 failed at emulator boot timeout before instrumentation executed; investigate/fix the CI runner path separately.
- Remaining combined regression items: compact/full-HLS export, browser navigation/Inspect/no-autoplay, and automated durable-outbox instrumentation. M2 remains open until the remaining checks and evidence are complete; do not start M3.


## App-to-Lab receipt confirmation — 2026-12-31

- User explicitly confirmed that delivery from Android Probe Browser to the Lab succeeded after reconnecting STX.
- Combined with the observed pending count returning to zero, record the real-device path as successful end-to-end delivery and queue clearance, not merely a completed send attempt.
- Automated emulator instrumentation remains a separate CI validation item; the latest attempt failed before test execution due to emulator boot timeout.


## M2 implementation boundary — 2026-12-31

- Decision: close M2 feature implementation and move forward on the roadmap. Do not hold subsequent planned work behind the remaining regression checklist.
- The five task-oriented Inspect views (Network, Provider, HLS, Playback, Evidence), live evidence refresh, Network summaries, and captured-playlist selection/body inspection are implemented. No additional M2 feature expansion is planned.
- The real-device durable-outbox lifecycle and app-to-Lab delivery are confirmed successful by the user: capture while disconnected, pending events survive force-stop/relaunch, reconnect delivers to Lab, and the pending queue clears.
- Final verification is intentionally consolidated into a dedicated end-of-roadmap gate: automated emulator durable-outbox instrumentation (currently blocked by emulator boot timeout before test execution), compact/full-HLS export regression, browser navigation/Inspect/no-autoplay regression, and any fixes those checks reveal.
- This is an implementation-scope closure, not a release approval. Keep PR #36 draft/unmerged and PR #37 draft/unmerged; no production deployment. Do not reopen M2 for speculative features—only for a concrete defect discovered during final verification.
- Current PR #36 head at this checkpoint: c6c6dc645000761f8b5cfe9d2c7e01eff7a7009e. Playback Engine Tests on that head passed in run 52872738638.
- Next: begin M3 discovery/planning from actual repeated investigation workflows. First select one high-value browser capability and validate its need/feasibility with a small bounded test before implementation. Keep the M3 scope narrow; do not treat the candidate list as a commitment to build every browser feature.


## M3 kickoff — tabbed investigation sessions (2026-12-31)

**Milestone state: DISCOVERY / FEASIBILITY GATE — no browser feature implementation authorized yet.**

M2 implementation is complete. Its remaining combined regression checks are carried into the final verification gate and do not block M3. This implementation boundary supersedes earlier M2 status notes in this document. M2 is not a release approval.

### Workflow evidence and candidate

The repeated investigation workflow is: navigate to a page/provider, inspect captured evidence, reproduce an issue, and diagnose it. Prior project discussions also identified the loss of page context while moving between investigation pages as a browser gap. The current Android implementation owns one WebView, so changing the current page replaces the active page context.

**Selected first candidate: multiple live tabs.** Tabs have more direct value for preserving separate provider/page contexts than adding bookmarks or downloads first. This is a candidate for a bounded feasibility test, not a commitment to build a full browser tab manager.

### Smallest risky assumption

Can two WebViews coexist in the current single-Activity browser while switching the visible WebView without losing page state, corrupting capture attribution, or causing hidden-page playback side effects?

### Feasibility spike — bounded

Use a minimal two-WebView test harness; do not build tab UI or a full tab manager yet.

1. Load two deterministic local test pages, each with a distinct page/session marker and changing in-page state.
2. Switch A → B → A by detaching/attaching the WebView views without reloading them.
3. Verify each page retains its DOM state, current URL, and scroll position.
4. Verify bridge events are attributed to the originating tab/session and never mixed between tabs.
5. Check hidden-WebView lifecycle behavior: timers/media do not create unintended background activity, and returning to a tab does not trigger an unexpected reload or autoplay.
6. Build the debug APK and run the focused test on an available Android runtime/device. If the CI emulator is blocked, do not burn time on repeated identical runner retries; use the smallest practical device validation and record the limitation.

### Go / change / park criteria

- **GO:** both WebViews preserve state across switching; capture attribution remains isolated; hidden-tab behavior is controllable without destroying the page state.
- **CHANGE:** state is preserved but capture/lifecycle handling needs a narrower architecture adjustment. Document the adjustment and rerun the same focused test.
- **PARK:** WebView state or media lifecycle cannot be controlled reliably within a small bounded change. Do not proceed to tab UI; evaluate the next workflow-backed candidate instead.

### Explicit exclusions from this gate

No bookmarks, downloads, history manager, session restore, tab groups, incognito mode, provider changes, HLS probing, playback-engine changes, STX protocol changes, or production deployment. Keep the browser's everyday surface minimal; any eventual tab control must remain compact and separate from Inspect controls.

### M3 sequence

1. Document this feasibility plan before implementation.
2. Run the two-WebView spike and record test evidence.
3. Stop at the gate and choose GO / CHANGE / PARK based on evidence.
4. Only after a GO decision, define the bounded M3 tab implementation and acceptance criteria.
5. Carry all M1/M2 regression checks into the final verification gate.


### CI failure and diagnosis checkpoint — 2026-12-31

- Run `52873956964`: APK compilation passed and emulator booted. `connectedDebugAndroidTest` failed.
- The first reported failure was the pre-existing durable-outbox instrumentation test `ProbeEventStoreTest.pendingBatchSurvivesStoreRecreationAndOnlyAcknowledgedBatchIsRemoved`, followed by an instrumentation-process crash.
- The two-WebView test has no valid result from this run; no tab feasibility conclusion is drawn.
- The run did not upload its HTML/XML test report or logcat, so the precise cause is unknown. Workflow commit `d0934826820c5fd37c67ced4a6e2b718d55aa0e8` now preserves diagnostics and the APK even when instrumentation fails.
- Resume with one diagnostic-enabled run; inspect the failure evidence before changing test or app code. Keep the feasibility gate bounded.


### M3 diagnostic evidence and harness adjustment — 2026-12-31

- Recovered the diagnostic artifact from run `52929511560`. The durable-outbox instrumentation test passed (7.018s); the tab feasibility test failed at its first page-load readiness assertion (`Tab A did not finish loading`, 91.983s).
- The initial harness launched MainActivity's own WebView and then created two more WebViews. Logcat showed heavy emulator process contention during WebView startup. This is a harness-load problem to eliminate before drawing a conclusion about two-tab feasibility.
- Updated harness in commit `f4ee0672464d595ef220cc98366c79f45ed575c8`: reuse the existing browser WebView as Tab A, create one additional WebView as Tab B, load sequentially, and poll JavaScript readiness. No app/browser architecture changes were made.
- Bounded diagnostic capture in `0d094e5d97d4d2645f751cb7fcad58c785cb0518`: 15s device query and 30s logcat query. Artifact upload remains unconditional.
- Updated-harness Android workflows `52982661214` and `52982667592` are in progress; Playback Engine Tests run `52982661302` passed. Earlier diagnostic-only runs use the old three-WebView harness and are not evidence for the updated test.
- Continue only with the bounded feasibility test. A pass still requires state preservation and bridge attribution; hidden-media/timer lifecycle remains to be evaluated before GO.


## M3 CI resource-pressure diagnosis and isolated harness — 2026-12-31

- Updated-harness run `52982943017` built the debug APK successfully and completed the outbox test successfully: `ProbeEventStoreTest.pendingBatchSurvivesStoreRecreationAndOnlyAcknowledgedBatchIsRemoved` passed in 8.701 seconds.
- The separate tab test did not produce an assertion result. Its instrumentation process crashed after 87.8 seconds. The per-test logcat shows severe emulator scheduling stalls (hundreds of skipped frames and multi-second frame durations), a Bluetooth stack SIGABRT, and the target app process subsequently exited with signal 9. Device memory was approximately 2.5 GiB. This is consistent with CI emulator resource contention; it is not evidence that two WebViews are inherently infeasible.
- The paired PR run `52982951830` also crashed before completing instrumentation. APK compilation and artifact upload succeeded in both runs.
- The harness has now been isolated from MainActivity: a debug-source-only `ProbeTestHostActivity` and debug manifest host the two test WebViews, avoiding MainActivity's full browser/Inspect UI, SQLite initialization, and sync executor. The test still verifies sequential page readiness, A → B → A detach/reattach, DOM markers, scroll position, URL retention, and per-WebView bridge attribution. It also records whether a detached-page timer advances. Both WebViews are explicitly stopped, detached, and destroyed in cleanup.
- CI emulator configuration now requests 3072 MiB RAM, disables cameras, and disables Bluetooth before instrumentation to reduce unrelated emulator load. No production browser behavior or STX/outbox implementation was changed.
- Harness commits: `f7def09` (debug host), `7fd091f` (debug manifest), `8ca456c` (isolated two-WebView test), `93986a2` (host cleanup), `11faa0e` (emulator resource configuration), and `0059a1f` (stronger URL/marker assertions).
- The new CI run is the next evidence gate. Outbox remains a separately passing test; overall Android instrumentation remains open until the isolated tab test completes. No GO / CHANGE / PARK decision, tab UI implementation, merge, or deployment is authorized yet.
