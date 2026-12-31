# Project Decisions

This file records durable decisions and the reasons behind them. Add new entries rather than silently rewriting history.

## 2026-12-30 — Evolve Android probe into a purpose-built browser

Decision:
- Treat the Android application as a purpose-built browser for Yozora streaming investigation, not a generic browser overloaded with permanently visible diagnostic controls.
- Keep the default browsing surface minimal and content-first.
- Put detailed Network, Provider, HLS, Playback, and Evidence tools in a dedicated contextual investigation workspace.
- Capture locally and automatically during active browsing sessions; STX connectivity is optional and must not determine whether evidence is collected.
- Do not autoplay a hard-coded episode on app launch.

Reason: The tool must be usable as a browser in its own right while retaining specialized investigation depth. A clean main surface reduces friction; contextual tools preserve capability without competing with the page.

## 2026-12-30 — Minimal browser surface with contextual inspection

Decision:
- Launch into a neutral browser start surface, never a hard-coded episode.
- Support general HTTP/HTTPS navigation and search in the main browser.
- Keep the main screen to address/navigation controls, a compact capture/sync indicator, and one Inspect entry point.
- Place capture filters, event timeline, export actions, and STX pairing/sync in the contextual Inspect workspace.

Reason: The application must function as a browser in its own right while retaining specialist investigation tools without controls competing with page content.

## 2026-12-30 — Durable, acknowledgement-aware evidence delivery

Decision:
- Persist captured events locally before treating them as safely queued.
- Give events and upload batches stable identifiers.
- Retain events until the receiver confirms acceptance.
- Validate accepted counts and use receiver-side idempotency/deduplication so retries after lost responses do not create duplicate evidence.
- Preserve queued events across app process death and device restart.

Reason: The current in-memory queue can lose evidence on process death, and the current sender removes a batch after any 2xx response without validating the accepted count. Reliable investigation requires a traceable capture-to-Lab delivery chain.

## 2026-12-30 — Workspace-scoped STX idempotency receipts

Decision:
- Scope stable batch receipts to the STX workspace rather than the temporary pairing key.
- Retain compact receipts after the Lab inbox item is acknowledged so a retry after a lost response cannot recreate the inbox item.
- Reject reuse of a batch ID with different normalized event content.
- Keep the receiver changes in the separate draft STX workstream and preview-only until reviewed.

Reason: Pairing keys expire and can be renewed, while local pending batches can outlive a pairing session. Deduplication must survive both Lab acknowledgement and re-pairing.

## 2026-12-30 — Retain accepted probe evidence for Lab import

Decision:
- Keep unacknowledged STX Lab inbox batches for 30 days.
- Retain the smaller workspace-scoped idempotency receipt beyond inbox acknowledgement so a late client retry cannot recreate an already imported batch.

Reason: The mobile client can safely delete its local batch after the receiver accepts it only if the Lab inbox remains available long enough for import. A one-hour inbox expiry left a loss window between upload and Lab review.

## 2026-12-30 — Keep browser evolution bounded and isolated

Decision:
- Track the work through the committed [Android Probe Browser Foundation Plan](docs/android-probe-browser-foundation-plan.md).
- M1 combines a clean minimal browser foundation with durable capture integrity.
- Keep the existing Android POC draft PR unmerged until its branch divergence, build baseline, and intended review boundary are resolved.
- Coordinate any STX receiver changes through the separate STX workstream; do not change production Worker, playback engine, provider behavior, or production storage as part of this work.

Reason: The browser and capture pipeline are connected foundations, while STX receiver changes have a separate ownership/review boundary. A bounded milestone prevents scope expansion and protects known-good playback behavior.

## 2026-12-28 — Keep Anixio inspection POC isolated

Decision: Continue Anixio request-chain investigation in `feat/android-webview-response-probe`, through draft PR #36, based on `feat/android-webview-bridge-poc`.

Reason: The lightweight Android WebView is a focused way to observe browser request/response behavior without pulling desktop-browser complexity into the initial proof of concept. Keep it separate from production playback-engine changes until feasibility is established.

## 2026-12-28 — Consolidate before expanding capture scope

Decision: Maintain a project status file, decision log, and evidence-based checkpoint documents. Do not start a new experiment until the current milestone's verified results and next unknowns are recorded.

Reason: Parallel/branched conversations create continuity risk. GitHub documentation and Git history must be the durable source of truth; chat is a working session and must not be the only place where decisions or test results exist.

## 2026-12-28 — Preserve two distinct export modes

Decision:
- Compact filtered export is for metadata-oriented diagnosis and omits large response bodies when compact mode is enabled.
- Full HLS export is for detailed playlist inspection and retains response bodies, chunked for clipboard transport.

Reason: These modes serve different tasks. Compact export prevents oversized clipboard payloads; full HLS export preserves evidence needed for playlist analysis.

## 2026-12-28 — Validate before implementation

Decision: Test the riskiest unknown with a small, time-boxed experiment before spending significant time implementing around an assumption.

Reason: Prefer evidence-led progress and explicit go / change approach / park decisions.


## 2026-12-31 — M2 contextual investigation workspace

Decision:
- Evolve the existing Inspect panel into five focused views: Network, Provider, HLS, Playback, and Evidence.
- Build each view from the existing captured event model; clearly distinguish observed evidence from inferred or unknown classifications.
- Keep capture, SQLite persistence, STX delivery, and export semantics unchanged during the workspace refactor.
- Keep the browser surface minimal and defer combined device/export regression testing until after M2 implementation, as agreed for this workstream.

Reason: The existing flat Inspect panel exposes the right foundational capabilities but mixes unrelated tasks in one long screen. Task-oriented views improve investigation flow without expanding capture scope or risking the known-good browser and delivery pipeline.


## 2026-12-31 — M3 begins with a two-WebView feasibility gate

Decision:
- Select multiple live tabs as the first M3 candidate because the repeated investigation workflow needs separate page/provider contexts while navigating, inspecting, reproducing, and diagnosing.
- Before building tab UI, run a bounded two-WebView feasibility test for state preservation, per-tab capture attribution, and hidden-WebView lifecycle behavior.
- Use GO / CHANGE / PARK based on observed evidence; do not expand into bookmarks, downloads, history management, or session restore as part of this first gate.
- Keep the browser surface minimal and keep diagnostic controls inside Inspect.
- Carry remaining M1/M2 regression checks into final verification rather than blocking M3 discovery.

Reason: The current app has one WebView. The riskiest assumption for tabs is not drawing a tab bar; it is preserving live page state and cleanly attributing evidence while multiple WebViews coexist.
