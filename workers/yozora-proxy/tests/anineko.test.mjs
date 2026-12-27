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
