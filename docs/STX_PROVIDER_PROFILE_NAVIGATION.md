# Provider Profile Navigation and Request Workspace

## Purpose

The individual Provider Profile is an investigation workspace, not a single long report.

## View model

- Keep the provider identity and overview visible.
- Open the Requests view by default immediately below the overview.
- Use view-switching navigation for Requests, Endpoints & Identity, Playback Architecture, Learning, and Findings.
- Switching views changes visible panels in place. It must not use hash anchors or force the browser to scroll to a distant section.
- Keep the active view selected in the navigation.

## Request workspace

- Keep search, category filtering, and sort controls together above the result list.
- Default sort is importance, with newest observations as a deterministic tie-breaker.
- Support newest, oldest, HTTP status, and hostname sorting.
- Render at most 20 request cards per page. Previous/Next controls change pages without changing the active sort or filters.
- Search, category, and sort changes return to the first page.
- Keep request evidence expandable and preserve safe URL redaction. Never expose signed query values or arbitrary probe payloads.
- Pagination is presentation only: all stored request records remain available, and filters/sorts operate across the complete provider request set before the visible page is selected.

## Acceptance checks

1. Requests is the default active view on profile open.
2. Request Intelligence is the first investigation panel after the provider overview and navigation.
3. Selecting another navigation item switches views without hash navigation or forced anchor scrolling.
4. Returning to Requests preserves the request workspace and its controls.
5. A request result set larger than 20 is paginated; sorting and filtering operate across all matching records.
6. Changing a filter or sort resets pagination to page one.
7. Existing request prioritization and URL/payload privacy protections remain intact.

## Provider intelligence audit status

The current Anikura observations and the multi-site evidence collection/decision gate are recorded in [Provider Intelligence Audit — Multi-Site Evidence Collection](STX_PROVIDER_INTELLIGENCE_MULTI_SITE_AUDIT.md).

Treat the Anikura findings as provisional. Do not finalize provider-intelligence rules or make broad classification/ranking changes until comparable captures from multiple sites have been collected and reviewed. A reproducible data-integrity or record-linkage defect may be fixed independently with a narrowly scoped regression test.
