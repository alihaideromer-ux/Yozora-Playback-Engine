import assert from "node:assert/strict";
import { searchAnimeGG, resolveAnimeGG } from "../src/animegg.mjs";
import { isAllowedHost } from "../src/proxy-policy.mjs";
const originalFetch = globalThis.fetch;
const calls = [];
const fixtures = {
  "/search/?q=Frieren": "<a class=\"item mse\" href=\"/series/frieren\"><strong>Frieren: Beyond Journey's End</strong></a>",
  "/series/frieren": "<li><a class=\"anm_det_pop\" href=\"/watch/frieren-episode-1\"><strong>Episode 1</strong></a><i class=\"anititle\">The Beginning</i><span class=\"btn-subbed\"></span></li>",
  "/watch/frieren-episode-1": "<a data-toggle=\"tab\" data-id=\"embed-1\" data-mirror=\"Main\" data-version=\"subbed\"></a>",
  "/embed/embed-1": "var videoSources = [{label:'1080p',file:'https://cdn.animegg.org/master.m3u8'}];",
  "/series/frieren-dub": "<title>Frieren Dubbed - AnimeGG</title><li><a class=\"anm_det_pop\" href=\"/watch/frieren-dub-episode-1\"><strong>Episode 1</strong></a><i class=\"anititle\">The Beginning</i></li>",
  "/watch/frieren-dub-episode-1": "<a data-toggle=\"tab\" data-id=\"embed-dub\" data-mirror=\"Dub Server\" data-version=\"dubbed\"></a>",
  "/embed/embed-dub": "var videoSources = [{label:'720p',file:'https://cdn.animegg.org/dub.m3u8'}];"
};
globalThis.fetch = async (url) => {
  const parsed = new URL(url), pathname = parsed.pathname + parsed.search;
  calls.push(pathname);
  const body = fixtures[pathname];
  return { ok: Boolean(body), status: body ? 200 : 404, text: async () => body || "missing fixture" };
};
try {
  const search = await searchAnimeGG("Frieren");
  assert.equal(search.provider, "AnimeGG");
  assert.equal(search.results[0].providerId, "frieren");
  assert.equal(search.results[0].score, 100);
  const resolved = await resolveAnimeGG({ title: "Frieren", providerId: "frieren", ep: 1, type: "sub" });
  assert.equal(resolved.available, true);
  assert.equal(resolved.sources.length, 1);
  assert.equal(resolved.sources[0].type, "hls");
  assert.equal(resolved.sources[0].url, "https://cdn.animegg.org/master.m3u8");
  assert.equal(isAllowedHost("www.animegg.org", { ALLOWED_HOSTS: "" }), true);
  assert.equal(isAllowedHost("evil-animegg.org", { ALLOWED_HOSTS: "" }), false);
  assert.ok(calls.includes("/series/frieren"));
  const dubbed = await resolveAnimeGG({ title: "Frieren", providerId: "frieren-dub", ep: 1, type: "dub" });
  assert.equal(dubbed.available, true, "AnimeGG dub-only series variants should be recognized");
  assert.equal(dubbed.sources[0].audio, "dub");
  assert.equal(dubbed.sources[0].url, "https://cdn.animegg.org/dub.m3u8");
  console.log("AnimeGG provider tests passed.");
} finally { globalThis.fetch = originalFetch; }
