# Yozora integration preview tools

These standalone tools are included on the `consolidation-integration-v1` preview branch.

- `embed-adapter.html` — classify and test direct HLS, direct video, and external embed URLs through the optional Embed Source Adapter.
- `customization-studio.html` — experiment with the ArtPlayer appearance and controls while keeping the playback engine unchanged.

The Embed Adapter page depends on `src/core/embed-adapter.js`. The Cloudflare Pages preview build copies this module into `_site/src/core/` and checks that the copied file exists.

These pages are isolated development tools. They do not change Tsukiro or any production Worker. The staging proxy smoke workflow is manual-only and requires the `YOZORA_STAGING_WORKER_BASE` repository variable to point to a dedicated staging Worker.
