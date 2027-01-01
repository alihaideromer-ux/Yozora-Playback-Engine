# WR-3 Implementation Plan — Independent Runtime Releases

**Status:** Runtime 0.1.0 published to staging and staging-loader connection/version-panel accepted; channel-owned Worker configuration fix is in progress on a follow-up branch; real-title discovery and playback acceptance pending  
**Date:** 2027-01-01  
**Parent:** WR-1/WR-2 draft PR #43  
**Branch:** `feat/yozora-runtime-release-pipeline-v1`

## Objective

Publish Yozora Watch Runtime independently of Tsukiro. A host pins one small bootstrap loader; the loader resolves a channel manifest and loads a compatible immutable Runtime release with Subresource Integrity (SRI). Runtime updates, staging tests, stable promotion and rollback must not require editing Tsukiro's watch page.

## Distribution architecture

- A separate Cloudflare Worker Static Assets deployment serves Runtime distribution files. It is independent of `yozora-hls-proxy-staging`; it does not extract or proxy media.
- Staging and production use separate Worker environments/origins.
- The static distribution contains:
  - `/bootstrap/yozora-watch-loader.js` — small stable bootstrap, pinned by the host with SRI.
  - `/channels/staging.json` and `/channels/stable.json` — short-cache channel pointers.
  - `/releases/<version>/manifest.json` — immutable version manifest.
  - `/releases/<version>/assets/*` — versioned Runtime, UI, Engine/SDK scripts, CSS and pinned vendor scripts.
- Vendor dependencies (hls.js and ArtPlayer) are pinned to exact versions and copied into the release; their SRI is generated from the exact downloaded bytes. Runtime scripts and styles receive SHA-384 SRI during packaging.
- Release assets are immutable and cacheable for one year. Channel pointers are mutable and must be revalidated / short-cache.
- Loader accepts only HTTPS manifests and assets from the same origin as the channel manifest. It never evaluates downloaded text; it loads scripts with `integrity`, `crossOrigin=anonymous` and deterministic order.
- Channel pointer identifies active release and optional last-known-good fallback. If active manifest, compatibility checks, integrity loading or mount fails, loader attempts fallback; otherwise it presents a controlled failure.
- Rollback is a channel-pointer update to an already-published version. It does not require a Tsukiro edit or rebuilding the old Runtime.

## Contract

Channel pointer:
```json
{
  "manifestVersion": 1,
  "channel": "staging",
  "active": { "version": "0.1.0", "manifest": "/releases/0.1.0/manifest.json" },
  "fallback": { "version": "0.0.9", "manifest": "/releases/0.0.9/manifest.json" }
}
```

Release manifest includes manifest version, Runtime version, host contract min/max, Engine version compatibility, ordered assets, content type and SHA-384 SRI. No illustrative integrity values may be used in a real manifest.

## Host bootstrap contract

The host includes the stable loader script once with its generated SRI and calls:
```js
YozoraWatchRuntimeLoader.mount({
  target: document.getElementById('yozora-watch-root'),
  channel: 'stable',
  manifestUrl: 'https://<runtime-origin>/channels/stable.json',
  workerBase: 'https://<yozora-proxy-worker>',
  context: hostContext,
  onEvent: hostEventAdapter
});
```

The host does not choose Runtime versions, providers, vendor URLs, asset paths or integrity strings. Channel and manifest origin are deployment configuration, not per-feature page edits.

## Release lifecycle

1. A semver Runtime tag creates immutable version assets and a release manifest.
2. Automated tests validate manifest schema, asset hashes, script order, loader behavior and compatibility boundaries.
3. Staging promotion updates only the staging channel pointer and deploys the staging distribution Worker.
4. Browser acceptance runs against the unchanged host fixture and staging proxy.
5. Stable promotion is a separate manual action; the previous stable release becomes fallback.
6. Rollback republishes the stable pointer to the selected known-good version.

## Security and operational requirements

- SRI uses SHA-384 over the exact bytes served.
- Manifest, release and asset URLs must resolve to same-origin HTTPS URLs; no arbitrary third-party script origins.
- CORS permits anonymous cross-origin script/style fetches from host apps; responses set `X-Content-Type-Options: nosniff` and appropriate cache headers.
- Channel pointers are mutable with short TTL; release assets and manifests are immutable.
- No secrets, provider URLs, cookies, signed stream URLs or upstream response data are packaged.
- Runtime release Worker is a separate service and does not alter the HLS Proxy Worker.
- Production deployment and stable promotion remain manual and require a successful staging acceptance.

## Explicit non-goals

- No Tsukiro edits (WR-4).
- No HLS Proxy Worker behavior or provider adapter changes.
- No Lab or Android changes.
- No production release, stable promotion, DNS/custom-domain changes or PR merge in this implementation milestone.

## Implementation record

- `src/yozora-watch-loader.js`: stable bootstrap; same-origin HTTPS manifest/asset enforcement; host contract and Engine compatibility checks; SHA-384 SRI attributes; strict asset ordering; active-to-fallback recovery; cached last-known-good channel pointer recovery.
- `scripts/fetch-yozora-watch-runtime-vendor.sh`: fetches exact pinned hls.js 1.5.15 and ArtPlayer 5.2.5 distributions and their license files.
- `scripts/build-yozora-watch-runtime-release.js`: creates immutable version folders, ordered asset manifests, SHA-384 SRI values, bootstrap integrity metadata and retained vendor licenses.
- `scripts/promote-yozora-watch-runtime-channel.js`: validates release existence and updates a single channel pointer with optional fallback.
- `workers/runtime-distribution`: separate static asset Worker with independent staging and production configurations, CORS, short-cache channel pointers and immutable release caching.
- `.github/workflows/yozora-watch-runtime-release.yml`: manual tag-based staging/stable publication; builds active/fallback tags and deploys only the distribution Worker. No automatic deployment on push.
- `tests/yozora-watch-release.test.js` and `tests/yozora-runtime-distribution-worker.test.js` are included in `npm test`.

## Acceptance criteria

- Deterministic release packaging creates versioned assets and a release manifest.
- SRI values are computed from final bytes and verified by tests.
- Loader validates channel/release schemas, same-origin HTTPS URLs, host contract and Engine compatibility.
- Loader loads scripts in strict order with SRI and attempts the last-known-good fallback on active release failure.
- Channel promotion and rollback update only pointer JSON.
- Staging and production distribution Worker configurations are independent of the HLS Proxy Worker.
- Full CI passes on Node 13.14.0 and Node 22; Worker/static distribution tests pass.
- No Tsukiro or existing proxy deployment changes.

## Verification

- GitHub Actions run [53048866785](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53048866785) passed on Node 13.14.0 and Node 22.
- The same run downloaded the real pinned hls.js 1.5.15 and ArtPlayer 5.2.5 packages, retained their license notices, built the immutable Runtime artifact and validated its generated integrity manifest.
- Release-loader tests passed for SRI asset loading, deterministic script/style ordering, active-to-fallback recovery, cached channel-pointer recovery, cross-origin rejection and host-contract incompatibility.
- Distribution Worker tests passed for CORS, cache policies, static asset pass-through and method restrictions.
- No distribution Worker was deployed, no channel was promoted in Cloudflare, and no stable release was created. The manual publication workflow is present but has not been run.

## Stop boundary

Stop after build/loader/manifest/Worker tests and CI. Do not deploy the distribution Worker or promote a channel until the user reviews the implementation and explicitly approves the account deployment.

## WR-2 integration reconciliation — 2027-01-01

The WR-3 branch was reconciled with the latest WR-1/WR-2 branch head `a11f212ae84cd7e32b33833a513d7682b0e01408`. The integration commit `9d696511e68a013849ad1b9310eaacc510d2b0c6` has the accepted WR-2 branch as its first parent and the prior WR-3 branch head as its second parent. The merge preserves the latest WR-2 UI lifecycle fixes and merges the WR-3 release loader, packaging, Worker, workflow, tests and integration documentation. The previous WR-3 head passed CI in run [53052838016](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53052838016); CI for the reconciled integration commit is required before WR-3 can be considered verification-complete.

## Runtime version panel — 2027-01-01

The Runtime-owned watch UI now includes a compact, expandable version panel. Direct script integration reports the Runtime version and identifies itself as direct/local. Release-loader integration updates the panel with the verified release version, stable/staging channel, host contract compatibility, Engine version and supported range, loader version, and whether the active or last-known-good fallback release mounted. The loader passes release metadata through the Runtime facade; the UI does not hardcode a deployment channel or fallback state. Regression tests cover direct mode, staging metadata, contract compatibility and fallback status. GitHub Actions run [53053412303](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53053412303) passed on Node 13.14.0, Node 22 and Worker tests.

## Preview acceptance — Runtime version panel (2027-01-01)

The user reviewed the latest Cloudflare Pages preview and explicitly confirmed that the expandable Runtime version panel works. This accepts the version-panel UI and its preview presentation. It does not constitute staging distribution deployment, end-to-end release-loader acceptance against a published channel, or production acceptance.

The reviewed preview was the successful deployment for commit `cd32b50`:
`https://c4edf0e5.yozora-engine-pr-preview.pages.dev`

**Next gate:** obtain explicit approval before publishing the Runtime distribution Worker to the Cloudflare staging account. After staging publication, perform release-loader and host-fixture acceptance against the actual staging channel. Stable promotion remains a separate approval gate.


## Staging publication — 2027-01-01

The user published GitHub Release tag `yozora-runtime-v0.1.0`. The tag was verified to resolve directly to commit `da0b45ff905bd89faec29a396835a32f083ad133`, the WR-3 release tooling commit.

The tag-based staging workflow was retried after the initial attempt failed because the tag did not yet exist. Retry run [53059322509](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53059322509), attempt 2, completed successfully:
- Deployment credentials and release inputs validated.
- Pinned vendor dependencies fetched.
- Active and fallback immutable release packages built.
- Runtime distribution Worker tooling installed.
- Staging distribution deployed successfully.
- Stable/production deployment skipped.

Cloudflare API inspection confirmed the deployed Worker `yozora-watch-runtime-staging` has a successful deployment, with version `10a458dc-3dd1-4d38-8f28-804bf30301c8` receiving 100% traffic. Its workers.dev endpoint is `https://yozora-watch-runtime-staging.alihaideromer.workers.dev`; the deployment-specific preview endpoint is `https://10a458dc-yozora-watch-runtime-staging.alihaideromer.workers.dev`.

**Acceptance boundary:** publication and Cloudflare deployment are verified. End-to-end release-loader acceptance against the live staging channel and unchanged host fixture is still pending. No stable/production deployment, stable promotion, PR #44 merge, Tsukiro change, HLS Proxy change, Lab change or Android change was performed.

**Next gate:** run browser acceptance against the staging distribution and host fixture, verifying channel pointer resolution, manifest compatibility, SRI asset loading, Runtime version-panel metadata and playback integration. Stable promotion remains a separate explicit approval gate.


## Staging loader acceptance fixture — 2027-01-01

Added `examples/watch-runtime-staging-loader-fixture.html` as a separate diagnostic host page. Unlike the original direct-script host fixture, it loads the published staging bootstrap, verifies the bootstrap bytes against the deployed loader-integrity metadata, resolves `/channels/staging.json`, and mounts the Runtime through `YozoraWatchRuntimeLoader`. It points playback discovery at the existing staging HLS Proxy Worker without changing that Worker.

The fixture is deployed in the successful Cloudflare Pages preview for commit `7bd2ca8`: https://0d6d5bdf.yozora-engine-pr-preview.pages.dev/examples/watch-runtime-staging-loader-fixture.html. The branch alias is https://feat-yozora-runtime-release.yozora-engine-pr-preview.pages.dev/examples/watch-runtime-staging-loader-fixture.html. The status line and browser console report bootstrap/loader mount results; the Runtime version panel should report version `0.1.0`, channel `staging`, Engine `0.6.0`, and loader `1.0.0`. Then test title discovery and an actual episode playback. A successful mount alone is not playback acceptance.

**Security boundary:** this diagnostic fixture fetches the loader-integrity metadata from the same distribution origin before loading the bootstrap. That is useful for testing the published staging pipeline, but it is not a trust anchor for production. A production host must pin the bootstrap SHA-384 digest directly in its own HTML/configuration, as described in the integration contract.

The earlier pre-deployment next-gate note above is historical; the staging publication section supersedes it. The preview deployment for fixture commit `7bd2ca8` is confirmed successful by the Cloudflare Pages PR bot. The GitHub Actions Playback Engine Tests run for that commit, run `53061299293`, completed successfully. Current status: staging publication and fixture preview deployment verified; browser acceptance of the fixture and actual playback remain pending. No production promotion, Tsukiro migration, PR merge, HLS Proxy modification, Lab modification or Android change was made.


## Staging-loader browser acceptance — 2027-01-01

The user has now confirmed that the staging-loader fixture is the correct connected fixture, that it loads successfully, and that the Runtime version panel is visible. This accepts the staging bootstrap/channel/manifest/asset-loader path through Runtime mount and the version-panel presentation in the staging fixture. It does **not** yet accept real-title discovery, provider resolution, actual episode playback, host route navigation, or durable progress persistence; those require separate checks in the integrated host. No stable promotion, production deployment, PR #44 merge, or Tsukiro modification is included in this acceptance.

**Next milestone:** WR-4 host adapter planning and implementation in the Tsukiro repository, preserving host ownership of catalogue/episode routes and durable progress while delegating watch UI and playback orchestration to the Yozora Runtime. Begin with a read-only host audit and a compatibility plan; do not replace the live watch page until the adapter passes staging acceptance.


## Channel-owned Worker configuration — merged into WR-3 branch

The WR-4 host audit found that Runtime 0.1.0 still required the host to pass workerBase. The follow-up implementation was merged from PR #46 into feat/yozora-runtime-release-pipeline-v1 at commit c748081dd636146e7011dd81f668e28dd60fce3f. Runtime 0.1.1 now resolves its Worker/proxy endpoint from the Yozora-owned channel pointer; the loader validates staging/stable Worker separation. Stable promotion requires the explicit YOZORA_STABLE_WORKER_BASE repository variable. Runtime 0.1.1 adds normalized playback.resume-applied and resume-failed support for the Tsukiro host adapter.

The merged branch CI passed on Node 13.14.0, Node 22 and Worker tests in run 53064358302. PR #44 remains open and unmerged. Runtime 0.1.0 remains the deployed staging release; 0.1.1 has not yet been tagged or published.

## Release packaging hardening — 2027-01-01

A release audit identified that the workflow built the active and fallback tags using each tag's own build script. Since each build wrote the shared bootstrap loader, building an older fallback after the active release could overwrite the current Loader 1.1.0 bootstrap with an older loader. This is now corrected:

- Tagged builds can use --skip-bootstrap true and only emit immutable version-specific release assets/manifests.
- scripts/package-yozora-watch-runtime-loader.js packages the current branch's loader and derives its version and SHA-384 metadata from the exact bytes.
- The release workflow packages the shared bootstrap once, after all active/fallback release assets have been built.
- tests/yozora-watch-release.test.js verifies that an older fallback build cannot overwrite the current bootstrap and that the final loader metadata matches the packaged bytes.



## Channel configuration enforcement — 2027-01-01

A follow-up loader audit found that `pointer.engine` was validated when present but was not required. That allowed a malformed or legacy channel pointer to omit Yozora-owned Worker configuration while a host-provided `workerBase` remained in the loader options. This contradicted the channel-ownership contract introduced for Runtime 0.1.1.

Loader 1.1.0 now rejects channel pointers without the `engine` configuration before fetching or injecting release assets. Regression coverage verifies that a missing channel Worker configuration is rejected even if the caller supplies a Worker endpoint, and existing cross-origin/compatibility tests now include valid channel configuration so they continue testing their intended validation paths. This is code/test hardening only; it does not change the published staging pointer or deployed Worker.

The new release-packaging hardening passed full CI on the updated WR-3 branch head `58fbf56e09e8bc55a0c37345e1f02e5b7cc8bd95`: run `53064692582` passed Node 13.14.0, Node 22 and Worker tests. The code is release-ready for the tag-creation gate. Runtime 0.1.1 remains untagged and staging publication has not run.


## Runtime 0.1.3 staging publication — 2027-01-01

Runtime 0.1.3 was successfully published to the dedicated staging distribution Worker through the manual release workflow. GitHub Actions workflow [53118439079](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53118439079) completed successfully; Cloudflare deployment `07dae855-a3e2-41f9-894c-d134c64560ad` created Worker version `fa86e685-7531-4c35-a455-cb3dc13ecdd3`, serving 100% of staging traffic. Stable workflow was skipped. The user has since confirmed the latest version is displayed in the Tsukiro host-adapter fixture and episode navigation works normally. This does not constitute stable/production promotion or PR #44 merge. Continue Watching resume/progress and broader browser playback regression remain outstanding.


## Runtime-version-aware packaging regression — 2027-01-01

The first CI run after the status refresh exposed a stale hardcoded 0.1.1 in the packaging test and CI packaging smoke step. The source is now Runtime 0.1.3, so both checks derive the active version from `src/yozora-watch-runtime.js`; the release asset test also verifies the manifest uses that current version while preserving the `--skip-bootstrap` invariant. The fix is in commit `c35a23e9f7233e0b74a51c5aba720743483b8a8e`. Full Playback Engine Tests run [53121174931](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/53121174931) passed all three jobs: Node 13.14.0, Node 22 (including vendor packaging validation), and Worker tests.


## Provider-independent player session integration — 2027-01-01

Runtime `0.1.4` connects the player-owned session API to the live Watch Runtime source path. The Stream Orchestrator derives a stable session ID from the canonical AniList/MAL identity (or normalized title) plus season and episode, and includes it in `onSources` metadata. Runtime passes that ID into every `YozoraPlayback.load()` call, including provider fallback. The player persists timestamps under that stable ID and restores only after media metadata/seekability is available. Runtime translates `session-resume-applied` into the host-facing `playback.resume-applied` event and surfaces deferred/storage failures as diagnostics. Regression coverage verifies session ID propagation, season isolation, player persistence and provider-independent restore. Staging publication and browser refresh verification remain pending; no stable promotion or production deployment is included.


## Runtime 0.1.4 integration merge and staging gate — 2027-01-01

PR #48 (`feat: connect player-owned sessions to Watch Runtime`) was merged into `feat/yozora-runtime-release-pipeline-v1` as `a6547cd29e0605b1c769243e6addd2a39414dc73`. Pre-merge unified CI passed on Node 13.14.0, Node 22 (including release packaging), and Worker tests. The merge adds the stable series/season/episode session ID from the Stream Orchestrator, passes it into player loads, makes the player-owned saved position authoritative while retaining host progress as fallback, and surfaces the player's resume-applied event through Runtime.

Staging publication is still pending. The existing `Yozora Watch Runtime Release` workflow is manual-only (`workflow_dispatch`) and requires an immutable `yozora-runtime-v0.1.4` tag before it will build/publish; tags currently exist only through `yozora-runtime-v0.1.3`. The connected GitHub actions available in this session can merge and inspect but cannot create Git tags or dispatch workflow runs. No staging deployment has been claimed. Stable/production and Android remain untouched. Browser refresh acceptance remains pending.
