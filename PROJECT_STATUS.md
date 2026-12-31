# Project Status

Last updated: 2026-12-31

## Project identity

Yozora Playback Engine is the reusable playback and provider integration foundation for Yozora/Tsukiro. The active Android workstream is evolving the existing WebView response probe into a purpose-built browser for streaming investigation.

## Active workstream

- Android branch: `feat/android-webview-response-probe`
- Android draft PR: [#36 — Probe Anixio resolve and HLS responses in Android WebView](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/36)
- PR state: open draft; base branch `feat/android-webview-bridge-poc`
- Latest Android source commit: `b4d41287e3c0841d6985bfdb1bd12f02485dc454` (fix nullable episode path in browser navigation). The prior compact capture/queue status and SQLite outbox instrumentation coverage remain in the branch.
- Current plan: [Android Probe Browser Foundation Plan](docs/android-probe-browser-foundation-plan.md)
- Latest POC evidence: [Anixio WebView POC checkpoint](docs/anixio-webview-poc-checkpoint.md)
- Separate STX workstream: [PR #37](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/37), draft and unmerged.

## Product direction

Build a clean, purpose-built browser with a specialized investigation workspace.

- Default browsing screen is minimal and content-first.
- Keep only essential address/navigation actions visible.
- Put Network, Provider, HLS, Playback, and Evidence tools in a dedicated contextual workspace.
- Capture automatically and locally during active browsing sessions.
- STX is an optional sync destination; connection must never control whether capture happens.
- App launch opens a start surface, not a hard-coded autoplay episode.
- Preserve the existing working Anixio capture adapter, redaction, compact export, and full-HLS export behavior.

## Current verified state

- Android WebView probe installed and tested on Android 11 / Vivo 1901.
- Episode lifecycle and resource events are captured.
- Filters available: ALL, KEY, HLS, EPISODE.
- Compact filtered export omits response bodies while retaining metadata.
- Full HLS export preserves playlist bodies and splits long bodies into chunks.
- Inspected final chunk ends with `#EXT-X-ENDLIST`.
- Detailed device observations and reproduction steps are in the POC checkpoint.

## Known capture-integrity gaps

- The original in-memory implementation capped pending uploads at 300 and visible history at 400. Pending upload storage is now SQLite-backed; the visible in-memory timeline remains capped at 400.
- Events now carry stable event IDs, capture timestamps, and browsing-session IDs.
- The client assigns persistent batch IDs and retains a batch until the receiver confirms the full accepted count.
- The client requires receiver idempotency version 1 before enabling STX synchronization.
- The STX preview branch now accepts stable client batch IDs and returns workspace-scoped receipts. Pending inbox batches and receipts expire after 30 days; pending receipts retain event payload so an inbox item can be restored if expiry races a delayed retry. Lab acknowledgement removes the payload and promotes the receipt to a permanent deduplication marker. Re-pairing does not reset deduplication, and changed content under a reused batch ID is rejected.
- The Android client and STX preview receiver changes are committed. Targeted Android APK and playback CI passed on the latest Android head; STX regression CI passed on the latest STX head. Emulator durable-outbox instrumentation and real-device restart/reconnect verification remain open.

## Branch and CI status

- PR #36 remains draft and must not be merged or silently retargeted.
- Its head branch is 36 commits ahead and 2 commits behind `feat/android-webview-bridge-poc`; GitHub currently reports the PR as not mergeable.
- Baseline CI verified on the unchanged Android source at f7445ed: Android Probe APK run 52598909937 passed; Android WebView Bridge POC run 52598910010 passed; Playback Engine Tests run 52598909993 passed. The combined status also showed a Vercel build-rate-limit failure, which is separate from the passing Android workflows.
- `.github/workflows/android-webview-bridge.yml` now builds the APK and runs the durable outbox instrumentation test on an Android emulator before uploading the APK artifact.
- Continue M1 on the existing active branch while keeping PR #36 draft and unmerged. Resolve its base divergence before review or merge; do not silently retarget it.

## Current milestone

**M2 — Contextual investigation workspace**

**M1 implementation complete; combined validation deferred until after M2. M2 implementation is active.** The five-view Inspect workspace, live evidence refresh, Network summaries, and selectable HLS playlist/body inspection are implemented. M2 is not closed until the remaining bounded refinements and agreed combined regression pass are completed.

Current commits:
- Android outbox and sender: `22aefd54f379a149d08ff239971832a945bdbb55`
- Android browser UI and general navigation: `0e8660c188fcb4c3b96f22488b8673108e589894`
- Android bridge scope and safe navigation: `c8cf0db569e686048ec589dba499f7c1e252700a`
- STX workspace-scoped idempotency and persistent receipts: `5b8afcb26b450f90a694818d27c54f585cd968a7`
- STX retry/re-pair/mismatch regression checks: `75a4ea0d02e68a58bd7fd6f69366a008a8d2c7d6`
- STX 30-day inbox retention: `14a5667d9c327868e970f46e04ffc5d76fb44a95`
- STX acknowledged-receipt retention and scaled inbox limits: `b40f570094653799bdfbe4030ec13ac4264c57e9`
- STX pending-receipt payload recovery: `ff73d1735c2621edc389da8edf3997858a1fe40f`
- STX cross-repair inbox visibility regression test: `9c4509258eab19d4f29413151e470867614e5878`

Validation status:
- Baseline Android APK build and playback tests passed at `f7445ed`.
- Android head `b4d4128`: Playback Engine Tests run `52843723312` passed; Android Probe APK run `52843723285` passed and uploaded the debug APK; Android WebView Bridge POC run `52843723342` built the APK successfully and was still running emulator outbox instrumentation at last inspection.
- STX head `84dbc3a`: Playback Engine Tests run `52843796600` passed, including deployed relay smoke coverage on Node 22 and the regression suite on Node 13.
- The previous Actions backlog was cancelled; targeted validation workflows were restarted.
- Real-device process-restart/reconnect test remains outstanding.

Next actions:
1. Build and refine the five-view M2 Inspect workspace. HLS playlist selection was added at `1222db0`; APK run `52846855867` passed for the previous UI slice (`223a594`), and Android WebView Bridge run `52846855714` built successfully while durable-outbox instrumentation continues.
2. Verify each view uses existing captured evidence and preserves capture, export, and STX behavior.
3. Keep the M1 validation backlog intact for the agreed post-M2 regression pass: emulator durable-outbox instrumentation, real-device restart/reconnect reconciliation, compact/full-HLS export, and browser/navigation/Inspect/no-autoplay checks.
4. Update the PR validation record after implementation and combined regression evidence. PR #36 remains draft and unmerged pending branch-lineage review.

## Working constraints

- Keep Android Probe Browser work isolated from production playback engine changes.
- Preserve provider order, provider implementations, playback behavior, and production storage.
- Coordinate any STX receiver idempotency changes through the separate STX workstream and keep them preview-only until explicitly approved.
- Preserve redaction; never commit live tokens, credentials, cookies, authorization headers, or unredacted signed URLs.
- Do not bypass authentication, DRM, paywalls, or access controls.
- Keep milestones bounded and stop for review at completion boundaries.

## Latest M2 validation checkpoint — 2026-12-31

- Latest Android UI implementation commit: `1222db0f8291dee23c34c3eac4094144df1f8f03`.
- Playback Engine Tests run `52848538694`: passed.
- Android Probe APK run `52848538579`: passed; artifact ID `18280214155`, [download artifact](https://api.github.com/repos/alihaideromer-ux/Yozora-Playback-Engine/actions/artifacts/18280214155/zip).
- Android WebView Bridge run `52848538690`: APK build step passed; durable-outbox emulator instrumentation is still in progress; no pass claim.
- PR #36 head is `3344e7ab6b29d2aa20b5913dac4d7ba222913a8b`; it remains open, draft, unmerged, and not mergeable due to branch divergence.
- PR #37 remains open, draft, and unmerged. No production deployment or merge.
- Next: let the emulator instrumentation finish and inspect its result; then finish only remaining M2 refinements. After M2 implementation, run the combined M1/M2 regression backlog (including emulator result, real-device restart/reconnect, compact/full-HLS export, navigation/Inspect/no-autoplay). Stop at M2 boundary; do not start M3.

## Session handoff

At the start of each session:
1. Read this file and the current foundation plan.
2. Read the latest relevant checkpoint.
3. Inspect the active PR, head/base SHAs, branch ancestry, recent commits, and CI.
4. Confirm the active goal and smallest risky test before implementation.
5. Update status, decisions, and evidence checkpoints as verified state changes.


## Latest CI diagnosis — 2026-12-31

- Android Probe APK run `52848538579` passed on `1222db0`; artifact `18280214155` is available: https://api.github.com/repos/alihaideromer-ux/Yozora-Playback-Engine/actions/artifacts/18280214155/zip
- Playback Engine Tests run `52848538694` passed.
- Android WebView Bridge run `52848538690` compiled the APK successfully but failed during emulator startup, before the durable-outbox instrumentation test ran. Logs show Ubuntu 26.04, missing `emulator-5554`, and `Timeout waiting for emulator to boot`; this is infrastructure failure, not a test assertion failure.
- Workflow runner pinned to Ubuntu 24.04 in commit `5de33c359443717460a4ff8b1647d4875944f1fb`. GitHub did not start a new Actions run for the contents-API commit; the pinned workflow still needs a fresh run to validate the adjustment.
- PR #36 remains open/draft/unmerged and non-mergeable due to base divergence. PR #37 remains draft/unmerged. No production deployment or merge.


## Pinned-runner verification update — 2026-12-31

Correction to the prior note: the pinned workflow did trigger. GitHub Actions run `52850683418` was created for commit `5de33c359443717460a4ff8b1647d4875944f1fb` on the pinned `ubuntu-24.04` runner.

- Runner setup, Android SDK setup, Gradle setup, and debug APK compilation all passed.
- The durable-outbox instrumentation step is currently running; upload is pending until it completes.
- This is the first run that actually exercises the pinned runner. Await its final result before deciding whether to change emulator setup further.
- Do not describe the runner adjustment as untriggered or instrumentation as passed until the run concludes.


## Emulator TCG fallback correction — 2026-12-31

- Run `52850683418`: APK build passed; emulator startup failed before instrumentation. The emulator log exposed the exact cause: software CPU emulation was disabled unless `ANDROID_I_WANT_MY_TCG=yes` was set.
- Workflow commit `966b6bb6a0ecebfd7f6292c58b90cc3dfbd6d947` now passes that documented environment variable to the emulator-runner action so the hosted runner can use the TCG fallback.
- A new Actions run is required to verify emulator boot and instrumentation. No instrumentation pass is claimed yet.
- M2 remains active. Complete the bounded workspace review, then run the combined M1/M2 regression suite. Do not start M3.


## TCG fallback emulator validation — 2026-12-31

- Workflow run `52853109863` was triggered by the `ANDROID_I_WANT_MY_TCG=yes` workflow correction in commit `966b6bb`.
- JDK, Android SDK, Gradle setup, and APK compilation passed.
- Durable-outbox instrumentation is currently running; APK artifact upload is pending. No instrumentation pass is claimed yet.


## Instrumentation dependency fix and rerun — 2026-12-31

- Run `52853109863` successfully booted the TCG emulator and compiled the APK, then stopped before instrumentation execution because Gradle could not resolve the incorrect coordinate `androidx.test:ext:junit:1.2.1`.
- Corrected it to `androidx.test.ext:junit:1.2.1` in `android-webview-bridge/app/build.gradle.kts`; fix commit `b626f1265b5154e6b0028d465c181ee0a6d8ed6f`.
- Reruns: Android WebView Bridge `52856319007`, Android Probe APK `52856319029`, Playback Engine Tests `52856319033`. Node 13.14 and Node 22 test jobs passed; APK build and emulator instrumentation were still pending at this checkpoint.
- The failure was dependency resolution, not emulator boot or an application test assertion. M2 remains open; combined M1/M2 regression remains scheduled after implementation. No M3, merge, or production deploy.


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

- M2 feature implementation is complete: the five-view Inspect workspace, live evidence refresh, Network summaries, and captured HLS playlist/body inspection are in place. No more M2 feature expansion is planned.
- User-confirmed physical-device lifecycle passed end to end: disconnected capture → force-stop/relaunch persistence → STX reconnect → successful Lab receipt → pending queue cleared.
- Remaining regression work is consolidated into the final verification gate after planned roadmap implementation: automated emulator durable-outbox instrumentation (last known failure was emulator boot timeout before test execution), compact/full-HLS export, browser navigation/Inspect/no-autoplay, and defect fixes arising from those checks.
- This closes M2 implementation scope, not release verification. PR #36 and PR #37 remain draft/unmerged; no production deployment or merge.
- PR #36 head at this checkpoint: c6c6dc645000761f8b5cfe9d2c7e01eff7a7009e. Playback Engine Tests passed on this head in run 52872738638.
- Next roadmap step: M3 discovery/planning. Choose one capability justified by repeated investigation workflow, validate the riskiest assumption with a small bounded test, then implement only that bounded slice.


## M3 kickoff — 2026-12-31

**Current milestone: M3 discovery / feasibility gate.** This update supersedes earlier status statements that said M2 implementation or the combined M1/M2 regression suite must finish before M3 can begin.

- M1 and M2 feature implementation are complete for the agreed scope.
- User-confirmed physical-device outbox lifecycle passed end to end: disconnected capture, force-stop/relaunch persistence, STX reconnect, successful Lab receipt, and queue clearance.
- Remaining checks are deferred to the final verification gate: automated emulator durable-outbox instrumentation (last known attempt stopped at emulator boot before test execution), compact/full-HLS export regression, browser navigation/Inspect/no-autoplay regression, concrete defect fixes, branch-lineage review, and release decision.
- No release approval, merge, or production deployment is implied. PR #36 and PR #37 remain draft and unmerged.

### M3 candidate and first test

- Candidate selected for discovery: **multiple live browser tabs**, to preserve separate page/provider contexts during repeated navigate → inspect → reproduce → diagnose work.
- Current implementation has one WebView in MainActivity; no tab manager exists.
- First gate is a minimal two-WebView feasibility test, not tab UI implementation.
- Required evidence: A → B → A switching preserves DOM/URL/scroll state; bridge events remain attributed to the correct tab/session; hidden-tab lifecycle does not cause unintended media/timer activity, reload, or autoplay.
- Decision after the test: GO, CHANGE, or PARK. No further browser capability is committed until this gate is reviewed.
- M3 branch: `feat/android-probe-browser-m3-tabs`, created from PR #36 head `0cff8757eacab506d2cf0c41c1f1d877b52b0920`.
- M1/M2 regression checklist remains deferred to final verification; it does not block M3 discovery.

Next action: implement only the focused two-WebView feasibility harness and run its smallest practical validation.


## M3 feasibility CI failure — diagnostics follow-up — 2026-12-31

- Run `52873956964` confirmed that the debug APK compilation **passed**.
- Emulator boot also completed. The failure occurred in `connectedDebugAndroidTest`, not in APK compilation or emulator startup.
- The first reported failed test was the existing `ProbeEventStoreTest.pendingBatchSurvivesStoreRecreationAndOnlyAcknowledgedBatchIsRemoved`; the instrumentation runner then reported that the instrumentation process crashed.
- The new `ProbeTabFeasibilityTest` did not produce a trustworthy result in this run. Do not interpret this as a pass or a failure of the two-WebView hypothesis.
- The failing run did not preserve the test report or logcat as artifacts, so the exact assertion/crash cause is not yet established. No blind code fix is authorized.
- CI workflow correction committed as `d0934826820c5fd37c67ced4a6e2b718d55aa0e8`: always upload the debug APK, and preserve Android test reports/results plus logcat on failure.
- Next bounded action: rerun the diagnostic-enabled workflow, inspect the exact report/logcat, then isolate and repair only the proven failure. Do not repeatedly rerun unchanged CI or expand tab implementation before the feasibility result is reliable.
- PR #38 remains draft/unmerged. Current M3 state: feasibility test blocked pending diagnosis; no GO / CHANGE / PARK decision yet.


## M3 diagnostic evidence and harness adjustment — 2026-12-31

- Diagnostic artifacts from Android WebView Bridge run `52929511560` were recovered after the six-hour job cancellation. The test report is complete even though the outer job was cancelled during the separate logcat-capture step.
- The existing durable-outbox instrumentation test **passed** in 7.018 seconds. The earlier interpretation that it was the failing test was incorrect; the first test-result summary had been misleading because the instrumentation process later reported a different test failure.
- The new `ProbeTabFeasibilityTest.switchingTwoWebViewsPreservesPageStateAndCaptureAttribution` **failed** at `Tab A did not finish loading` after 91.983 seconds.
- Logcat shows WebView initialization alongside heavy Android process contention and crash-dump activity. The test launched `MainActivity` (which already owns one WebView) and created two additional WebViews, yielding three WebViews in the constrained software-rendered emulator. This makes the harness itself an avoidable source of load; it does not establish that two live tabs are infeasible.
- Harness adjustment committed as `f4ee0672464d595ef220cc98366c79f45ed575c8`: reuse MainActivity's existing browser WebView as Tab A, create only one additional WebView for Tab B, and load the two pages sequentially. The test now polls each page's JavaScript readiness instead of relying on the prior two-page parallel load latch.
- Diagnostic capture was bounded in commit `0d094e5d97d4d2645f751cb7fcad58c785cb0518`: device discovery is limited to 15 seconds and logcat capture to 30 seconds, preventing another six-hour wait if the emulator is unavailable. Diagnostics and APK artifacts are uploaded with `if: always()`.
- Playback Engine Tests passed on `f4ee067` in run `52982661302`. Android WebView Bridge runs for the updated harness are in progress: `52982661214` (push) and `52982667592` (PR). Earlier runs on the diagnostic-only commit `0d094e5` are still in progress and use the old harness; do not use them to assess the updated test.
- M3 remains at the feasibility gate. No tab UI, GO/CHANGE/PARK decision, merge, or deployment is authorized. Next: inspect the updated harness run's test report and confirm outbox pass + two-WebView state/attribution results. Hidden media lifecycle still needs a bounded check if the basic test passes.


## CI duration bound — 2026-12-31

- Workflow commit `7c45c6ecd1ff0e5f8edee79b98764a06759b435c` adds a 25-minute job timeout and a 12-minute timeout around `connectedDebugAndroidTest`.
- A stalled instrumentation run will now terminate, proceed through bounded diagnostics, and upload available reports/APK instead of consuming GitHub's six-hour hosted-job limit.
- The updated two-WebView harness run from `f4ee067` is still the current test evidence; the new timeout configuration requires its own CI execution. No tab feasibility decision is made until its test results are inspected.


## M3 CI resource-pressure diagnosis and isolated harness — 2026-12-31

- Updated-harness run `52982943017` built the debug APK successfully and completed the outbox test successfully: `ProbeEventStoreTest.pendingBatchSurvivesStoreRecreationAndOnlyAcknowledgedBatchIsRemoved` passed in 8.701 seconds.
- The separate tab test did not produce an assertion result. Its instrumentation process crashed after 87.8 seconds. The per-test logcat shows severe emulator scheduling stalls (hundreds of skipped frames and multi-second frame durations), a Bluetooth stack SIGABRT, and the target app process subsequently exited with signal 9. Device memory was approximately 2.5 GiB. This is consistent with CI emulator resource contention; it is not evidence that two WebViews are inherently infeasible.
- The paired PR run `52982951830` also crashed before completing instrumentation. APK compilation and artifact upload succeeded in both runs.
- The harness has now been isolated from MainActivity: a debug-source-only `ProbeTestHostActivity` and debug manifest host the two test WebViews, avoiding MainActivity's full browser/Inspect UI, SQLite initialization, and sync executor. The test still verifies sequential page readiness, A → B → A detach/reattach, DOM markers, scroll position, URL retention, and per-WebView bridge attribution. It also records whether a detached-page timer advances. Both WebViews are explicitly stopped, detached, and destroyed in cleanup.
- CI emulator configuration now requests 3072 MiB RAM, disables cameras, and disables Bluetooth before instrumentation to reduce unrelated emulator load. No production browser behavior or STX/outbox implementation was changed.
- Harness commits: `f7def09` (debug host), `7fd091f` (debug manifest), `8ca456c` (isolated two-WebView test), `93986a2` (host cleanup), `11faa0e` (emulator resource configuration), and `0059a1f` (stronger URL/marker assertions).
- The new CI run is the next evidence gate. Outbox remains a separately passing test; overall Android instrumentation remains open until the isolated tab test completes. No GO / CHANGE / PARK decision, tab UI implementation, merge, or deployment is authorized yet.
