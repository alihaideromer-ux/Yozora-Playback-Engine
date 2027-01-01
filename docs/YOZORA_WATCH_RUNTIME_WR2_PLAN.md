# WR-2 Implementation Plan — Yozora-Owned Watch UI

**Status:** Implementation and concurrency hardening added; full CI passed on Node 13.14.0 and Node 22; browser acceptance pending  
**Date:** 2027-01-01  
**Branch:** `feat/yozora-watch-runtime-contract-v1`  
**Parent milestone:** WR-1 facade in draft PR #43

## Objective

Move generic watch-page composition into Yozora so a consumer host provides a stable mount point, media/episode context, Yozora Worker configuration and normalized event handling. New providers and generic watch features should not require edits to Tsukiro's watch page.

## Ownership boundary

**Yozora Runtime owns**
- Watch title and episode heading.
- Embedded player mount and player controls through the Playback SDK.
- Title discovery, match selection and initial title search.
- Sub/Dub mode selection.
- Provider selection, next-provider fallback and retry.
- Loading/status/error presentation.
- Episode navigation requests.
- Runtime UI lifecycle and cleanup.

**Host retains**
- Catalogue identity and episode route state.
- Actual episode navigation / route changes after receiving `episode.navigation-requested`.
- Durable Continue Watching persistence and resume context.
- Application shell, account and catalogue concerns.

The Runtime must not expose signed source URLs, provider extraction details, cookies or authorization data to the host.

## Implementation

1. Add `src/yozora-watch-ui.js` as a classic browser script with accessible controls and responsive layout.
2. Mount the player SDK inside the Runtime-owned player region rather than directly into the host mount point.
3. Wire discovery, Sub/Dub, provider selection, alternate provider, retry, status and error state to the existing facade.
4. Emit normalized episode navigation requests; keep route changes host-owned.
5. Keep the Runtime UI alive across episode context changes while replacing the player/orchestrator generation.
6. Ensure destroy removes Runtime UI, player DOM and listeners.
7. Add UI tests, include them in `npm test`, update integration/contract docs, and provide a stable host fixture.

## Explicit non-goals

- No Tsukiro repository edits or bootstrap migration (WR-4).
- No independent immutable release assets, manifest, SRI, channels or rollback loader (WR-3).
- No provider adapters, provider order changes, Worker changes or Lab changes.
- No Android Probe changes.
- No merge, production deployment or release.

## Acceptance criteria

- UI mounts inside a host-provided element and owns all generic watch controls.
- Player is mounted inside the Runtime UI's player region.
- Title search and result selection delegate to the existing Stream Orchestrator.
- Sub/Dub and provider/retry actions delegate to existing Runtime/Orchestrator APIs.
- Episode navigation is a normalized host request; host remains route authority.
- Episode context replacement preserves the UI shell while replacing player and stream state.
- Destroy removes UI and playback DOM and releases listeners.
- UI tests and full project/Worker suites pass on Node 13.14.0 and Node 22.
- A host fixture demonstrates that the host needs only a mount root, context, Worker configuration and event adapter.
- Tsukiro remains unchanged and no deployment is claimed.

## Verification

- GitHub Actions run [53047378671](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53047378671) passed the full `npm test` suite on Node 13.14.0 and Node 22, including the Runtime facade/UI tests and existing Engine/Lab regression tests.
- The Yozora Proxy Worker test job passed in the same run.
- The earlier failed run was caused by test harness setup (the runtime mock was overwritten by the real DOM UI); the harness was corrected and the final run passed.
- The host fixture is committed at `examples/watch-runtime-host-fixture.html` and configured against the dedicated staging Worker. A live browser playback acceptance run has not yet been performed.

## Stop boundary

Stop after WR-2 acceptance and documentation reconciliation. WR-3 requires a separate release/manifest design and verification before any Tsukiro migration.


## Concurrency hardening — 2027-01-01

Two follow-up defects were fixed after the initial WR-2 implementation:

- **Stale async completion:** UI search/resolve operations now carry an operation identity and media-context generation. Episode changes and destroy invalidate prior operations, so late responses cannot replace the current episode's results/status or clear a newer busy state.
- **Overlapping controls:** actionable controls are disabled while a UI operation is active and restored on completion. This prevents a second provider/mode/navigation action from racing the in-flight operation.

Regression tests cover a delayed search resolving after an episode context change, disabled/re-enabled mode/provider controls during a pending operation, and cleanup of detached result buttons when discovery results are refreshed. GitHub Actions run [53051175988](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53051175988) passed for commit `4bb02ebbbe9e5341e543ee4cb72c1ebdb55faa21`.

**Remaining WR-2 gate:** open the committed host fixture in a real browser and verify mount, title discovery, provider resolution, playback, controls, episode replacement, progress events and destroy/cleanup. Do not treat CI as browser acceptance.


## Episode identity reuse for faster navigation — 2027-01-01

When the host changes only the episode within the same series, the Runtime now carries the previously selected normalized discovery result—including provider identity, provider IDs and source path—into the new Stream Orchestrator instance. This avoids repeating multi-source title discovery on every Next/Previous action. The host adapter reuses the carried result and proceeds directly to episode resolution. If no valid selected result is available, the adapter retains the title-search fallback. Regression coverage verifies the selected provider identity survives context replacement and the next episode resolves without a second discovery search.
