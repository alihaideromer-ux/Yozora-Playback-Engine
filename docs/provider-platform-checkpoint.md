# Provider platform checkpoint

Date: 2026-12-27  
Branch: `lab-provider-platform-v1`  
Pull request: [#33 — Move provider lab and proxy Worker into Yozora](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/pull/33)

## Closure status

The provider-platform implementation is complete enough to leave active development and continue with the next workstream. This checkpoint records the verified boundary; it does not claim every provider or recovery path is production-ready.

## Verified in the HLS Lab

| Provider | Status | Evidence / boundary |
|---|---|---|
| MegaPlay | Verified | Live episode resolution and HLS playback; manifest quality levels and external subtitle tracks loaded. Recent BLEACH episode 1 test played successfully with one returned source. |
| Xanime | Verified | Live title/episode resolution and playback confirmed in prior Lab testing. |
| AnimeDunya | Verified | BLEACH episode 1 resolved and played through the staging Worker; HLS manifest and external subtitle fetches succeeded. |
| AnimeGG | Parked | Adapter and tests retained; live upstream lookup/playback has been unstable (502/aborted requests). |
| AniZone | Parked | Adapter and tests retained; upstream access returned 403/502. |
| AnimeParadise | Parked | Adapter and tests retained; live title/provider requests timed out with transport failures during the latest test. |
| AniNeko | Opt-in / unverified | Adapter and route retained as an opt-in legacy provider; not part of automatic fallback. |

Provider availability is external and can change. A provider marked verified here has passed a Lab playback check, not a permanent availability guarantee.

## Engine capabilities included

- Shared provider orchestration and automatic provider-resolution fallback.
- Playback-failure handoff from the Lab into cross-provider resolution.
- Same-provider source-candidate failover where multiple candidates are returned.
- Source health ranking and separate provider resolution/playback health.
- Provider capability registry and observed source/subtitle metadata.
- Shared provider source normalization, embedded-data extraction, and staged diagnostics.
- Cloudflare proxy Worker source, routing, playlist rewriting, and transport tests.
- HLS and progressive media support, subtitle normalization, and Node 13.14-compatible browser engine.

## Deliberately deferred

1. **Live playback-failure → cross-provider fallback → resume validation.** The Lab wiring is implemented and the playback timestamp is carried in the `failover-exhausted` event and saved as the next resolution's resume position. Regression coverage verifies the timestamp payload. A real upstream/player failure has not yet exercised the entire chain end-to-end. Validate it naturally when a provider fails during future work; do not manufacture a failure just to close this milestone.
2. **Same-provider live candidate failover.** The regression fixture covers switching between two candidates, but the tested MegaPlay responses have returned one source. Do not assume MegaPlay exposes multiple servers.
3. **Parked providers.** AnimeGG, AniZone, AnimeParadise, and AniNeko should be revisited only when there is a concrete reason and a usable upstream/reference.

## Validation checkpoint

Latest implementation commit before this documentation checkpoint: `f85591da7431579801eb89e7d70aed9ee722fd0e`.

GitHub Actions run [52111543216](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/52111543216) passed:
- Worker tests (Node 22)
- Browser engine tests (Node 13.14.0)
- Browser engine tests (Node 22)

Latest Cloudflare Pages preview at that checkpoint:
https://acdc70a2.yozora-engine-pr-preview.pages.dev

## Deployment and merge boundary

- No production Worker deployment or production routing change is included.
- The existing staging Worker remains unchanged. Any new staging Worker deployment requires fresh explicit approval.
- Tsukiro remains a separate consumer-app workstream and should integrate only stable Yozora interfaces.
- PR #33 remains open and unmerged pending explicit merge approval.
