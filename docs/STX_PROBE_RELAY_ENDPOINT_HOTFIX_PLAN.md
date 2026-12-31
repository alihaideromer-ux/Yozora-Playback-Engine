# STX Probe Relay Endpoint Hotfix Plan

Updated: 2026-12-31

## Purpose

Restore fresh pairing-key authentication between Yozora STX Lab and Android Probe by making the APK call the same deployed receiver environment that issues and stores the pairing key.

## Evidence and working diagnosis

- Android Probe currently hardcodes `https://feat-lab-investigation-works.yozora-engine-pr-preview.pages.dev/api/stx-probe/` in `MainActivity.kt`.
- The STX Lab connector uses a relative `/api/stx-probe/` API path, so its pairing key is created in the environment serving the Lab page.
- The Cloudflare Pages project configuration confirms the preview environment has the `STX_PROBE_KV` binding used by the pairing route.
- Cloudflare's current successful STX connectivity preview is deployed under the branch alias `https://feat-stx-probe-connectivity.yozora-engine-pr-preview.pages.dev`; the old Android hostname is not present among current deployment aliases.
- The receiver hashes the supplied key and looks up `pair:<sha256>` in `STX_PROBE_KV`. Android's configured host is out of sync with the currently active Lab receiver alias, making endpoint/environment drift the leading hypothesis for the reported rejection. The exact runtime cause still needs a fresh-key device check.
- Cloudflare shows one shared `STX_PROBE_KV` binding for the Pages preview environment, so a hostname difference by itself does not prove a KV isolation problem. Verify the active Lab page host and APK receiver host are identical in the final real-device test. Do not weaken validation or change key generation.

## Bounded implementation

1. Change only the Android relay base URL to the active STX connectivity preview alias used by the current Lab receiver.
2. Add a small regression check that asserts the Android relay endpoint matches the documented active receiver endpoint and that the pairing/status request contract remains intact.
3. Record the endpoint ownership and pairing handshake in project status documentation.
4. Run the Android debug APK build and focused regression checks. Confirm the receiver preview still has the required KV binding and route.
5. Keep the change in this dedicated hotfix branch, separate from M3 tab feasibility and PR #37 receiver work.

## Acceptance criteria

- APK `/status` requests go to the same receiver environment as Lab `/pair` key creation.
- A freshly generated Lab key passes Android's existing format validation and receiver `/status` authentication.
- Invalid, expired, or revoked keys remain rejected.
- Existing durable outbox, batch idempotency, and capture behavior are unchanged.
- Android debug APK builds successfully; relevant automated checks pass.

## Boundaries

- No key-validation relaxation, key logging, storage redesign, production endpoint change, Worker mutation, merge, or deployment.
- Do not change PR #36, PR #37, or PR #38 branch lineage.
- Real-device fresh-key authentication remains the final acceptance check after a new APK is built; no real-device pass is claimed from source or CI alone.