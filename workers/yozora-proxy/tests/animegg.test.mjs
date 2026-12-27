import assert from "node:assert/strict";
import { searchAnimeGG, resolveAnimeGG } from "../src/animegg.mjs";
import { isAllowedHost } from "../src/proxy-policy.mjs";
const originalFetch = globalThis.fetch;
const calls = [];
const fixtures = {
  "/search/auto/?q=Frieren": JSON.stringify([{id:41,name:"Frieren: Beyond Journey's End",url:"/series/frieren",thumbnailUrl:"//vidcache.net:8161/static/frieren.jpg"}]),
  "/search/auto/?q=Black%20Clover": JSON.stringify([{id:4517,name:"Black Clover",url:"/series/black-clover"},{id:4610,name:"Black Clover (TV)",url:"/series/black-clover-tv"}]),
  "/series/black-clover-tv": "<li><a class=\"anm_det_pop\" href=\"/black-clover-tv-episode-1#subbed\"><strong>Episode 1</strong></a><i class=\"anititle\">Asta and Yuno</i><span class=\"btn-subbed\"></span><span class=\"btn-dubbed\"></span></li>",
  "/black-clover-tv-episode-1": "<a data-toggle=\"tab\" data-id=\"88495\" data-mirror=\"AnimeGG RAW\" data-version=\"raw\"></a><a data-toggle=\"tab\" data-id=\"88522\" data-mirror=\"AnimeGG SUB\" data-version=\"subbed\"></a><a data-toggle=\"tab\" data-id=\"134379\" data-mirror=\"AnimeGG DUB\" data-version=\"dubbed\"></a>",
  "/embed/88495": "var videoSources = [{file: \"/play/188603/video.mp4?for=101798377112542\", label: \"480p\", bk: \"\", isBk: false }];",
  "/embed/88522": "var videoSources = [{file: \"/play/188693/video.mp4?for=101798394821127\", label: \"480p\", bk: \"\", isBk: false }];",
  "/embed/134379": "var videoSources = [{file: \"/play/468039/video.mp4?for-101798395386389\", label: \"480p\", bk: \"\", isBk: false }];",
  "/series/frieren": "<li><a class=\"anm_det_pop\" href=\"/watch/frieren-episode-1\"><strong>Episode 1</strong></a><i class=\"anititle\">The Beginning</i><span class=\"btn-subbed\"></span></li>",
  "/watch/frieren-episode-1": "<a data-toggle=\"tab\" data-id=\"embed-1\" data-mirror=\"Main\" data-version=\"subbed\"></a>",
  "/embed/embed-1": "var videoSources = [{label:'1080p',file:'https://cdn.animegg.org/master.m3u8'}];",
  "/series/frieren-dub": "<title>Frieren Dubbed - AnimeGG</title><li><a class=\"anm_det_pop\" href=\"/watch/frieren-dub-episode-1\"><strong>Episode 1</strong></a><i class=\"anititle\">The Beginning</i></li>",
  "/watch/frieren-dub-episode-1": "<a data-toggle=\"tab\" data-id=\"embed-dub\" data-mirror=\"Dub Server\" data-version=\"dubbed\"></a>",
  "/embed/embed-dub": "var videoSources = [{label:'720p',file:'https://cdn.animegg.org/dub.m3u8'}];",
  "/series/bleach": "<li><a class=\"anm_det_pop\" href=\"/watch/bleach-episode-366\"><strong>Episode 366</strong></a><i class=\"anititle\">Change the Heart</i><span class=\"btn-subbed\"></span></li>",
  "/watch/bleach-episode-366": "<a data-toggle=\"tab\" data-id=\"4086\" data-mirror=\"AnimeGG\" data-version=\"subbed\"></a>",
  "/embed/4086": "var videoSources = [{file: \"/play/8288/video.mp4?for=101798377112542\", label: \"360p\", bk: \"\", isBk: false }];"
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
  assert.ok(calls.includes("/search/auto/?q=Frieren"), "AnimeGG should use autocomplete JSON");
  const blackClover = await searchAnimeGG("Black Clover");
  assert.equal(blackClover.results[0].providerId, "black-clover");
  assert.equal(blackClover.results[1].providerId, "black-clover-tv");
  assert.equal(blackClover.results[1].id, 4610);
  const blackCloverSub = await resolveAnimeGG({ title: "Black Clover", providerId: "black-clover-tv", ep: 1, type: "sub" });
  assert.equal(blackCloverSub.available, true, "Black Clover TV episode 1 SUBBED should resolve");
  assert.equal(blackCloverSub.title, "Asta and Yuno");
  assert.equal(blackCloverSub.sources.length, 1);
  assert.equal(blackCloverSub.sources[0].type, "mp4");
  assert.equal(blackCloverSub.sources[0].audio, "sub");
  assert.equal(blackCloverSub.sources[0].url, "https://www.animegg.org/play/188693/video.mp4?for=101798394821127");
  assert.ok(calls.includes("/embed/88522"), "SUBBED should select embed 88522");

  const blackCloverDub = await resolveAnimeGG({ title: "Black Clover", providerId: "black-clover-tv", ep: 1, type: "dub" });
  assert.equal(blackCloverDub.available, true, "Black Clover TV episode 1 DUBBED should resolve");
  assert.equal(blackCloverDub.sources.length, 1);
  assert.equal(blackCloverDub.sources[0].audio, "dub");
  assert.equal(blackCloverDub.sources[0].url, "https://www.animegg.org/play/468039/video.mp4?for-101798395386389");
  assert.ok(calls.includes("/embed/134379"), "DUBBED should select embed 134379");

  const blackCloverRawIsNotSub = await resolveAnimeGG({ title: "Black Clover", providerId: "black-clover-tv", ep: 1, type: "sub" });
  assert.equal(blackCloverRawIsNotSub.sources[0].url.includes("/play/188603/"), false,
    "RAW embed 88495 must not be mistaken for the SUBBED stream");
  assert.ok(calls.includes("/embed/88522"));

  const resolved = await resolveAnimeGG({ title: "Frieren", providerId: "frieren", ep: 1, type: "sub" });
  assert.equal(resolved.available, true);
  assert.equal(resolved.sources.length, 1);
  assert.equal(resolved.sources[0].type, "hls");
  assert.equal(resolved.sources[0].isM3U8, true);
  assert.equal(resolved.sources[0].server, "Main");
  assert.equal(resolved.sources[0].provider, "AnimeGG");
  assert.equal(resolved.sources[0].url, "https://cdn.animegg.org/master.m3u8");
  assert.equal(isAllowedHost("www.animegg.org", { ALLOWED_HOSTS: "" }), true);
  assert.equal(isAllowedHost("evil-animegg.org", { ALLOWED_HOSTS: "" }), false);
  assert.ok(calls.includes("/series/frieren"));
  const dubbed = await resolveAnimeGG({ title: "Frieren", providerId: "frieren-dub", ep: 1, type: "dub" });
  assert.equal(dubbed.available, true, "AnimeGG dub-only series variants should be recognized");
  assert.equal(dubbed.sources[0].audio, "dub");
  assert.equal(dubbed.sources[0].isM3U8, true);
  assert.equal(dubbed.sources[0].url, "https://cdn.animegg.org/dub.m3u8");
  const bleach = await resolveAnimeGG({ title: "Bleach", providerId: "bleach", ep: 366, type: "sub" });
  assert.equal(bleach.available, true, "AnimeGG relative progressive MP4 sources should resolve");
  assert.equal(bleach.sources.length, 1);
  assert.equal(bleach.sources[0].type, "mp4");
  assert.equal(bleach.sources[0].isM3U8, false);
  assert.equal(bleach.sources[0].quality, "360p");
  assert.equal(bleach.sources[0].url, "https://www.animegg.org/play/8288/video.mp4?for=101798377112542");
  assert.ok(calls.includes("/embed/4086"), "AnimeGG should inspect the live-shaped embed page");
  const unsafeOriginal = globalThis.fetch;
  globalThis.fetch = async url => {
    const pathname = new URL(url).pathname;
    const body = pathname === "/series/unsafe" ? '<li><a class="anm_det_pop" href="/watch/unsafe-episode-1"><strong>Episode 1</strong></a><span class="btn-subbed"></span></li>' :
      pathname === "/watch/unsafe-episode-1" ? '<a data-toggle="tab" data-id="unsafe" data-version="subbed"></a>' :
      pathname === "/embed/unsafe" ? "var videoSources = [{label:'1080p',file:'https://user:pass@cdn.example/master.m3u8'}];" : "";
    return {ok:!!body,status:body?200:404,text:async()=>body};
  };
  try { await assert.rejects(resolveAnimeGG({title:"Unsafe",providerId:"unsafe",ep:1,type:"sub"}),/Source validation: invalid_source_url/); }
  finally { globalThis.fetch = unsafeOriginal; }
  const diagnosticFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (new URL(url).pathname === "/series/stalled") throw new Error("socket reset");
    return {ok:false,status:404,text:async()=>"missing fixture"};
  };
  try {
    await assert.rejects(
      resolveAnimeGG({title:"Stalled",providerId:"stalled",ep:1,type:"sub"}),
      error => error.stage === "series_page" &&
        error.diagnostics?.stage === "series_page" &&
        error.diagnostics?.pathname === "/series/stalled" &&
        error.diagnostics?.failure === "socket reset"
    );
  } finally { globalThis.fetch = diagnosticFetch; }
  const originalNow = Date.now;
  let fakeNow = 100000;
  const deadlineFetch = globalThis.fetch;
  Date.now = () => fakeNow;
  globalThis.fetch = async url => {
    const pathname = new URL(url).pathname;
    fakeNow += 13000;
    const body = pathname === "/series/budget" ?
      '<li><a class="anm_det_pop" href="/watch/budget-episode-1"><strong>Episode 1</strong></a><span class="btn-subbed"></span></li>' :
      pathname === "/watch/budget-episode-1" ?
      '<a data-toggle="tab" data-id="budget-embed" data-version="subbed"></a>' : "";
    return {ok:!!body,status:body?200:404,text:async()=>body};
  };
  try {
    await assert.rejects(
      resolveAnimeGG({title:"Budget",providerId:"budget",ep:1,type:"sub"}),
      error => error.stage === "embed_page" &&
        error.diagnostics?.failure === "resolution_deadline_exceeded" &&
        error.diagnostics?.pathname === "/embed/budget-embed"
    );
  } finally {
    Date.now = originalNow;
    globalThis.fetch = deadlineFetch;
  }
  console.log("AnimeGG provider tests passed.");
} finally { globalThis.fetch = originalFetch; }
