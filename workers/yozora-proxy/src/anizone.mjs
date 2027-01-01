import { normalizeProviderSources } from "./source-normalizer.mjs";

const BASE = "https://anizone.to";
const REFERER = BASE + "/";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function normalize(value) {
  return String(value || "").toLowerCase().normalize("NFKC").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function scoreTitles(expected, candidates) {
  const wanted = (expected || []).map(normalize).filter(Boolean);
  const values = (candidates || []).map(normalize).filter(Boolean);
  let best = 0;
  for (const query of wanted) for (const value of values) {
    if (query === value) best = Math.max(best, 100);
    else if (query.includes(value) || value.includes(query)) best = Math.max(best, 84);
    else {
      const a = new Set(query.split(" ").filter(Boolean));
      const b = new Set(value.split(" ").filter(Boolean));
      let overlap = 0;
      for (const word of a) if (b.has(word)) overlap++;
      best = Math.max(best, Math.round(72 * overlap / Math.max(a.size, b.size, 1)));
    }
  }
  return best;
}
function decodeJsonArgument(raw) {
  if (!raw) return null;
  const marker = "\x01U\x01";
  let value = String(raw).replace(/\\\\u([0-9a-fA-F]{4})/g, marker + "$1");
  value = value.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  value = value.replace(/\x01U\x01([0-9a-fA-F]{4})/g, "\\u$1");
  try { return JSON.parse(value); } catch (_) { return null; }
}
function jsonArgument(html) {
  const match = String(html).match(/items\s*:\s*JSON\.parse\('((?:[^'\\]|\\.)*)'\)/i);
  return decodeJsonArgument(match && match[1]);
}
function decodeEntities(value) {
  return String(value || "").replace(/&quot;/g, '"').replace(/&#0*39;/g, "'")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
function playerData(html) {
  const match = String(html).match(/vidstackPlayer\s*\(\s*JSON\.parse\('((?:[^'\\]|\\.)*)'\)\s*\)/i);
  return decodeJsonArgument(match && match[1]);
}
function cookiesFrom(response) {
  if (typeof response.headers.getSetCookie === "function") return response.headers.getSetCookie();
  const value = response.headers.get("set-cookie");
  return value ? [value] : [];
}
function mergeCookies(jar, values) {
  for (const value of values || []) {
    const match = String(value).match(/^\s*([^=;\s]+)=([^;]*)/);
    if (match) jar.set(match[1], match[2]);
  }
  return jar;
}
function cookieHeader(jar) {
  return [...jar].map(([key, value]) => key + "=" + value).join("; ");
}
async function request(url, options) {
  const response = await fetch(url, {
    ...(options || {}),
    headers: {
      "User-Agent": UA,
      "Accept-Language": "en-US,en;q=0.9",
      ...((options && options.headers) || {})
    }
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("AniZone HTTP " + response.status);
  return { raw, cookies: cookiesFrom(response) };
}
async function fetchPage(path, signal) {
  return request(BASE + path, {
    signal,
    headers: {
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Referer": REFERER
    }
  });
}
function pickTitle(titles) {
  return titles && (titles["1"] || titles["5"] || titles["8"] || Object.values(titles)[0]) || "";
}
function titleValues(item) {
  return [...new Set([item && item.main_title, ...Object.values((item && item.title_list) || {})].filter(Boolean))];
}
function parseSearchItems(html) {
  const items = jsonArgument(html);
  if (!Array.isArray(items)) return [];
  return items.filter(item => /^[a-z0-9-]+$/i.test(String(item && item.slug || "")))
    .map(item => ({
      slug: String(item.slug),
      title: pickTitle(item.title_list) || item.main_title || "",
      titles: titleValues(item),
      year: Number(item.start_year) || null,
      episodeCount: Number(item.episode_count) || 0
    })).filter(item => item.title);
}
async function searchCandidates(query, signal) {
  const result = await fetchPage("/anime?search=" + encodeURIComponent(query), signal);
  return parseSearchItems(result.raw);
}
function snapshot(html) {
  const match = [...String(html).matchAll(/wire:snapshot="([^"]*)"/gi)]
    .find(item => item[1].includes("pages.anime-detail"));
  return match ? decodeEntities(match[1]) : "";
}
function cursor(html) {
  return String(html).match(/nextCursor:\s*'([^']+)'/i)?.[1] || null;
}
function hasMore(html) {
  return /hasMore:\s*true/i.test(String(html));
}
function csrf(html) {
  return String(html).match(/csrf-token"\s+content="([^"]+)"/i)?.[1] || "";
}
function initialPage(html, cookies) {
  const items = jsonArgument(html);
  const state = {
    items: Array.isArray(items) ? items : [],
    snapshot: snapshot(html),
    cursor: cursor(html),
    hasMore: hasMore(html),
    csrf: csrf(html),
    cookies: mergeCookies(new Map(), cookies)
  };
  if (!state.items.length || !state.snapshot || !state.csrf) throw new Error("AniZone episode page payload was incomplete");
  return state;
}
async function loadPage(state, slug, signal) {
  const result = await request(BASE + "/livewire/update", {
    method: "POST",
    signal,
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Content-Type": "application/json",
      "X-Livewire": "",
      "X-CSRF-TOKEN": state.csrf,
      "X-Requested-With": "XMLHttpRequest",
      "Origin": BASE,
      "Referer": BASE + "/anime/" + slug,
      "Cookie": cookieHeader(state.cookies)
    },
    body: JSON.stringify({
      components: [{
        snapshot: state.snapshot,
        updates: {},
        calls: [{ path: "", method: "loadPage", params: [state.cursor] }]
      }]
    })
  });
  let payload;
  try { payload = JSON.parse(result.raw); } catch (_) { throw new Error("AniZone returned invalid episode pagination data"); }
  const component = payload && payload.components && payload.components[0];
  const dispatch = component && component.effects && component.effects.dispatches &&
    component.effects.dispatches.find(item => item && item.name === "items-loaded");
  if (!component || !component.snapshot || !dispatch || !dispatch.params || !Array.isArray(dispatch.params.items)) {
    throw new Error("AniZone episode pagination response was incomplete");
  }
  return {
    items: dispatch.params.items, snapshot: component.snapshot,
    cursor: dispatch.params.nextCursor || null, hasMore: Boolean(dispatch.params.hasMore),
    csrf: state.csrf, cookies: mergeCookies(state.cookies, result.cookies)
  };
}
function episodeNumber(item) {
  const direct = Number(item && item.slug);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const match = String(item && item.url || "").match(/\/(\d+)\/?$/);
  return match ? Number(match[1]) : null;
}
function parseEpisodes(items) {
  const seen = new Set();
  return items.map(item => {
    const number = episodeNumber(item);
    if (!number || seen.has(number)) return null;
    seen.add(number);
    return { number, sourceNumber: number, title: pickTitle(item.title_list) || "Episode " + number, hasSub: Number(item.videos_count) > 0 };
  }).filter(Boolean).sort((a, b) => a.number - b.number);
}
async function scrapeEpisodes(slug, requestedEpisode, signal) {
  const first = await fetchPage("/anime/" + slug, signal);
  let state = initialPage(first.raw, first.cookies);
  let items = state.items.slice();
  let pages = 1;
  while (state.hasMore && state.cursor && pages < 12 &&
    !parseEpisodes(items).some(item => item.number === requestedEpisode)) {
    state = await loadPage(state, slug, signal);
    items.push(...state.items);
    pages++;
  }
  const episodes = parseEpisodes(items);
  if (!episodes.length) throw new Error("AniZone has no readable episodes for this series");
  return episodes;
}
async function scrapeWatch(slug, episode, signal) {
  const result = await fetchPage("/anime/" + slug + "/" + episode, signal);
  const player = playerData(result.raw);
  if (!player || !player.src) throw new Error("AniZone player source was not present for episode " + episode);
  const subtitles = (Array.isArray(player.subtitles) ? player.subtitles : []).slice(0, 12)
    .filter(item => item && item.file && /^https?:\/\//i.test(String(item.file)))
    .map(item => ({
      url: String(item.file).replace(/\\+\//g, "/"),
      label: String(item.title || item.language || "Subtitle").slice(0, 60),
      srclang: String(item.language || "").slice(0, 16),
      format: String(item.format || "vtt").slice(0, 8),
      default: Boolean(item.default)
    }));
  return {
    url: String(player.src).replace(/\\+\//g, "/"), subtitles,
    intro:player.intro||player.intro_data||null,
    outro:player.outro||player.outro_data||null,
    skip_data:player.skip_data||player.skipData||null
  };
}
async function aniListTitles(anilistId, fallbackTitle, signal) {
  const id = Number(anilistId);
  if (!Number.isSafeInteger(id) || id < 1) return [fallbackTitle].filter(Boolean);
  const query = "query ($id:Int) { Media(id:$id,type:ANIME) { title { english romaji native } synonyms } }";
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST", signal,
    headers: { "Content-Type": "application/json", "Accept": "application/json", "User-Agent": UA },
    body: JSON.stringify({ query, variables: { id } })
  });
  if (!response.ok) return [fallbackTitle].filter(Boolean);
  let payload;
  try { payload = await response.json(); } catch (_) { return [fallbackTitle].filter(Boolean); }
  const media = payload && payload.data && payload.data.Media;
  if (!media) return [fallbackTitle].filter(Boolean);
  return [...new Set([
    media.title && media.title.english, media.title && media.title.romaji,
    media.title && media.title.native, ...(media.synonyms || []), fallbackTitle
  ].filter(Boolean))];
}
async function resolveSeries(anilistId, title, providerId, signal) {
  const direct = String(providerId || "").trim();
  if (direct && /^[a-z0-9-]{1,120}$/i.test(direct)) return { slug: direct, title: title || direct };
  const titles = await aniListTitles(anilistId, title, signal);
  const found = new Map();
  await Promise.all(titles.slice(0, 5).map(async query => {
    try {
      for (const item of await searchCandidates(query, signal)) if (!found.has(item.slug)) found.set(item.slug, item);
    } catch (_) {}
  }));
  const ranked = [...found.values()].map(item => ({
    item, score: scoreTitles(titles, item.titles.concat([item.slug.replace(/-/g, " ")]))
  })).sort((a, b) => b.score - a.score);
  const best = ranked[0], next = ranked[1];
  if (!best || best.score < 70 || (next && best.score - next.score < 7)) {
    throw new Error("AniZone could not find a confident series match");
  }
  return best.item;
}
export async function searchAniZone(title) {
  const query = String(title || "").trim().slice(0, 120);
  if (query.length < 2) return { provider: "AniZone", results: [] };
  const candidates = await searchCandidates(query);
  return {
    provider: "AniZone",
    results: candidates.map(item => ({
      id: 0, malId: null, title: item.title, path: "",
      provider: "AniZone", providerId: item.slug, score: scoreTitles([query], item.titles)
    })).filter(item => item.score >= 70).sort((a, b) => b.score - a.score).slice(0, 8)
  };
}
export async function resolveAniZone({ anilistId, title, providerId, ep, type = "sub" }) {
  const episodeNumber = Number(ep), query = String(title || "").trim().slice(0, 160);
  if (!query || !Number.isSafeInteger(episodeNumber) || episodeNumber < 1) throw new Error("An AniList title and valid episode number are required");
  if (type !== "sub") throw new Error("AniZone currently supports Sub only");
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 30000);
  try {
    const series = await resolveSeries(anilistId, query, providerId, controller.signal);
    const episodes = await scrapeEpisodes(series.slug, episodeNumber, controller.signal);
    const episode = episodes.find(item => item.number === episodeNumber);
    if (!episode || !episode.hasSub) return { provider: "AniZone", found: true, available: false, reason: "episode_not_found" };
    const watch = await scrapeWatch(series.slug, episode.sourceNumber, controller.signal);
    if (!/^https?:\/\//i.test(watch.url)) throw new Error("AniZone returned an invalid HLS URL");
    const normalized = normalizeProviderSources({
      url:watch.url, type:"hls", referer:REFERER, provider:"AniZone", subtitles:watch.subtitles,
      intro:watch.intro, outro:watch.outro, skip_data:watch.skip_data
    });
    if (!normalized.sources.length) {
      throw new Error("AniZone source failed shared validation: " +
        normalized.diagnostics.rejected.map(item => item.reason).join(", "));
    }
    return {
      provider: "AniZone", found: true, available: true, title: series.title || query,
      episode: episodeNumber, type: "sub",
      sources: normalized.sources.map(source => ({ ...source, provider:"AniZone" }))
    };
  } finally { clearTimeout(timer); }
}
