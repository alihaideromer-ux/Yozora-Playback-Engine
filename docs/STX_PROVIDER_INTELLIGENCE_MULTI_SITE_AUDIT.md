# Provider Intelligence Audit — Multi-Site Evidence Collection

Updated: 2027-01-01

## Status

**Provisional observations recorded. Final assessment and intelligence-rule changes are deferred until comparable evidence has been collected from multiple sites.**

This document records the current Anikura profile review and defines the evidence needed for a cross-site assessment. It is an investigation record, not a final verdict on the classifier or provider architecture.

Do not tune provider classification, confidence thresholds, endpoint grouping, request importance weights, or dependency inference solely to make the current Anikura screen look correct. Preserve current observations and gather a broader sample first, unless a separate correctness or data-loss defect is independently demonstrated.

## Current sample: Anikura

Source: user-provided screen recording of the current Provider Profile page, captured 2027-01-01.

Visible profile summary:
- Provider/site: `anikura.club`
- Observed requests: **142**
- Observed endpoints: **61**
- Playlist responses: **0**
- Playlist variants: **0**
- Request Intelligence result count: **0 / 0**, with a message indicating no linked request records were found.

Visible endpoint inventory includes paths such as:
- `/api/watch/streams`
- `/api/stream/v/...`
- Other API routes and observed request paths.

The recording also shows repeated analysis output reporting no playback requests and no response resources, while the endpoint inventory contains observed request paths.

## Findings from this sample

### Confirmed UI observations

1. The profile overview and endpoint inventory display a non-empty request/endpoint dataset.
2. The Request Intelligence panel displays an empty linked request result set.
3. The current analysis output reports zero playlist responses and zero variants.
4. The profile confidence presentation is not internally easy to interpret: the visible role classification describes a streaming-provider role with high confidence, while the overall profile confidence is Low and playlist structure is unknown.
5. The visible `/api/stream/v/...` paths are candidates for investigation; their names alone do not establish that they deliver media.

### Suspected issues — not yet root-caused

1. **Request Intelligence linkage mismatch:** Request Intelligence may be reading a different record set, workspace/provider key, or relationship than the endpoint inventory. The recording does not identify which.
2. **Classification coverage:** Some API/resolver requests may not enter deeper playback analysis even when the profile considers them provider candidates.
3. **Confidence semantics:** Role confidence and overall provider confidence may represent different things, but the UI does not make that distinction sufficiently clear.
4. **Endpoint identity normalization:** Dynamic path components may inflate endpoint counts if endpoints are grouped by raw path.
5. **Importance ranking:** Current request ordering may rely on heuristic category/status weighting rather than observed playback dependency evidence.

These are investigation hypotheses, not confirmed implementation defects.

## Current interpretation

The Anikura sample demonstrates that request/endpoint observations are visible in the profile. It does **not** yet demonstrate that the system has reconstructed Anikura's playback architecture.

In particular, zero playlist responses and zero variants mean that an HLS playlist hierarchy has not been established from the visible sample. This does not prove that the site does not use HLS; the capture may be incomplete, may cover a non-playback phase, or may use another delivery pattern.

The empty Request Intelligence result alongside a populated endpoint inventory is the first issue to investigate when underlying records become available. Resolve evidence linkage before drawing conclusions from the current empty request view.

## Multi-site collection plan

Collect comparable captures from multiple sites before finalizing the intelligence model. For each site, aim to capture the same user journey:

1. Open the site and identify the selected title/episode.
2. Start playback and allow the initial resolution sequence to complete.
3. Observe playback long enough to capture recurring media requests.
4. If available, seek once or change episode to expose additional playlist/resolver behavior.
5. Preserve the capture's workspace, provider, request, response-resource, finding, playlist, and analysis relationships.

Record the following for every site:

- Site/provider identity and capture date.
- Capture scenario, selected title/episode, and whether playback visibly started.
- Total request records and unique/normalized endpoint groups.
- Request Intelligence linked-record count.
- Traffic-class counts, including playback, advertising, page infrastructure, and unknown.
- Provider-candidate count and the evidence/reason for each candidate.
- Response-resource count and available response content types.
- Playlist response count, parse count, master/media playlist distinction, variants, and declared dependencies.
- Media segment, initialization segment, encryption-key, audio, and subtitle observations where present.
- Resolver/API requests and their response status/content type.
- HTTP errors and whether they are connected to a playback attempt.
- Confidence values with the exact meaning and evidence basis used by the UI.
- Whether the visible request list, endpoint inventory, findings, and architecture view agree on record counts and identity.

Use the same capture procedure across sites where possible. Mark unavailable evidence as unavailable; do not convert absence in one capture into proof that a site does not use a particular technology.

## Cross-site questions for the final review

After several sites have been collected, compare the evidence to determine:

1. Whether Request Intelligence linkage mismatches are isolated or systematic.
2. Whether traffic classification correctly separates playback, resolver/control-plane, subtitles/audio, advertising, page infrastructure, and unknown traffic.
3. Whether provider-candidate creation is sufficiently evidence-based and avoids treating generic API paths as confirmed streaming providers.
4. Whether endpoint normalization groups dynamic IDs without merging genuinely different endpoints.
5. Whether request importance ranking follows observed playback dependencies and outcomes rather than URL naming alone.
6. Whether playlist-declared dependencies are clearly distinguished from merely adjacent observed requests.
7. Whether role confidence, evidence confidence, and architecture confidence are distinct and understandable.
8. Whether findings include relevant resolver/API failures as well as media-delivery failures.
9. Whether the profile's overview, Request Intelligence, endpoint inventory, findings, and architecture views are consistent.

## Decision gate

**Do not finalize the provider-intelligence design or apply broad classifier/ranking changes until the multi-site sample has been reviewed.**

At the decision gate:
- Separate cross-site patterns from site-specific behavior.
- Identify confirmed defects independently from heuristic improvements.
- Prioritize data integrity and record linkage before ranking refinements.
- Propose changes with regression fixtures derived from multiple sites.
- Preserve unknown and low-confidence evidence rather than discarding it.
- Re-run the same comparison against all collected site fixtures after any change.

A narrowly scoped fix may proceed earlier only when a reproducible defect (for example, a broken record relationship or data loss) is independently demonstrated. Record the evidence and scope of that fix without treating it as final classifier tuning.

## Evidence limitations

This review is based on the visible UI in the supplied recording. It does not include the underlying browser IndexedDB records, raw request/response bodies, or a complete export of the Anikura workspace. Therefore:
- The individual 142 requests have not been independently audited.
- The 61 endpoint groups have not been checked against raw URLs and request identities.
- The Request Intelligence linkage mismatch has not been root-caused.
- No claim is made that the site's actual playback stack is or is not HLS.

The next evidence artifact should be a safe Provider Audit Bundle containing the provider record and linked request/resource/finding/playlist/analysis records, with credentials, signed query values, and sensitive payload values redacted while preserving stable record IDs and relationships.

## Change control

This document records the audit state and collection protocol only. It does not authorize changes to Android Probe, the connectivity engine, production deployments, merges, or broad provider-intelligence rules.
