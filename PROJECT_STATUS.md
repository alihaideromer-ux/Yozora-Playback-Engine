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


## STX pairing relay endpoint hotfix — 2026-12-31

- Dedicated hotfix branch: `fix/stx-probe-relay-endpoint`, based on PR #36 head `0cff8757eacab506d2cf0c41c1f1d877b52b0920`. This keeps the fix separate from M3 tab feasibility and PR #37 receiver work.
- Leading hypothesis: Android's `MainActivity` hardcoded the old `feat-lab-investigation-works.yozora-engine-pr-preview.pages.dev` receiver. The Lab creates pairing records through its own relative `/api/stx-probe/` route, backed by the preview `STX_PROBE_KV`. The APK's receiver host is out of sync with the currently active Lab receiver alias; this is the leading explanation for the reported rejection, pending real-device confirmation. Cloudflare shows a shared preview KV binding, so the hostname difference alone is not yet proof of the runtime failure.
- Cloudflare project inspection confirmed the active successful STX connectivity preview alias is `https://feat-stx-probe-connectivity.yozora-engine-pr-preview.pages.dev`, with the preview `STX_PROBE_KV` binding configured.
- Added `StxRelayConfig.kt` and changed Android to use the active receiver alias. Existing key validation and `GET /status` handshake are unchanged.
- Added an Android instrumentation regression assertion that guards the configured relay endpoint.
- Plan: `docs/STX_PROBE_RELAY_ENDPOINT_HOTFIX_PLAN.md`.
- Current implementation commits: `30ced5d` (plan), `6f3d9d8` (central relay config), `0d80f58` (Android endpoint update), and `a81e7af` (regression assertion).
- Validation: Playback Engine Tests passed on the latest hotfix head in run `53017941144`. The active receiver branch's CI run `53002181712` passed its deployed-relay pairing/status smoke test and independent connectivity-engine preview verification. Android debug APK plus instrumentation-test compilation is running in `53017847549`. Fresh real-device Lab-key → APK authentication remains required before declaring the pairing defect resolved. No merge or deployment has been performed.


## STX pairing hotfix — real-device authentication passed — 2026-12-31

- User confirmed that Android Probe now connects successfully using a freshly generated STX Lab pairing key.
- This is a passed real-device check of pairing-key acceptance and the Android-to-active-relay status handshake.
- This confirms the hotfix's first real-device acceptance criterion. It does not, by itself, establish a new event-delivery result; retain the previously verified durable-outbox delivery evidence as a separate test.
- Root-cause attribution remains qualified: endpoint alignment is now validated by successful connection, while the earlier hostname mismatch was a leading diagnosis rather than isolated proof of the original rejection mechanism.
- PR #39 remains draft and unmerged. No deployment or merge was performed.

## Android Probe CPU load reduction — 2027-01-01

- Dedicated branch: `fix/android-probe-cpu-load`, based on PR #39 head `34ae2f5167c6ff8aa19cabb54b4ceb63f88d89ab`. This keeps the performance work separate from the STX endpoint hotfix and preserves that hotfix as an upstream dependency.
- Plan: `docs/ANDROID_PROBE_CPU_LOAD_PLAN.md`.
- Source-level cause: the previous `record()` path performed SQLite outbox insertion on the UI thread and rebuilt the Network log plus Provider/HLS/Playback summaries for every event, even when Inspect was hidden. WebView resource capture remains lossless and unchanged.
- Implemented: a single-thread capture executor serializes event creation and durable outbox writes away from WebView/UI callback threads. STX sync is scheduled from the main thread only after the persistence attempt completes; events with a local persistence failure are not scheduled for upload.
- Implemented: Inspect refresh is gated by panel visibility and coalesced at a 750 ms cadence. Opening Inspect still refreshes current evidence.
- Implemented: Activity pause/resume now pauses/resumes the existing WebView and its page timers without reloading the current page.
- Added instrumentation coverage for a 100-event serial writer burst, asserting no event loss and stable chronological ordering; the existing durable-outbox recreation/acknowledgement test remains unchanged.
- Added the CPU performance branch to the Android Probe APK workflow so a debug APK and instrumentation APK are produced for this branch.
- Commits: `0b514f6` plan; `680218d` asynchronous ordered capture + Inspect coalescing + lifecycle; `0d5ab48` burst persistence test; `c8769a7` APK workflow branch trigger.
- Validation: pending GitHub Actions build and instrumentation results. No device CPU/temperature measurement has been made; do not claim measured thermal improvement until the same workload is checked on the physical device.
- PR #39 remains draft/unmerged. This performance branch is intended to stack on PR #39 and must remain draft/unmerged. No merge or deployment.

### CPU-load fix validation update — 2027-01-01

- Added teardown guards in `MainActivity.kt` so queued capture callbacks do not update destroyed views or schedule STX work after Activity teardown. Commit: `c903b01cfe7d183571601460a669a11c83544da7`.
- Android Probe APK workflow run `53025831274` on the same performance implementation before the teardown-only guard passed: debug APK and instrumentation APK compiled and artifact upload succeeded. Artifact ID `18355216911`.
- Latest source commit `c903b01` has fresh Android Probe APK run `53026102058` and PR Android WebView Bridge run `53026109467`; both are in progress at this checkpoint. PR Android run `53025903328` also compiled the APK and is executing emulator instrumentation against the preceding source revision.
- Playback Engine Tests passed on the performance branch (`53025851087` push and `53025903482` PR); the latest source revision's Node 13.14 and Node 22 jobs passed (`53026101985` push). PR rerun `53026109519` is finishing.
- Do not hand off the newest APK as final until the latest source build and instrumentation results are inspected. Device thermal improvement remains unmeasured.

### Android Probe button contrast correction — 2027-01-01

- Updated the shared `makeButton` helper to use explicit white text and a consistent dark background tint instead of inheriting theme-dependent button text colors.
- Removed individual light-green text overrides from INSPECT, GO, and CLOSE. Selected Inspect tabs and selected HLS playlist rows now retain white text and use a distinct darker teal background to communicate selection without sacrificing contrast.
- This is included in the existing draft CPU-load PR #40; no separate PR or deployment. Commit: `f894c28`.
- Android APK build/visual verification for this latest contrast change remains pending. Do not claim physical-device visual confirmation until installed and checked.

### Button-contrast APK build — 2027-01-01

- Android Probe debug APK and instrumentation APK both compiled successfully on the button-style source commit `f894c289a28537da25c9ac8976e940c8fb76e94c` (the only later branch commit was documentation).
- Successful workflow: `53032359619` — https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53032359619
- Artifact: `yozora-response-probe-debug-apk`, ID `18356428744`, not expired. It contains `app-debug.apk` and the instrumentation APK.
- Build success is confirmed; visual contrast on the physical phone still needs the user-side check. PR #40 remains draft/unmerged.
