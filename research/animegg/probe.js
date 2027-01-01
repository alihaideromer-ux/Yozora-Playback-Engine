#!/usr/bin/env node
"use strict";

// AnimeGG HTTP Research Bench
// Measures page availability only. It does not parse or extract media URLs.

const http = require("http");
const https = require("https");

const DEFAULT_HOSTS = ["animegg.org", "www.animegg.org"];
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_REDIRECTS = 4;

function safeUrl(value) {
  const parsed = new URL(value);
  return parsed.protocol + "//" + parsed.host + parsed.pathname;
}

function requestOnce(parsed, timeoutMs) {
  return new Promise(function (resolve) {
    const transport = parsed.protocol === "https:" ? https : http;
    const startedAt = Date.now();
    let bytes = 0;
    let settled = false;
    const request = transport.request(parsed, {
      method: "GET",
      headers: {
        "User-Agent": "Yozora-AnimeGG-ResearchBench/1.0",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.8"
      }
    }, function (response) {
      response.on("data", function (chunk) { bytes += chunk.length; });
      response.on("end", function () {
        if (settled) return;
        settled = true;
        resolve({
          status: response.statusCode || 0,
          contentType: response.headers["content-type"] || "",
          bytes: bytes,
          location: response.headers.location || "",
          elapsedMs: Date.now() - startedAt
        });
      });
      response.on("error", function (error) {
        if (settled) return;
        settled = true;
        resolve({ error: error.message, code: error.code || "response_error", elapsedMs: Date.now() - startedAt, bytes: bytes });
      });
    });

    request.setTimeout(timeoutMs, function () {
      const error = new Error("Request timed out after " + timeoutMs + "ms");
      error.code = "ETIMEDOUT";
      request.destroy(error);
    });
    request.on("error", function (error) {
      if (settled) return;
      settled = true;
      resolve({
        error: error.message,
        code: error.code || "network_error",
        elapsedMs: Date.now() - startedAt,
        bytes: bytes
      });
    });
    request.end();
  });
}

async function probeUrl(input, options) {
  options = options || {};
  const allowedHosts = options.allowHosts || DEFAULT_HOSTS;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const maxRedirects = typeof options.maxRedirects === "number" ? options.maxRedirects : DEFAULT_MAX_REDIRECTS;
  let current;

  try {
    current = new URL(input);
  } catch (_) {
    throw new Error("Enter a valid absolute URL.");
  }

  if (current.protocol !== "https:" && current.protocol !== "http:") {
    throw new Error("Only HTTP and HTTPS URLs are supported.");
  }
  if (allowedHosts.indexOf(current.hostname.toLowerCase()) === -1) {
    throw new Error("Host is outside the allowed research scope: " + current.hostname);
  }

  const hops = [];
  for (let index = 0; index <= maxRedirects; index += 1) {
    const result = await requestOnce(current, timeoutMs);
    const hop = {
      url: safeUrl(current),
      status: result.status || null,
      contentType: result.contentType || "",
      bytes: result.bytes || 0,
      elapsedMs: result.elapsedMs || 0
    };
    if (result.error) {
      hop.error = result.error;
      hop.failureCode = result.code;
      hops.push(hop);
      return { ok: false, requestedUrl: safeUrl(new URL(input)), finalUrl: safeUrl(current), hops: hops };
    }

    hops.push(hop);
    const redirect = [301, 302, 303, 307, 308].indexOf(result.status) !== -1;
    if (!redirect || !result.location) {
      return {
        ok: result.status >= 200 && result.status < 400,
        requestedUrl: safeUrl(new URL(input)),
        finalUrl: safeUrl(current),
        status: result.status,
        contentType: result.contentType || "",
        totalBytes: hops.reduce(function (sum, item) { return sum + item.bytes; }, 0),
        totalElapsedMs: hops.reduce(function (sum, item) { return sum + item.elapsedMs; }, 0),
        hops: hops
      };
    }

    const next = new URL(result.location, current);
    if (allowedHosts.indexOf(next.hostname.toLowerCase()) === -1) {
      return {
        ok: false,
        requestedUrl: safeUrl(new URL(input)),
        finalUrl: safeUrl(current),
        externalRedirect: next.hostname,
        failureCode: "redirect_outside_allowed_hosts",
        hops: hops
      };
    }
    current = next;
  }

  return {
    ok: false,
    requestedUrl: safeUrl(new URL(input)),
    finalUrl: safeUrl(current),
    failureCode: "redirect_limit_exceeded",
    hops: hops
  };
}

async function main() {
  const base = "https://www.animegg.org";
  const targets = process.argv.slice(2);
  if (!targets.length) {
    targets.push(base + "/");
    targets.push(base + "/search/?q=Black%20Clover");
  }

  const timeoutMs = Number(process.env.ANIMEGG_PROBE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const reports = [];
  for (let index = 0; index < targets.length; index += 1) {
    try {
      const report = await probeUrl(targets[index], { timeoutMs: timeoutMs });
      reports.push(report);
    } catch (error) {
      reports.push({ ok: false, input: targets[index], error: error.message });
    }
  }

  const output = {
    tool: "Yozora AnimeGG HTTP Research Bench",
    version: 1,
    generatedAt: new Date().toISOString(),
    timeoutMs: timeoutMs,
    reports: reports
  };
  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
  if (reports.some(function (item) { return !item.ok; })) process.exitCode = 1;
}

if (require.main === module) {
  main().catch(function (error) {
    process.stderr.write(String(error && error.stack || error) + "\n");
    process.exitCode = 1;
  });
}

module.exports = { probeUrl: probeUrl, safeUrl: safeUrl };
