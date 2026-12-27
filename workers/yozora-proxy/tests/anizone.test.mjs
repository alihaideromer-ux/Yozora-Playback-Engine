import test from "node:test";
import assert from "node:assert/strict";
import { resolveAniZone, searchAniZone } from "../src/anizone.mjs";

function encoded(value) {
  return JSON.stringify(value);
}
function htmlPage(items) {
  return '<meta name="csrf-token" content="csrf-test">' +
    '<div wire:snapshot="pages.anime-detail"></div>' +
    "<script>items: JSON.parse('" + encoded(items) + "'); nextCursor: 'cursor-1'; hasMore: false;</script>";
}
function playerPage(player) {
  return "<script>vidstackPlayer(JSON.parse('" + encoded(player) + "'));</script>";
}
function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  return Promise.resolve().then(run).finally(() => { globalThis.fetch = original; });
}

test("AniZone resolves a selected provider series to HLS and external subtitles", async () => {
  await withFetch(async input => {
    const url = new URL(input);
    if (url.pathname === "/anime/frieren") {
      return new Response(htmlPage([{ slug: "1", title_list: { "1": "Episode 1" }, videos_count: 1 }]), { status: 200 });
    }
    if (url.pathname === "/anime/frieren/1") {
      return new Response(playerPage({
        src: "https://anizone.to/media/master.m3u8",
        subtitles: [{ file: "https://anizone.to/subtitles/en.vtt", title: "English", language: "en" }]
      }), { status: 200 });
    }
    throw new Error("Unexpected AniZone request " + url.href);
  }, async () => {
    const result = await resolveAniZone({
      anilistId: 154587, title: "Frieren Beyond Journey End",
      providerId: "frieren", ep: 1, type: "sub"
    });
    assert.equal(result.provider, "AniZone");
    assert.equal(result.available, true);
    assert.equal(result.sources[0].url, "https://anizone.to/media/master.m3u8");
    assert.equal(result.sources[0].subtitles[0].label, "English");
    assert.equal(result.sources[0].referer, "https://anizone.to/");
    assert.equal(result.sources[0].type, "hls");
    assert.equal(result.sources[0].isM3U8, true);
    assert.equal(result.sources[0].server, "AniZone");
    assert.equal(result.sources[0].subtitles[0].srclang, "en");
  });
});

test("AniZone reports unavailable episodes and rejects Dub without fetching", async () => {
  await withFetch(async input => {
    const url = new URL(input);
    if (url.pathname === "/anime/frieren") {
      return new Response(htmlPage([{ slug: "1", title_list: { "1": "Episode 1" }, videos_count: 0 }]), { status: 200 });
    }
    throw new Error("Unexpected AniZone request " + url.href);
  }, async () => {
    const missing = await resolveAniZone({ title: "Frieren", providerId: "frieren", ep: 1, type: "sub" });
    assert.equal(missing.available, false);
    await assert.rejects(
      resolveAniZone({ title: "Frieren", providerId: "frieren", ep: 1, type: "dub" }),
      /Sub only/
    );
  });
});

test("AniZone title search returns provider-specific slug identities", async () => {
  await withFetch(async input => {
    const url = new URL(input);
    assert.equal(url.pathname, "/anime");
    assert.equal(url.searchParams.get("search"), "Frieren");
    const items = [{
      slug: "frieren", main_title: "Frieren",
      title_list: { "1": "Frieren Beyond Journey End" },
      episode_count: 28
    }];
    return new Response("<script>items: JSON.parse('" + encoded(items) + "');</script>", { status: 200 });
  }, async () => {
    const result = await searchAniZone("Frieren");
    assert.equal(result.results.length, 1);
    assert.equal(result.results[0].provider, "AniZone");
    assert.equal(result.results[0].providerId, "frieren");
  });
});
