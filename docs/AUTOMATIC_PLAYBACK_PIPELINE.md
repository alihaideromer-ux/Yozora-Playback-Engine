# Default automatic playback pipeline

**Status:** Implemented on the shared Stream Orchestrator and Watch Runtime feature branch  
**Owner:** Yozora Playback Engine  
**Scope:** Every consumer that uses the shared Stream Orchestrator or Watch Runtime

## Decision

Playback from a title is a shared engine responsibility. Consumer applications should not rebuild discovery, identity selection, provider mapping, fallback, or source handoff independently.

The default public entry point is:

```js
await stream.play(title, { episode: 1, season: 1, mode: "sub" });
```

The Watch Runtime exposes the same path through `runtime.play(title)`. Its built-in startup search and search UI use automatic playback by default.

## Shared sequence

1. **Discover** — query streaming catalogues and identity sources concurrently.
2. **Match** — normalize aliases, deduplicate results, and combine available AniList/MAL and provider-specific identities.
3. **Select** — automatically select only a high-confidence, unambiguous identity.
4. **Project identity** — pass the identifiers and provider-specific IDs required by each provider adapter.
5. **Resolve** — attempt configured providers in shared priority order, respecting provider capabilities and health.
6. **Fallback** — continue to the next eligible provider when a provider cannot resolve the requested episode.
7. **Normalize and hand off** — publish normalized source candidates to the shared Playback SDK.
8. **Diagnose** — retain structured stage logs, provider health, source health, and playback outcome feedback.

Provider adapters remain responsible for provider-specific extraction. The common lifecycle belongs to Yozora.

## Ambiguity and failure behaviour

- A strong, unambiguous title match proceeds automatically.
- Ambiguous or weak matches return `needsSelection: true` and candidate results. The engine does not guess.
- A title with no usable matches returns discovery results/failures without starting provider resolution.
- Provider failures use the existing capability checks, health circuit breaker, and fallback sequence.
- A source candidate is not proof of successful playback. Consumers continue reporting playback success/failure so provider and source health can learn from real player outcomes.

## API contract

### Stream Orchestrator

`stream.play(title, options)` performs discovery and resolution in one operation.

Supported options:
- `episode`: requested episode number.
- `season`: requested season number.
- `mode`: `sub` or `dub`.
- `provider`: optional catalogue discovery filter; provider fallback remains engine-owned.

The result includes:
- `selected`: selected title identity when confidence is sufficient.
- `discovery`: discovery result and diagnostics.
- `needsSelection`: whether a user must confirm among candidate titles.
- `resolution`: provider resolution result.
- `provider` and `sources`: normalized source result when available.
- `error` or `stale`: failure or superseded-operation state.

### Watch Runtime

- `runtime.play(title, options)` delegates to the shared pipeline and returns a safe summary without exposing signed source URLs or provider-internal IDs.
- Runtime startup automatically plays the host context title unless `autoSearch:false` is explicitly supplied.
- The built-in Search action uses `runtime.play()`.
- `runtime.search()` remains available for deliberate discovery-only workflows.
- `runtime.selectResult(index)` followed by `runtime.resolve()` remains available for explicit user-selected flows.

## Consumer responsibility

Consumer applications provide title/episode context, worker configuration, playback preferences, and their own catalogue/watch UI. They do not implement or duplicate the shared discovery-to-resolution sequence.

## Acceptance criteria

- [x] A single Stream Orchestrator method owns title discovery through source handoff.
- [x] Automatic selection is confidence-gated; ambiguous results require confirmation.
- [x] Watch Runtime exposes the same operation.
- [x] Runtime startup and built-in search use automatic playback by default.
- [x] Host-facing Runtime results do not expose signed source URLs.
- [x] Full regression suite passes on Node 13.14.0 and Node 22 (GitHub Actions run 53286429740).
- [ ] Preview/browser acceptance confirms automatic startup, search, ambiguity handling, provider fallback, and player handoff.
- [x] Homepage consumer code now calls the same `stream.play()` API on the active homepage feature branch; preview/browser acceptance remains pending.
- [ ] Tsukiro integration is verified through its existing Runtime contract; no separate resolver is introduced.

## Boundaries

This feature branch does not merge into the canonical Runtime line, publish a Runtime release, deploy Workers, promote production, or modify the Tsukiro Watch Page. Those remain separate acceptance and authorization steps.
