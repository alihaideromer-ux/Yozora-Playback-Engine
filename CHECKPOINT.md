# Investigation Lab Recovery Checkpoint

Updated: 2026-12-31

## Current state

- **Project:** LAB-001 — Yozora Investigation Lab
- **Lifecycle:** Active
- **Purpose achievement:** Not yet achieved
- **M0:** Continuity foundation — complete
- **M1:** First usable capture workflow — complete
- **M2:** HLS Lab workspace integration — complete
- **Active milestone:** M3 synthetic validation complete; real Anixio playlist validation pending
- **Branch:** `feat/lab-investigation-workspace-v1`
- **Latest UI code commit:** `43e1c42bbb235dd785b9a534df6993dc46340645`
- **Latest milestone evidence:** On 2026-12-29, user verified synthetic analysis reload persistence, unchanged raw-part SHA-256, full workspace export/import in a fresh Incognito profile (19 records accepted), expected variant display, and invalid-text rejection with `playlist-parse-failed` while raw evidence remained unchanged.
- **Base:** `lab-provider-platform-v1` at `9b09bc2a65f5942a4a604a99d80ac53f3f2c5806`

## Completed

- M0 continuity foundation and recovery documents.
- IndexedDB feasibility: 4 × 512 KiB synthetic parts (2 MiB) survived reload; lengths and SHA-256 matched in Chrome 109.
- Investigation Lab page created with project, investigation, capture, multipart raw evidence, digest, export/import.
- Browser checks: reload recovery, duplicate rejection without overwrite, missing-part detection, capture JSON download.
- Workspace JSON downloaded and imported in Incognito; importer accepted 10 records.
- Imported capture `capture-my7rkayo-af42e8c` recovered as 2/2 parts, 13,685 raw bytes, no missing parts, and `INTEGRITY: COMPLETE`.
- Part 1 (`README.txt`, 820 bytes) SHA-256: `85472dda4e177029ee2cc4177a443337e6363f836b42b210f6881f0b81f446ab`.
- Part 2 (`styles.css`, 12,865 bytes) SHA-256: `69765c62e985c40cc3e59a170f0d149a75c357ac2fc07292cac8216b625d9144`.
- Investigation Lab entry is available inside the HLS Lab navigation and Engineering tools grid. User confirmed it opens from inside the HLS Lab.

## M3 feasibility checkpoint

- Existing parser: `preview/playlist-inspector.js` (`YozoraPlaylistInspector.parse`).
- Existing tests: `tests/playlist-inspector.test.js` covers master variants, media playlist metadata/segments, audio/subtitle renditions, and invalid input. Test source inspected; suite not executed in this session.
- Implemented: shared parser script loaded by Investigation Lab; IndexedDB version 2 adds `analyses` without replacing existing stores; digest-verified analysis records; synthetic master capture action; compact results list; workspace export/import includes analyses and accepts older exports.
- User verified synthetic analysis reload persistence and full workspace export/import in a fresh Incognito profile. Import accepted 19 records; the 222-byte `SYNTHETIC-master.m3u8` raw part and linked analysis record both restored with SHA-256 `e53a15a9bba151c1251f12b91254d1e773a9c90dd13516a8fa1d942a4526274d`.
- Raw evidence digest remained unchanged after analysis and after import.
- [x] Expected 720p and 480p variant details displayed correctly.
- [x] Invalid non-HLS text saved a failed analysis (`playlist-parse-failed`); raw evidence remained unchanged, SHA-256 `0cdbb205e6229c5d79b91ea9d35fbf17ac5f6ba623073fe58aee96d5c5fef6c0`.
- Real Anixio playlist body is not available. Do not infer Anixio behavior from synthetic output.

## Exact next action

Synthetic M3 validation is complete. The next validation gate is real Anixio evidence: capture/import an actual Anixio master or media playlist body as a raw part, analyze that exact part, and compare the result with the existing Playlist Inspector. Until the raw body is available, keep Anixio parser behavior marked pending and do not infer it from synthetic fixtures.

Do not open/retarget PRs, merge, or deploy without explicit authorization.

## Scope and boundaries

- Investigation Lab is an internal module within HLS Lab, opened from the existing workspace.
- Keep this branch isolated from provider/playback runtime, Cloudflare Worker, Tsukiro, and production.
- Preserve raw evidence; never overwrite an existing part on duplicate input.
- Keep Anixio capture research separate; matched Episode 1 SUB/DUB capture remains its own investigation task.
- Larger-payload quota behavior remains unmeasured; do not represent it as tested.

## Fast workflow rule

Test the riskiest assumption first, use the smallest useful browser check, record the result, and move forward. Do not block the core workflow on UI polish.


## STX probe pairing handshake correction (2026-12-31)

- Root cause confirmed in the Lab connector: creating the pairing record immediately set the UI to `Connected`, before the Android APK had used the key.
- The APK's existing `GET /status` request is the actual authentication handshake; the receiver now records its successful timestamp and exposes it through the Lab inbox response.
- The Lab now distinguishes **pairing key ready / waiting for APK authentication**, **probe authenticated / awaiting first capture**, and **capture received**. It no longer reports a connected device just because the Lab generated a key.
- Added an automated receiver handshake regression test. Playback Engine Tests run `52871208225` passed the Worker test plus the full Node 13.14.0 and Node 22 suites for commit `fd4807e87b3227fb0ea0a3f06cc9c7ba74eb481b`.
- Cloudflare Pages preview deployment `3945b4b3-5113-43f1-bd71-42d5294112b6` completed successfully (queued, initialize, clone, build, deploy all successful) from `cb3ad9b73a6da4b8415b8b5eb0b264e98ec1056d`: https://3945b4b3.yozora-engine-pr-preview.pages.dev
- Automated CI and preview deployment are verified. Interactive browser and real-device APK authentication/capture verification remain pending; no merge is authorized by this checkpoint.


## STX site-to-player-to-provider investigation map (2026-12-31)

- Implemented `preview/stx-site-graph.js` and loaded it before Evidence Intelligence in the Lab.
- The report now separates observed source websites, player/frame hosts, streaming hosts, provider APIs, and supporting services. Hosts can carry multiple evidence-backed roles.
- Direct relationships are recorded only when captured metadata supplies page/frame or initiator/document context. HTTP `Referer` is represented as a page-context request edge, not proof of a player-to-stream dependency. Host co-occurrence and chronological order are not treated as proof of a dependency.
- The earlier Anixio capture shape is supported: `PAGE_START`/`DOCUMENT_REQUEST` identify `anixo.buzz`, `RESOURCE_REQUEST.details.Referer` links JW Player runtime assets on `ssl.p.jwpcdn.com` and media requests on `media2.anix.re` to the page context. The captured sample did not contain a separate iframe/player document, so no player iframe is fabricated.
- Provider profile discovery now includes endpoint-confirmed API, resolver, authentication, configuration, playlist, subtitle, media-segment, and key endpoints even when generic traffic classification is unknown. Generic unknown endpoints, ads, and page assets are not promoted automatically.
- The report shows the site/provider map, role confidence and evidence reasons, observed relationship edges, and provider role labels. Provider detail pages show stored roles and any direct captured relationships. Probe sync status now reports provider-profile, source-site, player, player-runtime, and streaming-host counts.
- Analysis evidence references now include all captured request records, not only requests classified as playback.
- Added `docs/STX_SITE_ROLE_GRAPH.md`, `tests/stx-site-graph.test.js`, and expanded `tests/stx-evidence-intelligence.test.js`; added the new test to `npm test`.
- **Verification status:** targeted `stx-site-graph` and `stx-evidence-intelligence` regression test bodies passed in an isolated JavaScript harness. Syntax checks passed for the graph module, Evidence Intelligence, connector, both edited HTML pages, and both tests. The full GitHub Actions workflow passed on code commit `20c1c759be68178a7443eb3196c8d0946ce862c3` in run `52876685644`: Node 13.14.0 and Node 22 `npm test` both passed, Worker tests passed, and the Node 22 deployed-relay smoke test passed. Real APK capture validation is still required to confirm the exact page/frame/initiator metadata present in a fresh capture.
- **Preview deployment:** Cloudflare Pages deployment `6e5d31e8-69b2-402d-bb60-11ab20d2ef6b` completed all five stages successfully from commit `20c1c759be68178a7443eb3196c8d0946ce862c3`. Preview URL: `https://feat-lab-investigation-works.yozora-engine-pr-preview.pages.dev`. The deployment manifest includes `investigation-lab.html`, `stx-site-graph.js`, `stx-evidence-intelligence.js`, `stx-probe-connector.js`, and `provider-profile.html`. A follow-up documentation-only preview deployment from checkpoint commit `e8ada54a04d25afdec49a5c487b3db8523a5d1c8` also completed all five stages successfully (deployment `05eeb5f2-2e01-4e12-b39a-ce28d44bb2f5`). HTTP/browser UI verification remains unavailable in this session.
- **Deployment boundary:** preview only. No production deployment, Worker change, or merge is authorized by this checkpoint. Keep the branch isolated until CI and a fresh real APK capture are verified.


## Inline provider evidence report (2026-12-31)

- Provider cards in the main STX report no longer navigate to a separate provider-profile page when clicked.
- Each provider card now continues into a full inline vertical report: identity/classification, host aliases, evidence-backed roles and confidence, traffic totals, methods/statuses/authentication/encryption signals, endpoint inventory, captured site relationships, evidence references, linked records, findings, chronologically listed request observations, provider-learning patterns, playlist architecture, mechanisms, strategies, and regression checks.
- Linked workspace records are loaded from the existing local STX repository. Request URL display uses `STXContracts.redactLocation` so signed query values are not exposed in the report.
- Validation so far: the current `preview/index.html` inline script passed JavaScript syntax compilation. Cloudflare Pages preview deployment `476370ce-70b9-4941-b54c-401b534b0445` completed successfully from commit `8a251cbe76ce336db947501c2c665caea3a3ab07`: https://476370ce.yozora-engine-pr-preview.pages.dev. No interactive browser verification has been completed.
- Boundary: keep PR #37 draft and unmerged. Fresh Android APK capture validation remains a separate required gate; this UI adjustment does not change the probe, receiver, playback runtime, or production.

- CI run `52926015983`: Worker tests passed and Node 13.14.0 full `npm test` passed. Node 22 syntax check passed, but the deployed-relay smoke test failed with HTTP 500 against the preview STX relay; the Node 22 full suite was consequently skipped. Re-running the smoke job reproduced the HTTP 500. This is a relay/preview verification failure, not a provider-report UI assertion; keep it visible as an unresolved CI gate rather than marking the workflow green.

- Final UI code preview deployment: Cloudflare Pages deployment `ff043254-a143-41a2-bcac-ef17ad8a0844` completed all five stages successfully from `43e1c42bbb235dd785b9a534df6993dc46340645`: https://ff043254.yozora-engine-pr-preview.pages.dev.
- Latest CI run `52926307009`: Worker tests passed; Node 13.14.0 full `npm test` passed; Node 22 JavaScript syntax check passed, then its deployed-relay smoke test failed with HTTP 500, so Node 22 full `npm test` was skipped. This remains an unresolved preview relay gate. No browser-rendered UI check or fresh APK capture has been performed.


## Provider profile scroll correction (2026-12-31)

- Correction to the previous inline-report change: provider cards on the STX Lab homepage remain clickable navigation entry points. They open `provider-profile.html`; the homepage must not render the full collected provider data beneath each card.
- The provider profile page is the full evidence destination and now uses a single-column vertical layout. It includes the existing provider identity/classification, host reconciliation, linked sources/playlists, endpoint inventory, cross-capture learning, playlist architecture, evidence/findings, mechanisms/strategies, regression checks, and timeline sections.
- Added a full chronological captured-request inventory and a collected source/resource/playlist record section inside the provider profile page. Displayed request/resource URLs are redacted through STXContracts where available.
- Validation: inline scripts in both `preview/index.html` and `preview/provider-profile.html` pass JavaScript syntax compilation. Interactive browser rendering and real APK capture validation are not yet verified.
- The prior section titled “Inline provider evidence report” describes a superseded implementation direction; this correction is authoritative. Keep PR #37 draft and unmerged.

## STX pairing POST response diagnostics (2026-12-31)

- Confirmed on the exact active Pages deployment that `GET /api/stx-probe/pair` reaches the STX receiver and returns the expected JSON error `Probe is not paired`. This verifies the exact-host route for GET; it does not verify the pairing POST.
- Updated `preview/stx-probe-connector.js` to read the response body once, parse JSON explicitly, and report non-JSON responses with HTTP status, content type, method, and endpoint. It no longer exposes the raw HTML body in the UI.
- Added `tests/stx-probe-connector-response.test.js` for JSON success, HTML/non-JSON failure diagnostics, and JSON API errors; added it to `npm test`.
- Commits: connector diagnostics `4bf68e479ace35e29926067380b17ed2e02991b0`; regression test `8308de8db9a731b419f7edbb91118f461c3bb4a5`; test registration `fa7b6acf7566185522be3cb5c607864c4353338a`.
- **Verification:** Cloudflare Pages preview deployment `3ab59ec1-8fe4-4856-8fb0-e39b9531ba95` completed all five stages successfully from commit `f49691ec8ae7dbd9f77bdd940c96ba07d0a04f0d`: https://3ab59ec1.yozora-engine-pr-preview.pages.dev. The deployment manifest includes the updated `stx-probe-connector.js`. GitHub Actions test execution and interactive browser/button verification remain pending. After opening this preview, retry Connect to Probe and report the new diagnostic if POST still fails.
- Boundary: preview branch only. No merge, production deployment, receiver behavior change, or APK change.


## STX pairing HTTP 500 isolation (2026-12-31)

- User retried **Connect Android Probe** on the latest diagnostics preview and reported HTTP 500 with `text/html; charset=UTF-8` for `POST /api/stx-probe/pair`. This confirms the failure occurs server-side after the request reaches the Pages Function; the earlier GET-only route check did not cover the KV write path.
- Receiver code now catches failures separately around pairing-key hashing and the `STX_PROBE_KV.put` operation and returns JSON with a safe `stage` identifier (`key-hash` or `kv-put`) rather than allowing an HTML runtime error page.
- Added a regression assertion that simulates a rejected KV write and verifies a JSON 500 response with stage `kv-put`.
- Commits: receiver diagnostic isolation `3f4b632829691d98a624edd6344a11993f38232b`; regression test `861f19482eabac1f8e4bde4dc2eb359faa64243c`.
- **Verification pending:** no GitHub Actions run was found for the test commit at checkpoint time; no new Pages preview deployment or interactive retest has been completed. The actual underlying failing stage remains unconfirmed until the updated preview returns the JSON stage.
- Boundary: preview branch only. No merge, production deployment, APK change, or unrelated receiver modification.

- **Preview deployment:** Cloudflare Pages deployment `1ac9b053-8d57-42cd-b1c2-f8a4f5ef4280` completed all five stages successfully from checkpoint commit `f21c826516cf17741005313a289a816cbfd58127`: https://1ac9b053.yozora-engine-pr-preview.pages.dev. Deployment configuration confirms the `STX_PROBE_KV` binding is present. This confirms configuration presence, not successful KV writes.


## STX Probe KV write quota diagnosis (2026-12-31)

- User retested **Connect Android Probe** and received: `Pairing record could not be saved to STX_PROBE_KV`, confirming the receiver's isolated failure stage is `kv-put`.
- Read-only Cloudflare Pages project inspection confirms the **preview** deployment configuration binds `STX_PROBE_KV` to namespace `a96bc605ec4349adb477852d21ec67d0` (namespace title: `yozora-stx-probe-preview`). This rules out a missing preview binding in the current project configuration.
- A direct diagnostic KV write against that exact namespace was rejected by Cloudflare with HTTP 429, error code `10048`: **“your account has reached the free usage limit for this operation for today”**. The write did not occur. This independently confirms the account's KV write allowance is exhausted; it explains the Pages Function's failed `put`.
- Cloudflare's current official Workers KV documentation lists 1,000 writes/day on the Free plan and states daily limits reset at 00:00 UTC. Pages Functions are billed as Workers. Sources: https://developers.cloudflare.com/kv/platform/pricing/ and https://developers.cloudflare.com/workers/platform/pricing/.
- No application-code change is indicated for this incident. Do not keep retrying pairing today; each attempt will continue to fail while the daily write quota is exhausted. Re-test after the next UTC reset, or consider enabling the Workers Paid plan if uninterrupted KV writes are needed.
- Verification still pending: successful pairing write after quota reset, APK authentication handshake, and fresh real-device capture. Preview only; no merge or production deployment authorized.


## STX Probe receiver optimization initiative (2026-12-31)

- **Dedicated branch:** `feat/stx-probe-receiver-optimization`, based on the latest STX Lab checkpoint. PR #37 remains draft and unchanged.
- **Agreed execution order:** optimize receiving end → improve delivery method → test the complete pipeline → decide from evidence whether Android sender refinements are needed. Do not modify the Android Probe app before the final decision gate.
- **M1 baseline:** source inspection confirms the 2.5-second Lab poller produces 34,560 inbox polls/day per continuously open tab. Each poll performs one KV authentication read, one KV list, and one KV get per pending batch. New batches are stored twice; ACK reads and rewrites each receipt and deletes the inbox key. This is a source-derived baseline, not measured production telemetry.
- **Preview D1 database:** created `yozora-stx-probe-preview`, ID `26f65e40-9055-42b2-b9d4-dbdfe206ae23`, primary region APAC.
- **Pages binding:** preview environment has `STX_PROBE_DB` bound to that database. Existing `STX_PROBE_KV` binding remains configured but the updated receiver no longer calls it. Production configuration was not given the D1 binding; production deployments remain disabled.
- **Schema:** `migrations/0001_stx_probe.sql` created and applied successfully to the preview D1 database. It defines pairing and batch tables plus lookup/expiry indexes.
- **Receiver implementation:** `functions/api/stx-probe/[[path]].js` now uses D1 for pairing, authentication, event ingestion, inbox retrieval, and ACK. It stores one payload copy per batch, uses a workspace-scoped composite key and atomic insert-on-conflict for idempotency, rejects reused IDs with different content, and clears payload JSON on ACK while retaining the fingerprint marker. Pairing expires after one hour and is renewed by the APK status handshake; unacknowledged batches expire after 30 days.
- **Regression coverage:** `tests/stx-probe-d1-receiver.test.js` covers pairing, status authentication, ingestion, duplicate and conflicting batch IDs, inbox retrieval, redaction, ACK, retry after ACK, missing binding behavior, and asserts that the legacy KV binding is never called. Added to `npm test`.
- **Still pending:** automated CI, preview deployment/runtime smoke, and actual end-to-end capture. Delivery polling remains unchanged at 2.5 seconds. No Android app changes, merge, or production deployment.



## STX Probe receiver optimization — M2 completion (2026-12-31)

- M2 receiver optimization is complete on branch `feat/stx-probe-receiver-optimization`.
- GitHub Actions run `52947896948` passed all jobs: Node 13.14.0 full test suite, Node 22 full test suite and deployed relay smoke test, plus the Worker test suite.
- Cloudflare Pages preview deployment `07712c01-01b2-4727-ba0d-f715b0d33609` completed queued, initialize, clone, build, and deploy successfully. Preview alias: `https://feat-stx-probe-receiver-opti.yozora-engine-pr-preview.pages.dev`.
- The deployed relay smoke test verified pairing, APK status authentication, event batch acceptance, duplicate delivery, re-pairing under a new key, inbox retrieval, event redaction, ACK, post-ACK deduplication, conflicting batch-ID rejection, and retry under the previous pairing key.
- D1 inspection after smoke tests: 2 batch markers, 0 pending batches, 2 acknowledged records with payload JSON cleared, and 4 pairing records from the CI attempts. This is isolated preview test data.
- The empty inbox query plan uses `idx_stx_probe_batches_pending`. A direct empty-inbox query returned 0 rows read; point lookup against a missing pairing hash also returned 0 rows read.
- The D1 receiver no longer calls the legacy KV binding. The old `STX_PROBE_KV` binding remains configured in preview but is unused by this receiver version.
- Delivery remains unchanged: the Lab still polls every 2.5 seconds. No Android Probe source or behavior was changed.
- **Next milestone:** M3 — improve delivery method. Keep the existing sender protocol compatible and avoid Android changes. M4 remains the complete pipeline verification gate, including a fresh real-device capture. M5 is the evidence-based decision on any sender refinements.
- No merge or production deployment was performed. PR #37 remains draft and unchanged.



## STX Probe delivery optimization — M3 implementation checkpoint (2026-12-31)

- M3 implementation committed on `feat/stx-probe-receiver-optimization`; CI and deployed preview verification are pending.
- Removed the fixed 2.5-second `setInterval` poller. The Lab now schedules one poll at a time using adaptive backoff: 1 second after a non-empty inbox, then 2.5, 5, 10, and 15 seconds as the inbox remains empty.
- The poller pauses completely while `document.hidden` is true and resumes with an immediate poll when the tab becomes visible. It also performs an immediate check after the browser emits `online`.
- The existing HTTP `/inbox` and `/ack` endpoints and Android sender protocol remain unchanged. Pending batches remain stored in D1 while the Lab is hidden/offline and are retrieved on resume.
- Expected steady-idle request rate per active foreground tab: 5,760/day at the 15-second cap versus 34,560/day at the previous 2.5-second interval, an 83.3% reduction. Foreground batch discovery latency is bounded by the 15-second idle cap plus request/import time.
- Added `tests/stx-probe-adaptive-delivery.test.js` to `npm test` to verify backoff intervals, cap, quick batch-drain interval, visibility/network resume hooks, and preservation of inbox/ACK API contracts.
- No Android source changes, production configuration, merge, or production deployment.



## STX Probe delivery optimization — M3 completion (2026-12-31)

- M3 is complete on `feat/stx-probe-receiver-optimization`.
- Delivery no longer uses a constant 2.5-second interval. The Lab uses adaptive one-shot polling (1 second after a non-empty response; then 2.5, 5, 10, and 15 seconds while idle).
- Polling pauses while the Lab tab is hidden and resumes immediately when visible. Browser network recovery also triggers an immediate poll.
- D1 keeps unacknowledged batches available while the Lab is hidden or offline; the existing inbox retrieval and ACK contracts are unchanged.
- Expected steady-idle foreground request rate is approximately 5,760/day per tab versus 34,560/day previously (83.3% fewer). Foreground detection latency is capped at 15 seconds plus request/import time.
- GitHub Actions run `52948348256` passed Node 13.14.0, Node 22 (including the new adaptive-delivery test), and Worker test jobs.
- Cloudflare Pages preview deployment `cfbb0e67-766b-4afb-8b2c-698e1c03e0ac` for commit `020ddff94018d95de2984141aaf922913e5aff01` completed all five stages successfully. Preview alias remains `https://feat-stx-probe-receiver-opti.yozora-engine-pr-preview.pages.dev`.
- No rendered-browser verification or fresh physical Android capture has been performed. These are part of M4; no claim of device-level delivery is made.
- No Android source changes, merge, or production deployment.
- **Next milestone:** M4 — verify the complete pipeline with idle/active batches, duplicates and ACK retry, Lab hidden/reopen, offline/reconnect, pairing expiry, redaction/evidence integrity, and D1 usage accounting. Only after M4 may M5 decide whether sender changes are warranted.

