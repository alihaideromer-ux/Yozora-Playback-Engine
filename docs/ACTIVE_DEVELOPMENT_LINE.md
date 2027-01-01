# Yozora active development line

Updated: 2027-01-01

## Source of truth

The active integrated Runtime / playback / Proxy development line is:

- Branch: `feat/yozora-runtime-release-pipeline-v1`
- Current Runtime source line: 0.1.4
- Player SDK: `src/yozora-playback.js`
- Stream orchestration: `src/yozora-stream.js`
- HLS/MP4 engine: `src/core/hls-engine.js`
- Provider source normalization: `workers/yozora-proxy/src/source-normalizer.mjs`

This branch is the continuation of the WR-1/WR-2/WR-3 integrated line. It is the starting point for new player, streaming, provider, and Proxy Worker changes until the project explicitly records a successor here.

## Mandatory feature workflow

1. Read this file before creating a player/stream/provider feature branch.
2. Create the feature branch from the latest head of `feat/yozora-runtime-release-pipeline-v1`, never from `main` or an older standalone feature branch.
3. Open the feature PR against `feat/yozora-runtime-release-pipeline-v1`.
4. Run the complete Playback Engine Tests workflow and verify the preview built from that exact PR head.
5. After the feature is accepted and integrated, update this source-of-truth document only when a deliberate successor development line is selected.

## Automated enforcement

`.github/workflows/runtime-line-freshness.yml` enforces the policy for new PRs touching player, stream, Runtime, core engine, provider Proxy, tests, or package configuration. It rejects:
- PRs targeting a stale base such as `main`;
- feature branches that do not contain the current canonical branch head.

The guard is ancestry-based, not a hardcoded commit hash, so it remains current as the canonical branch advances. Existing WR-1/WR-3 and legacy PRs are grandfathered; every new feature PR is checked.

## Deployment boundary

A feature preview is not a staging Runtime release or production deployment. Do not publish Runtime tags, promote channels, deploy production Workers, or merge into stable production solely because feature CI passes. Those remain separate acceptance and authorization gates.
