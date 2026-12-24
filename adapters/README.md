# Project adapters

An adapter translates a project's catalogue and episode model into the SDK's source contract. Keep provider lookup and project-specific identity matching outside the playback core.

A normalized source has this shape:

```js
{
  url: "https://cdn.example/episode/master.m3u8",
  provider: "ExampleProvider",
  referer: "https://provider.example/",
  proxyBase: "https://your-worker.example/proxy/stream",
  subtitles: [{ url: "https://cdn.example/subtitles/en.vtt", lang: "English", srclang: "en" }]
}
```

Pass one source to `player.load(source)`, or an ordered array to `player.load(sources)` for automatic failover.
