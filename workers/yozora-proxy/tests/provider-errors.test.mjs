import test from "node:test";
import assert from "node:assert/strict";
import { describeProviderError } from "../src/provider-errors.mjs";

test("preserves explicit extraction stage, status, and diagnostics", () => {
  const error = new Error("stream extraction failed");
  error.status = 403;
  error.stage = "stream_object_extraction";
  error.diagnostics = { stages:[{name:"stream_object_extraction",status:"failed"}] };
  assert.deepEqual(describeProviderError("AnimeDunya", error), {
    provider:"AnimeDunya", error:"stream extraction failed", status:403,
    stage:"stream_object_extraction", diagnostics:error.diagnostics
  });
});

test("classifies unannotated parser and source validation failures", () => {
  assert.equal(describeProviderError("AnimeGG", new Error("Unexpected token while parsing JSON")).stage, "extraction");
  assert.equal(describeProviderError("Xanime", new Error("source validation: invalid_source_url")).stage, "source_validation");
});

test("classifies transport and episode lookup failures", () => {
  const upstream = new Error("HTTP 429 upstream rate limit");
  upstream.status = 429;
  const response = describeProviderError("MegaPlay", upstream);
  assert.equal(response.status, 429);
  assert.equal(response.stage, "upstream_request");
  assert.equal(describeProviderError("AniZone", new Error("episode_not_found")).stage, "episode_resolution");
});
