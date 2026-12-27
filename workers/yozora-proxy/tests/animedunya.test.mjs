import test from "node:test";
import assert from "node:assert/strict";
import { resolveAnimeDunya } from "../src/animedunya.mjs";

function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  return Promise.resolve().then(run).finally(() => { globalThis.fetch = original; });
}

test("AnimeDunya resolves a supplied MAL ID to a direct HLS source without calling AniList", async () => {
  await withFetch(async (input, init) => {
    const url = new URL(input);
    if (url.hostname === "graphql.anilist.co") throw new Error("AnimeDunya must not call AniList");
    if (url.pathname === "/en/anime/52991") {
      return new Response('<script>const data = {"episodes":[{"episodeNumber":1}]};</script>', { status: 200 });
    }
    if (url.pathname === "/en/play/52991/1") {
      return new Response('<script>const data = {"stream":{"source":"https://fs2c.anime-dunya.com/files/master.m3u8","subtitles":[{"src":"https://fs2c.anime-dunya.com/sub/en.vtt","label":"English","srclang":"en","default":true}]}};</script>', { status: 200 });
    }
    throw new Error("Unexpected AnimeDunya request " + url.href);
  }, async () => {
    const result = await resolveAnimeDunya({ anilistId: 154587, malId: 52991, ep: 1, type: "sub" });
    assert.equal(result.provider, "AnimeDunya");
    assert.equal(result.available, true);
    assert.equal(result.sources[0].type, "hls");
    assert.equal(result.sources[0].url, "https://fs2c.anime-dunya.com/files/master.m3u8");
    assert.equal(result.sources[0].subtitles[0].label, "English");
  });
});

test("AnimeDunya reports a missing episode separately", async () => {
  await withFetch(async (input, init) => {
    const url = new URL(input);
    if (url.hostname === "graphql.anilist.co") throw new Error("AnimeDunya must not call AniList");
    if (url.pathname === "/en/anime/52991") return new Response('<script>const data = {"episodes":[]};</script>');
    throw new Error("Unexpected request " + url.href);
  }, async () => {
    const result = await resolveAnimeDunya({ anilistId: 154587, malId: 52991, ep: 3 });
    assert.equal(result.found, true);
    assert.equal(result.available, false);
    assert.equal(result.reason, "episode_not_found");
  });
});

test("AnimeDunya reports safe episode schema diagnostics when the requested episode is absent", async () => {
  await withFetch(async input => {
    const url = new URL(input);
    if (url.pathname === "/en/anime/269") {
      return new Response('<script>const data = {"episodes":[{"episode":1,"id":"episode-1","sources":[]} ]};</script>');
    }
    throw new Error("Unexpected request " + url.href);
  }, async () => {
    const result = await resolveAnimeDunya({ malId: 269, ep: 2, type: "sub" });
    assert.equal(result.available, false);
    assert.equal(result.reason, "episode_not_found");
    assert.equal(result.diagnostics.episodesArrayFound, true);
    assert.equal(result.diagnostics.episodesParseSucceeded, true);
    assert.equal(result.diagnostics.extractedEpisodeCount, 1);
    assert.deepEqual(result.diagnostics.firstEpisodeKeys, ["episode", "id", "sources"]);
    assert.equal(result.diagnostics.episodeSamples[0].episodeNumber, 1);
    assert.equal(result.diagnostics.episodeSamples[0].streamIdPresent, false);
  });
});

test("AnimeDunya rejects Dub without network requests", async () => {
  await withFetch(async () => { throw new Error("fetch should not be called"); }, async () => {
    await assert.rejects(resolveAnimeDunya({ anilistId: 154587, ep: 1, type: "dub" }), /Sub only/);
  });
});

test("AnimeDunya requires a pre-resolved MAL ID and never calls AniList", async () => {
  await withFetch(async () => { throw new Error("No upstream request should occur"); }, async () => {
    await assert.rejects(
      resolveAnimeDunya({ anilistId: 154587, ep: 1, type: "sub" }),
      error => error.status === 422 && /requires a MAL ID/.test(error.message)
    );
  });
});

test("AnimeDunya resolves escaped Next.js episode and player payloads through shared extraction", async () => {
  await withFetch(async input => {
    const url = new URL(input);
    if (url.pathname === "/en/anime/52991") {
      return new Response(String.raw`<script>self.__next_f.push(["1","{\"episodes\":[{\"episodeNumber\":1}]}"])</script>`, { status:200 });
    }
    if (url.pathname === "/en/play/52991/1") {
      return new Response(String.raw`<script>self.__next_f.push(["1","{\"stream\":{\"source\":\"https://fs2c.anime-dunya.com/files/master.m3u8\",\"subtitles\":[{\"src\":\"https://fs2c.anime-dunya.com/en.vtt\",\"label\":\"English\",\"srclang\":\"en\"}]}}"])</script>`, { status:200 });
    }
    throw new Error("Unexpected AnimeDunya request " + url.href);
  }, async () => {
    const result = await resolveAnimeDunya({ malId:52991, ep:1, type:"sub" });
    assert.equal(result.available, true);
    assert.equal(result.sources[0].url, "https://fs2c.anime-dunya.com/files/master.m3u8");
    assert.equal(result.sources[0].subtitles[0].srclang, "en");
    assert.deepEqual(result.diagnostics.stages.map(stage => [stage.name, stage.status]), [
      ["series_page_fetch","success"],
      ["episode_data_extraction","success"],
      ["watch_page_fetch","success"],
      ["stream_object_extraction","success"],
      ["subtitle_normalization","success"],
      ["source_validation","success"]
    ]);
  });
});
