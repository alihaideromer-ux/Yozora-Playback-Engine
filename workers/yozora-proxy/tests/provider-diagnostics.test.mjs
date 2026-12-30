import test from "node:test";
import assert from "node:assert/strict";
import { createProviderDiagnostics } from "../src/provider-diagnostics.mjs";

test("records successful provider stages in order", async () => {
  const diagnostics = createProviderDiagnostics("ExampleProvider");
  const value = await diagnostics.run("page_fetch", async () => "page");
  await diagnostics.run("stream_extract", async () => ({ url:"https://cdn.example/master.m3u8" }));
  assert.equal(value, "page");
  assert.deepEqual(diagnostics.snapshot().stages.map(x => [x.name,x.status]), [
    ["page_fetch","success"], ["stream_extract","success"]
  ]);
  assert.ok(diagnostics.snapshot().stages.every(x => Number.isFinite(x.durationMs)));
});

test("attaches failed stage and diagnostic snapshot to provider errors", async () => {
  const diagnostics = createProviderDiagnostics("ExampleProvider");
  await assert.rejects(
    diagnostics.run("watch_page_fetch", async () => {
      const error = new Error("Upstream HTTP 403");
      error.status = 403;
      throw error;
    }),
    error => {
      assert.equal(error.provider, "ExampleProvider");
      assert.equal(error.stage, "watch_page_fetch");
      assert.equal(error.diagnostics.stages[0].status, "failed");
      assert.equal(error.diagnostics.stages[0].upstreamStatus, 403);
      return true;
    }
  );
});
