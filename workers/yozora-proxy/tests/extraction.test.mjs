import test from "node:test";
import assert from "node:assert/strict";
import { extractEmbeddedJson } from "../src/extraction.mjs";

test("extracts ordinary JSON objects and arrays from HTML", () => {
  const html = '<script>const data = {"episodes":[{"episodeNumber":1}],"stream":{"source":"https://cdn.example/master.m3u8"}};</script>';
  const episodes = extractEmbeddedJson(html, "episodes", "array");
  const stream = extractEmbeddedJson(html, "stream", "object");
  assert.equal(episodes.parsed, true);
  assert.equal(episodes.value[0].episodeNumber, 1);
  assert.equal(stream.parsed, true);
  assert.equal(stream.value.source, "https://cdn.example/master.m3u8");
});

test("extracts arrays serialized with escaped structural quotes", () => {
  const html = String.raw`<script>self.__next_f.push(["1","{\"episodes\":[{\"episodeNumber\":1,\"id\":\"ep-1\"}]}"])</script>`;
  const result = extractEmbeddedJson(html, "episodes", "array");
  assert.equal(result.found, true);
  assert.equal(result.parsed, true);
  assert.equal(result.parseMode, "escaped-json");
  assert.equal(result.value[0].id, "ep-1");
});

test("extracts objects serialized with escaped structural quotes", () => {
  const html = String.raw`<script>self.__next_f.push(["1","{\"stream\":{\"source\":\"https://cdn.example/master.m3u8\",\"subtitles\":[{\"src\":\"https://cdn.example/en.vtt\",\"label\":\"English\"}]}}"])</script>`;
  const result = extractEmbeddedJson(html, "stream", "object");
  assert.equal(result.found, true);
  assert.equal(result.parsed, true);
  assert.equal(result.parseMode, "escaped-json");
  assert.equal(result.value.source, "https://cdn.example/master.m3u8");
  assert.equal(result.value.subtitles[0].label, "English");
});

test("returns useful diagnostics for missing and malformed values", () => {
  const missing = extractEmbeddedJson("<main>no payload</main>", "episodes", "array");
  assert.equal(missing.found, false);
  const malformed = extractEmbeddedJson('<script>{"episodes":[{"episodeNumber":1}</script>', "episodes", "array");
  assert.equal(malformed.found, true);
  assert.equal(malformed.parsed, false);
  assert.ok(malformed.parseError);
});
