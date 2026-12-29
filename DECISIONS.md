# Project Decisions

This file records durable decisions and the reasons behind them. Add new entries rather than silently rewriting history.

## 2026-12-28 — Keep Anixio inspection POC isolated

Decision: Continue Anixio request-chain investigation in `feat/android-webview-response-probe`, through draft PR #36, based on `feat/android-webview-bridge-poc`.

Reason: The lightweight Android WebView is a focused way to observe browser request/response behavior without pulling desktop-browser complexity into the initial proof of concept. Keep it separate from production playback-engine changes until feasibility is established.

## 2026-12-28 — Consolidate before expanding capture scope

Decision: Maintain a project status file, decision log, and evidence-based checkpoint documents. Do not start a new experiment until the current milestone's verified results and next unknowns are recorded.

Reason: Parallel/branched conversations create continuity risk. GitHub documentation and Git history must be the durable source of truth; chat is a working session.

## 2026-12-28 — Preserve two distinct export modes

Decision:
- Compact filtered export is for metadata-oriented diagnosis and omits large response bodies when compact mode is enabled.
- Full HLS export is for detailed playlist inspection and retains response bodies, chunked for clipboard transport.

Reason: These modes serve different tasks. Compact export prevents oversized clipboard payloads; full HLS export preserves evidence needed for playlist analysis.

## 2026-12-28 — Validate before implementation

Decision: Test the riskiest unknown with a small, time-boxed experiment before spending significant time implementing around an assumption.

Reason: Prefer evidence-led progress and explicit go / change approach / park decisions.
