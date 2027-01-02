import test from "node:test";
import assert from "node:assert/strict";
import { resolveFlixCloud } from "../src/flixcloud.mjs";

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => String(body), json: async () => body };
}

test("FlixCloud resolves HLS, subtitles and intro/outro chapters", async () => {
  const calls = [];
  const html = '<script>type: "data", data: {id: "abc", subtitles: [{url: "https://subs.example/en.vtt", language: "English"}]}, uses: []</script> intro_chapter:{start:90,end:110} outro_chapter:{start:1200,end:1320}';
  const fetch = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.startsWith("https://flixcloud.cc/e/abc")) return response(html);
    if (url.includes("dec-flixcloud?type=token")) return response({ status: 200, result: { token: "tok", context: { seed: "ctx" } } });
    if (url.includes("/api/m3u8/tok")) return response({ encrypted: "blob" });
    if (url.includes("dec-flixcloud?type=stream")) return response({ status: 200, result: { stream: "https://cdn.example/encrypted.m3u8", context: { w_payload: "payload" } } });
    throw new Error("Unexpected URL " + url);
  };
  const embedUrl = "https://flixcloud.cc/e/abc?v=2&autoPlay=true&skI=false&skO=false&project_r_ts=1798827976542";
  const result = await resolveFlixCloud({ embedUrl }, { fetch });
  assert.equal(result.sources[0].type, "hls");
  assert.equal(result.subtitles[0].label, "English");
  assert.deepEqual(result.intro, { start: 90, end: 110 });
  assert.deepEqual(result.outro, { start: 1200, end: 1320 });
  assert.ok(result.sources[0].url.includes("/parse-flixcloud?"));
  assert.ok(result.sources[0].url.includes("w_payload"));
  assert.equal(result.sources[0].referer, embedUrl);
  const mediaCall = calls.find(call => call.url.includes("/api/m3u8/tok"));
  assert.equal(mediaCall.options.headers.Referer, embedUrl);
});

test("FlixCloud rejects unrelated embed hosts before fetching", async () => {
  let called = false;
  await assert.rejects(() => resolveFlixCloud({ embedUrl: "https://evil.example/embed" }, { fetch: async () => { called = true; } }), /not a supported FlixCloud host/);
  assert.equal(called, false);
});
