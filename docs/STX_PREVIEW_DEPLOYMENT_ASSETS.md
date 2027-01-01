# STX preview deployment assets

The Cloudflare Pages project `yozora-engine-pr-preview` publishes the HLS Lab at the site root.

The static build must preserve the following layout:

- Every `preview/*.html` page is copied to the published root. This includes `index.html`, `investigation-lab.html`, `provider-workspace.html`, and `provider-profile.html`.
- Every `preview/*.js` module is copied to the published root. Pages load these modules with same-directory relative paths.
- The complete `src/` tree is copied to `_site/src/`. The HLS Lab imports playback, provider-health, STX contracts, workspace repository, and provider registry modules from this tree; copying only a hand-picked subset leaves the application partially initialized.
- `connectivity/core.js` is published at `/connectivity/core.js` for the Probe receiver adapter.
- HTML build identity placeholders are replaced before publication.

The Pages build command includes existence checks for the Investigation Lab page, provider profile page, playlist inspector, core playback assets, provider-health assets, and STX persistence/registry modules. A successful deploy must therefore prove these files were staged, not merely that the root index exists.

The HLS Lab navigation exposes a dedicated **Provider Workspace** page. It reads provider records from the existing IndexedDB workspace repository, supports workspace selection, search, confidence filtering, and opens each provider's full profile. It does not duplicate or rewrite provider records.

Provider cards in the HLS Lab expose an explicit **Open full provider profile** link. Each link carries the current workspace ID and provider record ID, and returns to the originating Lab URL.

The standalone Investigation Lab is linked from the HLS Lab navigation and remains a separate evidence-capture workspace. Its records and original evidence are not replaced by the provider profile view.


## Provider Profile investigation experience

The individual Provider Profile is an investigation workspace, not a chronological dump. Its request intelligence view ranks captured requests using explicit evidence signals: playlist/master and media traffic, resolver/API role, authentication and HTTP failures, traffic classification, and classifier confidence. The ranking is a triage heuristic, not a claim that a request is malicious or definitively required for playback. Investigators can search, filter by category, and sort by importance, time, status, or host.

Request details remain expandable and omit query values, body content, and credential-like fields. Site relationships are rendered as distinct evidence-backed edges instead of a long concatenated paragraph. Endpoint inventory is ordered to surface playlist, resolver, and media paths ahead of routine endpoints. Low-confidence and unknown observations remain available for investigation.


## Cross-browser preview reliability

- Preview HTML and JavaScript are served with revalidation headers so branch deployments do not leave browsers running mismatched stale assets.
- The Lab loads a browser-compatibility diagnostic before application scripts. It reports missing required APIs, blocked storage, failed script loads, and runtime errors in the page rather than failing silently.
- ArtPlayer and hls.js have an alternate CDN fallback. Probe pairing uses a guarded session-storage adapter with an in-memory fallback, and evidence fingerprints retain deterministic behavior when Web Crypto or TextEncoder is unavailable.
- The STX feature branch is deployed as a Pages preview only; this does not change the production branch or production deployment.
