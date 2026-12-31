# STX Update Roadmap

Updated: 2026-12-31
Branch: `feat/provider-knowledge-promotion-v1`
Roadmap owner: this file is the source of truth for this update.

## Purpose and finish line

Complete the current STX / Yozora HLS Lab integration update without scope drift. Work is limited to the five milestones below. Each milestone must be implemented, tested, and recorded here before moving on. New ideas go to a separate future-update backlog; they do not extend this update.

**Definition of done:** all five milestones are marked complete with commit and validation evidence, the relevant browser workflows are verified, the applicable test suites pass (or any explicitly accepted external blocker is documented), and the final deployment is verified against the recorded commit. At that point this update is closed.

## Existing foundation

The repository already contains provider discovery and architecture mapping, provider learning, candidate specifications, regression plans and sessions, evidence collection, reliability, diagnostics, recovery, knowledge aggregation and refresh coordination, provider comparison and request recommendations, observed source-resolution/playback outcomes, and historical performance timelines with provider/playlist filters.

Latest confirmed feature-branch baseline before Actions stabilization: `51033e1f519d0666fc51837e81001e306937d41b`.

## Milestones

### 1. Performance change intelligence
**Status:** implementation deployed; automated validation pending

- Compare consecutive evidence-backed observation windows for the same exact provider and playlist.
- Detect improvement, deterioration, stability, new observations, or insufficient evidence.
- Show denominators, sample sizes, thresholds, timestamps, and evidence references.
- Exclude synthetic records and never infer causality from temporal correlation.
- Test exact-scope isolation, missing denominators, small samples, thresholds, and synthetic exclusion.

**Complete when:** comparison results are deterministic, tested, and visible in the provider profile with their evidence and limitations.

### 2. Persistent workspace and provider identity
**Status:** implementation complete; browser verification pending

- Verify create, save, reload, reopen, and export/import workflows in a real browser.
- Establish canonical relationships among project, investigation, capture, provider, playlist, and source records.
- Keep exact provider and playlist identities; do not merge based on similar hosts or titles.
- Record any migration or compatibility requirement before changing persisted schemas.

**Complete when:** the browser workflow survives reload and the records reopen with their original identities and links intact.

### 3. Evidence bridge and candidate-adapter lifecycle
**Status:** implementation complete; exact-scope runtime observation integrated; validation pending

- Connect HLS Lab and STX through stable evidence references while preserving raw evidence and provenance.
- Avoid unnecessary duplication of raw capture bytes.
- Complete candidate review, explicit approval, lifecycle activation, exact-provider + exact-playlist runtime observation, and a documented rollback/retirement path.
- Candidate knowledge must never execute generated code or automatically replace a playback resolver. Runtime observation starts only after explicit approval and stops on rollback/retirement or candidate fingerprint drift.

**Complete when:** a real investigation can trace source evidence through validation to an explicitly approved lifecycle and observe matching playback/delivery/health events for that exact provider + playlist. Executable adapter implementation remains a separate engineering task because the candidate is an evidence-derived specification, not executable resolver code.

### 4. Unified investigation experience
**Status:** implementation complete; browser verification pending

- Make provider identity, playlist context, captures, evidence, diagnostics, performance, comparisons, regression sessions, and candidate status navigable as one coherent workflow.
- Provide a concise evidence-backed investigation summary/report.
- Preserve existing HLS Lab navigation and keep STX integrated inside HLS Lab rather than creating a separate top-level application.

**Complete when:** a user can open a provider/playlist investigation and navigate its evidence, findings, validation, and history without manually stitching together separate pages.

### 5. Stabilization and release closure
**Status:** in progress; Actions architecture corrected; validation pending

- Run the authoritative playback/STX unit and regression suite and resolve all reproducible failures.
- Verify browser workflows and cross-tab refresh coordination where applicable.
- Check for syntax errors, stale preview assets, and persistence regressions.
- Verify the final Cloudflare deployment URL and its source commit; report CI/test results accurately.
- Update this file with final commits, test evidence, deployment URL, unresolved external blockers, and closure date.

**Complete when:** the final deployed commit is verified, required tests and browser checks have documented outcomes, and all other milestones are complete. Mark this update **CLOSED**.

## Working rules

1. Work on this branch unless a deliberate branch change is documented.
2. At the start of each milestone, inspect the current branch head and the relevant code; validate the riskiest assumption early.
3. Implement only the current milestone. Do not add unrelated features.
4. Test before expanding scope. Never claim a test, browser check, or deployment succeeded without its actual result.
5. After each milestone, update its status, commit SHA, test results, and preview/deployment evidence in this file.
6. Stop at each milestone boundary and report what is complete, what remains, and any blocker. Continue only when the user asks.
7. New feature ideas are recorded separately for a future update. They do not change this roadmap or its five-step finish line.
8. GitHub Actions must have bounded concurrency, one authoritative test workflow, and no duplicate workflow execution of the same suite. Documentation-only changes should not consume full validation runs.

## Progress log

| Milestone | Status | Commit / validation evidence |
|---|---|---|
| 1. Performance change intelligence | Implementation deployed; validation pending | Deployed at `https://6ec03be2.yozora-engine-pr-preview.pages.dev/provider-profile.html`; CI validation pending. |
| 2. Persistent workspace and provider identity | Implementation complete; browser verification pending | Canonical merge + IndexedDB v2 persistence smoke page; commit `f3f65e716a5bf06952171f9c3c9a886896d2d14a`. Reload/export-import still needs real-browser confirmation. |
| 3. Evidence bridge and candidate-adapter lifecycle | Implementation complete; validation pending | SHA-256-verified evidence bridge preserves raw parts by reference. Lifecycle transitions are audited; explicit activation starts exact provider + playlist runtime observation for playback-start, delivery-finished, and provider-health events. Rollback/retirement pause observation. Candidate code remains non-executable; runtime observation does not install or replace a resolver. Commits `99d6b5fd9b63d317d6b318304670863736c653f6`, `5d2f53b1ceef3f4d1ee849c5bdc3a2d8a8939f81`, `04d587a904fc37544969b496bee5fe77755ff004`, and `9bedf3c078a701a04a279db40bc141e7199f8381`. |
| 4. Unified investigation experience | Implementation complete; browser verification pending | Provider profile presents an at-a-glance workspace/provider/playlist evidence summary alongside existing investigation panels. Commit `89556c559b2c6cd1764720f66923b48a438a6be7`. |
| 5. Stabilization and release closure | Actions architecture corrected; validation pending | See Actions incident record below. Final tests and browser verification remain outstanding. |

## Actions incident and correction

- 2026-12-31: Investigated repeated/queued GitHub Actions runs after the user had to cancel many runs manually. The repository had two push/PR workflows executing overlapping test suites: `.github/workflows/tests.yml` ran the complete `npm test` suite and a separate STX subset; `.github/workflows/stx-regression-tests.yml` independently ran `npm test` again. The primary workflow also had no concurrency cancellation policy and ran on documentation-only changes.
- Corrected the workflow architecture: `tests.yml` is now the single authoritative playback/STX validation workflow; the duplicate `stx-regression-tests.yml` workflow is removed; branch/PR runs use a concurrency group with `cancel-in-progress: true`; documentation-only changes are excluded; the redundant standalone STX subset command is removed because the authoritative `npm test` already includes those tests. Node 13.14 and Node 22 compatibility coverage remains, as does the separate proxy-worker test.
- Inspected failed run logs `52729596960` and `52729596999`. This was not only queue congestion: the lifecycle test failed at `tests/stx-adapter-lifecycle.test.js` because it expected four audit events while the implemented lifecycle correctly emits five, including the runtime-observation audit event. Updated the assertion to expect five and explicitly assert exactly one `provider.adapter-runtime-observed` audit event. This is a test expectation correction, not a runtime behavior change.
- These changes are configuration/test updates only. No application runtime code was changed in this Actions stabilization step.
- Validation of the revised workflow and corrected test is pending the next single authoritative Actions run. Do not mark the update closed until it passes and browser validation is recorded.
- The first consolidated validation run (`52852486529`) confirmed the lifecycle test correction and passed the STX Probe syntax check + deployed relay smoke test, but found another pre-existing page syntax defect: a literal `\\n` sequence had been inserted between two JavaScript statements in `preview/provider-profile.html`. Corrected it to a real source newline. The Node 22 suite reached and passed the lifecycle test before failing at `stx-context-page-syntax.test.js`; Node 13.14 and proxy-worker jobs were still running when this correction was prepared. The next concurrency-managed run will validate the fix.

## Change log

- 2026-12-31: Removed duplicate STX regression workflow, added bounded Actions concurrency and documentation-only path exclusions, removed redundant STX subset invocation, corrected the lifecycle audit-event count assertion, and recorded the incident. Commit `e99e40908c2d5611fc1234f79436b8aae5784292`.
- 2026-12-31: Fixed the literal backslash-n syntax defect in `preview/provider-profile.html` found by the consolidated Node 22 validation run. The next single Actions run must verify this correction.
- 2026-12-30: Added exact-scope post-activation lifecycle monitoring in the HLS Lab runtime bridge. Only playback-start, delivery-finished, and provider-health events matching the active lifecycle provider + playlist are counted; candidate fingerprint drift disables observation. Rollback and retirement pause monitoring. Tests and browser validation deferred to final validation.
- 2026-12-30: Runtime bridge integration committed as `5d2f53b1ceef3f4d1ee849c5bdc3a2d8a8939f81` and deployed successfully at `https://efd9c39f.yozora-engine-pr-preview.pages.dev`.
- 2026-12-30: Added a regression assertion for exact playlist-linked provider resolution in the runtime bridge (`83acab8e27da034b6dfb03aa159341722b24bb9f`). Tests deferred to final validation.
- 2026-12-30: Initial bounded five-milestone roadmap committed for this update. Baseline `6640cb2c20e4593e6b99957b7db090fb0cd7f454`.


## Recovery execution strategy

Purpose: finish the already-implemented STX update in a controlled sequence, resolve the incomplete validation state, and close the update with verifiable evidence. This strategy does not expand the five-milestone scope or authorize new features.

### Execution sequence

1. **Freeze scope and establish the baseline**
   - Keep work on `feat/provider-knowledge-promotion-v1`.
   - Treat this roadmap and the current branch head as authoritative.
   - Do not add new product capabilities while closing this update.
   - Group related fixes into a small number of commits; avoid pushing every exploratory edit.

2. **Stabilize the validation pipeline**
   - Use one authoritative playback/STX workflow, with the proxy-worker suite as its separate job.
   - Retain the Node 13.14.0 compatibility run and the Node 22 validation run.
   - Prevent overlapping runs on the same branch/ref and skip documentation-only changes.
   - Run the current validation once after the workflow/test corrections. Do not start another full run unless code or workflow changes require it.
   - If a run is superseded by a newer commit, allow concurrency policy to cancel it; do not manually cancel runs merely because they are taking time.

3. **Resolve failures by evidence, not by broad rewrites**
   - For each failed job, capture the failing test name, assertion/error, runtime version, and relevant log.
   - Classify it as an implementation defect, stale test expectation, environment/deployment dependency, or unrelated pre-existing failure.
   - Reproduce with the narrowest relevant test first; make the smallest root-cause correction.
   - Run the focused test locally/within the available environment before committing.
   - Batch fixes that share one root cause, update this roadmap in the same commit, then allow one authoritative CI run to validate the batch.
   - Do not weaken or remove meaningful assertions merely to obtain a green run.

4. **Complete browser-level integration checks**
   - Use the deployed preview for the exact candidate commit, not a stale deployment.
   - Verify workspace create/save/reload/reopen and export/import identity preservation.
   - Verify evidence references and raw-part integrity (including hashes where applicable).
   - Verify candidate review, explicit activation, exact provider + playlist event observation, fingerprint-drift stop behavior, and rollback/retirement pause behavior.
   - Verify the unified provider/playlist investigation navigation and summary.
   - Record each workflow as pass/fail/not-run with the tested URL, commit, and observable evidence. Do not infer browser success from unit tests or deployment success.

5. **Release verification and closure**
   - Wait for the authoritative CI run to finish and record each matrix/job result.
   - Confirm the final preview deployment serves the exact recorded branch commit.
   - Resolve every reproducible in-scope failure. If an external dependency prevents a check, document the precise blocker and obtain explicit acceptance before treating it as waived.
   - Mark each milestone complete only when its own completion criteria have evidence.
   - Mark the update **CLOSED** only after the definition of done at the top of this roadmap is satisfied.

### Run-control policy during recovery

- One intentional source-change batch should produce one validation run per branch/ref.
- Documentation-only roadmap edits must not trigger full CI.
- Do not make speculative code changes while a decisive validation run is still executing.
- Do not create repeated "retry" commits without a new diagnosis or a changed test input.
- Prefer rerunning only failed jobs when the failure is transient and the code has not changed.
- Every code-fix commit must state the diagnosed root cause and the focused test performed; the roadmap must record the resulting CI run.
- A cancellation is not a successful validation. Track the final completed run for the latest tested commit.

### Current recovery checkpoint (2026-12-31)

- Scope remains the five existing milestones; implementation is substantially present, while automated and browser verification remain open.
- Actions duplication/concurrency and documentation-trigger issues have been corrected in commits `e99e40908c2d5611fc1234f79436b8aae5784292` and `3131605d6642cbe93f9a8c122943a3462c7ff0ea`.
- The lifecycle audit-event expectation and provider-profile inline-script syntax defect have been corrected.
- The latest authoritative validation run `52869101579` completed successfully for code commit `2b14e0c1fa0dd87e550eeed36846b9ff0a67d96f`: Node 13.14.0 full `npm test` passed, Node 22 full `npm test` passed, and the proxy-worker test passed.
- The provider-refresh race fix, provider-comparison ranking fix, and playlist-comparison test identity correction are now covered by this passing run. The two preceding runs exposed and documented those separate failures; neither was hidden or waived.
- Next action: verify the current Cloudflare Pages preview deployment against the latest branch commit, then complete the remaining real-browser workflows. Do not close the update until those checks are evidenced.


## Actions cancellation audit and prevention strategy

### Observed history

- 2026-12-31 audit of the latest 100 branch workflow-run records returned by GitHub Actions (314 total records existed for the branch at query time): 51 Playback Engine Tests records contained 26 cancellations, 24 failures, and 1 in-progress run; 49 STX regression records contained 15 cancellations and 34 failures.
- The same commit SHAs repeatedly appeared in both workflow families. This confirms duplicate validation was materially multiplying runs during the update.
- The history also shows many successive commits arriving seconds apart. With push-triggered validation, each new commit could supersede an earlier pending run. The initial concurrency correction used `cancel-in-progress: true`, which could also terminate an active validation when a newer commit arrived; this is now being changed to `false` so an active run is allowed to finish.
- A run's `cancelled` conclusion alone does not identify whether it was manually cancelled or cancelled by concurrency. The historical list does not expose a reliable per-run cancellation actor/reason, so this audit does not attribute every cancellation to a person or a specific mechanism.
- These counts describe the latest 100 returned branch records at audit time, not all 314 records and not a claim that all cancellations were caused by one mechanism.

### Prevention during the remaining update

1. **No commit-per-edit loop:** make related implementation fixes locally/in the working branch, then commit a coherent, focused batch with tests.
2. **One push per validation checkpoint:** do not push every intermediate edit. Push when a batch is ready for its intended CI run.
3. **One authoritative workflow:** keep the duplicate STX workflow removed on this branch; the consolidated workflow runs the full suite once and the proxy-worker suite separately.
4. **Protect active validation:** `cancel-in-progress: false` keeps the currently running validation alive. GitHub concurrency still allows only one running and one pending run per group; a newer push can replace an older pending run. Avoid rapid pushes so that pending-run replacement is not used as a workflow.
5. **No manual cancellation as a progress shortcut:** allow a useful validation run to finish. Cancel only a demonstrably obsolete or stuck run, and record the reason.
6. **Retry narrowly:** if code is unchanged and a job failed transiently, rerun failed jobs only; if code changes, make one diagnosed fix batch and start one new authoritative run.
7. **Track outcomes, not cancellation count alone:** the goal is one completed, evidence-backed validation result for each meaningful code batch, with no duplicate suite execution and no avoidable superseded runs.

The cancellation history is therefore treated as an execution-process defect as well as a CI configuration issue. Workflow consolidation removes duplicate execution; job timeouts bound stuck validation; concurrency cancellation is retained only as a recovery mechanism for a diagnosed stale run; batching and push discipline address avoidable superseding. This remains part of milestone 5 and must be reviewed before closure.

### Active-run protection change (2026-12-31)

- The authoritative run `52852640428` remains reported as `in_progress` on commit `3131605d6642cbe93f9a8c122943a3462c7ff0ea`. The proxy-worker job passed, and the Node 22 STX Probe syntax and deployed-relay smoke steps passed. Both Node matrix jobs remain inside `npm test`.
- The run metadata had not updated since its start, and the job-log download endpoint returned `BlobNotFound` while the jobs were still active. This does not identify a failing test or prove a hang; the precise test position is currently unavailable.
- The `cancel-in-progress: false` experiment did not release the stale run or provide a new validation result. Run `52852640428` remained unchanged and reported `in_progress` long after its start, with the job-log endpoint unavailable (`BlobNotFound`).
- For recovery, restore `cancel-in-progress: true` so the next diagnosed fix commit can supersede this stale run. This is a one-time recovery action, not routine push behavior; coherent batching remains mandatory.
- Added hard job timeouts: 20 minutes for the full Node test matrix and 10 minutes for the proxy-worker suite. A future stuck test run will now terminate with a visible timeout instead of remaining indefinitely active.
- The next single consolidated run is the decisive validation. Inspect its terminal job outcomes and failure logs; do not manually cancel it unless it is demonstrably stuck.


### Legacy concurrency-group recovery (2026-12-31)

- The old run `52852640428` remained in progress beyond the useful validation window. With `cancel-in-progress: false`, the next commit was pending behind it. Re-enabling cancellation did not release the old run; the replacement attempt was also pending.
- Moved validation to a new concurrency group (`playback-validation-v2-...`) to isolate the stale legacy group without generating repeated cancellation attempts. New validation can proceed independently; the old run is retained as an unresolved historical run and is not counted as a successful result.
- The new group protects active runs (`cancel-in-progress: false`) and retains one pending run. The full test job has a 20-minute timeout; worker tests have a 10-minute timeout.
- The next run on the new group is the decisive validation checkpoint. Do not push further changes while it runs unless a specific failure requires a fix.


### Provider refresh CI failure diagnosis (2026-12-31)

- Inspected completed Node 13.14 and Node 22 job logs from run `52863087546`. Both execute the suite through `tests/stx-provider-refresh.test.js` and fail at the cross-tab assertion: `the second tab does not start a competing build` (actual 0, expected 1).
- Root cause: the test checked the first tab's asynchronous pipeline-call counter immediately after the second tab returned `busy`, before the first tab's queued pipeline had reached its first stage. The assertion could therefore fail even though cross-tab lease exclusion worked. Because that assertion fired before releasing the test's deferred gate, the first refresh retained its heartbeat interval; Node stayed alive until the 20-minute job timeout. This explains both the assertion and the apparent hang.
- Corrected the test ordering: release and await the first refresh before asserting that exactly one learning build ran. This keeps the cross-tab exclusion assertion meaningful while ensuring the deferred gate and heartbeat are cleaned up before any assertion can terminate the test.
- Focused test and full CI validation are pending on the fix commit. No production runtime code or product scope changed.


### Provider comparison CI failure diagnosis (2026-12-31)

- Run `52868412679` completed with both full-suite matrix jobs failing at the same assertion in `tests/stx-provider-comparison.test.js:21`: expected the provider with an explicit failed required capability to rank as `blocked` before the provider with unknown evidence; the returned second row was `insufficient-evidence`. The proxy-worker job passed. Both Node 13.14 and Node 22 reproduced the same failure.
- The provider capability state itself was computed correctly. The defect was ranking order: `compare()` sorted `insufficient-evidence` ahead of `blocked`; the playlist-scoped comparison used the same inverted priority. This obscured explicit failures behind unknown evidence.
- Corrected both ordering paths to rank verified first, explicitly blocked second, and insufficient-evidence third. This preserves the eligibility values and evidence calculations while making definitive failures visible before unknowns.
- Fix commit: `008099872e8fbc18d4ad4e7caf5ff57e7201c2fd`. A new authoritative Actions run is required; no result is claimed yet.
- The preceding provider-refresh test now passes in both Node versions. The full suite reached the provider-comparison test in both jobs, so the prior timeout/race is resolved for this run.
- This is an in-scope provider-comparison correctness fix. No feature scope was added.


- 2026-12-31: Corrected provider comparison ordering so explicit failed required capabilities rank ahead of insufficient evidence in both provider-wide and playlist-scoped comparisons. CI run `52868412679` exposed the same assertion failure on Node 13.14 and Node 22; worker tests passed. Fix commit `008099872e8fbc18d4ad4e7caf5ff57e7201c2fd`; validation pending.


### Playlist comparison CI failure diagnosis (2026-12-31)

- Run `52868969919` completed with both Node 13.14 and Node 22 full-suite jobs failing at `tests/stx-provider-playlist-comparison.test.js:41`; the proxy-worker job passed. The preceding provider-comparison test passed in both Node versions, confirming the ranking correction.
- The failing test used positional array assertions to identify providers even though its fixture contains four providers, including `delta`, which also has verified HLS evidence. It also expected a provider with two separate playlist scopes (one failed, one verified) to be globally blocked, while the same test later requires selection of that provider's verified playlist. Those expectations contradicted the exact-provider/exact-playlist behavior under test.
- Corrected the test to locate each provider by its stable provider ID. It now asserts that the DASH-only provider remains `insufficient-evidence` for HLS, that the mixed-evidence provider selects its verified playlist, and that its separate failed playlist remains visible as a blocked alternate scope. The DASH unknown-evidence assertion now also selects the intended provider by ID.
- Test-only correction commit: `2b14e0c1fa0dd87e550eeed36846b9ff0a67d96f`. No production comparison logic was changed for this failure.
- A new authoritative Actions run is required; validation remains pending.


- 2026-12-31: Authoritative Actions run `52869101579` passed all three jobs: Node 13.14.0 full suite, Node 22 full suite, and proxy-worker suite. This validates code commit `2b14e0c1fa0dd87e550eeed36846b9ff0a67d96f`. Browser integration and final deployment verification remain open.


### Preview deployment verification (2026-12-31)

- Cloudflare Pages deployment `bd75df5d-79d7-4708-b71b-a970db1001b9` completed successfully. Preview URL: `https://bd75df5d.yozora-engine-pr-preview.pages.dev`.
- Cloudflare deployment metadata confirms branch `feat/provider-knowledge-promotion-v1`, source commit `5ba356588117c5c345d90ff01ea04af8d3918995`, clean Git state, and successful queued/initialize/clone/build/deploy stages. This commit includes the passing code commit `2b14e0c1fa0dd87e550eeed36846b9ff0a67d96f` plus the validation-record documentation update.
- The preview's branch alias is `https://feat-provider-knowledge-prom.yozora-engine-pr-preview.pages.dev`.
- Browser-level integration remains **not verified**. The connected browser tool reported that it requires the originating browser context, and the direct page inspection endpoint could not access the preview. Deployment success is not being treated as browser workflow evidence.
- Next required action: open the preview in a browser with the connected extension so workspace persistence/import-export, evidence integrity, lifecycle observation, and unified navigation can be checked. Do not mark the update closed until those workflows are verified.


- 2026-12-31: Cloudflare Pages preview deployment `bd75df5d` succeeded for branch commit `5ba356588117c5c345d90ff01ea04af8d3918995`; final browser integration checks remain pending because no originating connected-browser context was available.
