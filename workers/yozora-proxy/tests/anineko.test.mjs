import test from "node:test";
import assert from "node:assert/strict";
import { searchAniNeko, resolveAniNeko } from "../src/anineko.mjs";

test("AniNeko short queries return an empty provider result without network access", async () => {
  const result = await searchAniNeko("a");
  assert.equal(result.provider, "AniNeko");
  assert.deepEqual(result.results, []);
});

test("AniNeko reports Dub as unsupported without attempting extraction", async () => {
  const result = await resolveAniNeko({ title: "One Piece", ep: 1, type: "dub" });
  assert.equal(result.provider, "AniNeko");
  assert.equal(result.found, true);
  assert.equal(result.available, false);
  assert.equal(result.reason, "dub_not_supported");
});

test("AniNeko rejects invalid episode numbers before network access", async () => {
  await assert.rejects(
    resolveAniNeko({ title: "One Piece", ep: 0, type: "sub" }),
    /valid episode number/
  );
});

test("AniNeko search parses a matching provider card", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    '<article class="nv-anime-card"><h3 class="nv-anime-title"><a href="/watch/one-piece" title="One Piece">One Piece</a></h3></article>',
    { status: 200, headers: { "Content-Type": "text/html" } }
  );
  try {
    const result = await searchAniNeko("One Piece");
    assert.equal(result.provider, "AniNeko");
    assert.equal(result.results.length, 1);
    assert.equal(result.results[0].title, "One Piece");
    assert.equal(result.results[0].providerId, "/watch/one-piece");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("AniNeko resolves direct media servers through shared source normalization", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(input);
    if (url.pathname === "/watch/one-piece") {
      return new Response('<article class="nv-info-episode-item"><a class="nv-info-episode-main" href="/watch/one-piece/ep-1"><strong>Episode 1</strong></a></article>', {status:200});
    }
    if (url.pathname === "/watch/one-piece/ep-1") {
      return new Response('<button class="nv-server-btn" data-video="https://cdn.example/master.m3u8">Main 1080p</button>', {status:200});
    }
    throw new Error("Unexpected AniNeko request " + url.href);
  };
  try {
    const result = await resolveAniNeko({title:"One Piece",providerId:"/watch/one-piece",ep:1,type:"sub"});
    assert.equal(result.available,true);
    assert.equal(result.sources.length,1);
    assert.equal(result.sources[0].type,"hls");
    assert.equal(result.sources[0].isM3U8,true);
    assert.equal(result.sources[0].provider,"AniNeko");
    assert.equal(result.sources[0].server,"Main 1080p");
  } finally { globalThis.fetch = originalFetch; }
});
