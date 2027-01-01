# Provider-independent playback position

The Stream Orchestrator emits `detail.sessionId`, a stable identity derived from AniList ID, MAL ID, or normalized title plus season and episode. Pass it to every Playback SDK load:

```js
playback.load(sources, {
  startTime: detail.resumeAt || 0,
  sessionId: detail.sessionId
});
```

The Playback SDK stores timestamp and duration under a media/episode-scoped browser-storage key. The key is independent of the provider and stream URL, so the same session survives provider fallback and fresh source resolution. The SDK periodically saves progress and saves again on pause, page hide and teardown. It restores after media metadata is available and the target lies within the seekable range. Sessions expire after 30 days by default and are cleared when playback reaches 92% completion.

Do not store expiring provider URLs in the playback session. The consumer remains responsible for supplying the same stable session ID after reload and for keeping season/episode identity aligned with its catalogue route.
