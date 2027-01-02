import test from "node:test";
import assert from "node:assert/strict";
import { resolveMegaVid } from "../src/megavid.mjs";

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const signedSource = "https://cdn.anihoshi.tv/55/1/sub/video.mp4?exp=1798833709&sig=fixture-signature";

test("MegaVid resolves a signed MP4 from the AniList-ID source API and preserves tracks", async () => {
  const calls = [];
  const fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return response({
      status: "ok", type: "mp4", source: signedSource,
      hoshi: true, mega: true, animex: false, providers: [],
      chapters: [{ type: "intro", start: 10, end: 90 }, { type: "outro", start: 1200, end: 1290 }],
      tracks: [{ file: "https://megavid.buzz/subtitles/en.vtt", label: "English", lang: "en", default: true }]
    });
  };
  const result = await resolveMegaVid({ anilistId: 21, ep: 1, type: "sub" }, { fetch });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://megavid.buzz/ani/21/1/sub/source?refresh=1");
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[0].options.headers.Accept, "application/json");
  assert.equal(result.sources[0].type, "mp4");
  assert.equal(result.sources[0].isM3U8, false);
  assert.equal(result.sources[0].referer, "https://megavid.buzz/");
  assert.deepEqual(result.sources[0].intro, { start: 10, end: 90 });
  assert.deepEqual(result.sources[0].outro, { start: 1200, end: 1290 });
  assert.equal(result.subtitles[0].label, "English");
  assert.equal(result.subtitles[0].srclang, "en");
  assert.equal(result.subtitles[0].default, true);
  assert.equal(result.diagnostics.sourceFlags.hoshi, true);
});

test("MegaVid builds the Dub endpoint from the requested audio mode", async () => {
  let requested = "";
  const fetch = async url => {
    requested = url;
    return response({ status: "ok", type: "mp4", source: signedSource, tracks: [] });
  };
  await resolveMegaVid({ anilistId: "21", ep: "2", type: "dub" }, { fetch });
  assert.equal(requested, "https://megavid.buzz/ani/21/2/dub/source?refresh=1");
});

test("MegaVid rejects invalid identities before making a request", async () => {
  let called = false;
  await assert.rejects(() => resolveMegaVid({ anilistId: "0", ep: 1 }, { fetch: async () => { called = true; } }), /valid AniList ID/);
  await assert.rejects(() => resolveMegaVid({ anilistId: 21, ep: 0 }, { fetch: async () => { called = true; } }), /valid episode number/);
  assert.equal(called, false);
});

test("MegaVid rejects non-MP4, unsigned and unobserved media hosts", async () => {
  for (const source of [
    "https://evil.example/video.mp4?exp=1&sig=x",
    "https://cdn.anihoshi.tv/video.m3u8?exp=1&sig=x",
    "https://cdn.anihoshi.tv/video.mp4?exp=1",
    "http://cdn.anihoshi.tv/video.mp4?exp=1&sig=x"
  ]) {
    await assert.rejects(() => resolveMegaVid({ anilistId: 21, ep: 1 }, {
      fetch: async () => response({ status: "ok", type: "mp4", source, tracks: [] })
    }), /MegaVid returned a media URL/);
  }
});

test("MegaVid reports source API errors without exposing signed media URLs", async () => {
  await assert.rejects(() => resolveMegaVid({ anilistId: 21, ep: 1 }, {
    fetch: async () => response({ status: "error" })
  }), /did not resolve this episode/);
});
