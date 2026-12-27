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
| AnimeGG | Extraction path identified; live Worker test pending | Confirmed iframe → AnimeGG `/play/...mp4` → `vidcache.net:8161` (302) → `sN.vidcache.net:8166` progressive MP4. Added exact host/port policy and redirect/Range regression coverage; staging Worker has not yet been redeployed for live verification. |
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
3. **Parked providers.** AniZone and AnimeParadise remain parked pending upstream stability/access. AniNeko remains opt-in and unverified. AnimeGG has moved into active transport verification after its progressive MP4 redirect chain was identified.

## Validation checkpoint

Latest provider-platform work commit: `edd1cf9b974b0c434f021c4b1c16d9428b9c7475`.

GitHub Actions run [52116750435](https://github.com/alihaideromer-ux/Yozora-Playback-Engine/actions/runs/52116750435) passed:
- Worker tests (Node 22), including the new Vidcache redirect and Range-forwarding regression tests.
- Browser engine tests (Node 13.14.0)
- Browser engine tests (Node 22)

AnimeGG live playback through the updated Worker remains pending a separately approved staging deployment.

Latest Cloudflare Pages preview at that checkpoint:
https://acdc70a2.yozora-engine-pr-preview.pages.dev

## Deployment and merge boundary

- No production Worker deployment or production routing change is included.
- The existing staging Worker remains unchanged. Any new staging Worker deployment requires fresh explicit approval.
- Tsukiro remains a separate consumer-app workstream and should integrate only stable Yozora interfaces.
- PR #33 remains open and unmerged pending explicit merge approval.
