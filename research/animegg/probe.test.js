"use strict";

const assert = require("assert");
const http = require("http");
const bench = require("./probe");

async function run() {
  const server = http.createServer(function (request, response) {
    if (request.url.indexOf("/redirect") === 0) {
      response.writeHead(302, { Location: "/ok?token=private-value" });
      response.end();
      return;
    }
    if (request.url.indexOf("/slow") === 0) {
      setTimeout(function () {
        response.writeHead(200, { "Content-Type": "text/plain" });
        response.end("late");
      }, 150);
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end("<html>ok</html>");
  });

  await new Promise(function (resolve) { server.listen(0, "127.0.0.1", resolve); });
  const base = "http://127.0.0.1:" + server.address().port;

  try {
    const healthy = await bench.probeUrl(base + "/ok", {
      allowHosts: ["127.0.0.1"], timeoutMs: 500
    });
    assert.strictEqual(healthy.ok, true);
    assert.strictEqual(healthy.status, 200);
    assert.strictEqual(healthy.totalBytes, 15);

    const redirected = await bench.probeUrl(base + "/redirect", {
      allowHosts: ["127.0.0.1"], timeoutMs: 500
    });
    assert.strictEqual(redirected.ok, true);
    assert.strictEqual(redirected.hops.length, 2);
    assert.strictEqual(redirected.hops[0].url.indexOf("?"), -1);
    assert.strictEqual(JSON.stringify(redirected).indexOf("private-value"), -1);

    const timedOut = await bench.probeUrl(base + "/slow", {
      allowHosts: ["127.0.0.1"], timeoutMs: 20
    });
    assert.strictEqual(timedOut.ok, false);
    assert.strictEqual(timedOut.hops[0].failureCode, "ETIMEDOUT");

    let rejected = false;
    try {
      await bench.probeUrl("https://example.com/", { allowHosts: ["127.0.0.1"] });
    } catch (error) {
      rejected = /outside the allowed research scope/.test(error.message);
    }
    assert.strictEqual(rejected, true);
    process.stdout.write("AnimeGG research bench tests passed.\n");
  } finally {
    server.close();
  }
}

run().catch(function (error) {
  process.stderr.write(String(error && error.stack || error) + "\n");
  process.exitCode = 1;
});
