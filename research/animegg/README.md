# AnimeGG HTTP Research Bench

A standalone, Node.js 13.14-compatible diagnostic tool for comparing basic page availability from different environments.

## Scope

This bench measures HTTP behaviour only:
- status code and content type
- redirect chain (same-site redirects only)
- response byte count
- elapsed time per request and in total
- timeout and network error classification

It does **not** parse page content, crawl the site, inspect embeds, extract media URLs, or store response bodies, cookies, or query strings.

Requests are restricted to `animegg.org` and `www.animegg.org`. Redirects to other hosts are reported but not followed.

## Run on Windows 7 / Node.js 13.14

From the repository root:

```bat
node research/animegg/probe.js
```

By default it checks the site homepage and the Black Clover catalogue-search page. You can also supply specific AnimeGG page URLs:

```bat
node research/animegg/probe.js "https://www.animegg.org/" "https://www.animegg.org/search/?q=Black%20Clover"
```

Set a custom per-request timeout:

```bat
set ANIMEGG_PROBE_TIMEOUT_MS=6000 && node research/animegg/probe.js
```

The command prints a JSON report. Query strings are deliberately removed from reported URLs so search terms and signed query parameters are not copied into diagnostic output.

## Run tests

```bat
node research/animegg/probe.test.js
```

The tests use a local mock HTTP server and do not contact AnimeGG.

## Comparing environments

1. Run the same probe from the Windows machine and save each JSON output separately.
2. Compare status, elapsed time, byte count, and redirect hops.
3. Compare those observations with the existing Cloudflare staging Worker diagnostics.
4. If the local request succeeds while the Worker repeatedly times out, investigate the Worker-to-origin network path. If both fail similarly, the origin or its edge may be the limiting factor.

This tool is an independent transport check; it does not replace the provider adapter's own stage diagnostics.
