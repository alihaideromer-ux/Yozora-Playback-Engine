# STX Update Roadmap

Updated: 2026-12-30
Branch: `feat/provider-knowledge-promotion-v1`
Roadmap owner: this file is the source of truth for this update.

## Purpose and finish line

Complete the current STX / Yozora HLS Lab integration update without scope drift. Work is limited to the five milestones below. Each milestone must be implemented, tested, and recorded here before moving on. New ideas go to a separate future-update backlog; they do not extend this update.

**Definition of done:** all five milestones are marked complete with commit and validation evidence, the relevant browser workflows are verified, the applicable test suites pass (or any explicitly accepted external blocker is documented), and the final deployment is verified against the recorded commit. At that point this update is closed.

## Existing foundation

The repository already contains provider discovery and architecture mapping, provider learning, candidate specifications, regression plans and sessions, evidence collection, reliability, diagnostics, recovery, knowledge aggregation and refresh coordination, provider comparison and request recommendations, observed source-resolution/playback outcomes, and historical performance timelines with provider/playlist filters.

Latest confirmed feature-branch baseline: `6640cb2c20e4593e6b99957b7db090fb0cd7f454`.
Latest confirmed preview: https://6d9ce381.yozora-engine-pr-preview.pages.dev/provider-profile.html

These existing features are the starting point, not a reason to reopen completed work unless validation finds a concrete defect.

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
**Status:** in progress; CI and browser validation pending

- Run the relevant unit/regression suites and resolve known failures, including the previously observed provider-delivery-diagnostics assertion mismatch (`3 !== 2`) if it remains reproducible.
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

## Progress log

| Milestone | Status | Commit / validation evidence |
|---|---|---|
| 1. Performance change intelligence | Implementation deployed; validation pending | Deployed at `https://6ec03be2.yozora-engine-pr-preview.pages.dev/provider-profile.html`; CI has not produced a passing result yet. |
| 2. Persistent workspace and provider identity | Implementation complete; browser verification pending | Canonical merge + IndexedDB v2 persistence smoke page; commit `f3f65e716a5bf06952171f9c3c9a886896d2d14a`. Reload/export-import still needs real-browser confirmation. |
| 3. Evidence bridge and candidate-adapter lifecycle | Implementation complete; validation pending | SHA-256-verified evidence bridge preserves raw parts by reference. Lifecycle transitions are audited; explicit activation now starts exact provider + playlist runtime observation for playback-start, delivery-finished, and provider-health events. Rollback/retirement pause observation. Candidate code remains non-executable; runtime observation does not install or replace a resolver. Commits `99d6b5fd9b63d317d6b318304670863736c653f6`, `5d2f53b1ceef3f4d1ee849c5bdc3a2d8a8939f81`, `04d587a904fc37544969b496bee5fe77755ff004`, and `9bedf3c078a701a04a279db40bc141e7199f8381`. Playback-start events now enter the monitor directly; runtime event provider identity resolves from the exact playlist/provider link before any provider-key fallback. Added lifecycle-monitor and playlist-linked identity assertions; tests deferred to final validation pass. |
| 4. Unified investigation experience | Implementation complete; browser verification pending | Provider profile now presents an at-a-glance workspace/provider/playlist evidence summary alongside existing learning, evidence, diagnostics, reliability, performance, comparison, regression and candidate panels. Commit `89556c559b2c6cd1764720f66923b48a438a6be7`. |
| 5. Stabilization and release closure | In progress; external validation pending | Latest implementation preview `https://a642087a.yozora-engine-pr-preview.pages.dev` deployed successfully from `9bedf3c078a701a04a279db40bc141e7199f8381`; latest test-only branch update is deploying separately. STX run 52726970704 and playback run 52726970644 remain queued on commit `89556c559b2c6cd1764720f66923b48a438a6be7`. Browser extension unavailable in this session, so workspace reload/export-import checks remain unverified. Vercel status reports build-rate-limit failure; Cloudflare deployment succeeded. |

## Change log

- 2026-12-30: Milestone 1 comparison implementation and provider-profile UI deployed at `https://6ec03be2.yozora-engine-pr-preview.pages.dev/provider-profile.html` (commit `63359f9e4f8e9f13dc8bbbd2154a82d50768f665`). GitHub regression and playback workflows remain queued; milestone is not yet marked complete.
- 2026-12-30: Milestone 2 canonical provider merge added (commit `27dbe718fcb3d9e5747d97158eefd563eb14aae7`), preserving the canonical profile, moving exact source/playlist references, retaining the merged alias record, and emitting a merge event. Browser persistence smoke page corrected to IndexedDB schema version 2. Browser verification remains outstanding.
- 2026-12-30: Milestone 3 lifecycle state machine added (commits `f2dcf27f60379116e11ac5d02b0aa7418148461f`, `440be5fb8cc21f7e3529e1d739968cd0b4fb0fc4`). Approval requires non-synthetic candidate and verified regression proof; activation requires prior approval; rollback/retirement are audited. This does not register executable runtime adapters.
- 2026-12-30: Milestone 4 investigation summary added to the provider profile (commit `89556c559b2c6cd1764720f66923b48a438a6be7`), connecting identity, linked record counts, playlist scope and existing evidence/validation panels.
- 2026-12-30: Final preview deployed successfully from `b3248f2fa1a839733300f1ecee838aaa3e6c20e5` at `https://3a29b9af.yozora-engine-pr-preview.pages.dev`. CI runs 52726970704 (STX) and 52726970644 (Playback Engine) remain queued; browser smoke test could not be run because the connected browser context is unavailable. Vercel build-rate-limit failure remains separate from Cloudflare Pages success.

- 2026-12-30: Initial bounded five-milestone roadmap committed for this update. Baseline recorded at `6640cb2c20e4593e6b99957b7db090fb0cd7f454`.

- 2026-12-30: Added exact-scope post-activation lifecycle monitoring in the HLS Lab runtime bridge. Only playback-start, delivery-finished, and provider-health events matching the active lifecycle provider + playlist are counted; candidate fingerprint drift disables observation. Rollback and retirement pause monitoring. Tests and browser validation intentionally deferred to the final validation pass.

- 2026-12-30: Runtime bridge integration committed as `5d2f53b1ceef3f4d1ee849c5bdc3a2d8a8939f81` and deployed successfully at `https://efd9c39f.yozora-engine-pr-preview.pages.dev`. Playback-session events now carry the exact provider ID (including source-linked fallback), enabling lifecycle observation to match provider + playlist. Added monitor test assertions; no tests run by request.

- 2026-12-30: Added a regression assertion for exact playlist-linked provider resolution in the runtime bridge (`83acab8e27da034b6dfb03aa159341722b24bb9f`). Tests remain intentionally unexecuted until the final validation pass.
