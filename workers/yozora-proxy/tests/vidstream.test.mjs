import test from "node:test";
import assert from "node:assert/strict";
import { resolveVidstream } from "../src/vidstream.mjs";

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => String(body), json: async () => body };
}

test("Vidstream extracts legacy AJAX primary and backup sources", async () => {
  const calls = [];
  const fetch = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === "https://gogo-stream.com/streaming.php?id=abc") return response('<input type="hidden" id="id" value="MTEy"><input type="hidden" id="title" value="Example+Title"><input type="hidden" id="typesub" value="SUB">');
    if (url.startsWith("https://gogo-stream.com/ajax.php")) return response({
      source: [{ file: "https://cdn.example/master.m3u8", label: "720p" }],
      source_bk: [{ file: "https://backup.example/video.mp4", label: "480p" }]
    });
    throw new Error("Unexpected URL " + url);
  };
  const result = await resolveVidstream({ embedUrl: "https://gogo-stream.com/streaming.php?id=abc" }, { fetch });
  assert.equal(result.sources.length, 2);
  assert.equal(result.sources[0].type, "hls");
  assert.equal(result.sources[1].type, "mp4");
  assert.equal(calls[1].options.headers["X-Requested-With"], "XMLHttpRequest");
});

test("Vidstream rejects unrelated embed hosts before fetching", async () => {
  let called = false;
  await assert.rejects(() => resolveVidstream({ embedUrl: "https://evil.example/embed" }, { fetch: async () => { called = true; } }), /not a supported Vidstream/);
  assert.equal(called, false);
});
