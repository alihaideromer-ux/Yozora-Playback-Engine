import test from "node:test";
import assert from "node:assert/strict";
import { fetchUpstream, validateUrl } from "../src/index.js";

const env = { ALLOWED_HOSTS: "" };

test("validates only the exact AnimeGG Vidcache host and custom-port pairs", () => {
  assert.equal(validateUrl("https://vidcache.net:8161/a/video.mp4", env).port, "8161");
  assert.equal(validateUrl("https://s113.vidcache.net:8166/play/a/video.mp4", env).port, "8166");
  assert.throws(() => validateUrl("https://vidcache.net:8166/a/video.mp4", env), /Non-standard ports/);
  assert.throws(() => validateUrl("https://s113.vidcache.net:8161/a/video.mp4", env), /Non-standard ports/);
  assert.throws(() => validateUrl("https://evil.example:8161/a/video.mp4", env), /Non-standard ports/);
});

test("follows AnimeGG's two Vidcache redirects and preserves Range and Referer", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const start = "https://www.animegg.org/play/8288/video.mp4?for=episode-token";
  const hop = "https://vidcache.net:8161/a/video.mp4";
  const final = "https://s113.vidcache.net:8166/play/a/video.mp4?&cid=1240344";
  globalThis.fetch = async (url, options) => {
    const target = String(url);
    calls.push({ url: target, range: options.headers.get("Range"), referer: options.headers.get("Referer") });
    if (target === start) return new Response(null, { status: 302, headers: { Location: hop } });
    if (target === hop) return new Response(null, { status: 302, headers: { Location: final } });
    if (target === final) return new Response("partial-media", {
      status: 206,
      headers: { "Content-Type": "video/mp4", "Content-Range": "bytes 0-12/13", "Accept-Ranges": "bytes" }
    });
    throw new Error("Unexpected upstream URL: " + target);
  };
  try {
    const response = await fetchUpstream(start, "https://www.animegg.org/", "bytes=0-", env);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("Content-Range"), "bytes 0-12/13");
    assert.equal(response.headers.get("Accept-Ranges"), "bytes");
    const profile = JSON.parse(response.headers.get("X-Yozora-Upstream-Request-Profile"));
    assert.equal(profile.method, "GET");
    assert.equal(profile.url, "https://s113.vidcache.net:8166/play/a/video.mp4");
    assert.equal(profile.headers.referer, "https://www.animegg.org/");
    assert.equal(profile.headers.range, "bytes=0-");
    assert.equal(profile.headers.accept, "*/*");
    assert.match(profile.headers["user-agent"], /Chrome\/131/);
    assert.equal(await response.text(), "partial-media");
    assert.deepEqual(calls.map(item => item.url), [start, hop, final]);
    for (const call of calls) {
      assert.equal(call.range, "bytes=0-");
      assert.equal(call.referer, "https://www.animegg.org/");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
